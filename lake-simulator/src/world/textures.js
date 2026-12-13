import * as THREE from 'three/webgpu';
import { hash2 } from '../core/noise.js';

// Terrain material layers (Poly Haven CC0 scans), order = array layer index.
export const TERRAIN_LAYERS = ['rock', 'rock2', 'scree', 'forest', 'grass', 'pebbles', 'mud', 'sand', 'snow'];

async function decode(url, size) {
  const blob = await (await fetch(url)).blob();
  const bmp = await createImageBitmap(blob, { resizeWidth: size, resizeHeight: size, resizeQuality: 'high', colorSpaceConversion: 'none' });
  const c = new OffscreenCanvas(size, size);
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(bmp, 0, 0);
  bmp.close();
  return g.getImageData(0, 0, size, size).data;
}

// Packs images into one DataArrayTexture (rows flipped so v=0 is the image bottom, matching GL normal maps).
export async function loadTextureArray(urls, { srgb = false, size = 1024, onLoad } = {}) {
  const data = new Uint8Array(size * size * 4 * urls.length);
  const row = size * 4;
  await Promise.all(urls.map(async (u, layer) => {
    const px = await decode(u, size);
    const base = layer * size * row;
    for (let y = 0; y < size; y++) data.set(px.subarray((size - 1 - y) * row, (size - y) * row), base + y * row);
    onLoad?.();
  }));
  const tex = new THREE.DataArrayTexture(data, size, size, urls.length);
  tex.format = THREE.RGBAFormat;
  tex.type = THREE.UnsignedByteType;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export async function loadTexture(url, { srgb = false, size = 1024 } = {}) {
  const t = await loadTextureArray([url], { srgb, size });
  const tex = new THREE.DataTexture(t.image.data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.colorSpace = t.colorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Periodic value noise so the baked textures tile seamlessly.
function pnoise(x, y, period, seed) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const m = (v) => ((v % period) + period) % period;
  const a = hash2(m(ix), m(iy), seed), b = hash2(m(ix + 1), m(iy), seed);
  const c = hash2(m(ix), m(iy + 1), seed), d = hash2(m(ix + 1), m(iy + 1), seed);
  return (a + (b - a) * ux) * (1 - uy) + (c + (d - c) * ux) * uy;
}
function pfbm(u, v, base, oct, seed) {
  let s = 0, a = 0.5, n = 0, p = base;
  for (let o = 0; o < oct; o++) { s += a * pnoise(u * p, v * p, p, seed + o * 13); n += a; a *= 0.5; p *= 2; }
  return s / n;
}
function pworley(u, v, cells, seed) {
  const x = u * cells, y = v * cells, ix = Math.floor(x), iy = Math.floor(y);
  let d1 = 9, d2 = 9;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = ix + i, cy = iy + j, wx = ((cx % cells) + cells) % cells, wy = ((cy % cells) + cells) % cells;
    const px = cx + hash2(wx, wy, seed), py = cy + hash2(wx, wy, seed + 1);
    const d = Math.hypot(px - x, py - y);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
  }
  return [d1, d2];
}

// RGBA: R,G = low/mid fbm, B = cellular edges, A = fine fbm. Tileable.
export function makeNoiseTexture(size = 512) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, o = (y * size + x) * 4;
    data[o] = pfbm(u, v, 4, 6, 1) * 255;
    data[o + 1] = pfbm(u, v, 8, 5, 50) * 255;
    const [d1, d2] = pworley(u, v, 16, 99);
    data[o + 2] = Math.min(1, (d2 - d1) * 1.6) * 255;
    data[o + 3] = pfbm(u, v, 32, 4, 200) * 255;
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

export function floatTexture(data, w, h, { filter = false, half = false } = {}) {
  let arr = data, type = THREE.FloatType;
  if (half) { arr = new Uint16Array(data.length); for (let i = 0; i < data.length; i++) arr[i] = THREE.DataUtils.toHalfFloat(data[i]); type = THREE.HalfFloatType; }
  const tex = new THREE.DataTexture(arr, w, h, THREE.RedFormat, type);
  tex.minFilter = tex.magFilter = filter ? THREE.LinearFilter : THREE.NearestFilter;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

// Encodes heightfield normals (xz slope) plus an extra channel into a filterable RGBA8 texture.
export function normalTexture(h, res, size, extra = null) {
  const data = new Uint8Array(res * res * 4), cell = size / (res - 1);
  for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) {
    const l = h[j * res + Math.max(0, i - 1)], r = h[j * res + Math.min(res - 1, i + 1)];
    const d = h[Math.max(0, j - 1) * res + i], u = h[Math.min(res - 1, j + 1) * res + i];
    let nx = (l - r) / (2 * cell), nz = (d - u) / (2 * cell), ny = 1;
    const inv = 1 / Math.hypot(nx, ny, nz);
    const o = (j * res + i) * 4;
    data[o] = (nx * inv * 0.5 + 0.5) * 255; data[o + 1] = (ny * inv * 0.5 + 0.5) * 255; data[o + 2] = (nz * inv * 0.5 + 0.5) * 255;
    data[o + 3] = extra ? extra[j * res + i] : 255;
  }
  const tex = new THREE.DataTexture(data, res, res, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}
