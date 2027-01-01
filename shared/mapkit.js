// Map construction kit.
// Levels start as solid matter; `air` carves space and `solid` puts matter back. Colliders and
// render faces both come from the same grid, so walls can never have gaps, and the outside of
// the map is always solid. Free-form props (rotated boxes, cylinders, spheres) go on top.
import { CollisionWorld, BOX, CYL, SPHERE, MASK_ALL } from './collision.js';
import { eulerMat, rng, hashStr, v3 } from './math.js';

// layer = slice of the texture array; snd = contact sound family
export const MATS = {
  concrete: { layer: 0, snd: 'stone' }, metal: { layer: 1, snd: 'metal' }, tile: { layer: 2, snd: 'tile' },
  rust: { layer: 3, snd: 'metal' }, rock: { layer: 4, snd: 'stone' }, dirt: { layer: 5, snd: 'dirt' },
  planks: { layer: 6, snd: 'wood' }, bark: { layer: 7, snd: 'wood' }, grass: { layer: 8, snd: 'dirt' },
  marble: { layer: 9, snd: 'tile' }, plaster: { layer: 10, snd: 'stone' }, grate: { layer: 11, snd: 'metal' },
  glass: { layer: 12, snd: 'glass', slip: 0.12 }, carpet: { layer: 13, snd: 'dirt' }, lamp: { layer: 14, snd: 'metal' },
  brick: { layer: 15, snd: 'stone' }, leaves: { layer: 16, snd: 'dirt' }, crystal: { layer: 17, snd: 'glass' },
  hazard: { layer: 18, snd: 'metal' }, paint: { layer: 19, snd: 'wood' }, wallpaper: { layer: 23, snd: 'wood' }, ceiling: { layer: 24, snd: 'wood' }, damp: { layer: 25, snd: 'dirt' }, pool: { layer: 26, snd: 'tile' }, none: { layer: 0, snd: 'stone', hidden: true },
};
/** Colours a prop can be given with `c`. They multiply its texture; `paint` is a plain, slightly worn white made for this. */
export const TINTS = {
  white: [1, 1, 1], cream: [0.95, 0.87, 0.7], grey: [0.5, 0.5, 0.52], dark: [0.2, 0.2, 0.23], black: [0.07, 0.07, 0.08], red: [0.75, 0.13, 0.1], crimson: [0.42, 0.05, 0.07], orange: [0.92, 0.42, 0.1], yellow: [0.95, 0.76, 0.2], gold: [1, 0.72, 0.28],
  lime: [0.55, 0.8, 0.25], green: [0.2, 0.5, 0.22], forest: [0.1, 0.28, 0.14], teal: [0.12, 0.5, 0.5], sky: [0.42, 0.7, 0.92], blue: [0.14, 0.3, 0.68], navy: [0.08, 0.12, 0.3], purple: [0.38, 0.18, 0.55], pink: [0.92, 0.45, 0.6], brown: [0.36, 0.22, 0.13],
  tan: [0.68, 0.52, 0.34], rust: [0.55, 0.26, 0.12], moss: [0.45, 0.6, 0.3], bone: [0.86, 0.8, 0.66], pale: [1.45, 1.4, 1.35], shade: [0.6, 0.58, 0.58], water: [0.07, 0.1, 0.12], fern: [1.5, 1.9, 1.2], autumn: [2.6, 1.5, 0.7],
};
export const TINT_ID = Object.fromEntries(Object.keys(TINTS).map((k, i) => [k, i + 1]));
const VENT = 1.75; // clear width and height of a duct: the monster's body needs about 1.4
const snap = (v) => Math.round(v * 4) / 4;

const DUCT = { floor: 'grate', wall: 'metal', ceil: 'metal', plain: true };
export class MapBuilder {
  constructor(id, meta) {
    this.id = id; this.meta = meta; this.r = rng(hashStr(id) + (meta.seed || 0));
    this.ops = []; this.props = []; this.lights = [];
    this.spawns = []; this.monsterSpawns = []; this.relays = []; this.cells = []; this.exits = []; this.doors = []; this.water = []; this.vents = []; this.strips = []; this.mirrors = []; this.screens = []; this.bench = []; this.exhibits = []; this.hall = null; this.fit = null;
    this.def = { floor: 'concrete', wall: 'concrete', ceil: 'concrete' };
  }
  mats(floor, wall, ceil) { this.def = { floor, wall, ceil }; return this; }
  air(x0, y0, z0, x1, y1, z1, m) { this.ops.push({ air: true, b: this._b(x0, y0, z0, x1, y1, z1), m: { ...this.def, ...m } }); return this; }
  solid(x0, y0, z0, x1, y1, z1, mat) { this.ops.push({ air: false, b: this._b(x0, y0, z0, x1, y1, z1), mat }); return this; }
  _b(a, b, c, d, e, f) { return [Math.min(a, d), Math.min(b, e), Math.min(c, f), Math.max(a, d), Math.max(b, e), Math.max(c, f)].map(snap); }

  /** Rounded cavern: stacked, narrowing tiers of box unions. */
  cavern(cx, y0, cz, r, h, m) {
    const tiers = [[0, 0.45, 1], [0.4, 0.75, 0.86], [0.7, 1, 0.6]];
    for (const [a, b, k] of tiers) for (const t of [0.35, 0.785, 1.22]) {
      const w = Math.cos(t) * r * k * 1.06, d = Math.sin(t) * r * k * 1.06;
      this.air(cx - w, y0 + h * a, cz - d, cx + w, y0 + h * b, cz + d, m);
    }
    return this;
  }
  /** Stepped tunnel between two floor points (one axis-aligned box per metre). */
  tunnel(ax, ay, az, bx, by, bz, w, h, m) {
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az)));
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = ax + (bx - ax) * t, y = Math.round((ay + (by - ay) * t) * 2) / 2, z = az + (bz - az) * t;
      this.air(x - w / 2, y, z - w / 2, x + w / 2, y + h, z + w / 2, m);
    }
    return this;
  }

  /** Looking-glass standing against a wall that faces -z; z is the face of the glass. */
  /** A screen facing +z. */
  screen(x, y, z, w, h) { this.screens.push({ x, y, z, w, h }); return this.box(x, y, z - 0.06, w, h, 0.1, 'none', { noShadow: true }); }
  mirror(x, y, z, w, h) { this.mirrors.push({ x, y, z, w, h }); return this.box(x, y, z + 0.06, w, h, 0.1, 'none', { noShadow: true }); }

  /** Trim that follows every wall: `rules` maps a wall material (or '*') to { foot, head } strips of { h, d, mat, c }, and `rubble` stones per metre. */
  trim(rules) { this.trims = rules; return this; }

  // --- props. (x,z) is the centre and y the *base* for box/cyl; sphere uses its centre.
  prop(p) { this.props.push(p); return p; }
  box(x, y, z, w, h, d, mat, o = {}) {
    const m = o.rx || o.ry || o.rz ? eulerMat(o.rx || 0, o.ry || 0, o.rz || 0) : undefined;
    return this.prop({ t: BOX, x, y: y + h / 2, z, hx: w / 2, hy: h / 2, hz: d / 2, m, mat, ...o });
  }
  cyl(x, y, z, r, h, mat, o = {}) { return this.prop({ t: CYL, x, y: y + h / 2, z, r, hy: h / 2, mat, ...o }); }
  sphere(x, y, z, r, mat, o = {}) { return this.prop({ t: SPHERE, x, y, z, r, mat, ...o }); }
  /** Round beam from a to b. */
  beam(a, b, r, mat, o = {}) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d), y = d.map((q) => q / L);
    const s = Math.abs(y[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    let x = [y[1] * s[2] - y[2] * s[1], y[2] * s[0] - y[0] * s[2], y[0] * s[1] - y[1] * s[0]]; const l = Math.hypot(...x); x = x.map((q) => q / l);
    const z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
    return this.prop({ t: CYL, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, z: (a[2] + b[2]) / 2, r, hy: L / 2, m: [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]], mat, ...o });
  }
  /** Flat plank/ramp from a to b (points on its top surface). */
  ramp(a, b, w, mat, th = 0.2, o = {}) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz), ry = Math.atan2(dx, dz), rx = -Math.asin(dy / L);
    const m = eulerMat(rx, ry, 0);
    return this.prop({ t: BOX, x: (a[0] + b[0]) / 2 - m[1] * th / 2, y: (a[1] + b[1]) / 2 - m[4] * th / 2, z: (a[2] + b[2]) / 2 - m[7] * th / 2, hx: w / 2, hy: th / 2, hz: L / 2, m, mat, ...o });
  }
  /** Light source. group 0 = steady, 1..3 = flicker groups. */
  light(x, y, z, color, power = 1, radius = 10, group = 0) { this.lights.push({ x, y, z, color, power, radius, group }); return this; }
  /** Ceiling fixture + light just beneath it. */
  lamp(x, y, z, color, power, radius, group = 0, w = 1.2, d = 0.3) {
    this.box(x, y - 0.12, z, w, 0.12, d, 'lamp', { em: group + 1, tint: color, collide: false, noShadow: true });
    return this.light(x, y - 0.35, z, color, power, radius, group);
  }
  /** Duct along its longer side, centred on the box given. Wide enough for the monster to follow a runner in. */
  vent(x0, y, z0, x1, z1) {
    [x0, x1] = [Math.min(x0, x1), Math.max(x0, x1)]; [z0, z1] = [Math.min(z0, z1), Math.max(z0, z1)]; const X = x1 - x0 > z1 - z0, h = VENT / 2, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    if (X) this.air(x0, y, cz - h, x1, y + VENT, cz + h, DUCT); else this.air(cx - h, y, z0, cx + h, y + VENT, z1, DUCT);
    this.vents.push({ X, a: X ? x0 : z0, b: X ? x1 : z1, c: snap((X ? cz : cx) - h) + h, y: snap(y), runs: [] }); return this;
  }
  /** Find where each duct is really enclosed, and frame those mouths. */
  _finishVents(solid) {
    const h = VENT / 2; for (const v of this.vents) {
      const P = (t, side, y) => (v.X ? solid(t, y, v.c + side) : solid(v.c + side, y, t)), shut = (t) => P(t, -h - 0.1, v.y + h) && P(t, h + 0.1, v.y + h) && P(t, 0, v.y - 0.1) && P(t, 0, v.y + VENT + 0.1);
      let from = null; for (let t = v.a + 0.125; t <= v.b + 0.13; t += 0.25) { const on = t < v.b && shut(t); if (on && from === null) from = t - 0.125; if (!on && from !== null) { v.runs.push([from, t - 0.125]); from = null; } }
      for (const [a, b] of v.runs) for (const [t, d] of [[a, 1], [b, -1]]) {
        const box = (along, up, across, l, hh, w, mat, o) => (v.X ? this.box(t + along * d, v.y + up, v.c + across, l, hh, w, mat, o) : this.box(v.c + across, v.y + up, t + along * d, w, hh, l, mat, o)), N = { collide: false, noShadow: true };
        for (const s of [-1, 1]) { box(-0.03, 0, s * (h + 0.05), 0.1, VENT, 0.14, 'metal', N); for (const k of [0.15, 0.5, 0.85]) box(-0.09, VENT * k, s * (h + 0.05), 0.04, 0.05, 0.05, 'metal', { ...N, c: 'dark' }); } box(-0.03, VENT - 0.02, 0, 0.1, 0.14, VENT + 0.24, 'metal', N); box(-0.03, -0.12, 0, 0.1, 0.14, VENT + 0.24, 'metal', N);
        for (let q = 0.9; q < (b - a) / 2; q += 1.5) box(q, VENT - 0.05, 0, 0.06, 0.05, VENT, 'metal', { ...N, c: 'dark' }); // seams
      }
    }
  }
  /** Sliding security door filling an opening; slides up when open. */
  door(x, y, z, w, h, axis = 'x', mode = 'auto') { this.doors.push({ id: this.doors.length, x, y, z, w, h, axis, mode }); return this; }
  spawn(x, y, z, yaw = 0) { this.spawns.push({ x, y: y + 0.55, z, yaw }); return this; }
  mspawn(x, y, z, yaw = 0) { this.monsterSpawns.push({ x, y: y + 1.1, z, yaw }); return this; }
  relay(x, y, z) {
    this.cyl(x, y, z, 0.3, 0.12, 'metal').goal = true; this.cyl(x, y + 0.12, z, 0.13, 0.7, 'metal').goal = true;
    this.relays.push({ x, y: y + 0.98, z }); return this;
  }
  /** A place where a computer can stand, with nothing there yet. */
  spot(x, y, z) { this.relays.push({ x, y: y + 0.98, z }); return this; }
  /** For a bigger map: take away the pedestals and the ways out it has. Where the pedestals stood are places for computers now, but for those with no room to sit (not: which). */
  bare(not = []) { this.props = this.props.filter((p) => !p.goal); this.exits = []; this.relays = this.relays.filter((_, i) => !not.includes(i)); return this; }
  cell(x, y, z) { this.cells.push({ x, y: y + 0.55, z }); return this; }
  exit(x, y, z, axis = 'x') {
    for (const s of [-1, 1]) this.box(x + (axis === 'x' ? s * 1.5 : 0), y, z + (axis === 'x' ? 0 : s * 1.5), 0.3, 2.9, 0.3, 'hazard').goal = true;
    this.box(x, y + 2.7, z, axis === 'x' ? 3.3 : 0.3, 0.3, axis === 'x' ? 0.3 : 3.3, 'hazard').goal = true;
    this.exits.push({ x, y: y + 1, z, axis }); return this;
  }

  build() {
    // 1. rasterise ops on an irregular grid
    const ext = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
    for (const o of this.ops) if (o.air) for (let i = 0; i < 3; i++) { ext[i] = Math.min(ext[i], o.b[i]); ext[i + 3] = Math.max(ext[i + 3], o.b[i + 3]); }
    const PAD = 1.5, ax = [0, 1, 2].map((i) => {
      const s = new Set([ext[i] - PAD, ext[i], ext[i + 3], ext[i + 3] + PAD]);
      for (const o of this.ops) for (const k of [i, i + 3]) if (o.b[k] > ext[i] && o.b[k] < ext[i + 3]) s.add(o.b[k]);
      return [...s].sort((a, b) => a - b);
    });
    const [X, Y, Z] = ax, nx = X.length - 1, ny = Y.length - 1, nz = Z.length - 1;
    const cell = new Int16Array(nx * ny * nz); // <=0 solid (0 default, -k = op k), >0 air op index+1
    const idx = (x, y, z) => (x * ny + y) * nz + z;
    this.ops.forEach((o, k) => {
      const lo = [0, 1, 2].map((i) => lower(ax[i], o.b[i])), hi = [0, 1, 2].map((i) => lower(ax[i], o.b[i + 3]));
      const v = o.air ? k + 1 : -(k + 1);
      for (let x = lo[0]; x < Math.min(hi[0], nx); x++) for (let y = lo[1]; y < Math.min(hi[1], ny); y++) { const b = idx(x, y, 0); cell.fill(v, b + lo[2], b + Math.min(hi[2], nz)); }
    });
    const cellAt = (x, y, z) => { const p = [x, y, z].map((v, i) => lower(ax[i], v + 2e-6) - 1); return p[0] < 0 || p[1] < 0 || p[2] < 0 || p[0] >= nx || p[1] >= ny || p[2] >= nz ? 0 : cell[idx(...p)]; };
    this._finishVents((x, y, z) => cellAt(x, y, z) <= 0);
    // 2. merge solid cells into large boxes, keeping only those that touch air
    let near = new Uint8Array(cell.length); for (let i = 0; i < near.length; i++) if (cell[i] > 0) near[i] = 1;
    for (const [n, step] of [[nz, 1], [ny, nz], [nx, ny * nz]]) { const o = near; near = o.slice(); for (let i = 0; i < o.length; i++) if (o[i]) { const k = ((i / step) | 0) % n; if (k) near[i - step] = 1; if (k < n - 1) near[i + step] = 1; } } // air and all that touches it, one direction after another
    const used = new Uint8Array(cell.length), prims = [];
    // surface material of a merged solid = its own, else that of the air it borders (for sound/slip)
    const can = (i) => cell[i] <= 0 && !used[i];
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) for (let z = 0; z < nz; z++) {
      const i0 = idx(x, y, z); if (!can(i0) || !near[i0]) continue;
      const v = cell[i0], ok = (i) => can(i) && cell[i] === v;
      let z1 = z + 1; while (z1 < nz && ok(idx(x, y, z1))) z1++;
      let x1 = x + 1; grow: while (x1 < nx) { for (let c = z; c < z1; c++) if (!ok(idx(x1, y, c))) break grow; x1++; }
      let y1 = y + 1; growY: while (y1 < ny) { for (let a = x; a < x1; a++) for (let c = z; c < z1; c++) if (!ok(idx(a, y1, c))) break growY; y1++; }
      for (let a = x; a < x1; a++) for (let b = y; b < y1; b++) for (let c = z; c < z1; c++) used[idx(a, b, c)] = 1;
      let mat = v < 0 ? this.ops[-v - 1].mat : undefined;
      if (!mat) { // whichever neighbour is air decides
        const up = y1 < ny ? cell[idx(x, y1, z)] : 0, dn = y > 0 ? cell[idx(x, y - 1, z)] : 0;
        mat = up > 0 ? this.ops[up - 1].m.floor : dn > 0 ? this.ops[dn - 1].m.ceil : this.def.wall;
      }
      prims.push({ t: BOX, x: (X[x] + X[x1]) / 2, y: (Y[y] + Y[y1]) / 2, z: (Z[z] + Z[z1]) / 2, hx: (X[x1] - X[x]) / 2, hy: (Y[y1] - Y[y]) / 2, hz: (Z[z1] - Z[z]) / 2, mat, grid: true });
    }
    for (const p of this.props) if (p.collide !== false) prims.push(p);
    for (const p of prims) { const m = MATS[p.mat]; p.slip = m.slip; p.snd = m.snd; p.mask ??= MASK_ALL; }
    const solidFlags = { X, Y, Z, nx, ny, nz, cell, idx };
    const { id, meta, ops, props, strips, vents, mirrors, screens, bench, exhibits, hall, fit, lights, spawns, monsterSpawns, relays, cells, exits, doors, water } = this;
    return { id, meta, bounds: ext, prims, grid: solidFlags, ops, props, strips, vents, mirrors, screens, bench, exhibits, hall, fit, lights, spawns, monsterSpawns, relays, cells, exits, doors, water,
      /** Wall trim and rubble: only for looks and slow to work out, so only the bake asks for it. */
      decorate: () => { if (this.trims) this._trim(X, Y, Z, cell, idx); this.trims = null; } };
  }
  _trim(X, Y, Z, cell, idx) {
    const nx = X.length - 1, ny = Y.length - 1, nz = Z.length - 1, at = (x, y, z) => (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz ? 0 : cell[idx(x, y, z)]), R = rng(hashStr(this.id) + 5), N = { collide: false, noShadow: true };
    for (const alongX of [true, false]) for (const s of [-1, 1]) for (let y = 0; y < ny; y++) { // a wall edge: air, solid beside it, and solid below (foot) or above (head)
      const nu = alongX ? nx : nz, nw = alongX ? nz : nx, U = alongX ? X : Z, W = alongX ? Z : X, get = (u, yy, w) => (alongX ? at(u, yy, w) : at(w, yy, u));
      for (let w = 0; w < nw; w++) for (const where of ['foot', 'head']) {
        let from = -1, rule = null; for (let u = 0; u <= nu; u++) {
          let q = null; const c = u < nu ? get(u, y, w) : 0; if (c > 0) { const side = get(u, y, w + s), m = this.ops[c - 1].m; if (side <= 0 && !m.plain && get(u, y + (where === 'foot' ? -1 : 1), w) <= 0) q = this.trims[(side < 0 && this.ops[-side - 1].mat) || m.wall]?.[where] || null; }
          if (q === rule) continue; if (rule) this._strip(alongX, s, U[from], U[u], where === 'foot' ? Y[y] : Y[y + 1], s > 0 ? W[w + 1] : W[w], where, rule, R, N); rule = q; from = u;
        }
      }
    }
  }
  _strip(X, s, a, b, y, wall, where, q, R, N) {
    if (q.h && b - a > 0.2) this.strips.push({ X, s, a, b, y0: where === 'foot' ? y : y - q.h, y1: where === 'foot' ? y + q.h : y, wall, d: q.d, mat: q.mat, c: q.c, foot: where === 'foot' });
    if (q.stones) for (let t = a + R() / q.stones; t < b; t += (0.5 + R()) / q.stones) { const z = (0.12 + R() * R() * 0.42) * (q.size || 1), o = wall - s * z * 0.35, clear = !this.mirrors.some((m) => X && Math.abs(wall - m.z) < 0.6 && Math.abs(t - m.x) < m.w / 2 + 0.7), k = [z * (1 + R() * 0.7), z * (0.6 + R() * 0.6), z * (0.8 + R() * 0.5)], e = { ...N, rx: R() * 0.8 - 0.4, ry: R() * 3, rz: R() * 0.8 - 0.4, c: q.c, small: true }; if (where === 'foot') clear && this.box(X ? t : o, y - k[1] * 0.3, X ? o : t, ...k, q.mat, e); else if (R() < 0.6) this.prop({ t: 3, x: X ? t : o, y: y + 0.05, z: X ? o : t, r: z * 0.45, h: -(0.3 + R() * 1.1) * (q.size || 1), mat: q.mat, seg: 5, c: q.c, ...N }); }
  }
}
function lower(a, v) { let l = 0, h = a.length; while (l < h) { const m = (l + h) >> 1; if (a[m] < v - 1e-6) l = m + 1; else h = m; } return l; }

export function doorPrim(d) {
  return { t: BOX, x: d.x, y: d.y + d.h / 2, z: d.z, hx: d.axis === 'x' ? d.w / 2 : 0.12, hy: d.h / 2, hz: d.axis === 'x' ? 0.12 : d.w / 2, mat: 'hazard', snd: 'metal', door: d.id };
}
/** Collision world for a built map. withDoors adds movable door prims at world.doorPrims[id]. */
export function makeWorld(map, withDoors = false) {
  const w = new CollisionWorld(map.prims.map((p) => ({ ...p })), map.bounds);
  if (map.water.length) w.water = map.water;
  w.doorPrims = [];
  if (withDoors) for (const d of map.doors) w.doorPrims.push(w.add(doorPrim(d), [0, d.h, 0]));
  return w;
}
export const ground = (x, y, z) => v3(x, y, z);
