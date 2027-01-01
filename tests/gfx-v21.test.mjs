// v0.21.0 gfx pure helpers: seeded noise determinism + tiling + normal map
import fs from 'node:fs';
import assert from 'node:assert';

const src = fs.readFileSync(new URL('../gfx.js', import.meta.url), 'utf8');
const pure = src.split('---------- */')[1]
  .split('/* ---------- renderer')[0]
  .replace(/export function/g, 'function');
const { mulberry32, valueNoise, fbm, heightToNormal } =
  new Function(pure + '; return { mulberry32, valueNoise, fbm, heightToNormal };')();

// seeded RNG is deterministic and in [0,1)
const r1 = mulberry32(42), r2 = mulberry32(42);
for (let i = 0; i < 100; i++) {
  const v = r1();
  assert.strictEqual(v, r2());
  assert.ok(v >= 0 && v < 1);
}
assert.notStrictEqual(mulberry32(1)(), mulberry32(2)());

// value noise tiles seamlessly (x=0 matches x=1, y=0 matches y=1)
const vn = valueNoise(7, 8);
for (const t of [0, 0.13, 0.5, 0.97]) {
  assert.ok(Math.abs(vn(0, t) - vn(1, t)) < 1e-9, 'tile x');
  assert.ok(Math.abs(vn(t, 0) - vn(t, 1)) < 1e-9, 'tile y');
}

// fbm stays in range and is deterministic
const f1 = fbm(1234, 4), f2 = fbm(1234, 4);
for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
  const v = f1(x / 16, y / 16);
  assert.strictEqual(v, f2(x / 16, y / 16));
  assert.ok(v >= 0 && v <= 1, 'fbm range ' + v);
}

// flat height -> neutral normal (128,128,255); slope tilts x
const flat = heightToNormal(new Float32Array(64).fill(0.5), 8, 2);
assert.deepStrictEqual([...flat.slice(0, 4)], [128, 128, 255, 255]);
const slope = new Float32Array(64);
for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) slope[y * 8 + x] = x / 8;
const n = heightToNormal(slope, 8, 2);
assert.ok(n[4 * 4] < 128, 'rising height tilts normal -x'); // x=4, away from wrap seam
assert.ok(n[4 * 4 + 2] < 255 && n[4 * 4 + 2] > 128, 'z stays dominant');

// settings toggle + version wiring present in index.html
const index = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
assert.ok(index.includes('id="gfxToggle"') && index.includes('高畫質') && index.includes('慳電模式'));
assert.ok(index.includes('v0.22.12'));
for (const f of ['tycoon3d.js', 'street.js', 'boss3d.js']) {
  const scene = fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
  assert.ok(scene.includes("from './gfx.js?v=0.21.0'"), f + ' imports gfx');
}

console.log('gfx-v21: all ok');
