// v0.22.21 staging: handteacher6 "Add more weapons" — 5 new primaries
// (10 total), price-sorted, expensive-ish, primary-only shop/loadout.
import fs from 'node:fs'; import assert from 'node:assert';
const root = new URL('../', import.meta.url);
const html = fs.readFileSync(new URL('index.html', root), 'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('version.json', root), 'utf8')).version, '0.22.21');
assert.ok(html.includes("window.ACME_VERSION='0.22.105'"));
assert.ok(html.includes('v0.22.105 切換'), 'settings version pill');
const versions = JSON.parse(fs.readFileSync(new URL('versions.json', root), 'utf8')).versions;
assert.equal(versions[0].version, '0.22.105'); assert.equal(versions[0].path, './');
assert.ok(versions.some(v => v.version === '0.22.19' && v.path === 'versions/v0.22.19/'), 'v0.22.19 snapshot listed');
assert.ok(html.includes("{version:'0.22.19',label:'v0.22.19（測試版）',path:'versions/v0.22.19/'}"), 'fallback lists snapshot');

// --- parse PRIMARIES out of index.html and check balance invariants ---
const m = html.match(/var PRIMARIES=(\[[\s\S]*?\n  \]);/);
assert.ok(m, 'PRIMARIES found');
const PRIMARIES = eval(m[1]);
assert.equal(PRIMARIES.length, 10, '10 primaries');
const ids = PRIMARIES.map(w => w.id);
assert.equal(new Set(ids).size, 10, 'unique ids');
for (const id of ['pencil', 'chalk', 'eraser', 'ink', 'rulerSniper',
                  'crayon', 'marker', 'stapler', 'calculator', 'goldpen'])
  assert.ok(ids.includes(id), id + ' present');
// old weapons keep price/stats (owned saves unaffected)
const byId = Object.fromEntries(PRIMARIES.map(w => [w.id, w]));
assert.equal(byId.pencil.price, 0); assert.equal(byId.chalk.price, 2000);
assert.equal(byId.eraser.price, 3500); assert.equal(byId.ink.price, 5000);
assert.equal(byId.rulerSniper.price, 9000); assert.equal(byId.rulerSniper.stats.dmg, 55);
// new weapons: expensive-ish ladder above/between old tiers
assert.equal(byId.crayon.price, 2800); assert.equal(byId.marker.price, 7500);
assert.equal(byId.stapler.price, 12000); assert.equal(byId.calculator.price, 16000);
assert.equal(byId.goldpen.price, 25000);
// shop order = price ascending
const prices = PRIMARIES.map(w => w.price);
assert.deepEqual(prices, [...prices].sort((a, b) => a - b), 'price-sorted');
// every weapon has full boss3d stats, sane ranges, headshot > body dmg
for (const w of PRIMARIES) {
  const s = w.stats;
  for (const k of ['dmg', 'headshot', 'rate', 'spread', 'pellets', 'mag', 'reloadTime', 'color'])
    assert.ok(typeof s[k] === 'number' && s[k] > 0, `${w.id}.${k}`);
  assert.ok(s.headshot > s.dmg, w.id + ' headshot bonus');
  assert.ok(w.name && w.icon && w.desc && w.rar.startsWith('rar-'), w.id + ' card fields');
}
// sustained DPS (all pellets hit, incl. reload) rises with price at the top end,
// and nothing one-shots/trivialises a Boss (max sustained < 80 vs 750+ HP)
const sustained = w => (w.stats.dmg * w.stats.pellets * w.stats.mag) /
  (w.stats.rate * w.stats.mag + w.stats.reloadTime / 1000);
for (const w of PRIMARIES) assert.ok(sustained(w) < 80, w.id + ' sustained DPS sane: ' + sustained(w).toFixed(1));
assert.ok(sustained(byId.goldpen) > sustained(byId.marker), 'goldpen strongest spray');
assert.ok(sustained(byId.calculator) > sustained(byId.rulerSniper), 'calculator beats sniper sustained');
assert.ok(byId.calculator.stats.headshot >= 120, 'calculator headshot payoff');
assert.ok(byId.crayon.stats.pellets === 3 && byId.stapler.stats.pellets === 4, 'new scatter pellets');
// primary-only: shop + loadout fill from PRIMARIES only (melee stays removed)
assert.ok(html.includes("fill('shopPrimaryGrid',PRIMARIES,true)"), 'shop primaries');
assert.ok(html.includes("fill('primaryGrid',PRIMARIES,selPrimary"), 'loadout primaries');
assert.ok(!html.includes("fill('shopMeleeGrid'") && !html.includes("fill('meleeGrid'"), 'no melee grid');
// whats-new mentions the new weapons for dih retest
assert.ok(html.includes('黃金鋼筆加農炮 $25,000'), 'whats-new weapons');
console.log('v2220 weapons ok:', PRIMARIES.map(w => `${w.name} $${w.price} dps${sustained(w).toFixed(0)}`).join(' · '));
