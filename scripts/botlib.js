// Headless client that walks real routes at human speed. Used by tests and `npm run bot`.
import WebSocket from 'ws';
import { Nav } from '../shared/nav.js'; import { staticWorld, getMap } from '../shared/maps/index.js'; import { MASK_MONSTER, MASK_RUNNER } from '../shared/collision.js';
import { encodePose, decodeSnap, VERSION, F_GROUND, F_TEAR } from '../shared/protocol.js'; import { dist } from '../shared/math.js';
const navs = {}; const navFor = (map, mon) => (navs[map + mon] ??= new Nav(staticWorld(map), mon ? { radius: 0.4, reach: 2.8, mask: MASK_MONSTER } : { mask: MASK_RUNNER, reach: 1.5 }));
export class Bot {
  constructor(url, { token, speed = 4, insecure } = {}) { Object.assign(this, { url, token, speed, insecure }); this.ev = []; this.log = []; this.peers = {}; this.voice = 0; this.corrections = []; this.pos = null; this.path = []; this.handsAt = null; this.waiters = []; }
  connect() {
    return new Promise((ok, no) => {
      const ws = (this.ws = new WebSocket(this.url, { rejectUnauthorized: !this.insecure })); ws.binaryType = 'nodebuffer';
      ws.on('open', () => this.send({ t: 'hello', token: this.token, v: VERSION })); ws.on('error', no); ws.on('close', (c) => { this.closed = c; clearInterval(this.timer); });
      ws.on('message', (b, bin) => { if (bin) return this.onBin(b); const d = JSON.parse(b); this.on(d); if (d.t === 'welcome') ok(this); });
      this.timer = setInterval(() => this.step(1 / 30), 1000 / 30);
    });
  }
  send(o) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(o)); }
  onBin(b) { if (b[0] === 3) { this.voice++; this.voiceFrom = b[1]; return; } const s = decodeSnap(new DataView(b.buffer, b.byteOffset, b.length)); this.peers = {}; for (const e of s.list) this.peers[e.slot] = e; this.snap = s; this.srvT = s.time; }
  on(d) {
    if (d.t === 'welcome') { this.token = d.token; this.profile = d.p; } if (d.t === 'profile') this.profile = d.p; if (d.t === 'room') { this.room = d; this.me = d.players.find((p) => p.slot === d.you); } if (d.t === 'obj') this.obj = d;
    if (d.t === 'spawn') { this.map = d.map; this.role = d.role; this.pos = { ...d.pos }; this.epoch = d.epoch; this.path = []; this.handsAt = null; } if (d.t === 'ghost') this.role = 'ghost';
    if (d.t === 'correct') { this.corrections.push(d.why); this.epoch = d.epoch; this.pos = { ...d.pos }; const g = this.path.length && this.goal; this.path = []; if (g && d.why === 'door') setTimeout(() => { if (!this.path.length && this.goal === g && this.map) this.goto(g); }, 350); } if (d.t === 'ev') this.ev.push(d); if (d.t === 'err') this.err = d.m; if (d.t === 'reward') this.reward = d; if (d.t === 'left') this.room = null;
    this.waiters = this.waiters.filter(([f, r]) => { if (f(this)) { r(this); return false; } return true; });
  }
  until(f, ms = 8000, what = f.toString()) { return new Promise((ok, no) => { if (f(this)) return ok(this); let k; const t = setInterval(() => { if (f(this)) { clearInterval(t); clearTimeout(k); ok(this); } }, 20); k = setTimeout(() => { clearInterval(t); no(new Error('timeout: ' + what)); }, ms); }); }
  goto(p) { const n = navFor(this.map, this.role === 'monster'), path = n.path(this.pos, p); if (!path) return false; this.path = path; this.goal = p; return true; }
  step(dt) {
    if (!this.pos || this.ws.readyState !== 1) return; let d = this.speed * dt;
    while (d > 0 && this.path.length) { const q = this.path[0], l = dist(q, this.pos); if (l <= d) { this.pos = { ...q }; this.path.shift(); d -= l; } else { const k = d / l; this.pos.x += (q.x - this.pos.x) * k; this.pos.y += (q.y - this.pos.y) * k; this.pos.z += (q.z - this.pos.z) * k; d = 0; } }
    const I = { x: 0, y: 0, z: 0, w: 1 }, h = (s) => (this.handsAt ? { p: Array.isArray(this.handsAt) ? this.handsAt[s < 0 ? 0 : 1] : this.handsAt, q: I } : { p: { x: this.pos.x + s * 0.25, y: this.pos.y - 0.4, z: this.pos.z }, q: I });
    this.ws.send(encodePose(this.epoch, F_GROUND | (this.tearing ? F_TEAR : 0), this.srvT || 0, { head: { p: this.pos, q: I }, hands: [h(-1), h(1)] }));
  }
  /** As the monster, within reach of a runner: grab them by the neck, then pull the head off. `at` gives their latest position. */
  async kill(slot, at) {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms)); this.path = []; this.handsAt = { ...at() }; await wait(130); const n = this.ev.length; this.send({ t: 'grab', slot, hand: 0, time: this.srvT }); await wait(180); if (!this.ev.slice(n).some((e) => e.e === 'grab' && e.slot === slot)) { this.handsAt = null; return false; }
    const p = { ...this.pos }; this.handsAt = [{ x: p.x - 0.3, y: p.y, z: p.z }, { x: p.x - 0.2, y: p.y + 0.3, z: p.z }]; await wait(450); this.tearing = true; for (let u = 0.1; u <= 1.01; u += 0.1) { this.handsAt = [{ x: p.x - 0.3, y: p.y, z: p.z }, { x: p.x - 0.2 + u, y: p.y + 0.3 + 0.2 * u, z: p.z }]; await wait(50); } this.tearing = false; await wait(80); this.send({ t: 'rip' }); await wait(200); this.handsAt = null; return this.ev.slice(n).some((e) => e.e === 'rip' && e.slot === slot);
  }
  close() { clearInterval(this.timer); this.ws.close(); }
}
export { getMap };
