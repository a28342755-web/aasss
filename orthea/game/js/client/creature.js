// Monsters, drawn by hand as code: this file is the clay they are made of, the drawers of the species live in client/giants.js,
// golems.js, spirits.js, beasts.js, serpents.js, dragons.js, deep.js, little.js, folk.js, wings.js, flock.js, packs.js,
// shells.js, gargoyles.js, greens.js, relics.js and rogues.js, one per species. A drawer paints outlines into a buffer of heights
// and materials; paint() then lights it as one body, lays the grain, cleans the clusters and draws the contour. Pictures are
// made at their size on screen (client/bake.js asks for them), so pixels stay crisp. Facing right; the caller mirrors.
// People (client/figure.js) are shaped from the same clay.
var O = globalThis.O || (globalThis.O = {});

O.creature = O.part('O.creature=', function () {
  var cache = {}, cachePx = 0, specs = {}, BLINK = false;
  function keep(key, c) { if (O.worker) return c; cachePx += c.width * c.height; if (cachePx > 1.2e7) { cache = {}; cachePx = c.width * c.height; } return (cache[key] = c); } // ~48 MB, frames re-bake on demand
  var NF = { idle: 10, walk: 12, atk: 9, hurt: 4, run: 8 };
  function S() { return O.sprites; }
  function R() { return O.rig; }
  function ramp(c) { return CUR && CUR.body === 'person' ? R().ramp(c) : mix8(c); } // people keep the character rig's ramp
  // ---------------- clay G-buffer ----------------
  // The body drawers paint shapes, not colours: each pixel keeps the clay surface height, material, texture and mass.
  // Shapes of one material merge like clay (a smooth max of heights), so a body reads as one form under one light.
  // resolve() lights it (one key light, cast shadows), adds texture clusters that move with each shape (fur strands,
  // scale rows, stone cracks, warts), and draws a contour line on the far side of every overlap.
  var G = null, ZB = 0, MATS = [], MID = {}, CUR = null, HEX = {};
  function hexI(c) { var v = HEX[c]; return v === undefined ? (HEX[c] = parseInt(c.slice(1), 16)) : v; }
  function matId(M) {
    var fin = M.fin === undefined ? FIN : M.fin, key = M.hi + M.b + M.dk + (M.line || '') + fin; if (MID[key] !== undefined) return MID[key];
    var T = [M.hi, M.li, M.b, M.sd, M.dk].map(hexI), d = S().rgb(M.dk);
    T.out = M.ol ? hexI(M.ol) : Math.round(d[0] * 0.5 + 6) << 16 | Math.round(d[1] * 0.5 + 4) << 8 | Math.round(d[2] * 0.5 + 12); // contour, below the deepest shade
    T.push(M.line ? hexI(M.line) : T.out); // the lines between parts, which may be glowing seams
    if (M.ol) T.push(hexI(M.rf), hexI(M.sp));
    T.fin = fin; T.seam = !!M.line; MID[key] = MATS.length; MATS.push(T); return MID[key];
  }
  function gbuf(w, h, ox, oy, H) {
    var n = w * h;
    return { w: w, h: h, ox: ox, oy: oy, H: H, seq: 0, zmax: 0, sm: 2, x0: w, y0: h, x1: 0, y1: 0, fl: [], tex: {}, z: new Float32Array(n), k: new Int32Array(n).fill(-1), m: new Int16Array(n),
      t: new Uint8Array(n), u: new Int16Array(n), v: new Int16Array(n), q: new Int32Array(n), d: new Int32Array(n).fill(-1), s: new Int8Array(n) };
  }
  function smax(a, b, k) { var h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; }
  function shape(X, Y, z, mat, mass, tex, u, v) {
    X += G.ox; Y += G.oy; if (X < 0 || Y < 0 || X >= G.w || Y >= G.h) return;
    var i = Y * G.w + X; z += ZB; if (z > G.zmax) G.zmax = z;
    if (X < G.x0) G.x0 = X; if (X > G.x1) G.x1 = X; if (Y < G.y0) G.y0 = Y; if (Y > G.y1) G.y1 = Y;
    if (G.k[i] === mass) { var o = G.z[i]; if (z > o) { G.m[i] = mat; G.t[i] = tex; G.u[i] = u; G.v[i] = v; G.q[i] = G.seq; } G.z[i] = smax(o, z, G.sm); }
    else { G.k[i] = mass; G.z[i] = z; G.m[i] = mat; G.t[i] = tex; G.u[i] = u; G.v[i] = v; G.q[i] = G.seq; }
    G.d[i] = -1; G.s[i] = 0; // a shape drawn over a decal hides it
  }
  // parts that must sit in front of their own material (an arm across the chest) are lifted above everything so far
  function Z(on) { ZB = on ? G.zmax + 3 : 0; }
  // plate armour: every shape is its own chunk, so seams separate the plates instead of one merged clay mass
  var SEP = false;
  function massOf(mat) { return SEP ? 2e6 + G.seq : mat; }
  function lined(M, col) { var L = {}; for (var k in M) L[k] = M[k]; L.line = col; return L; } // a material whose seams glow (lava, crystal, holy)
  function mix(p, q, k) { return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; }
  function decal(X, Y, col) { X += G.ox; Y += G.oy; if (X < 0 || Y < 0 || X >= G.w || Y >= G.h) return; var i = Y * G.w + X; G.d[i] = hexI(col); if (G.k[i] < 0) G.q[i] = ++G.seq; if (X < G.x0) G.x0 = X; if (X > G.x1) G.x1 = X; if (Y < G.y0) G.y0 = Y; if (Y > G.y1) G.y1 = Y; }
  function rc(x, X, Y, w, h, col) { X = Math.round(X); Y = Math.round(Y); w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h)); for (var yy = Y; yy < Y + h; yy++) for (var xx = X; xx < X + w; xx++) decal(xx, yy, col); }
  function px(x, X, Y, col) { decal(Math.round(X), Math.round(Y), col); }
  function lit(X, Y, col) { X = Math.round(X); Y = Math.round(Y); decal(X, Y, col); X += G.ox; Y += G.oy; if (X >= 0 && Y >= 0 && X < G.w && Y < G.h) G.d[Y * G.w + X] |= 1 << 24; } // light, not matter: no contour round it
  // smoke, mist and light that can be seen through: what lies behind shows through it by half, and layers add up
  var SEE = [255, 140, 196, 226];
  function blend(a, b, q) { return Math.round((a >> 16 & 255) * (1 - q) + (b >> 16 & 255) * q) << 16 | Math.round((a >> 8 & 255) * (1 - q) + (b >> 8 & 255) * q) << 8 | Math.round((a & 255) * (1 - q) + (b & 255) * q); }
  function haze(X, Y, col) {
    X = Math.round(X); Y = Math.round(Y); var x = X + G.ox, y = Y + G.oy; if (x < 0 || y < 0 || x >= G.w || y >= G.h) return;
    var o = G.d[y * G.w + x], n = o < 0 ? 0 : o >> 26 & 3, c = o < 0 ? hexI(col) : blend(o, hexI(col), n ? 0.7 : 0.55);
    decal(X, Y, col); G.d[y * G.w + x] = o < 0 || n ? c | 1 << 24 | Math.min(3, n + 1) << 26 : c | o & 1 << 24; // over a solid mark it only tints that mark
  }
  // the crescent a heavy blow leaves in the air: from angle a0 to a1 round C, sharp at its tail, widest near the head
  // what a thrust leaves behind its point p: a sliver L px long, thickest (w) a quarter of the way back, white at the core
  function streak(p, a, L, w, cols) {
    var c = Math.cos(a), s = Math.sin(a), k, j, hw; for (k = 0; k < L; k += 0.7) { var q = k / L; hw = Math.max(0.4, w / 2 * (q < 0.25 ? 0.2 + q * 3.2 : (1 - q) / 0.75)); for (j = -hw; j <= hw; j += 0.7) lit(p[0] - c * k - s * j, p[1] - s * k + c * j, cols[Math.min(cols.length - 1, Math.floor((Math.abs(j) / hw * 0.5 + q * 0.75) * cols.length))]); }
  }
  function slash(C, r, a0, a1, w, cols) {
    var x0 = Math.floor(C[0] - r - 1), x1 = Math.ceil(C[0] + r + 1), y0 = Math.floor(C[1] - r - 1), y1 = Math.ceil(C[1] + r + 1), da = a1 - a0;
    for (var Y = y0; Y <= y1; Y++) for (var X = x0; X <= x1; X++) {
      var dx = X - C[0], dy = Y - C[1], d = Math.sqrt(dx * dx + dy * dy); if (d > r || d < r - w) continue;
      var a = Math.atan2(dy, dx), q = ((a - a0) * (da < 0 ? -1 : 1) % 6.2832 + 6.2832) % 6.2832 / Math.abs(da); if (q > 1) continue;
      var th = w * Math.pow(q, 0.8) * Math.min(1, (1 - q) * 9 + 0.15), e = (r - d) / Math.max(0.5, th); if (e <= 1) lit(X, Y, cols[Math.min(cols.length - 1, Math.floor(e * cols.length))]);
    }
  }
  // ellipsoid of clay
  function blob(x, cx, cy, rx, ry, M, cut) {
    rx = Math.max(1, rx); ry = Math.max(1, ry); G.seq++;
    var mat = matId(M), mass = massOf(mat), T = G.tex[mat] || 0, rz = Math.min(rx, ry) * 0.9 + 0.5, Ry = Math.round(ry), sd = (G.seq * 5) & 7; G.fl[G.seq] = COAT;
    for (var yy = -Ry; yy <= (cut === undefined ? Ry : Math.round(cut * ry)); yy++) { // cut: a flat underside at that fraction of ry (a dome)
      var w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (yy * yy) / (ry * ry))));
      for (var xx = -w; xx <= w; xx++) {
        var lx = xx / rx, ly = yy / ry, q = Math.min(1, lx * lx + ly * ly);
        shape(Math.round(cx + xx), Math.round(cy + yy), rz * Math.sqrt(1 - q * 0.95), mat, mass, T, xx + sd, yy + sd);
      }
    }
    return mass;
  }
  // tapered capsule of clay from a to b (widths w0, w1); limbs inherit their material's texture; the optional belly band
  // runs along the right-hand side of travel, the underside of a body drawn tail to head
  function tube(x, a, b, w0, w1, M, belly, l0, l1, flat) { // flat: cut square at both ends (cloth hems)
    G.seq++;
    var mat = matId(M), mass = massOf(mat), bm = belly ? matId(ramp(belly)) : mat, T = G.tex[mat] || 0, dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1e-6, L = Math.sqrt(L2), r0 = Math.max(0.5, w0 / 2), r1 = Math.max(0.5, w1 / 2), E = Math.max(r0, r1) + 1, sd = (G.seq * 3) & 7; G.fl[G.seq] = [dx / L, dy / L, 1];
    for (var Y = Math.floor(Math.min(a[1], b[1]) - E); Y <= Math.ceil(Math.max(a[1], b[1]) + E); Y++) for (var X = Math.floor(Math.min(a[0], b[0]) - E); X <= Math.ceil(Math.max(a[0], b[0]) + E); X++) {
      var t = ((X - a[0]) * dx + (Y - a[1]) * dy) / L2; if (flat && (t < 0 || t > 1)) continue; t = t < 0 ? 0 : t > 1 ? 1 : t;
      var ex = X - a[0] - dx * t, ey = Y - a[1] - dy * t, d2 = ex * ex + ey * ey, r = r0 + (r1 - r0) * t;
      if (d2 <= r * r + 0.2) { var sv = (ex * dy - ey * dx) / L, ib = sv < -r * 0.3; shape(X, Y, Math.sqrt(Math.max(r * r * 0.05, r * r - d2)) * 0.95 + (l0 || 0) + ((l1 || 0) - (l0 || 0)) * t, ib ? bm : mat, mass, ib && G.tex[bm] !== undefined ? G.tex[bm] : T, Math.round(t * L) + sd, Math.round(sv) + sd); }
    }
    return mass;
  }
  // hewn block (stone chunk, armour plate, hammer head): a rounded box with a flat face and a bevelled rim, so it lights
  // as planes (lit top edge, mid face, dark underside) instead of a ball; rotated by ang, texture in its own frame
  function box(x, p, rx, ry, ang, M) {
    rx = Math.max(1, rx); ry = Math.max(1, ry); G.seq++;
    var mat = matId(M), mass = massOf(mat), T = G.tex[mat] || 0, c = Math.cos(ang || 0), sn = Math.sin(ang || 0), rr = Math.min(rx, ry) * 0.45, mn = Math.min(rx, ry);
    var bw = Math.max(1.2, Math.min(3.5, mn * 0.3)), E = Math.ceil(Math.max(rx, ry) + 1), sd = (G.seq * 7) & 7;
    for (var Y = Math.floor(p[1] - E); Y <= Math.ceil(p[1] + E); Y++) for (var X = Math.floor(p[0] - E); X <= Math.ceil(p[0] + E); X++) {
      var dx = X - p[0], dy = Y - p[1], lx = dx * c + dy * sn, ly = dy * c - dx * sn, qx = Math.abs(lx) - rx + rr, qy = Math.abs(ly) - ry + rr, ox = Math.max(qx, 0), oy = Math.max(qy, 0);
      var sdf = Math.sqrt(ox * ox + oy * oy) + Math.min(Math.max(qx, qy), 0) - rr;
      if (sdf > 0.3) continue;
      shape(X, Y, Math.min(bw, 0.5 - sdf) * 0.85 + (1 - (lx * lx) / (rx * rx) * 0.5 - (ly * ly) / (ry * ry) * 0.5) * mn * 0.12, mat, mass, T, Math.round(lx) + sd, Math.round(ly) + sd);
    }
    return mass;
  }
  // flat part (ear, fin, plate, spike, wing panel, flame) with a pillow edge; always in front of what it covers
  function poly(x, pts, col) {
    G.seq++;
    var mat = matId(ramp(col)), mass = 1e6 + G.seq, n = pts.length / 2, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, k, j, hit = 0, sx = 0, sy = 0;
    for (k = 0; k < n; k++) { x0 = Math.min(x0, pts[2 * k]); x1 = Math.max(x1, pts[2 * k]); y0 = Math.min(y0, pts[2 * k + 1]); y1 = Math.max(y1, pts[2 * k + 1]); sx += pts[2 * k]; sy += pts[2 * k + 1]; }
    for (var Y = Math.floor(y0); Y <= Math.ceil(y1); Y++) for (var X = Math.floor(x0); X <= Math.ceil(x1); X++) {
      var cx = X + 0.5, cy = Y + 0.5, inside = false, dm = 1e9;
      for (k = 0, j = n - 1; k < n; j = k++) {
        var ax = pts[2 * j], ay = pts[2 * j + 1], bx = pts[2 * k], by = pts[2 * k + 1], ex = bx - ax, ey = by - ay;
        if ((ay > cy) !== (by > cy) && cx < ax + (cy - ay) * ex / ey) inside = !inside;
        var l2 = ex * ex + ey * ey || 1e-6, t = Math.max(0, Math.min(1, ((cx - ax) * ex + (cy - ay) * ey) / l2)), qx = ax + ex * t - cx, qy = ay + ey * t - cy;
        dm = Math.min(dm, qx * qx + qy * qy);
      }
      if (inside) { shape(X, Y, Math.min(Math.sqrt(dm), 2.5) * 0.7 + 0.3, mat, mass, 0, X, Y); hit++; }
    }
    if (!hit) shape(Math.floor(sx / n), Math.floor(sy / n), 0.6, mat, mass, 0, 0, 0); // a sliver still shows as one pixel
  }
  // ---------------- drawn forms ----------------
  // A form is an outline drawn by hand in its part's own frame F (dx, dy from the joint, in hundredths of s): "x y, x y, ..."
  // running round the shape, smooth through every point, sharp at a point marked !. It is filled and blown up into clay,
  // round toward its edge. fold() then lets one side of a line stand over the other (a muscle over the next, a lip, a
  // hem), groove() cuts along a line, patch() changes the coat or the tone inside an outline.
  var PATHS = {}, PATHN = 0;
  function path(d) {
    if (PATHS[d]) return PATHS[d]; if (++PATHN > 4000) { PATHS = {}; PATHN = 0; } // outlines that move are new strings every frame
    return (PATHS[d] = d.split(',').map(function (q) { var c = q.indexOf('!') >= 0, v = q.replace('!', '').trim().split(/\s+/); return [+v[0], +v[1], c]; }));
  }
  function trace(F, d, s, open) { // the outline as short world-space segments
    var P = path(d), n = P.length, o = [], k, m, q, W = P.map(function (p) { return F(p[0] * s, p[1] * s); });
    for (k = 0; k < (open ? n - 1 : n); k++) {
      var i1 = k, i2 = (k + 1) % n, a = W[i1], b = W[i2], p0 = P[i1][2] || open && k === 0 ? a : W[(k + n - 1) % n], p3 = P[i2][2] || open && k === n - 2 ? b : W[(k + 2) % n];
      m = Math.max(1, Math.min(12, Math.ceil((Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1])) / 2.2)));
      for (q = 0; q < m; q++) o.push([qcrs(p0[0], a[0], b[0], p3[0], q / m), qcrs(p0[1], a[1], b[1], p3[1], q / m)]);
    }
    if (open) o.push(W[n - 1]);
    return o;
  }
  var MASKB = new Uint8Array(4096), DISTB = new Float32Array(4096);
  function mask(V) { // pixels whose centre lies inside the outline V: { x, y, w, h, m }
    var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, n = V.length, k, X, Y;
    for (k = 0; k < n; k++) { if (V[k][0] < x0) x0 = V[k][0]; if (V[k][0] > x1) x1 = V[k][0]; if (V[k][1] < y0) y0 = V[k][1]; if (V[k][1] > y1) y1 = V[k][1]; }
    x0 = Math.floor(x0) - 1; y0 = Math.floor(y0) - 1; x1 = Math.ceil(x1) + 1; y1 = Math.ceil(y1) + 1;
    var w = x1 - x0 + 1, h = y1 - y0 + 1; if (MASKB.length < w * h) { MASKB = new Uint8Array(w * h * 2); DISTB = new Float32Array(w * h * 2); }
    MASKB.fill(0, 0, w * h);
    for (Y = 1; Y < h - 1; Y++) {
      var cy = Y + y0 + 0.02, xs = []; // sampled a hair below the pixel's centre line, so flat soles sit on the ground row
      for (k = 0; k < n; k++) { var a = V[k], b = V[(k + 1) % n]; if ((a[1] > cy) !== (b[1] > cy)) xs.push(a[0] + (cy - a[1]) * (b[0] - a[0]) / (b[1] - a[1])); }
      xs.sort(function (p, q) { return p - q; });
      for (k = 0; k + 1 < xs.length; k += 2) for (X = Math.max(1, Math.ceil(xs[k] - x0 - 0.35)); X <= Math.min(w - 2, Math.floor(xs[k + 1] - x0 + 0.35)); X++) MASKB[Y * w + X] = 1;
    }
    return { x: x0, y: y0, w: w, h: h, m: MASKB };
  }
  function depths(B) { // distance of every inside pixel to the outside, up to cap; returns the largest
    var w = B.w, h = B.h, m = B.m, D = DISTB, X, Y, i, dm = 0, run;
    for (Y = 0; Y < h; Y++) { run = 0; for (X = 0; X < w; X++) { i = Y * w + X; run = m[i] ? run + 1 : 0; D[i] = run; } run = 0; for (X = w - 1; X >= 0; X--) { i = Y * w + X; run = m[i] ? run + 1 : 0; if (run < D[i]) D[i] = run; } }
    var col = new Float32Array(h);
    for (X = 0; X < w; X++) {
      for (Y = 0; Y < h; Y++) col[Y] = D[Y * w + X];
      for (Y = 0; Y < h; Y++) {
        var g = col[Y]; if (!g) continue; var best = g * g;
        for (var e = 1; e * e < best; e++) { var u = Y >= e ? col[Y - e] : 0, d = Y + e < h ? col[Y + e] : 0, c = Math.min(u * u, d * d) + e * e; if (c < best) best = c; }
        best = Math.sqrt(best); D[Y * w + X] = best; if (best > dm) dm = best;
      }
    }
    return dm;
  }
  // o: s size unit (H), r edge radius in hundredths of s (its own half thickness by default), k how far it swells (0.9), bev a
  // hard bevel in pixels instead (plates), tex texture code, lift [at the joint, at the far end, length] raises it off the body
  // toward its end, own true keeps it a mass of its own, up 1 if the coat runs along the limb (y) instead of back and down
  function form(F, d, M, o) {
    o = o || {}; G.seq++;
    var s = (o.s || G.H) / 100, B = mask(trace(F, d, s)), dm = depths(B), mat = matId(M), mass = o.own ? 3e6 + G.seq : massOf(mat), T = o.tex === undefined ? G.tex[mat] || 0 : o.tex, R = Math.max(1, Math.min(dm, o.r ? o.r * s : 1e9)), K = o.k || 0.9, sd = (G.seq * 5) & 7, w = B.w, X, Y, ca = Math.cos(F.a || 0), sa = Math.sin(F.a || 0);
    if (G.tex[mat] === undefined) G.tex[mat] = T;
    G.fl[G.seq] = o.up ? [-sa, ca, 1] : [-0.8 * ca - 0.6 * sa, -0.8 * sa + 0.6 * ca, 0];
    for (Y = 1; Y < B.h - 1; Y++) for (X = 1; X < w - 1; X++) {
      var i = Y * w + X; if (!B.m[i]) continue;
      var t = Math.min(1, (DISTB[i] - 0.4) / R), L = F.inv(X + B.x, Y + B.y), z = o.bev ? Math.min(DISTB[i], o.bev) * 0.85 + t * dm * 0.06 : K * R * Math.sqrt(t * (2 - t));
      if (o.lift) { var q = Math.max(0, Math.min(1, L[1] / (o.lift[2] * s))); z += o.lift[0] * s + (o.lift[1] - o.lift[0]) * s * q * q * (3 - 2 * q); }
      shape(X + B.x, Y + B.y, z, mat, mass, T, Math.round(o.up ? L[1] : L[0]) + sd, Math.round(o.up ? L[0] : L[1]) + sd);
    }
    LAST = mass; return mass;
  }
  var LAST = 0; // the mass drawn last, what fold, groove and patch work on by default
  // h: height of the step (or depth of the cut) in pixels per 100 px of size, w: how far it reaches, both in hundredths of s;
  // the raised side lies to the left of the line as it is drawn
  var CRD = new Float32Array(4096), CRA = new Float32Array(4096);
  function crease(F, d, h, wd, o, two) {
    o = o || {}; var s = (o.s || G.H) / 100, V = trace(F, d, s, true), mass = o.mass || LAST, r = Math.max(1.3, wd * s), hh = h * s, n = V.length, k, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, X, Y, LN = [0], i, q;
    if (Math.abs(hh) < 0.22) return;
    for (k = 0; k < n; k++) { x0 = Math.min(x0, V[k][0]); x1 = Math.max(x1, V[k][0]); y0 = Math.min(y0, V[k][1]); y1 = Math.max(y1, V[k][1]); if (k) LN[k] = LN[k - 1] + dst(V[k - 1], V[k]); }
    x0 = Math.max(-G.ox, Math.floor(x0 - r)); x1 = Math.min(G.w - 1 - G.ox, Math.ceil(x1 + r)); y0 = Math.max(-G.oy, Math.floor(y0 - r)); y1 = Math.min(G.h - 1 - G.oy, Math.ceil(y1 + r));
    var w = x1 - x0 + 1, m = w * (y1 - y0 + 1), r2 = r * r; if (w < 1 || m < 1) return; if (CRD.length < m) { CRD = new Float32Array(m * 2); CRA = new Float32Array(m * 2); }
    CRD.fill(1e9, 0, m);
    for (k = 0; k < n - 1; k++) { // each segment only looks at the pixels it can reach; the sign of CRA keeps the side
      var a = V[k], b = V[k + 1], ex = b[0] - a[0], ey = b[1] - a[1], l2 = ex * ex + ey * ey || 1e-6, L = Math.sqrt(l2), T = LN[n - 1] || 1, sx1 = Math.min(x1, Math.ceil(Math.max(a[0], b[0]) + r)), sy1 = Math.min(y1, Math.ceil(Math.max(a[1], b[1]) + r));
      for (Y = Math.max(y0, Math.floor(Math.min(a[1], b[1]) - r)); Y <= sy1; Y++) for (X = Math.max(x0, Math.floor(Math.min(a[0], b[0]) - r)); X <= sx1; X++) {
        var t = ((X - a[0]) * ex + (Y - a[1]) * ey) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t; var dx = X - a[0] - ex * t, dy = Y - a[1] - ey * t, dd = dx * dx + dy * dy; q = (Y - y0) * w + X - x0;
        if (dd <= r2 && dd < CRD[q]) { CRD[q] = dd; CRA[q] = (0.001 + (LN[k] + L * t) / T) * (ex * dy - ey * dx > 0 ? -1 : 1); }
      }
    }
    for (Y = y0; Y <= y1; Y++) for (X = x0; X <= x1; X++) {
      q = (Y - y0) * w + X - x0; if (CRD[q] > r2 || !two && CRA[q] < 0) continue; i = (Y + G.oy) * G.w + X + G.ox; if (G.k[i] !== mass) continue;
      var f = 1 - Math.sqrt(CRD[q]) / r, at = Math.abs(CRA[q]) - 0.001, e = Math.min(1, Math.min(at, 1 - at) * 5 + (o.end || 0)); G.z[i] += hh * (two ? -f : f * f) * e; if (G.z[i] < 0.1) G.z[i] = 0.1;
    }
  }
  function fold(F, d, h, wd, o) { crease(F, d, h, wd, o, false); }
  function groove(F, d, h, wd, o) { crease(F, d, h, wd, o, true); }
  // o: M another coat, tone steps darker (+) or lighter (-), tex, rag true runs its edge out in locks of fur, mass, s
  function patch(F, d, o) {
    var s = (o.s || G.H) / 100, B = mask(trace(F, d, s)), mat = o.M ? matId(o.M) : -1, mass = o.mass || LAST, X, Y, ts = Math.max(1, Math.min(2.4, Math.sqrt(G.H / 44)));
    if (mat >= 0 && o.tex !== undefined) G.tex[mat] = o.tex;
    var pad = o.rag ? Math.ceil(5 * ts) : 0;
    for (Y = 1 - pad; Y < B.h - 1 + pad; Y++) for (X = 1 - pad; X < B.w - 1 + pad; X++) {
      var gx = X + B.x + G.ox, gy = Y + B.y + G.oy; if (gx < 0 || gy < 0 || gx >= G.w || gy >= G.h) continue; var i = gy * G.w + gx; if (o.mass !== 0 && G.k[i] !== mass || G.k[i] < 0) continue;
      var sx = X, sy = Y;
      if (o.rag) { var f = G.fl[G.q[i]] || COAT, a = f[2] ? G.u[i] : -0.8 * G.u[i] + 0.6 * G.v[i], c = f[2] ? G.v[i] : 0.6 * G.u[i] + 0.8 * G.v[i], am = lock(a, c, 5 * ts, 3.6 * ts); sx = X - Math.round(f[0] * am); sy = Y - Math.round(f[1] * am); }
      if (sx < 1 || sy < 1 || sx >= B.w - 1 || sy >= B.h - 1 || !B.m[sy * B.w + sx]) continue;
      if (mat >= 0) { G.m[i] = mat; if (o.tex !== undefined) G.t[i] = o.tex; } if (o.tone) G.s[i] = o.tone;
    }
  }
  // the frame of a limb bone from p to q: y runs down the bone (drawn len long, stretched to fit), x to its front
  function bone(p, q, len) {
    var a = Math.atan2(q[1] - p[1], q[0] - p[0]) - 1.5708, c = Math.cos(a), s = Math.sin(a), k = len ? dst(p, q) / (len * G.H / 100) : 1;
    var F = function (dx, dy) { dy *= k; return [p[0] + dx * c - dy * s, p[1] + dx * s + dy * c]; };
    F.inv = function (X, Y) { var dx = X - p[0], dy = Y - p[1]; return [dx * c + dy * s, (dy * c - dx * s) / k]; };
    F.a = a; return F;
  }
  function sub(F, dx, dy, ang) { var p = F(dx, dy); return qframe(p[0], p[1], (F.a || 0) + (ang || 0)); } // a frame hung on another one
  // texture clusters as band offsets (+1 darker, -1 lighter) in the shape's own coordinates, so they move with it
  function texShift(c, u, v, b) {
    var hs, a, e;
    if (c === 1) { // fur: two-pixel strands falling back and down, darker in the light, lighter in the shade
      var cu = Math.floor(u / 3), cv = Math.floor(v / 3); hs = (cu * 73856093 ^ cv * 19349663) >>> 0;
      var su = cu * 3 + hs % 3, sv = cv * 3 + (hs >>> 4) % 3;
      return (u === su && v === sv) || (u === su - 1 && v === sv + 1) ? (b <= 2 ? 1 : b === 3 ? -1 : 0) : 0;
    }
    if (c === 2) { // scales: staggered glints in the light, staggered pits in the shade
      var row = ((v % 2) + 2) % 2, cu = (((u + row * 2) % 4) + 4) % 4;
      return cu === 0 ? (b <= 2 ? -1 : b === 3 ? 1 : 0) : 0;
    }
    if (c === 3) { // stone: cracks between irregular plates, a lit lip beside each crack
      var gu = Math.floor(u / 5), gv = Math.floor(v / 5), d1 = 99, d2 = 99;
      for (a = -1; a <= 1; a++) for (e = -1; e <= 1; e++) {
        hs = ((gu + a) * 73856093 ^ (gv + e) * 19349663) >>> 0;
        var dd = Math.abs(u - (gu + a) * 5 - hs % 5) + Math.abs(v - (gv + e) * 5 - (hs >>> 5) % 5);
        if (dd < d1) { d2 = d1; d1 = dd; } else if (dd < d2) d2 = dd;
      }
      return d2 - d1 === 0 ? 2 : d2 - d1 === 1 && b <= 2 ? -1 : 0;
    }
    if (c === 6) { // bark: grooves running along the limb, broken here and there, a lit ridge beside each
      var g6 = ((v % 3) + 3) % 3; hs = (Math.floor(u / 4) * 73856093 ^ Math.floor(v / 3) * 19349663) >>> 0;
      return g6 === 0 ? (hs % 5 ? 1 : 0) : g6 === 1 && b <= 2 ? -1 : 0;
    }
    if (c === 7) { // leaves: little lit tips over dark notches, packed in clusters
      var lu = Math.floor(u / 3), lv = Math.floor(v / 3); hs = (lu * 2654435761 ^ lv * 40503) >>> 0;
      if (hs % 5 === 0) return 0;
      var ou7 = lu * 3 + hs % 2, ov7 = lv * 3 + (hs >>> 3) % 2;
      return u === ou7 && v === ov7 ? -1 : u === ou7 + 1 && v === ov7 + 1 ? 1 : 0;
    }
    if (c === 9) { // pitted stone: sparse pockmarks, a two-pixel pit over a lit lower lip
      var pu = Math.floor(u / 6), pv = Math.floor(v / 6); hs = (pu * 2654435761 ^ pv * 40503) >>> 0;
      if (hs % 3) return 0;
      var ou9 = pu * 6 + 1 + hs % 3, ov9 = pv * 6 + 1 + (hs >>> 3) % 3;
      return v === ov9 && (u === ou9 || u === ou9 + 1) ? 1 : v === ov9 + 1 && (u === ou9 - 1 || u === ou9) && b <= 3 ? -1 : 0;
    }
    if (c >= 10) { // people's materials: woven patterns, mail, polished metal
      var pu = ((u % 6) + 6) % 6, pv = ((v % 6) + 6) % 6;
      if (c === 10) return b < 4 && (pu === 0 || pv === 0) ? 1 : 0; // plaid
      if (c === 11) return b < 4 && pu % 3 === 0 ? 1 : 0; // stripes
      if (c === 12) return b < 4 && (((u + v) % 5 + 5) % 5 === 0 || ((u - v) % 5 + 5) % 5 === 0) ? 1 : 0; // lozenges
      if (c === 13) return pu % 4 === 1 && pv % 4 === 1 ? (b > 0 ? -1 : 1) : 0; // dots
      if (c === 14) return ((u + v) & 1) && b < 4 ? 1 : 0; // mail
      return b === 3 ? 1 : b === 4 ? -1 : 0; // metal: the core shadow sits inside, light bounces back at the far edge
    }
    if (c === 5) { var m5 = ((u % 4) + 4) % 4; return m5 === 0 ? 2 : m5 === 1 && b <= 2 ? -1 : 0; } // body rings: a groove with a lit lip
    if (c === 4) { // warts and suckers: a lit bump over a dark underside
      var wu = Math.floor(u / 4), wv = Math.floor(v / 4); hs = (wu * 2654435761 ^ wv * 40503) >>> 0;
      if (hs % 3) return 0;
      var ou = wu * 4 + 1 + hs % 2, ov = wv * 4 + 1 + (hs >>> 3) % 2;
      return u === ou && v === ov ? -1 : u === ou && v === ov + 1 ? 1 : 0;
    }
    return 0;
  }
  // two-bone reach: the middle joint when bones a and b span from R toward T (bend +1 swings it behind a leg that points down)
  function ik(R, T, a, b, bend) {
    var dx = T[0] - R[0], dy = T[1] - R[1], d = Math.max(Math.abs(a - b) + 0.01, Math.min(a + b - 0.01, Math.sqrt(dx * dx + dy * dy)));
    var A = Math.atan2(dy, dx) + bend * Math.acos(Math.max(-1, Math.min(1, (a * a + d * d - b * b) / (2 * a * d))));
    return [R[0] + Math.cos(A) * a, R[1] + Math.sin(A) * a];
  }
  // where a foot is at gait phase f: planted and sliding back through the stance, lifted and swung forward after it. At a run
  // it stands for less of the cycle (duty) and reaches out past its stance at both ends of the swing (over)
  function step(f, base, stride, lift, gy, duty, over) {
    f = ((f % 1) + 1) % 1; duty = duty || 0.58;
    if (f < duty) return [base + stride * (0.5 - f / duty), gy, 0];
    var p = (f - duty) / (1 - duty); return [base + stride * (p - 0.5) - (over || 0) * Math.sin(p * 2 * Math.PI), gy - lift * Math.sin(p * Math.PI), Math.sin(p * Math.PI)];
  }
  var LX = 0.3, LY = -0.745, LZ = 0.596, SX = 0.37, SY = -0.93; // key light from the upper front; the shadow march heads toward it
  var COAT = [-0.8, 0.6, 0]; // a coat lies back and down
  function resolve(cv) {
    var w = G.w, h = G.h, n = w * h, Zb = G.z, K = G.k, Q = G.q, C = new Int32Array(n).fill(-1), reach = G.H > 40 ? 3 : 2, x, y, i, j, e;
    function ok(i, j, k, z) { return K[j] === k && Math.abs(Zb[j] - z) < 2.5; }
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      i = y * w + x; var k = K[i];
      if (G.d[i] >= 0) { C[i] = G.d[i]; continue; }
      if (k < 0) continue;
      var z = Zb[i], T = MATS[G.m[i]], line = false;
      for (e = 0; e < 4 && !line; e++) { // contour on the far side of an overlap: a neighbour drawn later by another shape, or a ledge of this mass
        var nx = x + (e === 0 ? -1 : e === 1 ? 1 : 0), ny = y + (e === 2 ? -1 : e === 3 ? 1 : 0);
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        j = ny * w + nx; if (K[j] < 0) continue;
        if (K[j] !== k ? Q[j] > Q[i] : Zb[j] - z > 2.5) line = true;
      }
      if (line) { C[i] = T[5]; continue; }
      var l = x > 0 && ok(i, i - 1, k, z), r = x < w - 1 && ok(i, i + 1, k, z), u = y > 0 && ok(i, i - w, k, z), d = y < h - 1 && ok(i, i + w, k, z);
      var gx = ((r ? Zb[i + 1] : z) - (l ? Zb[i - 1] : z)) / (r && l ? 2 : 1), gy = ((d ? Zb[i + w] : z) - (u ? Zb[i - w] : z)) / (d && u ? 2 : 1);
      var dl = (-gx * LX - gy * LY + LZ) / Math.sqrt(gx * gx + gy * gy + 1);
      if (G.t[i] === 8) { var fu = G.u[i] >> 1, fv = G.v[i], fs = (((fu + (fv >> 2) + qhash(fu >> 1, fv >> 2) % 2) % 3) + 3) % 3; dl += (fs - 1) * 0.05; }
      var b = dl > 0.9 ? 0 : dl > 0.66 ? 1 : dl > 0.36 ? 2 : dl > 0.06 ? 3 : 4;
      for (var s = 1; s <= 8; s++) { // cast shadow: the clay form shading itself, and a short contact shadow under shapes drawn in front
        var sx = Math.round(x + s * SX), sy = Math.round(y + s * SY); if (sx < 0 || sy < 0 || sx >= w || sy >= h) break;
        j = sy * w + sx; if (K[j] < 0) continue;
        if (K[j] === k ? Zb[j] > z + s * 0.8 + 0.6 : Q[j] > Q[i] && s <= reach) { b = Math.max(b + 1, 3); break; }
      }
      b += texShift(G.t[i], G.u[i], G.v[i], b);
      C[i] = T[b < 0 ? 0 : b > 4 ? 4 : b];
    }
    var D = C.slice(), img = cv.getContext('2d').createImageData(w, h), o = img.data;
    for (y = 1; y < h - 1; y++) for (x = 1; x < w - 1; x++) { // clean stray single pixels left by the banding (decals keep theirs)
      i = y * w + x; if (C[i] < 0 || G.d[i] >= 0) continue;
      var nb = [C[i - 1], C[i + 1], C[i - w], C[i + w]];
      if (nb.indexOf(C[i]) >= 0) continue;
      for (e = 0; e < 4; e++) if (nb[e] >= 0 && nb.filter(function (c) { return c === nb[e]; }).length >= 3) { D[i] = nb[e]; break; }
    }
    for (i = 0; i < n; i++) if (D[i] >= 0) { o[i * 4] = D[i] >> 16 & 255; o[i * 4 + 1] = D[i] >> 8 & 255; o[i * 4 + 2] = D[i] & 255; o[i * 4 + 3] = 255; }
    cv.getContext('2d').putImageData(img, 0, 0);
  }
  // rim light on edges facing the sky, a little occlusion on edges facing the ground
  function rimTint(c, col) {
    var g = c.getContext('2d'), w = c.width, h = c.height, d = g.getImageData(0, 0, w, h), s = d.data, o = new Uint8ClampedArray(s), C = S().rgb(col);
    function a(xx, yy) { return xx < 0 || yy < 0 || xx >= w || yy >= h ? 0 : s[(yy * w + xx) * 4 + 3]; }
    for (var y = 0; y < h; y++) for (var xx = 0; xx < w; xx++) {
      var i = (y * w + xx) * 4; if (!s[i + 3]) continue;
      if (!a(xx, y - 1) || !a(xx + 1, y - 1)) { o[i] = s[i] + (C[0] - s[i]) * 0.45; o[i + 1] = s[i + 1] + (C[1] - s[i + 1]) * 0.45; o[i + 2] = s[i + 2] + (C[2] - s[i + 2]) * 0.45; }
      else if (!a(xx, y + 1)) { o[i] = s[i] * 0.72; o[i + 1] = s[i + 1] * 0.72; o[i + 2] = s[i + 2] * 0.8; }
    }
    d.data.set(o); g.putImageData(d, 0, 0);
    return c;
  }

  // ---------------- monster colour and light ----------------
  // One base colour becomes a ramp the way a pixel artist mixes it: lights slide toward the sun's yellow (blues toward cyan,
  // violets toward pink), shadows toward violet by the shorter way round the wheel, chroma peaks in the middle, and the last
  // step is a tinted near-black for contours. Steps: hi li b sd dk ol(contour) rf(light bounced up from the ground) sp(gloss).
  var RAMPS = {}, MIXED = {};
  function lin(v) { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
  function gam(v) { return v <= 0 ? 0 : v >= 1 ? 255 : 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055); }
  function lch(c) { // OKLab lightness, chroma, hue
    var p = S().rgb(c), r = lin(p[0]), g = lin(p[1]), b = lin(p[2]), l = Math.pow(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b, 1 / 3), m = Math.pow(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b, 1 / 3), s = Math.pow(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b, 1 / 3);
    var A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.sqrt(A * A + B * B), Math.atan2(B, A) * 57.29578];
  }
  function unlch(L, C, h) {
    for (var k = 0; k < 6; k++) { // pull the chroma in until the colour exists on a screen
      var A = C * Math.cos(h / 57.29578), B = C * Math.sin(h / 57.29578), l = L + 0.3963377774 * A + 0.2158037573 * B, m = L - 0.1055613458 * A - 0.0638541728 * B, s = L - 0.0894841775 * A - 1.291485548 * B;
      l *= l * l; m *= m * m; s *= s * s;
      var r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, b = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;
      if (Math.min(r, g, b) > -0.004 && Math.max(r, g, b) < 1.004) break; C *= 0.86;
    }
    return S().hex(gam(r), gam(g), gam(b));
  }
  function toward(h, to, by) { var d = ((to - h) % 360 + 540) % 360 - 180; return Math.abs(d) <= by ? to : h + (d < 0 ? -by : by); }
  function mix8(c) {
    if (RAMPS[c]) return RAMPS[c];
    var q = lch(c), L = q[0], C = q[1], h = q[2], M = {}, k;
    if (!MIXED[c]) { if (L < 0.56) L = 0.56 - (0.56 - L) * 0.7; C = Math.min(0.21, C * 1.16 + 0.004); } // the named colour, lifted out of the mud; a colour taken from a ramp is left alone
    var warm = ((h % 360) + 360) % 360, sun = warm > 175 && warm < 285 ? 200 : warm >= 285 && warm < 350 ? 338 : 92, vi = 292, up = 0.985 - L;
    M.b = unlch(L, C, h);
    M.li = unlch(L + up * 0.3, C * 0.96, toward(h, sun, 9)); M.hi = unlch(L + up * 0.62, C * 0.72, toward(h, sun, 18)); M.sp = unlch(Math.min(0.985, L + up * 0.93), C * 0.22, toward(h, sun, 20));
    M.sd = unlch(L * 0.77, C * 0.98, toward(h, vi, 13)); M.dk = unlch(L * 0.57, C * 0.84, toward(h, vi, 26)); M.ol = unlch(0.1 + L * 0.13, Math.min(0.055, C * 0.5 + 0.012), toward(h, vi, 40));
    M.rf = unlch(L * 0.72 + 0.03, C * 0.7 + 0.012, toward(h, warm > 80 && warm < 125 ? 20 : 262, 34)); // gold turns to copper in the shade, never to green
    for (k in M) MIXED[M[k]] = 1;
    return (RAMPS[c] = M);
  }
  // finishes: how a surface answers the light. fur / cloth, skin, gloss (chitin, wet hide), metal, goo (light passes through), glow
  var FUR = 0, SKIN = 1, GLOSS = 2, METAL = 3, GOO = 4, GLOW = 5, STONE = 6, FIN = 0;
  function finish(M, f) { var o = {}; for (var k in M) o[k] = M[k]; o.fin = f; return o; }
  function toneOf(d, f) {
    if (f === FUR) return d > 0.95 ? 0 : d > 0.74 ? 1 : d > 0.34 ? 2 : d > 0.02 ? 3 : 4;
    if (f === SKIN) return d > 0.955 ? 0 : d > 0.78 ? 1 : d > 0.36 ? 2 : d > 0.08 ? 3 : 4;
    if (f === GLOSS) return d > 0.982 ? 7 : d > 0.93 ? 0 : d > 0.8 ? 1 : d > 0.42 ? 2 : d > 0.12 ? 3 : 4;
    if (f === METAL) return d > 0.975 ? 7 : d > 0.9 ? 0 : d > 0.74 ? 1 : d > 0.55 ? 2 : d > 0.34 ? 3 : d > 0.08 ? 4 : 6;
    if (f === GOO) return d > 0.98 ? 7 : d > 0.86 ? 1 : d > 0.4 ? 2 : d > 0.0 ? 3 : 2;
    if (f === GLOW) return d > 0.86 ? 0 : d > 0.5 ? 1 : d > 0.05 ? 2 : 3;
    return d > 0.92 ? 0 : d > 0.72 ? 1 : d > 0.36 ? 2 : d > 0.06 ? 3 : 4;
  }
  // a lock of fur (or a feather tip) at (u, v): how far the coat reaches past the point along its flow, 0 between locks
  function lock(s, c, len, wid) {
    var ci = Math.floor(c / wid), cc = c / wid - ci, h1 = qhash(ci, 7), ri = Math.floor((s + h1 % 11) / (len * 1.7)), h2 = qhash(ci, ri + 40);
    return len * (0.3 + 0.7 * (h2 % 16) / 15) * (1 - Math.abs(2 * cc - 1));
  }
  var WK = null; // scratch maps, reused
  function work(n) { if (!WK || WK.n < n) WK = { n: n, a: new Float32Array(n), b: new Float32Array(n), d: new Float32Array(n), t: new Int8Array(n), e: new Int8Array(n), f: new Int32Array(n) }; return WK; }
  // lights what was drawn and gives it back on a canvas of its own size, still standing at the bottom centre: the ground is `foot` rows
  // down the buffer, .low px above the lower edge of the picture
  function paint(foot) {
    var w = G.w, h = G.h, n = w * h, K = G.k, Q = G.q, Zb = G.z, H = G.H, ts = Math.max(1, Math.min(2.4, Math.sqrt(H / 44))), W = work(n), x, y, i, j, e, r;
    var x0 = Math.max(0, G.x0 - 5), x1 = Math.min(w - 1, G.x1 + 5), y0 = Math.max(0, G.y0 - 5), y1 = Math.min(h - 1, G.y1 + 5);
    // fur stands off the silhouette in locks wherever it flows outward
    var add = [];
    for (y = y0 + 1; y < y1; y++) for (x = x0 + 1; x < x1; x++) {
      i = y * w + x; if (K[i] < 0 || G.t[i] !== 1) continue;
      var F = G.fl[Q[i]]; if (!F) continue;
      if (K[i + (F[0] > 0.38 ? 1 : F[0] < -0.38 ? -1 : 0) + (F[1] > 0.38 ? w : F[1] < -0.38 ? -w : 0)] >= 0) continue;
      var s = F[2] ? G.u[i] : -0.8 * G.u[i] + 0.6 * G.v[i], c = F[2] ? G.v[i] : 0.6 * G.u[i] + 0.8 * G.v[i], am = lock(s, c, 3.4 * ts, 3.6 * ts);
      for (r = 1; r <= am; r++) add.push(i, x + Math.round(F[0] * r), y + Math.round(F[1] * r), r);
    }
    for (j = 0; j < add.length; j += 4) {
      x = add[j + 1]; y = add[j + 2]; if (x < 1 || y < 1 || x >= w - 1 || y >= h - 1) continue;
      i = y * w + x; e = add[j]; if (K[i] >= 0) continue;
      K[i] = K[e]; G.m[i] = G.m[e]; G.t[i] = 1; G.u[i] = G.u[e]; G.v[i] = G.v[e]; Q[i] = Q[e]; Zb[i] = Math.max(0.1, Zb[e] - add[j + 3] * 0.8);
      if (x < G.x0) G.x0 = x; if (x > G.x1) G.x1 = x; if (y < G.y0) G.y0 = y; if (y > G.y1) G.y1 = y;
    }
    x0 = Math.max(0, G.x0 - 2); x1 = Math.min(w - 1, G.x1 + 2); y0 = Math.max(0, G.y0 - 2); y1 = Math.min(h - 1, G.y1 + 2);
    // the broad form: heights averaged along runs of one mass, so muscles read as one body instead of a string of balls
    var rB = Math.max(1, Math.round(H * 0.055)), A = W.a, B = W.b, x2, xe, sum, cnt, lo, hi;
    for (y = y0; y <= y1; y++) for (x = x0; x <= x1; x = xe + 1) {
      i = y * w + x; xe = x; if (K[i] < 0) continue;
      while (xe < x1 && K[y * w + xe + 1] === K[i]) xe++;
      r = Math.min(rB, Math.floor((xe - x + 1) / 3.2)); sum = 0; cnt = 0; lo = x; hi = x - 1;
      for (x2 = x; x2 <= xe; x2++) { while (hi < x2 + r && hi < xe) { sum += Zb[y * w + ++hi]; cnt++; } while (lo < x2 - r) { sum -= Zb[y * w + lo++]; cnt--; } A[y * w + x2] = sum / cnt; }
    }
    for (x = x0; x <= x1; x++) for (y = y0; y <= y1; y = xe + 1) {
      i = y * w + x; xe = y; if (K[i] < 0) continue;
      while (xe < y1 && K[(xe + 1) * w + x] === K[i]) xe++;
      r = Math.min(rB, Math.floor((xe - y + 1) / 3.2)); sum = 0; cnt = 0; lo = y; hi = y - 1;
      for (x2 = y; x2 <= xe; x2++) { while (hi < x2 + r && hi < xe) { sum += A[++hi * w + x]; cnt++; } while (lo < x2 - r) { sum -= A[lo++ * w + x]; cnt--; } B[x2 * w + x] = sum / cnt; }
    }
    // one key light from the upper front; the head and back sit a little lighter than the feet
    var D = W.d, T = W.t, facet = W.f, FS = {}, fade = 0.2 / Math.max(1, G.y1 - G.y0); facet.fill(0, 0, n); // grain() looks past the edge of the body
    for (y = y0; y <= y1; y++) for (x = x0; x <= x1; x++) {
      i = y * w + x; var k = K[i]; if (k < 0) continue;
      var z = Zb[i], zb = B[i], l = x > 0 && K[i - 1] === k, rr = x < w - 1 && K[i + 1] === k, u = y > 0 && K[i - w] === k, d = y < h - 1 && K[i + w] === k, dv = rr && l ? 2 : 1, dh = d && u ? 2 : 1;
      var gx = ((rr ? Zb[i + 1] : z) - (l ? Zb[i - 1] : z)) / dv, gy = ((d ? Zb[i + w] : z) - (u ? Zb[i - w] : z)) / dh;
      if (gx > 3) gx = 3; if (gx < -3) gx = -3; if (gy > 3) gy = 3; if (gy < -3) gy = -3;
      gx = gx * 0.45 + ((rr ? B[i + 1] : zb) - (l ? B[i - 1] : zb)) / dv * 0.85; gy = gy * 0.45 + ((d ? B[i + w] : zb) - (u ? B[i - w] : zb)) / dh * 0.85;
      D[i] = (-gx * LX - gy * LY + LZ) / Math.sqrt(gx * gx + gy * gy + 1) + 0.08 - fade * (y - G.y0);
      if (G.t[i] === 3) { // rock breaks into flat faces, each lit whole
        var cs = 5.5 * ts, gu = Math.floor(G.u[i] / cs), gv = Math.floor(G.v[i] / cs), d1 = 1e9, id = 0;
        for (var a = -1; a <= 1; a++) for (e = -1; e <= 1; e++) { var hs = qhash(gu + a + Q[i] * 3, gv + e), du = G.u[i] - (gu + a + (hs % 10) / 10) * cs, dw = G.v[i] - (gv + e + (hs >>> 5) % 10 / 10) * cs, dd = du * du + dw * dw * 1.3; if (dd < d1) { d1 = dd; id = hs % 1000003 + 1; } }
        facet[i] = id; var fo = FS[id] || (FS[id] = [0, 0]); fo[0] += D[i]; fo[1]++;
      }
    }
    // tones
    for (y = y0; y <= y1; y++) for (x = x0; x <= x1; x++) {
      i = y * w + x; k = K[i]; T[i] = -1; if (k < 0) continue;
      var Mt = MATS[G.m[i]], fn = Mt.fin, tx = G.t[i], v = D[i], line = -1; z = Zb[i];
      for (e = 0; e < 4; e++) { // where a nearer shape overlaps, the pixel behind it carries the contour
        var nx = x + (e === 0 ? -1 : e === 1 ? 1 : 0), ny = y + (e === 2 ? -1 : e === 3 ? 1 : 0); if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        j = ny * w + nx; if (K[j] >= 0 && (K[j] !== k ? Q[j] > Q[i] : Zb[j] - z > 2.5 + ts)) { line = e; break; }
      }
      if (tx === 1 || tx === 8) { // the edge of a shadow runs out in locks of fur
        F = G.fl[Q[i]]; if (F) { s = F[2] ? G.u[i] : -0.8 * G.u[i] + 0.6 * G.v[i]; c = F[2] ? G.v[i] : 0.6 * G.u[i] + 0.8 * G.v[i]; am = lock(s, c, 6.5 * ts, 3.8 * ts); j = (y - Math.round(F[1] * am)) * w + x - Math.round(F[0] * am); if (j >= 0 && j < n && K[j] === k) v = D[j]; }
      } else if (facet[i]) { fo = FS[facet[i]]; v = fo[0] / fo[1] + (facet[i] % 9 - 4) * 0.035; }
      var tn = toneOf(v, fn);
      for (s = 1; s <= 8 * ts; s++) { // cast shadow: the form shading itself, and a contact shadow under nearer shapes
        nx = Math.round(x + s * SX); ny = Math.round(y + s * SY); if (nx < 0 || ny < 0 || nx >= w || ny >= h) break; j = ny * w + nx; if (K[j] < 0) continue;
        if (K[j] === k ? Zb[j] > z + s * 0.85 + 1 : Q[j] > Q[i] && s <= 1.6 * ts + 1) { if (tn < 3 || tn > 5) tn = 3; else if (tn === 3) tn = 4; break; }
      }
      if (G.s[i] && tn < 5) tn = Math.max(0, Math.min(4, tn + G.s[i]));
      if (fn !== GLOW) tn = grain(tx, G.u[i], G.v[i], tn, ts, i, facet, w);
      W.e[i] = line >= 0 ? 1 : 0;
      T[i] = tn;
    }
    // clean clusters: a tone that stands alone joins its neighbours
    for (var pass = 0; pass < 2; pass++) for (y = Math.max(1, y0); y <= Math.min(h - 2, y1); y++) for (x = Math.max(1, x0); x <= Math.min(w - 2, x1); x++) {
      i = y * w + x; if (T[i] < 0 || T[i] === 7) continue;
      var t0 = T[i], sm = 0, o1 = -1, c1 = 0, c2 = 0; k = K[i];
      for (e = 0; e < 8; e++) { j = i + (e === 0 ? -1 : e === 1 ? 1 : e === 2 ? -w : e === 3 ? w : e === 4 ? -w - 1 : e === 5 ? -w + 1 : e === 6 ? w - 1 : w + 1); if (K[j] !== k) continue; if (T[j] === t0) sm += e < 4 ? 2 : 1; else if (e < 4) { if (o1 < 0 || T[j] === o1) { o1 = T[j]; c1++; } else c2++; } }
      if (sm <= 2 && c1 >= 2 && c1 > c2) T[i] = o1;
    }
    // sparks, drops and motes: a small mark that floats free of the body is light, and light has no contour
    for (i = y0 * w, e = (y1 + 1) * w; i < e; i++) {
      if (G.d[i] < 0 || G.d[i] >> 24 || K[i] >= 0) continue;
      var isl = [i], own = false; G.d[i] |= 1 << 25;
      for (s = 0; s < isl.length; s++) for (r = 0; r < 8; r++) { j = isl[s] + [-1, 1, -w, w, -w - 1, -w + 1, w - 1, w + 1][r]; if (j < 0 || j >= n) continue; if (K[j] >= 0) own = true; else if (G.d[j] >= 0 && !(G.d[j] >> 24)) { G.d[j] |= 1 << 25; isl.push(j); } }
      if (!own && isl.length <= 9 * ts) for (s = 0; s < isl.length; s++) G.d[isl[s]] |= 1 << 24;
    }
    var hw = Math.max(1, Math.min(w >> 1, Math.max(w / 2 - G.x0, G.x1 + 1 - w / 2) + 2 | 0)), lx = (w >> 1) - hw, top = Math.max(0, Math.min(foot - 1, G.y0 - 2)), low = Math.max(0, Math.min(h, G.y1 + 3) - foot), cw = hw * 2;
    var cv = S().canvas(cw, foot + low - top), cx = cv.getContext('2d'), img = cx.createImageData(cw, foot + low - top), o = img.data, D = G.d; cv.low = low;
    x0 = Math.max(x0, lx); x1 = Math.min(x1, lx + cw - 1); y0 = Math.max(y0, top); y1 = Math.min(y1, foot + low - 1);
    function put(c, a) { var i = ((y - top) * cw + x - lx) * 4; o[i] = c >> 16 & 255; o[i + 1] = c >> 8 & 255; o[i + 2] = c & 255; o[i + 3] = a || 255; }
    function ink(j) { return j >= 0 && (K[j] >= 0 || D[j] >= 0 && !(D[j] & 1 << 24)); }
    for (y = y0; y <= y1; y++) for (x = x0; x <= x1; x++) {
      i = y * w + x; var mark = D[i], see = mark < 0 ? 0 : mark >> 26 & 3; // see: how thick the haze over this pixel is
      if (mark >= 0 && !see) { put(mark); continue; }
      if (K[i] < 0) { // the contour outside: a tinted near-black, softer where the light grazes it
        var up = y > 0 ? i - w : -1, dn = y < h - 1 ? i + w : -1, lf = x > 0 ? i - 1 : -1, rt = x < w - 1 ? i + 1 : -1;
        j = ink(dn) ? dn : ink(lf) ? lf : ink(rt) ? rt : ink(up) ? up : -1;
        if (j < 0) c = -1; else if (K[j] < 0) { c = D[j]; c = (c >> 16 & 255) * 0.3 + 8 << 16 | (c >> 8 & 255) * 0.26 + 6 << 8 | (c & 255) * 0.32 + 16; } else c = MATS[G.m[j]].out;
        if (c >= 0 && Q[j] > Q[i]) see = 0; // the haze was there first: the body stands in front of it
      } else {
        Mt = MATS[G.m[i]]; tn = T[i]; fn = Mt.fin;
        if (W.e[i]) c = Mt.seam ? Mt[5] : tn <= 1 ? Mt[3] : tn === 2 ? Mt[4] : Mt[5]; // inside lines stay in the body's own colour
        else {
          if (y > 0 && K[i - w] < 0 && D[i - w] < 0) { if (tn > 0 && tn < 4 && fn !== GOO) tn--; } // the lit upper edge
          else if (y < h - 1 && K[i + w] < 0 && tn >= 3 && tn < 5) tn = 6; // light off the ground
          c = Mt[tn];
        }
      }
      if (see) { if (c < 0) put(mark, SEE[see]); else put(blend(c, mark, SEE[see] / 255)); } else if (c >= 0) put(c);
    }
    cx.putImageData(img, 0, 0); return cv;
  }
  // surface grain, laid over a tone in whole clusters and only where the light turns, so broad planes stay quiet
  function grain(c, u, v, t, ts, i, facet, w) {
    var a, b, r, hs;
    if (c === 2) { // scales: rows of overlapping arcs that fade in patches
      a = 5 * ts; b = 3.4 * ts; r = Math.floor(v / b); if (t === 0 || t > 3 || qhash(Math.floor(u / (a * 2.5)), Math.floor(v / (b * 3))) % 5 < 2) return t;
      var cu = ((u + (r & 1 ? a / 2 : 0)) % a + a) % a / a * 2 - 1, cv = ((v % b) + b) % b;
      return Math.abs(cv - (b - 1) * Math.sqrt(Math.max(0, 1 - cu * cu * 0.92))) < 0.55 ? t + 1 : t;
    }
    if (c === 3) { // the lip of a rock face catches light, some joints open into cracks
      if (!facet[i] || !facet[i - w] || !facet[i - 1]) return t;
      if (facet[i - w] !== facet[i]) return (facet[i] + facet[i - w]) % 4 === 0 ? Math.min(4, t + 2) : t > 0 && t < 4 ? t - 1 : t;
      if (facet[i - 1] !== facet[i] && (facet[i] + facet[i - 1]) % 3 === 0) return Math.min(4, t + 1);
      return t;
    }
    if (c === 4) { // warts: a lit bump over its own shadow
      a = 6 * ts; r = Math.floor(v / a); b = Math.floor(u / a); hs = qhash(b, r); if (hs % 3) return t;
      var wu = u - b * a - 1 - hs % 3, wv = v - r * a - 1 - (hs >>> 4) % 3, rd = 0.9 + ts * 0.6;
      return wu * wu + wv * wv < rd * rd ? Math.max(0, Math.min(t, 3) - 1) : wu * wu + (wv - 1.2) * (wv - 1.2) < rd * rd + 0.6 ? Math.min(4, t + 1) : t;
    }
    if (c === 5) { a = Math.max(4, Math.round(4 * ts)); r = ((u % a) + a) % a; return r < 1 ? Math.min(4, t + 2) : r < 2 ? Math.max(0, t - 1) : t; } // body rings: a groove with a lit lip
    if (c === 6) { // bark: long broken grooves with a lit ridge beside them
      a = Math.round(3.4 * ts); r = ((v % a) + a) % a; hs = qhash(Math.floor(u / (7 * ts)), Math.floor(v / a));
      return r < 1 ? (hs % 4 ? Math.min(4, t + 1) : t) : r < 2 && t > 0 && t < 4 && hs % 3 === 0 ? t - 1 : t;
    }
    if (c === 7) { // leaves: clumps with a lit crown over a dark hollow
      a = 6 * ts; b = 5 * ts; r = Math.floor(v / b); hs = Math.floor((u + (r & 1 ? a / 2 : 0)) / a); var lu = ((u + (r & 1 ? a / 2 : 0)) - hs * a) / a * 2 - 1, lv = (v - r * b) / b, q = lv - 0.25 - lu * lu * 0.5 + (qhash(hs, r) % 5 - 2) * 0.07;
      return q < -0.12 ? Math.min(4, t + 1) : q < 0.2 ? Math.max(0, t - 1) : t;
    }
    if (c === 9) { // pitted stone
      a = 7 * ts; r = Math.floor(v / a); b = Math.floor(u / a); hs = qhash(b, r); if (hs % 3) return t;
      wu = u - b * a - 2 - hs % 3; wv = v - r * a - 2 - (hs >>> 4) % 3; return wv >= 0 && wv < 1.4 && Math.abs(wu) < 1.6 ? Math.min(4, t + 2) : wv >= 1.4 && wv < 2.4 && Math.abs(wu) < 1.6 ? Math.max(0, t - 1) : t;
    }
    return t;
  }

  // ---------------- species ----------------
  // first match wins: which kind of body draws it where the name's ecology says otherwise, its base colour, eyes, accent, 1 for a machine
  var RULES = [
    [/보어/, 'beast', '#624034'], [/프로스트 울프/, 'beast', '#b0bccb'], [/파이어 하운드/, 'beast', '#352322'], [/아이스 스카이 늑대/, 'beast', '#bfe0f0'], [/스카이 울프|스카이 늑대/, 'beast', '#7a8ca8'], [/하수인/, 'beast', '#56657e'],
    [/울프|늑대|하운드/, 'beast', '#6a5a4a'], [/혼드 불|불$/, 'beast', '#4a302a'], [/판테르/, 'beast', '#1c2433'], [/타이거/, 'beast', '#c2662f'], [/레오파드/, 'beast', '#b0bccb'], [/고트/, 'beast', '#d6dee7'],
    [/부두 랫/, 'beast', '#425068'], [/랫|(?<!박)쥐/, 'beast', '#7d5442'], [/몰러/, 'beast', '#352322'], [/화산 살라만다/, 'beast', '#24181a'], [/살라만다/, 'beast', '#1c2433'], [/(?<!블)리자드/, 'beast', '#b98a68'],
    [/유적 수호수/, 'beast', '#b98a68'], [/제단 수호수/, 'beast', '#d6dee7'], [/알비노 페가수스/, 'beast', '#f4f7fa'], [/페가수스/, 'beast', '#56657e'], [/그리폰 로열 가드/, 'beast', '#b98a68'], [/선가드 그리폰/, 'beast', '#d8ae88'],
    [/그리폰/, 'beast', '#7d5442'], [/머드 록키/, 'beast', '#7d5442'], [/트레저 미믹|미믹/, 'chest'], [/록 페이커/, 'golem'], [/마그마 로드/, 'beast', '#24181a'], [/인페르노 베히모스/, 'beast', '#352322'], [/디멘션 왜퍼/, 'beast', '#36195a'],
    [/베히모스|제단/, 'beast', '#7d5442'], [/레서 드래곤/, 'dragon', '#3f804c', null, '#c2662f'], [/디멘션 드래곤/, 'dragon', '#2b2140', '#ff6fc8', '#7c41a8'], [/천상룡/, 'dragon', '#e8e2d4', '#6fe4dc', '#ffd36b'],
    [/와이번/, 'dragon', '#5a6272', null, '#9a6c52'], [/볼케이노 드레이크/, 'dragon', '#463a4e', null, '#ff8a3d'], [/주니어 히드라/, 'serpent', '#3f7a6a'], [/다두사/, 'serpent', '#2f5a2a', '#ffd36b'],
    [/시저 웜/, 'serpent', '#b04a60'], [/데저트 웜/, 'serpent', '#c89a64'], [/스토커 웜/, 'serpent', '#a8788e'], [/데스 웜/, 'serpent', '#a8323a'], [/블러드 리치/, 'serpent', '#5a1222', '#ffd36b'],
    [/슬러지 리치/, 'serpent', '#4a5a32'], [/파이톤/, 'serpent', '#55703a', '#ffd36b'], [/라미아/, 'serpent', '#7c41a8', '#ffd36b'], [/워터 스카이 뱀/, 'serpent', '#2f6aa8', '#ffd36b'], [/뱀장어/, 'serpent', '#2a3a2a'],
    [/고스트 레비아탄/, 'serpent', '#8d9bb0', '#6fe4dc'], [/레비아탄/, 'serpent', '#18357a'], [/루키 슬라임/, 'slime', '#52b85a'], [/슬러지 몬스터/, 'slime', '#8a3aa8', '#bfe08e'], [/스톤 슬라임/, 'slime', '#c8925a'],
    [/레프리콘 쉘/, 'bug', '#5aa04a'], [/코코넛 크랩/, 'bug', '#4b4f8c'], [/서브마린 크랩/, 'bug', '#3f6e7a'], [/마그마 벤트 크랩/, 'bug', '#3a3238', '#ffb24a'], [/리버 크랩/, 'bug', '#7a6a3a'], [/아쿠아 거대 거미/, 'bug', '#3a3430', '#7ab8ff'],
    [/바위 껍질 거미/, 'bug', '#6b5e50', '#ff5a3a'], [/루미너스 스파이더/, 'bug', '#2e2848', '#9ff8ff'], [/암벽 거미/, 'bug', '#a49c8e', '#141a26'], [/리치 토드/, 'bug', '#6b7a48'], [/머드 모스터/, 'bug', '#34384a', '#ffd36b'],
    [/워터 크롤러/, 'bug', '#4f7a5a', '#ffd36b'], [/어비스 크롤러/, 'bug', '#a097b4', '#141a26'], [/켈프 크롤러/, 'bug', '#2f5a5a', '#ffd36b'], [/텀블러/, 'golem'], [/자이언트 배트/, 'bird', '#5a3a2e'], [/갱도 박쥐/, 'bird', '#4a4550'],
    [/케이브 배트/, 'bird', '#b8a8a4'], [/에코 배트/, 'bird', '#4a3a6a', '#7ab8ff'], [/브로큰 골렘/, 'golem', '#7a8698', '#6fe4dc'], [/타락한 정령 가디언/, 'golem', '#3a3150', '#f4f7fa'], [/아이스 가고일/, 'golem', '#a8d0e4', '#e8fbff'],
    [/글레이셜 골렘/, 'golem', '#9bd8f0', '#e8fbff'], [/아이스 가디언/, 'golem', '#a8e0f4', '#e8fbff'], [/툼 가드/, 'golem', '#c9a074', '#ffd36b'], [/썬 파이어 골렘/, 'golem', '#3a2a2a', '#fff0a8'],
    [/블랙 가고일/, 'golem', '#2a2f3e', '#ef5a45'], [/오닉스 골렘/, 'golem', '#2e2838', '#c48bff'], [/파이어 스미스 골렘/, 'golem', '#4a4550', '#ffb24a'], [/포지 가드/, 'golem', '#2c2630', '#ffb24a'],
    [/라이트 가드 골렘/, 'golem', '#e8e2d4', '#fff0a8'], [/스톰 가고일/, 'golem', '#5a6a84', '#fff0a8'], [/록키 가드/, 'golem', '#a4825a', '#ffb24a'], [/크리스탈 가드/, 'golem', '#6a5a7e', '#ff6fc8'],
    [/프리즘 골렘/, 'golem', '#d6c4ff', '#f4f7fa'], [/레이크 가드/, 'golem', '#566e72', '#6fe4dc'], [/레인보우 가고일/, 'golem', '#7a6a96', '#ff6fc8'], [/결정의 수호자/, 'golem', '#5e5470', '#ff6fc8'],
    [/디펙트 스미스 골렘/, 'golem', '#6a4a3a', '#ffb24a'], [/폭주한 자동인형/, 'golem', '#b07a3a', '#ef5a45', null, 1], [/윈드 가고일/, 'golem', '#c4d2de', '#6fe4dc'], [/은신처 방어 봇/, 'golem', '#8d9bb0', '#ef5a45', null, 1],
    [/스카이 가고일/, 'golem', '#dce6f2', '#3f80e0'], [/템페스트 가디언/, 'golem', '#9fb4cc', '#f4f7fa'], [/로열 가드 골렘/, 'golem', '#d6dee7', '#6fe4dc'], [/로열 가드 오토마톤/, 'golem', '#c8d0dc', '#6fe4dc', null, 1],
    [/고대 오토마톤/, 'golem', '#b8743a', '#6fe4dc', null, 1], [/피크 가고일/, 'golem', '#7a8494', '#ffb24a'], [/가드 골렘/, 'golem', '#7a8698', '#6fe4dc'], [/미스트 팬텀/, 'ghost', '#b0bccb', '#6fe4dc'],
    [/레인보우 팬텀/, 'ghost', null, '#ffd36b'], [/프리즘 미라지/, 'ghost', null, '#ff6fc8'], [/수몰된 주민 망령/, 'ghost', '#5f8a86', '#bff8ff'], [/죽음의 심해 스펙터/, 'ghost', '#2c3e5a', '#6fe4dc'],
    [/물에 잠긴 숲의 정령/, 'ghost', '#4f7f62', '#bfe08e'], [/타락한 구름 정령/, 'ghost', '#4a4060', '#d36bff'], [/무덤 지기 망령/, 'ghost', '#7a7468', '#ffd36b'], [/아이스 레이스/, 'ghost', '#7cc4e0', '#e8fbff'],
    [/스카이 레이스/, 'ghost', '#e8eef4', '#3f80e0'], [/신관 망령/, 'ghost', '#c8c0a8', '#fff0a8']
  ];
  var EYE = { fire: '#ffd36b', ice: '#bff8ff', poison: '#bfe08e', dark: '#ff6fc8', holy: '#fff0a8', water: '#7ab8ff', wind: '#f4f7fa', earth: '#ffb24a', crystal: '#ff6fc8', none: '#ef5a45' };
  function spec(cls) {
    if (specs[cls.name]) return specs[cls.name];
    var n = cls.name, el = cls.element, sp = { body: cls.body, el: el, col: cls.palette[0], acc: cls.palette[1], eye: EYE[el] || '#ef5a45' }, q = null, k;
    for (k = 0; k < kit.folk.length && !sp.make; k++) if (kit.folk[k][0].test(n)) sp.make = kit.folk[k][1];
    if (sp.make) sp.body = 'folk'; else for (k = 0; k < RULES.length && !q; k++) if (RULES[k][0].test(n)) { q = RULES[k]; sp.body = q[1]; sp.metal = q[5]; }
    q = q || []; if (sp.body === 'humanoid' || sp.body === 'undead') { sp.body = 'folk'; sp.make = kit.folk[0][1]; } if (sp.body === 'titan') sp.body = 'brute'; if (sp.body === 'boss_dragon') sp.body = 'dragon';
    sp.col = q[2] || (el !== 'none' ? sp.col : sp.body === 'ghost' ? '#8d9bb0' : sp.body !== 'slime' ? sp.col : /플랜트/.test(n) ? '#3f804c' : /타임/.test(n) ? '#3f80e0' : '#5c9e56');
    sp.eye = q[3] || (el === 'none' && sp.body === 'ghost' ? '#6fe4dc' : sp.eye); sp.acc = q[4] || sp.acc;
    if (/아이스|프로스트|스노우|블리자드|빙결|글레이셜/.test(n)) sp.frost = 1;
    if (/라바|마그마|파이어|볼케이노|인페르노|썬 파이어|스미스|포지/.test(n)) sp.lava = 1;
    return (specs[n] = sp);
  }
  // body drawers: (0, spec, W, H, anim, i, n) at the final pixel size. Each file hooks its species in by name; a name none of them knows
  // borrows the looks of a cousin
  var COUSIN = { beast: '포레스트 울프', bird: '케이브 배트', bug: '워터 크롤러', chest: '트레저 미믹', core: '절대공허 아페이론', dragon: '와이번', fish: '리프 샤크', ghost: '아이스 레이스', golem: '브로큰 골렘', kraken: '자이언트 스퀴드', plant: '트랜블링 부시', serpent: '스왐프 파이톤', slime: '루키 슬라임' }, DRAW = {};
  Object.keys(COUSIN).forEach(function (b) { DRAW[b] = function (x, P, W, H, anim, i, n) { P.name = COUSIN[b]; DRAW[b](x, P, W, H, anim, i, n); }; });

  // ---------------- what the drawers build with ----------------
  // wind-up / recoil (-), strike (+); the first strike frame overshoots (a > 1): pounce peak, hop apex, slam impact
  function atkK(anim, i) { return anim === 'atk' ? [-0.3, -0.6, -0.85, -1, 1.2, 1, 0.7, 0.4, 0.1][i] : anim === 'hurt' ? [-1.3, -1, -0.6, -0.25][i] : 0; }
  function dust(x, X, Y, n, u, col) { // impact debris: chips of three sizes, never larger than a pebble
    for (var d = 0; d < n; d++) { var s = Math.max(1, Math.min(3, Math.round(u * [1.7, 1, 1.3][d % 3]))), cx = X + (d - n / 2) * 2.5 * u, cy = Y - ((d * 7) % 5) * u, c = d % 2 ? col : '#cfc6b4'; if (s < 3) rc(x, cx, cy, s, s, c); else { rc(x, cx - 1, cy, 3, 1, c); rc(x, cx, cy - 1, 1, 3, c); } }
  }
  function dst(p, q) { var dx = q[0] - p[0], dy = q[1] - p[1]; return Math.sqrt(dx * dx + dy * dy); }
  function ang2(p, q) { return Math.atan2(q[1] - p[1], q[0] - p[0]); }
  function gline(x, p, q, col) { var n2 = Math.max(1, Math.ceil(dst(p, q))); for (var k = 0; k <= n2; k++) px(x, p[0] + (q[0] - p[0]) * k / n2, p[1] + (q[1] - p[1]) * k / n2, col); }
  function gbolt(x, p, q, seed, i) { // a lightning arc, re-forked every frame
    var n2 = Math.max(2, Math.round(dst(p, q) / 3)), pr = p, nx = -(q[1] - p[1]) / (dst(p, q) || 1), ny = (q[0] - p[0]) / (dst(p, q) || 1);
    for (var k = 1; k <= n2; k++) { var b = mix(p, q, k / n2), j = k < n2 ? ((qhash(seed + i * 31, k) % 5) - 2) * 1.1 : 0, nb = [b[0] + nx * j, b[1] + ny * j]; gline(x, pr, nb, k % 3 ? '#fff0a8' : '#f4f7fa'); pr = nb; }
  }
  // a lump of smoke or foam: scalloped, lit from the upper front, see-through at the rim (all through when thin)
  function puff(x, X, Y, r, col, thin) {
    var hi = S().shade(col, 0.26), lo = S().shade(col, -0.2), m = Math.ceil(r), rim = r < 2.5 ? 0 : Math.max(1, r * 0.16); X = Math.round(X); Y = Math.round(Y);
    for (var yy = -m; yy <= m; yy++) for (var xx = -m; xx <= m; xx++) {
      var d = Math.sqrt(xx * xx + yy * yy), R = r < 3 ? r : r * (0.82 + 0.2 * Math.abs(Math.sin(Math.atan2(yy, xx) * 2.5 + 0.9))); if (d > R) continue;
      var a = xx / r - 0.22, b = yy / r + 0.34, e = xx / r - 0.1, f = yy / r + 0.2, c = r < 2 ? col : a * a + b * b < 0.17 ? hi : e * e + f * f > 0.72 ? lo : col;
      if (thin || d > R - rim) haze(X + xx, Y + yy, c); else px(x, X + xx, Y + yy, c);
    }
  }
  function bez(p0, c1, c2, p3, m) { var o = []; for (var j = 0; j <= m; j++) { var q = j / m, w = 1 - q; o.push([w * w * w * p0[0] + 3 * w * w * q * c1[0] + 3 * w * q * q * c2[0] + q * q * q * p3[0], w * w * w * p0[1] + 3 * w * w * q * c1[1] + 3 * w * q * q * c2[1] + q * q * q * p3[1]]); } return o; }
  function speed(x, X, Y, len, gap) { for (var k = -1; k <= 1; k++) rc(x, X - len * (1 + Math.abs(k) * 0.3), Y + k * gap, len * (1 - Math.abs(k) * 0.35), 1, k ? '#d6dee7' : '#f4f7fa'); }
  function qcrs(a, b, c, d, t) { var t2 = t * t; return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t2 * t); }
  function qhash(a, b) { return ((a * 73856093) ^ (b * 19349663)) >>> 0; }
  // a rotated frame: local (dx, dy) turned by ang about the local pivot (px, py), placed at (ox, oy); inv maps back
  function qframe(ox, oy, ang, px0, py0) {
    var px1 = px0 || 0, py1 = py0 || 0, c = Math.cos(ang), s = Math.sin(ang);
    var F = function (dx, dy) { dx -= px1; dy -= py1; return [ox + px1 + dx * c - dy * s, oy + py1 + dx * s + dy * c]; };
    F.inv = function (X, Y) { var dx = X - ox - px1, dy = Y - oy - py1; return [px1 + dx * c + dy * s, py1 - dx * s + dy * c]; };
    F.a = ang; return F;
  }

  // ---------------- public ----------------
  var BODYFIN = { golem: STONE, slime: GOO, kraken: GLOSS, fish: GLOSS, bug: GLOSS, core: STONE, brute: SKIN, dragon: SKIN, serpent: SKIN, folk: SKIN };
  // room to draw in, in heights: enough for the longest reach of an attack (what is not used is trimmed off again)
  var SIZE = { folk: [2.8, 1.8], chest: [2.8, 1.7], beast: [3, 1.95], dragon: [3.6, 2], serpent: [3.6, 1.8], bird: [3, 1.7], bug: [2.6, 1.7], fish: [3.4, 1.7], plant: [3, 1.7], kraken: [4, 1.8], core: [3, 1.6], ghost: [2.8, 1.75], golem: [2.8, 1.75], brute: [2.8, 1.7], slime: [3.2, 1.7] };
  function sprite(cls, hpx, anim, idx, grade, night) {
    var P = spec(cls); P.name = cls.name;
    var nf = NF[anim] || 6, i = ((idx % nf) + nf) % nf, H = Math.max(10, Math.round(hpx)), key = cls.name + '|' + H + anim + i + (grade >= 4 ? 'g' : '') + (night ? 'n' : '');
    if (cache[key]) return cache[key];
    var dim = SIZE[P.body], W = Math.round(H * dim[0]) + 8, CH = Math.round(H * dim[1]) + 6, low = Math.round(H * (cls.flying ? 0.5 : P.body === 'fish' || /새끼/.test(cls.name) ? 0.25 : 0)), c, x; // low: a flier's tail and a swimmer's jaw may hang below where it would stand
    BLINK = (anim === 'idle' && i === 6) || anim === 'hurt'; CUR = P; FIN = BODYFIN[P.body] || 0; if (P.metal) FIN = METAL; G = gbuf(W, CH + low, 4, CH - H - 3, H); G.sm = Math.max(2, H * 0.055); ZB = 0; SEP = false;
    DRAW[P.body](0, P, W - 8, H, anim, i, nf);
    c = paint(CH); G = null; ZB = 0; SEP = false; BLINK = false; FIN = 0;
    if (night || grade >= 4) { x = c.getContext('2d'); x.globalCompositeOperation = 'source-atop'; x.fillStyle = night ? 'rgba(40,16,80,0.34)' : 'rgba(255,220,120,0.14)'; x.fillRect(0, 0, c.width, c.height); x.globalCompositeOperation = 'source-over'; }
    return keep(key, c);
  }
  // the same clay for people (client/figure.js): begin() opens one reused buffer, the shapes go in back to front, end() lights them onto a canvas
  var person = null;
  var clay = {
    begin: function (w, h, H) {
      if (!person || person.w !== w || person.h !== h) person = gbuf(w, h, 0, 0, H); else { person.k.fill(-1); person.d.fill(-1); person.seq = person.zmax = 0; person.tex = {}; }
      G = person; ZB = 0; SEP = false; CUR = { body: 'person' };
    },
    end: function (cv) { resolve(cv); G = null; ZB = 0; SEP = false; },
    blob: blob, tube: tube, box: box, poly: poly, rc: rc, px: px, front: Z, sep: function (on) { SEP = !!on; }, tex: function (M, t) { G.tex[matId(M)] = t; }, rim: rimTint
  };
  function count(cls, anim) { return anim === 'run' && !(O.DATA.shapes[cls.name] || [])[3] ? 0 : NF[anim]; } // frames of a cycle; not every drawer knows a run
  // what the drawers in other files (client/giants.js ...) build with
  var kit = {
    folk: [], draw: DRAW, ramp: ramp, finish: finish, lined: lined, shade: function (c, a) { return S().shade(c, a); }, FUR: FUR, SKIN: SKIN, GLOSS: GLOSS, METAL: METAL, GOO: GOO, GLOW: GLOW, STONE: STONE,
    form: form, fold: fold, groove: groove, patch: patch, bone: bone, sub: sub, frame: qframe, coat: function (M, t) { G.tex[matId(M)] = t; return M; },
    tube: tube, rc: rc, px: px, Z: Z, blink: function () { return BLINK; }, ik: ik, step: step, atkK: atkK, mix: mix, dst: dst, ang: ang2, line: gline, bolt: gbolt, slash: slash, streak: streak, lit: lit, dust: dust,
    speed: speed, puff: puff, haze: haze, bez: bez, front: function (d) { ZB = G.zmax + (d || 3); }, level: function (z) { ZB = z || 0; }
  };
  return { sprite: sprite, spec: spec, count: count, NF: NF, clay: clay, kit: kit };
});
