// Pixel-art shader for item icons (runs in a browser page). A game-icons silhouette, rasterised at 8x, is split into
// parts: thick strokes and enclosed areas become shaded bodies, thin strokes and slits become dark inner lines.
var ICONSHADE = (function () {
  var N = 24, K = 8, S = N * K;
  var PAL = ['#06070d', '#0d1018', '#141a26', '#1c2433', '#263042', '#323e53', '#425068', '#56657e', '#6f7e96', '#8d9bb0', '#b0bccb', '#d6dee7', '#f4f7fa',
    '#160f12', '#24181a', '#352322', '#4a302a', '#624034', '#7d5442', '#9a6c52', '#b98a68', '#d8ae88', '#f2cfa8', '#e0a982', '#b77a5c',
    '#2e0b14', '#561424', '#8a1f2e', '#c4323a', '#ef5a45', '#c2662f', '#ff8a3d', '#ffb24a', '#ffd36b', '#fff0a8',
    '#0b1f1a', '#143226', '#1e4a32', '#2c6440', '#3f804c', '#5c9e56', '#86bf68', '#bfe08e',
    '#0b2e36', '#11505a', '#17787e', '#2aa8a8', '#6fe4dc', '#bff8ff', '#0f1f4a', '#18357a', '#2654b0', '#3f80e0', '#7ab8ff',
    '#1e1030', '#36195a', '#552a80', '#7c41a8', '#b067d4', '#ff6fc8'];
  // ramps a colour can be picked from (dark -> light); a 5-tone material is cut out of one of them
  var GROUPS = [PAL.slice(0, 13), PAL.slice(13, 23), ['#2e0b14', '#561424', '#8a1f2e', '#c4323a', '#ef5a45', '#ff8a3d'],
    ['#352322', '#7d5442', '#c2662f', '#ff8a3d', '#ffb24a', '#ffd36b', '#fff0a8'], PAL.slice(35, 43), ['#0b2e36', '#11505a', '#17787e', '#2aa8a8', '#6fe4dc', '#bff8ff'],
    ['#0d1018', '#0f1f4a', '#18357a', '#2654b0', '#3f80e0', '#7ab8ff', '#bff8ff'], ['#1e1030', '#36195a', '#552a80', '#7c41a8', '#b067d4', '#ff6fc8']];
  function rgb(h) { var v = parseInt(h.slice(1), 16); return [v >> 16 & 255, v >> 8 & 255, v & 255]; }
  function dist(a, b) { var m = (a[0] + b[0]) / 2, dr = a[0] - b[0], dg = a[1] - b[1], db = a[2] - b[2]; return (2 + m / 256) * dr * dr + 4 * dg * dg + (2 + (255 - m) / 256) * db * db; }
  function rampFrom(hex) { // the 5-tone ramp whose base is the palette colour nearest to hex
    var c = rgb(hex), best = 1e18, g = 0, i = 0;
    GROUPS.forEach(function (G, gi) { G.forEach(function (h, k) { var d = dist(c, rgb(h)); if (d < best) { best = d; g = gi; i = k; } }); });
    var G = GROUPS[g], step = G.length >= 10 ? 2 : 1, idx = [i - 2 * step, i - step, i, i + 1, i + 2].map(function (k) { return Math.max(0, Math.min(G.length - 1, k)); });
    var lo = idx[0], hi = idx[4]; // keep five distinct tones where the group allows it
    if (hi - idx[2] < 2 && G.length >= 5) { var sh = 2 - (hi - idx[2]); idx = idx.map(function (k) { return Math.max(0, k - sh); }); idx[3] = Math.min(G.length - 1, idx[2] + 1); idx[4] = Math.min(G.length - 1, idx[2] + 2); }
    if (lo === idx[2]) { idx[0] = idx[2]; }
    return idx.map(function (k) { return G[k]; });
  }

  // ---- geometry helpers on S x S grids ----
  function edt(mask, W, H) { // exact squared distance to the nearest pixel outside mask (Felzenszwalb), returns sqrt
    var INF = 1e9, f = new Float64Array(Math.max(W, H)), d = new Float64Array(Math.max(W, H)), v = new Int32Array(Math.max(W, H)), z = new Float64Array(Math.max(W, H) + 1), g = new Float64Array(W * H);
    function pass(n) { var k = 0; v[0] = 0; z[0] = -INF; z[1] = INF; for (var q = 1; q < n; q++) { var s; while (true) { s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); if (s <= z[k]) { k--; if (k < 0) { k = 0; break; } } else break; } k++; v[k] = q; z[k] = s; z[k + 1] = INF; } k = 0; for (q = 0; q < n; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) * (q - v[k]) + f[v[k]]; } }
    for (var x = 0; x < W; x++) { for (var y = 0; y < H; y++) f[y] = mask[y * W + x] ? INF : 0; pass(H); for (y = 0; y < H; y++) g[y * W + x] = d[y]; }
    for (y = 0; y < H; y++) { for (x = 0; x < W; x++) f[x] = g[y * W + x]; pass(W); for (x = 0; x < W; x++) g[y * W + x] = Math.sqrt(d[x]); }
    return g;
  }
  function label(mask, W, H) { // 4-connected components; returns {lab (0 = none), n}
    var lab = new Int32Array(W * H), n = 0, st = [];
    for (var i = 0; i < W * H; i++) if (mask[i] && !lab[i]) { n++; lab[i] = n; st.push(i); while (st.length) { var p = st.pop(), x = p % W, y = (p - x) / W; if (x > 0 && mask[p - 1] && !lab[p - 1]) { lab[p - 1] = n; st.push(p - 1); } if (x < W - 1 && mask[p + 1] && !lab[p + 1]) { lab[p + 1] = n; st.push(p + 1); } if (y > 0 && mask[p - W] && !lab[p - W]) { lab[p - W] = n; st.push(p - W); } if (y < H - 1 && mask[p + W] && !lab[p + W]) { lab[p + W] = n; st.push(p + W); } } }
    return { lab: lab, n: n };
  }

  // ---- analysis of one silhouette (alpha, S x S) into parts, once per icon ----
  function analyze(alpha, opt) {
    opt = opt || {};
    var T = opt.thin || 5.5, M = new Uint8Array(S * S), i;
    for (i = 0; i < S * S; i++) M[i] = alpha[i] > 127 ? 1 : 0;
    var inv = new Uint8Array(S * S); for (i = 0; i < S * S; i++) inv[i] = 1 - M[i];
    var bg = label(inv, S, S), outside = {};
    for (i = 0; i < S; i++) { outside[bg.lab[i]] = 1; outside[bg.lab[(S - 1) * S + i]] = 1; outside[bg.lab[i * S]] = 1; outside[bg.lab[i * S + S - 1]] = 1; }
    var ink = label(M, S, S), D = edt(M, S, S), Dh = edt(inv, S, S);
    var parts = [], pid = new Int32Array(S * S).fill(-1), map = {};
    function part(key, src, dmax) { if (map[key] === undefined) { map[key] = parts.length; parts.push({ src: src, area: 0, dmax: 0, x0: S, y0: S, x1: 0, y1: 0, sx: 0, sy: 0 }); } return map[key]; }
    for (i = 0; i < S * S; i++) {
      var k;
      if (M[i]) k = part('i' + ink.lab[i], 'ink');
      else if (!outside[bg.lab[i]]) k = part('h' + bg.lab[i], 'hole');
      else continue;
      var P = parts[k], x = i % S, y = (i - x) / S; pid[i] = k; P.area++; P.sx += x; P.sy += y; P.dmax = Math.max(P.dmax, M[i] ? D[i] : Dh[i]);
      if (x < P.x0) P.x0 = x; if (x > P.x1) P.x1 = x; if (y < P.y0) P.y0 = y; if (y > P.y1) P.y1 = y;
    }
    var bodies = 0;
    parts.forEach(function (P) { P.kind = P.dmax < T ? 'line' : 'body'; if (P.src === 'hole' && P.kind === 'body' && opt.open) P.kind = 'open'; if (P.kind === 'body') bodies++; P.cx = P.sx / P.area / K; P.cy = P.sy / P.area / K; });
    if (!bodies) parts.forEach(function (P) { if (P.src === 'ink') { P.kind = 'body'; bodies++; } });
    if (opt.holesAsLines) parts.forEach(function (P) { if (P.src === 'hole') P.kind = 'line'; });
    for (i = 0; i < S * S; i++) if (pid[i] >= 0 && parts[pid[i]].kind === 'open') pid[i] = -1;
    // rank bodies by area (largest first) so recipes can colour them by rank
    var order = parts.map(function (P, j) { return j; }).filter(function (j) { return parts[j].kind === 'body'; }).sort(function (a, b) { return parts[b].area - parts[a].area; });
    order.forEach(function (j, r) { parts[j].rank = r; });

    // per-body volume: a rounded bevel off each body's own edges, lit from the upper left
    var lam = new Float32Array(S * S), L = [-0.55, -0.7, 0.9], ln = Math.sqrt(L[0] * L[0] + L[1] * L[1] + L[2] * L[2]); L = L.map(function (v) { return v / ln; });
    parts.forEach(function (P, j) {
      if (P.kind !== 'body') return;
      var m = new Uint8Array(S * S), x0 = Math.max(0, P.x0 - 2), x1 = Math.min(S - 1, P.x1 + 2), y0 = Math.max(0, P.y0 - 2), y1 = Math.min(S - 1, P.y1 + 2);
      for (var q = 0; q < S * S; q++) m[q] = pid[q] === j ? 1 : 0;
      var E = edt(m, S, S), R = Math.max(5, Math.min(opt.bevel || 18, P.dmax * 0.95)), Dm = Math.max(R, P.dmax), dome = opt.dome === undefined ? 0.4 : opt.dome, Hh = new Float32Array(S * S);
      for (var yy = y0; yy <= y1; yy++) for (var xx = x0; xx <= x1; xx++) { var q2 = yy * S + xx; if (m[q2]) { var t = Math.min(1, E[q2] / R), u = Math.min(1, E[q2] / Dm); Hh[q2] = R * Math.sqrt(1 - (1 - t) * (1 - t)) + dome * Dm * Math.sqrt(1 - (1 - u) * (1 - u)); } }
      for (yy = y0 + 1; yy < y1; yy++) for (xx = x0 + 1; xx < x1; xx++) {
        var q3 = yy * S + xx; if (!m[q3]) continue;
        var gx = (Hh[q3 + 1] - Hh[q3 - 1]) / 2, gy = (Hh[q3 + S] - Hh[q3 - S]) / 2, nl = Math.sqrt(gx * gx + gy * gy + 1);
        lam[q3] = Math.max(0, (-gx * L[0] - gy * L[1] + L[2]) / nl);
      }
    });

    // down to N x N: the part covering most of each cell (inner lines weigh more so thin seams survive)
    var cell = new Int32Array(N * N).fill(-1), lit = new Float32Array(N * N), cov = new Float32Array(N * N);
    for (var cy = 0; cy < N; cy++) for (var cx = 0; cx < N; cx++) {
      var cnt = {}, ext = 0;
      for (var dy = 0; dy < K; dy++) for (var dx = 0; dx < K; dx++) { var p = (cy * K + dy) * S + cx * K + dx, k2 = pid[p]; if (k2 < 0) ext++; else cnt[k2] = (cnt[k2] || 0) + (parts[k2].kind === 'line' ? (opt.lineW || 1.7) : 1); }
      cov[cy * N + cx] = 1 - ext / (K * K);
      if (ext / (K * K) > (opt.cut || 0.5)) continue;
      var bestK = -1, bv = -1; for (var kk in cnt) if (cnt[kk] > bv) { bv = cnt[kk]; bestK = +kk; }
      cell[cy * N + cx] = bestK;
      var s = 0, c = 0; for (dy = 0; dy < K; dy++) for (dx = 0; dx < K; dx++) { var p2 = (cy * K + dy) * S + cx * K + dx; if (pid[p2] === bestK) { s += lam[p2]; c++; } }
      lit[cy * N + cx] = c ? s / c : 0;
    }
    return { parts: parts, cell: cell, lit: lit, cov: cov, flat: L[2] };
  }

  // ---- paint one item from an analysed icon and a recipe ----
  // recipe: { mats: [ramp, ...] by body rank, line: 'dark'|ramp, outline: '#120a14', shiny: {rank: true} | true, selout: bool }
  function render(A, rec, ctx, ox, oy) {
    var cell = A.cell, parts = A.parts, out = new Array(N * N), tone = new Int8Array(N * N).fill(-1), i, x, y;
    function matOf(k) { var P = parts[k], r = P.rank === undefined ? 0 : P.rank, m = rec.mats; return (rec.byRank && rec.byRank[r]) || m[Math.min(r, m.length - 1)]; }
    var th = rec.th || [-0.42, -0.1, 0.1, 0.3];
    for (i = 0; i < N * N; i++) {
      var k = cell[i]; if (k < 0 || parts[k].kind !== 'body') continue;
      var d = A.lit[i] - A.flat, t = d < th[0] ? 0 : d < th[1] ? 1 : d < th[2] ? 2 : d < th[3] ? 3 : 4;
      if (t === 4 && !(rec.shiny === true || (rec.shiny && rec.shiny[parts[k].rank]))) t = 3;
      tone[i] = t;
    }
    // speckle cleanup: a lone light or dark pixel inside a body takes the base tone
    for (y = 1; y < N - 1; y++) for (x = 1; x < N - 1; x++) {
      i = y * N + x; var t2 = tone[i]; if (t2 < 0 || t2 === 2) continue;
      var same = 0, inb = 0; [i - 1, i + 1, i - N, i + N].forEach(function (j) { if (cell[j] === cell[i]) { inb++; if (Math.abs(tone[j] - t2) <= 0) same++; } });
      if (inb === 4 && !same) tone[i] = 2;
    }
    // specular: the brightest pixel of each shiny body
    parts.forEach(function (P, k) {
      if (P.kind !== 'body' || !(rec.shiny === true || (rec.shiny && rec.shiny[P.rank]))) return;
      var bi = -1, bv = -1; for (var j = 0; j < N * N; j++) if (cell[j] === k && A.lit[j] > bv) { bv = A.lit[j]; bi = j; }
      if (bi >= 0 && P.area > 6 * K * K) tone[bi] = 4;
    });
    for (i = 0; i < N * N; i++) { var k3 = cell[i]; if (k3 >= 0 && parts[k3].kind === 'body') out[i] = matOf(k3)[tone[i]]; }
    // inner lines take the darkest tone of the body they cut through
    for (i = 0; i < N * N; i++) {
      var k4 = cell[i]; if (k4 < 0 || parts[k4].kind !== 'line') continue;
      x = i % N; y = (i - x) / N; var votes = {}, bk = -1, bvv = 0;
      for (var yy = -1; yy <= 1; yy++) for (var xx = -1; xx <= 1; xx++) { var X = x + xx, Y = y + yy; if (X < 0 || Y < 0 || X >= N || Y >= N) continue; var kk = cell[Y * N + X]; if (kk >= 0 && parts[kk].kind === 'body') { votes[kk] = (votes[kk] || 0) + 1; if (votes[kk] > bvv) { bvv = votes[kk]; bk = kk; } } }
      out[i] = bk >= 0 ? (rec.lineTone === 1 ? matOf(bk)[1] : matOf(bk)[0]) : (rec.mats[0][rec.lineTone === 1 ? 1 : 0]);
    }
    // outline: lines on the rim become the outline; a 1 px ring goes around everything else
    var sil = new Uint8Array(N * N); for (i = 0; i < N * N; i++) sil[i] = cell[i] >= 0 ? 1 : 0;
    var inner = new Uint8Array(N * N);
    for (i = 0; i < N * N; i++) { if (!sil[i]) continue; x = i % N; y = (i - x) / N; var rim = x === 0 || y === 0 || x === N - 1 || y === N - 1 || !sil[i - 1] || !sil[i + 1] || !sil[i - N] || !sil[i + N]; inner[i] = rim && parts[cell[i]].kind === 'line' ? 0 : 1; }
    var oc = rec.outline || '#120a14';
    for (i = 0; i < N * N; i++) {
      if (inner[i]) continue; x = i % N; y = (i - x) / N;
      var nb = [x > 0 ? i - 1 : -1, x < N - 1 ? i + 1 : -1, y > 0 ? i - N : -1, y < N - 1 ? i + N : -1].filter(function (j) { return j >= 0 && inner[j]; });
      if (!nb.length) { if (sil[i]) out[i] = oc; continue; } // a rim line pixel cut off from any body keeps the outline colour
      var c2 = oc;
      if (rec.selout) { var lb = nb.filter(function (j) { return j === i + 1 || j === i + N; }); if (lb.length && tone[lb[0]] >= 3) c2 = matOf(cell[lb[0]])[0]; }
      out[i] = c2;
    }
    if (rec.pattern) pattern(rec, out, tone, cell, parts, matOf);
    if (rec.sparkle) { var sp = [[21, 1, rec.sparkle], [21, 3, rec.sparkle], [20, 2, rec.sparkle], [22, 2, rec.sparkle], [21, 2, '#f4f7fa'], [21, 0, '#120a14'], [21, 4, '#120a14'], [19, 2, '#120a14'], [23, 2, '#120a14']];
      sp.forEach(function (q) { var j = q[1] * N + q[0]; if (q[2] !== '#120a14' || !out[j]) out[j] = q[2]; }); }
    for (i = 0; i < N * N; i++) if (out[i]) { ctx.fillStyle = out[i]; ctx.fillRect(ox + i % N, oy + Math.floor(i / N), 1, 1); }
    return out;
  }
  // surface marks on the largest body: tiger stripes, leopard spots, flecks of ore or speckle on stone
  function pattern(rec, out, tone, cell, parts, matOf) {
    for (var i = 0; i < N * N; i++) {
      var k = cell[i]; if (k < 0 || parts[k].kind !== 'body' || parts[k].rank !== 0 || tone[i] < 1) continue;
      var x = i % N, y = (i - x) / N, h = ((x * 73856093) ^ (y * 19349663)) >>> 0, m = matOf(k);
      if (rec.pattern === 'stripes' && (x + y * 2) % 6 === 0) out[i] = m[0];
      else if (rec.pattern === 'spots' && h % 7 === 0 && (x + y) % 2 === 0) out[i] = m[0];
      else if (rec.pattern === 'flecks' && h % 6 === 0) out[i] = rec.fleck || m[4];
      else if (rec.pattern === 'speckle' && h % 9 === 0) out[i] = m[Math.max(0, tone[i] - 1)];
    }
  }
  var bx = null, sx = null;
  function pen(n) { var c = document.createElement('canvas'); c.width = c.height = n; return c.getContext('2d', { willReadFrequently: true }); }
  function raster(d, fit) { // the paths of one 512 px icon: fit its box into the middle fit/24 (22) of the cell, 8x supersampled
    bx = bx || pen(512); sx = sx || pen(S); bx.clearRect(0, 0, 512, 512); bx.fillStyle = '#fff'; d.forEach(function (q) { bx.fill(new Path2D(q)); });
    var P = bx.getImageData(0, 0, 512, 512).data, x0 = 512, y0 = 512, x1 = -1, y1 = -1, i, y;
    for (y = 0; y < 512; y++) for (i = 0; i < 512; i++) if (P[(y * 512 + i) * 4 + 3] > 127) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    var bw = x1 - x0 + 1, bh = y1 - y0 + 1, s = S * (fit || 22) / 24 / Math.max(bw, bh);
    sx.setTransform(1, 0, 0, 1, 0, 0); sx.clearRect(0, 0, S, S); sx.setTransform(s, 0, 0, s, (S - bw * s) / 2 - x0 * s, (S - bh * s) / 2 - y0 * s); sx.fillStyle = '#fff'; d.forEach(function (q) { sx.fill(new Path2D(q)); });
    var D = sx.getImageData(0, 0, S, S).data, a = new Uint8Array(S * S); for (i = 0; i < S * S; i++) a[i] = D[i * 4 + 3]; return a;
  }
  return { N: N, K: K, S: S, PAL: PAL, rampFrom: rampFrom, analyze: analyze, render: render, raster: raster, edt: edt, label: label };
})();
if (typeof module !== 'undefined') module.exports = ICONSHADE;
