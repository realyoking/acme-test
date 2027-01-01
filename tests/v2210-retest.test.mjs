// v0.22.11 staging: dih retest 2027-01-01 fixes
import fs from 'node:fs'; import assert from 'node:assert';
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const boss=fs.readFileSync(new URL('../boss3d.js',import.meta.url),'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('../version.json',import.meta.url),'utf8')).version,'0.22.11');
assert.ok(html.includes("window.ACME_VERSION='0.22.11'"));
// Billy softened for Lv1, Mrs Lee v0.22.9 nerf kept
assert.ok(html.includes('hp:750,throwDmg:13,rageDmg:18,moveSpeed:3.9,rageSpeed:5.5,throwMs:1650,rageThrowMs:1050'),'billy softened');
assert.ok(html.includes('hp:1400,throwDmg:14,rageDmg:20'),'mrslee nerf kept');
assert.ok(boss.includes('hp: 750, throwDmg: 13'),'boss3d default billy matches');
// ammo: mag in payload, shot flag, instant tap shot, x/mag display + low/pulse
assert.ok(boss.includes('shot: true')&&boss.includes('mag: weapon.mag'),'ammo payload');
assert.ok(boss.includes('shoot(clock.elapsedTime);'),'instant first shot on tap');
assert.ok(html.includes("h.ammo+' / '+(h.mag||h.ammo)"),'ammo x/mag display');
assert.ok(html.includes('#ammoBox.low')&&html.includes('#ammoBox.shot'),'ammo low/pulse styles');
// graphics label unified, no 完整畫質 wording
assert.ok(!html.includes('完整畫質'),'no inconsistent gfx label');
assert.ok(html.includes('高畫質 / 慳電模式 · 撳一下切換'),'gfx label unified');
assert.ok(html.includes("off?'慳電模式':'高畫質'"),'gfx pill wording');
// quiz combo: shows from 1, both quiz paths increment/render
assert.ok(html.includes("combo.classList.toggle('show',(actStreak||0)>=1)"),'combo shows from 1');
assert.ok(html.includes('actStreak=(actStreak||0)+1;'),'tyQuiz increments combo');
assert.ok(html.includes('activeRender();\n      actGain'),'actAnswer renders combo immediately');
// money HUD: all coin pills synced in renderTy
for(const id of ['tyMarketCoins','tyStaffCoins','tyMissionCoins','tyModesCoins','tyWeaponCoins','stCoins'])
  assert.ok(html.includes("'"+id+"'"),'money pill synced '+id);
console.log('v2210-retest ok');
