// v0.22.39 staging: dih v0.22.37 retest — 設定「劇情進度」left column too
// narrow, label wrapped one CJK char per line. Cause: .settings-row is a
// side-by-side flex row; the long debug value squeezed .k (CJK min-content
// is 1 char). Fix: #storyDebugRow stacks vertically (label full width on
// top, value below left-aligned), settings card scrolls on short screens.
import fs from 'node:fs'; import assert from 'node:assert';
const root = new URL('../', import.meta.url);
const html = fs.readFileSync(new URL('index.html', root), 'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('version.json', root), 'utf8')).version, '0.22.117');
assert.ok(html.includes("window.ACME_VERSION='0.22.117'"));
assert.ok(html.includes('v0.22.117 切換'), 'settings version pill');
const versions = JSON.parse(fs.readFileSync(new URL('versions.json', root), 'utf8')).versions;
assert.equal(versions[0].version, '0.22.117'); assert.equal(versions[0].path, './');
assert.ok(versions.some(v => v.version === '0.22.37' && v.path === 'versions/v0.22.37/'), 'v0.22.37 snapshot listed');
assert.ok(html.includes("{version:'0.22.37',label:'v0.22.37（測試版）',path:'versions/v0.22.37/'}"), 'fallback lists snapshot');
// layout fix
for (const t of ['#storyDebugRow{flex-direction:column;align-items:stretch;gap:6px}',
  '#storyDebugRow .k{flex:none}',
  '#storyDebug{text-align:left;min-width:0;overflow-wrap:anywhere}',
  'max-height:calc(100dvh - 40px);overflow-y:auto',
  '<div class="settings-row" id="storyDebugRow">'])
  assert.ok(html.includes(t), 'layout fix: ' + t);
assert.ok(!html.includes('id="storyDebugRow" style='), 'no inline row style left');
// debug content/wiring untouched
for (const t of ['id="storyDebug"', '劇情進度', '累積收入唔等於現金',
  'function renderStoryDebug()', 'acmeStoryDebugText'])
  assert.ok(html.includes(t), 'debug wiring kept: ' + t);
const wn = html.slice(html.indexOf('window.ACME_WHATS_NEW='), html.indexOf('window.acmeWhatsNewKey'));
for (const needle of ['劇情進度', '預覽', '累積收入', '科學展覽', '歌唱比賽'])
  assert.ok(wn.includes(needle), 'whats-new: ' + needle);
console.log('v2238 settings layout ok');
