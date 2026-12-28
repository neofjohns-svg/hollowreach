// Static collision world made of convex primitives with exact signed distances.
//
// Distance from a point to a convex shape is a convex function along any line, so
// time-of-impact for a swept sphere can be found with Newton iteration starting at t=0:
// it converges from the safe side and can never step past the surface. That is what
// guarantees hands and heads cannot tunnel, however fast a controller is swung.
import { clamp } from './math.js';

export const BOX = 0, CYL = 1, SPHERE = 2;
export const MASK_RUNNER = 1, MASK_MONSTER = 2, MASK_ALL = 3;
const CELL = 4;
const EPS = 1e-4;

export const N = { x: 0, y: 0, z: 0 }; // scratch normal written by primDist

export function primDist(p, px, py, pz) {
  let x = px - p.x, y = py - p.y, z = pz - p.z;
  if (p.t === SPHERE) {
    const l = Math.sqrt(x * x + y * y + z * z);
    if (l < 1e-9) { N.x = 0; N.y = 1; N.z = 0; return -p.r; }
    N.x = x / l; N.y = y / l; N.z = z / l;
    if (p.cap !== undefined && p.cap - py > l - p.r) { N.x = 0; N.y = -1; N.z = 0; return p.cap - py; } // dome: cut off below y=cap
    return l - p.r;
  }
  const m = p.m;
  if (m) {
    const a = m[0] * x + m[3] * y + m[6] * z, b = m[1] * x + m[4] * y + m[7] * z;
    z = m[2] * x + m[5] * y + m[8] * z; x = a; y = b;
  }
  let d, nx = 0, ny = 0, nz = 0;
  if (p.t === BOX) {
    const ax = Math.abs(x) - p.hx, ay = Math.abs(y) - p.hy, az = Math.abs(z) - p.hz;
    if (ax <= 0 && ay <= 0 && az <= 0) {
      if (ax >= ay && ax >= az) { d = ax; nx = x < 0 ? -1 : 1; }
      else if (ay >= az) { d = ay; ny = y < 0 ? -1 : 1; }
      else { d = az; nz = z < 0 ? -1 : 1; }
    } else {
      const qx = ax > 0 ? ax : 0, qy = ay > 0 ? ay : 0, qz = az > 0 ? az : 0;
      d = Math.sqrt(qx * qx + qy * qy + qz * qz);
      const i = d > 1e-9 ? 1 / d : 0;
      nx = (x < 0 ? -qx : qx) * i; ny = (y < 0 ? -qy : qy) * i; nz = (z < 0 ? -qz : qz) * i;
    }
  } else { // capped cylinder, axis = local Y
    const l = Math.sqrt(x * x + z * z), ar = l - p.r, ay = Math.abs(y) - p.hy;
    const ux = l > 1e-9 ? x / l : 1, uz = l > 1e-9 ? z / l : 0, sy = y < 0 ? -1 : 1;
    if (ar <= 0 && ay <= 0) {
      if (ar > ay) { d = ar; nx = ux; nz = uz; } else { d = ay; ny = sy; }
    } else {
      const qr = ar > 0 ? ar : 0, qy = ay > 0 ? ay : 0;
      d = Math.sqrt(qr * qr + qy * qy);
      const i = d > 1e-9 ? 1 / d : 0;
      nx = ux * qr * i; nz = uz * qr * i; ny = sy * qy * i;
    }
  }
  if (m) {
    N.x = m[0] * nx + m[1] * ny + m[2] * nz;
    N.y = m[3] * nx + m[4] * ny + m[5] * nz;
    N.z = m[6] * nx + m[7] * ny + m[8] * nz;
  } else { N.x = nx; N.y = ny; N.z = nz; }
  return d;
}

export function primAABB(p) {
  if (p.t === SPHERE) return [p.x - p.r, Math.max(p.y - p.r, p.cap ?? -1e9), p.z - p.r, p.x + p.r, p.y + p.r, p.z + p.r];
  const hx = p.t === CYL ? p.r : p.hx, hy = p.hy, hz = p.t === CYL ? p.r : p.hz;
  let ex = hx, ey = hy, ez = hz;
  const m = p.m;
  if (m) {
    ex = Math.abs(m[0]) * hx + Math.abs(m[1]) * hy + Math.abs(m[2]) * hz;
    ey = Math.abs(m[3]) * hx + Math.abs(m[4]) * hy + Math.abs(m[5]) * hz;
    ez = Math.abs(m[6]) * hx + Math.abs(m[7]) * hy + Math.abs(m[8]) * hz;
  }
  return [p.x - ex, p.y - ey, p.z - ez, p.x + ex, p.y + ey, p.z + ez];
}

export class CollisionWorld {
  /** @param prims primitives; @param bounds [x0,y0,z0,x1,y1,z1] playable region */
  constructor(prims, bounds) {
    this.prims = [];
    this.bounds = bounds;
    this.cells = new Map();
    this.stamp = 0;
    this.cand = [];
    this.hit = { t: 1, nx: 0, ny: 0, nz: 0, prim: null };
    for (const p of prims) this.add(p);
  }

  /** sweep: optional [dx,dy,dz] so moving prims (doors) stay indexed over their travel. */
  add(p, sweep) {
    if (p.mask === undefined) p.mask = MASK_ALL;
    p._s = 0; p.on = p.on !== false;
    const a = primAABB(p);
    if (sweep) for (let i = 0; i < 3; i++) { a[i] += Math.min(0, sweep[i]); a[i + 3] += Math.max(0, sweep[i]); }
    // Clip to the playable region: nothing outside it is ever queried.
    const b = this.bounds, pad = 2;
    const x0 = Math.floor(Math.max(a[0], b[0] - pad) / CELL), x1 = Math.floor(Math.min(a[3], b[3] + pad) / CELL);
    const y0 = Math.floor(Math.max(a[1], b[1] - pad) / CELL), y1 = Math.floor(Math.min(a[4], b[4] + pad) / CELL);
    const z0 = Math.floor(Math.max(a[2], b[2] - pad) / CELL), z1 = Math.floor(Math.min(a[5], b[5] + pad) / CELL);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) {
      const k = (x + 512) * 1048576 + (y + 512) * 1024 + (z + 512);
      let c = this.cells.get(k);
      if (!c) this.cells.set(k, (c = []));
      c.push(p);
    }
    this.prims.push(p);
    return p;
  }

  query(x0, y0, z0, x1, y1, z1, mask) {
    const out = this.cand; out.length = 0;
    const s = ++this.stamp;
    const cx1 = Math.floor(x1 / CELL), cy1 = Math.floor(y1 / CELL), cz1 = Math.floor(z1 / CELL);
    for (let x = Math.floor(x0 / CELL); x <= cx1; x++)
      for (let y = Math.floor(y0 / CELL); y <= cy1; y++)
        for (let z = Math.floor(z0 / CELL); z <= cz1; z++) {
          const c = this.cells.get((x + 512) * 1048576 + (y + 512) * 1024 + (z + 512));
          if (!c) continue;
          for (let i = 0; i < c.length; i++) {
            const p = c[i];
            if (p._s === s) continue;
            p._s = s;
            if (p.on && (p.mask & mask)) out.push(p);
          }
        }
    return out;
  }

  /** Swept sphere from p along d (full displacement). Returns shared hit record or null. t is 0..1. */
  sphereCast(p, r, d, mask = MASK_ALL, skip = null) {
    const L = Math.sqrt(d.x * d.x + d.y * d.y + d.z * d.z);
    if (L < 1e-9) return null;
    const ux = d.x / L, uy = d.y / L, uz = d.z / L;
    const g = r + 0.01;
    const c = this.query(
      Math.min(p.x, p.x + d.x) - g, Math.min(p.y, p.y + d.y) - g, Math.min(p.z, p.z + d.z) - g,
      Math.max(p.x, p.x + d.x) + g, Math.max(p.y, p.y + d.y) + g, Math.max(p.z, p.z + d.z) + g, mask);
    let best = L, found = null;
    const h = this.hit;
    for (let i = 0; i < c.length; i++) {
      const q = c[i];
      if (skip && skip(q)) continue;
      let t = 0;
      for (let k = 0; k < 24; k++) {
        const f = primDist(q, p.x + ux * t, p.y + uy * t, p.z + uz * t) - r;
        const s = N.x * ux + N.y * uy + N.z * uz;
        if (s >= -1e-6) break;               // parallel or separating: convexity => never hits later
        if (f <= EPS || k === 23) {
          if (t < best || (!found && t <= best)) { best = t; found = q; h.nx = N.x; h.ny = N.y; h.nz = N.z; }
          break;
        }
        t += f / -s;
        if (t > best) break;
      }
    }
    if (!found) return null;
    h.t = best / L; h.prim = found;
    return h;
  }

  /** Signed distance to the nearest surface, searched within `range` (returns range if nothing is nearer). */
  distance(p, range = 2, mask = MASK_ALL) {
    const c = this.query(p.x - range, p.y - range, p.z - range, p.x + range, p.y + range, p.z + range, mask);
    let d = range;
    for (let i = 0; i < c.length; i++) { const f = primDist(c[i], p.x, p.y, p.z); if (f < d) d = f; }
    return d;
  }

  /** Push a sphere out of anything it overlaps. Returns true if it had to move. */
  depenetrate(p, r, mask = MASK_ALL, iters = 6) {
    let moved = false;
    for (let k = 0; k < iters; k++) {
      const c = this.query(p.x - r, p.y - r, p.z - r, p.x + r, p.y + r, p.z + r, mask);
      let any = false;
      for (let i = 0; i < c.length; i++) {
        const f = primDist(c[i], p.x, p.y, p.z) - r;
        if (f < -EPS) {
          const s = clamp(-f, 0, 0.5) + EPS * 0.5;
          p.x += N.x * s; p.y += N.y * s; p.z += N.z * s;
          any = moved = true;
        }
      }
      if (!any) break;
    }
    return moved;
  }

  inBounds(p, pad = 0) {
    const b = this.bounds;
    return p.x > b[0] - pad && p.y > b[1] - pad && p.z > b[2] - pad && p.x < b[3] + pad && p.y < b[4] + pad && p.z < b[5] + pad;
  }
}
