// Art files (textures and the sky photo) in assets/. All from Poly Haven (CC0); see assets/CREDITS.md.
import * as THREE from 'three';

const loader = new THREE.TextureLoader();
const cache = new Map(), clones = new Map();

// Low graphics (Xbox, phones): every texture is shrunk to at most LOW_SIZE before it goes to the graphics
// card (a quarter of the memory). Call before anything loads a texture.
export const LOW_SIZE = 512;
let lowTextures = false;
export function setLowTextures(on) { lowTextures = !!on; }
export function isLowTextures() { return lowTextures; }
// a smaller copy of an image (or the image itself if it's already small enough)
export function shrinkImage(img, max = LOW_SIZE) {
  const w = img && (img.width || img.videoWidth), h = img && (img.height || img.videoHeight);
  if (!w || !h || Math.max(w, h) <= max) return img;
  const k = max / Math.max(w, h), cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(h * k));
  cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
  if (img.close) img.close();          // (ImageBitmap: let the full-size one go)
  return cv;
}

// Low graphics: lighten a loaded model (GLTF scene) for the Xbox and phones: drop the detail maps (normal,
// roughness, metalness, AO) and shrink the colour and glow maps to LOW_SIZE (`max` to go smaller still).
// The big Meshy models (lodge 2048 px, snowmobiles 1024 px) were most of the graphics memory on the menu.
export function lightenModel(root, max = LOW_SIZE) {
  if (!lowTextures || !root) return root;
  const seen = new Set(), shrunk = new Map();
  const small = (t) => {
    if (!t || !t.image) return t;
    if (!shrunk.has(t.image)) shrunk.set(t.image, shrinkImage(t.image, max));
    t.image = shrunk.get(t.image); t.needsUpdate = true; return t;
  };
  root.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!m || seen.has(m)) continue; seen.add(m);
      for (const k of ['normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) if (m[k]) { m[k].dispose(); m[k] = null; }
      small(m.map);
      if (m.emissiveMap && m.emissiveMap !== m.map) small(m.emissiveMap);
      m.needsUpdate = true;
    }
  });
  return root;
}

// A tiling texture from assets/textures. Colour images are sRGB; normal / roughness maps are data.
// Each call returns its own texture (so repeats can differ) sharing the one downloaded image.
export function tex(file, { srgb = false, repeat = [1, 1] } = {}) {
  let base = cache.get(file);
  if (!base) {
    base = loader.load(file.includes('/') ? file : 'assets/textures/' + file, (t) => {
      if (!lowTextures) return;
      t.image = shrinkImage(t.image); t.needsUpdate = true;
      for (const c of clones.get(file) || []) c.needsUpdate = true;     // (copies share the image)
    });
    cache.set(file, base);
  }
  const t = base.clone();
  t.source = base.source;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = lowTextures ? 1 : 4;
  if (!clones.has(file)) clones.set(file, []);
  clones.get(file).push(t);
  return t;
}

export const SKY_PHOTO = 'assets/sky/kloofendal_48d_partly_cloudy_puresky_2k.hdr';
export const SKY_PHOTO_SMALL = 'assets/sky/kloofendal_48d_partly_cloudy_puresky_1k.hdr';   // Xbox / low graphics
