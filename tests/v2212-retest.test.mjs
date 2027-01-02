// v0.22.12 staging: dih retest fixes — REAL simulation, not string greps.
// 1) quiz combo: simulate 3 correct hand-raise answers AND 3 correct
//    隨堂小測 answers in a DOM stub running the actual inline script;
//    pill must show 連對 1->2->3, and streak must survive a "reload"
//    (fresh VM, same localStorage).
// 2) Billy nerf numbers + playerHp. 3) no ✕ glyph in close buttons.
import fs from 'node:fs'; import vm from 'node:vm'; import assert from 'node:assert';
const root = new URL('../', import.meta.url);
const html = fs.readFileSync(new URL('index.html', root), 'utf8');
const boss = fs.readFileSync(new URL('boss3d.js', root), 'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('version.json', root), 'utf8')).version, '0.22.21');
assert.ok(html.includes("window.ACME_VERSION='0.22.123'"));
// Billy: starter pencil (dmg14) vs 420HP = 30 hits; throw 8 vs player 150HP
assert.ok(html.includes('playerHp:150,hp:420,throwDmg:8,rageDmg:12,moveSpeed:3.2,rageSpeed:4.4,throwMs:2100,rageThrowMs:1500'), 'billy nerfed');
assert.ok(boss.includes('hp: 420, throwDmg: 8'), 'boss3d default billy matches');
assert.ok(boss.includes('hp: bossCfg.playerHp || 100'), 'playerHp wired');
// close buttons: SVG X, no tofu glyph anywhere
assert.ok(!html.includes('✕'), 'no ✕ glyph left');
assert.ok((html.match(/<svg viewBox="0 0 24 24"/g) || []).length >= 12, 'svg close icons');
// defeat transition delay
assert.ok(html.includes('no boss/dialogue overlap on defeat'), 'defeat delay');

class El {
  constructor(tag = 'div', id = '') {
    this.tagName = tag.toUpperCase(); this.id = id; this.children = []; this._cls = new Set();
    this.style = new Proxy({}, { get: (t, k) => k in t ? t[k] : '', set: (t, k, v) => { t[k] = v; return true; } });
    this.dataset = {}; this._listeners = {}; this._text = ''; this._html = ''; this.disabled = false; this.value = '';
    const self = this;
    this.classList = { add: (...c) => c.forEach(x => self._cls.add(x)),
      remove: (...c) => c.forEach(x => self._cls.delete(x)),
      toggle: (c, f) => { if (f === undefined) f = !self._cls.has(c); f ? self._cls.add(c) : self._cls.delete(c); return f; },
      contains: c => self._cls.has(c) };
  }
  get className() { return [...this._cls].join(' '); }
  set className(v) { this._cls = new Set(String(v).split(/\s+/).filter(Boolean)); }
  get textContent() { return this._text; } set textContent(v) { this._text = String(v); }
  get innerHTML() { return this._html; }
  set innerHTML(v) { this._html = String(v); this.children = [];
    for (const m of this._html.matchAll(/<button([^>]*)>([\s\S]*?)<\/button>/g)) {
      const b = new El('button'); const da = m[1].match(/data-a="([^"]*)"/); if (da) b._dataA = da[1];
      const cl = m[1].match(/class="([^"]*)"/); if (cl) b.className = cl[1];
      b._text = m[2].replace(/<[^>]+>/g, ''); this.children.push(b); } }
  setAttribute(k, v) { this['_attr_' + k] = v; }
  getAttribute(k) { return k === 'data-a' ? this._dataA : (this['_attr_' + k] ?? null); }
  addEventListener(t, f) { (this._listeners[t] ??= []).push(f); }
  removeEventListener() {}
  click() { (this._listeners.click || []).forEach(f => f.call(this, { target: this, preventDefault() {} })); }
  appendChild(c) { this.children.push(c); return c; }
  remove() {}
  querySelectorAll(sel) { if (sel === 'button') return this.children.filter(c => c.tagName === 'BUTTON');
    if (sel.startsWith('.')) return this.children.filter(c => c._cls.has(sel.slice(1))); return []; }
  querySelector() { return new El(); }
  getBoundingClientRect() { return { left: 0, top: 0, width: 400, height: 800, right: 400, bottom: 800 }; }
  get offsetWidth() { return 100; }
  focus() {} blur() {}
}

function boot(storage) {
  const byId = new Map(), bySel = new Map(), intervals = [];
  let now = 1700000000000;
  const document = {
    getElementById(id) { if (!byId.has(id)) byId.set(id, new El('div', id)); return byId.get(id); },
    querySelector(sel) { if (!bySel.has(sel)) bySel.set(sel, new El()); return bySel.get(sel); },
    querySelectorAll() { return []; },
    createElement(tag) { return new El(tag); },
    addEventListener() {}, body: new El('body'), head: new El('head'),
    documentElement: new El('html'), fonts: { ready: Promise.resolve() }, hidden: false,
  };
  const sandbox = { console, document,
    localStorage: { getItem: k => storage[k] ?? null, setItem: (k, v) => { storage[k] = String(v); },
      removeItem: k => { delete storage[k]; } },
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    navigator: { userAgent: 'sim', vibrate() {}, language: 'zh-HK' },
    location: { href: 'https://realyoking.github.io/acme-test/', reload() {}, search: '' },
    innerWidth: 390, innerHeight: 844, devicePixelRatio: 2,
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    Image: class { set src(v) { queueMicrotask(() => this.onload && this.onload()); } },
    Audio: class { play() { return Promise.resolve(); } pause() {} },
    performance: { now: () => now % 100000 },
    requestAnimationFrame: f => setTimeout(() => f(now), 16), cancelAnimationFrame: clearTimeout,
    setTimeout, clearTimeout,
    setInterval: (f, ms) => { intervals.push({ f, ms }); return intervals.length; },
    clearInterval: () => {},
    fetch: () => Promise.reject(new Error('no net')),
    URL, Blob: class {}, FileReader: class {},
    Date: class extends Date { static now() { return now; } },
    Math, JSON, Promise,
    CustomEvent: class { constructor(t, o) { this.type = t; Object.assign(this, o); } },
    Event: class { constructor(t) { this.type = t; } },
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
  };
  sandbox.window = sandbox; sandbox.globalThis = sandbox; sandbox.self = sandbox;
  sandbox.addEventListener = () => {}; sandbox.removeEventListener = () => {};
  sandbox.AcmeTycoon = { listStudents: () => [1, 2, 3].map(i =>
      ({ uid: 'u' + i, state: 'study', floor: 0, golden: false, pos: { x: 30 + i * 10, y: 45 } })),
    setHandUp() {}, boostStudent() {}, boostAll: () => 3, clearGolden() {}, setGolden() {},
    showItem() {}, spawnStudent: () => true };
  vm.createContext(sandbox);
  for (const f of ['active-core.js', 'expansion-core.js', 'daynight-core.js', 'school.js'])
    vm.runInContext(fs.readFileSync(new URL(f, root), 'utf8'), sandbox, { filename: f });
  const main = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).pop();
  vm.runInContext(main, sandbox, { filename: 'index-inline.js' });
  return { sandbox, document, intervals, advance: ms => { now += ms; } };
}

const wait = ms => new Promise(r => setTimeout(r, ms));
const storage = {};
let g = boot(storage);
g.document.getElementById('tycoon').classList.add('show');
const combo = () => g.document.getElementById('actCombo');
const streak = () => g.document.getElementById('actStreak').textContent;

// --- hand-raise quiz: 3 correct in a row ---
for (let round = 1; round <= 3; round++) {
  await wait(900); // let previous card clear (650ms timer)
  g.advance(20000);
  g.intervals.filter(x => x.ms === 400).forEach(x => { try { x.f(); } catch (e) {} });
  g.advance(20000);
  g.intervals.filter(x => x.ms === 400).forEach(x => { try { x.f(); } catch (e) {} });
  const bubbles = g.document.getElementById('actBubbles').children;
  assert.ok(bubbles.length, 'hand bubble spawned round ' + round);
  bubbles[bubbles.length - 1].click();
  const qtext = g.document.getElementById('actQuestion').textContent;
  const bank = g.sandbox.AcmeActive.BANK.find(q => q[2] === qtext);
  assert.ok(bank, 'question in bank: ' + qtext);
  const btn = g.document.getElementById('actOpts').children
    .find(o => o.textContent.slice(3) === bank[3]);
  assert.ok(btn, 'correct option button exists');
  btn.click();
  assert.equal(streak(), String(round), 'combo count after correct #' + round);
  assert.ok(combo().classList.contains('show'), 'combo pill visible #' + round);
}
assert.equal(JSON.parse(storage['acme-tycoon']).actStreak, 3, 'streak persisted to save');

// --- reload: streak survives, pill renders from save ---
g = boot(storage);
g.document.getElementById('tycoon').classList.add('show');
g.advance(31000);
g.document.getElementById('tyQuiz').click(); // 隨堂小測 path
const ev = g.document.getElementById('tyEvent');
const ans = ev.innerHTML.includes('12 ÷ 3') ? '8' : ev.innerHTML.includes('全等') ? 'SSS'
  : ev.innerHTML.includes('3²') ? '25' : ev.innerHTML.includes('內錯角') ? '相等'
  : ev.innerHTML.includes('7 × 8') ? '56' : '180°';
const qbtn = ev.querySelectorAll('button').find(b => b._dataA === ans);
assert.ok(qbtn, 'quiz correct button');
qbtn.click();
assert.equal(streak(), '4', 'combo continues 3->4 after reload + 隨堂小測');
assert.ok(combo().classList.contains('show'), 'pill visible after reload quiz');
console.log('v2212-retest ok (combo sim 1->2->3, reload, quiz ->4)');
process.exit(0);
