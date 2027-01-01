// v0.21.12: Hive v0.21.10 retest — still blue blank, no underlay visible.
// Root cause: scene.background is opaque blue, so unverified canvas covered
// the 2D underlay. Canvas now opacity:0 until real room paint is verified.
import fs from 'node:fs';
import assert from 'node:assert';
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const tycoon = fs.readFileSync(new URL('../tycoon3d.js', import.meta.url), 'utf8');
assert.ok(html.includes('v0.22.12'), 'version bumped');
for (const f of ['school.js','tycoon3d.js','auth.js'])
  assert.ok(html.includes(f + '?v=0.22.12'), f + ' cache-busted');
assert.ok(tycoon.includes('touch-action:none;opacity:0'), 'canvas hidden initially');
assert.ok(tycoon.includes("renderer.domElement.style.opacity = paintedOk ? '1' : '0'"), 'visibility tied to paint proof');
assert.ok((tycoon.match(/syncCanvasVisibility\(\)/g) || []).length >= 5, 'synced on every verify path + stop');
assert.ok(html.includes('.ty-fallback{position:absolute;inset:0;z-index:1'), 'underlay below canvas (v0.21.12)');
console.log('v2111 retest ok');
