// v0.22.52 staging: handteacher6 more 劇情 — 「正式放榜日」 formal
// results day after 「正式考試週」, same checkStory system (seen stamped at
// dialogue end, old saves past the threshold backfill sequentially).
import fs from 'node:fs'; import assert from 'node:assert'; import vm from 'node:vm';
const root = new URL('../', import.meta.url);
const html = fs.readFileSync(new URL('index.html', root), 'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('version.json', root), 'utf8')).version, '0.22.121');
assert.ok(html.includes("window.ACME_VERSION='0.22.121'"));
assert.ok(html.includes('v0.22.121 切換'), 'settings version pill');
const versions = JSON.parse(fs.readFileSync(new URL('versions.json', root), 'utf8')).versions;
assert.equal(versions[0].version, '0.22.121'); assert.equal(versions[0].path, './');
assert.ok(versions.some(v => v.version === '0.22.45' && v.path === 'versions/v0.22.45/'), 'v0.22.45 snapshot listed');
assert.ok(html.includes("{version:'0.22.45',label:'v0.22.45（測試版）',path:'versions/v0.22.45/'}"), 'fallback lists snapshot');
// wiring: flag, threshold above formal exam week, dispatch, order
for (const t of ['FORMAL_RESULTS_DAY','formalResultsDayVisit:false',
  "['formalresultsday','formalResultsDayVisit',720000,12000]","case 'formalresultsday':return [FORMAL_RESULTS_DAY,'返去經營'];",
  "formalresultsday:'正式放榜日'"])
  assert.ok(html.includes(t), 'story wiring: ' + t);
assert.ok(html.indexOf("'formalexamweek','formalExamWeekVisit'") < html.indexOf("'formalresultsday','formalResultsDayVisit'"),
  'formal results day after formal exam week');
// content: tangzisen + mrslee + billy speak, choice, clean end, known lines
const block = html.slice(html.indexOf('var FORMAL_RESULTS_DAY'), html.indexOf('];', html.indexOf('var FORMAL_RESULTS_DAY')));
assert.ok(block.includes('choices:['), 'FORMAL_RESULTS_DAY has a choice');
assert.ok(block.includes('end:true'), 'FORMAL_RESULTS_DAY ends cleanly');
for (const who of ["who:'tangzisen'","who:'mrslee'","who:'billy'"])
  assert.ok(block.includes(who), 'formal results speaker ' + who);
for (const t of ['正式放榜日','0 分新生','正式考試週','如是者','掙扎','罰抄三次','由 0 分到 100 分'])
  assert.ok(block.includes(t), 'story content: ' + t);
const wn = html.slice(html.indexOf('window.ACME_WHATS_NEW='), html.indexOf('window.acmeWhatsNewKey'));
for (const needle of ['正式放榜日','$720,000','劇情進度','科學展覽','$160,000','累積收入'])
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
const seenAllButFormalResults = { goal:1, billy:1, mrs:1, windson:1, zhou:1, tangzisen:1,
  gather:1, exameve:1, examday:1, resultsday:1, graduation:1, newyear:1, firstquiz:1, parentsday:1, sportsday:1, schooltrip:1, singingcontest:1, sciencefair:1, schoolanniversary:1, summercamp:1, openingceremony:1, mockexamweek:1, mockexamresults:1, finalsprint:1, formalexamweek:1 };
// old save way past threshold, 正式考試週 seen: 正式放榜日 backfills on entry
{
  const h = harness({ coins: 760000, earned: 760000, served: 12800,
    storySeenMigrated: 1, storySeen: { ...seenAllButFormalResults } });
  h.migrate(); h.enterClassroom(); h.check();
  assert.deepEqual(h.fired.map(f => f.script), ['formalresultsday'], '正式放榜日 fires on entry backfill');
  assert.equal(h.fired[0].label, '返去經營', 'end button returns to classroom');
  assert.equal(h.sb.ty.storySeen.formalresultsday, undefined, 'not seen until dialogue ends');
  h.fired[0].endFn();
  assert.equal(h.sb.ty.storySeen.formalresultsday, 1, 'seen after end button');
  h.advance(600000); h.enterClassroom(); h.check();
  assert.equal(h.fired.length, 1, 'no replay once seen');
}
// 正式考試週 unseen queues before 正式放榜日 (sequential, no skipping)
{
  const seen = { ...seenAllButFormalResults }; delete seen.formalexamweek;
  const h = harness({ coins: 760000, earned: 760000, served: 12800,
    storySeenMigrated: 1, storySeen: seen });
  h.migrate(); h.enterClassroom(); h.check();
  assert.deepEqual(h.fired.map(f => f.script), ['formalexamweek'], 'formal exam week first');
  h.fired[0].endFn(); h.advance(91000); h.check();
  assert.deepEqual(h.fired.map(f => f.script), ['formalexamweek', 'formalresultsday'],
    'formal results day after formal exam week + cooldown');
}
// below threshold: quiet
{
  const h = harness({ coins: 700000, earned: 700000, served: 11800,
    storySeenMigrated: 1, storySeen: { ...seenAllButFormalResults } });
  h.migrate(); h.enterClassroom(); h.check();
  assert.deepEqual(h.fired, [], 'below $720,000/12,000: nothing');
}
console.log('v2246 story ok');
