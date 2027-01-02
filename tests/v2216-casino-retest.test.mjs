// v0.22.16 staging: dih v0.22.15 retest — slots/dice/coin showed no result
// until tab switch/reopen, roulette never named its segment, suspected
// double settlement (5 bets -> 6 games), Casino close was a blank circle
// (global button{color:#fff} + white bg made the SVG X white-on-white).
import fs from 'node:fs'; import assert from 'node:assert'; import vm from 'node:vm';
const root = new URL('../', import.meta.url);
const html = fs.readFileSync(new URL('index.html', root), 'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('version.json', root), 'utf8')).version, '0.22.21');
assert.ok(html.includes("window.ACME_VERSION='0.22.120'"));
const versions = JSON.parse(fs.readFileSync(new URL('versions.json', root), 'utf8')).versions;
assert.equal(versions[0].version, '0.22.120'); assert.equal(versions[0].path, './');
assert.ok(versions.some(v => v.version === '0.22.15' && v.path === 'versions/v0.22.15/'), 'v0.22.15 snapshot listed');
assert.ok(html.includes("{version:'0.22.15',label:'v0.22.15（測試版）',path:'versions/v0.22.15/'}"), 'fallback lists snapshot');
// close icon: explicit dark-red colour + stroke, never white-on-white
assert.ok(/#casinoClose\{[^}]*color:#a61e1e/.test(html), 'close button colour');
assert.ok(html.includes('id="casinoClose"') && html.includes('stroke="#a61e1e"'), 'close SVG stroke');
// result pill above each play/choice button, stats near the top
for (const [msg, btn] of [['casinoMsg','casinoPlayRoulette'],['slotMsg','casinoPlaySlots'],['diceMsg','data-dice'],['coinMsg','data-coin']])
  assert.ok(html.indexOf(`id="${msg}"`) < html.indexOf(btn), msg + ' above button');
assert.ok(html.indexOf('id="casinoStats"') < html.indexOf('id="casinoBetBtns"'), 'stats visible up top');
assert.equal((html.match(/id="casinoStats"/g) || []).length, 1, 'one stats element');
assert.ok(html.includes('.casino-msg.win') && html.includes('.casino-msg.lose'), 'win/lose pill colours');
assert.ok(html.includes('@keyframes casinoShake') && html.includes('@keyframes casinoPop'), 'animation keyframes');
assert.ok(html.includes('停喺 ×'), 'roulette names its segment');
// guards present in source
for (const t of ['casinoBusy','casinoRound','casinoStart','casinoAnimate','casinoShowResult','renderCasinoStats',
                 'if(casinoBusy)return','round!==casinoRound','el.disabled=b','btn.disabled=casinoBusy'])
  assert.ok(html.includes(t), 'guard: ' + t);

// ---- functional: run the real casino block with a DOM stub + fake timers ----
const seg = html.slice(html.indexOf('var CASINO_BETS'), html.indexOf('function floorLabel'));
const els = {};
const mkEl = () => ({ textContent:'', className:'', disabled:false, offsetWidth:10, children:[],
  classList:{ _s:new Set(), add(c){this._s.add(c)}, remove(c){this._s.delete(c)},
    toggle(c,on){on?this._s.add(c):this._s.delete(c)}, contains(c){return this._s.has(c)} },
  appendChild(c){this.children.push(c)}, addEventListener(){}, setAttribute(){}, style:{} });
let timers = [];
const sandbox = {
  ty: { coins: 100000, casinoSpins: 0, casinoNet: 0 },
  showToast(){}, renderTy(){}, saveTy(){},
  document: { getElementById: id => (els[id] ??= mkEl()),
              querySelectorAll: () => [], createElement: () => mkEl() },
  setInterval: () => 1, clearInterval(){},
  setTimeout: fn => { timers.push(fn); return timers.length; },
  Math, console,
};
vm.createContext(sandbox);
vm.runInContext(seg, sandbox);
const flush = () => { const t = timers; timers = []; t.forEach(fn => fn()); };
// roulette: double-tap during animation settles exactly once, names segment
assert.ok(sandbox.casinoSpin(100), 'first spin starts');
assert.equal(sandbox.casinoSpin(100), null, 'double-tap blocked while busy');
assert.equal(sandbox.casinoSlots(100), null, 'other game blocked while busy (tab-switch re-entry)');
assert.equal(els.casinoMsg.textContent, '轉緊…', 'immediate spinning feedback');
flush();
assert.equal(sandbox.ty.casinoSpins, 1, 'exactly one settlement');
assert.match(els.casinoMsg.textContent, /停喺 ×[\d.]+ 格/, 'segment named: ' + els.casinoMsg.textContent);
assert.match(els.casinoStats.textContent, /已玩 1 局/, 'stats updated immediately');
assert.equal(els.casinoCoins.textContent, sandbox.ty.coins, 'coins updated immediately');
// slots / dice / coin: same once-only + immediate result
for (const [fn, msg] of [[() => sandbox.casinoSlots(100), 'slotMsg'],
                         [() => sandbox.casinoDice(100, 'big'), 'diceMsg'],
                         [() => sandbox.casinoCoin(100, 'heads'), 'coinMsg']]) {
  const before = sandbox.ty.casinoSpins;
  assert.ok(fn()); assert.equal(fn(), null, 're-entry blocked');
  flush();
  assert.equal(sandbox.ty.casinoSpins, before + 1, 'one settle per play');
  assert.ok(els[msg].textContent.length > 3 && !els[msg].textContent.includes('轉緊'), msg + ': ' + els[msg].textContent);
}
assert.match(els.diceMsg.textContent, /總和 \d+/, 'dice sum shown');
assert.match(els.coinMsg.textContent, /開[公字]/, 'coin side shown');
// insufficient funds: no settle, not stuck busy
sandbox.ty.coins = 50;
assert.equal(sandbox.casinoSpin(100), null);
assert.ok(sandbox.casinoSpin(50), 'busy released after refusal'); flush();
console.log('v2216-casino-retest ok spins=' + sandbox.ty.casinoSpins + ' roulette="' + els.casinoMsg.textContent + '"');
