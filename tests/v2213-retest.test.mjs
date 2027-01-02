// v0.22.14 staging: dih retest minor fixes — REAL simulation.
// 1) combo pill initializes from saved combo on load (no answer needed),
//    and re-syncs on cloud applySave / freshSave.
// 2) version switcher chevron is inline SVG, no \u25be tofu glyph in pill.
import fs from 'node:fs'; import vm from 'node:vm'; import assert from 'node:assert';
const root = new URL('../', import.meta.url);
const html = fs.readFileSync(new URL('index.html', root), 'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('version.json', root), 'utf8')).version, '0.22.21');
assert.ok(html.includes("window.ACME_VERSION='0.22.120'"));
const pill = html.match(/<span class="gfx-pill">v0\.22\.21 [\s\S]*?<\/span>/);
assert.ok(pill, 'version pill present');
assert.ok(pill[0].includes('<svg'), 'chevron is SVG');
assert.ok(!pill[0].includes('\u25be'), 'no tofu glyph in version pill');
assert.ok(html.includes('initialize pill from saved combo on load'), 'init call present');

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
// reload with a saved combo of 5: pill must show it immediately on boot,
// before any correct answer / renderTy trigger.
const storage = { 'acme-tycoon': JSON.stringify({ actStreak: 5, coins: 100, earned: 600 }) };
let g = boot(storage);
assert.equal(g.document.getElementById('actStreak').textContent, '5', 'pill shows saved 連對 5 on load');
assert.ok(g.document.getElementById('actCombo').classList.contains('show'), 'pill visible on load');
assert.ok(g.document.getElementById('actMult').textContent.includes('×'), 'mult rendered on load');
// cloud save applied after boot (login) with a different streak: re-sync.
const cloud = g.sandbox.AcmeGame.getSave(); cloud.actStreak = 7; cloud.coins = 200;
g.sandbox.AcmeGame.applySave(cloud);
assert.equal(g.document.getElementById('actStreak').textContent, '7', 'pill re-syncs on applySave');
assert.ok(g.document.getElementById('actCombo').classList.contains('show'), 'pill visible after applySave');
console.log('v2213-retest ok (combo init on load=5, applySave=7, SVG chevron)');
process.exit(0);
