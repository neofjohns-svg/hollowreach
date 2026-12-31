import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, armRun, jump, flat, box, cyl, B } from '../sim.js';
import { v3, rng, eulerMat, dist } from '../../shared/math.js';
import { CollisionWorld } from '../../shared/collision.js';
import { DEFAULTS } from '../../shared/locomotion.js';
const REST = DEFAULTS.restHeight;

const quiet = (s) => { s.hand(0, -0.25, -0.35, -0.2); s.hand(1, 0.25, -0.35, -0.2); };
const log = (t, m) => t.diagnostic(m);

test('stands still at rest height without drifting', () => {
  const s = new Sim(flat()); s.run(5, () => quiet(s));
  assert.ok(Math.abs(s.L.head.y - REST) < 0.01, `y=${s.L.head.y}`);
  assert.ok(Math.hypot(s.L.head.x, s.L.head.z) < 1e-6);
});

test('moving hands in the air does not move the body', () => {
  const s = new Sim(flat());
  s.run(3, () => { s.hand(0, -0.3, -0.3, Math.sin(s.t * 12) * 0.5); s.hand(1, 0.3, -0.3, Math.cos(s.t * 12) * 0.5); });
  assert.ok(Math.hypot(s.L.head.x, s.L.head.z) < 1e-6);
});

test('a planted hand moves the body 1:1 and opposite to the controller', () => {
  const s = new Sim(flat());
  s.run(0.3, () => { quiet(s); s.hand(0, -0.25, -0.8, -0.3); });
  const z0 = s.L.head.z;
  s.run(0.5, (u) => s.hand(0, -0.25, -0.8, -0.3 + 0.5 * u));
  assert.ok(Math.abs(z0 - s.L.head.z - 0.5) < 0.02, `moved ${z0 - s.L.head.z}`);
});

test('pushing back propels forward; arm running is fast', (t) => {
  const s = new Sim(flat()); armRun(s, 4);
  const v = -s.L.head.z / 4;
  log(t, `average arm-run speed ${v.toFixed(2)} m/s`);
  assert.ok(v > 2.2 && v < 7.5, `v=${v}`);
  assert.ok(Math.abs(s.L.head.x) < 0.6, `drift ${s.L.head.x}`);
});

test('running keeps the body off the floor, whether strokes are shallow or deep', (t) => {
  for (const dig of [0.64, 0.7, 0.76, 0.82]) for (const stance of [0.46, 0.5, 0.55]) {
    const s = new Sim(flat(), { opts: { restHeight: stance } }); armRun(s, 1, { dig }); const z = s.L.head.z; let down = 0, n = 0;
    const step = s.step.bind(s); s.step = () => { step(); n++; down += s.L.grounded; }; armRun(s, 4, { dig });
    const v = (z - s.L.head.z) / 4; log(t, `stance ${stance} stroke ${dig}: ${(100 * down / n).toFixed(0)}% on the floor, ${v.toFixed(2)} m/s`);
    assert.ok(down / n < 0.02 && v > 2.2, `dig ${dig}: down ${down / n} v ${v}`);
  }
});

test('a glide between pushes keeps its speed, then the body slides to a stop', () => {
  const s = new Sim(flat(), { start: v3(0, REST, 0) }); s.run(0.3, () => quiet(s)); s.L.vel = v3(0, 0, -3); s.L.sinceHand = 0;
  s.run(0.25, () => quiet(s)); assert.ok(s.L.vel.z < -2.95, `v ${s.L.vel.z}`); s.run(1, () => quiet(s)); assert.ok(Math.abs(s.L.vel.z) < 0.01);
});

test('two-handed push jumps', (t) => {
  const s = new Sim(flat()); jump(s); s.run(1.2, () => quiet(s));
  log(t, `jump peak +${(s.peak - REST).toFixed(2)} m`);
  assert.ok(s.peak - REST > 0.5 && s.peak - REST < 2.8, `peak ${s.peak}`);
});

test('momentum survives release and is ballistic', () => {
  const s = new Sim(flat(), { start: v3(0, 10, 0) });
  s.L.vel = v3(3, 2, -4); quiet(s); s.run(0.5, () => quiet(s));
  assert.ok(Math.abs(s.L.vel.x - 3) < 1e-6 && Math.abs(s.L.vel.z + 4) < 1e-6);
  assert.ok(Math.abs(s.L.head.y - (10 + 2 * 0.5 - 0.5 * 9.81 * 0.25)) < 0.01);
});

test('behaves the same at 60, 72, 90 and 120 Hz', (t) => {
  const run = [], jmp = [];
  for (const hz of [60, 72, 90, 120]) {
    const a = new Sim(flat(), { hz }); armRun(a, 4); run.push(-a.L.head.z / 4);
    const b = new Sim(flat(), { hz }); jump(b); b.run(1, () => quiet(b)); jmp.push(b.peak - REST);
  }
  log(t, `run m/s ${run.map((x) => x.toFixed(2))}  jump m ${jmp.map((x) => x.toFixed(2))}`);
  assert.ok(Math.max(...run) / Math.min(...run) < 1.2, 'run ' + run);
  assert.ok(Math.max(...jmp) / Math.min(...jmp) < 1.25, 'jump ' + jmp);
});

/** Hand over hand up a flat wall at z=-0.6. */
export function climb(s, sec, wallZ) {
  s.run(sec, () => {
    for (let i = 0; i < 2; i++) {
      const u = ((s.t / 0.7 + i * 0.5) % 1), x = i ? 0.22 : -0.22;
      const press = -0.32; // constant reach, like a person
      if (u < 0.55) s.hand(i, x, 0.35 - 0.75 * (u / 0.55), press);
      else { const k = (u - 0.55) / 0.45; s.hand(i, x, -0.4 + 0.75 * k, press + 0.2 * Math.sin(Math.PI * k)); }
    }
  });
}
test('climbs a sheer wall hand over hand', (t) => {
  const s = new Sim(flat(box(0, 10, -1.5, 5, 10, 1)), { start: v3(0, REST, -0.25) });
  climb(s, 5, -0.5);
  log(t, `climbed ${(s.L.head.y - REST).toFixed(2)} m in 5 s`);
  assert.ok(s.L.head.y > 3, `y=${s.L.head.y}`);
  assert.ok(s.pen < 0.004, `pen ${s.pen}`);
});

test('one hand pressed on a wall holds the player up; letting go falls', () => {
  const s = new Sim(flat(box(0, 10, -1.5, 5, 10, 1)), { start: v3(0, 5, -0.25) });
  s.run(2, () => { quiet(s); s.hand(0, -0.2, 0.1, -0.35); });
  assert.ok(s.L.head.y > 4.5, `held y=${s.L.head.y}`);
  s.run(1.5, () => { s.hand(0, -0.2, -0.3, 0); s.hand(1, 0.2, -0.3, 0); });
  assert.ok(s.L.head.y < REST + 0.05);
});

test('wall jump: pushing off a wall mid-air launches away from it', () => {
  const s = new Sim(flat(box(0, 10, -1.5, 5, 10, 1)), { start: v3(0, 4, -0.2) });
  s.run(0.04, () => { s.hand(0, -0.2, 0, -0.32); s.hand(1, 0.2, 0, -0.32); });
  s.run(0.12, (u) => { for (const i of [0, 1]) s.hand(i, i ? 0.2 : -0.2, -0.3 * u, -0.32 - 0.4 * u); });
  s.run(0.05, () => { s.hand(0, -0.2, -0.3, 0); s.hand(1, 0.2, -0.3, 0); });
  assert.ok(s.L.vel.z > 2, `vz=${s.L.vel.z}`);
});

test('swings around a pole: hooking the far side redirects the body around it', () => {
  const s = new Sim(flat(cyl(0.5, 5, -1, 0.2, 5)), { start: v3(0, 3, -0.6) });
  const other = () => s.hand(0, -0.3, -0.3, 0);
  s.L.gravityScale = 0; // isolate the hook itself
  for (const [x, z] of [[0.15, -0.2], [0.15, -0.95], [0.5, -0.95]]) s.run(0.05, () => { other(); s.hand(1, x, 0, z); });
  s.run(0.05, () => { other(); s.hand(1, 0.5, 0, -0.64); });
  s.run(0.3, (u) => { other(); s.hand(1, 0.5 - 0.2 * u, 0, -0.64 + 1.0 * u); });
  assert.ok(s.pen < 0.004);
  assert.ok(s.L.head.z < -1.4 && s.L.head.x > 0.1 && s.L.vel.z < -1, `x=${s.L.head.x} z=${s.L.head.z}`);
});

test('a hand lifts cleanly off a surface (skin is not glue)', () => {
  const s = new Sim(flat(), { start: v3(0, REST, 0) });
  s.run(0.3, () => { quiet(s); s.hand(0, -0.25, 0.04 - REST, 0); }); assert.ok(s.L.hands[0].touching);
  const p = { ...s.L.head };
  s.run(0.1, (u) => s.hand(0, -0.25, 0.05 - REST + 0.2 * u, 0)); assert.ok(!s.L.hands[0].touching);
  assert.ok(dist(p, s.L.head) < 0.03);
});

test('hands and head never enter geometry under violent random input', (t) => {
  const r = rng(7), prims = [box(0, -0.5, 0, 60, 0.5, 60)];
  for (let i = 0; i < 160; i++) {
    const m = eulerMat(r() * 3, r() * 6, r() * 3), x = r() * 24 - 12, y = r() * 8, z = r() * 24 - 12;
    if (Math.hypot(x, z) < 2) continue;
    prims.push(r() < 0.5 ? box(x, y, z, 0.05 + r(), 0.05 + r(), 0.05 + r(), { m }) : cyl(x, y, z, 0.1 + r() * 0.6, 0.3 + r() * 2, { m }));
  }
  prims.push(box(-14, 10, 0, 1, 12, 16), box(14, 10, 0, 1, 12, 16), box(0, 10, -14, 16, 12, 1), box(0, 10, 14, 16, 12, 1), box(0, 13, 0, 16, 1, 16));
  const s = new Sim(new CollisionWorld(prims, B));
  let tgt = [v3(), v3()], far = 0;
  for (let k = 0; k < 72 * 90; k++) {
    if (k % 6 === 0) tgt = [0, 1].map(() => v3(r() * 2.6 - 1.3, r() * 2.4 - 1.4, r() * 2.6 - 1.3)); // ~20 m/s swings
    for (const i of [0, 1]) { const h = s.input.hands[i], e = s.input.head, q = tgt[i]; h.x += (e.x + q.x - h.x) * 0.4; h.y += (e.y + q.y - h.y) * 0.4; h.z += (e.z + q.z - h.z) * 0.4; }
    if (k % 50 === 0) s.L.turn((r() - 0.5) * 2, s.input);
    s.step(); far = Math.max(far, Math.hypot(s.L.head.x, s.L.head.z));
  }
  log(t, `worst penetration ${(s.pen * 1000).toFixed(2)} mm over 90 s, resets ${s.L.resets}`);
  assert.ok(s.pen < 0.006, `pen ${s.pen}`); assert.equal(s.L.resets, 0); assert.ok(far < 19);
});

test('extreme velocity cannot tunnel through a 5 cm sheet', () => {
  const s = new Sim(flat(box(0, 5, -3, 5, 5, 0.025)), { start: v3(0, 2, 0) });
  s.L.p.terminal = 500; s.L.vel = v3(0, 0, -400); quiet(s); s.run(0.2, () => quiet(s));
  assert.ok(s.L.head.z > -3, `z=${s.L.head.z}`);
});

test('snap turn never drags the body or puts hands through walls', () => {
  const s = new Sim(flat(box(0, 5, -1.5, 5, 5, 1)), { start: v3(0, REST, -0.25) });
  s.run(0.3, () => quiet(s)); const p = { ...s.L.head };
  for (let k = 0; k < 24; k++) { s.L.turn(Math.PI / 6, s.input); s.run(0.05); }
  const d = Math.hypot(p.x - s.L.head.x, p.z - s.L.head.z); assert.ok(d < 0.05, `moved ${d}`); assert.ok(s.pen < 0.004);
});

test('physically ducking lowers the body, enabling low gaps', () => {
  const s = new Sim(flat()); s.input.crouch = 0.5; const tuck = () => { s.hand(0, -0.25, -0.1, -0.2); s.hand(1, 0.25, -0.1, -0.2); }; s.run(1, tuck);
  assert.ok(s.L.head.y < REST + 0.01);
  s.L.teleport(v3(0, 0.4, 0), 0, s.input); s.run(1, tuck);
  assert.ok(Math.abs(s.L.head.y - REST / 2) < 0.02, `y=${s.L.head.y}`);
});

test('water does nothing to how one moves: a splash going in, and it knows when the eyes are under', () => {
  const go = (water) => { const w = new CollisionWorld([box(0, -3.5, 0, 60, 0.5, 60), box(0, -1.5, -7, 60, 1.5, 3)], [-60, -5, -60, 60, 40, 60]); if (water) w.water = [[-20, -4, 20, 20, -0.6, -3]]; const s = new Sim(w, { start: v3(0, 1.2, 0) }), P = [], E = [], st = s.step.bind(s); s.step = () => { st(); P.push({ ...s.L.head, sunk: s.L.sunk }); E.push(...s.L.events.filter((e) => e.type === 'splash')); }; s.run(1.2, () => quiet(s)); armRun(s, 3); jump(s); s.run(1, () => quiet(s)); return [P, E]; }, [a, ea] = go(false), [b, eb] = go(true);
  assert.ok(Math.max(...a.map((p, i) => dist(p, b[i]))) < 1e-9, 'not a hair of difference'); assert.equal(ea.length, 0); assert.ok(a.every((p) => !p.sunk)); { const n = eb.filter((e) => e.big).length; assert.ok(n >= 1 && n <= 4, `${n} splashes for the body`); } assert.ok(eb.some((e) => !e.big) && eb.every((e) => e.pos.y === -0.6 && e.speed > 0.25)); assert.ok(b.at(-1).sunk && !b[0].sunk);
});

test('physics cost per frame is small', (t) => {
  const r = rng(3), prims = [box(0, -0.5, 0, 60, 0.5, 60)];
  for (let i = 0; i < 1500; i++) prims.push(box(r() * 100 - 50, r() * 6, r() * 100 - 50, r() + 0.1, r() + 0.1, r() + 0.1, { m: eulerMat(0, r() * 6, 0) }));
  const s = new Sim(new CollisionWorld(prims, B)); armRun(s, 5);
  const t0 = performance.now(); let n = 0;
  const L = s.L, up = L.update.bind(L); L.update = (a, b) => { const q = performance.now(); up(a, b); n += performance.now() - q; };
  armRun(s, 10); log(t, `locomotion update ${(n / 720).toFixed(4)} ms/frame on this machine (${(performance.now() - t0).toFixed(0)} ms total)`);
  assert.ok(n / 720 < 0.5);
});

// ---- hands must not feel sticky. Real arms speed up and slow down smoothly; these strokes do too.
const reach = (u) => u * u * u * (10 - 15 * u + 6 * u * u);
const both = (s, y, z = -0.2) => { s.hand(0, -0.25, y, z); s.hand(1, 0.25, y, z); };

test('slamming the floor launches the player even though the arm slows before it stops', (t) => {
  for (const hz of [60, 72, 90, 120]) for (const [sec, min] of [[0.16, 0.9], [0.22, 0.8]]) {
    const s = new Sim(flat(), { hz, start: v3(0, REST, 0) }); s.run(0.3, () => both(s, -0.1)); s.peak = 0;
    s.run(sec, (u) => both(s, -0.1 - 0.7 * reach(u))); s.run(0.3, (u) => both(s, -0.8 + 0.5 * reach(u))); s.run(1, () => both(s, -0.3));
    log(t, `${hz} Hz, ${sec} s slam: +${(s.peak - REST).toFixed(2)} m`); assert.ok(s.peak - REST > min && s.peak - REST < 3, `${hz} Hz +${s.peak - REST}`);
  }
});

test('kicking off a wall launches away from it', () => {
  const s = new Sim(flat(box(0, 10, -1.5, 5, 10, 1)), { start: v3(0, 4, -0.05) }); s.L.gravityScale = 0; s.run(0.1, () => both(s, -0.1, -0.05));
  s.run(0.2, (u) => both(s, -0.1, -0.05 - 0.65 * reach(u))); s.run(0.25, (u) => both(s, -0.1, -0.7 + 0.6 * reach(u))); assert.ok(s.L.vel.z > 3, `v ${s.L.vel.z}`);
});

test('letting go never freezes the body for a frame', () => {
  const s = new Sim(flat(), { start: v3(0, REST, 0) }); let pz = 0, moving = false, stalls = 0;
  const step = s.step.bind(s); s.step = () => { step(); const v = (pz - s.L.head.z) / s.dt; pz = s.L.head.z; if (v > 2) moving = true; else if (moving && v < 0.2) stalls++; };
  armRun(s, 5); assert.equal(stalls, 0);
});

test('resting and hanging hands stay put with shaky tracking', (t) => {
  const r = rng(11), j = () => (r() - 0.5) * 0.004;
  const a = new Sim(flat(), { start: v3(0, REST, 0) }); a.run(0.5, () => both(a, -0.68)); const p = { ...a.L.head };
  a.run(4, () => { a.hand(0, -0.25 + j(), -0.68 + j(), -0.2 + j()); a.hand(1, 0.25 + j(), -0.68 + j(), -0.2 + j()); });
  const w = new Sim(flat(box(0, 10, -1.5, 5, 10, 1)), { start: v3(0, 5, -0.25) }); w.run(0.5, () => { quiet(w); w.hand(0, -0.2, 0.1, -0.35); }); const y = w.L.head.y;
  w.run(4, () => { quiet(w); w.hand(0, -0.2 + j(), 0.1 + j(), -0.35 + j()); });
  log(t, `rest drift ${(dist(p, a.L.head) * 100).toFixed(1)} cm, hang drop ${((y - w.L.head.y) * 100).toFixed(1)} cm in 4 s`); assert.ok(dist(p, a.L.head) < 0.08); assert.ok(Math.abs(y - w.L.head.y) < 0.1);
});

test('a controller glitch cannot fling the player', () => {
  const s = new Sim(flat(), { start: v3(0, REST, 0) }); s.run(0.3, () => both(s, -0.6)); const p = { ...s.L.head };
  s.run(1 / 72, () => both(s, -0.6, 0.7)); assert.ok(dist(p, s.L.head) < 0.25, `moved ${dist(p, s.L.head)}`);
});

/** A person's stroke: plant, smooth sweep back, a short pause before the hand lifts clear, then return. */
function natural(s, sec, { P, dig, dwell, together }) {
  const pos = [], step = () => { for (const i of [0, 1]) {
    const t = ((s.t / P + (together ? 0 : i * 0.5)) % 1) * P, sw = P * 0.42; let y, z;
    if (t < sw) { z = -0.4 + 0.8 * reach(t / sw); y = -dig + 0.12 * (1 - reach(Math.min(1, t / 0.06))); } else if (t < sw + dwell) { z = 0.4; y = -dig; }
    else { const u = (t - sw - dwell) / (P - sw - dwell), e = reach(Math.max(0, (u - 0.7) / 0.3)); z = 0.4 - 0.8 * reach(u); y = -dig + (dig - 0.33) * reach(Math.min(1, u * 3)) * (1 - e) + 0.12 * e; }
    s.hand(i, i ? 0.28 : -0.28, y, z);
  } pos.push(s.L.head.z); };
  s.run(sec, step); return pos;
}
test('natural running never reverses or drags the body, for many styles', (t) => {
  let worst = 9, touch = 0, n = 0; const all = [];
  for (const together of [false, true]) for (const P of [0.8, 0.55]) for (const dig of [0.52, 0.6, 0.7]) for (const dwell of [0, 0.05, 0.1]) {
    const s = new Sim(flat(), { start: v3(0, REST, 0) }); natural(s, 2.7, { P, dig, dwell, together }); const z = s.L.head.z, step = s.step.bind(s); s.step = () => { step(); n++; touch += s.L.grounded; };
    natural(s, 3.2, { P, dig, dwell, together }); assert.equal(s.L.resets, 0); const v = (z - s.L.head.z) / 3.2; all.push(v); worst = Math.min(worst, v);
  }
  all.sort((a, b) => a - b); log(t, `36 styles: slowest ${worst.toFixed(1)} m/s, typical ${all[18].toFixed(1)} m/s, body near the floor ${(100 * touch / n).toFixed(0)}% of the time`);
  assert.ok(all[3] > 0.7 && worst > -0.3, `slowest ${all.slice(0, 3)}`); // the hardest two-handed stab is a slam: it jumps on the spot
  assert.ok(all[18] > 1.6); assert.ok(touch / n < 0.12);
});

/** Arms swing about the shoulder: the middle of a pull presses into the wall, its end drifts off it. */
const swing = (s, sec, { r = 0.55, hi = 50, lo = -45, period = 1 } = {}) => { let held = 0, n = 0; s.run(sec, () => { for (let i = 0; i < 2; i++) { const u = (s.t / period + i * 0.5) % 1, on = u < 0.58, a = (on ? hi + (lo - hi) * (u / 0.58) : lo + (hi - lo) * ((u - 0.58) / 0.42)) / 57.3, R = on ? r : r - 0.16 * Math.sin((Math.PI * (u - 0.58)) / 0.42); s.hand(i, i ? 0.22 : -0.22, -0.17 + R * Math.sin(a), -R * Math.cos(a)); } n++; if (s.L.hands.some((h) => h.touching)) held++; }); return held / n; };
test('climbs the way arms really move, whatever the reach, the pace and the length of the pull', (t) => {
  const row = []; for (const [k, o] of Object.entries({ ordinary: {}, 'long arms': { r: 0.68, hi: 55, lo: -50 }, 'short pulls': { r: 0.5, hi: 40, lo: -10, period: 0.7 }, fast: { period: 0.65 }, slow: { period: 1.6 } })) for (const d of [0.25, 0.45]) { const s = new Sim(flat(box(0, 10, -1.5, 5, 10, 1)), { start: v3(0, 3, -1 + d + 0.5) }), y = s.L.head.y; s.L.teleport(v3(0, 3, -0.5 + d), 0, s.input); s.run(0.4, (u) => { for (const i of [0, 1]) s.hand(i, i ? 0.22 : -0.22, 0.2, -0.1 - (d - 0.12) * Math.min(1, 3 * u)); }); const h = swing(s, 5, o); row.push(`${k} ${((s.L.head.y - y) / 5).toFixed(1)} m/s`); assert.ok(s.L.head.y - y > 2.5, `${k}, ${d} m from the wall: ${(s.L.head.y - y).toFixed(2)} m in 5 s`); assert.ok(h > 0.9, `${k}: holding ${h.toFixed(2)}`); assert.ok(s.pen < 0.006, `${s.pen}`); } log(t, row.join(', '));
});
test('climbs over the edge of a ledge and up a trunk; pushes off and drops from a hold like before', () => {
  const s = new Sim(flat(box(0, 1.5, -1.5, 5, 1.5, 1)), { start: v3(0, REST, -0.2) }); let top = null; for (let k = 0; k < 16 && top === null; k++) { swing(s, 0.5); if (s.L.head.z < -0.55 && s.L.head.y > 3.2) top = s.t; } assert.ok(top !== null && top < 6, `${top}`); const c = new Sim(flat(cyl(0, 5, -0.75, 0.3, 5)), { start: v3(0, REST, -0.15) }); swing(c, 4); assert.ok(c.L.head.y > 3, `${c.L.head.y}`);
  const hang = () => { const q = new Sim(flat(box(0, 10, -1.5, 9, 10, 1)), { start: v3(0, 4, -0.2) }); q.run(0.6, () => { q.hand(0, -0.2, 0.1, -0.36); q.hand(1, 0.2, 0.1, -0.36); }); return q; }; const j = hang(); j.run(0.12, (u) => { for (const i of [0, 1]) j.hand(i, i ? 0.2 : -0.2, 0.1 - 0.3 * u, -0.36 - 0.4 * u); }); j.run(0.05, () => { j.hand(0, -0.2, -0.3, 0); j.hand(1, 0.2, -0.3, 0); }); assert.ok(j.L.vel.z > 3 && j.L.vel.y > 1.5, JSON.stringify(j.L.vel)); const f = hang(), y = f.L.head.y; f.run(0.4, () => { f.hand(0, -0.2, 0.1, -0.1); f.hand(1, 0.2, 0.1, -0.1); }); assert.ok(y - f.L.head.y > 0.5, 'lets go at once');
});

test('squeeze to climb: a closed hand stays exactly where it took hold, whatever the arm does; open, it keeps the speed of the pull; never on the floor', () => {
  const wall = () => { const s = new Sim(flat(box(0, 10, -1.5, 9, 10, 1)), { start: v3(0, 4, -0.15) }); s.run(0.25, (u) => { s.hand(0, -0.2, 0.1, -0.2 - 0.12 * u); s.hand(1, 0.2, -0.3, 0); }); return s; }; const s = wall(); assert.ok(s.L.clasp(0)); const at = { ...s.L.hands[0].pos }, y = s.L.head.y; s.run(2, (u) => { s.hand(0, -0.2 + 0.1 * Math.sin(u * 20), 0.1, -0.32 + 0.3 * u); s.hand(1, 0.2, -0.3, 0); }); assert.ok(dist(at, s.L.hands[0].pos) < 1e-9 && Math.abs(s.L.head.y - y) < 0.05, 'pulled away from the wall, and it holds'); s.L.unclasp(0); s.run(0.6, () => { s.hand(0, -0.2, 0.1, 0); s.hand(1, 0.2, -0.3, 0); }); assert.ok(s.L.head.y < y - 0.7, 'and falls once it opens');
  const p = wall(); p.L.clasp(0); p.run(0.25, (u) => { p.hand(0, -0.2, 0.1 - 0.75 * u, -0.32); p.hand(1, 0.2, -0.3, 0); }); const v = p.L.vel.y; assert.ok(v > 2, `${v}`); p.L.unclasp(0); const y1 = p.L.head.y; p.run(0.2, () => { p.hand(0, -0.2, -0.3, 0); p.hand(1, 0.2, -0.3, 0); }); assert.ok(p.L.head.y > y1 + 0.2, 'carried on upwards');
  // up a wall with sloppy arms, closing each hand at the top of its reach and opening it at the bottom
  const c = wall(), was = [false, false]; let low = 9; c.run(6, () => { for (let i = 0; i < 2; i++) { const u = (c.t / 0.9 + i * 0.5) % 1, on = u < 0.6, k = on ? u / 0.6 : (u - 0.6) / 0.4; c.hand(i, i ? 0.22 : -0.22, on ? 0.35 - 0.7 * k : -0.35 + 0.7 * k, on ? -0.36 + 0.24 * k : -0.12 - 0.26 * k * k); if (on) c.L.clasp(i); else if (was[i]) c.L.unclasp(i); was[i] = on; } low = Math.min(low, c.L.head.y); }); assert.ok(c.L.head.y > 7 && low > 3.6, `${c.L.head.y} ${low}`); assert.ok(c.pen < 0.03, `${c.pen}`);
  const f = new Sim(flat(), { start: v3(0, REST, 0) }); f.run(0.4, () => both(f, -0.6)); assert.ok(!f.L.clasp(0) && !f.L.hands[0].hold, 'not the floor'); const a = new Sim(flat(), { start: v3(0, 5, 0) }); a.run(0.05, () => quiet(a)); assert.ok(!a.L.clasp(1), 'not thin air');
});
