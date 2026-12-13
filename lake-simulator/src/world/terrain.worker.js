// Terrain/vegetation generation off the main thread.
import { createTerrainFunc } from './terrainFunc.js';
import { erode } from './erosion.js';
import { makeNoise, hash2, smoothstep, clamp } from '../core/noise.js';

let T = null;

self.onmessage = (e) => {
  const m = e.data;
  if (m.task === 'init') {
    T = createTerrainFunc(m.seed, m.mountains);
    self.postMessage({ id: m.id, data: null });
  } else if (m.task === 'rows' || m.task === 'mtnrows') {
    if (!T) T = createTerrainFunc(m.seed);
    const f = m.task === 'rows' ? T.height : T.mountainBase;
    const { res, size, j0, j1 } = m;
    const out = new Float32Array((j1 - j0) * res);
    const step = size / (res - 1);
    for (let j = j0; j < j1; j++) {
      const z = -size / 2 + j * step;
      for (let i = 0; i < res; i++) out[(j - j0) * res + i] = f(-size / 2 + i * step, z);
    }
    self.postMessage({ id: m.id, data: out }, [out.buffer]);
  } else if (m.task === 'erode') {
    const h = erode(m.data, m.res, { drops: m.drops, cell: m.size / (m.res - 1), seed: m.seed });
    self.postMessage({ id: m.id, data: h }, [h.buffer]);
  } else if (m.task === 'sdf') {
    const sdf = shoreSDF(m.heights, m.res, m.size, m.outRes);
    self.postMessage({ id: m.id, data: sdf }, [sdf.buffer]);
  } else if (m.task === 'scatter') {
    const r = scatter(m);
    self.postMessage({ id: m.id, data: r }, Object.values(r).map((a) => a.buffer));
  }
};

// 1D squared-distance transform (Felzenszwalb & Huttenlocher).
function edt1d(f, n, d, v, z) {
  let k = 0; v[0] = 0; z[0] = -1e20; z[1] = 1e20;
  for (let q = 1; q < n; q++) {
    let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) { k--; s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
    k++; v[k] = q; z[k] = s; z[k + 1] = 1e20;
  }
  k = 0;
  for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) * (q - v[k]) + f[v[k]]; }
}
function edt2d(mask, n) { // mask: 1 = feature. returns squared distance in texels
  const INF = 1e20, g = new Float64Array(n * n);
  for (let i = 0; i < n * n; i++) g[i] = mask[i] ? 0 : INF;
  const f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  for (let x = 0; x < n; x++) { for (let y = 0; y < n; y++) f[y] = g[y * n + x]; edt1d(f, n, d, v, z); for (let y = 0; y < n; y++) g[y * n + x] = d[y]; }
  for (let y = 0; y < n; y++) { for (let x = 0; x < n; x++) f[x] = g[y * n + x]; edt1d(f, n, d, v, z); for (let x = 0; x < n; x++) g[y * n + x] = d[x]; }
  return g;
}

// Signed distance to the waterline in meters (positive over water), downsampled.
function shoreSDF(h, res, size, outRes) {
  const k = res / outRes;
  const wet = new Uint8Array(outRes * outRes), dry = new Uint8Array(outRes * outRes);
  for (let j = 0; j < outRes; j++) for (let i = 0; i < outRes; i++) {
    const v = h[(j * k) * res + i * k];
    wet[j * outRes + i] = v < 0 ? 1 : 0; dry[j * outRes + i] = v < 0 ? 0 : 1;
  }
  const dW = edt2d(wet, outRes), dD = edt2d(dry, outRes);
  const cell = size / outRes, out = new Float32Array(outRes * outRes);
  for (let i = 0; i < out.length; i++) out[i] = wet[i] ? Math.sqrt(dD[i]) * cell - cell * 0.5 : -(Math.sqrt(dW[i]) * cell - cell * 0.5);
  return out;
}

function sampleH(h, res, size, x, z) {
  const fx = clamp((x / size + 0.5) * (res - 1), 0, res - 1.001), fz = clamp((z / size + 0.5) * (res - 1), 0, res - 1.001);
  const i = fx | 0, j = fz | 0, tx = fx - i, tz = fz - j, o = j * res + i;
  return (h[o] * (1 - tx) + h[o + 1] * tx) * (1 - tz) + (h[o + res] * (1 - tx) + h[o + res + 1] * tx) * tz;
}

// Vegetation and rock placement from height, slope, altitude and clustering noise.
function scatter({ heights, res, size, seed, density }) {
  const N = makeNoise(seed + 7);
  const slopeAt = (x, z) => {
    const e = 4;
    const dx = (sampleH(heights, res, size, x + e, z) - sampleH(heights, res, size, x - e, z)) / (2 * e);
    const dz = (sampleH(heights, res, size, x, z + e) - sampleH(heights, res, size, x, z - e)) / (2 * e);
    return Math.sqrt(dx * dx + dz * dz);
  };
  // Trees: jittered grid.
  const trees = [];
  const sp = 5.5 / Math.sqrt(density);
  const half = size / 2 - 20;
  for (let gz = -half; gz < half; gz += sp) {
    for (let gx = -half; gx < half; gx += sp) {
      const ix = Math.round(gx / sp), iz = Math.round(gz / sp);
      const x = gx + (hash2(ix, iz, 1) - 0.5) * sp * 0.95, z = gz + (hash2(ix, iz, 2) - 0.5) * sp * 0.95;
      const y = sampleH(heights, res, size, x, z);
      if (y < 1.2) continue;
      const slope = slopeAt(x, z);
      const tl = 1000 + 160 * N.fbm(x / 900, z / 900, 3); // tree line
      let d = (1 - smoothstep(tl - 380, tl, y)) * (1 - smoothstep(0.62, 0.95, slope));
      d *= smoothstep(1.2, 4.5, y); // thin out right at the water
      const clump = N.fbm(x / 340, z / 340, 4) * 0.8 + N.fbm(x / 70, z / 70, 3) * 0.45;
      d *= smoothstep(-0.62, -0.12, clump); // meadows and clearings
      if (hash2(ix, iz, 3) > d) continue;
      // species: 0..3 spruce/fir, 4..5 pine, 6..8 broadleaf (birch/alder near the shore, low altitude)
      const broad = (1 - smoothstep(40, 320, y)) * (0.3 + 0.5 * smoothstep(-0.2, 0.4, N.fbm(x / 600 + 9, z / 600, 3)));
      const pine = smoothstep(0.25, 0.6, slope) * 0.5 + smoothstep(500, 900, y) * 0.3;
      const r = hash2(ix, iz, 4);
      let species;
      if (r < broad * 0.6) species = 6 + ((hash2(ix, iz, 5) * 3) | 0);
      else if (r < broad * 0.75 + pine * 0.6) species = 4 + ((hash2(ix, iz, 5) * 2) | 0);
      else species = (hash2(ix, iz, 5) * 4) | 0;
      const altShrink = 1 - 0.45 * smoothstep(tl - 450, tl, y);
      const scale = (0.6 + 0.65 * Math.pow(hash2(ix, iz, 6), 0.8)) * altShrink;
      trees.push(x, y, z, scale, hash2(ix, iz, 7) * Math.PI * 2, species, hash2(ix, iz, 8), Math.min(1, d * 1.15));
    }
  }
  // Rocks: shore boulders, scree below cliffs, scattered forest rocks.
  const rocks = [];
  const rs = 7;
  for (let gz = -half; gz < half; gz += rs) {
    for (let gx = -half; gx < half; gx += rs) {
      const ix = Math.round(gx / rs), iz = Math.round(gz / rs);
      const x = gx + (hash2(ix, iz, 11) - 0.5) * rs, z = gz + (hash2(ix, iz, 12) - 0.5) * rs;
      const y = sampleH(heights, res, size, x, z);
      if (y < -3 || y > 1400) continue;
      const slope = slopeAt(x, z);
      const shore = 1 - smoothstep(0.5, 3.5, Math.abs(y + 0.3));
      const rocky = smoothstep(-0.1, 0.5, N.fbm(x / 260, z / 260, 3));
      let p = shore * (0.06 + 0.7 * rocky * rocky) + smoothstep(0.55, 0.9, slope) * 0.05 + 0.004 * rocky;
      if (hash2(ix, iz, 13) > p) continue;
      const big = shore > 0.3 ? 0.6 + 1.8 * Math.pow(hash2(ix, iz, 14), 2.5) : 0.4 + 2.6 * Math.pow(hash2(ix, iz, 14), 3);
      rocks.push(x, y, z, big, hash2(ix, iz, 15) * Math.PI * 2, (hash2(ix, iz, 16) * 10) | 0, hash2(ix, iz, 17), slope);
    }
  }
  // Reeds and shore plants on gentle, shallow shores.
  const reeds = [];
  const ps = 2.2;
  const lim = 3600;
  for (let gz = -lim; gz < lim; gz += ps) {
    for (let gx = -lim; gx < lim; gx += ps) {
      const ix = Math.round(gx / ps), iz = Math.round(gz / ps);
      const x = gx + (hash2(ix, iz, 21) - 0.5) * ps, z = gz + (hash2(ix, iz, 22) - 0.5) * ps;
      const y = sampleH(heights, res, size, x, z);
      if (y < -1.1 || y > 1.6) continue;
      const slope = slopeAt(x, z);
      if (slope > 0.22) continue;
      const patch = N.fbm(x / 120, z / 120, 3) + 0.3 * N.simplex(x / 25, z / 25);
      const p = smoothstep(0.0, 0.35, patch) * (y < 0.2 ? 0.9 : 0.35);
      if (hash2(ix, iz, 23) > p) continue;
      reeds.push(x, y, z, 0.6 + 0.8 * hash2(ix, iz, 24), hash2(ix, iz, 25) * Math.PI * 2, y < 0.15 ? 0 : 1, hash2(ix, iz, 26), 0);
    }
  }
  return { trees: new Float32Array(trees), rocks: new Float32Array(rocks), reeds: new Float32Array(reeds) };
}
