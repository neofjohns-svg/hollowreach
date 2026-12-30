// The weights room, through the opening in the west wall of the lobby. Everything is at gorilla height, and all of it works: see shared/fitness.js.
import { kit } from '../kit.js'; import { KINDS } from '../../fitness.js';
const X0 = -26, X1 = -17, Z0 = -8.5, Z1 = 0.5, H = 4.25, TOP = 0.16;
export const carve = (b) => { b.air(X0, 0, Z0, X1, H, Z1, { floor: 'concrete', wall: 'brick', ceil: 'planks' }).air(X1, 0, -7.75, -16, 3.5, -1.25, { floor: 'planks', wall: 'planks', ceil: 'planks' }); };

export default (b) => {
  const K = kit(b, 'fit'), { N } = K, W = K.at(0, 0, 0), WARM = [1, 0.74, 0.42], F = (b.fit = { room: [X0, 0, Z0, X1, H, Z1], belts: [], items: [], bar: null, board: null }), Q = (yaw) => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });
  // the way in
  for (const z of [-7.88, -1.12]) W.box(-15.96, 0, z, 0.2, 3.62, 0.26, 'planks', { c: 'shade' }); W.box(-15.96, 3.5, -4.5, 0.2, 0.26, 7.02, 'planks', { c: 'shade' });
  K.text(-15.88, 4.1, -4.5, 'GYM', 0.95, 'e', { glow: WARM }); b.light(-14.8, 3.6, -4.5, WARM, 0.8, 6);
  // a rubber floor, and the light over it
  W.box((X0 + X1) / 2, 0.002, (Z0 + Z1) / 2, X1 - X0 - 0.3, 0.006, Z1 - Z0 - 0.3, 'paint', { c: 'dark', ...N }); for (let x = X0 + 1.5; x < X1 - 0.5; x += 1.5) W.box(x, 0.004, (Z0 + Z1) / 2, 0.02, 0.006, Z1 - Z0 - 0.3, 'paint', { c: 'black', ...N });
  for (const [x, z, k] of [[-23.4, -6.2, 1.25], [-23.6, -1.7, 1.15], [-19.6, -2.2, 1.2], [-19.2, -6.4, 1]]) b.lamp(x, H, z, [1, 0.9, 0.74], k, 7.5, 0, 1.5, 0.26);

  // ---- treadmills. They face the lobby, so whoever is running can see who is coming
  for (const [i, z] of [-7.35, -5.25].entries()) {
    const l = 3, w = 1.36, x = -23.1, front = x + l / 2, C = ['red', 'sky'][i]; W.box(x, 0, z, l, TOP, w, 'paint', { c: 'black', belt: i });
    for (const s of [-1, 1]) W.box(x + 0.05, 0, z + s * (w / 2 + 0.07), l + 0.3, TOP + 0.02, 0.14, 'metal', { c: 'grey' }).box(x + 0.05, TOP + 0.02, z + s * (w / 2 + 0.07), l + 0.26, 0.008, 0.05, 'paint', { c: C, ...N });
    W.beam([x - l / 2 - 0.02, TOP / 2, z - w / 2], [x - l / 2 - 0.02, TOP / 2, z + w / 2], TOP / 2 - 0.004, 'metal', { c: 'dark', seg: 12, ...N }).box(front + 0.2, 0, z, 0.4, TOP + 0.1, w + 0.28, 'metal', { c: 'grey' }).box(front + 0.2, TOP + 0.1, z, 0.3, 0.03, w, 'paint', { c: C, ...N });
    // the console leans back a little, and is low enough for a gorilla
    for (const s of [-1, 1]) W.beam([front + 0.36, TOP, z + s * 0.44], [front + 0.59, 1, z + s * 0.44], 0.035, 'metal', { c: 'dark', seg: 8 }); const lean = 0.3, cx = front + 0.4, cy = 0.8, pw = 1.06, ph = 0.6; W.box(cx + 0.05, cy - ph / 2, z, 0.07, ph + 0.06, pw + 0.08, 'metal', { c: 'dark', rz: -lean });
    const n = { x: -Math.cos(lean), y: Math.sin(lean), z: 0 }, P = { x: cx + 0.05 + n.x * 0.042, y: cy + 0.03 + n.y * 0.042, z }; F.belts.push({ x, y: TOP, z, l, w, dir: { x: -1, z: 0 }, panel: { ...P, w: pw, h: ph, n, right: { x: 0, y: 0, z: 1 }, up: { x: Math.sin(lean), y: Math.cos(lean), z: 0 } } });
  }
  W.box(X0 + 0.14, 0, -6.3, 0.28, 1.5, 4, 'paint', { c: 'navy' }).box(X0 + 0.29, 0.72, -6.3, 0.02, 0.06, 4, 'paint', { c: 'cream', ...N }).box(-25.15, 0.004, -6.3, 1.5, 0.02, 4, 'paint', { c: 'navy', ...N }); // something soft to land on

  // ---- the pull-up bar, with the scores on the wall over it
  { const y = 1.3, z = -0.75, a = -25.1, c = -22.3; F.bar = { a: { x: a + 0.12, y, z }, b: { x: c - 0.12, y, z } }; W.beam([a, y, z], [c, y, z], 0.03, 'metal', { c: 'pale', seg: 10, bar: true }); for (const x of [a, c]) W.box(x, 0, z, 0.09, y + 0.07, 0.09, 'metal', { c: 'red' }).beam([x, y, z], [x, y + 0.35, Z1], 0.028, 'metal', { c: 'red', seg: 6, ...N }).box(x, 0, z, 0.2, 0.03, 0.7, 'metal', { c: 'red', ...N });
    W.box((a + c) / 2, 0.004, z, 2.5, 0.01, 1.7, 'paint', { c: 'crimson', ...N }).box(c + 0.42, 0, z, 0.6, 0.24, 0.6, 'planks', { c: 'tan' }); F.board = { x: (a + c) / 2, y: 2.35, z: Z1 - 0.06, w: 2.9, h: 1.16, yaw: Math.PI }; W.box((a + c) / 2, 2.35 - 0.64, Z1 - 0.02, 3.04, 1.28, 0.06, 'planks', { c: 'dark', ...N }); }

  // ---- the rack: two steps, light ones low, heavy ones high
  { const x = -19.6, w = 2.7; W.box(x, 0, 0.04, w, 0.27, 0.36, 'metal', { c: 'dark' }).box(x, 0, 0.35, w, 0.6, 0.28, 'metal', { c: 'dark' }).box(x, 0.27, -0.13, w, 0.025, 0.02, 'metal', { c: 'red', ...N }).box(x, 0.6, 0.22, w, 0.025, 0.02, 'metal', { c: 'red', ...N });
    const D = KINDS.dumbbell.r, put = (kind, p, load, kg, c, yaw = Math.PI / 2) => F.items.push({ kind, ...p, load, kg, c, q: Q(yaw) }); [[4, 0.12, [0.42, 0.7, 0.92]], [8, 0.3, [0.95, 0.76, 0.2]], [14, 0.55, [0.75, 0.13, 0.1]]].forEach(([kg, load, c], i) => { for (const s of [0, 1]) put('dumbbell', i < 2 ? { x: x - 1.02 + i * 1.36 + s * 0.68, y: 0.27 + D, z: 0.02 } : { x: x - 0.55 + s * 1.1, y: 0.6 + D, z: 0.34 }, load, kg, c); });
    for (const [i, c] of [[0.3, 0.55, 0.22], [0.38, 0.18, 0.55]].entries()) put('kettlebell', { x: -21.55 + i * 0.36, y: KINDS.kettlebell.r + 0.004, z: 0.2 - i * 0.32 }, 0.42, 12, c, 0.4);
    // and the barbell, on its own bit of floor
    const bx = -19.7, bz = -3.7; W.box(bx, 0.004, bz, 2.5, 0.01, 1.5, 'planks', { c: 'tan', ...N }).box(bx - 0.66, 0.008, bz, 0.5, 0.012, 1.4, 'paint', { c: 'black', ...N }).box(bx + 0.66, 0.008, bz, 0.5, 0.012, 1.4, 'paint', { c: 'black', ...N }); put('barbell', { x: bx, y: 0.01 + KINDS.barbell.r, z: bz }, 0.72, 60, [0.75, 0.13, 0.1], 0); }

  // ---- odds and ends
  K.shelf(-25.75, 0, -2.7, -Math.PI / 2, 1.5, 1.5, 'jars').barrel(-17.6, 0, 0, 'cream').poster(-20.6, 1.3, Z0 + 0.05, 's', 1, 1.4).poster(-19.1, 1.3, Z0 + 0.05, 's', 1, 1.4).poster(X0 + 0.05, 1.9, -0.6, 'e', 0.8, 1.1); K.cobweb(X1 - 0.05, H - 0.05, Z0 + 0.05, -1, 1, 0.9);
};
