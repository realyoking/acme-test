// v0.22.10: Mrs Lee nerf (real.yoking: friend can't win) — HP/dmg/speed down, ult kept
import fs from 'node:fs'; import assert from 'node:assert';
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const boss=fs.readFileSync(new URL('../boss3d.js',import.meta.url),'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('../version.json',import.meta.url),'utf8')).version,'0.22.10');
assert.ok(html.includes("window.ACME_VERSION='0.22.10'"));
assert.ok(html.includes('hp:1400,throwDmg:14,rageDmg:20,moveSpeed:4.4,rageSpeed:6.0,throwMs:1300,rageThrowMs:850'),'mrslee nerfed stats');
assert.ok(!html.includes('hp:1900'),'old mrslee HP gone');
// other bosses unchanged
assert.ok(html.includes('hp:750,throwDmg:13,rageDmg:18'),'billy softened v0.22.10 (was 900/16/22 in v0.22.9)');
assert.ok(html.includes('hp:1350,throwDmg:18,rageDmg:25'),'windson unchanged');
assert.ok(html.includes('hp:1400,throwDmg:16,rageDmg:22'),'zhou unchanged');
// signature ult kept
assert.ok(html.includes("ultKind:'paperRain'")&&html.includes('0 分測驗卷雨'),'mrslee ult kept');
assert.ok(boss.includes('f <= 0.20 ? 2 : f <= 0.50 ? 1'),'ult at 50%/20% HP');
assert.ok(boss.includes("boss.pending = { kind: 'ult', at: 1.1 }"),'ult 1.1s telegraph');
console.log('v229-mrslee-nerf ok');
