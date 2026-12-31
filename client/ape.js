// Gorillas and the monster's bodies: one smooth skin each over a handful of bones, in two or three draws. The skins are sculpted by scripts/gorilla.js, hush.js, latchjaw.js, deadfall.js and choir.js.
import * as THREE from 'three'; import { apeMat, apeMirror, apeOwn, apeThrough, hushMat, hushMirror, hushOwn, hushThrough, U } from './world.js'; import { REST, NB, ARM, BEASTS, HAND, elbow } from '../shared/ape.js'; import { HUSHES } from '../shared/rules.js';
export const WIDE = 84; const ROWS = 56, INFO = 45, v3 = (a) => new THREE.Vector3(...a), X = new THREE.Vector3(1, 0, 0), wrap = (a) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
const m = new THREE.Matrix4(), n = new THREE.Matrix4(), inv = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), qi = new THREE.Quaternion(), a = new THREE.Vector3(), b = new THREE.Vector3(), t = new THREE.Vector3(), hl = new THREE.Vector3();
/** Angle that turns u into w about the axis. */
const turn = (u, w, axis) => Math.atan2(t.crossVectors(u, w).dot(axis), u.dot(w));
const frame = (x, y) => new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)), flat = (u, axis) => u.clone().addScaledVector(axis, -u.dot(axis)).normalize();
/** The arm at rest, and what never changes about it. */
const sides = (R) => [1, -1].map((s) => { const f = ([x, y, z]) => v3([x * s, y, z]), S = f(R.S), E = f(R.E), H = f(R.H), u = f(R.dU), d = f(R.dF), px = new THREE.Vector3().crossVectors(H.clone().sub(S), f(R.pole)).normalize(), lateral = flat(X, d); return { s, S, E, H, u, d, px, hand: turn(px, lateral, d), foreInv: frame(px, d).transpose() }; });
const APE = { sides: sides(REST), arm: ARM }, eye = new THREE.Vector3(0, REST.eye[1], REST.eye[2]), jaw = v3(REST.J), size = new THREE.Vector3();
/** The monster's bodies, ready to be bent. */
const RIGS = Object.fromEntries(Object.entries(BEASTS).map(([id, R]) => { const both = (p) => [1, -1].map((s) => new THREE.Vector3(p[0] * s, p[1], p[2])); return [id, { R, plain: id === 'hush' ? 0 : 1, sides: sides(R), arm: R.arm, to: R.to, maw: v3(R.J), ribs: v3(R.ribs), leg: R.leg && both(R.leg), feel: R.feel && both(R.feel), chain: R.chain && both(R.E.map((v, i) => v + (R.H[i] - v) * R.chain)), petals: R.petals && Array.from({ length: R.petals.n }, (_, i) => { const a = (i / R.petals.n) * 2 * Math.PI, c = Math.cos(a), k = Math.sin(a); return { at: new THREE.Vector3(c * R.petals.r, k * R.petals.r, R.petals.z), axis: new THREE.Vector3(-k, c, 0) }; }) }]; }));
/** Where a finger bends, in the rest pose, for each side: [right, left]. */
const DIGITS = [1, -1].map((s) => HAND.digits.map((d) => { const f = (p) => new THREE.Vector3(REST.H[0] * s + p[0] * s, REST.H[1] + p[1], REST.H[2] + p[2]); return { root: f(d.root), mid: f(d.mid), axis: new THREE.Vector3(d.axis[0], d.axis[1] * s, d.axis[2] * s), bend: d.bend }; })), LIMP = [[0.35, 0.45, 0.5], [0.35, 0.4, 0.55]], m2 = new THREE.Matrix4();
/** What M does, but about the point c. */
const about = (M, c) => M.setPosition(c).multiply(n.makeTranslation(-c.x, -c.y, -c.z));
/** Rotation r about `from`, stretched k times along `along`, then moved so that `from` lands on `to`. */
const limb = (out, r, from, to, along, k) => { const e = out.elements, c = k - 1, { x, y, z } = along; out.set(1 + c * x * x, c * x * y, c * x * z, 0, c * x * y, 1 + c * y * y, c * y * z, 0, c * x * z, c * y * z, 1 + c * z * z, 0, 0, 0, 0, 1).premultiply(n.makeRotationFromQuaternion(r)); a.copy(from).applyMatrix4(out); e[12] = to.x - a.x; e[13] = to.y - a.y; e[14] = to.z - a.z; return out; };

export class Apes {
  constructor(scene) { this.scene = scene; this.data = new Float32Array(WIDE * ROWS * 4); this.tex = new THREE.DataTexture(this.data, WIDE, ROWS, THREE.RGBAFormat, THREE.FloatType); this.tex.needsUpdate = true; U.uBones.value = this.tex; this.n = 0; this.sets = []; this.glass = false; this.group = null; this.plate = null; this.warm = 0; this.beasts = {}; }
  /** Everybody arrives as a file. who: 'ape', or one of BEASTS. */
  load(buf, who = 'ape') {
    const dv = new DataView(buf), hl = dv.getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))); let o = 4 + hl; if (h.plate) this.plate = h.plate; const geo = {}; if (who === 'ape') this.geo = geo;
    for (const [k, [nv, ni]] of Object.entries(h.meshes)) { const s = o, take = (T, c) => { const r = new T(buf, o, c); o += r.byteLength; return r; }, g = (geo[k] = { position: new THREE.BufferAttribute(take(Int16Array, nv * 4), 4, true), nrm: new THREE.BufferAttribute(take(Int8Array, nv * 4), 4, true), col: new THREE.BufferAttribute(take(Uint8Array, nv * 4), 4, true), bi: new THREE.BufferAttribute(take(Uint8Array, nv * 4), 4), bw: new THREE.BufferAttribute(take(Uint8Array, nv * 4), 4, true), index: new THREE.BufferAttribute(take(Uint16Array, ni), 1), tris: ni / 3 }); o = s + Math.ceil((o - s) / 8) * 8; void g; }
    const set = (kind, parent, mat) => { const G = new THREE.InstancedBufferGeometry(), g = geo[kind], rows = new THREE.InstancedBufferAttribute(new Float32Array(ROWS), 1); for (const k of ['position', 'nrm', 'col', 'bi', 'bw']) G.setAttribute(k, g[k]); G.setIndex(g.index); G.setAttribute('iRow', rows); G.instanceCount = 0; const mesh = new THREE.Mesh(G, mat); mesh.frustumCulled = false; mesh.visible = false; const mirror = !!mat.defines?.MIRROR; if (mirror) mesh.renderOrder = -10; else if (!mat.depthTest) mesh.renderOrder = 20; parent.add(mesh); const S = { kind, mesh, rows, n: 0, mirror }; this.sets.push(S); return S; };
    if (who !== 'ape') { this.beasts[who] = { geo, near: set('near', this.scene, hushMat), far: set('far', this.scene, hushMat), own: set('own', this.scene, hushOwn), thru: set('far', this.scene, hushThrough), ...(this.group ? { nearM: set('near', this.group, hushMirror), farM: set('far', this.group, hushMirror) } : {}) }; return; }
    this.near = set('near', this.scene, apeMat); this.far = set('far', this.scene, apeMat); this.own = set('own', this.scene, apeOwn); this.thru = set('far', this.scene, apeThrough); if (this.group) { this.nearM = set('near', this.group, apeMirror); this.farM = set('far', this.group, apeMirror); }
  }
  /** Where a gorilla is to be drawn. A player's own head and body exist only in the glass. seen: through walls as well. */
  show(row, far, self, K = this, seen = false) { if (!K?.near) return; const put = (S) => { S.rows.setX(S.n++, row); }; if (self) put(K.own); else { put(far ? K.far : K.near); if (seen) put(K.thru); } if (this.glass && K.nearM) put(far && !self ? K.farM : K.nearM); }
  /** Somebody who has not moved since: a row exactly as it was. */
  again(was) { if (this.n >= ROWS) return -1; const row = this.n++; this.data.set(was, row * WIDE * 4); return row; }
  bone(row, i, M) { const e = M.elements, o = (row * WIDE + i * 3) * 4, D = this.data; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) D[o + r * 4 + c] = e[c * 4 + r]; }
  /** One gorilla. trunk, head: matrices from the rest pose to the world. hands: [left, right] {p, q}. fingers: [left, right], see fist. off: what is missing (see apeMat). pull: { hips, thin, waist, arms: [left, right] } while something other than the head is being torn. Returns its row, or -1 when the page is full. */
  pose({ trunk, head, hands, open = 0, shut = 0, tint, flame, glow, gore = 0, off = 0, pinch = 0, split = 0, pull = null, fingers = LIMP, flay = 0, loose = null }) {
    if (this.n >= ROWS) return -1; const row = this.n++; this.data.fill(0, (row * WIDE + 33) * 4, (row * WIDE + 36) * 4); if (loose) this.data.set([loose.at.x, loose.at.y, loose.at.z, loose.r, loose.pull.x, loose.pull.y, loose.pull.z, 1 + loose.torn, loose.all || 0, 0, 0, 0], (row * WIDE + 33) * 4); this.bone(row, 0, trunk); this.bone(row, 1, head); if (pull) { this.bone(row, 10, pull.hips || trunk); this.data.set([pull.thin || 0, pull.waist || 0, pull.arms?.[1] || 0, pull.arms?.[0] || 0], (row * WIDE + 44) * 4); }
    this.bone(row, 2, m.makeRotationX((REST.gape + 0.045) * (1 - Math.min(1, open * 3)) + Math.min(1, open * 3) * (REST.gape - 0.46 * open)).setPosition(jaw).multiply(n.makeTranslation(-jaw.x, -jaw.y, -jaw.z)).premultiply(head)); this.bone(row, 3, m.makeRotationX(-0.3 - 0.88 * shut).setPosition(eye).multiply(n.makeTranslation(-eye.x, -eye.y, -eye.z)).premultiply(head));
    if (hands) { this.arms(row, APE, hands, trunk); for (const k of [0, 1]) this.fist(row, k, APE.sides[k].last, fingers[1 - k]); } else { for (let i = 4; i < NB; i++) this.bone(row, i, trunk); for (let i = 0; i < 12; i++) this.bone(row, HAND.first + i, trunk); }
    return this.info(row, tint, gore, flame, glow, off, pinch, split, pull ? 1 : 0, flay);
  }
  /** Bend the fingers of one hand (side 0 right, 1 left): how far each is closed, 0..1, [thumb, index, the broad one]. */
  fist(row, side, hand, closed) { DIGITS[side].forEach((d, i) => { const c = closed[i], at = HAND.first + side * 6 + i * 2; about(m2.makeRotationAxis(d.axis, d.bend[0] * c), d.root).premultiply(hand); this.bone(row, at, m2); this.bone(row, at + 1, about(m.makeRotationAxis(d.axis, d.bend[1] * c), d.mid).premultiply(m2)); }); }
  info(row, tint, gore, flame, glow, off = 0, pinch = 0, split = 0, torn = 0, flay = 0) { this.data.set([tint[0], tint[1], tint[2], gore, flame[0] * glow, flame[1] * glow, flame[2] * glow, off, pinch, split, torn, flay], (row * WIDE + INFO) * 4); return row; }
  arms(row, rig, hands, trunk) { inv.copy(trunk).invert(); trunk.decompose(t, qi, size); qi.normalize().invert(); for (const A of rig.sides) this.arm(row, A.s > 0 ? 4 : 7, A, hands[A.s > 0 ? 1 : 0], trunk, rig); }
  /** The monster, in one of its bodies. open 0..1: how far its mouth is; breath -1..1: how full its chest; curl [left, right] in radians: how far its fingers close; time in seconds, for what never keeps still; look [x, y] in radians: where a lone eye turns. */
  stalk({ trunk, head, hands, open = 0, breath = 0, curl = [0, 0], flame, glow, gore = 0, skin = HUSHES.hush, body = 'hush', time = 0, look = [0, 0] }) {
    if (this.n >= ROWS) return -1; const row = this.n++; this.bone(row, 0, trunk); this.bone(row, 1, head); const G = RIGS[body], R = G.R; this.bone(row, 2, about(G.petals ? m.makeRotationY(look[0]).multiply(m2.makeRotationX(look[1])) : m.makeRotationX(R.gape - open * (R.gape + R.wide)), G.maw).premultiply(head)); this.bone(row, 3, head); this.arms(row, G, hands, trunk);
    const w = 1 + 0.04 * breath; this.bone(row, 10, about(m.makeScale(w, w, 1 + 0.02 * breath), G.ribs).premultiply(trunk)); for (const A of G.sides) { const i = A.s > 0 ? 1 : 0; b.set(A.H.x, A.H.y + 0.004, A.H.z + R.knuckle); this.bone(row, i ? 11 : 12, about(m.makeRotationX(-curl[i]), b).premultiply(A.last)); }
    if (G.plain) this.limbs(row, G, hands, trunk, head, open, time);
    const s = G.sides[0]; this.data.set([s.S.x, s.S.y, s.S.z, G.arm / 2, s.u.x, s.u.y, s.u.z, 0], (row * WIDE + 39) * 4); this.data.set([...skin.mark, skin.wet, ...skin.bone, skin.vein], (row * WIDE + 43) * 4); return this.info(row, skin.hide, gore, flame, glow, G.plain);
  }
  /** What only the other bodies have. Hind legs push off against the arms; chains hang straight down, whatever the wrist does; petals open with the mouth, never quite together. */
  limbs(row, G, hands, trunk, head, open, time) {
    const P = G.R.petals, over = Math.max(0, open - 1) * 2; for (let i = 0; i < 2; i++) {
      const k = i ? -1 : 1; b.copy(hands[k > 0 ? 1 : 0].p).applyMatrix4(inv); const go = Math.max(-0.34, Math.min(0.34, (b.z - G.R.H[2]) * 0.55)); this.bone(row, 22 + i, G.leg ? about(m.makeRotationX(go), G.leg[i]).premultiply(trunk) : trunk);
      this.bone(row, 26 + i, G.feel ? about(m.makeRotationX(0.16 * Math.sin(time * 1.3 + i * 2)).multiply(m2.makeRotationZ(k * 0.2 * Math.sin(time * 0.9 + i))), G.feel[i]).premultiply(trunk) : trunk);
      if (G.chain) { const c = G.chain[i]; m2.fromArray(this.boneOf(row, k > 0 ? 5 : 8)); a.copy(c).applyMatrix4(m2); m.makeRotationZ(0.12 * Math.sin(time * 3.1 + i * 2.4)).multiply(m2.makeRotationX(0.12 * Math.sin(time * 2.6 + i))).scale(size).setPosition(a).multiply(n.makeTranslation(-c.x, -c.y, -c.z)); this.bone(row, 24 + i, m); } else this.bone(row, 24 + i, trunk);
    }
    if (P) G.petals.forEach((p, i) => { const late = Math.max(0, Math.min(1, open * 1.25 - 0.125 + 0.1 * Math.sin(i * 2.4))), s = late * late * (3 - 2 * late), way = P.fold - s * (P.fold + P.spread) + 0.05 * Math.sin(time * 2.2 + i * 1.9) + 0.025 * Math.sin(time * 13 + i * 4) * s - over * (0.62 + 0.1 * Math.sin(time * 61 + i * 2.1) + 0.12 * Math.sin(time * 37 + i * 5)); /* screaming, they are thrown right back, and shake */ this.bone(row, 16 + i, about(m.makeRotationAxis(p.axis, way), p.at).premultiply(head)); });
  }
  boneOf(row, i) { const D = this.data, o = (row * WIDE + i * 3) * 4, e = new Array(16).fill(0); for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) e[c * 4 + r] = D[o + r * 4 + c]; e[15] = 1; return e;
  }
  /** Worked out in the trunk's own space, so it holds however the body lies. Twist is shared out along the arm: no joint takes all of it. */
  arm(row, at, A, hand, trunk, rig) {
    hl.copy(hand.p).applyMatrix4(inv); const { e, d } = elbow(A.S.toArray(), hl.toArray(), A.s, rig.arm, rig.to), E = v3(e), u = E.clone().sub(A.S), lu = u.length() || 1e-4, f = hl.clone().sub(E), lf = f.length() || 1e-4, half = rig.arm / 2; u.multiplyScalar(1 / lu); f.multiplyScalar(1 / lf);
    const px = new THREE.Vector3().crossVectors(b.copy(hl).sub(A.S), v3(d)).normalize(); q.setFromUnitVectors(A.u, u); const twist = turn(a.copy(A.px).applyQuaternion(q), px, u); q.premultiply(q2.setFromAxisAngle(u, twist * 0.5)); this.bone(row, at, limb(m, q, A.S, A.S, A.u, lu / half).premultiply(trunk));
    const Q = qi.clone().multiply(hand.q), roll = wrap(turn(px, flat(b.copy(X).applyQuaternion(Q), f), f) - A.hand); q.setFromRotationMatrix(frame(px, f).multiply(A.foreInv)).premultiply(q2.setFromAxisAngle(f, roll * 0.5)); this.bone(row, at + 1, limb(m, q, A.E, E, A.d, lf / half).premultiply(trunk));
    this.bone(row, at + 2, m.makeRotationFromQuaternion(Q).setPosition(hl).multiply(n.makeTranslation(-A.H.x, -A.H.y, -A.H.z)).premultiply(trunk)); (A.last ??= new THREE.Matrix4()).copy(m);
  }
  /** For a moment, draw every kind shrunk to nothing, so the headset has all of them ready before the first one steps out of the dark. */
  end() { if (this.warm > 0 && this.n < ROWS) { this.warm--; const r = this.n++; this.data.fill(0, r * WIDE * 4, (r + 1) * WIDE * 4); for (const S of this.sets) if (!S.n) S.rows.setX(S.n++, r); }
    for (const S of this.sets) { S.mesh.visible = S.n > 0; S.mesh.geometry.instanceCount = S.n; if (S.n) S.rows.needsUpdate = true; S.n = 0; } if (this.n) this.tex.needsUpdate = true; this.n = 0; }
}
