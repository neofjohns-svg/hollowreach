// Connection, clock sync, automatic reconnection.
import { VERSION, MSG_SNAP, MSG_VOICE, decodeSnap } from '../shared/protocol.js';
const KEY = 'hollowreach.token', SAVE = 'hollowreach.save'; // the game's first name. It stays: under another one nobody would find what they have saved
export class Net extends EventTarget {
  constructor() { super(); this.offset = 0; this.rtt = 999; this.tries = 0; this.ok = false; this.on = {}; this.bytesIn = 0; this.stopped = false; }
  connect() {
    const ws = (this.ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`)); ws.binaryType = 'arraybuffer'; let token, save; try { token = localStorage.getItem(KEY) || undefined; save = localStorage.getItem(SAVE) || undefined; } catch { /* no storage: temporary identity */ } token ??= this.token; save ??= this.save;
    ws.onopen = () => { ws.send(JSON.stringify({ t: 'hello', token, save, v: VERSION })); this.samples = []; this.ping(); };
    ws.onmessage = (e) => {
      if (typeof e.data !== 'string') { this.bytesIn += e.data.byteLength; const d = new DataView(e.data), k = d.getUint8(0); if (k === MSG_SNAP) this.on.snap?.(decodeSnap(d)); else if (k === MSG_VOICE) this.on.voice?.(d.getUint8(1), new Uint8Array(e.data, 4)); return; }
      const m = JSON.parse(e.data); if (m.t === 'pong') return this.pong(m); if (m.save) { this.save = m.save; try { localStorage.setItem(SAVE, m.save); } catch { /* ignore */ } } // our progress, sealed: the server may have forgotten it by tomorrow
      if (m.t === 'welcome') { this.ok = true; this.tries = 0; this.token = m.token; try { localStorage.setItem(KEY, m.token); } catch { /* ignore */ } this.offset = m.s - performance.now(); } if (m.fatal) this.stopped = true; this.on[m.t]?.(m);
    };
    ws.onclose = (e) => { const was = this.ok; this.ok = false; clearTimeout(this.pt); if ([4001, 4002, 4003].includes(e.code)) this.stopped = true; this.on.down?.(e.code, was); if (!this.stopped) setTimeout(() => this.connect(), Math.min(8000, 400 * 2 ** this.tries++) + Math.random() * 300); };
  }
  ping() { this.send({ t: 'ping', c: performance.now() }); this.pt = setTimeout(() => this.ping(), this.samples.length < 6 ? 250 : 2500); }
  /** Keep the clock offset from the fastest recent round trip. */
  pong(m) { const n = performance.now(), r = n - m.c; this.samples.push({ r, o: m.s + r / 2 - n }); if (this.samples.length > 12) this.samples.shift(); const b = this.samples.reduce((a, c) => (c.r < a.r ? c : a)); this.rtt = b.r; this.offset += (b.o - this.offset) * (this.samples.length < 6 ? 1 : 0.2); }
  now() { return performance.now() + this.offset; }
  send(o) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(o)); }
  bin(b) { if (this.ws?.readyState === 1 && this.ws.bufferedAmount < 20000) this.ws.send(b); }
}
