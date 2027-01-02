// v0.22.121 staging: dih Chrome v110 boss-lose -> classroom stuck 515s,
// ctx=LOST paint=NO rebuild=380, walls/blackboard only. Root: school/
// campus/street contexts never released (stop only) + 700ms rebuild
// loop exhausting Chrome. Fix: one live GL context, capped/backed-off
// rebuild, wait-for-restore, intentional-release silence, reapply on
// rebuilt. No 2D fallback.
import fs from 'node:fs'; import assert from 'node:assert'; import vm from 'node:vm';
const root = new URL('../', import.meta.url);
const read = f => fs.readFileSync(new URL(f, root), 'utf8');
const html = read('index.html'), ty = read('tycoon3d.js'), boss = read('boss3d.js');
const school3d = read('school3d.js'), campus = read('campus3d.js'),
      street = read('street.js'), school = read('school.js');
assert.equal(JSON.parse(read('version.json')).version, '0.22.121');
assert.ok(html.includes("window.ACME_VERSION='0.22.121'"));
const versions = JSON.parse(read('versions.json')).versions;
assert.equal(versions[0].version, '0.22.121'); assert.equal(versions[0].path, './');
assert.ok(versions.some(v => v.version === '0.22.110' && v.path === 'versions/v0.22.110/'), 'v110 snapshot');
// every scene can release its context; changed modules cache-busted
for (const [name, src] of [['tycoon', ty], ['boss', boss], ['school3d', school3d],
                           ['campus', campus], ['street', street]]) {
  assert.ok(src.includes('forceContextLoss'), name + ' forceContextLoss');
  assert.ok(/release/.test(src), name + ' release');
}
for (const f of ['school.js','school3d.js','campus3d.js','tycoon3d.js','boss3d.js','street.js'])
  assert.ok(html.includes(f + '?v=0.22.121'), f + ' cache-bust');
// one-live-context wiring at every entry
for (const t of ["releaseGlContexts('tycoon')", "releaseGlContexts('boss')",
                 "releaseGlContexts('school')", "releaseGlContexts('street')",
                 'acme-tycoon-rebuilt', 'rebuild({force:true})',
                 'd&&(d.contextLost||d.glLost||d.canvasInDom===false)'])
  assert.ok(html.includes(t), 'index wiring: ' + t);
assert.ok(school.includes('AcmeSchool3D.release') && school.includes('AcmeCampus3D.release'),
  'school close/view-switch releases');
// rebuild loop killed: no 700ms auto-rebuild anywhere
for (const [name, src] of [['tycoon', ty], ['boss', boss], ['index', html]])
  assert.ok(!src.includes('rebuild().catch(() => {}); }, 700)'), name + ' no 700ms loop');
// capped + backoff in both rebuildable scenes, identical delays
const delays = s => s.match(/REBUILD_DELAYS = \[([0-9, ]+)\]/)[1];
assert.equal(delays(ty), delays(boss));
assert.deepEqual(delays(ty).split(',').map(x => +x), [2500, 5000, 12000, 30000, 60000]);
for (const src of [ty, boss]) {
  assert.ok(src.includes('rebuildStreak >= REBUILD_DELAYS.length'), 'cap');
  assert.ok(src.includes('scheduleRebuild(REBUILD_DELAYS[0])'), 'wait-for-restore');
  assert.ok(src.includes('if (gen !== initGen) return; // intentional release'), 'silent release');
  assert.ok(src.includes('rebuildStreak = 0; nextRebuildAt = 0; // proven paint') ||
            src.includes('rebuildStreak = 0; nextRebuildAt = 0; }'), 'paint resets');
}
// run the REAL scheduleRebuild from tycoon3d with fake timers
const seg = ty.slice(ty.indexOf('const REBUILD_DELAYS'),
                     ty.indexOf('function disposeScene'));
function harness(streak, nextAt) {
  const timers = [];
  const sb = { running: true, contextLost: true, rebuildStreak: streak,
    nextRebuildAt: nextAt, rebuildTimer: null, rebuild: () => Promise.resolve(),
    setTimeout: (fn, ms) => { timers.push(ms); return timers.length; },
    clearTimeout: () => {} };
  // scheduleRebuild closes over module lets; rebind via wrapper vars
  vm.createContext(sb);
  vm.runInContext(seg.replace('let rebuildStreak = 0, nextRebuildAt = 0, rebuildTimer = null;',
    'rebuildStreak = ' + streak + '; nextRebuildAt = ' + nextAt + '; rebuildTimer = null;') +
    '; scheduleRebuild(2500);', sb);
  return timers;
}
assert.deepEqual(harness(5, 0), [], 'cap reached: no timer, loop stops');
assert.deepEqual(harness(0, 0), [2500], 'first wait = restore grace');
const backoff = harness(2, Date.now() + 11000);
assert.ok(backoff[0] > 10000 && backoff[0] <= 11000, 'backoff respected: ' + backoff);
// street owners survive release; campus update cache reset
assert.ok(street.includes('savedOwners = plots.map'), 'street saves owners');
assert.ok(street.includes('savedOwners.forEach'), 'street restores owners');
assert.ok(campus.includes('update._key = null'), 'campus plots rebuild');
// loading still clears only on proven paint; no 2D fallback revived
assert.ok(html.includes('paintVerified=true;hideTyFallback()'), 'paint-gated loading');
assert.ok(!html.includes('showTyFallback(); // v0.22.100 chip stays') ||
          html.includes("classList.add('gone')"), 'no 2D classroom');
console.log('v22111 context lifecycle regression PASS');
