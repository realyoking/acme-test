// v0.22.104 staging: visit other centres 2.5D + all floors (YK request).
// Stacked iso dollhouse floors with 全部樓層/1F/2F tabs, generated from
// public aggregate stats (no per-floor layout in profile), read-only.
import fs from 'node:fs'; import assert from 'node:assert'; import vm from 'node:vm';
const root = new URL('../', import.meta.url);
const html = fs.readFileSync(new URL('index.html', root), 'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('version.json', root), 'utf8')).version, '0.22.120');
assert.ok(html.includes("window.ACME_VERSION='0.22.120'"));
assert.ok(html.includes('v0.22.120 切換'), 'settings version pill');
const versions = JSON.parse(fs.readFileSync(new URL('versions.json', root), 'utf8')).versions;
assert.equal(versions[0].version, '0.22.120'); assert.equal(versions[0].path, './');
assert.ok(versions.some(v => v.version === '0.22.96' && v.path === 'versions/v0.22.96/'), 'v0.22.96 snapshot listed');
assert.ok(html.includes("{version:'0.22.96',label:'v0.22.96（測試版）',path:'versions/v0.22.96/'}"), 'fallback lists snapshot');
for (const t of ['.visit-building', '.visit-floor .vf-top', '.visit-floor .vf-side',
  'data-visit-floor="all"', '全部樓層', '2.5D 參觀', 'visit-seat iso'])
  assert.ok(html.includes(t), 'wiring: ' + t);
assert.ok(!html.includes('class="visit-room"'), 'flat visit room gone');
const wn = html.slice(html.indexOf('window.ACME_WHATS_NEW='), html.indexOf('window.acmeWhatsNewKey'));
for (const t of ['參觀人哋補習社升級 2.5D', '全部樓層', '校友導師', '校園空地',
  '結尾留鈎：下一站又會係邊度？呢一步，又邊個估到？'])
  assert.ok(wn.includes(t), 'whats-new: ' + t);

// --- run REAL openVisit with fake DOM ---
const seg = html.slice(html.indexOf('  var TEACHER_IMG='),
  html.indexOf("  document.getElementById('stVisitBack')"));
function harness(level) {
  const els = { stVisitTitle: { textContent: '' }, stVisitBody: { innerHTML: '' } };
  const sb = {
    BUILDINGS: Array.from({ length: 15 }, (_, i) =>
      ({ level: i + 1, name: 'B' + (i + 1), cap: 100, interiorFloors: [1,1,1,2,2,3,3,4,5,6,8,9,10,11,12][i] })),
    escHtml: s => String(s), fmt: n => String(n), openStSheet: () => {},
    document: { getElementById: id => els[id], querySelectorAll: () => [] },
    window: {},
  };
  vm.createContext(sb); vm.runInContext(seg, sb);
  vm.runInContext(`openVisit({plot:2,simulated:false,owner:{name:'阿明',level:${level},
    stats:{stars:4.5,teachers:5,seats:60,students:40,fee:300,
    teacherTypes:{billy:2,windson:1,liangjian0:1,assistant:1}}}})`, sb);
  return els;
}
{ // Lv8 = 4 interior floors: all stacked + tabs for every floor
  const els = harness(8);
  const body = els.stVisitBody.innerHTML;
  assert.ok(els.stVisitTitle.textContent.includes('2.5D'), 'title');
  assert.equal((body.match(/class="visit-floor"/g) || []).length, 4, '4 floors stacked');
  for (const f of [1, 2, 3, 4]) {
    assert.ok(body.includes(`data-floor="${f}"`), 'floor ' + f);
    assert.ok(body.includes(`data-visit-floor="${f}"`), 'tab ' + f + 'F');
  }
  assert.ok(body.includes('data-visit-floor="all"'), 'all-floors tab');
  assert.ok(body.includes('vf-top') && body.includes('vf-side'), 'iso slab+side');
  assert.ok(body.includes('char-liangjian0.webp'), 'liangjian0 sprite in visit');
  assert.ok(body.includes('唯讀 2.5D 參觀'), 'honest generated-from-stats note');
}
{ // Lv1 = 1 floor: no tabs needed, still 2.5D building
  const els = harness(1);
  const body = els.stVisitBody.innerHTML;
  assert.equal((body.match(/class="visit-floor"/g) || []).length, 1, '1 floor');
  assert.ok(!body.includes('visit-floor-tabs'), 'no tabs for single floor');
}
console.log('v2297 visit 2.5d ok');
