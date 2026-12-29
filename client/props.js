// What is left behind: torn-off heads, the bodies they came from, and the mess. Local only: nothing here affects the game.
import * as THREE from 'three'; import { MASK_RUNNER } from '../shared/collision.js';
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), V3 = (p) => new THREE.Vector3(p.x, p.y, p.z), ONE = new THREE.Vector3(), R = (a, b) => a + Math.random() * (b - a), KEEP = { splat: 150, run: 64, pool: 12, print: 64, mprint: 44 }, LAST = 75, MX = new THREE.Matrix4();
export const RED = [0.42, 0.005, 0.01], DEEP = [0.2, 0.001, 0.004];
export class Props {
  constructor(drops) { this.list = []; this.gibs = []; this.marks = []; this.drops = drops; this.sound = () => {}; }
  clear() { this.list.length = this.gibs.length = this.marks.length = 0; }
  /** The neck gives way: a burst mostly the way the head was pulled, then everything that comes with it. */
  burst(pos, world, dir) {
    const D = dir && dir.lengthSq() > 1e-4 ? dir.clone().normalize() : new THREE.Vector3(0, 1, 0), d = this.drops; d.burst(pos, RED, 120, 3.6, 1.7, 1.1); d.burst(pos, DEEP, 70, 1.8, 1.4, 1.5); d.jet(pos, D, RED, 60, 4.6, 0.32, 1.5, 1); d.jet(pos, D.clone().negate(), RED, 30, 3.2, 0.4, 1.6, 0.9);
    for (let i = 0; i < 17; i++) { const a = Math.random() * 6.283, s = R(0.8, 3); this.gibs.push({ kind: i < 8 ? 'gib' : i < 13 ? 'strip' : 'shard', p: V3(pos), v: new THREE.Vector3(Math.cos(a) * s, R(0.8, 3.8), Math.sin(a) * s).addScaledVector(D, 1.2), q: new THREE.Quaternion().random(), w: new THREE.Vector3(R(-9, 9), R(-9, 9), R(-9, 9)), s: R(0.7, 1.7), age: 0, wall: 0, hop: 1 }); } if (this.gibs.length > 46) this.gibs.splice(0, this.gibs.length - 46);
    for (let i = 0; i < 40; i++) { const u = i < 14 ? R(-1, -0.6) : R(-0.85, 0.75), a = Math.random() * 6.283, r = Math.sqrt(Math.max(0, 1 - u * u)), away = i > 26; this.stain(pos, { x: (away ? D.x * 1.2 : 0) * 4 + r * Math.cos(a) * 4, y: (away ? D.y * 0.5 : 0) * 4 + u * 4, z: (away ? D.z * 1.2 : 0) * 4 + r * Math.sin(a) * 4 }, world, R(0.09, 0.32)); }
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
    for (const b of this.list) { // the body pumps itself dry, a held head drips
      if (!b.torn) continue; const t = b.age, up = ONE.set(0, 1, 0).applyQuaternion(b.q).clone();
      if (b.kind === 'body') {
        const top = b.pos.clone().addScaledVector(up, 0.19); if (t < 5.5) { const beat = (b.beat = (b.beat || 0) + dt * (2.3 - t * 0.22)), force = Math.max(0, Math.sin(beat * 6.283)) ** 3 * (1 - t / 6); if (force > 0.12) { this.drops.jet(top, up, RED, Math.ceil(force * 5), 2.9 * force + 0.5, 0.16, 1.7, 0.9); if (Math.random() < 0.28) this.stain(top, { x: up.x * 2.2 * force + R(-0.7, 0.7), y: -1.6, z: up.z * 2.2 * force + R(-0.7, 0.7) }, world, R(0.08, 0.2)); } }
        if (!b.pool && t > 0.5 && b.vel.lengthSq() < 0.25) { const h = world.sphereCast(top, 0.03, { x: 0, y: -1.2, z: 0 }, MASK_RUNNER); if (h && h.ny > 0.7) { b.pool = true; const n = new THREE.Vector3(h.nx, h.ny, h.nz); this._mark('pool', { p: new THREE.Vector3(top.x, top.y - 1.2 * h.t, top.z).addScaledVector(n, -0.024), q: new THREE.Quaternion().setFromUnitVectors(Y, n).multiply(new THREE.Quaternion().setFromAxisAngle(Y, Math.random() * 6.283)), s: R(0.62, 0.8), grow: 9 }); } }
      } else if (t < 14 && (b.drip = (b.drip ?? 0) - dt) <= 0) { b.drip = R(0.06, 0.16) + t * 0.035; const at = b.pos.clone().addScaledVector(up, -0.36); this.drops.jet(at, { x: 0, y: -1, z: 0 }, RED, 2, 0.5, 0.3, 1.8, 0.8); if (Math.random() < 0.5) this.stain(at, { x: R(-0.15, 0.15), y: -4, z: R(-0.15, 0.15) }, world, R(0.04, 0.09)); }
    }
    for (const g of this.gibs) {
      g.age += dt; if (g.rest) continue; if (g.wall > 0) { g.wall -= dt; g.p.y -= dt * 0.35 * (1.6 - g.wall); if (g.wall <= 0) g.v.set(0, 0, 0); continue; } // stuck to a wall, sliding
      g.v.y -= 9.81 * dt; const d = { x: g.v.x * dt, y: g.v.y * dt, z: g.v.z * dt }, h = world.sphereCast(g.p, 0.03, d, MASK_RUNNER); g.q.multiply(new THREE.Quaternion().setFromAxisAngle(ONE.copy(g.w).normalize(), g.w.length() * dt)); if (!h) { g.p.add(d); continue; }
      g.p.set(g.p.x + d.x * h.t * 0.98, g.p.y + d.y * h.t * 0.98, g.p.z + d.z * h.t * 0.98); const n = { x: h.nx, y: h.ny, z: h.nz }; this.stain({ x: g.p.x + n.x * 0.04, y: g.p.y + n.y * 0.04, z: g.p.z + n.z * 0.04 }, { x: -n.x * 0.3, y: -n.y * 0.3, z: -n.z * 0.3 }, world, R(0.05, 0.12));
      if (n.y > 0.5) { if (g.hop-- > 0 && g.v.y < -1.5) { g.v.set(g.v.x * 0.45, -g.v.y * 0.25, g.v.z * 0.45); g.w.multiplyScalar(0.5); this.sound('squelch', g.p, 0.35); } else g.rest = true; } else if (Math.abs(n.y) < 0.5 && g.kind !== 'shard') { g.wall = R(0.7, 1.5); this.sound('squelch', g.p, 0.3); } else g.v.set(n.x * 0.6, 0, n.z * 0.6);
    }
    for (const m of this.marks) m.age += dt; this.gibs = this.gibs.filter((g) => g.age < 45 && g.p.y > -60); this.marks = this.marks.filter((m) => m.age < LAST);
  }
  add(kind, pos, look, hold = null, torn = false) { this.list.push({ kind, look, hold, torn, pos: V3(pos), q: new THREE.Quaternion(), vel: new THREE.Vector3(), axis: new THREE.Vector3(R(-0.5, 0.5), R(0, 0.3), R(-0.5, 0.5)).normalize(), spin: kind === 'head' ? 0 : 2.2, age: 0, r: kind === 'head' ? 0.15 : 0.17, lean: new THREE.Vector3(), was: V3(pos) }); if (this.list.length > 14) this.list.shift(); }
  toss(by, vel) { for (const p of this.list) if (p.hold?.slot === by) { p.hold = null; p.vel.copy(vel); p.spin = 3 + p.vel.length() * 2; } }
  held(by) { return this.list.find((p) => p.hold?.slot === by); }
  /** hand(slot, i) gives a hand's {p,q}, or null if that player is gone. */
  update(dt, world, hand) {
    for (const p of this.list) {
      p.age += dt; if (p.hold) { // hanging from a hand: what is under the neck swings behind the movement
        const h = hand(p.hold.slot, p.hold.hand); if (h) { p.pos.copy(h.p).add(new THREE.Vector3(0, -0.2, -0.12).applyQuaternion(h.q)); p.q.copy(h.q); const v = p.pos.clone().sub(p.was).divideScalar(Math.max(dt, 0.004)); p.was.copy(p.pos); p.lean.lerp(v.multiplyScalar(-0.22).clampLength(0, 0.9), Math.min(1, dt * 7)); const dn = new THREE.Vector3(0, -1, 0).applyQuaternion(h.q).lerp(new THREE.Vector3(0, -1, 0), 0.65).add(p.lean).normalize(); p.sway = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0).applyQuaternion(h.q), dn).multiply(h.q); continue; } p.hold = null; } p.sway = null;
      const v = p.vel; v.y -= 9.81 * dt; const d = { x: v.x * dt, y: v.y * dt, z: v.z * dt }, h = world.sphereCast(p.pos, p.r, d), k = h ? Math.max(0, h.t - 0.01) : 1; p.pos.x += d.x * k; p.pos.y += d.y * k; p.pos.z += d.z * k;
      if (h) { const n = v.x * h.nx + v.y * h.ny + v.z * h.nz, b = p.kind === 'head' ? 1.45 : 1.1; if (p.torn && n < -1.4) { this.sound('squelch', p.pos, 0.7); for (let i = 0; i < 3; i++) this.stain({ x: p.pos.x, y: p.pos.y, z: p.pos.z }, { x: -h.nx * 0.5 + R(-0.2, 0.2), y: -h.ny * 0.5, z: -h.nz * 0.5 + R(-0.2, 0.2) }, world, R(0.08, 0.17)); } v.x -= n * b * h.nx; v.y -= n * b * h.ny; v.z -= n * b * h.nz; v.multiplyScalar(1 - Math.min(1, dt * 3.5)); p.spin *= 1 - Math.min(1, dt * 4); if (Math.abs(n) < 0.35) { v.multiplyScalar(0.8); p.spin *= 0.85; } }
      if (p.kind === 'body' && p.age < 3.2 && Math.random() < dt * 7) p.spin += R(-1.6, 1.6) * (1 - p.age / 3.2); // nerves
      if (Math.abs(p.spin) > 0.05) p.q.premultiply(new THREE.Quaternion().setFromAxisAngle(p.kind === 'head' ? p.axis : X, p.spin * dt));
    }
    this.list = this.list.filter((p) => p.age < 45 && p.pos.y > -60);
  }
  draw(av) {
    for (const m of this.marks) { const g = Math.min(1, m.age / m.grow), e = 1 - (1 - g) ** 2, out = Math.min(1, (LAST - m.age) / 5), dry = Math.min(1, Math.max(m.dry || 0, (m.age - 8) / 40)); if (m.kind === 'run') ONE.set(m.s * out, 1, Math.max(0.02, m.len * e)); else { const k = m.s * (m.kind === 'pool' ? 0.12 + 0.88 * e : 0.35 + 0.65 * e) * out; ONE.set(k, 1, k); } av.mark(m.kind, m.p, m.q, ONE, dry); }
    for (const g of this.gibs) av.mark(g.kind, g.p, g.q, g.s * Math.min(1, (45 - g.age) / 3));
    for (const p of this.list) av.piece(p.kind, p.pos, p.q, p.look, Math.max(0.07, 0.9 - p.age * 0.45), p.torn, p.sway);
  }
}
