// The gorilla, sculpted as one continuous surface: a distance field (muscles melted into each other), turned into a single mesh, with bone weights,
// soft shadows and a painted face worked out from the same field. Rest pose: head centre at the origin, facing -z, arms down, mouth a little open.
import * as THREE from 'three'; import { rng } from '../shared/math.js'; import { clamp, step, mix, smin, carve, ell, limb, sculptor, ready, simplify, pack, bundle } from './sculpt.js';
import { REST, NB, HAND, armPole } from '../shared/ape.js';
const { S: SH, E: EL, H: HA, J: JH, gape, lip, eye: EYE } = REST, { max, min, abs, hypot, exp, cos, sin } = Math;
const cg = cos(gape), sg = sin(gape);
/** Height of the lip line; the corners of the mouth turn down. */
const lipY = (x) => lip - 1.7 * x * x;

function skull(x, y, z) {
  let d = ell(x, y, z, 0, 0.036, 0.028, 0.122, 0.128, 0.14); d = smin(d, ell(x, y, z, 0, 0.1, 0.044, 0.08, 0.086, 0.114), 0.08); d = smin(d, ell(x, y, z, 0, -0.025, 0.062, 0.106, 0.098, 0.1), 0.08); d = smin(d, ell(x, y, z, 0.062, -0.048, -0.004, 0.063, 0.08, 0.08), 0.06);
  d = smin(d, ell(x, y, z, 0, -0.004, -0.066, 0.092, 0.104, 0.064), 0.035); // plate of the face
  d = smin(d, ell(x, y, z, 0, -0.066, -0.106, 0.073, 0.047, 0.07), 0.04); // muzzle
  d = smin(d, ell(x, y, z, 0.056, -0.018, -0.102, 0.034, 0.026, 0.026), 0.035); // cheekbone
  d = carve(d, ell(x, y, z, EYE[0], EYE[1] - 0.001, -0.15, 0.03, 0.0175, 0.036), 0.017);
  d = smin(d, limb(x, y, z, [0, 0.043, -0.131], [0.071, 0.0565, -0.094], [0.0215, 0.0245, 0.016]), 0.02); // brow
  d = smin(d, limb(x, y, z, [0, 0.036, -0.127], [0, -0.022, -0.147], [0.011, 0.012, 0.016]), 0.026); // bridge of the nose
  d = smin(d, ell(x, y, z, 0, -0.033, -0.16, 0.024, 0.0155, 0.0175), 0.016); d = smin(d, ell(x, y, z, 0.0265, -0.0385, -0.157, 0.0185, 0.0155, 0.0165), 0.011); return carve(d, ell(x, y, z, 0.0175, -0.0415, -0.18, 0.0098, 0.0074, 0.018), 0.006);
}
/** Lower jaw, measured with the mouth shut. */
const jawD = (x, y, z) => { const Y = JH[1] + (y - JH[1]) * cg - (z - JH[2]) * sg, Z = JH[2] + (y - JH[1]) * sg + (z - JH[2]) * cg; let d = ell(x, Y, Z, 0, -0.1, -0.094, 0.064, 0.041, 0.073); d = smin(d, ell(x, Y, Z, 0, -0.119, -0.132, 0.04, 0.024, 0.029), 0.03); d = smin(d, limb(x, Y, Z, [0.062, -0.075, -0.01], [0.034, -0.1, -0.1], [0.034, 0.028]), 0.03); return smin(d, ell(x, Y, Z, 0, -0.1, -0.03, 0.07, 0.042, 0.07), 0.04); };
const mouthD = (x, y, z) => { const Y = JH[1] + (y - JH[1]) * cg - (z - JH[2]) * sg, l = lipY(x); return max(y - l, l - Y, x - 0.05, z + 0.062); };
function headD(x, y, z) {
  let d = carve(smin(skull(x, y, z), jawD(x, y, z), 0.022), mouthD(x, y, z), 0.007);
  let e = ell(x, y, z, 0.136, 0.012, 0.018, 0.016, 0.033, 0.0235); e = carve(e, ell(x, y, z, 0.151, 0.011, 0.012, 0.013, 0.021, 0.0145), 0.008); return smin(d, e, 0.012);
}
const NECK = [[0, -0.17, 0.058], [0, -0.035, 0.035]], neckD = (x, y, z) => limb(x, y, z, ...NECK, [0.104, 0.092, 0.088]);
function trunk(x, y, z) {
  let d = ell(x, y, z, 0, -0.22, 0.04, 0.172, 0.128, 0.138); d = smin(d, ell(x, y, z, 0, -0.296, 0.046, 0.145, 0.113, 0.128), 0.09); d = smin(d, ell(x, y, z, 0.08, -0.19, 0.092, 0.098, 0.105, 0.072), 0.07);
  d = smin(d, ell(x, y, z, 0.064, -0.218, -0.042, 0.078, 0.06, 0.056), 0.06); return smin(d, limb(x, y, z, [0, -0.085, 0.08], [0.152, -0.162, 0.036], [0.068, 0.067, 0.066]), 0.07);
}
const along = (a, b, t, o = [0, 0, 0]) => [0, 1, 2].map((i) => mix(a[i], b[i], t) + o[i]), dirU = REST.dU, dirF = REST.dF, pole = REST.pole;
const TRI = [along(SH, EL, 0.12, pole.map((v) => v * 0.014)), along(SH, EL, 0.82, pole.map((v) => v * 0.01))], BIC = [along(SH, EL, 0.18, pole.map((v) => -v * 0.016)), along(SH, EL, 0.8, pole.map((v) => -v * 0.008))], WR = along(EL, HA, 0.925);
const upperD = (x, y, z) => { let d = limb(x, y, z, SH, EL, [0.06, 0.064, 0.063, 0.057, 0.052]); d = smin(d, limb(x, y, z, ...TRI, [0.05, 0.056, 0.042]), 0.03); d = smin(d, limb(x, y, z, ...BIC, [0.044, 0.053, 0.04]), 0.03); return smin(d, ell(x, y, z, SH[0] + 0.01, SH[1] - 0.006, SH[2] + 0.012, 0.076, 0.077, 0.075), 0.045); };
const foreD = (x, y, z) => limb(x, y, z, EL, WR, [0.053, 0.0635, 0.065, 0.059, 0.052, 0.0475, 0.034]);
const [THUMB, ...FINGERS] = HAND.digits, digitD = (x, y, z, d) => smin(limb(x, y, z, d.root, d.mid, [d.r[0], d.r[1]]), limb(x, y, z, d.mid, d.tip, [d.r[1], d.r[2]]), 0.004), palmD = (x, y, z) => smin(ell(x, y, z, 0.001, 0.003, 0.004, 0.047, 0.0235, 0.053), limb(x, y, z, [-0.031, 0.0045, -0.029], [0.033, 0.0045, -0.028], [0.0165, 0.0175, 0.0165]), 0.02);
function handD(x, y, z) { // measured from the middle of the right hand, palm down, thumb towards the body
  x -= HA[0]; y -= HA[1]; z -= HA[2]; if (x * x + y * y + z * z > 0.09) return hypot(x, y, z) - 0.15;
  return smin(smin(palmD(x, y, z), smin(digitD(x, y, z, FINGERS[0]), digitD(x, y, z, FINGERS[1]), 0.0025), 0.01), digitD(x, y, z, THUMB), 0.013);
}
/** How far a point of the right hand belongs to its fingers: [bone, share] for each joint that has a say; the rest is palm. */
function digits(x, y, z) {
  const past = (a, b, l) => { const d = b.map((v, i) => v - a[i]), n = hypot(...d); return step(-l, l, ((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / n); }, D = HAND.digits.map((d) => digitD(x, y, z, d)), thumb = 1 / (1 + exp(clamp((D[0] - min(D[1], D[2], palmD(x, y, z))) / 0.0035, -30, 30))), e = [exp(-(D[1] - min(D[1], D[2])) / 0.003), exp(-(D[2] - min(D[1], D[2])) / 0.003)], out = [];
  HAND.digits.forEach((d, i) => { const share = i ? ((1 - thumb) * e[i - 1]) / (e[0] + e[1]) : thumb, a = past(d.root, d.mid, 0.0115), b = past(d.mid, d.tip.map((v, k) => v + d.mid[k] - d.root[k]), 0.008); out.push([HAND.first + i * 2, share * a * (1 - b)], [HAND.first + i * 2 + 1, share * a * b]); }); return out;
}
/** Distance to the whole gorilla. */
export function field(X, y, z) {
  const x = abs(X); let d = smin(trunk(x, y, z), neckD(x, y, z), 0.07); const h = y > -0.32 && x < 0.32 ? headD(x, y, z) : 1; d = smin(d, h, y > -0.13 && z < -0.02 ? 0.03 : 0.045);
  let a = upperD(x, y, z); a = smin(a, foreD(x, y, z), 0.035); a = smin(a, handD(x, y, z), 0.026); return smin(d, a, 0.05);
}
const { grad, open, polygonise } = sculptor(field);
/** Which bones move this point, and how much: [bone, weight] pairs. 0 trunk 1 head 2 jaw 3 lids, then upper arm, forearm, hand for the right (4-6) and the left (7-9), then the fingers, see HAND. */
export function weights(X, y, z) {
  const x = abs(X), k = 0.016, H = min(skull(x, y, z), jawD(x, y, z)), T = trunk(x, y, z), N = neckD(x, y, z), t = clamp(((y - NECK[0][1]) * (NECK[1][1] - NECK[0][1]) + (z - NECK[0][2]) * (NECK[1][2] - NECK[0][2])) / (0.135 ** 2 + 0.023 ** 2)), m = min(H, T, N), eh = exp((m - H) / k), et = exp((m - T) / k), en = exp((m - N) / k), head = (eh + en * step(0.1, 0.9, t)) / (eh + et + en);
  const A = min(upperD(x, y, z), foreD(x, y, z), handD(x, y, z)), arm = 1 / (1 + exp(clamp((A - min(m)) / 0.019, -30, 30))), nx = dirU[0] + dirF[0], ny = dirU[1] + dirF[1], nz = dirU[2] + dirF[2], nl = hypot(nx, ny, nz), fore = step(-0.09, 0.09, ((x - EL[0]) * nx + (y - EL[1]) * ny + (z - EL[2]) * nz) / nl), hand = step(-0.1, -0.022, (x - HA[0]) * dirF[0] + (y - HA[1]) * dirF[1] + (z - HA[2]) * dirF[2]);
  const wide = 0.5 * step(0.042, 0.075, x), up = lipY(min(x, 0.05)) - y, front = JH[2] - z, phi = Math.atan2(up, max(front, 1e-4)), jaw = front > 0 ? step(0.03 - wide, gape - 0.03 + wide, phi) * (1 - step(0.95, 1.6, phi)) * step(0.0, 0.055, hypot(front, up)) : 0, o = X < 0 ? 7 : 4;
  let w = [[0, (1 - arm) * (1 - head)], [1, (1 - arm) * head * (1 - jaw)], [2, (1 - arm) * head * jaw], [o, arm * (1 - fore)], [o + 1, arm * fore * (1 - hand)]]; { const F = arm * fore * hand, L = F > 0.02 ? digits(x - HA[0], y - HA[1], z - HA[2]) : [], palm = 1 - L.reduce((q, v) => q + v[1], 0); w.push([o + 2, F * palm], ...L.map(([b, v]) => [X < 0 ? b + 6 : b, F * v])); } w = w.filter((q) => q[1] > 0.02).sort((a, b) => b[1] - a[1]).slice(0, 3); const s = w.reduce((q, v) => q + v[1], 0); return w.map(([b, v]) => [b, v / s]);
}

// ---- where there is bare skin. Distances in metres, positive on skin; the shader frays the edge with fur.
const oval = (x, y, cx, cy, rx, ry) => { const a = (x - cx) / rx, b = (y - cy) / ry, k0 = hypot(a, b), k1 = hypot(a / rx, b / ry) || 1; return k0 < 1e-5 ? -min(rx, ry) : (k0 * (k0 - 1)) / k1; };
const faceEdge = (x, y) => -smin(oval(x, y, 0.037, 0.026, 0.047, 0.045), oval(x, y, 0, -0.078, 0.07, 0.078), 0.045);
export function bare(X, y, z) {
  const x = abs(X), hx = x - HA[0], hy = y - HA[1], hz = z - HA[2]; if (hypot(hx, hy, hz) < 0.16) return min(max(-0.036 - hz + 0.25 * hy, -0.004 - hy, hx < -0.045 ? -0.05 - hx : -1), 0.052 - hz);
  const ear = 0.0155 - hypot((x - 0.152) * 0.9, y - 0.011, (z - 0.01) * 1.25), face = min(faceEdge(x, y), -0.058 - z), chest = min(-oval(x, y, 0, -0.281, 0.112, 0.1), 0.0 - z); return max(ear, y > -0.175 ? face : chest);
}
const WET = 4, GLOW = 6, GREY = [0.36, 0.33, 0.315], PADS = [0.062, 0.054, 0.056], EAR = [0.12, 0.105, 0.1], GUM = [0.13, 0.012, 0.017];

/** Eyes, eyelids, teeth, tongue, nails, cord and lantern: the few things that really are separate. Each vertex: position, normal, colour, kind, weights. */
function extras(level) {
  const out = { p: [], n: [], c: [], k: [], w: [], i: [] }, V = new THREE.Vector3(), hi = level === 0;
  const add = (g, colour, kind, bone) => { const P = g.attributes.position, N = g.attributes.normal, o = out.p.length / 3; for (let i = 0; i < P.count; i++) { V.fromBufferAttribute(P, i); out.p.push(V.x, V.y, V.z); const c = typeof colour === 'function' ? colour(i, V) : colour; out.c.push(...c); out.w.push(typeof bone === 'function' ? bone(V) : [[bone, 1]]); V.fromBufferAttribute(N, i).normalize(); out.n.push(V.x, V.y, V.z); out.k.push(kind); } const I = g.index ? [...g.index.array] : Array.from({ length: P.count }, (_, i) => i); out.i.push(...I.map((v) => v + o)); };
  const M = (p, r = [0, 0, 0], s = [1, 1, 1]) => new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...s)), jawRest = new THREE.Matrix4().makeTranslation(...JH).multiply(new THREE.Matrix4().makeRotationX(-gape)).multiply(new THREE.Matrix4().makeTranslation(-JH[0], -JH[1], -JH[2]));
  for (const s of [-1, 1]) {
    { // eyeball: rings round the line of sight, so pupil and iris are true circles
      const seg = hi ? 14 : 7, rings = hi ? [0, 0.3, 0.32, 0.5, 0.68, 0.74, 1.3] : [0, 0.33, 0.7, 1.3], P = [], N = [], K = [], I = [], look = [0.05 * -s, -0.05];
      rings.forEach((a, r) => { for (let i = 0; i <= seg; i++) { const t = (i / seg) * 2 * Math.PI, n = V.set(sin(a) * cos(t), sin(a) * sin(t), -cos(a)).applyEuler(new THREE.Euler(look[1], look[0], 0)).toArray(); P.push(s * EYE[0] + n[0] * EYE[3], EYE[1] + n[1] * EYE[3], EYE[2] + n[2] * EYE[3]); N.push(...n); K.push(a < 0.335 ? [0.004, 0.003, 0.003] : a < 0.6 ? [0.12, 0.046, 0.013] : a < 0.73 ? [0.035, 0.014, 0.006] : a < 0.8 ? [0.12, 0.085, 0.062] : [0.075, 0.05, 0.04]); if (r && i) { const q = r * (seg + 1) + i; I.push(q, q - 1, q - seg - 1, q - 1, q - seg - 2, q - seg - 1); } } });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); add(g, (i) => K[i], WET, 1);
    }
    { const g = new THREE.SphereGeometry(EYE[3] + 0.0016, hi ? 10 : 5, hi ? 4 : 2, Math.PI, Math.PI, 0, 1.75); g.applyMatrix4(M([s * EYE[0], EYE[1], EYE[2]], [0.62, 0, s * 0.3])); add(g, [0.034, 0.028, 0.028], 0, 3); }
  }
  if (hi) {
    for (const [bone, m, up] of [[1, null, -1], [2, jawRest, 1]]) for (let i = -4; i <= 4; i++) { const t = i * 0.235, fang = abs(i) === 3, w = fang ? 0.0075 : 0.0068, h = fang ? 0.0155 : 0.0092, r = 0.04, g = new THREE.SphereGeometry(1, 5, 3); g.applyMatrix4(M([sin(t) * r, lipY(abs(sin(t) * r)) + up * (h * 0.42), -0.119 - cos(t) * r * 0.92 + (bone === 2 ? 0.004 : 0)], [0, -t, 0], [w * 0.62, h, 0.0048])); if (m) g.applyMatrix4(m); add(g, [0.66, 0.58, 0.42], WET, bone); }
    { const g = new THREE.SphereGeometry(1, 8, 5); g.applyMatrix4(M([0, lip + 0.002, -0.112], [0, 0, 0], [0.028, 0.0085, 0.042])); g.applyMatrix4(jawRest); add(g, [0.3, 0.04, 0.05], WET, 2); }
    for (const s of [-1, 1]) for (const [n, { mid: b, tip: c, r: [, , fat] }] of HAND.digits.entries()) { const g = new THREE.SphereGeometry(1, 6, 2, 0, 2 * Math.PI, 0, 1.6), a = Math.atan2(c[0] - b[0], -(c[2] - b[2])), dip = Math.atan2(b[1] - c[1], hypot(c[0] - b[0], c[2] - b[2])); g.applyMatrix4(new THREE.Matrix4().makeTranslation(c[0], c[1], c[2]).multiply(new THREE.Matrix4().makeRotationY(-a)).multiply(new THREE.Matrix4().makeRotationX(-dip)).multiply(M([0, fat * 0.76, -0.0025], [0, 0, 0], [fat * 0.6, 0.0034, fat * 0.66]))); if (s < 0) { g.applyMatrix4(new THREE.Matrix4().makeScale(-1, 1, 1)); for (let i = 0; i < g.index.count; i += 3) { const t = g.index.getX(i); g.index.setX(i, g.index.getX(i + 1)); g.index.setX(i + 1, t); } } g.applyMatrix4(new THREE.Matrix4().makeTranslation(s * HA[0], HA[1], HA[2])); add(g, [0.13, 0.115, 0.11], 0, HAND.first + n * 2 + 1 + (s < 0 ? 6 : 0)); }
  }
  { // cord round the neck, laid on the fur, and the lantern hanging from it
    const pts = []; for (let i = 0; i < 28; i++) { const t = (i / 28) * 2 * Math.PI, f = (1 - cos(t)) / 2; pts.push(new THREE.Vector3(sin(t) * mix(0.14, 0.118, f), mix(-0.1, -0.3, f ** 1.25), mix(0.17, -0.17, f))); }
    for (let pass = 0; pass < 13; pass++) { for (const v of pts) for (let k = 0; k < 12; k++) { const p = v.toArray(), d = field(...p) - 0.0035, g = grad(...p); v.set(...p.map((u, a) => u - g[a] * clamp(d, -0.02, 0.02) * 0.7)); } if (pass < 12) { const old = pts.map((v) => v.clone()); pts.forEach((v, i) => v.multiplyScalar(0.5).addScaledVector(old[(i + 27) % 28], 0.25).addScaledVector(old[(i + 1) % 28], 0.25)); } }
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), hi ? 40 : 18, hi ? 0.005 : 0.006, hi ? 4 : 3, true), [0.13, 0.07, 0.032], 0, (v) => { const w = weights(v.x, v.y, v.z).filter(([b]) => b !== 1 && b !== 2), s = w.reduce((q, e) => q + e[1], 0); return s > 0 ? w.map(([b, e]) => [b, e / s]) : [[0, 1]]; });
    const low = pts[14], y = low.y, z = low.z - 0.017, seg = hi ? 9 : 5, B = [0.3, 0.21, 0.09], cyl = (a, b, h, dy) => new THREE.CylinderGeometry(a, b, h, seg).translate(0, y + dy, z); add(cyl(0.0125, 0.021, 0.013, -0.008), B, 0, 0); add(cyl(0.0178, 0.0178, 0.036, -0.032), [1, 1, 1], GLOW, 0); add(cyl(0.0215, 0.0215, 0.008, -0.053), B, 0, 0); if (hi) { add(new THREE.TorusGeometry(0.0068, 0.0021, 3, 8).translate(0, y + 0.002, z), B, 0, 0); for (let i = 0; i < 4; i++) add(new THREE.CylinderGeometry(0.0021, 0.0021, 0.04, 3, 1, true).translate(sin(i * 1.571 + 0.785) * 0.0192, y - 0.032, z + cos(i * 1.571 + 0.785) * 0.0192), B, 0, 0); }
  }
  return out;
}

/** Everything a page needs, packed: three meshes (near, far, own arms) and the curved plate for the name. */
export async function bakeGorilla() {
  await ready; const { P, I } = polygonise([-0.58, -0.94, -0.56], [1.16, 1.2, 0.82]), n = P.length / 3, A = 11, attr = new Float32Array(n * A), arm = new Float32Array(n);
  for (let i = 0; i < n; i++) { const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], g = grad(...p), w = weights(...p), of = (f) => w.reduce((s, [b, v]) => s + (f(b) ? v : 0), 0); arm[i] = of((b) => b > 3); attr.set([g[0], g[1], g[2], clamp(bare(...p) * 40, -1, 1), of((b) => b === 1 || b === 2), of((b) => b === 2), arm[i], of((b) => b === 5 || b === 8), of((b) => b === 6 || b === 9 || b >= HAND.first), of((b) => b >= HAND.first), of((b) => b >= HAND.first && b % 2 === 1)], i * A); }
  const slim = (idx, tris) => simplify(idx, P, attr, [0.55, 0.55, 0.55, 0.35, 0.25, 0.3, 0.25, 0.25, 0.25, 0.3, 0.3], tris);
  const own = []; for (let i = 0; i < I.length; i += 3) if (max(arm[I[i]], arm[I[i + 1]], arm[I[i + 2]]) > 0.3) own.push(I[i], I[i + 1], I[i + 2]);
  const at = (p) => { const g = grad(...p, 0.0028).slice(0, 3), x = abs(p[0]), m = mouthD(x, p[1], p[2]), hand = p[1] < -0.6, gum = p[2] > -0.165 && p[2] < -0.05 && x < 0.052 && p[1] < lipY(x) + 0.004 && m < 0.003 && g[1] * (p[1] > lipY(x) - 0.006 ? -1 : 1) > 0.5; return [g, gum ? 0.05 : bare(...p), open(...p, g), gum ? GUM : hand ? PADS : x > 0.12 && p[1] > -0.1 ? EAR : GREY, gum ? 2 : 1, weights(...p)]; };
  const E0 = extras(0), meshes = { near: pack(P, slim(I, 4000), at, E0), far: pack(P, slim(I, 1300), at, extras(1)), own: pack(P, slim(new Uint32Array(own), 3000), at, E0, (w) => [6, 9].includes(w[0][0]) || w[0][0] >= HAND.first) };
  const plate = []; for (let j = 0; j <= 2; j++) for (let i = 0; i <= 12; i++) { const x = (i / 12 - 0.5) * 0.212, y = -0.231 + (j / 2 - 0.5) * 0.0288; let z = -0.3; for (let k = 0; k < 80; k++) z += max(0, field(x, y, z) - 0.0065) * 0.8; plate.push(x, y, z); }
  return bundle('gorilla', meshes, { plate: plate.map((v) => +v.toFixed(5)) });
}

/** The face, painted flat from the front, 26 cm square: x to the right, y up. Greys only. */
export function paintFace(size) {
  const r = rng(77), out = new Float32Array(size * size), streak = Array.from({ length: 900 }, () => [r() * 0.26 - 0.13, r() * 0.26 - 0.13, 0.008 + r() * 0.022, (r() - 0.5) * 0.9, r() - 0.5, 0.0009 + r() * 0.0016]), noise = new Float32Array(size * size);
  for (const [x, y, l, a, v, w] of streak) for (let t = 0; t < 1; t += 0.02) { const px = x + sin(a) * l * t, py = y - cos(a) * l * t; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const X = Math.round((px / 0.26 + 0.5) * size) + i, Y = Math.round((py / 0.26 + 0.5) * size) + j; if (X >= 0 && Y >= 0 && X < size && Y < size) { const d = hypot((X + 0.5) / size * 0.26 - 0.13 - px, (Y + 0.5) / size * 0.26 - 0.13 - py), e = clamp(1 - d / w) * 0.12; noise[Y * size + X] += (v - noise[Y * size + X]) * e; } } }
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const X = ((i + 0.5) / size - 0.5) * 0.26, y = ((j + 0.5) / size - 0.5) * 0.26, x = abs(X); let z = -0.27; for (let k = 0; k < 70 && z < 0; k++) z += max(0.0003, field(x, y, z) * 0.75); const g = grad(x, y, z, 0.0015), ao = open(x, y, z, g, 0.55, (X, Y, Z) => headD(abs(X), Y, Z)), eyeD = oval(x, y, EYE[0] + 0.001, EYE[1] - 0.001, 0.026, 0.0185), edge = faceEdge(x, y);
    let c = 0.46; c = mix(c, 0.35, step(0.03, 0.09, y)); c = mix(c, 0.54, step(0.0, 0.03, 0.035 - hypot(x * 0.8, y + 0.072))); c = mix(c, 0.52, step(0, 0.02, 0.022 - hypot((x - 0.06) * 0.8, (y + 0.02) * 1.3)));
    c = mix(c, 0.036, 1 - step(0.0, 0.013, eyeD)); c = mix(c, 0.15, (1 - step(0.008, 0.026, abs(y - 0.053 - 0.12 * x))) * (1 - step(0.055, 0.08, x)) * 0.75); // rings round the eyes, dark brow
    { const wing = oval(x, y, 0.0265, -0.0385, 0.0195, 0.0165), pad = min(wing, oval(x, y, 0, -0.034, 0.024, 0.0155)); c = mix(c, 0.19, 1 - step(-0.004, 0.005, pad)); c = mix(c, 0.045, exp(-(((pad - 0.002) / 0.0026) ** 2)) * step(0.012, 0.024, x) * 0.8); c = mix(c, 0.008, 1 - step(-0.002, 0.003, oval(x, y, 0.0175, -0.042, 0.0092, 0.0072))); c *= 1 - 0.5 * exp(-((x / 0.0016) ** 2)) * step(-0.052, -0.046, y) * (1 - step(-0.034, -0.026, y)); } // nose
    const l = lipY(x), Y = JH[1] + (y - JH[1]) * cg - (z - JH[2]) * sg; if (x < 0.062) { const up = y > l - 0.001 ? y - l : Y - l < 0.001 ? l - Y : 0; c = mix(c, 0.13, (1 - step(0.0, 0.0085, up)) * (1 - step(0.045, 0.062, x))); if (up < 0.03) c *= 1 - 0.16 * step(0.35, 1, sin(x * 760 + 5 * sin(y * 90))) * (1 - step(0.008, 0.03, up)); }
    for (const [cy, w] of [[-0.0135, 0.5], [-0.0205, 0.35]]) { const q = y - cy - EYE[1] + 0.001 - 6 * (x - EYE[0]) ** 2; c *= 1 - w * exp(-((q / 0.0016) ** 2)) * step(0.018, 0.026, x) * (1 - step(0.055, 0.07, x)); } for (const wx of [0.006, 0.0165]) c *= 1 - 0.4 * exp(-(((x - wx - 0.25 * (y - 0.045)) / 0.0015) ** 2)) * step(0.028, 0.036, y) * (1 - step(0.056, 0.068, y));
    c *= 1 - 0.55 * (1 - step(0.0, 0.011, edge)); out[j * size + i] = clamp(c * (1 + 0.62 * noise[j * size + i]) * (0.22 + 0.78 * ao ** 1.25));
  }
  return out;
}
export { NB, armPole };
