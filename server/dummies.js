// Practice dummies for trying the monster out alone: they wander, run from it, can be grabbed, thrown and torn apart, and come back.
import { Ragdoll } from '../shared/ragdoll.js'; import { randomInt } from 'node:crypto'; import { staticWorld, getMap } from '../shared/maps/index.js'; import { RULES as R, BODIES, FLAMES } from '../shared/rules.js'; import { F_GROUND } from '../shared/protocol.js'; import { dist } from '../shared/math.js';
const Q = (yaw) => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }), rnd = () => randomInt(1000) / 1000, keys = (o) => Object.keys(o), EYE = 0.5;
export class Dummies {
  constructor(mapId, near, now, n = R.dummies) {
    this.w = staticWorld(mapId); this.m = new Map(); this.home = getMap(mapId).spawns; const free = [...this.home].sort((a, b) => dist(b, near) - dist(a, near));
    for (let i = 0; i < n; i++) { const look = { hat: 'none', body: keys(BODIES)[i % keys(BODIES).length], flame: keys(FLAMES)[i % keys(FLAMES).length] }; const d = { slot: 200 + i, role: 'runner', alive: true, connected: true, held: null, hist: [], look, name: `Dummy ${i + 1}`, yaw: rnd() * 6.28, t: rnd() * 9, turnAt: 0, vel: { x: 0, y: 0, z: 0 }, backAt: 0 }; this.m.set(d.slot, d); this.place(d, free[i % free.length], now); }
  }
  get(slot) { return this.m.get(slot); }
  place(d, p, now) { d.pos = { x: p.x, y: p.y, z: p.z }; d.vel = { x: 0, y: 0, z: 0 }; d.alive = true; d.held = d.slack = null; d.gone = d.bleedAt = d.cold = d.safe = d.ko = d.guard = d.outUntil = 0; d.rag = null; d.role = 'runner'; d.hist.length = 0; this.pose(d, now); }
  pose(d, now) { // crawls on its arms like a player would
    const f = { x: -Math.sin(d.yaw), z: -Math.cos(d.yaw) }, r = { x: -f.z, z: f.x }, p = d.pos, q = Q(d.yaw), hand = (s) => { const a = d.t * 7 + (s > 0 ? Math.PI : 0), k = Math.cos(a) * 0.3; return { p: { x: p.x + r.x * 0.24 * s + f.x * k, y: p.y - 0.43 + Math.max(0, Math.sin(a)) * 0.2, z: p.z + r.z * 0.24 * s + f.z * k }, q }; };
    d.body = { head: { p: { ...p }, q }, hands: [hand(-1), hand(1)] }; d.hist.push({ t: now, body: d.body }); while (now - d.hist[0].t > 700) d.hist.shift();
  }
  kill(d, now) { d.alive = false; d.body = null; d.backAt = now + R.dummyBack * 1000; }
  free(d, pos, vel) { d.pos = pos; d.vel = { ...vel }; d.rag = null; }
  /** Struck down: it falls as a player would, and lies there until it comes to. */
  knock(d, vel, high) { d.rag = new Ragdoll(this.w, { ...d.pos }, d.yaw, d.body.hands.map((h) => ({ ...h.p })), vel, high); }
  /** Returns true if someone came back to life. */
  tick(dt, now, mon, scare = false) { // scare: something is screaming. Every other one of them runs for it, the rest do not dare to move
    let back = false;
    for (const d of this.m.values()) {
      if (!d.alive) { if (now > d.backAt) { const s = [...this.home].sort((a, b) => (mon ? dist(b, mon) - dist(a, mon) : 0)); this.place(d, s[randomInt(Math.min(4, s.length))], now); back = true; } continue; }
      if (d.held) { d.pos = { ...d.body.head.p }; d.rag = null; continue; }
      if (now < d.ko) { if (!d.rag) this.knock(d, { x: 0, y: 0, z: 0 }, 0.5); d.rag.step(Math.min(dt, 0.1)); d.pos = { ...d.rag.head }; const q = d.rag.turn; d.body = { head: { p: { ...d.rag.head }, q }, hands: d.rag.hands.map((p) => ({ p: { ...p }, q })) }; d.hist.push({ t: now, body: d.body }); while (now - d.hist[0].t > 700) d.hist.shift(); if (!this.w.inBounds(d.pos, 0.1)) this.place(d, this.home[0], now); continue; } d.rag = null;
      const near = mon ? dist(mon, d.pos) : 99, run = near < 6 && lineOk(this.w, mon, d.pos); const bolt = scare && d.slot % 2; let sp = (bolt ? 3.4 : scare ? 0 : run ? 2.6 : 0.7) * [1, 0.6, 0.6, 0][d.gone & 3];
      if (run && now > d.turnAt) { d.yaw = Math.atan2(mon.x - d.pos.x, mon.z - d.pos.z) + rnd() - 0.5; d.turnAt = now + 500; } else if (now > d.turnAt) { d.yaw += (rnd() - 0.5) * 2.4; d.turnAt = now + 1500 + rnd() * 2500; }
      if (!run && !bolt && Math.sin(d.t * 0.9 + d.slot) < -0.2) sp = 0; d.t += dt * (0.25 + sp * 0.5); const v = d.vel, air = !this.floor(d, EYE + 0.06);
      if (!air && sp) for (let k = 0; k < 8 && !this.ahead(d); k++) { d.yaw += 0.8; d.turnAt = now + 600; } // keep away from drops
      if (!air && !this.ahead(d)) sp = 0;
      if (!air) { v.x = -Math.sin(d.yaw) * sp; v.z = -Math.cos(d.yaw) * sp; } v.y = air ? Math.max(-15, v.y - 9.81 * dt) : Math.max(0, v.y);
      const mv = { x: v.x * dt, y: v.y * dt, z: v.z * dt }, h = this.w.sphereCast(d.pos, 0.2, mv), k = h ? Math.max(0, h.t - 0.02) : 1; d.pos.x += mv.x * k; d.pos.y += mv.y * k; d.pos.z += mv.z * k;
      if (h) { if (Math.abs(h.ny) < 0.7) { d.yaw += 1.6 + rnd(); d.turnAt = now + 700; v.x *= -0.3; v.z *= -0.3; } else v.y = 0; }
      const f = this.floor(d, EYE); if (f) { const up = { x: 0, y: Math.min(EYE - f, 2 * dt), z: 0 }; if (up.y > 0 && !this.w.sphereCast(d.pos, 0.18, up)) d.pos.y += up.y; } if (!this.w.inBounds(d.pos, 0.1)) this.place(d, this.home[0], now); this.pose(d, now);
    }
    return back;
  }
  /** Is there floor to step onto in the direction they face? */
  ahead(d) { return [0.35, 0.7].every((r) => this.w.sphereCast({ x: d.pos.x - Math.sin(d.yaw) * r, y: d.pos.y, z: d.pos.z - Math.cos(d.yaw) * r }, 0.05, { x: 0, y: -EYE - 0.7, z: 0 })); }
  /** Height above the floor if there is one within `max`, else 0. */
  floor(d, max) { const h = this.w.sphereCast(d.pos, 0.1, { x: 0, y: -(max - 0.1), z: 0 }); return h ? h.t * (max - 0.1) + 0.1 : 0; }
  list() { return [...this.m.values()].map((d) => ({ slot: d.slot, name: d.name, level: 0, look: d.look, role: d.role, alive: d.alive, escaped: false, ready: false, on: true, bot: true, gone: d.gone || undefined, bleed: d.bleedAt || undefined, held: d.held && { by: d.held.by.slot, hand: d.held.hand, part: d.held.part, till: d.held.till } })); }
  snap() { return [...this.m.values()].filter((d) => d.alive && d.body).map((d) => ({ slot: d.slot, body: d.body, m: d, flags: F_GROUND })); }
}
const lineOk = (w, a, b) => !w.sphereCast(a, 0.02, { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z });
