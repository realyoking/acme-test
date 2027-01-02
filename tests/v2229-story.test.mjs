// v0.22.29 staging: handteacher6 more 劇情 — 「新學年開學」 new school
// year beat after 「畢業禮」, same checkStory system (seen stamped at
// dialogue end, old saves past the threshold backfill sequentially).
import fs from 'node:fs'; import assert from 'node:assert'; import vm from 'node:vm';
const root = new URL('../', import.meta.url);
const html = fs.readFileSync(new URL('index.html', root), 'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('version.json', root), 'utf8')).version, '0.22.101');
assert.ok(html.includes("window.ACME_VERSION='0.22.101'"));
assert.ok(html.includes('v0.22.101 切換'), 'settings version pill');
const versions = JSON.parse(fs.readFileSync(new URL('versions.json', root), 'utf8')).versions;
assert.equal(versions[0].version, '0.22.101'); assert.equal(versions[0].path, './');
assert.ok(versions.some(v => v.version === '0.22.29' && v.path === 'versions/v0.22.29/'), 'v0.22.29 snapshot listed');
assert.ok(html.includes("{version:'0.22.29',label:'v0.22.29（測試版）',path:'versions/v0.22.29/'}"), 'fallback lists snapshot');
// wiring: flag, threshold above graduation, dispatch, order after graduation
for (const t of ['NEW_YEAR','newYearVisit:false',
  "['newyear','newYearVisit',45000,1050]","case 'newyear':return [NEW_YEAR,'返去經營'];"])
  assert.ok(html.includes(t), 'story wiring: ' + t);
assert.ok(html.indexOf("'graduation','graduationVisit'") < html.indexOf("'newyear','newYearVisit'"),
  'new year after graduation');
// content: tangzisen + windson + zhou speak, choice, clean end, known lines
const block = html.slice(html.indexOf('var NEW_YEAR'), html.indexOf('];', html.indexOf('var NEW_YEAR')));
assert.ok(block.includes('choices:['), 'NEW_YEAR has a choice');
assert.ok(block.includes('end:true'), 'NEW_YEAR ends cleanly');
for (const who of ["who:'tangzisen'","who:'windson'","who:'zhou'"])
  assert.ok(block.includes(who), 'new year speaker ' + who);
for (const t of ['新學年開學','0 分新生','我都在乎我嘅聲譽','chill'])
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
    RESULTS_DAY: 'resultsday', GRADUATION: 'graduation', NEW_YEAR: 'newyear', FIRST_QUIZ: 'firstquiz', PARENTS_DAY: 'parentsday', SPORTS_DAY: 'sportsday', SCHOOL_TRIP: 'schooltrip', SINGING_CONTEST: 'singingcontest', SCIENCE_FAIR: 'sciencefair', SCHOOL_ANNIVERSARY: 'schoolanniversary', SUMMER_CAMP: 'summercamp', OPENING_CEREMONY: 'openingceremony', MOCK_EXAM_WEEK: 'mockexamweek', MOCK_EXAM_RESULTS: 'mockexamresults', FINAL_SPRINT: 'finalsprint', FORMAL_EXAM_WEEK: 'formalexamweek', FORMAL_RESULTS_DAY: 'formalresultsday',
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
const seenAllButNewYear = { goal:1, billy:1, mrs:1, windson:1, zhou:1, tangzisen:1,
  gather:1, exameve:1, examday:1, resultsday:1, graduation:1, firstquiz:1, parentsday:1, sportsday:1, schooltrip:1, singingcontest:1 };
// old save way past threshold, 畢業禮 seen: 新學年開學 backfills on entry
{
  const h = harness({ coins: 80532, earned: 80532, served: 6063,
    storySeenMigrated: 1, storySeen: { ...seenAllButNewYear } });
  h.migrate(); h.enterClassroom(); h.check();
  assert.deepEqual(h.fired.map(f => f.script), ['newyear'], '新學年開學 fires on entry backfill');
  assert.equal(h.fired[0].label, '返去經營', 'end button returns to classroom');
  assert.equal(h.sb.ty.storySeen.newyear, undefined, 'not seen until dialogue ends');
  h.fired[0].endFn();
  assert.equal(h.sb.ty.storySeen.newyear, 1, 'seen after end button');
  h.advance(600000); h.enterClassroom(); h.check();
  assert.equal(h.fired.length, 1, 'no replay once seen');
}
// 畢業禮 unseen queues before 新學年開學 (sequential, no skipping)
{
  const seen = { ...seenAllButNewYear }; delete seen.graduation;
  const h = harness({ coins: 80532, earned: 80532, served: 6063,
    storySeenMigrated: 1, storySeen: seen });
  h.migrate(); h.enterClassroom(); h.check();
  assert.deepEqual(h.fired.map(f => f.script), ['graduation'], 'graduation first');
  h.fired[0].endFn(); h.advance(91000); h.check();
  assert.deepEqual(h.fired.map(f => f.script), ['graduation', 'newyear'],
    'new year after graduation + cooldown');
}
// below threshold: quiet
{
  const h = harness({ coins: 40000, earned: 40000, served: 900,
    storySeenMigrated: 1, storySeen: { ...seenAllButNewYear } });
  h.migrate(); h.enterClassroom(); h.check();
  assert.deepEqual(h.fired, [], 'below $45,000/1,050: nothing');
}
console.log('v2229 story ok');
