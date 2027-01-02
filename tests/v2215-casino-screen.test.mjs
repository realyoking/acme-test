// v0.22.15 staging: handteacher6 "Don't put the casino game in shop" +
// "Make more game in the casino" — Casino is its own independent screen
// with 4 mini-games (roulette/slots/dice/coin), all EV<1, odds on screen.
import fs from 'node:fs'; import assert from 'node:assert';
const root = new URL('../', import.meta.url);
const html = fs.readFileSync(new URL('index.html', root), 'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('version.json', root), 'utf8')).version, '0.22.21');
assert.ok(html.includes("window.ACME_VERSION='0.22.113'"));
// big sticker button kept, opens casino screen not shop
assert.ok(html.includes('<button id="tyCasinoBtn" type="button" aria-label="開幸運輪盤 Casino">'), 'sticker button kept');
assert.ok(html.includes("getElementById('tyCasinoBtn').addEventListener('click',openCasino)"), 'button -> openCasino');
// casino NOT inside shop page (or anywhere in the 校簿 book)
const book = html.slice(html.indexOf('id="tyBookTab"'), html.indexOf('id="actCombo"'));
assert.ok(!book.includes('casino'), 'no casino inside 校簿/shop');
assert.ok(!html.includes('id="casinoBox"'), 'old in-shop box gone');
assert.ok(!html.includes('casino-flash'), 'old shop scroll/flash gone');
// independent screen with close + backdrop + coins + shared bets
assert.ok(html.includes('<div class="act-overlay" id="casinoScreen" role="dialog" aria-modal="true" aria-label="Casino"'), 'casino screen');
assert.ok(html.includes('id="casinoClose"') && html.includes('id="casinoCoins"') && html.includes('id="casinoBetBtns"'), 'close/coins/bets');
assert.ok(html.includes('獨立畫面，唔喺商店入面'), 'labelled independent');
assert.ok(html.includes("if(e.target===this)closeCasino()"), 'backdrop closes');
// four games, tabs + panels + odds text
for (const g of ['roulette','slots','dice','coin']) {
  assert.ok(html.includes(`data-casino-game="${g}"`), 'tab ' + g);
  assert.ok(html.includes(`id="casinoGame-${g}"`), 'panel ' + g);
}
for (const t of ['幸運輪盤','老虎機','骰仔大細','擲公字','開 7 莊家通殺','估中 ×2.1','估中 ×1.9','任何一對 ×0.7'])
  assert.ok(html.includes(t), 'odds/label: ' + t);
for (const fn of ['casinoSpin','casinoSlots','casinoDice','casinoCoin','casinoSettle','openCasino','closeCasino','renderCasino'])
  assert.ok(html.includes('function ' + fn), 'fn ' + fn);
assert.ok(html.includes('CASINO_BETS=[100,500,2000,10000,50000]'), 'bet range kept');
// EV checks: roulette / slots / dice / coin all < 1
const rows = [...html.match(/CASINO_TABLE=\[(.+?)\];/)[1].matchAll(/\[([\d.]+),([\d.]+),/g)].map(x => [+x[1], +x[2]]);
const evR = rows.reduce((a, r) => a + r[0] * r[1] / 100, 0);
assert.ok(evR < 1 && evR > 0.8, 'roulette EV ' + evR);
const syms = [...html.match(/SLOT_SYMBOLS=\[(.+?)\];/)[1].matchAll(/\['(.+?)',([\d.]+),([\d.]+)\]/g)]
  .map(x => ({ s: x[1], w: +x[2] / 100, pay: +x[3] }));
assert.equal(syms.reduce((a, s) => a + s.w, 0), 1, 'slot weights sum 1');
const pair = +html.match(/SLOT_PAIR_MULT=([\d.]+)/)[1];
let evS = 0;
for (const a of syms) for (const b of syms) for (const c of syms) {
  const m = (a.s === b.s && b.s === c.s) ? a.pay : (a.s === b.s || b.s === c.s || a.s === c.s) ? pair : 0;
  evS += a.w * b.w * c.w * m;
}
assert.ok(evS < 1 && evS > 0.8, 'slots EV ' + evS);
const diceMult = +html.match(/DICE_MULT=([\d.]+)/)[1];
assert.ok(15 / 36 * diceMult < 1, 'dice EV ' + (15 / 36 * diceMult));
const coinMult = +html.match(/COIN_MULT=([\d.]+)/)[1];
assert.ok(0.5 * coinMult < 1, 'coin EV ' + (0.5 * coinMult));
// modal queue waits while casino open
assert.ok((html.match(/casinoScreen'\)\.classList\.contains\('show'\)/g) || []).length >= 2, 'events wait for casino');
console.log(`v2215-casino-screen ok EV roulette=${evR.toFixed(3)} slots=${evS.toFixed(3)} dice=${(15/36*diceMult).toFixed(3)} coin=${(0.5*coinMult).toFixed(3)}`);
