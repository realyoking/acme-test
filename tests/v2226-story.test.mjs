// v0.22.26 staging: handteacher6 more 劇情 — 「放榜日」 results-day beat
// after 「考試當日」, same checkStory system.
import fs from 'node:fs'; import assert from 'node:assert';
const root = new URL('../', import.meta.url);
const html = fs.readFileSync(new URL('index.html', root), 'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('version.json', root), 'utf8')).version, '0.22.26');
assert.ok(html.includes("window.ACME_VERSION='0.22.26'"));
assert.ok(html.includes('v0.22.26 切換'), 'settings version pill');
const versions = JSON.parse(fs.readFileSync(new URL('versions.json', root), 'utf8')).versions;
assert.equal(versions[0].version, '0.22.26'); assert.equal(versions[0].path, './');
assert.ok(versions.some(v => v.version === '0.22.25' && v.path === 'versions/v0.22.25/'), 'v0.22.25 snapshot listed');
assert.ok(html.includes("{version:'0.22.25',label:'v0.22.25（測試版）',path:'versions/v0.22.25/'}"), 'fallback lists snapshot');
// wiring: flag, threshold above examday, dispatch, order after examday
for (const t of ['RESULTS_DAY','resultsDayVisit:false',"beat='resultsday'",
  'ty.earned>=28000&&ty.served>=680','startDialogue(RESULTS_DAY'])
  assert.ok(html.includes(t), 'story wiring: ' + t);
assert.ok(html.indexOf("beat='examday'") < html.indexOf("beat='resultsday'"), 'results day after exam day');
// content: tangzisen + billy + mrslee speak, choice, clean end, known lines
const block = html.slice(html.indexOf('var RESULTS_DAY'), html.indexOf('];', html.indexOf('var RESULTS_DAY')));
assert.ok(block.includes('choices:['), 'RESULTS_DAY has a choice');
assert.ok(block.includes('end:true'), 'RESULTS_DAY ends cleanly');
for (const who of ["who:'tangzisen'","who:'billy'","who:'mrslee'"])
  assert.ok(block.includes(who), 'results day speaker ' + who);
for (const t of ['放榜日','唐子深紀念書院','如是者','100 分'])
  assert.ok(block.includes(t), 'story content: ' + t);
const wn = html.slice(html.indexOf('window.ACME_WHATS_NEW='), html.indexOf('window.acmeWhatsNewKey'));
for (const needle of ['放榜日','$28,000','680'])
  assert.ok(wn.includes(needle), 'whats-new: ' + needle);
console.log('v2226 story ok');
