// v0.22.17 staging (handteacher6): tofu glyph fixes + more 劇情.
// Dice faces were unicode U+2680-2685 (tofu box on some phones), the goal
// bar expand arrow was a geometric glyph, flat-mode banner hid behind the
// goal panel. New story beats: WindSon / 周老師 / 唐子森 after Mrs Lee's call.
import fs from 'node:fs'; import assert from 'node:assert'; import vm from 'node:vm';
const root = new URL('../', import.meta.url);
const html = fs.readFileSync(new URL('index.html', root), 'utf8');
const school = fs.readFileSync(new URL('school.js', root), 'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('version.json', root), 'utf8')).version, '0.22.21');
assert.ok(html.includes("window.ACME_VERSION='0.22.109'"));
assert.ok(html.includes('v0.22.109 切換'), 'settings version pill');
const versions = JSON.parse(fs.readFileSync(new URL('versions.json', root), 'utf8')).versions;
assert.equal(versions[0].version, '0.22.109'); assert.equal(versions[0].path, './');
assert.ok(versions.some(v => v.version === '0.22.17' && v.path === 'versions/v0.22.17/'), 'v0.22.17 snapshot listed');
assert.ok(html.includes("{version:'0.22.17',label:'v0.22.17（測試版）',path:'versions/v0.22.17/'}"), 'fallback lists snapshot');

// no tofu-prone glyphs left in the fixed spots
for (const g of ['⚀','⚁','⚂','⚃','⚄','⚅','▾','▴','▲','▼','⌂'])
  assert.ok(!html.includes(g), 'glyph gone from index: ' + g);
assert.ok(!school.includes('⌂'), 'glyph gone from school.js');
assert.ok(html.includes('.dice-face{') && html.includes('.dice-face i.on'), 'dice pip CSS');
assert.ok(html.includes("content:'';position:absolute;right:10px;top:11px"), 'goal arrow is CSS triangle');
assert.ok(html.includes('.ty-goal.open::after{border-top:0'), 'goal arrow flips up');
assert.ok(html.includes('top:calc(196px + env(safe-area-inset-top))'), 'flat banner below goal panel');
assert.ok(/\.ty-fallback \.chip\{[^}]*font-size:16px/.test(html), 'flat banner bigger');

// dice pips: run the real function, each face has exactly n pips
const seg = html.slice(html.indexOf('var DICE_PIPS'), html.indexOf('function casinoDice'));
const sandbox = {}; vm.createContext(sandbox); vm.runInContext(seg, sandbox);
for (let n = 1; n <= 6; n++) {
  const face = sandbox.diceFaceHTML(n);
  assert.equal((face.match(/class="on/g) || []).length, n, 'face ' + n + ' pip count');
  assert.ok(face.includes('aria-label="' + n + '點"'), 'face ' + n + ' label');
}
assert.ok(sandbox.diceFaceHTML(1).includes('on big'), 'ace is big red pip');
// dice game uses pips in animation + result, display accepts HTML
assert.ok(html.includes('diceFaceHTML(d1)') && html.includes('diceFaceHTML(7-f)'), 'dice uses pips');
assert.ok(html.includes("displayText.indexOf('<')>=0"), 'result display accepts HTML');
assert.ok(html.includes("f.indexOf('<')>=0"), 'animation frames accept HTML');
assert.ok(html.includes('id="diceFace"><span class="dice-face"'), 'initial dice are CSS faces');

// new story beats wired into checkStory with save flags + thresholds
for (const t of ['WINDSON_VISIT','ZHOU_VISIT','TANGZISEN_VISIT',
                 'windsonVisit:false','zhouVisit:false','tangzisenVisit:false',
                 "beat='windson'","beat='zhou'","beat='tangzisen'",
                 'ty.earned>=3600&&ty.served>=90',
                 'ty.earned>=5200&&ty.served>=130',
                 'ty.earned>=7500&&ty.served>=180',
                 'startDialogue(WINDSON_VISIT','startDialogue(ZHOU_VISIT','startDialogue(TANGZISEN_VISIT'])
  assert.ok(html.includes(t), 'story wiring: ' + t);
// order: beats queue after Mrs Lee, one at a time (else-if chain)
assert.ok(html.indexOf("beat='mrs'") < html.indexOf("beat='windson'"), 'windson after mrs');
assert.ok(html.indexOf("beat='windson'") < html.indexOf("beat='zhou'"), 'zhou after windson');
assert.ok(html.indexOf("beat='zhou'") < html.indexOf("beat='tangzisen'"), 'tangzisen last');
// scripts use real characters, choices, and the teachers' known lines
for (const t of ["who:'windson'","who:'zhou'","who:'tangzisen'",
                 'Bio、Phy、Chem','去馬鞍山轉爆旋陀螺','唐子深紀念書院','你都在乎我嘅聲譽'.replace('你','我')])
  assert.ok(html.includes(t), 'story content: ' + t);
for (const name of ['WINDSON_VISIT','ZHOU_VISIT','TANGZISEN_VISIT']) {
  const block = html.slice(html.indexOf('var ' + name), html.indexOf('];', html.indexOf('var ' + name)));
  assert.ok(block.includes('choices:['), name + ' has a choice');
  assert.ok(block.includes('end:true'), name + ' ends cleanly');
}
console.log('v2217-tofu-story ok');
