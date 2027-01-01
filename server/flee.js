// Flee the Monkey. Somewhere on the map stand computers, one more than there are survivors and one to spare. Hack enough of them and two exits, at opposite ends, can be opened; whoever goes through one is out.
// Who is hacking, how far it has got and whether somebody was in time is decided here. The headset says when its owner pressed; whether that can be true, and whether it was in the white, is checked.
import { randomInt } from 'node:crypto'; import { RULES } from '../shared/rules.js'; import { staticWorld } from '../shared/maps/index.js'; import { dist } from '../shared/math.js'; import { desks, exitsOf, inWhite, keysOf, needle, pcsNeeded, spread } from '../shared/flee.js';
const F = RULES.flee, C = F.check, between = ([a, b]) => a + ((b - a) * randomInt(10000)) / 10000;
const places = new Map(), placesOf = (room) => { let p = places.get(room.mapId); if (!p) { const w = staticWorld(room.mapId); places.set(room.mapId, (p = { desks: desks(room.map, w), exits: exitsOf(room.map, w) })); } return p; };

/** Put them up. Gives what the room keeps as its objective. */
export function setUp(room, runners) {
  const P = placesOf(room), need = pcsNeeded(runners, P.desks.length); for (const m of room.all) m.hack = null;
  return { relays: [], cells: [], gates: [], open: -1, need, done: 0, on: false, pcs: spread(P.desks, need + F.spare, (k) => randomInt(k)).map((d) => ({ i: d.i, x: d.x, y: d.y, z: d.z, yaw: d.yaw, keys: keysOf(d), p: 0, n: 0, err: 0, by: new Map() })), doors: P.exits.map((e) => ({ ...e, p: 0, open: false, last: -1e9, by: -1 })) };
}
/** All of it, for somebody who has just come in. */
export const layout = (O) => ({ t: 'obj', relays: [], cells: [], open: -1, need: O.need, done: O.done, on: O.on, pcs: O.pcs.map(({ i, x, y, z, yaw, p, n, err }) => ({ i, x, y, z, yaw, p: +p.toFixed(3), n, err })), doors: O.doors.map(({ i, x, y, z, axis, way, pads, p, open }) => ({ i, x, y, z, axis, way, pads, p: +p.toFixed(3), open })) });
/** Only what changes, several times a second while somebody is at it. */
const news = (O) => ({ t: 'pcs', need: O.need, done: O.done, on: O.on, p: O.pcs.map((c) => Math.round(c.p * 1000)), n: O.pcs.map((c) => c.n), err: O.pcs.map((c) => c.err), d: O.doors.map((d) => (d.open ? 1000 : Math.min(999, Math.round(d.p * 1000)))) });
const tell = (room, now) => { room.objDirty = false; room.objSent = now; const s = JSON.stringify(news(room.obj)); for (const m of room.all) if (m.conn) m.conn.raw(s); };

/** At a computer: which one, what they have put in since they came, when the next circle is due, and the one they have now. */
const handsOn = (m, p, r) => !!m.body && m.body.hands.some((h, k) => !(m.gone & (1 << k)) && dist(h.p, p) < r);
export function tickFlee(room, dt, now) {
  const O = room.obj; if (!O?.pcs) return; const R = room.runnersAlive().filter((m) => m.body && m.connected && !m.held);
  for (const m of room.all) if (m.hack && !R.includes(m)) leave(room, m, now); /* caught, or gone: the circle they had is missed */ for (const c of O.pcs) c.n = 0;
  for (const m of R) {
    const H = m.hack; let at = H && handsOn(m, H.pc.keys, F.reach + 0.08) ? H.pc : null; if (H && at) H.seen = now; else if (H && now - H.seen < F.slip * 1000) at = H.pc; /* a hand may slip */ else if (H) { leave(room, m, now); }
    if (!m.hack) { const pc = O.pcs.find((c) => c.p < 1 && handsOn(m, c.keys, F.reach)); if (!pc || [...room.all].filter((q) => q.hack?.pc === pc).length >= F.most) continue; m.hack = { pc, seen: now, next: between(C.first), check: null, sec: 0 }; }
    const K = m.hack, pc = K.pc; if (pc.p >= 1) { m.hack = null; continue; }
    if (K.check) { if (now > K.check.at + (K.check.from + C.white) * C.spin * 1000 + C.late) miss(room, m, now); else continue; } /* while the needle goes round they hack nothing */
    if (now < pc.err) continue; pc.n++; K.sec += dt; pc.by.set(m.slot, (pc.by.get(m.slot) || 0) + dt); if ((K.next -= dt) <= 0) { K.next = between(C.every); K.check = { id: (room.checks = (room.checks || 0) + 1), at: now + C.ready * 1000, from: +between(C.from).toFixed(3) }; room.send(m, { t: 'check', pc: O.pcs.indexOf(pc), ...K.check }); }
  }
  for (const c of O.pcs) { if (c.was !== c.n) { c.was = c.n; room.objDirty = true; } if (!c.n) continue; c.p = Math.min(1, c.p + dt / F.one[c.n]); room.objDirty = true; if (c.p >= 1) finish(room, c, now); }
  // the exits: locked until there is power, then twelve seconds with a hand on the panel, in one go
  if (O.on) for (const d of O.doors) {
    if (!d.open) { const m = R.find((q) => d.pads.some((p) => handsOn(q, p, F.padReach))); if (m) { if (!d.p) room.emit({ e: 'door', st: 'start', i: d.i, slot: m.slot }); d.last = now; d.by = m.slot; d.p = Math.min(1, d.p + dt / F.door); room.objDirty = true; if (d.p >= 1) { d.open = true; m.g.doors = (m.g.doors || 0) + 1; room.emit({ e: 'door', st: 'open', i: d.i, slot: m.slot }); tell(room, now); } } else if (d.p && now - d.last > F.slip * 1000) { d.p = 0; room.objDirty = true; room.emit({ e: 'door', st: 'stop', i: d.i }); } }
    if (d.open) for (const m of R) if (m.body && !m.escaped && inDoor(m.body.head.p, d)) out(room, m, d, now);
  }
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
  const K = m.hack, c = K?.check; if (!c || d.id !== c.id || typeof d.u !== 'number') return; const now = room.now, mine = needle(c, now); if (d.u < 0) return; /* it has not started yet */ if (inWhite(c, d.u) && Math.abs(mine - d.u) * C.spin * 1000 < C.late) { K.check = null; room.send(m, { t: 'check', id: c.id, st: 'hit' }); } else miss(room, m, now);
}
/** Somebody has left the game for good: then one computer fewer has to do. */
export function fewer(room, m) { const O = room.obj; if (!O?.pcs || O.on) return; m.hack = null; if (O.need > Math.max(1, O.done)) { O.need--; room.objDirty = true; room.emit({ e: 'fewer', need: O.need, done: O.done }); } power(room); }
