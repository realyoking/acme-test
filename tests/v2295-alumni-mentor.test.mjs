// v0.22.104 staging: 校友導師 Alumni Mentors (dih idea) — graduated alumni
// return as part-time tutors: unlock at 100 cumulative students, recruit
// up to 10 at $5,000 x1.8 each, +3% fee each capped +30%, persisted.
import fs from 'node:fs'; import assert from 'node:assert'; import vm from 'node:vm';
const root = new URL('../', import.meta.url);
const html = fs.readFileSync(new URL('index.html', root), 'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('version.json', root), 'utf8')).version, '0.22.108');
assert.ok(html.includes("window.ACME_VERSION='0.22.108'"));
assert.ok(html.includes('v0.22.108 切換'), 'settings version pill');
const versions = JSON.parse(fs.readFileSync(new URL('versions.json', root), 'utf8')).versions;
assert.equal(versions[0].version, '0.22.108'); assert.equal(versions[0].path, './');
assert.ok(versions.some(v => v.version === '0.22.94' && v.path === 'versions/v0.22.94/'), 'v0.22.94 snapshot listed');
assert.ok(html.includes("{version:'0.22.94',label:'v0.22.94（測試版）',path:'versions/v0.22.94/'}"), 'fallback lists snapshot');
// wiring: UI section, fee multiplier, save field, whats-new complete
for (const t of ['校友導師 ALUMNI MENTORS', 'id="tyAlumniMentor"', 'renderAlumniMentors();',
  'buff*alumniMentorFeeMult()*mm.fee', 'alumniMentors:0', 'ty.alumniMentors'])
  assert.ok(html.includes(t), 'wiring: ' + t);
const wn = html.slice(html.indexOf('window.ACME_WHATS_NEW='), html.indexOf('window.acmeWhatsNewKey'));
for (const t of ['校友導師', '累積學生夠 100 位', '$5,000', '學費 +3%', '最多請 10 位合共 +30% 封頂',
  '梁建0', '基金導師校友社區開學典禮', '結尾留鈎：下一站又會係邊度？呢一步，又邊個估到？'])
  assert.ok(wn.includes(t), 'whats-new: ' + t);

// --- run REAL alumni code ---
const seg = html.slice(html.indexOf('  var alumniMentorMax'),
  html.indexOf('  function workingAssistants(){'));
function harness(ty) {
  const sb = { ty, toasts: [], saved: 0,
    showToast: m => sb.toasts.push(m), saveTy: () => sb.saved++,
    renderStaff: () => {}, renderTy: () => {} };
  vm.createContext(sb); vm.runInContext(seg, sb);
  return sb;
}
{ // old save: no alumniMentors field, locked below 100 served
  const ty = { coins: 999999, served: 99 };
  const sb = harness(ty);
  assert.equal(vm.runInContext('alumniMentorCount()', sb), 0, 'old save defaults 0');
  assert.equal(vm.runInContext('alumniMentorFeeMult()', sb), 1, 'no buff yet');
  assert.equal(vm.runInContext('alumniMentorUnlocked()', sb), false);
  assert.equal(vm.runInContext('recruitAlumniMentor()', sb), false, 'locked recruit refused');
  assert.equal(ty.coins, 999999, 'no charge when locked');
  ty.served = 100;
  assert.equal(vm.runInContext('alumniMentorUnlocked()', sb), true, 'unlocks at 100');
  assert.equal(vm.runInContext('alumniMentorCost()', sb), 5000, 'first mentor $5,000');
  assert.equal(vm.runInContext('recruitAlumniMentor()', sb), true);
  assert.equal(ty.alumniMentors, 1); assert.equal(ty.coins, 999999 - 5000);
  assert.ok(sb.saved > 0, 'persisted via saveTy');
  assert.equal(vm.runInContext('alumniMentorFeeMult()', sb), 1.03, '+3% fee');
  assert.equal(vm.runInContext('alumniMentorCost()', sb), 9000, 'second x1.8');
}
{ // cap: 10 mentors = +30%, 11th refused; insufficient coins refused
  const ty = { coins: 10, served: 5000, alumniMentors: 9 };
  const sb = harness(ty);
  assert.equal(vm.runInContext('recruitAlumniMentor()', sb), false, 'cant afford');
  ty.coins = 99999999;
  assert.equal(vm.runInContext('recruitAlumniMentor()', sb), true);
  assert.equal(ty.alumniMentors, 10);
  assert.equal(vm.runInContext('alumniMentorFeeMult()', sb), 1.3, 'cap +30%');
  assert.equal(vm.runInContext('alumniMentorCost()', sb), null, 'full');
  assert.equal(vm.runInContext('recruitAlumniMentor()', sb), false, '11th refused');
  ty.alumniMentors = 99; // corrupted save clamps
  assert.equal(vm.runInContext('alumniMentorCount()', sb), 10, 'clamp');
}
console.log('v2295 alumni mentor ok');
