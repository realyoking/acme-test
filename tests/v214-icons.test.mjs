// v0.21.12: Denji glossy icon set + popup overlay patch.
import fs from 'node:fs';
import assert from 'node:assert';
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
assert.ok(html.includes('v0.22.12'), 'version bumped');
assert.ok(html.includes('.act-overlay{position:absolute;inset:0;z-index:30;background:rgba(4,10,26,.72);'), 'overlay above students/HUD, darker backdrop');
for (const n of ['icon-book','icon-boss','icon-fix','icon-homework','icon-quiz','icon-recruit','coins']) {
  assert.ok(html.includes('assets/'+n+'.webp?v=0.22.12'), n+' cache-busted');
  const buf = fs.readFileSync(new URL('../assets/'+n+'.webp', import.meta.url));
  assert.ok(buf.length > 5000 && buf.subarray(0,4).toString() === 'RIFF', n+' is a real webp');
}
console.log('v214 icons ok');
