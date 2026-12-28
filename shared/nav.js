// Voxel navigation over a map: which places can an arm-climber actually get to?
// Used by tests (everything reachable, nothing leaks) and by the dev bots' path finding.
import { v3 } from './math.js';
import { MASK_RUNNER } from './collision.js';

export class Nav {
  /** @param reach a voxel counts only if some surface is within this distance to push off */
  constructor(world, { step = 0.5, radius = 0.22, reach = 1.6, mask = MASK_RUNNER } = {}) {
    Object.assign(this, { world, step, radius, reach, mask });
    const b = world.bounds, M = 3; // margin outside the map so leaks would be visible
    this.o = [b[0] - M, b[1] - M, b[2] - M].map((q) => q + step / 2);
    this.n = [0, 1, 2].map((i) => Math.ceil((b[i + 3] - b[i] + 2 * M) / step));
    this.state = new Int8Array(this.n[0] * this.n[1] * this.n[2]); // 0 unknown, 1 ok, -1 blocked
  }
  idx(x, y, z) { return (x * this.n[1] + y) * this.n[2] + z; }
  at(i) { const z = i % this.n[2], q = (i - z) / this.n[2], y = q % this.n[1], x = (q - y) / this.n[1]; return v3(this.o[0] + x * this.step, this.o[1] + y * this.step, this.o[2] + z * this.step); }
  ok(i) {
    if (this.state[i]) return this.state[i] > 0;
    const d = this.world.distance(this.at(i), this.reach, this.mask);
    const r = d > this.radius && d < this.reach; this.state[i] = r ? 1 : -1; return r;
  }
  /** Closest usable voxel to a world position. */
  nearest(p, max = 4) {
    const c = [p.x, p.y, p.z].map((q, i) => Math.round((q - this.o[i]) / this.step)); let best = -1, bd = 1e9;
    for (let a = -max; a <= max; a++) for (let b = -max; b <= max; b++) for (let d = -max; d <= max; d++) {
      const x = c[0] + a, y = c[1] + b, z = c[2] + d, k = a * a + b * b + d * d;
      if (k >= bd || x < 0 || y < 0 || z < 0 || x >= this.n[0] || y >= this.n[1] || z >= this.n[2]) continue;
      const i = this.idx(x, y, z); if (this.ok(i)) { bd = k; best = i; }
    }
    return best;
  }
  neighbours(i) {
    const nz = this.n[2], nyz = nz * this.n[1], z = i % nz, y = ((i - z) / nz) % this.n[1], x = Math.floor(i / nyz), r = [];
    if (x > 0) r.push(i - nyz); if (x < this.n[0] - 1) r.push(i + nyz);
    if (y > 0) r.push(i - nz); if (y < this.n[1] - 1) r.push(i + nz);
    if (z > 0) r.push(i - 1); if (z < nz - 1) r.push(i + 1);
    return r;
  }
  /** BFS from p. Returns {prev, order}. block(p) may veto voxels; target stops early. */
  flood(p, { target = -1, block } = {}) {
    const s = typeof p === 'number' ? p : this.nearest(p), prev = new Int32Array(this.state.length).fill(-1), order = [s];
    if (s < 0) return { prev, order: [] };
    prev[s] = s;
    for (let h = 0; h < order.length; h++) {
      if (order[h] === target) break;
      for (const j of this.neighbours(order[h])) if (prev[j] < 0 && this.ok(j) && !(block && block(this.at(j)))) { prev[j] = order[h]; order.push(j); }
    }
    return { prev, order };
  }
  path(a, b, opts) {
    const t = this.nearest(b), { prev } = this.flood(a, { ...opts, target: t });
    if (t < 0 || prev[t] < 0) return null;
    const out = []; for (let i = t; ; i = prev[i]) { out.push(this.at(i)); if (prev[i] === i) break; }
    return out.reverse();
  }
}
