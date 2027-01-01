// Persistent player profiles in one JSON file. Tokens are stored hashed; clients never write stats.
// The free hosting this runs on forgets its files whenever it goes to sleep. So every player also keeps a sealed copy of their own profile, which they cannot alter, and hands it back when the server no longer knows them.
import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { RULES, SHOP, DEFAULT_LOADOUT, KILL_XP, levelFor, xpForLevel, hushLevel, hushXpFor, HUSHES, dailyChallenges, dayKey, randomName, has } from '../shared/rules.js';

const hash = (t) => createHash('sha256').update(t).digest('hex'), TOKEN = /^[0-9a-f]{48}$/;
const STATS = ['rounds', 'wins', 'escapes', 'tags', 'survival', 'relays', 'cells', 'distance', 'bestSurvival'], num = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
/** xp: as a runner. hush: as the Hush. */
const fresh = () => ({ id: randomBytes(6).toString('hex'), name: randomName(), xp: 0, hush: 0, coins: 0, owned: [], loadout: { ...DEFAULT_LOADOUT }, stats: Object.fromEntries(STATS.map((k) => [k, 0])), daily: null, seen: 0 });
/** What saved copies are sealed with. It has to outlive a restart: SAVE_KEY if there is one, else something that stays the same on this host, else a file. */
const sealKey = (dir) => {
  if (process.env.SAVE_KEY) return process.env.SAVE_KEY; if (process.env.RENDER_SERVICE_ID) return hash('hollowreach ' + process.env.RENDER_SERVICE_ID); if (!dir) return randomBytes(32).toString('hex');
  const f = path.join(dir, 'save.key'); try { return fs.readFileSync(f, 'utf8'); } catch { /* first start */ } const k = randomBytes(32).toString('hex'); try { fs.writeFileSync(f, k, { mode: 0o600 }); } catch (e) { console.error('Could not keep the save key:', e.message); } return k;
};

/** The code for trying everything out. This file is public, so it says only what the code comes out as when it is put through the mill; TEST_CODE in the environment sets another. */
const MILL = 'hollowreach practice', COMES_OUT = 'f1c978572b18ff799ea8179367c7bf56a0afb689efb68ff0', mill = (c) => new Promise((ok, no) => scrypt(String(c), MILL, 24, (e, k) => (e ? no(e) : ok(k))));
export const isCode = async (c) => { if (typeof c !== 'string' || !/^\d{1,12}$/.test(c)) return false; return timingSafeEqual(await mill(c), process.env.TEST_CODE ? await mill(process.env.TEST_CODE) : Buffer.from(COMES_OUT, 'hex')); };

export class Profiles {
  constructor(dir, key) {
    this.file = dir ? path.join(dir, 'profiles.json') : null; this.map = {}; this.dirty = false; this.at = new WeakMap(); // profile -> hash of its token
    if (dir) { fs.mkdirSync(dir, { recursive: true }); if (fs.existsSync(this.file)) this.map = JSON.parse(fs.readFileSync(this.file, 'utf8')); this.timer = setInterval(() => this.flush(), 5000); this.timer.unref(); } this.key = key || sealKey(dir);
  }
  flush() { if (!this.dirty || !this.file) return; 
    // A full disk must not take the game down: keep the data in memory and try again next time.
    try { fs.writeFileSync(this.file + '.tmp', JSON.stringify(this.map)); fs.renameSync(this.file + '.tmp', this.file); this.dirty = false; } catch (e) { console.error('Could not save profiles:', e.message); }
  }
  close() { clearInterval(this.timer); this.flush(); }
  /** Returns {profile, token}; takes a sealed copy's word for a token it does not know, and issues a new identity when there is none. */
  login(token, save) {
    const known = typeof token === 'string' && TOKEN.test(token); let h = known && hash(token), p = known && this.map[h]; if (known && !p && (p = this._open(h, save))) this.map[h] = p;
    if (!p) { token = randomBytes(24).toString('hex'); h = hash(token); p = this.map[h] = fresh(); } p.hush ??= (p.stats.tags || 0) * KILL_XP; p.loadout = { ...DEFAULT_LOADOUT, ...p.loadout }; this.at.set(p, h); this._day(p); return { profile: p, token };
  }
  _mac(b) { return createHmac('sha256', this.key).update(b).digest('base64url'); }
  /** The copy a player keeps, good only with their own token. */
  seal(p) { const b = Buffer.from(JSON.stringify({ h: this.at.get(p), p })).toString('base64url'); return `${b}.${this._mac(b)}`; }
  _open(h, save) {
    try {
      if (typeof save !== 'string' || save.length > 3600) return null; const [b, m] = save.split('.'), want = Buffer.from(this._mac(b)), got = Buffer.from(m || ''); if (want.length !== got.length || !timingSafeEqual(want, got)) return null; const d = JSON.parse(Buffer.from(b, 'base64url').toString('utf8')); if (d.h !== h) return null;
      const q = d.p, p = fresh(); if (/^[0-9a-f]{12}$/.test(q.id)) p.id = q.id; if (/^[A-Za-z]{4,24}\d\d$/.test(q.name)) p.name = q.name; for (const k of ['xp', 'hush', 'coins']) p[k] = num(q[k]); for (const k of STATS) p.stats[k] = num(q.stats?.[k]);
      if (['all', 'none'].includes(q.test)) { p.test = q.test; p.kept = { ...DEFAULT_LOADOUT, ...Object.fromEntries(Object.entries(q.kept || {}).filter(([k, id]) => typeof id === 'string' && Object.hasOwn(DEFAULT_LOADOUT, k) && Object.hasOwn(SHOP[k], id))) }; }
      p.owned = (Array.isArray(q.owned) ? q.owned : []).filter((o) => { const [k, id] = String(o).split(':'); return Object.hasOwn(SHOP, k) && Object.hasOwn(SHOP[k], id); }); for (const k of Object.keys(DEFAULT_LOADOUT)) if (typeof q.loadout?.[k] === 'string' && this.owns(p, k, q.loadout[k])) p.loadout[k] = q.loadout[k];
      if (typeof q.daily?.day === 'string' && Array.isArray(q.daily.done)) p.daily = { day: q.daily.day, prog: Object.fromEntries(Object.entries(q.daily.prog || {}).map(([k, v]) => [k, num(v)])), done: q.daily.done.filter((x) => typeof x === 'string') }; return p;
    } catch { return null; }
  }
  _day(p) { const k = dayKey(); p.seen = Date.now(); if (!p.daily || p.daily.day !== k) p.daily = { day: k, prog: {}, done: [] }; this.dirty = true; }
  view(p) {
    this._day(p); const level = levelFor(p.xp), hl = hushLevel(p.hush);
    return { id: p.id, name: p.name, xp: p.xp, level, xpFrom: xpForLevel(level), xpTo: xpForLevel(level + 1), hush: { xp: p.hush, level: hl, from: hushXpFor(hl), to: hushXpFor(hl + 1) }, coins: p.coins, owned: p.owned, test: p.test, loadout: p.loadout, stats: p.stats,
      daily: dailyChallenges(p.daily.day).map((c) => ({ text: c.text, goal: c.goal, coins: c.coins, xp: c.xp, have: Math.min(c.goal, Math.floor(p.daily.prog[c.key] || 0)), done: p.daily.done.includes(c.id) })) };
  }
  /** What a player is told about themselves whenever it changes. */
  card(p) { return { t: 'profile', p: this.view(p), save: this.seal(p) }; }
  owns(p, kind, id) { return has({ hush: { level: hushLevel(p.hush) }, owned: p.owned, test: p.test }, kind, id); }
  /** With the code: 'all' as if they owned everything, 'none' as if they had only just begun, null what is really theirs. None of it touches what they have earned: that stays as it is underneath, and goes on growing. */
  pretend(p, how) {
    if (how !== 'all' && how !== 'none' && how !== null) return; if (how && !p.test) p.kept = { ...p.loadout }; if (how) p.test = how; else { if (p.test && p.kept) p.loadout = { ...DEFAULT_LOADOUT, ...p.kept }; delete p.test; delete p.kept; } for (const k of Object.keys(DEFAULT_LOADOUT)) if (!this.owns(p, k, p.loadout[k])) p.loadout[k] = DEFAULT_LOADOUT[k]; this.dirty = true;
  }
  buy(p, kind, id) {
    if (typeof kind !== 'string' || typeof id !== 'string' || !Object.hasOwn(SHOP, kind) || !Object.hasOwn(SHOP[kind], id)) return 'Unknown item';
    const it = SHOP[kind][id]; if (this.owns(p, kind, id)) return 'Already owned'; if (p.test) return 'Take your own things back first: Enter code'; if (kind === 'hush') return `Unlocks at monster level ${it.level}`;
    if (levelFor(p.xp) < it.level) return `Needs level ${it.level}`; if (p.coins < it.price) return 'Not enough coins';
    p.coins -= it.price; p.owned.push(kind + ':' + id); this.dirty = true; return null;
  }
  equip(p, kind, id) { if (typeof kind !== 'string' || typeof id !== 'string' || !Object.hasOwn(SHOP, kind) || !this.owns(p, kind, id)) return 'Not owned'; p.loadout[kind] = id; this.dirty = true; return null; }
  /** Apply a finished round. gains = counters for this round. Runners grow by what they do, the Hush only by its kills. Returns what was earned: xp as a runner, hush as the monster. */
  award(p, g, role = 'runner') {
    this._day(p); const s = p.stats, mon = role === 'monster'; let xp = mon ? 0 : 40 + Math.floor((g.survival || 0) / 4) + (g.relays || 0) * 30 + (g.cells || 0) * 40 + (g.doors || 0) * 40 + (g.saves || 0) * RULES.flee.pods.saved + (g.escapes || 0) * 100 + (g.win ? 80 : 0), hush = (g.tags || 0) * KILL_XP + (g.caught || 0) * RULES.flee.pods.xp /* in Infection also of those who only became a monster later */, coins = Math.floor(xp / 4) + (mon ? 10 : 0) + (g.tags || 0) * 25; const done = [];
    s.rounds++; if (g.win) s.wins++; for (const k of ['escapes', 'tags', 'survival', 'relays', 'cells', 'distance']) s[k] += Math.floor(g[k] || 0); s.bestSurvival = Math.max(s.bestSurvival, Math.floor(g.survival || 0));
    const prog = { ...g, rounds: 1 };
    for (const c of dailyChallenges(p.daily.day)) { p.daily.prog[c.key] = (p.daily.prog[c.key] || 0) + (Number(prog[c.key]) || 0); if (!p.daily.done.includes(c.id) && p.daily.prog[c.key] >= c.goal) { p.daily.done.push(c.id); if (c.key === 'tags') hush += c.xp; else xp += c.xp; coins += c.coins; done.push(c.text); } }
    const l0 = levelFor(p.xp), h0 = hushLevel(p.hush); p.xp += xp; p.hush += hush; p.coins += coins; this.dirty = true; const l1 = levelFor(p.xp), h1 = hushLevel(p.hush);
    return { xp, hush, coins, done, levelUp: l1 > l0 ? l1 : 0, hushUp: h1 > h0 ? h1 : 0, skins: Object.values(HUSHES).filter((q) => q.level > h0 && q.level <= h1).map((q) => q.name) };
  }
}
