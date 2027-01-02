// v0.22.52 staging: preview dialogue auto-close (dih v0.22.46 retest:
// last line did NOT auto-close, still had to tap 「返去設定」).
// Root cause: line.end set waitingChoice=true, swallowing dlg taps.
// Fix: preview/jump pass {autoEnd:true} — no end button, one final tap
// on the end line closes and reopens settings. Normal dialogue keeps
// its green end button.
import fs from 'node:fs'; import assert from 'node:assert'; import vm from 'node:vm';
const root = new URL('../', import.meta.url);
const html = fs.readFileSync(new URL('index.html', root), 'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('version.json', root), 'utf8')).version, '0.22.106');
assert.ok(html.includes("window.ACME_VERSION='0.22.106'"));
assert.ok(html.includes('v0.22.106 切換'), 'settings version pill');
const versions = JSON.parse(fs.readFileSync(new URL('versions.json', root), 'utf8')).versions;
assert.equal(versions[0].version, '0.22.106'); assert.equal(versions[0].path, './');
assert.ok(versions.some(v => v.version === '0.22.47' && v.path === 'versions/v0.22.47/'), 'v0.22.47 snapshot listed');
assert.ok(html.includes("{version:'0.22.47',label:'v0.22.47（測試版）',path:'versions/v0.22.47/'}"), 'fallback lists snapshot');
for (const t of ['{autoEnd:true}', 'dlgAutoEnd&&dlgAtEnd', 'function finishDialogue()',
  '撳一下返去設定'])
  assert.ok(html.includes(t), 'auto-end wiring: ' + t);
assert.equal((html.match(/\{autoEnd:true\}/g) || []).length, 2, 'preview + jump opt in');
const wn = html.slice(html.indexOf('window.ACME_WHATS_NEW='), html.indexOf('window.acmeWhatsNewKey'));
for (const needle of ['自動關閉', '自動返去設定', '升學抉擇', '$850,000', '劇情進度'])
  assert.ok(wn.includes(needle), 'whats-new: ' + needle);

// --- run the REAL dialogue engine with a fake DOM, simulate final tap ---
const seg = html.slice(html.indexOf("  var dlg=document.getElementById('dialogue')"),
  html.indexOf('  /* ---------- tycoon v2'));
assert.ok(seg.includes('startDialogue') && seg.includes('finishDialogue'), 'engine segment');
function fakeEl() {
  const el = { children: [], style: {}, attrs: {}, listeners: {},
    textContent: '', className: '', childNodes: [{ textContent: '撳一下繼續 ' }],
    classList: { _s: new Set(),
      add(...c) { c.forEach(x => this._s.add(x)); },
      remove(...c) { c.forEach(x => this._s.delete(x)); },
      toggle(c, on) { on ? this._s.add(c) : this._s.delete(c); },
      contains(c) { return this._s.has(c); } },
    setAttribute(k, v) { this.attrs[k] = v; },
    getAttribute(k) { return this.attrs[k] ?? null; },
    removeAttribute(k) { delete this.attrs[k]; },
    addEventListener(k, fn) { this.listeners[k] = fn; },
    appendChild(c) { this.children.push(c); return c; } };
  Object.defineProperty(el, 'innerHTML', {
    get() { return ''; }, set(v) { if (v === '') el.children = []; } });
  return el;
}
function harness() {
  const els = {}; const calls = { end: 0, tycoon: 0 };
  const sb = {
    document: {
      getElementById: id => els[id] ??= fakeEl(),
      querySelector: () => els['.dlg-box'] ??= fakeEl(),
      createElement: () => fakeEl(),
    },
    CHARS: { student: { name: '主角', img: 'x.webp' } },
    SCRIPT: [{ who: 'student', text: '開場', end: true }],
    startTycoon() { calls.tycoon++; },
    maybeScheduleStreetUnlock() {},
    setInterval, clearInterval, setTimeout, Date,
  };
  vm.createContext(sb); vm.runInContext(seg, sb);
  const dlg = els['dialogue'];
  return { sb, els, calls, run: c => vm.runInContext(c, sb),
    tap: () => dlg.listeners.click(),
    choices: () => els['dlgChoices'].children,
    hint: () => els['dlgNext'].childNodes[0].textContent,
    shown: () => dlg.classList.contains('show') };
}
const script = `[{who:'student',text:'第一句'},
  {who:'student',text:'最後一句，總結收尾！',end:true}]`;
// preview mode: no end button on last line, ONE final tap auto-returns
{
  const h = harness();
  h.sb.__end = () => h.calls.end++;
  h.run(`startDialogue(${script},'返去設定（預覽，唔計已睇）',__end,{autoEnd:true})`);
  assert.equal(h.shown(), true, 'dialogue shown');
  h.tap(); /* complete typing line 1 */
  assert.equal(h.calls.end, 0);
  h.tap(); /* advance to last line */
  assert.equal(h.els['dlgName'].textContent, '主角');
  assert.deepEqual(h.choices(), [], 'NO 返去設定 button in preview');
  assert.ok(h.hint().includes('返去設定'), 'hint says tap returns to settings');
  h.tap(); /* THE final tap dih reported missing */
  assert.equal(h.shown(), false, 'auto-closed on final tap');
  assert.equal(h.calls.end, 1, 'endAction ran once (reopen settings)');
  h.tap();
  assert.equal(h.calls.end, 1, 'extra tap does not re-fire endAction');
}
// normal story mode unchanged: end button required, dlg tap does nothing
{
  const h = harness();
  h.sb.__end = () => h.calls.end++;
  h.run(`startDialogue(${script},'返去經營',__end)`);
  h.tap(); h.tap(); /* to last line */
  assert.equal(h.choices().length, 1, 'normal dialogue keeps end button');
  assert.equal(h.choices()[0].textContent, '返去經營');
  h.tap(); /* complete typing */
  h.tap(); /* swallowed by waitingChoice */
  assert.equal(h.shown(), true, 'still open until button');
  assert.equal(h.calls.end, 0);
  h.choices()[0].listeners.click({ stopPropagation() {} });
  assert.equal(h.shown(), false); assert.equal(h.calls.end, 1);
}
// choice line in preview still blocks tap-through, then end auto-closes
{
  const h = harness();
  h.sb.__end = () => h.calls.end++;
  h.run(`startDialogue([{who:'student',text:'揀啦',choices:[
      {label:'陪佢揭',reply:[{who:'student',text:'揭曉！'}]}]},
    {who:'student',text:'最後一句',end:true}],
    '返去設定（預覽，唔計已睇）',__end,{autoEnd:true})`);
  h.tap(); h.tap();
  assert.equal(h.shown(), true, 'choice cannot be tap-skipped');
  assert.equal(h.choices().length, 1);
  h.choices()[0].listeners.click({ stopPropagation() {} }); /* reply line */
  h.tap(); h.tap(); /* complete + advance to end line */
  assert.deepEqual(h.choices(), [], 'no end button after choice path');
  h.tap();
  assert.equal(h.shown(), false); assert.equal(h.calls.end, 1);
}
console.log('v2248 preview auto-end ok');
