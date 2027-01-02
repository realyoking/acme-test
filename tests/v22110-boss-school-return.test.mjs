// v0.22.122 staging: boss/school return classroom stuck (dih Chrome v104-107)
// err=renderTy:Cannot read properties of undefined (reading 'serve50'), ctx=LOST,
// shell only, desks/students missing. Root: applySave/freshSave replace ty after
// the one-time missionsDone guard; cloud save w/o missionsDone -> renderTy throws.
import fs from 'node:fs'; import assert from 'node:assert'; import vm from 'node:vm';
const root = new URL('../', import.meta.url);
const html = fs.readFileSync(new URL('index.html', root), 'utf8');
const ty3d = fs.readFileSync(new URL('tycoon3d.js', root), 'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('version.json', root), 'utf8')).version, '0.22.122');
assert.ok(html.includes("window.ACME_VERSION='0.22.122'"));
const versions = JSON.parse(fs.readFileSync(new URL('versions.json', root), 'utf8')).versions;
assert.equal(versions[0].version, '0.22.122'); assert.equal(versions[0].path, './');
assert.ok(versions.some(v => v.version === '0.22.109' && v.path === 'versions/v0.22.109/'), 'v109 snapshot');
// static wiring
for (const t of ['missionsDone:{}', "if(!ty.missionsDone||typeof ty.missionsDone!=='object')ty.missionsDone={};",
  'try{normalizeTy();}catch(e){tyEntryErr=', 'try{normalizeTy();renderTy();}catch(e){}',
  '!(d&&d.rebuilding)'])
  assert.ok(html.includes(t), 'index wiring: ' + t);
for (const t of ['rebuildPromise', 'rebuilding: !!rebuildPromise', 'DESK_SCALE * 0.55'])
  assert.ok(ty3d.includes(t), 'tycoon3d wiring: ' + t);
assert.ok(!html.includes('tyFallback') || html.includes("classList.add('gone')"), 'no 2D fallback revived');
// --- run REAL defaultTy + normalizeTy with a save missing missionsDone ---
const segDefault = html.slice(html.indexOf('  function defaultTy()'), html.indexOf('  var ty=defaultTy();'));
const segNorm = html.slice(html.indexOf('  function normalizeTy(){'), html.indexOf('  normalizeTy();\n  /* ---------- v0.14.0'));
function harness(save) {
  const sb = {
    window: { AcmeModes: { clampBoard: x => x || 1, clampFlyer: x => x || 0, PRICING: { normal: {} } } },
    building: () => ({ cap: 8, interiorFloors: 1 }),
    placedCount: () => 5, warehouseCount: () => 0,
    defaultLayout: n => Array.from({ length: n }, () => ({ x: 0, z: 0, chairLv: 1 })),
    normalizeStorySave() {},
  };
  vm.createContext(sb);
  vm.runInContext(segDefault + segNorm, sb);
  // simulate applySave: ty replaced wholesale by cloud save w/o missionsDone
  sb.save = save;
  vm.runInContext('ty = defaultTy(); for (var k in save) ty[k] = save[k]; normalizeTy();', sb);
  return sb;
}
for (const label of ['boss-return', 'school-return']) {
  const sb = harness({ coins: 9999, earned: 500000, served: 6000, desks: 5,
    layout: { 0: [{x:0,z:0,chairLv:1},{x:1,z:0,chairLv:1},{x:2,z:0,chairLv:1},{x:3,z:0,chairLv:1},{x:4,z:0,chairLv:1}] },
    seatsOwned: 5, warehouseChairLvs: [] }); // NO missionsDone/items/itemLv/storySeen
  assert.deepEqual({ ...sb.ty.missionsDone }, {}, label + ': missionsDone healed');
  assert.deepEqual({ ...sb.ty.items }, {}, label + ': items healed');
  assert.ok(sb.ty.itemLv && typeof sb.ty.itemLv === 'object', label + ': itemLv healed');
  assert.ok(Array.isArray(sb.ty.studentsCollected), label + ': studentsCollected healed');
  // the exact renderTy expression that threw on dih's phone:
  const ready = vm.runInContext(
    "[{id:'serve50',target:function(){return ty.served;},goal:50}].filter(function(m){return !ty.missionsDone[m.id]&&m.target()>=m.goal;}).length", sb);
  assert.equal(ready, 1, label + ': serve50 readable, mission claimable');
  assert.equal(sb.ty.coins, 9999, label + ': save data preserved');
}
// existing missionsDone preserved, not wiped
const sb2 = harness({ missionsDone: { serve50: 1 }, layout: {0:[]}, seatsOwned: 0, warehouseChairLvs: [] });
assert.equal(sb2.ty.missionsDone.serve50, 1, 'claimed mission preserved');
console.log('v22110 boss/school return regression PASS');
