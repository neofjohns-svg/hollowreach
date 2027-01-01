// Flee the Monkey: where the computers stand and which two exits count. Nothing here changes during a round; what does is on the server (server/flee.js).
import { RULES } from './rules.js'; import { MASK_RUNNER } from './collision.js';
const F = RULES.flee;
/** Which way a computer at r faces: to where there is most room, for three people side by side. w: the static world. { yaw, room 0..1 } */
export function facing(w, r) { let b = { yaw: 0, room: -1 }; for (let k = 0; k < 24; k++) { const a = k * 0.2618, f = { x: -Math.sin(a), z: -Math.cos(a) }, s = { x: Math.cos(a), z: -Math.sin(a) }; let c = 1; for (const o of [0, 0.55, -0.55]) { const h = w.sphereCast({ x: r.x + f.x * 0.35 + s.x * o * 0.6, y: r.y - 0.38, z: r.z + f.z * 0.35 + s.z * o * 0.6 }, 0.22, { x: f.x * 1.5 + s.x * o * 0.5, y: 0, z: f.z * 1.5 + s.z * o * 0.5 }, MASK_RUNNER); c = Math.min(c, h ? h.t : 1); } { const o = { x: r.x + f.x * 0.95, y: r.y - 0.23, z: r.z + f.z * 0.95 }; if (w.distance(o, 1, MASK_RUNNER) < 0.2 || w.sphereCast(o, 0.05, { x: -f.x * 0.53, y: -0.1, z: -f.z * 0.53 }, MASK_RUNNER)) c = 0; } /* and from where one stands a hand can get to the keys */ for (const [k, o] of [[0.95, 0], [0.85, -0.5], [0.85, 0.5]]) if (c > 0 && !w.sphereCast({ x: r.x + f.x * k + s.x * o, y: r.y - 0.38, z: r.z + f.z * k + s.z * o }, 0.1, { x: 0, y: -0.8, z: 0 }, MASK_RUNNER)) c = o ? Math.min(c, 0.62) : 0; /* with a floor to stand on, not over the edge of something */ if (c > b.room + 0.001) b = { yaw: +a.toFixed(4), room: c }; } return b; }
/** Every place on a map where a computer can stand: on the floor, facing the room. */
export const desks = (map, w) => map.relays.map((r, i) => ({ i, x: r.x, y: r.y - 0.98, z: r.z, ...facing(w, r) })).filter((d) => d.room > 0.6);
/** How far apart two computers are, for somebody who has to go from one to the other: a floor up or down counts double. */
export const apart = (p, q) => Math.hypot(p.x - q.x, (p.y - q.y) * 2, p.z - q.z);
/** n of them, spread out: each as far as can be from those there are already, tried from many beginnings, and one of the best sets is taken. Never quite the same one. rnd(k): a whole number below k. */
export function spread(l, n, rnd) {
  const sets = []; for (let t = 0; t < 40; t++) { const left = [...l], out = [left.splice(rnd(left.length), 1)[0]]; while (out.length < n && left.length) { const far = left.map((p) => Math.min(...out.map((q) => apart(p, q)))), top = Math.max(...far), good = far.map((d, i) => [d, i]).filter(([d]) => d > top * 0.86); out.push(left.splice(good[rnd(good.length)][1], 1)[0]); } sets.push([Math.min(...out.flatMap((p, i) => out.slice(i + 1).map((q) => apart(p, q)))), out]); }
  sets.sort((a, b) => b[0] - a[0]); return sets[rnd(6)][1];
}
/** Where freeze pods can stand: where computers can, if there is room for something rounder and taller. */
export const podSpots = (l, w) => l.map((d) => ({ ...d, x: d.x - Math.sin(d.yaw) * 0.12, z: d.z - Math.cos(d.yaw) * 0.12 })).filter((d) => [0.65, 1.2, 1.75].every((h) => w.distance({ x: d.x, y: d.y + h, z: d.z }, 1) > 0.5) && w.distance(podFront(d), 1) > 0.2 && !!w.sphereCast(podFront(d), 0.1, { x: 0, y: -1.1, z: 0 }));
/** In a pod: where somebody's head is; where its handle is; and where they stand once they are out. */
export const podHead = (p) => ({ x: p.x, y: p.y + F.pods.head, z: p.z });
export const podGrip = (p) => { const [a, b, h] = F.pods.grip, s = Math.sin(p.yaw), c = Math.cos(p.yaw); return { x: p.x - s * a + c * b, y: p.y + h, z: p.z - c * a - s * b }; };
/** Arms in a tube: no hand gets further than the glass, or through the floor or the lid. */
export const inTube = (p, h) => { const x = h.x - p.x, z = h.z - p.z, l = Math.hypot(x, z), k = l > 0.49 ? 0.49 / l : 1; return { x: p.x + x * k, y: Math.max(p.y + 0.2, Math.min(p.y + 1.84, h.y)), z: p.z + z * k }; };
/** What somebody does in there who is nobody's headset (the dummies): hammers on the glass, then holds on to themselves and shakes, and at last a hand against the glass, and no more. cold 0..1; t in seconds. Two hands, each { p, q }. */
export function podArms(p, cold, t) {
  const H = podHead(p), s = Math.sin(p.yaw), c = Math.cos(p.yaw), S = (a, b, v) => { const u = Math.max(0, Math.min(1, (v - a) / (b - a))); return u * u * (3 - 2 * u); }, hug = S(0.2, 0.32, cold) * (1 - S(0.84, 0.95, cold)), end = S(0.84, 0.95, cold), beat = 1 - hug - end;
  return [-1, 1].map((i) => { const hit = Math.max(0, Math.sin(t * 7.4 + (i > 0 ? Math.PI : 0))) ** 3, A = [i * 0.15, 0.08 + 0.05 * hit, 0.3 + 0.2 * hit], G = [-i * 0.13, -0.27 - 0.05 * i, 0.19], E = i > 0 ? [0.13, 0.02, 0.5] : [-0.17, -0.34, 0.26], [x, y, f] = [0, 1, 2].map((k) => A[k] * beat + G[k] * hug + E[k] * end), up = (1.15 * beat + 0.5 * hug + 1.45 * end) / 2, a = p.yaw / 2; return { p: inTube(p, { x: H.x + c * x - s * f, y: H.y + y, z: H.z - s * x - c * f }), q: { x: Math.cos(a) * Math.sin(up), y: Math.sin(a) * Math.cos(up), z: -Math.sin(a) * Math.sin(up), w: Math.cos(a) * Math.cos(up) } }; });
}
export const podFront = (p, k = 1.2) => ({ x: p.x - Math.sin(p.yaw) * k, y: p.y + 0.75, z: p.z - Math.cos(p.yaw) * k });
/** Can a hand get there from in front of the door? */
export const seen = (w, e, way, p) => { const x = e.axis === 'x', c = { x: e.x + (x ? 0 : way * 1.6), y: e.y - 0.2, z: e.z + (x ? way * 1.6 : 0) }, q = { x: p.x + (x ? 0 : way * 0.16), y: p.y, z: p.z + (x ? way * 0.16 : 0) }; return w.distance(q, 1) > 0.1 && !w.sphereCast(c, 0.05, { x: q.x - c.x, y: q.y - c.y, z: q.z - c.z }); };
/** The two exits farthest from each other, and for each which side one comes from (way: 1 or -1, along x or z) and where its two panels are. */
export function exitsOf(map, w) {
  const E = map.exits; let best = [0, 0, 1]; for (let i = 0; i < E.length; i++) for (let j = i + 1; j < E.length; j++) { const d = Math.hypot(E[i].x - E[j].x, E[i].z - E[j].z); if (d > best[0]) best = [d, i, j]; }
  return best.slice(1).map((i) => { const e = E[i], x = e.axis === 'x', free = (s) => { const h = w.sphereCast({ x: e.x + (x ? 0 : s * 0.5), y: e.y, z: e.z + (x ? s * 0.5 : 0) }, 0.25, { x: x ? 0 : s * 12, y: 0, z: x ? s * 12 : 0 }); return h ? h.t : 1; }, way = free(1) >= free(-1) ? 1 : -1; return { i, x: e.x, y: e.y - 1, z: e.z, axis: e.axis, way, pads: [-1, 1].map((s) => ({ x: e.x + (x ? s * 1.5 : way * 0.24), y: e.y - 1 + F.padUp, z: e.z + (x ? way * 0.24 : s * 1.5) })).filter((p) => seen(w, e, way, p)) }; });
}
/** The middle of a computer's keyboard. */
export const keysOf = (d) => ({ x: d.x - Math.sin(d.yaw) * F.keys[0], y: d.y + F.keys[1], z: d.z - Math.cos(d.yaw) * F.keys[0] });
/** The circle that comes up at a computer that is p (0..1) done: how long the needle takes to go round (s), and how much of it is white. */
export const circleAt = (p) => { const { spin, white } = F.check, k = Math.max(0, Math.min(1, p)); return { spin: +(spin[0] + (spin[1] - spin[0]) * k).toFixed(3), white: +(white[0] + (white[1] - white[0]) * k).toFixed(4) }; };
/** How much of the circle the needle has been round, 0..1 and on. now: server time. */
export const needle = (c, now) => (now - c.at) / 1000 / c.spin;
/** Is that in the white? */
export const inWhite = (c, u) => u >= c.from - 0.008 && u <= c.from + c.white + 0.008;
