// v0.22.22 staging: dih v0.22.21 retest — 1v1 Billy with crayon scatter,
// papers too dense, player HP fell much faster, lost; first boss too hard.
// Tune Billy pacing only (throw interval / paper speed / damage); later
// bosses and multi-teacher scaling ratios unchanged.
import fs from 'node:fs'; import assert from 'node:assert';
const root = new URL('../', import.meta.url);
const html = fs.readFileSync(new URL('index.html', root), 'utf8');
const boss = fs.readFileSync(new URL('../boss3d.js', import.meta.url), 'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('version.json', root), 'utf8')).version, '0.22.22');
assert.ok(html.includes("window.ACME_VERSION='0.22.22'"));
assert.ok(html.includes('v0.22.22 切換'), 'settings version pill');
const versions = JSON.parse(fs.readFileSync(new URL('versions.json', root), 'utf8')).versions;
assert.equal(versions[0].version, '0.22.22'); assert.equal(versions[0].path, './');
assert.ok(versions.some(v => v.version === '0.22.21' && v.path === 'versions/v0.22.21/'),
  'v0.22.21 snapshot listed');
assert.ok(html.includes("{version:'0.22.21',label:'v0.22.21（測試版）',path:'versions/v0.22.21/'}"),
  'fallback lists snapshot');
assert.ok(html.includes('boss3d.js?v=0.22.22'), 'boss engine cache-busted');

// --- Billy pacing: slower throws, slower papers, lower damage ---
const billy = html.match(/playerHp:150,hp:420,throwDmg:(\d+),rageDmg:(\d+),moveSpeed:3\.2,rageSpeed:4\.4,throwMs:(\d+),rageThrowMs:(\d+),paperSpeed:([\d.]+),ragePaperSpeed:([\d.]+)/);
assert.ok(billy, 'Billy cfg found with paperSpeed');
const [, dmg, rageDmg, throwMs, rageThrowMs, paperSpeed, ragePaperSpeed] =
  billy.map(Number);
assert.equal(dmg, 6); assert.equal(rageDmg, 9);
assert.equal(throwMs, 2700); assert.equal(rageThrowMs, 2100);
assert.equal(paperSpeed, 11); assert.equal(ragePaperSpeed, 13.5);
// vs v0.22.21 (8/12 dmg, 2100/1500ms, 13.5/17 speed): incoming pressure
// (dmg per second if every paper hit) down >40% in both modes
assert.ok(dmg / throwMs < 0.6 * (8 / 2100), 'normal pressure down >40%');
assert.ok(rageDmg / rageThrowMs < 0.6 * (12 / 1500), 'rage pressure down >40%');
// a new player (150 HP) survives many more hits: 25 normal / 17 rage papers
assert.ok(Math.ceil(150 / dmg) >= 25, 'survives 25 normal papers');
assert.ok(Math.ceil(150 / rageDmg) >= 17, 'survives 17 rage papers');
// paper travel time across the arena (~17.5 units) gives real dodge time
assert.ok(17.5 / paperSpeed > 1.5, 'normal paper >1.5s to arrive');
assert.ok(17.5 / ragePaperSpeed > 1.25, 'rage paper >1.25s to arrive');

// --- engine: per-boss paper speed, defaults keep later bosses identical ---
assert.ok(boss.includes('b.cfg.ragePaperSpeed || 17'), 'rage default 17 kept');
assert.ok(boss.includes('b.cfg.paperSpeed || 14.5 + (b.cfg.moveSpeed - 4.2)'),
  'normal default formula kept');
assert.ok(html.includes('paperSpeed:x.paperSpeed,ragePaperSpeed:x.ragePaperSpeed'),
  'cfg passthrough');
// later bosses unchanged (no paperSpeed => engine defaults, same numbers)
for (const needle of [
  'hp:1350,throwDmg:18,rageDmg:25,moveSpeed:4.6,rageSpeed:6.4,throwMs:1350,rageThrowMs:850',
  'hp:1400,throwDmg:16,rageDmg:22,moveSpeed:4.4,rageSpeed:6.2,throwMs:1250,rageThrowMs:780',
  'hp:1400,throwDmg:14,rageDmg:20,moveSpeed:4.4,rageSpeed:6.0,throwMs:1300,rageThrowMs:850'])
  assert.ok(html.includes(needle), 'later boss unchanged: ' + needle.slice(0, 24));
// Billy is now clearly the gentlest boss on every pacing axis
assert.ok(throwMs > 1350 && rageThrowMs > 850 && dmg < 14 && rageDmg < 20,
  'Billy gentlest throw/damage');
// multi-teacher scaling ratios unchanged
const sm = html.match(/var BOSS_MODE_SCALE=(\{[\s\S]*?\});/);
const SCALE = eval('(' + sm[1] + ')');
assert.deepEqual(SCALE, {
  1: { hp: 1, dmg: 1, throwMs: 1, speed: 1, playerHp: 0, bonus: 1 },
  2: { hp: 0.72, dmg: 0.78, throwMs: 1.35, speed: 0.95, playerHp: 25, bonus: 1.15 },
  3: { hp: 0.58, dmg: 0.66, throwMs: 1.6, speed: 0.9, playerHp: 40, bonus: 1.3 },
  4: { hp: 0.48, dmg: 0.56, throwMs: 1.85, speed: 0.88, playerHp: 55, bonus: 1.45 }});
// whats-new explains the Billy change + retest checklist
const wn = html.slice(html.indexOf('window.ACME_WHATS_NEW='), html.indexOf('window.acmeWhatsNewKey'));
for (const needle of ['Billy 調慢咗', '2.7 秒', '傷害 8→6', '彩色筆散射', '1v1 Billy'])
  assert.ok(wn.includes(needle), 'whats-new: ' + needle);
console.log('v2222 billy pacing ok: throw', throwMs + '/' + rageThrowMs,
  'dmg', dmg + '/' + rageDmg, 'speed', paperSpeed + '/' + ragePaperSpeed);
