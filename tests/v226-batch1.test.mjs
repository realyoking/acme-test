// v0.22.12 batch1 (handteacher6 list): auto bubble-tea/salary toggle,
// offline rate+cap shown, exam settlement scales with fee, seat labels.
import fs from 'node:fs';
import assert from 'node:assert';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const version = JSON.parse(fs.readFileSync(new URL('../version.json', import.meta.url), 'utf8'));
assert.equal(version.version, '0.22.21');
assert.ok(html.includes("window.ACME_VERSION='0.22.105'"));
assert.ok(!html.includes('?v=0.22.6') && !html.includes('?v=0.22.4'), 'cache-busters bumped');
// dropped items stay dropped
assert.ok(!/prestige|rebirth/i.test(html), 'no rebirth/prestige');

/* --- auto staff: run the real extracted functions --- */
const start = html.indexOf('function teaCostOf');
const end = html.indexOf('function autoStaffToast');
assert.ok(start > 0 && end > start, 'auto functions present');
const code = html.slice(start, end);
function run(ty) {
  const staffType = id => ({ short: id });
  return eval(`(function(){ var ty=${JSON.stringify(ty)};
    var staffType=${staffType.toString()};
    ${code}
    return { ty, raised: autoSalaryPass(), tea: autoTeaPass() }; })()`);
}
// off: nothing happens, no cost
let r = run({ autoStaff: false, coins: 1000, staff: [{ type: 'billy', mood: 10, salaryPct: 50, striking: true }] });
assert.equal(r.raised, 0); assert.equal(r.tea.tea, 0); assert.equal(r.ty.coins, 1000);
// on: salary floored to 100, striking teacher gets $80 tea, strike cleared
r = run({ autoStaff: true, coins: 1000, staff: [
  { type: 'billy', mood: 0, salaryPct: 50, striking: true },
  { type: 'assistant', mood: 40, salaryPct: 100 },
  { type: 'windson', mood: 80, salaryPct: 150 },
  { type: 'zhou', mood: 30, salaryPct: 100, resting: true },
]});
assert.equal(r.raised, 1);
assert.equal(r.ty.staff[0].salaryPct, 100);
assert.equal(r.ty.staff[2].salaryPct, 150, 'higher salary untouched');
assert.equal(r.tea.tea, 2, 'billy + assistant, not happy/resting');
assert.equal(r.tea.cost, 110, '$80 teacher + $30 assistant');
assert.equal(r.ty.coins, 890, 'cost deducted');
assert.equal(r.ty.staff[0].mood, 25); assert.equal(r.ty.staff[0].striking, false);
assert.equal(r.ty.staff[1].mood, 65);
// on but broke: no negative coins, short flagged, strike stays (honest)
r = run({ autoStaff: true, coins: 50, staff: [{ type: 'mrslee', mood: 0, salaryPct: 100, striking: true }] });
assert.equal(r.tea.tea, 0); assert.equal(r.tea.short, true);
assert.equal(r.ty.coins, 50); assert.equal(r.ty.staff[0].striking, true);
// toggle UI + persistence default
assert.ok(html.includes('id="tyAutoStaff"') && html.includes('自動管理員工'));
assert.ok(html.includes('ty.autoStaff=!!ty.autoStaff'), 'old saves default off');
assert.ok(html.includes('var tea=autoTeaPass();'), 'payroll runs auto tea');
assert.ok(html.includes('var raised=autoSalaryPass();'), 'payroll runs auto salary');

/* --- exam settlement scales with fee --- */
eval(fs.readFileSync(new URL('../expansion-core.js', import.meta.url), 'utf8'));
const M = globalThis.AcmeModes;
assert.equal(M.examBonus(100000, 15, 10), 3000, 'no fee = old cap');
assert.ok(M.examBonus(30, 5, 0, 400) > M.examBonus(30, 5, 0, 40), 'higher fee, bigger bonus');
assert.equal(M.examPerStudent(5, 0, 400), 200);
assert.equal(M.examBonus(100000, 15, 0, 400), 24000, 'cap scales fee x60');
assert.ok(html.includes("examBonus(served,ty.buildingLv,lv('scholarship'),fee(0))"), 'call site passes fee');

/* --- offline rate + cap shown --- */
eval(fs.readFileSync(new URL('../daynight-core.js', import.meta.url), 'utf8'));
const C = globalThis.AcmeClock;
assert.ok(C.offlineCap(5) > C.offlineCap(1), 'cap grows with building');
assert.ok(html.includes('offlineCap(ty.buildingLv)'), 'modes card shows cap');
assert.ok(html.includes('／分鐘（已扣人工估算）'), 'modes card shows rate');
assert.ok(html.includes("' · 上限 $'+fmt(g.cap)"), 'offline popup shows cap');
assert.ok(html.includes('計咗 '+''), 'offline popup shows counted minutes');

/* --- seats vs cumulative labels --- */
assert.ok(html.includes('<small>累計學生</small>'), 'HUD cumulative labelled');
assert.ok(html.includes('座位使用'), 'visit/info seat usage labelled');
assert.ok(!html.includes('🪑 學生 '), 'no ambiguous seat/student label');

console.log('v226-batch1: all ok');

/* --- endgame money sinks --- */
for (const [id, base] of [['goldstatue',25000],['vipwing',60000],['empirecrown',150000]]) {
  assert.ok(html.includes(`upCost(${base},'${id}')`), id + ' endgame priced');
}
assert.ok(html.includes("lv('goldstatue')*60+lv('vipwing')*150+lv('empirecrown')*400"),
  'sink fee bonuses actually apply');
