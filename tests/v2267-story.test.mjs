// v0.22.67 staging: handteacher6 more 劇情 — 「基金學校巡迴講座」
// Fund takes its story into schools after 「教育基金擴展計劃」, same checkStory
// system (seen stamped at dialogue end, old saves past the threshold
// backfill sequentially).
import fs from 'node:fs'; import assert from 'node:assert'; import vm from 'node:vm';
const root = new URL('../', import.meta.url);
const html = fs.readFileSync(new URL('index.html', root), 'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('version.json', root), 'utf8')).version, '0.22.120');
assert.ok(html.includes("window.ACME_VERSION='0.22.120'"));
assert.ok(html.includes('v0.22.120 切換'), 'settings version pill');
const versions = JSON.parse(fs.readFileSync(new URL('versions.json', root), 'utf8')).versions;
assert.equal(versions[0].version, '0.22.120'); assert.equal(versions[0].path, './');
assert.ok(versions.some(v => v.version === '0.22.66' && v.path === 'versions/v0.22.66/'), 'v0.22.66 snapshot listed');
assert.ok(html.includes("{version:'0.22.66',label:'v0.22.66（測試版）',path:'versions/v0.22.66/'}"), 'fallback lists snapshot');
// wiring: flag, threshold, dispatch, order
for (const t of ['FUND_TOUR','fundTourVisit:false',
  "['fundtour','fundTourVisit',23000000,375000]","case 'fundtour':return [FUND_TOUR,'返去經營'];",
  "fundtour:'基金學校巡迴講座'"])
  assert.ok(html.includes(t), 'story wiring: ' + t);
assert.ok(html.indexOf("'fundexpansion','fundExpansionVisit'") < html.indexOf("'fundtour','fundTourVisit'"),
  'fund tour after fund expansion');
// content: tangzisen + windson + zhou speak, choice, clean end, known lines
const block = html.slice(html.indexOf('var FUND_TOUR'), html.indexOf('];', html.indexOf('var FUND_TOUR')));
assert.ok(block.includes('choices:['), 'FUND_TOUR has a choice');
assert.ok(block.includes('end:true'), 'FUND_TOUR ends cleanly');
for (const who of ["who:'tangzisen'","who:'windson'","who:'zhou'"])
  assert.ok(block.includes(who), 'fund tour speaker ' + who);
for (const t of ['基金學校巡迴講座','教育基金擴展計劃','巡迴講座','基層學生','0 分新生','分享嘉賓','Bio','Phy','Chem','自大','去馬鞍山轉爆旋陀螺','由 0 分到 100 分','下一站','正式開始','細路，基金學校巡迴講座正式開始啦——由 0 分到 100 分'])
  assert.ok(block.includes(t), 'story content: ' + t);
const wn = html.slice(html.indexOf('window.ACME_WHATS_NEW='), html.indexOf('window.acmeWhatsNewKey'));
for (const needle of ['基金學校巡迴講座','$23,000,000','87 段','劇情進度','科學展覽','$160,000','教育基金擴展計劃','$19,000,000','累積收入','結尾留鈎：下一站又會係邊度？呢一步，又邊個估到？'])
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
    FIRST_QUIZ: 'firstquiz', PARENTS_DAY: 'parentsday', SPORTS_DAY: 'sportsday', SCHOOL_TRIP: 'schooltrip', SINGING_CONTEST: 'singingcontest', SCIENCE_FAIR: 'sciencefair', SCHOOL_ANNIVERSARY: 'schoolanniversary', SUMMER_CAMP: 'summercamp', OPENING_CEREMONY: 'openingceremony', MOCK_EXAM_WEEK: 'mockexamweek', MOCK_EXAM_RESULTS: 'mockexamresults', FINAL_SPRINT: 'finalsprint', FORMAL_EXAM_WEEK: 'formalexamweek', FORMAL_RESULTS_DAY: 'formalresultsday', FURTHER_STUDIES: 'furtherstudies', NEW_BRANCH: 'newbranch', BRANCH_PRINCIPAL: 'branchprincipal', FIRST_GRADUATES: 'firstgraduates', ALUMNI_DAY: 'alumniday', ALUMNI_MENTOR: 'alumnimentor', OVERSEAS_TRIP: 'overseastrip', INTL_SCHOOL: 'intlschool', GLOBAL_CLASSROOM: 'globalclassroom', EDUTECH_SUMMIT: 'edutechsummit', SCHOLARSHIP_PLAN: 'scholarship', SCHOLARSHIP_DINNER: 'scholarshipdinner', COMMUNITY_CENTER: 'communitycenter', TUTOR_CONGRESS: 'tutorcongress', EDUCATION_FUND: 'edufund', EDUCATION_FUND_AWARDS: 'edufundaward', FUND_SHARING: 'fundsharing', FUND_EXPANSION: 'fundexpansion', FUND_TOUR: 'fundtour',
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
const seenAllButTour = { goal:1, billy:1, mrs:1, windson:1, zhou:1, tangzisen:1,
  gather:1, exameve:1, examday:1, resultsday:1, graduation:1, newyear:1, firstquiz:1, parentsday:1, sportsday:1, schooltrip:1, singingcontest:1, sciencefair:1, schoolanniversary:1, summercamp:1, openingceremony:1, mockexamweek:1, mockexamresults:1, finalsprint:1, formalexamweek:1, formalresultsday:1, furtherstudies:1, newbranch:1, branchprincipal:1, firstgraduates:1, alumniday:1, alumnimentor:1, overseastrip:1, intlschool:1, globalclassroom:1, edutechsummit:1, scholarship:1, scholarshipdinner:1, communitycenter:1, tutorcongress:1, edufund:1, edufundaward:1, fundsharing:1, fundexpansion:1 };
// old save way past threshold, 教育基金擴展計劃 seen: 基金學校巡迴講座 backfills
{
  const h = harness({ coins: 23200000, earned: 23200000, served: 378000,
    storySeenMigrated: 1, storySeen: { ...seenAllButTour } });
  h.migrate(); h.enterClassroom(); h.check();
  assert.deepEqual(h.fired.map(f => f.script), ['fundtour'], '基金學校巡迴講座 fires on entry backfill');
  assert.equal(h.fired[0].label, '返去經營', 'end button returns to classroom');
  assert.equal(h.sb.ty.storySeen.fundtour, undefined, 'not seen until dialogue ends');
  h.fired[0].endFn();
  assert.equal(h.sb.ty.storySeen.fundtour, 1, 'seen after end button');
  h.advance(600000); h.enterClassroom(); h.check();
  assert.equal(h.fired.length, 1, 'no replay once seen');
}
// 教育基金擴展計劃 unseen queues before 基金學校巡迴講座 (sequential, no skipping)
{
  const seen = { ...seenAllButTour }; delete seen.fundexpansion;
  const h = harness({ coins: 23200000, earned: 23200000, served: 378000,
    storySeenMigrated: 1, storySeen: seen });
  h.migrate(); h.enterClassroom(); h.check();
  assert.deepEqual(h.fired.map(f => f.script), ['fundexpansion'], 'fund expansion first');
  h.fired[0].endFn(); h.advance(91000); h.check();
  assert.deepEqual(h.fired.map(f => f.script), ['fundexpansion', 'fundtour'],
    'fund tour after fund expansion + cooldown');
}
// below threshold: quiet
{
  const h = harness({ coins: 22600000, earned: 22600000, served: 365000,
    storySeenMigrated: 1, storySeen: { ...seenAllButTour } });
  h.migrate(); h.enterClassroom(); h.check();
  assert.deepEqual(h.fired, [], 'below $23,000,000/375,000: nothing');
}
console.log('v2267 story ok');
