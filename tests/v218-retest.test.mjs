// v0.21.12: Hive v0.21.7 retest — classroom still blank blue gradient.
import fs from 'node:fs';
import assert from 'node:assert';
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const tycoon = fs.readFileSync(new URL('../tycoon3d.js', import.meta.url), 'utf8');
assert.ok(html.includes('v0.22.12'), 'version bumped');
for (const f of ['school.js','tycoon3d.js','auth.js'])
  assert.ok(html.includes(f + '?v=0.22.12'), f + ' cache-busted');
// synchronous first frame + rAF-stall watchdog (hidden/headless tab)
assert.ok(tycoon.includes('function frameStep()'), 'frameStep');
assert.ok(tycoon.includes('frameStep();\n    verifyPainted();'), 'sync first paint + verify in start');
assert.ok(tycoon.includes('performance.now() - lastFrameAt > 400'), 'watchdog补帧');
assert.ok(tycoon.includes('webglcontextlost'), 'context lost handled');
assert.ok(tycoon.includes('diagnostics()'), 'diagnostics exposed');
// 2D fallback classroom, never blank gradient
assert.ok(html.includes('function showTyFallback()'), 'fallback fn');
assert.ok(html.includes('ty3dLoading'), 'v0.22.104 loading chip, no flat label');
assert.ok(html.includes('assets/bg-classroom.webp') && html.includes('assets/desk.webp'), 'fallback art');
assert.ok(html.includes('paintWatch'), 'fallback via paint watchdog (v0.21.12)');
assert.ok(html.includes('hideTyFallback();'), 'fallback removed when 3D loads');
console.log('v218 retest ok');
