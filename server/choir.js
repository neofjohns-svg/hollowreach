// Choir. A: it screams, and whoever pushes themselves along meanwhile leaves images of themselves in the air, which only it can see. B: once per scream it comes up out of one of them. All of it is decided here; the headsets only show it.
import { RULES as R } from '../shared/rules.js'; import { MASK_MONSTER } from '../shared/collision.js'; import { staticWorld } from '../shared/maps/index.js'; import { dist } from '../shared/math.js'; import { F_LTOUCH, F_RTOUCH } from '../shared/protocol.js'; import { Nav } from '../shared/nav.js';
const S = R.scream, LIFE = (S.stay + S.fade) * 1000, r3 = (v) => Math.round(v * 1000) / 1000, flat = (b) => [b.head, ...b.hands].flatMap((h) => [h.p.x, h.p.y, h.p.z, h.q.x, h.q.y, h.q.z, h.q.w]).map(r3), yawOf = (q) => Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y));
const everybody = (room) => [...room.all, ...(room.dummies ? room.dummies.m.values() : [])];
/** Is anybody screaming just now? */
export const screaming = (room, now = room.now) => room.all.some((m) => m.scream && now < m.scream.until);

export function scream(room, m, now) {
  if (m.scream || m.encore || !m.body) return; const until = now + S.duration * 1000; m.scream = { at: now, until, used: false, l: [], of: new Map() }; m.readyAt = until + S.cooldown * 1000; room.emit({ e: 'scream', st: 'on', slot: m.slot, at: now, until, ready: m.readyAt, pos: { ...m.body.head.p } });
}
/** Over before its time: dead, gone, or the round is. */
export function silence(room, m) { if (m.scream && room.now < m.scream.until) room.emit({ e: 'scream', st: 'off', slot: m.slot }); if (m.encore) room.emit({ e: 'encore', st: 'off', slot: m.slot }); m.scream = m.encore = null; }

/** How fast somebody has been getting along, in m/s, and which way: over the last third of a second, so that a nod or a glance over the shoulder comes to nothing. */
export function pace(o, now) { const h = o.hist, b = o.body.head.p; let a = null; for (let i = h.length - 1; i >= 0; i--) { a = h[i]; if (now - a.t >= S.over * 1000) break; } const t = a ? (now - a.t) / 1000 : 0; if (t < S.over * 0.6) return { v: 0 }; const p = a.body.head.p, d = { x: b.x - p.x, y: b.y - p.y, z: b.z - p.z }; return { v: Math.hypot(d.x, d.y, d.z) / t, d, p }; }
/** Has this one just now earned another image? They have to have pushed off something with a hand, to be on the move, and to have got away from where they last were still. */
function trace(m, o, now, crowd) {
  const s = m.scream, q = s.of.get(o.slot) || { still: null, push: -1e9, at: -1e9, p: null }; s.of.set(o.slot, q); const { v, d, p } = pace(o, now), P = o.body.head.p; q.still ??= { ...(p || P) };
  if (o.conn === undefined ? v > S.slow : o.flags & (F_LTOUCH | F_RTOUCH)) q.push = now; if (v < S.slow * 0.6) q.still = { ...P }; if (v < S.slow || now - q.push > S.push * 1000 || dist(P, q.still) < S.start) return null;
  if ((q.p && dist(P, q.p) < S.gap) || now - q.at < Math.max(S.every * 1000, (crowd * LIFE) / S.most)) return null; q.p = { ...P }; q.at = now; return { at: now, slot: o.slot, k: r3(Math.max(0.12, Math.min(1, (v - S.slow) / (S.fast - S.slow)))), p: { ...P }, yaw: Math.hypot(d.x, d.z) > 0.1 ? Math.atan2(-d.x, -d.z) : yawOf(o.body.head.q) };
}

// ---------------------------------------------------------------- encore
const navs = {}, OPEN = 700; // that many half-metre cells it can get about in: more than any nook a runner fits into and it does not
/** Can it get away from q, or is that a hole only somebody small gets in and out of? shut: cells already known to lead nowhere. */
function open(id, q, shut) {
  const w = staticWorld(id), n = (navs[id] ??= new Nav(w, { radius: 0.36, reach: 3, mask: MASK_MONSTER })), c = [q.x, q.y, q.z].map((v, i) => Math.round((v - n.o[i]) / n.step)), near = []; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let d = -1; d < 2; d++) { const x = c[0] + a, y = c[1] + b, z = c[2] + d; if (x < 0 || y < 0 || z < 0 || x >= n.n[0] || y >= n.n[1] || z >= n.n[2]) continue; const i = n.idx(x, y, z), p = n.at(i); near.push([dist(p, q), i, p]); }
  near.sort((a, b) => a[0] - b[0]); const s = near.find(([, i, p]) => n.ok(i) && !w.sphereCast(q, 0.3, { x: p.x - q.x, y: p.y - q.y, z: p.z - q.z }, MASK_MONSTER)); if (!s || shut.has(s[1])) return false; const seen = new Set([s[1]]), l = [s[1]]; for (let h = 0; h < l.length; h++) { if (l.length >= OPEN) return true; for (const j of n.neighbours(l[h])) if (!seen.has(j) && n.ok(j)) { seen.add(j); l.push(j); } } for (const i of l) shut.add(i); return false;
}
/** Where there is room for a body twice the size, at or close to p; never through a wall from it, never where there is nothing underneath. Null if there is none. */
export function landing(id, p) {
  const w = staticWorld(id), g = w.sphereCast(p, 0.12, { x: 0, y: -40, z: 0 }, MASK_MONSTER); if (!g || !w.inBounds(p)) return null; const shut = new Set(), drop = 40 * g.t + 0.12, low = drop < 2.2 ? p.y - drop + 1.02 : p.y;
  for (const y of [low, low + 0.25, p.y + 0.1, ...[0.35, 0.7, 1.1, 1.5].map((d) => p.y - d).filter((v) => v > p.y - drop + 1.02) /* right under a ceiling */]) for (const r of [0, 0.35, 0.7, 1.1, 1.6, R.encore.room]) for (let a = 0; a < (r ? 12 : 1); a++) {
    const q = { x: p.x + r * Math.cos(a * 0.5236), y, z: p.z + r * Math.sin(a * 0.5236) }; if (!w.inBounds(q, 0.1) || w.distance(q, 1, MASK_MONSTER) < 0.385) continue; const up = { x: p.x, y: Math.max(p.y, Math.min(y, p.y + 0.6)), z: p.z }; if (w.sphereCast(p, 0.08, { x: 0, y: up.y - p.y, z: 0 }, MASK_MONSTER) || w.sphereCast(up, 0.1, { x: q.x - up.x, y: q.y - up.y, z: q.z - up.z }, MASK_MONSTER)) continue;
    const f = w.sphereCast(q, 0.2, { x: 0, y: -40, z: 0 }, MASK_MONSTER); if (!f) continue; const floor = q.y - 40 * f.t - 0.2; if (open(id, q, shut)) return { ...q, floor };
  } return null;
}
/** Into that one. From here on it is settled, whether the image fades or not. */
export function encore(room, m, id, now) {
  const s = m.scream; if (!s || s.used || m.encore || m.role !== 'monster' || m.guise || !m.body || !room.hunting || !Number.isInteger(id)) return; const i = s.l.find((q) => q.id === id); if (!i || now - i.at > LIFE + R.encore.late * 1000) return room.send(m, { t: 'encore', st: 'gone' });
  const at = landing(room.mapId, i.p); if (!at) return room.send(m, { t: 'encore', st: 'no' }); s.used = true; m.encore = { ...at, yaw: i.yaw, until: now + R.encore.warn * 1000 }; room.emit({ e: 'encore', st: 'warn', slot: m.slot, id, pos: { x: at.x, y: at.y, z: at.z }, floor: at.floor, at: now, until: m.encore.until });
}
function emerge(room, m, now) {
  const { x, y, z, yaw, floor } = m.encore, pos = { x, y, z }, was = m.body.head.p, by = { x: x - was.x, y: y - was.y, z: z - was.z }, go = (h) => ({ p: { x: h.p.x + by.x, y: h.p.y + by.y, z: h.p.z + by.z }, q: h.q }), from = { ...was }; m.encore = null; room._letGo(m);
  m.epoch = (m.epoch + 1) & 255; m.v.reset(pos, now); m.body = { head: go(m.body.head), hands: m.body.hands.map(go) }; m.hist.length = 0; m.hist.push({ t: now, body: m.body }); m.grabAt = now; room.send(m, { t: 'correct', pos, yaw, epoch: m.epoch, why: 'encore' }); room.emit({ e: 'encore', st: 'out', slot: m.slot, from, pos, floor, at: now });
}
/** Every tick: who leaves an image, which have faded, and who comes up out of one. */
export function tickChoir(room, now) {
  for (const m of room.all) {
    if (!m.scream && !m.encore) continue; if (m.role !== 'monster' || !m.connected || !m.body || !room.hunting) { silence(room, m); continue; } if (m.encore && now >= m.encore.until) emerge(room, m, now);
    const s = m.scream; if (!s) continue; while (s.l.length && now - s.l[0].at > LIFE + R.encore.late * 1000) s.l.shift(); if (now >= s.until) { if (!s.l.length) m.scream = null; continue; }
    let crowd = 1; for (const q of s.of.values()) if (now - q.at < 1200) crowd++; for (const o of everybody(room)) { if (o.role !== 'runner' || !o.alive || !o.connected || !o.body || o.held) { s.of.delete(o.slot); continue; } const i = trace(m, o, now, crowd); if (!i) continue; i.id = room.images = (room.images || 0) + 1; s.l.push(i); room.send(m, { t: 'image', id: i.id, slot: o.slot, at: now, k: i.k, gone: o.gone || undefined, b: flat(o.body) }); }
  }
}
