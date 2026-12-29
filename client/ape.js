// Gorillas: one smooth skin over ten bones, all of them in two or three draws. The skin is sculpted by scripts/gorilla.js.
import * as THREE from 'three'; import { apeMat, apeMirror, apeOwn, U } from './world.js'; import { REST, NB, ARM, elbow } from '../shared/ape.js';
const WIDE = 36, ROWS = 40, v3 = (a) => new THREE.Vector3(...a), X = new THREE.Vector3(1, 0, 0), wrap = (a) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
const m = new THREE.Matrix4(), n = new THREE.Matrix4(), inv = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), qi = new THREE.Quaternion(), a = new THREE.Vector3(), b = new THREE.Vector3(), t = new THREE.Vector3(), hl = new THREE.Vector3();
/** Angle that turns u into w about the axis. */
const turn = (u, w, axis) => Math.atan2(t.crossVectors(u, w).dot(axis), u.dot(w));
const frame = (x, y) => new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)), flat = (u, axis) => u.clone().addScaledVector(axis, -u.dot(axis)).normalize();
/** The arm at rest, and what never changes about it. */
const SIDE = [1, -1].map((s) => { const f = ([x, y, z]) => v3([x * s, y, z]), S = f(REST.S), E = f(REST.E), H = f(REST.H), u = f(REST.dU), d = f(REST.dF), px = new THREE.Vector3().crossVectors(H.clone().sub(S), f(REST.pole)).normalize(), lateral = flat(X, d); return { s, S, E, H, u, d, px, hand: turn(px, lateral, d), foreInv: frame(px, d).transpose() }; });
const eye = new THREE.Vector3(0, REST.eye[1], REST.eye[2]), jaw = v3(REST.J);
/** Rotation r about `from`, stretched k times along `along`, then moved so that `from` lands on `to`. */
const limb = (out, r, from, to, along, k) => { const e = out.elements, c = k - 1, { x, y, z } = along; out.set(1 + c * x * x, c * x * y, c * x * z, 0, c * x * y, 1 + c * y * y, c * y * z, 0, c * x * z, c * y * z, 1 + c * z * z, 0, 0, 0, 0, 1).premultiply(n.makeRotationFromQuaternion(r)); a.copy(from).applyMatrix4(out); e[12] = to.x - a.x; e[13] = to.y - a.y; e[14] = to.z - a.z; return out; };

export class Apes {
  constructor(scene) { this.scene = scene; this.data = new Float32Array(WIDE * ROWS * 4); this.tex = new THREE.DataTexture(this.data, WIDE, ROWS, THREE.RGBAFormat, THREE.FloatType); this.tex.needsUpdate = true; U.uBones.value = this.tex; this.n = 0; this.sets = []; this.glass = false; this.group = null; this.plate = null; }
  load(buf) {
    const dv = new DataView(buf), hl = dv.getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))); let o = 4 + hl; this.plate = h.plate; this.geo = {};
    for (const [k, [nv, ni]] of Object.entries(h.meshes)) { const s = o, take = (T, c) => { const r = new T(buf, o, c); o += r.byteLength; return r; }, g = (this.geo[k] = { position: new THREE.BufferAttribute(take(Int16Array, nv * 4), 4, true), nrm: new THREE.BufferAttribute(take(Int8Array, nv * 4), 4, true), col: new THREE.BufferAttribute(take(Uint8Array, nv * 4), 4, true), bi: new THREE.BufferAttribute(take(Uint8Array, nv * 4), 4), bw: new THREE.BufferAttribute(take(Uint8Array, nv * 4), 4, true), index: new THREE.BufferAttribute(take(Uint16Array, ni), 1), tris: ni / 3 }); o = s + Math.ceil((o - s) / 8) * 8; void g; }
    const set = (kind, parent, mat) => { const G = new THREE.InstancedBufferGeometry(), g = this.geo[kind], rows = new THREE.InstancedBufferAttribute(new Float32Array(ROWS), 1); for (const k of ['position', 'nrm', 'col', 'bi', 'bw']) G.setAttribute(k, g[k]); G.setIndex(g.index); G.setAttribute('iRow', rows); G.instanceCount = 0; const mesh = new THREE.Mesh(G, mat); mesh.frustumCulled = false; mesh.visible = false; if (mat === apeMirror) mesh.renderOrder = -10; parent.add(mesh); const S = { kind, mesh, rows, n: 0, mirror: mat === apeMirror }; this.sets.push(S); return S; };
    this.near = set('near', this.scene, apeMat); this.far = set('far', this.scene, apeMat); this.own = set('own', this.scene, apeOwn); if (this.group) { this.nearM = set('near', this.group, apeMirror); this.farM = set('far', this.group, apeMirror); }
  }
  /** Where a gorilla is to be drawn. A player's own head and body exist only in the glass. */
  show(row, far, self) { if (!this.geo) return; const put = (S) => { S.rows.setX(S.n++, row); }; if (self) put(this.own); else put(far ? this.far : this.near); if (this.glass && this.nearM) put(far && !self ? this.farM : this.nearM); }
  bone(row, i, M) { const e = M.elements, o = (row * WIDE + i * 3) * 4, D = this.data; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) D[o + r * 4 + c] = e[c * 4 + r]; }
  /** One gorilla. trunk, head: matrices from the rest pose to the world. hands: [left, right] {p, q}. part 0 whole, 1 head, 2 all but the head. Returns its row, or -1 when the page is full. */
  pose({ trunk, head, hands, open = 0, shut = 0, tint, flame, glow, gore = 0, part = 0, pinch = 0, split = 0 }) {
    if (this.n >= ROWS) return -1; const row = this.n++, D = this.data, o = (row * WIDE + NB * 3) * 4; this.bone(row, 0, trunk); this.bone(row, 1, head);
    this.bone(row, 2, m.makeRotationX((REST.gape + 0.045) * (1 - Math.min(1, open * 3)) + Math.min(1, open * 3) * (REST.gape - 0.46 * open)).setPosition(jaw).multiply(n.makeTranslation(-jaw.x, -jaw.y, -jaw.z)).premultiply(head)); this.bone(row, 3, m.makeRotationX(-0.3 - 0.88 * shut).setPosition(eye).multiply(n.makeTranslation(-eye.x, -eye.y, -eye.z)).premultiply(head));
    if (hands) { inv.copy(trunk).invert(); qi.setFromRotationMatrix(trunk).invert(); for (const A of SIDE) this.arm(row, A.s > 0 ? 4 : 7, A, hands[A.s > 0 ? 1 : 0], trunk); } else for (let i = 4; i < NB; i++) this.bone(row, i, trunk);
    D.set([tint[0], tint[1], tint[2], gore, flame[0] * glow, flame[1] * glow, flame[2] * glow, part, pinch, split, 0, 0], o); return row;
  }
  /** Worked out in the trunk's own space, so it holds however the body lies. Twist is shared out along the arm: no joint takes all of it. */
  arm(row, at, A, hand, trunk) {
    hl.copy(hand.p).applyMatrix4(inv); const { e, d } = elbow(A.S.toArray(), hl.toArray(), A.s), E = v3(e), u = E.clone().sub(A.S), lu = u.length() || 1e-4, f = hl.clone().sub(E), lf = f.length() || 1e-4, half = ARM / 2; u.multiplyScalar(1 / lu); f.multiplyScalar(1 / lf);
    const px = new THREE.Vector3().crossVectors(b.copy(hl).sub(A.S), v3(d)).normalize(); q.setFromUnitVectors(A.u, u); const twist = turn(a.copy(A.px).applyQuaternion(q), px, u); q.premultiply(q2.setFromAxisAngle(u, twist * 0.5)); this.bone(row, at, limb(m, q, A.S, A.S, A.u, lu / half).premultiply(trunk));
    const Q = qi.clone().multiply(hand.q), roll = wrap(turn(px, flat(b.copy(X).applyQuaternion(Q), f), f) - A.hand); q.setFromRotationMatrix(frame(px, f).multiply(A.foreInv)).premultiply(q2.setFromAxisAngle(f, roll * 0.5)); this.bone(row, at + 1, limb(m, q, A.E, E, A.d, lf / half).premultiply(trunk));
    this.bone(row, at + 2, m.makeRotationFromQuaternion(Q).setPosition(hl).multiply(n.makeTranslation(-A.H.x, -A.H.y, -A.H.z)).premultiply(trunk));
  }
  end() { for (const S of this.sets) { S.mesh.visible = S.n > 0; S.mesh.geometry.instanceCount = S.n; if (S.n) S.rows.needsUpdate = true; S.n = 0; } if (this.n) this.tex.needsUpdate = true; this.n = 0; }
}
