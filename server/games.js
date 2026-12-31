// The other ways to play, and what each kind of monster can do. Room calls these; everything they decide, they decide here on the server.
// Infection: one of them has it. A touch passes it on, and whoever has it hunts with the rest. Whoever is left when time runs out has won.
// Shapeshifter: the monster walks about as one of the runners, as anybody it likes, until it shows what it is.
import { randomInt } from 'node:crypto'; import { RULES as R, ROLES, GAMES, powersOf, tongueHead } from '../shared/rules.js'; import { MASK_MONSTER } from '../shared/collision.js'; import { staticWorld } from '../shared/maps/index.js'; import { dist } from '../shared/math.js'; import { lineClear } from './validate.js';
const pick = (a) => a[randomInt(a.length)], yawOf = (q) => Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y)), ahead = (q) => ({ x: -2 * (q.x * q.z + q.w * q.y), y: 2 * (q.w * q.x - q.y * q.z), z: -(1 - 2 * (q.x * q.x + q.y * q.y)) });

// ---------------------------------------------------------------- which game
/** What most want to play; a tie is settled by chance. */
export const chosen = (votes) => { const t = Object.create(null); for (const g of votes) if (Object.hasOwn(GAMES, g)) t[g] = (t[g] || 0) + 1; const top = Math.max(0, ...Object.values(t)); return top ? pick(Object.keys(t).filter((g) => t[g] === top)) : 'hunt'; };
/** How somebody moves just now: a shapeshifter in disguise like whoever it looks like. */
export const formOf = (m) => (m.role === 'monster' && m.guise ? 'shifter' : m.role);
/** Everybody who is after the runners. */
export const hunters = (room) => room.all.filter((m) => m.role === 'monster' || m.role === 'infected');
const everybody = (room) => [...room.all, ...(room.dummies ? room.dummies.m.values() : [])];

// ---------------------------------------------------------------- infection
export function infect(room, o, by, now) {
  const own = room.members.has(o.slot); if (own) room._dropCell(o); o.role = 'infected'; o.turnedAt = now; if (own) { Object.assign(o.v, { role: ROLES.infected, roleName: 'infected' }); room.send(o, { t: 'role', role: 'infected' }); } if (by?.g) by.g.tags = (by.g.tags || 0) + 1;
  if (room.phase === 'explore') o.cureAt = now + 12000; /* only trying it out */ room.emit({ e: 'infect', slot: o.slot, by: by?.slot ?? -1, at: now, pos: o.body?.head.p || o.v?.pos }); room.sync();
}
/** A hand on somebody's head or chest is enough. Judged by where both were a moment ago, too: the one who reaches sees the other a little late. */
export function spread(room, now) {
  const all = everybody(room), sick = all.filter((m) => m.role === 'infected' && m.body && m.connected && now - (m.turnedAt || -1e9) > R.infect.turn * 1000); if (room.phase === 'explore') for (const m of all) if (m.role === 'infected' && m.cureAt && now > m.cureAt) { m.role = 'runner'; m.cureAt = 0; m.safeUntil = now + 5000; /* long enough to be seen well again */ if (room.members.has(m.slot)) { Object.assign(m.v, { role: ROLES.runner, roleName: 'runner' }); room.send(m, { t: 'role', role: 'runner' }); } room.sync(); } if (!room.hunting) return;
  for (const o of all) { if (o.role !== 'runner' || !o.alive || !o.connected || !o.body || o.held || now < (o.safeUntil || 0)) continue; for (const m of sick) { const p = o.body.head.p; if (dist(m.body.head.p, p) > 2.4) continue; let best = 9; for (const h of m.hist) if (now - h.t < 160) for (const k of h.body.hands) for (const g of o.hist) if (Math.abs(g.t - (h.t - 90)) < 60) { const q = g.body.head.p; best = Math.min(best, dist(k.p, q), dist(k.p, { x: q.x, y: q.y - 0.28, z: q.z })); } if (best < R.infect.reach && lineClear(room.mapId, m.body.head.p, p)) { infect(room, o, m, now); break; } } }
}

// ---------------------------------------------------------------- shapeshifter
const cardOf = (room, o) => (room.members.has(o.slot) ? { of: o.slot, name: o.profile.name, level: room.srv.level(o.profile), hush: room.srv.hush(o.profile), look: { ...o.profile.loadout } } : { of: o.slot, name: o.name, level: 1, hush: 1, look: { hat: 'none', ...o.look } });
export function disguise(room, m, as = m) { m.guise = cardOf(room, as); m.worn = m.guise; m.showUntil = 0; }
/** The next shape: everybody else's in turn, also of those who are gone, then its own. */
export function reshape(room, m, now) {
  if (room.game !== 'shifter' || m.role !== 'monster' || !m.guise || !m.body || now < (m.shapeAt || 0)) return; m.shapeAt = now + R.shift.again * 1000; const l = [m, ...room.all.filter((q) => q !== m), ...(room.dummies ? room.dummies.m.values() : [])], k = l.findIndex((q) => q.slot === m.guise.of); disguise(room, m, l[(k + 1) % l.length]); room.emit({ e: 'shift', st: 'as', slot: m.slot, pos: m.body.head.p }); room.send(m, { t: 'shape', name: m.guise.name, own: m.guise.of === m.slot }); room.sync();
}
/** A place for something twice the size to stand, here or a step away. */
const fits = (id, p) => { const w = staticWorld(id), g = w.sphereCast(p, 0.12, { x: 0, y: -2, z: 0 }), y = (g ? p.y - 2 * g.t - 0.12 : p.y - 0.5) + 1.02, ok = (q) => w.inBounds(q) && w.distance(q, 1, MASK_MONSTER) > 0.385 && !w.sphereCast(p, 0.1, { x: q.x - p.x, y: q.y - p.y, z: q.z - p.z }, MASK_MONSTER); for (const r of [0, 0.35, 0.7]) for (let a = 0; a < (r ? 8 : 1); a++) { const q = { x: p.x + r * Math.cos(a * 0.785), y, z: p.z + r * Math.sin(a * 0.785) }; if (ok(q)) return q; } return null; };
/** Out of its skin, or back into one. */
export function morph(room, m, now) {
  if (m.role !== 'monster' || !m.body || m.holding || m.lick || !room.hunting) return; const p = m.body.head.p, yaw = yawOf(m.body.head.q);
  if (m.guise) { if (now < (m.showAt || 0)) return; const q = fits(room.mapId, p); if (!q) return room.send(m, { t: 'note', m: 'There is no room for that here' }); const was = m.guise; m.guise = null; m.showUntil = now + R.shift.show * 1000; room.emit({ e: 'shift', st: 'out', slot: m.slot, at: now, pos: p, yaw, look: was.look, name: was.name, until: m.showUntil }); room.spawn(m, { ...q, yaw }); room.sync(); return; }
  hide(room, m, now);
}
export function hide(room, m, now) { const p = m.body?.head.p || m.v.pos, yaw = m.body ? yawOf(m.body.head.q) : 0; room._letGo(m); m.guise = m.worn; m.showUntil = 0; m.showAt = now + R.shift.cooldown * 1000; room.emit({ e: 'shift', st: 'in', slot: m.slot, pos: p }); const w = staticWorld(room.mapId), g = w.sphereCast(p, 0.12, { x: 0, y: -3, z: 0 }); room.spawn(m, { x: p.x, y: g ? p.y - 3 * g.t - 0.12 + 0.52 : p.y, z: p.z, yaw }); room.send(m, { t: 'shape', name: m.guise.name, own: m.guise.of === m.slot, ready: m.showAt }); room.sync(); }
/** What others are told about somebody: of a shapeshifter in disguise, only the disguise. */
export const masked = (m, card, to) => (!m.guise || m.role !== 'monster' ? card : { ...card, name: m.guise.name, level: m.guise.level, hush: m.guise.hush, look: m.guise.look, role: to === m ? 'shifter' : 'runner', alive: true });

// ---------------------------------------------------------------- what they can do
/** The button. Which power that is depends on the body it has. */
export function power(room, m, now) {
  if (!room.hunting || m.role !== 'monster') return; if (room.game === 'shifter') return morph(room, m, now); const k = powersOf(m.profile.loadout)[0], A = R[k === 'rush' ? 'ability' : k]; if (now < (m.readyAt || 0)) return;
  if (k === 'tongue') return lick(room, m, now); m.readyAt = now + A.cooldown * 1000; if (k === 'rush') m.boostUntil = m.v.boostUntil = now + A.duration * 1000 + 250; room.emit({ e: 'ability', k, slot: m.slot, until: now + A.duration * 1000, ready: m.readyAt });
}
/** Out goes the tongue, at whoever it is looking at. */
export function lick(room, m, now) {
  if (m.lick || m.holding || !m.body) return; const T = R.tongue, eye = m.body.head.p, f = ahead(m.body.head.q); let best = null, bs = T.aim;
  for (const o of everybody(room)) { if (o.role !== 'runner' || !o.alive || !o.connected || !o.body || o.held) continue; for (const h of [...o.hist.filter((q) => now - q.t < 260), { body: o.body }]) { const p = h.body.head.p, d = { x: p.x - eye.x, y: p.y - 0.15 - eye.y, z: p.z - eye.z }, l = Math.hypot(d.x, d.y, d.z); if (l > T.reach || l < 0.6) continue; const a = Math.acos(Math.max(-1, Math.min(1, (d.x * f.x + d.y * f.y + d.z * f.z) / l))) + l * 0.004; if (a < bs && lineClear(room.mapId, eye, o.body.head.p)) { bs = a; best = o; } } }
  if (!best) { m.readyAt = now + T.miss * 1000; const w = staticWorld(room.mapId), D = { x: f.x * T.reach, y: f.y * T.reach, z: f.z * T.reach }, h = w.sphereCast(eye, 0.06, D), k = h ? h.t : 1; return room.emit({ e: 'lick', st: 'miss', by: m.slot, at: now, to: { x: eye.x + D.x * k, y: eye.y + D.y * k, z: eye.z + D.z * k }, ready: m.readyAt }); }
  const o = best; if (room.members.has(o.slot)) room._dropCell(o); m.readyAt = now + (T.hold + T.cooldown) * 1000; m.lick = o; o.held = { by: m, hand: 2, at: now, from: { ...o.body.head.p }, until: now + T.hold * 1000 }; room.emit({ e: 'lick', st: 'hit', slot: o.slot, by: m.slot, at: now, until: o.held.until, from: o.held.from, ready: m.readyAt }); room.sync();
}
/** Where the tongue has them by now. */
export const reeled = (o, now) => tongueHead(o.held.by.body.head.p, yawOf(o.held.by.body.head.q), o.held.from, (now - o.held.at) / 1000);
export function unlick(room, m, taken = false) { const o = m.lick; if (!o) return; m.lick = null; room.emit({ e: 'lick', st: 'end', slot: o.slot, by: m.slot }); if (!taken && o.held?.by === m) room._setDown(o, m, o.body.head.p); }
/** Every tick: what has run its course. */
export function tickPowers(room, now) { for (const m of room.all) { const o = m.lick; if (o) { if (!o.alive || o.held?.by !== m || !m.body || m.role !== 'monster') { m.lick = null; if (o.held?.by === m) o.held = null; } else if (now >= o.held.until) unlick(room, m); else if (o.body) room._carry(o, o.body); } if (room.game === 'shifter' && m.role === 'monster' && !m.guise && now > m.showUntil && !m.holding) hide(room, m, now); } }
