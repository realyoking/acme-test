// v0.22.25 staging: handteacher6 more 劇情 — 「考試當日」 exam-day beat
// after 「考試前夕」, same checkStory system.
import fs from 'node:fs'; import assert from 'node:assert';
const root = new URL('../', import.meta.url);
const html = fs.readFileSync(new URL('index.html', root), 'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('version.json', root), 'utf8')).version, '0.22.123');
assert.ok(html.includes("window.ACME_VERSION='0.22.123'"));
assert.ok(html.includes('v0.22.123 切換'), 'settings version pill');
const versions = JSON.parse(fs.readFileSync(new URL('versions.json', root), 'utf8')).versions;
assert.equal(versions[0].version, '0.22.123'); assert.equal(versions[0].path, './');
assert.ok(versions.some(v => v.version === '0.22.24' && v.path === 'versions/v0.22.24/'), 'v0.22.24 snapshot listed');
assert.ok(html.includes("{version:'0.22.24',label:'v0.22.24（測試版）',path:'versions/v0.22.24/'}"), 'fallback lists snapshot');
// wiring: flag, threshold above exameve, dispatch, order after exameve
for (const t of ['EXAM_DAY','examDayVisit:false',
  "['examday','examDayVisit',22000,520]","case 'examday':return [EXAM_DAY,'返去經營'];"])
  assert.ok(html.includes(t), 'story wiring: ' + t);
assert.ok(html.indexOf("'exameve','examEveVisit'") < html.indexOf("'examday','examDayVisit'"), 'exam day after exam eve');
// content: tangzisen + billy + mrslee speak, choice, clean end, known lines
const block = html.slice(html.indexOf('var EXAM_DAY'), html.indexOf('];', html.indexOf('var EXAM_DAY')));
assert.ok(block.includes('choices:['), 'EXAM_DAY has a choice');
assert.ok(block.includes('end:true'), 'EXAM_DAY ends cleanly');
for (const who of ["who:'tangzisen'","who:'billy'","who:'mrslee'"])
  assert.ok(block.includes(who), 'exam day speaker ' + who);
for (const t of ['考試當日','唐子深紀念書院','先除後乘','冇交白卷'])
  assert.ok(block.includes(t), 'story content: ' + t);
const wn = html.slice(html.indexOf('window.ACME_WHATS_NEW='), html.indexOf('window.acmeWhatsNewKey'));
for (const needle of ['劇情進度','科學展覽','$160,000','累積收入'])
  assert.ok(wn.includes(needle), 'whats-new: ' + needle);
console.log('v2225 story ok');
