// v0.22.104 staging: NO 2D flat classroom (kign: "make no 2D even so
// lag / My friend only get 2D / In his 補習社 / Fix it") + Liang Jian0
// challenge entry fix (dih: click instantly returned to classroom).
import fs from 'node:fs'; import assert from 'node:assert'; import vm from 'node:vm';
const root = new URL('../', import.meta.url);
const html = fs.readFileSync(new URL('index.html', root), 'utf8');
const tycoon = fs.readFileSync(new URL('tycoon3d.js', root), 'utf8');
const school = fs.readFileSync(new URL('school.js', root), 'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('version.json', root), 'utf8')).version, '0.22.117');
assert.ok(html.includes("window.ACME_VERSION='0.22.117'"));
assert.ok(html.includes('v0.22.117 切換'), 'settings version pill');
const versions = JSON.parse(fs.readFileSync(new URL('versions.json', root), 'utf8')).versions;
assert.equal(versions[0].version, '0.22.117'); assert.equal(versions[0].path, './');
assert.ok(versions.some(v => v.version === '0.22.97' && v.path === 'versions/v0.22.97/'), 'v0.22.97 snapshot listed');
assert.ok(html.includes("{version:'0.22.97',label:'v0.22.97（測試版）',path:'versions/v0.22.97/'}"), 'fallback lists snapshot');
for (const t of ['school.js?v=0.22.117', 'tycoon3d.js?v=0.22.117'])
  assert.ok(html.includes(t), 'cache bust ' + t);

// --- no 2D: canvas always visible, flat fallback gone, retry loop ---
assert.ok(tycoon.includes("renderer.domElement.style.opacity = '1'"), 'canvas always visible');
assert.ok(!tycoon.includes("paintedOk ? '1' : '0'"), 'paint proof no longer hides canvas');
assert.ok(tycoon.includes('touch-action:none;opacity:1'), 'canvas starts visible');
assert.ok(tycoon.includes('webglcontextrestored'), 'context restore forces 3D back');
assert.ok(!html.includes('已切換平面課室'), 'no flat-mode toast');
assert.ok(!html.includes('平面課室模式（3D 顯示唔到'), 'no flat banner');
assert.ok(html.includes('.ty-fallback{display:none!important}'), 'flat div permanently hidden');
assert.ok(html.includes('id="ty3dLoading"'), 'loading chip instead of 2D');
assert.ok(html.includes('function retryTycoon3d()'), 'force/retry 3D starter');
assert.ok(html.includes('setTimeout(retryTycoon3d,3000)'), 'retry after start failure');
assert.ok(html.includes('retryTycoon3d();}'), 'watchdog retries while unproven');
assert.ok(!html.includes('else{showTyFallback();showToast'), 'module-missing never gives up to flat');

// --- Liang: dialogue first, verify shown, visible error, school stays ---
const liang = html.slice(html.indexOf('challengeLiang:function()'),
  html.indexOf("document.getElementById('tySchool')"));
assert.ok(liang.indexOf('challengeBoss(t)') < liang.indexOf('window.AcmeSchool.close()'),
  'dialogue opens before school closes');
assert.ok(liang.includes("classList.contains('show')"), 'dialogue visibility verified');
assert.ok(liang.includes('梁建0 對白開唔到'), 'visible error thrown');
assert.ok(school.includes('挑戰梁建0 開唔到'), 'school toast shows error');
assert.ok(school.includes('challengeLiang 未接駁'), 'missing bridge is visible');
const wn = html.slice(html.indexOf('window.ACME_WHATS_NEW='), html.indexOf('window.acmeWhatsNewKey'));
for (const t of ['冇咗平面 2D 模式', '挑戰梁建0', '結尾留鈎：下一站又會係邊度？呢一步，又邊個估到？'])
  assert.ok(wn.includes(t), 'whats-new: ' + t);

// --- run REAL showTyFallback/hideTyFallback with fake DOM ---
const seg = html.slice(html.indexOf('  function showTyFallback(){'),
  html.indexOf("  window.addEventListener('acme-tycoon-contextlost'"));
function fakeEl() {
  const cls = new Set();
  return { innerHTML: 'x', attrs: {},
    classList: { add: c => cls.add(c), remove: c => cls.delete(c), contains: c => cls.has(c) },
    setAttribute(k, v) { this.attrs[k] = v; } };
}
{
  const els = { tyFallback: fakeEl(), ty3dLoading: fakeEl() };
  const sb = { document: { getElementById: id => els[id] } };
  vm.createContext(sb); vm.runInContext(seg, sb);
  vm.runInContext('showTyFallback()', sb);
  assert.ok(els.tyFallback.classList.contains('gone'), 'flat stays hidden');
  assert.equal(els.tyFallback.innerHTML, '', 'flat content cleared');
  assert.ok(els.ty3dLoading.classList.contains('show'), 'loading chip shows');
  vm.runInContext('hideTyFallback()', sb);
  assert.ok(!els.ty3dLoading.classList.contains('show'), 'chip hides when 3D ok');
}
console.log('v2298 no2d+liang ok');
