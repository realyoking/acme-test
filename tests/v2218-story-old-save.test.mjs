// v0.22.18 staging (dih retest): new story beats never fired on an old
// save far past every threshold ($67,612, 4716 students, minutes played).
// Root causes: $180 session gate reset on every classroom re-entry,
// checkStory only ran on pay events (no retry), $180+4min cooldown per
// beat. Fix: gate window survives re-entry, ready beat fires after $60
// earned OR 50s classroom play, 90s cooldown, 10s retry timer.
// Also: goal panel expanded lines were pale yellow on cream + covered by
// the 連對 badge; progress fractions showed numerator > denominator.
import fs from 'node:fs'; import assert from 'node:assert'; import vm from 'node:vm';
const root = new URL('../', import.meta.url);
const html = fs.readFileSync(new URL('index.html', root), 'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('version.json', root), 'utf8')).version, '0.22.21');
assert.ok(html.includes("window.ACME_VERSION='0.22.103'"));
assert.ok(html.includes('v0.22.103 切換'), 'settings version pill');
const versions = JSON.parse(fs.readFileSync(new URL('versions.json', root), 'utf8')).versions;
assert.equal(versions[0].version, '0.22.103'); assert.equal(versions[0].path, './');
assert.ok(versions.some(v => v.version === '0.22.17' && v.path === 'versions/v0.22.17/'), 'v0.22.17 snapshot listed');
assert.ok(html.includes("{version:'0.22.17',label:'v0.22.17（測試版）',path:'versions/v0.22.17/'}"), 'fallback lists snapshot');

// --- run the REAL checkStory against dih's old save ---
const seg = html.slice(html.indexOf('  function checkStory(){'),
                       html.indexOf('  var CHAPTER1='));
assert.ok(seg.includes("beat='windson'") && seg.includes('storyGateSince'), 'extracted checkStory');
let now = 1_700_000_000_000;
const fired = [];
const sandbox = {
  // old save: way past windson/zhou/tangzisen thresholds, earlier beats done,
  // new flags absent (pre-v0.22.17 save has no windsonVisit etc.)
  ty: { coins: 67612, earned: 67612, served: 4716,
        goalDone: true, billyVisit: true, mrsCall: true },
  modalBusy: () => sandbox._modal,
  _modal: false,
  sessionEarnedStart: null, storyCooldownUntil: 0, storyGateSince: 0,
  saveTy() {}, stopTycoonTimers() {},
  startDialogue(script) { fired.push(script); },
  startTycoon() {},
  GOAL_SCRIPT: 'goal', BILLY_VISIT: 'billy', MRS_CALL: 'mrs',
  WINDSON_VISIT: 'windson', ZHOU_VISIT: 'zhou', TANGZISEN_VISIT: 'tangzisen',
  Date: { now: () => now },
};
vm.createContext(sandbox);
vm.runInContext(seg, sandbox);
const check = () => vm.runInContext('checkStory()', sandbox);

// entering classroom: gate window starts, beat ready but not instant
check();
assert.deepEqual(fired, [], 'not all at once on entry');
// re-entering (street/school/boss return) must not wipe the window:
// startTycoon only seeds the gate when null
assert.ok(html.includes("if(sessionEarnedStart===null){sessionEarnedStart=ty.earned;storyGateSince=Date.now();}\n    clearInterval(storyTimer);"),
  're-entry keeps gate window');
// 49s of play, no income (flat mode / slow spawns): still waiting
now += 49000; check();
assert.deepEqual(fired, [], 'waits the full gate window');
// 50s: first queued beat fires even with zero session income
now += 1000; check();
assert.deepEqual(fired, ['windson'], 'windson fires on old save after 50s');
assert.equal(sandbox.ty.windsonVisit, true, 'flag saved');
// sequential: cooldown blocks zhou even though threshold long past
now += 60000; sandbox.ty.earned += 500; check();
assert.deepEqual(fired, ['windson'], 'zhou held by cooldown, not stacked');
// modal open at the moment cooldown ends: no fire, but timer retries later
now += 31000; sandbox._modal = true; check();
assert.deepEqual(fired, ['windson'], 'modal blocks beat');
sandbox._modal = false; check(); // 10s retry timer would call this
assert.deepEqual(fired, ['windson', 'zhou'], 'zhou fires after modal closes');
// tangzisen: its own 90s cooldown spaces it out (gate's 50s is inside it)
now += 89000; check();
assert.deepEqual(fired, ['windson', 'zhou'], 'tangzisen held by cooldown');
now += 2000; check();
assert.deepEqual(fired, ['windson', 'zhou', 'tangzisen'], 'tangzisen fires after cooldown');
// all beats done: nothing more, ever
now += 600000; sandbox.ty.earned += 100000; check();
assert.equal(fired.length, 3, 'no repeats');

// new player pacing unchanged in spirit: no beat before thresholds,
// gate window restarts at crossing (no instant fire mid-pay)
const s2 = { ...sandbox, ty: { coins: 0, earned: 480, served: 11 },
  sessionEarnedStart: null, storyCooldownUntil: 0, storyGateSince: 0, _modal: false };
fired.length = 0; vm.createContext(s2); vm.runInContext(seg, s2);
const check2 = () => vm.runInContext('checkStory()', s2);
check2(); assert.deepEqual(fired, [], 'below threshold: nothing');
s2.ty.earned = 500; s2.ty.served = 12; check2();
assert.deepEqual(fired, [], 'crossing does not insta-fire');
s2.ty.earned += 60; check2();
assert.deepEqual(fired, ['goal'], 'goal fires after $60 more');

// retry timer wired + cleaned up
assert.ok(html.includes("storyTimer=setInterval(function(){if(tyEl.classList.contains('show'))checkStory();},10000)"),
  '10s story retry timer');
assert.ok(html.includes('clearInterval(storyTimer); hideEvent()'), 'timer cleared on leave');
assert.ok(!html.includes('storyCooldownUntil=Date.now()+240000'), '4min cooldown gone');
assert.ok(!html.includes('ty.earned-sessionEarnedStart<180'), '$180 gate gone');

// --- goal panel contrast + 連對 badge overlap ---
for (const [sel, color] of [['#actStat', '#7a4d00'], ['#modeHud', '#1c4a8a'], ['#tyFloorInfo', '#5a4a1f']]) {
  const m = html.match(new RegExp('\\' + sel + '\\{[^}]*color:([^;}]+)'));
  assert.ok(m && m[1] === color, sel + ' dark on cream: ' + (m && m[1]));
}
assert.ok(!/#actStat\{[^}]*#ffe45e/.test(html) && !/#tyFloorInfo\{[^}]*#ffe9a8/.test(html),
  'no pale yellow left in goal panel');
assert.ok(html.includes('#tycoon.goal-open #actCombo{top:auto;bottom:calc(158px'),
  'combo badge parks below while goal open');
assert.ok(html.includes("tyEl.classList.toggle('goal-open',this.classList.contains('open'))"),
  'goal toggle drives badge position');

// --- progress fractions capped + comma formatting ---
assert.ok(html.includes('tyStudents.textContent=fmt(ty.served)'), 'students comma-formatted (4,716)');
assert.ok(html.includes('tyCoins.textContent=fmt(ty.coins)'), 'coins comma-formatted');
assert.ok(html.includes('fmt(Math.min(ty.earned,500))'), 'goal $ capped at /500');
assert.ok(html.includes("'大廈 Lv'+Math.min(ty.buildingLv,3)+'/3'"), 'zhou gate capped');
assert.ok(html.includes("'大廈 Lv'+Math.min(ty.buildingLv,5)+'/5'"), 'mrslee gate capped');
// missions/daily already cap cur at goal — keep it that way
assert.ok(html.includes('var cur=Math.min(m.target(),m.goal)'), 'mission cur capped');
assert.ok(html.includes('cur=Math.min(dailyProgress(m),m.goal)'), 'daily cur capped');
console.log('v2218-story-old-save ok');
