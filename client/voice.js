// Proximity voice: Opus over the game socket. The server decides who is close enough to hear,
// so players never learn each other's IP address and muting cannot be bypassed.
import { settings } from './settings.js'; import { LineSpotter } from '../shared/lines.js';
const CODE = `
class Cap extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(960);this.n=0;}process(i){const c=i[0][0];if(c)for(let k=0;k<c.length;k++){this.b[this.n++]=c[k];if(this.n===960){this.port.postMessage(this.b.slice());this.n=0;}}return true;}}
class Play extends AudioWorkletProcessor{constructor(){super();this.q=[];this.n=0;this.o=0;this.go=false;this.r=1;this.port.onmessage=e=>{if(e.data.rate){this.r=e.data.rate;return;}this.q.push(e.data);this.n+=e.data.length;while(this.n>14400&&this.q.length>1){this.n-=this.q.shift().length-this.o;this.o=0;}};}
process(_,o){const c=o[0][0];if(!this.go&&this.n>=2880)this.go=true;if(!this.go)return true;for(let k=0;k<c.length;k++){if(!this.q.length){this.go=false;this.n=0;break;}const b=this.q[0],i=this.o|0,v=b[i];c[k]=v+((i+1<b.length?b[i+1]:v)-v)*(this.o-i);this.o+=this.r;this.n-=this.r;if(this.o>=b.length){this.o-=b.length;this.q.shift();}}return true;}}
registerProcessor('hr-cap',Cap);registerProcessor('hr-play',Play);`;
export class Voice {
  constructor(sound, net) { this.sound = sound; this.net = net; this.peers = {}; this.state = 'off'; this.seq = 0; this.talking = false; this.level = 0; this.hang = 0; this.sent = 0; this.decoded = 0; this.fed = 0; this.lines = 0; }
  async _module() { this.mod ??= (async () => { const u = URL.createObjectURL(new Blob([CODE], { type: 'text/javascript' })); await this.sound.ctx.audioWorklet.addModule(u); URL.revokeObjectURL(u); this.ready = true; })(); return this.mod; }
  /** Must be called from a user gesture on the page, before entering VR. */
  async enableMic() {
    if (!navigator.mediaDevices?.getUserMedia || typeof AudioEncoder === 'undefined') { this.state = 'unsupported'; return; }
    try {
      const st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } }); await this._module(); const X = this.sound.ctx;
      this.enc = new AudioEncoder({ output: (c) => { const b = new Uint8Array(c.byteLength + 3); b[0] = 3; const s = this.seq++ & 65535; b[1] = s & 255; b[2] = s >> 8; c.copyTo(b.subarray(3)); this.net.bin(b); this.sent++; }, error: (e) => { this.state = 'error'; console.warn('Voice encoder:', e.message); } });
      this.enc.configure({ codec: 'opus', sampleRate: 48000, numberOfChannels: 1, bitrate: 24000, opus: { frameDuration: 20000 } });
      const src = X.createMediaStreamSource(st), cap = new AudioWorkletNode(X, 'hr-cap', { numberOfOutputs: 0 }); src.connect(cap); this.ts = 0; this.rate = X.sampleRate; cap.port.onmessage = (e) => this._frame(e.data); this.stream = st; this.state = 'on'; this.spot = new LineSpotter(X.sampleRate); this.agree();
    } catch (e) { this.state = e.name === 'NotAllowedError' ? 'denied' : 'error'; }
  }
  /** Say whether what we say may be repeated by a mimic. The server keeps nothing until it hears yes. */
  agree() { this.net.send({ t: 'echo', v: this.state === 'on' && !!settings.mimic }); }
  /** Play somebody back at another speed. */
  slow(slot, rate) { const p = this.peers[slot]; if (p) p.node.port.postMessage({ rate }); (this.rates ??= {})[slot] = rate; }
  _frame(f) {
    let s = 0; for (let i = 0; i < f.length; i += 4) s += f[i] * f[i]; this.level = Math.sqrt(s / (f.length / 4)); if (this.level > 0.012) this.hang = 18; else this.hang--; this.talking = this.hang > 0 && settings.mic && this.active; const go = this.talking && this.enc.state === 'configured' && this.enc.encodeQueueSize <= 8;
    if (settings.mimic) { const l = this.spot.feed(f, go ? this.fed : -1); if (l) { this.lines++; this.net.send({ t: 'line', a: l.from & 65535, b: l.to & 65535, s: l.score, q: l.ask }); } } // a line worth repeating: which packets it was
    if (!go) return; this.fed++; const d = new AudioData({ format: 'f32', sampleRate: this.rate, numberOfFrames: f.length, numberOfChannels: 1, timestamp: this.ts, data: f }); this.ts += (f.length / this.rate) * 1e6; this.enc.encode(d); d.close();
  }
  async receive(slot, data) {
    if (!this.sound.ctx || typeof AudioDecoder === 'undefined') return; if (!this.ready) { this._module(); return; } let p = this.peers[slot];
    if (!p) { const X = this.sound.ctx, node = new AudioWorkletNode(X, 'hr-play', { numberOfInputs: 0, outputChannelCount: [1] }), pan = this.sound.panner(true, 2, 1.1, 24); node.connect(pan); pan.connect(this.sound.voice); p = this.peers[slot] = { node, pan, at: 0, ts: 0 }; if (this.rates?.[slot]) node.port.postMessage({ rate: this.rates[slot] }); p.dec = this._decoder(p); }
    p.at = performance.now(); if (p.dec.state === 'closed') p.dec = this._decoder(p); p.dec.decode(new EncodedAudioChunk({ type: 'key', timestamp: (p.ts += 20000), data }));
  }
  _decoder(p) { const d = new AudioDecoder({ output: (a) => { const f = new Float32Array(a.numberOfFrames); a.copyTo(f, { planeIndex: 0, format: 'f32-planar' }); a.close(); p.node.port.postMessage(f, [f.buffer]); this.decoded++; }, error: () => {} }); d.configure({ codec: 'opus', sampleRate: 48000, numberOfChannels: 1 }); return d; }
  place(slot, pos) { const p = this.peers[slot]; if (p) this.sound.place(p.pan, pos); }
  speaking(slot) { const p = this.peers[slot]; return !!p && performance.now() - p.at < 250; }
  drop(slot) { const p = this.peers[slot]; if (!p) return; p.pan.disconnect(); p.node.disconnect(); if (p.dec.state !== 'closed') p.dec.close(); delete this.peers[slot]; }
}
