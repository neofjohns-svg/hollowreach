// Flee the Monkey. Six computers stand about the map, as far apart as they can be. Hack any five and two exits, at opposite ends, can be opened; whoever goes through one is out. One to spare, so that sitting beside a computer stops nobody.
// Who is hacking, how far it has got and whether somebody was in time is decided here. The headset says when its owner pressed; whether that can be true, and whether it was in the white, is checked.
import { randomInt } from 'node:crypto'; import { RULES } from '../shared/rules.js'; import { staticWorld } from '../shared/maps/index.js'; import { dist } from '../shared/math.js'; import { apart, circleAt, desks, exitsOf, inWhite, keysOf, needle, podArms, podFront, podGrip, podHead, podSpots, spread } from '../shared/flee.js'; import { hunters } from './games.js'; import { out as cold } from './punch.js';
const F = RULES.flee, C = F.check, between = ([a, b]) => a + ((b - a) * randomInt(10000)) / 10000;
const places = new Map(), placesOf = (room) => { let p = places.get(room.mapId); if (!p) { const w = staticWorld(room.mapId); const l = desks(room.map, w); places.set(room.mapId, (p = { desks: l, pods: podSpots(l, w), exits: exitsOf(room.map, w) })); } return p; };

/** Put them up. Gives what the room keeps as its objective. */
export function setUp(room) {
  const P = placesOf(room); for (const m of room.all) { m.hack = null; m.cold = 0; m.safe = 0; } const at = spread(P.desks, F.pcs, (k) => randomInt(k)), rest = P.pods.filter((p) => at.every((c) => apart(p, c) > 8) && P.exits.every((e) => apart(p, e) > 5));
  return { relays: [], cells: [], gates: [], open: -1, need: F.need, done: 0, on: false, pods: spread(rest, F.pods.many, (k) => randomInt(k)).map((p, i) => ({ slot: F.pods.slot + i, x: p.x, y: p.y, z: p.z, yaw: p.yaw, grip: podGrip(p), who: -1, by: -1, until: 0, help: 0, last: 0, mate: -1 })), pcs: at.map((d) => ({ i: d.i, x: d.x, y: d.y, z: d.z, yaw: d.yaw, keys: keysOf(d), p: 0, n: 0, err: 0, by: new Map() })), doors: P.exits.map((e) => ({ ...e, p: 0, open: false, last: -1e9, by: -1 })) };
}
/** All of it, for somebody who has just come in. */
export const layout = (O) => ({ t: 'obj', relays: [], cells: [], open: -1, need: O.need, done: O.done, on: O.on, pcs: O.pcs.map(({ i, x, y, z, yaw, p, n, err }) => ({ i, x, y, z, yaw, p: +p.toFixed(3), n, err })), doors: O.doors.map(({ i, x, y, z, axis, way, pads, p, open }) => ({ i, x, y, z, axis, way, pads, p: +p.toFixed(3), open })), pods: O.pods.map(({ slot, x, y, z, yaw, grip, who, until, help }) => ({ slot, x, y, z, yaw, grip, who, until, help: +help.toFixed(3) })) });
/** Only what changes, several times a second while somebody is at it. */
const news = (O) => ({ t: 'pcs', need: O.need, done: O.done, on: O.on, p: O.pcs.map((c) => Math.round(c.p * 1000)), n: O.pcs.map((c) => c.n), err: O.pcs.map((c) => c.err), d: O.doors.map((d) => (d.open ? 1000 : Math.min(999, Math.round(d.p * 1000)))), w: O.pods.map((p) => p.who), u: O.pods.map((p) => p.until), h: O.pods.map((p) => Math.round(p.help * 100)) });
const tell = (room, now) => { room.objDirty = false; room.objSent = now; const s = JSON.stringify(news(room.obj)); for (const m of room.all) if (m.conn) m.conn.raw(s); };

/** At a computer: which one, what they have put in since they came, when the next circle is due, and the one they have now. */
const handsOn = (m, p, r) => !!m.body && m.body.hands.some((h, k) => !(m.gone & (1 << k)) && dist(h.p, p) < r);
export function tickFlee(room, dt, now) {
  const O = room.obj; if (!O?.pcs) return; const R = room.runnersAlive().filter((m) => m.body && m.connected && !m.held && !cold(m, now)); // whoever is held or out cold does nothing at all
  for (const m of room.all) if (m.hack && !R.includes(m)) leave(room, m, now); /* caught, or gone: the circle they had is missed */ for (const c of O.pcs) c.n = 0;
  for (const m of R) {
    const H = m.hack; let at = H && handsOn(m, H.pc.keys, F.reach + 0.08) ? H.pc : null; if (H && at) H.seen = now; else if (H && now - H.seen < F.slip * 1000) at = H.pc; /* a hand may slip */ else if (H) { leave(room, m, now); }
    if (!m.hack) { const pc = O.pcs.find((c) => c.p < 1 && handsOn(m, c.keys, F.reach)); if (!pc || [...room.all].filter((q) => q.hack?.pc === pc).length >= F.most) continue; m.hack = { pc, seen: now, next: between(C.first), check: null, sec: 0 }; }
    const K = m.hack, pc = K.pc; if (pc.p >= 1) { m.hack = null; continue; }
    if (K.check) { if (now > K.check.at + (K.check.from + K.check.white) * K.check.spin * 1000 + C.late) miss(room, m, now); else continue; } /* while the needle goes round they hack nothing */
    if (now < pc.err) continue; pc.n++; K.sec += dt; pc.by.set(m.slot, (pc.by.get(m.slot) || 0) + dt); if ((K.next -= dt) <= 0) { K.next = between(C.every); K.check = { id: (room.checks = (room.checks || 0) + 1), at: now + C.ready * 1000, from: +between(C.from).toFixed(3), ...circleAt(pc.p) }; room.send(m, { t: 'check', pc: O.pcs.indexOf(pc), ...K.check }); }
  }
  for (const c of O.pcs) { if (c.was !== c.n) { c.was = c.n; room.objDirty = true; } if (!c.n) continue; c.p = Math.min(1, c.p + dt / F.one[c.n]); room.objDirty = true; if (c.p >= 1) finish(room, c, now); }
  // the exits: locked until there is power, then twelve seconds with a hand on the panel, in one go
  if (O.on) for (const d of O.doors) {
    if (!d.open) { const m = R.find((q) => d.pads.some((p) => handsOn(q, p, F.padReach))); if (m) { if (!d.p) room.emit({ e: 'door', st: 'start', i: d.i, slot: m.slot }); d.last = now; d.by = m.slot; d.p = Math.min(1, d.p + dt / F.door); room.objDirty = true; if (d.p >= 1) { d.open = true; m.g.doors = (m.g.doors || 0) + 1; room.emit({ e: 'door', st: 'open', i: d.i, slot: m.slot }); tell(room, now); } } else if (d.p && now - d.last > F.slip * 1000) { d.p = 0; room.objDirty = true; room.emit({ e: 'door', st: 'stop', i: d.i }); } }
    if (d.open) for (const m of R) if (m.body && !m.escaped && inDoor(m.body.head.p, d)) out(room, m, d, now);
  }
  tickPods(room, R, dt, now);
  if (room.objDirty && now - (room.objSent || 0) > 180) tell(room, now);
}
const inDoor = (p, d) => { const a = d.axis === 'x' ? p.x - d.x : p.z - d.z, b = d.axis === 'x' ? p.z - d.z : p.x - d.x; return Math.abs(a) < 1.35 && Math.abs(b) < 0.75 && p.y > d.y - 0.2 && p.y < d.y + 2.9; };
function out(room, m, d, now) { m.hack = null; m.g.escapes = 1; m.escaped = true; room.emit({ e: 'escape', slot: m.slot, i: d.i }); if (room.phase === 'explore') { m.escaped = false; m.alive = false; m.backAt = now + 1500; m.body = null; room.again = now + 1400; } else room._ghost(m); room.sync(); }
/** One is done: green from now on, and whoever had a hand in it gets something for it. */
function finish(room, c, now) {
  const O = room.obj; O.done++; c.n = 0; for (const m of room.all) { if ((c.by.get(m.slot) || 0) > 4) m.g.relays = (m.g.relays || 0) + 1; if (m.hack?.pc === c) { if (m.hack.check) room.send(m, { t: 'check', id: m.hack.check.id, st: 'off' }); m.hack = null; } } room.emit({ e: 'hacked', i: O.pcs.indexOf(c), done: O.done, need: O.need }); power(room, now); tell(room, now);
}
function power(room) { const O = room.obj; if (O.on || O.done < O.need) return; O.on = true; room.objDirty = true; room.emit({ e: 'power' }); }
/** Too early, too late, or walked away from it: everybody hears that, and the monster sees where. Nothing at this computer goes on for a while. */
function miss(room, m, now) {
  const K = m.hack; if (!K) return; const c = K.pc; if (K.check) room.send(m, { t: 'check', id: K.check.id, st: 'miss' }); K.check = null; c.err = now + F.jam * 1000; c.n = 0; for (const q of room.all) if (q !== m && q.hack?.pc === c && q.hack.check) { room.send(q, { t: 'check', id: q.hack.check.id, st: 'off' }); q.hack.check = null; } room.emit({ e: 'error', i: room.obj.pcs.indexOf(c), slot: m.slot, pos: { x: c.x, y: c.y + 0.9, z: c.z }, until: now + F.shown * 1000 }); room.objDirty = true;
}
function leave(room, m, now) { if (m.hack?.check && now > m.hack.check.at - C.ready * 500) miss(room, m, now); else if (m.hack?.check) room.send(m, { t: 'check', id: m.hack.check.id, st: 'off' }); m.hack = null; room.objDirty = true; }
/** They pressed. u: how far round their needle was. It can only have been where ours was, give or take the way here. */
export function press(room, m, d) {
  const K = m.hack, c = K?.check; if (!c || d.id !== c.id || typeof d.u !== 'number') return; const now = room.now, mine = needle(c, now); if (d.u < 0) return; /* it has not started yet */ if (inWhite(c, d.u) && Math.abs(mine - d.u) * c.spin * 1000 < C.late) { K.check = null; room.send(m, { t: 'check', id: c.id, st: 'hit' }); } else miss(room, m, now);
}

// ---------------------------------------------------------------- in the monster's hand
/** Somebody has been picked up: when it will have to let go (server time). Whoever it drops and picks up again does not start from the beginning. */
export function clasp(o, now) { const H = F.hold, s = o.slack; o.slack = null; return Math.round(now + (s && now - s.at < H.same * 1000 ? Math.min(s.ms, H.time * 1000) : H.time * 1000)); }
/** One pull of a trigger by whoever is held: that much sooner they are out. Nobody, and no machine, pulls faster than may count. */
export function wriggle(room, o) {
  const H = F.hold, h = o.held, now = room.now; if (!h?.till || h.hand > 1 || room.game !== 'flee' || !o.alive) return false; h.pool = Math.min(H.burst, (h.pool ?? H.burst) + ((now - (h.pulled ?? now)) / 1000) * H.most); h.pulled = now; if (h.pool < 1) return false;
  h.pool--; h.till = Math.round(h.till - H.pull * 1000); room.emit({ e: 'tug', slot: o.slot, by: h.by.slot, till: h.till }); return true;
}
/** Every tick, for everybody it has in its hand. When their time is up they burst out of it, and get a head start. */
export function strain(room, m, o, now) {
  const H = F.hold; if (!room.members.has(o.slot) && now > (o.tugAt || 0)) { o.tugAt = now + 280 + randomInt(140); wriggle(room, o); } /* a dummy does what a player would, in no great hurry */ if (now < o.held.till) return;
  const a = m.body?.head.p, b = o.body?.head.p, x = a && b ? b.x - a.x : 0, z = a && b ? b.z - a.z : 1, l = Math.hypot(x, z) || 1; o.safe = now + H.safe * 1000; room._letGo(m, { x: (x / l) * H.out, y: H.up, z: (z / l) * H.out }, true);
}
// ---------------------------------------------------------------- freeze pods
const anybody = (room, slot) => room.members.get(slot) || room.dummies?.get(slot);
/** In they go: out of the hand that had them, if one had. They stay until somebody gets them out, or until they have been in pods for a minute altogether. */
export function freeze(room, m, o, p) {
  const now = room.now; if (m) { m.holding = null; m.grabAt = now; if (!o.cold && m.g?.tags !== undefined) m.g.caught = (m.g.caught || 0) + 1; } o.held = { by: p, hand: 3, at: now }; p.who = o.slot; p.by = m ? m.slot : -1; p.until = Math.round(now + F.pods.time * 1000 - (o.cold || 0)); p.help = 0; p.mate = -1; if (o.hack) leave(room, o, now); if (o.body) room._carry(o, o.body); room.emit({ e: 'pod', st: 'in', slot: o.slot, by: p.by, pod: p.slot, until: p.until, first: !o.cold || undefined }); room.objDirty = true; room.sync();
}
/** Out again, in front of it, with what they have left of their minute. by: who did it. */
export function thaw(room, o, by = null) {
  const p = o.held?.by; if (!p || o.held.hand !== 3) return; const now = room.now; p.who = p.mate = -1; p.help = p.until = 0; o.safe = now + F.pods.safe * 1000; if (by?.g) by.g.saves = (by.g.saves || 0) + 1; room._setDown(o, p, podFront(p)); room.emit({ e: 'pod', st: 'out', slot: o.slot, by: by ? by.slot : -1, pod: p.slot, left: Math.max(0, Math.round(F.pods.time - (o.cold || 0) / 1000)) }); room.objDirty = true;
}
function tickPods(room, R, dt, now) {
  const O = room.obj, P = F.pods; for (const m of hunters(room)) { const o = m.holding; if (!o?.body || o.held.hand > 1 || now - o.held.at < 250) continue; const h = o.body.head.p, p = O.pods.find((q) => q.who < 0 && Math.hypot(h.x - q.x, h.z - q.z) < P.near && h.y > q.y - 0.3 && h.y < q.y + 2.5); if (p) freeze(room, m, o, p); }
  for (const p of O.pods) {
    if (p.who < 0) continue; const o = anybody(room, p.who); if (!o || !o.alive || o.held?.by !== p) { p.who = p.mate = -1; p.help = p.until = 0; room.objDirty = true; continue; }
    o.cold = (o.cold || 0) + dt * 1000; if (!room.members.has(o.slot)) { o.yaw = p.yaw; o.body = { head: { p: podHead(p), q: { x: 0, y: Math.sin(p.yaw / 2), z: 0, w: Math.cos(p.yaw / 2) } }, hands: podArms(p, o.cold / (P.time * 1000), now / 1000) }; } if (o.body) room._carry(o, o.body); if (o.cold >= P.time * 1000) { const by = room.members.get(p.by); p.who = p.mate = -1; p.help = p.until = 0; room.objDirty = true; room._slay(by?.role === 'monster' ? by : room.monster, o, 'ice', 0); continue; }
    const q = R.find((k) => k !== o && handsOn(k, p.grip, P.reach)); if (q) { if (!p.help) room.emit({ e: 'pod', st: 'help', slot: o.slot, by: q.slot, pod: p.slot }); p.last = now; p.mate = q.slot; p.help = Math.min(1, p.help + dt / P.free); room.objDirty = true; if (p.help >= 1) thaw(room, o, q); } else if (p.help && now - p.last > F.slip * 1000) { p.help = 0; p.mate = -1; room.objDirty = true; }
  }
}
/** Somebody trying this out alone as a runner finds a dummy in a pod, to get it out of there; and some while later it is in one again. */
export function practise(room, now) { const me = room.all.find((m) => m.body && m.role === 'runner'); if (!me || !room.obj?.pods) return; for (const d of room.dummies.m.values()) if (d.alive && !d.held && d.body && now > (d.outUntil || 0)) { const l = room.obj.pods.filter((p) => p.who < 0).sort((a, b) => dist(a, me.body.head.p) - dist(b, me.body.head.p)), p = d.safe ? l[randomInt(Math.min(4, l.length))] : l[0]; if (p) freeze(room, null, d, p); } else if (d.held) d.outUntil = now + 30000; }
