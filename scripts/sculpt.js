// Sculpting with distance fields: shapes melted into each other, turned into one closed skin, slimmed down and packed for the page.
import { MeshoptSimplifier } from 'meshoptimizer/simplifier'; import { MeshoptEncoder } from 'meshoptimizer/encoder';
const { max, min, abs, sqrt, hypot } = Math; export const ready = Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready]);
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const step = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
export const mix = (a, b, t) => a + (b - a) * t;
export const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
export const carve = (a, b, k) => -smin(-a, b, k);
export const ell = (x, y, z, cx, cy, cz, rx, ry, rz) => { x -= cx; y -= cy; z -= cz; const a = x / rx, b = y / ry, c = z / rz, k0 = sqrt(a * a + b * b + c * c); if (k0 < 1e-6) return -min(rx, ry, rz); const e = a / rx, f = b / ry, g = c / rz; return (k0 * (k0 - 1)) / sqrt(e * e + f * f + g * g); };
/** Limb from a to b. r is a list of radii spread evenly along it. */
export const limb = (x, y, z, a, b, r) => { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], t = clamp(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz)), q = t * (r.length - 1), i = min(r.length - 2, Math.floor(q)), f = q - i, s = f * f * (3 - 2 * f); return hypot(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t) - (r[i] + (r[i + 1] - r[i]) * s); };

/** Tools that work on one field(x, y, z), the distance to a surface. */
export function sculptor(field) {
  const grad = (x, y, z, e = 0.002) => { const a = field(x + e, y, z) - field(x - e, y, z), b = field(x, y + e, z) - field(x, y - e, z), c = field(x, y, z + e) - field(x, y, z - e), l = hypot(a, b, c) || 1; return [a / l, b / l, c / l, l / (2 * e)]; };
  /** How much sky a point sees: 1 open, 0 deep in a fold. */
  const open = (x, y, z, n, reach = 1, field_ = field) => { let o = 0, w = 0; for (const [s, k] of [[0.006, 0.9], [0.014, 0.8], [0.028, 0.7], [0.05, 0.55], [0.085, 0.4]]) { const t = s * reach; o += k * clamp(field_(x + n[0] * t, y + n[1] * t, z + n[2] * t) / t, 0, 1); w += k; } return clamp(o / w); };
  /** Dense surface: one vertex in every cell the surface crosses, pulled exactly onto it. Only blocks near the surface are ever looked at. */
  function polygonise(lo, size, h = 0.004) {
    const [nx, ny, nz] = size.map((v) => Math.ceil(v / h) + 1), id = (i, j, k) => (k * ny + j) * nx + i, B = 8, bx = Math.ceil(nx / B) + 1, by = Math.ceil(ny / B) + 1, blocks = new Map(), block = (i, j, k) => ((k >> 3) * by + (j >> 3)) * bx + (i >> 3), cellOf = (i, j, k) => ((k & 7) << 6) | ((j & 7) << 3) | (i & 7);
    const G = (i, j, k) => { const b = blocks.get(block(i, j, k)), v = b ? b[cellOf(i, j, k)] : NaN; return v === v ? v : 1; };
    const near = []; for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) if (abs(field(lo[0] + (i + B / 2) * h, lo[1] + (j + B / 2) * h, lo[2] + (k + B / 2) * h)) < B * h * 1.3) near.push([i, j, k]);
    for (const [i0, j0, k0] of near) for (let k = k0; k <= min(nz - 1, k0 + B); k++) for (let j = j0; j <= min(ny - 1, j0 + B); j++) for (let i = i0; i <= min(nx - 1, i0 + B); i++) { const q = block(i, j, k), c = cellOf(i, j, k); let b = blocks.get(q); if (!b) blocks.set(q, (b = new Float32Array(512).fill(NaN))); if (b[c] !== b[c]) b[c] = field(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h); }
    const V = new Map(), P = [], I = [], EDGE = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], g8 = new Float64Array(8);
    const cell = (i, j, k) => { const q = id(i, j, k), was = V.get(q); if (was !== undefined) return was; for (let c = 0; c < 8; c++) g8[c] = G(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2)); let x = 0, y = 0, z = 0, c = 0; for (const [a, b] of EDGE) { const u = g8[a], v = g8[b]; if (u < 0 === v < 0) continue; const t = u / (u - v); x += (a & 1) + ((b & 1) - (a & 1)) * t; y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; c++; }
      let p = [lo[0] + (i + x / c) * h, lo[1] + (j + y / c) * h, lo[2] + (k + z / c) * h]; for (let s = 0; s < 3; s++) { const g = grad(...p, 0.0008), d = clamp(field(...p) / max(0.5, g[3]), -h, h) * 0.9; p = p.map((v, a) => v - g[a] * d); } const v = P.length / 3; V.set(q, v); P.push(...p); return v; };
    for (const [i0, j0, k0] of near) for (let k = max(1, k0); k < min(nz - 1, k0 + B); k++) for (let j = max(1, j0); j < min(ny - 1, j0 + B); j++) for (let i = max(1, i0); i < min(nx - 1, i0 + B); i++) { const s = G(i, j, k) < 0;
      if (s !== G(i + 1, j, k) < 0) quad(cell(i, j - 1, k - 1), cell(i, j, k - 1), cell(i, j, k), cell(i, j - 1, k), s); if (s !== G(i, j + 1, k) < 0) quad(cell(i - 1, j, k - 1), cell(i - 1, j, k), cell(i, j, k), cell(i, j, k - 1), s); if (s !== G(i, j, k + 1) < 0) quad(cell(i - 1, j - 1, k), cell(i, j - 1, k), cell(i, j, k), cell(i - 1, j, k), s); }
    function quad(a, b, c, d, s) { s ? I.push(a, b, c, a, c, d) : I.push(a, c, b, a, d, c); } return { P: new Float32Array(P), I: new Uint32Array(I) };
  }
  return { grad, open, polygonise };
}
/** Fewer triangles, spent where the shape needs them. attr: numbers per vertex worth keeping, each with a weight. */
export const simplify = (idx, P, attr, W, tris) => MeshoptSimplifier.simplifyWithAttributes(idx, P, 3, attr, W.length, W, null, tris * 3, 1, ['Prune'])[0];
/** at(p) gives [normal, distance to the edge of bare skin or bone, openness, colour, kind, weights] for a point of the skin. ex: separate parts; keep(weights) picks which. */
export function pack(P, idx, at, ex, keep) {
  const remap = new Map(), pos = [], nrm = [], col = [], bi = [], bw = [], index = [];
  const put = (p, nn, sk, ao, c, kind, w) => { const l = hypot(...nn) || 1; pos.push(...p.map((v) => Math.round(v * 32000)), 0); nrm.push(...nn.map((v) => Math.round((v / l) * 127)), Math.round(ao * 127)); col.push(...c.map((v) => Math.round(sqrt(clamp(v)) * 255)), kind); let left = 255; const q = w.map(([, v], i) => { const e = i === w.length - 1 ? left : min(left, Math.round(v * 255)); left -= e; return e; }); bi.push(...[0, 1, 2].map((i) => w[i]?.[0] ?? w[0][0]), Math.round((clamp(sk * 20, -1, 1) * 0.5 + 0.5) * 255)); bw.push(...[0, 1, 2].map((i) => q[i] ?? 0), 0); };
  for (const v of idx) { let r = remap.get(v); if (r === undefined) { r = remap.size; remap.set(v, r); const p = [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]; put(p, ...at(p)); } index.push(r); }
  if (ex) { const o = pos.length / 4, use = ex.i, at_ = new Map(); for (let t = 0; t < use.length; t += 3) { const tri = [use[t], use[t + 1], use[t + 2]]; if (keep && !tri.every((v) => keep(ex.w[v]))) continue; for (const v of tri) { let r = at_.get(v); if (r === undefined) { r = o + at_.size; at_.set(v, r); put([ex.p[v * 3], ex.p[v * 3 + 1], ex.p[v * 3 + 2]], [ex.n[v * 3], ex.n[v * 3 + 1], ex.n[v * 3 + 2]], -0.05, 1, [ex.c[v * 3], ex.c[v * 3 + 1], ex.c[v * 3 + 2]], ex.k[v], ex.w[v]); } index.push(r); } } }
  const ids = new Uint32Array(index), [map, count] = MeshoptEncoder.reorderMesh(ids, true, true), move = (src, T, k) => { const d = new T(count * k); for (let i = 0; i < map.length; i++) if (map[i] < count) for (let j = 0; j < k; j++) d[map[i] * k + j] = src[i * k + j]; return d; };
  return { nv: count, ni: ids.length, pos: move(pos, Int16Array, 4), nrm: move(nrm, Int8Array, 4), col: move(col, Uint8Array, 4), bi: move(bi, Uint8Array, 4), bw: move(bw, Uint8Array, 4), index: new Uint16Array(ids) };
}
/** One file: a small header, then the meshes one after another. */
export function bundle(id, meshes, more = {}) {
  const head = Buffer.from(JSON.stringify({ meshes: Object.fromEntries(Object.entries(meshes).map(([k, m]) => [k, [m.nv, m.ni]])), ...more })), pad = Buffer.alloc((8 - ((4 + head.length) % 8)) % 8, 32), len = Buffer.alloc(4); len.writeUInt32LE(head.length + pad.length);
  const body = Object.values(meshes).flatMap((m) => { const b = [m.pos, m.nrm, m.col, m.bi, m.bw, m.index].map((a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength)), n = b.reduce((s, v) => s + v.length, 0); return [...b, Buffer.alloc((8 - (n % 8)) % 8)]; });
  return { data: Buffer.concat([len, head, pad, ...body]), stats: { id, tris: meshes.near.ni / 3, chunks: Object.keys(meshes).length, detail: Object.entries(meshes).map(([k, m]) => `${k} ${m.ni / 3} tris ${m.nv} verts`).join(', ') } };
}
