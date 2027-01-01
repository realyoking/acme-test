// v0.21.12: Denji simple icon set (YK approved), coins reverted to original.
import fs from 'node:fs';
import assert from 'node:assert';
import crypto from 'node:crypto';
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
assert.ok(html.includes('v0.22.12'), 'version bumped');
for (const n of ['icon-book','icon-boss','icon-fix','icon-homework','icon-quiz','icon-recruit','coins']) {
  assert.ok(html.includes('assets/'+n+'.webp?v=0.22.12'), n+' cache-busted');
  const buf = fs.readFileSync(new URL('../assets/'+n+'.webp', import.meta.url));
  assert.ok(buf.length > 5000 && buf.subarray(0,4).toString() === 'RIFF', n+' is a real webp');
}
const coins = fs.readFileSync(new URL('../assets/coins.webp', import.meta.url));
assert.strictEqual(crypto.createHash('md5').update(coins).digest('hex'),
  '9c7ffc258e9bbd09008c478418817de9', 'coins is the pre-v0.21.4 original');
console.log('v215 simple icons ok');
