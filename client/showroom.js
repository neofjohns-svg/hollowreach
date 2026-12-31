// What stands in the showroom. Everybody on show is posed once and then only copied, which costs next to nothing; whoever you walk up to wakes, breathes, and turns their head to follow you.
import * as THREE from 'three'; import { has, SHOP, KILL_XP, ABOUT, hushXpFor, fold } from '../shared/rules.js'; import { clamp } from '../shared/math.js';
/** How far a mouth hangs open on its own; Choir has to show its face. */
const REST = { choir: 0.52, latchjaw: 0.4 }, COLS = 5, CW = 320, CH = 128, BW = 640, UP = new THREE.Vector3(0, 1, 0), WAKE = { hush: 3.9, body: 2.3 }, WOOD = [0.3, 0.2, 0.12], EMBER = [1, 0.62, 0.25], M = new THREE.Matrix4(), ONE = new THREE.Vector3(1, 1, 1), wrap = (a) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
/** Can p, r metres across either way, be seen from eye through the doorways of a hall? */
export const through = (hall, eye, p, r = 0) => { for (const g of hall.gates) { const o = g.k === 'x' ? 'z' : 'x', a = eye[g.k] - g.at, b = p[g.k] - g.at; if (a * b >= 0) continue; const t = a / (a - b), c = eye[o] + (p[o] - eye[o]) * t; if (g.k === 'z' && c < hall.x) continue; if (c < g.lo - r * t || c > g.hi + r * t) return false; } return true; };
/** What a plate says under the name, and in which colour. */
export const plateOf = (kind, id, P) => {
  const it = SHOP[kind][id], mon = kind === 'hush'; if (!P) return ['', '#a89f90']; if (P.loadout[kind] === id) return ['Wearing', '#ffb45c'];
  if (mon) return has(P, 'hush', id) ? ['Unlocked', '#7fd6a4'] : [`Monster level ${it.level}  ·  ${hushXpFor(it.level) / KILL_XP} kills`, '#c9a49a']; if (has(P, kind, id)) return ['Yours', '#7fd6a4'];
  return [P.level < it.level ? `Level ${it.level}  ·  ${it.price} coins` : `${it.price} coins`, '#a89f90'];
};

/** What a board says about one of the four monsters, at the top left corner (x, y) of a canvas, in the largest letters that fit. Gives how far down the writing goes. */
export const board = (g, id, x, y) => { let z = 1.3, end = write(g, id, x, y, z); while (end > BW - 52 && z > 0.7) end = write(g, id, x, y, (z -= 0.03)); return end; };
const write = (g, id, x, y, z) => {
  const F = '"Trebuchet MS","Segoe UI",system-ui,sans-serif', A = ABOUT[id], L = x + 40, w = BW - 80, wide = (s) => g.measureText(s).width, put = (s, px, py, size, hue, how = '') => { g.font = `${how} ${size}px ${F}`; g.fillStyle = hue; g.fillText(s, px, py); }; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = '#1b0f10'; g.fillRect(x, y, BW, BW); g.strokeStyle = '#7a2c22'; g.lineWidth = 5; g.strokeRect(x + 12, y + 12, BW - 24, BW - 24); put(SHOP.hush[id].name, L, y + 64, 58, '#ff6a55', 'bold'); let at = y + 120; g.font = `italic ${27 * z}px ${F}`; for (const l of fold(A.what, w, wide)) { put(l, L, at, 27 * z, '#cdbfae', 'italic'); at += 33 * z; } at += 20 * z;
  for (const q of A.powers) { g.beginPath(); g.arc(L + 22, at + 3, 23, 0, 7); g.fillStyle = '#ffb45c'; g.fill(); g.textAlign = 'center'; put(q.b, L + 22, at + 5, 31, '#2a1804', 'bold'); g.textAlign = 'left'; put(q.name, L + 60, at + 2, 35 * z, '#ffb45c', 'bold'); at += 45 * z; g.font = `${27 * z}px ${F}`; for (const l of fold(q.text, w, wide)) { put(l, L, at, 27 * z, '#f3e9d6'); at += 32 * z; } const s = q.again[0].toUpperCase() + q.again.slice(1); g.font = `${23 * z}px ${F}`; for (const l of fold(s, w, wide)) { put(l, L, at + 2, 23 * z, '#c9a49a'); at += 28 * z; } at += 22; } return at - 34 - y;
};

export class Showroom {
  constructor(scene, avatars) { this.scene = scene; this.av = avatars; this.boards = null; this.list = []; this.hall = null; this.t = 0; this.plates = null; this.sig = ''; this.stats = { drawn: 0, posed: 0 }; }
  attach(map) {
    if (this.boards) { this.scene.remove(this.boards); this.boards.geometry.dispose(); this.boards.material.map.dispose(); this.boards.material.dispose(); this.boards = null; }
    if (this.plates) { this.scene.remove(this.plates); this.plates.geometry.dispose(); this.plates.material.map.dispose(); this.plates.material.dispose(); this.plates = null; } this.hall = map.hall || null; this.sig = ''; this.list = (this.hall ? map.exhibits : []).map((e, i) => this.stand(e, i)); if (this.hall) this.engrave();
  }
  /** An exhibit, and how whoever is on it stands: the monster on its hands, a gorilla on its knuckles. */
  stand(e, i) {
    const x = { ...e, on: false, wake: 0, turn: 0, tilt: 0, keep: null, q: new THREE.Quaternion().setFromAxisAngle(UP, e.yaw) }; if (e.kind !== 'hush' && e.kind !== 'body') return x; const mon = e.kind === 'hush', f = new THREE.Vector3(-Math.sin(e.yaw), 0, -Math.cos(e.yaw)), s = new THREE.Vector3(Math.cos(e.yaw), 0, -Math.sin(e.yaw)), at = (a, y, b) => new THREE.Vector3(e.x, e.y + y, e.z).addScaledVector(s, a).addScaledVector(f, b);
    x.fig = { id: 200 + i, monster: mon, clock: i * 7.7, yaw: e.yaw, look: mon ? { hush: e.id } : { body: e.id, flame: 'ember', hat: 'none' }, head: { p: at(0, mon ? 1.12 : 0.83, 0), q: x.q.clone() }, hands: [-1, 1].map((k) => ({ p: mon ? at(k * 0.7, 0.13, 0.72 + 0.08 * k) : at(k * 0.33, 0.045, 0.24), q: x.q.clone() })), glow: 0.75, jaw: REST[e.id] ?? 0.3, far: true }; return x;
  }
  /** One sheet of lettering for every plate in the room. */
  engrave() {
    const n = this.list.length, c = document.createElement('canvas'); c.width = COLS * CW; c.height = Math.ceil(n / COLS) * CH; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; this.sheet = { c, t }; const P = [], U = [], I = [];
    this.list.forEach((e, i) => { const u0 = (i % COLS) * CW, v0 = Math.floor(i / COLS) * CH; for (const p of e.plates) { const h = (p.w * CH) / CW / 2, rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw), o = P.length / 3; for (const [a, b] of [[1, -1], [-1, -1], [-1, 1], [1, 1]]) { P.push(p.x + (rx * a * p.w) / 2, p.y + b * h, p.z + (rz * a * p.w) / 2); U.push((u0 + (a < 0 ? CW - 1 : 1)) / c.width, 1 - (v0 + (b < 0 ? CH - 1 : 1)) / c.height); } I.push(o, o + 1, o + 2, o, o + 2, o + 3); } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); this.plates = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t, fog: false, toneMapped: false, color: 0xcfcfcf })); this.plates.visible = false; this.scene.add(this.plates); this.post();
  }
  /** The boards beside the four monsters. They say the same to everybody, so they are written once. */
  post() {
    const l = this.list.filter((e) => e.board), c = document.createElement('canvas'), P = [], U = [], I = []; if (!l.length) return; c.width = 2 * BW; c.height = Math.ceil(l.length / 2) * BW; const g = c.getContext('2d'); this.ends = l.map((e, i) => { const x = (i % 2) * BW, y = (i >> 1) * BW, b = e.board, rx = Math.cos(b.yaw), rz = -Math.sin(b.yaw), o = P.length / 3; for (const [a, d] of [[1, -1], [-1, -1], [-1, 1], [1, 1]]) { P.push(b.x + (rx * a * b.w) / 2, b.y + (d * b.w) / 2, b.z + (rz * a * b.w) / 2); U.push((x + (a < 0 ? BW - 1 : 1)) / c.width, 1 - (y + (d < 0 ? BW - 1 : 1)) / c.height); } I.push(o, o + 1, o + 2, o, o + 2, o + 3); return board(g, e.id, x, y); });
    const t = new THREE.CanvasTexture(c), q = new THREE.BufferGeometry(); t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); q.setIndex(I); this.boards = new THREE.Mesh(q, new THREE.MeshBasicMaterial({ map: t, fog: false, toneMapped: false, color: 0xcfcfcf })); this.boards.visible = false; this.scene.add(this.boards);
  }
  /** Only when something about the player has changed. */
  letter(P) {
    const sig = P ? [P.level, P.hush.level, P.owned.length, P.test, ...Object.values(P.loadout)].join() : '-'; if (sig === this.sig) return; this.sig = sig; const g = this.sheet.c.getContext('2d'), F = '"Trebuchet MS","Segoe UI",system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    this.list.forEach((e, i) => { const x = (i % COLS) * CW, y = Math.floor(i / COLS) * CH, mon = e.kind === 'hush', [say, hue] = plateOf(e.kind, e.id, P); g.fillStyle = mon ? '#1b0f10' : '#1c1720'; g.fillRect(x, y, CW, CH); g.strokeStyle = mon ? '#7a2c22' : '#8a6a34'; g.lineWidth = 4; g.strokeRect(x + 7, y + 7, CW - 14, CH - 14); g.fillStyle = '#f3e9d6'; g.font = `bold 44px ${F}`; g.fillText(SHOP[e.kind][e.id].name, x + CW / 2, y + 48, CW - 36); g.fillStyle = hue; g.font = `26px ${F}`; g.fillText(say, x + CW / 2, y + 93, CW - 36); }); this.sheet.t.needsUpdate = true;
  }
  /** Lamps that light whoever stands here, for the few that a frame can have. */
  lamps(out, eye) { if (!this.hall || eye.x < this.hall.x - 7) return; for (const l of this.hall.lamps) { const d = Math.hypot(l.x - eye.x, l.z - eye.z); if (through(this.hall, eye, l, 2)) out.push({ p: l, d: d * 0.6, c: l.c, k: l.k, r: l.r }); } }
  update(dt, eye, fwd, profile) {
    const H = this.hall, S = this.stats; S.drawn = S.posed = 0; if (!H) return; this.t += dt; let near = null, best = 99, any = false;
    for (const e of this.list) { e.d = Math.hypot(e.x - eye.x, e.z - eye.z); e.on = e.d < 34 && through(H, eye, e, e.r); any ||= e.on; if (e.on && e.fig && eye.x > H.x && e.d < WAKE[e.kind] * (e.wake > 0.5 ? 1.12 : 1) && e.d - 0.7 * e.wake < best) { near = e; best = e.d - 0.7 * e.wake; } } // halfway between two, the one already awake keeps its turn
    this.plates.visible = any; if (this.boards) this.boards.visible = any && this.list.some((e) => e.board && e.on); if (!any) return; this.letter(profile);
    for (const e of this.list) {
      const to = e === near ? 1 : 0; e.wake += (to - e.wake) * Math.min(1, dt * 2.4); if (!to && e.wake < 0.006) e.wake = 0; if (!e.on) continue;
      if (e.kind === 'hat') { if (this.av.seen(e, eye, fwd, 0.6, 34)) { this.av.b[e.id]?.put(M.compose(e, e.q.setFromAxisAngle(UP, e.yaw + 0.5 * this.t), ONE), WOOD, EMBER, 1.5); S.drawn++; } continue; } if (!e.fig) continue;
      const p = e.fig, mon = p.monster; p.far = e.d > (mon ? 3.7 : 2.6) * (p.far ? 1 : 1.08);
      if (e.wake) { // it turns its head after whoever woke it, as far as a neck goes
        if (to) { const dx = eye.x - p.head.p.x, dz = eye.z - p.head.p.z, k = Math.min(1, dt * 3.2 * e.wake); e.turn += (clamp(wrap(Math.atan2(-dx, -dz) - e.yaw), -0.95, 0.95) - e.turn) * k; e.tilt += (clamp(Math.atan2(eye.y - p.head.p.y, Math.hypot(dx, dz)), -0.55, 0.4) - e.tilt) * k; } p.clock += dt * e.wake; p.head.q.setFromEuler(TURN.set(e.tilt, e.yaw + e.turn, 0)); p.jaw = clamp((REST[e.id] ?? 0.3) + e.wake * (0.62 * clamp(1.5 - e.d / 2.6, 0, 1) + 0.14 * Math.sin(p.clock * 1.6)), 0, 1); p.mouth = 0; e.keep = null;
      }
      if (!this.av.seen(p.head.p, eye, fwd, mon ? 2.7 : 1.4, 34)) continue; if (!e.keep) S.posed++; S.drawn++; if (e.wake) this.av.still(p, null); else e.keep = this.av.still(p, e.keep);
    }
  }
}
const TURN = new THREE.Euler(0, 0, 0, 'YXZ');
