// v0.22.4: icons sometimes blank — every critical icon preloaded (head +
// loading list), versioned consistently, and never-blank emoji fallback.
import fs from 'node:fs';
import assert from 'node:assert';
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const school = fs.readFileSync(new URL('../school.js', import.meta.url), 'utf8');
assert.ok(html.includes("window.ACME_VERSION='0.22.123'"), 'version bumped');
const icons = ['icon-homework','icon-quiz','icon-recruit','icon-book',
  'icon-boss','icon-fix','coins','school-logo-shield'];
for (const n of icons) {
  const src = `assets/${n}.webp?v=0.22.12`;
  assert.ok(html.includes(`<link rel="preload" as="image" href="${src}">`),
    n + ' head-preloaded with matching version query');
  assert.ok(html.includes(`{src:'${src}'`), n + ' in loading preload list');
  assert.ok(html.includes(`src="${src}"`), n + ' img src versioned');
  const buf = fs.readFileSync(new URL('../assets/'+n+'.webp', import.meta.url));
  assert.ok(buf.length > 5000 && buf.subarray(0,4).toString() === 'RIFF',
    n + ' is a real webp');
}
// fallback guard: capture-phase error listener, one retry, emoji swap
assert.ok(html.includes('window.acmeIconFail=function(img)'), 'icon guard defined');
assert.ok(html.includes("document.addEventListener('error'"), 'capture error listener');
assert.ok(html.includes('iconRetried') && html.includes("src.split('?')[0]"),
  'retry once without query');
assert.ok(html.includes("span.className='icon-fallback'"), 'emoji fallback swap');
assert.ok(html.includes('.icon-fallback{'), 'fallback CSS sized');
for (const e of ['📚','📝','🎒','📖','⚔️','🔧','🪙','🏫'])
  assert.ok(html.includes(e), 'fallback emoji ' + e);
// school.js dynamic icons versioned + fallback-tagged (were unversioned)
assert.ok(school.includes('assets/coins.webp?v=0.22.12'), 'school coins versioned');
assert.ok(school.includes('assets/school-logo-shield.webp?v=0.22.12'),
  'school shield versioned');
assert.ok(!school.includes('src="assets/coins.webp"'), 'no unversioned school coins');
console.log('v223 icons ok');
