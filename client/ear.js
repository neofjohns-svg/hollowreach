// What was just said, roughly: a very small speech recogniser that runs beside the game, inside the headset of whoever is talking. Nothing it hears leaves that headset but what kind of thing it was (shared/sense.js).
// The network is icefall's 3.3M streaming zipformer trained on GigaSpeech (Apache 2.0), see assets/ear. Here: its filterbank, its loop over chunks, and the simplest way to read letters off it.
const HOP = 160, WIN = 400, FFT = 512, BINS = 80, CHUNK = 45, STEP = 32;

/** Any rate down to 16 kHz, through a low-pass. */
export function to16k(x, rate) {
  const k = rate / 16000; if (k === 1) return x; const half = Math.ceil(12 * k), cut = 0.46 / k, out = new Float32Array(Math.floor(x.length / k)); for (let i = 0; i < out.length; i++) { const c = i * k, a = Math.max(0, Math.ceil(c - half)), b = Math.min(x.length - 1, Math.floor(c + half)); let s = 0; for (let j = a; j <= b; j++) { const t = j - c, w = 0.5 + 0.5 * Math.cos((Math.PI * t) / half); s += x[j] * w * (Math.abs(t) < 1e-9 ? 2 * cut : Math.sin(2 * Math.PI * cut * t) / (Math.PI * t)); } out[i] = s; } return out;
}
/** In place; n a power of two. */
export function fft(re, im) {
  const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let l = 2; l <= n; l <<= 1) { const a = (-2 * Math.PI) / l, h = l >> 1; for (let k = 0; k < h; k++) { const c = Math.cos(a * k), s = Math.sin(a * k); for (let i = k; i < n; i += l) { const j = i + h, x = re[j] * c - im[j] * s, y = re[j] * s + im[j] * c; re[j] = re[i] - x; im[j] = im[i] - y; re[i] += x; im[i] += y; } } }
}
const mel = (f) => 1127 * Math.log(1 + f / 700); let bank = null;
const banks = () => { if (bank) return bank; const lo = mel(20), hi = mel(7600), d = (hi - lo) / (BINS + 1), win = Float32Array.from({ length: WIN }, (_, i) => (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (WIN - 1))) ** 0.85), fb = []; for (let b = 0; b < BINS; b++) { const l = lo + b * d, c = l + d, r = c + d, w = []; for (let k = 0; k < FFT / 2; k++) { const m = mel((k * 16000) / FFT); if (m > l && m < r) w.push([k, m <= c ? (m - l) / d : (r - m) / d]); } fb.push(w); } return (bank = { win, fb }); };
/** Log mel filterbank the way Kaldi does it. x: 16 kHz, -1..1. Rows of 80. */
export function fbank(x) {
  const { win, fb } = banks(), n = Math.floor((x.length + HOP / 2) / HOP), out = new Float32Array(n * BINS), re = new Float32Array(FFT), im = new Float32Array(FFT), L = x.length, at = (i) => { while (i < 0 || i >= L) i = i < 0 ? -i - 1 : 2 * L - 1 - i; return x[i]; };
  for (let f = 0; f < n; f++) { const s = Math.round(HOP * (f + 0.5) - WIN / 2); let mean = 0; for (let i = 0; i < WIN; i++) mean += re[i] = at(s + i); mean /= WIN; for (let i = 0; i < WIN; i++) re[i] -= mean; for (let i = WIN - 1; i > 0; i--) re[i] -= 0.97 * re[i - 1]; re[0] -= 0.97 * re[0]; for (let i = 0; i < WIN; i++) re[i] *= win[i]; re.fill(0, WIN); im.fill(0); fft(re, im); for (let b = 0; b < BINS; b++) { let e = 0; for (const [k, w] of fb[b]) e += w * (re[k] * re[k] + im[k] * im[k]); out[f * BINS + b] = Math.log(Math.max(e, 1.1920929e-7)); } } return out;
}

export class Ear {
  /** ort: the runtime; files: { encoder, decoder, joiner: bytes, tokens: text }. */
  static async open(ort, { encoder, decoder, joiner, tokens }) { const E = new Ear(), o = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' }; E.ort = ort; [E.enc, E.dec, E.join] = [await ort.InferenceSession.create(encoder, o), await ort.InferenceSession.create(decoder, o), await ort.InferenceSession.create(joiner, o)]; E.words = tokens.split('\n').filter(Boolean).map((l) => l.slice(0, l.lastIndexOf(' '))); return E; }
  /** The states before anything was heard: nothing but zeros, in the shapes the network asks for. */
  blank() { const { Tensor } = this.ort, LEFT = [64, 32, 16, 8, 16, 32], HEADS = [4, 4, 4, 8, 4, 4], CNN = [15, 15, 7, 7, 7, 15], o = {}, z = (n, d) => { o[n] = new Tensor('float32', new Float32Array(d.reduce((a, b) => a * b)), d); }; for (let i = 0; i < 6; i++) { z(`cached_key_${i}`, [LEFT[i], 1, 32 * HEADS[i]]); z(`cached_nonlin_attn_${i}`, [1, 1, LEFT[i], 96]); z(`cached_val1_${i}`, [LEFT[i], 1, 12 * HEADS[i]]); z(`cached_val2_${i}`, [LEFT[i], 1, 12 * HEADS[i]]); z(`cached_conv1_${i}`, [1, 128, CNN[i]]); z(`cached_conv2_${i}`, [1, 128, CNN[i]]); } z('embed_states', [1, 128, 3, 19]); o.processed_lens = new Tensor('int64', new BigInt64Array(1), [1]); return o; }
  /** x: a stretch of speech at 16 kHz. Gives { text, words: [{ w, a, b, p }] }: what it caught, lower case; for each word the seconds between which its letters were recognised, and how sure of it. */
  async listen(x) {
    const { Tensor } = this.ort, pad = new Float32Array(x.length + 13600); let top = 0; for (const v of x) top = Math.max(top, Math.abs(v)); const g = top > 1e-4 ? Math.min(12, 0.5 / top) : 1; for (let i = 0; i < x.length; i++) pad[i + 4800] = x[i] * g; const F = fbank(pad), n = F.length / BINS; let S = this.blank(), hyp = [0, 0], D = null; const out = []; let frame = 0;
    const look = async () => { D = (await this.dec.run({ y: new Tensor('int64', BigInt64Array.from(hyp.slice(-2), BigInt), [1, 2]) })).decoder_out; }; await look();
    for (let f = 0; f + CHUNK <= n + STEP - 1; f += STEP) {
      const c = new Float32Array(CHUNK * BINS).fill(-15.94); c.set(F.subarray(f * BINS, Math.min(n, f + CHUNK) * BINS)); const r = await this.enc.run({ x: new Tensor('float32', c, [1, CHUNK, BINS]), ...S }), O = r.encoder_out; const next = {}; for (const k in S) next[k] = r[`new_${k}`]; S = next; const T = O.dims[1], W = O.dims[2];
      for (let t = 0; t < T; t++) for (let most = 0; most < 2; most++) { const l = (await this.join.run({ encoder_out: new Tensor('float32', O.data.slice(t * W, (t + 1) * W), [1, W]), decoder_out: D })).logit.data; let b = 0; for (let i = 1; i < l.length; i++) if (l[i] > l[b]) b = i; if (b === 0 || b === 2) break; let sum = 0; for (let i = 0; i < l.length; i++) sum += Math.exp(l[i] - l[b]); out.push([b, (frame + t) * 0.04 - 0.3, 1 / sum]); hyp.push(b); await look(); } frame += T;
    } const W = []; for (const [i, t, p] of out) { const k = this.words[i], w = k.replace('\u2581', '').toLowerCase(); if (k[0] === '\u2581' || !W.length) W.push({ w, a: t, b: t, p }); else { const q = W.at(-1); q.w += w; q.b = t; q.p = Math.min(q.p, p); } } return { text: W.map((q) => q.w).join(' '), words: W };
  }
}
