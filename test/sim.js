// Scripted "player": produces head/controller tracking data the way a person's arms would.
import { Locomotor } from '../shared/locomotion.js';
import { CollisionWorld, BOX, CYL } from '../shared/collision.js';
import { v3 } from '../shared/math.js';

export const box = (x, y, z, hx, hy, hz, e = {}) => ({ t: BOX, x, y, z, hx, hy, hz, ...e });
export const cyl = (x, y, z, r, hy, e = {}) => ({ t: CYL, x, y, z, r, hy, ...e });
export const B = [-60, -2, -60, 60, 40, 60];
export const flat = (...extra) => new CollisionWorld([box(0, -0.5, 0, 60, 0.5, 60), ...extra], B);

export class Sim {
  constructor(world, { hz = 72, eye = 1.6, start = v3(0, 0.8, 0), yaw = 0, opts } = {}) {
    this.dt = 1 / hz; this.t = 0; this.world = world;
    this.L = new Locomotor(world, opts);
    this.input = { head: v3(0, eye, 0), hands: [v3(-0.25, eye - 0.4, -0.25), v3(0.25, eye - 0.4, -0.25)], grip: [false, false], crouch: 1 };
    this.L.teleport(start, yaw, this.input);
    this.peak = -1e9; this.eye = eye; this.pen = 0; this.maxSpeed = 0;
  }
  // hand positions are given relative to the head
  hand(i, x, y, z) { const h = this.input.hands[i], e = this.input.head; h.x = e.x + x; h.y = e.y + y; h.z = e.z + z; }
  step() {
    this.L.update(this.dt, this.input); this.t += this.dt;
    this.peak = Math.max(this.peak, this.L.head.y);
    this.maxSpeed = Math.max(this.maxSpeed, Math.hypot(this.L.vel.x, this.L.vel.z));
    const w = this.world, L = this.L;
    this.pen = Math.max(this.pen, L.p.headRadius * L.size - w.distance(L.head, 1, L.mask));
    for (const h of L.hands) this.pen = Math.max(this.pen, L.p.handRadius * L.size - w.distance(h.pos, 1, L.mask));
  }
  /** fn(u in 0..1) sets hands each frame for `sec` seconds */
  run(sec, fn) { const n = Math.round(sec / this.dt); for (let k = 1; k <= n; k++) { if (fn) fn(k / n, this); this.step(); } return this; }
}

/** Alternating arm-run: each hand reaches forward, plants, sweeps back, recovers through the air. */
export function armRun(sim, seconds, { period = 0.62, reach = 0.5, dig = 0.82 } = {}) {
  const t0 = sim.t;
  sim.run(seconds, () => {
    for (let i = 0; i < 2; i++) {
      const u = (((sim.t - t0) / period + i * 0.5) % 1), x = i ? 0.28 : -0.28;
      if (u < 0.45) { const k = u / 0.45; sim.hand(i, x, -dig, -reach + 2 * reach * k); }        // planted sweep
      else { const k = (u - 0.45) / 0.55, e = k * k * (3 - 2 * k); sim.hand(i, x, -dig + 0.42 * Math.sin(Math.PI * k), reach - 2 * reach * e); }
    }
  });
}
/** Two-handed push straight down: a jump. */
export function jump(sim, { push = 0.13, depth = 0.35 } = {}) {
  sim.run(0.15, () => { sim.hand(0, -0.25, -0.7, -0.15); sim.hand(1, 0.25, -0.7, -0.15); });
  sim.run(push, (u) => { for (const i of [0, 1]) sim.hand(i, i ? 0.25 : -0.25, -0.7 - depth * u, -0.15); });
  sim.run(0.08, (u) => { for (const i of [0, 1]) sim.hand(i, i ? 0.25 : -0.25, -1.05 + 0.7 * u, -0.15); });
}
