// v0.22.65 staging: handteacher6 more 劇情 — 「社區學習中心」
// community learning centre after 「畢業生獎學金晚宴」, same checkStory
// system (seen stamped at dialogue end, old saves past the threshold
// backfill sequentially).
import fs from 'node:fs'; import assert from 'node:assert'; import vm from 'node:vm';
const root = new URL('../', import.meta.url);
const html = fs.readFileSync(new URL('index.html', root), 'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('version.json', root), 'utf8')).version, '0.22.113');
assert.ok(html.includes("window.ACME_VERSION='0.22.113'"));
assert.ok(html.includes('v0.22.113 切換'), 'settings version pill');
const versions = JSON.parse(fs.readFileSync(new URL('versions.json', root), 'utf8')).versions;
assert.equal(versions[0].version, '0.22.113'); assert.equal(versions[0].path, './');
assert.ok(versions.some(v => v.version === '0.22.60' && v.path === 'versions/v0.22.60/'), 'v0.22.60 snapshot listed');
assert.ok(html.includes("{version:'0.22.60',label:'v0.22.60（測試版）',path:'versions/v0.22.60/'}"), 'fallback lists snapshot');
// wiring: flag, threshold above global classroom, dispatch, order
for (const t of ['COMMUNITY_CENTER','communityCenterVisit:false',
  "['communitycenter','communityCenterVisit',7600000,123000]","case 'communitycenter':return [COMMUNITY_CENTER,'返去經營'];",
  "communitycenter:'社區學習中心'"])
  assert.ok(html.includes(t), 'story wiring: ' + t);
assert.ok(html.indexOf("'scholarshipdinner','scholarshipDinnerVisit'") < html.indexOf("'communitycenter','communityCenterVisit'"),
  'community centre after scholarship dinner');
// content: tangzisen + windson + zhou speak, choice, clean end, known lines
const block = html.slice(html.indexOf('var COMMUNITY_CENTER'), html.indexOf('];', html.indexOf('var COMMUNITY_CENTER')));
assert.ok(block.includes('choices:['), 'COMMUNITY_CENTER has a choice');
assert.ok(block.includes('end:true'), 'COMMUNITY_CENTER ends cleanly');
for (const who of ["who:'tangzisen'","who:'windson'","who:'zhou'"])
  assert.ok(block.includes(who), 'community centre speaker ' + who);
for (const t of ['社區學習中心','畢業生獎學金晚宴','社區','免費','街坊','0 分新生','如是者','掙扎','罰抄','先除後乘','三次','去馬鞍山轉爆旋陀螺','你唔在乎你嘅成績','我都在乎我嘅聲譽','由 0 分到 100 分','下一站','正式開幕'])
  assert.ok(block.includes(t), 'story content: ' + t);
const wn = html.slice(html.indexOf('window.ACME_WHATS_NEW='), html.indexOf('window.acmeWhatsNewKey'));
for (const needle of ['社區學習中心','$7,600,000','81 段','劇情進度','科學展覽','$160,000','畢業生獎學金晚宴','$6,300,000','累積收入'])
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
    FIRST_QUIZ: 'firstquiz', PARENTS_DAY: 'parentsday', SPORTS_DAY: 'sportsday', SCHOOL_TRIP: 'schooltrip', SINGING_CONTEST: 'singingcontest', SCIENCE_FAIR: 'sciencefair', SCHOOL_ANNIVERSARY: 'schoolanniversary', SUMMER_CAMP: 'summercamp', OPENING_CEREMONY: 'openingceremony', MOCK_EXAM_WEEK: 'mockexamweek', MOCK_EXAM_RESULTS: 'mockexamresults', FINAL_SPRINT: 'finalsprint', FORMAL_EXAM_WEEK: 'formalexamweek', FORMAL_RESULTS_DAY: 'formalresultsday', FURTHER_STUDIES: 'furtherstudies', NEW_BRANCH: 'newbranch', BRANCH_PRINCIPAL: 'branchprincipal', FIRST_GRADUATES: 'firstgraduates', ALUMNI_DAY: 'alumniday', ALUMNI_MENTOR: 'alumnimentor', OVERSEAS_TRIP: 'overseastrip', INTL_SCHOOL: 'intlschool', GLOBAL_CLASSROOM: 'globalclassroom', EDUTECH_SUMMIT: 'edutechsummit', SCHOLARSHIP_PLAN: 'scholarship', SCHOLARSHIP_DINNER: 'scholarshipdinner', COMMUNITY_CENTER: 'communitycenter',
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
const seenAllButCommunityCenter = { goal:1, billy:1, mrs:1, windson:1, zhou:1, tangzisen:1,
  gather:1, exameve:1, examday:1, resultsday:1, graduation:1, newyear:1, firstquiz:1, parentsday:1, sportsday:1, schooltrip:1, singingcontest:1, sciencefair:1, schoolanniversary:1, summercamp:1, openingceremony:1, mockexamweek:1, mockexamresults:1, finalsprint:1, formalexamweek:1, formalresultsday:1, furtherstudies:1, newbranch:1, branchprincipal:1, firstgraduates:1, alumniday:1, alumnimentor:1, overseastrip:1, intlschool:1, globalclassroom:1, edutechsummit:1, scholarship:1, scholarshipdinner:1 };
// old save way past threshold, 畢業生獎學金晚宴 seen: 社區學習中心 backfills
{
  const h = harness({ coins: 7700000, earned: 7700000, served: 125000,
    storySeenMigrated: 1, storySeen: { ...seenAllButCommunityCenter } });
  h.migrate(); h.enterClassroom(); h.check();
  assert.deepEqual(h.fired.map(f => f.script), ['communitycenter'], '社區學習中心 fires on entry backfill');
  assert.equal(h.fired[0].label, '返去經營', 'end button returns to classroom');
  assert.equal(h.sb.ty.storySeen.communitycenter, undefined, 'not seen until dialogue ends');
  h.fired[0].endFn();
  assert.equal(h.sb.ty.storySeen.communitycenter, 1, 'seen after end button');
  h.advance(600000); h.enterClassroom(); h.check();
  assert.equal(h.fired.length, 1, 'no replay once seen');
}
// 畢業生獎學金晚宴 unseen queues before 社區學習中心 (sequential, no skipping)
{
  const seen = { ...seenAllButCommunityCenter }; delete seen.scholarshipdinner;
  const h = harness({ coins: 7700000, earned: 7700000, served: 125000,
    storySeenMigrated: 1, storySeen: seen });
  h.migrate(); h.enterClassroom(); h.check();
  assert.deepEqual(h.fired.map(f => f.script), ['scholarshipdinner'], 'scholarship dinner first');
  h.fired[0].endFn(); h.advance(91000); h.check();
  assert.deepEqual(h.fired.map(f => f.script), ['scholarshipdinner', 'communitycenter'],
    'community centre after scholarship dinner + cooldown');
}
// below threshold: quiet
{
  const h = harness({ coins: 7500000, earned: 7500000, served: 121000,
    storySeenMigrated: 1, storySeen: { ...seenAllButCommunityCenter } });
  h.migrate(); h.enterClassroom(); h.check();
  assert.deepEqual(h.fired, [], 'below $7,600,000/123,000: nothing');
}
console.log('v2261 story ok');
