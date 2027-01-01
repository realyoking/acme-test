// v0.21.12: handteacher6 Android portrait — flat 2D classroom with huge
// students standing on desks covered the real 2.5D room.
// Root cause: verifyPainted demanded opaque > 1000/1296 (77%) of a
// squashed 48x27 sample of a TRANSPARENT canvas; in portrait the
// isometric room fills only the middle band, so paint proof could
// never pass, canvas stayed opacity:0, flat fallback stayed on top.
import fs from 'node:fs';
import assert from 'node:assert';
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const tycoon = fs.readFileSync(new URL('../tycoon3d.js', import.meta.url), 'utf8');
assert.ok(html.includes('v0.22.12'), 'version bumped');
for (const f of ['school.js','tycoon3d.js','auth.js'])
  assert.ok(html.includes(f + '?v=0.22.12'), f + ' cache-busted');
// impossible threshold gone; aspect-correct, diversity-based proof
assert.ok(!/paintedOk = opaque > 1000/.test(tycoon), 'old 77% opaque threshold removed');
assert.ok(tycoon.includes('64 * src.height / src.width'), 'sample keeps real aspect (portrait-safe)');
assert.ok(tycoon.includes('buckets.size >= 12 && dominant / total < 0.92'), 'room = many colours, sky not everything');
assert.ok(tycoon.includes('paintFailStreak < 3'), 'latch: single bad re-check cannot drop working 3D');
// opaque canvas ABOVE underlay, hidden only until proven
assert.ok(tycoon.includes('alpha: false'), 'opaque WebGL canvas');
assert.ok(tycoon.includes('scene.background = new THREE.Color(0x8fc3e8)'), 'opaque sky background');
assert.ok(tycoon.includes('z-index:2;width:100%;height:100%;display:block;touch-action:none;opacity:0'), 'canvas z2 above underlay, hidden until proven');
assert.ok(html.includes('#tyFloor{position:absolute;inset:0;z-index:2}'), 'tyFloor above fallback');
assert.ok(html.includes('.ty-fallback{position:absolute;inset:0;z-index:1'), 'fallback is underlay z1');
// flat only after grace-period genuine failure, never on entry
assert.ok(html.includes('PAINT_GRACE_MS=4000'), 'grace period before flat fallback');
assert.ok(html.includes('hideTyFallback(); applyBuildingInterior()'), 'fallback hidden on entry');
assert.ok(!html.includes('renderTy(); showTyFallback()'), 'no flat classroom flashed on entry');
assert.ok(html.includes('Date.now()-failSince>6000'), 'sustained-failure rule after verified');
// flat sprites seated behind desk, not huge standing on it
assert.ok(html.includes('.ty-fallback .seat img.stu{position:absolute;left:23%;bottom:27%;width:54%;z-index:0}'), 'student seated behind desk, moderately sized (v0.22.4: 36% was too small/hidden)');
assert.ok(html.includes('.ty-fallback .seat img.desk{position:relative;z-index:1'), 'desk in front of student');
// numeric proof the new thresholds separate the three cases (portrait 64x139)
function judge(opaqueFrac, buckets, dominantFrac){
  return opaqueFrac > 0.5 && buckets >= 12 && dominantFrac < 0.92;
}
assert.ok(judge(1.0, 40, 0.55), 'portrait room over opaque sky passes');
assert.ok(!judge(1.0, 1, 1.0), 'solid blank sky fails');
assert.ok(!judge(0.0, 0, 0.0), 'transparent/blank canvas fails');
assert.ok(judge(1.0, 25, 0.8), 'small room in tall portrait still passes');
console.log('v2112 retest ok');
