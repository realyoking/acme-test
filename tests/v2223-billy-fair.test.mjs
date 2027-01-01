// v0.22.23 staging: dih v0.22.22 retest — 1v1 Billy with crayon scatter,
// lost twice, Billy HP only -8%/-6%, papers too dense unavoidable.
// Bold fair-first-boss re-tune: Billy HP, crayon damage, paper density/speed.
import fs from 'node:fs'; import assert from 'node:assert';
const root = new URL('../', import.meta.url);
const html = fs.readFileSync(new URL('index.html', root), 'utf8');
const boss = fs.readFileSync(new URL('../boss3d.js', import.meta.url), 'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('version.json', root), 'utf8')).version, '0.22.23');
assert.ok(html.includes("window.ACME_VERSION='0.22.23'"));
assert.ok(html.includes('v0.22.23 切換'), 'settings version pill');
const versions = JSON.parse(fs.readFileSync(new URL('versions.json', root), 'utf8')).versions;
assert.equal(versions[0].version, '0.22.23'); assert.equal(versions[0].path, './');
assert.ok(versions.some(v => v.version === '0.22.22' && v.path === 'versions/v0.22.22/'),
  'v0.22.22 snapshot listed');
assert.ok(html.includes("{version:'0.22.22',label:'v0.22.22（測試版）',path:'versions/v0.22.22/'}"),
  'fallback lists snapshot');
assert.ok(html.includes('boss3d.js?v=0.22.23'), 'boss engine cache-busted');

// --- Billy: HP / paper pacing ---
const billy = html.match(/playerHp:150,hp:(\d+),throwDmg:(\d+),rageDmg:(\d+),moveSpeed:([\d.]+),rageSpeed:([\d.]+),throwMs:(\d+),rageThrowMs:(\d+),paperSpeed:([\d.]+),ragePaperSpeed:([\d.]+),fanEvery:(\d+),fanAngles:\[([-\d.,]+)\],doubleChance:(\d+),aimLeadMul:([\d.]+),aimError:([\d.]+),hitRadius:([\d.]+),ultWaves:(\d+),ultAngles:\[([-\d.,]+)\]/);
assert.ok(billy, 'Billy cfg found with density knobs');
const hp = +billy[1], dmg = +billy[2], rageDmg = +billy[3];
const moveSpeed = +billy[4], rageSpeed = +billy[5];
const throwMs = +billy[6], rageThrowMs = +billy[7];
const paperSpeed = +billy[8], ragePaperSpeed = +billy[9];
assert.equal(hp, 180); assert.equal(dmg, 5); assert.equal(rageDmg, 7);
assert.equal(moveSpeed, 2.6); assert.equal(rageSpeed, 3.4);
assert.equal(throwMs, 3400); assert.equal(rageThrowMs, 2600);
assert.equal(paperSpeed, 8.5); assert.equal(ragePaperSpeed, 10.5);
assert.equal(+billy[10], 6, 'fan every 6th attack');
assert.equal(billy[11], '-0.24,0.24', '2-paper fan, centre gap');
assert.equal(+billy[12], 0, 'no surprise double throw');
assert.equal(+billy[13], 0.45); assert.equal(+billy[14], 1.9);
assert.equal(+billy[15], 0.56); assert.equal(+billy[16], 2, 'ult 2 waves');
assert.equal(billy[17], '-0.26,0,0.26');
// incoming pressure vs v0.22.22 (6/2700, 9/2100) down a lot; player survives 30/22 hits
assert.ok(dmg / throwMs < 0.7 * (6 / 2700), 'normal pressure down >30%');
assert.ok(rageDmg / rageThrowMs < 0.65 * (9 / 2100), 'rage pressure down >35%');
assert.ok(Math.ceil(150 / dmg) >= 30, 'survives 30 normal papers');
assert.ok(17.5 / paperSpeed > 2, 'normal paper >2s to arrive, real dodge time');
assert.ok(17.5 / ragePaperSpeed > 1.6, 'rage paper >1.6s to arrive');

// --- crayon scatter: damage back in line with its price tier ---
const crayon = html.match(/id:'crayon'[^}]*stats:\{dmg:(\d+),headshot:(\d+),rate:([\d.]+),spread:([\d.]+),pellets:(\d+),mag:(\d+),reloadTime:(\d+)/);
assert.ok(crayon, 'crayon found');
const [, cDmg, cHead, cRate, cSpread, cPellets, cMag] = crayon.map(Number);
assert.equal(cDmg, 9); assert.equal(cHead, 14); assert.equal(cSpread, 0.032);
assert.ok(html.includes('每粒傷害 9 · 爆頭 14'), 'card matches stats');
// human math: even landing only 1 of 3 pellets per volley, Billy dies in
// ~20 volleys (~7s of fire + 1 reload); full volleys kill in 7.
assert.ok(Math.ceil(hp / cDmg) <= 20, 'one pellet/volley still kills in 20 volleys');
assert.ok(Math.ceil(hp / (cDmg * cPellets)) <= 7, 'full volley kill in 7');
assert.ok(cMag >= Math.ceil(hp / (cDmg * cPellets)), 'one mag can finish if accurate');
// vs dih v0.22.22 (-8% of 420 = ~34 dmg dealt): same play now = ~19% and
// the fight lasts far longer at the new paper pressure, so damage accrues.
assert.ok(34 / hp > 0.18, 'same damage dealt is now a visible chunk');
// pencil (starter) also viable: 13 body hits
assert.ok(Math.ceil(hp / 14) <= 13, 'pencil kill in 13 hits');

// --- engine: per-boss knobs, defaults keep later bosses identical ---
for (const needle of [
  'b.cfg.fanEvery ?? (ph >= 2 ? 3 : 4)',
  'b.cfg.doubleChance ?? (0.35 + ph * 0.15)',
  '(b.cfg.fanAngles || [-0.16, 0, 0.16])',
  'b.cfg.ultAngles || [-0.17, 0, 0.17]',
  'const waves = b.cfg.ultWaves ?? 3;',
  '(b.cfg.aimLeadMul ?? 1)',
  'b.cfg.aimError ?? (1.1 - b.phase * 0.18)',
  'hitRadius: b.cfg.hitRadius ?? 0.78',
  'd < (p.hitRadius ?? 0.78)',
  'b.cfg.ragePaperSpeed || 17'])
  assert.ok(boss.includes(needle), 'engine default kept: ' + needle);
assert.ok(html.includes('fanEvery:x.fanEvery,fanAngles:x.fanAngles,doubleChance:x.doubleChance,aimLeadMul:x.aimLeadMul,aimError:x.aimError,hitRadius:x.hitRadius,ultWaves:x.ultWaves,ultAngles:x.ultAngles'),
  'cfg passthrough');
for (const needle of [
  'hp:1350,throwDmg:18,rageDmg:25,moveSpeed:4.6,rageSpeed:6.4,throwMs:1350,rageThrowMs:850',
  'hp:1400,throwDmg:16,rageDmg:22,moveSpeed:4.4,rageSpeed:6.2,throwMs:1250,rageThrowMs:780',
  'hp:1400,throwDmg:14,rageDmg:20,moveSpeed:4.4,rageSpeed:6.0,throwMs:1300,rageThrowMs:850'])
  assert.ok(html.includes(needle), 'later boss unchanged: ' + needle.slice(0, 24));
// multi-teacher scaling ratios unchanged
const sm = html.match(/var BOSS_MODE_SCALE=(\{[\s\S]*?\});/);
assert.deepEqual(eval('(' + sm[1] + ')'), {
  1: { hp: 1, dmg: 1, throwMs: 1, speed: 1, playerHp: 0, bonus: 1 },
  2: { hp: 0.72, dmg: 0.78, throwMs: 1.35, speed: 0.95, playerHp: 25, bonus: 1.15 },
  3: { hp: 0.58, dmg: 0.66, throwMs: 1.6, speed: 0.9, playerHp: 40, bonus: 1.3 },
  4: { hp: 0.48, dmg: 0.56, throwMs: 1.85, speed: 0.88, playerHp: 55, bonus: 1.45 }});
// whats-new explains + retest checklist
const wn = html.slice(html.indexOf('window.ACME_WHATS_NEW='), html.indexOf('window.acmeWhatsNewKey'));
for (const needle of ['420→180', '每粒傷害 5→9', '3.4 秒', '彩色筆散射', '1v1 Billy', '中間有空位'])
  assert.ok(wn.includes(needle), 'whats-new: ' + needle);
console.log('v2223 billy fair ok: hp', hp, 'throw', throwMs + '/' + rageThrowMs,
  'dmg', dmg + '/' + rageDmg, 'speed', paperSpeed + '/' + ragePaperSpeed,
  'crayon', cDmg + 'x' + cPellets);
