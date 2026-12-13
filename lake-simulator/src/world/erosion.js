import { mulberry32 } from '../core/noise.js';

// Droplet hydraulic erosion on a square grid (heights in meters, unit = 1 cell).
// Carves gullies and valleys, deposits sediment in valley floors.
export function erode(h, n, { drops = 150000, seed = 1, cell = 64, maxSteps = 60, radius = 3 } = {}) {
  const S = 1 / cell; // meters -> cells, so gradients are slopes
  for (let i = 0; i < h.length; i++) h[i] *= S;
  const rnd = mulberry32(seed);
  const inertia = 0.06, capacityK = 5, minCap = 0.01, depositK = 0.25, erodeK = 0.35, evap = 0.018, gravity = 4;

  // brush weights
  const offs = [], wts = [];
  let wsum = 0;
  for (let y = -radius; y <= radius; y++) for (let x = -radius; x <= radius; x++) {
    const d = Math.hypot(x, y);
    if (d <= radius) { offs.push(x, y); const w = 1 - d / radius; wts.push(w); wsum += w; }
  }
  for (let i = 0; i < wts.length; i++) wts[i] /= wsum;

  const hg = (px, py, out) => {
    const ix = px | 0, iy = py | 0, fx = px - ix, fy = py - iy, o = iy * n + ix;
    const a = h[o], b = h[o + 1], c = h[o + n], d = h[o + n + 1];
    out[0] = a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy;
    out[1] = (b - a) * (1 - fy) + (d - c) * fy;
    out[2] = (c - a) * (1 - fx) + (d - b) * fx;
  };
  const q = new Float64Array(3);
  for (let k = 0; k < drops; k++) {
    let px = rnd() * (n - 3) + 1, py = rnd() * (n - 3) + 1;
    let dx = 0, dy = 0, speed = 1, water = 1, sed = 0;
    for (let s = 0; s < maxSteps; s++) {
      const ix = px | 0, iy = py | 0, fx = px - ix, fy = py - iy, o = iy * n + ix;
      hg(px, py, q);
      const hOld = q[0];
      dx = dx * inertia - q[1] * (1 - inertia);
      dy = dy * inertia - q[2] * (1 - inertia);
      const len = Math.hypot(dx, dy);
      if (len < 1e-9) break;
      dx /= len; dy /= len;
      px += dx; py += dy;
      if (px < 1 || py < 1 || px > n - 2 || py > n - 2) break;
      hg(px, py, q);
      const dh = q[0] - hOld;
      const cap = Math.max(-dh * speed * water * capacityK, minCap);
      if (sed > cap || dh > 0) {
        const amt = dh > 0 ? Math.min(dh, sed) : (sed - cap) * depositK;
        sed -= amt;
        h[o] += amt * (1 - fx) * (1 - fy); h[o + 1] += amt * fx * (1 - fy);
        h[o + n] += amt * (1 - fx) * fy; h[o + n + 1] += amt * fx * fy;
      } else {
        const amt = Math.min((cap - sed) * erodeK, -dh);
        for (let b = 0; b < wts.length; b++) {
          const bx = ix + offs[2 * b], by = iy + offs[2 * b + 1];
          if (bx < 0 || by < 0 || bx >= n || by >= n) continue;
          const j = by * n + bx, e = amt * wts[b];
          const take = h[j] < e ? h[j] : e;
          h[j] -= take; sed += take;
        }
      }
      speed = Math.sqrt(Math.max(0, speed * speed + dh * gravity));
      water *= 1 - evap;
    }
  }
  for (let i = 0; i < h.length; i++) h[i] *= cell;
  return h;
}

// Catmull-Rom bicubic sample of a grid covering [-size/2, size/2]^2.
export function bicubic(h, n, size, x, z) {
  const fx = Math.min(n - 2.001, Math.max(1, (x / size + 0.5) * (n - 1)));
  const fz = Math.min(n - 2.001, Math.max(1, (z / size + 0.5) * (n - 1)));
  const ix = fx | 0, iz = fz | 0, tx = fx - ix, tz = fz - iz;
  const cr = (p0, p1, p2, p3, t) => p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
  const row = (j) => {
    const o = Math.min(n - 1, Math.max(0, j)) * n;
    return cr(h[o + Math.max(0, ix - 1)], h[o + ix], h[o + ix + 1], h[o + Math.min(n - 1, ix + 2)], tx);
  };
  return cr(row(iz - 1), row(iz), row(iz + 1), row(iz + 2), tz);
}
