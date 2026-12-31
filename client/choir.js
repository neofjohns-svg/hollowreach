// Choir's scream and its encore, as each headset shows them. What there is to see and where is decided on the server (server/choir.js); images are sent to nobody but the Choir that is screaming.
import * as THREE from 'three'; import { WIDE } from './ape.js'; import { apeMat, U } from './world.js'; import { without } from './avatars.js'; import { Tubes } from './flesh.js'; import { RULES } from '../shared/rules.js'; import { settings } from './settings.js';
const V = (o) => new THREE.Vector3(o.x, o.y, o.z), S = RULES.scream, N = RULES.encore, LIFE = S.stay + S.fade, ROOM = 44, INFO = 45, UP = new THREE.Vector3(0, 1, 0), clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = (t) => t * t * (3 - 2 * t), R1 = (a, b) => a + Math.random() * (b - a), HM = new THREE.Matrix4(), TM = new THREE.Matrix4(), ONE = new THREE.Vector3(1, 1, 1), Q = new THREE.Quaternion();

/** Red shapes hanging in the air, seen through anything. Each is a gorilla posed once, in a page of bones of its own; the plain body will do, so that a whole trail costs less than one player close up. */
class Echoes {
  constructor(scene) { this.scene = scene; this.data = new Float32Array(WIDE * ROOM * 4); this.tex = new THREE.DataTexture(this.data, WIDE, ROOM, THREE.RGBAFormat, THREE.FloatType); this.free = Array.from({ length: ROOM }, (_, i) => i); this.mesh = null; this.n = 0; }
  /** The body arrives as a file, after everything else. */
  ready(apes) {
    if (this.mesh || !apes.geo?.far) return !!this.mesh; const G = new THREE.InstancedBufferGeometry(), g = apes.geo.far; for (const k of ['position', 'nrm', 'col', 'bi', 'bw']) G.setAttribute(k, g[k]); G.setIndex(g.index); this.rows = new THREE.InstancedBufferAttribute(new Float32Array(ROOM), 1); this.rows.setUsage(THREE.DynamicDrawUsage); G.setAttribute('iRow', this.rows); G.instanceCount = 0;
    const mat = new THREE.ShaderMaterial({ uniforms: { ...U, uBones: { value: this.tex } }, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: apeMat.vertexShader, fragmentShader: `uniform vec3 uEye; uniform float uTime; varying vec3 vL,vW,vN,vP,vQ,vC; varying vec4 vS; flat varying vec4 vT,vF; flat varying float vY;
  void main(){ float r=1.-abs(dot(normalize(vN),normalize(uEye-vW))),pick=vT.y,k=vT.z; r*=r; // vT: how much of it is left, is it the one the hand points at, how fast they were going
    float burn=.82+.18*sin(vW.y*46.-uTime*9.+sin(vW.x*13.)*2.); vec3 c=mix(vec3(1.,.035,.012)*(.09+.2*k+(.5+.85*k)*r)*burn,vec3(1.)*(.62+.75*r),pick); /* the one that is pointed at is white, all of it */ gl_FragColor=vec4(c*vT.x,1.);
  #include <colorspace_fragment>
  }` }); this.mesh = new THREE.Mesh(G, mat); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 21; this.scene.add(this.mesh); return true;
  }
  /** Take a pose down. q: { head, hands, yaw, gone }. Gives its row, or -1. */
  take(apes, q) {
    if (!this.ready(apes) || !this.free.length) return -1; HM.compose(q.head.p, q.head.q, ONE); TM.compose(q.head.p, Q.setFromAxisAngle(UP, q.yaw), ONE); const was = apes.n, row = apes.pose({ trunk: TM, head: HM, hands: q.hands, tint: [0, 0, 0], flame: [0, 0, 0], glow: 0, off: without(q.gone) }); if (row < 0) return -1;
    const at = this.free.pop(); this.data.set(apes.data.subarray(row * WIDE * 4, (row + 1) * WIDE * 4), at * WIDE * 4); apes.n = was; return at;
  }
  give(at) { if (at >= 0) this.free.push(at); }
  show(at, left, pick, k) { const o = (at * WIDE + INFO) * 4; this.data[o] = left; this.data[o + 1] = pick; this.data[o + 2] = k; this.rows.setX(this.n++, at); }
  end() { if (!this.mesh) return; this.mesh.visible = this.n > 0; this.mesh.geometry.instanceCount = this.n; if (this.n) { this.rows.needsUpdate = true; this.tex.needsUpdate = true; } this.n = 0; }
}

export class Choirs {
  constructor(app) { this.app = app; this.loud = {}; this.mine = null; this.l = []; this.pick = null; this.spots = []; this.rose = {}; this.sink = null; this.told = 0; this.wait = false; this.E = new Echoes(app.scene); this.T = new Tubes(app.scene, 420, 6); }
  /** Another map, or out of the room: nothing of it is left. */
  clear() { for (const s in this.loud) this.app.sound.cut('scream' + s, 0.3); this.loud = {}; this.drop(); this.spots.length = 0; this.rose = {}; this.sink = null; this.wait = false; }
  drop() { for (const i of this.l) this.E.give(i.row); this.l.length = 0; this.mine = this.pick = null; if (this.beam) this.beam.visible = this.ring.visible = false; }
  get now() { return this.app.net.now(); }
  /** How far its head is open: 0 not on this account, more than 1 as far as it goes and further. */
  open(slot) { const s = this.loud[slot], t = this.rose[slot]; return (s && this.now < s.until && this.now > s.at) || (t && performance.now() - t < 1100) ? 1.5 : 0; }
  /** Metres it is still under the floor it is coming up through. */
  under(slot) { const t = (performance.now() - (this.rose[slot] || -1e9)) / 620; return t < 1 ? -1.75 * (1 - ease(clamp(t))) : 0; }
  /** How dark it gets for whoever is about to go, 0..1. */
  get dusk() { return this.sink ? clamp((this.now - this.sink.at) / (this.sink.until - this.sink.at)) : 0; }

  event(m, away = false) {
    const A = this.app, X = A.sound, me = m.slot === A.room?.you, T = (...a) => A.ui.toast(...a); if (m.e === 'scream') {
      if (m.st === 'off') { delete this.loud[m.slot]; X.cut('scream' + m.slot, 0.6); if (me) this.mine = null; return; } this.loud[m.slot] = { at: m.at, until: m.until, pos: V(m.pos), look: 0, dull: 0 }; if (away) return;
      if (!X.follow('scream' + m.slot, 'scream', me ? null : m.pos, { from: Math.max(0, (this.now - m.at) / 1000), vol: me ? 0.5 : 1.9, ref: 9, roll: 0.75 })) X.play('mimic', m.pos, { vol: 1.5, ref: 14, rate: 0.6, hrtf: true }); /* not rendered yet */ if (me) { this.drop(); this.mine = { until: m.until, used: false }; A.abilityReady = m.ready; this.wait = true; if ((this.taught = (this.taught || 0) + 1) < 3) { T('Whoever runs leaves a trail', 1.5, '#ff6a55'); T('Point at one. B: come up there', 1.8, '#ff9a86'); } /* later on it would only be in the way of what there is to see */ A.buzz(0, 0.8, 300); A.buzz(1, 0.8, 300); }
      else if (A.role === 'runner' && this.told !== A.room?.huntAt) { this.told = A.room?.huntAt; T('Do not move! It sees whoever runs', 3, '#ff6a55'); } return;
    }
    if (m.st === 'off') { this.spots = this.spots.filter((q) => q.slot !== m.slot); if (me) this.sink = null; return; } if (away) { if (m.st === 'out') this.rose[m.slot] = performance.now(); return; }
    if (m.st === 'warn') { const p = V(m.pos); this.spots.push({ slot: m.slot, p, floor: m.floor, at: m.at, until: m.until, out: 0, sp: 0, L: Array.from({ length: 9 }, (_, i) => ({ a: (i / 9) * 6.283 + R1(-0.2, 0.2), h: R1(1.25, 2.1), r: R1(0.42, 0.66), w: R1(0.035, 0.062), f: R1(0, 6.28) })) }); X.play('rising', { x: p.x, y: m.floor + 0.5, z: p.z }, { vol: 1.7, ref: 6, roll: 0.9, hrtf: true }); if (me) { if (this.mine) this.mine.used = true; this.pick = null; this.sink = { at: m.at, until: m.until }; T('Into it', 1.4, '#ff6a55'); } return; }
    // there it is, and there it was
    const spot = this.spots.find((q) => q.slot === m.slot && !q.out), at = { x: m.pos.x, y: m.floor + 0.6, z: m.pos.z }; if (spot) spot.out = performance.now(); this.rose[m.slot] = performance.now(); X.play('emerge', me ? null : at, { vol: me ? 0.7 : 1.8, ref: 8, roll: 0.9, hrtf: true }); X.play('flesh', at, { vol: 1.1, ref: 6, rate: 1.2 }); X.play('squelch', m.from, { vol: 0.9, ref: 4, rate: 0.6 });
    if (A.bloody && A.props) { A.props.burst(at, A.loco.world, UP, 1.3); A.props.drops.burst(m.from, [0.35, 0.01, 0.01], 50, 2.2, 1.4, 0.9); } if (me) { this.sink = null; A.buzz(0, 1, 260); A.buzz(1, 1, 260); } else { const d = A.self?.head.p.distanceTo(at) ?? 99; if (d < 12) { A.buzz(0, 1 - d / 14, 220); A.buzz(1, 1 - d / 14, 220); } }
  }
  /** Where somebody was a moment ago. Only ever sent to whoever screams. */
  image(m) {
    if (!this.mine) return; const b = m.b, at = (o) => ({ p: new THREE.Vector3(b[o], b[o + 1], b[o + 2]), q: new THREE.Quaternion(b[o + 3], b[o + 4], b[o + 5], b[o + 6]).normalize() }), head = at(0), f = new THREE.Vector3(0, 0, -1).applyQuaternion(head.q), yaw = this.app.peers[m.slot]?.cur ? this.app.peers[m.slot].yaw : Math.atan2(-f.x, -f.z);
    if (this.l.length >= ROOM) this.E.give(this.l.shift().row); this.l.push({ id: m.id, slot: m.slot, at: m.at, k: m.k, head, hands: [at(7), at(14)], yaw, gone: m.gone, row: -1, hot: 0 });
  }
  /** Which one they mean. Nobody points a controller the way a ruler points: the wrist is bent, the arm is not. So it goes by whichever comes nearer, the line of the hand or the line of the arm, and where they look decides between neighbours. As long as there is one in front of them, one is chosen. */
  aim(self, fwd) {
    const A = this.app, a = A.raw.aims[1]; if (!this.mine || this.mine.used || !this.l.length) return null; const H = self.hands[1], o = H.p, eye = self.head.p, d = a ? new THREE.Vector3(0, 0, -1).applyQuaternion(a.q).applyQuaternion(A.rig.quaternion) : fwd, c = Math.cos(self.yaw), s = Math.sin(self.yaw), arm = V(o).sub(new THREE.Vector3(eye.x + c * 0.38, eye.y - 0.38, eye.z - s * 0.38)); const straight = arm.length() > 0.55; arm.normalize(); let best = null, bs = N.aim;
    for (const i of this.l) { if (i !== this.pick && this.now - i.at > LIFE * 1000 - 60) continue; const at = i.head.p.clone().addScaledVector(UP, -0.2), t = at.clone().sub(o), l = t.length(), v = Math.min(t.angleTo(d), straight ? t.angleTo(arm) + 0.06 : 9) + 0.35 * at.sub(eye).angleTo(fwd) + l * 0.002 - (i === this.pick ? 0.035 : 0); if (v < bs) { bs = v; best = i; } } return best;
  }
  /** From the hand to the one that is meant, and a ring round it. */
  point(self, now) {
    const p = this.pick; if (!this.beam) { const m = (g, o) => { const q = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: o, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); q.frustumCulled = false; q.renderOrder = 22; q.visible = false; this.app.scene.add(q); return q; }; this.beam = m(new THREE.CylinderGeometry(0.35, 1, 1, 6, 1, true).translate(0, 0.5, 0), 0.5); this.ring = m(new THREE.RingGeometry(0.9, 1, 40), 0.85); }
    this.beam.visible = this.ring.visible = !!p; if (!p) return; const o = self.hands[1].p, at = p.head.p.clone().addScaledVector(UP, -0.2), d = at.clone().sub(o), l = d.length() || 1; this.beam.position.copy(o); this.beam.quaternion.setFromUnitVectors(UP, d.multiplyScalar(1 / l)); this.beam.scale.set(0.014, l, 0.014); const k = 0.62 + 0.05 * Math.sin(now / 90) + l * 0.012; this.ring.position.copy(at); this.ring.quaternion.copy(self.head.q); this.ring.scale.setScalar(k);
  }
  /** B. */
  encore() { const A = this.app, T = (s, c = '#ff9a86') => A.ui.toast(s, 1.8, c), s = Math.ceil((A.abilityReady - this.now) / 1000); if (!A.hunting) return; if (!this.mine) return T(s > 0 ? `First a scream: ready in ${s}` : 'First a scream: A'); if (this.mine.used) return T('Only once in a scream'); if (!this.pick) return T(this.l.length ? 'Turn towards one of them' : 'Nobody has moved yet'); A.net.send({ t: 'encore', id: this.pick.id }); A.sound.play('squelch', null, { vol: 0.6, rate: 0.6 }); A.buzz(1, 0.7, 80); }
  /** The server could not do that. */
  no(m) { this.app.ui.toast(m.st === 'no' ? 'There is no room for you there' : 'That one has faded', 1.8, '#ff9a86'); this.app.sound.play('deny', null, { vol: 0.4 }); }

  update(dt, self, fwd) {
    const A = this.app, now = this.now, you = A.room?.you, L = A.loco; for (const s in this.loud) {
      const q = this.loud[s], P = +s === you ? self.head.p : A.peers[s]?.cur?.head.p; if (P) q.pos.copy(P); if (now > q.until + 2900) { delete this.loud[s]; continue; } if (+s === you || A.away) continue; const far = q.pos.distanceTo(self.head.p); if ((q.look -= dt) <= 0) { q.look = 0.16; const d = q.pos.clone().sub(self.head.p); q.dull = L.world.sphereCast(self.head.p, 0.03, d) ? 1 : 0; } A.sound.carry('scream' + s, q.pos, q.dull, far);
      if (now < q.until && far < 14 && A.role === 'runner' && (q.shake = (q.shake || 0) - dt) <= 0) { q.shake = 0.22; for (const i of [0, 1]) A.buzz(i, 0.3 * (1 - far / 14), 60); }
    }
    if (this.wait && now > A.abilityReady) { this.wait = false; if (A.role === 'monster' && A.powers[0] === 'scream') { A.ui.toast('You can scream again', 2.2, '#ff6a55'); A.buzz(0, 0.5, 90); } }
    // images: a breath to appear, a second and a half, and then they thin out
    if (this.mine && now > this.mine.until + 400 && !this.l.length) this.mine = null; this.l = this.l.filter((i) => { const age = now - i.at; if (age < LIFE * 1000 || (i === this.pick && !this.mine?.used && age < LIFE * 1000 + 1400)) return true; this.E.give(i.row); return false; }); /* the one they point at does not slip away from under their hand */ const p = this.aim(self, fwd); if (p !== this.pick) { this.pick = p; if (p) { A.buzz(1, 0.45, 26); A.sound.play('click', null, { vol: 0.25, rate: 0.5 }); } }
    for (const i of this.l) { if (i.row < 0) i.row = this.E.take(A.avatars.apes, i); if (i.row < 0) continue; const t = (now - i.at) / 1000, left = clamp(t / 0.07) * (t < S.stay ? 1 : (1 - clamp((t - S.stay) / S.fade)) ** 1.4); i.hot += ((i === this.pick ? 0.88 + 0.12 * Math.sin(now / 70) : 0) - i.hot) * Math.min(1, dt * 26); if (A.avatars.seen(i.head.p, self.head.p, fwd, 1.4, 400)) this.E.show(i.row, i === this.pick ? 1 : left * (this.pick ? 0.5 : 1), i.hot, i.k); } this.E.end(); this.point(self, now);
    // where it is about to come up: something like fingers, or petals, closing over the place; then they are thrown open
    for (const q of [...this.spots]) {
      const t = (now - q.at) / 1000, u = q.out ? (performance.now() - q.out) / 750 : 0; if (u >= 1 || t > 6) { this.spots.splice(this.spots.indexOf(q), 1); continue; } const g = ease(clamp(t / N.warn)), low = q.floor; for (const s of q.L) { const pts = [], H = s.h * g * (1 - u * u), wide = s.r * (1 + 2.6 * u); for (let k = 0; k <= 8; k++) { const v = k / 8, lean = wide * (1 - 0.72 * v * v * (1 - u)) * (1 + 0.5 * v * u), a = s.a + 0.5 * v * g + 0.1 * Math.sin(t * 7 + s.f + v * 4) * v, sh = 0.03 * v * Math.sin(t * 41 + s.f * 3) * g; pts.push(new THREE.Vector3(q.p.x + Math.cos(a) * (lean + sh), low - 0.05 + H * v * (1 - 0.18 * v), q.p.z + Math.sin(a) * (lean + sh))); } this.T.add(pts, (v) => s.w * (1 - 0.86 * v) * (0.5 + 0.5 * g) + 0.004, (v) => [0.2 + 0.28 * v, 0.018 + 0.12 * v * v, 0.02 + 0.09 * v * v], 1, 0.7); }
      if (A.bloody && A.props && !q.out && (q.sp -= dt) <= 0) { q.sp = 0.055; const a = Math.random() * 6.283, r = Math.random() * 0.6; A.props.drops.jet({ x: q.p.x + Math.cos(a) * r, y: low + 0.05, z: q.p.z + Math.sin(a) * r }, { x: 0, y: 1, z: 0 }, [0.4, 0.012, 0.012], 2, 1.2 + 2.4 * g, 0.3, 1.5, 0.8); }
    } this.T.end();
  }
  /** The glow over such a place, for the lights nearby. */
  lamps(c, head) { for (const q of this.spots) { const g = clamp((this.now - q.at) / 1000 / N.warn), p = { x: q.p.x, y: q.floor + 0.7, z: q.p.z }; c.push({ p, d: V(p).distanceTo(head) * 0.4, c: [1, 0.05, 0.02], k: (q.out ? 2.4 * (1 - clamp((performance.now() - q.out) / 750)) : g * (1.1 + 0.5 * Math.sin(this.now / 38))) * settings.bright, r: 6.5 }); } }
}
