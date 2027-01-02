// v0.22.65 staging: handteacher6 more 劇情 — 「教育基金成立」
// Education fund founded after 「全港補習社大會」, same checkStory
// system (seen stamped at dialogue end, old saves past the threshold
// backfill sequentially).
import fs from 'node:fs'; import assert from 'node:assert'; import vm from 'node:vm';
const root = new URL('../', import.meta.url);
const html = fs.readFileSync(new URL('index.html', root), 'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('version.json', root), 'utf8')).version, '0.22.110');
assert.ok(html.includes("window.ACME_VERSION='0.22.110'"));
assert.ok(html.includes('v0.22.110 切換'), 'settings version pill');
const versions = JSON.parse(fs.readFileSync(new URL('versions.json', root), 'utf8')).versions;
assert.equal(versions[0].version, '0.22.110'); assert.equal(versions[0].path, './');
assert.ok(versions.some(v => v.version === '0.22.62' && v.path === 'versions/v0.22.62/'), 'v0.22.62 snapshot listed');
assert.ok(html.includes("{version:'0.22.62',label:'v0.22.62（測試版）',path:'versions/v0.22.62/'}"), 'fallback lists snapshot');
// wiring: flag, threshold, dispatch, order
for (const t of ['EDUCATION_FUND','eduFundVisit:false',
  "['edufund','eduFundVisit',11000000,178000]","case 'edufund':return [EDUCATION_FUND,'返去經營'];",
  "edufund:'教育基金成立'"])
  assert.ok(html.includes(t), 'story wiring: ' + t);
assert.ok(html.indexOf("'tutorcongress','tutorCongressVisit'") < html.indexOf("'edufund','eduFundVisit'"),
  'education fund after tutor congress');
// content: tangzisen + windson + zhou speak, choice, clean end, known lines
const block = html.slice(html.indexOf('var EDUCATION_FUND'), html.indexOf('];', html.indexOf('var EDUCATION_FUND')));
assert.ok(block.includes('choices:['), 'EDUCATION_FUND has a choice');
assert.ok(block.includes('end:true'), 'EDUCATION_FUND ends cleanly');
for (const who of ["who:'tangzisen'","who:'windson'","who:'zhou'"])
  assert.ok(block.includes(who), 'education fund speaker ' + who);
for (const t of ['教育基金成立','全港補習社大會','全港同行','基層學生','0 分新生','如是者','掙扎','罰抄','先除後乘','三次','聲譽','生態','由 0 分到 100 分','下一站','正式成立','細路，教育基金正式成立啦——由 0 分到 100 分'])
  assert.ok(block.includes(t), 'story content: ' + t);
const wn = html.slice(html.indexOf('window.ACME_WHATS_NEW='), html.indexOf('window.acmeWhatsNewKey'));
for (const needle of ['教育基金成立','$11,000,000','79 段','劇情進度','科學展覽','$160,000','全港補習社大會','$9,200,000','累積收入','結尾留鈎：下一站又會係邊度？呢一步，又邊個估到？'])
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
    FIRST_QUIZ: 'firstquiz', PARENTS_DAY: 'parentsday', SPORTS_DAY: 'sportsday', SCHOOL_TRIP: 'schooltrip', SINGING_CONTEST: 'singingcontest', SCIENCE_FAIR: 'sciencefair', SCHOOL_ANNIVERSARY: 'schoolanniversary', SUMMER_CAMP: 'summercamp', OPENING_CEREMONY: 'openingceremony', MOCK_EXAM_WEEK: 'mockexamweek', MOCK_EXAM_RESULTS: 'mockexamresults', FINAL_SPRINT: 'finalsprint', FORMAL_EXAM_WEEK: 'formalexamweek', FORMAL_RESULTS_DAY: 'formalresultsday', FURTHER_STUDIES: 'furtherstudies', NEW_BRANCH: 'newbranch', BRANCH_PRINCIPAL: 'branchprincipal', FIRST_GRADUATES: 'firstgraduates', ALUMNI_DAY: 'alumniday', ALUMNI_MENTOR: 'alumnimentor', OVERSEAS_TRIP: 'overseastrip', INTL_SCHOOL: 'intlschool', GLOBAL_CLASSROOM: 'globalclassroom', EDUTECH_SUMMIT: 'edutechsummit', SCHOLARSHIP_PLAN: 'scholarship', SCHOLARSHIP_DINNER: 'scholarshipdinner', COMMUNITY_CENTER: 'communitycenter', TUTOR_CONGRESS: 'tutorcongress', EDUCATION_FUND: 'edufund',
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
const seenAllButEduFund = { goal:1, billy:1, mrs:1, windson:1, zhou:1, tangzisen:1,
  gather:1, exameve:1, examday:1, resultsday:1, graduation:1, newyear:1, firstquiz:1, parentsday:1, sportsday:1, schooltrip:1, singingcontest:1, sciencefair:1, schoolanniversary:1, summercamp:1, openingceremony:1, mockexamweek:1, mockexamresults:1, finalsprint:1, formalexamweek:1, formalresultsday:1, furtherstudies:1, newbranch:1, branchprincipal:1, firstgraduates:1, alumniday:1, alumnimentor:1, overseastrip:1, intlschool:1, globalclassroom:1, edutechsummit:1, scholarship:1, scholarshipdinner:1, communitycenter:1, tutorcongress:1 };
// old save way past threshold, 全港補習社大會 seen: 教育基金成立 backfills
{
  const h = harness({ coins: 11200000, earned: 11200000, served: 180000,
    storySeenMigrated: 1, storySeen: { ...seenAllButEduFund } });
  h.migrate(); h.enterClassroom(); h.check();
  assert.deepEqual(h.fired.map(f => f.script), ['edufund'], '教育基金成立 fires on entry backfill');
  assert.equal(h.fired[0].label, '返去經營', 'end button returns to classroom');
  assert.equal(h.sb.ty.storySeen.edufund, undefined, 'not seen until dialogue ends');
  h.fired[0].endFn();
  assert.equal(h.sb.ty.storySeen.edufund, 1, 'seen after end button');
  h.advance(600000); h.enterClassroom(); h.check();
  assert.equal(h.fired.length, 1, 'no replay once seen');
}
// 全港補習社大會 unseen queues before 教育基金成立 (sequential, no skipping)
{
  const seen = { ...seenAllButEduFund }; delete seen.tutorcongress;
  const h = harness({ coins: 11200000, earned: 11200000, served: 180000,
    storySeenMigrated: 1, storySeen: seen });
  h.migrate(); h.enterClassroom(); h.check();
  assert.deepEqual(h.fired.map(f => f.script), ['tutorcongress'], 'tutor congress first');
  h.fired[0].endFn(); h.advance(91000); h.check();
  assert.deepEqual(h.fired.map(f => f.script), ['tutorcongress', 'edufund'],
    'education fund after tutor congress + cooldown');
}
// below threshold: quiet
{
  const h = harness({ coins: 10900000, earned: 10900000, served: 176000,
    storySeenMigrated: 1, storySeen: { ...seenAllButEduFund } });
  h.migrate(); h.enterClassroom(); h.check();
  assert.deepEqual(h.fired, [], 'below $11,000,000/178,000: nothing');
}
console.log('v2263 story ok');
