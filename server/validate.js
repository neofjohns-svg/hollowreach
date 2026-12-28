// Movement validation. Clients simulate their own arms (any other design would add a round trip
// of latency to every push), so the server checks each pose against what physics permits.
import { staticWorld } from '../shared/maps/index.js';
import { doorPrim } from '../shared/mapkit.js';
import { CollisionWorld, MASK_MONSTER, MASK_RUNNER, BOX, CYL } from '../shared/collision.js';
import { DEFAULTS } from '../shared/locomotion.js';
import { ROLES, RULES } from '../shared/rules.js';
import { dist, finite3, clone } from '../shared/math.js';

/** Poles, ropes and rails: a fast swing goes round them between two poses, so the straight line may cross one. */
export const isRod = (q) => q.t === CYL ? q.r < 0.25 : q.t === BOX && [q.hx, q.hy, q.hz].sort((a, b) => a - b)[1] < 0.2;

export class MoveValidator {
  constructor(mapId, role) {
    this.w = staticWorld(mapId); this.role = ROLES[role] || ROLES.runner; this.roleName = role;
    this.mask = role === 'monster' ? MASK_MONSTER : MASK_RUNNER;
    this.pos = null; this.t = 0; this.budget = 0; this.air = null; this.strikes = 0; this.travel = 0; this.boostUntil = 0; this.gapCap = 0.55; this.gapUntil = 0;
  }
  reset(pos, now) { this.pos = clone(pos); this.t = now; this.budget = 1.2; this.gapUntil = 0; this.air = null; }

  /** Returns null if the pose is acceptable, else a reason. now = server ms. doorBlocked(a,b) optional. */
  check(body, now, doorBlocked) {
    const h = body.head.p; if (!finite3(h) || !finite3(body.hands[0].p) || !finite3(body.hands[1].p)) return 'nan';
    if (!this.pos) { this.reset(h, now); return null; }
    if (!this.w.inBounds(h, 0.05)) return 'bounds';
    const s = this.role.size, dt = Math.min(1.5, Math.max(0, (now - this.t) / 1000)); this.t = now;
    // 1. speed: leaky bucket, so jittery packet arrival is fine but sustained speed is capped
    const boost = this.role.boost * (now < this.boostUntil ? RULES.ability.boost : 1);
    const vmax = DEFAULTS.maxJumpSpeed * boost + 2.2;                    // plus leaning / arm drag
    const dx = h.x - this.pos.x, dy = h.y - this.pos.y, dz = h.z - this.pos.z;
    const fall = dy < 0 ? DEFAULTS.terminal : vmax;
    const cost = Math.hypot(dx, dz) / vmax + Math.abs(dy) / fall;
    // After a network stall TCP delivers the held poses in one burst: credit exactly that gap, briefly.
    if (dt > 0.2) { this.gapCap = dt * 1.15 + 0.45; this.gapUntil = now + 500; }
    this.budget = Math.min(now < this.gapUntil ? this.gapCap : 0.55, this.budget + dt * 1.15) - cost;
    if (this.budget < -0.12) { this.budget = 0; return 'speed'; }
    // 2. head may not be in, or have passed through, solid matter
    if (this.w.distance(h, 0.5, this.mask) < DEFAULTS.headRadius * s * 0.45) return 'inside';
    const d = { x: dx, y: dy, z: dz }, hit = this.w.sphereCast(this.pos, 0.02, d, this.mask, isRod); if (hit && hit.t < 0.97) return 'clip';
    if (doorBlocked && doorBlocked(this.pos, h)) return 'door';
    // 3. arms
    for (const k of body.hands) if (dist(k.p, h) > DEFAULTS.maxArm * s + 0.25) return 'reach';
    // 4. flight: with nothing in reach you must be on a ballistic arc
    const near = this.w.distance(h, 2.6 * s, this.mask) < DEFAULTS.maxArm * s + 0.5 || this._water(h);
    if (near) this.air = null; else {
      if (!this.air) this.air = { t: now, y: h.y };
      const a = (now - this.air.t) / 1000, bal = (DEFAULTS.maxJumpSpeed * boost + 1) * a - 0.5 * 9.81 * a * a;
      if (a > 0.8 && h.y - this.air.y > bal + 1) return 'fly';
    }
    this.travel += Math.hypot(dx, dy, dz); this.pos = clone(h); return null;
  }
  _water(h) { return (this.w.water || []).some((q) => h.x > q[0] && h.z > q[1] && h.x < q[2] && h.z < q[3] && h.y < q[4] + 0.6); }
}
/** Line-of-sight between two points in the static map. */
export const lineClear = (mapId, a, b) => !staticWorld(mapId).sphereCast(a, 0.02, { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z });

/** One-door world used to test segments against a closed door. */
export function doorTester(map) {
  const ws = map.doors.map((d) => new CollisionWorld([doorPrim(d)], map.bounds));
  return (id, a, b) => { const h = ws[id].sphereCast(a, 0.02, { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }); return !!h && h.t < 0.98; };
}
