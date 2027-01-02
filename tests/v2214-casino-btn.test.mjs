// v0.22.14 staging: handteacher6 "make the casino a button" — Casino gets
// its own prominent paper-sticker button in the classroom (left side above
// the action grid, mirroring 改功課 on the right, covering no controls);
// tapping it opens the 校簿 shop page straight at the luck wheel.
import fs from 'node:fs'; import assert from 'node:assert';
const root = new URL('../', import.meta.url);
const html = fs.readFileSync(new URL('index.html', root), 'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('version.json', root), 'utf8')).version, '0.22.21');
assert.ok(html.includes("window.ACME_VERSION='0.22.120'"));
// the button itself, labelled in both languages
assert.ok(html.includes('<button id="tyCasinoBtn" type="button" aria-label="開幸運輪盤 Casino">'), 'casino button present');
assert.ok(html.includes('🎰</span><span>Casino<small>幸運輪盤 · 撳嚟玩</small>'), 'casino button label');
// 校簿 paper-sticker style, left side, same baseline as 改功課 (right)
const css = html.match(/#tyCasinoBtn\{[^}]+\}/)[0];
assert.ok(css.includes('left:10px') && css.includes('bottom:calc(222px'), 'left, above action grid');
assert.ok(css.includes('assets/label-red.webp'), 'paper-sticker texture');
assert.ok(css.includes('min-height:52px'), 'comfy tap target');
// v0.22.15 superseded destination: tap opens the independent Casino
// screen, NOT the shop (handteacher6: "Don't put the casino game in shop")
assert.ok(html.includes("getElementById('tyCasinoBtn').addEventListener('click',openCasino)"), 'opens casino screen');
assert.ok(!html.includes("openBook('shop');\n    setTimeout(function(){var c=document.getElementById('casinoBox')"), 'no shop scroll');
assert.ok(html.includes('id="casinoScreen"') && html.includes('function casinoSpin'), 'casino intact');
console.log('v2214-casino-btn ok');
