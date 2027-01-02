// v0.22.27 staging (dih v0.22.26 retest): 「放榜日」 never fired on an old
// save at $80,532 / 6,063 students (3 classroom entries, refresh, school
// return). Root causes: visit flag set+saved BEFORE the dialogue opened
// (hidden/interrupted dialogue = beat lost forever; casino/settings/
// school/whats-new/offline missing from modalBusy), and a ready beat
// still had to wait out the $60/50s gate. Fix: storySeen stamped only at
// dialogue end, eligibility = not-seen, one-time migration stamps older
// flagged beats but NOT resultsday, entry backfill skips the gate wait.
import fs from 'node:fs'; import assert from 'node:assert'; import vm from 'node:vm';
const root = new URL('../', import.meta.url);
const html = fs.readFileSync(new URL('index.html', root), 'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('version.json', root), 'utf8')).version, '0.22.122');
assert.ok(html.includes("window.ACME_VERSION='0.22.122'"));
assert.ok(html.includes('v0.22.122 切換'), 'settings version pill');
const versions = JSON.parse(fs.readFileSync(new URL('versions.json', root), 'utf8')).versions;
assert.equal(versions[0].version, '0.22.122'); assert.equal(versions[0].path, './');
assert.ok(versions.some(v => v.version === '0.22.27' && v.path === 'versions/v0.22.27/'), 'v0.22.27 snapshot listed');
assert.ok(html.includes("{version:'0.22.27',label:'v0.22.27（測試版）',path:'versions/v0.22.27/'}"), 'fallback lists snapshot');
// modalBusy now covers every screen that can cover the dialogue
for (const id of ['casinoScreen', 'settings', 'whatsNewPop', 'offlinePop', 'school', 'street', 'boss', 'loadout'])
  assert.ok(html.includes("'" + id + "'"), 'modalBusy covers ' + id);
// entry backfill wiring
assert.ok(html.includes('if(nextStoryBeat())storyGateSince=Math.min(storyGateSince||Date.now(),Date.now()-50000);'),
  'ready beat at entry skips gate wait');
assert.ok(html.includes('setTimeout(function(){if(tyEl.classList.contains(\'show\'))checkStory();},2500);'),
  'entry story check ~2.5s');
assert.ok(html.includes('ty.storySeen[beat]=1; saveTy(); startTycoon(true);'),
  'seen stamped at dialogue end, not at fire');
const wn = html.slice(html.indexOf('window.ACME_WHATS_NEW='), html.indexOf('window.acmeWhatsNewKey'));
for (const needle of ['劇情進度','科學展覽','$160,000','累積收入'])
  assert.ok(wn.includes(needle), 'whats-new: ' + needle);

// --- run the REAL story code against dih's old save ---
const segA = html.slice(html.indexOf('  var STORY_BEATS=['), html.indexOf('  function normalizeTy(){'));
const segB = html.slice(html.indexOf('  function checkStory(){'), html.indexOf('  var CHAPTER1=['));
assert.ok(segA.includes('normalizeStorySave') && segB.includes('nextStoryBeat()'), 'extracted story code');

function makeSave(over) {
  return Object.assign({
    coins: 80532, earned: 80532, served: 6063,
    goalDone: true, billyVisit: true, mrsCall: true, windsonVisit: true,
    zhouVisit: true, tangzisenVisit: true, teachersGatherVisit: true,
    examEveVisit: true, examDayVisit: true, resultsDayVisit: true, // flagged in v0.22.26, never seen
  }, over || {});
}
function harness(ty) {
  const fired = [];
  let now = 1_700_000_000_000;
  const sb = {
    ty, _modal: false, _classroom: true,
    tyEl: { classList: { contains: () => sb._classroom } },
    modalBusy: () => sb._modal,
    sessionEarnedStart: null, storyCooldownUntil: 0, storyGateSince: 0,
    saveTy() {}, stopTycoonTimers() {}, startTycoon() {},
    startDialogue(script, label, endFn) { fired.push({ script, label, endFn }); },
    GOAL_SCRIPT: 'goal', BILLY_VISIT: 'billy', MRS_CALL: 'mrs',
    WINDSON_VISIT: 'windson', ZHOU_VISIT: 'zhou', TANGZISEN_VISIT: 'tangzisen',
    TEACHERS_GATHER: 'gather', EXAM_EVE: 'exameve', EXAM_DAY: 'examday',
    RESULTS_DAY: 'resultsday', GRADUATION: 'graduation', NEW_YEAR: 'newyear', FIRST_QUIZ: 'firstquiz', PARENTS_DAY: 'parentsday', SPORTS_DAY: 'sportsday', SCHOOL_TRIP: 'schooltrip', SINGING_CONTEST: 'singingcontest', SCIENCE_FAIR: 'sciencefair', SCHOOL_ANNIVERSARY: 'schoolanniversary', SUMMER_CAMP: 'summercamp', OPENING_CEREMONY: 'openingceremony', MOCK_EXAM_WEEK: 'mockexamweek', MOCK_EXAM_RESULTS: 'mockexamresults', FINAL_SPRINT: 'finalsprint', FORMAL_EXAM_WEEK: 'formalexamweek', FORMAL_RESULTS_DAY: 'formalresultsday',
    Date: { now: () => now },
  };
  vm.createContext(sb);
  vm.runInContext(segA + segB, sb);
  return {
    sb, fired,
    advance: ms => { now += ms; },
    check: () => vm.runInContext('checkStory()', sb),
    migrate: () => vm.runInContext('normalizeStorySave()', sb),
    enterClassroom: () => { // mirrors startTycoon entry backfill
      vm.runInContext(`if(sessionEarnedStart===null){sessionEarnedStart=ty.earned;storyGateSince=Date.now();}
        if(nextStoryBeat())storyGateSince=Math.min(storyGateSince||Date.now(),Date.now()-50000);`, sb);
    },
  };
}

// dih case: flagged-but-unseen resultsday backfills on entry, older beats
// are stamped seen by migration (no whole-story replay)
{
  const h = harness(makeSave());
  h.migrate();
  assert.equal(h.sb.ty.storySeen.resultsday, undefined, 'resultsday not auto-stamped');
  assert.equal(h.sb.ty.storySeen.examday, 1, 'older beats stamped seen');
  h.enterClassroom(); h.check();
  assert.deepEqual(h.fired.map(f => f.script), ['resultsday'], '放榜日 fires on entry backfill');
  assert.equal(h.sb.ty.storySeen.resultsday, undefined, 'not seen until dialogue ends');
  // interrupted (refresh mid-dialogue): still unseen -> refires next entry
  h.advance(91000); h.enterClassroom(); h.check();
  assert.equal(h.fired.length, 2, 'interrupted dialogue refires');
  // finish it: seen stamped, never replays
  h.fired[1].endFn();
  assert.equal(h.sb.ty.storySeen.resultsday, 1, 'seen after end button');
  h.advance(600000); h.enterClassroom(); h.check();
  // v0.22.28: next beat is 畢業禮 (graduation) — resultsday itself never replays
  assert.deepEqual(h.fired.map(f => f.script), ['resultsday', 'resultsday', 'graduation'],
    'no resultsday replay once seen; graduation queues next');
}
// flag never set (blocked before firing): also fires
{
  const h = harness(makeSave({ resultsDayVisit: false }));
  h.migrate(); h.enterClassroom(); h.check();
  assert.deepEqual(h.fired.map(f => f.script), ['resultsday'], 'unflagged old save fires');
  assert.equal(h.sb.ty.resultsDayVisit, true, 'flag set at fire');
}
// already seen in a migrated save: nothing
{
  const h = harness(makeSave({ storySeenMigrated: 1, storySeen: { goal:1, billy:1, mrs:1, windson:1, zhou:1, tangzisen:1, gather:1, exameve:1, examday:1, resultsday: 1, graduation: 1, newyear: 1, firstquiz: 1, parentsday: 1, sportsday: 1, schooltrip: 1, singingcontest: 1 } }));
  h.migrate(); h.enterClassroom(); h.check();
  assert.deepEqual(h.fired, [], 'seen resultsday does not replay');
}
// modal covering / classroom closed: no hidden fire, fires when clear
{
  const h = harness(makeSave());
  h.migrate(); h.enterClassroom();
  h.sb._modal = true; h.check();
  assert.deepEqual(h.fired, [], 'no fire under another screen');
  h.sb._modal = false; h.sb._classroom = false; h.check();
  assert.deepEqual(h.fired, [], 'no fire outside classroom');
  h.sb._classroom = true; h.check();
  assert.deepEqual(h.fired.map(f => f.script), ['resultsday'], 'fires once clear');
}
// sequential: examday unseen queues before resultsday, 90s cooldown spaces
{
  const h = harness(makeSave({ storySeenMigrated: 1, storySeen: {} }));
  h.migrate(); h.enterClassroom(); h.check();
  assert.deepEqual(h.fired.map(f => f.script), ['goal'], 'earliest unseen first');
  h.fired[0].endFn(); h.advance(60000); h.enterClassroom(); h.check();
  assert.equal(h.fired.length, 1, 'cooldown spaces beats');
  h.advance(31000); h.check();
  assert.deepEqual(h.fired.map(f => f.script), ['goal', 'billy'], 'next beat after cooldown');
}
// NaN earned self-heals from coins; below threshold stays quiet
{
  const h = harness(makeSave({ earned: NaN }));
  h.migrate();
  assert.equal(h.sb.ty.earned, 80532, 'earned derived from coins');
  h.enterClassroom(); h.check();
  assert.deepEqual(h.fired.map(f => f.script), ['resultsday'], 'fires after self-heal');
  const low = harness({ coins: 100, earned: 100, served: 5 });
  low.migrate(); low.enterClassroom(); low.check();
  assert.deepEqual(low.fired, [], 'below threshold: nothing');
  const str = harness(makeSave({ earned: '80532', served: '6063' }));
  str.migrate(); str.enterClassroom(); str.check();
  assert.deepEqual(str.fired.map(f => f.script), ['resultsday'], 'string numbers coerced');
}
console.log('v2227 story-backfill ok');
