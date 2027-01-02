// v0.22.21 staging: first-open 「今次改咗咩」 popup (once per version via
// localStorage, 校簿風, changes + retest checklist, dismissible) and one-tap
// bug report button (copies version + device info, no backend).
import fs from 'node:fs'; import assert from 'node:assert'; import vm from 'node:vm';
const root = new URL('../', import.meta.url);
const html = fs.readFileSync(new URL('index.html', root), 'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('version.json', root), 'utf8')).version, '0.22.21');
assert.ok(html.includes("window.ACME_VERSION='0.22.101'"));
assert.ok(html.includes('v0.22.101 切換'), 'settings version pill');
const versions = JSON.parse(fs.readFileSync(new URL('versions.json', root), 'utf8')).versions;
assert.equal(versions[0].version, '0.22.101'); assert.equal(versions[0].path, './');
assert.ok(versions.some(v => v.version === '0.22.18' && v.path === 'versions/v0.22.18/'), 'v0.22.18 snapshot listed');
assert.ok(html.includes("{version:'0.22.18',label:'v0.22.18（測試版）',path:'versions/v0.22.18/'}"), 'fallback lists snapshot');

// --- popup markup + 校簿 styling + wiring ---
for (const id of ['whatsNewPop', 'whatsNewVer', 'whatsNewChanges', 'whatsNewChecklist',
                  'whatsNewClose', 'whatsNewBugBtn', 'bugReportBtn'])
  assert.ok(html.includes(`id="${id}"`), id + ' present');
assert.ok(html.includes('📒 今次改咗咩'), 'popup title');
assert.ok(html.includes('✅ 幫手 retest'), 'retest checklist heading');
assert.ok(/#whatsNewPop\{[^}]*z-index:42/.test(html), 'popup above offline pop');
assert.ok(html.includes('repeating-linear-gradient(180deg,#fff8e6'), 'ruled 校簿 paper');
assert.ok(html.includes('border:2.5px dashed #1c2340'), 'dashed sticker title');
assert.ok(html.includes("localStorage.setItem(window.acmeWhatsNewKey(window.ACME_VERSION),'1')"),
  'dismiss marks this version seen');
assert.ok(html.includes('if(e.target===pop)dismiss()'), 'backdrop dismiss');
assert.ok(html.includes("getElementById('whatsNewClose').addEventListener('click',dismiss)"),
  'close button dismiss');
assert.ok(html.includes("bugBtn.addEventListener('click',window.acmeCopyBugReport)"),
  'settings bug button wired');
assert.ok(html.includes("getElementById('whatsNewBugBtn').addEventListener('click',window.acmeCopyBugReport)"),
  'popup bug button wired');
assert.ok(html.includes('navigator.clipboard.writeText(text)'), 'clipboard copy');
assert.ok(html.includes("document.execCommand('copy')"), 'textarea fallback');
assert.ok(html.includes('navigator.share'), 'share fallback');
assert.ok(!/fetch\([^)]*bug/i.test(html), 'no bug-report backend call');

// --- run the REAL helpers ---
const seg = html.slice(html.indexOf('window.ACME_WHATS_NEW={'),
                       html.indexOf('\n(function(){\n  function toast'));
assert.ok(seg.includes('acmeBugReportText') && seg.includes('acmeShouldShowWhatsNew'), 'extracted helpers');
const sandbox = { window: { ACME_VERSION: '0.22.21' } };
vm.createContext(sandbox); vm.runInContext(seg, sandbox);
const W = sandbox.window;
assert.equal(W.ACME_WHATS_NEW.version, '0.22.21');
assert.ok(W.ACME_WHATS_NEW.changes.length >= 2, 'changes listed');
assert.ok(W.ACME_WHATS_NEW.checklist.length >= 3, 'retest checklist listed');
assert.ok(W.ACME_WHATS_NEW.changes.every(s => typeof s === 'string' && s.length > 5));
assert.equal(W.acmeWhatsNewKey('0.22.21'), 'acmeWhatsNewSeen:0.22.21');

// once per version: unseen -> show; seen -> hide; next build -> show again
const store = new Map();
const storage = { getItem: k => (store.has(k) ? store.get(k) : null),
                  setItem: (k, v) => store.set(k, v) };
assert.equal(W.acmeShouldShowWhatsNew(storage, '0.22.21'), true, 'first open shows');
storage.setItem(W.acmeWhatsNewKey('0.22.21'), '1'); // what dismiss() does
assert.equal(W.acmeShouldShowWhatsNew(storage, '0.22.21'), false, 'second open hidden');
assert.equal(W.acmeShouldShowWhatsNew(storage, '0.22.22'), true, 'next build shows again');
assert.equal(W.acmeShouldShowWhatsNew(null, '0.22.21'), true, 'no storage still shows');
assert.equal(W.acmeShouldShowWhatsNew({ getItem() { throw new Error('blocked'); } }, '0.22.21'),
  true, 'blocked storage still shows');

// bug report text carries version + device info + fill-in line
const text = W.acmeBugReportText({ version: '0.22.21', ua: 'TestPhone Safari',
  screen: '390×844 (dpr 3)', lang: 'zh-HK', time: '2027-01-01T14:15:00.000Z',
  url: 'https://realyoking.github.io/acme-test/' });
for (const s of ['【Acme Empire Bug 回報】', '版本：v0.22.21', '裝置：TestPhone Safari',
                 '螢幕：390×844 (dpr 3)', '語言：zh-HK', 'acme-test', '我遇到嘅問題：'])
  assert.ok(text.includes(s), 'report includes ' + s);
console.log('v2219-whatsnew-bugreport ok');
