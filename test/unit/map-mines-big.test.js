import test from 'node:test'; import assert from 'node:assert/strict';
import checkMap from '../mapcheck.js';
checkMap('mines-big');
test('nothing new hangs in the air either', async () => {
  const { floating, moor } = await import('../../scripts/moor.js'), { getMap } = await import('../../shared/maps/index.js'), M = getMap('mines-big'); M.decorate(); moor(M); const left = floating(M); assert.ok(left.length <= 5 && left.every((q) => q.gap < 0.7), left.map((q) => `${q.at} ${q.size} ${q.gap}`).join('; '));
});
