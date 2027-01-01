// v0.21.12: Hive v0.21.6 retest — blank classroom, silent homework, book tabs.
import fs from 'node:fs';
import assert from 'node:assert';
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const tycoon = fs.readFileSync(new URL('../tycoon3d.js', import.meta.url), 'utf8');
assert.ok(html.includes('v0.22.12'), 'version bumped');
for (const f of ['school.js','tycoon3d.js','auth.js'])
  assert.ok(html.includes(f + '?v=0.22.12'), f + ' cache-busted');
// classroom renders before assets finish; assets background + timeouts
const initBody = tycoon.slice(tycoon.indexOf('async function initOnce'));
assert.ok(initBody.indexOf('buildRoom()') < initBody.indexOf('loadAssetsBackground()'),
  'room built before background load');
assert.ok(!initBody.slice(0, initBody.indexOf('loadAssetsBackground()')).includes('await'),
  'init does not await assets');
assert.ok(tycoon.includes('function loadAssetsBackground()'), 'background loader');
assert.ok(tycoon.includes('withTimeout(loader.loadAsync'), 'model timeout');
assert.ok(tycoon.includes('clay fallback so seats are never invisible'), 'desk fallback');
assert.ok(tycoon.includes('refreshFurnitureModels'), 'late models placed');
// students spawn without sprite textures (canvas bust)
assert.ok(!tycoon.includes('!studentTextures.length || students.length'), 'spawn not texture-gated');
// homework never silent
assert.ok(html.includes('never silent'), 'homework feedback');
assert.ok(html.includes("info.textContent='冇學生，先招生'"), 'homework label feedback');
// book tabs no longer overlap sheet title
assert.ok(html.includes('padding:28px 16px'), 'book sheet top padding');
assert.ok(html.includes('.book-tab{flex:1') && !/\.book-tab\{[^}]*translateY\(5px\)/.test(html), 'tab overlap removed');
// seat label unambiguous
assert.ok(html.includes('枱櫈 '+''), 'seat label');
console.log('v217 retest ok');
