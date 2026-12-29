import test from 'node:test';
import assert from 'node:assert/strict';
import { getMap, staticWorld } from '../shared/maps/index.js';
import { Nav } from '../shared/nav.js';
import { MASK_MONSTER } from '../shared/collision.js';
import { Sim, armRun } from './sim.js';
import { ROLES } from '../shared/rules.js';
import { rng, dist } from '../shared/math.js';

const f = (p) => `(${p.x},${p.y.toFixed(1)},${p.z})`;
export default function checkMap(id) {
  const map = getMap(id), world = staticWorld(id);
  test(`${id}: sealed, connected, objectives reachable by runners and by the monster`, (t) => {
    const nav = new Nav(world), { prev, order } = nav.flood(map.spawns[0]);
    const b = map.bounds; let out = 0, hi = -99, lo = 99;
    for (const i of order) { const p = nav.at(i); if (!world.inBounds(p)) out++; hi = Math.max(hi, p.y); lo = Math.min(lo, p.y); }
    t.diagnostic(`${id}: ${map.prims.length} colliders, ${(b[3] - b[0])}x${(b[5] - b[2])} m, reachable ${(order.length / 8).toFixed(0)} m3, vertical ${lo.toFixed(1)}..${hi.toFixed(1)} m`);
    assert.equal(out, 0, `${out} voxels leak outside the map`);
    // How much open volume near surfaces is cut off?
    const bad = [];
    const reach = (n, pr, p) => { const i = n.nearest(p, 3); return i >= 0 && pr[i] >= 0; };
    for (const k of ['spawns', 'relays', 'cells', 'exits']) map[k].forEach((p, i) => { if (!reach(nav, prev, p)) bad.push(`runner ${k}[${i}] ${f(p)}`); });
    if (id !== 'gym') {
      const mn = new Nav(world, { radius: 0.4, reach: 2.8, mask: MASK_MONSTER });
      for (const s of map.monsterSpawns) { const m = mn.flood(s); for (const k of ['relays', 'cells', 'exits', 'spawns']) map[k].forEach((p, i) => { if (!reach(mn, m.prev, p)) bad.push(`monster ${f(s)} -> ${k}[${i}] ${f(p)}`); }); }
    }
    assert.deepEqual(bad, []);
  });
  if (map.vents.length) test(`${id}: runners and the double-size monster can both get through every vent`, () => {
    const mid = (v, [a, b]) => { const t = (a + b) / 2; return v.X ? { x: t, y: v.y + 0.87, z: v.c } : { x: v.c, y: v.y + 0.87, z: t }; }, bad = [];
    const runner = new Nav(world), A = runner.flood(map.spawns[0]).prev, beast = new Nav(world, { radius: 0.4, reach: 2.8, mask: MASK_MONSTER }), B = beast.flood(map.monsterSpawns[0]).prev;
    map.vents.forEach((v, i) => { if (!v.runs.length) bad.push(`vent ${i} is not enclosed anywhere`); for (const q of v.runs) { const p = mid(v, q), s = runner.nearest(p, 2), m = beast.nearest(p, 2); if (!(s >= 0 && A[s] >= 0)) bad.push(`runners cannot reach vent ${i}`); if (!(m >= 0 && B[m] >= 0)) bad.push(`the monster cannot reach vent ${i}`); if (2 * world.distance(p, 2) < 1.69) bad.push(`vent ${i} is too narrow`); } });
    // and really crawl one from end to end, at the monster's size
    const v = map.vents.filter((q) => q.runs.length).sort((a, b) => b.runs[0][1] - b.runs[0][0] - (a.runs[0][1] - a.runs[0][0]))[0], [a, b] = v.runs[0], S = ROLES.monster.size, k = (p) => ({ x: p.x * S, y: p.y * S, z: p.z * S }), at = (t) => (v.X ? { x: t, y: v.y + 1, z: v.c } : { x: v.c, y: v.y + 1, z: t });
    const s = new Sim(world, { start: at(a + 0.4), yaw: v.X ? -Math.PI / 2 : Math.PI }), up = s.L.update.bind(s.L); s.L.size = S; s.L.boost = ROLES.monster.boost; s.L.pace = ROLES.monster.pace; s.L.mask = MASK_MONSTER; s.L.update = (dt, i) => up(dt, { ...i, head: k(i.head), hands: i.hands.map(k) }); s.L.teleport(at(a + 0.4), v.X ? -Math.PI / 2 : Math.PI, { ...s.input, head: k(s.input.head), hands: s.input.hands.map(k) });
    let far = a; for (let i = 0; i < 40 && far < b; i++) { armRun(s, 0.4, { period: 0.8, reach: 0.35, dig: 0.56 }); far = v.X ? s.L.head.x : s.L.head.z; } if (far < b - 0.3) bad.push(`the monster got stuck ${(far - a).toFixed(1)} m into a ${(b - a).toFixed(1)} m vent`);
    assert.deepEqual(bad, []);
  });
  test(`${id}: spawns and objectives sit in clear space`, () => {
    const bad = [];
    map.spawns.forEach((p, i) => { if (world.distance(p, 1) < 0.2) bad.push(`spawn ${i} ${f(p)} ${world.distance(p, 1).toFixed(2)}`); });
    map.monsterSpawns.forEach((p, i) => { if (world.distance(p, 1, MASK_MONSTER) < 0.5) bad.push(`mspawn ${i} ${f(p)}`); });
    map.cells.forEach((p, i) => { if (world.distance(p, 1) < 0.1) bad.push(`cell ${i} ${f(p)}`); });
    map.exits.forEach((p, i) => { if (world.distance(p, 1) < 0.3) bad.push(`exit ${i} ${f(p)}`); });
    map.relays.forEach((p, i) => { if (world.distance({ ...p, y: p.y + 0.35 }, 1) < 0.15) bad.push(`relay ${i} ${f(p)}`); });
    const floor = (p) => { const h = world.sphereCast(p, 0.05, { x: 0, y: -4, z: 0 }); return h ? h.t * 4 : 99; };
    map.cells.forEach((p, i) => { if (floor(p) > 1.4) bad.push(`cell ${i} floats ${f(p)} ${floor(p).toFixed(2)}`); });
    map.exits.forEach((p, i) => { if (floor(p) > 1.4) bad.push(`exit ${i} floats ${f(p)} ${floor(p).toFixed(2)}`); });
    for (let i = 0; i < map.spawns.length; i++) for (let j = 0; j < i; j++) if (dist(map.spawns[i], map.spawns[j]) < 0.6) bad.push(`spawns ${i},${j} overlap`);
    assert.deepEqual(bad, []);
  });
  if (id !== 'gym') test(`${id}: every objective room has at least two ways out`, () => {
    const nav = new Nav(world), bad = [];
    for (const k of ['relays', 'exits']) map[k].forEach((p, i) => {
      // Stand a monster in the doorway of the usual route: is there another?
      const path = nav.path(p, map.spawns[0]); if (!path) return bad.push(`${k}[${i}] unreachable`);
      const tries = [9, 13, 18].filter((n) => n < path.length - 6).map((n) => path[n]).filter((m) => dist(m, p) > 2.5);
      const open = tries.filter((m) => { const s = nav.nearest(p, 3), tgt = nav.nearest(map.spawns[0]); return nav.flood(s, { target: tgt, block: (q) => dist(q, m) < 1.6 }).prev[tgt] >= 0; }).length;
      if (open < tries.length) bad.push(`${k}[${i}] ${f(p)}`);
    });
    assert.deepEqual(bad, []);
  });
  test(`${id}: 60 s of violent fuzzing from many starts never escapes or gets inside geometry`, (t) => {
    const r = rng(11), nav = new Nav(world), { order } = nav.flood(map.spawns[0]); let pen = 0, resets = 0;
    for (let k = 0; k < 24; k++) {
      const s = new Sim(world, { start: nav.at(order[Math.floor(r() * order.length)]), yaw: r() * 6 }); let g = [];
      for (let i = 0; i < 180; i++) {
        if (i % 7 === 0) g = [0, 1].map(() => [r() * 2.4 - 1.2, r() * 2 - 1.2, r() * 2.4 - 1.2]);
        for (const h of [0, 1]) { const q = s.input.hands[h], e = s.input.head; q.x += (e.x + g[h][0] - q.x) * 0.35; q.y += (e.y + g[h][1] - q.y) * 0.35; q.z += (e.z + g[h][2] - q.z) * 0.35; }
        s.step(); assert.ok(world.inBounds(s.L.head));
      }
      pen = Math.max(pen, s.pen); resets += s.L.resets;
    }
    t.diagnostic(`${id}: worst penetration ${(pen * 1000).toFixed(1)} mm, resets ${resets}`);
    assert.ok(pen < 0.03, 'pen ' + pen); assert.equal(resets, 0);
  });
}
