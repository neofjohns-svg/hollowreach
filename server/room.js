// One lobby: membership, round state machine, objectives, grabs and kills, voice routing. 30 Hz.
import { randomInt } from 'node:crypto';
import { RULES as R, GAMES, powersOf, PULL, GONE, bleedOut, relaysNeeded, cellsNeeded, heldHead, wring, twistOf, revealed, roundTime, headStart } from '../shared/rules.js';
import { inTube, podHead } from '../shared/flee.js'; import { out, punch, strays } from './punch.js'; import { MAP_IDS, HORROR_MAPS, bigOf, getMap } from '../shared/maps/index.js';
import { encodeSnap, readMade, F_BOOST, F_CARRY, F_GHOST, F_LTOUCH, F_RTOUCH, F_GROUND, F_TEAR, F_LIGHT, SNAP_HZ } from '../shared/protocol.js';
import { dist } from '../shared/math.js';
import { MoveValidator, lineClear, doorTester } from './validate.js';
import { Dummies } from './dummies.js';
import { Fitness } from '../shared/fitness.js'; import { KIND } from '../shared/sense.js'; import { Mimic, Habits } from './mimic.js';
import { encore, screaming, silence, tickChoir } from './choir.js'; import { choose, note, pack, settle, store } from './talk.js'; import { clasp, layout, practise, press, setUp, strain, thaw, tickFlee, wriggle } from './flee.js'; import { chosen, formOf, hunters, plague, risers, disguise, reshape, masked, power, unlick, reeled, tickPowers } from './games.js';

const pick = (a) => a[randomInt(a.length)];
const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const cleanVel = (v) => { const o = { x: +v?.x || 0, y: +v?.y || 0, z: +v?.z || 0 }, l = Math.hypot(o.x, o.y, o.z); if (!Number.isFinite(l)) return { x: 0, y: 0, z: 0 }; const k = l > 6 ? 6 / l : 1; return { x: o.x * k, y: o.y * k, z: o.z * k }; };
const CLIENT_FLAGS = F_LTOUCH | F_RTOUCH | F_GROUND;

/** Arms at their sides, where the tongue has them. */
const pinned = (h, q) => { const y = Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y)), c = Math.cos(y), s = Math.sin(y); return [-0.17, 0.17].map((x) => ({ p: { x: h.x + c * x - s * 0.02, y: h.y - 0.56, z: h.z - s * x - c * 0.02 }, q: { x: -0.6 * Math.cos(y / 2), y: 0.8 * Math.sin(y / 2), z: 0.6 * Math.sin(y / 2), w: 0.8 * Math.cos(y / 2) } })); };
const modeOf = (d) => (d.mode === 'horror' && HORROR_MAPS.includes(d.map) ? 'horror' : '');
export class Room {
  constructor(srv, code, isPublic) {
    this.srv = srv; this.code = code; this.public = isPublic; this.members = new Map(); // slot -> member
    this.turns = new Map(); this.votes = new Map(); this.snapT = 0; this.doorState = []; this.mode = ''; this.setMap('gym'); this.phase = 'lobby'; this.endsAt = 0; this.obj = null; this.waitSince = 0; this.dummies = null; this.ripUntil = 0; this.mimic = null; this.game = 'hunt'; this.games = new Map();
    this.fit = new Fitness(getMap('gym').fit, (o) => { const s = JSON.stringify({ t: 'fit', ...o }); for (const m of this.all) if (m.conn && (o.to === undefined || o.to === m.slot)) m.conn.raw(s); }); // the weights room in the lobby
  }
  get now() { return this.srv.now(); }
  get all() { return [...this.members.values()]; }
  get live() { return this.all.filter((m) => m.connected); }
  runnersAlive() { return this.all.filter((m) => m.role === 'runner' && m.alive); }
  get monster() { return this.all.find((m) => m.role === 'monster'); }
  get inRound() { return this.phase === 'play'; }
  /** The monster may act: a hunt is on, or someone is trying it out in explore mode. */
  get hunting() { return this.phase === 'explore' || (this.inRound && this.now >= this.huntAt); }
  /** Is this one in the lobby, whatever the others are doing? */
  atHome(m) { return m.out || this.mapId === 'gym'; }
  target(slot) { return this.members.get(slot) || this.dummies?.get(slot); }

  setMap(id) {
    this.mimic?.end('over');
    if (this.game === 'flee') id = bigOf(id); /* only played where there is room for it */ this.mapId = id; this.map = getMap(id); this.doorTest = this.map.doors.length ? doorTester(this.map) : null;
    this.doorState = this.map.doors.map(() => ({ open: false, near: 0, closedAt: 0, jam: 0 })); this.nextJam = this.now + 30000;
  }

  // ---------------------------------------------------------------- membership
  add(conn) {
    let slot = 0; while (this.members.has(slot)) slot++;
    const m = { slot, conn, profile: conn.profile, connected: true, dcAt: 0, role: 'runner', alive: true, escaped: false, ready: false, epoch: 0, flags: 0, fists: 0, body: null, hist: [], muted: new Set(), reports: new Set(), gagged: false, g: {}, abilityAt: -1e9, boostUntil: 0, grabAt: 0, holding: null, held: null, lick: null, shot: null, guise: null, worn: null, readyAt: 0, showAt: 0, showUntil: 0, turned: false, tornBy: null, gone: 0, bleedAt: 0, out: false, benchAt: 0, extract: 0, echo: false, makes: false, tape: [], lines: [], made: [], part: null, asked: null, habits: null, mimicAt: 0, scream: null, encore: null, strikes: 0, strikeT: 0, v: null };
    this.members.set(slot, m); conn.member = m; conn.room = this;
    if (this.phase === 'play' || this.phase === 'results') { m.role = 'ghost'; m.alive = false; this._bench(m); } else this.spawn(m, this.mapId === 'gym' ? this.map.spawns[slot % this.map.spawns.length] : pick(this.map.spawns));
    this.sync(); if (this.obj) this.sendObj(m); this.send(m, { t: 'fit', ...this.fit.all() }); return m;
  }
  rejoin(m, conn) {
    if (m.conn && m.conn !== conn) { m.conn.member = m.conn.room = null; m.conn.close(4001, 'Signed in elsewhere'); }
    m.conn = conn; m.connected = true; conn.member = m; conn.room = this;
    if (m.out) this._bench(m); else { const { gone, bleedAt } = m; this.spawn(m, m.v && m.v.pos ? { ...m.v.pos, yaw: m.yaw || 0 } : pick(this.map.spawns)); Object.assign(m, { gone, bleedAt }); } /* arms do not grow back by reconnecting */ this.sync(); if (this.obj) this.sendObj(m); this.send(m, { t: 'fit', ...this.fit.all() });
    this.emit({ e: 'back', slot: m.slot });
  }
  drop(m) { // socket lost: hold the slot for a while
    m.echo = m.makes = false; m.tape.length = m.lines.length = m.made.length = 0;
    m.connected = false; m.conn = null; m.dcAt = this.now; m.ready = false; m.flags = 0; this._dropCell(m); this._letGo(m); this.fit.leave(m.slot, this.now); this.sync();
    this.emit({ e: 'lost', slot: m.slot }); if (!this.live.length && this.phase !== 'play') this.close();
  }
  remove(m) {
    if (!this.members.has(m.slot)) return; this._dropCell(m); this._letGo(m); this.fit.leave(m.slot, this.now); this.members.delete(m.slot); this.votes.delete(m.slot); this.games.delete(m.slot);
    if (m.conn) { m.conn.member = null; m.conn.room = null; }
    for (const o of this.all) o.muted.delete(m.slot);
    if (!this.all.length) return this.close(); this.sync(); if (this.inRound) this._checkEnd();
  }
  close() { for (const m of this.all) if (m.conn) { m.conn.member = m.conn.room = null; } this.members.clear(); this.srv.rooms.delete(this.code); }

  /** Out of the round: off to the lobby, in front of the screen. */
  _bench(m) { const G = getMap('gym'), n = this.all.filter((q) => q.out && q !== m).length; m.out = true; this.spawn(m, G.bench[n % G.bench.length], 'gym'); }
  spawn(m, at, map = this.mapId) {
    this.fit.leave(m.slot, this.now); silence(this, m); m.shot = null;
    if (m.lick) unlick(this, m); if (m.held?.hand === 2) unlick(this, m.held.by, true); m.holding = m.held = m.slack = null; m.gone = m.bleedAt = 0; if (map === this.mapId) m.out = false;
    m.epoch = (m.epoch + 1) & 255; m.yaw = at.yaw || 0; m.v = new MoveValidator(map, formOf(m)); m.v.reset(at, this.now); m.hist.length = 0; m.body = null; m.safe = m.ko = m.guard = 0; m.noFlagUntil = this.now + 500;
    this.send(m, { t: 'spawn', map, mode: m.out ? '' : this.mode, pos: { x: at.x, y: at.y, z: at.z }, yaw: m.yaw, epoch: m.epoch, role: formOf(m), game: m.out ? 'hunt' : this.game, turned: m.turned || undefined, ready: m.role === 'monster' && m.readyAt > this.now ? m.readyAt : undefined });
  }
  // ---------------------------------------------------------------- messaging
  send(m, o) { if (m.conn) m.conn.json(o); }
  emit(o) { const s = JSON.stringify({ t: 'ev', ...o }); for (const m of this.all) if (m.conn) m.conn.raw(s); }
  sync() {
    const base = { t: 'room', code: this.code, public: this.public, phase: this.phase, map: this.mapId, endsAt: this.endsAt, huntAt: this.huntAt || 0, host: this.host, mode: this.mode, game: this.game, votes: this.tally(), scary: this.scary(), games: Object.fromEntries(Object.keys(GAMES).map((g) => [g, [...this.games.values()].filter((v) => v === g).length])),
      players: this.all.map((m) => ({ slot: m.slot, name: m.profile.name, level: this.srv.level(m.profile), hush: this.srv.hush(m.profile), look: m.profile.loadout, role: m.role, alive: m.alive, escaped: m.escaped, ready: m.ready, on: m.connected, gone: m.gone || undefined, bleed: m.bleedAt || undefined, out: m.out || undefined, held: m.held && { by: m.held.by.slot, hand: m.held.hand, part: m.held.part, till: m.held.till } })).concat(this.dummies ? this.dummies.list() : [], this.mimic?.body ? [this.mimic.list()] : []) };
    const secret = this.all.some((q) => q.guise && q.role === 'monster'), n = this.members.size, look = (m) => (secret ? { ...base, players: base.players.map((p, i) => (i < n ? masked(this.members.get(p.slot), p, m) : p)) } : base); for (const m of this.all) this.send(m, { ...look(m), you: m.slot, odds: this.phase === 'lobby' || this.phase === 'countdown' ? this.odds(m) : undefined, muted: [...m.muted], gagged: m.gagged });
  }
  /** How many lots somebody has in the draw for who is the monster: one to begin with, none once they have been it, and one more for every round after that. */
  turn(m) { return this.turns.get(m.profile.id) ?? 1; }
  /** And what that comes to, in percent. */
  odds(m) { const l = this.live, all = l.reduce((s, q) => s + this.turn(q), 0); return l.length < 2 || !l.includes(m) ? undefined : Math.round(100 * (all ? this.turn(m) / all : 1 / l.length)); }
  get host() { const l = this.live.map((m) => m.slot); return l.length ? Math.min(...l) : -1; }
  /** Votes per map, either way of playing it: asking for horror never costs a map its place. */
  tally() { const t = {}; for (const v of this.votes.values()) t[v.map] = (t[v.map] || 0) + 1; return t; }
  /** How many of a map's votes are for horror mode. */
  scary() { const t = {}; for (const v of this.votes.values()) if (v.mode) t[v.map] = (t[v.map] || 0) + 1; return t; }

  // ---------------------------------------------------------------- client messages
  onMessage(m, d) {
    switch (d.t) {
      case 'ready': if (this.phase === 'lobby' || this.phase === 'countdown') { m.ready = !!d.v; this.sync(); } break;
      case 'vote': if (MAP_IDS.includes(d.map)) { this.votes.set(m.slot, { map: d.map, mode: modeOf(d) }); this.sync(); } break;
      case 'game': if (typeof d.k === 'string' && Object.hasOwn(GAMES, d.k)) { this.games.set(m.slot, d.k); this.sync(); } break;
      case 'shape': reshape(this, m, this.now); break;
      case 'explore': { // private rooms: walk a map freely, or try the monster out on practice dummies
        if (this.public || m.slot !== this.host || !['lobby', 'explore'].includes(this.phase)) return this.send(m, { t: 'err', m: 'Only the host of a private room can do that' });
        if (d.map === 'gym') { this.toLobby(); break; }
        if (!MAP_IDS.includes(d.map)) break; const beast = ['monster', 'shifter', 'fleemon'].includes(d.role), as = beast ? 'monster' : 'runner'; this.game = d.role === 'shifter' ? 'shifter' : ['flee', 'fleemon'].includes(d.role) ? 'flee' : 'hunt'; this.again = 0;
        this.phase = 'explore'; this.mode = modeOf(d); this.setMap(d.map); this.obj = null; this.all.forEach((q) => this._letGo(q)); { const s = shuffle(this.map.spawns); this.all.forEach((q, i) => { q.role = q === m ? as : 'runner'; q.guise = q.worn = null; q.readyAt = q.showAt = 0; q.turned = false; if (q === m && this.game === 'shifter') disguise(this, q); q.alive = true; q.g = { tags: 0 }; q.abilityAt = -1e9; q.boostUntil = 0; q.mimicAt = 0; const at = s[i % s.length]; this.spawn(q, q.role === 'monster' && !q.guise ? { ...at, y: at.y + 0.55 } : at); }); this.dummies = beast || this.game === 'flee' ? new Dummies(this.mapId, m.v.pos, this.now, beast ? undefined : 1) : null; } if (this.game === 'flee') this.obj = setUp(this); this.sync(); if (this.obj) this.all.forEach((q) => this.sendObj(q)); if (as === 'monster' && !GAMES[this.game].plain) this.send(m, { t: 'mimic', st: 'soon', ready: 0 }); break; }
      case 'fit': if (this.atHome(m)) this.fit.ask(m.slot, d, this.now); break;
      case 'grab': this.tryGrab(m, d); break;
      case 'grip': { const o = m.holding, k = o?.held.hand; if (!o || !m.body || this.game === 'flee') return; o.held.part = Object.hasOwn(PULL, d.part) && !(o.gone & GONE[d.part]) ? d.part : undefined; o.held.q0 = wring(m.body.hands[k].q, m.body.hands[1 - k].q); this.emit({ e: 'grip', slot: o.slot, by: m.slot, part: o.held.part }); break; }
      case 'rip': this.tryRip(m, d.how); break;
      case 'punch': punch(this, m, d); break;
      case 'mimic': this.sendMimic(m, d); break;
      case 'echo': m.echo = d.v === true; m.makes = m.echo && d.m === true; if (!m.echo) m.tape.length = m.lines.length = 0; if (!m.makes) m.made.length = 0; this.know(m); break; // may what they say be repeated? Nothing is kept until they say so, and nothing once they say no
      case 'line': this.keepLine(m, d); break;
      case 'kind': { const l = m.lines.find((q) => q.id !== undefined && q.id === d.id); if (l && (d.k === null || KIND.includes(d.k))) l.k = d.k; break; } // what kind of thing that line was, now that the ear has made it out
      case 'said': note(this, m, d); break; // what kind of thing they said just now, and no more than that: a mimic near them may want to answer
      case 'mash': wriggle(this, m); break;
      case 'drop': if (m.holding) this._letGo(m, d.vel); break;
      case 'toss': if (m.role === 'monster') this.emit({ e: 'toss', by: m.slot, hand: d.hand === 0 || d.hand === 1 ? d.hand : undefined, vel: cleanVel(d.vel) }); break;
      case 'ability': power(this, m, this.now); break;
      case 'check': press(this, m, d); break;
      case 'encore': encore(this, m, d.id, this.now); break;
      case 'mute': if (Number.isInteger(d.slot) && this.members.has(d.slot)) { if (d.v) m.muted.add(d.slot); else m.muted.delete(d.slot); this.sync(); } break;
      case 'report': {
        const o = this.members.get(d.slot); if (!o || o === m || o.reports.has(m.profile.id)) return;
        o.reports.add(m.profile.id); m.muted.add(o.slot);
        this.srv.report({ at: new Date().toISOString(), room: this.code, map: this.mapId, by: m.profile.id, target: o.profile.id, targetName: o.profile.name, reason: ['voice', 'cheating', 'harassment'].includes(d.reason) ? d.reason : 'other', strikes: o.strikes });
        if (o.reports.size >= Math.max(2, Math.ceil((this.all.length - 1) / 2))) { o.gagged = true; o.tape.length = o.lines.length = o.made.length = 0; }
        this.send(m, { t: 'note', m: 'Report sent. You will no longer hear them.' }); this.sync(); break;
      }
    }
  }
  onPose(m, p) {
    if (p.epoch !== m.epoch) return; const now = this.now;
    if (m.role !== 'ghost' && !m.alive) return;
    if (m.held) { m.fists = p.fists; this._carry(m, p.body); return; } // where they are is up to the hand that has them
    if (m.role !== 'ghost') {
      const why = m.v.check(p.body, now, this.doorTest && ((a, b) => this.doorState.some((s, i) => !s.open && s.closedAt && now - s.closedAt > 1200 && this.doorTest(i, a, b))));
      if (why) {
        if (now - m.strikeT > 30000) m.strikes = 0; m.strikes++; m.strikeT = now; this.srv.stats.rejected++; this.srv.stats.reasons[why] = (this.srv.stats.reasons[why] || 0) + 1;
        if (m.strikes > 25) { this.srv.log(`kick ${m.profile.id} ${why}`); const c = m.conn; this.remove(m); c.close(4003, 'Movement check failed'); return; }
        m.epoch = (m.epoch + 1) & 255; m.v.reset(m.v.pos, now); this.send(m, { t: 'correct', pos: m.v.pos, epoch: m.epoch, why }); return;
      }
      if (strays(m, p.body.head.p, now)) { m.epoch = (m.epoch + 1) & 255; m.v.reset(m.koPos, now); this.send(m, { t: 'correct', pos: m.koPos, epoch: m.epoch, why: 'out' }); return; }
    } else if (!m.v.w.inBounds(p.body.head.p, 1)) return;
    if (this.inRound && m.role === 'monster' && now < this.huntAt && dist(p.body.head.p, m.lair) > 4.5) { // still locked in the lair
      m.epoch = (m.epoch + 1) & 255; m.v.reset(m.lair, now); this.send(m, { t: 'correct', pos: m.lair, epoch: m.epoch, why: 'lair' }); return;
    }
    m.body = p.body; m.fists = p.fists; m.flags = p.flags & (CLIENT_FLAGS | (m.holding ? F_TEAR : 0) | (m.role === 'runner' || m.guise ? F_LIGHT : 0)); m.hist.push({ t: now, body: p.body }); if (m.role === 'runner') this.study(m, now); while (m.hist.length && now - m.hist[0].t > 700) m.hist.shift(); if (this.atHome(m)) this.fit.pose(m.slot, m.profile.name, p.body, now);
  }
  onVoice(m, data) {
    if (m.gagged || !m.body) return; if (!(this.now - m.spoke < 400)) m.began = this.now; m.spoke = this.now; const out = Buffer.allocUnsafe(data.length + 1); out[0] = 3; out[1] = m.slot; data.copy(out, 2, 1); const T = m.echo && data.length > 3 ? { s: data[1] | (data[2] << 8), d: Buffer.from(data), at: this.now, heard: [] } : null; if (T) { m.tape.push(T); while (this.now - m.tape[0].at > R.mimic.tape * 1000) m.tape.shift(); }
    for (const o of this.all) {
      if (o === m || !o.conn || !o.body || o.muted.has(m.slot) || (o.role === 'ghost') !== (m.role === 'ghost') || o.out !== m.out) continue;
      if (dist(o.body.head.p, m.body.head.p) > R.voiceRange) continue; o.conn.bin(out); T?.heard.push(o.slot);
    }
  }
  /** Somebody's own headset says a stretch of what they just said would pass for them: from packet a to packet b. Kept in memory for as long as they are in this room, never written down. */
  keepLine(m, d) {
    if (!m.echo || m.gagged || !Number.isInteger(d.a) || !Number.isInteger(d.b)) return; const n = (d.b - d.a) & 65535; if (n < 14 || n > 210) return; const pk = m.tape.filter((t) => ((t.s - d.a) & 65535) <= n); if (pk.length < n * 0.8) return; const heard = new Map(); for (const t of pk) for (const s of t.heard) heard.set(s, (heard.get(s) || 0) + 1);
    const near = m.body ? Math.min(99, ...hunters(this).filter((q) => q.body).map((q) => dist(q.body.head.p, m.body.head.p))) : 99, s = Math.max(0, Math.min(1, +d.s || 0)); store(this, m, { id: Number.isInteger(d.id) ? d.id : undefined, pk: pk.map((t) => t.d), at: this.now, ask: d.q === true, k: d.k === null || KIND.includes(d.k) ? d.k : undefined, s: s * (near < 9 ? 0.55 : 1) + (this.inRound ? 0.2 : 0), heard: new Set([...heard].filter(([, c]) => c > pk.length / 2).map(([k]) => k)), used: new Map(), times: 0 }); // said with the Hush at their heels: nobody says that calmly walking up
    this.know(m);
  }
  know(m) { this.send(m, { t: 'known', n: m.lines.length, made: m.made.length }); }
  /** How much of it could be said to somebody right now: nothing they have only just heard. */
  ripe(copy, prey) { const own = this.voiceOf(copy), self = copy === prey || own !== copy; return (own.made?.length || 0) + (own.lines || []).filter((l) => this.now - l.at > (self || l.heard.has(prey.slot) ? R.mimic.stale : 9000)).length; }
  /** A sentence somebody never said, made in their own headset out of words they did say, because they agreed to that. */
  onMade(m, data) {
    if (!m.makes || m.gagged || data.length > 4096) return; const q = readMade(data); if (!q || !KIND[q.kind]) return; if (q.first) m.part = { kind: q.kind, pk: [] }; const P = m.part; if (!P || P.kind !== q.kind || P.pk.length + q.pk.length > 210) { m.part = null; return; } P.pk.push(...q.pk.map((d) => Buffer.concat([Buffer.from([3, 0, 0]), d]))); if (!q.last) return; m.part = null; if (P.pk.length < 12) return;
    m.made.push({ pk: pack(P.pk), at: this.now, ask: false, k: KIND[P.kind], s: 0.8, made: true, heard: new Set(), used: new Map(), times: 0 }); if (m.made.length > R.mimic.made) m.made.splice(m.made.reduce((w, l, i, L) => (l.times > L[w].times ? i : w), 0), 1); this.know(m);
  }
  /** Whose words it uses. Trying things out alone, there are only dummies to look like, and they have never said anything: then whoever is there lends it theirs. */
  voiceOf(copy) { return this.phase === 'explore' && !copy.lines?.length && !copy.made?.length ? this.all.find((q) => q.lines.length || q.made.length) || copy : copy; }
  /** What it would say next, see server/talk.js. */
  lineFor(copy, prey, how) { return choose(this, copy, prey, how); }
  /** Watch how they move, for whoever may have to look like them. */
  study(m, now) { if (out(m, now) || (this.atHome(m) && (this.fit.beltUnder(m.body.head.p) >= 0 || now < (this.fit.down.get(m.slot) || 0)))) return; /* running on the spot is no way to stand about */ const p = m.body.head.p, h = m.v.w.sphereCast(p, 0.1, { x: 0, y: -1.6, z: 0 }); (m.habits ??= new Habits()).add(m.body, m.fists, m.flags, now, h ? h.t * 1.6 + 0.1 : 0); }

  // ---------------------------------------------------------------- round flow
  tick(dt) {
    const now = this.now;
    for (const m of this.all) if (!m.connected && now - m.dcAt > R.graceDisconnect * 1000) this.remove(m);
    if (!this.members.size) return; this.fit.step(dt, now); if (now > (this.settled || 0)) { this.settled = now + 1000; settle(this, now); }
    const live = this.live;
    if (this.phase === 'lobby') {
      const rdy = live.filter((m) => m.ready).length;
      // everyone ready, or a public lobby of 4+ where most are ready and have waited a while
      const most = this.public && live.length >= 4 && rdy >= live.length * 0.6; if (!most) this.waitSince = now;
      if (live.length >= R.minPlayers && (rdy === live.length || now - this.waitSince > 20000)) { this.phase = 'countdown'; this.endsAt = now + R.countdown * 1000 * (this.srv.fast || 1); this.sync(); }
    } else if (this.phase === 'countdown') {
      if (live.length < R.minPlayers || live.filter((m) => m.ready).length < live.length * 0.6) { this.phase = 'lobby'; this.waitSince = now; this.sync(); } else if (now >= this.endsAt) this.startRound();
    } else if (this.phase === 'play') this.tickRound(dt, now);
    else if (this.phase === 'explore') this.tickExplore(dt, now);
    else if (this.phase === 'results' && now >= this.endsAt) this.toLobby();
    if (this.map.doors.length) this.tickDoors(now);
    if ((this.snapT += dt) >= 1 / SNAP_HZ - 0.004) { this.snapT = 0; this.snapshot(now); }
  }
  toLobby() {
    this.phase = 'lobby'; this.obj = null; this.dummies = null; this.votes.clear(); this.games.clear(); this.mode = ''; this.game = 'hunt'; this.setMap('gym'); this.waitSince = this.now; for (const m of this.all) if (!m.connected) this.remove(m);
    this.all.forEach((m, i) => { m.habits = null; m.guise = m.worn = null; m.turned = false; m.role = 'runner'; m.alive = true; m.escaped = false; m.ready = false; this.spawn(m, this.map.spawns[i % this.map.spawns.length]); }); this.sync();
  }
  startRound() {
    const now = this.now, tally = this.tally(), top = Math.max(0, ...Object.values(tally)); const best = MAP_IDS.filter((k) => (tally[k] || 0) === top), id = pick(best), eager = (this.scary()[id] || 0) * 2 - (tally[id] || 0); this.mode = tally[id] && (eager > 0 || (eager === 0 && pick([true, false]))) ? 'horror' : ''; this.game = chosen(this.games.values()); this.setMap(id); // more want it than do not; a tie is a coin toss
    this.dummies = null; this.ripUntil = 0;
    const ps = this.live, W = ps.map((m) => this.turn(m)), all = W.reduce((s, v) => s + v, 0); let r = all ? randomInt(all) : 0; // whoever has just been it is not it again; everybody else a little more likely every round they are not
    const mon = (this.srv.pickMonster && this.srv.pickMonster(ps)) || (all ? ps.find((_, i) => (r -= W[i]) < 0) : pick(ps)); for (const m of ps) this.turns.set(m.profile.id, m === mon ? 0 : this.turn(m) + 1); const scale = this.srv.fast || 1;
    this.phase = 'play'; this.startAt = now; this.huntAt = now + headStart(this.game) * 1000 * scale; this.endsAt = this.huntAt + roundTime(this.game) * 1000;
    const sp = shuffle(this.map.spawns); let i = 0; const runners = ps.length - 1;
    const hidden = this.game === 'shifter'; for (const m of ps) { m.role = m === mon ? 'monster' : 'runner'; m.guise = m.worn = null; m.readyAt = 0; m.turned = false; m.showAt = this.huntAt; m.was0 = m === mon ? 'monster' : 'runner'; if (m === mon && hidden) disguise(this, m); m.alive = true; m.escaped = false; m.extract = 0; m.g = { survival: 0, relays: 0, cells: 0, tags: 0, escapes: 0 }; m.abilityAt = -1e9; m.boostUntil = 0; m.mimicAt = this.huntAt + R.mimic.first * 1000 * scale; const at = m === mon && !hidden ? pick(this.map.monsterSpawns) : sp[i++ % sp.length]; if (m === mon) m.lair = { ...at }; this.spawn(m, at); }
    const nR = relaysNeeded(runners), nC = cellsNeeded(runners);
    this.obj = this.game === 'infection' ? null : this.game === 'flee' ? setUp(this) : { relays: shuffle(this.map.relays.map((_, k) => k)).slice(0, nR).map((k) => ({ i: k, p: 0 })), cells: shuffle(this.map.cells.map((_, k) => k)).slice(0, nC).map((k) => ({ i: k, s: 'home', by: -1, pos: { ...this.map.cells[k] } })), gates: this.map.exits.map(() => 0), open: -1 };
    this.objSent = 0; this.runners0 = runners; this.sync(); if (this.obj) this.sendObj(); if (!hidden && powersOf(mon.profile.loadout, this.game).includes('mimic')) this.send(mon, { t: 'mimic', st: 'soon', ready: mon.mimicAt }); if (hidden) this.send(mon, { t: 'shape', name: mon.guise.name, own: true, ready: mon.showAt });
  }
  sendObj(to) { const o = this.obj.pcs ? layout(this.obj) : { t: 'obj', ...this.obj, relays: this.obj.relays.map((r) => ({ i: r.i, p: +r.p.toFixed(2) })) }; if (to) this.send(to, o); else for (const m of this.all) this.send(m, o); this.objDirty = false; this.objSent = this.now; }

  tickRound(dt, now) {
    tickPowers(this, now); tickChoir(this, now); if (this.game === 'infection') { for (const m of this.runnersAlive()) if (m.connected) m.g.survival += dt; this._tickHold(now); this._tickBleed(now); this.haunt(dt, now); plague(this, now); return this._checkEnd(now); }
    if (this.game === 'flee') { for (const m of this.runnersAlive()) if (m.connected) m.g.survival += dt; this._tickHold(now); this._tickBleed(now); this.haunt(dt, now); for (const m of this.all) if (m.role === 'ghost' && !m.out && now >= m.benchAt) { this._bench(m); this.sync(); } tickFlee(this, dt, now); return this._checkEnd(now); }
    this._tickHold(now); this._tickBleed(now); this.haunt(dt, now); for (const m of this.all) if (m.role === 'ghost' && !m.out && now >= m.benchAt) { this._bench(m); this.sync(); } // a moment to see what became of them first
    const O = this.obj, runners = this.runnersAlive().filter((m) => !m.held), H = this.map;
    for (const m of this.runnersAlive()) if (m.connected) m.g.survival += dt;
    // relays: lay a hand on the pad
    for (const r of O.relays) if (r.p < 1) {
      const P = H.relays[r.i], on = runners.filter((m) => m.body && m.connected && m.body.hands.some((h, i) => !(m.gone & (1 << i)) && dist(h.p, P) < R.relayReach));
      if (on.length) { r.p = Math.min(1, r.p + (dt / R.relayTime) * (on.length > 1 ? 1.6 : 1)); this.objDirty = true; if (r.p >= 1) { for (const m of on) m.g.relays++; this.emit({ e: 'relay', i: r.i, by: on.map((m) => m.slot) }); this._progress(); } }
    }
    // ember cells: touch to take, bring to any gate
    for (const c of O.cells) {
      if (c.s === 'home' || c.s === 'drop') { const m = runners.find((q) => q.body && q.connected && !O.cells.some((k) => k.by === q.slot) && (dist(q.body.head.p, c.pos) < R.cellReach || q.body.hands.some((h, i) => !(q.gone & (1 << i)) && dist(h.p, c.pos) < R.cellReach))); if (m) { c.s = 'carry'; c.by = m.slot; this.emit({ e: 'take', slot: m.slot }); this.objDirty = true; this.sendObj(); } }
      else if (c.s === 'carry') { const m = this.members.get(c.by); if (m && m.body && H.exits.some((e) => dist(e, m.body.head.p) < R.deliverReach)) { c.s = 'done'; c.by = -1; m.g.cells++; this.emit({ e: 'deliver', slot: m.slot }); this.sendObj(); this._progress(); } }
    }
    // extraction
    if (O.open >= 0) for (const m of runners) {
      if (m.body && m.connected && dist(H.exits[O.open], m.body.head.p) < R.extractReach) { m.extract += dt; if (m.extract >= R.extractTime) { m.escaped = true; m.g.escapes = 1; this._ghost(m); this.emit({ e: 'escape', slot: m.slot }); this.sync(); } } else m.extract = 0;
    }
    if (this.objDirty && now - this.objSent > 180) this.sendObj();
    this._checkEnd(now);
  }
  _progress() { const O = this.obj; if (O.open < 0 && O.relays.every((r) => r.p >= 1) && O.cells.every((c) => c.s === 'done')) { O.open = randomInt(this.map.exits.length); this.emit({ e: 'gate', i: O.open }); this.sendObj(); } }
  _dropCell(m) { if (!this.obj) return; for (const c of this.obj.cells) if (c.s === 'carry' && c.by === m.slot) { c.s = 'drop'; c.by = -1; const p = m.body ? m.body.head.p : m.v.pos; c.pos = { x: p.x, y: p.y - 0.3, z: p.z }; this.objDirty = true; } if (this.objDirty && this.members.size) this.sendObj(); }
  _ghost(m) { this._dropCell(m); m.alive = false; m.role = 'ghost'; m.bleedAt = 0; m.benchAt = this.now + R.benchAfter * 1000 * (this.srv.fast ? 0.3 : 1); this.send(m, { t: 'ghost' }); }

  // ---------------------------------------------------------------- the mimic
  /** Whatever goes wrong with it, the game goes on without it. */
  haunt(dt, now) { const M = this.mimic; if (!M) return; try { M.tick(dt, now); } catch (e) { this.srv.log(`mimic: ${e.stack || e}`); try { M.end('lost'); } catch { this.mimic = null; } } }
  /** Everybody the mimic has to fool, or can go after. */
  watchers() { return [...this.runnersAlive(), ...(this.dummies ? this.dummies.m.values() : [])].filter((m) => m.alive && m.connected && m.body); }
  /** The Hush sends one out; or, when exploring, somebody asks for one to come after them. */
  sendMimic(m, d) {
    const now = this.now, me = d.me === true; if (GAMES[this.game].plain) return; if (this.mimic && this.mimicFor !== m && m.role === 'monster' && !m.guise) return this.send(m, { t: 'note', m: 'Another monster has a mimic out. One at a time' }); if (this.mimic || !this.hunting || !m.body || (me ? this.phase !== 'explore' || m.role !== 'runner' || m.held : m.role !== 'monster' || this.game === 'shifter' || !powersOf(m.profile.loadout).includes('mimic') || now < m.mimicAt)) return; const L = this.watchers(), P = m.body.head.p; let prey = me ? m : null;
    if (!prey) { let bs = -1e9; for (const o of L) { if (o.held || o.bleedAt) continue; const alone = Math.min(20, ...L.filter((q) => q !== o).map((q) => dist(q.body.head.p, o.body.head.p))), far = dist(P, o.body.head.p), s = alone + (far < 9 ? -14 : 0) - Math.max(0, far - 45) * 0.4 + randomInt(100) / 25; if (s > bs) { bs = s; prey = o; } } } // whoever is most alone
    if (!prey) return this.send(m, { t: 'mimic', st: 'nobody', ready: m.mimicAt }); const real = (q) => q !== prey && q.body && q.connected, T = prey.body.head.p;
    // whose skin: somebody still running, best of all with something to say, and not standing next to them. Else somebody who is dead; else their own. In practice, one's own
    // While there is anybody else to look like, it never goes after the one it looks like: they would know. Only the last one left may meet themselves
    const rank = (q) => (q.lines?.length ? 5 : 0) + Math.min(3, q.lines?.length || 0) + (q.body ? Math.min(12, dist(q.body.head.p, T)) * 0.5 : -20) + randomInt(100) / 100, pick1 = (l) => l.map((q) => [rank(q), q]).sort((a, b) => b[0] - a[0])[0]?.[1], others = [...this.runnersAlive(), ...(this.dummies ? this.dummies.m.values() : [])].filter((q) => q !== prey && q.alive), copy = pick1(others.filter((q) => this.members.has(q.slot))) || pick1(others) || pick1(this.all.filter((q) => real(q) && q.role === 'ghost')) || prey, card = this.members.has(copy.slot) ? () => ({ name: copy.profile.name, level: this.srv.level(copy.profile), hush: this.srv.hush(copy.profile), look: { ...copy.profile.loadout } }) : () => ({ name: copy.name, level: 1, hush: 1, look: { ...copy.look } });
    const lair = this.monster ? null : [...this.map.monsterSpawns].sort((a, b) => dist(b, T) - dist(a, T))[0]; m.mimicAt = Infinity; this.mimicFor = m; this.mimic = new Mimic(this, me ? this.monster : m, copy, prey, { lair, card }); this.send(m, { t: 'mimic', st: 'out', as: this.mimic.card.name, to: prey.profile?.name || prey.name, me, lines: (this.voiceOf(copy).lines?.length || 0) + (this.voiceOf(copy).made?.length || 0), ripe: this.ripe(copy, prey), ready: -1 });
  }
  /** Tell whoever sent it how it is going. */
  whisper(st) { const m = this.mimicFor, M = this.mimic; if (m && M) this.send(m, { t: 'mimic', st, as: M.card.name, to: M.prey.profile?.name || M.prey.name, me: !M.owner || M.prey === m, ready: -1 }); }
  mimicOver(M, why, by, pos) {
    if (this.mimic !== M) return; const m = this.mimicFor, wait = this.phase === 'explore' ? 3 : why === 'nowhere' ? R.mimic.again : R.mimic.cooldown; if (m) { m.mimicAt = this.now + wait * 1000 * (this.srv.fast && this.srv.fast < 0.1 ? 0.1 : 1); if (why !== 'over') this.send(m, { t: 'mimic', st: why, as: M.card.name, to: M.prey.profile?.name || M.prey.name, by: by?.profile?.name || by?.name, me: !M.owner || M.prey === m, ready: m.mimicAt }); }
    this.mimic = this.mimicFor = null; if (pos) this.emit({ e: 'mimic', st: 'gone', why, slot: M.slot, to: M.prey.slot, by: by?.slot, name: M.card.name, look: M.card.look, pos }); this.sync();
  }

  // ---------------------------------------------------------------- the Hush's hands
  /** A grab claim is checked against rewound positions, reach, line of sight and cooldown. */
  tryGrab(m, d) {
    const now = this.now, o = this.target(d.slot), hand = d.hand ? 1 : 0;
    if (!this.hunting || m.role !== 'monster' || m.guise || m.holding || now - m.grabAt < R.grabCooldown * 1000 || !o || o === m || o.role !== 'runner' || !o.alive || !o.connected || (o.held && !o.held.by.puppet && !(o.held.hand === 2 && o.held.by === m)) || (m.lick && m.lick !== o) || now < (o.safe || 0) || !m.hist.length || !o.hist.length) return;
    const at = Math.min(now, Math.max(now - 450, Number(d.time) || now)); let th = o.hist[0]; for (const h of o.hist) if (Math.abs(h.t - at) < Math.abs(th.t - at)) th = h;
    const T = th.body.head.p, chest = { x: T.x, y: T.y - 0.25, z: T.z }; let best = 9;
    for (const h of m.hist) if (now - h.t < 220) best = Math.min(best, dist(h.body.hands[hand].p, T), dist(h.body.hands[hand].p, chest));
    const eye = m.body.head.p;
    if (best > R.grabRadius + 0.2 || !(lineClear(this.mapId, eye, T) || lineClear(this.mapId, eye, chest))) { this.srv.stats.grabRejected++; return; }
    if (m.lick) unlick(this, m, true); /* out of the tongue, into the hand */ else if (o.held) this.mimic?.end('done'); /* out of its hand, into ours */ if (this.members.has(o.slot)) this._dropCell(o); m.grabAt = now; m.holding = o; o.held = { by: m, hand, at: now, till: this.game === 'flee' ? clasp(o, now) : undefined }; if (o.body) this._carry(o, o.body);
    this.emit({ e: 'grab', slot: o.slot, by: m.slot, hand, till: o.held.till }); this.sync();
  }
  /** Pin a held player's body to the monster's hand, whatever their own client says. */
  _carry(o, body) {
    const by = o.held.by, iced = o.held.hand === 3, wrapped = o.held.hand === 2 || iced; if (!by.body && !iced) return; const h = iced ? podHead(by) : wrapped ? reeled(o, this.now) : heldHead(by.body.hands[o.held.hand].p), p = body.head.p, d = { x: h.x - p.x, y: h.y - p.y, z: h.z - p.z }, mv = (q) => ({ p: { x: q.p.x + d.x, y: q.p.y + d.y, z: q.p.z + d.z }, q: q.q });
    for (const q of body.hands) if (!(dist(q.p, p) < 1.7)) return; o.body = { head: { p: h, q: body.head.q }, hands: iced ? body.hands.map((q) => ({ p: inTube(by, mv(q).p), q: q.q })) : wrapped ? pinned(h, body.head.q) : body.hands.map(mv) }; o.flags = 0; o.hist.push({ t: this.now, body: o.body }); while (this.now - o.hist[0].t > 700) o.hist.shift();
  }
  _tickHold(now) { for (const m of hunters(this)) { const o = m.holding; if (!o) continue; if (o.body) this._carry(o, o.body); if (this.game === 'flee') strain(this, m, o, now); else if (now - o.held.at > R.holdMax * 1000) this._letGo(m); } } // where there are pods to carry them to, for longer, and they can do something about it
  /** The other hand has done its work: the head pulled off or the neck wrung, and they are dead; an arm or everything below the waist, and they bleed, wherever they get to with what they have left. */
  tryRip(m, how) {
    const now = this.now, o = m.holding; if (!o || !m.body || !this.hunting || this.game === 'flee') return; /* there, only the cold kills */ const [a, b] = m.body.hands, k = o.held.hand, part = o.held.part, snap = how === 'snap'; if (!snap && !Object.hasOwn(PULL, how)) how = 'head';
    if (now - o.held.at < R.holdMin * 1000 || (snap ? part !== 'head' || twistOf(wring(m.body.hands[k].q, m.body.hands[1 - k].q), o.held.q0) < R.snapTwist * 0.75 || dist(a.p, b.p) > 2 : dist(a.p, b.p) < R.ripSpread * 0.8 || (how !== 'head' && how !== part))) { this.srv.stats.ripRejected++; return; }
    if (GONE[how]) { o.gone |= GONE[how]; o.tornBy = m; o.bleedAt = bleedOut(now, o.bleedAt); o.held.at = now; o.held.part = undefined; this.emit({ e: 'limb', bleed: o.bleedAt, slot: o.slot, by: m.slot, hand: 1 - k, part: how, pos: o.body.head.p, look: this.lookOf(o) }); this.sync(); return; } // a fresh grip, to take the next one or finish it
    this._slay(m, o, how, k);
  }
  lookOf(o) { return this.members.has(o.slot) ? o.profile.loadout : o.look; }
  /** Those who are short of something have only so long. */
  _tickBleed(now) { for (const o of [...this.all, ...(this.dummies ? this.dummies.m.values() : [])]) if (o.bleedAt && now >= o.bleedAt && o.role === 'runner' && o.alive) this._slay(o.tornBy?.role === 'monster' && this.members.has(o.tornBy.slot) ? o.tornBy : this.monster, o, 'bled', o.held?.hand ?? 0); }
  _slay(m, o, how, k) {
    const now = this.now, pos = o.body?.head.p || o.v?.pos || o.pos, gone = o.gone; for (const q of hunters(this)) { if (q.holding === o) { q.holding = null; q.grabAt = now; } if (q.lick === o) unlick(this, q, true); } /* whoever's hand they die in, it is free again */ o.held = o.tornBy = null; if (m?.g.tags !== undefined) m.g.tags++; this.ripUntil = now + R.ripPause * 1000 * (this.srv.fast ? 0.2 : 1);
    this.emit({ e: 'rip', how, slot: o.slot, by: m?.slot ?? -1, hand: 1 - k, body: k, gone: gone || undefined, pos, look: this.lookOf(o) }); o.gone = o.bleedAt = 0;
    if (!this.members.has(o.slot)) this.dummies.kill(o, now); else if (this.inRound) this._ghost(o); else { o.alive = false; o.backAt = now + 3000; o.body = null; } // explore mode: back on their feet shortly
    this.sync(); this._checkEnd(now);
  }
  /** Release whoever m is holding, or m themself if held. Whoever has an arm left crawls on with that. */
  _letGo(m, vel, broke = false) {
    if (m.lick) unlick(this, m); if (m.held?.hand === 3) return thaw(this, m); if (m.held?.hand === 2) return unlick(this, m.held.by); const by = m.holding ? m : m.held?.by; if (!by) return; const o = by.holding, now = this.now, v = cleanVel(vel); by.holding = null; by.grabAt = now; const hd = heldHead(by.body ? by.body.hands[o.held.hand].p : o.body.head.p); o.slack = o.held.till && !broke ? { ms: o.held.till - now, at: now } : null; o.held = null;
    this._setDown(o, by, hd, v, broke);
  }
  /** Whoever was held is on their own again, on the holder's side of any wall. */
  _setDown(o, by, hd, v = { x: 0, y: 0, z: 0 }, broke = false) {
    const now = this.now; o.held = null; const e = by.body ? by.body.head.p : hd, d = { x: hd.x - e.x, y: hd.y - e.y, z: hd.z - e.z }, w = this.members.has(o.slot) ? o.v.w : this.dummies.w, hit = w.sphereCast(e, 0.2, d), k = hit ? hit.t : 1, pos = { x: e.x + d.x * k, y: e.y + d.y * k, z: e.z + d.z * k }; if (by.puppet) by.clearing(pos); // wherever a mimic got to with them, they can stand up there
    if (this.members.has(o.slot)) { o.epoch = (o.epoch + 1) & 255; o.v.reset(pos, now); o.hist.length = 0; this.send(o, { t: 'correct', pos, epoch: o.epoch, why: 'freed', vel: v }); } else this.dummies.free(o, pos, v);
    o.koPos = null; o.koAt = now; this.emit({ e: 'free', slot: o.slot, by: by.slot, broke: broke || undefined }); this.sync();
  }
  tickExplore(dt, now) {
    tickPowers(this, now); tickChoir(this, now); this._tickHold(now); this._tickBleed(now); this.haunt(dt, now); if (this.obj?.pcs) { tickFlee(this, dt, now); if (this.again && now > this.again) { this.again = 0; this.obj = setUp(this); for (const q of this.all) this.sendObj(q); } if (this.dummies && !hunters(this).length) practise(this, now); } for (const m of this.all) if (!m.alive && now > m.backAt) { m.alive = true; this.spawn(m, pick(this.map.spawns)); this.sync(); }
    if (this.dummies && this.dummies.tick(dt, now, hunters(this).find((m) => m.body && !m.guise)?.body.head.p, screaming(this, now))) this.sync();
  }
  _checkEnd(now = this.now) {
    if (!this.inRound) return; const left = this.runnersAlive(), esc = this.all.filter((m) => m.escaped).length; if (this.game === 'infection') { if (!left.length) return now < this.ripUntil ? undefined : this.endRound('spread'); if (!hunters(this).length && !risers(this).length) return this.endRound('monsterleft'); if (now >= this.endsAt) return this.endRound('time'); return; }
    if (!this.monster) return this.endRound('monsterleft'); if (!left.length && now < this.ripUntil) return; if (!left.length) return this.endRound(esc * 2 >= this.runners0 && esc > 0 ? 'escaped' : 'snuffed'); if (now >= this.endsAt) return this.endRound(this.game === 'flee' ? 'late' : 'time');
  }
  endRound(why) {
    // The Hush has only so long: whoever is still alive when time runs out has won.
    this.mimic?.end('over'); for (const m of this.all) { this._letGo(m); silence(this, m); }
    const won = why === 'snuffed' || why === 'spread' || why === 'late' ? 'monster' : 'runners'; this.phase = 'results'; this.endsAt = this.now + R.results * 1000 * (this.srv.fast || 1);
    const rows = this.all.filter((m) => m.g.survival !== undefined).map((m) => {
      const was = m.was0, caught = this.game === 'infection' && was === 'runner' && m.role !== 'runner'; m.g.win = was === 'monster' ? won === 'monster' : caught ? false : m.escaped || why === 'monsterleft' || (why === 'time' && m.alive); m.g.distance = m.v ? m.v.travel : 0;
      const gain = this.srv.profiles.award(m.profile, m.g, was); this.send(m, { t: 'reward', ...gain }); this.send(m, this.srv.profiles.card(m.profile));
      const r = { slot: m.slot, name: m.profile.name, role: was, caught: caught || undefined, escaped: m.escaped, alive: m.alive && !caught, survival: Math.round(m.g.survival), tags: m.g.tags, relays: m.g.relays, cells: m.g.cells, xp: was === 'monster' ? gain.hush : gain.xp }; m.g = {}; return r;
    });
    this.obj = null; this.emit({ e: 'end', why, won, rows, game: this.game }); this.sync();
  }

  // ---------------------------------------------------------------- doors and snapshots
  tickDoors(now) {
    const D = this.map.doors, S = this.doorState;
    if (now > this.nextJam && this.phase === 'play') { this.nextJam = now + 28000 + randomInt(20000); const i = randomInt(D.length); if (!this.all.some((m) => m.body && Math.hypot(m.body.head.p.x - D[i].x, m.body.head.p.z - D[i].z) < 2)) { S[i].jam = now + 11000; this.emit({ e: 'jam', i }); } }
    D.forEach((d, i) => {
      const s = S[i], near = this.all.some((m) => m.body && m.role !== 'ghost' && Math.hypot(m.body.head.p.x - d.x, m.body.head.p.y - d.y - 1, m.body.head.p.z - d.z) < 3.6); if (near) s.near = now;
      const open = now > s.jam && now - s.near < 1600; if (s.open && !open) s.closedAt = now; if (!s.closedAt && !open) s.closedAt = now; s.open = open;
    });
  }
  snapshot(now) {
    let doors = 0; this.doorState.forEach((s, i) => { if (s.open) doors |= 1 << i; });
    const list = this.all.filter((m) => m.body && m.connected).map((m) => ({ slot: m.slot, body: m.body, m, fists: m.fists, flags: m.flags | (now < m.boostUntil ? F_BOOST : 0) | (m.role === 'ghost' ? F_GHOST : 0) | (this.obj && this.obj.cells.some((c) => c.by === m.slot) ? F_CARRY : 0) })).concat(this.dummies ? this.dummies.snap() : [], this.mimic ? this.mimic.snap() : []);
    const show = this.inRound && this.game !== 'flee' && revealed(now + 400, this.huntAt) + revealed(now, this.huntAt) > 0; // everyone, however far off, and a moment early
    for (const m of this.all) {
      if (!m.conn) continue; const ghost = m.role === 'ghost';
      m.conn.bin(encodeSnap(now, doors, list.filter((e) => e.m !== m && (ghost || e.m.role !== 'ghost') && (ghost || !m.body || !this.inRound || show || e.m.scream /* heard everywhere, so everybody has to know where it is */ || dist(e.body.head.p, m.body.head.p) < R.interestRange))), true);
    }
  }
}
