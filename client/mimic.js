// The mimic, as it is seen: a friend like any other, until it has hold of somebody. Then the skin comes off. What it does and whom it follows is the server's business (server/mimic.js).
import * as THREE from 'three'; import { RULES } from '../shared/rules.js'; import { clamp } from '../shared/math.js';
const R = RULES.mimic, V = (p) => new THREE.Vector3(p.x, p.y, p.z), UP = new THREE.Vector3(0, 1, 0), ease = (t) => t * t * (3 - 2 * t), P = (t, a, b) => ease(clamp((t - a) / (b - a), 0, 1)), E = new THREE.Euler(), Qe = (x, y, z) => new THREE.Quaternion().setFromEuler(E.set(x, y, z, 'YXZ'));
/** When things happen, in seconds from the moment it takes hold: it looks at them, reaches for its own scalp, tears downwards, throws the skin away, and howls. */
export const CUE = { reach: 0.32, rip: 0.72, bare: 1.58, fling: 1.86 };
/** b: a body about to be drawn, as anybody would be. f: { st, at, to }; now: server time; prey: where the head of the one it has hold of is. Gives the body as it is by then, with `skin`: the hide in its hand, { p, q, len }. */
export function act(b, f, now, prey) {
  if (f.st !== 'turn' && f.st !== 'drag') return b; const t = f.st === 'drag' ? 9 : (now - f.at) / 1000, H = V(b.head.p), yaw = b.yaw, F = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)), S = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), at = (s, y, z) => H.clone().addScaledVector(S, s).addScaledVector(UP, y).addScaledVector(F, z), rip = P(t, CUE.rip, CUE.bare), roar = P(t, CUE.bare - 0.12, CUE.fling), out = { ...b, flay: rip * 0.999 + 0.001 * P(t, 0.6, 0.7), swell: 1 + 0.2 * roar, mouth: Math.max(0.12 * P(t, 0, 0.2), 0.45 * rip, 1.62 * roar), mark: false, fingers: [[1, 1, 1], b.fingers?.[1] || [0, 0, 0]] };
  const look = prey ? V(prey).sub(H) : F.clone(), a = Math.atan2(-look.x, -look.z), e = Math.atan2(look.y, Math.hypot(look.x, look.z));
  if (f.st === 'drag') { const j = Math.sin(now / 37) * 0.05; out.head = { p: b.head.p, q: Qe(e * 0.6 - 0.12, a + j, 0.3 + 0.1 * Math.sin(now / 160)) }; return out; } // it runs without looking where it goes: the face stays on what it has caught
  const shiver = (Math.sin(now / 17) * 0.05 + Math.sin(now / 7.3) * 0.03) * P(t, 0.15, 0.4) * (1 - roar); out.head = { p: b.head.p, q: Qe(e - 0.34 * P(t, CUE.reach, CUE.rip) * (1 - rip) + 0.3 * rip * (1 - roar) + 0.42 * Math.sin(Math.PI * clamp((t - CUE.bare) / 0.6, 0, 1)), a + shiver, 0.62 * P(t, 0.02, 0.16) * (1 - 0.7 * rip) + shiver) };
  // the other hand: up over the brow, down the length of the body, and away with it
  const A = V(b.hands[1].p), top = at(0.05, 0.17, 0.13), low = at(0.12, -0.6, 0.2), off = at(0.78, -0.18, 0.12), up = P(t, 0.12, CUE.rip - 0.08), h = A.lerp(top, up); if (t > CUE.rip) h.copy(top).lerp(low, rip).addScaledVector(F, 0.12 * Math.sin(Math.PI * rip)); if (t > CUE.bare) h.lerp(off, P(t, CUE.bare, CUE.fling)); const over = b.hands[1].q.clone ? b.hands[1].q.clone() : new THREE.Quaternion(b.hands[1].q.x, b.hands[1].q.y, b.hands[1].q.z, b.hands[1].q.w); out.hands = [b.hands[0], { p: h, q: over.slerp(Qe(1.25 - 0.5 * rip, yaw + 0.4, 0.2), up) }]; const claw = up * (1 - 0.0); out.fingers[1] = [0.35 + 0.6 * rip, 0.4 * claw + 0.55 * rip, 0.4 * claw + 0.55 * rip].map((v) => v * (1 - P(t, CUE.fling, CUE.fling + 0.1)));
  if (t > CUE.rip && t < CUE.fling) out.skin = { p: h.clone().addScaledVector(F, 0.03), q: new THREE.Quaternion().setFromAxisAngle(UP, yaw).multiply(Qe(-0.5 * rip, 0, 0.35 * P(t, CUE.bare, CUE.fling))), len: 0.12 + 0.72 * rip, thick: 0.45 + 0.5 * rip }; return out;
}

export class Mimics {
  constructor(app) { this.app = app; this.f = null; this.ready = 0; this.done = {}; this.last = null; this.told = false; }
  /** The one in the room, or null. */
  get card() { return this.app.fake || null; }
  /** As the Hush: send one out. */
  send() { const A = this.app, N = A.net; if (!A.hunting) return; if (this.ready < 0) return A.ui.toast('Your mimic is still out there', 1.8); const s = Math.ceil((this.ready - N.now()) / 1000); if (s > 0) return A.ui.toast(`Your mimic is ready in ${s}`, 1.6); N.send({ t: 'mimic' }); A.sound.play('squelch', null, { vol: 0.5, rate: 0.7 }); A.buzz(1, 0.5, 60); }
  /** How that is going. */
  hear(m) {
    const A = this.app, T = (s, c = '#ff9a86', sec = 3) => A.ui.toast(s, sec, c); if (m.ready !== undefined) this.ready = m.ready; if (m.me) { if (m.st === 'out') T('Something is on its way to you', '#a89f90'); else if (m.st === 'nowhere') T('It found nowhere to hide. Try another spot', '#a89f90'); else if (m.st === 'found') T('You saw through it', '#7fd6a4'); else if (m.st === 'lost') T('It gave up', '#7fd6a4'); else if (m.st === 'here') T('In a real round, the Hush is waiting here', '#a89f90'); return; }
    if (m.st === 'out') { A.ui.toasts.length = 0; T(`Your mimic looks like ${m.as}`); T(`It is after ${m.to}`, undefined, 2.5); } else if (m.st === 'turn') { A.buzz(0, 0.8, 150); A.buzz(1, 0.8, 150); T(`It has ${m.to}! It is bringing them to you`, '#ff6a55', 3.5); } else if (m.st === 'here') T(`Here is ${m.to}. Grab them!`, '#ff6a55', 2.5); else if (m.st === 'found') T(`${m.by || 'Somebody'} saw through your mimic`); else if (m.st === 'lost') T('Your mimic lost them'); else if (m.st === 'nowhere') T('Nowhere to send a mimic just now', undefined, 2); else if (m.st === 'nobody') T('There is nobody to send it to', undefined, 2);
  }
  /** Something everybody nearby sees and hears. */
  event(m) {
    const A = this.app, S = A.sound, me = m.to === A.room?.you, at = m.pos || A.peers[m.slot]?.cur?.head.p; if (m.st === 'turn') {
      this.done = {}; A.voice.slow(m.slot, 20 / R.slur); if (me) { A.closeMenu(); A.ui.toasts.length = 0; A.ui.toastT = Math.min(A.ui.toastT, 0.02); A.ui.toast(`That is not ${m.name}`, 2.6, '#ff6a55'); A.buzz(0, 1, 300); A.buzz(1, 1, 300); const L = A.loco; if (at && L.ready) { L.turn(Math.atan2(-(at.x - L.head.x), -(at.z - L.head.z)) - L.yaw - A.raw.head.yaw, A.input); A.turnFade = 0.12; } } if (at) S.play('grab', at, { vol: 0.8, ref: 4, hrtf: true });
    } else if (m.st === 'gone') {
      A.voice.slow(m.slot, 1); if (!at) return; const quiet = m.why === 'over'; S.play('squelch', at, { vol: 0.9, ref: 4, rate: 0.6 }); if (m.why === 'found') S.play('mimic', at, { vol: 0.9, ref: 6, rate: 1.3, hrtf: true }); if (A.props && !quiet) { if (settingsBlood(A)) A.props.burst(at, A.loco.world, UP, 0.7); if (m.why === 'found' || m.why === 'lost') A.props.add('pelt', at, m.look, null, false); } if (m.why === 'found' && m.by === A.room?.you && !me) A.ui.toast(`That was not ${m.name}!`, 2.5, '#7fd6a4'); if (me && m.why === 'found' && m.by !== A.room?.you) A.ui.toast('Somebody tore it off you. Run!', 3, '#7fd6a4');
    }
  }
  /** Each frame it is in sight: the body as it is now, and what comes loose along the way. props: where the mess goes; mute: only on the lobby's screen. */
  dress(b, f, now, prey, props, world, mute) {
    const o = act(b, f, now, prey), A = this.app, S = A.sound, t = (now - f.at) / 1000, once = (k, when, fn) => { const key = k + (mute ? '*' : ''); if (f.st === 'turn' && t > when && t < when + 0.7 && this.done[key] !== f.at) { this.done[key] = f.at; fn(); } }, H = V(b.head.p), red = settingsBlood(A), front = H.clone().addScaledVector(new THREE.Vector3(-Math.sin(b.yaw), 0, -Math.cos(b.yaw)), 0.14);
    once('rip', CUE.rip - 0.05, () => { if (!mute) { S.play('rip', H, { vol: 1, ref: 6, rate: 0.8, hrtf: true }); S.play('snap', H, { vol: 0.7, ref: 4, rate: 0.7 }); } }); once('howl', CUE.rip + 0.25, () => { if (!mute) S.play('mimic', H, { vol: 1.1, ref: 8, hrtf: true }); }); once('fling', CUE.fling, () => { props?.add('pelt', V(o.hands[1].p), b.look, null, false).vel.set(Math.cos(b.yaw) * 2.6, 1.2, -Math.sin(b.yaw) * 2.6); if (red && props) props.burst(H, world, UP, 0.45); });
    if (red && props && f.st === 'turn' && t > CUE.rip && t < CUE.bare) { props.drops.jet(o.hands[1].p, { x: 0, y: -1, z: 0 }, RED, 3, 1, 0.6, 1.7, 0.8); if (Math.random() < 0.35) props.stain(o.hands[1].p, { x: (Math.random() - 0.5) * 1.6, y: -2.5, z: (Math.random() - 0.5) * 1.6 }, world, 0.04 + Math.random() * 0.1); if (!mute && now > (this.wet || 0)) { this.wet = now + 190; S.play('squelch', front, { vol: 0.5, ref: 3, rate: 0.8 + Math.random() * 0.4 }); } }
    if (f.st === 'drag') { if (!mute && now > (this.scrape || 0)) { this.scrape = now + 1500; S.play('drag', prey || H, { vol: 1, ref: 4 }); if (Math.random() < 0.6) S.play('mimic', H, { vol: 0.6, ref: 7, rate: 0.75 + Math.random() * 0.2, hrtf: true }); } if (red && props && prey && Math.random() < 0.3) props.stain(prey, { x: (Math.random() - 0.5) * 0.4, y: -2, z: (Math.random() - 0.5) * 0.4 }, world, 0.06 + Math.random() * 0.12); } return o;
  }
}
const RED = [0.42, 0.005, 0.01], settingsBlood = (A) => A.bloody;
