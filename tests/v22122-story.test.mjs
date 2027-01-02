// v0.22.123 staging: handteacher6 more 劇情 — 「基金導師校友社區校友導師第一次模擬試週」
// Alumni mentors host their first mock exam week after 「基金導師校友社區校友導師第一次開學典禮」, same checkStory system (seen stamped at dialogue
// end, old saves past the threshold backfill sequentially).
import fs from 'node:fs'; import assert from 'node:assert'; import vm from 'node:vm';
const root = new URL('../', import.meta.url);
const html = fs.readFileSync(new URL('index.html', root), 'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('version.json', root), 'utf8')).version, '0.22.123');
assert.ok(html.includes("window.ACME_VERSION='0.22.123'"));
assert.ok(html.includes('v0.22.123 切換'), 'settings version pill');
const versions = JSON.parse(fs.readFileSync(new URL('versions.json', root), 'utf8')).versions;
assert.equal(versions[0].version, '0.22.123'); assert.equal(versions[0].path, './');
assert.ok(versions.some(v => v.version === '0.22.121' && v.path === 'versions/v0.22.121/'), 'v0.22.121 snapshot listed');
assert.ok(html.includes("{version:'0.22.121',label:'v0.22.121（測試版）',path:'versions/v0.22.121/'}"), 'fallback lists snapshot');
// wiring: flag, threshold, dispatch, order
for (const t of ['FUND_ALUMNI_COMMUNITY_MENTOR_FIRST_MOCK_EXAM_WEEK','fundAlumniCommunityMentorFirstMockExamWeekVisit:false',
  "['fundalumnicommunitymentorfirstmockexamweek','fundAlumniCommunityMentorFirstMockExamWeekVisit',65000000000,1080000000]","case 'fundalumnicommunitymentorfirstmockexamweek':return [FUND_ALUMNI_COMMUNITY_MENTOR_FIRST_MOCK_EXAM_WEEK,'返去經營'];",
  "fundalumnicommunitymentorfirstmockexamweek:'基金導師校友社區校友導師第一次模擬試週'"])
  assert.ok(html.includes(t), 'story wiring: ' + t);
assert.ok(html.indexOf("'fundalumnicommunitymentorfirstopeningceremony','fundAlumniCommunityMentorFirstOpeningCeremonyVisit'") < html.indexOf("'fundalumnicommunitymentorfirstmockexamweek','fundAlumniCommunityMentorFirstMockExamWeekVisit'"),
  'mentor first mock exam week after mentor first opening ceremony');
// content: tangzisen + billy + windson speak, choice, clean end, known lines
const block = html.slice(html.indexOf('var FUND_ALUMNI_COMMUNITY_MENTOR_FIRST_MOCK_EXAM_WEEK'), html.indexOf('];', html.indexOf('var FUND_ALUMNI_COMMUNITY_MENTOR_FIRST_MOCK_EXAM_WEEK')));
assert.ok(block.includes('choices:['), 'MENTOR_FIRST_MOCK_EXAM_WEEK has a choice');
assert.ok(block.includes('end:true'), 'MENTOR_FIRST_MOCK_EXAM_WEEK ends cleanly');
for (const who of ["who:'tangzisen'","who:'billy'","who:'windson'"])
  assert.ok(block.includes(who), 'mentor first mock exam week speaker ' + who);
for (const t of ['基金導師校友社區校友導師第一次模擬試週','基金導師校友社區校友導師第一次開學典禮','第一次模擬試週','考場邊','模擬試卷','模擬試時間表','社區','免費','校友','校友證','傳承簿','0 分新生','第一步','maths proof logic','掙扎','罰抄三次','Bio、Phy、Chem','chill','由 0 分到 100 分','下一站','正式開始','細路，基金導師校友社區校友導師第一次模擬試週完啦——由 0 分到 100 分，今日 Acme 嘅機會會由校友親手傳入社區，陪下一批 0 分新生行落去。下一站，又會係邊度？呢一步，又邊個估到？'])
  assert.ok(block.includes(t), 'story content: ' + t);
const wn = html.slice(html.indexOf('window.ACME_WHATS_NEW='), html.indexOf('window.acmeWhatsNewKey'));
for (const needle of ['基金導師校友社區校友導師第一次模擬試週','$65,000,000,000','88 段','劇情進度','模擬試週','$160,000','基金導師校友社區校友導師第一次開學典禮','$54,200,000,000','累積收入','結尾留鈎：下一站又會係邊度？呢一步，又邊個估到？'])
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
    FIRST_QUIZ: 'firstquiz', PARENTS_DAY: 'parentsday', SPORTS_DAY: 'sportsday', SCHOOL_TRIP: 'schooltrip', SINGING_CONTEST: 'singingcontest', SCIENCE_FAIR: 'sciencefair', SCHOOL_ANNIVERSARY: 'schoolanniversary', SUMMER_CAMP: 'summercamp', OPENING_CEREMONY: 'openingceremony', MOCK_EXAM_WEEK: 'mockexamweek', MOCK_EXAM_RESULTS: 'mockexamresults', FINAL_SPRINT: 'finalsprint', FORMAL_EXAM_WEEK: 'formalexamweek', FORMAL_RESULTS_DAY: 'formalresultsday', FURTHER_STUDIES: 'furtherstudies', NEW_BRANCH: 'newbranch', BRANCH_PRINCIPAL: 'branchprincipal', FIRST_GRADUATES: 'firstgraduates', ALUMNI_DAY: 'alumniday', ALUMNI_MENTOR: 'alumnimentor', OVERSEAS_TRIP: 'overseastrip', INTL_SCHOOL: 'intlschool', GLOBAL_CLASSROOM: 'globalclassroom', EDUTECH_SUMMIT: 'edutechsummit', SCHOLARSHIP_PLAN: 'scholarship', SCHOLARSHIP_DINNER: 'scholarshipdinner', COMMUNITY_CENTER: 'communitycenter', TUTOR_CONGRESS: 'tutorcongress', EDUCATION_FUND: 'edufund', EDUCATION_FUND_AWARDS: 'edufundaward', FUND_SHARING: 'fundsharing', FUND_EXPANSION: 'fundexpansion', FUND_TOUR: 'fundtour', FUND_TRAINING: 'fundtraining', FUND_GRADUATION: 'fundgraduation', FUND_FIRST_CLASS: 'fundfirstclass', FUND_SHOWCASE: 'fundshowcase', FUND_STUDENT_GRAD: 'fundstudentgrad', FUND_ALUMNI: 'fundalumni', FUND_ALUMNI_REUNION: 'fundalumnireunion', FUND_ALUMNI_TEACHING: 'fundalumniteaching', FUND_ALUMNI_SHARING: 'fundalumnisharing', FUND_ALUMNI_COMMUNITY: 'fundalumnicommunity', FUND_ALUMNI_COMMUNITY_SHOWCASE: 'fundalumnicommunityshowcase', FUND_ALUMNI_COMMUNITY_AWARDS: 'fundalumnicommunityawards', FUND_ALUMNI_COMMUNITY_LEGACY: 'fundalumnicommunitylegacy', FUND_ALUMNI_COMMUNITY_DINNER: 'fundalumnicommunitydinner', FUND_ALUMNI_COMMUNITY_NEW_YEAR: 'fundalumnicommunitynewyear', FUND_ALUMNI_COMMUNITY_OPENING: 'fundalumnicommunityopening', FUND_ALUMNI_COMMUNITY_FIRST_LESSON: 'fundalumnicommunityfirstlesson', FUND_ALUMNI_COMMUNITY_FIRST_QUIZ: 'fundalumnicommunityfirstquiz', FUND_ALUMNI_COMMUNITY_PARENTS_DAY: 'fundalumnicommunityparentsday', FUND_ALUMNI_COMMUNITY_SPORTS_DAY: 'fundalumnicommunitysportsday', FUND_ALUMNI_COMMUNITY_SCHOOL_TRIP: 'fundalumnicommunityschooltrip', FUND_ALUMNI_COMMUNITY_SINGING_CONTEST: 'fundalumnicommunitysingingcontest', FUND_ALUMNI_COMMUNITY_SCIENCE_FAIR: 'fundalumnicommunitysciencefair', FUND_ALUMNI_COMMUNITY_SCHOOL_ANNIVERSARY: 'fundalumnicommunityschoolanniversary', FUND_ALUMNI_COMMUNITY_SUMMER_CAMP: 'fundalumnicommunitysummercamp', FUND_ALUMNI_COMMUNITY_OPENING_CEREMONY: 'fundalumnicommunityopeningceremony', FUND_ALUMNI_COMMUNITY_MOCK_EXAM_WEEK: 'fundalumnicommunitymockexamweek', FUND_ALUMNI_COMMUNITY_MOCK_EXAM_RESULTS: 'fundalumnicommunitymockexamresults', FUND_ALUMNI_COMMUNITY_MOCK_EXAM_AWARDS: 'fundalumnicommunitymockexamawards', FUND_ALUMNI_COMMUNITY_PROMOTION: 'fundalumnicommunitypromotion', FUND_ALUMNI_COMMUNITY_GRADUATION: 'fundalumnicommunitygraduation', FUND_ALUMNI_COMMUNITY_MENTOR_CEREMONY: 'fundalumnicommunitymentorceremony', FUND_ALUMNI_COMMUNITY_MENTOR_FIRST_CLASS: 'fundalumnicommunitymentorfirstclass', FUND_ALUMNI_COMMUNITY_MENTOR_FIRST_QUIZ: 'fundalumnicommunitymentorfirstquiz', FUND_ALUMNI_COMMUNITY_MENTOR_FIRST_PARENTS_DAY: 'fundalumnicommunitymentorfirstparentsday', FUND_ALUMNI_COMMUNITY_MENTOR_FIRST_SPORTS_DAY: 'fundalumnicommunitymentorfirstsportsday', FUND_ALUMNI_COMMUNITY_MENTOR_FIRST_SCHOOL_TRIP: 'fundalumnicommunitymentorfirstschooltrip', FUND_ALUMNI_COMMUNITY_MENTOR_FIRST_SINGING_CONTEST: 'fundalumnicommunitymentorfirstsingingcontest', FUND_ALUMNI_COMMUNITY_MENTOR_FIRST_SCIENCE_FAIR: 'fundalumnicommunitymentorfirstsciencefair', FUND_ALUMNI_COMMUNITY_MENTOR_FIRST_SCHOOL_ANNIVERSARY: 'fundalumnicommunitymentorfirstschoolanniversary', FUND_ALUMNI_COMMUNITY_MENTOR_FIRST_SUMMER_CAMP: 'fundalumnicommunitymentorfirstsummercamp', FUND_ALUMNI_COMMUNITY_MENTOR_FIRST_OPENING_CEREMONY: 'fundalumnicommunitymentorfirstopeningceremony', FUND_ALUMNI_COMMUNITY_MENTOR_FIRST_MOCK_EXAM_WEEK: 'fundalumnicommunitymentorfirstmockexamweek',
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
const seenAllButMentorFirstMockExamWeek = { goal:1, billy:1, mrs:1, windson:1, zhou:1, tangzisen:1,
  gather:1, exameve:1, examday:1, resultsday:1, graduation:1, newyear:1, firstquiz:1, parentsday:1, sportsday:1, schooltrip:1, singingcontest:1, sciencefair:1, schoolanniversary:1, summercamp:1, openingceremony:1, mockexamweek:1, mockexamresults:1, finalsprint:1, formalexamweek:1, formalresultsday:1, furtherstudies:1, newbranch:1, branchprincipal:1, firstgraduates:1, alumniday:1, alumnimentor:1, overseastrip:1, intlschool:1, globalclassroom:1, edutechsummit:1, scholarship:1, scholarshipdinner:1, communitycenter:1, tutorcongress:1, edufund:1, edufundaward:1, fundsharing:1, fundexpansion:1, fundtour:1, fundtraining:1, fundgraduation:1, fundfirstclass:1, fundshowcase:1, fundstudentgrad:1, fundalumni:1, fundalumnireunion:1, fundalumniteaching:1, fundalumnisharing:1, fundalumnicommunity:1, fundalumnicommunityshowcase:1, fundalumnicommunityawards:1, fundalumnicommunitylegacy:1, fundalumnicommunitydinner:1, fundalumnicommunitynewyear:1, fundalumnicommunityopening:1, fundalumnicommunityfirstlesson:1, fundalumnicommunityfirstquiz:1, fundalumnicommunityparentsday:1, fundalumnicommunitysportsday:1, fundalumnicommunityschooltrip:1, fundalumnicommunitysingingcontest:1, fundalumnicommunitysciencefair:1, fundalumnicommunityschoolanniversary:1, fundalumnicommunitysummercamp:1, fundalumnicommunityopeningceremony:1, fundalumnicommunitymockexamweek:1, fundalumnicommunitymockexamresults:1, fundalumnicommunitymockexamawards:1, fundalumnicommunitypromotion:1, fundalumnicommunitygraduation:1, fundalumnicommunitymentorceremony:1, fundalumnicommunitymentorfirstclass:1, fundalumnicommunitymentorfirstquiz:1, fundalumnicommunitymentorfirstparentsday:1, fundalumnicommunitymentorfirstsportsday:1, fundalumnicommunitymentorfirstschooltrip:1, fundalumnicommunitymentorfirstsingingcontest:1, fundalumnicommunitymentorfirstsciencefair:1, fundalumnicommunitymentorfirstschoolanniversary:1, fundalumnicommunitymentorfirstsummercamp:1, fundalumnicommunitymentorfirstopeningceremony:1 };
// old save way past threshold, 基金導師校友社區校友導師第一次開學典禮 seen: 第一次模擬試週 backfills
{
  const h = harness({ coins: 65000400000, earned: 65000400000, served: 1080005000,
    storySeenMigrated: 1, storySeen: { ...seenAllButMentorFirstMockExamWeek } });
  h.migrate(); h.enterClassroom(); h.check();
  assert.deepEqual(h.fired.map(f => f.script), ['fundalumnicommunitymentorfirstmockexamweek'], '第一次模擬試週 fires on entry backfill');
  assert.equal(h.fired[0].label, '返去經營', 'end button returns to classroom');
  assert.equal(h.sb.ty.storySeen.fundalumnicommunitymentorfirstmockexamweek, undefined, 'not seen until dialogue ends');
  h.fired[0].endFn();
  assert.equal(h.sb.ty.storySeen.fundalumnicommunitymentorfirstmockexamweek, 1, 'seen after end button');
  h.advance(600000); h.enterClassroom(); h.check();
  assert.equal(h.fired.length, 1, 'no replay once seen');
}
// 基金導師校友社區校友導師第一次開學典禮 unseen queues before 第一次模擬試週 (sequential, no skipping)
{
  const seen = { ...seenAllButMentorFirstMockExamWeek }; delete seen.fundalumnicommunitymentorfirstopeningceremony;
  const h = harness({ coins: 65000400000, earned: 65000400000, served: 1080005000,
    storySeenMigrated: 1, storySeen: seen });
  h.migrate(); h.enterClassroom(); h.check();
  assert.deepEqual(h.fired.map(f => f.script), ['fundalumnicommunitymentorfirstopeningceremony'], 'mentor first opening ceremony first');
  h.fired[0].endFn(); h.advance(91000); h.check();
  assert.deepEqual(h.fired.map(f => f.script), ['fundalumnicommunitymentorfirstopeningceremony', 'fundalumnicommunitymentorfirstmockexamweek'],
    'mentor first mock exam week after mentor first opening ceremony + cooldown');
}
// below threshold: quiet
{
  const h = harness({ coins: 64998000000, earned: 64998000000, served: 1079970000,
    storySeenMigrated: 1, storySeen: { ...seenAllButMentorFirstMockExamWeek } });
  h.migrate(); h.enterClassroom(); h.check();
  assert.deepEqual(h.fired, [], 'below $65,000,000,000/1,080,000,000: nothing');
}
console.log('v22122 story ok');
