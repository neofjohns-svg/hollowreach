// The movement validator must never punish honest play, however frantic, on any map, under network jitter.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { Sim, armRun, jump } from '../sim.js'; import { MoveValidator } from '../../server/validate.js'; import { getMap, staticWorld, MAP_IDS } from '../../shared/maps/index.js'; import { Nav } from '../../shared/nav.js'; import { MASK_MONSTER } from '../../shared/collision.js'; import { ROLES, RULES } from '../../shared/rules.js'; import { rng } from '../../shared/math.js';
import { box, cyl, flat } from '../sim.js'; import { encodePose, decodePose } from '../../shared/protocol.js'; const q = { x: 0, y: 0, z: 0, w: 1 };
for (const role of ['runner', 'monster']) for (const id of MAP_IDS) test(`${role} on ${id}: honest physics is accepted`, (t) => {
  const w = staticWorld(id), r = rng(role.length * 7 + id.length), nav = new Nav(w), { order } = nav.flood(getMap(id).spawns[0]), bad = {}; let n = 0, top = 0;
  for (let k = 0; k < 40; k++) {
    const R = ROLES[role], start = nav.at(order[Math.floor(r() * order.length)]); if (w.distance(start, 1, role === 'monster' ? MASK_MONSTER : 1) < 0.3) continue; const s = new Sim(w, { start, yaw: r() * 6.28 }); const boost = role === 'monster' && k % 2; s.L.size = R.size; s.L.boost = R.boost * (boost ? RULES.ability.boost : 1); s.L.p.jumpMultiplier = 1.25; s.L.pace = R.pace || 0; if (role === 'monster') s.L.mask = MASK_MONSTER; const sc = (p) => ({ x: p.x * R.size, y: p.y * R.size, z: p.z * R.size }), up = s.L.update.bind(s.L); s.L.update = (dt, i) => up(dt, { ...i, head: sc(i.head), hands: i.hands.map(sc) }); s.L.teleport(s.L.head, r() * 6.28, { ...s.input, head: sc(s.input.head), hands: s.input.hands.map(sc) });
    const v = new MoveValidator(id, role); v.reset(s.L.head, 0); if (boost) v.boostUntil = 1e9; let acc = 0, burst = 0; const step = s.step.bind(s), queue = [];
    s.step = () => { step(); top = Math.max(top, Math.hypot(s.L.vel.x, s.L.vel.z)); if ((acc += s.dt) < 1 / 30) return; acc = 0; queue.push(decodePose(new DataView(encodePose(0, 0, 0, { head: { p: s.L.head, q }, hands: s.L.hands.map((h) => ({ p: h.pos, q })) }))).body); if (burst-- > 0) return; if (r() < 0.05) burst = 4; const now = s.t * 1000 + r() * 25; for (const b of queue.splice(0)) { n++; const why = v.check(b, now); if (why) { bad[why] = (bad[why] || 0) + 1; v.reset(b.head.p, now); } } };
    if (k % 3 === 0) armRun(s, 3, { period: 0.42, reach: 0.65, dig: 0.85 }); else if (k % 3 === 1) for (let j = 0; j < 3; j++) { jump(s, { push: 0.07, depth: 0.45 }); s.run(0.6, () => { s.hand(0, -0.3, -0.2, -0.2); s.hand(1, 0.3, -0.2, -0.2); }); }
    else { let g = [[0, 0, 0], [0, 0, 0]], c = 0; s.run(3, () => { if (c++ % 7 === 0) g = g.map(() => [r() * 2.2 - 1.1, r() * 1.9 - 1.2, r() * 2.2 - 1.1]); for (const h of [0, 1]) { const a = s.input.hands[h], e = s.input.head; a.x += (e.x + g[h][0] - a.x) * 0.35; a.y += (e.y + g[h][1] - a.y) * 0.35; a.z += (e.z + g[h][2] - a.z) * 0.35; } }); }
  }
  t.diagnostic(`${role}/${id}: ${n} poses, top speed ${top.toFixed(1)} m/s, rejected ${JSON.stringify(bad)}`); assert.deepEqual(bad, {});
});
test('a network stall followed by a burst of poses is not punished', () => {
  // Sprinting at full speed across the lobby while the connection freezes for up to 1.2 s; TCP then delivers everything at once.
  for (const stall of [300, 600, 900, 1200]) { const v = new MoveValidator('gym', 'runner'); let x = -14.5, now = 0; const B = () => ({ head: { p: { x, y: 0.8, z: 4 - 1.2 }, q }, hands: [{ p: { x, y: 0.4, z: 2.8 }, q }, { p: { x, y: 0.4, z: 2.8 }, q }] }); v.w = staticWorld('gym'); v.w = { inBounds: () => true, distance: () => 1, sphereCast: () => null }; v.reset({ x, y: 0.8, z: 2.8 }, 0);
    const held = []; for (let t = 33; t < 3000; t += 33) { x += 6.8 * 0.033; const b = B(); if (t > 1000 && t < 1000 + stall) { held.push(b); continue; } now = t; for (const h of held.splice(0)) assert.equal(v.check(h, now), null, `stall ${stall}`); assert.equal(v.check(b, now), null, `stall ${stall} t ${t}`); } }
});
test('sustained speeding and teleporting are still caught', () => {
  const mk = () => { const v = new MoveValidator('gym', 'runner'); v.w = { inBounds: () => true, distance: () => 1, sphereCast: () => null }; v.reset({ x: 0, y: 1, z: 0 }, 0); return v; }, at = (x) => ({ head: { p: { x, y: 1, z: 0 }, q }, hands: [{ p: { x, y: 0.6, z: 0 }, q }, { p: { x, y: 0.6, z: 0 }, q }] });
  let v = mk(), hit = 0; for (let t = 33, x = 0; t < 4000; t += 33) if (v.check(at((x += 13 * 0.033)), t) === 'speed') { hit = t; break; } assert.ok(hit && hit < 2500, `speeding noticed at ${hit}`); v = mk(); for (let t = 33; t < 3000; t += 33) v.check(at(0), t); assert.equal(v.check(at(7), 3000), 'speed', 'teleport after standing still');
});
test('swinging round a rope is accepted; passing through a wall, even a thin one, is not', () => {
  const go = (...prims) => { const v = new MoveValidator('gym', 'runner'); v.w = flat(...prims); v.reset({ x: -0.4, y: 1, z: 0 }, 0); return v.check({ head: { p: { x: 0.4, y: 1, z: 0 }, q }, hands: [{ p: { x: 0.4, y: 0.6, z: 0 }, q }, { p: { x: 0.4, y: 0.6, z: 0 }, q }] }, 100); };
  assert.equal(go(cyl(0, 2, 0, 0.035, 2)), null); assert.equal(go(box(0, 2, 0, 0.05, 2, 0.05)), null);
  assert.equal(go(box(0, 2, 0, 0.02, 2, 2)), 'clip'); assert.equal(go(cyl(0, 2, 0, 0.035, 2), box(0.1, 2, 0, 0.02, 2, 2)), 'clip', 'a wall behind a rope still counts');
});
