// Runs beside the game, on a thread of its own: listens to what its owner says, tells what kind of thing it was, and, if they have said yes to that, makes up new sentences out of their words. Sound goes in; kinds, and finished sentences, come out.
import * as ort from 'onnxruntime-web/wasm'; import { Ear, to16k } from './ear.js'; import { Album, RATE } from './album.js'; import { sense } from '../shared/sense.js';
let ear = null, album = new Album(), make = false, busy = false, have = {}, made = 0; const jobs = [], EACH = 3, MOST = 14, TRIES = 5;
const to48k = (x, rate) => { if (rate === RATE) return x; const n = Math.floor((x.length * RATE) / rate), o = new Float32Array(n); for (let i = 0; i < n; i++) { const p = (i * rate) / RATE, k = p | 0; o[i] = x[k] + ((x[k + 1] ?? x[k]) - x[k]) * (p - k); } return o; };
/** Words wrong between what it should be and what was heard. */
export const wrong = (a, b) => { a = a.split(' '); b = b.split(' '); let d = Array.from({ length: b.length + 1 }, (_, i) => i); a.forEach((x, i) => { const p = [...d]; d[0] = i + 1; b.forEach((y, j) => { d[j + 1] = Math.min(p[j + 1] + 1, d[j] + 1, p[j] + (x === y ? 0 : 1)); }); }); return d[b.length]; };
/** Would anybody understand it? The ear is asked: every word, or all but one if it still means the same. */
export const clear = (p, text) => { const w = p.text.replace(/,/g, ''), e = wrong(w, text); return e === 0 || (e === 1 && w.split(' ').length > 2 && sense(text).k === p.k); };
async function invent() {
  for (let i = 0; i < TRIES && make && made < MOST && !jobs.length; i++) { const full = Object.fromEntries(Object.entries(have).map(([k, n]) => [k, n >= EACH ? 99 : n])), p = album.next(full); if (!p) return; if ((have[p.k] || 0) >= EACH) { album.told.delete(p.text); return; } const x = album.say(p); if (!clear(p, (await ear.listen(to16k(x, RATE))).text)) continue; have[p.k] = (have[p.k] || 0) + 1; made++; postMessage({ made: { k: p.k, x } }, [x.buffer]); }
}
async function work() {
  if (busy || !ear) return; busy = true; try { while (jobs.length) { const j = jobs.shift(), x = to48k(j.x, j.rate), r = await ear.listen(to16k(x, RATE)), s = sense(r.text); if (j.whole && make) album.add(x, r); postMessage({ id: j.id, k: s.k, n: r.words.length, ...(j.tell ? { text: r.text } : null) }); if (!jobs.length && j.whole) await invent(); } } catch (e) { postMessage({ fail: String(e?.message || e) }); } busy = false; if (jobs.length) work();
}
if (typeof WorkerGlobalScope !== 'undefined') onmessage = async ({ data: d }) => {
  if (d.open) { try { const get = async (n) => { const r = await fetch(`${d.open}/${n}`); if (!r.ok) throw new Error(`${n}: ${r.status}`); return r; }, [w, e, c, j, t] = await Promise.all([get('run.wasm?v=1').then((r) => r.arrayBuffer()), ...['encoder.onnx?v=1', 'decoder.onnx?v=1', 'joiner.onnx?v=1'].map((n) => get(n).then(async (r) => new Uint8Array(await r.arrayBuffer()))), get('tokens.txt?v=1').then((r) => r.text())]); ort.env.wasm.numThreads = 1; ort.env.wasm.proxy = false; ort.env.wasm.wasmPaths = { mjs: `${d.open}/run.mjs?v=1` }; ort.env.wasm.wasmBinary = w; ort.env.logLevel = 'error'; ear = await Ear.open(ort, { encoder: e, decoder: c, joiner: j, tokens: t }); postMessage({ open: true }); work(); } catch (e) { postMessage({ fail: String(e?.message || e), open: false }); } return; }
  if (d.make !== undefined) { make = d.make; if (!make) { album = new Album(); have = {}; made = 0; } return; } // no longer allowed: every word is forgotten
  if (d.x) { while (jobs.length > 3) { const i = jobs.findIndex((q) => q.whole); if (i < 0) break; postMessage({ id: jobs[i].id, k: null, n: 0 }); jobs.splice(i, 1); } jobs.push(d); work(); }
};
