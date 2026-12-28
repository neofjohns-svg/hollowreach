// What is left behind: torn-off heads and the bodies they came from. Local physics only, nothing here affects the game.
import * as THREE from 'three';
const X = new THREE.Vector3(1, 0, 0);
export class Props {
  constructor() { this.list = []; }
  clear() { this.list.length = 0; }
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
  draw(av) { for (const p of this.list) av.piece(p.kind, p.pos, p.q, p.look, Math.max(0, 0.9 - p.age * 0.45)); }
}
