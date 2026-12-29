// The game loop: tracking -> locomotion -> network -> world -> render.
import * as THREE from 'three';
import { Locomotor, DEFAULTS } from '../shared/locomotion.js'; import { makeWorld } from '../shared/mapkit.js'; import { getMap, ALL_MAPS, MAP_NAMES } from '../shared/maps/index.js'; import { MASK_MONSTER, MASK_RUNNER } from '../shared/collision.js';
import { RULES, ROLES, FLAMES, heldHead } from '../shared/rules.js'; import { Props, RED } from './props.js'; import { Eerie } from './eerie.js'; import { encodePose, POSE_HZ, F_LTOUCH, F_RTOUCH, F_BOOST, F_CARRY, F_GROUND, F_GHOST, F_TEAR } from '../shared/protocol.js'; import { clamp, dist } from '../shared/math.js';
import { settings, save, cycle } from './settings.js'; import { LevelView, U, loadTextures, prefetch, Mirror } from './world.js'; import { Avatars, Sparks } from './avatars.js'; import { Sound } from './audio.js'; import { Voice } from './voice.js'; import { Net } from './net.js'; import { UI } from './ui.js';
const V = (o) => new THREE.Vector3(o?.x || 0, o?.y || 0, o?.z || 0), $ = (id) => document.getElementById(id), UP = new THREE.Vector3(0, 1, 0);

class App {
  constructor() {
    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', alpha: false })); r.xr.enabled = true; r.xr.setReferenceSpaceType('local-floor'); r.xr.setFramebufferScaleFactor(settings.res); r.info.autoReset = false; r.setSize(320, 200, false); document.body.append(r.domElement); r.domElement.setAttribute('aria-hidden', 'true');
    this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = true; this.rig = new THREE.Group(); this.camera = new THREE.PerspectiveCamera(80, 1, 0.05, 120); this.rig.add(this.camera); this.scene.add(this.rig);
    this.level = new LevelView(this.scene); this.avatars = new Avatars(this.scene); this.sparks = new Sparks(this.scene); this.props = new Props(new Sparks(this.scene, 640, true)); this.props.sound = (n, p, v) => this.sound.play(n, p, { vol: v, ref: 2, rate: 0.85 + Math.random() * 0.35 }); this.mirror = new Mirror(this.scene); this.avatars.reflect(this.mirror.g); this.eerie = new Eerie(this); this.gory = {}; this.sound = new Sound(); this.net = new Net(); this.voice = new Voice(this.sound, this.net); this.ui = new UI(this, this.rig, this.camera);
    this.role = 'runner'; this.epoch = 0; this.peers = {}; this.room = null; this.obj = null; this.profile = null; this.results = null; this.reward = null; this.abilityReady = 0; this.abilityUntil = 0; this.calibrated = settings.eye > 0; this.worlds = {}; this.raw = { head: null, hands: [null, null], aims: [null, null], trig: [false, false], sq: [false, false] };
    this.quality = 1; this.slow = 0; this.good = 0; this.poseT = 0; this.fade = 1; this.fadeTo = 0; this.stats = { frames: 0, cpu: 0, worst: 0 }; this.doorK = []; this.mapId = null; this._veil(); this._wire(); window.__hr = this;
  }
  /** Black fade for teleports plus the optional comfort vignette, one small draw. */
  _veil() { this.veil = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false, uniforms: { f: { value: 1 }, v: { value: 0 }, c: { value: new THREE.Color(0, 0, 0) } }, vertexShader: 'varying vec3 p; void main(){ p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'uniform float f,v; uniform vec3 c; varying vec3 p; void main(){ float a=acos(clamp(-normalize(p).z,-1.,1.)); gl_FragColor=vec4(c,max(f,v*smoothstep(.95-.42*v,1.12-.36*v,a))); }' })); this.veil.renderOrder = 40; this.veil.frustumCulled = false; this.camera.add(this.veil); }

  async boot() {
    const st = (t, bad) => { $('status').textContent = t; $('status').classList.toggle('bad', !!bad); };
    try { await Promise.all([loadTextures(this.renderer), prefetch('gorilla').then((b) => this.avatars.load(b)), ...ALL_MAPS.map(prefetch)]); for (const id of ALL_MAPS) { this.world(id); await new Promise((r) => setTimeout(r)); } await this.loadMap('gym'); const s = getMap('gym').spawns[0]; this.loco = new Locomotor(this.worlds.gym, { jumpMultiplier: settings.jump, restHeight: settings.stance }); this.pending = { pos: s, yaw: s.yaw }; } catch (e) { console.error(e); st('The game could not load. Check your connection and reload the page.', true); return; }
    this.net.connect(); const b = $('enter'), ok = navigator.xr && (await navigator.xr.isSessionSupported('immersive-vr').catch(() => false));
    $('mic').onclick = async () => { await this.sound.start().catch((e) => console.error('Audio unavailable:', e)); await this.voice.enableMic(); const s = this.voice.state; $('mic').textContent = s === 'on' ? 'Voice chat is on' : 'Turn on voice chat'; $('mic').disabled = s === 'on'; if (s === 'denied') st('The browser blocked the microphone. Allow it in the site settings, then try again. You can still play and listen.', true); else if (s !== 'on') st('This browser cannot send voice. You can still play and listen.', true); };
    if (!ok) { b.textContent = 'Needs a VR headset'; st(!window.isSecureContext ? 'VR only works over a secure address. Open this page with https://.' : `Open ${location.host} in the browser on your Meta Quest to play.`, true); return; } b.disabled = false; b.textContent = 'Enter VR'; st('Ready. Put your headset on and press Enter VR.'); b.onclick = () => this.enter().catch((e) => st(`VR could not start: ${e.message}`, true)); this.say = st;
  }
  async enter() {
    if (this.session) return; const s = await navigator.xr.requestSession('immersive-vr', { requiredFeatures: ['local-floor'], optionalFeatures: ['layers', 'high-fixed-foveation-level'] }); this.session = s; this.sound.start().catch((e) => console.error('Audio unavailable:', e));
    await this.renderer.xr.setSession(s); this.renderer.xr.setFoveation(0.6); if (s.supportedFrameRates && s.updateTargetFrameRate) { const w = [...s.supportedFrameRates].includes(72) ? 72 : Math.min(...s.supportedFrameRates); this.hz = w; s.updateTargetFrameRate(w).catch(() => {}); }
    s.addEventListener('end', () => { this.session = null; this.started = false; this.renderer.setAnimationLoop(null); this.ui.hide(); this.say('You left VR. Press Enter VR to go back in.'); }); this.vis = 'visible'; s.addEventListener('visibilitychange', () => { this.vis = s.visibilityState; });
    this.headSamples = []; this.last = 0; this.renderer.setAnimationLoop((t, f) => this.frame(t, f)); const m = location.pathname.match(/^\/([A-Za-z]{5})$/); if (m && !this.room) this.net.send({ t: 'join', code: m[1] });
  }

  // ------------------------------------------------------------ maps
  world(id) { return (this.worlds[id] ??= makeWorld(getMap(id), true)); }
  async loadMap(id) { this.loading = true; await this.level.show(id); this.mapId = id; this.map = getMap(id); this.doorK = this.map.doors.map(() => 0); this.doors = 0; this.props.clear(); this.gory = {}; this.mirror.attach(this.level, this.map); this.sound.ambience(this.map.meta.amb); this.eerie.reset(); this.loading = false; }
  async spawnAt(m) {
    this.role = m.role === 'ghost' ? 'ghost' : m.role; this.epoch = m.epoch; this.holdPose = true; this.fade = 1; this.fadeTo = 1; this.pending = null; const tok = (this.spawnTok = {}); if (this.mapId !== m.map) { this.peers = {}; await this.loadMap(m.map); if (this.spawnTok !== tok) return; }
    this.pending = { pos: m.pos, yaw: m.yaw }; this.fadeTo = 0; if (m.role === 'monster') this.ui.toast('You are the Hush. Squeeze a side grip to grab someone', 6, '#ff9a86');
  }
  applyRole() { const R = ROLES[this.role] || ROLES.runner, L = this.loco; L.world = this.world(this.mapId); L.size = R.size; L.boost = R.boost; L.pace = R.pace || 0; for (const h of L.hands) h.carry = false; this.tear = null; L.mask = this.role === 'monster' ? MASK_MONSTER : MASK_RUNNER; L.gravityScale = this.role === 'ghost' ? 0.45 : 1; L.p.maxJumpSpeed = DEFAULTS.maxJumpSpeed; }

  // ------------------------------------------------------------ network events
  _wire() {
    const N = this.net.on; N.welcome = (m) => { this.profile = m.p; if (m.b && m.b !== __BUILD__) { if (!this.session && !sessionStorage.getItem('r' + m.b)) { sessionStorage.setItem('r' + m.b, '1'); location.reload(); return; } this.stale = true; this.ui.toast('A newer version is out. Leave VR and reload the page', 6, '#ffb45c'); } this.ui.dirty = true; if (this.wasDown) { this.ui.toasts.length = 0; this.ui.toastT = Math.min(this.ui.toastT, 0.1); this.ui.toast('Back online', 2); } this.wasDown = false; if (this.session) { const c = location.pathname.match(/^\/([A-Za-z]{5})$/); if (c && !this.room) this.net.send({ t: 'join', code: c[1] }); } };
    N.down = (code, was) => { if (code === 4003) { this.ui.toast('Removed: movement check failed', 6); this.home(); } else if (code === 4001) { this.ui.toast('Signed in on another device', 6); this.home(); } else if (was) { this.wasDown = true; this.ui.toast('Connection lost. Reconnecting…', 4, '#ff9a86'); } this.ui.dirty = true; };
    N.profile = (m) => { this.profile = m.p; this.ui.dirty = true; }; N.err = N.note = (m) => { this.ui.toast(m.m, 3, m.t === 'err' ? '#ff9a86' : undefined); if (m.t === 'err') this.sound.play('deny', null, { vol: 0.5 }); };
    N.room = (m) => { const was = this.room; this.room = m; if (!was || was.code !== m.code) { this.ui.page = 'room'; } if (was?.phase !== m.phase) { if (m.phase === 'play') { this.results = null; this.closeMenu(); } if (m.phase === 'lobby' && this.ui.page === 'results') this.ui.page = 'room'; if (m.phase === 'countdown') this.ui.toast('Everyone is ready. Starting soon', 3); if (m.phase !== 'play') this.obj = null; } const me = this.me(); if (me && me.role !== this.role && me.role === 'ghost') this.role = 'ghost'; for (const s in this.peers) if (!m.players.some((p) => p.slot === +s)) { delete this.peers[s]; this.voice.drop(+s); } this.ui.dirty = true; };
    N.left = () => { this.home(); }; N.spawn = (m) => this.spawnAt(m); N.obj = (m) => { this.obj = m; }; N.ghost = () => { this.role = 'ghost'; this.applyRole(); }; N.reward = (m) => { this.reward = m; this.ui.dirty = true; }; N.voice = (s, d) => this.voice.receive(s, d);
    N.correct = (m) => { this.epoch = m.epoch; this.corrections = (this.corrections || 0) + 1; this.lastCorrection = m.why; if (this.loco?.ready) { this.loco.teleport(m.pos, this.loco.yaw, this.input); if (m.vel) Object.assign(this.loco.vel, m.vel); } };
    N.snap = (s) => { this.doors = s.doors; const seen = new Set(); for (const e of s.list) { seen.add(e.slot); const p = (this.peers[e.slot] ??= { buf: [], flags: 0, yaw: 0, at: 0 }); p.buf.push({ t: s.time, b: e.body, f: e.flags }); if (p.buf.length > 24) p.buf.shift(); p.at = performance.now(); } this.snaps = (this.snaps || 0) + 1; for (const k in this.peers) if (!seen.has(+k) && performance.now() - this.peers[k].at > 400) { delete this.peers[k]; } };
    N.ev = (m) => this.event(m);
  }
  me() { return this.room?.players.find((p) => p.slot === this.room.you); }
  who(s) { return this.room?.players.find((p) => p.slot === s); }
  home() { this.room = null; this.obj = null; this.peers = {}; this.role = 'runner'; const s = getMap('gym').spawns[0]; this.spawnAt({ map: 'gym', pos: s, yaw: s.yaw, epoch: 0, role: 'runner' }); this.ui.page = 'home'; this.ui.dirty = true; }
  hint() { const O = this.obj; if (!O) return ''; if (O.open >= 0) return 'Gate is open. Run!'; if (O.cells.some((c) => c.by === this.room.you)) return 'Take the cell to a gate'; return O.relays.some((r) => r.p < 1) ? 'Hold a hand on a relay' : 'Find the ember cells'; }
  event(m) {
    const S = this.sound, me = m.slot === this.room?.you, n = this.who(m.slot)?.name || 'Someone', M = this.map, T = (...a) => this.ui.toast(...a);
    if (m.e === 'relay') { S.play('relay', M.relays[m.i], { vol: 1, ref: 8 }); T('A relay is lit', 2.5); this.sparks.burst(M.relays[m.i], [0.4, 0.9, 1], 40, 2, 0.4, 1.4); } else if (m.e === 'take') { S.play('take', this.posOf(m.slot), { vol: 0.8, ref: 3 }); if (me) T('Ember cell. Take it to any gate', 3.5); } else if (m.e === 'deliver') { S.play('relay', this.posOf(m.slot), { ref: 6, rate: 0.8 }); T('A cell is home', 2.5); }
    else if (m.e === 'gate') { S.play('gate', M.exits[m.i], { vol: 1.4, ref: 22, hrtf: true }); T('A gate is open. Follow the siren!', 5, '#7fd6a4'); } else if (m.e === 'escape') { S.play('escape', M.exits[this.obj?.open ?? 0], { ref: 6 }); T(me ? 'You escaped!' : `${n} escaped`, 3, '#7fd6a4'); }
    else if (m.e === 'grab' || m.e === 'free' || m.e === 'rip') this.handEvent(m, me, n);
    else if (m.e === 'toss') this.props.toss(m.by, m.vel);
    else if (m.e === 'ability') { this.abilityUntil = m.until; this.rush = m.until; if (me) this.abilityReady = m.ready; S.play('rush', this.posOf(m.slot), { vol: 1.3, ref: 9, hrtf: true }); } else if (m.e === 'jam') { S.play('deny', M.doors[m.i], { ref: 6 }); } else if (m.e === 'lost') T(`${n} lost connection`, 2.5); else if (m.e === 'end') { this.results = m; this.openMenu('results'); }
  }
  /** Someone is caught, let go, or torn apart. */
  handEvent(m, me, n) {
    const S = this.sound, w = this.who(m.slot), mine = m.by === this.room?.you, at = this.posOf(m.slot), T = (...a) => this.ui.toast(...a); if (w) w.held = m.e === 'grab' ? { by: m.by, hand: m.hand } : null;
    if (me || mine) { this.ui.toasts.length = 0; this.ui.toastT = Math.min(this.ui.toastT, 0.02); } // this matters more than whatever was being said
    if (m.e === 'grab') { S.play('grab', at, { vol: 0.9, ref: 5, hrtf: true }); this.grabbedAt = performance.now(); if (me) { this.closeMenu(); this.buzz(0, 1, 250); this.buzz(1, 1, 250); T('It has you!', 3, '#ff9a86'); const M = this.peers[m.by]?.cur?.head.p, L = this.loco; if (M && L.ready) { L.turn(Math.atan2(-(M.x - L.head.x), -(M.z - L.head.z)) - L.yaw - this.raw.head.yaw, this.input); this.turnFade = 0.12; } } else if (mine) { this.buzz(m.hand, 1, 160); T('Grip the head with your other hand, and pull', 3.5, '#ff9a86'); } else T(`${n} has been caught`, 2.5, '#ff9a86'); }
    else if (m.e === 'free') { if (me) T('You slipped free. Run!', 2.5, '#7fd6a4'); }
    else {
      if (w) w.alive = false; S.play('rip', m.pos, { vol: 0.85, ref: 7, hrtf: true }); if (settings.blood) { S.play('splat', m.pos, { vol: 0.6, ref: 5 }); this.props.burst(m.pos, this.loco.world, this.pullDir); this.spray(m.pos, m.by); } S.play('snuff', m.pos, { vol: 0.35, ref: 5 }); const f = FLAMES[m.look?.flame]?.c || [1, 0.6, 0.25]; this.sparks.burst(m.pos, f, settings.blood ? 24 : 100, 3.2, 0.5, 1.6); this.props.add('head', m.pos, m.look, { slot: m.by, hand: m.hand }, settings.blood); this.props.add('body', { x: m.pos.x, y: m.pos.y - 0.3, z: m.pos.z }, m.look, null, settings.blood); this.tear = null;
      if (mine) { this.buzz(0, 1, 260); this.buzz(1, 1, 260); } if (me) { this.flash = 1; this.buzz(0, 1, 400); this.buzz(1, 1, 400); T(this.room?.phase === 'explore' ? 'It took your head. Back in a moment' : 'It took your head. Press A to watch others', 5); }
      else { const left = this.room?.players.filter((p) => p.role === 'runner' && p.alive && p.slot !== m.slot).length ?? 0; T(this.room?.phase === 'explore' ? `${n} lost their head` : `${n} lost their head. ${left ? `${left} left` : 'Nobody is left'}`, 3.5); }
    }
  }
  /** Whoever stands close gets it on them; the one who did it is soaked, hands above all. */
  spray(pos, by) {
    const wetten = (slot, p) => { const d = Math.hypot(p.x - pos.x, p.y - pos.y, p.z - pos.z), g = slot === by ? 0.6 : Math.max(0, 0.6 * (1 - d / 3.2)); if (g < 0.05) return; const q = (this.gory[slot] ??= { g: 0, prints: [0, 0] }); q.g = Math.min(0.95, q.g + g); if (slot === by) q.prints = [14, 14]; };
    for (const s in this.peers) if (this.peers[s].cur) wetten(+s, this.peers[s].cur.head.p); if (this.room && this.self) wetten(this.room.you, this.self.head.p);
  }
  /** A hand came down on something: it may pick blood up, or leave some behind. */
  handDown(slot, i, at, big, yaw, n) {
    if (!settings.blood) return; const q = this.gory[slot], wet = this.props.wet(at); if (wet) { const k = (this.gory[slot] ??= { g: 0, prints: [0, 0] }); k.prints[i] = 9; k.g = Math.max(k.g, 0.34); this.sound.play('squelch', at, { vol: 0.5, ref: 1.6, rate: big ? 0.7 : 1.1 }); return; }
    if (!q || q.prints[i] <= 0) return; const dirs = n ? [{ x: -n.x * 0.4, y: -n.y * 0.4, z: -n.z * 0.4 }] : [[0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]].map(([x, y, z]) => ({ x: x * 0.35, y: y * 0.35, z: z * 0.35 })); if (this.props.print(at, dirs, this.loco.world, big, yaw, Math.min(1, q.prints[i] / 9))) q.prints[i]--;
  }
  /** While the Hush pulls: how far, and how close to snapping, the held head is. Worked out from its hands, so every player sees the same thing. */
  strain(slot, by, hand) {
    const T = (this.strains ??= {}), on = by === this.room?.you ? !!this.tear : !!(this.peers[by]?.flags & F_TEAR), a = this.handOf(by, hand), b = this.handOf(by, 1 - hand); if (!on || !a || !b) { delete T[slot]; return null; }
    const H = heldHead(a.p), rel = V(b.p).sub(V(H)), s = (T[slot] ??= { rel0: rel.clone(), snd: 0 }), pull = rel.sub(s.rel0), f = clamp(pull.length() / RULES.ripPull, 0, 1); if (f > 0.35) pull.add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.022 * f));
    if (f > 0.15 && performance.now() > s.snd) { s.snd = performance.now() + 230 - 130 * f; this.sound.play('creak', H, { vol: 0.4 + 0.8 * f, ref: 3, rate: 0.75 + f * 0.8 });  if (slot === this.room?.you) { this.buzz(0, f, 90); this.buzz(1, f, 90); } }
    this.pullDir = pull.clone(); const at = { x: H.x + pull.x * 0.35, y: H.y + pull.y * 0.35 - 0.08, z: H.z + pull.z * 0.35 }, P = this.props;
    if (settings.blood && f > 0.3) { if (Math.random() < f * 0.55) P.drops.jet(at, { x: 0, y: -1, z: 0 }, RED, 1 + Math.round(f * 3), 0.6, 0.6, 1.7, 0.7); if (Math.random() < f * 0.07) P.stain(at, { x: (Math.random() - 0.5) * 0.8, y: -3.5, z: (Math.random() - 0.5) * 0.8 }, this.loco.world, 0.05 + Math.random() * 0.1 * f); }
    for (const [k, t] of [[1, 0.45], [2, 0.68], [3, 0.88]]) if (f > t && (s.stage || 0) < k) { s.stage = k; this.sound.play('snap', H, { vol: 0.35 + 0.15 * k, ref: 3, rate: 1.25 - k * 0.12 }); if (settings.blood) P.drops.burst(at, RED, 8 + k * 7, 1 + k * 0.35, 1.6, 0.8); } // tendons
    if (slot === this.room?.you) this.hurt = f; return { pull, f, gore: settings.blood };
  }
  /** World pose of any player's hand, as drawn. */
  handOf(slot, i) { return slot === this.room?.you ? this.self?.hands[i] : this.peers[slot]?.cur?.hands[i]; }
  get hunting() { const R = this.room; return this.role === 'monster' && !!R && (R.phase === 'explore' || (R.phase === 'play' && this.net.now() > R.huntAt)); }
  /** The Hush's grips: grab a neck, take the head in the other hand, pull them apart. Every claim is checked by the server. */
  clutch(dt, self, rt) {
    const L = this.loco, sq = this.raw.sq, was = this.sqWas || [false, false], N = this.net, you = this.room?.you; this.sqWas = [...sq]; this.reach ??= [0, 0]; this.hv ??= [[], []];
    for (const i of [0, 1]) { const h = self.hands[i].p, b = this.hv[i]; b.push({ x: h.x, y: h.y, z: h.z, dt }); if (b.length > 7) b.shift(); if (sq[i] && !was[i]) this.reach[i] = 0.4; else if (!sq[i]) this.reach[i] = 0; L.hands[i].carry = false; }
    const vel = (i) => { const b = this.hv[i], t = b.slice(1).reduce((q, e) => q + e.dt, 0) || 1, a = b[0], z = b[b.length - 1]; return { x: (z.x - a.x) / t, y: (z.y - a.y) / t, z: (z.z - a.z) / t }; };
    const mine = this.props.held(you); if (mine) { const k = mine.hold.hand; if (sq[k]) L.hands[k].carry = true; else { const v = vel(k); this.props.toss(you, v); N.send({ t: 'toss', vel: v }); } }
    if (!this.hunting) { this.tear = null; return; } this.clutchT = (this.clutchT || 0) - dt; const prey = this.room.players.find((p) => p.held?.by === you);
    if (prey) {
      const k = prey.held.hand, o = 1 - k, H = heldHead(self.hands[k].p), spread = self.hands[0].p.distanceTo(self.hands[1].p); L.hands[k].carry = true; if (!sq[k]) { if (this.clutchT <= 0) { this.clutchT = 0.3; N.send({ t: 'drop', vel: vel(k) }); } return; }
      if (!sq[o]) this.tear = null; else if (!this.tear && dist(self.hands[o].p, H) < RULES.grabRadius) { this.tear = { from: spread }; this.buzz(o, 0.7, 60); }
      if (this.tear) { L.hands[o].carry = true; const goal = Math.max(RULES.ripSpread, this.tear.from + RULES.ripPull), f = clamp((spread - this.tear.from) / (goal - this.tear.from), 0, 1); if (f > 0.05) { this.buzz(k, 0.25 + 0.7 * f, 30); this.buzz(o, 0.25 + 0.7 * f, 30); } if (f >= 1 && this.clutchT <= 0 && performance.now() - this.grabbedAt > RULES.holdMin * 1000 + 60) { this.clutchT = 0.25; N.send({ t: 'rip' }); } }
      return;
    }
    this.tear = null; if (mine) return;
    for (const i of [0, 1]) { if (this.reach[i] <= 0) continue; this.reach[i] -= dt; if (this.clutchT > 0) continue; let best = null, bd = RULES.grabRadius; for (const s in this.peers) { const p = this.peers[s], w = this.who(+s); if (!p.cur || !w || w.role !== 'runner' || !w.alive || w.held) continue; const d = Math.min(self.hands[i].p.distanceTo(p.cur.head.p), self.hands[i].p.distanceTo(p.cur.head.p.clone().setY(p.cur.head.p.y - 0.25))); if (d < bd) { bd = d; best = +s; } } if (best !== null) { this.clutchT = 0.12; N.send({ t: 'grab', slot: best, hand: i, time: rt }); } }
  }
  posOf(slot) { if (slot === this.room?.you) return this.loco.head; return this.peers[slot]?.cur?.head.p || this.loco.head; }

  // ------------------------------------------------------------ menus and settings
  openMenu(p) { const h = this.raw.head; if (h) this.ui.show(p, h.p, h.yaw); else { this.ui.page = p || this.ui.page; } }
  closeMenu() { this.ui.hide(); }
  uiTick(hand) { this.buzz(hand, 0.15, 12); }
  changeSetting(k, d) { cycle(k, d); const L = this.loco.p; L.jumpMultiplier = settings.jump; L.restHeight = settings.stance; this.ui.dirty = true; }
  startCalibration() { this.calib = { t: 0 }; this.closeMenu(); this.ui.toast('Stand or sit tall, arms out to the sides, squeeze both triggers', 9, '#ffb45c'); }
  finishCalibration() {
    const h = this.raw.head.p, [a, b] = this.raw.hands, span = Math.hypot(a.p.x - b.p.x, a.p.z - b.p.z); settings.eye = clamp(h.y, 0.6, 2.2); settings.scale = span > 0.95 ? clamp(1.45 / span, 0.85, 1.35) : 1; // everyone ends up with a similar reach in the game
    this.calibrated = true; this.calib = null; save(); this.ui.toastT = 0; this.ui.toasts.length = 0; this.ui.toast(span > 0.95 ? 'Calibrated' : 'Height saved. Stretch your arms wider to set reach', 3); this.sound.play('relay', null, { vol: 0.4 }); this.loco.ready = false; this.pending = { pos: { ...this.loco.head }, yaw: this.loco.yaw, keep: true };
  }
  buzz(i, v, ms) { const a = this.gp?.[i]?.hapticActuators?.[0]; if (a && settings.haptics) a.pulse(Math.min(1, v * settings.haptics), ms).catch?.(() => {}); }

  // ------------------------------------------------------------ frame
  readTracking(frame) {
    const sp = this.renderer.xr.getReferenceSpace(), vp = sp && frame.getViewerPose(sp); if (!vp) return false; const R = this.raw, t = vp.transform, q = new THREE.Quaternion(t.orientation.x, t.orientation.y, t.orientation.z, t.orientation.w), f = new THREE.Vector3(0, 0, -1).applyQuaternion(q), u = new THREE.Vector3(0, 1, 0).applyQuaternion(q); if (Math.abs(f.y) > 0.8) f.addScaledVector(u, f.y > 0 ? -1 : 1); R.head = { p: V(t.position), q, yaw: Math.atan2(-f.x, -f.z) }; this.gp = [null, null]; const seen = [false, false];
    for (const s of this.session.inputSources) {
      const i = s.handedness === 'left' ? 0 : s.handedness === 'right' ? 1 : -1; if (i < 0 || !s.gripSpace || !s.gamepad) continue; const g = frame.getPose(s.gripSpace, sp), a = frame.getPose(s.targetRaySpace, sp), T = (o) => ({ p: V(o.transform.position), q: new THREE.Quaternion(o.transform.orientation.x, o.transform.orientation.y, o.transform.orientation.z, o.transform.orientation.w) }); this.gp[i] = s.gamepad;
      if (a) R.aims[i] = T(a); if (g) { const h = T(g); if (a) { h.p.addScaledVector(new THREE.Vector3(0, 0, -1).applyQuaternion(R.aims[i].q), 0.045); h.q = R.aims[i].q.clone(); } R.hands[i] = h; seen[i] = true; }
    }
    // A controller that drops out keeps its last pose relative to the head, so tracking loss never yanks the body.
    for (let i = 0; i < 2; i++) { if (seen[i]) R.hands[i].rel = R.hands[i].p.clone().sub(R.head.p); else if (R.hands[i]) R.hands[i].p.copy(R.head.p).add(R.hands[i].rel); else R.hands[i] = { p: R.head.p.clone().add(new THREE.Vector3(i ? 0.25 : -0.25, -0.35, -0.2)), q: new THREE.Quaternion(), rel: new THREE.Vector3(i ? 0.25 : -0.25, -0.35, -0.2) }; } return true;
  }
  buttons(dt) {
    const B = (i, k) => !!this.gp[i]?.buttons[k]?.pressed, edge = (n, v) => { const o = this['_' + n]; this['_' + n] = v; return v && !o; }, R = this.raw; R.sq = [B(0, 1), B(1, 1)]; const tr = [edge('t0', B(0, 0)), edge('t1', B(1, 0))]; if (this.calib) { this.calib.t += dt; if (B(0, 0) && B(1, 0) && this.calib.t > 0.6) this.finishCalibration(); else if (this.calib?.t > 30) this.calib = null; R.trig = [false, false]; } else R.trig = tr;
    if (edge('x', B(0, 4))) this.ui.open ? this.closeMenu() : this.openMenu(this.room ? 'room' : 'home'); if (edge('y', B(0, 5))) { settings.mic = !settings.mic; save(); this.ui.toast(settings.mic ? 'Microphone open' : 'Microphone muted', 1.6); this.ui.dirty = true; }
    if (edge('a', B(1, 4))) { if (this.role === 'monster' && this.net.now() >= this.abilityReady) this.net.send({ t: 'ability' }); else if (this.role === 'ghost') this.nextView(); }
    const ax = this.gp[1]?.axes, x = ax ? (ax.length > 2 ? ax[2] : ax[0]) : 0, t = settings.turn; if (t === 'smooth') { if (Math.abs(x) > 0.25) this.loco.turn(-Math.sign(x) * (Math.abs(x) - 0.2) * 2.4 * dt, this.input); } else if (t !== 'off') { if (Math.abs(x) > 0.7 && !this.turned) { this.turned = true; this.loco.turn((-Math.sign(x) * parseInt(t.slice(4)) * Math.PI) / 180, this.input); this.turnFade = 0.12; } else if (Math.abs(x) < 0.4) this.turned = false; }
  }
  nextView() { const l = Object.keys(this.peers).map(Number).filter((s) => { const w = this.who(s); return w && w.role !== 'ghost' && this.peers[s].cur; }).sort((a, b) => a - b); if (!l.length) return; const s = l[(l.indexOf(this.view) + 1) % l.length]; this.view = s; const c = this.peers[s].cur, p = c.head.p, w = this.loco.world; let best = { ...p }; for (let k = 0; k < 8; k++) { const a = this.peers[s].yaw + (k * Math.PI) / 4, d = { x: Math.sin(a) * 1.8, y: 0.5, z: Math.cos(a) * 1.8 }, h = w.sphereCast(p, 0.2, d); if (!h || h.t > 0.9) { best = { x: p.x + d.x * 0.9, y: p.y + 0.45, z: p.z + d.z * 0.9 }; break; } } this.fade = 1; this.loco.teleport(best, Math.atan2(best.x - p.x, best.z - p.z) - this.raw.head.yaw, this.input); this.ui.toast(`Watching ${this.who(s).name}`, 2); }

  frame(t, frame) {
    const cpu0 = performance.now(), dt = clamp((t - (this.last || t - 14)) / 1000, 0.001, 0.1), gap = this.last ? t - this.last : 0; this.last = t; if (!frame || !this.readTracking(frame)) return; const R = this.raw, L = this.loco;
    if (!this.started) { this.started = true; this.openMenu(this.room ? 'room' : 'home'); if (!this.calibrated) this.ui.toast('Your hands move you. Press X for the menu', 5); }
    if (!this.calibrated && this.headSamples.length < 60) { this.headSamples.push(R.head.p.y); const s = [...this.headSamples].sort((a, b) => a - b); this.eye = Math.max(0.7, s[Math.floor(s.length * 0.7)]); } else if (this.calibrated) this.eye = settings.eye;
    // tracking -> body space
    const role = ROLES[this.role] || ROLES.runner, k = settings.scale * role.size, sc = (v) => ({ x: v.x * k, y: v.y * k, z: v.z * k }); this.input = { head: sc(R.head.p), hands: R.hands.map((h) => sc(h.p)), crouch: clamp((R.head.p.y / this.eye) * 1.12, 0.45, 1) };
    if (this.pending && !this.loading) { this.applyRole(); L.teleport(this.pending.pos, this.pending.yaw - (this.pending.keep ? 0 : R.head.yaw), this.input); this.pending = null; this.holdPose = false; if (this.ui.open) this.ui.show(null, R.head.p, R.head.yaw); }
    this.buttons(dt); const boosting = this.role === 'monster' && this.net.now() < this.abilityUntil; L.boost = role.boost * (boosting ? RULES.ability.boost : 1); this.doorsStep(dt);
    if (L.ready && !this.loading && !this.pending) { const p0 = performance.now(), g = this.me()?.held, gh = g && this.handOf(g.by, g.hand); if (gh) { const H = heldHead(gh.p), k = Math.min(1, dt * 14); L.teleport({ x: L.head.x + (H.x - L.head.x) * k, y: L.head.y + (H.y - L.head.y) * k, z: L.head.z + (H.z - L.head.z) * k }, L.yaw, this.input); L.events.length = 0; } else L.update(dt, this.input); this.stats.phys = (this.stats.phys || 0) * 0.98 + (performance.now() - p0) * 0.02; for (const e of L.events) this.contact(e); }
    this.rig.position.set(L.rig.x, L.rig.y, L.rig.z); this.rig.rotation.y = L.yaw; this.rig.scale.setScalar(k); this.rig.updateMatrixWorld(true);
    const Q = new THREE.Quaternion().setFromAxisAngle(UP, L.yaw), hq = Q.clone().multiply(R.head.q), self = { head: { p: V(L.head), q: hq }, hands: L.hands.map((h, i) => ({ p: V(h.pos), q: Q.clone().multiply(R.hands[i].q) })), yaw: L.yaw + R.head.yaw }; this.self = self;
    if ((this.poseT += dt) >= 1 / POSE_HZ - 0.003 && this.room && !this.holdPose && !this.loading) { this.poseT = 0; this.net.bin(encodePose(this.epoch, (L.hands[0].touching ? F_LTOUCH : 0) | (L.hands[1].touching ? F_RTOUCH : 0) | (L.grounded ? F_GROUND : 0) | (this.tear ? F_TEAR : 0), this.net.now(), self)); }
    this.voice.active = !!this.room && this.vis !== 'hidden'; this.world3d(dt, self);
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(hq), u = new THREE.Vector3(0, 1, 0).applyQuaternion(hq); this.sound.listener(self.head.p, f, u); this.sound.update(dt, { threat: this.threat, inRound: this.room?.phase === 'play', listener: L.head });
    this.ui.update(t, dt, R.aims, R.trig, R.hands[0]); this.lights(self, f, dt); this.level.update(dt, self.head.p, this.quality, settings.flash);
    // comfort
    this.fade += (this.fadeTo - this.fade) * Math.min(1, dt * 7); if (this.turnFade > 0) this.turnFade -= dt; const sp = Math.hypot(L.vel.x, L.vel.y, L.vel.z), free = !L.hands[0].touching && !L.hands[1].touching; this.vig = (this.vig || 0) + ((this.me()?.held ? 0.6 : free ? clamp((sp - 2) / 5, 0, 1) : 0) * (this.me()?.held ? 1 : settings.vignette) - (this.vig || 0)) * Math.min(1, dt * 6); this.flash = Math.max(0, (this.flash || 0) - dt * 0.7); const vu = this.veil.material.uniforms; vu.f.value = Math.max(this.fade < 0.01 ? 0 : this.fade, this.flash * 0.6, this.vis !== 'visible' ? 0.4 : 0); vu.c.value.setRGB(this.flash > 0.02 && settings.blood ? 0.3 * Math.min(1, this.flash * 2) : 0, 0, 0); this.hurt = Math.max(0, (this.hurt || 0) - dt * 2.5); if (this.hurt > 0.02 && settings.blood && this.flash < 0.02) vu.c.value.setRGB(0.2 * this.hurt, 0, 0); vu.v.value = Math.max(this.vig, this.hurt * 0.85, this.role === 'monster' && this.net.now() < (this.room?.huntAt || 0) ? 0.9 : 0); this.veil.visible = vu.f.value > 0.004 || vu.v.value > 0.01;
    this.renderer.info.reset(); this.renderer.render(this.scene, this.camera); const S = this.stats, c = performance.now() - cpu0; S.frames++; S.cpu = S.cpu * 0.98 + c * 0.02; S.worst = Math.max(S.worst * 0.999, c); S.calls = this.renderer.info.render.calls; S.tris = this.renderer.info.render.triangles; this.adapt(gap);
  }
  /** Hold 72 Hz: if frames run long, raise foveation and pull in the draw distance; relax later. */
  adapt(gap) { const tgt = 1000 / (this.hz || 72); if (gap > tgt * 1.35) this.slow++; else this.good++; if (this.slow + this.good < 144) return; const bad = this.slow / 144; if (bad > 0.12) this.quality = Math.max(0, this.quality - 0.25); else if (bad < 0.02) this.quality = Math.min(1, this.quality + 0.05); this.slow = this.good = 0; this.renderer.xr.setFoveation(1 - 0.4 * this.quality); }
  contact(e) {
    if (e.type === 'hand' && this.room && this.self) this.handDown(this.room.you, e.i, e.pos, this.role === 'monster', this.self.yaw, this.loco.hands[e.i].normal);
    const s = e.prim?.snd || 'stone', S = this.sound, wet = this.loco.inWater > 0.2; if (e.type === 'hand') { const v = clamp(e.speed / 7, 0.08, 1); S.play(wet ? 'water' : s, e.pos, { vol: v * 0.9, rate: 0.9 + Math.random() * 0.2 - (this.role === 'monster' ? 0.35 : 0) }); this.buzz(e.i, 0.15 + v * 0.7, 18 + v * 26); if (v > 0.75 && s === 'metal') this.sparks.burst(e.pos, [1, 0.7, 0.3], 6, 1.6, 1, 0.4); } else S.play('land', e.pos, { vol: clamp(e.speed / 9, 0.1, 1) });
  }
  doorsStep(dt) { const W = this.loco.world; this.map.doors.forEach((d, i) => { const open = (this.doors >> i) & 1 || !this.room, k0 = this.doorK[i], k = (this.doorK[i] = clamp(k0 + (open ? dt * 2.6 : -dt * 1.6), 0, 1)); if (k !== k0) { if (k0 === 0 || k0 === 1) this.sound.play('door', d, { ref: 2.5 }); const p = W.doorPrims[i]; p.y = d.y + d.h / 2 + k * (d.h - 0.15); } }); }

  /** Everything that lives in the level: other players, objectives, threat. */
  world3d(dt, self) {
    const N = this.net, rt = N.now() - clamp(80 + (N.rtt || 0) * 0.25, 80, 220), R = this.room, L = this.loco; this.renderTime = rt; let threat = 0, mon = null, near = 99;
    for (const k in this.gory) { const q = this.gory[k]; q.g = Math.max(0, q.g - dt / 75); if (!q.g && q.prints[0] + q.prints[1] <= 0) delete this.gory[k]; }
    const fwd = V({ x: 0, y: 0, z: -1 }).applyQuaternion(self.head.q); this.avatars.glass = this.mirror.update(self.head.p, fwd, (this.map?.meta.far || 40));
    this.avatars.draw({ ...self, self: true, id: R?.you, name: this.profile?.name, mouth: this.voice.talking ? Math.min(1, this.voice.level * 9) : 0, gore: this.gory[R?.you]?.g, monster: this.role === 'monster', ghost: this.role === 'ghost', look: this.me()?.look || this.profile?.loadout });
    for (const s in this.peers) {
      const p = this.peers[s], w = this.who(+s); if (!w || !p.buf.length) continue; const b = p.buf; let i = b.length - 1; while (i > 0 && b[i].t > rt) i--; const A = b[i], B = b[Math.min(i + 1, b.length - 1)], k = B.t > A.t ? clamp((rt - A.t) / (B.t - A.t), 0, 1.4) : 0;
      const jump = dist(A.b.head.p, B.b.head.p) > 3, mix = (x, y) => ({ p: jump ? V(y.p) : V(x.p).lerp(V(y.p), k), q: new THREE.Quaternion(x.q.x, x.q.y, x.q.z, x.q.w).slerp(new THREE.Quaternion(y.q.x, y.q.y, y.q.z, y.q.w), Math.min(1, k)) }), cur = { head: mix(A.b.head, B.b.head), hands: [mix(A.b.hands[0], B.b.hands[0]), mix(A.b.hands[1], B.b.hands[1])] }; const hb = w.held && this.handOf(w.held.by, w.held.hand); if (hb) { const H = V(heldHead(hb.p)).sub(cur.head.p); for (const q of [cur.head, ...cur.hands]) q.p.add(H); } p.vel = p.cur ? cur.head.p.clone().sub(p.cur.head.p).divideScalar(dt) : new THREE.Vector3(); p.cur = cur; const fw = new THREE.Vector3(0, 0, -1).applyQuaternion(cur.head.q), yt = Math.atan2(-fw.x, -fw.z); p.yaw += Math.atan2(Math.sin(yt - p.yaw), Math.cos(yt - p.yaw)) * Math.min(1, dt * 7);
      const ghost = !!(A.f & F_GHOST), mo = w.role === 'monster', d = cur.head.p.distanceTo(self.head.p), body = { ...cur, id: +s, far: d > 6, name: w.name, mouth: this.voice.speaking(+s) ? 0.25 + 0.55 * Math.abs(Math.sin(rt / 71) * Math.sin(rt / 113)) : 0, stretch: w.held ? this.strain(+s, w.held.by, w.held.hand) : null, yaw: p.yaw, look: w.look, monster: mo, ghost, gore: this.gory[s]?.g, glow: A.f & F_BOOST ? 2.2 : 0.8, jaw: mo ? (p.jaw = (p.jaw || 0) + ((A.f & F_BOOST || R.players.some((q) => q.held?.by === +s) ? 1 : clamp(1.15 - d / 9, 0.08, 0.8) * (0.75 + 0.25 * Math.sin(rt / 260))) - (p.jaw || 0)) * Math.min(1, dt * 8)) : 0 }; if (this.avatars.glass || this.avatars.seen(cur.head.p, self.head.p, fwd, mo ? 2.7 : 1.4, this.map?.meta.far || 40)) this.avatars.draw(body); if (A.f & F_CARRY) this.avatars.object('cell', cur.head.p.clone().add(new THREE.Vector3(Math.sin(p.yaw) * 0.26, -0.35, Math.cos(p.yaw) * 0.26)), 0, 1, [1, 0.5, 0.15], 1.6); this.voice.place(+s, cur.head.p);
      for (const [h, bit] of [[0, F_LTOUCH], [1, F_RTOUCH]]) if (A.f & bit && !(p.flags & bit) && !ghost && d < 30) { this.handDown(+s, h, cur.hands[h].p, mo, p.yaw); this.sound.play(mo ? 'thump' : 'stone', cur.hands[h].p, { vol: mo ? 1 : 0.5, ref: mo ? 4 : 1.6, hrtf: mo }); } p.flags = A.f; p.dist = d; p.ghost = ghost; if (mo) { mon = p; near = d; }
    }
    const hunting = R?.phase === 'explore' || (R?.phase === 'play' && N.now() > R.huntAt); if (mon && hunting && this.role !== 'monster') { threat = clamp(1 - (near - 4) / 26, 0, 1); const rush = N.now() < (this.rush || 0); this.sound.presence(mon.cur.head.p, true, rush); if ((this.chit = (this.chit ?? 5) - dt) <= 0) { this.chit = 5 + Math.random() * 7; this.sound.play(Math.random() < 0.35 ? 'call' : 'chitter', mon.cur.head.p, { vol: 1.1, ref: 5, hrtf: true }); } } else { this.sound.presence(null, false); if (this.role === 'monster' && hunting) threat = 0.3; } this.threat = threat; this.mon = mon;
    this.clutch(dt, self, rt); { const g = this.me()?.held; if (g) this.strain(R.you, g.by, g.hand); } this.props.bleed(dt, L.world); this.props.update(dt, L.world, (q, k) => this.handOf(q, k)); this.props.draw(this.avatars);
    this.eerie.update(dt, { eye: self.head.p, fwd, now: N.now(), threat, on: !!R && (R.phase === 'explore' || R.phase === 'play'), beast: this.role !== 'runner' });
    // objectives
    const O = this.obj, M = this.map, tt = U.uTime.value, pulse = 0.75 + 0.25 * Math.sin(tt * 3); if (O) {
      for (const r of O.relays) { const P = M.relays[r.i], done = r.p >= 1; this.avatars.object('orb', { x: P.x, y: P.y + (done ? 0.12 + Math.sin(tt * 2) * 0.03 : 0), z: P.z }, tt, 1 + r.p * 0.5, done ? [0.35, 0.9, 1] : [1, 0.35 + 0.5 * r.p, 0.1 + 0.8 * r.p], done ? 1.4 : (0.35 + r.p) * pulse); if (!done && r.p > (this['rp' + r.i] || 0)) this.sound.play('hiss', P, { vol: 0.5, ref: 3, rate: 0.7 + r.p }); this['rp' + r.i] = r.p; }
      for (const c of O.cells) if (c.s === 'home' || c.s === 'drop') this.avatars.object('cell', { x: c.pos.x, y: c.pos.y + Math.sin(tt * 2) * 0.05, z: c.pos.z }, tt, 1, [1, 0.5, 0.15], 1.2 * pulse); else if (c.s === 'carry' && c.by === R?.you) this.avatars.object('cell', V({ x: 0.22, y: -0.38, z: -0.12 }).applyAxisAngle(UP, self.yaw).add(self.head.p), 0, 0.8, [1, 0.5, 0.15], 1.4);
      M.exits.forEach((e, i) => { const op = O.open === i; if (op || O.open < 0) this.avatars.object('gate', { x: e.x, y: e.y - 1, z: e.z }, e.axis === 'x' ? 0 : Math.PI / 2, op ? [1, 1, 1] : [1, 0.08, 1], op ? [0.3, 1, 0.55] : [1, 0.45, 0.12], op ? 1.2 * pulse : 0.7); }); if (O.open >= 0 && (this.siren = (this.siren ?? 0) - dt) <= 0) { this.siren = 6; this.sound.play('gate', M.exits[O.open], { vol: 0.8, ref: 14, hrtf: true }); }
    }
    M.doors.forEach((d, i) => this.avatars.object('slab', { x: d.x, y: d.y + d.h / 2 + this.doorK[i] * (d.h - 0.15), z: d.z }, d.axis === 'x' ? 0 : Math.PI / 2, [d.w, d.h, 0.2])); this.avatars.flush(); this.sparks.update(dt);
  }
  /** Own lantern per pixel; the nearest few other light sources per vertex. */
  lights(self, f, dt) {
    const h = settings.horror, mon = this.role === 'monster', own = mon ? [0.75, 0.12, 0.08] : this.role === 'ghost' ? [0.35, 0.5, 0.6] : FLAMES[(this.me()?.look || this.profile?.loadout)?.flame]?.c || FLAMES.ember.c, I = (this.mapId === 'gym' ? 0.55 : [1.5, 1.1, 0.85][h]) * settings.bright; U.uLampP.value.copy(self.head.p).addScaledVector(UP, -0.18); U.uLampD.value.copy(f); U.uLampC.value.setRGB(...own).multiplyScalar(I * (mon ? 1.5 : 1)); U.uGain.value = settings.bright * (mon ? 1.7 : [1.5, 1.05, 0.8][h]); U.uEye.value.copy(self.head.p); if (this.level.meta) U.uAmb.value.setRGB(...this.level.meta.ambient).multiplyScalar(0.3 + 0.7 * this.level.power);
    const c = []; for (const s in this.peers) { const p = this.peers[s]; if (p.cur && !p.ghost && p.dist < 25) { const w = this.who(+s), m = w?.role === 'monster'; c.push({ p: p.cur.head.p, d: p.dist, c: m ? [0.9, 0.08, 0.04] : FLAMES[w?.look?.flame]?.c || FLAMES.ember.c, k: m ? 0.5 : 0.8, r: m ? 4 : 6 }); } } if (this.obj) { for (const r of this.obj.relays) { const P = this.map.relays[r.i]; c.push({ p: P, d: dist(P, self.head.p), c: r.p >= 1 ? [0.3, 0.8, 1] : [1, 0.4, 0.15], k: 0.35 + r.p * 0.5, r: 5 }); } if (this.obj.open >= 0) { const e = this.map.exits[this.obj.open]; c.push({ p: e, d: dist(e, self.head.p) * 0.3, c: [0.3, 1, 0.5], k: 1.5, r: 11 }); } }
    for (const q of this.map?.mirrors || []) for (const s of [-1, 1]) { const p = { x: q.x + s * q.w * 0.36, y: q.y + 2.1, z: q.z - 0.6 }; c.push({ p, d: dist(p, self.head.p), c: [1, 0.86, 0.68], k: 1.5, r: 7 }); }
    c.sort((a, b) => a.d - b.d); for (let i = 0; i < 4; i++) { const l = c[i], P = U.uDynP.value[i]; if (l) { P.set(l.p.x, l.p.y, l.p.z, l.r); U.uDynC.value[i].setRGB(...l.c).multiplyScalar(l.k); } else { P.w = 0.01; U.uDynC.value[i].setRGB(0, 0, 0); } }
  }
}
new App().boot();
