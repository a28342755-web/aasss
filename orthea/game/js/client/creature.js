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
    var key = M.hi + M.b + M.dk; if (MID[key] !== undefined) return MID[key];
    var T = [M.hi, M.li, M.b, M.sd, M.dk].map(hexI), d = S().rgb(M.dk);
    T.push(Math.round(d[0] * 0.5 + 6) << 16 | Math.round(d[1] * 0.5 + 4) << 8 | Math.round(d[2] * 0.5 + 12)); // contour line, below the deepest shade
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
  function decal(X, Y, col) { X += G.ox; Y += G.oy; if (X < 0 || Y < 0 || X >= G.w || Y >= G.h) return; var i = Y * G.w + X; G.d[i] = hexI(col); if (G.k[i] < 0) G.q[i] = ++G.seq; }
  function rc(x, X, Y, w, h, col) { X = Math.round(X); Y = Math.round(Y); w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h)); for (var yy = Y; yy < Y + h; yy++) for (var xx = X; xx < X + w; xx++) decal(xx, yy, col); }
  function px(x, X, Y, col) { decal(Math.round(X), Math.round(Y), col); }
  // texture by body: 1 fur strands, 2 scale rows (also feathers, leaves), 3 stone cracks, 4 warts and suckers
  function texOf(tex) {
    if (!tex) return 0; var P = CUR, b = P.body;
    return b === 'golem' ? (P.metal ? 0 : 3) : b === 'bug' ? (P.toad ? 4 : P.spider ? 1 : 0) : b === 'beast' ? (P.scale ? 2 : P.stone ? 3 : 1) : b === 'brute' ? 1 : b === 'kraken' ? 4 : b === 'core' || b === 'slime' ? 0 : 2;
  }
  // ellipsoid of clay; the optional belly band is its own material on the same mass
  function blob(x, cx, cy, rx, ry, M, belly, tex) {
    rx = Math.max(1, rx); ry = Math.max(1, ry); G.seq++;
    var mat = matId(M), bm = belly ? matId(ramp(belly)) : mat, T = texOf(tex) || G.tex[mat] || 0, rz = Math.min(rx, ry) * 0.9 + 0.5, Ry = Math.round(ry), sd = (G.seq * 5) & 7;
    if (T) G.tex[mat] = T;
    for (var yy = -Ry; yy <= Ry; yy++) {
      var w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (yy * yy) / (ry * ry))));
      for (var xx = -w; xx <= w; xx++) {
        var lx = xx / rx, ly = yy / ry, q = Math.min(1, lx * lx + ly * ly);
        shape(Math.round(cx + xx), Math.round(cy + yy), rz * Math.sqrt(1 - q * 0.95), belly && ly > 0.4 && Math.abs(lx) < 0.8 ? bm : mat, mat, T, xx + sd, yy + sd);
      }
    }
  }
  // tapered capsule of clay from a to b (widths w0, w1); limbs inherit their material's texture
  function tube(x, a, b, w0, w1, M) {
    G.seq++;
    var mat = matId(M), T = G.tex[mat] || 0, dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1e-6, L = Math.sqrt(L2), r0 = Math.max(0.5, w0 / 2), r1 = Math.max(0.5, w1 / 2), E = Math.max(r0, r1) + 1, sd = (G.seq * 3) & 7;
    for (var Y = Math.floor(Math.min(a[1], b[1]) - E); Y <= Math.ceil(Math.max(a[1], b[1]) + E); Y++) for (var X = Math.floor(Math.min(a[0], b[0]) - E); X <= Math.ceil(Math.max(a[0], b[0]) + E); X++) {
      var t = ((X - a[0]) * dx + (Y - a[1]) * dy) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      var ex = X - a[0] - dx * t, ey = Y - a[1] - dy * t, d2 = ex * ex + ey * ey, r = r0 + (r1 - r0) * t;
      if (d2 <= r * r + 0.2) shape(X, Y, Math.sqrt(Math.max(r * r * 0.05, r * r - d2)) * 0.95, mat, mat, T, Math.round(t * L) + sd, Math.round((ex * dy - ey * dx) / L) + sd);
    }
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
    [/베히모스|마그마 로드|제단|디멘션 왜퍼/, 'beast', { heavy: 1, plate: 1, horn: 'bull', bl: 1.4, bh: 0.55, ll: 0.34 }],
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
  var DRAW = {
    // quadruped on a skeleton: shoulder and hip joints, legs solved by two-bone reach (elbow back, stifle forward, hock
    // behind the foot), a lateral-sequence gait, clay masses for chest, ribs, haunch and withers, a skull with muzzle and a
    // jaw that drops open, fur locks that break the silhouette, then the species' markings and weapons
    beast: function (x, P, W, H, anim, i, n) {
      var gy = H + 1, u = H / 24, f = i / n, t = f * 6.283, s = Math.sin(t), walk = anim === 'walk', a = atkK(anim, i), hvy = P.heavy ? 1.2 : 1, furry = !P.scale && !P.stone && !P.plate;
      var M = ramp(P.col), MB = ramp(S().shade(P.col, -0.3)), DK = ramp(S().shade(P.col, -0.5)), bel = S().shade(P.col, P.cat || P.low ? 0.12 : 0.3), mass = matId(M);
      var LL = H * (P.ll || 0.38) * (P.low ? 0.72 : 1) * 1.08, BH = H * (P.bh || 0.42) * (P.low ? 0.8 : 1) * 1.12, BL = H * (P.bl || 1.3) * 0.8;
      var crouch = anim === 'atk' && a < 0 ? -a : 0, leap = a > 0 ? a : 0, recoil = anim === 'hurt' ? -a : 0;
      var bx = W * 0.46 + leap * BL * 0.16 - recoil * 3 * u, by = gy - LL - BH * 0.5 + crouch * LL * 0.28 - (leap > 0.5 ? (leap - 0.5) * LL * 0.7 : 0) - (walk ? Math.abs(Math.cos(t)) * u * 0.7 : 0);
      var pitch = crouch * 0.07 - Math.min(1, leap) * 0.09 - recoil * 0.1, pc = Math.cos(pitch), ps = Math.sin(pitch);
      function rot(dx, dy) { return [bx + dx * pc - dy * ps, by + dx * ps + dy * pc]; }
      var SJ = rot(BL * 0.3, -BH * 0.05), HJ = rot(-BL * 0.31, -BH * 0.1), stride = walk ? BL * 0.34 : 0, lift = LL * 0.32, w = H * 0.15 * hvy;
      function foot(ft, far, MM) {
        if (P.hoof) { poly(x, [ft[0] - 2.1 * u, ft[1] - 2.4 * u, ft[0] + 1.5 * u, ft[1] - 2.4 * u, ft[0] + 2.3 * u, ft[1] + 0.5, ft[0] - 2.3 * u, ft[1] + 0.5], far ? '#0d1018' : '#263042'); return; }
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
      blob(x, wt[0], wt[1] - (P.bristle ? BH * 0.06 : 0), BL * (P.bristle ? 0.21 : 0.16), BH * (P.bristle ? 0.34 : 0.24), M, null, tx); // withers (a boar's hump)
      if (P.stripe) for (var k = 0; k < 7; k++) { // tiger bands from the back line, slanting back and thinning
        var sx = bx - BL * 0.4 + k * BL * 0.13, top = topAt(sx, mass); if (top === null) continue;
        for (var d = 0; d < BH * 0.55; d++) { var xx = sx - d * 0.35, yy = top + 1 + d; if (onMass(xx, yy, mass)) { px(x, xx, yy, '#141a26'); if (d < BH * 0.3) px(x, xx + 1, yy, '#141a26'); } }
      }
      if (P.spot) for (var q = 0; q < 14; q++) { var qx = bx - BL * 0.42 + ((q * 37) % 100) / 100 * BL * 0.85, qy = by - BH * 0.35 + ((q * 53) % 100) / 100 * BH * 0.5; if (onMass(qx, qy, mass)) { px(x, qx, qy, '#263042'); px(x, qx + 1, qy, '#263042'); px(x, qx, qy + 1, '#425068'); } }
      if (P.bristle || P.plate || P.frost) for (var b2 = 0, nb2 = P.bristle ? 13 : 8; b2 < nb2; b2++) { // a crest along the spine: bristles, armour plates or ice
        var cx2 = bx - BL * 0.3 + b2 * BL * (P.bristle ? 0.05 : 0.085), ct = topAt(cx2, mass); if (ct === null) continue;
        if (P.plate) poly(x, [cx2 - 3 * u, ct + 2 * u, cx2 + 3 * u, ct + 2 * u, cx2 + 1.5 * u, ct - 2.5 * u, cx2 - 2 * u, ct - 2 * u], b2 % 2 ? '#8d9bb0' : '#b0bccb');
        else if (P.frost) poly(x, [cx2 - 1.6 * u, ct + 1, cx2 + 1.6 * u, ct + 1, cx2 - 0.4 * u, ct - (3 + b2 % 3) * u], '#bff8ff');
        else tuft(x, cx2, ct + 1.5 * u, (1.8 + (b2 * 5) % 3 * 0.45) * u, -2.25 - b2 * 0.03, 1.3 * u, DK);
      }
      if (P.lava) for (var lv = 0; lv < 5; lv++) { var lx2 = bx - BL * 0.3 + lv * BL * 0.15, ly2 = by - BH * 0.1 + ((lv * 5) % 3 - 1) * 2 * u; for (var e = 0; e < 3; e++) if (onMass(lx2 + e, ly2 + (e % 2), mass)) px(x, lx2 + e, ly2 + (e % 2), (i + lv) % 3 ? '#ff8a3d' : '#ffd36b'); }
      if (P.rune) { var rx = bx - BL * 0.05, ry = by - BH * 0.05; rc(x, rx - 2 * u, ry, 4 * u, 1, '#6fe4dc'); rc(x, rx, ry - 2 * u, 1, 4 * u, '#6fe4dc'); px(x, rx - 2 * u, ry - 2 * u, '#bff8ff'); }
      legH(0, false); legF(0.25, false);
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
    dragon: function (x, P, W, H, anim, i, n) {
      var u = H / 30, gy = H + 1, t = i / n * 6.283, s = Math.sin(t), walk = anim === 'walk', a = atkK(anim, i), M = ramp(P.col), MB = ramp(S().shade(P.col, -0.3));
      var BL = H * 1.05, BH = H * 0.36, LL = H * 0.3, bx = W * 0.44 + a * 3 * u, by = gy - LL - BH * 0.5 - (P.flying || anim !== 'walk' ? Math.abs(s) * 2 * u : 0), wf = anim === 'atk' ? (a < 0 ? 1 : -0.7) : null;
      wing(x, [bx - BL * 0.05, by - BH * 0.4], H * 1.3, wf === null ? s : wf, true, P, true);
      [[bx + BL * 0.25 - 2 * u, t + Math.PI, MB], [bx - BL * 0.25 - 2 * u, t, MB], [bx + BL * 0.25, t, M], [bx - BL * 0.25, t + Math.PI, M]].forEach(function (L, k) {
        if (k === 2) { // body between far and near legs
          var tb = [bx - BL * 0.5, by], t1 = [tb[0] - H * 0.35, tb[1] + H * 0.08 + s * u], t2 = [t1[0] - H * 0.35, t1[1] - H * 0.15 - s * 2 * u];
          tube(x, tb, t1, BH * 0.5, BH * 0.3, M); tube(x, t1, t2, BH * 0.3, 2, M); poly(x, [t2[0], t2[1] - 3 * u, t2[0] - 5 * u, t2[1], t2[0], t2[1] + 3 * u], M.dk);
          blob(x, bx, by, BL * 0.5, BH * 0.5, M, S().shade(P.acc || P.col, 0.2), 6);
          for (var sp2 = 0; sp2 < 7; sp2++) { var xs = bx - BL * 0.45 + sp2 * BL * 0.15; poly(x, [xs - 2 * u, by - BH * 0.45, xs + 2 * u, by - BH * 0.45, xs - u, by - BH * 0.45 - 4 * u], M.dk); }
        }
        var sw = walk ? Math.sin(L[1]) * 0.5 : a * 0.3, lift = walk ? Math.max(0, Math.cos(L[1])) * LL * 0.3 : 0, hip = [L[0], by + BH * 0.2], knee = [L[0] + Math.sin(sw) * LL * 0.5, hip[1] + LL * 0.55 - lift * 0.4], foot = [knee[0] + 2 * u, gy - lift];
        tube(x, hip, knee, LL * 0.42, LL * 0.3, L[2]); tube(x, knee, foot, LL * 0.3, LL * 0.22, L[2]); rc(x, foot[0] - 2, foot[1] - 1, 5 * u, 2, L[2].dk); px(x, foot[0] + 3 * u, foot[1], '#d6dee7');
      });
      wing(x, [bx + BL * 0.02, by - BH * 0.45], H * 1.3, wf === null ? Math.sin(t + 0.4) : wf, false, P, true);
      var nk0 = [bx + BL * 0.42, by - BH * 0.2], nk1 = [nk0[0] + H * 0.18 + a * 3 * u, nk0[1] - H * 0.28 + (a > 0 ? H * 0.12 : a * H * 0.1)], hd = [nk1[0] + H * 0.12, nk1[1] - H * 0.02];
      tube(x, nk0, nk1, BH * 0.55, BH * 0.38, M);
      if (anim === 'atk' && a < -0.5) for (var gl = 0; gl < 3; gl++) rc(x, nk0[0] + (nk1[0] - nk0[0]) * (0.3 + gl * 0.3) - u, nk0[1] + (nk1[1] - nk0[1]) * (0.3 + gl * 0.3) + BH * 0.1, 3 * u, 2 * u, gl === 2 ? '#fff0a8' : '#ffb24a'); // fire rising in the throat
      blob(x, hd[0], hd[1], H * 0.12, H * 0.09, M); tube(x, hd, [hd[0] + H * 0.17, hd[1] + H * 0.04], H * 0.12, H * 0.08, M);
      tube(x, [hd[0] - H * 0.06, hd[1] - H * 0.05], [hd[0] - H * 0.2, hd[1] - H * 0.16], 3 * u, 1, ramp('#d8ae88')); tube(x, [hd[0] - H * 0.02, hd[1] - H * 0.07], [hd[0] - H * 0.12, hd[1] - H * 0.2], 2 * u, 1, ramp('#b98a68'));
      eye(x, hd[0] + H * 0.03, hd[1] - H * 0.04, P.eye, true);
      if (a > 0.5) { rc(x, hd[0], hd[1] + H * 0.05, H * 0.16, H * 0.04, '#2e0b14'); for (var f = 0; f < (a > 1 ? 14 : 10); f++) { var fx = hd[0] + H * 0.2 + f * H * 0.05, fy = hd[1] + H * 0.06 + Math.sin(f + i) * H * 0.04; rc(x, fx, fy, 3 * u, 2 * u, f % 3 ? '#ff8a3d' : '#fff0a8'); } }
    },
    serpent: function (x, P, W, H, anim, i, n) {
      var u = H / 20, gy = H + 1, t = i / n * 6.283, a = atkK(anim, i), M = ramp(P.col), belly = S().shade(P.col, 0.35);
      if (P.heads) { // hydra: a body mound with several necks
        blob(x, W * 0.42, gy - H * 0.22, H * 0.55, H * 0.24, M, belly, 6);
        for (var hN = 0; hN < P.heads; hN++) {
          var base = [W * 0.32 + hN * H * 0.28, gy - H * 0.35], sw = Math.sin(t + hN * 2) * 3 * u + a * 4 * u, top = [base[0] + H * 0.25 + sw, base[1] - H * (0.45 + 0.08 * (hN % 2) - Math.min(1, a) * 0.08)];
          var mid = [(base[0] + top[0]) / 2 - 2 * u, (base[1] + top[1]) / 2 + 2 * u];
          tube(x, base, mid, H * 0.22, H * 0.17, M); tube(x, mid, top, H * 0.17, H * 0.13, M); blob(x, top[0] + H * 0.06, top[1], H * 0.14, H * 0.1, M);
          blob(x, top[0] + H * 0.18, top[1] + H * 0.04, H * 0.09, H * 0.07, M); eye(x, top[0] + H * 0.07, top[1] - H * 0.04, P.eye, true);
          if (a > 0.5) { rc(x, top[0] + H * 0.08, top[1] + H * 0.05, H * 0.12, 2, '#2e0b14'); px(x, top[0] + H * 0.14, top[1] + H * 0.07, '#f4f7fa'); }
        }
        return;
      }
      var N = 11, pts = [];
      for (var k = 0; k < N; k++) {
        var q = k / (N - 1), xk = W * (P.leech ? 0.3 : 0.2) + q * W * (P.leech ? 0.35 : 0.5) + (q > 0.7 ? a * 6 * u * (q - 0.7) / 0.3 : 0), wave = Math.sin(t * (P.worm ? 1 : 1.5) - k * 0.9) * (P.leech ? 1.5 : 3) * u;
        var rise = q > 0.6 && !P.leech ? (q - 0.6) / 0.4 * H * (P.worm ? 0.5 : 0.55) * (1 - Math.max(-1, Math.min(1, a)) * 0.3) : 0;
        pts.push([xk, gy - H * 0.16 - wave * (q < 0.72 ? 0.5 : 0.2) - rise]);
      }
      for (k = 0; k < N; k++) {
        var r = H * (P.leech ? 0.26 : 0.15 + 0.08 * (k / (N - 1))) * (P.worm ? 1.3 : 1);
        blob(x, pts[k][0], pts[k][1], r * 1.15, r, M, belly, P.worm ? 0 : 4);
        if (P.worm && k % 2) rc(x, pts[k][0] - 1, pts[k][1] - r, 2, r * 2, M.sd);
      }
      if (P.fin) for (k = 2; k < N - 2; k += 2) poly(x, [pts[k][0] - 2 * u, pts[k][1] - H * 0.12, pts[k][0] + 2 * u, pts[k][1] - H * 0.12, pts[k][0], pts[k][1] - H * 0.26], M.li);
      var hd = pts[N - 1], hr = H * (P.worm ? 0.24 : 0.2);
      if (P.worm) { blob(x, hd[0] + hr * 0.3, hd[1], hr, hr * 1.05, M); rc(x, hd[0] + hr * 0.7, hd[1] - hr * 0.6, hr * 0.6, hr * 1.2, '#2e0b14'); for (var tt = -2; tt <= 2; tt++) px(x, hd[0] + hr * 0.75, hd[1] + tt * hr * 0.25, '#f4f7fa'); return; }
      if (P.leech) { rc(x, hd[0] + hr * 0.6, hd[1] - hr * 0.3, hr * 0.5, hr * 0.6, '#2e0b14'); return; }
      blob(x, hd[0] + hr * 0.4, hd[1], hr * 1.3, hr * 0.85, M);
      eye(x, hd[0] + hr * 0.7, hd[1] - hr * 0.35, P.eye, true);
      if (a > 0.5) { rc(x, hd[0] + hr * 0.6, hd[1] + hr * 0.2, hr * 1.2, hr * 0.5, '#2e0b14'); px(x, hd[0] + hr * 1.2, hd[1] + hr * 0.2, '#f4f7fa'); px(x, hd[0] + hr * 1.5, hd[1] + hr * 0.2, '#f4f7fa'); }
      else if (i % 3 === 0) { rc(x, hd[0] + hr * 1.6, hd[1] + hr * 0.2, hr * 0.6, 1, '#c4323a'); px(x, hd[0] + hr * 2.2, hd[1], '#c4323a'); px(x, hd[0] + hr * 2.2, hd[1] + hr * 0.4, '#c4323a'); }
    },
    slime: function (x, P, W, H, anim, i, n) {
      var u = H / 20, gy = H + 1, t = i / n * 6.283, s = Math.sin(t), M = ramp(P.col), a = atkK(anim, i);
      if (P.jelly) { // bell + drifting tentacles, glowing
        var jb = gy - H * 0.62 + s * u - a * 2 * u, jr = 1 - Math.max(0, a) * 0.15;
        for (var tn = 0; tn < 5; tn++) for (var yy = 0; yy < H * 0.45; yy += 1) px(x, W / 2 - H * 0.25 + tn * H * 0.12 + Math.sin(yy * 0.3 + t + tn) * 1.5, jb + yy, yy % 4 ? M.li : M.hi);
        blob(x, W / 2, jb, H * 0.38 * jr, H * 0.28 / jr, M); for (var g = 0; g < 4; g++) px(x, W / 2 - H * 0.2 + g * H * 0.12, jb + H * 0.12, '#bff8ff');
        return;
      }
      var air = a > 1, sl = a > 0 && !air ? a : 0, ws = a < 0 ? Math.min(1, -a) : 0;
      var rx = H * 0.48 * (1 + 0.08 * s) * (1 + ws * 0.15 - (air ? 0.15 : 0) + sl * 0.3), ry = H * 0.42 * (1 - 0.08 * s) * (1 - ws * 0.22 + (air ? 0.2 : 0) - sl * 0.4), cy = gy - ry - (air ? H * 0.3 : 0);
      if (sl > 0.9) for (var sd = -1; sd <= 1; sd += 2) for (var dq = 0; dq < 3; dq++) rc(x, W / 2 + sd * (rx + 1 + dq * 2 * u) - u, gy - (2 + dq * 2) * u, 2 * u, 2 * u, dq % 2 ? M.li : M.b); // splash
      blob(x, W / 2 + a * 2 * u, cy, rx, ry, M, null);
      rc(x, W / 2 - rx * 0.55, cy - ry * 0.6, rx * 0.35, 2 * u, M.hi); px(x, W / 2 - rx * 0.6, cy - ry * 0.3, '#f4f7fa'); // specular
      for (var b = 0; b < 3; b++) px(x, W / 2 - rx * 0.2 + b * rx * 0.3, cy + ry * 0.2 - ((i + b * 2) % 6) * u, M.li); // rising bubbles
      if (P.frost) for (var f = 0; f < 3; f++) poly(x, [W / 2 - rx * 0.3 + f * rx * 0.3 - 2 * u, cy - ry * 0.85, W / 2 - rx * 0.3 + f * rx * 0.3 + 2 * u, cy - ry * 0.85, W / 2 - rx * 0.3 + f * rx * 0.3, cy - ry * 0.85 - 4 * u], '#bff8ff');
      if (P.lava) for (var l = 0; l < 4; l++) rc(x, W / 2 - rx * 0.5 + l * rx * 0.3, cy + ry * 0.1 + (l % 2) * u * 2, 3 * u, 1, i % 2 ? '#ffb24a' : '#ff8a3d');
      if (/스톤|록/.test(P.name || '')) rc(x, W / 2 - rx * 0.4, cy, rx * 0.8, 1, M.dk);
      var ex = W / 2 + rx * 0.15 + a * 2 * u, ey = cy - ry * 0.15;
      rc(x, ex, ey, 2 * u, 3 * u, '#141a26'); rc(x, ex + rx * 0.4, ey, 2 * u, 3 * u, '#141a26'); px(x, ex, ey, '#f4f7fa'); px(x, ex + rx * 0.4, ey, '#f4f7fa');
      if (anim === 'atk') { rc(x, ex - u, ey - 2 * u, 3 * u, 1, '#141a26'); rc(x, ex + rx * 0.4, ey - 2 * u, 3 * u, 1, '#141a26'); }
    },
    bug: function (x, P, W, H, anim, i, n) {
      var u = H / 20, gy = H + 1, t = i / n * 6.283, walk = anim === 'walk', a = atkK(anim, i), M = ramp(P.col), MB = ramp(S().shade(P.col, -0.32));
      function legs(cx, cy, cnt, span, len, far, rear) {
        for (var l = 0; l < cnt; l++) {
          var ph = t * 1.5 + l * 1.7 + (far ? 1 : 0), lift = walk ? Math.max(0, Math.sin(ph)) * 2 * u : 0, bx = cx - span / 2 + l * span / Math.max(1, cnt - 1);
          var fore = rear && l === cnt - 1, up = fore && a < 0 ? Math.min(1, -a) : 0, stab = fore && a > 0 ? a : 0; // the fore leg rears, then stabs
          var knee = [bx + (l - cnt / 2) * u * 1.5 + up * 2 * u, cy - len * 0.55 - lift - up * H * 0.25];
          var foot = up ? [knee[0] + 3 * u, knee[1] + H * 0.12] : [bx + (l - cnt / 2) * u * 3 + (walk ? Math.cos(ph) * u : 0) + stab * 4 * u, gy - lift * 0.3];
          tube(x, [bx, cy], knee, 2 * u, 1.6 * u, far ? MB : M); tube(x, knee, foot, 1.6 * u, 1, far ? MB : M);
        }
      }
      if (P.crab) {
        var cx = W / 2, cy = gy - H * 0.4;
        legs(cx, cy, 3, H * 0.6, H * 0.5, true);
        blob(x, cx, cy, H * 0.55, H * 0.3, M, null, 7); rc(x, cx - H * 0.3, cy - H * 0.25, H * 0.6, 1, M.hi);
        var op = anim === 'atk' && a < -0.5, raise = anim === 'atk' && a < 0 ? -a * 4 * u : 0, thrust = a > 0 ? a * 3 * u : 0;
        [[-1, MB], [1, M]].forEach(function (sd) { var sx = cx + sd[0] * H * 0.45, arm = [sx + sd[0] * H * 0.15 + thrust, cy - H * 0.35 - raise]; tube(x, [sx, cy - H * 0.1], arm, 3 * u, 2.5 * u, sd[1]); blob(x, arm[0] + sd[0] * 2 * u, arm[1] - 2 * u, H * 0.16, H * 0.12, sd[1]); rc(x, arm[0] + sd[0] * 2 * u, arm[1] - (op ? 5 : 3) * u, 1, op ? 4 * u : 2 * u, '#2e0b14'); });
        legs(cx, cy, 3, H * 0.55, H * 0.45, false);
        tube(x, [cx + H * 0.1, cy - H * 0.25], [cx + H * 0.14, cy - H * 0.45], 1.5 * u, 1, M); tube(x, [cx + H * 0.25, cy - H * 0.25], [cx + H * 0.3, cy - H * 0.45], 1.5 * u, 1, M);
        eye(x, cx + H * 0.13, cy - H * 0.5, '#141a26'); eye(x, cx + H * 0.29, cy - H * 0.5, '#141a26');
        return;
      }
      if (P.toad) {
        var tx = W / 2, ty = gy - H * 0.32 + (anim === 'walk' ? -Math.abs(Math.sin(t)) * 3 * u : 0) + (a < 0 ? -a * 2 * u : 0);
        tube(x, [tx - H * 0.3, ty + H * 0.1], [tx - H * 0.45, gy], 5 * u, 3 * u, MB);
        blob(x, tx, ty, H * 0.5, H * 0.32, M, S().shade(P.col, 0.35), 5);
        blob(x, tx + H * 0.35, ty - H * 0.22, H * 0.14, H * 0.12, M); eye(x, tx + H * 0.37, ty - H * 0.27, '#ffd36b', true);
        rc(x, tx + H * 0.15, ty + H * 0.02, H * 0.38, 1, M.dk);
        if (anim === 'atk' && a < -0.5) blob(x, tx + H * 0.3, ty + H * 0.06, H * 0.13, H * 0.1, ramp('#ff9ab8')); // throat puffs
        if (a > 0.5) for (var tg = 0; tg < (a > 1 ? 11 : 8); tg++) px(x, tx + H * 0.5 + tg * 2 * u, ty + H * 0.03, '#ff6fc8');
        tube(x, [tx + H * 0.25, ty + H * 0.15], [tx + H * 0.3, gy], 4 * u, 3 * u, M);
        return;
      }
      if (P.scorpion) {
        var sx2 = W * 0.45 + a * 2 * u, sy = gy - H * 0.28;
        legs(sx2, sy, 4, H * 0.7, H * 0.35, true);
        blob(x, sx2, sy, H * 0.5, H * 0.2, M, null, 5);
        var segs = [[sx2 - H * 0.45, sy - H * 0.05]], ang0 = 2.2 - (a > 0 ? a * 1.6 : a * 0.4);
        for (var sg = 1; sg <= 5; sg++) { var an = ang0 - sg * 0.42, pr = segs[sg - 1]; segs.push([pr[0] + Math.cos(an) * H * 0.14, pr[1] - Math.sin(an) * H * 0.14]); }
        for (sg = 1; sg <= 5; sg++) tube(x, segs[sg - 1], segs[sg], H * (0.14 - sg * 0.015), H * (0.12 - sg * 0.015), M);
        var tip = segs[5]; poly(x, [tip[0], tip[1], tip[0] + 4 * u, tip[1] + 2 * u, tip[0] + 1, tip[1] + 4 * u], '#ef5a45');
        var arm2 = [sx2 + H * 0.5, sy - H * 0.05]; tube(x, [sx2 + H * 0.3, sy], arm2, 3 * u, 2.5 * u, M); blob(x, arm2[0] + 3 * u, arm2[1] - u, H * 0.14, H * 0.09, M);
        legs(sx2, sy, 4, H * 0.65, H * 0.32, false);
        eye(x, sx2 + H * 0.38, sy - H * 0.12, P.eye);
        return;
      }
      // spider / crawler / beetle
      var bx = W * 0.48 + a * 2 * u, by = gy - H * (P.spider ? 0.42 : 0.3), hy = by - (a < 0 ? Math.min(1, -a) * H * 0.18 : -a * H * 0.04);
      legs(bx, by, P.spider ? 4 : 3, H * 0.6, H * (P.spider ? 0.6 : 0.4), true, true);
      if (P.spider) { blob(x, bx - H * 0.32, by - H * 0.05, H * 0.36, H * 0.3, M, null, 6); rc(x, bx - H * 0.36, by - H * 0.12, 3 * u, 4 * u, P.crystal ? '#ff6fc8' : '#c4323a'); }
      if (P.crawler) for (var cr = 0; cr < 4; cr++) blob(x, bx - H * 0.45 + cr * H * 0.2, by, H * 0.16, H * 0.14, M);
      blob(x, bx, by, H * (P.spider ? 0.2 : 0.42), H * (P.spider ? 0.16 : 0.24), M, null, P.spider ? 0 : 7);
      if (!P.spider) { rc(x, bx - H * 0.3, by - H * 0.18, H * 0.5, 1, M.hi); for (var sl = 1; sl < 4; sl++) rc(x, bx - H * 0.42 + sl * H * 0.2, by - H * 0.2, 1, H * 0.38, M.dk); }
      else { px(x, bx - H * 0.4, by - H * 0.25, M.hi); px(x, bx - H * 0.38, by - H * 0.27, M.hi); }
      legs(bx, by, P.spider ? 4 : 3, H * 0.55, H * (P.spider ? 0.55 : 0.36), false, true);
      var hx = bx + H * (P.spider ? 0.18 : 0.4); blob(x, hx, hy, H * 0.11, H * 0.1, M);
      if (a > 0.5) { rc(x, hx + H * 0.06, hy + H * 0.02, H * 0.08, H * 0.06, '#2e0b14'); px(x, hx + H * 0.08, hy + H * 0.08, '#f4f7fa'); px(x, hx + H * 0.13, hy + H * 0.08, '#f4f7fa'); } // fangs bared
      eye(x, hx + H * 0.04, hy - H * 0.05, P.eye); if (P.spider) { eye(x, hx + H * 0.08, hy - H * 0.01, P.eye); px(x, hx + H * 0.12, hy + H * 0.06, '#f4f7fa'); }
    },
    fish: function (x, P, W, H, anim, i, n) {
      var u = H / 18, t = i / n * 6.283, s = Math.sin(t), a = atkK(anim, i), M = ramp(P.col), cx = W / 2 + a * 3 * u, cy = H * 0.55 + Math.sin(t) * u;
      var L = H * (P.shark ? 1.1 : 0.85), Ht = H * (P.angler ? 0.42 : 0.3), tail = anim === 'atk' ? (a < 0 ? 3.5 : -3.5) * u : s * 4 * u;
      if (a > 1) for (var bb = 0; bb < 5; bb++) rc(x, cx - L * 0.8 - bb * 3 * u, cy - Ht * 0.3 + ((bb * 5) % 4) * u, Math.max(1, u * 1.5), Math.max(1, u * 1.5), '#bff8ff'); // wake
      poly(x, [cx - L * 0.45, cy, cx - L * 0.75, cy - Ht * 0.8 + tail, cx - L * 0.68, cy + tail * 0.3, cx - L * 0.75, cy + Ht * 0.8 + tail], M.sd);
      blob(x, cx, cy, L * 0.5, Ht * 0.5, M, P.shark ? '#d6dee7' : S().shade(P.col, 0.3), 6);
      poly(x, [cx - L * 0.05, cy - Ht * 0.45, cx + L * 0.12, cy - Ht * 0.45, cx - L * 0.12, cy - Ht * (P.shark ? 1.25 : 0.95)], M.b);
      poly(x, [cx + L * 0.05, cy + Ht * 0.15, cx - L * 0.1, cy + Ht * 0.15, cx - L * 0.02, cy + Ht * 0.55 + s * u], M.sd);
      for (var g = 0; g < 3; g++) rc(x, cx + L * 0.22 - g * 2 * u, cy - Ht * 0.2, 1, Ht * 0.35, M.dk);
      eye(x, cx + L * 0.33, cy - Ht * 0.15, P.angler ? '#ffd36b' : P.dark || P.el === 'dark' ? '#f4f7fa' : '#141a26', H > 24);
      var op = a > 0.5;
      rc(x, cx + L * 0.32, cy + Ht * 0.08, L * 0.18, op ? Ht * 0.3 : 1, op ? '#2e0b14' : M.dk);
      if (P.shark || P.angler || op) for (var tt = 0; tt < 4; tt++) px(x, cx + L * 0.34 + tt * 2 * u, cy + Ht * 0.08, '#f4f7fa');
      if (P.angler) { tube(x, [cx + L * 0.25, cy - Ht * 0.45], [cx + L * 0.55, cy - Ht * 1.1], 1.5 * u, 1, M); rc(x, cx + L * 0.55 - u, cy - Ht * 1.2, 3 * u, 3 * u, '#fff0a8'); }
      if (P.frost) for (var f = 0; f < 4; f++) poly(x, [cx - L * 0.3 + f * L * 0.15, cy - Ht * 0.45, cx - L * 0.25 + f * L * 0.15, cy - Ht * 0.45, cx - L * 0.28 + f * L * 0.15, cy - Ht * 0.9], '#bff8ff');
    },
    plant: function (x, P, W, H, anim, i, n) {
      var u = H / 24, gy = H + 1, t = i / n * 6.283, s = Math.sin(t), a = atkK(anim, i), M = ramp(P.col), LF = ramp(P.moss || P.el === 'poison' ? '#3f804c' : '#2c6440');
      if (P.tree) {
        var tx = W / 2, sway = s * u + a * 2 * u, TR = ramp('#624034');
        [[-1, 0.3], [1, 0.3]].forEach(function (r, k) { tube(x, [tx + r[0] * 3 * u, gy - H * 0.25], [tx + r[0] * 6 * u + (anim === 'walk' ? Math.sin(t + k * 3) * 3 * u : 0), gy], 5 * u, 3 * u, k ? TR : ramp(TR.sd)); });
        tube(x, [tx, gy - H * 0.2], [tx + sway * 0.5, gy - H * 0.72], H * 0.3, H * 0.24, TR);
        for (var bk = 0; bk < 5; bk++) rc(x, tx - H * 0.08 + bk * 2 * u, gy - H * (0.3 + (bk % 3) * 0.12), 1, H * 0.1, TR.dk);
        tube(x, [tx - H * 0.1, gy - H * 0.55], [tx - H * 0.4 + sway, gy - H * 0.75 - a * 3 * u], 4 * u, 2 * u, TR); tube(x, [tx + H * 0.1, gy - H * 0.58], [tx + H * 0.42 + sway + a * 4 * u, gy - H * 0.7], 4 * u, 2 * u, TR);
        for (var cn = 0; cn < 5; cn++) blob(x, tx - H * 0.25 + cn * H * 0.13 + sway, gy - H * (0.82 + (cn % 2) * 0.08), H * 0.17, H * 0.13, /클라우드/.test(P.name || '') ? ramp('#d6dee7') : LF);
        eye(x, tx + H * 0.02 + sway * 0.5, gy - H * 0.55, P.eye || '#ffd36b', true); eye(x, tx + H * 0.1 + sway * 0.5, gy - H * 0.55, P.eye || '#ffd36b', true); rc(x, tx, gy - H * 0.45, H * 0.12, 1, TR.dk);
        return;
      }
      if (P.shroom) {
        var mx = W / 2; tube(x, [mx, gy], [mx + s * u, gy - H * 0.45], H * 0.22, H * 0.18, ramp('#d6dee7'));
        blob(x, mx + s * u, gy - H * 0.55, H * 0.42, H * 0.25, M, null); for (var dp = 0; dp < 5; dp++) rc(x, mx - H * 0.25 + dp * H * 0.12 + s * u, gy - H * 0.65 + (dp % 2) * 2 * u, 2 * u, 2 * u, '#f4f7fa');
        for (var sp = 0; sp < 4; sp++) px(x, mx - H * 0.3 + sp * H * 0.2, gy - H * 0.7 - ((i * 3 + sp * 5) % 12) * u, P.acc || '#b067d4');
        if (a > 0.5) for (var sb = 0; sb < 12; sb++) { var sa = sb / 12 * 6.283; rc(x, mx + Math.cos(sa) * H * (0.3 + a * 0.15), gy - H * 0.55 + Math.sin(sa) * H * 0.25 * a, 2 * u, 2 * u, sb % 2 ? P.acc || '#b067d4' : '#e0c6ff'); } // spore burst
        eye(x, mx + H * 0.08, gy - H * 0.35, '#141a26'); eye(x, mx + H * 0.18, gy - H * 0.35, '#141a26');
        return;
      }
      if (P.bush) {
        var bx = W / 2, hop = anim === 'walk' ? Math.abs(s) * 2 * u : 0;
        for (var r2 = 0; r2 < 2; r2++) tube(x, [bx - 3 * u + r2 * 6 * u, gy - H * 0.2 - hop], [bx - 4 * u + r2 * 8 * u + (anim === 'walk' ? Math.sin(t + r2 * 3) * 2 * u : 0), gy], 2 * u, 1.5 * u, ramp('#624034'));
        [[-0.25, -0.45, 0.3], [0.2, -0.5, 0.3], [0, -0.7, 0.28], [-0.05, -0.35, 0.35]].forEach(function (b) { blob(x, bx + b[0] * H + a * 2 * u, gy + b[1] * H - hop, b[2] * H, b[2] * H * 0.8, LF, null, 5); });
        for (var th = 0; th < 6; th++) px(x, bx - H * 0.35 + th * H * 0.14, gy - H * (0.5 + (th % 3) * 0.15) - hop, '#d8ae88');
        eye(x, bx + H * 0.08 + a * 2 * u, gy - H * 0.55 - hop, P.eye, true); eye(x, bx + H * 0.2 + a * 2 * u, gy - H * 0.55 - hop, P.eye, true);
        return;
      }
      // vine / flower: stalks rising from roots, a snapping head or a big flower
      var stalk = P.flower ? 1 : 3;
      for (var k = 0; k < stalk; k++) {
        var base = [W / 2 - 4 * u + k * 4 * u, gy], top = [W / 2 + (k - 1) * 6 * u + s * 2 * u + (k === 1 || P.flower ? a * 6 * u : 0), gy - H * (P.flower ? 0.6 : 0.5 + (k === 1 ? 0.25 : 0))];
        tube(x, base, [base[0] + s * u, (base[1] + top[1]) / 2], 4 * u, 3 * u, LF); tube(x, [base[0] + s * u, (base[1] + top[1]) / 2], top, 3 * u, 2.5 * u, LF);
        for (var tn2 = 0; tn2 < 3; tn2++) px(x, base[0] + 2 * u, base[1] - H * (0.15 + tn2 * 0.12), '#d8ae88');
        if (P.flower) { for (var pt = 0; pt < 8; pt++) { var pa = pt / 8 * 6.283 + t * 0.2; blob(x, top[0] + Math.cos(pa) * H * 0.16, top[1] + Math.sin(pa) * H * 0.14, H * 0.1, H * 0.08, M); } blob(x, top[0], top[1], H * 0.1, H * 0.1, ramp('#ffd36b')); for (var sp2 = 0; sp2 < 4; sp2++) px(x, top[0] - H * 0.2 + sp2 * H * 0.13, top[1] - H * 0.2 - ((i * 2 + sp2 * 3) % 10) * u, '#bfe08e'); continue; }
        if (k === 1) { var op = anim === 'atk' && a < -0.5; blob(x, top[0] + 2 * u, top[1] - (op ? 3 : 1) * u, H * 0.14, H * 0.08, M); blob(x, top[0] + 2 * u, top[1] + (op ? 3 : 1) * u, H * 0.14, H * 0.08, M); for (var tt = 0; tt < 4; tt++) { px(x, top[0] - H * 0.05 + tt * 2 * u, top[1] - (op ? 1 : 0), '#f4f7fa'); } eye(x, top[0], top[1] - 4 * u, P.eye); }
        else blob(x, top[0], top[1], H * 0.08, H * 0.06, LF);
      }
    },
    kraken: function (x, P, W, H, anim, i, n) {
      var u = H / 30, t = i / n * 6.283, a = atkK(anim, i), M = ramp(P.col), cx = W / 2, cy = H * 0.35 + Math.sin(t) * u, squid = /스퀴드/.test(P.name || '');
      function tent(k, hit) {
        var bx = cx - H * 0.22 + k * H * 0.075, pts = [[bx, cy + H * 0.2]], raise = a < 0 ? Math.min(1, -a) : 0;
        for (var sg = 1; sg <= 5; sg++) {
          var p0 = pts[sg - 1], th = a < 0 ? Math.PI / 2 - raise * (1 + sg * 0.5) : -0.3 + sg * 0.32 + (1.2 - a) * 0.5;
          pts.push(hit ? [p0[0] + Math.cos(th) * H * 0.16, p0[1] + Math.sin(th) * H * 0.16] : [p0[0] + Math.sin(t + k + sg * 0.8) * 2.5 * u + (k - 3) * u * 1.3 + (a > 0 && k > 3 ? a * 3 * u : 0), p0[1] + H * 0.11]);
        }
        for (sg = 1; sg <= 5; sg++) tube(x, pts[sg - 1], pts[sg], H * (0.08 - sg * 0.012) * (hit ? 1.4 : 1), H * (0.07 - sg * 0.012) * (hit ? 1.4 : 1), k % 2 ? ramp(M.sd) : M);
        for (sg = 1; sg < 5; sg += 2) px(x, pts[sg][0] + u, pts[sg][1], M.hi);
        if (hit && a > 1) dust(x, pts[5][0], pts[5][1] + 2 * u, 6, u, M.li); // slam splash
      }
      var atk = anim === 'atk';
      for (var k = 0; k < 7; k++) if (!(atk && k === 5)) tent(k, false);
      blob(x, cx, cy - (squid ? H * 0.12 : 0), H * 0.28, H * (squid ? 0.38 : 0.28), M, null, 6);
      if (squid) poly(x, [cx - H * 0.3, cy - H * 0.4, cx + H * 0.3, cy - H * 0.4, cx, cy - H * 0.62], M.li);
      eye(x, cx + H * 0.08, cy + H * 0.02, P.eye, true); eye(x, cx - H * 0.1, cy + H * 0.02, P.eye, true);
      if (atk) tent(5, true);
    },
    core: function (x, P, W, H, anim, i, n) {
      var u = H / 40, t = i / n * 6.283, M = ramp(P.col), cx = W / 2, cy = H * 0.5 + Math.sin(t) * 2 * u, heart = /심장/.test(P.name || ''), god = /파괴신/.test(P.name || ''), R = 1 + atkK(anim, i) * 0.2;
      for (var r = 0; r < 2; r++) for (var k = 0; k < 28; k++) { var an = k / 28 * 6.283 + t * (r ? -0.5 : 0.5); px(x, cx + Math.cos(an) * H * (0.46 + r * 0.04), cy + Math.sin(an) * H * (0.16 + r * 0.06), k % 3 ? M.li : '#fff0a8'); }
      blob(x, cx, cy, H * 0.3, H * 0.3, heart ? ramp('#c4323a') : M, null, heart ? 0 : 5);
      blob(x, cx - H * 0.05, cy - H * 0.05, H * 0.12, H * 0.12, ramp(heart ? '#ef5a45' : P.acc || '#bff8ff'));
      if (god) { tube(x, [cx - H * 0.15, cy - H * 0.25], [cx - H * 0.3, cy - H * 0.5], 4 * u, 1, ramp('#263042')); tube(x, [cx + H * 0.15, cy - H * 0.25], [cx + H * 0.3, cy - H * 0.5], 4 * u, 1, ramp('#263042')); }
      eye(x, cx + H * 0.06, cy - H * 0.04, '#fff0a8', true);
      for (var sh = 0; sh < 5; sh++) { var sa = sh / 5 * 6.283 + t, sr = H * 0.4 * R; poly(x, [cx + Math.cos(sa) * sr, cy + Math.sin(sa) * sr - 3 * u, cx + Math.cos(sa) * sr + 2 * u, cy + Math.sin(sa) * sr, cx + Math.cos(sa) * sr, cy + Math.sin(sa) * sr + 3 * u], P.acc || '#bff8ff'); }
    },
    ghost: function (x, P, W, H, anim, i, n) {
      var u = H / 24, t = i / n * 6.283, s = Math.sin(t), a = atkK(anim, i), M = ramp(P.col), cx = W / 2 + a * 2 * u, cy = H * 0.3 + s * u + (a < 0 ? a * 2 * u : 0);
      if (P.elemental) {
        var nm = P.name || '', kind = /임프/.test(nm) ? 'imp' : /토네이도/.test(nm) ? 'wind' : /폭포|아쿠아|워터/.test(nm) ? 'water' : /수정/.test(nm) ? 'crystal' : 'fire';
        var EC = { fire: ['#ff8a3d', '#ffd36b'], water: ['#3f80e0', '#7ab8ff'], wind: ['#b0bccb', '#bff8ff'], crystal: ['#b067d4', '#ff6fc8'], imp: ['#c4323a', '#ff8a3d'] }[kind], AC = ramp(EC[1]);
        M = ramp(EC[0]);
        if (kind === 'fire') { // stacked flame tongues licking upward around a white-hot core
          for (var k = 0; k < 7; k++) { var fx = cx + (k - 3) * H * 0.07, fl = H * (0.35 + ((k * 5 + i * 3) % 7) * 0.05) * (1 - Math.abs(k - 3) * 0.12); poly(x, [fx - H * 0.1, cy + H * 0.45, fx + H * 0.1, cy + H * 0.45, fx + Math.sin(t * 2 + k) * 2 * u, cy + H * 0.45 - fl - H * 0.2], k % 2 ? M.b : M.li); }
          blob(x, cx, cy + H * 0.2, H * 0.17, H * 0.2, AC); blob(x, cx, cy + H * 0.24, H * 0.08, H * 0.1, ramp('#fff0a8'));
        } else if (kind === 'water') {
          for (var w2 = 0; w2 < 8; w2++) blob(x, cx + Math.sin(t + w2 * 0.8) * H * 0.08, cy + H * 0.45 - w2 * H * 0.08, H * (0.12 + w2 * 0.015), H * 0.06, w2 % 2 ? M : AC);
          blob(x, cx + H * 0.02, cy - H * 0.05, H * 0.18, H * 0.16, M); for (var d = 0; d < 4; d++) px(x, cx - H * 0.3 + d * H * 0.2, cy + H * 0.1 + ((i * 3 + d * 4) % 10) * u, M.hi);
        } else if (kind === 'wind') { // tornado funnel of rotating bands
          for (var b2 = 0; b2 < 9; b2++) { var bw = H * (0.36 - b2 * 0.035), by2 = cy - H * 0.15 + b2 * H * 0.08, off = Math.sin(t * 2 + b2 * 0.7) * 2 * u; rc(x, cx - bw + off, by2, bw * 2, H * 0.06, b2 % 2 ? M.li : M.b); rc(x, cx - bw * 0.3 + off + ((i + b2) % 3) * u * 2, by2, bw * 0.4, 1, M.hi); }
        } else if (kind === 'crystal') {
          poly(x, [cx, cy - H * 0.35, cx + H * 0.16, cy, cx, cy + H * 0.35, cx - H * 0.16, cy], M.b); poly(x, [cx, cy - H * 0.35, cx + H * 0.16, cy, cx, cy], M.li); poly(x, [cx - H * 0.16, cy, cx, cy + H * 0.35, cx, cy], M.sd);
          for (var c2 = 0; c2 < 3; c2++) poly(x, [cx + (c2 - 1) * H * 0.22, cy + H * 0.25, cx + (c2 - 1) * H * 0.22 + H * 0.05, cy + H * 0.25, cx + (c2 - 1) * H * 0.22 + H * 0.02, cy + H * 0.12], AC.li);
        } else { // imp: horned little devil with bat wings and a tail
          wing(x, [cx - H * 0.05, cy + H * 0.05], H * 0.6, s, true, P, true);
          tube(x, [cx - H * 0.1, cy + H * 0.25], [cx - H * 0.35, cy + H * 0.35 + s * u], 2 * u, 1, M); poly(x, [cx - H * 0.38, cy + H * 0.3, cx - H * 0.3, cy + H * 0.38, cx - H * 0.42, cy + H * 0.42], M.dk);
          blob(x, cx, cy + H * 0.15, H * 0.18, H * 0.2, M); blob(x, cx + H * 0.04, cy - H * 0.1, H * 0.14, H * 0.13, M);
          tube(x, [cx - H * 0.04, cy - H * 0.2], [cx - H * 0.1, cy - H * 0.36], 2 * u, 1, ramp('#263042')); tube(x, [cx + H * 0.08, cy - H * 0.2], [cx + H * 0.12, cy - H * 0.36], 2 * u, 1, ramp('#263042'));
          wing(x, [cx, cy + H * 0.05], H * 0.6, Math.sin(t + 0.5), false, P, true);
        }
        eye(x, cx + H * 0.06, cy - H * (kind === 'imp' ? 0.12 : 0.05), '#fff0a8', true); if (kind !== 'imp') eye(x, cx - H * 0.06, cy - H * 0.05, '#fff0a8', true);
        if (a > 0.5) for (var bp = 0; bp < 12; bp++) { var ba = bp / 12 * 6.283; rc(x, cx + Math.cos(ba) * H * 0.4 * a, cy + H * 0.15 + Math.sin(ba) * H * 0.3 * a, 2 * u, 2 * u, bp % 2 ? AC.hi : M.li); } // flare
        return;
      }
      // hooded wraith: tattered robe tapering into wisps, reaching arms, glowing eyes
      for (var r = 0; r < 14; r++) { var w = H * (0.26 - r * 0.012), yy = cy + H * 0.12 + r * H * 0.045, sw = Math.sin(t + r * 0.5) * (r * 0.25) * u; rc(x, cx - w + sw, yy, w * 2, Math.max(1, H * 0.05), r > 10 ? M.sd : r % 4 === 0 ? M.li : M.b); if (r > 9) rc(x, cx - w + sw + (r % 2) * w, yy + H * 0.04, w * 0.6, 1, M.dk); }
      tube(x, [cx + H * 0.1, cy + H * 0.2], [cx + H * 0.35 + a * 4 * u, cy + H * 0.3 + s * u], 3 * u, 2 * u, M); for (var cl = 0; cl < 3; cl++) px(x, cx + H * 0.38 + a * 4 * u + cl * u, cy + H * 0.32 + cl * u, '#d6dee7');
      blob(x, cx, cy, H * 0.17, H * 0.19, M); blob(x, cx + H * 0.06, cy + H * 0.02, H * 0.09, H * 0.1, { hi: '#141a26', li: '#0d1018', b: '#06070d', sd: '#06070d', dk: '#06070d' }); // hood opening
      eye(x, cx + H * 0.02, cy, P.eye, H > 30); eye(x, cx + H * 0.1, cy, P.eye, H > 30);
    },
    golem: function (x, P, W, H, anim, i, n) {
      var u = H / 30, gy = H + 1, t = i / n * 6.283, s = Math.sin(t), walk = anim === 'walk', a = atkK(anim, i), M = ramp(P.col), MB = ramp(S().shade(P.col, -0.3)), cx = W / 2;
      if (P.boulder) { cx += a * 3 * u; if (a > 1) dust(x, cx + H * 0.3, gy - 1, 6, u, M.dk); blob(x, cx, gy - H * 0.45, H * 0.45, H * 0.45, M, null, 6); for (var k = 0; k < 5; k++) rc(x, cx - H * 0.3 + k * H * 0.13, gy - H * (0.3 + (k % 3) * 0.15), H * 0.08, 1, M.dk); eye(x, cx + H * 0.15, gy - H * 0.55, P.eye, true); return; }
      var step = walk ? s : 0, ty = gy - H * 0.52 + (walk ? Math.abs(s) * u : 0) + (a < 0 ? -a * 2 * u : 0);
      if (P.gargoyle) wing(x, [cx - H * 0.1, ty - H * 0.15], H * 0.75, Math.sin(t), false, P, true);
      [[-1, MB], [1, M]].forEach(function (L, k) { var hip = [cx + L[0] * H * 0.1, ty + H * 0.2], foot = [hip[0] + (k ? step : -step) * 3 * u, gy - (walk && (k ? s > 0 : s < 0) ? 2 * u : 0)]; tube(x, hip, foot, H * 0.17, H * 0.15, L[1]); rc(x, foot[0] - H * 0.1, foot[1] - 2 * u, H * 0.22, 2 * u, L[1].dk); });
      var armUp = a < 0 ? -a : 0, smash = a > 0 ? a : 0, MA = MB;
      tube(x, [cx - H * 0.22, ty - H * 0.15], [cx - H * 0.3 - step * 2 * u, ty + H * 0.25], H * 0.16, H * 0.14, MA); blob(x, cx - H * 0.3 - step * 2 * u, ty + H * 0.3, H * 0.1, H * 0.09, MA);
      blob(x, cx, ty, H * 0.3, H * 0.3, M, null, P.metal ? 0 : 7); // torso
      if (P.metal) { for (var rv = 0; rv < 4; rv++) px(x, cx - H * 0.2 + rv * H * 0.13, ty - H * 0.2, M.hi); blob(x, cx + H * 0.02, ty, H * 0.07, H * 0.07, ramp(P.lava ? '#ff8a3d' : '#6fe4dc')); }
      else for (var cr = 0; cr < 4; cr++) rc(x, cx - H * 0.15 + cr * H * 0.1, ty - H * 0.1 + (cr % 2) * H * 0.12, 1, H * 0.12, M.dk);
      if (P.moss) for (var ms = 0; ms < 7; ms++) rc(x, cx - H * 0.28 + ms * H * 0.08, ty - H * 0.3 + (ms % 3) * u, H * 0.06, 2 * u, ms % 2 ? '#3f804c' : '#5c9e56');
      if (P.crystal || P.el === 'holy') { rc(x, cx - H * 0.12, ty, H * 0.24, 1, P.el === 'holy' ? '#fff0a8' : '#ff6fc8'); rc(x, cx, ty - H * 0.12, 1, H * 0.24, P.el === 'holy' ? '#fff0a8' : '#ff6fc8'); }
      if (P.crystal) for (var cs = 0; cs < 3; cs++) poly(x, [cx - H * 0.2 + cs * H * 0.15, ty - H * 0.25, cx - H * 0.12 + cs * H * 0.15, ty - H * 0.25, cx - H * 0.16 + cs * H * 0.15, ty - H * 0.45], cs % 2 ? '#ff6fc8' : '#b067d4');
      if (P.frost) for (var fr = 0; fr < 3; fr++) poly(x, [cx - H * 0.2 + fr * H * 0.15, ty - H * 0.25, cx - H * 0.14 + fr * H * 0.15, ty - H * 0.25, cx - H * 0.17 + fr * H * 0.15, ty - H * 0.4], '#bff8ff');
      if (P.lava && !P.metal) for (var lv = 0; lv < 5; lv++) px(x, cx - H * 0.15 + lv * H * 0.08, ty + ((lv * 7) % 5 - 2) * u * 2, i % 2 ? '#ffb24a' : '#ff8a3d');
      var hd = [cx + H * 0.12, ty - H * 0.32]; blob(x, hd[0], hd[1], H * 0.12, H * 0.1, M);
      if (P.gargoyle) { tube(x, [hd[0] - H * 0.04, hd[1] - H * 0.06], [hd[0] - H * 0.12, hd[1] - H * 0.2], 2 * u, 1, ramp('#d8ae88')); }
      rc(x, hd[0] - H * 0.02, hd[1] - u, H * 0.14, 2 * u, '#06070d'); eye(x, hd[0] + H * 0.04, hd[1] - u, P.eye, true);
      var sho = [cx + H * 0.2, ty - H * 0.15], hand = smash ? [cx + H * 0.45, ty + H * (a > 1 ? 0.38 : 0.25)] : armUp ? [cx + H * 0.3, ty - H * 0.45] : [cx + H * 0.3 + step * 2 * u, ty + H * 0.25];
      tube(x, sho, hand, H * 0.17, H * 0.15, M); blob(x, hand[0], hand[1] + H * 0.05, H * 0.12, H * 0.11, M);
      if (a > 1) dust(x, hand[0], gy - 1, 7, u, M.dk);
      blob(x, sho[0], sho[1], H * 0.12, H * 0.1, M); // shoulder boulder
    },
    brute: function (x, P, W, H, anim, i, n) {
      var u = H / 36, gy = H + 1, t = i / n * 6.283, s = Math.sin(t), walk = anim === 'walk', a = atkK(anim, i), cx = W / 2, nm = P.name || '';
      var col = /예티/.test(nm) ? '#d6dee7' : /트롤/.test(nm) ? '#3f804c' : /키클롭스/.test(nm) ? '#b77a5c' : /미노타우로스/.test(nm) ? '#4a302a' : /티폰/.test(nm) ? '#425068' : P.col;
      var M = ramp(col), MB = ramp(S().shade(col, -0.3)), ty = gy - H * 0.5 + (walk ? Math.abs(s) * u * 1.5 : 0), lean = H * 0.08;
      [[-1, MB], [1, M]].forEach(function (L, k) { var hip = [cx + L[0] * H * 0.08, ty + H * 0.18], knee = [hip[0] + (k ? s : -s) * 3 * u * (walk ? 1 : 0) + 2 * u, hip[1] + H * 0.16], foot = [knee[0], gy]; tube(x, hip, knee, H * 0.15, H * 0.13, L[1]); tube(x, knee, foot, H * 0.13, H * 0.11, L[1]); rc(x, foot[0] - H * 0.06, gy - 2 * u, H * 0.16, 2 * u, L[1].dk); });
      if (/티폰/.test(nm)) for (var sg = 0; sg < 6; sg++) blob(x, cx - H * 0.3 - sg * H * 0.06, gy - H * 0.1 - Math.sin(t + sg) * 2 * u, H * 0.08, H * 0.07, ramp('#2aa8a8'));
      tube(x, [cx - H * 0.18, ty - H * 0.1], [cx - H * 0.28, ty + H * 0.3], H * 0.13, H * 0.12, MB); blob(x, cx - H * 0.28, ty + H * 0.34, H * 0.08, H * 0.07, MB);
      blob(x, cx - H * 0.04, ty + H * 0.08, H * 0.24, H * 0.22, M, null, /예티|트롤/.test(nm) ? 6 : 0); // belly
      blob(x, cx + lean * 0.3, ty - H * 0.06, H * 0.3, H * 0.24, M, S().shade(col, 0.25), /예티|트롤/.test(nm) ? 6 : 0); // chest
      blob(x, cx + lean * 0.3 + H * 0.16, ty - H * 0.18, H * 0.14, H * 0.11, M); // shoulder hump
      if (/예티/.test(nm)) for (var f = 0; f < 10; f++) rc(x, cx - H * 0.25 + f * H * 0.05, ty - H * 0.3 + (f % 3) * u, 1, 3 * u, M.sd);
      if (/자이언트|스톤/.test(nm)) { rc(x, cx - H * 0.25, ty + H * 0.12, H * 0.5, H * 0.08, '#4a302a'); rc(x, cx - H * 0.25, ty + H * 0.12, H * 0.5, 1, '#7d5442'); }
      var hd = [cx + lean + H * 0.12, ty - H * 0.3 + (a > 0 ? H * 0.06 : 0)]; blob(x, hd[0], hd[1], H * 0.12, H * 0.11, M);
      if (/미노타우로스/.test(nm)) { tube(x, [hd[0] + H * 0.05, hd[1]], [hd[0] + H * 0.17, hd[1] + H * 0.04], H * 0.1, H * 0.08, M); tube(x, [hd[0] - H * 0.02, hd[1] - H * 0.08], [hd[0] + H * 0.12, hd[1] - H * 0.2], 3 * u, 1, ramp('#d6dee7')); tube(x, [hd[0] - H * 0.08, hd[1] - H * 0.08], [hd[0] - H * 0.2, hd[1] - H * 0.18], 3 * u, 1, ramp('#b0bccb')); rc(x, hd[0] + H * 0.15, hd[1] + H * 0.06, 2 * u, 2 * u, '#ffd36b'); }
      if (/트롤/.test(nm)) { tube(x, [hd[0] + H * 0.08, hd[1]], [hd[0] + H * 0.17, hd[1] + H * 0.05], 3 * u, 2 * u, M); px(x, hd[0] + H * 0.07, hd[1] + H * 0.07, '#f4f7fa'); }
      if (/키클롭스/.test(nm)) { rc(x, hd[0] + H * 0.02, hd[1] - H * 0.05, H * 0.08, H * 0.06, '#f4f7fa'); rc(x, hd[0] + H * 0.05, hd[1] - H * 0.04, 2 * u, 2 * u, '#141a26'); tube(x, [hd[0], hd[1] - H * 0.1], [hd[0] + H * 0.02, hd[1] - H * 0.2], 2 * u, 1, ramp('#d8ae88')); }
      else eye(x, hd[0] + H * 0.06, hd[1] - H * 0.03, P.eye, true);
      if (/예티/.test(nm)) { tube(x, [hd[0] - H * 0.05, hd[1] - H * 0.08], [hd[0] - H * 0.15, hd[1] - H * 0.2], 2 * u, 1, ramp('#7ab8ff')); }
      var club = a > 0 ? [cx + H * 0.5, ty + H * (a > 1 ? 0.32 : 0.2)] : a < 0 ? [cx + H * 0.15, ty - H * 0.5] : [cx + H * 0.32, ty + H * 0.28 + s * u];
      tube(x, [cx + H * 0.2, ty - H * 0.12], club, H * 0.14, H * 0.12, M); blob(x, club[0], club[1], H * 0.08, H * 0.07, M);
      if (/트롤|자이언트|키클롭스/.test(nm)) { var tip = [club[0] + (a > 0 ? H * 0.22 : H * 0.05), club[1] - (a > 1 ? -H * 0.14 : a > 0 ? -H * 0.05 : H * 0.3)]; tube(x, club, tip, H * 0.06, H * 0.12, ramp(/키클롭스/.test(nm) ? '#56657e' : '#624034')); }
      if (a > 1) dust(x, club[0] + H * 0.15, gy - 1, 7, u, M.dk);
    }
  };
  DRAW.chest = function (x, P, W, H, anim, i, n) {
    var u = H / 20, gy = H + 1, t = i / n * 6.283, a = atkK(anim, i), hop = anim === 'walk' ? Math.abs(Math.sin(t)) * 3 * u : 0, cx = W / 2 + a * 2 * u, WD = ramp('#7d5442'), GD = ramp('#ffb24a');
    var open = anim === 'atk' ? Math.max(0, a) * 0.9 + (a < 0 ? 0.15 : 0) : anim === 'walk' ? 0.25 + 0.15 * Math.sin(t * 2) : 0.08 + 0.06 * Math.sin(t), bw = H * 0.55, bh = H * 0.42, by = gy - bh - hop - (a > 1 ? 3 * u : 0);
    tube(x, [cx - bw * 0.5, by + bh], [cx - bw * 0.55, gy], 3 * u, 2 * u, WD); tube(x, [cx + bw * 0.5, by + bh], [cx + bw * 0.55, gy], 3 * u, 2 * u, WD);
    rc(x, cx - bw, by, bw * 2, bh, WD.b); rc(x, cx - bw, by, bw * 2, 2 * u, WD.li); rc(x, cx - bw, by + bh - 2 * u, bw * 2, 2 * u, WD.sd);
    for (var p2 = 0; p2 < 3; p2++) rc(x, cx - bw + p2 * bw * 0.66 + bw * 0.3, by, 1, bh, WD.dk); // planks
    rc(x, cx - bw, by, 3 * u, bh, GD.b); rc(x, cx + bw - 3 * u, by, 3 * u, bh, GD.b); // metal corners
    var lidY = by - H * 0.42 * open, mouth = by - lidY;
    if (mouth > 2) { rc(x, cx - bw + 2 * u, lidY + 2 * u, bw * 2 - 4 * u, mouth, '#2e0b14'); for (var tt = 0; tt < 7; tt++) { var tx = cx - bw + 4 * u + tt * (bw * 2 - 8 * u) / 6; poly(x, [tx - 1.5 * u, by, tx + 1.5 * u, by, tx, by - 3 * u], '#f4f7fa'); poly(x, [tx - 1.5 * u, lidY + 2 * u, tx + 1.5 * u, lidY + 2 * u, tx, lidY + 5 * u], '#f4f7fa'); }
      tube(x, [cx, by - 1], [cx + bw * 0.8 + a * 4 * u, by + H * 0.08], 4 * u, 3 * u, ramp('#c4323a')); eye(x, cx - bw * 0.3, lidY + mouth * 0.45, '#ffd36b', true); eye(x, cx + bw * 0.2, lidY + mouth * 0.45, '#ffd36b', true); }
    poly(x, [cx - bw - u, by - (by - lidY) * 0.2, cx + bw + u, by - (by - lidY) * 0.2, cx + bw, lidY - H * 0.14, cx - bw, lidY - H * 0.14], WD.li); // lid
    rc(x, cx - bw, lidY - H * 0.14, bw * 2, 2 * u, WD.hi); rc(x, cx - 2 * u, lidY - H * 0.04, 4 * u, 4 * u, GD.b); px(x, cx, lidY - H * 0.02, '#141a26'); // lock
  };
  // wing from a shoulder joint, flapping with the frame phase: feathered = one filled shape with a serrated trailing edge
  // (light coverts, dark primaries); membrane = skin stretched between finger bones
  function wing(x, sh, len, s, far, P, membrane) {
    var up = -0.9 + (s + 1) * 0.75, M = ramp(far ? S().shade(P.wcol || P.col, -0.25) : P.wcol || P.col), tip = [sh[0] - Math.cos(up) * len * 0.75, sh[1] - Math.sin(up) * len * 0.75];
    if (membrane) {
      for (var k = 0; k < 4; k++) {
        var an = up + k * 0.35 - 0.45, L = len * (0.75 - k * 0.1), f = [sh[0] - Math.cos(an) * L, sh[1] - Math.sin(an) * L], g = [sh[0] - Math.cos(an + 0.35) * L * 0.85, sh[1] - Math.sin(an + 0.35) * L * 0.85];
        poly(x, [sh[0], sh[1], f[0], f[1], (f[0] + g[0]) / 2 + 1, (f[1] + g[1]) / 2 + 2, g[0], g[1]], k % 2 ? M.sd : M.b); tube(x, sh, f, 2, 1, ramp(M.dk));
      }
      return;
    }
    var back = [sh[0] - Math.cos(up + 0.9) * len * 0.45, sh[1] - Math.sin(up + 0.9) * len * 0.45];
    poly(x, [sh[0], sh[1], tip[0], tip[1], back[0], back[1]], M.b);
    for (var q = 0; q <= 6; q++) { var e = [tip[0] + (back[0] - tip[0]) * q / 6, tip[1] + (back[1] - tip[1]) * q / 6]; tube(x, e, [e[0] + Math.cos(up + 1.6) * len * 0.12, e[1] + Math.sin(up + 1.6) * len * 0.12 + 1], 2, 1, q < 3 ? ramp(M.dk) : ramp(M.sd)); } // feather tips
    poly(x, [sh[0], sh[1], sh[0] + (tip[0] - sh[0]) * 0.55, sh[1] + (tip[1] - sh[1]) * 0.55, sh[0] + (back[0] - sh[0]) * 0.55, sh[1] + (back[1] - sh[1]) * 0.55], M.li); // coverts
  }
  DRAW.bird = function (x, P, W, H, anim, i, n) {
    var u = H / 20, t = i / n * 6.283, s = Math.sin(t * (P.bat || P.butterfly ? 1.5 : 1)), a = atkK(anim, i), M = ramp(P.col), cx = W / 2 + a * 3 * u, cy = H * 0.5 + Math.sin(t) * u + a * (a < 0 ? 3 : 5) * u;
    var wf = anim === 'atk' && !P.butterfly ? (a < 0 ? 1 : 0.15) : null; // wings raised, then swept back for the dive
    if (a > 0.5 && !P.butterfly) for (var sk = 0; sk < 3; sk++) rc(x, cx - H * (0.7 + sk * 0.1), cy - H * 0.15 + sk * H * 0.12, H * 0.28, 1, sk === 1 ? '#f4f7fa' : M.li); // speed streaks
    if (P.butterfly) { var WC = ramp(/플로라|페어리/.test(P.name || '') ? '#86bf68' : /코랄/.test(P.name || '') ? '#ff6fc8' : /클라우드/.test(P.name || '') ? '#d6dee7' : '#3f80e0'); [[-1, 0.7], [1, 1]].forEach(function (w) { blob(x, cx - 2 * u, cy - H * 0.3 * (0.6 + 0.5 * s * w[1]), H * 0.48, H * 0.36 * (0.5 + 0.5 * Math.abs(s)), w[1] < 1 ? ramp(WC.sd) : WC); blob(x, cx - 4 * u, cy + H * 0.12, H * 0.26, H * 0.2, w[1] < 1 ? ramp(WC.dk) : ramp(WC.li)); }); blob(x, cx, cy, H * 0.22, H * 0.1, M); blob(x, cx + H * 0.2, cy - H * 0.06, H * 0.09, H * 0.09, M); eye(x, cx + H * 0.22, cy - H * 0.08, '#141a26'); rc(x, cx + H * 0.22, cy - H * 0.3, 1, H * 0.18, M.dk); for (var g = 0; g < 3; g++) px(x, cx - H * 0.25 + g * H * 0.2, cy + H * 0.2 + ((i + g) % 4) * u, '#fff0a8'); return; }
    wing(x, [cx - H * 0.05, cy - H * 0.05], H * (P.bat ? 1.0 : 1.1), wf === null ? s : wf, true, P, P.bat);
    if (!P.bat) poly(x, [cx - H * 0.3, cy, cx - H * 0.62, cy - H * 0.08, cx - H * 0.6, cy + H * 0.12], M.sd); // tail feathers
    blob(x, cx, cy, H * (P.bat ? 0.26 : 0.4), H * (P.bat ? 0.24 : 0.26), M, P.bat ? null : S().shade(P.col, 0.3), P.bat ? 0 : 6);
    var hd = [cx + H * (P.bat ? 0.22 : 0.36), cy - H * 0.18]; blob(x, hd[0], hd[1], H * 0.17, H * 0.16, M);
    if (P.bat) { poly(x, [hd[0] - H * 0.1, hd[1] - H * 0.08, hd[0] - H * 0.02, hd[1] - H * 0.1, hd[0] - H * 0.08, hd[1] - H * 0.3], M.b); px(x, hd[0] + H * 0.08, hd[1] + H * 0.08, '#f4f7fa'); }
    else poly(x, [hd[0] + H * 0.1, hd[1] - H * 0.04, hd[0] + H * 0.28 + (a > 0 ? H * 0.04 : 0), hd[1] + H * 0.03, hd[0] + H * 0.1, hd[1] + H * 0.07], '#ffb24a');
    eye(x, hd[0] + H * 0.04, hd[1] - H * 0.04, P.eye, H > 24);
    wing(x, [cx, cy - H * 0.08], H * (P.bat ? 1.0 : 1.1), wf === null ? Math.sin(t * (P.bat ? 1.5 : 1) + 0.4) : wf, false, P, P.bat);
    if (a > 0) { tube(x, [cx + H * 0.05, cy + H * 0.15], [cx + H * 0.25, cy + H * 0.35], 2 * u, 1, ramp('#ffb24a')); px(x, cx + H * 0.27, cy + H * 0.37, '#d6dee7'); }
  };

  // ---------------- public ----------------
  var SIZE = { chest: [2, 1.6], beast: [2.4, 1.35], dragon: [2.8, 1.4], serpent: [2.8, 1.25], bird: [2.4, 1.2], bug: [2.6, 1.2], fish: [2.4, 1.1], plant: [1.8, 1.2], kraken: [1.9, 1.3], core: [2, 1.2], ghost: [1.8, 1.2], golem: [2, 1.3], brute: [2, 1.3], slime: [2, 1.45] };
  function sprite(cls, hpx, anim, idx, grade, night) {
    var P = spec(cls); P.name = cls.name;
    if (P.body === 'rig') return rigSprite(P, hpx, anim, idx, grade, night);
    var nf = NF[anim] || 6, i = ((idx % nf) + nf) % nf, H = Math.max(10, Math.round(hpx)), key = cls.name + '|' + H + anim + i + (grade >= 4 ? 'g' : '') + (night ? 'n' : '');
    if (cache[key]) return cache[key];
    var dim = SIZE[P.body] || SIZE.beast, W = Math.round(H * dim[0]) + 8, CH = Math.round(H * dim[1]) + 6, c = S().canvas(W, CH), x = c.getContext('2d');
    BLINK = (anim === 'idle' && i === 6) || anim === 'hurt'; EYEH = H; CUR = P; G = gbuf(W, CH, 4, CH - H - 3, H); ZB = 0;
    (DRAW[P.body] || DRAW.beast)(x, P, W - 8, H, anim, i, nf);
    resolve(c); G = null; ZB = 0; BLINK = false;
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
