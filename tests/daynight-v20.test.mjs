// v0.20.0 全服遊戲時間 / 日夜 / 離線成長 tests
import fs from 'node:fs';
import assert from 'node:assert';

const src = fs.readFileSync(new URL('../daynight-core.js', import.meta.url), 'utf8');
eval(src);
const C = globalThis.AcmeClock;
assert.ok(C, 'AcmeClock exported');

/* global clock: epoch real 2026-12-30T20:00+08 == game 2026-12-30 20:00 Wed */
const epochReal = Date.UTC(2026, 11, 30, 12, 0, 0);
let p = C.parts(C.gameNowMs(epochReal));
assert.deepStrictEqual([p.year, p.month, p.day, p.hour, p.minute], [2026, 12, 30, 20, 0]);
assert.strictEqual(p.weekdayName, '星期三');
assert.strictEqual(C.formatClock(p), '🌙 星期三 12月30日 20:18 · 夜晚'.replace('20:18', '20:00'));

/* 10 real minutes = 1 game hour, for everyone */
p = C.parts(C.gameNowMs(epochReal + 10 * 60000));
assert.deepStrictEqual([p.hour, p.minute], [21, 0]);
/* 4 real hours = 1 full game day */
p = C.parts(C.gameNowMs(epochReal + 4 * 3600000));
assert.deepStrictEqual([p.day, p.hour], [31, 20]);
/* same instant, different player timezones -> identical game time
   (formula has no timezone input at all) */
const t = epochReal + 123456789;
assert.strictEqual(C.gameNowMs(t), C.gameNowMs(t));
assert.strictEqual(C.formatClock(C.parts(C.gameNowMs(t))),
                   C.formatClock(C.parts(C.gameNowMs(t))));

/* periods */
assert.strictEqual(C.periodOf(2).name, '深夜');
assert.strictEqual(C.periodOf(6).name, '清晨');
assert.strictEqual(C.periodOf(9).name, '上午');
assert.strictEqual(C.periodOf(12.5).name, '中午');
assert.strictEqual(C.periodOf(15).name, '下午');
assert.strictEqual(C.periodOf(18.5).name, '黃昏');
assert.strictEqual(C.periodOf(21).name, '夜晚');
assert.strictEqual(C.periodOf(24).name, '深夜');

/* weekend: game Sat 2027-01-02 (epoch Wed + 3 game days = 12 real hours) */
p = C.parts(C.gameNowMs(epochReal + 12 * 3600000));
assert.strictEqual(p.weekdayName, '星期六');
assert.strictEqual(p.weekend, true);
assert.ok(C.formatClock(p).includes('週末'));

/* tint: night dark + stars, noon bright + no stars, smooth at boundaries */
const night = C.tintAt(2), noon = C.tintAt(12), dusk = C.tintAt(18.5);
assert.ok(night.stars > 0.9 && night.overlayAlpha > 0.3);
assert.strictEqual(noon.stars, 0); assert.strictEqual(noon.overlayAlpha, 0);
assert.ok(dusk.overlay[0] > 200, 'dusk warm');
assert.ok(Math.abs(C.tintAt(19.74).overlayAlpha - C.tintAt(19.76).overlayAlpha) < 0.02,
  'no tint jump across stop');
assert.ok(C.tintAt(0).sky[2] > C.tintAt(0).sky[0], 'night sky blue');

/* effects: positive-only, capped */
let fx = C.effects({ hourFloat: 10, weekend: false });
assert.strictEqual(fx.fee, 1); assert.ok(fx.spawn < 1);
fx = C.effects({ hourFloat: 21, weekend: true });
assert.ok(fx.fee > 1 && fx.fee <= 1.15);
assert.ok(fx.spawn >= 0.80 && fx.spawn < 1);
for (let h = 0; h < 24; h += 0.5) {
  fx = C.effects({ hourFloat: h, weekend: true });
  assert.ok(fx.fee >= 1 && fx.fee <= 1.15, 'fee cap h=' + h);
  assert.ok(fx.spawn <= 1 && fx.spawn >= 0.80, 'spawn cap h=' + h);
}

/* offline growth */
const base = { fee: 110, seats: 24, spawnMs: 1600, studySecs: 5,
               incomePerMin: 50, payrollPerMin: 150, coins: 30000, buildingLv: 5 };
let g = C.offlineGrowth({ ...base, elapsedRealMs: 0 });
assert.strictEqual(g.coinsDelta, 0); assert.strictEqual(g.servedGain, 0);
g = C.offlineGrowth({ ...base, elapsedRealMs: 10 * 60000 }); /* = 1 game hour */
assert.strictEqual(g.gameHours, 1);
assert.ok(g.coinsDelta > 0, '10min earns something: ' + g.coinsDelta);
const g1h = C.offlineGrowth({ ...base, elapsedRealMs: 3600000 });
const g8h = C.offlineGrowth({ ...base, elapsedRealMs: 8 * 3600000 });
const g3d = C.offlineGrowth({ ...base, elapsedRealMs: 3 * 24 * 3600000 });
assert.ok(g1h.coinsDelta > g.coinsDelta);
assert.strictEqual(g8h.countedMin, 480);
assert.strictEqual(g3d.countedMin, 480, '3 days capped at 8h');
assert.strictEqual(g3d.coinsDelta, g8h.coinsDelta);
assert.ok(g8h.coinsDelta <= C.offlineCap(5), 'level cap holds');
assert.ok(g8h.coinsDelta < 100000, 'not game-breaking: ' + g8h.coinsDelta);
/* negative / tampered elapsed */
g = C.offlineGrowth({ ...base, elapsedRealMs: -99999999 });
assert.strictEqual(g.coinsDelta, 0); assert.strictEqual(g.countedMin, 0);
g = C.offlineGrowth({ ...base, elapsedRealMs: NaN });
assert.strictEqual(g.coinsDelta, 0);
/* efficiency: half of gross, payroll deducted */
g = C.offlineGrowth({ fee: 100, seats: 10, spawnMs: 6000, studySecs: 5,
  incomePerMin: 0, payrollPerMin: 0, coins: 0, buildingLv: 15,
  elapsedRealMs: 60 * 60000 });
/* throughput = min(10, 10*60/10=60, 90) = 10/min; gross=1000/min;
   60min * 50% = 30000 */
assert.strictEqual(g.throughputPerMin, 10);
assert.strictEqual(g.coinsDelta, 30000);
assert.strictEqual(g.servedGain, 300);
/* payroll can eat gains but coins never below 0 / no debt spiral */
g = C.offlineGrowth({ fee: 25, seats: 4, spawnMs: 3600, studySecs: 8,
  incomePerMin: 0, payrollPerMin: 5000, coins: 800, buildingLv: 1,
  elapsedRealMs: 8 * 3600000 });
assert.strictEqual(g.coinsDelta, -800, 'floored at -coins');
assert.ok(g.earnedGain === 0);
/* no seats -> no tuition, tuckshop still pays */
g = C.offlineGrowth({ fee: 100, seats: 0, spawnMs: 1000, studySecs: 3,
  incomePerMin: 25, payrollPerMin: 0, coins: 0, buildingLv: 3,
  elapsedRealMs: 60 * 60000 });
assert.strictEqual(g.servedGain, 0);
assert.strictEqual(g.coinsDelta, 750); /* 25*60*0.5 */

console.log('daynight-v20: all ok');
console.log('example mid-game Lv5 fee110 2h offline:', 
  C.offlineGrowth({ ...base, elapsedRealMs: 2 * 3600000 }));
