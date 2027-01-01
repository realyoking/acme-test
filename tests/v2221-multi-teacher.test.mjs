// v0.22.21 staging: handteacher6 "choose how much teacher at once" —
// 1/2/3/4-teacher Boss mode + v0.22.20 discrepancy fixes (goldpen card
// damage vs announced, whats-new popup must mention the new weapons).
import fs from 'node:fs'; import assert from 'node:assert';
const root = new URL('../', import.meta.url);
const html = fs.readFileSync(new URL('index.html', root), 'utf8');
const boss = fs.readFileSync(new URL('../boss3d.js', import.meta.url), 'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('version.json', root), 'utf8')).version, '0.22.21');
assert.ok(html.includes("window.ACME_VERSION='0.22.21'"));
assert.ok(html.includes('v0.22.21 切換'), 'settings version pill');
const versions = JSON.parse(fs.readFileSync(new URL('versions.json', root), 'utf8')).versions;
assert.equal(versions[0].version, '0.22.21'); assert.equal(versions[0].path, './');
assert.ok(versions.some(v => v.version === '0.22.20' && v.path === 'versions/v0.22.20/'),
  'v0.22.20 snapshot listed');
assert.ok(html.includes("{version:'0.22.20',label:'v0.22.20（測試版）',path:'versions/v0.22.20/'}"),
  'fallback lists snapshot');
assert.ok(html.includes('boss3d.js?v=0.22.21'), 'boss engine cache-busted');

// --- mode selector UI + team rules ---
assert.ok(html.includes('id="bossModeGrid"') && html.includes('一次打幾多位老師'),
  'mode selector in loadout');
assert.ok(html.includes('function renderBossMode()'), 'selector renderer');
assert.ok(html.includes("[1,2,3,4].forEach"), '1/2/3/4 choices');
assert.ok(html.includes("x.id!==t.id&&beaten(x.id)"),
  'extras are beaten teachers only (no progression skip)');
assert.ok(html.includes('bosses:team.map'), 'team passed to engine');
assert.ok(html.includes('acme-boss-count'), 'choice persisted');

// --- balance: more teachers, each weaker/slower, player tougher, reward up ---
const sm = html.match(/var BOSS_MODE_SCALE=(\{[\s\S]*?\});/);
assert.ok(sm, 'scale table found');
const SCALE = eval('(' + sm[1] + ')');
assert.deepEqual(Object.keys(SCALE).map(Number), [1, 2, 3, 4]);
assert.equal(SCALE[1].hp, 1); assert.equal(SCALE[1].bonus, 1);
for (const n of [2, 3, 4]) {
  assert.ok(SCALE[n].hp < SCALE[n - 1].hp, `hp scale down @${n}`);
  assert.ok(SCALE[n].dmg < SCALE[n - 1].dmg, `dmg scale down @${n}`);
  assert.ok(SCALE[n].throwMs > SCALE[n - 1].throwMs, `throws slower @${n}`);
  assert.ok(SCALE[n].playerHp > SCALE[n - 1].playerHp, `player hp up @${n}`);
  assert.ok(SCALE[n].bonus > SCALE[n - 1].bonus, `reward bonus up @${n}`);
  // total HP pool grows but stays < 2x a single boss (not impossible)
  assert.ok(n * SCALE[n].hp < 2, `total hp pool sane @${n}: ${n * SCALE[n].hp}`);
  // aggregate incoming dps pressure grows gently, not linearly
  const pressure = n * SCALE[n].dmg / SCALE[n].throwMs;
  assert.ok(pressure < n * 0.75, `pressure sane @${n}: ${pressure.toFixed(2)}`);
}
// reward: lead rematch 900 + extras, bonus applied (mirrors acmeBossModeReward)
const reward = (lead, extras, n) =>
  Math.round((lead + extras.reduce((a, b) => a + b, 0)) * SCALE[n].bonus);
assert.equal(reward(900, [], 1), 900);
assert.ok(reward(900, [1800], 2) > 900 + 1800, '2-teacher reward beats sum');
assert.ok(reward(3600, [900, 1800, 2700], 4) > 9000, '4-teacher reward big');
assert.ok(html.includes('window.acmeBossModeReward'), 'reward helper exposed');

// --- engine: independent bosses, aggregate HUD, ult cooldown, separation ---
for (const needle of ['let bosses = []', 'SPAWNS', 'function damageBoss(b',
    'aliveBosses()', 'remaining:', 'intersectObjects', 'userData.bossRef',
    'lastUltAt', 'clock.elapsedTime - lastUltAt < 7', 'separation',
    'ensureExtraBosses', 'opts.bosses'])
  assert.ok(boss.includes(needle), 'boss3d: ' + needle);

// --- v0.22.20 discrepancy fixes ---
const pm = html.match(/var PRIMARIES=(\[[\s\S]*?\n  \]);/);
const PRIMARIES = eval(pm[1]);
for (const w of PRIMARIES) {
  assert.ok(w.desc.includes('傷害 ' + w.stats.dmg),
    `${w.id} card dmg matches stats (${w.stats.dmg})`);
  assert.ok(w.desc.includes('爆頭 ' + w.stats.headshot),
    `${w.id} card headshot matches stats (${w.stats.headshot})`);
}
const goldpen = PRIMARIES.find(w => w.id === 'goldpen');
assert.equal(goldpen.stats.dmg, 45); assert.equal(goldpen.stats.headshot, 70);
assert.ok(goldpen.desc.includes('傷害 45 · 爆頭 70'), 'goldpen card = announced 45');
// whats-new popup mentions multi mode AND the new weapons by name/price
const wn = html.slice(html.indexOf('window.ACME_WHATS_NEW='), html.indexOf('window.acmeWhatsNewKey'));
for (const needle of ['一次打 1／2／3／4 位老師', '彩色筆散射 $2,800', '螢光筆衝鋒槍 $7,500',
    '釘書機爆裂槍 $12,000', '計算機電磁炮 $16,000', '黃金鋼筆加農炮 $25,000',
    '傷害 45·爆頭 70'])
  assert.ok(wn.includes(needle), 'whats-new: ' + needle);
console.log('v2221 multi-teacher ok: scale', JSON.stringify(SCALE));
