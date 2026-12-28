// Persistent player profiles in one JSON file. Tokens are stored hashed; clients never write stats.
import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { SHOP, DEFAULT_LOADOUT, levelFor, xpForLevel, dailyChallenges, dayKey, randomName } from '../shared/rules.js';

const hash = (t) => createHash('sha256').update(t).digest('hex');
const fresh = () => ({ id: randomBytes(6).toString('hex'), name: randomName(), xp: 0, coins: 0, owned: [], loadout: { ...DEFAULT_LOADOUT }, stats: { rounds: 0, wins: 0, escapes: 0, tags: 0, survival: 0, relays: 0, cells: 0, distance: 0, bestSurvival: 0 }, daily: null, seen: 0 });

export class Profiles {
  constructor(dir) {
    this.file = dir ? path.join(dir, 'profiles.json') : null; this.map = {}; this.dirty = false;
    if (dir) { fs.mkdirSync(dir, { recursive: true }); if (fs.existsSync(this.file)) this.map = JSON.parse(fs.readFileSync(this.file, 'utf8')); this.timer = setInterval(() => this.flush(), 5000); this.timer.unref(); }
  }
  flush() { if (!this.dirty || !this.file) return; 
    // A full disk must not take the game down: keep the data in memory and try again next time.
    try { fs.writeFileSync(this.file + '.tmp', JSON.stringify(this.map)); fs.renameSync(this.file + '.tmp', this.file); this.dirty = false; } catch (e) { console.error('Could not save profiles:', e.message); }
  }
  close() { clearInterval(this.timer); this.flush(); }
  /** Returns {profile, token}; issues a new identity when the token is unknown. */
  login(token) {
    if (typeof token === 'string' && /^[0-9a-f]{48}$/.test(token)) { const p = this.map[hash(token)]; if (p) { this._day(p); return { profile: p, token }; } }
    token = randomBytes(24).toString('hex'); const p = (this.map[hash(token)] = fresh()); this._day(p); return { profile: p, token };
  }
  _day(p) { const k = dayKey(); p.seen = Date.now(); if (!p.daily || p.daily.day !== k) p.daily = { day: k, prog: {}, done: [] }; this.dirty = true; }
  view(p) {
    this._day(p); const level = levelFor(p.xp);
    return { id: p.id, name: p.name, xp: p.xp, level, xpFrom: xpForLevel(level), xpTo: xpForLevel(level + 1), coins: p.coins, owned: p.owned, loadout: p.loadout, stats: p.stats,
      daily: dailyChallenges(p.daily.day).map((c) => ({ text: c.text, goal: c.goal, coins: c.coins, xp: c.xp, have: Math.min(c.goal, Math.floor(p.daily.prog[c.key] || 0)), done: p.daily.done.includes(c.id) })) };
  }
  owns(p, kind, id) { const it = SHOP[kind]?.[id]; return !!it && Object.hasOwn(SHOP[kind], id) && (it.price === 0 || p.owned.includes(kind + ':' + id)); }
  buy(p, kind, id) {
    if (typeof kind !== 'string' || typeof id !== 'string' || !Object.hasOwn(SHOP, kind) || !Object.hasOwn(SHOP[kind], id)) return 'Unknown item';
    const it = SHOP[kind][id]; if (this.owns(p, kind, id)) return 'Already owned';
    if (levelFor(p.xp) < it.level) return `Needs level ${it.level}`; if (p.coins < it.price) return 'Not enough coins';
    p.coins -= it.price; p.owned.push(kind + ':' + id); this.dirty = true; return null;
  }
  equip(p, kind, id) { if (typeof kind !== 'string' || typeof id !== 'string' || !Object.hasOwn(SHOP, kind) || !this.owns(p, kind, id)) return 'Not owned'; p.loadout[kind] = id; this.dirty = true; return null; }
  /** Apply a finished round. gains = counters for this round. Returns what was earned. */
  award(p, g) {
    this._day(p); const s = p.stats; let xp = 40 + Math.floor((g.survival || 0) / 4) + (g.relays || 0) * 30 + (g.cells || 0) * 40 + (g.tags || 0) * 60 + (g.escapes || 0) * 100 + (g.win ? 80 : 0), coins = Math.floor(xp / 4); const done = [];
    s.rounds++; if (g.win) s.wins++; for (const k of ['escapes', 'tags', 'survival', 'relays', 'cells', 'distance']) s[k] += Math.floor(g[k] || 0); s.bestSurvival = Math.max(s.bestSurvival, Math.floor(g.survival || 0));
    const prog = { ...g, rounds: 1 };
    for (const c of dailyChallenges(p.daily.day)) { p.daily.prog[c.key] = (p.daily.prog[c.key] || 0) + (Number(prog[c.key]) || 0); if (!p.daily.done.includes(c.id) && p.daily.prog[c.key] >= c.goal) { p.daily.done.push(c.id); xp += c.xp; coins += c.coins; done.push(c.text); } }
    const l0 = levelFor(p.xp); p.xp += xp; p.coins += coins; this.dirty = true; return { xp, coins, done, levelUp: levelFor(p.xp) > l0 ? levelFor(p.xp) : 0 };
  }
}
