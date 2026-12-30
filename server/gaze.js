// Where the mimic looks. Nobody stares at the person they are walking up to: they watch where they are going, glance at them, at whoever else is there, over their shoulder, at whatever the other one is looking at. The head goes there in one quick turn, rests, and is never quite still.
import { randomInt } from 'node:crypto'; import { clamp, dist } from '../shared/math.js';
const rnd = (a = 0, b = 1) => a + ((b - a) * randomInt(1e6)) / 1e6, wrap = (a) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI)), jerk = (t) => t * t * t * (10 - 15 * t + 6 * t * t), either = () => (randomInt(2) ? 1 : -1), mid = (l) => [...l].sort((a, b) => a - b)[l.length >> 1];
/** Up or down, and tilt, of a head that faces straight ahead otherwise. */
const lean = (q) => { const e = Math.asin(clamp(2 * (q.w * q.x - q.y * q.z), -1, 1)); return [e, Math.asin(clamp((2 * (q.x * q.y + q.w * q.z)) / Math.max(0.2, Math.cos(e)), -1, 1))]; };
const TURN = 1.35, RUNNING = 1.05, QUICKEST = 7; // as far round as it goes, standing and on the move; radians a second

/** How somebody moves their head, out of what has been seen of them (Habits): how long they rest it, how far and how fast they turn it, and how low they hold it when they run. 1 is ordinary. */
export function manner(l) {
  const out = { rest: 1, far: 1, quick: 1, low: -0.12 }, amp = [], top = []; let on = 0, best = 0, sec = 0, low = 0, n = 0;
  for (let i = 1; i <= l.length; i++) {
    const a = l[i - 1], b = l[i], dt = b ? (b.t - a.t) / 1000 : 9, d = b && dt < 0.2 ? wrap(b.y - a.y) : 0, w = Math.abs(d) > 0.4 ? 0 : d / dt; /* more than that at once is the thumbstick */ if (dt < 0.2) sec += dt; if (a.v > 1.3) { low += lean(a.q)[0]; n++; }
    if (Math.abs(w) > 0.7 && (!on || on * w > 0)) { on += d; best = Math.max(best, Math.abs(w)); continue; } if (Math.abs(on) > 0.17) { amp.push(Math.abs(on)); top.push(best); } on = 0; best = 0;
  }
  if (n > 30) out.low = clamp(low / n, -0.5, 0.15); if (sec < 6 || amp.length < 4) return out; out.rest = clamp(sec / amp.length / 1.3, 0.65, 1.5); out.far = clamp(mid(amp) / 0.6, 0.75, 1.3); out.quick = clamp(mid(top) / 3, 0.75, 1.35); return out;
}

export class Gaze {
  constructor(m) { this.m = m || manner([]); this.y = null; this.e = this.r = 0; this.kind = 'ahead'; this.left = 0; this.u = 1; this.T = 0.3; this.from = [0, 0, 0]; this.off = [0, 0, 0]; this.soft = null; this.saw = false; this.heard = 0; this.stare = 0; this.most = 1.4; this.sign = null; this.beat = 0; this.t = 0; this.usual = null; this.w = Array.from({ length: 6 }, () => rnd(0, 6.28)); this.f = Array.from({ length: 6 }, () => rnd(0.8, 1.25)); }
  /** s: { p, yaw, q: what the puppet's head does, ahead: a point further along, or null; prey: { p, q } of the head it is after, if it can see it; d; by: it stands beside them; air; halt: it has stopped to look about; talk; spoke: they have just said something; dark; others(): heads it could look at; lock: only at them }. Gives a quaternion. */
  step(dt, s) {
    this.t += dt; if (this.y === null) this.y = s.yaw; const M = this.m;
    // ---- time for something else?
    if (s.lock) { if (this.kind !== 'lock') { this.go('lock', s, 1e9); this.T = 0.2; this.sign = null; } }
    else { if (s.prey && !this.saw) { this.left = Math.min(this.left, rnd(0.12, 0.4)); this.next = 'face'; } this.saw = !!s.prey; if (s.spoke && s.prey && this.t > this.heard) { this.heard = this.t + rnd(2.5, 5); if (this.kind !== 'face') { this.left = Math.min(this.left, rnd(0.15, 0.35)); this.next = 'face'; } if (rnd() < 0.45) this.sign = { k: 'yes', t: -rnd(0.4, 0.8), a: rnd(0.09, 0.2), n: rnd(1.4, 2.6) }; } this.stare = s.prey && this.on(s) ? this.stare + dt : 0; if (this.stare > this.most) { this.pick(s, true); this.most = rnd(0.9, 1.8); this.stare = 0; } /* long enough, whatever the reason was */ else if ((this.left -= dt) <= 0 || !this.at(s)) this.pick(s); }
    // ---- there in one go, then along with it
    const a = this.at(s) || [s.yaw, 0], S = (this.soft ??= [...a]), k = 1 - Math.exp(-dt * (s.lock ? 14 : 6)); S[0] += wrap(a[0] - S[0]) * k; S[1] += (a[1] - S[1]) * k; this.u = Math.min(1, this.u + dt / this.T);
    const g = jerk(this.u), most = s.by || s.halt || s.lock ? TURN : RUNNING, rel = (y) => clamp(wrap(y - s.yaw), -most, most), y0 = rel(this.from[0]), y = s.yaw + y0 + (rel(S[0]) - y0) * g; let e = this.from[1] + (S[1] - this.from[1]) * g, r = this.from[2] + (this.off[2] - this.from[2]) * g, turn = 0;
    // ---- a nod, a shake; a little weight on some of the words
    const N = this.sign; if (N && (N.t += dt) > 0) { const c = N.t / 0.4, v = Math.sin(6.283 * c) * N.a * clamp(1.25 - c / N.n, 0, 1); if (N.k === 'yes') e -= v; else turn = v * 1.3; if (c > N.n) this.sign = null; }
    if (s.talk && (this.beat -= dt) < -0.3) { this.beat = rnd(0, 0.45); this.hit = rnd(0.03, 0.1); } if (this.beat < 0 && this.beat > -0.3) e -= Math.sin((-this.beat / 0.3) * Math.PI) * (this.hit || 0);
    // ---- never quite still, and what the one it copies does with theirs as they swing along
    const [me, mr] = lean(s.q), U = (this.usual ??= [me, mr]), l = 1 - Math.exp(-dt / 1.4); U[0] += (me - U[0]) * l; U[1] += (mr - U[1]) * l; const o = (i, hz) => Math.sin(this.t * hz * 6.283 * this.f[i] + this.w[i]); e += clamp(me - U[0], -0.22, 0.22) * 0.8 + 0.011 * o(0, 0.31) + 0.006 * o(1, 0.83); r += clamp(mr - U[1], -0.2, 0.2) * 0.8 + 0.014 * o(2, 0.23); turn += 0.016 * o(3, 0.27) + 0.007 * o(4, 0.9);
    const was = this.y, by = clamp(wrap(y + turn - was), -QUICKEST * dt, QUICKEST * dt); this.y = wrap(was + by); this.e = clamp(e, -1.15, 0.95); this.r = r - clamp((by / (dt || 1)) * 0.03, -0.14, 0.14); // it tips into a turn
    const [a1, a2, a3] = [this.y / 2, this.e / 2, this.r / 2], sy = Math.sin(a1), cy = Math.cos(a1), sx = Math.sin(a2), cx = Math.cos(a2), sz = Math.sin(a3), cz = Math.cos(a3); return { x: cy * sx * cz + sy * cx * sz, y: sy * cx * cz - cy * sx * sz, z: cy * cx * sz - sy * sx * cz, w: cy * cx * cz + sy * sx * sz };
  }
  /** Is it facing them, near enough? */
  on(s) { const p = s.prey.p, x = p.x - s.p.x, z = p.z - s.p.z; return Math.hypot(wrap(Math.atan2(-x, -z) - this.y), Math.atan2(p.y - s.p.y, Math.hypot(x, z)) - this.e) < 0.26; }
  /** Which way that is from here, or null once there is nothing there any more. */
  at(s) {
    const to = (p, dy = 0) => { const x = p.x - s.p.x, y = p.y + dy - s.p.y, z = p.z - s.p.z, h = Math.hypot(x, z); return h < 0.05 ? null : [wrap(Math.atan2(-x, -z) + this.off[0]), clamp(Math.atan2(y, h), -1.1, 0.9) + this.off[1]]; }, P = s.prey, K = this.kind;
    if (K === 'lock' || K === 'face') return P && to(P.p); if (K === 'hands') return P && to(P.p, -0.42); if (K === 'friend') return this.who?.body && this.who.alive ? to(this.who.body.head.p) : null;
    if (K === 'theirs') { if (!P) return null; const q = P.q; return to({ x: P.p.x - 2 * (q.x * q.z + q.w * q.y) * 4, y: P.p.y + clamp(2 * (q.w * q.x - q.y * q.z), -0.5, 0.5) * 4, z: P.p.z - (1 - 2 * (q.x * q.x + q.y * q.y)) * 4 }); }
    if (K === 'ahead') return (s.ahead && to(s.ahead)) || [wrap(s.yaw + this.off[0]), this.off[1]]; return this.dir;
  }
  go(kind, s, left) { this.from = [this.y, this.e, this.r]; this.kind = kind; this.left = left; this.off = kind === 'lock' ? [0, 0, 0] : [rnd(-0.09, 0.09), rnd(-0.08, 0.05), 0]; this.u = 0; this.soft = null; if (kind === 'ahead') { const close = s.d < 6 ? either() * rnd(0.16, 0.42) : rnd(-0.16, 0.16); /* not straight at them, that is what the glances are for */ this.off = [close, this.m.low + rnd(-0.2, 0.08) - (s.d < 6 ? 0.1 : 0), 0]; } }
  /** away: anywhere but at them. */
  pick(s, away = false) {
    const m = this.m, close = s.d < 3.2, busy = !s.by && !s.halt, O = s.others?.() || [], was = this.kind, next = this.next; this.next = null;
    const L = s.air ? [['ahead', 6, 0.4, 0.9], ['side', 1, 0.2, 0.5]] : [['ahead', busy ? (close ? 2 : 4.5) : 0.4, 0.5, 1.8], ['face', s.prey ? (close ? 4.6 : 1.7) + (s.talk ? 2 : 0) : 0, close ? 0.45 : 0.35, close ? 1.35 : 1], ['side', busy ? 2 : 3.2, 0.3, busy ? 0.8 : 1.2], ['back', (busy ? 0.5 : 0.8) * (s.dark ? 1.8 : 1), 0.3, 0.75], ['floor', busy ? 0.8 : 1.1, 0.25, 0.8], ['up', 0.45, 0.3, 0.9], ['theirs', s.prey && s.d < 6 ? 1.5 : 0, 0.5, 1.3], ['hands', s.prey && close ? 1 : 0, 0.3, 0.7], ['friend', O.length ? 1.6 : 0, 0.4, 1.1]];
    const ok = L.filter(([k, w]) => w > 0 && !(away && (k === 'face' || k === 'ahead')) && (k !== was || k === 'side' || (k === 'ahead' && busy))); let x = rnd(0, ok.reduce((q, l) => q + l[1], 0)), c = ok[0]; for (const l of ok) { c = l; if ((x -= l[1]) < 0) break; } if (next && s.prey && !away) c = L.find(([k]) => k === next) || c; const [kind, , a, b] = c; if (kind === 'friend') this.who = O[randomInt(O.length)];
    const start = this.y; this.go(kind, s, rnd(a, b) * m.rest); if (kind === 'side') this.dir = [s.yaw + (wrap(start - s.yaw) > 0.3 ? -1 : wrap(start - s.yaw) < -0.3 ? 1 : either()) * rnd(0.35, busy ? 0.9 : 1.15) * m.far, rnd(-0.22, 0.2)]; else if (kind === 'back') this.dir = [s.yaw + either() * rnd(1.15, TURN), rnd(-0.15, 0.12)]; else if (kind === 'floor') this.dir = [s.yaw + rnd(-0.6, 0.6), rnd(-0.95, -0.5)]; else if (kind === 'up') this.dir = [s.yaw + rnd(-0.7, 0.7), rnd(0.25, 0.6)];
    if (kind === 'face' && close && rnd() < 0.3) this.off[2] = either() * rnd(0.12, 0.3); /* head on one side */ if (kind === 'face' && s.d < 5 && !this.sign && rnd() < 0.22) this.sign = { k: rnd() < 0.75 ? 'yes' : 'no', t: -0.25, a: rnd(0.08, 0.18), n: rnd(1.2, 2.5) };
    let to = this.at(s); if (!to) { this.kind = 'ahead'; to = this.at(s); } let rel = wrap(to[0] - s.yaw); if (Math.abs(rel) > TURN + 0.5) { this.go('ahead', s, 0.3); to = this.at(s) || [s.yaw, 0]; rel = wrap(to[0] - s.yaw); } /* it would have to turn right round for that */ const far = Math.hypot(clamp(rel, -TURN, TURN) - clamp(wrap(this.y - s.yaw), -TURN, TURN), to[1] - this.e); this.T = clamp((0.17 + 0.2 * far) / m.quick, 0.16, 0.75); this.left += this.T;
  }
}
