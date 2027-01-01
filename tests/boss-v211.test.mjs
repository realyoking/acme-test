// v0.21.12: boss HP at 3/4, signature ults, double jump
import fs from 'node:fs';
import assert from 'node:assert';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const boss = fs.readFileSync(new URL('../boss3d.js', import.meta.url), 'utf8');

assert.ok(html.includes('v0.22.11'), 'version bumped');
for (const hp of [750, 1350, 1400, 1400])
  assert.ok(html.includes('hp:' + hp + ',throwDmg:'), 'boss HP ' + hp);
for (const [kind, name] of [
  ['struggle', '掙扎！罰抄三次'],
  ['tornado', '風的兒子 · 實驗旋風'],
  ['top', '去馬鞍山轉爆旋陀螺'],
  ['paperRain', '0 分測驗卷雨'],
]) {
  assert.ok(html.includes("ultKind:'" + kind + "'"), 'ult config ' + kind);
  assert.ok(html.includes(name), 'ult name ' + name);
  assert.ok(boss.includes("kind === '" + kind + "'") || kind === 'struggle',
    'ult pattern ' + kind);
}
assert.ok(html.includes('ultKind:t.ultKind'), 'ult passed to boss engine');
assert.ok(html.includes('h.ult'), 'ult HUD banner');
assert.ok(boss.includes('f <= 0.20 ? 2 : f <= 0.50 ? 1'), 'ult at 50%/20% HP');
assert.ok(boss.includes("boss.pending = { kind: 'ult', at: 1.1 }"), 'ult 1.1s telegraph');
assert.ok(boss.includes('function throwTop'), 'spinning tops exist');
assert.ok(boss.includes('jumps < 2'), 'double jump allowed');
assert.ok(boss.includes('jumps = 0'), 'jumps reset on landing/reset');

console.log('boss-v211: all ok');
