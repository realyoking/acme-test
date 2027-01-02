// v0.22.93 staging: 梁建0 — 唐子深紀念書院學校物理老師 Boss (kign request,
// mockup v2 approved "Use v2"). School-side entry, FPS boss with
// 作用力與反作用力 ult, hireable after beating him like other teachers.
import fs from 'node:fs'; import assert from 'node:assert'; import vm from 'node:vm';
import crypto from 'node:crypto';
const root = new URL('../', import.meta.url);
const html = fs.readFileSync(new URL('index.html', root), 'utf8');
const school = fs.readFileSync(new URL('school.js', root), 'utf8');
const boss = fs.readFileSync(new URL('boss3d.js', root), 'utf8');
const tycoon = fs.readFileSync(new URL('tycoon3d.js', root), 'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('version.json', root), 'utf8')).version, '0.22.117');
assert.ok(html.includes("window.ACME_VERSION='0.22.117'"));
assert.ok(html.includes('v0.22.117 切換'), 'settings version pill');
const versions = JSON.parse(fs.readFileSync(new URL('versions.json', root), 'utf8')).versions;
assert.equal(versions[0].version, '0.22.117'); assert.equal(versions[0].path, './');
assert.ok(versions.some(v => v.version === '0.22.92' && v.path === 'versions/v0.22.92/'), 'v0.22.92 snapshot listed');
assert.ok(html.includes("{version:'0.22.92',label:'v0.22.92（測試版）',path:'versions/v0.22.92/'}"), 'fallback lists snapshot');
// cache-bust for changed modules
for (const t of ['school.js?v=0.22.117', 'boss3d.js?v=0.22.117', 'tycoon3d.js?v=0.22.117'])
  assert.ok(html.includes(t), 'cache bust ' + t);
// approved v2 sprite shipped byte-identical, v1/v3 not used
const shipped = fs.readFileSync(new URL('assets/char-liangjian0.webp', root));
const approved = fs.readFileSync(new URL('../your_files/liang-jian0-mockup/liang-jian0-mockup-v2-transparent.webp', root));
assert.equal(crypto.createHash('md5').update(shipped).digest('hex'),
  crypto.createHash('md5').update(approved).digest('hex'), 'sprite = approved v2 transparent');
assert.ok(!html.includes('liang-jian0-mockup-v1') && !html.includes('liang-jian0-mockup-v3'), 'no v1/v3');
// wiring everywhere teacher sprites show
for (const t of ["liangjian0:{name:'梁建0'", "id:'liangjian0',name:'梁建0'", "origin:'學校物理老師'",
  "subject:'物理'", "ultKind:'actionReaction'", '作用力與反作用力',
  'challengeLiang:function()', 'liangState:function()',
  "['windson','zhou','mrslee','liangjian0']"])
  assert.ok(html.includes(t), 'index wiring: ' + t);
assert.ok(school.includes('id="scLiang"') && school.includes('挑戰梁建0') &&
  school.includes('assets/char-liangjian0.webp') && school.includes('bridge.challengeLiang'),
  'school entry button');
assert.ok(boss.includes("kind === 'actionReaction'"), 'boss ult pattern');
assert.ok(tycoon.includes("'liangjian0', 'assets/char-liangjian0.webp"), 'classroom sprite');
const wn = html.slice(html.indexOf('window.ACME_WHATS_NEW='), html.indexOf('window.acmeWhatsNewKey'));
for (const t of ['梁建0', '學校物理老師', '唐子深紀念書院', '$8,000', '作用力與反作用力'])
  assert.ok(wn.includes(t), 'whats-new: ' + t);

// --- run REAL staff code: gate, hire price, bonus wiring, old save ---
const segStaff = html.slice(html.indexOf('  var STAFF_TYPES=['),
  html.indexOf('  function modeState()'));
function harness(ty) {
  const sb = { ty, building: () => ({ interiorFloors: 4, cap: 48 }) };
  vm.createContext(sb); vm.runInContext(segStaff, sb);
  return sb;
}
{
  const ty = { earned: 7999, coins: 999999, staff: [], beatenTeachers: {}, teachers: {} };
  const sb = harness(ty);
  const t = vm.runInContext("staffType('liangjian0')", sb);
  assert.equal(t.name, '梁建0'); assert.equal(t.subject, '物理');
  assert.equal(t.origin, '學校物理老師');
  assert.ok(t.hp > vm.runInContext("staffType('billy').hp", sb), 'tougher than Billy');
  assert.equal(t.gate(), false, 'locked below $8,000 earned');
  ty.earned = 8000; assert.equal(t.gate(), true, 'unlocked at $8,000 earned');
  assert.equal(vm.runInContext("beaten('liangjian0')", sb), false, 'not beaten on old save');
  // hire list = NAMED_TEACHERS filtered by beaten -> absent before win, present after
  assert.equal(vm.runInContext("NAMED_TEACHERS.filter(function(x){return beaten(x.id);}).length", sb), 0);
  ty.beatenTeachers.liangjian0 = true;
  assert.deepEqual(
    vm.runInContext("NAMED_TEACHERS.filter(function(x){return beaten(x.id);}).map(function(x){return x.id;})", sb),
    ['liangjian0'], 'hireable after beating');
  // price + repeat pricing pattern
  assert.equal(vm.runInContext("staffPrice(staffType('liangjian0'))", sb), 22000);
  ty.staff.push(vm.runInContext("newStaffInst('liangjian0',{})", sb));
  assert.equal(vm.runInContext("staffPrice(staffType('liangjian0'))", sb), 39600, 'repeat x1.8');
  // effect wired into staffBonus (fee + study), salary/payroll
  const bonus = vm.runInContext('staffBonus(3)', sb);
  assert.ok(bonus.fee > 0 && bonus.study > 0, 'fee/study bonus: ' + JSON.stringify(bonus));
  assert.equal(vm.runInContext('totalPayroll()', sb), 110, 'payroll $110/min');
  vm.runInContext('normalizeStaff()', sb);
  assert.equal(ty.teachers.liangjian0, 1, 'count sync');
  assert.equal(vm.runInContext("beaten('liangjian0')", sb), true, 'beaten kept after normalize');
}
console.log('v2293 liangjian0 ok');
