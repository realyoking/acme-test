// v0.22.4: nerf 周老師 + Mrs Lee bosses (~25% HP/dmg), signature ults kept
import fs from 'node:fs';
import assert from 'node:assert';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const boss = fs.readFileSync(new URL('../boss3d.js', import.meta.url), 'utf8');

assert.ok(html.includes("window.ACME_VERSION='0.22.11'"), 'version bumped');
// 周老師 1875/21/29 -> 1400/16/22 ; Mrs Lee 2550/24/34 -> 1900/18/25
assert.ok(html.includes('hp:1400,throwDmg:16,rageDmg:22'), 'zhou nerfed');
assert.ok(html.includes('hp:1400,throwDmg:14,rageDmg:20'), 'mrslee nerfed (v0.22.11 further)');
assert.ok(!html.includes('hp:1875'), 'old zhou HP gone');
assert.ok(!html.includes('hp:2550'), 'old mrslee HP gone');
// Billy / WindSon untouched
assert.ok(html.includes('hp:750,throwDmg:13,rageDmg:18'), 'billy softened v0.22.11');
assert.ok(html.includes('hp:1350,throwDmg:18,rageDmg:25'), 'windson unchanged');
// signature 大招 kept
assert.ok(html.includes("ultKind:'top'") && html.includes('去馬鞍山轉爆旋陀螺'), 'zhou ult kept');
assert.ok(html.includes("ultKind:'paperRain'") && html.includes('0 分測驗卷雨'), 'mrslee ult kept');
assert.ok(boss.includes('f <= 0.20 ? 2 : f <= 0.50 ? 1'), 'ult at 50%/20% HP');
assert.ok(boss.includes("boss.pending = { kind: 'ult', at: 1.1 }"), 'ult 1.1s telegraph');

console.log('v224-boss-nerf: all ok');
