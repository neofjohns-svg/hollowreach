// The showroom, through the door in the east wall of the lobby. To the left a gallery with every body and skin the monster can wear, to the right a hall with everything the runners can. What is on show comes from the shop's own lists, so nothing can be left out.
import { kit } from '../kit.js'; import { SHOP, ABOUT } from '../../rules.js';
/** Where the doorways are. Whatever is on show is only drawn if it can be seen through them. */
const GATES = [{ k: 'x', at: 17, lo: 2.25, hi: 5.75 }, { k: 'z', at: 0.75, lo: 20.5, hi: 25.5 }, { k: 'z', at: 7.25, lo: 20.5, hi: 25.5 }];
const X0 = 18, X1 = 28, MID = 23, STEP = 3.5, WEST = -Math.PI / 2, EAST = Math.PI / 2; // whoever stands on the west side looks east

/** The rooms, cut out before anything is put into them. */
export const carve = (b) => {
  b.air(16, 0, 2.25, 18, 3.25, 5.75, { floor: 'planks', wall: 'planks', ceil: 'planks' }).air(X0, 0, 1, X1, 4.5, 7, { floor: 'planks', wall: 'planks', ceil: 'planks' });
  b.air(X0, 0, -19.5, X1, 5, 0.5, { floor: 'concrete', wall: 'concrete', ceil: 'rock' }).air(20.5, 0, 0.5, 25.5, 3.5, 1, { floor: 'concrete', wall: 'concrete', ceil: 'concrete' });
  b.air(X0, 0, 7.5, X1, 4.5, 21.5, { floor: 'planks', wall: 'plaster', ceil: 'planks' }).air(20.5, 0, 7, 25.5, 3.5, 7.5, { floor: 'planks', wall: 'planks', ceil: 'planks' });
};

export default (b) => {
  const K = kit(b, 'show'), { R, at, N } = K, WARM = [1, 0.74, 0.42], BLOOD = [0.75, 0.035, 0.02], deep = (c, k) => c.map((v) => (v / Math.max(...c)) ** k), EX = b.exhibits, W = at(0, 0, 0);
  b.hall = { x: 17, gates: GATES, lamps: [...[-2, -7, -12, -17].map((z) => ({ x: MID, y: 3.1, z, c: [1, 0.66, 0.55], k: 0.95, r: 9 })), ...[10, 14.5, 19].map((z) => ({ x: MID, y: 3.1, z, c: [1, 0.88, 0.7], k: 2, r: 9 }))] };
  /** Something on show at (x, y, z), looking along yaw, with a plate `out` metres in front of it, `up` above the floor. More plates: [out, up, yaw]. */
  const put = (kind, id, x, y, z, yaw, r, w, out, up, more = []) => EX.push({ kind, id, x, y, z, yaw, r, plates: [[out, up, yaw], ...more].map(([o, u, a]) => ({ x: x - Math.sin(a) * o, y: u, z: z - Math.cos(a) * o, yaw: a, w })) });

  // ---- the way in
  for (const z of [2.12, 5.88]) W.box(15.96, 0, z, 0.2, 3.4, 0.26, 'planks', { c: 'shade' }); W.box(15.96, 3.25, 4, 0.2, 0.26, 4.02, 'planks', { c: 'shade' });
  K.text(15.9, 3.68, 4, 'SHOWROOM', 0.5, 'w', { glow: WARM }); b.light(15, 3.3, 4, WARM, 0.8, 6); for (const z of [1.7, 6.3]) K.lantern(15.7, 3.2, z, WARM, 0.45);
  W.box(18.6, 0.004, 4, 5.4, 0.012, 2.2, 'carpet', { c: 'crimson', ...N }).box(18.6, 0.008, 4, 5.4, 0.012, 1.9, 'carpet', { c: 'brown', ...N });
  K.text(MID, 3.72, 1.04, 'MONSTERS', 0.5, 's', { glow: BLOOD }).text(MID, 3.72, 6.96, 'COSMETICS', 0.5, 'n', { glow: WARM });
  b.lamp(MID, 4.5, 4, WARM, 1.3, 9, 0, 1.6, 0.3); K.bench(27.4, 0, 4, EAST, 2.2).plant(27.4, 0, 6.3, 1.3).plant(18.6, 0, 6.4, 1.2).bones(27.2, 0, 1.7).bones(18.7, 0, 1.6, false); b.light(MID, 3, 1.6, [1, 0.12, 0.06], 0.8, 4);
  for (const s of [-1, 1]) { W.box(MID + s * 2.62, 0, 0.75, 0.24, 3.6, 0.72, 'concrete', { c: 'dark' }).box(MID + s * 2.62, 0, 7.25, 0.24, 3.6, 0.72, 'planks', { c: 'shade' }); K.lantern(MID + s * 3.6, 4.5, 1.5, BLOOD, 0.9).lantern(MID + s * 3.6, 4.5, 6.5, WARM, 0.9); }

  // ---- the gallery. Easiest to earn by the door, the worst at the far end
  const beasts = Object.entries(SHOP.hush).sort(([, a], [, c]) => a.level - c.level || !!a.body - !!c.body), last = beasts.pop();
  const stand = (id, it, x, z, yaw) => {
    const G = at(x, 0, z, yaw), hue = deep(it.eye, 1.4).map((v) => 0.06 + 0.94 * v); G.box(0, 0, 0.1, 2.9, 0.25, 3, 'concrete', { c: 'dark' }).box(0, 0.2, -1.4, 2.96, 0.07, 0.07, 'metal', { c: 'rust', ...N }).box(0, 0.16, -1.425, 1.24, 0.52, 0.04, 'metal', { c: 'black', ...N });
    G.box(0, 0.25, 0.4, 0.95, 1.15, 1.5, 'none', { noShadow: true }).glow(0, 3.1, 1.54, 1.7, 0.05, 0.05, hue.map((v) => v * 0.8)).light(0, 2.7, 0.7, hue, 1.05, 4).light(0, 1.5, -1.8, [1, 0.7, 0.55], 0.22, 2.6); put('hush', id, x, 0.25, z, yaw, 1.7, 1.15, 1.46, 0.42);
    if (!ABOUT[id]) return; // one of the four: beside it, clear of its hands, a board on two legs says what it is and what it can do, turned a little towards whoever stands in front
    const k = yaw === WEST ? -1 : 1, a = k * (id === last[0] ? 1.25 : 1.5), px = x + a * Math.cos(yaw) - 1.52 * Math.sin(yaw), pz = z - a * Math.sin(yaw) - 1.52 * Math.cos(yaw), turn = yaw + 0.3 * k; at(px, 0, pz, turn).box(0, 0.45, 0.034, 1.22, 1.22, 0.05, 'metal', { c: 'black', ...N }).box(0, 1.67, 0.034, 1.3, 0.05, 0.08, 'metal', { c: 'rust', ...N }).box(-0.5, 0, 0.04, 0.05, 0.46, 0.05, 'metal', { c: 'rust', ...N }).box(0.5, 0, 0.04, 0.05, 0.46, 0.05, 'metal', { c: 'rust', ...N }); EX.at(-1).board = { x: px, y: 1.06, z: pz, yaw: turn, w: 1.15 };
  };
  beasts.forEach(([id, it], i) => stand(id, it, i % 2 ? X1 - 1.6 : X0 + 1.6, -1.65 - Math.floor(i / 2) * STEP, i % 2 ? EAST : WEST)); stand(last[0], last[1], MID, -17.9, Math.PI);
  for (let i = 1; i < 5; i++) for (const [x, s] of [[X0, 1], [X1, -1]]) { const z = 0.1 - i * STEP; W.box(x + s * 0.45, 0, z, 0.9, 5, 0.34, 'concrete', { c: 'dark' }).box(x + s * 0.47, 2.2, z, 1, 0.12, 0.42, 'metal', { c: 'rust', ...N }); let y = 2.2; for (let k = 0; k < 5; k++) { W.box(x + s * 0.99, y - 0.1, z, k % 2 ? 0.02 : 0.055, 0.11, k % 2 ? 0.055 : 0.02, 'metal', { c: 'dark', ...N }); y -= 0.09; } }
  W.box(MID, 0.004, -7.6, 2.3, 0.012, 16, 'carpet', { c: 'crimson', ...N }); for (const [x, z, a, c] of [[X0 + 0.05, -19.45, 1, 1], [X1 - 0.05, -19.45, -1, 1], [X1 - 0.05, 0.45, -1, -1]]) K.cobweb(x, 4.95, z, a, c, 1.3); K.bones(19, 0, -18.6).bones(27.1, 0, -18.4); for (const [x, z] of [[21.6, -4.6], [24.6, -9.4], [21.8, -13.2]]) K.stain(x, 0.01, z, R(0.5, 0.9), 'crimson', 'dirt');
  for (const z of [-3.4, -10.4, -15.6]) b.lamp(MID, 5, z, [1, 0.42, 0.3], 0.26, 7, 0, 0.5, 0.12);

  // ---- the hall: fur down both sides, hats on the table, lantern lights on the end wall
  const furs = Object.keys(SHOP.body), side = Math.ceil(furs.length / 2), gap = 12.8 / side; furs.forEach((id, i) => {
    const west = i < side, z = 8.2 + ((west ? i : i - side) + 0.5) * gap, x = west ? X0 + 0.68 : X1 - 0.68, yaw = west ? WEST : EAST, G = at(x, 0, z, yaw); G.box(0, 0, 0.04, 1.2, 0.5, 1.26, 'planks', { c: 'tan' }).box(0, 0.46, -0.59, 1.24, 0.06, 0.05, 'metal', { c: 'gold', ...N }).box(0, 0.05, -0.6, 0.94, 0.38, 0.02, 'metal', { c: 'black', ...N }).box(0, 0.9, 0.655, 1.24, 1.5, 0.03, 'paint', { c: ['teal', 'crimson', 'navy', 'purple'][i % 4], ...N }).box(0, 2.4, 0.64, 1.34, 0.07, 0.07, 'metal', { c: 'gold', ...N });
    G.box(0, 0.5, 0.05, 0.5, 0.8, 0.5, 'none', { noShadow: true }); put('body', id, x, 0.5, z, yaw, 0.7, 0.85, 0.625, 0.24);
  });
  const hats = Object.keys(SHOP.hat).filter((id) => id !== 'none'), L = 7.6, dz = L / hats.length; W.box(MID, 0, 14.4, 0.84, 0.56, L, 'planks', { c: 'brown' }).box(MID, 0.56, 14.4, 0.94, 0.05, L + 0.1, 'planks', { c: 'tan' }).box(MID, 0.612, 14.4, 0.5, 0.012, L - 0.2, 'carpet', { c: 'crimson', ...N });
  hats.forEach((id, i) => { const z = 14.4 - L / 2 + (i + 0.5) * dz; W.cyl(MID, 0.61, z, 0.11, 0.03, 'metal', { c: 'gold', seg: 12, ...N }).cyl(MID, 0.64, z, 0.03, 0.12, 'metal', { c: 'gold', seg: 8, ...N }).ball(MID, 0.865, z, 0.124, 'planks', { c: 'tan', seg: 14 }); for (const s of [-1, 1]) W.box(MID + s * 0.43, 0.14, z, 0.02, 0.36, 0.9, 'metal', { c: 'black', ...N }); put('hat', id, MID, 0.865, z, EAST, 0.4, 0.82, 0.445, 0.32, [[0.445, 0.32, WEST]]); });
  const lights = Object.entries(SHOP.flame), dx = 9 / lights.length; W.beam([X0 + 0.3, 2.2, 21.05], [X1 - 0.3, 2.2, 21.05], 0.035, 'metal', { c: 'gold', ...N });
  lights.forEach(([id, it], i) => { const x = X1 - 0.5 - (i + 0.5) * dx, z = 21.05, y = 1.32, hue = deep(it.c, 2.2); W.cyl(x, y + 0.36, z, 0.012, 0.52, 'metal', { c: 'dark', seg: 5, ...N }).cyl(x, y + 0.3, z, 0.13, 0.06, 'metal', { c: 'dark', seg: 12, ...N }).cyl(x, y, z, 0.1, 0.3, 'lamp', { em: 1, tint: hue.map((v) => v * 0.85), seg: 12, ...N }).cyl(x, y - 0.05, z, 0.13, 0.05, 'metal', { c: 'dark', seg: 12, ...N }); for (let k = 0; k < 4; k++) W.cyl(x + Math.cos(k * 1.571 + 0.785) * 0.112, y, z + Math.sin(k * 1.571 + 0.785) * 0.112, 0.008, 0.3, 'metal', { c: 'dark', seg: 4, ...N }); b.light(x, y + 0.1, 20.75, hue, 2.1, 2.6); W.box(x, 0.54, 21.47, 1.16, 0.48, 0.03, 'metal', { c: 'black', ...N }); put('flame', id, x, y + 0.15, z, 0, 0.6, 1.06, 0.4, 0.78); EX.at(-1).plates[0].z = 21.44; });
  for (const [z, k] of [[9.4, 1.1], [13, 1.05], [16.6, 0.75]]) for (const x of [20.6, 25.4]) b.lamp(x, 4.5, z, [1, 0.86, 0.66], k, 6.8, 0, 1, 0.25); for (const z of [9.2, 19.6]) W.cyl(MID, 0.004, z, 1.1, 0.012, 'carpet', { c: 'gold', seg: 20, ...N }).cyl(MID, 0.009, z, 0.95, 0.012, 'carpet', { c: 'crimson', seg: 20, ...N }); K.plant(19.6, 0, 8, 1.2).plant(26.4, 0, 8, 1.2);
};
