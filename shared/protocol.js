// Wire format. Poses, snapshots and voice are binary; everything else is small JSON messages.
import { clamp } from './math.js';
export const VERSION = 3;
export const MSG_POSE = 1, MSG_SNAP = 2, MSG_VOICE = 3, MSG_MADE = 4;
/** A finished sentence for the mimic, as Opus packets of 20 ms, in as many messages as it takes: kind, whether this is the first and the last of them, how many packets, their lengths, the packets. */
export const packMade = (kind, pk, most = 3600) => { const out = []; for (let i = 0; i < pk.length;) { let n = 0, size = 0; while (i + n < pk.length && n < 250 && (!n || size + pk[i + n].length + 2 < most)) size += pk[i + n++].length + 2; const b = new Uint8Array(4 + size); b[0] = MSG_MADE; b[1] = kind; b[2] = (i ? 0 : 1) | (i + n >= pk.length ? 2 : 0); b[3] = n; let o = 4 + 2 * n; for (let k = 0; k < n; k++) { const d = pk[i + k]; b[4 + 2 * k] = d.length & 255; b[5 + 2 * k] = d.length >> 8; b.set(d, o); o += d.length; } out.push(b); i += n; } return out; };
/** One such message: { kind, first, last, pk }, or null if it is not one. */
export const readMade = (b) => { const n = b[3], pk = []; let o = 4 + 2 * n; if (!n || b.length < o) return null; for (let k = 0; k < n; k++) { const l = b[4 + 2 * k] | (b[5 + 2 * k] << 8); if (!l || l > 600 || o + l > b.length) return null; pk.push(b.subarray(o, o + l)); o += l; } return o === b.length ? { kind: b[1], first: !!(b[2] & 1), last: !!(b[2] & 2), pk } : null; };
export const POSE_HZ = 30, SNAP_HZ = 30;
export const F_LTOUCH = 1, F_RTOUCH = 2, F_BOOST = 4, F_CARRY = 8, F_GROUND = 16, F_GHOST = 32, F_TEAR = 64, F_LIGHT = 128;
const Q = 256;               // positions: 1/256 m, +-128 m


const p16 = (v) => clamp(Math.round(v * Q), -32768, 32767);
/** Smallest-three quaternion packing, 32 bits (~0.1 degree). */
export function packQuat(q) {
  const a = [q.x, q.y, q.z, q.w]; let m = 0; for (let i = 1; i < 4; i++) if (Math.abs(a[i]) > Math.abs(a[m])) m = i;
  const s = a[m] < 0 ? -1 : 1; let out = m, k = 0;
  for (let i = 0; i < 4; i++) if (i !== m) { out += Math.round((clamp(a[i] * s * Math.SQRT2, -1, 1) * 0.5 + 0.5) * 1023) * 2 ** (2 + 10 * k); k++; }
  return out >>> 0;
}
export function unpackQuat(u, o = {}) {
  const m = u & 3, a = [0, 0, 0, 0]; let k = 0, s = 0;
  for (let i = 0; i < 4; i++) if (i !== m) { const v = (((u >>> (2 + 10 * k)) & 1023) / 1023 * 2 - 1) / Math.SQRT2; a[i] = v; s += v * v; k++; }
  a[m] = Math.sqrt(Math.max(0, 1 - s)); o.x = a[0]; o.y = a[1]; o.z = a[2]; o.w = a[3]; return o;
}
const wv = (d, o, p) => { d.setInt16(o, p16(p.x), true); d.setInt16(o + 2, p16(p.y), true); d.setInt16(o + 4, p16(p.z), true); };
const rv = (d, o) => ({ x: d.getInt16(o, true) / Q, y: d.getInt16(o + 2, true) / Q, z: d.getInt16(o + 4, true) / Q });
/** body = { head:{p,q}, hands:[{p,q},{p,q}] } */
export function writeBody(d, o, b) { [b.head, b.hands[0], b.hands[1]].forEach((x, i) => { wv(d, o + i * 10, x.p); d.setUint32(o + i * 10 + 6, packQuat(x.q), true); }); return o + 30; }
export function readBody(d, o) { const r = (k) => ({ p: rv(d, o + k * 10), q: unpackQuat(d.getUint32(o + k * 10 + 6, true)) }); return { head: r(0), hands: [r(1), r(2)] }; }

/** Which fingers are closed, one bit each: left thumb, index, the broad one, then right. a = [left, right], each [thumb, index, broad] 0..1 */
export const packFists = (a) => a.flat().reduce((n, v, i) => n | (v > 0.5 ? 1 << i : 0), 0);
export const fistBit = (n, hand, finger) => (n >> (hand * 3 + finger)) & 1;
// pose: [1][epoch][flags][fists][clientTime u32][body 30]
export const POSE_BYTES = 38;
export function encodePose(epoch, flags, time, body, fists = 0) {
  const buf = new ArrayBuffer(POSE_BYTES), d = new DataView(buf); d.setUint8(0, MSG_POSE); d.setUint8(1, epoch); d.setUint8(2, flags); d.setUint8(3, fists); d.setUint32(4, time >>> 0, true); writeBody(d, 8, body); return buf;
}
export function decodePose(d) { return d.byteLength === POSE_BYTES ? { epoch: d.getUint8(1), flags: d.getUint8(2), fists: d.getUint8(3) & 63, time: d.getUint32(4, true), body: readBody(d, 8) } : null; }
// snapshot: [2][n][doors u16][serverTime u32] then n * [slot][flags][body 30][fists]
export function encodeSnap(time, doors, list) {
  const buf = new ArrayBuffer(8 + list.length * 33), d = new DataView(buf); d.setUint8(0, MSG_SNAP); d.setUint8(1, list.length); d.setUint16(2, doors, true); d.setUint32(4, time >>> 0, true);
  let o = 8; for (const e of list) { d.setUint8(o, e.slot); d.setUint8(o + 1, e.flags); writeBody(d, o + 2, e.body); d.setUint8(o + 32, e.fists || 0); o += 33; } return buf;
}
export function decodeSnap(d) {
  const n = d.getUint8(1), out = { doors: d.getUint16(2, true), time: d.getUint32(4, true), list: [] };
  for (let i = 0, o = 8; i < n; i++, o += 33) out.list.push({ slot: d.getUint8(o), flags: d.getUint8(o + 1), body: readBody(d, o + 2), fists: d.getUint8(o + 32) }); return out;
}
