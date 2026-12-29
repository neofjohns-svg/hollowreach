// Horror mode: power cuts, noises with no cause, and someone standing at the edge of what you can see.
// None of it touches the game: nothing here can hurt, block or mislead about where the Hush is. Horror set to Mild turns it all off; Flickering lights set to Off keeps the power on.
// The one exception is the fog, which closes in on every runner during a power cut, whatever their settings: it is slow, and it keeps those whose lights stay on from seeing further than the rest.
import { settings } from './settings.js'; import { MASK_RUNNER } from '../shared/collision.js';
const frac = (x) => x - Math.floor(x), hash = (k) => frac(Math.sin(k * 91.7 + 3.1) * 43758.5453), EVERY = 66, clamp = (v) => Math.max(0, Math.min(1, v));
/** How much noise the Hush makes, 0.06..1. In horror mode it can creep: slow is nearly silent, running gives it away. */
export const loudness = (was, v, dt, creeps) => { const want = creeps ? Math.max(0.06, clamp((Math.hypot(v.x, v.y, v.z) - 1.8) / 3)) : 1; return creeps && was !== undefined ? was + (want - was) * Math.min(1, dt * (want > was ? 6 : 2)) : want; };
/** Is the power out at this moment (server time, ms)? Worked out from the clock alone, so it goes for everybody at once. Gives { t, len } in seconds, or null. */
export const powerCut = (now) => { const s = now / 1000, k = Math.floor(s / EVERY), r = hash(k), len = 11 + 6 * hash(k + 0.5), t = s - k * EVERY - (8 + r * (EVERY - 12 - len)); return t >= 0 && t < len ? { t, len } : null; };
/** How far into a power cut the fog has closed in, 0..1. Rolls in over three seconds and lifts over four. */
export const closing = (now) => { const c = powerCut(now); if (!c) return 0; const k = Math.min(clamp(c.t / 3), clamp((c.len - c.t) / 4)); return k * k * (3 - 2 * k); };
/** How much light the mains give, 0..1. flash 0: always all of it. 1: sinks and swells, never a flash. 2: stutters out and back. */
export const mains = (now, flash, horror) => {
  const c = flash && horror ? powerCut(now) : null; if (!c) return 1; const low = horror === 2 ? 0 : 0.015, left = c.len - c.t; if (flash === 1) return 1 - (1 - low) * Math.min(clamp(c.t / 1.3), clamp(left / 1.6));
  return (c.t < 0.7 || left < 0.9) && hash(Math.floor(now / 110)) > 0.5 ? 0.85 : low;
};
export class Eerie {
  constructor(app) { this.app = app; this.reset(); }
  reset() { this.power = 1; this.dip = 0; this.out = false; this.who = null; this.next = 14 + Math.random() * 12; this.noise = 8 + Math.random() * 8; this.steps = null; this.app.level.power = 1; this.app.sound?.duck(1); }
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
      if (d < Math.max(3.6, this.see * 0.36) || W.seen > 2.4 || threat > 0.5) { this.who = null; this.next = (h === 2 ? 16 : 30) + Math.random() * 26; if (look > 0.6 && threat <= 0.5) { this.dip = 1; this.app.sound.play('whisper', { x: eye.x - fwd.x * 0.7, y: eye.y, z: eye.z - fwd.z * 0.7 }, { vol: 0.55, ref: 1, hrtf: true }); } return; }
      if (W.age > 11 || W.lost > 0.6) { this.who = null; this.next = 6 + Math.random() * 14; return; }
      this.app.avatars.object('lurker', { x: W.x, y: W.y, z: W.z }, Math.atan2(dx, dz), 1); return;
    }
    if ((this.next -= dt) > 0 || threat > 0.3 || Math.abs(eye.y - 1) > 2) return; this.next = 1.5; // look for a doorway near the limit of sight, where the fog leaves only a shape
    const near = this.app.map.doorways.filter((p) => { const dx = p.x - eye.x, dz = p.z - eye.z, d = Math.hypot(dx, dz); return d > this.see * 0.5 && d < this.see * 0.86 && (dx * fwd.x + dz * fwd.z) / d > 0.6; }).sort(() => Math.random() - 0.5); for (const p of near.slice(0, 6)) if (this.clear(eye, p)) { this.who = { x: p.x, y: p.y, z: p.z, age: 0, seen: 0, lost: 0 }; return; }
  }
  hear(dt, eye, fwd, threat, h) {
    const S = this.app.sound, from = (d, a = Math.random() * 6.283, y = 0) => ({ x: eye.x + Math.cos(a) * d, y: eye.y + y, z: eye.z + Math.sin(a) * d });
    if (this.steps) { const q = this.steps; if ((q.t -= dt) <= 0) { q.t = 0.5 + Math.random() * 0.08; q.d -= 1.1; S.play('footfall', { x: eye.x - fwd.x * q.d, y: eye.y - 0.4, z: eye.z - fwd.z * q.d }, { vol: 0.9, ref: 2.5, rate: 0.85 + Math.random() * 0.15, hrtf: true }); if (q.d < 2.6 || threat > 0.4) this.steps = null; } }
    if ((this.noise -= dt) > 0 || threat > 0.4) return; this.noise = (h === 2 ? 8 : 15) + Math.random() * (h === 2 ? 10 : 16); const k = Math.random();
    if (k < 0.3) this.steps = { d: 9.5, t: 0 }; else if (k < 0.58) S.play('knock', from(9), { vol: 0.9, ref: 3, rate: 0.8 + Math.random() * 0.3, hrtf: true }); else if (k < 0.78) S.play('door', from(16), { vol: 0.8, ref: 4, rate: 0.5, hrtf: true }); else if (k < 0.9) S.play('creak', from(11), { vol: 0.8, ref: 3, rate: 0.55, hrtf: true }); else S.play('whisper', from(1.2), { vol: 0.4, ref: 1, hrtf: true });
  }
}
