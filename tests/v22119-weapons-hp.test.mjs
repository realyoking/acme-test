// v0.22.123 staging: oofsharkcat 更勁武器 + 角色血量升級
import fs from 'node:fs'; import assert from 'node:assert';
const root=new URL('../',import.meta.url);
const html=fs.readFileSync(new URL('index.html',root),'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('version.json',root),'utf8')).version,'0.22.123');
assert.ok(html.includes("window.ACME_VERSION='0.22.123'"));
assert.ok(html.includes('v0.22.123 切換'));
const versions=JSON.parse(fs.readFileSync(new URL('versions.json',root),'utf8')).versions;
assert.equal(versions[0].version,'0.22.123'); assert.equal(versions[0].path,'./');
assert.ok(versions.some(v=>v.version==='0.22.118'&&v.path==='versions/v0.22.118/'),'v0.22.118 snapshot listed');
assert.ok(html.includes("{version:'0.22.118',label:'v0.22.118（測試版）',path:'versions/v0.22.118/'}"),'fallback lists snapshot');
// parse PRIMARIES entries
const seg=html.slice(html.indexOf('var PRIMARIES=['),html.indexOf('var MELEES=['));
const weapons=[...seg.matchAll(/\{id:'(\w+)',price:(\d+)(?:,unlock:(\d+))?,icon:'([^']+)',name:'([^']+)',rar:'[^']+',desc:'([^']+)',\s*stats:\{dmg:(\d+),headshot:(\d+),rate:([\d.]+),spread:([\d.]+),pellets:(\d+),mag:(\d+),reloadTime:(\d+)/g)]
  .map(m=>({id:m[1],price:+m[2],unlock:m[3]?+m[3]:0,name:m[5],desc:m[6],dmg:+m[7],head:+m[8],rate:+m[9],pellets:+m[11],mag:+m[12],reload:+m[13]}));
assert.equal(weapons.length,13,'10 old + 3 new primaries: '+weapons.map(w=>w.id));
for(let i=1;i<weapons.length;i++)assert.ok(weapons[i].price>weapons[i-1].price,'price sorted '+weapons[i].id);
const byId=Object.fromEntries(weapons.map(w=>[w.id,w]));
// old balance untouched
assert.equal(byId.pencil.price,0); assert.equal(byId.goldpen.price,25000); assert.equal(byId.goldpen.dmg,45);
assert.ok(html.includes('playerHp:150,hp:180'),'Billy HP180/player150 unchanged');
// new tier gated + desc matches stats
for(const [id,price,unlock] of [['telescope',38000,35000],['backpack',65000,60000],['trophy',120000,100000]]){
  const w=byId[id]; assert.ok(w,id); assert.equal(w.price,price); assert.equal(w.unlock,unlock);
  assert.ok(w.desc.includes('傷害 '+w.dmg)&&w.desc.includes('爆頭 '+w.head),id+' desc matches stats');
}
const dps=w=>w.dmg*w.pellets*w.mag/(w.rate*w.mag+w.reload/1000);
assert.ok(dps(byId.trophy)>dps(byId.goldpen),'trophy strongest sustained DPS '+dps(byId.trophy).toFixed(1)+' > goldpen '+dps(byId.goldpen).toFixed(1));
assert.ok(byId.telescope.head>byId.calculator.head,'telescope best headshot');
assert.ok(byId.backpack.pellets===2&&dps(byId.backpack)>dps(byId.goldpen),'backpack burst tier');
// gating wiring shop + loadout
for(const t of ['w.unlock&&ty.earned<w.unlock','累積賺夠 $','未解鎖：累積賺夠'])
  assert.ok(html.includes(t),'unlock wiring: '+t);
// HP upgrade
for(const t of ['hpLv:0','ty.hpLv=Math.max(0,Math.min(5','HP_UPGRADE_MAX=5,HP_PER_LEVEL=20',
  'function playerHpBonus()','5000*Math.pow(2,l)','id="shopHpGrid"','角色血量升級',
  'scale.playerHp+playerHpBonus()','含血量升級 +'])
  assert.ok(html.includes(t),'hp wiring: '+t);
assert.deepEqual([0,1,2,3,4].map(l=>5000*2**l),[5000,10000,20000,40000,80000]);
// whats-new complete
const wn=html.slice(html.indexOf('window.ACME_WHATS_NEW='),html.indexOf('window.acmeWhatsNewKey'));
for(const t of ['天文望遠鏡狙擊炮','$38,000','書包火箭炮','$65,000','帝國獎盃加農炮','$120,000',
  '角色血量','+20','Lv5','88 段','v0.22.123（最新測試版）同 v0.22.122 快照'])
  assert.ok(wn.includes(t),'whats-new: '+t);
console.log('v22119 weapons+hp ok, trophy dps',dps(byId.trophy).toFixed(1));
