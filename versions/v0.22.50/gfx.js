// 《補習社帝國》v0.21.0 畫質升級 — shared graphics helpers for the 3D scenes.
// Adapted from the 12-technique Reel (@build.withadnan) to a phone-safe,
// sprite-character game: soft low-sun shadows, fake AO contact decals,
// procedural noise ground, roughness + normal maps, additive glow sprites
// (fake bloom — no EffectComposer), reflective puddles with animated
// caustic shimmer (no river in Acme, no Reflector double-render),
// leaf subsurface + fresnel rim, distance haze, ACES tone mapping.
// 設定 → 畫質 toggle: localStorage acmeGfx = 'off' （慳電模式） strips the
// decals/glow/puddles/haze and restores the plainer pre-v0.21 look.
import * as THREE from 'three';

export const GFX_ON = (() => {
  try { return localStorage.getItem('acmeGfx') !== 'off'; } catch (e) { return true; }
})();

/* ---------- deterministic seeded noise (pure, unit-tested) ---------- */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// Tileable value noise: lattice wraps with the given period so textures repeat.
export function valueNoise(seed, period) {
  const rand = mulberry32(seed);
  const grid = new Float32Array(period * period);
  for (let i = 0; i < grid.length; i++) grid[i] = rand();
  const at = (x, y) => grid[(((y % period) + period) % period) * period
    + (((x % period) + period) % period)];
  const smooth = t => t * t * (3 - 2 * t);
  return function (x, y) { // x,y in [0,1) tile space
    const gx = x * period, gy = y * period;
    const x0 = Math.floor(gx), y0 = Math.floor(gy);
    const fx = smooth(gx - x0), fy = smooth(gy - y0);
    const a = at(x0, y0), b = at(x0 + 1, y0), c = at(x0, y0 + 1), d = at(x0 + 1, y0 + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
}
export function fbm(seed, octaves = 4) {
  const layers = [];
  for (let o = 0; o < octaves; o++) layers.push(valueNoise(seed + o * 101, 4 << o));
  return function (x, y) {
    let sum = 0, amp = 0.55, norm = 0;
    for (const layer of layers) { sum += layer(x, y) * amp; norm += amp; amp *= 0.55; }
    return sum / norm; // ~[0,1]
  };
}
// Height field -> tangent-space normal RGB bytes (wraps, so it tiles).
export function heightToNormal(height, size, strength = 2) {
  const out = new Uint8ClampedArray(size * size * 4);
  const h = (x, y) => height[(((y % size) + size) % size) * size
    + (((x % size) + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (h(x + 1, y) - h(x - 1, y)) * strength;
    const dy = (h(x, y + 1) - h(x, y - 1)) * strength;
    const inv = 1 / Math.hypot(dx, dy, 1);
    const i = (y * size + x) * 4;
    out[i] = (-dx * inv * 0.5 + 0.5) * 255;
    out[i + 1] = (dy * inv * 0.5 + 0.5) * 255;
    out[i + 2] = (inv * 0.5 + 0.5) * 255;
    out[i + 3] = 255;
  }
  return out;
}

/* ---------- renderer / sun ---------- */
export function applyRenderer(renderer, exposure = 1.12, acesAlways = false) {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, GFX_ON ? 2 : 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  if (GFX_ON || acesAlways) {
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = exposure;
  } else {
    renderer.toneMapping = THREE.NoToneMapping;
  }
}
// Low warm sun = long soft shadows (Reel #1). normalBias kills acne on the
// procedural normal-mapped ground without peter-panning the contact line.
export function softSun(sun, { mapSize = 2048, normalBias = 0.05 } = {}) {
  sun.castShadow = true;
  const size = GFX_ON ? mapSize : Math.min(1024, mapSize);
  sun.shadow.mapSize.set(size, size);
  sun.shadow.bias = -0.00035;
  sun.shadow.normalBias = normalBias;
  sun.shadow.radius = 4; // PCFSoft blur radius where supported
  return sun;
}

/* ---------- cached procedural textures (shared: never disposed by plots) ---------- */
const texCache = new Map();
function cachedTex(key, make) {
  if (!texCache.has(key)) {
    const t = make();
    if (t && t.userData) t.userData.gfxShared = true;
    if (t && t.roughnessMap) { t.roughnessMap.userData.gfxShared = true; t.normalMap.userData.gfxShared = true; }
    texCache.set(key, t);
  }
  return texCache.get(key);
}
function canvasTex(size, draw, { srgb = true, repeat = true } = {}) {
  const c = document.createElement('canvas');
  c.width = size; c.height = typeof draw === 'function' && draw.h ? draw.h : size;
  draw(c.getContext('2d'), c.width, c.height);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
function pixelTex(size, fill, { srgb = true } = {}) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  fill(img.data, size);
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
const lerp = (a, b, t) => a + (b - a) * t;
function mix3(c1, c2, t) { return [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)]; }

// Reel #3 + #2: multi-scale noise grass, darker AO mottling in the dips.
export function grassTexture() {
  return cachedTex('grass', () => pixelTex(256, (data, size) => {
    const patch = fbm(1234, 4), grain = fbm(987, 3);
    const deep = [64, 142, 64], mid = [112, 198, 84], dry = [172, 216, 106];
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const p = patch(x / size, y / size), gr = grain(x / size, y / size);
      let col = p < 0.5 ? mix3(deep, mid, p * 2) : mix3(mid, dry, (p - 0.5) * 2);
      const ao = 0.86 + 0.24 * p;              // dips read as ambient occlusion
      const spk = 0.9 + 0.2 * gr;
      const i = (y * size + x) * 4;
      data[i] = col[0] * ao * spk; data[i + 1] = col[1] * ao * spk;
      data[i + 2] = col[2] * ao * spk; data[i + 3] = 255;
    }
  }));
}
// Reel #5 + #6: matched roughness (dark = shiny worn/wet) + normal maps.
export function groundMaps(kind) {
  return cachedTex('maps-' + kind, () => {
    const size = 256;
    const seeds = { road: 41, walk: 77, wood: 123, arena: 55 };
    const seed = seeds[kind] || 41;
    const wear = fbm(seed, 4), bump = fbm(seed + 500, 4);
    const height = new Float32Array(size * size);
    const rough = pixelTex(size, (data) => {
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const w = wear(x / size, y / size), b = bump(x / size, y / size);
        height[y * size + x] = b;
        // worn patches shine (low roughness), gaps stay dull
        const r = kind === 'wood' ? lerp(90, 215, Math.min(1, Math.max(0, (w - 0.25) * 1.6)))
          : lerp(70, 235, Math.min(1, Math.max(0, (w - 0.2) * 1.5)));
        const i = (y * size + x) * 4;
        data[i] = data[i + 1] = data[i + 2] = r; data[i + 3] = 255;
      }
    }, { srgb: false });
    const normal = pixelTex(size, (data) => {
      data.set(heightToNormal(height, size, kind === 'wood' ? 1.1 : 1.7));
    }, { srgb: false });
    return { roughnessMap: rough, normalMap: normal };
  });
}
// Leaf speckle for canopies (Reel #9 subsurface fake lives in the material).
export function leafTexture() {
  return cachedTex('leaf', () => pixelTex(128, (data, size) => {
    const n = fbm(2024, 4), rand = mulberry32(7);
    const dark = [34, 105, 48], lite = [110, 205, 92];
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const v = n(x / size, y / size);
      const col = mix3(dark, lite, Math.min(1, v * 1.25));
      const i = (y * size + x) * 4;
      const spk = 0.88 + rand() * 0.24;
      data[i] = col[0] * spk; data[i + 1] = col[1] * spk; data[i + 2] = col[2] * spk;
      data[i + 3] = 255;
    }
  }));
}
export function leafMaterial(color = 0xffffff) {
  if (!GFX_ON) return new THREE.MeshStandardMaterial({ color: 0x3da35d, roughness: 0.95 });
  const m = new THREE.MeshStandardMaterial({
    color, map: leafTexture(), roughness: 0.9,
    emissive: 0x2e7d32, emissiveIntensity: 0.32, // subsurface translucency fake
  });
  m.onBeforeCompile = (shader) => { // Reel #10 fresnel rim on the canopy edge
    shader.uniforms.uRimColor = { value: new THREE.Color(0xbfff9e) };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float gfxFresnel = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 3.0);
        totalEmissiveRadiance += vec3(0.45, 0.75, 0.35) * gfxFresnel * 0.55;`);
  };
  return m;
}

/* ---------- decals: AO contact shadow, wall-base gradient, glow, halo ---------- */
function radialTex(key, stops) {
  return cachedTex(key, () => canvasTex(128, (g, w, h) => {
    const grad = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    stops.forEach(([o, c]) => grad.addColorStop(o, c));
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
  }, { repeat: false }));
}
const aoMatCache = new Map();
// Reel #2: soft AO blob grounding trees / buildings / furniture.
export function contactShadow(rx, rz = rx, opacity = 0.34) {
  if (!GFX_ON) return new THREE.Group();
  const key = opacity.toFixed(2);
  if (!aoMatCache.has(key)) {
    const m = new THREE.MeshBasicMaterial({
      map: radialTex('ao', [[0, 'rgba(10,24,12,0.85)'], [0.55, 'rgba(10,24,12,0.45)'], [1, 'rgba(10,24,12,0)']]),
      transparent: true, opacity, depthWrite: false,
    });
    m.userData.gfxShared = true;
    aoMatCache.set(key, m);
  }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(rx * 2, rz * 2), aoMatCache.get(key));
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = 1;
  return mesh;
}
// Gradient strip for wall bases / corners (dark at the seam, fading out).
export function aoStrip(w, h, opacity = 0.4) {
  if (!GFX_ON) return new THREE.Group();
  const tex = cachedTex('aostrip', () => canvasTex(64, (g, cw, ch) => {
    const grad = g.createLinearGradient(0, ch, 0, 0);
    grad.addColorStop(0, 'rgba(20,16,8,0.9)');
    grad.addColorStop(1, 'rgba(20,16,8,0)');
    g.fillStyle = grad; g.fillRect(0, 0, cw, ch);
  }, { repeat: false }));
  const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity, depthWrite: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  mesh.renderOrder = 1;
  return mesh;
}
const glowMats = [];
let nightFactor = 0;
// Reel #7 fake bloom: additive radial glow sprite, only on bright lights.
export function glowSprite(color, scale, opacity = 0.5) {
  if (!GFX_ON) return new THREE.Group();
  const tex = radialTex('glow', [[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,0.55)'],
    [0.6, 'rgba(255,255,255,0.16)'], [1, 'rgba(255,255,255,0)']]);
  const m = new THREE.SpriteMaterial({
    map: tex, color, transparent: true, opacity,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  m.userData.baseOpacity = opacity;
  glowMats.push(m);
  const sp = new THREE.Sprite(m);
  sp.scale.set(scale, scale, 1);
  sp.renderOrder = 5;
  return sp;
}
// Glow gets stronger after dark (driven by the existing day/night state).
export function setGlowNight(f) {
  nightFactor = Math.min(1, Math.max(0, f || 0));
  glowMats.forEach(m => { m.opacity = m.userData.baseOpacity * (0.55 + nightFactor * 1.15); });
}
// Reel #10 on sprite heroes: warm rim halo plane/sprite behind the character.
export function rimHalo(color, w, h, opacity = 0.55) {
  if (!GFX_ON) return new THREE.Group();
  const tex = radialTex('halo', [[0, 'rgba(255,255,255,0)'], [0.52, 'rgba(255,255,255,0.10)'],
    [0.74, 'rgba(255,255,255,0.85)'], [0.9, 'rgba(255,255,255,0.25)'], [1, 'rgba(255,255,255,0)']]);
  const m = new THREE.MeshBasicMaterial({
    map: tex, color, transparent: true, opacity,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  mesh.renderOrder = 2;
  return mesh;
}
export function rimHaloSprite(color, scale, opacity = 0.5) {
  if (!GFX_ON) return new THREE.Group();
  const tex = radialTex('halo', [[0, 'rgba(255,255,255,0)'], [0.52, 'rgba(255,255,255,0.10)'],
    [0.74, 'rgba(255,255,255,0.85)'], [0.9, 'rgba(255,255,255,0.25)'], [1, 'rgba(255,255,255,0)']]);
  const m = new THREE.SpriteMaterial({
    map: tex, color, transparent: true, opacity,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const sp = new THREE.Sprite(m);
  sp.scale.set(scale, scale, 1);
  sp.renderOrder = 2;
  return sp;
}

/* ---------- puddles: planar-reflection + caustics adaptation (Reel #4 + #8) ---------- */
const causticMats = [];
export function causticTexture() {
  return cachedTex('caustic', () => pixelTex(256, (data, size) => {
    const a = fbm(31337, 3), b = fbm(4242, 3);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const v = Math.abs(a(x / size, y / size) - b(x / size, y / size));
      const line = Math.pow(Math.max(0, 1 - v * 5.5), 3); // bright web lines
      const i = (y * size + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = line * 255; data[i + 3] = 255;
    }
  }, { srgb: false }));
}
function puddleTexture() {
  return cachedTex('puddle', () => canvasTex(256, (g, w, h) => {
    // sky-gradient reflection with soft building streaks (fake planar reflection)
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#bfe6ff'); grad.addColorStop(0.55, '#7ec3ee');
    grad.addColorStop(1, '#4d8fc4');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    const rand = mulberry32(99);
    for (let i = 0; i < 26; i++) { // reflected skyline smears
      g.fillStyle = `rgba(${70 + rand() * 50},${110 + rand() * 50},${150 + rand() * 50},${0.05 + rand() * 0.08})`;
      const x = rand() * w;
      g.fillRect(x, rand() * h * 0.4, 6 + rand() * 16, h * (0.35 + rand() * 0.5));
    }
    g.fillStyle = 'rgba(255,244,200,0.5)'; // sun glint
    g.beginPath(); g.ellipse(w * 0.72, h * 0.3, 34, 13, 0, 0, 7); g.fill();
    // feathered edge so it melts into the asphalt
    const mask = g.createRadialGradient(128, 128, 70, 128, 128, 128);
    mask.addColorStop(0, 'rgba(0,0,0,0)'); mask.addColorStop(1, 'rgba(0,0,0,1)');
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = mask; g.fillRect(0, 0, w, h);
  }, { repeat: false }));
}
export function puddle(w, d, opacity = 0.5) {
  if (!GFX_ON) return new THREE.Group();
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.PlaneGeometry(w, d),
    new THREE.MeshBasicMaterial({ // unlit: a puddle mirrors the bright sky
      map: puddleTexture(), transparent: true, opacity, depthWrite: false,
    }));
  base.rotation.x = -Math.PI / 2; base.renderOrder = 2;
  g.add(base);
  const cm = new THREE.MeshBasicMaterial({
    map: causticTexture().clone(), transparent: true, opacity: 0.16,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  cm.map.wrapS = cm.map.wrapT = THREE.RepeatWrapping;
  cm.map.repeat.set(2, 2);
  cm.map.needsUpdate = true;
  causticMats.push(cm);
  const shimmer = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.94, d * 0.94), cm);
  shimmer.rotation.x = -Math.PI / 2; shimmer.position.y = 0.006; shimmer.renderOrder = 3;
  g.add(shimmer);
  return g;
}
// Animated caustic shimmer (window light patch reuses this texture too).
export function causticPatch(w, d, opacity = 0.3, color = 0xfff2c4) {
  if (!GFX_ON) return new THREE.Group();
  const cm = new THREE.MeshBasicMaterial({
    map: causticTexture().clone(), color, transparent: true, opacity,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  cm.map.wrapS = cm.map.wrapT = THREE.RepeatWrapping;
  cm.map.needsUpdate = true;
  causticMats.push(cm);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), cm);
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = 3;
  return mesh;
}
export function tickGfx(time) {
  if (!GFX_ON) return;
  causticMats.forEach((m, i) => {
    m.map.offset.set((time * 0.014 * (1 + i * 0.13)) % 1, (time * 0.009) % 1);
  });
}

/* ---------- distance haze (Reel #11 volumetric fog fake) ---------- */
export function hazePlane(w, h, color = 0xdff2ff, opacity = 0.16) {
  if (!GFX_ON) return new THREE.Group();
  const tex = cachedTex('haze', () => canvasTex(64, (g, cw, ch) => {
    const grad = g.createLinearGradient(0, ch, 0, 0);
    grad.addColorStop(0, 'rgba(255,255,255,0.95)');
    grad.addColorStop(0.55, 'rgba(255,255,255,0.45)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad; g.fillRect(0, 0, cw, ch);
  }, { repeat: false }));
  const m = new THREE.MeshBasicMaterial({
    map: tex, color, transparent: true, opacity, depthWrite: false, fog: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  mesh.renderOrder = 4;
  return mesh;
}
