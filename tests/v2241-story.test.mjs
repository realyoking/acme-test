// v0.22.52 staging: handteacher6 more 劇情 — 「模擬試週」 mock exam week
// after 「開學典禮」, same checkStory system (seen stamped at dialogue
// end, old saves past the threshold backfill sequentially).
import fs from 'node:fs'; import assert from 'node:assert'; import vm from 'node:vm';
const root = new URL('../', import.meta.url);
const html = fs.readFileSync(new URL('index.html', root), 'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('version.json', root), 'utf8')).version, '0.22.112');
assert.ok(html.includes("window.ACME_VERSION='0.22.112'"));
assert.ok(html.includes('v0.22.112 切換'), 'settings version pill');
const versions = JSON.parse(fs.readFileSync(new URL('versions.json', root), 'utf8')).versions;
assert.equal(versions[0].version, '0.22.112'); assert.equal(versions[0].path, './');
assert.ok(versions.some(v => v.version === '0.22.40' && v.path === 'versions/v0.22.40/'), 'v0.22.40 snapshot listed');
assert.ok(html.includes("{version:'0.22.40',label:'v0.22.40（測試版）',path:'versions/v0.22.40/'}"), 'fallback lists snapshot');
// wiring: flag, threshold above summer camp, dispatch, order
for (const t of ['MOCK_EXAM_WEEK','mockExamWeekVisit:false',
  "['mockexamweek','mockExamWeekVisit',350000,6000]","case 'mockexamweek':return [MOCK_EXAM_WEEK,'返去經營'];",
  "mockexamweek:'模擬試週'"])
  assert.ok(html.includes(t), 'story wiring: ' + t);
assert.ok(html.indexOf("'openingceremony','openingCeremonyVisit'") < html.indexOf("'mockexamweek','mockExamWeekVisit'"),
  'mock exam week after opening ceremony');
// content: tangzisen + billy + mrslee speak, choice, clean end, known lines
const block = html.slice(html.indexOf('var MOCK_EXAM_WEEK'), html.indexOf('];', html.indexOf('var MOCK_EXAM_WEEK')));
assert.ok(block.includes('choices:['), 'MOCK_EXAM_WEEK has a choice');
assert.ok(block.includes('end:true'), 'MOCK_EXAM_WEEK ends cleanly');
for (const who of ["who:'tangzisen'","who:'billy'","who:'mrslee'"])
  assert.ok(block.includes(who), 'mock exam week speaker ' + who);
for (const t of ['模擬試週','0 分新生','開學典禮','唔使罰抄三次','先除後乘','由 0 分到 100 分'])
  assert.ok(block.includes(t), 'story content: ' + t);
const wn = html.slice(html.indexOf('window.ACME_WHATS_NEW='), html.indexOf('window.acmeWhatsNewKey'));
for (const needle of ['正式考試週','$600,000','劇情進度','科學展覽','$160,000','累積收入'])
  assert.ok(wn.includes(needle), 'whats-new: ' + needle);

// --- run the REAL story code: old save past threshold backfills ---
const segA = html.slice(html.indexOf('  var STORY_BEATS=['), html.indexOf('  function normalizeTy(){'));
const segB = html.slice(html.indexOf('  function checkStory(){'), html.indexOf('  var CHAPTER1=['));
function harness(ty) {
  const fired = []; let now = 1_700_000_000_000;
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
    RESULTS_DAY: 'resultsday', GRADUATION: 'graduation', NEW_YEAR: 'newyear',
    FIRST_QUIZ: 'firstquiz', PARENTS_DAY: 'parentsday', SPORTS_DAY: 'sportsday', SCHOOL_TRIP: 'schooltrip', SINGING_CONTEST: 'singingcontest', SCIENCE_FAIR: 'sciencefair', SCHOOL_ANNIVERSARY: 'schoolanniversary', SUMMER_CAMP: 'summercamp', OPENING_CEREMONY: 'openingceremony', MOCK_EXAM_WEEK: 'mockexamweek', MOCK_EXAM_RESULTS: 'mockexamresults', FINAL_SPRINT: 'finalsprint', FORMAL_EXAM_WEEK: 'formalexamweek', FORMAL_RESULTS_DAY: 'formalresultsday',
    Date: { now: () => now },
  };
  vm.createContext(sb); vm.runInContext(segA + segB, sb);
  return { sb, fired, advance: ms => { now += ms; },
    check: () => vm.runInContext('checkStory()', sb),
    migrate: () => vm.runInContext('normalizeStorySave()', sb),
    enterClassroom: () => vm.runInContext(
      `if(sessionEarnedStart===null){sessionEarnedStart=ty.earned;storyGateSince=Date.now();}
       if(nextStoryBeat())storyGateSince=Math.min(storyGateSince||Date.now(),Date.now()-50000);`, sb) };
}
const seenAllButMockExam = { goal:1, billy:1, mrs:1, windson:1, zhou:1, tangzisen:1,
  gather:1, exameve:1, examday:1, resultsday:1, graduation:1, newyear:1, firstquiz:1, parentsday:1, sportsday:1, schooltrip:1, singingcontest:1, sciencefair:1, schoolanniversary:1, summercamp:1, openingceremony:1 };
// old save way past threshold, 開學典禮 seen: 模擬試週 backfills on entry
{
  const h = harness({ coins: 390000, earned: 390000, served: 7000,
    storySeenMigrated: 1, storySeen: { ...seenAllButMockExam } });
  h.migrate(); h.enterClassroom(); h.check();
  assert.deepEqual(h.fired.map(f => f.script), ['mockexamweek'], '模擬試週 fires on entry backfill');
  assert.equal(h.fired[0].label, '返去經營', 'end button returns to classroom');
  assert.equal(h.sb.ty.storySeen.mockexamweek, undefined, 'not seen until dialogue ends');
  h.fired[0].endFn();
  assert.equal(h.sb.ty.storySeen.mockexamweek, 1, 'seen after end button');
  h.advance(600000); h.enterClassroom(); h.check();
  assert.equal(h.fired.length, 1, 'no replay once seen');
}
// 開學典禮 unseen queues before 模擬試週 (sequential, no skipping)
{
  const seen = { ...seenAllButMockExam }; delete seen.openingceremony;
  const h = harness({ coins: 390000, earned: 390000, served: 7000,
    storySeenMigrated: 1, storySeen: seen });
  h.migrate(); h.enterClassroom(); h.check();
  assert.deepEqual(h.fired.map(f => f.script), ['openingceremony'], 'opening ceremony first');
  h.fired[0].endFn(); h.advance(91000); h.check();
  assert.deepEqual(h.fired.map(f => f.script), ['openingceremony', 'mockexamweek'],
    'mock exam week after opening ceremony + cooldown');
}
// below threshold: quiet
{
  const h = harness({ coins: 340000, earned: 340000, served: 5800,
    storySeenMigrated: 1, storySeen: { ...seenAllButMockExam } });
  h.migrate(); h.enterClassroom(); h.check();
  assert.deepEqual(h.fired, [], 'below $350,000/6,000: nothing');
}
console.log('v2241 story ok');
