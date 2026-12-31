import http from 'node:http'; import https from 'node:https'; import fs from 'node:fs'; import path from 'node:path'; import { randomInt } from 'node:crypto';
import { WebSocketServer } from 'ws';
import { Room } from './room.js'; import { waysIn } from './ways.js'; import { Profiles, isCode } from './profiles.js';
import { RULES, levelFor, hushLevel, randomName } from '../shared/rules.js'; import { VERSION, MSG_POSE, MSG_VOICE, MSG_MADE, decodePose } from '../shared/protocol.js';

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.bin': 'application/octet-stream', '.json': 'application/json', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

class Conn {
  constructor(ws, srv, ip) { this.ws = ws; this.srv = srv; this.ip = ip; this.profile = null; this.member = null; this.room = null; this.tokens = 60; this.bins = 120; this.last = Date.now(); this.alive = true; }
  json(o) { this.raw(JSON.stringify(o)); }
  raw(s) { if (this.ws.readyState === 1) this.ws.send(s); }
  /** droppable: skip stale state for clients whose socket is backed up. */
  bin(b, droppable) { if (this.ws.readyState === 1 && !(this.ws.bufferedAmount > (droppable ? 16000 : 64000))) this.ws.send(b); }
  close(code, why) { try { this.ws.close(code, why); } catch { /* already closed */ } }
  /** Per-connection rate limits. */
  allow(kind) { const n = Date.now(), dt = (n - this.last) / 1000; this.last = n; this.tokens = Math.min(60, this.tokens + dt * 20); this.bins = Math.min(240, this.bins + dt * 150); if (kind === 'json') return --this.tokens >= 0; return --this.bins >= 0; }
}

export function createServer({ dataDir = null, dist = null, tls = null, fast = 0, log = () => {}, maxPerIp = 24, pickMonster = null /* tests only */ } = {}) {
  const srv = { rooms: new Map(), conns: new Set(), profiles: new Profiles(dataDir), stats: { rejected: 0, reasons: {}, grabRejected: 0, ripRejected: 0 }, fast, log, pickMonster, t0: Date.now(), now: () => Date.now() - srv.t0, level: (p) => levelFor(p.xp), hush: (p) => hushLevel(p.hush), report(r) { log('report ' + JSON.stringify(r)); if (dataDir) fs.appendFile(path.join(dataDir, 'reports.jsonl'), JSON.stringify(r) + '\n', () => {}); } };

  if (dist) waysIn(dist);
  let build; try { build = JSON.parse(fs.readFileSync(path.join(dist, 'build.json'), 'utf8')).build; } catch { /* tests run without a client build */ }
  const handler = (req, res) => {
    let p; try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
    if (p === '/healthz') { res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ ok: true, rooms: srv.rooms.size, players: srv.conns.size })); return; }
    if (!dist) { res.writeHead(404).end(); return; }
    if (p === '/' || /^\/[A-Za-z]{5}$/.test(p)) p = '/index.html'; // /ABCDE = room link
    const f = path.normalize(path.join(dist, p)); if (!f.startsWith(path.resolve(dist) + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile() || f.endsWith('.gz')) { res.writeHead(404).end('Not found'); return; }
    const h = { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': /[?&]v=/.test(req.url) ? 'public, max-age=31536000, immutable' : 'no-cache', 'x-content-type-options': 'nosniff', 'permissions-policy': 'xr-spatial-tracking=(self), microphone=(self)', 'referrer-policy': 'no-referrer' };
    const gz = /gzip/.test(req.headers['accept-encoding'] || '') && fs.existsSync(f + '.gz'); if (gz) h['content-encoding'] = 'gzip'; res.writeHead(200, h); fs.createReadStream(gz ? f + '.gz' : f).pipe(res);
  };
  const web = tls ? https.createServer(tls, handler) : http.createServer(handler);
  const wss = new WebSocketServer({ server: web, path: '/ws', maxPayload: 4096, perMessageDeflate: false });

  const code = () => { for (;;) { let c = ''; for (let i = 0; i < 5; i++) c += LETTERS[randomInt(LETTERS.length)]; if (!srv.rooms.has(c)) return c; } };
  const newRoom = (pub) => { const r = new Room(srv, code(), pub); srv.rooms.set(r.code, r); return r; };
  const leave = (c) => { if (c.room) c.room.remove(c.member); };

  const onJson = (c, d) => {
    if (d.t === 'ping') return c.json({ t: 'pong', c: d.c, s: srv.now() });
    if (d.t === 'hello') {
      if (c.profile) return; if (d.v !== VERSION) { c.json({ t: 'err', m: 'The game was updated. Reload the page.', fatal: true }); return c.close(4002, 'version'); }
      const { profile, token } = srv.profiles.login(d.token, d.save); c.profile = profile; c.json({ ...srv.profiles.card(profile), t: 'welcome', b: build, token, s: srv.now() });
      for (const r of srv.rooms.values()) for (const m of r.all) if (m.profile === profile) return r.rejoin(m, c); // resume where they left off
      return;
    }
    if (!c.profile) return;
    switch (d.t) {
      case 'quick': { leave(c); let r = [...srv.rooms.values()].filter((q) => q.public && q.phase !== 'play' && q.phase !== 'results' && q.members.size < RULES.maxPlayers).sort((a, b) => b.members.size - a.members.size)[0]; (r || newRoom(true)).add(c); return; }
      case 'create': leave(c); newRoom(false).add(c); return;
      case 'join': { const k = String(d.code || '').toUpperCase(), r = srv.rooms.get(k); if (++c.joins > 40) return c.close(4004, 'Too many attempts'); if (!r) return c.json({ t: 'err', m: `No room called ${k.replace(/[^A-Z]/g, '').slice(0, 5)}` }); if (r === c.room) return; if (r.members.size >= RULES.maxPlayers) return c.json({ t: 'err', m: 'That room is full' }); leave(c); r.add(c); return; }
      case 'leave': leave(c); c.json({ t: 'left' }); return;
      case 'buy': case 'equip': { const e = srv.profiles[d.t](c.profile, d.kind, d.id) || (d.t === 'buy' ? srv.profiles.equip(c.profile, d.kind, d.id) : null); if (e) c.json({ t: 'err', m: e }); c.json(srv.profiles.card(c.profile)); if (!e && c.room) c.room.sync(); return; }
      case 'code': { const n = srv.now(); if (n > (c.codeAt || 0)) { c.codeAt = n + 60000; c.codeN = 0; } if (++c.codeN > 6) return c.json({ t: 'code', ok: false, wait: Math.ceil((c.codeAt - n) / 1000) }); isCode(d.k).then((ok) => { if (ok) { c.codeN = 0; c.coded = true; } c.json({ t: 'code', ok }); }).catch((e) => srv.log(`code: ${e.message}`)); return; }
      case 'pretend': if (!c.coded) return c.json({ t: 'code', ok: false }); srv.profiles.pretend(c.profile, d.how ?? null); c.json(srv.profiles.card(c.profile)); if (c.room) c.room.sync(); return;
      case 'rename': c.profile.name = randomName(); srv.profiles.dirty = true; c.json(srv.profiles.card(c.profile)); if (c.room) c.room.sync(); return;
      default: if (c.room) c.room.onMessage(c.member, d);
    }
  };

  wss.on('connection', (ws, req) => {
    const ip = (process.env.TRUST_PROXY && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress; const c = new Conn(ws, srv, ip); c.joins = 0;
    if ([...srv.conns].filter((q) => q.ip === ip).length >= maxPerIp) return c.close(4005, 'Too many connections'); srv.conns.add(c); req.socket.setNoDelay(true);
    ws.on('pong', () => { c.alive = true; });
    ws.on('message', (data, isBinary) => {
      c.alive = true;
      if (isBinary) {
        if (!c.member || !c.allow('bin') || data.length < 4) return;
        if (data[0] === MSG_POSE) { const p = decodePose(new DataView(data.buffer, data.byteOffset, data.length)); if (p) c.room.onPose(c.member, p); } else if (data[0] === MSG_VOICE && data.length < 700) c.room.onVoice(c.member, data); else if (data[0] === MSG_MADE) c.room.onMade(c.member, data);
        return;
      }
      if (!c.allow('json')) return; let d; try { d = JSON.parse(data.toString()); } catch { return; }
      if (d && typeof d === 'object' && typeof d.t === 'string') onJson(c, d);
    });
    ws.on('close', () => { srv.conns.delete(c); if (c.room && c.member) c.room.drop(c.member); }); ws.on('error', () => {});
  });

  let last = performance.now(); const loop = setInterval(() => { const n = performance.now(), dt = Math.min(0.25, (n - last) / 1000); last = n; for (const r of [...srv.rooms.values()]) r.tick(dt); }, 1000 / 30);
  const beat = setInterval(() => { for (const c of srv.conns) { if (!c.alive) { c.ws.terminate(); continue; } c.alive = false; c.ws.ping(); } }, 8000);
  srv.web = web; srv.listen = (port) => new Promise((r) => web.listen(port, () => r(web.address().port)));
  srv.stop = () => { clearInterval(loop); clearInterval(beat); srv.profiles.close(); for (const c of srv.conns) c.ws.terminate(); wss.close(); web.close(); };
  return srv;
}
