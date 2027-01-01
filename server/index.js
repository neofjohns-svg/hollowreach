import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { createServer } from './server.js'; import { selfSigned, lanIPs } from './cert.js'; import { MAP_IDS, BIG_IDS, slimMaps, staticWorld } from '../shared/maps/index.js'; slimMaps();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), dist = path.join(root, 'dist'), dataDir = process.env.DATA_DIR || path.join(root, 'data');
if (!fs.existsSync(path.join(dist, 'index.html'))) { console.error('Run "npm run build" first.'); process.exit(1); }
const secure = process.argv.includes('--https'), port = Number(process.env.PORT) || (secure ? 8443 : 8080); let tls = null;
if (secure) { // keep one certificate so the headset only has to accept it once
  const f = path.join(dataDir, 'lan-cert.json'); fs.mkdirSync(dataDir, { recursive: true });
  if (!fs.existsSync(f)) fs.writeFileSync(f, JSON.stringify(selfSigned()), { mode: 0o600 }); tls = JSON.parse(fs.readFileSync(f, 'utf8'));
}
const srv = createServer({ dist, dataDir, tls, log: (m) => console.log(new Date().toISOString(), m) });
await srv.listen(port); const s = secure ? 'https' : 'http'; console.log(`HUSH is running:\n  ${s}://localhost:${port}`);
[...MAP_IDS, ...BIG_IDS].forEach((id, i) => setTimeout(() => staticWorld(id), 3000 + i * 4000)); // have every map ready before someone's round needs it, one at a time so the page still answers
if (secure) for (const ip of lanIPs()) console.log(`  ${s}://${ip}:${port}   <- open this in the headset's browser`);
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { srv.stop(); process.exit(0); });
