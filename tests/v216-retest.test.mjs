// v0.21.12: Hive retest fixes — login hang, blue first-entry, modal queue.
import fs from 'node:fs';
import assert from 'node:assert';
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const tycoon = fs.readFileSync(new URL('../tycoon3d.js', import.meta.url), 'utf8');
const auth = fs.readFileSync(new URL('../auth.js', import.meta.url), 'utf8');
const school = fs.readFileSync(new URL('../school.js', import.meta.url), 'utf8');
assert.ok(html.includes('v0.22.12'), 'version bumped');
for (const f of ['school.js','tycoon3d.js','auth.js'])
  assert.ok(html.includes(f + '?v=0.22.12'), f + ' cache-busted');
// login: handler always enters home, watchdog, bounded presence/logout
assert.ok(auth.includes('載入出錯照入 Home'), 'auth finally-style enter home');
assert.ok(auth.includes('保底 watchdog'), 'login watchdog');
assert.ok(auth.includes('withTimeout(state.fb.authFns.signOut'), 'logout bounded');
// blue canvas: init memoized
assert.ok(tycoon.includes('initPromise = initOnce()'), 'init memoized');
assert.ok(html.includes('seq!==tyStartSeq'), 'duplicate entry superseded');
// modal queue
assert.ok(html.includes('function modalBusy(except)'), 'modalBusy helper');
assert.ok(html.includes('if(editModeOn||modalBusy())return'), 'random event queued');
assert.ok(html.includes('story waits until shop/event/question closes'), 'story queued');
assert.ok(html.includes("modalBusy('actCard')"), 'question timer pauses');
// toast + school pills
assert.ok(html.includes('#toast.top'), 'toast top variant');
assert.ok(school.includes('padding:4px 10px'), 'school pills shrunk');
console.log('v216 retest ok');
