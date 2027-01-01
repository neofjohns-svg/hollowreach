// Abandoned Laboratory: three storeys around a containment atrium, with an outer ring of specialist rooms.
import { MapBuilder } from '../mapkit.js'; import dress from './detail/lab.js';
export default (more) => {
  const b = new MapBuilder('lab', { fog: [0.018, 0.026, 0.03], far: 42, ambient: [0.05, 0.062, 0.07], amb: 'hum', horror: { far: [14, 8], beast: 15, fog: [0.036, 0.047, 0.044], step: 'boot' } });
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
  // --- ventilation
  b.vent(-20, 2.25, -27, -11, -26).vent(11, 2.25, -25, 22, -24).vent(35, 2.25, -15, 36, -9).vent(12, 2.25, 33, 21, 34);
  b.vent(-26, 2.25, 11, -25, 21).vent(-22, 2.25, 2, -17, 3).vent(-9.5, 2, 9, -8.5, 22);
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
  // ================================================================ outer laboratory
  const GREEN = [0.45, 1, 0.6], BLUE = [0.4, 0.7, 1], both = (f) => [-1, 1].forEach(f);
  b.mats('tile', 'plaster', 'metal');
  b.air(-9, 0, -50, 9, 4, -40);                                              // security checkpoint
  b.air(-54, 0, -36, -40, 4, -18, { wall: 'tile' });                         // operating theatre
  b.air(-54, 0, -10, -40, 4, 11, { floor: 'dirt', wall: 'glass' });          // greenhouse
  b.air(-54, 0, 17, -40, 4, 35, { wall: 'tile' });                           // morgue
  b.air(40, 0, -34, 54, 4, -16, { floor: 'grate', wall: 'metal' });          // server room
  b.air(40, 0, -10, 54, 4, 9);                                               // chemistry
  b.air(40, 0, 14, 56, 9, 36, { floor: 'grate', wall: 'metal' });            // centrifuge chamber
  b.solid(40, 4.5, 14, 43, 5, 36, 'grate').solid(40, 4.5, 33, 56, 5, 36, 'grate');
  b.air(-12, 0, 40, 14, 6.5, 54, { floor: 'concrete', wall: 'concrete' });   // loading dock
  b.mats('carpet', 'plaster', 'plaster');
  b.air(-50, 5, -8, -36, 8.5, 9);                                            // archive (upper)
  b.air(38, 5, -8, 50, 8.5, 6, { floor: 'tile', wall: 'metal' });            // control room (upper)
  b.mats('concrete', 'brick', 'concrete');
  b.air(-54, -5, -4, -38, -1.75, 22);                                        // kennels (basement)
  b.air(5, -5, -25, 22, -1.5, -13, { wall: 'rust', floor: 'grate' });        // generator hall (basement)
  // links: every new area has at least two ways in
  b.mats('concrete', 'plaster', 'metal');
  both((s) => b.air(s * 5.5, 0, -41, s * 8, 3, -35));
  b.air(-49, 0, -46.5, -8, 3, -44).air(-49, 0, -46.5, -46.5, 3, -35).air(8, 0, -46.5, 50, 3, -44).air(47.5, 0, -46.5, 50, 3, -33);
  b.air(-41, 0, -36, -36, 3, -33.5).air(-46, 0, -16.75, -36, 3, -14.25).air(-46, 0, -19, -43.5, 3, -9);
  b.air(-41, 0, -3.5, -36, 3, -1).air(-41, 0, 9, -36, 3, 11).air(-49, 0, 10, -46.5, 3, 18).air(-41, 0, 25, -36, 3, 27.5);
  b.air(36, 0, -30, 41, 3, -27.5).air(36, 0, -20, 41, 3, -17.5).air(46, 0, -17, 48.5, 3, -9).air(36, 0, 2.5, 41, 3, 5).air(45, 0, 8, 47.5, 3, 15);
  b.air(36, 0, 14, 41, 3, 16.5).air(36, 5, 28, 41, 8, 30.5);
  b.air(-6, 0, 35, -3.5, 3, 41).air(7.5, 0, 35, 10, 3, 41);
  b.air(-47, 0, 34, -44.5, 3, 48).air(-47, 0, 45.5, -11, 3, 48).air(13, 0, 45.5, 49, 3, 48).air(46.5, 0, 35, 49, 3, 48);
  b.air(-37, 5, -6, -30, 8, -3.5).air(-37, 5, 4, -30, 8, 6.5).air(30, 5, -6, 39, 8, -3.5).air(35, 5, 4, 39, 8, 6);
  b.air(-39, -5, 2, -33, -2, 4.5).air(-39, -5, 15, -33, -2, 17.5).air(1, -5, -22, 6, -2, -19.5).air(14, -5, -14, 16.5, -2, -1);
  b.air(-49.5, 3.5, 6, -47.5, 5.25, 8).air(47, 3.5, -6.5, 49, 5.25, -4.5).air(-53, -2, 6, -51, 0.25, 8);          // drops between storeys
  b.vent(-40.5, 2.25, -23, -36.5, -22).vent(-0.5, 2.25, -41, 0.5, -35.25).vent(41, 2.25, 35.5, 42, 46);
  // small parts, reused everywhere
  const screen = (x, y, z, w, h, axis, c, g = 0) => { b.box(x, y, z, axis === 'x' ? w + 0.12 : 0.1, h + 0.12, axis === 'x' ? 0.1 : w + 0.12, 'metal', { collide: false, noShadow: true }); b.box(x, y + 0.06, z, axis === 'x' ? w : 0.13, h, axis === 'x' ? 0.13 : w, 'lamp', { em: g + 1, tint: c, collide: false, noShadow: true }); };
  const desk = (x, y, z, axis, c, g) => { const X = axis === 'x'; b.box(x, y + 0.72, z, X ? 2.2 : 0.9, 0.08, X ? 0.9 : 2.2, 'metal'); both((s) => b.box(x + (X ? s : 0), y, z + (X ? 0 : s), X ? 0.08 : 0.8, 0.72, X ? 0.8 : 0.08, 'metal')); screen(x, y + 0.86, z, 0.7, 0.45, axis, c, g); };
  const pipes = (x0, z0, x1, z1, y) => { const X = Math.abs(x1 - x0) > Math.abs(z1 - z0); for (const [o, r, m] of [[0, 0.09, 'rust'], [0.24, 0.06, 'metal'], [0.42, 0.05, 'metal']]) b.beam([x0 + (X ? 0 : o), y, z0 + (X ? o : 0)], [x1 + (X ? 0 : o), y, z1 + (X ? o : 0)], r, m, { seg: 6, noShadow: true }); };
  const frame = (x, y, z, w, axis) => { const X = axis === 'x'; both((s) => b.box(x + (X ? s * (w / 2 - 0.08) : 0), y, z + (X ? 0 : s * (w / 2 - 0.08)), 0.16, 2.95, 0.16, 'hazard', { noShadow: true })); b.box(x, y + 2.8, z, X ? w : 0.16, 0.16, X ? 0.16 : w, 'hazard', { noShadow: true }); };
  const crate = (x, y, z, s, ry = 0) => b.box(x, y, z, s, s, s, 'planks', { ry });
  // security: scanners, glass booth, turnstiles
  both((s) => { b.box(s * 6.75, 0, -43, 0.25, 2.6, 1.2, 'metal'); b.box(s * 4.2, 0, -43, 0.25, 2.6, 1.2, 'metal'); b.box(s * 5.5, 2.6, -43, 2.8, 0.25, 1.2, 'metal'); screen(s * 5.5, 2.65, -42.35, 1.2, 0.14, 'x', s > 0 ? RED : GREEN); });
  b.box(0, 0, -45.5, 4.5, 1, 0.15, 'metal'); b.box(0, 1, -45.5, 4.5, 1.6, 0.06, 'glass', { noShadow: true }); both((s) => b.box(s * 2.25, 0, -47, 0.15, 1.1, 3, 'metal')); desk(0, 0, -46.6, 'x', BLUE); for (let i = 0; i < 5; i++) screen(-2.4 + i * 1.2, 2.3, -49.9, 1, 0.65, 'x', i === 3 ? RED : BLUE, i % 3);
  for (const x of [-7.6, 7.6]) b.box(x, 0, -48.6, 1.4, 2.1, 0.7, 'metal');
  // operating theatre: tiered gallery round a table
  b.cyl(-47, 0, -27, 1.1, 0.25, 'metal', { seg: 12 }); b.box(-47, 0.25, -27, 0.5, 0.65, 0.5, 'metal'); b.box(-47, 0.9, -27, 0.9, 0.14, 2.4, 'plaster'); b.cyl(-47, 2.9, -27, 0.95, 0.16, 'lamp', { em: 2, tint: COLD, seg: 12, noShadow: true }); b.cyl(-47, 3, -27, 0.06, 1, 'metal', { seg: 6 });
  for (let i = 0; i < 3; i++) { b.box(-53.3 + i * 0.95, 0, -27, 0.95, 1.8 - i * 0.6, 11, 'concrete'); } for (const [x, z] of [[-43, -31], [-43.4, -23.5], [-49.4, -21]]) { b.box(x, 0, z, 1.3, 0.85, 0.7, 'metal'); b.box(x, 0.85, z, 0.4, 0.3, 0.3, 'tile'); } screen(-40.1, 1.5, -29, 1.6, 0.9, 'z', GREEN, 1); b.beam([-45.6, 0, -25.4], [-45.6, 2, -25.4], 0.03, 'metal', { seg: 5 }); b.beam([-45.6, 2, -25.4], [-46.6, 1.7, -26.2], 0.03, 'metal', { seg: 5 });
  // greenhouse: overgrown planters you can climb, vines, a dead tree through the middle
  for (const x of [-51.5, -47, -42.6]) for (const z of [-6.8, 0, 5]) { if (x === -51.5 && z === 5) continue; b.box(x, 0, z, 1.5, 0.75, 3.6, 'planks'); b.box(x, 0.75, z, 1.3, 0.06, 3.4, 'dirt'); for (let k = 0; k < 3; k++) b.prop({ t: 3, x: x + r() * 0.6 - 0.3, y: 0.8, z: z - 1.2 + k * 1.2, r: 0.34 + r() * 0.3, h: 0.6 + r() * 1.3, mat: 'leaves', collide: false, noShadow: true, seg: 5 }); }
  b.beam([-49.3, -0.2, -3.5], [-48.6, 2.2, -2.8], 0.32, 'bark', { seg: 7 }); b.beam([-48.6, 2.1, -2.8], [-45, 3.4, -4.4], 0.2, 'bark', { seg: 6 }); b.beam([-48.6, 2.1, -2.8], [-50.8, 3.5, 0.6], 0.18, 'bark', { seg: 6 }); for (const z of [-8, -3, 2.5, 8]) b.beam([-54, 3.55, z], [-40, 3.55, z], 0.07, 'metal', { seg: 6, noShadow: true });
  for (let i = 0; i < 12; i++) b.beam([-53.5 + r() * 13, 4, -9 + r() * 18], [-53.5 + r() * 13, 2.4 + r(), -9 + r() * 18], 0.025, 'leaves', { collide: false, noShadow: true, seg: 4 });
  // morgue: a wall of drawers, some pulled out, and two tables
  for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { const out = (i * 5 + j * 3) % 7 === 0 ? 1.7 : 0.12; b.box(-53.9 + out / 2, 0.25 + j * 1.05, 19.2 + i * 2.6, out, 0.85, 1.9, 'metal', { noShadow: true }); } for (const z of [22, 30.5]) { b.box(-46, 0, z, 0.4, 0.8, 0.4, 'metal'); b.box(-46, 0.8, z, 2.4, 0.1, 0.9, 'metal'); b.box(-46, 0.9, z, 1.9, 0.22, 0.6, 'plaster'); } b.box(-41, 0, 32, 1.4, 2, 2.6, 'metal'); b.box(-41.2, 0, 20, 1.6, 0.9, 3, 'tile');
  // server room: aisles of racks with blinking faces, some toppled
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const x = 42.6 + i * 3, z = -31 + j * 5.2; if (i === 2 && j === 1) { b.box(x, 0.55, z, 1, 0.9, 3.4, 'metal', { rz: 1.15 }); continue; } b.box(x, 0, z, 1, 2.5, 3.4, 'metal'); both((s) => { for (let k = 0; k < 3; k++) b.box(x + s * 0.52, 0.5 + k * 0.65, z, 0.03, 0.07, 2.9, 'lamp', { em: 1 + ((i + j + k) % 4), tint: [GREEN, BLUE, BLUE, RED][(i * 2 + j + k) % 4], collide: false, noShadow: true }); }); } for (const x of [44.1, 50.1]) pipes(x, -34, x, -16, 3.45);
  // chemistry: benches with glassware, fume hoods, an emergency shower
  for (const z of [-6.5, -1.5, 5.8]) { b.box(47, 0, z, 6, 0.95, 1.2, 'tile'); for (let k = 0; k < 6; k++) { const x = 44.6 + k * 0.95; if (k % 2) b.cyl(x, 0.95, z + r() * 0.5 - 0.25, 0.09, 0.3, 'glass', { seg: 6, noShadow: true }); else b.sphere(x, 1.08, z + r() * 0.5 - 0.25, 0.13, 'lamp', { em: 1, tint: [SICK, BLUE, [1, 0.45, 0.8]][k / 2], collide: false, noShadow: true }); } b.box(47, 1.7, z, 5, 0.07, 0.5, 'glass', { noShadow: true }); both((s) => b.cyl(47 + s * 2.4, 0.95, z, 0.04, 0.75, 'metal', { seg: 5 })); } for (const z of [-7.5, -4, 1, 7.4]) { b.box(53.4, 0, z, 1.2, 1, 2, 'metal'); b.box(53.4, 2.2, z, 1.2, 1.8, 2, 'metal'); b.box(52.85, 1, z, 0.05, 0.6, 2, 'glass', { noShadow: true }); }
  // centrifuge: a great arm on a hub, made for climbing and swinging
  b.cyl(49.5, 0, 24, 1.4, 3.4, 'metal', { seg: 12 }); b.cyl(49.5, 3.4, 24, 0.5, 3, 'rust', { seg: 8 }); b.beam([44.6, 3.9, 21], [54.4, 3.9, 27], 0.3, 'hazard', { seg: 8 }); b.box(44.6, 3, 21, 1.8, 1.7, 1.8, 'metal', { ry: -0.55 }); b.box(54.2, 3.1, 26.9, 1.2, 1.5, 1.2, 'rust', { ry: -0.55 }); for (let i = 0; i < 8; i++) { const a = i * 0.785 + 0.3; b.box(49.5 + Math.cos(a) * 5.4, 0, 24 + Math.sin(a) * 5.4, 1.5, 0.9, 0.25, 'hazard', { ry: Math.PI / 2 - a }); }
  for (const z of [18, 30]) b.beam([40, 7.4, z], [56, 7.4, z], 0.22, 'rust', { seg: 7 }); b.beam([49.5, 6.4, 24], [49.5, 9, 24], 0.12, 'metal', { seg: 6 }); b.ramp([54.6, 0, 18], [54.6, 5, 33.2], 1.4, 'grate', 0.15); for (let z = 15; z < 33; z += 2.4) b.cyl(42.9, 5, z, 0.04, 1, 'hazard', { seg: 5, noShadow: true }); b.beam([42.9, 6, 14.4], [42.9, 6, 32.8], 0.045, 'hazard', { seg: 5, noShadow: true });
  // loading dock: stacked crates, a crane beam, a shutter that will never open again
  for (const [x, z, n, s] of [[-9.5, 43, 3, 1.7], [-7.4, 43.2, 2, 1.7], [-9.3, 51.5, 2, 2], [11, 42.6, 3, 1.6], [11.4, 51, 2, 2.1], [8.8, 51.6, 1, 1.8], [1, 44.2, 1, 1.5], [3, 49.4, 2, 1.6]]) for (let k = 0; k < n; k++) crate(x + r() * 0.16, k * s, z + r() * 0.16, s * 0.98, r() * 0.24 - 0.12); b.beam([-12, 5.6, 47], [14, 5.6, 47], 0.22, 'hazard', { seg: 7 }); b.beam([4, 5.6, 47], [4, 3.3, 47], 0.04, 'metal', { seg: 5 }); b.sphere(4, 3.1, 47, 0.24, 'rust'); for (let i = 0; i < 10; i++) b.box(-1.5, 0.2 + i * 0.42, 53.9, 7, 0.34, 0.12, 'metal', { noShadow: true }); both((s) => b.box(-1.5 + s * 3.7, 0, 53.7, 0.35, 4.6, 0.5, 'hazard')); b.box(-3, 0, 48.6, 1.5, 1.2, 2.6, 'hazard'); b.box(-3, 1.2, 49.3, 1.4, 1, 1.1, 'metal'); both((s) => b.box(-3 + s * 0.4, 0.05, 46.6, 0.2, 0.08, 1.6, 'metal'));
  // archive: tall shelves, reading desk
  for (const x of [-48, -44.8, -41.6, -38.4]) { if (x === -48) { b.box(x, 5, -2, 0.7, 2.6, 8, 'planks'); continue; } for (const z of [-3.9, 3.9]) { b.box(x, 5, z, 0.7, 2.6, 4.6, 'planks'); for (const y of [5.5, 6.3, 7.1]) both((s) => b.box(x + s * 0.33, y, z, 0.1, 0.4, 4.2, r() < 0.5 ? 'carpet' : 'rust', { collide: false, noShadow: true })); } } desk(-43.2, 5, 7.8, 'x', WARM);
  // control room: banked consoles before a wall of dead monitors
  for (let i = 0; i < 4; i++) desk(41 + i * 2.6, 5, -1, 'x', [GREEN, BLUE, RED, GREEN][i], i % 4); for (let i = 0; i < 3; i++) desk(42.4 + i * 2.6, 5, 2.4, 'x', [BLUE, GREEN, BLUE][i], (i + 1) % 4); for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) if ((i + j * 2) % 4) screen(39.9 + i * 1.75, 6 + j * 1.1, 5.9, 1.5, 0.9, 'x', (i + j) % 3 ? BLUE : RED, (i + j) % 4);
  // kennels: barred pens, one bent open
  for (let i = 0; i < 5; i++) { const z = -1.4 + i * 4.8; b.box(-51.7, -5, z + 2.4, 4.6, 2.6, 0.15, 'concrete'); for (let k = 0; k < 8; k++) { if (i === 2 && k > 2 && k < 6) continue; b.cyl(-49.4, -5, z - 2.1 + k * 0.56, 0.035, 3.2, 'metal', { seg: 5, noShadow: true, ...(i === 1 && (k === 3 || k === 4) ? { collide: false } : {}) }); if ((i === 0 || i === 3) && k === 3) k += 3; } b.box(-53.4, -5, z + 0.6, 1, 0.25, 1.4, 'rust'); } for (const z of [0, 10, 19.5]) b.box(-40, -5, z, 1.4, 1.1, 1.8, 'metal'); pipes(-44, -4, -44, 22, -2.1);
  for (const x of [-51.6, 48.6]) for (let k = 0; k < 3; k++) b.box(x, (x < 0 ? -4.4 : 0.5) + k * 1.25, x < 0 ? 8.3 : -6.9, 1.4, 0.14, 0.5, 'rust'); for (let k = 0; k < 3; k++) b.box(-49.8, 0.7 + k * 1.25, 7, 0.5, 0.14, 1.4, 'rust');
  // generator hall
  for (const x of [9, 18.4]) { b.beam([x, -3.9, -22.4], [x, -3.9, -16], 1.05, 'rust', { seg: 10 }); for (const z of [-21.5, -19.2, -17]) b.box(x, -5, z, 2.4, 0.9, 0.35, 'metal'); b.cyl(x, -3.2, -19.2, 0.35, 1.8, 'metal', { seg: 8 }); } b.box(13.7, -5, -24.4, 5, 2.3, 0.9, 'metal'); for (let i = 0; i < 4; i++) screen(12 + i * 1.15, -3.9, -23.9, 0.8, 0.5, 'x', i === 2 ? RED : WARM, i); pipes(5, -14, 22, -14, -1.9); pipes(5, -24.2, 22, -24.2, -1.9);
  // the old corridors: pipework, hazard frames, trolleys, notice boards, fallen ceiling
  pipes(-18, -17.7, 18, -17.7, 2.95); pipes(-18, 17.2, 18, 17.2, 2.95); pipes(-17.7, -15, -17.7, 15, 2.95); pipes(17.2, -15, 17.2, 15, 2.95); pipes(-46, -46.2, -9, -46.2, 2.75); pipes(9, -46.2, 47, -46.2, 2.75); pipes(-44, 47.4, -12, 47.4, 2.75); pipes(14, 47.4, 46, 47.4, 2.75);
  for (const [x, z, a] of [[-6.5, -21.3, 'x'], [6.5, -21.3, 'x'], [7.5, 20.7, 'x'], [-5.5, 20.7, 'x']]) frame(x, 0, z, 3, a); for (const [x, z] of [[21.3, -16.25], [-20.7, -5.75], [-20.7, 7.25], [21.3, 5.25]]) frame(x, 0, z, 2.5, 'z'); for (const [x, z, a] of [[-39.6, -2.25, 'z'], [-39.6, 26.25, 'z'], [39.6, -28.75, 'z'], [39.6, 3.75, 'z'], [6.75, -39.7, 'x'], [-6.75, -39.7, 'x'], [-4.75, 39.7, 'x'], [8.75, 39.7, 'x']]) frame(x, 0, z, 2.5, a);
  for (const [x, z, a] of [[-12.5, -17.4, 0.2], [11, 17.3, 1.4], [-17.3, 3, 1.5], [-26, -45.6, 0.1], [27, -45.6, -0.2], [-30, 46.1, 0.1], [30, 46.1, 0]]) { b.box(x, 0.35, z, 1.5, 0.07, 0.6, 'metal', { ry: a }); b.box(x, 0, z, 1.2, 0.35, 0.45, 'metal', { ry: a }); b.box(x + 0.2, 0.42, z, 0.5, 0.28, 0.4, 'tile', { ry: a + 0.3 }); }
  for (const [x, z, a] of [[10, -15.05, 'x'], [-9, 15.05, 'x'], [15.05, 8, 'z'], [-15.05, -9, 'z'], [-14, -35.9, 'x']].slice(0, 4)) { b.box(x, 1.1, z, a === 'x' ? 2 : 0.06, 1.2, a === 'x' ? 0.06 : 2, 'planks', { collide: false, noShadow: true }); for (let k = 0; k < 4; k++) b.box(x + (a === 'x' ? -0.7 + k * 0.45 : 0), 1.3 + (k % 2) * 0.4, z + (a === 'x' ? 0 : -0.7 + k * 0.45), a === 'x' ? 0.3 : 0.09, 0.38, a === 'x' ? 0.09 : 0.3, 'plaster', { collide: false, noShadow: true }); }
  for (const [x, z] of [[-37, -45.2], [20, -45.2], [-22, 46.8], [38, 46.8], [16.4, -4]]) b.box(x, 0.05, z, 1.7, 0.07, 1.1, 'plaster', { rx: 0.16, ry: r() * 3, rz: 0.34 });
  // desks with working screens in the rooms that were bare; extra equipment
  desk(-3.4, 0, -22.2, 'x', BLUE); desk(23, 0, -8.8, 'x', SICK, 1); desk(23.4, 0, 7.8, 'x', GREEN, 2); desk(-18.5, 0, -35, 'x', GREEN); desk(-24, 5, -8.6, 'x', WARM, 1); desk(18, 5, -8.6, 'x', BLUE); desk(-9, 5, -15, 'x', BLUE, 2); desk(10, 5, 15, 'x', WARM); for (const [x, z, c] of [[-31, 11.9, WARM], [30, -13.9, BLUE], [30, 8.9, SICK]]) screen(x - 4, 1.6, z, 1.6, 0.9, 'x', c, 1);
  const gurney = (x, z, a, body) => { b.box(x, 0.68, z, 2, 0.1, 0.75, 'metal', { ry: a }); b.box(x, 0, z, 1.5, 0.68, 0.5, 'metal', { ry: a }); if (body) b.box(x, 0.78, z, 1.7, 0.24, 0.5, 'plaster', { ry: a }); };
  for (const [x, z, a, y] of [[-51, -33.6, 0.2, 1], [-42, -20, 1.4, 0], [-50.6, 26, 1.2, 1], [-48.6, 33.4, 0.1, 1], [-43.4, 27.8, 0.4, 0], [-43, 23.6, 1.7, 1], [-49.3, 20.4, 0.5, 0]]) gurney(x, z, a, y);
  for (const z of [-34.6, -31.5]) b.box(-46 + (z + 34) * 0.4, 0.1, z, 2.6, 2.1, 0.06, 'carpet', { ry: z }); for (const [x, z] of [[-41, -24.6], [-41, -26.2], [-50, -18.6], [-44.6, 17.6], [-46.4, 17.6]].slice(0, 4)) { b.box(x, 0, z, 0.9, 2, 0.6, 'metal'); b.box(x, 2, z, 0.7, 0.35, 0.5, 'planks'); }
  for (const [x, z] of [[-3, -41.4], [-1.8, -41.3], [2.4, -41.5], [-8.2, -45], [8.2, -44.6]]) { b.box(x, 0.42, z, 0.55, 0.06, 0.55, 'plaster'); b.box(x, 0, z, 0.1, 0.42, 0.1, 'metal'); b.box(x, 0.48, z + 0.26, 0.55, 0.55, 0.05, 'plaster'); } pipes(-9, -49.4, 9, -49.4, 3.5); pipes(-53.6, -36, -53.6, -18, 3.5); pipes(-40.6, 17, -40.6, 35, 3.5);
  // lights
  b.lamp(-5, 3.95, -43, COLD, 1.1, 11); b.lamp(5, 3.95, -47, RED, 1, 10, 1); b.light(-47, 2.7, -27, COLD, 1.7, 10, 1); b.lamp(-43, 3.95, -21, WARM, 0.7, 8); b.light(-47, 2.8, -5, GREEN, 1.2, 11); b.light(-46, 2.8, 5, GREEN, 1.1, 10, 2); b.lamp(-47, 3.95, 21, COLD, 1, 10, 3); b.lamp(-46, 3.95, 30.5, BLUE, 1.1, 10);
  b.light(44, 3, -29, BLUE, 1, 10); b.light(50, 3, -21, BLUE, 1, 10, 1); b.light(50, 3, -30, RED, 0.8, 8, 2); b.lamp(46, 3.95, -5, SICK, 1.1, 10); b.lamp(48, 3.95, 4, COLD, 1, 10, 2); b.lamp(47, 8.95, 19, WARM, 1.5, 15); b.lamp(52, 8.95, 30, RED, 1.4, 14, 1); b.light(49.5, 1.2, 20, WARM, 0.9, 9);
  b.lamp(-6, 6.45, 47, WARM, 1.4, 13); b.lamp(8, 6.45, 45, WARM, 1.2, 12, 2); b.lamp(-43, 8.45, 0, WARM, 1, 11, 1); b.lamp(-39.8, 8.45, 7, WARM, 0.8, 8); b.light(44, 7.4, 3.5, BLUE, 1.2, 10); b.lamp(45, 8.45, -5, RED, 0.8, 9, 3);
  b.lamp(-45, -1.77, 2, WARM, 0.8, 10, 1); b.lamp(-45, -1.77, 14, RED, 0.9, 10, 2); b.lamp(13.7, -1.52, -19, WARM, 1.1, 11); b.lamp(8, -1.52, -23, RED, 0.8, 8, 1);
  for (const [x, z, g] of [[-20, -45.2, 0], [-36, -45.2, 1], [-47.7, -40, 0], [20, -45.2, 0], [36, -45.2, 2], [48.7, -39, 0], [-45.7, 40, 0], [-34, 46.7, 1], [-20, 46.7, 0], [24, 46.7, 0], [38, 46.7, 3], [47.7, 41, 0], [-44.7, -13.5, 2], [-47.7, 14, 0], [47.2, -13, 0], [46.2, 11.5, 1]]) b.lamp(x, 2.95, z, WARM, 0.8, 9, g);
  // --- gameplay
  for (const [x, z] of [[-3, -34], [0, -34], [3, -34], [-5, -32], [5, -32], [-2, -31.5], [2, -31.5], [-6, -29], [6, -29]]) b.spawn(x, 0, z, Math.PI);
  b.mspawn(28, -5, 32.5).mspawn(-24, -5, 24.5);
  b.relay(33, 0, -17).relay(35, 0, 7).relay(-20, 0, 33).relay(-35, 0, 3).relay(-20, 0, -34).relay(3, -5, 8).relay(35, -5, 34).relay(9, 5, 26).relay(-29, 5, 10).relay(8.7, 0, 29).relay(-43, 0, -34).relay(-52.8, 0, 9.6).relay(-42, 0, 28).relay(52.6, 0, -17.2).relay(42, 0, 7.6).relay(54, 0, 15.5).relay(0, 0, 51.5).relay(-37.4, 5, 8).relay(48.8, 5, 4).relay(20.6, -5, -14.2);
  b.cell(23, 0, -33).cell(-36, 0, 22).cell(-6, 5, -28).cell(29, 5, -8).cell(-32, -5, 20).cell(26.7, -5, 4).cell(35, 5, 15).cell(-36, 0, -18).cell(0, 0, -48.8).cell(-50, 0, -20).cell(-43, 0, 18.6).cell(53, 0, -33).cell(41.6, 5, 34.6).cell(12.4, 0, 47.4).cell(-46, 5, -7).cell(-43, -5, 20.6).cell(13.7, -5, -15);
  b.exit(-23, 0, -15.2).exit(8, 0, 22.5).exit(35.8, 0, -2, 'z').exit(-8, 0, 47.2, 'z');
  dress(b); more?.(b); return b.build();
};
