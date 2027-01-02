// v0.22.32 staging: handteacher6 more 劇情 — 「運動會」 sports day
// after 「家長日」, same checkStory system (seen stamped at dialogue
// end, old saves past the threshold backfill sequentially).
import fs from 'node:fs'; import assert from 'node:assert'; import vm from 'node:vm';
const root = new URL('../', import.meta.url);
const html = fs.readFileSync(new URL('index.html', root), 'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('version.json', root), 'utf8')).version, '0.22.121');
assert.ok(html.includes("window.ACME_VERSION='0.22.121'"));
assert.ok(html.includes('v0.22.121 切換'), 'settings version pill');
const versions = JSON.parse(fs.readFileSync(new URL('versions.json', root), 'utf8')).versions;
assert.equal(versions[0].version, '0.22.121'); assert.equal(versions[0].path, './');
assert.ok(versions.some(v => v.version === '0.22.31' && v.path === 'versions/v0.22.31/'), 'v0.22.31 snapshot listed');
assert.ok(html.includes("{version:'0.22.31',label:'v0.22.31（測試版）',path:'versions/v0.22.31/'}"), 'fallback lists snapshot');
// wiring: flag, threshold above parents day, dispatch, order after parents day
for (const t of ['SPORTS_DAY','sportsDayVisit:false',
  "['sportsday','sportsDayVisit',85000,1750]","case 'sportsday':return [SPORTS_DAY,'返去經營'];"])
  assert.ok(html.includes(t), 'story wiring: ' + t);
assert.ok(html.indexOf("'parentsday','parentsDayVisit'") < html.indexOf("'sportsday','sportsDayVisit'"),
  'sports day after parents day');
// content: tangzisen + billy + windson speak, choice, clean end, known lines
const block = html.slice(html.indexOf('var SPORTS_DAY'), html.indexOf('];', html.indexOf('var SPORTS_DAY')));
assert.ok(block.includes('choices:['), 'SPORTS_DAY has a choice');
assert.ok(block.includes('end:true'), 'SPORTS_DAY ends cleanly');
for (const who of ["who:'tangzisen'","who:'billy'","who:'windson'"])
  assert.ok(block.includes(who), 'sports day speaker ' + who);
for (const t of ['運動會','0 分新生','如是者','掙扎','罰抄三次','先除後乘','chill','由 0 分到 100 分'])
  assert.ok(block.includes(t), 'story content: ' + t);
const wn = html.slice(html.indexOf('window.ACME_WHATS_NEW='), html.indexOf('window.acmeWhatsNewKey'));
for (const needle of ['劇情進度','科學展覽','$160,000','累積收入'])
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
const seenAllButSportsDay = { goal:1, billy:1, mrs:1, windson:1, zhou:1, tangzisen:1,
  gather:1, exameve:1, examday:1, resultsday:1, graduation:1, newyear:1, firstquiz:1, parentsday:1 };
// old save way past threshold, 家長日 seen: 運動會 backfills on entry
{
  const h = harness({ coins: 95000, earned: 95000, served: 6063,
    storySeenMigrated: 1, storySeen: { ...seenAllButSportsDay } });
  h.migrate(); h.enterClassroom(); h.check();
  assert.deepEqual(h.fired.map(f => f.script), ['sportsday'], '運動會 fires on entry backfill');
  assert.equal(h.fired[0].label, '返去經營', 'end button returns to classroom');
  assert.equal(h.sb.ty.storySeen.sportsday, undefined, 'not seen until dialogue ends');
  h.fired[0].endFn();
  assert.equal(h.sb.ty.storySeen.sportsday, 1, 'seen after end button');
  h.advance(600000); h.enterClassroom(); h.check();
  assert.equal(h.fired.length, 1, 'no replay once seen');
}
// 家長日 unseen queues before 運動會 (sequential, no skipping)
{
  const seen = { ...seenAllButSportsDay }; delete seen.parentsday;
  const h = harness({ coins: 95000, earned: 95000, served: 6063,
    storySeenMigrated: 1, storySeen: seen });
  h.migrate(); h.enterClassroom(); h.check();
  assert.deepEqual(h.fired.map(f => f.script), ['parentsday'], 'parents day first');
  h.fired[0].endFn(); h.advance(91000); h.check();
  assert.deepEqual(h.fired.map(f => f.script), ['parentsday', 'sportsday'],
    'sports day after parents day + cooldown');
}
// below threshold: quiet
{
  const h = harness({ coins: 80000, earned: 80000, served: 1600,
    storySeenMigrated: 1, storySeen: { ...seenAllButSportsDay } });
  h.migrate(); h.enterClassroom(); h.check();
  assert.deepEqual(h.fired, [], 'below $85,000/1,750: nothing');
}
console.log('v2232 story ok');
