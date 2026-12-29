// A lifelike player: arms swing from the shoulder, the head dips, tracking is noisy and frames are uneven.
import test from 'node:test'; import assert from 'node:assert/strict'; import { Sim, flat, box, cyl, jump } from '../sim.js'; import { v3, rng } from '../../shared/math.js'; import { DEFAULTS } from '../../shared/locomotion.js'; import { ROLES } from '../../shared/rules.js';
const R = DEFAULTS.restHeight, reach = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (10 - 15 * u + 6 * u * u)), FPS = [72, 45, 30];
function human(w, fps, start) { const s = new Sim(w, { hz: fps, start }), r = rng(3), step = s.step.bind(s); s.step = () => { s.dt = (1 / fps) * (r() < 0.08 ? 2 : 0.9 + 0.2 * r()); step(); }; s.n = () => (r() - 0.5) * 0.004; return s; }
const go = (s, sec, fn) => { const t0 = s.t; while (s.t < t0 + sec) { fn(Math.min(1, (s.t - t0) / sec)); s.step(); } };
const arm = (s, i, a, len) => s.hand(i, (i ? 0.22 : -0.22) + s.n(), -0.2 - len * Math.cos(a) + s.n(), -len * Math.sin(a) + s.n()), both = (s, y, z) => { s.hand(0, -0.2, y, z); s.hand(1, 0.2, y, z); };
const head = (s, y) => { s.input.head.y = 1.6 + y; s.input.crouch = Math.max(0.45, Math.min(1, ((1.6 + y) / 1.6) * 1.12)); };
test('running with swinging arms is fast in the right direction at any frame rate', (t) => {
  for (const together of [false, true]) for (const [P, len] of [[0.8, 0.55], [0.6, 0.55], [0.6, 0.65], [0.45, 0.6]]) { const out = FPS.map((fps) => {
    const s = human(flat(), fps, v3(0, R, 0)), f = () => { for (const i of [0, 1]) { const u = (s.t / P + (together ? 0 : i * 0.5)) % 1; if (u < 0.42) arm(s, i, 0.75 - 1.5 * reach(u / 0.42), len); else { const k = (u - 0.42) / 0.58; arm(s, i, -0.75 + 1.5 * reach(k), len - 0.28 * Math.sin(Math.PI * k)); } } head(s, -0.03 * (1 - Math.cos((4 * Math.PI * s.t) / P))); };
    go(s, 1.5, f); const z = s.L.head.z, t0 = s.t; let down = 0, n = 0; go(s, 3.5, () => { f(); n++; down += s.L.grounded; }); return { v: (z - s.L.head.z) / (s.t - t0), down: down / n }; });
    t.diagnostic(`${together ? 'both arms' : 'alternate'} ${P} s, arm ${len}: ${out.map((o, i) => `${FPS[i]} fps ${o.v.toFixed(1)} m/s`).join(', ')}`); for (const o of out) { assert.ok(o.v > (together ? 1.8 : 3), `${o.v}`); assert.ok(o.down < 0.1, `body down ${o.down}`); } }
});
test('slams jump high, flings carry forwards', (t) => {
  for (const T of [0.18, 0.25, 0.35]) for (const dip of [0, 0.2]) for (const fps of FPS) for (const back of [-0.1, -0.9]) {
    const s = human(flat(), fps, v3(0, R, 0)), L = 0.65; go(s, 0.4, () => { arm(s, 0, 1.9, L * 0.8); arm(s, 1, 1.9, L * 0.8); }); s.peak = 0; const z = s.L.head.z;
    go(s, T, (u) => { const e = reach(u); for (const i of [0, 1]) arm(s, i, 1.9 + (back - 1.9) * e, L * (0.8 + 0.2 * e)); head(s, -dip * Math.sin(Math.PI * u * 0.5)); }); go(s, 0.35, (u) => { for (const i of [0, 1]) arm(s, i, back + (1 - back) * reach(u), L * (1 - 0.3 * Math.sin(Math.PI * u * 0.5))); head(s, -dip * (1 - reach(u))); }); go(s, 1, () => { for (const i of [0, 1]) arm(s, i, 1, L * 0.7); });
    const up = s.peak - R, fwd = z - s.L.head.z; assert.ok(up > 0.6, `up ${up} at ${fps} fps, ${T} s`); if (back < -0.5) assert.ok(fwd > 3, `forward ${fwd}`);
  }
});
test('yanking up on a branch or a wall throws the player upwards, and letting go late still works', (t) => {
  for (const fps of FPS) for (const T of [0.2, 0.35]) {
    const a = human(flat(cyl(0, 3, -0.5, 0.27, 3, { m: [0, 1, 0, -1, 0, 0, 0, 0, 1] })), fps, v3(0, 2.95, 0)); go(a, 0.04, () => both(a, 0.7, 0)); go(a, 0.08, (u) => both(a, 0.7, -0.5 * u)); go(a, 0.08, (u) => both(a, 0.7 - 0.3 * u, -0.5)); go(a, 0.3, () => both(a, 0.4, -0.5)); const ya = a.L.head.y; a.peak = 0; go(a, T, (u) => both(a, 0.4 - reach(u), -0.5)); go(a, 0.3, (u) => both(a, -0.6 + 0.3 * reach(u), -0.5 + 0.2 * reach(u))); go(a, 0.5, () => both(a, -0.3, -0.2));
    const up = [a.peak - ya]; for (const late of [0, 0.06]) { const b = human(flat(box(0, 10, -1.5, 5, 10, 1)), fps, v3(0, 4, -0.22)); go(b, 0.1, (u) => both(b, 0.4, -0.1 - 0.2 * u)); go(b, 0.2, () => both(b, 0.4, -0.31)); const y = b.L.head.y; b.peak = 0; go(b, T, (u) => both(b, 0.4 - 0.9 * reach(u), -0.31)); go(b, late, () => both(b, -0.5, -0.31)); go(b, 0.2, (u) => both(b, -0.5 + 0.2 * reach(u), -0.31 + 0.2 * reach(u))); go(b, 0.5, () => both(b, -0.3, -0.1)); up.push(b.peak - y); }
    t.diagnostic(`${fps} fps, ${T} s pull: branch +${up[0].toFixed(1)} m, wall +${up[1].toFixed(1)} m, wall letting go late +${up[2].toFixed(1)} m`); assert.ok(up[0] > 1.3 && up[1] > 0.7 && up[2] > 0.5, String(up));
  }
});

/** Glide at v, put the left hand down and hold it still relative to the head. Returns how far the hand slid. */
function plant(v, sec = 0.12, both2 = false) {
  const s = new Sim(flat(), { start: v3(0, 0.75, 0) }), L = (y) => { s.hand(0, -0.25, y, -0.3); s.hand(1, 0.25, both2 ? y : -0.3, -0.3); };
  s.run(0.02, () => L(-0.35)); s.L.vel = v3(0, 0, -v); s.run(0.05, () => L(-0.5)); s.run(0.03, (u) => L(-0.5 - 0.22 * u)); let at = null, slid = 0;
  s.run(sec, () => { L(-0.72); const h = s.L.hands[0]; if (h.touching) { at ??= { ...h.pos }; slid = Math.hypot(h.pos.x - at.x, h.pos.z - at.z); } }); return { slid, s };
}
test('a planted hand never slides, at any speed, with one hand or both', () => { for (const v of [2, 4, 6]) for (const two of [false, true]) assert.ok(plant(v, 0.12, two).slid < 0.01); });
test('hands are never sticky: lifting one frees it at once and does not drag the body', () => {
  const { s } = plant(3, 0.2), p = { ...s.L.head }; s.run(0.1, (u) => { s.hand(0, -0.25, -0.72 + 0.25 * u, -0.3 - 0.3 * u); s.hand(1, 0.25, -0.3, -0.3); }); assert.ok(!s.L.hands[0].touching); assert.ok(Math.hypot(s.L.head.x - p.x, s.L.head.z - p.z) < 0.03);
});
test('a hand carrying someone does not walk, the other still does', () => {
  const s = new Sim(flat(), { start: v3(0, R, 0) }); s.L.hands[0].carry = true; s.run(0.3, () => both(s, -0.2, -0.3)); const z = s.L.head.z; s.run(0.3, (u) => { s.hand(0, -0.2, -0.7, -0.3 + 0.6 * u); s.hand(1, 0.2, -0.2, 0); }); assert.ok(Math.abs(s.L.head.z - z) < 0.01); assert.ok(!s.L.hands[0].touching);
  s.run(0.1, () => { s.hand(0, -0.2, -0.2, 0); s.hand(1, 0.2, -0.6, -0.3); }); s.run(0.3, (u) => { s.hand(0, -0.2, -0.2, 0); s.hand(1, 0.2, -0.6, -0.3 + 0.6 * u); }); assert.ok(z - s.L.head.z > 0.4);
});

test('the double-size monster is faster than a runner with the same arm motion, within its cap', (t) => {
  const go2 = (role, P) => { const Z = ROLES[role], s = new Sim(flat(), { start: v3(0, R * Z.size, 0) }), up = s.L.update.bind(s.L), k = (p) => ({ x: p.x * Z.size, y: p.y * Z.size, z: p.z * Z.size }); s.n = () => 0; s.L.size = Z.size; s.L.boost = Z.boost; s.L.pace = Z.pace || 0; s.L.update = (dt, i) => up(dt, { ...i, head: k(i.head), hands: i.hands.map(k) }); s.L.teleport(v3(0, R * Z.size, 0), 0, { ...s.input, head: k(s.input.head), hands: s.input.hands.map(k) });
    const f = () => { for (const i of [0, 1]) { const u = (s.t / P + i * 0.5) % 1; if (u < 0.42) arm(s, i, 0.75 - 1.5 * reach(u / 0.42), 0.6); else { const q = (u - 0.42) / 0.58; arm(s, i, -0.75 + 1.5 * reach(q), 0.6 - 0.3 * Math.sin(Math.PI * q)); } } }; s.run(1, f); const z = s.L.head.z; s.run(4, f); return (z - s.L.head.z) / 4; };
  const v = [0.8, 0.6, 0.45].map((P) => [go2('runner', P), go2('monster', P)]); t.diagnostic(`same arm motion, runner / monster m/s: ${v.map((q) => q.map((x) => x.toFixed(1)).join(' / ')).join(', ')}`); assert.ok(v[0][1] > v[0][0], 'faster than a slow runner'); assert.ok(v.every((q) => q[1] > q[0] && q[1] < 7.2), String(v));
});
test('one arm torn off: the other crawls on, steadily, whatever the rhythm, and jumps, but lower; the lost one touches nothing', (t) => {
  const crawl = (lost, { P = 0.62, D = 0.7, up = 0.4, ph = 0 }, sec = 5) => { const s = new Sim(flat()); if (lost !== null) s.L.hands[lost].lost = true; s.run(0.4); const t0 = s.t, x0 = { ...s.L.head }; let touched = 0, low = 9, high = 0, best = s.L.head.z, back = 0;
    s.run(sec, () => { for (let i = 0; i < 2; i++) { const u = ((s.t - t0) / P + i * 0.5 + ph) % 1, x = i ? 0.28 : -0.28; if (u < 0.45) s.hand(i, x, -D, -0.45 + (0.9 * u) / 0.45); else { const k = (u - 0.45) / 0.55; s.hand(i, x, -D + up * Math.min(1, 5 * k, 5 * (1 - k)), 0.45 - 0.9 * k * k * (3 - 2 * k)); } } if (lost !== null && s.L.hands[lost].touching) touched++; const h = s.L.head; low = Math.min(low, h.y); high = Math.max(high, h.y); best = Math.min(best, h.z); back = Math.max(back, h.z - best); }); return { v: (x0.z - s.L.head.z) / sec, side: Math.abs(s.L.head.x - x0.x), touched, low, high, back, pen: s.pen }; };
  let min = 9, max = 0; for (const D of [0.56, 0.62, 0.7, 0.8]) for (const P of [0.5, 0.62, 0.85]) { const at = [0, 0.3, 0.6, 0.85], two = at.reduce((q, ph) => q + crawl(null, { P, D, ph, up: D - 0.28 }).v / 4, 0); for (const ph of at) for (const lost of [0, 1]) { const o = crawl(lost, { P, D, ph, up: D - 0.28 }), n = JSON.stringify({ D, P, ph, lost, o }); min = Math.min(min, o.v / two); max = Math.max(max, o.v / two); assert.ok(o.v > 1.6 && o.back < 0.35 && o.side < 0.6 && o.touched === 0 && o.low > 0.3 && o.high < 1.7 && o.pen < 0.03, n); } }
  t.diagnostic(`${(min * 100).toFixed(0)} to ${(max * 100).toFixed(0)}% as fast as on two arms`); assert.ok(max < 1, 'never faster than on two');
  const hop = (lost) => { const j = new Sim(flat()); if (lost !== null) j.L.hands[lost].lost = true; j.run(0.4); const y = j.L.head.y; jump(j); j.run(0.6); return j.peak - y; }, h2 = hop(null), h1 = hop(0); t.diagnostic(`jumps ${h1.toFixed(2)} m, with two arms ${h2.toFixed(2)}`); assert.ok(h1 > 0.35 && h1 < h2 * 0.85); assert.ok(Math.abs(hop(1) - h1) < 0.02);
  const n = new Sim(flat()); n.L.hands[0].lost = n.L.hands[1].lost = true; n.run(0.6); const p = { ...n.L.head }; n.run(2, (u) => { for (const i of [0, 1]) n.hand(i, i ? 0.25 : -0.25, -0.8, Math.sin(u * 20) * 0.4); }); assert.ok(Math.hypot(n.L.head.x - p.x, n.L.head.z - p.z) < 0.02, 'no arms, no going anywhere');
  const w = new Sim(flat(box(0, 3, -1, 3, 3, 0.4)), { start: v3(0, 0.6, -0.1) }); w.L.hands[0].lost = true; w.run(0.3); let top = 0; for (let k = 0; k < 6; k++) { w.run(0.12, (u) => w.hand(1, 0.15, 0.1 + 0.25 * u, -0.6)); w.run(0.16, (u) => w.hand(1, 0.15, 0.35 - 0.95 * u, -0.6)); top = Math.max(top, w.L.head.y); } assert.ok(top > 0.9, `gets up a wall a little: ${top.toFixed(2)}`);
});
