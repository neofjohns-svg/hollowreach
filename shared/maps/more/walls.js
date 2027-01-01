// What all the wings share. The bigger maps are the ordinary ones with new parts built on, and only Flee the Monkey is played on them: see shared/maps/index.js.
/** Walls inside a room already carved: along x (axis 'x', at z = c) or along z, from a to e, with doorways: a centre, or { c, w, h }. `doors`, if given, remembers each doorway. */
export const walls = (b, { y = 0, top = 4, mat = 'plaster', w = 2.25, h = 2.75, doors } = {}) => (axis, c, a, e, gaps = []) => {
  const S = (u0, y0, u1, y1) => u1 - u0 > 0.1 && (axis === 'x' ? b.solid(u0, y0, c - 0.25, u1, y1, c + 0.25, mat) : b.solid(c - 0.25, y0, u0, c + 0.25, y1, u1, mat)); let u = a;
  for (const g of gaps.map((q) => (typeof q === 'number' ? { c: q } : q)).sort((p, q) => p.c - q.c)) { const W = g.w || w, H = g.h || h; S(u, y, g.c - W / 2, y + top); S(g.c - W / 2, y + H, g.c + W / 2, y + top); doors?.push({ axis, x: axis === 'x' ? g.c : c, z: axis === 'x' ? c : g.c, y, w: W, h: H }); u = g.c + W / 2; } S(u, y, e, y + top);
};
/** A car somebody left. ry: which way it points. */
export const car = (K, x, y, z, ry, c, flat = false) => {
  const G = K.at(x, y, z, ry), dk = { c: 'black' }; G.box(0, 0.32, 0, 1.75, 0.62, 4.1, 'paint', { c }).box(0, 0.94, 0.2, 1.5, 0.52, 2.1, 'glass', { noShadow: true }).box(0, 1.44, 0.2, 1.52, 0.07, 2, 'paint', { c }); for (const s of [-1, 1]) { for (const e of [-1.3, 1.3]) { const r = flat && s > 0 && e > 0 ? 0.24 : 0.34; G.beam([s * 0.72, r, e], [s * 0.94, r, e], r, 'paint', { ...dk, seg: 10, ...K.N }); } for (const e of [-0.8, 0.2, 1.2]) G.box(s * 0.74, 0.94, e, 0.06, 0.52, 0.08, 'paint', { c, ...K.N }); G.glow(s * 0.62, 0.62, -2.06, 0.3, 0.16, 0.03, [0.5, 0.48, 0.4]).glow(s * 0.62, 0.66, 2.06, 0.3, 0.14, 0.03, [0.45, 0.04, 0.03]); } G.box(0, 0.3, -2.08, 1.8, 0.16, 0.1, 'metal', { c: 'dark', ...K.N }).box(0, 0.3, 2.08, 1.8, 0.16, 0.1, 'metal', { c: 'dark', ...K.N });
};
