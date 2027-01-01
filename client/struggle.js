// In the monster's hand, in Flee the Monkey: how much longer it can hold on, for the two who need to know, and the pulls on the triggers that make it less. What counts is decided in server/flee.js.
import * as THREE from 'three'; import { RULES } from '../shared/rules.js';
const H = RULES.flee.hold, FONT = '"Trebuchet MS","Segoe UI",system-ui,sans-serif', clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), W = 512, T = 168;
export class Struggle {
  constructor(app, Sign) { this.app = app; this.Sign = Sign; this.keys = [0, 1].map(() => ({ down: true, low: 1, high: 0 })); this.pool = H.burst; this.beat = 0; this.jerks = {}; this.pulls = 0; this.ticked = 99; }
  get now() { return this.app.net.now(); }
  /** The one this is about: ourselves, if we are held, or whoever is in our hand. */
  get who() { const A = this.app, R = A.room, you = R?.you, me = A.me?.(); if (!R || A.away) return null; if (me?.held?.till && me.held.hand < 2) return me; return A.role === 'monster' ? R.players.find((p) => p.held?.till && p.held.by === you && p.held.hand < 2) || null : null; }
  get mine() { return !!this.who && this.who.slot === this.app.room?.you; }
  left(w = this.who) { return w ? Math.max(0, (w.held.till - this.now) / 1000) : 0; }
  /** How far each trigger is in (0..1), every frame. Nobody who pulls that fast lets go all the way: what counts is that it goes in again by a good part of its travel. */
  feel(v) {
    const A = this.app; v.forEach((x, i) => { const k = this.keys[i]; if (k.down) { k.high = Math.max(k.high, x); if (x < k.high - 0.25) { k.down = false; k.low = x; } return; } k.low = Math.min(k.low, x); if (x < k.low + 0.3) return; k.down = true; k.high = x; if (this.mine && !A.ui.open) this.pull(i); });
  }
  pull(i) { const A = this.app; this.beat = 1; this.pulls++; A.buzz(i, 0.75, 28); A.sound.play('tug', null, { vol: 0.4, rate: 0.9 + 0.55 * (1 - this.left() / H.time) }); if (this.pool >= 1) { this.pool--; A.net.send({ t: 'mash' }); } /* more than that would not count */ }
  /** Somebody has pulled: that much less, and everybody near sees them wrench about. */
  event(m) { const A = this.app, w = A.who(m.slot), mon = m.by === A.room?.you; if (w?.held) w.held.till = m.till; if (A.away) return; const j = (this.jerks[m.slot] ??= { at: 0, k: 0, side: 1 }), t = performance.now(); j.k = Math.min(1.5, j.k * Math.exp(-(t - j.at) / 130) + 1); j.at = t; j.side = -j.side; j.turn = Math.random() * 6.283; if (m.slot === A.room?.you) return; if (mon) { this.beat = 1; A.buzz(w?.held?.hand ?? 0, 0.55, 30); } A.sound.play('tug', A.posOf(m.slot), { vol: 0.55, ref: 2.5, rate: 0.9 + Math.random() * 0.25 }); }
  /** Out: they have burst out of its hand. */
  broke(m, me) { const A = this.app, mon = m.by === A.room?.you, p = A.posOf(m.slot), S = A.sound; S.play('smack', p, { vol: 0.9, ref: 4 }); S.play('gust', p, { vol: 0.6, ref: 3, rate: 2.2 }); if (me || mon) { A.buzz(0, 1, 260); A.buzz(1, 1, 260); } if (me) A.ui.toast('You broke free. Run!', 3, '#7fd6a4'); else if (mon) A.ui.toast('They broke free!', 2.5, '#ff6a55'); }
  /** A body as it is while it fights the hand that has it. */
  shake(body, slot) { const j = this.jerks[slot], a = j ? (performance.now() - j.at) / 1000 : 9; if (a > 0.6) return body; const k = j.k * Math.exp(-a * 7), s = Math.sin(a * 34 + 0.7), d = new THREE.Vector3(Math.cos(j.turn) * 0.1, 0.05, Math.sin(j.turn) * 0.1).multiplyScalar(k * s), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.16 * k * s, 0.3 * k * s * j.side, 0.24 * k * s * j.side)); return { ...body, head: { p: body.head.p.clone().add(d), q: body.head.q.clone().multiply(q) }, hands: body.hands.map((h, i) => ({ p: h.p.clone().addScaledVector(d, i ? -0.7 : 1.6), q: h.q })) }; }
  /** One line for the wrist. */
  hint() { const w = this.who; if (!w) return ''; const s = Math.ceil(this.left(w)); return this.mine ? `Mash the triggers! ${s} s` : `To a freeze pod! ${s} s`; }
  /** Every frame, for whoever is in the round. */
  update(dt) {
    this.pool = Math.min(H.burst, this.pool + dt * H.most); this.beat = Math.max(0, this.beat - dt * 7); const w = this.who; if (!w) { this.hide(); return; } const A = this.app, me = this.mine, s = this.left(w), n = Math.ceil(s);
    if (!this.sign) { this.sign = new this.Sign(A.scene, W, T, { clear: true, through: true, order: 31 }); A.camera.add(this.sign.m); } const M = this.sign.m, k = 1 + 0.09 * this.beat; M.visible = true; M.position.set(0, me ? -0.39 : -0.54, -1.15); M.scale.set((me ? 0.6 : 0.42) * k, (me ? 0.6 : 0.42) * (T / W) * k, 1); this.sign.draw([me, Math.ceil(s * 5), this.beat > 0.55].join(), (g) => this.face(g, me, s, n, this.beat > 0.55));
    if (!me && n < this.ticked && n <= 5 && n > 0) { A.buzz(w.held.hand, 0.9, 90); A.sound.play('ping', null, { vol: 0.35, rate: 0.6 }); } this.ticked = n; // for the monster: not long now
  }
  hide() { if (this.sign) this.sign.m.visible = false; this.ticked = 99; }
  forget() { this.hide(); this.jerks = {}; }
  face(g, me, s, n, hot) {
    const hue = me ? '#ffc24a' : s < 8 ? '#ff5a44' : '#8fd2ff', box = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); }; g.clearRect(0, 0, W, T); box(4, 4, W - 8, T - 8, 30); g.fillStyle = 'rgba(12,10,16,.84)'; g.fill(); if (hot) { g.lineWidth = 7; g.strokeStyle = me ? '#fff' : hue; g.stroke(); } g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = me ? '#fff' : hue; g.font = `bold ${me ? 41 : 38}px ${FONT}`; g.fillText(me ? 'MASH THE TRIGGERS!' : 'They break free in', W / 2, 46, W - 50); box(26, 84, W - 52, 58, 29); g.fillStyle = '#2a2530'; g.fill(); const w = Math.max(0, (W - 64) * clamp(s / H.time)); if (w > 8) { box(32, 90, w, 46, Math.min(23, w / 2)); g.fillStyle = hot ? '#fff' : hue; g.fill(); } g.font = `bold 44px ${FONT}`; g.lineWidth = 9; g.lineJoin = 'round'; g.strokeStyle = '#120e14'; g.strokeText(`${n} s`, W / 2, 115); g.fillStyle = '#fff'; g.fillText(`${n} s`, W / 2, 115);
  }
}
