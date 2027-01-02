// v0.22.26 staging: handteacher6 more 劇情 — 「放榜日」 results-day beat
// after 「考試當日」, same checkStory system.
import fs from 'node:fs'; import assert from 'node:assert';
const root = new URL('../', import.meta.url);
const html = fs.readFileSync(new URL('index.html', root), 'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('version.json', root), 'utf8')).version, '0.22.117');
assert.ok(html.includes("window.ACME_VERSION='0.22.117'"));
assert.ok(html.includes('v0.22.117 切換'), 'settings version pill');
const versions = JSON.parse(fs.readFileSync(new URL('versions.json', root), 'utf8')).versions;
assert.equal(versions[0].version, '0.22.117'); assert.equal(versions[0].path, './');
assert.ok(versions.some(v => v.version === '0.22.27' && v.path === 'versions/v0.22.27/'), 'v0.22.27 snapshot listed');
assert.ok(html.includes("{version:'0.22.27',label:'v0.22.27（測試版）',path:'versions/v0.22.27/'}"), 'fallback lists snapshot');
// wiring: flag, threshold above examday, dispatch, order after examday
for (const t of ['RESULTS_DAY','resultsDayVisit:false',
  "['resultsday','resultsDayVisit',28000,680]","case 'resultsday':return [RESULTS_DAY,'返去經營'];"])
  assert.ok(html.includes(t), 'story wiring: ' + t);
assert.ok(html.indexOf("'examday','examDayVisit'") < html.indexOf("'resultsday','resultsDayVisit'"), 'results day after exam day');
// content: tangzisen + billy + mrslee speak, choice, clean end, known lines
const block = html.slice(html.indexOf('var RESULTS_DAY'), html.indexOf('];', html.indexOf('var RESULTS_DAY')));
assert.ok(block.includes('choices:['), 'RESULTS_DAY has a choice');
assert.ok(block.includes('end:true'), 'RESULTS_DAY ends cleanly');
for (const who of ["who:'tangzisen'","who:'billy'","who:'mrslee'"])
  assert.ok(block.includes(who), 'results day speaker ' + who);
for (const t of ['放榜日','唐子深紀念書院','如是者','100 分'])
  assert.ok(block.includes(t), 'story content: ' + t);
const wn = html.slice(html.indexOf('window.ACME_WHATS_NEW='), html.indexOf('window.acmeWhatsNewKey'));
for (const needle of ['劇情進度','科學展覽','$160,000','累積收入'])
  assert.ok(wn.includes(needle), 'whats-new: ' + needle);
console.log('v2226 story ok');
