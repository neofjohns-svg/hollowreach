// Abandoned Shopping Centre: a three-storey concourse, shops both sides, service corridors behind.
import { MapBuilder } from '../mapkit.js'; import dress from './detail/mall.js';
export default (more) => {
  const b = new MapBuilder('mall', { fog: [0.022, 0.02, 0.03], far: 46, ambient: [0.052, 0.05, 0.068], amb: 'muzak', horror: { far: [15, 8.5], beast: 16.5, fog: [0.041, 0.038, 0.052], step: 'boot' } });
  const r = b.r, NEON = [[1, 0.25, 0.55], [0.3, 0.9, 1], [1, 0.75, 0.3], [0.55, 1, 0.45]], MOON = [0.5, 0.62, 1], WARM = [1, 0.72, 0.42];
  b.mats('marble', 'plaster', 'concrete');
  // --- concourse
  b.air(-38, 0, -7, 38, 14, 7);
  for (const y of [5, 10]) {
    b.solid(-38, y - 0.5, -7, 38, y, -4, 'marble').solid(-38, y - 0.5, 4, 38, y, 7, 'marble');
    b.solid(-38, y - 0.5, -7, -33, y, 7, 'marble').solid(33, y - 0.5, -7, 38, y, 7, 'marble');
    for (const x of y === 5 ? [-16, 12] : [-2, 22]) b.solid(x - 1.5, y - 0.5, -5, x + 1.5, y, 5, 'marble');
    for (const z of [-4, 4]) for (let x = -31; x < 32; x += 8) if (!((x + 40) % 24 === 9)) { b.box(x, y, z, 5.5, 0.95, 0.06, 'glass', { noShadow: true }); b.box(x, y + 0.95, z, 5.6, 0.08, 0.12, 'metal', { noShadow: true }); }
  }
  // --- shops: 6 bays a side on two floors, each with a back door
  const names = ['toys', 'books', 'clothes', 'electronics', 'garden', 'music'], shops = [];
  for (const y of [0, 5]) for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
    const x0 = -37 + i * 12.5, x1 = x0 + 11, z0 = s * 8, z1 = s * 21, cx = (x0 + x1) / 2;
    b.air(x0, y, z0, x1, y + 4, z1, { floor: i % 2 ? 'carpet' : 'tile', wall: i % 3 ? 'plaster' : 'brick' });
    const wide = i % 2 ? 6 : 4; b.air(cx - wide / 2, y, s * 6.5, cx + wide / 2, y + 3, s * 8.5);
    b.air(x0 + (i % 2 ? 1 : 8.5), y, s * 20.5, x0 + (i % 2 ? 2.75 : 10.25), y + 2.5, s * 23);
    shops.push({ x0, x1, y, s, cx, kind: names[(i + (y ? 3 : 0) + (s > 0 ? 1 : 0)) % 6], k: shops.length });
  }
  // knocked-through walls between some shops
  for (const [i, y, s] of [[0, 0, 1], [2, 0, -1], [3, 5, 1], [4, 0, 1], [1, 5, -1], [4, 5, -1]]) b.air(-37 + i * 12.5 + 10.5, y, s * 13, -37 + i * 12.5 + 13, y + 2.25, s * 15.5);
  // --- maintenance corridors behind the shops
  b.mats('concrete', 'brick', 'concrete');
  for (const y of [0, 5]) for (const s of [-1, 1]) b.air(-40, y, s * 22, 40, y + 3, s * 25);
  for (const y of [0, 5]) for (const x of [-1, 1]) { b.air(x * 40, y, -25, x * 42.5, y + 3, 25); b.air(x * 37, y, -1.5, x * 41, y + 3, 1.5); }
  // --- top floor: cinema (west) and food court (east), both sides of the void
  b.mats('carpet', 'plaster', 'concrete');
  b.air(-38, 10, 8, -12, 14, 24).air(-30, 10, 6.5, -26, 13, 8.5).air(-17, 10, 6.5, -14, 13, 8.5);
  b.air(-38, 10, -24, -12, 14, -8).air(-24, 10, -8.5, -20, 13, -6.5);
  b.mats('marble', 'tile', 'concrete');
  b.air(2, 10, 8, 38, 14, 24).air(8, 10, 6.5, 16, 13, 8.5).air(26, 10, 6.5, 32, 13, 8.5);
  b.air(2, 10, -24, 38, 14, -8).air(6, 10, -8.5, 12, 13, -6.5).air(28, 10, -8.5, 33, 13, -6.5);
  b.air(-13, 10, 18, 3, 12.5, 21, { floor: 'concrete' }).air(-13, 10, -21, 3, 12.5, -18, { floor: 'concrete' });
  // --- basement: loading dock & plant tunnels
  b.mats('concrete', 'concrete', 'concrete');
  b.air(-30, -5, -18, -8, -1, 2).air(6, -5, -4, 32, -1, 18).air(-9, -5, -10, 7, -2, -7).air(-9, -5, -3, 7, -2, 0).air(-26, -5, 1, -23, -2, 24).air(-26, -5, 21, 20, -2, 24).air(17, -5, 17, 20, -2, 24);
  // --- vertical links: lift shafts, stairwells, broken floors
  b.mats('concrete', 'rust', 'rust');
  b.air(40, -5, 21.5, 43, 14, 24.5).air(31, -5, 12, 43, -2, 15).air(40, -5, 12, 43, -2, 24).air(37, 10, 21, 41, 12.5, 24);   // SE lift
  b.air(-43, -5, -24.5, -40, 14, -21.5).air(-43, -5, -24.5, -40, -2, -12).air(-43, -5, -15, -29, -2, -12).air(-41, 10, -24, -37, 12.5, -21); // NW lift
  b.air(40, 0, -24.5, 43, 14, -21.5).air(37, 10, -24, 41, 12.5, -21).air(-43, 0, 21.5, -40, 14, 24.5).air(-41, 10, 21, -37, 12.5, 24);
  for (const [x, z, y0] of [[41.5, 23, -5], [-41.5, -23, -5], [41.5, -23, 0], [-41.5, 23, 0]]) for (let y = y0 + 1.3, i = 0; y < 13; y += 1.2, i++) { const k = i % 4; b.box(x + [1.1, 0, -1.1, 0][k], y, z + [0, 1.1, 0, -1.1][k], k % 2 ? 1.5 : 0.7, 0.16, k % 2 ? 0.7 : 1.5, 'rust'); }
  b.air(-22, -2, -4, -18, 0.5, 0).air(18, -2, -3, 22, 0.5, 1);   // collapsed concourse floor into the basement
  b.ramp([-20, 0, -4.2], [-20, -5, -13], 2, 'concrete', 0.25); b.ramp([22, 0, -0.5], [30, -5, -0.5], 2, 'concrete', 0.25);
  b.air(-32, 3.5, 16, -29, 5.5, 19).air(25, 3.5, -18, 28, 5.5, -15);   // holes between shop floors
  // --- ducts over the shops
  b.vent(-27, 2.25, -18, -23.5, -17).vent(23, 2.25, 17, 26.5, 18).vent(-2, 7.25, 17, 1.5, 18); b.vent(-12, -3.75, 10, -11, 21.5); b.air(-13, -5, 1, -10, -2.25, 11).air(-13, -5, 1, -8.5, -2.5, 3);
  b.vent(35.5, 2.25, 9.5, 40.5, 10.5); b.vent(-13, 10.5, -12, 3, -11);
  // --- escalators (stopped) and planters
  const esc = (x0, y0, x1, y1, z) => { b.ramp([x0, y0, z], [x1, y1, z], 1.5, 'grate', 0.35); for (const s of [-0.85, 0.85]) b.ramp([x0, y0 + 0.85, z + s], [x1, y1 + 0.85, z + s], 0.14, 'metal', 0.6, { noShadow: true }); };
  esc(-6, 0, -14.6, 5, 1.6); esc(3, 0, 10.6, 5, -1.6); esc(-14.4, 5, -3.6, 10, -1.6); esc(13.6, 5, 20.4, 10, 1.6);
  for (const x of [-28, 0, 28]) { b.cyl(x, 0, 0, 1.6, 0.6, 'marble', { seg: 12 }); b.cyl(x, 0.6, 0, 1.4, 0.1, 'dirt', { seg: 12 }); b.cyl(x, 0.6, 0, 0.18, 8.5, 'bark', { seg: 7 }); for (let i = 0; i < 4; i++) { const a = i * 1.7 + x; b.beam([x, 4 + i * 1.2, 0], [x + Math.cos(a) * 1.8, 5 + i * 1.2, Math.sin(a) * 1.8], 0.09, 'bark'); } }
  for (const x of [-32, -8, 6, 32]) for (const z of [-3.6, 3.6]) b.cyl(x, 0, z, 0.4, 14, 'marble', { seg: 10 });
  for (const [x, z] of [[-24, 2.5], [-10, -2.6], [14, 2.6], [25, -2.4]]) { b.box(x, 0, z, 2.6, 1.05, 1.4, 'planks'); b.box(x, 2.3, z, 2.9, 0.12, 1.7, 'carpet'); for (const s of [-1.2, 1.2]) b.cyl(x + s, 1.05, z, 0.05, 1.25, 'metal'); }
  // --- shop interiors
  for (const S of shops) {
    const { cx, y, s, kind, x0 } = S, z = (d) => s * d, col = NEON[S.k % 4];
    if (S.k % 3 !== 1) b.box(cx, y + 3.1, z(7.45), 4, 0.7, 0.15, 'lamp', { em: (S.k % 5 === 0 ? 2 : S.k % 7 === 3 ? 3 : 1), tint: col.map((q) => q * 0.8), collide: false, noShadow: true });
    if (S.k % 3 !== 1) b.light(cx, y + 2.9, z(6), col, 0.75, 9, S.k % 5 === 0 ? 1 : S.k % 7 === 3 ? 2 : 0);
    if (S.k % 2 === 0) b.lamp(cx, y + 3.98, z(16), S.k % 4 ? WARM : MOON, 0.75, 10, S.k % 6 === 0 ? 3 : 0);
    b.box(cx + 3, y, z(10.5), 2.4, 1.05, 0.9, 'planks');
    if (kind === 'books' || kind === 'music') for (let i = 0; i < 3; i++) { const X = x0 + 2.5 + i * 3; b.box(X, y, z(15.5), 0.6, kind === 'books' ? 2.6 : 1.3, 4.5, 'planks'); }
    else if (kind === 'clothes') for (let i = 0; i < 4; i++) { const X = x0 + 2.2 + (i % 2) * 5, Z = z(13 + Math.floor(i / 2) * 4); b.beam([X - 1.2, y + 1.5, Z], [X + 1.2, y + 1.5, Z], 0.05, 'metal'); b.box(X, y + 0.55, Z, 2, 0.9, 0.5, 'carpet'); for (const q of [-1.2, 1.2]) b.cyl(X + q, y, Z, 0.05, 1.5, 'metal'); }
    else if (kind === 'garden') for (let i = 0; i < 5; i++) { const X = x0 + 1.8 + i * 1.9, Z = z(12 + (i % 3) * 3); b.cyl(X, y, Z, 0.55, 0.7, 'brick', { seg: 8 }); b.cyl(X, y + 0.7, Z, 0.1, 1.6, 'bark', { seg: 5 }); b.sphere(X, y + 2.5, Z, 0.7, 'leaves', { collide: false }); }
    else if (kind === 'toys') for (let i = 0; i < 6; i++) { const q = 0.6 + r() * 0.7; b.box(x0 + 1.5 + i * 1.6, y, z(12 + r() * 6), q, q, q, i % 2 ? 'hazard' : 'planks', { ry: r() * 2 }); }
    else for (let i = 0; i < 2; i++) { b.box(cx - 2 + i * 4, y, z(15), 1.2, 0.95, 5, 'metal'); b.box(cx - 2 + i * 4, y + 0.95, z(15), 0.12, 0.9, 4.4, 'glass', { noShadow: true }); }
  }
  // cinema rows / food court tables / basement stacks
  for (let i = 0; i < 4; i++) { b.box(-25, 10, 12 + i * 2.6, 16, 0.9 + i * 0.12, 0.6, 'carpet'); b.box(-25, 10, -12 - i * 2.6, 16, 0.9, 0.6, 'carpet'); }
  b.box(-37.7, 10.6, 16, 0.2, 2.8, 10, 'plaster');
  for (let i = 0; i < 14; i++) { const x = 6 + (i % 7) * 4.6, z = (i < 7 ? 1 : -1) * (12 + (i % 2) * 4); b.cyl(x, 10, z, 0.09, 0.85, 'metal', { seg: 6 }); b.cyl(x, 10.85, z, 0.85, 0.08, 'planks', { seg: 10 }); }
  for (const s of [-1, 1]) { b.box(20, 10, s * 21.5, 26, 1.1, 0.8, 'metal'); b.box(20, 12.7, s * 21.5, 26, 0.7, 0.3, 'hazard'); }
  for (const [x, z] of [[-27, -15], [-27, -8], [-12, -15], [-13, -6], [9, 14], [15, 6], [28, 15], [28, 4], [10, 2]]) { b.box(x, -5, z, 1, 4, 1, 'concrete'); if (r() < 0.8) b.box(x + 1.9, -5, z + 0.4, 1.5, 1.4, 1.5, 'planks', { ry: r() }); }
  b.beam([-30, -1.6, -10], [-8, -1.6, -10], 0.22, 'rust'); b.beam([6, -1.6, 8], [32, -1.6, 8], 0.22, 'rust');
  // --- lights
  for (const [x, z, g] of [[-30, 0, 0], [-12, 0, 0], [3, 0, 1], [17, 0, 0], [34, 0, 0]]) b.light(x, 13.2, z, MOON, 2, 19, g).box(x, 13.88, z, 6, 0.12, 5, 'lamp', { em: g + 1, tint: [0.12, 0.16, 0.28], collide: false, noShadow: true });
  for (const y of [0, 5]) for (const s of [-1, 1]) for (const [x, g] of [[-30, 0], [-12, y ? 2 : 0], [8, 0], [27, y ? 0 : 1]]) b.lamp(x, y + 2.98, s * 23.5, WARM, 0.75, 10, g);
  for (const y of [0, 5]) for (const x of [-41.2, 41.2]) for (const z of [-12, 11]) b.lamp(x, y + 2.98, z, WARM, 0.75, 10, 0);
  for (const [x, z, g] of [[-30, 14, 1], [-18, 16, 0], [-25, -16, 0], [10, 14, 0], [22, 16, 2], [33, 13, 0], [9, -14, 0], [22, -16, 0], [34, -14, 3], [-5, 19.5, 0], [-5, -19.5, 0]]) b.lamp(x, Math.abs(z) === 19.5 ? 12.48 : 13.98, z, x < 0 ? [1, 0.35, 0.3] : WARM, 0.85, 11, g);
  for (const [x, z, y, g] of [[-22, -10, -1, 0], [-13, -2, -1, 1], [12, 10, -1, 0], [26, 9, -1, 2], [0, -8.5, -2, 0], [0, -1.5, -2, 0], [-24.5, 12, -2, 0], [-10, 22.5, -2, 0], [10, 22.5, -2, 0], [36, 13.5, -2, 0], [-41.5, -16, -2, 0], [-35, -13.5, -2, 0], [-11.5, 6, -2.3, 0]]) b.lamp(x, y - 0.02, z, WARM, 0.8, 10, g);
  for (const [x, z] of [[41.5, 23], [-41.5, -23], [41.5, -23], [-41.5, 23]]) { b.lamp(x, 13.9, z, [1, 0.3, 0.2], 0.9, 9); b.light(x, 4, z, WARM, 0.6, 8); }
  // --- gameplay
  for (let i = 0; i < 9; i++) b.spawn(30.2 + (i % 3) * 2.2, 0, -1.8 + Math.floor(i / 3) * 1.7, 1.57);
  b.mspawn(20, 10, -17).mspawn(-20, -5, -16);
  b.relay(-36, 0, 19).relay(35.5, 0, -19.5).relay(-24, -5, -2).relay(30.8, -5, 10).relay(-14, 10, 22.5).relay(35, 10, 14).relay(-36, 5, -19).relay(4, 5, 12.5).relay(16, 0, 24).relay(-41.2, 5, 5);
  b.cell(36, 5, 10).cell(-35, 10, -22).cell(4, 10, -23).cell(-9, 0, -23.5).cell(18.5, -5, 22).cell(-36, 5, 12).cell(9, 5, -19.5).cell(-29, -5, -17);
  b.exit(35.7, 0, 3, 'z').exit(-35.7, 0, 3, 'z').exit(9, -5, 16.5);
  dress(b, shops); more?.(b); return b.build();
};
