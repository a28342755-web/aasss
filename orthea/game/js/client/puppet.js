// The monsters' pictures as paper puppets: every picture is cut at its joints into layers, each layer hangs on a chain of bones, and a pose
// bends the layers and puts them together again pixel by pixel at the size asked for. The pictures themselves are in client/bestiary.js,
// how each kind moves is in client/antics.js. All of it runs in the bake worker, on plain arrays.
O.puppet = O.part('O.puppet=', function () {
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function ease(a, b, v) { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); }
  function mid(p, q, t) { return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; }
  function dist(p, q) { var x = p[0] - q[0], y = p[1] - q[1]; return Math.sqrt(x * x + y * y); }

  // ---------------- a picture taken apart ----------------
  // what lies in front of what, from back to front
  var DEEP = { v: 5, s: 26, t: 15, e: 48, f: 25, k: 40, n: 30, B: 30, h: 45, j: 44, a: 50, b: 50, c: 10, d: 10, w: 48, q: 28, l: 47, A: 60, X: 58, D: 55, Y: 57, z: 62 }, BODY = 30;
  // those bend all along; the others have joints
  var SOFT = { t: 1, s: 1, e: 1, f: 1, n: 1 };
  var UPRIGHT = { biped: 1, treant: 1, goyle: 0, ghost: 1, robe: 1, statue: 1, naga: 1, mud: 1, angel: 1, fairy: 1, scare: 1, bird: 1, bat: 1, crow: 1, hatch: 1, waddle: 1, shroom: 1 };
  function resample(P, r) { // a bent line as short pieces of one length, corners rounded
    var c = [], i, k, t, n = P.length, L = [0], N, out = [], q = [];
    for (i = 0; i < n - 1; i++) for (k = 0; k < 8; k++) {
      t = k / 8; var a = P[Math.max(0, i - 1)], b = P[i], d = P[i + 1], e = P[Math.min(n - 1, i + 2)], v = [0, 1].map(function (x) { return 0.5 * (2 * b[x] + (d[x] - a[x]) * t + (2 * a[x] - 5 * b[x] + 4 * d[x] - e[x]) * t * t + (3 * b[x] - a[x] - 3 * d[x] + e[x]) * t * t * t); }); v[2] = r[i] + (r[i + 1] - r[i]) * t; c.push(v);
    }
    c.push([P[n - 1][0], P[n - 1][1], r[n - 1]]); for (i = 1; i < c.length; i++) L[i] = L[i - 1] + dist(c[i], c[i - 1]);
    N = clamp(Math.round(L[L.length - 1] / 3.6), 2, 11); k = 0;
    for (i = 0; i <= N; i++) { t = L[L.length - 1] * i / N; while (k < c.length - 2 && L[k + 1] < t) k++; var u = (t - L[k]) / (L[k + 1] - L[k] || 1); out.push(mid(c[k], c[k + 1], u)); q.push(c[k][2] + (c[k + 1][2] - c[k][2]) * u); }
    return { J: out, r: q };
  }
  function build(D) {
    var w = D.w + 2, h = D.h + 2, W = w * 4, H = h * 4, n = D.parts.length, R = { name: D.name, i: D.i, plan: D.plan, w: w, h: h, H: D.h, W: W, pal: D.pal, floor: h - 1, parts: [], bits: [], by: {} };
    var M = new Uint8Array(W * H), L = new Uint8Array(w * h), Q = new Uint8Array(W * H), x, y, i, j, k, p, q, c;
    // the pictures look to the left, the game wants them to look to the right
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) M[y * W + x] = D.M[y * W + W - 1 - x];
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) L[y * w + x] = D.L[y * w + w - 1 - x];
    function pt(p) { return [w - 1 - p[0], p[1] + 1]; }
    // ---- chains ----
    var trunk = 1; D.parts.forEach(function (d, k) { if (d[0] === 'n' && trunk === 1) trunk = k + 2; });
    function deep(J, r) { // of a limb on the far side often only the end is in sight: it goes on towards the body, by no more than its own length
      var best = 1e9, c, l = 0, i, e; for (p = 0; p < w * h; p++) if (L[p] === trunk && (e = dist([p % w + 0.5, Math.floor(p / w) + 0.5], J[0])) < best) { best = e; c = [p % w + 0.5, Math.floor(p / w) + 0.5]; }
      if (best < 6 || !c) return; for (i = 1; i < J.length; i++) l += dist(J[i], J[i - 1]); J.unshift(mid(J[0], c, Math.min(best - 2, l * 0.8) / best)); r.unshift(r[0]);
    }
    function crook(J, id) { // the joint of an arm that is drawn folded up lies near the crook of it, or that would tear open as the arm is stretched
      var a = dist(J[0], J[1]) || 1, b = dist(J[2], J[1]) || 1, x = (J[0][0] - J[1][0]) / a + (J[2][0] - J[1][0]) / b, y = (J[0][1] - J[1][1]) / a + (J[2][1] - J[1][1]) / b, l = Math.sqrt(x * x + y * y), s = 0; if (l < 1.09) return; // open by more than 114 degrees
      while (s < 12 && L[Math.floor(J[1][1] + y / l * s) * w + Math.floor(J[1][0] + x / l * s)] === id) s += 0.5;
      s = clamp(s - 3, 0, Math.min(3.5, Math.abs((J[2][0] - J[0][0]) * (J[1][1] - J[0][1]) - (J[2][1] - J[0][1]) * (J[1][0] - J[0][0])) / (dist(J[0], J[2]) || 1) * 0.5)); J[1] = [J[1][0] + x / l * s, J[1][1] + y / l * s];
    }
    function knee(J) { // the knee of a leg drawn straight sits half way down to the ankle, or its short shin would have to fold right back
      var k = J.length - 2, a = dist(J[0], J[1]), b, t; if (k < 2 || (b = dist(J[1], J[k])) > a * 0.62) return;
      t = ((J[1][0] - J[0][0]) * (J[k][0] - J[1][0]) + (J[1][1] - J[0][1]) * (J[k][1] - J[1][1])) / a / b; if (t > 0.86) J[1] = mid(J[1], J[0], (a - b) / 2 / a); // bent by no more than 30 degrees
    }
    D.parts.forEach(function (d, k) {
      var J = d[3].map(pt), r = d[4].slice(), m = J.length - 1, e = m > 0 ? dist(J[m], J[m - 1]) : 0, top = d[0] === 'n' && D.parts.filter(function (q) { return q[0] === 'h'; })[0];
      if (top && dist(top = pt(top[3][0]), J[m]) > 3) { J.push(top); r.push(r[m]); } // the spine goes on to where the head sits
      if ('abcd'.indexOf(d[0]) >= 0 && D.plan !== 'swim' && (m === 1 && e > 2.6 || m === 2 && e > 3.5)) { e = clamp(e * 0.3, 2, 3.1) / e; J.splice(m, 0, mid(J[m], J[m - 1], e)); r.splice(m, 0, r[m] + (r[m - 1] - r[m]) * e); } // an ankle, so that the sole stays flat on the ground
      if ('abcde'.indexOf(d[0]) >= 0 && !d[2]) deep(J, r); if ((d[0] === 'A' || d[0] === 'D') && m === 2) crook(J, k + 2); if ('abcd'.indexOf(d[0]) >= 0) knee(J);
      var s = SOFT[d[0]] && J.length > 1 ? resample(J, r) : null, a = { k: d[0], n: k + 1, fl: d[1], par: d[2], J: s ? s.J : J, r: s ? s.r : r, soft: !!s, z: DEEP[d[0]] || 40 };
      if (a.J.length < 2) a.J.push([a.J[0][0], a.J[0][1] - 2]);
      R.parts.push(a); (R.by[a.k] = R.by[a.k] || []).push(a);
    });
    var B = R.by, up = UPRIGHT[D.plan], T = { k: 'T', n: 0, soft: true, r: [5, 5, 5], z: BODY };
    if (up && (B.A || B.D)) { (B.h || []).forEach(function (a) { a.z = 61; }); (B.j || []).forEach(function (a) { a.z = 60.6; }); } // an arm or a blade that swings past goes behind the head, not over the face
    function root(l) { return B[l] && B[l][0].J[0]; }
    function mean(a, b) { return a && b ? mid(a, b, 0.5) : a || b; }
    var x0 = w, x1 = 0, y0 = h, y1 = 0; for (y = 0; y < h; y++) for (x = 0; x < w; x++) if (L[y * w + x] && L[y * w + x] < n + 2) { x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); }
    R.box = [x0, y0, x1, y1];
    if (B.B) T.J = [B.B[0].J[0], mid(B.B[0].J[0], B.B[0].J[1], 0.4), B.B[0].J[1]];
    else if (B.n) { T = B.n[0]; T.trunk = true; }
    else {
      var fr = mean(root('a'), root('c')), re = mean(root('b'), root('d')) || (B.t && B.a && !up ? root('t') : null);
      if (fr && re && !up) { T.J = [re, mid(re, fr, 0.5), fr].map(function (p) { return [p[0], p[1] - 3]; }); T.across = true; }
      else if (up && B.h && fr) T.J = [[fr[0], fr[1] - 1], mid(fr, root('h'), 0.5), root('h')];
      else { c = (x0 + x1) / 2; T.J = [[c, y1], [c, y1 * 0.5 + y0 * 0.5], [c, y0 + 1]]; T.blob = true; }
    }
    R.T = T; R.cx = /fish|squid|octo|jelly|crab|spider|bot|crawl|butterfly|bat|swim|cloud|core|crystal|drift/.test(D.plan) ? (x0 + x1) / 2 : /worm|serp|sky|coil|plant|vine/.test(D.plan) ? (x0 + x1) * 0.35 + T.J[0][0] * 0.3 : B.a || B.b || B.c ? mean(mean(root('a'), root('c')), mean(root('b'), root('d')))[0] : T.J[0][0]; // the body's own middle: what stands on the spot where the monster is
    if (T.trunk) T.still = { k: 'G', n: 0, z: BODY - 1, J: [[R.cx, h], [R.cx, h - 2]], r: [5, 5], m: 1, len: [2], dir: [[0, -1]], sum: 2, host: null };
    R.parts.forEach(function (a) {
      var up1 = a.fl.indexOf('+') >= 0, dn = a.fl.indexOf('-') >= 0, l = a.k, host = null, best = 1e9;
      function near(set) { (set || []).forEach(function (b) { if (b !== a) for (var i = 0; i < b.J.length; i++) { var d = dist(b.J[i], a.J[0]); if (d < best) { best = d; host = b; } } }); }
      if (a.trunk) { a.host = null; return; }
      if (a.par) near(B[a.par]); else if (l === 'j') near(B.h); else if (l === 'X' && B.A && (!B.X || B.X[0] === a || D.plan !== 'ghost')) near(B.A); else if (l === 'Y' && B.D) near(B.D);
      if (l === 'X' && B.X.length > 1 && a !== B.X[0]) { host = B.X[0]; }
      a.host = host || (l === 't' && D.plan === 'coil' && T.still) || T; if (l === 'X' || l === 'Y') { best = 1e9; i = a.J[a.J.length - 1]; a.grip = a.host.k === 'A' || a.host.k === 'D' ? a.host.J[a.host.J.length - 1] : a.host.k === 'X' ? a.J[0] : mid(a.J[0], i, 0.5); a.plumb = a.fl.indexOf('|') >= 0 || i[1] > a.J[0][1] && Math.abs(i[0] - a.J[0][0]) < (i[1] - a.J[0][1]) * 0.2; } // plumb: a shield, a lantern, a purse, or marked | in the map: a candle
      // two-legged ones have both legs behind the body, those that go on all fours the far pair only
      if (up || D.plan === 'treant') { if (l === 'a') a.z = 20; if (l === 'c') a.z = 18; }
      if (host && l !== 'j' && l !== 'X' && l !== 'Y') a.z = host.z + 1;
      if (dn) a.z = Math.min(a.z, l === 'v' ? 5 : l === 'w' ? 6 : 12); if (up1) a.z = 70;
      if (l === 'X' && dn) a.z = 8; if (l === 'a') a.z += 0.5; // over what is level with it
    });
    if (T.trunk) T.z = BODY;
    var twin = null; if (B.w && !B.v && (D.plan === 'crow' || D.plan === 'bird')) { twin = Object.create(B.w[0]); twin.k = 'v'; twin.n = n + 1 + D.bits.length; twin.z = 5; twin.twin = B.w[0]; twin.dim = true; twin.fl = '-'; R.parts.push(twin); B.v = [twin]; }
    // bones to walk through, parents first
    R.line = []; (function add(b) { R.line.push(b); R.parts.forEach(function (a) { if (a.host === b) add(a); }); })(T);
    if (T.still) { R.line.push(T.still); R.parts.forEach(function (a) { if (a.host === T.still) R.line.push(a); }); }
    if (!T.trunk) R.parts = [T].concat(R.parts); else R.parts = [T].concat(R.parts.filter(function (a) { return a !== T; }));
    D.bits.forEach(function (b, j) { var c = pt(b[0]), a = { k: '*', n: n + 1 + j, J: [c, [c[0], c[1] - 2]], r: [2, 2], z: 3, size: b[1], host: null, bit: j }; R.bits.push(a); R.parts.push(a); });
    R.line.concat(R.bits).forEach(function (a) { a.m = a.J.length - 1; a.len = []; a.dir = []; for (var i = 0; i < a.m; i++) { var d = dist(a.J[i], a.J[i + 1]) || 1; a.len.push(d); a.dir.push([(a.J[i + 1][0] - a.J[i][0]) / d, (a.J[i + 1][1] - a.J[i][1]) / d]); } a.sum = a.len.reduce(function (s, v) { return s + v; }, 0); });
    // ---- which part each point of the large picture belongs to: the small map, its steps smoothed ----
    var lay = []; R.parts.forEach(function (a) { lay[a.n] = a; }); if (T.trunk) { lay[0] = T.still; R.parts.push(T.still); }
    var W4 = [0.125, 0.375, 0.625, 0.875];
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) if (M[(p = y * W + x)]) {
      var fx = ((x + 2) & 3), fy = ((y + 2) & 3), gx = ((x + 2) >> 2) - 1, gy = ((y + 2) >> 2) - 1, s = [0, 0, 0, 0], l4 = [], bw = -1, bl = 0;
      for (j = 0; j < 4; j++) { var ux = gx + (j & 1), uy = gy + (j >> 1); l4[j] = ux >= 0 && uy >= 0 && ux < w && uy < h ? L[uy * w + ux] : 0; s[j] = (j & 1 ? W4[fx] : 1 - W4[fx]) * (j >> 1 ? W4[fy] : 1 - W4[fy]); }
      for (j = 0; j < 4; j++) if (l4[j]) { var sum = 0; for (k = 0; k < 4; k++) if (l4[k] === l4[j]) sum += s[k]; if (sum > bw) { bw = sum; bl = l4[j]; } }
      if (!bl) for (k = 1; k < 4 && !bl; k++) for (uy = (y >> 2) - k; uy <= (y >> 2) + k && !bl; uy++) for (ux = (x >> 2) - k; ux <= (x >> 2) + k; ux++) if (ux >= 0 && uy >= 0 && ux < w && uy < h && L[uy * w + ux]) { bl = L[uy * w + ux]; break; }
      Q[p] = bl;
    }
    var lum = [0].concat(D.pal.map(function (c) { return c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11; })), edge = [], thr, dark = [], N4 = [1, -1, W, -W];
    for (p = W; p < W * H - W; p++) if (M[p] && (!M[p - 1] || !M[p + 1] || !M[p - W] || !M[p + W])) edge.push(lum[M[p]]);
    edge.sort(function (a, b) { return a - b; }); thr = Math.min(70, edge[Math.floor(edge.length * 0.6)] * 1.2 + 4); for (c = 1; c < lum.length; c++) dark[c] = lum[c] <= thr;
    var gaps = []; function apart(a, b) { var v = gaps[a << 8 | b]; if (v === undefined) { var f = D.pal[a - 1], g = D.pal[b - 1]; v = gaps[a << 8 | b] = Math.abs(f[0] - g[0]) + Math.abs(f[1] - g[1]) + Math.abs(f[2] - g[2]); } return v; } // between two colours
    snap(Q, M, W, H, n + 1, dark, apart);
    // what is held turns about the spot where the hand closes on it: the middle of the cells in which both meet, or the nearest of its own
    R.parts.forEach(function (a) {
      if (!a.grip || (a.host.k !== 'A' && a.host.k !== 'D')) return; var tip = a.host.J[a.host.m], best = 1e9, b = a.grip, sx = 0, sy = 0, m = 0;
      for (y = 1; y < h - 1; y++) for (x = 1; x < w - 1; x++) if (L[y * w + x] === a.n + 1) { var d = dist([x + 0.5, y + 0.5], tip); if (d < best) { best = d; b = [x + 0.5, y + 0.5]; } if (d < a.host.r[a.host.m] + 4) for (k = 0; k < 9; k++) if (L[(y + (k % 3) - 1) * w + x + Math.floor(k / 3) - 1] === a.host.n + 1) { sx += x + 0.5; sy += y + 0.5; m++; break; } }
      a.grip = m ? [sx / m, sy / m] : b;
    });
    // ---- layers ----
    var steal = new Uint8Array(W * H), depth = new Uint8Array(W * H), que = [], head = 0;
    function lift(q) { return lay[Q[q] - 1] ? lay[Q[q] - 1].z * 100 + Q[q] : -1; }
    // the dark line between two parts goes with the one in front, so that no ghost of it stays behind when that one moves
    for (p = W; p < W * H - W; p++) if (Q[p] && dark[M[p]] && Q[p] <= n + 1) for (i = 0; i < 4; i++) { q = p + N4[i]; if (Q[q] && Q[q] !== Q[p] && Q[q] <= n + 1 && lift(q) > lift(p) && (!steal[p] || lay[steal[p] - 1].z < lay[Q[q] - 1].z)) { steal[p] = Q[q]; } }
    for (p = 0; p < W * H; p++) if (steal[p]) { depth[p] = 1; que.push(p); }
    while (head < que.length) { p = que[head++]; if (depth[p] < 5) for (i = 0; i < 4; i++) { q = p + N4[i]; if (Q[q] === Q[p] && dark[M[q]] && !steal[q]) { steal[q] = steal[p]; depth[q] = depth[p] + 1; que.push(q); } } }
    var disc = []; for (y = -5; y <= 5; y++) for (x = -5; x <= 5; x++) if (x * x + y * y <= 27) disc.push([x, y]);
    R.layers = R.parts.slice().sort(function (a, b) { return a.z - b.z || a.n - b.n; });
    var isle = new Uint16Array(w * h), most = {}; // how large the piece is to which a cell belongs, and the largest of its part
    for (y = 0; y < w * h; y++) if (L[y] && !isle[y]) { var pile = [y], g, e; isle[y] = 1; for (x = 0; x < pile.length; x++) for (g = pile[x], k = 0; k < 9; k++) { e = g + k % 3 - 1 + (Math.floor(k / 3) - 1) * w; if (e >= 0 && e < w * h && Math.abs(e % w - g % w) < 2 && L[e] === L[y] && !isle[e]) { isle[e] = 1; pile.push(e); } } pile.forEach(function (g) { isle[g] = pile.length; }); most[L[y]] = Math.max(most[L[y]] || 0, pile.length); }
    R.layers.forEach(function (a) {
      if (a.twin) return; var id = a.n + 1, own = new Uint8Array(w * h), wide = new Uint8Array(w * h), reach = new Uint8Array(w * h), i, x, y, p, q, bit = a.k === '*';
      for (y = 0; y < h; y++) for (x = 0; x < w; x++) if (L[y * w + x] === id) own[y * w + x] = 1;
      if (!bit) {
        // where it goes on under what lies over it: the gaps between its own pieces, and round the joints
        for (y = 0; y < h; y++) for (x = 0; x < w; x++) if (own[y * w + x]) disc.forEach(function (d) { var X = x + d[0], Y = y + d[1]; if (X >= 0 && Y >= 0 && X < w && Y < h) wide[Y * w + X] = 1; });
        for (y = 0; y < h; y++) for (x = 0; x < w; x++) { p = y * w + x; q = L[p]; if (!q || own[p] || q > n + 1 || lay[q - 1].z * 100 + q <= a.z * 100 + id) continue; var ok = wide[p]; for (i = 0; i < disc.length && ok; i++) { var X = x + disc[i][0], Y = y + disc[i][1]; if (X >= 0 && Y >= 0 && X < w && Y < h && !wide[Y * w + X]) ok = 0; } if (ok) reach[p] = 1; }
        // a limb is whole under what covers it, and the body goes on to the joint of all that hangs on it; a far wing drawn away from the body comes down to it by itself, behind all, or the body would stand up like a post when the head and the near wing move off
        var afar = function (b) { return /[wv]/.test(b.k) && b.host && b.z < b.host.z && dist(b.J[0], nearest(b.J[0], b.host.n + 1)) > 3; };
        // what is held turns about the hand, so it goes on under it only from the grip toward what shows of it: on the other side it would come out of the fist as a stump
        var held = a.grip && a.host && /[AD]/.test(a.host.k), toward = function (c) { for (var o = 0; o < own.length; o++) if (own[o]) { var ux = o % w + 0.5 - a.grip[0], uy = Math.floor(o / w) + 0.5 - a.grip[1], f = clamp(((c[0] - a.grip[0]) * ux + (c[1] - a.grip[1]) * uy) / (ux * ux + uy * uy || 1), 0, 1); if (dist(c, [a.grip[0] + ux * f, a.grip[1] + uy * f]) < 1.2) return true; } return false; };
        var cap = function (p, q, r0, r1) {
          var dx = q[0] - p[0], dy = q[1] - p[1], l2 = dx * dx + dy * dy || 1, r = Math.max(r0, r1);
          for (y = Math.max(0, Math.floor(Math.min(p[1], q[1]) - r)); y < Math.min(h, Math.max(p[1], q[1]) + r); y++) for (x = Math.max(0, Math.floor(Math.min(p[0], q[0]) - r)); x < Math.min(w, Math.max(p[0], q[0]) + r); x++) {
            var g = y * w + x, c = L[g], t = clamp(((x + 0.5 - p[0]) * dx + (y + 0.5 - p[1]) * dy) / l2, 0, 1);
            if (c && !own[g] && c <= n + 1 && lay[c - 1].z * 100 + c > a.z * 100 + id && dist([x + 0.5, y + 0.5], [p[0] + dx * t, p[1] + dy * t]) <= r0 + (r1 - r0) * t && (!held || toward([x + 0.5, y + 0.5]))) reach[g] = 1;
          }
        };
        var nearest = function (c, l) { var best = 1e9, b = c, x, y; for (y = 0; y < h; y++) for (x = 0; x < w; x++) if (L[y * w + x] === (l || id) && isle[y * w + x] * 4 >= most[l || id]) { /* not a spike on the back that stands alone */ var d = dist([x + 0.5, y + 0.5], c); if (d < best) { best = d; b = [x + 0.5, y + 0.5]; } } return b; };
        if (a !== T) for (i = 0; i < a.m; i++) cap(a.J[i], a.J[i + 1], clamp(a.r[i], 1.2, 6) + 0.5, clamp(a.r[i + 1], 1.2, 6) + 0.5);
        R.parts.forEach(function (b) { if (b.host === a && !b.twin && b.k !== '*' && !afar(b)) { var r = /[wv]/.test(b.k) ? 3 : (b.grip && a !== T ? Math.min(clamp(b.r[0], 2.5, 5), a.r[a.m]) : clamp(b.r[0], 2.5, 5)) + 0.5; cap(b.J[0], nearest(b.J[0]), r, r); } });
        if (a.host) cap(a.J[0], a.J[0], clamp(a.r[0], 2.5, 6) + 1, 0); if (a === T && D.plan === 'crow') cap(T.J[0], T.J[2], 8, 8); // the breast under a folded wing
        if (/[wv]/.test(a.k)) for (y = 0; y < h; y++) for (x = 0; x < w; x++) if (reach[y * w + x]) { // a wing is narrow at its joint: what is painted there beyond that would stand up over the shoulder when it beats down
          var ex = a.dir[0][0], ey = a.dir[0][1], at = clamp((x + 0.5 - a.J[0][0]) * ex + (y + 0.5 - a.J[0][1]) * ey, 0, a.len[0]); if (at < a.len[0] * 0.6 && dist([x + 0.5, y + 0.5], [a.J[0][0] + ex * at, a.J[0][1] + ey * at]) > 2.2 + at / a.len[0] * 3) reach[y * w + x] = 0;
        }
        if (afar(a)) cap(a.J[0], nearest(a.J[0], a.host.n + 1), 2.5, 3.5);
        if (/[wv]/.test(a.k)) for (x = own.slice(), y = 0; y < reach.length; y++) if (reach[y] && !x[y]) { // and what hangs on it by a thread, the ground behind an ear, would fly along as a loose leaf
          var pile = [y], met = 0; x[y] = 1; for (p = 0; p < pile.length; p++) for (i = 0; i < 4; i++) { q = pile[p] + [1, -1, w, -w][i]; if (own[q]) met++; else if (reach[q] && !x[q]) { x[q] = 1; pile.push(q); } }
          if (met * met < pile.length && !pile.some(function (g) { return dist([g % w + 0.5, Math.floor(g / w) + 0.5], a.J[0]) < 3; })) pile.forEach(function (g) { reach[g] = 0; }); // but what is round the shoulder stays
        }
      }
      var X0 = w, Y0 = h, X1 = 0, Y1 = 0; for (y = 0; y < h; y++) for (x = 0; x < w; x++) if (own[y * w + x] || reach[y * w + x]) { X0 = Math.min(X0, x); X1 = Math.max(X1, x + 1); Y0 = Math.min(Y0, y); Y1 = Math.max(Y1, y + 1); }
      for (p = 0; p < W * H; p++) if (steal[p] === id || Q[p] === id) { x = p % W >> 2; y = p / W >> 2; X0 = Math.min(X0, x); X1 = Math.max(X1, x + 1); Y0 = Math.min(Y0, y); Y1 = Math.max(Y1, y + 1); }
      if (X1 <= X0) { a.none = true; return; }
      X0 = Math.max(0, X0 - 2); Y0 = Math.max(0, Y0 - 2); X1 = Math.min(w, X1 + 2); Y1 = Math.min(h, Y1 + 2);
      var tw = (X1 - X0) * 4, th = (Y1 - Y0) * 4, S = new Uint8Array(tw * th), src = new Int32Array(tw * th).fill(-1), qu = [], hd = 0, room = new Uint8Array(tw * th);
      for (y = 0; y < th; y++) for (x = 0; x < tw; x++) {
        p = (y + Y0 * 4) * W + x + X0 * 4; q = y * tw + x; if (!M[p]) continue;
        if (steal[p] === id) { S[q] = M[p]; src[q] = -2; }
        else if (Q[p] === id) { if (!steal[p]) { S[q] = M[p]; src[q] = p; } else room[q] = 1; }
        else { i = ((y >> 2) + Y0) * w + (x >> 2) + X0; if ((reach[i] || own[i]) && lift(p) > a.z * 100 + id) room[q] = 1; }
      }
      // the hidden ground takes its colours from what is next to it, as in a mirror, but not its outline
      for (q = 0; q < S.length; q++) if (src[q] >= 0) { x = q % tw; if ((x && room[q - 1]) || (x < tw - 1 && room[q + 1]) || (q >= tw && room[q - tw]) || (q < S.length - tw && room[q + tw])) qu.push(q); }
      while (hd < qu.length) { p = qu[hd++]; x = p % tw; for (i = 0; i < 8; i++) { var dx = [1, -1, 0, 0, 1, 1, -1, -1][i], dy = [0, 0, 1, -1, 1, -1, 1, -1][i]; q = p + dx + dy * tw; if (x + dx < 0 || x + dx >= tw || q < 0 || q >= S.length || !room[q] || src[q] !== -1) continue; src[q] = src[p]; qu.push(q); } }
      var slim = a !== T && !/[hwvBqkjzG]/.test(a.k) && extend(a, S, src, room, tw, X0, Y0, W); // limbs, tails, things held: the piece that shows goes on along the bone
      // a colour that is rare in the part, or one of the few dark ones in a bright part, is a mark on it, not its ground
      var many = [], odd = [], sum = 0, mean = 0, deep = 0, main; for (q = 0; q < S.length; q++) if (S[q] && !room[q] && !dark[S[q]]) { many[S[q]] = (many[S[q]] || 0) + 1; sum++; mean += lum[S[q]]; }
      many.forEach(function (n, c) { if (lum[c] * sum < mean * 0.45) deep += n; }); many.forEach(function (n, c) { var near = 0; many.forEach(function (m, d) { if (apart(c, d) < 90) near += m; }); if (near < sum * 0.07 || deep < sum * 0.25 && lum[c] * sum < mean * 0.45) odd[c] = 1; }); main = many.indexOf(Math.max.apply(0, many.filter(Number)));
      function mine(X, Y) { if (X < 0 || Y < 0 || X >= W || Y >= H) return 0; var g = Y * W + X; return Q[g] === id && !steal[g] && !odd[M[g]] ? M[g] : 0; }
      for (q = 0; q < S.length; q++) if (room[q] && src[q] >= 0 && !(slim && slim[q])) {
        x = q % tw + X0 * 4; y = Math.floor(q / tw) + Y0 * 4; var sx = src[q] % W, sy = Math.floor(src[q] / W), ddx = sx - x, ddy = sy - y, dl = Math.sqrt(ddx * ddx + ddy * ddy) || 1, col = 0; ddx /= dl; ddy /= dl;
        for (i = 0; i < 9 && !col; i++) { c = mine(Math.round(sx + ddx * (Math.min(dl, 14) + i)), Math.round(sy + ddy * (Math.min(dl, 14) + i))); if (c && !dark[c]) col = c; }
        for (i = 0; i < 12 && !col; i++) { c = mine(Math.round(sx + ddx * i), Math.round(sy + ddy * i)); if (c && !dark[c]) col = c; }
        S[q] = col || (main > 0 ? main : M[src[q]]);
      }
      // in patches, not in specks: each spot takes the colour that is nearest to all of those round it
      for (k = 0; k < 2; k++) { var U = S.slice(); for (q = 0; q < S.length; q++) if (room[q] && src[q] >= 0 && !(slim && slim[q])) {
        var some = [], least = 1e9; x = q % tw; y = Math.floor(q / tw); for (i = 0; i < 25; i++) { dx = x + i % 5 - 2; dy = y + Math.floor(i / 5) - 2; if (dx >= 0 && dy >= 0 && dx < tw && dy < th && (c = S[dy * tw + dx]) && !dark[c]) some.push(c); }
        for (i = 0; i < some.length; i++) if (some.indexOf(some[i]) === i) { for (c = 0, j = 0; j < some.length; j++) c += apart(some[i], some[j]); if (c < least) { least = c; U[q] = some[i]; } }
      } S = U; }
      // and an outline of its own where it ends, if the part has one
      var rim = [], all = 0, ink = 0; for (q = 0; q < S.length; q++) if (S[q] && !room[q]) { p = src[q]; x = q % tw; y = Math.floor(q / tw); if (!x || !y || x === tw - 1 || y === th - 1 || !S[q - 1] || !S[q + 1] || !S[q - tw] || !S[q + tw]) { all++; if (dark[S[q]]) { ink++; rim[S[q]] = (rim[S[q]] || 0) + 1; } } }
      a.ink = ink > all * 0.4 ? rim.indexOf(Math.max.apply(0, rim.filter(Number))) : 0;
      if (!slim && a.ink) { var end = []; for (q = 0; q < S.length; q++) if (S[q] && room[q]) { x = q % tw; y = Math.floor(q / tw); for (i = 0; i < 12; i++) { dx = x + [3, -3, 0, 0, 2, 2, -2, -2, 1, -1, 0, 0][i]; dy = y + [0, 0, 3, -3, 2, -2, 2, -2, 0, 0, 1, -1][i]; if (dx < 0 || dy < 0 || dx >= tw || dy >= th || !S[dy * tw + dx]) { end.push(q); break; } } } end.forEach(function (q) { S[q] = a.ink; }); }
      if (a.ink) for (q = 0; q < S.length; q++) if (S[q] && room[q]) S[q] |= 64; // painted: gets a line where it comes to be the edge of the figure (draw)
      a.S = S; a.x0 = X0; a.y0 = Y0; a.tw = tw; a.cells = []; a.vx = []; a.vy = []; var vid = {};
      function vert(x, y) { var g = y * (w + 1) + x; if (vid[g] === undefined) { vid[g] = a.vx.length; a.vx.push(x); a.vy.push(y); } return vid[g]; }
      for (y = Y0; y < Y1; y++) for (x = X0; x < X1; x++) { var any = 0; for (j = 0; j < 16 && !any; j++) any = S[((y - Y0) * 4 + (j >> 2)) * tw + (x - X0) * 4 + (j & 3)]; if (any) a.cells.push(x, y, vert(x, y), vert(x + 1, y), vert(x, y + 1), vert(x + 1, y + 1)); }
      weigh(a, a.vx, a.vy, a.cells); if (a.k === 'h' && a.m > 1 && !a.soft && a.host === T) throat(a, function (x, y) { var g = y * w + x; return x > 0 && y > 0 && x < w && y < h && (L[g] === T.n + 1 || L[g - 1] === T.n + 1 || L[g - w] === T.n + 1 || L[g - w - 1] === T.n + 1); });
    });
    R.bits.forEach(function (b) { // loose pieces ride with what is nearest to them, some way off rather with the head or the body than with a limb; those on the ground stay where they are
      var best = 1e9, c = b.J[0]; if (c[1] > h - 6 && !/ghost|fish|sky|bird|crow|bat|cloud|core|crystal|drift|whirl|squid|jelly|fairy/.test(D.plan)) return;
      R.line.forEach(function (a) { if (a.n || a === T) for (var i = 0; i < a.m; i++) for (var t = 0; t <= 1; t += 0.25) { var d = dist(mid(a.J[i], a.J[i + 1], t), c); if (d > 5 && /[ADacXYwv]/.test(a.k)) d *= 1.5; if (d < best) { best = d; b.host = a; } } });
    });
    R.line.concat(R.bits).forEach(function (a) { if (a.host) a.on = a.grip && /[AD]/.test(a.host.k) ? { x: a.grip[0], y: a.grip[1], j: a.host.m - 1, w: 1 } : hook(a.host, a.grip || a.J[0]); }); // what is held hangs on the hand alone
    if (twin) { twin.on = twin.twin.on; R.shade = [0].concat(D.pal.map(function (c) { var best = 1e9, id = 1; D.pal.forEach(function (q, i) { var d = 0; for (k = 0; k < 3; k++) d += Math.pow(q[k] - c[k] * 0.68, 2); if (d < best) { best = d; id = i + 1; } }); return id; })); }
    // the face: the front of the head and the jaw as they show in the picture, of a body without a head its upper half; nothing is to stand still in front of it (antics.js, veil)
    R.face = new Uint8Array(w * h); R.look = 0; if (up && (B.h || B.A || B.D)) {
      var on = B.h ? B.h[0].n + 1 : 1, low = 0; x0 = w; x1 = 0; y0 = h; for (p = 0; p < w * h; p++) if (L[p] === on) { x0 = Math.min(x0, p % w); x1 = Math.max(x1, p % w); y0 = Math.min(y0, Math.floor(p / w)); low = p / w; }
      for (p = 0; p < w * h; p++) if (L[p] && p % w > x0 + (x1 - x0) * 0.3 && (B.h ? L[p] === on || lay[L[p] - 1] && lay[L[p] - 1].k === 'j' : L[p] === on && p / w < (y0 + low) / 2)) { R.face[p] = 1; R.look++; }
    }
    R.area = []; for (p = 0, k = 0; p < W * H; p++) if (M[p]) { R.area[M[p]] = (R.area[M[p]] || 0) + 1; k++; } R.area = R.area.map(function (v) { return v / k; }); // the share of each colour
    // colours that can glow: bright and strong against the rest of the picture
    R.lut = null; R.glow = D.glow || [0].concat(D.pal.map(function (c) { var mx = Math.max(c[0], c[1], c[2]), mn = Math.min(c[0], c[1], c[2]); return mx > 175 && mx - mn > 95 ? 1 : 0; }));
    return R;
  }
  // the small map is right to about a point: from the middle of each part outward every spot goes to whoever gets there first, and crossing a drawn line or a change of colour takes long, so the border comes to lie on it
  function snap(Q, M, W, H, top, dark, apart) {
    var E = new Uint8Array(W * H), most, N = [1, -1, W, -W], que = [], head = 0, B = 7, p, q, i, k, c, x, y, sure, bins = [], T = new Uint16Array(W * H).fill(65535);
    for (p = 0; p < W * H; p++) if (Q[p] && Q[p] <= top) for (i = 0; i < 4; i++) { q = Q[p + N[i]]; if (q && q !== Q[p] && q <= top) { E[p] = 1; que.push(p); break; } }
    while (head < que.length) { p = que[head++]; if (E[p] < B) for (i = 0; i < 4; i++) { q = p + N[i]; if (Q[q] === Q[p] && !E[q]) { E[q] = E[p] + 1; que.push(q); } } }
    function put(p, t) { T[p] = t; (bins[t] = bins[t] || []).push(p); }
    sure = que.filter(function (p) { if (E[p] < 2) return 0; for (most = 0, y = -4; y <= 4; y++) for (x = -4; x <= 4; x++) { q = p + y * W + x; if (Q[q] === Q[p] && (E[q] || B + 1) > most) most = E[q] || B + 1; } return E[p] >= most * 0.7; });
    var own = Q.slice(); que.forEach(function (p) { Q[p] = 0; }); sure.forEach(function (p) { Q[p] = own[p]; put(p, 0); });
    que.forEach(function (p) { for (i = 0; i < 4; i++) { q = p + N[i]; if (own[q] === own[p] && !E[q] && T[q]) put(q, 0); } });
    for (k = 0; k < bins.length; k++) for (i = 0; bins[k] && i < bins[k].length; i++) {
      p = bins[k][i]; if (T[p] < k) continue;
      for (var j = 0; j < 4; j++) { q = p + N[j]; if (!E[q] || !M[q]) continue; c = k + 1 + (dark[M[q]] ? 6 : 0) + Math.min(5, Math.round(apart(M[p], M[q]) / 36)); if (c < T[q]) { Q[q] = Q[p]; put(q, c); } }
    }
    que.forEach(function (p) { if (!Q[p]) Q[p] = own[p]; });
  }
  // the hidden length of a limb: each slice of it takes the colours of the nearest slice in sight that is about as wide as the limb is there, side by side
  function extend(a, S, src, room, tw, X0, Y0, W) {
    var tab = {}, wide = {}, keys, pick = {}, done = new Uint8Array(S.length), q, i, some = 0;
    function place(x, y) { // how far along, how far to the side
      var best = 1e9, s = 0, v = 0, L = 0, i; for (i = 0; i < a.m; i++) { var j = a.J[i], d = a.dir[i], X = x - j[0], Y = y - j[1], c = clamp(X * d[0] + Y * d[1], i ? 0 : -9, i === a.m - 1 ? a.len[i] + 9 : a.len[i]), ex = X - d[0] * c, ey = Y - d[1] * c, g = ex * ex + ey * ey; if (g < best) { best = g; s = L + c; v = (d[0] * Y - d[1] * X < 0 ? -1 : 1) * Math.sqrt(g); } L += a.len[i]; }
      return [Math.round(s * 2), Math.round(v * 4)];
    }
    function rad(s) { var i = 0; s /= 2; while (i < a.m - 1 && s > a.len[i]) s -= a.len[i++]; return a.r[i] + (a.r[i + 1] - a.r[i]) * clamp(s / a.len[i], 0, 1); }
    for (q = 0; q < S.length; q++) if (S[q] && !room[q]) { var p = place((q % tw + 0.5) / 4 + X0, (Math.floor(q / tw) + 0.5) / 4 + Y0), t = tab[p[0]] = tab[p[0]] || {}; t[p[1]] = S[q]; wide[p[0]] = Math.max(wide[p[0]] || 0, Math.abs(p[1])); }
    keys = Object.keys(tab).map(Number).filter(function (k) { return Object.keys(tab[k]).length > rad(k) * 3; }); if (!keys.length) return null;
    for (q = 0; q < S.length; q++) if (room[q] && src[q] >= 0) {
      p = place((q % tw + 0.5) / 4 + X0, (Math.floor(q / tw) + 0.5) / 4 + Y0); var k = p[0], v = p[1], r = rad(k), c = 0;
      if (pick[k] === undefined) { var least = 1e9; keys.forEach(function (g) { var d = Math.abs(g - k) + 6 * Math.max(0, wide[g] / 4 - r - 1.2, r - 0.8 - wide[g] / 4); if (d < least) { least = d; pick[k] = g; } }); }
      t = tab[pick[k]]; for (i = 0; i < 3 && !c; i++) c = t[v + i] || t[v - i]; for (i = 0; i < 3 && !c; i++) c = t[-v + i] || t[-v - i];
      if (c) { S[q] = c; done[q] = 1; some = 1; } else if (Math.abs(v) > wide[pick[k]] && (a.grip || k > a.r[0] * 2 + 2)) done[q] = 1; // no wider than what shows, but for the round of the joint; what is held has none
    }
    return some && done;
  }
  // where along its chain a point hangs: u counts bones, below 0 it is still on the parent
  function along(a, x, y) {
    var best = 1e9, u = 0, i; for (i = 0; i < a.m; i++) { var j = a.J[i], d = a.dir[i], t = ((x - j[0]) * d[0] + (y - j[1]) * d[1]) / a.len[i], c = clamp(t, 0, 1), px = j[0] + d[0] * a.len[i] * c - x, py = j[1] + d[1] * a.len[i] * c - y, q = px * px + py * py; if (q < best - 1e-6) { best = q; u = i + (i === 0 && t < 0 ? Math.max(t, -9) : c); } }
    return u;
  }
  // a point near joint j is shared by the bones on both sides of it: w is the share of the later one
  function share(a, u) {
    var j = clamp(Math.round(u), 0, a.m - 1), d, z, far = u > a.m - 0.5; if (far) return [a.m - 1, 1]; d = (u - j) * a.len[u < j && j ? j - 1 : j];
    z = a.soft ? (j === 0 ? Math.min(3, a.len[0] * 0.8) : 0.5 * Math.min(a.len[j - 1], a.len[j])) : Math.min(j === 0 ? Math.min(a.r[0], 4) : a.r[j] || 2, a.len[j] * 0.5, j ? a.len[j - 1] * 0.5 : 9);
    return [j, ease(-z, z, d)];
  }
  function weigh(a, X, Y, cells) {
    var n = X.length, u = [], i, k, it; for (i = 0; i < n; i++) u.push(along(a, X[i], Y[i]));
    if (!a.soft && a.host) for (i = 0; i < n; i++) if (u[i] < 0.5) u[i] = Math.min(0.5, u[i] + Math.max(0, Math.abs((X[i] - a.J[0][0]) * a.dir[0][1] - (Y[i] - a.J[0][1]) * a.dir[0][0]) - a.r[0] - 0.5) / a.len[0]); // a beard, a mane, a tuft on the shoulder: what stands off the joint to the side turns with the whole, or it would be drawn out like a web
    if (a.m > 1) for (it = 0; it < 2; it++) { var s = u.slice(), c = new Float32Array(n).fill(1); for (k = 0; k < cells.length; k += 6) for (i = 0; i < 4; i++) { var p = cells[k + 2 + i], q = cells[k + 2 + (i === 0 ? 1 : i === 1 ? 3 : i === 2 ? 0 : 2)]; s[p] += u[q]; c[p]++; s[q] += u[p]; c[q]++; } for (i = 0; i < n; i++) u[i] = s[i] / c[i]; }
    if ('abcd'.indexOf(a.k) >= 0 && foot(a)) for (k = a.J[a.m - 1], i = 0; i < n; i++) u[i] += (Math.max(u[i], a.m - 1 + clamp(Math.abs(X[i] - k[0]) / 3, 0, 1)) - u[i]) * clamp((Y[i] - k[1] + 1) / 1.5, 0, 1) * clamp(u[i] * 4 - 1, 0, 1); // what is as low as the ankle is the foot, toes and spread roots too: it stays flat while the shin turns. But not what is by the hip of a leg stretched out
    a.vj = []; a.vw = []; for (i = 0; i < n; i++) { var g = share(a, u[i]); a.vj.push(g[0]); a.vw.push(g[1]); }
  }
  function foot(a) { return a.m >= 3 || (a.m === 2 && a.len[1] < 3.2); } // the last bone of a leg is a foot of its own
  // the chest that was cut out with a head stays on the body where it meets it, and what is between that and the neck is drawn out evenly, as skin is
  // slack: how far the head can be raised (radians) before the skin between chin and chest is drawn out to a board
  function throat(a, meets) {
    var n = a.vx.length, t = [], keep = [], c = a.cells, i, k, it, x, y, f, d = a.dir[0], some; a.slack = 3;
    for (i = 0; i < n; i++) { x = a.vx[i] - a.J[0][0]; y = a.vy[i] - a.J[0][1]; f = Math.atan2(d[0] * y - d[1] * x, d[0] * x + d[1] * y) * 57.3; t[i] = a.vj[i] + a.vw[i]; keep[i] = f < 12 || t[i] > 1.6; if (f > 50 && t[i] < 1.6 && meets(a.vx[i], a.vy[i])) { t[i] = 0; keep[i] = some = true; } }
    if (!some) return;
    for (i = 0; i < n; i++) if (t[i] >= 1.6) { for (f = 1e9, k = 0; k < n; k++) if (keep[k] && !t[k]) f = Math.min(f, dist([a.vx[i], a.vy[i]], [a.vx[k], a.vy[k]])); a.slack = Math.min(a.slack, (1.2 * f + 4) / dist([a.vx[i], a.vy[i]], a.J[0])); }
    for (it = 0; it < 90; it++) { var s = [], m = []; for (i = 0; i < n; i++) s[i] = m[i] = 0; for (k = 0; k < c.length; k += 6) for (i = 0; i < 4; i++) { var p = c[k + 2 + i], q = c[k + 2 + [1, 3, 0, 2][i]]; s[p] += t[q]; m[p]++; s[q] += t[p]; m[q]++; } for (i = 0; i < n; i++) if (!keep[i]) t[i] = s[i] / m[i]; }
    for (i = 0; i < n; i++) if (!keep[i] || !t[i]) { a.vj[i] = Math.min(Math.floor(t[i]), a.m - 1); a.vw[i] = t[i] - a.vj[i]; }
  }
  function hook(a, p) { var g = share(a, along(a, p[0], p[1])); return { x: p[0], y: p[1], j: g[0], w: g[1] }; }

  // ---------------- a pose ----------------
  // G.T[n]: the bones of chain n as they stand: where each starts, how far it has turned, how long and wide it is. Bone -1 is the parent's at the root
  function bone(J, dir, P, a, sl, sw) { return { jx: J[0], jy: J[1], x: P[0], y: P[1], a: a, c: Math.cos(a), s: Math.sin(a), dx: dir[0], dy: dir[1], sl: sl, sw: sw }; }
  function by(b, x, y, o) { // a point carried by one bone
    var X = x - b.jx, Y = y - b.jy; if (b.sl !== 1 || b.sw !== 1) { var u = (X * b.dx + Y * b.dy) * b.sl, v = (Y * b.dx - X * b.dy) * b.sw; X = u * b.dx - v * b.dy; Y = u * b.dy + v * b.dx; }
    o[0] = b.x + X * b.c - Y * b.s; o[1] = b.y + X * b.s + Y * b.c;
  }
  var oa = [0, 0], ob = [0, 0];
  function carry(T, j, w, x, y, o) { // by two bones that share joint j: between both, as far from the joint as it was
    if (w >= 1) return by(T[j + 1], x, y, o); if (w <= 0) return by(T[j], x, y, o); by(T[j], x, y, oa); by(T[j + 1], x, y, ob);
    var d = T[j + 1].a - T[j].a; d -= Math.round(d / 6.2832) * 6.2832;
    if (T.arm && (d > 1.9 || d < -1.9)) { // an arm thrown over: half way between both would be at the joint itself and the shoulder would shrivel up, so it goes round
      var x0 = T[j + 1].x, y0 = T[j + 1].y, ux = oa[0] - x0, uy = oa[1] - y0, vx = ob[0] - x0, vy = ob[1] - y0, e = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy) - d, r0 = Math.sqrt(ux * ux + uy * uy), f = r0 > 0.01 ? 1 + (Math.sqrt(vx * vx + vy * vy) / r0 - 1) * w : 1, t = (d + e - Math.round(e / 6.2832) * 6.2832) * w, cs = Math.cos(t) * f, sn = Math.sin(t) * f;
      o[0] = x0 + ux * cs - uy * sn; o[1] = y0 + ux * sn + uy * cs; return;
    }
    var X = oa[0] + (ob[0] - oa[0]) * w, Y = oa[1] + (ob[1] - oa[1]) * w, px = T[j + 1].x, py = T[j + 1].y, ax = oa[0] - px, ay = oa[1] - py, bx = ob[0] - px, b1 = ob[1] - py, ra = Math.sqrt(ax * ax + ay * ay), rb = Math.sqrt(bx * bx + b1 * b1), cx = X - px, cy = Y - py, rc = Math.sqrt(cx * cx + cy * cy), k = rc > 0.3 && Math.abs(ra - rb) < 3 ? Math.min(1.8, (ra + (rb - ra) * w) / rc) : 1;
    o[0] = px + cx * k; o[1] = py + cy * k;
  }
  function pin(G, a) { var o = [0, 0], T = G.T[a.host.n], g = a.on; carry(T, g.j, g.w, g.x, g.y, o); var p = T[g.j].a, q = T[g.j + 1].a; return { p: o, a: p + (q - p) * g.w }; }
  // q: { a: turns of each bone against the one before, x, y: root moved, l, w: length and width, ik: where the tip is to be, pitch: turn of the foot, keep: turn that ignores the parent (0..1) }
  function stand(G, a, q) {
    var h = a.host ? pin(G, a) : { p: [a.J[0][0], a.J[0][1]], a: 0 }, T = [], i, P, A, al = q.a || [], l = q.l === undefined ? 1 : q.l, w = q.w === undefined ? 1 : q.w;
    P = [h.p[0] + (q.x || 0), h.p[1] + (q.y || 0)]; A = h.a * (1 - (q.keep || 0));
    if (a.grip) { var gx = a.grip[0] - a.J[0][0], gy = a.grip[1] - a.J[0][1], t0 = A + (al[0] || 0); P[0] -= gx * Math.cos(t0) - gy * Math.sin(t0); P[1] -= gx * Math.sin(t0) + gy * Math.cos(t0); T.push(bone(a.J[0], a.dir[0], P, t0, 1, 1)); } // what is held turns about the hand that holds it
    else T.push(bone(a.J[0], a.dir[0], h.p, h.a, 1, 1));
    if (q.ik) { reachFor(a, q, P, T); G.T[a.n] = T; return; }
    for (i = 0; i < a.m; i++) {
      A += al[i] || 0; var li = q.ls ? q.ls[i] : l, wi = q.ws ? q.ws[i] : w; T.push(bone(a.J[i], a.dir[i], P, A, li, wi));
      var dx = a.dir[i][0] * a.len[i] * li, dy = a.dir[i][1] * a.len[i] * li, c = Math.cos(A), s = Math.sin(A); P = [P[0] + dx * c - dy * s, P[1] + dx * s + dy * c];
    }
    T.tip = P; T.arm = a.k === 'A' || a.k === 'D'; G.T[a.n] = T;
  }
  function reach(a) { var k = foot(a) ? a.m - 1 : a.m, l = k > 1 ? a.len[0] + dist(a.J[1], a.J[k]) : dist(a.J[0], a.J[1]); return l * GIVE + Math.max(0, 2 - l / 4); } // from the hip to the ankle at most: a stump slides along under the body as well
  var GIVE = 1.04, TUCK = 0.86; // no leg gets longer or shorter than this. If its foot is too far the body has to come (antics.js, settle), if it is too near the leg goes up into the body
  function reachFor(a, q, P, T) { // a leg: its foot is put where it is wanted, the knee follows
    var m = a.m, J = a.J, at = q.ik, pitch = q.pitch || 0, c = Math.cos(pitch), s = Math.sin(pitch), an, i;
    function ang(v) { return Math.atan2(v[1], v[0]); }
    if (foot(a)) { var f = [J[m][0] - J[m - 1][0], J[m][1] - J[m - 1][1]]; an = [at[0] - f[0] * c + f[1] * s, at[1] - f[0] * s - f[1] * c]; } else an = at;
    var k = an === at ? m : m - 1, r0 = [J[k][0] - J[0][0], J[k][1] - J[0][1]], to = [an[0] - P[0], an[1] - P[1]], L = Math.sqrt(to[0] * to[0] + to[1] * to[1]) || 0.01, L0 = Math.sqrt(r0[0] * r0[0] + r0[1] * r0[1]) || 0.01, l1 = a.len[0], l2 = k > 1 ? dist(J[1], J[k]) : 0, all = k > 1 ? l1 + l2 : L0, slip = reach(a) - all * GIVE, D;
    T.want = [to[0], to[1], all * GIVE + slip, r0[1] * 0.62]; T.hip = P; // from hip to foot, as far as the leg goes, and how low the hip may come above it
    if (slip > 0 && L > all * GIVE) { slip = Math.min(slip, L - all * GIVE) / L; P = [P[0] + to[0] * slip, P[1] + to[1] * slip]; to = [to[0] * (1 - slip), to[1] * (1 - slip)]; L *= 1 - slip; }
    D = clamp(L, k > 1 ? Math.max(Math.abs(l1 - l2) + 0.4, Math.min(L0 * 0.8, all * 0.6)) : L0 * TUCK, all * GIVE);
    if (q.air && D > L) { // a foot in the air is not lifted higher than the leg folds
      to[1] = Math.max(to[1], Math.min(Math.sqrt(Math.max(0, D * D - to[0] * to[0])), J[k][1] - P[1])); an = [an[0], P[1] + to[1]]; L = Math.sqrt(to[0] * to[0] + to[1] * to[1]) || 0.01; D = Math.max(D, L);
    }
    if (D > L) P = [an[0] - to[0] / L * D, an[1] - to[1] / L * D];
    if (k === 1) { var A = ang(to) - ang(r0), l = D / L0; T.push(bone(J[0], a.dir[0], P, A, l, 1)); }
    else {
      var st = Math.max(1, D / (all * 0.999)), d = D / st, cr = r0[0] * (J[1][1] - J[0][1]) - r0[1] * (J[1][0] - J[0][0]), side = Math.abs(cr) > L0 * 0.9 ? (cr > 0 ? 1 : -1) : q.knee || -1;
      var ca = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), t1 = ang(to) + side * Math.acos(ca), K = [P[0] + Math.cos(t1) * l1 * st, P[1] + Math.sin(t1) * l1 * st], e = [P[0] + to[0] / L * D, P[1] + to[1] / L * D], t2 = ang([e[0] - K[0], e[1] - K[1]]);
      T.push(bone(J[0], a.dir[0], P, t1 - ang(a.dir[0]), st, 1)); var b2 = t2 - ang([J[k][0] - J[1][0], J[k][1] - J[1][1]]); an = K;
      for (i = 1; i < k; i++) { T.push(bone(J[i], a.dir[i], an, b2, st, 1)); var x = (J[i + 1][0] - J[i][0]) * st, y = (J[i + 1][1] - J[i][1]) * st; an = [an[0] + x * Math.cos(b2) - y * Math.sin(b2), an[1] + x * Math.sin(b2) + y * Math.cos(b2)]; }
      P = an;
    }
    if (k === 1) P = [P[0] + to[0] / L * D, P[1] + to[1] / L * D]; an = P;
    if (k < m) { T.push(bone(J[k], a.dir[k], an, pitch, 1, 1)); T.tip = [an[0] + (J[m][0] - J[k][0]) * c - (J[m][1] - J[k][1]) * s, an[1] + (J[m][0] - J[k][0]) * s + (J[m][1] - J[k][1]) * c]; } else T.tip = an;
  }
  // po: { T: the trunk's { x, y, r, px, py, a, l, w }, n: { chain number: q }, free: no ground under it }
  function pose(R, po) {
    var G = { T: [], z: {}, free: po.free }; R.parts.forEach(function (a) { var q = po.n[a.n]; if (a !== R.T && q && q.z !== undefined) G.z[a.n] = q.z; if (a !== R.T && q && q.off) (G.off = G.off || {})[a.n] = 1; }); R.line.forEach(function (a) {
      if (a === R.T) {
        var t = po.T, c = Math.cos(t.r || 0), s = Math.sin(t.r || 0), px = t.px === undefined ? a.J[0][0] : t.px, py = t.py === undefined ? a.J[0][1] : t.py, X = a.J[0][0] - px, Y = a.J[0][1] - py, q = { a: (t.a || []).slice(), l: t.l, w: t.w, ls: t.ls, ws: t.ws, x: px + X * c - Y * s + (t.x || 0) - a.J[0][0], y: py + X * s + Y * c + (t.y || 0) - a.J[0][1] };
        q.a[0] = (q.a[0] || 0) + (t.r || 0); stand(G, a, q); G.T[a.n][0] = G.T[a.n][1]; // nothing holds the trunk: its root is all its own
      } else stand(G, a, po.n[a.n] || {});
    });
    R.bits.forEach(function (a) { var q = po.n[a.n] || {}; stand(G, a, { x: q.x, y: q.y, a: [q.r || 0], l: q.l, w: q.l, keep: 1 }); G.T[a.n][0] = G.T[a.n][1]; });
    return G;
  }
  function rim(a) { // the points on its outline: none of the others can be the lowest
    var c = a.cells, m = [], r = [], i; for (i = 0; i < c.length; i++) if (i % 6 > 1) m[c[i]] = (m[c[i]] || 0) + 1; for (i = 0; i < m.length; i++) if (m[i] < 4) r.push(i); return r;
  }
  function depth(R, G, a, all) { // how far a part reaches into the ground, G.low: where. all: below nought if it hangs above it
    var T = G.T[a.n], o = [0, 0], d = 0, i, k, r; if (!T || a.none || !a.vx) return all ? -1e9 : 0; for (r = a.rim = a.rim || rim(a), k = 0; k < r.length; k++) { i = r[k]; carry(T, a.vj[i], a.vw[i], a.vx[i], a.vy[i], o); if (o[1] > d) { d = o[1]; G.low = o[0]; } } return all ? d - R.floor : Math.max(0, d - R.floor);
  }
  function tip(R, G, a, t) { var T = G.T[a.n], i = a.m - 1, o = [0, 0], J = mid(a.J[0], a.J[a.m], 1); if (t !== undefined) { var L = a.sum * t; for (i = 0; i < a.m - 1 && L > a.len[i]; i++) L -= a.len[i]; J = mid(a.J[i], a.J[i + 1], L / a.len[i]); } by(T[i + 1], J[0], J[1], o); return o; }

  // ---------------- putting it on paper ----------------
  function lut(R) { // every colour there is, 5 bits a channel, to the nearest of the picture's own
    if (R.lut) return R.lut; var P = R.pal, t = new Uint8Array(32768), i, k;
    for (i = 0; i < 32768; i++) { var r = (i >> 10) * 8.226, g = (i >> 5 & 31) * 8.226, b = (i & 31) * 8.226, best = 1e9; for (k = 0; k < P.length; k++) { var c = P[k], rm = (r + c[0]) / 512, dr = r - c[0], dg = g - c[1], db = b - c[2], d = (2 + rm) * dr * dr + 4 * dg * dg + (3 - rm) * db * db; if (d < best) { best = d; t[i] = k + 1; } } }
    return (R.lut = t);
  }
  // S: pixels for one of the picture's. Returns { w, h, px (RGBA), ox, oy }: where the body's middle and the ground are
  function draw(R, G, S, o) {
    o = o || {}; var n = clamp(Math.round(4 / S), 2, 4), x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, i, k, x, y, V = [], out = [0, 0];
    R.layers.forEach(function (a) {
      if (a.none || (G.off && G.off[a.n])) return; var T = G.T[a.n], m = a.vx.length, X = new Float32Array(m), Y = new Float32Array(m); if (!T) return;
      for (var i = 0; i < m; i++) { carry(T, a.vj[i], a.vw[i], a.vx[i], a.vy[i], out); if (out[1] > R.floor && !G.free) out[1] = R.floor + Math.min(0.9, (out[1] - R.floor) * 0.15); X[i] = out[0]; Y[i] = out[1]; /* pressed flat on the ground */ if (out[0] < x0) x0 = out[0]; if (out[0] > x1) x1 = out[0]; if (out[1] < y0) y0 = out[1]; if (out[1] > y1) y1 = out[1]; }
      V.push([a, X, Y, G.z[a.n] === undefined ? a.z : G.z[a.n], V.length]);
    });
    V.sort(function (p, q) { return p[3] - q[3] || p[4] - q[4]; });
    if (o.box) { x0 = Math.min(x0, o.box[0]); y0 = Math.min(y0, o.box[1]); x1 = Math.max(x1, o.box[2]); y1 = Math.max(y1, o.box[3]); }
    var half = Math.ceil(Math.max(R.cx - x0, x1 - R.cx) * S) + 2, w = half * 2, top = Math.ceil((R.floor - y0) * S) + 2, low = Math.max(0, Math.ceil((y1 - R.floor) * S)) + 1, h = top + low, sw = w * n, sh = h * n, B = new Uint8Array(sw * sh), K = new Uint8Array(sw * sh), own = o.own ? new Uint8Array(sw * sh) : null, gx = half - R.cx * S, gy = top - R.floor * S;
    V.forEach(function (v) {
      var a = v[0], X = v[1], Y = v[2], C = a.cells, D = a.S, tw = a.tw, ox = a.x0 * 4, oy = a.y0 * 4, ink = a.dim ? R.shade[a.ink] : a.ink, k, f, z;
      for (k = 0; k < C.length; k += 6) for (f = 0; f < 2; f++) {
        // two halves of a cell; u, v run along its sides
        var p = C[k + (f ? 5 : 2)], q = C[k + (f ? 4 : 3)], r = C[k + (f ? 3 : 4)], ax = (X[p] * S + gx) * n, ay = (Y[p] * S + gy) * n, bx = (X[q] * S + gx) * n - ax, b1 = (Y[q] * S + gy) * n - ay, cx = (X[r] * S + gx) * n - ax, cy = (Y[r] * S + gy) * n - ay, det = bx * cy - cx * b1; if (Math.abs(det) < 1e-6) continue;
        var xa = Math.max(0, Math.ceil(ax + Math.min(0, bx, cx) - 0.5)), xb = Math.min(sw - 1, Math.floor(ax + Math.max(0, bx, cx) - 0.5)), ya = Math.max(0, Math.ceil(ay + Math.min(0, b1, cy) - 0.5)), yb = Math.min(sh - 1, Math.floor(ay + Math.max(0, b1, cy) - 0.5)), ux = cy / det, uy = -cx / det, vx = -b1 / det, vy = bx / det;
        var cX = C[k] * 4 - ox, cY = C[k + 1] * 4 - oy, x, y;
        for (y = ya; y <= yb; y++) for (x = xa; x <= xb; x++) {
          var dx = x + 0.5 - ax, dy = y + 0.5 - ay, u = dx * ux + dy * uy, t = dx * vx + dy * vy; if (u < -0.004 || t < -0.004 || u + t > 1.004) continue;
          var mx = f ? 1 - u : u, my = f ? 1 - t : t, c = D[(cY + (my >= 1 ? 3 : my < 0 ? 0 : (my * 4) | 0)) * tw + cX + (mx >= 1 ? 3 : mx < 0 ? 0 : (mx * 4) | 0)]; if (c) { z = y * sw + x; K[z] = c & 64 ? ink : 0; B[z] = a.dim ? R.shade[c & 63] : c & 63; if (own) own[z] = a.n + 1; }
        }
      }
    });
    // gather: the mean of the samples, a touch crisper, in the picture's own colours
    var P = R.pal, r = new Float32Array(w * h), g = new Float32Array(w * h), b = new Float32Array(w * h), A = new Uint8Array(w * h), nn = n * n, T = lut(R), px = new Uint8ClampedArray(w * h * 4), lit = o.pal, N = new Uint8Array(w * h), E = new Uint8Array(w * h), e, z;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) { var s = 0, cr = 0, cg = 0, cb = 0; for (e = z = k = 0; k < n; k++) for (i = 0; i < n; i++) { var j = (y * n + k) * sw + x * n + i, c = B[j]; if (c) { s++; if (K[j]) { e++; z = K[j]; } c = P[c - 1]; cr += c[0]; cg += c[1]; cb += c[2]; } } if (s) { i = y * w + x; N[i] = s; if (e * 2 > s) E[i] = z; A[i] = s * 2 >= nn ? 1 : 2; r[i] = cr / s; g[i] = cg / s; b[i] = cb / s; } }
    // thin things do not fall to pieces when they turn: a spot less than half full counts if it is the ridge of a line that goes on at both ends, or joins what is painted on both sides
    var line = []; for (y = 1; y < h - 1; y++) for (x = 1; x < w - 1; x++) if (A[i = y * w + x] === 2) for (k = 0; k < 2; k++) {
      var u = k ? 1 : w, v = k ? w : 1; if (A[i - u] === 1 || A[i + u] === 1 || N[i - u] > N[i] || N[i + u] >= N[i] || (N[i - u] + N[i] + N[i + u]) * 5 < nn * 2) continue;
      if (Math.max(N[i - v - u], N[i - v], N[i - v + u]) * 5 >= nn && Math.max(N[i + v - u], N[i + v], N[i + v + u]) * 5 >= nn) { line.push(i); break; }
    }
    line.forEach(function (i) { A[i] = 1; });
    var ring = [1, w + 1, w, w - 1, -1, -w - 1, -w, -w + 1], join = []; for (y = 1; y < h - 1; y++) for (x = 1; x < w - 1; x++) if (A[i = y * w + x] === 2) { for (s = 0, k = 0; k < 8; k++) if (A[i + ring[k]] === 1 && A[i + ring[(k + 1) % 8]] !== 1) s++; if (s > 1) join.push(i); }
    join.forEach(function (i) { A[i] = 1; }); for (i = 0; i < A.length; i++) if (A[i] === 2) A[i] = 0;
    var am = S > 2.2 ? 0.35 : 0.55, thick = S > 2.2 ? 2 : 1; function bare(i) { for (var d = 1; d <= thick; d++) if (!A[i - d] || !A[i + d] || !A[i - d * w] || !A[i + d * w]) return true; } // the edge of the figure
    for (y = 1; y < h - 1; y++) for (x = 1; x < w - 1; x++) {
      i = y * w + x; if (!A[i]) continue; var sr = 0, sg = 0, sb = 0, sn = 0; for (k = 0; k < 4; k++) { j = i + (k === 0 ? 1 : k === 1 ? -1 : k === 2 ? w : -w); if (A[j]) { sr += r[j]; sg += g[j]; sb += b[j]; sn++; } }
      var R1 = r[i], G1 = g[i], B1 = b[i]; if (sn) { R1 += (R1 - sr / sn) * am * 0.6; G1 += (G1 - sg / sn) * am * 0.6; B1 += (B1 - sb / sn) * am * 0.6; }
      var id = E[i] && bare(i) ? E[i] : T[clamp(R1 / 8.226 + 0.5, 0, 31) << 10 | clamp(G1 / 8.226 + 0.5, 0, 31) << 5 | clamp(B1 / 8.226 + 0.5, 0, 31)], q = lit ? lit[id] : P[id - 1]; px[i * 4] = q[0]; px[i * 4 + 1] = q[1]; px[i * 4 + 2] = q[2]; px[i * 4 + 3] = 255;
    }
    if (own) { var ow = new Uint8Array(w * h); for (y = 0; y < h; y++) for (x = 0; x < w; x++) if (A[y * w + x]) { var most = 0, cnt = {}; for (k = 0; k < nn; k++) { c = own[(y * n + Math.floor(k / n)) * sw + x * n + k % n]; if (c && (cnt[c] = (cnt[c] || 0) + 1) > most) { most = cnt[c]; ow[y * w + x] = c; } } } }
    return { w: w, h: h, px: px, ox: half, oy: top, low: low, gx: gx, gy: gy, S: S, own: ow };
  }
  return { build: build, pose: pose, foot: foot, reach: reach, stand: stand, pin: pin, depth: depth, draw: draw, tip: tip, mid: mid, dist: dist, clamp: clamp, ease: ease };
});
