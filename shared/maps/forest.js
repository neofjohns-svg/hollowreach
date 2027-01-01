// Dark Forest: trees to climb, a treetop walkway network, cabins and passages underneath.
import { MapBuilder } from '../mapkit.js'; import dress from './detail/forest.js';
export default (more) => {
  const b = new MapBuilder('forest', { fog: [0.035, 0.05, 0.062], far: 40, ambient: [0.06, 0.075, 0.09], amb: 'wind', horror: { far: [15, 8.5], beast: 15.5, fog: [0.046, 0.057, 0.067], step: 'leaves', power: ['gust', 'gust'], runner: true }, sun: { dir: [0.42, 0.8, -0.3], color: [0.3, 0.42, 0.62], power: 0.55 }, sky: true });
  const r = b.r, FIRE = [1, 0.55, 0.22], BLUE = [0.35, 0.75, 1], COLD = [0.6, 0.8, 1];
  b.mats('grass', 'rock', 'none');
  b.air(-43, 0, -43, 43, 17, 43);
  // cliffs: ragged edge, some low enough to climb onto
  for (let i = 0; i < 44; i++) {
    const s = i % 4, t = -43 + Math.floor(i / 4) * 8, d = 1.5 + r() * 3.5, h = r() < 0.4 ? 2 + r() * 3 : 17;
    if (s === 0) b.solid(t, 0, -43, t + 8, h, -43 + d, 'rock'); else if (s === 1) b.solid(t, 0, 43 - d, t + 8, h, 43, 'rock');
    else if (s === 2) b.solid(-43, 0, t, -43 + d, h, t + 8, 'rock'); else b.solid(43 - d, 0, t, 43, h, t + 8, 'rock');
  }
  // --- underground passages
  b.mats('dirt', 'rock', 'rock');
  b.air(-4, -5, -4, 5, -1.5, 5);                                               // root chamber beneath the great tree
  b.tunnel(-4, -5, 0, -24, -5, -20, 2.5, 2.5).tunnel(4, -5, 2, 25, -5, 21, 2.5, 2.5).tunnel(0, -5, 4, -20, -5, 26, 2.5, 2.5).tunnel(3, -5, -4, 25, -5, -23, 2.5, 2.5);
  b.tunnel(25, -5, 21, 34, -4, 4, 2.5, 2.5).tunnel(34, -4, 4, 25, -5, -23, 2.5, 2.5).tunnel(-24, -5, -20, -34, -4.5, 2, 2.5, 2.5).tunnel(-34, -4.5, 2, -20, -5, 26, 2.5, 2.5);
  b.air(-26, -5, -22, -21, -2, -17, { wall: 'brick' }).air(22, -5, 18, 28, -2, 24, { wall: 'brick' }).air(-23, -5, 23, -17, -2, 29, { wall: 'brick' }).air(22, -5, -26, 28, -2, -20, { wall: 'brick' }); // cellars
  const hole = (x, z, w = 2) => { b.air(x - w / 2, -4, z - w / 2, x + w / 2, 0.25, z + w / 2, { floor: 'dirt' }); };
  hole(-22.5, -18.5, 1.75); hole(24, 22, 1.75); hole(-19, 25, 1.75); hole(26.5, -22, 1.75);    // cellar hatches in the cabins
  hole(4, 0, 2); hole(-3, 3.5, 2);                                                            // between the great roots
  b.tunnel(34, -4, 4, 39, 0, 10, 2.5, 2.75).tunnel(-34, -4.5, 2, -39, 0, 8, 2.5, 2.75);         // cave mouths by the cliffs
  for (const [x, z] of [[-22.5, -18.5], [24, 22], [-19, 25], [26.5, -22], [4, 0], [-3, 3.5]]) { b.box(x + 0.75, -4.95, z, 0.5, 2.2, 0.9, 'planks'); b.box(x - 0.75, -1.6, z, 0.35, 0.15, 1.2, 'planks'); }
  b.vent(-6, -5, 12.5, -5, 24); b.vent(14, -5, -4.5, 24, -3.5); b.air(-8, -5, 23, 6, -2.5, 25.5).air(-22, -5, 23, -6, -2.5, 25.5).air(4, -5, -5, 15, -2.5, -2.5).air(23, -5, -22, 25.5, -2.5, -3); b.air(-7, -5, 8, -4, -2.5, 13.5);
  // --- rolling ground (huge half-buried spheres)
  const HILLS = [[-12, -30, 26, 2.2], [14, 32, 24, 2], [-32, -8, 18, 1.8], [12, -12, 16, 1.3], [-10, 14, 15, 1.2], [36, -10, 14, 1.5]]; for (const [x, z, R, h] of HILLS) b.sphere(x, h - R, z, R, 'grass', { cap: -0.2 });
  // --- the great tree
  b.cyl(0.6, 0, 0.6, 1.9, 16.5, 'bark', { seg: 14 });
  for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.55; b.beam([0.6 + Math.cos(a) * 1.4, 1.5, 0.6 + Math.sin(a) * 1.4], [0.6 + Math.cos(a) * 4.6, -0.2, 0.6 + Math.sin(a) * 4.6], 0.42, 'bark'); }
  for (let i = 0; i < 11; i++) { const a = i * 1.25, y = 1.9 + i * 0.75; b.box(0.6 + Math.cos(a) * 2.2, y, 0.6 + Math.sin(a) * 2.2, 1.3, 0.35, 1, 'leaves', { ry: -a }); }
  b.cyl(0.6, 10, 0.6, 3.6, 0.25, 'planks', { seg: 14 }); b.cyl(0.6, 6, 0.6, 3.3, 0.25, 'planks', { seg: 14 });
  // --- treetop platforms and bridges
  const hubs = [[-14, -10], [12, -16], [17, 6], [2, 19], [-16, 13], [-28, -2], [29, -8], [-6, -26], [26, 28], [-27, 32]], hy = [5.5, 6, 5, 5.5, 6, 5, 5.5, 5, 5, 5.5];
  hubs.forEach(([x, z], i) => { const y = hy[i]; b.cyl(x, 0, z, 0.6, 15, 'bark', { seg: 10 }); b.cyl(x, y - 0.2, z, 2.4, 0.2, 'planks', { seg: 10 }); for (let k = 0; k < Math.ceil((y - 1.4) / 1.1); k++) { const a = k * 1.4 + i; b.box(x + Math.cos(a) * 0.85, 1 + k * 1.1, z + Math.sin(a) * 0.85, 0.75, 0.14, 0.5, 'planks', { ry: -a }); } });
  const bridge = (i, j, broken) => {
    const A = i < 0 ? [0.6, 0.6] : hubs[i], C = hubs[j], ya = i < 0 ? 6.25 : hy[i], yb = hy[j], dx = C[0] - A[0], dz = C[1] - A[1], L = Math.hypot(dx, dz), ra = i < 0 ? 3.2 : 2.2, u = [dx / L, dz / L];
    const P = (t) => [A[0] + u[0] * t, ya + (yb - ya) * ((t - ra) / (L - ra - 2.2)) - Math.sin(Math.PI * (t - ra) / (L - ra - 2.2)) * 0.5, A[1] + u[1] * t], n = 5, S = (L - ra - 2.2) / n;
    for (let k = 0; k < n; k++) if (!(broken && k === 2)) b.ramp(P(ra + k * S), P(ra + (k + 1) * S), 1.1, 'planks', 0.12);
    for (const s of [-0.6, 0.6]) { const q = (t) => { const p = P(t); return [p[0] - u[1] * s, p[1] + 0.9, p[2] + u[0] * s]; }; b.beam(q(ra), q(L - 2.2), 0.035, 'bark', { noShadow: true, seg: 4 }); }
  };
  bridge(-1, 0); bridge(-1, 2); bridge(-1, 3); bridge(0, 5); bridge(0, 7, true); bridge(1, 6); bridge(2, 6, true); bridge(-1, 1); bridge(3, 4); bridge(4, 5); bridge(3, 8, true); bridge(4, 9, true);
  // --- cabins (door, windows, hatch to the cellar, loft you can climb onto)
  const cabin = (x, z, w, d, side) => {
    const H = 3, T = 0.2, W = 'planks', gap = 1.7;
    for (const s of [-1, 1]) {
      const X = x + s * w / 2; b.box(X, 0, z, T, 0.9, d, W); b.box(X, 2.1, z, T, H - 2.1, d, W); for (const q of [-1, 1]) b.box(X, 0.9, z + q * (d / 2 - (d - 1.4) / 4), T, 1.2, (d - 1.4) / 2, W);
      const Z = z + s * d / 2; if (s === side) { for (const q of [-1, 1]) b.box(x + q * (gap / 2 + (w - gap) / 4), 0, Z, (w - gap) / 2, H, T, W); b.box(x, 2.3, Z, gap, H - 2.3, T, W); } else { b.box(x - w / 4 - 0.4, 0, Z, w / 2 - 0.8, H, T, W); b.box(x + w / 4 + 0.4, 0, Z, w / 2 - 0.8, H, T, W); b.box(x, 0, Z, 1.6, 1, T, W); }
      b.box(x + s * w * 0.27, H + 0.55, z, w * 0.62, 0.18, d + 0.8, 'planks', { rz: -s * 0.42 });
    }
    b.box(x - w * 0.3, 0, z - d * 0.3, 1.6, 0.9, 1, 'planks'); b.box(x + w * 0.33, 0, z + d * 0.25, 1, 1.8, 0.6, 'planks');
    b.light(x, 2.6, z, FIRE, 1.3, 10, x > 0 ? 1 : 0); b.cyl(x, 2.55, z, 0.12, 0.28, 'lamp', { em: x > 0 ? 2 : 1, tint: FIRE, collide: false, noShadow: true, seg: 6 });
  };
  const CABINS = [[-23.5, -19.5, 7, 6, 1], [25, 21, 7, 6.5, -1], [-20, 26, 6.5, 7, -1], [25, -23, 7, 6.5, 1]], limbs = []; for (const c of CABINS) cabin(...c);
  // --- forest: thick trunks whose long limbs reach for their neighbours, so the canopy is a route of its own
  const cabins = [[-23.5, -19.5, 5.6], [25, 21, 5.6], [-20, 26, 5.6], [25, -23, 5.6]];
  const taken = [[0.6, 0.6, 6], ...cabins.map((c) => [c[0], c[1], 6.4]), [33, 33, 6], [-34, -34, 4.5], [-33, 12, 4], [12, -36.5, 4], [36, -18, 4], [39, 10, 4], [-39, 8, 4], ...hubs.map((h) => [...h, 4.6])], spots = [];
  for (let i = 0; i < 4000 && spots.length < 50; i++) { const x = r() * 76 - 38, z = r() * 76 - 38; if (taken.some((q) => Math.hypot(q[0] - x, q[1] - z) < q[2])) continue; taken.push([x, z, 5.4]); spots.push([x, z]); }
  const crown = (x, y, z, R, h) => { b.prop({ t: 3, x, y, z, r: R, h, mat: 'leaves', collide: false, noShadow: true, seg: 7 }); };
  const trees = spots.map(([x, z]) => ({ x, z, R: 0.42 + r() * 0.28, h: 11.5 + r() * 3.5, dirs: [] }));
  let inside = (x, z) => Math.abs(x) <= 38.5 && Math.abs(z) <= 38.5;
  const limb = (t, a, y, L) => { // two stout segments: rises from the trunk, then levels out into a runway
    const at = (d, up) => [t.x + Math.cos(a) * d, y + up, t.z + Math.sin(a) * d], k = L * 0.45;
    for (let d = 1; d <= L; d += 0.5) { const q = at(d, 0); if (!inside(q[0], q[2]) || (y < 4.6 && cabins.some((c) => Math.hypot(c[0] - q[0], c[1] - q[2]) < c[2] - 0.6))) return false; }
    b.beam(at(t.R * 0.4, -0.35), at(k, 0.25), 0.32, 'bark', { seg: 7 }); b.beam(at(k - 0.12, 0.25), at(L, 0.45), 0.27, 'bark', { seg: 6, noShadow: true }); t.dirs.push(a); limbs.push({ a, at: (f) => at(k + (L - k) * f, 0.05 + 0.2 * f) }); return true;
  };
  const GAP = 0.6, links = []; // open air left between two facing limbs
  const grow = (trees, hubs, hy) => trees.forEach((t, i) => {
    b.cyl(t.x, -0.3, t.z, t.R, t.h, 'bark', { seg: 9 });
    const near = trees.map((o, j) => ({ o, j, d: Math.hypot(o.x - t.x, o.z - t.z) })).filter((q) => q.j !== i && q.d < 13).sort((p, q) => p.d - q.d).slice(0, 4);
    for (const { o, j, d } of near) { const id = Math.min(i, j) + '-' + Math.max(i, j); if (links.includes(id)) continue; const tier = links.length % 3, y = (cabins.some((c) => Math.hypot(c[0] - (t.x + o.x) / 2, c[1] - (t.z + o.z) / 2) < 8) ? [4.8, 5.6, 6.6] : [2.3, 4.3, 6.3])[tier] + r() * 0.4, L = (d - GAP) / 2, a = Math.atan2(o.z - t.z, o.x - t.x); links.push(id); limb(t, a, y, L); limb(o, a + Math.PI, y + (r() - 0.5) * 0.5, L); }
    // reach for the nearest walkway platform too
    hubs.forEach(([x, z], k) => { const d = Math.hypot(x - t.x, z - t.z); if (d < 11) limb(t, Math.atan2(z - t.z, x - t.x), hy[k] - 0.1, d - 2.4 - 0.8); });
    // and fill any bare side, low enough to jump onto from the ground
    for (let k = 0; k < 2; k++) { const a = i * 2.4 + k * 2.6, clear = t.dirs.every((q) => Math.cos(q - a) < 0.75); if (clear) limb(t, a, 1.7 + k * 1.9, 2.6 + r() * 0.9); }
    crown(t.x, t.h - 3.2, t.z, 3.1, 3.2); if (i % 2) crown(t.x, t.h - 1.5, t.z, 2.1, 2.8);
  }); grow(trees, hubs, hy);
  hubs.forEach(([x, z]) => crown(x, 11.5, z, 3.4, 4)); crown(0.6, 13, 0.6, 5, 4);
  for (let i = 0; i < 34; i++) { const x = r() * 76 - 38, z = r() * 76 - 38, s = 0.5 + r() * 1.1; if (taken.some((q) => q[2] > 3.8 && Math.hypot(q[0] - x, q[1] - z) < q[2])) continue; b.box(x, -0.3, z, s * 1.6, s * 1.4, s * 1.4, 'rock', { rx: r() - 0.5, ry: r() * 3, rz: r() - 0.5 }); }
  for (const [x, z, a, L] of [[-9, 6, 0.5, 7], [9, -5, 2.2, 6], [-3, -14, 1.2, 8], [31, 9, 0.2, 6], [-30, 17, 1.9, 7]]) b.beam([x, 0.4, z], [x + Math.cos(a) * L, 0.7, z + Math.sin(a) * L], 0.42, 'bark', { seg: 8 }); // fallen logs
  // --- lights
  for (const [x, z, y] of [[-14, -10, 7.4], [17, 6, 7], [2, 19, 7.4], [29, -8, 7.4], [-6, -26, 7], [-27, 32, 7.5], [26, 28, 7]]) { b.cyl(x + 1.9, y - 2, z, 0.04, 1.9, 'metal', { seg: 4 }); b.cyl(x + 1.9, y - 0.2, z, 0.12, 0.28, 'lamp', { em: 1, tint: FIRE, collide: false, noShadow: true, seg: 6 }); b.light(x + 1.7, y, z, FIRE, 1.5, 13); }
  for (const [x, z, g] of [[-12, 1, 0], [9, -9, 0], [8, 28, 2], [35, -30, 0], [-35, -33, 0], [-36, 24, 0], [38, 12, 0], [-38, 10, 0], [10, 12, 0], [33, 2, 3]]) { b.sphere(x, 0.35, z, 0.16, 'lamp', { em: g + 1, tint: BLUE, collide: false, noShadow: true }); b.light(x, 0.9, z, BLUE, 0.9, 10, g); }
  for (const [x, z, g] of [[0, 0, 0], [-14, -10, 0], [14, 11, 0], [-10, 15, 1], [14, -13.5, 0], [30, 13, 0], [30, -10, 2], [-30, -8, 0], [-28, 13, 0], [-23.5, -20.5, 0], [25, 19.5, 0], [-20, 27, 0], [25, -24, 0], [0, 24, 0], [10, -3.7, 0], [24.2, -10, 0]]) b.light(x, -2.9, z, x % 4 === 0 ? BLUE : FIRE, 0.95, 10, g).cyl(x, -2.75, z, 0.1, 0.2, 'lamp', { em: g + 1, tint: x % 4 === 0 ? BLUE : FIRE, collide: false, noShadow: true, seg: 6 });
  // --- gameplay
  for (let i = 0; i < 9; i++) b.spawn(30 + (i % 3) * 2, 0.2, 30 + Math.floor(i / 3) * 2.4, -0.8);
  b.mspawn(-34, 0.5, -34, 2.4).mspawn(0, -5, 0.5);
  b.relay(-26, 0, -21.5).relay(27.8, 0, 19).relay(-17.8, 0, 28.6).relay(27.7, 0, -25.5).relay(0.6, 10.25, 3.4).relay(-28, 5, 0.9).relay(29, 5.5, -9.7).relay(-3, -5, -3).relay(-25.4, -5, -21.3).relay(27, -5, 23).relay(-6, 5, -27.6);
  b.cell(-36, 0, -20).cell(36, 0, -34).cell(12, 6, -14.6).cell(-16, 6, 14.5).cell(33, -4, 4).cell(-34, -4.5, 1.5).cell(5, 0, 36).cell(-34, 0, 36).cell(26, 5, 26.6);
  b.exit(-33, 0, 12, 'z').exit(12, 0, -36.5).exit(36, 0, -18, 'z');
  dress(b, { trees, limbs, hubs, hy, hills: HILLS, cabins: CABINS }); more?.(b, { hubs, hy, cabin, cabins, crown, limbs, bridge, grow: (l, within, h = [], y = []) => { inside = within; links.length = 0; grow(l, h, y); } }); return b.build();
};
