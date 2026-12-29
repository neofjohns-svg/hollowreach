import { parentPort, workerData } from 'node:worker_threads'; import fs from 'node:fs'; import zlib from 'node:zlib';
import { bakeMap } from './bake.js'; import { makeTextures } from './textures.js'; import { bakeGorilla } from './gorilla.js'; import { bakeHush } from './hush.js'; import { bakeLatchjaw } from './latchjaw.js'; import { bakeDeadfall } from './deadfall.js'; import { bakeChoir } from './choir.js';
const BODY = { gorilla: bakeGorilla, hush: bakeHush, latchjaw: bakeLatchjaw, deadfall: bakeDeadfall, choir: bakeChoir };
const { id, out } = workerData; const { data, stats } = id === 'textures' ? { data: Buffer.from(makeTextures().buffer), stats: { id } } : BODY[id] ? await BODY[id]() : bakeMap(id);
fs.writeFileSync(`${out}/${id}.bin`, data); const gz = zlib.gzipSync(data, { level: 7 }); fs.writeFileSync(`${out}/${id}.bin.gz`, gz); parentPort.postMessage({ ...stats, kb: Math.round(data.length / 1024), gz: Math.round(gz.length / 1024) });
