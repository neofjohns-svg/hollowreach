import test from 'node:test'; import assert from 'node:assert/strict';
import checkMap from '../mapcheck.js';
checkMap('mines');
test('nothing hangs in the air: what floated is fastened to the rock, stands on the ground, or hangs from chains; and nothing anybody can touch has moved', async (t) => {
  const { floating, moor } = await import('../../scripts/moor.js'), { getMap } = await import('../../shared/maps/index.js'), M = getMap('mines'); M.decorate(); const solid = () => JSON.stringify(M.props.filter((p) => p.mask && !p.moored).map((p) => [p.x, p.y, p.z])), was = solid(), before = floating(M).length, done = moor(M), left = floating(M), chains = M.props.filter((p) => p.moored); t.diagnostic(`${before} things floated; ${JSON.stringify(done)}; ${left.length} left, ${chains.length} chains`); assert.ok(before > 100 && left.length <= 3, left.map((q) => `${q.at} ${q.size}`).join('; ')); assert.ok(left.every((q) => q.gap < 0.7)); assert.equal(solid(), was); assert.ok(chains.every((p) => p.collide === false && p.hy > 0 && p.hy < 9 && Number.isFinite(p.x + p.y + p.z))); assert.ok(!chains.some((p) => p.mat !== 'metal' && p.mat !== 'planks'));
});
