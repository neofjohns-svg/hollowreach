// Long wet things: a tongue that takes hold of somebody, and the strands that will not let go of a skin that is being torn off. Smooth tubes along a line, worked out afresh every frame.
import * as THREE from 'three'; import { fleshMat } from './world.js'; import { RULES } from '../shared/rules.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), A = V(), B = V(), N = V(), S = V(), T0 = V(), UP = V(0, 1, 0), ease = (t) => t * t * (3 - 2 * t), clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
/** Any number of tubes in one mesh. rings: for all of them together; sides: how round. */
export class Tubes {
  constructor(scene, rings, sides) {
    this.R = rings; this.S = sides; const n = rings * (sides + 1), g = new THREE.BufferGeometry(); for (const [k, d] of [['position', 3], ['normal', 3], ['color', 3], ['rub', 3]]) { const a = new THREE.BufferAttribute(new Float32Array(n * d), d); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); } g.setIndex(new THREE.BufferAttribute(new Uint16Array(rings * sides * 6), 1)); g.index.setUsage(THREE.DynamicDrawUsage); this.g = g; this.mesh = new THREE.Mesh(g, fleshMat); this.mesh.frustumCulled = false; this.mesh.visible = false; scene.add(this.mesh); this.n = this.i = 0;
  }
  /** pts: the line; rad(u, k): how thick there, u 0..1; col(u): [r, g, b]; rough: how bumpy; flat: how much wider than high. */
  add(pts, rad, col, rough = 1, flat = 1) {
    const m = pts.length, W = this.S + 1; if (m < 2 || this.n + m > this.R) return; const P = this.g.attributes.position.array, O = this.g.attributes.normal.array, C = this.g.attributes.color.array, Q = this.g.attributes.rub.array, I = this.g.index.array; let along = 0; N.set(0, 0, 0);
    for (let k = 0; k < m; k++) {
      A.copy(pts[Math.min(m - 1, k + 1)]).sub(pts[Math.max(0, k - 1)]); if (A.lengthSq() < 1e-12) A.copy(UP); A.normalize(); if (!k) { N.copy(Math.abs(A.y) > 0.9 ? V(1, 0, 0) : UP); } N.addScaledVector(A, -N.dot(A)); if (N.lengthSq() < 1e-8) N.set(A.y, -A.x, 0.01); N.normalize(); S.crossVectors(A, N); if (k) along += pts[k].distanceTo(pts[k - 1]); const u = k / (m - 1), r = rad(u, k), c = col(u); // the same way up from one ring to the next
      for (let j = 0; j < W; j++) { const a = (j / this.S) * 6.28319, x = Math.cos(a), y = Math.sin(a), o = (this.n + k) * W + j, q = o * 3; P[q] = pts[k].x + (N.x * x + S.x * y * flat) * r; P[q + 1] = pts[k].y + (N.y * x + S.y * y * flat) * r; P[q + 2] = pts[k].z + (N.z * x + S.z * y * flat) * r; O[q] = N.x * x + S.x * y; O[q + 1] = N.y * x + S.y * y; O[q + 2] = N.z * x + S.z * y; C[q] = c[0]; C[q + 1] = c[1]; C[q + 2] = c[2]; Q[q] = along; Q[q + 1] = j / this.S; Q[q + 2] = rough; }
      if (k) for (let j = 0; j < this.S; j++) { const a = (this.n + k - 1) * W + j, b = a + W; I[this.i++] = a; I[this.i++] = b; I[this.i++] = a + 1; I[this.i++] = a + 1; I[this.i++] = b; I[this.i++] = b + 1; }
    } this.n += m;
  }
  end() { this.mesh.visible = this.i > 0; if (this.i) { for (const k in this.g.attributes) this.g.attributes[k].needsUpdate = true; this.g.index.needsUpdate = true; this.g.setDrawRange(0, this.i); } this.n = this.i = 0; }
}

const PINK = [0.52, 0.13, 0.15], ROOT = [0.3, 0.035, 0.05], mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), TURNS = 5.2, LOW = -0.66, HIGH = 0.13;
/** The line a tongue takes: out of a mouth, through the air with a whip's wave in it, and round and round somebody from the hips to over their head. out: how much of the way to them it has covered; wrap: how much of the coil is on; t: seconds. */
export function lickPath(mouth, way, head, out, wrap, t) {
  const pts = [], d = B.copy(head).sub(mouth), far = Math.hypot(d.x, d.z) || 1, a0 = Math.atan2(mouth.x - head.x, mouth.z - head.z), r0 = 0.215, start = V(head.x + Math.sin(a0) * r0, head.y + LOW, head.z + Math.cos(a0) * r0), side = V(d.z / far, 0, -d.x / far), L = mouth.distanceTo(start), n = 30; for (let k = 0; k <= n; k++) { const u = (k / n) * out, sag = Math.sin(Math.PI * u) * (0.05 + 0.05 * L) * (out < 1 ? 0.2 : 1), wave = Math.sin(u * 9 - t * 9) * 0.035 * L * Math.sin(Math.PI * u) * (out < 1 ? 1.6 : 0.8), p = V().copy(mouth).lerp(start, u); p.addScaledVector(way, Math.sin(Math.PI * Math.min(1, u * 1.6)) * 0.12 * (1 - u)); p.y -= sag; p.addScaledVector(side, wave); p.y += Math.cos(u * 7 - t * 7) * 0.012 * L * Math.sin(Math.PI * u); pts.push(p); }
  if (wrap > 0) { const m = Math.max(3, Math.round(104 * wrap)); for (let k = 1; k <= m; k++) { const u = (k / m) * wrap, a = a0 + u * TURNS * 6.28319, y = LOW + (HIGH - LOW) * u, over = clamp((u - 0.86) / 0.14), squeeze = 1 + 0.045 * Math.sin(t * 5.5 - u * 16), r = (r0 - 0.035 * clamp(u * 3) + 0.03 * Math.sin(Math.PI * u) - 0.13 * over * over) * squeeze; pts.push(V(head.x + Math.sin(a) * r, head.y + y, head.z + Math.cos(a) * r)); } } return pts;
}
/** All the tongues that are out. */
export class Tongues {
  constructor(app) { this.app = app; this.T = new Tubes(app.scene, 300, 10); this.l = []; }
  clear() { this.l.length = 0; }
  /** Something about a tongue. m: { st: out, hit, miss, end, by, slot, to, at }. */
  event(m) {
    const A = this.app, S = A.sound, me = m.slot === A.room?.you, mine = m.by === A.room?.you, at = A.posOf(m.by), t = performance.now() / 1000, n = A.who(m.slot)?.name || 'Somebody', T = (...a) => A.ui.toast(...a); if (m.st === 'out') { this.l = this.l.filter((x) => x.by !== m.by); this.l.push({ by: m.by, slot: null, to: m.to, fly: Math.max(0.05, m.l / RULES.tongue.fast), t0: t, hit: 0, end: 0, until: t + 2 }); S.play('lash', at, { vol: 1.2, ref: 7, hrtf: true }); if (mine) { A.abilityReady = m.ready; A.buzz(0, 0.5, 60); A.buzz(1, 0.5, 60); } return; } const old = this.l.find((x) => x.by === m.by && !x.end); if (m.st === 'miss') { if (old) old.end = t; if (mine) { A.abilityReady = m.ready; T('Missed. It goes straight to where you look', 1.8, '#ff9a86'); } if (old?.to) S.play('squelch', old.to, { vol: 0.5, ref: 3, rate: 0.8 }); return; } if (m.st === 'end') { const q = this.l.find((x) => x.by === m.by && !x.end); if (q) q.end = t; if (at) S.play('slurp', at, { vol: 0.7, ref: 4, rate: 1.3 }); return; }
    this.l = this.l.filter((x) => x.by !== m.by); this.l.push({ by: m.by, slot: m.slot, from: m.from, at: m.at, fly: 0.01, t0: t - 0.13, hit: t, end: 0, until: t + RULES.tongue.hold }); if (mine) A.abilityReady = m.ready;
    S.play('slurp', A.posOf(m.slot), { vol: 1, ref: 5, rate: 0.75, hrtf: true }); if (me) { A.closeMenu(); A.ui.toasts.length = 0; A.ui.toastT = Math.min(A.ui.toastT, 0.02); T('Its tongue has you!', 2.5, '#ff6a55'); A.buzz(0, 1, 400); A.buzz(1, 1, 400); const M = at, L = A.loco; if (M && L.ready) { L.turn(Math.atan2(-(M.x - L.head.x), -(M.z - L.head.z)) - L.yaw - A.raw.head.yaw, A.input); A.turnFade = 0.12; } } else if (mine) { T(`You have ${n}. Grab them!`, 2.5, '#ff6a55'); A.buzz(0, 0.6, 120); A.buzz(1, 0.6, 120); } else T(`A tongue has ${n}`, 2.5, '#ff9a86');
  }
  /** Is this one wrapped up just now, 0..1? */
  wrapped(slot) { const q = this.l.find((x) => x.slot === slot && !x.end); return q ? clamp((performance.now() / 1000 - q.t0 - 0.14) / 0.9) : 0; }
  /** Every frame. mouthOf(slot): { p, way } where its tongue comes out. */
  draw(dt, mouthOf, headOf) {
    const now = performance.now() / 1000, A = this.app; for (const q of [...this.l]) { const M = mouthOf(q.by), t = now - q.t0, back = q.end ? clamp((now - q.end) / 0.34) : 0; if (!M || back >= 1 || (!q.end && now > q.until + 1.5)) { this.l.splice(this.l.indexOf(q), 1); continue; } const H = q.slot !== null ? headOf(q.slot) : null; if (H) q.last = V(H.x, H.y, H.z); const to = q.last || (q.to && V(q.to.x, q.to.y + (q.slot === null ? 0.66 : 0), q.to.z)); if (!to) continue;
      const out = Math.min(1, t / (q.fly || 0.15)) * (1 - back), wrap = q.slot === null ? 0 : ease(clamp((t - 0.13) / 0.85)) * (1 - clamp(back * 2.2)), pts = lickPath(M.p, M.way, to, Math.max(0.02, out), wrap, t), line = pts.length, big = M.big || 1; this.T.add(pts, (u, k) => { const s = k / 30, tip = clamp((line - 1 - k) / 7); return (s <= 1 ? 0.062 - 0.016 * s : 0.046) * (0.35 + 0.65 * Math.sqrt(tip)) * (1 + 0.07 * Math.sin(k * 0.9 - t * 13)) * (s < 1 ? 1 + (big - 1) * 0.4 * (1 - s) : 1); }, (u) => mix(ROOT, PINK, clamp(u * 3.2)), 1, 1.35);
      if (H && !q.end) { q.drip = (q.drip || 0) - dt; if (q.drip <= 0) { q.drip = 0.05 + Math.random() * 0.09; const k = pts[Math.floor(Math.random() * pts.length)]; A.props?.drops.jet({ x: k.x, y: k.y - 0.04, z: k.z }, { x: 0, y: -1, z: 0 }, SLIME, 1, 0.3, 0.5, 1.4, 0.9); } q.wet = (q.wet || 0) - dt; if (q.wet <= 0) { q.wet = 0.55 + Math.random() * 0.5; A.sound.play(Math.random() < 0.5 ? 'squelch' : 'slurp', H, { vol: 0.55, ref: 3, rate: 0.6 + Math.random() * 0.4 }); if (q.slot === A.room?.you) { A.buzz(0, 0.5, 90); A.buzz(1, 0.5, 90); } } } } this.T.end();
  }
}
const SLIME = [0.55, 0.62, 0.42];
