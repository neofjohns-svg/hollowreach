// Horror mode: power cuts, noises with no cause, and someone standing at the edge of what you can see.
// None of it touches the game: nothing here can hurt, block or mislead about where the Hush is. Horror set to Mild turns it all off; Flickering lights set to Off keeps the power on.
// The one exception is the fog, which closes in on every runner during a power cut, whatever their settings: it is slow, and it keeps those whose lights stay on from seeing further than the rest.
import { settings } from './settings.js'; import { MASK_RUNNER } from '../shared/collision.js';
const frac = (x) => x - Math.floor(x), hash = (k) => frac(Math.sin(k * 91.7 + 3.1) * 43758.5453), EVERY = 45, clamp = (v) => Math.max(0, Math.min(1, v));
/** How much noise the Hush makes, 0.06..1. In horror mode it can creep: slow is nearly silent, running gives it away. */
export const loudness = (was, v, dt, creeps) => { const want = creeps ? Math.max(0.06, clamp((Math.hypot(v.x, v.y, v.z) - 1.8) / 3)) : 1; return creeps && was !== undefined ? was + (want - was) * Math.min(1, dt * (want > was ? 6 : 2)) : want; };
/** Is the power out at this moment (server time, ms)? Worked out from the clock alone, so it goes for everybody at once. Gives { t, len } in seconds, or null. */
export const powerCut = (now) => { const s = now / 1000, k = Math.floor(s / EVERY), r = hash(k), len = 17 + 6 * hash(k + 0.5), t = s - k * EVERY - (4 + r * (EVERY - 9 - len)); return t >= 0 && t < len ? { t, len } : null; };
/** How far into a power cut the fog has closed in, 0..1. Rolls in over three seconds and lifts over four. */
export const closing = (now) => { const c = powerCut(now); if (!c) return 0; const k = Math.min(clamp(c.t / 3), clamp((c.len - c.t) / 4)); return k * k * (3 - 2 * k); };
/** How much light the mains give, 0..1. flash 0: always all of it. 1: sinks and swells, never a flash. 2: stutters out and back. */
export const mains = (now, flash, horror) => {
  const c = flash && horror ? powerCut(now) : null; if (!c) return 1; const low = horror === 2 ? 0 : 0.015, left = c.len - c.t; if (flash === 1) return 1 - (1 - low) * Math.min(clamp(c.t / 1.3), clamp(left / 1.6));
  return (c.t < 0.7 || left < 0.9) && hash(Math.floor(now / 110)) > 0.5 ? 0.85 : low;
};
export class Eerie {
  constructor(app) { this.app = app; this.reset(); }
  reset() { this.power = 1; this.dip = 0; this.out = false; this.who = null; this.next = 8 + Math.random() * 8; this.noise = 4 + Math.random() * 5; this.steps = null; this.queue = []; this.heard = []; this.app.level.power = 1; this.app.sound?.duck(1); }
  update(dt, { eye, fwd, now, threat, on, beast, hush, see = 13 }) {
    const A = this.app, S = A.sound, h = settings.horror; if (!on || A.mode !== 'horror' || !A.map?.meta.horror) { if (this.power !== 1 || this.who || this.out) this.reset(); return; }
    this.dip = Math.max(0, this.dip - dt * 1.4); const want = hush ? 1 : mains(now, settings.flash, h) * (settings.flash ? 1 - 0.55 * this.dip : 1); this.power += (want - this.power) * Math.min(1, dt * (settings.flash === 2 ? 30 : 5)); if (Math.abs(this.power - want) < 0.002) this.power = want; A.level.power = this.power;
    const out = settings.flash > 0 && h > 0 && !!powerCut(now); if (out !== this.out) { this.out = out; S.duck(out ? 0 : 1); S.play(out ? 'dying' : 'strike', null, { vol: 0.5 }); }
    if (!h || beast) { this.who = null; return; } this.see = see; this.stand(dt, eye, fwd, threat, h); this.hear(dt, eye, fwd, threat, h);
  }
  /** Can the player see from their eye to a spot chest-high in a doorway? */
  clear(eye, p) { const d = { x: p.x - eye.x, y: 1.5 - eye.y, z: p.z - eye.z }, hit = this.app.loco.world.sphereCast(eye, 0.05, d, MASK_RUNNER); return !hit || hit.t > 0.96; }
  stand(dt, eye, fwd, threat, h) {
    const W = this.who; if (W) {
      const dx = W.x - eye.x, dz = W.z - eye.z, d = Math.hypot(dx, dz), look = (dx * fwd.x + dz * fwd.z) / (d || 1); W.age += dt; W.seen += look > 0.94 ? dt : 0; W.lost = this.clear(eye, W) ? 0 : W.lost + dt;
      if (d < Math.max(3.6, this.see * 0.36) || W.seen > 2.4 || threat > 0.5) { this.who = null; this.next = (h === 2 ? 7 : 13) + Math.random() * 13; if (look > 0.6 && threat <= 0.5) { this.dip = 1; this.app.sound.play('whisper', { x: eye.x - fwd.x * 0.7, y: eye.y, z: eye.z - fwd.z * 0.7 }, { vol: 0.55, ref: 1, hrtf: true }); } return; }
      if (W.age > 11 || W.lost > 0.6) { this.who = null; this.next = 4 + Math.random() * 8; return; }
      this.app.avatars.object('lurker', { x: W.x, y: W.y, z: W.z }, Math.atan2(dx, dz), 1); return;
    }
    if ((this.next -= dt) > 0 || threat > 0.3 || Math.abs(eye.y - 1) > 2) return; this.next = 1.5; // look for a doorway near the limit of sight, where the fog leaves only a shape
    const near = this.app.map.doorways.filter((p) => { const dx = p.x - eye.x, dz = p.z - eye.z, d = Math.hypot(dx, dz); return d > this.see * 0.5 && d < this.see * 0.86 && (dx * fwd.x + dz * fwd.z) / d > 0.6; }).sort(() => Math.random() - 0.5); for (const p of near.slice(0, 6)) if (this.clear(eye, p)) { this.who = { x: p.x, y: p.y, z: p.z, age: 0, seen: 0, lost: 0 }; return; }
  }
  /** Noises with nobody making them. Footsteps behind you come most often; nothing is heard twice running, and it all goes quiet when the Hush itself is near. */
  hear(dt, eye, fwd, threat, h) {
    const S = this.app.sound; if (this.steps) { const q = this.steps; if ((q.t -= dt) <= 0) { q.t = 0.5 + Math.random() * 0.08; q.d -= 1.1; S.play('footfall', { x: eye.x - fwd.x * q.d, y: eye.y - 0.4, z: eye.z - fwd.z * q.d }, { vol: 0.9, ref: 2.5, rate: 0.85 + Math.random() * 0.15, hrtf: true }); if (q.d < 2.6 || threat > 0.4) this.steps = null; } }
    if (threat > 0.4) this.queue.length = 0; for (const q of this.queue) if ((q.t -= dt) <= 0) S.play(q.name, q.pos, { hrtf: true, ...q.o }); if (this.queue.length) this.queue = this.queue.filter((q) => q.t > 0);
    if ((this.noise -= dt) > 0 || threat > 0.4) return; this.noise = ((h === 2 ? 4 : 7) + Math.random() * (h === 2 ? 5 : 7)) * (this.out ? 0.65 : 1); // the dark is busier
    const can = SCARES.filter((q) => !this.heard.includes(q.name)); let k = Math.random() * can.reduce((n, q) => n + q.often, 0); const it = can.find((q) => (k -= q.often) < 0) || can[0]; this.heard.push(it.name); if (this.heard.length > 3) this.heard.shift();
    if (it.name === 'steps') this.steps = { d: 9.5, t: 0 }; else for (const [t, name, pos, o] of it.make(eye, fwd)) this.queue.push({ t, name, pos, o });
  }
}
const R = (a, b) => a + Math.random() * (b - a), list = (n, f) => Array.from({ length: n }, (_, i) => f(i));
/** A spot d metres away: a in radians from straight ahead, y above the ear. */
const spot = (eye, fwd, d, a = Math.random() * 6.283, y = 0) => { const c = Math.cos(a), s = Math.sin(a), l = Math.hypot(fwd.x, fwd.z) || 1, x = fwd.x / l, z = fwd.z / l; return { x: eye.x + (x * c - z * s) * d, y: eye.y + y, z: eye.z + (x * s + z * c) * d }; };
const side = () => (Math.random() < 0.5 ? -1 : 1);
/** often: how likely. make gives [seconds from now, sound, where, how]. */
export const SCARES = [
  { name: 'steps', often: 5 }, // walking up behind you, and stopping
  { name: 'running', often: 2.4, make: (e, f) => { const s = side(), n = 11; return list(n, (i) => { const u = i / (n - 1); return [i * 0.19 + R(0, 0.02), 'footfall', spot(e, f, 3 + 7 * Math.abs(u - 0.5) * 2, s * (2.9 - 2.3 * u), -0.4), { vol: 1, ref: 2.6, rate: R(1.05, 1.25) }]; }); } }, // someone runs past, from behind you to in front
  { name: 'overhead', often: 2.6, make: (e, f) => { const a = R(0, 6.28), n = 13; return list(n, (i) => { const u = i / (n - 1) - 0.5; return [i * 0.17 + (i > 7 ? 0.9 : 0), 'crawl', spot(e, f, Math.max(0.3, Math.abs(u) * 13), u < 0 ? a : a + Math.PI, 2.5), { vol: 0.9, ref: 2.4, rate: R(0.8, 1.1) }]; }); } }, // crawling through the ceiling over your head; it stops, listens, goes on
  { name: 'scratch', often: 2, make: (e, f) => { const a = R(1.2, 5), d = R(5, 8); return list(3, (i) => [i * 1.15, 'scratch', spot(e, f, d - i * 0.8, a + i * 0.28), { vol: 0.75, ref: 2.4, rate: R(0.8, 1.05) }]); } }, // nails along the wall, coming closer
  { name: 'knock', often: 2, make: (e, f) => { const p = spot(e, f, 9), again = Math.random() < 0.5; return [[0, 'knock', p, { vol: 0.9, ref: 3, rate: R(0.8, 1.1) }], ...(again ? [[3.2, 'knock', spot(e, f, 4.5, Math.PI), { vol: 0.9, ref: 2.4, rate: 0.75 }]] : [])]; } }, // and sometimes it is answered, right behind you
  { name: 'slam', often: 1.6, make: (e, f) => [[0, 'creak', spot(e, f, 10, 2.4), { vol: 0.6, ref: 3, rate: 0.6 }], [1.1, 'slam', spot(e, f, 10, 2.4), { vol: 1, ref: 4, rate: R(0.8, 1) }]] },
  { name: 'giggle', often: 1.6, make: (e, f) => [[0, 'giggle', spot(e, f, R(7, 11), R(2, 4.3)), { vol: 0.75, ref: 3, rate: R(0.85, 1.05) }]] }, // a child, somewhere there are none
  { name: 'sobbing', often: 1.4, make: (e, f) => { const p = spot(e, f, 12); return [[0, 'sob', p, { vol: 0.7, ref: 3.4, rate: 0.95 }], [3.6, 'sob', p, { vol: 0.8, ref: 3.4, rate: 0.88 }]]; } },
  { name: 'dragging', often: 1.8, make: (e, f) => { const a = R(1.6, 4.6), s = side(); return list(3, (i) => [i * 2.1, 'drag', spot(e, f, 8 - i * 0.9, a + s * i * 0.35, -0.6), { vol: 0.9, ref: 2.8, rate: R(0.85, 1) }]); } }, // something heavy, pulled along the carpet
  { name: 'musicbox', often: 1.2, make: (e, f) => [[0, 'musicbox', spot(e, f, 13), { vol: 0.55, ref: 4, rate: R(0.84, 0.95) }]] }, // the party again
  { name: 'phone', often: 1.1, make: (e, f) => { const p = spot(e, f, 14); return [[0, 'phone', p, { vol: 0.6, ref: 4 }], [3.4, 'phone', p, { vol: 0.6, ref: 4 }]]; } }, // rings twice, and somebody picks it up
  { name: 'groan', often: 1.6, make: (e, f) => [[0, 'groan', spot(e, f, 16, undefined, 3), { vol: 1, ref: 6, rate: R(0.75, 1) }]] }, // the building
  { name: 'static', often: 1.2, make: (e, f) => [[0, 'static', spot(e, f, 7), { vol: 0.5, ref: 2.6, rate: R(0.9, 1.1) }]] },
  { name: 'whisper', often: 1.8, make: (e, f) => list(1 + Math.floor(Math.random() * 3), (i) => [i * R(0.9, 1.4), 'whisper', spot(e, f, 1.1, (i % 2 ? -1 : 1) * R(1.8, 2.6)), { vol: 0.45, ref: 1, rate: R(0.85, 1.1) }]) }, // from one ear to the other
  { name: 'door', often: 1.2, make: (e, f) => [[0, 'door', spot(e, f, 15), { vol: 0.8, ref: 4, rate: 0.5 }]] },
];
