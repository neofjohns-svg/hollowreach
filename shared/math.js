// Tiny allocation-light vector helpers shared by client, server and tests.
export const v3 = (x = 0, y = 0, z = 0) => ({ x, y, z });
export const set = (o, x, y, z) => { o.x = x; o.y = y; o.z = z; return o; };
export const copy = (o, a) => { o.x = a.x; o.y = a.y; o.z = a.z; return o; };
export const clone = (a) => ({ x: a.x, y: a.y, z: a.z });
export const sub = (a, b, o = v3()) => set(o, a.x - b.x, a.y - b.y, a.z - b.z);
export const add = (a, b, o = v3()) => set(o, a.x + b.x, a.y + b.y, a.z + b.z);
export const madd = (o, a, s) => set(o, o.x + a.x * s, o.y + a.y * s, o.z + a.z * s);
export const scale = (o, s) => set(o, o.x * s, o.y * s, o.z * s);
export const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
export const len = (a) => Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const rotY = (a, yaw, o = v3()) => {
  const c = Math.cos(yaw), s = Math.sin(yaw), x = a.x, z = a.z;
  return set(o, c * x + s * z, a.y, -s * x + c * z);
};
export const finite3 = (a) => Number.isFinite(a.x) && Number.isFinite(a.y) && Number.isFinite(a.z);

// Deterministic RNG (mulberry32) so client, server and bake agree on map layout.
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

// Row-major 3x3 from Euler (applied X, then Y, then Z in local space => R = Ry*Rx*Rz).
export function eulerMat(rx, ry, rz) {
  const a = Math.cos(rx), b = Math.sin(rx), c = Math.cos(ry), d = Math.sin(ry), e = Math.cos(rz), f = Math.sin(rz);
  return [c * e + d * b * f, d * b * e - c * f, d * a, a * f, a * e, -b, c * b * f - d * e, d * f + c * b * e, c * a];
}
/** How near the way from a to b comes to somebody whose head is at h: to their head, chest or belly. */
export const near = (a, b, h) => { const d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }, n = d.x * d.x + d.y * d.y + d.z * d.z || 1e-9; return Math.min(...[0, -0.22, -0.42].map((y) => { const p = { x: h.x, y: h.y + y, z: h.z }, k = Math.max(0, Math.min(1, ((p.x - a.x) * d.x + (p.y - a.y) * d.y + (p.z - a.z) * d.z) / n)); return dist(p, { x: a.x + d.x * k, y: a.y + d.y * k, z: a.z + d.z * k }); })); };
