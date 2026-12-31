// v0.16.0 active gameplay logic tests
import fs from 'node:fs';
import assert from 'node:assert';

const src = fs.readFileSync(new URL('../active-core.js', import.meta.url), 'utf8');
eval(src);
const A = globalThis.AcmeActive;
assert.ok(A, 'AcmeActive exported');

/* Question bank: >=60, valid shape, unique options, all subjects/difficulties */
assert.ok(A.BANK.length >= 60, 'bank >= 60, got ' + A.BANK.length);
const subjects = new Set(), diffs = new Set();
A.BANK.forEach((q, i) => {
  assert.strictEqual(q.length, 7, 'row ' + i + ' shape');
  assert.ok([1, 2, 3].includes(q[1]), 'row ' + i + ' difficulty');
  assert.ok(q[2].length > 2, 'row ' + i + ' question text');
  const opts = q.slice(3);
  assert.strictEqual(new Set(opts).size, 4, 'row ' + i + ' unique options: ' + q[2]);
  subjects.add(q[0]); diffs.add(q[1]);
});
assert.deepStrictEqual([...subjects].sort(), ['中文', '數學', '英文', '科學'].sort());
assert.deepStrictEqual([...diffs].sort(), [1, 2, 3]);
/* spot-check known answers */
const find = (frag) => A.BANK.find((q) => q[2].includes(frag));
assert.strictEqual(find('7 × 8')[3], '56');
assert.strictEqual(find('12 ÷ 3')[3], '8');
assert.strictEqual(find('化學式')[3], 'H₂O');
assert.strictEqual(find('守株待兔')[3], '唔努力等運到');

/* Combo multipliers at streak thresholds */
assert.strictEqual(A.comboMult(1), 1);
assert.strictEqual(A.comboMult(2), 1);
assert.strictEqual(A.comboMult(3), 1.5);
assert.strictEqual(A.comboMult(5), 1.5);
assert.strictEqual(A.comboMult(6), 2);
assert.strictEqual(A.comboMult(9), 2);
assert.strictEqual(A.comboMult(10), 3);
assert.strictEqual(A.comboMult(25), 3);

/* Answer reward: early game meaningful ($15-40 base zone), scales up */
const early = A.answerReward(1, 25, 1, 1);
assert.ok(early >= 15 && early <= 45, 'early reward ' + early);
assert.ok(A.answerReward(1, 25, 1, 3) > early, 'combo pays more');
assert.ok(A.answerReward(5, 80, 2, 1) > early, 'building/fee scale');
assert.ok(A.answerReward(15, 300, 3, 10) > A.answerReward(15, 300, 3, 1) * 2.5,
  'max combo ~3x');

/* Difficulty gating by building level */
assert.strictEqual(A.maxDifficulty(1), 1);
assert.strictEqual(A.maxDifficulty(3), 2);
assert.strictEqual(A.maxDifficulty(6), 3);
for (let i = 0; i < 200; i++) {
  const q = A.pickQuestion(1, -1);
  assert.strictEqual(q.difficulty, 1, 'Lv1 only diff1');
  assert.strictEqual(q.options.length, 4);
  assert.ok(q.options.includes(q.answer));
}
/* no back-to-back repeat */
let last = -1;
for (let i = 0; i < 200; i++) {
  const q = A.pickQuestion(15, last);
  assert.notStrictEqual(q.index, last, 'no repeat');
  last = q.index;
}

/* Marking papers: statement truth matches isRight, verified by evaluating */
for (let i = 0; i < 500; i++) {
  const p = A.makePaper();
  const m = p.text.match(/^(\d+) ([×+−÷]) (\d+) = (-?\d+)$/);
  assert.ok(m, 'paper format: ' + p.text);
  const a = +m[1], b = +m[3], shown = +m[4];
  const truth = { '×': a * b, '+': a + b, '−': a - b, '÷': a / b }[m[2]];
  assert.strictEqual(truth, p.correctAnswer, 'correctAnswer ' + p.text);
  assert.strictEqual(shown === truth, p.isRight, 'isRight ' + p.text);
}
/* marking scoring */
assert.strictEqual(A.markingCoinPerCorrect(1), 8);
assert.ok(A.markingCoinPerCorrect(10) > A.markingCoinPerCorrect(1));
let r = A.markingBonus(10, 10);
assert.strictEqual(r.accuracy, 1);
assert.strictEqual(r.bonus, 40);
assert.strictEqual(r.repBump, 0.03);
r = A.markingBonus(4, 2);
assert.strictEqual(r.bonus, 4);
assert.strictEqual(r.repBump, 0);
r = A.markingBonus(0, 0);
assert.strictEqual(r.bonus, 0);

/* Golden + hand interval */
assert.ok(A.goldenReward(1, 25) >= 150, 'golden early ' + A.goldenReward(1, 25));
assert.ok(A.goldenReward(10, 200) > A.goldenReward(1, 25));
assert.strictEqual(A.handIntervalMs(0), 12000);
assert.strictEqual(A.handIntervalMs(5), 9000);
assert.strictEqual(A.handIntervalMs(50), 6000);

console.log('ACTIVE v0.16 ALL PASS — bank=' + A.BANK.length +
  ' earlyReward=$' + early + ' goldenLv1=$' + A.goldenReward(1, 25));
