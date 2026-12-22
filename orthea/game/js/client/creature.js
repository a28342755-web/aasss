// Procedural monsters in the same pixel style as the character rig: shaded body parts on five-step ramps, animated per
// body type (quadruped gaits, wing beats, slithering, scuttling, tentacles, wobbling slimes, swaying plants, floating
// wraiths, heavy golem steps), species features read from the plan's monster names (tusks, horns, manes, stripes, spikes,
// shells, claws, extra heads, crystals, moss, lava cracks), glowing eyes and element accents, then the shared rim light,
// outline and palette. Frames are drawn at their on-screen size, so pixels stay crisp. Humanoid monsters (bandits,
// skeletons, knights, sirens ...) are drawn by the character rig with a monster look. Facing right; the caller mirrors.
var O = globalThis.O || (globalThis.O = {});

O.creature = O.part('O.creature=', function () {
  var cache = {}, cachePx = 0, specs = {}, BLINK = false, EYEH = 0;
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
  // golems: every shape is its own chunk, so seams separate the stones instead of one merged clay mass
  var SEP = false;
  function massOf(mat) { return SEP ? 2e6 + G.seq : mat; }
  function lined(M, col) { var L = {}; for (var k in M) L[k] = M[k]; L.line = col; return L; } // a material whose seams glow (lava, crystal, holy)
  function mix(p, q, k) { return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; }
  function decal(X, Y, col) { X += G.ox; Y += G.oy; if (X < 0 || Y < 0 || X >= G.w || Y >= G.h) return; var i = Y * G.w + X; G.d[i] = hexI(col); if (G.k[i] < 0) G.q[i] = ++G.seq; if (X < G.x0) G.x0 = X; if (X > G.x1) G.x1 = X; if (Y < G.y0) G.y0 = Y; if (Y > G.y1) G.y1 = Y; }
  function rc(x, X, Y, w, h, col) { X = Math.round(X); Y = Math.round(Y); w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h)); for (var yy = Y; yy < Y + h; yy++) for (var xx = X; xx < X + w; xx++) decal(xx, yy, col); }
  function px(x, X, Y, col) { decal(Math.round(X), Math.round(Y), col); }
  function lit(X, Y, col) { X = Math.round(X); Y = Math.round(Y); decal(X, Y, col); X += G.ox; Y += G.oy; if (X >= 0 && Y >= 0 && X < G.w && Y < G.h) G.d[Y * G.w + X] |= 1 << 24; } // light, not matter: no contour round it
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
  // texture by body: 1 fur strands, 2 scale rows (also feathers, leaves), 3 stone cracks, 4 warts and suckers
  function texOf(tex) {
    if (!tex) return 0; var P = CUR, b = P.body;
    return b === 'golem' ? (P.metal ? 0 : 3) : b === 'bug' ? (P.toad ? 4 : P.spider ? 1 : 0) : b === 'beast' ? (P.scale ? 2 : P.stone ? 3 : 1) : b === 'brute' ? (/딥 포레스트/.test(P.name) ? 6 : /트롤/.test(P.name) ? 4 : /티폰/.test(P.name) ? 2 : /예티|미노/.test(P.name) ? 1 : /자이언트/.test(P.name) ? 3 : 0) : b === 'kraken' ? 4 : b === 'core' || b === 'slime' ? 0 : 2;
  }
  // ellipsoid of clay; the optional belly band is its own material on the same mass
  function blob(x, cx, cy, rx, ry, M, belly, tex, cut) {
    rx = Math.max(1, rx); ry = Math.max(1, ry); G.seq++;
    var mat = matId(M), mass = massOf(mat), bm = belly ? matId(ramp(belly)) : mat, T = texOf(tex) || G.tex[mat] || 0, rz = Math.min(rx, ry) * 0.9 + 0.5, Ry = Math.round(ry), sd = (G.seq * 5) & 7; G.fl[G.seq] = COAT;
    if (T) G.tex[mat] = T;
    for (var yy = -Ry; yy <= (cut === undefined ? Ry : Math.round(cut * ry)); yy++) { // cut: a flat underside at that fraction of ry (a dome)
      var w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (yy * yy) / (ry * ry))));
      for (var xx = -w; xx <= w; xx++) {
        var lx = xx / rx, ly = yy / ry, q = Math.min(1, lx * lx + ly * ly);
        var ib = belly && ly > 0.4 && Math.abs(lx) < 0.8;
        shape(Math.round(cx + xx), Math.round(cy + yy), rz * Math.sqrt(1 - q * 0.95), ib ? bm : mat, mass, ib && G.tex[bm] !== undefined ? G.tex[bm] : T, xx + sd, yy + sd);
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
  function box(x, p, rx, ry, ang, M, tex) {
    rx = Math.max(1, rx); ry = Math.max(1, ry); G.seq++;
    var mat = matId(M), mass = massOf(mat), T = texOf(tex) || G.tex[mat] || 0, c = Math.cos(ang || 0), sn = Math.sin(ang || 0), rr = Math.min(rx, ry) * 0.45, mn = Math.min(rx, ry);
    var bw = Math.max(1.2, Math.min(3.5, mn * 0.3)), E = Math.ceil(Math.max(rx, ry) + 1), sd = (G.seq * 7) & 7;
    if (T) G.tex[mat] = T;
    for (var Y = Math.floor(p[1] - E); Y <= Math.ceil(p[1] + E); Y++) for (var X = Math.floor(p[0] - E); X <= Math.ceil(p[0] + E); X++) {
      var dx = X - p[0], dy = Y - p[1], lx = dx * c + dy * sn, ly = dy * c - dx * sn, qx = Math.abs(lx) - rx + rr, qy = Math.abs(ly) - ry + rr, ox = Math.max(qx, 0), oy = Math.max(qy, 0);
      var sdf = Math.sqrt(ox * ox + oy * oy) + Math.min(Math.max(qx, qy), 0) - rr;
      if (sdf > 0.3) continue;
      shape(X, Y, Math.min(bw, 0.5 - sdf) * 0.85 + (1 - (lx * lx) / (rx * rx) * 0.5 - (ly * ly) / (ry * ry) * 0.5) * mn * 0.12, mat, mass, T, Math.round(lx) + sd, Math.round(ly) + sd);
    }
    return mass;
  }
  // smear: the arc a heavy blow swept through, drawn on its impact frame, a white leading edge over a grey trail
  function smear(x, C, R, a1, span, w) {
    var a0 = a1 - span, nst = Math.ceil(span * R) + 2;
    for (var k = 0; k <= nst; k++) { var an = a0 + (a1 - a0) * k / nst, ww = Math.max(1, w * k / nst); for (var d = 0; d < ww; d++) px(null, C[0] + Math.cos(an) * (R - d), C[1] + Math.sin(an) * (R - d), d < 1 ? '#f4f7fa' : d < ww * 0.6 ? '#d6dee7' : '#8d9bb0'); }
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
  // a pointed lock of fur growing out of a mass: same material, so it merges into the clay and breaks the silhouette
  function tuft(x, X, Y, len, ang, w, M) { tube(x, [X, Y], [X + Math.cos(ang) * len, Y + Math.sin(ang) * len], w, 0.6, M); }
  // where a foot is at gait phase f: planted and sliding back through the stance, lifted and swung forward after it. At a run
  // it stands for less of the cycle (duty) and reaches out past its stance at both ends of the swing (over)
  function step(f, base, stride, lift, gy, duty, over) {
    f = ((f % 1) + 1) % 1; duty = duty || 0.58;
    if (f < duty) return [base + stride * (0.5 - f / duty), gy, 0];
    var p = (f - duty) / (1 - duty); return [base + stride * (p - 0.5) - (over || 0) * Math.sin(p * 2 * Math.PI), gy - lift * Math.sin(p * Math.PI), Math.sin(p * Math.PI)];
  }
  // topmost pixel of a mass in a column (local coordinates), for markings that follow the back line
  function topAt(X, mass) { var bx = Math.round(X) + G.ox; if (bx < 0 || bx >= G.w) return null; for (var y = 0; y < G.h; y++) if (G.k[y * G.w + bx] === mass) return y - G.oy; return null; }
  function onMass(X, Y, mass) { var bx = Math.round(X) + G.ox, by = Math.round(Y) + G.oy; return bx >= 0 && by >= 0 && bx < G.w && by < G.h && G.k[by * G.w + bx] === mass; }
  var LX = 0.3, LY = -0.745, LZ = 0.596, SX = 0.37, SY = -0.93; // key light from the upper front; the shadow march heads toward it
  var COAT = [-0.8, 0.6, 0]; // a coat lies back and down
  function resolve(cv) {
    if (CUR.body !== 'person') { paint(cv); return; }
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
  // eyes: closed on blink / hurt frames; large monsters get an iris, pupil and catch light
  function eye(x, X, Y, col, big) {
    if (BLINK) { rc(x, X - 1, Y + 1, big ? 3 : 2, 1, '#141a26'); return; }
    if (big && EYEH > 46) { rc(x, X - 1, Y - 1, 4, 3, col); rc(x, X + 1, Y, 1, 2, '#06070d'); px(x, X - 1, Y - 1, '#fff0a8'); return; }
    rc(x, X, Y, big ? 2 : 1, big ? 2 : 1, col); px(x, X + (big ? 1 : 0), Y, '#fff0a8');
  }
  // rim light in the creature's element colour on edges facing the sky, a little occlusion on edges facing the ground
  var RIM = { fire: '#ffb24a', ice: '#bff8ff', dark: '#b067d4', holy: '#fff0a8', water: '#7ab8ff', wind: '#f4f7fa', earth: '#d8ae88', crystal: '#ff6fc8', poison: '#bfe08e', none: '#d6dee7' };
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
  function paint(cv) {
    var w = G.w, h = G.h, n = w * h, K = G.k, Q = G.q, Zb = G.z, H = G.H, ts = Math.max(1, Math.min(2.4, Math.sqrt(H / 44))), W = work(n), x, y, i, j, e, r;
    var x0 = Math.max(0, G.x0 - 5), x1 = Math.min(w - 1, G.x1 + 5), y0 = Math.max(0, G.y0 - 5), y1 = Math.min(h - 1, G.y1 + 5);
    if (x1 < x0) return;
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
    }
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
    var D = W.d, T = W.t, facet = W.f, FS = {}, fade = 0.2 / Math.max(1, G.y1 - G.y0);
    for (y = y0; y <= y1; y++) for (x = x0; x <= x1; x++) {
      i = y * w + x; var k = K[i]; if (k < 0) continue;
      var z = Zb[i], zb = B[i], l = x > 0 && K[i - 1] === k, rr = x < w - 1 && K[i + 1] === k, u = y > 0 && K[i - w] === k, d = y < h - 1 && K[i + w] === k, dv = rr && l ? 2 : 1, dh = d && u ? 2 : 1;
      var gx = ((rr ? Zb[i + 1] : z) - (l ? Zb[i - 1] : z)) / dv, gy = ((d ? Zb[i + w] : z) - (u ? Zb[i - w] : z)) / dh;
      if (gx > 3) gx = 3; if (gx < -3) gx = -3; if (gy > 3) gy = 3; if (gy < -3) gy = -3;
      gx = gx * 0.45 + ((rr ? B[i + 1] : zb) - (l ? B[i - 1] : zb)) / dv * 0.85; gy = gy * 0.45 + ((d ? B[i + w] : zb) - (u ? B[i - w] : zb)) / dh * 0.85;
      D[i] = (-gx * LX - gy * LY + LZ) / Math.sqrt(gx * gx + gy * gy + 1) + 0.08 - fade * (y - G.y0);
      facet[i] = 0;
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
    var img = cv.getContext('2d').createImageData(w, h), o = img.data;
    function put(i, c) { o[i * 4] = c >> 16 & 255; o[i * 4 + 1] = c >> 8 & 255; o[i * 4 + 2] = c & 255; o[i * 4 + 3] = 255; }
    for (y = y0; y <= y1; y++) for (x = x0; x <= x1; x++) {
      i = y * w + x;
      if (G.d[i] >= 0) { put(i, G.d[i]); continue; }
      if (K[i] < 0) { // the contour outside: a tinted near-black, softer where the light grazes it
        var up = y > 0 ? i - w : -1, dn = y < h - 1 ? i + w : -1, lf = x > 0 ? i - 1 : -1, rt = x < w - 1 ? i + 1 : -1;
        j = dn >= 0 && (K[dn] >= 0 || G.d[dn] >= 0) ? dn : lf >= 0 && (K[lf] >= 0 || G.d[lf] >= 0) ? lf : rt >= 0 && (K[rt] >= 0 || G.d[rt] >= 0) ? rt : up >= 0 && (K[up] >= 0 || G.d[up] >= 0) ? up : -1;
        if (j < 0 || K[j] < 0 && G.d[j] & 1 << 24) continue;
        if (K[j] < 0) { c = G.d[j]; put(i, (c >> 16 & 255) * 0.3 + 8 << 16 | (c >> 8 & 255) * 0.26 + 6 << 8 | (c & 255) * 0.32 + 16); } else put(i, MATS[G.m[j]].out);
        continue;
      }
      Mt = MATS[G.m[i]]; tn = T[i]; fn = Mt.fin;
      if (W.e[i]) { put(i, Mt.seam ? Mt[5] : tn <= 1 ? Mt[3] : tn === 2 ? Mt[4] : Mt[5]); continue; } // inside lines stay in the body's own colour
      if (y > 0 && K[i - w] < 0 && G.d[i - w] < 0) { if (tn > 0 && tn < 4 && fn !== GOO) tn--; } // the lit upper edge
      else if (y < h - 1 && K[i + w] < 0 && tn >= 3 && tn < 5) tn = 6; // light off the ground
      put(i, Mt[tn]);
    }
    cv.getContext('2d').putImageData(img, 0, 0);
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

  // ---------------- species features from the plan's names ----------------
  var RULES = [
    [/보어/, 'beast', { kind: 'suid', col: '#624034', bel: '#7d5442', bristle: 1 }],
    [/프로스트 울프/, 'beast', { kind: 'canid', col: '#b0bccb', sad: '#6f7e96', bel: '#f4f7fa', tip: '#f4f7fa', mane: 1, crest: 1 }],
    [/파이어 하운드/, 'beast', { kind: 'canid', col: '#352322', sad: '#24181a', bel: '#624034', tip: '#ff8a3d', mane: 1, flameMane: 1 }],
    [/아이스 스카이 늑대/, 'beast', { kind: 'canid', col: '#bfe0f0', bel: '#f4f7fa', tip: '#e8fbff', mane: 1, wings: 'feather', wcol: '#bff8ff', wspan: 0.55, whm: 1.06, frostB: 1 }], // ice-feathered wings, frost on its breath
    [/스카이 울프|스카이 늑대/, 'beast', { kind: 'canid', col: '#7a8ca8', bel: '#e8eef4', tip: '#f4f7fa', mane: 1, whm: 1.1, bdm: 0.9, gale: 1 }], // rangy, wind combing its coat
    [/하수인/, 'beast', { kind: 'canid', col: '#56657e', bel: '#d6dee7', tip: '#f4f7fa', mane: 1, ruff: '#f4f7fa', blm: 1.08, whm: 1.05, gust: 1, eyeN: '#bff8ff' }], // the north wind's hound: storm coat, white ruff, a gale circling it
    [/울프|늑대|하운드/, 'beast', { kind: 'canid', col: '#6a5a4a', bel: '#b8a890', tip: '#d8ccb4', mane: 1 }],
    [/혼드 불|불$/, 'beast', { kind: 'bovid', col: '#4a302a', bel: '#624034' }],
    [/판테르/, 'beast', { kind: 'felid', col: '#1c2433', bel: '#263042' }],
    [/타이거/, 'beast', { kind: 'felid', col: '#c2662f', bel: '#f2cfa8', stripe: 1, mark: '#141a26' }],
    [/레오파드/, 'beast', { kind: 'felid', col: '#b0bccb', bel: '#f4f7fa', spot: 1, mark: '#323e53' }],
    [/고트/, 'beast', { kind: 'caprid', col: '#d6dee7', bel: '#f4f7fa', hcol: '#4a302a' }],
    [/부두 랫/, 'beast', { kind: 'murid', col: '#425068', bel: '#6f7e96', eyeN: '#bfe08e', bdm: 1.18, blotch: 1, mark: '#2c3444' }], // a fat, mangy dock rat
    [/랫|(?<!박)쥐/, 'beast', { kind: 'murid', col: '#7d5442', bel: '#b98a68', bdm: 0.88, crys: 1 }], // lean, ore crystals grown into its back
    [/몰러/, 'beast', { kind: 'talpid', col: '#352322', bel: '#4a302a' }],
    [/호크|레이븐/, 'bird', {}],
    [/화산 살라만다/, 'beast', { kind: 'saurian', col: '#24181a', bel: '#352322', blotch: 1, mark: '#ff8a3d', crest: '#c4323a', spit: 1, scale: 1, lava: 1, spineFire: 1 }],
    [/살라만다/, 'beast', { kind: 'saurian', col: '#1c2433', bel: '#263042', blotch: 1, mark: '#ffb24a', spit: 1, scale: 1 }],
    [/(?<!블)리자드/, 'beast', { kind: 'saurian', col: '#b98a68', bel: '#f2cfa8', bands: 1, mark: '#7d5442', frill: '#17787e', eyeN: '#6fe4dc', scale: 1 }],
    [/유적 수호수/, 'beast', { kind: 'guardian', col: '#b98a68', mane: '#7d5442', rune: 1, runec: '#ffd36b', stone: 1, mossy: 1 }],
    [/제단 수호수/, 'beast', { kind: 'guardian', col: '#d6dee7', mane: '#ffd36b', rune: 1, runec: '#7ab8ff', stone: 1, altar: 1 }], // white marble, gilded mane, a brazier on its back
    [/수호수|수호 짐승/, 'beast', { kind: 'guardian', col: '#8d9bb0', mane: '#6f7e96', rune: 1, stone: 1 }],
    [/알비노 페가수스/, 'beast', { kind: 'equid', col: '#f4f7fa', mane: '#f4f7fa', bel: '#f4f7fa', wings: 'feather', wcol: '#f4f7fa', eyeN: '#ef5a45', pink: 1, hcol: '#b77a5c' }],
    [/페가수스/, 'beast', { kind: 'equid', col: '#56657e', mane: '#141a26', bel: '#8d9bb0', wings: 'feather', wcol: '#8d9bb0', eyeN: '#ef5a45', hcol: '#141a26', storm: 1 }], // a storm-dark runaway, sparks in its wings
    [/그리폰 로열 가드/, 'beast', { kind: 'griffin', col: '#b98a68', fcol: '#f4f7fa', wings: 'feather', wcol: '#9a6c52', crown: '#ffd36b', barding: '#8a1f2e' }], // a royal caparison
    [/선가드 그리폰/, 'beast', { kind: 'griffin', col: '#d8ae88', fcol: '#f4f7fa', wings: 'feather', wcol: '#d8ae88', beakc: '#ffd36b', sun: '#ffd36b' }], // a sun disc behind its head
    [/그리폰/, 'beast', { kind: 'griffin', col: '#7d5442', fcol: '#b0a090', wings: 'feather', wcol: '#5a3a2a', whm: 0.95, ragged: 1 }], // a wild one: dun, ragged, scarred
    [/머드 록키/, 'beast', { kind: 'badger', col: '#7d5442', bel: '#9a6c52', rocks: '#8d9bb0' }],
    [/트레저 미믹|미믹/, 'chest', {}],
    [/록 페이커/, 'golem', { arch: 'roller' }],
    [/마그마 로드/, 'beast', { kind: 'behemoth', col: '#24181a', plate: 1, platec: '#352322', hornc: '#ff8a3d', maw: '#ffd36b', eyeN: '#ffd36b', blm: 1.08, whm: 1.06, volcano: 1 }], // vents on its back spitting embers
    [/인페르노 베히모스/, 'beast', { kind: 'behemoth', col: '#352322', plate: 1, platec: '#1c2433', hornc: '#4a302a', maw: '#ff8a3d', eyeN: '#ffd36b', lava: 1, spineFire: 1 }], // basalt hide, magma in the cracks, fire along the spine
    [/디멘션 왜퍼/, 'beast', { kind: 'behemoth', col: '#36195a', plate: 1, platec: '#7c41a8', hornc: '#b067d4', eyeN: '#ff6fc8' }],
    [/베히모스|제단/, 'beast', { kind: 'behemoth', col: '#7d5442', plate: 1, platec: '#6f7e96', hornc: '#d8ae88', mossy: 1 }],
    [/레서 드래곤/, 'dragon', { col: '#3f804c', acc: '#c2662f' }],
    [/디멘션 드래곤/, 'dragon', { col: '#2b2140', acc: '#7c41a8', eye: '#ff6fc8', breath: 'dark' }],
    [/천상룡/, 'dragon', { col: '#e8e2d4', acc: '#ffd36b', eye: '#6fe4dc', breath: 'holy' }],
    [/와이번/, 'dragon', { col: '#5a6272', acc: '#9a6c52' }],
    [/볼케이노 드레이크/, 'dragon', { col: '#463a4e', acc: '#ff8a3d' }],
    [/드래곤|드레이크|와이번|천상룡/, 'dragon', {}],
    [/주니어 히드라/, 'serpent', { heads: 3, kind: 'junior', col: '#3f7a6a', belly: '#e0a868' }],
    [/다두사/, 'serpent', { kind: 'many', col: '#2f5a2a', eye: '#ffd36b' }],
    [/히드라/, 'serpent', { heads: 3 }],
    [/시저 웜/, 'serpent', { worm: 1, kind: 'scissor', col: '#b04a60' }],
    [/데저트 웜/, 'serpent', { worm: 1, kind: 'sand', col: '#c89a64' }],
    [/스토커 웜/, 'serpent', { worm: 1, kind: 'stalker', col: '#a8788e' }],
    [/데스 웜/, 'serpent', { worm: 1, kind: 'death', col: '#a8323a' }],
    [/웜/, 'serpent', { worm: 1 }],
    [/블러드 리치/, 'serpent', { leech: 1, kind: 'blood', col: '#5a1222', eye: '#ffd36b' }],
    [/슬러지 리치/, 'serpent', { leech: 1, kind: 'sludge', col: '#4a5a32' }],
    [/파이톤/, 'serpent', { kind: 'python', col: '#55703a', eye: '#ffd36b' }],
    [/라미아/, 'serpent', { kind: 'lamia', col: '#7c41a8', eye: '#ffd36b' }],
    [/워터 스카이 뱀/, 'serpent', { kind: 'sky', col: '#2f6aa8', eye: '#ffd36b' }],
    [/뱀장어/, 'serpent', { kind: 'eel', col: '#2a3a2a' }],
    [/뱀/, 'serpent', { col: '#2c6440' }],
    [/고스트 레비아탄/, 'serpent', { kind: 'ghost', col: '#8d9bb0', eye: '#6fe4dc' }],
    [/레비아탄/, 'serpent', { fin: 1, kind: 'calf', col: '#18357a' }],
    [/크라켄|옥토퍼스|스퀴드/, 'kraken', {}],
    [/젤리피시/, 'slime', { jelly: 1 }],
    [/루키 슬라임/, 'slime', { col: '#52b85a' }],
    [/슬러지 몬스터/, 'slime', { col: '#8a3aa8', eye: '#bfe08e' }],
    [/스톤 슬라임/, 'slime', { col: '#c8925a' }],
    [/슬라임|슬러지/, 'slime', {}],
    [/레프리콘 쉘/, 'bug', { crab: 1, kind: 'hermit', col: '#5aa04a', shell: '#e8c860', band: '#3f8a4a', claw: '#e06a3a' }],
    [/코코넛 크랩/, 'bug', { crab: 1, kind: 'coco', col: '#4b4f8c', claw: '#d0743a' }],
    [/서브마린 크랩/, 'bug', { crab: 1, kind: 'sub', col: '#3f6e7a', claw: '#5f8e98' }],
    [/마그마 벤트 크랩/, 'bug', { crab: 1, kind: 'magma', col: '#3a3238', claw: '#4a3a40', eye: '#ffb24a' }],
    [/리버 크랩/, 'bug', { crab: 1, kind: 'river', col: '#7a6a3a', claw: '#c8562e' }],
    [/크랩|쉘/, 'bug', { crab: 1 }],
    [/스콜피온/, 'bug', { scorpion: 1 }],
    [/아쿠아 거대 거미/, 'bug', { spider: 1, kind: 'aqua', col: '#3a3430', eye: '#7ab8ff' }],
    [/바위 껍질 거미/, 'bug', { spider: 1, kind: 'rock', col: '#6b5e50', eye: '#ff5a3a' }],
    [/루미너스 스파이더/, 'bug', { spider: 1, kind: 'lum', col: '#2e2848', eye: '#9ff8ff' }],
    [/암벽 거미/, 'bug', { spider: 1, kind: 'cliff', col: '#a49c8e', eye: '#141a26' }],
    [/거미|스파이더/, 'bug', { spider: 1 }],
    [/리치 토드/, 'bug', { toad: 1, leech: 1, col: '#6b7a48' }],
    [/토드/, 'bug', { toad: 1 }],
    [/머드 모스터/, 'bug', { crawler: 1, kind: 'beetle', col: '#34384a', eye: '#ffd36b' }],
    [/워터 크롤러/, 'bug', { crawler: 1, kind: 'nymph', col: '#4f7a5a', eye: '#ffd36b' }],
    [/어비스 크롤러/, 'bug', { crawler: 1, kind: 'isopod', col: '#a097b4', eye: '#141a26' }],
    [/켈프 크롤러/, 'bug', { crawler: 1, kind: 'kelp', col: '#2f5a5a', eye: '#ffd36b' }],
    [/크롤러|모스터/, 'bug', { crawler: 1 }],
    [/샤크/, 'fish', { shark: 1 }],
    [/아귀/, 'fish', { angler: 1 }],
    [/피쉬|파이크|괴물/, 'fish', {}],
    [/텀블러/, 'golem', { arch: 'roller', giant: 1 }],
    [/자이언트 배트/, 'bird', { bat: 1, kind: 'fox', col: '#5a3a2e' }],
    [/갱도 박쥐/, 'bird', { bat: 1, kind: 'mine', col: '#4a4550' }],
    [/케이브 배트/, 'bird', { bat: 1, kind: 'blind', col: '#b8a8a4' }],
    [/에코 배트/, 'bird', { bat: 1, kind: 'echo', col: '#4a3a6a', eye: '#7ab8ff' }],
    [/배트|박쥐/, 'bird', { bat: 1, col: '#352322' }],
    [/버터플라이|페어리|스프라이트/, 'bird', { butterfly: 1 }],
    [/엔트|트리거/, 'plant', { tree: 1 }],
    [/스포어/, 'plant', { shroom: 1 }],
    [/블룸|아네모네/, 'plant', { flower: 1 }],
    [/덩굴|해초/, 'plant', { vine: 1 }],
    [/부시/, 'plant', { bush: 1 }],
    [/아틀란티스의 심장|파괴신|아페이론/, 'core', {}],
    // golems: build (arch), stone cut, body colour, glowing seam, eye and each one's tells
    [/브로큰 골렘/, 'golem', { arch: 'colossus', col: '#7a8698', cut: 'sharp', broken: 1, oneEye: 1, eye: '#6fe4dc', hunch: 0.06 }],
    [/타락한 정령 가디언/, 'golem', { arch: 'sentinel', col: '#3a3150', seam: '#d36bff', cut: 'sharp', head: 'flame', chains: 1, eye: '#f4f7fa' }],
    [/아이스 가고일/, 'golem', { arch: 'gargoyle', pose: 'prowl', col: '#a8d0e4', smooth: 1, horn: 'ram', icicle: 1, eye: '#e8fbff' }],
    [/글레이셜 골렘/, 'golem', { arch: 'colossus', col: '#9bd8f0', cut: 'ice', smooth: 1, ice: 1, bulk: 1.12, eye: '#e8fbff' }],
    [/아이스 가디언/, 'golem', { arch: 'sentinel', col: '#a8e0f4', cut: 'ice', smooth: 1, ice: 1, head: 'helm', crest: 'icecrown', weapon: 'icespear', eye: '#e8fbff' }],
    [/툼 가드/, 'golem', { arch: 'sentinel', col: '#c9a074', head: 'hood', weapon: 'spear', shield: 'slab', sand: 1, eye: '#ffd36b' }],
    [/썬 파이어 골렘/, 'golem', { arch: 'colossus', col: '#3a2a2a', seam: '#ff8a3d', cut: 'sharp', sun: 1, flames: 1, eye: '#fff0a8', hunch: 0.04 }],
    [/블랙 가고일/, 'golem', { arch: 'gargoyle', col: '#2a2f3e', horn: 'long', spines: 1, eye: '#ef5a45' }],
    [/오닉스 골렘/, 'golem', { arch: 'colossus', col: '#2e2838', cut: 'sharp', smooth: 1, gloss: 1, trim: '#ffd36b', rings: 1, eye: '#c48bff', tall: 1.12, bulk: 0.92 }],
    [/파이어 스미스 골렘/, 'golem', { arch: 'colossus', col: '#4a4550', seam: '#ff8a3d', cut: 'block', hammer: 1, furnace: 1, chimney: 1, eye: '#ffb24a' }],
    [/포지 가드/, 'golem', { arch: 'sentinel', col: '#2c2630', seam: '#ff8a3d', cut: 'sharp', head: 'helm', crest: 'horns', weapon: 'hammer', shield: 'anvil', embers: 1, eye: '#ffb24a' }],
    [/라이트 가드 골렘/, 'golem', { arch: 'sentinel', col: '#e8e2d4', trim: '#ffd36b', smooth: 1, head: 'helm', crest: 'halo', weapon: 'greatsword', cape: 1, eye: '#fff0a8' }],
    [/스톰 가고일/, 'golem', { arch: 'gargoyle', pose: 'hover', col: '#5a6a84', seam: '#fff0a8', horn: 'curve', storm: 1, eye: '#fff0a8' }],
    [/록키 가드/, 'golem', { arch: 'colossus', col: '#a4825a', cut: 'rough', sprout: 1, bulk: 1.05, eye: '#ffb24a' }],
    [/크리스탈 가드/, 'golem', { arch: 'sentinel', col: '#6a5a7e', seam: '#ff6fc8', cut: 'sharp', head: 'helm', crest: 'crystal', weapon: 'crysthalberd', pauldronShards: 1, eye: '#ff6fc8' }],
    [/프리즘 골렘/, 'golem', { arch: 'colossus', col: '#d6c4ff', seam: '#f4f7fa', cut: 'sharp', smooth: 1, prism: 1, eye: '#f4f7fa' }],
    [/레이크 가드/, 'golem', { arch: 'colossus', col: '#566e72', hunch: 0.08, moss: 1, algae: 1, lily: 1, drip: 1, eye: '#6fe4dc' }],
    [/레인보우 가고일/, 'golem', { arch: 'gargoyle', col: '#7a6a96', horn: 'curve', glass: 1, eye: '#ff6fc8' }],
    [/결정의 수호자/, 'golem', { arch: 'colossus', col: '#5e5470', seam: '#ff6fc8', geode: 1, core: 1, bulk: 1.08, eye: '#ff6fc8' }],
    [/디펙트 스미스 골렘/, 'golem', { arch: 'colossus', col: '#6a4a3a', seam: '#ff8a3d', cut: 'block', hammer: 1, furnace: 1, chimney: 1, defect: 1, patch: 1, patchLeg: 1, oneEye: 1, hunch: 0.1, eye: '#ffb24a' }],
    [/폭주한 자동인형/, 'golem', { arch: 'doll', metal: 1, col: '#b07a3a', eye: '#ef5a45' }],
    [/윈드 가고일/, 'golem', { arch: 'gargoyle', pose: 'hover', col: '#c4d2de', horn: 'swept', wind: 1, wingSpan: 1.1, bulk: 0.85, eye: '#6fe4dc' }],
    [/은신처 방어 봇/, 'golem', { arch: 'turret', metal: 1, col: '#8d9bb0', eye: '#ef5a45' }],
    [/스카이 가고일/, 'golem', { arch: 'gargoyle', col: '#dce6f2', beak: 1, feather: 1, cloud: 1, eye: '#3f80e0' }],
    [/템페스트 가디언/, 'golem', { arch: 'sentinel', col: '#9fb4cc', seam: '#fff0a8', cut: 'slab', float: 1, head: 'storm', eye: '#f4f7fa' }],
    [/로열 가드 골렘/, 'golem', { arch: 'sentinel', col: '#d6dee7', trim: '#ffd36b', head: 'helm', crest: 'plume', weapon: 'halberd', shield: 'tower', eye: '#6fe4dc' }],
    [/로열 가드 오토마톤/, 'golem', { arch: 'sentinel', metal: 1, col: '#c8d0dc', trim: '#ffd36b', smooth: 1, head: 'helm', crest: 'plumeBlue', weapon: 'lance', shield: 'round', eye: '#6fe4dc' }],
    [/고대 오토마톤/, 'golem', { arch: 'colossus', metal: 1, col: '#b8743a', seam: '#6fe4dc', smooth: 1, lens: 1, verdigris: 1, gear: 1, eye: '#6fe4dc' }],
    [/피크 가고일/, 'golem', { arch: 'gargoyle', pose: 'prowl', col: '#7a8494', horn: 'spire', snow: 1, bulk: 1.15, eye: '#ffb24a' }],
    [/가드 골렘/, 'golem', { arch: 'colossus', col: '#7a8698', cut: 'block', runes: 1, runec: '#6fe4dc', bands: 1, eye: '#6fe4dc' }],
    [/가고일/, 'golem', { arch: 'gargoyle' }],
    // ghosts beyond the hooded wraith: masks over mist, the drowned, a storm cloud; the wraiths told apart by colour and props
    [/미스트 팬텀/, 'ghost', { form: 'mask', mask: 'tragic', col: '#b0bccb', eye: '#6fe4dc' }],
    [/레인보우 팬텀/, 'ghost', { form: 'mask', mask: 'harlequin', eye: '#ffd36b' }],
    [/프리즘 미라지/, 'ghost', { form: 'mask', mask: 'prism', eye: '#ff6fc8' }],
    [/수몰된 주민 망령/, 'ghost', { form: 'drowned', col: '#5f8a86', eye: '#bff8ff' }],
    [/죽음의 심해 스펙터/, 'ghost', { form: 'drowned', head: 'angler', col: '#2c3e5a', eye: '#6fe4dc' }],
    [/물에 잠긴 숲의 정령/, 'ghost', { form: 'drowned', head: 'stag', col: '#4f7f62', eye: '#bfe08e' }],
    [/타락한 구름 정령/, 'ghost', { form: 'cloud', col: '#4a4060', eye: '#d36bff' }],
    [/무덤 지기 망령/, 'ghost', { col: '#7a7468', eye: '#ffd36b' }],
    [/아이스 레이스/, 'ghost', { col: '#7cc4e0', eye: '#e8fbff' }],
    [/스카이 레이스/, 'ghost', { col: '#e8eef4', eye: '#3f80e0' }],
    [/신관 망령/, 'ghost', { col: '#c8c0a8', eye: '#fff0a8' }],
    [/엘리멘탈|임프|토네이도|폭포 정령|아쿠아 스피릿|수정 정령/, 'ghost', { elemental: 1 }],
    [/트롤|예티|자이언트|키클롭스|미노타우로스|티폰/, 'brute', {}],
    [/골렘|오토마톤|자동인형|봇|수호자|가디언|가드|파수꾼 골렘/, 'golem', { arch: 'colossus' }],
    [/망령|유령|영혼|팬텀|레이스|스펙터|환영|화신|미라지|타락한 구름|유충/, 'ghost', {}]
  ];
  // monsters drawn by the character rig, with their look
  var HUMAN = [
    // first match wins: each species gets its own costume, the group rows at the end only catch names added later
    [/고스트 파이럿/, { skin: '#6fe4dc', hair: '#263042', cloth: '#263042', hat: '#141a26', hatType: 'tricorne', spirit: 1, weapon: 'sword', glowEye: '#6fe4dc', torso: 'coat', shirt: '#bff8ff', eyepatch: 1, beard: 1, sash: '#c4323a' }],
    [/고블린/, { skin: '#5c9e56', cloth: '#4a302a', torso: 'vest', shirt: '#7d5442', goggles: 1, ears: 1, bald: 1, pack: 1, weapon: 'dagger', small: 1 }],
    [/오크/, { skin: '#3f804c', cloth: '#352322', bare: 1, helm: '#56657e', helmType: 'horned', ears: 1, pauld: 2, pauldCol: '#56657e', xstrap: 1, gauntlet: '#56657e', weapon: 'axe', big: 1 }],
    [/트로글다이트/, { skin: '#2c6440', cloth: '#1e4a32', bare: 1, bald: 1, ears: 1, wraps: 1, weapon: 'spear', glowEye: '#bfe08e', aura: 'poison' }],
    [/고트맨/, { skin: '#9a6c52', hair: '#e8d8b8', cloth: '#4a302a', cloth2: '#7d5442', bare: 1, bald: 1, horns: '#d8ae88', fur: '#7d5442', beard: 1, bracer: '#4a302a', weapon: 'axe' }],
    // harpies: wing colours and talons tell the cliffs, the elite guard, the screamer, the gale and the gull apart
    [/클리프 하피/, { skin: '#b98a68', hair: '#d6dee7', cloth: '#5a4a3a', race: 'skyfolk', wing: '#c8bca8', wing2: '#5a4a3a', mohawk: 1, bracer: '#5a4a3a', talon: 1, boot: '#c8a050', glowEye: '#ffd36b' }],
    [/하피 엘리트/, { skin: '#c89a78', hair: '#263042', cloth: '#3a4a6a', torso: 'leather', leather: '#3a4a6a', race: 'skyfolk', wing: '#3a4a6a', wing2: '#f4f7fa', hs: 3, circlet: '#ffd36b', gem: '#ef5a45', pauld: 1, pauldCol: '#ffd36b', talon: 1, boot: '#c8a050', glowEye: '#ffd36b', weapon: 'spear' }],
    [/소닉 하피/, { skin: '#b98a68', hair: '#7ab8ff', cloth: '#263b6a', race: 'skyfolk', wing: '#3f80e0', wing2: '#7ab8ff', talon: 1, boot: '#c8a050', glowEye: '#bff8ff', aura: 'bolt' }],
    [/윈드 하피/, { skin: '#d8b090', hair: '#bff8ff', cloth: '#5a7090', race: 'skyfolk', wing: '#e8fbff', wing2: '#9ac8e0', hs: 3, band: '#7ab8ff', bandTail: 1, talon: 1, boot: '#c8a050', glowEye: '#7ab8ff', aura: 'wind' }],
    [/바다 하피/, { skin: '#9a7a68', hair: '#263042', cloth: '#17787e', race: 'skyfolk', wing: '#f4f7fa', wing2: '#425068', hs: 1, talon: 1, boot: '#ff8a3d', glowEye: '#ffd36b', weapon: 'spear' }],
    [/하피/, { skin: '#b98a68', hair: '#4a302a', cloth: '#8a3a2a', race: 'skyfolk', wing: '#d8ae88', wing2: '#7d5442', hs: 3, talon: 1, boot: '#c8a050', glowEye: '#ffd36b' }],
    // sea folk: tail colour, headwear and weapon per kind
    [/세이렌 하급 전사/, { skin: '#8fd8c8', hair: '#17787e', cloth: '#2a5a5a', torso: 'leather', leather: '#3a6a6a', race: 'merfolk', tail: '#2a8a7a', hs: 1, band: '#ff8fc8', pauld: 1, pauldCol: '#ff8fc8', weapon: 'spear' }],
    [/크리스탈 세이렌/, { skin: '#c8b8f0', hair: '#b067d4', cloth: '#5a2a8a', race: 'merfolk', tail: '#7c41a8', fin: '#e8b0ff', hs: 3, circlet: '#e8d0ff', gem: '#ff6fc8', orb: '#ff6fc8', weapon: 'staff', aura: 'arcane' }],
    [/네레이드의 환영/, { skin: '#bff8ff', hair: '#6fe4dc', cloth: '#7ab8ff', race: 'merfolk', tail: '#6fe4dc', fin: '#e8fbff', hs: 3, circlet: '#bff8ff', spirit: 1, glowEye: '#e8fbff', weapon: 'book', book: '#bff8ff', aura: 'spirit' }],
    [/네레이드/, { skin: '#e8c8b0', hair: '#3f80e0', cloth: '#f4f7fa', race: 'merfolk', tail: '#3f80e0', fin: '#bff8ff', hs: 3, circlet: '#ffd36b', gem: '#7ab8ff', collar: '#ffd36b', weapon: 'bow', quiver: 1 }],
    [/세이렌(?!의 유충)/, { skin: '#6fe4dc', hair: '#17787e', cloth: '#17787e', race: 'merfolk', hs: 3, orb: '#bff8ff', weapon: 'staff', lute: 1 }],
    // sky spirits: a small gust, the rainbow, the armoured guardian, the old wind god
    [/실피드/, { skin: '#e8f4f0', hair: '#e8fbff', cloth: '#6fd0b0', skirt: 1, race: 'skyfolk', wing: '#bff8ff', wing2: '#7ab8ff', hs: 3, glowEye: '#7ab8ff', aura: 'wind', small: 1 }],
    [/이리스/, { skin: '#f2cfa8', hair: '#ff8fc8', cloth: '#f4f7fa', trim: '#7ab8ff', race: 'skyfolk', wing: '#ff8fc8', wing2: '#7ab8ff', robe: 1, hs: 3, circlet: '#ffd36b', gem: '#bfe08e', weapon: 'staff', orb: '#ffd36b', aura: 'void' }],
    [/수호천사/, { skin: '#f2cfa8', hair: '#ffd36b', cloth: '#f4f7fa', torso: 'plate', metal: '#e8e2d4', trim: '#ffd36b', race: 'skyfolk', halo: 1, hs: 1, greave: 1, weapon: 'sword', shield: 1, shieldCol: '#f4f7fa', aura: 'holy' }],
    [/아이올로스/, { skin: '#d6e4ec', hair: '#f4f7fa', cloth: '#bfe0f0', race: 'skyfolk', wing: '#d6dee7', wing2: '#9ac8e0', robe: 1, hs: 3, beard: 1, spirit: 1, glowEye: '#bff8ff', weapon: 'staff', orb: '#bff8ff', aura: 'wind' }],
    // knights
    [/데스나이트/, { skin: '#d6dee7', cloth: '#141a26', torso: 'plate', metal: '#262a36', helm: '#262a36', helmType: 'horned', glowEye: '#ef5a45', mantle: '#561424', pauld: 2, pauldCol: '#3a3e4a', gauntlet: '#262a36', greave: 1, weapon: 'sword', aura: 'dark' }],
    [/크리스탈 나이트/, { skin: '#b067d4', cloth: '#7c41a8', torso: 'plate', metal: '#b067d4', helm: '#b067d4', helmType: 'great', crest: '#ff6fc8', weapon: 'sword', shield: 1, shieldCol: '#7c41a8', emblem: '#ff6fc8', aura: 'void' }],
    [/유령 왕실 기사/, { skin: '#6fe4dc', cloth: '#2a3a5a', torso: 'plate', metal: '#8d9bb0', helm: '#8d9bb0', helmType: 'great', plume: '#6fe4dc', tabard: '#2a3a5a', emblem: '#6fe4dc', mantle: '#2a3a5a', spirit: 1, weapon: 'sword', shield: 1, shieldCol: '#425068', aura: 'spirit' }],
    [/로열 가드 언데드/, { skin: '#9aa890', cloth: '#6a2a24', torso: 'plate', metal: '#6a6a62', helm: '#6a6a62', crest: '#6a2a24', tabard: '#6a2a24', emblem: '#a08a5a', pauld: 2, pauldCol: '#5a5048', greave: 1, glowEye: '#bfe08e', weapon: 'spear' }],
    [/왕궁 친위대/, { skin: '#e0a982', cloth: '#263b6a', torso: 'plate', metal: '#d6dee7', helm: '#d6dee7', helmType: 'great', plume: '#3f80e0', tabard: '#263b6a', emblem: '#ffd36b', mantle: '#263b6a', greave: 1, weapon: 'sword', shield: 1, shieldCol: '#3f80e0' }],
    [/친위대|궁전|왕궁/, { skin: '#e0a982', cloth: '#f4f7fa', torso: 'plate', metal: '#d6dee7', helm: '#ffd36b', plume: '#c4323a', tabard: '#c4323a', emblem: '#ffd36b', greave: 1, weapon: 'spear' }],
    [/파수꾼/, { skin: '#b77a5c', cloth: '#7a2a24', torso: 'leather', leather: '#8a6a3a', skirt: 1, helm: '#b08a4a', crest: '#c4323a', greave: 1, weapon: 'spear', shield: 1, shieldCol: '#b08a4a', emblem: '#7a2a24' }],
    // the dead: skeletons by where they fell, a rotting walker, a royal mummy
    [/유적 가드 스켈레톤/, { skin: '#d6cfb8', cloth: '#5a4a32', cloth2: '#d6cfb8', bare: 1, bones: 1, bald: 1, glowEye: '#ffd36b', helm: '#6a9a88', weapon: 'spear', shield: 1, shieldCol: '#4a7a6a', emblem: '#d6cfb8' }],
    [/샌드 스켈레톤/, { skin: '#e0cc98', cloth: '#b08a58', cloth2: '#e0cc98', bare: 1, bones: 1, bald: 1, glowEye: '#ff8a3d', band: '#7a5a3a', bandTail: 1, sash: '#c4323a', weapon: 'sword' }],
    [/고목 스켈레톤/, { skin: '#b8c4a0', cloth: '#3f5a3a', cloth2: '#b8c4a0', bare: 1, bones: 1, bald: 1, glowEye: '#bfe08e', fur: '#3f804c', weapon: 'bow', quiver: 1, aura: 'nature' }],
    [/스켈레톤/, { skin: '#d6dee7', cloth: '#263042', cloth2: '#d6dee7', bare: 1, bones: 1, bald: 1, glowEye: '#6fe4dc', weapon: 'sword', shield: 1, shieldCol: '#4a302a' }],
    [/좀비/, { skin: '#86bf68', hair: '#3a3a2a', cloth: '#425068', cloth2: '#352322', torso: 'vest', shirt: '#8d9bb0', hs: 2, wraps: 1, strap: 1, glowEye: '#ef5a45' }],
    [/미라 왕족/, { skin: '#d8ae88', cloth: '#d8ae88', wraps: 1, bald: 1, glowEye: '#6fe4dc', crown: '#ffd36b', collar: '#3f80e0', sash: '#3f80e0', weapon: 'staff', orb: '#ffd36b' }],
    // robed casters
    [/빙결의 사제/, { skin: '#c8d8e8', hair: '#e8fbff', cloth: '#d6eef8', robe: 1, trim: '#7ab8ff', hat: '#bff8ff', hatType: 'mitre', beard: 1, glowEye: '#7ab8ff', weapon: 'staff', orb: '#bff8ff', aura: 'ice' }],
    [/사제 영혼/, { skin: '#e8f0e8', cloth: '#f4efe0', robe: 1, trim: '#ffd36b', hood: '#e8e2d4', spirit: 1, glowEye: '#fff0a8', weapon: 'book', book: '#ffd36b', aura: 'holy' }],
    [/다크 컬티스트/, { skin: '#b0bccb', cloth: '#1e1030', robe: 1, trim: '#c4323a', hood: '#2a1430', mask: '#d6dee7', glowEye: '#ef5a45', weapon: 'book', book: '#561424', aura: 'dark' }],
    [/이단자/, { skin: '#c8a090', cloth: '#3a1020', robe: 1, trim: '#ffd36b', bald: 1, horns: '#2a1a1a', glowEye: '#ef5a45', weapon: 'staff', orb: '#ef5a45', aura: 'blood' }],
    [/컬티스트|사제/, { skin: '#b0bccb', cloth: '#1e1030', hood: '#141a26', robe: 1, glowEye: '#b067d4', weapon: 'book' }],
    [/교관/, { skin: '#d6dee7', hair: '#8d9bb0', cloth: '#425068', torso: 'plate', metal: '#56657e', bald: 1, beard: 1, eyepatch: 1, band: '#c4323a', bandTail: 1, pauld: 2, pauldCol: '#56657e', glowEye: '#ef5a45', weapon: 'sword', aura: 'blood' }],
    [/시민/, { skin: '#6fe4dc', hair: '#263042', cloth: '#425068', torso: 'coat', shirt: '#bff8ff', hat: '#263042', hatType: 'top', spirit: 1, glowEye: '#bff8ff', aura: 'spirit' }],
    // stalkers: each hunts its own ground
    [/섀도우 우드 스토커/, { skin: '#8a6a5a', cloth: '#1e2a24', torso: 'leather', leather: '#2a3a2a', hood: '#1e2a24', hoodEars: 1, mask: '#141a26', glowEye: '#b067d4', weapon: 'dagger', sheath: 1, aura: 'shadow' }],
    [/라이트 스토커/, { skin: '#e0b898', cloth: '#d6dee7', trim: '#ffd36b', hood: '#efe6d0', mask: '#f4f7fa', sash: '#ffd36b', glowEye: '#ffd36b', weapon: 'bow', quiver: 1, aura: 'holy' }],
    [/다크 스토커/, { skin: '#9a7a6a', cloth: '#141a26', hood: '#2a1430', mask: '#141a26', mantle: '#2a1430', xstrap: 1, glowEye: '#ef5a45', weapon: 'dagger', aura: 'dark' }],
    [/우드 스토커/, { skin: '#c08a68', cloth: '#3a4a2a', torso: 'leather', leather: '#6a5032', hood: '#3f6a3a', eye: '#86bf68', pouch: 1, weapon: 'bow', quiver: 1 }],
    [/에어 스토커/, { skin: '#c8a088', hair: '#d6dee7', cloth: '#5a7090', goggles: 1, mask: '#425068', sash: '#7ab8ff', weapon: 'spear', aura: 'wind' }],
    [/스토커(?! 웜)/, { skin: '#b77a5c', cloth: '#141a26', hood: '#141a26', mask: '#141a26', glowEye: '#ef5a45', weapon: 'dagger' }],
    [/록 슬레이어/, { skin: '#9a6c52', hair: '#5a3a2a', cloth: '#7d5442', race: 'dwarf', torso: 'plate', metal: '#9a6c52', helm: '#7d5442', pauld: 2, pauldCol: '#6a5a48', weapon: 'hammer' }],
    [/스케어크로우/, { skin: '#d8ae88', cloth: '#7d5442', hat: '#b98a68', hatType: 'brim', fur: '#d8b860', glowEye: '#ff8a3d', wraps: 1, weapon: 'scythe' }],
    // thieves and sellswords: trade, ground and gear set each apart
    [/늪지 도적단/, { skin: '#b88a68', hair: '#3a2a1a', cloth: '#3f5a3a', cloth2: '#4a3a2a', torso: 'vest', shirt: '#6b7a4a', band: '#86bf68', bandTail: 1, boots: 1, boot: '#3a3020', weapon: 'axe' }],
    [/항구 도둑/, { skin: '#d8a078', cloth: '#2c4a6a', torso: 'vest', shirt: '#e8eef4', band: '#c4323a', bandTail: 1, pouch: 1, weapon: 'dagger' }],
    [/광산 도굴꾼/, { skin: '#c89070', hair: '#4a302a', cloth: '#5a4a3a', hat: '#d8a838', hatType: 'helmet', beard: 1, pack: 1, kneepad: 1, weapon: 'hammer' }],
    [/광산 도둑/, { skin: '#d8a078', hair: '#352322', cloth: '#4a302a', apron: '#352322', hat: '#7d5442', hatType: 'cap', goggles: 1, pouch: 1, weapon: 'dagger' }],
    [/지하 도둑/, { skin: '#b0a090', cloth: '#2a2238', hood: '#4a4458', hoodEars: 1, mask: '#2a2238', xstrap: 1, pouch: 1, glowEye: '#ffd36b', weapon: 'dagger' }],
    [/배신자 용병/, { skin: '#d8a078', hair: '#5a3a2a', cloth: '#3a3030', torso: 'leather', leather: '#5a4038', helm: '#8d9bb0', beard: 1, tabard: '#561424', emblem: '#24181a', pauld: 1, greave: 1, weapon: 'sword' }],
    [/블랙 마켓 도둑/, { skin: '#e0b090', hair: '#141a26', cloth: '#2a2238', torso: 'coat', shirt: '#d6dee7', trim: '#c4323a', hat: '#141a26', hatType: 'top', glasses: 1, weapon: 'dagger' }],
    [/망명자 용병/, { skin: '#c89070', hair: '#5a4a3a', cloth: '#5a5040', hood: '#6a5a4a', fur: '#8a7a68', sash: '#8a3a2a', boots: 1, weapon: 'bow', quiver: 1 }],
    [/고개 도적단/, { skin: '#c89070', hair: '#7a3a1a', cloth: '#4a3a2a', torso: 'leather', leather: '#6a4a32', fur: '#9a8a70', beard: 1, band: '#c4323a', bracer: '#4a302a', boots: 1, weapon: 'axe' }],
    [/암시장 밀수꾼/, { skin: '#d8a078', cloth: '#5a4030', torso: 'coat', shirt: '#b98a68', hat: '#263042', hatType: 'brim', mask: '#4a302a', pack: 1, weapon: 'dagger' }],
    [/항구 소매치기/, { skin: '#e0b090', hair: '#c4623a', cloth: '#425068', torso: 'vest', shirt: '#d8ae88', hat: '#5a3a4a', hatType: 'beret', hs: 2, pouch: 1, weapon: 'dagger', small: 1 }],
    [/잠수선 파괴범/, { skin: '#c8a088', cloth: '#2c4a5a', cloth2: '#263a48', bald: 1, goggles: 1, pack: 1, xstrap: 1, pouch: 1, gauntlet: '#56657e', boots: 1, boot: '#141a26', weapon: 'spear' }],
    [/도둑|도적|소매치기|밀수꾼|도굴꾼|파괴범|용병/, { skin: '#e0a982', cloth: '#352322', hood: '#263042', mask: '#263042', weapon: 'dagger' }]
  ];
  var EYE = { fire: '#ffd36b', ice: '#bff8ff', poison: '#bfe08e', dark: '#ff6fc8', holy: '#fff0a8', water: '#7ab8ff', wind: '#f4f7fa', earth: '#ffb24a', crystal: '#ff6fc8', none: '#ef5a45' };
  function spec(cls) {
    if (specs[cls.name]) return specs[cls.name];
    var n = cls.name, el = cls.element, sp = { body: cls.body, el: el, col: cls.palette[0], acc: cls.palette[1], dark: cls.palette[2], eye: EYE[el] || '#ef5a45', seed: cls.seed >>> 0 };
    for (var h = 0; h < HUMAN.length; h++) if (HUMAN[h][0].test(n)) { sp.body = 'rig'; sp.look = HUMAN[h][1]; break; }
    for (h = 0; h < kit.folk.length; h++) if (kit.folk[h][0].test(n)) { sp.body = 'folk'; sp.make = kit.folk[h][1]; break; }
    var rcol = null, reye = null;
    if (sp.body !== 'rig' && sp.body !== 'folk') for (var i = 0; i < RULES.length; i++) if (RULES[i][0].test(n)) { sp.body = RULES[i][1]; for (var k in RULES[i][2]) sp[k] = RULES[i][2][k]; rcol = RULES[i][2].col; reye = RULES[i][2].eye; break; }
    if (sp.body === 'humanoid' || sp.body === 'undead') { sp.body = 'rig'; sp.look = { skin: cls.palette[1], cloth: cls.palette[2], hood: cls.palette[2], weapon: 'dagger', glowEye: sp.eye }; }
    if (sp.body === 'titan') sp.body = 'brute';
    if (el === 'none' && sp.body === 'ghost') { if (!rcol) sp.col = '#8d9bb0'; if (!reye) sp.eye = '#6fe4dc'; }
    if (el === 'none' && sp.body === 'slime' && !rcol) sp.col = /스톤|록/.test(n) ? '#6f7e96' : /플랜트/.test(n) ? '#3f804c' : /타임/.test(n) ? '#3f80e0' : '#5c9e56';
    if (el !== 'none' && !RULES.some(function (r) { return r[0].test(n) && r[2].col; })) sp.col = cls.palette[0];
    if (/아이스|프로스트|스노우|블리자드|빙결|글레이셜/.test(n)) sp.frost = 1;
    if (/라바|마그마|파이어|볼케이노|인페르노|썬 파이어|스미스|포지/.test(n)) sp.lava = 1;
    if (/크리스탈|수정|프리즘|레인보우|결정|루미너스/.test(n)) sp.crystal = 1;
    if (/모스|이끼|덩굴|레이크/.test(n)) sp.moss = 1;
    if (!rcol && /골렘|가고일/.test(n) && el === 'none') sp.col = /오닉스|블랙/.test(n) ? '#263042' : /라이트|로열|선가드/.test(n) ? '#d6dee7' : '#6f7e96';
    if (/오토마톤|자동인형|봇/.test(n)) { sp.metal = 1; if (!rcol) sp.col = /브라스|고대/.test(n) ? '#c2662f' : '#8d9bb0'; }
    return (specs[cls.name] = sp);
  }

  // ---------------- body drawers: (x, P, W, H, anim, i, n) at the final pixel size ----------------
  // wind-up / recoil (-), strike (+); the first strike frame overshoots (a > 1): pounce peak, hop apex, slam impact
  function atkK(anim, i) { return anim === 'atk' ? [-0.3, -0.6, -0.85, -1, 1.2, 1, 0.7, 0.4, 0.1][i] : anim === 'hurt' ? [-1.3, -1, -0.6, -0.25][i] : 0; }
  function dust(x, X, Y, n, u, col) { // impact debris: chips of three sizes, never larger than a pebble
    for (var d = 0; d < n; d++) { var s = Math.max(1, Math.min(3, Math.round(u * [1.7, 1, 1.3][d % 3]))), cx = X + (d - n / 2) * 2.5 * u, cy = Y - ((d * 7) % 5) * u, c = d % 2 ? col : '#cfc6b4'; if (s < 3) rc(x, cx, cy, s, s, c); else { rc(x, cx - 1, cy, 3, 1, c); rc(x, cx, cy - 1, 1, 3, c); } }
  }
  // crystal or ice shard: a lit facet and a shaded facet meeting at the spine
  function shard(x, b, len, ang, c1, c2) {
    var w = len * 0.28, dx = Math.cos(ang), dy = Math.sin(ang), nx = -dy, ny = dx, tp = [b[0] + dx * len, b[1] + dy * len];
    poly(x, [b[0] + nx * w, b[1] + ny * w, tp[0], tp[1], b[0] - nx * w, b[1] - ny * w], c2);
    poly(x, [b[0] + nx * w, b[1] + ny * w, tp[0], tp[1], b[0] + nx * w * 0.05, b[1] + ny * w * 0.05], c1);
  }
  // ---------------- golems ----------------
  // Six builds (P.arch, set per species in RULES): the colossus (gorilla arms with fists bigger than its head, a small
  // head sunk between boulder shoulders), the sentinel (an upright carved statue with its weapon and maybe a shield; the
  // tempest one floats on its storm), the doll and the turret (two machines), the gargoyle (a crouching horned demon on
  // stone wings) and the roller (a boulder that rolls at you). Stone is hewn: jittered convex chunks lit as facets, each
  // its own mass so seams part the stones, the seams glowing where magma or magic binds them. Each species adds tells.
  var CUT = { block: { n: 4, jag: 0.05, rot: 0.785, dome: 0.03 }, rough: { n: 9, jag: 0.24, dome: 0.16 }, sharp: { n: 5, jag: 0.32, dome: 0 }, slab: { n: 6, jag: 0.16, dome: 0.07 }, ice: { n: 6, jag: 0.28, dome: 0.02 } };
  // hewn stone: a jittered convex polygon inscribed in the ellipse rx, ry turned by ang, lit as facets (a flat face inside
  // a bevel ring whose facets tilt toward their own edge: lit top, mid right, shaded left, dark underside)
  function hewn(x, p, rx, ry, ang, M, seed, o) {
    o = o || CUT.slab; rx = Math.max(1, rx); ry = Math.max(1, ry); G.seq++;
    var mat = matId(M), mass = massOf(mat), T = o.tex !== undefined ? o.tex : G.tex[mat] || 0, n = o.n || 6, jag = o.jag === undefined ? 0.16 : o.jag, dome = o.dome === undefined ? 0.07 : o.dome;
    var c = Math.cos(ang || 0), s = Math.sin(ang || 0), k, V = [], E = [], fit = 1 / Math.cos(Math.PI / n), mn = Math.min(rx, ry), bev = Math.max(1.1, Math.min(3, mn * 0.3)), sd = (G.seq * 7) & 7;
    for (k = 0; k < n; k++) { var h = qhash(seed * 7 + 3, k + 11), a = (k + ((h & 63) / 63 - 0.5) * 0.45) / n * 6.283 + (o.rot === undefined ? 0.3 : o.rot), rr = fit * (1 - ((h >>> 6) & 63) / 63 * jag); V.push([Math.cos(a) * rx * rr, Math.sin(a) * ry * rr]); }
    for (k = 0; k < n; k++) { var A = V[k], B = V[(k + 1) % n], ex = B[0] - A[0], ey = B[1] - A[1], L = Math.sqrt(ex * ex + ey * ey) || 1; E.push([-ey / L, ex / L, (A[0] * ey - A[1] * ex) / L]); }
    var R2 = Math.ceil(Math.max(rx, ry) * fit + 1);
    for (var Y = Math.floor(p[1] - R2); Y <= Math.ceil(p[1] + R2); Y++) for (var X = Math.floor(p[0] - R2); X <= Math.ceil(p[0] + R2); X++) {
      var dx = X - p[0], dy = Y - p[1], lx = dx * c + dy * s, ly = dy * c - dx * s, dm = 1e9;
      for (k = 0; k < n; k++) { var dd = lx * E[k][0] + ly * E[k][1] + E[k][2]; if (dd < dm) dm = dd; }
      if (dm < -0.35) continue;
      shape(X, Y, Math.min(Math.max(dm, 0) + 0.35, bev) + Math.max(0, 1 - (lx * lx) / (rx * rx) - (ly * ly) / (ry * ry)) * mn * dome, mat, mass, T, Math.round(lx) + sd, Math.round(ly) + sd);
    }
    return mass;
  }
  // a hand-placed crack: a jagged dark line with a lit lip under it, clipped to one chunk
  function gcrack(x, p, ang, len, mass, M, seed) {
    var X = p[0], Y = p[1], pts = [], on = {}, k;
    for (k = 0; k < len; k++) { ang += ((qhash(seed, k) & 3) - 1.5) * 0.3; X += Math.cos(ang); Y += Math.sin(ang); var rx = Math.round(X), ry = Math.round(Y); if (onMass(rx, ry, mass)) { pts.push([rx, ry]); on[rx + ',' + ry] = 1; } else if (pts.length) break; }
    pts.forEach(function (q) { if (!on[(q[0] - 1) + ',' + (q[1] + 1)] && onMass(q[0] - 1, q[1] + 1, mass)) px(x, q[0] - 1, q[1] + 1, M.li); });
    pts.forEach(function (q) { px(x, q[0], q[1], M.dk); });
  }
  function dst(p, q) { var dx = q[0] - p[0], dy = q[1] - p[1]; return Math.sqrt(dx * dx + dy * dy); }
  function ang2(p, q) { return Math.atan2(q[1] - p[1], q[0] - p[0]); }
  function gline(x, p, q, col) { var n2 = Math.max(1, Math.ceil(dst(p, q))); for (var k = 0; k <= n2; k++) px(x, p[0] + (q[0] - p[0]) * k / n2, p[1] + (q[1] - p[1]) * k / n2, col); }
  function gbolt(x, p, q, seed, i) { // a lightning arc, re-forked every frame
    var n2 = Math.max(2, Math.round(dst(p, q) / 3)), pr = p, nx = -(q[1] - p[1]) / (dst(p, q) || 1), ny = (q[0] - p[0]) / (dst(p, q) || 1);
    for (var k = 1; k <= n2; k++) { var b = mix(p, q, k / n2), j = k < n2 ? ((qhash(seed + i * 31, k) % 5) - 2) * 1.1 : 0, nb = [b[0] + nx * j, b[1] + ny * j]; gline(x, pr, nb, k % 3 ? '#fff0a8' : '#f4f7fa'); pr = nb; }
  }
  function capTop(x, m, c1, c2, W) { for (var X = -4; X < W + 4; X++) { var y = topAt(X, m); if (y === null) continue; px(x, X, y, c1); if ((X * 7) % 3) px(x, X, y + 1, c2); if (!((X * 5) % 4)) px(x, X, y + 2, c2); } } // moss or snow on top faces
  function puff(x, X, Y, r, col, thin) { for (var yy = -Math.ceil(r); yy <= r; yy++) for (var xx = -Math.ceil(r); xx <= r; xx++) { var d = (xx * xx + yy * yy) / (r * r); if (d <= 1 && ((!thin && d < 0.4) || (Math.round(X + xx) + Math.round(Y + yy)) % 2 === 0)) px(x, X + xx, Y + yy, col); } } // a round puff of smoke or cloud, dithered at its edge (all through when thin)
  function icicles(x, p, q, n2, len, seed) { for (var k = 0; k < n2; k++) { var b = mix(p, q, (k + 0.5) / n2), l = len * (0.45 + (qhash(seed, k) % 6) / 9); poly(x, [b[0] - l * 0.24, b[1] - 1, b[0] + l * 0.24, b[1] - 1, b[0] + l * 0.06, b[1] + l], k % 2 ? '#c8f0ff' : '#f4f7fa'); } }
  // the heavy biped every walking golem stands on: hips that bob and sink into the slam, a torso frame leaning on them
  function grig(W, H, anim, i, n, leg, lean, slamLean) {
    var R = { H: H, gy: H + 1, u: H / 30, f: i / n, walk: anim === 'walk', a: atkK(anim, i), i: i };
    R.t = R.f * 6.283; R.up = anim === 'atk' && R.a < 0 ? -R.a : 0; R.slam = R.a > 0 ? Math.min(1, R.a) : 0; R.over = R.a > 1 ? R.a - 1 : 0; R.recoil = anim === 'hurt' ? -R.a : 0;
    R.LL = H * leg; var bob = R.walk ? Math.abs(Math.sin(R.t)) * R.u * 1.4 : Math.sin(R.t) * R.u * 0.5;
    R.hip = [W * 0.44 + R.slam * H * 0.05 - R.recoil * 2 * R.u, R.gy - R.LL - H * 0.04 + R.up * H * 0.03 + R.slam * H * 0.06 + R.over * H * 0.08 - bob];
    R.lean = lean + R.slam * slamLean - R.up * 0.22 - R.recoil * 0.25;
    R.T = function (dx, dy) { var lc = Math.cos(R.lean), ls = Math.sin(R.lean); return [R.hip[0] + dx * lc - dy * ls, R.hip[1] + dx * ls + dy * lc]; };
    return R;
  }
  function gleg(R, ph, far, stride, stance) { // [hip, knee, ankle, foot]: the knee bent forward, the foot planted or stepping
    var H = R.H, hp = far ? [R.hip[0] - H * 0.07, R.hip[1] - R.u] : [R.hip[0] + H * 0.05, R.hip[1]], ft;
    if (R.walk) ft = step(R.f + ph, hp[0] + H * 0.02, H * stride, H * 0.07, R.gy);
    else ft = [hp[0] + (far ? -H * stance : H * stance * 0.6) + R.slam * (far ? -H * 0.06 : H * 0.05), R.gy, 0];
    var an = [ft[0] - H * 0.01, ft[1] - H * 0.06]; return [hp, ik(hp, an, R.LL * 0.52, R.LL * 0.48, -1), an, ft];
  }
  function gset(P) { // body, far (darker) and near (a shade lighter) ramps, pitted unless polished, seams glowing in P.seam
    var c = P.col, M = ramp(c), MB = ramp(S().shade(c, -0.28)), MN = ramp(S().shade(c, 0.06)), tx = P.smooth ? 0 : 9;
    if (P.seam) { M = lined(M, P.seam); MB = lined(MB, S().shade(P.seam, -0.25)); MN = lined(MN, P.seam); }
    [M, MB, MN].forEach(function (m) { G.tex[matId(m)] = tx; });
    return { M: M, MB: MB, MN: MN, TR: ramp(P.trim || '#ffd36b') };
  }
  function golem(x, P, W, H, anim, i, n) { SEP = P.arch !== 'doll' && P.arch !== 'turret'; return (GOLEM[P.arch] || GOLEM.colossus)(x, P, W, H, anim, i, n); } // stone chunks stay apart; machines merge
  var GOLEM = {
    // gorilla arms with fists bigger than the head, a chest of boulders over a narrow waist, short pillar legs; both arms
    // rise overhead on the wind-up and slam the ground
    colossus: function (x, P, W, H, anim, i, n) {
      var R = grig(W, H, anim, i, n, 0.26 * (P.tall || 1), 0.14 + (P.hunch || 0), 0.35), u = R.u, gy = R.gy, T = R.T, k, sd = (P.seed % 89) * 13;
      var C = gset(P), M = C.M, MB = C.MB, MN = C.MN, bk = P.bulk || 1, fs = P.fist || 1, cut = CUT[P.cut || 'slab'], AR = [], op = R.slam > 0.5 ? 1 : R.recoil > 0.3 ? 0.8 : 0, MS = [];
      if (P.defect && anim === 'idle' && i % 5 === 3) R.hip[0] += u; // a stuck gear jolts it
      function hw(p, rx, ry, a, MM, s, o) { var m = hewn(x, p, rx, ry, a, MM, sd + s, o || cut); MS.push([m, p, rx, ry]); return m; }
      function limb(p, q, w, MM, s) { return hw(mix(p, q, 0.5), dst(p, q) / 2 + w * 0.45, w, ang2(p, q), MM, s); }
      function leg(ph, far) {
        var L = gleg(R, ph, far, 0.2, 0.08), MM = far ? MB : M, s = far ? 40 : 50, ft = L[3];
        limb(L[0], L[1], H * 0.085 * bk, MM, s); limb(L[1], L[2], H * 0.075 * bk, MM, s + 1);
        hw([ft[0] + H * 0.02, ft[1] - H * 0.04], H * 0.1 * bk, H * 0.045, 0, MM, s + 2, CUT.slab); // foot
        hw([ft[0] + H * 0.11 * bk, ft[1] - H * 0.028], H * 0.035, H * 0.028, 0, MM, s + 3, CUT.rough); // toe
        if (P.patchLeg && !far) { box(x, mix(L[1], L[2], 0.5), H * 0.05, H * 0.07, ang2(L[1], L[2]), ramp('#56657e'), 0); px(x, L[1][0], L[1][1] + H * 0.03, '#b0bccb'); } // a mismatched iron shin
      }
      var ua = H * 0.2, fa = H * 0.23, reach = ua + fa;
      function fist(p, a, MM, s) { // a palm block with knuckles across its end
        var c = Math.cos(a), sn = Math.sin(a), F = H * 0.1 * fs;
        hw(p, F, F * 0.85, a, MM, s);
        for (var q = 0; q < 3; q++) { var o = (q - 1) * F * 0.6; hw([p[0] + c * F * 0.78 - sn * o, p[1] + sn * F * 0.78 + c * o], F * 0.34, F * 0.3, a, MM, s + q + 1, CUT.rough); }
      }
      function hammer(p, a) { // the smith's forearm ends in a forge hammer: an iron head across the arm, banded steel faces, the lower one still hot
        var c = Math.cos(a), sn = Math.sin(a), hc = [p[0] + c * H * 0.06, p[1] + sn * H * 0.06], IR = ramp('#3a3f4c'), FC = ramp('#6a7486'), lo = null; G.tex[matId(IR)] = 0; G.tex[matId(FC)] = 0;
        var hm = hewn(x, hc, H * 0.15, H * 0.09, a + 1.571, IR, sd + 77, CUT.block);
        [1, -1].forEach(function (g) { var fp = [hc[0] - sn * g * H * 0.15, hc[1] + c * g * H * 0.15]; hewn(x, fp, H * 0.04, H * 0.1, a + 1.571, FC, sd + 78 + g, CUT.block); if (!lo || fp[1] > lo[1]) lo = fp; });
        glow(x, [['e', lo[0], lo[1] + H * 0.02, H * 0.05, H * 0.035]], ['#fff0a8', '#ffd36b', '#ff8a3d', '#c4323a'], i);
        if (P.defect) gcrack(x, [hc[0] - c * H * 0.03, hc[1] - sn * H * 0.03], a + 1.2, H * 0.12, hm, IR, sd + 9);
      }
      function band(p, a, w, Mb) { box(x, p, H * 0.024, w, a, Mb || ramp('#425068'), 0); px(x, p[0] - Math.sin(a) * w * 0.5, p[1] + Math.cos(a) * w * 0.5, Mb ? '#fff0a8' : '#b0bccb'); }
      function arm(far) {
        var MM = far ? MB : MN, s = far ? 60 : 70, sh = far ? T(-H * 0.16, -H * 0.37) : T(H * 0.13, -H * 0.35), sw = R.walk ? Math.sin(R.t + (far ? 0 : Math.PI)) : 0;
        var rest = [sh[0] + H * (far ? 0.04 : 0.12) + sw * H * 0.1, Math.min(gy - H * 0.11, sh[1] + reach * 0.8)], top = [sh[0] - H * (far ? 0.07 : 0.03), sh[1] - reach * 0.86], hit = [sh[0] + H * (far ? 0.26 : 0.3), gy - H * 0.1];
        var hd = R.up ? mix(rest, top, R.up) : R.slam ? mix(rest, hit, R.slam) : R.recoil ? [rest[0] - R.recoil * H * 0.14, rest[1] - R.recoil * H * 0.12] : rest, el = ik(sh, hd, ua, fa, 1), A0 = AR[far ? 0 : 1] = { sh: sh, el: el, hd: hd };
        if (far && P.broken) { // a stump; the rest of that arm hangs beside it as rubble still held by the binding
          A0.pm = hw(sh, H * 0.1, H * 0.085, 0.6, MM, s, CUT.sharp);
          for (k = 0; k < 3; k++) hw([sh[0] - H * (0.03 + k * 0.05), sh[1] + H * (0.14 + k * 0.08) + Math.sin(R.t + k * 1.7) * u], H * (0.045 - k * 0.009), H * (0.038 - k * 0.007), k, MM, s + 5 + k, CUT.sharp);
          return;
        }
        limb(sh, el, H * 0.065 * bk, MM, s + 1);
        var a2 = ang2(el, hd);
        if (P.broken) { // the forearm broke in two and floats in place, the binding's light showing in the gaps
          for (k = 0; k < 2; k++) { var fq = mix(el, hd, 0.2 + k * 0.4); hw([fq[0], fq[1] + Math.sin(R.t * 1.5 + k) * u * 0.7], H * 0.05 * bk, H * 0.046 * bk, a2 + k * 0.5, MM, s + 30 + k, CUT.sharp); }
          fist([hd[0] + Math.cos(a2) * H * 0.04, hd[1] + Math.sin(a2) * H * 0.04], a2, MM, s + 3);
          for (k = 0; k < 3; k++) { var gq = mix(el, hd, 0.02 + k * 0.4); glow(x, [['e', gq[0], gq[1], H * 0.02, H * 0.02]], ['#f4f7fa', '#bff8ff', '#6fe4dc', '#17787e'], i); }
        } else { A0.fm = limb(el, hd, H * 0.085 * bk, MM, s + 2); if (P.hammer && !far) hammer(hd, a2); else fist(hd, a2, MM, s + 3); }
        if (P.bands) band(mix(el, hd, 0.62), a2, H * 0.09 * bk);
        if (P.rings) band(mix(el, hd, 0.86), a2, H * 0.088 * bk, C.TR);
        if (P.runes) for (k = 0; k < 2; k++) { var rq = mix(el, hd, 0.3 + k * 0.25); px(x, rq[0], rq[1], P.runec); px(x, rq[0] + 1, rq[1] - 1, P.runec); }
        A0.pm = hw(sh, H * 0.14 * bk, H * 0.11 * bk, R.lean + (far ? -0.3 : 0.2), MM, s + 8); // shoulder boulder over the arm root
        if (P.gear && !far) { blob(x, sh[0], sh[1], H * 0.055, H * 0.055, ramp('#7d5442')); for (k = 0; k < 10; k++) { var ga = k * 0.628 + R.t * 0.3; px(x, sh[0] + Math.cos(ga) * H * 0.065, sh[1] + Math.sin(ga) * H * 0.065, '#d8a040'); } px(x, sh[0], sh[1], '#141a26'); } // a turning gear on the shoulder
      }
      leg(0.5, true); arm(true);
      if (P.chimney) { var cb = T(-H * 0.14, -H * 0.44), ct = T(-H * (P.defect ? 0.27 : 0.19), -H * 0.6), CHI = ramp('#3a3f4c'), ca3 = ang2(cb, ct); G.tex[matId(CHI)] = 0; tube(x, cb, ct, H * 0.1, H * 0.085, CHI);
        hewn(x, ct, H * 0.075, H * 0.035, ca3 + 1.571, ramp('#2a2f3e'), sd + 79, CUT.block); glow(x, [['e', ct[0] + Math.cos(ca3) * u, ct[1] + Math.sin(ca3) * u, H * 0.045, H * 0.016]], ['#fff0a8', '#ffd36b', '#ff8a3d', '#c4323a'], i); // a flared rim, fire in its mouth
        for (k = 0; k < 3; k++) { var sy2 = ((i + k * 3.3) % 10) / 10; puff(x, ct[0] - H * 0.03 - sy2 * H * 0.14 + Math.sin(sy2 * 6 + k) * u, ct[1] - H * 0.05 - sy2 * H * 0.24, H * (0.022 + sy2 * 0.04), sy2 > 0.5 ? '#8d9bb0' : '#b0bccb', sy2 > 0.55); } } // the forge chimney, smoking
      if (P.geode) { var gb = T(-H * 0.13, -H * 0.46); for (k = 0; k < 7; k++) { var gl = H * (0.16 + ((k * 5) % 4) * 0.05); shard(x, [gb[0] + (k - 3) * H * 0.035, gb[1] + Math.abs(k - 3) * H * 0.02], gl, -1.57 + (k - 3) * 0.28 + (k % 2) * 0.08, '#ffd6f4', '#b067d4'); } } // a geode bursting from its back
      var bkm = hw(T(-H * 0.13, -H * 0.42), H * 0.16 * bk, H * 0.12 * bk, R.lean - 0.4, M, 13); // stone shell on the upper back
      hw(T(0, -H * 0.03), H * 0.15 * bk, H * 0.075, R.lean * 0.4, M, 10); // pelvis
      hw(T(H * 0.02, -H * 0.15), H * 0.14 * bk, H * 0.085, R.lean, M, 11); // waist
      var ch = T(H * 0.02, -H * 0.31), chm = hw(ch, H * 0.28 * bk, H * 0.17 * bk, R.lean, M, 12); // the chest, broad over a narrow waist
      if (P.prism) { var rb = T(-H * 0.22, -H * 0.42), RB = ['#ff8ab8', '#ffd36b', '#a6ffd6', '#7ab8ff', '#c48bff']; for (k = 0; k < 5; k++) for (var q = 0; q < H * 0.55; q++) { var bxq = rb[0] + q * 0.85, byq = rb[1] + q * 0.5 + k; if (onMass(bxq, byq, chm)) px(x, bxq, byq, RB[k]); } } // light split into a rainbow across its crystal chest
      if (P.runes) { var rn = T(H * 0.08, -H * 0.31), rl = H * 0.07; gline(x, [rn[0], rn[1] - rl], [rn[0], rn[1] + rl], P.runec); gline(x, [rn[0], rn[1] - rl * 0.3], [rn[0] + rl * 0.6, rn[1] - rl], P.runec); gline(x, [rn[0], rn[1] + rl * 0.1], [rn[0] - rl * 0.6, rn[1] - rl * 0.5], P.runec); } // a carved binding rune
      if (P.broken) { var cc = T(H * 0.08, -H * 0.3); gcrack(x, cc, -2.4, H * 0.24, chm, M, sd + 5); gcrack(x, cc, 0.5, H * 0.2, chm, M, sd + 6); glow(x, [['e', cc[0], cc[1], H * 0.045, H * 0.035]], ['#f4f7fa', '#bff8ff', '#6fe4dc', '#17787e'], i); } // the binding core showing through a split chest
      if (P.core) { var co = T(H * 0.08, -H * 0.3), cr2 = H * (0.05 + ((i * 7) % 3) * 0.004); glow(x, [['e', co[0], co[1], cr2, cr2]], ['#ffffff', '#ffd6f4', '#ff6fc8', '#b067d4'], i); }
      if (P.sun) { var sc = T(H * 0.07, -H * 0.31), sr = H * (0.07 + ((i * 7) % 3) * 0.005); for (k = 0; k < 8; k++) { var ra = k * 0.785 + R.t * 0.25; gline(x, [sc[0] + Math.cos(ra) * sr, sc[1] + Math.sin(ra) * sr], [sc[0] + Math.cos(ra) * sr * 1.55, sc[1] + Math.sin(ra) * sr * 1.55], k % 2 ? '#ffb24a' : '#ffd36b'); } glow(x, [['e', sc[0], sc[1], sr, sr]], ['#ffffff', '#fff0a8', '#ffd36b', '#ff8a3d'], i); } // a sun burning in its chest
      if (P.furnace) { var fc = T(-H * 0.09, -H * 0.25); rc(x, fc[0] - H * 0.09, fc[1] - H * 0.065, H * 0.18, H * 0.13, '#2a2f3e'); glow(x, [['e', fc[0], fc[1], H * 0.075, H * 0.05]], ['#fff0a8', '#ffd36b', '#ff8a3d', '#c4323a'], i); for (k = 0; k < 4; k++) rc(x, fc[0] - H * 0.06 + k * H * 0.04, fc[1] - H * 0.05, Math.max(1, H * 0.016), H * 0.1, '#2a2f3e'); if (P.defect) for (k = 0; k < 2; k++) px(x, fc[0] + H * 0.04, fc[1] + H * 0.06 + ((i + k * 4) % 7) * u, '#ffb24a'); } // the furnace grate (leaking on the defective one)
      if (P.patch) { var pc = T(-H * 0.06, -H * 0.37); box(x, pc, H * 0.08, H * 0.06, R.lean + 0.25, ramp('#56657e'), 0); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (g) { px(x, pc[0] + g[0] * H * 0.055, pc[1] + g[1] * H * 0.035, '#b0bccb'); }); } // a riveted patch
      leg(0, false);
      var hd = T(H * 0.24, -H * 0.43 + R.slam * H * 0.03 - R.recoil * H * 0.02), hr = H * 0.1 * (P.head || 1), ha = R.lean * 0.6 + (P.broken ? 0.2 : 0), hm2;
      if (P.lens) { // a round bronze head around one great lens
        hm2 = blob(x, hd[0], hd[1], hr * 1.2, hr * 1.1, M); var lx2 = hd[0] + hr * 0.45, ly2 = hd[1] + hr * 0.05, lr = Math.max(2, hr * 0.55);
        glow(x, [['e', lx2, ly2, lr + 1, lr + 1]], ['#352322', '#352322', '#24181a', '#141a26'], i); if (BLINK) rc(x, lx2 - lr * 0.6, ly2, lr * 1.2, 1, S().shade(P.eye, -0.4)); else { glow(x, [['e', lx2, ly2, lr * 0.62, lr * 0.62]], ['#ffffff', '#bff8ff', P.eye, '#17787e'], i); px(x, lx2 - lr * 0.3, ly2 - lr * 0.3, '#ffffff'); }
      } else if (P.prism) { // a prism for a head
        var pa = [hd[0] - hr, hd[1] + hr * 0.8], pb = [hd[0] + hr * 1.1, hd[1] + hr * 0.7], pt = [hd[0] + hr * 0.1, hd[1] - hr * 1.2];
        poly(x, fl([pa, pb, pt]), '#c9a6ff'); poly(x, fl([mix(pa, pb, 0.5), pb, pt]), '#a6e0ff'); rc(x, hd[0] + hr * 0.15, hd[1] + hr * 0.1, Math.max(2, hr * 0.5), Math.max(1, hr * 0.22), '#24181a'); if (!BLINK) { rc(x, hd[0] + hr * 0.2, hd[1] + hr * 0.1, Math.max(2, hr * 0.4), Math.max(1, hr * 0.18), '#f4f7fa'); }
      } else {
        hm2 = hw(hd, hr * 1.05, hr * 0.92, ha, M, 20); // skull
        hw([hd[0] + hr * 0.3, hd[1] + hr * (0.72 + op * 0.25)], hr * 0.78, hr * 0.32, ha + op * 0.2, M, 22); // jaw
        hw([hd[0] + hr * 0.32, hd[1] - hr * 0.5], hr * 0.98, hr * 0.36, ha + 0.06, M, 21); // brow ledge
        var ex = hd[0] + hr * 0.52, ey = hd[1] - hr * 0.06;
        rc(x, ex - hr * 0.78, ey - Math.max(1, hr * 0.16), hr * 1.12, Math.max(2, hr * 0.34), '#06070d'); // the socket under the brow
        if (BLINK) rc(x, ex - hr * 0.2, ey, hr * 0.45, 1, S().shade(P.eye, -0.4));
        else { rc(x, ex - hr * 0.16, ey - 0.5, Math.max(2, hr * 0.38), Math.max(1, hr * 0.2), P.eye); px(x, ex, ey - 0.5, '#fff0a8'); if (!P.oneEye) rc(x, ex - hr * 0.64, ey - 0.5, Math.max(1, hr * 0.22), Math.max(1, hr * 0.16), S().shade(P.eye, -0.25)); }
        if (P.ice && !BLINK && anim === 'idle' && i % 5 < 2) for (k = 0; k < 3; k++) px(x, hd[0] + hr * (1.3 + k * 0.4), hd[1] + hr * (0.6 - k * 0.3), k ? '#d6f4ff' : '#f4f7fa'); // frosty breath
      }
      arm(false);
      var tops = [bkm, chm, AR[1].pm, AR[0].pm, hm2];
      if (P.moss) tops.forEach(function (m) { if (m !== undefined) capTop(x, m, '#5c9e56', '#3f804c', W); });
      if (P.ice) { tops.forEach(function (m) { if (m !== undefined) capTop(x, m, '#f4f7fa', '#d6f4ff', W); }); AR.forEach(function (A0, j) { if (A0.fm !== undefined) icicles(x, [A0.el[0] - H * 0.03, A0.el[1] + H * 0.05], [A0.hd[0] - H * 0.06, A0.hd[1] - H * 0.02], 3, H * 0.08, sd + j); }); icicles(x, T(-H * 0.12, -H * 0.17), T(H * 0.16, -H * 0.17), 4, H * 0.1, sd + 7); }
      if (P.sprout) for (k = 0; k < 7; k++) { var sp3 = k < 4 ? [hd[0] - hr * 0.6 + k * hr * 0.45, hd[1] - hr * 0.85] : [AR[1].sh[0] - H * 0.06 + (k - 4) * H * 0.04, AR[1].sh[1] - H * 0.1]; tuft(x, sp3[0], sp3[1], H * (0.04 + (k % 3) * 0.015), -1.57 + ((k * 5) % 5 - 2) * 0.25 + Math.sin(R.t + k) * 0.08, Math.max(1.2, H * 0.016), ramp(k % 2 ? '#86bf68' : '#5c9e56')); } // grass on its crown and shoulder
      if (P.lily) { var lp = [AR[1].sh[0] - H * 0.02, AR[1].sh[1] - H * 0.11]; poly(x, [lp[0] - H * 0.08, lp[1], lp[0] + H * 0.08, lp[1] - H * 0.01, lp[0] + H * 0.06, lp[1] + H * 0.025, lp[0] - H * 0.06, lp[1] + H * 0.025], '#3f804c'); poly(x, [lp[0] - H * 0.015, lp[1] - H * 0.01, lp[0] + H * 0.035, lp[1] - H * 0.01, lp[0] + H * 0.01, lp[1] - H * 0.06], '#ff9ab8'); px(x, lp[0] + H * 0.01, lp[1] - H * 0.02, '#fff0a8'); } // a lily on its shoulder
      if (P.algae) AR.forEach(function (A0, j) { if (A0.fm === undefined) return; for (k = 0; k < 2; k++) { var ab = mix(A0.el, A0.hd, 0.3 + k * 0.35), al = H * (0.1 + k * 0.04), sw3 = Math.sin(R.t + j + k) * u; tube(x, [ab[0], ab[1] + H * 0.05], [ab[0] - u + sw3, ab[1] + H * 0.05 + al], 2, 1, ramp(k ? '#5c9e56' : '#3f804c')); } }); // weed trailing from its arms
      if (P.drip) for (k = 0; k < 3; k++) { var A1 = AR[k % 2 ? 0 : 1], dp = [A1.hd[0] + (k - 1) * H * 0.04, A1.hd[1] + H * 0.09 + ((i * 3 + k * 5) % 9) * u]; if (dp[1] < gy) px(x, dp[0], dp[1], k % 2 ? '#7ab8ff' : '#bff8ff'); } // water running off it
      if (P.gloss) MS.forEach(function (e, j) { if (j % 2 || e[2] < H * 0.06) return; var gx = e[1][0] + e[2] * 0.3, gy2 = e[1][1] - e[3] * 0.45; if (onMass(gx, gy2, e[0])) { px(x, gx, gy2, '#f4f7fa'); if (onMass(gx + 1, gy2, e[0])) px(x, gx + 1, gy2, '#d6c4ff'); } }); // polished onyx catching the light
      if (P.verdigris) MS.forEach(function (e, j) { if (j % 3 !== 1) return; for (var q = 0; q < 3; q++) { var vx = e[1][0] - e[2] * (0.3 - q * 0.25), vy = e[1][1] + e[3] * (0.2 + (q % 2) * 0.25); if (onMass(vx, vy, e[0])) { px(x, vx, vy, '#4fa89a'); if (onMass(vx + 1, vy, e[0])) px(x, vx + 1, vy, '#6fc8b4'); } } }); // green patina on old bronze
      if (P.flames) [AR[0].sh, AR[1].sh].forEach(function (s2, j) { var fh = H * (0.16 + ((i + j * 3) % 4) * 0.025); glow(x, [['c', s2[0], s2[1] - H * 0.06, s2[0] - H * 0.04 + Math.sin(R.t * 2 + j) * u, s2[1] - H * 0.06 - fh, H * 0.06, 1]], ['#fff0a8', '#ffd36b', '#ff8a3d', '#c4323a'], i, true); }); // flames off its shoulders
      if (P.seam === '#ff8a3d' || P.flames) for (k = 0; k < 4; k++) px(x, R.hip[0] + ((k * 37 + i * 11) % 30 - 15) * u * 0.7, R.hip[1] - H * 0.55 - ((i * 3 + k * 7) % 12) * u, k % 2 ? '#ffb24a' : '#ff8a3d'); // embers
      if (P.defect && i % 3 === 0) for (k = 0; k < 4; k++) px(x, AR[1].hd[0] + ((k * 13 + i * 7) % 9 - 4) * u, AR[1].hd[1] - ((k * 5 + i) % 7) * u, k % 2 ? '#fff0a8' : '#ffd36b'); // sparks off the cracked hammer
      if (P.prism) for (k = 0; k < 4; k++) { var spx = R.hip[0] + ((k * 41 + i * 13) % 50 - 25) * u * 0.8, spy = R.hip[1] - H * (0.2 + ((k * 17 + i * 5) % 9) * 0.06); px(x, spx, spy, '#ffffff'); px(x, spx - 1, spy, k % 2 ? '#ffb3d9' : '#a6e0ff'); px(x, spx + 1, spy, k % 2 ? '#a6ffd6' : '#fff2a6'); } // refracted sparkles
      if (R.a > 1) { var A2 = AR[1]; dust(x, A2.hd[0] + H * 0.05, gy - 1, 7, u, M.dk); smear(x, A2.sh, reach * 0.95, ang2(A2.sh, A2.hd), 1.3, 3 * u); }
    },
    // an upright carved statue: greaves, a skirt of stone plates, a helm (or a cowl, a spirit flame, a storm head), its
    // weapon in the near hand (chopped down or thrust), a shield on the far arm; the tempest one floats on bound stones
    sentinel: function (x, P, W, H, anim, i, n) {
      var fly = P.float, R = grig(W, H, anim, i, n, fly ? 0.3 : 0.36, 0.05, 0.22), u = R.u, gy = R.gy, T = R.T, k, sd = (P.seed % 89) * 13;
      var C = gset(P), M = C.M, MB = C.MB, MN = C.MN, TR = C.TR, cut = CUT[P.cut || 'block'], WP = P.weapon || 'none', thrust = WP === 'spear' || WP === 'icespear' || WP === 'lance', two = WP === 'greatsword' || WP === 'halberd' || WP === 'hammer' || WP === 'crysthalberd';
      if (fly) R.hip[1] -= H * 0.06 + Math.sin(R.t) * u * 1.5;
      function hw(p, rx, ry, a, MM, s, o) { return hewn(x, p, rx, ry, a, MM, sd + s, o || cut); }
      function limb(p, q, w, MM, s) { return hw(mix(p, q, 0.5), dst(p, q) / 2 + w * 0.45, w, ang2(p, q), MM, s); }
      function leg(ph, far) {
        var L = gleg(R, ph, far, 0.22, 0.07), MM = far ? MB : M, s = far ? 40 : 50, ft = L[3];
        limb(L[0], L[1], H * 0.072, MM, s); limb(L[1], L[2], H * 0.062, MM, s + 1);
        hw([ft[0] + H * 0.025, ft[1] - H * 0.033], H * 0.085, H * 0.036, 0, MM, s + 2, CUT.slab); // sabaton
        if (P.metal) { tube(x, mix(L[0], L[1], 0.35), mix(L[1], L[2], 0.55), Math.max(1.5, H * 0.02), Math.max(1.5, H * 0.02), ramp('#2a2f3e')); blob(x, L[1][0], L[1][1], H * 0.036, H * 0.036, ramp('#8d9bb0')); } // a piston behind the knee
        else hw(L[1], H * 0.052, H * 0.046, 0.3, MM, s + 3, CUT.sharp); // knee guard
      }
      function storm() { // a funnel of wind under the waist, three bound stones orbiting down it, a bolt grounding through it
        for (k = 0; k < 5; k++) puff(x, R.hip[0] + Math.sin(R.t * 2 + k * 1.3) * u * (1 + k * 0.4), R.hip[1] + H * (0.05 + k * 0.065), H * (0.11 - k * 0.018), k % 2 ? '#56657e' : '#6a7486', k > 2); // storm cloud narrowing to the ground
        for (k = 0; k < 3; k++) { var ry3 = R.hip[1] + H * (0.08 + k * 0.08), rr3 = H * (0.12 - k * 0.025); for (var q = 0; q < 20; q++) { var qa = q * 0.314 + R.t * 2 + k; if (Math.sin(qa) > 0.3) px(x, R.hip[0] + Math.cos(qa) * rr3, ry3 + Math.sin(qa) * rr3 * 0.25, (q + k) % 3 ? '#d6dee7' : '#f4f7fa'); } } // wind streaking round it
        for (k = 0; k < 3; k++) { var oa = R.t * 2 + k * 2.09; hw([R.hip[0] + Math.cos(oa) * H * (0.11 - k * 0.02), R.hip[1] + H * (0.1 + k * 0.09) + Math.sin(oa) * u], H * (0.06 - k * 0.012), H * (0.045 - k * 0.008), oa, k % 2 ? MB : M, 80 + k, CUT.sharp); }
        if (i % 2 === 0) gbolt(x, [R.hip[0], R.hip[1] + H * 0.12], [R.hip[0] + H * 0.03, gy - 1], sd + 5, i);
        for (k = 0; k < 7; k++) { var ga2 = k * 0.9 + R.t; px(x, R.hip[0] + Math.cos(ga2) * H * 0.12, gy - 1 + Math.sin(ga2) * u * 0.6, k % 2 ? '#8d9bb0' : '#b0bccb'); } // dust whirling where it touches down
      }
      var sh = T(H * 0.1, -H * 0.44), shF = T(-H * 0.1, -H * 0.45), ua = H * 0.17, fa = H * 0.17;
      var rest = [sh[0] + H * 0.07, sh[1] + H * 0.27], wa0 = -1.42, ups = thrust ? [sh[0] - H * 0.12, sh[1] + H * 0.14] : WP === 'none' ? [sh[0] - H * 0.14, sh[1] + H * 0.05] : [sh[0] - H * 0.06, sh[1] - H * 0.06], waU = thrust ? -0.12 : -2.7; // the chop is cocked behind the shoulder
      var hits = thrust ? [sh[0] + H * 0.26, sh[1] + H * 0.1] : WP === 'none' ? [sh[0] + H * 0.33, sh[1] + H * 0.04] : [sh[0] + H * 0.27, sh[1] + H * 0.13], waH = thrust ? 0.02 : 0.62 + R.over * 0.2;
      if (R.walk) rest[1] += Math.sin(R.t * 2) * u * 0.6;
      var hand = R.up ? mix(rest, ups, R.up) : R.slam ? mix(rest, hits, R.slam) : R.recoil ? [rest[0] - R.recoil * H * 0.06, rest[1] - R.recoil * H * 0.04] : rest;
      var wa = R.up ? wa0 + (waU - wa0) * R.up : R.slam ? wa0 + (waH - wa0) * R.slam : wa0 - R.recoil * 0.4, wc = Math.cos(wa), ws = Math.sin(wa);
      var handF = two ? [hand[0] - wc * H * 0.13, hand[1] - ws * H * 0.13] : P.shield ? [shF[0] + H * 0.17 - R.up * H * 0.05, shF[1] + H * 0.2] : R.walk ? [shF[0] + Math.sin(R.t) * H * 0.06, shF[1] + H * 0.3] : [shF[0] + H * 0.03, shF[1] + H * 0.31];
      function weapon() { // through the near hand: the hand is drawn over the haft
        var L1 = H * (WP === 'greatsword' ? 0.54 : WP === 'hammer' ? 0.48 : 0.62), L0 = H * (WP === 'greatsword' ? 0.1 : 0.26), b0 = [hand[0] - wc * L0, hand[1] - ws * L0], tip = [hand[0] + wc * L1, hand[1] + ws * L1], nx = -ws, ny = wc, k2;
        function at(t2, o) { return [hand[0] + wc * L1 * t2 + nx * o, hand[1] + ws * L1 * t2 + ny * o]; }
        if (WP === 'greatsword') {
          var bw2 = H * 0.045; poly(x, fl([at(0.12, bw2), at(0.88, bw2 * 0.8), tip, at(0.88, -bw2 * 0.8), at(0.12, -bw2)]), '#e8eef6'); gline(x, at(0.15, 0), at(0.85, 0), '#b0bccb'); // blade and fuller
          tube(x, at(0.1, H * 0.09), at(0.1, -H * 0.09), H * 0.035, H * 0.035, TR); tube(x, b0, at(0.05, 0), H * 0.03, H * 0.03, ramp('#4a302a')); blob(x, b0[0], b0[1], H * 0.03, H * 0.03, TR); // guard, grip, pommel
          if (P.trim) for (k2 = 0; k2 < 3; k2++) { var gq = at(0.3 + k2 * 0.2, 0); px(x, gq[0], gq[1], '#fff0a8'); } // light running down the blade
          return;
        }
        var HF = WP === 'icespear' ? ramp('#bff8ff') : WP === 'crysthalberd' ? ramp('#36195a') : WP === 'lance' ? ramp('#d6dee7') : ramp('#4a302a');
        if (WP === 'lance') { poly(x, fl([at(0.02, H * 0.06), tip, at(0.02, -H * 0.06)]), '#d6dee7'); poly(x, fl([at(0.02, H * 0.06), tip, at(0.02, 0)]), '#f4f7fa'); tube(x, b0, at(0.02, 0), H * 0.03, H * 0.03, HF); box(x, at(0.0, 0), H * 0.02, H * 0.08, wa, TR, 0); return; } // a lance: a long steel cone over a vamplate
        tube(x, b0, at(0.9, 0), H * 0.03, H * 0.026, HF);
        if (WP === 'spear') { poly(x, fl([at(0.86, 0), at(0.93, H * 0.05), tip, at(0.93, -H * 0.05)]), '#d8a040'); poly(x, fl([at(0.86, 0), at(0.93, H * 0.05), tip]), '#fff0a8'); for (k2 = 0; k2 < 3; k2++) { var tq = at(0.82, 0); tube(x, tq, [tq[0] - u + k2 * u, tq[1] + H * 0.07 + Math.sin(R.t + k2) * u], 1.5, 1, ramp('#c4323a')); } } // leaf blade, a red tassel
        else if (WP === 'icespear') shard(x, at(0.82, 0), H * 0.2, wa, '#f4f7fa', '#7ab8ff');
        else if (WP === 'halberd') { poly(x, fl([at(0.68, H * 0.02), at(0.66, H * 0.15), at(0.8, H * 0.17), at(0.84, H * 0.02)]), '#d6dee7'); poly(x, fl([at(0.72, -H * 0.02), at(0.74, -H * 0.08), at(0.8, -H * 0.02)]), '#b0bccb'); poly(x, fl([at(0.88, H * 0.025), tip, at(0.88, -H * 0.025)]), '#f4f7fa'); box(x, at(0.64, 0), H * 0.015, H * 0.04, wa, TR, 0); } // axe blade, back hook, spike, a gold collar
        else if (WP === 'crysthalberd') { shard(x, at(0.66, -H * 0.02), H * 0.17, wa - 1.2, '#ffd6f4', '#b067d4'); shard(x, at(0.8, 0), H * 0.2, wa, '#ffd6f4', '#ff6fc8'); } // crystal blade and point
        else if (WP === 'hammer') { var hh = at(0.92, 0), HM = lined(ramp('#2a2f3e'), '#ff8a3d'); box(x, hh, H * 0.13, H * 0.075, wa + 1.571, HM, 0); for (k2 = -1; k2 <= 1; k2 += 2) gline(x, [hh[0] + nx * H * 0.1 * k2 - wc * H * 0.03, hh[1] + ny * H * 0.1 * k2 - ws * H * 0.03], [hh[0] + nx * H * 0.1 * k2 + wc * H * 0.03, hh[1] + ny * H * 0.1 * k2 + ws * H * 0.03], '#ffb24a'); } // a forge hammer, glowing at its faces
      }
      function shield() { // on the far arm, held across the body
        var sp = [handF[0] + H * 0.03, handF[1] + H * 0.01];
        if (P.shield === 'tower') { var tm = box(x, sp, H * 0.1, H * 0.21, 0.03, M, 0); box(x, sp, H * 0.075, H * 0.185, 0.03, MN, 0); rc(x, sp[0] - H * 0.03, sp[1] - H * 0.06, H * 0.06, Math.max(1, H * 0.02), C.TR.b); for (k = 0; k < 3; k++) rc(x, sp[0] - H * 0.03 + k * H * 0.025, sp[1] - H * 0.09, Math.max(1, H * 0.012), H * 0.03, C.TR.b); rc(x, sp[0] - H * 0.005, sp[1] - H * 0.02, Math.max(1, H * 0.012), H * 0.1, C.TR.b); return tm; } // a tower shield with a crowned crest
        if (P.shield === 'slab') { var SL = ramp(S().shade(P.col, -0.2)); G.tex[matId(SL)] = 9; var sm = hw(sp, H * 0.1, H * 0.17, 0.05, SL, 90, CUT.block); var ec = [sp[0] + H * 0.01, sp[1] - H * 0.02]; gline(x, [ec[0] - H * 0.05, ec[1]], [ec[0] + H * 0.05, ec[1]], '#d8a040'); gline(x, [ec[0] - H * 0.05, ec[1]], [ec[0], ec[1] - H * 0.03], '#d8a040'); gline(x, [ec[0], ec[1] - H * 0.03], [ec[0] + H * 0.05, ec[1]], '#d8a040'); gline(x, [ec[0] - H * 0.04, ec[1]], [ec[0], ec[1] + H * 0.025], '#d8a040'); gline(x, [ec[0], ec[1] + H * 0.025], [ec[0] + H * 0.04, ec[1]], '#d8a040'); px(x, ec[0], ec[1] - u * 0.5, '#24181a'); gline(x, [ec[0] - H * 0.01, ec[1] + H * 0.03], [ec[0] - H * 0.03, ec[1] + H * 0.08], '#d8a040'); return sm; } // a stone slab with an engraved eye
        if (P.shield === 'anvil') { var AV = lined(ramp('#2a2f3e'), '#ff8a3d'); G.tex[matId(AV)] = 0; poly(x, [sp[0] - H * 0.13, sp[1] - H * 0.1, sp[0] + H * 0.14, sp[1] - H * 0.1, sp[0] + H * 0.08, sp[1] - H * 0.03, sp[0] + H * 0.05, sp[1] + H * 0.12, sp[0] - H * 0.06, sp[1] + H * 0.12, sp[0] - H * 0.07, sp[1] - H * 0.03], '#3a3f4c'); gline(x, [sp[0] - H * 0.12, sp[1] - H * 0.095], [sp[0] + H * 0.13, sp[1] - H * 0.095], '#8d9bb0'); gline(x, [sp[0] - H * 0.02, sp[1] - H * 0.02], [sp[0] + H * 0.01, sp[1] + H * 0.09], '#ff8a3d'); return null; } // an anvil for a shield
        if (P.shield === 'round') { var rm = blob(x, sp[0], sp[1], H * 0.12, H * 0.13, ramp('#b0bccb')); for (k = 0; k < 16; k++) { var ra2 = k * 0.393; px(x, sp[0] + Math.cos(ra2) * H * 0.115, sp[1] + Math.sin(ra2) * H * 0.125, C.TR.b); } blob(x, sp[0] + H * 0.01, sp[1], H * 0.035, H * 0.035, C.TR); return rm; } // a round steel shield with a gold rim and boss
      }
      function arm(far) {
        var MM = far ? MB : MN, s = far ? 60 : 70, s0 = far ? shF : sh, hd = far ? handF : hand, el = ik(s0, hd, ua, fa, 1);
        limb(s0, el, H * 0.055, MM, s + 1); limb(el, hd, H * 0.058, MM, s + 2);
        hw(hd, H * 0.045, H * 0.04, ang2(el, hd), MM, s + 3, CUT.slab); // hand
        if (P.chains) { var wr = mix(el, hd, 0.8); box(x, wr, H * 0.022, H * 0.06, ang2(el, hd), ramp('#56657e'), 0); for (k = 0; k < 5; k++) { var cy2 = wr[1] + H * 0.03 + k * H * 0.03, cx2 = wr[0] - k * u * 0.3 + Math.sin(R.t + k * 0.6 + (far ? 1 : 0)) * u * k * 0.35; rc(x, cx2 - u * 0.5, cy2, Math.max(1, u * (k % 2 ? 1 : 1.6)), Math.max(1, u * (k % 2 ? 1.6 : 1)), k % 2 ? '#8d9bb0' : '#56657e'); } } // a broken shackle trailing chain
        if (WP === 'none' && !far && R.slam > 0.6) glow(x, [['e', hd[0] + H * 0.05, hd[1], H * 0.05, H * 0.05]], P.head === 'flame' ? ['#ffffff', '#ffd6f4', '#ff6fc8', '#b067d4'] : ['#ffffff', '#fff0a8', '#bff8ff', '#7ab8ff'], i, true); // the blow lands as a burst
        var pm = hw([s0[0] - H * 0.01, s0[1] + u], H * 0.1, H * 0.075, R.lean + (far ? -0.35 : 0.25), MM, s + 8, P.cut === 'block' ? CUT.slab : cut); // pauldron
        if (P.pauldronShards) for (k = 0; k < 3; k++) shard(x, [s0[0] - H * 0.04 + k * H * 0.035, s0[1] - H * 0.04], H * (0.08 + (k % 2) * 0.05), -1.9 + k * 0.3, '#ffd6f4', far ? '#7c41a8' : '#b067d4');
        if (P.ice) icicles(x, [s0[0] - H * 0.08, s0[1] + H * 0.06], [s0[0] + H * 0.08, s0[1] + H * 0.06], 3, H * 0.07, sd + s);
        return pm;
      }
      if (fly) storm(); else leg(0.5, true);
      if (!P.shield && !two) arm(true);
      if (P.cape) { var cp1 = T(-H * 0.1, -H * 0.44), cp2 = T(-H * 0.2, -H * 0.02); hw(mix(cp1, cp2, 0.5), dst(cp1, cp2) / 2, H * 0.1, ang2(cp1, cp2), MB, 15, CUT.slab); } // a carved cape hanging behind
      var bkm = hw(T(-H * 0.08, -H * 0.36), H * 0.12, H * 0.13, R.lean - 0.15, M, 13); // back plate
      hw(T(0, -H * 0.02), H * 0.12, H * 0.06, 0, M, 10); // pelvis
      if (!fly) for (k = 0; k < 3; k++) hw(T(H * (-0.07 + k * 0.08), H * 0.07), H * 0.045, H * 0.08, 0.12 - k * 0.06, k === 2 ? MN : M, 16 + k, CUT.slab); // a skirt of stone plates
      hw(T(H * 0.01, -H * 0.13), H * 0.1, H * 0.07, R.lean, M, 11); // waist
      var ch = T(H * 0.02, -H * 0.31), chm = hw(ch, H * 0.17, H * 0.15, R.lean, M, 12); // the breastplate
      if (P.trim) { var tl = T(-H * 0.12, -H * 0.2), tr2 = T(H * 0.16, -H * 0.2); gline(x, tl, tr2, C.TR.b); } // a gilded rim
      if (P.head === 'flame' || P.seam === '#d36bff') for (k = 0; k < 3; k++) gcrack(x, T(H * (-0.06 + k * 0.07), -H * (0.38 - k * 0.04)), 1.2 + k * 0.4, H * 0.18, chm, { dk: P.seam || '#d36bff', li: '#f4b8ff' }, sd + k); // corruption veins
      if (P.crest === 'halo') { var lr2 = T(H * 0.07, -H * 0.32); rc(x, lr2[0] - H * 0.05, lr2[1], H * 0.1, Math.max(1, H * 0.016), '#fff0a8'); rc(x, lr2[0], lr2[1] - H * 0.05, Math.max(1, H * 0.016), H * 0.1, '#fff0a8'); px(x, lr2[0], lr2[1], '#ffffff'); } // a light rune
      if (P.sand && i % 2 === 0) for (k = 0; k < 4; k++) px(x, ch[0] - H * 0.04, ch[1] + H * 0.08 + ((i * 2 + k * 4) % 14) * u, k % 2 ? '#e0c890' : '#c9a074'); // sand trickling from a crack
      if (!fly) leg(0, false);
      // the head: a helm with a visor slit and a crest, a cowl, a spirit flame, or the storm's flat stone
      var hd = T(H * 0.07, -H * 0.53 + R.slam * H * 0.02), hr = H * 0.085, hm2, ey3 = hd[1] - hr * 0.05;
      if (P.crest === 'halo') { for (k = 0; k < 20; k++) { var ha2 = k * 0.314; px(x, hd[0] - hr * 0.35 + Math.cos(ha2) * hr * 1.5, hd[1] - hr * 0.3 + Math.sin(ha2) * hr * 1.5, k % 3 ? '#ffd36b' : '#fff0a8'); } } // a halo behind the helm
      if (P.head === 'flame') {
        var fq = hd[1] - hr * 0.3, fl2 = hr * (1.9 + ((i * 7) % 3) * 0.15);
        glow(x, [['e', hd[0], hd[1], hr * 0.95, hr * 0.85], ['c', hd[0], hd[1], hd[0] - hr * 0.7 + Math.sin(R.t * 2) * u, fq - fl2, hr * 0.75, 1]], ['#ffd6f4', '#ff6fc8', '#b067d4', '#5a2a8a'], i, true);
        if (!BLINK) { rc(x, hd[0] + hr * 0.15, hd[1] - hr * 0.1, Math.max(2, hr * 0.3), Math.max(1, hr * 0.22), '#ffffff'); rc(x, hd[0] + hr * 0.6, hd[1] - hr * 0.1, Math.max(1, hr * 0.22), Math.max(1, hr * 0.2), '#ffffff'); }
      } else if (P.head === 'hood') {
        hw([hd[0] - hr * 0.55, hd[1] + hr * 0.7], hr * 0.45, hr * 1.0, 0.25, MB, 24, CUT.slab); // the lappet hanging behind
        hm2 = hw([hd[0], hd[1] - hr * 0.15], hr * 1.0, hr * 1.2, R.lean * 0.5, M, 20, CUT.slab); // cowl
        rc(x, hd[0] + hr * 0.1, hd[1] - hr * 0.35, hr * 0.85, hr * 0.95, '#1c140e'); // the dark of the hood
        if (BLINK) rc(x, hd[0] + hr * 0.3, ey3, hr * 0.5, 1, S().shade(P.eye, -0.4)); else { px(x, hd[0] + hr * 0.4, ey3, P.eye); px(x, hd[0] + hr * 0.75, ey3, P.eye); px(x, hd[0] + hr * 0.75, ey3 - 1, '#fff0a8'); }
      } else if (P.head === 'storm') {
        hm2 = hw(hd, hr * 1.15, hr * 0.7, R.lean * 0.5, M, 20, CUT.sharp);
        rc(x, hd[0] - hr * 0.3, hd[1] - hr * 0.1, hr * 1.3, Math.max(2, hr * 0.3), '#141a26'); if (!BLINK) rc(x, hd[0] - hr * 0.15, hd[1] - hr * 0.05, hr * 1.1, Math.max(1, hr * 0.18), (i % 3) ? '#f4f7fa' : '#fff0a8'); // a visor of lightning
        for (k = 0; k < 2; k++) gbolt(x, [hd[0] - hr * 0.6, hd[1] - hr * 0.5], [hd[0] - hr * (1.2 + k * 0.5), hd[1] - hr * (1.3 - k * 0.6)], sd + 7 + k, i);
      } else {
        if (P.crest === 'plume' || P.crest === 'plumeBlue') { var pl = ramp(P.crest === 'plume' ? '#c4323a' : '#3f80e0'), q0 = [hd[0] - hr * 0.1, hd[1] - hr * 0.9]; for (k = 0; k < 4; k++) tube(x, q0, [q0[0] - hr * (0.7 + k * 0.32), q0[1] - hr * (0.45 - k * 0.38) + Math.sin(R.t + k) * u * 0.6], hr * 0.45, 1, pl); } // a plume swept back
        if (P.crest === 'horns') { var HO = ramp('#d8ae88'); [[-0.3, 0], [0.25, 1]].forEach(function (e) { var hb = [hd[0] + hr * e[0], hd[1] - hr * 0.7]; tube(x, hb, [hb[0] + hr * 0.5, hb[1] - hr * 0.9], hr * 0.4, hr * 0.25, e[1] ? HO : ramp('#9a7c62')); tube(x, [hb[0] + hr * 0.5, hb[1] - hr * 0.9], [hb[0] + hr * 1.1, hb[1] - hr * 1.15], hr * 0.25, 1, e[1] ? HO : ramp('#9a7c62')); }); } // horns curving forward
        hm2 = hw(hd, hr * 0.95, hr * 1.05, R.lean * 0.5, M, 20, cut); // helm
        hw([hd[0] + hr * 0.25, hd[1] + hr * 0.65], hr * 0.7, hr * 0.38, R.lean * 0.5, MN, 21, CUT.slab); // cheek guard
        rc(x, hd[0] - hr * 0.2, ey3 - Math.max(1, hr * 0.12), hr * 1.15, Math.max(2, hr * 0.28), '#06070d'); // visor slit
        if (BLINK) rc(x, hd[0] + hr * 0.3, ey3, hr * 0.5, 1, S().shade(P.eye, -0.4)); else { rc(x, hd[0] + hr * 0.25, ey3 - 0.5, Math.max(2, hr * 0.4), Math.max(1, hr * 0.18), P.eye); px(x, hd[0] + hr * 0.6, ey3 - 0.5, '#fff0a8'); }
        if (P.trim) gline(x, [hd[0] - hr * 0.9, hd[1] - hr * 0.55], [hd[0] + hr * 0.9, hd[1] - hr * 0.55], C.TR.b); // a gilded brow band
        if (P.crest === 'icecrown') for (k = 0; k < 4; k++) shard(x, [hd[0] - hr * 0.6 + k * hr * 0.42, hd[1] - hr * 0.9], hr * (0.9 + (k % 2) * 0.6), -1.57 + (k - 1.5) * 0.25, '#f4f7fa', '#7ab8ff');
        if (P.crest === 'crystal') for (k = 0; k < 3; k++) shard(x, [hd[0] - hr * 0.4 + k * hr * 0.4, hd[1] - hr * 0.95], hr * (1.0 + (k % 2) * 0.7), -1.7 + k * 0.25, '#ffd6f4', '#ff6fc8');
      }
      if (P.shield || two) arm(true);
      if (P.shield) shield();
      if (WP !== 'none') weapon();
      var pmN = arm(false);
      if (P.ice) [bkm, chm, pmN, hm2].forEach(function (m) { if (m !== undefined && m !== null) capTop(x, m, '#f4f7fa', '#d6f4ff', W); });
      if (P.embers) for (k = 0; k < 4; k++) px(x, R.hip[0] + ((k * 37 + i * 11) % 30 - 15) * u * 0.7, R.hip[1] - H * 0.6 - ((i * 3 + k * 7) % 12) * u, k % 2 ? '#ffb24a' : '#ff8a3d');
      if (P.head === 'flame') for (k = 0; k < 4; k++) px(x, hd[0] - H * 0.1 + ((k * 23 + i * 9) % 20) * u * 0.6, hd[1] - H * 0.1 - ((i * 2 + k * 5) % 10) * u, k % 2 ? '#ff6fc8' : '#b067d4'); // wisps
      if (R.a > 1) { dust(x, hand[0] + wc * H * 0.5, gy - 1, 6, u, M.dk); smear(x, sh, H * 0.6, wa, 1.2, 3 * u); }
    },
    // a runaway clockwork doll: a cracked porcelain mask under a little hat, a brass body round an open gear window, a
    // wind-up key turning in its back, thin jointed limbs, blades for hands; it twitches, and slashes with both blades
    doll: function (x, P, W, H, anim, i, n) {
      var R = grig(W, H, anim, i, n, 0.36, 0.06, 0.3), u = R.u, gy = R.gy, T = R.T, k, jit = anim === 'idle' && (i * 7) % 5 === 0;
      var BR = ramp('#b07a3a'), BD = ramp('#7d5442'), PO = ramp('#f2ece2'), VE = ramp('#6a1f2e'), DK = ramp('#2a2f3e');
      [BR, BD, PO, VE, DK].forEach(function (m) { G.tex[matId(m)] = 0; });
      if (jit) { R.hip[0] += u; R.lean += 0.12; } // the spring jolts
      function limb(p, q, w, MM) { tube(x, p, q, w, w * 0.85, MM); blob(x, q[0], q[1], w * 0.75, w * 0.75, BR); }
      function leg(ph, far) { var L = gleg(R, ph, far, 0.24, 0.06), MM = far ? BD : BR; limb(L[0], L[1], H * 0.04, MM); limb(L[1], L[2], H * 0.034, MM); var ft = L[3]; poly(x, [L[2][0] - H * 0.03, L[2][1], L[2][0] + H * 0.03, L[2][1], ft[0] + H * 0.08, gy, ft[0] - H * 0.03, gy], far ? '#141a26' : '#263042'); }
      var sh = T(H * 0.07, -H * 0.5), shF = T(-H * 0.06, -H * 0.51), ua = H * 0.15, fa = H * 0.15;
      function arm(far) {
        var s0 = far ? shF : sh, sw = R.walk ? Math.sin(R.t + (far ? 0 : Math.PI)) * H * 0.08 : 0, rest = [s0[0] + H * 0.06 + sw, s0[1] + H * 0.26], up = [s0[0] - H * 0.16, s0[1] - H * 0.06], hit = [s0[0] + H * 0.3, s0[1] + H * 0.12];
        var hd = R.up ? mix(rest, up, R.up) : R.slam ? mix(rest, hit, R.slam) : R.recoil ? [rest[0] - R.recoil * H * 0.08, rest[1] - R.recoil * H * 0.05] : rest, el = ik(s0, hd, ua, fa, 1), MM = far ? BD : BR;
        limb(s0, el, H * 0.036, MM); limb(el, hd, H * 0.032, MM);
        var ba = ang2(el, hd) + (R.slam ? -0.9 * (1 - R.slam * 0.5) : R.up ? -2.2 * R.up : 0.25), bl = H * 0.2; // a blade for a hand
        poly(x, [hd[0] + Math.cos(ba + 1.571) * H * 0.018, hd[1] + Math.sin(ba + 1.571) * H * 0.018, hd[0] + Math.cos(ba) * bl, hd[1] + Math.sin(ba) * bl, hd[0] - Math.cos(ba + 1.571) * H * 0.018, hd[1] - Math.sin(ba + 1.571) * H * 0.018], far ? '#8d9bb0' : '#d6dee7');
        return { el: el, hd: hd, ba: ba };
      }
      leg(0.5, true); arm(true);
      // the wind-up key, turning: its bow narrows and widens as it spins
      var kb = T(-H * 0.12, -H * 0.36), kt = T(-H * 0.2, -H * 0.37), kw = Math.abs(Math.cos(R.t * 2)) * H * 0.06 + H * 0.012;
      tube(x, kb, kt, H * 0.02, H * 0.02, BR); poly(x, [kt[0], kt[1], kt[0] - H * 0.05, kt[1] - kw, kt[0] - H * 0.07, kt[1] - kw * 0.7, kt[0] - H * 0.02, kt[1]], '#d8a040'); poly(x, [kt[0], kt[1], kt[0] - H * 0.05, kt[1] + kw, kt[0] - H * 0.07, kt[1] + kw * 0.7, kt[0] - H * 0.02, kt[1]], '#b07a3a');
      blob(x, T(0, -H * 0.02)[0], T(0, -H * 0.02)[1], H * 0.08, H * 0.05, BD); // hips
      tube(x, T(0, -H * 0.04), T(H * 0.01, -H * 0.16), H * 0.07, H * 0.05, BR); // the waist
      var ch = T(H * 0.02, -H * 0.32); blob(x, ch[0], ch[1], H * 0.11, H * 0.13, VE); // the vest
      var gw = T(H * 0.05, -H * 0.3), gr = H * 0.045; blob(x, gw[0], gw[1], gr, gr, DK); for (k = 0; k < 8; k++) { var ga = k * 0.785 + R.t * (jit ? 3 : 1); px(x, gw[0] + Math.cos(ga) * gr * 0.75, gw[1] + Math.sin(ga) * gr * 0.75, '#d8a040'); } px(x, gw[0], gw[1], '#ffd36b'); // the gear window
      for (k = 0; k < 3; k++) px(x, ch[0] + H * 0.08, ch[1] - H * 0.06 + k * H * 0.05, '#d8a040'); // brass buttons
      leg(0, false);
      // the head, tipped askew: a porcelain mask with painted eyes and a crack, a brass collar, a little hat
      var nk = T(H * 0.04, -H * 0.46), hd = T(H * 0.06, -H * 0.58), hr = H * 0.085, tilt = 0.35 + (jit ? 0.25 : 0);
      tube(x, nk, hd, H * 0.03, H * 0.03, BR); blob(x, nk[0], nk[1], H * 0.06, H * 0.025, BR); // neck, collar
      blob(x, hd[0], hd[1], hr * 0.95, hr * 1.1, PO); // the mask
      var ex = hd[0] + hr * 0.35, ey = hd[1] - hr * 0.1 + hr * 0.25 * Math.sin(tilt);
      if (BLINK) rc(x, ex - hr * 0.2, ey, hr * 0.5, 1, '#6a1f2e'); else { rc(x, ex - hr * 0.15, ey - 1, Math.max(2, hr * 0.35), Math.max(1, hr * 0.22), '#141a26'); px(x, ex, ey - 1, P.eye); px(x, ex - hr * 0.55, ey - 1 + hr * 0.1, P.eye); }
      px(x, ex + hr * 0.15, ey + hr * 0.4, '#e89ab0'); gline(x, [hd[0] - hr * 0.2, hd[1] - hr * 0.9], [hd[0] + hr * 0.15, hd[1] - hr * 0.2], '#8d9bb0'); // a rosy cheek, a crack down the mask
      rc(x, ex - hr * 0.1, hd[1] + hr * 0.55, hr * 0.5, 1, '#6a1f2e'); // a painted mouth
      var hb = [hd[0] - hr * 0.2, hd[1] - hr * 0.95]; poly(x, [hb[0] - hr * 0.8, hb[1] + hr * 0.15, hb[0] + hr * 0.9, hb[1] - hr * 0.25, hb[0] + hr * 0.85, hb[1] - hr * 0.05, hb[0] - hr * 0.75, hb[1] + hr * 0.35], '#141a26'); poly(x, [hb[0] - hr * 0.45, hb[1] + hr * 0.05, hb[0] + hr * 0.5, hb[1] - hr * 0.2, hb[0] + hr * 0.4, hb[1] - hr * 1.0, hb[0] - hr * 0.45, hb[1] - hr * 0.8], '#263042'); rc(x, hb[0] - hr * 0.4, hb[1] - hr * 0.15, hr * 0.8, 1, '#6a1f2e'); // a little top hat, ribbon
      var A1 = arm(false);
      if (i % 3 !== 1) for (k = 0; k < 3; k++) px(x, gw[0] + ((k * 7 + i * 5) % 9 - 4) * u, gw[1] - H * 0.05 - ((k * 3 + i) % 5) * u, k % 2 ? '#fff0a8' : '#ffd36b'); // sparks from the overwound spring
      if (R.a > 1) smear(x, sh, H * 0.42, A1.ba, 1.6, 2 * u);
    },
    // a squat defence bot on two stubby legs: a riveted box with hazard stripes, one big lens, an antenna light and a dish,
    // a cannon on its near side that charges on the wind-up and fires on the strike
    turret: function (x, P, W, H, anim, i, n) {
      var gy = H + 1, u = H / 30, f = i / n, t = f * 6.283, walk = anim === 'walk', a = atkK(anim, i), k, up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? -a : 0;
      var BM = ramp(P.col), BD = ramp(S().shade(P.col, -0.3)), DK = ramp('#2a2f3e'); [BM, BD, DK].forEach(function (m) { G.tex[matId(m)] = 0; });
      var hop = walk ? Math.abs(Math.sin(t * 2)) * u * 1.5 : 0, kick = hit * (a > 1 ? 1 : 0.6) * H * 0.05, cx = W * 0.42 - kick - recoil * H * 0.05, cy = gy - H * 0.42 - hop + (walk ? 0 : Math.sin(t) * u * 0.3), bw = H * 0.24, bh = H * 0.2;
      function leg(far, ph) { var hx = cx + (far ? -H * 0.1 : H * 0.08), st = walk ? step(f * 2 + ph, hx, H * 0.1, H * 0.05, gy) : [hx, gy, 0], kn = [hx - H * 0.02, (cy + bh + st[1]) / 2], MM = far ? BD : BM; tube(x, [hx, cy + bh - u], kn, H * 0.06, H * 0.05, DK); tube(x, kn, [st[0], st[1] - H * 0.04], H * 0.045, H * 0.04, DK); box(x, [st[0] + H * 0.015, st[1] - H * 0.025], H * 0.075, H * 0.025, 0, MM, 0); }
      leg(true, 0.5);
      var dsh = [cx - bw * 0.7, cy - bh * 0.9], da = 0.4 + Math.sin(t) * 0.3; tube(x, [cx - bw * 0.5, cy - bh * 0.7], dsh, H * 0.025, H * 0.02, DK); poly(x, [dsh[0] - Math.cos(da) * H * 0.09, dsh[1] - Math.sin(da) * H * 0.05 - H * 0.03, dsh[0] + Math.cos(da) * H * 0.09, dsh[1] + Math.sin(da) * H * 0.05 - H * 0.03, dsh[0], dsh[1] + H * 0.02], '#b0bccb'); // a turning radar dish
      var bm = box(x, [cx, cy], bw, bh, 0, BM, 0); // the body
      box(x, [cx, cy - bh * 0.88], bw * 0.85, bh * 0.18, 0, BD, 0); // the lid
      for (k = 0; k < 6; k++) { var hx2 = cx - bw * 0.9 + k * bw * 0.36; poly(x, [hx2, cy + bh * 0.55, hx2 + bw * 0.16, cy + bh * 0.55, hx2 + bw * 0.04, cy + bh * 0.92, hx2 - bw * 0.12, cy + bh * 0.92], '#ffd36b'); } rc(x, cx - bw, cy + bh * 0.5, bw * 2, 1, '#141a26'); // hazard stripes
      [[-0.8, -0.6], [0.8, -0.6], [-0.8, 0.35], [0.8, 0.35]].forEach(function (r) { px(x, cx + r[0] * bw, cy + r[1] * bh, '#d6dee7'); px(x, cx + r[0] * bw + 1, cy + r[1] * bh + 1, BD.dk); }); // rivets
      var an = [cx - bw * 0.3, cy - bh * 1.05], at = [an[0] - H * 0.04, an[1] - H * 0.2]; gline(x, an, at, '#56657e'); rc(x, at[0] - u, at[1] - u, 2 * u, 2 * u, i % 4 < 2 ? '#ef5a45' : '#5a1f2a'); // antenna and its blinking light
      var lc = [cx + bw * 0.45, cy - bh * 0.15], lr = H * 0.085, sc2 = Math.sin(t * 1.5) * lr * 0.2; // the lens, scanning
      glow(x, [['e', lc[0], lc[1], lr, lr]], ['#24181a', '#141a26', '#2a2f3e', '#56657e'], i);
      if (BLINK) rc(x, lc[0] - lr * 0.6, lc[1], lr * 1.2, 1, P.eye); else { glow(x, [['e', lc[0] + sc2, lc[1], lr * 0.5, lr * 0.5]], ['#ffffff', '#ffb0a0', P.eye, '#8a1f2e'], i); px(x, lc[0] + sc2 - lr * 0.25, lc[1] - lr * 0.3, '#ffffff'); }
      leg(false, 0);
      // the cannon on a pivot, charging at the muzzle, then a flash, a puff and a spent shell
      var pv = [cx + bw * 0.1, cy + bh * 0.25], ca = -0.05 - up * 0.15 + kick / H, mz = [pv[0] + Math.cos(ca) * H * 0.36 - kick, pv[1] + Math.sin(ca) * H * 0.36];
      tube(x, [pv[0] - H * 0.04, pv[1]], mz, H * 0.075, H * 0.06, DK); box(x, pv, H * 0.06, H * 0.06, 0, BD, 0); rc(x, mz[0] - u, mz[1] - H * 0.03, 2 * u, H * 0.06, '#141a26');
      if (up > 0.3) glow(x, [['e', mz[0] + u, mz[1], H * 0.025 * up + 1, H * 0.025 * up + 1]], ['#ffffff', '#fff0a8', '#ffb24a', '#ff8a3d'], i);
      if (a >= 1) { glow(x, [['e', mz[0] + H * 0.08, mz[1], H * 0.08, H * 0.05], ['e', mz[0] + H * 0.14, mz[1], H * 0.05, H * 0.025]], ['#ffffff', '#fff0a8', '#ffd36b', '#ff8a3d'], i, true); speed(x, mz[0] + H * 0.4, mz[1], H * 0.18, 2 * u); }
      if (hit > 0 && a < 1) { for (k = 0; k < 3; k++) rc(x, mz[0] + k * 2 * u, mz[1] - H * 0.04 - k * u * 1.5, (2 + k) * u, (2 + k) * u, k % 2 ? '#8d9bb0' : '#b0bccb'); rc(x, pv[0] - H * 0.06, pv[1] - H * 0.1 - (1 - hit) * H * 0.1, 2 * u, u, '#ffd36b'); } // smoke, a shell flying off
      if (recoil > 0.5) for (k = 0; k < 3; k++) px(x, cx + ((k * 7 + i * 3) % 9 - 4) * u * 2, cy - bh - k * u, '#fff0a8'); // sparks off the dented lid
    },
    // a horned stone demon in one of three stances (P.pose): perched upright on folded digitigrade legs, prowling on all
    // fours with its wings folded along its back, or hovering on beating wings with its talons hanging; a snout of fangs
    // or a hooked gilded beak, then horns, wings and a tail tip per species; it pounces, or swoops in on its talons
    gargoyle: function (x, P, W, H, anim, i, n) {
      var gy = H + 1, u = H / 30, f = i / n, t = f * 6.283, walk = anim === 'walk', a = atkK(anim, i), k, sd = (P.seed % 89) * 13;
      var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, over = a > 1 ? a - 1 : 0, recoil = anim === 'hurt' ? -a : 0;
      var C = gset(P), M = C.M, MB = C.MB, MN = C.MN, cut = CUT[P.cut || 'slab'], pose = P.pose || 'perch', hov = pose === 'hover', prw = pose === 'prowl', bk = P.bulk || 1;
      var lift = over > 0 && !hov ? H * 0.12 : 0, bob = hov ? Math.sin(t * 2) * u * 1.6 : walk ? Math.abs(Math.sin(t)) * u : Math.sin(t) * u * 0.4;
      function hw(p, rx, ry, a2, MM, s, o) { return hewn(x, p, rx, ry, a2, MM, sd + s, o || cut); }
      function limb(p, q, w, MM, s) { return hw(mix(p, q, 0.5), dst(p, q) / 2 + w * 0.45, w, ang2(p, q), MM, s); }
      var cx = W * 0.42 + hit * H * 0.16 - recoil * H * 0.05;
      var hip = hov ? [cx - H * 0.1, gy - H * 0.56 - up * H * 0.07 + hit * H * 0.16 - bob] : prw ? [cx - H * 0.2, gy - H * 0.32 + up * H * 0.03 - lift - bob] : [cx - H * 0.14, gy - H * 0.4 + up * H * 0.08 - lift - bob];
      var sp = hov ? -0.78 - up * 0.2 + hit * 0.45 - recoil * 0.25 + (walk ? 0.2 : 0) : prw ? -0.16 + up * 0.25 - hit * 0.12 - recoil * 0.15 : -0.62 + up * 0.18 - hit * 0.22 - recoil * 0.2;
      function B(dx, dy) { var c = Math.cos(sp), s = Math.sin(sp); return [hip[0] + dx * c - dy * s, hip[1] + dx * s + dy * c]; }
      function leg(far, ph) { // thigh forward, shin back, a long foot, talons: planted, or hanging under a hovering body
        var MM = far ? MB : M, hp = far ? [hip[0] - H * 0.04, hip[1] - u] : hip, toe, an;
        if (hov) { var sw = Math.sin(t * 2 + (far ? 0.8 : 0)) * H * 0.02; toe = hit ? [hp[0] + H * (0.06 + 0.2 * hit), hp[1] + H * (0.3 - 0.08 * hit)] : walk ? [hp[0] - H * 0.1 + sw, hp[1] + H * 0.28] : [hp[0] + H * (far ? -0.03 : 0.01) + sw, hp[1] + H * 0.31]; an = [toe[0] - H * 0.03, toe[1] - H * 0.08]; }
        else { toe = walk ? step(f + ph, hp[0] + H * 0.1, H * (prw ? 0.2 : 0.16), H * 0.06, gy) : [hp[0] + H * (far ? 0.08 : 0.12) + hit * H * 0.04, over > 0 ? gy - lift * 0.4 : gy, 0]; an = [toe[0] - H * 0.12, toe[1] - H * 0.08 + (over > 0 ? H * 0.04 : 0)]; }
        var kn = ik(hp, an, H * 0.19, H * 0.17, -1);
        limb(hp, kn, H * 0.07 * bk, MM, far ? 40 : 50); limb(kn, an, H * 0.05 * bk, MM, far ? 41 : 51); limb(an, [toe[0], toe[1] - H * 0.025], H * 0.035, MM, far ? 42 : 52);
        for (k = 0; k < 3; k++) poly(x, [toe[0] - u + k * u * 1.2, toe[1] - H * 0.03, toe[0] + H * 0.04 + k * u * 1.2, toe[1] - H * 0.01, toe[0] + k * u * 1.2, toe[1]], far ? '#8d9bb0' : '#d6dee7'); // talons
      }
      var shN = B(H * 0.27, -H * 0.02), shF = B(H * 0.24, -H * 0.06);
      function arm(far) { // knuckles down when perched, forelegs when prowling, hands held ready in flight; claws thrown in the pounce
        var MM = far ? MB : MN, s0 = far ? shF : shN, hd;
        if (hov) { var rst = [s0[0] + H * (far ? 0.08 : 0.12), s0[1] + H * 0.2]; hd = up ? [s0[0] - H * 0.02, s0[1] + H * 0.12] : hit ? mix(rst, [s0[0] + H * 0.3, s0[1] + H * 0.14], Math.min(1, hit * 1.3)) : recoil ? [s0[0] + H * 0.02, s0[1] + H * 0.22] : [rst[0] + Math.sin(t * 2 + (far ? 1 : 0)) * u, rst[1]]; }
        else {
          var gh = walk ? step(f + (far ? 0 : 0.5), s0[0] + H * (prw ? 0.04 : 0.12), H * (prw ? 0.2 : 0.16), H * 0.07, gy) : [s0[0] + H * (prw ? (far ? 0 : 0.04) : (far ? 0.08 : 0.13)), gy, 0];
          hd = up ? [s0[0] + H * 0.04, gy - H * 0.02] : hit ? mix([s0[0] + H * 0.13, gy], [s0[0] + H * 0.36, s0[1] + H * 0.04], over > 0 ? 1 : Math.max(0, hit - 0.3)) : recoil ? [s0[0] + H * 0.02, s0[1] + H * 0.2] : [gh[0], gh[1] - H * 0.03];
        }
        var el = ik(s0, hd, H * 0.19, H * 0.19, 1);
        limb(s0, el, H * 0.06 * bk, MM, far ? 60 : 70); limb(el, hd, H * 0.052 * bk, MM, far ? 61 : 71);
        var ca = ang2(el, hd); for (k = 0; k < 3; k++) { var cl = ca - 0.5 + k * 0.5, cb = [hd[0] + Math.cos(ca) * H * 0.02, hd[1] + Math.sin(ca) * H * 0.02]; poly(x, [cb[0] - u, cb[1], cb[0] + Math.cos(cl) * H * 0.07, cb[1] + Math.sin(cl) * H * 0.07, cb[0] + u, cb[1] + u], far ? '#8d9bb0' : '#d6dee7'); } // claws
        hw(s0, H * 0.075 * bk, H * 0.065 * bk, sp, MM, far ? 62 : 72, CUT.sharp); // shoulder
        return hd;
      }
      // wings: membrane spars, feathered stone, or panes of stained glass in lead; folded when prowling, beating in flight,
      // raised on the wind-up and flung wide in the leap
      var wb = hov ? (up ? 0.85 : hit ? -0.5 : recoil ? 0.6 : 0.2 + Math.sin(t * 2) * 0.5) : prw ? (up ? 0.45 : hit ? 0.25 : walk ? -0.3 + Math.sin(t * 2) * 0.06 : -0.35 + Math.sin(t) * 0.04) : (up ? 0.9 : over > 0 ? 0.55 : hit ? 0.3 : recoil ? 0.7 : walk ? 0.25 + Math.sin(t * 2) * 0.08 : 0.35 + Math.sin(t) * 0.05);
      var WL = H * (hov ? 0.56 : prw ? 0.46 : 0.62) * (P.wingSpan || 1);
      function wingG(far) {
        var root = B(H * 0.2, -H * 0.1 - (far ? u : 0)), wf = wb + (far && hov ? 0.18 : 0); // the far wing beats a touch higher so both show in flight
        if (P.feather) return wing(x, root, WL * 0.95, wf, far, P, false);
        if (P.glass) { // coloured panes leaded between stone spars
          var A1 = 3.9 + wf * 0.5, A2 = 3.45 + wf * 0.45, el = [root[0] + Math.cos(A1) * WL * 0.3, root[1] + Math.sin(A1) * WL * 0.3], wr = [el[0] + Math.cos(A2) * WL * 0.34, el[1] + Math.sin(A2) * WL * 0.34], tips = [], PN = ['#ff6fc8', '#ffd36b', '#6fe4dc', '#c48bff'];
          for (k = 0; k < 4; k++) { var fa2 = A2 - 0.2 - k * (0.42 + wf * 0.06); tips.push([wr[0] + Math.cos(fa2) * WL * [0.62, 0.56, 0.47, 0.37][k], wr[1] + Math.sin(fa2) * WL * [0.62, 0.56, 0.47, 0.37][k]]); }
          var edge = tips.concat([[root[0] - WL * 0.1, root[1] + WL * 0.25]]);
          fpoly(x, fl([root, el, wr]), ['#2a1f36', far ? '#8a6aa8' : '#c4a8e8', far ? '#a888c8' : '#e8d8ff']);
          for (k = 0; k < 4; k++) { var pc = far ? S().shade(PN[k], -0.22) : PN[k]; fpoly(x, fl([wr, edge[k], mix(mix(edge[k], edge[k + 1], 0.5), wr, 0.18), edge[k + 1]]), ['#2a1f36', pc, S().shade(pc, 0.3)]); }
          var SM = far ? MB : M; tube(x, root, el, WL * 0.1, WL * 0.07, SM); tube(x, el, wr, WL * 0.07, WL * 0.05, SM); for (k = 0; k < 4; k++) tube(x, wr, tips[k], WL * 0.035, 1, SM);
          return;
        }
        wing(x, root, WL, wf, far, P, true);
        if (P.icicle) for (k = 0; k < 3; k++) { var ib = B(H * (0.05 - k * 0.1), -H * (0.12 + wf * 0.1)); icicles(x, ib, [ib[0] + H * 0.04, ib[1]], 1, H * 0.06, sd + k + (far ? 5 : 0)); }
        if (P.storm && (i + (far ? 1 : 0)) % 2 === 0) { var wt = [root[0] - WL * 0.6, root[1] - WL * (0.25 + wf * 0.35)]; gbolt(x, wt, [wt[0] - H * 0.12, wt[1] + H * 0.1], sd + (far ? 3 : 4), i); }
      }
      // the tail: curled out behind a percher, raised in an S over a prowler, hanging under a flyer; a spade, an ice shard
      // or a fan of stone feathers at its tip
      var p0 = B(-H * 0.06, H * 0.02), TM = MB, ta0 = hov ? 2.45 : prw ? 3.55 : 2.3, tk = hov ? 0.13 : 0.3, tl = H * (P.wind ? 0.09 : 0.075), tq = ta0;
      for (k = 0; k < 5; k++) { tq = ta0 + k * tk + Math.sin(t + k * 0.8) * (hov ? 0.2 : 0.12) - hit * 0.3; var p1 = [p0[0] + Math.cos(tq) * tl, p0[1] + Math.sin(tq) * tl]; tube(x, p0, p1, H * (0.05 - k * 0.007), H * (0.045 - k * 0.007), TM); p0 = p1; }
      var dc = Math.cos(tq), ds = Math.sin(tq);
      if (P.icicle) shard(x, p0, H * 0.1, tq, '#f4f7fa', '#7ab8ff');
      else if (P.beak) for (k = 0; k < 3; k++) feather(x, p0, tq - 0.4 + k * 0.4, H * 0.12, H * 0.022, k === 1 ? MB.b : MB.sd);
      else poly(x, [p0[0] - ds * H * 0.045, p0[1] + dc * H * 0.045, p0[0] + dc * H * 0.09, p0[1] + ds * H * 0.09, p0[0] + ds * H * 0.045, p0[1] - dc * H * 0.045, p0[0] + dc * H * 0.015, p0[1] + ds * H * 0.015], MB.dk);
      wingG(true); leg(true, 0.5); arm(true);
      var bkm = hw(B(H * 0.12, -H * 0.07), H * 0.14 * bk, H * 0.11 * bk, sp, M, 13); // the hunched back
      hw(B(0, 0), H * 0.1 * bk, H * 0.085 * bk, sp, M, 10); // haunch
      var chm = hw(B(H * 0.22, H * 0.03), H * 0.13 * bk, H * 0.12 * bk, sp + 0.2, M, 12); // chest
      if (P.spines) for (k = 0; k < 5; k++) { var sb = B(H * (0.0 + k * 0.06), -H * (0.12 + Math.sin(k * 0.7) * 0.02)); poly(x, [sb[0] - H * 0.02, sb[1] + u, sb[0] + H * 0.02, sb[1] + u, sb[0] - H * 0.03, sb[1] - H * (0.07 + (k % 2) * 0.03)], '#141a26'); } // spines down its back
      if (P.storm) for (k = 0; k < 2; k++) gcrack(x, B(H * (0.08 + k * 0.12), -H * 0.05), 0.8 + k, H * 0.14, k ? chm : bkm, { dk: '#fff0a8', li: '#ffd36b' }, sd + k); // lightning in the cracks
      leg(false, 0);
      // the head, low and forward (raised over a prowler's shoulders): brow, cranium, a snout of fangs on a jaw that drops in
      // the pounce, ears and horns; or a hooked beak under a crest of stone feathers
      var hd = prw ? B(H * 0.4, -H * 0.12) : hov ? B(H * 0.38, H * 0.02) : B(H * 0.38, -H * 0.02), op = over > 0 || hit > 0.5 ? 1 : up > 0.6 ? 0.5 : recoil > 0.3 ? 0.6 : 0, hr = H * 0.075, HA = -sp * 0.6 - 0.2, hm2;
      var HC = ramp(S().shade(P.col, -0.42));
      function horn(far) {
        var hb = [hd[0] - hr * (far ? 0.2 : 0.5), hd[1] - hr * 0.6], HM = far ? ramp(S().shade(HC.b, -0.25)) : HC, sh2 = P.horn || 'curve';
        if (sh2 === 'long') { tube(x, hb, [hb[0] - hr * 1.2, hb[1] - hr * 1.4], hr * 0.5, hr * 0.3, HM); tube(x, [hb[0] - hr * 1.2, hb[1] - hr * 1.4], [hb[0] - hr * 1.5, hb[1] - hr * 2.3], hr * 0.3, 1, HM); }
        else if (sh2 === 'swept') { tube(x, hb, [hb[0] - hr * 1.6, hb[1] - hr * 0.6], hr * 0.45, hr * 0.22, HM); tube(x, [hb[0] - hr * 1.6, hb[1] - hr * 0.6], [hb[0] - hr * 2.3, hb[1] - hr * 0.5], hr * 0.22, 1, HM); }
        else if (sh2 === 'spire') { for (var q = 0; q < 3; q++) poly(x, [hb[0] - hr * (0.1 + q * 0.4), hb[1], hb[0] + hr * (0.25 - q * 0.4), hb[1], hb[0] - hr * (0.1 + q * 0.5), hb[1] - hr * (1.3 - q * 0.3)], q % 2 ? HM.sd : HM.b); }
        else if (sh2 === 'ram') { var r0 = [hb[0] - hr * 0.7, hb[1] - hr * 0.5], r1 = [hb[0] - hr * 1.0, hb[1] + hr * 0.5], r2 = [hb[0] - hr * 0.3, hb[1] + hr * 0.9]; tube(x, hb, r0, hr * 0.7, hr * 0.55, HM); tube(x, r0, r1, hr * 0.55, hr * 0.42, HM); tube(x, r1, r2, hr * 0.42, hr * 0.2, HM); for (var q2 = 0; q2 < 3; q2++) { var rq = mix(hb, r1, 0.3 + q2 * 0.25); px(x, rq[0], rq[1], HM.dk); } } // a ridged ram horn curling round the ear
        else if (sh2 === 'short') tube(x, hb, [hb[0] - hr * 0.5, hb[1] - hr * 0.8], hr * 0.4, 1, HM);
        else { tube(x, hb, [hb[0] - hr * 0.9, hb[1] - hr * 0.9], hr * 0.5, hr * 0.3, HM); tube(x, [hb[0] - hr * 0.9, hb[1] - hr * 0.9], [hb[0] - hr * 0.6, hb[1] - hr * 1.6], hr * 0.3, 1, HM); }
      }
      var ex = hd[0] + hr * 0.55, ey = hd[1] - hr * 0.22;
      if (P.beak) {
        var BK = ramp('#d8a040'), lb = op * 0.55;
        for (k = 0; k < 3; k++) feather(x, [hd[0] - hr * 0.3, hd[1] - hr * 0.45], 3.45 + k * 0.28, hr * (1.7 - k * 0.35), hr * 0.26, k % 2 ? HC.sd : HC.b); // a crest swept back
        poly(x, [hd[0] + hr * 0.5, hd[1] + hr * 0.3, hd[0] + hr * 1.45, hd[1] + hr * (0.45 + lb), hd[0] + hr * 0.6, hd[1] + hr * (0.78 + lb)], BK.sd); // lower beak
        hm2 = hw(hd, hr * 1.0, hr * 0.9, HA, M, 20); // cranium
        poly(x, [hd[0] + hr * 0.35, hd[1] - hr * 0.5, hd[0] + hr * 1.3, hd[1] - hr * 0.25, hd[0] + hr * 1.8, hd[1] + hr * 0.3, hd[0] + hr * 1.6, hd[1] + hr * 0.7, hd[0] + hr * 1.38, hd[1] + hr * 0.38, hd[0] + hr * 0.45, hd[1] + hr * 0.38], BK.b); // the hooked upper beak
        gline(x, [hd[0] + hr * 0.5, hd[1] - hr * 0.4], [hd[0] + hr * 1.3, hd[1] - hr * 0.15], BK.li);
        ex = hd[0] + hr * 0.3; ey = hd[1] - hr * 0.2;
      } else {
        horn(true);
        if (op) poly(x, [hd[0] + hr * 0.2, hd[1] + hr * 0.35, hd[0] + hr * 1.6, hd[1] + hr * 0.3, hd[0] + hr * 1.3, hd[1] + hr * (0.65 + op * 0.7)], '#2e0b14'); // the gape
        hw([hd[0] + hr * 0.7, hd[1] + hr * (0.65 + op * 0.5)], hr * 0.75, hr * 0.28, 0.15 + op * 0.45, MN, 23, CUT.slab); // jaw
        hm2 = hw(hd, hr * 1.0, hr * 0.9, HA, M, 20); // cranium
        hw([hd[0] + hr * 0.95, hd[1] + hr * 0.15], hr * 0.7, hr * 0.42, 0.1, M, 21, CUT.slab); // snout
        for (k = 0; k < 3; k++) { poly(x, [hd[0] + hr * (0.75 + k * 0.32), hd[1] + hr * 0.45, hd[0] + hr * (0.95 + k * 0.32), hd[1] + hr * 0.45, hd[0] + hr * (0.85 + k * 0.32), hd[1] + hr * (0.8 + (k === 2 ? 0.2 : 0))], '#f4f7fa'); } // fangs
        if (P.horn !== 'ram') poly(x, [hd[0] - hr * 0.5, hd[1] - hr * 0.1, hd[0] - hr * 0.1, hd[1] - hr * 0.5, hd[0] - hr * 1.2, hd[1] - hr * 0.7], M.sd); // a pointed ear
      }
      hw([hd[0] + hr * 0.35, hd[1] - hr * 0.55], hr * 0.75, hr * 0.28, 0.12, M, 22, CUT.sharp); // brow
      rc(x, ex - hr * 0.4, ey - 1, hr * 0.85, Math.max(2, hr * 0.32), '#06070d');
      if (BLINK) rc(x, ex - hr * 0.3, ey, hr * 0.6, 1, S().shade(P.eye, -0.4)); else { rc(x, ex - hr * 0.1, ey - 0.5, Math.max(2, hr * 0.42), Math.max(1, hr * 0.22), P.eye); px(x, ex + hr * 0.1, ey - 0.5, '#fff0a8'); }
      if (!P.beak) horn(false);
      if (P.icicle) icicles(x, [hd[0] + hr * 0.3, hd[1] + hr * (0.9 + op * 0.5)], [hd[0] + hr * 1.1, hd[1] + hr * (0.85 + op * 0.5)], 3, H * 0.05, sd + 9);
      if (P.icicle && anim === 'idle' && i % 5 < 2) for (k = 0; k < 3; k++) px(x, hd[0] + hr * (1.8 + k * 0.4), hd[1] + hr * (0.5 - k * 0.2), k ? '#d6f4ff' : '#f4f7fa'); // frosty breath
      arm(false);
      wingG(false);
      if (P.snow) [hm2, bkm, chm].forEach(function (m) { capTop(x, m, '#f4f7fa', '#d6dee7', W); });
      if (P.wind) for (k = 0; k < 3; k++) { var wy = hip[1] - H * (0.1 + k * 0.15) + Math.sin(t + k) * u, wx = cx - H * 0.5 + ((i * 3 + k * 9) % 12) * u; gline(x, [wx, wy], [wx + H * (0.14 + k * 0.03), wy], k % 2 ? '#d6dee7' : '#f4f7fa'); px(x, wx + H * (0.14 + k * 0.03) + 1, wy - 1, '#f4f7fa'); } // gusts
      if (P.cloud) for (k = 0; k < 7; k++) { var ca2 = k * 0.9 + t * 0.5; puff(x, cx - H * 0.05 + Math.cos(ca2) * H * 0.2, gy - H * 0.03 + Math.sin(ca2) * H * 0.02, H * (0.04 + (k % 3) * 0.012), k % 2 ? '#f4f7fa' : '#d6dee7'); } // a cloud about its feet
      if (hov && P.storm && i % 2) gbolt(x, [hip[0], hip[1] + H * 0.3], [hip[0] + H * 0.04, gy - 1], sd + 11, i); // a bolt grounding under it
      if (over > 0 || (hov && hit > 0.6)) speed(x, cx - H * 0.3, hip[1] - H * 0.1, H * 0.3, 3 * u);
      if (hit >= 1 && a <= 1 && !hov) dust(x, cx + H * 0.3, gy - 1, 6, u, M.dk);
    },
    // a boulder that walks on stubby feet and rolls when it moves: faceted plates around a dark core turning with the
    // roll, a face in a crack that always looks forward; the giant one is a conglomerate studded with crystals and moss
    roller: function (x, P, W, H, anim, i, n) {
      var gy = H + 1, u = H / 30, f = i / n, t = f * 6.283, a = atkK(anim, i), walk = anim === 'walk', k, hurt = anim === 'hurt' ? -a : 0, gi = P.giant, sd = (P.seed % 89) * 13;
      var M = ramp(P.col), MB = ramp(S().shade(P.col, -0.32)), MN = ramp(S().shade(P.col, 0.08)); [M, MB, MN].forEach(function (m) { G.tex[matId(m)] = 9; });
      SEP = true;
      var rolling = walk || a > 0, r = H * (rolling ? 0.44 : 0.4), sq = anim === 'idle' ? Math.sin(t) * 0.03 : a < 0 ? -a * 0.06 : a > 1 ? -0.1 : 0, rx = r * (1 + sq), ry = r * (1 - sq);
      var cx = W / 2 + (a > 0 ? a * H * 0.12 : a * H * 0.04) - hurt * 2 * u, cy = gy - ry - (rolling ? 0 : H * 0.08) - (a > 0.9 && a < 1.1 ? H * 0.06 : 0) - hurt * u + (walk ? -Math.abs(Math.sin(t * 2)) * u : 0);
      var roll = walk ? f * 6.283 : a > 0 ? a * 2.4 : a < 0 ? -a * 1.2 : Math.sin(t) * 0.04;
      if (!rolling) for (k = 0; k < 2; k++) { var fx = cx + (k ? H * 0.12 : -H * 0.14); hewn(x, [fx, gy - H * 0.05], H * 0.09, H * 0.055, 0, k ? M : MB, sd + 90 + k, CUT.slab); } // stubby feet
      if (!rolling) hewn(x, [cx - rx * 0.85, cy + ry * 0.2 + Math.sin(t) * u], H * 0.08, H * 0.07, 0.4, MB, sd + 95, CUT.rough); // far fist
      blob(x, cx, cy, rx * 0.86, ry * 0.86, ramp('#2a2018')); // the dark core between the plates
      var np = gi ? 11 : 7;
      for (k = 0; k < np; k++) { var an = roll + k * 6.283 / np + (k % 2) * 0.1, pr = gi ? 0.62 + (k % 3) * 0.06 : 0.58, ps = gi ? 0.34 + (k % 3) * 0.05 : 0.46; var pm = hewn(x, [cx + Math.cos(an) * rx * pr, cy + Math.sin(an) * ry * pr], rx * ps, ry * ps * 0.86, an + 1.571, k % 3 === 2 ? MN : M, sd + k, gi ? CUT.rough : CUT.sharp);
        if (gi && k % 3 === 1) shard(x, [cx + Math.cos(an + 0.3) * rx * 0.92, cy + Math.sin(an + 0.3) * ry * 0.92], H * 0.09, an + 0.3, '#fff0a8', '#d8a040'); // amber crystals studding it
        if (gi && Math.sin(an) < -0.5) capTop(x, pm, '#5c9e56', '#3f804c', W); } // moss on whatever plates are on top
      var fp = hewn(x, [cx + rx * 0.2, cy - ry * 0.05], rx * 0.52, ry * 0.46, 0.05, MN, sd + 30, CUT.slab); // the face plate stays forward
      hewn(x, [cx + rx * 0.3, cy - ry * 0.38], rx * 0.42, ry * 0.14, 0.1, M, sd + 31, CUT.sharp); // brow ridge
      var ex = cx + rx * 0.45, ey = cy - ry * 0.18;
      [-0.36, 0.1].forEach(function (o, j) { var sx = ex + rx * o; rc(x, sx - u * 1.1, ey - u * 1.3, Math.max(2, 2.4 * u), 1, '#06070d'); if (BLINK) rc(x, sx - u * 0.8, ey, Math.max(2, 1.8 * u), 1, S().shade(P.eye, -0.4)); else { rc(x, sx - u * 0.7, ey - u * 0.5, Math.max(2, 1.6 * u), Math.max(1, 1.2 * u), j ? P.eye : S().shade(P.eye, -0.2)); px(x, sx + u * 0.3, ey - u * 0.5, '#fff0a8'); } }); // eyes glowing under the brow's shadow
      var mo = a < 0 ? -a : a > 0.5 ? 1 : 0; var m0 = [ex - rx * 0.34, cy + ry * 0.18]; for (k = 0; k < 4; k++) { var m1 = [m0[0] + rx * 0.15, cy + ry * 0.18 + (k % 2 ? 0 : u)]; gline(x, m0, m1, '#06070d'); m0 = m1; } if (mo) { rc(x, ex - rx * 0.25, cy + ry * 0.2, rx * 0.45, Math.max(1, mo * 2.5 * u), '#2e0b14'); for (k = 0; k < 3; k++) px(x, ex - rx * 0.2 + k * rx * 0.17, cy + ry * 0.2, '#d6dee7'); } // a crack of a mouth
      if (gi) gcrack(x, [cx + rx * 0.05, cy + ry * 0.05], 2.2, H * 0.12, fp, MN, sd + 33);
      if (!rolling) hewn(x, [cx + rx * 0.95, cy + ry * 0.3 + Math.sin(t + 1) * u], H * 0.085, H * 0.075, 0.2, M, sd + 96, CUT.rough); // near fist
      if (walk || a > 0) for (k = 0; k < 3; k++) px(x, cx - rx - k * 2 * u, gy - 1 - ((i + k) % 3) * u, k % 2 ? M.sd : '#cfc6b4'); // grit thrown behind
      if (a > 1) dust(x, cx + rx, gy - 1, 6, u, M.dk);
      SEP = false;
    }
  };
  // ---------------- ghost forms beyond the hooded wraith ----------------
  // a phantom that is only a mask and a pair of floating gloves over a body of mist: the mist phantom's weeping mask, the
  // harlequin's grin under a jester's cap trailing rainbow ribbons, the prism mirage's crystal face splitting into offset
  // colour ghosts. It drifts; the gloves rise, then the mask lunges with both gloves thrust forward
  function gmask(x, P, W, H, anim, i, n) {
    var u = H / 24, gy = H + 1, f = i / n, t = f * 6.283, walk = anim === 'walk', a = atkK(anim, i), k, kind = P.mask || 'tragic';
    var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? -a : 0;
    var cx = W * 0.5 + hit * H * 0.18 - up * H * 0.05 - recoil * H * 0.08, cy = gy - H * 0.72 - up * H * 0.05 + Math.sin(t) * u * 1.4;
    var MK = ramp(kind === 'prism' ? '#e8d8ff' : '#f2ece2'), rx = H * 0.12, ry = H * 0.15, fx = cx + H * 0.025;
    var MI = ['#ff6fc8', '#ffd36b', '#86bf68', '#7ab8ff', '#b067d4'], PS = ['#ffb3d9', '#a6e0ff', '#a6ffd6', '#fff2a6', '#c9a6ff'], CUF = kind === 'harlequin' ? '#c4323a' : kind === 'prism' ? '#b067d4' : '#56657e';
    function glove(near) {
      var rest = [cx + H * (near ? 0.24 : -0.15), cy + H * (near ? 0.15 : 0.2) + Math.sin(t + (near ? 0 : 2)) * u * 1.5], raise = [cx + H * (near ? 0.12 : -0.18), cy - H * 0.2], thr = [cx + H * (near ? 0.42 : 0.3), cy + H * (near ? 0.02 : 0.1)];
      var g = up ? mix(rest, raise, up) : hit ? mix(rest, thr, hit) : recoil ? [rest[0] - H * 0.06 * recoil, rest[1] - H * 0.05 * recoil] : rest, ga = hit ? 0 : up ? -1.3 : 0.7, GL = ramp(near ? '#f4f7fa' : '#b0bccb');
      blob(x, g[0] - Math.cos(ga) * H * 0.05, g[1] - Math.sin(ga) * H * 0.05, H * 0.032, H * 0.036, ramp(near ? CUF : S().shade(CUF, -0.3)), null, 0); // the cuff
      blob(x, g[0], g[1], H * 0.045, H * 0.04, GL, null, 0); // palm
      for (var fg = -1; fg <= 1; fg++) { var fa = ga + fg * 0.38; tube(x, [g[0] + Math.cos(fa) * H * 0.03, g[1] + Math.sin(fa) * H * 0.03], [g[0] + Math.cos(fa) * H * 0.078, g[1] + Math.sin(fa) * H * 0.078], H * 0.028, H * 0.022, GL); }
      tube(x, g, [g[0] + Math.cos(ga - 1.3) * H * 0.055, g[1] + Math.sin(ga - 1.3) * H * 0.055], H * 0.026, H * 0.02, GL); // thumb
    }
    glove(false);
    // the body: mist curling down and back from under the mask; the harlequin trails ribbons from a short dark cape instead
    if (kind === 'harlequin') {
      for (k = 0; k < 5; k++) { var r0 = [cx - H * 0.02, cy + H * 0.12], pr = r0; for (var q = 1; q <= 4; q++) { var nq = [r0[0] - q * H * (0.06 + k * 0.008) - (walk ? q * u : 0), r0[1] + q * H * (0.03 + k * 0.012) + Math.sin(t * 1.5 + q * 0.9 + k) * u * 1.6]; tube(x, pr, nq, H * 0.04, H * 0.035, ramp(MI[k])); pr = nq; } }
      poly(x, [cx - H * 0.13, cy + H * 0.08, cx + H * 0.1, cy + H * 0.08, cx + H * 0.06, cy + H * 0.26, cx - H * 0.03, cy + H * 0.2, cx - H * 0.12, cy + H * 0.28], '#3a2450'); // the cape
    } else for (k = 0; k < 7; k++) { var qm = k / 6; puff(x, cx - H * (0.05 + qm * 0.38) - (walk ? qm * H * 0.08 : 0), cy + H * (0.17 + qm * 0.4) - qm * qm * H * 0.18 + Math.sin(t + k * 0.9) * u * 1.5, H * (0.15 - qm * 0.1), kind === 'prism' ? PS[(k + i) % 5] : k % 2 ? '#b0bccb' : '#d6dee7', qm > 0.45); }
    if (kind === 'prism') { var sh2 = Math.round(1 + (i % 3)) * u * 0.7; glow(x, [['e', fx - sh2 - u, cy, rx, ry]], ['#6fe4dc', '#6fe4dc', '#6fe4dc', '#6fe4dc'], i); glow(x, [['e', fx + sh2 + u, cy, rx, ry]], ['#ff6fc8', '#ff6fc8', '#ff6fc8', '#ff6fc8'], i); } // the mirage splitting into colour ghosts
    if (kind === 'harlequin') for (k = 0; k < 3; k++) { var cp = [cx - H * 0.05 + k * H * 0.07, cy - H * 0.11], ct2 = [cp[0] - H * (0.16 - k * 0.1), cp[1] - H * (0.14 + (k === 1 ? 0.06 : 0)) + Math.sin(t + k) * u]; poly(x, [cp[0] - H * 0.05, cp[1] + H * 0.02, cp[0] + H * 0.05, cp[1], ct2[0], ct2[1]], k % 2 ? '#ffd36b' : '#b067d4'); rc(x, ct2[0] - u, ct2[1] - u, 2 * u, 2 * u, '#ffd36b'); } // a jester's cap with bells
    var mm = blob(x, fx, cy, rx, ry, MK, null, 0); // the mask
    var ey = cy - ry * 0.18, el = fx - rx * 0.45, er = fx + rx * 0.35, op = hit > 0.3 ? hit : up > 0.6 ? 0.5 : 0;
    if (kind === 'prism') { poly(x, [fx - rx * 0.9, cy - ry * 0.2, fx, cy - ry * 0.95, fx + rx * 0.2, cy], PS[(i >> 1) % 5]); poly(x, [fx + rx * 0.2, cy, fx + rx * 0.9, cy - ry * 0.3, fx + rx * 0.5, cy + ry * 0.8], PS[((i >> 1) + 2) % 5]); } // facets catching colour
    if (kind === 'harlequin') [el, er].forEach(function (ex, j) { poly(x, [ex, ey - ry * 0.45, ex + rx * 0.3, ey, ex, ey + ry * 0.45, ex - rx * 0.3, ey], j ? '#ff6fc8' : '#7ab8ff'); }); // diamonds round the eyes
    [el, er].forEach(function (ex) { // eye holes (slanting down at their outer ends on the weeping mask), the eyes burning in them
      var ew = Math.max(2, rx * 0.42), eh = Math.max(2, ry * 0.2);
      if (kind === 'tragic') poly(x, [ex - ew * 0.6, ey - eh * 0.2, ex + ew * 0.6, ey - eh * 0.9, ex + ew * 0.5, ey + eh * 0.5, ex - ew * 0.5, ey + eh * 0.9], '#141a26'); else rc(x, ex - ew / 2, ey - eh / 2, ew, eh, '#141a26');
      if (!BLINK) px(x, ex, ey, P.eye);
      if (kind === 'tragic') gline(x, [ex, ey + eh], [ex - u * 0.5, ey + ry * 0.7], '#8d9bb0'); // the painted tear
    });
    var my = cy + ry * 0.5;
    if (kind === 'harlequin') { poly(x, [fx - rx * 0.6, my - ry * 0.15, fx + rx * 0.6, my - ry * 0.15, fx, my + ry * (0.25 + op * 0.25)], '#2e0b14'); for (k = 0; k < 4; k++) px(x, fx - rx * 0.4 + k * rx * 0.27, my - ry * 0.1, '#f4f7fa'); } // a wide grin
    else if (kind === 'tragic') { rc(x, fx - rx * 0.35, my - u, rx * 0.7, Math.max(1, u + op * ry * 0.35), '#141a26'); px(x, fx - rx * 0.45, my, '#141a26'); px(x, fx + rx * 0.4, my, '#141a26'); } // a downturned mouth that opens to scream
    glove(true);
    for (k = 0; k < 3; k++) px(x, cx - H * 0.25 + k * H * 0.2, cy - H * 0.05 - ((i * 2 + k * 5) % 9) * u, kind === 'tragic' ? P.eye : MI[(k + i) % 5]); // drifting motes
    if (a > 1) speed(x, cx - H * 0.2, cy, H * 0.25, 2 * u);
    return mm;
  }
  // a drowned dead risen as a spirit: hunched, arms hanging forward, rags on a body that thins into a dripping tail; the
  // villager under a curtain of wet hair, the deep-sea specter with an angler's jaw, a lure and glowing spots, the drowned
  // forest's spirit with a stag skull, antlers and a mossy shawl, trailing roots. It sways, reaches up, then lunges
  function gdrowned(x, P, W, H, anim, i, n) {
    var u = H / 24, gy = H + 1, f = i / n, t = f * 6.283, walk = anim === 'walk', a = atkK(anim, i), k, kind = P.head || 'hair';
    var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? -a : 0;
    var M = ramp(P.col), MD = ramp(S().shade(P.col, -0.3)), SK = ramp(kind === 'angler' ? '#3f5878' : kind === 'stag' ? '#8a9a7a' : '#a6b8b4');
    var cx = W * 0.48 + hit * H * 0.16 - up * H * 0.04 - recoil * H * 0.08, cy = gy - H * 0.58 + Math.sin(t) * u * 1.2 - up * H * 0.04;
    var hn = 0.55 - up * 0.35 + hit * 0.25 - recoil * 0.35 + (walk ? 0.1 : 0), tail = [cx - H * (0.32 + (walk ? 0.08 : 0)), gy - H * 0.07 + Math.sin(t + 1) * u * 2], hp = [cx - H * 0.06, cy + H * 0.12], nk = [hp[0] + Math.sin(hn) * H * 0.3, hp[1] - Math.cos(hn) * H * 0.3];
    var sp = bez(tail, [tail[0] + H * 0.12, tail[1] - H * 0.02], [hp[0] - H * 0.05, hp[1] + H * 0.12], hp, 5).concat(bez(hp, [hp[0] + H * 0.02, hp[1] - H * 0.12], [nk[0] - H * 0.1, nk[1] + H * 0.05], nk, 4).slice(1)), wd = [0.02, 0.05, 0.09, 0.13, 0.16, 0.19, 0.21, 0.22, 0.21, 0.18];
    var sh = mix(sp[8], sp[9], 0.4);
    function arm(near) { // thin bare arms hanging limp, raised to grab, thrust out in the lunge; three bony fingers
      var s0 = [sh[0] + (near ? H * 0.02 : -H * 0.04), sh[1] + (near ? 0 : -H * 0.02)], MM = near ? SK : ramp(S().shade(SK.b, -0.3));
      var hand = up ? [nk[0] + H * (near ? 0.12 : 0.04), nk[1] - H * 0.12 * up] : hit ? [nk[0] + H * (0.34 + (near ? 0.04 : 0)), nk[1] + H * (0.08 - (near ? 0 : 0.05))] : [nk[0] + H * (near ? 0.13 : 0.06), nk[1] + H * 0.28 + Math.sin(t + (near ? 0 : 1.5)) * u];
      var el = ik(s0, hand, H * 0.17, H * 0.17, 1), da = ang2(el, hand);
      tube(x, s0, el, H * 0.055, H * 0.045, MM); tube(x, el, hand, H * 0.045, H * 0.04, MM);
      for (var fg = -1; fg <= 1; fg++) { var fa = da + fg * 0.35, f1 = [hand[0] + Math.cos(fa) * H * 0.05, hand[1] + Math.sin(fa) * H * 0.05]; tube(x, hand, f1, 1.4, 1.1, MM); tube(x, f1, [f1[0] + Math.cos(fa + 0.5) * H * 0.04, f1[1] + Math.sin(fa + 0.5) * H * 0.04], 1.1, 0.8, MM); }
      if (kind !== 'angler' && near) tube(x, el, [el[0] - H * 0.02, el[1] + H * 0.13 + Math.sin(t + 2) * u], 1.5, 1, ramp(kind === 'stag' ? '#5c9e56' : '#3f804c')); // weed hanging off the arm
    }
    arm(false);
    for (k = 3; k < 8; k++) { var rp = sp[k], rw = wd[k] * H * 0.5, sw2 = Math.sin(t * 1.5 + k) * u * 2; poly(x, [rp[0] - rw * 0.7, rp[1] + rw * 0.5, rp[0] + rw * 0.4, rp[1] + rw * 0.6, rp[0] - rw * 0.2 + sw2, rp[1] + rw * 0.6 + H * (0.07 + (k % 3) * 0.04)], kind === 'stag' ? '#2c6440' : MD.sd); } // rags waving off the body
    for (k = 0; k < sp.length - 1; k++) tube(x, sp[k], sp[k + 1], wd[k] * H, wd[k + 1] * H, k > 6 && kind === 'stag' ? ramp('#3f804c') : M); // the body (a mossy shawl over the forest spirit's shoulders)
    if (kind === 'angler') for (k = 2; k < 9; k += 2) { var lp = sp[k]; px(x, lp[0], lp[1] - wd[k] * H * 0.2, P.eye); px(x, lp[0] + 1, lp[1] - wd[k] * H * 0.2, '#bff8ff'); } // a row of glowing spots
    if (kind === 'angler') for (k = 0; k < 4; k++) { var rb = mix(sp[6], sp[8], k / 3); gline(x, [rb[0] - u, rb[1] - wd[7] * H * 0.3], [rb[0] + u * 0.5, rb[1] + wd[7] * H * 0.3], MD.dk); } // ribs showing through
    var hd = [nk[0] + H * 0.06, nk[1] - H * 0.04], op = hit > 0.3 || up > 0.6 ? 1 : 0;
    if (kind === 'hair') { // a pale face under a curtain of wet hair, one eye showing between the strands
      blob(x, hd[0], hd[1], H * 0.085, H * 0.095, SK, null, 0);
      if (!BLINK) { px(x, hd[0] + H * 0.035, hd[1] - H * 0.005, P.eye); px(x, hd[0] + H * 0.035, hd[1] - H * 0.015, '#f4f7fa'); }
      if (op) rc(x, hd[0] + H * 0.01, hd[1] + H * 0.04, H * 0.04, H * 0.03, '#2e0b14');
      for (k = 0; k < 7; k++) { var hb = [hd[0] - H * 0.07 + k * H * 0.024, hd[1] - H * 0.08 + Math.abs(k - 3) * u * 0.4]; if (k === 5) continue; tube(x, hb, [hb[0] - H * 0.02 + Math.sin(t + k) * u * 0.6, hb[1] + H * (0.2 + (k % 3) * 0.05)], 2, 1, ramp(k % 2 ? '#1c2430' : '#2a3442')); } // strands, parted at the eye
      tube(x, [hd[0] - H * 0.03, hd[1] - H * 0.06], [hd[0] - H * 0.05, hd[1] + H * 0.22], 1.5, 1, ramp('#3f804c')); // weed tangled in it
    } else if (kind === 'angler') { // a fish skull: a big underslung jaw full of needles, a lure on a stalk from the brow
      var lb = bez([hd[0], hd[1] - H * 0.08], [hd[0] + H * 0.04, hd[1] - H * 0.28], [hd[0] + H * 0.22, hd[1] - H * 0.26], [hd[0] + H * 0.24, hd[1] - H * 0.1 + Math.sin(t * 2) * u], 5);
      for (k = 0; k < 5; k++) tube(x, lb[k], lb[k + 1], 1.5, 1, MD);
      glow(x, [['e', lb[5][0], lb[5][1], H * 0.03, H * 0.03]], ['#ffffff', '#bff8ff', P.eye, '#17787e'], i); // the lure
      if (op) poly(x, [hd[0] + H * 0.02, hd[1] + H * 0.02, hd[0] + H * 0.17, hd[1] + H * 0.01, hd[0] + H * 0.14, hd[1] + H * 0.12], '#06070d');
      tube(x, [hd[0] - H * 0.04, hd[1] + H * 0.04], [hd[0] + H * 0.16, hd[1] + H * (0.05 + op * 0.07)], H * 0.06, H * 0.04, SK); // the lower jaw
      blob(x, hd[0], hd[1] - H * 0.01, H * 0.08, H * 0.07, M, null, 0); // skull
      for (k = 0; k < 4; k++) { var tq = [hd[0] + H * (0.04 + k * 0.035), hd[1] + H * 0.035]; gline(x, tq, [tq[0], tq[1] - H * 0.035], '#f4f7fa'); } // needle teeth
      rc(x, hd[0] + H * 0.01, hd[1] - H * 0.035, H * 0.04, H * 0.03, '#06070d'); if (!BLINK) px(x, hd[0] + H * 0.025, hd[1] - H * 0.02, P.eye);
    } else { // a stag skull with branching antlers
      var BO = ramp('#e0dccb'), AN = ramp('#7d5442');
      for (k = -1; k <= 1; k += 2) { var ab = [hd[0] - H * 0.02 + k * H * 0.015, hd[1] - H * 0.06], am = [ab[0] - H * 0.04 + k * H * 0.04, ab[1] - H * 0.13], at = [am[0] - H * 0.08, am[1] - H * 0.06]; tube(x, ab, am, H * 0.035, H * 0.028, k > 0 ? AN : ramp('#5a3a2e')); tube(x, am, at, H * 0.028, 1, k > 0 ? AN : ramp('#5a3a2e')); tube(x, mix(ab, am, 0.55), [am[0] + H * 0.05, am[1] - H * 0.05], H * 0.024, 1, k > 0 ? AN : ramp('#5a3a2e')); tube(x, mix(am, at, 0.5), [mix(am, at, 0.5)[0], mix(am, at, 0.5)[1] - H * 0.06], H * 0.02, 1, k > 0 ? AN : ramp('#5a3a2e')); } // antlers
      tube(x, [hd[0] - H * 0.03, hd[1] - H * 0.01], [hd[0] + H * 0.13, hd[1] + H * (0.06 + op * 0.03)], H * 0.11, H * 0.05, BO); // the long skull
      rc(x, hd[0], hd[1] - H * 0.025, H * 0.035, H * 0.03, '#06070d'); if (!BLINK) px(x, hd[0] + H * 0.015, hd[1] - H * 0.012, P.eye); px(x, hd[0] + H * 0.12, hd[1] + H * 0.05, '#2a2018'); // socket, nostril
    }
    arm(true);
    if (kind === 'stag') for (k = 0; k < 3; k++) { var tb = sp[k + 1]; tube(x, tb, [tb[0] - H * 0.04 + Math.sin(t + k) * u, gy - H * 0.01 - k * u], 1.6, 1, ramp('#5a3a2e')); } // roots trailing to the ground
    else for (k = 0; k < 3; k++) px(x, sp[2 + k * 2][0] + u, sp[2 + k * 2][1] + wd[2 + k * 2] * H * 0.5 + ((i + k * 3) % 6) * u, kind === 'angler' ? '#3f5878' : '#7ab8ff'); // drips
    if (a > 1) smear(x, sh, H * 0.42, 0.15, 1.5, 2 * u);
  }
  // a storm cloud gone bad: a heap of cloud puffs with an angry face in the front one, rain under it, small arcs of
  // lightning inside; it swells on the wind-up and throws a fist of cloud that bursts into a bolt
  function gcloud(x, P, W, H, anim, i, n) {
    var u = H / 24, gy = H + 1, f = i / n, t = f * 6.283, walk = anim === 'walk', a = atkK(anim, i), k;
    var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? -a : 0;
    var M = ramp(P.col), MD = ramp(S().shade(P.col, -0.3)), sw = 1 + up * 0.12 - recoil * 0.06;
    var cx = W * 0.48 + hit * H * 0.1 - recoil * H * 0.08 + (walk ? Math.sin(t * 2) * u : 0), cy = gy - H * 0.66 + Math.sin(t) * u * 1.2 - up * H * 0.05;
    for (k = 0; k < 9; k++) { var rx2 = cx - H * 0.32 + ((k * 37) % 60) / 60 * H * 0.58, ry2 = cy + H * 0.18 + ((i * 3 + k * 7) % 12) / 12 * (gy - cy - H * 0.2); gline(x, [rx2, ry2], [rx2 - u * 0.5, ry2 + u * 1.6], k % 2 ? '#7ab8ff' : '#a6c8e8'); } // rain
    var fist = hit ? [cx + H * (0.2 + hit * 0.22), cy + H * 0.04] : up ? [cx - H * 0.1, cy - H * 0.16 * up] : [cx + H * 0.22, cy + H * 0.12 + Math.sin(t + 1) * u];
    blob(x, cx - H * 0.24, cy + H * 0.13, H * 0.06, H * 0.05, MD, null, 0); // the far fist
    [[-0.24, 0.04, 0.13], [-0.08, -0.1, 0.16], [0.1, -0.05, 0.15], [0.2, 0.08, 0.11], [-0.02, 0.1, 0.15], [-0.34, 0.12, 0.08], [-0.04, -0.22, 0.1]].forEach(function (p, j) { blob(x, cx + p[0] * H * sw, cy + p[1] * H * sw + Math.sin(t + j) * u * 0.6, p[2] * H * sw, p[2] * H * 0.85 * sw, M, null, 0); }); // one heap of puffs
    tube(x, [cx + H * 0.12, cy + H * 0.06], fist, H * 0.07, H * 0.05, M); blob(x, fist[0], fist[1], H * 0.065, H * 0.06, M, null, 0); // a cloud arm and fist
    var fc = [cx + H * 0.12, cy - H * 0.02], op = hit > 0.3 ? 1 : up > 0.5 ? 0.6 : 0;
    gline(x, [fc[0] - H * 0.09, fc[1] - H * 0.06], [fc[0] - H * 0.02, fc[1] - H * 0.035], '#141a26'); gline(x, [fc[0] + H * 0.09, fc[1] - H * 0.07], [fc[0] + H * 0.02, fc[1] - H * 0.035], '#141a26'); // brows knit in anger
    if (!BLINK) { rc(x, fc[0] - H * 0.07, fc[1] - H * 0.025, Math.max(2, H * 0.04), Math.max(1, u), P.eye); rc(x, fc[0] + H * 0.03, fc[1] - H * 0.025, Math.max(2, H * 0.04), Math.max(1, u), P.eye); }
    var m0 = [fc[0] - H * 0.06, fc[1] + H * 0.04]; if (op) rc(x, m0[0], m0[1], H * 0.12, H * 0.035 * op + 1, '#2e0b14'); for (k = 0; k < 4; k++) { var m1 = [m0[0] + H * 0.03, fc[1] + H * 0.04 + (k % 2 ? 0 : u)]; gline(x, m0, m1, '#141a26'); m0 = m1; } // a jagged scowl
    if (i % 3 === 0) gbolt(x, [cx - H * 0.12, cy - H * 0.02], [cx + H * 0.02, cy + H * 0.08], (P.seed % 89) + 3, i); // lightning flickering inside
    if (hit > 0.3) gbolt(x, fist, [fist[0] + H * 0.22, gy - 1], (P.seed % 89) + 7, i); // the punch bursts into a bolt
    if (a > 1) speed(x, cx - H * 0.2, cy, H * 0.25, 2 * u);
  }
  // toad: a squat warty body on folded hind legs, bulging eyes on top, a wide mouth and a throat sac; it hops when it
  // walks, puffs up, then lashes its tongue
  // ---------------- bugs: per-species builds ----------------
  // a bubble: a pale ring with a lit fleck at its top left
  function ring(x, X, Y, r, col) { var nn = Math.max(6, Math.round(r * 7)); for (var k = 0; k < nn; k++) { var an = k / nn * 6.283; px(x, X + Math.cos(an) * r, Y + Math.sin(an) * r, col); } px(x, X - r * 0.4, Y - r * 0.4, '#ffffff'); }
  // crabs walk sideways, so four are drawn face-on: a wide carapace on fanned jointed legs, eyes on stalks and both claws
  // raised; the facing claw strikes. The river crab foams at the mouth; the coconut crab stands tall, clutches a coconut
  // in its small claw and hammers down with the huge one; the submarine crab wears a brass porthole and a periscope; the
  // vent crab is cracked basalt welded by lava, spiked, with a smoking chimney on its back.
  function fcrab(x, P, W, H, anim, i, n, L) {
    var u = L.u, gy = L.gy, f = L.f, t = L.t, walk = L.walk, up = L.up, hit = L.hit, recoil = L.recoil, k, s, K = P.kind;
    var M = ramp(P.col), MB = ramp(S().shade(P.col, -0.3)), CC = P.claw || P.col, CL = ramp(CC), CLB = ramp(S().shade(CC, -0.28));
    var big = K === 'coco' ? 1.1 : K === 'river' ? 0.9 : 1, tall = K === 'coco' ? 1.35 : K === 'river' ? 0.85 : 1;
    var sway = walk ? Math.sin(t * 2) * u * 1.4 : 0, bob = walk ? Math.abs(Math.cos(t * 2)) * u * 0.8 : Math.sin(t) * u * 0.4;
    var RX = H * 0.41 * big, RY = H * 0.19 * big, cx = W * 0.47 + sway - recoil * 2.5 * u, cy = gy - H * 0.28 * tall - RY * 0.5 - bob + recoil * 1.5 * u + up * u;
    var LM = K === 'coco' ? CL : M, LB = K === 'coco' ? CLB : MB;
    function leg(s2, k2) { // outer pairs first and darker, each knee raised above its foot
      var rt = [cx + s2 * RX * (0.4 + k2 * 0.11), cy + RY * (0.42 - k2 * 0.08)], bx = cx + s2 * (RX * 0.78 + k2 * H * 0.1);
      var tp = walk ? step(f * 2 + ((k2 + (s2 > 0 ? 1 : 0)) % 2) * 0.5 + k2 * 0.07, bx, H * 0.08, H * 0.07, gy) : [bx, gy, 0];
      var kn = L.jleg(rt, tp, dst(rt, [bx, gy]) * 1.22, H * (0.072 - k2 * 0.005) * (K === 'coco' ? 1.15 : 1), k2 > 1 ? LB : LM, 0.5);
      if (K === 'coco') { px(x, kn[0] - s2 * u, kn[1] - u, '#3a2a40'); px(x, kn[0] + s2 * u, kn[1] + u * 1.5, '#3a2a40'); } // bristle tufts at the knees
      if (K === 'magma' && k2 < 2) px(x, kn[0], kn[1], '#ff8a3d'); // glowing joints
    }
    function claw(s2) {
      var face = s2 > 0, sz = H * (K === 'coco' ? (face ? 0.21 : 0.11) : K === 'river' ? 0.12 : 0.13), MM = face ? CL : CLB, w = H * (K === 'coco' && face ? 0.11 : 0.085);
      var sh = [cx + s2 * RX * 0.45, cy + RY * 0.1], el, hd, d, op;
      if (face && (up || hit)) {
        if (K === 'coco') { // the big claw rises overhead, then hammers down beside it
          el = [sh[0] + H * (0.12 + hit * 0.06), sh[1] - H * (0.08 + up * 0.14) + hit * H * 0.06];
          hd = up ? [el[0] + H * 0.03, el[1] - H * 0.16 * (0.5 + up * 0.5)] : [el[0] + H * (0.06 + hit * 0.1), el[1] + H * (0.22 * hit - 0.1)];
          d = up ? -1.75 : -1.75 + hit * 3.1; op = 0.05;
        } else { // reach out sideways, pincer gaping on the wind-up, snapped shut on the strike
          el = [sh[0] + H * (0.1 + hit * 0.14), sh[1] - H * (0.1 + up * 0.06) + hit * H * 0.07];
          hd = [el[0] + H * (0.05 + hit * 0.13), el[1] - H * (0.12 + up * 0.05) + hit * H * 0.09];
          d = -1.45 + hit * 1.3; op = up ? 0.5 + up * 0.5 : Math.max(0, 1 - hit * 1.5);
        }
      } else {
        el = [sh[0] + s2 * H * 0.13, sh[1] - H * 0.05 + Math.sin(t + s2) * u * 0.4];
        hd = [el[0] + s2 * H * 0.015, el[1] - H * 0.12];
        d = -1.57 - s2 * 0.3; op = 0.2 + Math.sin(t * 2 + s2) * 0.15 + (anim === 'hurt' ? 0.45 : 0);
      }
      tube(x, sh, el, w, w * 0.9, MM); tube(x, el, hd, w * 0.9, w, MM);
      var pp = [hd[0] + Math.cos(d) * sz * 0.35, hd[1] + Math.sin(d) * sz * 0.35];
      L.pincer(pp, sz, op, MM, d);
      if (K === 'coco' && !face) { // the coconut, gripped between the fingers of the small claw
        var co = [pp[0] + Math.cos(d) * sz * 1.3, pp[1] + Math.sin(d) * sz * 1.3], cr = H * 0.1; blob(x, co[0], co[1], cr, cr * 0.92, ramp('#5a3a22'), null, 0);
        for (k = 0; k < 7; k++) { var fa = -2.6 + k * 0.45; gline(x, [co[0] + Math.cos(fa) * cr * 0.3, co[1] + Math.sin(fa) * cr * 0.3], [co[0] + Math.cos(fa) * cr * 0.8, co[1] + Math.sin(fa) * cr * 0.8], k % 2 ? '#8a6a42' : '#73532f'); } // husk fibres
        px(x, co[0] - 1.2 * u, co[1] + cr * 0.35, '#1e120a'); px(x, co[0] + 1.2 * u, co[1] + cr * 0.35, '#1e120a'); px(x, co[0], co[1] + cr * 0.6, '#1e120a'); // its three eyes
      }
      if (K === 'magma') gline(x, [pp[0] - sz * 0.4, pp[1] + sz * 0.2], [pp[0] + sz * 0.3, pp[1] - sz * 0.25], '#ff8a3d'); // a lava crack across the palm
      if (K === 'coco' && face && L.a > 1) dust(x, hd[0] + H * 0.08, gy - u, 5, u, '#b8a070');
    }
    for (k = 3; k >= 0; k--) { leg(-1, k); leg(1, k); }
    if (K === 'sub') { // periscope out of the back of the shell, its lens swinging to look either way
      var pb = [cx - RX * 0.42, cy - RY * 0.5], pt = [pb[0], pb[1] - H * 0.24], lk = Math.sin(t) > 0 ? 1 : -1, BR = ramp('#c89a4a');
      tube(x, pb, pt, H * 0.045, H * 0.04, BR); box(x, [pt[0] + lk * u, pt[1]], H * 0.05, H * 0.028, 0, BR, 0);
      rc(x, pt[0] + lk * H * 0.045 - (lk < 0 ? u : 0), pt[1] - u, u, 2 * u, '#bff8ff');
      for (k = 0; k < 2; k++) { var ph = (f * 2 + k * 0.5) % 1; ring(x, pt[0] - H * 0.02 + Math.sin(ph * 9) * u, pt[1] - H * 0.05 - ph * H * 0.16, u * (0.6 + ph * 0.7), '#bfe8f8'); }
    }
    if (K === 'magma') { // basalt plates welded by lava, spines on its flanks, a vent chimney on its back smoking and spitting sparks
      var BS = lined(M, '#ff8a3d');
      hewn(x, [cx - RX * 0.5, cy + u], RX * 0.55, RY * 1.05, 0.12, BS, 3, CUT.rough); hewn(x, [cx + RX * 0.5, cy + u], RX * 0.55, RY * 1.05, -0.12, BS, 5, CUT.rough); hewn(x, [cx, cy - RY * 0.1], RX * 0.52, RY * 1.1, 0, BS, 4, CUT.rough);
      for (s = -1; s <= 1; s += 2) for (k = 0; k < 2; k++) shard(x, [cx + s * RX * (0.97 - k * 0.06), cy - RY * (0.25 - k * 0.5)], H * 0.06, s > 0 ? -0.25 + k * 0.4 : Math.PI + 0.25 - k * 0.4, '#5a4e58', '#2a2228');
      var vb = [cx - RX * 0.3, cy - RY * 0.75], vt = [cx - RX * 0.36, cy - RY * 0.75 - H * 0.15];
      tube(x, vb, vt, H * 0.1, H * 0.08, lined(ramp('#2a2228'), '#ff8a3d')); rc(x, vt[0] - H * 0.03, vt[1] - u, H * 0.06, 1.5 * u, i % 2 ? '#ffd36b' : '#ff8a3d');
      for (k = 0; k < 4; k++) { var sp2 = (f + k / 4) % 1, sc = [vt[0] - sp2 * H * 0.14 + Math.sin(sp2 * 7 + k) * u, vt[1] - H * 0.03 - sp2 * H * 0.24], sr = u * (0.8 + sp2 * 1.8); for (var q4 = 0; q4 < 7; q4++) { var hq = qhash(k * 31 + i, q4); px(x, sc[0] + ((hq & 15) / 15 - 0.5) * 2 * sr, sc[1] + (((hq >>> 4) & 15) / 15 - 0.5) * 2 * sr, q4 % 3 ? '#5a525e' : '#7a7280'); } } // wisps of smoke
      if (i % 3 === 0) px(x, vt[0] + u, vt[1] - H * 0.08, '#ffd36b');
    } else {
      blob(x, cx, cy, RX, RY, M, S().shade(P.col, 0.22), 0);
      for (s = -1; s <= 1; s += 2) for (k = 0; k < 3; k++) { var xq = 0.64 + k * 0.11, tb = [cx + s * RX * xq, cy - RY * Math.sqrt(1 - xq * xq)]; poly(x, [tb[0] - s * u, tb[1] - u, tb[0] + s * 2.4 * u, tb[1] + u * 0.2, tb[0] - s * u, tb[1] + 1.4 * u], M.li); } // teeth along the front rim
    }
    if (K === 'river') for (k = 0; k < 6; k++) rc(x, cx + (((k * 37) % 11) / 11 - 0.5) * RX * 1.3, cy - RY * (0.2 + ((k * 23) % 7) / 7 * 0.5), 2 * u, u, MB.b); // mottling
    if (K === 'coco') for (s = -1; s <= 1; s += 2) for (k = 0; k < 2; k++) { var g0 = [cx + s * RX * (0.3 + k * 0.25), cy - RY * (0.75 - k * 0.15)]; gline(x, g0, [g0[0] + s * RX * 0.12, g0[1] + RY * 0.55], MB.b); } // the grooves of its shell
    if (K === 'sub') { // a brass porthole with lit glass and a ring of rivets
      var pc = [cx, cy - RY * 0.05], pr = H * 0.075, gr = pr * 0.65; blob(x, pc[0], pc[1], pr, pr, ramp('#c89a4a'), null, 0);
      for (var yy = -Math.ceil(gr); yy <= gr; yy++) for (var xx = -Math.ceil(gr); xx <= gr; xx++) { var dd = (xx * xx + yy * yy) / (gr * gr); if (dd <= 1) px(x, pc[0] + xx, pc[1] + yy, dd < 0.3 ? '#bff8ff' : dd < 0.65 ? '#6fc8d8' : '#2f6a7a'); }
      px(x, pc[0] - gr * 0.4, pc[1] - gr * 0.4, '#ffffff');
      for (k = 0; k < 9; k++) { var ra = 3.3 + k * 0.35; px(x, cx + Math.cos(ra) * (RX - 1.5 * u), cy + Math.sin(ra) * (RY - 1.5 * u), M.hi); }
    }
    rc(x, cx - u, cy - RY * 0.05, 2 * u, Math.max(1, u * 0.6), MB.dk); px(x, cx - 1.6 * u, cy - RY * 0.05 + u, MB.dk); px(x, cx + 1.6 * u, cy - RY * 0.05 + u, MB.dk); // mouthparts
    for (s = -1; s <= 1; s += 2) { // eyes on stalks
      var es = [cx + s * H * 0.075, cy - RY * 0.72], et = [es[0] + s * u * 0.8, es[1] - H * (K === 'coco' ? 0.08 : 0.1) + Math.sin(t + s) * u * 0.4];
      tube(x, es, et, 1.3 * u, u, M);
      blob(x, et[0], et[1] - u * 0.6, 0.8 * u, 0.85 * u, ramp(K === 'magma' ? '#2a2228' : '#141a26'));
      if (K === 'magma') px(x, et[0], et[1] - u * 0.6, P.eye);
      else if (!BLINK) px(x, et[0] + u * 0.3, et[1] - u, '#f4f7fa');
    }
    claw(-1); claw(1);
  }
  // the leprechaun shell: a hermit crab side-on in a gold spiral shell banded green and studded with coins, a long-stalked
  // face and one big claw out of the aperture; struck, it ducks into the shell and plugs the mouth with that claw
  function hermit(x, P, W, H, anim, i, n, L) {
    var u = L.u, gy = L.gy, f = L.f, t = L.t, walk = L.walk, up = L.up, hit = L.hit, recoil = L.recoil, k;
    var M = ramp(P.col), MB = ramp(S().shade(P.col, -0.3)), CC = P.claw || P.col, CL = ramp(CC), CLB = ramp(S().shade(CC, -0.28)), SH = ramp(P.shell || '#e8c860');
    var hide = anim === 'hurt' ? Math.min(1, -L.a) : 0, out = 1 - hide;
    var rock = walk ? Math.sin(t * 2) : 0, sx = W * 0.38 - recoil * 2 * u, sy = gy - H * 0.34 - Math.abs(rock) * u * 0.8;
    var ap = [sx + H * 0.2, sy + H * 0.1], hx = ap[0] + (H * 0.1 + hit * H * 0.08 - up * H * 0.03) * out, hy = ap[1] - H * 0.02 - up * H * 0.04;
    function hleg(k2, far) {
      var rt = [hx - H * 0.03 + k2 * H * 0.02, hy + H * 0.05], bx = hx + H * (0.06 + k2 * 0.14) - (far ? 2 * u : 0);
      var tp = walk ? step(f * 2 + k2 * 0.5 + (far ? 0.25 : 0), bx, H * 0.1, H * 0.06, gy) : [bx, gy, 0];
      L.jleg(rt, tp, dst(rt, [bx, gy]) * 1.25, H * 0.055, far ? CLB : CL, 0.5);
    }
    if (out > 0.4) { hleg(1, true); hleg(0, true); }
    // the shell: a snail coil whose spiral groove winds out from the centre, a green band riding the outer turn
    var bm = blob(x, sx, sy, H * 0.3, H * 0.27, SH, null, 0), sc0 = [sx - H * 0.03, sy - H * 0.03], SB = ramp(S().shade(P.shell || '#e8c860', -0.35));
    for (var th = 0.6; th < 15.2; th += 0.05) { var sr = H * 0.018 * th, sp3 = [sc0[0] + Math.cos(th) * sr, sc0[1] + Math.sin(th) * sr * 0.92]; if (!onMass(sp3[0], sp3[1], bm)) continue; px(x, sp3[0], sp3[1], SB.dk); var sq = [sc0[0] + Math.cos(th) * (sr - 1.2), sc0[1] + Math.sin(th) * (sr - 1.2) * 0.92]; px(x, sq[0], sq[1], th > 9.4 ? P.band || '#3f8a4a' : SH.hi); }
    [[-0.12, -0.18], [0.14, -0.14]].forEach(function (c) { var cp = [sx + c[0] * H, sy + c[1] * H]; rc(x, cp[0] - u, cp[1] - u, 2.2 * u, 2.2 * u, '#ffd36b'); px(x, cp[0] + u * 0.6, cp[1] + u * 0.6, '#b8862e'); px(x, cp[0] - u, cp[1] - u, '#fff8c8'); }); // gold coins stuck to it
    var cl = [sx - H * 0.16, sy + H * 0.1]; [[0, -1], [1, 0], [0, 1], [-1, 0]].forEach(function (d) { px(x, cl[0] + d[0] * u, cl[1] + d[1] * u, '#4fae4a'); }); px(x, cl[0], cl[1], '#2f7a34'); px(x, cl[0] + u, cl[1] + 2 * u, '#2f7a34'); // a tiny four-leaf clover
    for (var yy = -H * 0.08; yy <= H * 0.08; yy++) for (var xx = -H * 0.1; xx <= H * 0.1; xx++) { var dd = (xx * xx) / (H * H * 0.01) + (yy * yy) / (H * H * 0.0064); if (dd <= 1 && onMass(ap[0] + xx, ap[1] + yy, bm)) px(x, ap[0] + xx, ap[1] + yy, dd > 0.75 ? SH.hi : '#2a1810'); } // the aperture
    if (hide > 0.6) { blob(x, ap[0] + u, ap[1], H * 0.09, H * 0.075, CL, null, 0); for (k = 0; k < 3; k++) px(x, ap[0] - u + k * 2 * u, ap[1] - u, CL.hi); return; } // tucked in, the big claw plugs the mouth
    var fc = [hx + H * 0.08, hy + H * 0.02]; tube(x, [hx, hy + H * 0.03], fc, H * 0.05, H * 0.045, CLB); L.pincer([fc[0] + H * 0.04, fc[1] - u], H * 0.06, 0.2, CLB, -0.3); // small far claw
    blob(x, hx, hy, H * 0.085 * (0.6 + 0.4 * out), H * 0.075, M, null, 0); // head and thorax
    hleg(1, false); hleg(0, false);
    var op = up ? 0.4 + up * 0.6 : hit ? Math.max(0, 1 - hit * 1.4) : 0.15 + Math.sin(t * 2) * 0.1;
    var sh = [hx + H * 0.03, hy + H * 0.04], el = [sh[0] + H * (0.06 + hit * 0.1), sh[1] + H * 0.02 - up * H * 0.08], hd = [el[0] + H * (0.08 + hit * 0.1), el[1] - H * (0.02 + up * 0.06)];
    tube(x, sh, el, H * 0.07, H * 0.065, CL); tube(x, el, hd, H * 0.065, H * 0.075, CL);
    L.pincer([hd[0] + H * 0.05, hd[1]], H * 0.11, op, CL, -0.2 - up * 0.6 + hit * 0.3); // the big claw
    for (k = 0; k < 2; k++) { var es = [hx + H * (0.02 + k * 0.03), hy - H * 0.05], et = [es[0] + H * 0.03 + k * u, es[1] - H * 0.13 + Math.sin(t + k) * u * 0.5]; tube(x, es, et, 1.2 * u, u, k ? M : MB); blob(x, et[0], et[1] - u * 0.6, 0.75 * u, 0.9 * u, ramp('#141a26')); if (!BLINK) px(x, et[0] + u * 0.3, et[1] - u, '#f4f7fa'); }
    for (k = 0; k < 2; k++) { var a0 = [hx + H * 0.06, hy - H * 0.03], a1 = [a0[0] + H * (0.2 + k * 0.06), a0[1] - H * (0.16 - k * 0.1) + Math.sin(t * 2 + k) * u]; gline(x, a0, mix(a0, a1, 0.5), CLB.b); gline(x, mix(a0, a1, 0.5), a1, CL.b); } // antennae
  }
  // the abyss crawler: a giant deep-sea isopod, a dome of overlapping plates over fourteen short legs, a tail fan, a
  // black compound eye and a long antenna swept back; it rears its front half to show the legs, then lunges to bite
  function isopod(x, P, W, H, anim, i, n, L) {
    var u = L.u, gy = L.gy, f = L.f, t = L.t, walk = L.walk, up = L.up, hit = L.hit, recoil = L.recoil, k;
    var M = ramp(P.col), MB = ramp(S().shade(P.col, -0.3)), BEL = S().shade(P.col, 0.28);
    var N = 8, len = H * 1.05, sp = len / (N - 1), x0 = W * 0.2 - recoil * 2 * u + hit * H * 0.14, rear = Math.max(up, hit * 0.5), base = gy - H * 0.11, sg = [];
    for (k = 0; k < N; k++) {
      var q = k / (N - 1), lift = q > 0.45 ? (q - 0.45) / 0.55 * rear * H * 0.3 : 0, wv = walk ? Math.sin(t * 2 - k * 0.8) * u * 0.4 : Math.sin(t - k * 0.5) * u * 0.2;
      sg.push([x0 + q * len, base - lift + wv, H * (0.1 + 0.15 * Math.sin(0.35 + q * 2.4))]); // x, underside, dome half-height
    }
    function ileg(k2, far) { var s2 = sg[k2], rt = [s2[0] - u, s2[1] - u], bx = s2[0] + H * 0.03 - (far ? 2 * u : 0), tp = s2[1] < base - H * 0.06 ? [s2[0] + H * 0.06 + Math.sin(t * 3 + k2) * u, s2[1] + H * 0.1, 0] : walk ? step(f * 3 + k2 * 0.3 + (far ? 0.5 : 0), bx, H * 0.06, H * 0.04, gy) : [bx, gy, 0]; L.jleg(rt, tp, H * 0.16, H * 0.04, far ? MB : M, 0.45); }
    for (k = 1; k < N; k++) ileg(k, true);
    var tl = [x0 - H * 0.07, base - H * 0.07]; // tail fan: the rounded pleotelson and its pointed uropods
    poly(x, [tl[0] + u, tl[1] - H * 0.02, tl[0] - H * 0.13, tl[1] + H * 0.02, tl[0] + u, tl[1] + H * 0.05], MB.li);
    blob(x, tl[0], tl[1], H * 0.09, H * 0.07, M, BEL, 0);
    for (k = 0; k < N; k++) blob(x, sg[k][0], sg[k][1] - sg[k][2] * 0.85, sp * 0.75, sg[k][2] + u, M, BEL, 0); // plates, tail to head, each over the front edge of the one behind
    for (k = 0; k < N; k++) { px(x, sg[k][0] - sp * 0.2, sg[k][1] - sg[k][2] * 1.7, M.hi); px(x, sg[k][0] - sp * 0.2 + u, sg[k][1] - sg[k][2] * 1.72, M.hi); } // a lit lip on each plate's crown
    for (k = 1; k < N; k++) ileg(k, false);
    var hd = [sg[N - 1][0] + H * 0.09, sg[N - 1][1] - H * 0.07 - rear * H * 0.05];
    blob(x, hd[0], hd[1], H * 0.085, H * 0.08, M, BEL, 0);
    blob(x, hd[0] + H * 0.01, hd[1] - H * 0.02, H * 0.045, H * 0.055, ramp('#1a1622'), null, 0); // the compound eye
    for (k = 0; k < 4; k++) px(x, hd[0] - u + (k % 2) * 2 * u, hd[1] - H * 0.04 + Math.floor(k / 2) * 2 * u, '#5a5070');
    if (!BLINK) px(x, hd[0], hd[1] - H * 0.05, '#c8c0e0');
    var mo = up ? up : hit ? Math.max(0, 1 - hit) : 0.1; poly(x, [hd[0] + H * 0.06, hd[1] + H * 0.03, hd[0] + H * 0.12, hd[1] + H * 0.05 + mo * H * 0.04, hd[0] + H * 0.06, hd[1] + H * 0.07], MB.b); // mandible
    var a0 = [hd[0] + H * 0.05, hd[1] - H * 0.04], pts = bez(a0, [a0[0] + H * 0.18, a0[1] - H * 0.12], [a0[0] + H * 0.34, a0[1] - H * 0.04 + Math.sin(t) * u], [a0[0] + H * 0.44, gy - u - Math.max(0, Math.sin(t * 2)) * u * 2], 16);
    for (k = 1; k < pts.length; k++) gline(x, pts[k - 1], pts[k], k < 8 ? MB.b : M.b); // the long antenna arching forward to tap the ground
    gline(x, a0, [a0[0] + H * 0.08, a0[1] - H * 0.12 + Math.sin(t * 2) * u], M.li); // the short one up
  }
  // the water crawler: a dragonfly nymph, big-eyed with wing pads on its back, a tapering banded abdomen ending in three
  // leaf gills, long spindly legs; its folded lower lip shoots out as a hooked mask to snatch prey
  function nymph(x, P, W, H, anim, i, n, L) {
    var u = L.u, gy = L.gy, f = L.f, t = L.t, walk = L.walk, up = L.up, hit = L.hit, recoil = L.recoil, k;
    var M = ramp(P.col), MB = ramp(S().shade(P.col, -0.3)), BEL = S().shade(P.col, 0.3), GL = ramp(S().shade(P.col, 0.2));
    var hx = W * 0.62 - recoil * 2 * u - up * H * 0.04, hy = gy - H * 0.3 + Math.sin(t) * u * 0.3 + up * u, th = [hx - H * 0.2, hy + H * 0.02], ab = [];
    for (k = 0; k < 6; k++) { var q = k / 5; ab.push([th[0] - H * 0.15 - q * H * 0.42, hy + H * 0.03 + Math.sin(t * (walk ? 2 : 1) - k * 0.7) * u * (walk ? 0.7 : 0.35) - q * q * H * 0.08]); }
    function nleg(k2, far) { // fore, mid and hind legs from the thorax: long, thin, kneed high
      var rt = [th[0] + H * (0.04 - k2 * 0.04) - (far ? 2 * u : 0), th[1] + H * 0.05], bx = th[0] + H * [0.3, 0.02, -0.32][k2] - (far ? 3 * u : 0);
      var tp = walk ? step(f * 2 + k2 * 0.33 + (far ? 0.5 : 0), bx, H * 0.12, H * 0.07, gy) : [bx, gy, 0];
      L.jleg(rt, tp, H * [0.4, 0.34, 0.46][k2], H * 0.05, far ? MB : M, k2 === 2 ? 0.45 : 0.5);
    }
    for (k = 0; k < 3; k++) nleg(k, true);
    var tail = ab[5];
    for (k = -1; k <= 1; k++) { // three leaf gills, veined
      var ga = Math.PI + k * 0.42 + Math.sin(t * 2 + k) * 0.08, gl = H * 0.2, gw = H * 0.055, c = Math.cos(ga), sn = Math.sin(ga), nx = -sn, ny = c, tp2 = [tail[0] + c * gl, tail[1] + sn * gl];
      poly(x, [tail[0], tail[1], tail[0] + c * gl * 0.45 + nx * gw, tail[1] + sn * gl * 0.45 + ny * gw, tp2[0], tp2[1], tail[0] + c * gl * 0.45 - nx * gw, tail[1] + sn * gl * 0.45 - ny * gw], k ? GL.b : GL.li);
      gline(x, tail, mix(tail, tp2, 0.85), MB.b);
    }
    for (k = 5; k >= 0; k--) { var q3 = k / 5; var ry3 = H * (0.06 + 0.085 * Math.sin(Math.PI * Math.min(1, (q3 + 0.25) / 1.1))); blob(x, ab[k][0], ab[k][1], H * 0.085, ry3, M, BEL, 0); px(x, ab[k][0] - H * 0.02, ab[k][1] - ry3 * 0.85, M.hi); } // a spindle of segments, tail first, a lit ridge on each
    blob(x, th[0], th[1], H * 0.14, H * 0.11, M, BEL, 0); // thorax
    for (k = 0; k < 2; k++) fpoly(x, [th[0] + H * (0.06 - k * 0.04), th[1] - H * (0.07 + k * 0.02), th[0] - H * (0.3 - k * 0.04), th[1] - H * (0.1 + k * 0.03), th[0] - H * (0.24 - k * 0.04), th[1] - H * (0.04 + k * 0.02)], k ? ['#2f4a34', '#5f8a64', '#7fa884'] : ['#24382a', '#45684c', '#5f8a64']); // the wing pads, folded leaves on its back
    blob(x, hx, hy, H * 0.13, H * 0.105, M, BEL, 0); // head
    var ey = [hx + H * 0.03, hy - H * 0.06], er = H * 0.075; blob(x, ey[0], ey[1], er, er * 0.9, M, null, 0); // the big compound eye, a bulging amber dome
    for (var ey3 = -er * 0.8; ey3 <= er * 0.8; ey3++) for (var ex3 = -er * 0.8; ex3 <= er * 0.8; ex3++) { var ed = (ex3 * ex3 + ey3 * ey3) / (er * er * 0.64); if (ed <= 1) px(x, ey[0] + ex3, ey[1] + ey3, ed > 0.7 ? '#8a6a24' : (Math.round(ex3) + Math.round(ey3)) % 3 ? '#e8c848' : '#c8a038'); }
    if (!BLINK) { px(x, ey[0] + er * 0.25, ey[1], '#2a1e10'); px(x, ey[0] + er * 0.25 + 1, ey[1], '#2a1e10'); px(x, ey[0] - er * 0.3, ey[1] - er * 0.35, '#fff8d8'); }
    // the mask: folded flat under the head, it unfolds on its hinge and shoots out, hooks spread then snapped shut
    var hg = [hx - H * 0.08 + hit * H * 0.08, hy + H * 0.08 + hit * H * 0.01], ms = hit ? [hx + H * (0.1 + hit * 0.42), hy + H * 0.06 - hit * H * 0.02] : [hx + H * 0.06, hy + H * 0.075];
    tube(x, [hx - H * 0.02, hy + H * 0.06], hg, H * 0.04, H * 0.035, MB); tube(x, hg, ms, H * 0.035, H * 0.05, MB);
    var hk = hit ? Math.max(0, 1 - (hit - 0.3) * 2) : up ? up * 0.5 : 0.1;
    poly(x, [ms[0], ms[1] - H * 0.02, ms[0] + H * 0.06, ms[1] - H * 0.02 - hk * H * 0.05, ms[0] + H * 0.03, ms[1]], MB.dk);
    poly(x, [ms[0], ms[1] + H * 0.02, ms[0] + H * 0.06, ms[1] + H * 0.02 + hk * H * 0.05, ms[0] + H * 0.03, ms[1]], MB.dk);
    for (k = 0; k < 3; k++) nleg(k, false);
  }
  // the mud monster: a dung beetle with a scoop horn, mud-splashed and glossy, shoving a ball of swamp mud stuck with
  // twigs and pebbles; the ball rolls as it walks and is bowled forward at you, splashing on the hit
  function beetle(x, P, W, H, anim, i, n, L) {
    var u = L.u, gy = L.gy, f = L.f, t = L.t, walk = L.walk, up = L.up, hit = L.hit, recoil = L.recoil, k;
    var M = ramp(P.col), MB = ramp(S().shade(P.col, -0.3)), MUD = ramp('#6b5038'), MUB = ramp('#4a3624');
    var R = H * 0.27, push = walk ? Math.sin(t * 2) * u * 0.6 : 0;
    var bx = W * 0.3 - recoil * 2 * u - up * H * 0.05 + hit * H * 0.08 + push, by = gy - H * 0.29;
    var ball = [bx + H * 0.66 + up * H * 0.02 + hit * H * 0.5, gy - R], roll = (walk ? f * 2 : 0) * 3.1 + hit * 3;
    function bleg(k2, far) { // hind and mid legs brace on the ground, the toothed fore legs press on the ball
      var rt = [bx + H * (-0.08 + k2 * 0.12) - (far ? 2 * u : 0), by + H * 0.1], tp;
      if (k2 === 2) tp = hit > 0.3 ? [bx + H * (0.44 + hit * 0.08) - (far ? u : 0), by + H * 0.04 - (far ? u * 2 : 0), 0] : [ball[0] - R * 0.92 - (far ? u : 0), ball[1] + R * 0.15 - (far ? u * 2 : 0), 0]; // pressed on the ball, thrust out after it on the shove
      else tp = walk ? step(f * 2 + k2 * 0.5 + (far ? 0.5 : 0), bx + H * (k2 ? 0.08 : -0.3) - (far ? 3 * u : 0), H * 0.1, H * 0.06, gy) : [bx + H * (k2 ? 0.08 : -0.3) - (far ? 3 * u : 0), gy, 0];
      var kn = L.jleg(rt, tp, dst(rt, tp) * 1.2 + H * 0.04, H * 0.05, far ? MB : M, 0.5);
      if (k2 === 2) { var mt = mix(kn, tp, 0.5); px(x, mt[0], mt[1] - u, M.hi); px(x, mt[0] + 2 * u, mt[1] - u * 1.5, M.hi); } // teeth on the digging legs
    }
    for (k = 0; k < 3; k++) bleg(k, true);
    blob(x, ball[0], ball[1], R, R, MUD, null, 0); // the mud ball: pebbles, twigs and a grass blade turn with it
    for (k = 0; k < 7; k++) {
      var an = roll + k * 0.9 + (k % 3) * 0.4, rr = R * (0.25 + (k % 3) * 0.25), p0 = [ball[0] + Math.cos(an) * rr, ball[1] + Math.sin(an) * rr];
      if (k % 3 === 0) { px(x, p0[0], p0[1], MUB.dk); px(x, p0[0] + u, p0[1], MUB.dk); px(x, p0[0], p0[1] - u, MUD.hi); }
      else gline(x, p0, [p0[0] + Math.cos(an + (k % 3 === 1 ? 1.2 : -1)) * H * 0.05, p0[1] + Math.sin(an + (k % 3 === 1 ? 1.2 : -1)) * H * 0.05], k % 3 === 1 ? '#8a6a3a' : '#6b8a3a');
    }
    if (L.a > 1 || hit > 0.8) for (k = 0; k < 6; k++) rc(x, ball[0] + R * (0.6 + (k % 3) * 0.25), gy - u * (2 + ((k * 5) % 7)), 2 * u, 2 * u, k % 2 ? '#6b5038' : '#8a6a48'); // splash
    blob(x, bx, by, H * 0.24, H * 0.17, M, null, 0); // elytra
    gline(x, [bx - H * 0.22, by - H * 0.02], [bx + H * 0.14, by - H * 0.1], MB.dk); // the suture between the wing cases
    for (k = 0; k < 5; k++) px(x, bx - H * 0.14 + k * H * 0.05, by - H * 0.13 + Math.abs(k - 2) * u * 0.6, '#c8d0e8'); // gloss streak
    for (k = 0; k < 3; k++) puff(x, bx - H * 0.12 + k * H * 0.11, by + H * 0.04 + (k % 2) * u * 2, u * (1.5 + (k % 2)), '#6b5038', 0); // mud splashes
    blob(x, bx + H * 0.2, by + H * 0.02, H * 0.1, H * 0.085, M, null, 0); // pronotum
    var hd = [bx + H * 0.29, by + H * 0.06]; blob(x, hd[0], hd[1], H * 0.06, H * 0.055, M, null, 0);
    tube(x, [hd[0] + u, hd[1] - H * 0.03], [hd[0] + H * 0.05, hd[1] - H * 0.12], H * 0.04, H * 0.02, M); tube(x, [hd[0] + H * 0.05, hd[1] - H * 0.12], [hd[0] + H * 0.02, hd[1] - H * 0.17], H * 0.02, 1, M); // the scoop horn
    if (!BLINK) px(x, hd[0] + H * 0.02, hd[1] - u, P.eye);
    for (k = 0; k < 3; k++) bleg(k, false);
  }
  // toad: a squat pear of warty clay sloping from a broad head to the rump, a gland ridge behind the bulging golden eye,
  // a wide mouth line, the hind leg folded along the flank (thigh, shin, long foot flat forward) and a straight fore leg;
  // it hops by kicking the hind legs out behind, puffs its throat and lashes its tongue. The leech toad wears fat leeches.
  function toad(x, P, W, H, anim, i, n) {
    var u = H / 20, gy = H + 1, f = i / n, t = f * 6.283, walk = anim === 'walk', a = atkK(anim, i), M = ramp(P.col), MB = ramp(S().shade(P.col, -0.3)), k;
    var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? -a : 0;
    var hop = walk ? Math.max(0, Math.sin(t)) : 0, crouch = walk ? Math.max(0, -Math.sin(t)) * 0.6 : up * 0.5;
    var tx = W * 0.44 + (walk ? step(f + 0.5, 0, H * 0.36, 0, 0, 0.5)[0] : 0) - recoil * 2 * u, ty = gy - H * 0.25 - hop * H * 0.22 + crouch * H * 0.04 + recoil * u;
    var tilt = walk ? -hop * 0.25 : -up * 0.12 + hit * 0.08, tc = Math.cos(tilt), ts = Math.sin(tilt);
    function B(dx, dy) { return [tx + dx * tc - dy * ts, ty + dx * ts + dy * tc]; }
    function bb(dx, dy, rx, ry, MM) { var p = B(dx, dy); blob(x, p[0], p[1], rx, ry, MM, null, 1); }
    function hind(MM, dx) { // kicked out behind on a hop
      var hp = B(-H * 0.2 + dx, H * 0.04), kn = hop ? [hp[0] - H * 0.16, hp[1] + H * 0.14] : B(-H * 0.02 + dx, H * 0.13), hl = hop ? [kn[0] - H * 0.18, kn[1] + H * 0.08] : [hp[0] - H * 0.1, gy - u * 1.5], toe = hop ? [hl[0] - H * 0.14, hl[1] + H * 0.04] : [hl[0] + H * 0.22, gy - u * 0.5];
      tube(x, hp, kn, H * 0.2, H * 0.12, MM); tube(x, kn, hl, H * 0.1, H * 0.07, MM); tube(x, hl, toe, H * 0.07, H * 0.045, MM);
      for (var d = -1; d <= 1; d++) px(x, toe[0] + u * 0.5, toe[1] + d * u * 0.8, MM.li);
    }
    function fore(MM, dx) { var sh = B(H * 0.2 + dx, H * 0.08), el = [sh[0] - H * 0.02, sh[1] + H * 0.09], hd = [sh[0] + H * 0.05, gy - u * 0.5]; tube(x, sh, el, H * 0.09, H * 0.07, MM); tube(x, el, hd, H * 0.07, H * 0.055, MM); for (var d = -1; d <= 1; d++) px(x, hd[0] + d * u * 1.2 + u, hd[1], MM.li); }
    hind(MB, -2 * u); fore(MB, -2 * u); // far legs
    bb(-H * 0.24, H * 0.02, H * 0.2, H * 0.18, M); bb(-H * 0.02, -H * 0.03, H * 0.24, H * 0.21, M); bb(H * 0.2, -H * 0.07, H * 0.2, H * 0.15, M); bb(H * 0.34, -H * 0.04, H * 0.09, H * 0.08, M); // rump, belly, head, snout: one merged pear
    bb(H * 0.06, -H * 0.2, H * 0.11, H * 0.05, M); bb(H * 0.2, -H * 0.21, H * 0.075, H * 0.07, M); // the gland ridge and the eye bump
    for (k = 0; k < 8; k++) { var sp = B(H * (-0.38 + k * 0.075), -H * (0.06 + ((k * 7) % 3) * 0.045)); px(x, sp[0], sp[1], MB.b); px(x, sp[0] + 1, sp[1], MB.b); px(x, sp[0], sp[1] + 1, MB.b); } // small dark spots
    if (up > 0.3 || anim === 'idle' && Math.sin(t * 2) > 0.6) { var sac = up > 0.3 ? up : 0.4, sc = B(H * 0.28, H * 0.1); blob(x, sc[0], sc[1], H * 0.14 * sac + H * 0.04, H * 0.11 * sac + H * 0.03, ramp('#e8c89a')); } // throat sac
    var mo = B(H * 0.42, -H * 0.05), mc = B(H * 0.12, -H * 0.02); for (k = 0; k <= 12; k++) { var mq = k / 12; px(x, mo[0] + (mc[0] - mo[0]) * mq, mo[1] + (mc[1] - mo[1]) * mq + Math.sin(mq * 3.1) * u * 0.6 + (mq > 0.85 ? (mq - 0.85) * 10 * u : 0), MB.dk); } // the wide mouth, turned down at the corner
    var ns = B(H * 0.4, -H * 0.1); px(x, ns[0], ns[1], MB.dk); // nostril
    var ec = B(H * 0.22, -H * 0.23);
    if (BLINK) rc(x, ec[0] - u, ec[1], 3 * u, 1, MB.dk);
    else { for (var ey2 = -1.4 * u; ey2 <= 1.4 * u; ey2++) for (var ex2 = -1.4 * u; ex2 <= 1.4 * u; ex2++) if (ex2 * ex2 + ey2 * ey2 <= 2 * u * u) px(x, ec[0] + ex2, ec[1] + ey2, ey2 > u * 0.5 ? '#c8962e' : '#ffd36b'); rc(x, ec[0] - u, ec[1] - u * 0.2, 2 * u, Math.max(1, u * 0.5), '#141a26'); px(x, ec[0] - u * 0.6, ec[1] - u * 1, '#fff8c8'); } // golden eye, slit pupil
    gline(x, B(H * 0.12, -H * 0.27), B(H * 0.27, -H * 0.29), MB.dk); // the brow over it
    if (P.leech) for (k = 0; k < 3; k++) { // fat leeches feeding on its back, waving their heads
      var lb = B(H * (-0.3 + k * 0.16), -H * (0.17 - Math.abs(k - 1) * 0.02)), sw2 = Math.sin(t * 2 + k * 2) * u * 1.2, LC = ramp('#6a2236');
      for (var j = 0; j < 4; j++) { var lp = [lb[0] - j * H * 0.035, lb[1] - Math.sin(j * 0.9) * H * 0.03 - (j === 3 ? sw2 : 0)]; blob(x, lp[0], lp[1], H * (0.04 - j * 0.005), H * (0.034 - j * 0.004), LC, null, 0); if (j < 3) px(x, lp[0], lp[1] - H * 0.025, '#c8606e'); } // a plump segmented body lying on the back, its head end lifting
    }
    hind(M, 0); fore(M, 0);
    if (hit) { var tg0 = B(H * 0.42, -H * 0.04), len = H * (0.25 + hit * 0.75) * (a > 1 ? 1.1 : 1); tube(x, tg0, [tg0[0] + len, tg0[1] + H * 0.04], H * 0.07, H * 0.05, ramp('#e0607e')); blob(x, tg0[0] + len + H * 0.03, tg0[1] + H * 0.04, H * 0.06, H * 0.05, ramp('#ff9ab8')); } // tongue lash
  }
  function fl(a) { var o = []; for (var k = 0; k < a.length; k++) o.push(a[k][0], a[k][1]); return o; }
  function bez(p0, c1, c2, p3, m) { var o = []; for (var j = 0; j <= m; j++) { var q = j / m, w = 1 - q; o.push([w * w * w * p0[0] + 3 * w * w * q * c1[0] + 3 * w * q * q * c2[0] + q * q * q * p3[0], w * w * w * p0[1] + 3 * w * w * q * c1[1] + 3 * w * q * q * c2[1] + q * q * q * p3[1]]); } return o; }
  // snake head at p turned to angle d (half-height s), built from capsules so it turns with the neck: cranium, tapering
  // snout and a pale lower jaw that gapes by op; lip scales, a slit eye under a brow ridge, fangs when open, a forked
  // tongue flicking when shut; the lamia spreads a cobra hood behind it
  function shead(x, p, d, s, op, M, P, i, hood, kid) {
    var c = Math.cos(d), sn = Math.sin(d), u = s / 2.2, k, JW = ramp(S().shade(P.col, 0.3));
    function R(dx, dy) { return [p[0] + dx * c - dy * sn, p[1] + dx * sn + dy * c]; }
    if (hood) { // a flared hood behind the head: dark rim, pale inner panel, two spectacle marks
      poly(x, fl([R(-s * 0.1, -s * 0.8), R(-s * 1.0, -s * 1.15), R(-s * 1.9, -s * 0.3), R(-s * 2.1, s * 1.2), R(-s * 1.3, s * 2.2), R(-s * 0.3, s * 1.3)]), S().shade(P.col, -0.18));
      poly(x, fl([R(-s * 0.5, -s * 0.45), R(-s * 1.15, -s * 0.65), R(-s * 1.65, s * 0.2), R(-s * 1.6, s * 1.3), R(-s * 0.7, s * 1.2)]), S().shade(P.col, 0.3));
      for (k = 0; k < 2; k++) { var hm = R(-s * (0.95 + k * 0.4), s * (0.05 + k * 0.75)); rc(x, hm[0] - 1, hm[1] - 1, 3, 3, '#141a26'); px(x, hm[0], hm[1], '#ffd36b'); }
    }
    if (kid) for (k = 0; k < 2; k++) poly(x, fl([R(-s * (0.25 + k * 0.38), -s * 0.6), R(-s * (0.02 + k * 0.38), -s * 0.66), R(-s * (0.5 + k * 0.42), -s * (1.08 - k * 0.12))]), S().shade(P.col, 0.35)); // a youngster's horn nubs
    if (op > 0.15) poly(x, fl([R(-s * 0.2, s * 0.2), R(s * 1.5, s * 0.15), R(s * 1.3, s * (0.3 + op * 1.1)), R(-s * 0.1, s * 0.6)]), '#7a1c2c'); // mouth
    tube(x, R(-s * 0.45, s * 0.4), R(s * 1.3, s * (0.32 + op * 1.1)), s * 0.8, s * 0.45, JW); // lower jaw
    tube(x, R(-s * 0.55, -s * 0.12), R(s * 0.55, -s * 0.08), s * 1.5, s * 1.3, M); // cranium
    tube(x, R(s * 0.45, -s * 0.08), R(s * 1.55, s * 0.05), s * 1.2, s * 0.72, M); // snout
    for (k = 0; k < 4; k++) { var ls = R(s * (0.05 + k * 0.38), s * 0.42); px(x, ls[0], ls[1], JW.li); } // lip scales
    if (op > 0.3) for (k = 0; k < 2; k++) { var fx = s * (1.25 - k * 0.4); poly(x, fl([R(fx - u * 0.6, s * 0.3), R(fx + u * 0.6, s * 0.3), R(fx + u * 0.2, s * (0.35 + 0.55 * op))]), '#f4f7fa'); } // fangs
    else if (i % 4 < 2) { var t0 = R(s * 1.5, s * 0.3), t1 = R(s * 2.2, s * 0.32); tube(x, t0, t1, 1, 1, ramp('#c4323a')); px(x, t1[0] + u * 0.6, t1[1] - u * 0.5, '#c4323a'); px(x, t1[0] + u * 0.6, t1[1] + u * 0.6, '#c4323a'); } // tongue
    if (!kid) poly(x, fl([R(-s * 0.1, -s * 0.72), R(s * 0.85, -s * 0.62), R(s * 0.55, -s * 0.42), R(s * 0.05, -s * 0.5)]), S().shade(P.col, -0.3)); // brow ridge
    var e = R(s * 0.4, -s * 0.28), es = Math.max(2, Math.round(s * (kid ? 0.72 : 0.5)));
    if (BLINK) rc(x, e[0] - es / 2, e[1], es + 1, 1, '#141a26'); else if (kid) { rc(x, e[0] - es / 2, e[1] - es / 2, es, es, P.eye === '#ef5a45' ? '#ffd36b' : P.eye); rc(x, e[0], e[1] - es / 2 + 1, Math.max(1, es / 2), Math.max(1, es - 1), '#141a26'); px(x, e[0] - es / 2, e[1] - es / 2, '#ffffff'); } else { rc(x, e[0] - es / 2, e[1] - es / 2, es, es, P.eye === '#ef5a45' ? '#ffd36b' : P.eye); rc(x, e[0], e[1] - es / 2, 1, es, '#141a26'); if (es > 2) px(x, e[0] - es / 2, e[1] - es / 2, '#fff0a8'); }
    var ns = R(s * 1.38, -s * 0.18); px(x, ns[0], ns[1], '#141a26');
  }
  // speed lines streaming behind something that lunged on its impact frame
  function speed(x, X, Y, len, gap) { for (var k = -1; k <= 1; k++) rc(x, X - len * (1 + Math.abs(k) * 0.3), Y + k * gap, len * (1 - Math.abs(k) * 0.35), 1, k ? '#d6dee7' : '#f4f7fa'); }
  // giant worm: ringed segments bursting out of a mound in an arch, a blunt head whose lip petals peel back off a maw
  // ringed with teeth; it rears back, then arches high and slams its maw down on whatever is in front
  function worm(x, P, W, H, anim, i, n) {
    var u = H / 20, gy = H + 1, f = i / n, t = f * 6.283, walk = anim === 'walk', a = atkK(anim, i), M = ramp(P.col), M2 = ramp(S().shade(P.col, -0.1)), k;
    var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? -a : 0, sw = Math.sin(t * (walk ? 2 : 1)) * u;
    SEP = true;
    var bx = W * 0.3 + (walk ? Math.sin(t) * u : 0), R = H * 0.17, N = 9, rings = [];
    var hd = [bx + H * (0.45 - up * 0.25 + hit * 0.5) - recoil * H * 0.1 + sw, gy - H * (0.72 + up * 0.26 - hit * 0.5 - recoil * 0.06)];
    var p0 = [bx - H * 0.05, gy + R * 0.6], c = [bx + H * (-0.1 - up * 0.15 + hit * 0.4), gy - H * (0.85 - up * 0.1 + hit * 0.35)];
    for (k = 0; k <= N; k++) { var q = k / N, w = 1 - q; rings.push([w * w * p0[0] + 2 * w * q * c[0] + q * q * hd[0], w * w * p0[1] + 2 * w * q * c[1] + q * q * hd[1]]); }
    for (k = 0; k < N; k++) { var r0 = rings[k], r1 = rings[k + 1], dx = r1[0] - r0[0], dy = r1[1] - r0[1]; box(x, [(r0[0] + r1[0]) / 2, (r0[1] + r1[1]) / 2], Math.sqrt(dx * dx + dy * dy) * 0.62, R * (1 - k * 0.025), Math.atan2(dy, dx), k % 2 ? M : M2, 0); } // ring segments
    var d = Math.atan2(hd[1] - rings[N - 1][1], hd[0] - rings[N - 1][0]), cs = Math.cos(d), sn = Math.sin(d), op = up ? 0.2 + up * 0.5 : hit ? 1 : recoil ? 0.6 : 0.12 + Math.sin(t) * 0.06;
    function Rr(a2, b2) { return [hd[0] + a2 * cs - b2 * sn, hd[1] + a2 * sn + b2 * cs]; }
    box(x, hd, R * 0.5, R * 0.95, d, M, 0); // the head ring
    var ma = R * 0.24, mb = R * (0.15 + 0.6 * op), mc = Rr(R * 0.5, 0);
    blob(x, mc[0], mc[1], Math.sqrt(ma * ma * cs * cs + mb * mb * sn * sn), Math.sqrt(ma * ma * sn * sn + mb * mb * cs * cs), ramp('#2e0b14')); // maw
    if (op > 0.3) for (k = 0; k < 10; k++) { var ta = k / 10 * 6.283, tp = Rr(R * 0.5 + Math.cos(ta) * ma * 0.6, Math.sin(ta) * mb * 0.8); px(x, tp[0], tp[1], k % 2 ? '#f4f7fa' : '#d6dee7'); } // a ring of teeth
    for (var sd = -1; sd <= 1; sd += 2) { // lip petals: a blunt cone shut, peeled back open with the raw flesh inside showing
      var pb = Rr(R * 0.3, sd * R * 0.98), pi = Rr(R * 0.3, sd * R * 0.22), pt = Rr(R * (1.3 - op * 0.55), sd * R * (0.14 + op * 1.3));
      poly(x, fl([pb, pi, pt]), S().shade(P.col, sd < 0 ? -0.05 : -0.22));
      if (op > 0.3) poly(x, fl([pi, mix(pi, pb, 0.3), mix(pi, pt, 0.85)]), '#c4626e');
    }
    var mud = ramp(/데저트|샌드|사막/.test(P.name || '') ? '#d8ae88' : '#7d5442');
    poly(x, [bx - H * 0.38, gy + 1, bx - H * 0.2, gy - H * 0.12, bx + H * 0.02, gy - H * 0.16, bx + H * 0.22, gy - H * 0.08, bx + H * 0.34, gy + 1], mud.b); // the burrow's mound
    for (k = 0; k < 5; k++) px(x, bx - H * 0.3 + k * H * 0.13, gy - H * (0.04 + (k % 2) * 0.05), k % 2 ? mud.li : mud.dk);
    if (a > 1) dust(x, hd[0] + R * 0.5, gy - 1, 7, u, mud.b);
  }
  // leech: a ringed, glistening body anchored by its rear sucker; the front third rears up and sways, searching, then
  // lunges down to latch with the toothed front sucker; it travels like an inchworm, arching up and stretching out
  function leech(x, P, W, H, anim, i, n) {
    var u = H / 20, gy = H + 1, f = i / n, t = f * 6.283, walk = anim === 'walk', a = atkK(anim, i), M = ramp(P.col), k;
    var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? -a : 0;
    var cb = walk ? 0.5 + 0.5 * Math.sin(t) : 0, L = H * (1.0 - cb * 0.35 - up * 0.12 + hit * 0.35), R = H * 0.14 * (1 + cb * 0.2), rear = walk ? 0.3 + 0.7 * cb : 1;
    var x0 = W * 0.5 - H * 0.6 + (walk ? (1 - cb) * H * 0.2 : 0) - recoil * 2 * u, lift = walk ? H * 0.08 : H * (0.3 + up * 0.14 - hit * 0.3 + recoil * 0.05), pts = [];
    for (k = 0; k <= 8; k++) { var q = k / 8, fq = Math.max(0, (q - 0.5) / 0.5); pts.push([x0 + q * L - fq * fq * up * H * 0.15, gy - R * 0.85 - Math.sin(q * 3.14) * cb * H * 0.3 - fq * fq * lift * rear + Math.sin(t + q * 3) * u * 1.2 * fq]); }
    G.tex[matId(M)] = 5;
    for (k = 0; k < 8; k++) tube(x, pts[k], pts[k + 1], R * 2 * (0.7 + 0.3 * Math.sin((k + 0.5) / 8 * 3.14)), R * 2 * (0.7 + 0.3 * Math.sin((k + 1.5) / 8 * 3.14)), M);
    for (k = 1; k < 8; k++) { var p = pts[k]; if (k % 2) { px(x, p[0], p[1] - R * 0.55, M.hi); px(x, p[0] + 1, p[1] - R * 0.55, M.hi); } else rc(x, p[0] - 1, p[1] - R * 0.2, 2, 2, '#e8b04a'); } // wet glints and a row of spots along the back
    var fr = pts[8], d = Math.atan2(fr[1] - pts[7][1], fr[0] - pts[7][0]), cs = Math.cos(d), sn = Math.sin(d), op = up ? 0.3 + up * 0.5 : hit ? 1 : 0.25;
    function F(a2, b2) { return [fr[0] + a2 * cs - b2 * sn, fr[1] + a2 * sn + b2 * cs]; }
    var sc = F(R * 0.45, 0); blob(x, sc[0], sc[1], R * 0.62, R * 0.62, ramp(S().shade(P.col, 0.2)), null, 0); // front sucker, a paler rim
    var mo = F(R * 0.8, 0), mr = R * (0.2 + 0.45 * op); blob(x, mo[0], mo[1], Math.max(1, R * 0.22), mr, ramp('#2e0b14')); // its mouth, a toothed slit that opens to a ring
    for (k = 0; k < 4; k++) px(x, mo[0], mo[1] - mr * 0.7 + k * mr * 0.47, '#f4f7fa');
    blob(x, pts[0][0] - R * 0.2, pts[0][1] + R * 0.25, R * 0.7, R * 0.6, M, null, 0); // rear sucker
    if (!BLINK) for (k = 0; k < 3; k++) { var ey = F(R * 0.2 - k * R * 0.3, -R * (0.62 - k * 0.04)); px(x, ey[0], ey[1], P.eye); } // a row of eye spots
  }
  // ---------------- serpents: per-species builds ----------------
  function sbody(x, pts, rf, M, bel) { for (var j = 0; j < pts.length - 1; j++) tube(x, pts[j], pts[j + 1], rf(j / (pts.length - 1)) * 2, rf((j + 1) / (pts.length - 1)) * 2, M, bel); }
  function sloop(cx, cy, rx, ry, a0, a1, m) { var o = []; for (var j = 0; j <= m; j++) { var an = a0 + (a1 - a0) * j / m; o.push([cx + Math.cos(an) * rx, cy - Math.sin(an) * ry]); } return o; }
  // the swamp python: heavy coils piled one on another (the far side of each in shadow), black-edged brown saddles down
  // its back, and the neck rising out of the top coil in an S under a broad head; it strikes out of the pile and recoils
  function python(x, P, W, H, anim, i, n) {
    var u = H / 20, gy = H + 1, f = i / n, t = f * 6.283, walk = anim === 'walk', a = atkK(anim, i), k, seg;
    var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? -a : 0;
    var M = ramp(P.col), MT = ramp(S().shade(P.col, 0.08)), MB = ramp(S().shade(P.col, -0.2)), bel = S().shade(P.col, 0.4);
    G.tex[matId(M)] = 2; G.tex[matId(MT)] = 2; G.tex[matId(MB)] = 2; G.tex[matId(ramp(bel))] = 5;
    var R1 = H * 0.13, cx = W * 0.34 - recoil * 2 * u + (walk ? Math.sin(t * 2) * u : 0), br = Math.sin(t) * u * 0.4;
    function cr() { return R1; }
    function saddles(pts, r, o) { for (var j = 1 + o; j < pts.length - 1; j += 3) { sband(x, pts, j, r, '#1a1610', 5, -1); sband(x, pts, j, r * 0.8, '#4a321e', 3, -1); } }
    sbody(x, [[cx - H * 0.6, gy - R1 * 0.35], [cx - H * 0.48, gy - R1 * 0.5], [cx - H * 0.34, gy - R1 * 0.85]], function (q) { return R1 * (0.3 + q * 0.6); }, M, bel); // the tail tip trailing out from under the pile
    var B0 = gy - R1 * 0.95, B1 = gy - R1 * 2.2 + br, RX0 = H * 0.36, RX1 = H * 0.26, RY = H * 0.05;
    sbody(x, sloop(cx, B0, RX0, RY, 3.0, 0.15, 10), cr, MB, bel); sbody(x, sloop(cx, B1, RX1, RY, 3.0, 0.15, 10), cr, MB, bel); // far sides, run left to right so the belly stays underneath
    seg = sloop(cx, B1, RX1, RY, 3.0, 6.28, 12); sbody(x, seg, cr, MT, bel); saddles(seg, R1, 0);
    seg = sloop(cx, B0, RX0, RY, 3.0, 6.28, 12); sbody(x, seg, cr, M, bel); saddles(seg, R1, 1);
    var base = [cx + RX1 * 0.9, B1 - H * 0.02], hd = [cx + H * (0.44 - up * 0.14 + hit * 0.55), gy - H * (0.76 + up * 0.06 - hit * 0.3) + Math.sin(t) * u * 0.6];
    var nk = bez(base, [base[0] + H * 0.14, base[1] - H * 0.12], [hd[0] - H * (0.32 + up * 0.16 - hit * 0.22), hd[1] + H * (0.16 + up * 0.1)], hd, 10);
    sbody(x, nk, function (q) { return R1 * (0.95 - q * 0.42); }, MT, bel); saddles(nk, R1 * 0.75, 0);
    shead(x, hd, -0.05 - up * 0.25 + hit * 0.18 - recoil * 0.35, H * 0.16, hit > 0.2 ? hit : up > 0.6 ? 0.3 : recoil > 0.3 ? 0.5 : 0, MT, P, i, false);
    if (a > 1) speed(x, hd[0] - H * 0.08, hd[1], H * 0.3, H * 0.07);
  }
  // the waterfall sky serpent: it swims through the air in a travelling S, pale bands on deep blue, a ribbon fin along its
  // back and a paddle tail, shedding droplets as it goes
  function skysnake(x, P, W, H, anim, i, n) {
    var u = H / 20, gy = H + 1, f = i / n, t = f * 6.283, walk = anim === 'walk', a = atkK(anim, i), M = ramp(P.col), bel = S().shade(P.col, 0.45), k;
    var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? -a : 0;
    G.tex[matId(M)] = 2; G.tex[matId(ramp(bel))] = 5;
    var R1 = H * 0.085, x0 = W * 0.1, x1 = W * 0.6 - up * H * 0.1 + hit * H * 0.12 - recoil * H * 0.06, cy = gy - H * 0.5 + Math.sin(t) * u * 1.2, ph = t * (walk ? 2 : 1), pts = [];
    for (k = 0; k <= 16; k++) { var q = k / 16; pts.push([x0 + (x1 - x0) * q, cy + Math.sin(q * 7 - ph) * H * 0.11 * (1 - q * 0.6) - q * up * H * 0.1]); }
    var hd = [x1 + H * (0.13 + hit * 0.35), pts[16][1] - H * 0.05 - up * H * 0.08]; pts.push(hd);
    function rf(q) { return R1 * (q < 0.2 ? 0.35 + q / 0.2 * 0.65 : 1 - (q - 0.2) * 0.3); }
    var FC = ['#24508c', '#3f80c8', '#8ccaf2'];
    for (k = 2; k < 15; k++) { var pa = pts[k], pb = pts[k + 1], ra = rf(k / 17), rb = rf((k + 1) / 17), h1 = H * 0.1 * (1 + Math.sin(k * 1.3 - ph) * 0.3); fpoly(x, [pa[0], pa[1] - ra * 0.5, pb[0], pb[1] - rb * 0.5, pb[0] - u, pb[1] - rb - h1, pa[0] - u, pa[1] - ra - h1 * 0.85], FC); if (k % 2) gline(x, [pa[0], pa[1] - ra], [pa[0] - u, pa[1] - ra - h1 * 0.8], '#24508c'); } // the ribbon fin, fluttering, with its rays
    var p0 = pts[0]; fpoly(x, [p0[0] + u, p0[1] - u, p0[0] - H * 0.06, p0[1] - H * 0.15, p0[0] - H * 0.13, p0[1] - H * 0.02, p0[0] - H * 0.06, p0[1] + H * 0.13, p0[0] + u, p0[1] + u], FC); // the paddle tail
    sbody(x, pts, rf, M, bel);
    for (k = 2; k < 16; k += 2) sband(x, pts, k, rf(k / 17), '#d8ecff', 2); // pale bands, a sea krait's
    for (k = 0; k < 4; k++) { var dp = (f * 2 + k / 4) % 1, d0 = pts[3 + k * 3]; px(x, d0[0] - dp * u * 2, d0[1] + R1 + dp * H * 0.32, '#bfe8f8'); px(x, d0[0] - dp * u * 2, d0[1] + R1 + dp * H * 0.32 + 1, '#7ab8e0'); } // droplets falling off it
    var ca = -0.05 - up * 0.25 + hit * 0.18; fpoly(x, [hd[0] - H * 0.04, hd[1] - H * 0.07, hd[0] - H * 0.17, hd[1] - H * 0.17, hd[0] - H * 0.13, hd[1] - H * 0.04], FC); // a fin crest behind the head
    shead(x, hd, ca - recoil * 0.35, H * 0.11, hit > 0.2 ? hit : up > 0.6 ? 0.3 : recoil > 0.3 ? 0.5 : 0, M, P, i, false);
    if (a > 1) speed(x, hd[0] - H * 0.08, hd[1], H * 0.3, H * 0.07);
  }
  // the lamia of the ruins: a woman to the waist on a purple serpent tail — long dark hair down her back, a gold circlet
  // and girdle, a dark wrap over the chest, slit eyes that glow; she holds a spear and thrusts it, the far hand clawed
  function lamia(x, P, W, H, anim, i, n) {
    var u = H / 20, gy = H + 1, f = i / n, t = f * 6.283, walk = anim === 'walk', a = atkK(anim, i), M = ramp(P.col), bel = S().shade(P.col, 0.38), k;
    var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? -a : 0;
    var skc = P.skin || '#dcb0a0', SKN = ramp(skc), SKF = ramp(S().shade(skc, -0.22)), HR = ramp('#2a1838'), GD = ramp('#d8a840'), WD = ramp('#6b4a2e'), TOP = ramp('#3e2258');
    G.tex[matId(M)] = 2; G.tex[matId(ramp(bel))] = 5;
    var R1 = H * 0.11, x0 = W * 0.06, wx = W * 0.4 - recoil * 2 * u + hit * H * 0.06 - up * H * 0.05, gp = [];
    for (k = 0; k <= 10; k++) { var q = k / 10, cl = Math.max(0, (0.3 - q) / 0.3); gp.push([x0 + (wx - H * 0.16 - x0) * q + cl * cl * H * 0.06, gy - R1 * (0.35 + 0.65 * Math.min(1, q * 1.6)) - Math.max(0, Math.sin(q * 9 + (walk ? t * 2 : t))) * u * (walk ? 1.4 : 0.5) * q - cl * cl * H * 0.16]); }
    var wp = [wx, gy - H * 0.38 + Math.sin(t) * u * 0.5], rise = bez(gp[10], [gp[10][0] + H * 0.16, gy - R1], [wp[0] + H * 0.02, wp[1] + H * 0.16], wp, 6);
    var lean = -up * 0.25 + hit * 0.3 - recoil * 0.3, TL = H * 0.26, ch = [wp[0] + Math.sin(lean) * TL, wp[1] - Math.cos(lean) * TL], hd = [ch[0] + Math.sin(lean) * H * 0.13 + u * 0.4, ch[1] - Math.cos(lean) * H * 0.13 - H * 0.01];
    var hs = Math.sin(t * 2) * u; // her hair falls down her back behind everything, swaying
    poly(x, fl([[hd[0] + H * 0.03, hd[1] - H * 0.085], [hd[0] - H * 0.09, hd[1] - H * 0.06], [ch[0] - H * 0.14 + hs, ch[1] + H * 0.1], [wp[0] - H * 0.11 + hs * 1.5, wp[1] - H * 0.01], [wp[0] - H * 0.03 + hs, wp[1] - H * 0.06], [ch[0] - H * 0.02, ch[1] + H * 0.03], [hd[0] - H * 0.02, hd[1] + H * 0.06]]), HR.b);
    var fsh = [ch[0] - u * 1.2, ch[1] + u], fh = up || hit ? [ch[0] + H * 0.05, ch[1] - H * 0.16] : [ch[0] + H * 0.13 + Math.sin(t) * u, ch[1] - H * 0.05], fe = ik(fsh, fh, H * 0.11, H * 0.11, 1); // the far arm, raised in a claw
    tube(x, fsh, fe, H * 0.05, H * 0.042, SKF); tube(x, fe, fh, H * 0.042, H * 0.036, SKF);
    for (k = 0; k < 3; k++) gline(x, fh, [fh[0] + H * 0.035 + k * u * 0.5, fh[1] - H * (0.04 - k * 0.018)], '#2a1a24');
    sbody(x, gp.concat(rise.slice(1)), function (q) { return R1 * (q < 0.5 ? 0.3 + 0.7 * Math.sqrt(q / 0.5) : 1 - (q - 0.5) * 0.25); }, M, bel);
    tube(x, wp, ch, H * 0.13, H * 0.17, SKN); // torso
    var tc = mix(wp, ch, 0.62); poly(x, fl([[ch[0] - H * 0.09, ch[1] + H * 0.025], [ch[0] + H * 0.09, ch[1] + H * 0.02], [tc[0] + H * 0.075, tc[1]], [tc[0] - H * 0.07, tc[1] + H * 0.005]]), TOP.b); // a dark wrap over the chest
    gline(x, [ch[0] - H * 0.085, ch[1] + H * 0.025], [ch[0] + H * 0.085, ch[1] + H * 0.02], GD.li);
    rc(x, wp[0] - H * 0.07, wp[1] - u * 0.3, H * 0.14, Math.max(1, u * 0.6), GD.b); for (k = 0; k < 4; k++) px(x, wp[0] - H * 0.05 + k * H * 0.033, wp[1] + u * 0.8, M.li); // a gold girdle where skin turns to scale
    tube(x, [ch[0] + u * 0.3, ch[1]], [hd[0] - u * 0.5, hd[1] + H * 0.05], H * 0.05, H * 0.045, SKN); // neck
    blob(x, hd[0], hd[1], H * 0.075, H * 0.085, SKN, null, 0); // head
    poly(x, fl([[hd[0] + H * 0.075, hd[1] - H * 0.035], [hd[0] + H * 0.035, hd[1] - H * 0.095], [hd[0] - H * 0.06, hd[1] - H * 0.085], [hd[0] - H * 0.09, hd[1] + H * 0.01], [hd[0] - H * 0.045, hd[1] + H * 0.07], [hd[0] - H * 0.01, hd[1] - H * 0.015], [hd[0] + H * 0.045, hd[1] - H * 0.035]]), HR.li); // the hair over her crown and behind the ear, a fringe on the brow
    gline(x, [hd[0] - H * 0.055, hd[1] - H * 0.065], [hd[0] + H * 0.06, hd[1] - H * 0.06], GD.li); px(x, hd[0] + H * 0.035, hd[1] - H * 0.063, '#ff6f9a'); // a gold circlet with a jewel
    if (BLINK) gline(x, [hd[0] + H * 0.02, hd[1] - H * 0.005], [hd[0] + H * 0.05, hd[1] - H * 0.005], '#4a2030'); else { rc(x, hd[0] + H * 0.02, hd[1] - H * 0.015, Math.max(2, u * 0.9), Math.max(1, u * 0.5), P.eye); px(x, hd[0] + H * 0.034, hd[1] - H * 0.012, '#141a26'); } // a slit-pupilled glowing eye
    gline(x, [hd[0] + H * 0.015, hd[1] - H * 0.03], [hd[0] + H * 0.055, hd[1] - H * 0.035], '#4a2030'); px(x, hd[0] + H * 0.058, hd[1] + H * 0.04, '#8a2a3a'); // brow, mouth
    var nsh = [ch[0] + u * 0.6, ch[1] + u * 1.5], hand = up ? [ch[0] - H * 0.04, ch[1] + H * 0.1] : hit ? [ch[0] + H * (0.12 + hit * 0.14), ch[1] + H * 0.05] : [ch[0] + H * 0.12, ch[1] + H * 0.13], sd = up ? -0.08 : hit ? 0.02 : -1.05 + Math.sin(t) * 0.04;
    var s0 = [hand[0] - Math.cos(sd) * H * 0.3, hand[1] - Math.sin(sd) * H * 0.3], s1 = [hand[0] + Math.cos(sd) * H * 0.42, hand[1] + Math.sin(sd) * H * 0.42];
    tube(x, s0, s1, H * 0.032, H * 0.028, WD); // the spear: upright at rest, drawn back level on the wind-up, thrust on the strike
    poly(x, fl([[s1[0] - Math.sin(sd) * H * 0.03, s1[1] + Math.cos(sd) * H * 0.03], [s1[0] + Math.cos(sd) * H * 0.13, s1[1] + Math.sin(sd) * H * 0.13], [s1[0] + Math.sin(sd) * H * 0.03, s1[1] - Math.cos(sd) * H * 0.03]]), GD.li);
    var ne = ik(nsh, hand, H * 0.12, H * 0.12, 1); tube(x, nsh, ne, H * 0.055, H * 0.05, SKN); tube(x, ne, hand, H * 0.05, H * 0.045, SKN); blob(x, hand[0], hand[1], H * 0.032, H * 0.032, SKN, null, 0);
    if (a > 1) speed(x, s1[0] - H * 0.1, s1[1], H * 0.3, H * 0.06);
  }
  // the many-headed venom snake: a legless coil from which five necks fan out, each head beading venom on its fangs;
  // thin gold bands on dark green; the strike ripples across the heads
  function manyhead(x, P, W, H, anim, i, n) {
    var u = H / 20, gy = H + 1, f = i / n, t = f * 6.283, walk = anim === 'walk', a = atkK(anim, i), M = ramp(P.col), M2 = ramp(S().shade(P.col, -0.12)), bel = S().shade(P.col, 0.4), k;
    var up = anim === 'atk' && a < 0 ? -a : 0, recoil = anim === 'hurt' ? -a : 0;
    G.tex[matId(M)] = 2; G.tex[matId(M2)] = 2; G.tex[matId(ramp(bel))] = 5;
    var R1 = H * 0.12, cx = W * 0.3 - recoil * 2 * u + (walk ? Math.sin(t * 2) * u : 0), cy = gy - R1 * 0.95, seg;
    function cr() { return R1; }
    function bands(pts, r, o) { for (var j = 1 + o; j < pts.length - 1; j += 2) sband(x, pts, j, r, '#d0b440', 1); }
    sbody(x, [[cx - H * 0.56, gy - R1 * 0.35], [cx - H * 0.44, gy - R1 * 0.5], [cx - H * 0.32, gy - R1 * 0.85]], function (q) { return R1 * (0.3 + q * 0.6); }, M, bel);
    sbody(x, sloop(cx, cy, H * 0.33, H * 0.055, 3.0, 0.15, 10), cr, M2, bel); // the coil's far side
    var OFF = [[-0.24, 0.62, -0.5], [-0.04, 0.88, -0.3], [0.18, 0.96, -0.15], [0.4, 0.78, 0], [0.58, 0.52, 0.1]];
    for (var h = 0; h < 5; h++) { // back necks first
      var hk = anim === 'atk' && i >= 4 ? Math.max(0, 1 - Math.abs(i - 4 - (4 - h) * 0.6) * 0.5) : 0, uh = anim === 'atk' && i < 4 ? up : 0, of = OFF[h], sw = Math.sin(t + h * 1.7) * u * 1.4;
      var base = [cx + H * (-0.14 + h * 0.08), cy - R1 * 0.5], hd = [base[0] + H * (of[0] - uh * 0.1 + hk * 0.3) + sw, gy - H * (of[1] - hk * 0.2 + uh * 0.04)];
      var nk = bez(base, [base[0] + H * 0.02, base[1] - H * 0.16], [hd[0] - H * (0.14 + uh * 0.1), hd[1] + H * 0.14], hd, 7), MM = h % 2 ? M2 : M;
      sbody(x, nk, function (q) { return R1 * (0.55 - q * 0.22); }, MM, bel); bands(nk, R1 * 0.45, 1);
      shead(x, hd, of[2] - uh * 0.25 + hk * (0.2 - of[2]) + Math.sin(t + h) * 0.08, H * 0.085, hk > 0.2 ? hk : uh > 0.6 ? 0.35 : 0.1, MM, P, i + h, false);
      var dr = (f * 2 + h * 0.37) % 1, dk = [hd[0] + Math.cos(of[2]) * H * 0.1, hd[1] + Math.sin(of[2]) * H * 0.1 + H * 0.05]; px(x, dk[0], dk[1] + dr * H * 0.14, '#9be05a'); px(x, dk[0], dk[1] + dr * H * 0.14 + 1, '#5fa83a'); // venom dripping off the fangs
    }
    seg = sloop(cx, cy, H * 0.33, H * 0.055, 3.0, 6.28, 12); sbody(x, seg, cr, M, bel); bands(seg, R1, 0); // the coil's front over the neck roots
  }
  // the arch a burrowing worm rises along, from under its mound up through c to the head (a quadratic)
  function warch(p0, c, hd, N) { var o = []; for (var k = 0; k <= N; k++) { var q = k / N, w = 1 - q; o.push([w * w * p0[0] + 2 * w * q * c[0] + q * q * hd[0], w * w * p0[1] + 2 * w * q * c[1] + q * q * hd[1]]); } return o; }
  // the heap a worm bursts from, dotted with clods
  function mound(x, bx, gy, H, w, h, C) { poly(x, [bx - w, gy + 1, bx - w * 0.55, gy - h * 0.75, bx - w * 0.05, gy - h, bx + w * 0.55, gy - h * 0.55, bx + w * 0.9, gy + 1], C.b); for (var k = 0; k < 6; k++) px(x, bx - w * 0.75 + k * w * 0.3, gy - h * (0.15 + (k % 3) * 0.2), k % 2 ? C.li : C.dk); }
  // a band of colour across a body chain at point j (radius r), w pixels wide along it: the dorsal half only (half -1),
  // the belly half (1), or right across
  function sband(x, pts, j, r, col, w, half) {
    var a = pts[Math.max(0, j - 1)], b = pts[Math.min(pts.length - 1, j + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.sqrt(dx * dx + dy * dy) || 1, tx = dx / l, ty = dy / l, nx = -ty * r, ny = tx * r, p = pts[j], w2 = w || 1;
    var s0 = half ? (half < 0 ? -0.95 : 0.05) : -0.9, s1 = half ? (half < 0 ? -0.05 : 0.95) : 0.9;
    for (var o = 0; o < w2; o++) { var ox = p[0] + tx * (o - (w2 - 1) / 2), oy = p[1] + ty * (o - (w2 - 1) / 2); gline(x, [ox + nx * s0, oy + ny * s0], [ox + nx * s1, oy + ny * s1], col); }
  }
  // the farm scissor worm: a soft pink earthworm arching out of tilled soil, ringed, with a pale saddle band and bristles,
  // and a pair of steel shear blades for jaws that gape on the wind-up and snip shut on the strike
  function scissorworm(x, P, W, H, anim, i, n) {
    var u = H / 20, gy = H + 1, f = i / n, t = f * 6.283, walk = anim === 'walk', a = atkK(anim, i), M = ramp(P.col), bel = S().shade(P.col, 0.22), k;
    var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? -a : 0, sw = Math.sin(t * (walk ? 2 : 1)) * u;
    G.tex[matId(M)] = 5;
    var bx = W * 0.3 + (walk ? Math.sin(t) * u : 0), R = H * 0.1;
    var hd = [bx + H * (0.4 - up * 0.2 + hit * 0.42) - recoil * H * 0.1 + sw, gy - H * (0.62 + up * 0.18 - hit * 0.38 - recoil * 0.05)];
    var pts = warch([bx - H * 0.04, gy + R * 0.5], [bx + H * (-0.14 - up * 0.1 + hit * 0.34), gy - H * (0.78 - up * 0.04 + hit * 0.3)], hd, 10);
    sbody(x, pts, function (q) { return R * (1 - q * 0.22); }, M, bel);
    tube(x, pts[6], pts[7], R * 2.1, R * 2.0, ramp(S().shade(P.col, 0.16))); // the saddle band
    for (k = 2; k < 10; k++) { var sp0 = pts[k], sr = R * (1 - k / 10 * 0.22); px(x, sp0[0] - sr * 0.95, sp0[1] + u * 0.5, '#5a2a2a'); px(x, sp0[0] + sr * 0.9, sp0[1] - u * 0.5, '#5a2a2a'); } // bristles
    var d = Math.atan2(hd[1] - pts[9][1], hd[0] - pts[9][0]), cs = Math.cos(d), sn = Math.sin(d), op = up ? 0.4 + up * 0.5 : hit > 0.3 ? 0 : recoil ? 0.5 : 0.32 + Math.sin(t) * 0.08;
    function F(a2, b2) { return [hd[0] + a2 * cs - b2 * sn, hd[1] + a2 * sn + b2 * cs]; }
    var pv = F(R * 0.7, 0), BL = H * 0.26, ST = ramp('#b8c2cc');
    for (var s = -1; s <= 1; s += 2) { // two blades on one rivet, each a long sliver with a dark back edge and a bright edge
      var ba = d + s * (op * 0.7 - (hit > 0.3 ? 0.08 : 0)), bc = Math.cos(ba), bs = Math.sin(ba), nx = -bs * s, ny = bc * s, tp = [pv[0] + bc * BL, pv[1] + bs * BL];
      poly(x, [pv[0] - bc * u * 1.5 + nx * u * 2.2, pv[1] - bs * u * 1.5 + ny * u * 2.2, tp[0], tp[1], pv[0] + bc * BL * 0.55 - nx * u * 1.1, pv[1] + bs * BL * 0.55 - ny * u * 1.1, pv[0] - nx * u * 1.3, pv[1] - ny * u * 1.3], s < 0 ? ST.b : ST.li);
      gline(x, [pv[0] + bc * u * 2 - nx * u * 0.4, pv[1] + bs * u * 2 - ny * u * 0.4], [tp[0] - bc * u, tp[1] - bs * u], '#eef4f8');
    }
    blob(x, hd[0], hd[1], R * 1.0, R * 0.9, M, null, 0); // the blunt head over the blade roots
    rc(x, pv[0] - u * 0.7, pv[1] - u * 0.7, 1.5 * u, 1.5 * u, '#5a6470'); px(x, pv[0], pv[1], '#eef4f8'); // the rivet
    if (hit > 0.3 && hit < 1) for (k = 0; k < 4; k++) { var sa = k * 1.57 + 0.4, tq = F(R * 0.7 + BL * 0.75, 0); px(x, tq[0] + Math.cos(sa) * u * 2, tq[1] + Math.sin(sa) * u * 2, '#fff6c8'); } // the snip
    var SO = ramp('#5a3a28'); mound(x, bx, gy, H, H * 0.34, H * 0.15, SO);
    var lf = [bx + H * 0.18, gy - H * 0.08]; fpoly(x, [lf[0], lf[1], lf[0] + H * 0.07, lf[1] - H * 0.07, lf[0] + H * 0.02, lf[1] - H * 0.02], ['#3f7a2a', '#5fa83a', '#8ad04a']); fpoly(x, [lf[0], lf[1], lf[0] - H * 0.05, lf[1] - H * 0.08, lf[0] - H * 0.01, lf[1] - H * 0.02], ['#3f7a2a', '#5fa83a', '#8ad04a']); gline(x, lf, [lf[0], lf[1] + H * 0.04], '#3f7a2a'); // a seedling on the furrow
    if (a > 1) dust(x, hd[0] + R, gy - 1, 6, u, SO.b);
  }
  // the desert worm: a sand-coloured giant in overlapping armour rings, the head a round lamprey maw — three lip flaps
  // that peel back off rings of hooked teeth — with sand pouring off its rings back into the dune it rose from
  function sandworm(x, P, W, H, anim, i, n) {
    var u = H / 20, gy = H + 1, f = i / n, t = f * 6.283, walk = anim === 'walk', a = atkK(anim, i), M = ramp(P.col), M2 = ramp(S().shade(P.col, -0.14)), k;
    var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? -a : 0, sw = Math.sin(t * (walk ? 2 : 1)) * u;
    SEP = true;
    var bx = W * 0.3 + (walk ? Math.sin(t) * u : 0), R = H * 0.19, N = 8;
    var hd = [bx + H * (0.44 - up * 0.24 + hit * 0.48) - recoil * H * 0.1 + sw, gy - H * (0.74 + up * 0.24 - hit * 0.48 - recoil * 0.06)];
    var rings = warch([bx - H * 0.05, gy + R * 0.6], [bx + H * (-0.1 - up * 0.15 + hit * 0.4), gy - H * (0.86 - up * 0.1 + hit * 0.35)], hd, N);
    for (k = 0; k < N; k++) { var r0 = rings[k], r1 = rings[k + 1], dx = r1[0] - r0[0], dy = r1[1] - r0[1]; box(x, mix(r0, r1, 0.5), Math.sqrt(dx * dx + dy * dy) * 0.64, R * (1 - k * 0.03), Math.atan2(dy, dx), k % 2 ? M : M2, 0); } // armour rings
    var d = Math.atan2(hd[1] - rings[N - 1][1], hd[0] - rings[N - 1][0]), cs = Math.cos(d), sn = Math.sin(d), op = up ? 0.4 + up * 0.5 : hit ? 1 : recoil ? 0.6 : 0.38 + Math.sin(t) * 0.06; // half open at rest, hooks showing
    function Rr(a2, b2) { return [hd[0] + a2 * cs - b2 * sn, hd[1] + a2 * sn + b2 * cs]; }
    box(x, hd, R * 0.45, R * 0.98, d, M, 0); // the head ring
    var mc = Rr(R * 0.42, 0), mr = R * (0.25 + 0.62 * op), qx = 0.55 + Math.abs(sn) * 0.45, qy = 0.55 + Math.abs(cs) * 0.45; // the maw turned a little toward us
    blob(x, mc[0], mc[1], Math.max(2, mr * qx), Math.max(2, mr * qy), ramp('#3a0e16'));
    if (op > 0.25) for (var rg = 0; rg < 3; rg++) { var tr = mr * (0.82 - rg * 0.26), nt = 12 - rg * 3; for (k = 0; k < nt; k++) { var ta = k / nt * 6.283 + rg * 0.3; px(x, mc[0] + Math.cos(ta) * tr * qx, mc[1] + Math.sin(ta) * tr * qy, rg ? '#cdb898' : '#f4f0e0'); } } // rings of hooked teeth down the throat
    for (var sd = -1; sd <= 1; sd += 2) { // the upper and lower lip flaps: shut a blunt cone, peeled back open with the raw inner face showing
      var pb = Rr(R * 0.3, sd * R * 0.98), pi = Rr(R * 0.3, sd * R * 0.22), pt = Rr(R * (1.3 - op * 0.55), sd * R * (0.14 + op * 1.3));
      poly(x, fl([pb, pi, pt]), S().shade(P.col, sd < 0 ? -0.05 : -0.22));
      if (op > 0.3) poly(x, fl([pi, mix(pi, pb, 0.3), mix(pi, pt, 0.85)]), '#c4626e');
    }
    if (op < 0.3) poly(x, fl([Rr(R * 0.3, -R * 0.32), Rr(R * 1.2, 0), Rr(R * 0.3, R * 0.32)]), S().shade(P.col, -0.12)); // the third flap faces us and closes the cone
    var SA = ramp('#e0bc88');
    for (k = 0; k < 5; k++) { var sr0 = rings[2 + k], sp = (f * 3 + k * 0.29) % 1; if (sr0[1] > gy - H * 0.2) continue; for (var dd = 0; dd < 3; dd++) { var yy = sr0[1] + R * 0.8 + (sp + dd * 0.33) % 1 * (gy - sr0[1] - R * 0.8); rc(x, sr0[0] - R * 0.5 + k % 2, yy, 2, 2, dd % 2 ? SA.li : SA.b); } } // sand trickling off its rings
    poly(x, [bx - H * 0.46, gy + 1, bx - H * 0.24, gy - H * 0.13, bx + H * 0.02, gy - H * 0.17, bx + H * 0.26, gy - H * 0.09, bx + H * 0.44, gy + 1], SA.b); // the dune
    for (k = 0; k < 3; k++) gline(x, [bx - H * (0.32 - k * 0.2), gy - H * (0.03 + (k % 2) * 0.04)], [bx - H * (0.24 - k * 0.2), gy - H * (0.05 + (k % 2) * 0.04)], SA.li); // ripples
    if (a > 1 || recoil > 0.9) dust(x, hd[0] + R * 0.5, gy - 1, 8, u, SA.b);
  }
  // the deep-cave stalker: a pale, eyeless worm rearing out of a crack in the rock in a long question mark; from its
  // hanging head it lets down sticky threads beaded with glowing drops to lure prey in the dark, its puckered mouth ringed
  // with stubby feelers and cold lights pulsing down its belly; it drops on whatever the threads catch
  function stalker(x, P, W, H, anim, i, n) {
    var u = H / 20, gy = H + 1, f = i / n, t = f * 6.283, walk = anim === 'walk', a = atkK(anim, i), M = ramp(P.col), bel = S().shade(P.col, 0.22), k;
    var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? -a : 0;
    G.tex[matId(M)] = 5;
    var bx = W * 0.24 + (walk ? Math.sin(t) * u : 0), R = H * 0.08, sw = Math.sin(t) * u;
    var top = [bx + H * (0.08 - up * 0.1 + hit * 0.16) - recoil * H * 0.06, gy - H * (0.98 + up * 0.06 - hit * 0.3)], hd = [top[0] + H * (0.3 + hit * 0.2) + sw, top[1] + H * (0.24 - up * 0.12 + hit * 0.42)];
    var pts = bez([bx, gy + R], [bx + H * 0.34, gy - H * 0.34], [top[0] - H * 0.38, top[1] + H * 0.22], top, 10).concat(bez(top, [top[0] + H * 0.16, top[1] - H * 0.08], [hd[0] + H * 0.02, hd[1] - H * 0.16], hd, 6).slice(1)), np = pts.length - 1;
    function rf(q) { return R * (1.6 - q * 0.85) * (1 + 0.07 * Math.sin(q * 40)); } // thick at the root and tapering, a little lumpy ring to ring
    sbody(x, pts, rf, M, bel);
    for (k = 2; k < np - 1; k += 2) sband(x, pts, k, rf(k / np) * 0.6, (k + i) % 6 < 3 ? '#a8ffe0' : '#3aa888', 1, 1); // cold lights pulsing down the belly
    for (k = 0; k < 3; k++) { // sticky lure threads let down from the hook, beaded with glowing drops, swinging as it moves
      var th = pts[np - 5 + k * 2], tl = Math.min((gy - th[1]) * (0.42 + k * 0.1), H * 0.36), swk = Math.sin(t + k * 1.7) * u * 1.2 - hit * H * 0.12, tm = [th[0] + swk * 0.4, th[1] + tl * 0.5], te = [th[0] + swk, th[1] + tl];
      gline(x, th, tm, '#c8d8d8'); gline(x, tm, te, '#c8d8d8');
      for (var bd = 1; bd <= 4; bd++) { var bq = mix(th, te, bd / 4.4), gl = (bd + k + i) % 4; px(x, bq[0], bq[1], gl ? '#b8ffe8' : '#ffffff'); px(x, bq[0] + 1, bq[1], '#3aa888'); }
    }
    var d = Math.atan2(hd[1] - pts[np - 1][1], hd[0] - pts[np - 1][0]), cs = Math.cos(d), sn = Math.sin(d), op = up ? 0.3 + up * 0.5 : hit ? 1 : 0.2;
    function F(a2, b2) { return [hd[0] + a2 * cs - b2 * sn, hd[1] + a2 * sn + b2 * cs]; }
    blob(x, hd[0], hd[1], R * 1.05, R * 1.0, M, null, 0); // the blind head
    for (k = 0; k < 4; k++) { var fa = (k - 1.5) * (0.6 + op * 0.4), fb = F(R * 0.75, Math.sin(fa) * R * 0.7), ft = [fb[0] + Math.cos(d + fa + Math.sin(t * 2 + k) * 0.3) * H * 0.06, fb[1] + Math.sin(d + fa + Math.sin(t * 2 + k) * 0.3) * H * 0.06]; tube(x, fb, ft, Math.max(1.5, u * 0.7), 1, M); } // stubby feelers
    var mo = F(R * 0.95, 0), mr = Math.max(1.5, R * 0.4 * (0.5 + op)); blob(x, mo[0], mo[1], mr * 0.7, mr, ramp('#2a1430'));
    if (op > 0.5) for (k = 0; k < 6; k++) { var ta = k / 6 * 6.283; px(x, mo[0] + Math.cos(ta) * mr * 0.5, mo[1] + Math.sin(ta) * mr * 0.75, '#f4f0f8'); }
    var RK = ramp('#4a4652'); G.tex[matId(RK)] = 3;
    hewn(x, [bx - H * 0.2, gy - H * 0.08], H * 0.2, H * 0.1, -0.15, RK, 3, CUT.rough); hewn(x, [bx + H * 0.2, gy - H * 0.06], H * 0.16, H * 0.08, 0.2, RK, 7, CUT.rough); // the lips of the crack
    rc(x, bx - R * 1.3, gy - H * 0.03, R * 2.6, u * 1.5, '#16121c');
    if (a > 1) dust(x, hd[0], gy - 1, 6, u, '#6a6472');
  }
  // the death worm of the abyss threshold: a bloated red sausage in fat segments, dark spots, a row of bone spikes down
  // its back and a head that splits four ways into a glowing throat lined with teeth, dripping acid that sizzles below
  function deathworm(x, P, W, H, anim, i, n) {
    var u = H / 20, gy = H + 1, f = i / n, t = f * 6.283, walk = anim === 'walk', a = atkK(anim, i), M = ramp(P.col), M2 = ramp(S().shade(P.col, -0.12)), k;
    var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? -a : 0, sw = Math.sin(t * (walk ? 2 : 1)) * u;
    SEP = true;
    var bx = W * 0.3 + (walk ? Math.sin(t) * u : 0), R = H * 0.17, N = 7;
    var hd = [bx + H * (0.42 - up * 0.22 + hit * 0.48) - recoil * H * 0.1 + sw, gy - H * (0.7 + up * 0.22 - hit * 0.45 - recoil * 0.06)];
    var segs = warch([bx - H * 0.04, gy + R * 0.5], [bx + H * (-0.12 - up * 0.14 + hit * 0.4), gy - H * (0.84 - up * 0.08 + hit * 0.34)], hd, N);
    for (k = 0; k < N; k++) { var s0 = segs[k], s1 = segs[k + 1], sc = mix(s0, s1, 0.5), dx = s1[0] - s0[0], dy = s1[1] - s0[1], an = Math.atan2(dy, dx), sl = Math.sqrt(dx * dx + dy * dy), rr = R * (1.05 - Math.abs(k - 3) * 0.04);
      var ms = blob(x, sc[0], sc[1], Math.max(rr * 0.9, sl * 0.62), rr, k % 2 ? M : M2, null, 0);
      for (var sp = 0; sp < 3; sp++) { var sq = [sc[0] + Math.cos(an + 1.57) * rr * (0.5 - sp * 0.45) + Math.cos(an) * u * (sp - 1) * 2, sc[1] + Math.sin(an + 1.57) * rr * (0.5 - sp * 0.45) + Math.sin(an) * u * (sp - 1) * 2]; if (onMass(sq[0], sq[1], ms)) rc(x, sq[0] - u * 0.8, sq[1] - u * 0.8, u * (1.6 + (k + sp) % 2), u * 1.6, '#4a0e18'); } // dark spots
      var spn = [sc[0] - Math.cos(an + 1.57) * rr * 0.92, sc[1] - Math.sin(an + 1.57) * rr * 0.92]; shard(x, spn, H * (0.1 + (k % 2) * 0.03), an - 1.57 - 0.55, '#eadcb8', '#b09a70'); // a bone spike, raked back
    }
    var d = Math.atan2(hd[1] - segs[N - 1][1], hd[0] - segs[N - 1][0]), cs = Math.cos(d), sn = Math.sin(d), op = up ? 0.35 + up * 0.5 : hit ? 1 : recoil ? 0.7 : 0.12 + Math.sin(t) * 0.06;
    function Rr(a2, b2) { return [hd[0] + a2 * cs - b2 * sn, hd[1] + a2 * sn + b2 * cs]; }
    blob(x, hd[0], hd[1], R * 0.75, R * 0.95, M, null, 0);
    var mc = Rr(R * 0.55, 0), mr = R * (0.2 + 0.55 * op);
    blob(x, mc[0], mc[1], Math.max(2, mr), Math.max(2, mr), lined(ramp('#7a1a14'), '#ffb24a')); // the throat, hot inside
    if (op > 0.25) { for (k = 0; k < 12; k++) { var ta = k / 12 * 6.283; px(x, mc[0] + Math.cos(ta) * mr * 0.75, mc[1] + Math.sin(ta) * mr * 0.75, '#f4f0e0'); } px(x, mc[0], mc[1], '#ffd36b'); px(x, mc[0] + 1, mc[1], '#ff8a3d'); }
    for (var pf = 0; pf < 4; pf++) { // four jaw petals: shut a blunt snout, open they splay out like a flower with hooks along their edges
      var pa = pf * 1.5708 + 0.785, side = Math.sin(pa), dep = Math.cos(pa), b0 = Rr(R * 0.35, side * R * 0.9), b1 = Rr(R * 0.35, side * R * 0.1), tp = Rr(R * (1.25 - op * 0.55), side * R * (0.12 + op * 1.35));
      if (dep < 0 && op < 0.3) continue; // the far petals hide behind the near ones while shut
      poly(x, fl([b0, b1, tp]), S().shade(P.col, dep > 0 ? -0.05 : -0.3));
      if (op > 0.3) { poly(x, fl([b1, mix(b1, b0, 0.35), mix(b1, tp, 0.85)]), '#c4626e'); for (k = 1; k < 3; k++) { var hk = mix(b1, tp, k / 3); px(x, hk[0], hk[1], '#f4f0e0'); } }
    }
    var dr = (f * 2) % 1, dp = Rr(R * 0.7, R * 0.6); if (op > 0.2) { gline(x, dp, [dp[0], dp[1] + dr * (gy - dp[1]) * 0.8], '#9be05a'); px(x, dp[0], dp[1] + dr * (gy - dp[1]) * 0.8 + 1, '#cfff7a'); } // acid drool
    var RB = ramp('#3a3036'); mound(x, bx, gy, H, H * 0.38, H * 0.15, RB);
    for (k = 0; k < 3; k++) px(x, bx + H * (0.25 + k * 0.06), gy - (k % 2) - 1, k % 2 ? '#9be05a' : '#5fa83a'); // acid sizzling on the rocks
    if (a > 1) dust(x, hd[0] + R * 0.5, gy - 1, 7, u, RB.b);
  }
  // the lake's blood leech: glossy black-red and gorged, its middle swollen tight and see-through with the blood sloshing
  // inside; it arches like an inchworm and latches with a three-jawed sucker that drips
  function bloodleech(x, P, W, H, anim, i, n) {
    var u = H / 20, gy = H + 1, f = i / n, t = f * 6.283, walk = anim === 'walk', a = atkK(anim, i), M = ramp(P.col), k;
    var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? -a : 0;
    var cb = walk ? 0.5 + 0.5 * Math.sin(t) : 0, L = H * (0.9 - cb * 0.28 - up * 0.1 + hit * 0.3), R = H * 0.09, rear = walk ? 0.3 + 0.7 * cb : 1;
    var x0 = W * 0.5 - H * 0.52 + (walk ? (1 - cb) * H * 0.2 : 0) - recoil * 2 * u, lift = walk ? H * 0.05 : H * (0.24 + up * 0.14 - hit * 0.24 + recoil * 0.05), pts = [];
    function rf(q) { return R * (0.55 + 1.05 * Math.pow(Math.sin(Math.PI * Math.min(1, q * 1.15)), 1.5)); } // fat in the middle, slim at both suckers
    for (k = 0; k <= 10; k++) { var q = k / 10, fq = Math.max(0, (q - 0.55) / 0.45); pts.push([x0 + q * L - fq * fq * up * H * 0.15, gy - rf(q) * 0.92 - Math.sin(q * 3.14) * cb * H * 0.22 - fq * fq * lift * rear + Math.sin(t + q * 3) * u * fq]); }
    var MG = lined(ramp('#9a2238'), '#4a0c18'); G.tex[matId(M)] = 5; G.tex[matId(MG)] = 5;
    for (k = 0; k < 10; k++) tube(x, pts[k], pts[k + 1], rf(k / 10) * 2, rf((k + 1) / 10) * 2, k > 1 && k < 7 ? MG : M); // the gorged middle rings stretched thin and bright over the blood
    for (k = 2; k < 7; k++) { var gp = pts[k], gr = rf(k / 10); gline(x, [gp[0] - u, gp[1] - gr * 0.62], [gp[0] + u, gp[1] - gr * 0.66], k === 4 ? '#ffd0d6' : '#e8707e'); } // a hard glint along the taut back
    for (k = 1; k < 9; k += 7) { var gp2 = pts[k], gr2 = rf(k / 10); px(x, gp2[0], gp2[1] - gr2 * 0.7, '#c86a78'); }
    var fr = pts[10], d = Math.atan2(fr[1] - pts[9][1], fr[0] - pts[9][0]), cs = Math.cos(d), sn = Math.sin(d), op = up ? 0.3 + up * 0.5 : hit ? 1 : 0.25;
    function F(a2, b2) { return [fr[0] + a2 * cs - b2 * sn, fr[1] + a2 * sn + b2 * cs]; }
    var sc = F(R * 0.4, 0); blob(x, sc[0], sc[1], R * 0.7, R * 0.7, ramp(S().shade(P.col, 0.18)), null, 0); // the front sucker
    var mo = F(R * 0.85, 0), mr = R * (0.25 + 0.4 * op); blob(x, mo[0], mo[1], Math.max(1, mr * 0.6), Math.max(1.5, mr), ramp('#2e0b14'));
    for (k = 0; k < 3; k++) { var ja = k * 2.094 - 1.57, jp = [mo[0] + Math.cos(ja) * mr * 0.45, mo[1] + Math.sin(ja) * mr * 0.55]; px(x, jp[0], jp[1], '#f4f7fa'); } // three jaws in a Y
    blob(x, pts[0][0] - R * 0.2, pts[0][1] + R * 0.1, R * 0.75, R * 0.6, M, null, 0); // rear sucker
    if (!BLINK) for (k = 0; k < 3; k++) { var ey2 = F(R * 0.15 - k * R * 0.3, -R * (0.6 - k * 0.04)); px(x, ey2[0], ey2[1], P.eye); }
    var dp = (f * 2) % 1, dd = F(R * 0.6, R * 0.75); px(x, dd[0], dd[1] + dp * (gy - dd[1]), '#c42a40'); if (dp > 0.85) { px(x, dd[0] - 1, gy, '#8a1a2c'); px(x, dd[0] + 1, gy, '#8a1a2c'); } // a drop of blood falling
  }
  // the sludge leech of the underground channels: a flabby, warty leech whose back half lies sunk in the sludge it drags
  // along while the front half rears like a cobra — a flat spade of a head with two eye spots — clots of sludge stuck to
  // its back and dripping off the neck, bubbles welling up; it slaps down to latch
  function sludgeleech(x, P, W, H, anim, i, n) {
    var u = H / 20, gy = H + 1, f = i / n, t = f * 6.283, walk = anim === 'walk', a = atkK(anim, i), M = ramp(P.col), bel = S().shade(P.col, 0.2), SL = ramp('#6e6a3a'), k;
    var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? -a : 0;
    var R = H * 0.1, x0 = W * 0.08 - recoil * 2 * u, L = H * 0.75, pts = [], sw = Math.sin(t) * u * 1.5, wv = walk ? t * 2 : t * 0.5;
    for (k = 0; k <= 7; k++) { var q = k / 7; pts.push([x0 + q * L, gy - R * 0.7 - Math.max(0, Math.sin(q * 6 - wv)) * u * 0.8]); } // the sunk rear, rippling as it crawls
    var nb = pts[7], hd = [nb[0] + H * (0.3 - up * 0.1 + hit * 0.42) + sw, gy - H * (0.56 + up * 0.12 - hit * 0.44)];
    var all = pts.concat(bez(nb, [nb[0] + H * 0.22, nb[1] - H * 0.02], [hd[0] - H * (0.12 + up * 0.08), hd[1] + H * 0.22], hd, 6).slice(1));
    G.tex[matId(M)] = 4; G.tex[matId(SL)] = 4;
    sbody(x, all, function (q) { return R * (q < 0.6 ? 0.8 + q * 0.35 : 1 - (q - 0.6) * 0.75); }, M, bel);
    for (k = 0; k < 5; k++) { var cp = all[1 + k * 2], cr2 = R * (0.42 - (k % 2) * 0.1); blob(x, cp[0] + (k % 2 ? u : -u), cp[1] - R * 0.78, cr2 * 1.3, cr2, SL, null, 0); if (k > 2) { var dq0 = (f * 2 + k * 0.3) % 1; gline(x, [cp[0], cp[1] - R * 0.5], [cp[0], cp[1] - R * 0.5 + dq0 * R * 1.4], '#8a8a4a'); } } // clots of sludge stuck to its back
    for (k = 0; k < 2; k++) { var bq = (f * 1.5 + k * 0.5) % 1, bp = all[2 + k * 3], br = Math.max(1, u * (0.35 + bq * 0.55)); if (bq < 0.9) ring(x, bp[0] + u * 2, bp[1] - R * 1.05 - bq * u * 1.4, br, '#c8d878'); } // bubbles welling up
    for (k = 8; k < all.length - 1; k += 2) { var dq = (f * 2 + k * 0.23) % 1, dp = all[k], dy = dp[1] + R * 0.6, len = (gy - dy) * dq; gline(x, [dp[0], dy], [dp[0], dy + Math.min(len, u * 2.5)], '#7a8a3a'); px(x, dp[0], dy + len, '#9aaa4a'); } // sludge dripping off the reared neck
    poly(x, [x0 - H * 0.1, gy + 1, x0 + L * 0.08, gy - u * 1.9, x0 + L * 0.55, gy - u * 2.3, x0 + L * 1.0, gy - u * 1.2, x0 + L * 1.12, gy + 1], '#3e4a22'); // the sludge it lies sunk in, over its underside
    for (k = 0; k < 3; k++) px(x, x0 + L * (0.2 + k * 0.3), gy - u * 1.6, '#6a7a3a');
    var d = Math.atan2(hd[1] - all[all.length - 2][1], hd[0] - all[all.length - 2][0]), cs = Math.cos(d), sn = Math.sin(d), op = up ? 0.3 + up * 0.5 : hit ? 1 : 0.2;
    function F(a2, b2) { return [hd[0] + a2 * cs - b2 * sn, hd[1] + a2 * sn + b2 * cs]; }
    var hc = F(R * 0.35, 0); blob(x, hc[0], hc[1], R * 1.3, R * 0.6, M, bel, 0); // the flat spade of a head
    for (k = -1; k <= 1; k += 2) { var lb = F(R * 0.1, k * R * 0.55); blob(x, lb[0], lb[1] + (k < 0 ? -1 : 0), R * 0.35, R * 0.28, M, null, 0); } // the lobes at its corners
    var mo = F(R * 0.7, R * 0.45); blob(x, mo[0], mo[1], Math.max(1.5, R * 0.3 * (0.6 + op)), Math.max(1, R * 0.2 * (0.6 + op)), ramp('#1e140e')); // the sucker mouth underneath
    if (!BLINK) for (k = 0; k < 2; k++) { var e = F(R * (0.25 + k * 0.4), -R * 0.28); px(x, e[0], e[1], '#f0f0d0'); px(x, e[0] + 1, e[1], '#141a26'); } // two eye spots
  }
  // the venom eel of the swamp: a thick, smooth moray, dark with a scatter of small yellow spots, a fin along its back
  // that wraps a curled pointed tail; it rears its head out of its coils with the jaws always agape — needle teeth top and
  // bottom, tube nostrils, a staring eye — and venom beading on its fangs
  function eel(x, P, W, H, anim, i, n) {
    var u = H / 20, gy = H + 1, f = i / n, t = f * 6.283, walk = anim === 'walk', a = atkK(anim, i), M = ramp(P.col), bel = S().shade(P.col, 0.35), k;
    var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? -a : 0;
    var R0 = H * 0.115, x0 = W * 0.1, x1 = W * 0.48 - up * H * 0.08 + hit * H * 0.1 - recoil * H * 0.05, sl = walk ? t * 2 : t, gp = [];
    for (k = 0; k <= 12; k++) { var q = k / 12, cl = Math.max(0, (0.35 - q) / 0.35); gp.push([x0 + (x1 - x0) * q + cl * H * 0.05, gy - R0 * (0.4 + 0.6 * Math.min(1, q * 1.6)) - Math.max(0, Math.sin(q * 8 + sl)) * u * (walk ? 1.4 : 0.6) * q - cl * cl * H * 0.3]); } // the tail curls up off the ground
    var hd = [x1 + H * (0.34 - up * 0.18 + hit * 0.5) - recoil * H * 0.1, gy - H * (0.6 + up * 0.04 - hit * 0.18) + Math.sin(t) * u * 0.6];
    var pts = gp.concat(bez(gp[12], [x1 + H * 0.2, gy - R0], [hd[0] - H * (0.36 + up * 0.2 - hit * 0.28), hd[1] + H * (0.12 + up * 0.18)], hd, 9).slice(1)), np = pts.length - 1;
    function rf(q) { return R0 * (q < 0.35 ? 0.25 + 0.75 * q / 0.35 : 1 - (q - 0.35) * 0.25); }
    var FC = ['#1a2418', '#3e5228', '#a8b048'];
    for (k = 0; k < np - 3; k++) { var pa = pts[k], pb = pts[k + 1], ra = rf(k / np), rb = rf((k + 1) / np), ha = H * 0.055 * (k < 3 ? 1.3 : 1), hb = H * 0.055 * (k < 2 ? 1.3 : 1); fpoly(x, [pa[0], pa[1], pb[0], pb[1], pb[0] - u * 0.5, pb[1] - rb - hb, pa[0] - u * 0.5, pa[1] - ra - ha], FC); } // the long dorsal fin
    for (k = 0; k < 4; k++) { var pa2 = pts[k], pb2 = pts[k + 1]; fpoly(x, [pa2[0], pa2[1], pb2[0], pb2[1], pb2[0] + u, pb2[1] + rf((k + 1) / np) + H * 0.05, pa2[0] + u, pa2[1] + rf(k / np) + H * 0.05], FC); } // wrapping under the curled tail
    sbody(x, pts, rf, M, bel);
    for (k = 1; k < np - 1; k++) { var sp = pts[k], sr = rf(k / np); for (var s2 = 0; s2 < 3; s2++) { var hs = qhash(k * 7 + s2, 3), oy = ((hs % 7) / 7 * 1.3 - 0.85) * sr, sx = sp[0] + ((hs >> 4) % 3 - 1) * u * 0.7; if (oy < sr * 0.3) rc(x, sx, sp[1] + oy, Math.max(1, u * 0.6), Math.max(1, u * 0.6), (hs >> 7) % 3 ? '#c8c050' : '#e8e080'); } } // small yellow spots
    var d = Math.atan2(hd[1] - pts[np - 1][1], hd[0] - pts[np - 1][0]) - 0.05 - up * 0.25 + hit * 0.15 - recoil * 0.3, c = Math.cos(d), sn = Math.sin(d), s = H * 0.12, op = 0.45 + up * 0.25 + hit * 0.35 + recoil * 0.2 + Math.sin(t * 2) * 0.06;
    function R(dx, dy) { return [hd[0] + dx * c - dy * sn, hd[1] + dx * sn + dy * c]; }
    var JW = ramp(S().shade(P.col, 0.12));
    poly(x, fl([R(-s * 0.3, s * 0.05), R(s * 1.65, -s * 0.05), R(s * 1.45, s * (0.3 + op)), R(-s * 0.2, s * 0.55)]), '#6a1a2a'); // the open mouth
    tube(x, R(-s * 0.5, s * 0.5), R(s * 1.45, s * (0.3 + op)), s * 0.8, s * 0.45, JW); // lower jaw
    tube(x, R(-s * 0.75, -s * 0.25), R(s * 0.35, -s * 0.3), s * 2.0, s * 1.55, M); // the deep skull
    tube(x, R(s * 0.3, -s * 0.22), R(s * 1.65, -s * 0.02), s * 1.2, s * 0.62, M); // the long upper jaw
    for (k = 0; k < 6; k++) { var q2 = k / 5, ut = mix(R(s * 0.3, s * 0.32), R(s * 1.55, s * 0.26), q2), lt = mix(R(s * 0.1, s * 0.3), R(s * 1.35, s * (0.12 + op)), q2); px(x, ut[0], ut[1], '#f4f7fa'); px(x, ut[0], ut[1] + 1, '#d6dee7'); px(x, lt[0], lt[1], '#f4f7fa'); px(x, lt[0], lt[1] - 1, '#d6dee7'); } // needle teeth
    var fg = R(s * 1.45, s * 0.35); px(x, fg[0], fg[1] + 1, '#f4f7fa'); px(x, fg[0], fg[1] + 2, '#f4f7fa'); var vd = (f * 2) % 1; px(x, fg[0], fg[1] + 3 + vd * H * 0.15, '#9be05a'); // a fang beading venom
    var ns = R(s * 1.5, -s * 0.3); tube(x, ns, R(s * 1.62, -s * 0.62), u * 0.9, u * 0.7, M); // a tube nostril
    var e = R(s * 0.55, -s * 0.5), er = Math.max(2, Math.round(s * 0.45));
    if (BLINK) rc(x, e[0] - er / 2, e[1], er + 1, 1, '#141a26'); else { rc(x, e[0] - er / 2, e[1] - er / 2, er, er, '#e8d050'); rc(x, e[0] - 0.5, e[1] - 0.5, Math.max(1, er / 2), Math.max(1, er / 2), '#141a26'); px(x, e[0] - er / 2, e[1] - er / 2, '#fff8c0'); }
    var gl = R(-s * 0.55, s * 0.15); rc(x, gl[0] - u * 0.5, gl[1] - u * 0.5, u * 1.2, u * 1.2, '#141a12'); // the gill hole
    if (a > 1) speed(x, hd[0] - H * 0.08, hd[1], H * 0.3, H * 0.07);
  }
  // the ghost leviathan of the sea graves: only bones are left — a chain of vertebrae with spines, ribs curling under the
  // fore body, a long skull on a hinged jaw — floating off the ground inside the faint outline of the body it had; tatters
  // of ghost fin trail along its back, wisps rise off it, and light burns in the empty sockets
  function bonewyrm(x, P, W, H, anim, i, n) {
    var u = H / 20, gy = H + 1, f = i / n, t = f * 6.283, walk = anim === 'walk', a = atkK(anim, i), k;
    var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? -a : 0;
    var BN = ramp('#ddd4bc'), BD = ramp('#9c9278'), GH = '#8fe6ee', R0 = H * 0.12, fly = H * 0.12 + Math.sin(t) * u;
    var x0 = W * 0.08, x1 = W * 0.48 - up * H * 0.08 + hit * H * 0.08 - recoil * H * 0.05, sl = walk ? t * 2 : t, gp = [];
    for (k = 0; k <= 12; k++) { var q = k / 12, cl = Math.max(0, (0.3 - q) / 0.3); gp.push([x0 + (x1 - x0) * q + cl * cl * H * 0.06, gy - fly - R0 * (0.5 + 0.5 * Math.min(1, q * 1.6)) - Math.sin(q * 6 + sl) * u * 1.6 * q - cl * cl * H * 0.12]); }
    var hd = [x1 + H * (0.36 - up * 0.2 + hit * 0.52) - recoil * H * 0.1, gy - H * (0.7 + up * 0.04 - hit * 0.18) + Math.sin(t + 1) * u];
    var pts = gp.concat(bez(gp[12], [x1 + H * 0.22, gy - fly - R0], [hd[0] - H * (0.38 + up * 0.22 - hit * 0.28), hd[1] + H * (0.12 + up * 0.18)], hd, 10).slice(1)), np = pts.length - 1;
    function rf(q) { return R0 * (q < 0.5 ? 0.3 + 0.7 * Math.sqrt(q / 0.5) : 1 - (q - 0.5) * 0.9); }
    function tng(k2) { var p0 = pts[Math.max(0, k2 - 1)], p1 = pts[Math.min(np, k2 + 1)], dx = p1[0] - p0[0], dy = p1[1] - p0[1], l = Math.sqrt(dx * dx + dy * dy) || 1; return [dx / l, dy / l]; }
    var FC = ['#2a6070', '#5fb0c0', '#b8f4f8'];
    for (k = 1; k < np - 5; k++) { var pa = pts[k], pb = pts[k + 1], rag = qhash(k, 13) % 3, ha = H * (0.07 + 0.05 * Math.sin(k / (np - 5) * 3.14)) * (rag ? 1 : 0.5) + Math.sin(t * 2 + k) * u * 0.5, hb = H * (0.07 + 0.05 * Math.sin((k + 1) / (np - 5) * 3.14)) * (rag === 1 ? 0.55 : 1); fpoly(x, [pa[0], pa[1] - rf(k / np) * 0.6, pb[0], pb[1] - rf((k + 1) / np) * 0.6, pb[0] - u * 1.5, pb[1] - rf((k + 1) / np) - hb, pa[0] - u * 1.5, pa[1] - rf(k / np) - ha], FC); } // tattered ghost fin
    var tp = pts[0]; fpoly(x, [tp[0] + u, tp[1], tp[0] - H * 0.08, tp[1] - H * 0.13, tp[0] - H * 0.04, tp[1], tp[0] - H * 0.09, tp[1] + H * 0.11], FC); // a ghost fluke
    for (k = 0; k < np - 1; k++) { // the see-through body it had: a dither inside a cold outline
      var g0 = pts[k], g1 = pts[k + 1], r0 = rf(k / np), r1 = rf((k + 1) / np), gdx = g1[0] - g0[0], gdy = g1[1] - g0[1], gl2 = gdx * gdx + gdy * gdy || 1, gL = Math.sqrt(gl2), E = Math.max(r0, r1) + 1;
      for (var Y = Math.floor(Math.min(g0[1], g1[1]) - E); Y <= Math.max(g0[1], g1[1]) + E; Y++) for (var X = Math.floor(Math.min(g0[0], g1[0]) - E); X <= Math.max(g0[0], g1[0]) + E; X++) {
        var tq = Math.max(0, Math.min(1, ((X - g0[0]) * gdx + (Y - g0[1]) * gdy) / gl2)), ex2 = X - g0[0] - gdx * tq, ey2 = Y - g0[1] - gdy * tq, rr2 = r0 + (r1 - r0) * tq, dd2 = Math.sqrt(ex2 * ex2 + ey2 * ey2);
        if (dd2 <= rr2 && dd2 > rr2 - 1) px(x, X, Y, GH); else if (dd2 < rr2 - 1 && (X + Y) % 2 === 0) px(x, X, Y, '#3f8a9a');
      }
    }
    SEP = true;
    for (k = 6; k < np - 4; k++) { // ribs curl down and back from the fore body, longest mid-chest
      var vp = pts[k], tv = tng(k), dn = [-tv[1], tv[0]], rl = rf(k / np) * 0.95;
      if (dn[1] < 0) dn = [-dn[0], -dn[1]];
      var rb = bez(vp, [vp[0] + dn[0] * rl * 0.6 + tv[0] * rl * 0.2, vp[1] + dn[1] * rl * 0.6 + tv[1] * rl * 0.2], [vp[0] + dn[0] * rl - tv[0] * rl * 0.15, vp[1] + dn[1] * rl - tv[1] * rl * 0.15], [vp[0] + dn[0] * rl * 0.85 - tv[0] * rl * 0.6, vp[1] + dn[1] * rl * 0.85 - tv[1] * rl * 0.6], 3);
      for (var j = 0; j < 3; j++) tube(x, rb[j], rb[j + 1], Math.max(1.5, u * (0.8 - j * 0.15)), Math.max(1.2, u * (0.62 - j * 0.15)), BD);
    }
    for (k = 0; k < np; k++) { var vb = pts[k], tv2 = tng(k), vr = rf(k / np); box(x, vb, Math.max(1.5, H * 0.024), Math.max(1.5, vr * 0.4), Math.atan2(tv2[1], tv2[0]), BN, 0); if (k % 2 === 0 && k < np - 3) { var sb = [vb[0] + tv2[1] * vr * 0.35, vb[1] - tv2[0] * vr * 0.35]; poly(x, [sb[0] - u * 0.7, sb[1], sb[0] + u * 0.7, sb[1], sb[0] - u * 1.2, sb[1] - vr * 0.75], BN.li); } } // vertebrae, each other one with a spine
    var d = Math.atan2(hd[1] - pts[np - 1][1], hd[0] - pts[np - 1][0]) - 0.05 - up * 0.25 + hit * 0.18 - recoil * 0.35, c = Math.cos(d), sn = Math.sin(d), s = H * 0.12, op = hit > 0.2 ? hit : up > 0.6 ? 0.35 : recoil > 0.3 ? 0.55 : 0.08 + Math.sin(t) * 0.05;
    function R(dx, dy) { return [hd[0] + dx * c - dy * sn, hd[1] + dx * sn + dy * c]; }
    tube(x, R(-s * 0.5, s * 0.35), R(s * 1.6, s * (0.3 + op * 1.2)), s * 0.55, s * 0.32, BD); // the hinged jaw bone
    for (k = 0; k < 5; k++) { var lt = mix(R(s * 0.3, s * 0.12), R(s * 1.5, s * (0.12 + op * 1.15)), k / 4); px(x, lt[0], lt[1], '#f4f0e0'); px(x, lt[0], lt[1] - 1, '#f4f0e0'); }
    var cr0 = R(-s * 0.3, -s * 0.15); blob(x, cr0[0], cr0[1], s * 0.9, s * 0.78, BN, null, 0); // the cranium
    tube(x, R(s * 0.2, -s * 0.15), R(s * 1.75, s * 0.05), s * 1.15, s * 0.5, BN); // the long snout
    for (k = 0; k < 5; k++) { var ut = mix(R(s * 0.4, s * 0.25), R(s * 1.6, s * 0.28), k / 4); px(x, ut[0], ut[1], '#f4f0e0'); px(x, ut[0], ut[1] + 1, '#d6d0c0'); } // teeth
    var es = R(s * 0.05, -s * 0.25), er = Math.max(3, Math.round(s * 0.5)); rc(x, es[0] - er / 2, es[1] - er / 2, er, er, '#1a2230'); px(x, es[0], es[1], P.eye); px(x, es[0] + 1, es[1], P.eye); px(x, es[0], es[1] - 1, '#e8ffff'); // the empty socket and its light
    var nh = R(s * 1.45, -s * 0.12); px(x, nh[0], nh[1], '#1a2230'); px(x, nh[0] + 1, nh[1], '#1a2230');
    for (k = 0; k < 3; k++) { var cb2 = R(-s * (0.7 + k * 0.25), -s * (0.55 - k * 0.12)); poly(x, [cb2[0] - u * 0.7, cb2[1] + u * 0.5, cb2[0] + u * 0.7, cb2[1] + u * 0.5, cb2[0] - u * 1.6, cb2[1] - s * (0.55 - k * 0.12)], BN.li); } // a crest of bone spines
    for (k = 0; k < 5; k++) { var wq = (f + k * 0.2) % 1, wb = pts[2 + k * 4]; if (!wb) continue; px(x, wb[0] + Math.sin(wq * 6 + k) * u, wb[1] - rf(0.5) - wq * H * 0.25, wq < 0.5 ? '#b8f4f8' : '#5fb0c0'); } // wisps rising off it
    if (a > 1) speed(x, hd[0] - H * 0.08, hd[1], H * 0.3, H * 0.07);
  }
  var SERP = { scissor: scissorworm, sand: sandworm, stalker: stalker, death: deathworm, blood: bloodleech, sludge: sludgeleech, python: python, sky: skysnake, lamia: lamia, many: manyhead, eel: eel, ghost: bonewyrm };
  // membrane wing from the shoulder sh (span len, spread sp: -1 down-stroke .. 1 raised): upper arm and forearm, four
  // finger spars fanning down and back from the wrist, membrane panels between them with a scalloped trailing edge,
  // the last panel running back to the body at att; a hooked thumb claw on the wrist
  function dwing(x, sh, len, sp, MBn, MW, att, stars) {
    var A1 = 3.9 + sp * 0.5, A2 = 3.45 + sp * 0.45, el = [sh[0] + Math.cos(A1) * len * 0.3, sh[1] + Math.sin(A1) * len * 0.3], wr = [el[0] + Math.cos(A2) * len * 0.34, el[1] + Math.sin(A2) * len * 0.34], tips = [], k;
    for (k = 0; k < 4; k++) { var fa = A2 - 0.2 - k * (0.42 + sp * 0.06), fln = len * [0.62, 0.56, 0.47, 0.37][k]; tips.push([wr[0] + Math.cos(fa) * fln, wr[1] + Math.sin(fa) * fln]); }
    var edge = tips.concat([att]);
    poly(x, fl([sh, el, wr]), MW.li); // the leading edge
    for (k = 0; k < 4; k++) { var p0 = edge[k], p1 = edge[k + 1]; poly(x, fl([wr, p0, mix(mix(p0, p1, 0.5), wr, 0.22), p1]), k % 2 ? MW.sd : MW.b); } // membrane panels
    if (stars) for (k = 0; k < 4; k++) { var s0 = mix(mix(edge[k], edge[k + 1], 0.35), wr, 0.35), s1 = mix(mix(edge[k], edge[k + 1], 0.7), wr, 0.6); px(x, s0[0], s0[1], stars); px(x, s1[0], s1[1], k % 2 ? '#ff6fc8' : stars); } // stars in a void membrane
    tube(x, sh, el, len * 0.11, len * 0.075, MBn); tube(x, el, wr, len * 0.075, len * 0.055, MBn); // arm
    for (k = 0; k < 4; k++) tube(x, wr, tips[k], len * 0.04, 1, MBn); // finger spars
    poly(x, fl([wr, [wr[0] + len * 0.02, wr[1] - len * 0.07], [wr[0] + len * 0.05, wr[1] - len * 0.01]]), '#d6dee7'); // thumb claw
  }
  // triangular spikes along a chain on its dorsal side (left of travel when the belly runs on the right), raked back
  // toward the chain's start
  function spikes(x, pts, rf, ln, col, k0, k1, st) {
    for (var k = k0; k < k1; k += st) {
      var p = pts[k], q = pts[k + 1], dx = q[0] - p[0], dy = q[1] - p[1], L = Math.sqrt(dx * dx + dy * dy) || 1, tx = dx / L, ty = dy / L, nx = ty, ny = -tx, r = rf(k), h = ln(k);
      poly(x, [p[0] + nx * r * 0.5 - tx * h * 0.35, p[1] + ny * r * 0.5 - ty * h * 0.35, p[0] + nx * r * 0.5 + tx * h * 0.35, p[1] + ny * r * 0.5 + ty * h * 0.35, p[0] + nx * (r + h) - tx * h * 0.45, p[1] + ny * (r + h) - ty * h * 0.45], col);
    }
  }
  // a breath cone from p along d: core, body and ragged edge colours, flickering with the frame
  function flame(x, p, d, len, w, C, i) {
    var c = Math.cos(d), sn = Math.sin(d), E = len + w + 2;
    for (var Y = Math.floor(p[1] - E); Y <= p[1] + E; Y++) for (var X = Math.floor(p[0] - E); X <= p[0] + E; X++) {
      var dx = X - p[0], dy = Y - p[1], l = dx * c + dy * sn, m = Math.abs(dy * c - dx * sn); if (l < 0 || l > len) continue;
      var q = l / len, e = m / (1 + w * Math.sqrt(q) * (1 + 0.25 * Math.sin(l * 0.7 - i * 2.3))); if (e > 1) continue;
      if (e > 0.75 && (X * 7 + Y * 13 + i * 5) % 3 === 0) continue; // ragged edge
      px(x, X, Y, e < 0.35 && q < 0.8 ? C[0] : e < 0.6 ? C[1] : e < 0.85 ? C[2] : C[3]);
    }
  }
  var BREATH = { fire: ['#fff0a8', '#ffd36b', '#ff8a3d', '#c4323a'], ice: ['#ffffff', '#bff8ff', '#6fe4dc', '#3f80e0'], dark: ['#ffd6f4', '#ff6fc8', '#b067d4', '#5a2a8a'], holy: ['#ffffff', '#fff0a8', '#ffd36b', '#d8a040'], poison: ['#f4ffd0', '#bfe08e', '#5c9e56', '#2c6440'], water: ['#ffffff', '#bff8ff', '#7ab8ff', '#3f80e0'] };
  // dragon head at p turned to d (half-height s): swept horns, cranium, long snout and a pale lower jaw gaping by op over
  // rows of teeth, a frill at the jaw hinge, a burning slit eye under a heavy brow; the mouth glows with gl when charged
  function dhead(x, p, d, s, op, M, P, gl, HC) {
    var c = Math.cos(d), sn = Math.sin(d), u = s / 3, k, JW = ramp(S().shade(P.acc || P.col, 0.3)), DKc = S().shade(P.col, -0.45);
    function R(dx, dy) { return [p[0] + dx * c - dy * sn, p[1] + dx * sn + dy * c]; }
    var hf = R(-s * 0.1, -s * 0.5); tube(x, hf, R(-s * 1.0, -s * 1.3), s * 0.5, s * 0.25, ramp(S().shade(HC, -0.35))); // far horn
    poly(x, fl([R(-s * 0.3, s * 0.05), R(-s * 0.35, s * 0.7), R(-s * 1.4, s * 0.55), R(-s * 1.1, s * 0.2)]), DKc); // jaw frill
    if (op > 0.1) poly(x, fl([R(-s * 0.2, s * 0.2), R(s * 1.7, s * 0.2), R(s * 1.45, s * (0.3 + op * 1.2)), R(-s * 0.1, s * 0.65)]), gl || '#7a1c2c'); // mouth
    tube(x, R(-s * 0.45, s * 0.42), R(s * 1.45, s * (0.36 + op * 1.2)), s * 0.85, s * 0.5, JW); // lower jaw
    if (op > 0.2) for (k = 0; k < 4; k++) { var lt = mix(R(s * 0.1, s * 0.25 + op * s * 0.2), R(s * 1.3, s * (0.15 + op * 1.15)), k / 3); px(x, lt[0], lt[1], '#f4f7fa'); } // lower teeth
    tube(x, R(-s * 0.6, -s * 0.12), R(s * 0.45, -s * 0.06), s * 1.55, s * 1.35, M); // cranium
    tube(x, R(s * 0.35, -s * 0.05), R(s * 1.75, s * 0.1), s * 1.15, s * 0.78, M); // snout
    for (k = 0; k < 5; k++) { var tt = R(s * (0.25 + k * 0.33), s * 0.45); px(x, tt[0], tt[1], op > 0.2 || k === 4 ? '#f4f7fa' : JW.li); } // upper teeth, the front fang always showing
    if (op > 0.3) poly(x, fl([R(s * 1.5, s * 0.4), R(s * 1.7, s * 0.4), R(s * 1.58, s * (0.55 + op * 0.4))]), '#f4f7fa');
    var nh = R(s * 1.45, -s * 0.38); poly(x, fl([R(s * 1.25, -s * 0.3), R(s * 1.55, -s * 0.32), [nh[0] + c * u - sn * u * 0, nh[1] - u * 1.5]]), DKc); // nose horn
    poly(x, fl([R(-s * 0.15, -s * 0.78), R(s * 0.95, -s * 0.6), R(s * 0.6, -s * 0.4), R(-s * 0.05, -s * 0.48)]), DKc); // brow
    var e = R(s * 0.45, -s * 0.3), es = Math.max(2, Math.round(s * 0.45));
    if (BLINK) rc(x, e[0] - es / 2, e[1], es + 1, 1, '#141a26'); else { rc(x, e[0] - es / 2, e[1] - es / 2, es + 1, es, P.eye); rc(x, e[0] + 0.5, e[1] - es / 2, 1, es, '#141a26'); px(x, e[0] - es / 2, e[1] - es / 2, '#fff0a8'); }
    var ns = R(s * 1.55, -s * 0.15); px(x, ns[0], ns[1], '#141a26');
    var hb = R(-s * 0.3, -s * 0.55), hm = R(-s * 1.2, -s * 1.15), ht = R(-s * 2.2, -s * 1.05), HN = ramp(HC); // near horn, curving back
    tube(x, hb, hm, s * 0.62, s * 0.4, HN); tube(x, hm, ht, s * 0.4, s * 0.12, HN);
  }
  // glowing body drawn as decals banded by depth inside a union of ellipses ['e', cx, cy, rx, ry] and capsules
  // ['c', ax, ay, bx, by, r0, r1]: ragged edge, body, inner band, white-hot core
  function glow(x, sh, C, i, rag) {
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, k, X, Y;
    for (k = 0; k < sh.length; k++) {
      var q = sh[k], e = q[0] === 'e', r = e ? Math.max(q[3], q[4]) : Math.max(q[5], q[6]), bx = e ? q[1] : q[3], by = e ? q[2] : q[4];
      x0 = Math.min(x0, q[1] - r, bx - r); x1 = Math.max(x1, q[1] + r, bx + r); y0 = Math.min(y0, q[2] - r, by - r); y1 = Math.max(y1, q[2] + r, by + r);
    }
    for (Y = Math.floor(y0); Y <= y1; Y++) for (X = Math.floor(x0); X <= x1; X++) {
      var dm = 1e9;
      for (k = 0; k < sh.length; k++) {
        var s = sh[k], d;
        if (s[0] === 'e') { var ex = (X - s[1]) / s[3], ey = (Y - s[2]) / s[4]; d = (Math.sqrt(ex * ex + ey * ey) - 1) * Math.min(s[3], s[4]); }
        else { var dx = s[3] - s[1], dy = s[4] - s[2], l2 = dx * dx + dy * dy || 1e-6, tt = Math.max(0, Math.min(1, ((X - s[1]) * dx + (Y - s[2]) * dy) / l2)), qx = X - s[1] - dx * tt, qy = Y - s[2] - dy * tt; d = Math.sqrt(qx * qx + qy * qy) - (s[5] + (s[6] - s[5]) * tt); }
        if (d < dm) dm = d;
      }
      if (dm > 0) continue;
      var dp = -dm;
      if (rag && dp < 1.2 && (X * 7 + Y * 13 + i * 5) % 4 === 0) continue;
      px(x, X, Y, dp > 4 ? C[0] : dp > 2.4 ? C[1] : dp > 1 ? C[2] : C[3]);
    }
  }
  var VOID = { hi: '#141a26', li: '#0d1018', b: '#06070d', sd: '#06070d', dk: '#06070d' };
  // elementals: fire is a burning figure of banded flame over a flame column; water a clay body of running water with
  // bright seams, foam at its base and orbiting drops; wind a funnel of turning bands carrying debris; crystal a floating
  // cluster of shards around a glowing core; the imp a little winged devil with magma in its seams. All gather power on
  // the wind-up (a fireball, a water lash, a widening funnel, raised shards) and release it forward on the strike.
  function elemental(x, P, W, H, anim, i, n) {
    var u = H / 24, gy = H + 1, f = i / n, t = f * 6.283, walk = anim === 'walk', a = atkK(anim, i), nm = P.name || '', k;
    var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? -a : 0;
    var kind = /임프/.test(nm) ? 'imp' : /토네이도/.test(nm) ? 'wind' : /폭포|아쿠아|워터/.test(nm) ? 'water' : /수정/.test(nm) ? 'crystal' : 'fire';
    var cx = W * 0.48 + hit * H * 0.08 - up * H * 0.05 - recoil * H * 0.06, cy = gy - H * 0.6 + Math.sin(t) * u - up * H * 0.03;
    if (kind === 'fire' || kind === 'water') {
      var sw = Math.sin(t * 2) * u * 1.5, nh = [cx + H * (0.3 - up * 0.22 + hit * 0.18), cy - H * (0.02 + up * 0.32 - hit * 0.08)], ne = [cx + H * (0.14 - up * 0.06), cy + H * (0.08 - up * 0.08)];
      var fh = [cx - H * (0.2 + hit * 0.06), cy + H * (0.02 - up * 0.06)], fe = [cx - H * 0.12, cy + H * 0.1];
      if (kind === 'fire') {
        var C = BREATH.fire, sh = [['c', cx, cy + H * 0.1, cx - H * 0.06 + sw, gy - H * 0.06, H * 0.15, H * 0.02], ['e', cx, cy - H * 0.02, H * 0.15, H * 0.19], ['e', cx + H * 0.04, cy - H * 0.29, H * 0.1, H * 0.11],
          ['c', cx - H * 0.08, cy - H * 0.12, fe[0], fe[1], H * 0.07, H * 0.05], ['c', fe[0], fe[1], fh[0], fh[1], H * 0.05, H * 0.045], ['c', cx + H * 0.08, cy - H * 0.12, ne[0], ne[1], H * 0.07, H * 0.055], ['c', ne[0], ne[1], nh[0], nh[1], H * 0.055, H * 0.05]];
        for (k = 0; k < 6; k++) { var tb = [cx - H * 0.1 + k * H * 0.045, cy - H * (k === 2 || k === 3 ? 0.36 : 0.16)], tl = H * (0.12 + ((k * 5 + i * 3) % 7) * 0.025 + up * 0.08); sh.push(['c', tb[0], tb[1], tb[0] - H * 0.06 + Math.sin(t * 2 + k) * u * 1.5, tb[1] - tl, H * 0.05, 0.6]); } // flame tongues
        if (up > 0.3) sh.push(['e', nh[0], nh[1] - H * 0.04, H * 0.06 * up + 1, H * 0.06 * up + 1]); // a fireball gathering in the raised hand
        glow(x, sh, C, i, true);
        if (hit > 0.2) { var fb = [nh[0] + H * 0.35 * hit, nh[1] + H * 0.02], tr = []; for (k = 0; k < 4; k++) tr.push(['e', fb[0] - k * H * 0.08, fb[1] + Math.sin(k + i) * u, H * (0.09 - k * 0.018), H * (0.08 - k * 0.016)]); glow(x, tr, C, i, true); } // the thrown fireball and its trail
        var e1 = [cx + H * 0.09, cy - H * 0.3]; if (!BLINK) { rc(x, e1[0], e1[1], 2, Math.max(2, 1.4 * u), '#2e0b14'); rc(x, e1[0] - H * 0.09, e1[1], 2, Math.max(2, 1.4 * u), '#2e0b14'); } else rc(x, e1[0] - H * 0.09, e1[1] + u * 0.5, H * 0.11, 1, '#2e0b14');
        return;
      }
      SEP = false;
      var WMt = lined(ramp(/폭포/.test(nm) ? '#3f80e0' : '#2f6ec0'), '#bff8ff'), WL = lined(ramp('#7ab8ff'), '#f4f7fa');
      var fall = /폭포/.test(nm), cb = [cx - H * 0.05 + sw, gy - H * 0.05], RKm = ramp('#6a7486'); G.tex[matId(RKm)] = 3;
      if (!fall) for (k = 0; k < 3; k++) { var hb0 = [cx + H * 0.01, cy - H * (0.34 - k * 0.04)], hq = bez(hb0, [hb0[0] - H * 0.12, hb0[1] - H * 0.04], [hb0[0] - H * 0.22, hb0[1] + H * 0.06 + Math.sin(t * 2 + k) * H * 0.04], [hb0[0] - H * (0.36 - k * 0.04), hb0[1] + H * (0.12 + k * 0.05) + Math.sin(t * 2 + k + 1) * H * 0.05], 5); for (var j3 = 0; j3 < 5; j3++) tube(x, hq[j3], hq[j3 + 1], H * (0.07 - j3 * 0.011), H * (0.07 - (j3 + 1) * 0.011), k % 2 ? WMt : WL); } // long water hair streaming back
      tube(x, [cx, cy + H * 0.08], cb, H * 0.3, fall ? H * 0.5 : H * 0.1, WMt); // its water column; the waterfall spirit's flares into a cascade
      if (fall) for (k = 0; k < 5; k++) { var sx = cx - H * 0.14 + k * H * 0.07, so = (i * 3 + k * 5) % 10; for (var yy = Math.round(cy + H * 0.12); yy < gy - H * 0.06; yy++) { var wq = (yy - cy) / (gy - cy); if (((yy - so) % 10 + 10) % 10 < 6) px(x, sx + (sx - cx) * wq * 0.8 + sw * wq, yy, k % 2 ? '#bff8ff' : '#7ab8ff'); } } // streaks pouring down it
      tube(x, fe, fh, H * 0.09, H * 0.07, WMt); tube(x, [cx - H * 0.08, cy - H * 0.1], fe, H * 0.12, H * 0.1, WMt); // far arm
      blob(x, cx, cy - H * 0.02, H * 0.16 * (fall ? 1.15 : 1), H * 0.2, WMt); blob(x, cx + H * 0.04, cy - H * 0.29, H * 0.1, H * 0.11, WL);
      if (fall) { SEP = true; for (k = 0; k < 2; k++) { var st0 = [cx + (k ? H * 0.1 : -H * 0.12), cy - H * (0.17 - k * 0.01)]; hewn(x, st0, H * 0.08, H * 0.055, k ? 0.3 : -0.2, RKm, k + 5, CUT.rough); px(x, st0[0] - u, st0[1] - H * 0.05, '#5c9e56'); px(x, st0[0] + u, st0[1] - H * 0.055, '#86bf68'); for (var yy2 = 0; yy2 < 7; yy2++) if ((yy2 + i) % 3) px(x, st0[0] + (k ? H * 0.06 : -H * 0.07), st0[1] + H * 0.03 + yy2 * u * 1.5, '#bff8ff'); } SEP = false; } // mossy stones on its shoulders, water pouring off them
      else for (k = 0; k < 3; k++) { var bq3 = ((i + k * 4) % 10) / 10; ring(x, cx - H * 0.05 + k * H * 0.05, cy + H * 0.1 - bq3 * H * 0.25, Math.max(1, H * 0.012 * (1 + k % 2)), '#bff8ff'); } // bubbles rising inside it
      var lash = hit > 0.2 ? bez(ne, [ne[0] + H * 0.25, ne[1] - H * 0.2], [ne[0] + H * 0.5, ne[1] + H * 0.15], [ne[0] + H * (0.45 + hit * 0.25), ne[1] + Math.sin(i) * u * 2], 6) : null;
      tube(x, [cx + H * 0.08, cy - H * 0.1], ne, H * 0.12, H * 0.1, WL);
      if (lash) { for (k = 0; k < 6; k++) tube(x, lash[k], lash[k + 1], H * (0.1 - k * 0.012), H * (0.1 - (k + 1) * 0.012), WL); for (k = 0; k < 6; k++) px(x, lash[6][0] + ((k * 7) % 5 - 2) * u, lash[6][1] - (k % 3) * u * 1.5, '#f4f7fa'); } // the water lash and its spray
      else tube(x, ne, nh, H * 0.1, H * 0.08, WL);
      if (up > 0.3) blob(x, nh[0], nh[1] - H * 0.03, H * 0.07 * up + 1, H * 0.07 * up + 1, WL); // a gathering orb
      for (k = 0; k < 3; k++) px(x, cx - H * 0.04 + k * H * 0.04, cy - H * 0.12 + (k % 2) * u * 2, '#f4f7fa'); // glints
      if (fall) for (k = 0; k < 5; k++) puff(x, cx - H * 0.3 + k * H * 0.13, gy - H * (0.04 + (k % 2) * 0.03) - ((i + k * 3) % 10) * u * 0.3, H * (0.04 + (k % 2) * 0.015), k % 2 ? '#d8ecff' : '#f4f7fa', false); // spray rising at its foot (dithered puffs and a rainbow read as checkers and confetti)
      else for (k = 0; k < 14; k++) { var fa = k / 14 * 12.566 + t * 2, fr = H * (0.04 + k * 0.016); px(x, cx - H * 0.05 + Math.cos(fa) * fr, gy - H * 0.06 + Math.sin(fa) * fr * 0.25, k % 3 ? '#bff8ff' : '#f4f7fa'); } // a whirlpool it rises from
      for (k = 0; k < 4; k++) { var da = t + k * 1.57, dr = H * 0.32; rc(x, cx + Math.cos(da) * dr, cy + Math.sin(da) * dr * 0.5 - H * 0.05, 2, 2, '#7ab8ff'); } // orbiting drops
      if (!BLINK) { rc(x, cx + H * 0.08, cy - H * 0.31, 2, 2, '#f4f7fa'); rc(x, cx + H * 0.01, cy - H * 0.31, 2, 2, '#f4f7fa'); }
      return;
    }
    if (kind === 'wind') {
      var lean2 = hit * H * 0.15 - up * H * 0.05, WC = ramp('#b0bccb'), WH = ramp('#e8eef4');
      for (k = 0; k < 10; k++) {
        var q = k / 9, bw = H * (0.34 - q * 0.27) * (1 + hit * 0.25 + up * 0.1), byy = gy - H * (0.95 - q * 0.85), off = Math.sin(t * 2 + k * 0.7) * u * 2 + lean2 * (1 - q);
        blob(x, cx + off, byy, bw, H * 0.05, k % 2 ? WC : WH, null, 0);
        var ph = ((i * 3 + k * 5) % 10) / 10; rc(x, cx + off - bw + ph * bw * 1.6, byy - 1, bw * 0.35, 1, '#f4f7fa'); // a streak racing round the band
      }
      for (k = 0; k < 4; k++) { var da2 = t * 2 + k * 1.6, dh = gy - H * (0.25 + k * 0.17), dw = H * (0.25 - k * 0.02) + hit * H * 0.2; if (Math.sin(da2) > -0.3) rc(x, cx + Math.cos(da2) * dw, dh + Math.sin(da2) * u * 2, 2 * u, 1.5 * u, k % 2 ? '#86bf68' : '#9a6c52'); } // debris it carries
      if (!BLINK) { rc(x, cx + H * 0.08 + lean2 * 0.8, gy - H * 0.82, 2 * u, 1.5 * u, '#141a26'); rc(x, cx - H * 0.04 + lean2 * 0.8, gy - H * 0.82, 2 * u, 1.5 * u, '#141a26'); }
      return;
    }
    if (kind === 'crystal') { // a faceted cluster: big shards fanning up from a glowing heart, small shards in orbit
      for (k = 0; k < 6; k++) { var oa = t + k * 1.047, orr = H * (0.3 + up * 0.08), ox = cx + Math.cos(oa) * orr + hit * H * 0.4 * (k % 2), oy = cy + Math.sin(oa) * orr * 0.45 - up * H * 0.15; if (Math.sin(oa) < 0) shard(x, [ox, oy + H * 0.05], H * 0.1, -1.57 + (k - 2.5) * 0.15 + hit * 1.2 * (k % 2), '#c890e8', '#5a2a8a'); }
      var CB = [[-0.5, 0.36, -0.12], [0.45, 0.32, 0.1], [-0.15, 0.5, -0.03], [0.15, 0.44, 0.05], [0, 0.6, 0]];
      for (k = 0; k < CB.length; k++) shard(x, [cx + CB[k][2] * H, cy + H * 0.24], H * CB[k][1] * (1 + up * 0.15), -1.57 + CB[k][0] - up * CB[k][0] * 0.3, k % 2 ? '#e8c8ff' : '#d8a8f0', k % 2 ? '#7c41a8' : '#5a2a8a');
      blob(x, cx, cy + H * 0.06, H * 0.06, H * 0.07, ramp('#fff0f8'), null, 0); px(x, cx, cy + H * 0.05, '#ffffff'); // glowing heart
      for (k = 0; k < 6; k++) { var oa2 = t + k * 1.047, orr2 = H * (0.3 + up * 0.08), ox2 = cx + Math.cos(oa2) * orr2 + hit * H * 0.4 * (k % 2), oy2 = cy + Math.sin(oa2) * orr2 * 0.45 - up * H * 0.15; if (Math.sin(oa2) >= 0) shard(x, [ox2, oy2 + H * 0.05], H * 0.12, -1.57 + (k - 2.5) * 0.15 + hit * 1.2 * (k % 2), '#f0d8ff', '#b067d4'); }
      if (!BLINK) { rc(x, cx + H * 0.03, cy - H * 0.12, 2, 2, '#fff0f8'); rc(x, cx - H * 0.05, cy - H * 0.12, 2, 2, '#fff0f8'); }
      return;
    }
    // imp
    var IM = lined(ramp('#7a1d0a'), '#ff8a3d'), IL = lined(ramp('#a8381a'), '#ffb24a'), hy = cy - H * 0.02 + Math.sin(t * 3) * u;
    dwing(x, [cx - H * 0.08, hy - H * 0.12], H * 0.42, Math.sin(t * 3 + 0.6) * 0.8, ramp('#2e0b14'), ramp('#5a1a18'), [cx - H * 0.1, hy + H * 0.02]); // far wing
    var tlp = bez([cx - H * 0.05, hy + H * 0.12], [cx - H * 0.25, hy + H * 0.25], [cx - H * 0.35, hy + H * 0.05], [cx - H * 0.4, hy - H * 0.05 + Math.sin(t * 2) * u * 2], 5);
    for (k = 0; k < 5; k++) tube(x, tlp[k], tlp[k + 1], H * (0.05 - k * 0.008), H * (0.05 - (k + 1) * 0.008), IM);
    var tp2 = tlp[5]; poly(x, [tp2[0] - H * 0.05, tp2[1], tp2[0], tp2[1] - H * 0.07, tp2[0] + H * 0.04, tp2[1] + H * 0.01, tp2[0], tp2[1] + H * 0.04], '#2e0b14'); // spade
    tube(x, [cx - H * 0.04, hy + H * 0.16], [cx - H * 0.08, hy + H * 0.32], H * 0.07, H * 0.05, IM); tube(x, [cx + H * 0.06, hy + H * 0.16], [cx + H * 0.08, hy + H * 0.32], H * 0.07, H * 0.05, IM); // dangling legs
    blob(x, cx, hy + H * 0.08, H * 0.15, H * 0.14, IM, '#c2662f', 0); // pot belly
    var ia = hit > 0.2 ? [cx + H * 0.34, hy - H * 0.02] : up > 0.2 ? [cx + H * 0.05, hy - H * 0.3] : [cx + H * 0.18, hy + H * 0.12];
    blob(x, cx + H * 0.06, hy - H * 0.14, H * 0.13, H * 0.12, IL, null, 0); // head
    for (k = -1; k <= 1; k += 2) tube(x, [cx + H * (0.02 + k * 0.05), hy - H * 0.22], [cx + H * (k * 0.1 - 0.06), hy - H * 0.36], H * 0.05, 0.6, ramp('#263042')); // horns
    poly(x, [cx - H * 0.04, hy - H * 0.16, cx - H * 0.16, hy - H * 0.24, cx - H * 0.05, hy - H * 0.1], '#a8381a'); // pointed ear
    rc(x, cx + H * 0.06, hy - H * 0.07, H * 0.11, 1, '#2e0b14'); for (k = 0; k < 3; k++) px(x, cx + H * (0.08 + k * 0.035), hy - H * 0.06, '#f4f7fa'); // a toothy grin
    tube(x, [cx + H * 0.06, hy], ia, H * 0.06, H * 0.045, IL); for (k = 0; k < 3; k++) px(x, ia[0] + u * (1 + k * 0.8), ia[1] + u * (k - 1), '#f4f7fa'); // arm and claws
    if (up > 0.3 || hit > 0.2) glow(x, [['e', ia[0] + (hit ? H * 0.3 * hit : 0), ia[1] - H * 0.05, H * 0.07, H * 0.07]], BREATH.fire, i, true); // fireball in the claw, then thrown
    dwing(x, [cx - H * 0.02, hy - H * 0.12], H * 0.45, Math.sin(t * 3) * 0.8, ramp('#5a1a18'), ramp('#8a2a1a'), [cx - H * 0.04, hy + H * 0.04]); // near wing
    eye(x, cx + H * 0.1, hy - H * 0.17, '#ffd36b', true); eye(x, cx + H * 0.02, hy - H * 0.17, '#ffd36b', true);
  }
  // ---------------- plants ----------------
  // a leaf as a pointed lens from b along ang, with a darker midrib
  function leafP(x, b, ang, len, w, col, rib) {
    var c = Math.cos(ang), s = Math.sin(ang), Q = [b], F = [[0.22, 0.75], [0.5, 1], [0.8, 0.6]], q;
    function at(l, o) { return [b[0] + c * len * l - s * w * o, b[1] + s * len * l + c * w * o]; }
    for (q = 0; q < 3; q++) Q.push(at(F[q][0], F[q][1]));
    Q.push(at(1, 0));
    for (q = 2; q >= 0; q--) Q.push(at(F[q][0], -F[q][1]));
    poly(x, fl(Q), col);
    if (rib) for (q = 1; q < 7; q++) px(x, b[0] + c * len * q / 8, b[1] + s * len * q / 8, rib);
  }
  // a flat wavy blade along pts (kelp, seaweed), widest in the middle
  function ribbon(x, pts, w, col) {
    var L = [], R = [], m = pts.length - 1, q;
    for (q = 0; q <= m; q++) {
      var p0 = pts[Math.max(0, q - 1)], p1 = pts[Math.min(m, q + 1)], dx = p1[0] - p0[0], dy = p1[1] - p0[1], l = Math.sqrt(dx * dx + dy * dy) || 1, ww = w * Math.sin(Math.PI * (q + 0.6) / (m + 1.2)) * (1 + 0.25 * Math.sin(q * 2.1));
      L.push([pts[q][0] - dy / l * ww, pts[q][1] + dx / l * ww]); R.push([pts[q][0] + dy / l * ww, pts[q][1] - dx / l * ww]);
    }
    poly(x, fl(L.concat(R.reverse())), col);
  }
  function stalk(x, b, tp, c1, c2, w0, w1, M, m) { var pts = bez(b, c1, c2, tp, m); for (var q = 0; q < m; q++) tube(x, pts[q], pts[q + 1], w0 + (w1 - w0) * q / m, w0 + (w1 - w0) * (q + 1) / m, M); return pts; }
  function curl(x, p, a0, r0, M) { var q = p, an = a0; for (var s = 0; s < 8; s++) { var nx = [q[0] + Math.cos(an) * r0 * (1 - s / 10), q[1] + Math.sin(an) * r0 * (1 - s / 10)]; tube(x, q, nx, 1.5, 1, M); q = nx; an += 0.75; } } // a tendril winding into a spiral
  // walking trees, one build each. The ent is an old oak: root legs that step, a bark trunk with a carved face (heavy
  // brow, eyes glowing deep in their hollows, a crack of a mouth that gapes when it roars), a moss beard and shelf fungus,
  // long branch arms with twig fingers and a crown of leaf clusters trailing moss. The cloud ent is a slender silver
  // birch, its white bark flecked black, its crown a raincloud and its roots a wisp of cloud it floats on; it calls a
  // bolt down as it strikes. The giant treeger is a baobab: a bottle of a trunk on stumpy roots, a flat crown of stubby
  // boughs with teal leaf tufts and glowing fruit on cords. All swing both arms up behind the head, then club them down.
  function tree(x, P, W, H, anim, i, n) {
    var gy = H + 1, u = H / 24, f = i / n, t = f * 6.283, a = atkK(anim, i), walk = anim === 'walk', nm = P.name || '', k;
    var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? Math.min(1, -a) : 0;
    var cloud = /클라우드/.test(nm), giant = /트리거/.test(nm), TW = giant ? 1.3 : cloud ? 0.72 : 1, bc = cloud ? '#ece8e0' : giant ? '#8a6a58' : '#7d5442', EC = cloud ? '#bff8ff' : giant ? '#ff6fc8' : '#ffd36b';
    var BK = ramp(bc), BF = ramp(S().shade(bc, -0.3));
    G.tex[matId(BK)] = cloud ? 0 : 6; G.tex[matId(BF)] = cloud ? 0 : 6; // birch bark is smooth, flecked later
    var LC = cloud ? ['#d6dee7', '#f4f7fa', '#b0bccb'] : giant ? ['#17787e', '#2aa8a8', '#6fe4dc'] : ['#2c6440', '#3f804c', '#5c9e56'];
    function lm(c2, sh) { var M2 = ramp(sh ? S().shade(c2, sh) : c2); if (!cloud) G.tex[matId(M2)] = 7; return M2; }
    var LM = LC.map(function (c2) { return lm(c2, 0); }), LD = LC.map(function (c2) { return lm(c2, -0.28); });
    var hov = cloud ? H * 0.07 + Math.sin(t) * u : 0, lean = (giant ? 0.02 : 0.05) + hit * (giant ? 0.16 : 0.22) - up * 0.16 - recoil * 0.14 + Math.sin(t) * 0.015, bob = walk && !cloud ? Math.abs(Math.sin(t)) * u * 1.2 : 0;
    var c = Math.cos(lean), sn = Math.sin(lean), bx = W * 0.36 + (walk ? Math.sin(t) * u * 0.5 : 0) - recoil * u * 2, hip = [bx, gy - H * (giant ? 0.16 : 0.25) - bob - hov];
    function T(dx, dy) { return [hip[0] + dx * c - dy * sn, hip[1] + dx * sn + dy * c]; } // trunk frame, dy up the trunk is negative
    var sway = Math.sin(t - 0.7) * u * 1.2 - up * u * 2 + hit * u * 3, cc = T(sway, -H * (cloud ? 0.8 : 0.68)); // the crown lags behind the trunk
    var CW = cloud ? 1.25 : TW; function crown(L, D) { for (var q = 0; q < L.length; q++) { var b = L[q]; blob(x, cc[0] + b[0] * H * CW, cc[1] + b[1] * H, b[2] * H * CW, b[3] * H * (cloud ? 1.15 : 1), D ? LD[q % 3] : LM[q % 3], null, 0); } }
    var SHY = giant ? -0.36 : cloud ? -0.42 : -0.3, AL = H * (giant ? 0.22 : cloud ? 0.29 : 0.28);
    function arm(far) {
      var M = far ? BF : BK, sh = T(far ? -H * 0.05 * TW : H * 0.07 * TW, H * SHY), sw = walk ? Math.sin(t + (far ? 0 : Math.PI)) : 0;
      var idle = [sh[0] + (far ? -0.06 : 0.16) * H + sw * H * 0.1, sh[1] + AL * 1.28 + Math.sin(t + (far ? 1 : 0)) * u], hd = idle;
      if (up > 0) hd = mix(idle, [sh[0] - H * (far ? 0.16 : 0.08), sh[1] - H * 0.4], up);
      if (hit > 0) hd = mix(idle, [sh[0] + H * (far ? 0.44 : 0.54), gy - H * (far ? 0.07 : 0.03)], hit);
      if (recoil > 0) hd = mix(idle, [sh[0] - H * 0.12, sh[1] + H * 0.14], recoil);
      var el = ik(sh, hd, AL, AL, hit > 0.1 ? -1 : 1), ang = Math.atan2(hd[1] - el[1], hd[0] - el[0]);
      tube(x, sh, el, H * 0.11 * TW, H * 0.085 * TW, M); tube(x, el, hd, H * 0.085 * TW, H * 0.06 * TW, M);
      for (var q = -1; q <= 1; q++) { var fa = ang + q * (hit > 0.5 ? 0.8 : 0.55), fln = H * (q ? 0.1 : 0.13); tube(x, hd, [hd[0] + Math.cos(fa) * fln, hd[1] + Math.sin(fa) * fln], H * 0.045 * Math.min(1, TW), 1, M); } // twig fingers
      if (!far && !cloud && !giant) { var lt = mix(sh, el, 0.6); blob(x, lt[0], lt[1] - H * 0.04, H * 0.06 * TW, H * 0.045, LM[1], null, 0); } // a sprig on the arm
      return hd;
    }
    function leg(k2, M) {
      var side = k2 ? 1 : -1, root = T(side * H * 0.07 * TW, -H * 0.02), LB = H * (giant ? 0.085 : 0.13);
      var ft = walk ? step(f + k2 * 0.5, bx + side * H * 0.08 * TW, H * (giant ? 0.14 : 0.2), H * 0.07, gy) : [bx + side * H * 0.14 * TW + (k2 ? hit * H * 0.08 : 0), gy, 0], fp = [ft[0], ft[1] - H * 0.04];
      var kn = ik(root, fp, LB, LB, side > 0 ? -1 : 1);
      tube(x, root, kn, H * 0.14 * TW, H * 0.11 * TW, M); tube(x, kn, fp, H * 0.11 * TW, H * 0.09 * TW, M);
      for (var r = -1; r <= 1; r++) tube(x, [ft[0] + r * H * 0.03, fp[1]], [ft[0] + r * H * 0.1 * TW + side * H * 0.02, ft[1] - (r ? 0 : H * 0.005)], H * 0.06 * TW, 1.5, M); // root toes splay over the ground
    }
    if (!giant) crown([[-0.27, 0.03, 0.17, 0.12], [0.26, 0.04, 0.16, 0.11], [0.02, -0.1, 0.22, 0.13], [-0.12, -0.14, 0.14, 0.1]], true);
    arm(true);
    if (cloud) { tube(x, T(0, H * 0.02), T(0, H * 0.13), H * 0.24 * TW, 2, BK); for (k = 0; k < 4; k++) { var cp = T((k - 1.5) * H * 0.07, H * (0.14 + (k % 2) * 0.03)); blob(x, cp[0] + Math.sin(t + k) * u * 0.6, cp[1], H * (0.07 + (k % 2) * 0.02), H * 0.045, LM[k % 3], null, 0); } } // its roots thin into a wisp of cloud it floats on
    else leg(0, BF);
    if (giant) { // a bottle of a trunk, bulging low and narrowing into a neck
      var bb = T(0, -H * 0.2); blob(x, bb[0], bb[1], H * 0.27, H * 0.24, BK, null, 0);
      tube(x, T(0, -H * 0.02), T(0, -H * 0.42), H * 0.46, H * 0.26, BK); tube(x, T(0, -H * 0.42), T(sway * 0.3, -H * 0.56), H * 0.26, H * 0.2, BK);
    } else {
      tube(x, T(0, H * 0.02), T(0, -H * 0.3), H * 0.34 * TW, H * 0.27 * TW, BK); tube(x, T(0, -H * 0.3), T(sway * 0.3, -H * (cloud ? 0.66 : 0.56)), H * 0.27 * TW, H * 0.18 * TW, BK); // trunk
      tube(x, T(sway * 0.3, -H * (cloud ? 0.6 : 0.5)), T(-H * 0.16 + sway * 0.6, -H * (cloud ? 0.8 : 0.7)), H * 0.08 * TW, H * 0.04, BK); tube(x, T(sway * 0.3, -H * (cloud ? 0.62 : 0.52)), T(H * 0.18 + sway * 0.6, -H * (cloud ? 0.82 : 0.72)), H * 0.08 * TW, H * 0.04, BK); // boughs into the crown
    }
    if (!cloud) leg(1, BK);
    if (giant) { // stubby boughs fanning flat from the neck, teal tufts on their ends, glowing fruit hanging on cords
      var nk = T(sway * 0.3, -H * 0.54), tips = [];
      [-2.75, -2.25, -1.75, -1.3, -0.75].forEach(function (ba, m) { var ln2 = H * (0.17 + (m % 2) * 0.04), tp = [nk[0] + Math.cos(ba) * ln2 * 1.3 + sway * 0.4, nk[1] + Math.sin(ba) * ln2]; tube(x, nk, tp, H * 0.08, H * 0.04, BK); tips.push(tp); });
      tips.forEach(function (tp, m) { blob(x, tp[0], tp[1] - H * 0.02, H * 0.1, H * 0.045, LM[m % 3], null, 0); blob(x, tp[0] + H * 0.04, tp[1] - H * 0.045, H * 0.06, H * 0.03, LM[(m + 1) % 3], null, 0); });
      [0, 2, 4].forEach(function (m) { var fp2 = [tips[m][0] + u, tips[m][1] + H * 0.02], fq = [fp2[0] + Math.sin(t + m) * u * 0.6, fp2[1] + H * 0.07]; gline(x, fp2, fq, '#3a2a22'); blob(x, fq[0], fq[1] + H * 0.025, H * 0.03, H * 0.04, ramp('#ffb24a'), null, 0); px(x, fq[0] - u * 0.5, fq[1] + H * 0.015, '#fff0a8'); });
    } else crown([[-0.17, 0.07, 0.16, 0.11], [0.15, 0.07, 0.17, 0.11], [-0.04, -0.03, 0.19, 0.12], [0.31, -0.03, 0.11, 0.09], [-0.33, -0.05, 0.11, 0.09], [0.12, -0.12, 0.13, 0.09], [-0.1, -0.18, 0.12, 0.08]], false);
    if (cloud) for (k = 0; k < 8; k++) rc(x, cc[0] + ((k * 29) % 11 - 5) * H * 0.05, cc[1] + H * 0.12 + ((i * 3 + k * 7) % 12) * u, 1, 2 * u, k % 2 ? '#9fd8f0' : '#bfe8ff'); // rain falling from its crown
    else if (!giant) for (k = 0; k < 3; k++) { var mb = [cc[0] + (k - 1) * H * 0.22, cc[1] + H * 0.14], ml = H * (0.1 + (k % 2) * 0.06); tube(x, mb, [mb[0] + Math.sin(t + k * 2) * u * 1.5 - sway * 0.3, mb[1] + ml], 1.6, 1, LD[2]); } // moss hanging from the crown
    var GF = giant ? 1.3 : 1, FY = giant ? -0.33 : cloud ? -0.47 : -0.4, MY = giant ? -0.19 : cloud ? -0.37 : -0.3;
    var big = H > 46, e1 = T(H * 0.02 * GF, H * FY), e2 = T(H * 0.105 * GF, H * (FY + 0.005));
    Z(1); tube(x, T(-H * 0.03, H * (FY - 0.05)), T(H * 0.145 * GF, H * (FY - 0.025) + up * H * 0.01), H * 0.065 * Math.min(1, TW + 0.2), H * 0.05, BK); Z(0); // heavy brow ridge
    [e1, e2].forEach(function (e) { rc(x, e[0] - (big ? 2 : 1), e[1] - 1, big ? 4 : 3, big ? 3 : 2, '#160f12'); if (!BLINK && recoil < 0.5) { rc(x, e[0] - (big ? 1 : 0), e[1] - (big ? 1 : 0), 2, 1, EC); px(x, e[0], e[1] - (big ? 1 : 0), '#fff0a8'); } }); // eyes glowing deep in their hollows
    var m0 = T(0, H * MY), m1 = T(H * 0.12 * GF, H * (MY + 0.01));
    if (up > 0.4 || hit > 0) { rc(x, m0[0], m0[1] - u, m1[0] - m0[0] + 1, (giant ? 3.5 : 2.5) * u, '#160f12'); for (k = 0; k < 3; k++) { px(x, m0[0] + 1 + k * 2 * u, m0[1] - u, '#d8ae88'); px(x, m0[0] + 2 + k * 2 * u, m0[1] + 1.4 * u, '#d8ae88'); } } // roaring, splintered teeth
    else if (giant) rc(x, m0[0] + u, m0[1] - u * 0.5, m1[0] - m0[0] - u, u * 1.5, '#160f12'); // a wide hollow of a mouth
    else for (k = 0; k <= 5; k++) { var mp = mix(m0, m1, k / 5); px(x, mp[0], mp[1] + (k % 2), '#160f12'); } // a jagged crack of a mouth
    if (cloud) { for (k = 0; k < 9; k++) { var bp = T(H * (((k * 37) % 9) / 9 * 0.14 - 0.09), -H * (0.03 + k * 0.065)); rc(x, bp[0] - u, bp[1], u * (2 + (k % 3)), Math.max(1, u * 0.7), '#2a2420'); } [[-0.03, -0.22], [0.02, -0.5]].forEach(function (o) { var kn2 = T(H * o[0], H * o[1]); gline(x, [kn2[0] - u * 2, kn2[1] - u], [kn2[0], kn2[1] + u * 0.5], '#2a2420'); gline(x, [kn2[0], kn2[1] + u * 0.5], [kn2[0] + u * 2, kn2[1] - u], '#2a2420'); }); } // the birch's black flecks and the dark chevrons where boughs fell off
    else { var kh = T(-H * 0.07 * GF, -H * 0.12); rc(x, kh[0] - 1, kh[1] - 1, 2, 3, '#160f12'); px(x, kh[0] + 1, kh[1] - 1, BK.hi); } // knot hole
    if (!cloud && !giant) {
      for (k = 0; k < 6; k++) { var ms = T(-H * (0.13 - (k % 3) * 0.02), -H * (0.16 + k * 0.025)); px(x, ms[0], ms[1], k % 2 ? '#5c9e56' : '#86bf68'); } // moss up the shaded side
      for (k = 0; k < 2; k++) { var fu = T(-H * (0.14 + k * 0.01), -H * (0.24 - k * 0.07)); poly(x, [fu[0], fu[1], fu[0] - H * 0.08, fu[1] + u * 0.5, fu[0] - H * 0.065, fu[1] - H * 0.03, fu[0] - H * 0.02, fu[1] - H * 0.035], k ? '#c8a078' : '#d8ae88'); } // shelf fungus
      for (k = 0; k < 5; k++) { var bd = T(H * (0.0 + k * 0.03), H * (MY + 0.02)); tube(x, bd, [bd[0] + Math.sin(t + k) * u * 0.6 - k * u * 0.2, bd[1] + H * (0.07 + (k % 2) * 0.04)], 2, 1, LM[2]); } // a beard of moss
    }
    if (giant) for (k = 0; k < 3; k++) { var rg = T(-H * 0.2, -H * (0.1 + k * 0.08)); rc(x, rg[0], rg[1], H * 0.4, 1, BK.sd); } // rings round the barrel
    Z(1); var hand = arm(false); Z(0);
    if (hit > 0.9 && a > 1) { dust(x, hand[0], gy - u, giant ? 10 : 7, u, bc); for (k = 0; k < 4; k++) rc(x, hand[0] - H * 0.15 + k * H * 0.1, gy, H * 0.06, 1, '#160f12'); } // the ground cracks under the blow
    if (cloud && hit > 0.9 && a > 1) gbolt(x, [cc[0] + H * 0.15, cc[1] + H * 0.1], [hand[0], gy - 1], 17, i); // a bolt called down from its raincloud
    if (recoil > 0 || a > 0.5 || up > 0.8) for (k = 0; k < 6; k++) { var lf = [cc[0] + ((k * 37) % 13 - 6) * H * 0.05, cc[1] + H * 0.12 + ((k * 11 + i * 5) % 9) * u * 1.5]; px(x, lf[0], lf[1], LC[k % 3]); px(x, lf[0] + 1, lf[1] + 1, LC[(k + 1) % 3]); } // leaves shaken loose
  }

  // trembling bush: a round shrub of leaf clusters on twig legs, beady eyes peering out of a gap in the leaves and red
  // berries; it shivers, scurries on its twigs, bristles up as it crouches, then bursts forward shedding leaves
  function bush(x, P, W, H, anim, i, n) {
    var gy = H + 1, u = H / 24, f = i / n, t = f * 6.283, a = atkK(anim, i), walk = anim === 'walk', k;
    var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? Math.min(1, -a) : 0;
    var TG = ramp('#624034'), TF = ramp('#352322'), L0 = ramp('#1e4a32'), L1 = ramp('#3f804c'), L2 = ramp('#5c9e56');
    G.tex[matId(TG)] = 6; G.tex[matId(L0)] = 7; G.tex[matId(L1)] = 7; G.tex[matId(L2)] = 7;
    var shiver = (anim === 'idle' && i % 4 < 2 ? (i % 2 ? 0.7 : -0.7) : 0) + (up > 0 ? (i % 2 ? 1 : -1) * up * u : 0); // it trembles, hardest as it winds up
    var hop = walk ? Math.abs(Math.sin(t * 2)) * u * 1.5 : 0, rx = H * 0.36 * (1 + up * 0.12), ry = H * 0.3 * (1 - up * 0.15 + hit * 0.05), legL = H * 0.14 * (1 - up * 0.45);
    var bc = [W * 0.42 + hit * H * 0.3 - recoil * H * 0.08 + shiver, gy - legL - ry * 0.8 - hop];
    for (k = 0; k < 4; k++) { // four twig legs, the pairs stepping out of phase; they trail as it pounces
      var side = k % 2 ? 1 : -1, far = k < 2, root = [bc[0] + side * rx * 0.4 + (far ? -u : u), bc[1] + ry * 0.7];
      var ft = walk ? step(f + (k === 0 || k === 3 ? 0 : 0.5), bc[0] + side * rx * 0.5, H * 0.14, H * 0.06, gy) : [bc[0] + side * rx * (0.55 + up * 0.2) - hit * H * 0.14, gy, 0];
      var kn = ik(root, ft, legL * 0.65 + 1, legL * 0.65 + 1, side > 0 ? -1 : 1);
      tube(x, root, kn, H * 0.045, H * 0.035, far ? TF : TG); tube(x, kn, ft, H * 0.035, 1.5, far ? TF : TG);
    }
    var B = [[-0.5, 0.15, 0.55, 0.6, L0], [0.45, 0.15, 0.55, 0.6, L0], [0, -0.35, 0.6, 0.55, L0], [-0.3, 0.1, 0.55, 0.55, L1], [0.32, 0.12, 0.5, 0.55, L1], [0.02, -0.15, 0.6, 0.55, L1], [0.05, 0.32, 0.55, 0.4, L1], [-0.2, -0.38, 0.4, 0.35, L2], [0.28, -0.4, 0.36, 0.32, L2]];
    for (k = 0; k < B.length; k++) { var b = B[k]; blob(x, bc[0] + b[0] * rx, bc[1] + b[1] * ry, b[2] * rx, b[3] * ry, b[4], null, 0); }
    for (k = 0; k < 9; k++) { var ba = -3.0 + k * 0.48, bb = [bc[0] + Math.cos(ba) * rx * 0.92, bc[1] + Math.sin(ba) * ry * 0.92]; blob(x, bb[0], bb[1], H * 0.06, H * 0.05, k % 3 ? L1 : L2, null, 0); } // leaf clumps on the rim
    var br = 0.12 + up * 0.88 + hit * 0.5;
    for (k = 0; k < 6; k++) { var an = -2.9 + k * 0.62, r0 = [bc[0] + Math.cos(an) * rx * 0.85, bc[1] + Math.sin(an) * ry * 0.85]; tube(x, r0, [r0[0] + Math.cos(an) * H * 0.09 * br, r0[1] + Math.sin(an) * H * 0.09 * br], 1.5, 1, TG); } // twigs bristle out
    var eg = [bc[0] + rx * 0.32, bc[1] - ry * 0.05]; rc(x, eg[0] - 2.2 * u, eg[1] - 1.2 * u, 5.5 * u, 2.8 * u, '#0b1f1a'); // a dark gap in the leaves
    eye(x, eg[0] - 1.2 * u, eg[1] - 0.5 * u, '#ffd36b', true); eye(x, eg[0] + 1.4 * u, eg[1] - 0.5 * u, '#ffd36b', true);
    var BR = [[-0.45, 0.25], [0.1, 0.42], [-0.12, -0.5], [0.6, -0.15], [-0.62, -0.18], [0.42, 0.38]];
    for (k = 0; k < BR.length; k++) { var bp = [bc[0] + BR[k][0] * rx, bc[1] + BR[k][1] * ry]; rc(x, bp[0], bp[1], 2, 2, '#c4323a'); px(x, bp[0], bp[1], '#ef5a45'); } // berries
    if (hit > 0.5 || recoil > 0) for (k = 0; k < 7; k++) { var lp = [bc[0] - rx * (0.7 + (k % 3) * 0.3) * (hit > 0 ? 1 : -0.4), bc[1] - ry * 0.8 + ((k * 13 + i * 3) % 11) * u * 1.4]; px(x, lp[0], lp[1], k % 2 ? '#5c9e56' : '#86bf68'); px(x, lp[0] + 1, lp[1] - 1, '#3f804c'); } // shed leaves
    if (hit > 0.9) speed(x, bc[0] - rx * 1.1, bc[1], H * 0.25, 2 * u);
  }
  // toxic mushroom: a squat stem with a glowing-eyed face under a spotted dome cap, gills beneath the rim, a bulbous foot;
  // spores drift up from the gills; it squats, trembling, then springs up and blasts a cloud of spores forward
  function shroom(x, P, W, H, anim, i, n) {
    var gy = H + 1, u = H / 24, f = i / n, t = f * 6.283, a = atkK(anim, i), walk = anim === 'walk', k;
    var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? Math.min(1, -a) : 0;
    var ST = ramp('#d6dee7'), CAP = ramp('#7c41a8'), GL = ramp('#36195a');
    var hp = walk ? Math.abs(Math.sin(t * 2)) : 0, land = walk ? Math.max(0, 1 - hp * 3) : 0;
    var sq = 1 - up * 0.26 + hit * 0.14 - land * 0.12 + (anim === 'idle' ? Math.sin(t) * 0.03 : 0) - recoil * 0.1, wd = 1 / Math.sqrt(sq);
    var cx = W * 0.45 + hit * H * 0.04 - recoil * H * 0.06 + (up > 0.3 ? (i % 2 ? 1 : -1) * u * 0.6 : 0), base = gy - hp * u * 3, tilt = (hit * 0.06 - recoil * 0.08 - up * 0.03) * H + (walk ? Math.sin(t * 2) * u * 0.5 : 0);
    blob(x, cx - H * 0.1 * wd, base - H * 0.04, H * 0.08 * wd, H * 0.05, ramp(ST.sd), null, 0); // far foot
    tube(x, [cx, base - H * 0.08], [cx + tilt, base - H * 0.42 * sq], H * 0.3 * wd, H * 0.22 * wd, ST); // stem
    blob(x, cx, base - H * 0.1, H * 0.18 * wd, H * 0.11 * sq, ST, null, 0); blob(x, cx + H * 0.1 * wd, base - H * 0.04, H * 0.08 * wd, H * 0.05, ST, null, 0); // bulbous foot, near foot
    var cp = [cx + tilt * 1.2, base - H * 0.56 * sq], crx = H * 0.44 * wd, cry = H * 0.24 * sq;
    blob(x, cp[0], cp[1], crx, cry, CAP, null, 0); // cap
    blob(x, cp[0], cp[1] + cry * 0.75, crx * 0.92, cry * 0.3, GL, null, 0); // its underside
    for (k = -5; k <= 5; k++) rc(x, cp[0] + k * crx * 0.15, cp[1] + cry * 0.62, 1, cry * 0.32, '#552a80'); // gills
    var SP = [[-0.62, -0.1, 2], [-0.3, -0.55, 3], [0.15, -0.68, 2], [0.48, -0.35, 3], [0.05, -0.2, 3], [-0.25, 0.12, 2], [0.7, 0.05, 2]];
    for (k = 0; k < SP.length; k++) { var s0 = [cp[0] + SP[k][0] * crx, cp[1] + SP[k][1] * cry], sz = SP[k][2] * u * 0.7 + 0.5; rc(x, s0[0], s0[1], sz + 0.5, sz, '#bfe08e'); px(x, s0[0], s0[1] + sz, '#86bf68'); } // glowing spots
    var fy = cp[1] + cry * 1.3;
    eye(x, cp[0] + H * 0.01, fy, '#bfe08e', true); eye(x, cp[0] + H * 0.11, fy, '#bfe08e', true);
    if (up > 0.3 || hit > 0) rc(x, cp[0] + H * 0.05, fy + 2.5 * u, 2 * u, (hit > 0 ? 2 : 1.5) * u, '#2e0b14'); else rc(x, cp[0] + H * 0.045, fy + 2.5 * u, 2.5 * u, 1, '#2e0b14');
    for (k = 0; k < 6; k++) { var sy = ((i * 2 + k * 5) % 14) / 14; px(x, cp[0] + (k - 2.5) * crx * 0.32 + Math.sin(t + k) * u, cp[1] + cry - sy * H * 0.62, k % 2 ? '#b067d4' : '#bfe08e'); } // drifting spores
    if (up > 0.5) for (k = 0; k < 4; k++) px(x, cp[0] + (k - 1.5) * crx * 0.4, cp[1] - cry - u * (1 + k % 2), '#bfe08e');
    if (hit > 0) { var sx0 = cp[0] + crx * 0.6; glow(x, [['e', sx0 + H * 0.16 * hit, cp[1] + cry * 0.3, H * (0.08 + 0.08 * hit), H * (0.07 + 0.05 * hit)], ['e', sx0 + H * 0.4 * hit, cp[1] - cry * 0.1, H * 0.1 * hit + 1, H * 0.08 * hit + 1], ['e', sx0 + H * 0.3 * hit, cp[1] + cry * 0.95, H * 0.07 * hit + 1, H * 0.06 * hit + 1]], ['#bfe08e', '#86bf68', '#7c41a8', '#552a80'], i, true); } // the spore blast
  }
  // carnivorous bloom: broad leaves splayed on the ground, a thick curving stem and a big flower whose two rows of petals
  // ring a toothed throat; it coils back with its petals shut, then lunges and snaps, petals flared, pollen trailing
  function bloom(x, P, W, H, anim, i, n) {
    var gy = H + 1, u = H / 24, f = i / n, t = f * 6.283, a = atkK(anim, i), walk = anim === 'walk', k, q;
    var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? Math.min(1, -a) : 0;
    var STM = ramp('#3f804c'), bx = W * 0.3 + (walk ? Math.sin(t * 2) * u : 0), ws = walk ? Math.sin(t * 2) * 0.15 : 0;
    var hd = [bx + H * (0.22 - up * 0.2 + hit * 0.66) - recoil * H * 0.12 + Math.sin(t) * u, gy - H * (0.66 + up * 0.06 - hit * 0.2 - recoil * 0.06) + Math.cos(t) * u * 0.6];
    leafP(x, [bx - H * 0.04, gy - H * 0.03], Math.PI + 0.35 + ws, H * 0.32, H * 0.07, '#1e4a32', '#143226'); leafP(x, [bx + H * 0.03, gy - H * 0.04], -0.5 - ws, H * 0.28, H * 0.065, '#1e4a32', '#143226'); // leaves behind
    var c1 = mix([bx - H * 0.14, gy - H * 0.32], mix([bx, gy], hd, 0.33), hit), c2 = mix([hd[0] - H * (0.3 - up * 0.15), hd[1] + H * 0.22], mix([bx, gy], hd, 0.7), hit);
    var SP = stalk(x, [bx, gy - H * 0.04], [hd[0] - H * 0.06, hd[1] + H * 0.04], c1, c2, H * 0.12, H * 0.07, STM, 9);
    leafP(x, SP[3], -2.2 + Math.sin(t) * 0.1, H * 0.16, H * 0.045, '#3f804c', '#1e4a32'); leafP(x, SP[5], -0.3 + Math.sin(t + 1) * 0.1, H * 0.14, H * 0.04, '#3f804c', '#1e4a32');
    leafP(x, [bx - H * 0.02, gy - H * 0.02], Math.PI - 0.15 - ws, H * 0.26, H * 0.07, '#3f804c', '#1e4a32'); leafP(x, [bx + H * 0.02, gy - H * 0.02], 0.1 + ws, H * 0.3, H * 0.07, '#3f804c', '#1e4a32'); // leaves in front
    var op = hit > 0 ? 1 : up > 0 ? 0.25 : recoil > 0 ? 0.15 : 0.5 + Math.sin(t * 2) * 0.08, fo = hit > 0 ? 1.2 : up > 0 ? 0.75 : recoil > 0 ? 0.7 : 1;
    var RX = H * 0.15 * fo, RY = H * 0.27 * fo, NP = 7, spin = 0.3;
    function petal(k2, col, sc) {
      var th = k2 / NP * 6.283 + spin, d = 0.3, pts = [], R2 = [[0.3, -d], [0.75, -d * 1.25], [1.05, -d * 0.4], [1.08, 0], [1.05, d * 0.4], [0.75, d * 1.25], [0.3, d]];
      for (var r = 0; r < R2.length; r++) { var rr = R2[r][0] * sc, an = th + R2[r][1]; pts.push(hd[0] + Math.cos(an) * rr * RX, hd[1] + Math.sin(an) * rr * RY); }
      poly(x, pts, col);
    }
    for (k = 0; k < NP; k++) petal(k + 0.5, '#7c41a8', 0.92); // back row between the front petals
    for (k = 0; k < NP; k++) petal(k, '#ff6fc8', 1);
    for (k = 0; k < NP; k++) { var th = k / NP * 6.283 + spin; for (q = 0; q < 4; q++) px(x, hd[0] + Math.cos(th) * (0.4 + q * 0.15) * RX, hd[1] + Math.sin(th) * (0.4 + q * 0.15) * RY, '#b067d4'); px(x, hd[0] + Math.cos(th + 0.15) * 0.72 * RX, hd[1] + Math.sin(th + 0.15) * 0.72 * RY, '#bfe08e'); } // veins and toxic spots
    var tr = [hd[0] + RX * 0.05, hd[1]], trx = RX * (0.3 + op * 0.25), tyr = RY * (0.22 + op * 0.2), TP = [];
    for (k = 0; k < 12; k++) TP.push(tr[0] + Math.cos(k / 12 * 6.283) * trx, tr[1] + Math.sin(k / 12 * 6.283) * tyr);
    fpoly(x, TP, ['#561424', '#2e0b14', '#160f12']); // the throat
    if (op > 0.35) for (k = 0; k < 10; k++) { var an3 = k / 10 * 6.283, tq = [tr[0] + Math.cos(an3) * trx * 0.8, tr[1] + Math.sin(an3) * tyr * 0.8]; px(x, tq[0], tq[1], '#f4f7fa'); if (H > 46) px(x, tq[0] - Math.cos(an3), tq[1] - Math.sin(an3), '#d6dee7'); } // a ring of teeth
    else for (k = 0; k < 4; k++) px(x, tr[0] + (k - 1.5) * 1.2, tr[1] - (k % 2), '#ffd36b'); // stamens peek out
    for (k = 0; k < 5; k++) { var py = ((i * 2 + k * 7) % 15) / 15; px(x, hd[0] + (k - 2) * RX * 0.6 + Math.sin(t + k) * u * 1.5, hd[1] - RY * 0.8 - py * H * 0.35, k % 2 ? '#fff0a8' : '#bfe08e'); } // pollen
    if (hit > 0.9) speed(x, hd[0] - RX * 1.3, hd[1], H * 0.3, 2.5 * u);
  }
  // poison sea anemone: a striped column on a rock, a crown of stinging tentacles swaying in the current round a mouth
  // disc; it pulls its crown in tight, then lashes the front tentacles out at full length, stings sparking at the tips
  function anemone(x, P, W, H, anim, i, n) {
    var gy = H + 1, u = H / 24, f = i / n, t = f * 6.283, a = atkK(anim, i), walk = anim === 'walk', k, q;
    var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? Math.min(1, -a) : 0, pull = Math.max(up, recoil);
    var ROCK = ramp('#425068'), COL = ramp('#552a80'), DISC = ramp('#b067d4'), NT = 11;
    G.tex[matId(ROCK)] = 3;
    var cx = W * 0.4 + (walk ? Math.sin(t) * u : 0), sq = 1 - up * 0.18 + hit * 0.1 - recoil * 0.1, sway = Math.sin(t) * u * 1.2 + hit * H * 0.05;
    var base = [cx, gy - H * 0.12], top = [cx + sway, gy - H * 0.46 * sq];
    function tent(k2, back) {
      var ph = k2 / NT * 6.283, side = Math.cos(ph), pts = [[top[0] + side * H * 0.16, top[1] + Math.sin(ph) * H * 0.045]], seg = H * (0.34 + ((k2 * 7) % 5) * 0.03) / 5;
      var ang = -Math.PI / 2 + side * 0.75, cu = Math.sin(t + k2 * 0.8) * 0.3 + side * 0.22, ls = 1; // swaying, the tips drooping outward
      if (pull > 0) { ang = -Math.PI / 2 + side * (0.9 - pull * 0.6); cu = -side * 0.45 * pull; ls = 1 - pull * 0.35; } // curled in
      if (hit > 0 && side > -0.3) { ang = mix([-Math.PI / 2 + side * 0.9, 0], [-0.15 + ((k2 % 3) - 1) * 0.18, 0], hit)[0]; cu = 0.03; ls = 1 + hit * 0.9; } // lashed out at the target
      for (var s = 1; s <= 5; s++) { var th = ang + cu * s, p0 = pts[s - 1]; pts.push([p0[0] + Math.cos(th) * seg * ls, p0[1] + Math.sin(th) * seg * ls]); }
      var M = ramp(back ? '#7c41a8' : k2 % 2 ? '#ff6fc8' : '#b067d4');
      for (s = 0; s < 5; s++) tube(x, pts[s], pts[s + 1], Math.max(1, H * (0.07 - s * 0.011)), Math.max(1, H * (0.07 - (s + 1) * 0.011)), M);
      px(x, pts[5][0], pts[5][1], '#bfe08e');
      return pts[5];
    }
    blob(x, cx - H * 0.2, gy - H * 0.05, H * 0.16, H * 0.07, ROCK, null, 0); blob(x, cx + H * 0.06, gy - H * 0.08, H * 0.26, H * 0.1, ROCK, null, 0); // rocks
    for (k = 0; k < NT; k++) if (Math.sin(k / NT * 6.283) < 0) tent(k, true);
    tube(x, base, top, H * 0.26, H * 0.36, COL); // column, flaring to the crown
    for (k = 0; k < 4; k++) for (q = 1; q < 9; q++) { var sp = mix(base, top, q / 9); px(x, sp[0] + (k - 1.5) * H * 0.065, sp[1], '#7c41a8'); } // stripes
    blob(x, top[0], top[1] - H * 0.01, H * 0.22, H * 0.065, DISC, null, 0); // mouth disc
    rc(x, top[0] - H * 0.05, top[1] - H * 0.015, H * 0.1, hit > 0 || up > 0.5 ? 2 : 1, '#2e0b14');
    var tips = []; for (k = 0; k < NT; k++) if (Math.sin(k / NT * 6.283) >= 0) tips.push(tent(k, false));
    if (hit > 0) for (k = 0; k < tips.length; k++) if (tips[k][0] > top[0] + H * 0.1) { px(x, tips[k][0] + 1, tips[k][1], '#fff0a8'); px(x, tips[k][0] + 2, tips[k][1] - 1, '#bfe08e'); px(x, tips[k][0] + 2, tips[k][1] + 1, '#bfe08e'); } // stings
    for (k = 0; k < 4; k++) { var by = ((i * 2 + k * 6) % 16) / 16; px(x, top[0] + (k - 1.5) * H * 0.12 + Math.sin(t + k) * u, top[1] - H * 0.1 - by * H * 0.5, '#bff8ff'); } // bubbles
  }
  // vines, one build each. The tangled vine is a ball of looping stalks rolling on tendril legs, a glowing spirit eye
  // peering out through the tangle, and it lashes a tendril out like a whip. The thorn vine is a bramble rose: a thick
  // thorny stalk, thorned whip arms ending in buds, and a crimson bloom whose petals peel apart into a toothed maw. The
  // toxic seaweed grips a rock with its holdfast, sickly kelp blades waving round a stalk crowned by a bloated air
  // bladder with one slit eye; it swells, then spits a stream of toxic bubbles.
  function vine(x, P, W, H, anim, i, n) {
    var nm = P.name || '';
    return /해초/.test(nm) ? kelp(x, P, W, H, anim, i, n) : /가시/.test(nm) ? rose(x, P, W, H, anim, i, n) : tangle(x, P, W, H, anim, i, n);
  }
  function tangle(x, P, W, H, anim, i, n) {
    var gy = H + 1, u = H / 24, f = i / n, t = f * 6.283, a = atkK(anim, i), walk = anim === 'walk', k, q;
    var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? Math.min(1, -a) : 0;
    var VM = ramp('#3f804c'), VB = ramp('#2c6440'), VD = ramp('#1e4a32'), R = H * 0.27, bob = walk ? Math.abs(Math.sin(t * 2)) * u * 1.5 : Math.sin(t) * u * 0.5;
    var c0 = [W * 0.38 + (walk ? Math.sin(t) * u : 0) - up * H * 0.06 + hit * H * 0.05 - recoil * u * 2, gy - H * 0.37 - bob + up * u * 1.5], rot = walk ? -f * 6.283 : Math.sin(t) * 0.12; // it rolls as it goes
    for (k = 0; k < 4; k++) { // tendril legs
      var la = 1.0 + k * 0.38, l0 = [c0[0] + Math.cos(la) * R * 0.7, c0[1] + Math.sin(la) * R * 0.7], ft = walk ? step(f + k * 0.25, c0[0] + (1.5 - k) * H * 0.1, H * 0.12, H * 0.05, gy) : [c0[0] + (1.5 - k) * H * 0.15, gy, 0];
      stalk(x, l0, [ft[0], ft[1] - 1], [l0[0] + (1.5 - k) * H * 0.06, l0[1] + H * 0.04], [ft[0] + (1.5 - k) * H * 0.02, ft[1] - H * 0.1], H * 0.045, H * 0.022, k % 2 ? VD : VB, 4);
    }
    function loops(front) { // the ball: six stalks wound round it like a basket, the half facing away drawn first
      for (var j = 0; j < 6; j++) {
        var ph = rot + j * 0.52, kq = 0.32 + (j % 3) * 0.12, cph = Math.cos(ph), sph = Math.sin(ph), rr = R * (0.9 + (j % 2) * 0.12), pv = null;
        for (q = 0; q <= 14; q++) {
          var th = q / 14 * 6.283 + j, lx = Math.cos(th) * rr, ly = Math.sin(th) * rr * kq, pt = [c0[0] + lx * cph - ly * sph, c0[1] + lx * sph + ly * cph], fr = Math.sin(th) > 0;
          if (pv && fr === front) tube(x, pv, pt, H * 0.045, H * 0.045, front ? (j % 2 ? VM : VB) : VD);
          pv = pt;
        }
      }
    }
    loops(false);
    var er = R * 0.42, sh2 = recoil > 0.3 || BLINK; // a spirit eye glowing in the heart of the tangle
    for (var yy = -er; yy <= er; yy++) for (var xx = -er; xx <= er; xx++) { var d2 = (xx * xx + yy * yy) / (er * er); if (d2 <= 1) px(x, c0[0] + xx, c0[1] + yy, d2 > 0.6 ? '#86bf68' : d2 > 0.25 ? '#bfe08e' : '#f0fac8'); }
    if (sh2) rc(x, c0[0] - er * 0.6, c0[1], er * 1.2, 1, '#1e4a32'); else { rc(x, c0[0] + er * 0.15, c0[1] - er * 0.55, Math.max(1, er * 0.35), er * 1.1, '#1e4a32'); px(x, c0[0] - er * 0.3, c0[1] - er * 0.4, '#ffffff'); }
    loops(true);
    [[-2.3, '#3f804c'], [-0.9, '#5c9e56'], [0.5, '#3f804c'], [2.6, '#5c9e56']].forEach(function (o, m) { var lp = [c0[0] + Math.cos(o[0] + rot) * R, c0[1] + Math.sin(o[0] + rot) * R * 0.95]; leafP(x, lp, o[0] + rot + Math.sin(t + m) * 0.15, H * 0.1, H * 0.035, o[1], '#1e4a32'); }); // leaves sprouting from the tangle
    for (k = 0; k < 3; k++) { var fw = [c0[0] + Math.cos(k * 2.1 + rot + 0.4) * R * 0.9, c0[1] + Math.sin(k * 2.1 + rot + 0.4) * R * 0.85]; px(x, fw[0], fw[1], '#f4f7fa'); px(x, fw[0] + 1, fw[1], '#fff0a8'); } // tiny white flowers
    var wh = [c0[0] + H * (0.12 - up * 0.3 + hit * 0.75), c0[1] - H * (0.16 + up * 0.18 - hit * 0.22) + Math.sin(t) * u], w0 = [c0[0] + R * 0.6, c0[1] - R * 0.5];
    var WP = stalk(x, w0, wh, [w0[0] + H * 0.08, w0[1] - H * 0.1], [wh[0] - H * (0.12 - hit * 0.1), wh[1] + H * (0.02 - hit * 0.05)], H * 0.05, H * 0.025, VM, 6); // a whip of a tendril
    if (hit < 0.6) curl(x, wh, -1.2 + Math.sin(t) * 0.3, H * 0.04, VM); else leafP(x, wh, Math.atan2(wh[1] - WP[4][1], wh[0] - WP[4][0]), H * 0.1, H * 0.04, '#5c9e56', '#1e4a32');
    if (hit > 0.9) { speed(x, wh[0] - H * 0.2, wh[1], H * 0.3, 2.5 * u); for (k = 0; k < 4; k++) px(x, wh[0] + Math.cos(k * 1.6) * H * 0.06, wh[1] + Math.sin(k * 1.6) * H * 0.06, k % 2 ? '#86bf68' : '#5c9e56'); } // the crack of the whip, leaves flying
  }
  function rose(x, P, W, H, anim, i, n) {
    var gy = H + 1, u = H / 24, f = i / n, t = f * 6.283, a = atkK(anim, i), walk = anim === 'walk', k, q;
    var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? Math.min(1, -a) : 0;
    var VM = ramp('#1e4a32'), VB = ramp('#143226'), TH = '#d8ae88', bx = W * 0.3 + (walk ? Math.sin(t * 2) * u * 0.6 : 0);
    var hd = [bx + H * (0.24 - up * 0.3 + hit * 0.82) - recoil * H * 0.1 + Math.sin(t) * u * 1.5, gy - H * (0.74 + up * 0.12 - hit * 0.3 - recoil * 0.1) + Math.cos(t * 0.5) * u];
    var s1 = [bx - H * 0.24 + Math.sin(t + 1) * u * 1.5, gy - H * (0.46 + up * 0.08)], s2 = [bx + H * 0.12 + Math.sin(t + 2) * u * 1.5, gy - H * (0.36 + up * 0.06)]; // two thorned whip arms behind, a bud on each
    var B1 = stalk(x, [bx - H * 0.05, gy - H * 0.03], s1, [bx - H * 0.1, gy - H * 0.2], [s1[0] + H * 0.12, s1[1] + H * 0.12], H * 0.07, H * 0.035, VB, 6);
    var B2 = stalk(x, [bx + H * 0.02, gy - H * 0.03], s2, [bx + H * 0.14, gy - H * 0.14], [s2[0] - H * 0.06, s2[1] + H * 0.12], H * 0.065, H * 0.03, VB, 6);
    [B1, B2].forEach(function (B, m) { spikes(x, B, function () { return H * 0.03; }, function () { return H * 0.05; }, '#b98a68', 1, 5, 2); var tp = B[6]; leafP(x, tp, m ? 0.3 : 2.9, H * 0.05, H * 0.03, '#1e4a32', null); blob(x, tp[0] + (m ? 1 : -1) * u, tp[1] - u, H * 0.035, H * 0.045, ramp('#8a1f2e'), null, 0); }); // buds
    for (k = 0; k < 4; k++) tube(x, [bx + (k - 1.5) * H * 0.07, gy - H * 0.04], [bx + (k - 1.5) * H * 0.16 + (walk ? Math.sin(t * 2 + k) * u : 0), gy], H * 0.06, 1.5, k % 2 ? VB : VM); // roots
    blob(x, bx, gy - H * 0.05, H * 0.12, H * 0.06, VM, null, 0); // the knot the stalks grow from
    var c1 = mix([bx - H * 0.12, gy - H * 0.36], mix([bx, gy], hd, 0.33), hit), c2 = mix([hd[0] - H * 0.3 * (1 - up * 0.5), hd[1] + H * 0.26], mix([bx, gy], hd, 0.72), hit);
    var MP = stalk(x, [bx, gy - H * 0.04], hd, c1, c2, H * 0.11, H * 0.06, VM, 10);
    spikes(x, MP, function (k2) { return H * (0.055 - k2 * 0.003); }, function () { return H * 0.08; }, TH, 1, 9, 2); spikes(x, MP.slice().reverse(), function (k2) { return H * (0.03 + k2 * 0.003); }, function () { return H * 0.07; }, TH, 2, 9, 2); // thorns
    [[3, Math.PI + 0.8], [6, -0.8]].forEach(function (o) { var lb = MP[o[0]]; for (k = 0; k < 3; k++) leafP(x, lb, o[1] + (k - 1) * 0.45, H * (0.09 - Math.abs(k - 1) * 0.02), H * 0.035, k === 1 ? '#2c6440' : '#1e4a32', '#143226'); }); // rose leaves in threes
    var d = Math.atan2(MP[10][1] - MP[8][1], MP[10][0] - MP[8][0]), cd = Math.cos(d), sd = Math.sin(d), s = H * 0.14;
    function R(dx, dy) { return [hd[0] + dx * cd - dy * sd, hd[1] + dx * sd + dy * cd]; }
    var op = hit > 0 ? 0.9 + 0.1 * Math.sin(i) : up > 0.5 ? 0.5 : recoil > 0 ? 0.35 : 0.06 + Math.max(0, Math.sin(t * 2)) * 0.1;
    for (k = -1; k <= 1; k++) leafP(x, R(-s * 0.5, 0), d + Math.PI + k * 0.7, s * 1.0, s * 0.25, '#1e4a32', null); // sepals
    var MQ = []; for (k = 0; k < 12; k++) { var mq = R(s * 0.25 + Math.cos(k / 12 * 6.283) * s * 0.7, Math.sin(k / 12 * 6.283) * s * (0.12 + op * 0.55)); MQ.push(mq[0], mq[1]); }
    if (op > 0.15) { fpoly(x, MQ, ['#561424', '#2e0b14', '#160f12']); for (k = 0; k < 5; k++) { var tt = R(-s * 0.15 + k * s * 0.22, -s * (0.1 + op * 0.45)), bt = R(-s * 0.1 + k * s * 0.22, s * (0.1 + op * 0.45)); px(x, tt[0], tt[1] + 1, '#f4f7fa'); px(x, bt[0], bt[1] - 1, '#f4f7fa'); } } // the maw at the bloom's heart, a ring of teeth
    var PC = ['#5a0e1a', '#8a1f2e', '#c4323a'];
    for (var sg = -1; sg <= 1; sg += 2) for (k = 2; k >= 0; k--) { // petals cupped in two lips, the outer ones darkest, peeling back as it opens
      var pa = d + sg * (0.25 + k * 0.38 + op * (0.5 + k * 0.2)), pb = R(-s * 0.45, sg * s * 0.1);
      leafP(x, pb, pa, s * (1.25 - k * 0.12), s * (0.5 - k * 0.05), PC[2 - k], k ? null : '#e05060');
    }
    if (op < 0.4) { var sc = R(s * 0.1, -s * 0.05); for (k = 0; k < 7; k++) { var sa = k * 0.9, sr = s * (0.08 + k * 0.045); px(x, sc[0] + Math.cos(sa) * sr, sc[1] + Math.sin(sa) * sr * 0.7, '#5a0e1a'); } } // the swirl of a closed rose
    if (hit > 0.9) { speed(x, hd[0] - s * 1.4, hd[1], H * 0.3, 2.5 * u); for (k = 0; k < 4; k++) px(x, hd[0] - s * (1 + k * 0.4), hd[1] + ((k * 5) % 7 - 3) * u, k % 2 ? '#c4323a' : '#8a1f2e'); } // petals torn loose
  }
  function kelp(x, P, W, H, anim, i, n) {
    var gy = H + 1, u = H / 24, f = i / n, t = f * 6.283, a = atkK(anim, i), walk = anim === 'walk', k, q;
    var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? Math.min(1, -a) : 0;
    var VM = ramp('#3f804c'), VB = ramp('#2c6440'), BL = '#9a5ac0', bx = W * 0.32 + (walk ? Math.sin(t * 2) * u * 0.6 : 0), RK = ramp('#56657e'); G.tex[matId(RK)] = 3;
    for (k = 0; k < 3; k++) { // long kelp blades behind, waving in the current, purple bladders where they branch
      var fb = [bx + (k - 1) * H * 0.1, gy - H * 0.08], FP = [];
      for (q = 0; q <= 8; q++) FP.push([fb[0] + Math.sin(t - q * 0.7 + k * 1.7) * H * 0.06 * q / 8 + (k - 1) * H * 0.1 * q / 8, fb[1] - H * (0.6 + (k % 2) * 0.16) * q / 8]);
      ribbon(x, FP, H * 0.07, k % 2 ? '#3a7a3a' : '#4a9a4a');
      for (q = 1; q < 8; q += 2) px(x, FP[q][0], FP[q][1], '#7c41a8'); // sickly purple spots along the blade
      blob(x, FP[2][0], FP[2][1], H * 0.03 + 0.5, H * 0.03 + 0.5, ramp(BL), null, 0);
    }
    hewn(x, [bx, gy - H * 0.05], H * 0.17, H * 0.07, 0.05, RK, 5, CUT.rough); // the rock it grips
    for (k = 0; k < 5; k++) { var hf = [bx + (k - 2) * H * 0.07, gy - H * 0.06 + Math.abs(k - 2) * u]; tube(x, [bx, gy - H * 0.1], hf, H * 0.045, H * 0.02, k % 2 ? VB : VM); } // the holdfast's root claws over it
    var sw = up ? 1 - up * 1.8 : hit ? 1 + hit * 0.5 : 1, hd = [bx + H * (0.08 - up * 0.18 + hit * 0.4) + Math.sin(t) * u * 2 - recoil * H * 0.08, gy - H * (0.72 + up * 0.06 - hit * 0.12) + Math.cos(t) * u];
    var MP = stalk(x, [bx, gy - H * 0.1], hd, [bx - H * 0.1, gy - H * 0.35], [hd[0] - H * 0.15, hd[1] + H * 0.25], H * 0.07, H * 0.05, VM, 8); // the stalk
    for (k = 0; k < 2; k++) { var lb = MP[3 + k * 2], LP = []; for (q = 0; q <= 4; q++) LP.push([lb[0] + (k ? 1 : -1) * H * 0.05 * q + Math.sin(t - q + k) * u, lb[1] - H * 0.03 * q + q * q * u * 0.3]); ribbon(x, LP, H * 0.045, k ? '#4a9a4a' : '#3a7a3a'); } // side blades
    var br = H * (0.12 + up * 0.05 - hit * 0.03) * (1 + Math.sin(t * 2) * 0.03), bc = [hd[0] + H * 0.02, hd[1] - br * 0.7]; // the bladder swells as it draws breath
    blob(x, bc[0], bc[1], br * 1.05, br, ramp(BL), null, 0);
    for (k = 0; k < 4; k++) { var va = -2.6 + k * 0.55; gline(x, [bc[0] + Math.cos(va) * br * 0.3, bc[1] + Math.sin(va) * br * 0.3], [bc[0] + Math.cos(va) * br * 0.85, bc[1] + Math.sin(va) * br * 0.85], '#5a2a7a'); } // veins
    var ex = bc[0] + br * 0.35, ey = bc[1] + br * 0.05;
    if (BLINK || recoil > 0.3) rc(x, ex - br * 0.35, ey, br * 0.7, 1, '#2e0b14'); else { for (k = 0; k < 9; k++) { var ea = k / 9 * 6.283; px(x, ex + Math.cos(ea) * br * 0.32, ey + Math.sin(ea) * br * 0.26, '#ffd36b'); } rc(x, ex - br * 0.25, ey - br * 0.18, br * 0.5, br * 0.36, '#ffd36b'); rc(x, ex - u * 0.5, ey - br * 0.2, Math.max(1, u), br * 0.4, '#2e0b14'); } // one slit eye
    for (k = 0; k < 3; k++) rc(x, bc[0] - br * 0.4 + k * br * 0.4, bc[1] + br * 0.85, 1, u * (1 + ((i + k * 3) % 4)), '#bfe08e'); // toxin dripping from it
    for (k = 0; k < 4; k++) { var bq = ((i + k * 5) % 12) / 12, bp = [bx + (k - 1.5) * H * 0.12 + Math.sin(bq * 6 + k) * u, gy - H * 0.1 - bq * H * 0.8]; ring(x, bp[0], bp[1], Math.max(1, u * (0.6 + bq * 0.8)), k % 2 ? '#bfe08e' : '#d68cff'); } // toxic bubbles rising
    if (hit > 0.3) for (k = 0; k < 6; k++) { var sp = [ex + br * 0.6 + k * H * 0.08 * hit, ey + Math.sin(k * 1.7 + i) * u * 2]; ring(x, sp[0], sp[1], Math.max(1, u * (1.4 - k * 0.15)), k % 2 ? '#bfe08e' : '#d68cff'); } // a stream of toxic bubbles spat out
  }

  // slimes: each species its own body. The rookie is a classic teardrop with a curled tip, a nucleus showing through and
  // big shiny eyes; the frost slime slumps low under a faceted ice crust with icicles, on the puddle it freezes; the
  // sludge monster is a tall dripping heap of muck with junk stuck in it, odd eyes, one on a stalk, and an arm of goo; the
  // lava slime is a little volcano, crust over molten seams and a crater spitting lava; the stone slime hides under a
  // boulder it wears as a shell, pebbles stuck in its jelly; the time slime is an hourglass of jelly in a gold frame,
  // sand running from its head into its belly; the plant slime is a mound of leaves with a flower on top and vines
  // trailing. All hop with squash and stretch, crouch trembling, then launch themselves mouth first and splat.
  function slime(x, P, W, H, anim, i, n) {
    var gy = H + 1, u = H / 20, f = i / n, t = f * 6.283, a = atkK(anim, i), walk = anim === 'walk', nm = P.name || '', k, j, xx, yy;
    var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? Math.min(1, -a) : 0;
    var kind = /프로스트/.test(nm) ? 'frost' : /라바/.test(nm) ? 'lava' : /스톤/.test(nm) ? 'stone' : /타임/.test(nm) ? 'time' : /플랜트/.test(nm) ? 'plant' : /슬러지/.test(nm) ? 'sludge' : 'rookie';
    var M = kind === 'lava' ? lined(ramp('#ff8a3d'), '#ffd36b') : ramp(P.col);
    if (kind === 'plant') G.tex[matId(M)] = 7; // leaves all over
    var lift = 0, sq = 1 + Math.sin(t * 2) * 0.05, lean = 0, jx = 0, fly = a > 1; // the first strike frame is the leap itself
    if (walk) { var p = (f * 2) % 1; if (p < 0.2) sq = 1 - p / 0.2 * 0.22; else if (p < 0.75) { var q = (p - 0.2) / 0.55; lift = Math.sin(q * Math.PI) * H * 0.22; sq = 1 + 0.16 * Math.abs(Math.cos(q * Math.PI)); lean = (0.5 - q) * 0.3; } else sq = 0.78 + (p - 0.75) / 0.25 * 0.22; }
    if (up > 0) { sq = 1 - up * 0.3; jx = (i % 2 ? 1 : -1) * up * u * 0.8; }
    if (hit > 0) { if (fly) { lift = H * 0.14; sq = 0.85; } else sq = 0.72 + (1 - hit) * 0.28; }
    if (recoil > 0) { sq = 1 - recoil * 0.25; jx = -recoil * u * 2; }
    var KX = { rookie: 0.84, frost: 1.12, sludge: 0.8, lava: 1.04, stone: 1, time: 0.72, plant: 1 }[kind], KY = { rookie: 0.86, frost: 0.72, sludge: 1.15, lava: 0.88, stone: 0.92, time: 1, plant: 0.95 }[kind];
    var rx = H * 0.5 / Math.sqrt(sq) * (fly ? 1.2 : 1) * KX, ry = H * 0.42 * sq * KY, cx = W * 0.5 + hit * H * 0.32 + jx, cy = gy - ry - lift;
    var nub = [cx - Math.sin(t * 2 - 0.8) * u * 1.2 - lean * H * 0.3 - (fly ? H * 0.12 : 0), cy - ry * 0.82];
    var ey = cy - ry * 0.08, sheen = [cx + rx * 0.22, cy - ry * 0.64], foot = lift < u, st1 = null;
    if (kind === 'rookie') {
      if (foot) blob(x, cx, gy - H * 0.07, rx * 0.86, H * 0.08, M, null, 0); // a flat foot where it sits
      blob(x, cx, cy, rx, ry, M, null, 0);
      var tq = [nub[0] - rx * 0.05, cy - ry * 1.3], tc = [tq[0] - rx * 0.3 + Math.sin(t * 2) * u * 0.6, tq[1] + ry * 0.12];
      tube(x, [cx - lean * H * 0.2, cy - ry * 0.4], tq, rx * 0.95, rx * 0.22, M); tube(x, tq, tc, rx * 0.22, 1.2, M); // the teardrop's tip, curling back
      var nc = [cx - rx * 0.3, cy + ry * 0.3], nr = Math.max(2, rx * 0.2);
      for (yy = -nr; yy <= nr; yy++) for (xx = -nr; xx <= nr; xx++) if (xx * xx + yy * yy <= nr * nr && ((Math.round(nc[0] + xx) + Math.round(nc[1] + yy)) & 1)) px(x, nc[0] + xx, nc[1] + yy, M.sd); // a nucleus showing through the jelly
      px(x, nc[0] - nr * 0.35, nc[1] - nr * 0.35, M.hi);
    } else if (kind === 'frost') {
      if (foot) { fpoly(x, [cx - rx * 1.3, gy + 0.5, cx - rx * 0.95, gy - u * 1.1, cx + rx * 0.15, gy - u * 1.5, cx + rx * 1.05, gy - u, cx + rx * 1.35, gy + 0.5], ['#7ab8ff', '#bfe8ff', '#e8fbff']); blob(x, cx, gy - H * 0.06, rx * 0.95, H * 0.07, M, null, 0); } // the puddle it freezes where it sits
      blob(x, cx, cy, rx, ry, M, null, 0);
      SEP = true; var IC = ramp('#c4ecfb');
      for (k = 0; k < 4; k++) { var ia = -2.7 + k * 0.6; hewn(x, [cx + Math.cos(ia) * rx * 0.6, cy + Math.sin(ia) * ry * 0.7], rx * (k === 1 || k === 2 ? 0.3 : 0.25), ry * 0.3, ia + 1.571, IC, 21 + k, CUT.ice); } // a crust of ice over its back, in facets
      SEP = false;
      for (k = 0; k < 4; k++) { var sa = -Math.PI / 2 + (k - 1.4) * 0.45; shard(x, [cx - rx * 0.1 + Math.cos(sa) * rx * 0.45, cy + Math.sin(sa) * ry * 0.85], H * (k === 1 ? 0.3 : k === 2 ? 0.22 : 0.15), sa + (k - 1.4) * 0.15, '#f4f7fa', '#7ab8ff'); } // ice crystals jutting from the crust
    } else if (kind === 'sludge') {
      if (foot) fpoly(x, [cx - rx * 1.55, gy + 0.5, cx - rx * 1.25, gy - u * 1.4, cx - rx * 0.3, gy - u * 2.1, cx + rx * 0.9, gy - u * 1.7, cx + rx * 1.5, gy - u * 0.3, cx + rx * 1.6, gy + 0.5], ['#2a1e30', '#3e2c48', '#5a4266']); // a spreading pool of muck
      if (foot) blob(x, cx, gy - H * 0.09, rx * 1.15, H * 0.1, M, null, 0); // the heap slumps wide at the bottom
      blob(x, cx, cy, rx, ry, M, null, 0);
      blob(x, cx - rx * 0.35, cy - ry * 0.68, rx * 0.52, ry * 0.4, M, null, 0); blob(x, cx + rx * 0.32, cy - ry * 0.82, rx * 0.4, ry * 0.32, M, null, 0); // a lumpy top
      var aw = up * 0.9 - hit * 0.7 + Math.sin(t) * 0.15, A0 = [cx + rx * 0.72, cy + ry * 0.05], A1 = [A0[0] + rx * 0.45, A0[1] + ry * (0.2 - aw * 0.5)], A2 = [A1[0] + rx * 0.3, A1[1] + ry * (0.28 - aw * 0.8)];
      tube(x, A0, A1, rx * 0.4, rx * 0.28, M); tube(x, A1, A2, rx * 0.28, rx * 0.22, M); // an arm of goo, reaching
      for (k = 0; k < 3; k++) rc(x, A2[0] + (k - 1) * u * 1.5, A2[1] + rx * 0.1, 1, u * (1 + ((i + k * 2) % 4)), M.sd); // dripping off it
      var bo = [cx - rx * 0.95, cy - ry * 0.1], BN = ramp('#e8dcc8'); tube(x, bo, [bo[0] - rx * 0.45, bo[1] - ry * 0.35], u * 1.6, u * 1.6, BN); blob(x, bo[0] - rx * 0.48, bo[1] - ry * 0.4, u * 1.4, u * 1.4, BN, null, 0); // a bone sticking out
      box(x, [cx - rx * 0.5, cy + ry * 0.62], rx * 0.18, ry * 0.12, -0.4, ramp('#8a6a5a'), 0); // a rusty can half sunk in it
      for (k = 0; k < 5; k++) { var dx2 = cx + (k - 2) * rx * 0.38, d0 = cy + ry * (0.05 + (k % 2) * 0.15), dl = ry * (0.25 + ((i + k * 3) % 6) * 0.06); rc(x, dx2, d0, 1, dl, M.dk); rc(x, dx2, d0 + dl, 2, 2, M.sd); } // streaks running down the heap
      for (k = 0; k < 3; k++) { var bq = ((i + k * 3) % 8) / 8, bp = [cx - rx * 0.4 + k * rx * 0.4, cy - ry * (0.95 + (k % 2) * 0.1)]; if (bq < 0.6) ring(x, bp[0], bp[1] - bq * u * 2, Math.max(1, u * (0.6 + bq)), '#bfe08e'); else px(x, bp[0], bp[1] - u * 2, '#e8f8c8'); } // toxic bubbles swelling and popping
      var st0 = [cx + rx * 0.1, cy - ry * 0.95]; st1 = [st0[0] + rx * 0.15 + Math.sin(t + 1) * u, st0[1] - ry * 0.45]; tube(x, st0, st1, u * 1.6, u * 1.2, M); blob(x, st1[0], st1[1], u * 1.8, u * 1.8, ramp('#e8e0c8'), null, 0); // an eye on a stalk
      ey = cy - ry * 0.2;
    } else if (kind === 'lava') {
      if (foot) { fpoly(x, [cx - rx * 1.35, gy + 0.5, cx - rx * 1.02, gy - u * 1.2, cx + rx * 1.05, gy - u * 1.3, cx + rx * 1.4, gy + 0.5], ['#352322', '#ff6a2b', '#ffd36b']); blob(x, cx, gy - H * 0.07, rx * 0.9, H * 0.08, M, null, 0); } // a molten pool, cooling dark at its edge
      blob(x, cx, cy, rx, ry, M, null, 0);
      var cr = [cx - rx * 0.05 - lean * H * 0.25, cy - ry * 1.12]; tube(x, [cx, cy - ry * 0.35], cr, rx * 1.15, rx * 0.6, M); // its top rises into a cone
      SEP = true; var CR = lined(ramp('#352322'), '#ffb24a'); G.tex[matId(CR)] = 3;
      for (k = 0; k < 5; k++) { var ca = 0.25 + k * 0.66; hewn(x, [cx + Math.cos(ca) * rx * 0.7, cy + Math.sin(ca) * ry * 0.62], rx * 0.34, ry * 0.26, ca + 1.571, CR, 61 + k, CUT.sharp); } // a crust cooling from the bottom up, molten seams between its plates
      SEP = false;
      fpoly(x, [cr[0] - rx * 0.32, cr[1], cr[0] - rx * 0.16, cr[1] - u * 1.6, cr[0] + rx * 0.16, cr[1] - u * 1.6, cr[0] + rx * 0.32, cr[1], cr[0] + rx * 0.16, cr[1] + u * 1.4, cr[0] - rx * 0.16, cr[1] + u * 1.4], ['#352322', '#ffb24a', '#fff0a8']); for (k = 0; k < 2; k++) rc(x, cr[0] + (k ? 0.1 : -0.14) * rx, cr[1] + u, 1, ry * (0.3 + ((i + k * 3) % 5) * 0.06), '#ffd36b'); // the crater's glowing mouth, lava running down
      var sp = (f * 2) % 1; if (sp < 0.7) { var s7 = sp / 0.7, lb = [cr[0] + s7 * rx * 0.7, cr[1] - Math.sin(s7 * Math.PI) * H * 0.3]; rc(x, lb[0] - u, lb[1] - u, 2 * u, 2 * u, '#ffb24a'); px(x, lb[0], lb[1] - u, '#fff0a8'); px(x, lb[0] - u * 1.5, lb[1] + u * 1.2, '#ff6a2b'); } // a gob of lava spat up
    } else if (kind === 'stone') {
      if (foot) blob(x, cx, gy - H * 0.07, rx * 0.95, H * 0.08, M, null, 0);
      blob(x, cx, cy + ry * 0.08, rx, ry * 0.92, M, null, 0); // the jelly, bulging out under its shell
      SEP = true; var PB = ramp('#5f616c'); G.tex[matId(PB)] = 3;
      [[-0.55, 0.42, 0.13], [-0.1, 0.66, 0.1], [0.62, 0.52, 0.09]].forEach(function (o, m) { hewn(x, [cx + o[0] * rx, cy + o[1] * ry], rx * o[2], rx * o[2] * 0.8, m, PB, 51 + m, CUT.sharp); }); // pebbles stuck in the jelly
      var SR = ramp('#7a7c88'); G.tex[matId(SR)] = 3; var tl = hit * 0.3 - recoil * 0.25 - up * 0.1 + Math.sin(t * 2) * 0.03;
      hewn(x, [cx - rx * 0.12, cy - ry * 0.4], rx * 1.02, ry * 0.72, tl, SR, 33, CUT.rough); hewn(x, [cx - rx * 0.6, cy - ry * 0.95], rx * 0.36, ry * 0.3, tl - 0.4, SR, 41, CUT.rough); // a boulder it wears as a shell
      SEP = false;
      var MS = ramp('#6a9a3a'); G.tex[matId(MS)] = 7; blob(x, cx - rx * 0.2, cy - ry * 1.02, rx * 0.32, ry * 0.12, MS, null, 0); tuft(x, cx - rx * 0.1, cy - ry * 1.1, H * 0.08, -1.3, 1.5, ramp('#86bf68')); // moss and a blade of grass on top
      ey = cy + ry * 0.38;
    } else if (kind === 'time') {
      var by = gy - lift, lc = [cx, by - H * 0.27 * sq], lr = [rx, H * 0.23 * sq], uc = [cx - lean * H * 0.15, by - H * 0.72 * sq], ur = [rx * 0.8, H * 0.18 * sq], GD = ramp('#d8a040');
      tube(x, [cx - rx * 1.2, by - H * 0.04], [cx - rx * 1.15, by - H * 0.95 * sq], H * 0.045, H * 0.045, GD); // the frame's back post
      blob(x, lc[0], lc[1], lr[0], lr[1], M, null, 0); blob(x, uc[0], uc[1], ur[0], ur[1], M, null, 0); tube(x, [lc[0], lc[1] - lr[1] * 0.6], [uc[0], uc[1] + ur[1] * 0.6], rx * 0.5, rx * 0.4, M); // two bulbs of jelly and a pinched waist
      for (yy = Math.round(uc[1] + ur[1] * 0.95); yy < lc[1] + lr[1] * 0.5; yy += 2) px(x, cx + ((yy + i) % 4 < 2 ? 0 : 1), yy + (i % 2), '#fff0a8'); // a thread of sand running through the waist
      var mh = lr[1] * (0.2 + f * 0.35); for (yy = 0; yy < mh; yy++) { var w2 = (mh - yy) / mh * lr[0] * 0.8; rc(x, lc[0] - w2, lc[1] + lr[1] * 0.85 - yy, w2 * 2, 1, yy % 2 ? '#ffd36b' : '#f0c050'); } // the heap growing in its belly
      rc(x, uc[0] - ur[0] * 0.5, uc[1] + ur[1] * 0.78, ur[0], 1, '#f0c050'); // the last of the sand in its head
      box(x, [cx, by - H * 0.03], rx * 1.32, H * 0.035, 0, GD, 0); box(x, [cx, by - H * 0.97 * sq], rx * 1.28, H * 0.035, 0, GD, 0); // gold caps
      tube(x, [cx + rx * 1.2, by - H * 0.04], [cx + rx * 1.15, by - H * 0.95 * sq], H * 0.045, H * 0.045, GD); // the front post
      for (k = 0; k < 2; k++) { var oa = t * (k ? -1 : 1) + k * 3; px(x, uc[0] + Math.cos(oa) * rx * 1.5, uc[1] + Math.sin(oa) * ur[1] * 1.6, '#fff0a8'); } // ticks of light circling it
      ey = uc[1] + ur[1] * 0.02; sheen = [uc[0] + ur[0] * 0.1, uc[1] - ur[1] * 0.62];
    } else { // plant
      if (foot) blob(x, cx, gy - H * 0.07, rx * 0.9, H * 0.08, M, null, 0);
      var vs = [cx - rx * 0.6, cy - ry * 0.2], vp = bez(vs, [vs[0] - rx * 0.6, vs[1] - ry * 0.2], [vs[0] - rx * 0.9, gy - H * 0.05], [vs[0] - rx * 0.55 + Math.sin(t) * u * 0.5, gy - u], 5); for (j = 0; j < 5; j++) tube(x, vp[j], vp[j + 1], 2, 1.5, ramp('#2c6440')); leafP(x, vp[2], 3.4, H * 0.1, H * 0.045, '#5c9e56', '#2c6440'); leafP(x, vp[4], 2.6, H * 0.08, H * 0.035, '#86bf68', '#2c6440'); // a vine trailing behind
      blob(x, cx, cy, rx, ry, M, null, 0); // a mound of leaves
      var fb = [nub[0], cy - ry * 0.95], fh = [fb[0] + u + Math.sin(t) * u * 0.5, fb[1] - H * 0.16 - up * H * 0.04]; tube(x, fb, fh, 2, 1.5, ramp('#2c6440')); var sw7 = Math.sin(t) * 0.12 + up * 0.5; leafP(x, [fb[0], fb[1] + u], -2.55 + sw7, H * 0.24, H * 0.1, '#86bf68', '#3f804c'); leafP(x, [fb[0] + u, fb[1] + u], -0.55 - sw7, H * 0.21, H * 0.09, '#5c9e56', '#2c6440'); // the flower's stem between two broad seed leaves
      var op = up ? 1 - up * 0.7 : hit ? 1.25 : 1, pr = H * 0.1 * op;
      for (k = 0; k < 5; k++) { var pa = k / 5 * 6.283 + t * 0.1; poly(x, [fh[0], fh[1], fh[0] + Math.cos(pa - 0.45) * pr, fh[1] + Math.sin(pa - 0.45) * pr * 0.8, fh[0] + Math.cos(pa) * pr * 1.25, fh[1] + Math.sin(pa) * pr, fh[0] + Math.cos(pa + 0.45) * pr, fh[1] + Math.sin(pa + 0.45) * pr * 0.8], k % 2 ? '#ff6fc8' : '#e04a9a'); }
      rc(x, fh[0] - u, fh[1] - u, 2 * u, 2 * u, '#ffd36b'); px(x, fh[0] - u * 0.5, fh[1] - u * 0.5, '#fff0a8'); // petals round a golden heart
      if (hit > 0.5) for (k = 0; k < 6; k++) px(x, fh[0] + Math.cos(k) * H * (0.1 + hit * 0.06), fh[1] + Math.sin(k) * H * 0.08, k % 2 ? '#ffd36b' : '#fff0a8'); // a puff of pollen
    }
    if (kind === 'rookie' || kind === 'frost' || kind === 'sludge' || kind === 'time') { rc(x, sheen[0], sheen[1], rx * 0.3, Math.max(1, ry * 0.11), '#f4f7fa'); px(x, sheen[0] + rx * 0.4, sheen[1] + ry * 0.26, '#f4f7fa'); } // sheen
    var e1 = [cx + rx * (kind === 'time' ? 0 : 0.08), ey], e2 = [cx + rx * (kind === 'time' ? 0.4 : 0.5), ey + 1], big = H > 40, shut = recoil > 0.3, angry = up > 0.3 || hit > 0, agape = fly || up > 0.6 || hit > 0.5, mo;
    if (kind === 'sludge') {
      if (shut || BLINK) { rc(x, e1[0] - 2, e1[1], 4, 1, '#141a26'); rc(x, e2[0] - 1, e2[1], 2, 1, '#141a26'); }
      else { rc(x, e1[0] - 2, e1[1] - 2, 4, 4, '#e8e0c8'); rc(x, e1[0] - 1, e1[1] - 1, 2, 2, '#141a26'); rc(x, e2[0] - 1, e2[1] - 1, 2, 2, '#e8e0c8'); px(x, e2[0], e2[1], '#141a26'); } // one big eye, one small
      if (st1) rc(x, st1[0], st1[1] - 1, 2, 2, BLINK ? '#e8e0c8' : '#141a26'); // the stalk eye's pupil
      mo = [cx + rx * 0.25, ey + ry * 0.42]; var mw = rx * 0.62, mhh = agape ? ry * 0.3 : ry * 0.12;
      rc(x, mo[0] - mw / 2, mo[1], mw, mhh, '#1a1e0e'); for (k = 0; k < 4; k++) px(x, mo[0] - mw / 2 + 1 + k * mw / 4, mo[1] + (k % 2), '#d6cfa8'); // a wide crooked mouth, broken teeth
      rc(x, mo[0] + mw * 0.2, mo[1] + mhh, 1, u * (2 + (i % 4)), M.li); // drool
    } else {
      var BE = kind === 'rookie', sm = kind === 'stone', EW = BE ? (big ? 4 : 3) : big ? 3 : 2, EH = BE ? (big ? 5 : 4) : sm ? (big ? 3 : 2) : big ? 4 : 3;
      if (shut) [e1, e2].forEach(function (e, m) { var s2 = m ? -1 : 1; px(x, e[0] - s2, e[1] - 1, '#141a26'); px(x, e[0], e[1], '#141a26'); px(x, e[0] - s2, e[1] + 1, '#141a26'); }); // squeezed shut
      else if (BLINK) [e1, e2].forEach(function (e) { rc(x, e[0] - 1, e[1] + 1, EW, 1, '#141a26'); });
      else [e1, e2].forEach(function (e) { rc(x, e[0] - 1, e[1] - 1, EW, EH, '#141a26'); px(x, e[0] - (big ? 0 : 1) + (BE ? 1 : 0), e[1] - 1, '#f4f7fa'); if (BE) px(x, e[0] - 1, e[1] + EH - 3, '#bfe8ff'); if (kind === 'frost') rc(x, e[0] - 1, e[1] - 1, EW, Math.ceil(EH / 2), M.dk); }); // eyes: the rookie's big and shiny, the frost slime's heavy-lidded
      if (BE && !shut) { rc(x, e1[0] - 3, e1[1] + EH - 1, 2, 1, '#ff8fa8'); rc(x, e2[0] + EW - 1, e2[1] + EH - 1, 2, 1, '#ff8fa8'); } // blushing cheeks
      if (angry) { rc(x, e1[0] - 2, e1[1] - 3, 3, 1, '#141a26'); rc(x, e2[0] - 1, e2[1] - 3, 3, 1, '#141a26'); } // angry brows
      else if (sm) rc(x, e1[0] - 2, e1[1] - 3, e2[0] - e1[0] + 5, 1, '#3a3c44'); // the boulder's shadow over its wary eyes
      mo = [(e1[0] + e2[0]) / 2, ey + ry * (kind === 'time' ? 0.24 : sm ? 0.22 : 0.3)];
      if (agape) { rc(x, mo[0] - rx * 0.12, mo[1] - 1, rx * 0.26, ry * 0.22 + 1, '#2e0b14'); rc(x, mo[0] - rx * 0.05, mo[1] + ry * 0.12, rx * 0.12, 1, '#c4323a'); px(x, mo[0] - rx * 0.1, mo[1] - 1, '#f4f7fa'); px(x, mo[0] + rx * 0.08, mo[1] - 1, '#f4f7fa'); } // agape, tongue, little fangs
      else { px(x, mo[0] - 1, mo[1], '#141a26'); px(x, mo[0], mo[1] + 1, '#141a26'); px(x, mo[0] + 1, mo[1], '#141a26'); }
      if (kind === 'frost' && !agape && i % 5 < 2) for (k = 0; k < 3; k++) px(x, mo[0] + rx * (0.45 + k * 0.15), mo[1] - k * u, '#e8fbff'); // frosty breath
    }
    if (kind === 'lava') for (k = 0; k < 4; k++) px(x, cx + (k - 1.5) * rx * 0.4, cy - ry * 1.1 - ((i * 2 + k * 5) % 10) * u, k % 2 ? '#ffb24a' : '#fff0a8'); // embers
    if (kind === 'frost') for (k = 0; k < 4; k++) px(x, cx + (k - 1.5) * rx * 0.8, cy - ry * 1.2 + ((i + k * 3) % 9) * u * 1.5, '#f4f7fa'); // snow drifting round it
    if ((hit > 0.9 && !fly) || (walk && lift < 1 && sq < 0.85)) for (k = 0; k < 6; k++) rc(x, cx + (k < 3 ? -1 : 1) * (rx + u * (1 + (k % 3) * 2)), gy - u * (1 + ((k * 5) % 3) * 1.5), u * 1.5, u * 1.5, k % 2 ? M.li : M.b); // splat
    if (recoil > 0.5) for (k = 0; k < 4; k++) px(x, cx - rx * (0.6 + k * 0.2), cy - ry * (0.8 - k * 0.3), M.li); // flung droplets
    if (fly) speed(x, cx - rx * 1.05, cy, H * 0.3, 2 * u);
  }

  // luminous jellyfish: a pulsing glassy bell with a glowing clover of organs and a rim of lights, frilled oral arms and
  // long trailing tentacles beaded with light; it rises as the bell squeezes, then whips its tentacles out in a sparking sting
  function jelly(x, P, W, H, anim, i, n) {
    var gy = H + 1, u = H / 20, f = i / n, t = f * 6.283, a = atkK(anim, i), k, q;
    var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? Math.min(1, -a) : 0;
    var sq = 1 + Math.sin(t * 2) * 0.12 - up * 0.2 + hit * 0.18, BL = ramp('#b067d4'), SU = ramp('#7c41a8');
    var cx = W * 0.45 + hit * H * 0.08 - recoil * H * 0.1, cy = gy - H * 0.74 - (1 - sq) * H * 0.2 - up * H * 0.05 + Math.sin(t) * u, brx = H * 0.36 * sq, bry = H * 0.27 / Math.sqrt(sq);
    var tips = [];
    for (k = 0; k < 5; k++) { // trailing tentacles behind the bell, a wave running down them
      var tx = cx - brx * 0.8 + k * brx * 0.4, ty = cy + bry * 0.4, len = H * (0.5 + (k % 3) * 0.08), pp = [tx, ty], TC = ramp(k % 2 ? '#ff6fc8' : '#b067d4');
      for (q = 1; q <= 9; q++) {
        var s2 = q / 9, wx = Math.sin(t * 2 - q * 0.7 + k) * u * 1.5 * s2 + (hit > 0 ? s2 * s2 * H * 0.55 * hit : 0) - up * s2 * H * 0.12 - recoil * s2 * H * 0.2;
        var np = [tx + wx, ty + len * s2 * (1 - hit * 0.45 * s2)];
        tube(x, pp, np, 1, 1, TC); if (q % 3 === 0) px(x, np[0], np[1], '#bff8ff'); pp = np;
      }
      tips.push(pp);
    }
    for (k = 0; k < 2; k++) { var OA = [], ob = [cx + (k - 0.5) * brx * 0.3, cy + bry * 0.35]; for (q = 0; q <= 5; q++) OA.push([ob[0] + Math.sin(t * 2 - q + k * 2) * u * 1.5 + (hit > 0 ? q * hit * u : 0), ob[1] + q * H * 0.07]); ribbon(x, OA, H * 0.05, k ? '#ff6fc8' : '#b067d4'); } // frilled oral arms
    blob(x, cx, cy, brx, bry * 1.3, BL, null, 0, 0.3); // the bell, a dome
    for (k = 0; k < 7; k++) blob(x, cx - brx * 0.84 + k * brx * 0.28, cy + bry * 0.42, brx * 0.13, bry * 0.13, BL, null, 0); // scalloped margin
    for (k = 0; k < 9; k++) px(x, cx - brx * 0.8 + k * brx * 0.2, cy + bry * 0.25, SU.b); // the inner rim through the glass
    for (k = 0; k < 4; k++) { var oa = k / 4 * 6.283 + 0.785, oc = [cx + Math.cos(oa) * brx * 0.26, cy - bry * 0.45 + Math.sin(oa) * bry * 0.3]; px(x, oc[0] - 1, oc[1], '#ff6fc8'); px(x, oc[0], oc[1] - 1, '#ff6fc8'); px(x, oc[0] + 1, oc[1], '#ff6fc8'); px(x, oc[0], oc[1], '#fff0a8'); } // a clover of glowing organs
    for (k = 0; k < 7; k++) px(x, cx - brx * 0.84 + k * brx * 0.28, cy + bry * 0.52, k % 2 ? '#bff8ff' : '#fff0a8'); // rim lights
    rc(x, cx + brx * 0.18, cy - bry * 1.0, brx * 0.32, Math.max(1, bry * 0.1), '#f4f7fa'); px(x, cx + brx * 0.62, cy - bry * 0.65, '#f4f7fa'); // sheen
    if (hit > 0) for (k = 0; k < tips.length; k++) if (k % 2 === 0) { px(x, tips[k][0] + 1, tips[k][1], '#fff0a8'); px(x, tips[k][0] - 1, tips[k][1], '#fff0a8'); px(x, tips[k][0], tips[k][1] - 1, '#f4f7fa'); px(x, tips[k][0], tips[k][1] + 1, '#f4f7fa'); } // stings spark
    for (k = 0; k < 3; k++) px(x, cx + (k - 1) * brx * 1.2, cy - bry * 0.6 - ((i * 2 + k * 5) % 10) * u, '#f2d4ff');
  }
  // fish: a spine that undulates harder toward the tail, a body that swells and tapers along it (pale belly band), fins
  // that follow it, gills, an eye and a lower jaw that drops open; it bends into a C, then straightens and lunges jaws
  // first. Each species has its own build: the reef shark's tall dorsal, crescent tail, black fin tips and a remora riding
  // its belly, the mountain shark swimming through scree with only its stone-plated back, dorsal and tail above the
  // rubble it heaves up (it bursts out of the ground to bite), the frost pike's long jaws and ice spines, the blind abyss fish's fangs and lights, the angler's
  // huge maw and glowing lure, the warped deep-sea horror's tears of void, rows of eyes, feelers and glitching edges.
  function fish(x, P, W, H, anim, i, n) {
    var gy = H + 1, u = H / 20, f = i / n, t = f * 6.283, a = atkK(anim, i), walk = anim === 'walk', nm = P.name || '', k, q;
    var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? Math.min(1, -a) : 0;
    var shark = /샤크/.test(nm), mtn = /마운틴/.test(nm), pike = /파이크/.test(nm), abyss = /어비스/.test(nm), angler = /아귀/.test(nm), warp = /뒤틀린/.test(nm);
    var col = shark ? (mtn ? '#56657e' : '#425068') : pike ? '#7ab8ff' : abyss ? '#36195a' : angler ? '#263042' : warp ? '#1e1030' : P.col;
    var bel = shark ? '#d6dee7' : pike ? '#f4f7fa' : abyss ? '#552a80' : angler ? '#425068' : warp ? '#36195a' : '#b0bccb', FC = S().shade(col, -0.18), M = ramp(col), N = 9;
    if (angler) G.tex[matId(M)] = 4;
    var L = H * (shark ? 1.5 : pike ? 1.6 : angler ? 1.15 : abyss ? 1.2 : 1.5);
    var PR = shark ? [0.04, 0.06, 0.1, 0.16, 0.21, 0.25, 0.26, 0.25, 0.2, 0.1] : pike ? [0.04, 0.06, 0.09, 0.12, 0.14, 0.15, 0.15, 0.14, 0.1, 0.05] : angler ? [0.04, 0.06, 0.1, 0.16, 0.24, 0.32, 0.37, 0.38, 0.35, 0.26] : abyss ? [0.05, 0.08, 0.12, 0.19, 0.26, 0.31, 0.33, 0.32, 0.28, 0.2] : [0.04, 0.08, 0.13, 0.18, 0.23, 0.27, 0.29, 0.28, 0.24, 0.15];
    var sink = mtn ? (1 - hit) * (0.38 + up * 0.06) : 0; // the mountain shark swims through scree, sunk to its flanks
    var cx = W * 0.48 + hit * H * 0.3 - up * H * 0.05 - recoil * H * 0.1, cy = gy - H * 0.55 + Math.sin(t) * u + sink * H, amp = H * (walk ? 0.07 : 0.045), sp = [];
    for (k = 0; k <= N; k++) {
      var s = k / N, wv = Math.sin(t * (walk ? 4 : 2) - k * 0.8) * amp * Math.pow(1 - s, 1.5) * (1 - hit * 0.7); // the wave grows toward the tail
      sp.push([cx - L * 0.5 + L * s * (1 - up * 0.08), cy + wv - up * Math.pow(Math.abs(s - 0.55), 1.6) * H * 0.55 + recoil * (s - 0.5) * H * 0.15]); // bent into a C as it winds up
    }
    function top(k2) { return [sp[k2][0], sp[k2][1] - PR[k2] * H]; }
    function bot(k2) { return [sp[k2][0], sp[k2][1] + PR[k2] * H]; }
    var dh = Math.atan2(sp[N][1] - sp[N - 2][1], sp[N][0] - sp[N - 2][0]), ch = Math.cos(dh), shh = Math.sin(dh);
    function R(dx, dy) { return [sp[N][0] + dx * ch - dy * shh, sp[N][1] + dx * shh + dy * ch]; } // head frame, +dx toward the snout
    var dt = Math.atan2(sp[1][1] - sp[0][1], sp[1][0] - sp[0][0]), ct = Math.cos(dt), st = Math.sin(dt);
    function TT(bx, by) { return [sp[0][0] - bx * ct - by * st, sp[0][1] - bx * st + by * ct]; } // tail frame, +bx behind the tail
    function fin(pts, c2) { poly(x, fl(pts), c2 || FC); }
    var flap = Math.sin(t * 2) * H * 0.04;
    // far pectoral fin, tail fin, small fins and the dorsal, all behind the body
    var p7 = [sp[7][0], sp[7][1] + PR[7] * H * 0.5];
    fin([p7, [p7[0] - H * 0.16, p7[1] + H * 0.16 - flap], [p7[0] - H * 0.06, p7[1] + H * 0.02]], S().shade(col, -0.35));
    var TF = shark ? [[0, -0.06], [0.22, -0.38], [0.08, -0.02], [0.16, 0.2], [0, 0.06]] : pike ? [[0, -0.05], [0.14, -0.17], [0.09, 0], [0.14, 0.17], [0, 0.05]] : warp ? [[0, -0.06], [0.18, -0.26], [0.1, -0.1], [0.22, -0.04], [0.12, 0.04], [0.2, 0.22], [0, 0.06]] : [[0, -0.05], [0.12, -0.16], [0.17, -0.05], [0.17, 0.05], [0.12, 0.16], [0, 0.05]];
    fin(TF.map(function (p2) { return TT(p2[0] * H, p2[1] * H); }), shark && !mtn ? '#263042' : FC);
    if (shark) { var t5 = top(5), t4 = top(4), t6 = top(6); fin([t6, [t5[0] - H * 0.08, t5[1] - H * 0.32], [t4[0] + H * 0.02, t4[1] - H * 0.06], t4]); fin([top(3), [top(2)[0] - H * 0.04, top(2)[1] - H * 0.09], top(2)]); fin([bot(3), [bot(2)[0] - H * 0.04, bot(2)[1] + H * 0.08], bot(2)]); } // dorsal, second dorsal, anal
    else if (pike) { fin([top(3), [top(2)[0] - H * 0.03, top(2)[1] - H * 0.14], top(2)]); fin([bot(3), [bot(2)[0] - H * 0.03, bot(2)[1] + H * 0.13], bot(2)]); } // set far back, as a pike's are
    else if (abyss) { var DQ = []; for (k = 3; k <= 7; k++) { DQ.push(top(k)); } DQ.reverse(); for (k = 3; k <= 7; k++) DQ.push([top(k)[0] - H * 0.03, top(k)[1] - H * (k % 2 ? 0.14 : 0.08)]); fin(DQ); } // a long ragged dorsal
    else if (angler) for (k = 0; k < 3; k++) { var sb = top(5 + k); tube(x, sb, [sb[0] - H * 0.06, sb[1] - H * 0.12], 1.5, 1, ramp(FC)); } // spines
    for (k = 0; k < N; k++) tube(x, sp[k], sp[k + 1], 2 * PR[k] * H, 2 * PR[k + 1] * H, M, bel); // body, tail to head, belly below
    var op = hit > 0 ? 1 : up > 0.5 ? 0 : recoil > 0 ? 0.4 : 0.08 + Math.max(0, Math.sin(t * 2)) * 0.12, ph = PR[N] * H, pb = PR[N - 1] * H;
    // jaw: hinge and upper lip in the head frame; the gape is carved first, then the lower jaw drops below it
    var HG = shark ? [-0.24 * H, ph * 0.5] : pike ? [-0.3 * H, ph * 0.2] : angler ? [-0.32 * H, ph * 0.1] : [-0.22 * H, ph * 0.3];
    var UL = shark ? [-0.03 * H, ph * 0.75] : pike ? [ph * 0.9, ph * 0.1] : angler ? [ph * 0.7, -ph * 0.15] : [ph * 0.6, ph * 0.1];
    var JL = Math.sqrt((UL[0] - HG[0]) * (UL[0] - HG[0]) + (UL[1] - HG[1]) * (UL[1] - HG[1])) * (angler ? 1.02 : 1), ja = Math.atan2(UL[1] - HG[1], UL[0] - HG[0]) + 0.05 + op * (angler ? 0.6 : 0.55);
    var A0 = R(HG[0], HG[1]), A1 = R(UL[0], UL[1]), JT = R(HG[0] + Math.cos(ja) * JL, HG[1] + Math.sin(ja) * JL);
    if (op > 0.15) fpoly(x, [A0[0], A0[1], A1[0], A1[1], JT[0], JT[1]], ['#561424', '#2e0b14', '#160f12']);
    tube(x, A0, JT, pb * (angler ? 0.75 : 0.5), ph * (angler ? 0.7 : 0.35), ramp(bel)); // lower jaw
    var NT = angler ? 6 : pike ? 7 : 5, TL = angler ? 2.5 * u : abyss ? 2 * u : 1;
    if (op > 0.15 || angler || abyss) for (k = 1; k < NT; k++) { var ut = mix(A0, A1, k / NT), lt2 = mix(A0, JT, k / NT); if (op > 0.15) px(x, ut[0], ut[1] + 1, '#f4f7fa'); px(x, lt2[0], lt2[1] - 1, '#f4f7fa'); if (TL > 1 && k % 2) { px(x, lt2[0], lt2[1] - 2, '#f4f7fa'); if (TL > 2) px(x, lt2[0], lt2[1] - 3, '#d6dee7'); } } // teeth; the angler's and abyss fish's needles show even shut
    if (shark) for (k = 0; k < 4; k++) { var gs = mix(sp[7], sp[8], k / 4); for (q = -1; q <= 1; q++) px(x, gs[0] + q * 0.3, gs[1] + q * PR[7] * H * 0.35, M.dk); } // gill slits
    else { var gc = sp[N - 2]; for (q = -2; q <= 2; q++) px(x, gc[0] + Math.abs(q) * 0.5, gc[1] + q * PR[N - 2] * H * 0.25, M.dk); } // gill cover
    var EP = R(shark ? -0.13 * H : pike ? -0.06 * H : angler ? -0.12 * H : -0.1 * H, -pb * (angler ? 0.55 : 0.4));
    if (abyss) { rc(x, EP[0] - 1, EP[1] - 1, 3, 2, '#b0bccb'); px(x, EP[0], EP[1] - 1, '#d6dee7'); } // blind, milky
    else eye(x, EP[0], EP[1], shark ? (mtn ? '#ffb24a' : '#141a26') : pike ? '#ffd36b' : warp ? '#ff6fc8' : '#ffd36b', !angler);
    var pn = [sp[7][0], sp[7][1] + PR[7] * H * 0.55]; fin([pn, [pn[0] - H * (shark ? 0.24 : 0.12), pn[1] + H * (shark ? 0.22 : 0.1) + flap], [pn[0] - H * 0.07, pn[1] + H * 0.02]], shark && !mtn ? '#56657e' : FC); // near pectoral fin
    if (shark && !mtn) { var tt = top(5); px(x, tt[0] - H * 0.08, tt[1] - H * 0.3, '#141a26'); var rm = bot(5); blob(x, rm[0], rm[1] + u, H * 0.07, H * 0.025, ramp('#8d9bb0'), null, 0); poly(x, [rm[0] - H * 0.06, rm[1] + u, rm[0] - H * 0.11, rm[1] - u, rm[0] - H * 0.11, rm[1] + 3 * u], '#56657e'); px(x, rm[0] + H * 0.045, rm[1], '#141a26'); } // a black fin tip, a remora riding its belly
    if (mtn) { SEP = true; var SR = ramp('#8d9bb0'); G.tex[matId(SR)] = 3; for (k = 3; k <= 7; k++) { var tp2 = top(k); box(x, [tp2[0], tp2[1] + PR[k] * H * 0.2], H * 0.065, H * 0.045, (k - 5) * 0.15, SR, 0); } SEP = false; for (k = 0; k < 4; k++) px(x, top(3 + k)[0] + u, top(3 + k)[1] - u, '#5c9e56'); } // stone plates, moss
    if (pike) { for (k = 3; k <= 7; k++) shard(x, top(k), H * (0.08 + (k % 2) * 0.04), -Math.PI / 2 - 0.55, '#f4f7fa', '#7ab8ff'); for (k = 2; k < 8; k++) px(x, sp[k][0] + (k % 2) * u, sp[k][1] - PR[k] * H * 0.3, '#f4f7fa'); } // ice spines, pale spots
    if (abyss) for (k = 2; k <= 8; k++) px(x, bot(k)[0], bot(k)[1] - 2, k % 2 ? '#6fe4dc' : '#bff8ff'); // a row of lights along the belly
    if (angler) { // the lure: a stalk from the brow arching forward to a glowing bulb
      var lb = R(-0.14 * H, -pb * 0.9), le = R(0.3 * H, -0.18 * H + Math.sin(t * 2) * u), LP = bez(lb, [lb[0] + 0.04 * H, lb[1] - 0.3 * H], [le[0], le[1] - 0.28 * H], le, 6);
      for (k = 0; k < 6; k++) tube(x, LP[k], LP[k + 1], 1.5, 1, M);
      var lr = Math.max(2.5, H * 0.07); glow(x, [['e', le[0], le[1], lr, lr]], ['#ffffff', '#fff0a8', '#ffd36b', '#c2662f'], i, false);
      for (k = 0; k < 4; k++) { var la2 = k / 4 * 6.283 + t; px(x, le[0] + Math.cos(la2) * (lr + 2), le[1] + Math.sin(la2) * (lr + 2), '#fff0a8'); }
      for (k = 3; k < 8; k++) px(x, sp[k][0], sp[k][1] + PR[k] * H * 0.2, '#6fe4dc'); // faint lights in the skin
    }
    if (warp) {
      for (k = 0; k < 2; k++) { var vc = [sp[3 + k * 2][0], sp[3 + k * 2][1] - PR[3 + k * 2] * H * 0.15]; fpoly(x, [vc[0] - 3 * u, vc[1], vc[0], vc[1] - 2 * u, vc[0] + 3 * u, vc[1] + u, vc[0] - u, vc[1] + 2 * u], ['#7c41a8', '#06070d', '#06070d']); px(x, vc[0], vc[1], '#f4f7fa'); } // tears of void with stars inside
      for (k = 0; k < 4; k++) { var ey = [sp[5 + k][0] - u, sp[5 + k][1] - PR[5 + k] * H * (0.5 + (k % 2) * 0.2)]; rc(x, ey[0] - 1, ey[1] - 1, 2, 2, '#ff6fc8'); px(x, ey[0], ey[1] - 1, '#fff0a8'); } // eyes along its body
      for (k = 0; k < 3; k++) { var fb = R(-0.1 * H, ph * 0.9), ft = [fb[0] - H * 0.05 + k * H * 0.05, fb[1] + H * 0.25 + Math.sin(t * 2 + k) * u * 2]; tube(x, fb, ft, 1.5, 1, ramp('#552a80')); px(x, ft[0], ft[1], '#ff6fc8'); } // feelers
      for (k = 0; k < 3; k++) rc(x, sp[2][0] + ((i + k * 5) % 7) * u * 2 - 3 * u, cy + ((i * 3 + k * 7) % 9 - 4) * u * 1.5, L * 0.25, 1, k % 2 ? '#6fe4dc' : '#ff6fc8'); // its edges glitch
    }
    for (k = 0; k < 3; k++) px(x, A1[0] - k * u, A1[1] - H * 0.1 - ((i * 2 + k * 5) % 10) * u, '#bff8ff'); // bubbles
    if (hit > 0.9) { speed(x, sp[0][0] - H * 0.1, cy, H * 0.35, 3 * u); for (k = 0; k < 4; k++) rc(x, sp[0][0] - H * (0.2 + k * 0.08), cy + ((k * 5) % 4 - 2) * u, u * 1.5, u * 1.5, mtn ? '#8a7a68' : '#bff8ff'); } // wake
    if (mtn) { // the churned scree it swims through, rubble heaved up at its bow
      var EA = ramp('#6a5a4a'), RK2 = ramp('#8a7a68'), bx0 = W * 0.48 - recoil * H * 0.1; G.tex[matId(EA)] = 3; G.tex[matId(RK2)] = 3;
      blob(x, bx0 - H * 0.05, gy + H * 0.03, L * 0.62, H * 0.13, EA, null, 0);
      SEP = true; for (k = 0; k < 7; k++) hewn(x, [bx0 - L * 0.56 + k * L * 0.19, gy - H * (0.07 + (k % 2) * 0.035)], H * (0.07 + (k % 3) * 0.015), H * 0.05, k * 0.7, RK2, k + 11, CUT.rough); SEP = false;
      var bw = [bx0 + L * 0.5, gy - H * 0.1]; for (k = 0; k < 6; k++) { var dq = ((i * 2 + k * 3) % 10) / 10; rc(x, bw[0] + H * (0.03 + dq * 0.22 + hit * 0.2), bw[1] - dq * H * 0.3 + dq * dq * H * 0.32, 2, 2, k % 2 ? '#8a7a68' : '#6a5a4a'); }
    }
  }
  // cephalopods: a domed mantle of warty skin over a head with one great eye under a heavy lid (a bar of a pupil), a
  // siphon, and eight arms that curl out from under the head and spread over the ground, suckers along the inside of
  // each curl, tips coiling; it rears two arms high over its head, then slams them down on whatever is in front. The
  // squid has a long arrow-finned mantle and shoots two club tentacles. The giant octopus wears horn papillae over its
  // eye; the kraken is half again as massive, a crest of spikes down its mantle, crusted with barnacles and scarred,
  // its thick arms hooked; the sky kraken floats high with its arms hanging, flapping two ear fins, wrapped in cloud,
  // lightning leaping between its arm tips.
  function kraken(x, P, W, H, anim, i, n) {
    var gy = H + 1, u = H / 30, f = i / n, t = f * 6.283, a = atkK(anim, i), walk = anim === 'walk', nm = P.name || '', k, q;
    var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? Math.min(1, -a) : 0;
    var squid = /스퀴드/.test(nm), sky = /스카이/.test(nm), octo = /옥토퍼스/.test(nm), krk = !squid && !sky && !octo, SZ = krk ? 1.2 : sky ? 1.1 : 1, AW = krk ? 1.3 : sky ? 0.95 : 1;
    var col = sky ? '#d6dee7' : squid ? '#8a1f2e' : octo ? '#c2662f' : '#11505a', SK = sky ? '#7ab8ff' : '#e0a982', EC = sky ? '#7ab8ff' : squid ? '#bff8ff' : '#ffd36b';
    var M = ramp(col), MD = ramp(S().shade(col, -0.3)), br = 1 + Math.sin(t) * 0.04, bob = walk ? Math.abs(Math.sin(t * 2)) * u * 2 : 0;
    var hd = [W * 0.42 + hit * H * 0.06 - recoil * H * 0.08 - up * H * 0.03, gy - H * (squid ? 0.42 : sky ? 0.74 : 0.46) - bob + Math.sin(t) * u * (sky ? 3 : 1)], tips = {};
    function arm(j, far) {
      var th0 = sky ? 1.57 + (j - 3.5) * 0.14 : 2.35 - j * (1.75 / 7), kap = sky ? (j < 4 ? -0.1 : 0.1) : (th0 > 1.57 ? 1 : -1) * 0.2, len = H * (squid ? 0.42 : sky ? 0.52 : krk ? 0.8 : 0.74), N2 = 7, slam = !squid && j >= 6 && (up > 0 || hit > 0), s;
      if (slam) { if (up > 0) { th0 = th0 + (-1.9 - (j - 6) * 0.25 - th0) * up; kap = -0.22 * up + kap * (1 - up); } else { th0 = th0 + (0.18 + (j - 6) * 0.12 - th0) * hit; kap = 0.03; len *= 1 + hit * 0.25; } }
      if (recoil > 0) kap *= 1 + recoil * 1.5;
      var seg = len / N2, pts = [[hd[0] + (j - 3.5) * H * 0.035, hd[1] + H * 0.13]], th = th0;
      for (s = 1; s <= N2; s++) {
        th += kap + Math.sin(t * (walk ? 3 : 1.5) + j * 1.1 + s * 0.6) * (sky ? 0.3 : 0.16) * (s / N2) * (slam ? 0.3 : 1);
        var w = H * (0.1 - s * 0.012) * AW, np = [pts[s - 1][0] + Math.cos(th) * seg, pts[s - 1][1] + Math.sin(th) * seg];
        if (np[1] > gy - w * 0.5) { np[1] = gy - w * 0.5; th = th0 > 1.57 ? Math.PI : 0; } // it spreads along the ground
        pts.push(np);
      }
      var AM = far ? MD : M, inner = kap < 0;
      for (s = 0; s < N2; s++) { var w0 = Math.max(1.5, H * (0.1 - s * 0.012) * AW), w1 = Math.max(1, H * (0.1 - (s + 1) * 0.012) * AW); if (inner) tube(x, pts[s + 1], pts[s], w1, w0, AM, far ? null : SK); else tube(x, pts[s], pts[s + 1], w0, w1, AM, far ? null : SK); } // the sucker band rides the inside of the curl
      if (!far) for (s = 1; s < N2 - 1; s += 1) { var dx = pts[s + 1][0] - pts[s][0], dy = pts[s + 1][1] - pts[s][1], dl = Math.sqrt(dx * dx + dy * dy) || 1, sg = inner ? 1 : -1, ww = Math.max(1, H * (0.1 - s * 0.012) * AW) / 2 - 1; px(x, pts[s][0] + dx * 0.5 + dy / dl * ww * sg, pts[s][1] + dy * 0.5 - dx / dl * ww * sg, ramp(SK).hi); if (krk && s % 2) px(x, pts[s][0] + dy / dl * (ww + 1) * sg, pts[s][1] - dx / dl * (ww + 1) * sg, '#f4f7fa'); } // suckers (the kraken's ringed with hooks)
      tips[j] = pts[N2];
      if (sky && slam && (up > 0.5 || hit > 0.5)) for (s = 1; s < N2; s++) px(x, pts[s][0] + (s % 2 ? 1 : -1) * u, pts[s][1] - u, '#fff0a8'); // lightning crawling along it
    }
    for (k = 1; k < 8; k += 2) arm(k, true); // far arms
    if (squid) { // a long mantle angled back, arrow fins at its tip
      var mb = [hd[0] - H * 0.02, hd[1] - H * 0.05], mt = [hd[0] - H * (0.4 + up * 0.04), hd[1] - H * (0.48 - hit * 0.04)], ax = (mt[0] - mb[0]) / H, ay = (mt[1] - mb[1]) / H, al = Math.sqrt(ax * ax + ay * ay), nx = -ay / al, ny = ax / al, fw = H * 0.16 * (1 + Math.sin(t * 2) * 0.15);
      ax /= al; ay /= al;
      poly(x, [mt[0] + ax * H * 0.06, mt[1] + ay * H * 0.06, mt[0] - ax * H * 0.14 + nx * fw, mt[1] - ay * H * 0.14 + ny * fw, mt[0] - ax * H * 0.24, mt[1] - ay * H * 0.24, mt[0] - ax * H * 0.14 - nx * fw, mt[1] - ay * H * 0.14 - ny * fw], MD.b);
      tube(x, mb, mt, H * 0.34 * br, H * 0.12, M); blob(x, hd[0], hd[1], H * 0.17, H * 0.15, M, null, 1);
      for (k = 0; k < 6; k++) { var cp = mix(mb, mt, 0.15 + k * 0.13); px(x, cp[0] + ((k * 5) % 3 - 1) * u * 2, cp[1] + ((k * 3) % 3 - 1) * u * 2, k % 2 ? '#c4323a' : '#561424'); } // chromatophores
    } else {
      var mc = [hd[0] - H * (0.1 + up * 0.06 - hit * 0.06) * SZ, hd[1] - H * 0.24 * SZ], MRX = H * 0.27 * br * SZ, MRY = H * 0.3 * br * SZ;
      function efin(sd, MM) { var fa = (sd ? -1.0 : -2.3) + Math.sin(t * 2 + sd) * 0.45, fb = [mc[0] + (sd ? H * 0.06 : -H * 0.08), mc[1] - MRY * 0.45], fd = [Math.cos(fa), Math.sin(fa)], fn = [-fd[1], fd[0]], fL = H * 0.2, fW = H * 0.075; poly(x, [fb[0] + fn[0] * fW * 0.5, fb[1] + fn[1] * fW * 0.5, fb[0] + fd[0] * fL * 0.6 + fn[0] * fW, fb[1] + fd[1] * fL * 0.6 + fn[1] * fW, fb[0] + fd[0] * fL, fb[1] + fd[1] * fL, fb[0] + fd[0] * fL * 0.6 - fn[0] * fW, fb[1] + fd[1] * fL * 0.6 - fn[1] * fW, fb[0] - fn[0] * fW * 0.5, fb[1] - fn[1] * fW * 0.5], MM); } // an ear fin it flaps to fly
      if (sky) efin(0, '#8fb8e0');
      if (krk) { var cr = []; for (k = 0; k <= 6; k++) { var ca = 3.5 + k * 0.36; cr.push([mc[0] + Math.cos(ca) * MRX * 0.92, mc[1] + Math.sin(ca) * MRY * 0.92]); } spikes(x, cr, function () { return H * 0.02; }, function (k2) { return H * (0.06 + (k2 % 2) * 0.03); }, MD.b, 0, 6, 1); } // a crest of spikes down its mantle
      blob(x, mc[0], mc[1], MRX, MRY, M, null, 1); blob(x, hd[0], hd[1], H * 0.2 * SZ, H * 0.17 * SZ, M, null, 1); // mantle and head
      if (sky) efin(1, '#bfe0ff');
      if (krk) { for (k = 0; k < 7; k++) { var bn = [mc[0] + (((k * 37) % 13) / 13 - 0.6) * MRX * 1.3, mc[1] + (((k * 23) % 11) / 11 - 0.3) * MRY * 1.1]; rc(x, bn[0], bn[1], 2, 2, '#c4ccd8'); px(x, bn[0] + 1, bn[1], '#56657e'); if (k % 2) { px(x, bn[0] + 2, bn[1] + 1, '#c4ccd8'); px(x, bn[0] - 1, bn[1] + 2, '#c4ccd8'); } } gline(x, [mc[0] - MRX * 0.3, mc[1] - MRY * 0.5], [mc[0] + MRX * 0.1, mc[1] - MRY * 0.05], '#0a2c32'); gline(x, [mc[0] - MRX * 0.2, mc[1] - MRY * 0.35], [mc[0] - MRX * 0.05, mc[1] - MRY * 0.42], '#0a2c32'); } // barnacles crusting it, an old scar
      var SPT = [[-0.12, -0.12], [0.06, -0.2], [-0.02, 0.02], [0.12, -0.04], [-0.16, 0.08]];
      for (k = 0; k < SPT.length; k++) { var so = [mc[0] + SPT[k][0] * H, mc[1] + SPT[k][1] * H]; if (octo) { rc(x, so[0], so[1], 2, 2, '#e0a982'); px(x, so[0] + 2, so[1] + 1, '#e0a982'); } else if (!sky) { px(x, so[0], so[1], '#6fe4dc'); px(x, so[0] + 1, so[1] + 1, '#17787e'); } } // spots; the kraken's glow
    }
    tube(x, [hd[0] - H * 0.08, hd[1] + H * 0.05], [hd[0] - H * 0.19, hd[1] + H * 0.08 + Math.sin(t) * u], H * 0.07, H * 0.05, M); // siphon
    var E = [hd[0] + H * 0.085 * SZ, hd[1] - H * 0.035 * SZ], er = Math.max(2, Math.round(H * 0.06 * SZ)), narrow = up > 0.3 || hit > 0;
    if (BLINK || recoil > 0.5) rc(x, E[0] - er, E[1], 2 * er + 1, 1, '#141a26');
    else {
      for (q = -er; q <= er; q++) { var hw = Math.round(er * 1.2 * Math.sqrt(Math.max(0, 1 - q * q / (er * er + 1)))); rc(x, E[0] - hw, E[1] + q, 2 * hw + 1, 1, q < 0 ? EC : S().shade(EC, -0.25)); } // a round eye
      rc(x, E[0] - er + 1, E[1] - (narrow ? 0 : 1), 2 * er - 1, narrow ? 1 : 2, '#06070d'); px(x, E[0] + er - 1, E[1] - er + 1, '#f4f7fa'); // a bar of a pupil, a glint
    }
    Z(1); blob(x, E[0] - u, E[1] - er * 0.95, er * 1.7, er * 0.6, M, null, 0); Z(0); // the heavy lid hooding its top half
    if (octo) for (k = 0; k < 2; k++) poly(x, [E[0] - er * 1.1 + k * er * 1.3, E[1] - er * 1.3, E[0] - er * 0.3 + k * er * 1.3, E[1] - er * 1.4, E[0] - er * 0.9 + k * er * 1.3, E[1] - er * 2.5], M.li); // horn papillae over its eye
    for (k = 0; k < 8; k += 2) arm(k, false); // near arms
    if (squid) for (k = 0; k < 2; k++) { // two club tentacles, shot out at the target
      var rt = [hd[0] + H * 0.05, hd[1] + H * 0.12 + k * 2], tl = H * (0.5 + hit * 0.45), ta = hit > 0 ? -0.05 + k * 0.1 : up > 0 ? 1.9 + k * 0.2 : 1.25 + Math.sin(t + k) * 0.15, TP = [rt];
      for (q = 1; q <= 6; q++) { var tq = ta + (hit > 0 ? 0 : Math.sin(t * 2 + q * 0.7 + k) * 0.12 * q / 6), np2 = [TP[q - 1][0] + Math.cos(tq) * tl / 6, TP[q - 1][1] + Math.sin(tq) * tl / 6]; if (np2[1] > gy - 1) np2[1] = gy - 1; TP.push(np2); }
      for (q = 0; q < 6; q++) tube(x, TP[q], TP[q + 1], 2, 1.5, k ? MD : M);
      var cl = TP[6]; blob(x, cl[0], cl[1], H * 0.06, H * 0.035, k ? MD : M, SK, 0);
      if (!k) for (q = 0; q < 3; q++) px(x, cl[0] - H * 0.04 + q * H * 0.03, cl[1] + 1, SK);
    }
    if (sky) { for (k = 0; k < 4; k++) blob(x, hd[0] - H * 0.22 + k * H * 0.14, hd[1] + H * (0.15 + (k % 2) * 0.03) + Math.sin(t + k) * u, H * 0.085, H * 0.055, ramp('#f4f7fa'), null, 0); var pr = [[0, 6], [1, 5], [2, 7], [0, 4]][i % 4]; if (tips[pr[0]] && tips[pr[1]]) gbolt(x, tips[pr[0]], tips[pr[1]], 7, i); } // cloud wrapping its arm roots, lightning leaping between its arm tips
    if (hit > 0.9 && a > 1 && tips[6]) dust(x, tips[6][0], gy - u, 7, u, sky ? '#d6dee7' : '#bff8ff'); // the slam
    if (recoil > 0.4) for (k = 0; k < 5; k++) rc(x, hd[0] - H * (0.22 + k * 0.05), hd[1] + H * 0.08 + ((k * 3) % 4) * u, 2 * u, 2 * u, '#141a26'); // a puff of ink
  }
  // a point on a ring of radii R, ry around c, tilted by tl; s = sin of the angle (< 0 on the far half)
  function ringPt(c, R, ry, th, tl) { var co = Math.cos(th), s = Math.sin(th); return [c[0] + co * R * Math.cos(tl) - s * ry * Math.sin(tl), c[1] + co * R * Math.sin(tl) + s * ry * Math.cos(tl), s]; }
  function bubble(x, X, Y, r) { if (r < 2) { px(x, X, Y, '#bff8ff'); px(x, X + 1, Y - 1, '#f4f7fa'); return; } for (var k = 0; k < 12; k++) px(x, X + Math.cos(k * 0.524) * r, Y + Math.sin(k * 0.524) * r, k === 9 ? '#f4f7fa' : '#7ab8ff'); }
  // the heart of Atlantis: a crystal heart the size of a house, its great vessels capped in the old city's gold, beating
  // lub-dub inside a tilted ring of runes and a slow vortex of seawater; it draws the sea in, then looses it as a torrent
  function heartCore(x, P, W, H, anim, i, n) {
    var gy = H + 1, u = H / 40, f = i / n, t = f * 6.283, a = atkK(anim, i), walk = anim === 'walk', k, q;
    var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? Math.min(1, -a) : 0;
    function bp(c) { var d = Math.abs(f - c); d = Math.min(d, 1 - d); return Math.max(0, 1 - d * 9); }
    var beat = anim === 'atk' ? 0 : Math.max(bp(0), bp(0.2) * 0.7), sc = 1 + beat * 0.07 - up * 0.1 + (a > 1 ? 0.14 : hit * 0.04);
    var C = [W * 0.42 - recoil * H * 0.08 + (walk ? Math.sin(t) * u : 0), gy - H * 0.56 + Math.sin(t) * 1.5 * u - up * H * 0.04], cx = C[0], cy = C[1];
    var CR = lined(ramp('#17787e'), '#bff8ff'), CD = lined(ramp('#11505a'), '#6fe4dc'), GO = ramp('#ffb24a'), GL = ['#f4f7fa', '#bff8ff', '#6fe4dc', '#2aa8a8'];
    var spin = t * (walk ? 1.4 : 1) + up * 2.5, tl = -0.2 + recoil * 0.15, RR = H * 0.5, Rry = H * 0.13, VR = H * (0.66 - up * 0.2), rune = up > 0.3 || a > 1 ? '#f4f7fa' : beat > 0.5 ? '#bff8ff' : '#6fe4dc';
    function vortex(far) { // streaks of seawater wheeling round it, drawn in toward it as it charges
      for (k = 0; k < 14; k++) for (q = 0; q < 4; q++) {
        var th = k * 0.449 + spin * 0.8 - q * 0.07, p = ringPt(C, VR * (1 - (k % 3) * 0.06), H * 0.17, th, tl - 0.1);
        if ((p[2] < 0) === far) px(x, p[0], p[1] + (k % 2) * u, q ? (q > 2 ? '#3f80e0' : '#7ab8ff') : '#bff8ff');
      }
    }
    function goldRing(far) { // a ring of the old city's gold turning round it, runes glowing along it
      for (k = 0; k < 28; k++) { var a0 = ringPt(C, RR, Rry, k * 0.2244 + spin * 0.3, tl), a1 = ringPt(C, RR, Rry, (k + 1) * 0.2244 + spin * 0.3, tl); if ((a0[2] + a1[2] < 0) === far) tube(x, a0, a1, Math.max(2, H * 0.035), Math.max(2, H * 0.035), far ? ramp('#c2662f') : GO); }
      for (k = 0; k < 10; k++) { var rp = ringPt(C, RR, Rry, k * 0.628 + spin * 0.3 + 0.1, tl); if ((rp[2] < 0) === far) { px(x, rp[0], rp[1], rune); if (H > 60) { px(x, rp[0] + 1, rp[1], rune); px(x, rp[0], rp[1] - 1, far ? '#2aa8a8' : rune); } } }
    }
    vortex(true); goldRing(true);
    // great vessels: the aortic arch over the top with three branches, the pulmonary trunk in front, each cut off in a gold
    // collar where the old city's conduits held it; light runs up them on every beat
    var lit = beat > 0.2 || up > 0.3, ap = bez([cx - H * 0.02, cy - H * 0.12 * sc], [cx - H * 0.01, cy - H * 0.4], [cx - H * 0.27, cy - H * 0.4], [cx - H * 0.25, cy - H * 0.04], 6);
    function cap(p, d, w) { box(x, p, H * 0.02, w * 0.62, d, GO, 0); px(x, p[0] + Math.cos(d) * H * 0.022, p[1] + Math.sin(d) * H * 0.022, '#0b2e36'); }
    for (k = 0; k < 3; k++) { var bb = ap[1 + k], btp = [bb[0] - H * 0.015 * k, bb[1] - H * (0.13 - k * 0.025) + Math.sin(t + k) * u * 0.5]; tube(x, bb, btp, H * 0.05, H * 0.045, CD); cap(btp, -1.57 - k * 0.12, H * 0.05); }
    for (q = 0; q < 6; q++) tube(x, ap[q], ap[q + 1], H * 0.1, H * 0.09, CR); // the arch, falling away behind the heart
    var pt = bez([cx + H * 0.07, cy - H * 0.1 * sc], [cx + H * 0.08, cy - H * 0.24], [cx + H * 0.13, cy - H * 0.27], [cx + H * 0.15, cy - H * 0.33], 4);
    for (q = 0; q < 4; q++) tube(x, pt[q], pt[q + 1], H * 0.085, H * 0.075, CR);
    cap(pt[4], Math.atan2(pt[4][1] - pt[3][1], pt[4][0] - pt[3][0]), H * 0.075);
    if (lit) for (k = 0; k < 2; k++) { var lp = (k ? pt : ap)[Math.floor(((f * 4 + k * 0.5) % 1) * (k ? 4 : 6))]; px(x, lp[0], lp[1], '#f4f7fa'); px(x, lp[0] + 1, lp[1], '#bff8ff'); }
    // the heart: two atria, two ventricles and the apex, fused crystal with light in the seams
    SEP = true;
    blob(x, cx - H * 0.1, cy - H * 0.1, H * 0.11 * sc, H * 0.09 * sc, CD, null, 0); // left atrium, behind
    blob(x, cx + H * 0.05, cy + H * 0.04, H * 0.19 * sc, H * 0.2 * sc, CR, null, 0); // right ventricle
    blob(x, cx - H * 0.08, cy + H * 0.06, H * 0.15 * sc, H * 0.18 * sc, CR, null, 0); // left ventricle
    tube(x, [cx - H * 0.01, cy + H * 0.12 * sc], [cx + H * 0.06, cy + H * 0.33 * sc], H * 0.26 * sc, H * 0.05, CR); // apex
    blob(x, cx + H * 0.1, cy - H * 0.13, H * 0.1 * sc, H * 0.08 * sc, CR, null, 0); // right atrium
    SEP = false;
    // coronary vessels glowing on its face, brighter on the beat
    var cv = beat > 0.5 || up > 0.4 ? '#bff8ff' : '#6fe4dc', CV = [[[0.02, -0.08], [0.0, 0.05], [0.08, 0.16], [0.05, 0.3]], [[0.12, -0.04], [0.16, 0.06], [0.1, 0.14], [0.13, 0.2]], [[-0.08, -0.02], [-0.12, 0.08], [-0.06, 0.16], [-0.04, 0.22]]];
    for (k = 0; k < CV.length; k++) { var cvp = bez([cx + CV[k][0][0] * H * sc, cy + CV[k][0][1] * H * sc], [cx + CV[k][1][0] * H * sc, cy + CV[k][1][1] * H * sc], [cx + CV[k][2][0] * H * sc, cy + CV[k][2][1] * H * sc], [cx + CV[k][3][0] * H * sc, cy + CV[k][3][1] * H * sc], 10); for (q = 0; q < 10; q++) { px(x, cvp[q][0], cvp[q][1], cv); if (H > 70) px(x, cvp[q][0] + 1, cvp[q][1], '#2aa8a8'); } }
    var ig = 1 + beat * 0.6 + up * 0.9 + (a > 1 ? 0.8 : 0) - recoil * 0.5; // the light inside, seen through the crystal
    glow(x, [['e', cx + H * 0.02, cy + H * 0.08, H * 0.06 * ig, H * 0.07 * ig]], GL, i, true);
    // a band of gold binding it, riveted
    var bd = bez([cx - H * 0.2 * sc, cy - H * 0.02], [cx - H * 0.08, cy + H * 0.16 * sc], [cx + H * 0.12, cy + H * 0.12 * sc], [cx + H * 0.22 * sc, cy - H * 0.04], 6);
    Z(1); for (k = 0; k < 6; k++) tube(x, bd[k], bd[k + 1], Math.max(2, H * 0.04), Math.max(2, H * 0.04), GO); Z(0);
    for (k = 1; k < 6; k += 2) px(x, bd[k][0], bd[k][1], '#fff0a8');
    goldRing(false); vortex(false);
    for (k = 0; k < 6; k++) { var bph = (f + k * 0.37) % 1; bubble(x, cx - H * 0.4 + ((k * 23) % 11) / 11 * H * 0.85 + Math.sin(t * 2 + k) * u, cy + H * 0.35 - bph * H * 0.8, H > 80 ? 2 + (k % 2) : 1); } // bubbles rising
    if (recoil > 0.3) { var ck = [[0.0, -0.1], [0.05, -0.02], [0.0, 0.06], [0.07, 0.14], [0.03, 0.22]]; for (k = 0; k < 4; k++) { var c0 = [cx + ck[k][0] * H, cy + ck[k][1] * H], c1 = [cx + ck[k + 1][0] * H, cy + ck[k + 1][1] * H]; for (q = 0; q <= 4; q++) px(x, c0[0] + (c1[0] - c0[0]) * q / 4, c0[1] + (c1[1] - c0[1]) * q / 4, '#f4f7fa'); } } // a crack of light
    if (up > 0.2) for (k = 0; k < 8; k++) { var ia = k * 0.785 + t, ir = H * (0.62 - up * 0.3) * (1 - ((i + k) % 3) * 0.12); for (q = 0; q < 3; q++) px(x, cx + Math.cos(ia) * (ir + q * 2 * u), cy + Math.sin(ia) * (ir + q * 2 * u) * 0.5, q ? '#7ab8ff' : '#f4f7fa'); } // the sea drawn in
    if (hit > 0) { // the torrent, then its spray
      var bx0 = cx + H * 0.18, bw0 = H * 0.09 * (a > 1 ? 1 : hit), bw1 = H * 0.15 * (a > 1 ? 1 : hit), ex = W - 6;
      if (bw0 > 1.5) glow(x, [['c', bx0, cy + H * 0.02, ex, cy - H * 0.02, bw0, bw1]], BREATH.water, i, true);
      for (k = 0; k < 12; k++) { var sx = bx0 + ((k * 37 + i * 11) % 100) / 100 * (ex - bx0), sy = cy + ((k % 2) ? -1 : 1) * (bw1 * 0.9 + ((k * 5) % 4) * u); px(x, sx, sy, k % 3 ? '#bff8ff' : '#f4f7fa'); }
      if (a > 1) for (k = 0; k < 24; k++) { var sa = k * 0.2618; if ((k * 7 + i) % 3) px(x, cx + Math.cos(sa) * H * 0.42, cy + Math.sin(sa) * H * 0.3, '#bff8ff'); } // the shock of its release
    }
  }
  // Katabra's destroyer god: a horned head of obsidian plates floating over its own molten core, amethyst grown from its
  // crown, one slit eye; the plates part as it draws in heat, the jaw drops and it breathes a beam of magma
  function destroyer(x, P, W, H, anim, i, n) {
    var gy = H + 1, u = H / 40, f = i / n, t = f * 6.283, a = atkK(anim, i), walk = anim === 'walk', k, q;
    var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? Math.min(1, -a) : 0;
    var cx = W * 0.4 - recoil * H * 0.07 - up * H * 0.04 + (walk ? Math.sin(t) * u : 0), cy = gy - H * 0.52 + Math.sin(t) * 1.5 * u - up * H * 0.04, C = [cx, cy];
    var sp = up * H * 0.045 + (a > 1 ? H * 0.04 : hit * H * 0.015) + recoil * H * 0.03, jaw = up * 0.2 + (a > 1 ? 0.6 : hit * 0.45) + recoil * 0.2, FI = BREATH.fire;
    var OB = lined(ramp('#1c2433'), '#ff8a3d'), OH = ramp('#323e53'), tl = -0.15, orb = H * (0.5 - up * 0.16 + (a > 1 ? 0.12 : 0)), osp = t + up * 3;
    G.tex[matId(OB)] = 3;
    function chunks(far) { // obsidian shards circling it, dragged in as it charges, flung out when it fires
      for (k = 0; k < 6; k++) { var p = ringPt(C, orb * (1 - (k % 2) * 0.1), H * 0.13, k * 1.047 + osp, tl); if ((p[2] < 0) === far) box(x, p, H * (0.035 + (k % 3) * 0.01), H * 0.03, k + t, OB, 0); }
    }
    function horn(near) { // swept back from the temple, then up and forward, ridged, the tip burning
      var b = [cx + H * (near ? -0.05 : 0.07), cy - H * (near ? 0.16 : 0.2) - sp], s = near ? 1 : 0.8;
      var hp = bez(b, [b[0] - H * 0.24 * s, b[1] - H * 0.02], [b[0] - H * 0.33 * s, b[1] - H * 0.33 * s], [b[0] - H * 0.13 * s, b[1] - H * 0.42 * s], 7), HM = near ? OH : ramp('#263042');
      for (q = 0; q < 7; q++) tube(x, hp[q], hp[q + 1], H * 0.14 * s * (1 - q * 0.12), H * 0.14 * s * (1 - (q + 1) * 0.12), q > 5 ? ramp('#ff8a3d') : HM);
      for (q = 1; q < 6; q++) { var hd = Math.atan2(hp[q + 1][1] - hp[q][1], hp[q + 1][0] - hp[q][0]), hw = H * 0.065 * s * (1 - q * 0.12); for (var r = -hw; r <= hw; r += 1) px(x, hp[q][0] - Math.sin(hd) * r, hp[q][1] + Math.cos(hd) * r, near ? '#1c2433' : '#141a26'); } // ridges
    }
    chunks(true); horn(false);
    glow(x, [['e', cx + H * 0.02, cy + H * 0.02, H * (0.22 + up * 0.06), H * (0.21 + up * 0.06)]], ['#ffd36b', '#ff8a3d', '#c4323a', '#8a1f2e'], i, true); // the molten core
    for (k = 0; k < 4; k++) shard(x, [cx - H * (0.06 + k * 0.07), cy - H * (0.2 - k * 0.05) - sp], H * (0.27 - k * 0.04), -1.85 - k * 0.32, k === 1 ? '#ff6fc8' : '#b067d4', '#552a80'); // amethyst crown
    SEP = true; // plates of obsidian with magma in the seams
    box(x, [cx - H * 0.17 - sp, cy], H * 0.11, H * 0.18, 0.2, OB, 0); // back of the skull
    box(x, [cx - H * 0.02, cy - H * 0.16 - sp], H * 0.17, H * 0.085, -0.12, OB, 0); // crown
    box(x, [cx - H * 0.05, cy + H * 0.15 + sp], H * 0.13, H * 0.07, 0.1, OB, 0); // throat
    var hg = [cx - H * 0.02, cy + H * 0.06], jc = [hg[0] + Math.cos(jaw + 0.25) * H * 0.15, hg[1] + Math.sin(jaw + 0.25) * H * 0.15 + sp];
    box(x, jc, H * 0.15, H * 0.055, jaw + 0.15, OB, 0); // the jaw, hinged under the skull
    var jt = [jc[0] + Math.cos(jaw + 0.15) * H * 0.13, jc[1] + Math.sin(jaw + 0.15) * H * 0.13];
    box(x, [cx + H * 0.12 + sp, cy - H * 0.01], H * 0.1, H * 0.09, 0.08, OB, 0); // face
    var E = [cx + H * 0.16 + sp, cy - H * 0.02], el = H * (0.03 + up * 0.015 + (a > 1 ? 0.015 : 0));
    blob(x, E[0], E[1], H * 0.035, H * 0.055, VOID, null, 0); // the socket
    box(x, [cx + H * 0.12 + sp * 0.6, cy - H * 0.1 - sp * 0.6], H * 0.11, H * 0.05, 0.3, OB, 0); // the brow, heavy over the eye
    SEP = false;
    if (jaw > 0.15) for (k = 0; k < 3; k++) { var tx = cx + H * (0.08 + k * 0.06) + sp, ty = cy + H * 0.08; poly(x, [tx - H * 0.015, ty, tx + H * 0.015, ty, tx + H * 0.005, ty + H * 0.05], '#b0bccb'); var lt = mix(jc, jt, 0.3 + k * 0.25); poly(x, [lt[0] - H * 0.015, lt[1] - H * 0.04, lt[0] + H * 0.015, lt[1] - H * 0.04, lt[0], lt[1] - H * 0.085], '#8d9bb0'); } // fangs
    if (BLINK && recoil < 0.5) rc(x, E[0] - 1, E[1], 3, 1, '#ff8a3d'); else if (!(recoil > 0.5 && i % 2)) glow(x, [['c', E[0], E[1] - el, E[0], E[1] + el, H * 0.025 + 1, H * 0.025 + 1]], FI, i, false); // one slit eye
    horn(true); chunks(false);
    for (k = 0; k < 8; k++) { var eph = (f * (walk ? 1.5 : 1) + k * 0.13) % 1; px(x, cx - H * 0.3 + ((k * 29) % 13) / 13 * H * 0.6 + Math.sin(t + k) * u, cy + H * 0.1 - eph * H * 0.6, eph < 0.5 ? '#ffb24a' : '#c2662f'); } // embers rising
    for (k = 0; k < 2; k++) { var dph = (f + k * 0.5) % 1; rc(x, cx - H * 0.03 + k * H * 0.06, cy + H * 0.22 + dph * H * 0.25, 1, Math.max(1, 2 * u), dph < 0.6 ? '#ff8a3d' : '#c4323a'); } // magma dripping from its underside
    if (up > 0.2) for (k = 0; k < 6; k++) { var ia = 0.5 + k * 1.1, ir = H * (0.5 - up * 0.25) * (1 - ((i + k) % 3) * 0.15); px(x, jt[0] + Math.cos(ia) * ir, jt[1] + Math.sin(ia) * ir * 0.5, '#ffd36b'); px(x, jt[0] + Math.cos(ia) * (ir + 2 * u), jt[1] + Math.sin(ia) * (ir + 2 * u) * 0.5, '#ff8a3d'); } // heat drawn in to the jaw
    if (hit > 0) { // the beam from its throat
      var b0 = [cx + H * 0.2 + sp, cy + H * 0.1], bw0 = H * 0.07 * (a > 1 ? 1 : hit), ex = W - 6;
      if (bw0 > 1.5) glow(x, [['c', b0[0], b0[1], ex, b0[1] + H * 0.04, bw0, bw0 * 1.6]], FI, i, true);
      for (k = 0; k < 10; k++) px(x, b0[0] + ((k * 41 + i * 13) % 100) / 100 * (ex - b0[0]), b0[1] + ((k % 2) ? -1 : 1) * (bw0 * 1.4 + ((k * 3) % 4) * u), k % 2 ? '#ffd36b' : '#ff8a3d'); // sparks off it
    }
  }
  // Apeiron, the absolute void: a sphere of nothing with a disc of burning matter wheeling round it, the light of the
  // disc's far side bent over its top and under its bottom, and an eye that opens in the dark; it pulls the world in,
  // then the void bursts outward in a ring and lances of black glass
  function voidCore(x, P, W, H, anim, i, n) {
    var gy = H + 1, u = H / 40, f = i / n, t = f * 6.283, a = atkK(anim, i), walk = anim === 'walk', k, q, X, Y;
    var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? Math.min(1, -a) : 0;
    var cx = W * 0.47 - recoil * H * 0.05, cy = gy - H * 0.55 + Math.sin(t) * u, Rs = H * 0.19 * (1 + up * 0.06 - recoil * 0.06), C = [cx, cy];
    var tl = -0.12 + recoil * 0.12 + (walk ? Math.sin(t) * 0.03 : 0), ct = Math.cos(tl), st = Math.sin(tl), R0 = Rs * 1.3, R1 = Rs * (3.1 + up * 0.25), fl2 = 0.2, sw = t * (walk ? 1.5 : 1) + up * 3;
    var DC = ['#fff0a8', '#ffd36b', '#ffb24a', '#ff6fc8', '#b067d4', '#7c41a8', '#552a80', '#36195a'], hot = up > 0.4 || a > 1 ? 1 : 0;
    function disc(front) { // banded, streaked by turbulence, brighter on the side wheeling toward us
      var ex = R1 + 1, ey = R1 * (fl2 + Math.abs(st)) + 2;
      for (Y = Math.floor(cy - ey); Y <= cy + ey; Y++) for (X = Math.floor(cx - ex); X <= cx + ex; X++) {
        var dx = X - cx, dy = Y - cy, lx = dx * ct + dy * st, ly = (dy * ct - dx * st) / fl2, r = Math.sqrt(lx * lx + ly * ly);
        if (r < R0 || r > R1 || (ly > 0) !== front) continue;
        var s = (r - R0) / (R1 - R0), th = Math.atan2(ly, lx), tb = Math.sin(th * 3 + r * 0.35 / u - sw * 2) + Math.sin(th * 7 - r * 0.2 / u + sw);
        if (s > 0.7 && tb + (s - 0.7) * 6 > 1.2) continue; // a ragged rim
        var ix = Math.floor(s * 7.5 + tb * 0.45 - hot + (lx < 0 ? -0.6 : 0.5));
        px(x, X, Y, DC[Math.max(0, Math.min(7, ix))]);
      }
    }
    function stars(front) { // matter spiralling in
      var N2 = 10 + Math.round(up * 8);
      for (k = 0; k < N2; k++) {
        var ph = (f * (1 + up) + k / N2) % 1, rr = R1 * (1.25 - ph * 0.85), an = k * 2.4 + ph * 3 + sw * 0.5, lx = Math.cos(an) * rr, ly = Math.sin(an) * rr * fl2;
        if ((ly > 0) !== front) continue;
        var X0 = cx + lx * ct - ly * st, Y0 = cy + lx * st + ly * ct; px(x, X0, Y0, k % 3 ? '#d6dee7' : '#f4f7fa');
        if (up > 0.2) { px(x, X0 + Math.sin(an) * 2 * u, Y0 - Math.cos(an) * u, '#b067d4'); } // stretched as it falls
      }
    }
    disc(false); stars(false);
    blob(x, cx, cy, Rs, Rs, VOID, null, 0); // the void itself
    for (k = 0; k < 64; k++) { var pa = k * 0.0982, pr = Rs + 0.6; if (!(recoil > 0.3 && k % 3 === 0)) px(x, cx + Math.cos(pa) * pr, cy + Math.sin(pa) * pr, Math.sin(pa) < 0 ? '#ffd36b' : '#7c41a8'); } // photon ring
    // the eye that opens in the dark: an almond of dim violet, a ringed iris, a slit pupil; it looks at what it hunts
    var eo = BLINK ? 0.08 : recoil > 0 ? 0.15 : up > 0 ? 0.5 + up * 0.5 : a > 1 ? 1 : hit > 0 ? 0.6 + hit * 0.4 : 0.42 + Math.sin(t) * 0.08;
    var ew = Rs * 0.62, eh = Math.max(1, Rs * 0.42 * eo), E = [cx + Rs * 0.1, cy - Rs * 0.05], ir = Rs * 0.34, IC = [E[0] + Rs * 0.14, E[1]], pw = Math.max(0.6, ir * (a > 1 || up > 0.6 ? 0.1 : 0.22));
    for (Y = Math.floor(E[1] - eh); Y <= E[1] + eh; Y++) {
      var yy = (Y - E[1]) / eh, hw = ew * (1 - yy * yy);
      for (X = Math.round(E[0] - hw); X <= E[0] + hw; X++) {
        var ddx = X - IC[0], ddy = Y - IC[1], dd = Math.sqrt(ddx * ddx + ddy * ddy);
        px(x, X, Y, dd < ir && Math.abs(ddx) < pw ? '#06070d' : dd < ir * 0.55 ? '#ff6fc8' : dd < ir ? '#b067d4' : Math.abs(yy) > 0.7 ? '#1e1030' : '#36195a');
      }
    }
    if (eo > 0.3) px(x, IC[0] + ir * 0.5, IC[1] - ir * 0.5, '#f4f7fa');
    // the far side of the disc, bent over its top and under its bottom
    var lw = Math.max(2, Rs * 0.16);
    for (k = 0; k <= 80; k++) {
      var la = Math.PI + k / 80 * Math.PI, end = Math.min(k, 80 - k) / 80;
      for (q = 0; q < lw; q++) if (end > 0.04 || q < 1) px(x, cx + Math.cos(la) * (Rs * 1.08 + q), cy + Math.sin(la) * (Rs * 1.08 + q), DC[Math.max(0, Math.min(7, Math.floor(q / lw * 4 + (end < 0.12 ? 2 : 0) - hot)))]);
    }
    for (k = 8; k <= 32; k++) { var lb = k / 40 * Math.PI; px(x, cx + Math.cos(lb) * Rs * 1.06, cy + Math.sin(lb) * Rs * 1.06, k % 2 ? '#ffb24a' : '#b067d4'); }
    disc(true); stars(true);
    if (hit > 0) { // the void bursts: a ring, and lances of black glass flung at what it faces
      var Rr = Rs * (a > 1 ? 1.7 : 1.7 + (1 - hit) * 1.6);
      for (k = 0; k < 72; k++) { var ra = k * 0.0873; if ((k * 5 + i) % 4) { px(x, cx + Math.cos(ra) * Rr, cy + Math.sin(ra) * Rr * 0.8, '#b067d4'); px(x, cx + Math.cos(ra) * (Rr - 1.5), cy + Math.sin(ra) * (Rr - 1.5) * 0.8, '#1e1030'); } }
      for (k = 0; k < 5; k++) { var la2 = (k - 2) * 0.2, lr = Rs * (1.1 + (a > 1 ? 0 : (1 - hit) * 1.2)); shard(x, [cx + Math.cos(la2) * lr, cy + Math.sin(la2) * lr], H * (0.22 + (k % 2) * 0.08) * (a > 1 ? 1 : 0.6 + hit * 0.4), la2, '#7c41a8', '#1e1030'); }
    }
  }
  // ---------------- quadrupeds ----------------
  // Every four-legged species is one skeleton posed per archetype (QK): the body is swept from a side profile so it
  // lights as one smooth form (soft swells for shoulder and haunch, a saddle over the back, a pale belly, coat markings
  // painted on the same clay), the legs reach on two bones with paws (elbow behind, stifle forward, hock behind the
  // foot), hooves (long cannons, a fetlock, a keratin wedge), a lizard's sprawl or a mole's spades, and each archetype
  // brings its own neck, head, tail and attack: pounce, charge, rear or lunge.
  function qcrs(a, b, c, d, t) { var t2 = t * t; return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t2 * t); }
  function qprof(rows, X, col) { // a profile column at X, Catmull-Rom between rows [x, top, bottom]
    var n = rows.length, k = 0; while (k < n - 2 && rows[k + 1][0] < X) k++;
    var b = rows[k], c = rows[k + 1], tt = Math.max(0, Math.min(1, (X - b[0]) / ((c[0] - b[0]) || 1)));
    return qcrs(rows[Math.max(0, k - 1)][col], b[col], c[col], rows[Math.min(n - 1, k + 2)][col], tt);
  }
  // a rotated frame: local (dx, dy) turned by ang about the local pivot (px, py), placed at (ox, oy); inv maps back
  function qframe(ox, oy, ang, px0, py0) {
    var px1 = px0 || 0, py1 = py0 || 0, c = Math.cos(ang), s = Math.sin(ang);
    var F = function (dx, dy) { dx -= px1; dy -= py1; return [ox + px1 + dx * c - dy * s, oy + py1 + dx * s + dy * c]; };
    F.inv = function (X, Y) { var dx = X - ox - px1, dy = Y - oy - py1; return [px1 + dx * c + dy * s, py1 - dx * s + dy * c]; };
    F.a = ang; return F;
  }
  // body swept from its side profile (rows [x, top, bottom] in frame F, rear to front): round in section (o.k depth to
  // height), swells o.sw [x, y, rx, ry, h] raised on it as muscle; o.mk(x, y, q) may give another material (belly,
  // saddle, stripes) for a pixel at section height q (-1 back .. 1 belly), still the same mass, so it lights as one form
  function qsweep(F, rows, M, o) {
    G.seq++;
    G.fl[G.seq] = [-0.8 * Math.cos(F.a || 0) - 0.6 * Math.sin(F.a || 0), -0.8 * Math.sin(F.a || 0) + 0.6 * Math.cos(F.a || 0), 0];
    var mat = matId(M), mass = massOf(mat), T = o.tex || 0, sw = o.sw || [], k = o.k || 0.8, x0 = rows[0][0], x1 = rows[rows.length - 1][0], N = Math.ceil(x1 - x0) + 1, TP = [], BT = [], y0 = 1e9, y1 = -1e9, j, X, Y;
    for (j = 0; j < N; j++) { TP[j] = qprof(rows, x0 + j, 1); BT[j] = qprof(rows, x0 + j, 2); y0 = Math.min(y0, TP[j]); y1 = Math.max(y1, BT[j]); }
    var X0 = 1e9, X1 = -1e9, Y0 = 1e9, Y1 = -1e9;
    [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].forEach(function (q) { var w = F(q[0], q[1]); X0 = Math.min(X0, w[0]); X1 = Math.max(X1, w[0]); Y0 = Math.min(Y0, w[1]); Y1 = Math.max(Y1, w[1]); });
    for (Y = Math.floor(Y0) - 1; Y <= Math.ceil(Y1) + 1; Y++) for (X = Math.floor(X0) - 1; X <= Math.ceil(X1) + 1; X++) {
      var L = F.inv(X, Y); j = Math.round(L[0] - x0); if (j < 0 || j >= N || L[1] < TP[j] - 0.5 || L[1] > BT[j] + 0.5) continue;
      var r = Math.max(0.5, (BT[j] - TP[j]) / 2), q = Math.max(-1, Math.min(1, (L[1] - TP[j] - r) / r)), xe = (L[0] - (x0 + x1) / 2) / ((x1 - x0) / 2), z = r * k * Math.sqrt(Math.max(0.04, 1 - q * q)) * Math.sqrt(Math.max(0.05, 1 - xe * xe * xe * xe));
      for (var e = 0; e < sw.length; e++) { var ex = (L[0] - sw[e][0]) / sw[e][2], ey = (L[1] - sw[e][1]) / sw[e][3], d = ex * ex + ey * ey; if (d < 1) z += sw[e][4] * (1 - d) * (1 - d); }
      var mm = o.mk ? o.mk(L[0], L[1], q) : -1; if (mm < 0) mm = mat;
      if (G.tex[mm] === undefined) G.tex[mm] = T;
      shape(X, Y, z, mm, mass, G.tex[mm], Math.round(L[0]), Math.round(L[1]));
    }
    return mass;
  }
  // a leg as a chain of bones through the joints J with a width at each; lift raises it off the body toward the foot,
  // so a near thigh grows out of the hip but shows its fold over the flank
  function qlimb(x, J, Wd, M, lift) { for (var k = 0; k < J.length - 1; k++) tube(x, J[k], J[k + 1], Wd[k], Wd[k + 1], M, null, k ? lift : 0, lift); }
  function qpoly(x, R, s, a, col) { var o = []; for (var k = 0; k < a.length; k += 2) { var q = R(a[k] * s, a[k + 1] * s); o.push(q[0], q[1]); } poly(x, o, col); }
  function qhash(a, b) { return ((a * 73856093) ^ (b * 19349663)) >>> 0; }
  // an almond eye under a lid line: iris, pupil toward the front (a slit for cats and lizards), a catch light; shut on blinks
  function qeye(x, q, s, col, slit) {
    var X = Math.round(q[0]), Y = Math.round(q[1]), w = Math.max(2, Math.round(s * 0.3)), h = Math.max(1, Math.round(s * 0.17));
    if (BLINK) { rc(x, X - 1, Y + h - 1, w + 1, 1, '#141a26'); return; }
    rc(x, X - 1, Y - 1, w + 1, 1, '#141a26'); rc(x, X, Y, w, h, col);
    if (w >= 3) { var pw = slit ? 1 : Math.max(1, Math.round(w * 0.4)); rc(x, X + w - pw - (slit ? 1 : 0), Y, pw, h, '#06070d'); if (h >= 2) px(x, X + 1, Y, '#fff0a8'); }
  }
  function qpaw(x, ft, s, M, near, claws) { // toes forward, heel up, a flat sole
    blob(x, ft[0] + s * 0.3, ft[1] - s * 0.32, s * 0.72, s * 0.4, M, null, 0, 0.75);
    if (near && claws && s > 2.5) for (var c = 0; c < 2; c++) px(x, ft[0] + s * (0.95 - c * 0.38), ft[1] - (c ? 0 : 1), '#d6dee7');
  }
  function qhoof(x, ft, s, col, near) { // a keratin wedge: sloped front, flat sole
    poly(x, [ft[0] - s * 0.5, ft[1] - s * 0.85, ft[0] + s * 0.22, ft[1] - s * 0.85, ft[0] + s * 0.7, ft[1] + 0.5, ft[0] - s * 0.55, ft[1] + 0.5], near ? col : S().shade(col, -0.35));
  }
  // archetypes: wh withers height, bd chest depth, bl body length (of H); prof the side profile in (bl, bd) units, rear to
  // front, 0 the withers line; sj shoulder, hj hip, nb neck base on the body; hd head centre from the neck base (of H), hs
  // head unit, ha head pitch; fw / hw leg widths (of bd) at each joint; fl / hl bone lengths (of the joint's height)
  var QK = {
    canid: { wh: 0.58, bd: 0.32, bl: 0.72, sj: [0.32, 0.52], hj: [-0.32, 0.4], nb: [0.36, 0.24], hd: [0.21, -0.1], hs: 0.175, ha: 0.1, nw: 0.62,
      prof: [[-0.5, 0.28, 0.6], [-0.46, 0.08, 0.8], [-0.38, 0.02, 0.84], [-0.26, 0.06, 0.66], [-0.12, 0.08, 0.62], [0.02, 0.06, 0.74], [0.14, 0.02, 0.92], [0.26, 0, 1], [0.38, 0.06, 0.97], [0.47, 0.2, 0.8], [0.52, 0.42, 0.62]],
      sw: [[0.27, 0.42, 0.2, 0.42, 0.16], [-0.33, 0.4, 0.18, 0.45, 0.2]], fw: [0.55, 0.3, 0.17, 0.15], hw: [0.7, 0.34, 0.17, 0.15], fl: [0.45, 0.4, 0.2], hl: [0.42, 0.4, 0.3], ma: 0.3, pa: 0.22,
      foot: 'paw', ps: 0.2, tail: 'bush', head: 'canid', atk: 'pounce', eye: '#ffb24a', cs: 0.34, bq: 0.5 },
    felid: { wh: 0.5, bd: 0.3, bl: 0.84, sj: [0.32, 0.5], hj: [-0.33, 0.34], nb: [0.4, 0.3], hd: [0.17, -0.04], hs: 0.16, ha: 0.06, nw: 0.66,
      prof: [[-0.5, 0.22, 0.6], [-0.45, 0.04, 0.82], [-0.34, -0.02, 0.86], [-0.2, 0.06, 0.7], [-0.04, 0.08, 0.74], [0.12, 0.03, 0.9], [0.26, -0.04, 1], [0.38, 0, 0.98], [0.47, 0.16, 0.84], [0.52, 0.4, 0.64]],
      sw: [[0.24, 0.38, 0.2, 0.45, 0.16], [-0.33, 0.36, 0.17, 0.45, 0.17]], fw: [0.62, 0.34, 0.22, 0.2], hw: [0.75, 0.34, 0.18, 0.16], fl: [0.46, 0.42, 0.2], hl: [0.44, 0.42, 0.32], ma: 0.36, pa: 0.2,
      foot: 'paw', ps: 0.24, tail: 'rope', head: 'felid', atk: 'pounce', eye: '#bfe08e', cs: 0.3, claws: 1 },
    suid: { wh: 0.56, bd: 0.38, bl: 0.8, sj: [0.3, 0.56], hj: [-0.3, 0.4], nb: [0.4, 0.34], hd: [0.15, 0.1], hs: 0.19, ha: 0.42, nw: 0.95,
      prof: [[-0.5, 0.32, 0.64], [-0.45, 0.14, 0.8], [-0.33, 0.08, 0.86], [-0.15, 0.04, 0.92], [0.05, -0.05, 0.98], [0.2, -0.15, 1], [0.32, -0.16, 0.99], [0.43, -0.04, 0.92], [0.5, 0.2, 0.76]],
      sw: [[0.22, 0.3, 0.22, 0.45, 0.14], [-0.3, 0.38, 0.17, 0.42, 0.1]], fw: [0.52, 0.24, 0.12, 0.11], hw: [0.62, 0.26, 0.12, 0.11], fl: [0.44, 0.4, 0.22], hl: [0.42, 0.4, 0.3], ma: 0.18, pa: 0.3,
      foot: 'hoof', ps: 0.16, hcol: '#24181a', tail: 'stub', head: 'suid', atk: 'charge', eye: '#ef5a45', cs: 0.18 },
    bovid: { wh: 0.58, bd: 0.4, bl: 0.86, sj: [0.3, 0.56], hj: [-0.33, 0.34], nb: [0.4, 0.3], hd: [0.15, 0.12], hs: 0.2, ha: 0.55, nw: 1.0,
      prof: [[-0.5, 0.16, 0.6], [-0.46, 0.02, 0.8], [-0.36, -0.02, 0.86], [-0.2, 0.03, 0.9], [0, 0.02, 0.96], [0.16, -0.08, 1], [0.28, -0.16, 1.02], [0.4, -0.08, 0.98], [0.49, 0.18, 0.8]],
      sw: [[0.22, 0.34, 0.22, 0.45, 0.14], [-0.33, 0.34, 0.17, 0.45, 0.12]], fw: [0.5, 0.22, 0.12, 0.13], hw: [0.62, 0.26, 0.12, 0.13], fl: [0.44, 0.4, 0.24], hl: [0.42, 0.42, 0.32], ma: 0.12, pa: 0.25,
      foot: 'hoof', ps: 0.24, hcol: '#24181a', tail: 'tuft', head: 'bovid', atk: 'charge', eye: '#ef5a45', cs: 0.2 },
    caprid: { wh: 0.54, bd: 0.36, bl: 0.7, sj: [0.32, 0.52], hj: [-0.32, 0.34], nb: [0.4, 0.26], hd: [0.15, -0.12], hs: 0.16, ha: 0.3, nw: 0.8,
      prof: [[-0.5, 0.2, 0.6], [-0.44, 0.03, 0.82], [-0.32, 0, 0.88], [-0.15, 0.04, 0.9], [0.05, 0.02, 0.95], [0.22, -0.06, 1], [0.36, -0.06, 0.98], [0.46, 0.1, 0.86], [0.51, 0.36, 0.66]],
      sw: [[0.24, 0.36, 0.2, 0.42, 0.12], [-0.32, 0.36, 0.17, 0.42, 0.12]], fw: [0.46, 0.24, 0.13, 0.13], hw: [0.56, 0.26, 0.13, 0.13], fl: [0.44, 0.42, 0.24], hl: [0.42, 0.42, 0.32], ma: 0.14, pa: 0.25,
      foot: 'hoof', ps: 0.2, hcol: '#352322', tail: 'flag', head: 'caprid', atk: 'rear', eye: '#ffd36b', cs: 0.3 },
    murid: { wh: 0.42, bd: 0.3, bl: 0.8, sj: [0.3, 0.6], hj: [-0.3, 0.45], nb: [0.42, 0.45], hd: [0.15, 0.02], hs: 0.17, ha: 0.16, nw: 0.75,
      prof: [[-0.5, 0.28, 0.78], [-0.44, 0, 0.94], [-0.32, -0.14, 1], [-0.14, -0.12, 0.98], [0.04, 0, 0.96], [0.2, 0.14, 0.92], [0.36, 0.26, 0.88], [0.46, 0.38, 0.8], [0.51, 0.5, 0.72]],
      sw: [[-0.3, 0.45, 0.18, 0.45, 0.14]], fw: [0.34, 0.18, 0.12, 0.11], hw: [0.75, 0.32, 0.14, 0.12], fl: [0.46, 0.42, 0.2], hl: [0.44, 0.4, 0.36], ma: 0.5, pa: 0.3,
      foot: 'paw', ps: 0.26, pcol: '#d8ae88', tail: 'whip', head: 'murid', atk: 'pounce', eye: '#141a26', cs: 0.25 },
    talpid: { wh: 0.46, bd: 0.44, bl: 0.95, sj: [0.36, 0.62], hj: [-0.3, 0.55], nb: [0.44, 0.48], hd: [0.07, 0.03], hs: 0.13, ha: 0.12, nw: 0.95,
      prof: [[-0.5, 0.36, 0.76], [-0.42, 0.1, 0.95], [-0.25, 0, 1], [0, -0.02, 1], [0.25, 0.04, 0.98], [0.42, 0.14, 0.92], [0.5, 0.32, 0.78]],
      sw: [], fw: [0.4, 0.3, 0.24, 0.2], hw: [0.36, 0.22, 0.16, 0.14], fl: [0.4, 0.4, 0.3], hl: [0.4, 0.4, 0.3], ma: 0.4, pa: 0.4,
      foot: 'paw', ffoot: 'spade', pcol: '#e0a982', ps: 0.3, tail: 'stub', head: 'talpid', atk: 'lunge', eye: '#141a26', cs: 0.1 },
    saurian: { wh: 0.36, bd: 0.22, bl: 0.9, sj: [0.34, 0.5], hj: [-0.34, 0.45], nb: [0.44, 0.3], hd: [0.14, -0.04], hs: 0.15, ha: 0.04, nw: 0.8,
      prof: [[-0.5, 0.25, 0.75], [-0.42, 0.06, 0.92], [-0.3, 0.02, 0.96], [-0.1, 0.05, 1], [0.1, 0.04, 1], [0.3, 0.02, 0.96], [0.44, 0.12, 0.86], [0.5, 0.3, 0.72]],
      sw: [[0.3, 0.5, 0.15, 0.5, 0.12], [-0.34, 0.45, 0.15, 0.5, 0.14]], fw: [0.62, 0.46, 0.34, 0.28], hw: [0.75, 0.5, 0.34, 0.28], fl: [0.6, 0.62, 0.14], hl: [0.62, 0.62, 0.16], ma: 0.6, pa: 0.4,
      foot: 'claw', ps: 0.4, tail: 'drag', head: 'saurian', atk: 'lunge', eye: '#ffd36b', cs: 0.35, sprawl: 1 },
    equid: { wh: 0.55, bd: 0.27, bl: 0.74, sj: [0.33, 0.48], hj: [-0.33, 0.3], nb: [0.4, 0.14], hd: [0.2, -0.28], hs: 0.14, ha: 0.95, nw: 0.66,
      prof: [[-0.5, 0.25, 0.6], [-0.45, 0.04, 0.8], [-0.36, -0.02, 0.86], [-0.2, 0.04, 0.88], [0, 0.06, 0.96], [0.2, 0, 1], [0.34, -0.04, 0.98], [0.45, 0.12, 0.84], [0.51, 0.36, 0.65]],
      sw: [[0.26, 0.36, 0.2, 0.42, 0.12], [-0.33, 0.32, 0.18, 0.42, 0.14]], fw: [0.36, 0.17, 0.09, 0.12], hw: [0.5, 0.2, 0.09, 0.12], fl: [0.44, 0.4, 0.24], hl: [0.42, 0.42, 0.32], ma: 0.1, pa: 0.25,
      foot: 'hoof', ps: 0.24, hcol: '#352322', tail: 'hair', head: 'equid', atk: 'rear', eye: '#24181a', cs: 0.12 },
    griffin: { wh: 0.56, bd: 0.32, bl: 0.8, sj: [0.33, 0.5], hj: [-0.33, 0.32], nb: [0.4, 0.2], hd: [0.17, -0.17], hs: 0.16, ha: 0.1, nw: 0.74,
      prof: [[-0.5, 0.28, 0.62], [-0.45, 0.08, 0.82], [-0.35, 0.03, 0.84], [-0.2, 0.08, 0.68], [-0.04, 0.06, 0.78], [0.14, 0, 0.95], [0.28, -0.04, 1.02], [0.4, 0.04, 1], [0.48, 0.22, 0.86], [0.52, 0.45, 0.7]],
      sw: [[-0.33, 0.36, 0.17, 0.45, 0.16]], fw: [0.3, 0.15, 0.1, 0.1], hw: [0.55, 0.24, 0.13, 0.12], fl: [0.46, 0.42, 0.2], hl: [0.44, 0.42, 0.32], ma: 0.34, pa: 0.15,
      foot: 'paw', ffoot: 'talon', ps: 0.22, tail: 'tuft', head: 'griffin', atk: 'rear', eye: '#ffb24a', cs: 0.25 },
    behemoth: { wh: 0.62, bd: 0.42, bl: 0.88, sj: [0.3, 0.55], hj: [-0.32, 0.38], nb: [0.42, 0.32], hd: [0.12, 0.1], hs: 0.18, ha: 0.32, nw: 0.95,
      prof: [[-0.5, 0.28, 0.64], [-0.45, 0.08, 0.84], [-0.34, 0.03, 0.92], [-0.15, 0.03, 0.98], [0.05, -0.06, 1], [0.2, -0.16, 1], [0.32, -0.18, 0.98], [0.44, -0.02, 0.9], [0.51, 0.26, 0.72]],
      sw: [[0.22, 0.38, 0.22, 0.45, 0.12], [-0.32, 0.38, 0.18, 0.45, 0.12]], fw: [0.46, 0.32, 0.27, 0.3], hw: [0.56, 0.34, 0.27, 0.3], fl: [0.44, 0.4, 0.22], hl: [0.42, 0.42, 0.26], ma: 0.05, pa: 0.08,
      foot: 'pad', ps: 0.32, tail: 'stub', head: 'behemoth', atk: 'rear', cs: 0.16 },
    guardian: { wh: 0.56, bd: 0.36, bl: 0.74, sj: [0.32, 0.5], hj: [-0.33, 0.34], nb: [0.38, 0.24], hd: [0.16, -0.12], hs: 0.19, ha: 0.06, nw: 0.85,
      prof: [[-0.5, 0.3, 0.65], [-0.44, 0.08, 0.86], [-0.34, 0.04, 0.88], [-0.2, 0.08, 0.76], [0, 0.04, 0.86], [0.2, -0.02, 1], [0.36, 0.02, 1], [0.46, 0.16, 0.85], [0.52, 0.4, 0.65]],
      sw: [[0.26, 0.4, 0.2, 0.42, 0.16], [-0.33, 0.38, 0.17, 0.42, 0.18]], fw: [0.46, 0.25, 0.17, 0.15], hw: [0.58, 0.26, 0.15, 0.14], fl: [0.46, 0.42, 0.2], hl: [0.44, 0.42, 0.32], ma: 0.3, pa: 0.18,
      foot: 'paw', ps: 0.26, tail: 'curl', head: 'guardian', atk: 'pounce', eye: '#6fe4dc', cs: 0.12, claws: 1 },
    badger: { wh: 0.44, bd: 0.4, bl: 0.68, sj: [0.32, 0.56], hj: [-0.3, 0.42], nb: [0.42, 0.34], hd: [0.15, 0.02], hs: 0.17, ha: 0.14, nw: 0.85,
      prof: [[-0.5, 0.36, 0.62], [-0.45, 0.1, 0.86], [-0.32, 0, 0.98], [-0.1, -0.04, 1], [0.1, 0, 1], [0.3, 0.08, 0.96], [0.44, 0.22, 0.86], [0.5, 0.4, 0.7]],
      sw: [[0.28, 0.45, 0.18, 0.45, 0.12], [-0.3, 0.42, 0.18, 0.45, 0.12]], fw: [0.46, 0.28, 0.2, 0.16], hw: [0.5, 0.26, 0.17, 0.14], fl: [0.44, 0.4, 0.24], hl: [0.42, 0.4, 0.3], ma: 0.4, pa: 0.3,
      foot: 'claw', ps: 0.3, tail: 'stub', head: 'badger', atk: 'lunge', eye: '#141a26', cs: 0.2 }
  };
  // a head swept from its side profile, rows [x, top, bottom, upper lip] in head units (rear to front): one clean form
  // like the body; with the mouth open the bottom rises to the lip and the lower jaw swings down from its hinge over a
  // dark mouth. jaw: [hinge x, hinge y, length, thickness, swing]
  function qhead(x, R, s, rows, jaw, op, C, mkf) {
    var belM = matId(C.BEL), open = op > 0.12, k;
    if (open && jaw) {
      var hq = R(jaw[0] * s, jaw[1] * s), JR = qframe(hq[0], hq[1], R.a + op * jaw[4]), mo = [];
      rows.forEach(function (r) { if (r[0] >= jaw[0]) { var q = R(r[0] * s, r[3] * s); mo.push(q[0], q[1]); } });
      for (k = 4; k >= 0; k--) { var q2 = JR(jaw[2] * s * k / 4, -jaw[3] * s * 0.2); mo.push(q2[0], q2[1]); }
      poly(x, mo, '#2e0b14');
      qsweep(JR, [[-jaw[3] * s * 0.5, -jaw[3] * s * 0.4, jaw[3] * s * 0.6], [jaw[2] * s * 0.5, -jaw[3] * s * 0.45, jaw[3] * s * 0.55], [jaw[2] * s, -jaw[3] * s * 0.2, jaw[3] * s * 0.3]], C.M, { k: 0.8, mk: function (lx, ly, q) { return q > 0.15 ? belM : -1; } });
    }
    qsweep(R, rows.map(function (r) { return [r[0] * s, r[1] * s, (open && jaw ? r[3] : r[2]) * s]; }), C.M, { k: 0.85, mk: mkf || function (lx, ly, q) { return q > 0.55 ? belM : -1; } });
  }
  // heads, drawn in the head frame R (origin the skull centre, facing +x) at unit s, mouth open by op
  var QH = {
    canid: function (x, R, s, op, C, P) {
      var e = function (dx, dy) { return R(dx * s, dy * s); }, M = C.M, k;
      qpoly(x, R, s, [-0.6, -0.26, -0.24, -0.42, -0.56, -1.0], C.MB.li); // far ear, peeking behind
      qhead(x, R, s, [[-0.62, -0.08, 0.22, 0.22], [-0.5, -0.34, 0.42, 0.42], [-0.28, -0.48, 0.52, 0.52], [-0.02, -0.5, 0.5, 0.5], [0.2, -0.4, 0.44, 0.3], [0.38, -0.24, 0.4, 0.24], [0.62, -0.17, 0.36, 0.2], [0.86, -0.13, 0.32, 0.17], [1.06, -0.09, 0.27, 0.15], [1.16, 0, 0.18, 0.12]], [-0.02, 0.32, 1.08, 0.24, 0.62], op, C);
      if (op > 0.25) for (k = 0; k < 2; k++) { var tq = e(1.02 - k * 0.5, 0.16); rc(x, tq[0], tq[1], 1, Math.max(1, s * 0.14), '#f4f7fa'); }
      else for (k = 0; k < 9; k++) { var mq = e(1.04 - k * 0.07, 0.19 + k * 0.012); px(x, mq[0], mq[1], C.MB.sd); } // lip line
      var nq = e(1.12, -0.02); rc(x, nq[0] - 1, nq[1] - 1, Math.max(2, s * 0.2), Math.max(2, s * 0.18), '#0d1018'); // nose
      qpoly(x, R, s, [-0.46, -0.36, 0.04, -0.46, -0.28, -1.1], M.b); if (s > 7) qpoly(x, R, s, [-0.34, -0.42, -0.06, -0.47, -0.27, -0.88], C.MB.b); // near ear, darker inside
      qeye(x, e(0.22, -0.2), s, C.eye, 0);
    },
    felid: function (x, R, s, op, C, P) {
      var e = function (dx, dy) { return R(dx * s, dy * s); }, M = C.M, k, belM = matId(C.BEL), MKc = P.mark || '#141a26';
      qpoly(x, R, s, [-0.58, -0.28, -0.28, -0.44, -0.52, -0.74], C.MB.li); // far ear
      qhead(x, R, s, [[-0.62, -0.05, 0.3, 0.3], [-0.48, -0.36, 0.5, 0.5], [-0.25, -0.5, 0.58, 0.58], [0, -0.52, 0.56, 0.5], [0.25, -0.44, 0.5, 0.36], [0.45, -0.3, 0.46, 0.3], [0.62, -0.18, 0.42, 0.26], [0.76, -0.1, 0.36, 0.22], [0.84, 0, 0.26, 0.18]], [-0.05, 0.3, 0.86, 0.28, 0.75], op, C,
        function (lx, ly, q) { return q > 0.25 && lx > 0.1 * s || q > 0.6 ? belM : -1; }); // pale whisker pads and chin
      if (op > 0.25) { var f1 = e(0.7, 0.22), f2 = e(0.5, 0.24); rc(x, f1[0], f1[1], 1, Math.max(2, s * 0.2), '#f4f7fa'); rc(x, f2[0], f2[1], 1, Math.max(1, s * 0.14), '#f4f7fa'); } // fangs
      else { var m0 = e(0.78, 0.1); px(x, m0[0], m0[1] + 1, C.DK.b); for (k = 0; k < 4; k++) { var mq = e(0.74 - k * 0.08, 0.2 + k * 0.01); px(x, mq[0], mq[1], C.MB.sd); } } // mouth
      var nq = e(0.8, -0.02); rc(x, nq[0] - 1, nq[1], Math.max(2, s * 0.18), Math.max(1, s * 0.12), '#561424'); // nose
      if (P.stripe) for (k = 0; k < 3; k++) qpoly(x, R, s, [-0.36 + k * 0.17, -0.5, -0.3 + k * 0.17, -0.5, -0.26 + k * 0.15, -0.28 + (k % 2) * 0.06], MKc); // forehead bars
      if (P.stripe) for (k = 0; k < 2; k++) qpoly(x, R, s, [-0.5 + k * 0.12, 0.0 + k * 0.1, -0.12 + k * 0.08, 0.06 + k * 0.08, -0.14 + k * 0.08, 0.12 + k * 0.08], MKc); // cheek stripes
      if (P.spot && s > 6) for (k = 0; k < 4; k++) { var sq = e(-0.4 + k * 0.16, -0.34 + (k % 2) * 0.12); px(x, sq[0], sq[1], MKc); }
      qpoly(x, R, s, [-0.44, -0.4, -0.06, -0.5, -0.34, -0.82], M.b); if (s > 7) qpoly(x, R, s, [-0.36, -0.44, -0.12, -0.5, -0.32, -0.7], C.MB.b); // near ear, rounded and small
      qeye(x, e(0.28, -0.2), s * 1.05, C.eye, 1);
    },
    suid: function (x, R, s, op, C, P) {
      var e = function (dx, dy) { return R(dx * s, dy * s); }, M = C.M, k, TK = ramp('#e8dcc8');
      qpoly(x, R, s, [-0.58, -0.3, -0.3, -0.42, -0.62, -0.84], C.MB.li); // far ear
      qhead(x, R, s, [[-0.62, -0.18, 0.34, 0.34], [-0.42, -0.44, 0.58, 0.58], [-0.12, -0.5, 0.62, 0.56], [0.2, -0.42, 0.5, 0.36], [0.5, -0.32, 0.36, 0.26], [0.82, -0.25, 0.27, 0.2], [1.12, -0.21, 0.22, 0.17], [1.32, -0.2, 0.2, 0.15]], [-0.08, 0.36, 1.22, 0.3, 0.5], op, C);
      var dq = e(1.36, 0.0); blob(x, dq[0], dq[1], 0.09 * s, 0.22 * s, ramp('#b77a5c')); px(x, dq[0], dq[1] + s * 0.04, '#2e0b14'); // snout disc, nostril
      if (op <= 0.12) for (k = 0; k < 7; k++) { var mq = e(1.2 - k * 0.09, 0.15 + k * 0.025); px(x, mq[0], mq[1], C.MB.sd); } // mouth line
      var t0 = e(0.86, 0.2 + op * 0.3), t1 = e(1.0, -0.06 + op * 0.25), t2 = e(0.86, -0.26 + op * 0.2); tube(x, t0, t1, 0.17 * s, 0.11 * s, TK); tube(x, t1, t2, 0.11 * s, 1, TK); // tusk curving up and back
      qpoly(x, R, s, [-0.44, -0.4, -0.12, -0.5, -0.4, -0.92], M.b); if (s > 8) qpoly(x, R, s, [-0.36, -0.44, -0.18, -0.5, -0.36, -0.78], C.MB.b); // near ear, small and erect
      qpoly(x, R, s, [-0.1, -0.5, 0.42, -0.36, 0.36, -0.28, -0.08, -0.4], C.MB.b); // brow ridge over the small eye
      qeye(x, e(0.1, -0.3), s * 0.75, C.eye, 0);
    },
    bovid: function (x, R, s, op, C, P) {
      var e = function (dx, dy) { return R(dx * s, dy * s); }, M = C.M, HN = ramp('#e8dcc8'), HF = ramp('#b98a68'), k, MZ = matId(ramp(S().shade(P.col, 0.3)));
      tube(x, e(-0.3, -0.46), e(-0.05, -0.92), 0.3 * s, 0.2 * s, HF); tube(x, e(-0.05, -0.92), e(0.2, -1.06), 0.2 * s, 1, HF); // far horn
      qpoly(x, R, s, [-0.42, -0.26, -0.24, -0.34, -0.86, -0.08], C.MB.sd); // far ear, out sideways
      qhead(x, R, s, [[-0.56, -0.3, 0.3, 0.3], [-0.36, -0.5, 0.5, 0.5], [-0.05, -0.52, 0.55, 0.5], [0.3, -0.4, 0.5, 0.36], [0.65, -0.3, 0.46, 0.32], [0.95, -0.26, 0.44, 0.3], [1.15, -0.22, 0.4, 0.28], [1.26, -0.12, 0.3, 0.22]], [0.0, 0.42, 1.12, 0.3, 0.38], op, C,
        function (lx, ly, q) { return lx > 0.92 * s ? MZ : -1; }); // pale wet muzzle
      var nq = e(1.2, -0.04); rc(x, nq[0], nq[1], Math.max(1, s * 0.12), Math.max(1, s * 0.12), '#141a26'); // nostril
      for (k = 0; k < 4; k++) { var cq = e(-0.3 + k * 0.1, -0.52); tuft(x, cq[0], cq[1], s * 0.26, R.a - 1.3 + k * 0.35, s * 0.18, C.MB); } // curly poll
      qpoly(x, R, s, [-0.36, -0.3, -0.16, -0.38, -0.84, -0.04], M.b); // near ear
      var hb = e(-0.2, -0.46), hm = e(0.12, -0.96), ht = e(0.5, -1.1); tube(x, hb, hm, 0.36 * s, 0.22 * s, HN); tube(x, hm, ht, 0.22 * s, 1, HN); var hd = e(0.44, -1.1); px(x, hd[0], hd[1], '#352322'); // near horn sweeping up and forward
      qeye(x, e(0.16, -0.24), s * 0.8, C.eye, 0);
    },
    caprid: function (x, R, s, op, C, P) {
      var e = function (dx, dy) { return R(dx * s, dy * s); }, M = C.M, HC = ramp(P.hcol || '#4a302a'), k;
      qpoly(x, R, s, [-0.24, -0.06, 0.0, -0.14, -0.68, 0.12], C.MB.sd); // far ear
      var hp0 = [e(-0.05, -0.38), e(-0.3, -0.86), e(-0.74, -0.98), e(-1.04, -0.66), e(-0.98, -0.3)], hw0 = [0.34, 0.3, 0.24, 0.15, 0.05];
      for (k = 0; k < 4; k++) tube(x, hp0[k], hp0[k + 1], hw0[k] * s, hw0[k + 1] * s, HC); // horn sweeping back over the neck
      if (s > 5) for (k = 1; k < 7; k++) { var hq = qbez(hp0, k / 7); px(x, hq[0], hq[1], HC.dk); } // growth ridges
      qhead(x, R, s, [[-0.5, -0.2, 0.3, 0.3], [-0.3, -0.42, 0.46, 0.46], [0, -0.45, 0.44, 0.4], [0.3, -0.36, 0.36, 0.28], [0.6, -0.26, 0.3, 0.22], [0.9, -0.18, 0.24, 0.18], [1.02, -0.1, 0.18, 0.14]], [0.0, 0.3, 0.98, 0.22, 0.4], op, C);
      var nq = e(0.98, -0.04); px(x, nq[0], nq[1], '#141a26');
      tuft(x, e(0.62, 0.3)[0], e(0.62, 0.3)[1], s * (0.62 + op * 0.1), 1.75, s * 0.26, ramp(S().shade(P.col, 0.2))); // beard
      qpoly(x, R, s, [-0.18, -0.06, 0.06, -0.14, -0.6, 0.14], M.b); // near ear
      var ey = e(0.2, -0.08); if (BLINK) rc(x, ey[0] - 1, ey[1], 3, 1, '#141a26'); else { rc(x, ey[0] - 1, ey[1] - 1, 3, 1, '#141a26'); rc(x, ey[0], ey[1], Math.max(2, s * 0.26), 1, C.eye); if (s > 7) rc(x, ey[0], ey[1] + 1, Math.max(2, s * 0.26), 1, '#141a26'); } // a slot pupil
    },
    murid: function (x, R, s, op, C, P) {
      var e = function (dx, dy) { return R(dx * s, dy * s); }, M = C.M, PK = ramp('#d8ae88'), k;
      var fe = e(-0.42, -0.5); blob(x, fe[0], fe[1], 0.3 * s, 0.32 * s, C.MB); // far ear
      qhead(x, R, s, [[-0.56, -0.2, 0.3, 0.3], [-0.35, -0.42, 0.44, 0.44], [-0.05, -0.44, 0.42, 0.38], [0.3, -0.32, 0.32, 0.24], [0.6, -0.2, 0.22, 0.16], [0.85, -0.1, 0.14, 0.1], [0.98, -0.02, 0.08, 0.06]], [-0.05, 0.28, 0.9, 0.18, 0.5], op, C);
      var nq = e(0.98, -0.04); rc(x, nq[0] - 1, nq[1] - 1, 2, 2, '#e0a982'); // pink nose
      var tq = e(0.84, 0.12); rc(x, tq[0], tq[1], 1, 1 + Math.round(op * s * 0.25), '#ffd36b'); // incisors
      if (s > 6) for (k = 0; k < 3; k++) { var wq = e(0.82, 0.02); for (var w2 = 1; w2 < s * 0.55; w2++) px(x, wq[0] + w2, wq[1] + (k - 1) * w2 * 0.35, k === 1 ? '#8d9bb0' : '#6f7e96'); } // whiskers
      var ne = e(-0.22, -0.56); blob(x, ne[0], ne[1], 0.34 * s, 0.36 * s, M); blob(x, ne[0] + s * 0.05, ne[1] + s * 0.03, 0.2 * s, 0.22 * s, PK); // near ear, pink inside
      var ey = e(0.3, -0.16); if (BLINK) rc(x, ey[0], ey[1], 2, 1, '#141a26'); else { rc(x, ey[0], ey[1] - (s > 7 ? 1 : 0), 2, s > 7 ? 2 : 1, P.eyeN ? C.eye : '#141a26'); px(x, ey[0] + 1, ey[1] - (s > 7 ? 1 : 0), '#d6dee7'); } // beady eye
    },
    talpid: function (x, R, s, op, C, P) {
      var e = function (dx, dy) { return R(dx * s, dy * s); }, M = C.M, k;
      tube(x, e(-0.5, 0), e(1.05, 0.16), 1.2 * s, 0.36 * s, M, C.bel); // a cone of a head, no neck
      var st = e(1.16, 0.16); for (k = 0; k < 7; k++) { var sa = k * 0.9; rc(x, st[0] + Math.cos(sa) * s * 0.14, st[1] + Math.sin(sa) * s * 0.14, Math.max(1, s * 0.12), Math.max(1, s * 0.12), k % 2 ? '#e0a982' : '#ff6fc8'); } // star nose
      if (op > 0.2) { var mo = e(0.8, 0.34); rc(x, mo[0], mo[1], Math.max(2, s * 0.3), 1 + Math.round(op), '#2e0b14'); px(x, mo[0], mo[1], '#f4f7fa'); }
      var ey = e(0.34, -0.14); if (!BLINK) px(x, ey[0], ey[1], '#06070d');
    },
    saurian: function (x, R, s, op, C, P) {
      var e = function (dx, dy) { return R(dx * s, dy * s); }, M = C.M, k, fo = Math.max(op, P.frillOpen || 0);
      if (P.frill && fo > 0.3) for (k = 0; k < 5; k++) { var fa = -1.9 + k * 0.48, fr = s * (0.9 + fo * 0.9); qpoly(x, R, 1, [-0.3 * s, 0, -0.3 * s + Math.cos(fa - 0.24) * fr, Math.sin(fa - 0.24) * fr, -0.3 * s + Math.cos(fa + 0.24) * fr, Math.sin(fa + 0.24) * fr], k % 2 ? P.frill : S().shade(P.frill, -0.25)); } // the frill fanned open
      else if (P.frill) { qpoly(x, R, s, [-0.42, -0.36, -0.2, -0.3, -0.18, 0.36, -0.46, 0.42, -0.66, 0.04], S().shade(P.frill, -0.2)); } // folded back along the neck
      qhead(x, R, s, [[-0.56, -0.2, 0.26, 0.26], [-0.3, -0.36, 0.38, 0.38], [0, -0.38, 0.36, 0.3], [0.35, -0.3, 0.3, 0.22], [0.7, -0.22, 0.24, 0.16], [1.0, -0.16, 0.18, 0.12], [1.12, -0.08, 0.11, 0.08]], [-0.2, 0.24, 1.26, 0.22, 0.75], op, C);
      if (op > 0.25) for (k = 0; k < 4; k++) { var tq = e(0.95 - k * 0.24, 0.16); px(x, tq[0], tq[1], '#f4f7fa'); }
      else for (k = 0; k < 12; k++) { var mq = e(1.06 - k * 0.1, 0.12 + k * 0.012); px(x, mq[0], mq[1], C.MB.sd); } // long mouth line
      qpoly(x, R, s, [-0.14, -0.38, 0.4, -0.3, 0.34, -0.2, -0.08, -0.24], C.MB.b); // brow ridge
      var nq = e(1.02, -0.08); px(x, nq[0], nq[1], '#141a26');
      if (P.crest) for (k = 0; k < 3; k++) qpoly(x, R, s, [-0.5 + k * 0.22, -0.3, -0.36 + k * 0.22, -0.34, -0.56 + k * 0.22, -0.62 - (k % 2) * 0.12], P.crest); // head crest
      qeye(x, e(0.12, -0.2), s, C.eye, 1);
    },
    equid: function (x, R, s, op, C, P) {
      var e = function (dx, dy) { return R(dx * s, dy * s); }, M = C.M, MN = C.MN, k, MZ = matId(ramp(S().shade(P.col, P.pink ? -0.05 : -0.18)));
      qpoly(x, R, s, [-0.46, -0.36, -0.24, -0.44, -0.44, -0.92], C.MB.li); // far ear
      qhead(x, R, s, [[-0.52, -0.28, 0.4, 0.4], [-0.3, -0.44, 0.56, 0.56], [0, -0.42, 0.52, 0.46], [0.35, -0.34, 0.34, 0.28], [0.7, -0.28, 0.26, 0.22], [1.0, -0.26, 0.26, 0.2], [1.2, -0.22, 0.26, 0.2], [1.32, -0.1, 0.18, 0.14]], [0.0, 0.4, 1.2, 0.2, 0.3], op, C,
        function (lx, ly, q) { return lx > 1.05 * s ? MZ : -1; }); // soft muzzle
      var nq = e(1.24, -0.12); px(x, nq[0], nq[1], '#24181a'); if (s > 7) px(x, nq[0] - 1, nq[1], '#24181a'); // nostril
      for (k = 0; k < 5; k++) { var mq = e(1.28 - k * 0.07, 0.12 + k * 0.01); px(x, mq[0], mq[1], C.MB.sd); } // lips
      qpoly(x, R, s, [-0.38, -0.4, -0.14, -0.46, -0.3, -1.0], M.b); if (s > 7) qpoly(x, R, s, [-0.32, -0.43, -0.2, -0.46, -0.29, -0.84], C.MB.b); // near ear
      for (k = 0; k < 3; k++) { var fq = e(-0.22 + k * 0.08, -0.42); tuft(x, fq[0], fq[1], s * (0.5 - k * 0.08), R.a + 0.35 + k * 0.25, s * 0.2, MN); } // forelock
      qeye(x, e(0.14, -0.2), s, C.eye, 0);
    },
    griffin: function (x, R, s, op, C, P) {
      var e = function (dx, dy) { return R(dx * s, dy * s); }, FM = C.FM, k, BK = P.beakc || '#ffb24a';
      for (k = 0; k < 5; k++) { var rq = e(-0.42 + k * 0.05, -0.2 + k * 0.17); tuft(x, rq[0], rq[1], s * (0.62 - k * 0.04), R.a + 2.55 + k * 0.1, s * 0.3, FM); } // feather ruff
      qhead(x, R, s, [[-0.56, -0.1, 0.3, 0.3], [-0.4, -0.4, 0.46, 0.46], [-0.1, -0.5, 0.48, 0.48], [0.2, -0.42, 0.4, 0.4], [0.38, -0.28, 0.28, 0.28]], null, 0, { M: FM, BEL: FM }); // head
      if (op > 0.15) qpoly(x, R, s, [0.38, 0.12, 0.8, 0.16, 0.72, 0.3 + op * 0.4, 0.4, 0.34], '#2e0b14');
      var JR = qframe(e(0.38, 0.18)[0], e(0.38, 0.18)[1], R.a + op * 0.5); qpoly(x, JR, s, [0, 0, 0.42, 0.04, 0.26, 0.18, 0, 0.16], S().shade(BK, -0.25)); // lower mandible
      qpoly(x, R, s, [0.3, -0.28, 0.72, -0.2, 0.98, 0.06, 0.94, 0.36, 0.84, 0.22, 0.38, 0.16], BK); // hooked upper beak
      qpoly(x, R, s, [0.86, 0.14, 0.98, 0.06, 0.94, 0.36], S().shade(BK, -0.45)); // dark hook tip
      qpoly(x, R, s, [0.28, -0.3, 0.44, -0.3, 0.42, 0.14, 0.3, 0.12], '#ffd36b'); // cere
      qpoly(x, R, s, [-0.1, -0.36, 0.44, -0.34, 0.36, -0.16, -0.04, -0.18], C.FB.b); // hard brow
      qeye(x, e(0.16, -0.1), s, C.eye, 0);
      if (P.crown) { var cq = e(-0.1, -0.5); qpoly(x, R, s, [-0.3, -0.42, 0.2, -0.46, 0.06, -0.86, -0.04, -0.6, -0.16, -0.9], P.crown); } // royal crest
    },
    behemoth: function (x, R, s, op, C, P) {
      var e = function (dx, dy) { return R(dx * s, dy * s); }, M = C.M, HN = ramp(P.hornc || '#b98a68'), HF = ramp(S().shade(P.hornc || '#b98a68', -0.35)), k;
      tube(x, e(-0.12, -0.46), e(-0.5, -0.9), 0.5 * s, 0.32 * s, HF); tube(x, e(-0.5, -0.9), e(-0.36, -1.24), 0.32 * s, 1, HF); // far horn
      if (op > 0.15) qpoly(x, R, s, [0.25, 0.5, 0.92, 0.6, 0.86, 0.72 + op * 0.45, 0.3, 0.74], P.maw || '#2e0b14');
      var jh = e(0.08, 0.48), JR = qframe(jh[0], jh[1], R.a + op * 0.4);
      tube(x, JR(0, 0), JR(0.8 * s, 0.08 * s), 0.58 * s, 0.42 * s, M, C.bel); // heavy jaw
      var tu = JR(0.7 * s, -0.1 * s); tube(x, tu, [tu[0] + s * 0.14, tu[1] - s * 0.42], 0.24 * s, 1, HN); // lower tusk
      var q0 = e(0, 0); blob(x, q0[0], q0[1], 0.64 * s, 0.58 * s, M); // skull
      tube(x, e(0.2, 0.04), e(0.86, 0.42), 0.96 * s, 0.76 * s, M); // massive face
      var nq = e(1.02, 0.36); px(x, nq[0], nq[1], '#06070d'); px(x, nq[0], nq[1] + 2, '#06070d');
      SEP = true; box(x, e(0.2, -0.36), 0.36 * s, 0.18 * s, R.a - 0.2, C.PL, 0); SEP = false; // brow plate
      var hb = e(0.0, -0.5), hm = e(0.42, -1.0), ht = e(0.9, -1.12); tube(x, hb, hm, 0.56 * s, 0.34 * s, HN); tube(x, hm, ht, 0.34 * s, 1, HN); // near horn
      if (s > 6) for (k = 1; k < 4; k++) { var rq = qbez([hb, hm, ht], k / 4); px(x, rq[0], rq[1], HN.sd); }
      var ey = e(0.36, -0.12); if (BLINK) rc(x, ey[0] - 1, ey[1], 3, 1, '#141a26'); else { rc(x, ey[0] - 1, ey[1], Math.max(2, s * 0.28), Math.max(1, s * 0.12), C.eye); px(x, ey[0], ey[1], '#fff0a8'); }
    },
    guardian: function (x, R, s, op, C, P) {
      var e = function (dx, dy) { return R(dx * s, dy * s); }, M = C.M, MN = C.MN, k;
      op = Math.max(op, 0.22); // a guardian's maw is never shut
      for (k = 0; k < 7; k++) { var a2 = 1.7 + k * 0.62, mq = e(-0.15 + Math.cos(a2) * 0.6, 0.05 + Math.sin(a2) * 0.58); blob(x, mq[0], mq[1], 0.3 * s, 0.28 * s, MN); } // curled mane round the face
      if (op > 0.15) qpoly(x, R, s, [0.15, 0.3, 0.95, 0.32, 0.9, 0.42 + op * 0.55, 0.2, 0.55], '#2e0b14');
      var jh = e(0.05, 0.36), JR = qframe(jh[0], jh[1], R.a + op * 0.55);
      tube(x, JR(0, 0), JR(0.85 * s, 0.02 * s), 0.42 * s, 0.34 * s, M); // square jaw
      var f1 = JR(0.75 * s, -0.2 * s); rc(x, f1[0], f1[1] - Math.max(1, s * 0.2), 1, Math.max(2, s * 0.22), '#f4f7fa'); // lower fang
      var q0 = e(0, 0); blob(x, q0[0], q0[1], 0.6 * s, 0.54 * s, M); // skull
      tube(x, e(0.3, 0.08), e(0.9, 0.16), 0.78 * s, 0.64 * s, M); // blunt muzzle
      var nq = e(1.0, 0.04); rc(x, nq[0] - 2, nq[1] - 1, Math.max(3, s * 0.34), Math.max(2, s * 0.18), '#141a26'); // flat nose
      var u1 = e(0.85, 0.36); rc(x, u1[0], u1[1], 1, Math.max(2, s * 0.24), '#f4f7fa'); // upper fang
      qpoly(x, R, s, [-0.1, -0.42, 0.62, -0.34, 0.52, -0.14, 0.0, -0.2], C.MB.b); // heavy brow
      var rq = e(-0.12, -0.32); rc(x, rq[0], rq[1], Math.max(2, s * 0.2), 1, P.runec || '#6fe4dc'); // rune on the brow
      var ey = e(0.3, -0.1), es = Math.max(2, Math.round(s * 0.26)); if (BLINK) rc(x, ey[0] - 1, ey[1], es + 1, 1, '#141a26'); else { rc(x, ey[0] - 1, ey[1] - 1, es + 1, es, C.eye); px(x, ey[0], ey[1] - 1, '#ffffff'); }
    },
    badger: function (x, R, s, op, C, P) {
      var e = function (dx, dy) { return R(dx * s, dy * s); }, M = C.M, k, WS = ramp(S().shade(P.col, 0.35));
      var fe = e(-0.36, -0.42); blob(x, fe[0], fe[1], 0.22 * s, 0.2 * s, C.MB); // far ear
      qhead(x, R, s, [[-0.56, -0.22, 0.32, 0.32], [-0.32, -0.44, 0.46, 0.46], [0, -0.46, 0.44, 0.38], [0.3, -0.34, 0.34, 0.24], [0.58, -0.2, 0.24, 0.16], [0.76, -0.06, 0.14, 0.1]], [0.0, 0.28, 0.74, 0.2, 0.55], op, C,
        function (lx, ly, q) { return q > 0.2 && lx > 0.05 * s ? matId(WS) : -1; }); // pale cheeks and muzzle
      var nq = e(0.78, -0.04); rc(x, nq[0] - 1, nq[1] - 1, 2, 2, '#0d1018');
      if (op > 0.25) { var tq = e(0.82, 0.3); px(x, tq[0], tq[1], '#f4f7fa'); }
      var ne = e(-0.3, -0.42); blob(x, ne[0], ne[1], 0.22 * s, 0.2 * s, M); // small round ear
      var ey = e(0.3, -0.18); if (!BLINK) { rc(x, ey[0], ey[1], 2, 1, '#06070d'); px(x, ey[0] + 1, ey[1], P.eye2 || '#ffb24a'); }
    }
  };
  function qbez(P4, q) { // a point along a polyline of control points (for ridges along horns)
    var n = P4.length - 1, k = Math.min(n - 1, Math.floor(q * n)), tt = q * n - k; return mix(P4[k], P4[k + 1], tt);
  }
  // tails from the root TB, swaying by sw (-1..1) and raised by up: bush (canid: thick, fluffy, a pale tip), rope (cat:
  // long, hangs then curls up, dark tip), whip (rat: naked and thin, along the ground), tuft (bull, griffon: a cord and a
  // tassel), stub (boar, mole, badger), flag (goat: short and upright), drag (lizard: thick at the root, tapering low),
  // hair (horse: falling strands), curl (guardian: stone flame-curls)
  function qtail(x, K, P, C, TB, H, u, sw, up, gy) {
    var ty = K.tail, k, pts, wf, MT = C.M;
    var bz = function (c1, c2, p3, m) { return bez(TB, [TB[0] + c1[0] * H, TB[1] + c1[1] * H], [TB[0] + c2[0] * H, TB[1] + c2[1] * H], [TB[0] + p3[0] * H, Math.min(gy - 1, TB[1] + p3[1] * H)], m); };
    if (ty === 'bush') { pts = bz([-0.12, 0.02 - up * 0.1], [-0.24, 0.14 - up * 0.18], [-0.3 + sw * 0.03, 0.4 - up * 0.38], 8); wf = function (q) { return H * 0.05 * (0.5 + 0.9 * Math.sin(q * 3.0)); }; }
    else if (ty === 'rope') { pts = bz([-0.12, 0.26 - up * 0.12], [-0.46, 0.4 - up * 0.2], [-0.62, 0.08 - up * 0.2 + sw * 0.04], 10); wf = function (q) { return H * 0.05 * (1 - q * 0.25); }; }
    else if (ty === 'whip') { MT = ramp(K.pcol || '#d8ae88'); pts = bz([-0.18, 0.2], [-0.5, 0.42], [-0.86, 0.36 + sw * 0.03], 10); wf = function (q) { return Math.max(1, H * 0.042 * (1 - q * 0.85)); }; }
    else if (ty === 'tuft') { pts = bz([-0.08, 0.06 - up * 0.1], [-0.16, 0.26 - up * 0.2], [-0.13 + sw * 0.04, 0.44 - up * 0.3], 6); wf = function (q) { return Math.max(1, H * 0.03); }; }
    else if (ty === 'stub') { pts = bz([-0.05, -0.02], [-0.09, 0.02], [-0.12, 0.07 + sw * 0.01], 3); wf = function (q) { return H * (K.head === 'badger' ? 0.07 : 0.045) * (1 - q * 0.5); }; }
    else if (ty === 'flag') { pts = bz([-0.04, -0.04], [-0.08, -0.07], [-0.1, -0.08 + sw * 0.01], 3); wf = function (q) { return H * 0.05 * (1 - q * 0.6); }; }
    else if (ty === 'drag') { pts = bz([-0.28, 0.08 - up * 0.08], [-0.58, 0.26 + sw * 0.04], [-0.98, 0.24 - sw * 0.03], 12); wf = function (q) { return Math.max(1, H * K.bd * 0.62 * Math.pow(1 - q, 1.25)); }; }
    else if (ty === 'hair') { MT = C.MN; for (k = 0; k < 3; k++) { var s2 = bz([-0.1, -0.05 - up * 0.1], [-0.22 - k * 0.015, 0.06 + k * 0.03], [-0.2 - k * 0.025 + sw * 0.04, 0.44 + (k % 2) * 0.04 - up * 0.2], 7); for (var j = 0; j < 7; j++) { var hw2 = function (q) { return H * (0.075 - k * 0.012) * (0.55 + Math.sin(q * 2.6) * 0.6); }; tube(x, s2[j], s2[j + 1], hw2(j / 7), hw2((j + 1) / 7), k === 1 ? C.MNB : MT); } } return; }
    else if (ty === 'curl') { MT = C.MN; pts = bz([-0.05, -0.1 - up * 0.04], [0.02, -0.2], [0.12 + sw * 0.02, -0.17], 6); wf = function (q) { return H * 0.06 * (1 - q * 0.2); }; }
    else return;
    for (k = 0; k < pts.length - 1; k++) { var q0 = k / (pts.length - 1), q1 = (k + 1) / (pts.length - 1), tip = ty === 'rope' && q0 > 0.88 || ty === 'bush' && q0 > 0.8; tube(x, pts[k], pts[k + 1], wf(q0) * 2, wf(q1) * 2, tip ? (ty === 'bush' ? C.TIP : C.DK) : MT); }
    var e = pts[pts.length - 1];
    if (ty === 'bush') for (k = 2; k < pts.length - 1; k += 2) tuft(x, pts[k][0], pts[k][1] + wf(k / 8) * 0.6, H * 0.06, 2.3 + k * 0.05, H * 0.035, MT); // ragged underside
    if (ty === 'tuft') for (k = 0; k < 3; k++) tuft(x, e[0], e[1] - u, H * 0.08, 1.35 + k * 0.25, H * 0.035, C.DK); // tassel
    if (ty === 'curl') for (k = 0; k < 3; k++) { var cq = [e[0] - H * (0.03 + k * 0.05), e[1] - H * (0.02 - k * 0.035)]; blob(x, cq[0], cq[1], H * (0.06 - k * 0.008), H * (0.055 - k * 0.008), k % 2 ? C.MNB : MT); } // stone curls on the rump
    if (ty === 'whip' && H > 30) for (k = 2; k < pts.length - 1; k += 2) px(x, pts[k][0], pts[k][1], MT.sd); // rings
    if (ty === 'rope' && P.stripe && H > 40) for (k = 3; k < pts.length - 2; k += 2) tube(x, mix(pts[k], pts[k + 1], 0.3), mix(pts[k], pts[k + 1], 0.55), wf(k / 10) * 2.05, wf(k / 10) * 2.05, ramp(P.mark || '#141a26')); // thin dark rings
  }
  function quad(x, P, W, H, anim, i, n) {
    var K = QK[P.kind] || QK.canid, u = H / 24, gy = H + 1, f = i / n, t = f * 6.283, run = anim === 'run', walk = anim === 'walk' || run, a = atkK(anim, i), nm = P.name || '', k;
    var wind = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, peak = a > 1, rec = anim === 'hurt' ? -a : 0, sty = K.atk;
    var BL = H * K.bl * (P.blm || 1), BD = H * K.bd * (P.bdm || 1), WH = H * K.wh * (P.whm || 1), hs = H * K.hs * (P.hsm || 1);
    // coats: base, far side in shade, deep (inner ears, lips), pale belly; mane and feathers when the species has them
    var C = { M: ramp(P.col), MB: ramp(S().shade(P.col, -0.3)), DK: ramp(S().shade(P.col, -0.55)), bel: P.bel || S().shade(P.col, K.cs), eye: P.el !== 'none' && P.eye !== '#ef5a45' ? P.eye : P.eyeN || K.eye || P.eye };
    C.BEL = ramp(C.bel); C.SAD = null; /* shortcut: saddle coats read as stripes on the swept body, off until it shades better */ C.TIP = ramp(P.tip || C.bel); var mc = typeof P.mane === 'string' ? P.mane : S().shade(P.col, -0.2); C.MN = ramp(mc); C.MNB = ramp(S().shade(mc, -0.3)); // mane: a colour, or a flag for the hackles
    C.FM = ramp(P.fcol || P.col); C.FB = ramp(S().shade(P.fcol || P.col, -0.35)); C.PL = P.platec ? ramp(P.platec) : ramp(S().shade(P.col, -0.38)); C.MBN = ramp(S().shade(P.fcol || P.col, -0.3));
    var furT = P.stone ? 3 : P.scale ? 2 : 8; [C.M, C.MB, C.BEL, C.MN, C.MNB, C.FM, C.TIP].forEach(function (m) { G.tex[matId(m)] = furT; }); // every part of the coat shares its texture
    // pose: body shift (dx, dy), pitch, head pitch and reach, per attack style; hurt recoils; idle breathes
    var dx = 0, dy = 0, pit = 0, hA = 0, hX = 0, hY = 0, op = 0, up = 0, rearUp = false;
    if (sty === 'pounce') { dx = -wind * 0.06 * BL + hit * 0.26 * BL; dy = wind * 0.12 * WH - (peak ? 0.24 : 0) * WH; pit = wind * 0.1 - (peak ? 0.16 : hit * 0.05); hA = wind * 0.25 - hit * 0.2; op = peak ? 1 : hit > 0.6 ? 0.8 : wind > 0.5 ? 0.25 : 0; up = hit; }
    else if (sty === 'charge') { dx = -wind * 0.08 * BL + hit * 0.22 * BL; dy = wind * 0.05 * WH; pit = wind * 0.06 - hit * 0.04; hA = wind * 0.5 + (hit ? (a > 0.8 ? 0.45 - (a - 0.8) * 2.6 : a * 0.3) : 0); hY = wind * 0.06 * H; op = peak ? 0.4 : 0; up = hit * 0.5; }
    else if (sty === 'rear') { rearUp = wind > 0; pit = -wind * 0.62 + (hit ? 0.08 * hit : 0); dx = -wind * 0.05 * BL + hit * 0.14 * BL; hA = -wind * 0.25 + hit * 0.2; op = wind > 0.6 ? 0.6 : peak ? 0.8 : 0; up = wind; }
    else { dx = -wind * 0.1 * BL + hit * 0.18 * BL; dy = wind * 0.04 * WH; hX = -wind * 0.06 * H + hit * 0.1 * H; hY = wind * 0.03 * H; hA = -wind * 0.15 + hit * 0.1; op = peak || hit > 0.6 ? 1 : wind > 0.6 ? 0.4 : 0; }
    if (rec) { dx -= rec * 0.06 * BL; pit -= rec * 0.06; hA -= rec * 0.35; op = Math.max(op, rec > 0.5 ? 0.45 : 0); }
    if (run) { pit -= 0.1 * Math.cos(t - 1.885); hA += 0.06 * Math.cos(t - 1.885); } // the hind legs throw its front up, the forelegs its rump
    var bob = run ? -Math.cos(2 * t - 1.257) * H * 0.045 : walk ? Math.abs(Math.cos(t)) * u * 0.7 : anim === 'idle' ? Math.sin(t) * u * 0.3 : 0;
    var bx = W * (K.cx || 0.47) + dx, by = gy - WH + dy - bob, piv = sty === 'rear' && pit < 0 ? [K.hj[0] * BL, K.hj[1] * BD] : [0, BD * 0.5];
    var F = qframe(bx, by, pit, piv[0], piv[1]);
    function B(lx, ly) { return F(lx * BL, ly * BD); }
    var SJ = B(K.sj[0], K.sj[1]), HJ = B(K.hj[0], K.hj[1]), NB = B(K.nb[0], K.nb[1]), TB = B(-0.46, 0.2);
    // bones: lengths from the standing pose, so the legs never stretch
    var sH = WH - K.sj[1] * BD, hH = WH - K.hj[1] * BD, f1 = sH * K.fl[0], f2 = sH * K.fl[1], f3 = sH * K.fl[2], h1 = hH * K.hl[0], h2 = hH * K.hl[1], h3 = hH * K.hl[2];
    var stride = walk ? BL * (K.stride || 0.34) : 0, lift = sH * 0.3, ps = BD * K.ps, hoofs = K.foot === 'hoof';
    function footF(ph, far, root) {
      var base = root[0] + BL * (far ? -0.05 : 0.07);
      if (run) return step(f + (far ? 0.6 : 0.5), base, stride, lift * 1.7, gy, 0.3, stride * 0.5); // a gallop: both hind feet, stretched out in the air, both fore, gathered in the air
      if (walk) return step(f + ph, base, stride, lift, gy);
      if (sty === 'pounce' && peak) return [root[0] + f1 * 0.6 + f2 * 0.9 - (far ? 2 * u : 0), root[1] + f2 * 0.55, 1];
      if (sty === 'rear' && wind > 0.2) { var pw = Math.sin(i * 2.1 + (far ? 1.4 : 0)); return [root[0] + f1 * (0.55 + pw * 0.2), root[1] + f2 * (0.55 + pw * 0.15), 1]; }
      if (sty === 'charge' && wind > 0.5 && !far) return [base + BL * 0.04, gy - lift * 0.55 * Math.abs(Math.sin(i * 1.7)), 0.5];
      if (sty === 'lunge' && hit) return [base + BL * 0.08 * hit, gy, 0];
      return [base + (K.sprawl ? BL * 0.06 : 0), gy, 0];
    }
    function footH(ph, far, root) {
      var base = root[0] - BL * (far ? -0.02 : 0.08);
      if (run) return step(f + (far ? 0.1 : 0), base, stride, lift * 1.5, gy, 0.3, stride * 0.5);
      if (walk) return step(f + ph, base, stride, lift * 0.9, gy);
      if (sty === 'pounce' && peak) return [root[0] - h1 * 0.5 - h2 * 0.8, root[1] + h2 * 0.9, 0];
      if (sty === 'pounce' && wind) return [base + BL * 0.04 * wind, gy, 0];
      return [base - (K.sprawl ? BL * 0.06 : 0), gy, 0];
    }
    function foot(ft, far, MM, fk, s) {
      if (fk === 'hoof') return qhoof(x, ft, s, K.hcol || '#24181a', !far);
      if (fk === 'pad') { blob(x, ft[0] + s * 0.1, ft[1] - s * 0.45, s * 0.62, s * 0.5, MM, null, 0, 0.8); if (!far) for (var c = 0; c < 3; c++) px(x, ft[0] + s * (0.6 - c * 0.3), ft[1] - 1, '#d8ae88'); return; } // a broad round foot, pale nails
      if (fk === 'talon') { var TL = ramp('#e8b04a'); for (var c2 = 0; c2 < 3; c2++) { var ca = 0.05 + (c2 - 1) * 0.5, c1 = [ft[0] + Math.cos(ca) * s * 0.9, ft[1] - s * 0.15 + Math.sin(ca) * s * 0.3]; tube(x, [ft[0], ft[1] - s * 0.25], c1, s * 0.3, s * 0.18, far ? ramp('#a87a3a') : TL); px(x, c1[0] + 1, c1[1] + 1, '#141a26'); } return; }
      if (fk === 'claw') { blob(x, ft[0] + s * 0.25, ft[1] - s * 0.25, s * 0.55, s * 0.28, MM, null, 0, 0.7); for (var c3 = 0; c3 < 3; c3++) { var tx2 = ft[0] + s * (0.4 + c3 * 0.28); tube(x, [tx2 - s * 0.2, ft[1] - s * 0.2], [tx2 + s * 0.12, ft[1]], Math.max(1, s * 0.16), 1, MM); if (!far) px(x, tx2 + s * 0.2, ft[1], '#d6dee7'); } return; }
      if (fk === 'spade') { var SPk = far ? ramp('#b77a5c') : ramp('#e0a982'); blob(x, ft[0] + s * 0.5, ft[1] - s * 0.55, s * 0.85, s * 0.62, SPk); for (var c4 = 0; c4 < 5; c4++) tube(x, [ft[0] + s * (0.8 + c4 * 0.06), ft[1] - s * (1.0 - c4 * 0.2)], [ft[0] + s * (1.55 + c4 * 0.03), ft[1] - s * (0.85 - c4 * 0.2)], Math.max(1, s * 0.2), 1, far ? SPk : ramp('#f2cfa8')); return; } // a mole's digging hand turned out, pale claws
      qpaw(x, ft, s, K.pcol ? ramp(K.pcol) : MM, !far, K.claws && (hit || wind > 0.5));
    }
    function legF(ph, far) { // shoulder -> elbow (behind) -> wrist -> paw, or -> knee -> fetlock -> hoof
      var MM = far ? C.MB : C.M, root = far ? [SJ[0] - 2 * u, SJ[1] - u * 0.5] : SJ, ft = footF(ph, far, root), wd = K.fw, fk = K.ffoot || K.foot;
      if (K.ffoot === 'talon') MM = far ? ramp('#a87a3a') : ramp('#e8b04a'); // an eagle's scaled forelegs
      var tgt = hoofs ? [ft[0] - ps * 0.2, ft[1] - ps * 0.85] : ft, th = (K.pa || 0.22) - ft[2] * 1.3, wr = [tgt[0] - Math.sin(th) * f3, tgt[1] - Math.cos(th) * f3], el = ik(root, wr, f1, f2, 1), J = [root, el, wr, tgt];
      if (hoofs) { var fe = [tgt[0] - ps * 0.32, tgt[1] - ps * 0.45]; J = [root, el, wr, fe, tgt]; qlimb(x, J, [wd[0] * BD, wd[1] * BD, wd[2] * BD, wd[2] * BD * 1.25, wd[3] * BD], MM, far ? 0 : BD * 0.22); }
      else qlimb(x, J, [wd[0] * BD, wd[1] * BD, wd[2] * BD, wd[3] * BD], MM, far ? 0 : BD * 0.22);
      if (K.ffoot === 'talon' && !far) tube(x, root, el, wd[0] * BD * 1.25, wd[1] * BD * 1.4, C.FM, null, BD * 0.05, BD * 0.12); // feathered upper leg
      foot(ft, far, MM, fk, ps);
    }
    function legH(ph, far) { // hip -> stifle (forward) -> hock (behind the foot) -> paw, or -> fetlock -> hoof
      var MM = far ? C.MB : C.M, root = far ? [HJ[0] + 2 * u, HJ[1] - u * 0.5] : HJ, ft = footH(ph, far, root), wd = K.hw;
      var tgt = hoofs ? [ft[0] - ps * 0.2, ft[1] - ps * 0.85] : ft, ma = (K.ma || 0.3) - ft[2] * 0.3 + wind * (sty === 'pounce' ? 0.3 : 0), hk = [tgt[0] - Math.sin(ma) * h3, tgt[1] - Math.cos(ma) * h3], kn = ik(root, hk, h1, h2, -1), J = [root, kn, hk, tgt];
      if (hoofs) { var fe = [tgt[0] - ps * 0.32, tgt[1] - ps * 0.45]; J = [root, kn, hk, fe, tgt]; qlimb(x, J, [wd[0] * BD, wd[1] * BD, wd[2] * BD, wd[2] * BD * 1.25, wd[3] * BD], MM, far ? 0 : BD * 0.3); }
      else qlimb(x, J, [wd[0] * BD, wd[1] * BD, wd[2] * BD, wd[3] * BD], MM, far ? 0 : BD * 0.3);
      if (!hoofs && !K.sprawl && H > 26) blob(x, hk[0] - wd[2] * BD * 0.35, hk[1], wd[2] * BD * 0.55, wd[2] * BD * 0.6, MM); // point of the hock
      foot(ft, far, MM, K.foot, ps);
    }
    // coat on the body: pale belly below, a darker saddle over the back, stripes, rosettes, blotches, a feathered front
    var BELm = matId(C.BEL), SADm = C.SAD ? matId(C.SAD) : -1, MKm = P.mark ? matId(ramp(P.mark)) : -1, FMm = matId(C.FM), bq = K.bq || 0.42;
    function mk(lx, ly, q) {
      var bx2 = lx / BL, by2 = ly / BD;
      if (P.fcol && bx2 > 0.04 + ((Math.round(ly) * 7) % 5) * 0.012) return FMm; // feathered eagle front
      if (P.stripe && bx2 < 0.44) { var sv = (lx + ly * 0.4) / (BL * 0.085), si = Math.floor(sv), hs2 = qhash(si, 7), qn = (q + 1) / 2, rch = 0.35 + (hs2 % 4) * 0.13, wd2 = 0.36 * (1 - qn / rch), fr = sv - si + Math.sin(ly * 0.5 + si * 1.7) * 0.12; if (qn < rch && Math.abs(fr - 0.5) < wd2 * 0.5) return MKm; }
      if (P.spot && q < 0.55) { var cs = Math.max(4, BD * 0.24), cx = Math.floor(lx / cs), cy = Math.floor((ly + (cx % 2) * cs * 0.5) / cs), hh = qhash(cx, cy), ox = cx * cs + cs * 0.5 + (hh % 3) - 1, oy = cy * cs - (cx % 2) * cs * 0.5 + cs * 0.5 + ((hh >> 3) % 3) - 1, d = Math.sqrt((lx - ox) * (lx - ox) + (ly - oy) * (ly - oy)) / cs; if (hh % 4 && (d > 0.2 && d < 0.42 && (Math.atan2(ly - oy, lx - ox) * 2 + hh) % 3 > 0.7 || d < 0.16 && cs < 6)) return MKm; }
      if (P.blotch && q < 0.7) { var cb = Math.max(4, BD * 0.32), bx3 = Math.floor(lx / cb), by3 = Math.floor(ly / cb), hb = qhash(bx3, by3); if (hb % 3 === 0) { var dd = Math.abs(lx - bx3 * cb - cb * 0.5) + Math.abs(ly - by3 * cb - cb * 0.5); if (dd < cb * (0.28 + (hb % 5) * 0.03)) return MKm; } }
      if (P.bands && q < 0.6) { var bv = (lx / (BL * 0.16)) - Math.floor(lx / (BL * 0.16)); if (bv < 0.3) return MKm; }
      if (q > bq) return BELm;
      if (SADm >= 0 && q < (P.sadq || -0.35) + Math.sin(lx * 0.3) * 0.06) return SADm;
      return -1;
    }
    var rows = K.prof.map(function (r) { return [r[0] * BL, r[1] * BD, r[2] * BD]; }), r0 = rows[0], rm = (r0[1] + r0[2]) / 2, rh = (r0[2] - r0[1]) * 0.2; rows.unshift([r0[0] - BL * 0.04, rm - rh, rm + rh]); var swl = (K.sw || []).map(function (s) { return [s[0] * BL, s[1] * BD, s[2] * BL, s[3] * BD, s[4] * BD]; });
    var tsw = Math.sin(t + (walk ? 0 : 0.6)), tup = (sty === 'pounce' || sty === 'charge') ? hit * 0.8 + wind * 0.3 : 0;
    // ---- far side ----
    if (P.wings) wing(x, B(0.12, 0.08), H * (P.wspan || 0.9), Math.max(-1, Math.min(1, (up ? 0.6 + up * 0.4 : Math.sin(t) * 0.35 + 0.15) + 0.25)), true, P);
    legH(0.5, true); legF(0.75, true);
    qtail(x, K, P, C, TB, H, u, tsw, tup, gy);
    function gustArc(front) { for (var g = 0; g < 30; g++) { var ga = t + g * 0.21, sg = Math.sin(ga), gp = [bx + Math.cos(ga) * BL * 0.62, by + BD * 0.4 + sg * BD * 0.95]; if ((sg > 0) !== front || g % 10 > 6) continue; px(x, gp[0], gp[1], g % 3 ? '#d6eef8' : '#ffffff'); px(x, gp[0] + 1, gp[1], '#d6eef8'); } } // a gale circling it: the back half behind the body, the front half over it
    if (P.gust) gustArc(false);
    // ---- body ----
    var mass = qsweep(F, rows, C.M, { k: K.sk || 0.82, sw: swl, mk: mk, tex: furT });
    if (P.bristle || P.crest === 1) for (k = 0; k < (P.bristle ? 12 : 7); k++) { // a crest along the spine: bristles or ice
      var cx2 = bx + BL * (-0.32 + k * (P.bristle ? 0.06 : 0.1)), ct = topAt(cx2, mass); if (ct === null) continue;
      if (!P.bristle) shard(x, [cx2, ct + 2], H * (0.07 + (k % 3) * 0.025), -1.75 - k * 0.04, '#f4f7fa', '#7ab8ff');
      else tuft(x, cx2, ct + 1.2 * u, (1.4 + Math.sin(k / 11 * 3.1) * 1.6 + (k % 2) * 0.4) * u, -2.55 + k * 0.02, 1.1 * u, k % 2 ? C.MB : C.DK);
    }
    if (P.plate) { // hewn armour along the spine, tallest over the shoulders, raked back
      var PM = C.PL, SZ = [0.5, 0.66, 0.82, 0.95, 1, 0.9, 0.7]; G.tex[matId(PM)] = P.platec ? 0 : 3; SEP = true;
      for (k = 0; k < SZ.length; k++) { var pqx = bx - BL * 0.3 + k * BL * 0.09, pqt = topAt(pqx, mass); if (pqt === null) continue; var psz = SZ[k] * H * 0.07; box(x, [pqx, pqt - psz * 0.45], psz * 0.6, psz, -0.3 + pit, PM, 0); }
      SEP = false;
    }
    if (P.rocks) for (k = 0; k < 4; k++) { var rx2 = bx + BL * (-0.3 + k * 0.17), rt = topAt(rx2, mass); if (rt === null) continue; SEP = true; box(x, [rx2, rt + 1], H * (0.05 + (k % 2) * 0.02), H * 0.04, 0.3 * k - 0.4, ramp(P.rocks), 3); SEP = false; } // stones caked in its back
    if (P.lava) for (k = 0; k < 4; k++) { // magma glowing through fissures down the flank
      var ckx = bx + BL * (-0.3 + k * 0.19), ckt = topAt(ckx, mass), cn = Math.round(BD * (0.5 + (k % 2) * 0.15)), cd;
      if (ckt === null) continue;
      for (cd = 0; cd < cn; cd++) { var zx = ckx + ((Math.floor(cd / 3) + k) % 2 ? 1 : -1) * (cd % 3 === 1 ? 0.5 : 1) - cd * 0.15, zy = ckt + BD * 0.18 + cd; if (onMass(zx, zy, mass)) px(x, zx, zy, (cd + i + k) % 5 ? '#ff8a3d' : '#ffd36b'); }
    }
    if (P.rune) { var rp = B(-0.02, 0.45), rn = Math.max(2, Math.round(2 * u)), rcol = P.runec || '#6fe4dc'; rc(x, rp[0], rp[1] - rn, 1, rn * 2, rcol); for (k = 1; k <= rn; k++) { px(x, rp[0] - k, rp[1] - k, rcol); px(x, rp[0] + k, rp[1] - k, rcol); } px(x, rp[0], rp[1] - rn, '#bff8ff'); }
    if (P.spineFire) for (k = 0; k < 5; k++) { var sfx = bx + BL * (-0.3 + k * 0.15), sft = topAt(sfx, mass); if (sft !== null) flame(x, [sfx, sft + u], -1.75 - k * 0.05, H * (0.07 + ((i + k) % 3) * 0.025), H * 0.03, BREATH.fire, i + k); } // fire licking up its spine
    if (P.volcano) for (k = 0; k < 2; k++) { // two vents on its back spitting embers
      var vx = bx + BL * (k ? -0.14 : 0.1), vt = topAt(vx, mass); if (vt === null) continue;
      SEP = true; poly(x, [vx - H * 0.065, vt + 2, vx + H * 0.065, vt + 2, vx + H * 0.028, vt - H * 0.09, vx - H * 0.028, vt - H * 0.09], '#2a2026'); SEP = false;
      rc(x, vx - H * 0.024, vt - H * 0.095, H * 0.048, 2, '#ffd36b'); px(x, vx, vt - H * 0.1, '#fff0a8');
      for (var em = 0; em < 4; em++) { var eq = (f * 2 + em * 0.27 + k * 0.5) % 1; px(x, vx + Math.sin(em * 2.3 + eq * 4) * H * 0.05, vt - H * 0.11 - eq * H * 0.35, eq < 0.5 ? '#ffd36b' : '#ff8a3d'); }
    }
    if (P.crys) for (k = 0; k < 3; k++) { var cyx = bx + BL * (-0.18 + k * 0.14), cyt = topAt(cyx, mass); if (cyt !== null) shard(x, [cyx, cyt + 2], H * (0.09 + (k % 2) * 0.05), -1.75 + (k - 1) * 0.35, k % 2 ? '#ff8fc8' : '#bff8ff', k % 2 ? '#b067d4' : '#3f80e0'); } // ore crystals grown out of its back
    if (P.altar) { var ax2 = bx - BL * 0.02, at2 = topAt(ax2, mass); if (at2 !== null) { SEP = true; box(x, [ax2, at2 - H * 0.02], H * 0.07, H * 0.035, 0, ramp('#b0bccb'), 3); SEP = false; rc(x, ax2 - H * 0.07, at2 - H * 0.055, H * 0.14, 1, '#ffd36b'); flame(x, [ax2, at2 - H * 0.06], -1.57, H * (0.12 + (i % 3) * 0.02), H * 0.05, BREATH.holy, i); } } // a brazier set in its back, burning white-gold
    if (P.barding) { var bd0 = B(0.26, 0.06), bd1 = B(-0.3, 0.06), bd2 = B(-0.34, 0.9), bd3 = B(0.3, 0.9), em2 = mix(mix(bd0, bd1, 0.5), mix(bd2, bd3, 0.5), 0.45); fpoly(x, [bd0[0], bd0[1], bd1[0], bd1[1], bd2[0], bd2[1], bd3[0], bd3[1]], [S().shade(P.barding, -0.3), P.barding, S().shade(P.barding, 0.15)]); gline(x, bd2, bd3, '#ffd36b'); gline(x, mix(bd2, bd1, 0.1), mix(bd3, bd0, 0.1), '#ffd36b'); rc(x, em2[0] - 1, em2[1] - 2, 3, 4, '#ffd36b'); px(x, em2[0], em2[1] - 1, '#fff0a8'); } // a royal caparison, gold hem and crest
    if (P.ragged) for (k = 0; k < 2; k++) { var sg0 = B(-0.14 + k * 0.12, 0.3 + k * 0.1); gline(x, sg0, [sg0[0] + H * 0.05, sg0[1] + H * 0.035], '#3a2418'); px(x, sg0[0] + 1, sg0[1], '#d8ae88'); } // old scars across the flank
    if (P.gale) for (k = 0; k < 3; k++) { var gq0 = (f * 2 + k * 0.33) % 1, gx1 = bx + BL * (0.35 - gq0 * 0.7), gt1 = topAt(gx1, mass); if (gt1 !== null) gline(x, [gx1, gt1 - u * (1.5 + k)], [gx1 - BL * (0.12 + k * 0.04), gt1 - u * (1 + k)], k % 2 ? '#e8f4ff' : '#bfe0f0'); } // wind streaming back over it
    if (P.mossy) for (k = 0; k < 6; k++) { var mx = bx + BL * (-0.3 + k * 0.11), mt = topAt(mx, mass); if (mt !== null) { rc(x, mx, mt, 2 * u, 1, k % 2 ? '#5c9e56' : '#3f804c'); if (k % 2) px(x, mx + u, mt - 1, '#86bf68'); } }
    // ---- near side ----
    legH(0, false);
    // neck and head
    var hp = [NB[0] + K.hd[0] * H + hX, NB[1] + K.hd[1] * H + hY + (walk ? Math.sin(t * 2) * u * 0.4 : anim === 'idle' ? Math.sin(t) * u * 0.35 : 0)], ha = K.ha + hA + pit;
    if (sty === 'rear' && pit < 0) { var nr = qframe(0, 0, pit), d0 = [K.hd[0] * H + hX, K.hd[1] * H + hY], d1 = nr(d0[0], d0[1]); hp = [NB[0] + d1[0], NB[1] + d1[1]]; }
    if (K.head !== 'talpid') {
      var nm0 = [hp[0] - hs * 0.45 * Math.cos(ha), hp[1] - hs * 0.45 * Math.sin(ha) + hs * 0.15];
      tube(x, NB, nm0, K.nw * BD, hs * 0.75, P.fcol ? C.FM : C.M, P.fcol ? null : C.bel); // neck
      if (P.mane && K.head === 'equid') for (k = 0; k < 6; k++) { var mt2 = k / 5, mq = mix([NB[0] - BD * 0.1, NB[1] - BD * 0.28], [hp[0] - hs * 0.45, hp[1] - hs * 0.55], mt2); tuft(x, mq[0], mq[1], hs * (0.9 - mt2 * 0.3) + BD * 0.1, 2.5 - mt2 * 0.3 + tsw * 0.05, hs * 0.42, k % 2 ? C.MN : C.MNB); } // mane falling down the near side
      if (K.head === 'canid' || K.head === 'guardian') for (k = 0; k < 3; k++) { var cr = mix(NB, nm0, 0.1 + k * 0.25); tuft(x, cr[0] + BD * 0.1, cr[1] + BD * 0.3, BD * (0.32 - k * 0.05) * (P.ruff ? 1.35 : 1), 1.9 - k * 0.15, BD * 0.16 * (P.ruff ? 1.3 : 1), P.ruff ? ramp(P.ruff) : C.M); } // chest ruff
    }
    if (K.head === 'bovid') { var dw0 = qframe(hp[0], hp[1], ha)(hs * 0.1, hs * 0.5); poly(x, [dw0[0], dw0[1], NB[0] + BD * 0.25, NB[1] + BD * 0.62, NB[0] - BD * 0.05, NB[1] + BD * 0.5, dw0[0] - hs * 0.4, dw0[1] - hs * 0.1], C.M.b); } // dewlap
    if (P.sun) { var sc0 = qframe(hp[0], hp[1], ha)(-hs * 0.25, -hs * 0.25), sr = hs * 1.1; for (k = 0; k < 44; k++) { var an2 = k / 44 * 6.283; px(x, sc0[0] + Math.cos(an2) * sr, sc0[1] + Math.sin(an2) * sr, k % 2 ? P.sun : '#fff0a8'); } for (k = 0; k < 8; k++) { var sa = k * 0.785 + t * 0.08; gline(x, [sc0[0] + Math.cos(sa) * (sr + 1.5), sc0[1] + Math.sin(sa) * (sr + 1.5)], [sc0[0] + Math.cos(sa) * (sr + u * 2.2), sc0[1] + Math.sin(sa) * (sr + u * 2.2)], P.sun); } } // a sun disc behind its head
    Z(true); QH[K.head](x, qframe(hp[0], hp[1], ha), hs, op, C, P); Z(false);
    if (P.frostB) { var fb = qframe(hp[0], hp[1], ha)(hs * 1.4, hs * 0.2); for (k = 0; k < 5; k++) { var fq2 = (f * 2 + k / 5) % 1; px(x, fb[0] + fq2 * H * 0.14 + (k % 2), fb[1] - fq2 * H * 0.06 + Math.sin(k * 2.1) * u, fq2 < 0.5 ? '#ffffff' : '#bfe0f0'); } } // frost motes drifting off its breath
    if (P.flameMane) for (k = 0; k < 4; k++) { var fq = mix(NB, hp, 0.2 + k * 0.2); flame(x, [fq[0] - u, fq[1] - BD * 0.25], -1.9 - k * 0.1, H * (0.08 + ((i + k) % 3) * 0.02), H * 0.03, BREATH.fire, i + k); } // a mane of fire
    legF(0.25, false);
    if (P.wings) wing(x, B(0.16, 0.1), H * (P.wspan || 0.9), Math.max(-1, Math.min(1, up ? 0.6 + up * 0.4 : Math.sin(t + 0.5) * 0.35 + 0.15)), false, P);
    if (P.spit && hit > 0.3) { var mo = qframe(hp[0], hp[1], ha)(hs * 1.1, hs * 0.2); flame(x, mo, ha + 0.1, H * (0.25 + 0.45 * hit), H * 0.08 * hit, BREATH[P.el] || BREATH.fire, i); } // a gout of fire
    if (peak && (sty === 'rear' || sty === 'charge')) dust(x, SJ[0] + BL * 0.1, gy - 1, 5, u, C.M.sd); // the slam
    if (peak && sty === 'pounce') dust(x, HJ[0] - BL * 0.2, gy - 1, 4, u, C.M.sd); // kicked up at take-off
    if (P.gust) gustArc(true);
    if (P.gale && walk) for (k = 0; k < 2; k++) { var pq = (f * 2 + k * 0.5) % 1, pc = [bx + BL * (0.3 - k * 0.6) - pq * BL * 0.25, gy - 2 - pq * u * 2]; if (pq > 0.8) continue; rc(x, pc[0] - 2, pc[1], 5, 2, '#e8f4ff'); rc(x, pc[0] - 1, pc[1] - 1, 3, 1, '#ffffff'); rc(x, pc[0] - 2, pc[1] + 2, 5, 1, '#bfe0f0'); } // little clouds kicked up by its paws
    if (P.storm && (i + (up ? 1 : 0)) % 2 === 0) { var w0 = B(0.12, -0.2); gbolt(x, [w0[0] - H * 0.15, w0[1] - H * 0.25], [w0[0] + H * 0.12, w0[1] - H * 0.1], P.seed || 1, i); } // sparks crackling between its wings
  }
  // the celestial dragon, a serpent of the sky: an ivory body swimming through the air in a travelling wave over a gold
  // belly, a golden mane and fin down its back, four small clawed legs, long whiskers and a beard, and swept golden
  // antlers. Notes drift off it as it floats; it coils back as light gathers on its antlers, then lunges with its jaw
  // agape and sings rings of sound at its foe
  function lung(x, P, W, H, anim, i, n) {
    var u = H / 30, gy = H + 1, f = i / n, t = f * 6.283, walk = anim === 'walk', a = atkK(anim, i), k;
    var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? -a : 0, AC = P.acc || '#ffd36b';
    var M = ramp(P.col), MB = ramp(S().shade(P.col, -0.22)), GD = ramp(AC), GL = ramp('#fff0a8'), GF = ramp(S().shade(AC, -0.25)), bel = S().shade(AC, 0.2);
    G.tex[matId(M)] = 2; G.tex[matId(MB)] = 2; G.tex[matId(ramp(bel))] = 5;
    var wv = walk ? 2 : 1, hx = W * 0.64 + hit * H * 0.28 - up * H * 0.14 - recoil * H * 0.1, hy = gy - H * (0.84 + up * 0.14 - hit * 0.12 - recoil * 0.04) + Math.sin(t) * u * 2;
    var N = 16, L = H * 1.8 * (1 - up * 0.2), sp = [];
    for (k = 0; k <= N; k++) { var q = k / N; sp.push([hx - H * 0.14 - q * L, hy + H * 0.2 + q * H * 0.1 + Math.sin(q * 6.5 - t * wv) * H * (0.16 + up * 0.05) * Math.min(1, q * 3) * (1 - hit * 0.5)]); } // a wave travelling from head to tail
    function rf(k2) { var q2 = k2 / N; return H * 0.1 * (q2 < 0.15 ? 0.85 + q2 : 1 - (q2 - 0.15) * 0.95); }
    function leg(k2, far, ph) { // a small clawed leg paddling the air, a gold tuft at the elbow
      var r0 = sp[k2], MM = far ? MB : M, sw = Math.sin(t * wv + ph) * 0.35, root = [r0[0] - (far ? 2 * u : 0), r0[1] + (far ? 0 : u)];
      var kn = [root[0] + H * 0.05 * Math.cos(1.1 + sw), root[1] + H * 0.07], ft = [kn[0] + H * (0.05 + hit * 0.03), kn[1] + H * 0.04 + sw * u * 2];
      tube(x, root, kn, H * 0.055, H * 0.035, MM); tube(x, kn, ft, H * 0.035, H * 0.025, MM);
      for (var c3 = 0; c3 < 3; c3++) { var ca = 0.3 + (c3 - 1) * 0.6, cq = [ft[0] + Math.cos(ca) * H * 0.035, ft[1] + Math.sin(ca) * H * 0.035]; tube(x, ft, cq, 1.6, 1, MM); px(x, cq[0] + 1, cq[1], '#f4f7fa'); }
      if (!far) tuft(x, kn[0], kn[1] - u, H * 0.045, 2.7, H * 0.025, GD);
    }
    leg(3, true, 0); leg(10, true, 2);
    for (k = 0; k < 9; k++) { var mq = sp[k]; tuft(x, mq[0] + u, mq[1] - rf(k) * 0.9, H * (0.13 - k * 0.009), 3.95 + Math.sin(t * wv + k * 0.8) * 0.25, H * 0.04, k % 2 ? GD : GL); } // a golden mane streaming back along its neck and shoulders
    var rv = sp.slice().reverse(); // tail to head, so the fin stands on its back
    spikes(x, rv, function (k2) { return rf(N - k2); }, function (k2) { return H * (0.018 + k2 / N * 0.02); }, GD.b, 2, N - 1, 1); // a gold fin along its spine
    for (k = N - 1; k >= 0; k--) tube(x, sp[k + 1], sp[k], rf(k + 1) * 2, rf(k) * 2, M, bel);
    var tt = sp[N], ta = Math.atan2(sp[N][1] - sp[N - 1][1], sp[N][0] - sp[N - 1][0]);
    for (k = -1; k <= 1; k++) tuft(x, tt[0], tt[1], H * (0.12 - Math.abs(k) * 0.03), ta + k * 0.45 + Math.sin(t * wv) * 0.15, H * 0.05, k ? GD : GL); // a gold plume at its tail's end
    leg(3, false, 1); leg(10, false, 3);
    var hd = -0.05 - up * 0.4 + hit * 0.12 - recoil * 0.35, s = H * 0.11, c = Math.cos(hd), sn = Math.sin(hd);
    function R(dx, dy) { return [hx + dx * c - dy * sn, hy + dx * sn + dy * c]; }
    var nkp = bez(sp[0], [sp[0][0] + H * 0.08, sp[0][1] - H * 0.02], R(-s * 1.4, s * 0.8), R(-s * 0.4, s * 0.2), 5);
    for (k = 0; k < 5; k++) tube(x, nkp[k], nkp[k + 1], rf(0) * 2 * (1 - k * 0.05), rf(0) * 2 * (1 - (k + 1) * 0.05), M, bel); // neck
    var op = hit > 0.2 ? 0.55 + hit * 0.45 : up > 0.5 ? 0.3 : recoil > 0.3 ? 0.4 : 0, JW = ramp(bel), glow = up > 0.3 || hit > 0.2;
    for (k = 0; k < 4; k++) { var hm = R(-s * (0.6 + k * 0.25), -s * (0.5 - k * 0.3)); tuft(x, hm[0], hm[1], s * (1.7 - k * 0.15), 3.3 + k * 0.15 + Math.sin(t + k) * 0.15, s * 0.5, k % 2 ? GD : GL); } // mane behind the head
    function whisk(dy0, ph, col) { var wq = bez(R(s * 1.55, s * dy0), R(s * 1.9, s * (dy0 + 0.9)), R(s * 0.4, s * (1.6 + Math.sin(t + ph) * 0.4)), R(-s * 1.3, s * (1.3 + Math.sin(t + ph + 1) * 0.5)), 8); for (var j = 0; j < 8; j++) gline(x, wq[j], wq[j + 1], col); }
    whisk(0.15, 1, '#c8a050'); // the far whisker
    if (op > 0.1) poly(x, fl([R(-s * 0.2, s * 0.2), R(s * 1.7, s * 0.2), R(s * 1.45, s * (0.3 + op * 1.1)), R(-s * 0.1, s * 0.6)]), glow ? '#fff0a8' : '#7a1c2c'); // mouth, alight as it sings
    tube(x, R(-s * 0.4, s * 0.42), R(s * 1.4, s * (0.36 + op * 1.1)), s * 0.8, s * 0.45, JW); // lower jaw
    var bd = R(-s * 0.1, s * 0.62); tuft(x, bd[0], bd[1], s * 1.2, 2.2 + hd, s * 0.5, GD); // a beard
    tube(x, R(-s * 0.6, -s * 0.1), R(s * 0.4, -s * 0.05), s * 1.5, s * 1.3, M); // cranium
    tube(x, R(s * 0.3, -s * 0.02), R(s * 1.7, s * 0.12), s * 1.05, s * 0.8, M); // snout
    var nz = R(s * 1.65, -s * 0.05); blob(x, nz[0], nz[1], s * 0.38, s * 0.32, M, null, 1); // a rounded nose
    for (k = 0; k < 4; k++) { var tq = R(s * (0.3 + k * 0.35), s * 0.42); px(x, tq[0], tq[1], op > 0.2 || k === 3 ? '#f4f7fa' : JW.li); } // teeth, the fang always showing
    poly(x, fl([R(-s * 0.2, -s * 0.75), R(s * 0.9, -s * 0.58), R(s * 0.55, -s * 0.38), R(-s * 0.05, -s * 0.45)]), GD.b); // a gold brow
    var e = R(s * 0.42, -s * 0.28), es = Math.max(2, Math.round(s * 0.45));
    if (BLINK || recoil > 0.3) rc(x, e[0] - es / 2, e[1], es + 1, 1, '#141a26'); else { rc(x, e[0] - es / 2, e[1] - es / 2, es + 1, es, P.eye || '#6fe4dc'); rc(x, e[0] + 0.5, e[1] - es / 2, 1, es, '#141a26'); px(x, e[0] - es / 2, e[1] - es / 2, '#ffffff'); }
    var nsp = R(s * 1.85, -s * 0.12); px(x, nsp[0], nsp[1], '#141a26');
    whisk(0.05, 0, '#ffd36b'); // the near whisker
    function antler(o, MM, w0) { var ab = R(-s * 0.3 + o, -s * 0.6), am = bez(ab, R(-s * 0.45 + o, -s * 1.4), R(-s * 1.15 + o, -s * 1.95), R(-s * 2.1 + o, -s * 2.05), 6); for (var j = 0; j < 6; j++) tube(x, am[j], am[j + 1], s * (w0 - j * 0.04), s * (w0 - (j + 1) * 0.04), MM); tube(x, am[2], R(-s * 0.55 + o, -s * 2.35), s * 0.24, s * 0.12, MM); tube(x, am[4], R(-s * 1.35 + o, -s * 2.6), s * 0.2, s * 0.1, MM); } // a beam swept back with two tines
    antler(s * 0.35, GF, 0.36); antler(0, GD, 0.4); // golden antlers, the far one behind
    if (glow) for (k = 0; k < 3; k++) { var gq = R(-s * (0.6 + k * 0.6), -s * (2.3 + (k % 2) * 0.3)); px(x, gq[0] + (i % 2), gq[1], '#ffffff'); } // light gathering on them as it draws breath
    function note(X, Y, col) { rc(x, X, Y, 2, 2, col); rc(x, X + 1, Y - 4, 1, 4, col); px(x, X + 2, Y - 4, col); px(x, X + 2, Y - 3, col); }
    for (k = 0; k < (up > 0.3 ? 5 : 3); k++) { var nq = (f * wv + k / 3) % 1, nb = k < 3 ? sp[2 + k * 4] : R(-s * (0.4 + (k - 3) * 0.6), -s * 2.7); if (nq > 0.9) continue; note(nb[0] + Math.sin(nq * 6 + k) * u * 2, nb[1] - H * 0.12 - nq * H * 0.3, nq < 0.5 ? '#ffd36b' : '#fff0a8'); } // notes drifting up off it
    if (hit > 0.2) { var mo = R(s * 1.9, s * 0.3); for (k = 0; k < 3; k++) { var rr = H * (0.08 + k * 0.09 + hit * 0.1), nn = Math.max(8, Math.round(rr * 1.6)); for (var j = 0; j <= nn; j++) { var an = hd - 0.75 + 1.5 * j / nn, col = k === 0 ? '#ffffff' : k === 1 ? '#fff0a8' : '#ffd36b'; px(x, mo[0] + Math.cos(an) * rr, mo[1] + Math.sin(an) * rr, col); px(x, mo[0] + Math.cos(an) * (rr + 1), mo[1] + Math.sin(an) * (rr + 1), col); } } } // it sings rings of sound
    if (a > 1) speed(x, hx - H * 0.4, hy + H * 0.2, H * 0.4, H * 0.1);
  }
  var DRAW = {
    beast: function (x, P, W, H, anim, i, n) { return quad(x, P, W, H, anim, i, n); },
    // dragons on a quadruped skeleton: deep chest, hips over clawed hind legs (knee forward, hock back), forelegs with
    // the elbow back, an S-necked horned head, a long tapering tail, dorsal spikes from crown to tail, and membrane wings
    // with finger spars. It rears back with wings raised and fire rising in its throat, then lunges with a down-stroke and
    // breathes. Each species has its own frame: the lesser dragon is a whelp (big head, short neck, stubby wings); the
    // volcano drake is wingless, low and heavy, basalt plates welded by lava down its back, a rock club for a tail, smoke
    // curling from its nostrils and lava dripping from its jaw; the wyvern stands upright on two legs with wings for arms
    // and arches a barbed tail over its back, swinging it overhead to sting; the dimension dragon hovers with its legs
    // hanging, stars inside its void-dark hide and wings, rifts glowing along its seams, crystal shards circling it and its
    // tail sunk in a portal. The celestial dragon is a serpent of the sky (lung).
    dragon: function (x, P, W, H, anim, i, n) {
      var u = H / 30, gy = H + 1, f = i / n, t = f * 6.283, walk = anim === 'walk', a = atkK(anim, i), nm = P.name || '', k;
      if (/천상/.test(nm)) return lung(x, P, W, H, anim, i, n);
      var wyv = /와이번/.test(nm), drk = /드레이크/.test(nm), dim = /디멘션/.test(nm), les = /레서/.test(nm), up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? -a : 0;
      var M = ramp(P.col), MB = ramp(S().shade(P.col, -0.3)), DK = ramp(S().shade(P.col, -0.5)), bel = S().shade(P.acc || P.col, 0.3), wc = dim ? '#1c1430' : P.acc && P.acc !== P.col ? P.acc : S().shade(P.col, -0.15);
      if (P.lava) { M = lined(M, '#ff8a3d'); MB = lined(MB, '#c4323a'); } // seams glow like cooling lava
      if (dim) { M = lined(M, '#ff6fc8'); MB = lined(MB, '#b067d4'); } // rifts of light along its seams
      var WM = ramp(wc), WF = ramp(S().shade(wc, -0.35)), HC = dim ? '#b067d4' : drk ? '#4a3a3e' : '#d8ae88', C = BREATH[P.breath || P.el] || BREATH.fire, STAR = dim ? '#e8d0ff' : null;
      G.tex[matId(M)] = 2; G.tex[matId(MB)] = 2; G.tex[matId(ramp(bel))] = 5;
      var BS = drk ? 1.15 : wyv ? 0.85 : 1, LL = H * (wyv ? 0.44 : drk ? 0.3 : les ? 0.34 : 0.38), BL = H * (les ? 0.72 : 0.8), BH = H * (drk ? 0.4 : 0.36), w = H * (drk ? 0.16 : 0.13), WL = H * (wyv ? 1.0 : les ? 0.66 : 0.88);
      var hov = dim ? H * 0.16 + Math.sin(t) * u * 1.5 : 0, NKL = les ? 0.72 : drk ? 0.68 : wyv ? 0.85 : 1; // the dimension dragon hovers; neck length
      var bx = W * 0.42 + hit * H * 0.1 - up * H * 0.06 - recoil * H * 0.06, by = gy - LL - BH * 0.42 + up * H * 0.02 - (walk && !dim ? Math.abs(Math.cos(t)) * u : 0) - hov;
      var pitch = (wyv ? -0.36 : -0.12) - up * 0.1 + hit * 0.1 - recoil * 0.08, pc = Math.cos(pitch), ps = Math.sin(pitch);
      function rot(dx, dy) { return [bx + dx * pc - dy * ps, by + dx * ps + dy * pc]; }
      var SJ = rot(BL * 0.3, BH * 0.2), HJ = rot(-BL * 0.3, BH * 0.12), WJ = wyv ? rot(BL * 0.3, -BH * 0.32) : rot(BL * 0.12, -BH * 0.42), NB = rot(BL * 0.42, -BH * 0.18), TB = rot(-BL * 0.46, -BH * 0.05);
      var stride = walk ? BL * 0.36 : 0, lift = LL * 0.3, sp = anim === 'atk' ? (up ? 0.05 + up * 0.9 : 0.05 - hit * 0.45) : recoil ? 0.6 : walk ? -0.25 + Math.sin(t * 2) * 0.12 : 0.1 + Math.sin(t) * 0.22;
      function claws(ft, MM, far) { blob(x, ft[0] + u * 1.5, ft[1] - u, u * 3.2, u * 1.6, MM); if (!far) for (var c2 = 0; c2 < 3; c2++) px(x, ft[0] + u * (2.6 + c2 * 1.3), ft[1], '#d6dee7'); }
      function legH(ph, far) { // hip -> knee (forward) -> hock (back) -> clawed foot; hovering, they hang
        var root = far ? [HJ[0] - 3 * u, HJ[1] - u] : HJ, MM = far ? MB : M, ft = dim ? [root[0] - LL * (far ? 0.3 : 0.4), root[1] + LL * 0.72, 0.6] : walk ? step(f + ph, root[0] + LL * 0.05, stride, lift, gy) : [root[0] - LL * (far ? 0.02 : 0.2) + up * LL * 0.12 + hit * LL * 0.25, gy, 0];
        var ml = LL * 0.38, ma = 0.5 - ft[2] * 0.3, hk = [ft[0] - Math.sin(ma) * ml, ft[1] - Math.cos(ma) * ml], kn = ik(root, hk, LL * 0.6, LL * 0.5, -1);
        tube(x, root, kn, w * 1.9, w * 1.0, MM); tube(x, kn, hk, w * 0.85, w * 0.6, MM); tube(x, hk, ft, w * 0.6, w * 0.5, MM); claws(ft, MM, far);
      }
      function legF(ph, far) { // shoulder -> elbow (back) -> wrist -> clawed foot; it reaches out with the lunge
        var root = far ? [SJ[0] - 3 * u, SJ[1] - u] : SJ, MM = far ? MB : M, ft = dim ? [root[0] + LL * (far ? 0.1 : 0.2) + hit * LL * 0.45, root[1] + LL * 0.7 - hit * LL * 0.25, 0] : walk ? step(f + ph, root[0] + LL * 0.12, stride, lift, gy) : hit > 0.3 ? [root[0] + LL * 0.5 * hit, gy, 0] : [root[0] + LL * (far ? -0.02 : 0.12) - up * LL * 0.1, gy, 0];
        var wr = [ft[0] - LL * 0.04, ft[1] - LL * 0.22], el = ik(root, wr, LL * 0.55, LL * 0.55, 1);
        tube(x, root, el, w * 1.45, w * 0.85, MM); tube(x, el, wr, w * 0.75, w * 0.55, MM); tube(x, wr, ft, w * 0.55, w * 0.45, MM); claws(ft, MM, far);
      }
      function orbit(back) { for (var o = 0; o < 3; o++) { var oa = t + o * 2.094, os = Math.sin(oa); if ((os < 0) !== back) continue; shard(x, [bx + Math.cos(oa) * H * 0.62, by - H * 0.12 + os * H * 0.14], H * (0.06 + o * 0.012), -1.57 + Math.cos(oa) * 0.4, '#e8b0ff', '#7c41a8'); } } // crystal shards circling it, behind then in front
      // far side first: shards, wing, legs
      if (dim) orbit(true);
      if (!drk) dwing(x, [WJ[0] - 4 * u, WJ[1] - 3 * u], WL, Math.min(1, sp + 0.2), MB, WF, rot(-BL * 0.25, -BH * 0.3), STAR);
      legH(0.5, true); if (!wyv) legF(0, true);
      // tail, tip first so its belly band runs underneath; a spade, a sting, a club, or a portal at the tip
      var tsw = Math.sin(t) * u * 2, tl;
      if (wyv) { var sx = hit > 0.3 ? bx + H * (0.05 + hit * 0.4) : TB[0] - H * (0.36 - up * 0.12), sy = hit > 0.3 ? by - H * (0.66 - hit * 0.12) : TB[1] - H * (0.52 + up * 0.18) + Math.sin(t + 1) * u * 2; tl = bez([sx, sy], [TB[0] - H * (0.7 - hit * 0.45), TB[1] - H * (0.32 + hit * 0.5)], [TB[0] - H * 0.42, TB[1] + H * 0.1], TB, 10); } // a whip arched over its back, swung forward overhead to sting
      else if (dim) tl = bez([TB[0] - H * 0.5, gy - H * 0.03], [TB[0] - H * 0.5, gy - H * 0.3 + tsw], [TB[0] - H * 0.25, TB[1] + H * 0.14], TB, 10); // curving down into its portal
      else tl = bez([TB[0] - H * (drk ? 0.62 : 0.76), gy - H * (drk ? 0.1 : 0.24 + up * 0.12) + Math.sin(t + 1) * u * 3], [TB[0] - H * 0.56, gy - H * 0.05 + tsw], [TB[0] - H * 0.3, TB[1] + H * 0.16], TB, 10);
      function trf(k2) { return H * (wyv ? 0.012 + k2 * 0.007 : drk ? 0.028 + k2 * 0.011 : 0.02 + k2 * 0.009); }
      if (!drk) spikes(x, tl, trf, function (k2) { return H * (0.025 + k2 * 0.004); }, DK.b, wyv ? 3 : 1, 9, 2);
      for (k = 0; k < 10; k++) tube(x, tl[k], tl[k + 1], trf(k) * 2, trf(k + 1) * 2, M, bel);
      var t0 = tl[0], tdx = tl[0][0] - tl[1][0], tdy = tl[0][1] - tl[1][1], tL = Math.sqrt(tdx * tdx + tdy * tdy) || 1, tx = tdx / tL, ty = tdy / tL, BP = lined(ramp('#2c2834'), '#ff8a3d');
      if (wyv) { var sl = H * 0.13; poly(x, [t0[0] - ty * H * 0.035, t0[1] + tx * H * 0.035, t0[0] + ty * H * 0.035, t0[1] - tx * H * 0.035, t0[0] + tx * sl, t0[1] + ty * sl], '#2e0b14'); poly(x, [t0[0] + tx * sl * 0.45 - ty * H * 0.02, t0[1] + ty * sl * 0.45 + tx * H * 0.02, t0[0] + tx * sl * 0.15 - ty * H * 0.07, t0[1] + ty * sl * 0.15 + tx * H * 0.07, t0[0] + tx * sl * 0.6, t0[1] + ty * sl * 0.6], '#2e0b14'); if (up > 0.3 || hit > 0.3) px(x, t0[0] + tx * sl, t0[1] + ty * sl + 1, '#bfe08e'); } // a barbed sting, venom beading at its point
      else if (drk) { SEP = true; hewn(x, t0, H * 0.1, H * 0.08, Math.atan2(ty, tx), BP, 7, CUT.rough); hewn(x, [t0[0] + tx * H * 0.07 - ty * H * 0.04, t0[1] + ty * H * 0.07 + tx * H * 0.04], H * 0.065, H * 0.05, 0.6, BP, 9, CUT.rough); SEP = false; } // a club of basalt
      else if (dim) { var pc0 = [TB[0] - H * 0.5, gy - H * 0.03], pp = []; for (k = 0; k < 14; k++) { var pa = k / 14 * 6.283; pp.push(pc0[0] + Math.cos(pa) * H * 0.18, pc0[1] + Math.sin(pa) * H * 0.05); } fpoly(x, pp, ['#ff6fc8', '#5a2a8a', '#141a26']); px(x, pc0[0] - H * 0.06, pc0[1], '#f4f7fa'); px(x, pc0[0] + H * 0.07, pc0[1] - 1, '#ffd6f4'); } // a rift it sinks its tail into
      else poly(x, [t0[0] - ty * H * 0.07, t0[1] + tx * H * 0.07, t0[0] + tx * H * 0.12, t0[1] + ty * H * 0.12, t0[0] + ty * H * 0.07, t0[1] - tx * H * 0.07, t0[0] + tx * H * 0.02, t0[1] + ty * H * 0.02], DK.b); // spade
      // body: hips, belly, deep chest; dorsal spikes, or a drake's basalt plates, along the back
      if (!drk) for (k = 0; k < 5; k++) { var bk = rot(-BL * 0.36 + k * BL * 0.15, -BH * 0.46); poly(x, [bk[0] - 2 * u, bk[1] + 2 * u, bk[0] + 2 * u, bk[1] + 2 * u, bk[0] - 1.5 * u, bk[1] - H * (0.05 + (k % 2) * 0.015)], DK.b); }
      var hp = rot(-BL * 0.3, -BH * 0.04), cp = rot(BL * 0.3, BH * 0.06), mp = rot(0, 0); // hips, a tucked waist, a deep chest
      blob(x, hp[0], hp[1], H * 0.21 * BS, H * 0.19 * BS, M, bel, 1); blob(x, mp[0], mp[1], H * 0.28 * BS, H * 0.16 * BS, M, bel, 1); blob(x, cp[0], cp[1], H * 0.25 * BS, H * 0.26 * BS, M, bel, 1);
      if (drk) { SEP = true; for (k = 0; k < 5; k++) { var bq = rot(-BL * 0.42 + k * BL * 0.2, -BH * 0.56 - (k % 2) * u); hewn(x, bq, H * (0.1 - Math.abs(k - 2) * 0.012), H * 0.075, pitch - 0.4 + k * 0.2, BP, k + 3, CUT.rough); } SEP = false; for (k = 0; k < 4; k++) { var c0 = rot(-BL * (0.3 - k * 0.2), -BH * 0.1 + (k % 2) * BH * 0.2), c1 = [c0[0] + H * 0.04, c0[1] + H * 0.05], c2 = [c1[0] - H * 0.02, c1[1] + H * 0.05]; gline(x, c0, c1, '#ffb24a'); gline(x, c1, c2, '#ff8a3d'); } } // basalt plates welded by lava down its back, lava cracks across its flank
      if (dim) for (k = 0; k < 14; k++) { var sq = rot(-BL * 0.42 + ((k * 37) % 29) / 29 * BL * 0.84, -BH * 0.3 + ((k * 53) % 31) / 31 * BH * 0.62); px(x, sq[0], sq[1], k % 4 ? '#e8d0ff' : '#ff6fc8'); } // stars inside the void of its hide
      // near wing over the flank, then the near hind leg
      if (!drk) dwing(x, WJ, WL, sp, M, WM, rot(-BL * 0.3, -BH * 0.05), STAR);
      legH(0, false);
      // neck and head
      var hx = NB[0] + H * (0.34 - up * 0.2 + hit * 0.36 - recoil * 0.12) * NKL, hy = NB[1] - H * (0.46 + up * 0.16 - hit * 0.2 + recoil * 0.06) * NKL + (walk ? Math.sin(t * 2) * u : Math.sin(t) * u * 0.8);
      var nk = bez(NB, [NB[0] + H * 0.16 * NKL, NB[1] - H * 0.1 * NKL], [hx - H * (0.2 + up * 0.1 - hit * 0.1) * NKL, hy + H * (0.16 + up * 0.08) * NKL], [hx, hy], 8);
      function nrf(k2) { return H * (wyv ? 0.1 - k2 * 0.006 : drk ? 0.17 - k2 * 0.008 : 0.15 - k2 * 0.009); }
      spikes(x, nk, nrf, function () { return H * 0.03; }, DK.b, 1, 7, 2);
      for (k = 0; k < 8; k++) tube(x, nk[k], nk[k + 1], nrf(k) * 2, nrf(k + 1) * 2, M, bel);
      if (up > 0.4 && !wyv) for (k = 2; k < 8; k += 2) { var gq = nk[k]; rc(x, gq[0] + u, gq[1] + nrf(k) * 0.4, 2 * u, 1.5 * u, k > 5 ? C[0] : C[1]); } // the breath rising in its throat
      var hd = -0.1 - up * 0.35 + hit * 0.25 - recoil * 0.3, op = hit > 0.2 ? 0.6 + hit * 0.4 : up > 0.5 ? 0.35 : recoil > 0.3 ? 0.5 : 0, s = H * (les ? 0.14 : drk ? 0.125 : wyv ? 0.1 : 0.115), mc = Math.cos(hd), ms = Math.sin(hd);
      dhead(x, [hx, hy], hd, s, op, M, P, (up > 0.5 || hit > 0.2) && !wyv ? C[2] : null, HC);
      if (hit > 0.25 && !wyv) { var mo = [hx + s * 1.6 * mc - s * 0.5 * ms, hy + s * 1.6 * ms + s * 0.5 * mc]; flame(x, mo, hd + 0.12, H * (0.3 + 0.55 * hit), H * 0.13 * hit, C, i); }
      if (drk && !hit) { var ns = [hx + s * 1.55 * mc + s * 0.2 * ms, hy + s * 1.55 * ms - s * 0.2 * mc]; for (k = 0; k < 3; k++) { var sy2 = ((i / n) * 2 + k / 3) % 1; puff(x, ns[0] - sy2 * H * 0.03 + Math.sin(sy2 * 6 + k) * u, ns[1] - u - sy2 * H * 0.22, H * (0.012 + sy2 * 0.025), sy2 > 0.5 ? '#6a6a76' : '#8a8a96', false); } var dj = [hx + s * 1.1 * mc - s * 0.75 * ms, hy + s * 1.1 * ms + s * 0.75 * mc]; rc(x, dj[0], dj[1], 2, 2 + (i % 3), '#ff8a3d'); px(x, dj[0], dj[1] + 3 + (i % 3), '#ffb24a'); } // smoke curling from its nostrils, lava dripping from its jaw
      if (!wyv) legF(0.5, false);
      if (P.lava) for (k = 0; k < 4; k++) px(x, bx - BL * 0.3 + ((k * 37 + i * 11) % 23) / 23 * BL * 0.6, by - BH * 0.6 - ((k * 13 + i * 7) % 9) * u, k % 2 ? '#ffb24a' : '#ff8a3d'); // embers
      if (dim) orbit(false);
      if (a > 1 && wyv) speed(x, bx + H * 0.1, by - H * 0.6, H * 0.4, H * 0.08);
    },
    // serpents on a spine: one continuous tapering body (scales on the back, a pale belly underneath) lying along the
    // ground and rising into an S-shaped neck; the neck draws back into a tight S, then strikes forward with the jaw agape.
    // Hydras fan several necks from a heavy four-legged body and strike in a ripple; sea serpents and eels carry a
    // continuous dorsal fin; the lamia rears under a cobra hood. Worms and leeches have their own bodies.
    serpent: function (x, P, W, H, anim, i, n) {
      if (SERP[P.kind]) return SERP[P.kind](x, P, W, H, anim, i, n);
      if (P.worm) return worm(x, P, W, H, anim, i, n);
      if (P.leech) return leech(x, P, W, H, anim, i, n);
      var u = H / 20, gy = H + 1, f = i / n, t = f * 6.283, walk = anim === 'walk', a = atkK(anim, i), M = ramp(P.col), bel = P.belly || S().shade(P.col, 0.38), DK = ramp(S().shade(P.col, -0.5)), k, nm = P.name || '';
      var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? -a : 0, R0 = H * 0.11;
      G.tex[matId(M)] = 2; G.tex[matId(ramp(bel))] = 5; // scale rows along the back, transverse scutes along the belly
      function body(pts, rf) { for (var j = 0; j < pts.length - 1; j++) tube(x, pts[j], pts[j + 1], rf(j / (pts.length - 1)) * 2, rf((j + 1) / (pts.length - 1)) * 2, M, bel); }
      if (P.heads) {
        var bx = W * 0.34 - recoil * 2 * u, by = gy - H * 0.27, MB = ramp(S().shade(P.col, -0.3)), st = walk ? H * 0.2 : 0, OFF = [[0.52, 0.34], [0.3, 0.62], [0.06, 0.5], [0.4, 0.8]];
        function hleg(rx, ph, fore, MM) { // hind knees forward, fore elbows back
          var root = [rx, by + H * 0.06], ft = walk ? step(f + ph, rx + H * 0.03, st, H * 0.07, gy) : [rx + H * 0.03, gy, 0], fp = [ft[0], ft[1] - u], kn = ik(root, fp, H * 0.12, H * 0.12, fore ? 1 : -1);
          tube(x, root, kn, H * 0.16, H * 0.11, MM); tube(x, kn, fp, H * 0.11, H * 0.08, MM); blob(x, ft[0] + u * 1.2, ft[1] - u, H * 0.065, H * 0.035, MM); px(x, ft[0] + H * 0.08, ft[1], '#d6dee7');
        }
        body([[bx - H * 0.92, by + H * 0.12 - Math.sin(t + 1) * u * 1.5], [bx - H * 0.72, by + H * 0.16 - Math.sin(t) * u], [bx - H * 0.48, by + H * 0.1], [bx - H * 0.2, by + H * 0.02]], function (q) { return R0 * (0.25 + q * 1.15); }); // tail, tip first so the belly band runs underneath
        hleg(bx - H * 0.2, 0.5, false, MB); hleg(bx + H * 0.2, 0, true, MB); // far legs
        blob(x, bx, by, H * 0.36, H * 0.2, M, bel, 1);
        for (k = 0; k < 5; k++) { var px0 = bx - H * 0.28 + k * H * 0.13, pt0 = by - H * 0.19 + Math.abs(k - 2) * H * 0.012; poly(x, [px0 - 2 * u, pt0 + u, px0 + 2 * u, pt0 + u, px0 - u * 0.5, pt0 - 2.5 * u], DK.b); } // back plates
        hleg(bx - H * 0.24, 0, false, M); hleg(bx + H * 0.16, 0.5, true, M);
        var jr = P.kind === 'junior', js = jr ? 0.78 : 1;
        if (jr) { var sb0 = [bx + H * 0.02, by - H * 0.12], stp = [sb0[0] - H * 0.09, sb0[1] - H * 0.15 + Math.sin(t + 2) * u * 0.5]; tube(x, sb0, stp, R0 * 2.2, R0 * 1.6, M, bel); blob(x, stp[0] - u * 0.3, stp[1] - u * 0.6, R0 * 0.7, R0 * 0.55, ramp('#e0788a'), null, 0); blob(x, stp[0] - u, stp[1] - R0 * 0.85, R0 * 0.5, R0 * 0.42, M, null, 0); px(x, stp[0] - u * 0.6, stp[1] - R0 * 0.95, '#141a26'); } // a fourth neck lost and regrowing: a stump with a raw end and a bud of a head
        for (var h = P.heads - 1; h >= 0; h--) { // back necks first; the strike ripples from the front head to the back
          var hk = anim === 'atk' && i >= 4 ? Math.max(0, 1 - Math.abs(i - 4 - h) * 0.45) : 0, uh = anim === 'atk' && i >= 4 && i < 4 + h ? 0.8 : up, of = OFF[h % 4];
          var base = [bx + H * (0.2 - h * 0.05), by - H * 0.1], sw = Math.sin(t + h * 2.1) * u * 1.5;
          var hd = [base[0] + H * (of[0] * js - uh * 0.14 + hk * 0.36) + sw, base[1] - H * (of[1] * js - uh * 0.04 - hk * of[1] * js * 0.45)];
          var nk = bez(base, [base[0] + H * 0.04, base[1] - H * 0.18], [hd[0] - H * (0.26 + uh * 0.16 - hk * 0.2), hd[1] + H * (0.12 + uh * 0.12)], hd, 8);
          body(nk, function (q) { return R0 * (1.25 - q * 0.6); });
          shead(x, hd, -0.05 - uh * 0.2 + hk * 0.2 + Math.sin(t + h) * 0.06, H * (jr ? 0.12 : 0.1), hk > 0.2 ? hk : uh > 0.6 ? 0.3 : 0, h ? ramp(S().shade(P.col, -0.1 * h)) : M, P, i + h, false, jr);
          if (hk === 1) speed(x, hd[0] - H * 0.06, hd[1], H * 0.2, H * 0.06);
        }
        return;
      }
      var x0 = W * 0.08, x1 = W * 0.5 - up * H * 0.08 + hit * H * 0.08 - recoil * H * 0.05, sl = walk ? t * 2 : t, gp = [];
      for (k = 0; k <= 12; k++) { var q = k / 12; var cl = Math.max(0, (0.3 - q) / 0.3); gp.push([x0 + (x1 - x0) * q + cl * cl * H * 0.06, gy - R0 * (0.35 + 0.65 * Math.min(1, q * 1.6)) - Math.max(0, Math.sin(q * 9 + sl)) * u * (walk ? 1.4 : 0.5) * q - cl * cl * H * (0.16 + 0.03 * Math.sin(t + 1))]); } // humps run tailward; the tail tip curls up
      var hd2 = [x1 + H * (0.38 - up * 0.2 + hit * 0.55) - recoil * H * 0.1, gy - H * (0.62 + up * 0.02 - hit * 0.2) + (walk ? Math.sin(t * 2) : Math.sin(t)) * u * 0.6 + recoil * H * 0.04];
      var nk2 = bez(gp[12], [x1 + H * 0.22, gy - R0], [hd2[0] - H * (0.4 + up * 0.25 - hit * 0.3), hd2[1] + H * (0.12 + up * 0.2 - hit * 0.06)], hd2, 10), pts = gp.concat(nk2.slice(1));
      function rf(q) { return R0 * (q < 0.5 ? 0.3 + 0.7 * Math.sqrt(q / 0.5) : 1 - (q - 0.5) * 0.9); } // thin tail, full coils, a slim neck under a broad head
      if (P.fin || /뱀장어/.test(nm)) { // a continuous dorsal fin; the seams between its panels read as fin rays
        var FH = H * (P.fin ? 0.13 : 0.06), k0 = 2, k1 = pts.length - 5;
        for (k = k0; k < k1; k++) {
          var pa = pts[k], pb2 = pts[k + 1], ra = rf(k / (pts.length - 1)), rb = rf((k + 1) / (pts.length - 1)), ha = FH * Math.sin((k - k0 + 0.5) / (k1 - k0) * 3.14) * (k % 2 ? 0.75 : 1), hb = FH * Math.sin((k - k0 + 1.5) / (k1 - k0) * 3.14) * (k % 2 ? 1 : 0.75);
          poly(x, [pa[0], pa[1] - ra * 0.5, pb2[0], pb2[1] - rb * 0.5, pb2[0] - u, pb2[1] - rb - hb, pa[0] - u, pa[1] - ra - ha], S().shade(P.col, k % 2 ? -0.2 : -0.28));
        }
        if (P.fin) { var pq = pts[13]; poly(x, [pq[0] - H * 0.04, pq[1] + R0 * 0.3, pq[0] + H * 0.06, pq[1] + R0 * 0.4, pq[0] - H * 0.14, pq[1] + R0 + H * 0.12 + Math.sin(t) * u], S().shade(P.col, -0.2)); } // pectoral fin
      }
      body(pts, rf);
      if (/파이톤/.test(nm)) for (k = 2; k < pts.length - 4; k += 3) { var bp = pts[k], br = rf(k / (pts.length - 1)); rc(x, bp[0] - u * (k % 2 ? 1 : 1.5), bp[1] - br * 0.7, (k % 2 ? 3 : 4) * u, 1.6 * u, DK.b); px(x, bp[0], bp[1] - br * 0.6, DK.dk); } // saddle blotches
      var calf = P.kind === 'calf', hda = -0.05 - up * 0.25 + hit * 0.18 - recoil * 0.35 + (walk ? 0 : Math.sin(t) * 0.05), hs2 = H * 0.15, hc = Math.cos(hda), hsn = Math.sin(hda);
      function HR(dx, dy) { return [hd2[0] + dx * hc - dy * hsn, hd2[1] + dx * hsn + dy * hc]; }
      if (calf) {
        for (k = 3; k < pts.length - 4; k++) { var a0 = pts[k - 1], a1 = pts[k + 1], gl0 = Math.sqrt((a1[0] - a0[0]) * (a1[0] - a0[0]) + (a1[1] - a0[1]) * (a1[1] - a0[1])) || 1, gr0 = rf(k / (pts.length - 1)) * 0.3; px(x, pts[k][0] - (a1[1] - a0[1]) / gl0 * gr0, pts[k][1] + (a1[0] - a0[0]) / gl0 * gr0, (k + i) % 4 < 2 ? '#9ff6ff' : '#4ab8d8'); } // a row of lights down its flank
        var tq = pts[0]; fpoly(x, [tq[0] + u, tq[1], tq[0] - H * 0.06, tq[1] - H * 0.13, tq[0] - H * 0.03, tq[1], tq[0] - H * 0.07, tq[1] + H * 0.09], ['#0e2050', '#2a4e9a', '#5f8ad0']); // the tail fluke
        for (k = 0; k < 3; k++) { var gb = HR(-hs2 * 0.85, hs2 * (k - 1) * 0.4 - hs2 * 0.2), ga = hda + Math.PI + (k - 1) * 0.55 + 0.35 + Math.sin(t * 2 + k) * 0.15, gt = [gb[0] + Math.cos(ga) * H * 0.2, gb[1] + Math.sin(ga) * H * 0.2]; tube(x, gb, gt, u * 1.2, u * 0.7, ramp('#d8607e')); for (var g2 = 1; g2 < 4; g2++) { var gq = mix(gb, gt, g2 / 4); px(x, gq[0] - Math.sin(ga) * u, gq[1] + Math.cos(ga) * u - 1, '#ffa0bc'); px(x, gq[0] + Math.sin(ga) * u, gq[1] - Math.cos(ga) * u, '#ffa0bc'); } } // frilly gills, a youngster's
      }
      shead(x, hd2, hda, hs2, hit > 0.2 ? hit : up > 0.6 ? 0.3 : recoil > 0.3 ? 0.5 : 0, M, P, i, /라미아/.test(nm), calf);
      if (calf) for (k = 0; k < 2; k++) { var w0 = HR(hs2 * (1.25 - k * 0.2), hs2 * 0.35), wsw = Math.sin(t * 2 + k) * u; var wh = bez(w0, [w0[0] + H * 0.06, w0[1] + H * 0.04], [w0[0] + H * 0.03 + wsw, w0[1] + H * 0.13], [w0[0] + H * 0.09 + wsw, w0[1] + H * 0.17], 5); for (var w2 = 0; w2 < 5; w2++) gline(x, wh[w2], wh[w2 + 1], k ? '#8aa0c8' : '#c8d8f0'); } // whiskers
      if (a > 1) speed(x, hd2[0] - H * 0.08, hd2[1], H * 0.3, H * 0.07);
    },
    slime: function (x, P, W, H, anim, i, n) { return P.jelly ? jelly(x, P, W, H, anim, i, n) : slime(x, P, W, H, anim, i, n); },
    // arthropods in hard chitin (every plate its own chunk, seams at the joints): legs whose knees ride high above the body
    // and whose tips step in a ripple and stay planted; crabs with a domed carapace, stalked eyes and two chelae that open
    // and snip shut, scorpions with pincers and a jointed tail that whips the sting over the back, long-legged spiders with
    // a hairy abdomen, eye cluster and fangs, and armoured crawlers whose front plates rear up and strike. Toads are fleshy.
    bug: function (x, P, W, H, anim, i, n) {
      var u = H / 20, gy = H + 1, f = i / n, t = f * 6.283, walk = anim === 'walk', a = atkK(anim, i), M = ramp(P.col), MB = ramp(S().shade(P.col, -0.32)), DK = ramp(S().shade(P.col, -0.55)), k;
      var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? -a : 0;
      if (P.toad) return toad(x, P, W, H, anim, i, n);
      SEP = true;
      function jleg(root, tip, len, w, MM, kr) { // two segments, the knee raised above the line from socket to tip
        kr = kr || 0.48; var kn = ik(root, tip, len * kr, len * (1 - kr), tip[0] > root[0] ? -1 : 1);
        tube(x, root, kn, w, w * 0.8, MM); tube(x, kn, tip, w * 0.75, Math.max(1, w * 0.3), MM); return kn;
      }
      function foot(base, ph, stride, lift) { return walk ? step(f * 2 + ph, base, stride, lift, gy) : [base, gy, 0]; }
      function pincer(p, s, op, MM, dir) { // palm with a fixed finger below and a movable finger above that opens by op
        var d = dir || 0, c = Math.cos(d), sn = Math.sin(d), fl = s * 1.5;
        function R(dx, dy) { return [p[0] + dx * c - dy * sn, p[1] + dx * sn + dy * c]; }
        blob(x, p[0], p[1], s, s * 0.78, MM, null, 0);
        var f0 = R(s * 0.5, s * 0.15), f1 = R(s * 0.5 + fl, s * 0.35), f2 = R(s * 0.4, s * 0.7); poly(x, [f0[0], f0[1], f1[0], f1[1], f2[0], f2[1]], MM.b); // fixed finger
        var ang = d - 0.15 - op * 0.75, m0 = [p[0] + Math.cos(d - 0.6) * s * 0.6, p[1] + Math.sin(d - 0.6) * s * 0.6], m1 = [m0[0] + Math.cos(ang) * fl, m0[1] + Math.sin(ang) * fl], m2 = [m0[0] + Math.cos(ang + 1.2) * s * 0.55, m0[1] + Math.sin(ang + 1.2) * s * 0.55];
        poly(x, [m0[0], m0[1], m1[0], m1[1], m2[0], m2[1]], MM.li); // movable finger
        px(x, f1[0], f1[1], DK.dk); px(x, m1[0], m1[1], DK.dk);
      }
      var L = { u: u, gy: gy, f: f, t: t, walk: walk, a: a, up: up, hit: hit, recoil: recoil, DK: DK, jleg: jleg, foot: foot, pincer: pincer };
      if (P.crab && P.kind) return P.kind === 'hermit' ? hermit(x, P, W, H, anim, i, n, L) : fcrab(x, P, W, H, anim, i, n, L);
      if (P.crawler && P.kind && P.kind !== 'kelp') return P.kind === 'isopod' ? isopod(x, P, W, H, anim, i, n, L) : P.kind === 'nymph' ? nymph(x, P, W, H, anim, i, n, L) : beetle(x, P, W, H, anim, i, n, L);
      if (P.crab) {
        var cx = W * 0.47 - recoil * 2 * u, cy = gy - H * 0.4 - (walk ? Math.abs(Math.sin(t * 2)) * u * 0.6 : Math.sin(t) * u * 0.3) + up * u, RX = H * 0.46, RY = H * 0.24, op = up ? up : hit ? Math.max(0, 1 - hit * 1.3) : 0.2 + Math.sin(t) * 0.12;
        function claw(far) {
          var MM = far ? MB : M, sh = far ? [cx + RX * 0.5 - 3 * u, cy - RY * 0.15] : [cx + RX * 0.62, cy + RY * 0.2];
          var el = [sh[0] + H * 0.1 + hit * H * 0.12, sh[1] - H * 0.12 - up * H * 0.18 + hit * H * 0.06], hd = [el[0] + H * 0.13 + hit * H * 0.1, el[1] - H * 0.04 - up * H * 0.12 + hit * H * 0.04];
          tube(x, sh, el, H * 0.13, H * 0.11, MM); tube(x, el, hd, H * 0.12, H * 0.11, MM);
          pincer([hd[0] + H * 0.1, hd[1]], H * (far ? 0.13 : 0.17), op, MM, -0.25 - up * 0.5 + hit * 0.35);
        }
        for (k = 0; k < 4; k++) jleg([cx - RX * 0.45 + k * RX * 0.26 - 2 * u, cy + RY * 0.35], foot(cx - RX * 0.9 + k * H * 0.22 - 2 * u, k * 0.25 + 0.5, H * 0.12, H * 0.07), H * 0.52, H * 0.075, MB);
        claw(true);
        var shell = blob(x, cx, cy, RX, RY, M, null, 0); // carapace
        for (k = 0; k < 4; k++) { var tx2 = cx + RX * (0.45 + k * 0.13), ty2 = cy - RY * (0.55 - k * 0.3); poly(x, [tx2 - u, ty2 - u, tx2 + 2.5 * u, ty2 + u * 0.4, tx2 - u, ty2 + 1.5 * u], M.li); } // serrated front rim
        if (P.lava) for (k = 0; k < 3; k++) rc(x, cx - RX * 0.5 + k * RX * 0.35, cy - RY * 0.1 + (k % 2) * u, 3 * u, 1, i % 2 ? '#ffb24a' : '#ff8a3d');
        for (k = 0; k < 3; k++) px(x, cx - RX * 0.4 + k * RX * 0.25, cy - RY * 0.72 + Math.abs(k - 1) * u, M.hi); // shell glints
        for (k = 0; k < 4; k++) jleg([cx - RX * 0.38 + k * RX * 0.26, cy + RY * 0.5], foot(cx - RX * 0.75 + k * H * 0.24, k * 0.25, H * 0.12, H * 0.07), H * 0.5, H * 0.085, M);
        claw(false);
        for (k = 0; k < 2; k++) { var es = [cx + RX * (0.25 + k * 0.22), cy - RY * 0.75], et = [es[0] + u, es[1] - H * 0.09 + Math.sin(t + k) * u * 0.5]; tube(x, es, et, 1.4 * u, 1.2 * u, k ? M : MB); blob(x, et[0], et[1] - u, u * 1.1, u * 1.1, ramp('#141a26')); if (!BLINK) px(x, et[0] + u * 0.4, et[1] - u * 1.4, '#f4f7fa'); }
        return;
      }
      if (P.scorpion) {
        var sx = W * 0.42 + hit * H * 0.05 - recoil * 2 * u, sy = gy - H * 0.27 + Math.sin(t) * u * 0.3 - up * u;
        for (k = 0; k < 4; k++) jleg([sx - H * 0.12 + k * H * 0.1, sy + H * 0.05], foot(sx - H * 0.4 + k * H * 0.22 - 2 * u, k * 0.25 + 0.5, H * 0.12, H * 0.06), H * 0.36, H * 0.065, MB);
        var pp = function (far) { var MM = far ? MB : M, s0 = [sx + H * 0.18, sy + (far ? -u : u)], e0 = [s0[0] + H * 0.15 + hit * H * 0.06, s0[1] - H * 0.07 - up * H * 0.06]; tube(x, s0, e0, H * 0.08, H * 0.07, MM); pincer([e0[0] + H * 0.1, e0[1] - u], H * (far ? 0.09 : 0.11), up ? up : 0.15, MM, -0.1); };
        pp(true);
        for (k = 4; k >= 0; k--) box(x, [sx - H * 0.2 - k * H * 0.08, sy - H * 0.01 + k * u * 0.3], H * 0.075, H * 0.1, 0.1, M, 0); // abdomen plates, back to front
        box(x, [sx + H * 0.06, sy], H * 0.15, H * 0.1, 0, M, 0); // prosoma
        // the tail: five segments curling over the back, a venom bulb and the sting; it coils tighter, then whips forward over the head
        var tp = [sx - H * 0.56, sy - H * 0.04], ang = -2.6 - up * 0.15 + hit * 1.0 - recoil * 0.3, dang = 0.55 + up * 0.13 - hit * 0.1;
        for (k = 0; k < 5; k++) { var tq = [tp[0] + Math.cos(ang) * H * 0.15, tp[1] + Math.sin(ang) * H * 0.15]; tube(x, tp, tq, H * (0.12 - k * 0.012), H * (0.11 - k * 0.012), M); tp = tq; ang += dang; }
        blob(x, tp[0], tp[1], H * 0.065, H * 0.055, M, null, 0); var st = [tp[0] + Math.cos(ang) * H * 0.11, tp[1] + Math.sin(ang) * H * 0.11];
        poly(x, [tp[0] + Math.cos(ang - 1.2) * H * 0.04, tp[1] + Math.sin(ang - 1.2) * H * 0.04, st[0], st[1], tp[0] + Math.cos(ang + 1.2) * H * 0.04, tp[1] + Math.sin(ang + 1.2) * H * 0.04], '#2e0b14');
        for (k = 0; k < 4; k++) jleg([sx - H * 0.08 + k * H * 0.1, sy + H * 0.07], foot(sx - H * 0.34 + k * H * 0.22, k * 0.25, H * 0.12, H * 0.06), H * 0.34, H * 0.075, M);
        pp(false);
        if (!BLINK) { px(x, sx + H * 0.15, sy - H * 0.08, P.eye); px(x, sx + H * 0.12, sy - H * 0.09, P.eye); }
        return;
      }
      if (P.spider) {
        // per species: the diving-bell spider carries a silver bubble of air, the rock-shell spider squats under stone
        // plates, the luminous spider glows along its joints and back, the cliff spider is a flat sprawling huntsman whose
        // ballooning silk streams up on the wind
        var SK = P.kind || '', LL = { rock: 0.74, cliff: 1.28, aqua: 1.08, lum: 1.12 }[SK] || 1, SPR = { rock: 0.82, cliff: 1.38 }[SK] || 1, LW = { rock: 0.095, cliff: 0.055, lum: 0.055 }[SK] || 0.07;
        var abR = { rock: [0.29, 0.21], cliff: [0.25, 0.12], aqua: [0.27, 0.24] }[SK] || [0.27, 0.23], ceR = SK === 'cliff' ? [0.15, 0.09] : SK === 'rock' ? [0.14, 0.11] : [0.15, 0.12];
        var bx = W * 0.52 + hit * H * 0.14 - recoil * 2 * u, by = gy - H * ({ rock: 0.25, cliff: 0.24 }[SK] || 0.38) - up * H * 0.08 + hit * H * 0.04 - (walk ? Math.abs(Math.sin(t * 2)) * u * 0.5 : Math.sin(t) * u * 0.3);
        var ab = [bx - H * 0.3, by - H * (SK === 'cliff' ? 0.01 : 0.06) + up * H * 0.1], ce = [bx + H * 0.04, by - up * H * 0.04];
        var tips = [0.62, 0.32, -0.28, -0.58], roots = [0.12, 0.06, -0.02, -0.08], FEM = SK === 'cliff' ? ramp(S().shade(P.col, -0.4)) : null;
        function sleg(k2, far) {
          var MM = far ? MB : M, rt = [ce[0] + H * roots[k2] - (far ? 2 * u : 0), ce[1] + H * 0.05], fr = k2 < 2 && (up || hit), tip;
          if (fr) tip = up ? [rt[0] + H * (0.3 + 0.25 * up - k2 * 0.12) * LL, rt[1] - H * (0.6 - k2 * 0.2) * up * LL] : [rt[0] + H * (0.5 - k2 * 0.1) * LL, gy - (1 - hit) * H * 0.1]; // front pairs raised, then stabbing down
          else tip = foot(bx + H * tips[k2] * SPR - (far ? 3 * u : 0), k2 * 0.25 + (far ? 0.5 : 0), H * 0.14, H * 0.08);
          var ln = H * (k2 === 0 ? 1.05 : 0.95) * LL, kn = ik(rt, tip, ln * 0.42, ln * 0.58, tip[0] > rt[0] ? -1 : 1), w = H * LW;
          tube(x, rt, kn, w, w * 0.8, FEM && !far ? FEM : MM); tube(x, kn, tip, w * 0.75, Math.max(1, w * 0.3), MM);
          if (SK === 'cliff') { var bd = mix(kn, tip, 0.45); rc(x, bd[0] - u * 0.5, bd[1] - u * 0.5, 1.5 * u, 1.5 * u, MB.dk); } // banded legs
          if (SK === 'lum') { px(x, kn[0], kn[1], (i + k2) % 4 ? '#9ff8ff' : '#ffffff'); var mj = mix(kn, tip, 0.55); px(x, mj[0], mj[1], '#5fb8d8'); } // glowing joints
          if (SK === 'aqua' && !far) { var hr = mix(kn, tip, 0.4); px(x, hr[0] + u, hr[1], M.hi); px(x, hr[0] - u, hr[1] + u, M.hi); } // swimming hairs
        }
        for (k = 0; k < 4; k++) sleg(k, true);
        if (SK === 'cliff') for (k = 0; k < 3; k++) { // ballooning silk streaming up from the spinnerets
          var s0 = [ab[0] - H * abR[0] * 0.9, ab[1] - H * 0.02], sw = Math.sin(t + k * 1.7) * H * 0.07, sl = bez(s0, [s0[0] - H * 0.15, s0[1] - H * 0.15 + sw], [s0[0] - H * (0.2 + k * 0.1) + sw, -H * 0.02], [s0[0] - H * (0.3 + k * 0.13), -H * 0.16 + k * 2 * u], 20);
          for (var q2 = 1; q2 < sl.length; q2++) if (q2 < 8 || q2 % 2) gline(x, sl[q2 - 1], sl[q2], q2 < 8 ? '#f4f7fa' : '#c8d2dc');
        }
        blob(x, ab[0], ab[1], H * abR[0], H * abR[1], M, null, 1); // abdomen
        if (SK === 'aqua') { // the diving bell: a silver skin of air round the abdomen, more bubbles rising off it
          var bR = [H * abR[0] + 1.5 * u, H * abR[1] + 1.5 * u], nb = Math.round((bR[0] + bR[1]) * 3);
          for (k = 0; k < nb; k++) { var an = k / nb * 6.283; px(x, ab[0] + Math.cos(an) * bR[0], ab[1] + Math.sin(an) * bR[1], an > 3.5 && an < 5.2 ? '#ffffff' : '#a8c8dc'); }
          puff(x, ab[0] - H * abR[0] * 0.35, ab[1] - H * abR[1] * 0.4, H * abR[0] * 0.38, '#dceaf4', 1);
          for (k = 0; k < 3; k++) { var bp = (f * 1.5 + k / 3) % 1; ring(x, ab[0] - H * 0.12 + k * H * 0.1 + Math.sin(bp * 7 + k) * u, ab[1] - H * abR[1] - 2 * u - bp * H * 0.35, u * (0.6 + bp * 0.9), '#bfe0f0'); }
        } else if (SK === 'rock') { // armoured in stone plates, moss in the cracks
          for (k = 0; k < 3; k++) hewn(x, [ab[0] - H * abR[0] * 0.48 + k * H * abR[0] * 0.48, ab[1] - H * abR[1] * (0.42 - Math.abs(k - 1) * 0.12)], H * abR[0] * 0.44, H * abR[1] * 0.58, (k - 1) * 0.35, ramp('#857f72'), k + 2, CUT.rough);
          for (k = 0; k < 4; k++) px(x, ab[0] - H * abR[0] * 0.6 + k * H * abR[0] * 0.4, ab[1] - H * abR[1] * 0.85 + (k % 2) * u, '#6b8a3a');
        } else if (SK === 'lum') { // glowing chevrons pulsing down its back, crystals grown out of it, a lit thread from the spinnerets
          for (k = 0; k < 3; k++) { var cxk = ab[0] + H * abR[0] * (0.4 - k * 0.38), pul = (i + k) % 3 === 0 ? '#ffffff' : '#9ff8ff'; gline(x, [cxk - 2 * u, ab[1] - H * abR[1] * 0.55], [cxk, ab[1] - H * abR[1] * 0.1], pul); gline(x, [cxk, ab[1] - H * abR[1] * 0.1], [cxk - 2 * u, ab[1] + H * abR[1] * 0.35], pul); }
          for (k = 0; k < 2; k++) shard(x, [ab[0] - H * 0.06 + k * H * 0.1, ab[1] - H * abR[1] * 0.75], H * (0.13 - k * 0.03), -1.95 + k * 0.4, '#e8fcff', '#5fb8d8');
          var dl = bez([ab[0] - H * abR[0] * 0.95, ab[1]], [ab[0] - H * 0.4, ab[1] - H * 0.05], [ab[0] - H * 0.5, gy - H * 0.1], [ab[0] - H * 0.62, gy - u], 18); for (k = 0; k < dl.length; k += 2) px(x, dl[k][0], dl[k][1], k < 8 ? '#bff8ff' : '#6fa8b8'); // a glowing dragline trailing behind
        } else if (SK === 'cliff') { for (k = 0; k < 7; k++) px(x, ab[0] + (((k * 37) % 13) / 13 - 0.5) * H * abR[0] * 1.5, ab[1] + (((k * 17) % 7) / 7 - 0.6) * H * abR[1], k % 2 ? M.hi : MB.dk); } // mottled like the rock it hunts on
        else if (P.crystal) for (k = 0; k < 3; k++) shard(x, [ab[0] - H * 0.1 + k * H * 0.1, ab[1] - H * 0.18], H * 0.14, -1.9 + k * 0.3, '#ff6fc8', '#b067d4');
        else { rc(x, ab[0] - H * 0.04, ab[1] - H * 0.1, 2 * u, 3 * u, P.el === 'water' ? '#7ab8ff' : '#c4323a'); rc(x, ab[0] - H * 0.04, ab[1] - H * 0.02, 2 * u, 2 * u, P.el === 'water' ? '#7ab8ff' : '#c4323a'); } // hourglass mark
        blob(x, ce[0], ce[1], H * ceR[0], H * ceR[1], ramp(S().shade(P.col, 0.08)), null, 1); // cephalothorax, a shade lighter than the abdomen
        if (SK === 'rock') hewn(x, [ce[0] - u, ce[1] - H * 0.07], H * 0.09, H * 0.045, -0.1, ramp('#857f72'), 9, CUT.rough);
        for (k = 0; k < 4; k++) sleg(k, false);
        var fo = up ? 0.6 : hit ? 1 : 0.1; // fangs spread on the lunge
        tube(x, [ce[0] + H * 0.13, ce[1] + H * 0.04], [ce[0] + H * 0.17 + fo * u, ce[1] + H * 0.15], H * 0.06, 1.2, DK); tube(x, [ce[0] + H * 0.1, ce[1] + H * 0.05], [ce[0] + H * 0.11 - fo * u, ce[1] + H * 0.15], H * 0.05, 1, DK);
        if (!BLINK) { var eyc = [ce[0] + H * 0.11, ce[1] - H * 0.07]; [[0, 0], [2, 0], [1, -1.5], [3, -1], [-1, -1]].forEach(function (e) { px(x, eyc[0] + e[0] * u * 0.8, eyc[1] + e[1] * u * 0.8, e[0] === 0 ? '#fff0a8' : P.eye); }); } // eye cluster
        return;
      }
      // crawler: overlapping armour plates along a waving spine, a pair of small legs under each, mandibles and antennae
      var N = P.kind === 'kelp' ? 9 : 7, sg = [];
      for (k = 0; k < N; k++) {
        var q = k / (N - 1), rear = q > 0.55 ? (q - 0.55) / 0.45 : 0, xk = W * 0.2 + q * W * 0.48 + hit * rear * H * 0.18 - recoil * 2 * u, wv = Math.sin(t * (walk ? 2 : 1) - k * 0.9) * u * (walk ? 0.9 : 0.4);
        sg.push([xk, gy - H * 0.2 + wv - rear * rear * H * (up * 0.55 + (anim === 'idle' ? 0.08 : 0)) + hit * rear * H * 0.05]);
      }
      function cfoot(k3, dx, ph) { return sg[k3][1] < gy - H * 0.3 ? [sg[k3][0] + dx + H * 0.06, sg[k3][1] + H * 0.18, 0] : foot(sg[k3][0] + dx, ph, H * 0.1, H * 0.05); } // reared plates let their legs dangle
      for (k = 0; k < N; k++) jleg([sg[k][0] - u, sg[k][1] + H * 0.06], cfoot(k, -H * 0.1, k * 0.14 + 0.5), H * 0.26, H * 0.05, MB);
      for (k = 0; k < N; k++) { var sz = 0.7 + 0.3 * k / (N - 1); blob(x, sg[k][0], sg[k][1], H * 0.14 * sz, H * 0.12 * sz, M, null, 0); poly(x, [sg[k][0] - H * 0.06 * sz, sg[k][1] + H * 0.08 * sz, sg[k][0] + H * 0.02, sg[k][1] + H * 0.17 * sz, sg[k][0] + H * 0.05 * sz, sg[k][1] + H * 0.08 * sz], M.sd); } // plates and their spines
      if (P.kind === 'kelp') for (k = 1; k < N - 1; k += 2) { // kelp fronds growing from its plates, swaying in the current, a gas bladder at each foot
        var kb = sg[k], kp = [], KL = [], KR = [], j2;
        for (j2 = 0; j2 <= 6; j2++) { var q5 = j2 / 6; kp.push([kb[0] - q5 * H * 0.34 + Math.sin(t + k * 0.9 + q5 * 2.6) * u * 2.4 * q5, kb[1] - H * 0.09 - Math.sin(q5 * 2.2) * H * 0.26]); }
        for (j2 = 0; j2 <= 6; j2++) { var w5 = H * (0.045 + (j2 % 2) * 0.012) * Math.sin(Math.min(1, j2 / 6 + 0.12) * Math.PI); KL.push(kp[j2][0] - w5, kp[j2][1]); KR.unshift(kp[j2][1]); KR.unshift(kp[j2][0] + w5); }
        fpoly(x, KL.concat(KR), k % 4 ? ['#3f5a24', '#7a9a34', '#9ab848'] : ['#3a5222', '#6b8a30', '#8aa840']); for (j2 = 1; j2 < 6; j2++) gline(x, kp[j2 - 1], kp[j2], '#4f6a2a');
        blob(x, kb[0], kb[1] - H * 0.09, H * 0.032, H * 0.03, ramp('#b8a050'), null, 0);
      }
      for (k = 0; k < N; k++) jleg([sg[k][0] + u, sg[k][1] + H * 0.08], cfoot(k, H * 0.06, k * 0.14), H * 0.24, H * 0.055, M);
      var hd2 = sg[N - 1], hx = hd2[0] + H * 0.12, hy = hd2[1] + H * 0.01, mo = up ? up : hit ? 1 - hit : 0.15;
      blob(x, hx, hy, H * 0.11, H * 0.1, ramp(S().shade(P.col, 0.08)), null, 0);
      poly(x, [hx + H * 0.05, hy + H * 0.02, hx + H * 0.18, hy + H * 0.01 - mo * H * 0.05, hx + H * 0.09, hy + H * 0.06], DK.b); poly(x, [hx + H * 0.05, hy + H * 0.05, hx + H * 0.18, hy + H * 0.09 + mo * H * 0.05, hx + H * 0.08, hy + H * 0.09], DK.b); // mandibles
      tube(x, [hx + H * 0.04, hy - H * 0.06], [hx + H * 0.22, hy - H * 0.2 + Math.sin(t) * u], 1.2 * u, 1, DK); tube(x, [hx, hy - H * 0.07], [hx + H * 0.12, hy - H * 0.24 + Math.cos(t) * u], 1.2 * u, 1, MB); // antennae
      if (!BLINK) { px(x, hx + H * 0.04, hy - H * 0.03, P.eye); px(x, hx + H * 0.06, hy - H * 0.03, '#fff0a8'); }
    },
    fish: function (x, P, W, H, anim, i, n) { return fish(x, P, W, H, anim, i, n); },
    plant: function (x, P, W, H, anim, i, n) {
      if (P.tree) return tree(x, P, W, H, anim, i, n);
      if (P.shroom) return shroom(x, P, W, H, anim, i, n);
      if (P.bush) return bush(x, P, W, H, anim, i, n);
      if (P.flower) return /아네모네/.test(P.name || '') ? anemone(x, P, W, H, anim, i, n) : bloom(x, P, W, H, anim, i, n);
      return vine(x, P, W, H, anim, i, n);
    },
    kraken: function (x, P, W, H, anim, i, n) { return kraken(x, P, W, H, anim, i, n); },
    core: function (x, P, W, H, anim, i, n) { var nm = P.name || ''; return /심장/.test(nm) ? heartCore(x, P, W, H, anim, i, n) : /파괴신/.test(nm) ? destroyer(x, P, W, H, anim, i, n) : voidCore(x, P, W, H, anim, i, n); },
    // wraiths: a hood over a dark opening with burning eyes, a robe that hangs from the shoulders and streams back into
    // tattered wisps, and two sleeved arms ending in bony fingers. It rises with its claws raised, then lunges and rakes
    // forward with its mouth open. Variants carry their story: the priest's mitre and cross, the gravekeeper's hat and
    // lantern, the ice wraith's crown, the sky wraith's cloud puffs; the siren's larva is a fish-tailed spirit without
    // arms. Masks over mist, the drowned and the storm cloud are forms of their own (P.form).
    ghost: function (x, P, W, H, anim, i, n) {
      if (P.elemental) return elemental(x, P, W, H, anim, i, n);
      if (P.form === 'mask') return gmask(x, P, W, H, anim, i, n);
      if (P.form === 'drowned') return gdrowned(x, P, W, H, anim, i, n);
      if (P.form === 'cloud') return gcloud(x, P, W, H, anim, i, n);
      var u = H / 24, gy = H + 1, f = i / n, t = f * 6.283, walk = anim === 'walk', a = atkK(anim, i), nm = P.name || '', k;
      var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? -a : 0;
      var larva = /유충/.test(nm), ice = /아이스/.test(nm), skyw = /스카이/.test(nm), M = ramp(P.col), MD = ramp(S().shade(P.col, -0.32)), BONE = ramp(ice ? '#c8f0ff' : '#d6dee7');
      var cx = W * 0.5 + hit * H * 0.16 - up * H * 0.06 - recoil * H * 0.08, cy = gy - H * 0.66 - up * H * 0.06 + Math.sin(t) * u * 1.2 + (walk ? Math.sin(t * 2) * u * 0.5 : 0);
      var lean = (walk ? 0.25 : 0.1) - up * 0.3 + hit * 0.35 - recoil * 0.3;
      var tail = [cx - H * (0.42 + (walk ? 0.12 : 0) + hit * 0.15 + up * 0.04), gy - H * (0.14 + up * 0.08) + Math.sin(t + 1.5) * u * 2];
      var spn = bez([cx, cy], [cx - lean * H * 0.1 + H * 0.02, cy + H * 0.28], [tail[0] + H * 0.22, tail[1] + H * 0.02], tail, 8), wd = [0.3, 0.33, 0.35, 0.33, 0.28, 0.22, 0.15, 0.09, 0.04];
      if (larva) wd = [0.26, 0.27, 0.25, 0.21, 0.16, 0.12, 0.08, 0.05, 0.03];
      var hc = [cx + H * (0.05 + lean * 0.12), cy - H * 0.15], sh = [cx + H * 0.03, cy + H * 0.04];
      function arm(near) { // sleeve from the shoulder, elbow below the reach, bony fingers fanning from the cuff
        var s0 = [sh[0] + (near ? H * 0.02 : -H * 0.05), sh[1] + (near ? 0 : -H * 0.02)], MM = near ? M : MD, BB = near ? BONE : ramp('#8d9bb0');
        var hand = up ? [cx - H * (near ? 0.04 : 0.14), cy - H * (near ? 0.42 : 0.38) * up] : hit ? [cx + H * (0.4 + (near ? 0.06 : 0)), cy + H * (0.04 - (near ? 0 : 0.06))] : [cx + H * (0.28 + (near ? 0.05 : 0)), cy + H * 0.16 + Math.sin(t + (near ? 0 : 1)) * u];
        var el = ik(s0, hand, H * 0.21, H * 0.21, 1), da = Math.atan2(hand[1] - el[1], hand[0] - el[0]);
        tube(x, s0, el, H * 0.1, H * 0.09, MM); tube(x, el, hand, H * 0.09, H * 0.13, MM);
        if (/무덤/.test(nm) && !near) { var lp = [hand[0] + H * 0.02, hand[1] + H * 0.1]; tube(x, hand, lp, 1, 1, ramp('#263042')); box(x, [lp[0], lp[1] + H * 0.05], H * 0.04, H * 0.055, 0, ramp('#4a4038'), 0); rc(x, lp[0] - H * 0.02, lp[1] + H * 0.02, H * 0.04, H * 0.06, '#ffd36b'); px(x, lp[0], lp[1] + H * 0.04, '#fff0a8'); return; } // the gravekeeper's lantern
        for (var fg = -1; fg <= 1; fg++) { var fa = da + fg * 0.35 + (hit ? -0.15 : 0.45), fL = ice ? 1.6 : 1, f1 = [hand[0] + Math.cos(fa) * H * 0.055 * fL, hand[1] + Math.sin(fa) * H * 0.055 * fL], f2 = [f1[0] + Math.cos(fa + 0.6) * H * 0.045 * fL, f1[1] + Math.sin(fa + 0.6) * H * 0.045 * fL]; tube(x, hand, f1, 1.6, 1.2, BB); tube(x, f1, f2, 1.2, 0.8, BB); }
      }
      // tatters hanging from the hem, waving behind the robe
      if (skyw) for (k = 0; k < 3; k++) { var so0 = spn[3 + k * 2], sq2 = bez(so0, [so0[0] - H * 0.15, so0[1] + H * (0.05 + k * 0.03)], [so0[0] - H * 0.3, so0[1] - H * 0.06 + Math.sin(t * 2 + k) * H * 0.06], [so0[0] - H * (0.5 - k * 0.06), so0[1] + Math.sin(t * 2 + k + 1.5) * H * 0.08], 6); for (var j2 = 0; j2 < 6; j2++) tube(x, sq2[j2], sq2[j2 + 1], H * (0.05 - j2 * 0.007), H * (0.05 - (j2 + 1) * 0.007), k % 2 ? MD : M); rc(x, sq2[6][0] - H * 0.12, sq2[6][1] - u, H * 0.08, 1, '#f4f7fa'); } // wind streamers torn off its robe
      for (k = 1; k < 8; k++) for (var tt2 = 0; tt2 < 2; tt2++) { var hp = spn[k], hw = wd[k] * H * 0.5, sw2 = Math.sin(t * 1.5 + k + tt2 * 2) * u * 2.5, ox = (tt2 - 0.5) * hw * 0.9; if (ice) { poly(x, [hp[0] + ox - hw * 0.3, hp[1] + hw * 0.5, hp[0] + ox + hw * 0.3, hp[1] + hw * 0.5, hp[0] + ox, hp[1] + hw * 0.5 + H * (0.07 + ((k + tt2) % 3) * 0.035)], tt2 ? '#c8f0ff' : '#f4f7fa'); continue; } if (skyw) continue; poly(x, [hp[0] + ox - hw * 0.45, hp[1] + hw * 0.55, hp[0] + ox + hw * 0.25, hp[1] + hw * 0.6, hp[0] + ox - hw * 0.25 + sw2, hp[1] + hw * 0.55 + H * (0.08 + ((k + tt2) % 3) * 0.04)], tt2 ? MD.b : MD.sd); }
      if (!larva) arm(false);
      for (k = 0; k < 8; k++) tube(x, spn[k], spn[k + 1], wd[k] * H, wd[k + 1] * H, M);
      for (k = 1; k < 7; k++) for (var fo = -1; fo <= 1; fo += 2) { var fp = mix(spn[k], spn[k + 1], 0.5), fd = Math.atan2(spn[k + 1][1] - spn[k][1], spn[k + 1][0] - spn[k][0]), fw = wd[k] * H * 0.5 * (fo < 0 ? 0.35 : 0.2); px(x, fp[0] - Math.sin(fd) * fw * fo, fp[1] + Math.cos(fd) * fw * fo, fo < 0 ? M.sd : M.li); } // fold lines down the robe
      if (/스카이/.test(nm)) for (k = 5; k < 9; k++) blob(x, spn[k][0] - u, spn[k][1] + u, H * 0.06, H * 0.045, ramp('#e8eef4'), null, 0); // cloud puffs at the tail
      if (larva) { // siren's larva: a round head, big eyes, a fin crest and a tail fin
        var tf = spn[8]; poly(x, [tf[0] + H * 0.04, tf[1], tf[0] - H * 0.12, tf[1] - H * 0.12 + Math.sin(t) * u * 2, tf[0] - H * 0.08, tf[1] + H * 0.1 + Math.sin(t) * u * 2], MD.b);
        poly(x, [hc[0] - H * 0.12, hc[1] - H * 0.05, hc[0] + H * 0.02, hc[1] - H * 0.12, hc[0] - H * 0.16, hc[1] - H * 0.24 + Math.sin(t * 2) * u], MD.b);
        blob(x, hc[0], hc[1], H * 0.15, H * 0.14, M, S().shade(P.col, 0.3), 0);
        var le = [hc[0] + H * 0.07, hc[1] - H * 0.02]; if (BLINK) rc(x, le[0] - 2, le[1], 4, 1, '#141a26'); else { rc(x, le[0] - 2, le[1] - 2, 4, 4, '#f4f7fa'); rc(x, le[0], le[1] - 1, 2, 3, '#141a26'); }
        rc(x, hc[0] + H * 0.08, hc[1] + H * 0.06, H * 0.05, hit ? H * 0.04 : 1, '#2e0b14');
        return;
      }
      if (skyw) for (k = 0; k < 5; k++) feather(x, [sh[0] + H * (0.06 - k * 0.04), sh[1] - H * (0.1 - k * 0.012)], 2.4 + k * 0.12 + Math.sin(t + k) * 0.05, H * (0.2 - k * 0.015), H * 0.045, k % 2 ? '#c4ccd8' : '#f4f7fa'); // a mantle of feathers
      var raised = up > 0.1; if (raised) arm(true); // claws raised overhead, behind the hood
      // hood: a peak trailing back, the hood itself, then the dark opening facing forward
      var grave = /무덤/.test(nm);
      if (!grave) poly(x, [hc[0] - H * 0.12, hc[1] - H * 0.05, hc[0] - H * 0.02, hc[1] - H * 0.15, hc[0] - H * (0.24 + (walk ? 0.06 : 0)), hc[1] - H * 0.2 + Math.sin(t + 1) * u], MD.b);
      blob(x, hc[0], hc[1], H * 0.15, H * 0.16, M, null, 0);
      if (grave) { var HT = ramp('#3a3028'); box(x, [hc[0] - H * 0.01, hc[1] - H * 0.2], H * 0.08, H * 0.06, -0.12, HT, 0); box(x, [hc[0], hc[1] - H * 0.13], H * 0.21, H * 0.025, -0.12, HT, 0); rc(x, hc[0] - H * 0.08, hc[1] - H * 0.165, H * 0.15, Math.max(1, u * 0.8), '#7a3a2e'); } // the gravekeeper's wide-brimmed hat
      if (/신관/.test(nm)) { poly(x, [hc[0] - H * 0.1, hc[1] - H * 0.1, hc[0] + H * 0.05, hc[1] - H * 0.12, hc[0] - H * 0.04, hc[1] - H * 0.4], '#fff0a8'); rc(x, hc[0] - H * 0.035, hc[1] - H * 0.3, 1, H * 0.12, '#d8a040'); rc(x, cx - H * 0.02, cy + H * 0.1, 1, H * 0.12, '#ffd36b'); rc(x, cx - H * 0.05, cy + H * 0.13, H * 0.07, 1, '#ffd36b'); } // mitre and a cross on the robe
      if (skyw) { var sf = bez([hc[0] - H * 0.1, hc[1] + H * 0.06], [hc[0] - H * 0.25, hc[1] + H * 0.02], [hc[0] - H * 0.4, hc[1] - H * 0.12 + Math.sin(t * 2) * H * 0.05], [hc[0] - H * 0.62, hc[1] - H * 0.05 + Math.sin(t * 2 + 1.2) * H * 0.08], 6); for (k = 0; k < 6; k++) tube(x, sf[k], sf[k + 1], H * 0.06, H * (0.06 - k * 0.006), ramp('#7ab8ff')); } // a scarf streaming off its hood
      if (/아이스/.test(nm)) for (k = -1; k <= 1; k++) shard(x, [hc[0] + k * H * 0.06, hc[1] - H * 0.12], H * (0.14 - Math.abs(k) * 0.04), -1.57 + k * 0.4, '#e8fbff', '#6fe4dc'); // ice crown
      var ho = [hc[0] + H * 0.07, hc[1] + H * 0.02]; blob(x, ho[0], ho[1], H * 0.08, H * 0.11, VOID, null, 0); // the hood's dark opening
      if (!BLINK) { var ec = P.eye, ew = H > 50 ? 3 : 2; rc(x, ho[0] + H * 0.03, ho[1] - H * 0.035, ew, Math.max(1, u), ec); rc(x, ho[0] - H * 0.055, ho[1] - H * 0.035, ew, Math.max(1, u), ec); }
      if (hit > 0.2 || up > 0.6) { var mo = [ho[0] - H * 0.03, ho[1] + H * 0.03]; rc(x, mo[0], mo[1], H * 0.07, H * 0.04 * Math.max(hit, up), '#2e0b14'); for (k = 0; k < 3; k++) px(x, mo[0] + k * H * 0.025, mo[1], '#f4f7fa'); } // the scream
      if (!raised) arm(true);
      if (ice) { for (k = 0; k < 3; k++) { var fq = ((i / n) * 2 + k / 3) % 1; puff(x, ho[0] + H * (0.06 + fq * 0.2), ho[1] + H * (0.04 + fq * 0.06), H * (0.012 + fq * 0.022), fq > 0.5 ? '#c8f0ff' : '#e8fbff', false); } for (k = 0; k < 3; k++) { var sn2 = [cx - H * 0.25 + k * H * 0.2, cy - H * 0.05 + ((i * 2 + k * 5) % 12) * u]; px(x, sn2[0], sn2[1], '#f4f7fa'); px(x, sn2[0] - 1, sn2[1], '#c8f0ff'); px(x, sn2[0] + 1, sn2[1], '#c8f0ff'); px(x, sn2[0], sn2[1] - 1, '#c8f0ff'); px(x, sn2[0], sn2[1] + 1, '#c8f0ff'); } } // frost breath, snowflakes falling round it
      else if (skyw) for (k = 0; k < 3; k++) rc(x, cx - H * 0.3 + ((i * 3 + k * 7) % 10) * u * 1.5, cy - H * 0.3 + k * H * 0.18, H * 0.1, 1, '#f4f7fa'); // wind streaks
      else for (k = 0; k < 3; k++) px(x, cx - H * 0.2 + k * H * 0.18, cy - H * 0.1 - ((i * 2 + k * 5) % 9) * u, P.eye); // drifting motes
      if (a > 1) smear(x, sh, H * 0.44, 0.15, 1.6, 2 * u);
    },
    golem: golem,
    // brute on the heavy biped skeleton, in soft clay: bowed legs, a gut and a deep chest under a hunched back, long arms,
    // a small head thrust forward under a heavy brow, and the species' weapon (log club, stone maul, smith's hammer, spiked
    // mace, great axe; claws for yetis and Typhon) cocked overhead and brought down into the ground
    brute: function (x, P, W, H, anim, i, n) {
      var gy = H + 1, u = H / 36, f = i / n, t = f * 6.283, walk = anim === 'walk', a = atkK(anim, i), nm = P.name || '', k;
      var kind = /예티/.test(nm) ? 'yeti' : /트롤/.test(nm) ? 'troll' : /키클롭스/.test(nm) ? 'cyc' : /미노타우로스/.test(nm) ? 'mino' : /티폰/.test(nm) ? 'typhon' : 'giant';
      var deep = /딥 포레스트/.test(nm), mist = /미스트/.test(nm), moss = kind === 'troll' && !deep && !mist, smith = /대장장이/.test(nm), guard = kind === 'cyc' && !smith;
      var col = kind === 'yeti' ? '#d6dee7' : kind === 'troll' ? (mist ? '#7a8c98' : deep ? '#5a4632' : '#4f7a4a') : kind === 'cyc' ? (guard ? '#a46c52' : '#b77a5c') : kind === 'mino' ? '#5a3a2e' : kind === 'typhon' ? '#425068' : '#8d8f9c';
      var M = ramp(col), MB = ramp(S().shade(col, -0.3)), DK = ramp(S().shade(col, -0.55)), SK = kind === 'yeti' ? ramp('#56657e') : M, SB = ramp(S().shade(SK.b, -0.3)), bel = S().shade(col, kind === 'yeti' ? -0.06 : 0.2);
      var MO = ramp('#6a9a3a'), WD = ramp('#4a3626'), IR = ramp('#5a6474'), RK = ramp('#7a7c88'); G.tex[matId(MO)] = 7; G.tex[matId(WD)] = 6; G.tex[matId(RK)] = 3;
      if (deep) { G.tex[matId(M)] = 6; G.tex[matId(MB)] = 6; } // bark for skin
      var up = anim === 'atk' && a < 0 ? -a : 0, slam = a > 0 ? Math.min(1, a) : 0, over = a > 1 ? a - 1 : 0, recoil = anim === 'hurt' ? -a : 0, fur = kind === 'yeti' || kind === 'mino';
      var lw = deep ? 0.8 : mist ? 0.9 : kind === 'giant' ? 1.15 : moss ? 1.05 : 1, LL = H * (deep ? 0.37 : moss ? 0.25 : kind === 'yeti' || guard ? 0.33 : 0.3), cx = W * 0.4 + slam * H * 0.06 - recoil * 2 * u, bob = walk ? Math.abs(Math.sin(t)) * u * 1.6 : Math.sin(t) * u * 0.6;
      var hip = [cx, gy - LL - H * 0.03 + up * H * 0.03 + slam * H * 0.05 + over * H * 0.08 - bob];
      var lean = (deep ? 0.1 : mist ? 0.38 : moss ? 0.32 : kind === 'yeti' ? 0.06 : kind === 'giant' ? 0.14 : guard ? 0.03 : smith ? 0.18 : kind === 'mino' ? 0.1 : 0.24) + slam * 0.3 - up * 0.28 - recoil * 0.3, lc = Math.cos(lean), ls = Math.sin(lean);
      function T(dx, dy) { return [hip[0] + dx * lc - dy * ls, hip[1] + dx * ls + dy * lc]; }
      function leg(ph, far) {
        var MM = far ? MB : M, hp = far ? [hip[0] - H * 0.06, hip[1] - u] : [hip[0] + H * 0.05, hip[1]], ft;
        if (walk) ft = step(f + ph, hp[0] + H * 0.03, H * 0.22, H * 0.08, gy);
        else ft = [hp[0] + (far ? -H * 0.08 : H * 0.07) + slam * (far ? -H * 0.07 : H * 0.05) - recoil * H * 0.03, gy, 0];
        var an = [ft[0] - H * 0.01, ft[1] - H * 0.05], kn = ik(hp, an, LL * 0.56, LL * 0.5, -1);
        tube(x, hp, kn, H * 0.19 * lw, H * 0.12 * lw, MM); tube(x, kn, an, H * 0.125 * lw, H * 0.09 * lw, MM);
        if (kind === 'mino') poly(x, [an[0] - H * 0.045, an[1] - u, an[0] + H * 0.05, an[1] - u, an[0] + H * 0.065, gy + 0.5, an[0] - H * 0.055, gy + 0.5], far ? '#0d1018' : '#263042'); // hoof
        else if (deep) for (var r = 0; r < 3; r++) tube(x, an, [an[0] + H * (-0.05 + r * 0.06), gy], H * 0.04, 1.5, MM); // root toes
        else blob(x, ft[0] + H * 0.035, gy - H * 0.032, H * 0.085, H * 0.038, far ? SB : SK);
        if (fur && H > 30) tuft(x, kn[0] - H * 0.03, kn[1] + H * 0.03, H * 0.08, 2.2, H * 0.05, MM); // shaggy knee
        if (!far && kind === 'giant') hewn(x, [kn[0] + H * 0.02, kn[1]], H * 0.06, H * 0.05, 0.3, RK, 11, CUT.rough); // a slab grown over the knee
        if (!far && guard) box(x, [kn[0] + H * 0.02, kn[1]], H * 0.05, H * 0.045, 0.2, IR, 0); // a knee guard
      }
      var ua = H * (deep || mist || moss ? 0.26 : 0.23), fa = H * (deep || mist || moss ? 0.25 : 0.22), R0 = ua + fa;
      var WP = kind === 'troll' ? (deep ? 'root' : mist ? 'lantern' : 'club') : kind === 'giant' ? 'maul' : kind === 'cyc' ? (smith ? 'hammer' : 'spear') : kind === 'mino' ? 'axe' : null;
      // the weapon rests on the shoulder (hand at the chest, haft up and back), is cocked behind the head, then comes down; the mist troll holds its lantern out in front
      var th0 = guard ? 0.55 : moss ? 1.45 : WP ? 1.0 : 1.35, wa0 = WP === 'lantern' ? -1.2 : WP === 'spear' ? -1.45 : moss ? 1.2 : WP ? -2.3 : 1.1, th = guard && (up || slam) ? th0 + up * (2.7 - th0) + slam * (0.15 - th0) : up ? th0 - up * (th0 + 1.9) : slam ? th0 - slam * (th0 - 0.75) : recoil ? th0 + recoil * 0.6 : th0 + (walk ? Math.sin(t + Math.PI) * (WP ? 0.12 : 0.35) : Math.sin(t) * 0.04);
      var wa = guard && (up || slam) ? wa0 + (up + slam) * (0.05 - wa0) : up ? wa0 + up * (-3.6 - wa0) : slam ? wa0 + slam * (3.3 - (wa0 + 2.3)) : wa0 - recoil * 0.4 + (walk ? Math.sin(t) * 0.06 : 0), TIP = null, WL = H * (WP === 'axe' ? 0.55 : WP === 'root' ? 0.52 : WP === 'lantern' ? 0.62 : WP === 'spear' ? 0.8 : 0.45);
      function weapon(hd) { // held through the fist: the fist is drawn over the haft
        if (slam && !guard) wa = wa0 + slam * (Math.asin(Math.max(-1, Math.min(1, (gy - H * 0.05 - hd[1]) / WL))) - wa0); // the head lands on the ground, not under it
        var dx = Math.cos(wa), dy = Math.sin(wa), nx = -dy, ny = dx, b0 = [hd[0] - dx * H * 0.07, hd[1] - dy * H * 0.07], tip = [hd[0] + dx * WL, hd[1] + dy * WL], hc = mix(hd, tip, 0.88);
        if (WP === 'club') {
          tube(x, b0, tip, H * 0.06, H * 0.13, ramp('#624034'));
          for (k = 0; k < 3; k++) { var sp2 = mix(hd, tip, 0.62 + k * 0.14), sg = k % 2 ? 1 : -1; poly(x, [sp2[0] + nx * sg * H * 0.04, sp2[1] + ny * sg * H * 0.04, sp2[0] + nx * sg * H * 0.1 + dx * u, sp2[1] + ny * sg * H * 0.1 + dy * u, sp2[0] + nx * sg * H * 0.04 + dx * 2.5 * u, sp2[1] + ny * sg * H * 0.04 + dy * 2.5 * u], '#8d9bb0'); } // iron spikes
          var mc = mix(hd, tip, 0.75); blob(x, mc[0] - nx * H * 0.04, mc[1] - ny * H * 0.04, H * 0.04, H * 0.03, MO, null, 0); // moss on the club
        } else if (WP === 'root') { // an uprooted sapling: a twisting trunk, roots still clotted with earth at the striking end
          tube(x, b0, tip, H * 0.06, H * 0.14, WD);
          for (k = 0; k < 4; k++) { var ra = wa + (k - 1.5) * 0.6, r1 = [tip[0] + Math.cos(ra) * H * 0.08, tip[1] + Math.sin(ra) * H * 0.08], r2 = [r1[0] + Math.cos(ra + 0.7) * H * 0.05, r1[1] + Math.sin(ra + 0.7) * H * 0.05]; tube(x, tip, r1, H * 0.035, H * 0.022, WD); tube(x, r1, r2, H * 0.022, 1, WD); }
          blob(x, tip[0], tip[1], H * 0.06, H * 0.05, ramp('#4a3a2e'), null, 0); var lf = mix(hd, tip, 0.35); blob(x, lf[0] + nx * H * 0.05, lf[1] + ny * H * 0.05, H * 0.05, H * 0.04, MO, null, 0); // earth, a last tuft of leaves
        } else if (WP === 'lantern') { // a crooked staff with a lantern swinging from the crook
          tube(x, b0, tip, H * 0.03, H * 0.024, ramp('#4a3a2a'));
          var ck = [tip[0] + nx * H * 0.06 - dx * H * 0.02, tip[1] + ny * H * 0.06 - dy * H * 0.02]; tube(x, tip, ck, H * 0.024, H * 0.02, ramp('#4a3a2a'));
          var sw2 = Math.sin(t * 2 + 0.5) * 0.25 - slam * 0.6, lp = [ck[0] + Math.sin(sw2) * H * 0.06, ck[1] + Math.cos(sw2) * H * 0.06]; gline(x, ck, lp, '#2a2420');
          box(x, [lp[0], lp[1] + H * 0.04], H * 0.032, H * 0.042, sw2, ramp('#3a3430'), 0);
          rc(x, lp[0] - u * 1.2, lp[1] + H * 0.022, u * 2.4, H * 0.036, '#ffd36b'); px(x, lp[0], lp[1] + H * 0.035, '#fff6c8');
          for (k = 0; k < 8; k++) { var ga = k / 8 * 6.283 + t; if ((k + i) % 2) px(x, lp[0] + Math.cos(ga) * H * 0.075, lp[1] + H * 0.04 + Math.sin(ga) * H * 0.075, '#ffe9a0'); } // its glow
          tip = [lp[0], lp[1] + H * 0.08];
        } else if (WP === 'spear') { // a long spear, butt well below the fist, a leaf blade and a red tassel
          var bt = [hd[0] - dx * WL * 0.35, hd[1] - dy * WL * 0.35], bl = mix(hd, tip, 0.84), bw = mix(hd, tip, 0.9);
          tube(x, bt, bl, H * 0.038, H * 0.034, ramp('#5a3a2a'));
          poly(x, [bl[0], bl[1], bw[0] + nx * H * 0.04, bw[1] + ny * H * 0.04, tip[0], tip[1], bw[0] - nx * H * 0.04, bw[1] - ny * H * 0.04], '#c8d2dc');
          var ts = mix(hd, tip, 0.82); tube(x, ts, [ts[0] + H * 0.02, ts[1] + H * 0.07 + Math.sin(t * 2) * u], H * 0.04, H * 0.02, ramp('#a8323a'));
        } else {
          tube(x, b0, tip, H * 0.035, H * 0.035, ramp('#4a302a')); // haft
          if (WP === 'axe') [1, -1].forEach(function (sg) { poly(x, [hc[0] + nx * sg * H * 0.02 - dx * H * 0.1, hc[1] + ny * sg * H * 0.02 - dy * H * 0.1, hc[0] + nx * sg * H * 0.19 - dx * H * 0.15, hc[1] + ny * sg * H * 0.19 - dy * H * 0.15, hc[0] + nx * sg * H * 0.23, hc[1] + ny * sg * H * 0.23, hc[0] + nx * sg * H * 0.19 + dx * H * 0.15, hc[1] + ny * sg * H * 0.19 + dy * H * 0.15, hc[0] + nx * sg * H * 0.02 + dx * H * 0.1, hc[1] + ny * sg * H * 0.02 + dy * H * 0.1], sg > 0 ? '#b0bccb' : '#8d9bb0'); });
          else if (WP === 'maul') hewn(x, hc, H * 0.13, H * 0.085, wa + 1.571, RK, 5, CUT.rough); // a raw boulder lashed to the haft
          else { box(x, hc, H * 0.11, H * 0.065, wa + 1.571, ramp('#425068')); if (slam > 0.5) for (k = 0; k < 5; k++) px(x, tip[0] + Math.cos(k * 1.3) * H * 0.08, tip[1] - Math.abs(Math.sin(k * 1.3)) * H * 0.08, k % 2 ? '#ffd36b' : '#ff8a3d'); } // the smith's hammer, sparks off the blow
        }
        TIP = tip;
      }
      var AR = [];
      function arm(far) {
        var MM = far ? MB : M, sh = far ? T(-H * 0.1, -H * 0.38) : T(H * 0.13, -H * 0.35);
        var ta = far ? (guard ? (up ? 0.8 - up * 0.3 : 0.8 + slam * 0.3 + recoil * 0.4) : smith ? 1.25 + Math.sin(t) * 0.05 : up ? 1.35 - up * 1.9 : slam ? 1.35 + slam * 0.7 : recoil ? 1.9 : 1.35 + (walk ? Math.sin(t) * 0.35 : 0)) : th;
        var rr = R0 * (!far && guard ? 0.85 + up * 0.05 + slam * 0.12 : far && guard ? 0.8 : far && smith ? 0.9 : !far && moss && !up && !slam ? 0.95 : far || !WP ? (slam ? 0.97 : 0.84) : up ? 0.6 + up * 0.32 : slam ? 0.6 + slam * 0.37 : 0.6);
        var hd = [sh[0] + Math.cos(ta) * rr, Math.min(gy - H * 0.06, sh[1] + Math.sin(ta) * rr)], el = ik(sh, hd, ua, fa, 1);
        if (!far) Z(1);
        blob(x, sh[0], sh[1], H * 0.11 * lw, H * 0.1 * lw, MM); // deltoid
        tube(x, sh, el, H * 0.15 * lw, H * 0.12 * lw, MM); tube(x, el, hd, H * (fur ? 0.15 : 0.13) * lw, H * 0.11 * lw, MM);
        if (kind === 'giant') hewn(x, [sh[0] - H * 0.01, sh[1] - H * 0.05], H * 0.14, H * 0.1, far ? 0.25 : -0.3, far ? ramp('#5f616c') : RK, far ? 4 : 9, CUT.rough); // a slab of rock grown over each shoulder
        if (!far && guard) { box(x, [sh[0] + u, sh[1] - H * 0.01], H * 0.1, H * 0.06, -0.35, IR, 0); px(x, sh[0] + u * 2, sh[1] - H * 0.04, '#d6dee7'); } // pauldron
        if (kind === 'mino') box(x, mix(el, hd, 0.55), H * 0.05, H * 0.07, Math.atan2(hd[1] - el[1], hd[0] - el[0]) + 1.571, ramp(far ? '#2a1a14' : '#3a2418'), 0); // a leather bracer
        if (kind === 'yeti') shard(x, mix(el, hd, 0.5), H * 0.07, 1.65, '#e8fbff', '#9fd8f0'); // an icicle hanging off the fur
        if (!far && WP) weapon(hd);
        blob(x, hd[0] + H * 0.02, hd[1] + H * 0.01, H * 0.075 * lw, H * 0.07 * lw, kind === 'yeti' ? (far ? SB : SK) : smith ? ramp(far ? '#2e2018' : '#3e2c22') : MM); // fist (the smith's in leather gloves)
        if (deep) for (k = 0; k < 3; k++) tube(x, [hd[0] + H * 0.05, hd[1] + (k - 1) * u * 2], [hd[0] + H * 0.11, hd[1] + (k - 1) * u * 3 + H * 0.03], H * 0.025, 1, MM); // twig fingers
        if (fur && H > 30) tuft(x, el[0], el[1] + H * 0.02, H * 0.08, 2.4, H * 0.06, MM); // elbow fur
        if (kind === 'yeti' || kind === 'typhon') for (k = 0; k < 3; k++) px(x, hd[0] + H * 0.09, hd[1] + (k - 1) * 2 * u, '#f4f7fa'); // claws
        if (!far) Z(0);
        AR[far ? 0 : 1] = { sh: sh, hd: hd };
      }
      if (kind === 'typhon') { // leathery wings folded high on its back, behind everything
        var wr = T(-H * 0.12, -H * 0.44), wsp = up ? 0.5 : slam ? -0.2 : Math.sin(t) * 0.08, WM = ramp('#2a3246');
        var wt = [wr[0] - H * 0.2, wr[1] - H * (0.42 + wsp * 0.2)], wb = [wr[0] - H * 0.42, wr[1] - H * (0.12 + wsp * 0.3)];
        poly(x, fl([wr, wt, [wt[0] - H * 0.1, wt[1] + H * 0.12], wb, [wb[0] + H * 0.1, wb[1] + H * 0.14], [wr[0] - H * 0.12, wr[1] + H * 0.12]]), '#3a2a3e');
        tube(x, wr, wt, H * 0.06, H * 0.03, WM); tube(x, wt, wb, H * 0.03, 1.5, WM); tube(x, wt, [wb[0] + H * 0.12, wb[1] + H * 0.12], H * 0.025, 1.5, WM);
      }
      if (kind === 'typhon') for (var tl = 0; tl < 2; tl++) { // two serpent tails coil out behind the hips, each ending in a snake head
        var p0 = [hip[0] - H * 0.08, hip[1] - H * 0.02], TT = ramp(tl ? '#1f7f80' : '#2aa8a8');
        for (k = 0; k < 6; k++) { var ta2 = 2.7 + tl * 0.35 + k * (tl ? -0.22 : 0.3) + Math.sin(t + k * 0.7 + tl) * 0.18, p1 = [p0[0] + Math.cos(ta2) * H * 0.085, p0[1] + Math.sin(ta2) * H * 0.085]; tube(x, p0, p1, H * (0.11 - k * 0.012), H * (0.1 - k * 0.012), TT); p0 = p1; }
        blob(x, p0[0], p0[1], H * 0.05, H * 0.04, TT); px(x, p0[0] - H * 0.03, p0[1] - u, '#ffd36b');
      }
      leg(0.5, true); arm(true);
      var gut = T(H * 0.05, -H * 0.1), ch = T(H * 0.07, -H * 0.31), hm = T(-H * 0.04, -H * 0.4), br = walk ? 1 : 1 + Math.sin(t) * 0.025;
      if (mist) { var cl0 = T(-H * 0.26, -H * 0.46), cl1 = T(H * 0.18, -H * 0.5), hem = walk ? Math.sin(t * 2) * u : Math.sin(t) * u * 0.5; poly(x, fl([cl0, cl1, T(H * 0.12, -H * 0.2), [T(H * 0.02, H * 0.02)[0] + hem, T(H * 0.02, H * 0.02)[1]], [T(-H * 0.08, -H * 0.02)[0] - hem, T(-H * 0.08, -H * 0.02)[1] + u * 2], [T(-H * 0.18, H * 0.0)[0] + hem, T(-H * 0.18, H * 0.0)[1] - u], T(-H * 0.3, -H * 0.12)]), '#3c4652'); } // a ragged cloak down its back
      blob(x, gut[0], gut[1], H * (smith ? 0.25 : 0.2) * lw, H * (smith ? 0.21 : 0.17), M, bel, 1); // gut (the smith's a barrel)
      blob(x, ch[0], ch[1], H * 0.25 * br * lw, H * 0.17 * br, M, null, 1); // chest
      blob(x, hm[0], hm[1], H * 0.16 * lw, H * 0.1, M, null, 1); // hunched back
      if (fur) for (k = 0; k < 6; k++) { var fp = T(-H * (0.22 - k * 0.06), -H * (0.42 + Math.sin(k * 1.3) * 0.04)); tuft(x, fp[0], fp[1], H * 0.08, 3.6 + k * 0.08, H * 0.06, M); } // shaggy back
      if (moss) { // a great hump of moss on its back, toadstools and grass sprouting from it
        var mh = T(-H * 0.1, -H * 0.5); blob(x, mh[0], mh[1], H * 0.24, H * 0.17, MO, null, 0); blob(x, mh[0] + H * 0.14, mh[1] + H * 0.04, H * 0.12, H * 0.1, MO, null, 0);
        for (k = 0; k < 3; k++) { var tp = [mh[0] - H * (0.12 - k * 0.11), mh[1] - H * (0.15 - Math.abs(k - 1) * 0.04)]; rc(x, tp[0] - u * 0.5, tp[1], u, H * 0.04, '#e8dcc8'); blob(x, tp[0], tp[1], H * (0.045 - k * 0.006), H * 0.026, ramp(k === 1 ? '#d8a040' : '#c84a3a'), null, 0); px(x, tp[0] - u, tp[1] - u, '#f4f7fa'); px(x, tp[0] + u, tp[1] - u * 0.5, '#f4f7fa'); }
        for (k = 0; k < 4; k++) tuft(x, mh[0] - H * (0.2 - k * 0.12), mh[1] - H * 0.1 + (k % 2) * u, H * 0.06, -1.9 + k * 0.15, H * 0.02, ramp('#86bf68')); // grass blades
      }
      if (deep) for (k = 0; k < 2; k++) { // branches growing out of its back, leaves on their tips
        var bb = T(-H * (0.1 - k * 0.14), -H * 0.46), b1 = [bb[0] - H * (0.1 - k * 0.06), bb[1] - H * 0.2], b2 = [b1[0] + H * 0.08, b1[1] - H * 0.08], b3 = [b1[0] - H * 0.08, b1[1] - H * 0.06];
        tube(x, bb, b1, H * 0.05, H * 0.03, WD); tube(x, b1, b2, H * 0.03, 1.5, WD); tube(x, b1, b3, H * 0.025, 1.5, WD);
        blob(x, b2[0], b2[1], H * 0.06, H * 0.045, MO, null, 0); blob(x, b3[0], b3[1], H * 0.05, H * 0.04, MO, null, 0);
      }
      if (kind === 'giant') for (k = 0; k < 3; k++) { var sp = T(-H * (0.2 - k * 0.12), -H * (0.46 + (k % 2) * 0.02)); hewn(x, sp, H * 0.07, H * 0.05, -0.2 + k * 0.25, RK, 3 + k * 4, CUT.rough); } // slabs of rock on its back
      if (guard) { var bp = T(H * 0.1, -H * 0.3); blob(x, bp[0], bp[1], H * 0.2, H * 0.15, IR, null, 0); for (k = 0; k < 3; k++) px(x, bp[0] - H * 0.12 + k * H * 0.1, bp[1] - H * 0.1, '#d6dee7'); } // breastplate
      if (kind === 'mino') { var s0 = T(H * 0.16, -H * 0.4), s1 = T(-H * 0.12, -H * 0.06); tube(x, s0, s1, H * 0.05, H * 0.05, ramp('#3a2418')); for (k = 1; k < 4; k++) { var sq = mix(s0, s1, k / 4); px(x, sq[0], sq[1], '#d6dee7'); } } // a studded harness across the chest
      if (kind === 'typhon') for (k = 0; k < 2; k++) { // snakes rising from its shoulders
        var sb = T(-H * (0.06 + k * 0.1), -H * 0.46), shd = [sb[0] + H * (0.08 - k * 0.06) + Math.sin(t + k * 2) * u, sb[1] - H * (0.24 - k * 0.04)], snk = bez(sb, [sb[0] - H * 0.06, sb[1] - H * 0.1], [shd[0] - H * 0.1, shd[1] + H * 0.04], shd, 5), ST = ramp(k ? '#1f7f80' : '#2aa8a8');
        for (var j = 0; j < 5; j++) tube(x, snk[j], snk[j + 1], H * (0.07 - j * 0.006), H * (0.065 - j * 0.006), ST);
        shead(x, shd, -0.1 - up * 0.3 + slam * 0.3, H * 0.045, slam > 0.3 ? 0.8 : up > 0.6 ? 0.4 : 0, ST, P, i + k, false);
      }
      leg(0, false);
      if (kind === 'troll' || kind === 'giant' || kind === 'cyc' || kind === 'mino') { // belt and loincloth (a leather apron on the smith)
        var CL = kind === 'cyc' ? (guard ? '#5a1e24' : '#3e2c22') : kind === 'mino' ? '#561424' : kind === 'giant' ? '#56657e' : deep ? '#3a4a2a' : '#4a302a', l0 = T(H * 0.04, -H * 0.03), l1 = T(H * 0.2, -H * 0.02), sw = walk ? Math.sin(t) * u : 0;
        if (deep) for (k = 0; k < 4; k++) { var lv = T(H * (0.02 + k * 0.05), -H * 0.02); blob(x, lv[0] + sw, lv[1] + H * 0.07, H * 0.035, H * 0.06, MO, null, 0); } // a skirt of leaves
        else poly(x, [l0[0], l0[1], l1[0], l1[1], l1[0] - H * 0.01 + sw, l1[1] + H * 0.16, l0[0] + H * 0.03 + sw, l0[1] + H * 0.15], CL);
        if (smith) { var a0 = T(H * 0.1, -H * 0.36), a1 = T(H * 0.27, -H * 0.3), nk = T(H * 0.2, -H * 0.46); poly(x, [a0[0], a0[1], a1[0], a1[1], l1[0] + H * 0.04, l1[1] + H * 0.2, l0[0] + H * 0.05, l0[1] + H * 0.2], '#3e2c22'); gline(x, a0, nk, '#2a1e18'); gline(x, a1, nk, '#2a1e18'); for (k = 0; k < 4; k++) px(x, a0[0] + H * (0.04 + k * 0.045), a0[1] + H * (0.12 + (k % 2) * 0.08), k % 2 ? '#1e1610' : '#6a4a36'); } // the leather apron, strapped at the neck, scorched
        if (!deep) { tube(x, T(-H * 0.19, -H * 0.04), T(H * 0.23, -H * 0.03), H * 0.055, H * 0.055, ramp('#352322')); var bu = T(H * 0.16, -H * 0.035); rc(x, bu[0] - u, bu[1] - u, 2 * u, 2 * u, guard ? '#d6dee7' : '#ffb24a'); }
      }
      var hd = kind === 'giant' ? T(H * 0.25, -H * 0.36 + recoil * H * 0.03) : T(H * 0.3, -H * 0.42 + recoil * H * 0.03), hr = H * (kind === 'giant' ? 0.085 : 0.095), op = slam > 0.5 ? 1 : recoil > 0.3 ? 0.7 : up > 0.8 ? 0.35 : 0;
      if (kind === 'mino') { // bull head: long muzzle, nose ring, sideways ears, horns sweeping forward
        tube(x, [hd[0] - hr * 0.5, hd[1] - hr * 0.55], [hd[0] - hr * 1.25, hd[1] - hr * 1.05], hr * 0.55, hr * 0.3, ramp('#a89c88')); // far horn
        blob(x, hd[0], hd[1], hr, hr * 0.92, M, null, 1);
        var m0 = [hd[0] + hr * 0.4, hd[1] + hr * 0.1], m1 = [hd[0] + hr * 1.3, hd[1] + hr * 0.6];
        if (op) poly(x, [m0[0], m0[1] + hr * 0.5, m1[0] + hr * 0.1, m1[1] + hr * 0.25, m1[0] - hr * 0.3, m1[1] + hr * (0.4 + op * 0.5)], '#2e0b14');
        tube(x, m0, m1, hr * 1.15, hr * 0.85, M); rc(x, m1[0] - u, m1[1] - u, 2 * u, Math.max(1, u), '#0d1018'); rc(x, m1[0] - u * 0.5, m1[1] + u * 0.8, 2 * u, Math.max(1, u), '#ffd36b'); // nostril, ring
        poly(x, [hd[0] - hr * 0.3, hd[1] - hr * 0.35, hd[0] - hr * 1.15, hd[1] - hr * 0.3, hd[0] - hr * 0.4, hd[1] + hr * 0.05], M.sd); // ear
        for (k = 0; k < 3; k++) tuft(x, hd[0] - hr * (0.2 - k * 0.2), hd[1] - hr * 0.8, hr * 0.6, -1.9 - k * 0.3, hr * 0.35, DK); // a shock of mane between the horns
        var hc2 = ramp('#e8dcc8'); tube(x, [hd[0] - hr * 0.05, hd[1] - hr * 0.65], [hd[0] + hr * 0.65, hd[1] - hr * 1.4], hr * 0.6, hr * 0.34, hc2); tube(x, [hd[0] + hr * 0.65, hd[1] - hr * 1.4], [hd[0] + hr * 1.2, hd[1] - hr * 1.5], hr * 0.34, 1, hc2);
      } else {
        var jw0 = [hd[0] - hr * 0.2, hd[1] + hr * 0.5], jw1 = [hd[0] + hr * 0.8, hd[1] + hr * (0.75 + op * 0.5)];
        if (mist) poly(x, fl([[hd[0] + hr * 0.5, hd[1] - hr * 1.2], [hd[0] - hr * 1.3, hd[1] - hr * 0.9], [hd[0] - hr * 1.5, hd[1] + hr * 0.9], [hd[0] + hr * 0.2, hd[1] + hr * 0.9]]), '#3c4652'); // the hood, behind the face
        if (kind === 'typhon') for (k = 0; k < 3; k++) poly(x, [hd[0] - hr * 0.3, hd[1] - hr * (0.3 - k * 0.3), hd[0] - hr * 1.3, hd[1] - hr * (0.9 - k * 0.5), hd[0] - hr * 0.5, hd[1] + hr * (0.1 + k * 0.3)], k % 2 ? '#2aa8a8' : '#1f7f80'); // frills
        if (op) poly(x, [hd[0] + hr * 0.1, hd[1] + hr * 0.35, hd[0] + hr * 1.05, hd[1] + hr * 0.3, jw1[0] + hr * 0.1, jw1[1] - hr * 0.15, hd[0] + hr * 0.1, hd[1] + hr * 0.75], '#2e0b14'); // mouth
        tube(x, jw0, jw1, hr * 1.0, hr * (kind === 'troll' ? 0.85 : 0.7), SK); // jaw (a troll's underbite juts)
        blob(x, hd[0], hd[1], hr, hr * 0.92, M, null, 1); // skull
        if (kind === 'yeti') blob(x, hd[0] + hr * 0.42, hd[1] + hr * 0.12, hr * 0.6, hr * 0.62, SK); // bare face in the fur
        if (kind === 'typhon') tube(x, [hd[0] + hr * 0.3, hd[1]], [hd[0] + hr * 1.3, hd[1] + hr * 0.25], hr * 0.9, hr * 0.55, M); // reptile snout
        tube(x, [hd[0] - hr * 0.1, hd[1] - hr * 0.45], [hd[0] + hr * 0.95, hd[1] - hr * 0.32], hr * 0.6, hr * 0.48, M); // brow ridge
        if (kind === 'troll') { tube(x, [hd[0] + hr * 0.75, hd[1] - hr * 0.15], [hd[0] + hr * (mist ? 1.6 : 1.35), hd[1] + hr * (mist ? 0.55 : 0.4)], hr * 0.45, hr * 0.3, M); // long drooping nose
          if (!mist) poly(x, [hd[0] - hr * 0.35, hd[1] - hr * 0.1, hd[0] - hr * 0.05, hd[1] - hr * 0.4, hd[0] - hr * 1.3, hd[1] - hr * 0.6], M.sd); // ear swept back
          if (moss) for (k = 0; k < 4; k++) tuft(x, hd[0] - hr * (0.4 - k * 0.25), hd[1] - hr * 0.75, hr * 0.7, -2.5 - k * 0.15, hr * 0.35, MO); // moss for hair
          if (deep) for (k = 0; k < 2; k++) { var ab = [hd[0] - hr * (0.2 + k * 0.4), hd[1] - hr * 0.8], at2 = [ab[0] - hr * (0.4 + k * 0.3), ab[1] - hr * 1.1]; tube(x, ab, at2, hr * 0.3, 1.5, WD); tube(x, mix(ab, at2, 0.55), [at2[0] + hr * 0.5, at2[1] - hr * 0.1], hr * 0.2, 1, WD); } // antlers of twig
          if (!mist) poly(x, [jw1[0] - hr * 0.35, jw1[1] - hr * 0.1, jw1[0] - hr * 0.1, jw1[1] - hr * 0.1, jw1[0] - hr * 0.25, jw1[1] - hr * 0.75], '#f2cfa8'); } // tusk
        else if (kind === 'giant' || kind === 'cyc') { blob(x, hd[0] + hr * 0.95, hd[1] + hr * 0.05, hr * 0.28, hr * 0.26, M); blob(x, hd[0] - hr * 0.55, hd[1] + hr * 0.05, hr * 0.22, hr * 0.28, M); // nose, ear
          if (kind === 'giant') { for (k = 0; k < 4; k++) tuft(x, jw0[0] + hr * (0.2 + k * 0.25), jw1[1] + hr * 0.1, hr * (0.9 - k * 0.1), 1.75 - k * 0.12, hr * 0.45, RK); hewn(x, [hd[0] - hr * 0.2, hd[1] - hr * 0.8], hr * 0.6, hr * 0.35, -0.2, RK, 13, CUT.rough); } // a beard and crown of rubble
          if (smith) for (k = 0; k < 5; k++) tuft(x, jw0[0] + hr * (0.1 + k * 0.22), jw1[1] + hr * 0.05, hr * (1.0 - Math.abs(k - 2) * 0.12), 1.7 - k * 0.1, hr * 0.5, ramp('#2a2024')); // a bushy black beard
          if (guard) { tube(x, [hd[0] + hr * 0.2, hd[1] - hr * 0.75], [hd[0] + hr * 0.35, hd[1] - hr * 1.45], hr * 0.4, 1, ramp('#d8ae88')); blob(x, hd[0], hd[1] - hr * 0.3, hr * 1.05, hr * 0.75, IR, null, 0, 0.35); tube(x, [hd[0] + hr * 0.75, hd[1] - hr * 0.3], [hd[0] + hr * 0.9, hd[1] + hr * 0.25], hr * 0.3, hr * 0.25, IR); poly(x, [hd[0] - hr * 0.6, hd[1] - hr * 0.95, hd[0] + hr * 0.2, hd[1] - hr * 1.0, hd[0] - hr * 0.9, hd[1] - hr * 1.5], '#a8323a'); } } // a helmet with a nose guard and a red crest, the horn through it
        else if (kind === 'yeti') { for (k = 0; k < 5; k++) tuft(x, hd[0] - hr * (0.5 - k * 0.25), hd[1] - hr * 0.7, hr * 0.7, -2.2 - k * 0.2, hr * 0.4, M); var hn = ramp('#e8dcc8'); tube(x, [hd[0] - hr * 0.1, hd[1] - hr * 0.7], [hd[0] - hr * 0.6, hd[1] - hr * 1.3], hr * 0.35, hr * 0.2, hn); tube(x, [hd[0] - hr * 0.6, hd[1] - hr * 1.3], [hd[0] - hr * 0.3, hd[1] - hr * 1.6], hr * 0.2, 1, hn); } // fur crest, a curled horn
        if (op) for (k = 0; k < 3; k++) { px(x, hd[0] + hr * (0.45 + k * 0.22), hd[1] + hr * 0.4, '#f4f7fa'); px(x, jw1[0] - hr * (0.2 + k * 0.22), jw1[1] - hr * 0.35, '#d6dee7'); } // teeth
      }
      var ex = hd[0] + hr * 0.5, ey = hd[1] - hr * 0.12;
      if (kind === 'cyc') { if (smith) { var gr = Math.max(3, hr * 0.5); gline(x, [ex - gr, ey], [hd[0] - hr * 0.9, ey - hr * 0.2], '#3a2a22'); for (k = 0; k < 12; k++) { var ga2 = k / 12 * 6.283; px(x, ex + Math.cos(ga2) * gr, ey + Math.sin(ga2) * gr, '#c8a040'); } } // a single goggle lens on a strap
        if (BLINK) rc(x, ex - hr * 0.3, ey, hr * 0.6, 1, '#141a26'); else { rc(x, ex - hr * 0.3, ey - hr * 0.22, hr * 0.62, hr * 0.44, smith ? '#bfe8ff' : '#f4f7fa'); rc(x, ex, ey - hr * 0.12, Math.max(2, hr * 0.24), Math.max(2, hr * 0.26), P.eye); px(x, ex + 1, ey - hr * 0.08, '#06070d'); if (smith) px(x, ex - hr * 0.2, ey - hr * 0.2, '#ffffff'); } }
      else if (mist) { if (!BLINK) { rc(x, ex - u, ey - u, 3 * u, 3 * u, '#cfeff4'); rc(x, ex, ey - u * 0.3, u * 1.5, u * 1.5, '#141a26'); } else rc(x, ex - u, ey, 3 * u, 1, '#141a26'); poly(x, fl([[hd[0] + hr * 0.75, hd[1] - hr * 0.95], [hd[0] - hr * 1.1, hd[1] - hr * 1.2], [hd[0] - hr * 0.6, hd[1] - hr * 0.5], [hd[0] + hr * 0.3, hd[1] - hr * 0.6]]), '#4a5462'); } // big pale eyes under the hood's rim
      else if (kind !== 'mino') eye(x, ex, ey, deep ? '#ffd36b' : P.eye, true);
      else eye(x, hd[0] + hr * 0.3, hd[1] - hr * 0.2, P.eye, true);
      if (kind === 'yeti' && !op && i % 4 < 2) for (k = 0; k < 3; k++) px(x, jw1[0] + hr * (0.4 + k * 0.3), jw1[1] - hr * (0.3 + k * 0.2), k % 2 ? '#e8fbff' : '#bfe8f8'); // frosty breath
      if (smith) { var th2 = AR[0].hd, tg = [th2[0] + H * 0.17, th2[1] + H * 0.04]; tube(x, th2, tg, 2, 1.5, ramp('#3a3430')); tube(x, [th2[0], th2[1] + 2], [tg[0], tg[1] + 2], 2, 1.5, ramp('#2a2420')); blob(x, th2[0] + H * 0.02, th2[1] + H * 0.01, H * 0.07, H * 0.065, ramp('#2e2018')); rc(x, tg[0] - u, tg[1] - u * 1.5, H * 0.07, H * 0.04, '#ff8a3d'); rc(x, tg[0], tg[1] - u, H * 0.035, H * 0.018, '#fff0a8'); if (i % 3 === 0) px(x, tg[0] + H * 0.05, tg[1] - H * 0.05, '#ffd36b'); } // tongs held out with a glowing ingot
      if (guard) { var sc = [AR[0].hd[0] + H * 0.09, AR[0].hd[1] + H * 0.02], sR = H * 0.16; blob(x, sc[0], sc[1], sR * 0.62, sR, ramp('#8a2a30'), null, 0); // a big round shield seen edge-on, red-painted
        for (k = 0; k < 20; k++) { var sa = k / 20 * 6.283; px(x, sc[0] + Math.cos(sa) * sR * 0.6, sc[1] + Math.sin(sa) * sR * 0.97, k % 4 ? '#8d9bb0' : '#d6dee7'); } // iron rim and rivets
        for (k = 0; k < 10; k++) { var sa3 = k / 10 * 6.283; px(x, sc[0] + Math.cos(sa3) * sR * 0.3, sc[1] + Math.sin(sa3) * sR * 0.5, '#e8dcc8'); } blob(x, sc[0] + u, sc[1], sR * 0.16, sR * 0.2, IR, null, 0); px(x, sc[0] + u * 0.5, sc[1] - u, '#f4f7fa'); } // a painted ring and the boss
      arm(false);
      if (mist) for (k = 0; k < 3; k++) { var fx = cx - H * 0.3 + k * H * 0.25 + ((f * H * 0.3 + k * 17) % (H * 0.2)), fy = gy - H * (0.04 + (k % 2) * 0.05); fpoly(x, [fx - H * 0.12, fy, fx - H * 0.05, fy - H * 0.05, fx + H * 0.06, fy - H * 0.04, fx + H * 0.12, fy + H * 0.01, fx, fy + H * 0.03], ['#8a98a6', '#a8b4c0', '#c8d2dc']); } // mist curling round its feet
      if (a > 1 && guard) speed(x, TIP[0] - H * 0.15, TIP[1], H * 0.22, 3 * u);
      else if (a > 1) { var hit = TIP || AR[1].hd, A1 = AR[1], rr2 = Math.sqrt((hit[0] - A1.sh[0]) * (hit[0] - A1.sh[0]) + (hit[1] - A1.sh[1]) * (hit[1] - A1.sh[1])); dust(x, hit[0], gy - 1, 8, u, M.dk); smear(x, A1.sh, rr2, Math.atan2(hit[1] - A1.sh[1], hit[0] - A1.sh[0]), 1.5, 3 * u); }
    }
  };
  // treasure mimic seen from the end: a banded chest whose domed lid is its upper jaw, hinged at the back, teeth on both
  // rims, an eye glowing in the dark inside, a long tongue and coins; it scuttles on clawed legs, gapes as it crouches
  // trembling, lunges with the tongue out, and snaps shut on the next frame
  DRAW.chest = function (x, P, W, H, anim, i, n) {
    var gy = H + 1, u = H / 30, f = i / n, t = f * 6.283, a = atkK(anim, i), walk = anim === 'walk', k, q;
    var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? Math.min(1, -a) : 0;
    var WD = ramp('#7d5442'), GO = ramp('#ffb24a'), TG = ramp('#c4323a'), LG = ramp('#4a302a'), LF = ramp('#352322');
    G.tex[matId(WD)] = 6;
    var bw = H * 0.66, bh = H * 0.36, lh = H * 0.24, legH = H * 0.2, hop = walk ? Math.abs(Math.sin(t)) * 3 * u : 0;
    var cx = W * 0.4 + (a > 1 ? H * 0.22 : hit * H * 0.14) - recoil * H * 0.08 + (up > 0 ? (i % 2 ? u : -u) * up : 0), by1 = gy - legH - hop + up * 4 * u - (a > 1 ? H * 0.1 : 0);
    var by0 = by1 - bh, hg = [cx - bw / 2, by0], th = up > 0 ? 0.15 + up * 0.9 : a > 1 ? 1.05 : hit > 0 ? 0.1 * (1 - hit) : recoil > 0 ? 0.4 * recoil : walk ? 0.12 + Math.abs(Math.sin(t * 2)) * 0.12 : 0.08 + Math.sin(t) * 0.05;
    var co = Math.cos(th), sn = Math.sin(th);
    function L(lx, ly) { return [hg[0] + lx * co + ly * sn, hg[1] - lx * sn + ly * co]; } // lid space to screen: hinge at the origin, rim along +x
    function leg(k2, near) { // a crab's leg from under the box, knee high, three claws
      var hip = [cx + (k2 ? 0.28 : -0.28) * bw + (near ? 0 : -H * 0.05), by1 - 2 * u], st = step(f * (walk ? 2 : 0) + (k2 ? 0.5 : 0) + (near ? 0 : 0.25), hip[0] + (k2 ? 1 : -1) * H * 0.08, walk ? H * 0.12 : 0, H * 0.06, gy);
      var ft = [st[0] + (a > 1 ? H * 0.05 : 0), Math.min(gy, st[1])], kn = ik(hip, ft, H * 0.14, H * 0.15, k2 ? -1 : 1), M2 = near ? LG : LF;
      tube(x, hip, kn, H * 0.085, H * 0.065, M2); tube(x, kn, ft, H * 0.065, H * 0.035, M2);
      for (var c = -1; c <= 1; c++) tube(x, ft, [ft[0] + (k2 ? 1 : -1) * H * (0.03 + c * 0.015) + c * u, ft[1] + (c < 1 ? 0 : -u)], 1.5, 1, ramp(near ? '#d6dee7' : '#8d9bb0'));
    }
    leg(0, false); leg(1, false);
    box(x, [cx, by1 - bh / 2], bw / 2, bh / 2, 0, WD, 0); // the chest, planks with grain
    rc(x, cx - bw / 2 + 2 * u, by1 - bh * 0.45, bw - 4 * u, 1, '#4a302a'); // a plank seam
    Z(1); for (k = -1; k <= 1; k += 2) box(x, [cx + k * (bw / 2 - 1.5 * u), by1 - bh / 2], 1.6 * u, bh / 2, 0, GO, 0); Z(0); // gold corner bands
    for (k = -1; k <= 1; k += 2) for (q = 0; q < 3; q++) px(x, cx + k * (bw / 2 - 1.5 * u), by0 + bh * (0.2 + q * 0.3), '#fff0a8'); // rivets
    var LF0 = L(bw, 0), RF = [cx + bw / 2, by0];
    if (th > 0.05) { // the mouth: dark inside, gold glinting at the back, a glowing eye
      fpoly(x, [hg[0] + u, hg[1], RF[0], RF[1], LF0[0], LF0[1]], ['#561424', '#2e0b14', '#160f12']);
      if (th > 0.3) for (k = 0; k < 4; k++) rc(x, hg[0] + bw * (0.15 + k * 0.12), by0 - 1 - (k % 2), 2, 1, k % 2 ? '#ffb24a' : '#ffd36b');
      var em = mix(hg, mix(RF, LF0, 0.5), 0.72), er = Math.max(1, Math.round(H * 0.035 * Math.min(1, th * 3)));
      if (BLINK && recoil < 0.3) rc(x, em[0] - er, em[1], 2 * er + 1, 1, '#ffb24a');
      else { rc(x, em[0] - er, em[1] - er, 2 * er + 1, 2 * er + 1, '#ffd36b'); rc(x, em[0], em[1] - er, 1, 2 * er + 1, '#06070d'); px(x, em[0] + er, em[1] - er, '#fff0a8'); }
    }
    // the tongue: lolling over the front rim, curled inside while it gapes, lashing out when it lunges
    var T0 = [hg[0] + bw * 0.3, by0 - 1], TP;
    if (a > 1) TP = bez(T0, [RF[0], by0 - H * 0.08], [RF[0] + H * 0.35, by0 - H * 0.12], [RF[0] + H * 0.55, by0 - H * 0.2], 6);
    else if (up > 0) TP = bez(T0, [hg[0] + bw * 0.6, by0 - H * 0.12 * up], [hg[0] + bw * 0.8, by0 - H * 0.2 * up], [hg[0] + bw * 0.55, by0 - H * 0.16 * up + Math.sin(t * 3) * u], 6);
    else TP = th > 0.04 ? bez(T0, [RF[0] - bw * 0.2, by0 - H * 0.03], [RF[0] + H * 0.06, by0 - H * 0.02], [RF[0] + H * 0.05 + Math.sin(t) * u, by0 + bh * 0.35 + Math.sin(t + 1) * u], 6) : null;
    if (TP) for (k = 0; k < 6; k++) tube(x, TP[k], TP[k + 1], H * (0.075 - k * 0.006), H * (0.075 - (k + 1) * 0.006), TG, '#8a1f2e');
    var TH = Math.max(2, H * 0.055);
    if (th > 0.05) for (k = 0; k < 5; k++) { var bx = hg[0] + bw * (0.3 + k * 0.16), tz = TH * (0.7 + k * 0.1); poly(x, [bx - tz * 0.45, by0 + 1, bx + tz * 0.45, by0 + 1, bx + tz * 0.1, by0 - tz], '#f4f7fa'); } // lower teeth
    // the lid: a domed wooden end, banded and riveted in gold, a hasp at the front
    var LP = [L(0, 0), L(bw, 0), L(bw, -lh * 0.35)];
    for (k = 1; k < 10; k++) { var ph = k / 10 * Math.PI; LP.push(L(bw / 2 + Math.cos(ph) * bw / 2, -lh * 0.35 - Math.sin(ph) * lh * 0.65)); }
    LP.push(L(0, -lh * 0.35));
    poly(x, fl(LP), '#9a6c52');
    var lg = []; for (k = 0; k <= 10; k++) { var pa = k / 10 * Math.PI; lg.push(L(bw / 2 + Math.cos(pa) * (bw / 2 - 1.5 * u), -lh * 0.35 - Math.sin(pa) * (lh * 0.65 - 1.5 * u))); }
    Z(1); for (k = 0; k < 10; k++) tube(x, lg[k], lg[k + 1], 1.6 * u, 1.6 * u, GO); Z(0); // the gold band round its dome
    for (k = 1; k < 10; k += 3) px(x, lg[k][0], lg[k][1], '#fff0a8');
    var ls = L(bw * 0.25, -lh * 0.2), le2 = L(bw * 0.75, -lh * 0.2); for (q = 0; q <= 8; q++) px(x, ls[0] + (le2[0] - ls[0]) * q / 8, ls[1] + (le2[1] - ls[1]) * q / 8, '#624034'); // a plank seam
    poly(x, fl([L(bw - 4 * u, -lh * 0.3), L(bw + u, -lh * 0.3), L(bw + u, H * 0.07), L(bw - 4 * u, H * 0.07)]), '#ffb24a'); // hasp
    var kh = L(bw - 1.5 * u, H * 0.01); rc(x, kh[0] - 0.5, kh[1], 1, Math.max(1, 2 * u), '#141a26');
    var LT = Math.min(1, th * 6 + 0.3); for (k = 0; k < 5; k++) { var tl0 = bw * (0.32 + k * 0.15), tz2 = TH * (0.7 + k * 0.1) * LT; poly(x, fl([L(tl0 - tz2 * 0.45, -1), L(tl0 + tz2 * 0.45, -1), L(tl0 + tz2 * 0.1, tz2)]), '#d6dee7'); } // upper teeth
    if (th < 0.15) for (k = 0; k < 5; k++) { var bx2 = hg[0] + bw * (0.3 + k * 0.16), tz3 = TH * (0.5 + k * 0.08); poly(x, [bx2 - tz3 * 0.45, by0 + 1, bx2 + tz3 * 0.45, by0 + 1, bx2 + tz3 * 0.1, by0 - tz3], '#d6dee7'); } // shut, its fangs lock over the seam
    if (th > 0.4) for (k = 0; k < 2; k++) { var dr = L(bw * (0.5 + k * 0.25), TH); rc(x, dr[0], dr[1], 1, (2 + ((i + k) % 3)) * u, '#bff8ff'); } // drool
    leg(0, true); leg(1, true);
    for (k = 0; k < 3; k++) { var gx = cx - bw * 0.7 + k * bw * 0.65 + (k === 2 ? H * 0.1 : 0); rc(x, gx, gy - 1, 3 * u, Math.max(1, u), '#ffb24a'); px(x, gx + u, gy - 1, '#fff0a8'); } // coins on the floor
    if (a > 1 || recoil > 0.6) for (k = 0; k < 5; k++) { var cp = mix(RF, LF0, 0.5), ca = -2.4 + k * 0.45; rc(x, cp[0] + Math.cos(ca) * H * (0.15 + k * 0.03), cp[1] + Math.sin(ca) * H * (0.12 + (k % 2) * 0.05), 2 * u, 2 * u, k % 2 ? '#ffd36b' : '#ffb24a'); } // coins flung out
    if (hit >= 1 && a <= 1) { speed(x, cx - bw * 0.6, by1 - bh * 0.5, H * 0.25, 3 * u); for (k = 0; k < 5; k++) { var sa2 = -0.9 + k * 0.45; rc(x, RF[0] + H * 0.04 + Math.cos(sa2) * H * 0.08, by0 + Math.sin(sa2) * H * 0.08, Math.max(1, u * 2), 1, '#f4f7fa'); } dust(x, cx, gy - 1, 5, u, '#9a6c52'); } // the snap
  };
  // wing from a shoulder joint, flapping with the frame phase: feathered = one filled shape with a serrated trailing edge
  // (light coverts, dark primaries); membrane = skin stretched between finger bones
  // winged beasts and gargoyles keep the old call: beat s (-1 down .. 1 raised) on the new feathered or membrane wings
  function wing(x, sh, len, s, far, P, membrane) {
    var c = P.wcol || P.col, M = ramp(far ? S().shade(c, -0.25) : c);
    if (membrane) return dwing(x, sh, len, s, M, ramp(S().shade(c, far ? -0.4 : -0.1)), [sh[0] - len * 0.1, sh[1] + len * 0.25]);
    fwing(x, sh, len, s, 0, M, ramp(S().shade(c, far ? -0.15 : 0.12)), false);
  }
  // a flat painted shape (butterfly and fairy wings): decals banded by the distance to its edge, dark rim to bright middle
  function fpoly(x, pts, C) {
    var n2 = pts.length / 2, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, k, j;
    for (k = 0; k < n2; k++) { x0 = Math.min(x0, pts[2 * k]); x1 = Math.max(x1, pts[2 * k]); y0 = Math.min(y0, pts[2 * k + 1]); y1 = Math.max(y1, pts[2 * k + 1]); }
    for (var Y = Math.floor(y0); Y <= y1; Y++) for (var X = Math.floor(x0); X <= x1; X++) {
      var cx = X + 0.5, cy = Y + 0.5, inside = false, dm = 1e9;
      for (k = 0, j = n2 - 1; k < n2; j = k++) {
        var ax = pts[2 * j], ay = pts[2 * j + 1], bx = pts[2 * k], by = pts[2 * k + 1], ex = bx - ax, ey = by - ay;
        if ((ay > cy) !== (by > cy) && cx < ax + (cy - ay) * ex / ey) inside = !inside;
        var l2 = ex * ex + ey * ey || 1e-6, tt = Math.max(0, Math.min(1, ((cx - ax) * ex + (cy - ay) * ey) / l2)), qx = ax + ex * tt - cx, qy = ay + ey * tt - cy;
        dm = Math.min(dm, qx * qx + qy * qy);
      }
      if (inside) { dm = Math.sqrt(dm); px(null, X, Y, dm < 1.3 ? C[0] : dm < 2.6 ? C[1] : C[2]); }
    }
  }
  // one flight feather from b along ang: a narrow vane rounded at the tip
  function feather(x, b, ang, ln, w, col) {
    var c = Math.cos(ang), s = Math.sin(ang), nx = -s, ny = c;
    poly(x, [b[0] + nx * w, b[1] + ny * w, b[0] + c * ln * 0.72 + nx * w * 0.85, b[1] + s * ln * 0.72 + ny * w * 0.85, b[0] + c * ln, b[1] + s * ln, b[0] + c * ln * 0.62 - nx * w * 0.6, b[1] + s * ln * 0.62 - ny * w * 0.6, b[0] - nx * w * 0.5, b[1] - ny * w * 0.5], col);
  }
  // feathered wing from the shoulder sh (span len, beat sp: -1 down .. 1 raised, fold 0..1 tucks it along the back):
  // primaries fanning from the hand (dark-tipped on hawks), secondaries along the forearm, coverts over the arm
  function fwing(x, sh, len, sp, fold, MW, ML, dark, opt) {
    var bro = opt === 'broad', pnt = opt === 'point', DC = dark === true ? MW.dk : dark; // broad: fingered eagle primaries; point: a falcon's tight blade
    var A1 = 3.9 + sp * 0.6 - fold * 0.9, A2 = 3.45 + sp * 0.65 - fold * 0.4, A3 = A2 - 0.15 + sp * 0.15, k;
    var el = [sh[0] + Math.cos(A1) * len * (0.26 - fold * 0.1), sh[1] + Math.sin(A1) * len * (0.26 - fold * 0.1)], wr = [el[0] + Math.cos(A2) * len * (0.3 - fold * 0.08), el[1] + Math.sin(A2) * len * (0.3 - fold * 0.08)], tp = [wr[0] + Math.cos(A3) * len * (0.34 - fold * 0.12), wr[1] + Math.sin(A3) * len * (0.34 - fold * 0.12)];
    for (k = 5; k >= 0; k--) { var b = mix(wr, tp, 0.2 + k * 0.16), ang = A3 - 0.2 - (5 - k) * (bro ? 0.3 : pnt ? 0.11 : 0.22) * (1 - fold * 0.6), fln = len * ((pnt ? 0.44 : 0.36) - (5 - k) * (pnt ? 0.035 : 0.02)) * (1 - fold * 0.4); feather(x, b, ang, fln, len * (bro ? 0.06 : pnt ? 0.04 : 0.05), k % 2 ? MW.b : MW.sd); if (dark) feather(x, [b[0] + Math.cos(ang) * fln * 0.62, b[1] + Math.sin(ang) * fln * 0.62], ang, fln * 0.38, len * 0.04, DC); }
    for (k = 0; k < 5; k++) feather(x, mix(sh, wr, 0.25 + k * 0.19), A2 - 1.25 - k * 0.06, len * 0.3 * (1 - fold * 0.4), len * 0.06, k % 2 ? MW.sd : MW.b); // secondaries
    var cv = function (p, d) { return [p[0] + Math.cos(A2 - 1.35) * d, p[1] + Math.sin(A2 - 1.35) * d]; };
    poly(x, fl([sh, el, wr, cv(wr, len * 0.1), cv(el, len * 0.18), cv(sh, len * 0.16)]), ML.b); // coverts
    tube(x, sh, el, len * 0.07, len * 0.05, ML); tube(x, el, wr, len * 0.05, len * 0.035, ML);
  }
  // bat: a furry body hung under membrane wings that beat fast, tall ears, a pug snout with fangs, feet trailing; it
  // folds and dives to bite. Kinds (P.kind): the giant flying fox with a long muzzle and a golden mantle, the mine bat
  // crusted with ore-veined stone, the blind cave bat (albino, a leaf nose, huge ears, eyes shut), the echo bat whose
  // great ridged ears go with rings of sound
  function bat(x, P, W, H, anim, i, n) {
    var u = H / 20, gy = H + 1, f = i / n, t = f * 6.283, walk = anim === 'walk', a = atkK(anim, i), nm = P.name || '', k;
    var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? -a : 0;
    var M = ramp(P.col), MD = ramp(S().shade(P.col, -0.25)), MW = ramp(S().shade(P.col, 0.2)), MWF = ramp(S().shade(P.col, 0.02));
    G.tex[matId(M)] = 1;
    var beat = Math.sin(t * 2), sp = up ? 0.95 : hit ? -0.7 : recoil ? 0.6 : beat * 0.9, kind = P.kind || 'pug', big = kind === 'fox' ? 1.2 : kind === 'mine' ? 0.85 : 1, ear = kind === 'blind' ? 1.4 : kind === 'echo' ? 1.6 : kind === 'fox' ? 0.7 : 1, fx = kind === 'fox' ? H * 0.05 : 0;
    var cx = W * 0.5 + hit * H * 0.18 - recoil * H * 0.06, cy = gy - H * 0.5 + beat * u * 1.5 - up * H * 0.06 + hit * H * 0.08, pitch = hit * 0.5 - up * 0.2;
    var WS = [cx + Math.sin(pitch) * H * 0.08, cy - H * 0.08], WLn = H * 0.78 * big;
    dwing(x, [WS[0] - 2 * u, WS[1] - u], WLn * 0.92, Math.min(1, sp + 0.2), MD, MWF, [cx - H * 0.06, cy + H * 0.12]);
    for (k = -1; k <= 1; k += 2) { var fb = [cx - H * 0.06 + k * u, cy + H * 0.15], ft = [fb[0] - H * 0.08 + Math.sin(t + k) * u, fb[1] + H * 0.12]; tube(x, fb, ft, H * 0.04, H * 0.03, MD); px(x, ft[0] - u, ft[1] + 1, '#d6dee7'); } // feet trailing
    blob(x, cx, cy + H * 0.02, H * 0.15 * big, H * 0.19 * big, M, null, 1); // furry body
    if (kind === 'fox') blob(x, cx + H * 0.1, cy - H * 0.01, H * 0.1, H * 0.1, ramp('#c88a3a'), null, 1); // a golden mantle on the chest
    var ORE = ramp('#56657e');
    if (kind === 'mine') { for (k = 0; k < 2; k++) hewn(x, [cx + H * (0.08 - k * 0.03), cy + H * (0.0 + k * 0.08)], H * 0.06, H * 0.045, k * 0.4 - 0.2, ORE, k + 7, CUT.sharp); px(x, cx + H * 0.08, cy, '#ffd36b'); px(x, cx + H * 0.05, cy + H * 0.08, '#ffd36b'); } // stone crusted on its chest, veined with ore
    var hp = [cx + H * (0.12 + hit * 0.04), cy - H * (0.14 - hit * 0.06)];
    for (k = 0; k < 2; k++) { var ex = hp[0] - H * (0.02 + k * 0.07); poly(x, [ex - H * 0.05, hp[1] - H * 0.04, ex + H * 0.04, hp[1] - H * 0.06, ex - H * 0.03 - (k ? H * 0.03 : 0), hp[1] - H * (0.3 - k * 0.04) * ear], k ? MD.b : M.b); if (!k) poly(x, [ex - H * 0.025, hp[1] - H * 0.07, ex + H * 0.015, hp[1] - H * 0.08, ex - H * 0.025, hp[1] - H * 0.22 * ear], '#c4626e'); if (!k && kind === 'echo') for (var q = 1; q < 4; q++) px(x, ex - H * 0.012, hp[1] - H * 0.06 * q * ear * 0.85, MD.dk); } // ears, pink inside (ridged on the echo bat)
    blob(x, hp[0], hp[1], H * 0.12, H * 0.11, M, null, 1);
    if (kind === 'mine') { hewn(x, [hp[0] - H * 0.02, hp[1] - H * 0.07], H * 0.08, H * 0.04, -0.15, ORE, 9, CUT.sharp); px(x, hp[0] - H * 0.03, hp[1] - H * 0.08, '#ffd36b'); } // and over its crown
    if (kind === 'fox') { tube(x, [hp[0] + H * 0.05, hp[1] + H * 0.01], [hp[0] + H * 0.2, hp[1] + H * 0.05], H * 0.09, H * 0.04, M); px(x, hp[0] + H * 0.2, hp[1] + H * 0.035, '#141a26'); } // a fox's long muzzle
    else { tube(x, [hp[0] + H * 0.06, hp[1] + H * 0.01], [hp[0] + H * 0.14, hp[1] + H * 0.03], H * 0.08, H * 0.06, MD); px(x, hp[0] + H * 0.15, hp[1] + H * 0.01, '#141a26'); } // pug snout
    if (kind === 'blind') poly(x, [hp[0] + H * 0.11, hp[1] + H * 0.01, hp[0] + H * 0.16, hp[1] + H * 0.01, hp[0] + H * 0.13, hp[1] - H * 0.09], '#e8a8b0'); // a leaf nose
    var op = up > 0.4 ? 0.6 : hit > 0.2 ? 1 : kind === 'echo' ? 0.5 : 0.2;
    rc(x, hp[0] + H * 0.07 + fx, hp[1] + H * 0.06, H * 0.08, Math.max(1, H * 0.06 * op), '#2e0b14'); px(x, hp[0] + H * 0.09 + fx, hp[1] + H * 0.06, '#f4f7fa'); px(x, hp[0] + H * 0.13 + fx, hp[1] + H * 0.06, '#f4f7fa'); // mouth with fangs
    if (kind === 'blind') rc(x, hp[0] + H * 0.02, hp[1] - H * 0.035, 3, 1, MD.dk); // eyes shut for good
    else if (!BLINK) { rc(x, hp[0] + H * 0.03, hp[1] - H * 0.04, 2, 2, P.eye === '#ef5a45' ? '#ff3030' : P.eye); px(x, hp[0] + H * 0.03, hp[1] - H * 0.04, '#fff0a8'); }
    dwing(x, WS, WLn, sp, M, MW, [cx - H * 0.04, cy + H * 0.14]);
    if (kind === 'echo') for (k = 0; k < (up > 0.5 || hit > 0.2 ? 3 : i % 2); k++) { var rr = H * (0.12 + k * 0.1 + hit * 0.15); for (var ra = -0.6; ra <= 0.6; ra += 0.12) px(x, hp[0] + H * 0.15 + Math.cos(ra) * rr, hp[1] + Math.sin(ra) * rr, k % 2 ? '#7ab8ff' : '#bff8ff'); } // rings of sound
    if (a > 1) speed(x, cx - H * 0.15, cy, H * 0.3, H * 0.08);
  }
  // butterflies, fairies and sprites: patterned wings that open and shut around a slender body; fairies and sprites are
  // tiny figures with glassy wings and a sparkle trail that cast a burst of light; the cloud sprite is a puff of cloud
  function flutter(x, P, W, H, anim, i, n) {
    var u = H / 20, gy = H + 1, f = i / n, t = f * 6.283, a = atkK(anim, i), nm = P.name || '', k;
    var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? -a : 0;
    var fly = Math.sin(t * 2), op = 0.25 + 0.75 * (0.5 + 0.5 * fly), cx = W * 0.5 + hit * H * 0.08 - recoil * H * 0.06, cy = gy - H * 0.5 + Math.sin(t) * u * 2 - up * H * 0.06;
    if (/버터플라이/.test(nm)) { // seen from above: four painted wings round a slender body, beating shut to a sliver and open again
      var BD = ramp('#1c2433'), R = H * 0.5, tl = 0.35 + hit * 0.35 - recoil * 0.6 - up * 0.2, ax = Math.sin(tl), ay = -Math.cos(tl); // the body leans toward its target
      var fo = up > 0 ? 0.12 + 0.2 * (1 - up) : hit > 0 ? 1 : recoil > 0 ? 0.35 : 0.18 + 0.82 * Math.abs(Math.cos(t * 2));
      var L = function (s2, w2) { return [cx + ax * s2 * R - ay * w2 * R, cy + ay * s2 * R + ax * w2 * R]; }; // s along the body, w across it
      var FW = [[0.12, 0.04], [0.6, 0.4], [0.8, 0.68], [0.66, 0.88], [0.24, 0.78], [0, 0.52], [-0.04, 0.06]], HW = [[0, 0.06], [-0.02, 0.56], [-0.22, 0.68], [-0.5, 0.52], [-0.68, 0.26], [-0.4, 0.06]];
      var wset = function (sd, C) {
        var pts = function (A) { var o = []; for (var q = 0; q < A.length; q++) { var pp = L(A[q][0], A[q][1] * sd * fo); o.push(pp[0], pp[1]); } return o; };
        fpoly(x, pts(HW), C); fpoly(x, pts(FW), C);
        if (fo < 0.35) return;
        for (k = 0; k < 9; k++) { var vp = L(0.05 + k * 0.065, (0.08 + k * 0.065) * sd * fo); px(x, vp[0], vp[1], C[0]); } // a vein
        for (k = 0; k < 3; k++) { var sp2 = L(0.7 - k * 0.12, (0.72 + k * 0.05) * sd * fo); px(x, sp2[0], sp2[1], '#f4f7fa'); } // pale spots in the dark rim
        if (fo > 0.55) { var es = L(-0.3, 0.4 * sd * fo); rc(x, es[0] - 1, es[1] - 1, 3, 3, '#141a26'); px(x, es[0], es[1], '#ffd36b'); } // eye spot on the hindwing
      };
      wset(-1, ['#0d1018', '#18357a', '#3f80e0']); // far pair in shadow
      wset(1, ['#0d1018', '#2654b0', '#7ab8ff']);
      for (k = 0; k < 4; k++) { var ab = L(-0.1 - k * 0.13, 0); blob(x, ab[0], ab[1], R * 0.09 * (1 - k * 0.15), R * 0.09 * (1 - k * 0.15), BD, null, 0); } // abdomen
      var th = L(0.12, 0), hh = L(0.32, 0); blob(x, th[0], th[1], R * 0.12, R * 0.12, BD, null, 0); blob(x, hh[0], hh[1], R * 0.09, R * 0.09, BD, null, 0);
      for (k = -1; k <= 1; k += 2) { var a0 = L(0.36, k * 0.04), a1 = L(0.78 + Math.sin(t + k) * 0.04, k * 0.24); tube(x, a0, a1, 1, 1, BD); rc(x, a1[0] - 1, a1[1] - 1, 2, 2, '#141a26'); } // clubbed antennae
      if (hit > 0.2) for (k = 0; k < 12; k++) px(x, cx + R * (0.5 + (k % 6) * 0.14 * hit), cy + ((k * 7) % 11 - 5) * u * 0.9, ['#bff8ff', '#f4f7fa', '#7ab8ff'][k % 3]); // a gust of glittering scales
      return;
    }
    var cloud = /클라우드/.test(nm), coral = /코랄/.test(nm), Z2 = H * 1.4, skin = ramp('#f2cfa8'), hair = ramp(coral ? '#ff6fc8' : '#3f804c'), dress = ramp(coral ? '#2aa8a8' : '#86bf68');
    var wo = 0.4 + 0.6 * Math.abs(Math.sin(t * 3)), WC2 = coral ? ['#3f80e0', '#6fe4dc', '#d8fff8'] : cloud ? ['#7ab8ff', '#d8f4ff', '#ffffff'] : ['#3f804c', '#bfe08e', '#f0fac8'];
    function wings(far) { for (var w2 = 0; w2 < 2; w2++) { var wb = [cx - Z2 * 0.03 - (far ? u : 0), cy - Z2 * 0.07], len = Z2 * (w2 ? 0.17 : 0.26) * wo, an2 = w2 ? 2.5 : 3.9 + (far ? 0.25 : 0); fpoly(x, [wb[0], wb[1], wb[0] + Math.cos(an2 - 0.4) * len, wb[1] + Math.sin(an2 - 0.4) * len, wb[0] + Math.cos(an2) * len * 1.15, wb[1] + Math.sin(an2) * len * 1.15, wb[0] + Math.cos(an2 + 0.4) * len * 0.9, wb[1] + Math.sin(an2 + 0.4) * len * 0.9], far ? [WC2[0], WC2[0], WC2[1]] : WC2); } }
    var hand = hit > 0.2 ? [cx + Z2 * 0.14, cy - Z2 * 0.05] : up > 0.2 ? [cx + Z2 * 0.05, cy - Z2 * 0.2] : [cx + Z2 * 0.08, cy + Z2 * 0.03];
    wings(true);
    if (cloud) { // a little cloud with a face, tiny wings and a stubby arm
      var CW = ramp('#e8eef4'), CG = ramp('#c4ccd8');
      for (k = 0; k < 5; k++) blob(x, cx - Z2 * 0.12 + k * Z2 * 0.06, cy + Z2 * (0.02 + (k % 2) * 0.03) - (k === 2 ? Z2 * 0.05 : 0), Z2 * (k === 2 ? 0.11 : 0.08), Z2 * (k === 2 ? 0.1 : 0.07), k % 2 ? CG : CW, null, 0);
      tube(x, [cx + Z2 * 0.08, cy], hand, Z2 * 0.04, Z2 * 0.035, CW);
      if (!BLINK) { rc(x, cx + Z2 * 0.02, cy - Z2 * 0.03, 2, 3, '#141a26'); rc(x, cx + Z2 * 0.08, cy - Z2 * 0.03, 2, 3, '#141a26'); } else { rc(x, cx + Z2 * 0.01, cy - Z2 * 0.02, 3, 1, '#141a26'); rc(x, cx + Z2 * 0.07, cy - Z2 * 0.02, 3, 1, '#141a26'); }
      rc(x, cx + Z2 * 0.045, cy + Z2 * 0.02, 2, hit > 0.2 || up > 0.5 ? 2 : 1, '#2e0b14'); px(x, cx - Z2 * 0.01, cy + Z2 * 0.01, '#ffb0c8'); px(x, cx + Z2 * 0.12, cy + Z2 * 0.01, '#ffb0c8'); // mouth and cheeks
    } else {
      if (coral) { var tq = bez([cx, cy + Z2 * 0.03], [cx + Z2 * 0.03, cy + Z2 * 0.15], [cx - Z2 * 0.08, cy + Z2 * 0.2 + Math.sin(t * 2) * u], [cx - Z2 * 0.15 + Math.sin(t * 2) * u, cy + Z2 * 0.17], 5), FT = ramp('#2aa8a8'); for (k = 0; k < 5; k++) tube(x, tq[k], tq[k + 1], Z2 * (0.07 - k * 0.011), Z2 * (0.06 - k * 0.011), FT); var te = tq[5]; fpoly(x, [te[0], te[1], te[0] - Z2 * 0.08, te[1] - Z2 * 0.07 + Math.sin(t * 2) * u, te[0] - Z2 * 0.05, te[1], te[0] - Z2 * 0.08, te[1] + Z2 * 0.06 + Math.sin(t * 2) * u], ['#17787e', '#2aa8a8', '#ff8fc8']); for (k = 1; k < 4; k++) px(x, tq[k][0], tq[k][1], '#bff8ff'); } // a fish's tail where legs would be, scales glinting, a pink-edged fluke
      else tube(x, [cx - Z2 * 0.01, cy + Z2 * 0.1], [cx - Z2 * 0.04, cy + Z2 * 0.24], Z2 * 0.035, Z2 * 0.03, skin), tube(x, [cx + Z2 * 0.03, cy + Z2 * 0.1], [cx + Z2 * 0.01, cy + Z2 * 0.23], Z2 * 0.035, Z2 * 0.03, skin); // legs
      if (!coral) for (k = 0; k < 4; k++) poly(x, [cx + Z2 * (k * 0.025 - 0.04), cy - Z2 * 0.02, cx + Z2 * (k * 0.025 - 0.02), cy - Z2 * 0.02, cx + Z2 * (k * 0.04 - 0.09), cy + Z2 * 0.14], k % 2 ? dress.b : dress.li); // petal skirt
      blob(x, cx, cy - Z2 * 0.02, Z2 * 0.05, Z2 * 0.065, dress, null, 0);
      var hd = [cx + Z2 * 0.02, cy - Z2 * 0.16];
      if (coral) for (k = -1; k <= 1; k += 2) { var cb = [hd[0] + k * Z2 * 0.03, hd[1] - Z2 * 0.06]; tube(x, cb, [cb[0] + k * Z2 * 0.03, cb[1] - Z2 * 0.11], 2, 1, hair); tube(x, [cb[0] + k * Z2 * 0.015, cb[1] - Z2 * 0.05], [cb[0] + k * Z2 * 0.075, cb[1] - Z2 * 0.075], 1.5, 1, hair); } // coral horns behind the head
      else { blob(x, hd[0] - Z2 * 0.04, hd[1] + Z2 * 0.01, Z2 * 0.09, Z2 * 0.1, hair, null, 0); poly(x, [hd[0] - Z2 * 0.08, hd[1] - Z2 * 0.02, hd[0] - Z2 * 0.04, hd[1] + Z2 * 0.04, hd[0] - Z2 * 0.17, hd[1] + Z2 * 0.12], hair.b); } // leafy hair falls behind
      blob(x, hd[0], hd[1], Z2 * 0.085, Z2 * 0.085, skin, null, 0);
      poly(x, [hd[0] - Z2 * 0.09, hd[1], hd[0] - Z2 * 0.06, hd[1] - Z2 * 0.08, hd[0] + Z2 * 0.04, hd[1] - Z2 * 0.095, hd[0] + Z2 * 0.085, hd[1] - Z2 * 0.04, hd[0] + Z2 * 0.02, hd[1] - Z2 * 0.045, hd[0] - Z2 * 0.03, hd[1] + Z2 * 0.02], coral ? hair.dk : hair.b); // fringe
      var e1 = hd[0] + 0.5, e2 = hd[0] + 3;
      if (!BLINK) { rc(x, e1, hd[1] - 1, 1, 2, '#141a26'); rc(x, e2, hd[1] - 1, 1, 2, '#141a26'); } else { px(x, e1, hd[1], '#141a26'); px(x, e2, hd[1], '#141a26'); }
      px(x, e1 - 1, hd[1] + 2, '#ef5a45'); px(x, e2 + 1, hd[1] + 2, '#ef5a45'); // blush
      tube(x, [cx + Z2 * 0.02, cy - Z2 * 0.06], hand, Z2 * 0.03, Z2 * 0.025, skin);
    }
    wings(false);
    if (up > 0.2 || hit > 0.2) glow(x, [['e', hand[0] + hit * Z2 * 0.2, hand[1], Z2 * 0.05 + hit * Z2 * 0.04, Z2 * 0.05 + hit * Z2 * 0.04]], cloud ? ['#ffffff', '#fff0a8', '#bff8ff', '#7ab8ff'] : coral ? ['#ffffff', '#bff8ff', '#6fe4dc', '#3f80e0'] : ['#ffffff', '#fff0a8', '#bfe08e', '#5c9e56'], i, true); // a burst of light from the hand
    if (coral) for (k = 0; k < 4; k++) { var bq2 = ((i + k * 3) % 10) / 10; ring(x, cx - Z2 * (0.06 + k * 0.05), cy - bq2 * Z2 * 0.3, Math.max(1, Z2 * (0.015 + bq2 * 0.02)), '#bff8ff'); } // bubbles rising off it
    else for (k = 0; k < 5; k++) px(x, cx - Z2 * (0.1 + k * 0.06), cy + Z2 * 0.05 + Math.sin(t * 2 + k) * u * 2, k % 2 ? '#fff0a8' : '#f4f7fa'); // sparkle trail
  }
  // hawks and ravens: a teardrop body under feathered wings, a fanned tail, a hooked beak and a hard brow; it mantles
  // with wings high and screams, then folds its wings and dives, talons thrust forward. The mountain blizzard hawk is a
  // heavy slate eagle with a white hood, an ice crest, white trousers and broad dark-fingered wings under rime-pale coverts; the
  // blizzard hawk is a sleek white falcon, speckled, with a dark moustache, pointed wings and a long barred tail
  DRAW.bird = function (x, P, W, H, anim, i, n) {
    if (P.bat) return bat(x, P, W, H, anim, i, n);
    if (P.butterfly) return flutter(x, P, W, H, anim, i, n);
    var u = H / 20, gy = H + 1, f = i / n, t = f * 6.283, walk = anim === 'walk', a = atkK(anim, i), nm = P.name || '', k;
    var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? -a : 0, raven = /레이븐/.test(nm), mtn = /산악/.test(nm), falcon = !mtn && /블리자드/.test(nm);
    var bcol = raven ? '#263042' : mtn ? '#4a5670' : falcon ? '#d8eef8' : P.col, SZ = mtn ? 1.12 : falcon ? 0.9 : 1, WOPT = mtn ? 'broad' : falcon ? 'point' : null, TIPC = raven ? false : mtn ? '#1e2433' : true;
    var M = ramp(bcol), MD = ramp(S().shade(bcol, -0.32)), ML = ramp(mtn ? '#a8c0d6' : S().shade(raven ? '#3a4a6a' : bcol, 0.12)), bel = raven ? null : S().shade(bcol, mtn ? 0.5 : 0.35);
    G.tex[matId(M)] = 2;
    var beat = Math.sin(t * (walk ? 2 : 1)), sp = up ? 0.95 : hit ? -0.3 : recoil ? 0.7 : mtn ? 0.3 + beat * 0.45 : beat, fold = hit * 0.85;
    var cx = W * 0.5 + hit * H * 0.2 - up * H * 0.05 - recoil * H * 0.06, cy = gy - H * 0.5 + (up || hit ? 0 : beat * u * 1.5) - up * H * 0.08 + hit * H * 0.12;
    var pitch = hit * 0.45 - up * 0.25 + (walk ? 0.1 : 0), pc = Math.cos(pitch), ps = Math.sin(pitch);
    function rot(dx, dy) { return [cx + dx * pc - dy * ps, cy + dx * ps + dy * pc]; }
    var WS = rot(H * 0.02, -H * 0.1), WLn = H * (raven ? 0.8 : mtn ? 0.98 : falcon ? 0.9 : 0.86);
    fwing(x, [WS[0] + u, WS[1] - 3 * u], WLn * 0.9, Math.min(1, sp + 0.35), fold, ramp(S().shade(bcol, -0.4)), MD, TIPC, WOPT); // far wing, peeking above the near one
    var tb = rot(-H * 0.2 * SZ, -H * 0.01);
    for (k = 0; k < 5; k++) feather(x, tb, 3.14 + pitch + (k - 2) * (falcon ? 0.08 : 0.17) + Math.sin(t + k) * 0.04, H * ((falcon ? 0.4 : 0.3) - Math.abs(k - 2) * 0.03) * SZ, H * 0.04 * SZ, mtn ? (k % 2 ? '#c4ccd8' : '#e8eef4') : k % 2 ? MD.b : M.b); // fanned tail (white on the mountain hawk)
    if (mtn) for (k = 0; k < 5; k++) { var tbd = [tb[0] + Math.cos(3.14 + pitch + (k - 2) * 0.17) * H * 0.22 * SZ, tb[1] + Math.sin(3.14 + pitch + (k - 2) * 0.17) * H * 0.22 * SZ]; px(x, tbd[0], tbd[1], '#263042'); px(x, tbd[0] - 1, tbd[1], '#263042'); } // a dark band near its tip
    if (falcon) for (k = 1; k < 4; k++) { var tbb = [tb[0] - Math.cos(pitch) * H * k * 0.09, tb[1] - Math.sin(pitch) * H * k * 0.09]; rc(x, tbb[0] - 1, tbb[1] - 1, 2, 3, '#7a8aa0'); } // bars across the falcon's tail
    var talon = hit > 0.2 || up > 0.5, lt = talon ? rot(H * (0.22 + hit * 0.1), H * (0.22 + hit * 0.05)) : rot(-H * 0.06, H * 0.2), YL = ramp('#e8b04a');
    tube(x, rot(H * 0.02, H * 0.1), lt, H * 0.05, H * 0.035, YL); // leg
    for (k = 0; k < 3; k++) { var ca = (talon ? 0.2 : 1.2) + (k - 1) * 0.55, c1 = [lt[0] + Math.cos(ca) * H * 0.06, lt[1] + Math.sin(ca) * H * 0.06]; tube(x, lt, c1, 1.6, 1.2, YL); px(x, c1[0] + Math.cos(ca + 0.9), c1[1] + Math.sin(ca + 0.9), '#141a26'); } // talons
    var bp = rot(0, 0); blob(x, bp[0], bp[1], H * 0.25 * SZ, H * 0.17 * SZ, M, bel, 1); var ch = rot(H * 0.13 * SZ, -H * 0.03); blob(x, ch[0], ch[1], H * 0.17 * SZ, H * 0.17 * SZ, M, bel, 1); // body and chest
    if (mtn) { var lg0 = rot(H * 0.02, H * 0.1), tr0 = mix(lg0, lt, 0.3), tr1 = mix(lg0, lt, 0.62); tube(x, tr0, tr1, H * 0.08, H * 0.055, ramp('#e8eef4')); px(x, tr1[0] - 1, tr1[1] + 1, '#c4ccd8'); px(x, tr1[0] + 1, tr1[1] + 1, '#c4ccd8'); } // feathered white trousers, shaggy at the hem
    if (falcon) for (k = 0; k < 9; k++) { var fs = rot(H * (-0.14 + (k % 5) * 0.07), H * (-0.04 + Math.floor(k / 5) * 0.07 + (k % 2) * 0.02)); rc(x, fs[0], fs[1], 2, 1, '#56657e'); } // a falcon's dark speckles
    else if (!raven && !mtn) for (k = 0; k < 4; k++) { var bc = rot(H * (0.04 + (k % 2) * 0.07), H * (0.03 + k * 0.025)); px(x, bc[0], bc[1], MD.b); px(x, bc[0] + 1, bc[1] + 1, MD.b); } // chest barring
    var hp = rot(H * 0.28 * SZ, -H * (0.13 + up * 0.04) * SZ), op = up > 0.5 ? 0.8 : recoil > 0.3 ? 0.5 : 0, BK = raven ? '#141a26' : '#e8b04a';
    if (mtn) blob(x, hp[0] - H * 0.08, hp[1] + H * 0.07, H * 0.12, H * 0.08, ramp('#e8eef4'), null, 0); // a white ruff
    blob(x, hp[0], hp[1], H * 0.125 * SZ, H * 0.115 * SZ, mtn ? ramp('#e8eef4') : M, null, 1);
    if (mtn) for (k = 0; k < 3; k++) shard(x, [hp[0] - H * (0.04 + k * 0.03), hp[1] - H * (0.08 - k * 0.015)], H * (0.2 - k * 0.03), -2.75 + k * 0.2 - up * 0.3, '#f4fbff', '#5aa0d8'); // a crest of ice swept back off the crown
    poly(x, [hp[0] + H * 0.07, hp[1] - H * 0.03, hp[0] + H * (raven ? 0.22 : 0.19), hp[1] + H * (raven ? 0.01 : 0.0), hp[0] + H * (raven ? 0.2 : 0.17), hp[1] + H * (raven ? 0.03 : 0.06), hp[0] + H * 0.08, hp[1] + H * 0.03], BK); // upper beak, hooked on hawks
    if (op) poly(x, [hp[0] + H * 0.07, hp[1] + H * 0.04, hp[0] + H * 0.16, hp[1] + H * (0.05 + op * 0.06), hp[0] + H * 0.08, hp[1] + H * 0.07], raven ? '#263042' : '#c48a3a'); // open lower beak
    poly(x, [hp[0] - H * 0.02, hp[1] - H * 0.06, hp[0] + H * 0.09, hp[1] - H * 0.05, hp[0] + H * 0.06, hp[1] - H * 0.02], mtn ? '#b0bccb' : MD.b); // hard brow
    if (falcon) poly(x, [hp[0] + H * 0.03, hp[1] - H * 0.01, hp[0] + H * 0.06, hp[1] - H * 0.005, hp[0] + H * 0.045, hp[1] + H * 0.075, hp[0] + H * 0.02, hp[1] + H * 0.06], '#3a4a6a'); // a falcon's dark moustache
    if (!BLINK) { rc(x, hp[0] + H * 0.035, hp[1] - H * 0.035, 2, 2, raven ? '#141a26' : '#ffd36b'); px(x, hp[0] + H * 0.045, hp[1] - H * 0.025, raven ? '#d6dee7' : '#141a26'); } else rc(x, hp[0] + H * 0.03, hp[1] - H * 0.02, 3, 1, '#141a26');
    if (/아르테미스/.test(nm)) { var mn = [hp[0] - H * 0.03, hp[1] - H * 0.08]; px(x, mn[0], mn[1], '#e8eef4'); px(x, mn[0] + 1, mn[1] - 1, '#e8eef4'); px(x, mn[0] + 2, mn[1] - 1, '#e8eef4'); } // a silver crescent
    fwing(x, WS, WLn, sp, fold, raven ? ramp('#2a3450') : M, ML, TIPC, WOPT); // near wing
    if (falcon) for (k = 0; k < 5; k++) { var ic = [cx - H * (0.3 + ((k * 13 + i * 7) % 20) / 20 * 0.5), cy - H * 0.2 + ((k * 29 + i * 3) % 30) / 30 * H * 0.5]; px(x, ic[0], ic[1], '#bff8ff'); px(x, ic[0] - 1, ic[1], '#7ab8ff'); } // ice glittering off its wings
    if (/블리자드/.test(nm)) for (k = 0; k < 6; k++) px(x, cx - H * 0.6 + ((k * 41 + i * 9) % 60) / 60 * H * 1.2, cy - H * 0.4 + ((k * 23 + i * 5) % 40) / 40 * H * 0.8, '#f4f7fa'); // snow in its wake
    if (a > 1) speed(x, cx - H * 0.25, cy, H * 0.35, H * 0.09);
  };

  // ---------------- public ----------------
  var BODYFIN = { golem: STONE, slime: GOO, kraken: GLOSS, fish: GLOSS, bug: GLOSS, core: STONE, brute: SKIN, dragon: SKIN, serpent: SKIN, folk: SKIN };
  var SIZE = { folk: [2.8, 1.75], chest: [2, 1.6], beast: [3, 1.75], dragon: [3.6, 1.9], serpent: [3.4, 1.7], bird: [3, 1.7], bug: [2.6, 1.2], fish: [3.4, 1.7], plant: [1.8, 1.2], kraken: [3.8, 1.8], core: [2, 1.2], ghost: [2.8, 1.75], golem: [2.8, 1.75], brute: [2.8, 1.7], slime: [2.8, 1.7] };
  function sprite(cls, hpx, anim, idx, grade, night) {
    var P = spec(cls); P.name = cls.name;
    if (P.body === 'rig') return rigSprite(P, hpx, anim, idx, grade, night);
    var nf = NF[anim] || 6, i = ((idx % nf) + nf) % nf, H = Math.max(10, Math.round(hpx)), key = cls.name + '|' + H + anim + i + (grade >= 4 ? 'g' : '') + (night ? 'n' : '');
    if (cache[key]) return cache[key];
    var dim = SIZE[P.body] || SIZE.beast, W = Math.round(H * dim[0]) + 8, CH = Math.round(H * dim[1]) + 6, low = cls.flying ? Math.round(H * 0.5) : 0, c = S().canvas(W, CH + low), x = c.getContext('2d'); // low: a flier's tail and legs may hang below where it would stand
    BLINK = (anim === 'idle' && i === 6) || anim === 'hurt'; EYEH = H; CUR = P; FIN = BODYFIN[P.body] || 0; if (P.metal) FIN = METAL; G = gbuf(W, CH + low, 4, CH - H - 3, H); G.sm = Math.max(2, H * 0.055); ZB = 0; SEP = false;
    (DRAW[P.body] || DRAW.beast)(x, P, W - 8, H, anim, i, nf);
    resolve(c); var hw = Math.min(W >> 1, Math.max(W / 2 - G.x0, G.x1 + 1 - W / 2) + 2 | 0), top = Math.max(0, G.y0 - 2), cut; low = Math.max(0, Math.min(low, G.y1 + 3 - CH)); cut = S().canvas(hw * 2, CH + low - top); cut.low = low; // only what was drawn, still standing at the bottom centre, .low px above its lower edge
    G = null; ZB = 0; SEP = false; BLINK = false; FIN = 0; x = cut.getContext('2d'); x.drawImage(c, hw - (W >> 1), -top); c = cut; W = hw * 2;
    if (night || grade >= 4) { x.globalCompositeOperation = 'source-atop'; x.fillStyle = night ? 'rgba(40,16,80,0.34)' : 'rgba(255,220,120,0.14)'; x.fillRect(0, 0, W, CH + low); x.globalCompositeOperation = 'source-over'; }
    return keep(key, c);
  }
  // humanoid monsters: the character rig with their look, drawn at their own size
  function rigSprite(P, hpx, anim, idx, grade, night) {
    var look = {}, L = P.look, k;
    look.skin = '#e0a982'; look.hair = '#24181a'; look.cloth = '#263042';
    for (k in L) look[k] = L[k];
    if (night) look.cloth = S().shade(look.cloth, -0.25);
    var ra = anim === 'atk' ? O.rig.attackAnim(look.weapon) : anim === 'hurt' ? 'hurt' : anim, A = O.rig.ANIM[ra] || O.rig.ANIM.idle, n = A.frames.length, fi = anim === 'atk' ? (idx <= 3 ? idx : Math.min(n - 1, 4 + Math.round((idx - 4) / (NF.atk - 5) * (n - 5)))) : idx % n;
    var z = Math.max(0.8, Math.round(hpx / 46 * 20) / 20), key = 'rig|' + P.name + z + ra + fi + (night ? 'n' : ''); if (z > 0.94 && z < 1.06) z = 1; // near enough life size: the players' own pixels
    if (cache[key]) return cache[key]; var fr = O.rig.frame(look, ra, fi, z === 1 ? 0 : z);
    // re-frame so the feet sit at the bottom centre like every monster sprite (rig frames anchor feet at FX, FY)
    var half = Math.ceil(Math.max(O.rig.FX, O.rig.CW - O.rig.FX) * z), c = S().canvas(half * 2, Math.round((O.rig.FY + 1) * z)), x = c.getContext('2d');
    x.drawImage(fr, half - Math.round(O.rig.FX * z), 0);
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
  function count(cls, anim) { // frames of a cycle: people keep the rig's own
    var P = spec(cls); if (anim === 'run' && !(O.DATA.shapes[cls.name] || [])[3]) return 0; // its drawer knows no run
    return P.body === 'rig' && anim !== 'atk' ? (O.rig.ANIM[anim] || O.rig.ANIM.idle).frames.length : NF[anim];
  }
  // what the drawers in other files (client/giants.js ...) build with
  var kit = {
    folk: [], draw: DRAW, ramp: ramp, finish: finish, lined: lined, shade: function (c, a) { return S().shade(c, a); }, FUR: FUR, SKIN: SKIN, GLOSS: GLOSS, METAL: METAL, GOO: GOO, GLOW: GLOW, STONE: STONE,
    form: form, fold: fold, groove: groove, patch: patch, bone: bone, sub: sub, frame: qframe, mass: function () { return LAST; }, coat: function (M, t) { G.tex[matId(M)] = t; return M; },
    blob: blob, tube: tube, box: box, poly: poly, hewn: hewn, CUT: CUT, rc: rc, px: px, Z: Z, sep: function (on) { SEP = !!on; }, blink: function () { return BLINK; }, topAt: topAt, onMass: onMass, tuft: tuft, shard: shard,
    ik: ik, step: step, atkK: atkK, mix: mix, dst: dst, ang: ang2, line: gline, bolt: gbolt, smear: smear, slash: slash, streak: streak, lit: lit, dust: dust, speed: speed, puff: puff, hash: qhash, bez: bez, flame: flame, spec: spec, front: function (d) { ZB = G.zmax + (d || 3); }, level: function (z) { ZB = z || 0; }, top: function () { return G.zmax; }
  };
  return { sprite: sprite, spec: spec, count: count, NF: NF, clay: clay, kit: kit };
});
