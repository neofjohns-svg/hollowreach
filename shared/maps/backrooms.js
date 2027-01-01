// The Backrooms: one compact maze of yellow rooms and corridors with a doorframe at every turn, and something wetter underneath.
// Built for juking: nearly every wall has two or three doorways, no route is a dead end, and pits drop out of a chase to the level below.
import { MapBuilder } from '../mapkit.js'; import dress from './detail/backrooms.js';
export default (more) => {
  const b = new MapBuilder('backrooms', { fog: [0.016, 0.014, 0.007], far: 33, ambient: [0.05, 0.045, 0.03], amb: 'buzz', haze: { far: 23, fog: [0.036, 0.033, 0.022] }, horror: { far: [13, 7.5], beast: 13.5, fog: [0.052, 0.048, 0.034] }, water: [0.008, 0.1, 0.125, 0.4] }), H = 3.5, L = -5, YEL = [1, 0.87, 0.5], SICK = [0.8, 1, 0.5], AMB = [1, 0.6, 0.28], RED = [1, 0.2, 0.12], POOL = [0.55, 0.95, 1], doors = [];
  // --- level 0: carve each area, then stand walls in it
  b.mats('damp', 'wallpaper', 'ceiling');
  b.air(-24, 0, -24, -8, 4, -8);                                    // pillar hall
  b.air(-8, 0, -24, 7, H, -10);                                     // cubicles
  b.air(7, 0, -24, 24, 3, -8);                                      // winding corridors
  b.air(-24, 0, -8, -12, H, 8);                                     // six joined rooms
  b.air(-12, 0, -8, 9, H, 8).air(-8, 0, -10, 7, H, -8);             // hall of pits
  b.air(9, 0, -8, 24, 3, 8);                                        // long corridors
  b.air(-24, 0, 8, -9, H, 24).air(-9, 0, 8, 7, H, 24).air(7, 0, 8, 24, 4, 24); // stair landing, party and store rooms / start / open hall
  /** Wall along x (axis 'x', at z = c) or along z, from a to e, with doorways: a centre, or { c, w, h }. Remembers each doorway so it can be framed. */
  const wall = (axis, c, a, e, gaps = [], mat = 'wallpaper') => {
    const S = (u0, y0, u1, y1) => u1 > u0 && (axis === 'x' ? b.solid(u0, y0, c - 0.25, u1, y1, c + 0.25, mat) : b.solid(c - 0.25, y0, u0, c + 0.25, y1, u1, mat)); let u = a;
    for (const g of gaps.map((q) => (typeof q === 'number' ? { c: q } : q)).sort((p, q) => p.c - q.c)) { const w = g.w || 2, h = g.h || 2.5; S(u, 0, g.c - w / 2, 4); S(g.c - w / 2, h, g.c + w / 2, 4); doors.push({ axis, x: axis === 'x' ? g.c : c, z: axis === 'x' ? c : g.c, y: 0, w, h }); u = g.c + w / 2; } S(u, 0, e, 4);
  }, N = (c, w = 1.75) => ({ c, w });
  wall('x', -8, -24, -8, [-21.5, -15, -10.25]); wall('z', -8, -24, -8, [-21, -12.25]); wall('x', -10, -8, 7, [-5, 4]); wall('z', 7, -24, -8, [N(-22.5), N(-13.25)]);
  // winding corridors: five lanes, each with doorways into the next and frames across it
  wall('x', -21, 7, 24, [10.5, 20]); wall('x', -18, 7, 24, [14.5, 22.5]); wall('x', -15, 7, 24, [9.5, 19.5]); wall('x', -11.5, 7, 24, [13, 22.25]); wall('x', -8, 7, 24, [N(8.25, 1.5), 10.75, 17.75, N(20.875)]);
  for (const [x, z] of [[15.25, -22.5], [17.5, -19.5], [12, -16.5], [16, -13.25], [15.5, -9.75]]) wall('z', x, z - 1.5, z + 1.5, [N(z)]);
  // six rooms, all open to each other
  wall('z', -18, -8, 8, [-6.25, 0, 5.5]); wall('x', -2.5, -24, -12, [-22, -14]); wall('x', 2.75, -24, -12, [-20, -15.75]); wall('z', -12, -8, 8, [-5, 0.25, 6]);
  // long corridors
  wall('z', 9, -8, 8, [-4, 1.75, 6.5]); wall('z', 12.5, -8, 8, [-1.5, 5.5]); wall('z', 16, -8, 8, [-5.5, 2.5]); wall('z', 19.75, -8, 8, [-1, N(6.5)]);
  for (const [z, x] of [[3.75, 10.75], [1, 14.25], [-2, 17.875]]) wall('x', z, x - 1.75, x + 1.75, [N(x)]);
  // south side
  wall('x', 8, -24, 24, [-21, -14.5, -10.5, -6, { c: 0.5, w: 3.5, h: 2.75 }, 10.75, 14.25, 17.75, N(20.875)]);
  wall('z', -9, 8, 24, [{ c: 10.5, w: 4.5, h: 2.75 }, 16, 21.5]); wall('x', 13, -24, -9, [-22.25, N(-10.25)]); wall('z', -16.5, 13, 24, [15.5, 22]); wall('z', 7, 8, 24, [10.5, 17, 22.5]);
  // stubs to swing round
  for (const [x0, z0, x1, z1] of [[-6, 11.75, -3, 12.25], [2, 11.75, 4.75, 12.25], [-20.25, 17.5, -19.75, 20], [10.5, 11.5, 11, 15], [14.5, 17.5, 18, 18], [18.5, 11, 21, 11.5], [10, 19.5, 12.5, 20]]) b.solid(x0, 0, z0, x1, 4, z1, 'wallpaper');
  for (const x of [-20, -16, -12]) for (const z of [-20, -16, -12]) b.solid(x - 0.5, 0, z - 0.5, x + 0.5, 4, z + 0.5, 'wallpaper');
  for (const [x, z] of [[-11, -3], [-5.5, 5], [-1.5, -7.5], [3, 0]]) b.solid(x - 0.25, 0, z - 0.25, x + 0.25, 4, z + 0.25, 'wallpaper');
  // --- downstairs
  b.mats('concrete', 'concrete', 'concrete');
  b.air(-10, L, -7, 2.5, -1.5, 7);                                                                                  // store under the pits
  b.air(-24, L, -4, -10, -2.25, -1.5).air(-24, L, -4, -20.5, -1.5, 12.75).air(-20.5, L, 7.5, 3.25, -2.25, 9.75);     // pipe tunnels
  b.air(-18.5, L, 0.5, -12, -1.5, 6).air(-16, L, -2, -14, -2.5, 1).air(-21, L, 3, -18, -2.5, 5).air(-15, L, 5.5, -13, -2.5, 8); // the lair and its three ways out
  b.air(-8, L, 6.5, -6, -2.5, 8).air(-1.5, L, 6.5, 0.5, -2.5, 8);
  b.air(-3, L, -23, 4, -1.5, -17).air(-1.25, L, -17.5, 1.25, -2.25, -6.5);                                          // under the cubicles
  b.mats('pool', 'pool', 'pool');
  b.air(3, L, -8, 20, -1.5, 3).air(20.5, L, -8, 24, -1.5, -2).air(3, L, 3.5, 10, -1.5, 12).air(21.5, L, -18, 24, -2.25, -7.5);
  b.air(19.5, L, -6.5, 21, -2, -3.5).air(4.5, L, 2.5, 8.5, -2, 4).air(2, L, -5.75, 3.5, -2.5, -3.25).air(2, L, 0, 3.5, -2.5, 2).air(2, L, 4.5, 3.5, -2.5, 6.5);
  b.air(5.5, L - 1, -5.5, 17.5, L, 0.5); b.water.push([5.5, -5.5, 17.5, 0.5, L - 0.3]);                              // the pool
  for (const x of [8.5, 14.5]) for (const z of [-3.75, -1.25]) b.solid(x - 0.5, L - 1, z - 0.5, x + 0.5, -1, z + 0.5, 'pool');
  // --- between the levels: pits, two ramps, a broken floor, a drop at the end of a lane
  const PITS = [[-8, -4.5], [-3.75, -1], [0.5, -4.5], [-8, 3], [0.5, 3], [5.5, -4.5], [5.75, 0], [6, 5.5]]; for (const [x, z] of PITS) b.air(x - 1.25, -2, z - 1.25, x + 1.25, 0.25, z + 1.25, { floor: 'damp', wall: 'wallpaper', ceil: 'concrete' });
  b.air(-1, -2, -21.5, 1.5, 0.25, -19, { wall: 'concrete' }).air(21.5, -2.5, -17.75, 24, 0.25, -15.25, { wall: 'pool' });
  b.air(21.75, L, -2.25, 24, 0.25, 7, { wall: 'wallpaper' }).ramp([22.875, 0, 7], [22.875, L, -2], 2.25, 'pool', 0.4);
  b.air(-20.75, L, 10.25, -11.5, 0.25, 12.75, { wall: 'wallpaper' }).ramp([-11.5, 0, 11.5], [-20.5, L, 11.5], 2.5, 'concrete', 0.4);
  // --- crawlspaces above the ceiling: up through a missing tile, down in another room
  const DUCT = { floor: 'metal', wall: 'metal', ceil: 'metal', plain: true }; b.vent(-10.75, 4.25, -10.25, 9.75, -8.5).vent(-15, 4.25, 4.75, -13, 17).vent(13.25, 4.25, 4.25, 15.25, 15);
  for (const [x0, z0, x1, z1] of [[-10.75, -10.25, -9, -8.5], [8, -10.25, 9.75, -8.5], [-14.75, 4.75, -13, 6.5], [-14.75, 15.25, -13, 17], [13.5, 4.25, 15.25, 6], [13.5, 13.25, 15.25, 15]]) b.air(x0, 2.75, z0, x1, 4.5, z1, DUCT);
  // --- light: tired fluorescent panels. Fewer than half still work, so the rooms are islands with dark between them. group -1 = dead
  const panel = (x, z, g = 0, p = 0.85, y = H, c = YEL, along) => { if (g < 0) return b.box(x, y - 0.05, z, along ? 0.6 : 1.3, 0.12, along ? 1.3 : 0.6, 'paint', { c: 'dark', collide: false, noShadow: true }); return b.lamp(x, y + 0.07, z, c, p, 8.2, g, along ? 0.6 : 1.3, along ? 1.3 : 0.6); };
  for (const [x, z, g] of [[-22, -22, -1], [-14, -22, 0], [-18, -18, -1], [-10, -18, 2], [-22, -14, 0], [-14, -14, -1], [-18, -10, 1], [-10, -14, -1]]) panel(x, z, g, 0.8, 4);
  for (const [x, z, g] of [[-5.5, -21.5, -1], [3.5, -22, 1], [-1.5, -16.5, 0], [4.5, -15, -1], [-5.5, -12.5, -1]]) panel(x, z, g);
  for (const [x, z, g, c] of [[9, -22.6, 0], [18, -22.6, 3], [22, -19.5, -1], [12.5, -19.5, 0], [9.5, -16.5, -1], [19.5, -16.5, 1, SICK], [12, -13.2, -1], [21, -13.2, 0], [11.5, -9.75, 2], [19.5, -9.75, -1]]) panel(x, z, g, 0.75, 3, c);
  for (const [x, z, g] of [[-21, -5.5, 0], [-15, -5.5, -1], [-21, 0, -1], [-15, 0, 3], [-21, 5.5, 2], [-16.5, 5, -1]]) panel(x, z, g, 0.8);
  for (const [x, z, g] of [[-10, -6.5, -1], [-4, -4.5, 0], [3, -7.5, -1], [-6, 1.5, 3], [0.5, -0.5, -1], [-2, 6, -1], [6, 2.7, 0], [-10.5, 5.5, -1]]) panel(x, z, g);
  for (const [x, z, g] of [[10.75, -5.5, 0], [10.75, 1, -1], [14.25, -3.5, 1], [14.25, 3, -1], [17.875, -6, -1], [17.875, 0.5, 0], [17.875, 5.5, -1], [20.9, -5, 3], [20.9, 3, -1]]) panel(x, z, g, 0.75, 3, YEL, true);
  for (const [x, z, g] of [[-22, 10, -1], [-14, 9.2, 1], [-20.5, 15.5, -1], [-20, 20.6, 2], [-12.5, 19, -1], [-12, 22.5, 0], [-6, 10, -1], [3, 10, 3], [-5, 17, -1], [2.5, 17, 0], [-1, 22, -1]]) panel(x, z, g);
  for (const [x, z, g] of [[9, 9.8, 0], [17, 9.8, -1], [13, 16.5, -1], [22, 14, 2], [9, 17, -1], [16, 21, 0], [22, 21, -1]]) panel(x, z, g, 0.85, 4);
  for (const [x, z, g] of [[-8, -1, 0], [0.5, -2, 1]]) b.lamp(x, -1.5, z, AMB, 0.7, 8, g); b.lamp(0.5, -1.5, -22, AMB, 0.7, 8, 1); b.lamp(0, -2.25, -12, RED, 0.65, 8);
  for (const [x, z, c, g] of [[-22.2, -1.5, RED, 2], [-22.2, 6, AMB, 0], [-17, 8.6, RED, 0], [-3.5, 8.6, AMB, 3]]) b.lamp(x, -2.23, z, c, 0.65, 8, g); b.lamp(-15.2, -1.5, 3.2, RED, 0.75, 8);
  for (const [x, z, g] of [[5, -6.7, 0], [18.5, -5, 0], [11.5, -2.5, 2], [15, 1.8, 0], [22.2, -5.5, 3], [6.5, 8, 0]]) b.lamp(x, -1.5, z, POOL, 0.72, 8.5, g, 1.6, 0.35); for (const [x, z] of [[11.5, -6.7], [6.8, 1.8]]) b.box(x, -1.62, z, 1.6, 0.12, 0.35, 'paint', { c: 'dark', collide: false, noShadow: true }); b.lamp(22.75, -2.25, -13, POOL, 0.65, 8, 1);
  // --- the round
  for (let i = 0; i < 9; i++) b.spawn(-3.4 + (i % 3) * 2.2, 0, 15 + Math.floor(i / 3) * 1.7, 0);
  b.mspawn(-16.6, L, 3.2).mspawn(-18, 0, -14);
  b.relay(-10, 0, -22.6).relay(0.5, 0, -23.2).relay(17.2, 0, -23.2).relay(23.2, 0, -9).relay(-23.1, 0, 6.9).relay(18.8, 0, -6.9).relay(14, 0, 23.1).relay(-19, 0, 23.1).relay(12, L, -7.3).relay(-12.8, L, 1.2).relay(3.2, L, -22.2);
  b.cell(-10.2, 0, 22.8).cell(-13, 0, -7).cell(23.1, 0, -19.5).cell(-9.2, L, 6.2).cell(23.2, L, -7.2).cell(-23.2, L, -3.2).cell(23, 0, 9.2).cell(-7, 0, -11);
  b.exit(-22.8, 0, -16, 'z').exit(22.8, 0, 16.5, 'z').exit(6.5, L, 11);
  more?.(b, { wall, panel, doors, L }); dress(b, { doors, L }); return { ...b.build(), doorways: doors };
};
