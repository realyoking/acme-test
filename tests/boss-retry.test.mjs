// Regression: lose a boss fight, fight again, shoot button must work.
// Stubs THREE + DOM, loads boss3d.js source, simulates fireBtn pointerdown
// + one animation frame per fight. Fight 1 shoots at elapsed=30s, loses,
// restart resets the clock to ~0 (THREE.Clock.start), shoot again at 0.05s.
import fs from 'node:fs';
import vm from 'node:vm';

class Vector3 {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
  clone() { return new Vector3(this.x, this.y, this.z); }
  add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
  sub(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; }
  addScaledVector(v, s) { this.x += v.x * s; this.y += v.y * s; this.z += v.z * s; return this; }
  applyQuaternion() { return this; }
  normalize() { const l = Math.hypot(this.x, this.y, this.z) || 1;
    this.x /= l; this.y /= l; this.z /= l; return this; }
  length() { return Math.hypot(this.x, this.y, this.z); }
  distanceTo(v) { return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z); }
  multiplyScalar(s) { this.x *= s; this.y *= s; this.z *= s; return this; }
  divideScalar(s) { return this.multiplyScalar(1 / s); }
  lerp(v, t) { this.x += (v.x - this.x) * t; this.y += (v.y - this.y) * t;
    this.z += (v.z - this.z) * t; return this; }
  lengthSq() { return this.x * this.x + this.y * this.y + this.z * this.z; }
  applyAxisAngle(axis, angle) { // rotate around Y (only axis boss3d uses)
    const c = Math.cos(angle), sn = Math.sin(angle);
    const x = this.x * c + this.z * sn, z = -this.x * sn + this.z * c;
    this.x = x; this.z = z; return this; }
}
function el() {
  return { style: {}, children: [], clientWidth: 800, clientHeight: 600,
    handlers: {},
    addEventListener(ev, fn) { (this.handlers[ev] ||= []).push(fn); },
    appendChild(c) { this.children.push(c); },
    setPointerCapture() {}, getBoundingClientRect() {
      return { left: 0, top: 0, width: 100, height: 100 }; } };
}
class Fake {
  constructor(...a) {
    this.position = new Vector3();
    this.rotation = { x: 0, y: 0, z: 0, order: '',
      set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
    this.scale = { x: 1, y: 1, z: 1, setScalar(v) { this.x = this.y = this.z = v; },
      set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
    this.material = (a[1] && typeof a[1] === 'object') ? a[1]
      : { color: { set() {} }, opacity: 0 };
    if (!this.material.color) this.material.color = { set() {} };
    this.geometry = { dispose() {} };
    this.children = [{ material: {} }, { material: {} }];
    this.shadow = { mapSize: { set() {} },
      camera: { left: 0, right: 0, top: 0, bottom: 0 } };
    this.domElement = el();
    this.shadowMap = {}; this.quaternion = {};
    this.repeat = { set() {} };
  }
  add() {} remove() {} traverse() {} setSize() {} render() {} dispose() {}
  setPixelRatio() {} updateProjectionMatrix() {}
}
class Clock {
  constructor() { this.elapsedTime = 0; }
  start() { this.elapsedTime = 0; }        // THREE.Clock.start() resets elapsed
  getDelta() { return 0.016; }
}
const THREE = {
  Vector3, Vector2: class { constructor(x, y) { this.x = x; this.y = y; } }, Clock, Scene: Fake, PerspectiveCamera: Fake, WebGLRenderer: Fake,
  HemisphereLight: Fake, DirectionalLight: Fake, PointLight: Fake,
  Mesh: Fake, Group: Fake, BoxGeometry: Fake, PlaneGeometry: Fake,
  CircleGeometry: Fake, RingGeometry: Fake, CylinderGeometry: Fake, ConeGeometry: Fake,
  SphereGeometry: Fake, BufferGeometry: Object.assign(class extends Fake {
    setFromPoints() { return this; } }, {}),
  MeshStandardMaterial: Fake, MeshBasicMaterial: Fake, LineBasicMaterial: Fake,
  Line: Fake, CanvasTexture: Fake, Color: Fake, Fog: Fake,
  PCFSoftShadowMap: 1, ACESFilmicToneMapping: 1, SRGBColorSpace: 'srgb',
  DoubleSide: 2, RepeatWrapping: 1,
  MathUtils: { clamp: (v, a, b) => Math.max(a, Math.min(b, v)) },
  Raycaster: class { set() {} intersectObject() { return []; } intersectObjects() { return []; } },
  TextureLoader: class { async loadAsync() {
    return { image: { width: 100, height: 200 } }; } },
};
THREE.BufferGeometry = class extends Fake { setFromPoints() { return this; } };

const elements = {};
const documentStub = {
  getElementById(id) { return elements[id] ||= el(); },
  createElement() {
    const e = el();
    e.getContext = () => new Proxy({}, { get: () => () => {}, set: () => true });
    return e;
  },
};
let rafCb = null;
const windowStub = { innerWidth: 800, innerHeight: 600, devicePixelRatio: 1,
  handlers: {},
  addEventListener(ev, fn) { (this.handlers[ev] ||= []).push(fn); } };
const gfxStub = { GFX_ON: true,
  applyRenderer(r) { r.setPixelRatio = () => {}; r.shadowMap = {}; },
  softSun(s) { s.shadow = s.shadow || { mapSize: { set() {} }, camera: {} }; },
  groundMaps: () => null, contactShadow: () => new THREE.Group(),
  aoStrip: () => new THREE.Group(), glowSprite: () => new THREE.Group(),
  rimHalo: () => new THREE.Group() };
const sandbox = { THREE, GLTFLoader: class { load() {} }, ...gfxStub,
  document: documentStub, window: windowStub, console, setTimeout, clearTimeout,
  requestAnimationFrame(cb) { rafCb = cb; return 1; },
  cancelAnimationFrame() { rafCb = null; } };
sandbox.globalThis = sandbox;
vm.createContext(sandbox);

let src = fs.readFileSync(new URL('../boss3d.js', import.meta.url), 'utf8');
src = src.replace(/^import .*$/gm, '');
vm.runInContext(src, sandbox);

const B = windowStub.AcmeBoss;
const fire = () => elements.fireBtn.handlers.pointerdown.forEach(f =>
  f({ preventDefault() {}, pointerId: 7, pointerType: 'touch' }));
const release = () => (elements.fireBtn.handlers.pointerup || []).forEach(f =>
  f({ pointerId: 7, pointerType: 'touch' }));
const frame = () => { const cb = rafCb; rafCb = null; if (cb) cb(); };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let lost = 0, won = 0;
const opts = { onLose: () => lost++, onWin: () => won++, onHud: () => {} };

await B.start(opts);
B._test.setElapsed(30);           // long first fight
fire(); frame(); release();
const a1 = B._test.state().ammo;
console.log('fight1 ammo after shoot @30s:', a1);
B._test.endBattle(false);          // lose
await sleep(700);
console.log('onLose calls:', lost, 'state:', B._test.state());

await B.start(opts);               // fight again (clock resets to 0)
B._test.setElapsed(0.05);
fire(); frame(); release();
const s2 = B._test.state();
console.log('fight2 ammo after shoot @0.05s:', s2.ammo, s2);

// win -> restart must also shoot immediately
B._test.endBattle(true);
await sleep(1000);
await B.start(opts);
B._test.setElapsed(0.05);
fire(); frame(); release();
const s3 = B._test.state();
console.log('fight3 (after win) ammo:', s3.ammo, 'onWin:', won);

// v0.22.21 multi-teacher: 2 bosses, kill one -> fight continues, kill both -> win
const wonBeforeMulti = won;
await B.start({ ...opts, bosses: [
  { short: 'Billy', hp: 100, spriteUrl: 'a.webp', ultKind: 'struggle', ultName: 'u1', ultLine: 'l1', lines: ['x'] },
  { short: 'WindSon', hp: 200, spriteUrl: 'b.webp', ultKind: 'tornado', ultName: 'u2', ultLine: 'l2', lines: ['y'] },
]});
const m0 = B._test.state();
B._test.damageBoss(0, 999);
const m1 = B._test.state();
B._test.damageBoss(1, 999);
const m2 = B._test.state();
await sleep(1000);
console.log('multi:', m0.remaining, m0.bosses, '->', m1.remaining, m1.ended, '->', m2.remaining, m2.ended, 'won', won);

let fail = 0;
if (m0.remaining !== 2 || m0.bossHp !== 300) { console.log('FAIL multi start'); fail++; }
if (m1.remaining !== 1 || m1.ended) { console.log('FAIL multi one down continues'); fail++; }
if (m2.remaining !== 0 || !m2.ended || won !== wonBeforeMulti + 1) { console.log('FAIL multi win'); fail++; }
if (wonBeforeMulti !== 1 || s3.ammo !== 11) { console.log('FAIL win->restart shoot'); fail++; }
if (a1 !== 11) { console.log('FAIL fight1 shoot'); fail++; }
if (lost !== 1) { console.log('FAIL onLose'); fail++; }
if (s2.ammo !== 11) { console.log('FAIL fight2 shoot dead (ammo ' + s2.ammo + ')'); fail++; }
if (s2.playerHp !== 150 || s2.ended) // v0.22.12 Billy playerHp { console.log('FAIL fight2 reset'); fail++; }
console.log(fail ? 'REGRESSION FAIL' : 'REGRESSION PASS');
process.exit(fail ? 1 : 0);
