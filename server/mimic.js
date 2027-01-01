// The mimic: something the Hush sends that looks, moves and talks like one of the runners. It finds somebody who is alone, comes up to them as a friend would, and stands by them. Whoever lets it stay is dragged to the Hush.
// How it moves is how the one it copies has been moving: their own arm strokes, their own fidgeting (Habits, Puppet), and a head that turns as often, as far and as fast as theirs (gaze.js). What it says is in their own voice: things they have said (shared/lines.js), and things they never did, put together from their words (client/album.js). It says what suits the moment, above all what might make somebody stop, and it answers.
import { randomInt } from 'node:crypto'; import { waysOf } from './ways.js'; import { Gaze, manner } from './gaze.js'; import { staticWorld } from '../shared/maps/index.js'; import { RULES } from '../shared/rules.js'; import { F_GROUND, F_LTOUCH, F_RTOUCH, F_LIGHT } from '../shared/protocol.js'; import { dist, clamp } from '../shared/math.js'; import { converse } from './talk.js';
const R = RULES.mimic, EYE = 0.5, rnd = () => randomInt(1e6) / 1e6, flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), wrap = (a) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI)), smooth = (t) => t * t * (3 - 2 * t);
const mul = (a, b) => ({ x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x, z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w, w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z }), Q = (yaw) => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }), yawOf = (q) => Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y)), norm = (q) => { const l = Math.hypot(q.x, q.y, q.z, q.w) || 1; return { x: q.x / l, y: q.y / l, z: q.z / l, w: q.w / l }; };
const lerp = (a, b, t) => a + (b - a) * t, slerp = (a, b, t) => { const s = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w < 0 ? -1 : 1; return norm({ x: lerp(a.x, b.x * s, t), y: lerp(a.y, b.y * s, t), z: lerp(a.z, b.z * s, t), w: lerp(a.w, b.w * s, t) }); }, mix = (a, b, t) => ({ h: lerp(a.h, b.h, t), a: a.a.map((v, i) => lerp(v, b.a[i], t)), q: slerp(a.q, b.q, t), f: t < 0.5 ? a.f : b.f, g: t < 0.5 ? a.g : b.g, hq: a.hq.map((q, i) => slerp(q, b.hq[i], t)) });

/** The last half minute of somebody's arms and head, as seen from their own body. */
export class Habits {
  constructor() { this.l = []; }
  /** h: how high their eyes are over the floor, or 0 if they are not on one. */
  add(body, fists, flags, now, h) {
    const p = body.head.p, L = this.l, old = L.findLast((e) => now - e.t >= 120) || L[0], y = yawOf(body.head.q), c = Math.cos(-y), s = Math.sin(-y), rel = (q) => { const x = q.x - p.x, z = q.z - p.z; return [c * x + s * z, q.y - p.y, c * z - s * x]; }; if (L.length && now - L.at(-1).t < 25) return; const v = old && now - old.t < 400 ? flat(p, old.p) / ((now - old.t) / 1000 || 1) : 0, way = v > 0.8 ? Math.atan2(old.p.x - p.x, old.p.z - p.z) : y;
    L.push({ t: now, p: { x: p.x, y: p.y, z: p.z }, y, v, h, turn: wrap(y - way), a: [...rel(body.hands[0].p), ...rel(body.hands[1].p)], q: mul(Q(-y), body.head.q), hq: body.hands.map((k) => mul(Q(-y), k.q)), f: fists, g: flags & (F_LTOUCH | F_RTOUCH) }); if (L.length > 900) L.splice(0, L.length - 900);
  }
  /** Stretches worth doing over: a run that joins up end to end, and standing about. */
  clips() {
    const L = this.l, out = { run: [], rest: [] }, cut = (ok, min, max, kind) => { let a = -1; for (let i = 0; i <= L.length; i++) { const e = L[i], good = e && e.h > 0.25 && e.h < 1.5 && ok(e) && (a < 0 || (e.t - L[i - 1].t < 130 && e.t - L[a].t < max)); if (good) { if (a < 0) a = i; continue; } if (a >= 0 && L[i - 1].t - L[a].t >= min) out[kind].push(L.slice(a, i)); a = good === false && e && e.h > 0.25 && e.h < 1.5 && ok(e) ? i : -1; } };
    cut((e) => e.v > 1.3 && e.v < 5.5 && Math.abs(e.turn) < 0.9, 900, 3600, 'run'); cut((e) => e.v < 0.35, 1200, 6000, 'rest');
    out.run = out.run.map((c) => { let best = c.length - 1, bd = 1e9; for (let j = Math.floor(c.length * 0.55); j < c.length; j++) { const d = c[0].a.reduce((s, v, i) => s + (v - c[j].a[i]) ** 2, 0); if (d < bd) { bd = d; best = j; } } const k = c.slice(0, best + 1), beat = Math.max(...k.map((e) => e.a[2])) - Math.min(...k.map((e) => e.a[2])); return { f: k, v: k.reduce((s, e) => s + e.v, 0) / k.length, good: beat - bd * 2 }; }).filter((c) => c.good > 0.12 && c.f.length > 14).sort((a, b) => b.good - a.good).slice(0, 4); // arms that really swing
    out.rest = out.rest.map((c) => { let m = 0; for (let i = 1; i < c.length; i++) m += Math.hypot(...c[i].a.map((v, k) => v - c[i - 1].a[k])); return { f: c, v: 0, good: -Math.abs(m / ((c.at(-1).t - c[0].t) / 1000) - 0.5) }; }).sort((a, b) => b.good - a.good).slice(0, 5); return out;
  }
}
/** For somebody who has hardly moved yet: an ordinary crawl, and ordinary standing about. */
const PLAIN = { run: [{ v: 2.7, good: 0, f: Array.from({ length: 21 }, (_, i) => { const hand = (o, x) => { const u = (i / 20 + o) % 1, on = u < 0.45; return on ? [x, -0.45, -0.5 + u / 0.45] : [x, -0.45 + 0.3 * Math.sin(Math.PI * ((u - 0.45) / 0.55)), 0.5 - smooth((u - 0.45) / 0.55)]; }, u = i / 20; return { t: i * 31, h: 0.52 + 0.03 * Math.sin(u * 12.57), a: [...hand(0, -0.27), ...hand(0.5, 0.27)], q: Q(0.05 * Math.sin(u * 6.28)), hq: [Q(0), Q(0)], f: 0, g: (u < 0.45 ? F_LTOUCH : 0) | ((u + 0.5) % 1 < 0.45 ? F_RTOUCH : 0) }; }) }],
  rest: [{ v: 0, good: 0, f: Array.from({ length: 121 }, (_, i) => { const t = i / 120 * 6.283; return { t: i * 33, h: EYE, a: [-0.25, -0.44, -0.2 + 0.01 * Math.sin(t), 0.25, -0.44, -0.22], q: mul(Q(0.3 * Math.sin(t)), { x: Math.sin(0.05 * Math.sin(2 * t)), y: 0, z: 0, w: 1 }), hq: [Q(0.1), Q(-0.1)], f: 0, g: F_LTOUCH | F_RTOUCH }; }) }] };
/** Plays habits back at whatever speed is wanted. */
export class Puppet {
  constructor(clips) { this.c = { run: clips?.run.length ? clips.run : PLAIN.run, rest: clips?.rest.length ? clips.rest : PLAIN.rest }; this.kind = 'rest'; this.i = 0; this.u = 0; this.from = null; this.k = 1; this.out = this.at(this.c.rest[0], 0); this.pace = this.c.run[0].v; }
  at(c, u) { const F = c.f, t = F[0].t + u * 1000; let i = 0; while (i < F.length - 2 && F[i + 1].t <= t) i++; const a = F[i], b = F[i + 1]; return mix(a, b, clamp((t - a.t) / (b.t - a.t || 1), 0, 1)); }
  next(kind) { this.from = this.out; this.k = 0; this.kind = kind; const L = this.c[kind]; this.i = L.length > 1 ? (this.i + 1 + randomInt(L.length - 1)) % L.length : 0; this.u = 0; }
  step(dt, v) {
    const kind = v > 0.3 ? 'run' : 'rest'; if (kind !== this.kind) this.next(kind); let c = this.c[this.kind][this.i] || this.c[this.kind][(this.i = 0)]; const len = (c.f.at(-1).t - c.f[0].t) / 1000; this.u += dt * (kind === 'run' ? clamp(v / c.v, 0.45, 1.9) : 1); if (this.u > len) { this.next(kind); c = this.c[kind][this.i]; } this.k = Math.min(1, this.k + dt / 0.22);
    const now = this.at(c, this.u); return (this.out = this.from && this.k < 1 ? mix(this.from, now, smooth(this.k)) : now);
  }
}

export class Mimic {
  /** owner: the Hush, or null when somebody practises; copy: whose skin; prey: who it is after; card: how the copied one is listed. */
  constructor(room, owner, copy, prey, { card, lair } = {}) {
    Object.assign(this, { room, owner, copy, prey, lair, slot: R.slot, role: 'runner', alive: true, connected: true, held: null, gone: 0, holding: null, grabAt: 0, st: 'seek', at: room.now, since: room.now, near: 0, v: 0, yaw: 0, body: null, fists: 0, flags: 0, said: 0, talk: null, lastLine: null, trail: [], way: [], k: 0, stuck: 0, fly: null, mood: { till: 0, fast: 1, weave: 0, stand: 0 }, swing: 0, hang: null, sway: null, land: 0 });
    this.like = card; this.last = card?.(); this.w = staticWorld(room.mapId); this.puppet = new Puppet(copy.habits?.clips()); this.gaze = new Gaze(manner(copy.habits?.l || [])); const H = room.map.meta.horror, sight = room.mode === 'horror' && H ? H.far[0] + 2 : 1e9, eyes = room.watchers().map((m) => ({ p: m.body.head.p, yaw: yawOf(m.body.head.q) })), from = prey.body.head.p; let spare = null, sd = 0;
    // out from the prey, until there is a corner nobody can see behind
    const W = (this.ways = waysOf(room.mapId)), all = W.find(W.doors(from), (k, g) => {
      const p = W.p[k]; if (g < R.start[0] || !p.floor) return false; if (g > R.start[1]) return true; const d = dist(p, from); if (d < 6.5) return false; const y = p.y + 0.15;
      if (eyes.every((e) => dist(e.p, p) > sight || !!this.w.sphereCast(e.p, 0.02, { x: p.x - e.p.x, y: y - e.p.y, z: p.z - e.p.z }))) return true;
      const back = Math.min(...eyes.map((e) => Math.abs(wrap(Math.atan2(e.p.x - p.x, e.p.z - p.z) - e.yaw)))) * Math.min(1, d / 14); if (back > sd) { sd = back; spare = k; } return false; // failing that, behind everybody's back
    }, undefined, true), end = all?.at(-1), far = all && dist(W.p[end], from) > 6.5 && eyes.every((e) => dist(e.p, W.p[end]) > sight || !!this.w.sphereCast(e.p, 0.02, { x: W.p[end].x - e.p.x, y: W.p[end].y + 0.15 - e.p.y, z: W.p[end].z - e.p.z })); this.start = far || spare === null || sd < 1.35 ? all : W.find(W.doors(from), (k) => k === spare, undefined, true);
  }
  /** How the one it copies is listed at this moment: the name on its chest is theirs, also if they have just changed it. Whoever leaves takes nothing back. */
  get card() { return this.over || !this.room.members.has(this.copy.slot) ? this.last : (this.last = this.like()); }
  /** As clients hear of it. */
  list() { return { ...this.card, slot: this.slot, role: 'runner', alive: true, on: true, bot: true, fake: { st: this.st, at: this.at, to: this.prey.slot } }; }
  snap() { return this.body ? [{ slot: this.slot, body: this.body, m: this, fists: this.fists, flags: this.flags | F_GROUND }] : []; }
  state(st) { this.st = st; this.at = this.room.now; }
  /** Height of the floor under p, or null. */
  under(p, max = 1.7) { const h = this.w.sphereCast(p, 0.1, { x: 0, y: -max, z: 0 }); return h ? p.y - h.t * max - 0.1 : null; }
  clear(a, b, r = 0.18) { return !this.w.sphereCast(a, r, { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }); }
  /** Could it walk straight there? */
  open(a, b) { if (Math.abs(a.y - b.y) > 0.9 || !this.clear(a, b)) return false; for (let k = 1, n = Math.ceil(flat(a, b) / 0.45); k < n; k++) { const t = k / n, f = this.under({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t) }, 1.15); if (f === null) return false; } return true; }

  tick(dt, now) {
    const o = this.prey, T = o.body?.head.p; if (this.over) return; if (this.st === 'fade') return this.fading(dt, now, T); this.speak(now);
    if (!T || !o.alive || o.role !== 'runner' || !o.connected || (o.held && o.held.by !== this) || (this.holding && !o.held)) return this.holding ? this.end('done') : this.leave(); if (this.owner && (this.owner.role !== 'monster' || !this.owner.connected)) return this.leave();
    { const l = this.trail.at(-1); if (!l || flat(l, T) > 0.45 || Math.abs(l.y - T.y) > 0.6) { const on = this.under(T, 1.1) !== null; if (on || !l || T.y < l.y - 0.55) this.trail.push({ x: T.x, y: T.y, z: T.z, floor: on || !l }); } } // where they set foot, and where they let themselves drop; not how high they jumped
    if (this.st === 'seek') return this.seek(now); const hit = this.slapped(now); if (hit) return this.end('found', hit);
    if (this.st === 'come') this.come(dt, now, o, T); else if (this.st === 'turn') this.turn(dt, now, o); else if (this.st === 'drag') this.drag(dt, now, o);
  }
  seek(now) {
    const P = this.start && this.ways.walk(this.start); if (!P || P.length < 8) return this.end('nowhere'); this.way = [...P.reverse(), ...this.trail]; /* and the last step, to where they stand */ this.k = 1; this.pos = { ...this.way[0] }; const f = this.under(this.pos); if (f !== null) this.pos.y = f + EYE; const n = this.way[1]; this.yaw = Math.atan2(this.pos.x - n.x, this.pos.z - n.z); this.trail = [this.trail.at(-1)]; this.since = now; this.flags = this.copy.flags & F_LIGHT; this.state('come'); this.pose(0.03, 0); this.room.sync(); this.room.whisper('near');
  }
  /** Along the way at some speed, cutting corners where it can. Returns how far it got. */
  walk(dt, v) {
    const W = this.way, p = this.pos; if (this.fly) { this.hang = null; return this.soar(dt); } if (this.hang) return this.climb(dt, v); for (const n of [9, 5, 2, 1]) if (this.k + n < W.length && this.open(p, W[this.k + n])) { this.k += n; break; } let left = v * dt, went = 0; const was = this.air; this.air = false; if (was && this.under(p, 1.05) === null && this.hold2()) return this.climb(dt, v);
    { const q = W[this.k]; if (q && !q.floor && v > 0.5 && !was && q.y > p.y - 0.7) { let i = this.k; while (i < W.length && !W[i].floor && i < this.k + 9) i++; const t = W[i]; if (t?.floor && flat(p, t) < 4.6 && t.y - p.y < 1.5) { const y = this.under(t); if (y !== null && this.leap({ x: t.x, y: y + EYE, z: t.z }, 1.05 + rnd() * 0.12)) return 0.01; } } } // a gap, or a step up: jump it, if there is room to
    while (left > 1e-4 && this.k < W.length) {
      const q = W[this.k], d = flat(p, q), up = q.y - p.y; if (d < 0.08) { if (up < -0.7 && this.under(p, 0.9) === null) { this.fly = { x: 0, y: 0, z: 0, t: 0, drop: true }; return went + 0.01; } /* a hole, and that is the way: down it goes */ if (!q.floor && up > 0.35 && this.hold2()) { this.air = true; return went + this.climb(dt, v); } this.k++; continue; }
      const s = Math.min(d, left); this.face(Math.atan2(p.x - q.x, p.z - q.z), dt * 9); p.x += ((q.x - p.x) * s) / d; p.z += ((q.z - p.z) * s) / d; if (!q.floor && (up > 0.1 || this.under(p, 1.1) === null) && this.hold2()) { this.air = true; return went + this.climb(dt, v); } left -= s; went += s;
    } if (this.under(p, 1.05) === null && this.k < W.length && W[this.k].y > p.y - 0.7 && this.hold2()) this.air = true; return went; // nothing underfoot, and not on the way down: it takes hold of something, or it falls
  }
  /** What there is to hold on to around here: the nearest thing upright, as the way out from it; or null. */
  wall(p = this.pos, far = 1) { let best = null, bt = 1; for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.2832, h = this.w.sphereCast(p, 0.12, { x: Math.cos(a) * far, y: 0, z: Math.sin(a) * far }); if (h && h.t < bt && Math.abs(h.ny) < 0.75) { bt = h.t; const l = Math.hypot(h.nx, h.nz) || 1; best = { x: h.nx / l, z: h.nz / l, d: h.t * far + 0.12 }; } } return best; }
  /** Start to climb, if there is something to climb. */
  hold2() { const n = this.wall(); if (!n) return false; this.hang = { n, at: 0, last: 1, grab: [0, 1].map((i) => { const h = this.body?.hands[i].p; return { p: { ...(h && dist(h, this.pos) < 1.2 ? h : this.pos) }, on: null, t: 1 }; }), v: 0, lost: 0 }; return true; }
  /** Where a hand goes next: on the wall, a good reach along the way; on top of it, if that is where it ends. */
  reach(i, dir) {
    const p = this.pos, n = this.hang.n, s = (i ? 1 : -1) * (0.17 + rnd() * 0.07), up = 0.2 + 0.34 * Math.max(0, dir.y) + rnd() * 0.08; for (const k of [1, 0.55, 0.1, -0.4]) { const o = { x: p.x + n.z * s + dir.x * 0.4 * k, y: p.y - 0.14 + up * k, z: p.z - n.x * s + dir.z * 0.4 * k }; if (!this.clear(p, o, 0.04)) continue;
      const h = this.w.sphereCast(o, 0.05, { x: -n.x * 0.95, y: 0, z: -n.z * 0.95 }), a = h && { x: o.x - n.x * 0.95 * h.t, y: o.y, z: o.z - n.z * 0.95 * h.t }; if (a && dist(a, p) < 1) return { ...a, top: false }; const f = Math.min(0.75, this.hang.n.d + 0.16), e = { x: o.x - n.x * f, y: o.y + 0.1, z: o.z - n.z * f }; if (!this.clear(o, e, 0.04)) continue; const t = this.w.sphereCast(e, 0.05, { x: 0, y: -0.8, z: 0 }); if (t && t.ny > 0.5 && dist({ ...e, y: e.y - 0.8 * t.t }, p) < 1) return { x: e.x, y: e.y - 0.8 * t.t, z: e.z, top: true }; } return null;
  }
  /** Where a hand can hit on the way up: well out to its own side, and higher than the shoulder. A wall on that side is best, as in a shaft or a corner; else the one it is climbing. */
  spot(i, rise) {
    const p = this.pos, n = this.hang.n, s = i ? 1 : -1, w = 0.3 + rnd() * 0.16, y = p.y + 0.02 + rnd() * 0.2 + rise, side = { x: n.z * s * 0.78, y: 0, z: -n.x * s * 0.78 }, a = { x: p.x, y, z: p.z }; if (!this.clear(p, a, 0.05)) a.y = p.y; const h = this.w.sphereCast(a, 0.05, side); const by = { x: p.x, y: p.y + rise, z: p.z }, near = (q) => (dist(q, by) < 0.97 ? q : null); /* an arm is only so long: measured from where it will be by then */ if (h && h.t > 0.25 && Math.abs(h.ny) < 0.6) { const q = near({ x: a.x + side.x * h.t, y: a.y, z: a.z + side.z * h.t, top: false }); if (q) return q; }
    for (const k of [1, 0.6, 0.25]) { const o = { x: a.x + n.z * s * w * k, y: a.y, z: a.z - n.x * s * w * k }; if (!this.clear(a, o, 0.05)) continue; const c = this.w.sphereCast(o, 0.05, { x: -n.x * 0.9, y: 0, z: -n.z * 0.9 }); const q = c && Math.abs(c.ny) < 0.7 && near({ x: o.x - n.x * 0.9 * c.t, y: o.y, z: o.z - n.z * 0.9 * c.t, top: false }); if (q) return q; } return null;
  }
  /** Straight up, the way people do it who are in a hurry: a hand comes down on the wall out to one side and throws the body up and across, it slows, and the other hand hits the other side. False if there is nothing to hit. */
  slap(dt, dir, d) {
    const C = this.hang, p = this.pos, S = (C.slap ??= { i: rnd() < 0.5 ? 0 : 1, st: 'swing', t: 0, since: 0 }), g = C.grab[S.i], s = S.i ? 1 : -1; S.t += dt; S.since += dt; C.v = Math.max(-0.9, C.v - 7.4 * dt);
    if (S.st === 'swing') {
      if (!g.on || g.t >= 1) { const T = 0.11 + rnd() * 0.06, a = this.spot(S.i, Math.max(0, C.v) * T * 0.8); if (!a) return false; g.from = { ...g.p }; g.on = a; g.t = 0; g.T = T; } g.t = Math.min(1, g.t + dt / g.T); const k = g.t * g.t, h = Math.sin(Math.PI * g.t) * 0.2; g.p = { x: lerp(g.from.x, g.on.x, k) + C.n.x * h, y: lerp(g.from.y, g.on.y, k) + h * 0.5, z: lerp(g.from.z, g.on.z, k) + C.n.z * h }; const far = dist(g.p, p); if (far > 1.05) for (const c of ['x', 'y', 'z']) g.p[c] = p[c] + ((g.p[c] - p[c]) * 1.05) / far;
      if (g.t >= 1) { const o = C.grab[1 - S.i]; o.on = null; o.t = 1; /* the other hand lets go of whatever it still had: this one throws them both up */ S.st = 'push'; S.t = 0; S.since = 0; C.last = S.i; C.v = (rnd() < 0.14 ? 3.5 : 2.35 + rnd() * 0.75) * clamp(0.55 + this.mood.fast * 0.45, 0.6, 1.1); this.sway = { x: C.n.z, z: -C.n.x, to: -s * (0.13 + rnd() * 0.13), at: this.sway?.at || 0, v: this.sway?.v || 0 }; }
    } else { if (g.on && (p.y - g.on.y > 0.16 || S.t > 0.3 || dist(g.on, p) > 0.98)) { g.on = null; g.t = 1; } /* pushed all the way down: off the wall */ if (C.v < 1.15) { g.on = null; g.t = 1; S.i = 1 - S.i; S.st = 'swing'; S.t = 0; } } // slowing down: time for the other one
    for (const [q, i] of [[C.grab[0], 0], [C.grab[1], 1]]) if (!q.on) { const e = i ? 0.42 : -0.42, k = Math.min(1, dt * 11), T = { x: p.x + C.n.z * e + C.n.x * 0.16, y: p.y + 0.06, z: p.z - C.n.x * e + C.n.z * 0.16 }; q.p = { x: lerp(q.p.x, T.x, k), y: lerp(q.p.y, T.y, k), z: lerp(q.p.z, T.z, k) }; }
    if (S.since > 0.7) return false; const m = Math.min(d, C.v * dt), h = this.w.sphereCast(p, 0.17, { x: dir.x * m, y: dir.y * m, z: dir.z * m }), k = h ? Math.max(0, h.t - 0.02) : 1; p.x += dir.x * m * k; p.y += dir.y * m * k; p.z += dir.z * m * k; if (h && h.t < 0.5) { p.x += h.nx * 0.01; p.y += h.ny * 0.01; p.z += h.nz * 0.01; if ((C.jam = (C.jam || 0) + dt) > 0.4) { this.k = Math.min(this.way.length - 1, this.k + 1); C.jam = 0; } } return true;
  }
  /** Along or over something: hand over hand, one holds while the other goes for the next hold, and the body follows, with a heave each time. Straight up is another matter, see slap. */
  climb(dt, v) {
    const C = this.hang, W = this.way, p = this.pos, q = W[this.k]; if (!q) { this.hang = null; return 0; } const D = { x: q.x - p.x, y: q.y - p.y, z: q.z - p.z }, d = Math.hypot(D.x, D.y, D.z), was = { ...p }; this.air = true; C.at += dt; if (d < 0.12) { this.k++; const f = this.under(p, 0.95); if (q.floor || (f !== null && W[this.k]?.floor && W[this.k].y < p.y + 0.35)) { this.hang = null; this.touch = 0.1; } return 0.02; }
    if (D.y < -0.5 && this.under(p, 0.9) === null && flat(p, q) < 0.3) { this.hang = null; this.fly = { x: C.n.x * 0.4, y: 0, z: C.n.z * 0.4, t: 0, drop: true }; return 0.01; } // that was the top of it: down the other side
    if (C.at > (C.look || 0)) { C.look = C.at + 0.12; const n = this.wall(); if (n) { C.n = n; C.lost = 0; } else C.lost++; } this.face(Math.atan2(C.n.x, C.n.z), dt * 6); const dir = { x: D.x / d, y: D.y / d, z: D.z / d }; if (dir.y > 0.55 && C.at > (C.calm || 0)) { if (this.slap(dt, dir, d)) return Math.max(dist(was, p), 0.02); C.calm = C.at + 0.6; } if (C.slap) { C.slap = null; for (const g of C.grab) if (g.on && g.t < 1) { g.on = null; g.t = 1; } C.v = Math.max(0.6, C.v); } let held = 0; const busy = C.grab.some((g) => g.t < 1);
    C.grab.forEach((g, i) => { if (g.on && dist(g.on, p) > 1.06) { g.on = null; g.t = 1; } /* out of reach: let go */ if (g.t < 1) { g.t = Math.min(1, g.t + dt / g.T); const k = smooth(g.t), h = Math.sin(Math.PI * g.t) * 0.13; g.p = { x: lerp(g.from.x, g.on.x, k) + C.n.x * h, y: lerp(g.from.y, g.on.y, k) + (g.on.top ? h : 0), z: lerp(g.from.z, g.on.z, k) + C.n.z * h }; if (g.t >= 1) { C.last = i; C.hit = i; } } if (g.on && g.t >= 1) held++; });
    const spent = (g) => !g.on || dist(g.on, p) > 0.98 || (g.on.x - p.x) * dir.x + (g.on.y - p.y + 0.16) * dir.y + (g.on.z - p.z) * dir.z < -0.2; if (!busy) { const i = !C.grab[1 - C.last].on || spent(C.grab[1 - C.last]) || !spent(C.grab[C.last]) ? 1 - C.last : C.last, g = C.grab[i]; if (spent(g) || (held === 2 && C.at > (C.next || 0))) { const a = this.reach(i, dir); if (a) { g.from = { ...g.p }; g.on = a; g.t = 0; g.T = clamp(dist(g.from, a) / 3.4, 0.13, 0.3); C.next = C.at + 0.3 + rnd() * 0.25; } else if (g.on && dist(g.on, p) > 1.05) g.on = null; } }
    const one = held === 1 && C.grab.find((g) => g.on && g.t >= 1), slack = one ? clamp((1.02 - dist(one.on, { x: p.x + dir.x * 0.05, y: p.y + dir.y * 0.05, z: p.z + dir.z * 0.05 })) / 0.16, 0, 1) : 1, pull = held === 2 ? 1.35 : held ? 0.75 * slack : C.at < 0.35 ? 0.5 : 0, /* never further than the hand that holds can reach */ want = Math.min(2.1, Math.max(1.3, v * 0.75)) * pull * (this.mood.fast || 0.5); C.v += clamp(want - C.v, -12 * dt, 9 * dt); if (!held && C.at > 0.5) { if ((C.free = (C.free || 0) + dt) > 0.35) { this.hang = null; const t = W.slice(this.k, this.k + 14).find((w) => w.floor); if (!(t && this.leap({ x: t.x, y: (this.under(t) ?? t.y - EYE) + EYE, z: t.z }, 1.1))) { this.fly = { x: 0, y: 0, z: 0, t: 0, drop: true }; this.redo = true; } return 0.01; } } else C.free = 0; // nothing left to hold: across to where there is, or down
    const s = Math.min(d, C.v * dt), h = this.w.sphereCast(p, 0.17, { x: dir.x * s, y: dir.y * s, z: dir.z * s }), k = h ? Math.max(0, h.t - 0.02) : 1; p.x += dir.x * s * k; p.y += dir.y * s * k; p.z += dir.z * s * k; if (h && h.t < 0.5) { p.x += h.nx * 0.01; p.y += h.ny * 0.01; p.z += h.nz * 0.01; if ((C.jam = (C.jam || 0) + dt) > 0.5) { this.k = Math.min(W.length - 1, this.k + 1); C.jam = 0; } } return Math.max(dist(was, p), held && busy ? 0.02 : 0);
  }
  /** Through the air: jumped, flung itself, or stepped off something. */
  soar(dt) {
    const f = this.fly, p = this.pos; f.t += dt; f.y = Math.max(-16, f.y - 9.81 * dt); let d = { x: f.x * dt, y: f.y * dt, z: f.z * dt }; const at = { x: p.x, y: p.y, z: p.z }; for (let i = 0; i < 3; i++) { const h = this.w.sphereCast(p, 0.17, d), k = h ? Math.max(0, h.t - 0.02) : 1; p.x += d.x * k; p.y += d.y * k; p.z += d.z * k; if (!h) break; const N = { x: h.nx, y: h.ny, z: h.nz }, into = f.x * N.x + f.y * N.y + f.z * N.z; if (into < 0) { f.x -= into * N.x; f.y -= into * N.y; f.z -= into * N.z; } const r = 1 - k, off = Math.min(0, d.x * N.x + d.y * N.y + d.z * N.z); d = { x: (d.x - off * N.x) * r + N.x * 0.004, y: (d.y - off * N.y) * r, z: (d.z - off * N.z) * r + N.z * 0.004 }; } /* along whatever it brushes, and off the edge of it */ if (!this.w.inBounds(p)) { Object.assign(p, at); this.fly = null; this.redo = true; return 0; } f.hung = dist(at, p) < 0.012 ? (f.hung || 0) + dt : 0; if (f.hung > 0.25) { this.fly = null; this.redo = true; return 0.01; } if (f.x || f.z) this.face(Math.atan2(-f.x, -f.z), dt * 6);
    const on = f.y <= 0 ? this.under(p, 0.8 - f.y * dt) : null; if (on !== null && p.y <= on + 0.5) { this.land = Math.min(1, -f.y / 6); this.fly = null; this.touch = 0.12; const W = this.way; let best = this.k, bd = 1e9; for (let i = this.k; i < Math.min(W.length, this.k + 30); i++) { const l = dist(p, W[i]) - (i - this.k) * 0.01; if (l < bd) { bd = l; best = i; } } this.k = best; this.redo = bd > 1.2 || !this.clear(p, W[best] || p, 0.1); } // carry on from wherever that was, or ask the way again
    if (f.t > 6) this.over || this.leave(); return dist(at, p);
  }
  /** Take off for a spot further along, or straight up. high: more than it takes. False if there is no room. */
  leap(to, high = 1) {
    const p = this.pos, d = to ? flat(p, to) : 0, t = to ? clamp(d / 4.6, 0.34, 0.85) * high : 0.52 * high, v = { x: to ? (to.x - p.x) / t : 0, y: (to ? (to.y - p.y) / t : 0) + 4.905 * t, z: to ? (to.z - p.z) / t : 0 }; let a = { x: p.x, y: p.y, z: p.z }; for (let i = 1; i <= 7; i++) { const u = (t * i) / 7, b = { x: p.x + v.x * u, y: p.y + v.y * u - 4.905 * u * u + (i === 7 ? 0.08 : 0), z: p.z + v.z * u }; if (!this.clear(a, b, 0.2)) return false; a = b; } if (to && this.under(a, 1.2) === null) return false; this.fly = { ...v, t: 0, all: t }; this.touch = 0.12; return true;
  }
  /** Nobody runs like clockwork. Every second or so it changes its mind: faster, slower, a bit to the side, a look round, a jump; and now and then a jump with far too much behind it. */
  fidget(dt, now, d, by) {
    const M = this.mood; if (this.fly || now < M.till) return; M.till = now + 380 + rnd() * 900; M.weave = (rnd() - 0.5) * 1.1; if (rnd() < 0.5) M.stand = (rnd() - 0.5) * 1.7; const r = rnd(); if (d > 5 && r < 0.1) { M.fast = 0; M.till = now + 350 + rnd() * 700; } else M.fast = r < 0.24 ? 0.5 + rnd() * 0.25 : 0.85 + rnd() * 0.5; const wild = rnd();
    if (by) { if (wild < 0.35) this.leap(null, wild < 0.09 ? 1.7 + rnd() * 0.5 : 0.7 + rnd() * 0.5); return; } if (d < 2.4 || wild > 0.8) return; const W = this.way, spots = []; for (let i = this.k, l = 0; i < W.length && l < 4.6; i++) { l = flat(this.pos, W[i]); if (W[i].floor && l > 1.3 && l < d - 0.6 && Math.abs(W[i].y - this.pos.y) < 1.6) spots.push(W[i]); }
    for (let t = 0; t < 6 && spots.length; t++) { const q = spots.splice(randomInt(spots.length), 1)[0], y = this.under(q); if (y === null) continue; const to = { x: q.x, y: y + EYE, z: q.z }; if ((wild < 0.38 && (this.leap(to, 1.75 + rnd() * 0.8) || this.leap(to, 1.45))) || (wild >= 0.38 && this.leap(to, 1 + rnd() * 0.25))) return; }
  }
  face(yaw, most) { this.yaw = wrap(this.yaw + clamp(wrap(yaw - this.yaw), -most, most)); }
  /** Head and hands, from the puppet, on whatever is underfoot. look: what there is to look at (see Gaze), or null to face forwards. */
  pose(dt, v, look = null) {
    let m = this.puppet.step(dt, v); const p = this.pos, f = this.under(p), h = clamp(m.h, 0.42, 1.25) - 0.16 * this.land; this.land = Math.max(0, this.land - dt * 4); this.touch = Math.max(0, (this.touch || 0) - dt); if (!this.fly && !this.air) { const to = f === null ? -1e9 : f + h; if (p.y - to > 0.5) this.fly = { x: -Math.sin(this.yaw) * v * 0.6, y: 0, z: -Math.cos(this.yaw) * v * 0.6, t: 0 }; else p.y = lerp(p.y, to, Math.min(1, dt * 14)); }
    if (this.fly) { this.hang = null; const u = clamp(this.fly.t / (this.fly.all || 0.7), 0, 1), s = Math.sin(this.fly.t * 9) * 0.05, a = this.fly.drop ? [-0.42 - s, 0.12 + s, -0.05, 0.4 + s, 0.16 - s, -0.02] : [-0.3, -0.5 + 0.55 * Math.sin(Math.PI * Math.min(1, u * 0.9)), 0.34 - 0.75 * u, 0.32, -0.46 + 0.5 * Math.sin(Math.PI * Math.min(1, u * 0.95)), 0.28 - 0.7 * u], k = Math.min(1, this.fly.t / 0.1) * 0.85; m = { ...m, a: m.a.map((q, i) => lerp(q, a[i], k)) }; } // arms thrown behind for the push, then out in front to land on; or anywhere, falling
    const q0 = Q(this.yaw), head = norm(look ? this.gaze.step(dt, { d: 99, ...look, p, yaw: this.yaw, q: m.q, air: !!this.fly, talk: !!this.talk, dark: this.room.mode === 'horror' }) : mul(q0, m.q));
    const off = look && !this.fly && v < 0.3 ? wrap(this.gaze.y - this.yaw) : 0, to = Math.sign(off) * Math.max(0, Math.abs(off) - 0.7), step = (to - this.swing) * Math.min(1, dt * 9), lift = Math.min(0.09, (Math.abs(step) / (dt || 1)) * 0.05); this.swing += step; // looking far round, it brings its hands along
    const Y = this.yaw + this.swing, c = Math.cos(Y), s = Math.sin(Y), base = f ?? p.y - 0.9, hand = (i) => ({ x: p.x + c * m.a[i] + s * m.a[i + 2], y: Math.max(base + 0.05, p.y + m.a[i + 1]) + lift, z: p.z + c * m.a[i + 2] - s * m.a[i] }), q = Q(Y);
    this.fists = m.f; this.flags = (this.flags & F_LIGHT) | (this.touch ? F_LTOUCH | F_RTOUCH : this.fly ? 0 : m.g); this.body = { head: { p: { x: p.x, y: p.y, z: p.z }, q: head }, hands: [hand(0), hand(3)].map((k, i) => ({ p: k, q: mul(q, m.hq[i]) })) };
    const Y1 = this.sway; if (Y1) { // thrown from side to side as it goes up, and leaning with it; back in the middle soon after
      if (!this.hang?.slap) Y1.to = 0; Y1.v += ((Y1.to - Y1.at) * 95 - Y1.v * 13) * dt; Y1.at += Y1.v * dt; const m = { x: Y1.x * Y1.at, y: 0, z: Y1.z * Y1.at }, h = this.w.sphereCast(p, 0.17, m), k = h ? Math.max(0, h.t - 0.03) : 1, B = this.body; B.head.p = { x: p.x + m.x * k, y: p.y, z: p.z + m.z * k }; const a = clamp(Y1.v * 0.13 + Y1.at * 0.5, -0.34, 0.34) / 2; B.head.q = norm(mul(B.head.q, { x: 0, y: 0, z: -Math.sin(a), w: Math.cos(a) })); if (!this.hang) for (const H of B.hands) { H.p = { ...H.p, x: H.p.x + m.x * k, z: H.p.z + m.z * k }; } if (!this.hang && Math.abs(Y1.at) < 0.01 && Math.abs(Y1.v) < 0.05) this.sway = null;
    }
    const C = this.hang; if (C) { const w = Math.atan2(C.n.x, C.n.z); this.flags &= ~(F_LTOUCH | F_RTOUCH); C.grab.forEach((g, i) => { const H = this.body.hands[i], k = Math.min(1, C.at / 0.15); if (!g.on && !C.slap) { g.p = { x: lerp(g.p.x, H.p.x, 0.35), y: lerp(g.p.y, H.p.y, 0.35), z: lerp(g.p.z, H.p.z, 0.35) }; } const flat1 = { x: Math.sin(g.on?.top ? 0.1 : 0.62), y: 0, z: 0, w: Math.cos(g.on?.top ? 0.1 : 0.62) }; H.p = { x: lerp(H.p.x, g.p.x, k), y: lerp(H.p.y, g.p.y, k), z: lerp(H.p.z, g.p.z, k) }; H.q = slerp(H.q, mul(Q(w), flat1), k); if (g.on && g.t >= 1) this.flags |= i ? F_RTOUCH : F_LTOUCH; }); } // on the wall, where they have hold
  }
  come(dt, now, o, T) {
    if (now - this.since > R.life * 1000) return this.leave(); const p = this.pos, d = dist(p, T), sees = d < 14 && this.clear({ x: p.x, y: p.y + 0.1, z: p.z }, T, 0.04); if (this.trail.length > 1) { this.way.push(...this.trail.slice(1)); this.trail = [this.trail.at(-1)]; } // where they went, it goes
    const run = clamp(this.puppet.pace, 2.3, 3.3), by = sees && Math.abs(p.y - T.y) < 1.2 && d < 1.3; let want = by ? 0 : d > 6 ? run : d > 2.6 ? Math.min(run, 2.5) : 1.4; if (sees && !by && d < 5 && this.open(p, T)) { this.way = [{ ...p, floor: true }, { x: T.x, y: T.y, z: T.z, floor: true }]; this.k = 1; } if (by) { this.v += clamp(-this.v, -9 * dt, 0); if (this.v < 0.15) this.v = 0; }
    this.fidget(dt, now, d, by); const M = this.mood; if (!by) { want *= M.fast; this.v += clamp(want - this.v, -9 * dt, 6 * dt); if (M.weave && !this.fly && this.v > 1 && d > 3) { const s = M.weave * dt, a = { x: p.x + Math.cos(this.yaw) * s, y: p.y, z: p.z - Math.sin(this.yaw) * s }, far = { x: p.x + Math.cos(this.yaw) * Math.sign(s) * 0.4, y: p.y, z: p.z - Math.sin(this.yaw) * Math.sign(s) * 0.4 }; if (this.open(p, far)) Object.assign(p, a); } }
    const went = this.walk(dt, this.v); this.stuck = this.fly || M.fast === 0 || by || went > 0.2 * this.v * dt ? 0 : this.stuck + dt; if (!this.fly && (this.redo || (this.stuck > 0.8 && now - (this.asked || 0) > 1600))) { this.asked = now; this.redo = false; const w = this.ways.route(p, T); if (w) { this.way = w; this.k = 1; this.trail = [this.trail.at(-1)]; } } /* that did not get it there: look again, from here */ if (this.stuck > 6 || d > 45) return this.leave(); if (by) this.face(Math.atan2(p.x - T.x, p.z - T.z) + M.stand, dt * 3.5); this.pose(dt, went > 0 ? this.v : 0, { prey: sees ? o.body.head : null, d, by, halt: M.fast === 0, spoke: now - (o.spoke ?? -1e9) < 250, ahead: by ? null : this.further(), others: () => this.about(o) });
    this.talkTo(now, o, T, d, sees, by);
    if (sees && d < R.near && Math.abs(p.y - T.y) < 1.2) this.near += dt; else if (d > R.away || !sees) this.near = Math.max(0, this.near - dt * 3); if (this.near >= R.stay && now >= (o.safe || 0)) this.seize(now, o);
  }
  /** Something to say, if this is the time for it. They make off: it calls after them, at once. They have said something: it answers. Else every few seconds, whatever one says from round a corner, on seeing somebody, or beside them. */
  /** What to say, and when: server/talk.js. */
  talkTo(now, o, T, d, sees, by) { converse(this, now, o, T, d, sees, by); }
  /** A spot some way along, to keep an eye on. */
  further() { const W = this.way, p = this.pos; let i = Math.min(this.k, W.length - 1); while (i < W.length - 1 && flat(p, W[i]) < 2.6 && Math.abs(W[i].y - p.y) < 1.6) i++; return W[i] || null; }
  /** Whoever else is here to be looked at. */
  about(o) { const p = this.pos; return this.room.watchers().filter((m) => m !== o && dist(m.body.head.p, p) < 14 && this.clear(p, m.body.head.p, 0.04)); }
  /** It has nobody, and its time is up: it stops, looks, and is less and less there. */
  leave() { if (this.st !== 'come' || !this.body) return this.end('lost'); this.talk = null; this.state('fade'); this.v = 0; this.room.emit({ e: 'mimic', st: 'fade', slot: this.slot, to: this.prey.slot, name: this.card.name, at: this.at }); this.room.sync(); this.room.whisper('fade'); }
  fading(dt, now, T) { if (now - this.at > R.fade * 1000) return this.end('lost'); const near = T && dist(T, this.pos) < 12; if (near) this.face(Math.atan2(this.pos.x - T.x, this.pos.z - T.z), dt * 2.5); this.pose(dt, 0, { prey: near ? this.prey.body.head : null, d: near ? dist(T, this.pos) : 99, by: true }); }
  seize(now, o) {
    this.state('turn'); this.talk = null; if (this.room.members.has(o.slot)) this.room._dropCell(o); this.holding = o; o.held = { by: this, hand: 0, at: now }; const T = o.body.head.p; this.yaw = Math.atan2(this.pos.x - T.x, this.pos.z - T.z); this.hold(0.02); if (this.lastLine) this.say(this.lastLine, R.slur); this.room.emit({ e: 'mimic', st: 'turn', slot: this.slot, to: o.slot, name: this.card.name, at: now }); this.room.sync(); this.room.whisper('turn');
  }
  /** The way to the Hush, from here. */
  aim(now) { this.goal = { ...(this.owner?.body?.head.p || this.lair) }; this.aimed = now; const w = this.ways.route(this.pos, this.goal); if (w) { this.way = w; this.k = 1; } this.lost = !w; }
  /** One hand at the throat, at arm's length: in front of it, or behind it as it goes. */
  hold(dt, back = false, v = 0) {
    this.pose(dt, v, !back && this.holding?.body ? { prey: this.holding.body.head, lock: true } : null); const p = this.pos, f = this.under(p) ?? p.y - EYE, k = back ? -0.62 : 0.56, s = { x: -Math.sin(this.yaw) * k, y: 0, z: -Math.cos(this.yaw) * k }, h = this.w.sphereCast(p, 0.17, s), t = h ? Math.max(0.35, h.t) : 1; this.body.hands[0].p = { x: p.x + s.x * t, y: Math.max(f + 0.22, p.y - 0.24), z: p.z + s.z * t }; const o = this.holding; if (o?.body) this.room._carry(o, o.body);
  }
  /** Room for somebody to stand: p itself, moved off whatever it touches, or the nearest place there is. */
  clearing(p) { const ok = () => this.w.distance(p, 0.6) > 0.19 && this.w.inBounds(p); if (ok()) return; this.w.depenetrate(p, 0.21); if (ok()) return; const [q] = this.ways.doors(p); if (q) { const { x, y, z } = this.ways.p[q[0]]; Object.assign(p, { x, y, z }); } }
  turn(dt, now) { this.hold(dt); if (now - this.at < R.turn * 1000) return; this.state('drag'); this.v = 3; this.aim(now); this.room.emit({ e: 'mimic', st: 'drag', slot: this.slot, to: this.prey.slot, at: now }); this.room.sync(); }
  drag(dt, now) {
    const to = this.owner?.body?.head.p || this.lair, gone = now - this.at; if (dist(to, this.goal) > 3 && now - this.aimed > 700) this.aim(now); let left = 0, last = this.way.length - 1; for (let i = this.k; i < last && left < 60; i++) left += flat(this.way[i], this.way[i + 1]);
    if (gone > R.drag * 500 && left > 22 && !this.dark) { let l = 0; while (last > this.k && l < 11) { l += flat(this.way[last], this.way[last - 1]); last--; } this.dark = true; this.k = last; this.pos = { ...this.way[last] }; const f = this.under(this.pos); if (f !== null) this.pos.y = f + EYE; } // a long way still: the middle of it is dark
    this.v += clamp(clamp(5.5 + left * 0.28, 6.5, 12) - this.v, -14 * dt, 16 * dt); const went = this.walk(dt, this.v), there = dist(this.pos, to) < (this.owner ? 1.9 : 1.2) || this.k >= this.way.length; this.hold(dt, true, this.v); this.stuck = went > 0 ? 0 : this.stuck + dt; if (!there && gone < R.drag * 1000 && !(gone > 1200 && (this.lost || this.stuck > 0.6))) return;
    if (dist(this.pos, to) > 2.6) { const [q] = this.ways.doors(to); if (q) { const { x, y, z } = this.ways.p[q[0]]; this.pos = { x, y, z }; const f = this.under(this.pos); if (f !== null) this.pos.y = f + EYE; this.hold(dt, true, 0); } } this.room.whisper('here'); this.end('done');
  }
  /** A real friend does not mind a slap. A hand that comes down on it fast enough, and it is found out; once it has hold of somebody, only the others can still do that. */
  slapped(now) {
    if (now - this.since < 600 && this.st === 'come') return null; const p = this.body?.head.p; if (!p) return null; for (const m of this.room.runnersAlive()) {
      if (!m.connected || !m.body || m === this.holding || m.held || !m.hist?.length || dist(m.body.head.p, p) > 2.2) continue; const b = m.hist.at(-1), a = m.hist.findLast((h) => b.t - h.t >= 60) || m.hist[0], s = (b.t - a.t) / 1000; if (!(s > 0.02)) continue; const H = a.body.head.p, J = b.body.head.p;
      for (const i of [0, 1]) { if (m.gone & (1 << i)) continue; const x = a.body.hands[i].p, y = b.body.hands[i].p, v = Math.hypot(y.x - x.x - J.x + H.x, y.y - x.y - J.y + H.y, y.z - x.z - J.z + H.z) / s; if (v > R.slap && (dist(y, p) < 0.36 || dist(y, { x: p.x, y: p.y - 0.28, z: p.z }) < 0.32)) return m; }
    } return null;
  }

  // ---------------------------------------------------------------- its voice
  /** The same line twice never sounds quite the same: a touch faster or slower. */
  say(line, pace = line.times ? 20 / (0.965 + rnd() * 0.075) : 20) { this.talk = { line, i: 0, at: this.room.now, pace }; line.times++; line.used.set(this.prey.slot, this.room.now); }
  speak(now) {
    const t = this.talk; if (!t) return; if (this.st === 'seek' || !this.body) return; while (t.i < t.line.pk.length && now - t.at >= t.i * t.pace) { const d = t.line.pk[t.i++], out = Buffer.allocUnsafe(d.length + 1); out[0] = 3; out[1] = this.slot; d.copy(out, 2, 1); for (const o of this.room.all) if (o.conn && o.body && o.role !== 'ghost' && !o.muted.has(this.copy.slot) && dist(o.body.head.p, this.body.head.p) < RULES.voiceRange) o.conn.bin(out); } if (t.i >= t.line.pk.length || now > (t.yield || Infinity)) this.talk = null;
  }
  /** why: done, found (somebody saw through it), lost (gave up), nowhere (never came), over (the round is). */
  end(why, by) {
    if (this.over) return; this.over = why; const o = this.holding, pos = this.body?.head.p; if (o && o.held?.by === this) this.room._letGo(o); this.holding = null; this.room.mimicOver(this, why, by, pos);
  }
}
