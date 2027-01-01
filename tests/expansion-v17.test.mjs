// v0.17.0 expansion + boss difficulty tests
import fs from 'node:fs';
import assert from 'node:assert';

const src = fs.readFileSync(new URL('../expansion-core.js', import.meta.url), 'utf8');
eval(src);
const M = globalThis.AcmeModes;
assert.ok(M, 'AcmeModes exported');

/* board/flyer caps (30M snowball fix) */
assert.strictEqual(M.clampBoard(999), 10);
assert.strictEqual(M.clampBoard(0), 1);
assert.strictEqual(M.clampFlyer(999), 10);
assert.strictEqual(M.boardCost(1), 400);
assert.strictEqual(M.boardCost(9), 3600);
assert.strictEqual(M.boardCost(10), null, 'board MAX at Lv10');
assert.strictEqual(M.flyerCost(0), 250);
assert.strictEqual(M.flyerCost(10), null, 'flyer MAX at Lv10');

/* pricing trade-offs */
assert.ok(M.pricing('cheap').fee < 1 && M.pricing('cheap').spawn < 1);
assert.ok(M.pricing('premium').fee > 1 && M.pricing('premium').spawn > 1);
assert.strictEqual(M.pricing('bogus').id, 'normal');

/* mode multipliers capped */
const now = 1_000_000;
const plain = M.modeMults({ pricing: 'normal' }, now);
assert.strictEqual(plain.fee, 1); assert.strictEqual(plain.examOn, false);
const stacked = M.modeMults(
  { pricing: 'premium', nightClass: true, examUntil: now + 60000 }, now);
assert.ok(stacked.fee <= 2.6, 'fee mult capped ' + stacked.fee);
assert.ok(stacked.spawn <= 2.2 && stacked.spawn >= 0.45);
assert.strictEqual(stacked.answer, 1.5);
assert.strictEqual(stacked.hand, 0.55);
const expired = M.modeMults({ pricing: 'normal', examUntil: now - 1 }, now);
assert.strictEqual(expired.examOn, false);

/* exam bonus scaling + cap */
assert.strictEqual(M.examBonus(0, 5, 0), 0);
assert.ok(M.examBonus(20, 5, 0) > M.examBonus(10, 5, 0));
assert.ok(M.examBonus(20, 5, 10) > M.examBonus(20, 5, 0), 'scholarship helps');
assert.strictEqual(M.examBonus(100000, 15, 10), 3000, 'bonus capped');

/* daily missions: 3, deterministic, rotate by date */
const d1 = M.dailyMissions('2026-12-30');
assert.strictEqual(d1.length, 3);
assert.strictEqual(new Set(d1.map((m) => m.id)).size, 3, 'no dupes');
assert.deepStrictEqual(M.dailyMissions('2026-12-30').map((m) => m.id), d1.map((m) => m.id));
const week = new Set();
for (let i = 1; i <= 7; i++) M.dailyMissions('2027-01-0' + i).forEach((m) => week.add(m.id));
assert.ok(week.size >= 6, 'missions rotate, saw ' + week.size);
d1.forEach((m) => { assert.ok(m.goal > 0 && m.reward > 0 && m.stat); });

/* boss tuning in index.html + TTK simulation (starter pencil 14dmg/0.16s,
   mag12, reload1.1s; mobile player vs fast-strafing boss ~45% hits, continuous fire, 1 in 4 hits headshot 26) */
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
assert.ok(html.includes('v0.17.0'), 'version bumped');
assert.strictEqual((html.match(/function enterStreet\(\)/g) || []).length, 1, 'deduped');
assert.strictEqual((html.match(/getElementById\('tyBack'\)/g) || []).length, 1, 'single tyBack listener');
const bosses = [...html.matchAll(/hp:(\d+),throwDmg:(\d+),rageDmg:(\d+),moveSpeed:([\d.]+),rageSpeed:([\d.]+),throwMs:(\d+),rageThrowMs:(\d+),\s+reward:(\d+),rematchReward:(\d+)/g)]
  .map((m) => m.slice(1).map(Number));
assert.strictEqual(bosses.length, 4, 'four bosses tuned');
assert.deepStrictEqual(bosses.map((b) => b[0]), [180, 1350, 1400, 1400], 'HP curve');
assert.deepStrictEqual(bosses.map((b) => b[1]), [8, 18, 16, 14], 'paper dmg (v0.22.12 Billy 8)');
assert.deepStrictEqual(bosses.map((b) => b[2]), [12, 25, 22, 20], 'rage dmg (v0.22.12 Billy 12)');
assert.deepStrictEqual(bosses.map((b) => b[7]), [2400, 4500, 7500, 12000], 'rewards ~3x');
function ttk(hp, hitRate) {
  const avgDmg = 0.75 * 14 + 0.25 * 26; // per hit
  const shots = hp / (avgDmg * hitRate);
  const mags = Math.floor(shots / 12);
  return shots * 0.16 + mags * 1.1;
}
const billyTtk = ttk(900, 0.45);
assert.ok(billyTtk >= 22 && billyTtk <= 60, 'Billy starter TTK ' + billyTtk.toFixed(1) + 's');
assert.ok(ttk(1900, 0.45) > billyTtk * 1.8, 'Mrs Lee still longest with starter (needs better weapon)');

/* new shop items present */
for (const id of ['printer', 'smartboard', 'soundproof', 'bus', 'billboard', 'scholarship', 'drink', 'notes'])
  assert.ok(html.includes("id:'" + id + "'"), 'shop item ' + id);
for (const tab of ['modes']) assert.ok(html.includes('data-tab="' + tab + '"'), 'tab ' + tab);

console.log('expansion-v17: all ok, Billy TTK ~' + billyTtk.toFixed(0) + 's @45% hits');
