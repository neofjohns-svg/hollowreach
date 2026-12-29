// Procedural, tileable 256x256 textures packed into one array texture (single world material).
import { rng } from '../shared/math.js'; import { paintFace } from './gorilla.js';
/** Steepest slope of the Hush's hide that the texture can hold. */
export const HIDE_SLOPE = 60;
export const TEX = 256, LAYERS = 29;
const smooth = (t) => t * t * (3 - 2 * t);
function noise(seed, per) { const r = rng(seed), g = Array.from({ length: per * per }, r); return (x, y) => { x = (x * per) % per; y = (y * per) % per; const X = Math.floor(x), Y = Math.floor(y), a = smooth(x - X), b = smooth(y - Y), X1 = (X + 1) % per, Y1 = (Y + 1) % per; return (g[Y * per + X] * (1 - a) + g[Y * per + X1] * a) * (1 - b) + (g[Y1 * per + X] * (1 - a) + g[Y1 * per + X1] * a) * b; }; }
const fbm = (seed, base = 4, oct = 4) => { const n = Array.from({ length: oct }, (_, i) => noise(seed + i * 71, base << i)); return (x, y) => { let s = 0, a = 0.5, t = 0; for (const f of n) { s += f(x, y) * a; t += a; a *= 0.55; } return s / t; }; };
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), clamp = (v) => Math.max(0, Math.min(1, v)), mul = (c, k) => c.map((v) => v * k);
const line = (u, n, w) => { const f = (u * n) % 1, d = Math.min(f, 1 - f) / n; return clamp(1 - d / w); };
export function makeTextures() {
  const A = fbm(1), B = fbm(9, 8, 4), C = fbm(33, 16, 3), D = fbm(77, 2, 5), S = noise(5, 128);
  const panel = (x, y, n, base, dark, w = 0.006) => { const e = Math.max(line(x, n, w), line(y, n, w)); return mix(mix(base, dark, A(x, y) * 0.6), mul(dark, 0.45), e); };
  const L = [
    (x, y) => { const c = mix([0.36, 0.36, 0.35], [0.56, 0.55, 0.53], A(x, y) * 0.8 + S(x, y) * 0.2); return mul(c, clamp((D(x, y) - 0.4) * 3) * 0.35 + 0.68); },                               // concrete
    (x, y) => { const c = panel(x, y, 2, [0.5, 0.53, 0.56], [0.33, 0.36, 0.4]); const u = (x * 2) % 1, v = (y * 2) % 1, r = Math.hypot(Math.min(u, 1 - u) - 0.07, Math.min(v, 1 - v) - 0.07); return r < 0.02 ? [0.68, 0.7, 0.72] : c; }, // metal
    (x, y) => { const c = panel(x, y, 6, [0.76, 0.79, 0.77], [0.6, 0.65, 0.62], 0.005); return mix(c, [0.36, 0.33, 0.24], clamp((D(x, y) - 0.6) * 3.2)); },                                        // tile
    (x, y) => mix([0.42, 0.22, 0.12], [0.33, 0.35, 0.36], clamp((B(x, y) - 0.42) * 5)).map((v) => v * (0.75 + 0.4 * C(x, y))),                                                               // rust
    (x, y) => { const h = B(x, y), k = Math.abs(A(x, y) - 0.5) * 2; return mul(mix([0.25, 0.23, 0.22], [0.5, 0.46, 0.42], h), 0.55 + 0.6 * clamp(k * 3)); },                                  // rock
    (x, y) => mul(mix([0.27, 0.19, 0.12], [0.46, 0.35, 0.23], B(x, y)), 0.75 + 0.5 * S(x, y) * C(x, y)),                                                                                    // dirt
    (x, y) => { const i = Math.floor(x * 6), g = A((x * 4) % 1, (y * 0.5 + i * 0.37) % 1), k = noise0(i); return mul(mix([0.4, 0.27, 0.15], [0.62, 0.44, 0.27], g), (0.75 + 0.3 * k) * (1 - 0.75 * Math.max(line(x, 6, 0.004), line((y + i * 0.31) % 1, 1, 0.003)))); }, // planks
    (x, y) => { const v = A((x * 3) % 1, y * 0.5), k = Math.abs(v - 0.5) * 2; return mul(mix([0.2, 0.15, 0.11], [0.42, 0.33, 0.25], clamp(k * 2.4)), 0.8 + 0.35 * C(x, y)); },               // bark
    (x, y) => mix(mix([0.13, 0.19, 0.1], [0.27, 0.34, 0.16], C(x, y)), [0.29, 0.22, 0.14], clamp((A(x, y) - 0.56) * 4)).map((v) => v * (0.8 + 0.45 * S(x, y))),                              // grass
    (x, y) => { const c = (Math.floor(x * 4) + Math.floor(y * 4)) % 2 ? [0.64, 0.61, 0.57] : [0.38, 0.36, 0.38], v = clamp(1 - Math.abs(A(x, y) - 0.5) * 22); return mul(mix(c, [0.8, 0.78, 0.75], v * 0.4), (0.7 + 0.45 * D(x, y)) * (1 - 0.5 * Math.max(line(x, 4, 0.003), line(y, 4, 0.003)))); }, // marble
    (x, y) => mul(mix(y < 0.5 ? [0.56, 0.6, 0.56] : [0.66, 0.65, 0.6], [0.4, 0.38, 0.33], clamp((D(x, y) - 0.52) * 4)), 0.85 + 0.25 * B(x, y)),                                               // plaster
    (x, y) => { const u = (x * 12) % 1, v = (y * 12) % 1, b = Math.min(Math.abs(u - 0.5), Math.abs(v - 0.5)) > 0.24; return b ? [0.1, 0.11, 0.12] : mul([0.45, 0.47, 0.5], 0.7 + 0.5 * B(x, y)); }, // grate
    (x, y) => mix([0.4, 0.56, 0.58], [0.6, 0.76, 0.76], clamp(A(x, y) + (Math.abs(((x + y) * 3) % 1 - 0.5) < 0.05 ? 0.4 : 0))),                                                              // glass
    (x, y) => { const p = (Math.floor(x * 8) + Math.floor(y * 8)) % 2; return mul(p ? [0.34, 0.17, 0.2] : [0.27, 0.15, 0.22], 0.7 + 0.5 * S(x, y) + 0.2 * A(x, y)); },                       // carpet
    () => [1, 1, 1],                                                                                                                                                                         // lamp
    (x, y) => { const row = Math.floor(y * 10), u = (x * 5 + (row % 2) * 0.5) % 1, m = Math.max(line(u, 1, 0.045), line(y, 10, 0.005)), k = noise0(row * 7 + Math.floor((x * 5 + (row % 2) * 0.5) % 5)); return mix(mul(mix([0.42, 0.2, 0.15], [0.56, 0.32, 0.24], k), 0.75 + 0.4 * B(x, y)), [0.42, 0.4, 0.37], m * 0.8); }, // brick
    (x, y) => mul(mix([0.07, 0.13, 0.08], [0.2, 0.29, 0.14], C(x, y)), 0.6 + 0.8 * S(x, y)),                                                                                                 // leaves
    (x, y) => mix([0.42, 0.3, 0.6], [0.8, 0.68, 1], clamp(Math.abs(B(x, y) - 0.5) * 5)),                                                                                                     // crystal
    (x, y) => mul((x * 4 + y * 4) % 1 < 0.5 ? [0.72, 0.55, 0.1] : [0.13, 0.12, 0.12], 0.6 + 0.6 * A(x, y)),                                                                                  // hazard
    (x, y) => mul([0.9, 0.89, 0.86], 0.78 + 0.2 * B(x, y) + 0.1 * S(x, y) - 0.25 * clamp((D(x, y) - 0.62) * 5)),                                                                                  // paint
    (x, y) => { const v = 0.5 + (S(x, y) - 0.5) * 0.42 + (C(x, y) - 0.5) * 0.42; return [v, v, v]; },                                      // fine grain laid over everything up close
    (() => { // red: fur, painted stroke by stroke, all running down. green: distance to the nearest crack, for fur that glows from within.
      const r = rng(301), P = new Float32Array(TEX * TEX).fill(0.4), w = (v) => ((v % TEX) + TEX) % TEX;
      for (const [n, len, wide, lo, hi, a] of [[420, 46, 9, 0.24, 0.6, 0.7], [1100, 34, 4.5, 0.18, 0.78, 0.65], [2300, 24, 2.4, 0.12, 1, 0.6]]) for (let k = 0; k < n; k++) {
        const x0 = r() * TEX, y0 = r() * TEX, l = len * (0.6 + 0.8 * r()), lean = (r() - 0.5) * 0.42, bend = (r() - 0.5) * 0.35, v = lo + (hi - lo) * r() ** 1.4, half = wide * (0.6 + 0.6 * r()) / 2;
        for (let t = 0; t < l; t++) { const u = t / l, c = x0 + t * lean + bend * t * u, h = half * Math.min(1, 6 * u) * (1 - 0.75 * u * u); for (let q = Math.floor(c - h - 1); q <= c + h + 1; q++) { const e = clamp(h + 0.5 - Math.abs(q - c)) * a; if (e > 0) { const o = w(Math.floor(y0 + t)) * TEX + w(q); P[o] += (v - P[o]) * e; } } }
      }
      const N = 9, pt = Array.from({ length: N * N }, () => [r(), r()]); return (x, y) => {
        const X = x + (B(x, y) - 0.5) * 0.09, Y = y + (B(y, x) - 0.5) * 0.09, cx = Math.floor(X * N), cy = Math.floor(Y * N); let a = 9, b = 9; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const [px, py] = pt[(((cy + j) % N + N) % N) * N + (((cx + i) % N) + N) % N], d = Math.hypot(cx + i + px - X * N, cy + j + py - Y * N); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
        return [P[Math.floor(y * TEX) * TEX + Math.floor(x * TEX)], clamp(b - a), 0]; };
    })(),
    (() => { const F = paintFace(TEX), enc = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055); return (x, y) => Array(3).fill(enc(F[Math.floor(y * TEX) * TEX + Math.floor(x * TEX)])); })(), // the gorilla's face
    (x, y) => { // wallpaper: tired yellow, faint stripes of little chevrons, damp creeping through
      const n = Math.floor(x * 8), u = (x * 8) % 1, v = (y * 8 + (n % 2) * 0.5) % 1, d = Math.abs(v - 0.62 + Math.abs(u - 0.5) * 0.75), c = mix(n % 2 ? [0.8, 0.7, 0.35] : [0.755, 0.65, 0.305], [0.64, 0.53, 0.22], clamp(1 - d / 0.075) * 0.6 + clamp(1 - Math.min(u, 1 - u) / 0.035) * 0.3);
      const run = clamp((A((x * 3) % 1, y * 0.25 + 0.1) - 0.56) * 5) * 0.4; return mul(mix(mix(c, [0.4, 0.31, 0.15], clamp((D(x, y) - 0.53) * 3.6) * 0.75), [0.33, 0.25, 0.12], run), 0.82 + 0.16 * B(x, y) + 0.05 * S(x, y)); },
    (x, y) => { // ceiling tiles, two foot square: pinholes, and brown rings where water came through
      const g = Math.max(line(x, 3, 0.006), line(y, 3, 0.006)), hole = S((x * 1.7) % 1, (y * 1.7) % 1) > 0.86 ? 0.72 : 1, q = D((x + 0.37) % 1, (y + 0.61) % 1), ring = clamp(1 - Math.abs(q - 0.63) * 34); return mul(mix(mul([0.8, 0.77, 0.63], hole), [0.5, 0.37, 0.18], ring * 0.8 + clamp((q - 0.6) * 6) * 0.5), (0.86 + 0.1 * B(x, y)) * (1 - 0.55 * g)); },
    (x, y) => { const c = mix([0.43, 0.375, 0.225], [0.6, 0.535, 0.345], 0.25 + 0.5 * S(x, y) + 0.25 * C(x, y)); return mul(mix(c, [0.25, 0.205, 0.12], clamp((D((x + 0.2) % 1, y) - 0.5) * 3.2) * 0.7), 0.88 + 0.2 * A(x, y)); }, // damp carpet
    (x, y) => { const i = Math.floor(x * 8), j = Math.floor(y * 8), g = Math.max(line(x, 8, 0.0045), line(y, 8, 0.0045)); return mix(mul([0.8, 0.9, 0.89], 0.9 + 0.12 * noise0(i * 17 + j * 31) + 0.05 * B(x, y)), [0.46, 0.62, 0.62], g * 0.85); }, // pool tile
    (() => { // the Hush. Relief, dried and wrinkled (its slopes are added below), and in the next layer the veins under the skin and cracks in the bone
      const enc = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055), W1 = fbm(411, 6, 4), W2 = fbm(431, 12, 3), VE = fbm(457, 5, 4), ridge = (v) => 1 - Math.abs(v * 2 - 1);
      return (x, y) => { const sx = x + (A(x, y) - 0.5) * 0.12, a = ridge(W1((sx % 1 + 1) % 1, y)), b = ridge(W2((x * 2) % 1, y)), rel = clamp(0.62 * a ** 2.2 + 0.3 * b ** 1.6 + 0.16 * S(x, y) - 0.12), l = Math.abs(VE(x, y) - 0.5), l2 = Math.abs(W2((x + 0.31) % 1, (y + 0.17) % 1) - 0.5), vein = Math.max(clamp(1 - l / 0.0125), 0.7 * clamp(1 - l2 / 0.01) * clamp((D(x, y) - 0.45) * 6)); return [enc(rel), vein, 0]; };
    })(),
    () => [0, 0, 0],
  ];
  const out = new Uint8Array(TEX * TEX * 3 * LAYERS); let o = 0;
  for (const f of L) for (let y = 0; y < TEX; y++) for (let x = 0; x < TEX; x++) for (const v of f((x + 0.5) / TEX, (y + 0.5) / TEX)) out[o++] = Math.round(clamp(v) * 255);
  { // all the Hush's hide needs in one look-up: relief, which way each spot leans, and (from the last layer, which the page folds in as a fourth channel) the veins
    const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), N = TEX * TEX * 3, L0 = (LAYERS - 2) * N, L1 = (LAYERS - 1) * N, H = new Float32Array(TEX * TEX); for (let i = 0; i < TEX * TEX; i++) { H[i] = lin(out[L0 + i * 3] / 255); out[L1 + i * 3] = out[L0 + i * 3 + 1]; }
    const at = (x, y) => H[((y + TEX) % TEX) * TEX + ((x + TEX) % TEX)], k = (a, b) => Math.round(clamp(0.5 + (((a - b) * TEX) / 2) / HIDE_SLOPE) * 255); for (let y = 0; y < TEX; y++) for (let x = 0; x < TEX; x++) { const i = (y * TEX + x) * 3; out[L0 + i + 1] = k(at(x + 1, y), at(x - 1, y)); out[L0 + i + 2] = k(at(x, y + 1), at(x, y - 1)); }
  }
  return out;
}
const noise0 = (i) => { const s = Math.sin(i * 127.1 + 3.3) * 43758.5; return s - Math.floor(s); };
