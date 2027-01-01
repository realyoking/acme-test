// 《補習社帝國 Acme Empire》Firebase 登入（用戶名 + 密碼）+ 雲端存檔
// ---------------------------------------------------------------------------
// ★★★ 貼 firebaseConfig 喺下面呢行，成個登入系統就會自動開通 ★★★
// 未貼（null）嗰陣：完全跳過登入，game 照舊行，唔會壞。
// 設定步驟見同資料夾嘅 FIREBASE-SETUP.md
// v0.19.0: 登入、雲端存檔、多人補習街、presence 同全服排行榜全部用
// 同一個 Firebase app（street.js 經 window.AcmeAuth 拎 session，唔開第二個 app）。
import { profileFromSave } from './street-core.js?v=0.19.0';
export const FIREBASE_CONFIG = {
  apiKey: "AIzaSyAynUO84P44wfAZcWRjfxK469FnsaU7i20",
  authDomain: "acme-c16fc.firebaseapp.com",
  databaseURL: "https://acme-c16fc-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "acme-c16fc",
  storageBucket: "acme-c16fc.firebasestorage.app",
  messagingSenderId: "312891218569",
  appId: "1:312891218569:web:81a2d1699cc96b63788458"
};
// ---------------------------------------------------------------------------

const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
const EMAIL_DOMAIN = 'acme-empire.game';

/* ---------- 純函數（node 可測，唔掂 DOM / Firebase） ---------- */

// 用戶名：2–16 字，字母 / 數字 / 底線 / 中文
export function validateUsername(raw) {
  const name = String(raw == null ? '' : raw).trim();
  if (name.length < 2 || name.length > 16)
    return { ok: false, error: '用戶名要 2–16 個字' };
  if (!/^[\p{L}\p{N}_]+$/u.test(name))
    return { ok: false, error: '用戶名只可以用字母、數字、底線或中文' };
  return { ok: true, name };
}

// 用戶名 → 確定性 email（Firebase Auth 用 email 登入，玩家唔使知）
// ASCII 名直接用；中文名編碼做 hex（u- 開頭，普通用戶名唔准有 -，唔會撞）
export function usernameToEmail(raw) {
  const name = String(raw || '').trim().toLowerCase();
  if (/^[a-z0-9_]+$/.test(name)) return name + '@' + EMAIL_DOMAIN;
  const hex = [...name].map(c => c.codePointAt(0).toString(16)).join('-');
  return 'u-' + hex + '@' + EMAIL_DOMAIN;
}

// 本地 vs 雲端存檔邊個贏：冇雲端→上傳本地；冇本地→用雲端；
// 兩個都有→累積賺錢 (earned) 高嗰個贏；打和→雲端（跨機最新）
export function chooseSave(local, localHasSave, cloud) {
  if (!cloud || typeof cloud !== 'object') return { source: 'local', save: local };
  if (!localHasSave || !local) return { source: 'cloud', save: cloud };
  const le = Number(local.earned) || 0, ce = Number(cloud.earned) || 0;
  return ce >= le ? { source: 'cloud', save: cloud } : { source: 'local', save: local };
}

// ---------- 帳號存檔分離 (v0.14.1) ----------
// 本地主存檔 acme-tycoon 用 acme-save-owner 標明屬於邊個帳號，
// 每個帳號另有 acme-tycoon:<username> 本地 cache，同一部機切換帳號唔撈亂。
export function normalizeOwner(raw) {
  return String(raw == null ? '' : raw).trim().toLowerCase();
}
export function saveCacheKey(username) {
  return 'acme-tycoon:' + normalizeOwner(username);
}
// owner 無 tag = 登入系統之前嘅舊存檔（第一次登入遷移）；
// match = 同一人；different = 另一個帳號嘅存檔，絕對唔可以俾新帳號繼承。
export function saveOwnership(owner, username) {
  const o = normalizeOwner(owner), u = normalizeOwner(username);
  if (!o) return 'legacy';
  if (!u) return 'unknown';
  return o === u ? 'match' : 'different';
}
// 決定邊份本地存檔可以俾呢個帳號用：
// legacy/match 用主存檔；different 只可以用自己嘅 per-account cache（冇就 null = 全新）。
export function localCandidateFor(owner, username, currentSave, currentHasSave, cacheSave) {
  const kind = saveOwnership(owner, username);
  if (kind === 'different')
    return { kind, save: cacheSave || null, hasSave: !!cacheSave };
  return { kind, save: currentSave || null, hasSave: !!currentHasSave };
}

export function authErrorText(code) {
  switch (code) {
    case 'auth/email-already-in-use': return '呢個用戶名已經有人用咗，換個啦';
    case 'auth/weak-password': return '密碼太短，至少要 6 位';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found': return '用戶名或密碼錯誤';
    case 'auth/too-many-requests': return '試太多次喇，休息一陣再試';
    case 'auth/network-request-failed': return '網絡有問題，check 下連線再試';
    case 'auth/invalid-email': return '用戶名格式唔啱';
    case 'auth/operation-not-allowed': return '登入未開通（Firebase 未開 Email/Password）';
    default: return '出咗啲問題，再試一次啦';
  }
}

/* ---------- 瀏覽器部分 ---------- */

const state = {
  enabled: !!FIREBASE_CONFIG,
  ready: false,          // auth 狀態確定咗未
  user: null,
  username: '',
  fb: null,              // {auth, db, fns…}
  syncTimer: null,
  pendingSave: null,
  entered: false,
  offline: false,
  offlineMode: false,    // 玩家撳咗「離線模式」入 game（未登入）
  presenceUid: null,     // 已登記 onDisconnect 嘅 uid
  presenceDisconnect: null,
  publicDenied: false,   // acmePublic rules 未 publish（唔影響私人存檔）
};

function game() { return (typeof window !== 'undefined' && window.AcmeGame) || null; }
/* Firebase RTDB writes can hang for minutes on a bad connection; login must
   never wait on them (v0.21.2 retest: stuck on 登入緊… ~3 min). */
function withTimeout(p, ms) {
  return Promise.race([Promise.resolve(p),
    new Promise(res => setTimeout(() => res(null), ms))]);
}
function toast(msg) { const g = game(); if (g && g.toast) g.toast(msg); }
function el(id) { return document.getElementById(id); }

/* ---------- session 俾 street.js 用（同一個 Firebase app） ---------- */
const sessionListeners = new Set();
let readyResolvers = [];
function sessionSnapshot() {
  return {
    enabled: state.enabled,
    ready: state.ready,
    signedIn: !!state.user,
    offlineMode: state.offlineMode,
    user: state.user ? { uid: state.user.uid, email: state.user.email || '' } : null,
    uid: state.user ? state.user.uid : null,
    username: state.user ? state.username : '',
    db: state.fb ? state.fb.db : null,
    dbFns: state.fb ? state.fb.dbFns : null,
    auth: state.fb ? state.fb.auth : null,
    authFns: state.fb ? state.fb.authFns : null,
  };
}
function notifySession() {
  const snap = sessionSnapshot();
  for (const cb of [...sessionListeners]) {
    try { cb(snap); } catch (e) {}
  }
  if (state.ready && readyResolvers.length) {
    const rs = readyResolvers; readyResolvers = [];
    rs.forEach(r => r(snap));
  }
}
function markReady() {
  state.ready = true;
  notifySession();
}

function showLogin(show) {
  const s = el('authScreen'); if (!s) return;
  s.classList.toggle('show', !!show);
  s.setAttribute('aria-hidden', show ? 'false' : 'true');
  if (show) setTimeout(() => { const u = el('authUser'); if (u && !u.value) u.focus(); }, 350);
}
function enterHome() {
  if (state.entered) return;
  state.entered = true;
  showLogin(false);
  const g = game(); if (g && g.enterHome) g.enterHome();
}
function updateAccountUI() {
  const row = el('accountRow'), name = el('accountName'), btn = el('logoutBtn');
  if (row) row.style.display = state.user ? '' : 'none';
  if (name) name.textContent = state.username || '';
  if (btn) btn.style.display = state.user ? 'block' : 'none';
}

/* 本地存檔 owner / per-account cache */
function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
function readSaveKey(k) {
  try { const v = JSON.parse(lsGet(k) || 'null'); return (v && typeof v === 'object') ? v : null; }
  catch (e) { return null; }
}
function persistLocalFor(username, save) {
  if (!username || !save) return;
  const json = JSON.stringify(save);
  lsSet('acme-tycoon', json);
  lsSet(saveCacheKey(username), json);
  lsSet('acme-save-owner', normalizeOwner(username));
}
// 切換帳號前：將而家主存檔收返入佢主人嘅 cache，唔好俾下一個帳號掂到
function stashCurrentSave(owner) {
  const g = game(); if (!g || !owner) return;
  if (g.hasSave()) lsSet(saveCacheKey(owner), JSON.stringify(g.getSave()));
}

/* 公開 profile + presence（v0.19.0 全服排行榜 / 離線都睇到） */
// Merge update（唔係 set）：只寫基本欄位，唔會冚走 street.js 寫嘅
// street/plot/position/boost。Rules 未 publish 嗰陣靜靜失敗，
// 絕對唔影響私人存檔，唔會將 state.offline 標錯。
async function publishPublicProfile(save, uid, username) {
  if (!state.fb || !uid) return false;
  if (!state.user || state.user.uid !== uid) return false;
  await armPresence(state.user);
  try {
    const { ref, update } = state.fb.dbFns;
    await withTimeout(update(ref(state.fb.db, 'acmePublic/profiles/' + uid),
      profileFromSave(save, username || state.username)), 4000);
    state.publicDenied = false;
    return true;
  } catch (e) {
    state.publicDenied = true;
    return false;
  }
}
// 先登記 onDisconnect（斷線/閂 app 自動 offline + lastSeen），
// 之後先 mark online，唔會出現 online 但冇 onDisconnect 嘅空窗。
async function armPresence(user) {
  if (!state.fb || !user) return;
  const { ref, onDisconnect, serverTimestamp } = state.fb.dbFns;
  if (state.presenceUid === user.uid && state.presenceDisconnect) return;
  if (state.presenceDisconnect) {
    try { await state.presenceDisconnect.cancel(); } catch (e) {}
    state.presenceDisconnect = null; state.presenceUid = null;
  }
  try {
    const disc = onDisconnect(ref(state.fb.db, 'acmePublic/profiles/' + user.uid));
    await withTimeout(disc.update({
      online: false,
      lastSeen: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }), 3000);
    state.presenceDisconnect = disc;
    state.presenceUid = user.uid;
  } catch (e) {
    state.publicDenied = true;
  }
}
async function setPresenceOnline(user) {
  if (!state.fb || !user || !state.user || state.user.uid !== user.uid) return;
  await armPresence(user);
  try {
    const { ref, update, serverTimestamp } = state.fb.dbFns;
    await withTimeout(update(ref(state.fb.db, 'acmePublic/profiles/' + user.uid), {
      online: true,
      lastSeen: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }), 4000);
    state.publicDenied = false;
  } catch (e) {
    state.publicDenied = true;
  }
}
// 登出/切換帳號：先取消 onDisconnect，再明確寫 offline（仲登入緊先寫到）。
async function markPresenceOffline(user) {
  if (!state.fb || !user) return;
  if (state.presenceDisconnect && state.presenceUid === user.uid) {
    try { await withTimeout(state.presenceDisconnect.cancel(), 2000); } catch (e) {}
  }
  state.presenceDisconnect = null; state.presenceUid = null;
  try {
    const { ref, update, serverTimestamp } = state.fb.dbFns;
    await withTimeout(update(ref(state.fb.db, 'acmePublic/profiles/' + user.uid), {
      online: false,
      lastSeen: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }), 3000);
  } catch (e) { /* rules 未開通就由 onDisconnect/下次登入修正 */ }
}

/* 雲端存檔 */
async function cloudLoadAndMerge(user) {
  const g = game(); if (!g) return;
  const { ref, get } = state.fb.dbFns;
  let snap = null, fetchFailed = false;
  try {
    snap = await Promise.race([
      get(ref(state.fb.db, 'acmeUsers/' + user.uid)),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 6000)),
    ]);
  } catch (e) { fetchFailed = true; }
  const data = !fetchFailed && snap && snap.exists() ? snap.val() : null;
  if (data && data.username) {
    state.username = data.username;
    lsSet('acme-account-name', state.username);
  }
  const username = state.username;
  const owner = lsGet('acme-save-owner') || '';
  const kind = saveOwnership(owner, username);

  if (fetchFailed) {
    // 離線都要分帳號：唔係自己嘅主存檔就載入自己 cache / 全新，唔繼承人哋進度
    state.offline = true;
    if (kind === 'different') {
      stashCurrentSave(owner);
      const cache = readSaveKey(saveCacheKey(username));
      if (cache) g.applySave(cache); else if (g.freshSave) g.freshSave();
      persistLocalFor(username, g.getSave());
    } else if (kind === 'legacy' && username) {
      persistLocalFor(username, g.getSave());
    }
    toast('📴 離線模式：用本地存檔，上返網會自動同步');
    updateAccountUI();
    return;
  }

  const cloudSave = data && data.save ? data.save : null;
  let local, had;
  if (kind === 'different') {
    stashCurrentSave(owner);
    const cand = localCandidateFor(owner, username, null, false,
      readSaveKey(saveCacheKey(username)));
    local = cand.save; had = cand.hasSave;
  } else {
    const cand = localCandidateFor(owner, username, g.getSave(), g.hasSave(), null);
    local = cand.save; had = cand.hasSave;
  }
  const pick = chooseSave(local, had, cloudSave);
  if (pick.source === 'cloud') {
    g.applySave(pick.save);
    toast('☁️ 已載入雲端存檔（' + username + '）');
  } else if (had && local) {
    g.applySave(local);
    await cloudPush(local, user.uid);
    if (cloudSave) toast('☁️ 本地進度較高，已上傳做雲端存檔');
    else toast(kind === 'legacy'
      ? '☁️ 本地存檔已搬上雲，換機都玩得返'
      : '☁️ 本地存檔已同步上雲');
  } else {
    // 新帳號（或呢個帳號冇任何存檔）：全新開始，唔繼承上一個帳號
    if (g.freshSave) g.freshSave();
    await cloudPush(g.getSave(), user.uid);
    toast('🎓 歡迎新校長 ' + username + '，由零開始起你嘅補習社！');
  }
  persistLocalFor(username, g.getSave());
  updateAccountUI();
  // 登入即發布公開 profile：未入過補習街都上到全服排行榜。
  // （cloudPush 分支已經 publish 過嘅話，呢次 merge 係 idempotent。）
  await publishPublicProfile(g.getSave(), user.uid, username);
}

async function cloudPush(save, expectedUid) {
  if (!state.user || !state.fb) return;
  // 防切換帳號競態：排隊嗰陣係 A 帳號，唔可以寫入 B 帳號
  if (expectedUid && state.user.uid !== expectedUid) return;
  const uid = state.user.uid, username = state.username;
  const payload = save || (game() && game().getSave()) || {};
  persistLocalFor(username, payload);
  const { ref, set } = state.fb.dbFns;
  try {
    await withTimeout(set(ref(state.fb.db, 'acmeUsers/' + uid), {
      username: username || '',
      save: payload,
      updatedAt: Date.now(),
    }), 5000);
    if (state.user && state.user.uid === uid) state.offline = false;
  } catch (e) {
    if (state.user && state.user.uid === uid) state.offline = true;
  }
  // 公開 profile 同步：獨立 try/catch（publishPublicProfile 入面），
  // acmePublic rules 未 publish 都唔會影響上面私人存檔嘅成敗判斷。
  await publishPublicProfile(payload, uid, username);
}

// saveTy() 每次改存檔都叫呢個；2 秒 debounce 先上雲
function queueCloudSync(save) {
  if (!state.user || !state.fb) return;
  const uid = state.user.uid, username = state.username;
  // 即刻寫自己 cache + owner tag；上雲就 debounce
  persistLocalFor(username, save);
  state.pendingSave = { save, uid };
  clearTimeout(state.syncTimer);
  state.syncTimer = setTimeout(() => {
    const p = state.pendingSave; state.pendingSave = null;
    if (p) cloudPush(p.save, p.uid);
  }, 2000);
}

/* 登入 / 註冊 */
let mode = 'login'; // 'login' | 'register'
function setMode(m) {
  mode = m;
  el('authTitle').textContent = m === 'login' ? '校長登入' : '開新帳號';
  el('authSubmit').textContent = m === 'login' ? '登入' : '註冊並開始';
  el('authToggle').textContent = m === 'login' ? '未有帳號？註冊' : '已經有帳號？登入';
  el('authError').textContent = '';
}
function setBusy(busy, text) {
  const b = el('authSubmit');
  b.disabled = busy;
  b.textContent = busy ? (text || '等陣…') : (mode === 'login' ? '登入' : '註冊並開始');
  b.classList.toggle('cant', busy);
}

async function submitAuth() {
  const v = validateUsername(el('authUser').value);
  const pw = el('authPass').value;
  const err = el('authError');
  if (!v.ok) { err.textContent = v.error; return; }
  if (!pw || pw.length < 6) { err.textContent = '密碼太短，至少要 6 位'; return; }
  err.textContent = '';
  setBusy(true, mode === 'login' ? '登入緊…' : '註冊緊…');
  const email = usernameToEmail(v.name);
  try {
    const { signInWithEmailAndPassword, createUserWithEmailAndPassword } = state.fb.authFns;
    const cred = await withTimeout(mode === 'login'
      ? signInWithEmailAndPassword(state.fb.auth, email, pw)
      : createUserWithEmailAndPassword(state.fb.auth, email, pw), 15000);
    if (!cred) throw new Error('timeout');
    state.username = v.name;
    try { localStorage.setItem('acme-account-name', v.name); } catch (e) {}
    // onAuthStateChanged 會接手載入雲端存檔 + 入 Home
    if (state.ready && state.user && state.user.uid === cred.user.uid) { /* 已處理 */ }
    // 保底 watchdog：登入成功但 10 秒都未入到 Home（雲端載入出錯/卡住），
    // 唔好永遠停喺「登入緊…」— 解鎖個掣 + 出離線掣俾玩家揀。
    setTimeout(() => {
      if (!state.entered && state.user && state.user.uid === cred.user.uid) {
        err.textContent = '登入咗但載入存檔好慢，可以等陣，或者用離線模式入去先';
        const off = el('authOffline'); if (off) off.style.display = '';
        setBusy(false);
      }
    }, 10000);
  } catch (e) {
    err.textContent = (e && e.message === 'timeout')
      ? '登入等太耐喇，網絡可能好慢。再試一次，或者用離線模式入去先'
      : authErrorText(e && e.code);
    if ((e && e.code === 'auth/network-request-failed') ||
        (e && e.message === 'timeout')) {
      const off = el('authOffline'); if (off) off.style.display = '';
    }
    setBusy(false);
  }
}

async function init() {
  // 未貼 config：完全唔開登入，game 照舊
  if (!FIREBASE_CONFIG) { markReady(); return; }

  // UI 綁定
  el('authToggle').addEventListener('click', () => setMode(mode === 'login' ? 'register' : 'login'));
  el('authSubmit').addEventListener('click', submitAuth);
  el('authPass').addEventListener('keydown', e => { if (e.key === 'Enter') submitAuth(); });
  el('authUser').addEventListener('keydown', e => { if (e.key === 'Enter') el('authPass').focus(); });
  el('authShowPw').addEventListener('click', () => {
    const p = el('authPass');
    p.type = p.type === 'password' ? 'text' : 'password';
    el('authShowPw').textContent = p.type === 'password' ? '👁️' : '🙈';
  });
  el('authOffline').addEventListener('click', () => {
    state.offline = true;
    state.offlineMode = true;
    notifySession();
    toast('📴 離線模式：用本地存檔玩住先');
    enterHome();
  });
  const logout = el('logoutBtn');
  if (logout) logout.addEventListener('click', async () => {
    // 登出保留 per-account cache + owner tag，下一個帳號唔會繼承呢份存檔
    clearTimeout(state.syncTimer); state.pendingSave = null;
    if (state.username) {
      const g0 = game();
      if (g0) persistLocalFor(state.username, g0.getSave());
    }
    // 仲登入緊先寫到自己 profile：明確 offline，唔好等 onDisconnect。
    // street.js 經 session change 會即刻拆 listeners / reset ownPlot。
    if (state.user) await markPresenceOffline(state.user);
    try { await withTimeout(state.fb.authFns.signOut(state.fb.auth), 4000); } catch (e) {}
    state.user = null; state.username = ''; state.entered = false;
    state.offlineMode = false;
    notifySession();
    try { localStorage.removeItem('acme-account-name'); } catch (e) {}
    updateAccountUI();
    const g = game(); if (g && g.backToLogin) g.backToLogin();
    showLogin(true);
    toast('已登出，拜拜校長 👋');
  });
  window.addEventListener('online', () => {
    if (state.user && state.offline) cloudPush(null);
  });
  try { state.username = localStorage.getItem('acme-account-name') || ''; } catch (e) {}

  // 載入 Firebase SDK（modular，CDN）
  let appMod, authMod, dbMod;
  try {
    [appMod, authMod, dbMod] = await Promise.all([
      import(SDK + 'firebase-app.js'),
      import(SDK + 'firebase-auth.js'),
      import(SDK + 'firebase-database.js'),
    ]);
  } catch (e) {
    // CDN 俾網絡擋住：唔好卡死，俾離線入去
    markReady();
    showLogin(true);
    el('authError').textContent = '連唔到登入伺服器（網絡問題）';
    el('authOffline').style.display = '';
    setBusy(false);
    return;
  }
  const app = appMod.initializeApp(FIREBASE_CONFIG);
  const auth = authMod.getAuth(app);
  const db = dbMod.getDatabase(app);
  state.fb = { auth, db, authFns: authMod, dbFns: dbMod };
  notifySession();
  try { await authMod.setPersistence(auth, authMod.browserLocalPersistence); } catch (e) {}

  let first = true;
  authMod.onAuthStateChanged(auth, async user => {
    const prevUid = state.user ? state.user.uid : null;
    state.user = user || null;
    if (user) {
      state.offlineMode = false;
      if (!state.username || (prevUid && prevUid !== user.uid)) {
        const prefix = (user.email || '').split('@')[0];
        if (prefix && !prefix.startsWith('u-')) state.username = prefix;
        else if (prevUid && prevUid !== user.uid) state.username = '';
      }
      updateAccountUI();
      notifySession();
      // 先 arm onDisconnect，再載存檔 + 發布 profile（online:true）。
      // 全部有 timeout 上限，而且 finally 一定入 Home：任何一步出錯
      // （v0.21.3 retest 卡「登入緊…」>50 秒）都唔可以卡死登入畫面。
      try {
        await withTimeout(armPresence(user), 2000);
        await withTimeout(cloudLoadAndMerge(user), 7000);
      } catch (e) { /* 載入出錯照入 Home，用本地存檔 */ }
      if (state.user && state.user.uid === user.uid)
        setPresenceOnline(user); // fire-and-forget,唔阻入 Home
      markReady();
      enterHome();
      setBusy(false);
    } else {
      // 登出/ session 失效：presence 已喺登出掣明確寫 offline；
      // 呢度只清本地狀態，street.js 收到 session change 會 reset。
      state.presenceDisconnect = null; state.presenceUid = null;
      markReady();
      updateAccountUI();
      if (!state.entered) showLogin(true);
      setBusy(false);
    }
    first = false;
  });
  // 保底：10 秒都未有 auth 狀態（網絡死）→ 出登入畫面 + 離線掣，唔好白畫面
  setTimeout(() => {
    if (!state.ready) {
      markReady();
      if (!state.entered) {
        showLogin(true);
        el('authError').textContent = '網絡好慢，連唔到登入伺服器';
        el('authOffline').style.display = '';
      }
    }
  }, 10000);
}

if (typeof window !== 'undefined') {
  window.AcmeAuth = {
    get enabled() { return state.enabled; },
    get ready() { return state.ready; },
    get username() { return state.user ? state.username : ''; },
    refreshAccountUI() { updateAccountUI(); },
    get signedIn() { return !!state.user; },
    get uid() { return state.user ? state.user.uid : null; },
    get offlineMode() { return state.offlineMode; },
    get publicDenied() { return state.publicDenied; },
    // street.js 用：同一個 Firebase app，唔好再 initializeApp。
    // db 未載入好就回 null；whenReady 等 auth 狀態確定（登入或未登入都 resolve）。
    getFirebase() {
      if (!state.fb) return null;
      return sessionSnapshot();
    },
    getSession() { return sessionSnapshot(); },
    whenReady() {
      if (state.ready || !state.enabled)
        return Promise.resolve(sessionSnapshot());
      return new Promise(resolve => readyResolvers.push(resolve));
    },
    onSessionChange(cb) {
      sessionListeners.add(cb);
      try { cb(sessionSnapshot()); } catch (e) {}
      return () => sessionListeners.delete(cb);
    },
    // street 入口叫：確保 onDisconnect 已登記 + profile online。
    ensurePresence() {
      if (state.user) return setPresenceOnline(state.user);
      return Promise.resolve();
    },
    // loading 完嗰陣叫：要登入就等，唔使就即入 Home
    requestEnter() {
      if (!state.enabled) { enterHome(); return; }
      if (state.user) { enterHome(); return; }
      if (state.ready) showLogin(true);
      // 未 ready：onAuthStateChanged 之後會自己 enterHome / showLogin
    },
    queueCloudSync,
  };
  init();
}
