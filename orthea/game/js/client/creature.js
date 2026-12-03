// Procedural monsters in the same pixel style as the character rig: shaded body parts on five-step ramps, animated per
// body type (quadruped gaits, wing beats, slithering, scuttling, tentacles, wobbling slimes, swaying plants, floating
// wraiths, heavy golem steps), species features read from the plan's monster names (tusks, horns, manes, stripes, spikes,
// shells, claws, extra heads, crystals, moss, lava cracks), glowing eyes and element accents, then the shared rim light,
// outline and palette. Frames are drawn at their on-screen size, so pixels stay crisp. Humanoid monsters (bandits,
// skeletons, knights, sirens ...) are drawn by the character rig with a monster look. Facing right; the caller mirrors.
var O = globalThis.O || (globalThis.O = {});

O.creature = (function () {
  var cache = {}, cachePx = 0, specs = {}, BLINK = false, EYEH = 0;
  function keep(key, c) { cachePx += c.width * c.height; if (cachePx > 1.2e7) { cache = {}; cachePx = c.width * c.height; } return (cache[key] = c); } // ~48 MB, frames re-bake on demand
  var NF = { idle: 10, walk: 12, atk: 9, hurt: 4 };
  function S() { return O.sprites; }
  function R() { return O.rig; }
  function ramp(c) { return R().ramp(c); }
  // ---------------- clay G-buffer ----------------
  // The body drawers paint shapes, not colours: each pixel keeps the clay surface height, material, texture and mass.
  // Shapes of one material merge like clay (a smooth max of heights), so a body reads as one form under one light.
  // resolve() lights it (one key light, cast shadows), adds texture clusters that move with each shape (fur strands,
  // scale rows, stone cracks, warts), and draws a contour line on the far side of every overlap.
  var G = null, ZB = 0, MATS = [], MID = {}, CUR = null, HEX = {};
  function hexI(c) { var v = HEX[c]; return v === undefined ? (HEX[c] = parseInt(c.slice(1), 16)) : v; }
  function matId(M) {
    var key = M.hi + M.b + M.dk + (M.line || ''); if (MID[key] !== undefined) return MID[key];
    var T = [M.hi, M.li, M.b, M.sd, M.dk].map(hexI), d = S().rgb(M.dk);
    T.push(M.line ? hexI(M.line) : Math.round(d[0] * 0.5 + 6) << 16 | Math.round(d[1] * 0.5 + 4) << 8 | Math.round(d[2] * 0.5 + 12)); // contour line, below the deepest shade (or a glowing seam)
    MID[key] = MATS.length; MATS.push(T); return MID[key];
  }
  function gbuf(w, h, ox, oy, H) {
    var n = w * h;
    return { w: w, h: h, ox: ox, oy: oy, H: H, seq: 0, zmax: 0, tex: {}, z: new Float32Array(n), k: new Int32Array(n).fill(-1), m: new Int16Array(n),
      t: new Uint8Array(n), u: new Int16Array(n), v: new Int16Array(n), q: new Int32Array(n), d: new Int32Array(n).fill(-1) };
  }
  function smax(a, b, k) { var h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; }
  function shape(X, Y, z, mat, mass, tex, u, v) {
    X += G.ox; Y += G.oy; if (X < 0 || Y < 0 || X >= G.w || Y >= G.h) return;
    var i = Y * G.w + X; z += ZB; if (z > G.zmax) G.zmax = z;
    if (G.k[i] === mass) { var o = G.z[i]; if (z > o) { G.m[i] = mat; G.t[i] = tex; G.u[i] = u; G.v[i] = v; G.q[i] = G.seq; } G.z[i] = smax(o, z, 2); }
    else { G.k[i] = mass; G.z[i] = z; G.m[i] = mat; G.t[i] = tex; G.u[i] = u; G.v[i] = v; G.q[i] = G.seq; }
    G.d[i] = -1; // a shape drawn over a decal hides it
  }
  // parts that must sit in front of their own material (an arm across the chest) are lifted above everything so far
  function Z(on) { ZB = on ? G.zmax + 3 : 0; }
  // golems: every shape is its own chunk, so seams separate the stones instead of one merged clay mass
  var SEP = false;
  function massOf(mat) { return SEP ? 2e6 + G.seq : mat; }
  function lined(M, col) { var L = {}; for (var k in M) L[k] = M[k]; L.line = col; return L; } // a material whose seams glow (lava, crystal, holy)
  function mix(p, q, k) { return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; }
  function decal(X, Y, col) { X += G.ox; Y += G.oy; if (X < 0 || Y < 0 || X >= G.w || Y >= G.h) return; var i = Y * G.w + X; G.d[i] = hexI(col); if (G.k[i] < 0) G.q[i] = ++G.seq; }
  function rc(x, X, Y, w, h, col) { X = Math.round(X); Y = Math.round(Y); w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h)); for (var yy = Y; yy < Y + h; yy++) for (var xx = X; xx < X + w; xx++) decal(xx, yy, col); }
  function px(x, X, Y, col) { decal(Math.round(X), Math.round(Y), col); }
  // texture by body: 1 fur strands, 2 scale rows (also feathers, leaves), 3 stone cracks, 4 warts and suckers
  function texOf(tex) {
    if (!tex) return 0; var P = CUR, b = P.body;
    return b === 'golem' ? (P.metal ? 0 : 3) : b === 'bug' ? (P.toad ? 4 : P.spider ? 1 : 0) : b === 'beast' ? (P.scale ? 2 : P.stone ? 3 : 1) : b === 'brute' ? (/트롤/.test(P.name) ? 4 : /티폰/.test(P.name) ? 2 : /예티|미노/.test(P.name) ? 1 : /자이언트/.test(P.name) ? 3 : 0) : b === 'kraken' ? 4 : b === 'core' || b === 'slime' ? 0 : 2;
  }
  // ellipsoid of clay; the optional belly band is its own material on the same mass
  function blob(x, cx, cy, rx, ry, M, belly, tex, cut) {
    rx = Math.max(1, rx); ry = Math.max(1, ry); G.seq++;
    var mat = matId(M), mass = massOf(mat), bm = belly ? matId(ramp(belly)) : mat, T = texOf(tex) || G.tex[mat] || 0, rz = Math.min(rx, ry) * 0.9 + 0.5, Ry = Math.round(ry), sd = (G.seq * 5) & 7;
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
  function tube(x, a, b, w0, w1, M, belly) {
    G.seq++;
    var mat = matId(M), mass = massOf(mat), bm = belly ? matId(ramp(belly)) : mat, T = G.tex[mat] || 0, dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1e-6, L = Math.sqrt(L2), r0 = Math.max(0.5, w0 / 2), r1 = Math.max(0.5, w1 / 2), E = Math.max(r0, r1) + 1, sd = (G.seq * 3) & 7;
    for (var Y = Math.floor(Math.min(a[1], b[1]) - E); Y <= Math.ceil(Math.max(a[1], b[1]) + E); Y++) for (var X = Math.floor(Math.min(a[0], b[0]) - E); X <= Math.ceil(Math.max(a[0], b[0]) + E); X++) {
      var t = ((X - a[0]) * dx + (Y - a[1]) * dy) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      var ex = X - a[0] - dx * t, ey = Y - a[1] - dy * t, d2 = ex * ex + ey * ey, r = r0 + (r1 - r0) * t;
      if (d2 <= r * r + 0.2) { var sv = (ex * dy - ey * dx) / L, ib = sv < -r * 0.3; shape(X, Y, Math.sqrt(Math.max(r * r * 0.05, r * r - d2)) * 0.95, ib ? bm : mat, mass, ib && G.tex[bm] !== undefined ? G.tex[bm] : T, Math.round(t * L) + sd, Math.round(sv) + sd); }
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
  // where a foot is at gait phase f: planted and sliding back through the stance, lifted and swung forward after it
  function step(f, base, stride, lift, gy) {
    f = ((f % 1) + 1) % 1; var duty = 0.58;
    if (f < duty) return [base + stride * (0.5 - f / duty), gy, 0];
    var p = (f - duty) / (1 - duty); return [base + stride * (p - 0.5), gy - lift * Math.sin(p * Math.PI), Math.sin(p * Math.PI)];
  }
  // topmost pixel of a mass in a column (local coordinates), for markings that follow the back line
  function topAt(X, mass) { var bx = Math.round(X) + G.ox; if (bx < 0 || bx >= G.w) return null; for (var y = 0; y < G.h; y++) if (G.k[y * G.w + bx] === mass) return y - G.oy; return null; }
  function onMass(X, Y, mass) { var bx = Math.round(X) + G.ox, by = Math.round(Y) + G.oy; return bx >= 0 && by >= 0 && bx < G.w && by < G.h && G.k[by * G.w + bx] === mass; }
  var LX = 0.3, LY = -0.745, LZ = 0.596, SX = 0.37, SY = -0.93; // key light from the upper front; the shadow march heads toward it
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
      var dl = (-gx * LX - gy * LY + LZ) / Math.sqrt(gx * gx + gy * gy + 1), b = dl > 0.9 ? 0 : dl > 0.66 ? 1 : dl > 0.36 ? 2 : dl > 0.06 ? 3 : 4;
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

  // ---------------- species features from the plan's names ----------------
  var RULES = [
    [/보어/, 'beast', { col: '#624034', tusk: 1, bristle: 1, hoof: 1, bh: 0.52, bl: 1.3, ll: 0.3, snout: 0.75, ear: 'flop' }],
    [/울프|늑대|하운드/, 'beast', { col: '#56657e', ear: 'point', tail: 'bush', snout: 1, mane: 1, ll: 0.42 }],
    [/혼드 불|불$/, 'beast', { col: '#4a302a', horn: 'bull', hoof: 1, bh: 0.52, bl: 1.4, ll: 0.34, snout: 0.7, ear: 'flop' }],
    [/판테르/, 'beast', { col: '#141a26', cat: 1, tail: 'long', ear: 'point', bl: 1.45 }],
    [/타이거/, 'beast', { col: '#c2662f', cat: 1, tail: 'long', ear: 'point', stripe: 1, bl: 1.45 }],
    [/레오파드/, 'beast', { col: '#b0bccb', cat: 1, tail: 'long', ear: 'point', spot: 1, bl: 1.45 }],
    [/고트/, 'beast', { col: '#b98a68', horn: 'curl', hoof: 1, beard: 1, ear: 'flop' }],
    [/랫|(?<!박)쥐/, 'beast', { col: '#56657e', ear: 'round', tail: 'thin', snout: 1, bl: 1.2, ll: 0.3 }],
    [/몰러/, 'beast', { col: '#352322', ear: 'none', tail: 'thin', snout: 1.1, claw: 1, ll: 0.26, bh: 0.5 }],
    [/호크|레이븐/, 'bird', {}],
    [/살라만다|(?<!블)리자드/, 'beast', { col: '#c4323a', low: 1, tail: 'long', ear: 'none', scale: 1, ll: 0.26, bl: 1.5 }],
    [/수호수|수호 짐승/, 'beast', { col: '#8d9bb0', mane: 1, ear: 'round', tail: 'bush', rune: 1, stone: 1 }],
    [/스카이 늑대|하수인/, 'beast', { col: '#b0bccb', ear: 'point', tail: 'bush', mane: 1 }],
    [/페가수스/, 'beast', { col: '#d6dee7', hoof: 1, wings: 'feather', horse: 1, mane: 1, snout: 1.3, ear: 'point', ll: 0.52, bl: 1.35, tail: 'bush' }],
    [/그리폰/, 'beast', { col: '#9a6c52', wings: 'feather', beak: 1, ear: 'none', tail: 'tuft', ll: 0.4 }],
    [/트레저 미믹|미믹/, 'chest', {}],
    [/록 페이커/, 'golem', { boulder: 1 }],
    [/인페르노 베히모스|마그마 로드/, 'beast', { heavy: 1, plate: 1, hoof: 1, horn: 'bull', bl: 1.4, bh: 0.5, ll: 0.36, snout: 0.75, col: '#352322' }], // basalt hide, magma in the cracks
    [/베히모스|마그마 로드|제단|디멘션 왜퍼/, 'beast', { heavy: 1, plate: 1, hoof: 1, horn: 'bull', bl: 1.4, bh: 0.5, ll: 0.36, snout: 0.75 }],
    [/레서 드래곤/, 'dragon', { col: '#3f804c', acc: '#c2662f' }],
    [/디멘션 드래곤/, 'dragon', { col: '#2b2140', acc: '#7c41a8', eye: '#ff6fc8', breath: 'dark' }],
    [/천상룡/, 'dragon', { col: '#e8e2d4', acc: '#ffd36b', eye: '#6fe4dc', breath: 'holy' }],
    [/와이번/, 'dragon', { col: '#5a6272', acc: '#9a6c52' }],
    [/드래곤|드레이크|와이번|천상룡/, 'dragon', {}],
    [/히드라|다두사/, 'serpent', { heads: 3 }],
    [/웜/, 'serpent', { worm: 1 }],
    [/블러드 리치/, 'serpent', { leech: 1, col: '#8a1f2e' }],
    [/슬러지 리치/, 'serpent', { leech: 1, col: '#3f804c' }],
    [/파이톤/, 'serpent', { col: '#3f804c' }],
    [/라미아/, 'serpent', { col: '#7c41a8' }],
    [/뱀장어|뱀/, 'serpent', { col: '#2c6440' }],
    [/고스트 레비아탄/, 'serpent', { fin: 1, col: '#8d9bb0' }],
    [/레비아탄/, 'serpent', { fin: 1, col: '#18357a' }],
    [/크라켄|옥토퍼스|스퀴드/, 'kraken', {}],
    [/젤리피시/, 'slime', { jelly: 1 }],
    [/슬라임|슬러지/, 'slime', {}],
    [/크랩|쉘/, 'bug', { crab: 1 }],
    [/스콜피온/, 'bug', { scorpion: 1 }],
    [/거미|스파이더/, 'bug', { spider: 1 }],
    [/토드/, 'bug', { toad: 1 }],
    [/크롤러|모스터/, 'bug', { crawler: 1 }],
    [/샤크/, 'fish', { shark: 1 }],
    [/아귀/, 'fish', { angler: 1 }],
    [/피쉬|파이크|괴물/, 'fish', {}],
    [/텀블러/, 'golem', { boulder: 1 }],
    [/배트|박쥐/, 'bird', { bat: 1, col: '#352322' }],
    [/버터플라이|페어리|스프라이트/, 'bird', { butterfly: 1 }],
    [/엔트|트리거/, 'plant', { tree: 1 }],
    [/스포어/, 'plant', { shroom: 1 }],
    [/블룸|아네모네/, 'plant', { flower: 1 }],
    [/덩굴|해초/, 'plant', { vine: 1 }],
    [/부시/, 'plant', { bush: 1 }],
    [/아틀란티스의 심장|파괴신|아페이론/, 'core', {}],
    [/가고일/, 'golem', { gargoyle: 1 }],
    [/엘리멘탈|임프|토네이도|폭포 정령|아쿠아 스피릿|수정 정령/, 'ghost', { elemental: 1 }],
    [/트롤|예티|자이언트|키클롭스|미노타우로스|티폰/, 'brute', {}],
    [/골렘|오토마톤|자동인형|봇|수호자|가디언|가드|파수꾼 골렘/, 'golem', {}],
    [/망령|유령|영혼|팬텀|레이스|스펙터|환영|화신|미라지|타락한 구름|유충/, 'ghost', {}]
  ];
  // monsters drawn by the character rig, with their look
  var HUMAN = [
    [/고스트 파이럿/, { skin: '#6fe4dc', cloth: '#263042', hat: '#141a26', hatType: 'tricorne', spirit: 1, weapon: 'sword', glowEye: '#6fe4dc', torso: 'coat' }],
    [/고블린/, { skin: '#5c9e56', cloth: '#4a302a', hood: '#352322', weapon: 'dagger', small: 1 }],
    [/오크/, { skin: '#3f804c', cloth: '#352322', bare: 1, helm: '#56657e', helmType: 'horned', weapon: 'axe', big: 1 }],
    [/트로글다이트/, { skin: '#2c6440', cloth: '#1e4a32', bare: 1, weapon: 'spear', glowEye: '#bfe08e' }],
    [/고트맨/, { skin: '#9a6c52', cloth: '#4a302a', bare: 1, horns: '#d8ae88', fur: '#7d5442', weapon: 'axe' }],
    [/하피/, { skin: '#b98a68', cloth: '#7d5442', race: 'skyfolk', hs: 3, glowEye: '#ffd36b' }],
    [/세이렌(?!의 유충)|네레이드/, { skin: '#6fe4dc', cloth: '#17787e', race: 'merfolk', hs: 3, orb: '#bff8ff', weapon: 'staff' }],
    [/수호천사|실피드|아이올로스|이리스/, { skin: '#f2cfa8', cloth: '#f4f7fa', race: 'skyfolk', halo: 1, robe: 1, weapon: 'sword', spirit: 1 }],
    [/데스나이트/, { skin: '#d6dee7', cloth: '#141a26', torso: 'plate', metal: '#141a26', helm: '#141a26', helmType: 'horned', glowEye: '#ef5a45', cape: '#561424', weapon: 'sword' }],
    [/크리스탈 나이트/, { skin: '#b067d4', cloth: '#7c41a8', torso: 'plate', metal: '#b067d4', helm: '#b067d4', helmType: 'great', weapon: 'sword', shield: 1, shieldCol: '#7c41a8' }],
    [/유령 왕실 기사|로열 가드 언데드/, { skin: '#6fe4dc', cloth: '#425068', torso: 'plate', metal: '#8d9bb0', helm: '#8d9bb0', helmType: 'great', spirit: 1, weapon: 'sword', shield: 1 }],
    [/친위대|궁전|왕궁/, { skin: '#e0a982', cloth: '#f4f7fa', torso: 'plate', metal: '#d6dee7', helm: '#ffd36b', plume: '#c4323a', weapon: 'spear' }],
    [/파수꾼/, { skin: '#b77a5c', cloth: '#352322', torso: 'leather', mask: '#263042', weapon: 'spear' }],
    [/스켈레톤/, { skin: '#d6dee7', cloth: '#263042', bare: 1, glowEye: '#6fe4dc', weapon: 'sword', shield: 1, shieldCol: '#4a302a', bald: 1 }],
    [/좀비/, { skin: '#86bf68', cloth: '#425068', glowEye: '#ef5a45', bald: 1 }],
    [/미라 왕족/, { skin: '#d8ae88', cloth: '#d8ae88', wraps: 1, glowEye: '#ffd36b', crown: '#ffd36b', bald: 1 }],
    [/컬티스트|이단자|사제|빙결의 사제/, { skin: '#b0bccb', cloth: '#1e1030', hood: '#141a26', robe: 1, glowEye: '#b067d4', weapon: 'book' }],
    [/교관/, { skin: '#d6dee7', cloth: '#425068', torso: 'plate', metal: '#56657e', glowEye: '#ef5a45', weapon: 'sword', bald: 1 }],
    [/시민/, { skin: '#6fe4dc', cloth: '#425068', spirit: 1, hs: 1 }],
    [/스토커(?! 웜)/, { skin: '#b77a5c', cloth: '#141a26', hood: '#141a26', mask: '#141a26', glowEye: '#ef5a45', weapon: 'dagger' }],
    [/록 슬레이어/, { skin: '#9a6c52', cloth: '#7d5442', torso: 'plate', metal: '#9a6c52', helm: '#7d5442', weapon: 'goliath_hammer' }],
    [/스케어크로우/, { skin: '#d8ae88', cloth: '#7d5442', hat: '#b98a68', hatType: 'brim', glowEye: '#ff8a3d', wraps: 1, weapon: 'ceres_scythe' }],
    [/도둑|도적|소매치기|밀수꾼|도굴꾼|파괴범|용병/, { skin: '#e0a982', cloth: '#352322', hood: '#263042', mask: '#263042', weapon: 'dagger' }]
  ];
  var EYE = { fire: '#ffd36b', ice: '#bff8ff', poison: '#bfe08e', dark: '#ff6fc8', holy: '#fff0a8', water: '#7ab8ff', wind: '#f4f7fa', earth: '#ffb24a', crystal: '#ff6fc8', none: '#ef5a45' };
  function spec(cls) {
    if (specs[cls.name]) return specs[cls.name];
    var n = cls.name, el = cls.element, sp = { body: cls.body, el: el, col: cls.palette[0], acc: cls.palette[1], dark: cls.palette[2], eye: EYE[el] || '#ef5a45', seed: cls.seed >>> 0 };
    for (var h = 0; h < HUMAN.length; h++) if (HUMAN[h][0].test(n)) { sp.body = 'rig'; sp.look = HUMAN[h][1]; break; }
    if (sp.body !== 'rig') for (var i = 0; i < RULES.length; i++) if (RULES[i][0].test(n)) { sp.body = RULES[i][1]; for (var k in RULES[i][2]) sp[k] = RULES[i][2][k]; break; }
    if (sp.body === 'humanoid' || sp.body === 'undead') { sp.body = 'rig'; sp.look = { skin: cls.palette[1], cloth: cls.palette[2], hood: cls.palette[2], weapon: 'dagger', glowEye: sp.eye }; }
    if (sp.body === 'titan') sp.body = 'brute';
    if (el === 'none' && sp.body === 'ghost') { sp.col = '#8d9bb0'; sp.eye = '#6fe4dc'; }
    if (el === 'none' && sp.body === 'slime') sp.col = /스톤|록/.test(n) ? '#6f7e96' : /플랜트/.test(n) ? '#3f804c' : /타임/.test(n) ? '#3f80e0' : '#5c9e56';
    if (el !== 'none' && !RULES.some(function (r) { return r[0].test(n) && r[2].col; })) sp.col = cls.palette[0];
    if (/아이스|프로스트|스노우|블리자드|빙결|글레이셜/.test(n)) sp.frost = 1;
    if (/라바|마그마|파이어|볼케이노|인페르노|썬 파이어|스미스|포지/.test(n)) sp.lava = 1;
    if (/크리스탈|수정|프리즘|레인보우|결정|루미너스/.test(n)) sp.crystal = 1;
    if (/모스|이끼|덩굴|레이크/.test(n)) sp.moss = 1;
    if (/골렘|가고일/.test(n) && el === 'none') sp.col = /오닉스|블랙/.test(n) ? '#263042' : /라이트|로열|선가드/.test(n) ? '#d6dee7' : '#6f7e96';
    if (/오토마톤|자동인형|봇/.test(n)) { sp.metal = 1; sp.col = /브라스|고대/.test(n) ? '#c2662f' : '#8d9bb0'; }
    return (specs[cls.name] = sp);
  }

  // ---------------- body drawers: (x, P, W, H, anim, i, n) at the final pixel size ----------------
  // wind-up / recoil (-), strike (+); the first strike frame overshoots (a > 1): pounce peak, hop apex, slam impact
  function atkK(anim, i) { return anim === 'atk' ? [-0.3, -0.6, -0.85, -1, 1.2, 1, 0.7, 0.4, 0.1][i] : anim === 'hurt' ? [-1.3, -1, -0.6, -0.25][i] : 0; }
  function dust(x, X, Y, n, u, col) { for (var d = 0; d < n; d++) rc(x, X + (d - n / 2) * 2.5 * u, Y - ((d * 7) % 5) * u, 2 * u, 2 * u, d % 2 ? col : '#cfc6b4'); } // impact debris
  // crystal or ice shard: a lit facet and a shaded facet meeting at the spine
  function shard(x, b, len, ang, c1, c2) {
    var w = len * 0.28, dx = Math.cos(ang), dy = Math.sin(ang), nx = -dy, ny = dx, tp = [b[0] + dx * len, b[1] + dy * len];
    poly(x, [b[0] + nx * w, b[1] + ny * w, tp[0], tp[1], b[0] - nx * w, b[1] - ny * w], c2);
    poly(x, [b[0] + nx * w, b[1] + ny * w, tp[0], tp[1], b[0] + nx * w * 0.05, b[1] + ny * w * 0.05], c1);
  }
  // rolling boulder (rock pacer, tumbler): stone plates around a dark core turning as it rolls, eyes glowing from a crack
  function boulder(x, P, W, H, anim, i, n) {
    var gy = H + 1, u = H / 30, f = i / n, t = f * 6.283, a = atkK(anim, i), walk = anim === 'walk', M = ramp(P.col), MB = ramp(S().shade(P.col, -0.4)), k, hurt = anim === 'hurt' ? -a : 0;
    SEP = true;
    var r = H * 0.46, sq = anim === 'idle' ? Math.sin(t) * 0.03 : a < 0 ? -a * 0.08 : a > 1 ? -0.1 : 0, rx = r * (1 + sq), ry = r * (1 - sq);
    var cx = W / 2 + (a > 0 ? a * H * 0.1 : a * H * 0.05) - hurt * 2 * u, cy = gy - ry - (a > 0.9 && a < 1.1 ? H * 0.06 : 0) - hurt * u;
    var roll = walk ? f * 6.283 : a > 0 ? a * 2.4 : a < 0 ? a * 0.5 : Math.sin(t) * 0.05;
    blob(x, cx, cy, rx * 0.86, ry * 0.86, MB, null, 1); // dark core between the plates
    for (k = 0; k < 7; k++) { var an = roll + k * 0.898; box(x, [cx + Math.cos(an) * rx * 0.58, cy + Math.sin(an) * ry * 0.58], rx * 0.46, ry * 0.4, an + 1.571, M, 1); }
    box(x, [cx + Math.cos(roll) * rx * 0.05, cy + Math.sin(roll) * ry * 0.05], rx * 0.5, ry * 0.42, roll, M, 1); // face plate
    var ex = cx + rx * 0.45, ey = cy - ry * 0.12; // the crack it peers out of faces forward whatever the roll
    rc(x, ex - rx * 0.34, ey - u, rx * 0.62, Math.max(2, 2.4 * u), '#06070d');
    if (BLINK) rc(x, ex - rx * 0.25, ey, rx * 0.4, 1, S().shade(P.eye, -0.4));
    else { rc(x, ex - rx * 0.26, ey - u * 0.4, Math.max(2, 1.6 * u), Math.max(1, 1.2 * u), P.eye); rc(x, ex + rx * 0.04, ey - u * 0.4, Math.max(2, 1.6 * u), Math.max(1, 1.2 * u), P.eye); px(x, ex + rx * 0.04, ey - u * 0.4, '#fff0a8'); }
    if (walk || a > 0) for (k = 0; k < 3; k++) px(x, cx - rx - k * 2 * u, gy - 1 - ((i + k) % 3) * u, k % 2 ? M.sd : '#cfc6b4'); // grit thrown behind
    if (a > 1) dust(x, cx + rx, gy - 1, 6, u, M.dk);
  }
  // toad: a squat warty body on folded hind legs, bulging eyes on top, a wide mouth and a throat sac; it hops when it
  // walks, puffs up, then lashes its tongue
  function toad(x, P, W, H, anim, i, n) {
    var u = H / 20, gy = H + 1, f = i / n, t = f * 6.283, walk = anim === 'walk', a = atkK(anim, i), M = ramp(P.col), MB = ramp(S().shade(P.col, -0.3)), bel = S().shade(P.col, 0.35), k;
    var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? -a : 0;
    var hop = walk ? Math.max(0, Math.sin(t)) : 0, crouch = walk ? Math.max(0, -Math.sin(t)) * 0.6 : up * 0.5;
    var tx = W * 0.44 + (walk ? Math.cos(t) * H * 0.04 : 0) - recoil * 2 * u, ty = gy - H * 0.3 - hop * H * 0.22 + crouch * H * 0.05 + recoil * u;
    var tilt = walk ? -hop * 0.25 : -up * 0.1 + hit * 0.08, tc = Math.cos(tilt), ts = Math.sin(tilt);
    function B(dx, dy) { return [tx + dx * tc - dy * ts, ty + dx * ts + dy * tc]; }
    var fh = B(-H * 0.28, H * 0.06), fk = hop ? [fh[0] - H * 0.15, fh[1] + H * 0.18] : [fh[0] + H * 0.12 - 2 * u, fh[1] + H * 0.06], ff = hop ? [fk[0] - H * 0.2, fk[1] + H * 0.1] : [fh[0] - H * 0.12 - 2 * u, gy];
    tube(x, fh, fk, H * 0.2, H * 0.12, MB); tube(x, fk, ff, H * 0.1, H * 0.07, MB); blob(x, ff[0] - H * 0.04, ff[1] - u, H * 0.08, H * 0.03, MB); // far hind leg (stretched back in the air on a hop)
    tube(x, B(H * 0.2, H * 0.12), [B(H * 0.2, 0)[0] + H * 0.06 - 2 * u, gy], H * 0.08, H * 0.06, MB); // far arm
    blob(x, tx, ty, H * 0.42, H * 0.28, M, bel, 1); // body
    var hd = B(H * 0.24, -H * 0.1); blob(x, hd[0], hd[1], H * 0.24, H * 0.18, M, bel, 1); // head
    if (up > 0.3 || anim === 'idle' && Math.sin(t * 2) > 0.6) { var sac = up > 0.3 ? up : 0.4; blob(x, hd[0] + H * 0.06, hd[1] + H * 0.17, H * 0.14 * sac + H * 0.04, H * 0.11 * sac + H * 0.03, ramp('#e89ab0')); } // throat sac
    var mo = B(H * 0.12, -H * 0.04); for (k = 0; k < H * 0.3; k++) px(x, mo[0] + k, mo[1] + Math.round(Math.sin(k / (H * 0.3) * 3.1) * u * 0.8), MB.dk); // wide mouth line
    var hp2 = B(-H * 0.28, H * 0.06), kn2 = hop ? [hp2[0] - H * 0.15, hp2[1] + H * 0.18] : [hp2[0] + H * 0.12, hp2[1] + H * 0.06], ft2 = hop ? [kn2[0] - H * 0.2, kn2[1] + H * 0.1] : [hp2[0] - H * 0.12, gy];
    tube(x, hp2, kn2, H * 0.22, H * 0.13, M); tube(x, kn2, ft2, H * 0.11, H * 0.08, M); blob(x, ft2[0] - H * 0.04, ft2[1] - u, H * 0.09, H * 0.035, M); // near hind leg
    var sh = B(H * 0.22, H * 0.14); tube(x, sh, [sh[0] + H * 0.08, gy - u], H * 0.09, H * 0.07, M); blob(x, sh[0] + H * 0.1, gy - u, H * 0.06, H * 0.025, M); // near arm
    [[-0.04, MB], [0.12, M]].forEach(function (e) { var ec = B(H * (0.2 + e[0]), -H * 0.27); blob(x, ec[0], ec[1], H * 0.08, H * 0.075, e[1]); if (e[1] === M) { if (BLINK) rc(x, ec[0] - u, ec[1], 3 * u, 1, MB.dk); else { rc(x, ec[0] - u * 0.5, ec[1] - u, 2.5 * u, 2 * u, '#ffd36b'); rc(x, ec[0] - u * 0.5, ec[1] - u * 0.2, 2.5 * u, Math.max(1, u * 0.6), '#141a26'); } } }); // bulging eyes
    if (hit) { var tg0 = B(H * 0.4, -H * 0.03), len = H * (0.25 + hit * 0.75) * (a > 1 ? 1.1 : 1); tube(x, tg0, [tg0[0] + len, tg0[1] + H * 0.04], H * 0.07, H * 0.05, ramp('#e0607e')); blob(x, tg0[0] + len + H * 0.03, tg0[1] + H * 0.04, H * 0.06, H * 0.05, ramp('#ff9ab8')); } // tongue lash
  }
  function fl(a) { var o = []; for (var k = 0; k < a.length; k++) o.push(a[k][0], a[k][1]); return o; }
  function bez(p0, c1, c2, p3, m) { var o = []; for (var j = 0; j <= m; j++) { var q = j / m, w = 1 - q; o.push([w * w * w * p0[0] + 3 * w * w * q * c1[0] + 3 * w * q * q * c2[0] + q * q * q * p3[0], w * w * w * p0[1] + 3 * w * w * q * c1[1] + 3 * w * q * q * c2[1] + q * q * q * p3[1]]); } return o; }
  // snake head at p turned to angle d (half-height s), built from capsules so it turns with the neck: cranium, tapering
  // snout and a pale lower jaw that gapes by op; lip scales, a slit eye under a brow ridge, fangs when open, a forked
  // tongue flicking when shut; the lamia spreads a cobra hood behind it
  function shead(x, p, d, s, op, M, P, i, hood) {
    var c = Math.cos(d), sn = Math.sin(d), u = s / 2.2, k, JW = ramp(S().shade(P.col, 0.3));
    function R(dx, dy) { return [p[0] + dx * c - dy * sn, p[1] + dx * sn + dy * c]; }
    if (hood) { // a flared hood behind the head: dark rim, pale inner panel, two spectacle marks
      poly(x, fl([R(-s * 0.1, -s * 0.8), R(-s * 1.0, -s * 1.15), R(-s * 1.9, -s * 0.3), R(-s * 2.1, s * 1.2), R(-s * 1.3, s * 2.2), R(-s * 0.3, s * 1.3)]), S().shade(P.col, -0.18));
      poly(x, fl([R(-s * 0.5, -s * 0.45), R(-s * 1.15, -s * 0.65), R(-s * 1.65, s * 0.2), R(-s * 1.6, s * 1.3), R(-s * 0.7, s * 1.2)]), S().shade(P.col, 0.3));
      for (k = 0; k < 2; k++) { var hm = R(-s * (0.95 + k * 0.4), s * (0.05 + k * 0.75)); rc(x, hm[0] - 1, hm[1] - 1, 3, 3, '#141a26'); px(x, hm[0], hm[1], '#ffd36b'); }
    }
    if (op > 0.15) poly(x, fl([R(-s * 0.2, s * 0.2), R(s * 1.5, s * 0.15), R(s * 1.3, s * (0.3 + op * 1.1)), R(-s * 0.1, s * 0.6)]), '#7a1c2c'); // mouth
    tube(x, R(-s * 0.45, s * 0.4), R(s * 1.3, s * (0.32 + op * 1.1)), s * 0.8, s * 0.45, JW); // lower jaw
    tube(x, R(-s * 0.55, -s * 0.12), R(s * 0.55, -s * 0.08), s * 1.5, s * 1.3, M); // cranium
    tube(x, R(s * 0.45, -s * 0.08), R(s * 1.55, s * 0.05), s * 1.2, s * 0.72, M); // snout
    for (k = 0; k < 4; k++) { var ls = R(s * (0.05 + k * 0.38), s * 0.42); px(x, ls[0], ls[1], JW.li); } // lip scales
    if (op > 0.3) for (k = 0; k < 2; k++) { var fx = s * (1.25 - k * 0.4); poly(x, fl([R(fx - u * 0.6, s * 0.3), R(fx + u * 0.6, s * 0.3), R(fx + u * 0.2, s * (0.35 + 0.55 * op))]), '#f4f7fa'); } // fangs
    else if (i % 4 < 2) { var t0 = R(s * 1.5, s * 0.3), t1 = R(s * 2.2, s * 0.32); tube(x, t0, t1, 1, 1, ramp('#c4323a')); px(x, t1[0] + u * 0.6, t1[1] - u * 0.5, '#c4323a'); px(x, t1[0] + u * 0.6, t1[1] + u * 0.6, '#c4323a'); } // tongue
    poly(x, fl([R(-s * 0.1, -s * 0.72), R(s * 0.85, -s * 0.62), R(s * 0.55, -s * 0.42), R(s * 0.05, -s * 0.5)]), S().shade(P.col, -0.3)); // brow ridge
    var e = R(s * 0.4, -s * 0.28), es = Math.max(2, Math.round(s * 0.5));
    if (BLINK) rc(x, e[0] - es / 2, e[1], es + 1, 1, '#141a26'); else { rc(x, e[0] - es / 2, e[1] - es / 2, es, es, P.eye === '#ef5a45' ? '#ffd36b' : P.eye); rc(x, e[0], e[1] - es / 2, 1, es, '#141a26'); if (es > 2) px(x, e[0] - es / 2, e[1] - es / 2, '#fff0a8'); }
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
  // membrane wing from the shoulder sh (span len, spread sp: -1 down-stroke .. 1 raised): upper arm and forearm, four
  // finger spars fanning down and back from the wrist, membrane panels between them with a scalloped trailing edge,
  // the last panel running back to the body at att; a hooked thumb claw on the wrist
  function dwing(x, sh, len, sp, MBn, MW, att) {
    var A1 = 3.9 + sp * 0.5, A2 = 3.45 + sp * 0.45, el = [sh[0] + Math.cos(A1) * len * 0.3, sh[1] + Math.sin(A1) * len * 0.3], wr = [el[0] + Math.cos(A2) * len * 0.34, el[1] + Math.sin(A2) * len * 0.34], tips = [], k;
    for (k = 0; k < 4; k++) { var fa = A2 - 0.2 - k * (0.42 + sp * 0.06), fln = len * [0.62, 0.56, 0.47, 0.37][k]; tips.push([wr[0] + Math.cos(fa) * fln, wr[1] + Math.sin(fa) * fln]); }
    var edge = tips.concat([att]);
    poly(x, fl([sh, el, wr]), MW.li); // the leading edge
    for (k = 0; k < 4; k++) { var p0 = edge[k], p1 = edge[k + 1]; poly(x, fl([wr, p0, mix(mix(p0, p1, 0.5), wr, 0.22), p1]), k % 2 ? MW.sd : MW.b); } // membrane panels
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
      var fall = /폭포/.test(nm), cb = [cx - H * 0.05 + sw, gy - H * 0.05];
      tube(x, [cx, cy + H * 0.08], cb, H * 0.3, fall ? H * 0.5 : H * 0.1, WMt); // its water column; the waterfall spirit's flares into a cascade
      if (fall) for (k = 0; k < 5; k++) { var sx = cx - H * 0.14 + k * H * 0.07, so = (i * 3 + k * 5) % 10; for (var yy = Math.round(cy + H * 0.12); yy < gy - H * 0.06; yy++) { var wq = (yy - cy) / (gy - cy); if (((yy - so) % 10 + 10) % 10 < 6) px(x, sx + (sx - cx) * wq * 0.8 + sw * wq, yy, k % 2 ? '#bff8ff' : '#7ab8ff'); } } // streaks pouring down it
      tube(x, fe, fh, H * 0.09, H * 0.07, WMt); tube(x, [cx - H * 0.08, cy - H * 0.1], fe, H * 0.12, H * 0.1, WMt); // far arm
      blob(x, cx, cy - H * 0.02, H * 0.16, H * 0.2, WMt); blob(x, cx + H * 0.04, cy - H * 0.29, H * 0.1, H * 0.11, WL);
      var lash = hit > 0.2 ? bez(ne, [ne[0] + H * 0.25, ne[1] - H * 0.2], [ne[0] + H * 0.5, ne[1] + H * 0.15], [ne[0] + H * (0.45 + hit * 0.25), ne[1] + Math.sin(i) * u * 2], 6) : null;
      tube(x, [cx + H * 0.08, cy - H * 0.1], ne, H * 0.12, H * 0.1, WL);
      if (lash) { for (k = 0; k < 6; k++) tube(x, lash[k], lash[k + 1], H * (0.1 - k * 0.012), H * (0.1 - (k + 1) * 0.012), WL); for (k = 0; k < 6; k++) px(x, lash[6][0] + ((k * 7) % 5 - 2) * u, lash[6][1] - (k % 3) * u * 1.5, '#f4f7fa'); } // the water lash and its spray
      else tube(x, ne, nh, H * 0.1, H * 0.08, WL);
      if (up > 0.3) blob(x, nh[0], nh[1] - H * 0.03, H * 0.07 * up + 1, H * 0.07 * up + 1, WL); // a gathering orb
      for (k = 0; k < 3; k++) px(x, cx - H * 0.04 + k * H * 0.04, cy - H * 0.12 + (k % 2) * u * 2, '#f4f7fa'); // glints
      for (k = 0; k < 9; k++) { var fa = k / 9 * 6.283 + t, fr = H * 0.2; px(x, cx - H * 0.05 + Math.cos(fa) * fr, gy - H * 0.06 + Math.sin(fa) * fr * 0.25, k % 3 ? '#bff8ff' : '#f4f7fa'); } // foam ring at its base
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
  // walking tree: root legs that step, a bark trunk with a carved face (heavy brow, eyes glowing deep in their hollows, a
  // crack of a mouth that gapes when it roars), long branch arms with twig fingers and a crown of leaf clusters trailing
  // moss; it swings both arms up behind its head, then clubs them down on the ground in front
  function tree(x, P, W, H, anim, i, n) {
    var gy = H + 1, u = H / 24, f = i / n, t = f * 6.283, a = atkK(anim, i), walk = anim === 'walk', nm = P.name || '', k;
    var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? Math.min(1, -a) : 0;
    var cloud = /클라우드/.test(nm), giant = /트리거/.test(nm), TW = giant ? 1.15 : 1, bc = cloud ? '#8d9bb0' : giant ? '#4a302a' : '#7d5442', EC = cloud ? '#bff8ff' : giant ? '#ff6fc8' : '#ffd36b';
    var BK = ramp(bc), BF = ramp(S().shade(bc, -0.3));
    G.tex[matId(BK)] = 6; G.tex[matId(BF)] = 6;
    var LC = cloud ? ['#d6dee7', '#f4f7fa', '#b0bccb'] : giant ? ['#17787e', '#2aa8a8', '#6fe4dc'] : ['#2c6440', '#3f804c', '#5c9e56'];
    function lm(c2, sh) { var M2 = ramp(sh ? S().shade(c2, sh) : c2); if (!cloud) G.tex[matId(M2)] = 7; return M2; }
    var LM = LC.map(function (c2) { return lm(c2, 0); }), LD = LC.map(function (c2) { return lm(c2, -0.28); });
    var lean = 0.05 + hit * 0.22 - up * 0.16 - recoil * 0.14 + Math.sin(t) * 0.015, bob = walk ? Math.abs(Math.sin(t)) * u * 1.2 : 0;
    var c = Math.cos(lean), sn = Math.sin(lean), bx = W * 0.36 + (walk ? Math.sin(t) * u * 0.5 : 0) - recoil * u * 2, hip = [bx, gy - H * 0.25 - bob];
    function T(dx, dy) { return [hip[0] + dx * c - dy * sn, hip[1] + dx * sn + dy * c]; } // trunk frame, dy up the trunk is negative
    var sway = Math.sin(t - 0.7) * u * 1.2 - up * u * 2 + hit * u * 3, cc = T(sway, -H * 0.68); // the crown lags behind the trunk
    function crown(L, D) { for (var q = 0; q < L.length; q++) { var b = L[q]; blob(x, cc[0] + b[0] * H * TW, cc[1] + b[1] * H, b[2] * H * TW, b[3] * H, D ? LD[q % 3] : LM[q % 3], null, 0); } }
    function arm(far) {
      var M = far ? BF : BK, sh = T(far ? -H * 0.05 : H * 0.07, -H * 0.3), sw = walk ? Math.sin(t + (far ? 0 : Math.PI)) : 0;
      var idle = [sh[0] + (far ? -0.06 : 0.16) * H + sw * H * 0.1, sh[1] + H * 0.36 + Math.sin(t + (far ? 1 : 0)) * u], hd = idle;
      if (up > 0) hd = mix(idle, [sh[0] - H * (far ? 0.16 : 0.08), sh[1] - H * 0.4], up);
      if (hit > 0) hd = mix(idle, [sh[0] + H * (far ? 0.44 : 0.54), gy - H * (far ? 0.07 : 0.03)], hit);
      if (recoil > 0) hd = mix(idle, [sh[0] - H * 0.12, sh[1] + H * 0.14], recoil);
      var el = ik(sh, hd, H * 0.28, H * 0.28, hit > 0.1 ? -1 : 1), ang = Math.atan2(hd[1] - el[1], hd[0] - el[0]);
      tube(x, sh, el, H * 0.11 * TW, H * 0.085 * TW, M); tube(x, el, hd, H * 0.085 * TW, H * 0.06 * TW, M);
      for (var q = -1; q <= 1; q++) { var fa = ang + q * (hit > 0.5 ? 0.8 : 0.55), fln = H * (q ? 0.1 : 0.13); tube(x, hd, [hd[0] + Math.cos(fa) * fln, hd[1] + Math.sin(fa) * fln], H * 0.045, 1, M); } // twig fingers
      if (!far) { var lt = mix(sh, el, 0.6); blob(x, lt[0], lt[1] - H * 0.04, H * 0.06 * TW, H * 0.045, LM[1], null, 0); } // a sprig on the arm
      return hd;
    }
    function leg(k2, M) {
      var side = k2 ? 1 : -1, root = T(side * H * 0.07, -H * 0.02);
      var ft = walk ? step(f + k2 * 0.5, bx + side * H * 0.08, H * 0.2, H * 0.07, gy) : [bx + side * H * 0.14 + (k2 ? hit * H * 0.08 : 0), gy, 0], fp = [ft[0], ft[1] - H * 0.04];
      var kn = ik(root, fp, H * 0.13, H * 0.13, side > 0 ? -1 : 1);
      tube(x, root, kn, H * 0.14 * TW, H * 0.11 * TW, M); tube(x, kn, fp, H * 0.11 * TW, H * 0.09 * TW, M);
      for (var r = -1; r <= 1; r++) tube(x, [ft[0] + r * H * 0.03, fp[1]], [ft[0] + r * H * 0.1 + side * H * 0.02, ft[1] - (r ? 0 : H * 0.005)], H * 0.06, 1.5, M); // root toes splay over the ground
    }
    crown([[-0.27, 0.03, 0.17, 0.12], [0.26, 0.04, 0.16, 0.11], [0.02, -0.1, 0.22, 0.13], [-0.12, -0.14, 0.14, 0.1]], true);
    arm(true); leg(0, BF);
    tube(x, T(0, H * 0.02), T(0, -H * 0.3), H * 0.34 * TW, H * 0.27 * TW, BK); tube(x, T(0, -H * 0.3), T(sway * 0.3, -H * 0.56), H * 0.27 * TW, H * 0.18 * TW, BK); // trunk
    tube(x, T(sway * 0.3, -H * 0.5), T(-H * 0.16 + sway * 0.6, -H * 0.7), H * 0.08, H * 0.04, BK); tube(x, T(sway * 0.3, -H * 0.52), T(H * 0.18 + sway * 0.6, -H * 0.72), H * 0.08, H * 0.04, BK); // boughs into the crown
    leg(1, BK);
    crown([[-0.17, 0.07, 0.16, 0.11], [0.15, 0.07, 0.17, 0.11], [-0.04, -0.03, 0.19, 0.12], [0.31, -0.03, 0.11, 0.09], [-0.33, -0.05, 0.11, 0.09], [0.12, -0.12, 0.13, 0.09], [-0.1, -0.18, 0.12, 0.08]], false);
    if (giant) for (k = 0; k < 9; k++) { var bl = [cc[0] + ((k * 29) % 13 - 6) * H * 0.05 * TW, cc[1] + ((k * 17) % 7 - 4) * H * 0.04]; rc(x, bl[0], bl[1], 2, 2, k % 2 ? '#ff6fc8' : '#ffd36b'); px(x, bl[0], bl[1], '#fff0a8'); } // blossoms
    for (k = 0; k < 3; k++) { // moss (crystal prisms on the rainbow tree, wisps on the cloud tree) hanging from the crown
      var mb = [cc[0] + (k - 1) * H * 0.22 * TW, cc[1] + H * 0.14], ml = H * (0.1 + (k % 2) * 0.06);
      if (giant) shard(x, mb, ml * 0.8, Math.PI / 2 + Math.sin(t + k) * 0.1, '#bff8ff', '#6fe4dc');
      else tube(x, mb, [mb[0] + Math.sin(t + k * 2) * u * 1.5 - sway * 0.3, mb[1] + ml], cloud ? 2 : 1.6, 1, cloud ? LM[0] : LD[2]);
    }
    var big = H > 46, e1 = T(H * 0.02, -H * 0.4), e2 = T(H * 0.105, -H * 0.395);
    Z(1); tube(x, T(-H * 0.03, -H * 0.45), T(H * 0.145, -H * 0.425 + up * H * 0.01), H * 0.065, H * 0.05, BK); Z(0); // heavy brow ridge
    [e1, e2].forEach(function (e) { rc(x, e[0] - (big ? 2 : 1), e[1] - 1, big ? 4 : 3, big ? 3 : 2, '#160f12'); if (!BLINK && recoil < 0.5) { rc(x, e[0] - (big ? 1 : 0), e[1] - (big ? 1 : 0), 2, 1, EC); px(x, e[0], e[1] - (big ? 1 : 0), '#fff0a8'); } }); // eyes glowing deep in their hollows
    var m0 = T(0, -H * 0.3), m1 = T(H * 0.12, -H * 0.29);
    if (up > 0.4 || hit > 0) { rc(x, m0[0], m0[1] - u, m1[0] - m0[0] + 1, 2.5 * u, '#160f12'); for (k = 0; k < 3; k++) { px(x, m0[0] + 1 + k * 2 * u, m0[1] - u, '#d8ae88'); px(x, m0[0] + 2 + k * 2 * u, m0[1] + 1.4 * u, '#d8ae88'); } } // roaring, splintered teeth
    else for (k = 0; k <= 5; k++) { var mp = mix(m0, m1, k / 5); px(x, mp[0], mp[1] + (k % 2), '#160f12'); } // a jagged crack of a mouth
    var kh = T(-H * 0.07, -H * 0.12); rc(x, kh[0] - 1, kh[1] - 1, 2, 3, '#160f12'); px(x, kh[0] + 1, kh[1] - 1, BK.hi); // knot hole
    if (!cloud) for (k = 0; k < 6; k++) { var ms = T(-H * (0.13 - (k % 3) * 0.02), -H * (0.16 + k * 0.025)); px(x, ms[0], ms[1], k % 2 ? '#5c9e56' : '#86bf68'); } // moss up the shaded side
    Z(1); var hand = arm(false); Z(0);
    if (hit > 0.9 && a > 1) { dust(x, hand[0], gy - u, 7, u, bc); for (k = 0; k < 4; k++) rc(x, hand[0] - H * 0.15 + k * H * 0.1, gy, H * 0.06, 1, '#160f12'); } // the ground cracks under the blow
    if (recoil > 0 || a > 0.5 || up > 0.8) for (k = 0; k < 6; k++) { var lf = [cc[0] + ((k * 37) % 13 - 6) * H * 0.05, cc[1] + H * 0.12 + ((k * 11 + i * 5) % 9) * u * 1.5]; px(x, lf[0], lf[1], LC[k % 3]); px(x, lf[0] + 1, lf[1] + 1, LC[(k + 1) % 3]); } // leaves shaken loose
    if (cloud && (walk || a)) speed(x, cc[0] - H * 0.3, cc[1] - H * 0.05, H * 0.2, 2 * u);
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
  // vines: a knot of roots and stalks that sway, curl into tendrils and sprout leaves; the main stalk ends in a head that
  // splits into a toothed maw (a seed pod on the tangled vine, a blood-red bud on the thorn vine, a spotted bladder among
  // kelp blades on the seaweed); it rears back, then whips the head out at full length
  function vine(x, P, W, H, anim, i, n) {
    var gy = H + 1, u = H / 24, f = i / n, t = f * 6.283, a = atkK(anim, i), walk = anim === 'walk', nm = P.name || '', k, q;
    var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? Math.min(1, -a) : 0;
    var thorn = /가시/.test(nm), sea = /해초/.test(nm), VM = ramp(sea ? '#5c9e56' : thorn ? '#1e4a32' : '#3f804c'), VB = ramp(sea || !thorn ? '#2c6440' : '#143226');
    var bx = W * 0.3 + (walk ? Math.sin(t * 2) * u * 0.6 : 0);
    var hd = [bx + H * (0.24 - up * 0.3 + hit * 0.82) - recoil * H * 0.1 + Math.sin(t) * u * 1.5, gy - H * (0.74 + up * 0.12 - hit * 0.3 - recoil * 0.1) + Math.cos(t * 0.5) * u];
    if (sea) for (k = 0; k < 3; k++) { // kelp blades behind, waving in the current, air bladders along them
      var fb = [bx + (k - 1) * H * 0.13, gy - H * 0.02], FP = [];
      for (q = 0; q <= 7; q++) FP.push([fb[0] + Math.sin(t - q * 0.8 + k * 2) * H * 0.05 * q / 7 + (k - 1) * H * 0.05 * q / 7, fb[1] - H * (0.5 + (k % 2) * 0.12) * q / 7]);
      ribbon(x, FP, H * 0.05, k === 1 ? '#3f804c' : '#2c6440');
      for (q = 2; q < 7; q += 3) blob(x, FP[q][0], FP[q][1], H * 0.03 + 0.5, H * 0.03 + 0.5, ramp('#bfe08e'), null, 0);
    } else { // two lesser stalks behind, curling into tendrils
      var s1 = [bx - H * 0.22 + Math.sin(t + 1) * u * 1.5, gy - H * (0.5 + up * 0.05)], s2 = [bx + H * 0.08 + Math.sin(t + 2) * u * 1.5, gy - H * (0.42 + up * 0.05)];
      var B1 = stalk(x, [bx - H * 0.05, gy - H * 0.03], s1, [bx - H * 0.1, gy - H * 0.2], [s1[0] + H * 0.1, s1[1] + H * 0.15], H * 0.07, H * 0.035, VB, 6); curl(x, s1, -2.4 + Math.sin(t) * 0.2, H * 0.05, VB);
      var B2 = stalk(x, [bx + H * 0.02, gy - H * 0.03], s2, [bx + H * 0.12, gy - H * 0.16], [s2[0] - H * 0.05, s2[1] + H * 0.14], H * 0.065, H * 0.03, VB, 6); curl(x, s2, -1 + Math.sin(t + 1) * 0.2, H * 0.045, VB);
      if (!thorn) { leafP(x, B1[3], Math.PI + 0.6, H * 0.12, H * 0.035, '#1e4a32', null); leafP(x, B2[3], -0.4, H * 0.11, H * 0.035, '#1e4a32', null); }
    }
    for (k = 0; k < 4; k++) tube(x, [bx + (k - 1.5) * H * 0.07, gy - H * 0.04], [bx + (k - 1.5) * H * 0.16 + (walk ? Math.sin(t * 2 + k) * u : 0), gy], H * 0.06, 1.5, k % 2 ? VB : VM); // roots
    blob(x, bx, gy - H * 0.05, H * 0.12, H * 0.06, VM, null, 0); // the knot the stalks grow from
    var c1 = mix([bx - H * 0.12, gy - H * 0.36], mix([bx, gy], hd, 0.33), hit), c2 = mix([hd[0] - H * 0.3 * (1 - up * 0.5), hd[1] + H * 0.26], mix([bx, gy], hd, 0.72), hit);
    var MP = stalk(x, [bx, gy - H * 0.04], hd, c1, c2, H * 0.11, H * 0.06, VM, 10);
    if (thorn) { spikes(x, MP, function (k2) { return H * (0.055 - k2 * 0.003); }, function () { return H * 0.08; }, '#d8ae88', 1, 9, 2); spikes(x, MP.slice().reverse(), function (k2) { return H * (0.03 + k2 * 0.003); }, function () { return H * 0.07; }, '#d8ae88', 2, 9, 2); for (k = 1; k < 5; k += 2) spikes(x, B1, function () { return H * 0.03; }, function () { return H * 0.05; }, '#b98a68', k, k + 1, 1); } // thorns
    else if (sea) for (q = 3; q < 9; q += 3) blob(x, MP[q][0], MP[q][1] - H * 0.02, H * 0.035 + 0.5, H * 0.035 + 0.5, ramp('#bfe08e'), null, 0);
    else { leafP(x, MP[3], Math.PI + 0.9, H * 0.14, H * 0.04, '#3f804c', '#1e4a32'); leafP(x, MP[6], -0.9, H * 0.13, H * 0.04, '#3f804c', '#1e4a32'); }
    var d = Math.atan2(MP[10][1] - MP[8][1], MP[10][0] - MP[8][0]), cd = Math.cos(d), sd = Math.sin(d), s = H * 0.13;
    function R(dx, dy) { return [hd[0] + dx * cd - dy * sd, hd[1] + dx * sd + dy * cd]; }
    var op = hit > 0 ? 0.9 + 0.1 * Math.sin(i) : up > 0.5 ? 0.45 : recoil > 0 ? 0.3 : 0.08 + Math.max(0, Math.sin(t * 2)) * 0.12;
    if (thorn) for (k = -1; k <= 1; k++) leafP(x, R(-s * 0.4, 0), d + Math.PI + k * 0.7, s * 1.2, s * 0.28, '#1e4a32', null); // sepals
    else if (sea) for (k = -1; k <= 1; k++) { var FQ = [], fq0 = R(-s * 0.5, 0); for (q = 0; q <= 4; q++) FQ.push([fq0[0] + Math.cos(d + Math.PI + k * 0.6) * s * 0.45 * q + Math.sin(t - q + k) * u, fq0[1] + Math.sin(d + Math.PI + k * 0.6) * s * 0.45 * q]); ribbon(x, FQ, s * 0.3, '#3f804c'); } // a crown of blades
    else for (k = -1; k <= 1; k += 2) leafP(x, R(-s * 0.3, 0), d + Math.PI + k * 0.9, s * 1.1, s * 0.3, '#2c6440', '#1e4a32');
    var MQ = []; for (k = 0; k < 12; k++) { var mq = R(s * 0.2 + Math.cos(k / 12 * 6.283) * s * 0.8, Math.sin(k / 12 * 6.283) * s * (0.15 + op * 0.55)); MQ.push(mq[0], mq[1]); }
    fpoly(x, MQ, ['#561424', '#2e0b14', '#160f12']); // the maw, showing between the jaws
    var HC = thorn ? '#8a1f2e' : '#86bf68', HL = thorn ? '#561424' : sea ? '#3f804c' : '#5c9e56', lj = R(s * 0.1, s * (0.3 + op * 0.45)), uj = R(s * 0.05, -s * (0.3 + op * 0.45));
    blob(x, lj[0], lj[1], s * 0.85, s * 0.48, ramp(HL), null, 0); blob(x, uj[0], uj[1], s, s * 0.6, ramp(HC), null, 0); // lower and upper jaw
    if (op > 0.25) for (k = 0; k < 4; k++) { var tt = R(-s * 0.2 + k * s * 0.3, -s * (0.3 + op * 0.45) + s * 0.55), bt = R(-s * 0.1 + k * s * 0.3, s * (0.3 + op * 0.45) - s * 0.42); px(x, tt[0], tt[1], '#f4f7fa'); px(x, bt[0], bt[1], '#f4f7fa'); } // teeth
    if (thorn) for (k = 0; k < 3; k++) { var pe = R(-s * 0.5 + k * s * 0.45, -s * (0.55 + op * 0.45)); px(x, pe[0], pe[1], '#c4323a'); } // petal edges
    else for (k = 0; k < 3; k++) { var sp2 = R(-s * 0.4 + k * s * 0.4, -s * (0.45 + op * 0.45) - (k % 2)); px(x, sp2[0], sp2[1], sea ? '#7c41a8' : '#bfe08e'); } // spots
    if (sea && hit > 0) for (k = 0; k < 5; k++) { var bb = R(s * (1.1 + k * 0.35), ((k * 5) % 7 - 3) * u); px(x, bb[0], bb[1], k % 2 ? '#bfe08e' : '#86bf68'); } // toxic bubbles
    if (hit > 0.9) speed(x, hd[0] - s * 1.4, hd[1], H * 0.3, 2.5 * u);
  }
  // slimes: a dome of jelly that spreads where it sits, a wobbling peak, a sheen on top and light pooling low inside,
  // bubbles drifting up, a face; it hops with squash and stretch, crouches trembling, then launches itself mouth first and
  // splats. Variants wear their element: ice spikes, a cooling crust over molten seams, stone plates, a sprout, a clock
  // ticking in its belly, sludge lumps and swallowed junk.
  function slime(x, P, W, H, anim, i, n) {
    var gy = H + 1, u = H / 20, f = i / n, t = f * 6.283, a = atkK(anim, i), walk = anim === 'walk', nm = P.name || '', k;
    var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? Math.min(1, -a) : 0;
    var frost = /프로스트/.test(nm), lava = /라바/.test(nm), stone = /스톤/.test(nm), time = /타임/.test(nm), plant = /플랜트/.test(nm), sludge = /슬러지/.test(nm);
    var M = lava ? lined(ramp('#ff8a3d'), '#ffd36b') : ramp(P.col);
    var lift = 0, sq = 1 + Math.sin(t * 2) * 0.05, lean = 0, jx = 0, fly = a > 1; // the first strike frame is the leap itself
    if (walk) { var p = (f * 2) % 1; if (p < 0.2) sq = 1 - p / 0.2 * 0.22; else if (p < 0.75) { var q = (p - 0.2) / 0.55; lift = Math.sin(q * Math.PI) * H * 0.22; sq = 1 + 0.16 * Math.abs(Math.cos(q * Math.PI)); lean = (0.5 - q) * 0.3; } else sq = 0.78 + (p - 0.75) / 0.25 * 0.22; }
    if (up > 0) { sq = 1 - up * 0.3; jx = (i % 2 ? 1 : -1) * up * u * 0.8; }
    if (hit > 0) { if (fly) { lift = H * 0.14; sq = 0.85; } else sq = 0.72 + (1 - hit) * 0.28; }
    if (recoil > 0) { sq = 1 - recoil * 0.25; jx = -recoil * u * 2; }
    var rx = H * 0.5 / Math.sqrt(sq) * (fly ? 1.2 : 1), ry = H * 0.42 * sq, cx = W * 0.5 + hit * H * 0.32 + jx, cy = gy - ry - lift;
    var nub = [cx - Math.sin(t * 2 - 0.8) * u * 1.2 - lean * H * 0.3 - (fly ? H * 0.12 : 0), cy - ry * 0.82];
    if (lift < u) blob(x, cx, gy - H * 0.08, rx * 0.86, H * 0.09, M, null, 0); // a flat foot where it sits
    blob(x, cx, cy, rx, ry, M, null, 0); blob(x, nub[0], nub[1], rx * 0.3, ry * 0.32, M, null, 0); // body and a wobbling peak
    if (sludge) for (k = 0; k < 4; k++) { var la = -2.7 + k * 1.15; blob(x, cx + Math.cos(la) * rx * 0.82, cy + Math.sin(la) * ry * 0.8, rx * 0.22, ry * 0.2, M, null, 0); } // lumps
    for (var X2 = Math.round(cx - rx * 0.48); X2 <= cx + rx * 0.55; X2++) { var dxn = (X2 - cx - rx * 0.03) / (rx * 0.62); px(x, X2, cy + ry * 0.76 * Math.sqrt(Math.max(0, 1 - dxn * dxn)), M.li); } // light pooling low inside the jelly
    for (k = 0; k < 3; k++) { var bq = ((i + k * 4) % 10) / 10; px(x, cx - rx * 0.4 + k * rx * 0.28, cy + ry * 0.5 - bq * ry * 1.1, M.li); } // bubbles
    if (time) { // a clock ticking in its belly
      var tc = [cx - rx * 0.22, cy + ry * 0.12], cr = Math.min(rx, ry) * 0.42, h1 = t * 0.5, h2 = t * 3;
      var nr = Math.max(12, Math.round(cr * 6.283)), tk = Math.max(1, Math.round(nr / 12)); for (k = 0; k < nr; k++) px(x, tc[0] + Math.cos(k / nr * 6.283) * cr, tc[1] + Math.sin(k / nr * 6.283) * cr, k % tk ? '#ffd36b' : '#fff0a8'); // a gold dial
      for (k = 1; k < 4; k++) { px(x, tc[0] + Math.cos(h2) * cr * k / 4, tc[1] + Math.sin(h2) * cr * k / 4, '#f4f7fa'); if (k < 3) px(x, tc[0] + Math.cos(h1) * cr * k / 4, tc[1] + Math.sin(h1) * cr * k / 4, '#ffd36b'); }
    }
    if (sludge) { var jb = [cx - rx * 0.42, cy + ry * 0.3]; rc(x, jb[0], jb[1], rx * 0.3, 1, '#d6dee7'); [[-1, -1], [-1, 1], [0, -1], [0, 1]].forEach(function (o) { px(x, jb[0] + (o[0] ? -1 : rx * 0.3), jb[1] + o[1], '#d6dee7'); }); for (k = 0; k < 3; k++) rc(x, cx + (k - 1) * rx * 0.7, cy + ry * 0.35, 1, ry * 0.25 + ((i + k * 3) % 6) * u * 0.5, M.sd); } // a swallowed bone, drips
    if (stone) { SEP = true; var SR = ramp('#6f7e96'); G.tex[matId(SR)] = 3; box(x, [cx - rx * 0.45, cy - ry * 0.55], rx * 0.3, ry * 0.25, -0.4, SR, 0); box(x, [cx + rx * 0.05, cy - ry * 0.85], rx * 0.32, ry * 0.2, 0.1, SR, 0); box(x, [cx - rx * 0.78, cy - ry * 0.05], rx * 0.2, ry * 0.28, -0.9, SR, 0); SEP = false; } // stone plates on its back
    if (lava) { SEP = true; var CR = lined(ramp('#352322'), '#ffb24a'); G.tex[matId(CR)] = 3; for (k = 0; k < 4; k++) { var ca = -2.5 + k * 0.55; box(x, [cx + Math.cos(ca) * rx * 0.62, cy + Math.sin(ca) * ry * 0.66], rx * 0.24, ry * 0.17, ca + Math.PI / 2, CR, 0); } SEP = false; } // a cooling crust
    if (frost) for (k = 0; k < 3; k++) { var fa = -Math.PI / 2 + (k - 1) * 0.6; shard(x, [cx + Math.cos(fa) * rx * 0.62, cy + Math.sin(fa) * ry * 0.82], H * (k === 1 ? 0.26 : 0.17), fa + (k - 1) * 0.2, '#f4f7fa', '#7ab8ff'); } // ice spikes
    if (plant) { var sb = [nub[0], nub[1] - ry * 0.22]; tube(x, sb, [sb[0] + u, sb[1] - H * 0.12], 1.5, 1, ramp('#2c6440')); leafP(x, [sb[0] + u, sb[1] - H * 0.1], -0.5 + Math.sin(t) * 0.15, H * 0.17, H * 0.055, '#86bf68', '#3f804c'); leafP(x, [sb[0] + u, sb[1] - H * 0.08], Math.PI + 0.6 + Math.sin(t + 1) * 0.15, H * 0.14, H * 0.05, '#5c9e56', '#2c6440'); rc(x, sb[0], sb[1] - H * 0.15, 2, 2, '#ff6fc8'); } // a sprout
    rc(x, cx + rx * 0.22, cy - ry * 0.64, rx * 0.3, Math.max(1, ry * 0.11), '#f4f7fa'); px(x, cx + rx * 0.62, cy - ry * 0.38, '#f4f7fa'); // sheen
    var big = H > 40, ey = cy - ry * 0.08, e1 = [cx + rx * 0.08, ey], e2 = [cx + rx * 0.5, ey + 1];
    if (recoil > 0.3) [e1, e2].forEach(function (e, j) { var s2 = j ? -1 : 1; px(x, e[0] - s2, e[1] - 1, '#141a26'); px(x, e[0], e[1], '#141a26'); px(x, e[0] - s2, e[1] + 1, '#141a26'); }); // squeezed shut
    else if (BLINK) { rc(x, e1[0] - 1, e1[1] + 1, 3, 1, '#141a26'); rc(x, e2[0] - 1, e2[1] + 1, 3, 1, '#141a26'); }
    else [e1, e2].forEach(function (e) { rc(x, e[0] - 1, e[1] - 1, big ? 3 : 2, big ? 4 : 3, '#141a26'); px(x, e[0] - (big ? 0 : 1), e[1] - 1, '#f4f7fa'); });
    if (up > 0.3 || hit > 0) { rc(x, e1[0] - 2, e1[1] - 3, 3, 1, '#141a26'); rc(x, e2[0] - 1, e2[1] - 3, 3, 1, '#141a26'); } // angry brows
    var mo = [(e1[0] + e2[0]) / 2, ey + ry * 0.3];
    if (fly || up > 0.6 || hit > 0.5) { rc(x, mo[0] - rx * 0.12, mo[1] - 1, rx * 0.26, ry * 0.22 + 1, '#2e0b14'); rc(x, mo[0] - rx * 0.05, mo[1] + ry * 0.12, rx * 0.12, 1, '#c4323a'); px(x, mo[0] - rx * 0.1, mo[1] - 1, '#f4f7fa'); px(x, mo[0] + rx * 0.08, mo[1] - 1, '#f4f7fa'); } // agape, tongue, little fangs
    else { px(x, mo[0] - 1, mo[1], '#141a26'); px(x, mo[0], mo[1] + 1, '#141a26'); px(x, mo[0] + 1, mo[1], '#141a26'); }
    if (lava) for (k = 0; k < 4; k++) px(x, cx + (k - 1.5) * rx * 0.4, cy - ry - ((i * 2 + k * 5) % 10) * u, k % 2 ? '#ffb24a' : '#fff0a8'); // embers
    if (frost) for (k = 0; k < 3; k++) px(x, cx + (k - 1) * rx * 0.9, cy - ry * 0.4 + ((i + k * 3) % 7) * u, '#f4f7fa');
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
  // first. Each species has its own build: the reef shark's tall dorsal, crescent tail and black fin tips, the mountain
  // shark's stone plates, the frost pike's long jaws and ice spines, the blind abyss fish's fangs and lights, the angler's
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
    var cx = W * 0.48 + hit * H * 0.3 - up * H * 0.05 - recoil * H * 0.1, cy = gy - H * 0.55 + Math.sin(t) * u, amp = H * (walk ? 0.07 : 0.045), sp = [];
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
    if (shark && !mtn) { var tt = top(5); px(x, tt[0] - H * 0.08, tt[1] - H * 0.3, '#141a26'); } // a black fin tip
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
    if (hit > 0.9) { speed(x, sp[0][0] - H * 0.1, cy, H * 0.35, 3 * u); for (k = 0; k < 4; k++) rc(x, sp[0][0] - H * (0.2 + k * 0.08), cy + ((k * 5) % 4 - 2) * u, u * 1.5, u * 1.5, '#bff8ff'); } // wake
  }
  // cephalopods: a domed mantle of warty skin over a head with one great eye under a heavy lid (a bar of a pupil), a
  // siphon, and eight arms that curl out from under the head and spread over the ground, suckers along the inside of
  // each curl, tips coiling; it rears two arms high over its head, then slams them down on whatever is in front. The
  // squid has a long arrow-finned mantle and shoots two club tentacles; the sky kraken is cloud-pale with lightning in it.
  function kraken(x, P, W, H, anim, i, n) {
    var gy = H + 1, u = H / 30, f = i / n, t = f * 6.283, a = atkK(anim, i), walk = anim === 'walk', nm = P.name || '', k, q;
    var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? Math.min(1, -a) : 0;
    var squid = /스퀴드/.test(nm), sky = /스카이/.test(nm), octo = /옥토퍼스/.test(nm);
    var col = sky ? '#d6dee7' : squid ? '#8a1f2e' : octo ? '#c2662f' : '#11505a', SK = sky ? '#7ab8ff' : '#e0a982', EC = sky ? '#7ab8ff' : squid ? '#bff8ff' : '#ffd36b';
    var M = ramp(col), MD = ramp(S().shade(col, -0.3)), br = 1 + Math.sin(t) * 0.04, bob = walk ? Math.abs(Math.sin(t * 2)) * u * 2 : 0;
    var hd = [W * 0.42 + hit * H * 0.06 - recoil * H * 0.08 - up * H * 0.03, gy - H * (squid ? 0.42 : 0.46) - bob + Math.sin(t) * u], tips = {};
    function arm(j, far) {
      var th0 = 2.35 - j * (1.75 / 7), kap = (th0 > 1.57 ? 1 : -1) * 0.2, len = H * (squid ? 0.42 : 0.74), N2 = 7, slam = !squid && j >= 6 && (up > 0 || hit > 0), s;
      if (slam) { if (up > 0) { th0 = th0 + (-1.9 - (j - 6) * 0.25 - th0) * up; kap = -0.22 * up + kap * (1 - up); } else { th0 = th0 + (0.18 + (j - 6) * 0.12 - th0) * hit; kap = 0.03; len *= 1 + hit * 0.25; } }
      if (recoil > 0) kap *= 1 + recoil * 1.5;
      var seg = len / N2, pts = [[hd[0] + (j - 3.5) * H * 0.035, hd[1] + H * 0.13]], th = th0;
      for (s = 1; s <= N2; s++) {
        th += kap + Math.sin(t * (walk ? 3 : 1.5) + j * 1.1 + s * 0.6) * 0.16 * (s / N2) * (slam ? 0.3 : 1);
        var w = H * (0.1 - s * 0.012), np = [pts[s - 1][0] + Math.cos(th) * seg, pts[s - 1][1] + Math.sin(th) * seg];
        if (np[1] > gy - w * 0.5) { np[1] = gy - w * 0.5; th = th0 > 1.57 ? Math.PI : 0; } // it spreads along the ground
        pts.push(np);
      }
      var AM = far ? MD : M, inner = kap < 0;
      for (s = 0; s < N2; s++) { var w0 = Math.max(1.5, H * (0.1 - s * 0.012)), w1 = Math.max(1, H * (0.1 - (s + 1) * 0.012)); if (inner) tube(x, pts[s + 1], pts[s], w1, w0, AM, far ? null : SK); else tube(x, pts[s], pts[s + 1], w0, w1, AM, far ? null : SK); } // the sucker band rides the inside of the curl
      if (!far) for (s = 1; s < N2 - 1; s += 1) { var dx = pts[s + 1][0] - pts[s][0], dy = pts[s + 1][1] - pts[s][1], dl = Math.sqrt(dx * dx + dy * dy) || 1, sg = inner ? 1 : -1, ww = Math.max(1, H * (0.1 - s * 0.012)) / 2 - 1; px(x, pts[s][0] + dx * 0.5 + dy / dl * ww * sg, pts[s][1] + dy * 0.5 - dx / dl * ww * sg, ramp(SK).hi); } // suckers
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
      var mc = [hd[0] - H * (0.1 + up * 0.06 - hit * 0.06), hd[1] - H * 0.24];
      blob(x, mc[0], mc[1], H * 0.27 * br, H * 0.3 * br, M, null, 1); blob(x, hd[0], hd[1], H * 0.2, H * 0.17, M, null, 1); // mantle and head
      var SPT = [[-0.12, -0.12], [0.06, -0.2], [-0.02, 0.02], [0.12, -0.04], [-0.16, 0.08]];
      for (k = 0; k < SPT.length; k++) { var so = [mc[0] + SPT[k][0] * H, mc[1] + SPT[k][1] * H]; if (octo) { rc(x, so[0], so[1], 2, 2, '#e0a982'); px(x, so[0] + 2, so[1] + 1, '#e0a982'); } else if (!sky) { px(x, so[0], so[1], '#6fe4dc'); px(x, so[0] + 1, so[1] + 1, '#17787e'); } } // spots; the kraken's glow
    }
    tube(x, [hd[0] - H * 0.08, hd[1] + H * 0.05], [hd[0] - H * 0.19, hd[1] + H * 0.08 + Math.sin(t) * u], H * 0.07, H * 0.05, M); // siphon
    var E = [hd[0] + H * 0.085, hd[1] - H * 0.035], er = Math.max(2, Math.round(H * 0.06)), narrow = up > 0.3 || hit > 0;
    if (BLINK || recoil > 0.5) rc(x, E[0] - er, E[1], 2 * er + 1, 1, '#141a26');
    else {
      for (q = -er; q <= er; q++) { var hw = Math.round(er * 1.2 * Math.sqrt(Math.max(0, 1 - q * q / (er * er + 1)))); rc(x, E[0] - hw, E[1] + q, 2 * hw + 1, 1, q < 0 ? EC : S().shade(EC, -0.25)); } // a round eye
      rc(x, E[0] - er + 1, E[1] - (narrow ? 0 : 1), 2 * er - 1, narrow ? 1 : 2, '#06070d'); px(x, E[0] + er - 1, E[1] - er + 1, '#f4f7fa'); // a bar of a pupil, a glint
    }
    Z(1); blob(x, E[0] - u, E[1] - er * 0.95, er * 1.7, er * 0.6, M, null, 0); Z(0); // the heavy lid hooding its top half
    for (k = 0; k < 8; k += 2) arm(k, false); // near arms
    if (squid) for (k = 0; k < 2; k++) { // two club tentacles, shot out at the target
      var rt = [hd[0] + H * 0.05, hd[1] + H * 0.12 + k * 2], tl = H * (0.5 + hit * 0.45), ta = hit > 0 ? -0.05 + k * 0.1 : up > 0 ? 1.9 + k * 0.2 : 1.25 + Math.sin(t + k) * 0.15, TP = [rt];
      for (q = 1; q <= 6; q++) { var tq = ta + (hit > 0 ? 0 : Math.sin(t * 2 + q * 0.7 + k) * 0.12 * q / 6), np2 = [TP[q - 1][0] + Math.cos(tq) * tl / 6, TP[q - 1][1] + Math.sin(tq) * tl / 6]; if (np2[1] > gy - 1) np2[1] = gy - 1; TP.push(np2); }
      for (q = 0; q < 6; q++) tube(x, TP[q], TP[q + 1], 2, 1.5, k ? MD : M);
      var cl = TP[6]; blob(x, cl[0], cl[1], H * 0.06, H * 0.035, k ? MD : M, SK, 0);
      if (!k) for (q = 0; q < 3; q++) px(x, cl[0] - H * 0.04 + q * H * 0.03, cl[1] + 1, SK);
    }
    if (sky) for (k = 0; k < 4; k++) blob(x, hd[0] - H * 0.3 + k * H * 0.22, gy - H * 0.05 + (k % 2) * u * 2, H * 0.08, H * 0.05, ramp('#f4f7fa'), null, 0); // cloud it drifts on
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
  var DRAW = {
    // quadruped on a skeleton: shoulder and hip joints, legs solved by two-bone reach (elbow back, stifle forward, hock
    // behind the foot), a lateral-sequence gait, clay masses for chest, ribs, haunch and withers, a skull with muzzle and a
    // jaw that drops open, fur locks that break the silhouette, then the species' markings and weapons
    beast: function (x, P, W, H, anim, i, n) {
      var gy = H + 1, u = H / 24, f = i / n, t = f * 6.283, s = Math.sin(t), walk = anim === 'walk', a = atkK(anim, i), hvy = P.heavy ? 1.2 : 1, furry = !P.scale && !P.stone && !P.plate;
      var M = ramp(P.col), MB = ramp(S().shade(P.col, -0.3)), DK = ramp(S().shade(P.col, -0.5)), bel = P.plate ? (P.lava ? '#561424' : S().shade(P.col, 0.15)) : S().shade(P.col, P.cat || P.low ? 0.12 : 0.3), mass = matId(M);
      var LL = H * (P.ll || 0.38) * (P.low ? 0.72 : 1) * 1.08, BH = H * (P.bh || 0.42) * (P.low ? 0.8 : 1) * 1.12, BL = H * (P.bl || 1.3) * 0.8;
      var crouch = anim === 'atk' && a < 0 ? -a : 0, leap = a > 0 ? a : 0, recoil = anim === 'hurt' ? -a : 0;
      var bx = W * 0.46 + leap * BL * 0.16 - recoil * 3 * u, by = gy - LL - BH * 0.5 + crouch * LL * 0.28 - (leap > 0.5 ? (leap - 0.5) * LL * 0.7 : 0) - (walk ? Math.abs(Math.cos(t)) * u * 0.7 : 0);
      var pitch = crouch * 0.07 - Math.min(1, leap) * 0.09 - recoil * 0.1, pc = Math.cos(pitch), ps = Math.sin(pitch);
      function rot(dx, dy) { return [bx + dx * pc - dy * ps, by + dx * ps + dy * pc]; }
      var SJ = rot(BL * 0.3, -BH * 0.05), HJ = rot(-BL * 0.31, -BH * 0.1), stride = walk ? BL * 0.34 : 0, lift = LL * 0.32, w = H * 0.15 * (P.heavy ? 1.5 : 1); // a behemoth stands on pillars
      function foot(ft, far, MM) {
        if (P.hoof) { var hs = P.heavy ? 1.3 : 1; poly(x, [ft[0] - 2.1 * u * hs, ft[1] - 2.4 * u * hs, ft[0] + 1.5 * u * hs, ft[1] - 2.4 * u * hs, ft[0] + 2.3 * u * hs, ft[1] + 0.5, ft[0] - 2.3 * u * hs, ft[1] + 0.5], far ? '#0d1018' : '#263042'); return; }
        blob(x, ft[0] + u * 1.1, ft[1] - u * 0.8, u * 2.6, u * 1.4, MM);
        if (!far && (P.claw || P.cat && leap > 0.3)) { px(x, ft[0] + 2.8 * u, ft[1], '#d6dee7'); px(x, ft[0] + 1.6 * u, ft[1] + 0.4, '#b0bccb'); }
      }
      function legF(ph, far) { // shoulder -> elbow (behind) -> wrist -> paw; the pastern folds back on the swing
        var root = far ? [SJ[0] - 2.5 * u, SJ[1]] : SJ, MM = far ? MB : M, ft;
        if (leap > 0.3) ft = [root[0] + LL * (0.5 + 0.45 * Math.min(1, leap)) - (far ? 2 * u : 0), root[1] + LL * (0.78 - 0.15 * Math.min(1, leap)), 0.7];
        else if (walk) ft = step(f + ph, root[0] + LL * 0.1, stride, lift, gy);
        else ft = [root[0] + LL * (P.low ? 0.4 : far ? -0.12 : 0.16) - crouch * LL * 0.12, gy, 0];
        var th = 0.25 - ft[2] * 1.3, pl = LL * 0.22, wr = [ft[0] - Math.sin(th) * pl, ft[1] - Math.cos(th) * pl], el = ik(root, wr, LL * 0.52, LL * 0.5, 1);
        tube(x, root, el, w * 1.3, w * 0.78, MM); tube(x, el, wr, w * 0.64, w * 0.5, MM); tube(x, wr, ft, w * 0.46, w * 0.42, MM); foot(ft, far, MM);
        if (!far && furry && H > 22) tuft(x, el[0] - w * 0.2, el[1] - w * 0.1, w * 0.9, 2.5, w * 0.55, M); // elbow lock
      }
      function legH(ph, far) { // hip -> stifle (forward) -> hock (behind the foot) -> foot
        var root = far ? [HJ[0] - 2.5 * u, HJ[1]] : HJ, MM = far ? MB : M, ft;
        if (leap > 0.3) ft = [root[0] - LL * (0.35 + 0.55 * Math.min(1, leap)), root[1] + LL * 1.02, 0];
        else if (walk) ft = step(f + ph, root[0] + LL * 0.02, stride, lift, gy);
        else ft = [root[0] - LL * (P.low ? 0.4 : far ? -0.04 : 0.22) + crouch * LL * 0.3, gy, 0];
        var ml = LL * (P.hoof ? 0.34 : 0.4), ma = (P.hoof ? 0.3 : 0.55) - ft[2] * 0.35 + crouch * 0.55, hk = [ft[0] - Math.sin(ma) * ml, ft[1] - Math.cos(ma) * ml], kn = ik(root, hk, LL * 0.6, LL * 0.5, -1);
        tube(x, root, kn, w * 1.75, w * 0.92, MM); tube(x, kn, hk, w * 0.76, w * 0.52, MM); tube(x, hk, ft, w * 0.5, w * 0.42, MM); foot(ft, far, MM);
      }
      function tail() {
        var type = P.tail || (P.hoof ? 'short' : 'short'); if (type === 'none') return;
        var len = H * (type === 'long' ? 0.85 : type === 'thin' ? 0.75 : type === 'bush' ? 0.62 : type === 'tuft' ? 0.6 : 0.26), segs = type === 'short' ? 2 : 5, p0 = rot(-BL * 0.5, -BH * 0.3);
        var ang = (type === 'long' ? 3.0 : type === 'thin' ? 3.05 : type === 'bush' ? 2.75 : type === 'tuft' ? 3.1 : 3.9) + crouch * 0.4 - Math.min(1, leap) * 0.25 + recoil * 0.3, w0 = type === 'bush' ? H * 0.2 : type === 'short' ? H * 0.1 : H * 0.075;
        for (var k = 0; k < segs; k++) {
          var tt = (k + 1) / segs, an = ang + (type === 'long' ? tt * 0.7 - (tt > 0.6 ? (tt - 0.6) * 3.5 : 0) : type === 'thin' ? tt * 0.6 : type === 'bush' ? tt * 0.45 : type === 'tuft' ? tt * 0.5 : 0) + Math.sin(t + k * 0.8) * 0.13 * tt;
          var p1 = [p0[0] + Math.cos(an) * len / segs, p0[1] + Math.sin(an) * len / segs], wa = w0 * (1 - k / segs * 0.75), wb = Math.max(1, w0 * (1 - tt * (type === 'bush' ? 0.6 : 0.9)));
          tube(x, p0, p1, wa, wb, M); if (type === 'bush' && k > 1) tuft(x, p1[0], p1[1], H * 0.09, an + 0.7, wb * 0.8, M);
          p0 = p1;
        }
        if (type === 'tuft' || type === 'bush') tuft(x, p0[0], p0[1], H * 0.08, ang + 0.4, H * 0.07, type === 'bush' ? M : DK);
        if (P.lava) blob(x, p0[0], p0[1], H * 0.05, H * 0.05, ramp('#ffb24a'));
      }
      if (P.wings) wing(x, rot(-BL * 0.02, -BH * 0.42), H * 0.95, s, true, P);
      legH(0.5, true); legF(0.75, true); tail();
      var tx = P.scale ? 5 : P.stone ? 7 : 9, bk = rot(-BL * 0.28, P.tusk ? BH * 0.06 : -BH * 0.02), rb = rot(-BL * 0.02, P.cat ? -BH * 0.06 : 0), ch = rot(BL * 0.24, BH * 0.04), wt = rot(BL * 0.18, -BH * 0.33);
      blob(x, bk[0], bk[1], BL * (P.tusk ? 0.18 : 0.22) * hvy, BH * (P.tusk ? 0.44 : 0.5), M, null, tx); // haunch (a boar is a wedge: small rear, big shoulders)
      blob(x, rb[0], rb[1] - (P.heavy || P.tusk ? 0 : BH * 0.04), BL * 0.33, BH * (P.cat ? 0.37 : P.heavy || P.tusk ? 0.47 : 0.41), M, bel, tx); // ribs, belly tucked behind the chest
      blob(x, ch[0], ch[1], BL * 0.24, BH * 0.6, M, bel, tx); // deep chest
      var hump = P.bristle || P.heavy; blob(x, wt[0], wt[1] - (hump ? BH * 0.06 : 0), BL * (hump ? 0.21 : 0.16), BH * (hump ? 0.34 : 0.24), M, null, tx); // withers (a boar's or a behemoth's hump)
      if (P.stripe) for (var k = 0; k < 7; k++) { // tiger bands from the back line, slanting back and thinning
        var sx = bx - BL * 0.4 + k * BL * 0.13, top = topAt(sx, mass); if (top === null) continue;
        for (var d = 0; d < BH * 0.55; d++) { var xx = sx - d * 0.35, yy = top + 1 + d; if (onMass(xx, yy, mass)) { px(x, xx, yy, '#141a26'); if (d < BH * 0.3) px(x, xx + 1, yy, '#141a26'); } }
      }
      if (P.spot) for (var q = 0; q < 14; q++) { var qx = bx - BL * 0.42 + ((q * 37) % 100) / 100 * BL * 0.85, qy = by - BH * 0.35 + ((q * 53) % 100) / 100 * BH * 0.5; if (onMass(qx, qy, mass)) { px(x, qx, qy, '#263042'); px(x, qx + 1, qy, '#263042'); px(x, qx, qy + 1, '#425068'); } }
      if (P.plate) { // a ridge of hewn armour along the spine, tallest over the shoulders, leaning back: obsidian with magma in
        // the seams on the fire-born, violet crystal on the dimension warper, the hide's own stone on the rest
        var PM = P.lava ? lined(ramp('#1c2433'), '#ff8a3d') : /디멘션/.test(P.name || '') ? lined(ramp('#36195a'), '#b067d4') : ramp(S().shade(P.col, -0.38)), SZ = [0.5, 0.66, 0.82, 0.95, 1, 0.9, 0.7];
        G.tex[matId(PM)] = 3; SEP = true;
        for (var pq = 0; pq < SZ.length; pq++) { var pqx = bx - BL * 0.3 + pq * BL * 0.09, pqt = topAt(pqx, mass); if (pqt === null) continue; var psz = SZ[pq] * H * 0.075; box(x, [pqx, pqt - psz * 0.5], psz * 0.62, psz, -0.3 + pitch, PM, 0); }
        SEP = false;
      }
      if (P.bristle || P.frost) for (var b2 = 0, nb2 = P.bristle ? 13 : 8; b2 < nb2; b2++) { // a crest along the spine: bristles or ice
        var cx2 = bx - BL * 0.3 + b2 * BL * (P.bristle ? 0.05 : 0.085), ct = topAt(cx2, mass); if (ct === null) continue;
        if (P.frost) poly(x, [cx2 - 1.6 * u, ct + 1, cx2 + 1.6 * u, ct + 1, cx2 - 0.4 * u, ct - (3 + b2 % 3) * u], '#bff8ff');
        else tuft(x, cx2, ct + 1.5 * u, (1.8 + (b2 * 5) % 3 * 0.45) * u, -2.25 - b2 * 0.03, 1.3 * u, DK);
      }
      if (P.lava) for (var lv = 0; lv < 5; lv++) { var lx2 = bx - BL * 0.3 + lv * BL * 0.15, ly2 = by - BH * 0.1 + ((lv * 5) % 3 - 1) * 2 * u; for (var e = 0; e < 3; e++) if (onMass(lx2 + e, ly2 + (e % 2), mass)) px(x, lx2 + e, ly2 + (e % 2), (i + lv) % 3 ? '#ff8a3d' : '#ffd36b'); }
      if (P.rune) { var rx = bx - BL * 0.05, ry = by - BH * 0.05; rc(x, rx - 2 * u, ry, 4 * u, 1, '#6fe4dc'); rc(x, rx, ry - 2 * u, 1, 4 * u, '#6fe4dc'); px(x, rx - 2 * u, ry - 2 * u, '#bff8ff'); }
      legH(0, false); legF(0.25, false);
      if (P.lava && P.plate) for (var ck = 0; ck < 5; ck++) { // magma glowing through cracks in a basalt hide and its legs, each forking once
        var ckx = bx - BL * 0.34 + ck * BL * 0.15, cky = by - BH * (0.28 - (ck % 2) * 0.14), cka = 1.25 + (ck % 3) * 0.3, cn = Math.round(BH * 0.5), fk = null;
        for (var cd = 0; cd < cn; cd++) {
          if (cd % 3 === 0) cka += ((cd * 7 + ck * 3) % 5 - 2) * 0.3;
          ckx += Math.cos(cka); cky += Math.sin(cka); if (cd === Math.round(cn * 0.4)) fk = [ckx, cky];
          if (onMass(ckx, cky, mass)) { px(x, ckx, cky, (cd + i * 2 + ck) % 7 ? '#ff8a3d' : '#ffd36b'); if (H > 60) px(x, ckx + 1, cky, '#c4323a'); }
        }
        if (fk) for (cd = 1; cd < cn * 0.35; cd++) if (onMass(fk[0] - cd * 0.8, fk[1] + cd * 0.6, mass)) px(x, fk[0] - cd * 0.8, fk[1] + cd * 0.6, '#c2662f');
      }
      if (furry && P.mane && H > 20) for (var fl = 0; fl < 3; fl++) { var fp = rot(BL * (0.42 - fl * 0.07), BH * (0.4 + fl * 0.05)); tuft(x, fp[0], fp[1], H * 0.07, 2.1 + fl * 0.2, H * 0.06, M); } // chest ruff
      if (a > 1) dust(x, HJ[0] - LL * 0.6, gy - 1, 5, u, M.sd); // kicked up at take-off
      if (P.wings) wing(x, rot(BL * 0.02, -BH * 0.45), H * 1.0, Math.sin(t + 0.5), false, P);
      // neck and head
      var hh = H * 0.21 * hvy, NB = rot(BL * 0.36, -BH * 0.24), up = P.horse ? 2.0 : P.low ? -0.15 : P.hoof || P.tusk ? 0.2 : P.cat ? 0.55 : 0.8;
      var HD = [NB[0] + hh * (P.horse ? 0.9 : 1.15) + Math.min(1, leap) * hh * 0.45, NB[1] - hh * up + crouch * hh * 0.6 - recoil * hh * 0.3 + (walk ? Math.sin(t * 2) * u * 0.4 : 0)];
      tube(x, NB, [HD[0] - hh * 0.35, HD[1] + hh * 0.1], BH * 0.62, hh * 1.25, M); // neck
      if (P.mane) for (var mn = 0; mn < 6; mn++) { var mt = mn / 5, mp = [NB[0] + (HD[0] - hh * 0.5 - NB[0]) * mt, NB[1] - BH * 0.2 + (HD[1] - hh * 0.6 - NB[1] + BH * 0.2) * mt]; tuft(x, mp[0], mp[1], hh * (0.9 - mt * 0.3), P.horse ? -2.3 : 2.6 - mt * 0.5, hh * 0.6, P.horse ? DK : M); }
      if (P.mane && !P.horse) for (var ru = 0; ru < 4; ru++) tuft(x, HD[0] - hh * 0.5, HD[1] + hh * (0.1 + ru * 0.25), hh * 0.8, 2.2 + ru * 0.2, hh * 0.6, M); // ruff
      var sn = hh * (P.cat ? 0.6 : P.snout || 0.9), open = leap > 0.5 ? Math.min(1, leap) : crouch > 0.5 ? 0.3 : recoil > 0.5 ? 0.35 : 0, drop = P.horse ? hh * 0.45 : 0;
      var mz0 = [HD[0] + hh * 0.3, HD[1] + hh * 0.1], mz1 = [HD[0] + hh * 0.38 + sn, HD[1] + hh * (P.tusk ? 0.36 : 0.28) + drop], j0 = [HD[0] + hh * 0.05, HD[1] + hh * 0.48], j1 = [mz1[0] - hh * 0.12, mz1[1] + hh * 0.28 + open * hh * 0.75];
      if (P.horn === 'bull') tube(x, [HD[0] - hh * 0.45, HD[1] - hh * 0.5], [HD[0] - hh * 1.0, HD[1] - hh * 1.25], hh * 0.42, 1, ramp('#9a6c52')); // far horn
      if (P.beak) {
        blob(x, HD[0], HD[1], hh * 0.95, hh * 0.85, M);
        poly(x, [HD[0] + hh * 0.55, HD[1] - hh * 0.35, HD[0] + hh * 0.75 + sn * 1.1, HD[1] - hh * 0.05, HD[0] + hh * 0.7 + sn * 1.05, HD[1] + hh * 0.35, HD[0] + hh * 0.55, HD[1] + hh * 0.3], '#ffb24a');
        if (open) poly(x, [HD[0] + hh * 0.55, HD[1] + hh * 0.3, HD[0] + hh * 0.6 + sn * 0.8, HD[1] + hh * 0.35 + open * hh * 0.5, HD[0] + hh * 0.5, HD[1] + hh * 0.5], '#c2662f');
      } else {
        if (open > 0.2) poly(x, [j0[0] + hh * 0.2, j0[1] - hh * 0.2, mz1[0], mz1[1] + hh * 0.1, j1[0], j1[1]], '#2e0b14'); // mouth, behind muzzle and jaw
        tube(x, j0, j1, hh * 0.6, hh * 0.36, M); // jaw
        blob(x, HD[0], HD[1], hh * 0.95, hh * 0.82, M); // skull
        tube(x, mz0, mz1, hh * 1.08, hh * (P.tusk ? 0.92 : 0.6), M); // muzzle
        if (open > 0.2) for (var tt = 0; tt < 3; tt++) { px(x, mz1[0] - hh * 0.15 - tt * hh * 0.3, mz1[1] + hh * 0.3, '#f4f7fa'); px(x, j1[0] - hh * 0.1 - tt * hh * 0.3, j1[1] - hh * 0.2, '#d6dee7'); }
        else rc(x, mz1[0] - sn * 0.9, mz1[1] + hh * 0.28, sn * 0.8, 1, DK.dk); // closed mouth line
        if (P.tusk) { poly(x, [mz1[0] - hh * 0.05, mz1[1] - hh * 0.3, mz1[0] + hh * 0.35, mz1[1] - hh * 0.2, mz1[0] + hh * 0.35, mz1[1] + hh * 0.25, mz1[0] - hh * 0.05, mz1[1] + hh * 0.3], '#b77a5c'); px(x, mz1[0] + hh * 0.2, mz1[1] - hh * 0.05, '#2e0b14'); px(x, mz1[0] + hh * 0.2, mz1[1] + hh * 0.1, '#2e0b14'); // snout disc
          tube(x, [j1[0] - hh * 0.2, j1[1] - hh * 0.1], [j1[0] - hh * 0.05, mz1[1] - hh * 0.45], hh * 0.36, 1, ramp('#f4f7fa')); }
        else rc(x, mz1[0] - u * 0.4, mz1[1] - hh * 0.36, Math.max(2, 1.8 * u), Math.max(2, 1.4 * u), '#0d1018'); // nose
        if (P.beard) tuft(x, j1[0] - hh * 0.35, j1[1] + hh * 0.15, hh * 0.9, 1.75, hh * 0.5, ramp(M.li));
        if (furry && H > 20) tuft(x, HD[0] - hh * 0.2, HD[1] + hh * 0.55, hh * 0.65, 2.3, hh * 0.45, M); // cheek lock
      }
      if (P.ear === 'point') { poly(x, [HD[0] - hh * 0.5, HD[1] - hh * 0.4, HD[0] + hh * 0.08, HD[1] - hh * 0.62, HD[0] - hh * 0.36, HD[1] - hh * 1.5], M.b); px(x, HD[0] - hh * 0.28, HD[1] - hh * 0.75, DK.b); px(x, HD[0] - hh * 0.3, HD[1] - hh * 0.95, DK.b); }
      if (P.ear === 'round') { blob(x, HD[0] - hh * 0.35, HD[1] - hh * 0.72, hh * 0.38, hh * 0.34, M); px(x, HD[0] - hh * 0.35, HD[1] - hh * 0.72, '#b77a5c'); }
      if (P.ear === 'flop') poly(x, [HD[0] - hh * 0.55, HD[1] - hh * 0.45, HD[0] - hh * 0.05, HD[1] - hh * 0.65, HD[0] - hh * 0.95, HD[1] + hh * 0.2], M.sd);
      if (P.horn === 'bull') { tube(x, [HD[0] - hh * 0.1, HD[1] - hh * 0.55], [HD[0] + hh * 0.35, HD[1] - hh * 1.15], hh * 0.5, hh * 0.3, ramp('#d8ae88')); tube(x, [HD[0] + hh * 0.35, HD[1] - hh * 1.15], [HD[0] + hh * 0.8, HD[1] - hh * 1.3], hh * 0.3, 1, ramp('#f2cfa8')); }
      if (P.horn === 'curl') { var hc = ramp('#b98a68'); tube(x, [HD[0] - hh * 0.15, HD[1] - hh * 0.6], [HD[0] - hh * 0.85, HD[1] - hh * 0.95], hh * 0.55, hh * 0.45, hc); tube(x, [HD[0] - hh * 0.85, HD[1] - hh * 0.95], [HD[0] - hh * 1.15, HD[1] - hh * 0.2], hh * 0.45, hh * 0.35, hc); tube(x, [HD[0] - hh * 1.15, HD[1] - hh * 0.2], [HD[0] - hh * 0.8, HD[1] + hh * 0.25], hh * 0.35, 1, hc); }
      var ex = HD[0] + hh * 0.3, ey = HD[1] - hh * 0.18; eye(x, ex, ey, P.eye, H > 30);
      if (!BLINK) { px(x, ex - u, ey - 1.6 * u, DK.dk); px(x, ex, ey - 1.3 * u, DK.dk); px(x, ex + u, ey - u, DK.dk); } // brow
    },
    // dragons on a quadruped skeleton: deep chest, hips over clawed hind legs (knee forward, hock back), forelegs with
    // the elbow back, an S-necked horned head, a long tapering tail with a spade, dorsal spikes from crown to tail, and
    // membrane wings with finger spars. It rears back with wings raised and fire rising in its throat, then lunges with
    // a down-stroke and breathes. Wyverns stand on their hind legs alone and sting with the tail.
    dragon: function (x, P, W, H, anim, i, n) {
      var u = H / 30, gy = H + 1, f = i / n, t = f * 6.283, walk = anim === 'walk', a = atkK(anim, i), nm = P.name || '', k;
      var wyv = /와이번/.test(nm), up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? -a : 0;
      var M = ramp(P.col), MB = ramp(S().shade(P.col, -0.3)), DK = ramp(S().shade(P.col, -0.5)), bel = S().shade(P.acc || P.col, 0.3), wc = P.acc && P.acc !== P.col ? P.acc : S().shade(P.col, -0.15);
      if (P.lava) { M = lined(M, '#ff8a3d'); MB = lined(MB, '#c4323a'); } // seams glow like cooling lava
      var WM = ramp(wc), WF = ramp(S().shade(wc, -0.35)), HC = /천상/.test(nm) ? '#ffd36b' : /디멘션/.test(nm) ? '#b067d4' : '#d8ae88', C = BREATH[P.breath || P.el] || BREATH.fire;
      G.tex[matId(M)] = 2; G.tex[matId(MB)] = 2; G.tex[matId(ramp(bel))] = 5;
      var LL = H * (wyv ? 0.44 : 0.38), BL = H * 0.8, BH = H * 0.36, w = H * 0.13, WL = H * (wyv ? 1.0 : 0.88);
      var bx = W * 0.42 + hit * H * 0.1 - up * H * 0.06 - recoil * H * 0.06, by = gy - LL - BH * 0.42 + up * H * 0.02 - (walk ? Math.abs(Math.cos(t)) * u : 0);
      var pitch = (wyv ? -0.32 : -0.12) - up * 0.1 + hit * 0.1 - recoil * 0.08, pc = Math.cos(pitch), ps = Math.sin(pitch);
      function rot(dx, dy) { return [bx + dx * pc - dy * ps, by + dx * ps + dy * pc]; }
      var SJ = rot(BL * 0.3, BH * 0.2), HJ = rot(-BL * 0.3, BH * 0.12), WJ = rot(BL * 0.12, -BH * 0.42), NB = rot(BL * 0.42, -BH * 0.18), TB = rot(-BL * 0.46, -BH * 0.05);
      var stride = walk ? BL * 0.36 : 0, lift = LL * 0.3, sp = anim === 'atk' ? (up ? 0.05 + up * 0.9 : 0.05 - hit * 0.45) : recoil ? 0.6 : walk ? -0.25 + Math.sin(t * 2) * 0.12 : 0.1 + Math.sin(t) * 0.22;
      function claws(ft, MM, far) { blob(x, ft[0] + u * 1.5, ft[1] - u, u * 3.2, u * 1.6, MM); if (!far) for (var c2 = 0; c2 < 3; c2++) px(x, ft[0] + u * (2.6 + c2 * 1.3), ft[1], '#d6dee7'); }
      function legH(ph, far) { // hip -> knee (forward) -> hock (back) -> clawed foot
        var root = far ? [HJ[0] - 3 * u, HJ[1] - u] : HJ, MM = far ? MB : M, ft = walk ? step(f + ph, root[0] + LL * 0.05, stride, lift, gy) : [root[0] - LL * (far ? 0.02 : 0.2) + up * LL * 0.12 + hit * LL * 0.25, gy, 0];
        var ml = LL * 0.38, ma = 0.5 - ft[2] * 0.3, hk = [ft[0] - Math.sin(ma) * ml, ft[1] - Math.cos(ma) * ml], kn = ik(root, hk, LL * 0.6, LL * 0.5, -1);
        tube(x, root, kn, w * 1.9, w * 1.0, MM); tube(x, kn, hk, w * 0.85, w * 0.6, MM); tube(x, hk, ft, w * 0.6, w * 0.5, MM); claws(ft, MM, far);
      }
      function legF(ph, far) { // shoulder -> elbow (back) -> wrist -> clawed foot; it reaches out with the lunge
        var root = far ? [SJ[0] - 3 * u, SJ[1] - u] : SJ, MM = far ? MB : M, ft = walk ? step(f + ph, root[0] + LL * 0.12, stride, lift, gy) : hit > 0.3 ? [root[0] + LL * 0.5 * hit, gy, 0] : [root[0] + LL * (far ? -0.02 : 0.12) - up * LL * 0.1, gy, 0];
        var wr = [ft[0] - LL * 0.04, ft[1] - LL * 0.22], el = ik(root, wr, LL * 0.55, LL * 0.55, 1);
        tube(x, root, el, w * 1.45, w * 0.85, MM); tube(x, el, wr, w * 0.75, w * 0.55, MM); tube(x, wr, ft, w * 0.55, w * 0.45, MM); claws(ft, MM, far);
      }
      // far side first: wing, legs
      dwing(x, [WJ[0] - 4 * u, WJ[1] - 3 * u], WL, Math.min(1, sp + 0.2), MB, WF, rot(-BL * 0.25, -BH * 0.3));
      legH(0.5, true); if (!wyv) legF(0, true);
      // tail, tip first so its belly band runs underneath; a spade (or a wyvern's sting) at the tip
      var tsw = Math.sin(t) * u * 2, tl = bez([TB[0] - H * 0.76, gy - H * (0.24 + up * 0.12) + Math.sin(t + 1) * u * 3 - (wyv && hit ? H * 0.2 : 0)], [TB[0] - H * 0.56, gy - H * 0.05 + tsw], [TB[0] - H * 0.3, TB[1] + H * 0.16], TB, 10);
      function trf(k2) { return H * (0.02 + k2 * 0.009); }
      spikes(x, tl, trf, function (k2) { return H * (0.025 + k2 * 0.004); }, DK.b, 1, 9, 2);
      for (k = 0; k < 10; k++) tube(x, tl[k], tl[k + 1], trf(k) * 2, trf(k + 1) * 2, M, bel);
      var t0 = tl[0], tdx = tl[0][0] - tl[1][0], tdy = tl[0][1] - tl[1][1], tL = Math.sqrt(tdx * tdx + tdy * tdy) || 1, tx = tdx / tL, ty = tdy / tL;
      if (wyv) poly(x, [t0[0] - ty * H * 0.03, t0[1] + tx * H * 0.03, t0[0] + ty * H * 0.03, t0[1] - tx * H * 0.03, t0[0] + tx * H * 0.12 - ty * H * 0.05, t0[1] + ty * H * 0.12 + tx * H * 0.05], '#2e0b14'); // sting
      else poly(x, [t0[0] - ty * H * 0.07, t0[1] + tx * H * 0.07, t0[0] + tx * H * 0.12, t0[1] + ty * H * 0.12, t0[0] + ty * H * 0.07, t0[1] - tx * H * 0.07, t0[0] + tx * H * 0.02, t0[1] + ty * H * 0.02], DK.b); // spade
      // body: hips, belly, deep chest; dorsal spikes along the back
      for (k = 0; k < 5; k++) { var bk = rot(-BL * 0.36 + k * BL * 0.15, -BH * 0.46); poly(x, [bk[0] - 2 * u, bk[1] + 2 * u, bk[0] + 2 * u, bk[1] + 2 * u, bk[0] - 1.5 * u, bk[1] - H * (0.05 + (k % 2) * 0.015)], DK.b); }
      var hp = rot(-BL * 0.3, -BH * 0.04), cp = rot(BL * 0.3, BH * 0.06), mp = rot(0, 0); // hips, a tucked waist, a deep chest
      blob(x, hp[0], hp[1], H * 0.21, H * 0.19, M, bel, 1); blob(x, mp[0], mp[1], H * 0.28, H * 0.16, M, bel, 1); blob(x, cp[0], cp[1], H * 0.25, H * 0.26, M, bel, 1);
      // near wing over the flank, then the near hind leg
      dwing(x, WJ, WL, sp, M, WM, rot(-BL * 0.3, -BH * 0.05));
      legH(0, false);
      // neck and head
      var hx = NB[0] + H * (0.34 - up * 0.2 + hit * 0.36 - recoil * 0.12), hy = NB[1] - H * (0.46 + up * 0.16 - hit * 0.2 + recoil * 0.06) + (walk ? Math.sin(t * 2) * u : Math.sin(t) * u * 0.8);
      var nk = bez(NB, [NB[0] + H * 0.16, NB[1] - H * 0.1], [hx - H * (0.2 + up * 0.1 - hit * 0.1), hy + H * (0.16 + up * 0.08)], [hx, hy], 8);
      function nrf(k2) { return H * (0.15 - k2 * 0.009); }
      spikes(x, nk, nrf, function () { return H * 0.03; }, DK.b, 1, 7, 2);
      if (/천상/.test(nm)) for (k = 1; k < 8; k++) { var mn = nk[k]; tuft(x, mn[0] - H * 0.02, mn[1] - H * 0.04, H * 0.09, 3.6 + Math.sin(t + k) * 0.2, H * 0.04, ramp('#fff0a8')); } // celestial mane
      for (k = 0; k < 8; k++) tube(x, nk[k], nk[k + 1], nrf(k) * 2, nrf(k + 1) * 2, M, bel);
      if (up > 0.4) for (k = 2; k < 8; k += 2) { var gq = nk[k]; rc(x, gq[0] + u, gq[1] + nrf(k) * 0.4, 2 * u, 1.5 * u, k > 5 ? C[0] : C[1]); } // the breath rising in its throat
      var hd = -0.1 - up * 0.35 + hit * 0.25 - recoil * 0.3, op = hit > 0.2 ? 0.6 + hit * 0.4 : up > 0.5 ? 0.35 : recoil > 0.3 ? 0.5 : 0, s = H * 0.115;
      dhead(x, [hx, hy], hd, s, op, M, P, up > 0.5 || hit > 0.2 ? C[2] : null, HC);
      if (hit > 0.25) { var mc = Math.cos(hd), ms = Math.sin(hd), mo = [hx + s * 1.6 * mc - s * 0.5 * ms, hy + s * 1.6 * ms + s * 0.5 * mc]; flame(x, mo, hd + 0.12, H * (0.3 + 0.55 * hit), H * 0.13 * hit, C, i); }
      if (!wyv) legF(0.5, false);
      if (P.lava) for (k = 0; k < 4; k++) px(x, bx - BL * 0.3 + ((k * 37 + i * 11) % 23) / 23 * BL * 0.6, by - BH * 0.6 - ((k * 13 + i * 7) % 9) * u, k % 2 ? '#ffb24a' : '#ff8a3d'); // embers
    },
    // serpents on a spine: one continuous tapering body (scales on the back, a pale belly underneath) lying along the
    // ground and rising into an S-shaped neck; the neck draws back into a tight S, then strikes forward with the jaw agape.
    // Hydras fan several necks from a heavy four-legged body and strike in a ripple; sea serpents and eels carry a
    // continuous dorsal fin; the lamia rears under a cobra hood. Worms and leeches have their own bodies.
    serpent: function (x, P, W, H, anim, i, n) {
      if (P.worm) return worm(x, P, W, H, anim, i, n);
      if (P.leech) return leech(x, P, W, H, anim, i, n);
      var u = H / 20, gy = H + 1, f = i / n, t = f * 6.283, walk = anim === 'walk', a = atkK(anim, i), M = ramp(P.col), bel = S().shade(P.col, 0.38), DK = ramp(S().shade(P.col, -0.5)), k, nm = P.name || '';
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
        for (var h = P.heads - 1; h >= 0; h--) { // back necks first; the strike ripples from the front head to the back
          var hk = anim === 'atk' && i >= 4 ? Math.max(0, 1 - Math.abs(i - 4 - h) * 0.45) : 0, uh = anim === 'atk' && i >= 4 && i < 4 + h ? 0.8 : up, of = OFF[h % 4];
          var base = [bx + H * (0.2 - h * 0.05), by - H * 0.1], sw = Math.sin(t + h * 2.1) * u * 1.5;
          var hd = [base[0] + H * (of[0] - uh * 0.14 + hk * 0.36) + sw, base[1] - H * (of[1] - uh * 0.04 - hk * of[1] * 0.45)];
          var nk = bez(base, [base[0] + H * 0.04, base[1] - H * 0.18], [hd[0] - H * (0.26 + uh * 0.16 - hk * 0.2), hd[1] + H * (0.12 + uh * 0.12)], hd, 8);
          body(nk, function (q) { return R0 * (1.25 - q * 0.6); });
          shead(x, hd, -0.05 - uh * 0.2 + hk * 0.2 + Math.sin(t + h) * 0.06, H * 0.1, hk > 0.2 ? hk : uh > 0.6 ? 0.3 : 0, h ? ramp(S().shade(P.col, -0.1 * h)) : M, P, i + h, false);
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
      shead(x, hd2, -0.05 - up * 0.25 + hit * 0.18 - recoil * 0.35 + (walk ? 0 : Math.sin(t) * 0.05), H * 0.15, hit > 0.2 ? hit : up > 0.6 ? 0.3 : recoil > 0.3 ? 0.5 : 0, M, P, i, /라미아/.test(nm));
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
        var bx = W * 0.52 + hit * H * 0.14 - recoil * 2 * u, by = gy - H * 0.38 - up * H * 0.08 + hit * H * 0.04 - (walk ? Math.abs(Math.sin(t * 2)) * u * 0.5 : Math.sin(t) * u * 0.3);
        var tilt = -up * 0.35 + hit * 0.2, ab = [bx - H * 0.3, by - H * 0.06 + up * H * 0.1], ce = [bx + H * 0.04, by - up * H * 0.04];
        var tips = [0.62, 0.32, -0.28, -0.58], roots = [0.12, 0.06, -0.02, -0.08];
        function sleg(k2, far) {
          var MM = far ? MB : M, rt = [ce[0] + H * roots[k2] - (far ? 2 * u : 0), ce[1] + H * 0.05], fr = k2 < 2 && (up || hit), tip;
          if (fr) tip = up ? [rt[0] + H * (0.3 + 0.25 * up - k2 * 0.12), rt[1] - H * (0.6 - k2 * 0.2) * up] : [rt[0] + H * (0.5 - k2 * 0.1), gy - (1 - hit) * H * 0.1]; // front pairs raised, then stabbing down
          else tip = foot(bx + H * tips[k2] - (far ? 3 * u : 0), k2 * 0.25 + (far ? 0.5 : 0), H * 0.14, H * 0.08);
          jleg(rt, tip, H * (k2 === 0 ? 1.05 : 0.95), H * 0.07, MM, 0.42);
        }
        for (k = 0; k < 4; k++) sleg(k, true);
        blob(x, ab[0], ab[1], H * 0.27, H * 0.23, M, null, 1); // abdomen
        if (P.crystal) for (k = 0; k < 3; k++) shard(x, [ab[0] - H * 0.1 + k * H * 0.1, ab[1] - H * 0.18], H * 0.14, -1.9 + k * 0.3, '#ff6fc8', '#b067d4');
        else { rc(x, ab[0] - H * 0.04, ab[1] - H * 0.1, 2 * u, 3 * u, P.el === 'water' ? '#7ab8ff' : '#c4323a'); rc(x, ab[0] - H * 0.04, ab[1] - H * 0.02, 2 * u, 2 * u, P.el === 'water' ? '#7ab8ff' : '#c4323a'); } // hourglass mark
        blob(x, ce[0], ce[1], H * 0.15, H * 0.12, ramp(S().shade(P.col, 0.08)), null, 1); // cephalothorax, a shade lighter than the abdomen
        for (k = 0; k < 4; k++) sleg(k, false);
        var fo = up ? 0.6 : hit ? 1 : 0.1; // fangs spread on the lunge
        tube(x, [ce[0] + H * 0.13, ce[1] + H * 0.04], [ce[0] + H * 0.17 + fo * u, ce[1] + H * 0.15], H * 0.06, 1.2, DK); tube(x, [ce[0] + H * 0.1, ce[1] + H * 0.05], [ce[0] + H * 0.11 - fo * u, ce[1] + H * 0.15], H * 0.05, 1, DK);
        if (!BLINK) { var eyc = [ce[0] + H * 0.11, ce[1] - H * 0.07]; [[0, 0], [2, 0], [1, -1.5], [3, -1], [-1, -1]].forEach(function (e) { px(x, eyc[0] + e[0] * u * 0.8, eyc[1] + e[1] * u * 0.8, e[0] === 0 ? '#fff0a8' : P.eye); }); } // eye cluster
        return;
      }
      // crawler: overlapping armour plates along a waving spine, a pair of small legs under each, mandibles and antennae
      var N = 7, sg = [];
      for (k = 0; k < N; k++) {
        var q = k / (N - 1), rear = q > 0.55 ? (q - 0.55) / 0.45 : 0, xk = W * 0.2 + q * W * 0.48 + hit * rear * H * 0.18 - recoil * 2 * u, wv = Math.sin(t * (walk ? 2 : 1) - k * 0.9) * u * (walk ? 0.9 : 0.4);
        sg.push([xk, gy - H * 0.2 + wv - rear * rear * H * (up * 0.55 + (anim === 'idle' ? 0.08 : 0)) + hit * rear * H * 0.05]);
      }
      function cfoot(k3, dx, ph) { return sg[k3][1] < gy - H * 0.3 ? [sg[k3][0] + dx + H * 0.06, sg[k3][1] + H * 0.18, 0] : foot(sg[k3][0] + dx, ph, H * 0.1, H * 0.05); } // reared plates let their legs dangle
      for (k = 0; k < N; k++) jleg([sg[k][0] - u, sg[k][1] + H * 0.06], cfoot(k, -H * 0.1, k * 0.14 + 0.5), H * 0.26, H * 0.05, MB);
      for (k = 0; k < N; k++) { var sz = 0.7 + 0.3 * k / (N - 1); blob(x, sg[k][0], sg[k][1], H * 0.14 * sz, H * 0.12 * sz, M, null, 0); poly(x, [sg[k][0] - H * 0.06 * sz, sg[k][1] + H * 0.08 * sz, sg[k][0] + H * 0.02, sg[k][1] + H * 0.17 * sz, sg[k][0] + H * 0.05 * sz, sg[k][1] + H * 0.08 * sz], M.sd); } // plates and their spines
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
    // forward with its mouth open. Variants carry their story: the priest's mitre and cross, the gravekeeper's lantern,
    // the drowned one's weed and drips, the ice wraith's crown, cloud and mist bodies, rainbow robes, the forest
    // spirit's antlers, the deep-sea specter's lure; the siren's larva is a fish-tailed spirit without arms.
    ghost: function (x, P, W, H, anim, i, n) {
      if (P.elemental) return elemental(x, P, W, H, anim, i, n);
      var u = H / 24, gy = H + 1, f = i / n, t = f * 6.283, walk = anim === 'walk', a = atkK(anim, i), nm = P.name || '', k;
      var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? -a : 0;
      var cloud = /구름/.test(nm), larva = /유충/.test(nm), rainbow = /레인보우|프리즘/.test(nm), M = ramp(cloud ? '#5a5070' : P.col), MD = ramp(S().shade(cloud ? '#5a5070' : P.col, -0.32)), BONE = ramp('#d6dee7');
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
        for (var fg = -1; fg <= 1; fg++) { var fa = da + fg * 0.35 + (hit ? -0.15 : 0.45), f1 = [hand[0] + Math.cos(fa) * H * 0.055, hand[1] + Math.sin(fa) * H * 0.055], f2 = [f1[0] + Math.cos(fa + 0.6) * H * 0.045, f1[1] + Math.sin(fa + 0.6) * H * 0.045]; tube(x, hand, f1, 1.6, 1.2, BB); tube(x, f1, f2, 1.2, 0.8, BB); }
        if (/수몰/.test(nm)) tube(x, el, [el[0] - H * 0.02, el[1] + H * 0.14 + Math.sin(t + 2) * u], 1.5, 1, ramp('#3f804c')); // weed hanging from the sleeve
      }
      // tatters hanging from the hem, waving behind the robe
      for (k = 1; k < 8; k++) for (var tt2 = 0; tt2 < 2; tt2++) { var hp = spn[k], hw = wd[k] * H * 0.5, sw2 = Math.sin(t * 1.5 + k + tt2 * 2) * u * 2.5, ox = (tt2 - 0.5) * hw * 0.9; poly(x, [hp[0] + ox - hw * 0.45, hp[1] + hw * 0.55, hp[0] + ox + hw * 0.25, hp[1] + hw * 0.6, hp[0] + ox - hw * 0.25 + sw2, hp[1] + hw * 0.55 + H * (0.08 + ((k + tt2) % 3) * 0.04)], /수몰|숲/.test(nm) ? '#2c6440' : tt2 ? MD.b : MD.sd); }
      if (!larva) arm(false);
      var RB = ['#ff6fc8', '#ffb24a', '#ffd36b', '#86bf68', '#7ab8ff', '#b067d4', '#ff6fc8', '#ffb24a'];
      for (k = 0; k < 8; k++) {
        if (cloud) { blob(x, spn[k][0], spn[k][1] + Math.sin(k * 2.1) * u, wd[k] * H * 0.55, wd[k] * H * 0.45, k % 2 ? M : MD, null, 0); continue; } // a body of storm cloud
        tube(x, spn[k], spn[k + 1], wd[k] * H, wd[k + 1] * H, rainbow ? ramp(S().shade(RB[(k + i) % 8], 0.25)) : M);
      }
      if (!cloud && !rainbow) for (k = 1; k < 7; k++) for (var fo = -1; fo <= 1; fo += 2) { var fp = mix(spn[k], spn[k + 1], 0.5), fd = Math.atan2(spn[k + 1][1] - spn[k][1], spn[k + 1][0] - spn[k][0]), fw = wd[k] * H * 0.5 * (fo < 0 ? 0.35 : 0.2); px(x, fp[0] - Math.sin(fd) * fw * fo, fp[1] + Math.cos(fd) * fw * fo, fo < 0 ? M.sd : M.li); } // fold lines down the robe
      if (/스카이/.test(nm)) for (k = 5; k < 9; k++) blob(x, spn[k][0] - u, spn[k][1] + u, H * 0.06, H * 0.045, ramp('#e8eef4'), null, 0); // cloud puffs at the tail
      if (larva) { // siren's larva: a round head, big eyes, a fin crest and a tail fin
        var tf = spn[8]; poly(x, [tf[0] + H * 0.04, tf[1], tf[0] - H * 0.12, tf[1] - H * 0.12 + Math.sin(t) * u * 2, tf[0] - H * 0.08, tf[1] + H * 0.1 + Math.sin(t) * u * 2], MD.b);
        poly(x, [hc[0] - H * 0.12, hc[1] - H * 0.05, hc[0] + H * 0.02, hc[1] - H * 0.12, hc[0] - H * 0.16, hc[1] - H * 0.24 + Math.sin(t * 2) * u], MD.b);
        blob(x, hc[0], hc[1], H * 0.15, H * 0.14, M, S().shade(P.col, 0.3), 0);
        var le = [hc[0] + H * 0.07, hc[1] - H * 0.02]; if (BLINK) rc(x, le[0] - 2, le[1], 4, 1, '#141a26'); else { rc(x, le[0] - 2, le[1] - 2, 4, 4, '#f4f7fa'); rc(x, le[0], le[1] - 1, 2, 3, '#141a26'); }
        rc(x, hc[0] + H * 0.08, hc[1] + H * 0.06, H * 0.05, hit ? H * 0.04 : 1, '#2e0b14');
        return;
      }
      var raised = up > 0.1; if (raised) arm(true); // claws raised overhead, behind the hood
      // hood: a peak trailing back, the hood itself, then the dark opening facing forward
      poly(x, [hc[0] - H * 0.12, hc[1] - H * 0.05, hc[0] - H * 0.02, hc[1] - H * 0.15, hc[0] - H * (0.24 + (walk ? 0.06 : 0)), hc[1] - H * 0.2 + Math.sin(t + 1) * u], MD.b);
      if (/숲/.test(nm)) for (k = -1; k <= 1; k += 2) { var ab = [hc[0] + H * 0.02 * k, hc[1] - H * 0.12], am = [ab[0] - H * 0.06 + k * H * 0.04, ab[1] - H * 0.14]; tube(x, ab, am, H * 0.04, H * 0.03, ramp('#7d5442')); tube(x, am, [am[0] - H * 0.08, am[1] - H * 0.06], H * 0.03, 1, ramp('#7d5442')); tube(x, mix(ab, am, 0.6), [am[0] + H * 0.05, am[1] - H * 0.04], H * 0.025, 1, ramp('#7d5442')); } // antlers
      if (/심해/.test(nm)) { var lb = bez([hc[0], hc[1] - H * 0.14], [hc[0] + H * 0.05, hc[1] - H * 0.32], [hc[0] + H * 0.25, hc[1] - H * 0.3], [hc[0] + H * 0.26, hc[1] - H * 0.12 + Math.sin(t * 2) * u], 5); for (k = 0; k < 5; k++) tube(x, lb[k], lb[k + 1], 1.5, 1, MD); rc(x, lb[5][0] - u, lb[5][1] - u, 2 * u + 1, 2 * u + 1, P.eye); px(x, lb[5][0], lb[5][1], '#fff0a8'); } // a lure
      blob(x, hc[0], hc[1], H * 0.15, H * 0.16, M, null, 0);
      if (/신관/.test(nm)) { poly(x, [hc[0] - H * 0.1, hc[1] - H * 0.1, hc[0] + H * 0.05, hc[1] - H * 0.12, hc[0] - H * 0.04, hc[1] - H * 0.4], '#fff0a8'); rc(x, hc[0] - H * 0.035, hc[1] - H * 0.3, 1, H * 0.12, '#d8a040'); rc(x, cx - H * 0.02, cy + H * 0.1, 1, H * 0.12, '#ffd36b'); rc(x, cx - H * 0.05, cy + H * 0.13, H * 0.07, 1, '#ffd36b'); } // mitre and a cross on the robe
      if (/아이스/.test(nm)) for (k = -1; k <= 1; k++) shard(x, [hc[0] + k * H * 0.06, hc[1] - H * 0.12], H * (0.14 - Math.abs(k) * 0.04), -1.57 + k * 0.4, '#e8fbff', '#6fe4dc'); // ice crown
      var ho = [hc[0] + H * 0.07, hc[1] + H * 0.02]; blob(x, ho[0], ho[1], H * 0.08, H * 0.11, VOID, null, 0); // the hood's dark opening
      if (!BLINK) { var ec = P.eye, ew = H > 50 ? 3 : 2; rc(x, ho[0] + H * 0.03, ho[1] - H * 0.035, ew, Math.max(1, u), ec); rc(x, ho[0] - H * 0.055, ho[1] - H * 0.035, ew, Math.max(1, u), ec); }
      if (hit > 0.2 || up > 0.6) { var mo = [ho[0] - H * 0.03, ho[1] + H * 0.03]; rc(x, mo[0], mo[1], H * 0.07, H * 0.04 * Math.max(hit, up), '#2e0b14'); for (k = 0; k < 3; k++) px(x, mo[0] + k * H * 0.025, mo[1], '#f4f7fa'); } // the scream
      if (!raised) arm(true);
      if (/수몰/.test(nm)) for (k = 0; k < 3; k++) px(x, spn[3 + k * 2][0] + u, spn[3 + k * 2][1] + wd[3 + k * 2] * H * 0.5 + ((i + k * 3) % 6) * u, '#7ab8ff'); // drips
      if (/미스트/.test(nm) || cloud) for (k = 0; k < 10; k++) px(x, cx - H * 0.4 + ((k * 37 + i * 5) % 50) / 50 * H * 0.8, gy - H * (0.1 + ((k * 13) % 7) * 0.05), k % 2 ? '#d6dee7' : '#b0bccb'); // mist
      if (cloud && hit > 0.3) { var lx = cx + H * 0.3, ly = cy - H * 0.1; for (k = 0; k < 6; k++) { var nx = lx + H * 0.06, ny = ly + H * 0.08; tube(x, [lx, ly], [nx + (k % 2 ? -H * 0.05 : H * 0.03), ny], 1.5, 1.5, ramp('#fff0a8')); lx = nx + (k % 2 ? -H * 0.05 : H * 0.03); ly = ny; } } // lightning
      for (k = 0; k < 3; k++) px(x, cx - H * 0.2 + k * H * 0.18, cy - H * 0.1 - ((i * 2 + k * 5) % 9) * u, P.eye); // drifting motes
      if (a > 1) smear(x, sh, H * 0.44, 0.15, 1.6, 2 * u);
    },
    // stone golem on a heavy biped skeleton, assembled from separate hewn chunks with seams between them (lava, crystal,
    // holy and ice golems glow in the seams): short legs, a massive chest leaning over them, a small head sunk forward
    // between the shoulders, and gorilla arms whose fists hang by the knees, rise together overhead and slam the ground.
    // Automatons are the same frame in riveted plates around a glowing core; gargoyles crouch lower, with horns, a fanged
    // snout, a tail and stone wings.
    golem: function (x, P, W, H, anim, i, n) {
      if (P.boulder) return boulder(x, P, W, H, anim, i, n);
      var gy = H + 1, u = H / 30, f = i / n, t = f * 6.283, walk = anim === 'walk', a = atkK(anim, i), nm = P.name || '', gar = P.gargoyle, met = P.metal, k;
      var glow = P.lava && !met ? '#ff8a3d' : P.crystal ? '#ff6fc8' : P.el === 'holy' ? '#ffd36b' : P.frost ? '#bff8ff' : null, base = P.lava && !met ? '#40323a' : P.col;
      var M = ramp(base), MB = ramp(S().shade(base, -0.3));
      if (glow) { M = lined(M, glow); MB = lined(MB, S().shade(glow, -0.3)); }
      SEP = true;
      var up = anim === 'atk' && a < 0 ? -a : 0, slam = a > 0 ? Math.min(1, a) : 0, over = a > 1 ? a - 1 : 0, recoil = anim === 'hurt' ? -a : 0;
      var LL = H * 0.3, cx = W * 0.44 + slam * H * 0.05 - recoil * 2 * u, bob = walk ? Math.abs(Math.sin(t)) * u * 1.4 : Math.sin(t) * u * 0.5;
      var hip = [cx, gy - LL - H * 0.04 + up * H * 0.03 + slam * H * 0.06 + over * H * 0.08 - bob + (gar ? H * 0.04 : 0)];
      var lean = 0.12 + (gar ? 0.18 : 0) + slam * 0.35 - up * 0.22 - recoil * 0.25, lc = Math.cos(lean), ls = Math.sin(lean);
      function T(dx, dy) { return [hip[0] + dx * lc - dy * ls, hip[1] + dx * ls + dy * lc]; } // the torso frame pivots on the hips
      function bone(p, q, ry, MM) { var dx = q[0] - p[0], dy = q[1] - p[1]; return box(x, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], Math.sqrt(dx * dx + dy * dy) / 2 + ry * 0.35, ry, Math.atan2(dy, dx), MM, 1); }
      function cap(m, c1, c2) { for (var X = 0; X < W; X++) { var y = topAt(X, m); if (y === null) continue; px(x, X, y, c1); if ((X * 7) % 3) px(x, X, y + 1, c2); if (!((X * 5) % 4)) px(x, X, y + 2, c2); } } // moss or snow on top faces
      function leg(ph, far) {
        var MM = far ? MB : M, hp = far ? [hip[0] - H * 0.07, hip[1] - u] : [hip[0] + H * 0.05, hip[1]], ft;
        if (walk) ft = step(f + ph, hp[0] + H * 0.02, H * 0.2, H * 0.07, gy);
        else ft = [hp[0] + (far ? -H * 0.08 : H * 0.05) + slam * (far ? -H * 0.06 : H * 0.05), gy, 0];
        var an = [ft[0] - H * 0.01, ft[1] - H * 0.06], kn = ik(hp, an, LL * 0.52, LL * 0.48, -1);
        bone(hp, kn, H * 0.085, MM); bone(kn, an, H * 0.07, MM); box(x, [ft[0] + H * 0.025, ft[1] - H * 0.035], H * 0.095, H * 0.04, 0, MM, 1);
        if (gar && !far) for (k = 0; k < 3; k++) px(x, ft[0] + H * 0.12, ft[1] - k * 2 * u, '#d6dee7'); // talons
      }
      var ua = H * 0.22, fa = H * 0.22, reach = ua + fa, AR = [], MN = glow ? lined(ramp(S().shade(base, 0.07)), glow) : ramp(S().shade(base, 0.07));
      function arm(far) { // the near arm a shade lighter than the body it hangs in front of
        var MM = far ? MB : MN, sh = far ? T(-H * 0.17, -H * 0.37) : T(H * 0.14, -H * 0.34), sw = walk ? Math.sin(t + (far ? 0 : Math.PI)) : 0;
        var rest = [sh[0] + H * (far ? 0.04 : 0.12) + sw * H * 0.1, Math.min(gy - H * 0.1, sh[1] + reach * 0.78)], top = [sh[0] - H * (far ? 0.07 : 0.03), sh[1] - reach * 0.86], hit = [sh[0] + H * (far ? 0.26 : 0.3), gy - H * 0.085];
        var hd = up ? mix(rest, top, up) : slam ? mix(rest, hit, slam) : recoil ? [rest[0] - recoil * H * 0.14, rest[1] - recoil * H * 0.12] : rest, el = ik(sh, hd, ua, fa, 1);
        bone(sh, el, H * 0.07, MM); bone(el, hd, H * 0.09, MM); box(x, hd, H * 0.1, H * 0.085, Math.atan2(hd[1] - el[1], hd[0] - el[0]), MM, 1); // upper arm, forearm, fist
        var pm = box(x, sh, H * 0.13, H * 0.1, lean + (far ? -0.25 : 0.15), MM, 1); // shoulder boulder over the arm root
        if (met) { px(x, sh[0] - H * 0.06, sh[1] - H * 0.03, MM.hi); px(x, sh[0] + H * 0.06, sh[1] - H * 0.04, MM.hi); } // rivets
        AR[far ? 0 : 1] = { sh: sh, hd: hd, pm: pm };
      }
      if (gar) { // far wing and tail, behind everything
        var sb = T(-H * 0.08, -H * 0.42), wv = up ? -0.5 + up * 1.5 : slam ? 0.8 - slam * 1.3 : recoil ? 0.5 : -0.55 + Math.sin(t) * 0.06;
        wing(x, [sb[0] - 2 * u, sb[1]], H * 0.8, wv, true, P, true);
        var p0 = T(-H * 0.16, -H * 0.03);
        for (k = 0; k < 4; k++) { var ta = 2.55 + k * 0.28 + Math.sin(t + k * 0.9) * 0.12, p1 = [p0[0] + Math.cos(ta) * H * 0.1, p0[1] + Math.sin(ta) * H * 0.1]; bone(p0, p1, H * (0.035 - k * 0.006), MB); p0 = p1; }
        poly(x, [p0[0] + u, p0[1] + u, p0[0] - H * 0.07, p0[1] - H * 0.03, p0[0] - H * 0.02, p0[1] - H * 0.08], MB.dk); // spade tip
      }
      leg(0.5, true); arm(true);
      box(x, T(0, -H * 0.02), H * 0.14, H * 0.08, lean * 0.4, M, 1); // pelvis
      box(x, T(H * 0.02, -H * 0.14), H * 0.15, H * 0.08, lean, M, 1); // abdomen
      var cs = box(x, T(H * 0.02, -H * 0.3), H * 0.29, H * 0.16, lean, M, 1); // chest, broad over a narrow waist
      var bk = gar ? cs : box(x, T(-H * 0.12, -H * 0.41), H * 0.14, H * 0.1, lean - 0.35, M, 1); // stone shell on the upper back
      if (gar) { var sb2 = T(-H * 0.04, -H * 0.43); wing(x, sb2, H * 0.85, (up ? -0.5 + up * 1.5 : slam ? 0.8 - slam * 1.3 : recoil ? 0.5 : -0.55 + Math.sin(t + 0.4) * 0.06) + 0.1, false, P, true); }
      if (met) { // riveted plates around a glowing core
        var co = T(H * 0.08, -H * 0.3), cc = P.lava || /브라스|고대/.test(nm) ? '#ff8a3d' : '#6fe4dc';
        blob(x, co[0], co[1], H * 0.06, H * 0.06, ramp('#141a26')); blob(x, co[0], co[1], H * 0.04, H * 0.04, ramp(cc)); px(x, co[0] - u * 0.6, co[1] - u * 0.6, '#f4f7fa');
        [[-0.19, -0.41], [0.25, -0.41], [-0.19, -0.19], [0.25, -0.19], [-0.12, -0.03], [0.13, -0.03]].forEach(function (r) { var q = T(H * r[0], H * r[1]); px(x, q[0], q[1], M.hi); px(x, q[0] + 1, q[1] + 1, M.dk); });
      } else if (P.el === 'holy') { var rn = T(H * 0.06, -H * 0.3); rc(x, rn[0] - H * 0.07, rn[1], H * 0.14, 1, '#fff0a8'); rc(x, rn[0], rn[1] - H * 0.07, 1, H * 0.14, '#fff0a8'); px(x, rn[0], rn[1], '#f4f7fa'); } // light rune
      else if (glow) { var fz = T(-H * 0.08, -H * 0.38); for (k = 0; k < H * 0.2; k++) { var fx = fz[0] + k * 0.85, fy = fz[1] + k * 0.6 + ((k * 7) % 3 === 0 ? 1 : 0); if (onMass(fx, fy, cs)) px(x, fx, fy, k % 5 ? glow : '#fff0a8'); } } // a glowing fissure
      leg(0, false);
      arm(false);
      var hd = T(H * 0.25, -H * 0.42 + slam * H * 0.03 - recoil * H * 0.02), hr = H * 0.115, op = slam > 0.5 ? 1 : recoil > 0.3 ? 0.8 : 0;
      if (gar) {
        var hc = ramp(S().shade(base, -0.45));
        tube(x, [hd[0] - hr * 0.3, hd[1] - hr * 0.55], [hd[0] - hr * 1.05, hd[1] - hr * 1.25], hr * 0.5, hr * 0.28, hc); tube(x, [hd[0] - hr * 1.05, hd[1] - hr * 1.25], [hd[0] - hr * 1.55, hd[1] - hr * 0.95], hr * 0.28, 1, hc); // horn
        box(x, hd, hr * 0.9, hr * 0.8, lean * 0.5, M, 1); // skull
        if (op) poly(x, [hd[0] + hr * 0.2, hd[1] + hr * 0.3, hd[0] + hr * 1.4, hd[1] + hr * 0.35, hd[0] + hr * 1.1, hd[1] + hr * (0.6 + op * 0.6)], '#2e0b14');
        box(x, [hd[0] + hr * 0.85, hd[1] + hr * 0.12], hr * 0.62, hr * 0.36, 0.08, M, 1); // snout
        box(x, [hd[0] + hr * 0.6, hd[1] + hr * (0.62 + op * 0.4)], hr * 0.62, hr * 0.24, 0.12 + op * 0.4, M, 1); // jaw
        for (k = 0; k < 3; k++) { px(x, hd[0] + hr * (0.6 + k * 0.32), hd[1] + hr * 0.5, '#f4f7fa'); if (op) px(x, hd[0] + hr * (0.45 + k * 0.3), hd[1] + hr * (0.42 + op * 0.4), '#d6dee7'); } // fangs
        poly(x, [hd[0] - hr * 0.45, hd[1] - hr * 0.2, hd[0] - hr * 0.1, hd[1] - hr * 0.45, hd[0] - hr * 1.0, hd[1] - hr * 0.55], M.sd); // ear
      } else {
        box(x, hd, hr * 1.05, hr * 0.9, lean * 0.6, M, 1); // head
        if (!met) box(x, [hd[0] + hr * 0.35, hd[1] + hr * (0.72 + op * 0.25)], hr * 0.75, hr * 0.3, lean * 0.6 + op * 0.2, M, 1); // jaw
        box(x, [hd[0] + hr * 0.3, hd[1] - hr * 0.5], hr * 0.95, hr * 0.32, lean * 0.6 + 0.06, M, 1); // brow
        if (/로열/.test(nm)) { var pl = ramp('#c4323a'), q0 = [hd[0] - hr * 0.2, hd[1] - hr * 0.8]; for (k = 0; k < 4; k++) tube(x, q0, [q0[0] - hr * (0.6 + k * 0.25), q0[1] - hr * (0.5 - k * 0.3) + Math.sin(t + k) * u * 0.5], hr * 0.4, 1, pl); } // crest plume
      }
      var ex = hd[0] + hr * (gar ? 0.35 : 0.45), ey = hd[1] - hr * (gar ? 0.2 : 0.12);
      rc(x, met ? hd[0] - hr * 0.1 : ex - hr * 0.45, ey - u * 0.6, met ? hr * 1.15 : hr * 0.95, Math.max(2, hr * 0.28), '#06070d'); // eye socket under the brow, a visor slit on automatons
      if (BLINK) rc(x, ex - 1, ey, 3, 1, S().shade(P.eye, -0.4));
      else { rc(x, ex - 1, ey - 0.5, Math.max(2, hr * 0.36), Math.max(1, hr * 0.18), P.eye); px(x, ex, ey - 0.5, '#fff0a8'); if (!gar) rc(x, ex - hr * 0.42, ey - 0.5, Math.max(1, hr * 0.2), Math.max(1, hr * 0.15), S().shade(P.eye, -0.25)); }
      if (P.moss || P.frost) [bk, cs, AR[1].pm, AR[0].pm].forEach(function (m) { cap(m, P.frost ? '#f4f7fa' : '#5c9e56', P.frost ? '#bff8ff' : '#3f804c'); });
      if (P.crystal || P.frost) for (k = 0; k < 3; k++) shard(x, T(-H * (0.2 - k * 0.08), -H * (0.47 + (k % 2) * 0.03)), H * (0.12 + (k % 2) * 0.07), -1.95 + k * 0.28, P.frost ? '#bff8ff' : '#ff6fc8', P.frost ? '#7ab8ff' : '#b067d4');
      if (P.lava && !met) for (k = 0; k < 4; k++) px(x, hip[0] + ((k * 37 + i * 11) % 30 - 15) * u * 0.7, hip[1] - H * 0.55 - ((i * 3 + k * 7) % 12) * u, k % 2 ? '#ffb24a' : '#ff8a3d'); // embers
      if (a > 1) { var A1 = AR[1]; dust(x, A1.hd[0] + H * 0.05, gy - 1, 7, u, M.dk); smear(x, A1.sh, reach * 0.95, Math.atan2(A1.hd[1] - A1.sh[1], A1.hd[0] - A1.sh[0]), 1.3, 3 * u); }
    },
    // brute on the heavy biped skeleton, in soft clay: bowed legs, a gut and a deep chest under a hunched back, long arms,
    // a small head thrust forward under a heavy brow, and the species' weapon (log club, stone maul, smith's hammer, spiked
    // mace, great axe; claws for yetis and Typhon) cocked overhead and brought down into the ground
    brute: function (x, P, W, H, anim, i, n) {
      var gy = H + 1, u = H / 36, f = i / n, t = f * 6.283, walk = anim === 'walk', a = atkK(anim, i), nm = P.name || '', k;
      var kind = /예티/.test(nm) ? 'yeti' : /트롤/.test(nm) ? 'troll' : /키클롭스/.test(nm) ? 'cyc' : /미노타우로스/.test(nm) ? 'mino' : /티폰/.test(nm) ? 'typhon' : 'giant';
      var col = kind === 'yeti' ? '#d6dee7' : kind === 'troll' ? (/미스트/.test(nm) ? '#4f7f74' : '#3f804c') : kind === 'cyc' ? '#b77a5c' : kind === 'mino' ? '#5a3a2e' : kind === 'typhon' ? '#425068' : '#8d8f9c';
      var M = ramp(col), MB = ramp(S().shade(col, -0.3)), DK = ramp(S().shade(col, -0.55)), SK = kind === 'yeti' ? ramp('#56657e') : M, SB = ramp(S().shade(SK.b, -0.3)), bel = S().shade(col, kind === 'yeti' ? -0.06 : 0.2);
      var up = anim === 'atk' && a < 0 ? -a : 0, slam = a > 0 ? Math.min(1, a) : 0, over = a > 1 ? a - 1 : 0, recoil = anim === 'hurt' ? -a : 0, fur = kind === 'yeti' || kind === 'mino';
      var LL = H * 0.3, cx = W * 0.4 + slam * H * 0.06 - recoil * 2 * u, bob = walk ? Math.abs(Math.sin(t)) * u * 1.6 : Math.sin(t) * u * 0.6;
      var hip = [cx, gy - LL - H * 0.03 + up * H * 0.03 + slam * H * 0.05 + over * H * 0.08 - bob];
      var lean = 0.24 + slam * 0.3 - up * 0.28 - recoil * 0.3, lc = Math.cos(lean), ls = Math.sin(lean);
      function T(dx, dy) { return [hip[0] + dx * lc - dy * ls, hip[1] + dx * ls + dy * lc]; }
      function leg(ph, far) {
        var MM = far ? MB : M, hp = far ? [hip[0] - H * 0.06, hip[1] - u] : [hip[0] + H * 0.05, hip[1]], ft;
        if (walk) ft = step(f + ph, hp[0] + H * 0.03, H * 0.22, H * 0.08, gy);
        else ft = [hp[0] + (far ? -H * 0.08 : H * 0.07) + slam * (far ? -H * 0.07 : H * 0.05) - recoil * H * 0.03, gy, 0];
        var an = [ft[0] - H * 0.01, ft[1] - H * 0.05], kn = ik(hp, an, LL * 0.56, LL * 0.5, -1);
        tube(x, hp, kn, H * 0.19, H * 0.12, MM); tube(x, kn, an, H * 0.125, H * 0.09, MM);
        if (kind === 'mino') poly(x, [an[0] - H * 0.045, an[1] - u, an[0] + H * 0.05, an[1] - u, an[0] + H * 0.065, gy + 0.5, an[0] - H * 0.055, gy + 0.5], far ? '#0d1018' : '#263042'); // hoof
        else blob(x, ft[0] + H * 0.035, gy - H * 0.032, H * 0.085, H * 0.038, far ? SB : SK);
        if (fur && H > 30) tuft(x, kn[0] - H * 0.03, kn[1] + H * 0.03, H * 0.08, 2.2, H * 0.05, MM); // shaggy knee
      }
      var ua = H * 0.23, fa = H * 0.22, R0 = ua + fa, WP = kind === 'troll' ? 'club' : kind === 'giant' ? 'maul' : kind === 'cyc' ? (/대장장이/.test(nm) ? 'hammer' : 'mace') : kind === 'mino' ? 'axe' : null;
      // the weapon rests on the shoulder (hand at the chest, haft up and back), is cocked behind the head, then comes down
      var th0 = WP ? 1.0 : 1.35, wa0 = WP ? -2.3 : 1.1, th = up ? th0 - up * (th0 + 1.9) : slam ? th0 - slam * (th0 - 0.75) : recoil ? th0 + recoil * 0.6 : th0 + (walk ? Math.sin(t + Math.PI) * (WP ? 0.12 : 0.35) : Math.sin(t) * 0.04);
      var wa = up ? wa0 - up * 1.3 : slam ? wa0 + slam * 3.3 : wa0 - recoil * 0.4 + (walk ? Math.sin(t) * 0.06 : 0), TIP = null, WL = H * (WP === 'axe' ? 0.55 : 0.45);
      function weapon(hd) { // held through the fist: the fist is drawn over the haft
        if (slam) wa = wa0 + slam * (Math.asin(Math.max(-1, Math.min(1, (gy - H * 0.05 - hd[1]) / WL))) - wa0); // the head lands on the ground, not under it
        var dx = Math.cos(wa), dy = Math.sin(wa), nx = -dy, ny = dx, b0 = [hd[0] - dx * H * 0.07, hd[1] - dy * H * 0.07], tip = [hd[0] + dx * WL, hd[1] + dy * WL], hc = mix(hd, tip, 0.88);
        if (WP === 'club') {
          tube(x, b0, tip, H * 0.06, H * 0.13, ramp('#624034'));
          for (k = 0; k < 3; k++) { var sp2 = mix(hd, tip, 0.62 + k * 0.14), sg = k % 2 ? 1 : -1; poly(x, [sp2[0] + nx * sg * H * 0.04, sp2[1] + ny * sg * H * 0.04, sp2[0] + nx * sg * H * 0.1 + dx * u, sp2[1] + ny * sg * H * 0.1 + dy * u, sp2[0] + nx * sg * H * 0.04 + dx * 2.5 * u, sp2[1] + ny * sg * H * 0.04 + dy * 2.5 * u], '#8d9bb0'); } // iron spikes
        } else if (WP === 'mace') {
          tube(x, b0, tip, H * 0.05, H * 0.1, ramp('#56657e'));
          for (k = 0; k < 4; k++) { var ma = wa + (k - 1.5) * 1.1, mp = [hc[0] + Math.cos(ma) * H * 0.05, hc[1] + Math.sin(ma) * H * 0.05]; poly(x, [mp[0] - Math.sin(ma) * u * 1.5, mp[1] + Math.cos(ma) * u * 1.5, mp[0] + Math.cos(ma) * H * 0.06, mp[1] + Math.sin(ma) * H * 0.06, mp[0] + Math.sin(ma) * u * 1.5, mp[1] - Math.cos(ma) * u * 1.5], '#b0bccb'); }
        } else {
          tube(x, b0, tip, H * 0.035, H * 0.035, ramp('#4a302a')); // haft
          if (WP === 'axe') [1, -1].forEach(function (sg) { poly(x, [hc[0] + nx * sg * H * 0.02 - dx * H * 0.1, hc[1] + ny * sg * H * 0.02 - dy * H * 0.1, hc[0] + nx * sg * H * 0.19 - dx * H * 0.15, hc[1] + ny * sg * H * 0.19 - dy * H * 0.15, hc[0] + nx * sg * H * 0.23, hc[1] + ny * sg * H * 0.23, hc[0] + nx * sg * H * 0.19 + dx * H * 0.15, hc[1] + ny * sg * H * 0.19 + dy * H * 0.15, hc[0] + nx * sg * H * 0.02 + dx * H * 0.1, hc[1] + ny * sg * H * 0.02 + dy * H * 0.1], sg > 0 ? '#b0bccb' : '#8d9bb0'); });
          else box(x, hc, H * (WP === 'maul' ? 0.12 : 0.085), H * (WP === 'maul' ? 0.075 : 0.05), wa + 1.571, ramp(WP === 'maul' ? '#8d9bb0' : '#425068')); // maul or hammer head across the haft
        }
        TIP = tip;
      }
      var AR = [];
      function arm(far) {
        var MM = far ? MB : M, sh = far ? T(-H * 0.1, -H * 0.38) : T(H * 0.13, -H * 0.35);
        var ta = far ? (up ? 1.35 - up * 1.9 : slam ? 1.35 + slam * 0.7 : recoil ? 1.9 : 1.35 + (walk ? Math.sin(t) * 0.35 : 0)) : th, rr = R0 * (far || !WP ? (slam ? 0.97 : 0.84) : up ? 0.6 + up * 0.32 : slam ? 0.6 + slam * 0.37 : 0.6);
        var hd = [sh[0] + Math.cos(ta) * rr, Math.min(gy - H * 0.06, sh[1] + Math.sin(ta) * rr)], el = ik(sh, hd, ua, fa, 1);
        if (!far) Z(1);
        blob(x, sh[0], sh[1], H * 0.11, H * 0.1, MM); // deltoid
        tube(x, sh, el, H * 0.15, H * 0.12, MM); tube(x, el, hd, H * (fur ? 0.15 : 0.13), H * 0.11, MM);
        if (!far && WP) weapon(hd);
        blob(x, hd[0] + H * 0.02, hd[1] + H * 0.01, H * 0.075, H * 0.07, kind === 'yeti' ? (far ? SB : SK) : MM); // fist
        if (fur && H > 30) tuft(x, el[0], el[1] + H * 0.02, H * 0.08, 2.4, H * 0.06, MM); // elbow fur
        if (kind === 'yeti' || kind === 'typhon') for (k = 0; k < 3; k++) px(x, hd[0] + H * 0.09, hd[1] + (k - 1) * 2 * u, '#f4f7fa'); // claws
        if (!far) Z(0);
        AR[far ? 0 : 1] = { sh: sh, hd: hd };
      }
      if (kind === 'typhon') for (var tl = 0; tl < 2; tl++) { // two serpent tails coil out behind the hips, each ending in a snake head
        var p0 = [hip[0] - H * 0.08, hip[1] - H * 0.02], TT = ramp(tl ? '#1f7f80' : '#2aa8a8');
        for (k = 0; k < 6; k++) { var ta2 = 2.7 + tl * 0.35 + k * (tl ? -0.22 : 0.3) + Math.sin(t + k * 0.7 + tl) * 0.18, p1 = [p0[0] + Math.cos(ta2) * H * 0.085, p0[1] + Math.sin(ta2) * H * 0.085]; tube(x, p0, p1, H * (0.11 - k * 0.012), H * (0.1 - k * 0.012), TT); p0 = p1; }
        blob(x, p0[0], p0[1], H * 0.05, H * 0.04, TT); px(x, p0[0] - H * 0.03, p0[1] - u, '#ffd36b');
      }
      leg(0.5, true); arm(true);
      var gut = T(H * 0.05, -H * 0.1), ch = T(H * 0.07, -H * 0.31), hm = T(-H * 0.04, -H * 0.4), br = walk ? 1 : 1 + Math.sin(t) * 0.025;
      blob(x, gut[0], gut[1], H * 0.2, H * 0.17, M, bel, 1); // gut
      blob(x, ch[0], ch[1], H * 0.25 * br, H * 0.17 * br, M, null, 1); // chest
      blob(x, hm[0], hm[1], H * 0.16, H * 0.1, M, null, 1); // hunched back
      if (fur) for (k = 0; k < 6; k++) { var fp = T(-H * (0.22 - k * 0.06), -H * (0.42 + Math.sin(k * 1.3) * 0.04)); tuft(x, fp[0], fp[1], H * 0.08, 3.6 + k * 0.08, H * 0.06, M); } // shaggy back
      if (kind === 'troll') for (k = 0; k < 5; k++) { var mp = T(-H * (0.2 - k * 0.07), -H * 0.47 + (k % 2) * u); rc(x, mp[0], mp[1], 3 * u, 2 * u, k % 2 ? '#5c9e56' : '#86bf68'); } // moss on the back
      leg(0, false);
      if (kind === 'troll' || kind === 'giant' || kind === 'cyc' || kind === 'mino') { // belt and loincloth (a leather apron on the smith)
        var CL = kind === 'cyc' ? '#7d5442' : kind === 'mino' ? '#561424' : kind === 'giant' ? '#56657e' : '#4a302a', l0 = T(H * 0.04, -H * 0.03), l1 = T(H * 0.2, -H * 0.02), sw = walk ? Math.sin(t) * u : 0;
        poly(x, [l0[0], l0[1], l1[0], l1[1], l1[0] - H * 0.01 + sw, l1[1] + H * 0.16, l0[0] + H * 0.03 + sw, l0[1] + H * 0.15], CL);
        if (/대장장이/.test(nm)) { var a0 = T(H * 0.12, -H * 0.36), a1 = T(H * 0.26, -H * 0.3); poly(x, [a0[0], a0[1], a1[0], a1[1], l1[0] + H * 0.02, l1[1] + H * 0.1, l0[0] + H * 0.06, l0[1] + H * 0.1], '#7d5442'); }
        tube(x, T(-H * 0.19, -H * 0.04), T(H * 0.23, -H * 0.03), H * 0.055, H * 0.055, ramp('#352322')); var bu = T(H * 0.16, -H * 0.035); rc(x, bu[0] - u, bu[1] - u, 2 * u, 2 * u, '#ffb24a');
      }
      var hd = T(H * 0.3, -H * 0.42 + recoil * H * 0.03), hr = H * 0.095, op = slam > 0.5 ? 1 : recoil > 0.3 ? 0.7 : up > 0.8 ? 0.35 : 0;
      if (kind === 'mino') { // bull head: long muzzle, nose ring, sideways ears, horns sweeping forward
        tube(x, [hd[0] - hr * 0.5, hd[1] - hr * 0.55], [hd[0] - hr * 1.25, hd[1] - hr * 1.05], hr * 0.55, hr * 0.3, ramp('#a89c88')); // far horn
        blob(x, hd[0], hd[1], hr, hr * 0.92, M, null, 1);
        var m0 = [hd[0] + hr * 0.4, hd[1] + hr * 0.1], m1 = [hd[0] + hr * 1.3, hd[1] + hr * 0.6];
        if (op) poly(x, [m0[0], m0[1] + hr * 0.5, m1[0] + hr * 0.1, m1[1] + hr * 0.25, m1[0] - hr * 0.3, m1[1] + hr * (0.4 + op * 0.5)], '#2e0b14');
        tube(x, m0, m1, hr * 1.15, hr * 0.85, M); rc(x, m1[0] - u, m1[1] - u, 2 * u, Math.max(1, u), '#0d1018'); rc(x, m1[0] - u * 0.5, m1[1] + u * 0.8, 2 * u, Math.max(1, u), '#ffd36b'); // nostril, ring
        poly(x, [hd[0] - hr * 0.3, hd[1] - hr * 0.35, hd[0] - hr * 1.15, hd[1] - hr * 0.3, hd[0] - hr * 0.4, hd[1] + hr * 0.05], M.sd); // ear
        var hc2 = ramp('#e8dcc8'); tube(x, [hd[0] - hr * 0.05, hd[1] - hr * 0.65], [hd[0] + hr * 0.55, hd[1] - hr * 1.3], hr * 0.55, hr * 0.32, hc2); tube(x, [hd[0] + hr * 0.55, hd[1] - hr * 1.3], [hd[0] + hr * 1.05, hd[1] - hr * 1.45], hr * 0.32, 1, hc2);
      } else {
        var jw0 = [hd[0] - hr * 0.2, hd[1] + hr * 0.5], jw1 = [hd[0] + hr * 0.8, hd[1] + hr * (0.75 + op * 0.5)];
        if (kind === 'typhon') for (k = 0; k < 3; k++) poly(x, [hd[0] - hr * 0.3, hd[1] - hr * (0.3 - k * 0.3), hd[0] - hr * 1.3, hd[1] - hr * (0.9 - k * 0.5), hd[0] - hr * 0.5, hd[1] + hr * (0.1 + k * 0.3)], k % 2 ? '#2aa8a8' : '#1f7f80'); // frills
        if (op) poly(x, [hd[0] + hr * 0.1, hd[1] + hr * 0.35, hd[0] + hr * 1.05, hd[1] + hr * 0.3, jw1[0] + hr * 0.1, jw1[1] - hr * 0.15, hd[0] + hr * 0.1, hd[1] + hr * 0.75], '#2e0b14'); // mouth
        tube(x, jw0, jw1, hr * 1.0, hr * (kind === 'troll' ? 0.85 : 0.7), SK); // jaw (a troll's underbite juts)
        blob(x, hd[0], hd[1], hr, hr * 0.92, M, null, 1); // skull
        if (kind === 'yeti') blob(x, hd[0] + hr * 0.42, hd[1] + hr * 0.12, hr * 0.6, hr * 0.62, SK); // bare face in the fur
        if (kind === 'typhon') tube(x, [hd[0] + hr * 0.3, hd[1]], [hd[0] + hr * 1.3, hd[1] + hr * 0.25], hr * 0.9, hr * 0.55, M); // reptile snout
        tube(x, [hd[0] - hr * 0.1, hd[1] - hr * 0.45], [hd[0] + hr * 0.95, hd[1] - hr * 0.32], hr * 0.6, hr * 0.48, M); // brow ridge
        if (kind === 'troll') { tube(x, [hd[0] + hr * 0.75, hd[1] - hr * 0.15], [hd[0] + hr * 1.35, hd[1] + hr * 0.4], hr * 0.45, hr * 0.3, M); // long drooping nose
          poly(x, [hd[0] - hr * 0.35, hd[1] - hr * 0.1, hd[0] - hr * 0.05, hd[1] - hr * 0.4, hd[0] - hr * 1.3, hd[1] - hr * 0.6], M.sd); // ear swept back
          for (k = 0; k < 4; k++) tuft(x, hd[0] - hr * (0.4 - k * 0.25), hd[1] - hr * 0.75, hr * 0.7, -2.5 - k * 0.15, hr * 0.35, DK); // scraggly hair
          poly(x, [jw1[0] - hr * 0.35, jw1[1] - hr * 0.1, jw1[0] - hr * 0.1, jw1[1] - hr * 0.1, jw1[0] - hr * 0.25, jw1[1] - hr * 0.75], '#f2cfa8'); } // tusk
        else if (kind === 'giant' || kind === 'cyc') { blob(x, hd[0] + hr * 0.95, hd[1] + hr * 0.05, hr * 0.28, hr * 0.26, M); blob(x, hd[0] - hr * 0.55, hd[1] + hr * 0.05, hr * 0.22, hr * 0.28, M); // nose, ear
          if (kind === 'giant') for (k = 0; k < 4; k++) tuft(x, jw0[0] + hr * (0.2 + k * 0.25), jw1[1] + hr * 0.1, hr * (0.9 - k * 0.1), 1.75 - k * 0.12, hr * 0.45, ramp('#7d5442')); // beard
          if (kind === 'cyc') tube(x, [hd[0] + hr * 0.2, hd[1] - hr * 0.75], [hd[0] + hr * 0.35, hd[1] - hr * 1.3], hr * 0.4, 1, ramp('#d8ae88')); } // a single horn
        else if (kind === 'yeti') for (k = 0; k < 5; k++) tuft(x, hd[0] - hr * (0.5 - k * 0.25), hd[1] - hr * 0.7, hr * 0.7, -2.2 - k * 0.2, hr * 0.4, M); // fur crest
        if (op) for (k = 0; k < 3; k++) { px(x, hd[0] + hr * (0.45 + k * 0.22), hd[1] + hr * 0.4, '#f4f7fa'); px(x, jw1[0] - hr * (0.2 + k * 0.22), jw1[1] - hr * 0.35, '#d6dee7'); } // teeth
      }
      var ex = hd[0] + hr * 0.5, ey = hd[1] - hr * 0.12;
      if (kind === 'cyc') { if (BLINK) rc(x, ex - hr * 0.3, ey, hr * 0.6, 1, '#141a26'); else { rc(x, ex - hr * 0.3, ey - hr * 0.22, hr * 0.62, hr * 0.44, '#f4f7fa'); rc(x, ex, ey - hr * 0.12, Math.max(2, hr * 0.24), Math.max(2, hr * 0.26), P.eye); px(x, ex + 1, ey - hr * 0.08, '#06070d'); } }
      else if (kind !== 'mino') eye(x, ex, ey, P.eye, true);
      else eye(x, hd[0] + hr * 0.3, hd[1] - hr * 0.2, P.eye, true);
      arm(false);
      if (a > 1) { var hit = TIP || AR[1].hd, A1 = AR[1], rr2 = Math.sqrt((hit[0] - A1.sh[0]) * (hit[0] - A1.sh[0]) + (hit[1] - A1.sh[1]) * (hit[1] - A1.sh[1])); dust(x, hit[0], gy - 1, 8, u, M.dk); smear(x, A1.sh, rr2, Math.atan2(hit[1] - A1.sh[1], hit[0] - A1.sh[0]), 1.5, 3 * u); }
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
  function fwing(x, sh, len, sp, fold, MW, ML, dark) {
    var A1 = 3.9 + sp * 0.6 - fold * 0.9, A2 = 3.45 + sp * 0.65 - fold * 0.4, A3 = A2 - 0.15 + sp * 0.15, k;
    var el = [sh[0] + Math.cos(A1) * len * (0.26 - fold * 0.1), sh[1] + Math.sin(A1) * len * (0.26 - fold * 0.1)], wr = [el[0] + Math.cos(A2) * len * (0.3 - fold * 0.08), el[1] + Math.sin(A2) * len * (0.3 - fold * 0.08)], tp = [wr[0] + Math.cos(A3) * len * (0.34 - fold * 0.12), wr[1] + Math.sin(A3) * len * (0.34 - fold * 0.12)];
    for (k = 5; k >= 0; k--) { var b = mix(wr, tp, 0.2 + k * 0.16), ang = A3 - 0.2 - (5 - k) * 0.22 * (1 - fold * 0.6), fln = len * (0.36 - (5 - k) * 0.02) * (1 - fold * 0.4); feather(x, b, ang, fln, len * 0.05, k % 2 ? MW.b : MW.sd); if (dark) feather(x, [b[0] + Math.cos(ang) * fln * 0.62, b[1] + Math.sin(ang) * fln * 0.62], ang, fln * 0.38, len * 0.04, MW.dk); }
    for (k = 0; k < 5; k++) feather(x, mix(sh, wr, 0.25 + k * 0.19), A2 - 1.25 - k * 0.06, len * 0.3 * (1 - fold * 0.4), len * 0.06, k % 2 ? MW.sd : MW.b); // secondaries
    var cv = function (p, d) { return [p[0] + Math.cos(A2 - 1.35) * d, p[1] + Math.sin(A2 - 1.35) * d]; };
    poly(x, fl([sh, el, wr, cv(wr, len * 0.1), cv(el, len * 0.18), cv(sh, len * 0.16)]), ML.b); // coverts
    tube(x, sh, el, len * 0.07, len * 0.05, ML); tube(x, el, wr, len * 0.05, len * 0.035, ML);
  }
  // bat: a furry body hung under membrane wings that beat fast, tall ears, a pug snout with fangs, feet trailing; it
  // folds and dives to bite; the echo bat screams rings of sound
  function bat(x, P, W, H, anim, i, n) {
    var u = H / 20, gy = H + 1, f = i / n, t = f * 6.283, walk = anim === 'walk', a = atkK(anim, i), nm = P.name || '', k;
    var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? -a : 0;
    var M = ramp(P.col), MD = ramp(S().shade(P.col, -0.25)), MW = ramp(S().shade(P.col, 0.2)), MWF = ramp(S().shade(P.col, 0.02));
    G.tex[matId(M)] = 1;
    var beat = Math.sin(t * 2), sp = up ? 0.95 : hit ? -0.7 : recoil ? 0.6 : beat * 0.9, big = /자이언트/.test(nm) ? 1.1 : 1;
    var cx = W * 0.5 + hit * H * 0.18 - recoil * H * 0.06, cy = gy - H * 0.5 + beat * u * 1.5 - up * H * 0.06 + hit * H * 0.08, pitch = hit * 0.5 - up * 0.2;
    var WS = [cx + Math.sin(pitch) * H * 0.08, cy - H * 0.08], WLn = H * 0.78 * big;
    dwing(x, [WS[0] - 2 * u, WS[1] - u], WLn * 0.92, Math.min(1, sp + 0.2), MD, MWF, [cx - H * 0.06, cy + H * 0.12]);
    for (k = -1; k <= 1; k += 2) { var fb = [cx - H * 0.06 + k * u, cy + H * 0.15], ft = [fb[0] - H * 0.08 + Math.sin(t + k) * u, fb[1] + H * 0.12]; tube(x, fb, ft, H * 0.04, H * 0.03, MD); px(x, ft[0] - u, ft[1] + 1, '#d6dee7'); } // feet trailing
    blob(x, cx, cy + H * 0.02, H * 0.15 * big, H * 0.19 * big, M, null, 1); // furry body
    var hp = [cx + H * (0.12 + hit * 0.04), cy - H * (0.14 - hit * 0.06)];
    for (k = 0; k < 2; k++) { var ex = hp[0] - H * (0.02 + k * 0.07); poly(x, [ex - H * 0.05, hp[1] - H * 0.04, ex + H * 0.04, hp[1] - H * 0.06, ex - H * 0.03 - (k ? H * 0.03 : 0), hp[1] - H * (0.3 - k * 0.04)], k ? MD.b : M.b); if (!k) poly(x, [ex - H * 0.025, hp[1] - H * 0.07, ex + H * 0.015, hp[1] - H * 0.08, ex - H * 0.025, hp[1] - H * 0.22], '#c4626e'); } // ears, pink inside
    blob(x, hp[0], hp[1], H * 0.12, H * 0.11, M, null, 1);
    tube(x, [hp[0] + H * 0.06, hp[1] + H * 0.01], [hp[0] + H * 0.14, hp[1] + H * 0.03], H * 0.08, H * 0.06, MD); px(x, hp[0] + H * 0.15, hp[1] + H * 0.01, '#141a26'); // pug snout
    var op = up > 0.4 ? 0.6 : hit > 0.2 ? 1 : 0.2;
    rc(x, hp[0] + H * 0.07, hp[1] + H * 0.06, H * 0.08, Math.max(1, H * 0.06 * op), '#2e0b14'); px(x, hp[0] + H * 0.09, hp[1] + H * 0.06, '#f4f7fa'); px(x, hp[0] + H * 0.13, hp[1] + H * 0.06, '#f4f7fa'); // mouth with fangs
    if (!BLINK) { rc(x, hp[0] + H * 0.03, hp[1] - H * 0.04, 2, 2, P.eye === '#ef5a45' ? '#ff3030' : P.eye); px(x, hp[0] + H * 0.03, hp[1] - H * 0.04, '#fff0a8'); }
    dwing(x, WS, WLn, sp, M, MW, [cx - H * 0.04, cy + H * 0.14]);
    if (/에코/.test(nm) && (up > 0.5 || hit > 0.2)) for (k = 0; k < 3; k++) { var rr = H * (0.12 + k * 0.1 + hit * 0.15); for (var ra = -0.6; ra <= 0.6; ra += 0.12) px(x, hp[0] + H * 0.15 + Math.cos(ra) * rr, hp[1] + Math.sin(ra) * rr, k % 2 ? '#7ab8ff' : '#bff8ff'); } // rings of sound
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
    var wo = 0.4 + 0.6 * Math.abs(Math.sin(t * 3)), WC2 = coral ? ['#3f80e0', '#6fe4dc', '#d8fff8'] : ['#7ab8ff', '#d8f4ff', '#ffffff'];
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
      tube(x, [cx - Z2 * 0.01, cy + Z2 * 0.1], [cx - Z2 * 0.04, cy + Z2 * 0.24], Z2 * 0.035, Z2 * 0.03, skin); tube(x, [cx + Z2 * 0.03, cy + Z2 * 0.1], [cx + Z2 * 0.01, cy + Z2 * 0.23], Z2 * 0.035, Z2 * 0.03, skin); // legs
      for (k = 0; k < 4; k++) poly(x, [cx + Z2 * (k * 0.025 - 0.04), cy - Z2 * 0.02, cx + Z2 * (k * 0.025 - 0.02), cy - Z2 * 0.02, cx + Z2 * (k * 0.04 - 0.09), cy + Z2 * 0.14], k % 2 ? dress.b : dress.li); // petal skirt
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
    for (k = 0; k < 5; k++) px(x, cx - Z2 * (0.1 + k * 0.06), cy + Z2 * 0.05 + Math.sin(t * 2 + k) * u * 2, k % 2 ? '#fff0a8' : '#f4f7fa'); // sparkle trail
  }
  // hawks and ravens: a teardrop body under feathered wings, a fanned tail, a hooked beak and a hard brow; it mantles
  // with wings high and screams, then folds its wings and dives, talons thrust forward
  DRAW.bird = function (x, P, W, H, anim, i, n) {
    if (P.bat) return bat(x, P, W, H, anim, i, n);
    if (P.butterfly) return flutter(x, P, W, H, anim, i, n);
    var u = H / 20, gy = H + 1, f = i / n, t = f * 6.283, walk = anim === 'walk', a = atkK(anim, i), nm = P.name || '', k;
    var up = anim === 'atk' && a < 0 ? -a : 0, hit = a > 0 ? Math.min(1, a) : 0, recoil = anim === 'hurt' ? -a : 0, raven = /레이븐/.test(nm);
    var M = ramp(raven ? '#263042' : P.col), MD = ramp(S().shade(raven ? '#263042' : P.col, -0.32)), ML = ramp(S().shade(raven ? '#3a4a6a' : P.col, 0.12)), bel = raven ? null : S().shade(P.col, 0.35);
    G.tex[matId(M)] = 2;
    var beat = Math.sin(t * (walk ? 2 : 1)), sp = up ? 0.95 : hit ? -0.3 : recoil ? 0.7 : beat, fold = hit * 0.85;
    var cx = W * 0.5 + hit * H * 0.2 - up * H * 0.05 - recoil * H * 0.06, cy = gy - H * 0.5 + (up || hit ? 0 : beat * u * 1.5) - up * H * 0.08 + hit * H * 0.12;
    var pitch = hit * 0.45 - up * 0.25 + (walk ? 0.1 : 0), pc = Math.cos(pitch), ps = Math.sin(pitch);
    function rot(dx, dy) { return [cx + dx * pc - dy * ps, cy + dx * ps + dy * pc]; }
    var WS = rot(H * 0.02, -H * 0.1), WLn = H * (raven ? 0.8 : 0.86);
    fwing(x, [WS[0] + u, WS[1] - 3 * u], WLn * 0.9, Math.min(1, sp + 0.35), fold, ramp(S().shade(raven ? '#263042' : P.col, -0.4)), MD, !raven); // far wing, peeking above the near one
    var tb = rot(-H * 0.2, -H * 0.01); for (k = 0; k < 5; k++) feather(x, tb, 3.14 + pitch + (k - 2) * 0.17 + Math.sin(t + k) * 0.04, H * (0.3 - Math.abs(k - 2) * 0.03), H * 0.04, k % 2 ? MD.b : M.b); // fanned tail
    var talon = hit > 0.2 || up > 0.5, lt = talon ? rot(H * (0.22 + hit * 0.1), H * (0.22 + hit * 0.05)) : rot(-H * 0.06, H * 0.2), YL = ramp('#e8b04a');
    tube(x, rot(H * 0.02, H * 0.1), lt, H * 0.05, H * 0.035, YL); // leg
    for (k = 0; k < 3; k++) { var ca = (talon ? 0.2 : 1.2) + (k - 1) * 0.55, c1 = [lt[0] + Math.cos(ca) * H * 0.06, lt[1] + Math.sin(ca) * H * 0.06]; tube(x, lt, c1, 1.6, 1.2, YL); px(x, c1[0] + Math.cos(ca + 0.9), c1[1] + Math.sin(ca + 0.9), '#141a26'); } // talons
    var bp = rot(0, 0); blob(x, bp[0], bp[1], H * 0.25, H * 0.17, M, bel, 1); var ch = rot(H * 0.13, -H * 0.03); blob(x, ch[0], ch[1], H * 0.17, H * 0.17, M, bel, 1); // body and chest
    if (!raven) for (k = 0; k < 4; k++) { var bc = rot(H * (0.04 + (k % 2) * 0.07), H * (0.03 + k * 0.025)); px(x, bc[0], bc[1], MD.b); px(x, bc[0] + 1, bc[1] + 1, MD.b); } // chest barring
    var hp = rot(H * 0.28, -H * (0.13 + up * 0.04)), op = up > 0.5 ? 0.8 : recoil > 0.3 ? 0.5 : 0, BK = raven ? '#141a26' : '#e8b04a';
    blob(x, hp[0], hp[1], H * 0.125, H * 0.115, M, null, 1);
    poly(x, [hp[0] + H * 0.07, hp[1] - H * 0.03, hp[0] + H * (raven ? 0.22 : 0.19), hp[1] + H * (raven ? 0.01 : 0.0), hp[0] + H * (raven ? 0.2 : 0.17), hp[1] + H * (raven ? 0.03 : 0.06), hp[0] + H * 0.08, hp[1] + H * 0.03], BK); // upper beak, hooked on hawks
    if (op) poly(x, [hp[0] + H * 0.07, hp[1] + H * 0.04, hp[0] + H * 0.16, hp[1] + H * (0.05 + op * 0.06), hp[0] + H * 0.08, hp[1] + H * 0.07], raven ? '#263042' : '#c48a3a'); // open lower beak
    poly(x, [hp[0] - H * 0.02, hp[1] - H * 0.06, hp[0] + H * 0.09, hp[1] - H * 0.05, hp[0] + H * 0.06, hp[1] - H * 0.02], MD.b); // hard brow
    if (!BLINK) { rc(x, hp[0] + H * 0.035, hp[1] - H * 0.035, 2, 2, raven ? '#141a26' : '#ffd36b'); px(x, hp[0] + H * 0.045, hp[1] - H * 0.025, raven ? '#d6dee7' : '#141a26'); } else rc(x, hp[0] + H * 0.03, hp[1] - H * 0.02, 3, 1, '#141a26');
    if (/아르테미스/.test(nm)) { var mn = [hp[0] - H * 0.03, hp[1] - H * 0.08]; px(x, mn[0], mn[1], '#e8eef4'); px(x, mn[0] + 1, mn[1] - 1, '#e8eef4'); px(x, mn[0] + 2, mn[1] - 1, '#e8eef4'); } // a silver crescent
    fwing(x, WS, WLn, sp, fold, raven ? ramp('#2a3450') : M, ML, !raven); // near wing
    if (/블리자드/.test(nm)) for (k = 0; k < 6; k++) px(x, cx - H * 0.6 + ((k * 41 + i * 9) % 60) / 60 * H * 1.2, cy - H * 0.4 + ((k * 23 + i * 5) % 40) / 40 * H * 0.8, '#f4f7fa'); // snow in its wake
    if (a > 1) speed(x, cx - H * 0.25, cy, H * 0.35, H * 0.09);
  };

  // ---------------- public ----------------
  var SIZE = { chest: [2, 1.6], beast: [2.4, 1.35], dragon: [3.2, 1.65], serpent: [2.8, 1.25], bird: [2.4, 1.2], bug: [2.6, 1.2], fish: [2.4, 1.1], plant: [1.8, 1.2], kraken: [1.9, 1.3], core: [2, 1.2], ghost: [1.8, 1.2], golem: [2, 1.3], brute: [2, 1.3], slime: [2, 1.45] };
  function sprite(cls, hpx, anim, idx, grade, night) {
    var P = spec(cls); P.name = cls.name;
    if (P.body === 'rig') return rigSprite(P, hpx, anim, idx, grade, night);
    var nf = NF[anim] || 6, i = ((idx % nf) + nf) % nf, H = Math.max(10, Math.round(hpx)), key = cls.name + '|' + H + anim + i + (grade >= 4 ? 'g' : '') + (night ? 'n' : '');
    if (cache[key]) return cache[key];
    var dim = SIZE[P.body] || SIZE.beast, W = Math.round(H * dim[0]) + 8, CH = Math.round(H * dim[1]) + 6, c = S().canvas(W, CH), x = c.getContext('2d');
    BLINK = (anim === 'idle' && i === 6) || anim === 'hurt'; EYEH = H; CUR = P; G = gbuf(W, CH, 4, CH - H - 3, H); ZB = 0; SEP = false;
    (DRAW[P.body] || DRAW.beast)(x, P, W - 8, H, anim, i, nf);
    resolve(c); G = null; ZB = 0; SEP = false; BLINK = false;
    if (night || grade >= 4) { x.globalCompositeOperation = 'source-atop'; x.fillStyle = night ? 'rgba(40,16,80,0.34)' : 'rgba(255,220,120,0.14)'; x.fillRect(0, 0, W, CH); x.globalCompositeOperation = 'source-over'; }
    return keep(key, S().snap(S().outline(rimTint(c, RIM[P.el] || RIM.none))));
  }
  // humanoid monsters: the character rig with their look, scaled by whole steps when much larger than a person
  function rigSprite(P, hpx, anim, idx, grade, night) {
    var look = {}, L = P.look, k;
    look.skin = '#e0a982'; look.hair = '#24181a'; look.cloth = '#263042';
    for (k in L) look[k] = L[k];
    if (night) look.cloth = S().shade(look.cloth, -0.25);
    var ra = anim === 'atk' ? O.rig.attackAnim(look.weapon) : anim === 'hurt' ? 'hurt' : anim, A = O.rig.ANIM[ra] || O.rig.ANIM.idle, n = A.frames.length, fi = anim === 'atk' ? (idx <= 3 ? idx : Math.min(n - 1, 4 + Math.round((idx - 4) / (NF.atk - 5) * (n - 5)))) : idx % n, fr = O.rig.frame(look, ra, fi);
    var scale = Math.max(1, Math.round(hpx / (L.small ? 34 : L.big ? 40 : 46))), key = 'rig|' + P.name + scale + ra + fi + (night ? 'n' : '');
    if (cache[key]) return cache[key];
    // re-frame so the feet sit at the bottom centre like every monster sprite (rig frames anchor feet at FX, FY)
    var half = Math.max(O.rig.FX, O.rig.CW - O.rig.FX), c = S().canvas(half * 2 * scale, (O.rig.FY + 1) * scale), x = c.getContext('2d');
    x.imageSmoothingEnabled = false; x.drawImage(fr, (half - O.rig.FX) * scale, 0, fr.width * scale, fr.height * scale);
    return keep(key, c);
  }
  return { sprite: sprite, spec: spec, NF: NF };
})();
