// Where things are solid: oriented boxes for bodies and eyes, the real triangles for bullets, a grid for walking.
const CELL = .25, NX = 112, NZ = 64, LOT = 144,          // LOT: corners of 48 triangles that are skipped together
  clamp = (v, a, b) => v < a ? a : v > b ? b : v;

/** Where a ray enters a box centred on the origin, or null. */
function slab(ox, oy, oz, dx, dy, dz, hx, hy, hz, max) {
  let a = 0, b = max, p, q;
  if (dx > 1e-9 || dx < -1e-9) { p = (-hx - ox) / dx; q = (hx - ox) / dx; if (p > q) { a = Math.max(a, q); b = Math.min(b, p); } else { a = Math.max(a, p); b = Math.min(b, q); } if (a > b) return null; } else if (ox > hx || ox < -hx) return null;
  if (dy > 1e-9 || dy < -1e-9) { p = (-hy - oy) / dy; q = (hy - oy) / dy; if (p > q) { a = Math.max(a, q); b = Math.min(b, p); } else { a = Math.max(a, p); b = Math.min(b, q); } if (a > b) return null; } else if (oy > hy || oy < -hy) return null;
  if (dz > 1e-9 || dz < -1e-9) { p = (-hz - oz) / dz; q = (hz - oz) / dz; if (p > q) { a = Math.max(a, q); b = Math.min(b, p); } else { a = Math.max(a, p); b = Math.min(b, q); } if (a > b) return null; } else if (oz > hz || oz < -hz) return null;
  return a;
}

export class Space {
  constructor(meta, meshes) {
    this.boxes = meta.colliders.map(([x, y, z, hx, hy, hz, a, m]) => ({ x, y, z, hx, hy, hz, a, m, c: Math.cos(a), s: Math.sin(a), r: Math.hypot(hx, hz) })); this.opaque = this.boxes.filter(b => b.m !== 'glass');
    const [lx, ly, lz] = meta.lo, S = meta.hi.map((h, i) => (h - meta.lo[i]) / 65535); this.q = [lx, ly, lz, ...S]; this.names = meta.matNames;
    this.chunks = meshes.map(m => { const g = m.geometry, p = g.attributes.position.array, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < p.length; i++) { const k = i % 3, v = p[i]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
      return { p, i: g.index.array, n: g.attributes.normal.array, c: g.attributes.aCol?.array, glass: m.userData.glass, mid: lo.map((v, k) => (v + hi[k]) / 2), half: lo.map((v, k) => (hi[k] - v) / 2 + 1) }; });
    for (const c of this.chunks) { const { p, i } = c, n = Math.ceil(i.length / LOT), b = c.lots = new Float32Array(n * 6); for (let k = 0; k < n; k++) for (let a = 0; a < 3; a++) { let lo = 1e9, hi = -1e9; for (let t = k * LOT, e = Math.min(i.length, t + LOT); t < e; t++) { const v = p[i[t] * 3 + a]; if (v < lo) lo = v; if (v > hi) hi = v; } b[k * 6 + a] = (lo + hi) / 2; b[k * 6 + 3 + a] = (hi - lo) / 2 + 1; } }
    // curtains and leaning mattresses are in no box: the space they fill, in cells of an eighth of a metre
    this.cloth = new Uint8Array(NX * NZ * 4 * 21); const soft = ['curtain', 'mattress'].map(n => this.names.indexOf(n)); for (const { p, i, c } of this.chunks) if (c) for (let k = 0; k < i.length; k += 3) if (soft.includes(c[i[k] * 4 + 3])) for (const [u, v] of [[0, 0], [1, 0], [0, 1], [.5, .5], [.5, 0], [0, .5], [.33, .33]]) {
      const at = [0, 1, 2].map(e => meta.lo[e] + S[e] * (p[i[k] * 3 + e] * (1 - u - v) + p[i[k + 1] * 3 + e] * u + p[i[k + 2] * 3 + e] * v)), n = this.fold(...at); if (n >= 0) this.cloth[n] = 1; }
    this.free = new Uint8Array(NX * NZ); const v = { x: 0, z: 0 };
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { v.x = (i + .5) * CELL; v.z = (j + .5) * CELL - 16; this.free[j * NX + i] = this.push(v, .27, .3, 1.7, 1) ? 0 : 1; }
    this.tight = new Uint8Array(NX * NZ); for (let j = 1; j < NZ - 1; j++) for (let i = 1; i < NX - 1; i++) { const k = j * NX + i; this.tight[k] = this.free[k - 1] && this.free[k + 1] && this.free[k - NX] && this.free[k + NX] ? 0 : 1; }
    // what stops a look at the height of somebody's eyes, standing and crouching, and of his hips, in cells half as wide
    this.wall = [1.45, .92, .55].map(h => { const w = new Uint8Array(NX * NZ * 4), C = CELL / 2; for (const b of this.opaque) if (b.y - b.hy < h && b.y + b.hy > h) for (let j = Math.max(0, (b.z - b.r + 16) / C | 0); j <= Math.min(NZ * 2 - 1, (b.z + b.r + 16) / C | 0); j++) for (let i = Math.max(0, (b.x - b.r) / C | 0); i <= Math.min(NX * 2 - 1, (b.x + b.r) / C | 0); i++) { const dx = (i + .5) * C - b.x, dz = (j + .5) * C - 16 - b.z; if (Math.abs(dx * b.c - dz * b.s) < b.hx + .045 && Math.abs(dx * b.s + dz * b.c) < b.hz + .045) w[j * NX * 2 + i] = 1; } const y = (h * 8 | 0) * w.length; for (let k = 0; k < w.length; k++) w[k] |= this.cloth[y + k]; return w; });
    this.panes = this.boxes.filter(b => b.m === 'glass' && b.y > 1 && (b.x < .4 || b.x > 27.6 || b.z > -.4 || b.z < -15.6));
  }

  /** Slide an upright cylinder out of everything between two heights. With `test` it only reports contact. */
  push(p, r, lo, hi, test = 0) {
    let any = false;
    for (let pass = 0; pass < 4; pass++) {
      let moved = false;
      for (const b of this.boxes) {
        const dx = p.x - b.x, dz = p.z - b.z; if (Math.abs(dx) > b.r + r || Math.abs(dz) > b.r + r || b.y + b.hy < lo || b.y - b.hy > hi) continue;
        const x = dx * b.c - dz * b.s, z = dx * b.s + dz * b.c; let ex = x - clamp(x, -b.hx, b.hx), ez = z - clamp(z, -b.hz, b.hz); const d = Math.hypot(ex, ez); if (d >= r - 1e-5) continue;
        any = true; if (test) return true;
        if (d > 1e-6) { ex *= (r - d) / d; ez *= (r - d) / d; } else if (b.hx - Math.abs(x) < b.hz - Math.abs(z)) { ex = (x < 0 ? -1 : 1) * (b.hx - Math.abs(x) + r); ez = 0; } else { ez = (z < 0 ? -1 : 1) * (b.hz - Math.abs(z) + r); ex = 0; }
        p.x += ex * b.c + ez * b.s; p.z += ez * b.c - ex * b.s; moved = true;
      }
      if (!moved) break;
    }
    return any;
  }

  /** Distance to the first box along a ray; glass does not stop eyes. */
  ray(ox, oy, oz, dx, dy, dz, max, boxes = this.opaque) {
    for (const b of boxes) { const x = ox - b.x, z = oz - b.z, t = slab(x * b.c - z * b.s, oy - b.y, x * b.s + z * b.c, dx * b.c - dz * b.s, dy, dx * b.s + dz * b.c, b.hx, b.hy, b.hz, max); if (t !== null && t < max) max = t; }
    return max;
  }
  sees(a, b) { const x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, l = Math.hypot(x, y, z); if (this.ray(a.x, a.y, a.z, x / l, y / l, z / l, l) < l) return false; for (let n = Math.ceil(l / .09), i = 1; i < n; i++) { const k = this.fold(a.x + x * i / n, a.y + y * i / n, a.z + z * i / n); if (k >= 0 && this.cloth[k]) return false; } return true; }
  fold(x, y, z) { const i = x * 8 | 0, j = (z + 16) * 8 | 0, k = y * 8 | 0; return x < 0 || z < -16 || y < 0 || i >= NX * 2 || j >= NZ * 2 || k > 20 ? -1 : (k * NZ * 2 + j) * NX * 2 + i; }

  /** Nearest triangle a bullet meets, and the panes of glass and curtains it goes through on the way. */
  bullet(o, d, max) {
    const [lx, ly, lz, sx, sy, sz] = this.q, ox = (o.x - lx) / sx, oy = (o.y - ly) / sy, oz = (o.z - lz) / sz, dx = d.x / sx, dy = d.y / sy, dz = d.z / sz; let best = max, hit = null, panes = [];
    for (const c of this.chunks) {
      const [mx, my, mz] = c.mid, near = slab(ox - mx, oy - my, oz - mz, dx, dy, dz, ...c.half, best); if (near === null) continue; const { p, i: ix, lots: B } = c;
      for (let m = 0, g = 0; m < B.length; m += 6, g += LOT) if (slab(ox - B[m], oy - B[m + 1], oz - B[m + 2], dx, dy, dz, B[m + 3], B[m + 4], B[m + 5], best) !== null) for (let k = g, end = Math.min(ix.length, g + LOT); k < end; k += 3) {
        const a = ix[k] * 3, b = ix[k + 1] * 3, e = ix[k + 2] * 3, ax = p[a], ay = p[a + 1], az = p[a + 2], ux = p[b] - ax, uy = p[b + 1] - ay, uz = p[b + 2] - az, vx = p[e] - ax, vy = p[e + 1] - ay, vz = p[e + 2] - az;
        const px = dy * vz - dz * vy, py = dz * vx - dx * vz, pz = dx * vy - dy * vx, det = ux * px + uy * py + uz * pz; if (det > -1e-9 && det < 1e-9) continue;
        const f = 1 / det, tx = ox - ax, ty = oy - ay, tz = oz - az, u = (tx * px + ty * py + tz * pz) * f; if (u < 0 || u > 1) continue;
        const qx = ty * uz - tz * uy, qy = tz * ux - tx * uz, qz = tx * uy - ty * ux, v = (dx * qx + dy * qy + dz * qz) * f; if (v < 0 || u + v > 1) continue;
        const t = (vx * qx + vy * qy + vz * qz) * f; if (t < 1e-3 || t >= best) continue;
        const n = [c.n[a] / 127, c.n[a + 1] / 127, c.n[a + 2] / 127], s = n[0] * d.x + n[1] * d.y + n[2] * d.z > 0 ? -1 : 1, h = { t, n: n.map(q => q * s), mat: c.c ? this.names[c.c[ix[k] * 4 + 3]] : 'glass' };
        if (c.glass || h.mat === 'curtain') panes.push(h); else { best = t; hit = h; }          // cloth hides, but stops nothing
      }
    }
    return { hit, panes: panes.filter(g => g.t < best) };
  }

  /** Can two spots see each other? Rough but quick, for thinking; `sees` is for the eyes themselves. */
  look(a, b, low = 0) { const w = this.wall[low], n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / .11), k = 8; for (let i = 0; i <= n; i++) { const t = i / Math.max(1, n); if (w[((a.z + (b.z - a.z) * t + 16) * k | 0) * NX * 2 + ((a.x + (b.x - a.x) * t) * k | 0)]) return false; } return true; }
  /** Every cell in view from a spot, all round or within `half` radians of a direction. */
  view(p, yaw = 0, half = Math.PI, reach = 26, low = 0) {
    const out = new Uint8Array(NX * NZ), w = this.wall[low], n = Math.ceil(half * 115), S = CELL / 2; for (let i = 0; i < n; i++) { const a = yaw + half * (2 * i / n - 1), dx = Math.sin(a) * S, dz = Math.cos(a) * S; let x = p.x, z = p.z + 16; for (let k = reach / S; k > 0; k--) { x += dx; z += dz; if (x < 0 || z < 0 || x >= NX * CELL || z >= NZ * CELL || w[(z * 8 | 0) * NX * 2 + (x * 8 | 0)]) break; out[(z * 4 | 0) * NX + (x * 4 | 0)] = 1; } }
    return out;
  }
  /** The middle of a cell. */
  spot(k) { return { x: (k % NX + .5) * CELL, z: ((k / NX | 0) + .5) * CELL - 16 }; }

  // --- walking
  cell(x, z) { return clamp((z + 16) / CELL | 0, 0, NZ - 1) * NX + clamp(x / CELL | 0, 0, NX - 1); }
  open(x, z) {                                         // nearest cell somebody can stand on
    const k = this.cell(x, z), ci = k % NX, cj = k / NX | 0; if (this.free[k]) return k; let best = k, bd = 1e9;
    for (let j = -8; j <= 8; j++) for (let i = -8; i <= 8; i++) { const a = ci + i, b = cj + j; if (a < 0 || b < 0 || a >= NX || b >= NZ || !this.free[b * NX + a]) continue; const d = i * i + j * j; if (d < bd) { bd = d; best = b * NX + a; } }
    return best;
  }
  /** Walking distance from every cell to a point, up to `max`; cells in `shun` count `dear` times as far again. */
  field(x, z, max = 1e8, shun = null, dear = 3) {
    const D = new Float32Array(NX * NZ).fill(1e9), start = this.open(x, z), buckets = [[start]]; D[start] = 0;
    for (let q = 0; q < buckets.length; q++) for (const k of buckets[q] ?? []) {
      if ((D[k] * 4 | 0) !== q) continue; const i = k % NX, j = k / NX | 0;
      for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const u = i + a, v = j + b, n = v * NX + u; if (!a && !b || u < 0 || v < 0 || u >= NX || v >= NZ || !this.free[n] || a && b && !(this.free[j * NX + u] && this.free[v * NX + i])) continue;
        const e = D[k] + (a && b ? 1.4142 : 1) * CELL * (1 + this.tight[n] + (shun?.[n] ? dear : 0)); if (e < max && e < D[n] - 1e-4) { D[n] = e; (buckets[e * 4 | 0] ??= []).push(n); } }
    }
    return D;
  }
  /** Corner points from a position down a distance field, with the detours pulled straight. */
  path(x, z, D) {
    let k = this.open(x, z); if (D[k] > 1e8) return []; const pts = [];
    for (let s = 0; s < 400 && D[k] > 0; s++) { const i = k % NX, j = k / NX | 0; let n = k; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const u = i + a, v = j + b; if (u < 0 || v < 0 || u >= NX || v >= NZ || a && b && !(this.free[j * NX + u] && this.free[v * NX + i])) continue; if (D[v * NX + u] < D[n]) n = v * NX + u; } if (n === k) break; k = n; pts.push({ x: (k % NX + .5) * CELL, z: ((k / NX | 0) + .5) * CELL - 16 }); }
    const out = []; let from = { x, z }; for (let i = 0; i < pts.length;) { let j = i; while (j + 1 < pts.length && this.walkable(from, pts[j + 1])) j++; out.push(from = pts[j]); i = j + 1; } return out;
  }
  walkable(a, b) { const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(d / .12); for (let i = 1; i <= n; i++) if (!this.free[this.cell(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n)]) return false; return true; }
}
