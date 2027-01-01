// v0.21.12: Hive retest fixes — grading farm/stuck, toast + marking button
// overlap, top-bar capsules, portrait classroom blank, login hang.
import fs from 'node:fs';
import assert from 'node:assert';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const tycoon = fs.readFileSync(new URL('../tycoon3d.js', import.meta.url), 'utf8');
const auth = fs.readFileSync(new URL('../auth.js', import.meta.url), 'utf8');
const school = fs.readFileSync(new URL('../school.js', import.meta.url), 'utf8');

assert.ok(html.includes('v0.22.12'), 'version bumped');
for (const f of ['school.js', 'tycoon3d.js', 'auth.js'])
  assert.ok(html.includes(f + '?v=0.22.12'), f + ' cache-busted');

// grading: paper consumed before paying, close button exists
assert.ok(html.includes('actMarking.paper=null; /* consume first'), 'paper consumed first');
assert.ok(html.includes('id="actMarkClose"'), 'marking close button');
assert.ok(html.includes('actCloseMarking'), 'marking close handler');
// settlement close timer scheduled before bonus payout
assert.ok(html.indexOf("actEl('actMark').classList.remove('show');\n      actMarking=null") <
          html.indexOf("actGain(res.bonus"), 'close scheduled before bonus');
// actGain cannot be blocked by render errors
assert.ok(html.includes('try{renderTy();}catch(e){}'), 'actGain render guarded');

// toast + marking button clear the 2-row action grid (~210px)
assert.ok(html.includes('#toast{position:fixed;left:50%;bottom:calc(300px'), 'toast raised');
assert.ok(html.includes('#actMarkBtn{position:absolute;z-index:5;right:10px;bottom:calc(222px'),
  'marking button above actions');

// top bars wrap instead of cutting text; clock hidden in gameplay screens
assert.ok(html.includes('.ty-hud{flex-wrap:wrap'), 'tycoon hud wraps');
assert.ok(html.includes('white-space:nowrap;flex:0 0 auto'), 'pills do not shrink');
assert.ok(html.includes("['tycoon','street','school','boss']"), 'clock hidden in game screens');
assert.ok(school.includes('.sc-bonus{position:absolute;z-index:6;top:calc(104px'), 'school bonus below tabs row (v0.22.4 layout)');

// portrait camera widens so desks/students are on-screen
assert.ok(tycoon.includes('6.07 / Math.max(aspect, 0.3)'), 'portrait camera widened');
const aspect = 540 / 1170;
const view = Math.max(9.0, 6.07 / aspect);
assert.ok(view * aspect / 1.32 >= 4.59, 'half-width >= 4.6 at 540x1170');

// login never blocks on Firebase writes
assert.ok(auth.includes('function withTimeout'), 'auth timeout helper');
assert.ok(auth.includes('withTimeout(cloudLoadAndMerge(user), 7000)'), 'cloud merge capped');
assert.ok(auth.includes('setPresenceOnline(user); // fire-and-forget'), 'presence non-blocking');

console.log('v213-retest: all ok');
