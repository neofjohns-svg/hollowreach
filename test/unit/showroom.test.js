// The showroom: everything there is has a place in it, can be walked up to, and is only drawn when a doorway lets you see it.
import test from 'node:test'; import assert from 'node:assert/strict'; import { SHOP, DEFAULT_LOADOUT, hushXpFor } from '../../shared/rules.js'; import { getMap, staticWorld } from '../../shared/maps/index.js'; import { Nav } from '../../shared/nav.js'; import { through, plateOf } from '../../client/showroom.js';
const map = getMap('gym'), EX = map.exhibits, H = map.hall, of = (k) => EX.filter((e) => e.kind === k), far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

test('every monster, fur, hat and lantern light is on show exactly once', () => {
  for (const k of Object.keys(SHOP)) assert.deepEqual(of(k).map((e) => e.id).sort(), Object.keys(SHOP[k]).filter((id) => id !== 'none').sort(), k); assert.equal(EX.length, Object.keys(SHOP).reduce((n, k) => n + of(k).length, 0));
});
test('monsters in one part, cosmetics in the other, the hardest to earn at the far end, nobody in anybody’s way', () => {
  const M = of('hush'); for (const e of EX) assert.ok(e.kind === 'hush' ? e.z < 0.5 : e.z > 7.5, `${e.id} at ${e.z}`); const end = M.reduce((a, b) => (b.z < a.z ? b : a)); assert.equal(SHOP.hush[end.id].level, Math.max(...Object.values(SHOP.hush).map((h) => h.level)));
  for (const e of EX) for (const o of EX) if (e !== o && e.kind === o.kind) assert.ok(far(e, o) > { hush: 2.9, body: 1.3, hat: 0.8, flame: 1.2 }[e.kind], `${e.id} and ${o.id}: ${far(e, o).toFixed(2)} m`); for (const e of EX) assert.ok(e.x > 18 && e.x < 28 && e.z > -19.5 && e.z < 21.5, e.id);
});
test('from the lobby one can walk up to every plate, and it faces whoever reads it', () => {
  const W = staticWorld('gym'), nav = new Nav(W), { prev } = nav.flood(map.spawns[0]), bad = []; for (const e of EX) for (const p of e.plates) { const q = { x: p.x - Math.sin(p.yaw) * 0.95, y: 0.75, z: p.z - Math.cos(p.yaw) * 0.95 }, i = nav.nearest(q, 1); if (!(i >= 0 && prev[i] >= 0)) bad.push(`${e.id}: out of reach`); const d = { x: p.x - Math.sin(p.yaw) * 0.03 - q.x, y: p.y - q.y, z: p.z - Math.cos(p.yaw) * 0.03 - q.z }; if (W.sphereCast(q, 0.02, d)) bad.push(`${e.id}: something in front of the plate`); } assert.deepEqual(bad, []);
});
test('what no doorway shows is not drawn, what one does is', () => {
  const see = (x, z) => EX.filter((e) => through(H, { x, y: 1, z }, e, e.r)); assert.ok(see(-1, -3.4).length <= 3, 'from the middle of the lobby a glimpse, at most'); assert.equal(see(5, 12).filter((e) => e.kind !== 'hush').length, 0); assert.equal(see(15, -8).length, 0, 'behind the lobby wall'); assert.ok(see(23, 4).some((e) => e.kind === 'hush') && see(23, 4).some((e) => e.kind === 'body'), 'both parts from between them'); assert.equal(see(23, -8).filter((e) => e.kind === 'hush').length, of('hush').length); assert.equal(see(23, 14).filter((e) => e.kind !== 'hush').length, EX.length - of('hush').length); assert.ok(see(19, 13).filter((e) => e.kind === 'hush').length < 6);
  // and never the other way round: whatever a straight line reaches has to be counted in
  const W = staticWorld('gym'); let n = 0; for (let x = -14; x < 28; x += 3.1) for (let z = -18; z < 21; z += 3.3) { const eye = { x, y: 1.3, z }; if (!W.inBounds(eye) || W.distance(eye, 1) < 0.2) continue; for (const e of EX) { const t = { x: e.x - Math.sin(e.yaw) * 0.5 - x, y: 1.9 - 1.3, z: e.z - Math.cos(e.yaw) * 0.5 - z }; if (W.sphereCast(eye, 0.02, t)) continue; n++; assert.ok(through(H, eye, e, e.r), `${e.id} from ${x.toFixed(1)}, ${z.toFixed(1)}`); } } assert.ok(n > 300, `${n} lines of sight`);
});
test('plates say how to get it, and whether it is yours', () => {
  const P = { level: 3, coins: 0, owned: ['hat:acorn'], loadout: { ...DEFAULT_LOADOUT }, hush: { level: 4 } }, say = (k, id) => plateOf(k, id, P)[0]; assert.equal(say('hush', 'hush'), 'Wearing'); assert.equal(say('hush', 'latchjaw'), 'Unlocked'); assert.match(say('hush', 'choir'), new RegExp(`level 8.*${hushXpFor(8) / 100} kills`)); assert.equal(say('hat', 'acorn'), 'Yours'); assert.equal(say('body', 'moss'), 'Yours'); assert.equal(say('hat', 'cone'), '180 coins'); assert.match(say('hat', 'crown'), /Level 10.*1000 coins/); assert.equal(plateOf('hat', 'crown', null)[0], '');
});
