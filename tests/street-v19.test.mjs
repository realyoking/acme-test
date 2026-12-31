// v0.19.0 Firebase-only multiplayer pure logic:
// public profiles, global leaderboard incl. offline, persistent plots.
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import {
  sanitizeProfile, profileFromSave, rankProfiles, choosePlot,
  lastSeenText, isPermissionDenied, cleanStats,
} from '../street-core.js';

const now = 1_800_000_000_000;

// sanitizeProfile clamps junk and drops unknown fields
const p = sanitizeProfile('uid1', {
  name: '<script>阿明</script>', level: 99, coins: -5, earned: 123,
  stats: { seats: 99999, teachers: 2, students: 3, stars: 9, fee: 40,
    teacherTypes: { billy: 1, hacker: 9 } },
  street: 2, plot: 3, online: false, lastSeen: now - 3600000,
  x: 999, z: -999, dir: -2, boostUntil: now + 999999999, flyerAt: now + 9999,
  save: { coins: 999999 },
}, now);
assert.strictEqual(p.level, 15);
assert.strictEqual(p.coins, 0);
assert.strictEqual(p.stats.seats, 1600);
assert.strictEqual(p.stats.stars, 5);
assert.ok(!('hacker' in p.stats.teacherTypes));
assert.ok(!p.name.includes('<') && !p.name.includes('>'));
assert.strictEqual(p.x, 62);
assert.strictEqual(p.z, -7.6);
assert.strictEqual(p.dir, -1);
assert.ok(p.boostUntil <= now + 90000, 'boost clamped');
assert.strictEqual(p.flyerAt, now);
assert.ok(!('save' in p), 'unknown fields dropped');
assert.strictEqual(sanitizeProfile('uid1', null, now), null);
assert.strictEqual(sanitizeProfile('', {}, now), null);
const noPlot = sanitizeProfile('uid2', { name: 'Mia', street: 1 }, now);
assert.strictEqual(noPlot.street, null);
assert.strictEqual(noPlot.plot, null);

// profileFromSave: basic fields only, never street/plot/position
const pub = profileFromSave({
  coins: 5000, earned: 9000, buildingLv: 5, board: 3, flyer: 2,
  seatsOwned: 24, pendingStudents: 7,
  staff: [{ type: 'billy' }, { type: 'assistant' }, { type: 'assistant' }],
  items: { trophy: 1 }, itemLv: { trophy: 2, library: 1 },
}, 'kign', now);
assert.strictEqual(pub.name, 'kign');
assert.strictEqual(pub.level, 5);
assert.strictEqual(pub.coins, 5000);
assert.strictEqual(pub.earned, 9000);
assert.strictEqual(pub.stats.seats, 24);
assert.strictEqual(pub.stats.teachers, 3);
assert.strictEqual(pub.stats.teacherTypes.assistant, 2);
assert.ok(pub.stats.fee > 25);
assert.strictEqual(pub.online, true);
for (const k of ['street', 'plot', 'x', 'z', 'boostUntil', 'flyerAt'])
  assert.ok(!(k in pub), 'auth publish must not wipe ' + k);

// Global leaderboard includes offline players, level then coins
const ranked = rankProfiles({
  a: { name: '阿軒', level: 5, coins: 100, online: true, lastSeen: now,
    street: 1, plot: 0 },
  b: { name: 'Mia', level: 7, coins: 50, online: false,
    lastSeen: now - 2 * 86400000, street: 1, plot: 1 },
  c: { name: '小晴', level: 5, coins: 900, online: false,
    lastSeen: now - 5 * 60000, street: 2, plot: 4 },
  junk: null,
}, 'c', now);
assert.deepStrictEqual(ranked.map(r => r.uid), ['b', 'c', 'a']);
assert.strictEqual(ranked[0].online, false, 'offline player still ranked');
assert.strictEqual(ranked[0].lastSeenText, '2 日前上線');
assert.strictEqual(ranked[1].own, true);
assert.strictEqual(ranked[1].lastSeenText, '5 分鐘前上線');
assert.strictEqual(ranked[2].lastSeenText, '而家在線');
assert.strictEqual(ranked[1].street, 2);

// lastSeenText buckets
assert.strictEqual(lastSeenText({ online: true, lastSeen: 0 }, now), '而家在線');
assert.strictEqual(lastSeenText({ online: false, lastSeen: 0 }, now), '未有上線記錄');
assert.strictEqual(lastSeenText({ online: false, lastSeen: now - 30000 }, now), '剛剛上線');
assert.strictEqual(lastSeenText({ online: false, lastSeen: now - 3 * 3600000 }, now), '3 小時前上線');

// choosePlot: own claim reused, lowest free, full street -> null
assert.deepStrictEqual(choosePlot({ 0: 'x', 2: 'me' }, 'me'),
  { plot: 2, already: true });
assert.deepStrictEqual(choosePlot({ 0: 'x', 1: 'y' }, 'me'),
  { plot: 2, already: false });
assert.deepStrictEqual(choosePlot([], 'me'), { plot: 0, already: false });
const full = {};
for (let i = 0; i < 16; i++) full[i] = 'u' + i;
assert.strictEqual(choosePlot(full, 'me'), null);

// permission-denied detection for the rules-not-published fallback
assert.ok(isPermissionDenied(new Error('PERMISSION_DENIED: Permission denied')));
assert.ok(isPermissionDenied({ code: 'permission-denied' }));
assert.ok(!isPermissionDenied(new Error('network error')));

// cleanStats keeps previous when missing
const prev = cleanStats({ seats: 20, teachers: 2, students: 5, stars: 3, fee: 50 });
assert.strictEqual(cleanStats(null, prev).seats, 20);

// Client files: Firebase only, no old realtime server anywhere.
for (const f of ['../index.html', '../street.js', '../auth.js', '../street-core.js']) {
  const src = readFileSync(new URL(f, import.meta.url), 'utf8');
  assert.ok(!/workers\.dev|WebSocket|Cloudflare/.test(src),
    f + ' must not reference the old realtime server');
}
const authSrc = readFileSync(new URL('../auth.js', import.meta.url), 'utf8');
assert.ok(authSrc.includes('acmePublic/profiles/'), 'auth publishes public profile');
assert.ok(authSrc.includes('onDisconnect'), 'auth arms presence onDisconnect');
const streetSrc = readFileSync(new URL('../street.js', import.meta.url), 'utf8');
assert.ok(streetSrc.includes('acmePublic/profiles'), 'street listens to all profiles');
assert.ok(streetSrc.includes('acmePublic/streets/'), 'street claims persistent plots');
assert.ok(streetSrc.includes('runTransaction'), 'plot claim is transactional');

console.log('ALL PASS');
