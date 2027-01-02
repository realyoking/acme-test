// v0.22.104 staging: 唐子深紀念書院校園外面地面真 3D (kign request
// "make the school outside ground is 3D too").
// Campus ground/path/school exterior/6 plots/classmates render in
// campus3d.js (Three.js, orbit+pinch, raycast taps); school.js keeps all
// gameplay + flat 2D campus as WebGL fallback. Save format unchanged.
import fs from 'node:fs'; import assert from 'node:assert';
import { createRequire } from 'node:module';
const root = new URL('../', import.meta.url);
const html = fs.readFileSync(new URL('index.html', root), 'utf8');
const school = fs.readFileSync(new URL('school.js', root), 'utf8');
const campus = fs.readFileSync(new URL('campus3d.js', root), 'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('version.json', root), 'utf8')).version, '0.22.123');
assert.ok(html.includes("window.ACME_VERSION='0.22.123'"));
const versions = JSON.parse(fs.readFileSync(new URL('versions.json', root), 'utf8')).versions;
assert.equal(versions[0].version, '0.22.123'); assert.equal(versions[0].path, './');
assert.ok(versions.some(v => v.version === '0.22.95' && v.path === 'versions/v0.22.95/'), 'v0.22.95 snapshot listed');
// module loaded + cache-busted, school.js bumped
assert.ok(html.includes('campus3d.js?v=0.22.123'), 'campus3d script');
assert.ok(html.includes('school.js?v=0.22.123'), 'school.js cache bust');
// school.js wiring: mount, fallback, taps into existing UI, 梁建0 preserved
for (const t of ['scCampus3dWrap', 'startCampus3d', 'window.AcmeCampus3D.mount',
  'onPlot: function (idx) { tapPlot(idx); }', 'onClassmate',
  'window.AcmeCampus3D.update(t.school.plots, moveFrom)',
  'window.AcmeCampus3D.release', 'window.AcmeCampus3D.setDayNight(t)',
  'id="scLiang"', '挑戰梁建0', 'bridge.challengeLiang',
  'id="scTabBuilding"', 'id="scTabCampus"', 'scCampusHint'])
  assert.ok(school.includes(t), 'school wiring: ' + t);
// fallback: 2D campus still in DOM and shown when mount fails
assert.ok(school.includes("root.querySelector('#scCampus').style.display = campus3dOk ? 'none' : '';"),
  '2D fallback display toggle');
assert.ok(school.includes('id="scCampus"') && school.includes('sc-gate-sign'), '2D campus kept');
// campus3d scene contents
for (const t of ['grassTexture', 'groundMaps', 'leafMaterial', 'contactShadow',
  'buildSchoolBuilding', 'school-logo-shield.webp', '唐 子 深 紀 念 書 院',
  'PLOT_XZ', 'plotStructure', 'library', 'playground', 'tuckshop',
  '＋ 起建築', 'Raycaster', 'onPlot', 'onClassmate', 'setDayNight',
  'GFX_ON', 'applyRenderer', 'window.AcmeCampus3D'])
  assert.ok(campus.includes(t), 'campus3d: ' + t);
// whats-new mentions 3D campus
const wn = html.slice(html.indexOf('window.ACME_WHATS_NEW='), html.indexOf('window.acmeWhatsNewKey'));
assert.ok(wn.includes('校園外面地面變真 3D'), 'whats-new campus 3D');
assert.ok(wn.includes('校園空地'), 'whats-new checklist campus');
// save format / plot logic unchanged: run real school.js logic
const S = createRequire(import.meta.url)('../school.js');
assert.ok(S, 'AcmeSchool api');
const ty = { coins: 10000, earned: 0, seatsOwned: 8, pendingStudents: 0,
  school: { plots: [{ type: 'library', lv: 2, spent: 2000 }, null,
    { type: 'tuckshop', lv: 1, spent: 500 }, null, null, null],
    visited: true, recruitAt: 0, rooms: {} } };
S.normalize(ty);
assert.equal(ty.school.plots.length, 6);
assert.equal(S.bonuses(ty).incomePerMin, 25);
assert.ok(Math.abs(S.bonuses(ty).feeMult - 1.08) < 1e-9);
assert.equal(S.buildOn(ty, 3, 'playground').ok, true);
assert.equal(ty.school.plots[3].type, 'playground');
assert.equal(S.upgrade(ty, 3).ok, true);
assert.equal(S.move(ty, 3, 4).ok, true);
assert.equal(ty.school.plots[4].type, 'playground');
const before = ty.coins;
assert.equal(S.demolish(ty, 4).ok, true);
assert.ok(ty.coins > before, 'full refund on demolish');
assert.equal(ty.school.plots[4], null);
// old save without school object still normalizes
const old = { coins: 5 };
S.normalize(old);
assert.equal(old.school.plots.length, 6);
console.log('v2296-campus3d ok');
