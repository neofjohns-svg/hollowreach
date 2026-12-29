// Set dressing for the Backrooms: almost nothing, and all of it slightly wrong.
import { kit } from '../kit.js';
export default (b, { doors, L }) => {
  const K = kit(b), { R, at, pick, N } = K;
  b.trim({ wallpaper: { foot: { h: 0.16, d: 0.03, mat: 'paint', c: 'tan' }, head: { h: 0.07, d: 0.03, mat: 'paint', c: 'cream' } }, pool: { foot: { h: 0.12, d: 0.03, mat: 'pool', c: 'teal' } }, concrete: { foot: { stones: 0.25, mat: 'concrete', size: 0.7 } } });
  /** Timber round an opening: two posts and a head, standing a little proud of the wall on both sides. */
  const frame = (axis, x, y, z, w, h, deep = 0.6, c = 'bone', o = N) => { const X = axis === 'x', P = (u, v, uu, vv) => b.box(X ? x + u : x, y + v, X ? z : z + u, X ? uu : deep, vv, X ? deep : uu, 'paint', { c, ...o }); for (const s of [-1, 1]) P(s * (w / 2 + 0.02), 0, 0.12, h + 0.02); P(0, h - 0.06, w + 0.16, 0.12); };
  for (const d of doors) frame(d.axis, d.x, d.y, d.z, d.w, d.h, 0.6, 'bone');
  /** A door that was never meant to open: leaf, panels, handle, on an outside wall. */
  const sham = (x, z, face, c = 'bone') => { const X = face === 'n' || face === 's', s = face === 's' || face === 'e' ? 1 : -1, P = (u, v, w, h, d, m, o) => b.box(X ? x + u : x + s * d, v, X ? z + s * d : z + u, X ? w : 0.05, h, X ? 0.05 : w, m, { ...N, ...o }); P(0, 0, 1.24, 2.32, 0.02, 'paint', { c }); P(0, 0, 1, 2.2, 0.045, 'planks', { c: 'tan' }); for (const v of [0.25, 1.2]) P(0, v, 0.66, 0.78, 0.06, 'planks', { c: 'shade' }); b.sphere(X ? x + 0.4 : x + s * 0.12, 1.05, X ? z + s * 0.12 : z + 0.4, 0.045, 'metal', { c: 'gold', seg: 6, ...N }); };
  for (const [x, z, f] of [[-18, -23.97, 's'], [-3.5, -23.97, 's'], [13, -23.97, 's'], [-23.97, 0, 'e'], [23.97, -13.2, 'w'], [-2, 23.97, 'n'], [18.5, 23.97, 'n'], [-23.97, 10, 'e']]) sham(x, z, f);
  // frames standing on their own in the open hall, with nothing on either side. Solid: grab them, swing round them
  for (const [axis, x, z] of [['x', 9.5, 17.25], ['z', 14.5, 12.5], ['x', 20.5, 14], ['z', 20, 19.5], ['x', 14, 21]]) { const X = axis === 'x'; for (const s of [-1, 1]) b.box(X ? x + s * 1.08 : x, 0, X ? z : z + s * 1.08, 0.16, 2.56, 0.16, 'paint', { c: 'bone' }); b.box(x, 2.5, z, X ? 2.32 : 0.16, 0.16, X ? 0.16 : 2.32, 'paint', { c: 'bone' }); }
  // ---- things in the ceiling: missing tiles, wires; and the tiles, on the floor
  for (const [x, z, y] of [[-20, -10.5, 4], [-13, -18, 4], [2, -18.5, 3.5], [-6, -7, 3.5], [12, -9.7, 3], [21.5, -22.6, 3], [14.2, 6.6, 3], [-19.5, -4.3, 3.5], [-22.3, 3.8, 3.5], [-4, 13.5, 3.5], [4.5, 21, 3.5], [17, 14, 4], [-18, 18.5, 3.5]]) { b.box(x, y - 0.012, z, 0.62, 0.012, 0.62, 'paint', { c: 'black', ...N }); K.dangle(x + 0.12, y, z - 0.1, R(0.4, 0.9)); if (K.r() < 0.7) b.box(x + R(-0.5, 0.5), 0.01, z + R(-0.5, 0.5), 0.6, 0.025, 0.6, 'ceiling', { ry: R(0, 3), ...N }); }
  // sockets low on the walls, a clock that has stopped
  for (const [x, z, f] of [[-23.98, -20, 'e'], [-13.4, -23.98, 's'], [6, -23.98, 's'], [23.98, -16.3, 'w'], [23.98, 20, 'w'], [3.5, 23.98, 'n'], [-13, 23.98, 'n'], [-23.98, 17, 'e']]) { const X = f === 'n' || f === 's'; b.box(x, 0.35, z, X ? 0.13 : 0.03, 0.09, X ? 0.03 : 0.13, 'paint', { c: 'cream', ...N }); }
  // ---- cubicles: low screens to go over or round
  for (const [x, z, w, d] of [[-5, -19, 4.5, 0.12], [-3.4, -20.6, 0.12, 3.2], [-4.6, -14.6, 5, 0.12], [-4.8, -16.2, 0.12, 3.2], [3.8, -18.8, 4.4, 0.12], [3.2, -13.8, 0.12, 4], [4.7, -15.8, 2.9, 0.12]]) { b.box(x, 0, z, w, 1.45, d, 'paint', { c: 'moss' }); b.box(x, 1.45, z, w + 0.04, 0.05, d + 0.04, 'metal', { c: 'shade', ...N }); for (const s of [-1, 1]) b.box(x + (w > d ? (s * w) / 2 : 0), 0, z + (w > d ? 0 : (s * d) / 2), 0.14, 1.52, 0.14, 'metal', { c: 'shade', ...N }); }
  K.office(-6, 0, -20, Math.PI, [0.35, 0.8, 0.6], 2).office(4.6, 0, -19.7, Math.PI, [0.5, 0.7, 1]).office(-6, 0, -15.5, Math.PI).office(5.6, 0, -16.7, 0).cabinet(6.4, 0, -20.6, -Math.PI / 2).cabinet(6.4, 0, -19.6, -Math.PI / 2).chair(-2, 0, -13, 2.2, 'dark', true).chair(-6.6, 0, -17.6, 0.6).papers(-1.6, 0, -15.4, 9, 1.6).bin(-7.4, 0, -23.3).chair(-0.8, 0, -23.2, 3);
  // steps up to the crawlspaces
  const steps = (x, z, ry) => { at(x, 0, z, ry).box(0, 0, 0, 1.1, 0.95, 0.62, 'metal', { c: 'grey' }).box(-0.2, 0.95, 0.02, 0.62, 0.85, 0.5, 'planks', {}); at(x, 0, z, ry).box(0, 0.45, -0.32, 1, 0.02, 0.02, 'metal', { c: 'dark', ...N }).box(0, 0.7, -0.32, 0.2, 0.04, 0.03, 'metal', { c: 'pale', ...N }).box(0, 0.22, -0.32, 0.2, 0.04, 0.03, 'metal', { c: 'pale', ...N }); };
  steps(-8.8, -9.4, -Math.PI / 2); steps(7.65, -10.7, Math.PI / 2); steps(-12.65, 4.4, -Math.PI / 2); steps(-13.8, 13.6, Math.PI); steps(15.4, 6.6, -Math.PI / 2); steps(15.7, 15.2, 0);
  // ---- where you wake up
  K.sofa(-7.9, 0, 15.6, Math.PI / 2, 'brown').sofa(-3, 0, 23, Math.PI, 'brown').table(-3, 0, 21.4, 1.3, 0.7).plant(-8.2, 0, 13.6, 1.3, true).plant(6.1, 0, 23.2, 1.3, true).chair(5.6, 0, 14.2, -1.2, 'crimson').papers(1, 0, 20.5, 8, 1.4); at(4.4, 0, 19.4, Math.PI / 2).box(0, 0, 0, 3, 1.05, 0.6, 'planks', { c: 'tan' }).box(0, 1.05, 0, 3.16, 0.06, 0.76, 'planks', { c: 'shade' }); K.monitor(4.4, 1.11, 19.9, -Math.PI / 2, [0.3, 0.9, 0.5], 2);
  // ---- the party. Nobody came
  { K.table(-21.4, 0, 20.6, 1.1, 2.6, 0); b.cyl(-21.4, 0.77, 20.6, 0.26, 0.16, 'paint', { c: 'pink', seg: 14, ...N }); b.cyl(-21.4, 0.93, 20.6, 0.19, 0.12, 'paint', { c: 'cream', seg: 14, ...N }); for (let i = 0; i < 5; i++) { const a = i * 1.257; b.cyl(-21.4 + Math.cos(a) * 0.11, 1.05, 20.6 + Math.sin(a) * 0.11, 0.009, 0.08, 'paint', { c: 'red', seg: 4, ...N }); b.sphere(-21.4 + Math.cos(a) * 0.11, 1.15, 20.6 + Math.sin(a) * 0.11, 0.013, 'lamp', { em: 2, tint: [1, 0.7, 0.2], seg: 5, ...N }); }
    for (const [x, z, ry] of [[-22.5, 20, -1.57], [-22.5, 21.2, -1.57], [-20.3, 20, 1.57], [-20.3, 21.2, 1.4]]) K.chair(x, 0, z, ry, pick(['red', 'sky', 'yellow'])); for (const [x, z] of [[-23.2, 14], [-22.9, 14.4], [-17.2, 18.4], [-23.3, 22.9], [-17.3, 13.9], [-22.8, 22.6]]) { const h = R(1.7, 2.5); b.beam([x, 0, z], [x + R(-0.1, 0.1), h, z], 0.005, 'paint', { c: 'white', seg: 3, ...N }); b.sphere(x, h + 0.17, z, 0.19, 'paint', { c: pick(['red', 'sky', 'yellow', 'lime', 'pink']), seg: 10, ...N }); }
    for (const z of [15, 21.5]) { K.cable([-23.9, 3.2, z], [-16.8, 3.2, z], 0.5, 'cream', 0.01); for (let i = 1; i < 14; i++) { const t = i / 14; b.box(-23.9 + 7.1 * t, 3.2 - Math.sin(Math.PI * t) * 0.5 - 0.22, z, 0.2, 0.2, 0.012, 'paint', { c: ['red', 'yellow', 'sky', 'lime', 'pink'][i % 5], rz: 0.785, ...N }); } } }
  // ---- store room
  K.shelf(-9.5, 0, 18.7, -Math.PI / 2, 2.4, 2.2, 'boxes').shelf(-13, 0, 19.6, 0, 2.6, 2.2, 'mixed').shelf(-13, 0, 20.1, Math.PI, 2.6, 2.2, 'boxes').crate(-15.6, 0, 18.4, 0.9).crate(-15.7, 0, 19.4, 0.7).crate(-15.6, 0.9, 18.4, 0.6).bin(-16, 0, 23.4);
  // ---- the small rooms: one thing in each
  K.chair(-21, 0, -5.3, 0.4, 'crimson').cabinet(-23.6, 0, -0.6, Math.PI / 2).cabinet(-23.6, 0, 0.4, Math.PI / 2, 0.9, 1.7).sofa(-23.3, 0, 3.8, Math.PI / 2 + Math.PI, 'forest').table(-15.2, 0, 0.4, 1.2, 0.8, 0.3).chair(-14.1, 0, -5.6, -2, 'dark', true).lantern(-15, 3.5, 0.9, [1, 0.6, 0.3], 0.7);
  at(-15.2, 0.77, 0.4, 0.3).box(0, 0, 0, 0.3, 0.1, 0.24, 'paint', { c: 'crimson', ...N }).cyl(0, 0.1, 0, 0.05, 0.03, 'paint', { c: 'cream', seg: 8, ...N });
  // ---- pillar hall and open hall
  K.chair(-22.6, 0, -9.4, 2.4, 'dark').papers(-10.4, 0, -10.8, 5, 0.8).chair(22.6, 0, 22.6, 2.4, 'crimson').cabinet(23.5, 0, 12.6, -Math.PI / 2).bench(8.1, 0, 14, Math.PI / 2, 1.8).papers(17.5, 0, 15.8, 8, 1.6).bin(7.8, 0, 23.4);
  // ---- corridors: skirting-height clutter only, nothing to trip on
  K.extinguisher(23.85, 0, -22.3).extinguisher(9.4, 0, 7.5).extinguisher(12.86, 0, -7.4).papers(14.2, 0, -5, 4, 0.7).papers(10, 0, -19.6, 4, 0.7).cone(21.1, 0, -17.2).cone(21.1, 0, -15.8);
  // ================= the wrong things
  const wallAt = (x, y, z, f) => { const X = f === 'n' || f === 's', s = f === 's' || f === 'e' ? 1 : -1; return (u, v, w, h, d, mat, o) => b.box(X ? x + u : x + s * d, y + v, X ? z + s * d : z + u, X ? w : 0.012, h, X ? 0.012 : w, mat, { ...N, ...o }); };
  /** A small dark handprint, fingers up, sometimes dragged down. */
  const hand = (x, y, z, f, c = 'black', k = 1, drag = 0) => { const P = wallAt(x, y, z, f), X = f === 'n' || f === 's', q = (f === 's' || f === 'w' ? -1 : 1), tilt = (a) => (X ? { rz: a * q } : { rx: a * q }); P(0, 0, 0.074 * k, 0.07 * k, 0.008, 'paint', { c }); P(0, 0.05 * k, 0.086 * k, 0.034 * k, 0.008, 'paint', { c }); for (let i = 0; i < 4; i++) { const a = (i - 1.5) * 0.17, l = (0.066 + (i === 1 || i === 2 ? 0.02 : 0)) * k; P((i - 1.5) * 0.032 * k, 0.088 * k, 0.0165 * k, l, 0.008, 'paint', { c, ...tilt(a) }); } P(0.063 * k, 0.018 * k, 0.018 * k, 0.062 * k, 0.008, 'paint', { c, ...tilt(0.8) }); if (drag) for (let i = 0; i < 3; i++) { const l = drag * (0.6 + 0.4 * K.r()); P((i - 1) * 0.027 * k, -l, (0.01 + 0.006 * K.r()) * k, l, 0.007, 'paint', { c }); } };
  // hands along the lane, low at first, then higher than anyone could reach
  for (let i = 0; i < 11; i++) hand(8.2 + i * 1.02 + (i > 5 ? 0.6 : 0), 0.5 + i * 0.2 + R(-0.06, 0.06), -20.74, 's', i > 6 ? 'crimson' : 'dark', R(0.95, 1.25), i % 4 === 3 ? R(0.2, 0.5) : 0); for (const [x, y, z, f, c, d] of [[-8.26, 1.3, -14.6, 'w', 'dark', 0.35], [-8.26, 1.36, -14.35, 'w', 'dark', 0.3], [16.26, 1.1, -3.2, 'e', 'crimson', 0.6], [16.26, 1.15, -2.95, 'e', 'crimson', 0.5], [-12.26, 0.9, 3.7, 'w', 'dark', 0], [-9.26, 1.2, 19.4, 'w', 'crimson', 0.4], [6.74, 0.7, 13.4, 'w', 'dark', 0]]) hand(x, y, z, f, c, 1.1, d);
  // and across the ceiling, towards the way up
  for (let i = 0; i < 9; i++) { const x = 13.85 + (i % 2) * 0.55 + R(-0.05, 0.05), z = -0.6 + i * 0.55; b.box(x, 2.988, z, 0.1, 0.012, 0.1, 'paint', { c: 'brown', ...N }); for (let k = 0; k < 4; k++) b.box(x + (k - 1.5) * 0.028, 2.988, z + 0.1, 0.019, 0.012, 0.1, 'paint', { c: 'brown', ...N }); }
  /** One of the sham doors, open a crack. Someone is holding it. */
  { const x = 2.4, z = 23.9; b.box(x, 0, z + 0.05, 1.24, 2.32, 0.03, 'paint', { c: 'bone', ...N }); b.box(x, 0, z + 0.03, 1, 2.2, 0.03, 'paint', { c: 'black', ...N }); b.box(x - 0.14, 0, z - 0.1, 0.84, 2.18, 0.05, 'planks', { c: 'tan', ry: -0.22, ...N }); b.sphere(x - 0.36, 1.05, z - 0.1, 0.045, 'metal', { c: 'gold', seg: 6, ...N }); for (let i = 0; i < 4; i++) b.beam([x + 0.31, 1.32 + i * 0.036, z + 0.02], [x + 0.235, 1.315 + i * 0.036, z - 0.075 - (i % 3) * 0.012], 0.0125, 'paint', { c: 'bone', seg: 6, ...N }); }
  // the guests came after all: shop dummies, in party hats. Others stand about where nobody left them
  K.dummy(-22.45, 0, 20, -Math.PI / 2, 'sit', 'bone', 'red').dummy(-22.45, 0, 21.2, -Math.PI / 2, 'sit', 'bone', 'sky').dummy(-20.35, 0, 20, Math.PI / 2, 'sit', 'bone', 'lime').dummy(-20.35, 0, 21.2, Math.PI / 2, 'sit', 'bone', 'yellow').dummy(-23.5, 0, 15.2, Math.PI / 2, 'stand');
  K.dummy(-15.7, 0, 21.4, -1.1).dummy(-9.7, 0, 13.9, -2.4).dummy(23.4, 0, 20.4, 1.9).dummy(12.6, 0, 23.3, Math.PI).dummy(6.2, 0, -23.4, 2.4).dummy(10.4, L - 0.36, -1.2, 0.7, 'lie');
  // chairs in a ring, all facing in, under the one lamp that will not stay on
  for (let i = 0; i < 7; i++) { if (i === 2) continue; const a = i * 0.8976 + 0.3; K.chair(-21 + Math.cos(a) * 1.25, 0, 5.4 + Math.sin(a) * 1.25, Math.PI / 2 - a + Math.PI, 'dark'); }
  // chairs with their backs to the room
  K.chair(-23.4, 0, -23.4, 0.785, 'dark').chair(6.3, 0, 9, -Math.PI * 0.75, 'dark').chair(23.3, 0, -10.8, -Math.PI / 2, 'crimson');
  // a set left on, showing nothing
  { const G = at(20.6, 0, 22.6, 0.5); G.box(0, 0, 0, 0.7, 0.45, 0.5, 'planks', { c: 'shade' }).box(0, 0.45, 0, 0.66, 0.5, 0.5, 'paint', { c: 'dark' }).glow(0, 0.52, -0.255, 0.5, 0.37, 0.01, [0.5, 0.6, 0.62], 3); b.light(20.3, 0.9, 21.9, [0.6, 0.75, 0.8], 0.4, 4.5, 2); }
  // something was dragged from here to the ramp
  for (let i = 0; i < 44; i++) { const t = i / 43, w = 0.5 + 0.5 * Math.sin(i * 0.9); b.cyl(-16 + t * 4.7 + R(-0.03, 0.03), 0.002 + (i % 4) * 0.0008, 9.35 + Math.sin(t * 6) * 0.2 + R(-0.05, 0.05), 0.07 + 0.09 * w + R(0, 0.03), 0.007, 'dirt', { c: 'crimson', seg: 9, ...N }); }
  // one balloon has got downstairs
  b.beam([-17.7, L, 1.2], [-17.68, L + 2.1, 1.22], 0.005, 'paint', { c: 'white', seg: 3, ...N }); b.sphere(-17.68, L + 2.28, 1.22, 0.19, 'paint', { c: 'red', seg: 10, ...N });
  // ================= downstairs
  // stacks under the pits, to climb back out
  for (const [x, z, n] of [[-9.2, -5.9, 3], [-5.2, -2.4, 2], [-9.2, 4.4, 3], [1.7, 4.3, 3], [1.7, -5.9, 2], [-5.4, 5.9, 2]]) for (let i = 0; i < n; i++) K.crate(x + (i === 1 ? 0.9 * (x < 0 ? 1 : -1) : 0), L + (i === 2 ? 0.95 : 0), z, i === 2 ? 0.8 : 0.95, i * 0.2);
  for (const [x, z] of [[-6.2, -5], [-6.2, 2], [-1.6, 1.4]]) { b.box(x, L, z, 0.6, 3.5, 0.6, 'concrete'); b.box(x, L, z, 0.64, 0.5, 0.64, 'hazard', N); }
  K.barrel(-2.6, L, -6.3).barrel(-1.8, L, -6.4, 'rust', 'metal').barrel(-9.3, L, 0.2, 'rust', 'metal', true).puddle(-3.5, L, 3.6, 1.2).puddle(-7.5, L, -1.6, 0.9).sacks(-2.6, L, 6, 4).crate(3.2, L, -18, 0.9).crate(-2.2, L, -18, 0.9).crate(-2.2, L + 0.9, -18, 0.7).crate(-0.6, L, -18, 0.95).puddle(0.6, L, -20.6, 1);
  // pipes the whole way along
  const pipe = (p, q, r, c) => b.beam(p, q, r, 'rust', { c, seg: 7, noShadow: true });
  pipe([-24, -2.5, -3.75], [-10, -2.5, -3.75], 0.12); pipe([-24, -2.75, -3.8], [-10, -2.75, -3.8], 0.07, 'grey'); pipe([-23.8, -1.8, -4], [-23.8, -1.8, 12.7], 0.13); pipe([-23.8, -2.15, -4], [-23.8, -2.15, 12.7], 0.08, 'grey'); pipe([-20.5, -2.5, 9.55], [3, -2.5, 9.55], 0.12); pipe([-20.5, -2.72, 7.65], [3, -2.72, 7.65], 0.07, 'grey'); pipe([1.05, -2.5, -17], [1.05, -2.5, -7], 0.11); for (let z = -2; z < 12; z += 3.5) b.box(-23.8, -2.35, z, 0.4, 0.75, 0.08, 'metal', { c: 'dark', ...N }); for (let x = -19; x < 2; x += 3.5) b.box(x, -2.7, 9.55, 0.08, 0.36, 0.34, 'metal', { c: 'dark', ...N });
  for (const [x, z] of [[-22, 2.5], [-12, 8.4], [-2.5, 9], [-16.5, -2.6], [0, -13]]) K.puddle(x, L, z, 0.9); K.bones(-17.6, L, 5.2).bones(-13, L, 5.2, false).stain(-15.6, L, 3, 1.2, 'crimson', 'dirt');
  // the pool rooms: clean, bright, and empty
  for (const [x, z] of [[4.1, -7], [4.1, 2.1], [18.8, -7], [18.8, 2.1]]) b.cyl(x, L, z, 0.32, 3.5, 'pool', { seg: 12 });
  for (const x of [7, 11.5, 16]) { b.box(x, L - 0.02, 1.35, 0.9, 0.04, 0.3, 'paint', { c: 'teal', ...N }); } for (const s of [-0.28, 0.28]) { b.beam([17.3, L - 0.9, -2.5 + s], [17.3, L + 0.7, -2.5 + s], 0.03, 'metal', { seg: 6, ...N }); b.beam([17.3, L + 0.7, -2.5 + s], [17.9, L, -2.5 + s], 0.03, 'metal', { seg: 6, ...N }); } for (let i = 0; i < 4; i++) b.box(17.3, L - 0.85 + i * 0.28, -2.5, 0.05, 0.04, 0.56, 'metal', N);
  b.sphere(12.6, L - 0.16, -3.4, 0.26, 'paint', { c: 'red', seg: 12, ...N }); for (let i = 0; i < 14; i++) { const a = i * 0.4488; b.sphere(7.4 + Math.cos(a) * 0.36, L - 0.27, -1.4 + Math.sin(a) * 0.36, 0.12, 'paint', { c: i % 4 < 2 ? 'yellow' : 'white', seg: 7, ...N }); }
  K.bench(19.3, L, -1.2, Math.PI / 2, 1.8).bench(23.5, L, -5.4, -Math.PI / 2, 1.6).puddle(6.4, L, 7.6, 1.2).puddle(22.6, L, -11, 0.9);
};
