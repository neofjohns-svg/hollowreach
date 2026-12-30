// The screen in the lobby. Whoever is out of the round watches the rest of it here: through the eyes of the Hush on the left, of somebody still alive on the right.
// It is the round's own map drawn a second time, small, one half at a time, and only while somebody is looking.
import * as THREE from 'three'; import { U, LevelView, prefetch } from './world.js'; import { Avatars, Sparks } from './avatars.js'; import { Props } from './props.js'; import { getMap } from '../shared/maps/index.js'; import { clamp } from '../shared/math.js'; import { settings } from './settings.js'; import { hushOf, RULES } from '../shared/rules.js';
const W = 1024, H = 576, STAY = 14, FWD = new THREE.Vector3(0, 0, -1);
/** What each of the two worlds keeps for itself among the shared uniforms. */
const MINE = ['uBones', 'uFlick', 'uFog', 'uFogD', 'uAmb', 'uGain', 'uPower', 'uMist', 'uEye', 'uLampP', 'uLampD', 'uLampC', 'uBeam', 'uShow', 'uDynP', 'uDynC', 'uTime'], copy = (v) => (Array.isArray(v) ? v.map((q) => q.clone()) : v?.clone && !v.isTexture ? v.clone() : v);
export class Screen {
  constructor(app) {
    this.app = app; this.on = false; this.id = null; this.n = 0; this.pick = null; this.since = 0; this.said = ''; this.bodies = []; this.doorK = []; this.cam = new THREE.PerspectiveCamera(76, W / 2 / H, 0.05, 120); this.stats = { frames: 0, tris: 0, calls: 0 };
    this.rt = new THREE.WebGLRenderTarget(W, H, { generateMipmaps: false, colorSpace: app.renderer.outputColorSpace }); this.rt.isXRRenderTarget = true; // drawn with the very same shaders as the headset's own picture
    this.glass = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: { t: { value: this.rt.texture }, on: { value: 0 }, s: U.uTime }, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 u; uniform sampler2D t; uniform float on,s; void main(){ vec2 e=min(u,1.-u); float n=fract(sin(dot(floor(u*vec2(210.,118.))+floor(s*11.),vec2(12.9898,78.233)))*43758.5453),edge=smoothstep(0.,.03,min(e.x*1.78,e.y)),seam=smoothstep(.0016,.0032,abs(u.x-.5)); vec3 c=mix(vec3(.018,.021,.026)*(.6+.8*n),texture2D(t,u).rgb*(.97+.06*sin(u.y*${H}.*1.57))*1.06,on); gl_FragColor=vec4(c*(.35+.65*edge)*mix(1.,seam,on),1.); }` }));
    const c = document.createElement('canvas'); c.width = 1024; c.height = 96; this.g = c.getContext('2d'); this.words = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), toneMapped: false })); this.words.material.map.colorSpace = THREE.SRGBColorSpace; for (const m of [this.glass, this.words]) { m.visible = false; app.scene.add(m); }
  }
  /** Call when a map has loaded: is there a screen on its wall? */
  attach(map) { const s = (this.spec = map.screens?.[0] || null); this.glass.visible = this.words.visible = !!s; if (!s) return; this.glass.position.set(s.x, s.y + s.h / 2, s.z); this.glass.scale.set(s.w, s.h, 1); this.words.position.set(s.x, s.y - 0.215, s.z + 0.1); this.words.scale.set(s.w * 0.97, (s.w * 0.97 * 96) / 1024, 1); this.said = ''; this.caption('', '', 'When the Hush gets you, watch from here'); }
  /** The two worlds take turns with the uniforms. */
  swap() { this.vals ??= Object.fromEntries(MINE.map((k) => [k, copy(U[k].value)])); for (const k of MINE) { const v = U[k].value; U[k].value = this.vals[k]; this.vals[k] = v; } }
  /** Start showing a map. from: a view that has it loaded already and no longer needs it, with whatever lies about in it. */
  async start(id, from, mess) {
    if (this.id === id) return; const tok = (this.tok = {}), [ape, hush, map] = await Promise.all(['gorilla', 'hush', id].map(prefetch)); if (this.tok !== tok) return; this.swap();
    try {
      if (!this.scene) { this.scene = new THREE.Scene(); this.level = new LevelView(this.scene); this.avatars = new Avatars(this.scene); this.avatars.load(ape, hush); this.avatars.apes.warm = 2; this.sparks = new Sparks(this.scene); this.props = new Props(new Sparks(this.scene, 640, true)); }
      U.uBones.value = this.avatars.apes.tex; if (from?.id === id && from.group) from.give(this.level); else this.level.build(id, map); this.scene.background = U.uFog.value;
    } finally { this.swap(); }
    this.map = getMap(id); this.world = this.app.world(id); this.doorK = this.map.doors.map(() => 0); if (mess) for (const k of ['list', 'gibs', 'marks']) [this.props[k], mess[k]] = [mess[k], this.props[k]]; else this.props.clear(); this.id = id; this.pick = null; this.since = 0;
  }
  stop() { this.tok = null; if (!this.id) return; this.id = null; this.on = false; this.glass.material.uniforms.on.value = 0; this.level.clear(); this.props.clear(); this.bodies.length = 0; this.said = ''; this.caption('', '', 'When the Hush gets you, watch from here'); }
  living() { return this.bodies.filter((b) => !b.monster && !b.ghost && b.id !== RULES.mimic.slot).map((b) => b.id).sort((a, b) => a - b); }
  /** Somebody else's eyes. */
  next() { const l = this.living(); this.since = 0; if (l.length < 2) return false; this.pick = l[(l.indexOf(this.pick) + 1) % l.length]; return true; }
  caption(l, r, mid) {
    const s = `${l}|${r}|${mid}`; if (s === this.said) return; this.said = s; const g = this.g; g.fillStyle = '#0d0b0e'; g.fillRect(0, 0, 1024, 96); g.textBaseline = 'middle'; const put = (t, x, al, c, size, max) => { g.font = `bold ${size}px "Segoe UI", system-ui, sans-serif`; g.textAlign = al; g.fillStyle = c; g.fillText(t, x, 50, max); };
    if (l || r) { put(l, 24, 'left', '#ff7a62', 42, 330); put(r, 1000, 'right', '#8fd8ff', 42, 330); put(mid, 512, 'center', '#f3e6d2', 38, 300); } else put(mid, 512, 'center', '#a99c8d', 38, 960); this.words.material.map.needsUpdate = true;
  }
  /** Once a frame. bodies: everybody in the round, as they are to be drawn. */
  update(dt, eye, fwd, doors) {
    if (!this.id || !this.spec) return; const A = this.app, R = A.room, s = this.spec, live = this.living(); if (!live.includes(this.pick)) { this.pick = live[Math.floor(Math.random() * live.length)] ?? null; this.since = 0; } if ((this.since += dt) > STAY) this.next();
    this.map.doors.forEach((d, i) => { this.doorK[i] = clamp(this.doorK[i] + ((doors >> i) & 1 ? dt * 2.6 : -dt * 1.6), 0, 1); }); this.props.bleed(dt, this.world); this.props.update(dt, this.world, (q, k) => this.bodies.find((b) => b.id === q)?.hands[k]); this.sparks.update(dt);
    const mon = this.bodies.find((b) => b.monster), who = this.bodies.find((b) => b.id === this.pick), left = R.phase === 'play' ? A.timeLeft() : 0; this.caption(mon ? 'The Hush' : '', who?.name || (mon ? 'Nobody left' : ''), R.phase === 'play' ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}   ${live.length} alive` : 'Round over');
    const dx = s.x - eye.x, dy = s.y + s.h / 2 - eye.y, dz = s.z - eye.z, l = Math.hypot(dx, dy, dz) || 1, seen = eye.z > s.z && l < 26 && (dx * fwd.x + dy * fwd.y + dz * fwd.z) / l > (l < 4 ? -0.2 : 0.2), every = A.quality > 0.6 ? 2 : A.quality > 0.2 ? 3 : 5; if (!seen || (this.on && ++this.n % every)) return;
    this.half = this.half ? 0 : 1; const b = this.half ? who : mon; if (b) this.shoot(b, this.half, dt * every * 2); this.on = true; this.glass.material.uniforms.on.value = 1; if (!b) this.blank(this.half);
  }
  view(half) { const t = this.rt; t.viewport.set((half * W) / 2, 0, W / 2, H); t.scissor.copy(t.viewport); t.scissorTest = true; }
  /** Draw into the picture, and leave the headset's own drawing exactly as it was. */
  into(half, draw) { const r = this.app.renderer, was = r.getRenderTarget(), xr = r.xr.enabled; this.view(half); r.xr.enabled = false; r.setRenderTarget(this.rt); try { draw(r); } finally { r.setRenderTarget(was); r.xr.enabled = xr; } }
  blank(half) { this.into(half, (r) => { r.setClearColor(0x000000, 1); r.clear(); }); }
  shoot(b, half, dt) {
    const A = this.app, eye = b.head.p, fwd = FWD.clone().applyQuaternion(b.head.q), av = this.avatars, mode = A.room.mode; this.swap();
    try {
      const role = b.monster ? 'monster' : 'runner', E = A.sight(role, mode, this.map); this.level.power = E.power; this.level.mist = E.mist; A.shine({ head: eye, fwd, role, flame: b.look?.flame, beam: b.light ? 1 : 0, power: E.power, map: this.map, others: this.bodies.filter((q) => q !== b).map((q) => ({ p: q.head.p, d: q.head.p.distanceTo(eye), monster: q.monster, flame: q.look?.flame, eye: q.monster ? hushOf(q.look).eye : null, light: q.light, q: q.head.q, din: q.din })), obj: A.obj });
      U.uShow.value = A.showing(); this.level.update(dt, eye, Math.min(0.5, A.quality), settings.flash); const near = (q, far) => av.seen(q.head.p, eye, fwd, q.monster ? 2.7 : 1.4, q.shown ? 200 : far * (q.monster ? 2.2 : 1));
      for (const q of this.bodies) if (q === b) av.draw({ ...q, self: true }); else if (!q.ghost && near(q, this.level.range)) av.draw({ ...q, far: q.head.p.distanceTo(eye) > (q.monster ? 4.5 : 6) }); this.props.draw(av); A.things(av, this.map, this.doorK, A.obj); av.flush();
      this.cam.position.copy(eye); this.cam.quaternion.copy(b.head.q); this.cam.updateMatrixWorld(true); this.into(half, (r) => { const i = r.info, a = i.render.triangles, c = i.render.calls; r.render(this.scene, this.cam); this.stats.frames++; this.stats.tris = i.render.triangles - a; this.stats.calls = i.render.calls - c; });
    } finally { this.swap(); }
  }
  /** Somebody was torn apart out there. */
  gore(kind, pos, look, hold, torn, more) { return this.props?.add(kind, pos, look, hold, torn, more); }
  burst(at, dir, k, guts) { if (this.id) this.props.burst(at, this.world, dir, k, guts); }
}
