import fs from 'node:fs'; import assert from 'node:assert';
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('../version.json',import.meta.url),'utf8')).version,'0.22.21');
assert.ok(html.includes("window.ACME_VERSION='0.22.112'"));
for(const [id,base,fee] of [['onlinecourse',8000,25],['examcamp',18000,45],['franchise',40000,90],['aiplatform',90000,220]]){
 assert.ok(html.includes(`upCost(${base},'${id}')`),id); assert.ok(html.includes(`lv('${id}')*${fee}`),id+' fee');}
assert.ok(html.includes('id="casinoScreen"')&&html.includes('function casinoSpin'));
const m=html.match(/CASINO_TABLE=\[(.+?)\];/); const rows=[...m[1].matchAll(/\[([\d.]+),([\d.]+),/g)].map(x=>[+x[1],+x[2]]);
assert.equal(rows.reduce((a,r)=>a+r[1],0),100,'weights 100');
const ev=rows.reduce((a,r)=>a+r[0]*r[1]/100,0); assert.ok(ev<1&&ev>0.7,'EV sink '+ev);
console.log('v227-batch2 ok EV='+ev.toFixed(3));
