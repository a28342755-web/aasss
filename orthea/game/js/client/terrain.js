// Terrain painter: the whole map's ground in one pass at full resolution (1 texel = 1 screen pixel at 24 px/m), so
// edges follow noise instead of tile borders. Each theme picks a top band (grass, snow, sand, rubble, paving, cloud, algae),
// a body material (soil with strata, stones and roots; stacked rock plates; layered sandstone; brick; carved blocks;
// marble; rock with crystal clusters) and an underside (roots, icicles, drips, shards). Light comes from the upper left:
// lit rims on top / left edges, shadowed and outlined right / bottom edges, darker the deeper the ground.
var O = globalThis.O || (globalThis.O = {});

O.terrain = (function () {
  var T = 24;
  function hash(x, y, s) { var h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1013904223)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function vn(x, y, s) { // smooth value noise in [0, 1)
    var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    var a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  // per theme: top band, body material, underside, extras
  var CFG = {
    plains: ['grass', 'soil', 'roots'], forest: ['grass', 'soil', 'roots'], swamp: ['grass', 'soil', 'roots'], coast: ['sand', 'soil', 'roots'], desert: ['sand', 'sandstone', ''],
    mountain: ['grass', 'rock', ''], wind: ['grass', 'rock', ''], snow: ['snow', 'rock', 'icicles'], cave: ['rubble', 'rock', 'drips'], storm: ['rubble', 'rock', 'drips'],
    necro: ['rubble', 'rock', 'drips'], volcano: ['rubble', 'rock', 'drips', 'lava'], inferno: ['rubble', 'rock', 'drips', 'lava'], crystal: ['rubble', 'crystal', 'shards'],
    void: ['rubble', 'crystal', 'shards'], abyss: ['rubble', 'crystal', 'shards'], dwarf: ['pave', 'block', ''], city: ['pave', 'brick', ''], seacity: ['pave', 'marble', ''],
    sky: ['cloud', 'rock', ''], cloud: ['cloud', 'rock', ''], coral: ['algae', 'soil', '', 'coral'], seaforest: ['algae', 'soil', ''], seamount: ['algae', 'rock', ''], deep: ['algae', 'crystal', 'shards']
  };
  var BAND = { grass: [4, 3], snow: [6, 3], sand: [4, 2], rubble: [2, 2], pave: [4, 0], cloud: [5, 2], algae: [3, 2] }; // thickness, variation

  function paint(map, P, theme) {
    var S = O.sprites, W = map.w * T, H = map.h * T, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    var x = cv.getContext('2d'), img = x.createImageData(W, H), px = img.data, cfg = CFG[theme] || CFG.plains, seed = O.util.hash(map.id + ':ground') | 0;
    var rgb = S.rgb, sh = S.shade;
    function ramp(c) { return [rgb(sh(c, -0.5)), rgb(sh(c, -0.27)), rgb(c), rgb(sh(c, 0.16)), rgb(sh(c, 0.34))]; }
    var TOP = ramp(cfg[0] === 'snow' ? '#e2eaf2' : cfg[0] === 'cloud' ? '#e8eef6' : P.top), SOIL = ramp(P.fill);
    var STONE = ramp(S.mix(P.fill, cfg[1] === 'rock' || cfg[1] === 'crystal' ? '#8f96a3' : '#a0988a', 0.3)), ACC = ramp(P.acc);
    var BRICK = ramp(S.mix(P.fill, cfg[1] === 'marble' ? '#e6e9ee' : cfg[1] === 'brick' ? '#b9a48e' : '#8a7a68', cfg[1] === 'marble' ? 0.62 : 0.4));
    var SAND = ramp(S.mix(P.fill, P.top, 0.55)), OUT = rgb(sh(P.fill, -0.68)), ROOT = rgb(S.mix(sh(P.fill, -0.35), '#6a4428', 0.5)), LAVA = [rgb('#ff8a3d'), rgb('#ffd36b')];
    var body = cfg[1], top = cfg[0], lava = cfg[3] === 'lava', coral = cfg[3] === 'coral', earth = cfg[2] === 'roots';
    function sol(cx, cy) { return map.get(cx, cy) === 1; }
    // edge profiles: gentle tops, jagged undersides, rough sides; band thickness and drips along the surface
    var eT = new Int8Array(W), eB = new Int8Array(W), gt = new Int8Array(W), dr = new Int8Array(W), eL = new Int8Array(H), eR = new Int8Array(H), i;
    var band = BAND[top] || [3, 2];
    for (i = 0; i < W; i++) { eT[i] = Math.floor(vn(i * 0.09, 3.1, seed) * 2.99); eB[i] = Math.floor(vn(i * 0.21, 7.7, seed) * 4) + (hash(i, 0, seed + 5) < 0.12 ? 2 : 0);
      gt[i] = band[0] + Math.floor(vn(i * 0.11, 9.2, seed) * (band[1] + 0.99)); dr[i] = top === 'grass' || top === 'algae' ? (hash(i, 1, seed) < 0.3 ? 1 + Math.floor(hash(i, 2, seed) * 3) : 0) : 0; }
    for (i = 0; i < H; i++) { eL[i] = Math.floor(vn(i * 0.17, 1.3, seed) * 3.5); eR[i] = Math.floor(vn(i * 0.17, 4.6, seed) * 3.5); }
    var deep = new Int16Array(map.w); // solid cells stacked above, per column, as rows go down
    for (var cy = 0; cy < map.h; cy++) for (var cx = 0; cx < map.w; cx++) {
      if (!sol(cx, cy)) { deep[cx] = 0; continue; }
      var N = !sol(cx, cy - 1), Sd = !sol(cx, cy + 1), Wo = !sol(cx - 1, cy), Eo = !sol(cx + 1, cy), dep = N ? 0 : deep[cx] + 1; deep[cx] = dep;
      for (var ly = 0; ly < T; ly++) {
        var wy = cy * T + ly, row = wy * W;
        for (var lx = 0; lx < T; lx++) {
          var wx = cx * T + lx, d = 99, side = 0, dd, q, r2;
          if (N) { dd = ly - eT[wx]; if (dd < d) { d = dd; side = 1; } }
          if (Sd) { dd = T - 1 - ly - eB[wx]; if (dd < d) { d = dd; side = 3; } }
          if (Wo) { dd = lx - eL[wy]; if (dd < d) { d = dd; side = 4; } }
          if (Eo) { dd = T - 1 - lx - eR[wy]; if (dd < d) { d = dd; side = 2; } }
          // rounded outer corners (big on top, small below)
          if (N && Wo && lx < 6 && ly < 6) { q = 6 - lx; r2 = 6 - ly; dd = 6 - Math.sqrt(q * q + r2 * r2); if (dd < d) { d = dd; side = 4; } }
          if (N && Eo && lx > 17 && ly < 6) { q = lx - 17; r2 = 6 - ly; dd = 6 - Math.sqrt(q * q + r2 * r2); if (dd < d) { d = dd; side = 2; } }
          if (Sd && Wo && lx < 4 && ly > 19) { q = 4 - lx; r2 = ly - 19; dd = 4 - Math.sqrt(q * q + r2 * r2); if (dd < d) { d = dd; side = 3; } }
          if (Sd && Eo && lx > 19 && ly > 19) { q = lx - 19; r2 = ly - 19; dd = 4 - Math.sqrt(q * q + r2 * r2); if (dd < d) { d = dd; side = 3; } }
          if (d < 0) continue;
          var col, dt = N ? ly - eT[wx] : 99, k, t;
          if (dt < gt[wx]) { // the top band
            k = dt === 0 ? 4 : dt === 1 ? 3 : dt === gt[wx] - 1 ? 1 : hash(wx, wy, seed + 9) < 0.2 ? 1 : 2;
            if (top === 'pave') k = dt === 0 ? 4 : dt === gt[wx] - 1 ? 0 : (wx % 16 === 0 ? 0 : 3);
            if (top === 'sand' && ((wx + wy * 2) % 9 === 0)) k = 3;
            col = TOP[k];
          } else if (dt < gt[wx] + dr[wx]) col = TOP[0]; // grass roots dripping into the soil
          else if (dt === gt[wx] + dr[wx] && top !== 'pave') col = SOIL[0];
          else if (body === 'soil') {
            t = 0.55 * vn(wx / 17, wy / 13, seed + 1) + 0.3 * vn(wx / 6, wy / 5, seed + 2) + 0.15 * hash(wx, wy, seed + 3);
            k = t < 0.36 ? 1 : t < 0.68 ? 2 : 3;
            var sy2 = (wy + 5 * vn(wx / 31, 0.5, seed + 4)) % 13;
            if (sy2 < 1 && hash(wx >> 2, wy, seed + 5) < 0.8) k = 1; else if (sy2 < 2 && hash(wx >> 2, wy, seed + 6) < 0.5) k = 3; // embossed strata
            col = coral && hash(wx, wy, seed + 7) < 0.012 ? ACC[3] : SOIL[k];
            var gx = Math.floor(wx / 11), gy = Math.floor(wy / 9);
            if (hash(gx, gy, seed + 8) < 0.34) { // a stone: outline, lit upper left, cast shadow below
              var sx = gx * 11 + 3 + hash(gx, gy, seed + 10) * 5, syc = gy * 9 + 3 + hash(gx, gy, seed + 11) * 3, rx = 2 + Math.floor(hash(gx, gy, seed + 12) * 3), ry = 2 + Math.floor(hash(gx, gy, seed + 13) * 2);
              var ux = (wx - sx) / rx, uy = (wy - syc) / ry, qq = ux * ux + uy * uy;
              if (qq <= 1) col = qq > 0.62 ? STONE[0] : ux + uy < -0.5 ? STONE[4] : ux + uy < 0.2 ? STONE[3] : STONE[2];
              else if (qq < 1.6 && uy > 0.4) col = SOIL[0];
            }
            if (earth && dep === 0 && dt < 22) { var rc = Math.floor(wx / 7); if (hash(rc, 3, seed + 14) < 0.22 && wx === rc * 7 + 3 + Math.round(Math.sin(wy * 0.45 + rc) * 1.2)) col = ROOT; }
          } else if (body === 'sandstone') {
            var bd = Math.floor((wy + 6 * vn(wx / 45, 1.1, seed + 1)) / 6), fy0 = (wy + 6 * vn(wx / 45, 1.1, seed + 1)) % 6;
            k = 1 + Math.floor(hash(bd, 0, seed + 2) * 3); if (fy0 < 1) k = 0; else if (fy0 < 2) k = Math.min(4, k + 1);
            if (hash(wx, wy, seed + 3) < 0.06) k = Math.max(0, k - 1);
            col = SAND[k];
          } else if (body === 'rock' || body === 'crystal') { // natural rock: irregular boulders (nearest jittered point), cracks where two meet, each lit from the upper left
            var gx2 = wx / 13, gy2 = wy / 10, ix = Math.floor(gx2), iy = Math.floor(gy2), ox0 = gx2 - ix < 0.5 ? -1 : 0, oy0 = gy2 - iy < 0.5 ? -1 : 0, d1 = 1e9, d2 = 1e9, fid = 0, fdx = 0, fdy = 0;
            for (var oy = oy0; oy <= oy0 + 1; oy++) for (var ox = ox0; ox <= ox0 + 1; ox++) {
              var ck = ix + ox, rk = iy + oy, ddx = (gx2 - ck - 0.15 - 0.7 * hash(ck, rk, seed + 21)) * 13, ddy = (gy2 - rk - 0.15 - 0.7 * hash(ck, rk, seed + 22)) * 10, dq = ddx * ddx + ddy * ddy;
              if (dq < d1) { d2 = d1; d1 = dq; fid = ck * 7919 + rk; fdx = ddx; fdy = ddy; } else if (dq < d2) d2 = dq;
            }
            var gap = Math.sqrt(d2) - Math.sqrt(d1), hb = hash(fid, 0, seed + 23);
            k = 1 + Math.floor(hb * 2.99); if (fdx + fdy < -4) k = Math.min(4, k + 1); if (hash(wx, wy, seed + 5) < 0.1) k = Math.max(1, k - 1);
            if (vn(wx / 60, wy / 25, seed + 24) > 0.68) k = Math.max(1, k - 1); // darker seams in the mass
            if (gap < 1.1) col = lava && hb < 0.22 ? LAVA[(wx + wy) % 5 === 0 ? 1 : 0] : STONE[0];
            else { if (gap < 2.2) k = fdx + fdy > 0 ? Math.max(0, k - 1) : Math.min(4, k + 1); col = STONE[k]; }
            if (body === 'crystal') { var cg = Math.floor(wx / 19), cr = Math.floor(wy / 15);
              if (hash(cg, cr, seed + 7) < 0.24) { var scx = cg * 19 + 5 + hash(cg, cr, seed + 8) * 9, scy = cr * 15 + 4 + hash(cg, cr, seed + 9) * 6, hh = 4 + Math.floor(hash(cg, cr, seed + 10) * 4), ax = Math.abs(wx - scx), ay = Math.abs(wy - scy);
                if (ay <= hh && ax <= 2 * (1 - ay / (hh + 1)) + 0.5) col = wx < scx ? ACC[3] : wx > scx ? ACC[1] : (wy < scy - hh + 2 ? ACC[4] : ACC[2]); } }
          } else { // masonry: brick (city), carved blocks (dwarf), marble slabs (seacity)
            var bw = body === 'brick' ? 12 : body === 'block' ? 16 : 20, bh = body === 'brick' ? 6 : body === 'block' ? 10 : 8, rw = Math.floor(wy / bh), of2 = (rw % 2) * (bw >> 1), bx = Math.floor((wx + of2) / bw);
            var fyy = wy - rw * bh, fxx = wx + of2 - bx * bw;
            if (fyy === bh - 1 || fxx === bw - 1) col = OUT;
            else { k = 1 + Math.floor(hash(bx, rw, seed + 1) * 2.99); if (fyy === 0 || fxx === 0) k = Math.min(4, k + 1); else if (fyy === bh - 2 || fxx === bw - 2) k = Math.max(0, k - 1);
              var rx0 = fxx - (bw >> 1), ry0 = fyy - (bh >> 1); // a small glowing rune in a few blocks: a diamond with a centre stroke
              if (body === 'block' && hash(bx, rw, seed + 2) < 0.05 && ((Math.abs(rx0) + Math.abs(ry0) === 2) || (rx0 === 0 && Math.abs(ry0) < 2))) col = ACC[3];
              else if (body === 'marble' && Math.abs(Math.sin(wx * 0.31 + wy * 0.13 + bx) * 6 - fyy + 3) < 0.6) col = BRICK[Math.max(0, k - 1)]; // veins
              else col = hash(wx, wy, seed + 3) < 0.02 ? BRICK[Math.max(0, k - 2)] : BRICK[k];
              if (body === 'marble' && hash(wx, wy, seed + 4) < 0.006) col = ACC[3]; }
          }
          // edges: dark outline on the shadowed sides, a lit lip on the left, shade inward from right / bottom
          var f = 1 - Math.min(0.6, (dep * T + ly) * 0.004);
          if (d < 1 && side > 1) col = OUT;
          else if (side === 4 && d < 2) f *= 1.22; else if (side === 2 && d < 3) f *= 0.74; else if (side === 3 && d < 4) f *= 0.68;
          var o = (row + wx) * 4; px[o] = col[0] * f; px[o + 1] = col[1] * f; px[o + 2] = col[2] * f; px[o + 3] = 255;
        }
      }
    }
    x.putImageData(img, 0, 0);
    cv.surf = eT; // surface dip per pixel column, so props stand on the ground
    overlays(x, map, sol, { top: top, under: cfg[2], eT: eT, eB: eB, eL: eL, eR: eR, TOP: TOP, STONE: STONE, ACC: ACC, ROOT: ROOT, seed: seed, hash: hash });
    return cv;
  }

  function css(c) { return 'rgb(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ')'; }
  // things that stick out of the ground: blades / mounds / pebbles / puffs / strands on top, overhangs at corners, roots / icicles below
  function overlays(x, map, sol, o) {
    var h = o.hash, s = o.seed, TOP = o.TOP.map(css), ST = o.STONE.map(css), AC = o.ACC.map(css), RT = css(o.ROOT);
    function R(c, a, b, w, hh) { x.fillStyle = c; x.fillRect(a, b, w, hh); }
    for (var cy = 0; cy < map.h; cy++) for (var cx = 0; cx < map.w; cx++) {
      if (!sol(cx, cy)) continue;
      var N = !sol(cx, cy - 1), Sd = !sol(cx, cy + 1), Wo = !sol(cx - 1, cy), Eo = !sol(cx + 1, cy), x0 = cx * T, y0 = cy * T, wx, k, sy;
      if (N && map.get(cx, cy - 1) !== 3) for (wx = x0 + (Wo ? 4 : 0); wx < x0 + T - (Eo ? 4 : 0); wx++) {
        sy = y0 + o.eT[wx];
        if (o.top === 'grass' || o.top === 'algae') {
          var bh = h(wx, 7, s) < 0.55 ? 1 + Math.floor(h(wx, 8, s) * 3) : 0;
          if (h(Math.floor(wx / 11), 9, s) < 0.38 && wx % 11 > 2 && wx % 11 < 7) bh += 2 + (wx % 11 === 4 ? 2 : 0); // a clump
          if (bh) { var lean = o.top === 'algae' ? Math.round(Math.sin(wx * 0.7) * 1) : 0; R(TOP[3], wx, sy - bh + 1, 1, bh - 1); R(TOP[4], wx + lean, sy - bh, 1, 1); }
        } else if (o.top === 'snow') { if (h(wx, 7, s) < 0.18) R(TOP[4], wx, sy - 1, 1, 1); if (h(wx, 8, s) < 0.05) R('#ffffff', wx, sy, 1, 1); }
        else if (o.top === 'rubble' || o.top === 'sand') { if (h(wx, 7, s) < (o.top === 'sand' ? 0.03 : 0.07)) { R(ST[3], wx, sy - 1, 2, 1); R(ST[1], wx + 1, sy - 1, 1, 1); if (h(wx, 8, s) < 0.4) R(ST[4], wx, sy - 2, 1, 1); } }
        else if (o.top === 'cloud' && wx % 9 === 0 && h(wx, 7, s) < 0.6) { var pr = 2 + Math.floor(h(wx, 8, s) * 3); for (k = -pr; k <= pr; k++) { var ph = Math.round(Math.sqrt(pr * pr - k * k)); R(k < 0 ? TOP[4] : TOP[3], wx + k, sy - ph, 1, ph); } }
      }
      // grass / snow / algae folding over the corners
      if (N && (o.top === 'grass' || o.top === 'snow' || o.top === 'algae')) {
        if (Wo) { var ln = 2 + Math.floor(h(x0, y0, s) * 4); for (k = 0; k < ln; k++) R(k === ln - 1 ? TOP[1] : TOP[2], x0 + o.eL[y0 + 4 + k] - 1, y0 + 4 + k, 1, 1); }
        if (Eo) { var ln2 = 2 + Math.floor(h(x0 + 1, y0, s) * 4); for (k = 0; k < ln2; k++) R(k === ln2 - 1 ? TOP[1] : TOP[2], x0 + T - o.eR[y0 + 4 + k], y0 + 4 + k, 1, 1); }
      }
      if (Sd && o.under) for (wx = x0 + (Wo ? 4 : 0); wx < x0 + T - (Eo ? 4 : 0); wx++) {
        var by = y0 + T - o.eB[wx], rnd = h(wx, 11, s);
        if (o.under === 'roots' && rnd < 0.1) { var rl = 3 + Math.floor(h(wx, 12, s) * 6); for (k = 0; k < rl; k++) R(RT, wx + Math.round(Math.sin(k * 0.7 + wx) * 0.8), by + k, 1, 1); }
        else if (o.under === 'icicles' && rnd < 0.18) { var il = 2 + Math.floor(h(wx, 12, s) * 5); R('#d8f0ff', wx, by, 1, il); R('#9fd0f0', wx, by + il - 1, 1, 1); if (il > 4) R('#eaf6ff', wx + 1, by, 1, 2); }
        else if (o.under === 'drips' && rnd < 0.08) { var dl = 2 + Math.floor(h(wx, 12, s) * 3); R(ST[2], wx, by, 2, dl - 1); R(ST[1], wx, by + dl - 1, 1, 1); }
        else if (o.under === 'shards' && rnd < 0.07) { var sl = 3 + Math.floor(h(wx, 12, s) * 3); R(AC[3], wx, by, 1, sl); R(AC[1], wx + 1, by, 1, sl - 1); R(AC[4], wx, by, 1, 1); }
      }
    }
  }
  // one-way platforms: plank boards (grain, seams with nails, lit top, shadowed lip, brackets under the ends) or stone slabs
  function planks(x, map, P, theme) {
    var S = O.sprites, stone = /sky|cloud|city|seacity|dwarf/.test(theme), b = P.plat, R5 = [S.shade(b, -0.5), S.shade(b, -0.27), b, S.shade(b, 0.16), S.shade(b, 0.34)], seed = O.util.hash(map.id + ':planks') | 0;
    function F(c, a, y, w, h) { x.fillStyle = c; x.fillRect(a, y, w, h); }
    for (var cy = 0; cy < map.h; cy++) for (var cx = 0; cx < map.w; cx++) {
      if (map.get(cx, cy) !== 2) continue;
      var x0 = cx * T, y0 = cy * T, L = map.get(cx - 1, cy) !== 2, Rt = map.get(cx + 1, cy) !== 2, a = L ? 1 : 0, e = T - (Rt ? 1 : 0), k;
      F(R5[2], x0 + a, y0, e - a, 7); F(R5[4], x0 + a, y0, e - a, 1); F(R5[3], x0 + a, y0 + 1, e - a, 1); F(R5[1], x0 + a, y0 + 5, e - a, 1); F(R5[0], x0 + a, y0 + 6, e - a, 1);
      if (L) { F(R5[1], x0, y0 + 1, 1, 5); } if (Rt) { F(R5[0], x0 + T - 1, y0 + 1, 1, 5); }
      if (stone) { for (k = 0; k < T; k++) { var sx = x0 + k; if (sx % 16 === 0) { F(R5[0], sx, y0 + 1, 1, 5); F(R5[3], sx + 1, y0 + 2, 1, 3); } if (hash(sx, cy, seed) < 0.05) F(R5[1], sx, y0 + 6 - Math.floor(hash(sx, cy, seed + 1) * 2), 1, 1); } }
      else {
        for (k = 0; k < 4; k++) F(hash(cx, k, seed + 2) < 0.5 ? R5[1] : R5[3], x0 + a + Math.floor(hash(cx, k, seed) * 18), y0 + 2 + Math.floor(hash(cx, k, seed + 3) * 3), 3 + Math.floor(hash(cx, k, seed + 4) * 6), 1); // grain
        for (k = 0; k < T; k++) if ((x0 + k) % 12 === 0 && k > a && k < e - 1) { F(R5[0], x0 + k, y0 + 1, 1, 5); F('#d8d0c0', x0 + k - 2, y0 + 2, 1, 1); F('#d8d0c0', x0 + k + 2, y0 + 4, 1, 1); } // seams, nails
        if (hash(cx, 5, seed) < 0.3) { var kx = x0 + 4 + Math.floor(hash(cx, 6, seed) * 14); F(R5[0], kx, y0 + 3, 2, 1); F(R5[1], kx - 1, y0 + 3, 1, 1); } // a knot
      }
      F('rgba(8,4,16,0.28)', x0 + a, y0 + 7, e - a, 2);
      if (L || Rt || cx % 4 === 0) { // brackets: diagonal braces under the ends, a small one mid-span
        var bx = L ? x0 + 2 : Rt ? x0 + T - 4 : x0 + 11, dir = L ? 1 : Rt ? -1 : 0, bl = dir ? 7 : 4;
        for (k = 0; k < bl; k++) { F(R5[1], bx + (dir ? dir * k : 0), y0 + 7 + k, 2, 1); F(R5[0], bx + (dir ? dir * k : 0), y0 + 8 + k, 2, 1); }
        if (dir) F(R5[1], bx, y0 + 7, 2, bl);
      }
    }
  }
  return { paint: paint, planks: planks };
})();
