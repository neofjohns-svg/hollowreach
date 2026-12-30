// The weights room off the lobby: treadmills, free weights and a pull-up bar. Who has what, how fast each belt runs, and who has done how many.
// The server keeps one of these for every room; a player who is in no room keeps their own. Either way everyone hears what happens through `say`, and `apply` works it into what they already know.
import { clamp, dist } from './math.js';

/** Belt speeds in m/s, by level. A gorilla flat out does about 3.6. */
export const SPEEDS = [0, 0.7, 1.4, 2.1, 2.8, 3.5, 4.2, 4.9];
/** A belt's speed follows its level gently, so nobody has it pulled out from under them. */
export const ramp = (v, level, dt) => { const to = SPEEDS[level] || 0; return v < to ? Math.min(to, v + 1.1 * dt) : Math.max(to, v - 1.8 * dt); };
/** Seconds after somebody asks for more before the belt gives it: time to ask again, and to get onto it. */
export const READY = 2;
/** One moment of a belt { v, wait }, on its way to a level. Slowing down never waits. */
export const roll = (b, level, dt) => { b.wait = Math.max(0, (b.wait || 0) - dt); if (!b.wait || SPEEDS[level] < b.v) b.v = ramp(b.v, level, dt); return b.v; };
/** half: from the middle to where it touches the floor at either end; r: how thick it is there; load 0..1: how much it drags on the arm; two: takes both hands. */
export const KINDS = { dumbbell: { half: 0.1, r: 0.07 }, kettlebell: { half: 0, r: 0.105 }, barbell: { half: 0.66, r: 0.2, two: true } };
/** Being hit by a weight: from how fast (m/s), how long they are down in ms (a light one, and what a heavy one adds), and how long after getting up nobody can do it to them again. */
export const FLOOR = { from: 1.9, light: 2200, heavy: 1700, mercy: 2500 };
/** Does something on its way touch somebody? pts: points along it, r: how thick it is; head: where their eyes are. Gives how high up, 0 the belly to 1 the head, or -1. */
export const strikes = (pts, r, head) => { const low = { x: head.x, y: head.y - 0.42, z: head.z }; for (const p of pts) { const q = onLine(p, low, head); if (dist(p, q) < r + 0.2) return clamp((q.y - low.y) / 0.42, 0, 1); } return -1; };
export const GRASP = 0.25, BAR_REACH = 0.18;
const RETURN = 45000, EMPTY = 12000, BREAK = 2500;

const V = (p) => ({ x: +p.x, y: +p.y, z: +p.z }), fine = (p) => !!p && [p.x, p.y, p.z].every(Number.isFinite), r3 = (v) => Math.round(v * 1000) / 1000, tidy = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, r3(v)]));
/** Nearest point to p on the line from a to b. */
export const onLine = (p, a, b) => { const d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }, l = d.x * d.x + d.y * d.y + d.z * d.z || 1, t = clamp(((p.x - a.x) * d.x + (p.y - a.y) * d.y + (p.z - a.z) * d.z) / l, 0, 1); return { x: a.x + d.x * t, y: a.y + d.y * t, z: a.z + d.z * t }; };
/** The two ends of something that lies along its own x. */
export const ends = (p, q, half) => { const x = 1 - 2 * (q.y * q.y + q.z * q.z), y = 2 * (q.x * q.y + q.w * q.z), z = 2 * (q.x * q.z - q.w * q.y); return [-half, half].map((k) => ({ x: p.x + x * k, y: p.y + y * k, z: p.z + z * k })); };
/** How far a hand is from something it could pick up. */
export const reachOf = (h, it, kind) => { const [a, b] = ends(it.p, it.q, KINDS[kind].half); return dist(h, onLine(h, a, b)); };

const blank = (F) => ({ belts: F.belts.map(() => ({ level: 0, m: 0, on: -1 })), items: F.items.map((i) => ({ by: -1, hand: 0, p: V(i), q: { ...i.q } })), board: { pull: { n: 0, who: '', best: 0, name: '' }, lift: { n: 0, who: '', best: 0, name: '' }, run: { n: 0, who: '', best: 0, name: '' } } });
export const fresh = blank;
/** Work one message into a copy of the state. */
export const apply = (S, m) => {
  if (m.e === 'all') { S.belts = m.belts; S.items = m.items; S.board = m.board; } else if (m.e === 'belt') S.belts[m.i].level = m.level; else if (m.e === 'run') { S.belts[m.i].m = m.m; S.belts[m.i].on = m.on; }
  else if (m.e === 'take') Object.assign(S.items[m.i], { by: m.by, hand: m.hand }); else if (m.e === 'drop' || m.e === 'rest' || m.e === 'home') Object.assign(S.items[m.i], { by: -1, p: m.p, q: m.q }); else if (m.e === 'score') S.board[m.k] = m.v; return S;
};

export class Fitness {
  constructor(F, say = () => {}) { this.F = F; this.say = say; this.s = blank(F); this.belts = F.belts.map(() => ({ v: 0, m: 0, by: -1, name: '', off: 0, empty: 0, told: 0, best: 0 })); this.items = F.items.map(() => ({ last: -1, away: false, at: 0, from: null, moving: false, hit: new Set() })); this.who = new Map(); this.down = new Map(); }
  tell(m) { apply(this.s, m); this.say(m); }
  all() { return { e: 'all', ...this.s }; }
  /** Somebody in the lobby is here now. */
  pose(slot, name, body, now) {
    const w = this.who.get(slot) || { pull: { n: 0, low: false, off: 0 }, lift: { n: 0, low: false, off: 0, at: 0 } }; this.who.set(slot, w); w.name = name; w.head = V(body.head.p); w.hands = body.hands.map((h) => V(h.p)); w.q = body.hands.map((h) => h.q); w.at = now;
    const B = this.F.bar, y = w.head.y, hang = w.hands.some((h) => dist(h, onLine(h, B.a, B.b)) < 0.13), P = w.pull; if (hang) P.off = now; else if (now - P.off > BREAK) { P.n = 0; P.low = false; } // up: the chin over the bar. Down: arms well out
    if (hang) { if (y < B.a.y - 0.3) P.low = true; else if (P.low && y > B.a.y + 0.05) { P.low = false; this.score('pull', ++P.n, name); } }
    const L = w.lift, i = this.s.items.findIndex((q) => q.by === slot); if (i < 0) { if (now - L.off > BREAK) { L.n = 0; L.low = false; } return; } L.off = now; const two = this.s.items[i].hand === 2, held = this.s.items.filter((q) => q.by === slot).map((q) => (q.hand === 2 ? (w.hands[0].y + w.hands[1].y) / 2 : w.hands[q.hand].y) - y); // up: to the shoulder, or overhead with the barbell
    if (Math.min(...held) < -0.2) L.low = true; else if (L.low && Math.max(...held) > (two ? 0.1 : -0.1) && now - L.at > 350) { L.low = false; L.at = now; this.score('lift', ++L.n, name); }
  }
  score(k, n, who) { const b = this.s.board[k], top = n > b.best; this.tell({ e: 'score', k, v: { n, who, best: top ? n : b.best, name: top ? who : b.name }, top }); }
  /** Which belt is under somebody, or -1. */
  beltUnder(p) { return this.F.belts.findIndex((b) => Math.abs(p.x - b.x) < b.l / 2 + 0.1 && Math.abs(p.z - b.z) < b.w / 2 + 0.1 && p.y < b.y + 1.9); }
  step(dt, now) {
    for (const [slot, w] of this.who) if (now - w.at > 3000) this.leave(slot, now);
    this.belts.forEach((b, i) => {
      const S = this.s.belts[i]; roll(b, S.level, dt); let on = -1; for (const [slot, w] of this.who) if (this.beltUnder(w.head) === i && (on < 0 || slot === b.by)) on = slot;
      if (on >= 0) { b.empty = now; b.off = now; if (on !== b.by) { b.by = on; b.m = 0; b.best = 0; } b.name = this.who.get(on)?.name || ''; b.m += b.v * dt; const m = Math.floor(b.m); if (m >= 10 && m > b.best && now - b.told > 950) { b.best = m; this.score('run', m, b.name); } }
      else { if (b.by >= 0 && now - b.off > BREAK) { b.by = -1; b.m = 0; } if (S.level && now - b.empty > EMPTY) this.tell({ e: 'belt', i, level: 0, by: -1 }); }
      if (now - b.told > 950 && (S.on !== b.by || Math.abs(S.m - b.m) > 0.4)) { b.told = now; this.tell({ e: 'run', i, m: r3(b.m), on: b.by }); }
    });
    this.items.forEach((q, i) => { if (q.away && this.s.items[i].by < 0 && now - q.at > RETURN) this.home(i); });
  }
  home(i) { const f = this.F.items[i], q = this.items[i]; q.away = q.moving = false; q.last = -1; this.tell({ e: 'home', i, p: V(f), q: { ...f.q } }); }
  /** Whoever it is has gone: what they held falls. */
  leave(slot, now) { const w = this.who.get(slot); this.s.items.forEach((it, i) => { if (it.by === slot) this.put(i, w ? this.held(w, it) : it.p, it.q, null, now); }); this.who.delete(slot); this.down.delete(slot); }
  held(w, it) { const [a, b] = w.hands; return it.hand === 2 ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 } : V(w.hands[it.hand]); }
  put(i, p, q, vel, now) { const o = this.items[i]; o.at = now; o.from = V(p); o.moving = true; this.tell({ e: 'drop', i, p: tidy(p), q: tidy(q), vel: vel ? tidy(vel) : { x: 0, y: 0, z: 0 }, by: o.last }); }
  /** What a player asks for. Returns false if it cannot be. */
  ask(slot, d, now) {
    const w = this.who.get(slot), i = d.i; if (!w || !Number.isInteger(i)) return false; if (now < (this.down.get(slot) || 0) && d.a !== 'rest' && d.a !== 'hit') return d.a === 'take' && this.F.items[i] ? this.no(slot, i) : false; // flat on the floor
    if (d.a === 'belt') { const b = this.F.belts[i], S = this.s.belts[i]; if (!b || ![1, -1, 0].includes(d.d) || !w.hands.some((h) => dist(h, b.panel) < 0.9)) return false; const level = d.d ? clamp(S.level + d.d, 0, SPEEDS.length - 1) : 0; if (level !== S.level) { this.belts[i].empty = now; if (level > S.level) this.belts[i].wait = READY; this.tell({ e: 'belt', i, level, by: slot }); } return true; }
    const f = this.F.items[i], it = this.s.items[i], o = this.items[i]; if (!f) return false; const K = KINDS[f.kind];
    if (d.a === 'take') {
      if (it.by >= 0 || ![0, 1, 2].includes(d.hand) || (d.hand === 2) !== !!K.two || this.s.items.some((q) => q.by === slot && (q.hand === 2 || d.hand === 2 || q.hand === d.hand))) return this.no(slot, i); const slack = o.moving ? 4 : GRASP + 0.35; // still rolling, as far as we know: it could be some way off
      if (!(d.hand === 2 ? w.hands : [w.hands[d.hand]]).every((h) => reachOf(h, it, f.kind) < slack)) return this.no(slot, i); o.last = slot; o.away = true; o.moving = false; o.at = now; o.hit.clear(); w.lift.low = false; this.tell({ e: 'take', i, by: slot, hand: d.hand }); return true;
    }
    if (d.a === 'drop') { if (it.by !== slot) return false; const h = this.held(w, it), p = fine(d.p) && dist(d.p, h) < 0.7 ? V(d.p) : h; this.put(i, p, turn(d.q) || it.q, speed(d.vel), now); return true; }
    if (d.a === 'hit') { // it struck somebody on its way. Whoever threw it says so; whether it can be so is for us to say
      const v = this.who.get(d.slot), f0 = o.from, u = speed(d.vel); if (!v || d.slot === slot || !u || o.last !== slot || !o.moving || o.hit.has(d.slot) || now - o.at > 4000 || Math.hypot(u.x, u.y, u.z) < FLOOR.from * 0.9 || dist(v.head, f0) > 13 || now < (this.down.get(d.slot) ?? -1e9) + FLOOR.mercy) return false;
      o.hit.add(d.slot); const ms = Math.round(FLOOR.light + FLOOR.heavy * f.load); this.down.set(d.slot, now + ms); this.s.items.forEach((q, k) => { if (q.by === d.slot) this.put(k, this.held(v, q), q.q, null, now); }); this.tell({ e: 'floor', i, slot: d.slot, by: slot, vel: tidy(u), high: clamp(+d.high || 0, 0, 1), ms }); return true;
    }
    if (d.a === 'rest') { if (it.by >= 0 || o.last !== slot || !o.moving || !fine(d.p) || dist(d.p, o.from) > 16) return false; o.moving = false; o.at = now; this.tell({ e: 'rest', i, p: tidy(V(d.p)), q: tidy(turn(d.q) || it.q) }); return true; }
    return false;
  }
  no(slot, i) { this.say({ e: 'no', i, by: this.s.items[i].by, hand: this.s.items[i].hand, p: this.s.items[i].p, q: this.s.items[i].q, to: slot }); return false; }
}
const turn = (q) => { if (!q || ![q.x, q.y, q.z, q.w].every(Number.isFinite)) return null; const l = Math.hypot(q.x, q.y, q.z, q.w); return l < 0.5 ? null : { x: q.x / l, y: q.y / l, z: q.z / l, w: q.w / l }; };
const speed = (v) => { if (!fine(v)) return null; const l = Math.hypot(v.x, v.y, v.z), k = l > 7 ? 7 / l : 1; return { x: v.x * k, y: v.y * k, z: v.z * k }; };
