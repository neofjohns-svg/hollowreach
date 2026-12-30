// Somebody knocked off their hands: head, belly and shoulders keep their distance from each other, the arms come along on the end, and the rest is up to gravity. Runs on the headset of whoever was hit; the others see what it sends.
const P = [{ k: 'head', r: 0.165, at: [0, 0, 0], m: 1 }, { k: 'belly', r: 0.15, at: [0, -0.4, 0.05], m: 0.7 }, { k: 'left', r: 0.1, at: [-0.19, -0.17, 0], m: 1 }, { k: 'right', r: 0.1, at: [0.19, -0.17, 0], m: 1 }, { k: 'handL', r: 0.06, m: 2.2 }, { k: 'handR', r: 0.06, m: 2.2 }], ARM = 0.84, PAIRS = [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]].map(([a, b]) => [a, b, Math.hypot(...P[a].at.map((v, i) => v - P[b].at[i]))]);
const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }), len = (v) => Math.hypot(v.x, v.y, v.z), unit = (v) => { const l = len(v) || 1; return { x: v.x / l, y: v.y / l, z: v.z / l }; }, cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
export class Ragdoll {
  /** head: where their eyes are; yaw: which way they face; hands: [left, right]; hit: how they were struck, in m/s; high 0..1: at the belly or at the head. */
  constructor(world, head, yaw, hands, hit, high = 1) {
    this.w = world; const c = Math.cos(yaw), s = Math.sin(yaw); this.p = P.map((q, i) => { const p = q.at ? { x: head.x + c * q.at[0] + s * q.at[2], y: head.y + q.at[1], z: head.z + c * q.at[2] - s * q.at[0] } : { ...hands[i - 4] }, near = q.k === 'head' ? 0.55 + 0.75 * high : q.k === 'belly' ? 1.25 - 0.8 * high : q.at ? 1 : 0.35; return { p, r: q.r, m: q.m, v: { x: hit.x * near, y: hit.y * near + (q.at ? 1.1 : 0.4), z: hit.z * near } }; }); for (const q of this.p) world.depenetrate(q.p, q.r); this.t = 0; this.bumps = 0;
  }
  step(dt) {
    this.t += dt; this.bumps = 0; const n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n; for (let k = 0; k < n; k++) {
      for (const q of this.p) { q.was = { ...q.p }; q.v.y -= 9.81 * h; const d = { x: q.v.x * h, y: q.v.y * h, z: q.v.z * h }, c = this.w.sphereCast(q.p, q.r, d), t = c ? Math.max(0, c.t - 0.01) : 1; q.p.x += d.x * t; q.p.y += d.y * t; q.p.z += d.z * t; q.n = c ? { x: c.nx, y: c.ny, z: c.nz } : null; if (c) { const into = q.v.x * c.nx + q.v.y * c.ny + q.v.z * c.nz; if (into < -1.3) this.bumps = Math.max(this.bumps, -into); } }
      for (let i = 0; i < 7; i++) { for (const [a, b, l] of PAIRS) this.tie(this.p[a], this.p[b], l, l); this.tie(this.p[2], this.p[4], 0.22, ARM); this.tie(this.p[3], this.p[5], 0.22, ARM); this.tie(this.p[1], this.p[4], 0.2, 9); this.tie(this.p[1], this.p[5], 0.2, 9); }
      for (const q of this.p) { this.w.depenetrate(q.p, q.r * 0.98, undefined, 3); const v = { x: (q.p.x - q.was.x) / h, y: (q.p.y - q.was.y) / h, z: (q.p.z - q.was.z) / h }, l = len(v), cap = l > 9 ? 9 / l : 1; q.v = { x: v.x * cap, y: v.y * cap, z: v.z * cap }; if (q.n) { const into = q.v.x * q.n.x + q.v.y * q.n.y + q.v.z * q.n.z, g = Math.exp(-h * 7); q.v.x = (q.v.x - into * q.n.x) * g; q.v.y = (q.v.y - into * q.n.y) * g; q.v.z = (q.v.z - into * q.n.z) * g; if (into > 0.4) { q.v.x += into * 0.3 * q.n.x; q.v.y += into * 0.3 * q.n.y; q.v.z += into * 0.3 * q.n.z; } } }
    }
  }
  /** Keep two points between `lo` and `hi` apart. */
  tie(a, b, lo, hi) { const d = sub(b.p, a.p), l = len(d) || 1e-4, want = l < lo ? lo : l > hi ? hi : l; if (want === l) return; const k = (l - want) / l / (a.m + b.m); a.p.x += d.x * k * a.m; a.p.y += d.y * k * a.m; a.p.z += d.z * k * a.m; b.p.x -= d.x * k * b.m; b.p.y -= d.y * k * b.m; b.p.z -= d.z * k * b.m; }
  get head() { return this.p[0].p; }
  /** How the body lies, as a quaternion: its own up towards the head, its own right towards the right shoulder. */
  get turn() {
    const [H, B, L, R] = this.p.map((q) => q.p), up = unit(sub(H, B)); let x = unit(sub(R, L)); const z = unit(cross(x, up)); x = cross(up, z); const t = x.x + up.y + z.z; let q; if (t > 0) { const s = 2 * Math.sqrt(t + 1); q = { w: s / 4, x: (up.z - z.y) / s, y: (z.x - x.z) / s, z: (x.y - up.x) / s }; } else if (x.x > up.y && x.x > z.z) { const s = 2 * Math.sqrt(1 + x.x - up.y - z.z); q = { w: (up.z - z.y) / s, x: s / 4, y: (up.x + x.y) / s, z: (z.x + x.z) / s }; } else if (up.y > z.z) { const s = 2 * Math.sqrt(1 + up.y - x.x - z.z); q = { w: (z.x - x.z) / s, x: (up.x + x.y) / s, y: s / 4, z: (z.y + up.z) / s }; } else { const s = 2 * Math.sqrt(1 + z.z - x.x - up.y); q = { w: (x.y - up.x) / s, x: (z.x + x.z) / s, y: (z.y + up.z) / s, z: s / 4 }; } return q;
  }
  get hands() { return [this.p[4].p, this.p[5].p]; }
}
