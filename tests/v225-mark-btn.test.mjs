// v0.22.5: 改功課 floating button shrunk (handteacher6 "this too big")
import fs from 'node:fs';
import assert from 'node:assert';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const version = JSON.parse(fs.readFileSync(new URL('../version.json', import.meta.url), 'utf8'));

assert.equal(version.version, '0.22.21', 'version.json bumped');
assert.ok(html.includes("window.ACME_VERSION='0.22.104'"), 'ACME_VERSION bumped');
assert.ok(!html.includes('?v=0.22.5'), 'no stale cache-busters in index');

// compact pill: 44px tappable, no subtitle line
const css = html.match(/#actMarkBtn\{[^}]+\}/)[0];
assert.ok(css.includes('min-height:44px'), 'tappable >=44px tall');
assert.ok(css.includes('min-width:44px'), 'tappable >=44px wide');
assert.ok(css.includes('border-radius:999px'), 'pill shape');
assert.ok(css.includes('font-size:14px'), 'smaller label');
assert.ok(!html.includes('#actMarkBtn small'), 'subtitle CSS gone');
assert.ok(!html.includes('改功課<small>'), 'subtitle line removed from button');

// icon + label + badge count kept, click handler intact
assert.ok(html.includes('aria-label="改功課，撳嚟快速批改賺錢">📝 改功課<span class="badge" id="actMarkCount">0</span>'),
  'icon+label+badge present');
const badge = html.match(/#actMarkBtn \.badge\{[^}]+\}/)[0];
assert.ok(badge.includes('min-width:22px') && badge.includes('height:22px'), 'badge visible size');
assert.ok(html.includes("actEl('actMarkBtn').addEventListener('click',actStartMarking)"), 'click handler intact');
assert.ok(html.includes("actEl('actMarkCount').textContent=ty.markPapers"), 'badge count updates');

// similar floating buttons checked, unchanged on purpose
assert.ok(html.includes('.act-bubble{position:absolute;') && html.includes('width:52px;height:52px'),
  'hand-raise bubble stays 52px gameplay target');
assert.ok(html.includes('.st-act{border:2.5px solid #1c2340;border-radius:16px;padding:11px 18px'),
  'street action stack unchanged');

console.log('v225-mark-btn: all ok');
