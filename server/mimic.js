// The mimic: something the Hush sends that looks, moves and talks like one of the runners. It finds somebody who is alone, comes up to them as a friend would, and stands by them. Whoever lets it stay is dragged to the Hush.
// How it moves is how the one it copies has been moving: their own arm strokes, their own fidgeting (Habits, Puppet). What it says they have said themselves (see shared/lines.js; the room keeps the sound).
import { randomInt } from 'node:crypto'; import { Nav } from '../shared/nav.js'; import { staticWorld } from '../shared/maps/index.js'; import { RULES } from '../shared/rules.js'; import { F_GROUND, F_LTOUCH, F_RTOUCH, F_LIGHT } from '../shared/protocol.js'; import { dist, clamp } from '../shared/math.js';
const R = RULES.mimic, EYE = 0.5, rnd = () => randomInt(1e6) / 1e6, flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), wrap = (a) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI)), smooth = (t) => t * t * (3 - 2 * t);
const mul = (a, b) => ({ x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x, z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w, w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z }), Q = (yaw) => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }), yawOf = (q) => Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y)), norm = (q) => { const l = Math.hypot(q.x, q.y, q.z, q.w) || 1; return { x: q.x / l, y: q.y / l, z: q.z / l, w: q.w / l }; };
const lerp = (a, b, t) => a + (b - a) * t, slerp = (a, b, t) => { const s = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w < 0 ? -1 : 1; return norm({ x: lerp(a.x, b.x * s, t), y: lerp(a.y, b.y * s, t), z: lerp(a.z, b.z * s, t), w: lerp(a.w, b.w * s, t) }); }, mix = (a, b, t) => ({ h: lerp(a.h, b.h, t), a: a.a.map((v, i) => lerp(v, b.a[i], t)), q: slerp(a.q, b.q, t), f: t < 0.5 ? a.f : b.f, g: t < 0.5 ? a.g : b.g, hq: a.hq.map((q, i) => slerp(q, b.hq[i], t)) });

/** The last half minute of somebody's arms and head, as seen from their own body. */
export class Habits {
  constructor() { this.l = []; }
  /** h: how high their eyes are over the floor, or 0 if they are not on one. */
  add(body, fists, flags, now, h) {
    const p = body.head.p, L = this.l, old = L.findLast((e) => now - e.t >= 120) || L[0], y = yawOf(body.head.q), c = Math.cos(-y), s = Math.sin(-y), rel = (q) => { const x = q.x - p.x, z = q.z - p.z; return [c * x + s * z, q.y - p.y, c * z - s * x]; }; if (L.length && now - L.at(-1).t < 25) return; const v = old && now - old.t < 400 ? flat(p, old.p) / ((now - old.t) / 1000 || 1) : 0, way = v > 0.8 ? Math.atan2(old.p.x - p.x, old.p.z - p.z) : y;
    L.push({ t: now, p: { x: p.x, y: p.y, z: p.z }, v, h, turn: wrap(y - way), a: [...rel(body.hands[0].p), ...rel(body.hands[1].p)], q: mul(Q(-y), body.head.q), hq: body.hands.map((k) => mul(Q(-y), k.q)), f: fists, g: flags & (F_LTOUCH | F_RTOUCH) }); if (L.length > 900) L.splice(0, L.length - 900);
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

const navs = new Map(), navFor = (id) => { let n = navs.get(id); if (!n) { n = new Nav(staticWorld(id), { radius: 0.2, reach: 1.5 }); n.floor = new Int8Array(n.state.length); navs.set(id, n); } return n; };
/** Is there a floor to stand on under this spot? */
const floored = (n, i) => { if (!n.floor[i]) { const h = n.world.sphereCast(n.at(i), 0.12, { x: 0, y: -0.78, z: 0 }); n.floor[i] = h && h.ny > 0.6 ? 1 : -1; } return n.floor[i] > 0; };
/** A search that can be put down and picked up again: a few steps every tick, so that the game never waits for it. goal(point, index, how far) ends it; hint(point) is a lower bound on what is left. */
export class Search {
  constructor(id, from, goal, { hint = () => 0, max = 26000 } = {}) { const n = (this.n = navFor(id)); this.goal = goal; this.hint = hint; this.max = max; this.g = new Map(); this.prev = new Map(); this.h = []; this.done = false; this.path = null; this.seen = 0; const s = n.nearest(from, 3); if (s < 0) { this.done = true; return; } this.g.set(s, 0); this.push(hint(n.at(s)), s); }
  push(f, i) { const h = this.h; let k = h.length; h.push([f, i]); while (k) { const p = (k - 1) >> 1; if (h[p][0] <= h[k][0]) break; [h[p], h[k]] = [h[k], h[p]]; k = p; } }
  pop() { const h = this.h, top = h[0], last = h.pop(); if (h.length) { h[0] = last; let k = 0; for (;;) { let c = 2 * k + 1; if (c >= h.length) break; if (c + 1 < h.length && h[c + 1][0] < h[c][0]) c++; if (h[k][0] <= h[c][0]) break; [h[k], h[c]] = [h[c], h[k]]; k = c; } } return top; }
  trace(i) { const out = []; for (;;) { const p = this.n.at(i); p.floor = floored(this.n, i); out.push(p); const q = this.prev.get(i); if (q === undefined) break; i = q; } return out.reverse(); }
  /** Goes on for so many milliseconds. True when there is nothing more to do; `path` is then the way, or null. */
  step(ms) {
    const n = this.n, [, ny, nz] = n.n, nyz = ny * nz, till = performance.now() + ms; let count = 0; while (!this.done && (++count % 8 || performance.now() < till)) {
      if (!this.h.length || ++this.seen > this.max) { this.done = true; break; } const [f, i] = this.pop(), g = this.g.get(i), p = n.at(i); if (f > g + this.hint(p) + 1e-6) continue; if (this.goal(p, i, g)) { this.path = this.trace(i); this.done = true; break; }
      const go = (j, c) => { const k = g + c * (floored(n, j) ? 1 : 3.2), was = this.g.get(j); if (was !== undefined && was <= k) return; this.g.set(j, k); this.prev.set(j, i); this.push(k + this.hint(n.at(j)), j); }, X = n.ok(i + nyz), x = n.ok(i - nyz), Z = n.ok(i + 1), z = n.ok(i - 1); if (X) go(i + nyz, 0.5); if (x) go(i - nyz, 0.5); if (Z) go(i + 1, 0.5); if (z) go(i - 1, 0.5);
      for (const [a, b, j] of [[X, Z, i + nyz + 1], [X, z, i + nyz - 1], [x, Z, i - nyz + 1], [x, z, i - nyz - 1]]) if (a && b && n.ok(j)) go(j, 0.7071); if (n.ok(i + nz)) go(i + nz, 0.8); if (n.ok(i - nz)) go(i - nz, 0.55);
    } return this.done;
  }
}

export class Mimic {
  /** owner: the Hush, or null when somebody practises; copy: whose skin; prey: who it is after; card: how the copied one is listed. */
  constructor(room, owner, copy, prey, { card, lair } = {}) {
    Object.assign(this, { room, owner, copy, prey, lair, slot: R.slot, role: 'runner', alive: true, connected: true, held: null, gone: 0, holding: null, grabAt: 0, st: 'seek', at: room.now, since: room.now, near: 0, v: 0, yaw: 0, body: null, fists: 0, flags: 0, said: 0, talk: null, lastLine: null, trail: [], way: [], k: 0, stuck: 0 });
    this.card = card; this.w = staticWorld(room.mapId); this.puppet = new Puppet(copy.habits?.clips()); const H = room.map.meta.horror, sight = room.mode === 'horror' && H ? H.far[0] + 2 : 1e9, eyes = room.watchers().map((m) => ({ p: m.body.head.p, yaw: yawOf(m.body.head.q) })), from = prey.body.head.p; let spare = null, sd = 0, n = 0;
    // out from the prey, until there is a corner nobody can see behind
    this.search = new Search(room.mapId, from, (p, i, g) => {
      if (g < R.start[0] || !floored(this.search.n, i)) return false; if (g > R.start[1]) return true; const d = dist(p, from); if (d < 6.5 || ++n % 3) return false; const top = { x: p.x, y: p.y + 0.15, z: p.z };
      if (eyes.every((e) => { const l = dist(e.p, p); return l > sight || !!this.w.sphereCast(e.p, 0.02, { x: top.x - e.p.x, y: top.y - e.p.y, z: top.z - e.p.z }); })) return true;
      const back = Math.min(...eyes.map((e) => Math.abs(wrap(Math.atan2(e.p.x - p.x, e.p.z - p.z) - e.yaw)))) * Math.min(1, d / 14); if (back > sd) { sd = back; spare = i; } return false; // failing that, behind everybody's back
    }, { max: 9000 }); this.spare = () => (sd > 1.35 ? spare : null);
  }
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
    const o = this.prey, T = o.body?.head.p; this.speak(now); if (this.over) return;
    if (!T || !o.alive || o.role !== 'runner' || !o.connected || (o.held && o.held.by !== this) || (this.holding && !o.held)) return this.end(this.holding ? 'done' : 'lost'); if (this.owner && (this.owner.role !== 'monster' || !this.owner.connected)) return this.end('lost');
    if (!this.trail.length || flat(this.trail.at(-1), T) > 0.45 || Math.abs(this.trail.at(-1).y - T.y) > 0.6) this.trail.push({ x: T.x, y: T.y, z: T.z, floor: true });
    if (this.st === 'seek') return this.seek(now); const hit = this.slapped(now); if (hit) return this.end('found', hit);
    if (this.st === 'come') this.come(dt, now, o, T); else if (this.st === 'turn') this.turn(dt, now, o); else if (this.st === 'drag') this.drag(dt, now, o);
  }
  seek(now) {
    if (!this.search.step(R.think)) return; let P = this.search.path; if (!P && this.spare() !== null) P = this.search.trace(this.spare()); if (!P || P.length < 8) return this.end('nowhere'); this.way = [...P.reverse(), ...this.trail.slice(1)]; this.k = 1; this.pos = { ...this.way[0] }; const f = this.under(this.pos); if (f !== null) this.pos.y = f + EYE; const n = this.way[1]; this.yaw = Math.atan2(this.pos.x - n.x, this.pos.z - n.z); this.trail = [this.trail.at(-1)]; this.search = null; this.since = now; this.flags = this.copy.flags & F_LIGHT; this.state('come'); this.pose(0.03, 0); this.room.sync(); this.room.whisper('near');
  }
  /** Along the way at some speed, cutting corners where it can. Returns how far it got. */
  walk(dt, v) {
    const W = this.way, p = this.pos; for (const n of [9, 5, 2, 1]) if (this.k + n < W.length && this.open(p, W[this.k + n])) { this.k += n; break; } let left = v * dt, went = 0;
    while (left > 1e-4 && this.k < W.length) { const q = W[this.k], d = flat(p, q), up = q.y - p.y; if (d < 0.08) { if (!q.floor && Math.abs(up) > 0.35) { const s = Math.sign(up) * Math.min(Math.abs(up), left * 0.8); p.y += s; went += Math.abs(s); break; } this.k++; continue; } const s = Math.min(d, left); this.face(Math.atan2(p.x - q.x, p.z - q.z), dt * 9); p.x += ((q.x - p.x) * s) / d; p.z += ((q.z - p.z) * s) / d; if (!q.floor) p.y += clamp(up, -left, left); left -= s; went += s; } const q = W[this.k]; this.air = !!q && !q.floor; return went;
  }
  face(yaw, most) { this.yaw = wrap(this.yaw + clamp(wrap(yaw - this.yaw), -most, most)); }
  /** Head and hands, from the puppet, on whatever is underfoot. */
  pose(dt, v, look = null) {
    const m = this.puppet.step(dt, v), p = this.pos, f = this.under(p), h = clamp(m.h, 0.42, 1.25); if (f !== null && !this.air) { const to = f + h; p.y += clamp(to - p.y, -7 * dt, 4.5 * dt); if (Math.abs(to - p.y) < 0.3) p.y = lerp(p.y, to, Math.min(1, dt * 14)); } const c = Math.cos(this.yaw), s = Math.sin(this.yaw), base = f ?? p.y - 0.6, hand = (i) => ({ x: p.x + c * m.a[i] + s * m.a[i + 2], y: Math.max(base + 0.05, p.y + m.a[i + 1]), z: p.z + c * m.a[i + 2] - s * m.a[i] }), q = Q(this.yaw);
    let head = mul(q, m.q); if (look) { const dx = look.x - p.x, dy = look.y - p.y, dz = look.z - p.z, a = Math.atan2(-dx, -dz), e = Math.atan2(dy, Math.hypot(dx, dz)); head = mul(mul(Q(a), { x: Math.sin(e / 2), y: 0, z: 0, w: Math.cos(e / 2) }), { ...m.q, y: m.q.y * 0.35 }); } head = norm(head);
    this.fists = m.f; this.flags = (this.flags & F_LIGHT) | m.g; this.body = { head: { p: { x: p.x, y: p.y, z: p.z }, q: head }, hands: [hand(0), hand(3)].map((k, i) => ({ p: k, q: mul(q, m.hq[i]) })) };
  }
  come(dt, now, o, T) {
    if (now - this.since > R.life * 1000) return this.end('lost'); const p = this.pos, d = dist(p, T), sees = d < 14 && this.clear({ x: p.x, y: p.y + 0.1, z: p.z }, T, 0.04); if (this.trail.length > 1) { this.way.push(...this.trail.slice(1)); this.trail = [this.trail.at(-1)]; } // where they went, it goes
    const run = clamp(this.puppet.pace, 2.3, 3.3), by = sees && Math.abs(p.y - T.y) < 1.2 && d < 1.3; let want = by ? 0 : d > 6 ? run : d > 2.6 ? Math.min(run, 2.5) : 1.4; if (sees && !by && d < 5 && this.open(p, T)) { this.way = [{ ...p, floor: true }, { x: T.x, y: T.y, z: T.z, floor: true }]; this.k = 1; } this.v += clamp(want - this.v, -9 * dt, 5 * dt); if (this.v < 0.15 && by) this.v = 0;
    const went = this.walk(dt, this.v); this.stuck = by || went > 0.2 * this.v * dt ? 0 : this.stuck + dt; if (this.stuck > 6 || d > 45) return this.end('lost'); if (by) this.face(Math.atan2(p.x - T.x, p.z - T.z), dt * 3.5); this.pose(dt, went > 0 ? this.v : 0, sees && d < 3.2 ? T : null);
    // something to say: from round the corner, and again once it is beside them
    if (now > this.said && !this.talk) { const close = d < 3; if (d < 12 && (close || !this.lastLine || sees)) { const l = this.room.lineFor(this.copy, o, !close, this.lastLine); this.said = now + 3200 + rnd() * 3500; if (l) { this.say(l); this.lastLine = l; } } }
    if (sees && d < R.near && Math.abs(p.y - T.y) < 1.2) this.near += dt; else if (d > R.away || !sees) this.near = Math.max(0, this.near - dt * 3); if (this.near >= R.stay) this.seize(now, o);
  }
  seize(now, o) {
    this.state('turn'); this.talk = null; if (this.room.members.has(o.slot)) this.room._dropCell(o); this.holding = o; o.held = { by: this, hand: 0, at: now }; const T = o.body.head.p; this.yaw = Math.atan2(this.pos.x - T.x, this.pos.z - T.z); this.hold(0.02); if (this.lastLine) this.say(this.lastLine, R.slur); this.room.emit({ e: 'mimic', st: 'turn', slot: this.slot, to: o.slot, name: this.card.name, at: now }); this.room.sync(); this.room.whisper('turn'); this.aim(now);
  }
  /** The way to the Hush, from here. */
  aim(now) { const to = this.owner?.body?.head.p || this.lair, reach = this.owner ? 1.5 : 0.8; this.goal = { ...to }; this.search = new Search(this.room.mapId, this.pos, (p) => dist(p, this.goal) < reach, { hint: (p) => dist(p, this.goal) * 1.25, max: 60000 }); this.aimed = now; }
  /** One hand at the throat, at arm's length: in front of it, or behind it as it goes. */
  hold(dt, back = false, v = 0) {
    this.pose(dt, v); const p = this.pos, f = this.under(p) ?? p.y - EYE, k = back ? -0.62 : 0.56, s = { x: -Math.sin(this.yaw) * k, y: 0, z: -Math.cos(this.yaw) * k }, h = this.w.sphereCast(p, 0.17, s), t = h ? Math.max(0.35, h.t) : 1; this.body.hands[0].p = { x: p.x + s.x * t, y: Math.max(f + 0.22, p.y - 0.24), z: p.z + s.z * t }; const o = this.holding; if (o?.body) this.room._carry(o, o.body);
  }
  /** Room for somebody to stand: p itself, moved off whatever it touches, or the nearest place there is. */
  clearing(p) { const ok = () => this.w.distance(p, 0.6) > 0.19 && this.w.inBounds(p); if (ok()) return; this.w.depenetrate(p, 0.21); if (ok()) return; const n = navFor(this.room.mapId), i = n.nearest(p, 5); if (i >= 0) Object.assign(p, n.at(i)); }
  turn(dt, now, o) { void o; this.hold(dt); this.search?.step(R.think * 1.5); if (now - this.at < R.turn * 1000 || (this.search && !this.search.done && now - this.at < R.turn * 1000 + 1500)) return; this.take(); this.state('drag'); this.since = now; this.room.emit({ e: 'mimic', st: 'drag', slot: this.slot, to: this.prey.slot, at: now }); this.room.sync(); }
  take() { if (this.search?.done && this.search.path) { this.way = this.search.path; this.k = 1; this.lost = false; } else if (!this.search?.path) this.lost = true; this.search = null; }
  drag(dt, now, o) {
    const to = this.owner?.body?.head.p || this.lair; if (this.search) { if (this.search.step(R.think * 1.5)) this.take(); } else if (dist(to, this.goal) > 3 && now - this.aimed > 700) this.aim(now);
    let left = 0; for (let i = this.k; i < this.way.length - 1 && left < 60; i++) left += flat(this.way[i], this.way[i + 1]); if (!this.v || now - this.at < 60) this.v = 3; this.v += clamp(clamp(5.5 + left * 0.28, 6.5, 12) - this.v, -14 * dt, 16 * dt); const went = this.walk(dt, this.v), there = dist(this.pos, to) < (this.owner ? 1.9 : 1.2); this.hold(dt, true, this.v); this.stuck = went > 0 ? 0 : this.stuck + dt;
    if (!there && !(this.lost || now - this.at > R.drag * 1000 || this.stuck > 0.4)) return; // too far, or no way there on foot: the rest is dark, and then they are there
    if (!there) { const n = navFor(this.room.mapId), i = n.nearest(to, 4), P = this.way.at(-1), q = i >= 0 ? n.at(i) : P; if (q) { this.pos = { ...q }; const f = this.under(this.pos); if (f !== null) this.pos.y = f + EYE; this.hold(dt, true, 0); } } this.room.whisper('here'); this.end('done'); void o;
  }
  /** A real friend does not mind a slap. A hand that comes down on it fast enough, and it is found out; once it has hold of somebody, only the others can still do that. */
  slapped(now) {
    if (now - this.since < 600 && this.st === 'come') return null; const p = this.body?.head.p; if (!p) return null; for (const m of this.room.runnersAlive()) {
      if (!m.connected || !m.body || m === this.holding || m.held || !m.hist?.length || dist(m.body.head.p, p) > 2.2) continue; const b = m.hist.at(-1), a = m.hist.findLast((h) => b.t - h.t >= 60) || m.hist[0], s = (b.t - a.t) / 1000; if (!(s > 0.02)) continue; const H = a.body.head.p, J = b.body.head.p;
      for (const i of [0, 1]) { if (m.gone & (1 << i)) continue; const x = a.body.hands[i].p, y = b.body.hands[i].p, v = Math.hypot(y.x - x.x - J.x + H.x, y.y - x.y - J.y + H.y, y.z - x.z - J.z + H.z) / s; if (v > R.slap && (dist(y, p) < 0.36 || dist(y, { x: p.x, y: p.y - 0.28, z: p.z }) < 0.32)) return m; }
    } return null;
  }

  // ---------------------------------------------------------------- its voice
  say(line, pace = 20) { this.talk = { line, i: 0, at: this.room.now, pace }; line.times++; if (this.room.members.has(this.prey.slot)) line.used.add(this.prey.slot); }
  speak(now) {
    const t = this.talk; if (!t) return; if (this.st === 'seek' || !this.body) return; while (t.i < t.line.pk.length && now - t.at >= t.i * t.pace) { const d = t.line.pk[t.i++], out = Buffer.allocUnsafe(d.length + 1); out[0] = 3; out[1] = this.slot; d.copy(out, 2, 1); for (const o of this.room.all) if (o.conn && o.body && o.role !== 'ghost' && !o.muted.has(this.copy.slot) && dist(o.body.head.p, this.body.head.p) < RULES.voiceRange) o.conn.bin(out); } if (t.i >= t.line.pk.length) { this.talk = null; }
  }
  /** why: done, found (somebody saw through it), lost (gave up), nowhere (never came), over (the round is). */
  end(why, by) {
    if (this.over) return; this.over = why; const o = this.holding, pos = this.body?.head.p; if (o && o.held?.by === this) this.room._letGo(o); this.holding = null; this.room.mimicOver(this, why, by, pos);
  }
}
