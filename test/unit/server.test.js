import { test, describe, after } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import https from 'node:https';
import { createServer } from '../../server/server.js'; import { selfSigned } from '../../server/cert.js'; import { Bot, getMap } from '../../scripts/botlib.js'; import { Profiles } from '../../server/profiles.js';
import { encodePose, decodePose, encodeSnap, decodeSnap, packQuat, unpackQuat, F_LIGHT, F_GHOST, F_BOOST, F_CARRY, F_TEAR } from '../../shared/protocol.js'; import { dailyChallenges, levelFor, xpForLevel, RULES, PULL, gripPart, strained, wring, twistOf } from '../../shared/rules.js'; import { dist } from '../../shared/math.js';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const servers = [], up = async (o = {}) => { const s = createServer({ fast: 0.04, ...o }); servers.push(s); const p = await s.listen(0); s.url = `ws://127.0.0.1:${p}/ws`; return s; };
const lobby = async (s, n) => { const b = await Promise.all(Array.from({ length: n }, () => new Bot(s.url).connect())); b[0].send({ t: 'create' }); await b[0].until((q) => q.room); for (const x of b.slice(1)) x.send({ t: 'join', code: b[0].room.code }); await Promise.all(b.map((x) => x.until((q) => q.room?.players.length === n))); return b; };
const start = async (b, map) => { for (const x of b) { if (map) x.send({ t: 'vote', map }); x.send({ t: 'ready', v: true }); } await Promise.all(b.map((x) => x.until((q) => q.room.phase === 'play' && q.map !== 'gym'))); const mon = b.find((x) => x.role === 'monster'); return { mon, runners: b.filter((x) => x !== mon) }; };

// Every test owns its server and mostly waits on game time, so they run side by side.
describe('server', { concurrency: true }, () => {
after(() => { for (const s of servers) s.stop(); setTimeout(() => process.exit(), 500).unref(); }); // a failed test must not hang the run
test('pose and snapshot encoding round-trips within a centimetre / a degree', () => {
  const q = { x: 0.5, y: -0.5, z: 0.1, w: Math.sqrt(1 - 0.51) }, u = unpackQuat(packQuat(q)); const d = Math.abs(q.x * u.x + q.y * u.y + q.z * u.z + q.w * u.w); assert.ok(d > 0.9999);
  const body = { head: { p: { x: -40.123, y: 3.2, z: 77.7 }, q }, hands: [{ p: { x: 1, y: 2, z: 3 }, q }, { p: { x: -1, y: -2, z: -3 }, q }] };
  const p = decodePose(new DataView(encodePose(7, 3, 123456, body))); assert.equal(p.epoch, 7); assert.ok(dist(p.body.head.p, body.head.p) < 0.005);
  const s = decodeSnap(new DataView(encodeSnap(99, 5, [{ slot: 9, flags: 1, body }, { slot: 2, flags: 0, body }]))); assert.equal(s.list[0].slot, 9); assert.equal(s.doors, 5); assert.ok(dist(s.list[1].body.hands[1].p, body.hands[1].p) < 0.005);
});
test('lobbies: public matchmaking groups, codes join, 11th player refused, spares start new lobby', async () => {
  const s = await up(); const b = await Promise.all(Array.from({ length: 11 }, () => new Bot(s.url).connect()));
  for (const x of b) { x.send({ t: 'quick' }); await x.until((q) => q.room); }
  assert.equal(new Set(b.slice(0, 10).map((x) => x.room.code)).size, 1); assert.notEqual(b[10].room.code, b[0].room.code);
  b[10].send({ t: 'join', code: b[0].room.code }); await b[10].until((q) => q.err); assert.match(b[10].err, /full/); b[10].err = null; b[10].send({ t: 'join', code: 'zzzzz' }); await b[10].until((q) => q.err); assert.match(b[10].err, /No room/);
  await b[0].until((q) => Object.keys(q.peers).length === 9, 4000, 'sees 9 peers'); b.forEach((x) => x.close()); s.stop();
});
test('full round: objectives, gate, escape, rewards, back to lobby', async (t) => {
  const s = await up(), b = await lobby(s, 3), { mon, runners: [a, c] } = await start(b, 'lab'), M = getMap('lab');
  assert.equal(b.filter((x) => x.role === 'monster').length, 1); await a.until((q) => q.obj);
  a.speed = c.speed = 8; assert.equal(a.obj.relays.length, 3); assert.equal(a.obj.cells.length, 1);
  await Promise.all([a, c].map(async (w, k) => { for (const [j, r] of a.obj.relays.entries()) if (j % 2 === k) { const P = M.relays[r.i]; assert.ok(w.goto({ ...P, y: P.y + 0.3 }), 'path'); await w.until((q) => !q.path.length, 90000, 'walk'); w.handsAt = P; await w.until((q) => q.obj.relays.find((z) => z.i === r.i).p >= 1, 9000, 'relay'); w.handsAt = null; } }));
  const cell = M.cells[a.obj.cells[0].i]; assert.ok(c.goto(cell)); await c.until((q) => q.obj.cells[0].s === 'carry', 90000, 'cell').catch((e) => { throw new Error(`${e.message}: state ${JSON.stringify(c.obj.cells[0])} at ${JSON.stringify(c.pos)} path ${c.path.length} role ${c.role} corrections a ${a.corrections} c ${c.corrections} phase ${c.room.phase}`); }); assert.equal(c.obj.open, -1);
  assert.ok(c.goto(M.exits[0])); await c.until((q) => q.obj.open >= 0, 90000, `gate opens (corrections ${[...a.corrections, ...c.corrections]})`); for (const w of [a, c]) assert.ok(w.goto(M.exits[w.obj.open]));
  await a.until((q) => q.ev.some((e) => e.e === 'end'), 90000, 'end'); const e = a.ev.find((q) => q.e === 'end'); assert.equal(e.won, 'runners'); assert.equal(e.rows.filter((r) => r.escaped).length, 2);
  await a.until((q) => q.reward && q.profile.xp > 0); assert.equal(a.profile.stats.escapes, 1); assert.equal(a.profile.stats.wins, 1); await a.until((q) => q.room.phase === 'lobby' && q.map === 'gym');
  t.diagnostic(`corrections while walking legitimate routes: ${b.map((x) => x.corrections.length)}`); assert.deepEqual([...a.corrections, ...c.corrections].filter((w) => w !== 'door'), []); // at this sprint a bot can outrun an opening door
  b.forEach((x) => x.close()); s.stop();
});
/** Walk the monster up to a runner until they are in arm's reach. */
const hunt = async (mon, r) => { mon.speed = 5; for (let k = 0; k < 1500 && dist(mon.pos, r.pos) > 1.3; k++) { if (!mon.path.length || k % 20 === 0) mon.goto(r.pos); await sleep(50); } mon.path = []; assert.ok(dist(mon.pos, r.pos) < 1.4, 'caught up'); };
test('the Hush: grabs in reach only, a held runner hangs from its hand, tearing the head off kills, last death ends the round', async () => {
  const s = await up(), b = await lobby(s, 3), { mon, runners: [a, c] } = await start(b, 'mall'); await mon.until((q) => q.srvT > q.room.huntAt + 100 && a.snap && q.snap);
  mon.send({ t: 'grab', slot: a.room.you, hand: 0, time: mon.srvT }); await mon.until(() => s.stats.grabRejected === 1, 8000, 'far grab refused'); mon.send({ t: 'rip' }); await sleep(100); assert.equal(a.role, 'runner');
  await hunt(mon, a); mon.handsAt = { ...a.pos }; await sleep(150); mon.send({ t: 'grab', slot: a.room.you, hand: 1, time: mon.srvT }); await a.until((q) => q.me?.held); assert.deepEqual(a.me.held, { by: mon.room.you, hand: 1 });
  mon.handsAt = [{ x: mon.pos.x, y: mon.pos.y, z: mon.pos.z }, { x: mon.pos.x, y: mon.pos.y + 0.2, z: mon.pos.z }]; await sleep(200); const hang = c.peers[a.room.you] || mon.peers[a.room.you]; assert.ok(dist(hang.body.head.p, { ...mon.pos, y: mon.pos.y + 0.4 }) < 0.05, 'hangs from the hand, not where its own client says'); assert.equal(a.corrections.length, 0);
  mon.send({ t: 'rip' }); await mon.until(() => s.stats.ripRejected === 1, 4000, 'hands together: nothing torn'); assert.equal(a.role, 'runner');
  mon.send({ t: 'drop', vel: { x: 0, y: 3, z: 0 } }); await a.until((q) => q.corrections.includes('freed') && !q.me.held); assert.equal(a.role, 'runner'); await sleep(900);
  await hunt(mon, a); assert.ok(await mon.kill(a.room.you, () => a.pos)); await a.until((q) => q.role === 'ghost'); assert.ok(!mon.ev.some((e) => e.e === 'end'), 'one is still alive'); await c.until((q) => !(a.room.you in q.peers), 8000, 'ghosts are invisible to the living'); await a.until((q) => c.room.you in q.peers, 8000, 'spectators see players');
  await sleep(800); await hunt(mon, c); let tore = 0; const eye = setInterval(() => { if (a.peers[mon.room.you]?.flags & 64) tore++; }, 15); assert.equal(a.peers[mon.room.you].flags & 64, 0); assert.ok(await mon.kill(c.room.you, () => c.pos)); clearInterval(eye); assert.ok(tore > 5, 'others see the pull'); await mon.until((q) => q.ev.some((e) => e.e === 'end')); const end = mon.ev.find((e) => e.e === 'end'); assert.equal(end.won, 'monster'); assert.equal(end.why, 'snuffed'); await mon.until((q) => q.profile.stats.tags === 2); b.forEach((x) => x.close()); s.stop();
});
test('the Hush: an arm does not kill but nobody short of one gets away; halves and broken necks do; every claim is checked', async () => {
  const s = await up(), b = await lobby(s, 6), { mon, runners } = await start(b, 'mall'), R = [...s.rooms.values()][0], me = (q) => R.members.get(q.room.you), last = (q, e) => mon.ev.filter((z) => z.e === e && z.slot === q.room.you).at(-1); await mon.until((q) => q.srvT > q.room.huntAt + 100 && q.snap);
  const grab = async (r) => { mon.handsAt = null; await sleep(170); await hunt(mon, r); mon.handsAt = { ...r.pos }; await sleep(150); mon.send({ t: 'grab', slot: r.room.you, hand: 0, time: mon.srvT }); await r.until((q) => q.me?.held); await sleep(500); }, [a, c, d, e, f] = runners;
  await grab(a); const no = async (m, why) => { const n = s.stats.ripRejected; mon.send(m); await mon.until(() => s.stats.ripRejected === n + 1, 4000, why); assert.equal(a.role, 'runner'); };
  mon.handsAt = [{ ...mon.pos, x: mon.pos.x - 0.3 }, { ...mon.pos, x: mon.pos.x + 1 }]; await sleep(120); await no({ t: 'rip', how: 'half' }, 'never took hold of the waist'); await no({ t: 'rip', how: 'armL' }, 'nor of an arm'); mon.send({ t: 'grip', part: 'head' }); await no({ t: 'rip', how: 'snap' }, 'not twisted'); mon.send({ t: 'grip', part: 'constructor' }); await sleep(60); assert.equal(me(a).held.part, undefined);
  await mon.tear('armR'); assert.equal(a.role, 'runner'); assert.ok(a.me.held && a.me.gone === 2, 'alive, held, one arm'); assert.equal(last(a, 'limb').arm, 1); await no({ t: 'rip', how: 'armR' }, 'the same arm twice'); await mon.tear('armL'); assert.equal(a.me.gone, 3); await mon.tear('half'); await a.until((q) => q.role === 'ghost'); assert.deepEqual([last(a, 'rip').how, last(a, 'rip').gone], ['half', 3]);
  await sleep(900); await grab(c); await mon.tear('head', 'snap'); await c.until((q) => q.role === 'ghost'); assert.equal(last(c, 'rip').how, 'snap'); assert.equal(last(c, 'rip').gone, undefined);
  await sleep(900); await grab(d); await mon.tear('armL'); assert.equal(d.role, 'runner'); mon.send({ t: 'drop' }); await d.until((q) => q.role === 'ghost'); assert.equal(last(d, 'rip').how, 'bled'); assert.ok(!mon.ev.some((z) => z.e === 'free'), 'never let go alive');
  await sleep(900); await grab(e); await mon.tear('armL'); const n = mon.ev.length; e.close(); await mon.until((q) => q.ev.slice(n).some((z) => z.e === 'free')); assert.equal(R.monster.holding, null); assert.ok(!mon.ev.slice(n).some((z) => z.e === 'rip'), 'whoever quits is simply gone');
  await sleep(900); await grab(f); await mon.tear('armR'); assert.equal(f.me.gone, 2); me(f).held.at -= RULES.holdMax * 1000; await f.until((q) => q.role === 'ghost', 4000, 'held too long: bleeds out'); assert.equal(last(f, 'rip').how, 'bled'); assert.equal(R.monster.g.tags ?? 4, 4); b.forEach((x) => x.close()); s.stop();
});
test('what the free hand would take hold of, and how close that is to giving way', () => {
  const H = { x: 0, y: 2, z: 0 }, hands = [{ p: { x: -0.35, y: 1.4, z: -0.2 } }, { p: { x: 0.35, y: 1.4, z: -0.2 } }], g = (x, y, z, yaw = 0, gone = 0, h = hands) => gripPart(H, h, yaw, { x, y, z }, gone); assert.equal(g(0, 2.15, 0), 'head'); assert.equal(g(0, 1.35, 0.1), 'half'); assert.equal(g(0.45, 1.6, -0.1), 'armR'); assert.equal(g(-0.45, 1.6, -0.1), 'armL'); assert.equal(g(0, 4, 0), null);
  assert.notEqual(g(0.45, 1.6, -0.1, 0, 2), 'armR', 'it is not there any more'); const back = [{ p: { x: 0.35, y: 1.4, z: 0.2 } }, { p: { x: -0.35, y: 1.4, z: 0.2 } }]; assert.equal(g(0.45, 1.6, 0.1, Math.PI, 0, back), 'armL', 'facing the other way, their left is on the right');
  for (const p of Object.keys(PULL)) { assert.equal(strained(p, 0, 2), 0); assert.equal(strained(p, 5, 5), 1); assert.ok(strained(p, 5, 0.3) < 0.5, 'hands together tear nothing'); } const q = (a, ax) => ({ x: ax === 'x' ? Math.sin(a / 2) : 0, y: ax === 'y' ? Math.sin(a / 2) : 0, z: ax === 'z' ? Math.sin(a / 2) : 0, w: Math.cos(a / 2) });
  for (const ax of ['x', 'y', 'z']) { const turned = (a, b) => twistOf(wring(q(0.4, 'y'), q(0.2, ax)), wring(q(0.4 + a, 'y'), q(0.2 + b, ax))); assert.ok(Math.abs(turned(0, 1.4) - 1.4) < 1e-6); } assert.ok(twistOf(wring(q(0, 'y'), q(0.5, 'y')), wring(q(2, 'y'), q(2.5, 'y'))) < 1e-6, 'turning round with somebody in both hands is not a twist');
});
test('the Hush cannot hold someone for ever, and lets go if it disconnects', async () => {
  const s = await up(), b = await lobby(s, 3), { mon, runners: [a] } = await start(b, 'mall'); await mon.until((q) => q.srvT > q.room.huntAt + 100 && a.snap); const grab = async () => { await hunt(mon, a); mon.handsAt = { ...a.pos }; await sleep(150); mon.send({ t: 'grab', slot: a.room.you, hand: 0, time: mon.srvT }); await a.until((q) => q.me?.held); mon.handsAt = null; };
  await grab(); const t = Date.now(); await a.until((q) => !q.me.held, 12000, 'freed'); assert.ok(Date.now() - t > 6500 && Date.now() - t < 9500); assert.equal(a.role, 'runner'); await sleep(900); await grab(); clearInterval(mon.timer); mon.ws.terminate(); await a.until((q) => !q.me.held); assert.equal(a.role, 'runner'); b.forEach((x) => x.close()); s.stop();
});
test('explore mode: one player alone can be the Hush and practise on dummies that come back', async () => {
  const s = await up(), m = await new Bot(s.url).connect(); m.send({ t: 'create' }); await m.until((q) => q.room); m.send({ t: 'explore', map: 'lab', role: 'monster' }); await m.until((q) => q.room.phase === 'explore' && q.role === 'monster' && q.snap && Object.keys(q.peers).length === 5, 6000, 'five dummies'); const bots = m.room.players.filter((p) => p.bot); assert.equal(bots.length, 5);
  await sleep(1500); const at = (k) => m.peers[k]?.body.head.p; for (const p of bots) { const q = at(p.slot); assert.ok(q && q.y > 0.2 && q.y < 1.2, `dummy on the floor ${q?.y}`); }
  const v = bots.map((p) => p.slot).sort((x, y) => dist(at(x), m.pos) - dist(at(y), m.pos))[0]; m.speed = 5; let dead = false; for (let k = 0; k < 400 && !dead; k++) { const q = at(v); if (dist(q, m.pos) < 1.4) dead = await m.kill(v, () => at(v)); else { if (k % 6 === 0) m.goto(q); await sleep(60); } } assert.ok(dead); await m.until((q) => !q.room.players.find((p) => p.slot === v).alive && !(v in q.peers)); assert.equal(m.room.phase, 'explore', 'no round to end');
  await m.until((q) => q.room.players.find((p) => p.slot === v).alive && v in q.peers, 9000, 'comes back'); assert.deepEqual(m.corrections, []); m.send({ t: 'explore', map: 'lab' }); await m.until((q) => q.role === 'runner' && !q.room.players.some((p) => p.bot)); m.close(); s.stop();
});
test('anti-cheat: teleport, wall clip, long arms and hovering are corrected; persistent cheaters are removed', async () => {
  const s = await up(), b = await lobby(s, 2); const [a] = b; await sleep(400); const far = { x: -14, y: 1, z: 14 }; a.pos = { ...far }; await a.until((q) => q.corrections.length); assert.match(a.corrections[0], /speed|clip/); assert.ok(dist(a.pos, far) > 2); // exact limits: anticheat.test.js
  b[0].handsAt = { x: a.pos.x + 3, y: a.pos.y, z: a.pos.z }; await a.until((q) => q.corrections.includes('reach')); a.handsAt = null; await sleep(200);
  a.goto({ x: -2, y: 1, z: -9 }); await a.until((q) => !q.path.length); const n = a.corrections.length; let k = 0; a.step = function (dt) { if (k++ < 90) { this.pos.y += 0.1; } Bot.prototype.step.call(this, dt); }; await a.until((q) => q.corrections.slice(n).includes('fly'), 6000, 'fly'); delete a.step;
  await sleep(200); a.step = function (dt) { this.pos = { x: 12, y: 3, z: 12 }; Bot.prototype.step.call(this, dt); }; await a.until((q) => q.closed === 4003, 9000, 'kicked'); b.forEach((x) => x.close()); s.stop();
});
test('disconnect and resume keeps role and position; leaving monster ends the round', async () => {
  const s = await up(), b = await lobby(s, 3), { mon, runners: [a] } = await start(b, 'mines'); await sleep(300); const you = a.room.you, pos = { ...a.pos }; a.ws.terminate(); clearInterval(a.timer); await mon.until((q) => q.ev.some((e) => e.e === 'lost'));
  const r = await new Bot(s.url, { token: a.token }).connect(); await r.until((q) => q.pos && q.room && q.obj); assert.equal(r.room.you, you); assert.equal(r.role, 'runner'); assert.equal(r.room.phase, 'play'); assert.ok(dist(r.pos, pos) < 0.2);
  mon.send({ t: 'leave' }); await r.until((q) => q.ev.some((e) => e.e === 'end' && e.why === 'monsterleft')); r.close(); b.forEach((x) => x.close()); s.stop();
});
test('voice: relayed by proximity; mute, report and gag work', async () => {
  const s = await up(), [a, b, c] = await lobby(s, 3); await Promise.all([a, b, c].map((x) => x.until((q) => Object.keys(q.peers).length === 2, 8000, 'everyone is somewhere'))); const say = () => { for (let i = 0; i < 5; i++) a.ws.send(Buffer.from([3, 0, i, 1, 2, 3, 4])); };
  say(); await b.until((q) => q.voice === 5 && c.voice === 5); assert.equal(b.voiceFrom, a.room.you); b.send({ t: 'mute', slot: a.room.you, v: true }); await sleep(300); say(); await c.until((q) => q.voice === 10); await sleep(150); assert.equal(b.voice, 5);
  c.goto({ x: 14.5, y: 1, z: 14.5 }); c.speed = 6; await c.until((q) => !q.path.length, 9000); await sleep(150); const v = c.voice; say(); await sleep(150); assert.equal(c.voice, v, 'out of range hears nothing');
  b.send({ t: 'report', slot: a.room.you, reason: 'voice' }); c.send({ t: 'report', slot: a.room.you, reason: 'voice' }); await a.until((q) => q.room.gagged); [a, b, c].forEach((x) => x.close()); s.stop();
});
test('progression: server-side purchases, level gates, dailies, persistence', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hr-')), P = new Profiles(dir), { profile: p, token } = P.login(); assert.equal(P.buy(p, 'hat', 'acorn'), 'Not enough coins'); p.coins = 5000; assert.match(P.buy(p, 'hat', 'crown'), /level/); assert.equal(P.buy(p, 'hat', 'acorn'), null); assert.equal(p.coins, 4880); assert.equal(P.equip(p, 'hat', 'acorn'), null);
  for (const bad of ['__proto__', 'constructor', null, {}, 'nope']) { assert.ok(P.buy(p, 'hat', bad)); assert.ok(P.equip(p, bad, 'none')); } for (let l = 1; l < 30; l++) assert.equal(levelFor(xpForLevel(l)), l);
  assert.deepEqual(dailyChallenges('2030-01-01'), dailyChallenges('2030-01-01')); for (let i = 0; i < 4; i++) P.award(p, { survival: 200, relays: 2, cells: 1, tags: 1, escapes: 1, distance: 600, win: true }); assert.equal(P.view(p).daily.filter((d) => d.done).length, 3);
  P.close(); const Q = new Profiles(dir), again = Q.login(token); assert.equal(again.profile.id, p.id); assert.equal(again.profile.xp, p.xp); assert.ok(!fs.readFileSync(path.join(dir, 'profiles.json'), 'utf8').includes(token)); Q.close(); fs.rmSync(dir, { recursive: true });
});
test('horror mode: voted for alongside the map, never splits its vote, and offered on every map but the lobby', async () => {
  const play = async (votes, then) => { const s = await up(), b = await lobby(s, votes.length); b.forEach((x, i) => { if (votes[i]) x.send({ t: 'vote', ...votes[i] }); }); await b[0].until((q) => Object.values(q.room.votes).reduce((n, v) => n + v, 0) === votes.filter(Boolean).length, 8000, 'every vote counted'); const seen = { votes: b[0].room.votes, scary: b[0].room.scary }; b.forEach((x) => x.send({ t: 'ready', v: true })); await Promise.all(b.map((x) => x.until((q) => q.room.phase === 'play' && q.map !== 'gym'))); const r = { ...seen, map: b[0].room.map, mode: b[0].room.mode }; if (then) await then(s, b); s.stop(); return r; }, N = { map: 'backrooms' }, H = { map: 'backrooms', mode: 'horror' }, M = { map: 'mall' };
  const [a, b, c, d, e] = await Promise.all([play([H, H, N]), play([H, N, N]), play([H, N, M]), play([{ map: 'mall', mode: 'horror' }, M, M]), play([H, H], async (s, q) => { const r = [...s.rooms.values()][0]; r.toLobby(); await q[0].until((x) => x.room.phase === 'lobby'); assert.equal(q[0].room.mode, ''); assert.deepEqual(q[0].room.scary, {}); })]);
  assert.deepEqual([a.map, a.mode, a.votes, a.scary], ['backrooms', 'horror', { backrooms: 3 }, { backrooms: 2 }]); assert.deepEqual([b.map, b.mode], ['backrooms', '']); assert.equal(c.map, 'backrooms', 'one of each still beats one for the mall'); assert.ok(['', 'horror'].includes(c.mode)); assert.deepEqual([d.map, d.mode, d.scary], ['mall', '', { mall: 1 }], 'one in three is not enough'); assert.deepEqual([e.map, e.mode], ['backrooms', 'horror']);
});
test('horror mode and flashlights: every map can be explored in horror, others see a runner\'s light, and the Hush has none', async () => {
  const s = await up(), [a, b] = await lobby(s, 2), R = [...s.rooms.values()][0]; for (const map of ['lab', 'mines', 'mall', 'forest', 'backrooms']) { a.send({ t: 'explore', map, mode: 'horror', role: 'runner' }); await a.until((q) => q.map === map && q.room.mode === 'horror', 4000, map); } a.send({ t: 'explore', map: 'gym', mode: 'horror', role: 'runner' }); await a.until((q) => q.map === 'gym'); assert.equal(R.mode, '');
  const m = R.all.find((q) => q.slot === a.room.you), send = (role) => { m.role = role; m.holding = null; R.onPose(m, { epoch: m.epoch, flags: 255, time: 0, body: m.body }); return m.flags; }; await a.until(() => m.body); assert.ok(send('runner') & F_LIGHT); assert.ok(!(send('runner') & (F_GHOST | F_BOOST | F_CARRY | F_TEAR)), 'nothing else can be claimed'); assert.ok(!(send('monster') & F_LIGHT)); assert.ok(!(send('ghost') & F_LIGHT)); [a, b].forEach((x) => x.close()); s.stop();
});
test('garbage input does not crash the server; self-signed LAN certificate is valid', async () => {
  const s = await up(), [a, b] = await lobby(s, 2); for (const m of ['{', 'null', '[]', '{"t":"vote","map":{}}', '{"t":"vote","map":"backrooms","mode":{"a":1}}', '{"t":"vote","map":"backrooms","mode":"__proto__"}', '{"t":"mute","slot":"x"}', '{"t":"join","code":{"a":1}}', '{"t":"buy","kind":"__proto__","id":"x"}']) a.ws.send(m); for (const n of [0, 1, 3, 37, 38, 39, 600]) a.ws.send(Buffer.alloc(n, 1)); const nan = Buffer.alloc(38, 255); nan[0] = 1; nan[1] = a.epoch; a.ws.send(nan);
  await sleep(200); assert.equal(b.ws.readyState, 1); b.send({ t: 'rename' }); await sleep(100); [a, b].forEach((x) => x.close()); s.stop();
  const t = await (async () => { const x = createServer({ tls: selfSigned() }); x.port = await x.listen(0); return x; })(); const code = await new Promise((ok, no) => https.get({ host: '127.0.0.1', port: t.port, path: '/healthz', rejectUnauthorized: false }, (r) => ok(r.statusCode)).on('error', no)); assert.equal(code, 200); t.stop();
});
test('anti-cheat: walking through a wall is refused even at legal speed', async () => {
  const s = await up(), [a, b] = await lobby(s, 2); await sleep(300); assert.ok(a.goto({ x: -11, y: 1, z: -6.5 })); await a.until((q) => !q.path.length, 9000); await sleep(200); const x = a.pos.z;
  a.step = function (dt) { if (this.pos.z > -14) this.pos.z -= 3 * dt; Bot.prototype.step.call(this, dt); }; a.pos.y = 3.2; await a.until((q) => q.corrections.some((c) => c === 'inside' || c === 'clip'), 6000, 'blocked'); assert.ok(a.pos.z > -9.2 && x > -9); [a, b].forEach((q) => q.close()); s.stop();
});
test('updates reach players at once: the page is always revalidated, versioned files are cached', async () => {
  const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'hr-d-')); fs.writeFileSync(path.join(dist, 'index.html'), '<html>'); fs.writeFileSync(path.join(dist, 'game.js'), '1'); fs.writeFileSync(path.join(dist, 'build.json'), '{"build":"t1"}');
  const s = await up({ dist }), base = s.url.replace('ws:', 'http:').replace('/ws', ''), cc = async (p) => (await fetch(base + p)).headers.get('cache-control');
  assert.equal(await cc('/'), 'no-cache'); assert.equal(await cc('/ABCDE'), 'no-cache'); assert.equal(await cc('/game.js'), 'no-cache'); assert.match(await cc('/game.js?v=t1'), /immutable/); s.stop(); fs.rmSync(dist, { recursive: true });
});
});
