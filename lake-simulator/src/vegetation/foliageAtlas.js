// Canvas-painted foliage cards (conifer sprigs, pine tufts, leaf sprays, dead twigs) in one RGBA atlas.
// Each slot is painted with its twig axis running along +x from the attachment point (a = 0) to the tip (a = 1).
import * as THREE from 'three/webgpu';
import { mulberry32 } from '../core/noise.js';

export const SLOT = { spruce: 0, fir: 1, pine: 2, birch: 3, broad: 4, dead: 5 };
const S = 512, COLS = 4, ROWS = 2;

// atlas uv of a point inside a slot: a along the twig axis, b across (0.5 = axis)
export function slotUV(slot, a, b) {
  return [((slot % COLS) + 0.02 + a * 0.96) / COLS, (Math.floor(slot / COLS) + 0.02 + b * 0.96) / ROWS];
}

const lerp = (a, b, t) => a + (b - a) * t;
const pick = (rng, arr) => arr[(rng() * arr.length) | 0];

// strokes batched per colour/width: thousands of needles in a handful of canvas calls
class Strokes {
  constructor(ctx) { this.ctx = ctx; this.m = new Map(); }
  line(col, w, x1, y1, x2, y2) {
    const k = `${col}|${w}`;
    let a = this.m.get(k); if (!a) this.m.set(k, a = []);
    a.push(x1, y1, x2, y2);
  }
  flush() {
    const c = this.ctx;
    for (const [k, a] of this.m) {
      const [col, w] = k.split('|');
      c.strokeStyle = col; c.lineWidth = +w; c.beginPath();
      for (let i = 0; i < a.length; i += 4) { c.moveTo(a[i], a[i + 1]); c.lineTo(a[i + 2], a[i + 3]); }
      c.stroke();
    }
    this.m.clear();
  }
}

// polyline helpers
function bentPath(x, y, ang, len, n, bend, wiggle, rng) {
  const pts = [[x, y]];
  let a = ang;
  for (let i = 0; i < n; i++) {
    a += bend + (rng() - 0.5) * wiggle;
    x += Math.cos(a) * len / n; y += Math.sin(a) * len / n;
    pts.push([x, y]);
  }
  return pts;
}
function walk(pts, step, fn) { // calls fn(x, y, dirAngle, t) every `step` px along the polyline
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  let acc = 0, next = 0;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    const l = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, x1 - x0);
    while (next <= acc + l) { const f = (next - acc) / l; fn(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, a, next / total); next += step; }
    acc += l;
  }
}
function drawTwig(st, pts, col, w0, w1) {
  for (let i = 1; i < pts.length; i++) {
    const w = lerp(w0, w1, i / pts.length);
    st.line(col, w.toFixed(1), pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]);
  }
}
function leaf(ctx, x, y, ang, len, wid, base) { // pointed leaf blade; base = 0.3 deltoid (birch) .. 0.55 obovate
  const c = Math.cos(ang), s = Math.sin(ang);
  const P = (u, v) => [x + c * u - s * v, y + s * u + c * v];
  const [tx, ty] = P(len, 0), [l1x, l1y] = P(len * base, -wid), [r1x, r1y] = P(len * base, wid);
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(l1x, l1y, tx, ty);
  ctx.quadraticCurveTo(r1x, r1y, x, y);
}

// Conifer sprig: a branch end with alternating branchlets, needles all round (spruce) or in two flat ranks (fir).
function paintConiferSprig(ctx, x0, y0, rng, P) {
  const st = new Strokes(ctx);
  const cy = y0 + S / 2;
  const half = (t) => S * 0.45 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.08 + t * 0.97)), 0.65) * (1 - 0.3 * t);
  const axis = bentPath(x0 + 4, cy, (rng() - 0.5) * 0.1, S - 14, 24, 0, 0.05, rng);
  const at = (t) => axis[Math.min(axis.length - 1, Math.round(t * (axis.length - 1)))];
  const twigs = [{ pts: axis, w0: 5, w1: 1.4, tip: 1 }];
  let side = 1;
  for (let t = 0.04; t < 0.93; t += P.step * (0.75 + 0.5 * rng())) {
    side = -side;
    const [ax, ay] = at(t);
    const ang = side * (P.angle + (rng() - 0.5) * 0.3);
    const len = half(t) / Math.sin(Math.abs(ang)) * (0.65 + 0.35 * rng());
    const pts = bentPath(ax, ay, ang, len, 6, -side * 0.035, 0.08, rng);
    twigs.push({ pts, w0: 2.4, w1: 0.9, tip: 1 });
    for (let s = 0.2; s < 0.85; s += 0.16 + rng() * 0.1) { // tertiary twigs
      const p = pts[Math.round(s * 6)], sd = rng() < 0.5 ? -1 : 1;
      const a2 = Math.atan2(pts[6][1] - pts[0][1], pts[6][0] - pts[0][0]) + sd * (0.6 + rng() * 0.3);
      twigs.push({ pts: bentPath(p[0], p[1], a2, len * (0.22 + 0.2 * rng()) * (1 - s * 0.6), 3, 0, 0.1, rng), w0: 1.3, w1: 0.7, tip: 1 });
    }
  }
  for (const tw of twigs) drawTwig(st, tw.pts, P.twig, tw.w0, tw.w1);
  st.flush();
  // needles: inner/older shades first, fresh growth on the tips last
  for (const tw of twigs) {
    walk(tw.pts, P.needleStep, (x, y, a, t) => {
      for (let k = 0; k < P.perStep; k++) {
        const sd = k % 2 ? 1 : -1;
        const na = a + sd * (P.flat ? lerp(1.15, 1.45, rng()) : lerp(0.35, 1.5, rng())) - (P.flat ? 0 : 0.15 * sd);
        const len = lerp(P.len[0], P.len[1], rng()) * (P.flat ? 1 : lerp(0.55, 1, rng())) * (1 - 0.3 * t);
        const col = t > 0.86 && rng() < P.tipChance ? pick(rng, P.tip) : pick(rng, P.pal);
        st.line(col, P.w, x, y, x + Math.cos(na) * len, y + Math.sin(na) * len);
      }
    });
  }
  st.flush();
}

// Pine branch end: a short twig fanning into five or six bottle-brush shoots of long needles.
function paintPine(ctx, x0, y0, rng) {
  const st = new Strokes(ctx);
  const cy = y0 + S / 2;
  const pal = ['#3d5340', '#4a6047', '#56694c', '#617455', '#4f6a52', '#6c7d58'];
  const main = bentPath(x0 + 6, cy, 0, S * 0.14, 3, 0, 0.06, rng);
  drawTwig(st, main, '#6b4a33', 6, 4);
  const shoots = [];
  const end = main[main.length - 1];
  for (const a of [-0.75, -0.4, -0.08, 0.22, 0.5, 0.8]) {
    if (rng() < 0.12) continue;
    const p = bentPath(end[0], end[1], a + (rng() - 0.5) * 0.2, S * (0.5 + 0.25 * rng()) * (1 - Math.abs(a) * 0.3), 7, -a * 0.025, 0.05, rng);
    drawTwig(st, p, '#7a5238', 3.5, 1.5);
    shoots.push(p);
  }
  st.flush();
  for (const sh of shoots) {
    walk(sh, 2.0, (x, y, a, t) => {
      if (t < 0.12) return;
      for (let k = 0; k < 2; k++) {
        const sd = k ? 1 : -1;
        const na = a + sd * lerp(0.3, 1.1, rng()) * (t > 0.9 ? 0.5 : 1);
        const len = lerp(48, 84, rng()) * (1 - 0.3 * t) * lerp(0.65, 1, rng());
        const bend = sd * 0.18;
        const mx = x + Math.cos(na) * len * 0.5, my = y + Math.sin(na) * len * 0.5;
        const col = pick(rng, pal);
        st.line(col, 1.8, x, y, mx, my);
        st.line(col, 1.5, mx, my, mx + Math.cos(na + bend) * len * 0.5, my + Math.sin(na + bend) * len * 0.5);
      }
    });
  }
  st.flush();
}

// Leaf spray: twig with side twigs and alternate leaves.
function paintLeafSpray(ctx, x0, y0, rng, P) {
  const st = new Strokes(ctx);
  const cy = y0 + S / 2;
  const main = bentPath(x0 + 4, cy, P.droop * 0.3, S * 0.92, 10, P.droop * 0.05, 0.12, rng);
  const twigs = [main];
  for (let i = 0; i < P.sideTwigs; i++) {
    const t = 0.1 + 0.75 * (i + rng() * 0.6) / P.sideTwigs;
    const p = main[Math.round(t * 10)], sd = i % 2 ? 1 : -1;
    const tw = bentPath(p[0], p[1], sd * lerp(0.5, 1.0, rng()) + P.droop * 0.2, S * lerp(0.28, 0.5, rng()) * (1 - t * 0.45), 6, -sd * 0.05 + P.droop * 0.04, 0.15, rng);
    twigs.push(tw);
  }
  for (const tw of twigs) drawTwig(st, tw, P.twig, tw === main ? 3 : 1.8, 0.8);
  st.flush();
  // leaves grouped by shade so each colour is one fill
  const buckets = P.pal.map(() => []);
  for (const tw of twigs) {
    let sd = 1;
    walk(tw, P.spacing, (x, y, a, t) => {
      if (t < 0.12) return;
      sd = -sd;
      const la = a + sd * lerp(0.5, 1.0, rng());
      const len = lerp(P.len[0], P.len[1], rng()) * (1 - 0.25 * t);
      const px = x + Math.cos(la) * P.petiole, py = y + Math.sin(la) * P.petiole;
      buckets[(rng() * P.pal.length) | 0].push([px, py, la + (rng() - 0.5) * 0.3, len, len * P.aspect * lerp(0.8, 1.1, rng())]);
    });
    const e = tw[tw.length - 1], ea = Math.atan2(e[1] - tw[tw.length - 2][1], e[0] - tw[tw.length - 2][0]);
    buckets[(rng() * P.pal.length) | 0].push([e[0], e[1], ea, P.len[1], P.len[1] * P.aspect]);
  }
  buckets.forEach((b, i) => {
    ctx.fillStyle = P.pal[i];
    ctx.beginPath();
    for (const l of b) leaf(ctx, l[0], l[1], l[2], l[3], l[4], P.base);
    ctx.fill();
  });
  // midribs catch light: a faint lighter line on part of the leaves
  ctx.strokeStyle = P.rib; ctx.lineWidth = 1; ctx.beginPath();
  for (const b of buckets) for (const l of b) if (rng() < 0.5) { ctx.moveTo(l[0], l[1]); ctx.lineTo(l[0] + Math.cos(l[2]) * l[3] * 0.8, l[1] + Math.sin(l[2]) * l[3] * 0.8); }
  ctx.stroke();
}

// Dead lower branch of a spruce: bare grey twigs with a few brown needles.
function paintDead(ctx, x0, y0, rng) {
  const st = new Strokes(ctx);
  const cy = y0 + S / 2;
  const grow = (x, y, a, len, w, depth) => {
    const p = bentPath(x, y, a, len, 5, 0.02 * (rng() - 0.5), 0.25, rng);
    drawTwig(st, p, depth ? '#5e554c' : '#4f463e', w, w * 0.5);
    if (depth < 3) for (let i = 1; i < 5; i++) if (rng() < 0.9) grow(p[i][0], p[i][1], a + (i % 2 ? 1 : -1) * lerp(0.4, 0.9, rng()), len * lerp(0.3, 0.5, rng()), w * 0.55, depth + 1);
    if (depth >= 2) walk(p, 5, (xx, yy, aa) => { if (rng() < 0.3) { const na = aa + (rng() - 0.5) * 2.5; st.line('#6b5136', 1.4, xx, yy, xx + Math.cos(na) * 7, yy + Math.sin(na) * 7); } });
  };
  grow(x0 + 4, cy, 0, S * 0.9, 6, 0);
  st.flush();
}

export function createFoliageAtlas() {
  const W = S * COLS, H = S * ROWS;
  const canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(W, H) : Object.assign(document.createElement('canvas'), { width: W, height: H });
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const at = (slot) => [(slot % COLS) * S, Math.floor(slot / COLS) * S];
  const rng = mulberry32(4242);
  paintConiferSprig(ctx, ...at(SLOT.spruce), rng, {
    step: 0.034, angle: 0.95, needleStep: 2.1, perStep: 2, len: [8, 13], w: 1.6, flat: false, tipChance: 0.55,
    twig: '#5a4433', pal: ['#26392a', '#2d4330', '#334b33', '#3a5236', '#2a3f2c', '#41593a'], tip: ['#5b7a3e', '#668645', '#506e38'],
  });
  paintConiferSprig(ctx, ...at(SLOT.fir), rng, {
    step: 0.03, angle: 1.05, needleStep: 2.4, perStep: 2, len: [11, 15], w: 2.0, flat: true, tipChance: 0.35,
    twig: '#5c4a38', pal: ['#203327', '#263b2c', '#2b4230', '#1f3025', '#314835'], tip: ['#4c6c42', '#557547'],
  });
  paintPine(ctx, ...at(SLOT.pine), rng);
  paintLeafSpray(ctx, ...at(SLOT.birch), rng, {
    droop: 0.1, sideTwigs: 11, spacing: 7.5, len: [22, 34], aspect: 0.42, base: 0.3, petiole: 5,
    twig: '#4a3329', pal: ['#4c6a30', '#557435', '#5e7c3b', '#45622c', '#66833f', '#506d33'], rib: 'rgba(170,190,120,0.35)',
  });
  paintLeafSpray(ctx, ...at(SLOT.broad), rng, {
    droop: 0.0, sideTwigs: 12, spacing: 10, len: [36, 56], aspect: 0.38, base: 0.55, petiole: 6,
    twig: '#4b3a2c', pal: ['#34522a', '#3d5e2e', '#456832', '#2e4a26', '#4f7238', '#3a5a2c'], rib: 'rgba(150,170,110,0.3)',
  });
  paintDead(ctx, ...at(SLOT.dead), rng);

  // Fill fully transparent texels with the slot's mean colour so mipmaps don't fringe dark.
  const img = ctx.getImageData(0, 0, W, H), d = img.data;
  for (let slot = 0; slot < COLS * ROWS; slot++) {
    const [sx, sy] = at(slot);
    let r = 0, g = 0, b = 0, n = 0;
    for (let y = sy; y < sy + S; y++) for (let x = sx; x < sx + S; x++) {
      const o = (y * W + x) * 4;
      if (d[o + 3] > 200) { r += d[o]; g += d[o + 1]; b += d[o + 2]; n++; }
    }
    if (!n) continue;
    r /= n; g /= n; b /= n;
    for (let y = sy; y < sy + S; y++) for (let x = sx; x < sx + S; x++) {
      const o = (y * W + x) * 4;
      if (d[o + 3] < 8) { d[o] = r; d[o + 1] = g; d[o + 2] = b; }
    }
  }
  const tex = new THREE.DataTexture(new Uint8Array(d.buffer), W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return { texture: tex, canvas };
}
