import fs from 'node:fs'; import assert from 'node:assert';
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('../version.json',import.meta.url),'utf8')).version,'0.22.21');
assert.ok(html.includes("window.ACME_VERSION='0.22.104'"));
assert.ok(html.includes('倍數 ×0–×50'),'casino multiplier range in description');
for(const id of ['goldstatue','vipwing','empirecrown','onlinecourse','examcamp','franchise','aiplatform'])
  assert.ok(html.includes(`{id:'${id}',max:10,`),id+' Lv cap');
assert.ok(html.includes("' Lv'+l+'/'+item.max"),'card shows Lv/max');
assert.ok(html.includes('immediate staff UI'),'staff renders first in afterStaffChange');
assert.ok(html.includes('[renderStaff,renderShop,renderMissions,activeRender,renderModeHud]'),'renderers isolated, staff first');
assert.ok(html.includes('reflect toggle instantly'),'auto-staff toggle updates instantly');
console.log('v228-retest ok');
