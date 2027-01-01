// Offline bake: map definition -> compact vertex buffers with baked lights, shadows and AO.
// Doing this at build time means the headset does no lighting work beyond a texture fetch.
import { baseOf, getMap, staticWorld } from '../shared/maps/index.js'; import { MATS, TINT_ID } from '../shared/mapkit.js'; import { BOX, CYL, SPHERE, CollisionWorld } from '../shared/collision.js'; import { moor } from './moor.js';
export function bakeMap(id, { cellGrid = baseOf(id) === 'mall' ? 1.35 : 1.1 } = {}) {
  const base = baseOf(id), tall = base === 'mines' || base === 'lab', CHUNK = tall ? 21 : 14; // fewer, larger chunks where floors stack up
  const map = getMap(id); map.decorate(); if (base === 'mines') moor(map); const world = staticWorld(id), quads = [], G = map.grid, wasteful = { dropped: 0 };
  const occl = new CollisionWorld(map.prims.filter((p) => !p.noShadow && p.mask === 3).map((p) => ({ ...p })), map.bounds);
  // --- faces of the carved grid, merged per plane & material, split to `cellGrid`-sized quads
  const { X, Y, Z, nx, ny, nz, cell, idx } = G, N = [nx, ny, nz], C = [X, Y, Z], at = (a) => (a[0] < 0 || a[1] < 0 || a[2] < 0 || a[0] >= nx || a[1] >= ny || a[2] >= nz ? 0 : cell[idx(a[0], a[1], a[2])]);
  for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
    const u = (ax + 1) % 3, v = (ax + 2) % 3;
    for (let k = 0; k < N[ax]; k++) {
      const key = new Array(N[u] * N[v]).fill(null), a = [0, 0, 0], b = [0, 0, 0];
      for (let i = 0; i < N[u]; i++) for (let j = 0; j < N[v]; j++) { // air cell whose neighbour towards -s is solid
        a[ax] = k; a[u] = i; a[v] = j; const c = at(a); if (c <= 0) continue; b[ax] = k - s; b[u] = i; b[v] = j; if (b[ax] < 0 || b[ax] >= N[ax]) continue; const q = at(b); if (q > 0) continue;
        const m = map.ops[c - 1].m; key[i * N[v] + j] = (q < 0 && map.ops[-q - 1].mat) || (ax === 1 ? (s > 0 ? m.floor : m.ceil) : m.wall);
      }
      const pos = s > 0 ? C[ax][k] : C[ax][k + 1];
      for (let i = 0; i < N[u]; i++) for (let j = 0; j < N[v]; j++) {
        const m = key[i * N[v] + j]; if (!m) continue; let j1 = j + 1; while (j1 < N[v] && key[i * N[v] + j1] === m) j1++; let i1 = i + 1; g: while (i1 < N[u]) { for (let q = j; q < j1; q++) if (key[i1 * N[v] + q] !== m) break g; i1++; }
        for (let p = i; p < i1; p++) for (let q = j; q < j1; q++) key[p * N[v] + q] = null; if (MATS[m].hidden) continue;
        const n = [0, 0, 0], O = [0, 0, 0], U = [0, 0, 0], V = [0, 0, 0]; n[ax] = s; O[ax] = pos; O[u] = C[u][i]; O[v] = C[v][j]; U[u] = C[u][i1] - O[u]; V[v] = C[v][j1] - O[v];
        const uv = (p) => (ax === 1 ? [p[0] / 2, p[2] / 2] : ax === 0 ? [p[2] / 2, p[1] / 2] : [p[0] / 2, p[1] / 2]); split(O, U, V, n, m, uv, null, cellGrid);
      }
    }
  }
  function split(O, U, V, n, mat, uv, p, size, nf) {
    const lu = Math.hypot(...U), lv = Math.hypot(...V), a = Math.max(1, Math.round(lu / size)), b = Math.max(1, Math.round(lv / size)), P = (i, j) => [0, 1, 2].map((k) => O[k] + (U[k] * i) / a + (V[k] * j) / b);
    for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) quads.push({ p: [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)], n: nf ? null : [n, n, n, n], nf, mat, uv, prim: p, lu: [i / a, (i + 1) / a], lv: [j / b, (j + 1) / b] });
  }
  // --- props
  for (const p of map.props) {
    if (MATS[p.mat].hidden) continue; const m = p.m || [1, 0, 0, 0, 1, 0, 0, 0, 1], T = (v) => [p.x + m[0] * v[0] + m[1] * v[1] + m[2] * v[2], p.y + m[3] * v[0] + m[4] * v[1] + m[5] * v[2], p.z + m[6] * v[0] + m[7] * v[1] + m[8] * v[2]], R = (v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
    const add = (pts, ns, uvs) => quads.push({ p: pts.map(T), n: ns.map(R), mat: p.mat, uvs, prim: p, prop: true });
    if (p.t === BOX && p.mat === 'rock') { // boulder: a cube pulled towards a sphere, roughened inwards so it never leaves its collider
      const K = p.small ? 1 : Math.max(p.hx, p.hy, p.hz) > 0.75 ? 4 : 3, H = [p.hx, p.hy, p.hz], round = p.small ? 0.5 : 0.3, seed = p.x * 7.1 + p.z * 3.7, rough = (a) => 1 - (p.small ? 0.3 : 0.13) * (0.5 + 0.5 * Math.sin(a[0] * 4.1 + seed) * Math.sin(a[1] * 5.3 + seed * 1.7) * Math.cos(a[2] * 4.7 - seed)), pt = (a) => { const l = Math.hypot(...a), k = rough(a); return a.map((v, i) => H[i] * k * (v * (1 - round) + (v / l) * round)); };
      for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) { const u = (ax + 1) % 3, v = (ax + 2) % 3, C = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => { const q = [0, 0, 0]; q[ax] = s; q[u] = (a / K) * 2 - 1; q[v] = (b / K) * 2 - 1; return q; }); add(C.map(pt), C.map((q) => { const n = q.map((c, k) => c / H[k] ** 0.5 + (p.small ? 0 : 0.35 * Math.sin(c * 9 + seed + k * 2))); return norm(n); }), C.map((q) => { const w = pt(q); return [(w[u] + ax) / 1.6, w[v] / 1.6]; })); }
    } else if (p.t === BOX && p.mat === 'crystal') { // six-sided, coming to a point
      const S = 6, y = p.hy * 0.35, c = (i) => [Math.cos((i / S) * 6.2832) * p.hx, Math.sin((i / S) * 6.2832) * p.hz]; for (let i = 0; i < S; i++) { const a = c(i), b = c(i + 1), m = c(i + 0.5), n = norm([m[0], 0, m[1]]), t = norm([m[0], p.hx * 0.6, m[1]]), f = 0.7; add([[a[0] * f, -p.hy, a[1] * f], [b[0] * f, -p.hy, b[1] * f], [b[0], y, b[1]], [a[0], y, a[1]]], [n, n, n, n], [[i, 0], [i + 1, 0], [i + 1, 1], [i, 1]]); add([[a[0], y, a[1]], [b[0], y, b[1]], [0, p.hy, 0], [0, p.hy, 0]], [t, t, t, t], [[i, 1], [i + 1, 1], [i + 0.5, 1.5], [i + 0.5, 1.5]]); }
    } else if (p.t === BOX) { const H = [p.hx, p.hy, p.hz]; for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) { const u = (ax + 1) % 3, v = (ax + 2) % 3, a = Math.max(1, Math.round(H[u] / 1.1)), b = Math.max(1, Math.round(H[v] / 1.1)), n = [0, 0, 0]; n[ax] = s; for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) { const Q = (x, y) => { const q = [0, 0, 0]; q[ax] = s * H[ax]; q[u] = H[u] * (2 * x / a - 1); q[v] = H[v] * (2 * y / b - 1); return q; }, pts = [Q(i, j), Q(i + 1, j), Q(i + 1, j + 1), Q(i, j + 1)]; add(pts, [n, n, n, n], pts.map((q) => (ax === 1 ? [q[0] / 1.6, q[2] / 1.6] : ax === 0 ? [q[2] / 1.6, q[1] / 1.6] : [q[0] / 1.6, q[1] / 1.6]))); } } }
    else if (p.t === CYL) {
      const S = p.seg || (p.r > 0.7 ? 12 : p.r > 0.2 ? 8 : 6), h = Math.max(1, Math.round((p.hy * 2) / 2)), rep = Math.max(1, Math.round((p.r * 6.28) / 1.6)), c = (i) => [Math.cos((i / S) * 2 * Math.PI), Math.sin((i / S) * 2 * Math.PI)];
      for (let i = 0; i < S; i++) { const [x0, z0] = c(i), [x1, z1] = c(i + 1); for (let j = 0; j < h; j++) { const y0 = -p.hy + (2 * p.hy * j) / h, y1 = -p.hy + (2 * p.hy * (j + 1)) / h; add([[x0 * p.r, y0, z0 * p.r], [x1 * p.r, y0, z1 * p.r], [x1 * p.r, y1, z1 * p.r], [x0 * p.r, y1, z0 * p.r]], [[x0, 0, z0], [x1, 0, z1], [x1, 0, z1], [x0, 0, z0]], [[(i / S) * rep, y0 / 1.6], [((i + 1) / S) * rep, y0 / 1.6], [((i + 1) / S) * rep, y1 / 1.6], [(i / S) * rep, y1 / 1.6]]); } }
      if (p.r > 0.08) for (const s of [-1, 1]) for (let i = 0; i < S; i += 2) { const pts = [[0, s * p.hy, 0], ...[i, i + 1, i + 2].map((k) => { const [x, z] = c(k); return [x * p.r, s * p.hy, z * p.r]; })], n = [0, s, 0]; add(pts, [n, n, n, n], pts.map((q) => [q[0] / 1.6, q[2] / 1.6])); }
    } else if (p.t === SPHERE) {
      const big = p.r > 5, S = big ? 28 : p.seg || (p.r > 0.5 ? 12 : p.r > 0.12 ? 8 : 6), V = big ? 5 : Math.ceil(S / 2), t0 = big ? 0 : 0, t1 = big ? Math.acos(Math.max(-1, (p.cap - p.y) / p.r)) : Math.PI, P = (i, j) => { const a = (i / S) * 2 * Math.PI, b = t0 + ((t1 - t0) * j) / V; return [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)]; };
      for (let i = 0; i < S; i++) for (let j = 0; j < V; j++) { const n = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)], pts = n.map((q) => q.map((k) => k * p.r)); add(pts, n, big ? pts.map((q) => [(q[0] + p.x) / 2, (q[2] + p.z) / 2]) : [[i / S * 2, j / V], [(i + 1) / S * 2, j / V], [(i + 1) / S * 2, (j + 1) / V], [i / S * 2, (j + 1) / V]]); }
    } else if (p.t === 5) { // turned on a lathe, smooth: pts [radius, height] from the bottom up, sz flattens it front to back
      const S = p.seg || 10, Q = p.pts, z = p.sz || 1, sl = Q.slice(1).map((q, j) => { const a = q[1] - Q[j][1], b = Q[j][0] - q[0], l = Math.hypot(a, b) || 1; return [a / l, b / l]; }), nr = Q.map((_, j) => { const a = sl[Math.max(0, j - 1)], b = sl[Math.min(sl.length - 1, j)]; return [a[0] + b[0], a[1] + b[1]]; }), P = (i, j) => { const a = (i / S) * 6.28319; return [Math.cos(a) * Q[j][0], Q[j][1], Math.sin(a) * Q[j][0] * z]; }, Nn = (i, j) => { const a = (i / S) * 6.28319; return norm([Math.cos(a) * nr[j][0], nr[j][1], (Math.sin(a) * nr[j][0]) / z]); };
      for (let j = 0; j < Q.length - 1; j++) for (let i = 0; i < S; i++) { const C = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]]; add(C.map((c) => P(...c)), C.map((c) => Nn(...c)), C.map((c) => [(c[0] / S) * 0.6, Q[c[1]][1] / 1.6])); }
    } else { // cone (tree crowns): x,y,z = base centre, r, h
      const S = p.seg || 7; for (let i = 0; i < S; i++) { const a = (i / S) * 6.2832, b = ((i + 1) / S) * 6.2832, c = [[Math.cos(a), Math.sin(a)], [Math.cos(b), Math.sin(b)]], k = 0.4, y = -0.3 * p.h, jag = p.mat === 'leaves' && p.r > 0.8 ? 1 : 0; if (jag) { const g = c[0].map((v, q) => (v + c[1][q]) * 0.5), R1 = p.r, R0 = p.r * 0.66, y0 = y + 0.24 * Math.abs(p.h), mid = [g[0] * R0, y0, g[1] * R0]; for (const [E, f] of [[c[0], 0], [c[1], 1]]) { const A = [E[0] * R1, y, E[1] * R1], T3 = f ? [mid, A] : [A, mid]; add([T3[0], T3[1], [0, p.h, 0], [0, p.h, 0]], [[E[0], k, E[1]], [E[0], k, E[1]], [0, 1, 0], [0, 1, 0]], [[i, 0], [i + 0.5, 0], [i + 0.5, 1.5], [i + 0.5, 1.5]]); add([T3[1], T3[0], [0, 0.1 * p.h, 0], [0, 0.1 * p.h, 0]], [[0, -1, 0], [0, -1, 0], [0, -1, 0], [0, -1, 0]], [[0, 0], [1, 0], [0.5, 0.5], [0.5, 0.5]]); } continue; } add([[c[0][0] * p.r, y, c[0][1] * p.r], [c[1][0] * p.r, y, c[1][1] * p.r], [0, p.h, 0], [0, p.h, 0]], [[c[0][0], k, c[0][1]], [c[1][0], k, c[1][1]], [0, 1, 0], [0, 1, 0]], [[i, 0], [i + 1, 0], [i + 0.5, 1.5], [i + 0.5, 1.5]]); add([[c[1][0] * p.r, y, c[1][1] * p.r], [c[0][0] * p.r, y, c[0][1] * p.r], [0, 0, 0], [0, 0, 0]], [[0, -1, 0], [0, -1, 0], [0, -1, 0], [0, -1, 0]], [[0, 0], [1, 0], [0.5, 0.5], [0.5, 0.5]]); }
    }
  }
  // --- trim along the walls: a front and one edge, nothing that cannot be seen
  for (const t of map.strips) { const n = Math.max(1, Math.round((t.b - t.a) / 2)), W = t.wall - t.s * t.d, P = (u, y, w) => (t.X ? [u, y, w] : [w, y, u]), nf = P(0, 0, -t.s), nu = [0, t.foot ? 1 : -1, 0], ye = t.foot ? t.y1 : t.y0; for (let i = 0; i < n; i++) { const a = t.a + ((t.b - t.a) * i) / n, b = t.a + ((t.b - t.a) * (i + 1)) / n, prim = { c: t.c };
    quads.push({ p: [P(a, t.y0, W), P(b, t.y0, W), P(b, t.y1, W), P(a, t.y1, W)], n: [nf, nf, nf, nf], mat: t.mat, prim, uvs: [[a / 2, t.y0], [b / 2, t.y0], [b / 2, t.y1], [a / 2, t.y1]] }, { p: [P(a, ye, W), P(b, ye, W), P(b, ye, t.wall), P(a, ye, t.wall)], n: [nu, nu, nu, nu], mat: t.mat, prim, uvs: [[a / 2, 0], [b / 2, 0], [b / 2, t.d], [a / 2, t.d]] }); } }
  // --- drop quads buried inside something else
  const inside = (q, self) => { const c = world.query(q[0], q[1], q[2], q[0], q[1], q[2], 3); return c.some((o) => MATS[o.mat]?.hidden ? false : o.x !== self?.x || o.y !== self?.y || o.z !== self?.z ? insidePrim(o, q) : false); };
  const kept = quads.filter((q) => { if (!q.prop) return true; const c = [0, 1, 2].map((k) => (q.p[0][k] + q.p[1][k] + q.p[2][k] + q.p[3][k]) / 4); const all = [c, ...q.p.map((p) => p.map((v, k) => v + (c[k] - v) * 0.06))].every((p) => inside(p, q.prim) || inside(p.map((v, k) => v + q.n[0][k] * 0.04), q.prim)) || c[1] < map.bounds[1] - 0.05; if (all) wasteful.dropped++; return !all; });
  function insidePrim(o, q) { let x = q[0] - o.x, y = q[1] - o.y, z = q[2] - o.z; if (o.t === SPHERE) return x * x + y * y + z * z < o.r * o.r && !(o.cap !== undefined && q[1] < o.cap); if (o.m) { const m = o.m; [x, y, z] = [m[0] * x + m[3] * y + m[6] * z, m[1] * x + m[4] * y + m[7] * z, m[2] * x + m[5] * y + m[8] * z]; } const e = 0.004; return o.t === BOX ? Math.abs(x) < o.hx - e && Math.abs(y) < o.hy - e && Math.abs(z) < o.hz - e : Math.abs(y) < o.hy - e && x * x + z * z < (o.r - e) ** 2; }
  // --- lighting
  const L = map.lights, sun = map.meta.sun, cache = new Map(), LC = 8, lg = new Map();
  for (const l of L) for (let x = Math.floor((l.x - l.radius) / LC); x <= Math.floor((l.x + l.radius) / LC); x++) for (let z = Math.floor((l.z - l.radius) / LC); z <= Math.floor((l.z + l.radius) / LC); z++) { const k = x + ',' + z; (lg.get(k) || lg.set(k, []).get(k)).push(l); }
  const light = (p, n) => {
    const key = p.map((v) => Math.round(v * 50)).join() + '|' + n.map((v) => Math.round(v * 8)).join(); const hit = cache.get(key); if (hit) return hit;
    const o = { x: p[0] + n[0] * 0.06, y: p[1] + n[1] * 0.06, z: p[2] + n[2] * 0.06 }; let ao = 0; for (const [d, w] of [[0.25, 0.35], [0.7, 0.35], [1.4, 0.3]]) ao += w * Math.max(0, Math.min(1, occl.distance({ x: p[0] + n[0] * d, y: p[1] + n[1] * d, z: p[2] + n[2] * d }, d + 0.01) / d)); ao = 0.35 + 0.65 * ao;
    const amb = map.meta.ambient, up = 0.8 + 0.2 * n[1], c = amb.map((a) => a * ao * up), f = [0, 0, 0];
    for (const l of lg.get(Math.floor(p[0] / LC) + ',' + Math.floor(p[2] / LC)) || []) {
      const d = { x: l.x - o.x, y: l.y - o.y, z: l.z - o.z }, D = Math.hypot(d.x, d.y, d.z); if (D > l.radius) continue; const nl = D < 0.05 ? 1 : (d.x * n[0] + d.y * n[1] + d.z * n[2]) / D, w = Math.max(0, nl * 0.85 + 0.15); if (!w) continue;
      let vis = 1; if (D > 0.3) { const k = 1 - 0.18 / D, h = occl.sphereCast(o, 0.015, { x: d.x * k, y: d.y * k, z: d.z * k }); if (h) vis = 0.06; }
      const q = 1 - (D / l.radius) ** 2, I = l.power * w * vis * q * q * 2.1 / (1 + D * D * 0.09) * (0.5 + 0.5 * ao); if (l.group) f[l.group - 1] += I * (l.color[0] * 0.3 + l.color[1] * 0.5 + l.color[2] * 0.2) * 1.4; else for (let k = 0; k < 3; k++) c[k] += I * l.color[k];
    }
    if (sun) { const w = Math.max(0, sun.dir[0] * n[0] + sun.dir[1] * n[1] + sun.dir[2] * n[2]); if (w > 0 && !occl.sphereCast(o, 0.02, { x: sun.dir[0] * 40, y: sun.dir[1] * 40, z: sun.dir[2] * 40 })) for (let k = 0; k < 3; k++) c[k] += sun.color[k] * sun.power * w; }
    const r = { c, f }; cache.set(key, r); return r;
  };
  // --- chunk and pack: 24 bytes a vertex
  // Small loose things go in their own chunks (small ones, so they cull tightly), which the client stops drawing a short way off.
  const NEAR = 14, clutter = (p) => p && p.collide === false && p.noShadow && !p.em && 2 * (p.t === BOX ? Math.max(p.hx, p.hy, p.hz) : Math.max(p.r, p.hy || Math.abs(p.h || 0) / 2)) < 1.5;
  const chunks = new Map(); for (const q of kept) { const near = q.prop && clutter(q.prim), c = [0, 2].map((k) => Math.floor((q.p[0][k] + q.p[2][k]) / 2 / (near ? NEAR : CHUNK))), k = (near ? 'n' : '') + c.join() + ',' + (near ? Math.floor((q.p[0][1] + 0.6) / 5) : tall ? Math.floor((q.p[0][1] + 0.6) / (base === 'lab' ? 5.5 : 9)) : 0); (chunks.get(k) || chunks.set(k, []).get(k)).push(q); }
  const nv = kept.length * 4, pos = new Int16Array(nv * 4), uv = new Int16Array(nv * 2), nrm = new Int8Array(nv * 4), lit = new Uint8Array(nv * 4), fl = new Uint8Array(nv * 4), index = new Uint32Array(kept.length * 6); let v = 0, ix = 0; const heads = [], enc = (x) => Math.min(255, Math.round(Math.sqrt(Math.max(0, x) / 2) * 255));
  for (const [key, qs] of chunks) {
    const h = { v: v, i: ix, ...(key[0] === 'n' ? { near: 1 } : {}) };
    for (const q of qs) {
      const [a, b, c, d] = q.p, e1 = b.map((x, k) => x - a[k]), e2 = d.map((x, k) => x - a[k]), e3 = c.map((x, k) => x - a[k]); let g = cross(e1, Math.hypot(...e2) > 1e-6 && Math.hypot(...cross(e1, e2)) > 1e-9 ? e2 : e3); const flip = g[0] * q.n[0][0] + g[1] * q.n[0][1] + g[2] * q.n[0][2] < 0, em = q.prim?.em || 0, tint = q.prim?.tint, base = v - h.v, L4 = [];
      let uvs = q.uvs || q.p.map(q.uv); const o = [Math.floor(uvs[0][0]), Math.floor(uvs[0][1])]; uvs = uvs.map((t) => [t[0] - o[0], t[1] - o[1]]);
      for (let k = 0; k < 4; k++) {
        const P = q.p[k], n = norm(q.n[k]); pos.set(P.map((x) => Math.round(x * 256)), v * 4); uv.set(uvs[k].map((x) => Math.round(x * 1024)), v * 2); nrm.set(n.map((x) => Math.round(x * 127)), v * 4);
        // packed: nrm.w = texture layer; fl.w = emissive (0 none, 85*group otherwise -> decoded in shader); lit.a = emissive flag
        nrm[v * 4 + 3] = MATS[q.mat].layer; if (em) { lit.set([...(tint || [1, 1, 1]).map((x) => enc(x * 1.4)), 255], v * 4); if (em > 1) fl[v * 4 + em - 2] = 255; L4.push(1); } else { const r = light(P, n); lit.set([...r.c.map(enc), 0], v * 4); fl.set([...r.f.map(enc), TINT_ID[q.prim?.c] || 0], v * 4); L4.push(r.c[0] + r.c[1] + r.c[2]); }
        v++;
      }
      const alt = Math.abs(L4[0] - L4[2]) > Math.abs(L4[1] - L4[3]), t = alt ? [0, 1, 3, 1, 2, 3] : [0, 1, 2, 0, 2, 3]; if (flip) for (let k = 0; k < 6; k += 3) [t[k + 1], t[k + 2]] = [t[k + 2], t[k + 1]]; for (let k = 0; k < 6; k += 3) { const T = [t[k], t[k + 1], t[k + 2]].map((e) => q.p[e].join()); if (T[0] === T[1] || T[1] === T[2] || T[0] === T[2]) continue; index[ix++] = base + t[k]; index[ix++] = base + t[k + 1]; index[ix++] = base + t[k + 2]; }
    }
    h.vn = v - h.v; h.in = ix - h.i; heads.push(h);
  }
  const head = Buffer.from(JSON.stringify({ id, nv, ni: ix, chunks: heads })), pad = Buffer.alloc((4 - ((head.length + 4) % 4)) % 4, 32), len = Buffer.alloc(4); len.writeUInt32LE(head.length + pad.length); const buf = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength);
  return { data: Buffer.concat([len, head, pad, buf(pos), buf(uv), buf(nrm), buf(lit), buf(fl), buf(index.subarray(0, ix))]), stats: { id, quads: kept.length, tris: ix / 3, dropped: wasteful.dropped, chunks: heads.length, verts: nv } };
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm = (n) => { const l = Math.hypot(...n) || 1; return n.map((x) => x / l); };
