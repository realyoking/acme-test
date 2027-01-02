// v0.22.52 staging: story debug preview/jump (dih v0.22.44 retest asked
// for a way to reach later segments; sequential beats + thresholds block
// retest). Preview must not touch storySeen/visit flags/save; jump is the
// explicit mark-seen path behind a confirm.
import fs from 'node:fs'; import assert from 'node:assert'; import vm from 'node:vm';
const root = new URL('../', import.meta.url);
const html = fs.readFileSync(new URL('index.html', root), 'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('version.json', root), 'utf8')).version, '0.22.120');
assert.ok(html.includes("window.ACME_VERSION='0.22.120'"));
assert.ok(html.includes('v0.22.120 切換'), 'settings version pill');
const versions = JSON.parse(fs.readFileSync(new URL('versions.json', root), 'utf8')).versions;
assert.equal(versions[0].version, '0.22.120'); assert.equal(versions[0].path, './');
assert.ok(versions.some(v => v.version === '0.22.44' && v.path === 'versions/v0.22.44/'), 'v0.22.44 snapshot listed');
assert.ok(html.includes("{version:'0.22.44',label:'v0.22.44（測試版）',path:'versions/v0.22.44/'}"), 'fallback lists snapshot');
for (const t of ['id="storyJumpList"', 'function previewStoryBeat(beat)',
  'function jumpToStoryBeat(beat,confirmed)', 'function renderStoryJumpList()',
  '預覽，唔計已睇', 'data-story-preview', 'data-story-jump',
  "case 'sciencefair':return [SCIENCE_FAIR,'返去經營'];",
  'var sc=storyScriptFor(beat);'])
  assert.ok(html.includes(t), 'debug jump wiring: ' + t);
const wn = html.slice(html.indexOf('window.ACME_WHATS_NEW='), html.indexOf('window.acmeWhatsNewKey'));
for (const needle of ['預覽', '跳去呢段', '科學展覽', '$160,000', '劇情進度', '正式考試週', '$600,000', '累積收入'])
  assert.ok(wn.includes(needle), 'whats-new: ' + needle);

// --- run the REAL story code with a fake DOM ---
const segA = html.slice(html.indexOf('  var STORY_BEATS=['), html.indexOf('  function normalizeTy(){'));
const segB = html.slice(html.indexOf('  function checkStory(){'), html.indexOf('  var CHAPTER1=['));
function fakeEl() {
  return { children: [], className: '', textContent: '', innerHTML: '', type: '',
    attrs: {}, listeners: {},
    appendChild(c) { this.children.push(c); return c; },
    setAttribute(k, v) { this.attrs[k] = v; },
    addEventListener(k, fn) { this.listeners[k] = fn; } };
}
function harness(ty, confirmAnswer = true) {
  const fired = []; const calls = { save: 0, open: 0, close: 0, confirm: [] };
  const jumpList = fakeEl(); const debugEl = fakeEl();
  const sb = {
    ty, _modal: false, _classroom: true,
    tyEl: { classList: { contains: () => sb._classroom } },
    modalBusy: () => sb._modal,
    sessionEarnedStart: null, storyCooldownUntil: 0, storyGateSince: 0,
    saveTy() { calls.save++; }, stopTycoonTimers() {}, startTycoon() {},
    closeSettings() { calls.close++; }, openSettings() { calls.open++; },
    confirm(msg) { calls.confirm.push(msg); return confirmAnswer; },
    document: {
      getElementById: id => id === 'storyJumpList' ? jumpList
        : id === 'storyDebug' ? debugEl : null,
      createElement: () => fakeEl(),
    },
    startDialogue(script, label, endFn) { fired.push({ script, label, endFn }); },
    GOAL_SCRIPT: 'goal', BILLY_VISIT: 'billy', MRS_CALL: 'mrs',
    WINDSON_VISIT: 'windson', ZHOU_VISIT: 'zhou', TANGZISEN_VISIT: 'tangzisen',
    TEACHERS_GATHER: 'gather', EXAM_EVE: 'exameve', EXAM_DAY: 'examday',
    RESULTS_DAY: 'resultsday', GRADUATION: 'graduation', NEW_YEAR: 'newyear',
    FIRST_QUIZ: 'firstquiz', PARENTS_DAY: 'parentsday', SPORTS_DAY: 'sportsday', SCHOOL_TRIP: 'schooltrip', SINGING_CONTEST: 'singingcontest', SCIENCE_FAIR: 'sciencefair', SCHOOL_ANNIVERSARY: 'schoolanniversary', SUMMER_CAMP: 'summercamp', OPENING_CEREMONY: 'openingceremony', MOCK_EXAM_WEEK: 'mockexamweek', MOCK_EXAM_RESULTS: 'mockexamresults', FINAL_SPRINT: 'finalsprint', FORMAL_EXAM_WEEK: 'formalexamweek', FORMAL_RESULTS_DAY: 'formalresultsday',
    Date,
  };
  vm.createContext(sb); vm.runInContext(segA + segB, sb);
  return { sb, fired, calls, jumpList,
    run: code => vm.runInContext(code, sb) };
}
// preview 科學展覽 below threshold: dialogue plays, nothing is stamped/saved
{
  const seen = { goal: 1, billy: 1, mrs: 1, windson: 1, zhou: 1, tangzisen: 1,
    gather: 1, exameve: 1, examday: 1, resultsday: 1, graduation: 1, newyear: 1,
    firstquiz: 1, parentsday: 1, sportsday: 1, schooltrip: 1, singingcontest: 1 };
  const h = harness({ coins: 5000, earned: 142351, served: 7168,
    storySeenMigrated: 1, storySeen: { ...seen } });
  assert.equal(h.run("previewStoryBeat('sciencefair')"), true);
  assert.deepEqual(h.fired.map(f => f.script), ['sciencefair']);
  assert.ok(h.fired[0].label.includes('預覽'), 'preview end label says preview');
  h.fired[0].endFn();
  assert.deepEqual(h.sb.ty.storySeen, seen, 'preview does not stamp seen');
  assert.equal(h.sb.ty.scienceFairVisit, undefined, 'preview does not set visit flag');
  assert.equal(h.calls.save, 0, 'preview never saves');
  assert.equal(h.calls.close, 1); assert.equal(h.calls.open, 1, 'returns to settings');
  // real sequential trigger still owns sciencefair once eligible
  h.sb.ty.earned = 165000; h.run('sessionEarnedStart=ty.earned-100;storyGateSince=Date.now()-60000;');
  h.run('checkStory()');
  assert.deepEqual(h.fired.map(f => f.script), ['sciencefair', 'sciencefair'],
    'real beat still fires after preview');
}
// jump cancelled at confirm: nothing changes, nothing plays
{
  const h = harness({ coins: 0, earned: 1000, served: 10,
    storySeenMigrated: 1, storySeen: { goal: 1 } }, false);
  assert.equal(h.run("jumpToStoryBeat('sciencefair')"), false);
  assert.equal(h.calls.confirm.length, 1);
  assert.ok(h.calls.confirm[0].includes('科學展覽'), 'confirm names target');
  assert.deepEqual(h.sb.ty.storySeen, { goal: 1 });
  assert.deepEqual(h.fired, []); assert.equal(h.calls.save, 0);
}
// jump confirmed: previous beats seen+flagged, target real, stamped at end
{
  const h = harness({ coins: 0, earned: 1000, served: 10,
    storySeenMigrated: 1, storySeen: { goal: 1 } }, true);
  assert.equal(h.run("jumpToStoryBeat('sciencefair')"), true);
  assert.equal(Object.keys(h.sb.ty.storySeen).length, 17, '17 beats before sciencefair');
  assert.equal(h.sb.ty.storySeen.sciencefair, undefined, 'target unseen until end');
  assert.equal(h.sb.ty.singingContestVisit, true, 'previous visit flags set');
  assert.deepEqual(h.fired.map(f => f.script), ['sciencefair']);
  h.fired[0].endFn();
  assert.equal(h.sb.ty.storySeen.sciencefair, 1, 'target stamped at dialogue end');
  assert.equal(h.calls.open, 1, 'returns to settings');
  assert.equal(h.run('storyDebugInfo().next.beat'), 'schoolanniversary',
    'next beat is the one after the jump target');
}
// list renders all 25 beats with preview+jump buttons; preview button works
{
  const h = harness({ coins: 0, earned: 0, served: 0,
    storySeenMigrated: 1, storySeen: {} });
  h.run('renderStoryJumpList()');
  assert.equal(h.jumpList.children.length, 74, 'all segments listed');
  const scienceRow = h.jumpList.children[17];
  const [name, prev, jump] = scienceRow.children;
  assert.ok(name.textContent.includes('科學展覽'), 'row 18 is 科學展覽');
  assert.equal(prev.attrs['data-story-preview'], 'sciencefair');
  assert.equal(jump.attrs['data-story-jump'], 'sciencefair');
  prev.listeners.click();
  assert.deepEqual(h.fired.map(f => f.script), ['sciencefair'], 'preview button plays');
  assert.deepEqual(h.sb.ty.storySeen, {}, 'button preview stamps nothing');
}
console.log('v2245 story debug jump ok');
