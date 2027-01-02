// v0.22.52 staging: handteacher6 more 劇情 — 「升學抉擇」 further-studies
// choice after 「正式放榜日」, same checkStory system (seen stamped at
// dialogue end, old saves past the threshold backfill sequentially).
import fs from 'node:fs'; import assert from 'node:assert'; import vm from 'node:vm';
const root = new URL('../', import.meta.url);
const html = fs.readFileSync(new URL('index.html', root), 'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('version.json', root), 'utf8')).version, '0.22.120');
assert.ok(html.includes("window.ACME_VERSION='0.22.120'"));
assert.ok(html.includes('v0.22.120 切換'), 'settings version pill');
const versions = JSON.parse(fs.readFileSync(new URL('versions.json', root), 'utf8')).versions;
assert.equal(versions[0].version, '0.22.120'); assert.equal(versions[0].path, './');
assert.ok(versions.some(v => v.version === '0.22.46' && v.path === 'versions/v0.22.46/'), 'v0.22.46 snapshot listed');
assert.ok(html.includes("{version:'0.22.46',label:'v0.22.46（測試版）',path:'versions/v0.22.46/'}"), 'fallback lists snapshot');
// wiring: flag, threshold above formal results day, dispatch, order
for (const t of ['FURTHER_STUDIES','furtherStudiesVisit:false',
  "['furtherstudies','furtherStudiesVisit',850000,14500]","case 'furtherstudies':return [FURTHER_STUDIES,'返去經營'];",
  "furtherstudies:'升學抉擇'"])
  assert.ok(html.includes(t), 'story wiring: ' + t);
assert.ok(html.indexOf("'formalresultsday','formalResultsDayVisit'") < html.indexOf("'furtherstudies','furtherStudiesVisit'"),
  'further studies after formal results day');
// content: tangzisen + windson + zhou speak, choice, clean end, known lines
const block = html.slice(html.indexOf('var FURTHER_STUDIES'), html.indexOf('];', html.indexOf('var FURTHER_STUDIES')));
assert.ok(block.includes('choices:['), 'FURTHER_STUDIES has a choice');
assert.ok(block.includes('end:true'), 'FURTHER_STUDIES ends cleanly');
for (const who of ["who:'tangzisen'","who:'windson'","who:'zhou'"])
  assert.ok(block.includes(who), 'further studies speaker ' + who);
for (const t of ['升學抉擇','0 分新生','正式放榜日','升學','經營 Acme','由 0 分到 100 分'])
  assert.ok(block.includes(t), 'story content: ' + t);
const wn = html.slice(html.indexOf('window.ACME_WHATS_NEW='), html.indexOf('window.acmeWhatsNewKey'));
for (const needle of ['升學抉擇','$850,000','87 段','劇情進度','科學展覽','$160,000','正式放榜日','$720,000','累積收入'])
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
    FIRST_QUIZ: 'firstquiz', PARENTS_DAY: 'parentsday', SPORTS_DAY: 'sportsday', SCHOOL_TRIP: 'schooltrip', SINGING_CONTEST: 'singingcontest', SCIENCE_FAIR: 'sciencefair', SCHOOL_ANNIVERSARY: 'schoolanniversary', SUMMER_CAMP: 'summercamp', OPENING_CEREMONY: 'openingceremony', MOCK_EXAM_WEEK: 'mockexamweek', MOCK_EXAM_RESULTS: 'mockexamresults', FINAL_SPRINT: 'finalsprint', FORMAL_EXAM_WEEK: 'formalexamweek', FORMAL_RESULTS_DAY: 'formalresultsday', FURTHER_STUDIES: 'furtherstudies',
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
const seenAllButFurtherStudies = { goal:1, billy:1, mrs:1, windson:1, zhou:1, tangzisen:1,
  gather:1, exameve:1, examday:1, resultsday:1, graduation:1, newyear:1, firstquiz:1, parentsday:1, sportsday:1, schooltrip:1, singingcontest:1, sciencefair:1, schoolanniversary:1, summercamp:1, openingceremony:1, mockexamweek:1, mockexamresults:1, finalsprint:1, formalexamweek:1, formalresultsday:1 };
// old save way past threshold, 正式放榜日 seen: 升學抉擇 backfills on entry
{
  const h = harness({ coins: 900000, earned: 900000, served: 15200,
    storySeenMigrated: 1, storySeen: { ...seenAllButFurtherStudies } });
  h.migrate(); h.enterClassroom(); h.check();
  assert.deepEqual(h.fired.map(f => f.script), ['furtherstudies'], '升學抉擇 fires on entry backfill');
  assert.equal(h.fired[0].label, '返去經營', 'end button returns to classroom');
  assert.equal(h.sb.ty.storySeen.furtherstudies, undefined, 'not seen until dialogue ends');
  h.fired[0].endFn();
  assert.equal(h.sb.ty.storySeen.furtherstudies, 1, 'seen after end button');
  h.advance(600000); h.enterClassroom(); h.check();
  assert.equal(h.fired.length, 1, 'no replay once seen');
}
// 正式放榜日 unseen queues before 升學抉擇 (sequential, no skipping)
{
  const seen = { ...seenAllButFurtherStudies }; delete seen.formalresultsday;
  const h = harness({ coins: 900000, earned: 900000, served: 15200,
    storySeenMigrated: 1, storySeen: seen });
  h.migrate(); h.enterClassroom(); h.check();
  assert.deepEqual(h.fired.map(f => f.script), ['formalresultsday'], 'formal results day first');
  h.fired[0].endFn(); h.advance(91000); h.check();
  assert.deepEqual(h.fired.map(f => f.script), ['formalresultsday', 'furtherstudies'],
    'further studies after formal results day + cooldown');
}
// below threshold: quiet
{
  const h = harness({ coins: 820000, earned: 820000, served: 14000,
    storySeenMigrated: 1, storySeen: { ...seenAllButFurtherStudies } });
  h.migrate(); h.enterClassroom(); h.check();
  assert.deepEqual(h.fired, [], 'below $850,000/14,500: nothing');
}
console.log('v2247 story ok');
