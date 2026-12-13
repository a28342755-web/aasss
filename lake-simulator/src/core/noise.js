// Fast seeded 2D noise for terrain generation and placement (CPU side, worker safe).

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeNoise(seed) {
  const rnd = mulberry32(seed);
  const perm = new Uint8Array(512);
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) {
    const j = (rnd() * (i + 1)) | 0;
    const t = p[i]; p[i] = p[j]; p[j] = t;
  }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const val = new Float32Array(256);
  for (let i = 0; i < 256; i++) val[i] = rnd() * 2 - 1;
  const gx = new Float32Array(256), gy = new Float32Array(256);
  for (let i = 0; i < 256; i++) { const a = rnd() * Math.PI * 2; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }

  const F2 = 0.5 * (Math.sqrt(3) - 1), G2 = (3 - Math.sqrt(3)) / 6;

  // 2D simplex noise, range ~[-1, 1]
  function simplex(x, y) {
    const s = (x + y) * F2;
    const i = Math.floor(x + s), j = Math.floor(y + s);
    const t = (i + j) * G2;
    const x0 = x - (i - t), y0 = y - (j - t);
    const i1 = x0 > y0 ? 1 : 0, j1 = 1 - i1;
    const x1 = x0 - i1 + G2, y1 = y0 - j1 + G2;
    const x2 = x0 - 1 + 2 * G2, y2 = y0 - 1 + 2 * G2;
    const ii = i & 255, jj = j & 255;
    let n = 0;
    let t0 = 0.5 - x0 * x0 - y0 * y0;
    if (t0 > 0) { const g = perm[ii + perm[jj]]; t0 *= t0; n += t0 * t0 * (gx[g] * x0 + gy[g] * y0); }
    let t1 = 0.5 - x1 * x1 - y1 * y1;
    if (t1 > 0) { const g = perm[ii + i1 + perm[jj + j1]]; t1 *= t1; n += t1 * t1 * (gx[g] * x1 + gy[g] * y1); }
    let t2 = 0.5 - x2 * x2 - y2 * y2;
    if (t2 > 0) { const g = perm[ii + 1 + perm[jj + 1]]; t2 *= t2; n += t2 * t2 * (gx[g] * x2 + gy[g] * y2); }
    return 70 * n;
  }

  // Value noise with analytic derivatives (value, d/dx, d/dy) written into out[0..2].
  function noised(x, y, out) {
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = x - ix, fy = y - iy;
    const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10), uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const dux = 30 * fx * fx * (fx * (fx - 2) + 1), duy = 30 * fy * fy * (fy * (fy - 2) + 1);
    const xi = ix & 255, yi = iy & 255;
    const a = val[perm[xi + perm[yi]]], b = val[perm[xi + 1 + perm[yi]]];
    const c = val[perm[xi + perm[yi + 1]]], d = val[perm[xi + 1 + perm[yi + 1]]];
    const k1 = b - a, k2 = c - a, k4 = a - b - c + d;
    out[0] = a + k1 * ux + k2 * uy + k4 * ux * uy;
    out[1] = dux * (k1 + k4 * uy);
    out[2] = duy * (k2 + k4 * ux);
  }

  function fbm(x, y, oct = 5, lac = 2.03, gain = 0.5) {
    let a = 1, f = 1, s = 0, n = 0;
    for (let o = 0; o < oct; o++) { s += a * simplex(x * f + o * 17.3, y * f - o * 9.1); n += a; a *= gain; f *= lac; }
    return s / n;
  }

  // Ridged multifractal: sharp crests with weighted octaves (alpine ridges).
  function ridged(x, y, oct = 8) {
    let s = 0, f = 1, a = 0.5, w = 1, norm = 0;
    for (let o = 0; o < oct; o++) {
      let n = 1 - Math.abs(simplex(x * f + o * 3.7, y * f + o * 5.3));
      n *= n;
      n *= w;
      w = Math.min(1, Math.max(0, n * 2));
      s += n * a; norm += a;
      f *= 2.07; a *= 0.52;
    }
    return s / norm;
  }

  // Derivative-damped fbm: steep areas receive less high-frequency detail, which reads like erosion.
  const nd = new Float32Array(3);
  function eroded(x, y, oct = 9) {
    let s = 0, a = 1, dx = 0, dy = 0, norm = 0;
    let px = x, py = y;
    for (let o = 0; o < oct; o++) {
      noised(px, py, nd);
      dx += nd[1]; dy += nd[2];
      s += a * nd[0] / (1 + dx * dx + dy * dy);
      norm += a;
      a *= 0.5;
      const nx = 1.6 * px - 1.2 * py, ny = 1.2 * px + 1.6 * py; // rotate + scale 2x
      px = nx + 31.7; py = ny - 11.3;
    }
    return s / norm;
  }

  return { simplex, noised, fbm, ridged, eroded };
}

// Hash in [0,1) from two ints, used for deterministic per-cell jitter.
export function hash2(x, y, seed = 0) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
