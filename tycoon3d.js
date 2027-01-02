// 《補習社帝國》經營課室 v0.21.0 畫質升級（木地板 noise/roughness/normal、牆腳 AO、
// 窗光 caustic shimmer、燈/星 glow、老師 rim halo、低暖太陽）· v0.14.0 — building = space only; desks/chairs bought,
// placed by player (custom layout), chair levels, multiple teachers.
// Real furniture models (Kenney Furniture Kit, CC0) + cartoon student sprites
// matching the game's poster art. Drag to orbit.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { bustCanvas } from './students.js?v=0.15.0';
import {GFX_ON, applyRenderer, softSun, groundMaps, contactShadow, aoStrip, glowSprite, rimHalo, causticPatch, tickGfx,} from './gfx.js?v=0.21.0';

const container = document.getElementById('tyFloor');
let renderer, scene, camera, clock, raf = null, ready = false;
let running = false, watchdog = null, lastFrameAt = 0; // rAF-stall watchdog
let paintedOk = false, paintedAt = 0, lastVerifyAt = 0; // v0.21.9 real-paint proof
let paintFailStreak = 0, paintSample = null; // v0.21.12 latch + diagnostics
let contextLost = false, qualityTier = 0, rebuildCount = 0, listenersBound = false;
let rebuildPromise = null; // v0.22.110: never stack rebuilds (see rebuild())
/* v0.22.111 (dih Chrome v110: boss lose -> classroom stuck 515s,
   ctx=LOST paint=NO rebuild=380): the rebuild loop itself exhausted
   Chrome. Every contextlost scheduled a rebuild 700ms later; each new
   context was lost again (other scenes' contexts still live: school/
   campus/street only ever stop()ed, never released), so ~1 rebuild/s
   for 8+ minutes, each stacking window listeners. Structural fix:
   (a) index/school release EVERY other scene's context on entry, so
   only ONE WebGL context is live at a time; (b) auto-rebuild is
   capped + exponential backoff, reset only by proven paint, a fresh
   entry, or the manual retry button; (c) contextlost first waits for
   webglcontextrestored instead of instantly tearing down; (d)
   intentional release (forceContextLoss) no longer fires the
   '3D interrupted' toast/rebuild path; (e) window listeners bind once. */
const REBUILD_DELAYS = [2500, 5000, 12000, 30000, 60000];
let rebuildStreak = 0, nextRebuildAt = 0, rebuildTimer = null;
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
let step = 'module'; // v0.22.103 debug: which stage is stuck
let assetsLoading = false; // v0.22.100 rebuild-safe asset load
let initGen = 0; // stale window listeners from dead renderers no-op
let dnHemi = null, dnSun = null, dnFill = null, dnState = null; /* v0.20 day/night */
let desks = [], students = [], items = {}, fanBlades = null;
let boardStars, boardFace, trimMats = [], posterMesh, teacherSprite, billyTeacher=null, billyTexGlobal=null;
let billyShown = false;
/* Interior mirrors building level: floors + real seat counts (v0.11.0).
   Visible desk cap per floor for phone perf; seat counts stay honest in UI. */
const MAX_VISIBLE_DESKS = 36;
const MAX_STUDENTS = 16;
let buildingInfo = { level: 1, cap: 8, interiorFloors: 1, name: '破舊細課室' };
let currentFloor = 0;
let floorSeats = [8];        // SPACE (max seats) per floor; sum = cap. Not owned seats.
let layoutData = {};         // floor -> [{x,z,rot,chairLv,broken}] placed desk+chair sets
let seatsOwned = 0;
let busySeats = new Set();   // "floor:index" transient
let editMode = false, selectedIdx = -1, dragDesk = null, dragValid = true;
let editCallbacks = { onLayoutChange: () => {}, onSelect: () => {}, onTapCell: () => {} };
let gridHelper = null, selectRing = null;
let teacherFigures = [], teacherList = [], assistantsCount = 0;
let mrsLeeTex = null;
let teacherTexById = {}; // real teacher sprites; procedural bust = fallback
/* Layout grid: desk+chair footprint = 1 cell. 7 cols x 4 rows = 28 placed/floor max. */
const GRID_X = [-4.5, -3, -1.5, 0, 1.5, 3, 4.5];
const GRID_Z = [-1.7, 0, 1.7, 3.4];
const DESK_SCALE = 0.82;
function placedOn(f) { return (layoutData[f] || []).length; }
function placedTotal() { return Object.values(layoutData).reduce((a, arr) => a + arr.length, 0); }
function cellFree(f, x, z, exceptIdx) {
  return !(layoutData[f] || []).some((s, i) => i !== exceptIdx && s.x === x && s.z === z);
}
function snapCell(x, z) {
  const gx = GRID_X.reduce((a, b) => Math.abs(b - x) < Math.abs(a - x) ? b : a);
  const gz = GRID_Z.reduce((a, b) => Math.abs(b - z) < Math.abs(a - z) ? b : a);
  return { x: gx, z: gz };
}
function cleanLayout() {
  const out = {};
  Object.keys(layoutData).forEach((f) => {
    out[f] = (layoutData[f] || []).map((s) => ({
      x: s.x, z: s.z, rot: s.rot || 0, chairLv: s.chairLv || 1, broken: !!s.broken,
    }));
  });
  return out;
}
const FLOOR_SUBJECTS = ['綜合課室','數學專層','英文專層','中文專層','科學專層','自修室',
  '電腦室','圖書館','VIP 課室','實驗室','空中課室','帝國課室'];
const FLOOR_TRIMS = [0x9fd8f2,0xffc400,0x7ee787,0xff9db1,0xa5d8ff,0xd0bfff,
  0xffd8a8,0x99e9f2,0xffe066,0xb2f2bb,0xfcc2d7,0xffe45e];
function floorLabel(f){ return f===0 ? '地下' : f+'樓'; }
function floorSubject(f){
  if (buildingInfo.level===4) return f===0?'課室 A':'課室 B';
  if (buildingInfo.level===5) return f===0?'綜合課室':'數學專層';
  if (buildingInfo.level===6) return ['中文專層','英文專層','數學 · 科學'][f]||FLOOR_SUBJECTS[f%12];
  return FLOOR_SUBJECTS[f%FLOOR_SUBJECTS.length];
}
function distributeSeats(cap, floors){
  const base=Math.floor(cap/floors), rem=cap-base*floors, out=[];
  for(let f=0;f<floors;f++) out.push(base+(f<rem?1:0));
  return out;
}
function deskLayout(n){
  const cols=Math.max(2,Math.ceil(Math.sqrt(n*1.55)));
  const rows=Math.ceil(n/cols);
  const xSpan=Math.min(8.9, Math.max(3.4,(cols-1)*1.95));
  const zSpan=Math.min(5.4, Math.max(0,(rows-1)*1.72));
  const xStep=cols>1?xSpan/(cols-1):0, zStep=rows>1?zSpan/(rows-1):0;
  const scale=Math.max(0.52, Math.min(1, (xStep||2)/2.05, (zStep||1.9)/1.85));
  const pos=[];
  for(let i=0;i<n;i++){
    const r=Math.floor(i/cols), c=i%cols;
    const rowCount=Math.min(cols,n-r*cols);
    const rowSpan=(rowCount-1)*xStep;
    pos.push({x:-rowSpan/2+c*xStep, z:-1.15+r*zStep+(rows===1?1.2:0), scale});
  }
  return pos;
}
let camAngle = Math.PI / 4, camTargetAngle = Math.PI / 4;
let dragging = false, lastX = 0, dragMoved = 0;
let callbacks = { onPay: () => {}, onTapStudent: () => {} };
let nextStudentUid = 1;
const models = {};
const studentTextures = [];
const bustTexCache = new Map();
function bustTexture(student){
  if(!bustTexCache.has(student.id)){
    const t=new THREE.CanvasTexture(bustCanvas(student));
    t.colorSpace=THREE.SRGBColorSpace; bustTexCache.set(student.id,t);
  }
  return bustTexCache.get(student.id);
}

const MODEL_FILES = ['desk', 'chair', 'bookcaseOpen', 'books', 'pottedPlant', 'plantSmall1',
  'rugRectangle', 'lampRoundFloor', 'computerScreen', 'laptop', 'ceilingFan', 'trashcan',
  'coatRackStanding', 'sideTableDrawers', 'loungeChair', 'bear', 'cardboardBoxOpen', 'speaker'];
const STUDENT_SPRITES = ['assets/char-student.webp', 'assets/student-girl1.webp',
  'assets/student-boy2.webp', 'assets/student-girl2.webp'];

function mat(color, rough = 0.85) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.02 });
}
function box(w, h, d, color, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  return m;
}
function ball(r, color, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 18), mat(color, 0.65));
  m.position.set(x, y, z); m.castShadow = true;
  return m;
}
function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function floorTexture() {
  return canvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = '#d9a05f'; g.fillRect(0, 0, w, h);
    const rows = 6;
    for (let r = 0; r < rows; r++) {
      const y = r * h / rows;
      g.fillStyle = r % 2 ? '#cf9550' : '#e2ab6a';
      g.fillRect(0, y, w, h / rows);
      g.fillStyle = 'rgba(120,72,30,.55)';
      g.fillRect(0, y, w, 3);
      const joint = (r * 197) % w;
      g.fillRect(joint, y, 3, h / rows);
      for (let i = 0; i < 260; i++) { // procedural grain speckle per plank
        g.fillStyle = i % 3 ? 'rgba(120,72,30,.14)' : 'rgba(255,226,170,.16)';
        g.fillRect((i * 47 + r * 31) % w, y + ((i * 29) % (h / rows)), 7, 2);
      }
      g.strokeStyle = 'rgba(150,95,45,.35)';
      for (let i = 0; i < 5; i++) {
        g.beginPath();
        const gy = y + 12 + i * 14;
        g.moveTo(0, gy); g.bezierCurveTo(w * .3, gy + 4, w * .6, gy - 4, w, gy + 2);
        g.stroke();
      }
    }
  });
}
function boardTexture(subject, label) {
  return canvasTexture(1024, 420, (g, w, h) => {
    g.fillStyle = '#23513e'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.05)';
    for (let i = 0; i < 40; i++) g.fillRect(Math.random() * w, Math.random() * h, 90, 22);
    g.fillStyle = '#f7f7ea';
    g.font = 'bold 64px "PingFang TC","Microsoft JhengHei",sans-serif';
    g.fillText((label?label+' · ':'')+(subject||'數學補習班'), 48, 92);
    g.font = '52px "PingFang TC","Microsoft JhengHei",sans-serif';
    g.fillText('先除後乘', 48, 190);
    g.fillText('SSS · SAS · ASA', 48, 272);
    g.fillText('0 分 → 100 分！', 48, 354);
    g.strokeStyle = '#f7f7ea'; g.lineWidth = 6;
    g.beginPath(); g.moveTo(700, 320); g.lineTo(880, 320); g.lineTo(790, 130); g.closePath(); g.stroke();
    g.font = '44px sans-serif'; g.fillText('a²+b²=c²', 690, 96);
    g.fillStyle = '#ffd166'; g.font = 'bold 54px sans-serif';
    g.fillText('★ ★ ★', 700, 392);
  });
}
function windowTexture() {
  return canvasTexture(384, 448, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#7ec8f2'); grad.addColorStop(1, '#dff4ff');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffe066'; g.beginPath(); g.arc(310, 78, 42, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,.9)';
    [[90, 80], [210, 130], [130, 180]].forEach(([x, y]) => {
      g.beginPath(); g.ellipse(x, y, 62, 24, 0, 0, 7); g.fill();
      g.beginPath(); g.ellipse(x + 40, y + 8, 46, 19, 0, 0, 7); g.fill();
    });
    // Hong Kong skyline
    const cols = ['#9db8cc', '#7d9db5', '#b5c9d9', '#8aa8bf'];
    let x = -10;
    for (let i = 0; x < w; i++) {
      const bw = 44 + (i * 37) % 40, bh = 130 + (i * 83) % 170;
      g.fillStyle = cols[i % cols.length];
      g.fillRect(x, h - bh, bw, bh);
      g.fillStyle = 'rgba(255,255,230,.85)';
      for (let wy = h - bh + 14; wy < h - 16; wy += 26)
        for (let wx = x + 8; wx < x + bw - 10; wx += 18) g.fillRect(wx, wy, 9, 12);
      x += bw + 6;
    }
  });
}
function posterTexture() {
  return canvasTexture(320, 420, (g, w, h) => {
    g.fillStyle = '#fff8e6'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffc400'; g.fillRect(0, 0, w, 120);
    g.fillStyle = '#10234d'; g.textAlign = 'center';
    g.font = 'bold 58px "PingFang TC","Microsoft JhengHei",sans-serif';
    g.fillText('補習社帝國', w / 2, 80);
    g.font = 'bold 44px "PingFang TC","Microsoft JhengHei",sans-serif';
    g.fillStyle = '#d64550'; g.fillText('0 分變 100 分！', w / 2, 205);
    g.fillStyle = '#33415c'; g.font = '36px "PingFang TC","Microsoft JhengHei",sans-serif';
    g.fillText('數學 · 科學 · 中文', w / 2, 285);
    g.fillText('即刻報名！', w / 2, 350);
  });
}

function placeModel(name, x, y, z, scale = 2.2, rotY = 0) {
  const src = models[name];
  if (!src) return null;
  const obj = src.clone(true);
  obj.position.set(x, y, z);
  obj.scale.setScalar(scale);
  obj.rotation.y = rotY;
  obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  scene.add(obj);
  return obj;
}

function buildRoom() {
  const room = new THREE.Group();
  const floorTex = floorTexture();
  floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
  floorTex.repeat.set(2, 2);
  let woodMaps = null;
  try { woodMaps = GFX_ON ? groundMaps('wood') : null; } catch (e) { woodMaps = null; }
  if (woodMaps) { woodMaps.roughnessMap.repeat.set(2, 2); woodMaps.normalMap.repeat.set(2, 2); }
  const floor = new THREE.Mesh(new THREE.BoxGeometry(11, 0.3, 9),
    new THREE.MeshStandardMaterial({ map: floorTex, roughness: 1,
      ...(woodMaps || {}), normalScale: new THREE.Vector2(0.35, 0.35) }));
  floor.position.set(0, -0.15, 0.4); floor.receiveShadow = true;
  room.add(floor);
  room.add(box(11.6, 0.55, 9.6, 0x7a4a24, 0, -0.58, 0.4)); // diorama base

  const wallMat = mat(0xf6e7cb);
  const back = new THREE.Mesh(new THREE.BoxGeometry(11, 4.8, 0.3), wallMat);
  back.position.set(0, 2.4, -4.1); back.receiveShadow = true;
  const left = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4.8, 9), mat(0xf0dcba));
  left.position.set(-5.5, 2.4, 0.4); left.receiveShadow = true;
  room.add(back, left);
  const trim1 = box(11, 0.5, 0.34, 0x9fd8f2, 0, 4.55, -4.08);   // top trim stripe (floor theme)
  const trim2 = box(0.34, 0.5, 9, 0x9fd8f2, -5.48, 4.55, 0.4);
  trimMats = [trim1.material, trim2.material];
  room.add(trim1, trim2);
  room.add(box(11, 0.35, 0.36, 0xd9b98a, 0, 0.17, -4.08));
  room.add(box(0.36, 0.35, 9, 0xd9b98a, -5.48, 0.17, 0.4));
  // v0.21 AO: dark gradient seams where walls meet floor + corner blob
  const aoBack = aoStrip(11, 1.5, 0.42); aoBack.position.set(0, 0.75, -3.93); room.add(aoBack);
  const aoLeft = aoStrip(9, 1.5, 0.42);
  aoLeft.rotation.y = Math.PI / 2; aoLeft.position.set(-5.33, 0.75, 0.4); room.add(aoLeft);
  const aoFloorBack = aoStrip(11, 1.6, 0.34);
  aoFloorBack.rotation.x = -Math.PI / 2; aoFloorBack.rotation.z = Math.PI;
  aoFloorBack.position.set(0, 0.015, -3.2); room.add(aoFloorBack);
  const aoFloorLeft = aoStrip(9, 1.6, 0.34);
  aoFloorLeft.rotation.x = -Math.PI / 2; aoFloorLeft.rotation.z = Math.PI / 2;
  aoFloorLeft.position.set(-4.7, 0.015, 0.4); room.add(aoFloorLeft);
  // window light patch with animated caustic shimmer on the floorboards
  const winLight = causticPatch(3.6, 4.6, 0.13);
  winLight.position.set(-3.4, 0.02, 0.2); winLight.rotation.z = 0.35;
  room.add(winLight);
  const winGlow = glowSprite(0xffe9a8, 4.6, 0.20);
  winGlow.position.set(-5.1, 2.8, -0.3); room.add(winGlow);

  // blackboard with real chalk writing
  const board = new THREE.Group();
  board.add(box(6.6, 2.7, 0.16, 0x9a6a38, 0, 0, 0));
  boardFace = new THREE.Mesh(new THREE.PlaneGeometry(6.25, 2.38),
    new THREE.MeshStandardMaterial({ map: boardTexture(floorSubject(0), floorLabel(0)), roughness: 0.9 }));
  const face = boardFace;
  face.position.z = 0.1;
  board.add(face);
  board.add(box(6.6, 0.14, 0.42, 0x9a6a38, 0, -1.42, 0.12));
  boardStars = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const st = ball(0.15, 0xffc400, -2.5 + i * 1.25, 1.52, 0.1);
    st.scale.z = 0.4;
    boardStars.add(st);
  }
  boardStars.visible = false;
  const starGlow = glowSprite(0xffd34d, 5.6, 0.30);
  starGlow.position.set(0, 1.52, 0.25); boardStars.add(starGlow);
  board.add(boardStars);
  board.position.set(-0.7, 2.6, -3.9);
  room.add(board);

  // clock
  const clockG = new THREE.Group();
  const faceC = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.1, 32), mat(0xffffff));
  faceC.rotation.x = Math.PI / 2;
  clockG.add(faceC);
  clockG.add(new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.065, 10, 36), mat(0x33415c)));
  clockG.add(box(0.07, 0.27, 0.04, 0x222222, 0, 0.1, 0.09));
  const min = box(0.055, 0.37, 0.04, 0x222222, 0.13, 0.05, 0.09);
  min.rotation.z = -1.1;
  clockG.add(min);
  clockG.position.set(3.55, 3.75, -3.9);
  room.add(clockG);

  // windows with HK skyline on left wall
  const winTex = windowTexture();
  [-1.7, 1.1].forEach((z) => {
    const win = new THREE.Group();
    win.add(box(0.16, 2.4, 2.25, 0xffffff, 0, 0, 0));
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.95, 2.1),
      new THREE.MeshBasicMaterial({ map: winTex }));
    glass.rotation.y = Math.PI / 2;
    glass.position.x = 0.1;
    win.add(glass);
    win.add(box(0.2, 0.1, 2.0, 0xffffff, 0.02, 0, 0));
    win.add(box(0.2, 2.15, 0.1, 0xffffff, 0.02, 0, 0));
    win.position.set(-5.38, 2.75, z);
    room.add(win);
  });

  // door (students enter)
  const door = new THREE.Group();
  door.add(box(1.35, 3.0, 0.18, 0x7a4a24, 0, 0, 0));
  door.add(box(1.08, 2.75, 0.24, 0xa06a38, 0, 0, 0.02));
  door.add(box(0.8, 0.9, 0.28, 0xbfe6f7, 0, 0.75, 0.03));
  door.add(ball(0.1, 0xffc400, -0.4, -0.1, 0.2));
  door.position.set(4.6, 1.5, -3.92);
  room.add(door);

  // flyer poster
  posterMesh = new THREE.Group();
  posterMesh.add(box(1.25, 1.65, 0.06, 0xffffff, 0, 0, 0));
  const pf = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.55),
    new THREE.MeshStandardMaterial({ map: posterTexture(), roughness: 0.9 }));
  pf.position.z = 0.045;
  posterMesh.add(pf);
  posterMesh.position.set(2.95, 2.15, -3.9);
  posterMesh.visible = false;
  room.add(posterMesh);

  scene.add(room);
}

function buildFurniture() {
  // teacher desk area (front-left)
  placeModel('desk', -3.7, 0, -3.05, 2.6, 0);
  placeModel('chair', -3.7, 0, -3.75, 2.2, Math.PI);
  placeModel('books', -4.35, 1.02, -3.05, 2.0, 0.4);
  placeModel('plantSmall1', -2.95, 1.02, -3.2, 1.6);
  placeModel('trashcan', 5.0, 0, -3.3, 2.0);
  placeModel('coatRackStanding', 5.05, 0, -1.9, 2.1);
  placeModel('cardboardBoxOpen', -4.85, 0, -3.35, 2.0, 0.5);
  placeModel('rugRectangle', 0, 0.02, 3.55, 3.4);
  placeModel('bear', -4.8, 0, 3.9, 2.4, 0.7); // mascot corner

  // shop items (hidden until bought)
  items.ac = new THREE.Group();
  const acUnit = box(2.0, 0.62, 0.42, 0xf2f6fa, 0, 0, 0);
  items.ac.add(acUnit);
  items.ac.add(box(1.8, 0.14, 0.46, 0x9fd8f2, 0, -0.2, 0.02));
  items.ac.position.set(-0.7, 4.28, -3.82);
  items.ac.visible = false;
  scene.add(items.ac);
  const fan = placeModel('ceilingFan', 0, 4.55, 0.6, 2.4);
  items.fan = fan; if (fan) fan.visible = false;

  items.computer = new THREE.Group();
  scene.add(items.computer);
  items.library = new THREE.Group();
  scene.add(items.library);
  items.trophy = new THREE.Group();
  const shelf = box(1.7, 0.12, 0.5, 0x9a6a38, 0, 0, 0);
  items.trophy.add(shelf);
  for (let i = 0; i < 3; i++) {
    const cup = new THREE.Group();
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.11, 0.3, 18),
      new THREE.MeshStandardMaterial({ color: 0xffc400, metalness: 0.75, roughness: 0.3 }));
    bowl.position.y = 0.34; bowl.castShadow = true;
    cup.add(bowl);
    cup.add(box(0.09, 0.2, 0.09, 0xd9a400, 0, 0.12, 0));
    cup.add(box(0.3, 0.07, 0.3, 0x6a4a2a, 0, 0.035, 0));
    cup.position.set(-0.55 + i * 0.55, 0.06, 0);
    cup.scale.setScalar(1 - i * 0.14);
    items.trophy.add(cup);
  }
  items.trophy.position.set(-4.55, 2.5, -3.78);
  items.trophy.visible = false;
  scene.add(items.trophy);

  items.plant = placeModel('pottedPlant', 4.85, 0, 3.9, 2.6);
  if (items.plant) items.plant.visible = false;
  items.lamp = placeModel('lampRoundFloor', -5.0, 0, 0.9, 2.3);
  if (items.lamp) {
    items.lamp.visible = false;
    const lampGlow = glowSprite(0xffdf9e, 2.2, 0.5);
    lampGlow.position.set(-5.0, 1.85, 0.9);
    lampGlow.visible = false;
    scene.add(lampGlow);
    items.lampGlow = lampGlow;
  }
  items.sofa = new THREE.Group();
  scene.add(items.sofa);
  items.speaker = placeModel('speaker', 4.95, 0, 0.4, 2.2, -0.5);
  if (items.speaker) items.speaker.visible = false;

  /* v0.17.0 new shop props (simple clay-style boxes, hidden until bought) */
  const prop = (name, x, y, z, parts) => {
    const g = new THREE.Group();
    parts.forEach((pt) => g.add(pt));
    g.position.set(x, y, z); g.visible = false;
    scene.add(g); items[name] = g;
  };
  prop('printer', -5.0, 0, -0.6, [box(0.95, 0.55, 0.8, 0xe8edf5, 0, 0.55, 0),
    box(0.8, 0.1, 0.6, 0x33415c, 0, 0.88, 0), box(0.62, 0.04, 0.45, 0xffffff, 0, 0.36, 0.45),
    box(0.9, 0.3, 0.75, 0x9a6a38, 0, 0.15, 0)]);
  prop('smartboard', 1.9, 2.6, -3.86, [box(2.3, 1.45, 0.1, 0x1c2340, 0, 0, 0),
    box(2.1, 1.25, 0.12, 0xbfe8ff, 0, 0, 0.01), box(1.6, 0.16, 0.13, 0x2b5cc4, -0.15, 0.32, 0.02),
    box(1.2, 0.16, 0.13, 0xff8fab, -0.35, -0.05, 0.02)]);
  prop('soundproof', -5.35, 2.3, 1.4, [box(0.14, 2.6, 2.6, 0x7a6fd0, 0, 0, 0),
    box(0.16, 2.2, 0.5, 0x9b8ff0, 0, 0, -0.7), box(0.16, 2.2, 0.5, 0x5a4fb0, 0, 0, 0.1),
    box(0.16, 2.2, 0.5, 0x9b8ff0, 0, 0, 0.9)]);
  prop('bus', 4.9, 0, 4.15, [box(1.5, 0.85, 0.8, 0xffc400, 0, 0.62, 0),
    box(1.3, 0.38, 0.84, 0xbfe8ff, 0, 0.82, 0), ball(0.19, 0x222222, -0.48, 0.19, 0.42),
    ball(0.19, 0x222222, 0.48, 0.19, 0.42), box(0.3, 0.18, 0.06, 0xd64550, 0, 1.16, 0)]);
  prop('billboard', -3.4, 3.6, -3.84, [box(2.0, 0.85, 0.12, 0x1c2340, 0, 0, 0),
    box(1.8, 0.65, 0.14, 0xffe45e, 0, 0, 0.01), ball(0.11, 0xff5d8f, -0.75, 0, 0.1),
    ball(0.11, 0x35c759, 0, 0, 0.1), ball(0.11, 0x2b5cc4, 0.75, 0, 0.1)]);
  prop('scholarship', 5.05, 0, -2.9, [box(0.75, 1.15, 0.55, 0x2b5cc4, 0, 0.58, 0),
    box(0.6, 0.5, 0.06, 0xffffff, 0, 0.78, 0.3), ball(0.2, 0xffc400, 0, 1.38, 0)]);
  prop('drink', 5.1, 0, 0.9, [box(0.8, 1.7, 0.7, 0xd64550, 0, 0.85, 0),
    box(0.58, 0.95, 0.06, 0xbfe8ff, -0.05, 1.05, 0.37), box(0.5, 0.28, 0.06, 0x33415c, 0, 0.32, 0.37)]);
  prop('notes', -4.95, 0, 2.6, [box(0.9, 1.25, 0.45, 0x9a6a38, 0, 0.63, 0),
    box(0.16, 0.62, 0.34, 0xd64550, -0.28, 0.92, 0.05), box(0.16, 0.62, 0.34, 0x2b5cc4, -0.08, 0.92, 0.05),
    box(0.16, 0.62, 0.34, 0x35c759, 0.12, 0.92, 0.05), box(0.16, 0.5, 0.34, 0xffc400, -0.18, 0.38, 0.05),
    box(0.16, 0.5, 0.34, 0xff8fab, 0.04, 0.38, 0.05)]);
}

const shownItems = new Set();
function showItem(name) {
  shownItems.add(name);
  if (name === 'ac') {
    if (items.ac) items.ac.visible = true;
    if (items.fan) items.fan.visible = true;
  } else if (name === 'computer') {
    if (items.computer.children.length < 2) {
      const screen = models.computerScreen?.clone(true);
      if (screen) {
        screen.position.set(-3.75, 1.02, -3.25); screen.scale.setScalar(2.2);
        screen.traverse((o) => { if (o.isMesh) o.castShadow = true; });
        items.computer.add(screen);
      }
      const lap = models.laptop?.clone(true);
      if (lap) {
        lap.position.set(-3.05, 1.02, -2.95); lap.scale.setScalar(2.0); lap.rotation.y = -0.5;
        items.computer.add(lap);
      }
    }
    items.computer.visible = true;
  } else if (name === 'library') {
    if (items.library.children.length < 2) {
      const bc = models.bookcaseOpen?.clone(true);
      if (bc) {
        bc.position.set(5.12, 0, 2.2); bc.scale.setScalar(2.5); bc.rotation.y = -Math.PI / 2;
        bc.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
        items.library.add(bc);
      }
      const bk = models.books?.clone(true);
      if (bk) { bk.position.set(5.0, 1.35, 1.6); bk.scale.setScalar(2.2); items.library.add(bk); }
    }
    items.library.visible = true;
  } else if (name === 'sofa') {
    if (items.sofa.children.length < 2) {
      const lc = models.loungeChair?.clone(true);
      if (lc) {
        lc.position.set(-4.35, 0, 2.5); lc.scale.setScalar(2.5); lc.rotation.y = 0.9;
        lc.traverse((o) => { if (o.isMesh) o.castShadow = true; });
        items.sofa.add(lc);
      }
      const st = models.sideTableDrawers?.clone(true);
      if (st) { st.position.set(-4.9, 0, 1.55); st.scale.setScalar(2.2); items.sofa.add(st); }
    }
    items.sofa.visible = true;
  } else if (name === 'mascot') {
    if (!items.mascot) {
      items.mascot = new THREE.Group();
      const bear = models.bear?.clone(true);
      if (bear) {
        bear.position.set(4.55, 0, 3.35); bear.scale.setScalar(2.6); bear.rotation.y = -0.6;
        bear.traverse((o) => { if (o.isMesh) o.castShadow = true; });
        items.mascot.add(bear);
      }
      scene.add(items.mascot);
    }
    items.mascot.visible = true;
  } else if (name === 'snack') {
    if (!items.snack) {
      items.snack = new THREE.Group();
      const box = models.cardboardBoxOpen?.clone(true);
      if (box) {
        box.position.set(-4.8, 0, -1.4); box.scale.setScalar(2.3); box.rotation.y = 0.5;
        box.traverse((o) => { if (o.isMesh) o.castShadow = true; });
        items.snack.add(box);
      }
      const table = models.sideTableDrawers?.clone(true);
      if (table) { table.position.set(-4.85, 0, -2.35); table.scale.setScalar(2.2); items.snack.add(table); }
      scene.add(items.snack);
    }
    items.snack.visible = true;
  } else if (items[name]) {
    items[name].visible = true;
    if (name === 'lamp' && items.lampGlow) items.lampGlow.visible = true;
  }
}

function spritePlane(texture, height) {
  const img = texture.image;
  const aspect = img && img.width ? img.width / img.height : 0.45;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(height * aspect, height),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, alphaTest: 0.08, side: THREE.DoubleSide }));
  mesh.castShadow = false;
  return mesh;
}
function shadowBlob(r = 0.55) {
  if (GFX_ON) { const ao = contactShadow(r, r * 0.82, 0.38); ao.position.y = 0.03; return ao; }
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 24),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22 }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.03;
  return m;
}

const CHAIR_TINTS = [null, 0x8a5a2b, 0x2b9d8f, 0x33415c, 0xd62839, 0x7a4fd0, 0xffc400];
function buildDeskUnit(shadows = true, chairLv = 1) {
  const g = new THREE.Group();
  const desk = models.desk?.clone(true);
  if (!desk) { // model still loading: clay fallback so seats are never invisible
    g.add(box(1.25, 0.1, 0.72, 0xc98d4b, 0, 0.62, 0));
    g.add(box(0.1, 0.62, 0.62, 0x9a6a38, -0.55, 0.31, 0));
    g.add(box(0.1, 0.62, 0.62, 0x9a6a38, 0.55, 0.31, 0));
  }
  if (desk) {
    // Kenney desk origin is a corner (x 0..0.72, z -0.38..0.01): centre it
    desk.scale.setScalar(1.7);
    desk.position.set(-0.61, 0, 0.31);
    desk.traverse((o) => { if (o.isMesh) { o.castShadow = shadows; o.receiveShadow = true; } });
    g.add(desk);
  }
  const chair = models.chair?.clone(true);
  if (!chair) {
    g.add(box(0.62, 0.09, 0.58, CHAIR_TINTS[chairLv] || 0x8a5a2b, 0, 0.42, 0.58));
    g.add(box(0.62, 0.72, 0.09, CHAIR_TINTS[chairLv] || 0x8a5a2b, 0, 0.82, 0.86));
    g.add(box(0.08, 0.42, 0.08, 0x6a4a2a, -0.26, 0.21, 0.36));
    g.add(box(0.08, 0.42, 0.08, 0x6a4a2a, 0.26, 0.21, 0.36));
  }
  if (chair) {
    // chair origin also corner (x 0..0.2, z -0.2..0), rotated PI: centre at z=0.58,
    // tucked right behind the desk as ONE set
    chair.position.set(0.19, 0, 0.39);
    chair.scale.setScalar(1.9);
    chair.rotation.y = Math.PI;
    const tint = new THREE.Color(CHAIR_TINTS[chairLv] || 0x8a5a2b);
    chair.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = shadows; o.receiveShadow = true;
        o.material = o.material.clone();
        if (o.material.color) o.material.color.lerp(tint, chairLv >= 6 ? 0.85 : 0.55);
        if (chairLv >= 6) { o.material.metalness = 0.7; o.material.roughness = 0.3; }
      }
    });
    g.add(chair);
  }
  // chair level dressing: cushion (Lv2+), tall back (Lv3+), gaming wings (Lv4+),
  // massage pads (Lv5+), gold crown (Lv6)
  if (chairLv >= 2) {
    const cushion = box(0.56, 0.13, 0.52, CHAIR_TINTS[chairLv], 0, 0.52, 0.58);
    g.add(cushion);
  }
  if (chairLv >= 3) {
    g.add(box(0.58, 0.85, 0.13, CHAIR_TINTS[chairLv], 0, 1.05, 0.82));
  }
  if (chairLv >= 4) {
    g.add(box(0.13, 0.7, 0.42, 0x1c2340, -0.36, 1.0, 0.7));
    g.add(box(0.13, 0.7, 0.42, 0x1c2340, 0.36, 1.0, 0.7));
  }
  if (chairLv >= 5) {
    g.add(ball(0.14, 0xb79ced, -0.16, 1.12, 0.76));
    g.add(ball(0.14, 0xb79ced, 0.16, 1.12, 0.76));
  }
  if (chairLv >= 6) {
    const crown = new THREE.Group();
    const gold = new THREE.MeshStandardMaterial({ color: 0xffc400, metalness: 0.8, roughness: 0.25 });
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.38, 0.22, 18, 1, true), gold);
    crown.add(band);
    for (let i = 0; i < 5; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.34, 8), gold);
      const a = i / 5 * Math.PI * 2;
      spike.position.set(Math.cos(a) * 0.34, 0.26, Math.sin(a) * 0.34);
      crown.add(spike);
    }
    crown.position.set(0, 1.68, 0.82);
    g.add(crown);
  }
  // workbook + pencil on desk
  const book = box(0.5, 0.06, 0.38, 0xffffff, -0.06, 0.69, 0);
  book.rotation.y = 0.16;
  g.add(book);
  g.add(box(0.52, 0.025, 0.4, 0x2b5cc4, -0.06, 0.66, 0));
  const deskAO = contactShadow(0.95, 1.05, 0.30); deskAO.position.set(0, 0.02, 0.25); g.add(deskAO);
  // invisible hit box so layout clicks/drags reliably select the set
  const hit = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.5, 1.9),
    new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.set(0, 0.7, 0.25);
  hit.name = 'deskHit';
  g.add(hit);
  return g;
}

function progressBar() {
  const g = new THREE.Group();
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.17),
    new THREE.MeshBasicMaterial({ color: 0x10234d, transparent: true, opacity: 0.78, side: THREE.DoubleSide }));
  const fg = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.11),
    new THREE.MeshBasicMaterial({ color: 0x35c759, side: THREE.DoubleSide }));
  fg.position.z = 0.012;
  g.add(bg, fg);
  g.userData.fg = fg;
  return g;
}


function withTimeout(promise, ms) {
  return Promise.race([promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('asset timeout')), ms))]);
}
let decorPlaced = false;
function refreshFurnitureModels() {
  if (!decorPlaced && models.desk) {
    decorPlaced = true;
    placeModel('desk', -3.7, 0, -3.05, 2.6, 0);
    placeModel('chair', -3.7, 0, -3.75, 2.2, Math.PI);
    placeModel('books', -4.35, 1.02, -3.05, 2.0, 0.4);
    placeModel('plantSmall1', -2.95, 1.02, -3.2, 1.6);
    placeModel('trashcan', 5.0, 0, -3.3, 2.0);
    placeModel('coatRackStanding', 5.05, 0, -1.9, 2.1);
    placeModel('cardboardBoxOpen', -4.85, 0, -3.35, 2.0, 0.5);
    placeModel('rugRectangle', 0, 0.02, 3.55, 3.4);
    placeModel('bear', -4.8, 0, 3.9, 2.4, 0.7);
    if (!items.fan) { items.fan = placeModel('ceilingFan', 0, 4.55, 0.6, 2.4);
      if (items.fan) items.fan.visible = shownItems.has('ac'); }
    if (!items.plant) { items.plant = placeModel('pottedPlant', 4.85, 0, 3.9, 2.6);
      if (items.plant) items.plant.visible = shownItems.has('plant'); }
    if (!items.lamp) { items.lamp = placeModel('lampRoundFloor', -5.0, 0, 0.9, 2.3);
      if (items.lamp) items.lamp.visible = shownItems.has('lamp'); }
    if (!items.speaker) { items.speaker = placeModel('speaker', 4.95, 0, 0.4, 2.2, -0.5);
      if (items.speaker) items.speaker.visible = shownItems.has('speaker'); }
  }
  shownItems.forEach((name) => showItem(name));
}
function loadAssetsBackground() {
  const loader = new GLTFLoader();
  MODEL_FILES.forEach(async (name) => {
    try {
      const gltf = await withTimeout(loader.loadAsync(`assets/models/${name}.glb`), 12000);
      models[name] = gltf.scene;
      if (name === 'desk' || name === 'chair') rebuildDesks();
    } catch (e) { /* fallback furniture stays */ }
  });
  // once models settle (or time out), place decor + re-show bought items
  setTimeout(refreshFurnitureModels, 3500);
  setTimeout(refreshFurnitureModels, 12500);
  const texLoader = new THREE.TextureLoader();
  const loadTex = (src) => withTimeout(texLoader.loadAsync(src), 8000).catch(() => null);
  STUDENT_SPRITES.forEach(async (src) => {
    const t = await loadTex(src);
    if (t) { t.colorSpace = THREE.SRGBColorSpace; studentTextures.push(t); }
  });
  (async () => {
    const teacherTex = await loadTex('assets/char-student.webp');
    if (teacherTex && !teacherSprite) {
      teacherTex.colorSpace = THREE.SRGBColorSpace;
      teacherSprite = new THREE.Group();
      const sp = spritePlane(teacherTex, 2.15);
      sp.position.y = 1.08;
      const halo = rimHalo(0xffd98a, 2.5, 2.7, 0.5); halo.position.set(0, 1.15, -0.06);
      teacherSprite.add(halo, sp, shadowBlob(0.5));
      teacherSprite.position.set(-1.85, 0, -2.75);
      teacherSprite.userData.sprite = sp;
      scene.add(teacherSprite);
    }
    const billyTex = await loadTex('assets/char-billy.webp?v=0.16.1');
    billyTexGlobal = billyTex;
    if (billyTex && !billyTeacher) {
      billyTex.colorSpace = THREE.SRGBColorSpace;
      billyTeacher = new THREE.Group();
      const sp = spritePlane(billyTex, 2.3);
      sp.position.y = 1.16;
      const bHalo = rimHalo(0xffc98a, 2.6, 2.85, 0.5); bHalo.position.set(0, 1.22, -0.06);
      billyTeacher.add(bHalo, sp, shadowBlob(0.52));
      billyTeacher.position.set(3.1, 0, -2.8);
      billyTeacher.userData.sprite = sp;
      billyTeacher.visible = false;
      scene.add(billyTeacher);
      updateFloorTheme();
    }
    mrsLeeTex = await loadTex('assets/char-mrslee.webp');
    if (mrsLeeTex) mrsLeeTex.colorSpace = THREE.SRGBColorSpace;
    teacherTexById = { billy: billyTexGlobal, mrslee: mrsLeeTex };
    for (const [id, src] of [['windson', 'assets/char-windson.webp?v=0.16.1'],
                             ['zhou', 'assets/char-chow.webp'],
                             ['liangjian0', 'assets/char-liangjian0.webp?v=0.22.93']]) {
      const t = await loadTex(src);
      if (t) { t.colorSpace = THREE.SRGBColorSpace; teacherTexById[id] = t; }
    }
    renderTeachers();
  })();
}

let initPromise = null;
function init() {
  if (ready) return Promise.resolve();
  if (initPromise) return initPromise;
  // Memoize: a second start() while models/textures are still loading must
  // wait for the SAME init, not render the empty blue scene (v0.21.3 retest:
  // first entry = blue canvas, no desks/students, refresh fixed it).
  initPromise = initOnce().catch((e) => {
    initPromise = null; ready = false;
    if (renderer && renderer.domElement) renderer.domElement.remove();
    renderer = null;
    throw e;
  });
  return initPromise;
}
async function initOnce() {
  step = 'init:renderer';
  if (renderer) return;
  const gen = ++initGen;
  // v0.22.100 (dih v0.22.98 retest FAIL item9: blank blue gradient
  // 10-20s+, re-enter same): the old retry only re-called start() on a
  // possibly dead/non-compositing context, so nothing ever recovered.
  // Now: capped pixel ratio up front (weak phones choked at DPR 2 +
  // 2048 shadow map), and rebuild() tears the renderer down and
  // recreates it at a lower quality tier. Still always real 3D.
  // v0.22.103 Chrome/Google-app compat: context creation can throw
  // there (GPU blocklist / high-performance request) while Safari
  // accepts it. Fall back through plainer attributes before giving up.
  try {
    renderer = new THREE.WebGLRenderer({ antialias: qualityTier < 2, alpha: false,
      powerPreference: 'high-performance' });
  } catch (e1) {
    step = 'init:renderer-fallback';
    try {
      renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false });
    } catch (e2) {
      renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false,
        powerPreference: 'default', failIfMajorPerformanceCaveat: false });
    }
  }
  applyRenderer(renderer, 1.16, true); // ACES kept (was already on here)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1,
    qualityTier === 0 ? 1.5 : qualityTier === 1 ? 1.25 : 1));
  if (qualityTier >= 2) renderer.shadowMap.enabled = false;
  container.appendChild(renderer.domElement);
  renderer.domElement.style.cssText = 'position:absolute;inset:0;z-index:2;width:100%;height:100%;display:block;touch-action:none;opacity:1'; // v0.22.98 always visible, no 2D fallback
  renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    if (gen !== initGen) return; // intentional release of a dead canvas
    contextLost = true;
    paintedOk = false; paintFailStreak = 0; syncCanvasVisibility();
    window.dispatchEvent(new CustomEvent('acme-tycoon-contextlost'));
    // v0.22.111: give Chrome a chance to restore THIS context first
    // (preventDefault above allows it); only rebuild if still lost
    // after the backoff wait. Instant rebuilds looped to 380.
    if (running) scheduleRebuild(REBUILD_DELAYS[0]);
  });
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    if (gen !== initGen) return;
    contextLost = false;
    if (rebuildTimer) { clearTimeout(rebuildTimer); rebuildTimer = null; }
    syncCanvasVisibility();
    try { resize(); frameStep(); verifyPainted(); } catch (e) {}
    window.dispatchEvent(new CustomEvent('acme-tycoon-contextrestored'));
  });

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x8fc3e8); renderer.setClearColor(0x8fc3e8, 1); // v0.21.12 opaque sky; canvas stays opacity:0 until the room itself is pixel-proven, so a blank canvas still cannot cover the 2D underlay
  scene.fog = new THREE.Fog(0x8fc3e8, 42, 80); // v0.22.104 camera is ~31 away; old fog from 30 could wash room to sky-only
  camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  clock = new THREE.Clock();

  dnHemi = new THREE.HemisphereLight(0xfff6e6, 0x9a7a55, 1.15);
  scene.add(dnHemi);
  const sun = new THREE.DirectionalLight(0xffe6bd, 2.45); dnSun = sun;
  sun.position.set(-11, 8.5, 5); // lower + warmer: long window-light shadows
  softSun(sun, { normalBias: 0.03, mapSize: qualityTier === 0 ? 1024 : 512 });
  if (qualityTier >= 2) sun.castShadow = false;
  sun.shadow.camera.left = -11; sun.shadow.camera.right = 11;
  sun.shadow.camera.top = 11; sun.shadow.camera.bottom = -11;
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xd6e9ff, 0.6); dnFill = fill;
  fill.position.set(9, 7, 10);
  scene.add(fill);

  // v0.21.7: render the room FIRST. Models/textures load in the background
  // with timeouts — a slow/hung asset must never leave a blank blue
  // classroom (v0.21.6 retest: gradient only, no desks/students for 30s+).
  step = 'init:room';
  /* v0.22.104 (Safari: works once, after reload only sky+UI): a throw
     in any build step used to abort init after the scene/sky existed,
     leaving sky-only forever. Isolate each step, record it in step
     for the debug line, and always leave a real room standing. */
  try { buildRoom(); } catch (e) {
    step = 'init:room-fallback';
    try {
      const floor = box(11, 0.3, 9, 0xc98d54, 0, -0.15, 0.4);
      const back = box(11, 4.8, 0.3, 0xf6e7cb, 0, 2.4, -4.1);
      const left = box(0.3, 4.8, 9, 0xf0dcba, -5.5, 2.4, 0.4);
      scene.add(floor, back, left);
    } catch (e2) {}
  }
  try { buildFurniture(); } catch (e) { step = 'init:furniture-failed'; }
  try { buildEditHelpers(); } catch (e) {}
  ready = true; if (step === 'init:room') step = 'ready';
  try { setBuilding(buildingInfo); } catch (e) { step = 'init:building-failed'; }
  try { loadAssetsBackground(); } catch (e) {}

  const el = renderer.domElement;
  el.addEventListener('pointerdown', (e) => {
    dragMoved = 0; lastX = e.clientX;
    if (editMode) {
      const hit = pickDesk(e);
      if (hit >= 0) {
        selectDesk(hit);
        const seat = layoutData[currentFloor][hit];
        dragDesk = { idx: hit, fromX: seat.x, fromZ: seat.z };
        dragValid = true;
        return;
      }
    }
    dragging = true;
  });
  const onWindowPointerMove = (e) => {
    if (dragDesk) {
      dragMoved += 1;
      const p = floorPoint(e);
      if (p) {
        const cell = snapCell(p.x, p.z);
        dragValid = cellFree(currentFloor, cell.x, cell.z, dragDesk.idx);
        const d = desks[dragDesk.idx];
        if (d) {
          d.group.position.x = cell.x; d.group.position.z = cell.z;
          d.group.position.y = 0.18;
        }
        moveSelectRing(cell.x, cell.z, dragValid);
        dragDesk.cell = cell;
      }
      return;
    }
    if (!dragging) return;
    dragMoved += Math.abs(e.clientX - lastX);
    camTargetAngle = THREE.MathUtils.clamp(
      camTargetAngle - (e.clientX - lastX) * 0.004, Math.PI / 4 - 0.6, Math.PI / 4 + 0.6);
    lastX = e.clientX;
  };
  const onWindowPointerUp = (e) => {
    if (dragDesk) {
      const seat = layoutData[currentFloor][dragDesk.idx];
      if (dragValid && dragDesk.cell) { seat.x = dragDesk.cell.x; seat.z = dragDesk.cell.z; }
      else { seat.x = dragDesk.fromX; seat.z = dragDesk.fromZ; }
      dragDesk = null;
      rebuildDesks();
      selectDesk(selectedIdx);
      editCallbacks.onLayoutChange(cleanLayout());
      return;
    }
    dragging = false;
  };
  el.addEventListener('click', onTap);
  resize();
  if (!listenersBound) { // v0.22.111: window listeners bind ONCE, not per rebuild
    listenersBound = true;
    window.addEventListener('pointermove', onWindowPointerMove);
    window.addEventListener('pointerup', onWindowPointerUp);
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', () => setTimeout(resize, 250));
    if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);
  }
}

function resize() {
  if (!renderer) return;
  const w = container.clientWidth || window.innerWidth;
  const h = container.clientHeight || window.innerHeight;
  renderer.setSize(w, h);
  const aspect = w / h;
  /* portrait: widen until ~4.6 world units fit each side, else desks/students
     fall off-screen and the classroom looks blank (540x1170 retest) */
  const view = Math.max(aspect < 0.8 ? 9.0 : 7.4, 6.07 / Math.max(aspect, 0.3));
  camera.left = -view * aspect / 1.32;
  camera.right = view * aspect / 1.32;
  camera.top = view / 1.32;
  camera.bottom = -view / 1.32;
  camera.updateProjectionMatrix();
}

const raycaster = new THREE.Raycaster();
function onTap(e) {
  if (dragMoved > 8) return;
  if (editMode) {
    if (pickDesk(e) >= 0) return; // selection handled on pointerdown
    const p = floorPoint(e);
    if (p) {
      const cell = snapCell(p.x, p.z);
      if (cellFree(currentFloor, cell.x, cell.z, -1))
        editCallbacks.onTapCell(cell.x, cell.z);
      else selectDesk(-1);
    }
    return;
  }
  const rect = renderer.domElement.getBoundingClientRect();
  const pointer = new THREE.Vector2(
    ((e.clientX - rect.left) / rect.width) * 2 - 1,
    -((e.clientY - rect.top) / rect.height) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(students.filter((s)=>s.floor===currentFloor).map((s) => s.sprite), false);
  if (hits.length) {
    const st = students.find((s) => s.sprite === hits[0].object);
    if (st && (st.state === 'study' || st.golden)) {
      if (!st.golden && !st.handUp) st.progress = Math.min(0.99, st.progress + 0.16);
      st.hop = 1;
      callbacks.onTapStudent(project(st.group.position, 2.7),
        { uid: st.uid, golden: !!st.golden, handUp: !!st.handUp, state: st.state, floor: st.floor });
    }
  }
}
function project(pos, yOff = 0) {
  const v = new THREE.Vector3(pos.x, pos.y + yOff, pos.z).project(camera);
  return { x: (v.x * 0.5 + 0.5) * 100, y: (-v.y * 0.5 + 0.5) * 100 };
}

function buildEditHelpers() {
  gridHelper = new THREE.Group();
  const matLine = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 });
  GRID_X.forEach((x) => {
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(x, 0.04, GRID_Z[0] - 0.85), new THREE.Vector3(x, 0.04, GRID_Z[3] + 0.85)]);
    gridHelper.add(new THREE.Line(geo, matLine));
  });
  GRID_Z.forEach((z) => {
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(GRID_X[0] - 0.75, 0.04, z), new THREE.Vector3(GRID_X[6] + 0.75, 0.04, z)]);
    gridHelper.add(new THREE.Line(geo, matLine));
  });
  GRID_X.forEach((x) => GRID_Z.forEach((z) => {
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.09, 16),
      new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.8 }));
    dot.rotation.x = -Math.PI / 2; dot.position.set(x, 0.045, z);
    gridHelper.add(dot);
  }));
  gridHelper.visible = false;
  scene.add(gridHelper);
  selectRing = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.0, 36),
    new THREE.MeshBasicMaterial({ color: 0x35c759, transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
  selectRing.rotation.x = -Math.PI / 2;
  selectRing.position.y = 0.06;
  selectRing.visible = false;
  scene.add(selectRing);
}
function moveSelectRing(x, z, valid) {
  if (!selectRing) return;
  selectRing.visible = true;
  selectRing.position.x = x; selectRing.position.z = z;
  selectRing.material.color.setHex(valid ? 0x35c759 : 0xd62839);
}
function selectDesk(idx) {
  selectedIdx = idx;
  const seat = (layoutData[currentFloor] || [])[idx];
  if (seat && editMode) moveSelectRing(seat.x, seat.z, true);
  else if (selectRing) selectRing.visible = false;
  editCallbacks.onSelect(idx, seat ? { ...seat } : null);
}
function pointerNDC(e) {
  const rect = renderer.domElement.getBoundingClientRect();
  return new THREE.Vector2(
    ((e.clientX - rect.left) / rect.width) * 2 - 1,
    -((e.clientY - rect.top) / rect.height) * 2 + 1);
}
function pickDesk(e) {
  raycaster.setFromCamera(pointerNDC(e), camera);
  const hits = raycaster.intersectObjects(desks.map((d) => d.group), true);
  if (hits.length) {
    let obj = hits[0].object;
    while (obj && !desks.some((d) => d.group === obj)) obj = obj.parent;
    if (obj) return desks.findIndex((d) => d.group === obj);
  }
  // fallback: nearest seat to the floor point (touch-friendly, overlay-proof)
  const p = floorPoint(e);
  if (!p) return -1;
  let best = -1, bestD = 1.15;
  (layoutData[currentFloor] || []).forEach((s, i) => {
    const d = Math.hypot(s.x - p.x, s.z - p.z);
    if (d < bestD) { bestD = d; best = i; }
  });
  return best;
}
function floorPoint(e) {
  raycaster.setFromCamera(pointerNDC(e), camera);
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const out = new THREE.Vector3();
  return raycaster.ray.intersectPlane(plane, out) ? out : null;
}
function nameplateTexture(text, bg) {
  return canvasTexture(512, 128, (g, w, h) => {
    g.fillStyle = bg || '#1c2340';
    g.beginPath(); g.roundRect(6, 18, w - 12, h - 36, 34); g.fill();
    g.strokeStyle = '#ffd34d'; g.lineWidth = 6; g.stroke();
    g.fillStyle = '#fff'; g.textAlign = 'center';
    g.font = 'bold 52px "PingFang TC","Microsoft JhengHei",sans-serif';
    g.fillText(text, w / 2, h / 2 + 19);
  });
}
function teacherFigure(t, x) {
  const g = new THREE.Group();
  let tex = teacherTexById[t.id] || null;
  if (t.id === 'mrslee' && !tex) tex = mrsLeeTex;
  if (t.id === 'billy' && !tex) tex = billyTexGlobal;
  if (!tex) {
    const fake = { id: t.seed || 901, expr: t.expr || 'happy', hair: t.hair || 'short',
      accessory: t.accessory || 'none', rarity: 'rare' };
    tex = new THREE.CanvasTexture(bustCanvas(fake));
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  const sp = spritePlane(tex, 2.05);
  sp.position.y = 1.04;
  const halo = rimHalo(0xffd98a, 2.35, 2.55, 0.45); halo.position.set(0, 1.1, -0.06);
  g.add(halo, sp, shadowBlob(0.5));
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.42),
    new THREE.MeshBasicMaterial({ map: nameplateTexture(t.label || t.name), transparent: true, side: THREE.DoubleSide }));
  plate.position.y = 2.42;
  g.add(plate);
  g.position.set(x, 0, -2.85);
  g.userData = { floor: t.floor || 0, sprite: sp, plate };
  scene.add(g);
  return g;
}
function renderTeachers() {
  teacherFigures.forEach((g) => scene.remove(g));
  teacherFigures = [];
  if (!ready) return;
  const xs = [-4.2, -2.6, -1.0, 0.6, 2.2, 3.8];
  const perFloor = {};
  teacherList.forEach((t) => {
    const slot = perFloor[t.floor || 0] || 0;
    perFloor[t.floor || 0] = slot + 1;
    const fig = teacherFigure(t, xs[slot % xs.length]);
    fig.position.z = -2.85 + Math.floor(slot / xs.length) * 1.1;
    if (t.status === 'rest' || t.status === 'strike') fig.scale.setScalar(0.92);
    teacherFigures.push(fig);
  });
  for (let i = 0; i < Math.min(assistantsCount, 6); i++) {
    const t = { id: 'assistant' + i, name: '助教', floor: i % buildingInfo.interiorFloors,
      seed: 950 + i * 7, expr: 'focused', hair: ['short', 'ponytail', 'bob', 'fringe'][i % 4],
      accessory: i % 2 ? 'glasses' : 'none' };
    const fig = teacherFigure(t, -4.6 + (i % 3) * 0.9);
    fig.position.z = -0.6 + Math.floor(i / 3) * 2.2;
    fig.scale.setScalar(0.82);
    teacherFigures.push(fig);
  }
  updateFloorTheme();
}
function rebuildDesks() {
  desks.forEach((d) => scene.remove(d.group));
  desks = [];
  if (!ready) return;
  const seats = layoutData[currentFloor] || [];
  const shadows = seats.length <= 16;
  seats.forEach((seat, i) => {
    const g = buildDeskUnit(shadows, seat.chairLv || 1);
    g.position.set(seat.x, 0, seat.z);
    g.rotation.y = (seat.rot || 0) * Math.PI / 180;
    g.scale.setScalar(DESK_SCALE * 0.55); // v0.22.110 visible even if pop stalls
    if (seat.broken) { g.rotation.z = 0.14; g.position.y = -0.06; }
    scene.add(g);
    desks.push({ group: g, x: seat.x, z: seat.z, index: i, targetScale: DESK_SCALE, pop: 0.55 });
  });
  if (editMode && selectedIdx >= 0 && seats[selectedIdx])
    moveSelectRing(seats[selectedIdx].x, seats[selectedIdx].z, true);
}
function updateFloorTheme() {
  if (boardFace) {
    const old = boardFace.material.map;
    boardFace.material.map = boardTexture(floorSubject(currentFloor), floorLabel(currentFloor));
    boardFace.material.needsUpdate = true;
    if (old) old.dispose();
  }
  trimMats.forEach((m) => m.color.setHex(FLOOR_TRIMS[currentFloor % FLOOR_TRIMS.length]));
  if (billyTeacher) billyTeacher.visible = billyShown &&
    (buildingInfo.interiorFloors === 1 || currentFloor === 1);
  students.forEach((st) => {
    const vis = st.floor === currentFloor;
    st.group.visible = vis;
    st.bar.visible = vis && st.state === 'study';
  });
  teacherFigures.forEach((g) => { g.visible = g.userData.floor === currentFloor; });
}
function interiorState() {
  return {
    level: buildingInfo.level, name: buildingInfo.name,
    currentFloor, floorCount: buildingInfo.interiorFloors,
    floorLabel: floorLabel(currentFloor), subject: floorSubject(currentFloor),
    seatsThisFloor: placedOn(currentFloor),
    spaceThisFloor: floorSeats[currentFloor] || 0,
    visibleDesks: placedOn(currentFloor),
    seatsPerFloor: floorSeats.slice(),
    placedPerFloor: Array.from({ length: buildingInfo.interiorFloors }, (_, f) => placedOn(f)),
    totalSeats: placedTotal(),
    seatsOwned, cap: buildingInfo.cap,
    warehouse: Math.max(0, seatsOwned - placedTotal()),
    students: students.length,
  };
}
function setBuilding(info) {
  if (info) {
    if (info.layout) layoutData = JSON.parse(JSON.stringify(info.layout));
    if (info.seatsOwned !== undefined) seatsOwned = info.seatsOwned;
    if (info.teachers) teacherList = info.teachers;
    if (info.assistants !== undefined) assistantsCount = info.assistants;
    buildingInfo = Object.assign({}, buildingInfo, info);
    delete buildingInfo.layout; delete buildingInfo.teachers;
  }
  buildingInfo.interiorFloors = Math.max(1, buildingInfo.interiorFloors || 1);
  floorSeats = distributeSeats(buildingInfo.cap, buildingInfo.interiorFloors);
  for (let f = 0; f < buildingInfo.interiorFloors; f++)
    if (!Array.isArray(layoutData[f])) layoutData[f] = [];
  currentFloor = Math.min(currentFloor, buildingInfo.interiorFloors - 1);
  if (ready) { rebuildDesks(); renderTeachers(); updateFloorTheme(); }
  return interiorState();
}
function setFloor(f) {
  currentFloor = Math.max(0, Math.min(buildingInfo.interiorFloors - 1, f | 0));
  if (ready) { rebuildDesks(); updateFloorTheme(); }
  return interiorState();
}
function setDeskCount(n) {
  // Legacy: seats now come from building capacity; keep harmless.
  return interiorState();
}
function setDeskBroken(encoded, broken) {
  const f = Math.floor(encoded / 1000), i = encoded % 1000;
  const seat = (layoutData[f] || [])[i];
  if (!seat) return;
  seat.broken = broken;
  if (f === currentFloor) rebuildDesks();
  editCallbacks.onLayoutChange(cleanLayout());
}
function brokenDeskIndex() {
  const ok = [];
  Object.keys(layoutData).forEach((f) => (layoutData[f] || []).forEach((s, i) => {
    if (!s.broken && !busySeats.has(f + ':' + i)) ok.push(Number(f) * 1000 + i);
  }));
  return ok.length ? ok[Math.floor(Math.random() * ok.length)] : -1;
}

function spawnStudent(studySeconds, student, opts) {
  opts = opts || {};
  if (!ready || editMode || students.length >= MAX_STUDENTS) return false;
  const freeFloors = [];
  for (let f = 0; f < buildingInfo.interiorFloors; f++) {
    if ((layoutData[f] || []).some((s, i) => !s.broken && !busySeats.has(f + ':' + i)))
      freeFloors.push(f);
  }
  if (!freeFloors.length) return false;
  const floor = opts.floor !== undefined && freeFloors.includes(opts.floor) ? opts.floor
    : (freeFloors.includes(currentFloor) && Math.random() < 0.65)
    ? currentFloor : freeFloors[Math.floor(Math.random() * freeFloors.length)];
  const freeIdx = (layoutData[floor] || [])
    .map((s, i) => (!s.broken && !busySeats.has(floor + ':' + i)) ? i : -1).filter((i) => i >= 0);
  const deskIndex = freeIdx[Math.floor(Math.random() * freeIdx.length)];
  busySeats.add(floor + ':' + deskIndex);
  const seat = layoutData[floor][deskIndex];
  const chairLv = seat.chairLv || 1;
  const tex = student ? bustTexture(student)
    : studentTextures.length
      ? studentTextures[Math.floor(Math.random() * studentTextures.length)]
      : bustTexture({ id: 700 + Math.floor(Math.random() * 90), rarity: 'common',
          expr: 'happy', hair: 'short', accessory: 'none' });
  const group = new THREE.Group();
  const spriteH = (student ? 1.78 : 1.95) * DESK_SCALE;
  const sprite = spritePlane(tex, spriteH);
  if (opts.golden) {
    sprite.material.color.setHex(0xffd34d);
    const gGlow = glowSprite(0xffd34d, 2.6, 0.55); gGlow.position.y = 0.95; group.add(gGlow);
  }
  sprite.position.y = spriteH / 2;
  group.add(sprite, shadowBlob(0.48 * DESK_SCALE));
  group.position.set(4.6, 0, -3.25);
  group.visible = floor === currentFloor;
  scene.add(group);
  const bar = progressBar();
  bar.visible = false;
  scene.add(bar);
  students.push({
    uid: nextStudentUid++, golden: !!opts.golden, handUp: false,
    group, sprite, spriteH, floor, deskIndex, bar, state: 'walk-in', progress: 0,
    studentId: student ? student.id : -1, chairLv,
    studySeconds: (typeof studySeconds === 'function' ? studySeconds(floor) : studySeconds) * Math.pow(0.92, chairLv - 1),
    t: Math.random() * 10, hop: 0,
    to: new THREE.Vector3(
      seat.x + Math.sin((seat.rot || 0) * Math.PI / 180) * 0.62, 0,
      seat.z + Math.cos((seat.rot || 0) * Math.PI / 180) * 0.62),
  });
  return true;
}

function animateStudent(st, dt) {
  st.t += dt;
  // billboard around Y so sprites always face the camera
  st.group.rotation.y = camAngle;
  if (st.state === 'walk-in' || st.state === 'walk-out') {
    const target = st.state === 'walk-in' ? st.to : new THREE.Vector3(4.6, 0, -3.25);
    const dir = target.clone().sub(st.group.position); dir.y = 0;
    const dist = dir.length();
    if (dist < 0.09) {
      if (st.state === 'walk-in') {
        st.state = 'study';
        st.group.position.copy(st.to);
        st.bar.visible = st.floor === currentFloor;
      } else st.dead = true;
    } else {
      dir.normalize();
      st.group.position.addScaledVector(dir, dt * 2.7);
      st.sprite.position.y = st.spriteH/2 + Math.abs(Math.sin(st.t * 10)) * 0.09;
      st.sprite.rotation.z = Math.sin(st.t * 10) * 0.05;
    }
  } else if (st.state === 'study') {
    // seated behind desk: lower body hidden by desk, gentle writing bob
    st.sprite.position.y = st.spriteH*0.34 + Math.sin(st.t * 2.4) * 0.025;
    if (st.handUp) st.sprite.position.y += Math.abs(Math.sin(st.t * 7)) * 0.16;
    if (st.golden) {
      const gs = 1 + Math.sin(st.t * 6) * 0.07;
      st.sprite.scale.set(gs, gs, 1);
    }
    st.sprite.rotation.z = Math.sin(st.t * 2.4) * 0.02;
    if (st.hop > 0) {
      st.hop = Math.max(0, st.hop - dt * 3);
      st.sprite.position.y += Math.sin(st.hop * Math.PI) * 0.24;
    }
    st.progress += dt / st.studySeconds;
    st.bar.position.copy(st.group.position).add(new THREE.Vector3(0, 2.05, 0));
    st.bar.quaternion.copy(camera.quaternion);
    const fg = st.bar.userData.fg;
    fg.scale.x = Math.max(0.001, Math.min(1, st.progress));
    fg.position.x = -0.44 * (1 - fg.scale.x);
    if (st.progress >= 1) {
      st.state = 'walk-out';
      st.bar.visible = false;
      st.sprite.position.y = st.spriteH / 2;
      callbacks.onPay(project(st.group.position, 2.4), st.floor, st.studentId, st.chairLv || 1);
      busySeats.delete(st.floor + ':' + st.deskIndex);
    }
  }
}

/* v0.21.9: prove the canvas actually painted the room, not just that
   start() resolved. Hive v0.21.9 retest: module loaded, start resolved,
   yet only the CSS blue gradient showed for 20s+ and the 2D fallback
   never fired because its timer only ran while the module was missing.
   Sample the drawing buffer synchronously after render (before the
   compositor clears it): a blank/transparent/solid-sky canvas has ~1
   colour bucket; the real room has many. */
function syncCanvasVisibility() {
  // v0.22.98 (kign: "make no 2D even so lag / My friend only get 2D"):
  // canvas is ALWAYS visible. paintedOk is now diagnostics only — a
  // failed/slow paint proof must never hide the 3D room or reveal a
  // flat 2D classroom. Lag is acceptable; 2D is not.
  if (renderer && renderer.domElement)
    renderer.domElement.style.opacity = '1';
}
function verifyPainted() {
  lastVerifyAt = performance.now();
  try {
    const src = renderer && renderer.domElement;
    if (!src || !src.width || !src.height) throw new Error('no canvas');
    // v0.21.12 root-cause fix: sample at the canvas's real aspect and
    // judge by colour diversity + non-dominant coverage, NOT by an
    // absolute opaque-pixel count. The old test (opaque > 1000 of a
    // squashed 48x27 = 77% opaque) could never pass on a portrait
    // phone: the transparent canvas's isometric room only fills the
    // middle band, so paintedOk stayed false forever, the canvas
    // stayed opacity:0 and the flat 2D classroom covered the real
    // 2.5D room on a working Android device (handteacher6 report).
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
    // Real room: many colours and the sky is not ~everything.
    // Blank transparent: opaque ~0. Solid sky only: 1 bucket, dominant ~100%.
    const pass = opaque / total > 0.5 && buckets.size >= 12 && dominant / total < 0.92;
    paintSample = { opaqueFrac: +(opaque / total).toFixed(3),
      buckets: buckets.size, dominantFrac: +(dominant / total).toFixed(3), pass };
    if (pass) {
      paintedOk = true; paintFailStreak = 0; paintedAt = performance.now();
      rebuildStreak = 0; nextRebuildAt = 0; // proven paint: backoff resets
    } else if (paintedOk && ++paintFailStreak < 2) {
      // v0.22.102: tolerate ONE bad re-check, but NEVER refresh
      // paintedAt on failure — the old latch stamped a failed verify
      // as fresh paint, so a blank blue canvas kept a valid-looking
      // proof (and no loading chip / no retry) for ~16-24s.
    } else {
      paintedOk = false;
    }
    syncCanvasVisibility();
    return paintedOk;
  } catch (e) {
    if (!(paintedOk && ++paintFailStreak < 2)) paintedOk = false;
    syncCanvasVisibility(); return paintedOk;
  }
}
function frameStep() {
  if (!renderer || !scene || !camera || contextLost) return;
  // v0.22.102: some phones kill the GL context without firing
  // webglcontextlost (too many live contexts). Poll isContextLost so
  // the entry watchdog sees the truth and rebuilds.
  try {
    const gl = renderer.getContext();
    if (gl && gl.isContextLost()) {
      contextLost = true; paintedOk = false;
      window.dispatchEvent(new CustomEvent('acme-tycoon-contextlost'));
      /* v0.22.110: a silently-killed context (boss/school return on
         weak phones) fires no canvas event, so nothing scheduled the
         rebuild the event path schedules — room shell + LOST forever.
         Schedule it here too; rebuild() is single-flight. */
      if (running) scheduleRebuild(REBUILD_DELAYS[0]);
      return;
    }
  } catch (e) {}
  lastFrameAt = performance.now();
  const dt = Math.min(clock.getDelta(), 0.5);
  const t = clock.elapsedTime;
  camAngle += (camTargetAngle - camAngle) * 0.06;
  const R = 25;
  camera.position.set(Math.sin(camAngle) * R, 18.5, Math.cos(camAngle) * R);
  camera.lookAt(0, 0.2, 0.25);
  if (teacherSprite) {
    teacherSprite.rotation.y = camAngle;
    teacherSprite.userData.sprite.position.y = 1.08 + Math.sin(t * 1.9) * 0.035;
  }
  if (billyTeacher && billyTeacher.visible) {
    billyTeacher.rotation.y = camAngle;
    billyTeacher.userData.sprite.position.y = 1.16 + Math.sin(t * 1.6 + 2) * 0.03;
  }
  if (items.fan && items.fan.visible) items.fan.rotation.y += dt * 7;
  teacherFigures.forEach((g, i) => {
    g.rotation.y = camAngle;
    if (g.userData.sprite)
      g.userData.sprite.position.y = 1.04 + Math.sin(t * 1.7 + i * 1.3) * 0.03;
  });
  if (selectRing && selectRing.visible) {
    const s = 1 + Math.sin(t * 5) * 0.06;
    selectRing.scale.set(s, s, 1);
  }
  desks.forEach((d) => {
    if (d.pop < 1) {
      d.pop = Math.min(1, d.pop + dt * 2.4);
      const e = 1 - Math.pow(1 - d.pop, 3);
      d.group.scale.setScalar(0.01 + e * ((d.targetScale||1) - 0.01));
    }
  });
  students = students.filter((st) => {
    animateStudent(st, dt);
    if (st.dead) { scene.remove(st.group); scene.remove(st.bar); return false; }
    return true;
  });
  tickGfx(t); // window caustic shimmer
  renderer.render(scene, camera);
  const nowMs = performance.now();
  if ((!paintedOk && nowMs - lastVerifyAt > 500) || (paintedOk && nowMs - paintedAt > 2000)) verifyPainted(); // v0.22.102 stale proof expires fast
}
function loop() {
  raf = requestAnimationFrame(loop);
  frameStep();
}

function setDayNight(t) {
  dnState = t;
  if (!scene || !t) return;
  const sky = new THREE.Color(t.sky[0]/255, t.sky[1]/255, t.sky[2]/255);
  scene.background = sky; renderer.setClearColor(sky, 1); // v0.21.12 opaque day/night sky
  if (scene.fog) scene.fog.color.copy(sky);
  if (dnHemi) dnHemi.intensity = Math.max(0.55, t.hemi); // v0.22.104 room always readable
  if (dnSun) { dnSun.intensity = Math.max(0.5, t.sun);
    dnSun.color.setRGB(t.sunColor[0]/255, t.sunColor[1]/255, t.sunColor[2]/255); }
  if (dnFill) dnFill.intensity = 0.25 + t.hemi * 0.3;
}
/* v0.22.100: full renderer teardown + recreate at a lower quality
   tier. This is the recovery the v0.22.98 retry lacked: start() on a
   dead context resolved happily and painted nothing forever. Layout,
   building and teacher list survive (module state, not scene state);
   desks/teachers rebuild from them in setBuilding/renderTeachers. */
function teardown() {
  const wasRunning = running;
  initGen++; // stale canvas events (incl. our own forceContextLoss) no-op
  if (rebuildTimer) { clearTimeout(rebuildTimer); rebuildTimer = null; }
  if (raf) cancelAnimationFrame(raf); raf = null;
  disposeScene();
  if (renderer) {
    try { renderer.dispose(); } catch (e) {}
    try { renderer.forceContextLoss(); } catch (e) {}
    if (renderer.domElement) renderer.domElement.remove();
  }
  renderer = null; scene = null; camera = null; clock = null;
  ready = false; initPromise = null; contextLost = false;
  paintedOk = false; paintFailStreak = 0; paintedAt = 0;
  desks = []; students = []; items = {}; fanBlades = null;
  teacherFigures = []; teacherSprite = null; billyTeacher = null;
  boardStars = null; boardFace = null; trimMats = []; posterMesh = null;
  gridHelper = null; selectRing = null; busySeats.clear();
  return wasRunning;
}
/* v0.22.102: free this scene's WebGL context entirely while another
   3D scene (boss) is on screen. Five live renderers (classroom, boss,
   school, campus, street) at DPR 2 is what gets contexts killed on
   weak phones. Module state (layout/building/teachers) survives;
   start() re-inits on return. */
function release() {
  if (!renderer) return;
  running = false;
  if (watchdog) { clearInterval(watchdog); watchdog = null; }
  teardown();
}
async function rebuild(opts) {
  if (opts && opts.force) { // manual retry button: user action resets cap
    rebuildStreak = 0; nextRebuildAt = 0;
    if (rebuildTimer) { clearTimeout(rebuildTimer); rebuildTimer = null; }
  }
  if (!rebuildPromise && rebuildStreak >= REBUILD_DELAYS.length)
    return false; // v0.22.111 cap: auto-rebuild stops, no 380-loop
  if (!rebuildPromise && Date.now() < nextRebuildAt) {
    scheduleRebuild(0); // backoff: retry when due, not now
    return false;
  }
  /* v0.22.110 single-flight: watchdog (6s) + contextlost handler +
     retry button could stack rebuilds on a slow phone, each tearing
     down the previous one's half-built renderer — perpetual
     ctx=LOST / shell-only room on boss/school return (dih v104-107).
     Concurrent callers share the one in-flight rebuild. */
  if (rebuildPromise) return rebuildPromise;
  rebuildPromise = rebuildOnce().finally(() => { rebuildPromise = null; });
  return rebuildPromise;
}
async function rebuildOnce() {
  qualityTier = Math.min(2, qualityTier + 1);
  rebuildCount++; rebuildStreak++;
  nextRebuildAt = Date.now() +
    REBUILD_DELAYS[Math.min(rebuildStreak - 1, REBUILD_DELAYS.length - 1)];
  const wasRunning = teardown();
  await init();
  if (dnState) setDayNight(dnState);
  resize(); frameStep(); verifyPainted();
  if (wasRunning && !raf) { clock.start(); loop(); }
  // v0.22.111: index re-applies interior/items + respawns students so
  // desks/students are back after a rebuild, not just walls/blackboard
  window.dispatchEvent(new CustomEvent('acme-tycoon-rebuilt'));
  return ready;
}
window.AcmeTycoon = {
  setDayNight,
  rebuild,
  release,
  resize,
  async start(opts) {
    if (!running) { rebuildStreak = 0; nextRebuildAt = 0; } // fresh entry
    callbacks = Object.assign(callbacks, opts || {});
    if (rebuildPromise) { try { await rebuildPromise; } catch (e) {} }
    // v0.22.100: re-entering must heal a dead canvas, not reuse it
    let glLost = false;
    try { const gl = renderer && renderer.getContext(); glLost = !!(gl && gl.isContextLost()); } catch (e) {}
    if (renderer && (contextLost || glLost || !renderer.domElement.isConnected ||
        !renderer.domElement.width || !renderer.domElement.height)) {
      running = true;
      await rebuild();
    } else {
      await init();
    }
    if (dnState) setDayNight(dnState);
    resize();
    requestAnimationFrame(resize);
    running = true;
    if (!raf) { clock.start(); loop(); }
    // v0.21.9: paint one frame synchronously — if rAF is paused (hidden /
    // headless tester tab) the canvas otherwise stays transparent and only
    // the CSS blue gradient shows, desks/students never appear.
    frameStep();
    verifyPainted();
    if (!watchdog) watchdog = setInterval(() => {
      if (running && performance.now() - lastFrameAt > 400) frameStep();
    }, 250);
    return ready;
  },
  stop() {
    running = false; paintedOk = false; paintFailStreak = 0; syncCanvasVisibility();
    if (raf) cancelAnimationFrame(raf);
    raf = null;
    if (watchdog) { clearInterval(watchdog); watchdog = null; }
  },
  diagnostics() {
    return { ready, running, desks: desks.length, students: students.length,
      canvas: renderer ? [renderer.domElement.width, renderer.domElement.height] : null,
      paintedOk, paintSample, paintedAgoMs: paintedAt ? Math.round(performance.now() - paintedAt) : null,
      lastFrameAgoMs: lastFrameAt ? Math.round(performance.now() - lastFrameAt) : null,
      contextLost, qualityTier, rebuildCount, rebuildStreak, step, rebuilding: !!rebuildPromise,
      glVersion: (() => { try { const gl = renderer && renderer.getContext();
        return gl ? String(gl.getParameter(gl.VERSION)).slice(0, 28) : null; }
        catch (e) { return null; } })(),
      glLost: (() => { try { const gl = renderer && renderer.getContext(); return !!(gl && gl.isContextLost()); } catch (e) { return true; } })(),
      verifyAgoMs: lastVerifyAt ? Math.round(performance.now() - lastVerifyAt) : null,
      sceneChildren: scene ? scene.children.length : 0,
      containerSize: [container.clientWidth, container.clientHeight],
      canvasInDom: !!(renderer && renderer.domElement.isConnected),
      clientSize: renderer ? [renderer.domElement.clientWidth, renderer.domElement.clientHeight] : null };
  },
  setDeskCount,
  setBuilding,
  setFloor,
  interiorState,
  getLayout: cleanLayout,
  setLayout(layout, owned) {
    layoutData = JSON.parse(JSON.stringify(layout || {}));
    if (owned !== undefined) seatsOwned = owned;
    busySeats.clear();
    if (ready) rebuildDesks();
    return interiorState();
  },
  setEditMode(on, cbs) {
    editMode = !!on;
    if (cbs) editCallbacks = Object.assign(editCallbacks, cbs);
    if (gridHelper) gridHelper.visible = editMode;
    if (!editMode) { selectedIdx = -1; if (selectRing) selectRing.visible = false; }
    if (editMode) {
      // pause students safely: clear sprites, free seats; spawner paused by caller
      students.forEach((st) => { scene.remove(st.group); scene.remove(st.bar); });
      students = []; busySeats.clear();
    }
    return editMode;
  },
  selectedInfo() {
    const seat = (layoutData[currentFloor] || [])[selectedIdx];
    return seat ? { index: selectedIdx, floor: currentFloor, ...seat } : null;
  },
  rotateSelected() {
    const seat = (layoutData[currentFloor] || [])[selectedIdx];
    if (!seat) return null;
    seat.rot = ((seat.rot || 0) + 90) % 360;
    rebuildDesks(); selectDesk(selectedIdx);
    editCallbacks.onLayoutChange(cleanLayout());
    return { ...seat };
  },
  removeSelected() {
    const arr = layoutData[currentFloor] || [];
    if (selectedIdx < 0 || !arr[selectedIdx]) return null;
    const removed = arr.splice(selectedIdx, 1)[0];
    selectedIdx = -1;
    rebuildDesks();
    if (selectRing) selectRing.visible = false;
    editCallbacks.onLayoutChange(cleanLayout());
    editCallbacks.onSelect(-1, null);
    return removed;
  },
  placeAt(x, z, chairLv) {
    if (!cellFree(currentFloor, x, z, -1)) return false;
    if (!layoutData[currentFloor]) layoutData[currentFloor] = [];
    layoutData[currentFloor].push({ x, z, rot: 0, chairLv: chairLv || 1, broken: false });
    rebuildDesks();
    if (editMode) selectDesk(layoutData[currentFloor].length - 1);
    editCallbacks.onLayoutChange(cleanLayout());
    return true;
  },
  setSelectedChairLv(lv) {
    const seat = (layoutData[currentFloor] || [])[selectedIdx];
    if (!seat) return false;
    seat.chairLv = lv;
    rebuildDesks(); selectDesk(selectedIdx);
    editCallbacks.onLayoutChange(cleanLayout());
    return true;
  },
  firstFreeCell(floor) {
    const f = floor === undefined ? currentFloor : floor;
    for (const z of GRID_Z) for (const x of GRID_X)
      if (cellFree(f, x, z, -1)) return { x, z };
    return null;
  },
  gridCells: { x: GRID_X.slice(), z: GRID_Z.slice() },
  spawnStudent,
  showBilly() { billyShown = true; updateFloorTheme(); },
  showItem,
  setDeskBroken,
  brokenDeskIndex,
  listStudents() {
    return students.map((st) => ({
      uid: st.uid, floor: st.floor, state: st.state, golden: !!st.golden,
      handUp: !!st.handUp, studentId: st.studentId,
      pos: project(st.group.position, 2.55),
    }));
  },
  setHandUp(uid, on) {
    const st = students.find((x) => x.uid === uid);
    if (!st) return false;
    st.handUp = !!on;
    if (on) st.hop = 1;
    return true;
  },
  boostStudent(uid, amount) {
    const st = students.find((x) => x.uid === uid);
    if (!st || st.state !== 'study') return false;
    st.progress = Math.min(0.99, st.progress + amount);
    st.hop = 1;
    return true;
  },
  clearGolden(uid) {
    const st = students.find((x) => x.uid === uid);
    if (!st) return false;
    st.golden = false;
    st.sprite.material.color.setHex(0xffffff);
    st.sprite.scale.set(1, 1, 1);
    st.hop = 1;
    return true;
  },
  boostAll(amount) {
    let n = 0;
    students.forEach((st) => {
      if (st.state === 'study') { st.progress = Math.min(0.99, st.progress + amount); st.hop = 1; n++; }
    });
    return n;
  },
  setBoardLevel(level) {
    if (boardStars) boardStars.visible = level >= 2;
  },
  setFlyer(level) {
    if (posterMesh) posterMesh.visible = level >= 1;
  },
};
