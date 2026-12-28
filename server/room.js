// One lobby: membership, round state machine, objectives, tagging, voice routing. 30 Hz.
import { randomInt } from 'node:crypto';
import { RULES as R, ROLES, relaysNeeded, cellsNeeded } from '../shared/rules.js';
import { MAP_IDS, getMap } from '../shared/maps/index.js';
import { encodeSnap, F_BOOST, F_CARRY, F_GHOST, F_LTOUCH, F_RTOUCH, F_GROUND, SNAP_HZ } from '../shared/protocol.js';
import { dist } from '../shared/math.js';
import { MoveValidator, lineClear, doorTester } from './validate.js';

const pick = (a) => a[randomInt(a.length)];
const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const CLIENT_FLAGS = F_LTOUCH | F_RTOUCH | F_GROUND;

export class Room {
  constructor(srv, code, isPublic) {
    this.srv = srv; this.code = code; this.public = isPublic; this.members = new Map(); // slot -> member
    this.lastMonster = null; this.votes = new Map(); this.snapT = 0; this.doorState = []; this.setMap('gym'); this.phase = 'lobby'; this.endsAt = 0; this.obj = null; this.waitSince = 0;
  }
  get now() { return this.srv.now(); }
  get all() { return [...this.members.values()]; }
  get live() { return this.all.filter((m) => m.connected); }
  runnersAlive() { return this.all.filter((m) => m.role === 'runner' && m.alive); }
  get monster() { return this.all.find((m) => m.role === 'monster'); }
  get inRound() { return this.phase === 'play'; }

  setMap(id) {
    this.mapId = id; this.map = getMap(id); this.doorTest = this.map.doors.length ? doorTester(this.map) : null;
    this.doorState = this.map.doors.map(() => ({ open: false, near: 0, closedAt: 0, jam: 0 })); this.nextJam = this.now + 30000;
  }

  // ---------------------------------------------------------------- membership
  add(conn) {
    let slot = 0; while (this.members.has(slot)) slot++;
    const m = { slot, conn, profile: conn.profile, connected: true, dcAt: 0, role: 'runner', alive: true, escaped: false, ready: false, epoch: 0, flags: 0, body: null, hist: [], muted: new Set(), reports: new Set(), gagged: false, g: {}, abilityAt: -1e9, boostUntil: 0, tagAt: 0, extract: 0, strikes: 0, strikeT: 0, v: null };
    this.members.set(slot, m); conn.member = m; conn.room = this;
    if (this.phase === 'play' || this.phase === 'results') { m.role = 'ghost'; m.alive = false; }
    this.spawn(m, this.mapId === 'gym' ? this.map.spawns[slot % this.map.spawns.length] : pick(this.map.spawns));
    this.sync(); if (this.obj) this.sendObj(m); return m;
  }
  rejoin(m, conn) {
    if (m.conn && m.conn !== conn) { m.conn.member = m.conn.room = null; m.conn.close(4001, 'Signed in elsewhere'); }
    m.conn = conn; m.connected = true; conn.member = m; conn.room = this;
    this.spawn(m, m.v && m.v.pos ? { ...m.v.pos, yaw: m.yaw || 0 } : pick(this.map.spawns)); this.sync(); if (this.obj) this.sendObj(m);
    this.emit({ e: 'back', slot: m.slot });
  }
  drop(m) { // socket lost: hold the slot for a while
    m.connected = false; m.conn = null; m.dcAt = this.now; m.ready = false; m.flags = 0; this._dropCell(m); this.sync();
    this.emit({ e: 'lost', slot: m.slot }); if (!this.live.length && this.phase !== 'play') this.close();
  }
  remove(m) {
    if (!this.members.has(m.slot)) return; this._dropCell(m); this.members.delete(m.slot); this.votes.delete(m.slot);
    if (m.conn) { m.conn.member = null; m.conn.room = null; }
    for (const o of this.all) o.muted.delete(m.slot);
    if (!this.all.length) return this.close(); this.sync(); if (this.inRound) this._checkEnd();
  }
  close() { for (const m of this.all) if (m.conn) { m.conn.member = m.conn.room = null; } this.members.clear(); this.srv.rooms.delete(this.code); }

  spawn(m, at) {
    m.epoch = (m.epoch + 1) & 255; m.yaw = at.yaw || 0; m.v = new MoveValidator(this.mapId, m.role); m.v.reset(at, this.now); m.hist.length = 0; m.body = null; m.noFlagUntil = this.now + 500;
    this.send(m, { t: 'spawn', map: this.mapId, pos: { x: at.x, y: at.y, z: at.z }, yaw: m.yaw, epoch: m.epoch, role: m.role });
  }
  // ---------------------------------------------------------------- messaging
  send(m, o) { if (m.conn) m.conn.json(o); }
  emit(o) { const s = JSON.stringify({ t: 'ev', ...o }); for (const m of this.all) if (m.conn) m.conn.raw(s); }
  sync() {
    const base = { t: 'room', code: this.code, public: this.public, phase: this.phase, map: this.mapId, endsAt: this.endsAt, huntAt: this.huntAt || 0, host: this.host, votes: this.tally(),
      players: this.all.map((m) => ({ slot: m.slot, name: m.profile.name, level: this.srv.level(m.profile), look: m.profile.loadout, role: m.role, alive: m.alive, escaped: m.escaped, ready: m.ready, on: m.connected })) };
    for (const m of this.all) this.send(m, { ...base, you: m.slot, muted: [...m.muted], gagged: m.gagged });
  }
  get host() { const l = this.live.map((m) => m.slot); return l.length ? Math.min(...l) : -1; }
  tally() { const t = {}; for (const v of this.votes.values()) t[v] = (t[v] || 0) + 1; return t; }

  // ---------------------------------------------------------------- client messages
  onMessage(m, d) {
    switch (d.t) {
      case 'ready': if (this.phase === 'lobby' || this.phase === 'countdown') { m.ready = !!d.v; this.sync(); } break;
      case 'vote': if (MAP_IDS.includes(d.map)) { this.votes.set(m.slot, d.map); this.sync(); } break;
      case 'explore': // private rooms: walk a map with no monster
        if (this.public || m.slot !== this.host || !['lobby', 'explore'].includes(this.phase)) return this.send(m, { t: 'err', m: 'Only the host of a private room can do that' });
        if (d.map === 'gym') { this.toLobby(); break; }
        if (!MAP_IDS.includes(d.map)) break;
        this.phase = 'explore'; this.setMap(d.map); { const s = shuffle(this.map.spawns); this.all.forEach((q, i) => { q.role = 'runner'; q.alive = true; this.spawn(q, s[i % s.length]); }); } this.sync(); break;
      case 'tag': this.tryTag(m, d); break;
      case 'ability': {
        const n = this.now; if (!this.inRound || m.role !== 'monster' || n < this.huntAt || n < m.abilityAt + R.ability.cooldown * 1000) return;
        m.abilityAt = n; m.boostUntil = m.v.boostUntil = n + R.ability.duration * 1000 + 250; this.emit({ e: 'ability', slot: m.slot, until: n + R.ability.duration * 1000, ready: n + R.ability.cooldown * 1000 }); break;
      }
      case 'mute': if (Number.isInteger(d.slot) && this.members.has(d.slot)) { if (d.v) m.muted.add(d.slot); else m.muted.delete(d.slot); this.sync(); } break;
      case 'report': {
        const o = this.members.get(d.slot); if (!o || o === m || o.reports.has(m.profile.id)) return;
        o.reports.add(m.profile.id); m.muted.add(o.slot);
        this.srv.report({ at: new Date().toISOString(), room: this.code, map: this.mapId, by: m.profile.id, target: o.profile.id, targetName: o.profile.name, reason: ['voice', 'cheating', 'harassment'].includes(d.reason) ? d.reason : 'other', strikes: o.strikes });
        if (o.reports.size >= Math.max(2, Math.ceil((this.all.length - 1) / 2))) o.gagged = true;
        this.send(m, { t: 'note', m: 'Report sent. You will no longer hear them.' }); this.sync(); break;
      }
    }
  }
  onPose(m, p) {
    if (p.epoch !== m.epoch) return; const now = this.now;
    if (m.role !== 'ghost') {
      const why = m.v.check(p.body, now, this.doorTest && ((a, b) => this.doorState.some((s, i) => !s.open && s.closedAt && now - s.closedAt > 1200 && this.doorTest(i, a, b))));
      if (why) {
        if (now - m.strikeT > 30000) m.strikes = 0; m.strikes++; m.strikeT = now; this.srv.stats.rejected++; this.srv.stats.reasons[why] = (this.srv.stats.reasons[why] || 0) + 1;
        if (m.strikes > 25) { this.srv.log(`kick ${m.profile.id} ${why}`); const c = m.conn; this.remove(m); c.close(4003, 'Movement check failed'); return; }
        m.epoch = (m.epoch + 1) & 255; m.v.reset(m.v.pos, now); this.send(m, { t: 'correct', pos: m.v.pos, epoch: m.epoch, why }); return;
      }
    } else if (!m.v.w.inBounds(p.body.head.p, 1)) return;
    if (this.inRound && m.role === 'monster' && now < this.huntAt && dist(p.body.head.p, m.lair) > 3.2) { // still locked in the lair
      m.epoch = (m.epoch + 1) & 255; m.v.reset(m.lair, now); this.send(m, { t: 'correct', pos: m.lair, epoch: m.epoch, why: 'lair' }); return;
    }
    m.body = p.body; m.flags = p.flags & CLIENT_FLAGS; m.hist.push({ t: now, body: p.body }); while (m.hist.length && now - m.hist[0].t > 700) m.hist.shift();
  }
  onVoice(m, data) {
    if (m.gagged || !m.body) return; const out = Buffer.allocUnsafe(data.length + 1); out[0] = 3; out[1] = m.slot; data.copy(out, 2, 1);
    for (const o of this.all) {
      if (o === m || !o.conn || !o.body || o.muted.has(m.slot) || (o.role === 'ghost') !== (m.role === 'ghost')) continue;
      if (dist(o.body.head.p, m.body.head.p) > R.voiceRange) continue; o.conn.bin(out);
    }
  }

  // ---------------------------------------------------------------- round flow
  tick(dt) {
    const now = this.now;
    for (const m of this.all) if (!m.connected && now - m.dcAt > R.graceDisconnect * 1000) this.remove(m);
    if (!this.members.size) return;
    const live = this.live;
    if (this.phase === 'lobby') {
      const rdy = live.filter((m) => m.ready).length;
      // everyone ready, or a public lobby of 4+ where most are ready and have waited a while
      const most = this.public && live.length >= 4 && rdy >= live.length * 0.6; if (!most) this.waitSince = now;
      if (live.length >= R.minPlayers && (rdy === live.length || now - this.waitSince > 20000)) { this.phase = 'countdown'; this.endsAt = now + R.countdown * 1000 * (this.srv.fast || 1); this.sync(); }
    } else if (this.phase === 'countdown') {
      if (live.length < R.minPlayers || live.filter((m) => m.ready).length < live.length * 0.6) { this.phase = 'lobby'; this.waitSince = now; this.sync(); } else if (now >= this.endsAt) this.startRound();
    } else if (this.phase === 'play') this.tickRound(dt, now);
    else if (this.phase === 'results' && now >= this.endsAt) this.toLobby();
    if (this.map.doors.length) this.tickDoors(now);
    if ((this.snapT += dt) >= 1 / SNAP_HZ - 0.004) { this.snapT = 0; this.snapshot(now); }
  }
  toLobby() {
    this.phase = 'lobby'; this.obj = null; this.votes.clear(); this.setMap('gym'); this.waitSince = this.now; for (const m of this.all) if (!m.connected) this.remove(m);
    this.all.forEach((m, i) => { m.role = 'runner'; m.alive = true; m.escaped = false; m.ready = false; this.spawn(m, this.map.spawns[i % this.map.spawns.length]); }); this.sync();
  }
  startRound() {
    const now = this.now, tally = this.tally(), top = Math.max(0, ...Object.values(tally)); const best = MAP_IDS.filter((k) => (tally[k] || 0) === top); this.setMap(pick(best));
    const ps = this.live; let pool = ps.filter((m) => m.profile.id !== this.lastMonster); if (ps.length < 3 || !pool.length) pool = ps; // random, but not twice running
    const mon = (this.srv.pickMonster && this.srv.pickMonster(ps)) || pick(pool); this.lastMonster = mon.profile.id; const scale = this.srv.fast || 1;
    this.phase = 'play'; this.startAt = now; this.huntAt = now + R.headStart * 1000 * scale; this.endsAt = now + (R.roundTime + R.headStart) * 1000;
    const sp = shuffle(this.map.spawns); let i = 0; const runners = ps.length - 1;
    for (const m of ps) { m.role = m === mon ? 'monster' : 'runner'; m.alive = true; m.escaped = false; m.extract = 0; m.g = { survival: 0, relays: 0, cells: 0, tags: 0, escapes: 0 }; m.abilityAt = -1e9; m.boostUntil = 0; const at = m === mon ? pick(this.map.monsterSpawns) : sp[i++ % sp.length]; if (m === mon) m.lair = { ...at }; this.spawn(m, at); }
    const nR = relaysNeeded(runners), nC = cellsNeeded(runners);
    this.obj = { relays: shuffle(this.map.relays.map((_, k) => k)).slice(0, nR).map((k) => ({ i: k, p: 0 })), cells: shuffle(this.map.cells.map((_, k) => k)).slice(0, nC).map((k) => ({ i: k, s: 'home', by: -1, pos: { ...this.map.cells[k] } })), gates: this.map.exits.map(() => 0), open: -1 };
    this.objSent = 0; this.runners0 = runners; this.sync(); this.sendObj();
  }
  sendObj(to) { const o = { t: 'obj', ...this.obj, relays: this.obj.relays.map((r) => ({ i: r.i, p: +r.p.toFixed(2) })) }; if (to) this.send(to, o); else for (const m of this.all) this.send(m, o); this.objDirty = false; this.objSent = this.now; }

  tickRound(dt, now) {
    const O = this.obj, runners = this.runnersAlive(), H = this.map;
    for (const m of runners) if (m.connected) m.g.survival += dt;
    // relays: lay a hand on the pad
    for (const r of O.relays) if (r.p < 1) {
      const P = H.relays[r.i], on = runners.filter((m) => m.body && m.connected && m.body.hands.some((h) => dist(h.p, P) < R.relayReach));
      if (on.length) { r.p = Math.min(1, r.p + (dt / R.relayTime) * (on.length > 1 ? 1.6 : 1)); this.objDirty = true; if (r.p >= 1) { for (const m of on) m.g.relays++; this.emit({ e: 'relay', i: r.i, by: on.map((m) => m.slot) }); this._progress(); } }
    }
    // ember cells: touch to take, bring to any gate
    for (const c of O.cells) {
      if (c.s === 'home' || c.s === 'drop') { const m = runners.find((q) => q.body && q.connected && !O.cells.some((k) => k.by === q.slot) && (dist(q.body.head.p, c.pos) < R.cellReach || q.body.hands.some((h) => dist(h.p, c.pos) < R.cellReach))); if (m) { c.s = 'carry'; c.by = m.slot; this.emit({ e: 'take', slot: m.slot }); this.objDirty = true; this.sendObj(); } }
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
  _ghost(m) { this._dropCell(m); m.alive = false; m.role = 'ghost'; this.send(m, { t: 'ghost' }); }

  /** Hit claims are checked against rewound positions, reach, line of sight and cooldown. */
  tryTag(m, d) {
    const now = this.now, o = this.members.get(d.slot);
    if (!this.inRound || m.role !== 'monster' || now < this.huntAt || now - m.tagAt < R.tagCooldown * 1000 || !o || o.role !== 'runner' || !o.alive || !o.connected || !m.hist.length || !o.hist.length) return;
    const at = Math.min(now, Math.max(now - 450, Number(d.time) || now)); let th = o.hist[0]; for (const h of o.hist) if (Math.abs(h.t - at) < Math.abs(th.t - at)) th = h;
    const T = th.body.head.p, chest = { x: T.x, y: T.y - 0.32, z: T.z }; let best = 9;
    for (const h of m.hist) if (now - h.t < 220) for (const k of h.body.hands) best = Math.min(best, dist(k.p, T), dist(k.p, chest));
    const eye = m.body.head.p;
    if (best > R.tagRadius + 0.2 || !(lineClear(this.mapId, eye, T) || lineClear(this.mapId, eye, chest))) { this.srv.stats.tagRejected++; return; }
    m.tagAt = now; m.g.tags++; const pos = o.body.head.p; this._ghost(o); this.emit({ e: 'tag', slot: o.slot, by: m.slot, pos }); this.sync(); this._checkEnd(now);
  }
  _checkEnd(now = this.now) {
    if (!this.inRound) return; const left = this.runnersAlive(), esc = this.all.filter((m) => m.escaped).length, mon = this.monster;
    if (!mon) return this.endRound('monsterleft'); if (!left.length) return this.endRound(esc * 2 >= this.runners0 && esc > 0 ? 'escaped' : 'snuffed'); if (now >= this.endsAt) return this.endRound('time');
  }
  endRound(why) {
    // Time running out goes to the monster: hiding forever is not a win.
    const won = why === 'escaped' || why === 'monsterleft' ? 'runners' : 'monster'; this.phase = 'results'; this.endsAt = this.now + R.results * 1000 * (this.srv.fast || 1);
    const rows = this.all.filter((m) => m.g.survival !== undefined).map((m) => {
      const was = m.profile.id === this.lastMonster && (m.role === 'monster') ? 'monster' : 'runner'; m.g.win = was === 'monster' ? won === 'monster' : m.escaped || why === 'monsterleft'; m.g.distance = m.v ? m.v.travel : 0;
      const gain = this.srv.profiles.award(m.profile, m.g); this.send(m, { t: 'reward', ...gain }); this.send(m, { t: 'profile', p: this.srv.profiles.view(m.profile) });
      const r = { slot: m.slot, name: m.profile.name, role: was, escaped: m.escaped, alive: m.alive, survival: Math.round(m.g.survival), tags: m.g.tags, relays: m.g.relays, cells: m.g.cells, xp: gain.xp }; m.g = {}; return r;
    });
    this.obj = null; this.emit({ e: 'end', why, won, rows }); this.sync();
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
    const list = this.all.filter((m) => m.body && m.connected).map((m) => ({ slot: m.slot, body: m.body, m, flags: m.flags | (now < m.boostUntil ? F_BOOST : 0) | (m.role === 'ghost' ? F_GHOST : 0) | (this.obj && this.obj.cells.some((c) => c.by === m.slot) ? F_CARRY : 0) }));
    for (const m of this.all) {
      if (!m.conn) continue; const ghost = m.role === 'ghost';
      m.conn.bin(encodeSnap(now, doors, list.filter((e) => e.m !== m && (ghost || e.m.role !== 'ghost') && (ghost || !m.body || !this.inRound || dist(e.body.head.p, m.body.head.p) < R.interestRange))), true);
    }
  }
}
