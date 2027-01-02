// v0.22.104 staging: dih v0.22.98 retest FAIL item9 — classroom blank
// blue gradient 10-20s+, no 3D, no loading hint, re-enter same.
// Root cause: retry only re-called start() on a dead/non-compositing
// WebGL context; loading chip only appeared after a 4s grace and the
// watchdog could be satisfied by a drawing-buffer paint proof while
// nothing composited. Fix: immediate centred loading + retry button,
// full renderer rebuild at lower quality tiers, capped pixel ratio,
// context-lost auto-rebuild, stricter watchdog. Never 2D flat.
// Plus visit 2.5D: tab contrast, sign wrap, sloped roof, chairs.
import fs from 'node:fs'; import assert from 'node:assert';
const root = new URL('../', import.meta.url);
const html = fs.readFileSync(new URL('index.html', root), 'utf8');
const tycoon = fs.readFileSync(new URL('tycoon3d.js', root), 'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('version.json', root), 'utf8')).version, '0.22.122');
assert.ok(html.includes("window.ACME_VERSION='0.22.122'"));
assert.ok(html.includes('v0.22.122 切換'), 'settings version pill');
const versions = JSON.parse(fs.readFileSync(new URL('versions.json', root), 'utf8')).versions;
assert.equal(versions[0].version, '0.22.122'); assert.equal(versions[0].path, './');
assert.ok(versions.some(v => v.version === '0.22.99' && v.path === 'versions/v0.22.99/'), 'v0.22.99 snapshot listed');
assert.ok(html.includes("{version:'0.22.99',label:'v0.22.99（測試版）',path:'versions/v0.22.99/'}"), 'fallback lists snapshot');
for (const t of ['school.js?v=0.22.122', 'tycoon3d.js?v=0.22.122'])
  assert.ok(html.includes(t), 'cache bust ' + t);

// --- classroom 3D actually paints / recovers ---
assert.ok(tycoon.includes('async function rebuild(opts)'), 'renderer rebuild exists');
assert.ok(tycoon.includes('renderer.forceContextLoss()'), 'old context released');
assert.ok(tycoon.includes('qualityTier = Math.min(2, qualityTier + 1)'), 'rebuild lowers quality tier');
assert.ok(tycoon.includes('qualityTier === 0 ? 1.5 : qualityTier === 1 ? 1.25 : 1'), 'pixel ratio capped/tiered');
assert.ok(tycoon.includes('if (qualityTier >= 2) renderer.shadowMap.enabled = false'), 'lowest tier drops shadows, keeps 3D');
assert.ok(tycoon.includes('contextLost = true'), 'context loss tracked');
assert.ok(tycoon.includes('if (running && contextLost) rebuild()'), 'context loss auto-rebuilds');
assert.ok(tycoon.includes('!renderer.domElement.isConnected'), 'start() heals detached canvas');
assert.ok(tycoon.includes("renderer.domElement.style.opacity = '1'"), 'canvas always visible, no 2D');
assert.ok(html.includes('.ty-fallback{display:none!important}'), 'flat div permanently hidden');
assert.ok(html.includes('id="ty3dRetry"'), 'visible retry button');
assert.ok(html.includes('即刻重試 3D'), 'retry button label');
assert.ok(html.includes('showTyFallback();\n    var seq=++tyStartSeq'), 'loading chip FIRST on entry, before renderTy (v0.22.104)');
assert.ok(html.includes('window.AcmeTycoon.rebuild'), 'watchdog/button escalate to rebuild');
assert.ok(html.includes('d.paintedAgoMs<2500'), 'watchdog needs fresh paint proof');
assert.ok(html.includes('已等 '), 'chip shows elapsed seconds, never silent blank');
assert.ok(!html.includes('已切換平面課室'), 'no flat-mode toast');

// --- visit 2.5D fixes ---
assert.ok(html.includes('.visit-floor-tabs button{border:2.5px solid #1c2340;border-radius:999px;background:#fff8e7;\n    color:#1c2340'), 'unselected tab dark text on cream');
assert.ok(html.includes('max-width:calc(100% - 76px);white-space:normal'), 'sign wraps, no truncation');
assert.ok(!html.includes('max-width:58%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis'), 'old truncating sign gone');
assert.ok(html.includes('class="visit-roof"'), 'sloped roof element');
assert.ok(html.includes('.visit-roof{'), 'roof CSS');
assert.ok(html.includes('<div class="chair"></div>'), 'chairs behind desks');

const wn = html.slice(html.indexOf('window.ACME_WHATS_NEW='), html.indexOf('window.acmeWhatsNewKey'));
for (const t of ['修好入課室得返藍色畫面', '即刻重試 3D', '樓層掣', '斜屋頂'])
  assert.ok(wn.includes(t), 'whats-new: ' + t);
console.log('v22100 classroom-rebuild+visit ok');
