// v0.22.4: 唐子深紀念書院真 3D 七層大樓 — 7 floors x 4 rooms, every room
// has an activity with cooldown + reward; campus plots/NPC kept; flat
// fallback sprites enlarged/raised; portrait action buttons shrunk.
import fs from 'node:fs';
import assert from 'node:assert';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const S = require('../school.js');
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const school = fs.readFileSync(new URL('../school.js', import.meta.url), 'utf8');
const school3d = fs.readFileSync(new URL('../school3d.js', import.meta.url), 'utf8');

// 7 floors, 4 named rooms each, unique ids, every room has something to do
assert.equal(S.FLOORS.length, 7, 'seven floors');
const ids = new Set();
for (const [fi, f] of S.FLOORS.entries()) {
  assert.equal(f.label, (fi + 1) + '樓');
  assert.equal(f.rooms.length, 4, f.label + ' has 4 rooms');
  for (const r of f.rooms) {
    assert.ok(!ids.has(r.id), 'unique room ' + r.id); ids.add(r.id);
    assert.ok(r.name && r.icon && r.kind && r.desc, r.id + ' named/described');
    assert.ok(r.act.label && r.act.cd >= 4 && r.act.min > 0 && r.act.max > r.act.min,
      r.id + ' activity with cooldown+reward');
    assert.ok(r.act.lines.length >= 2, r.id + ' outcome lines');
    assert.equal(S.roomById(r.id).floor, fi);
  }
}
assert.equal(ids.size, 28, '28 rooms total');
// the rooms real.yoking asked for exist
for (const name of ['禮堂','小食部','圖書館','物理實驗室','音樂室','室內體育館','天台花園'])
  assert.ok([...ids].some(id => S.roomById(id).name === name), name + ' exists');

// activity: reward paid once, then cooldown blocks farming
let ty = { coins: 100, earned: 0, seatsOwned: 4, pendingStudents: 0 };
S.normalize(ty);
assert.deepEqual(ty.school.rooms, {});
const now = 1700000000000;
let seq = [0, 0, 0]; // reward=min, student roll passes, line 0
let r = S.doActivity(ty, 'hall', now, () => seq.shift() ?? 0);
assert.ok(r.ok); assert.equal(r.reward, 40); assert.equal(r.student, true);
assert.equal(ty.coins, 140); assert.equal(ty.pendingStudents, 1);
r = S.doActivity(ty, 'hall', now + 1000, () => 0);
assert.equal(r.ok, false); assert.equal(r.reason, 'cooldown');
assert.ok(r.cdLeftMs > 9 * 60000);
assert.equal(ty.coins, 140, 'no farm during cooldown');
assert.ok(S.roomCdLeftMs(ty, 'hall', now + 10 * 60000) === 0, 'cooldown expires');
ty.pendingStudents = 4; // seats full -> student roll becomes +$20
r = S.doActivity(ty, 'hall', now + 10 * 60000, () => 0);
assert.ok(r.ok); assert.equal(r.reward, 60, 'min reward + full-seats student bonus'); assert.equal(r.student, false);
assert.equal(S.doActivity(ty, 'nope', now).reason, 'noroom');
// corrupt room cooldowns self-heal, plots untouched
ty.school.rooms = { hall: 'x', bogus: 123, gym: now };
S.normalize(ty);
assert.deepEqual(Object.keys(ty.school.rooms), ['gym']);
// existing campus gameplay still intact
ty.coins = 5000;
assert.ok(S.buildOn(ty, 0, 'library').ok);
assert.equal(S.CLASSMATES[0].name, '唐子森');

// 3D module wired in, lift + chips + campus toggle, fallback to campus
assert.ok(html.includes('school3d.js?v=0.22.112'), 'school3d loaded cache-busted');
assert.ok(html.includes('school.js?v=0.22.112'));
assert.ok(html.includes('v0.22.112 切換'), 'version bumped');
assert.ok(school.includes('scTabBuilding') && school.includes('scTabCampus'), 'building/campus tabs');
assert.ok(school.includes('sc-lift') && school.includes('升降機'), 'lift floor selector');
assert.ok(school.includes('AcmeSchool3D.mount'), 'mounts 3D');
assert.ok(school.includes("schoolToast('3D 大樓載入唔到"), '3D failure falls back to campus, never blank');
assert.ok(school.includes('assets/paper.webp') && school.includes('label-gold.webp'), '校簿風 UI');
assert.ok(school3d.includes("import * as THREE from 'three'"), 'real Three.js 3D');
assert.ok(school3d.includes('floors: floorGroups.length') || school3d.includes('floorGroups'), 'diagnostics');
assert.ok(school3d.includes('onRoom') && school3d.includes('onClassmate'), 'tap room + 唐子森 in 3D');
assert.ok(school3d.includes('GFX_ON'), '慳電模式 respected (no shadows)');
assert.ok(!/cloudflare/i.test(school3d), 'Firebase only, no Cloudflare');

// flat fallback: students bigger, raised above buttons, seated behind desk
assert.ok(html.includes('.ty-fallback .seat img.stu{position:absolute;left:23%;bottom:27%;width:54%;z-index:0}'));
assert.ok(html.includes('bottom:calc(162px + env(safe-area-inset-bottom))'), 'seats clear of buttons');
// portrait buttons shrunk but tappable
assert.ok(html.includes('@media (max-width:700px) and (orientation:portrait)'));
assert.ok(html.includes('.ty-actions .ty-btn{min-height:68px'), 'buttons 92->68px portrait');
// classroom 2.5D fix untouched
assert.ok(html.includes('#tyFloor{position:absolute;inset:0;z-index:2}'), '2.5D canvas above underlay kept');
assert.ok(html.includes(".ty-goal{left:10px;transform:none;width:min(57vw,330px)"), 'Billy/goal block moved+shrunk');
assert.ok(html.includes('.ty-goal #actStat,.ty-goal #modeHud,.ty-goal #tyFloorInfo{display:none}'), 'goal panel collapsed by default');
assert.ok(html.includes("classList.toggle('open')"), 'tap goal panel expands');
console.log('school-v22 ok');

// v0.22.4 (real.yoking IMG_7665): crest must be a small header icon, never a
// giant overlay. Root cause was .sc-title img nested inside the unclosed
// .sc-title rule, so its size never applied.
const titleRule = school.indexOf("'.sc-title{display:inline-flex");
const titleClose = school.indexOf("box-shadow:0 4px 0 #0b1e47,0 10px 24px rgba(0,0,0,.3)}'");
const crestRule = school.indexOf("'.sc-title img{height:26px;width:26px;max-height:26px;max-width:26px");
assert.ok(titleRule >= 0 && titleClose > titleRule, 'sc-title rule closes');
assert.ok(crestRule > titleClose, 'crest img rule AFTER .sc-title closes (not nested inside it)');
assert.ok(school.includes("'.sc-viewtabs{position:absolute;z-index:6;top:calc(58px"), 'tabs row under header');
// v0.22.12: floorname moved below lift row (was top:60 right:10, covering wrapped 返補習社)
assert.ok(school.includes("top:calc(158px + env(safe-area-inset-top));right:10px;pointer-events:none"), 'floor name below lift, click-through');
assert.ok(school.includes("'.sc-lift{position:absolute;z-index:6;left:10px;top:calc(104px"), 'lift is compact horizontal row, not right column');
assert.ok(school.includes("'width:39px;padding:6px 0"), 'lift buttons compact');
assert.ok(!school.includes('right:8px;top:54%'), 'no huge right-hand lift column');
assert.ok(school.includes("bottom:calc(118px + env(safe-area-inset-bottom))"), 'toast above bonus+chips');
assert.ok(school.includes("#school.sc-building .sc-bonus{top:auto;bottom:calc(76px"), 'bonus above chips in building view');
assert.ok(school.includes("root.classList.toggle('sc-building', building)"), 'building class toggled');
assert.ok(school3d.includes('camera.fov = camera.aspect < 0.65 ? 60'), 'portrait FOV widened');
assert.ok(school3d.includes('Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))'), 'fit uses live FOV');
assert.ok(school3d.includes('fitDist(portrait ? 16.5 : 18.6'), 'portrait building fills width');
assert.ok(school3d.includes('dist = distGoal; target.copy(targetGoal);'), 'camera snaps on entry, no tiny start');
console.log('school-v221 ok');

// v0.22.4 (dih retest): reward obvious + coins HUD instant + auto-update
assert.ok(school.includes('function rewardPop(text)'), 'big reward pop');
assert.ok(school.includes("rewardPop('💰 +$' + r.reward)"), 'activity reward pops');
assert.ok(school.includes('hideSheet(); /* v0.22.4'), 'sheet closes so reward is visible');
assert.ok(school.includes('renderMap(); /* coins HUD updates instantly */'), 'coins HUD first');
assert.ok(school.includes("schoolToast(room.icon + ' ' + r.line"), 'reward toast kept');
assert.ok(school.includes('3400, true'), 'reward toast stays 3.4s, gold style');
assert.ok(school.includes("rewardPop(gotStudent ? '🎓 +1 同學' : '💰 +$40')"), '唐子森 tap pops reward');
assert.ok(school.includes('#school .sc-hud img{max-height:26px}'), 'hud crest can never blow up again');
assert.ok(html.includes("window.ACME_VERSION='0.22.112'"), 'version constant');
assert.ok(html.includes("fetch('version.json?t='+Date.now(),{cache:'no-store'})"), 'auto-update check bypasses Pages 10-min cache');
assert.ok(html.includes("u.searchParams.set('v',j.version)"), 'reload cache-busted');
const vj = JSON.parse(fs.readFileSync(new URL('../version.json', import.meta.url), 'utf8'));
assert.equal(vj.version, '0.22.21', 'version.json matches');
console.log('school-v222 ok');
