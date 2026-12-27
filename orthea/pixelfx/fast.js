// The library's painter, made quicker for the way the game uses it: every effect is drawn upright and unmirrored around (0, 0), and
// the finished picture is what gets mirrored. Same pixels to the last bit as the library's own (tools/build_pfx.js compares them on
// every build); a rotated, mirrored or shifted drawing falls through to the library.
import { Painter } from "pixelfx/core/index.js";

const M = Painter.prototype, lib = {}, OUT = { c: 0, a: 1, l: 0, k: 0 }, BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const plain = (p) => p.sn === 0 && p.cs === 1 && p.fx === 1 && p.tx === 0 && p.ty === 0, fun = (v) => typeof v === "function";
const lo = (v, o) => Math.max(Math.floor(v), o), hi = (v, o, n) => Math.min(Math.ceil(v), o + n - 1);
/** Add colour c at strength k (already faded) to light pixel i. */
function add(L, i, c, k) {
  if (k <= 0.004) return;
  const d = L[i];
  L[i] = (255 << 24) | ((Math.min(255, ((d >>> 16) & 255) + ((c >>> 16) & 255) * k) | 0) << 16) | ((Math.min(255, ((d >>> 8) & 255) + ((c >>> 8) & 255) * k) | 0) << 8) | (Math.min(255, (d & 255) + (c & 255) * k) | 0);
}
const quick = {
  px(x, y, c) { this.put(Math.floor(x), Math.floor(y), c, 1); },
  dot(x, y, c, a = 1) { if (a > 0) this.put(Math.floor(x), Math.floor(y), c, a); },
  light(x, y, c, k = 1) { this.add(Math.floor(x), Math.floor(y), c, k); },
  blend(x, y, c, a) { this.blendPx(Math.floor(x), Math.floor(y), c, a); },
  each(x0, y0, x1, y1, fn) {
    const a = lo(Math.min(x0, x1), this.ox), b = hi(Math.max(x0, x1), this.ox, this.w), d = hi(Math.max(y0, y1), this.oy, this.h);
    for (let y = lo(Math.min(y0, y1), this.oy); y <= d; y++) for (let x = a; x <= b; x++) fn(x + 0.5, y + 0.5, x, y);
  },
  shade(x0, y0, x1, y1, fn) {
    const o = OUT, { C, L, w, ox, oy, fade } = this, lk = fade * this.lightK, a = lo(Math.min(x0, x1), ox), b = hi(Math.max(x0, x1), ox, w), e = hi(Math.max(y0, y1), oy, this.h);
    for (let y = lo(Math.min(y0, y1), oy); y <= e; y++) {
      const row = (y & 3) << 2;
      for (let x = a, i = (y - oy) * w + a - ox; x <= b; x++, i++) {
        o.c = 0; o.a = 1; o.l = 0; o.k = 0;
        const c = fn(x + 0.5, y + 0.5, o) || o.c;
        if (c) { const al = o.a * fade; if (!(al < 1 && al <= BAYER[row | (x & 3)])) C[i] = c; }
        if (o.k > 0) add(L, i, o.l || c, o.k * lk);
      }
    }
  },
  disc(cx, cy, r, c, a) {
    if (r < 0.5 || fun(c) || fun(a)) return lib.disc.call(this, cx, cy, r, c, a);
    a *= this.fade; if (!c || a <= 0.004) return;
    const { C, w, ox, oy } = this, r2 = r * r, fresh = (((a * 255) & 255) << 24) | (c & 0xffffff), c0 = c & 255, c1 = (c >>> 8) & 255, c2 = (c >>> 16) & 255;
    const x0 = lo(cx - r, ox), x1 = hi(cx + r, ox, w), y1 = hi(cy + r, oy, this.h);
    for (let y = lo(cy - r, oy); y <= y1; y++) {
      const dy = y + 0.5 - cy, dy2 = dy * dy; if (dy2 > r2) continue;
      for (let x = x0, i = (y - oy) * w + x0 - ox; x <= x1; x++, i++) {
        const dx = x + 0.5 - cx; if (dx * dx + dy2 > r2) continue;
        const d = C[i]; if (!d) { C[i] = fresh; continue; } // nothing under it: the disc's own colour and strength
        const da = (d >>> 24) / 255, oa = a + da * (1 - a), k = a / oa, q = 1 - k;
        C[i] = (((oa * 255) & 255) << 24) | (((c2 * k + ((d >>> 16) & 255) * q) & 255) << 16) | (((c1 * k + ((d >>> 8) & 255) * q) & 255) << 8) | ((c0 * k + (d & 255) * q) & 255);
      }
    }
  },
  /** As disc, but its strength is a dither, not see-through. */
  circle(cx, cy, r, c, a = 1) {
    if (r < 0.6 || fun(c) || fun(a)) return lib.circle.call(this, cx, cy, r, c, a);
    a *= this.fade; if (!c) return;
    const { C, w, ox, oy } = this, r2 = r * r, x0 = lo(cx - r, ox), x1 = hi(cx + r, ox, w), y1 = hi(cy + r, oy, this.h);
    for (let y = lo(cy - r, oy); y <= y1; y++) {
      const dy = y + 0.5 - cy, dy2 = dy * dy, row = (y & 3) << 2;
      for (let x = x0, i = (y - oy) * w + x0 - ox; x <= x1; x++, i++) { const dx = x + 0.5 - cx; if (dx * dx + dy2 <= r2 && !(a < 1 && a <= BAYER[row | (x & 3)])) C[i] = c; }
    }
  },
  ellipse(cx, cy, rx, ry, c, a = 1) {
    if (rx <= 0 || ry <= 0) return;
    if (fun(c) || fun(a)) return lib.ellipse.call(this, cx, cy, rx, ry, c, a);
    a *= this.fade; if (!c) return;
    const { C, w, ox, oy } = this, x0 = lo(cx - rx, ox), x1 = hi(cx + rx, ox, w), y1 = hi(cy + ry, oy, this.h);
    for (let y = lo(cy - ry, oy); y <= y1; y++) {
      const dy = (y + 0.5 - cy) / ry, dy2 = dy * dy, row = (y & 3) << 2;
      for (let x = x0, i = (y - oy) * w + x0 - ox; x <= x1; x++, i++) { const dx = (x + 0.5 - cx) / rx; if (dx * dx + dy2 <= 1 && !(a < 1 && a <= BAYER[row | (x & 3)])) C[i] = c; }
    }
  },
  rect(x, y, w, h, c, a = 1) {
    a *= this.fade; if (!c) return;
    const { C, ox, oy } = this, x0 = Math.max(Math.round(x), ox), x1 = Math.min(Math.round(x + w), ox + this.w), y1 = Math.min(Math.round(y + h), oy + this.h);
    for (let sy = Math.max(Math.round(y), oy); sy < y1; sy++) for (let sx = x0, i = (sy - oy) * this.w + x0 - ox; sx < x1; sx++, i++) if (!(a < 1 && a <= BAYER[((sy & 3) << 2) | (sx & 3)])) C[i] = c;
  },
  poly(pts, c, a = 1) { // the edges a row crosses are worked out once for the row
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of pts) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const n = pts.length, cut = []; let at = NaN, m = 0;
    this.shade(x0, y0, x1, y1, (x, y, o) => {
      if (y !== at) { at = y; m = 0; for (let i = 0, j = n - 1; i < n; j = i++) { const xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1]; if (yi > y !== yj > y) cut[m++] = ((xj - xi) * (y - yi)) / (yj - yi) + xi; } }
      let inside = false; for (let i = 0; i < m; i++) if (x < cut[i]) inside = !inside;
      if (!inside) return;
      o.c = fun(c) ? c(x, y) : c; o.a = fun(a) ? a(x, y) : a;
    });
  },
  glow(x, y, r, c, k = 0.5) {
    if (r < 1 || k <= 0.004) return;
    const { L, w, ox, oy } = this, lk = this.fade * this.lightK, top = k * lk; if (top <= 0.004) return;
    const far = Math.min(1, (1 - Math.sqrt(0.004 / top)) ** 2 + 1e-9), x0 = lo(x - r, ox), x1 = hi(x + r, ox, w), y1 = hi(y + r, oy, this.h); // past `far` it is too faint to add
    for (let sy = lo(y - r, oy); sy <= y1; sy++) {
      const dy = (sy + 0.5 - y) / r, dy2 = dy * dy; if (dy2 >= far) continue;
      const half = Math.sqrt(far - dy2) * r + 1, a = Math.max(x0, Math.floor(x - half)), b = Math.min(x1, Math.ceil(x + half));
      for (let sx = a, i = (sy - oy) * w + a - ox; sx <= b; sx++, i++) { const dx = (sx + 0.5 - x) / r, d = dx * dx + dy2; if (d >= far) continue; const f = 1 - Math.sqrt(d); add(L, i, c, f * f * k * lk); }
    }
  },
};
const ours = {}; for (const k in quick) { lib[k] = M[k]; ours[k] = function (...a) { return (plain(this) ? quick : lib)[k].apply(this, a); }; }
/** Switch between the library's own drawing and this one, for the comparison at build time. */
export const useLibrary = (on) => Object.assign(M, on ? lib : ours);
useLibrary(false);
