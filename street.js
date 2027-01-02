// 《補習社帝國》補習街 v0.21.0 畫質升級（Reel 12 技：ACES/低暖太陽/AO/noise 地面/
// roughness+normal/葉透光+rim/glow 水窪倒影+caustics/距離霧）· v0.19.0（賺夠 $500 解鎖） — Firebase-only multiplayer.
// 16 plots along one street, each account owns a persistent centre that
// stays on the street while offline; buildings grow through 15 levels.
// Login, cloud save, presence, plot claims and the global leaderboard all
// use the same Firebase Realtime Database app from auth.js:
//   acmePublic/profiles/<uid>            public profile (offline included)
//   acmePublic/streets/<street>/plots/<plot> = uid   persistent claim
// If Firebase is unavailable / signed out / rules not yet published, clearly
// labelled simulated rivals fill a few plots so the street still works.
import * as THREE from 'three';
import { ROSTER, bustCanvas } from './students.js?v=0.15.0';
import {
  PLOTS_PER_STREET, FLYER_BOOST_MS, FLYER_COOLDOWN_MS,
  attractiveness, chooseCentre, cleanStats, sanitizeProfile,
  rankProfiles, choosePlot, lastSeenText, isPermissionDenied,
} from './street-core.js?v=0.19.0';
import {GFX_ON, applyRenderer, softSun, grassTexture, groundMaps, leafMaterial, contactShadow, glowSprite, setGlowNight, rimHaloSprite, puddle, hazePlane, tickGfx,} from './gfx.js?v=0.21.0';

export { attractiveness, chooseCentre, cleanStats, FLYER_BOOST_MS, FLYER_COOLDOWN_MS };
const PLOTS = PLOTS_PER_STREET;
const PLOT_X = i => (i - 7.5) * 8.4;                 // 16 in a row, all facing the street/camera
const PLOT_SIDE = i => -1;
const PLOT_Z = i => PLOT_SIDE(i) * 10.5;
const AVATAR_SPRITES = ['assets/char-student.webp', 'assets/student-girl1.webp',
  'assets/student-boy2.webp', 'assets/student-girl2.webp'];
const SIM_RIVALS = [
  { name: '阿軒（模擬對手）', level: 3, coins: 2400,
    stats: { seats: 14, teachers: 2, students: 6, stars: 2.2, fee: 38, teacherTypes: { assistant: 2 } } },
  { name: 'Mia（模擬對手）', level: 5, coins: 8600,
    stats: { seats: 30, teachers: 4, students: 18, stars: 3.4, fee: 55, teacherTypes: { billy: 1, assistant: 3 } } },
  { name: '小晴（模擬對手）', level: 2, coins: 900,
    stats: { seats: 8, teachers: 1, students: 3, stars: 1.6, fee: 30, teacherTypes: { assistant: 1 } } },
  { name: '阿傑（模擬對手）', level: 7, coins: 31000,
    stats: { seats: 60, teachers: 7, students: 40, stars: 4.1, fee: 72, teacherTypes: { billy: 1, windson: 1, assistant: 5 } } },
  { name: '子朗（模擬對手）', level: 4, coins: 5200,
    stats: { seats: 20, teachers: 3, students: 11, stars: 2.8, fee: 45, teacherTypes: { zhou: 1, assistant: 2 } } },
];
const WALKER_NAMES = ['阿明','小晴','阿軒','Mia','子朗','阿傑','樂樂','阿Dee','梵仔','小夜',
  '阿飛','凱琳','子謙','阿朗','阿晴','俊傑','詠詩','浩然','嘉欣','天佑','芷晴','朗軒','思穎','卓賢'];

let renderer, scene, camera, clock, raf = null, built = false, running = false;
let dnHemi = null, dnSun = null, dnState = null; /* v0.20 day/night */
let opts = null;              // callbacks + building data from index.html
let plots = [];               // {group, owner|null, buildingGroup, ownerSig}
let ownPlot = -1, ownUid = null, currentStreet = 1;
let avatar, avatarLabel, avatarHalo = null, avatarAO = null, avatarPos = new THREE.Vector3(0, 0, 4.5), avatarDir = 1, moving = false;
let remotes = new Map();      // id -> {sprite,label,target:Vector3,dir,plot}
let npcs = [];               // walking students （搶學生）
let walkerTimer = 3, localBoostUntil = 0, lastFlyerAt = 0;
let joyVec = { x: 0, y: 0 }, keys = {};
let camPan = { x: 0, z: 0 };
// Firebase session / listeners (auth.js owns the single Firebase app)
let fbSession = null, authSubscribed = false, connectGen = 0, connecting = false;
let profiles = new Map();     // uid -> sanitised public profile (ALL players)
let profilesLoaded = false, plotClaims = [], plotsListenerStreet = 0;
let unsubProfiles = null, unsubPlots = null, retryTimer = null;
let firebaseOnline = false, simulated = false, permissionDenied = false;
let lastPosPublish = 0, lastPublishedPos = { x: 999, z: 999 };
let publishTimer = null;
let lastRankingSig = '', lastStatusText = '';
let clouds = [], beamMat = null;
let savedOwners = null, inputBound = false; // v0.22.111 release/rebuild
const raycaster = new THREE.Raycaster();
const texCache = {};

function mat(color, rough = 0.85) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.03 });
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
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function loadTex(src) {
  if (!texCache[src]) {
    texCache[src] = new THREE.TextureLoader().load(src);
    texCache[src].colorSpace = THREE.SRGBColorSpace;
  }
  return texCache[src];
}
function rr(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function hex(c) { return '#' + c.toString(16).padStart(6, '0'); }
function shade(c, f) {
  const r = Math.min(255, ((c >> 16) & 255) * f), g = Math.min(255, ((c >> 8) & 255) * f),
    b = Math.min(255, (c & 255) * f);
  return `rgb(${r|0},${g|0},${b|0})`;
}

// ---------- building facade / sign textures ----------
function facadeTexture(b, ownerName, isOwn) {
  const floors = b.floors;
  return canvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = hex(b.color); g.fillRect(0, 0, w, h);
    // subtle vertical stripes so walls are not flat colour
    g.fillStyle = 'rgba(255,255,255,.07)';
    for (let x = 0; x < w; x += 64) g.fillRect(x, 0, 30, h);
    g.fillStyle = 'rgba(0,0,0,.08)';
    for (let x = 32; x < w; x += 64) g.fillRect(x, 0, 8, h);
    // sign band
    const signH = 86;
    g.fillStyle = b.level >= 8 ? '#10234d' : '#fff8e7';
    rr(g, 26, 16, w - 52, signH, 18); g.fill();
    g.lineWidth = 6; g.strokeStyle = b.level >= 8 ? '#ffc400' : '#1c2340'; g.stroke();
    g.textAlign = 'center';
    g.fillStyle = b.level >= 8 ? '#ffd34d' : '#1c2340';
    const title = ((isOwn ? '★ ' : '') + ownerName).slice(0, 13);
    g.font = `900 ${title.length > 8 ? 34 : 44}px "PingFang TC","Microsoft JhengHei",sans-serif`;
    g.fillText(title, w / 2, 62, w - 80);
    g.font = '800 30px "PingFang TC","Microsoft JhengHei",sans-serif';
    g.fillStyle = b.level >= 8 ? '#fff' : '#d62839';
    g.fillText(`Lv${b.level} ${b.name}`, w / 2, 94, w - 90);
    // windows
    const top = signH + 34, bottom = h - 128;
    const rows = Math.max(1, Math.min(9, floors));
    const cols = 4;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const wx = 52 + c * 112, wy = top + r * ((bottom - top) / rows);
        const wh = Math.min(64, (bottom - top) / rows - 18);
        const lit = b.level >= 13 || ((r * 7 + c * 3 + b.level) % 4 === 0);
        g.fillStyle = '#1c2340'; rr(g, wx - 4, wy - 4, 76, wh + 8, 8); g.fill();
        const grad = g.createLinearGradient(0, wy, 0, wy + wh);
        if (lit) { grad.addColorStop(0, '#fff3b0'); grad.addColorStop(1, '#ffd34d'); }
        else { grad.addColorStop(0, '#bfe6ff'); grad.addColorStop(1, '#5aa7d6'); }
        g.fillStyle = grad; rr(g, wx, wy, 68, wh, 6); g.fill();
        g.fillStyle = 'rgba(255,255,255,.55)';
        g.beginPath(); g.moveTo(wx + 8, wy + wh); g.lineTo(wx + 34, wy); g.lineTo(wx + 48, wy);
        g.lineTo(wx + 22, wy + wh); g.closePath(); g.fill();
      }
    }
    // door + awning + step
    g.fillStyle = '#d62839';
    g.beginPath(); g.moveTo(176, h - 118); g.lineTo(336, h - 118); g.lineTo(352, h - 84);
    g.lineTo(160, h - 84); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,.85)';
    for (let x = 186; x < 340; x += 34) g.fillRect(x, h - 116, 15, 30);
    g.fillStyle = '#24304f'; rr(g, 206, h - 86, 100, 86, 10); g.fill();
    g.fillStyle = '#9fd8f5'; rr(g, 218, h - 76, 34, 66, 6); g.fill(); rr(g, 260, h - 76, 34, 66, 6); g.fill();
    g.fillStyle = '#ffc400'; g.beginPath(); g.arc(250, h - 42, 5, 0, 7); g.fill();
    // ground floor side windows / posters
    g.fillStyle = '#fff8e7'; rr(g, 56, h - 96, 92, 70, 8); g.fill();
    g.strokeStyle = '#1c2340'; g.lineWidth = 4; g.stroke();
    g.fillStyle = '#d62839'; g.font = '900 30px "PingFang TC",sans-serif';
    g.fillText('招生中', 102, h - 52);
    g.fillStyle = '#fff8e7'; rr(g, 364, h - 96, 92, 70, 8); g.fill(); g.stroke();
    g.fillStyle = '#1f9d4d'; g.fillText('0→100分', 410, h - 52);
  });
}
function sideTexture(b) {
  return canvasTexture(256, 512, (g, w, h) => {
    g.fillStyle = shade(b.color, 0.82); g.fillRect(0, 0, w, h);
    const rows = Math.max(1, Math.min(9, b.floors));
    for (let r = 0; r < rows; r++) for (let c = 0; c < 2; c++) {
      const wx = 36 + c * 112, wy = 60 + r * ((h - 130) / rows);
      const wh = Math.min(58, (h - 130) / rows - 16);
      g.fillStyle = '#1c2340'; rr(g, wx - 3, wy - 3, 72, wh + 6, 7); g.fill();
      g.fillStyle = b.level >= 13 ? '#ffd34d' : '#8fc7e8';
      rr(g, wx, wy, 66, wh, 5); g.fill();
    }
  });
}
function emptyPlotTexture() {
  return canvasTexture(384, 256, (g, w, h) => {
    g.fillStyle = '#fff8e7'; rr(g, 8, 8, w - 16, h - 16, 22); g.fill();
    g.lineWidth = 8; g.strokeStyle = '#1c2340'; g.stroke();
    g.textAlign = 'center'; g.fillStyle = '#d62839';
    g.font = '900 84px "PingFang TC","Microsoft JhengHei",sans-serif';
    g.fillText('待租', w / 2, 118);
    g.fillStyle = '#42506e'; g.font = '800 36px "PingFang TC",sans-serif';
    g.fillText('空地 · 等新校長', w / 2, 182);
  });
}
function labelSprite(text, own) {
  const tex = canvasTexture(384, 96, (g, w, h) => {
    g.fillStyle = own ? '#ffc400' : 'rgba(255,248,231,.95)';
    rr(g, 34, 10, w - 68, 62, 30); g.fill();
    g.lineWidth = 5; g.strokeStyle = '#1c2340'; g.stroke();
    g.fillStyle = '#1c2340'; g.textAlign = 'center';
    const label = text.slice(0, 12);
    g.font = `900 ${label.length > 8 ? 30 : 38}px "PingFang TC","Microsoft JhengHei",sans-serif`;
    g.fillText(label, w / 2, 54, w - 84);
  });
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set(2.6, 0.65, 1);
  return sp;
}
function studentSprite(student, scale = 1.55) {
  const tex = new THREE.CanvasTexture(bustCanvas(student));
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set(scale * 0.74, scale, 1);
  sp.center.set(0.5, 0.08);
  return sp;
}
function charSprite(src, scale = 1.9) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: loadTex(src), transparent: true, depthWrite: false }));
  sp.scale.set(scale, scale, 1);
  sp.center.set(0.5, 0.08);
  return sp;
}

// ---------- scene ----------
function tree(x, z, s = 1) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 1.5, 8), mat(0x8a5a33));
  trunk.position.y = 0.75; trunk.castShadow = true; g.add(trunk);
  [[0, 2.1, 0, 1.05], [-0.62, 1.65, 0.15, 0.72], [0.62, 1.7, -0.1, 0.78]].forEach(([x2, y, z2, r]) => {
    const c = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), leafMaterial());
    c.position.set(x2, y, z2); c.castShadow = true; g.add(c);
  });
  const ao = contactShadow(1.25, 1.05, 0.36); ao.position.y = 0.02; g.add(ao);
  g.position.set(x, 0, z); g.scale.setScalar(s);
  return g;
}
function lamp(x, z) {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 3.4, 8), mat(0x33415c, 0.6));
  pole.position.y = 1.7; pole.castShadow = true; g.add(pole);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12),
    new THREE.MeshStandardMaterial({ color: 0xfff3b0, emissive: 0xffd34d, emissiveIntensity: 0.9 }));
  bulb.position.y = 3.5; g.add(bulb);
  const glow = glowSprite(0xffd98a, 2.6, 0.5); glow.position.y = 3.5; g.add(glow);
  const ao = contactShadow(0.55, 0.45, 0.3); ao.position.y = 0.02; g.add(ao);
  g.position.set(x, 0, z);
  return g;
}
function buildScene(container) {
  renderer = new THREE.WebGLRenderer({ antialias: true });
  applyRenderer(renderer, 1.14); // v0.21 ACES filmic (was missing on street)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5)); // v0.22.111
  container.appendChild(renderer.domElement);
  renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none';

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x8fd3f4);
  scene.fog = new THREE.Fog(0xa8dcf5, GFX_ON ? 46 : 70, GFX_ON ? 118 : 150); // foreground clear, skyline hazes
  camera = new THREE.PerspectiveCamera(55, 1, 0.1, 300);
  clock = new THREE.Clock();

  dnHemi = new THREE.HemisphereLight(0xdff4ff, 0x8a9a6a, 1.05);
  scene.add(dnHemi);
  const sun = new THREE.DirectionalLight(0xffe3b3, 2.25); dnSun = sun;
  sun.position.set(30, 21, 17); // low warm sun -> long soft shadows
  softSun(sun, { normalBias: 0.55 });
  sun.shadow.camera.left = -45; sun.shadow.camera.right = 45;
  sun.shadow.camera.top = 35; sun.shadow.camera.bottom = -35;
  sun.shadow.camera.far = 110;
  scene.add(sun); scene.add(sun.target);
  scene.userData.sun = sun;
  if (GFX_ON) { // warm rim/back light so canopies + sprites pop off the sky
    const rim = new THREE.DirectionalLight(0xffc98a, 0.85);
    rim.position.set(-26, 14, -30);
    scene.add(rim);
  }

  // ground: grass base, road, sidewalks
  const grassTex = GFX_ON ? grassTexture() : null;
  if (grassTex) grassTex.repeat.set(42, 17);
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(220, 90),
    GFX_ON ? new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1 })
           : mat(0x7ec850, 1));
  grass.rotation.x = -Math.PI / 2; grass.position.y = -0.03; grass.receiveShadow = true;
  scene.add(grass);
  const roadTex = canvasTexture(512, 256, (g, w, h) => {
    g.fillStyle = '#3c4657'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.06)';
    for (let i = 0; i < 1600; i++) {
      g.fillStyle = i % 4 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.20)';
      g.fillRect((i * 61) % w, (i * 97) % h, 3, 2);
    }
    for (let i = 0; i < 14; i++) { // worn shiny patches / patched tar
      g.fillStyle = 'rgba(16,20,28,.12)';
      g.beginPath(); g.ellipse((i * 83) % w, (i * 47) % h, 26 + (i % 4) * 12, 9 + (i % 3) * 5, 0, 0, 7); g.fill();
    }
    g.fillStyle = '#ffd34d';
    for (let x = 10; x < w; x += 86) g.fillRect(x, h / 2 - 5, 48, 10);
    g.fillStyle = 'rgba(255,255,255,.9)';
    g.fillRect(0, 12, w, 7); g.fillRect(0, h - 19, w, 7);
  });
  roadTex.wrapS = THREE.RepeatWrapping; roadTex.repeat.set(9, 1);
  const roadMaps = GFX_ON ? groundMaps('road') : null;
  if (roadMaps) { roadMaps.roughnessMap.repeat.set(18, 2); roadMaps.normalMap.repeat.set(18, 2); }
  const road = new THREE.Mesh(new THREE.PlaneGeometry(150, 8.4),
    new THREE.MeshStandardMaterial({ map: roadTex, roughness: 1,
      ...(roadMaps || {}), normalScale: new THREE.Vector2(0.55, 0.55) }));
  road.rotation.x = -Math.PI / 2; road.receiveShadow = true;
  scene.add(road);
  [-5.9, 5.9].forEach(z => {
    const walkTex = canvasTexture(256, 128, (g, w, h) => {
      g.fillStyle = '#e8ddc8'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) { // procedural grain + worn patches
        g.fillStyle = i % 3 ? 'rgba(140,118,84,.16)' : 'rgba(255,252,240,.20)';
        g.fillRect((i * 37) % w, (i * 53) % h, 3, 2);
      }
      const edge = g.createLinearGradient(0, 0, 0, h); // AO darkening at kerb edges
      edge.addColorStop(0, 'rgba(60,48,28,.30)'); edge.addColorStop(0.18, 'rgba(60,48,28,0)');
      edge.addColorStop(0.82, 'rgba(60,48,28,0)'); edge.addColorStop(1, 'rgba(60,48,28,.30)');
      g.fillStyle = edge; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(120,100,70,.45)'; g.lineWidth = 3;
      for (let x = 0; x <= w; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
      g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
    });
    walkTex.wrapS = THREE.RepeatWrapping; walkTex.repeat.set(16, 1);
    const walkMaps = GFX_ON ? groundMaps('walk') : null;
    if (walkMaps) { walkMaps.roughnessMap.repeat.set(24, 2); walkMaps.normalMap.repeat.set(24, 2); }
    const walk = new THREE.Mesh(new THREE.PlaneGeometry(150, 3.4),
      new THREE.MeshStandardMaterial({ map: walkTex, roughness: 1,
        ...(walkMaps || {}), normalScale: new THREE.Vector2(0.4, 0.4) }));
    walk.rotation.x = -Math.PI / 2; walk.position.set(0, 0.01, z); walk.receiveShadow = true;
    scene.add(walk);
  });
  // zebra crossings
  [-21, 0, 21].forEach(x => {
    for (let i = 0; i < 5; i++) {
      const stripe = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.85), mat(0xffffff, 0.9));
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(x, 0.02, -3.2 + i * 1.6);
      stripe.receiveShadow = true;
      scene.add(stripe);
    }
  });

  // reflective puddles along the kerb (planar-reflection + caustics adaptation)
  [[-31, -3.4, 5.2, 1.7], [-9.5, 3.55, 4.4, 1.5], [13, -3.5, 5.8, 1.8],
   [34, 3.45, 4.6, 1.5], [52, -3.4, 5.0, 1.6], [-52, 3.5, 4.8, 1.6]].forEach(([x, z, w, d]) => {
    const p = puddle(w, d); p.position.set(x, 0.035, z); scene.add(p);
  });
  // distance haze sheets in front of the skyline (volumetric fog fake)
  [[0, 7, -27, 190, 15, 0.20], [0, 6, 30, 190, 13, 0.14]].forEach(([x, y, z, w, h, o]) => {
    const hz = hazePlane(w, h, 0xdff2ff, o);
    hz.position.set(x, y, z);
    if (z > 0) hz.rotation.y = Math.PI;
    scene.add(hz);
  });

  // distant HK skyline + hills + clouds
  for (let i = 0; i < 34; i++) {
    const hgt = 7 + ((i * 37) % 17);
    const b = box(4 + (i % 4), hgt, 4, i % 3 ? 0x9db8cc : 0x7d9db5,
      -78 + i * 4.8, hgt / 2, i % 2 ? -34 - (i % 5) * 2 : 36 + (i % 4) * 2);
    b.castShadow = false;
    scene.add(b);
  }
  for (let i = 0; i < 7; i++) {
    const cloud = new THREE.Group();
    [[0, 0, 0, 2.6], [2.2, -0.3, 0, 1.9], [-2.2, -0.4, 0, 1.7]].forEach(([x, y, z, r]) => {
      const s = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, opacity: 0.92 }));
      s.position.set(x, y, z); s.scale.y = 0.55; cloud.add(s);
    });
    cloud.position.set(-60 + i * 19, 24 + (i % 3) * 3.5, -26 + (i % 4) * 13);
    clouds.push(cloud); scene.add(cloud);
  }

  // plots
  plots = [];
  for (let i = 0; i < PLOTS; i++) {
    const group = new THREE.Group();
    group.position.set(PLOT_X(i), 0, PLOT_Z(i));
    if (PLOT_SIDE(i) > 0) group.rotation.y = Math.PI;
    scene.add(group);
    plots.push({ group, owner: null, building: null });
    renderPlot(i);
    // street furniture between plots
    if (i !== 7) {
      scene.add(tree(PLOT_X(i) + 4.2, PLOT_SIDE(i) * 6.4, 0.95 + (i % 3) * 0.14));
    }
    if (i % 2 === 0) scene.add(lamp(PLOT_X(i), PLOT_SIDE(i) * 4.9));
  }
  // foreground trees on the near sidewalk for depth
  for (let x = -52; x <= 52; x += 17.5) scene.add(tree(x + 3, 7.4, 0.8));
  // street name arch at centre
  const archTex = canvasTexture(1024, 160, (g, w, h) => {
    g.fillStyle = '#10234d'; rr(g, 6, 6, w - 12, h - 12, 34); g.fill();
    g.lineWidth = 7; g.strokeStyle = '#ffc400'; g.stroke();
    g.textAlign = 'center'; g.fillStyle = '#ffd34d';
    g.font = '900 72px "PingFang TC","Microsoft JhengHei",sans-serif';
    g.fillText('補習街 · ACME STREET', w / 2, 104);
  });
  const arch = new THREE.Mesh(new THREE.PlaneGeometry(13, 2.05),
    new THREE.MeshStandardMaterial({ map: archTex, transparent: true, side: THREE.DoubleSide }));
  arch.position.set(0, 7.6, 0);
  scene.add(arch);
  const archGlow = glowSprite(0xffd34d, 9, 0.30); archGlow.position.set(0, 7.6, 0.4);
  scene.add(archGlow);
  [-6.8, 6.8].forEach(x => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 7.6, 10), mat(0xd62839, 0.6));
    post.position.set(x, 3.8, 0); post.castShadow = true; scene.add(post);
  });

  // own avatar
  avatar = charSprite(AVATAR_SPRITES[0], 2.35);
  avatar.position.copy(avatarPos);
  scene.add(avatar);
  avatarHalo = rimHaloSprite(0xffd98a, 3.1, 0.18);
  scene.add(avatarHalo);
  avatarAO = contactShadow(0.85, 0.6, 0.34);
  scene.add(avatarAO);
  avatarLabel = null;

  bindInput(container);
  resize();
  if (!buildScene._rz) { buildScene._rz = true;
    window.addEventListener('resize', resize); }
  built = true;
}

function renderPlot(i) {
  const plot = plots[i];
  if (plot.building) {
    plot.group.remove(plot.building);
    plot.building.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => {
        if (m.userData && m.userData.gfxShared) return; // shared gfx cache survives rebuilds
        if (m.map && !(m.map.userData && m.map.userData.gfxShared)) m.map.dispose();
        m.dispose();
      });
    });
    plot.building = null;
  }
  const g = new THREE.Group();
  g.userData.plot = i;
  const owner = plot.owner;
  // plot slab + pavement edge
  const slab = box(7.6, 0.22, 6.4, owner ? 0xd9c9a8 : 0xa8d98a, 0, 0.11, 0);
  slab.castShadow = false;
  g.add(slab);
  const slabAO = contactShadow(4.1, 3.5, 0.26); slabAO.position.y = 0.24; g.add(slabAO);

  if (!owner) {
    // empty plot: grass, 待租 board, little fence, tree
    const board = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.4),
      new THREE.MeshStandardMaterial({ map: emptyPlotTexture(), transparent: true, side: THREE.DoubleSide }));
    board.position.set(0, 1.9, 1.6);
    g.add(board);
    [-1.3, 1.3].forEach(x => {
      const post = box(0.16, 1.5, 0.16, 0x8a5a33, x, 0.75, 1.55);
      g.add(post);
    });
    for (let x = -3.3; x <= 3.3; x += 1.1) g.add(box(0.14, 0.85, 0.08, 0xffffff, x, 0.45, 3.05));
    g.add(box(7, 0.12, 0.08, 0xffffff, 0, 0.72, 3.05));
    const t = tree(-2.7, -1.4, 0.85); g.add(t);
    const t2 = tree(2.8, -0.6, 0.65); g.add(t2);
  } else {
    const b = opts.buildings[owner.level - 1];
    const isOwn = i === ownPlot;
    const height = 2.5 + b.floors * 1.55;
    const width = 6.1 + Math.min(1.1, b.level * 0.07);
    const depth = 4.6;
    const front = new THREE.MeshStandardMaterial({ map: facadeTexture(b, owner.name, isOwn), roughness: 0.85 });
    const side = new THREE.MeshStandardMaterial({ map: sideTexture(b), roughness: 0.9 });
    const roof = mat(shadeNum(b.color, 0.62), 0.95);
    const body = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth),
      [side, side, roof, roof, front, side]);
    body.position.set(0, height / 2 + 0.2, -0.5);
    body.castShadow = true; body.receiveShadow = true;
    body.userData.plot = i;
    g.add(body);
    // parapet + roof trim
    const trim = box(width + 0.35, 0.34, depth + 0.35, b.level >= 15 ? 0xffc400 : 0xffffff,
      0, height + 0.34, -0.5);
    g.add(trim);
    // entrance step + planters
    g.add(box(2.4, 0.22, 1.0, 0xb9c6dd, 0, 0.2, 2.15));
    [-2.5, 2.5].forEach(x => {
      g.add(box(0.9, 0.55, 0.9, 0xc46a4a, x, 0.42, 2.0));
      const bush = new THREE.Mesh(new THREE.SphereGeometry(0.52, 14, 10), leafMaterial());
      bush.position.set(x, 0.95, 2.0); bush.castShadow = true; g.add(bush);
    });
    if (b.level >= 8) {
      // LED sign glow strip
      const led = new THREE.Mesh(new THREE.BoxGeometry(width * 0.92, 0.2, 0.12),
        new THREE.MeshStandardMaterial({ color: 0xffd34d, emissive: 0xffb300, emissiveIntensity: 1.6 }));
      led.position.set(0, height - 0.35, depth / 2 - 0.42);
      g.add(led);
      const ledGlow = glowSprite(0xffc400, width * 1.15, 0.34);
      ledGlow.position.set(0, height - 0.35, depth / 2 - 0.2);
      g.add(ledGlow);
    }
    if (b.level >= 11) {
      // rooftop ACME sign
      const signTex = canvasTexture(512, 128, (gg, w, h) => {
        gg.fillStyle = '#10234d'; rr(gg, 4, 4, w - 8, h - 8, 24); gg.fill();
        gg.lineWidth = 6; gg.strokeStyle = '#ffc400'; gg.stroke();
        gg.textAlign = 'center'; gg.fillStyle = '#ffd34d';
        gg.font = '900 72px sans-serif'; gg.fillText('ACME ★', w / 2, 88);
      });
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.15),
        new THREE.MeshStandardMaterial({ map: signTex, transparent: true, side: THREE.DoubleSide,
          emissive: 0x664d00, emissiveIntensity: 0.35 }));
      sign.position.set(0, height + 1.25, -0.5);
      g.add(sign);
      [-1.8, 1.8].forEach(x => g.add(box(0.14, 0.8, 0.14, 0x33415c, x, height + 0.6, -0.5)));
    }
    if (b.level >= 14) {
      // helipad
      const padTex = canvasTexture(256, 256, (gg, w, h) => {
        gg.fillStyle = '#33415c'; gg.beginPath(); gg.arc(128, 128, 124, 0, 7); gg.fill();
        gg.lineWidth = 10; gg.strokeStyle = '#ffd34d';
        gg.beginPath(); gg.arc(128, 128, 104, 0, 7); gg.stroke();
        gg.fillStyle = '#fff'; gg.textAlign = 'center';
        gg.font = '900 130px sans-serif'; gg.fillText('H', 128, 172);
      });
      const pad = new THREE.Mesh(new THREE.CircleGeometry(1.9, 28),
        new THREE.MeshStandardMaterial({ map: padTex, transparent: true }));
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(0, height + 0.53, -0.5);
      g.add(pad);
    }
    if (b.level >= 15) {
      // golden crown + light beam landmark
      const crown = new THREE.Group();
      const band = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.7, 0.8, 8, 1, true),
        new THREE.MeshStandardMaterial({ color: 0xffc400, metalness: 0.55, roughness: 0.3,
          emissive: 0x8a5a00, emissiveIntensity: 0.45, side: THREE.DoubleSide }));
      crown.add(band);
      for (let k = 0; k < 8; k++) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.5, 6),
          new THREE.MeshStandardMaterial({ color: 0xffd34d, metalness: 0.55, roughness: 0.3,
            emissive: 0x8a5a00, emissiveIntensity: 0.4 }));
        const a = k / 8 * Math.PI * 2;
        spike.position.set(Math.cos(a) * 1.55, 1.05, Math.sin(a) * 1.55);
        crown.add(spike);
        const gem = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10),
          new THREE.MeshStandardMaterial({ color: k % 2 ? 0xd62839 : 0x2b7de9,
            emissive: k % 2 ? 0xd62839 : 0x2b7de9, emissiveIntensity: 0.7 }));
        gem.position.set(Math.cos(a) * 1.68, 0, Math.sin(a) * 1.68);
        crown.add(gem);
      }
      crown.position.set(0, height + 1.6, -0.5);
      crown.userData.spin = true;
      g.add(crown);
      beamMat = new THREE.MeshBasicMaterial({ color: 0xffe98a, transparent: true, opacity: 0.32,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.7, 46, 18, 1, true), beamMat);
      beam.position.set(0, height + 24, -0.5);
      g.add(beam);
    }
    if (isOwn) {
      // golden outline ring so you can spot your own centre
      const ring = new THREE.Mesh(new THREE.RingGeometry(3.9, 4.25, 40),
        new THREE.MeshBasicMaterial({ color: 0xffc400, transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(0, 0.26, 0.4);
      ring.userData.pulse = true;
      g.add(ring);
    }
  }
  g.traverse(o => { if (o.isMesh && o.userData.plot == null) o.userData.plot = i; });
  plot.building = g;
  plot.group.add(g);
}
function shadeNum(c, f) {
  const r = Math.min(255, ((c >> 16) & 255) * f), g = Math.min(255, ((c >> 8) & 255) * f),
    b = Math.min(255, (c & 255) * f);
  return (r << 16) | (g << 8) | b;
}

// ---------- walking students （搶學生 v0.15.0） ----------
// Students spawn at either end of the street, walk the pavement and enrol
// at ONE centre chosen by attractiveness, simulated locally against the
// persistent centres on this street (offline centres included).
// Only new walkers are contested — nobody's enrolled students get stolen.
function centreStats(plotIdx) {
  const owner = plots[plotIdx].owner;
  if (!owner) return null;
  const st = owner.stats || {};
  return {
    level: owner.level, stars: st.stars, teachers: st.teachers,
    seats: st.seats, students: st.students, fee: st.fee,
    boost: (owner.boostUntil || 0) > Date.now()
      || (plotIdx === ownPlot && Date.now() < localBoostUntil),
  };
}
function spawnWalkerVisual(msg) {
  const student = ROSTER[Math.abs(msg.studentId || 0) % ROSTER.length];
  const sprite = studentSprite(student, 1.7);
  const label = labelSprite(msg.studentName || student.name, false);
  label.scale.set(1.7, 0.43, 1);
  const npc = {
    sprite, label, name: msg.studentName || student.name,
    studentId: msg.studentId, target: msg.plot,
    ownerId: msg.ownerId, ownerName: msg.ownerName,
    pos: new THREE.Vector3(msg.spawnX, 0, -5.9),
    dir: msg.dir || (msg.spawnX < 0 ? 1 : -1),
    speed: 3.4 + Math.random() * 0.9, phase: Math.random() * 9,
    state: msg.plot == null ? 'pass' : 'walk', counted: false,
  };
  sprite.position.copy(npc.pos);
  scene.add(sprite); scene.add(label);
  npcs.push(npc);
  if (npc.target != null && npc.target === ownPlot && opts.onWalkerChosen) {
    opts.onWalkerChosen({
      studentName: npc.name, plot: npc.target, ownerId: npc.ownerId,
      ownerName: npc.ownerName, own: npc.target === ownPlot,
    });
  }
}
function spawnLocalWalker() {
  const fromLeft = Math.random() < 0.5;
  const spawnX = fromLeft ? -58 : 58;
  const centres = plots.map((p, i) => p.owner ? {
    plot: i, plotX: PLOT_X(i), ownerId: p.owner.id, ownerName: p.owner.name,
    stats: centreStats(i),
  } : null).filter(Boolean);
  const chosen = chooseCentre(centres, spawnX);
  spawnWalkerVisual({
    studentId: Math.floor(Math.random() * ROSTER.length),
    studentName: WALKER_NAMES[Math.floor(Math.random() * WALKER_NAMES.length)],
    spawnX, dir: fromLeft ? 1 : -1,
    plot: chosen ? chosen.plot : null,
    ownerId: chosen ? chosen.ownerId : null,
    ownerName: chosen ? chosen.ownerName : null,
  });
}
function updateNpcs(dt, time) {
  // No server simulation: walkers spawn locally and choose among the
  // persistent centres on this street (offline centres included).
  // Only a walker entering YOUR centre pays out; other centres are
  // visual only and never generate feed messages or fake gains.
  walkerTimer -= dt;
  if (walkerTimer <= 0) {
    walkerTimer = (Date.now() < localBoostUntil ? 4.5 : 7) + Math.random() * 4;
    if (plots.some(p => p.owner)) spawnLocalWalker();
  }
  for (let i = npcs.length - 1; i >= 0; i--) {
    const npc = npcs[i];
    let done = false;
    if (npc.state === 'walk') {
      const doorX = PLOT_X(npc.target);
      const dx = doorX - npc.pos.x;
      if (Math.abs(dx) < 0.35) npc.state = 'enter';
      else {
        npc.dir = dx >= 0 ? 1 : -1;
        npc.pos.x += npc.dir * Math.min(Math.abs(dx), npc.speed * dt);
        npc.pos.z += (-5.9 - npc.pos.z) * Math.min(1, dt * 3);
      }
    } else if (npc.state === 'enter') {
      npc.pos.z -= npc.speed * 0.85 * dt; // up the step to the door
      if (npc.pos.z <= PLOT_SIDE(npc.target) * 7.7) {
        if (!npc.counted) {
          npc.counted = true;
          if (npc.target === ownPlot && opts.onStudentEnter)
            opts.onStudentEnter({ studentName: npc.name, studentId: npc.studentId });
          // simulated rival actually gains the student (fills their seats)
          const owner = plots[npc.target] && plots[npc.target].owner;
          if (owner && owner.simulated && owner.stats)
            owner.stats.students = Math.min(owner.stats.seats, (owner.stats.students || 0) + 1);
        }
        done = true;
      }
    } else { // pass: every centre full, walk through and leave
      npc.pos.x += npc.dir * npc.speed * dt;
      if (Math.abs(npc.pos.x) > 64) done = true;
    }
    if (done) {
      scene.remove(npc.sprite); scene.remove(npc.label);
      npcs.splice(i, 1);
      continue;
    }
    npc.sprite.position.set(npc.pos.x,
      Math.abs(Math.sin(time * 7.5 + npc.phase)) * 0.13, npc.pos.z);
    npc.sprite.scale.x = 1.7 * 0.74 * (npc.dir >= 0 ? 1 : -1);
    npc.label.position.set(npc.pos.x, 2.05, npc.pos.z);
  }
}

// ---------- input ----------
function bindInput(container) {
  const el = renderer.domElement; // new canvas each rebuild: bind it;
  // joystick + keyboard are persistent DOM/window: bind once (below)
  let down = null;
  el.addEventListener('pointerdown', e => {
    down = { x: e.clientX, y: e.clientY, t: Date.now(), moved: 0 };
  });
  el.addEventListener('pointermove', e => {
    if (!down) return;
    const dx = e.clientX - down.x, dy = e.clientY - down.y;
    down.moved = Math.max(down.moved, Math.hypot(dx, dy));
    if (down.moved > 8) {
      camPan.x = THREE.MathUtils.clamp(camPan.x - dx * 0.012, -7, 7);
      camPan.z = THREE.MathUtils.clamp(camPan.z - dy * 0.012, -4, 4);
      down.x = e.clientX; down.y = e.clientY;
    }
  });
  el.addEventListener('pointerup', e => {
    if (!down) return;
    const wasTap = down.moved < 8 && Date.now() - down.t < 450;
    down = null;
    if (!wasTap) return;
    const rect = el.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(plots.map(p => p.building).filter(Boolean), true);
    if (hits.length && hits[0].object.userData.plot != null && opts.onTapPlot) {
      opts.onTapPlot(hits[0].object.userData.plot);
    }
  });
  if (inputBound) return;
  inputBound = true;
  // joystick (DOM in index.html)
  const joy = document.getElementById('stJoy');
  const knob = document.getElementById('stJoyKnob');
  if (joy && knob) {
    let joyId = null;
    const setKnob = (dx, dy) => {
      knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    };
    joy.addEventListener('pointerdown', e => {
      joyId = e.pointerId; joy.setPointerCapture(e.pointerId);
      move(e);
    });
    const move = e => {
      if (e.pointerId !== joyId) return;
      const r = joy.getBoundingClientRect();
      let dx = e.clientX - (r.left + r.width / 2);
      let dy = e.clientY - (r.top + r.height / 2);
      const len = Math.hypot(dx, dy), max = r.width / 2 - 8;
      if (len > max) { dx = dx / len * max; dy = dy / len * max; }
      setKnob(dx, dy);
      joyVec.x = dx / max; joyVec.y = dy / max;
    };
    joy.addEventListener('pointermove', move);
    const end = e => {
      if (e.pointerId !== joyId) return;
      joyId = null; joyVec.x = 0; joyVec.y = 0; setKnob(0, 0);
    };
    joy.addEventListener('pointerup', end);
    joy.addEventListener('pointercancel', end);
  }
  window.addEventListener('keydown', e => { keys[e.key.toLowerCase()] = true; });
  window.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
}
function resize() {
  if (!renderer) return;
  const c = renderer.domElement.parentElement;
  const w = c.clientWidth || window.innerWidth, h = c.clientHeight || window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = camera.aspect < 0.8 ? 62 : 52;
  camera.updateProjectionMatrix();
}

// ---------- Firebase multiplayer ----------
function ownData() {
  return (opts && opts.getOwn) ? opts.getOwn()
    : { name: '學生', level: 1, coins: 0, earned: 0, stats: null };
}
function setStatus(text) {
  const sig = text + '|' + simulated;
  if (sig === lastStatusText) return;
  lastStatusText = sig;
  if (opts && opts.onStatus) opts.onStatus(text, simulated);
}

function ownerFromProfile(p, plotIdx) {
  return {
    ...p, id: p.uid, plot: plotIdx, street: currentStreet,
    stats: cleanStats(p.stats), own: p.uid === ownUid, simulated: false,
  };
}
function ownOwnerLocal() {
  const own = ownData();
  const p = ownUid ? profiles.get(ownUid) : null;
  return {
    uid: ownUid, id: ownUid || 'own',
    name: own.name || (p && p.name) || '學生',
    level: own.level || (p && p.level) || 1,
    coins: own.coins || 0,
    earned: own.earned != null ? own.earned : ((p && p.earned) || 0),
    stats: cleanStats(own.stats, p && p.stats),
    street: currentStreet, plot: ownPlot,
    online: firebaseOnline || !!(p && p.online),
    lastSeen: (p && p.lastSeen) || Date.now(),
    updatedAt: Date.now(),
    x: avatarPos.x, z: avatarPos.z, dir: avatarDir,
    boostUntil: Math.max(localBoostUntil, (p && p.boostUntil) || 0),
    flyerAt: Math.max(lastFlyerAt, (p && p.flyerAt) || 0),
    own: true, simulated: false,
  };
}
function setPlotOwner(i, owner) {
  const plot = plots[i];
  if (!plot) return;
  const sig = owner
    ? [owner.id, owner.name, owner.level, i === ownPlot ? 'own' : ''].join('|')
    : '';
  plot.owner = owner;
  if (plot.ownerSig !== sig) {
    plot.ownerSig = sig;
    if (built) renderPlot(i);
  }
}
function clearNpcs() {
  for (const npc of npcs) {
    if (scene) { scene.remove(npc.sprite); scene.remove(npc.label); }
  }
  npcs = [];
}
function removeRemote(uid) {
  const r = remotes.get(uid);
  if (!r) return;
  if (scene) { scene.remove(r.sprite); if (r.label) scene.remove(r.label); }
  remotes.delete(uid);
}
function clearRemotes() {
  for (const uid of [...remotes.keys()]) removeRemote(uid);
}
function upsertRemote(p, plotIdx) {
  let r = remotes.get(p.uid);
  const x = p.x != null ? p.x : PLOT_X(plotIdx);
  const z = p.z != null ? p.z : PLOT_SIDE(plotIdx) * 6.2;
  if (!r) {
    let hash = 0;
    for (const ch of String(p.uid)) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
    const sprite = charSprite(AVATAR_SPRITES[hash % AVATAR_SPRITES.length], 2.15);
    sprite.position.set(x, 0, z);
    scene.add(sprite);
    r = { sprite, label: null, target: new THREE.Vector3(x, 0, z),
      dir: p.dir || 1, name: '', plot: plotIdx };
    remotes.set(p.uid, r);
  }
  r.plot = plotIdx;
  r.target.set(x, 0, z);
  r.dir = p.dir || 1;
  if (r.name !== p.name) {
    r.name = p.name;
    if (r.label) scene.remove(r.label);
    r.label = labelSprite(p.name || '學生', false);
    scene.add(r.label);
  }
}

// Rebuild plot owners + remote avatars from claims + profiles.
// Offline owners keep their building/name/stats; only the avatar sprite
// is presence-gated. A claim whose profile now points at another
// street/plot is stale (reassigned) and ignored.
function reconcileStreet() {
  if (!built || simulated) return;
  const seen = new Set();
  const desiredRemotes = new Map();
  for (let i = 0; i < PLOTS; i++) {
    const uid = plotClaims[i] || null;
    let owner = null;
    if (uid && !seen.has(uid)) {
      const p = profiles.get(uid);
      if (uid === ownUid && i === ownPlot) {
        owner = ownOwnerLocal();
      } else if (p && p.street === currentStreet && p.plot === i) {
        owner = ownerFromProfile(p, i);
      } else if (p && p.street == null && uid !== ownUid) {
        // Claim landed before the profile's street/plot update did.
        owner = ownerFromProfile(p, i);
      } else if (!p) {
        owner = {
          uid, id: uid, name: '校長', level: 1, coins: 0, earned: 0,
          stats: cleanStats(null), street: currentStreet, plot: i,
          online: false, lastSeen: 0, updatedAt: 0, x: null, z: null,
          dir: 1, boostUntil: 0, flyerAt: 0,
          own: false, simulated: false, pendingProfile: true,
        };
      }
      if (owner) seen.add(uid);
    }
    if (!owner && i === ownPlot && ownUid) owner = ownOwnerLocal();
    setPlotOwner(i, owner);
    if (owner && !owner.own && owner.online && !owner.pendingProfile) {
      const p = profiles.get(owner.uid);
      if (p) desiredRemotes.set(owner.uid, { profile: p, plot: i });
    }
  }
  for (const uid of [...remotes.keys()])
    if (!desiredRemotes.has(uid)) removeRemote(uid);
  for (const { profile, plot } of desiredRemotes.values())
    upsertRemote(profile, plot);
  updateStatus();
  emitRanking();
}
function updateStatus() {
  if (simulated || !firebaseOnline) return;
  const owners = plots.map(p => p.owner).filter(o => o && !o.simulated);
  const online = owners.filter(o => o.online).length;
  setStatus(`🟢 補習街 ${currentStreet} 號 · 在線 ${online} 人 · 共 ${owners.length} 間（離線都喺度）`);
}
function emitRanking() {
  if (!opts || !opts.onRanking) return;
  let list, meta;
  if (profilesLoaded) {
    list = rankProfiles(profiles, ownUid);
    if (ownUid && !list.some(r => r.own)) {
      // Own profile write hasn't landed yet: show own local row too.
      list = rankProfiles([...profiles.values(), ownOwnerLocal()], ownUid);
    }
    meta = { global: true, simulated: false, permissionDenied: false };
  } else {
    const now = Date.now();
    list = plots.map((p, i) => p.owner ? {
      ...p.owner, plot: i, street: currentStreet,
      own: i === ownPlot, simulated: !!p.owner.simulated,
      lastSeenText: lastSeenText(p.owner, now),
    } : null).filter(Boolean)
      .sort((a, b) => b.level - a.level || b.coins - a.coins);
    meta = { global: false, simulated: true, permissionDenied };
  }
  // Position sync fires profile updates ~5x/sec; only re-render the
  // leaderboard when something it actually shows has changed.
  const sig = ownUid + '|' + meta.global + '|' + meta.permissionDenied + '|'
    + list.map(r => [r.uid || r.id, r.name, r.level, r.coins, r.earned || 0,
      r.online ? 1 : 0, r.lastSeenText || '', r.street || '', r.plot,
      r.simulated ? 1 : 0, r.own ? 1 : 0].join(',')).join(';');
  if (sig === lastRankingSig) return;
  lastRankingSig = sig;
  opts.onRanking(list, meta);
}
function applyProfiles(val) {
  const prev = profiles;
  const next = new Map();
  if (val && typeof val === 'object') {
    for (const [uid, raw] of Object.entries(val)) {
      const p = sanitizeProfile(uid, raw);
      if (p) next.set(uid, p);
    }
  }
  profiles = next;
  profilesLoaded = true;
  permissionDenied = false;
  const own = ownUid ? profiles.get(ownUid) : null;
  if (own) {
    lastFlyerAt = Math.max(lastFlyerAt, own.flyerAt || 0);
    localBoostUntil = Math.max(localBoostUntil, own.boostUntil || 0);
  }
  // Flyer feed: only a real transition on this street, never initial load.
  if (prev.size && opts && opts.onFlyer) {
    const now = Date.now();
    for (const p of profiles.values()) {
      if (p.uid === ownUid || p.street !== currentStreet) continue;
      const before = prev.get(p.uid);
      if (before && (before.boostUntil || 0) <= now && (p.boostUntil || 0) > now)
        opts.onFlyer({ id: p.uid, name: p.name, plot: p.plot, boostUntil: p.boostUntil });
    }
  }
  if (simulated) {
    simulated = false;
    clearNpcs();
  }
  reconcileStreet();
}
function normalizeClaims(val) {
  const claims = new Array(PLOTS).fill(null);
  if (val && typeof val === 'object') {
    for (let i = 0; i < PLOTS; i++) {
      const v = Array.isArray(val) ? val[i] : val[i];
      claims[i] = (typeof v === 'string' && v) ? v : null;
    }
  }
  return claims;
}
function applyPlotClaims(val, street) {
  if (street !== currentStreet) return;
  plotClaims = normalizeClaims(val);
  reconcileStreet();
}
function detachListeners() {
  if (unsubProfiles) { try { unsubProfiles(); } catch (e) {} unsubProfiles = null; }
  if (unsubPlots) { try { unsubPlots(); } catch (e) {} unsubPlots = null; }
  plotsListenerStreet = 0;
}
function resetAccountState() {
  connectGen++;
  connecting = false;
  detachListeners();
  if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
  if (publishTimer) { clearTimeout(publishTimer); publishTimer = null; }
  profiles = new Map();
  profilesLoaded = false;
  plotClaims = [];
  firebaseOnline = false;
  simulated = false;
  permissionDenied = false;
  ownUid = null;
  ownPlot = -1;
  currentStreet = 1;
  localBoostUntil = 0;
  lastFlyerAt = 0;
  lastPosPublish = 0;
  lastPublishedPos = { x: 999, z: 999 };
  avatarPos.set(0, 0, 4.5);
  avatarDir = 1;
  lastRankingSig = '';
  lastStatusText = '';
  clearRemotes();
  clearNpcs();
  if (built) plots.forEach((plot, i) => setPlotOwner(i, null));
}
function enterSimulated(reason) {
  if (!built || firebaseOnline) return;
  simulated = true;
  profilesLoaded = false;
  permissionDenied = reason === 'denied';
  clearRemotes();
  clearNpcs();
  if (ownPlot < 0) ownPlot = 2;
  const spots = [1, 4, 6, 9, 12];
  for (let i = 0; i < PLOTS; i++) {
    if (i === ownPlot) {
      const owner = ownOwnerLocal();
      owner.online = false;
      owner.lastSeen = 0;
      setPlotOwner(i, owner);
      continue;
    }
    const k = spots.indexOf(i);
    if (k >= 0) {
      const r = SIM_RIVALS[k];
      setPlotOwner(i, {
        uid: null, id: 'sim' + k, name: r.name, level: r.level,
        coins: r.coins, earned: 0, stats: JSON.parse(JSON.stringify(r.stats)),
        street: currentStreet, plot: i, online: false, lastSeen: 0,
        updatedAt: 0, x: null, z: null, dir: 1, boostUntil: 0, flyerAt: 0,
        own: false, simulated: true,
      });
    } else {
      setPlotOwner(i, null);
    }
  }
  avatarPos.set(PLOT_X(ownPlot), 0, PLOT_SIDE(ownPlot) * 6.2);
  setStatus(reason === 'denied'
    ? '🟡 Firebase 權限未開通 · 模擬街道（publish rules 後 refresh）'
    : reason === 'offline'
      ? '🟡 離線模式 · 模擬街道'
      : reason === 'signedout'
        ? '🟡 未登入 · 模擬街道'
        : '🟡 連唔到 Firebase · 模擬街道');
  emitRanking();
  scheduleRetry();
}
function scheduleRetry() {
  if (retryTimer) clearTimeout(retryTimer);
  if (!fbSession || !fbSession.signedIn) return;
  // Rules published while the street is open: recover without a refresh.
  retryTimer = setTimeout(() => {
    retryTimer = null;
    if (running && simulated && fbSession && fbSession.signedIn)
      connectFirebase(fbSession);
  }, 15000);
}
let authWaitTries = 0;
function subscribeAuth() {
  if (authSubscribed) return;
  const auth = (typeof window !== 'undefined') ? window.AcmeAuth : null;
  if (auth && auth.onSessionChange) {
    authSubscribed = true;
    auth.onSessionChange(handleSession);
    return;
  }
  if (++authWaitTries <= 40) setTimeout(subscribeAuth, 150);
  else if (running) enterSimulated('signedout');
}
function handleSession(session) {
  fbSession = session;
  if (!session || !session.ready) {
    if (running && !firebaseOnline && !simulated)
      setStatus('連線緊去 Firebase 補習街…');
    return;
  }
  if (!session.signedIn || !session.db) {
    if (ownUid || firebaseOnline || profilesLoaded) resetAccountState();
    if (built && opts)
      enterSimulated(session.offlineMode ? 'offline' : 'signedout');
    return;
  }
  if (session.uid !== ownUid) {
    resetAccountState();
    ownUid = session.uid;
    if (built && opts) connectFirebase(session);
  } else if (built && opts && !firebaseOnline && !connecting) {
    connectFirebase(session);
  }
}
async function claimPlot(session) {
  const { ref, get, runTransaction } = session.dbFns;
  const db = session.db, uid = session.uid;
  let ownProfile = null;
  const ownSnap = await get(ref(db, 'acmePublic/profiles/' + uid));
  if (ownSnap.exists()) ownProfile = sanitizeProfile(uid, ownSnap.val());
  if (ownProfile && ownProfile.street != null && ownProfile.plot != null) {
    const path = `acmePublic/streets/${ownProfile.street}/plots/${ownProfile.plot}`;
    const snap = await get(ref(db, path));
    if (snap.val() === uid)
      return { street: ownProfile.street, plot: ownProfile.plot,
        existing: true, profile: ownProfile };
    if (snap.val() == null) {
      const res = await runTransaction(ref(db, path),
        cur => (cur == null || cur === uid) ? uid : undefined);
      if (res.committed && res.snapshot.val() === uid)
        return { street: ownProfile.street, plot: ownProfile.plot,
          existing: true, profile: ownProfile };
    }
    // Someone else holds the recorded plot: fall through and reassign.
  }
  for (let street = 1; street <= 100; street++) {
    const plotsPath = `acmePublic/streets/${street}/plots`;
    let claims = normalizeClaims((await get(ref(db, plotsPath))).val());
    for (let attempt = 0; attempt < 4; attempt++) {
      const choice = choosePlot(claims, uid);
      if (!choice) break; // street full: next street
      if (choice.already)
        return { street, plot: choice.plot, existing: true, profile: ownProfile };
      const res = await runTransaction(
        ref(db, `${plotsPath}/${choice.plot}`),
        cur => (cur == null || cur === uid) ? uid : undefined);
      if (res.committed && res.snapshot.val() === uid)
        return { street, plot: choice.plot, existing: false, profile: ownProfile };
      // Lost a race for that plot: re-read and pick the next free one.
      claims = normalizeClaims((await get(ref(db, plotsPath))).val());
    }
  }
  throw new Error('補習街全部滿晒');
}
function attachPlotsListener(session, street, gen) {
  if (plotsListenerStreet === street && unsubPlots) return;
  if (unsubPlots) { try { unsubPlots(); } catch (e) {} unsubPlots = null; }
  plotsListenerStreet = street;
  const { ref, onValue } = session.dbFns;
  unsubPlots = onValue(
    ref(session.db, `acmePublic/streets/${street}/plots`),
    // uid check (not connect gen): a retry reuses this listener.
    snap => { if (ownUid === session.uid) applyPlotClaims(snap.val(), street); },
    err => {
      if (ownUid !== session.uid) return;
      unsubPlots = null; plotsListenerStreet = 0;
      firebaseOnline = false;
      enterSimulated(isPermissionDenied(err) ? 'denied' : 'offline');
    });
}
async function connectFirebase(session) {
  if (!session || !session.db || !session.signedIn) return;
  if (connecting && ownUid === session.uid) return;
  if (firebaseOnline && ownUid === session.uid) {
    publishOwnProfile();
    updateStatus();
    emitRanking();
    return;
  }
  const gen = ++connectGen;
  connecting = true;
  ownUid = session.uid;
  fbSession = session;
  if (!simulated) setStatus('連線緊去 Firebase 補習街…');
  try {
    if (!unsubProfiles) {
      const { ref, onValue } = session.dbFns;
      unsubProfiles = onValue(
        ref(session.db, 'acmePublic/profiles'),
        // uid check (not connect gen): a retry reuses this listener.
        snap => { if (ownUid === session.uid) applyProfiles(snap.val()); },
        err => {
          if (ownUid !== session.uid) return;
          unsubProfiles = null;
          connecting = false;
          firebaseOnline = false;
          enterSimulated(isPermissionDenied(err) ? 'denied' : 'offline');
        });
    }
    const prevPlot = ownPlot;
    const claim = await claimPlot(session);
    if (gen !== connectGen) return;
    currentStreet = claim.street;
    ownPlot = claim.plot;
    if (claim.profile) {
      lastFlyerAt = Math.max(lastFlyerAt, claim.profile.flyerAt || 0);
      localBoostUntil = Math.max(localBoostUntil, claim.profile.boostUntil || 0);
    }
    attachPlotsListener(session, currentStreet, gen);
    firebaseOnline = true;
    connecting = false;
    permissionDenied = false;
    if (claim.existing && claim.profile
        && claim.profile.x != null && claim.profile.z != null
        && prevPlot < 0) {
      avatarPos.set(claim.profile.x, 0, claim.profile.z);
      avatarDir = claim.profile.dir || 1;
    } else if (prevPlot !== ownPlot) {
      avatarPos.set(PLOT_X(ownPlot), 0, PLOT_SIDE(ownPlot) * 6.2);
    }
    if (window.AcmeAuth && window.AcmeAuth.ensurePresence) {
      try { await window.AcmeAuth.ensurePresence(); } catch (e) {}
    }
    if (gen !== connectGen) return;
    await publishOwnProfile();
    if (gen !== connectGen) return;
    reconcileStreet();
  } catch (e) {
    if (gen !== connectGen) return;
    connecting = false;
    firebaseOnline = false;
    enterSimulated(isPermissionDenied(e) ? 'denied' : 'offline');
  }
}
async function publishOwnProfile() {
  if (!fbSession || !fbSession.db || !ownUid || fbSession.uid !== ownUid)
    return false;
  const own = ownData();
  const p = profiles.get(ownUid);
  const patch = {
    name: own.name || '學生',
    level: own.level || 1,
    coins: own.coins || 0,
    earned: own.earned != null ? own.earned : ((p && p.earned) || 0),
    stats: cleanStats(own.stats, p && p.stats),
    online: true,
    lastSeen: Date.now(),
    updatedAt: Date.now(),
    x: Math.round(avatarPos.x * 100) / 100,
    z: Math.round(avatarPos.z * 100) / 100,
    dir: avatarDir,
    boostUntil: Math.max(localBoostUntil, (p && p.boostUntil) || 0),
    flyerAt: Math.max(lastFlyerAt, (p && p.flyerAt) || 0),
  };
  // Only publish a plot once it is really claimed, never the tentative
  // simulated plot.
  if (firebaseOnline && ownPlot >= 0) {
    patch.street = currentStreet;
    patch.plot = ownPlot;
  }
  try {
    const { ref, update } = fbSession.dbFns;
    await update(ref(fbSession.db, 'acmePublic/profiles/' + ownUid), patch);
    return true;
  } catch (e) {
    if (isPermissionDenied(e)) permissionDenied = true;
    return false;
  }
}
function schedulePublishOwn() {
  if (publishTimer) clearTimeout(publishTimer);
  publishTimer = setTimeout(() => {
    publishTimer = null;
    publishOwnProfile();
  }, 700);
}
function publishPosition(force) {
  if (!firebaseOnline || !fbSession || !fbSession.db || !ownUid) return;
  const now = performance.now();
  const movedFar = Math.hypot(
    avatarPos.x - lastPublishedPos.x, avatarPos.z - lastPublishedPos.z) > 0.04;
  if (!force && now - lastPosPublish < 200) return;
  if (!force && !movedFar && now - lastPosPublish < 5000) return;
  lastPosPublish = now;
  lastPublishedPos = { x: avatarPos.x, z: avatarPos.z };
  try {
    const { ref, update } = fbSession.dbFns;
    update(ref(fbSession.db, 'acmePublic/profiles/' + ownUid), {
      x: Math.round(avatarPos.x * 100) / 100,
      z: Math.round(avatarPos.z * 100) / 100,
      dir: avatarDir,
      online: true,
      lastSeen: Date.now(),
      updatedAt: Date.now(),
    }).catch(() => {});
  } catch (e) {}
}

// ---------- main loop ----------
function animate() {
  if (!running) return;
  raf = requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const time = clock.elapsedTime;

  // movement: joystick + WASD/arrows, relative to camera (street runs along X)
  let mx = joyVec.x, mz = joyVec.y;
  if (keys['a'] || keys['arrowleft']) mx -= 1;
  if (keys['d'] || keys['arrowright']) mx += 1;
  if (keys['w'] || keys['arrowup']) mz -= 1;
  if (keys['s'] || keys['arrowdown']) mz += 1;
  const len = Math.hypot(mx, mz);
  moving = len > 0.12;
  if (moving) {
    const speed = 7.2 * Math.min(1, len);
    avatarPos.x = THREE.MathUtils.clamp(avatarPos.x + mx / (len || 1) * speed * dt, -62, 62);
    avatarPos.z = THREE.MathUtils.clamp(avatarPos.z + mz / (len || 1) * speed * dt, -7.6, 7.6);
    if (Math.abs(mx) > 0.15) avatarDir = mx >= 0 ? 1 : -1;
    camPan.x *= 0.96; camPan.z *= 0.96;
  }
  avatar.position.set(avatarPos.x,
    moving ? Math.abs(Math.sin(time * 9)) * 0.16 : Math.sin(time * 2.2) * 0.04, avatarPos.z);
  avatar.scale.x = 2.35 * avatarDir;
  if (avatarHalo) avatarHalo.position.set(avatarPos.x, 1.25, avatarPos.z - 0.25);
  if (avatarAO) avatarAO.position.set(avatarPos.x, 0.03, avatarPos.z);
  if (avatarLabel) avatarLabel.position.set(avatarPos.x, 2.95, avatarPos.z);
  publishPosition(false);

  // remote avatars smooth toward targets
  for (const r of remotes.values()) {
    const before = r.sprite.position.clone();
    r.sprite.position.lerp(new THREE.Vector3(r.target.x, 0, r.target.z), Math.min(1, dt * 9));
    const dist = before.distanceTo(r.sprite.position);
    r.sprite.position.y = dist > 0.004 ? Math.abs(Math.sin(time * 9)) * 0.15 : 0;
    r.sprite.scale.x = 2.15 * (r.dir >= 0 ? 1 : -1);
    if (r.label) r.label.position.set(r.sprite.position.x, 2.8, r.sprite.position.z);
  }

  updateNpcs(dt, time);
  clouds.forEach((c, i) => {
    c.position.x += dt * (0.35 + i * 0.05);
    if (c.position.x > 85) c.position.x = -85;
  });
  // crown spin / ring pulse / beam shimmer
  plots.forEach(p => {
    if (!p.building) return;
    p.building.traverse(o => {
      if (o.userData.spin) o.rotation.y += dt * 0.7;
      if (o.userData.pulse) {
        const s = 1 + Math.sin(time * 3.2) * 0.045;
        o.scale.set(s, s, 1);
      }
    });
  });
  if (beamMat) beamMat.opacity = 0.26 + Math.sin(time * 2.4) * 0.09;
  tickGfx(time); // puddle caustic shimmer

  // camera follow (portrait-friendly: higher + further back)
  const portrait = camera.aspect < 0.8;
  const camTarget = new THREE.Vector3(
    avatarPos.x + camPan.x, 0, avatarPos.z * 0.35 + camPan.z);
  const camPos = new THREE.Vector3(
    camTarget.x, portrait ? 30 : 24, camTarget.z + (portrait ? 27 : 30));
  camera.position.lerp(camPos, Math.min(1, dt * 4.5));
  camera.lookAt(camTarget.x, 1.6 + Math.max(0, (ownData().level - 6)) * 0.6, camTarget.z - 2.5);
  const sun = scene.userData.sun;
  if (sun) {
    sun.position.set(avatarPos.x + 30, 21, 17);
    sun.target.position.set(avatarPos.x, 0, 0);
  }
  renderer.render(scene, camera);
}

/* v0.22.111: fully release the street WebGL context on exit (was
   stop() only, context live forever — see tycoon3d). Plot owners are
   kept in module state and restored on re-entry; Firebase listeners
   and presence are untouched. */
function releaseStreet() {
  running = false;
  if (raf) cancelAnimationFrame(raf);
  raf = null;
  savedOwners = plots.map((p) => p.owner || null);
  if (scene) scene.traverse((o) => {
    if (o.geometry) { try { o.geometry.dispose(); } catch (e) {} }
    if (o.material) (Array.isArray(o.material) ? o.material : [o.material])
      .forEach((m) => { if (!(m.userData && m.userData.gfxShared)) {
        try { m.dispose(); } catch (e) {} } });
  });
  if (renderer) {
    try { renderer.dispose(); } catch (e) {}
    try { renderer.forceContextLoss(); } catch (e) {}
    if (renderer.domElement) renderer.domElement.remove();
  }
  renderer = null; scene = null; camera = null; clock = null;
  built = false; plots = []; npcs = []; clouds = []; beamMat = null;
  remotes.clear(); avatar = null; avatarLabel = null;
  avatarHalo = null; avatarAO = null;
}

// ---------- public API ----------
function setDayNight(t) {
  dnState = t;
  if (!scene || !t) return;
  const sky = new THREE.Color(t.sky[0]/255, t.sky[1]/255, t.sky[2]/255);
  scene.background = sky;
  if (scene.fog) scene.fog.color.copy(sky);
  if (dnHemi) dnHemi.intensity = t.hemi;
  if (dnSun) { dnSun.intensity = t.sun;
    dnSun.color.setRGB(t.sunColor[0]/255, t.sunColor[1]/255, t.sunColor[2]/255); }
  setGlowNight(1 - Math.min(1, (t.sun || 0) / 2.2)); // lamps/LED bloom after dark
}
window.AcmeStreet = {
  setDayNight,
  release: releaseStreet,
  start(container, options) {
    opts = options;
    // v0.22.111: never reuse a lost context; release + rebuild fresh
    if (built && renderer) { try { const gl = renderer.getContext();
      if (gl && gl.isContextLost()) releaseStreet(); } catch (e) { releaseStreet(); } }
    if (!built) { buildScene(container);
      if (savedOwners) savedOwners.forEach((o, i) => { if (o) setPlotOwner(i, o); });
    }
    if (dnState) setDayNight(dnState);
    running = true;
    resize();
    const own = ownData();
    if (avatarLabel) scene.remove(avatarLabel);
    avatarLabel = labelSprite(own.name, true);
    scene.add(avatarLabel);
    // Show own building immediately on a tentative plot while Firebase
    // loads; the persistent claim may move it to the assigned plot.
    if (ownPlot < 0) {
      ownPlot = 2;
      avatarPos.set(PLOT_X(ownPlot), 0, PLOT_SIDE(ownPlot) * 6.2);
    }
    if (!firebaseOnline && !profilesLoaded) {
      const owner = ownOwnerLocal();
      owner.online = false;
      setPlotOwner(ownPlot, owner);
    } else if (firebaseOnline) {
      reconcileStreet();
    }
    camera.position.set(avatarPos.x, 30, avatarPos.z + 27);
    clock.getDelta();
    animate();
    subscribeAuth();
    const auth = window.AcmeAuth;
    if (auth && auth.getSession) handleSession(auth.getSession());
    if (firebaseOnline) {
      if (auth && auth.ensurePresence) auth.ensurePresence();
      publishOwnProfile();
      updateStatus();
    }
    emitRanking();
  },
  stop() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = null;
    joyVec.x = 0; joyVec.y = 0;
    // Keep listeners + presence: your centre (and avatar) stay on the
    // street while you manage the classroom. Position heartbeat pauses;
    // disconnect/logout flips presence offline via auth.js.
    publishPosition(true);
  },
  refreshOwn() {
    if (!built) return;
    const own = ownData();
    if (avatarLabel) scene.remove(avatarLabel);
    avatarLabel = labelSprite(own.name, true);
    scene.add(avatarLabel);
    if (ownPlot >= 0 && simulated) {
      const owner = ownOwnerLocal();
      owner.online = false;
      owner.lastSeen = 0;
      setPlotOwner(ownPlot, owner);
    } else if (firebaseOnline) {
      reconcileStreet();
    }
    schedulePublishOwn();
    if (fbSession && fbSession.signedIn && fbSession.db
        && !firebaseOnline && !connecting)
      connectFirebase(fbSession);
    emitRanking();
  },
  plotInfo(i) {
    const p = plots[i];
    const owner = p && p.owner ? { ...p.owner } : null;
    return {
      plot: i,
      street: currentStreet,
      owner,
      own: i === ownPlot,
      simulated: !!(owner && owner.simulated),
      online: !!(owner && owner.online),
      lastSeen: owner ? (owner.lastSeen || 0) : 0,
      lastSeenText: owner ? lastSeenText(owner) : '',
    };
  },
  ownPlotIndex() { return ownPlot; },
  streetNumber() { return currentStreet; },
  isOnline() { return firebaseOnline; },
  isSimulated() { return simulated; },
  isPermissionDenied() { return permissionDenied; },
  // 派傳單: returns {ok} or {ok:false, retryMs}; caller pays the coins.
  // Boost + cooldown are written to the public profile so other players
  // see the boost and the cooldown survives reloads / devices.
  flyer() {
    const now = Date.now();
    if (now - lastFlyerAt < FLYER_COOLDOWN_MS)
      return { ok: false, retryMs: FLYER_COOLDOWN_MS - (now - lastFlyerAt) };
    lastFlyerAt = now;
    localBoostUntil = now + FLYER_BOOST_MS;
    if (firebaseOnline) publishOwnProfile();
    return { ok: true, boostUntil: localBoostUntil };
  },
  boostLeftMs() { return Math.max(0, localBoostUntil - Date.now()); },
  flyerCooldownMs() {
    return Math.max(0, FLYER_COOLDOWN_MS - (Date.now() - lastFlyerAt));
  },
  focusOwn() {
    if (ownPlot >= 0) avatarPos.set(PLOT_X(ownPlot), 0, PLOT_SIDE(ownPlot) * 6.2);
  },
};
