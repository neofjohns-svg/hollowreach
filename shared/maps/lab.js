// Abandoned Laboratory: three storeys around a containment atrium.
import { MapBuilder } from '../mapkit.js';
export default () => {
  const b = new MapBuilder('lab', { fog: [0.018, 0.026, 0.03], far: 42, ambient: [0.05, 0.062, 0.07], amb: 'hum' });
  const r = b.r, COLD = [0.7, 0.92, 1], SICK = [0.6, 1, 0.55], WARM = [1, 0.7, 0.4], RED = [1, 0.18, 0.12];
  b.mats('concrete', 'plaster', 'metal');
  // --- atrium, basement to roof, with balconies on two levels
  b.air(-10, -5, -10, 10, 10, 10, { wall: 'metal' });
  for (const [y, w] of [[0, 3], [5, 2]]) {
    b.solid(-10, y - 0.75, -10, 10, y, -10 + w, 'grate').solid(-10, y - 0.75, 10 - w, 10, y, 10, 'grate');
    b.solid(-10, y - 0.75, -10, -10 + w, y, 10, 'grate').solid(10 - w, y - 0.75, -10, 10, y, 10, 'grate');
  }
  // --- ground ring corridor
  b.air(-18, 0, -18, 18, 3.25, -15).air(-18, 0, 15, 18, 3.25, 18).air(-18, 0, -18, -15, 3.25, 18).air(15, 0, -18, 18, 3.25, 18);
  for (const s of [-1, 1]) { b.air(-1.5, 0, s * 9, 1.5, 3, s * 16); b.air(s * 9, 0, -1.5, s * 16, 3, 1.5); }
  // --- ground rooms
  b.mats('tile', 'plaster', 'metal');
  b.air(-12, 0, -36, 12, 4, -21);                                   // reception
  b.air(21, 0, -36, 37, 4, -14, { wall: 'tile' });                  // cryo
  b.air(21, 0, -10, 37, 4, 9);                                      // genetics
  b.air(-10, 0, 21, 13, 4, 36, { floor: 'concrete' });              // storage
  b.air(-37, 0, 20, -14, 4, 36, { floor: 'concrete', wall: 'metal' }); // specimen cells
  b.air(-37, 0, -10, -21, 4, 12, { floor: 'carpet' });              // offices
  b.air(-37, 0, -36, -16, 4, -14, { wall: 'tile' });                // medical
  b.air(20, -5, 13, 37, 9, 36, { floor: 'grate', wall: 'rust', ceil: 'rust' }); // reactor hall
  b.solid(20, -0.5, 13, 24, 0, 36, 'grate').solid(20, -0.5, 13, 37, 0, 17, 'grate').solid(33, 4.5, 13, 37, 5, 36, 'grate').solid(20, 4.5, 32, 37, 5, 36, 'grate');
  // ring <-> rooms
  b.mats('concrete', 'plaster', 'metal');
  b.air(-8, 0, -22, -5, 3, -17).air(5, 0, -22, 8, 3, -17);
  b.air(17, 0, -17.5, 22, 3, -15).air(17, 0, -7, 22, 3, -4.5).air(17, 0, 4, 22, 3, 6.5);
  b.air(17, 0, 14, 21, 3, 16.5).air(6, 0, 17, 9, 3, 22).air(-7, 0, 17, -4, 3, 22);
  b.air(-17.5, 0, 17, -15, 3, 21).air(-22, 0, 6, -17, 3, 8.5).air(-22, 0, -7, -17, 3, -4.5).air(-18, 0, -21, -15.5, 3, -15);
  // outer loop: room to room
  b.air(11, 0, -31, 22, 3, -28.5).air(27, 0, -15, 30, 3, -9).air(29, 0, 8, 32, 3, 14).air(12, 0, 28, 21, 3, 30.5);
  b.air(-15, 0, 29, -9, 3, 31.5).air(-32, 0, 11, -29, 3, 21).air(-31, 0, -15, -28, 3, -9).air(-17, 0, -32, -11, 3, -29.5);
  // --- upper floor: four wings joined at the corners, opening on the upper balcony
  b.mats('carpet', 'plaster', 'plaster');
  b.air(-13, 5, -29, 13, 8.5, -13).air(-13, 5, 13, 13, 8.5, 28).air(-31, 5, -10, -13, 8.5, 12).air(13, 5, -10, 31, 8.5, 10);
  for (const s of [-1, 1]) { b.air(-7, 5, s * 9, -4, 8, s * 14); b.air(3, 6, s * 9, 8, 8, s * 14); }
  b.air(-14, 5, -3, -9, 8, 0).air(9, 5, 2, 14, 8, 5);
  b.air(-20, 5, -18, -12, 8, -15.5).air(-20, 5, -18, -17.5, 8, -9).air(12, 5, -18, 20, 8, -15.5).air(17.5, 5, -18, 20, 8, -9);
  b.air(-20, 5, 15.5, -12, 8, 18).air(-20, 5, 11, -17.5, 8, 18).air(30, 5, 4, 36, 8, 7).air(33.5, 5, 4, 36, 8, 14);
  // --- basement
  b.mats('concrete', 'brick', 'concrete');
  b.air(9, -5, -1.5, 28, -2, 1.5).air(25.5, -5, 0, 28, -2, 14);                 // to reactor
  b.air(-34, -5, -2, -9, -2, 1).air(-34, -5, -2, -30, -1.75, 26).air(-34, -5, 22, -20, -1.75, 26);
  b.air(-1.5, -5, -30, 1.5, -2, -9).air(-1.5, -5, 9, 1.5, -2, 30).air(0, -5, 27, 22, -2, 30);
  b.air(-24, -5, -24, 1, -2, -21).air(-24, -5, -24, -21, -2, 0);
  // --- vertical shafts
  b.air(-1.5, -5, -31, 1.5, 0.5, -28).air(-23, -5, 23, -20, 0.5, 26).air(-1.5, -5, 27.5, 1.5, 0.5, 30.5);
  b.air(-24, -5, -24, -21.5, 0.5, -21.5);
  b.air(12.5, 0, -22, 15.5, 8.5, -18, { wall: 'rust' }).air(12.5, 0, -20, 15.5, 2.75, -17).air(12, 5, -21, 14, 8, -18);     // NE lift shaft
  b.air(-15.5, 0, 18.5, -12.5, 8.5, 21.5, { wall: 'rust' }).air(-15.5, 0, 17, -13, 2.75, 19.5).air(-13.5, 5, 19, -11, 8, 21); // SW lift shaft
  for (const [x, z] of [[14, -20], [-14, 20]]) for (let i = 0; i < 5; i++) b.box(x + (i % 2 ? 1.2 : -1.2), 1.3 + i * 1.15, z, 0.6, 0.2, 1.6, 'rust');
  // --- ventilation (runner-only)
  b.vent(-20, 2.75, -27, -11, -26).vent(11, 2.75, -25, 22, -24).vent(35, 2.75, -15, 36, -9).vent(12, 2.75, 33, 21, 34);
  b.vent(-26, 2.75, 11, -25, 21).vent(-22, 2.75, 2, -17, 3).vent(-9.5, 2.5, 9, -8.5, 22);
  b.vent(-16, 1, -1, -9, 0);
  // --- atrium: the containment column
  b.cyl(0, -5, 0, 2.6, 1, 'metal', { seg: 14 }); b.cyl(0, 6.2, 0, 2.6, 4, 'metal', { seg: 14 });
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; if (i === 1) continue; b.cyl(Math.cos(a) * 2.3, -4, Math.sin(a) * 2.3, 0.14, 10.2, 'metal', { seg: 6 }); }
  for (let i = 0; i < 5; i++) { const a = 0.5 + i * 1.05, h = [3.5, 2, 5, 1.2, 4][i]; b.box(Math.cos(a) * 2.1, -4, Math.sin(a) * 2.1, 1.9, h, 0.08, 'glass', { ry: Math.PI / 2 - a, noShadow: true }); }
  b.ramp([-7, 0, 0], [-2.2, 0.3, 0.4], 1.2, 'grate', 0.12); b.ramp([7.1, 5, 1], [2, 4.2, 0], 1, 'grate', 0.12); b.beam([-8, 4.2, -5], [2, 5.4, -2], 0.16, 'rust');
  for (const [x, z] of [[-9.6, -6], [9.6, 6], [6, -9.6], [-6, 9.6]]) { b.cyl(x, -5, z, 0.22, 15, 'rust', { seg: 8 }); for (let y = -3.5; y < 9; y += 2.2) b.cyl(x, y, z, 0.34, 0.18, 'rust', { seg: 8 }); }
  for (const [x, z, h] of [[-5, -5, 2.4], [5, 5, 2.8], [6, -5, 1.6], [-5, 6, 1.8]]) b.box(x, -5, z, 2, h, 2, 'metal');
  // --- reactor machinery (climbable)
  for (const [x, z, R, h] of [[29, 25, 2.4, 8], [25.5, 29, 1.2, 6.5], [34, 21, 1.4, 5]]) { b.cyl(x, -5, z, R, h, 'rust', { seg: 12 }); b.cyl(x, -5 + h * 0.45, z, R + 0.35, 0.35, 'metal', { seg: 12 }); b.cyl(x, -5 + h, z, R * 0.6, 0.8, 'metal', { seg: 10 }); }
  b.beam([29, 1.5, 25], [37, 3.5, 25], 0.35, 'rust'); b.beam([25.5, 1, 29], [25.5, 4.4, 36], 0.3, 'rust'); b.beam([20, 6.8, 20], [37, 6.8, 20], 0.25, 'rust'); b.beam([20, 6.8, 27], [37, 6.8, 27], 0.25, 'rust');
  b.ramp([24, 0, 19], [30, -5, 18.5], 1.6, 'grate', 0.15); b.ramp([22, 0, 31], [22, 5, 24], 1.4, 'grate', 0.15); b.box(22, 4.75, 32.2, 1.6, 0.25, 0.6, 'grate');
  // --- furnishing
  b.box(0, 0, -25, 7, 1.1, 1, 'plaster'); b.box(-3, 0, -24, 1, 1.1, 2.2, 'plaster'); for (const x of [-9, 9]) for (const z of [-34, -25]) b.box(x, 0, z, 0.9, 4, 0.9, 'concrete');
  for (let i = 0; i < 5; i++) { b.cyl(24 + i * 2.6, 0, -34, 0.75, 2.8, 'glass', { seg: 10, noShadow: true }); b.cyl(24 + i * 2.6, 2.8, -34, 0.85, 0.35, 'metal', { seg: 10 }); }
  b.box(29, 0, -25, 1.4, 1, 7, 'metal'); b.box(34.5, 0, -22, 2, 2.6, 1.2, 'metal'); b.box(24, 0, -20, 2, 1.7, 1.2, 'metal');
  for (const z of [-6, -1, 5]) { b.box(28.5, 0, z, 6, 1, 1.1, 'metal'); b.box(28.5, 1.9, z, 6, 0.08, 0.7, 'glass', { noShadow: true }); b.cyl(25.7, 1, z, 0.04, 1, 'metal'); b.cyl(31.3, 1, z, 0.04, 1, 'metal'); }
  for (let x = -7; x <= 11; x += 4.5) for (const z of [25, 33]) { b.box(x, 0, z, 1, 0.12, 4, 'rust'); for (const y of [1.2, 2.4]) b.box(x, y, z, 1, 0.1, 4, 'rust'); for (const s of [-1.9, 1.9]) b.box(x, 0, z + s, 1, 2.9, 0.1, 'rust'); if (r() < 0.8) b.box(x, 1.3, z + r() * 2 - 1, 0.7, 0.7, 0.8, 'planks'); }
  for (let i = 0; i < 5; i++) { // broken containment cells
    const x = -35 + i * 4.4; b.box(x, 0, 33.5, 0.2, 3.2, 5, 'metal'); if (i % 2 === 0) b.box(x + 2.2, 0, 31, 3.4, 2.4, 0.08, 'glass', { rx: i ? 0.18 : 0, noShadow: true }); else b.box(x + 1, 0, 31, 1.4, 1, 0.08, 'glass', { noShadow: true });
  }
  b.box(-26, 0, 25, 3, 1.2, 1.4, 'metal');
  for (const [x, z] of [[-34, -6], [-34, 0], [-34, 7], [-26, -5], [-26, 8]]) { b.box(x, 0, z, 2.6, 0.85, 1.3, 'planks'); b.box(x, 0, z + 1.6, 3, 1.7, 0.12, 'carpet'); }
  for (const z of [-32, -28, -24, -20]) { b.box(-35, 0, z, 2.4, 0.7, 1.1, 'metal'); b.box(-35, 0, z + 1.8, 2.6, 2, 0.06, 'glass', { noShadow: true }); }
  b.box(-24, 0, -33, 5, 1, 1, 'tile'); b.cyl(-22, 0, -26, 0.9, 1.1, 'metal'); b.cyl(-22, 3, -26, 0.8, 0.2, 'lamp', { em: 2, tint: COLD, noShadow: true });
  for (const [x, z] of [[-8, -26], [6, -20], [-6, 22], [8, 18], [-25, 5], [-18, -4], [22, -6], [26, 6]]) { b.box(x, 5, z, 2.8, 0.9, 1.2, 'planks', { ry: r() * 0.6 }); if (r() < 0.6) b.box(x + 1.8, 5, z + 1.6, 1.2, 2.2, 0.6, 'metal'); }
  for (const [x, z] of [[-32, 10], [-26, 24], [-12, -0.5], [14, 0], [27, 8], [0, 20], [-10, -22.5]]) b.beam([x, -2.3, z - 1.4], [x + 0.6, -2.3, z + 1.4], 0.1, 'rust');
  // --- doors: every one has at least one alternative way around
  b.door(0, 0, -13, 3, 3).door(0, 0, 13, 3, 3).door(13, 0, 0, 3, 3, 'z').door(-13, 0, 0, 3, 3, 'z');
  b.door(16, 0, -28.5 - 1.25, 2.5, 3, 'z').door(-30.5, 0, 16, 3, 3).door(30.5, 0, 11, 3, 3).door(-29.5, 0, -12, 3, 3);
  // --- lights
  for (const [x, z, g] of [[-10, -16.5, 0], [8, -16.5, 1], [16.5, -10, 0], [16.5, 9, 2], [-16.5, -9, 3], [-16.5, 10, 0], [0, 16.5, 1], [12, 16.5, 0]]) b.lamp(x, 3.2, z, COLD, 0.95, 10, g);
  b.lamp(-6, 3.95, -30, WARM, 1.1, 12, 1); b.lamp(6, 3.95, -27, COLD, 1.2, 12); b.lamp(28, 3.95, -30, [0.45, 0.75, 1], 1.4, 13); b.lamp(30, 3.95, -18, [0.45, 0.75, 1], 1, 10, 2);
  b.lamp(29, 3.95, -5, SICK, 1.1, 11); b.lamp(27, 3.95, 5, SICK, 1, 10, 3); b.lamp(-4, 3.95, 29, WARM, 1.1, 12); b.lamp(8, 3.95, 25, WARM, 0.9, 10, 2);
  b.lamp(-31, 3.95, 28, RED, 1.3, 12, 1); b.lamp(-19, 3.95, 25, COLD, 1, 11); b.lamp(-29, 3.95, -4, WARM, 1, 11); b.lamp(-28, 3.95, 7, COLD, 0.9, 10, 3);
  b.lamp(-30, 3.95, -28, COLD, 1.2, 12, 2); b.lamp(-22, 3.95, -19, COLD, 1, 10);
  b.light(0, -1, 0, SICK, 1.9, 14); b.sphere(0, -3.2, 0, 0.7, 'lamp', { em: 1, tint: SICK, collide: false, noShadow: true });
  b.lamp(-6, 9.95, 6, COLD, 1.1, 14, 1); b.lamp(6, 9.95, -6, COLD, 1.1, 14);
  b.light(29, -1, 21, RED, 2, 15, 2); b.lamp(30, 8.95, 28, WARM, 1.6, 16); b.lamp(23, 8.95, 16, WARM, 1.2, 13);
  for (const [x, z, g] of [[-5, -21, 0], [7, -25, 2], [-4, 20, 0], [7, 24, 1], [-24, -2, 0], [-19, 8, 3], [22, 0, 0], [28, 6, 2], [18.7, -14, 0], [-18.7, -14, 0], [-18.7, 15, 0], [35, 9, 0]]) b.lamp(x, z === -14 || z === 15 || z === 9 ? 7.95 : 8.45, z, WARM, 0.85, 10, g);
  for (const [x, z, g] of [[18, 0, 0], [26.7, 9, 1], [-20, -0.5, 0], [-32, 12, 2], [-27, 24, 0], [0, -20, 0], [0, 19, 3], [12, 28.5, 0], [-14, -22.5, 0], [-22.5, -12, 1]]) b.lamp(x, -2.02, z, WARM, 0.75, 9, g);
  for (const [x, z] of [[14, -20], [-14, 20]]) b.lamp(x, 8.4, z, RED, 1, 10);
  // --- gameplay
  for (const [x, z] of [[-3, -34], [0, -34], [3, -34], [-5, -32], [5, -32], [-2, -31.5], [2, -31.5], [-6, -29], [6, -29]]) b.spawn(x, 0, z, Math.PI);
  b.mspawn(28, -5, 32.5).mspawn(-24, -5, 24.5);
  b.relay(33, 0, -17).relay(35, 0, 7).relay(-20, 0, 33).relay(-35, 0, 3).relay(-20, 0, -34).relay(3, -5, 8).relay(35, -5, 34).relay(9, 5, 26).relay(-29, 5, 10).relay(8.7, 0, 29);
  b.cell(23, 0, -33).cell(-36, 0, 22).cell(-6, 5, -28).cell(29, 5, -8).cell(-32, -5, 20).cell(26.7, -5, 4).cell(35, 5, 15).cell(-36, 0, -18);
  b.exit(-23, 0, -15.2).exit(8, 0, 22.5).exit(35.8, 0, -2, 'z');
  return b.build();
};
