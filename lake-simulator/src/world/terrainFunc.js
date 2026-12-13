import { makeNoise, smoothstep, lerp } from '../core/noise.js';
import { bicubic } from './erosion.js';

// The lake: overlapping warped ellipses (basin, fjord arm, bays) plus a narrow channel to an upper lake.
const BLOBS = [
  { cx: 0, cz: 0, rx: 3000, rz: 1650, rot: 0.35 },
  { cx: -2350, cz: -1650, rx: 1450, rz: 480, rot: 0.92 },
  { cx: 2150, cz: 1250, rx: 950, rz: 600, rot: -0.3 },
  { cx: -2600, cz: 620, rx: 820, rz: 430, rot: 0.5 },
  { cx: 850, cz: -1650, rx: 760, rz: 360, rot: -0.55 },
  { cx: 3350, cz: -2350, rx: 520, rz: 420, rot: 0.1 },
];
const CHANNEL = { ax: 2300, az: -900, bx: 3120, bz: -2120, w: 42 };
const ISLANDS = [
  { x: 650, z: 380, r: 190, h: 30 },
  { x: -1150, z: -330, r: 95, h: 15 },
  { x: 1520, z: 860, r: 60, h: 7 },
  { x: -2380, z: -1560, r: 80, h: 21 },
  { x: -380, z: 880, r: 36, h: 4 },
  { x: 2350, z: 1420, r: 45, h: 9 },
];
// Valleys that cut the mountain ring so distant ranges show through (direction from lake centre).
const VALLEYS = [
  { dx: 0.86, dz: 0.5, w: 900 },
  { dx: -0.62, dz: -0.78, w: 650 },
  { dx: -0.95, dz: 0.3, w: 520 },
];

// Grid on which the mountain field is generated and hydraulically eroded.
export const MOUNTAIN_GRID = { res: 512, size: 32768 };

function ellipseSD(x, z, b) {
  const c = Math.cos(b.rot), s = Math.sin(b.rot);
  const px = x - b.cx, pz = z - b.cz;
  const qx = c * px + s * pz, qz = -s * px + c * pz;
  const k0 = Math.hypot(qx / b.rx, qz / b.rz);
  const k1 = Math.hypot(qx / (b.rx * b.rx), qz / (b.rz * b.rz));
  if (k1 < 1e-9) return -Math.min(b.rx, b.rz);
  return (k0 * (k0 - 1)) / k1; // negative inside
}

function smax(a, b, k) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.max(a, b) + h * h * k * 0.25;
}

export function createTerrainFunc(seed, mountains = null) {
  const N = makeNoise(seed);
  const N2 = makeNoise(seed + 101);

  // Signed distance-ish to the shore in meters, positive inside the lake.
  function lakeField(x, z) {
    const wx = x + 280 * N.fbm(x / 2100, z / 2100, 4);
    const wz = z + 280 * N.fbm(x / 2100 + 19.1, z / 2100 - 7.7, 4);
    let d = -1e9;
    for (const b of BLOBS) d = smax(d, -ellipseSD(wx, wz, b), 260);
    const abx = CHANNEL.bx - CHANNEL.ax, abz = CHANNEL.bz - CHANNEL.az;
    const t = Math.min(1, Math.max(0, ((wx - CHANNEL.ax) * abx + (wz - CHANNEL.az) * abz) / (abx * abx + abz * abz)));
    const cx = CHANNEL.ax + abx * t - wx, cz = CHANNEL.az + abz * t - wz;
    const dc = CHANNEL.w * (1 + 0.35 * N.simplex(x / 160, z / 160)) - Math.hypot(cx, cz);
    d = Math.max(d, dc);
    d += 70 * N.fbm(x / 520, z / 520, 4) + 16 * N.simplex(x / 110, z / 110);
    return d;
  }

  const shoreSlope = (x, z) => lerp(0.035, 0.95, smoothstep(-0.2, 0.5, N2.fbm(x / 1700 + 7.3, z / 1700 - 3.1, 3)));

  // Hills + mountain ranges before erosion (meters above the shore rise).
  function mountainBase(x, z) {
    const dist = Math.max(0, -lakeField(x, z));
    const s = shoreSlope(x, z);
    const hills = (0.5 + 0.5 * N.fbm(x / 900, z / 900, 5)) * 200 * smoothstep(20, 700, dist);
    // trough walls: steep shores get mountains within a few hundred meters, gentle ones further back
    let amp = 2400 * smoothstep(0, 420 + 1800 * (1 - s), dist);
    amp *= 0.5 + 0.5 * smoothstep(-0.45, 0.5, N2.fbm(x / 9000, z / 9000, 3)); // massifs vs. lower ranges
    for (const v of VALLEYS) {
      const along = x * v.dx + z * v.dz;
      if (along > 0) {
        const across = Math.abs(-x * v.dz + z * v.dx + 400 * N.fbm(along / 2500, 3.3, 2));
        amp *= lerp(0.25, 1, smoothstep(v.w * 0.5, v.w * 2.4, across));
      }
    }
    const wx = x + 1400 * N.fbm(x / 6500 + 3, z / 6500, 3);
    const wz = z + 1400 * N.fbm(x / 6500, z / 6500 + 8, 3);
    // ranges run parallel to the lake's long axis (glacial trough): stretch the big ridges along it
    const u = 0.94 * wx + 0.343 * wz, v = -0.343 * wx + 0.94 * wz;
    const r1 = N.ridged(u / 12000, v / 5200, 5);
    const r2 = N2.ridged(wx / 2600 + 11, wz / 2600 - 4, 6);
    return hills + amp * (0.58 * r1 + 0.42 * r2 * Math.sqrt(r1));
  }

  function height(x, z) {
    const d = lakeField(x, z);
    const s = shoreSlope(x, z);
    let h;
    if (d > 0) {
      const maxDepth = 85 + 45 * N2.fbm(x / 2600, z / 2600, 3);
      h = -maxDepth * (1 - Math.exp(-s * d / maxDepth));
      h += smoothstep(0, 140, d) * (2.5 * N.fbm(x / 160, z / 160, 4) + 6 * N2.fbm(x / 900, z / 900, 3));
    } else {
      const dist = -d;
      const H0 = 30 + 45 * (0.5 + 0.5 * N2.fbm(x / 1300, z / 1300, 3));
      const rise = H0 * (1 - Math.exp(-s * dist / H0));
      const mtn = mountains ? Math.max(0, bicubic(mountains.data, mountains.res, mountains.size, x, z)) : mountainBase(x, z);
      // fine relief the erosion grid cannot resolve; damped on flats near the water
      const fine = 38 * N2.eroded(x / 600, z / 600, 6) * smoothstep(40, 700, dist) + 4 * N.fbm(x / 90, z / 90, 4) * smoothstep(5, 120, dist);
      // ribs, gullies and couloirs on real mountain flanks (too small for the erosion grid)
      const rug = smoothstep(120, 650, mtn);
      const ribs = rug > 0 ? rug * (95 * N.ridged(x / 430 + 5.1, z / 430, 5) + 26 * N2.ridged(x / 150, z / 150 + 2.7, 4) - 42) : 0;
      h = rise + mtn * smoothstep(0, 80, dist) + fine + ribs;
    }
    for (const isl of ISLANDS) {
      const dr = Math.hypot(x - isl.x, z - isl.z);
      if (dr > isl.r * 3) continue;
      const ri = dr / (isl.r * (1 + 0.3 * N.fbm(x / 70 + isl.x, z / 70, 3)));
      const hi = isl.h * (1 - smoothstep(0, 1, ri)) * (0.8 + 0.4 * N.simplex(x / 40, z / 40)) - 95 * smoothstep(0.85, 3.0, ri);
      h = smax(h, hi, 8);
    }
    return h;
  }

  return { height, lakeField, mountainBase };
}
