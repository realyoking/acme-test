// v0.22.37 staging: dih v0.22.35 retest FAIL — 「科學展覽」not triggered
// at cash $116k / 7,168 students. Audit: trigger is ty.earned （累積收入）
// >= $160,000 AND served >= 2,950, sequential after 「歌唱比賽」
// ($130,000/2,450); cash != earned and earned was shown nowhere.
// Fix: 設定「劇情進度」debug (earned/coins/served/seen flags/next beat
// requirements+shortfall), bug report carries it, mission rewards count
// into earned.
import fs from 'node:fs'; import assert from 'node:assert'; import vm from 'node:vm';
const root = new URL('../', import.meta.url);
const html = fs.readFileSync(new URL('index.html', root), 'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('version.json', root), 'utf8')).version, '0.22.121');
assert.ok(html.includes("window.ACME_VERSION='0.22.121'"));
assert.ok(html.includes('v0.22.121 切換'), 'settings version pill');
const versions = JSON.parse(fs.readFileSync(new URL('versions.json', root), 'utf8')).versions;
assert.equal(versions[0].version, '0.22.121'); assert.equal(versions[0].path, './');
assert.ok(versions.some(v => v.version === '0.22.36' && v.path === 'versions/v0.22.36/'), 'v0.22.36 snapshot listed');
assert.ok(html.includes("{version:'0.22.36',label:'v0.22.36（測試版）',path:'versions/v0.22.36/'}"), 'fallback lists snapshot');
// wiring
for (const t of ['id="storyDebugRow"', 'id="storyDebug"', '劇情進度',
  '累積收入唔等於現金', 'function storyDebugInfo()', 'function renderStoryDebug()',
  'renderStoryDebug();if(window.AcmeAuth', 'acmeStoryDebugText',
  "ty.coins+=m.reward; ty.earned+=m.reward;",
  "['singingcontest','singingContestVisit',130000,2450]",
  "['sciencefair','scienceFairVisit',160000,2950]"])
  assert.ok(html.includes(t), 'debug wiring: ' + t);
const wn = html.slice(html.indexOf('window.ACME_WHATS_NEW='), html.indexOf('window.acmeWhatsNewKey'));
for (const needle of ['劇情進度', '科學展覽', '$160,000', '歌唱比賽', '累積收入'])
  assert.ok(wn.includes(needle), 'whats-new: ' + needle);

// --- run REAL story+debug code ---
const seg = html.slice(html.indexOf('  var STORY_BEATS=['), html.indexOf('  function normalizeTy(){'));
function harness(ty) {
  const sb = { ty, document: { getElementById: () => null } };
  vm.createContext(sb); vm.runInContext(seg, sb);
  return { info: () => vm.runInContext('storyDebugInfo()', sb),
           text: () => vm.runInContext('storyDebugText()', sb) };
}
const seenUpTo = (last) => {
  const ids = ['goal','billy','mrs','windson','zhou','tangzisen','gather','exameve',
    'examday','resultsday','graduation','newyear','firstquiz','parentsday',
    'sportsday','schooltrip','singingcontest','sciencefair','schoolanniversary','summercamp','openingceremony','mockexamweek','mockexamresults','finalsprint','formalexamweek','formalresultsday','furtherstudies','newbranch','branchprincipal','firstgraduates','alumniday','alumnimentor','overseastrip','intlschool','globalclassroom','edutechsummit','scholarship','scholarshipdinner','communitycenter','tutorcongress','edufund','edufundaward','fundsharing','fundexpansion','fundtour','fundtraining','fundgraduation','fundfirstclass','fundshowcase','fundstudentgrad','fundalumni','fundalumnireunion','fundalumniteaching','fundalumnisharing','fundalumnicommunity','fundalumnicommunityshowcase','fundalumnicommunityawards','fundalumnicommunitylegacy','fundalumnicommunitydinner','fundalumnicommunitynewyear','fundalumnicommunityopening','fundalumnicommunityfirstlesson','fundalumnicommunityfirstquiz','fundalumnicommunityparentsday','fundalumnicommunitysportsday','fundalumnicommunityschooltrip','fundalumnicommunitysingingcontest','fundalumnicommunitysciencefair','fundalumnicommunityschoolanniversary','fundalumnicommunitysummercamp','fundalumnicommunityopeningceremony','fundalumnicommunitymockexamweek','fundalumnicommunitymockexamresults','fundalumnicommunitymockexamawards'];
  const o = {}; for (const id of ids) { o[id] = 1; if (id === last) break; } return o;
};
// dih case: cash 116k, served 7168, earned unknown-but-below singing gate
{
  const h = harness({ coins: 116000, earned: 116000, served: 7168,
    storySeenMigrated: 1, storySeen: seenUpTo('schooltrip') });
  const d = h.info();
  assert.equal(d.next.beat, 'singingcontest', '歌唱比賽 queues before 科學展覽');
  assert.equal(d.next.ready, false);
  assert.equal(d.next.shortEarned, 14000, 'shortfall shown');
  assert.equal(d.next.shortServed, 0, 'students already past');
  assert.ok(h.text().includes('累積收入 $116,000'), 'debug text earned');
  assert.ok(h.text().includes('下一段「歌唱比賽」'), 'debug text next');
}
// singing seen + earned past 160k: science fair ready
{
  const h = harness({ coins: 116000, earned: 165000, served: 7168,
    storySeenMigrated: 1, storySeen: seenUpTo('singingcontest') });
  const d = h.info();
  assert.equal(d.next.beat, 'sciencefair');
  assert.equal(d.next.ready, true, 'ready despite cash < 160k (earned is the gate)');
  assert.ok(h.text().includes('已達標'), 'ready text');
}
// all seen
{
  const h = harness({ coins: 1, earned: 999999, served: 9999,
    storySeenMigrated: 1, storySeen: seenUpTo('fundalumnicommunitymockexamawards') });
  assert.equal(h.info().next, null);
  assert.ok(h.text().includes('全部睇完'));
}
console.log('v2237 story debug ok');
