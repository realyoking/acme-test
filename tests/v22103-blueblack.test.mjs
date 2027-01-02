// v0.22.104 staging: classroom blank-blue round 2 (dih v0.22.100: 3
// entries, NO loading chip, NO retry, 20s+ no recovery) + boss black
// screen (friend: UI present, arena black). Root causes fixed:
// chip shown only after renderTy (a throw killed chip+watchdog),
// paint-proof latch stamped failed verifies as fresh, contextrestored
// hid the chip unproven, school-close bypassed classroom entry,
// boss reused a dead GL context with no overlay/proof/rebuild, and
// five live WebGL contexts got each other killed on weak phones.
import fs from 'node:fs'; import assert from 'node:assert'; import vm from 'node:vm';
const root = new URL('../', import.meta.url);
const html = fs.readFileSync(new URL('index.html', root), 'utf8');
const ty = fs.readFileSync(new URL('tycoon3d.js', root), 'utf8');
const boss = fs.readFileSync(new URL('boss3d.js', root), 'utf8');
const school = fs.readFileSync(new URL('school.js', root), 'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('version.json', root), 'utf8')).version, '0.22.122');
assert.ok(html.includes("window.ACME_VERSION='0.22.122'"));
const versions = JSON.parse(fs.readFileSync(new URL('versions.json', root), 'utf8')).versions;
assert.equal(versions[0].version, '0.22.122'); assert.equal(versions[0].path, './');
assert.ok(versions.some(v => v.version === '0.22.102' && v.path === 'versions/v0.22.102/'), 'v0.22.102 snapshot listed');

// --- classroom: chip FIRST, before renderTy, entry steps isolated ---
const startTy = html.slice(html.indexOf('function startTycoon(skipChapter){'),
  html.indexOf('function stopTycoon(){'));
assert.ok(startTy.indexOf('showTyFallback();') < startTy.indexOf('try{renderTy();}'),
  'loading chip shows before renderTy can throw');
assert.ok(startTy.includes("catch(e){tyEntryErr='renderTy:'"), 'renderTy isolated');
assert.ok(startTy.includes("catch(e){tyEntryErr='interior:'"), 'interior isolated');
assert.ok(startTy.includes('ty3dDebug'), 'debug line updated by watchdog');
assert.ok(startTy.includes('!d.glLost') && startTy.includes('d.clientSize[0]>0'),
  'proof requires live GL + non-zero client size');
assert.ok(startTy.includes('++okStreak>=2'), 'chip hides only after 2 proven ticks');
assert.ok(html.includes("chip.style.display='block'"), 'chip forced visible inline');
assert.ok(!html.includes("acme-tycoon-contextrestored',function(){\n    hideTyFallback();"),
  'contextrestored no longer hides chip unproven');
// school return re-runs classroom entry
assert.ok(school.includes('bridge.onClose'), 'school close hook');
assert.ok(html.includes('onClose:function(){'), 'index passes onClose');
assert.ok(html.includes("if(tyEl.classList.contains('show'))startTycoon(true);"),
  'school return re-enters classroom (no-op into dialogue/boss)');

// --- tycoon3d: no fake-fresh latch, gl poll, release ---
assert.ok(!ty.includes('paintedAt = performance.now();\n    } else {\n      paintedOk = false;'),
  'failed verify does not stamp fresh paint');
assert.ok(ty.includes('gl.isContextLost()'), 'tycoon polls isContextLost');
assert.ok(ty.includes('function release()'), 'tycoon release frees context');
assert.ok(ty.includes('paintedAt > 2000'), 'paint proof re-verified every 2s');

// --- boss: overlay, watchdog, rebuild, release, start catch ---
assert.ok(html.includes('id="boss3dLoading"') && html.includes('id="boss3dRetry"')
  && html.includes('id="boss3dDebug"'), 'boss loading overlay + retry + debug');
assert.ok(html.includes('showBossLoading(); armBossWatch();'), 'boss overlay unconditional on entry');
assert.ok(html.includes('window.AcmeTycoon.release()'), 'classroom context freed before boss');
assert.ok(html.includes('window.AcmeBoss.release()'), 'boss context freed on win/lose');
assert.ok(html.includes("showToast('Boss 戰 3D 載入失敗，自動重試緊')"), 'boss start catch keeps overlay');
assert.ok(boss.includes("addEventListener('webglcontextlost'"), 'boss contextlost handled');
assert.ok(boss.includes('function verifyPainted()'), 'boss paint proof');
assert.ok(boss.includes('async function rebuild()') && boss.includes('function release()'),
  'boss rebuild/release');
assert.ok(boss.includes('diagnostics()'), 'boss diagnostics for watchdog/debug');
assert.ok(boss.includes('qualityTier === 0 ? 1.5'), 'boss pixel ratio capped by tier');

// --- harness: dead context + dialogue-end entry + renderTy throw ---
// Extract the real startTycoon and run it with stubs: renderTy throws,
// module diagnostics report a dead context. Chip must show, watchdog
// must arm, debug line must name the dead context, and after the
// module "heals" the chip must hide only after 2 proven ticks.
const seg = html.slice(html.indexOf('  function browserTag(){'),
  html.indexOf('  function stopTycoon(){'));
function harness(diagSeq) {
  const els = {};
  const mk = () => ({ classList: { _s: new Set(),
      add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); },
      contains(c) { return this._s.has(c); },
      toggle(c, f) { f ? this._s.add(c) : this._s.delete(c); } },
    style: {}, setAttribute() {}, textContent: '', innerHTML: '',
    addEventListener() {} });
  const timers = [];
  const sb = {
    console, Date, Math, JSON, Object,
    navigator: { userAgent: 'Mozilla/5.0 Chrome/120.0 Mobile' },
    document: { getElementById(id) { return els[id] || (els[id] = mk()); } },
    window: { addEventListener() {}, AcmeTycoon: null },
    tyEl: mk(), ty: { chapter1: true, earned: 0, streetUnlocked: true },
    tyStartSeq: 0, sessionEarnedStart: 0, storyGateSince: 0,
    storyTimer: null, eventTimer: null, streetUnlockTimer: null,
    nextStoryBeat: () => null, checkStory() {}, saveTy() {},
    renderTy() { throw new Error('boom-render'); },
    applyBuildingInterior() {}, armSpawner() {}, spawnStudent() {},
    randomEvent() {}, maybeScheduleStreetUnlock() {}, showToast() {},
    startDialogue() {}, CHAPTER1: [], brokenDesk: -1,
    setInterval(fn, ms) { timers.push({ fn, ms }); return timers.length; },
    clearInterval() {}, setTimeout() { return 0; }, clearTimeout() {},
    requestAnimationFrame() {},
  };
  sb.window.AcmeTycoon = {
    diagnostics: () => diagSeq[Math.min(sb._tick || 0, diagSeq.length - 1)],
    start: () => Promise.resolve(), rebuild: () => Promise.resolve(),
    setBoardLevel() {}, setFlyer() {}, showItem() {}, setDeskBroken() {},
  };
  vm.createContext(sb);
  vm.runInContext(seg + '\nthis.__start = startTycoon;', sb);
  sb.tyEl.classList.add('show');
  sb.__start(true); // dialogue-end entry path
  return { sb, els, timers };
}
const dead = { ready: true, running: true, paintedOk: false, contextLost: true,
  glLost: true, canvasInDom: true, paintedAgoMs: null, canvas: [800, 1600],
  clientSize: [400, 800], containerSize: [400, 800], lastFrameAgoMs: 9000,
  qualityTier: 0, rebuildCount: 0, desks: 8 };
const alive = { ...dead, paintedOk: true, contextLost: false, glLost: false,
  paintedAgoMs: 100, lastFrameAgoMs: 50 };
{
  const { sb, els, timers } = harness([dead, dead, alive, alive]);
  const chip = els.ty3dLoading;
  assert.equal(chip.style.display, 'block', 'chip visible despite renderTy throw');
  const watch = timers.find(t => t.ms === 500);
  assert.ok(watch, 'paint watchdog armed despite renderTy throw');
  sb._tick = 0; watch.fn();
  assert.ok(els.ty3dDebug.textContent.includes('ctx=LOST'), 'debug names dead context');
  assert.ok(els.ty3dDebug.textContent.includes('err=renderTy:boom-render'),
    'debug names entry error');
  assert.equal(chip.style.display, 'block', 'chip stays while context dead');
  sb._tick = 2; watch.fn();
  assert.equal(chip.style.display, 'block', 'one proven tick does not hide chip');
  sb._tick = 3; watch.fn();
  assert.equal(chip.style.display, '', 'two proven ticks hide chip');
}
console.log('v22103 blue/black harness pass');
