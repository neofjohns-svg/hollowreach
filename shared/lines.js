// What is worth repeating? Listens to somebody's own microphone, on their own headset, and says which stretches of it would pass for them later: a whole phrase, clearly spoken, neither shouted nor cut off.
// It goes by how speech sounds, not by what is said: it knows no words. The mimic (server/mimic.js) says these lines.
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, median = (l) => { const s = [...l].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
/** Frames are 20 ms. PAUSE: a gap between phrases; OVER: they have finished speaking. */
export const PAUSE = 9, OVER = 20, SHORT = 0.38, LONG = 3.5, GOOD = 0.12;
const RATE = 8000, HOP = 160, WIN = 240, LO = 13, HI = 114; // pitch between 70 and 615 Hz: children, too

export class LineSpotter {
  constructor(rate = 48000) { this.step = Math.round(rate / RATE); this.hist = new Float32Array(WIN + HI); this.floor = 0.004; this.usual = 0; this.n = 0; this.f = []; this.idle = 99; this.parts = []; this.open = -1; }
  /** One frame of sound, and its number among those that were sent, or -1. Now and then gives { from, to, score, ask, len }: numbers of the first and last frame, how good 0..1, whether it sounds like a question, and seconds. */
  feed(x, sent = -1) {
    const k = this.step, H = this.hist, m = Math.min(HOP, Math.floor(x.length / k)); H.copyWithin(0, m); let s = 0, top = 0, z = 0, was = 0; for (let i = 0; i < m; i++) { let v = 0; for (let j = 0; j < k; j++) { const q = x[i * k + j]; v += q; if (Math.abs(q) > top) top = Math.abs(q); } v /= k; H[H.length - m + i] = v; s += v * v; if (v * was < 0) z++; was = v; } const rms = Math.sqrt(s / m);
    this.floor = Math.max(0.0008, rms < this.floor ? this.floor + (rms - this.floor) * 0.25 : this.floor * 1.0025); const on = rms > Math.max(0.007, this.floor * 2.6), [hz, sure] = on ? this.pitch() : [0, 0];
    this.f.push({ rms, top, z: z / m, hz, sure, sent, on }); this.n++; const i = this.f.length - 1;
    if (on) { if (this.open < 0) this.open = Math.max(0, i - 1); this.idle = 0; return null; } this.idle++;
    if (this.open >= 0 && this.idle === PAUSE) { const end = i - PAUSE; if (end - this.open >= 3) this.parts.push([this.open, Math.min(i, end + 4)]); this.open = -1; }
    if (this.idle < OVER) return null; let out = null; if (this.parts.length) { out = this.choose(); this.parts = []; } if (this.f.length > 60) this.f.splice(0, this.f.length - 4); return out;
  }
  /** Fundamental of the last 30 ms by autocorrelation: [Hz, how sure 0..1]. */
  pitch() { const H = this.hist, o = H.length - WIN; let e0 = 0; for (let i = 0; i < WIN; i++) e0 += H[o + i] ** 2; if (e0 < 1e-7) return [0, 0]; let best = 0, at = 0; const R = (this.R ??= new Float32Array(HI + 1)); for (let l = LO; l <= HI; l++) { let s = 0, e = 0; for (let i = 0; i < WIN; i += 2) { const a = H[o + i], b = H[o + i - l]; s += a * b; e += b * b; } R[l] = (4 * s) / (e0 + 2 * e + 1e-9); if (R[l] > best) { best = R[l]; at = l; } } for (let l = LO + 1; l < at; l++) if (R[l] > best * 0.9 && R[l] >= R[l - 1] && R[l] >= R[l + 1]) { at = l; break; } return at ? [RATE / at, Math.min(1, best)] : [0, 0]; } // the shortest period that will do, or it lands an octave low
  /** Of everything said in one breath: the best run of whole phrases. */
  choose() {
    const P = this.parts.flatMap((p) => ((p[1] - p[0]) * 0.02 > LONG ? this.breathe(...p) : [p])); let best = null; for (let a = 0; a < P.length; a++) for (let b = a; b < P.length; b++) { const [from, to] = [P[a][0], P[b][1]], len = (to - from) * 0.02; if (len > LONG) break; const cut = (a > 0) + (b < P.length - 1), r = this.judge(from, to), score = r.score * (1 - 0.22 * cut); if (!best || score > best.score) best = { ...r, score, a: from, b: to, len }; } if (!best) return null;
    if (best.loud) this.usual = this.usual ? this.usual * 0.8 + best.loud * 0.2 : best.loud; const from = this.f.slice(best.a, best.b + 1).find((q) => q.sent >= 0)?.sent, to = this.f.slice(best.a, best.b + 1).findLast((q) => q.sent >= 0)?.sent;
    this.last = best; return best.score >= GOOD && from !== undefined && to - from > (SHORT / 0.02) * 0.8 ? { from, to, score: +best.score.toFixed(3), ask: best.ask, len: +best.len.toFixed(2) } : null;
  }
  /** Somebody who will not stop: cut where they so much as draw breath. */
  breathe(a, b) { const out = []; let from = a, off = 0; for (let i = a; i <= b; i++) { if (!this.f[i].on) { off++; continue; } if (off >= 3) { if (i - off - from > 8) out.push([from, i - off + 1]); from = Math.max(a, i - 1); } off = 0; } if (b - from > 8) out.push([from, b]); return out; }
  judge(a, b) {
    const f = this.f.slice(a, b + 1), len = f.length * 0.02, on = f.filter((q) => q.on), dB = f.map((q) => 20 * Math.log10(q.rms + 1e-5)), e = dB.map((_, i) => (dB[Math.max(0, i - 1)] + dB[i] + dB[Math.min(dB.length - 1, i + 1)]) / 3); if (on.length < 6) return { score: 0 };
    let beats = 0, low = -99, high = -99, up = true; for (const v of e) { if (up) { if (v > high) high = v; else if (v < high - 2.2) { if (high > Math.max(...e) - 22) beats++; up = false; low = v; } } else if (v < low) low = v; else if (v > low + 2.2) { up = true; high = v; } } if (up && high > Math.max(...e) - 22) beats++; // syllables, near enough
    const sung = on.filter((q) => q.sure > 0.6), voiced = sung.length / on.length, notes = sung.map((q) => 12 * Math.log2(q.hz / 100)), mid = median(notes), near = notes.filter((v) => Math.abs(v - mid) < 9), move = Math.sqrt(near.reduce((s, v) => s + (v - mid) ** 2, 0) / (near.length || 1)), wild = 1 - near.length / (notes.length || 1);
    let still = 0, run = 0; for (let i = 1; i < on.length; i++) { run = on[i].sure > 0.6 && Math.abs(12 * Math.log2(on[i].hz / (on[i - 1].hz || 1))) < 0.12 ? run + 1 : 0; still = Math.max(still, run); } // a held note: humming, a machine, a beep
    const l = on.map((q) => q.rms).sort((p, q) => p - q), loud = l[Math.floor(l.length * 0.85)], clip = on.filter((q) => q.top > 0.985).length / on.length, zs = on.map((q) => q.z), hiss = zs.reduce((s, v) => s + v, 0) / zs.length, tail = notes.slice(-7), before = notes.slice(-26, -7), rise = tail.length > 4 && before.length > 5 ? tail.slice(-4).reduce((s, v) => s + v, 0) / 4 - median(before) : 0;
    const S = { len: smooth(0.3, 0.7, len) * (1 - 0.3 * smooth(1.5, 0.7, len)) * (1 - 0.8 * smooth(2.4, 3.6, len)), beat: beats < 2 ? 0.25 : smooth(1.2, 2.6, beats / len) * (1 - smooth(8.5, 12, beats / len)), voice: smooth(0.22, 0.46, voiced), tune: smooth(0.25, 0.8, move) * (1 - smooth(0.25, 0.6, wild)), still: 1 - smooth(14, 30, still), clear: smooth(2.6, 7, loud / this.floor) * (1 - smooth(0.02, 0.1, clip)), calm: (1 - 0.85 * smooth(1.7, 2.8, this.usual ? loud / this.usual : 1)) * (1 - 0.75 * smooth(0.36, 0.5, loud)), hiss: 1 - smooth(0.36, 0.5, hiss), high: 1 - smooth(28.5, 31, mid) };
    return { score: Object.values(S).reduce((p, v) => p * v, 1), ask: rise > -1 && before.length > 5, loud, S, beats, voiced, move, rise };
  }
}
