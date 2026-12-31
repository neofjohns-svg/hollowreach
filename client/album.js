// Words you have said, cut out of what you said, and put together to things you never did. It is your own voice, because it is: nothing here imitates anybody. All of it is kept in this headset, in memory, and only finished sentences out of a fixed list (PLANS) ever leave it.
import { fft } from './ear.js';
export const RATE = 48000; const HOP = 240, MOST = 75, CUTS = 3, ONSET = 0.18; // 5 ms; seconds of speech kept; pieces a sentence may be made of; how long after a word begins its first letter is recognised
/** What it would like to say, by kind (shared/sense.js). A comma is a breath, and the best place for a cut. */
export const PLANS = {
  wait: ['wait, stop', "wait, it's me", "stop, it's me", 'hey, wait', 'no, wait', 'guys, wait', 'stop, wait for me', 'wait for me, please', 'wait, come back', 'come back, please', "please, don't go", "stop, don't go", "hold on, it's me", 'hey, stop', "wait, i'm coming", 'wait, wait for me', 'hey, come back'],
  stay: ['stay there, okay', "stay there, i'm coming", "wait there, i'm coming", 'stop, stay there', "don't move, okay", "stop, don't move", 'wait, stay here', "stay here, it's okay", 'stay right there', 'wait right there'],
  here: ['hey, come here', 'come here, look', 'guys, over here', 'hey, over here', 'come here, please', 'wait, come here', 'look, over here', "come on, i'm here", "i'm over here", 'come here, i found something', "it's okay, come here", 'stop, look at this', 'guys, look at this', 'come with me, please', 'follow me, please', 'follow me, come on'],
  help: ['help me, please', 'guys, help me', 'wait, help me', 'come here, help me', 'come back, i need help', "help, i'm stuck", 'please, i need help', "wait, i'm stuck", 'i need you', 'help me, come here'],
  me: ["no, it's me", "it's okay, it's me", "hey, it's me", "what, it's just me", "it's me, look", "guys, it's me", "relax, it's me", "no, i'm not the mimic", "i'm not the mimic", "what, i'm not the mimic", "yeah, it's me", "no, i'm real"],
  where: ['hey, where are you', 'guys, where are you', 'wait, where are you', 'where are you, i need help', 'okay, where are you', "where are you, i'm here", 'hello, where are you', 'where did you go, guys'],
  near: ['stay with me, okay', 'stay with me, please', 'okay, stay with me', "come on, let's go", "okay, let's go", "it's okay, i'm here", 'there you are', "okay, stay together", "you're okay, come on", 'hey, there you are', 'are you okay'],
  hush: ["stop, it's behind you", "wait, it's behind you", "don't move, it's behind you", "stop, i can hear it", "wait, it's right there", "don't go, it's in there", "no, don't go in there", "stay here, it's in there", 'look, behind you'],
  ok: ["okay, i'm coming", "yeah, i'm coming", "yeah, okay", "okay, wait there", "okay, come here", "yeah, over here", "okay, stay there"],
  hello: ['hello, guys', 'hey, guys', "hello, it's me", "hey, i'm here"],
};
const words = (s) => s.split(/[ ,]+/).filter(Boolean), db = (v) => 20 * Math.log10(v + 1e-5), median = (l) => [...l].sort((a, b) => a - b)[l.length >> 1];
/** How high a stretch of voice is, in Hz, or 0. x at 48 kHz. */
export function height(x) { const N = 2048, re = new Float32Array(2 * N), im = new Float32Array(2 * N), l = []; for (let s = 0; s + N < x.length; s += N / 2) { re.fill(0); im.fill(0); let e = 0; for (let i = 0; i < N; i++) { re[i] = x[s + i]; e += re[i] * re[i]; } if (Math.sqrt(e / N) < 0.01) continue; fft(re, im); for (let i = 0; i < 2 * N; i++) { re[i] = re[i] * re[i] + im[i] * im[i]; im[i] = 0; } fft(re, im); let b = 0, bs = 0.45; for (let k = 75; k < 760; k++) { const v = re[k] / re[0] / (1 - k / N) - 0.0002 * k; if (v > bs && re[k] > re[k - 1] && re[k] >= re[k + 1]) { bs = v; b = k; } } if (b) l.push(RATE / b); } return l.length ? median(l) : 0; }

export class Album {
  constructor() { this.clips = []; this.where = new Map(); this.sec = 0; this.n = 0; this.told = new Set(); }
  /** x: what was said, at 48 kHz; heard: Ear.listen() of it. Finds the quiet places between the words. */
  add(x, heard) {
    const n = Math.floor(x.length / HOP), e = new Float32Array(n); let top = 0; for (let i = 0; i < n; i++) { let s = 0; for (let j = i * HOP; j < (i + 1) * HOP; j++) s += x[j] * x[j]; e[i] = Math.sqrt(s / HOP); } const L = e.map((_, i) => (e[Math.max(0, i - 1)] + e[i] + e[Math.min(n - 1, i + 1)]) / 3); for (const v of L) top = Math.max(top, v); if (top < 0.01 || !heard.words.length) return 0;
    const f = (t) => Math.max(0, Math.min(n - 1, Math.round((t * RATE) / HOP))), low = (a, b) => { let k = f(a); for (let i = k; i <= f(b); i++) if (L[i] < L[k]) k = i; return k; }, W = heard.words, at = []; for (let i = 0; i <= W.length; i++) { // the quietest moment between one word and the next
      const next = i < W.length ? W[i].a - ONSET : 0; let k = i && i < W.length ? low(Math.max(next - 0.09, W[i - 1].b - 0.09), Math.max(next + 0.07, W[i - 1].b - 0.05)) : 0; if (!i) { k = f(W[0].a - 0.12); while (k > 0 && L[k] > 0.05 * top && k > f(W[0].a - 0.4)) k--; } if (i === W.length) { k = f(W[i - 1].b + 0.04); while (k < n - 1 && L[k] > 0.05 * top && k < f(W[i - 1].b + 0.3)) k++; } at.push({ i: k, q: db(L[k] / top) }); }
    const id = this.n++, c = { id, x, top, at, w: W.map((q) => ({ ...q })), hz: height(x), sec: x.length / RATE }; this.clips.push(c); this.sec += c.sec; while (this.sec > MOST && this.clips.length > 1) this.sec -= this.clips.shift().sec; this.index(); return W.length;
  }
  index() { this.where.clear(); for (const c of this.clips) c.w.forEach((q, i) => { if (q.p < 0.55) return; const l = this.where.get(q.w); if (l) l.push([c, i]); else this.where.set(q.w, [[c, i]]); }); }
  /** The best way to say this out of what there is: runs of words from the same clip, cut where it is quiet. Null if it cannot be done well. */
  plan(text) {
    const parts = text.split(',').map((s) => words(s)), W = parts.flat(), breath = new Set(); let k = 0; for (const p of parts) { k += p.length; breath.add(k); } const best = Array(W.length + 1).fill(null); best[0] = { c: 0, runs: [] };
    for (let i = 0; i < W.length; i++) { if (!best[i] || best[i].runs.length >= CUTS) continue; for (const [c, a] of this.where.get(W[i]) || []) for (let n = 1; i + n <= W.length && a + n <= c.w.length; n++) { const q = c.w[a + n - 1]; if (q.w !== W[i + n - 1] || q.p < 0.55) break; const s = c.at[a], t = c.at[a + n], sec = ((t.i - s.i) * HOP) / RATE; if (sec < 0.1 + 0.05 * n || sec > 0.3 + 0.55 * n) continue; const edge = (e, b) => Math.max(0, e.q + 26) * (b ? 0.05 : 0.075), last = best[i].runs.at(-1), hop = last && last.c.hz && c.hz ? Math.abs(12 * Math.log2(c.hz / last.c.hz)) * 0.12 : 0, v = best[i].c + 0.5 + edge(s, breath.has(i) || !i) + edge(t, breath.has(i + n)) + (breath.has(i + n) ? 0 : 0.7) + hop + 0.8 * (1 - Math.min(...c.w.slice(a, a + n).map((z) => z.p))); if (!best[i + n] || v < best[i + n].c) best[i + n] = { c: v, runs: [...best[i].runs, { c, a, n, s: s.i, t: t.i, pause: breath.has(i + n) }] }; } }
    const r = best[W.length]; return r && r.c < 1.25 + 0.75 * r.runs.length ? { text, cost: r.c, runs: r.runs, made: r.runs.length > 1 } : null;
  }
  /** The sound of a plan. */
  say(p) {
    const sound = p.runs.map(({ c, s, t }) => { const x = c.x.slice(s * HOP, t * HOP); let e = 0, m = 0; for (const v of x) { e += v * v; m = Math.max(m, Math.abs(v)); } const g = Math.min(4, 0.11 / Math.sqrt(e / x.length + 1e-9), 0.9 / (m + 1e-6)), f = Math.min(480, x.length >> 2); for (let i = 0; i < x.length; i++) x[i] *= g * Math.min(1, i / f, (x.length - 1 - i) / f); return x; }), gap = p.runs.map((r, i) => (i === p.runs.length - 1 ? 0 : Math.round((r.pause ? 0.1 + 0.16 * Math.random() : 0.015) * RATE))), out = new Float32Array(sound.reduce((s, x, i) => s + x.length + gap[i], 0) + 960); let o = 0; sound.forEach((x, i) => { out.set(x, o); o += x.length + gap[i]; }); return out;
  }
  /** Something new to say, not told before: the kind there is least of, as well as it can be done. have: how many of each kind there are already. */
  next(have = {}) { let best = null; for (const k in PLANS) for (const text of PLANS[k]) { if (this.told.has(text)) continue; const p = this.plan(text); if (!p?.made) continue; const v = p.cost + 0.9 * (have[k] || 0); if (!best || v < best.v) best = { ...p, k, v }; } if (best) this.told.add(best.text); return best; }
}
