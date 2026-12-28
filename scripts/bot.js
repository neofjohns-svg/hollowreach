// Fill a room with bots so one person can test a full round:  npm run bot -- ROOMCODE [count] [url]
// Bots play runner objectives, or hunt if picked as the monster. For development only.
import { Bot, getMap } from './botlib.js'; import { dist } from '../shared/math.js'; import { RULES } from '../shared/rules.js';
const [code, n = '1', url = 'ws://localhost:8080/ws'] = process.argv.slice(2); if (!code) { console.log('Usage: npm run bot -- ROOMCODE [count] [ws://localhost:8080/ws | wss://localhost:8443/ws]'); process.exit(1); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function play(i) {
  const b = await new Bot(url, { insecure: /localhost|127\.0\.0\.1/.test(url) }).connect(); b.send({ t: 'join', code }); await b.until((q) => q.room || q.err, 5000, 'join'); if (!b.room) { console.log(b.err); process.exit(1); } console.log(`Bot ${i + 1} joined ${code} as ${b.profile.name}`);
  for (;;) {
    await sleep(150); if (b.closed) { console.log(`Bot ${i + 1} disconnected`); return; } const R = b.room; if (!R) continue; if (R.phase === 'lobby' && !b.me?.ready) { b.send({ t: 'ready', v: true }); b.job = null; await sleep(500); continue; } if (R.phase !== 'play' || b.map === 'gym') continue;
    if (b.role === 'monster') { // deliberately beatable: slower than a good climber
      b.speed = 3.6; if (b.srvT < R.huntAt) continue; const prey = R.players.filter((p) => p.role === 'runner' && p.alive && b.peers[p.slot]).map((p) => ({ s: p.slot, p: b.peers[p.slot].body.head.p })).sort((x, y) => dist(x.p, b.pos) - dist(y.p, b.pos))[0]; if (!prey) { if (!b.path.length) { const S = getMap(b.map).relays; b.goto(S[Math.floor(Math.random() * S.length)]); } continue; }
      if (dist(prey.p, b.pos) < 1.35) { b.handsAt = prey.p; await sleep(120); b.send({ t: 'tag', slot: prey.s, time: b.srvT }); await sleep(RULES.tagCooldown * 1000); b.handsAt = null; } else if (!b.next || Date.now() > b.next) { b.next = Date.now() + 900; b.goto(prey.p); }
    } else if (b.role === 'runner' && b.obj) { b.speed = 3.4; const M = getMap(b.map), O = b.obj, my = O.cells.find((c) => c.by === R.you); let t = O.open >= 0 ? { k: 'x', p: M.exits[O.open] } : my ? { k: 'd' + my.i, p: M.exits[i % M.exits.length] } : null; if (!t) { const c = O.cells.filter((c) => c.s === 'home' || c.s === 'drop'), r = O.relays.filter((r) => r.p < 1), all = [...r.map((r) => ({ k: 'r' + r.i, p: { ...M.relays[r.i], y: M.relays[r.i].y + 0.3 }, relay: M.relays[r.i] })), ...c.map((c) => ({ k: 'c' + c.i, p: c.pos }))]; t = all.find((q) => q.k === b.job) || all[i % Math.max(1, all.length)]; } if (!t) continue; if (b.job !== t.k) { b.job = t.k; b.handsAt = null; b.goto(t.p); } b.handsAt = t.relay && dist(b.pos, t.relay) < 1 ? t.relay : null; if (!b.path.length && dist(b.pos, t.p) > 1) b.goto(t.p); }
  }
}
for (let i = 0; i < Math.min(9, Number(n) || 1); i++) play(i).catch((e) => { console.error(e.message); process.exit(1); });
