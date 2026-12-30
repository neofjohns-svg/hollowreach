import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(import.meta.dirname, '../..'), files = (d) => fs.readdirSync(path.join(root, d), { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(`${d}/${f.name}`) : /\.m?js$/.test(f.name) ? [`${d}/${f.name}`] : []));
/** Lines are long here: a comment dropped into the middle of one switches off the rest of it, without a word from anybody. */
export const swallowed = (line) => { const m = line.match(/(?:^|[\s;{})])\/\/ (.*)$/); return !!m && /(\bthis\.\w+(\.\w+)*\(|\bif \([^)]*[.=<>!(]|\b(const|let) \w+ =|\breturn [\w.]+\(|\w\.\w+\([^)]*\);|\) => [{(])/.test(m[1].replace(/`[^`]*`/g, '')); };
test('no code behind a comment', () => {
  assert.ok(swallowed('a(); // so it goes if (p.flay > 0.45) for (const s of l) this.eyes.put(s);')); assert.ok(!swallowed("a('https://x.y/if (a.b)'); // as it should be, see act() and the rest of it")); const bad = ['client', 'server', 'shared', 'scripts'].flatMap((d) => files(d)).flatMap((f) => fs.readFileSync(path.join(root, f), 'utf8').split('\n').flatMap((l, i) => (swallowed(l) ? [`${f}:${i + 1} …${l.slice(l.lastIndexOf('// '), l.lastIndexOf('// ') + 130)}`] : []))); assert.deepEqual(bad, []);
});
