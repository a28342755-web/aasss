// The clay that people are shaped from (client/figure.js). Shapes are painted into a buffer of heights and materials, end() lights them
// as one body, with texture that moves with each shape and a contour line on the far side of every overlap.
var O = globalThis.O || (globalThis.O = {});

O.clay = O.part('O.clay=', function () {
  function S() { return O.sprites; }
  function ramp(c) { return O.rig.ramp(c); }
  // Each pixel keeps the clay's height, material, texture and mass. Shapes of one material merge like clay (a smooth max of heights)
  var G = null, ZB = 0, MATS = [], MID = {}, HEX = {};
  function hexI(c) { var v = HEX[c]; return v === undefined ? (HEX[c] = parseInt(c.slice(1), 16)) : v; }
  function matId(M) {
    var key = M.hi + M.b + M.dk, d; if (MID[key] !== undefined) return MID[key];
    d = S().rgb(M.dk); MATS.push([M.hi, M.li, M.b, M.sd, M.dk].map(hexI).concat(Math.round(d[0] * 0.5 + 6) << 16 | Math.round(d[1] * 0.5 + 4) << 8 | Math.round(d[2] * 0.5 + 12))); // the last: contour, below the deepest shade
    return (MID[key] = MATS.length - 1);
  }
  function gbuf(w, h) {
    var n = w * h;
    return { w: w, h: h, seq: 0, zmax: 0, tex: {}, z: new Float32Array(n), k: new Int32Array(n).fill(-1), m: new Int16Array(n), t: new Uint8Array(n), u: new Int16Array(n), v: new Int16Array(n), q: new Int32Array(n), d: new Int32Array(n).fill(-1) };
  }
  function smax(a, b, k) { var h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; }
  function shape(X, Y, z, mat, mass, tex, u, v) {
    if (X < 0 || Y < 0 || X >= G.w || Y >= G.h) return;
    var i = Y * G.w + X; z += ZB; if (z > G.zmax) G.zmax = z;
    if (G.k[i] === mass) { var o = G.z[i]; if (z > o) { G.m[i] = mat; G.t[i] = tex; G.u[i] = u; G.v[i] = v; G.q[i] = G.seq; } G.z[i] = smax(o, z, 2); }
    else { G.k[i] = mass; G.z[i] = z; G.m[i] = mat; G.t[i] = tex; G.u[i] = u; G.v[i] = v; G.q[i] = G.seq; }
    G.d[i] = -1; // a shape drawn over a decal hides it
  }
  // parts that must sit in front of their own material (an arm across the chest) are lifted above everything so far
  function Z(on) { ZB = on ? G.zmax + 3 : 0; }
  // plate armour: every shape is its own chunk, so seams separate the plates instead of one merged clay mass
  var SEP = false;
  function massOf(mat) { return SEP ? 2e6 + G.seq : mat; }
  function decal(X, Y, col) { if (X < 0 || Y < 0 || X >= G.w || Y >= G.h) return; var i = Y * G.w + X; G.d[i] = hexI(col); if (G.k[i] < 0) G.q[i] = ++G.seq; }
  function rc(x, X, Y, w, h, col) { X = Math.round(X); Y = Math.round(Y); w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h)); for (var yy = Y; yy < Y + h; yy++) for (var xx = X; xx < X + w; xx++) decal(xx, yy, col); }
  // ellipsoid of clay
  function blob(x, cx, cy, rx, ry, M, cut) {
    rx = Math.max(1, rx); ry = Math.max(1, ry); G.seq++;
    var mat = matId(M), mass = massOf(mat), T = G.tex[mat] || 0, rz = Math.min(rx, ry) * 0.9 + 0.5, Ry = Math.round(ry), sd = (G.seq * 5) & 7;
    for (var yy = -Ry; yy <= (cut === undefined ? Ry : Math.round(cut * ry)); yy++) { // cut: a flat underside at that fraction of ry (a dome)
      var w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (yy * yy) / (ry * ry))));
      for (var xx = -w; xx <= w; xx++) {
        var lx = xx / rx, ly = yy / ry, q = Math.min(1, lx * lx + ly * ly);
        shape(Math.round(cx + xx), Math.round(cy + yy), rz * Math.sqrt(1 - q * 0.95), mat, mass, T, xx + sd, yy + sd);
      }
    }
    return mass;
  }
  // tapered capsule of clay from a to b (widths w0, w1); limbs inherit their material's texture. flat: cut square at both ends (cloth hems)
  function tube(x, a, b, w0, w1, M, flat) {
    G.seq++;
    var mat = matId(M), mass = massOf(mat), T = G.tex[mat] || 0, dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1e-6, L = Math.sqrt(L2), r0 = Math.max(0.5, w0 / 2), r1 = Math.max(0.5, w1 / 2), E = Math.max(r0, r1) + 1, sd = (G.seq * 3) & 7;
    for (var Y = Math.floor(Math.min(a[1], b[1]) - E); Y <= Math.ceil(Math.max(a[1], b[1]) + E); Y++) for (var X = Math.floor(Math.min(a[0], b[0]) - E); X <= Math.ceil(Math.max(a[0], b[0]) + E); X++) {
      var t = ((X - a[0]) * dx + (Y - a[1]) * dy) / L2; if (flat && (t < 0 || t > 1)) continue; t = t < 0 ? 0 : t > 1 ? 1 : t;
      var ex = X - a[0] - dx * t, ey = Y - a[1] - dy * t, d2 = ex * ex + ey * ey, r = r0 + (r1 - r0) * t;
      if (d2 <= r * r + 0.2) shape(X, Y, Math.sqrt(Math.max(r * r * 0.05, r * r - d2)) * 0.95, mat, mass, T, Math.round(t * L) + sd, Math.round((ex * dy - ey * dx) / L) + sd);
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
  // texture clusters as band offsets (+1 darker, -1 lighter) in the shape's own coordinates, so they move with it
  function texShift(c, u, v, b) {
    var hs;
    if (c === 1) { // fur: two-pixel strands falling back and down, darker in the light, lighter in the shade
      var cu = Math.floor(u / 3), cv = Math.floor(v / 3); hs = (cu * 73856093 ^ cv * 19349663) >>> 0;
      var su = cu * 3 + hs % 3, sv = cv * 3 + (hs >>> 4) % 3;
      return (u === su && v === sv) || (u === su - 1 && v === sv + 1) ? (b <= 2 ? 1 : b === 3 ? -1 : 0) : 0;
    }
    if (c === 2) { // scales: staggered glints in the light, staggered pits in the shade
      var row = ((v % 2) + 2) % 2, cu = (((u + row * 2) % 4) + 4) % 4;
      return cu === 0 ? (b <= 2 ? -1 : b === 3 ? 1 : 0) : 0;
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
    return 0;
  }
  var LX = 0.3, LY = -0.745, LZ = 0.596, SX = 0.37, SY = -0.93; // key light from the upper front; the shadow march heads toward it
  function resolve(cv) {
    var w = G.w, h = G.h, n = w * h, Zb = G.z, K = G.k, Q = G.q, C = new Int32Array(n).fill(-1), x, y, i, j, e;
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
      var b = dl > 0.9 ? 0 : dl > 0.66 ? 1 : dl > 0.36 ? 2 : dl > 0.06 ? 3 : 4;
      for (var s = 1; s <= 8; s++) { // cast shadow: the clay form shading itself, and a short contact shadow under shapes drawn in front
        var sx = Math.round(x + s * SX), sy = Math.round(y + s * SY); if (sx < 0 || sy < 0 || sx >= w || sy >= h) break;
        j = sy * w + sx; if (K[j] < 0) continue;
        if (K[j] === k ? Zb[j] > z + s * 0.8 + 0.6 : Q[j] > Q[i] && s <= 3) { b = Math.max(b + 1, 3); break; }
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

  // begin() opens one reused buffer, the shapes go in back to front, end() lights them onto a canvas
  var last = null;
  return {
    begin: function (w, h) {
      if (!last || last.w !== w || last.h !== h) last = gbuf(w, h); else { last.k.fill(-1); last.d.fill(-1); last.seq = last.zmax = 0; last.tex = {}; }
      G = last; ZB = 0; SEP = false;
    },
    end: function (cv) { resolve(cv); G = null; ZB = 0; SEP = false; },
    blob: blob, tube: tube, box: box, poly: poly, rc: rc, front: Z, sep: function (on) { SEP = !!on; }, tex: function (M, t) { G.tex[matId(M)] = t; }, rim: rimTint
  };
}, 'people');
