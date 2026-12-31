// Arm locomotion.
//
// Same family of technique Gorilla Tag made popular (its locomotion was published by
// Another Axiom under MIT); this is an independent implementation with swept convex
// collision, a time-based velocity window, a supported body column and climbing assist.
//
// The idea: each hand is a small solid sphere that chases the real controller but can never
// enter geometry. When a hand is blocked it becomes an anchor, and whatever distance the
// controller travels past that anchor is applied to the *body* instead, in reverse. On
// release the body keeps the velocity it had been moving with over the last few frames.
//
// Everything runs once per rendered frame on that frame's tracking pose: zero added latency.
import { v3, set, copy, sub, madd, scale, dot, len, clamp, rotY, finite3 } from './math.js';
import { MASK_RUNNER, primDist, N as primNormal } from './collision.js';

export const GRAVITY = 9.81;
export const DEFAULTS = {
  jumpMultiplier: 1.15,    // release boost over measured body speed
  maxJumpSpeed: 6.8,       // cap on release speed (m/s)
  velocityLimit: 0.35,     // slower releases than this just stop
  historyTime: 0.085,      // seconds of motion averaged for release velocity
  maxArm: 1.4,             // hand cannot be further than this from the head
  skin: 0.02,              // a resting or climbing hand stays planted within this distance of the surface...
  liftSpeed: 0.1,          // ...but one moving away faster than this (m/s) lets go at once
  climbHold: 0.9,          // climbing, that is with a wall in hand and nothing underfoot: arms swing in arcs, so a hand that pulls down may drift outwards by this much of its speed
  climbSkin: 0.14,         // ...and this far, while it pulls, before it lets go, taking the body in towards the wall...
  climbPull: 1.4,          // ...this fast (m/s) at most
  climbEase: 0.1,          // the middle of such an arc presses into the wall. That moves the body away no faster than this (m/s), unless the hand means it:
  climbReach: 0.35,        // a hand that goes up a wall faster than this while the other one holds is on its way to the next hold: it slides, and does not push the body down
  climbRoom: 0.33,         // ...and only while it is closer to the wall than this
  climbShove: 0.7,         // faster than this into the wall, more into it than along it, and not from overhead, is a push
  launchSpeed: 2.2,        // body leaving a surface faster than this is never held back by a slowing hand,
  launchPush: 0.15,        // once the hand has pushed it this far off a floor...
  launchPushWall: 0.2,     // ...or off a wall, where most contacts are catches and climbing holds
  maxPush: 14,             // hands never move the body faster than this (m/s): absorbs tracking glitches
  lameLift: 1.3,           // on one arm nothing holds the body down: a hand landing on the floor lifts it no faster than this (m/s), and stays down to pull...
  lameJump: 0.42,          // ...unless it means to push this far, which is a jump...
  lamePace: 2.7,           // one arm drags the body along at this speed (m/s) at most
  lameLeap: 2.8,             // ...if a weaker one than with two
  unstickDist: 0.22,       // a hand caught behind an edge comes free once the controller is this far away in the open
  handRadius: 0.055,
  headRadius: 0.19,
  chestRadius: 0.15,
  chestDrop: 0.26,
  restHeight: 0.5,         // eye height above ground when nothing is pushing. Must stay well below a relaxed
                           // arm's reach (~0.65 m), or the body carries the weight and drags
  tuck: 0.85,              // the body tucks up to this fraction of that while the hands are moving you...
  tuckTime: 0.45,          // ...and for this long after the last push
  standSpeed: 0.9,         // then stands back up this fast (m/s)
  slip: 0.001,             // fraction of tangential motion a planted hand slides
  bodyFriction: 5.5,       // m/s^2 while sliding on the ground without hands...
  coast: 0.45,              // ...once this many seconds have passed since the last push
  terminal: 24,
};

const T = { mv: v3(), a: v3(), b: v3(), c: v3(), d: v3(), n: v3(), n2: v3() }, UP = v3(0, 1, 0), STILL = v3(), isBar = (p) => !!p.bar;

export class Locomotor {
  constructor(world, opts = {}) {
    this.world = world;
    this.p = { ...DEFAULTS, ...opts };
    this.size = 1;            // role size (monster > 1)
    this.boost = 1;           // speed ability / movement multiplier
    this.pace = 0;            // if set, hands cannot move the body faster than this (m/s): long arms would otherwise be unfair
    this.gravityScale = 1;
    this.mask = MASK_RUNNER;
    this.rig = v3(); this.yaw = 0;
    this.vel = v3();
    this.head = v3();         // authoritative head position in the world
    this.hands = [0, 1].map(() => ({ pos: v3(), target: v3(), prevLocal: v3(), touching: false, was: false, ghost: false, off: v3(), normal: v3(0, 1, 0), prim: null, speed: 0, push: 0, rise: 0, carry: false, lost: false, load: 0, heavy: null, hold: null, bar: null, wall: null, loose: 0 })); // lost: there is no such arm any more
    this.grounded = false; this.sunk = false; this.wet = null; this.sinceHand = 9; this.stand = 1; this.glide = v3(); this.entry = v3(); this.fresh = true; // unboosted body velocity now / when this contact began
    this.flow = STILL; // how fast whatever we last touched is itself moving: a running belt. Pushes and slides are measured against it
    this.events = [];
    this.hist = []; this.safe = v3(); this.safeT = 0; this.ready = false;
    this.resets = 0;
  }

  /** Put the player's head at `pos` facing `yaw`. */
  teleport(pos, yaw, input) {
    this.yaw = yaw;
    copy(this.head, pos); copy(this.safe, pos); this.wet = null;
    this.world.depenetrate(this.head, this.p.headRadius * this.size, this.mask);
    if (input) this._rigFromHead(input);
    set(this.vel, 0, 0, 0);
    this.hist.length = 0;
    for (let i = 0; i < 2; i++) {
      const h = this.hands[i];
      h.touching = h.was = h.ghost = false; h.hold = h.bar = h.wall = null;
      if (input) { this._target(i, input, this.head); this._placeHand(i); copy(h.prevLocal, input.hands[i]); } else copy(h.pos, this.head);
    }
    this.ready = !!input;
  }

  _rigFromHead(input) { rotY(input.head, this.yaw, this.rig); set(this.rig, this.head.x - this.rig.x, this.head.y - this.rig.y, this.head.z - this.rig.z); }

  /** World-space controller target for a hand, clamped to arm's reach of `head`. */
  _target(i, input, head) {
    const h = this.hands[i], t = h.target;
    rotY(h.heavy || input.hands[i], this.yaw, t);
    t.x += this.rig.x; t.y += this.rig.y; t.z += this.rig.z;
    const d = sub(t, head, T.a), l = len(d), m = this.p.maxArm * this.size;
    if (l > m) { scale(d, m / l); set(t, head.x + d.x, head.y + d.y, head.z + d.z); }
    return t;
  }

  /** Move a hand to its target along a line from the head, stopping at geometry. */
  _placeHand(i) {
    const h = this.hands[i], d = sub(h.target, this.head, T.a);
    const hit = this.world.sphereCast(this.head, this.p.handRadius * this.size, d, this.mask, h.loose ? isBar : null);
    copy(h.pos, this.head); madd(h.pos, d, hit ? hit.t : 1);
    return !!hit;
  }

  /** Take hold of a bar at `at`, a point on it: until let go, the hand stays there and the body hangs from it. */
  grip(i, at) { const h = this.hands[i]; h.hold = v3(h.pos.x, h.pos.y, h.pos.z); h.bar = v3(at.x, at.y, at.z); h.wall = null; h.ghost = h.carry = false; }
  /** Squeeze a hand that is on, or as good as on, something to climb: until it opens again it stays exactly there, whatever the arm does. The floor does not count, or hands would stick to it on the run; the top of a ledge does, as long as it is up there. True if it has hold. */
  clasp(i) {
    const h = this.hands[i], s = this.size; if (h.hold) return !!h.wall; if (h.carry || h.lost || h.ghost) return false; const k = this._near(h.pos, this.p.handRadius * s, 0.05 * s); if (!k || k.bar) return false; const n = primNormal; if (n.y > 0.7 && h.pos.y < this.head.y - 0.22 * s) return false; h.hold = v3(h.pos.x, h.pos.y, h.pos.z); h.bar = h.hold; h.wall = v3(n.x, n.y, n.z); h.prim = k; h.carry = false; return true;
  }
  /** Open it: whatever speed the pull gave stays. */
  unclasp(i) { const h = this.hands[i]; if (!h.wall) return; h.hold = h.bar = h.wall = null; h.skin = false; }
  /** Let go again. The hand starts afresh from the arm, and for a moment passes the bar as if it were not there: whoever lets go falls, wherever their hands were. */
  release(i) { const h = this.hands[i]; if (!h.hold) return; if (h.wall) return this.unclasp(i); h.hold = h.bar = null; h.loose = 0.5; this._placeHand(i); h.skin = false; h.prim = null; }

  /**
   * Turn about the head; keeps flight velocity, turns the release window. A hand the turn swung
   * into a wall becomes a "ghost": it rests on the wall but cannot push until it has a clear path.
   */
  turn(angle, input) {
    this.yaw += angle;
    this._rigFromHead(input);
    for (let i = 0; i < 2; i++) { this._target(i, input, this.head); const h = this.hands[i]; if (h.hold) continue; h.ghost = this._placeHand(i); h.touching = h.was = false; }
    for (const e of this.hist) rotY(e, angle, e);
  }

  /** Sweep a hand sphere; on contact slide by the surface's slip. Writes end into out. */
  _handCast(start, move, out, h) {
    const r = this.p.handRadius * this.size;
    const skip = h.loose ? isBar : null, hit = this.world.sphereCast(start, r, move, this.mask, skip);
    if (!hit) { out.x = start.x + move.x; out.y = start.y + move.y; out.z = start.z + move.z; return false; }
    const t = hit.t, prim = hit.prim, n = set(h.normal, hit.nx, hit.ny, hit.nz);
    h.prim = prim;
    copy(out, start); madd(out, move, t);
    const slip = h.slide ? 1 : this.p.slip;
    const rem = copy(T.b, move); scale(rem, 1 - t);
    madd(rem, n, -dot(rem, n)); scale(rem, slip);
    const h2 = this.world.sphereCast(out, r, rem, this.mask, skip);
    madd(out, rem, h2 ? h2.t : 1);
    return true;
  }

  /** Collide-and-slide the head+chest by `move` from this.head. Clips velocity on contact. */
  _moveBody(move, clipVel) {
    const s = this.size, w = this.world, hr = this.p.headRadius * s, cr = this.p.chestRadius * s;
    const rem = copy(T.c, move); let hasPrev = false;
    for (let k = 0; k < 4; k++) {
      if (dot(rem, rem) < 1e-12) break;
      let t = 1, nx = 0, ny = 0, nz = 0, hit = w.sphereCast(this.head, hr, rem, this.mask);
      if (hit) { t = hit.t; nx = hit.nx; ny = hit.ny; nz = hit.nz; }
      // chest: only as low as the space under the head currently allows
      const down = set(T.a, 0, -this.p.chestDrop * s, 0);
      const c = w.sphereCast(this.head, cr, down, this.mask);
      const chest = copy(T.b, this.head); madd(chest, down, c ? c.t : 1);
      hit = w.sphereCast(chest, cr, rem, this.mask);
      if (hit && hit.t < t && hit.ny < 0.7) { t = hit.t; nx = hit.nx; ny = hit.ny; nz = hit.nz; }
      madd(this.head, rem, t);
      if (t >= 1) break;
      scale(rem, 1 - t);
      const n = set(T.n, nx, ny, nz);
      madd(rem, n, -Math.min(0, dot(rem, n)));
      if (hasPrev && dot(rem, T.n2) < 0) { // wedged between two planes: move along the crease
        const cx = n.y * T.n2.z - n.z * T.n2.y, cy = n.z * T.n2.x - n.x * T.n2.z, cz = n.x * T.n2.y - n.y * T.n2.x;
        const l2 = cx * cx + cy * cy + cz * cz;
        if (l2 < 1e-8) break;
        const q = (rem.x * cx + rem.y * cy + rem.z * cz) / l2; set(rem, cx * q, cy * q, cz * q);
      }
      copy(T.n2, n); hasPrev = true;
      if (clipVel) madd(this.vel, n, -Math.min(0, dot(this.vel, n)));
    }
  }

  /**
   * Advance one frame. input = { head, hands:[l,r], crouch } in metres in
   * tracking space, already multiplied by the player's calibration * size.
   */
  update(dt, input) {
    const p = this.p, s = this.size, w = this.world;
    this.events.length = 0;
    if (!finite3(input.head) || !finite3(input.hands[0]) || !finite3(input.hands[1])) return;
    if (!this.ready) this.teleport(this.head, this.yaw, input);
    dt = clamp(dt, 1e-4, 0.05);
    const wasFree = !this.hands[0].touching && !this.hands[1].touching;
    for (const h of this.hands) { h.was = h.touching; h.touching = false; }
    for (let i = 0; i < 2; i++) { const h = this.hands[i], q = input.hands[i]; h.reach = false; if (!h.carry || !h.load) { h.heavy = null; continue; } h.heavy ??= v3(q.x, q.y, q.z); madd(h.heavy, sub(q, h.heavy, T.a), 1 - Math.exp(-dt * (30 - 22 * h.load))); } // a heavy thing in the hand comes along late
    w.depenetrate(this.head, p.headRadius * s, this.mask);   // e.g. a door closed on us

    this._water(dt);
    const g = GRAVITY * this.gravityScale;

    // 1. ballistic motion while no hand is planted
    const rig0 = copy(T.d, this.rig);
    if (wasFree) {
      madd(this.rig, this.vel, dt); this.rig.y -= 0.5 * g * dt * dt;
      this.vel.y -= g * dt;
      const sp = len(this.vel); if (sp > p.terminal) scale(this.vel, p.terminal / sp);
    }
    const fallSpeed = -this.vel.y;
    const want = rotY(input.head, this.yaw, v3());
    want.x += this.rig.x; want.y += this.rig.y; want.z += this.rig.z;

    // 2. hands: how far must the body move so that blocked hands stay on their anchor?
    const lame = this.hands[0].lost !== this.hands[1].lost;
    const mv = set(T.mv, 0, 0, 0); let n = 0, launched = false, touchN = null;
    if (wasFree) { copy(this.glide, this.vel); this.glide.x -= this.flow.x; this.glide.z -= this.flow.z; copy(this.entry, this.vel); this.fresh = true; }
    for (let i = 0; i < 2; i++) {
      const h = this.hands[i], t = this._target(i, input, want);
      if (h.ghost || h.carry || h.lost) continue;
      if (h.hold) { // hanging on: the hand settles onto the bar, and the body goes wherever that puts it
        const d = sub(h.bar, h.hold, T.a), l = len(d); madd(h.hold, d, l > 0.9 * dt ? (0.9 * dt) / l : 1); sub(h.hold, t, h.off); copy(h.normal, h.wall || UP); touchN = h.normal; h.touching = true; n++; mv.x += h.off.x; mv.y += h.off.y; mv.z += h.off.z; this.flow = STILL; continue;
      }
      const belt = h.was && h.prim?.flow; if (belt) { h.pos.x += belt.x * dt; h.pos.z += belt.z * dt; } // planted on something that runs: carried along with it
      const local = rotY(sub(input.hands[i], h.prevLocal, T.a), this.yaw, v3()); // the arm's own motion this frame
      const high = !this.grounded || h.pos.y > want.y - 0.1 * s, down = Math.max(0, -local.y), climbs = h.was && high && Math.abs(h.normal.y) < 0.5 && !lame, lifting = dot(local, h.normal) > p.liftSpeed * s * dt + (climbs ? p.climbHold * down : 0);
      h.reach = climbs && this.hands[1 - i].was && local.y > p.climbReach * s * dt; if (h.reach) { h.skin = false; continue; }
      if (h.loose) h.loose = Math.max(0, h.loose - dt); else w.depenetrate(h.pos, p.handRadius * s * 0.98, this.mask, 2);
      const m = v3(t.x - h.pos.x, t.y - h.pos.y - 2 * GRAVITY * dt * dt, t.z - h.pos.z);
      const out = v3();
      const hit = this._handCast(h.pos, m, out, h);
      let held = false;
      if (!hit && h.was && !lifting) {   // still within the contact skin?
        const far = (climbs && down > 0.15 * s * dt ? p.climbSkin : p.skin) * s, nn = set(T.a, -h.normal.x * far, -h.normal.y * far, -h.normal.z * far);
        const k = w.sphereCast(t, p.handRadius * s, nn, this.mask, h.loose ? isBar : null);
        if (k) { held = true; h.skin = true; h.prim = k.prim; set(h.normal, k.nx, k.ny, k.nz); }
      } else h.skin = false;
      if (!hit && !h.was && !lifting && !h.loose && len(m) < 0.8 * dt) { // a slow hand laid on a surface takes hold; a fast brush does not
        const k = this._near(t, p.handRadius * s, 0.01 * s);
        if (k) { held = h.skin = true; copy(out, t); h.prim = k; set(h.normal, primNormal.x, primNormal.y, primNormal.z); }
      }
      if (hit || held) {
        if (h.was) sub(h.pos, t, h.off); else sub(out, t, h.off);
        const press = dot(h.off, h.normal), wall = high && Math.abs(h.normal.y) < 0.5 && !lame;
        if (h.skin) madd(h.off, h.normal, (climbs && wall ? Math.max(press, -p.climbPull * s * dt) : 0) - press); // drag along the surface, never towards it, but for climbing
        else if (wall && press > 0) { const into = -dot(local, h.normal), shove = into > p.climbShove * s * dt && into > down && h.pos.y < want.y + 0.15 * s; madd(h.off, h.normal, Math.min(press, (shove ? into : 0) + (dot(sub(want, h.pos, T.a), h.normal) < p.climbRoom * s ? p.climbEase * s * dt : 0)) - press); }
        let hold = false; if (lame && h.normal.y > 0.6) {
          if (!h.was) h.rise = 0; const jump = h.rise + h.off.y > p.lameJump * s, e = this.entry, eh = Math.hypot(e.x, e.z), back = eh > 0.4 ? (h.off.x * e.x + h.off.z * e.z) / eh : 0; hold = !jump;
          h.off.y = Math.min(h.off.y, (jump ? p.lameLeap : p.lameLift) * s * dt); h.rise += Math.max(0, h.off.y); if (hold && back < 0) { h.off.x -= (back * e.x) / eh; h.off.z -= (back * e.z) / eh; } // still reaching forward as it lands: that is not a push backwards
        }
        // Surfaces only push. Once the body is leaving faster than this hand still pushes, the push is over:
        // the hand comes free and the launch keeps its speed, even though a real arm slows before it stops.
        const leave = dot(this.vel, h.normal), push = dot(h.off, h.normal);
        h.push = h.was ? h.push + push : 0;
        if (!hold && h.push > (h.normal.y > 0.6 ? p.launchPush : p.launchPushWall) * s && leave > p.launchSpeed && dot(h.off, this.vel) < 0.75 * dot(this.vel, this.vel) * dt) { launched = true; continue; }
        touchN = h.normal; h.touching = true; n++; this.flow = h.prim?.flow || STILL;
        mv.x += h.off.x; mv.y += h.off.y; mv.z += h.off.z;
        if (!h.was) {
          h.speed = len(m) / dt;
          this.events.push({ type: 'hand', i, speed: h.speed, prim: h.prim, pos: { ...out } });
        }
      }
    }
    if (n === 2) scale(mv, 0.5);
    const ml = len(mv), mm = (this.pace ? this.pace * this.boost : p.maxPush * s) * dt; if (lame && touchN?.y > 0.6) { const v = Math.hypot(mv.x, mv.z), top = p.lamePace * s * dt; if (v > top) { mv.x *= top / v; mv.z *= top / v; } } if (ml > mm) scale(mv, mm / ml);
    if (n) { set(this.vel, 0, 0, 0); if (this.fresh) { this.fresh = false; this.hist.length = 0; this.hist.push({ x: this.flow.x, y: 0, z: this.flow.z, dt: 0.006 }); } } // measure this push, not the flight before it
    else if (!wasFree) madd(mv, this.vel, dt); // just let go: keep moving this very frame
    this.sinceHand = n ? 0 : this.sinceHand + dt;

    // 3. move the body (velocity + hands + the player physically moving their head)
    const startY = this.head.y;
    const total = v3(want.x + mv.x - this.head.x, want.y + mv.y - this.head.y, want.z + mv.z - this.head.z);
    this._moveBody(total, true);

    // 4. the ground carries the body column
    const crouch = clamp(input.crouch === undefined ? 1 : input.crouch, 0.45, 1);
    const goal = this.sinceHand < p.tuckTime && Math.hypot(this.glide.x, this.glide.z) > 1.2 ? p.tuck : 1;
    this.stand = goal < this.stand ? goal : Math.min(goal, this.stand + p.standSpeed * dt / p.restHeight);
    const br = p.chestRadius * s, D = Math.max(0.02, this.stand * p.restHeight * s * crouch - br);
    const col = w.sphereCast(this.head, br, set(T.a, 0, -D, 0), this.mask);
    this.grounded = false;
    let lift = 0;
    if (col) {
      const comp = D * (1 - col.t), ny = col.ny;
      if (ny > 0.5) {
        this.grounded = true;
        const cancel = clamp(startY - this.head.y, 0, comp);   // never sink further into the ground
        this._lift(cancel);
        lift = Math.min(comp - cancel, 3.2 * s * dt);
        if (wasFree && fallSpeed > 1.2) this.events.push({ type: 'land', speed: fallSpeed, prim: col.prim, pos: { ...this.head } });
        if (this.vel.y < 0) this.vel.y = 0;
        const F = col.prim.flow || STILL; if (!n) this.flow = F;
        if (!n && this.sinceHand > p.coast) {
          const vh = Math.hypot(this.vel.x - F.x, this.vel.z - F.z), f = p.bodyFriction * (col.prim.slip ? 0.2 : 1) * dt;
          const k = vh > f ? 1 - f / vh : 0; this.vel.x = F.x + (this.vel.x - F.x) * k; this.vel.z = F.z + (this.vel.z - F.z) * k;
        }
      } else if (!n) { // resting on an edge: roll off it
        const l = Math.hypot(col.nx, col.nz) || 1;
        this.vel.x += (col.nx / l) * 6 * dt; this.vel.z += (col.nz / l) * 6 * dt;
      }
    }

    // 5. release-velocity window: rig motion only, so ducking your real head never launches you
    this._rigFromHead(input);
    this.hist.push({ x: (this.rig.x - rig0.x) / dt, y: (this.rig.y - rig0.y) / dt, z: (this.rig.z - rig0.z) / dt, dt });
    let sum = 0; for (const e of this.hist) sum += e.dt;
    while (this.hist.length > 2 && sum - this.hist[0].dt >= p.historyTime) sum -= this.hist.shift().dt;
    if (lift > 0) { this._lift(lift); this._rigFromHead(input); }

    // 6. final hand positions relative to where the body really ended up
    for (let i = 0; i < 2; i++) {
      const h = this.hands[i], t = this._target(i, input, this.head);
      if (h.lost) { set(h.pos, this.head.x, this.head.y - 0.24 * s, this.head.z); h.touching = h.ghost = false; copy(h.prevLocal, input.hands[i]); continue; } // a stump, at the shoulder
      if (h.hold) { copy(h.pos, h.hold); copy(h.prevLocal, input.hands[i]); h.touching = true; if (len(sub(h.pos, this.head, T.a)) > (p.maxArm + 0.1) * s) this.release(i); continue; }
      if (h.carry) { this._placeHand(i); h.touching = false; copy(h.prevLocal, input.hands[i]); continue; } // holding something: not for walking
      if (h.ghost) { h.ghost = this._placeHand(i); copy(h.prevLocal, input.hands[i]); continue; }
      const d = sub(t, h.pos, v3());
      const out = v3();
      h.slide = h.reach || (h.touching && n === 2 && len(d) > 0.1 * s); // two hands pulling apart: one has to give, or they would store up a pull
      const hit = this._handCast(h.pos, d, out, h);
      copy(h.pos, out);
      if (hit && !(launched && !n)) h.touching = true;
      if (h.touching && len(sub(t, h.pos, d)) > p.unstickDist * s) {
        // Anchor left far behind: free the hand if there is a clear line from the head.
        if (!w.sphereCast(this.head, p.handRadius * s, sub(t, this.head, d), this.mask)) { copy(h.pos, t); h.touching = false; }
      }
      if (len(sub(h.pos, this.head, d)) > (p.maxArm + 0.1) * s) { this._placeHand(i); h.touching = false; } // caught behind something: arms do not stretch
      copy(h.prevLocal, input.hands[i]);
    }

    // 7. store the velocity the body will carry if both hands let go next frame
    if (n) {
      const a = set(T.a, 0, 0, 0); for (const e of this.hist) madd(a, e, e.dt / sum);
      const F = this.flow; a.x -= F.x; a.z -= F.z; this.entry.x -= F.x; this.entry.z -= F.z; // against the belt, if there is one
      copy(this.glide, a);
      const sp = len(a), max = p.maxJumpSpeed * this.boost, en = dot(this.entry, touchN);
      const came = Math.hypot(this.entry.x - en * touchN.x, this.entry.y - en * touchN.y, this.entry.z - en * touchN.z);
      if (sp > p.velocityLimit) { // boost only what this push added to the speed the player arrived with
        const out = Math.min(max, sp + Math.min((p.jumpMultiplier * this.boost - 1) * sp, Math.max(0, sp - came)));
        scale(copy(this.vel, a), out / sp);
      } else set(this.vel, 0, 0, 0);
      this.vel.x += F.x; this.vel.z += F.z; this.entry.x += F.x; this.entry.z += F.z;
    }

    // 8. failsafe: never leave the map
    if (!finite3(this.head) || !w.inBounds(this.head)) { this.resets++; this.teleport(this.safe, this.yaw, input); }
    else if (this.grounded && (this.safeT += dt) > 0.5) { this.safeT = 0; copy(this.safe, this.head); }
  }

  /** Primitive whose surface is within `gap` of a sphere (normal left in primNormal), else null. */
  _near(q, r, gap) {
    const R = r + gap, c = this.world.query(q.x - R, q.y - R, q.z - R, q.x + R, q.y + R, q.z + R, this.mask);
    for (let i = 0; i < c.length; i++) if (primDist(c[i], q.x, q.y, q.z) < R) return c[i];
    return null;
  }

  _lift(y) {
    if (y <= 0) return;
    const d = set(T.a, 0, y, 0), hit = this.world.sphereCast(this.head, this.p.headRadius * this.size, d, this.mask);
    this.head.y += y * (hit ? hit.t : 1);
  }

  /** Water changes nothing about how one moves. It only takes note: whether the eyes are under (sunk), and a splash for whatever goes in, body or hand. */
  _water(dt) {
    this.sunk = false; const ws = this.world.water, wet = (this.wet ??= [null, null, null]); if (!ws) return; const P = [this.hands[0].pos, this.hands[1].pos, { x: this.head.x, y: this.head.y - 0.38 * this.size, z: this.head.z }], pool = (p) => ws.find((q) => p.x > q[0] && p.z > q[1] && p.x < q[2] && p.z < q[3] && p.y < q[4] && p.y > q[5]);
    P.forEach((p, i) => { const q = pool(p), was = wet[i]; if (q && was && !was.in && !(i < 2 && this.hands[i].lost)) { const v = Math.hypot(p.x - was.x, p.y - was.y, p.z - was.z) / dt; if (v > 0.25 && v < 40) this.events.push({ type: 'splash', big: i === 2, speed: v, pos: { x: p.x, y: q[4], z: p.z } }); } wet[i] = { x: p.x, y: p.y, z: p.z, in: !!q }; }); this.sunk = !!pool(this.head);
  }
}
