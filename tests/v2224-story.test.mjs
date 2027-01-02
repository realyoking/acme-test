// v0.22.24 staging: handteacher6 asked where update — two new story beats
// after 唐子森 (teachers gather + exam eve), same checkStory system.
import fs from 'node:fs'; import assert from 'node:assert';
const root = new URL('../', import.meta.url);
const html = fs.readFileSync(new URL('index.html', root), 'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('version.json', root), 'utf8')).version, '0.22.100');
assert.ok(html.includes("window.ACME_VERSION='0.22.100'"));
assert.ok(html.includes('v0.22.100 切換'), 'settings version pill');
const versions = JSON.parse(fs.readFileSync(new URL('versions.json', root), 'utf8')).versions;
assert.equal(versions[0].version, '0.22.100'); assert.equal(versions[0].path, './');
assert.ok(versions.some(v => v.version === '0.22.24' && v.path === 'versions/v0.22.24/'), 'v0.22.24 snapshot listed');
assert.ok(html.includes("{version:'0.22.24',label:'v0.22.24（測試版）',path:'versions/v0.22.24/'}"), 'fallback lists snapshot');
// wiring: flags, thresholds, dispatch, order after tangzisen
for (const t of ['TEACHERS_GATHER','EXAM_EVE','teachersGatherVisit:false','examEveVisit:false',
  "['gather','teachersGatherVisit',11000,260]","['exameve','examEveVisit',16000,380]",
  "case 'gather':return [TEACHERS_GATHER,'返去經營'];","case 'exameve':return [EXAM_EVE,'返去經營'];"])
  assert.ok(html.includes(t), 'story wiring: ' + t);
assert.ok(html.indexOf("'tangzisen','tangzisenVisit'") < html.indexOf("'gather','teachersGatherVisit'"), 'gather after tangzisen');
assert.ok(html.indexOf("'gather','teachersGatherVisit'") < html.indexOf("'exameve','examEveVisit'"), 'exam eve after gather');
// content: all five characters speak, choices, clean end, known lines
for (const name of ['TEACHERS_GATHER','EXAM_EVE']) {
  const block = html.slice(html.indexOf('var ' + name), html.indexOf('];', html.indexOf('var ' + name)));
  assert.ok(block.includes('choices:['), name + ' has a choice');
  assert.ok(block.includes('end:true'), name + ' ends cleanly');
}
const gather = html.slice(html.indexOf('var TEACHERS_GATHER'), html.indexOf('var EXAM_EVE'));
for (const who of ["who:'mrslee'","who:'billy'","who:'windson'","who:'zhou'"])
  assert.ok(gather.includes(who), 'gather speaker ' + who);
for (const t of ['去馬鞍山轉爆旋陀螺','先除後乘','唐子深紀念書院',"who:'tangzisen'"])
  assert.ok(html.includes(t), 'story content: ' + t);
const wn = html.slice(html.indexOf('window.ACME_WHATS_NEW='), html.indexOf('window.acmeWhatsNewKey'));
for (const needle of ['劇情進度','科學展覽','$160,000','累積收入'])
  assert.ok(wn.includes(needle), 'whats-new: ' + needle);
console.log('v2224 story ok');
