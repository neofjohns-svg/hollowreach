// Runs beside the game, on a thread of its own: listens to what its owner says, tells what kind of thing it was, and, if they have said yes to that, makes up new sentences out of their words. Sound goes in; kinds, and finished sentences, come out.
import * as ort from 'onnxruntime-web/wasm'; import { Ear, to16k } from './ear.js'; import { Album, RATE } from './album.js'; import { sense } from '../shared/sense.js';
let slow = 0; // how many seconds it takes to hear one second: a small headset has better things to do than to make up sentences while its owner is still talking
let ear = null, album = new Album(), make = false, busy = false, have = {}, made = 0; const jobs = [], EACH = 6, MOST = 48;
const to48k = (x, rate) => { if (rate === RATE) return x; const n = Math.floor((x.length * RATE) / rate), o = new Float32Array(n); for (let i = 0; i < n; i++) { const p = (i * rate) / RATE, k = p | 0; o[i] = x[k] + ((x[k + 1] ?? x[k]) - x[k]) * (p - k); } return o; };
/** Words wrong between what it should be and what was heard. */
export const wrong = (a, b) => { a = a.split(' '); b = b.split(' '); let d = Array.from({ length: b.length + 1 }, (_, i) => i); a.forEach((x, i) => { const p = [...d]; d[0] = i + 1; b.forEach((y, j) => { d[j + 1] = Math.min(p[j + 1] + 1, d[j] + 1, p[j] + (x === y ? 0 : 1)); }); }); return d[b.length]; };
/** Would anybody understand it? The ear is asked: every word, or all but one if it still means the same. */
export const clear = (p, text) => { const w = p.text.replace(/,/g, ''), e = wrong(w, text); return e === 0 || (e === 1 && w.split(' ').length > 2 && sense(text).k === p.k); };
/** One try at something new to say. False when there is nothing left to try just now. */
async function invent() {
  if (!make || made >= MOST) return false; const full = Object.fromEntries(Object.entries(have).map(([k, n]) => [k, n >= EACH ? 99 : n])), p = album.next(full); if (!p) return false; if ((have[p.k] || 0) >= EACH) { album.told.delete(p.text); return false; }
  const x = album.say(p); if (!clear(p, (await ear.listen(to16k(x, RATE))).text)) return true; (album.done ??= new Set()).add(p.text); have[p.k] = (have[p.k] || 0) + 1; made++; postMessage({ made: { k: p.k, x } }, [x.buffer]); return true;
}
/** While nobody is talking it goes on thinking about what else could be said, a sentence at a time, and on a small headset with long breaks. */
let mulling = 0; const mull = () => { clearTimeout(mulling); if (make && ear) mulling = setTimeout(async () => { if (busy || jobs.length) return mull(); busy = true; let more = false; try { more = await invent(); } catch (e) { postMessage({ fail: String(e?.message || e) }); } busy = false; if (jobs.length) work(); else if (more) mull(); }, slow > 0.6 ? 2600 : 350); };
/** The last few words of a long story are what somebody would answer. */
const gist = (w) => { const all = sense(w.map((q) => q.w).join(' ')).k; return all || w.length < 7 ? all : sense(w.slice(-6).map((q) => q.w).join(' ')).k; };
async function work() {
  if (busy || !ear) return; busy = true; try { while (jobs.length) { const j = jobs.shift(), t = performance.now(), x = to48k(j.x, j.rate), r = await ear.listen(to16k(x, RATE)), W = r.words, S = j.line; slow += ((performance.now() - t) / 10 / (x.length / RATE) / 100 - slow) * 0.3; if (make) album.add(x, r); postMessage({ id: j.id, k: gist(W), l: S ? sense(W.filter((q) => q.a >= S[0] - 0.25 && q.b <= S[1] + 0.25).map((q) => q.w).join(' ')).k : undefined, n: W.length, text: r.text, slow }); } } catch (e) { postMessage({ fail: String(e?.message || e) }); } busy = false; if (jobs.length) work(); else mull();
}
if (typeof WorkerGlobalScope !== 'undefined') onmessage = async ({ data: d }) => {
  if (d.open) { try { const get = async (n) => { const r = await fetch(`${d.open}/${n}`); if (!r.ok) throw new Error(`${n}: ${r.status}`); return r; }, [w, e, c, j, t] = await Promise.all([get('run.wasm?v=1').then((r) => r.arrayBuffer()), ...['encoder.onnx?v=1', 'decoder.onnx?v=1', 'joiner.onnx?v=1'].map((n) => get(n).then(async (r) => new Uint8Array(await r.arrayBuffer()))), get('tokens.txt?v=1').then((r) => r.text())]); ort.env.wasm.numThreads = 1; ort.env.wasm.proxy = false; ort.env.wasm.wasmPaths = { mjs: `${d.open}/run.mjs?v=1` }; ort.env.wasm.wasmBinary = w; ort.env.logLevel = 'error'; ear = await Ear.open(ort, { encoder: e, decoder: c, joiner: j, tokens: t }); postMessage({ open: true }); work(); } catch (e) { postMessage({ fail: String(e?.message || e), open: false }); } return; }
  if (d.make !== undefined) { make = d.make; if (!make) { album = new Album(); have = {}; made = 0; } return; } // no longer allowed: every word is forgotten
  if (d.x) { while (jobs.length > 1) postMessage({ drop: jobs.shift().id }); /* behind: what was said a while ago needs no answer any more */ jobs.push(d); work(); }
};
