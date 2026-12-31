import { createRequire } from 'node:module';
import assert from 'node:assert';
const require = createRequire(import.meta.url);
const S = require('../school.js');

assert.equal(S.SCHOOL_NAME, '唐子深紀念書院');
assert.equal(S.CLASSMATES[0].name, '唐子森'); // 森 for the person, 深 for the school

// old save without school loads fine
let ty = { coins: 5000, earned: 0 };
S.normalize(ty);
assert.equal(ty.school.plots.length, 6);
assert.ok(ty.school.plots.every(p => p === null));
assert.deepEqual(S.bonuses(ty), {
  libraryLv: 0, playgroundLv: 0, tuckshopLv: 0,
  feeMult: 1, spawnMult: 1, studyMult: 1, incomePerMin: 0
});

// build prices
assert.equal(S.costFor('tuckshop', 0), 500);
assert.equal(S.costFor('playground', 0), 600);
assert.equal(S.costFor('library', 0), 800);
let r = S.buildOn(ty, 0, 'library');
assert.ok(r.ok); assert.equal(ty.coins, 4200);
assert.equal(S.buildOn(ty, 0, 'playground').ok, false); // occupied
assert.ok(Math.abs(S.bonuses(ty).feeMult - 1.04) < 1e-9);

// upgrade to MAX, then no further
for (let i = 0; i < 4; i++) { ty.coins += 10000; assert.ok(S.upgrade(ty, 0).ok); }
assert.equal(ty.school.plots[0].lv, 5);
assert.equal(S.upgrade(ty, 0).reason, 'max');
assert.ok(Math.abs(S.bonuses(ty).feeMult - 1.20) < 1e-9);

// demolish = full refund of everything spent
const spent = ty.school.plots[0].spent;
assert.equal(spent, S.totalCostTo('library', 5));
const before = ty.coins;
r = S.demolish(ty, 0);
assert.ok(r.ok); assert.equal(r.refund, spent);
assert.equal(ty.coins, before + spent);
assert.equal(ty.school.plots[0], null);
assert.equal(S.bonuses(ty).feeMult, 1);

// move + swap
ty.coins = 10000;
S.buildOn(ty, 1, 'playground');
S.buildOn(ty, 2, 'tuckshop');
assert.ok(S.move(ty, 1, 4).ok);
assert.equal(ty.school.plots[4].type, 'playground');
assert.equal(ty.school.plots[1], null);
assert.ok(S.move(ty, 4, 2).swapped);
assert.equal(ty.school.plots[2].type, 'playground');
assert.equal(ty.school.plots[4].type, 'tuckshop');

// effects: playground spawn/study, tuckshop income
const b = S.bonuses(ty);
assert.ok(Math.abs(b.spawnMult - 0.95) < 1e-9);
assert.ok(Math.abs(b.studyMult - 0.96) < 1e-9);
assert.equal(b.incomePerMin, 25);

// not enough coins
ty.coins = 100;
assert.equal(S.buildOn(ty, 0, 'library').reason, 'coins');
assert.equal(ty.coins, 100);

// corrupt save self-heals
ty = { coins: 0, school: { plots: [{ type: 'nope', lv: 9 }, { type: 'library', lv: 99 }] } };
S.normalize(ty);
assert.equal(ty.school.plots[0], null);
assert.equal(ty.school.plots[1].lv, 5);
assert.equal(ty.school.plots.length, 6);

console.log('school.test.mjs OK');
