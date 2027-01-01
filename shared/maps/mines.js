// Underground Mines: caverns stacked around a central shaft.
import { MapBuilder } from '../mapkit.js'; import furnish from './detail/mines.js';
export default (more) => {
  const b = new MapBuilder('mines', { fog: [0.022, 0.018, 0.016], far: 40, ambient: [0.055, 0.048, 0.045], amb: 'drips', horror: { far: [13, 7.5], beast: 14, fog: [0.046, 0.037, 0.028], step: 'gravel' } });
  const r = b.r, OIL = [1, 0.62, 0.28], BLUE = [0.35, 0.6, 1], VIO = [0.7, 0.45, 1];
  b.mats('dirt', 'rock', 'rock');
  // --- caverns
  b.cavern(0, 0, 0, 14, 11);                 // headframe
  b.cavern(24, 0, -23, 10, 7);               // depot
  b.cavern(-25, -9, -22, 14, 12);            // lake (bed carved below)
  b.cavern(24, -14, 21, 14, 13);             // deep gallery
  b.cavern(-26, -5, 21, 11, 9);              // crystal grotto
  b.cavern(0, -16, 0, 9, 6.5);               // sump under the shaft
  b.cavern(-2, 0, 31, 7, 5);                 // bunkhouse cave
  b.air(-3.5, -16, -3.5, 3.5, 1, 3.5);       // central shaft
  b.air(-34, -11.5, -30, -17, -9, -15);      // lake bed
  b.water.push([-39.5, -36.5, -11, -8, -9.25, -11.6]);
  // --- tunnels
  const t = (...a) => b.tunnel(...a);
  t(10, 0, -8, 18, 0, -18, 3, 3); t(12, 0, 4, 34, 0, 2, 2.5, 2.75); t(34, 0, 2, 30, 0, -16, 2.5, 2.75);          // headframe-depot loop
  t(-11, 0, -7, -24, -4, -10, 3, 3); t(-24, -4, -10, -25, -8.5, -14, 3, 3.5);                                      // down to the lake
  t(-12, 0, 6, -26, -5, 13, 2.5, 2.75); t(-26, -9, -10, -36, -7, 2, 2.5, 2.5); t(-36, -7, 2, -32, -5, 14, 2.5, 2.5); // grotto-lake loop
  t(0, 0, 12, -2, 0, 26, 3, 3); t(-8, 0, 32, -24, -4.5, 27, 2.5, 2.75); t(4, 0, 32, 24, 0, 34, 2.5, 2.75);         // bunkhouse
  t(24, 0, 34, 35, -5, 30, 2.5, 3); t(35, -5, 30, 31, -13.5, 27, 2.5, 3.5);                                        // long way into the gallery
  t(6, -16, 3, 16, -14, 14, 3, 3); t(-6, -16, -4, -20, -10.5, -17, 2.5, 3); t(-6, -16, 4, -22, -5, 18, 2.5, 3);     // from the sump
  t(33, 0, -20, 38, -7, -6, 2.5, 3); t(38, -7, -6, 33, -14, 12, 2.5, 3);                                            // depot-gallery
  t(16, -14, 24, 0, -9, 22, 2.25, 2.5); t(0, -9, 22, -18, -5, 22, 2.25, 2.5);                                      // gallery-grotto
  t(-14, -8.5, -26, 6, -5, -30, 2.25, 2.5); t(6, -5, -30, 19, 0, -29, 2.25, 2.75);                                 // lake-depot
  // --- climbing shafts
  b.air(20, -14, 14, 23, 2.5, 17).air(20, 0, 3, 23, 2.5, 17);            // gallery up to the east tunnel
  b.air(-27, -5, 26, -24, 5, 29).air(-27, 2, 24, -24, 5, 34).air(-26, 2, 31, -5, 4.5, 34); // grotto up to bunkhouse loft
  b.air(-39, -9, -20, -36, 3, -17).air(-39, 0, -20, -36, 3, -4).air(-39, 0, -7, -12, 2.5, -4.5); // lake up to headframe
  for (const [x, z, y0, n] of [[21.5, 15.5, -13, 11], [-25.5, 27.5, -4, 5], [-37.5, -18.5, -7.8, 7]])
    for (let i = 0; i < n; i++) { const k = i % 4; b.box(x + [1.1, 0, -1.1, 0][k], y0 + i * 1.2, z + [0, 1.1, 0, -1.1][k], k % 2 ? 1.6 : 0.8, 0.18, k % 2 ? 0.8 : 1.6, 'planks'); }
  // low crawls
  b.vent(14.5, 0, -24, 5, -23); b.air(4, 0, -24.5, 7, 2.5, -9.5); b.vent(-16, 0, 11, -15, 22); b.air(-17, 0, 20, -14, 2.5, 31); b.vent(9, -16, -1, 18, 0); b.air(17, -16, -3, 20, -13.5, 9); b.air(17, -15, 8, 20, -11.5, 12);
  // --- central shaft: timber headframe, platforms spiralling down
  for (const [x, z] of [[-3.8, -3.8], [3.8, -3.8], [3.8, 3.8], [-3.8, 3.8]]) b.box(x, 0, z, 0.45, 9, 0.45, 'planks');
  for (const z of [-3.8, 3.8]) { b.box(0, 5, z, 8, 0.4, 0.4, 'planks'); b.beam([-3.8, 1, z], [3.8, 5, z], 0.13, 'planks'); } for (const x of [-3.8, 3.8]) b.box(x, 7, 0, 0.4, 0.4, 8, 'planks');
  b.box(0, 7.4, 0, 8.4, 0.2, 2, 'planks'); b.beam([-0.6, -13, 0], [-0.6, 7.4, 0], 0.09, 'rust'); b.box(0.6, -9, 0, 1.8, 0.25, 1.8, 'planks');
  for (let i = 0; i < 9; i++) { const k = i % 4; b.box([2.5, 0, -2.5, 0][k], -1.7 - i * 1.6, [0, 2.5, 0, -2.5][k], k % 2 ? 4 : 2, 0.2, k % 2 ? 2 : 4, 'planks'); }
  for (const x of [-3.5, 3.5]) b.box(x * 0.5, 0, 5.5, 0.2, 1, 0.2, 'planks');
  // --- gallery: scaffolds & deep bridge
  for (const [x, z, h] of [[19, 24, 4], [27, 26, 6], [29, 17, 5], [24, 21, 8.5]]) { for (const [a, c] of [[-1.3, -1.3], [1.3, -1.3], [1.3, 1.3], [-1.3, 1.3]]) b.cyl(x + a, -14, z + c, 0.12, h, 'planks', { seg: 6 }); b.box(x, -14 + h, z, 3.4, 0.2, 3.4, 'planks'); b.box(x, -14 + h * 0.5, z, 3, 0.15, 1.2, 'planks'); }
  b.ramp([20.7, -10, 24], [25.3, -8, 26], 1, 'planks', 0.12); b.ramp([27, -8, 24.3], [25, -5.6, 22.7], 1, 'planks', 0.12); b.ramp([28.5, -9, 18.7], [25.7, -5.6, 20.3], 1, 'planks', 0.12);
  // --- lake: pier, islands, stalagmites
  b.ramp([-25, -8.9, -10], [-25, -8.7, -19], 1.6, 'planks', 0.15); for (const z of [-13, -16, -19]) for (const x of [-25.7, -24.3]) b.cyl(x, -11.5, z, 0.1, 3.4, 'planks', { seg: 6 });
  for (const [x, z, R] of [[-31, -20, 1.6], [-21, -24, 1.4], [-28, -27, 1.8]]) b.sphere(x, -10.1, z, R, 'rock');
  // --- depot, carts and rails
  for (const [x, z, a] of [[22, -24, 0.3], [27, -20, 1.2], [9, 6, 0.6], [12, 0, 1.5]]) { b.box(x, 0.35, z, 1.2, 0.85, 1.9, 'rust', { ry: a }); for (const s of [-0.6, 0.6]) b.box(x + Math.sin(a) * s, 0, z + Math.cos(a) * s, 1, 0.35, 0.3, 'metal', { ry: a }); }
  b.box(28, 0, -27, 3, 1.3, 1.2, 'planks', { ry: 0.4 }); b.box(20, 0, -28, 1.2, 1.2, 1.2, 'planks', { ry: 0.2 }); b.box(20.2, 1.2, -28, 0.9, 0.9, 0.9, 'planks');
  for (const [x, z] of [[-5, 30], [-5, 33], [1, 33]]) { b.box(x, 0, z, 2, 0.5, 0.9, 'planks'); b.box(x, 1.4, z, 2, 0.12, 0.9, 'planks'); b.box(x - 1, 0, z, 0.12, 1.9, 0.9, 'planks'); }
  // --- timber supports in the narrow tunnels
  for (const [x, y, z, ax, w, h] of [[22, 0, 3.2, 'z', 2.5, 2.75], [28, 0, 2.6, 'z', 2.5, 2.75], [32, 0, -8, 'x', 2.5, 2.75], [-0.9, 0, 18, 'x', 3, 3], [-1.4, 0, 22, 'x', 3, 3], [12, 0, 32.8, 'z', 2.5, 2.75], [18, 0, 33.4, 'z', 2.5, 2.75], [-26, 0, -5.75, 'z', 2.5, 2.5], [-18, 0, -5.75, 'z', 2.5, 2.5]]) {
    const o = (w / 2 - 0.12); for (const s of [-o, o]) b.box(x + (ax === 'x' ? s : 0), y, z + (ax === 'x' ? 0 : s), 0.2, h, 0.2, 'planks'); b.box(x, y + h - 0.22, z, ax === 'x' ? w : 0.22, 0.22, ax === 'x' ? 0.22 : w, 'planks');
  }
  // --- rock dressing: boulders on the floor, stalactites above
  const dress = (cx, y, cz, R, top, n, mat = 'rock') => { for (let i = 0; i < n; i++) {
    const a = r() * 6.28, d = R * (0.5 + 0.42 * r()), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, s = 0.4 + r() * 1.1;
    b.box(x, y - 0.3, z, s * 1.6, s * 1.5, s * 1.3, mat, { rx: r() - 0.5, ry: r() * 3, rz: r() - 0.5 });
    if (i % 2) { const d2 = R * 0.5 * r(), h = 1 + r() * 2; b.box(cx + Math.cos(a) * d2, top - h * 0.8, cz + Math.sin(a) * d2, 0.5, h, 0.5, mat, { rx: 0.12, ry: r() * 3, rz: 0.1 }); } } };
  dress(0, 0, 0, 13, 11, 10); dress(24, 0, -23, 9, 7, 8); dress(24, -14, 21, 13, -1, 12); dress(-26, -5, 21, 10, 4, 7); dress(0, -16, 0, 8, -9.5, 6);
  for (let i = 0; i < 13; i++) { const a = i * 0.48 + 0.2, d = 7 + (i % 3) * 1.1, h = 1 + r() * 2.2; b.box(-26 + Math.cos(a) * d, -5.2, 21 + Math.sin(a) * d, 0.5, h, 0.5, 'crystal', { rx: r() * 0.8 - 0.4, ry: r() * 3, rz: r() * 0.8 - 0.4 }); }
  // --- lights: oil lamps and glowing minerals
  const oil = (x, y, z, p = 1, R = 11, g = 0) => { b.cyl(x, y - 0.3, z, 0.1, 0.24, 'lamp', { em: g + 1, tint: OIL, collide: false, noShadow: true, seg: 6 }); b.light(x, y - 0.4, z, OIL, p, R, g); };
  oil(3.4, 4.9, 3.4, 1.5, 15); oil(-3.4, 4.9, -3.4, 1.3, 14, 1); oil(9, 3.5, -7, 1, 11); oil(-9, 3, 5, 1, 11, 2);
  for (const [x, y, z, g] of [[22, 3.5, -20, 0], [27, 3.2, -27, 1], [16, 2.6, 3.6, 0], [26, 2.6, 2.8, 2], [33, 2.6, -4, 0], [-17, 0.5, -8, 0], [-1, 2.8, 20, 0], [-2, 3.2, 30, 0], [14, 2.6, 33, 1], [25, 2.6, 34, 0], [35, -2.8, 30, 0], [-19, 0, 9.5, 0], [-34, -5, 8, 0], [37, -4.2, -8, 0], [36, -8.5, 3, 1], [-14, -13, -11, 0], [-14, -8, 11, 0], [9, -6.7, 21.6, 0], [-9, -4.2, 22, 2], [-4, -4, -28, 0], [12, 0, -29.5, 0], [-15.5, 2.2, 26, 0], [5.5, 2.3, -17, 0], [-30, 2.3, -5.7, 0], [21.5, 2.2, 9, 0], [-15, 4.2, 32.5, 0], [18.5, -13.8, 4, 0]]) oil(x, y, z, 0.8, 10, g);
  for (let y = -3; y > -15; y -= 4) oil(3.2, y, -3.2, 0.9, 10, y === -7 ? 3 : 0);
  oil(19, -9, 24, 1.2, 13); oil(27, -7, 26, 1.2, 13, 1); oil(31, -9, 15, 1, 12); oil(5, -11.5, 5, 0.9, 11);
  b.light(-31, -7.5, -20, BLUE, 1.6, 14).light(-20, -7.5, -26, BLUE, 1.4, 13).light(-25, -4, -15, OIL, 1, 12); b.light(-26, -2.5, 21, VIO, 2, 14).light(-20, -3, 26, VIO, 1, 10); b.light(21.5, -5, 15.5, OIL, 0.8, 10);
  // --- gameplay
  for (let i = 0; i < 9; i++) b.spawn(20.5 + (i % 3) * 2.6, 0, -25.5 + Math.floor(i / 3) * 2.8 + (i % 3 === 0 && i < 3 ? 1 : 0), -0.8);
  b.mspawn(24, -14, 13).mspawn(-26, -5, 17);
  b.relay(-9, 0, -4).relay(24, -14, 30).relay(-26, -5, 28.4).relay(4, -16, -5).relay(-2, 0, 34.5).relay(33, 0, 3).relay(-37.3, 0, -15).relay(-19, -9, -14).relay(24, 0, 34).relay(12.5, -14, 24);
  b.cell(10, 0, 5).cell(-34, -5, 21).cell(30, -14, 22).cell(-31, -8.5, -20).cell(-5, -16, 5).cell(5.5, 0, -11).cell(-15, 2, 32.5).cell(37.5, -7, -6);
  b.exit(-8, 0, 8.5, 'z').exit(29, -14, 21.5, 'z').exit(-19, -5, 21, 'z');
  furnish(b); more?.(b, { oil }); return b.build();
};
