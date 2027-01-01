// Horror mode: power cuts, noises with no cause, and, while the power is out, someone standing at the edge of what you can see.
// None of it touches the game: nothing here can hurt, block or mislead about where the Hush is. Horror set to Mild turns it all off; Flickering lights set to Off keeps the power on.
// The one exception is the fog, which closes in on every runner during a power cut, whatever their settings: it is slow, and it keeps those whose lights stay on from seeing further than the rest.
import { settings } from './settings.js'; import { MASK_RUNNER } from '../shared/collision.js'; import { baseOf } from '../shared/maps/index.js'; import { STRIDE } from './shade.js';
const frac = (x) => x - Math.floor(x), hash = (k) => frac(Math.sin(k * 91.7 + 3.1) * 43758.5453), EVERY = 25, clamp = (v) => Math.max(0, Math.min(1, v));
/** How much noise the Hush makes, 0.06..1. In horror mode it can creep: slow is nearly silent, running gives it away. */
export const loudness = (was, v, dt, creeps) => { const want = creeps ? Math.max(0.06, clamp((Math.hypot(v.x, v.y, v.z) - 1.8) / 3)) : 1; return creeps && was !== undefined ? was + (want - was) * Math.min(1, dt * (want > was ? 6 : 2)) : want; };
/** Is the power out at this moment (server time, ms)? Worked out from the clock alone, so it goes for everybody at once. Gives { t, len } in seconds, or null. */
export const powerCut = (now) => { const s = now / 1000, k = Math.floor(s / EVERY), r = hash(k), len = 17 + 2 * hash(k + 0.5), t = s - k * EVERY - (2 + r); return t >= 0 && t < len ? { t, len } : null; };
/** How far into a power cut the fog has closed in, 0..1. Rolls in over three seconds and lifts over four. */
export const closing = (now) => { const c = powerCut(now); if (!c) return 0; const k = Math.min(clamp(c.t / 3), clamp((c.len - c.t) / 4)); return k * k * (3 - 2 * k); };
/** How much light the mains give, 0..1. flash 0: always all of it. 1: sinks and swells, never a flash. 2: stutters out and back. */
export const mains = (now, flash, horror) => {
  const c = flash && horror ? powerCut(now) : null; if (!c) return 1; const low = horror === 2 ? 0 : 0.015, left = c.len - c.t; if (flash === 1) return 1 - (1 - low) * Math.min(clamp(c.t / 1.3), clamp(left / 1.6));
  return (c.t < 0.7 || left < 0.9) && hash(Math.floor(now / 110)) > 0.5 ? 0.85 : low;
};
/** Where it stands, as a share of how far one can see: just inside the edge of the fog. Come nearer than NEAR and it draws back into the dark; by GONE there is nothing left of it. */
const EDGE = [0.74, 0.93], NEAR = 0.68, GONE = 0.5, GLOW = 0.55, LOOKED = 1; // LOOKED: seconds from being looked at to being gone, the last quarter of one spent fading.
// GLOW: how much of it shows without any light at all
/** The one that runs: how long its feet are heard before it is seen (s), and how near it ever comes (m). */
const LEAD = 1.15, SHY = 9;
/** How often a player gets to see either of them in one game: this likely never, this likely once, else twice. And when at the earliest and latest (s), if the dark allows. */
export const NEVER = 0.3, ONCE = 0.55, WHEN = [22, 195], AGAIN = 240;
export class Eerie {
  constructor(app) { this.app = app; this.due = []; this.game = null; this.reset(); }
  /** A new game: chance decides, for this player alone, how many times something will be there, when, and which of the two. */
  plan(now) { const r = Math.random(), n = r < NEVER ? 0 : r < NEVER + ONCE ? 1 : 2, runs = this.app.map?.meta.horror?.runner; this.began = now; this.due = Array.from({ length: n }, () => ({ at: now + R(...WHEN) * 1000, run: !!runs && Math.random() < 0.55 })).sort((a, b) => a.at - b.at); }
  reset() { this.power = 1; this.dip = 0; this.out = false; this.who = null; this.next = 0; this.cue = true; this.noise = 4 + Math.random() * 5; this.steps = null; this.run = null; this.wait = 9 + Math.random() * 10; this.app.shade?.hide(); this.queue = []; this.heard = []; this.copy = null; this.idle = 9; this.app.level.power = 1; this.app.sound?.duck(1); }
  update(dt, { eye, fwd, now, threat, on, beast, hush, see = 13, game = 0 }) {
    if (on && (game !== this.game || (!game && now - this.began > AGAIN * 1000))) { this.game = game; this.plan(now); } const A = this.app, S = A.sound, h = settings.horror; if (!on || A.mode !== 'horror' || !A.map?.meta.horror) { if (this.power !== 1 || this.who || this.out) this.reset(); return; }
    this.dip = Math.max(0, this.dip - dt * 1.4); const want = hush ? 1 : mains(now, settings.flash, h) * (settings.flash ? 1 - 0.55 * this.dip : 1); this.power += (want - this.power) * Math.min(1, dt * (settings.flash === 2 ? 30 : 5)); if (Math.abs(this.power - want) < 0.002) this.power = want; A.level.power = this.power;
    const out = settings.flash > 0 && h > 0 && !!powerCut(now); if (out !== this.out) { this.out = out; S.duck(out ? 0 : 1); const [off, back] = A.map.meta.horror.power || ['dying', 'strike']; S.play(out ? off : back, null, { vol: 0.5 }); }
    if (!h || beast) { this.who = null; if (this.run) { this.run = null; A.shade?.hide(); } return; } this.see = see; const due = this.due[0] && now >= this.due[0].at ? this.due[0] : null; if (this.who || (due && !due.run)) this.stand(dt, eye, fwd, threat, h, powerCut(now)); if (this.run || (due?.run && A.map.meta.horror.runner)) this.dash(dt, eye, fwd, now, threat, h); this.hear(dt, eye, fwd, threat, h);
  }
  /** Can the player see from their eye to someone's chest at a spot? */
  clear(eye, p) { const d = { x: p.x - eye.x, y: (p.y || 0) + 1.5 - eye.y, z: p.z - eye.z }, hit = this.app.loco.world.sphereCast(eye, 0.05, d, MASK_RUNNER); return !hit || hit.t > 0.96; }
  /** Only while the power is out, and gone before it is back. Everybody has their own: where, when and how tall is left to chance on each headset, and nobody else is told. */
  stand(dt, eye, fwd, threat, h, cut) {
    const left = cut ? cut.len - cut.t : 0; if (left < 1) { this.who = null; this.cue = true; return; } if (this.cue) { this.cue = false; this.next = 2.5 + Math.random() * (h === 2 ? 2.5 : 5) - cut.t; }
    const W = this.who; if (W) {
      const dx = W.x - eye.x, dz = W.z - eye.z, d = Math.hypot(dx, dz), far = d / this.see, look = (dx * fwd.x + dz * fwd.z) / (d || 1); W.age += dt; if (W.seen || (look > 0.94 && W.k > 0.5 && !W.lost)) { if (!W.seen) this.due.shift(); /* that was it, for now */ W.seen += dt; } /* counts from the first look, whether or not they look away again */ W.lost = this.clear(eye, W) ? 0 : W.lost + dt;
      if (!W.off && (far < NEAR || W.seen > LOOKED - 0.25 || threat > 0.5)) { W.off = true; if (threat <= 0.5 && (far < NEAR ? look > 0.6 : Math.random() < 0.35)) { this.dip = 1; this.app.sound.play('whisper', { x: eye.x - fwd.x * 0.7, y: eye.y, z: eye.z - fwd.z * 0.7 }, { vol: 0.55, ref: 1, hrtf: true }); } } // walked up to, or looked at
      if (W.age > 11 || W.lost > 0.6) W.off = true; W.k = clamp(W.k + dt * (W.off ? -4 : 2)); const k = W.k * W.k * (3 - 2 * W.k) * clamp((far - GONE) / (NEAR - GONE)) * Math.min(1, left - 1); if (W.off && (W.k <= 0 || k <= 0) || far > 1.15) { this.who = null; this.next = (h === 2 ? 1.8 : 4) + Math.random() * 3.5; return; }
      if (k > 0) this.app.avatars.object('lurker', { x: W.x, y: W.y, z: W.z }, Math.atan2(dx, dz) + W.turn + 0.05 * Math.sin(W.age * 0.7 + W.turn * 9), [W.wide, W.tall, W.wide], [k, k, k], GLOW * k); return;
    }
    if ((this.next -= dt) > 0 || threat > 0.3 || left < 3.5) return; this.next = 0.35; const p = this.place(eye, fwd); if (p) this.who = { x: p.x, y: p.y, z: p.z, age: 0, seen: 0, lost: 0, k: 0, off: false, turn: R(-0.22, 0.22), tall: R(0.95, 1.1), wide: R(0.94, 1.05) };
  }
  /** Somewhere to stand at the edge of the fog, where there is only just a shape: now and then in a doorway, else on any clear bit of floor. */
  place(eye, fwd) {
    const lo = this.see * EDGE[0], hi = this.see * EDGE[1], D = this.app.map.doorways, W = this.app.loco.world, free = (p) => [0.5, 1, 1.7].every((h) => W.distance({ x: p.x, y: p.y + h, z: p.z }, 1, MASK_RUNNER) > 0.24), room = (p) => free(p) && !W.sphereCast({ x: p.x, y: p.y + 0.45, z: p.z }, 0.2, { x: 0, y: 1.95, z: 0 }, MASK_RUNNER); if (D && Math.abs(eye.y - 1) <= 2) { const at = D.filter((p) => { const dx = p.x - eye.x, dz = p.z - eye.z, d = Math.hypot(dx, dz); return d > lo && d < hi && (dx * fwd.x + dz * fwd.z) / d > 0.6; }).sort(() => Math.random() - 0.5).slice(0, 6).map((p) => { const dx = p.x - eye.x, dz = p.z - eye.z, l = Math.hypot(dx, dz), k = R(0.4, Math.max(0.45, Math.min(1.5, this.see * 0.97 - l))) / l, s = R(-0.55, 0.55) / l; return { x: p.x + dx * k - dz * s, y: p.y || 0, z: p.z + dz * k + dx * s }; }).find((p) => free(p) && this.clear(eye, p)); if (at && Math.random() < 0.4) return at; } // a step or two behind the frame, looking through; not always, or two people side by side would share one
    for (let k = 0; k < 24; k++) { const q = spot(eye, fwd, R(lo, hi), R(-0.85, 0.85), 0.5), d = { x: q.x - eye.x, y: q.y - eye.y, z: q.z - eye.z }; if (W.sphereCast(eye, 0.25, d, MASK_RUNNER)) continue; const g = W.sphereCast(q, 0.06, { x: 0, y: -4.5, z: 0 }, MASK_RUNNER); if (!g || g.ny < 0.8) continue; const p = { x: q.x, y: q.y - 4.5 * g.t - 0.06, z: q.z }; if (!room(p) || !this.clear(eye, p)) continue; return p; }
    return null;
  }
  /** In the forest something runs past, far enough off that nobody could say what: only this player sees it, and hears it, louder than anything that thin has a right to be. Best of all just as the light comes back: the feet come first, out of the dark. */
  dash(dt, eye, fwd, now, threat, h) {
    const A = this.app, X = this.run, S = A.sound; if (X) {
      X.t += dt; const s = (X.t - LEAD) * X.v, P = X.path, n = P.length - 1, at = (q) => { const i = Math.max(0, Math.min(n - 1, Math.floor(q))), k = clamp(q - i), a = P[i], b = P[i + 1]; return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k }; }, step = Math.floor((s / X.stride) * 2); // one a metre: P[i] is i metres along
      if (step !== X.step) { X.step = step; const o = s < 0 ? -s : 0, p = at(s), a = P[0], b = P[1], f = { x: p.x - (b.x - a.x) * o, y: p.y, z: p.z - (b.z - a.z) * o }, near = 1 - 0.35 * clamp(o / 9), past = s > n ? Math.exp(-(s - n) / 5) : 1, foot = R(0.72, 0.84); S.play('thump', f, { vol: 1.5 * near * past, ref: 7, rate: 1.25 * foot, hrtf: true }); S.play(A.map.meta.horror.step || 'footfall', f, { vol: 1.5 * near * past, ref: 6, rate: foot, hrtf: true }); }
      if (s > n + 9) { this.run = null; A.shade?.hide(); this.wait = (h === 2 ? 14 : 22) + Math.random() * 16; return; } if (s <= 0 || s >= n) return A.shade?.hide();
      const p = at(s), q = at(Math.min(n, s + 0.6)), r = at(Math.max(0, s - 0.6)), k = Math.min(1, s / 1.6, (n - s) / 1.6) * (threat > 0.6 ? 0.4 : 1), lit = this.power, g = A.loco.world.sphereCast({ x: p.x, y: p.y + 0.9, z: p.z }, 0.1, { x: 0, y: -1.9, z: 0 }, MASK_RUNNER), ground = g ? p.y + 0.8 - 1.9 * g.t : p.y; X.y = X.y === undefined ? ground : X.y + (ground - X.y) * Math.min(1, dt * 22); p.y = X.y; /* its feet on what is really there */ A.shade?.draw(p, Math.atan2(r.x - q.x, r.z - q.z), (s / X.stride) % 1, k, A.map.meta.horror.fog.map((v) => v * (0.4 + 0.72 * lit)), eye, X.t); return;
    }
    if ((this.wait -= dt) > 0 || threat > 0.3) return; const cut = this.out ? powerCut(now) : null, left = cut ? cut.len - cut.t : 0; // when: with the moon out and staying out, or in the last moment of the dark; now and then right in the middle of it
    if (cut ? !(left < LEAD + 0.1 && left > LEAD - 0.7) && !(left > 6 && cut.t > 4 && Math.random() < dt * 0.02) : powerCut(now + 3200)) return; this.wait = 0.08; const path = this.trail(eye, fwd); if (path) { this.due.shift(); this.run = { path, t: 0, v: R(8.2, 9.6), stride: STRIDE * R(0.94, 1.06), step: null }; }
  }
  /** A line across what the player is looking at, a point for every metre: over ground it could run on, from behind one thing to behind another, never nearer than SHY. */
  trail(eye, fwd) {
    const W = this.app.loco.world, floor = (x, z, y) => { const g = W.sphereCast({ x, y, z }, 0.12, { x: 0, y: -9, z: 0 }, MASK_RUNNER); return g && g.ny > 0.65 ? y - 9 * g.t - 0.12 : null; }; for (let k = 0; k < 14; k++) {
      const c = spot(eye, fwd, R(SHY + 1.2, 13.5), R(-0.5, 0.5), 0), a = Math.atan2(c.x - eye.x, c.z - eye.z) + (Math.random() < 0.5 ? 1 : -1) * (Math.PI / 2 + R(-0.3, 0.3)), d = { x: Math.sin(a), z: Math.cos(a) }, y0 = floor(c.x, c.z, eye.y + 2.2); if (y0 === null) continue; const mid = { x: c.x, y: y0, z: c.z }; if (!this.clear(eye, mid)) continue;
      const go = (s) => { const out = []; let p = mid; for (let i = 1; i <= 12; i++) { const x = c.x + d.x * s * i, z = c.z + d.z * s * i, y = floor(x, z, p.y + 1.6), q = { x, y, z }, half = y === null ? null : floor((x + p.x) / 2, (z + p.z) / 2, p.y + 1.6); if (half === null || Math.abs(y - p.y) > 0.45 || Math.abs(half - (y + p.y) / 2) > 0.22 || Math.hypot(x - eye.x, z - eye.z) < SHY || W.sphereCast({ ...p, y: p.y + 1.1 }, 0.28, { x: x - p.x, y: y - p.y, z: z - p.z }, MASK_RUNNER)) break; out.push(q); p = q; } return out; }, before = go(-1), after = go(1); if (before.length < 4 || after.length < 4 || before.length + after.length < 11) continue; return [...before.reverse(), mid, ...after];
    } return null;
  }
  /** The player put a hand down. If something is copying them, it takes a step too, a moment later. */
  touch(eye, fwd) { this.idle = 0; const C = this.copy; if (!C) return; C.quiet = 0; if (C.t < 0.16) return; C.t = 0; C.n++; C.d = Math.max(2.3, C.d - 0.3); this.queue.push({ t: 0.17, name: C.step, pos: spot(eye, fwd, C.d, Math.PI + (C.n % 2 ? 0.12 : -0.12), -0.5), o: { vol: 0.95, ref: 2.4, rate: R(0.82, 0.95) } }); }
  /** Noises with nobody making them. Footsteps behind you come most often; nothing is heard twice running, and it all goes quiet when the Hush itself is near. */
  hear(dt, eye, fwd, threat, h) {
    const S = this.app.sound, id = baseOf(this.app.map.id), step = this.app.map.meta.horror.step || 'footfall'; if (this.steps) { const q = this.steps; if ((q.t -= dt) <= 0) { q.t = 0.5 + Math.random() * 0.08; q.d -= 1.1; S.play(step, { x: eye.x - fwd.x * q.d, y: eye.y - 0.4, z: eye.z - fwd.z * q.d }, { vol: 0.9, ref: 2.5, rate: 0.85 + Math.random() * 0.15, hrtf: true }); if (q.d < 2.6 || threat > 0.4) this.steps = null; } }
    this.idle += dt; if (this.copy) { const C = this.copy; C.t += dt; C.quiet += dt; C.left -= dt; if (C.n > 1 && C.quiet > 0.7) { // you stopped. It takes two more
      for (const [t, d] of [[0, 0.5], [0.62, 1]]) this.queue.push({ t, name: step, pos: spot(eye, fwd, Math.max(1.6, C.d - d), Math.PI, -0.5), o: { vol: 1, ref: 2.4, rate: 0.8 } }); this.copy = null; } else if (C.left < 0 || threat > 0.4) this.copy = null; }
    if (threat > 0.4) this.queue.length = 0; for (const q of this.queue) if ((q.t -= dt) <= 0) S.play(q.name, q.pos, { hrtf: true, ...q.o }); if (this.queue.length) this.queue = this.queue.filter((q) => q.t > 0);
    if ((this.noise -= dt) > 0 || threat > 0.4) return; this.noise = ((h === 2 ? 4 : 7) + Math.random() * (h === 2 ? 5 : 7)) * (this.out ? 0.65 : 1); // the dark is busier
    const can = SCARES.filter((q) => !this.heard.includes(q.name) && (!q.on || q.on.includes(id)) && (q.name !== 'copying' || this.idle < 1.2)); // nothing to copy when you are standing still
    let k = Math.random() * can.reduce((n, q) => n + q.often, 0); const it = can.find((q) => (k -= q.often) < 0) || can[0]; this.heard.push(it.name); if (this.heard.length > 3) this.heard.shift();
    if (it.name === 'steps') this.steps = { d: 9.5, t: 0 }; else if (it.name === 'copying') this.copy = { step, d: 4.6, n: 0, t: 1, quiet: 0, left: 14 }; else for (const [t, name, pos, o] of it.make(eye, fwd, step)) this.queue.push({ t, name, pos, o });
  }
}
const R = (a, b) => a + Math.random() * (b - a), list = (n, f) => Array.from({ length: n }, (_, i) => f(i));
/** A spot d metres away: a in radians from straight ahead, y above the ear. */
const spot = (eye, fwd, d, a = Math.random() * 6.283, y = 0) => { const c = Math.cos(a), s = Math.sin(a), l = Math.hypot(fwd.x, fwd.z) || 1, x = fwd.x / l, z = fwd.z / l; return { x: eye.x + (x * c - z * s) * d, y: eye.y + y, z: eye.z + (x * s + z * c) * d }; };
const side = () => (Math.random() < 0.5 ? -1 : 1);
const IN = ['backrooms', 'lab', 'mall'], UNDER = [...IN, 'mines'];
/** often: how likely. on: only on these maps. make(eye, fwd, step) gives [seconds from now, sound, where, how]; step is what the ground there sounds like underfoot. */
export const SCARES = [
  // ---- feet
  { name: 'steps', often: 5 }, // walking up behind you, and stopping
  { name: 'copying', often: 3 }, // in time with your own hands, and one step too many when you stop
  { name: 'running', often: 2.6, make: (e, f, step) => { const s = side(), n = 11; return list(n, (i) => { const u = i / (n - 1); return [i * 0.19 + R(0, 0.02), step, spot(e, f, 3 + 7 * Math.abs(u - 0.5) * 2, s * (2.9 - 2.3 * u), -0.4), { vol: 1, ref: 2.6, rate: R(1.05, 1.25) }]; }); } }, // past you, from behind to in front
  { name: 'charging', often: 1.8, make: (e, f, step) => { const a = Math.random() < 0.6 ? Math.PI + R(-0.5, 0.5) : R(-0.6, 0.6); let t = 0; return list(15, (i) => { t += Math.max(0.15, 0.52 - i * 0.045); return [t, step, spot(e, f, 13 - i * 0.77, a, -0.4), { vol: Math.min(1.1, 0.6 + i * 0.04), ref: 2.8, rate: 0.85 + i * 0.03 }]; }); } }, // a slow walk that breaks into a run, straight at you, and stops dead
  { name: 'circling', often: 2, make: (e, f, step) => { const s = side(), a = R(0, 6.28), n = 16; return list(n, (i) => [i * 0.5 + R(0, 0.06), step, spot(e, f, 5 - i * 0.09, a + s * i * 0.42, -0.5), { vol: 0.85, ref: 2.4, rate: R(0.85, 0.98) }]); } }, // all the way round you
  { name: 'pacing', often: 1.6, make: (e, f, step) => { const a = R(1.3, 5), n = 16; return list(n, (i) => { const k = i % 8, u = (i < 8 ? k : 7 - k) / 7 - 0.5; return [i * 0.56 + (i > 7 ? 0.8 : 0), step, spot(e, f, 6.5, a + u * 1.1, -0.5), { vol: 0.8, ref: 2.6, rate: R(0.84, 0.95) }]; }); } }, // up and down, thinking about it
  { name: 'limping', often: 1.8, make: (e, f, step) => { const a = Math.PI + R(-0.9, 0.9); return list(6, (i) => i).flatMap((i) => { const p = spot(e, f, 9 - i * 1.05, a, -0.6); return [[i * 1.35, step, p, { vol: 0.95, ref: 2.6, rate: 0.8 }], [i * 1.35 + 0.42, 'drag', p, { vol: 0.5, ref: 2.4, rate: R(1.7, 2) }]]; }); } }, // one good leg
  { name: 'barefoot', often: 2, make: (e, f) => { const a = Math.PI + R(-0.6, 0.6); return list(9, (i) => [i * 0.62 + R(0, 0.07), 'wetstep', spot(e, f, 6.4 - i * 0.5, a + (i % 2 ? 0.07 : -0.07), -0.7), { vol: 0.8, ref: 2.2, rate: R(0.85, 1.02) }]); } }, // wet, bare, and in no hurry
  { name: 'scurrying', often: 1.6, make: (e, f) => { const a = R(1.4, 4.9), s = side(); return list(18, (i) => [i * 0.082 + (i > 10 ? 0.7 : 0), 'wetstep', spot(e, f, 5.5 + Math.sin(i * 0.5) * 0.8, a + s * i * 0.11, -0.8), { vol: 0.5, ref: 2.2, rate: R(1.5, 1.8) }]); } }, // something small, on more than two feet
  { name: 'procession', often: 1.3, make: (e, f, step) => { const a = R(0, 6.28); return list(4, (w) => w).flatMap((w) => list(8, (i) => [i * 0.6 + w * 0.13 + R(0, 0.05), step, spot(e, f, 9 - i * 0.35 + w * 0.8, a + (w - 1.5) * 0.16, -0.5), { vol: 0.6, ref: 3, rate: 0.82 + w * 0.05 }])); } }, // several of them, who all stop at once
  { name: 'upstairs', often: 1.8, on: IN, make: (e, f) => { const a = R(0, 6.28); return list(9, (i) => [i * 0.72 + R(0, 0.05), 'boot', spot(e, f, Math.max(0.4, Math.abs(i - 4) * 0.95), i < 4 ? a : a + Math.PI, 3.2), { vol: 0.9, ref: 2.6, rate: R(0.55, 0.65) }]); } }, // heavy boots on the floor above
  // ---- everything else
  { name: 'overhead', often: 2, on: UNDER, make: (e, f) => { const a = R(0, 6.28), n = 13; return list(n, (i) => { const u = i / (n - 1) - 0.5; return [i * 0.17 + (i > 7 ? 0.9 : 0), 'crawl', spot(e, f, Math.max(0.3, Math.abs(u) * 13), u < 0 ? a : a + Math.PI, 2.5), { vol: 0.9, ref: 2.4, rate: R(0.8, 1.1) }]; }); } }, // crawling over your head; it stops, listens, goes on
  { name: 'scratch', often: 1.5, make: (e, f) => { const a = R(1.2, 5), d = R(5, 8); return list(3, (i) => [i * 1.15, 'scratch', spot(e, f, d - i * 0.8, a + i * 0.28), { vol: 0.75, ref: 2.4, rate: R(0.8, 1.05) }]); } },
  { name: 'knock', often: 1.5, on: IN, make: (e, f) => { const p = spot(e, f, 9), again = Math.random() < 0.5; return [[0, 'knock', p, { vol: 0.9, ref: 3, rate: R(0.8, 1.1) }], ...(again ? [[3.2, 'knock', spot(e, f, 4.5, Math.PI), { vol: 0.9, ref: 2.4, rate: 0.75 }]] : [])]; } }, // and sometimes it is answered, right behind you
  { name: 'slam', often: 1.2, on: IN, make: (e, f) => [[0, 'creak', spot(e, f, 10, 2.4), { vol: 0.6, ref: 3, rate: 0.6 }], [1.1, 'slam', spot(e, f, 10, 2.4), { vol: 1, ref: 4, rate: R(0.8, 1) }]] },
  { name: 'dragging', often: 1.5, make: (e, f) => { const a = R(1.6, 4.6), s = side(); return list(3, (i) => [i * 2.1, 'drag', spot(e, f, 8 - i * 0.9, a + s * i * 0.35, -0.6), { vol: 0.9, ref: 2.8, rate: R(0.85, 1) }]); } },
  { name: 'musicbox', often: 1, on: ['backrooms', 'mall'], make: (e, f) => [[0, 'musicbox', spot(e, f, 13), { vol: 0.55, ref: 4, rate: R(0.84, 0.95) }]] },
  { name: 'phone', often: 0.9, on: IN, make: (e, f) => { const p = spot(e, f, 14); return [[0, 'phone', p, { vol: 0.6, ref: 4 }], [3.4, 'phone', p, { vol: 0.6, ref: 4 }]]; } }, // rings twice, and somebody picks it up
  { name: 'groan', often: 1.2, on: UNDER, make: (e, f) => [[0, 'groan', spot(e, f, 16, undefined, 3), { vol: 1, ref: 6, rate: R(0.75, 1) }]] },
  { name: 'static', often: 1, on: IN, make: (e, f) => [[0, 'static', spot(e, f, 7), { vol: 0.5, ref: 2.6, rate: R(0.9, 1.1) }]] },
  { name: 'whisper', often: 1.5, make: (e, f) => list(1 + Math.floor(Math.random() * 3), (i) => [i * R(0.9, 1.4), 'whisper', spot(e, f, 1.1, (i % 2 ? -1 : 1) * R(1.8, 2.6)), { vol: 0.45, ref: 1, rate: R(0.85, 1.1) }]) },
  { name: 'door', often: 0.9, on: IN, make: (e, f) => [[0, 'door', spot(e, f, 15), { vol: 0.8, ref: 4, rate: 0.5 }]] },
  { name: 'trolley', often: 1.4, on: ['lab'], make: (e, f) => { const a = R(1.4, 4.8), s = side(); return list(6, (i) => i).flatMap((i) => { const p = spot(e, f, 8, a + s * i * 0.2, -0.3); return [[i * 0.62, 'creak', p, { vol: 0.5, ref: 2.6, rate: R(1.5, 1.75) }], [i * 0.62 + 0.3, 'metal', p, { vol: 0.14, ref: 2.4, rate: R(1.3, 1.6) }]]; }); } }, // a squeaking wheel, going by with nobody pushing
  { name: 'shutter', often: 1.4, on: ['mall'], make: (e, f) => { const p = spot(e, f, 11); return [...list(9, (i) => [i * 0.075 + R(0, 0.03), 'metal', p, { vol: 0.5 - i * 0.035, ref: 3.4, rate: R(0.55, 0.8) }]), [1.5, 'slam', p, { vol: 0.8, ref: 4, rate: 0.75 }]]; } }, // somebody shakes a shop front
  { name: 'pickaxe', often: 1.8, on: ['mines'], make: (e, f) => { const p = spot(e, f, 15, undefined, -0.5); return list(6, (i) => [i * 1.25, i === 5 ? 'slam' : 'metal', p, { vol: i === 5 ? 0.6 : 0.65, ref: 4.5, rate: i === 5 ? 1.3 : R(0.72, 0.8) }]); } }, // still digging, down there. Then it stops
  { name: 'rockfall', often: 1.5, on: ['mines'], make: (e, f) => { const a = R(0, 6.28); return list(11, (i) => [i * 0.09 + R(0, 0.12), i % 3 ? 'gravel' : 'stone', spot(e, f, 9 + R(-1, 1), a + R(-0.15, 0.15), R(-0.8, 0.6)), { vol: R(0.4, 0.9), ref: 3, rate: R(0.55, 0.95) }]); } },
  { name: 'twigs', often: 3, on: ['forest'], make: (e, f) => { const a = R(1.2, 5), s = side(); return list(5, (i) => [i * R(1, 1.5), 'snap', spot(e, f, 10 - i * 1.5, a + s * i * 0.3, -0.8), { vol: 0.75, ref: 2.8, rate: R(0.75, 1.15) }]); } }, // one, then another, each a little nearer
  { name: 'treetops', often: 2, on: ['forest'], make: (e, f) => { const a = R(0, 6.28); return list(9, (i) => [i * 0.3 + (i > 5 ? 0.9 : 0), i % 3 === 2 ? 'snap' : 'leaves', spot(e, f, Math.max(0.5, Math.abs(i - 4) * 1.5), i < 4 ? a : a + Math.PI, 4), { vol: 0.8, ref: 2.8, rate: R(0.7, 1) }]); } }, // branch to branch, above you
  { name: 'gust', often: 1.3, on: ['forest', 'mines'], make: (e, f) => [[0, 'gust', spot(e, f, 8), { vol: 0.7, ref: 5, rate: R(0.75, 1) }]] },
];
