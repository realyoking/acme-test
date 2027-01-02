// v0.22.123 staging: 員工一鍵培訓 in-page 校簿風確認框取代原生 confirm()
import fs from 'node:fs'; import assert from 'node:assert';
const root=new URL('../',import.meta.url);
const html=fs.readFileSync(new URL('index.html',root),'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('version.json',root),'utf8')).version,'0.22.123');
assert.ok(html.includes("window.ACME_VERSION='0.22.123'"));
assert.ok(html.includes('v0.22.123 切換'));
const versions=JSON.parse(fs.readFileSync(new URL('versions.json',root),'utf8')).versions;
assert.equal(versions[0].version,'0.22.123'); assert.equal(versions[0].path,'./');
assert.ok(versions.some(v=>v.version==='0.22.122'&&v.path==='versions/v0.22.122/'),'v0.22.122 snapshot listed');
assert.ok(html.includes("{version:'0.22.122',label:'v0.22.122（測試版）',path:'versions/v0.22.122/'}"),'fallback lists snapshot');
// in-page dialog, 校簿風, total cost + current coins, 確認/取消
for(const t of ['id="trainConfirmPop"','train-confirm-card','id="trainConfirmBody"',
  'id="trainConfirmYes"','✅ 確認','id="trainConfirmNo"','>取消<',
  "'總價 $'","'你而家有 $'",'確認先扣錢，取消唔扣、唔升級',
  'function confirmTrainTargets()','function cancelTrainConfirm()',
  'pendingTrain={targets:targets.slice()','已取消培訓，冇扣錢、冇升級'])
  assert.ok(html.includes(t),'dialog wiring: '+t);
// no native confirm left in staff training path
const trainFn=html.slice(html.indexOf('function doTrainTargets'),html.indexOf('function afterStaffChange'));
assert.ok(!trainFn.includes('confirm('),'doTrainTargets must not call native confirm');
assert.ok(trainFn.includes("pop.classList.add('show')"),'opens in-page dialog');
// confirm path: funds re-checked, exact deduct, full levels, pending cleared first
const confFn=html.slice(html.indexOf('function confirmTrainTargets'),html.indexOf('(function wireTrainConfirm'));
assert.ok(confFn.indexOf('closeTrainConfirm()')<confFn.indexOf('ty.coins-=p.cost'),'pending cleared before deduct (no double-tap)');
assert.ok(confFn.indexOf('if(ty.coins<p.cost)')<confFn.indexOf('ty.coins-=p.cost'),'funds re-checked at confirm');
assert.ok(confFn.includes('s.level+=p.levels')&&confFn.includes('afterStaffChange();'),'full levels + save');
// insufficient: toast shortfall, no partial (checked before dialog + at confirm)
assert.ok((html.match(/仲差 \$/g)||[]).length>=2,'shortfall toast present');
assert.ok(trainFn.indexOf('if(ty.coins<cost)')<trainFn.indexOf('pendingTrain='),'insufficient never opens dialog');
// cancel path touches neither coins nor levels
const cancelFn=html.slice(html.indexOf('function cancelTrainConfirm'),html.indexOf('function confirmTrainTargets'));
assert.ok(!cancelFn.includes('ty.coins')&&!cancelFn.includes('.level'),'cancel = no deduct, no level change');
// whats-new complete
const wn=html.slice(html.indexOf('window.ACME_WHATS_NEW='),html.indexOf('window.acmeWhatsNewKey'));
for(const t of ['校簿風彈窗','唔再用瀏覽器原生 confirm','✅ 確認','取消','唔夠錢','v0.22.123（最新測試版）同 v0.22.122 快照'])
  assert.ok(wn.includes(t),'whats-new: '+t);
console.log('v22123 train in-page confirm ok');
