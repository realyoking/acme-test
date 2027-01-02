// 《補習社帝國》— 唐子深紀念書院校園外面真 3D 地面 (kign request 2027-01-02:
// "make the school outside ground is 3D too"). Grass ground + central path +
// 3D school building exterior + 6 build plots as 3D structures + classmates
// as billboards walking on the ground. Drag to orbit, pinch to zoom, tap a
// plot / classmate (raycast) — gameplay logic stays in school.js, this
// module only renders and reports taps. If WebGL fails, mount() returns
// false and school.js keeps the old flat 2D campus as fallback.
import * as THREE from 'three';
import { GFX_ON, applyRenderer, softSun, tickGfx, grassTexture, groundMaps, leafMaterial, contactShadow } from './gfx.js?v=0.21.0';

let renderer = null, scene = null, camera = null, container = null;
let opts = null, raf = null, running = false, built = false;
let plotGroups = [], hitMeshes = [], npcSprites = [], walkers = [], pulseMats = [];
let lampMats = [], windowMats = [];
let yaw = 0, pitch = 0.52, dist = 50, distGoal = 50;
let target = new THREE.Vector3(0, 0.8, -1), targetGoal = target.clone();
let sun = null, hemi = null, dnState = null, clockT = 0, lastTs = 0;
let plotsState = null, moveFromState = -1;
const raycaster = new THREE.Raycaster();

// 2 columns flanking the central path, 3 rows. Index mapping keeps the
// old 2D left/right feel: 0/3 left, 2/5 right, 1/4 (was centre) mid rows.
const PLOT_XZ = [
  [-8.6, -4.6], [-8.6, 2.2], [8.6, -4.6],
  [-8.6, 9.0], [8.6, 2.2], [8.6, 9.0]
];
const BUILDING_META = {
  library: { name: '圖書館', icon: '📚' },
  playground: { name: '操場', icon: '⚽' },
  tuckshop: { name: '小食部', icon: '🍪' }
};

function mat(color, rough = 0.85) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.02 });
}
function box(parent, x, y, z, w, h, d, color, rough) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d),
    typeof color === 'object' ? color : mat(color, rough));
  m.position.set(x, y, z);
  m.castShadow = GFX_ON; m.receiveShadow = true;
  parent.add(m);
  return m;
}
function cyl(parent, x, y, z, r, h, color, seg = 12) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat(color));
  m.position.set(x, y, z);
  m.castShadow = GFX_ON; m.receiveShadow = true;
  parent.add(m);
  return m;
}
function labelSprite(text, bg, scale = 3.4) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 112;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.strokeStyle = '#10234d'; g.lineWidth = 7;
  g.beginPath(); g.roundRect(6, 10, 500, 92, 42); g.fill(); g.stroke();
  g.fillStyle = '#10234d'; g.font = '900 ' + (text.length <= 4 ? 62 : 46) + 'px system-ui, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 256, 60, 478);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set(scale, scale * 112 / 512, 1);
  return sp;
}
function signTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#173a85'; g.fillRect(0, 0, 1024, 128);
  g.strokeStyle = '#ffd34d'; g.lineWidth = 8; g.strokeRect(8, 8, 1008, 112);
  g.fillStyle = '#ffffff'; g.font = '900 64px system-ui, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('唐 子 深 紀 念 書 院', 512, 68);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
function tree(parent, x, z, s = 1) {
  cyl(parent, x, 0.75 * s, z, 0.16 * s, 1.5 * s, 0x8a5a2b);
  const lm = leafMaterial(0xffffff);
  [[0, 2.1, 0, 1.25], [-0.65, 1.65, 0.25, 0.85], [0.65, 1.7, -0.2, 0.9]].forEach(p => {
    const c = new THREE.Mesh(new THREE.SphereGeometry(p[3] * s, 12, 9), lm);
    c.position.set(x + p[0] * s, p[1] * s, z + p[2] * s);
    c.castShadow = GFX_ON; parent.add(c);
  });
  if (GFX_ON) { const sh = contactShadow(1.5 * s, 1.5 * s, 0.3); sh.position.set(x, 0.03, z); parent.add(sh); }
}
function lamp(parent, x, z) {
  cyl(parent, x, 1.5, z, 0.07, 3.0, 0x33415c);
  const m = new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffd34d, emissiveIntensity: 0.15, roughness: 0.4 });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 9), m);
  bulb.position.set(x, 3.1, z); parent.add(bulb);
  lampMats.push(m);
}

function buildSchoolBuilding() {
  const g = new THREE.Group(); g.position.set(0, 0, -12.6); scene.add(g);
  const W = 21, H = 7.6, D = 5;
  box(g, 0, 0.18, 0, W + 1.4, 0.36, D + 1.6, 0xd9c48d);               // plinth
  box(g, 0, H / 2 + 0.3, 0, W, H, D, 0xf7ead0);                        // facade block
  box(g, -W / 2 - 0.15, H / 2 + 0.3, 0, 0.5, H, D + 0.4, 0xe8d3ac);    // side trims
  box(g, W / 2 + 0.15, H / 2 + 0.3, 0, 0.5, H, D + 0.4, 0xe8d3ac);
  // pitched blue roof: two sloped slabs
  const roofMat = mat(0x2b5cc4, 0.7);
  [-1, 1].forEach(s => {
    const r = box(g, 0, H + 1.25, s * 1.55, W + 1.6, 0.28, 3.9, roofMat);
    r.rotation.x = s * 0.42;
  });
  box(g, 0, H + 0.42, 0, W + 1.2, 0.5, D + 1.0, 0x2b5cc4);             // eaves band
  // windows 3 rows x 7 (glow at night)
  const winMat = new THREE.MeshStandardMaterial({ color: 0xbfe6ff, emissive: 0xffca66, emissiveIntensity: 0.04, roughness: 0.3 });
  windowMats.push(winMat);
  for (let f = 0; f < 3; f++) for (let i = 0; i < 7; i++) {
    if (f === 0 && i === 3) continue; // door bay
    box(g, -8.4 + i * 2.8, 2.0 + f * 2.15, D / 2 + 0.04, 1.7, 1.45, 0.1, winMat);
    box(g, -8.4 + i * 2.8, 2.0 + f * 2.15, D / 2 + 0.02, 1.9, 1.62, 0.06, 0xffffff);
  }
  // entrance: door, canopy, steps, pillars
  box(g, 0, 1.35, D / 2 + 0.06, 2.2, 2.7, 0.14, 0x7a4a21);
  box(g, 0, 1.35, D / 2 + 0.14, 0.1, 2.7, 0.06, 0x5a3413);
  box(g, 0, 3.0, D / 2 + 0.75, 4.6, 0.24, 1.7, 0x2b5cc4);
  cyl(g, -2.0, 1.5, D / 2 + 1.35, 0.14, 3.0, 0xffffff);
  cyl(g, 2.0, 1.5, D / 2 + 1.35, 0.14, 3.0, 0xffffff);
  box(g, 0, 0.12, D / 2 + 1.1, 4.4, 0.24, 2.2, 0xd9c48d);
  // name sign + crest
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(12.5, 1.55),
    new THREE.MeshBasicMaterial({ map: signTexture() }));
  sign.position.set(0, H - 0.82, D / 2 + 0.18); g.add(sign);
  new THREE.TextureLoader().load('assets/school-logo-shield.webp', tex => {
    tex.colorSpace = THREE.SRGBColorSpace;
    const crest = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 2.5),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
    crest.position.set(0, 5.1, D / 2 + 0.12); g.add(crest);
  }, undefined, () => {});
  // flag
  cyl(g, 8.6, H + 2.4, 0, 0.06, 3.2, 0xb9c6dd);
  box(g, 9.25, H + 3.6, 0, 1.25, 0.62, 0.05, 0xe8452c);
}

function plotStructure(g, p) {
  const lv = p.lv;
  if (p.type === 'library') {
    const h = 2.1 + lv * 0.62, w = 4.6 + lv * 0.22;
    box(g, 0, h / 2 + 0.22, -0.3, w, h, 3.6, 0xf4e3c2);
    [-1, 1].forEach(s => {
      const r = box(g, 0, h + 0.72, -0.3 + s * 1.02, w + 0.9, 0.22, 2.6, mat(0x2b5cc4, 0.7));
      r.rotation.x = s * 0.45;
    });
    const winMat = new THREE.MeshStandardMaterial({ color: 0xbfe6ff, emissive: 0xffca66, emissiveIntensity: 0.04, roughness: 0.3 });
    windowMats.push(winMat);
    const rows = 1 + Math.min(3, lv - 1);
    for (let f = 0; f < rows; f++) for (let i = 0; i < 3; i++)
      box(g, -1.5 + i * 1.5, 1.35 + f * 1.15, 1.54, 0.95, 0.85, 0.08, winMat);
    box(g, 0, 0.85, 1.56, 1.0, 1.5, 0.1, 0x7a4a21);
    if (lv >= 5) { cyl(g, 0, h + 1.75, -0.3, 0.05, 1.3, 0x8a5a2b); box(g, 0.55, h + 2.15, -0.3, 1.05, 0.5, 0.05, 0xffd34d); }
  } else if (p.type === 'playground') {
    const pitch = box(g, 0, 0.3, 0, 6.4, 0.14, 5.2, mat(0x3f9e4d, 0.95));
    pitch.receiveShadow = true;
    box(g, 0, 0.39, 0, 6.4, 0.03, 0.14, 0xffffff);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.0, 28),
      new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.4; g.add(ring);
    [-2.9, 2.9].forEach(x => { // goals
      cyl(g, x, 0.95, -0.85, 0.06, 1.25, 0xffffff);
      cyl(g, x, 0.95, 0.85, 0.06, 1.25, 0xffffff);
      const bar = cyl(g, x, 1.58, 0, 0.06, 1.76, 0xffffff);
      bar.rotation.x = Math.PI / 2;
    });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 10), mat(0xffffff, 0.5));
    ball.position.set(0.9, 0.72, 0.9); ball.castShadow = GFX_ON; g.add(ball);
    if (lv >= 3) [[-3.1, -2.5], [3.1, -2.5], [-3.1, 2.5], [3.1, 2.5]].forEach(c => lamp(g, c[0], c[1]));
    if (lv >= 5) { cyl(g, 0, 1.9, -2.45, 0.06, 3.4, 0x8a5a2b); box(g, 0.6, 3.25, -2.45, 1.15, 0.55, 0.05, 0xffd34d); }
  } else { // tuckshop
    const w = 4.2 + lv * 0.3;
    box(g, 0, 1.25, -0.5, w, 2.1, 3.0, 0xfff3d6);
    // striped awning
    const cols = lv >= 3 ? [0xe8452c, 0xffffff] : [0xf28c28, 0xffffff];
    for (let i = 0; i < 6; i++) {
      const a = box(g, -w / 2 + (i + 0.5) * (w / 6), 2.62, 1.15, w / 6 + 0.04, 0.14, 1.9, mat(cols[i % 2], 0.7));
      a.rotation.x = 0.38;
    }
    box(g, 0, 1.05, 1.25, w - 0.5, 0.18, 0.7, 0x8a5a2b); // counter
    [0xffd34d, 0xff8fab, 0x7ec850, 0x5aa7d6].forEach((c, i) =>
      cyl(g, -1.5 + i * 1.0, 1.32, 1.25, 0.2, 0.36, c));
    box(g, -w / 2 + 0.55, 0.45, 1.7, 0.85, 0.9, 0.85, 0xb0653a); // crates
    box(g, w / 2 - 0.55, 0.45, 1.7, 0.85, 0.9, 0.85, 0xc98d4e);
    if (lv >= 4) {
      const m = new THREE.MeshStandardMaterial({ color: 0xffd34d, emissive: 0xffb300, emissiveIntensity: 0.45, roughness: 0.4 });
      const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.12, 20), m);
      coin.rotation.x = Math.PI / 2; coin.position.set(w / 2 - 0.3, 3.35, 0.6);
      coin.castShadow = GFX_ON; g.add(coin);
    }
  }
}

function buildPlots() {
  plotGroups.forEach(g => scene.remove(g));
  hitMeshes.forEach(h => scene.remove(h));
  plotGroups = []; hitMeshes = []; pulseMats = [];
  const plots = plotsState || [null, null, null, null, null, null];
  plots.forEach((p, idx) => {
    const [x, z] = PLOT_XZ[idx];
    const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
    const isTarget = moveFromState >= 0 && idx !== moveFromState;
    // build pad + kerb
    const padMat = new THREE.MeshStandardMaterial({
      color: p ? 0x79c25f : 0xf2e8ce, roughness: 0.95,
      emissive: isTarget ? 0xffb300 : 0x000000, emissiveIntensity: isTarget ? 0.35 : 0
    });
    if (isTarget) pulseMats.push(padMat);
    const pad = box(g, 0, 0.11, 0, 7.2, 0.22, 6.0, padMat);
    pad.receiveShadow = true;
    [[0, -3.05, 7.5, 0.3], [0, 3.05, 7.5, 0.3], [-3.65, 0, 0.3, 6.4], [3.65, 0, 0.3, 6.4]]
      .forEach(k => box(g, k[0], 0.16, k[1], k[2], 0.32, k[3], 0xd9c48d));
    if (!p) {
      [[-3.2, -2.6], [3.2, -2.6], [-3.2, 2.6], [3.2, 2.6]].forEach(c =>
        cyl(g, c[0], 0.55, c[1], 0.09, 0.85, 0xffd34d));
      const lab = labelSprite('＋ 起建築', '#ffffff', 3.6);
      lab.position.set(0, 1.7, 0); g.add(lab);
    } else {
      plotStructure(g, p);
      const meta = BUILDING_META[p.type];
      const stars = '★'.repeat(p.lv);
      const lab = labelSprite(meta.icon + ' ' + meta.name + ' Lv' + p.lv + ' ' + stars, '#fff8e6', 4.1);
      lab.position.set(0, p.type === 'playground' ? 2.7 : 4.7 + p.lv * 0.42, 0.6);
      g.add(lab);
    }
    const hit = new THREE.Mesh(new THREE.BoxGeometry(7.6, 4.6, 6.6),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }));
    hit.position.set(x, 2.0, z);
    hit.userData = { plotIdx: idx };
    scene.add(hit); hitMeshes.push(hit);
    plotGroups.push(g);
  });
}

function buildScene() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x8fc3e8);
  scene.fog = new THREE.Fog(0x8fc3e8, 70, 150);
  camera = new THREE.PerspectiveCamera(45, 1, 0.1, 300);
  hemi = new THREE.HemisphereLight(0xdff2ff, 0x5da84e, 0.95); scene.add(hemi);
  sun = new THREE.DirectionalLight(0xfff2d6, 2.0);
  sun.position.set(20, 32, 24);
  if (GFX_ON) {
    softSun(sun, { mapSize: 1024 }); sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 26, bottom: -20, near: 4, far: 90 });
  }
  scene.add(sun); scene.add(new THREE.AmbientLight(0xffffff, 0.25));

  // grass ground with noise texture + outer apron
  const grass = grassTexture(); grass.repeat.set(16, 13);
  const groundMat = new THREE.MeshStandardMaterial({ map: grass, roughness: 0.95 });
  if (GFX_ON) Object.assign(groundMat, groundMaps('walk'));
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(84, 68), groundMat);
  ground.rotation.x = -Math.PI / 2; ground.position.set(0, 0, 0);
  ground.receiveShadow = true; scene.add(ground);
  const apron = new THREE.Mesh(new THREE.CircleGeometry(70, 36), mat(0x69b657, 1));
  apron.rotation.x = -Math.PI / 2; apron.position.y = -0.06; scene.add(apron);

  // central paved path: gate -> building door, with kerbs + cross strips
  const pathMat = new THREE.MeshStandardMaterial({ color: 0xe8d9b0, roughness: 0.9 });
  if (GFX_ON) Object.assign(pathMat, groundMaps('walk'));
  const path = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.1, 30), pathMat);
  path.position.set(0, 0.05, 1.5); path.receiveShadow = true; scene.add(path);
  [-1.95, 1.95].forEach(x => box(scene, x, 0.12, 1.5, 0.3, 0.24, 30, 0xd9c48d));
  for (let i = 0; i < 9; i++) box(scene, 0, 0.11, -11 + i * 3.2, 3.6, 0.03, 0.18, 0xd9c48d);
  // plaza in front of building
  const plaza = new THREE.Mesh(new THREE.BoxGeometry(15, 0.09, 4.6), pathMat);
  plaza.position.set(0, 0.045, -8.6); plaza.receiveShadow = true; scene.add(plaza);

  buildSchoolBuilding();
  buildPlots();

  // trees, lamps, benches, gate
  [[-13.5, -8], [13.5, -8], [-14, 3], [14, 3], [-13.5, 12.5], [13.5, 12.5], [-6, -9.5], [6, -9.5]]
    .forEach((p, i) => tree(scene, p[0], p[1], i % 2 ? 1.15 : 0.95));
  [[-2.9, -6], [2.9, -6], [-2.9, 4], [2.9, 4], [-2.9, 12], [2.9, 12]]
    .forEach(p => lamp(scene, p[0], p[1]));
  [[-3.4, -1], [3.4, -1], [-3.4, 7.5], [3.4, 7.5]].forEach(p => {
    box(scene, p[0], 0.5, p[1], 0.55, 0.12, 1.9, 0xc98d4e);
    box(scene, p[0], 0.25, p[1] - 0.75, 0.5, 0.5, 0.12, 0x8a5a2b);
    box(scene, p[0], 0.25, p[1] + 0.75, 0.5, 0.5, 0.12, 0x8a5a2b);
  });
  // front gate pillars + sign
  [-3.1, 3.1].forEach(x => {
    box(scene, x, 1.5, 15.2, 0.85, 3.0, 0.85, 0xf7ead0);
    box(scene, x, 3.15, 15.2, 1.15, 0.35, 1.15, 0x2b5cc4);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 9), mat(0xffd34d, 0.45));
    ball.position.set(x, 3.62, 15.2); ball.castShadow = GFX_ON; scene.add(ball);
  });
  box(scene, 0, 3.35, 15.2, 7.4, 0.32, 0.4, 0x6e2c0c);
  const gateSign = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 0.85),
    new THREE.MeshBasicMaterial({ map: signTexture() }));
  gateSign.position.set(0, 2.72, 15.2); scene.add(gateSign);
  const gateSign2 = gateSign.clone(); gateSign2.rotation.y = Math.PI; scene.add(gateSign2);

  // classmates: billboards wandering the path/plaza, tap = recruit chat
  const loader = new THREE.TextureLoader();
  (opts.classmates || []).forEach((c, i) => {
    loader.load(c.img, tex => {
      tex.colorSpace = THREE.SRGBColorSpace;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
      sp.scale.set(1.4, 2.05, 1);
      const start = [[-1.1, -5], [1.2, 0], [-1.2, 6], [1.1, 11]][i % 4];
      sp.position.set(start[0], 1.1, start[1]);
      sp.userData = { classmateId: c.id };
      scene.add(sp); npcSprites.push(sp);
      const name = labelSprite(c.name, '#ffffff', 2.2);
      name.position.set(start[0], 2.45, start[1]);
      name.userData = { classmateId: c.id };
      scene.add(name); npcSprites.push(name);
      walkers.push({
        sp, name, x: start[0], z: start[1],
        tx: start[0], tz: start[1], wait: i * 0.8, phase: i * 1.7,
        speed: 0.85 + i * 0.12
      });
    }, undefined, () => {});
  });
  built = true;
  if (dnState) applyDayNight(dnState);
}

function update(plots, moveFrom) {
  const key = JSON.stringify(plots) + '|' + moveFrom;
  if (key === update._key) return;
  update._key = key;
  plotsState = plots; moveFromState = moveFrom;
  if (built) buildPlots();
}
function aspectNow() {
  return Math.max(0.4, container.clientWidth / Math.max(1, container.clientHeight));
}
function fitView() {
  const portrait = aspectNow() < 0.75;
  distGoal = portrait ? 47 : 34;
  targetGoal.set(0, 1.0, portrait ? -0.9 : -1.4);
}
function resize() {
  if (!renderer || !container) return;
  const w = container.clientWidth || 1, h = container.clientHeight || 1;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = camera.aspect < 0.65 ? 60 : camera.aspect < 1 ? 52 : 45;
  camera.updateProjectionMatrix();
}
function applyDayNight(t) {
  dnState = t;
  if (!scene || !t) return;
  const sky = new THREE.Color(t.sky[0] / 255, t.sky[1] / 255, t.sky[2] / 255);
  scene.background = sky; scene.fog.color.copy(sky);
  const night = t.stars || 0;
  sun.intensity = 2.0 - night * 1.55;
  hemi.intensity = 0.95 - night * 0.5;
  lampMats.forEach(m => { m.emissiveIntensity = 0.15 + night * 1.6; });
  windowMats.forEach(m => { m.emissiveIntensity = 0.04 + night * 0.85; });
}
function frame(ts) {
  if (!running) { raf = null; return; }
  raf = requestAnimationFrame(frame);
  const dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016); lastTs = ts; clockT += dt;
  target.lerp(targetGoal, 1 - Math.pow(0.001, dt));
  dist += (distGoal - dist) * (1 - Math.pow(0.001, dt));
  camera.position.set(
    target.x + dist * Math.cos(pitch) * Math.sin(yaw),
    target.y + dist * Math.sin(pitch),
    target.z + dist * Math.cos(pitch) * Math.cos(yaw));
  camera.lookAt(target);
  pulseMats.forEach(m => { m.emissiveIntensity = 0.25 + 0.3 * (0.5 + 0.5 * Math.sin(clockT * 5)); });
  walkers.forEach(w => {
    if (w.wait > 0) { w.wait -= dt; }
    else {
      const dx = w.tx - w.x, dz = w.tz - w.z, d = Math.hypot(dx, dz);
      if (d < 0.25) {
        // wander the central path + plaza, keep off the plot pads
        w.tx = (Math.random() * 2 - 1) * 1.25;
        w.tz = -8 + Math.random() * 21;
        w.wait = 0.6 + Math.random() * 2.2;
      } else {
        w.x += dx / d * w.speed * dt;
        w.z += dz / d * w.speed * dt;
      }
    }
    const bob = Math.abs(Math.sin(clockT * 5 + w.phase)) * 0.07;
    w.sp.position.set(w.x, 1.1 + bob, w.z);
    w.name.position.set(w.x, 2.45 + bob, w.z);
  });
  tickGfx(clockT);
  renderer.render(scene, camera);
}
function bindPointer(canvas) {
  const pointers = new Map(); let downAt = 0, moved = 0, pinchD = 0;
  canvas.style.touchAction = 'none';
  canvas.addEventListener('pointerdown', e => {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    downAt = performance.now(); moved = 0;
    if (pointers.size === 2) { const p = [...pointers.values()]; pinchD = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y); }
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    const prev = pointers.get(e.pointerId); if (!prev) return;
    const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved += Math.abs(dx) + Math.abs(dy);
    if (pointers.size === 1) {
      yaw = THREE.MathUtils.clamp(yaw - dx * 0.005, -0.75, 0.75);
      pitch = THREE.MathUtils.clamp(pitch + dy * 0.004, 0.22, 0.98);
    } else if (pointers.size === 2) {
      const p = [...pointers.values()]; const d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
      if (pinchD > 0) distGoal = THREE.MathUtils.clamp(distGoal * pinchD / Math.max(1, d), 16, 68);
      pinchD = d;
    }
  });
  const up = e => {
    const wasTap = pointers.size === 1 && moved < 9 && performance.now() - downAt < 450;
    pointers.delete(e.pointerId);
    if (wasTap) tapAt(e.clientX, e.clientY);
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', e => pointers.delete(e.pointerId));
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    distGoal = THREE.MathUtils.clamp(distGoal * (e.deltaY > 0 ? 1.1 : 0.9), 16, 68);
  }, { passive: false });
}
function tapAt(cx, cy) {
  const r = renderer.domElement.getBoundingClientRect();
  const ndc = new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const npcHit = raycaster.intersectObjects(npcSprites, false)[0];
  if (npcHit && opts.onClassmate) { opts.onClassmate(npcHit.object.userData.classmateId); return; }
  const hits = raycaster.intersectObjects(hitMeshes, false);
  if (hits[0] && opts.onPlot) opts.onPlot(hits[0].object.userData.plotIdx);
}

function mount(el, o) {
  opts = o; container = el;
  try {
    // v0.22.111: a lost context must not be reused on re-entry
    if (renderer) { try { const gl = renderer.getContext();
      if (gl && gl.isContextLost()) release(); } catch (e) { release(); } }
    if (!renderer) {
      renderer = new THREE.WebGLRenderer({ antialias: true });
      applyRenderer(renderer, 1.1);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      if (!GFX_ON) renderer.shadowMap.enabled = false;
      renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
      bindPointer(renderer.domElement);
    }
    if (renderer.domElement.parentNode !== el) el.appendChild(renderer.domElement);
    if (!mount._rz) { mount._rz = true; window.addEventListener('resize', () => { if (running) { resize(); fitView(); } }); }
    if (!built) buildScene();
    resize(); fitView();
    dist = distGoal; target.copy(targetGoal);
    if (dnState) applyDayNight(dnState);
    running = true; lastTs = performance.now();
    if (!raf) raf = requestAnimationFrame(frame);
    return true;
  } catch (err) {
    running = false;
    return false;
  }
}
function stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = null; }
/* v0.22.111: fully release this scene's WebGL context when leaving
   (was stop() only — school+campus+street contexts stayed live
   forever and Chrome killed the classroom's on boss/school return,
   rebuild loop x380). Only one scene's context live at a time;
   mount() rebuilds from module state on re-entry. */
function release() {
  stop();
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
  renderer = null; scene = null; camera = null; built = false;
  update._key = null; // plots must rebuild after release
  plotGroups = []; hitMeshes = []; npcSprites = []; walkers = []; pulseMats = []; lampMats = []; windowMats = [];
}

window.AcmeCampus3D = {
  mount, stop, release, update, resize,
  setDayNight: applyDayNight,
  state: () => ({ built, running, plots: plotGroups.length,
    hits: hitMeshes.length, npcs: npcSprites.length,
    meshes: scene ? scene.children.length : 0 }),
};
