// 《補習社帝國》v0.19.0 — Firebase multiplayer pure logic.
// No DOM, no network: profile sanitising, global ranking (offline players
// included), plot choice and the walking-student attractiveness formula.
// Shared by auth.js (publishes a basic public profile on cloud-save sync),
// street.js (persistent street + presence) and the node tests.

export const PLOTS_PER_STREET = 16;
export const FLYER_BOOST_MS = 60000;
export const FLYER_COOLDOWN_MS = 90000;

const TEACHER_TYPES = ['billy', 'windson', 'zhou', 'mrslee', 'assistant'];
const MAX_MONEY = 999999999999;

function num(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}
function clamp(v, lo, hi, fallback = lo) {
  return Math.min(hi, Math.max(lo, num(v, fallback)));
}
function clampInt(v, lo, hi, fallback = lo) {
  return Math.round(clamp(v, lo, hi, fallback));
}
function timestamp(v, now, maxFutureMs = 5 * 60 * 1000) {
  const n = num(v, 0);
  if (n <= 0) return 0;
  return Math.min(Math.round(n), now + maxFutureMs);
}

export function sanitizeName(raw, fallback = '學生') {
  const name = String(raw == null ? '' : raw)
    .replace(/[<>&"'`\\]/g, '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 24);
  return name || fallback;
}

export function cleanStats(raw, prev = null) {
  const src = (raw && typeof raw === 'object') ? raw
    : (prev && typeof prev === 'object' ? prev : {});
  const fallback = (prev && typeof prev === 'object') ? prev : {};
  const pick = key => (src[key] == null ? fallback[key] : src[key]);
  const teacherTypes = {};
  const rawTypes = (src.teacherTypes && typeof src.teacherTypes === 'object')
    ? src.teacherTypes
    : (fallback.teacherTypes && typeof fallback.teacherTypes === 'object'
      ? fallback.teacherTypes : {});
  for (const id of TEACHER_TYPES) {
    const n = clampInt(rawTypes[id], 0, 200, 0);
    if (n > 0) teacherTypes[id] = n;
  }
  const seats = clampInt(pick('seats'), 0, 1600, 0);
  return {
    seats,
    teachers: clampInt(pick('teachers'), 0, 500, 0),
    students: clampInt(pick('students'), 0, 1600, 0),
    stars: Math.round(clamp(pick('stars'), 0, 5, 1) * 10) / 10,
    fee: clampInt(pick('fee'), 0, 1000, 25),
    teacherTypes,
  };
}

// Normalise one acmePublic/profiles/<uid> record. Returns null for junk so
// a hand-edited / half-written profile can never break the street or the
// leaderboard. Unknown extra fields are dropped.
export function sanitizeProfile(uid, raw, now = Date.now()) {
  if (!uid || !raw || typeof raw !== 'object') return null;
  let street = clampInt(raw.street, 1, 999, 0);
  let plot = (raw.plot == null || raw.plot === '')
    ? -1 : clampInt(raw.plot, 0, PLOTS_PER_STREET - 1, -1);
  if (!street || plot < 0) { street = null; plot = null; }
  const hasX = raw.x != null && Number.isFinite(Number(raw.x));
  const hasZ = raw.z != null && Number.isFinite(Number(raw.z));
  return {
    uid: String(uid),
    name: sanitizeName(raw.name),
    level: clampInt(raw.level, 1, 15, 1),
    coins: clampInt(raw.coins, 0, MAX_MONEY, 0),
    earned: clampInt(raw.earned, 0, MAX_MONEY, 0),
    stats: cleanStats(raw.stats),
    street,
    plot,
    online: raw.online === true,
    lastSeen: timestamp(raw.lastSeen, now),
    updatedAt: timestamp(raw.updatedAt, now),
    x: hasX ? Math.round(clamp(raw.x, -62, 62, 0) * 100) / 100 : null,
    z: hasZ ? Math.round(clamp(raw.z, -7.6, 7.6, 4.5) * 100) / 100 : null,
    dir: num(raw.dir, 1) < 0 ? -1 : 1,
    // A crafted far-future boost must not pin x1.8 forever.
    boostUntil: timestamp(raw.boostUntil, now, FLYER_BOOST_MS + 30000),
    flyerAt: Math.min(timestamp(raw.flyerAt, now), now),
    simulated: false,
  };
}

// Basic public profile derived from a private save. auth.js merges this
// into acmePublic/profiles/<uid> on login / cloud-save sync so a player is
// on the global leaderboard even before they next enter the street.
// Deliberately does NOT include street/plot/position/boost fields: merge
// updates must never wipe what street.js owns.
export function profileFromSave(save, username, now = Date.now()) {
  const ty = (save && typeof save === 'object') ? save : {};
  const itemLv = (ty.itemLv && typeof ty.itemLv === 'object') ? ty.itemLv : {};
  const items = (ty.items && typeof ty.items === 'object') ? ty.items : {};
  const staff = Array.isArray(ty.staff) ? ty.staff : [];
  const teacherTypes = {};
  for (const inst of staff) {
    if (inst && TEACHER_TYPES.includes(inst.type))
      teacherTypes[inst.type] = (teacherTypes[inst.type] || 0) + 1;
  }
  const level = clampInt(ty.buildingLv, 1, 15, 1);
  const itemCount = Object.keys(items).filter(k => items[k]).length;
  const stars = Math.min(5, Math.max(0,
    1 + itemCount * 0.45 + (clampInt(ty.board, 1, 10, 1) - 1) * 0.3
    + clampInt(ty.flyer, 0, 10, 0) * 0.15
    + clampInt(itemLv.scholarship, 0, 10, 0) * 0.06
    + clamp(ty.repBonus, -5, 5, 0)));
  const fee = Math.round(
    25 + (level - 1) * 4 + (clampInt(ty.board, 1, 10, 1) - 1) * 20
    + clampInt(itemLv.trophy, 0, 10, 0) * 12
    + clampInt(itemLv.library, 0, 10, 0) * 8
    + clampInt(itemLv.mascot, 0, 10, 0) * 6
    + clampInt(itemLv.plant, 0, 10, 0) * 2
    + clampInt(itemLv.snack, 0, 10, 0) * 5
    + clampInt(itemLv.smartboard, 0, 10, 0) * 10
    + clampInt(itemLv.notes, 0, 10, 0) * 4
    + clampInt(itemLv.drink, 0, 10, 0) * 3
    + (ty.mysteryCoin ? 15 : 0));
  return {
    name: sanitizeName(username),
    level,
    coins: clampInt(ty.coins, 0, MAX_MONEY, 0),
    earned: clampInt(ty.earned, 0, MAX_MONEY, 0),
    stats: cleanStats({
      seats: ty.seatsOwned != null ? ty.seatsOwned : ty.desks,
      teachers: staff.length,
      students: ty.pendingStudents,
      stars,
      fee,
      teacherTypes,
    }),
    online: true,
    lastSeen: now,
    updatedAt: now,
  };
}

export function lastSeenText(profile, now = Date.now()) {
  if (profile && typeof profile === 'object' && profile.online === true)
    return '而家在線';
  const ts = (profile && typeof profile === 'object')
    ? num(profile.lastSeen, 0) : num(profile, 0);
  if (!ts) return '未有上線記錄';
  const diff = Math.max(0, now - ts);
  if (diff < 60 * 1000) return '剛剛上線';
  if (diff < 60 * 60 * 1000)
    return Math.floor(diff / 60000) + ' 分鐘前上線';
  if (diff < 24 * 60 * 60 * 1000)
    return Math.floor(diff / 3600000) + ' 小時前上線';
  return Math.floor(diff / 86400000) + ' 日前上線';
}

function profileEntries(profiles) {
  if (!profiles) return [];
  if (profiles instanceof Map)
    return [...profiles.entries()].map(([uid, p]) => [uid, p]);
  if (Array.isArray(profiles))
    return profiles.map(p => [p && (p.uid || p.id), p]);
  if (typeof profiles === 'object')
    return Object.entries(profiles);
  return [];
}

// Global leaderboard: EVERY published profile, online or offline.
// Building level first, then coins (then earned, then name for stability).
export function rankProfiles(profiles, ownUid = null, now = Date.now()) {
  const list = [];
  for (const [uid, raw] of profileEntries(profiles)) {
    const p = sanitizeProfile(uid, raw, now);
    if (!p) continue;
    list.push({
      ...p,
      id: p.uid,
      own: !!ownUid && p.uid === String(ownUid),
      lastSeenText: lastSeenText(p, now),
    });
  }
  list.sort((a, b) =>
    b.level - a.level || b.coins - a.coins || b.earned - a.earned
    || a.name.localeCompare(b.name));
  return list;
}

// claims: array/object of plot -> uid string (acmePublic/streets/<s>/plots).
// Returns {plot, already} for own existing claim or the lowest free plot,
// or null when the street is full.
export function choosePlot(claims, uid) {
  const get = i => {
    if (!claims) return null;
    const v = Array.isArray(claims) ? claims[i] : claims[i];
    return (typeof v === 'string' && v) ? v : null;
  };
  if (uid) {
    for (let i = 0; i < PLOTS_PER_STREET; i++)
      if (get(i) === uid) return { plot: i, already: true };
  }
  for (let i = 0; i < PLOTS_PER_STREET; i++)
    if (!get(i)) return { plot: i, already: false };
  return null;
}

export function isPermissionDenied(err) {
  const s = String((err && (err.code || err.message)) || err || '');
  return /permission[_ -]?denied/i.test(s);
}

// Walking-student attractiveness (v0.15 formula, unchanged): building
// level, reputation, teachers, free seats, fee and distance; flyer x1.8.
// Full centres score 0 and are never chosen. Offline centres still count —
// their building stays on the street and can attract walkers in your
// local simulation; only your own centre pays out (see street.js).
export function attractiveness(stats, spawnX, plotX) {
  const st = stats || {};
  const free = Math.max(0, (st.seats || 0) - (st.students || 0));
  if (free <= 0) return 0;
  let score = 10 + Math.pow(Math.max(1, st.level || 1), 1.35) * 4
    + Math.min(5, Math.max(0, st.stars == null ? 1 : st.stars)) * 6
    + Math.min(20, st.teachers || 0) * 5
    + Math.min(30, free) * 0.8
    - Math.min(300, st.fee || 25) * 0.05
    + Math.max(0, 12 - Math.abs((plotX || 0) - (spawnX || 0)) * 0.25);
  if (st.boost) score *= 1.8;
  return Math.max(0.1, score);
}

export function chooseCentre(centres, spawnX, rand = Math.random) {
  const scored = (centres || [])
    .map(c => ({ c, w: attractiveness(c.stats, spawnX, c.plotX) }))
    .filter(o => o.w > 0);
  if (!scored.length) return null;
  let total = 0;
  for (const o of scored) total += o.w;
  let roll = rand() * total;
  for (const o of scored) { roll -= o.w; if (roll <= 0) return o.c; }
  return scored[scored.length - 1].c;
}
