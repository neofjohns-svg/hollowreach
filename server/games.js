// The other ways to play, and what each kind of monster can do. Room calls these; everything they decide, they decide here on the server.
// Infection: whoever the monster kills comes back as another one. So it goes on until nobody is left, or time runs out.
// Shapeshifter: the monster walks about as one of the runners, as anybody it likes, until it shows what it is.
import { randomInt } from 'node:crypto'; import { RULES as R, GAMES, powersOf, tongueHead } from '../shared/rules.js'; import { MASK_MONSTER } from '../shared/collision.js'; import { staticWorld } from '../shared/maps/index.js'; import { dist } from '../shared/math.js'; import { lineClear } from './validate.js'; import { scream } from './choir.js';
const pick = (a) => a[randomInt(a.length)], yawOf = (q) => Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y)), ahead = (q) => ({ x: -2 * (q.x * q.z + q.w * q.y), y: 2 * (q.w * q.x - q.y * q.z), z: -(1 - 2 * (q.x * q.x + q.y * q.y)) });

// ---------------------------------------------------------------- which game
/** What most want to play; a tie is settled by chance. */
export const chosen = (votes) => { const t = Object.create(null); for (const g of votes) if (Object.hasOwn(GAMES, g)) t[g] = (t[g] || 0) + 1; const top = Math.max(0, ...Object.values(t)); return top ? pick(Object.keys(t).filter((g) => t[g] === top)) : 'hunt'; };
/** How somebody moves just now: a shapeshifter in disguise like whoever it looks like. */
export const formOf = (m) => (m.role === 'monster' && m.guise ? 'shifter' : m.role);
/** Everybody who is after the runners. */
export const hunters = (room) => room.all.filter((m) => m.role === 'monster');
const everybody = (room) => [...room.all, ...(room.dummies ? room.dummies.m.values() : [])];

// ---------------------------------------------------------------- infection
/** Where a new monster comes up: in a lair, or anywhere else there is room for it, but not next to anybody still alive. */
export const den = (room) => {
  const M = room.map, live = room.runnersAlive().map((m) => m.body?.head.p || m.v.pos), off = (p) => Math.min(99, ...live.map((q) => dist(p, q))), clear = (l) => l.filter((p) => off(p) > R.rise.clear); const lairs = clear(M.monsterSpawns); if (lairs.length) return pick(lairs);
  const rest = clear(M.spawns.map((p) => { const q = fits(room.mapId, p); return q && { ...q, yaw: p.yaw || 0 }; }).filter(Boolean)); return rest.length ? pick(rest) : [...M.monsterSpawns].sort((a, b) => off(b) - off(a))[0];
};
/** Whoever was killed is back, as one of them: a whole monster, in the skin they have chosen, with what it can do. */
export function rise(room, m, now) {
  room._letGo(m); const at = den(room); Object.assign(m, { role: 'monster', alive: true, turned: true, guise: null, worn: null, readyAt: 0, grabAt: 0, boostUntil: 0, lair: { ...at }, mimicAt: now + R.mimic.first * 1000 * (room.srv.fast || 1) }); room.spawn(m, at);
  room.emit({ e: 'rise', slot: m.slot, pos: { x: at.x, y: at.y, z: at.z } }); if (powersOf(m.profile.loadout).includes('mimic')) room.send(m, { t: 'mimic', st: 'soon', ready: m.mimicAt }); room.sync();
}
/** Killed, and not back yet. */
export const risers = (room) => room.all.filter((m) => m.role === 'ghost' && !m.out);
/** Every tick. The dead get up again, as long as there is anybody left to hunt; and if every monster has gone, one of the others takes its place. */
export function plague(room, now) {
  const left = room.runnersAlive(), on = left.filter((m) => m.connected); if (!left.length) return; for (const m of risers(room)) if (m.connected && now >= m.benchAt) rise(room, m, now);
  if (on.length > 1 && ![...hunters(room), ...risers(room)].some((m) => m.connected)) { const m = pick(on); m.was0 = 'monster'; rise(room, m, now); }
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
  if (!room.hunting || m.role !== 'monster') return; if (room.game === 'shifter') return morph(room, m, now); const k = powersOf(m.profile.loadout, room.game)[0]; if (!k) return; const A = R[k === 'rush' ? 'ability' : k]; if (now < (m.readyAt || 0)) return;
  if (k === 'tongue') return lick(room, m, now); if (k === 'scream') return scream(room, m, now); m.readyAt = now + A.cooldown * 1000; if (k === 'rush') m.boostUntil = m.v.boostUntil = now + A.duration * 1000 + 250; room.emit({ e: 'ability', k, slot: m.slot, until: now + A.duration * 1000, ready: m.readyAt });
}
/** Out goes the tongue: straight ahead, to where it was looking just then, as far as it goes or up to the nearest wall. It looks for nobody. Whether it meets somebody on the way is seen as it flies, see fly. */
export function lick(room, m, now) {
  if (m.lick || m.shot || m.holding || !m.body) return; const T = R.tongue, eye = m.body.head.p, f = ahead(m.body.head.q), w = staticWorld(room.mapId), D = { x: f.x * T.reach, y: f.y * T.reach, z: f.z * T.reach }, h = w.sphereCast(eye, 0.06, D); let l = T.reach * (h ? h.t : 1);
  if (room.doorTest) room.doorState.forEach((s, i) => { if (s.open) return; for (let d = 0.2; d < l; d += 0.2) if (room.doorTest(i, eye, { x: eye.x + f.x * d, y: eye.y + f.y * d, z: eye.z + f.z * d })) l = d - 0.2; }); // a closed door is a wall
  m.shot = { at: now, from: { x: eye.x, y: eye.y, z: eye.z }, f, l, d: 0 }; m.readyAt = now + (l / T.fast + T.miss) * 1000; room.emit({ e: 'lick', st: 'out', by: m.slot, at: now, to: { x: eye.x + f.x * l, y: eye.y + f.y * l, z: eye.z + f.z * l }, l, ready: m.readyAt });
}
/** Does the stretch from a to b go past a body, from the head down to the belly, closely enough, and with nothing in between? */
const graze = (map, h, a, b) => { for (const y of [0.02, -0.18, -0.38]) { const p = { x: h.x, y: h.y + y, z: h.z }, d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }, n = d.x * d.x + d.y * d.y + d.z * d.z || 1e-9, k = Math.max(0, Math.min(1, ((p.x - a.x) * d.x + (p.y - a.y) * d.y + (p.z - a.z) * d.z) / n)); const c = { x: a.x + d.x * k, y: a.y + d.y * k, z: a.z + d.z * k }, off = dist(p, c); if (off <= R.tongue.wide && (off < 0.06 || lineClear(map, c, p))) return true; } return false; };
function fly(room, m, now) {
  const s = m.shot, T = R.tongue, at = (d) => ({ x: s.from.x + s.f.x * d, y: s.from.y + s.f.y * d, z: s.from.z + s.f.z * d }), to = Math.min(s.l, ((now - s.at) / 1000) * T.fast), a = at(s.d), b = at(to); s.d = to; let hit = null, bd = 99;
  for (const o of everybody(room)) { if (o.role !== 'runner' || !o.alive || !o.connected || !o.body || o.held || now < (o.safe || 0)) continue; const was = o.hist.findLast((h) => now - h.t >= 110)?.body || o.body; /* where they are, or where whoever shoots still sees them */ if (!graze(room.mapId, o.body.head.p, a, b) && !graze(room.mapId, was.head.p, a, b)) continue; const d = dist(o.body.head.p, s.from); if (d < bd) { bd = d; hit = o; } }
  if (hit) { const o = hit; m.shot = null; if (room.members.has(o.slot)) room._dropCell(o); m.readyAt = now + (T.hold + T.cooldown) * 1000; m.lick = o; o.held = { by: m, hand: 2, at: now, from: { ...o.body.head.p }, until: now + T.hold * 1000 }; room.emit({ e: 'lick', st: 'hit', slot: o.slot, by: m.slot, at: now, until: o.held.until, from: o.held.from, ready: m.readyAt }); room.sync(); return; }
  if (to >= s.l) { m.shot = null; room.emit({ e: 'lick', st: 'miss', by: m.slot, at: now, ready: m.readyAt }); }
}
/** Where the tongue has them by now. */
export const reeled = (o, now) => tongueHead(o.held.by.body.head.p, yawOf(o.held.by.body.head.q), o.held.from, (now - o.held.at) / 1000);
export function unlick(room, m, taken = false) { const o = m.lick; if (!o) return; m.lick = null; room.emit({ e: 'lick', st: 'end', slot: o.slot, by: m.slot }); if (!taken && o.held?.by === m) room._setDown(o, m, o.body.head.p); }
/** Every tick: what has run its course. */
export function tickPowers(room, now) { for (const m of room.all) { if (m.shot) { if (m.role !== 'monster' || !m.body || !m.connected || m.holding) { m.shot = null; room.emit({ e: 'lick', st: 'miss', by: m.slot, at: now, ready: m.readyAt }); } else fly(room, m, now); } const o = m.lick; if (o) { if (!o.alive || o.held?.by !== m || !m.body || m.role !== 'monster') { m.lick = null; if (o.held?.by === m) o.held = null; } else if (now >= o.held.until) unlick(room, m); else if (o.body) room._carry(o, o.body); } if (room.game === 'shifter' && m.role === 'monster' && !m.guise && now > m.showUntil && !m.holding) hide(room, m, now); } }
