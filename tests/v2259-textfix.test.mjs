// v0.22.65 staging: dih v0.22.58 retest text fixes — whats-new first
// change truncated at 「結尾留鈎：下一站」 and scholarship final line
// 「細路，獎學金計劃啦——」 missing a verb. Both completed; story
// wiring/threshold/order unchanged (37 segments).
import fs from 'node:fs'; import assert from 'node:assert'; import vm from 'node:vm';
const root = new URL('../', import.meta.url);
const html = fs.readFileSync(new URL('index.html', root), 'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('version.json', root), 'utf8')).version, '0.22.105');
assert.ok(html.includes("window.ACME_VERSION='0.22.105'"));
assert.ok(html.includes('v0.22.105 切換'), 'settings version pill');
const versions = JSON.parse(fs.readFileSync(new URL('versions.json', root), 'utf8')).versions;
assert.equal(versions[0].version, '0.22.105'); assert.equal(versions[0].path, './');
assert.ok(versions.some(v => v.version === '0.22.58' && v.path === 'versions/v0.22.58/'), 'v0.22.58 snapshot listed');
assert.ok(html.includes("{version:'0.22.58',label:'v0.22.58（測試版）',path:'versions/v0.22.58/'}"), 'fallback lists snapshot');
// wiring: flag, threshold above global classroom, dispatch, order
for (const t of ['SCHOLARSHIP_PLAN','scholarshipVisit:false',
  "['scholarship','scholarshipVisit',5200000,85000]","case 'scholarship':return [SCHOLARSHIP_PLAN,'返去經營'];",
  "scholarship:'獎學金計劃'"])
  assert.ok(html.includes(t), 'story wiring: ' + t);
assert.ok(html.indexOf("'edutechsummit','edutechSummitVisit'") < html.indexOf("'scholarship','scholarshipVisit'"),
  'scholarship after edutech summit');
// content: tangzisen + windson + zhou speak, choice, clean end, known lines
const block = html.slice(html.indexOf('var SCHOLARSHIP_PLAN'), html.indexOf('];', html.indexOf('var SCHOLARSHIP_PLAN')));
assert.ok(block.includes('choices:['), 'SCHOLARSHIP_PLAN has a choice');
assert.ok(block.includes('end:true'), 'SCHOLARSHIP_PLAN ends cleanly');
for (const who of ["who:'tangzisen'","who:'windson'","who:'zhou'"])
  assert.ok(block.includes(who), 'scholarship speaker ' + who);
for (const t of ['獎學金計劃','教育科技峰會','獎學金','申請','0 分新生','如是者','掙扎','罰抄','先除後乘','三次','去馬鞍山轉爆旋陀螺','你唔在乎你嘅成績','我都在乎我嘅聲譽','由 0 分到 100 分','下一站'])
  assert.ok(block.includes(t), 'story content: ' + t);
const wn = html.slice(html.indexOf('window.ACME_WHATS_NEW='), html.indexOf('window.acmeWhatsNewKey'));
for (const needle of ['獎學金計劃','$5,200,000','75 段','劇情進度','科學展覽','$160,000','教育科技峰會','$4,300,000','累積收入'])
  assert.ok(wn.includes(needle), 'whats-new: ' + needle);

// --- v0.22.65 text fixes: complete sentences, truncated forms gone ---
assert.ok(html.includes('結尾留鈎：下一站又會係邊度？呢一步，又邊個估到？'), 'whats-new ending completed');
assert.ok(!html.includes("結尾留鈎：下一站',"), 'truncated whats-new ending gone');
assert.ok(block.includes('細路，獎學金計劃正式啟動啦——由 0 分到 100 分'), 'final line has verb 正式啟動');
assert.ok(!block.includes('細路，獎學金計劃啦'), 'verb-less final line gone');
assert.ok(wn.includes('新劇情「基金導師校友社區開學典禮」'), 'whats-new notes new story');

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
    FIRST_QUIZ: 'firstquiz', PARENTS_DAY: 'parentsday', SPORTS_DAY: 'sportsday', SCHOOL_TRIP: 'schooltrip', SINGING_CONTEST: 'singingcontest', SCIENCE_FAIR: 'sciencefair', SCHOOL_ANNIVERSARY: 'schoolanniversary', SUMMER_CAMP: 'summercamp', OPENING_CEREMONY: 'openingceremony', MOCK_EXAM_WEEK: 'mockexamweek', MOCK_EXAM_RESULTS: 'mockexamresults', FINAL_SPRINT: 'finalsprint', FORMAL_EXAM_WEEK: 'formalexamweek', FORMAL_RESULTS_DAY: 'formalresultsday', FURTHER_STUDIES: 'furtherstudies', NEW_BRANCH: 'newbranch', BRANCH_PRINCIPAL: 'branchprincipal', FIRST_GRADUATES: 'firstgraduates', ALUMNI_DAY: 'alumniday', ALUMNI_MENTOR: 'alumnimentor', OVERSEAS_TRIP: 'overseastrip', INTL_SCHOOL: 'intlschool', GLOBAL_CLASSROOM: 'globalclassroom', EDUTECH_SUMMIT: 'edutechsummit', SCHOLARSHIP_PLAN: 'scholarship',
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
const seenAllButScholarship = { goal:1, billy:1, mrs:1, windson:1, zhou:1, tangzisen:1,
  gather:1, exameve:1, examday:1, resultsday:1, graduation:1, newyear:1, firstquiz:1, parentsday:1, sportsday:1, schooltrip:1, singingcontest:1, sciencefair:1, schoolanniversary:1, summercamp:1, openingceremony:1, mockexamweek:1, mockexamresults:1, finalsprint:1, formalexamweek:1, formalresultsday:1, furtherstudies:1, newbranch:1, branchprincipal:1, firstgraduates:1, alumniday:1, alumnimentor:1, overseastrip:1, intlschool:1, globalclassroom:1, edutechsummit:1 };
// old save way past threshold, 教育科技峰會 seen: 獎學金計劃 backfills on entry
{
  const h = harness({ coins: 5300000, earned: 5300000, served: 87000,
    storySeenMigrated: 1, storySeen: { ...seenAllButScholarship } });
  h.migrate(); h.enterClassroom(); h.check();
  assert.deepEqual(h.fired.map(f => f.script), ['scholarship'], '獎學金計劃 fires on entry backfill');
  assert.equal(h.fired[0].label, '返去經營', 'end button returns to classroom');
  assert.equal(h.sb.ty.storySeen.scholarship, undefined, 'not seen until dialogue ends');
  h.fired[0].endFn();
  assert.equal(h.sb.ty.storySeen.scholarship, 1, 'seen after end button');
  h.advance(600000); h.enterClassroom(); h.check();
  assert.equal(h.fired.length, 1, 'no replay once seen');
}
// 教育科技峰會 unseen queues before 獎學金計劃 (sequential, no skipping)
{
  const seen = { ...seenAllButScholarship }; delete seen.edutechsummit;
  const h = harness({ coins: 5300000, earned: 5300000, served: 87000,
    storySeenMigrated: 1, storySeen: seen });
  h.migrate(); h.enterClassroom(); h.check();
  assert.deepEqual(h.fired.map(f => f.script), ['edutechsummit'], 'edutech summit first');
  h.fired[0].endFn(); h.advance(91000); h.check();
  assert.deepEqual(h.fired.map(f => f.script), ['edutechsummit', 'scholarship'],
    'scholarship after edutech summit + cooldown');
}
// below threshold: quiet
{
  const h = harness({ coins: 5100000, earned: 5100000, served: 83000,
    storySeenMigrated: 1, storySeen: { ...seenAllButScholarship } });
  h.migrate(); h.enterClassroom(); h.check();
  assert.deepEqual(h.fired, [], 'below $5,200,000/85,000: nothing');
}
console.log('v2259 textfix ok');
