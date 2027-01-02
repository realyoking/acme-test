// 《補習社帝國》v0.22.4 — 唐子深紀念書院真 3D 七層大樓（dollhouse cutaway）。
// 7 floors x 4 named rooms, drag to orbit, tap a room / classmate sprite,
// lift selector focuses one floor (others dim). Phone-first: low mesh count
// (~250 simple boxes), one 1024 shadow map in 高畫質， none in 慳電模式，
// rAF only while the school is open. Room/floor data lives in school.js
// (window.AcmeSchool.FLOORS) so gameplay logic stays unit-testable there;
// this module only renders and reports taps back through callbacks.
import * as THREE from 'three';
import { GFX_ON, applyRenderer, softSun, tickGfx } from './gfx.js?v=0.21.0';

const FLOOR_H = 2.7, ROOM_W = 4.1, DEPTH = 5.2;
let renderer = null, scene = null, camera = null, container = null;
let opts = null, raf = null, running = false, built = false;
let floorGroups = [], floorMats = [], hitMeshes = [], npcSprites = [];
let curFloor = -1; // -1 = whole building
let yaw = 0.32, pitch = 0.34, dist = 34;
let target = new THREE.Vector3(0, 9, 0), targetGoal = target.clone(), distGoal = 34;
let sun = null, hemi = null, dnState = null, clockT = 0, lastTs = 0;
const raycaster = new THREE.Raycaster();

function mat(color, rough = 0.85) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.02 });
}
function box(parent, mats, x, y, z, w, h, d, color, rough) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, rough));
  m.position.set(x, y, z);
  m.castShadow = GFX_ON; m.receiveShadow = true;
  parent.add(m); if (mats) mats.push(m.material);
  return m;
}
function cyl(parent, mats, x, y, z, r, h, color, seg = 10) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat(color));
  m.position.set(x, y, z);
  m.castShadow = GFX_ON; m.receiveShadow = true;
  parent.add(m); if (mats) mats.push(m.material);
  return m;
}
function labelSprite(text, bg) {
  const c = document.createElement('canvas'); c.width = 320; c.height = 80;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.strokeStyle = '#10234d'; g.lineWidth = 6;
  const r = 34; g.beginPath(); g.roundRect(4, 8, 312, 64, r); g.fill(); g.stroke();
  g.fillStyle = '#10234d'; g.font = '900 34px system-ui, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 160, 42, 296);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set(2.9, 0.72, 1);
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

/* Simple recognisable props per room kind — boxes/cylinders only. */
function props(g, mats, kind, accent) {
  const desk = (x, z, c = 0xc98d4e) => { box(g, mats, x, 0.42, z, 1.15, 0.09, 0.62, c); box(g, mats, x - 0.48, 0.2, z, 0.09, 0.4, 0.55, 0x8a5a2b); box(g, mats, x + 0.48, 0.2, z, 0.09, 0.4, 0.55, 0x8a5a2b); box(g, mats, x, 0.3, z + 0.55, 0.5, 0.6, 0.09, accent); };
  const shelf = (x, z) => { box(g, mats, x, 1.0, z, 1.5, 2.0, 0.34, 0x8a5a2b); [0xe8452c, 0x2b5cc4, 0xffd34d, 0x3f9e4d, 0xff8fab].forEach((c, i) => box(g, mats, x - 0.55 + i * 0.27, 1.45, z + 0.2, 0.2, 0.55, 0.1, c)); [0x5aa7d6, 0xf28c28, 0x7ec850, 0xd62839].forEach((c, i) => box(g, mats, x - 0.42 + i * 0.28, 0.72, z + 0.2, 0.2, 0.5, 0.1, c)); };
  const board = (c = 0x2e6b4f) => box(g, mats, 0, 1.55, -DEPTH / 2 + 0.14, 2.6, 1.15, 0.08, c);
  switch (kind) {
    case 'hall': box(g, mats, 0, 0.22, -1.7, 3.4, 0.44, 1.3, 0xb02a14); box(g, mats, -1.5, 1.5, -2.35, 0.7, 2.2, 0.12, 0xe8452c); box(g, mats, 1.5, 1.5, -2.35, 0.7, 2.2, 0.12, 0xe8452c); [-1.1, 0, 1.1].forEach(x => { box(g, mats, x, 0.3, 0.6, 0.85, 0.6, 0.5, 0x2b5cc4); box(g, mats, x, 0.3, 1.5, 0.85, 0.6, 0.5, 0x2b5cc4); }); break;
    case 'canteen': box(g, mats, 0, 0.55, -1.9, 3.4, 1.1, 0.8, 0xfff3d6); box(g, mats, 0, 1.16, -1.9, 3.5, 0.12, 0.95, 0xf28c28); [-1.2, -0.4, 0.4, 1.2].forEach((x, i) => cyl(g, mats, x, 1.32, -1.9, 0.16, 0.2, [0xffd34d, 0xff8fab, 0x7ec850, 0x5aa7d6][i])); desk(-1, 0.9, 0xf2f2f2); desk(1, 0.9, 0xf2f2f2); break;
    case 'office': desk(-0.9, -0.6); desk(0.9, -0.6); box(g, mats, -0.9, 0.85, -0.75, 0.62, 0.42, 0.06, 0x222831); box(g, mats, 0.9, 0.85, -0.75, 0.62, 0.42, 0.06, 0x222831); shelf(1.45, -2.25); box(g, mats, -1.45, 0.75, -2.2, 0.7, 1.5, 0.5, 0xb9c6dd); break;
    case 'medical': box(g, mats, -0.9, 0.35, -1.2, 1.9, 0.35, 0.95, 0xffffff); box(g, mats, -1.55, 0.62, -1.2, 0.55, 0.18, 0.8, 0xbfe6ff); box(g, mats, 0, 1.7, -2.42, 0.85, 0.85, 0.08, 0xffffff); box(g, mats, 0, 1.7, -2.36, 0.22, 0.62, 0.06, 0xe8452c); box(g, mats, 0, 1.7, -2.36, 0.62, 0.22, 0.06, 0xe8452c); desk(1.1, 0.6, 0xffffff); break;
    case 'class': board(); desk(-1, -0.5); desk(0.15, -0.5); desk(1.3, -0.5); desk(-1, 0.85); desk(0.15, 0.85); desk(1.3, 0.85); box(g, mats, -1.55, 0.45, -1.9, 0.9, 0.9, 0.6, 0x8a5a2b); break;
    case 'staff': desk(-0.95, -0.7); desk(0.95, -0.7); desk(-0.95, 0.75); desk(0.95, 0.75); shelf(-1.5, -2.25); cyl(g, mats, 1.55, 0.5, -2.1, 0.28, 1.0, 0x5aa7d6); break;
    case 'locker': [-1.35, -0.45, 0.45, 1.35].forEach((x, i) => { box(g, mats, x, 1.0, -2.15, 0.8, 2.0, 0.5, [0x5aa7d6, 0xffd34d, 0x7ec850, 0xff8fab][i]); box(g, mats, x, 1.55, -1.88, 0.5, 0.08, 0.04, 0x33415c); }); box(g, mats, 0, 0.25, 0.4, 2.6, 0.14, 0.55, 0xc98d4e); break;
    case 'library': shelf(-1.25, -2.2); shelf(0, -2.2); shelf(1.25, -2.2); desk(-0.8, 0.7, 0x8a5a2b); desk(0.85, 0.7, 0x8a5a2b); cyl(g, mats, -0.8, 0.68, 0.7, 0.14, 0.34, 0xffd34d); cyl(g, mats, 0.85, 0.68, 0.7, 0.14, 0.34, 0xffd34d); break;
    case 'study': board(0xffffff); [-1.25, -0.42, 0.42, 1.25].forEach(x => { box(g, mats, x, 0.75, -0.9, 0.78, 1.5, 0.08, 0xd9c48d); desk(x, -0.35, 0xe8d9b0); }); break;
    case 'computer': [-1.15, 0, 1.15].forEach(x => { desk(x, -1.1, 0x33415c); box(g, mats, x, 0.92, -1.25, 0.72, 0.48, 0.06, 0x7ec8ff); desk(x, 0.55, 0x33415c); box(g, mats, x, 0.92, 0.4, 0.72, 0.48, 0.06, 0x7ec8ff); }); break;
    case 'reading': cyl(g, mats, 0, 0.06, 0.2, 1.35, 0.1, 0xff8fab, 20); box(g, mats, -1.1, 0.4, -0.6, 0.95, 0.8, 0.9, 0xffd34d); box(g, mats, 1.05, 0.4, -0.5, 0.95, 0.8, 0.9, 0x7ec850); box(g, mats, 0, 0.35, 1.15, 1.1, 0.7, 0.85, 0x5aa7d6); shelf(1.45, -2.25); break;
    case 'lab': [-1.05, 0.95].forEach(x => { box(g, mats, x, 0.5, -0.7, 1.7, 1.0, 0.95, 0xe8edf2); box(g, mats, x, 1.04, -0.7, 1.8, 0.09, 1.05, 0x33415c); cyl(g, mats, x - 0.45, 1.3, -0.85, 0.13, 0.42, 0x7ec8ff); cyl(g, mats, x + 0.1, 1.24, -0.55, 0.1, 0.3, 0x7ee787); cyl(g, mats, x + 0.5, 1.36, -0.9, 0.09, 0.54, 0xff8fab); }); board(0x243b2e); break;
    case 'stem': desk(-0.9, -0.6, 0x33415c); desk(0.9, -0.6, 0x33415c); box(g, mats, -0.9, 0.85, -0.6, 0.55, 0.55, 0.55, 0xffd34d); cyl(g, mats, 0.9, 0.85, -0.6, 0.3, 0.6, 0xe8452c); box(g, mats, 0, 0.5, 1.0, 2.2, 0.16, 1.1, 0x2b5cc4); cyl(g, mats, -0.6, 0.75, 1.0, 0.22, 0.35, 0x222831); cyl(g, mats, 0.6, 0.75, 1.0, 0.22, 0.35, 0x222831); break;
    case 'music': box(g, mats, -0.7, 0.55, -1.2, 1.9, 0.75, 1.0, 0x222831); box(g, mats, -0.7, 0.98, -0.78, 1.7, 0.1, 0.34, 0xffffff); box(g, mats, 1.25, 0.7, -1.6, 0.16, 1.4, 0.5, 0xc98d4e); cyl(g, mats, 1.1, 0.45, 0.5, 0.42, 0.55, 0xe8452c, 14); cyl(g, mats, 0.1, 0.4, 0.8, 0.34, 0.45, 0xffd34d, 14); board(0x4a3566); break;
    case 'art': [-1.15, 0, 1.15].forEach((x, i) => { box(g, mats, x, 0.95, -1.5, 0.85, 1.25, 0.07, 0xffffff); box(g, mats, x, 1.05, -1.45, 0.6, 0.75, 0.04, [0xff8fab, 0x7ec8ff, 0xffd34d][i]); box(g, mats, x - 0.3, 0.4, -1.35, 0.09, 0.9, 0.09, 0x8a5a2b); box(g, mats, x + 0.3, 0.4, -1.35, 0.09, 0.9, 0.09, 0x8a5a2b); }); desk(0, 0.8); break;
    case 'dance': box(g, mats, 0, 1.35, -2.42, 3.2, 1.9, 0.08, 0xcfe9ff, 0.25); box(g, mats, 0, 0.95, -2.1, 3.2, 0.09, 0.09, 0xb9c6dd); cyl(g, mats, -1.5, 0.55, 1.2, 0.3, 1.1, 0x222831); cyl(g, mats, 1.5, 0.55, 1.2, 0.3, 1.1, 0x222831); break;
    case 'drama': box(g, mats, 0, 0.2, -1.4, 3.5, 0.4, 1.7, 0x6e2c0c); box(g, mats, -1.6, 1.45, -2.3, 0.65, 2.3, 0.12, 0xb02a14); box(g, mats, 1.6, 1.45, -2.3, 0.65, 2.3, 0.12, 0xb02a14); box(g, mats, 0, 2.42, -2.3, 3.8, 0.4, 0.12, 0xe8452c); cyl(g, mats, 0, 0.75, -1.4, 0.09, 0.7, 0x222831); break;
    case 'gym': box(g, mats, 0, 0.05, 0.1, 3.5, 0.09, 3.6, 0xd9a05b); box(g, mats, 0, 1.95, -2.35, 1.1, 0.75, 0.08, 0xffffff); cyl(g, mats, 0, 1.62, -2.05, 0.3, 0.07, 0xe8452c, 14); { const b = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 10), mat(0xf28c28)); b.position.set(0.9, 0.32, 0.9); b.castShadow = GFX_ON; g.add(b); mats.push(b.material); } break;
    case 'fitness': [-1.15, 0, 1.15].forEach(x => { box(g, mats, x, 0.25, -1.0, 0.75, 0.5, 1.7, 0x33415c); box(g, mats, x, 1.0, -1.75, 0.75, 1.1, 0.18, 0x222831); box(g, mats, x, 1.05, -1.64, 0.55, 0.4, 0.05, 0x7ee787); }); cyl(g, mats, -1.2, 0.35, 1.1, 0.32, 0.7, 0xe8452c); cyl(g, mats, 1.2, 0.35, 1.1, 0.32, 0.7, 0x2b5cc4); break;
    case 'tt': box(g, mats, 0, 0.72, 0, 2.6, 0.1, 1.5, 0x2b5cc4); box(g, mats, 0, 0.92, 0, 0.05, 0.3, 1.5, 0xffffff); [[-1.1, -0.6], [1.1, -0.6], [-1.1, 0.6], [1.1, 0.6]].forEach(p => box(g, mats, p[0], 0.35, p[1], 0.09, 0.7, 0.09, 0x33415c)); cyl(g, mats, -0.8, 0.95, 0.3, 0.17, 0.05, 0xe8452c, 14); cyl(g, mats, 0.8, 0.95, -0.3, 0.17, 0.05, 0x222831, 14); break;
    case 'climb': { const w = box(g, mats, 0, 1.3, -2.2, 3.3, 2.6, 0.25, 0xd9c48d); w.rotation.x = -0.1; [0xe8452c, 0xffd34d, 0x3f9e4d, 0x2b5cc4, 0xff8fab, 0xf28c28].forEach((c, i) => box(g, mats, -1.3 + (i % 3) * 1.25, 0.7 + Math.floor(i / 3) * 1.1, -2.02, 0.34, 0.26, 0.14, c)); box(g, mats, 0, 0.12, -0.9, 3.2, 0.24, 1.6, 0x5aa7d6); } break;
    case 'garden': [-1.2, 0, 1.2].forEach(x => { box(g, mats, x, 0.3, -1.4, 0.95, 0.6, 0.8, 0xb0653a); cyl(g, mats, x, 0.95, -1.4, 0.42, 0.7, 0x3f9e4d, 8); }); box(g, mats, 0, 0.3, 0.9, 2.0, 0.14, 0.55, 0xc98d4e); cyl(g, mats, 1.5, 0.8, 0.9, 0.09, 1.6, 0x8a5a2b); cyl(g, mats, 1.5, 1.75, 0.9, 0.55, 0.12, 0xffd34d, 12); break;
    case 'astro': { const t = cyl(g, mats, 0, 1.05, -0.8, 0.22, 1.7, 0xb9c6dd, 12); t.rotation.z = 0.7; cyl(g, mats, 0, 0.4, -0.8, 0.09, 0.8, 0x33415c); box(g, mats, -1.3, 0.5, 0.8, 0.9, 1.0, 0.7, 0x2b5cc4); box(g, mats, 1.3, 1.5, -2.42, 1.3, 1.1, 0.08, 0x10234d); } break;
    case 'court': box(g, mats, 0, 0.05, 0.1, 3.5, 0.09, 3.6, 0x3f9e4d); box(g, mats, 0, 1.95, -2.35, 1.1, 0.75, 0.08, 0xffffff); cyl(g, mats, 0, 1.62, -2.05, 0.3, 0.07, 0xe8452c, 14); box(g, mats, -1.55, 0.55, 1.3, 0.16, 1.1, 1.6, 0xb9c6dd); break;
    case 'greenhouse': box(g, mats, 0, 1.5, -2.4, 3.4, 2.4, 0.08, 0xbfe6ff, 0.2); [-1.2, 0, 1.2].forEach(x => { box(g, mats, x, 0.35, -1.2, 0.9, 0.7, 0.9, 0x8a5a2b); cyl(g, mats, x, 1.05, -1.2, 0.36, 0.75, 0x57b368, 8); }); desk(0, 0.95, 0xe8d9b0); break;
    default: desk(-0.8, -0.4); desk(0.85, -0.4); board();
  }
}

function buildScene() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x8fc3e8);
  scene.fog = new THREE.Fog(0x8fc3e8, 55, 130);
  camera = new THREE.PerspectiveCamera(45, 1, 0.1, 300);
  hemi = new THREE.HemisphereLight(0xdff2ff, 0x5da84e, 0.95); scene.add(hemi);
  sun = new THREE.DirectionalLight(0xfff2d6, 2.0);
  sun.position.set(18, 30, 22);
  if (GFX_ON) { softSun(sun, { mapSize: 1024 }); sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 24, bottom: -4, near: 4, far: 80 }); }
  scene.add(sun); scene.add(new THREE.AmbientLight(0xffffff, 0.25));

  const W = ROOM_W * 4, H = FLOOR_H * 7;
  // campus ground + path + trees
  const ground = new THREE.Mesh(new THREE.CircleGeometry(46, 36), mat(0x6fbf57));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.32; ground.receiveShadow = true; scene.add(ground);
  const path = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.06, 26), mat(0xe8d9b0));
  path.position.set(0, -0.27, 15); path.receiveShadow = true; scene.add(path);
  [[-12, 6], [12, 6], [-14, -3], [14, -3], [-10, 14], [10, 14]].forEach(p => {
    cyl(scene, null, p[0], 0.7, p[1], 0.22, 1.8, 0x8a5a2b);
    const c = new THREE.Mesh(new THREE.SphereGeometry(1.5, 12, 9), mat(0x3f9e4d));
    c.position.set(p[0], 2.6, p[1]); c.castShadow = GFX_ON; scene.add(c);
  });
  // plinth + roof + sign
  box(scene, null, 0, -0.15, 0, W + 1.2, 0.35, DEPTH + 1.2, 0xd9c48d);
  box(scene, null, 0, H + 0.22, 0, W + 0.9, 0.45, DEPTH + 0.9, 0x2b5cc4);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(11, 1.35),
    new THREE.MeshBasicMaterial({ map: signTexture() }));
  sign.position.set(0, H + 1.15, DEPTH / 2 - 0.4); scene.add(sign);
  box(scene, null, -4.6, H + 0.65, DEPTH / 2 - 0.45, 0.18, 1.1, 0.18, 0x33415c);
  box(scene, null, 4.6, H + 0.65, DEPTH / 2 - 0.45, 0.18, 1.1, 0.18, 0x33415c);
  // flag
  cyl(scene, null, W / 2 - 0.6, H + 1.6, 0, 0.06, 2.6, 0xb9c6dd);
  box(scene, null, W / 2 - 0.05, H + 2.55, 0, 1.1, 0.55, 0.05, 0xe8452c);

  const floors = opts.floors;
  floors.forEach((floor, fi) => {
    const g = new THREE.Group(); g.position.y = fi * FLOOR_H; scene.add(g);
    const mats = [];
    // slab, back wall, side walls
    box(g, mats, 0, 0.02, 0, W + 0.5, 0.22, DEPTH + 0.5, 0xf7ead0);
    box(g, mats, 0, FLOOR_H / 2, -DEPTH / 2 - 0.1, W + 0.5, FLOOR_H, 0.22, 0xf2e2c4);
    box(g, mats, -W / 2 - 0.12, FLOOR_H / 2, 0, 0.24, FLOOR_H, DEPTH + 0.4, 0xe8d3ac);
    box(g, mats, W / 2 + 0.12, FLOOR_H / 2, 0, 0.24, FLOOR_H, DEPTH + 0.4, 0xe8d3ac);
    // front pillars + beam (open dollhouse front)
    for (let i = 0; i <= 4; i++) box(g, mats, -W / 2 + i * ROOM_W, FLOOR_H / 2, DEPTH / 2 + 0.05, 0.3, FLOOR_H, 0.3, 0xffffff);
    box(g, mats, 0, FLOOR_H - 0.14, DEPTH / 2 + 0.05, W + 0.5, 0.3, 0.32, floor.trim);
    // floor number plate
    const plate = labelSprite(floor.label, '#ffd34d');
    plate.scale.set(1.5, 0.42, 1); plate.position.set(-W / 2 - 1.15, FLOOR_H / 2, DEPTH / 2);
    g.add(plate); mats.push(plate.material);
    floor.rooms.forEach((room, ri) => {
      const rg = new THREE.Group();
      rg.position.x = -W / 2 + ROOM_W * (ri + 0.5); g.add(rg);
      // coloured back wall + floor tint + windows
      box(rg, mats, 0, FLOOR_H / 2, -DEPTH / 2 + 0.04, ROOM_W - 0.12, FLOOR_H - 0.2, 0.08, room.color);
      box(rg, mats, 0, 0.16, 0, ROOM_W - 0.12, 0.07, DEPTH - 0.1, room.floorColor || 0xe8d9b0);
      box(rg, mats, -1.25, 1.95, -DEPTH / 2 + 0.1, 0.95, 0.8, 0.05, 0xbfe6ff, 0.25);
      box(rg, mats, 1.25, 1.95, -DEPTH / 2 + 0.1, 0.95, 0.8, 0.05, 0xbfe6ff, 0.25);
      if (ri < 3) box(rg, mats, ROOM_W / 2, FLOOR_H / 2, -0.7, 0.14, FLOOR_H - 0.2, DEPTH - 1.6, 0xffffff);
      props(rg, mats, room.kind, floor.trim);
      const lab = labelSprite(room.icon + ' ' + room.name, '#fff8e6');
      lab.position.set(0, FLOOR_H - 0.48, DEPTH / 2 + 0.25); rg.add(lab); mats.push(lab.material);
      const hit = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W, FLOOR_H, DEPTH),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }));
      hit.position.set(rg.position.x, FLOOR_H / 2, 0);
      hit.userData = { roomId: room.id, floor: fi };
      g.add(hit); hitMeshes.push(hit);
    });
    floorGroups.push(g); floorMats.push(mats);
  });

  // classmates as billboards on their floors (tap = recruit chat, same as 2D)
  const npcFloor = { tangzisen: 0, girl1: 2, boy2: 5, girl2: 4 };
  const loader = new THREE.TextureLoader();
  (opts.classmates || []).forEach((c, i) => {
    const fi = npcFloor[c.id] ?? 0;
    loader.load(c.img, tex => {
      tex.colorSpace = THREE.SRGBColorSpace;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
      sp.scale.set(1.05, 1.55, 1);
      sp.position.set(-5.4 + i * 3.6, fi * FLOOR_H + 1.05, DEPTH / 2 - 0.55);
      sp.userData = { classmateId: c.id, floor: fi, baseY: sp.position.y, phase: i * 1.7 };
      scene.add(sp); npcSprites.push(sp);
      const name = labelSprite(c.name, '#ffffff');
      name.scale.set(1.25, 0.34, 1);
      name.position.set(sp.position.x, sp.position.y + 1.05, sp.position.z);
      name.userData = { classmateId: c.id, floor: fi, baseY: name.position.y, phase: i * 1.7, isName: true };
      scene.add(name); npcSprites.push(name);
    }, undefined, () => {});
  });
  built = true;
  if (dnState) applyDayNight(dnState);
}

function aspectNow() {
  return Math.max(0.4, container.clientWidth / Math.max(1, container.clientHeight));
}
function fitDist(w, h) {
  /* v0.22.1: use the live (portrait-widened) FOV and no extra 12% margin —
     fixed 45deg FOV + fit width 19 + margin left the building tiny at the
     bottom of a phone screen (real.yoking IMG_7665). */
  const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  return Math.max(h / 2 / t, w / 2 / (t * aspectNow())) * 1.02;
}
function setFloor(f) {
  curFloor = f;
  const H = FLOOR_H * 7;
  const portrait = aspectNow() < 0.75;
  if (f < 0) {
    /* Portrait: fit a slightly cropped width so the 7 storeys fill the
       space between the header/tabs/lift row and the bottom chips, shifted
       down a little so it sits below the tabs instead of behind them.
       Only the plinth edges crop; every room label stays on screen. */
    targetGoal.set(0, H / 2 + (portrait ? 0.7 : -0.4), 0);
    distGoal = fitDist(portrait ? 16.5 : 18.6, H + 3.2);
  } else {
    targetGoal.set(0, f * FLOOR_H + FLOOR_H / 2 + (portrait ? 0.4 : 0), 0);
    distGoal = fitDist(portrait ? 16.3 : 18.2, 6.4);
  }
  floorMats.forEach((mats, fi) => {
    const dim = f >= 0 && fi !== f;
    mats.forEach(m => { m.transparent = true; m.opacity = dim ? 0.16 : 1; m.depthWrite = !dim; });
  });
  npcSprites.forEach(sp => { sp.material.opacity = (f < 0 || sp.userData.floor === f) ? 1 : 0.15; });
  return curFloor;
}
function resize() {
  if (!renderer || !container) return;
  const w = container.clientWidth || 1, h = container.clientHeight || 1;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = camera.aspect < 0.65 ? 60 : camera.aspect < 1 ? 52 : 45;
  camera.updateProjectionMatrix();
  setFloor(curFloor);
}
function applyDayNight(t) {
  dnState = t;
  if (!scene || !t) return;
  const sky = new THREE.Color(t.sky[0] / 255, t.sky[1] / 255, t.sky[2] / 255);
  scene.background = sky; scene.fog.color.copy(sky);
  const night = t.stars || 0;
  sun.intensity = 2.0 - night * 1.55;
  hemi.intensity = 0.95 - night * 0.5;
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
  npcSprites.forEach(sp => { sp.position.y = sp.userData.baseY + Math.sin(clockT * 2.4 + sp.userData.phase) * 0.07; });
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
      yaw = THREE.MathUtils.clamp(yaw - dx * 0.005, -0.85, 0.85);
      pitch = THREE.MathUtils.clamp(pitch + dy * 0.004, 0.08, 0.85);
    } else if (pointers.size === 2) {
      const p = [...pointers.values()]; const d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
      if (pinchD > 0) distGoal = THREE.MathUtils.clamp(distGoal * pinchD / Math.max(1, d), 12, 60);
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
    distGoal = THREE.MathUtils.clamp(distGoal * (e.deltaY > 0 ? 1.1 : 0.9), 12, 60);
  }, { passive: false });
}
function tapAt(cx, cy) {
  const r = renderer.domElement.getBoundingClientRect();
  const ndc = new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const npcHit = raycaster.intersectObjects(npcSprites.filter(s => curFloor < 0 || s.userData.floor === curFloor), false)[0];
  if (npcHit && opts.onClassmate) { opts.onClassmate(npcHit.object.userData.classmateId); return; }
  const hits = raycaster.intersectObjects(hitMeshes.filter(h => curFloor < 0 || h.userData.floor === curFloor), false);
  if (hits[0] && opts.onRoom) opts.onRoom(hits[0].object.userData.roomId, hits[0].object.userData.floor);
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
    if (!built) buildScene();
    resize();
    dist = distGoal; target.copy(targetGoal);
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
  floorGroups = []; floorMats = []; hitMeshes = []; npcSprites = [];
}

window.AcmeSchool3D = {
  mount, stop, release, setFloor,
  setDayNight: applyDayNight,
  resize,
  state: () => ({ built, running, floor: curFloor, floors: floorGroups.length,
    rooms: hitMeshes.length, npcs: npcSprites.length,
    meshes: scene ? scene.children.length : 0 }),
};
