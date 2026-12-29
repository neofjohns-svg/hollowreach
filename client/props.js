// What is left behind: torn-off heads and the bodies they came from. Local physics only, nothing here affects the game.
import * as THREE from 'three'; import { MASK_RUNNER } from '../shared/collision.js';
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), V3 = (p) => new THREE.Vector3(p.x, p.y, p.z), ONE = new THREE.Vector3();
export class Props {
  constructor(drops) { this.list = []; this.gibs = []; this.marks = []; this.spurts = []; this.drops = drops; }
  clear() { this.list.length = this.gibs.length = this.marks.length = this.spurts.length = 0; }
  /** The burst when a neck gives way: drops, bits, and marks on whatever is around. */
  burst(pos, world) {
    this.drops.burst(pos, [0.42, 0.005, 0.01], 110, 3.4, 1.7, 1.1); this.drops.burst(pos, [0.25, 0, 0.005], 50, 1.6, 1.5, 1.4);
    for (let i = 0; i < 9; i++) { const a = Math.random() * 6.283; this.gibs.push({ p: V3(pos), v: new THREE.Vector3(Math.cos(a) * (0.8 + Math.random() * 2), 1 + Math.random() * 2.6, Math.sin(a) * (0.8 + Math.random() * 2)), q: new THREE.Quaternion().random(), s: 0.7 + Math.random() * 0.9, age: 0 }); } if (this.gibs.length > 36) this.gibs.splice(0, this.gibs.length - 36);
    for (let i = 0; i < 22; i++) { const u = i < 9 ? -1 + Math.random() * 0.35 : Math.random() * 1.5 - 0.9, a = Math.random() * 6.283, r = Math.sqrt(Math.max(0, 1 - u * u)); this.stain(pos, { x: r * Math.cos(a) * 3, y: u * 3, z: r * Math.sin(a) * 3 }, world, 0.1 + Math.random() * 0.24); }
    this.spurts.push({ t: 0, n: 0 });
  }
  stain(from, ray, world, size) { const h = world.sphereCast(from, 0.02, ray, MASK_RUNNER); if (!h) return; const n = new THREE.Vector3(h.nx, h.ny, h.nz); this.marks.push({ p: new THREE.Vector3(from.x + ray.x * h.t, from.y + ray.y * h.t, from.z + ray.z * h.t).addScaledVector(n, -0.012 + Math.random() * 0.006), q: new THREE.Quaternion().setFromUnitVectors(Y, n).multiply(new THREE.Quaternion().setFromAxisAngle(Y, Math.random() * 6.283)), s: size * (1 - h.t * 0.35), age: 0 }); if (this.marks.length > 88) this.marks.shift(); }
  bleed(dt, world) {
    this.drops.update(dt); const body = [...this.list].reverse().find((p) => p.kind === 'body');
    for (const s of this.spurts) { s.t += dt; if (body && s.t < 1.8 && (s.n -= dt) <= 0) { s.n = 0.07; const up = new THREE.Vector3(0, 1, 0).applyQuaternion(body.q), at = body.pos.clone().addScaledVector(up, 0.2); this.drops.burst(at, [0.4, 0.004, 0.01], 5, 1.5 * (1 - s.t / 2.2), 1.6, 0.7); if (Math.random() < 0.3) this.stain(at, { x: (Math.random() - 0.5) * 1.5, y: -1.5, z: (Math.random() - 0.5) * 1.5 }, world, 0.12 + Math.random() * 0.12); } } this.spurts = this.spurts.filter((s) => s.t < 1.8);
    for (const g of this.gibs) { g.age += dt; if (g.rest) continue; g.v.y -= 9.81 * dt; const d = { x: g.v.x * dt, y: g.v.y * dt, z: g.v.z * dt }, h = world.sphereCast(g.p, 0.03, d); if (h) { g.p.set(g.p.x + d.x * h.t * 0.98, g.p.y + d.y * h.t * 0.98, g.p.z + d.z * h.t * 0.98); if (h.ny > 0.5) { g.rest = true; this.stain({ x: g.p.x, y: g.p.y + 0.05, z: g.p.z }, { x: 0, y: -0.3, z: 0 }, world, 0.07 + Math.random() * 0.06); } else { g.v.x *= -0.2; g.v.z *= -0.2; } } else g.p.add(d); }
    for (const m of this.marks) m.age += dt; this.gibs = this.gibs.filter((g) => g.age < 25 && g.p.y > -60); this.marks = this.marks.filter((m) => m.age < 40);
  }
  add(kind, pos, look, hold = null, vel = null) { this.list.push({ kind, look, hold, pos: new THREE.Vector3().copy(pos), q: new THREE.Quaternion(), vel: new THREE.Vector3().copy(vel || { x: 0, y: 0, z: 0 }), axis: new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.3, Math.random() - 0.5).normalize(), spin: kind === 'head' ? 0 : 2.2, age: 0, r: kind === 'head' ? 0.15 : 0.17 }); if (this.list.length > 14) this.list.shift(); }
  toss(by, vel) { for (const p of this.list) if (p.hold?.slot === by) { p.hold = null; p.vel.copy(vel); p.spin = 3 + p.vel.length() * 2; } }
  held(by) { return this.list.find((p) => p.hold?.slot === by); }
  /** hand(slot, i) gives a hand's {p,q}, or null if that player is gone. */
  update(dt, world, hand) {
    for (const p of this.list) {
      p.age += dt; if (p.hold) { const h = hand(p.hold.slot, p.hold.hand); if (h) { p.pos.copy(h.p).add(new THREE.Vector3(0, -0.2, -0.12).applyQuaternion(h.q)); p.q.copy(h.q); continue; } p.hold = null; }
      const v = p.vel; v.y -= 9.81 * dt; const d = { x: v.x * dt, y: v.y * dt, z: v.z * dt }, h = world.sphereCast(p.pos, p.r, d), k = h ? Math.max(0, h.t - 0.01) : 1; p.pos.x += d.x * k; p.pos.y += d.y * k; p.pos.z += d.z * k;
      if (h) { const n = v.x * h.nx + v.y * h.ny + v.z * h.nz, b = p.kind === 'head' ? 1.45 : 1.1; v.x -= n * b * h.nx; v.y -= n * b * h.ny; v.z -= n * b * h.nz; v.multiplyScalar(1 - Math.min(1, dt * 3.5)); p.spin *= 1 - Math.min(1, dt * 4); if (Math.abs(n) < 0.35) { v.multiplyScalar(0.8); p.spin *= 0.85; } }
      if (p.spin > 0.05) p.q.premultiply(new THREE.Quaternion().setFromAxisAngle(p.kind === 'head' ? p.axis : X, p.spin * dt));
    }
    this.list = this.list.filter((p) => p.age < 30 && p.pos.y > -60);
  }
  draw(av) { for (const m of this.marks) { const k = m.s * Math.min(1, 0.35 + m.age * 5) * Math.min(1, (40 - m.age) / 4); av.mark('splat', m.p, m.q, ONE.set(k, 1, k)); } for (const g of this.gibs) av.mark('gib', g.p, g.q, g.s * Math.min(1, (25 - g.age) / 2));
    for (const p of this.list) av.piece(p.kind, p.pos, p.q, p.look, Math.max(0, 0.9 - p.age * 0.45)); }
}
