// What is left behind: heads, arms, halves and whole bodies, and the mess. Local only: nothing here affects the game.
import * as THREE from 'three'; import { MASK_RUNNER } from '../shared/collision.js';
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), V3 = (p) => new THREE.Vector3(p.x, p.y, p.z), ONE = new THREE.Vector3(), R = (a, b) => a + Math.random() * (b - a), KEEP = { splat: 150, run: 64, pool: 12, print: 64, mprint: 44 }, LAST = 75, MX = new THREE.Matrix4();
export const RED = [0.42, 0.005, 0.01], DEEP = [0.2, 0.001, 0.004];
/** Where each piece is open, in its own space: [place, way out, how hard it bleeds]. */
const v = (...a) => new THREE.Vector3(...a), BELLY = [v(0, -0.02, -0.02), v(0, -1, 0), 1.25], SHOULDER = [-1, 1].map((k) => [v(k * 0.18, 0.09, -0.04), v(k, -0.35, 0).normalize(), 0.75]), WOUNDS = { body: [[v(0, 0.19, 0), v(0, 1, 0), 1]], corpse: [], lower: [[v(0, -0.02, -0.02), v(0, 1, 0), 0.7]], arm: [[v(0, 0.36, 0), v(0, 1, 0), 0.6]], pelt: [] };
const wounds = (p) => { const l = [...WOUNDS[p.kind]]; if (p.gone & 4) l.push(BELLY); for (const i of [0, 1]) if ((p.gone || 0) & (1 << i)) l.push(SHOULDER[i]); return l; }, SIZE = { head: 0.15, arm: 0.075, lower: 0.13, pelt: 0.06 };
export class Props {
  constructor(drops) { this.list = []; this.gibs = []; this.marks = []; this.drops = drops; this.sound = () => {}; }
  clear() { this.list.length = this.gibs.length = this.marks.length = 0; }
  /** Something gives way: a burst mostly the way it was pulled, then everything that comes with it. k: how big. guts: from the belly. */
  burst(pos, world, dir, k = 1, guts = false) {
    const D = dir && dir.lengthSq() > 1e-4 ? dir.clone().normalize() : new THREE.Vector3(0, 1, 0), d = this.drops; d.burst(pos, RED, 120 * k, 3.6, 1.7, 1.1); d.burst(pos, DEEP, 70 * k, 1.8, 1.4, 1.5); d.jet(pos, D, RED, 60 * k, 4.6, 0.32, 1.5, 1); d.jet(pos, D.clone().negate(), RED, 30, 3.2, 0.4, 1.6, 0.9);
    for (let i = 0; i < 17 * k + (guts ? 6 : 0); i++) { const a = Math.random() * 6.283, s = R(0.8, 3), cut = i >= 17 * k; this.gibs.push({ kind: cut ? 'gut' : i < 8 * k ? 'gib' : i < 13 * k ? 'strip' : 'shard', p: V3(pos), v: new THREE.Vector3(Math.cos(a) * s, R(0.8, 3.8), Math.sin(a) * s).addScaledVector(D, 1.2), q: new THREE.Quaternion().random(), w: new THREE.Vector3(R(-9, 9), R(-9, 9), R(-9, 9)), s: cut ? R(0.9, 1.4) : R(0.7, 1.7), age: 0, wall: 0, hop: 1 }); } if (this.gibs.length > 56) this.gibs.splice(0, this.gibs.length - 56);
    for (let i = 0; i < 40 * k; i++) { const u = i < 14 ? R(-1, -0.6) : R(-0.85, 0.75), a = Math.random() * 6.283, r = Math.sqrt(Math.max(0, 1 - u * u)), away = i > 26; this.stain(pos, { x: (away ? D.x * 1.2 : 0) * 4 + r * Math.cos(a) * 4, y: (away ? D.y * 0.5 : 0) * 4 + u * 4, z: (away ? D.z * 1.2 : 0) * 4 + r * Math.sin(a) * 4 }, world, R(0.09, 0.32)); }
  }
  _mark(kind, m) { this.marks.push({ kind, age: 0, grow: 0.2, ...m }); let n = 0; for (const q of this.marks) if (q.kind === kind) n++; if (n > KEEP[kind]) this.marks.splice(this.marks.findIndex((q) => q.kind === kind), 1); }
  /** Blood flying from a point along a ray, onto whatever it meets. On a wall it runs. */
  stain(from, ray, world, size) {
    const h = world.sphereCast(from, 0.02, ray, MASK_RUNNER); if (!h) return false; const n = new THREE.Vector3(h.nx, h.ny, h.nz), k = size * (1 - h.t * 0.4), p = new THREE.Vector3(from.x + ray.x * h.t, from.y + ray.y * h.t, from.z + ray.z * h.t).addScaledVector(n, R(-0.014, -0.006)); this._mark('splat', { p, q: new THREE.Quaternion().setFromUnitVectors(Y, n).multiply(new THREE.Quaternion().setFromAxisAngle(Y, Math.random() * 6.283)), s: k });
    if (Math.abs(n.y) < 0.5 && k > 0.07) for (let i = Math.random() < 0.5 ? 2 : 1; i--;) this.run(p, n, k); return true;
  }
  run(p, n, k) { const down = new THREE.Vector3(0, -1, 0).addScaledVector(n, n.y).normalize(), side = new THREE.Vector3().crossVectors(n, down).normalize(); this._mark('run', { p: p.clone().addScaledVector(side, R(-0.5, 0.5) * k).addScaledVector(n, 0.002), q: new THREE.Quaternion().setFromRotationMatrix(MX.makeBasis(side, n, down)), s: R(0.014, 0.03), len: R(0.15, 0.4) + k * R(0.6, 1.8), grow: R(2.5, 7) }); }
  /** Someone with blood on their hands touched something. */
  print(at, dirs, world, big, yaw, strength) { let best = null; for (const d of dirs) { const h = world.sphereCast(at, 0.02, d, MASK_RUNNER); if (h && (!best || h.t < best.t)) best = { t: h.t, n: new THREE.Vector3(h.nx, h.ny, h.nz), d }; } if (!best) return false; const p = new THREE.Vector3(at.x + best.d.x * best.t, at.y + best.d.y * best.t, at.z + best.d.z * best.t).addScaledVector(best.n, -0.008); this._mark(big ? 'mprint' : 'print', { p, q: new THREE.Quaternion().setFromUnitVectors(Y, best.n).multiply(new THREE.Quaternion().setFromAxisAngle(Y, yaw)), s: (big ? 2 : 1) * R(0.95, 1.1), grow: 0.01, dry: 1 - strength }); return true; }
  /** Is there blood wet enough here to pick up? */
  wet(p) { return this.marks.some((m) => (m.kind === 'pool' || m.kind === 'splat') && m.age < 45 && Math.abs(m.p.y - p.y) < 0.4 && Math.hypot(m.p.x - p.x, m.p.z - p.z) < m.s * 0.9 + 0.05); }
  bleed(dt, world) {
    this.drops.update(dt);
    for (const b of this.list) { // the big wounds pump themselves dry, a held head drips
      if (!b.torn) continue; const t = b.age;
      if (b.kind === 'head') { if (t < 14 && (b.drip = (b.drip ?? 0) - dt) <= 0) { b.drip = R(0.06, 0.16) + t * 0.035; const at = b.pos.clone().addScaledVector(ONE.set(0, 1, 0).applyQuaternion(b.q), -0.36); this.drops.jet(at, { x: 0, y: -1, z: 0 }, RED, 2, 0.5, 0.3, 1.8, 0.8); if (Math.random() < 0.5) this.stain(at, { x: R(-0.15, 0.15), y: -4, z: R(-0.15, 0.15) }, world, R(0.04, 0.09)); } continue; }
      const open = wounds(b); if (!open.length) continue; const beat = (b.beat = (b.beat || 0) + dt * Math.max(0.9, 2.3 - t * 0.22)), pulse = Math.max(0, Math.sin(beat * 6.283)) ** 3 * (1 - t / 6);
      open.forEach(([at, way, k], i) => {
        const top = at.clone().applyQuaternion(b.q).add(b.pos), out = way.clone().applyQuaternion(b.q), force = pulse * k; if (t < 5.5 && force > 0.12) { this.drops.jet(top, out, RED, Math.ceil(force * 5), 2.9 * force + 0.5, 0.16, 1.7, 0.9); if (Math.random() < 0.28) this.stain(top, { x: out.x * 2.2 * force + R(-0.7, 0.7), y: -1.6, z: out.z * 2.2 * force + R(-0.7, 0.7) }, world, R(0.08, 0.2)); }
        else if (t < 16 && b.hold && Math.random() < dt * 9 * k) { this.drops.jet(top, { x: 0, y: -1, z: 0 }, RED, 2, 0.5, 0.3, 1.8, 0.8); if (Math.random() < 0.4) this.stain(top, { x: R(-0.2, 0.2), y: -5, z: R(-0.2, 0.2) }, world, R(0.05, 0.11)); }
        if (!i && !b.pool && !b.hold && t > 0.5 && b.vel.lengthSq() < 0.25) { const h = world.sphereCast(top, 0.03, { x: 0, y: -1.2, z: 0 }, MASK_RUNNER); if (h && h.ny > 0.7) { b.pool = true; const n = new THREE.Vector3(h.nx, h.ny, h.nz); this._mark('pool', { p: new THREE.Vector3(top.x, top.y - 1.2 * h.t, top.z).addScaledVector(n, -0.024), q: new THREE.Quaternion().setFromUnitVectors(Y, n).multiply(new THREE.Quaternion().setFromAxisAngle(Y, Math.random() * 6.283)), s: R(0.62, 0.8) * (0.45 + 0.55 * k), grow: 9 }); } }
      });
    }
    for (const g of this.gibs) {
      g.age += dt; if (g.rest) continue; if (g.wall > 0) { g.wall -= dt; g.p.y -= dt * 0.35 * (1.6 - g.wall); if (g.wall <= 0) g.v.set(0, 0, 0); continue; } // stuck to a wall, sliding
      g.v.y -= 9.81 * dt; const d = { x: g.v.x * dt, y: g.v.y * dt, z: g.v.z * dt }, h = world.sphereCast(g.p, 0.03, d, MASK_RUNNER); g.q.multiply(new THREE.Quaternion().setFromAxisAngle(ONE.copy(g.w).normalize(), g.w.length() * dt)); if (!h) { g.p.add(d); continue; }
      g.p.set(g.p.x + d.x * h.t * 0.98, g.p.y + d.y * h.t * 0.98, g.p.z + d.z * h.t * 0.98); const n = { x: h.nx, y: h.ny, z: h.nz }; this.stain({ x: g.p.x + n.x * 0.04, y: g.p.y + n.y * 0.04, z: g.p.z + n.z * 0.04 }, { x: -n.x * 0.3, y: -n.y * 0.3, z: -n.z * 0.3 }, world, R(0.05, 0.12));
      if (n.y > 0.5) { if (g.hop-- > 0 && g.v.y < -1.5) { g.v.set(g.v.x * 0.45, -g.v.y * 0.25, g.v.z * 0.45); g.w.multiplyScalar(0.5); this.sound('squelch', g.p, 0.35); } else g.rest = true; } else if (Math.abs(n.y) < 0.5 && g.kind !== 'shard') { g.wall = R(0.7, 1.5); this.sound('squelch', g.p, 0.3); } else g.v.set(n.x * 0.6, 0, n.z * 0.6);
    }
    for (const m of this.marks) m.age += dt; this.gibs = this.gibs.filter((g) => g.age < 45 && g.p.y > -60); this.marks = this.marks.filter((m) => m.age < LAST);
  }
  /** kind: see Avatars.piece. more: gone (what is missing), arm (which one this is), snapped, yaw. */
  add(kind, pos, look, hold = null, torn = false, more = {}) { this.list.push({ kind, look, hold, torn, hang: hold ? 1 : 0, ...more, pos: V3(pos), q: new THREE.Quaternion().setFromAxisAngle(Y, more.yaw || 0), vel: new THREE.Vector3(), axis: new THREE.Vector3(R(-0.5, 0.5), R(0, 0.3), R(-0.5, 0.5)).normalize(), spin: kind === 'head' ? 0 : 2.2, age: 0, r: SIZE[kind] || 0.17, lean: new THREE.Vector3(), was: V3(pos) }); if (this.list.length > 16) this.list.shift(); return this.list.at(-1); }
  /** hand: 0 or 1, or undefined for both. */
  toss(by, vel, hand) { for (const p of this.list) if (p.hold?.slot === by && (hand === undefined || p.hold.hand === hand)) { p.hold = null; p.vel.copy(vel); p.spin = 3 + p.vel.length() * 2; } }
  held(by, hand) { return this.list.find((p) => p.hold?.slot === by && (hand === undefined || p.hold.hand === hand)); }
  /** hand(slot, i) gives a hand's {p,q}, or null if that player is gone. */
  update(dt, world, hand) {
    for (const p of this.list) {
      p.age += dt; if (p.hold) { // hanging from a hand: what is under the neck swings behind the movement
        const h = hand(p.hold.slot, p.hold.hand); if (h && p.kind !== 'head') { this.dangle(p, h, dt); continue; } if (h) { p.pos.copy(h.p).add(new THREE.Vector3(0, -0.2, -0.12).applyQuaternion(h.q)); p.q.copy(h.q); const v = p.pos.clone().sub(p.was).divideScalar(Math.max(dt, 0.004)); p.was.copy(p.pos); p.lean.lerp(v.multiplyScalar(-0.22).clampLength(0, 0.9), Math.min(1, dt * 7)); const dn = new THREE.Vector3(0, -1, 0).applyQuaternion(h.q).lerp(new THREE.Vector3(0, -1, 0), 0.65).add(p.lean).normalize(); p.sway = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0).applyQuaternion(h.q), dn).multiply(h.q); continue; } p.hold = null; } p.sway = null; if (p.hang > 0) p.hang = Math.max(0, p.hang - dt * 2.5);
      const v = p.vel; v.y -= 9.81 * dt; const d = { x: v.x * dt, y: v.y * dt, z: v.z * dt }, h = world.sphereCast(p.pos, p.r, d), k = h ? Math.max(0, h.t - 0.01) : 1; p.pos.x += d.x * k; p.pos.y += d.y * k; p.pos.z += d.z * k;
      if (h) { const n = v.x * h.nx + v.y * h.ny + v.z * h.nz, b = p.kind === 'head' ? 1.45 : 1.1; if (p.torn && n < -1.4) { this.sound('squelch', p.pos, 0.7); for (let i = 0; i < 3; i++) this.stain({ x: p.pos.x, y: p.pos.y, z: p.pos.z }, { x: -h.nx * 0.5 + R(-0.2, 0.2), y: -h.ny * 0.5, z: -h.nz * 0.5 + R(-0.2, 0.2) }, world, R(0.08, 0.17)); } v.x -= n * b * h.nx; v.y -= n * b * h.ny; v.z -= n * b * h.nz; v.multiplyScalar(1 - Math.min(1, dt * 3.5)); p.spin *= 1 - Math.min(1, dt * 4); if (Math.abs(n) < 0.35) { v.multiplyScalar(0.8); p.spin *= 0.85; } if (h.ny > 0.6 && (p.kind === 'arm' || p.kind === 'corpse' || p.kind === 'pelt')) this.settle(p, dt); }
      if ((p.kind === 'body' || (p.kind === 'corpse' && p.gone & 4)) && p.age < 3.2 && Math.random() < dt * 7) p.spin += R(-1.6, 1.6) * (1 - p.age / 3.2); // nerves
      if (Math.abs(p.spin) > 0.05) p.q.premultiply(new THREE.Quaternion().setFromAxisAngle(p.kind === 'head' ? p.axis : X, p.spin * dt));
    }
    this.list = this.list.filter((p) => p.age < 45 && p.pos.y > -60);
  }
  /** Hanging from a hand, swinging behind its movement: a body by the neck, legs of nothing; an arm by the wrist; the lower half by the edge of the skin. */
  dangle(p, h, dt) {
    const at = h.p, vel = at.clone().sub(p.was).divideScalar(Math.max(dt, 0.004)); p.was.copy(at); p.hang = 1; p.lean.lerp(vel.multiplyScalar(-0.16).clampLength(0, 0.8), Math.min(1, dt * 7)); const dn = new THREE.Vector3(0, -1, 0).add(p.lean).normalize(), f = new THREE.Vector3(0, 0, -1).applyQuaternion(h.q), yaw = Math.atan2(-f.x, -f.z) + (p.kind === 'arm' ? 0 : Math.PI), turn = new THREE.Quaternion().setFromAxisAngle(Y, yaw), up = p.kind === 'arm' ? dn : dn.clone().negate();
    p.q.setFromUnitVectors(Y, up).multiply(turn); p.vel.set(0, 0, 0); p.pos.copy(at).addScaledVector(dn, p.kind === 'arm' ? 0.36 : p.kind === 'lower' ? 0.1 : -0.045);
  }
  /** Long things do not balance on end: tip over until they lie flat. */
  settle(p, dt) { const u = new THREE.Vector3(0, 1, 0).applyQuaternion(p.q), f = new THREE.Vector3(u.x, 0, u.z); if (f.lengthSq() < 0.01) f.set(p.axis.x || 0.1, 0, p.axis.z); p.q.premultiply(new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(u, f.normalize()), Math.min(1, dt * 9))); p.spin *= 1 - Math.min(1, dt * 8); }
  draw(av) {
    for (const m of this.marks) { const g = Math.min(1, m.age / m.grow), e = 1 - (1 - g) ** 2, out = Math.min(1, (LAST - m.age) / 5), dry = Math.min(1, Math.max(m.dry || 0, (m.age - 8) / 40)); if (m.kind === 'run') ONE.set(m.s * out, 1, Math.max(0.02, m.len * e)); else { const k = m.s * (m.kind === 'pool' ? 0.12 + 0.88 * e : 0.35 + 0.65 * e) * out; ONE.set(k, 1, k); } av.mark(m.kind, m.p, m.q, ONE, dry); }
    for (const g of this.gibs) av.mark(g.kind, g.p, g.q, g.s * Math.min(1, (45 - g.age) / 3));
    for (const p of this.list) av.piece({ ...p, glow: Math.max(0.07, 0.9 - p.age * 0.45) });
  }
}
