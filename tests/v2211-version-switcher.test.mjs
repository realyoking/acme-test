// v0.22.12 (handteacher6): staging version switcher + 返補習社 overlap fix.
import fs from 'node:fs'; import assert from 'node:assert';
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const school = fs.readFileSync(new URL('../school.js', import.meta.url), 'utf8');
assert.equal(JSON.parse(fs.readFileSync(new URL('../version.json', import.meta.url), 'utf8')).version, '0.22.21');
assert.ok(html.includes("window.ACME_VERSION='0.22.101'"));
assert.ok(html.includes('id="versionSwitchBtn"'), 'version button in 設定');
assert.ok(html.includes('id="versionList"'), 'version list container');
assert.ok(html.includes('acmeVersionSwitcher'), 'switcher script');
assert.ok(html.includes("root+'versions.json"), 'list fetched from staging-root versions.json');
assert.ok(html.includes('versions/v0.22.10/'), 'v0.22.10 snapshot in fallback list');
assert.ok(html.includes('versions/v0.22.6/'), 'v0.22.6 (main) snapshot in fallback list');
const vs = JSON.parse(fs.readFileSync(new URL('../versions.json', import.meta.url), 'utf8')).versions;
assert.deepEqual(vs.map(v => v.version), ['0.22.21', '0.22.20', '0.22.19', '0.22.18', '0.22.17', '0.22.16', '0.22.15', '0.22.14', '0.22.13', '0.22.12', '0.22.11', '0.22.10', '0.22.6'], 'versions.json entries');
assert.equal(vs[0].path, './');
assert.equal(vs[1].path, 'versions/v0.22.20/');
assert.equal(vs[3].path, 'versions/v0.22.18/');
assert.equal(vs[5].path, 'versions/v0.22.16/');
assert.equal(vs[6].path, 'versions/v0.22.15/');
assert.equal(vs[7].path, 'versions/v0.22.14/');
assert.equal(vs[8].path, 'versions/v0.22.13/');
assert.equal(vs[9].path, 'versions/v0.22.12/');
assert.equal(vs[10].path, 'versions/v0.22.11/');
assert.equal(vs[11].path, 'versions/v0.22.10/');
// 返補習社 covered by floorname pill (handteacher6 screenshot): floorname
// moved below lift row, click-through; HUD above tabs/lift/floorname.
assert.ok(school.includes('.sc-hud{position:absolute;z-index:8;'), 'school HUD z8');
assert.ok(school.includes('.sc-floorname{position:absolute;z-index:6;top:calc(158px'), 'floorname below lift');
assert.ok(school.includes('pointer-events:none;background:rgba(10,28,64,.85)'), 'floorname click-through');
assert.ok(school.includes('返補習社'), 'back button still present');
console.log('v2211-version-switcher ok');
