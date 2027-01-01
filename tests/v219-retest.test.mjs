// v0.21.12: Hive v0.21.8 retest — classroom blank 20s+, fallback never fired
// because its timer only ran while the 3D module was missing.
import fs from 'node:fs';
import assert from 'node:assert';
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const tycoon = fs.readFileSync(new URL('../tycoon3d.js', import.meta.url), 'utf8');
assert.ok(html.includes('v0.22.12'), 'version bumped');
for (const f of ['school.js','tycoon3d.js','auth.js'])
  assert.ok(html.includes(f + '?v=0.22.12'), f + ' cache-busted');
// pixel-verified paint proof in tycoon
assert.ok(tycoon.includes('function verifyPainted()'), 'verifyPainted');
assert.ok(tycoon.includes('buckets.size >= 12'), 'colour-bucket proof, solid sky fails');
assert.ok(tycoon.includes('paintedOk'), 'paintedOk exposed');
assert.ok(tycoon.includes('paintedOk = false; paintFailStreak = 0; syncCanvasVisibility();'), 'context lost clears paint proof (v0.21.12)');
// unconditional watchdog in index: fires even if module loaded but blank
assert.ok(html.includes('var paintWatch=setInterval'), 'unconditional paint watchdog');
assert.ok(html.includes('Date.now()-enteredAt>PAINT_GRACE_MS'), 'fallback after grace period unverified (v0.21.12, was 2.5s)');
assert.ok(html.includes('d.paintedOk'), 'watchdog checks paintedOk');
assert.ok(html.includes('Date.now()-lastRafAt<1200'), 'watchdog checks rAF presenting');
assert.ok(!html.includes('tries===40'), 'old module-missing-only timer gone');
// spawner no longer gated on 3D start resolving
const entry = html.slice(html.indexOf('function startTycoon'), html.indexOf('function stopTycoon()'));
assert.ok(entry.indexOf('armSpawner()') < entry.indexOf('window.AcmeTycoon.start'), 'spawner armed before 3D start');
console.log('v219 retest ok');
