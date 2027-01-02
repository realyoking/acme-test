// 《補習社帝國》老師 Boss 戰 v0.22.23 — Billy 公平首 Boss 再調（dih 輸兩次）；v0.22.22 節奏調慢；v0.22.21 多人模式：一次打 1/2/3/4 位老師
// （每位獨立 HP/走位/攻擊/大招，大招有全域冷卻唔會齊齊爆；人數平衡喺 index 縮放）。
// v0.21.1 — Boss HP 減到 3/4 + 每位老師招牌大招
// （50%/20% HP 觸發，1.1s 前搖）：Billy 罰抄三次 / WindSon 實驗旋風 /
// 周老師爆旋陀螺（追蹤）/ Mrs Lee 測驗卷雨；玩家可二段跳。v0.21.0 畫質升級（地板 roughness/normal、牆腳 AO、
// 槍口/紅燈 glow、Boss rim halo、霧調校保公平）· v0.17.0 — FPS arena vs 4 teachers, hard mode:
// predictive aimed papers, 3-paper fan, rage nova, dash, phases 70/40/15%, anti-camp shockwave
// Left joystick / WASD to move, drag to aim, fire button / click to shoot pencils.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {GFX_ON, applyRenderer, softSun, groundMaps, contactShadow, aoStrip, glowSprite, rimHalo,} from './gfx.js?v=0.21.0';

const container = document.getElementById('bossArena');
let renderer, scene, camera, clock, raf = null, ready = false;
/* v0.22.102 (friend: boss fight black screen, UI present): same class
   as classroom blue — dead GL context reused forever (init returned
   early), no contextlost handling, no paint proof, DPR 2 + shadows.
   Now: capped pixel ratio by tier, context events, pixel paint proof,
   diagnostics/rebuild/release like tycoon3d. */
let running = false, contextLost = false, qualityTier = 0, rebuildCount = 0;
let paintedOk = false, paintedAt = 0, lastVerifyAt = 0, paintFailStreak = 0;
let paintSample = null, lastFrameAt = 0, listenersBound = false;
let step = 'module', rebuildPromise = null; // v0.22.103 debug + no stacked rebuilds
/* v0.22.111: same context-lifecycle fix as tycoon3d — capped,
   backed-off auto-rebuild (was 700ms loop), wait-for-restore first,
   intentional release must not toast/rebuild, scene disposed. */
const REBUILD_DELAYS = [2500, 5000, 12000, 30000, 60000];
let rebuildStreak = 0, nextRebuildAt = 0, rebuildTimer = null, initGen = 0;
function scheduleRebuild(firstWaitMs) {
  if (rebuildTimer || rebuildStreak >= REBUILD_DELAYS.length) return;
  const wait = Math.max(firstWaitMs || 0, nextRebuildAt - Date.now(), 0);
  rebuildTimer = setTimeout(() => {
    rebuildTimer = null;
    if (running && contextLost) rebuild().catch(() => {});
  }, wait);
}
function disposeScene() {
  if (!scene) return;
  scene.traverse((o) => {
    if (o.geometry) { try { o.geometry.dispose(); } catch (e) {} }
    if (o.material) (Array.isArray(o.material) ? o.material : [o.material])
      .forEach((m) => { if (!(m.userData && m.userData.gfxShared)) {
        try { m.dispose(); } catch (e) {} } });
  });
}
let billy, billySprite, billyPos = new THREE.Vector3(0, 0, -9);
let billyTarget = new THREE.Vector3(0, 0, -9);
/* v0.22.21 multi-teacher: bosses[] is the fight; billy/billyPos/boss stay as
   aliases of bosses[0] so single-teacher behaviour is unchanged. */
let bosses = [], bossCfgs = null, extraBosses = [], lastUltAt = -99;
let player = { pos: new THREE.Vector3(0, 1.65, 8.5), yaw: 0, pitch: 0, hp: 100 };
let boss = { hp: 180, maxHp: 180, throwTimer: 2.2, strafeTimer: 0, rage: false, phase: 0,
  attackCount: 0, dashTimer: 5, dashing: 0, windup: 0, windupTotal: 0, pending: null, campTimer: 0, shockCd: 0, ultStage: 0 };
let playerVel = new THREE.Vector3(), prevPlayerPos = new THREE.Vector3(0, 1.65, 8.5);
let telegraphRing = null, shockRing = null;
let projectiles = [], tracers = [];
let keys = {}, joy = { x: 0, y: 0, active: false };
let ammo = 12, reloading = false, firing = false, lastShot = -1e9;
let fightId = 0, reloadTimer = null, firePointer = null, controlsBound = false;
let weapon = { id: 'pencil', dmg: 14, headshot: 26, rate: 0.16, spread: 0.014, pellets: 1, mag: 12, reloadTime: 1100, color: 0xffc400 };
let melee = { id: 'ruler', dmg: 34, range: 3.4, cooldown: 0.55 };
let lastMelee = -1e9, vy = 0, grounded = true, meleeAnim = 0, jumps = 0;
let callbacks = { onWin: () => {}, onLose: () => {}, onHud: () => {} };
let bossCfg = { hp: 180, throwDmg: 5, rageDmg: 7, moveSpeed: 2.6, rageSpeed: 3.4,
  throwMs: 3400, rageThrowMs: 2600, paperSpeed: 8.5, ragePaperSpeed: 10.5, fanEvery: 6, fanAngles: [-0.24, 0.24], doubleChance: 0, aimLeadMul: 0.45, aimError: 1.9, hitRadius: 0.56, ultWaves: 2, ultAngles: [-0.26, 0, 0.26], playerHp: 150, spriteUrl: 'assets/char-billy.webp?v=0.16.1',
  ultKind: 'struggle', ultName: '掙扎！罰抄三次', ultLine: '如是者——掙扎啦！罰抄三次！',
  boardTitle: 'BILLY AU', boardSub: '如是者 · 掙扎 · 罰抄三次',
  boardFoot: 'SSS · SAS · ASA · 先除後乘' };
let boardFaceMesh = null;
let gunGroup, muzzleFlash, muzzleGlow = null, bossHalo = null;
const ARENA = { x: 8.6, zMin: -11.5, zMax: 10.5 };
const SPAWNS = { 1: [[0, -9]], 2: [[-3.4, -9], [3.4, -9]],
  3: [[-4.6, -8.6], [0, -10.2], [4.6, -8.6]],
  4: [[-5.6, -8.8], [-1.9, -10.2], [1.9, -10.2], [5.6, -8.8]] };
function aliveBosses() { return bosses.filter((b) => b.alive); }
function totalBossHp() { return bosses.reduce((a, b) => a + Math.max(0, b.hp), 0); }
function totalBossMax() { return bosses.reduce((a, b) => a + b.maxHp, 0); }
function bossHud(extra) {
  callbacks.onHud(Object.assign({ bossHp: totalBossHp(), bossMax: totalBossMax(),
    remaining: aliveBosses().length, bossCount: bosses.length }, extra || {}));
}
function bossLine(b) {
  const lines = (b.cfg && b.cfg.lines) || [];
  return lines.length ? lines[Math.floor(Math.random() * lines.length)] : '';
}

function mat(color, rough = 0.85) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.02 });
}
function box(w, h, d, color, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  return m;
}
function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

async function init() {
  step = 'init:renderer';
  if (renderer) return;
  const gen = ++initGen;
  // v0.22.103 Chrome/Google-app compat fallback ladder (see tycoon3d)
  try {
    renderer = new THREE.WebGLRenderer({ antialias: qualityTier < 2,
      powerPreference: 'high-performance' });
  } catch (e1) {
    step = 'init:renderer-fallback';
    try {
      renderer = new THREE.WebGLRenderer({ antialias: false });
    } catch (e2) {
      renderer = new THREE.WebGLRenderer({ antialias: false,
        powerPreference: 'default', failIfMajorPerformanceCaveat: false });
    }
  }
  applyRenderer(renderer, 1.14, true); // ACES kept (was already on here)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1,
    qualityTier === 0 ? 1.5 : qualityTier === 1 ? 1.25 : 1));
  if (qualityTier >= 2) renderer.shadowMap.enabled = false;
  container.appendChild(renderer.domElement);
  renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none';
  renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    if (gen !== initGen) return; // intentional release of a dead canvas
    contextLost = true; paintedOk = false;
    window.dispatchEvent(new CustomEvent('acme-boss-contextlost'));
    if (running) scheduleRebuild(REBUILD_DELAYS[0]); // wait for restore first
  });
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    if (gen !== initGen) return;
    contextLost = false;
    if (rebuildTimer) { clearTimeout(rebuildTimer); rebuildTimer = null; }
    try { resize(); } catch (e) {}
    window.dispatchEvent(new CustomEvent('acme-boss-contextrestored'));
  });

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1a2440);
  scene.fog = new THREE.Fog(0x1a2440, GFX_ON ? 20 : 24, GFX_ON ? 42 : 46); // depth reads, boss at ~18 stays clear
  camera = new THREE.PerspectiveCamera(72, 1, 0.1, 100);
  clock = new THREE.Clock();

  scene.add(new THREE.HemisphereLight(0xfff6e6, 0x5a4a6a, 1.0));
  const sun = new THREE.DirectionalLight(0xffe6bd, 2.25);
  sun.position.set(-11, 9, 5); // lower + warmer, long soft shadows
  softSun(sun, { normalBias: 0.04 });
  sun.shadow.camera.left = -14; sun.shadow.camera.right = 14;
  sun.shadow.camera.top = 14; sun.shadow.camera.bottom = -14;
  scene.add(sun);
  const red = new THREE.PointLight(0xff4444, 12, 22);
  red.position.set(0, 4.5, -10);
  scene.add(red);
  const redGlow = glowSprite(0xff5544, 7.5, 0.42); // fake bloom on the red light
  redGlow.position.set(0, 4.5, -11.6);
  scene.add(redGlow);

  step = 'init:arena';
  /* v0.22.104 isolate build steps (see tycoon3d): never sky/black-only */
  try { buildArena(); } catch (e) {
    step = 'init:arena-fallback';
    try {
      const floor = box(20, 0.3, 26, 0xc98d54, 0, -0.15, 0);
      const back = box(20, 6, 0.3, 0x2a3a5f, 0, 3, -12);
      scene.add(floor, back);
    } catch (e2) {}
  }
  try { await buildBilly(); } catch (e) { step = 'init:billy-failed'; }
  try { buildGun(); } catch (e) { step = 'init:gun-failed'; }
  bindControls();
  resize();
  if (!listenersBound) { listenersBound = true;
    window.addEventListener('resize', resize); }
  ready = true; step = 'ready';
}
/* v0.22.102 pixel paint proof, same method as tycoon3d: sample the
   drawing buffer right after render; solid black/sky fails. */
function verifyPainted() {
  lastVerifyAt = performance.now();
  try {
    const src = renderer && renderer.domElement;
    if (!src || !src.width || !src.height) throw new Error('no canvas');
    // v0.22.103: read pixels straight from GL (same task, right after
    // render). drawImage(WebGL canvas) without preserveDrawingBuffer
    // returns blank on some GPUs/browsers even when the scene IS
    // painting — proof never satisfied, loading chip stuck forever
    // on a good phone (friend report). readPixels is the ground truth.
    let buckets = new Map(), dominant = 0, opaque = 0, total = 0;
    const gl = renderer.getContext();
    const sw = Math.min(256, src.width), sh = Math.min(128, src.height);
    const px = new Uint8Array(sw * sh * 4);
    gl.readPixels(Math.floor((src.width - sw) / 2),
      Math.floor((src.height - sh) / 2), sw, sh,
      gl.RGBA, gl.UNSIGNED_BYTE, px);
    for (let i = 0; i < px.length; i += 16) { // stride-sample
      total++;
      if (px[i + 3] > 200) {
        opaque++;
        const k = ((px[i] >> 5) << 6) | ((px[i + 1] >> 5) << 3) | (px[i + 2] >> 5);
        const n = (buckets.get(k) || 0) + 1; buckets.set(k, n);
        if (n > dominant) dominant = n;
      }
    }
    const pass = opaque / total > 0.5 && buckets.size >= 10 && dominant / total < 0.92;
    paintSample = { buckets: buckets.size,
      dominantFrac: +(dominant / total).toFixed(3), pass };
    if (pass) { paintedOk = true; paintFailStreak = 0; paintedAt = performance.now(); rebuildStreak = 0; nextRebuildAt = 0; }
    else if (!(paintedOk && ++paintFailStreak < 2)) paintedOk = false;
    return paintedOk;
  } catch (e) {
    if (!(paintedOk && ++paintFailStreak < 2)) paintedOk = false;
    return paintedOk;
  }
}
function teardown() {
  const wasRunning = running;
  initGen++; // stale canvas events no-op
  if (rebuildTimer) { clearTimeout(rebuildTimer); rebuildTimer = null; }
  stopLoop();
  disposeScene();
  if (renderer) {
    try { renderer.dispose(); } catch (e) {}
    try { renderer.forceContextLoss(); } catch (e) {}
    if (renderer.domElement) renderer.domElement.remove();
  }
  renderer = null; scene = null; camera = null; clock = null;
  ready = false; contextLost = false;
  paintedOk = false; paintFailStreak = 0; paintedAt = 0;
  bosses = []; extraBosses = []; billy = null; billySprite = null;
  boardFaceMesh = null; gunGroup = null; muzzleFlash = null;
  bossHalo = null; telegraphRing = null; shockRing = null;
  projectiles = []; tracers = [];
  return wasRunning;
}
/* Free the boss GL context while back in the classroom (see tycoon3d
   release). Fight state is rebuilt by start()/resetFight(). */
function release() {
  if (!renderer) return;
  running = false;
  teardown();
}
async function rebuild(opts) {
  if (opts && opts.force) {
    rebuildStreak = 0; nextRebuildAt = 0;
    if (rebuildTimer) { clearTimeout(rebuildTimer); rebuildTimer = null; }
  }
  if (!rebuildPromise && rebuildStreak >= REBUILD_DELAYS.length) return false;
  if (!rebuildPromise && Date.now() < nextRebuildAt) { scheduleRebuild(0); return false; }
  if (rebuildPromise) return rebuildPromise;
  rebuildPromise = rebuildOnce().finally(() => { rebuildPromise = null; });
  return rebuildPromise;
}
async function rebuildOnce() {
  step = 'rebuild';
  qualityTier = Math.min(2, qualityTier + 1);
  rebuildCount++; rebuildStreak++;
  nextRebuildAt = Date.now() +
    REBUILD_DELAYS[Math.min(rebuildStreak - 1, REBUILD_DELAYS.length - 1)];
  const wasRunning = teardown();
  await init();
  ensureExtraBosses(bossCfgs ? bossCfgs.length : 1);
  if (billySprite && bossCfg.spriteUrl)
    await setBossSprite(bossCfg.spriteUrl).catch(() => {});
  resize(); resetFight();
  if (wasRunning) { running = true; if (clock) clock.start(); if (!raf) loop(); }
  return ready;
}

function makeBoardTexture() {
  return canvasTexture(1024, 380, (g, w, h) => {
    g.fillStyle = '#1d4634'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#f7f7ea'; g.textAlign = 'center';
    g.font = 'bold 92px "PingFang TC","Microsoft JhengHei",sans-serif';
    g.fillText(bossCfg.boardTitle, w / 2, 130);
    g.font = '52px "PingFang TC","Microsoft JhengHei",sans-serif';
    g.fillText(bossCfg.boardSub, w / 2, 230);
    g.fillStyle = '#ffd166';
    g.font = 'bold 48px "PingFang TC","Microsoft JhengHei",sans-serif';
    g.fillText(bossCfg.boardFoot, w / 2, 320);
  });
}
/* v0.22.103: every asset await in the start path has a timeout —
   a hung texture request left start() unresolved forever (black
   arena + loading stuck on a good phone). Placeholder stays. */
function withTimeout(promise, ms) {
  return Promise.race([promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('asset timeout')), ms))]);
}
async function setSprite(sprite, url) {
  if (!sprite || !url) return;
  step = 'sprite:' + url.split('/').pop();
  const tex = await withTimeout(new THREE.TextureLoader().loadAsync(url), 4000)
    .catch(() => null);
  if (!tex) return;
  tex.colorSpace = THREE.SRGBColorSpace;
  const aspect = tex.image.width / tex.image.height;
  sprite.geometry.dispose();
  sprite.geometry = new THREE.PlaneGeometry(2.6 * aspect, 2.6);
  sprite.material.map = tex;
  sprite.material.needsUpdate = true;
}
async function setBossSprite(url) { return setSprite(billySprite, url); }
/* extra teacher groups (bosses[1..]): sprite + halo/AO + own telegraph ring */
function ensureExtraBosses(n) {
  while (extraBosses.length > Math.max(0, n - 1)) {
    const e = extraBosses.pop();
    scene.remove(e.group); scene.remove(e.ring);
  }
  while (extraBosses.length < Math.max(0, n - 1)) {
    const group = new THREE.Group();
    const sprite = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.6),
      new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.08, side: THREE.DoubleSide }));
    sprite.position.y = 1.32;
    group.add(sprite);
    if (GFX_ON) {
      const ao = contactShadow(0.95, 0.8, 0.42); ao.position.y = 0.03; group.add(ao);
      const halo = rimHalo(0xff6a55, 3.8, 4.0, 0.72);
      halo.position.set(0, 1.45, -0.08); group.add(halo);
    } else {
      const blob = new THREE.Mesh(new THREE.CircleGeometry(0.85, 24),
        new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3 }));
      blob.rotation.x = -Math.PI / 2; blob.position.y = 0.03; group.add(blob);
    }
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.45, 40),
      new THREE.MeshBasicMaterial({ color: 0xff3344, transparent: true, opacity: 0, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06;
    scene.add(group); scene.add(ring);
    extraBosses.push({ group, sprite, ring });
  }
}
function buildArena() {
  const floorTex = canvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = '#c98d54'; g.fillRect(0, 0, w, h);
    for (let r = 0; r < 6; r++) {
      g.fillStyle = r % 2 ? '#bd8148' : '#d69c5e';
      g.fillRect(0, r * h / 6, w, h / 6);
      g.fillStyle = 'rgba(110,64,26,.6)'; g.fillRect(0, r * h / 6, w, 3);
      for (let i = 0; i < 300; i++) {
        g.fillStyle = i % 3 ? 'rgba(90,52,20,.15)' : 'rgba(255,220,165,.15)';
        g.fillRect((i * 43 + r * 17) % w, r * h / 6 + ((i * 31) % (h / 6)), 8, 2);
      }
    }
  });
  floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
  floorTex.repeat.set(4, 5);
  const arenaMaps = GFX_ON ? groundMaps('arena') : null;
  if (arenaMaps) { arenaMaps.roughnessMap.repeat.set(4, 5); arenaMaps.normalMap.repeat.set(4, 5); }
  const floor = new THREE.Mesh(new THREE.BoxGeometry(19, 0.3, 25),
    new THREE.MeshStandardMaterial({ map: floorTex, roughness: 1,
      ...(arenaMaps || {}), normalScale: new THREE.Vector2(0.4, 0.4) }));
  floor.position.set(0, -0.15, -0.5); floor.receiveShadow = true;
  scene.add(floor);

  // walls
  const wallC = 0xe8d9bd;
  scene.add(box(19, 6, 0.4, wallC, 0, 3, -12.7));
  scene.add(box(19, 6, 0.4, wallC, 0, 3, 11.7));
  scene.add(box(0.4, 6, 25, 0xdfcda9, -9.5, 3, -0.5));
  scene.add(box(0.4, 6, 25, 0xdfcda9, 9.5, 3, -0.5));
  scene.add(box(19, 0.7, 0.45, 0xd64550, 0, 5.6, -12.68));
  scene.add(box(0.45, 0.7, 25, 0x2b5cc4, -9.48, 5.6, -0.5));
  scene.add(box(0.45, 0.7, 25, 0x2b5cc4, 9.48, 5.6, -0.5));
  // v0.21 AO seams at wall bases / corners
  const aoBack = aoStrip(19, 2.0, 0.45); aoBack.position.set(0, 1.0, -12.45); scene.add(aoBack);
  const aoL = aoStrip(25, 2.0, 0.4); aoL.rotation.y = Math.PI / 2; aoL.position.set(-9.25, 1.0, -0.5); scene.add(aoL);
  const aoR = aoStrip(25, 2.0, 0.4); aoR.rotation.y = -Math.PI / 2; aoR.position.set(9.25, 1.0, -0.5); scene.add(aoR);
  const aoFloor = aoStrip(19, 2.6, 0.36);
  aoFloor.rotation.x = -Math.PI / 2; aoFloor.rotation.z = Math.PI;
  aoFloor.position.set(0, 0.015, -11.2); scene.add(aoFloor);

  // giant blackboard behind Billy
  const boardTex = makeBoardTexture();
  const board = new THREE.Group();
  board.add(box(11, 4.1, 0.25, 0x9a6a38, 0, 0, 0));
  const face = new THREE.Mesh(new THREE.PlaneGeometry(10.5, 3.65),
    new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.9 }));
  face.position.z = 0.15;
  boardFaceMesh = face;
  board.add(face);
  board.position.set(0, 3.1, -12.4);
  scene.add(board);

  // cover desks (two rows) + crates
  const loader = new GLTFLoader();
  loader.load('assets/models/desk.glb', (gltf) => {
    const proto = gltf.scene;
    [[-4.5, -4], [0, -4.6], [4.5, -4], [-4.5, 2.5], [4.5, 2.5], [-2.2, -8], [2.2, -8]].forEach(([x, z]) => {
      const d = proto.clone(true);
      d.position.set(x, 0, z);
      d.scale.setScalar(3.1);
      d.rotation.y = (Math.random() - 0.5) * 0.5;
      d.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      scene.add(d);
    });
  });
  [[-7.5, -1, 0xd64550], [7.5, -1, 0x2b5cc4], [-7.5, 6, 0xffc400], [7.5, 6, 0x35c759]].forEach(([x, z, c]) => {
    scene.add(box(1.7, 1.7, 1.7, c, x, 0.85, z));
    scene.add(box(1.2, 1.2, 1.2, 0xf3e3c8, x, 2.3, z));
    const ao = contactShadow(1.35, 1.35, 0.36); ao.position.set(x, 0.02, z); scene.add(ao);
  });
  // telegraph ring (wind-up) + shockwave ring (anti-camp)
  telegraphRing = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.45, 40),
    new THREE.MeshBasicMaterial({ color: 0xff3344, transparent: true, opacity: 0, side: THREE.DoubleSide }));
  telegraphRing.rotation.x = -Math.PI / 2; telegraphRing.position.y = 0.06;
  scene.add(telegraphRing);
  shockRing = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.15, 40),
    new THREE.MeshBasicMaterial({ color: 0xffaa00, transparent: true, opacity: 0, side: THREE.DoubleSide }));
  shockRing.rotation.x = -Math.PI / 2; shockRing.position.y = 0.07;
  scene.add(shockRing);
  // pillars
  [-6, 6].forEach((x) => {
    scene.add(box(1.1, 6, 1.1, 0xb9c6dd, x, 3, -0.5));
    scene.add(box(1.3, 0.5, 1.3, 0x33415c, x, 0.25, -0.5));
  });
}

async function buildBilly() {
  const texLoader = new THREE.TextureLoader();
  step = 'init:billy-tex';
  const tex = await withTimeout(texLoader.loadAsync('assets/char-billy.webp?v=0.16.1'), 4000).catch(() => null);
  billy = new THREE.Group();
  if (tex) {
    tex.colorSpace = THREE.SRGBColorSpace;
    const aspect = tex.image.width / tex.image.height;
    billySprite = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6 * aspect, 2.6),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.08, side: THREE.DoubleSide }));
    billySprite.position.y = 1.32;
    billy.add(billySprite);
  }
  if (GFX_ON) {
    const ao = contactShadow(0.95, 0.8, 0.42); ao.position.y = 0.03; billy.add(ao);
    bossHalo = rimHalo(0xff6a55, 3.8, 4.0, 0.72); // warm/red rim: boss pops, never hidden
    bossHalo.position.set(0, 1.45, -0.08);
    billy.add(bossHalo);
  } else {
    const blob = new THREE.Mesh(new THREE.CircleGeometry(0.85, 24),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3 }));
    blob.rotation.x = -Math.PI / 2; blob.position.y = 0.03;
    billy.add(blob);
  }
  billy.position.copy(billyPos);
  scene.add(billy);
}

function buildGun() {
  gunGroup = new THREE.Group();
  // chunky pencil blaster
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.62, 14), mat(0xffc400, 0.5));
  body.rotation.x = Math.PI / 2;
  gunGroup.add(body);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.18, 14), mat(0xf3d9ae, 0.6));
  tip.rotation.x = -Math.PI / 2; tip.position.z = -0.4;
  gunGroup.add(tip);
  const lead = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.09, 10), mat(0x222222, 0.4));
  lead.rotation.x = -Math.PI / 2; lead.position.z = -0.52;
  gunGroup.add(lead);
  const eraser = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.09, 14), mat(0xff8fab, 0.6));
  eraser.rotation.x = Math.PI / 2; eraser.position.z = 0.35;
  gunGroup.add(eraser);
  const grip = box(0.07, 0.24, 0.1, 0x33415c, 0, -0.15, 0.12);
  grip.rotation.x = 0.25;
  gunGroup.add(grip);
  const sight = box(0.03, 0.09, 0.03, 0xd64550, 0, 0.1, -0.18);
  gunGroup.add(sight);
  muzzleFlash = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0 }));
  muzzleFlash.position.z = -0.58;
  gunGroup.add(muzzleFlash);
  muzzleGlow = glowSprite(0xffd34d, 0.55, 0);
  muzzleGlow.position.z = -0.58;
  gunGroup.add(muzzleGlow);
  gunGroup.position.set(0.34, -0.32, -0.75);
  camera.add(gunGroup);
  scene.add(camera);
}

function resize() {
  if (!renderer) return;
  const w = container.clientWidth || window.innerWidth;
  const h = container.clientHeight || window.innerHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

let lookPointer = null, lastLX = 0, lastLY = 0;
function bindControls() {
  const el = renderer.domElement;
  // v0.22.111: after release()+re-init the canvas is NEW — bind its
  // pointerdown again (old guard left re-entered fights un-aimable);
  // window/DOM-button listeners still bind only once below.
  if (!el.__acmeBound) { el.__acmeBound = true;
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') { firing = true; firePointer = e.pointerId; }
      else if (lookPointer === null) { lookPointer = e.pointerId; lastLX = e.clientX; lastLY = e.clientY; }
    });
  }
  if (controlsBound) return;
  controlsBound = true;
  window.addEventListener('pointermove', (e) => {
    if (e.pointerId !== lookPointer) return;
    player.yaw -= (e.clientX - lastLX) * 0.0042;
    player.pitch = THREE.MathUtils.clamp(player.pitch - (e.clientY - lastLY) * 0.0042, -0.9, 0.9);
    lastLX = e.clientX; lastLY = e.clientY;
  });
  const endPointer = (e) => {
    if (e.pointerId === lookPointer) lookPointer = null;
    if (e.pointerId === firePointer) { firing = false; firePointer = null; }
  };
  window.addEventListener('pointerup', endPointer);
  window.addEventListener('pointercancel', endPointer);
  window.addEventListener('keydown', (e) => {
    keys[e.key.toLowerCase()] = true;
    if (e.key === ' ') { e.preventDefault(); jump(); }
    if (e.key.toLowerCase() === 'f' || e.key.toLowerCase() === 'v') meleeAttack(clock.elapsedTime);
    if (e.key.toLowerCase() === 'r') reload();
  });
  window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });

  // joystick
  const joyBase = document.getElementById('joyBase');
  const joyKnob = document.getElementById('joyKnob');
  if (joyBase) {
    let joyId = null;
    const setKnob = (dx, dy) => {
      joyKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    };
    joyBase.addEventListener('pointerdown', (e) => {
      joyId = e.pointerId; joy.active = true;
      joyBase.setPointerCapture(e.pointerId);
      moveJoy(e);
    });
    const moveJoy = (e) => {
      if (e.pointerId !== joyId) return;
      const r = joyBase.getBoundingClientRect();
      let dx = e.clientX - (r.left + r.width / 2);
      let dy = e.clientY - (r.top + r.height / 2);
      const len = Math.hypot(dx, dy), max = r.width / 2 - 8;
      if (len > max) { dx = dx / len * max; dy = dy / len * max; }
      joy.x = dx / max; joy.y = dy / max;
      setKnob(dx, dy);
    };
    joyBase.addEventListener('pointermove', moveJoy);
    const endJoy = (e) => {
      if (e.pointerId !== joyId) return;
      joyId = null; joy.active = false; joy.x = 0; joy.y = 0;
      setKnob(0, 0);
    };
    joyBase.addEventListener('pointerup', endJoy);
    joyBase.addEventListener('pointercancel', endJoy);
  }
  const fireBtn = document.getElementById('fireBtn');
  if (fireBtn) {
    fireBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      firing = true; firePointer = e.pointerId;
      shoot(clock.elapsedTime);
      try { fireBtn.setPointerCapture(e.pointerId); } catch (err) {}
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) =>
      fireBtn.addEventListener(ev, (e) => {
        if (e.pointerId === firePointer) { firing = false; firePointer = null; }
      }));
    fireBtn.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  const meleeBtn = document.getElementById('meleeBtn');
  if (meleeBtn) meleeBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); meleeAttack(clock.elapsedTime); });
  const jumpBtn = document.getElementById('jumpBtn');
  if (jumpBtn) jumpBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); jump(); });
  const reloadBtn = document.getElementById('reloadBtn');
  if (reloadBtn) reloadBtn.addEventListener('click', reload);
}

function reload() {
  if (ended || reloading || ammo === weapon.mag) return;
  reloading = true;
  const id = fightId;
  callbacks.onHud({ ammo, mag: weapon.mag, reloading: true });
  reloadTimer = setTimeout(() => {
    if (id !== fightId) return; // stale timer from a previous fight
    ammo = weapon.mag; reloading = false; reloadTimer = null;
    callbacks.onHud({ ammo, mag: weapon.mag, reloading: false });
  }, weapon.reloadTime);
}

const raycaster = new THREE.Raycaster();
/* phases: 0 >70%, 1 <=70%, 2 <=40% (rage), 3 <=15% (final) */
function phaseOf(b) {
  const f = b.maxHp ? b.hp / b.maxHp : 1;
  return f <= 0.15 ? 3 : f <= 0.40 ? 2 : f <= 0.70 ? 1 : 0;
}
function checkPhase(b) {
  const ph = phaseOf(b);
  if (ph > b.phase) {
    b.phase = ph;
    b.rage = ph >= 2;
    const label = ph === 1 ? '⚡ 認真模式' : ph === 2 ? '🔥 掙扎模式' : '💀 最後掙扎！';
    bossHud({ phase: (bosses.length > 1 ? b.cfg.short + ' ' : '') + label,
      rage: ph >= 2, bossShort: b.cfg.short, bossLine: bossLine(b) });
    if (!b.pending) {
      b.pending = { kind: ph >= 3 ? 'nova' : 'fan', at: 0.55 };
      b.windup = 0.55; b.windupTotal = 0.55;
    }
  }
}
/* 招牌大招：50% HP 第一次、20% HP 第二次，1.1s 前搖。多位老師時有 7 秒全域
   冷卻，唔會幾位一齊爆大招（loop 會再 check，唔會唔見咗）。 */
function checkUlt(b) {
  if (ended || !b.alive || b.hp <= 0) return;
  const f = b.maxHp ? b.hp / b.maxHp : 1;
  const stage = f <= 0.20 ? 2 : f <= 0.50 ? 1 : 0;
  if (stage <= b.ultStage) return;
  if (clock && clock.elapsedTime - lastUltAt < 7) return;
  if (b.pending) return;
  b.ultStage = stage;
  lastUltAt = clock ? clock.elapsedTime : 0;
  b.pending = { kind: 'ult', at: 1.1 };
  b.windup = 1.1; b.windupTotal = 1.1;
  b.target.copy(b.pos);
  bossHud({ ult: b.cfg.ultName, ultLine: b.cfg.ultLine, bossShort: b.cfg.short,
    telegraph: '⚠️ ' + b.cfg.short + ' 大招嚟喇，走位！' });
}
function damageBoss(b, dmg, opts) {
  opts = opts || {};
  if (!b.alive) return;
  b.hp = Math.max(0, b.hp - dmg);
  if (b.sprite) {
    b.sprite.material.color.set(opts.melee ? 0xff6666 : 0xff8888);
    setTimeout(() => b.sprite && b.sprite.material.color.set(0xffffff),
      opts.melee ? 120 : 90);
  }
  if (b.hp <= 0) {
    b.alive = false; b.pending = null; b.windup = 0;
    if (b.ring) b.ring.material.opacity = 0;
    const left = aliveBosses().length;
    bossHud({ hit: dmg, headshot: !!opts.headshot, melee: !!opts.melee,
      bossDown: b.cfg.short, remaining: left,
      telegraph: left > 0 ? '🎉 打低 ' + b.cfg.short + '！仲剩 ' + left + ' 位老師！' : '' });
    if (left <= 0) endBattle(true);
    return;
  }
  bossHud({ hit: dmg, headshot: !!opts.headshot, melee: !!opts.melee });
  checkPhase(b); checkUlt(b);
}
function hurtPlayer(dmg) {
  if (ended) return;
  player.hp = Math.max(0, player.hp - dmg);
  callbacks.onHud({ playerHp: player.hp, playerMax: bossCfg.playerHp || 100, hurt: true });
  if (player.hp <= 0) endBattle(false);
}
function shoot(now) {
  if (ended || reloading || now - lastShot < weapon.rate) return;
  if (ammo <= 0) { reload(); return; }
  lastShot = now;
  ammo--;
  callbacks.onHud({ ammo, mag: weapon.mag, reloading, shot: true });
  if (ammo === 0) reload();
  gunGroup.position.z = -0.64;
  muzzleFlash.material.opacity = 0.95;
  if (muzzleGlow && muzzleGlow.material) muzzleGlow.material.opacity = 0.85;
  muzzleFlash.scale.setScalar(0.8 + Math.random() * 0.7);
  for (let pellet = 0; pellet < weapon.pellets; pellet++) {
    const dir = new THREE.Vector3(
      (Math.random() - 0.5) * weapon.spread * 2, (Math.random() - 0.5) * weapon.spread * 2, -1)
      .applyQuaternion(camera.quaternion).normalize();
    raycaster.set(camera.position, dir);
    const sprites = aliveBosses().map((b) => b.sprite).filter(Boolean);
    const hits = sprites.length ? raycaster.intersectObjects(sprites, false) : [];
    let endPoint = camera.position.clone().addScaledVector(dir, 30);
    if (hits.length) {
      endPoint = hits[0].point;
      const b = hits[0].object.userData.bossRef;
      if (b && b.alive) {
        const headshot = hits[0].point.y > b.pos.y + 2.0;
        damageBoss(b, headshot ? weapon.headshot : weapon.dmg, { headshot });
        if (ended) return;
      }
    }
    const geo = new THREE.BufferGeometry().setFromPoints([
      camera.position.clone().add(new THREE.Vector3(0.25, -0.22, 0).applyQuaternion(camera.quaternion)),
      endPoint,
    ]);
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.9 }));
    scene.add(line);
    tracers.push({ line, life: 0.07 });
  }
}

function meleeAttack(now) {
  if (ended || now - lastMelee < melee.cooldown) return;
  lastMelee = now;
  meleeAnim = 1;
  let best = null, bestDist = 1e9;
  for (const b of aliveBosses()) {
    const dist = Math.hypot(player.pos.x - b.pos.x, player.pos.z - b.pos.z);
    const to = Math.atan2(-(b.pos.x - player.pos.x), -(b.pos.z - player.pos.z));
    const diff = Math.abs(((player.yaw - to) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI);
    if (dist <= melee.range && diff < 1.1 && dist < bestDist) { best = b; bestDist = dist; }
  }
  if (best) {
    best.target.set(
      THREE.MathUtils.clamp(best.pos.x + (best.pos.x - player.pos.x) * 0.9, -7.5, 7.5), 0,
      THREE.MathUtils.clamp(best.pos.z - 2.2, -11, -4));
    damageBoss(best, melee.dmg, { melee: true });
  } else {
    callbacks.onHud({ meleeMiss: true });
  }
}
function jump() {
  if (ended) return;
  if (grounded) { vy = 5.6; grounded = false; jumps = 1; }
  else if (jumps < 2) { vy = 5.2; jumps = 2; callbacks.onHud({ doubleJump: true }); }
}

function throwPaper(b, angleOff = 0, speedMul = 1, opts = {}) {
  if (!b.alive) return;
  const paper = new THREE.Group();
  const sheet = box(0.62, 0.8, 0.03, opts.tint || 0xffffff, 0, 0, 0);
  paper.add(sheet);
  paper.add(box(0.4, 0.08, 0.045, 0xd64550, 0, 0.22, 0));
  paper.add(box(0.45, 0.06, 0.045, 0x33415c, 0, -0.05, 0));
  paper.add(box(0.45, 0.06, 0.045, 0x33415c, 0, -0.22, 0));
  paper.position.copy(b.pos).add(new THREE.Vector3(0, 1.9, 0.4));
  const dist = paper.position.distanceTo(player.pos);
  const speed = (b.rage ? (b.cfg.ragePaperSpeed || 17)
    : (b.cfg.paperSpeed || 14.5 + (b.cfg.moveSpeed - 4.2))) * speedMul;
  const lead = Math.min(0.85, dist / speed) * (0.45 + b.phase * 0.13) * (b.cfg.aimLeadMul ?? 1);
  const target = player.pos.clone().addScaledVector(playerVel, lead);
  target.x += (Math.random() - 0.5) * (b.cfg.aimError ?? (1.1 - b.phase * 0.18));
  target.y = 1.35 + (Math.random() - 0.5) * 0.4;
  const vel = target.sub(paper.position).normalize().multiplyScalar(speed);
  if (angleOff) vel.applyAxisAngle(new THREE.Vector3(0, 1, 0), angleOff);
  scene.add(paper);
  projectiles.push({ mesh: paper, vel, spin: (Math.random() - 0.5) * 14,
    hitRadius: b.cfg.hitRadius ?? 0.78,
    dmg: Math.round((b.rage ? b.cfg.rageDmg : b.cfg.throwDmg) * (opts.dmgMul || 1)) });
}
/* attack patterns: aimed single / 3-paper fan (dodgeable gaps) / rage nova */
function bossAttack(b) {
  b.attackCount++;
  const ph = b.phase;
  const every = b.cfg.fanEvery ?? (ph >= 2 ? 3 : 4);
  if (b.attackCount % every === 0) {
    b.pending = { kind: ph >= 3 ? 'nova' : 'fan', at: 0.5 };
    b.windup = 0.5; b.windupTotal = 0.5;
    callbacks.onHud({ telegraph: ph >= 3 ? '⚠️ ' + b.cfg.short + ' 卷雨嚟喇，走位！'
      : '⚠️ ' + b.cfg.short + ' 幾張卷一齊嚟，中間有空位！' });
  } else {
    throwPaper(b);
    if (ph >= 1 && Math.random() < (b.cfg.doubleChance ?? (0.35 + ph * 0.15))) {
      const id = fightId;
      setTimeout(() => { if (id === fightId && !ended) throwPaper(b, (Math.random() - 0.5) * 0.12); }, 200);
    }
  }
  callbacks.onHud({ bossThrow: true, bossShort: b.cfg.short, bossLine: bossLine(b) });
}
/* 周老師爆旋陀螺：慢速追蹤、4 秒自己停，橫移 + 二段跳就避到 */
function throwTop(b, angleOff = 0) {
  if (!b.alive) return;
  const top = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.14, 20), mat(0xd64550, 0.4));
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.5, 20), mat(0xffd166, 0.4));
  tip.rotation.x = Math.PI; tip.position.y = -0.3;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.22, 12), mat(0x33415c, 0.4));
  cap.position.y = 0.18;
  top.add(disc, tip, cap);
  top.position.copy(b.pos).add(new THREE.Vector3(0, 1.1, 0.6));
  const target = player.pos.clone(); target.y = 1.1;
  const vel = target.sub(top.position).normalize().multiplyScalar(8.6);
  if (angleOff) vel.applyAxisAngle(new THREE.Vector3(0, 1, 0), angleOff);
  scene.add(top);
  projectiles.push({ mesh: top, vel, spin: 22, kind: 'top', life: 4, dmg: b.cfg.rageDmg });
}
function fireUlt(b) {
  const id = fightId;
  const later = (ms, fn) => setTimeout(() => { if (id === fightId && !ended && b.alive) fn(); }, ms);
  const kind = b.cfg.ultKind;
  if (kind === 'tornado') {
    for (let i = 0; i < 8; i++)
      later(i * 110, () => throwPaper(b, -0.38 + i * 0.11, 1.02, { tint: 0xd8f3dc }));
  } else if (kind === 'top') {
    [-0.22, 0, 0.22].forEach((a, i) => later(i * 260, () => throwTop(b, a)));
  } else if (kind === 'actionReaction') {
    // 梁建0 作用力與反作用力：作用力扇形卷先到，反作用力鏡像卷彈返嚟
    [-0.36, -0.18, 0, 0.18, 0.36].forEach((a) => throwPaper(b, a, 0.96, { tint: 0xd6f0ff }));
    later(700, () => [0.30, 0.15, 0, -0.15, -0.30]
      .forEach((a) => throwPaper(b, a, 1.0, { tint: 0xffe9a8 })));
  } else if (kind === 'paperRain') {
    const wave = () => [-0.42, -0.28, -0.14, 0.14, 0.28, 0.42]
      .forEach((a) => throwPaper(b, a, 0.94, { tint: 0xffe3e3 }));
    wave(); later(650, wave);
  } else {
    const wave = () => (b.cfg.ultAngles || [-0.17, 0, 0.17])
      .forEach((a) => throwPaper(b, a, 1.0, { tint: 0xfff3cd }));
    const waves = b.cfg.ultWaves ?? 3;
    for (let i = 0; i < waves; i++) later(i * 650, wave);
  }
  callbacks.onHud({ bossThrow: true, bossShort: b.cfg.short, bossLine: bossLine(b) });
}
function firePending(b) {
  const kind = b.pending && b.pending.kind;
  b.pending = null; b.windup = 0; b.windupTotal = 0;
  if (!b.alive) return;
  if (kind === 'fan') {
    (b.cfg.fanAngles || [-0.16, 0, 0.16]).forEach((a) => throwPaper(b, a, 0.96));
  } else if (kind === 'nova') {
    [-0.30, -0.15, 0, 0.15, 0.30].forEach((a) => throwPaper(b, a, 0.92));
  } else if (kind === 'ult') {
    fireUlt(b);
  }
}

let ended = false;
function endBattle(won) {
  if (ended) return;
  ended = true;
  firing = false; firePointer = null; lookPointer = null;
  joy.x = 0; joy.y = 0; joy.active = false; keys = {};
  const id = fightId;
  setTimeout(() => {
    if (id !== fightId) return; // a new fight already started
    stopLoop();
    if (won) callbacks.onWin(); else callbacks.onLose();
  }, won ? 900 : 600);
  if (won && billy) {
    billy.rotation.z = 0.0; // fall handled in loop via ended flag
  }
}
function stopLoop() {
  if (raf) cancelAnimationFrame(raf);
  raf = null;
}

function loop() {
  raf = requestAnimationFrame(loop);
  if (!renderer || !scene || !camera) return;
  if (contextLost) return;
  try {
    const gl = renderer.getContext();
    if (gl && gl.isContextLost()) {
      contextLost = true; paintedOk = false;
      window.dispatchEvent(new CustomEvent('acme-boss-contextlost'));
      if (running) scheduleRebuild(REBUILD_DELAYS[0]);
      return;
    }
  } catch (e) {}
  lastFrameAt = performance.now();
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  if (!ended) {
    // movement
    const speed = 5.4;
    let mx = joy.x, mz = joy.y;
    if (keys.w) mz -= 1; if (keys.s) mz += 1;
    if (keys.a) mx -= 1; if (keys.d) mx += 1;
    const len = Math.hypot(mx, mz);
    if (len > 1) { mx /= len; mz /= len; }
    const sin = Math.sin(player.yaw), cos = Math.cos(player.yaw);
    const fwd = new THREE.Vector3(-sin, 0, -cos);
    const right = new THREE.Vector3(cos, 0, -sin);
    player.pos.addScaledVector(fwd, -mz * speed * dt);
    player.pos.addScaledVector(right, mx * speed * dt);
    player.pos.x = THREE.MathUtils.clamp(player.pos.x, -ARENA.x, ARENA.x);
    player.pos.z = THREE.MathUtils.clamp(player.pos.z, ARENA.zMin, ARENA.zMax);
    if (dt > 0) {
      const v = player.pos.clone().sub(prevPlayerPos).divideScalar(dt);
      v.y = 0;
      playerVel.lerp(v, 0.55); // smoothed velocity for boss prediction
    }
    prevPlayerPos.copy(player.pos);
    if (firing) shoot(t);
  }

  if (!grounded) {
    vy -= 15 * dt;
    player.pos.y += vy * dt;
    if (player.pos.y <= 1.65) { player.pos.y = 1.65; vy = 0; grounded = true; jumps = 0; }
  }
  if (meleeAnim > 0) {
    meleeAnim = Math.max(0, meleeAnim - dt * 3.2);
    const swing = Math.sin((1 - meleeAnim) * Math.PI);
    gunGroup.rotation.z = -swing * 1.5;
    gunGroup.rotation.x = swing * 0.7;
    gunGroup.position.x = 0.34 - swing * 0.35;
  } else {
    gunGroup.rotation.z = 0; gunGroup.rotation.x = 0; gunGroup.position.x = 0.34;
  }
  camera.position.copy(player.pos);
  camera.position.y = player.pos.y + Math.sin(t * 2.2) * 0.02;
  camera.rotation.order = 'YXZ';
  camera.rotation.y = player.yaw;
  camera.rotation.x = player.pitch;
  gunGroup.position.z += (-0.75 - gunGroup.position.z) * 0.25;
  gunGroup.position.y = -0.32 + Math.sin(t * 2.2) * 0.008;
  if (muzzleFlash.material.opacity > 0) muzzleFlash.material.opacity -= dt * 14;
  if (muzzleGlow && muzzleGlow.material && muzzleGlow.material.opacity > 0)
    muzzleGlow.material.opacity = Math.max(0, muzzleGlow.material.opacity - dt * 11);

  // Boss AI: each teacher strafes/dashes/attacks independently (v0.22.21)
  if (!ended) {
    for (const b of bosses) {
      if (!b.group) continue;
      if (!b.alive) {
        b.group.rotation.x = Math.max(-Math.PI / 2, b.group.rotation.x - dt * 3);
        continue;
      }
      checkUlt(b); // retry after global ult cooldown
      const ph = b.phase;
      b.strafeTimer -= dt;
      if (b.strafeTimer <= 0) {
        b.strafeTimer = Math.max(0.55, 1.5 - ph * 0.28) * (0.7 + Math.random() * 0.7);
        b.target.set((Math.random() - 0.5) * 14.5, 0, -5.8 - Math.random() * 5.2);
      }
      b.dashTimer -= dt;
      if (b.dashTimer <= 0 && b.dashing <= 0 && !(b.pending && b.pending.kind === 'ult')) {
        b.dashing = 0.42;
        b.dashTimer = Math.max(2.2, 4.6 - ph * 0.7) * (0.8 + Math.random() * 0.5);
        const side = Math.random() < 0.5 ? -1 : 1;
        b.target.set(THREE.MathUtils.clamp(b.pos.x + side * (5 + Math.random() * 3.5), -7.6, 7.6),
          0, -6 - Math.random() * 4.5);
        callbacks.onHud({ telegraph: '💨 ' + b.cfg.short + ' 閃開咗！' });
      }
      const dir = b.target.clone().sub(b.pos); dir.y = 0;
      const dist = dir.length();
      if (dist > 0.15) {
        dir.normalize();
        const base = b.rage ? b.cfg.rageSpeed : b.cfg.moveSpeed;
        const sp = base * (1 + ph * 0.13) * (b.dashing > 0 ? 2.6 : 1);
        b.pos.addScaledVector(dir, dt * Math.min(sp, dist / Math.max(dt, 0.001)));
      }
      /* separation: teachers don't stack into one sprite */
      for (const o of bosses) {
        if (o === b || !o.alive) continue;
        const dx = b.pos.x - o.pos.x, dz = b.pos.z - o.pos.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.01 && d < 2.3) {
          b.pos.x += dx / d * (2.3 - d) * 0.5;
          b.pos.z += dz / d * (2.3 - d) * 0.5;
        }
      }
      b.pos.x = THREE.MathUtils.clamp(b.pos.x, -7.8, 7.8);
      b.pos.z = THREE.MathUtils.clamp(b.pos.z, -11.2, -3.8);
      if (b.dashing > 0) b.dashing -= dt;
      b.group.position.copy(b.pos);
      b.group.position.y = Math.abs(Math.sin(t * (7 + ph * 1.6) + b.slot)) * 0.06;
      b.group.rotation.y = Math.atan2(player.pos.x - b.pos.x, player.pos.z - b.pos.z);
      if (b.sprite) {
        const pulse = b.windup > 0 ? 1 + Math.sin(t * 26) * (b.pending && b.pending.kind === 'ult' ? 0.11 : 0.05) : 1;
        b.sprite.scale.setScalar(pulse);
        b.sprite.material.color.set(b.windup > 0 ? 0xffbbbb : 0xffffff);
      }
      if (b.ring) {
        b.ring.position.x = b.pos.x; b.ring.position.z = b.pos.z;
        b.ring.material.opacity = b.windup > 0 ? 0.85 : Math.max(0, b.ring.material.opacity - dt * 3);
        const rs = b.windup > 0 ? 1 + (1 - b.windup / (b.windupTotal || 0.55)) * (b.pending && b.pending.kind === 'ult' ? 2.2 : 0.5) : 1;
        b.ring.scale.set(rs, rs, 1);
      }
      if (b.pending) {
        b.windup -= dt;
        if (b.windup <= 0) firePending(b);
      } else {
        b.throwTimer -= dt;
        if (b.throwTimer <= 0) {
          const baseMs = b.rage ? b.cfg.rageThrowMs : b.cfg.throwMs;
          b.throwTimer = baseMs / 1000 * (1 - ph * 0.09) * (0.85 + Math.random() * 0.35);
          bossAttack(b);
        }
      }
      /* anti-camp per teacher */
      b.shockCd -= dt;
      const pdist = Math.hypot(player.pos.x - b.pos.x, player.pos.z - b.pos.z);
      if (pdist < 3.6 && b.shockCd <= 0) {
        b.campTimer += dt;
        if (b.campTimer > 1.1) {
          b.campTimer = 0; b.shockCd = 4;
          if (shockRing) {
            shockRing.position.x = b.pos.x; shockRing.position.z = b.pos.z;
            shockRing.scale.set(0.4, 0.4, 1); shockRing.material.opacity = 0.95;
          }
          callbacks.onHud({ telegraph: '💥 唔好黐 ' + b.cfg.short + ' 咁埋！' });
          const away = player.pos.clone().sub(b.pos); away.y = 0;
          if (away.lengthSq() < 0.01) away.set(0, 0, 1);
          away.normalize();
          player.pos.addScaledVector(away, 3.4);
          player.pos.x = THREE.MathUtils.clamp(player.pos.x, -ARENA.x, ARENA.x);
          player.pos.z = THREE.MathUtils.clamp(player.pos.z, ARENA.zMin, ARENA.zMax);
          prevPlayerPos.copy(player.pos);
          if (grounded) { vy = 3.4; grounded = false; jumps = 1; }
          hurtPlayer(Math.round(b.cfg.throwDmg * 0.75));
        }
      } else b.campTimer = Math.max(0, b.campTimer - dt * 2);
    }
    if (shockRing && shockRing.material.opacity > 0) {
      const ss = shockRing.scale.x + dt * 9;
      shockRing.scale.set(ss, ss, 1);
      shockRing.material.opacity = Math.max(0, shockRing.material.opacity - dt * 2.2);
    }
  }
  if (ended) {
    for (const b of bosses)
      if (!b.alive && b.group)
        b.group.rotation.x = Math.max(-Math.PI / 2, b.group.rotation.x - dt * 3);
  }

  // projectiles
  projectiles = projectiles.filter((p) => {
    if (p.kind === 'top') {
      p.life -= dt;
      if (p.life <= 0) { scene.remove(p.mesh); return false; }
      const want = new THREE.Vector3(player.pos.x, 1.1, player.pos.z)
        .sub(p.mesh.position).normalize().multiplyScalar(8.6);
      p.vel.lerp(want, Math.min(1, dt * 0.85));
      p.mesh.rotation.y += p.spin * dt;
    }
    p.mesh.position.addScaledVector(p.vel, dt);
    p.mesh.rotation.z += p.spin * dt;
    p.mesh.rotation.y += p.spin * 0.6 * dt;
    const d = p.mesh.position.distanceTo(new THREE.Vector3(player.pos.x, 1.4, player.pos.z));
    if (d < (p.hitRadius ?? 0.78) && !ended) {
      scene.remove(p.mesh);
      hurtPlayer(p.dmg || bossCfg.throwDmg);
      return false;
    }
    if (p.mesh.position.length() > 40 || p.mesh.position.y < 0) {
      scene.remove(p.mesh);
      return false;
    }
    return true;
  });
  tracers = tracers.filter((tr) => {
    tr.life -= dt;
    tr.line.material.opacity = Math.max(0, tr.life / 0.07) * 0.9;
    if (tr.life <= 0) { scene.remove(tr.line); return false; }
    return true;
  });

  renderer.render(scene, camera);
  const nowMs = performance.now();
  if ((!paintedOk && nowMs - lastVerifyAt > 500) ||
      (paintedOk && nowMs - paintedAt > 2000)) verifyPainted();
}

// Full per-fight reset. Root cause of "shoot dead on retry": start() called
// clock.start() (elapsedTime back to 0) but lastShot kept the previous
// fight's timestamp, so now-lastShot stayed < weapon.rate for as long as
// the previous fight had lasted. Every timer/flag must reset here.
function resetFight() {
  fightId++;
  if (reloadTimer) { clearTimeout(reloadTimer); reloadTimer = null; }
  ended = false;
  player = { pos: new THREE.Vector3(0, 1.65, 8.5), yaw: 0, pitch: 0, hp: bossCfg.playerHp || 100 };
  const cfgs = (bossCfgs && bossCfgs.length ? bossCfgs : [bossCfg]).slice(0, 4);
  ensureExtraBosses(cfgs.length);
  const spawns = SPAWNS[cfgs.length] || SPAWNS[1];
  lastUltAt = -99;
  bosses = cfgs.map((cfg, i) => {
    const group = i === 0 ? billy : extraBosses[i - 1].group;
    const sprite = i === 0 ? billySprite : extraBosses[i - 1].sprite;
    const ring = i === 0 ? telegraphRing : extraBosses[i - 1].ring;
    const b = { cfg, slot: i, alive: true,
      hp: cfg.hp, maxHp: cfg.hp,
      pos: new THREE.Vector3(spawns[i][0], 0, spawns[i][1]),
      target: new THREE.Vector3(spawns[i][0], 0, spawns[i][1]),
      group, sprite, ring,
      throwTimer: 1.9 + i * 0.85, strafeTimer: i * 0.4, rage: false, phase: 0,
      attackCount: 0, dashTimer: 4.5 + i * 1.3, dashing: 0, windup: 0,
      windupTotal: 0, pending: null, campTimer: 0, shockCd: 0, ultStage: 0 };
    if (sprite) { sprite.userData = sprite.userData || {}; sprite.userData.bossRef = b; sprite.scale.setScalar(1);
      sprite.material.color.set(0xffffff); }
    if (group) { group.rotation.set(0, 0, 0); group.position.copy(b.pos); group.visible = true; }
    if (ring) ring.material.opacity = 0;
    return b;
  });
  boss = bosses[0];
  billyPos = bosses[0].pos; billyTarget = bosses[0].target;
  playerVel.set(0, 0, 0); prevPlayerPos.copy(player.pos);
  if (shockRing) shockRing.material.opacity = 0;
  projectiles.forEach((p) => scene.remove(p.mesh));
  projectiles = [];
  tracers.forEach((tr) => scene.remove(tr.line));
  tracers = [];
  ammo = weapon.mag; reloading = false; firing = false; firePointer = null;
  lastShot = -1e9; lastMelee = -1e9;
  vy = 0; grounded = true; meleeAnim = 0; jumps = 0;
  joy.x = 0; joy.y = 0; joy.active = false; keys = {}; lookPointer = null;
  const knob = document.getElementById('joyKnob');
  if (knob) knob.style.transform = 'translate(-50%, -50%)';
  if (gunGroup) {
    gunGroup.rotation.set(0, 0, 0);
    gunGroup.position.set(0.34, -0.32, -0.75);
  }
  if (muzzleFlash) muzzleFlash.material.opacity = 0;
  if (muzzleGlow && muzzleGlow.material) muzzleGlow.material.opacity = 0;
}

window.AcmeBoss = {
  async start(opts) {
    if (!running) { rebuildStreak = 0; nextRebuildAt = 0; } // fresh entry
    callbacks = Object.assign(callbacks, opts || {});
    if (opts && opts.weapon) weapon = Object.assign({}, weapon, opts.weapon);
    if (opts && opts.melee) melee = Object.assign({}, melee, opts.melee);
    if (opts && opts.boss) bossCfg = Object.assign({}, bossCfg, opts.boss);
    bossCfgs = (opts && opts.bosses && opts.bosses.length)
      ? opts.bosses.map((c) => Object.assign({}, bossCfg, c)) : null;
    if (bossCfgs) bossCfg = Object.assign({}, bossCfg, bossCfgs[0]);
    let glLost = false;
    try { const gl = renderer && renderer.getContext(); glLost = !!(gl && gl.isContextLost()); } catch (e) {}
    if (renderer && (contextLost || glLost || !renderer.domElement.isConnected ||
        !renderer.domElement.width || !renderer.domElement.height)) {
      running = true;
      await rebuild();
      bossHud({ playerHp: player.hp, playerMax: bossCfg.playerHp || 100, ammo, mag: weapon.mag, reloading: false });
      return ready;
    }
    await init();
    if (boardFaceMesh) {
      boardFaceMesh.material.map = makeBoardTexture();
      boardFaceMesh.material.needsUpdate = true;
    }
    ensureExtraBosses(bossCfgs ? bossCfgs.length : 1);
    await setBossSprite(bossCfg.spriteUrl);
    if (bossCfgs)
      await Promise.all(bossCfgs.slice(1).map((c, i) =>
        setSprite(extraBosses[i] && extraBosses[i].sprite, c.spriteUrl)));
    if (gunGroup) gunGroup.children[0].material = mat(weapon.color, 0.5);
    resize();
    resetFight();
    bossHud({ playerHp: player.hp, playerMax: bossCfg.playerHp || 100, ammo, mag: weapon.mag, reloading: false });
    clock.start(); // elapsedTime -> 0; lastShot already reset in resetFight()
    running = true;
    if (!raf) loop();
    return ready;
  },
  stop() { running = false; paintedOk = false; stopLoop(); },
  rebuild,
  release,
  diagnostics() {
    return { ready, running,
      canvas: renderer ? [renderer.domElement.width, renderer.domElement.height] : null,
      paintedOk, paintSample,
      paintedAgoMs: paintedAt ? Math.round(performance.now() - paintedAt) : null,
      lastFrameAgoMs: lastFrameAt ? Math.round(performance.now() - lastFrameAt) : null,
      verifyAgoMs: lastVerifyAt ? Math.round(performance.now() - lastVerifyAt) : null,
      contextLost, qualityTier, rebuildCount, rebuildStreak, step,
      glVersion: (() => { try { const gl = renderer && renderer.getContext();
        return gl ? String(gl.getParameter(gl.VERSION)).slice(0, 28) : null; }
        catch (e) { return null; } })(),
      glLost: (() => { try { const gl = renderer && renderer.getContext(); return !!(gl && gl.isContextLost()); } catch (e) { return true; } })(),
      sceneChildren: scene ? scene.children.length : 0,
      containerSize: [container.clientWidth, container.clientHeight],
      canvasInDom: !!(renderer && renderer.domElement.isConnected),
      clientSize: renderer ? [renderer.domElement.clientWidth, renderer.domElement.clientHeight] : null };
  },
  // regression-test hook (lose -> restart -> shoot must fire)
  _test: {
    shoot: (t) => shoot(t), jump: () => jump(),
    endBattle: (won) => endBattle(won),
    damageBoss: (i, dmg) => bosses[i] && damageBoss(bosses[i], dmg),
    setElapsed: (t) => { if (clock) clock.elapsedTime = t; },
    state: () => ({ ammo, firing, ended, lastShot, reloading,
      playerHp: player.hp, bossHp: totalBossHp(), bossMax: totalBossMax(),
      phase: boss.phase, ultStage: boss.ultStage, jumps,
      remaining: aliveBosses().length,
      bosses: bosses.map((b) => ({ short: b.cfg.short, hp: b.hp, maxHp: b.maxHp,
        alive: b.alive, phase: b.phase, ultStage: b.ultStage, pending: !!b.pending })),
      projectiles: projectiles.length, pending: bosses.some((b) => !!b.pending) }),
  },
};
