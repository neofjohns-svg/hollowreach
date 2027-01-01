// The monster's fist. One blow and a runner is out cold for a while: they fall, lie there, and can do nothing until it is over. It may knock out as many as it gets to, but there is only ever one of them in its hands.
// The headset says that it struck, and whom; whether that fist was where it says and fast enough is looked up in where it has been.
import { RULES } from '../shared/rules.js'; import { near } from '../shared/math.js'; import { lineClear } from './validate.js';
const P = RULES.punch, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** Is this one out cold? */
export const out = (o, now) => now < (o.ko || 0);
/** Somebody the monster could knock out now: on their own hands, not in anybody's, and not only just on their feet again. */
const open = (o, now) => !!o && o.role === 'runner' && o.alive && o.connected && !o.held && now >= (o.guard || 0) && now >= (o.safe || 0) && o.hist.length > 0;
export function punch(room, m, d) {
  const now = room.now, o = room.target(d.slot), k = d.hand ? 1 : 0; if (!P.games.includes(room.game) || !room.hunting || m.role !== 'monster' || m.guise || !m.body || now - (m.punchAt ?? -1e9) < P.again * 1000 || m.holding?.held.hand === k || o === m || !open(o, now)) return false;
  const at = clamp(Number(d.time) || now, now - 450, now); let th = o.hist[0]; for (const h of o.hist) if (Math.abs(h.t - at) < Math.abs(th.t - at)) th = h; const T = th.body.head.p;
  let fast = 0, by = 9, v = { x: 0, y: 0, z: 0 }, hit = null; for (let i = 1; i < m.hist.length; i++) { const a = m.hist[i - 1], b = m.hist[i], s = (b.t - a.t) / 1000; if (now - b.t > 340 || s < 0.008) continue; const p = a.body.hands[k].p, q = b.body.hands[k].p, H = a.body.head.p, J = b.body.head.p, w = Math.hypot(q.x - p.x - J.x + H.x, q.y - p.y - J.y + H.y, q.z - p.z - J.z + H.z) / s; if (w > fast) { fast = w; v = { x: (q.x - p.x) / s, y: (q.y - p.y) / s, z: (q.z - p.z) / s }; } const c = near(p, q, T); if (c < by) { by = c; hit = q; } }
  if (fast < P.speed * 0.6 || by > P.reach + 0.25 || !(lineClear(room.mapId, m.body.head.p, T) || lineClear(room.mapId, m.body.head.p, { x: T.x, y: T.y - 0.25, z: T.z }))) { room.srv.stats.punchRejected = (room.srv.stats.punchRejected || 0) + 1; return false; }
  m.punchAt = now; const l = Math.hypot(v.x, v.y, v.z) || 1, f = clamp(l * 0.55, 3.5, 6.5) / l; floor(room, o, m, { x: v.x * f, y: clamp(v.y * f, 0.4, 3), z: v.z * f }, clamp((hit.y - T.y + 0.45) / 0.5, 0, 1)); return true;
}
/** Down they go. vel: how they are thrown (m/s); high 0..1: struck at the belly or at the head. */
export function floor(room, o, m, vel, high = 1) {
  const now = room.now; o.ko = now + P.out * 1000; o.koAt = now; o.koPos = null; o.guard = o.ko + P.up * 1000; if (room.members.has(o.slot)) room._dropCell(o); else room.dummies.knock(o, vel, high); room.emit({ e: 'punch', slot: o.slot, by: m ? m.slot : -1, vel, high: +high.toFixed(2), ms: P.out * 1000 });
}
/** Whoever is out cold does not get anywhere: once they have come to rest, that is where they are. */
export const strays = (m, p, now) => { if (!out(m, now) || now - m.koAt < 2600) return false; m.koPos ??= { ...p }; return Math.hypot(p.x - m.koPos.x, p.z - m.koPos.z) > 4; };
