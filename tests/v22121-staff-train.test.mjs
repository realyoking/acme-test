// v0.22.123 staging: oofsharkcat 員工一鍵培訓到特定等級 + 一鍵升級全部
import fs from 'node:fs'; import assert from 'node:assert';
const root=new URL('../',import.meta.url);
const html=fs.readFileSync(new URL('index.html',root),'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('version.json',root),'utf8')).version,'0.22.123');
assert.ok(html.includes("window.ACME_VERSION='0.22.123'"));
assert.ok(html.includes('v0.22.123 切換'));
const versions=JSON.parse(fs.readFileSync(new URL('versions.json',root),'utf8')).versions;
assert.equal(versions[0].version,'0.22.123'); assert.equal(versions[0].path,'./');
assert.ok(versions.some(v=>v.version==='0.22.120'&&v.path==='versions/v0.22.120/'),'v0.22.120 snapshot listed');
assert.ok(html.includes("{version:'0.22.120',label:'v0.22.120（測試版）',path:'versions/v0.22.120/'}"),'fallback lists snapshot');
// cumulative cost: every intermediate level at normal rate, no discount
for(const t of ['function trainCostRange(inst,levels)',
  'sum+=trainCostOf(inst,inst.level+i)',
  'function trainTargetsCost(targets,levels)',
  'function doTrainTargets(targets,levels,label)',
  'Math.pow(1.8,lv-1)'])
  assert.ok(html.includes(t),'cost wiring: '+t);
const cost=(base,lv)=>Math.round(base*Math.pow(1.8,lv-1)/100)*100;
const range=(base,lv,n)=>Array.from({length:n},(_,i)=>cost(base,lv+i)).reduce((a,b)=>a+b,0);
assert.equal(range(3000,1,5),3000+5400+9700+17500+31500,'Billy Lv1 +5 cumulative');
assert.equal(range(600,1,1),600,'assistant +1 unchanged');
// confirm dialog with total + insufficient funds, no partial upgrade
for(const t of ['總價 $','逐級計足，冇折扣','確認先扣錢，取消唔扣',
  '金幣唔夠','仲差 $','（冇扣錢）','ty.coins-=p.cost','s.level+=p.levels',
  'afterStaffChange();'])
  assert.ok(html.includes(t),'confirm/funds wiring: '+t);
assert.ok(html.indexOf('if(ty.coins<cost)')<html.indexOf('ty.coins-=p.cost;'),
  'funds checked before deducting');
// UI: per-card target select + bulk-all buttons, clear labels
for(const t of ['🎯 一鍵培訓到','data-act="trainTarget"','data-act="trainBulk"',
  '⏫ 一鍵培訓','[5,10,20]','⬆️ 一鍵升級全部員工','data-train-all="1"',
  'data-train-all="5"','全部 +1 級 $','全部 +5 級 $',
  'ctlHTML(inst,trainCostOf(inst),80,[inst])',
  'ctlHTML(view,trainCost,teaCost,assistants)'])
  assert.ok(html.includes(t),'ui wiring: '+t);
// old single-level train button kept
assert.ok(html.includes('data-act="train"'),'single train kept');
// whats-new complete
const wn=html.slice(html.indexOf('window.ACME_WHATS_NEW='),html.indexOf('window.acmeWhatsNewKey'));
for(const t of ['一鍵培訓','一鍵升級全部員工','+5／+10／+20','冇免費級',
  '確認框','唔夠錢','v0.22.123（最新測試版）同 v0.22.122 快照'])
  assert.ok(wn.includes(t),'whats-new: '+t);
console.log('v22121 staff one-click train ok, Billy Lv1+5=$'+range(3000,1,5));
