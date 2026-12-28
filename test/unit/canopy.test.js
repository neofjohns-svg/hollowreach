// The forest canopy must be a playable route: branches nearly meet, and a normal jump crosses the gap.
import test from 'node:test'; import assert from 'node:assert/strict'; import { getMap, staticWorld } from '../../shared/maps/index.js'; import { Sim } from '../sim.js'; import { DEFAULTS } from '../../shared/locomotion.js';
const M = getMap('forest'), w = staticWorld('forest'), reach = (u) => u * u * u * (10 - 15 * u + 6 * u * u);
const bark = M.prims.filter((p) => p.mat === 'bark' && p.t === 1), trunks = bark.filter((p) => !p.m && p.hy > 5 && p.r > 0.4 && p.r < 0.75);
const limbs = bark.filter((p) => p.r === 0.27).map((p) => {
  const e = [1, -1].map((k) => ({ x: p.x + k * p.m[1] * p.hy, y: p.y + k * p.m[4] * p.hy, z: p.z + k * p.m[7] * p.hy })); let best = null; // owner: the nearest trunk in line with the limb
  trunks.forEach((t, i) => { const [a, b] = e, l = Math.hypot(b.x - a.x, b.z - a.z), off = Math.abs((t.x - a.x) * (b.z - a.z) - (t.z - a.z) * (b.x - a.x)) / l, d = e.map((q) => Math.hypot(t.x - q.x, t.z - q.z)), m = Math.min(...d); if (off < 0.05 && (!best || m < best.m)) best = { m, i, tip: d[0] > d[1] ? a : b, base: d[0] > d[1] ? b : a }; }); return best;
}).filter(Boolean);
const hops = []; for (const a of limbs) for (const b of limbs) if (a.i < b.i && Math.hypot(a.tip.x - b.tip.x, a.tip.y - b.tip.y, a.tip.z - b.tip.z) < 2) hops.push([a, b]);

/** Stand near the end of branch a, slam and shove back with both hands, land on branch b? */
function leap(a, b) {
  const dx = b.base.x - a.base.x, dz = b.base.z - a.base.z, l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l, yaw = Math.atan2(-ux, -uz), R = DEFAULTS.restHeight;
  const s = new Sim(w, { start: { x: a.tip.x - ux * 0.7, y: a.tip.y + 0.27 + R, z: a.tip.z - uz * 0.7 }, yaw }), h = (y, z) => { s.hand(0, -0.13, y, z); s.hand(1, 0.13, y, z); };
  s.run(0.3, () => h(-0.2, -0.15)); s.run(0.2, (u) => h(-0.2 - 0.5 * reach(u), -0.15 + 0.6 * reach(u))); s.run(0.25, (u) => h(-0.7 + 0.45 * reach(u), 0.45 - 0.75 * reach(u))); s.run(0.8, () => h(-0.5, -0.3));
  const along = (s.L.head.x - b.tip.x) * ux + (s.L.head.z - b.tip.z) * uz; const caught = s.L.hands.some((q) => q.touching && (q.pos.x - b.tip.x) * ux + (q.pos.z - b.tip.z) * uz > -0.33 && Math.abs(q.pos.y - b.tip.y) < 0.6); // holding the far branch, whose rounded end reaches 0.27 m past its tip
  return caught || (along > 0 && s.L.head.y > b.tip.y);
}
test('forest canopy: trees are linked by branches a jump apart', (t) => {
  const par = trunks.map((_, i) => i), f = (i) => (par[i] === i ? i : f(par[i])); for (const [a, b] of hops) par[f(a.i)] = f(b.i);
  const len = limbs.reduce((q, a) => q + Math.hypot(a.tip.x - trunks[a.i].x, a.tip.z - trunks[a.i].z), 0) / limbs.length;
  t.diagnostic(`${trunks.length} big trees, ${limbs.length} long branches averaging ${len.toFixed(1)} m, ${hops.length} branch-to-branch hops`); assert.ok(hops.length >= 40); assert.ok(len > 3.5);
});
test('forest canopy: an ordinary jump reaches the next branch', (t) => {
  let ok = 0, n = 0; for (const [a, b] of hops) for (const [p, q] of [[a, b], [b, a]]) { n++; if (leap(p, q)) ok++; }
  t.diagnostic(`one standing jump, no aiming or correction: ${ok} of ${n} hops landed`); assert.ok(ok / n > 0.75, `${ok}/${n}`);
});
