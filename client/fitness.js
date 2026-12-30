// The weights room as the player sees and feels it: belts that carry you, iron you can pick up and throw, a bar to hang from, and the screens. What is so for everyone is worked out in shared/fitness.js.
import * as THREE from 'three'; import { Fitness, SPEEDS, KINDS, GRASP, BAR_REACH, READY, roll, onLine, ends, reachOf, fresh, apply, strikes, FLOOR } from '../shared/fitness.js'; import { clamp, dist } from '../shared/math.js'; import { MASK_RUNNER } from '../shared/collision.js';
const V = (p) => new THREE.Vector3(p.x, p.y, p.z), QT = (q) => new THREE.Quaternion(q.x, q.y, q.z, q.w), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), FONT = '"Trebuchet MS","Segoe UI",system-ui,sans-serif', SLATS = 13, NOBODY = -1;
/** Where the buttons are on a console, as shares of its width and height from the top left: less, stop, more. */
export const KEYS = [{ d: -1, x: 0.17, label: '–' }, { d: 0, x: 0.5, label: 'STOP' }, { d: 1, x: 0.83, label: '+' }], KEY = { y: 0.78, w: 0.29, h: 0.36 };
/** Where a thing is held: in the palm, across the fingers. */
const PALM = { dumbbell: new THREE.Vector3(0, -0.028, -0.03), kettlebell: new THREE.Vector3(0, -0.17, -0.03), barbell: new THREE.Vector3(0, -0.028, -0.03) };

class Screen {
  constructor(scene, w, h, px, py) { const c = (this.c = document.createElement('canvas')); c.width = px; c.height = py; this.t = new THREE.CanvasTexture(c); this.t.colorSpace = THREE.SRGBColorSpace; this.t.generateMipmaps = false; this.t.minFilter = THREE.LinearFilter; this.m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: this.t, fog: false, toneMapped: false, color: 0xd8d8d8 })); this.scene = scene; this.sig = null; scene.add(this.m); }
  draw(sig, fn) { if (sig === this.sig) return false; this.sig = sig; fn(this.c.getContext('2d'), this.c.width, this.c.height); this.t.needsUpdate = true; return true; }
  drop() { this.scene.remove(this.m); this.m.geometry.dispose(); this.m.material.dispose(); this.t.dispose(); }
}

export class Weights {
  constructor(app, scene) { this.app = app; this.scene = scene; this.F = null; this.s = null; this.core = null; this.screens = []; this.belts = []; this.items = []; this.hang = [false, false]; this.near = [null, null]; this.want = [0, 0]; this.was = [false, false]; this.keep = null; this.hinted = false; this.scores = 0; }
  get you() { return this.app.room ? this.app.room.you : 0; }
  attach(map) {
    for (const s of this.screens) s.drop(); this.screens = []; this.F = map.fit || null; this.release(); if (!this.F) return; const F = this.F; this.s = this.keep || fresh(F); this.belts = F.belts.map(() => ({ v: 0, at: 0, key: -1, lit: 0, m: 0, shown: 0 })); this.items = F.items.map((f, i) => this.settle({ kind: f.kind, f, vel: new THREE.Vector3(), fly: false }, this.s.items[i])); if (!this.app.room) this.alone();
    const basis = new THREE.Matrix4(); for (const b of F.belts) { const P = b.panel, s = new Screen(this.scene, P.w, P.h, 448, 254); s.m.position.set(P.x, P.y, P.z); s.m.quaternion.setFromRotationMatrix(basis.makeBasis(V(P.right), V(P.up), V(P.n))); this.screens.push(s); } const B = F.board, s = new Screen(this.scene, B.w, B.h, 800, 320); s.m.position.set(B.x, B.y, B.z); s.m.rotation.y = B.yaw; this.screens.push(s);
    this.flows = this.app.world(map.id).prims.filter((p) => p.belt !== undefined).map((p) => { p.flow = { x: 0, z: 0 }; return [p, p.belt]; });
  }
  /** Nobody else about: we keep count ourselves. */
  alone() { this.core = new Fitness(this.F, (m) => this.hear(m)); this.s = fresh(this.F); this.items.forEach((x, i) => this.settle(x, this.s.items[i])); }
  settle(x, it) { x.p = V(it.p); x.q = QT(it.q); x.vel.set(0, 0, 0); x.fly = false; x.to = null; return x; }
  ask(d) { if (this.core) this.core.ask(this.you, d, performance.now()); else this.app.net.send({ t: 'fit', ...d }); }
  /** News, from the server or from our own count. */
  on(m) { this.core = null; if (m.e === 'all') this.keep = { belts: m.belts, items: m.items, board: m.board }; else if (this.keep && !this.F) apply(this.keep, m); if (this.F) { this.hear(m); this.keep = this.s; } }
  hear(m) {
    const S = this.app.sound, x = this.items[m.i], slow = m.e === 'belt' ? this.belts[m.i].level || 0 : 0; if (m.e === 'no') { if (m.to === this.you) { Object.assign(this.s.items[m.i], { by: m.by, hand: m.hand, p: m.p, q: m.q }); if (m.by < 0) this.settle(x, m); } return; }
    if (m.e === 'drop' && m.by === this.you && this.s.items[m.i].by < 0 && !this.core) return; // we know: it left our own hand
    if (this.core) this.s = this.core.s; else apply(this.s, m);
    if (m.e === 'all' || m.e === 'score') this.scores++; if (m.e === 'all') { this.items.forEach((q, i) => this.settle(q, this.s.items[i])); this.belts.forEach((b, i) => { b.level = this.s.belts[i].level; b.v = SPEEDS[b.level] || 0; b.wait = 0; b.m = this.s.belts[i].m; }); }
    else if (m.e === 'belt') { const b = this.belts[m.i]; if (m.level > slow) b.wait = READY; b.level = m.level; if (m.by !== NOBODY) S.play('click', this.F.belts[m.i].panel, { vol: 0.8, rate: m.level ? 1 : 0.7 }); } else if (m.e === 'run') this.belts[m.i].m = m.m;
    else if (m.e === 'take') { x.fly = false; S.play('metal', x.p, { vol: 0.25, rate: 1.3 }); } else if (m.e === 'drop') { x.p.copy(m.p); x.q.copy(m.q); x.vel.copy(m.vel); x.fly = true; x.age = x.calm = 0; x.to = x.mine = null; }
    else if (m.e === 'rest') { if (x.fly) { x.fly = false; x.to = { p: V(m.p), q: QT(m.q) }; } else this.settle(x, m); } else if (m.e === 'home') { this.settle(x, m); S.play('metal', x.p, { vol: 0.3, ref: 1 }); }
    else if (m.e === 'floor') { if (m.by !== this.you && x.fly) x.vel.multiplyScalar(-0.3); this.app.floor(m, x); }
    else if (m.e === 'score' && m.k !== 'run') { const at = m.k === 'pull' ? this.F.board : this.app.self?.head.p; S.play('bell', at, { vol: 0.5, ref: 2.5, rate: m.top && m.v.n > 1 ? 1.26 : 1 }); }
  }
  /** Fingers as they are: whatever holds something is shut. */
  fists(f) { return f.map((q, i) => (this.hang[i] || this.holding(i) >= 0 ? q.map((v) => Math.max(v, 0.86)) : q)); }
  holding(i) { return this.F ? this.s.items.findIndex((it) => it.by === this.you && (it.hand === i || it.hand === 2)) : -1; }
  release() { const L = this.app.loco; for (const i of [0, 1]) { if (L?.hands[i].hold) L.release(i); if (L) L.hands[i].load = 0; this.hang[i] = false; } }
  /** Before the player moves: how fast the ground is going. */
  before(dt) {
    if (!this.F) return; this.belts.forEach((b, i) => { roll(b, this.s.belts[i].level, dt); b.at = (b.at + b.v * dt) % 1e4; }); for (const [p, i] of this.flows) { const d = this.F.belts[i].dir; p.flow.x = d.x * this.belts[i].v; p.flow.z = d.z * this.belts[i].v; }
  }
  update(dt, self, fwd) {
    if (!this.F) return; const A = this.app, L = A.loco, F = this.F, you = this.you, sq = A.raw.sq || [false, false], eye = self.head.p, R = F.room, d = Math.hypot(Math.max(R[0] - eye.x, 0, eye.x - R[3]), Math.max(R[2] - eye.z, 0, eye.z - R[5])), use = A.role !== 'monster';
    if (!A.room && !this.core) { this.keep = null; this.alone(); } if (this.core) { this.core.pose(0, A.profile?.name || 'You', self, performance.now()); this.core.step(dt, performance.now()); }
    F.belts.forEach((b, i) => A.sound.motor?.(i, b, d < 22 ? this.belts[i].v : 0)); if (use && (d < 14 || this.holding(0) >= 0 || this.holding(1) >= 0)) this.hands(dt, self, sq, L); this.was = [...sq];
    if (d === 0 && !this.hinted) { this.hinted = true; A.ui.toast('Side grip: lift weights, hang from the bar', 3.5); A.ui.toast('Touch + on a treadmill to start it', 3); }
    this.items.forEach((x, i) => { this.move(x, i, dt, self); if (A.avatars.seen(x.p, eye, fwd, 0.9, 26)) A.avatars.thing(x.kind, x.p, x.q, 1, x.f.c); });
    const show = d < 26; for (const s of this.screens) s.m.visible = show; if (!show) return; this.letter(dt);
    F.belts.forEach((b, i) => { if (!A.avatars.seen(b, eye, fwd, 2.4, 26)) return; const v = this.belts[i]; for (let k = 0; k < SLATS; k++) { const u = (k + v.at / (b.l / SLATS)) % SLATS, n = Math.floor(k), x = b.x + b.dir.x * (u / SLATS - 0.5) * b.l; A.avatars.thing('slat', { x, y: b.y + 0.001, z: b.z }, NONE, [1, 1, b.w - 0.02], n % SLATS === 0 ? [0.8, 0.62, 0.16] : GREY); } });
  }
  /** Buttons, the bar, and picking things up. */
  hands(dt, self, sq, L) {
    const A = this.app, F = this.F, you = this.you, H = self.hands.map((h) => h.p), near = [null, null];
    F.belts.forEach((b, i) => { const B = this.belts[i], P = b.panel; B.lit = Math.max(0, B.lit - dt); for (const h of [0, 1]) { const o = { x: H[h].x - P.x, y: H[h].y - P.y, z: H[h].z - P.z }, dot = (n) => o.x * n.x + o.y * n.y + o.z * n.z, out = dot(P.n), u = 0.5 + dot(P.right) / P.w, v = 0.5 - dot(P.up) / P.h, on = out > -0.08 && out < 0.105 && Math.abs(v - KEY.y) < KEY.h / 2 + 0.06 ? KEYS.findIndex((k) => Math.abs(u - k.x) < KEY.w / 2 + 0.02) : -1; B.down ??= [-1, -1]; if (on >= 0 && B.down[h] < 0) { B.key = on; B.lit = 0.22; this.ask({ a: 'belt', i, d: KEYS[on].d }); A.buzz(h, 0.6, 30); } if (on >= 0 || out > 0.15 || out < -0.08 || Math.abs(v - KEY.y) > 0.4) B.down[h] = on; } });
    for (const h of [0, 1]) {
      const edge = sq[h] && !this.was[h]; this.want[h] = A.rag ? 0 : edge ? 0.35 : sq[h] ? this.want[h] - dt : 0; const i = this.holding(h); if (i >= 0) { L.hands[h].carry = true; L.hands[h].load = this.items[i].f.load; continue; } L.hands[h].load = 0; if (this.hang[h]) { if (!sq[h] || !L.hands[h].hold) { L.release(h); this.hang[h] = false; } continue; }
      const at = onLine(H[h], F.bar.a, F.bar.b), bar = dist(H[h], at) < BAR_REACH; let best = -1, bd = GRASP; this.items.forEach((x, k) => { if (this.s.items[k].by >= 0) return; const q = reachOf(H[h], x, x.kind); if (q < bd) { bd = q; best = k; } }); near[h] = bar ? 'bar' : best >= 0 ? best : null; if (near[h] !== null && near[h] !== this.near[h] && !sq[h]) A.buzz(h, 0.22, 12); // a tick for what the hand would close on
      if (this.want[h] <= 0) continue; if (bar) { L.grip(h, at); this.hang[h] = true; this.want[h] = 0; A.buzz(h, 0.6, 35); A.sound.play('metal', at, { vol: 0.35, rate: 1.1 }); } else if (best >= 0 && !KINDS[this.items[best].kind].two) this.take(best, h);
      else if (best >= 0) { const o = 1 - h; if (sq[o] && this.holding(o) < 0 && reachOf(H[o], this.items[best], 'barbell') < GRASP + 0.05) this.take(best, 2); else if (edge && !sq[o] && !this.told) { this.told = true; A.ui.toast('Both hands for the barbell', 2); } }
    } this.near = near;
    // open the hand, and it goes the way the hand was going
    this.s.items.forEach((it, i) => { if (it.by !== you) return; const hs = it.hand === 2 ? [0, 1] : [it.hand]; if (hs.every((h) => sq[h])) return; const x = this.items[i], v = hs.map((h) => this.speed(h)).reduce((a, b) => a.add(b), new THREE.Vector3()).multiplyScalar((1 - 0.4 * x.f.load) / hs.length).clampLength(0, 7); x.vel.copy(v); x.fly = true; x.age = 0; x.mine = new Set(); const p = { x: x.p.x, y: x.p.y, z: x.p.z }, q = { x: x.q.x, y: x.q.y, z: x.q.z, w: x.q.w }; if (!this.core) Object.assign(it, { by: -1, p, q }); this.ask({ a: 'drop', i, p, q, vel: { x: v.x, y: v.y, z: v.z } }); for (const h of hs) { L.hands[h].carry = false; L.hands[h].load = 0; this.want[h] = 0; } });
  }
  take(i, hand) { for (const h of hand === 2 ? [0, 1] : [hand]) { this.want[h] = 0; this.app.buzz(h, 0.35 + 0.5 * this.items[i].f.load, 40); } this.ask({ a: 'take', i, hand }); if (!this.core) Object.assign(this.s.items[i], { by: this.you, hand }); this.items[i].fly = false; }
  /** How fast a hand is going, over its last few frames. */
  speed(h) { const b = this.app.hv?.[h]; if (!b || b.length < 2) return new THREE.Vector3(); const t = b.slice(1).reduce((q, e) => q + e.dt, 0) || 1, a = b[0], z = b[b.length - 1]; return new THREE.Vector3((z.x - a.x) / t, (z.y - a.y) / t, (z.z - a.z) / t); }
  move(x, i, dt, self) {
    const A = this.app, it = this.s.items[i], K = KINDS[x.kind]; if (it.by >= 0) { // in somebody's hand, or hands
      const hs = it.hand === 2 ? [0, 1] : [it.hand], h = hs.map((k) => (it.by === this.you ? self.hands[k] : A.peers[it.by]?.cur?.hands[k])); if (h.some((q) => !q)) return; x.to = null; const palm = (q) => PALM[x.kind].clone().applyQuaternion(q.q).add(q.p);
      if (hs.length === 2) { const a = palm(h[0]), b = palm(h[1]), d = b.clone().sub(a); if (d.lengthSq() > 0.01) x.q.setFromUnitVectors(X, d.normalize()); x.p.copy(a).lerp(b, 0.5); return; }
      if (x.kind === 'kettlebell') { const f = X.clone().applyQuaternion(h[0].q); x.q.slerp(TMP.setFromAxisAngle(Y, Math.atan2(-f.z, f.x)), Math.min(1, dt * 12)); x.p.copy(PALM.dumbbell).applyQuaternion(h[0].q).add(h[0].p).add(DOWN.set(0, -0.15, 0)); return; } // hangs from the fingers, always the right way up
      x.q.copy(h[0].q); x.p.copy(palm(h[0])); return;
    }
    if (!x.fly) { if (x.to) { x.p.lerp(x.to.p, Math.min(1, dt * 8)); x.q.slerp(x.to.q, Math.min(1, dt * 8)); if (x.p.distanceTo(x.to.p) < 0.004) x.to = null; } return; }
    // loose: two ends that fall, bounce and roll
    x.age += dt; const W = A.loco.world, v = x.vel, n = Math.max(1, Math.ceil(dt / 0.016)), h = dt / n; for (let s = 0; s < n; s++) {
      v.y -= 9.81 * h; const d = v.clone().multiplyScalar(h); let best = null; for (const e of ends(x.p, x.q, K.half)) { const c = W.sphereCast(e, K.r, d, MASK_RUNNER); if (c && (!best || c.t < best.t)) best = { t: c.t, x: c.nx, y: c.ny, z: c.nz, snd: c.prim?.snd, flow: c.prim?.flow }; }
      x.p.addScaledVector(d, best ? Math.max(0, best.t - 0.01) : 1); if (x.mine && v.length() > FLOOR.from) this.strike(x, i, v, K); if (best) {
        const into = v.x * best.x + v.y * best.y + v.z * best.z; if (into < -0.9) { const k = clamp(-into / 5, 0.12, 1), big = x.f.load; A.sound.play('clank', x.p, { vol: k * (0.55 + 0.6 * big), ref: 2 + 2 * big, rate: 1.35 - 0.6 * big + Math.random() * 0.08 }); if (big > 0.5 && k > 0.4) A.sound.play('thump', x.p, { vol: k * 0.7, ref: 3 }); if (self && x.p.distanceTo(self.head.p) < 2.5 && big > 0.4) for (const q of [0, 1]) A.buzz(q, k * 0.4, 40); }
        const e = -into > 0.9 ? 1.24 : 1; v.x -= into * e * best.x; v.y -= into * e * best.y; v.z -= into * e * best.z; const f = best.flow || STILL, g = Math.exp(-h * (best.y > 0.6 ? (x.kind === 'barbell' ? 2.2 : 5) : 1)); v.x = f.x + (v.x - f.x) * g; v.z = f.z + (v.z - f.z) * g;
        const on = v.clone().multiplyScalar(h * (1 - best.t)); let far = 1; for (const e of ends(x.p, x.q, K.half)) { const c = W.sphereCast(e, K.r * 0.99, on, MASK_RUNNER); if (c && c.t < far) far = c.t; } x.p.addScaledVector(on, Math.max(0, far - 0.01)); // what is left of this moment, along whatever it touched
        const under = best.y > 0.12 && K.half ? ends(x.p, x.q, K.half).map((e) => !!W.sphereCast(e, K.r * 0.97, SAG, MASK_RUNNER)) : null, lone = under && under[0] !== under[1] ? (under[0] ? 1 : -1) : 0; // lone: which end hangs over an edge
        if (lone) { const a = X.clone().applyQuaternion(x.q).multiplyScalar(lone), axis = new THREE.Vector3().crossVectors(a, DROP); if (axis.lengthSq() > 1e-4 && a.y > -0.85) { x.q.premultiply(TMP.setFromAxisAngle(axis.normalize(), 3.2 * h)); x.p.y -= 3.2 * h * K.half; } v.x += a.x * 2.6 * h; v.z += a.z * 2.6 * h; } // it tips, and slides off
        else if (best.y > 0.6 && K.half) { const a = X.clone().applyQuaternion(x.q), flat = new THREE.Vector3(a.x, 0, a.z); if (flat.lengthSq() < 0.01) flat.set(1, 0, 0); x.q.premultiply(TMP.identity().slerp(TMP2.setFromUnitVectors(a, flat.normalize()), Math.min(1, h * 11))); const roll = new THREE.Vector3(-flat.z, 0, flat.x).dot(v) / K.r; x.q.premultiply(TMP.setFromAxisAngle(flat, roll * h)); } else if (best.y > 0.6) { const u = Y.clone().applyQuaternion(x.q); x.q.premultiply(TMP.identity().slerp(TMP2.setFromUnitVectors(u, Y), Math.min(1, h * 9))); }
      }
      if (K.half) { const P = ends(x.p, x.q, K.half), S = new THREE.Vector3(); for (const e of P) { const o = { ...e }; W.depenetrate(e, K.r * 0.98, MASK_RUNNER, 3); S.x += e.x - o.x; S.y += e.y - o.y; S.z += e.z - o.z; } x.p.addScaledVector(S.clampLength(0, 0.1), 0.6); } else W.depenetrate(x.p, K.r * 0.98, MASK_RUNNER, 3);
    }
    if (!W.inBounds(x.p) || x.age > 9) { v.set(0, 0, 0); } x.calm = v.lengthSq() < 0.012 && x.age > 0.25 ? (x.calm || 0) + dt : 0; if (x.age < 0.1 || !x.was) { x.was = x.p.clone(); x.wasAt = x.age; } else if (x.age - x.wasAt > 0.4) { if (x.age > 0.6 && x.was.distanceTo(x.p) < 0.006) x.calm = 1; x.was.copy(x.p); x.wasAt = x.age; } /* or propped against something, going nowhere */ if (x.calm > 0.3 || x.age > 9) { x.fly = false; x.calm = 0; const p = { x: x.p.x, y: x.p.y, z: x.p.z }, q = { x: x.q.x, y: x.q.y, z: x.q.z, w: x.q.w }; this.ask({ a: 'rest', i, p, q }); } // the server takes this only from whoever let go of it
  }
  /** Our own throw, on its way: does it catch anybody? */
  strike(x, i, v, K) {
    const A = this.app, pts = [...ends(x.p, x.q, K.half), x.p]; for (const s in A.peers) { const p = A.peers[s], w = A.who(+s); if (!p.cur || !w || x.mine.has(s) || A.limp(+s) || (w.role === 'ghost') !== !!w.out) continue; const high = strikes(pts, K.r, p.cur.head.p); if (high < 0) continue; x.mine.add(s); this.ask({ a: 'hit', i, slot: +s, vel: { x: v.x, y: v.y, z: v.z }, high }); v.multiplyScalar(-0.3); return; }
  }
  /** The screens, redrawn only when what they say has changed. */
  letter(dt) {
    this.F.belts.forEach((b, i) => {
      const B = this.belts[i], S = this.s.belts[i], T = (this.tick ??= []), now = performance.now(); if (S.on >= 0) B.m += B.v * dt; const far = Math.floor(B.m || 0), on = B.lit > 0 ? B.key : -1, wait = B.wait > 0 && S.level > 0, sig = [S.level, far, on, wait].join(); if (now - (T[i] || 0) < 180 && on === -1) return;
      if (this.screens[i].draw(sig, (g, w, h) => { g.fillStyle = '#0b1016'; g.fillRect(0, 0, w, h); g.textBaseline = 'middle'; g.textAlign = 'left'; const kmh = SPEEDS[S.level] * 3.6; g.fillStyle = S.level ? '#ffcf7a' : '#5d6a76'; g.font = `bold 78px ${FONT}`; const num = kmh.toFixed(kmh < 9.95 && kmh ? 1 : 0); g.fillText(num, 22, 66); const nw = g.measureText(num).width; g.font = `26px ${FONT}`; g.fillText('km/h', 32 + nw, 82); g.textAlign = 'right'; g.fillStyle = '#8fd8ff'; g.font = `bold 54px ${FONT}`; g.fillText(wait ? 'GET READY' : `${far} m`, w - 22, 62, w - 60 - nw - 60);
        for (let k = 1; k < SPEEDS.length; k++) { g.fillStyle = k <= S.level ? (k > 5 ? '#ff6a4a' : '#ffb45c') : '#25303a'; g.fillRect(22 + (k - 1) * ((w - 44) / 7), 116, (w - 44) / 7 - 8, 14); }
        KEYS.forEach((k, n) => { const kw = KEY.w * w, kh = KEY.h * h, x = k.x * w - kw / 2, y = KEY.y * h - kh / 2; g.fillStyle = n === on ? '#ffffff' : n === 1 ? '#a3261c' : '#2c4a63'; g.beginPath(); g.roundRect(x, y, kw, kh, 14); g.fill(); g.textAlign = 'center'; g.fillStyle = n === on ? '#101010' : '#ffffff'; g.font = `bold ${n === 1 ? 38 : 72}px ${FONT}`; g.fillText(k.label, k.x * w, KEY.y * h + (n === 1 ? 2 : 0)); }); })) T[i] = now;
    });
    const B = this.s.board, rows = [['PULL-UPS', B.pull, ''], ['LIFTS', B.lift, ''], ['RUN', B.run, ' m']]; this.screens.at(-1).draw(this.scores, (g, w, h) => { g.fillStyle = '#12201b'; g.fillRect(0, 0, w, h); g.textBaseline = 'middle'; g.fillStyle = '#8ba39a'; g.font = `24px ${FONT}`; g.textAlign = 'left'; g.fillText('NOW', 262, 32); g.fillText('BEST', 540, 32);
      rows.forEach(([name, v, u], k) => { const y = 88 + k * 86; g.fillStyle = '#2b3d36'; g.fillRect(20, y - 44, w - 40, 2); g.textAlign = 'left'; g.fillStyle = '#e9efe6'; g.font = `bold 40px ${FONT}`; g.fillText(name, 26, y); g.fillStyle = '#ffcf7a'; g.font = `bold 60px ${FONT}`; g.fillText(v.who ? `${v.n}${u}` : '–', 262, y - 4); g.fillStyle = '#7fd6a4'; g.fillText(v.best ? `${v.best}${u}` : '–', 540, y - 4, 240); g.font = `20px ${FONT}`; g.fillStyle = '#9fb3a9'; if (v.who) g.fillText(v.who, 264, y + 33, 250); if (v.name) g.fillText(v.name, 542, y + 33, 240); }); });
  }
}
const NONE = { x: 0, y: 0, z: 0, w: 1 }, GREY = [0.13, 0.13, 0.14], STILL = { x: 0, z: 0 }, SAG = { x: 0, y: -0.05, z: 0 }, DROP = new THREE.Vector3(0, -1, 0), TMP = new THREE.Quaternion(), TMP2 = new THREE.Quaternion(), DOWN = new THREE.Vector3();
