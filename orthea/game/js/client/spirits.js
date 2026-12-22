// Wraiths and elementals: things without legs. Each hangs in the air on a frame of its own (drift) and trails off into
// tongues of cloth, mist, water or flame that follow the body late. Units: hundredths of the height (client/giants.js).
O.part('', function () {
  var K = O.creature.kit, B0 = K.body, C = B0.cut, form = K.form, fold = K.fold, groove = K.groove, patch = K.patch, bone = K.bone, sub = K.sub, ramp = K.ramp, fin = B0.fin, eye = B0.eye, mouth = B0.mouth, rock = C.rock, shard = C.shard, glow = C.glow, sin = Math.sin, cos = Math.cos, PI = Math.PI, U = 1;
  var unit = C.unit; C.unit = function (H) { U = H / 100; unit(H); }; // every pose sets the scale here, for the golems' stones and for these tongues alike
  function soft(c, f) { return K.lined(K.finish(ramp(c), f === undefined ? K.GLOW : f), c); } // light and water: no dark line between its own layers
  function drift(W, H, anim, i, n, o) { // the giants' pose, but hovering: it bobs, and leans into its glide
    C.unit(H); var B = B0.pose(W, H, anim, i, n, o); B.hip[1] += (B.walk ? sin(B.t * 2) * 1.3 : B.br * 2) * U; B.go = B.walk ? 1 : 0;
    B.T = K.frame(B.hip[0], B.hip[1], B.lean + B.go * (o.glide === undefined ? 0.1 : o.glide)); return B;
  }
  // a tongue of cloth, mist, water or flame rooted at (x, y) of F: l long toward a (0 hangs down the frame), w wide, its tip c to the side
  function tongue(F, x, y, a, l, w, c, M, o) {
    var h = w / 2, Q = sub(F, x * U, y * U, a);
    form(Q, -h + ' -1, ' + (-h * 1.15 - c * 0.2) + ' ' + l * 0.28 + ', ' + (-h * 0.75 + c * 0.25) + ' ' + l * 0.62 + ', ' + c + ' ' + l + '!, ' + (h * 0.5 + c * 0.45) + ' ' + l * 0.6 + ', ' + (h * 1.05 - c * 0.15) + ' ' + l * 0.26 + ', ' + h + ' -1', M, o || { own: true, k: 0.6 });
    return Q;
  }
  function wave(B, k, amp) { return sin(B.t * (B.walk ? 2 : 1) - k) * amp; } // what trails follows a beat late
  // a body of flame: every tongue [x, y, angle, length, width, curl] drawn three times, deep red outside, white-hot within
  function fire(F, B, list, cols, o) {
    var P = o && o.pow || 1; cols.forEach(function (c, z) { list.forEach(function (q, k) { var s = [1, 0.66, 0.36][z], l = q[3] * P * (1 + 0.16 * sin(B.t * 2 + k * 2.1)) * [1, 0.72, 0.44][z]; tongue(F, q[0], q[1], q[2] + wave(B, k * 1.3, 0.1), l, q[4] * s, (q[5] || 0) * s + wave(B, k * 1.7 + 1, 2.5) * s, c, { k: 0.3 }); }); });
  }
  function orb(x, y, r, M) { form(K.frame(x, y, 0), '0 ' + -r + ', ' + r * 0.7 + ' ' + -r * 0.7 + ', ' + r + ' 0, ' + r * 0.7 + ' ' + r * 0.7 + ', 0 ' + r + ', ' + -r * 0.7 + ' ' + r * 0.7 + ', ' + -r + ' 0, ' + -r * 0.7 + ' ' + -r * 0.7, M, { own: true }); }
  function arc(a0, a1, r0, r1) { var o = [], m = 9, k; for (k = 0; k <= m; k++) o.push((cos(a0 + (a1 - a0) * k / m) * r0).toFixed(2) + ' ' + (sin(a0 + (a1 - a0) * k / m) * r0).toFixed(2) + (k % m ? '' : '!')); for (k = m; k >= 0; k--) o.push((cos(a0 + (a1 - a0) * k / m) * r1).toFixed(2) + ' ' + (sin(a0 + (a1 - a0) * k / m) * r1).toFixed(2) + (k % m ? '' : '!')); return o.join(', '); } // a band bent round (0, 0)
  function motes(B, T, m, c1, c2, r, y0) { for (var k = 0; k < m; k++) { var f = (B.f + k / m) % 1, p = T((sin(k * 2.4 + B.t) * r + (k % 3 - 1) * r * 0.5) * U, (y0 - f * 40) * U); if (f < 0.85) K.lit(p[0], p[1], k % 2 ? c1 : c2); } }
  B0.air = { tongue: tongue, wave: wave, fire: fire, soft: soft, orb: orb, arc: arc, drift: drift }; // for the drawers in the next files
  var GHOST = {}, KIND = [[/무덤 지기/, 'keeper'], [/신관 망령/, 'priest'], [/아이스 레이스/, 'rime'], [/스카이 레이스/, 'manta'], [/유충/, 'larva'], [/아쿠아 스피릿/, 'kelpie'], [/폭포/, 'falls'], [/파이어 엘리/, 'pyre'], [/토네이도/, 'twister']], old = K.draw.ghost;
  K.draw.ghost = function (x, P, W, H, anim, i, n) { for (var k = 0; k < KIND.length; k++) if (KIND[k][0].test(P.name || '')) return GHOST[KIND[k][1]](W, H, anim, i, n, P); return old(x, P, W, H, anim, i, n); };

  // the gravekeeper: bent under a caped coat and a wide hat with a candle stuck to it, a lantern held out in front, the
  // spade on its shoulder until it comes over the top
  GHOST.keeper = function (W, H, anim, i, n) {
    var B = drift(W, H, anim, i, n, { leg: 28, lean: 0.36, dive: 0.32, rear: -0.4, x: 0.42, dip: -2 }), T = B.T, u = U, k;
    var CT = ramp('#566079'), CD = ramp('#3b425a'), CP = ramp('#77717f'), HT = ramp('#4f3d3c'), BN = fin('#d8cfb6', K.SKIN), WD = K.coat(fin('#7a5638', K.SKIN), 6), IR = fin('#8a94a8', K.METAL), GL = glow('#ffb63f'), LN = fin('#8a6a34', K.METAL), BD = K.coat(ramp('#c4c6ce'), 1), DK = ramp('#141623'), MI = ramp('#8b95ab');
    var hd = T.apply(null, B.key([13, -21], [-8, -56], [38, -14]).map(function (v) { return v * u; })), wa = B.val(2.5, 1.7, 4.95) - B.hurt * 0.4 + B.late * 0.03, lh = T((27 - B.up * 6 - B.hit * 14) * u, (-31 - B.up * 6 + B.hit * 18) * u);
    function spade() {
      var F = K.frame(hd[0], hd[1], wa); form(F, '-1.8 -15!, 1.8 -15!, 1.8 40!, -1.8 40!', WD, { own: true, bev: 1.2 }); form(F, '-5 -18!, 5 -18!, 5 -14.6!, -5 -14.6!', WD, { own: true, bev: 1.2 });
      form(F, '-7.4 36!, -2.4 35!, 0 32, 2.4 35!, 7.4 36!, 8.4 47, 6 57, 0 65!, -6 57, -8.4 47', IR, { own: true, bev: 1.8 }); groove(F, '0 36, 0 52', 1.8, 2); return F;
    }
    // the coat runs out in mist: far strips first
    [[-17, 8, 0.35, 26, 9, -7], [-7, 12, 0.15, 28, 9, -5], [5, 11, -0.02, 24, 9, -4]].forEach(function (q, j) { tongue(T, q[0], q[1], q[2] - B.lean + B.go * 0.4 + wave(B, j + 1, 0.1), q[3], q[4], q[5] + wave(B, j + 2, 3), MI); });
    if (B.up > 0.4) spade();
    B0.armOf(B, T(9 * u, -36 * u), lh, { m: CD, len: [15, 15], muscle: 0, root: 0, upper: '-5 -4, 5 -5, 6 8, 5 17, -5 17, -6 6', fore: '-4 -4, 4 -4, 7 9, 9 19!, 2 17, -4 20!, -8 17, -6 6' }); // far sleeve
    form(T, '4 -46, -7 -46, -17 -37, -21 -22, -20 -8, -24 6, -27 18!, -18 14, -15 24!, -8 15, -3 23!, 4 14, 11 19!, 13 6, 14 -8, 17 -22, 17 -36, 12 -44', CT, { k: 0.75 });
    groove(T, '-12 -20, -14 -4, -18 14', 2.2, 2.4); groove(T, '-3 -16, -4 0, -5 16', 2.2, 2.4); groove(T, '7 -14, 7 2, 8 14', 2, 2.2); patch(T, '-30 -30, -16 -34, -15 -10, -22 24, -34 24', { tone: 1 });
    form(T, '-1 -51, -12 -47, -21 -36, -23 -23!, -16 -26, -12 -19!, -5 -25, 1 -18!, 7 -25, 13 -20!, 18 -30, 17 -42, 9 -50', CP, { own: true, k: 0.7 }); groove(T, '-13 -42, -15 -28', 1.8, 2); groove(T, '-4 -44, -4 -27', 1.8, 2); groove(T, '6 -44, 8 -28', 1.8, 2); // the cape
    // head: a dark face under the brim, two lamps for eyes, a beard of cobweb
    var N = sub(T, 12 * u, -50 * u, B.val(-0.28, 0.2, -0.3) - B.hurt * 0.45 + B.late * 0.03); K.Z(1);
    form(N, '-8 -4, 0 -8, 10 -5, 13 2, 10 9, 0 11, -8 7', DK, { own: true }); 
    form(N, '-5 5, 3 8, 12 4, 15 11, 13 20, ' + (9 + wave(B, 1.4, 2)) + ' 31!, 5 23, ' + (1 + wave(B, 1.8, 2)) + ' 27!, -4 16', BD, { own: true }); groove(N, '4 9, 7 24', 1.6, 1.8);
    eye(N, u, 2.6, -1.2, 3.4, 2.8, '#ffc24a', '#fff3c0'); eye(N, u, 9, -0.8, 3, 2.8, '#ffc24a', '#fff3c0');
    form(N, '-9 -4, -8 -13, -4 -21, 4 -23, 9 -18!, 11 -8, 10 -4', HT, { own: true }); patch(N, '-10 -8, 12 -9, 12 -4, -10 -3', { M: ramp('#8c3b34') }); groove(N, '0 -21, 3 -16, 8 -17', 1.8, 1.6);
    form(N, '-21 1!, -14 -6, 0 -7, 14 -7, 24 -2!, 14 -1, 2 -2, -10 0', HT, { own: true, k: 0.7 }); fold(N, '-18 -1, 0 -4, 20 -3', 1.2, 2);
    form(N, '-6 -21!, -1.6 -23!, -1.4 -30!, -5.4 -29.4!', BN, { own: true, bev: 1 }); fire(sub(N, -3.4 * u, -29 * u, PI - N.a), B, [[0, 0, 0, 9, 4.4, -1.5]], [soft('#ff9a3c'), soft('#ffe08a')], 1); // the candle on its hat
    K.Z(0);
    // the lantern swings on its chain after every move
    var Q = K.frame(lh[0], lh[1], wave(B, 1.2, 0.14) + B.up * 0.5 - B.hit * 0.7 + B.hurt * 0.6); B0.fist(lh, 0.5, BN, 0.72); K.Z(1);
    groove(Q, '0 0, 0 1', 0.1, 0.1); K.line(0, Q(0, 2 * u), Q(0, 8 * u), '#2c2430'); form(Q, '-8 12!, -3 7!, 0 5!, 3 7!, 8 12!', LN, { own: true, bev: 1.2 }); form(Q, '-6 11!, 6 11!, 7.4 25!, -7.4 25!', GL, { own: true, k: 0.6 }); form(Q, '-8 24!, 8 24!, 7 28!, -7 28!', LN, { own: true, bev: 1.2 });
    var c = Q(0, 18.5 * u); K.rc(0, c[0] - 1.6 * u, c[1] - 2 * u, 3.4 * u, 4.4 * u, '#fffbe0'); [[-6.4, 11, -7.2, 25], [6, 11, 7, 25], [0, 11, 0, 25]].forEach(function (q, j) { if (j < 2 || u > 0.7) K.line(0, Q(q[0] * u, q[1] * u), Q(q[2] * u, q[3] * u), '#4a3420'); });
    for (k = 0; k < 5; k++) { var ma = B.t + k * 1.26; K.lit(c[0] + cos(ma) * (13 + (k % 2) * 3) * u, c[1] + sin(ma) * (11 + (k % 2) * 3) * u, k % 2 ? '#ffe08a' : '#ffb63f'); } K.Z(0);
    if (B.up <= 0.4) { K.Z(1); spade(); }
    B0.armOf(B, T(-3 * u, -38 * u), hd, { m: CT, len: [16, 15], muscle: 0, root: -1, upper: '-6 -5, 4 -7, 7 0, 7 10, 5 18, -6 18, -8 6', fore: '-5 -4, 5 -5, 8 8, 11 20!, 3 17, -4 22!, -9 17, -7 6' }); B0.fist(hd, wa, BN, 0.8); K.Z(0);
    if (B.over) { var sh = T(0, -40 * u), e = K.frame(hd[0], hd[1], wa)(0, 60 * u); K.slash(sh, K.dst(sh, e) + 3 * u, -2.4, K.ang(sh, e), 13 * u, ['#ffffff', '#e8ecf4', '#a8b4cc', '#6a7690']); K.dust(0, e[0], B.gy - 1, 8, Math.max(1, u * 1.4), '#7a6a5a'); }
  };

  // the high priest: tall and still under a split mitre, a dead face, the stole blood red; the robe ends in strips of
  // written prayer and a broken halo burns behind its head. It raises a sun between its hands and brings it down
  GHOST.priest = function (W, H, anim, i, n) {
    var B = drift(W, H, anim, i, n, { leg: 31, lean: 0.05, dive: 0.26, rear: -0.14, x: 0.44, dip: -4, glide: 0.08 }), T = B.T, u = U, k;
    var RB = ramp('#d9d0ba'), RD = ramp('#9c93a0'), ST = ramp('#a32a34'), GD = fin('#d8a23c', K.METAL), BN = fin('#e2d8bc', K.SKIN), PP = ramp('#efe6cc'), DK = ramp('#1a1420'), HL = glow('#ffd66a');
    var h1 = T.apply(null, B.key([22, -27 + B.late * 0.5], [10, -78], [40, -20]).map(function (v) { return v * u; })), h0 = T.apply(null, B.key([25, -29 + B.late * 0.5], [17, -76], [42, -27]).map(function (v) { return v * u; }));
    var N = sub(T, 3 * u, -50 * u, B.val(0.12, -0.3, 0.22) - B.lean - B.hurt * 0.4 + B.late * 0.02), hc = N(-2 * u, -7 * u);
    // the halo: an arc with a bite out of it, turning slowly
    [[2.35, 4.15], [4.4, 6.35]].forEach(function (g) { var tn = B.idle ? B.br * 0.05 : 0; form(K.frame(hc[0], hc[1], tn), arc(g[0], g[1], 24, 20.4), HL, { own: true, k: 0.6 }); for (k = 0; k < 5; k++) { var ra = g[0] + 0.14 + k * (g[1] - g[0] - 0.28) / 4 + tn; shard(K.frame(hc[0] + cos(ra) * 25 * u, hc[1] + sin(ra) * 25 * u, ra + 1.57), 0, 0, 0, k % 2 ? 6 : 11, HL, 0.16); } });
    [[-13, 14, 0.24, 34, 7, -7], [-5, 17, 0.1, 32, 7, -4], [4, 16, 0, 30, 7, -3], [11, 13, -0.08, 26, 7, -3]].forEach(function (q, j) { // paper strips, a column of brushwork down each
      var F = tongue(T, q[0], q[1], q[2] - B.lean + B.go * 0.38 + wave(B, j * 0.8 + 1, 0.08), q[3], q[4], q[5] + wave(B, j + 2, 3), j % 2 ? PP : RD); if (u > 0.55 && j % 2) for (k = 0; k < 4; k++) { var p = F((k * 0.2 * q[5] * 0.4) * u, (4 + k * 4.4) * u); K.rc(0, p[0] - 1.4 * u, p[1], 2.8 * u, Math.max(1, 1.4 * u), '#a32a34'); } });
    function sleeve(far) {
      if (!far) K.Z(1); var M = far ? RD : RB, h = far ? h0 : h1; B0.armOf(B, T((far ? 5 : -2) * u, -37 * u), h, { m: M, len: [16, 17], muscle: 0, root: far ? 0 : -1, upper: '-6 -4, 4 -6, 7 2, 7 12, 5 20, -6 20, -7 8', fore: '-5 -4, 4 -5, 8 6, 13 15, 16 24!, 6 21, -2 26!, -10 21, -8 6' });
      var F = K.frame(h[0], h[1], B.val(-1.5, -2.9, -1.1)); form(F, '-2.6 -4, 2 -4, 3.4 2, 3 9, 1 15!, -1.6 10, -3.4 3', BN, { own: true }); groove(F, '0.6 3, 0.8 11', 1.6, 1.2); if (!far) K.Z(0);
    }
    sleeve(true);
    form(T, '-2 -46, -10 -42, -13 -31, -12 -14, -15 4, -20 22!, -11 18, -7 25!, 0 19, 6 25!, 11 18, 17 21!, 15 4, 12 -12, 13 -30, 9 -42, 4 -46', RB, { k: 0.7 }); groove(T, '-9 -18, -10 2, -14 18', 2, 2.2); groove(T, '-2 -14, -3 4, -3 20', 2, 2.2); patch(T, '-24 -30, -9 -36, -9 -10, -13 26, -26 26', { tone: 1 });
    form(T, '1 -44!, 9 -43!, 11 -20, 13 4, 14 15!, 7 16!, 5 -4, 3 -24', ST, { own: true, k: 0.5 }); // the stole and its crosses
    [-24, -4].forEach(function (y) { form(T, '6 ' + (y - 5) + '!, 8.4 ' + (y - 5) + '!, 9.4 ' + (y + 6) + '!, 7 ' + (y + 6) + '!', GD, { own: true, bev: 1 }); form(T, '4.4 ' + (y - 2) + '!, 11 ' + (y - 2) + '!, 11 ' + (y + 0.4) + '!, 4.4 ' + (y + 0.4) + '!', GD, { own: true, bev: 1 }); }); form(T, '7 13!, 14 12.6!, 14.4 16!, 7 17!', GD, { own: true, bev: 1 });
    form(T, '-9 -44, -2 -48, 6 -48, 11 -43, 12 -37, 5 -34, -4 -34, -11 -37', GD, { own: true, k: 0.6 }); groove(T, '-9 -39, 1 -37, 11 -39', 1.6, 1.4); // the collar
    if (B.up > 0.4) sleeve(false);
    // the dead face and the mitre
    K.Z(1); var op = mouth(B); if (op) form(N, '1 2, 9 1, 9 ' + (4 + op * 5) + ', 4 ' + (6 + op * 5) + ', 0 5', DK, { own: true }); form(N, '-2 3, 3 ' + (4 + op * 4) + ', 9 ' + (3 + op * 5) + ', 9.6 ' + (6 + op * 5) + ', 4 ' + (8 + op * 5) + ', -3 6', BN, { own: true });
    form(N, '-9 -3, -7 -10, 1 -12, 9 -10, 11 -5, 9.6 -1, 11 2, 9 4, 3 3.4, -4 4, -8 1', BN, { own: true }); form(N, '2.4 -6, 7 -7, 9 -4.6, 7 -1.8, 3 -2', DK, { own: true, k: 0.3 }); B0.teeth(N, u, 3, 3.4, 9, 3.4, 4, 1.6, '#fff6de'); eye(N, u, 4.6, -5, 2.6, 2, '#ffd66a', '#ffffff');
    form(N, '-6 -9!, 5 -9!, 1 -24, -5 -35!, -10 -24, -11 -14', RD, { own: true, k: 0.6 }); form(N, '-9.6 -7!, 11.4 -9!, 13 -19, 10 -31, 4 -42!, -3 -30, -9 -20', RB, { own: true, k: 0.7 }); form(N, '-10.6 -7!, 11.8 -9!, 12.6 -14!, -11.6 -12.4!', GD, { own: true, bev: 1.4 }); form(N, '2.8 -32!, 6 -32!, 6.4 -15!, 3.6 -15!', ST, { own: true, bev: 1 }); form(N, '-0.6 -26!, 9.4 -27!, 9.6 -23.6!, -0.4 -22.6!', ST, { own: true, bev: 1 }); groove(N, '-3 -35, -5 -14', 2, 2); tongue(N, -10, -8, 0.3 + B.go * 0.4 + wave(B, 1, 0.08), 22, 4, -2, ST); K.Z(0);
    if (B.up <= 0.4) sleeve(false);
    var c = K.mix(h0, h1, 0.5), r = 5 + B.up * 6 + (B.idle ? B.late * 0.6 : 0); if (!B.hit && !B.hurt) { K.Z(1); orb(c[0] + 4 * u, c[1] - (3 + r) * u, r, HL); K.Z(0); }
    for (k = 0; k < 6; k++) { var ma = B.t + k * 1.05, mr = (r + 6 + (k % 2) * 4) * u; if (!B.hit) K.lit(c[0] + 4 * u + cos(ma) * mr, c[1] - (3 + r) * u + sin(ma) * mr, k % 2 ? '#fff3c0' : '#ffd66a'); }
    if (B.hit) { var bx = c[0] + 22 * u, bw = (9 * B.hit + 1) * u; for (var y = Math.round(B.gy - 96 * u); y < B.gy; y++) for (var q2 = -bw; q2 <= bw; q2++) { var e = Math.abs(q2) / bw; if (e < 0.4 || B.hit > 0.5 && (y + Math.round(q2)) % 2) K.lit(bx + q2, y, e < 0.3 ? '#ffffff' : e < 0.6 ? '#fff3c0' : '#ffd66a'); } if (B.over) for (k = 0; k < 8; k++) shard(K.frame(bx, B.gy, 0), (k - 3.5) * 5, 0, (k - 3.5) * 0.2, 9 + (k * 5) % 8, HL, 0.18); }
  };

  // the ice wraith: a hanging icicle that grew ribs and arms. No legs, only a long fang of ice; hair of frozen spikes, a
  // blue flame behind the ribs, and forearms that are blades
  GHOST.rime = function (W, H, anim, i, n) {
    var B = drift(W, H, anim, i, n, { leg: 46, lean: 0.14, dive: 0.5, rear: -0.34, x: 0.44, dip: 2, glide: 0.22 }), T = B.T, u = U, k;
    var IC = fin('#86cdee', K.GLOSS), ID = fin('#4f93cc', K.GLOSS), IL = fin('#c2ecfb', K.GLOSS), DP = ramp('#1d3a72'), CK = ramp('#3d5f9e'), FL = [soft('#3f80e0'), soft('#8fd8ff'), soft('#f0fcff')];
    var h1 = T.apply(null, B.key([20, -12], [-14, -58], [34, -10]).map(function (v) { return v * u; })), h0 = T.apply(null, B.key([24, -20], [4, -60], [30, -24]).map(function (v) { return v * u; }));
    [[-10, -30, 0.7, 44, 13, -10], [-4, -26, 0.4, 46, 13, -8]].forEach(function (q, j) { tongue(T, q[0], q[1], q[2] + B.go * 0.25 + wave(B, j + 1, 0.07), q[3], q[4], q[5] + wave(B, j + 2, 2), CK); }); // a frozen shroud
    function arm(far) { // a thin arm, then a sickle of ice as long as the body
      if (!far) K.Z(1); var M = far ? ID : IC, A = C.arm(B, T((far ? 5 : -3) * u, -33 * u), far ? h0 : h1, far, { len: [15, 13], m: IC, mb: ID, upper: '-4 -4!, 4 -5!, 4 14!, -3 15!', fore: '-4 -3!, 4 -3!, 5 10!, -4 12!' });
      var F = K.frame((far ? h0 : h1)[0], (far ? h0 : h1)[1], A.F.a + (far ? 0.1 : 0.25) - B.hit * 0.3); C.gem(F, '-4 -4!, 4.6 -5!, 7 8!, 6 22!, -3 41!, -1 22!, -4 8!', far ? ID : IL, [['8 -4, 8 24, -4 44, 3 20, 2 -4', 1]], { bev: 1.2 }); shard(F, -3, 0, -2.4, 10, M, 0.24); if (!far) K.Z(0); return F;
    }
    arm(true);
    C.gem(T, '-10 -8!, 9 -9!, 11 0!, 7 14!, 4 28!, -3 48!, -5 28!, -11 10!, -13 0!', IC, [['4 -10, 13 -10, 12 4, 5 30, -3 50, 2 20', 1], ['-14 -2!, -5 -9!, -5 12!, -8 20!, -14 6!', -1]]); shard(T, -8, 8, 2.75, 22, ID, 0.2); shard(T, 7, 6, 3.5, 17, ID, 0.2);
    rock(T, '-12 -30!, -4 -38!, 8 -38!, 14 -30!, 12 -16!, 6 -8!, -5 -7!, -11 -15!', DP, { bev: 1.4 }); if (!B.hurt) fire(sub(T, 2 * u, -12 * u, PI - T.a), B, [[-3, 0, 0, 15, 8, -1], [3, 0, 0, 18, 8, 1]], FL, 1); // the flame behind the ribs
    for (k = 0; k < 4; k++) rock(T, (-12 + k * 0.6) + ' ' + (-31 + k * 6) + '!, 0 ' + (-34 + k * 6.4) + '!, ' + (13.6 - k * 1.6) + ' ' + (-31 + k * 6.2) + '!, ' + (13 - k * 1.6) + ' ' + (-28.4 + k * 6.2) + '!, 0 ' + (-31 + k * 6.4) + '!, ' + (-11.4 + k * 0.6) + ' ' + (-28 + k * 6) + '!', IL, { bev: 1.2 });
    [[-10, -36, -1.0, 17], [-5, -38, -0.5, 20], [9, -37, 0.7, 13]].forEach(function (q, j) { shard(T, q[0], q[1], q[2], q[3], j % 2 ? IL : IC, 0.24); });
    var N = sub(T, 6 * u, -44 * u, B.val(0.05, 0.25, -0.3) - B.hurt * 0.5 + B.late * 0.03), op = mouth(B); K.Z(1);
    [[-8, 0, -1.9, 24], [-8, -5, -1.55, 30], [-6, -9, -1.2, 30], [-2, -12, -0.85, 25], [3, -13, -0.5, 17]].forEach(function (q, j) { shard(N, q[0], q[1], q[2] + wave(B, j * 0.5, 0.03), q[3], [ID, IC, IL, IC, IL][j], 0.17); }); // hair blown back and frozen there
    if (op) rock(N, '1 5!, 10 3!, 9 ' + (8 + op * 5) + '!, 4 ' + (10 + op * 5) + '!', DP, { bev: 1 }); rock(N, '-9 -5!, -3 -13!, 6 -12!, 12 -5!, 13 1!, 9 5!, 8 ' + (op ? 6 : 13) + '!, 3 7!, -5 6!, -10 1!', IL, { bev: 1.6 }); if (op) rock(N, '-1 6!, 4 ' + (9 + op * 4) + '!, 9 ' + (9 + op * 5) + '!, 7 ' + (15 + op * 5) + '!, 0 11!', IC, { bev: 1.2 });
    form(N, '1 -5!, 10 -3!, 9 0!, 2 0!', DP, { own: true, k: 0.3 }); eye(N, u, 4, -3, 4.4, 2.4, '#8fd8ff', '#ffffff'); if (!K.blink()) { var ep = N(4 * u, -3 * u); for (k = 1; k < 4; k++) K.lit(ep[0] - k * 2.4 * u, ep[1] - k * 1.4 * u + wave(B, k, 0.6) * u, k < 3 ? '#8fd8ff' : '#3f80e0'); } K.Z(0);
    var F1 = arm(false);
    for (k = 0; k < 6; k++) { var sp = T((-30 + (k * 23 + i * 5) % 66) * u, (-50 + (k * 31 + i * 6) % 90) * u); K.lit(sp[0], sp[1], k % 2 ? '#ffffff' : '#bfe8fb'); }
    if (B.over) { var sh = T(-2 * u, -34 * u), e = F1(0, 38 * u); K.slash(sh, K.dst(sh, e) + 2 * u, -2.3, K.ang(sh, e), 14 * u, ['#ffffff', '#dff4ff', '#8fd8ff', '#3f80e0']); }
  };

  // the sky wraith: a cloak that forgot who wore it and learned to fly like a ray. A long-beaked porcelain mask in front,
  // two wings of torn cloth, ribbons for a tail; it folds up and falls on its prey like a dart
  GHOST.manta = function (W, H, anim, i, n) {
    var B = drift(W, H, anim, i, n, { leg: 58, lean: 0.02, dive: 0.42, rear: -0.36, x: 0.5, dip: 6, glide: 0.06 }), T = B.T, u = U, k;
    var CL = ramp('#dfe8f3'), CD = ramp('#8fa2c4'), CU = ramp('#5f73a0'), MK = fin('#f6f1e2', K.GLOSS), BL = ramp('#3f6fc8'), DK = ramp('#1b2340'), GD = fin('#d8a23c', K.METAL);
    var beat = B.walk ? sin(B.t * 2) : sin(B.t), fl = B.val(beat * 0.34, 0.95, -0.75) - B.hurt * 0.3, tip = B.val(sin(B.t * (B.walk ? 2 : 1) - 0.9) * 10, 14, -6);
    for (k = 0; k < 4; k++) tongue(T, -18 - (k % 2) * 3, -3 + k * 2.6, 1.42 + (k - 1.5) * 0.12 + wave(B, k * 0.6 + 1.6, 0.12), 46 - (k % 2) * 12, 6, wave(B, k * 0.7 + 2.6, 7), k % 2 ? BL : CD); // the tail
    function wing(far) { // swept like a ray's; the trailing edge hangs in rags. s mirrors it to the far side
      var s = far ? -1 : 1, M = far ? CU : CL, y = (30 * (1 - Math.abs(fl) * 0.25)) * (far ? -1 : 1) * (0.55 + 0.45 * (1 - fl * s)) + (far ? -4 : 4), F = sub(T, 0, 0, 0);
      var d = '17 ' + s * 2 + ', 12 ' + (y * 0.45) + ', 2 ' + (y * 0.86) + ', ' + (-13 - B.hit * 14) + ' ' + (y * 1.2 + tip * s * 0.4) + '!, -14 ' + (y * 0.92) + ', ' + (-27 - B.hit * 8) + ' ' + (y * 0.98 + tip * s * 0.25) + '!, -22 ' + (y * 0.66) + ', ' + (-34 - B.hit * 5) + ' ' + (y * 0.62) + '!, -25 ' + (y * 0.36) + ', -34 ' + (y * 0.2) + '!, -22 ' + s * 2;
      form(F, d, M, { own: true, k: 0.5, r: 7 }); groove(F, '10 ' + y * 0.2 + ', -2 ' + y * 0.55 + ', -14 ' + y * 1.02, 2.4, 2.4); groove(F, '4 ' + y * 0.14 + ', -12 ' + y * 0.42 + ', -26 ' + y * 0.82, 2.2, 2.4); groove(F, '-2 ' + y * 0.08 + ', -18 ' + y * 0.26 + ', -30 ' + y * 0.5, 2, 2.2);
      patch(F, '20 ' + y * 0.2 + ', 14 ' + y * 0.62 + ', 0 ' + y * 1.02 + ', -14 ' + y * 1.36 + ', -16 ' + y * 1.1 + ', -2 ' + y * 0.78 + ', 9 ' + y * 0.4, { M: far ? BL : ramp('#6f98dc') }); // a blue border along the leading edge
    }
    wing(true);
    form(T, '22 -5, 12 -11, -2 -11, -16 -6, -27 0!, -16 6, 0 10, 13 9, 21 4', CL, { own: true, k: 0.8 }); groove(T, '10 -9, 2 -2, 8 8', 2.2, 2); groove(T, '-2 -9, -9 -1, -4 8', 2, 2); // the body, no more than folds
    // hood and mask
    var N = sub(T, 21 * u, -2 * u, B.val(0.06, -0.2, 0.2) - B.hurt * 0.5 + B.late * 0.04), op = mouth(B); K.Z(1);
    form(N, '9 -10!, 0 -14, -11 -11, -17 -3, -13 6, -3 11, 8 10!, 5 2, 6 -4', CD, { own: true, k: 0.8 }); form(N, '8 -7, 1 -9, -4 -4, -3 4, 3 8, 8 6', DK, { own: true, k: 0.3 });
    if (op) form(N, '6 3, 20 6, 36 ' + (12 + op * 5) + '!, 20 ' + (11 + op * 5) + ', 6 8', MK, { own: true }); form(N, '1 -7, 7 -9, 14 -5, 25 0, 37 9!, 24 6, 12 6, 3 6, -1 0', MK, { own: true }); groove(N, '12 1.4, 32 7.4', 1.8, 1.4); form(N, '3.6 -4.6, 8.6 -5, 11 -2, 8 1.4, 4 1', DK, { own: true, k: 0.3 }); eye(N, u, 6, -3, 3, 2.4, '#5fa8ff', '#ffffff');
    [[2, -7, -0.7, 12], [-2, -9, -1.0, 13], [-7, -10, -1.3, 13]].forEach(function (q, j) { tongue(N, q[0], q[1], PI + q[2] + wave(B, j * 0.5, 0.08), q[3], 5, -3, j === 1 ? ramp('#6f98dc') : CL); }); K.Z(0); // a crest
    wing(false);
    form(T, '17 7!, 22 5!, 23 9!, 18 11!', GD, { own: true, bev: 1 });
    for (k = 0; k < 3; k++) { var wq = (B.f * (B.walk ? 2 : 1) + k / 3) % 1, wp = T((18 - wq * 78) * u, (-24 + k * 22) * u); if (B.walk || B.hit) K.rc(0, wp[0], wp[1], (4 + 8 * sin(wq * PI)) * u, 1, '#eef4fb'); }
    if (B.over) K.speed(0, T(-26 * u, 0)[0], T(-26 * u, 0)[1], 26 * u, 9 * u);
  };

  // the siren's larva: a pale thing half baby, half newt, curled round its yolk. Plumes of gills, eyes too big and too
  // black; when it sings the whole face opens
  GHOST.larva = function (W, H, anim, i, n) {
    var B = drift(W, H, anim, i, n, { leg: 47, lean: 0.1, dive: 0.2, rear: -0.34, x: 0.45, dip: -3, glide: 0.18 }), T = B.T, u = U, k;
    var SK = fin('#9fd6cc', K.GLOSS), SD = fin('#5fa6ac', K.GLOSS), BE = fin('#e8f0dc', K.GLOSS), GI = ramp('#f0648c'), GD = ramp('#b03c78'), YK = glow('#ffc070'), DK = ramp('#1a1030'), TH = ramp('#7a1c48');
    var op = mouth(B), sw = B.walk ? 2 : 1, pts = [], N0 = 12; for (k = 0; k <= N0; k++) { var q = k / N0, a = 1.35 + q * 4.0 + sin(B.t * sw - q * 3) * 0.16, r = 26 - q * 13; pts.push(T((-2 + cos(a) * r * 0.82 - q * 3 - B.hit * q * 12) * u, (8 + sin(a) * r) * u)); }
    // tail: a fin along it, then the flesh, curled up under the chin
    for (k = 2; k < N0; k++) { var p0 = pts[k], p1 = pts[k + 1], d = K.ang(p0, p1), F = K.frame(p0[0], p0[1], d); form(F, '-2 0, 2 ' + (9 - k * 0.3) + ', 8 ' + (11 - k * 0.4) + '!, 9 0', k % 2 ? GD : GI, { own: true, k: 0.4 }); }
    for (k = N0 - 1; k >= 0; k--) K.tube(0, pts[k], pts[k + 1], (17 - k * 1.25) * u, (17 - (k + 1) * 1.25) * u, SK);
    form(K.frame(pts[N0][0], pts[N0][1], K.ang(pts[N0 - 1], pts[N0]) - 1.57), '-2 -2, 2 -2, 7 8, 9 17!, 1 11, -7 16!, -6 7', GI, { own: true, k: 0.5 });
    form(T, '-12 -14, 0 -18, 12 -12, 17 0, 15 13, 6 21, -6 20, -14 10, -16 -2', SK, { k: 0.9 }); form(T, '4 -9, 14 -5, 17 4, 14 13, 6 17, 0 9, -1 -2', BE, { own: true, k: 0.8 }); var yk = T(7 * u, 5 * u); orb(yk[0], yk[1], 6.6 + (B.idle ? B.br * 0.8 : 0) + B.up * 2, YK); groove(T, '-6 -12, -9 0, -5 12', 1.8, 2);
    function hand(far) { var s = T((far ? 11 : 4) * u, -8 * u), h = T((far ? 24 : 18) * u + B.hit * 12 * u - B.up * 8 * u, (B.val(2, -18, -8) + (far ? -3 : 1) + wave(B, far ? 1 : 0, 2)) * u); if (!far) K.Z(1); K.tube(0, s, h, 5.4 * u, 3.6 * u, far ? SD : SK); var F = K.frame(h[0], h[1], K.ang(s, h) - 1.57); form(F, '-2 -2, 2 -2, 6 5, 7 9!, 3.4 7, 1 11!, -1.4 7, -5 9!, -4 4', far ? GD : GI, { own: true, k: 0.4 }); if (!far) K.Z(0); }
    hand(true);
    // head: broad as an axolotl's, six plumes behind the jaw
    var N = sub(T, 5 * u, -27 * u, B.val(0.05, -0.42, 0.16) - B.hurt * 0.4 + B.late * 0.03); K.Z(1);
    function plumes(M, dx, s) { [[-12, -10, 2.25, 24], [-15, -2, 1.75, 25], [-13, 7, 1.2, 21]].forEach(function (g, j) { var ga = g[2] + wave(B, j * 0.6 + (dx ? 0.5 : 0), 0.12) + op * 0.25 * (1 - j), Q = tongue(N, g[0] + dx, g[1], ga, g[3] * s, 5, wave(B, j + 1, 3), M); for (k = 1; k < 5; k++) { [1, -1].forEach(function (sd) { tongue(Q, 0, k * 4.6 * s, sd * 0.95, 8 * s, 2.8, 0, M); }); } }); }
    plumes(GD, 6, 0.86); form(N, '-17 -5, -11 -15, 1 -18, 13 -14, 20 -5, 21 3, 16 9, 5 12, -8 11, -16 5', SK, { own: true, k: 0.95 }); patch(N, '-20 4, -4 5, 12 3, 24 0, 22 14, -20 16', { M: BE });
    if (op) { var mr = 5 + op * 6; form(N, 10 - mr * 0.6 + ' 2, 12 ' + (1 - op * 5) + ', ' + (17 + op * 3) + ' 0, ' + (18 + op * 3) + ' 7, 14 ' + (9 + op * 5) + ', ' + (9 - mr * 0.4) + ' 8', TH, { own: true, k: 0.2 }); form(N, 11 - mr * 0.4 + ' 3, 13 ' + (3 - op * 3) + ', ' + (16 + op * 2) + ' 2, ' + (16 + op * 2) + ' 6, 13 ' + (7 + op * 3) + '', DK, { own: true, k: 0.2 }); for (k = 0; k < 9; k++) { var ta = k * 0.7, tp = N((13.6 + cos(ta) * (4 + op * 2.6)) * u, (4 + sin(ta) * (3 + op * 4)) * u); K.rc(0, tp[0], tp[1], Math.max(1, 1.4 * u), Math.max(1, 1.8 * u), '#f6f8ec'); } }
    else groove(N, '4 7, 12 7.6, 20 4', 2.6, 1.6);
    if (K.blink()) { K.rc(0, N(-1 * u, -4 * u)[0], N(-1 * u, -4 * u)[1], 8 * u, Math.max(1, 1.4 * u), '#1a1030'); } else { form(N, '-1 -8, 4 -9.6, 9 -7, 9.6 -2, 5 1, 0 -1, -2 -4', DK, { own: true, k: 0.7 }); form(N, '14 -8, 17 -8, 19 -4, 18 -1, 15 -1.4, 13.4 -4', DK, { own: true, k: 0.7 }); var g1 = N(1.6 * u, -7 * u), g2 = N(14.6 * u, -6.6 * u); K.rc(0, g1[0], g1[1], Math.max(1, 2.2 * u), Math.max(1, 2.2 * u), '#ffffff'); K.rc(0, g2[0], g2[1], Math.max(1, 1.6 * u), Math.max(1, 1.8 * u), '#ffffff'); var g3 = N(6 * u, -2.6 * u); K.px(0, g3[0], g3[1], '#8fe0e8'); }
    [[-6, -13], [2, -14.6], [-11, -6]].forEach(function (q) { var sp = N(q[0] * u, q[1] * u); K.rc(0, sp[0], sp[1], Math.max(1, 1.8 * u), Math.max(1, 1.4 * u), '#4f8f9c'); });
    plumes(GI, 0, 1); K.Z(0); hand(false);
    for (k = 0; k < 4; k++) { var bf = (B.f + k / 4) % 1, bp = T((-24 + k * 15 + sin(B.t + k) * 3) * u, (16 - bf * 66) * u); K.lit(bp[0], bp[1], '#dffaf4'); if (u > 0.55) K.lit(bp[0] + 1, bp[1] - 1, '#8fe0e8'); }
    if (B.hit > 0.3) { var mc = N(20 * u, 4 * u); for (k = 0; k < 3; k++) { var rr = (10 + k * 11 + B.hit * 6) * u; for (var aa = -0.75; aa <= 0.75; aa += 0.5 / rr) { K.lit(mc[0] + cos(aa + N.a) * rr, mc[1] + sin(aa + N.a) * rr, ['#ffffff', '#ffc4d8', '#f0648c'][k]); if (k < 2) K.lit(mc[0] + cos(aa + N.a) * (rr - 1), mc[1] + sin(aa + N.a) * (rr - 1), ['#ffc4d8', '#f0648c'][k]); } } }
  };

  // the water spirit: a kelpie, the front half of a horse cut out of a breaking wave. Foam for a mane, a coil of current
  // for the hindquarters
  GHOST.kelpie = function (W, H, anim, i, n) {
    var B = drift(W, H, anim, i, n, { leg: 36, lean: -0.12, dive: 0.34, rear: -0.32, x: 0.46, dip: -5, glide: 0.08 }), T = B.T, u = U, k;
    var WM = K.finish(ramp('#4f9fe0'), K.GLOSS), WD = K.finish(ramp('#2f6cba'), K.GLOSS), WL = K.finish(ramp('#86caf4'), K.GLOSS), FM = ramp('#e9f6fc'), FB = ramp('#a8d6f0'), DK = ramp('#122a5a');
    var sw = B.walk ? 2 : 1, pts = [], M0 = 14; for (k = 0; k <= M0; k++) { var q = k / M0, a = 0.1 + q * 5.0, r = 25 - q * 14; pts.push([B.hip[0] + (-15 + cos(a) * r * 1.05 + sin(B.t * sw - q * 4) * 1.6 * q) * u, B.gy + (-22 + sin(a) * r * 0.82 + sin(B.t * sw - q * 4) * 1.2) * u]); }
    // the pool it rises from
    for (k = 0; k < 9; k++) K.puff(0, B.hip[0] + ((k - 4.4) * 9 + sin(B.t * sw + k) * 1.5) * u, B.gy - (2.5 + ((k * 5 + i) % 4) * 0.8) * u, (4.6 + (k % 3)) * u, k % 2 ? '#e9f6fc' : '#a8d6f0', false);
    function foreleg(far) { var s = T((far ? 14 : 8) * u, -14 * u), ph = B.t * sw + (far ? 2.4 : 0), kn = B.hurt ? T(22 * u, -8 * u) : T((B.val(25, 27, 32) + sin(ph) * 3 + (far ? 3 : 0)) * u, (B.val(-14, -30, -10) + cos(ph) * 3 - (far ? 4 : 0)) * u), hf = T((B.val(23, 21, 45) + sin(ph - 0.8) * 5 + (far ? 4 : 0)) * u, (B.val(4, -14, -4) + cos(ph - 0.8) * 3 - (far ? 4 : 0)) * u), M = far ? WD : WM, F;
      if (!far) K.Z(1); F = bone(s, kn, 18); form(F, '-5 -4, 5 -5, 6 4, 3.6 13, 3 20, -3 20, -4 12, -6 4', M, { own: true }); F = bone(kn, hf, 17); form(F, '-3 -3, 3 -3, 2.6 8, 3 16, 6 21, -5 21, -3 14, -2.6 6', M, { own: true }); form(F, '-3.6 17, 3.4 17, 7 25!, -6 25!', FM, { own: true, k: 0.6 }); tongue(F, -3, 12, 0.9, 12, 5, -3, FB); if (!far) K.Z(0); }
    foreleg(true);
    for (k = M0 - 1; k >= 0; k--) { var w0 = (26 - k * 1.6) * u, w1 = (26 - (k + 1) * 1.6) * u; K.tube(0, pts[k], pts[k + 1], w0, w1, WM); } // the coil
    for (k = 1; k < M0; k += 1) { var cp = pts[k], cd = K.ang(pts[k - 1], pts[k]), cw = (12 - k * 0.74) * u; if (k % 2) tongue(K.frame(cp[0] + cos(cd - 1.57) * cw * 0.9, cp[1] + sin(cd - 1.57) * cw * 0.9, cd - 1.57 + PI), 0, 0, -1.0 + wave(B, k * 0.5, 0.15), 10 - k * 0.3, 6, 3, k % 4 === 1 ? FM : FB); }
    var te = pts[M0], td = K.ang(pts[M0 - 1], te) - 1.57; form(K.frame(te[0], te[1], td), '-2 -2, 3 -2, 8 6, 14 16!, 3 11, -5 18!, -7 7', FB, { own: true, k: 0.5 });
    form(T, '-12 14, -17 2, -16 -12, -11 -26, -4 -34, 6 -32, 13 -24, 16 -13, 14 -2, 7 7, -2 13', WM, { k: 0.85 }); patch(T, '-20 -10, -9 -22, -7 -2, -12 18, -22 14', { tone: 1 }); fold(T, '2 -24, 8 -14, 3 -2', 2.2, 6); [[-9, -4], [-3, 6], [-12, 6]].forEach(function (q) { var s1 = T(q[0] * u, q[1] * u); K.rc(0, s1[0], s1[1], 5 * u, Math.max(1, 1.2 * u), '#a8d6f0'); });
    // neck and head
    var na = B.val(0.42, -0.02, 0.86) - B.hurt * 0.5 + (B.walk ? sin(2 * B.t - 0.8) * 0.06 : B.br * 0.03), NK = sub(T, 1 * u, -26 * u, na), N = sub(NK, 4 * u, -34 * u, B.val(0.12, 0.62, -0.3) - B.hurt * 0.2), op = mouth(B); K.Z(1);
    form(NK, '-13 10, -11 -2, -8 -16, -6 -30, -1 -40, 7 -39, 8 -28, 7 -14, 13 3, 8 11, -4 13', WM, { k: 0.85 }); patch(NK, '-16 8, -8 -14, -4 -30, 0 -20, -4 -4, -6 14', { tone: 1 });
    [[-12, 4, 1.25, 27], [-10, -6, 1.45, 31], [-8, -16, 1.65, 33], [-6, -26, 1.8, 32], [-4, -35, 1.95, 27]].forEach(function (q, j) { tongue(NK, q[0], q[1], q[2] - B.go * 0.2 + B.hit * 0.3 + wave(B, j * 0.6, 0.1), q[3], 15, 11 + wave(B, j + 1, 3), j % 2 ? FB : FM); }); // a mane of foam
    form(N, '-4 -8, 0 -15!, 4 -8', WM, { own: true }); if (op) { form(N, '9 5, 24 9, 24 ' + (11 + op * 3) + ', 10 10', DK, { own: true, k: 0.2 }); form(N, '2 8, 12 ' + (9 + op * 2) + ', 24 ' + (12 + op * 5) + ', 25 ' + (15 + op * 5) + ', 14 ' + (15 + op * 3) + ', 2 13', WM, { own: true }); }
    form(N, '-9 -3, -4 -9, 4 -9, 13 -5, 22 1, 28 5, 28 10, 23 12, 13 10, 5 12, -4 10, -9 4', WM, { own: true, k: 0.85 }); patch(N, '19 -2, 32 4, 30 14, 20 13, 17 5', { M: WL }); fold(N, '0 -6, 8 -4, 17 1', -1.6, 3); fold(N, '-2 8, 5 7, 8 1', 1.6, 4); var ns = N(25.4 * u, 5 * u); K.rc(0, ns[0], ns[1], Math.max(1, 1.8 * u), Math.max(1, 1.6 * u), '#122a5a'); if (!op) groove(N, '27 9.6, 18 8.6', 1.8, 1.4);
    eye(N, u, 4.6, -4, 3.8, 2.8, '#eafcff', '#ffffff'); form(N, '-8 -4, -7 -11, -2 -12, 4 -9, 9 -8, 3 -5.6, -2 -3', FM, { own: true, k: 0.6 }); form(N, '-4 -8, -3 -18!, 2 -9', WM, { own: true }); K.Z(0); foreleg(false);
    for (k = 0; k < 7; k++) { var f = (B.f + k / 7) % 1, dp = T((-26 + (k * 17) % 60) * u, (10 - sin(f * PI) * (34 + (k * 7) % 22)) * u); K.rc(0, dp[0], dp[1], Math.max(1, 1.7 * u), Math.max(1, 1.7 * u), k % 2 ? '#e9f6fc' : '#74bdf0'); }
    if (B.over) for (k = 0; k < 7; k++) tongue(K.frame(T(38 * u, 0)[0] + (k - 2) * 6 * u, B.gy, PI), 0, 0, (k - 3) * 0.24, 20 + (k * 7) % 16, 9, (k - 3) * 2, k % 2 ? FM : WL);
  };

  // the waterfall spirit: a ledge of rock with a pine on it, and everything below is falling water: a curtain for a body,
  // eyes shining behind it, boulders for fists
  GHOST.falls = function (W, H, anim, i, n) {
    var B = drift(W, H, anim, i, n, { leg: 38, lean: 0.03, dive: 0.22, rear: -0.14, x: 0.45, dip: -2, glide: 0.06 }), T = B.T, u = U, k;
    var ST = C.rough('#6f7a84'), SD = C.rough('#4a545f'), SL = C.rough('#8f989c'), MS = K.coat(ramp('#4f8f3c'), 1), WA = K.finish(ramp('#4a9ade'), K.GLOSS), WB = K.finish(ramp('#2f6fb8'), K.GLOSS), WL = K.finish(ramp('#9fd6f4'), K.GLOSS), FM = ramp('#eef8fc'), DK = ramp('#142c50'), WD = ramp('#6a4430'), PN = K.coat(ramp('#2f7048'), 1);
    var h1 = T.apply(null, B.key([25, 6 + wave(B, 1, 2)], [-2, -72], [44, 20]).map(function (v) { return v * u; })), h0 = T.apply(null, B.key([-27, 4 + wave(B, 2, 2)], [30, -66], [30, 16]).map(function (v) { return v * u; }));
    function fist(h, far) { var F = K.frame(h[0], h[1], far ? -0.2 : 0.2 + B.hit * 0.4); rock(F, '-12 -5!, -6 -12!, 5 -12!, 13 -5!, 13 5!, 6 12!, -6 12!, -13 5!', far ? SD : SL, { bev: 2 }); form(F, '-12 -6, -5 -13, 6 -13, 13 -6, 6 -7, 2 -3, -3 -8, -8 -3', MS, { own: true, tex: 1 }); }
    function arm(far) { var s = T((far ? -14 : 14) * u, -20 * u), h = far ? h0 : h1, m = K.mix(s, h, 0.5); m = [m[0] + (far ? -5 : 5) * u, m[1] - 7 * u]; if (!far) K.Z(1); K.tube(0, s, m, 13 * u, 12 * u, far ? WB : WA); K.tube(0, m, h, 12 * u, 9 * u, far ? WB : WA); fist(h, far); if (!far) K.Z(0); }
    arm(true); if (B.up > 0.4) arm(false);
    // the curtain, three layers of it, breaking into foam at the foot
    var gy = B.gy, lw = B.go * -7; form(T, '-19 -26!, 19 -26!, 22 -6, 21 14, ' + (24 + lw) + ' 38!, ' + (-25 + lw) + ' 38!, -22 14, -22 -6', WB, { own: true, k: 0.6 });
    [[-15, 9, 0], [-3, 11, 1], [11, 9, 2]].forEach(function (q, j) { form(T, (q[0] - q[1] / 2) + ' -25!, ' + (q[0] + q[1] / 2) + ' -25!, ' + (q[0] + q[1] * 0.6 + wave(B, j, 1.4)) + ' 4, ' + (q[0] * 1.2 + q[1] * 0.55 + lw) + ' 37!, ' + (q[0] * 1.2 - q[1] * 0.5 + lw) + ' 37!, ' + (q[0] - q[1] * 0.6 + wave(B, j, 1.4)) + ' 4', j === 1 ? WL : WA, { own: true, k: 0.7 }); });
    for (k = 0; k < 13; k++) { var fx = -20 + (k * 11) % 41, f = (B.f * 2 + (k * 0.37) % 1) % 1, p = T((fx + lw * f) * u, (-22 + f * 56) * u); K.rc(0, p[0], p[1], Math.max(1, 1.5 * u), (5 + (k % 3) * 3) * u, k % 3 ? '#cfeafa' : '#ffffff'); } // streaks racing down
    var ep = T(3 * u, -11 * u); form(T, '-7 -15, 3 -18, 15 -15, 17 -7, 8 -3, -4 -4, -9 -9', DK, { own: true, k: 0.3 }); if (!K.blink()) [[-3, -10.4], [9, -10.4]].forEach(function (q) { var e = T(q[0] * u, q[1] * u); K.rc(0, e[0] - 2 * u, e[1] - 1.4 * u, Math.max(2, 4.6 * u), Math.max(2, 3.4 * u), '#d8fbff'); K.rc(0, e[0] - 0.4 * u, e[1] - 0.6 * u, Math.max(1, 2 * u), Math.max(1, 1.8 * u), '#ffffff'); }); else K.rc(0, ep[0] - 7 * u, ep[1], 14 * u, 1, '#6fb0dc');
    if (mouth(B)) form(T, '-4 2, 3 0, 11 2, 9 ' + (6 + mouth(B) * 5) + ', 3 ' + (8 + mouth(B) * 5) + ', -3 6', DK, { own: true, k: 0.3 });
    // the ledge
    var L = sub(T, 0, -26 * u, B.val(0, -0.08, 0.1) + B.late * 0.01); rock(L, '-28 1!, -31 -8!, -22 -16!, -6 -19!, 12 -18!, 27 -12!, 31 -3!, 24 5!, 10 3!, 4 8!, -6 4!, -18 7!', ST, { bev: 2 }); rock(L, '12 -1!, 26 -5!, 30 -1!, 23 7!, 14 5!', SL, { bev: 1.4 }); groove(L, '-20 -14, -15 -4, -20 4', 2.4, 1.6); groove(L, '2 -17, 6 -6, 1 2', 2.4, 1.6);
    form(L, '-31 -6, -24 -16, -8 -21, 12 -20, 28 -12, 32 -4, 26 -7, 22 -1, 16 -9, 10 -4, 4 -12, -3 -5, -9 -12, -15 -3, -20 -10, -26 -1', MS, { own: true, tex: 1, k: 0.7 });
    var P = sub(L, -11 * u, -17 * u, wave(B, 0.6, 0.05) + B.hit * -0.25 + B.up * 0.12); form(P, '-1.8 2, 1.8 2, 1.4 -12, -1 -12', WD, { own: true }); [[0, 13], [-8, 11], [-15, 8.4], [-21, 5.4]].forEach(function (q) { form(P, '0 ' + (q[0] - 14) + '!, ' + q[1] + ' ' + (q[0] - 2) + '!, 3 ' + (q[0] - 3.6) + ', ' + -q[1] + ' ' + (q[0] - 1) + '!, ' + -q[1] * 0.4 + ' ' + (q[0] - 8), PN, { own: true, k: 0.6 }); }); // the pine
    B0.leaf(L, u, 14, -17, -2.6, 9, ramp('#6fae48')); B0.leaf(L, u, 17, -16, -1.9, 9, ramp('#4f8f3c'));
    // foam at the foot
    for (k = 0; k < 8; k++) { var a = k - 3.5, c = [B.hip[0] + (a * 7.6 + lw) * u, gy - (4 + ((k * 3 + i) % 4) * 1.6) * u]; K.puff(0, c[0], c[1], (5 + (k % 3)) * u, k % 2 ? '#eef8fc' : '#c4e4f6', false); }
    if (B.up <= 0.4) arm(false);
    if (B.over) { K.dust(0, h1[0], gy - 1, 10, Math.max(1, u * 1.6), '#c4e4f6'); for (k = 0; k < 6; k++) tongue(K.frame(h1[0] + (k - 2) * 7 * u, gy, PI), 0, 0, (k - 2.5) * 0.25, 18 + (k * 7) % 14, 8, (k - 2.5) * 2, k % 2 ? FM : WL); K.slash(T(8 * u, -22 * u), K.dst(T(8 * u, -22 * u), h1) + 10 * u, -2, K.ang(T(8 * u, -22 * u), h1), 14 * u, ['#ffffff', '#cfeafa', '#74bdf0', '#2f6fb8']); }
  };

  // the fire elemental: a bonfire that got up. Charred logs for limbs, an iron grate for ribs, and above it a head of
  // flame with a crown of tongues; both logs come down burning
  GHOST.pyre = function (W, H, anim, i, n) {
    var B = drift(W, H, anim, i, n, { leg: 34, lean: 0.16, dive: 0.4, rear: -0.3, x: 0.43, dip: -4, glide: 0.12 }), T = B.T, u = U, k;
    var F3 = [soft('#e2452a'), soft('#ff9330'), soft('#ffe27a')], CH = K.lined(K.coat(fin('#4a343a', K.SKIN), 6), '#ff7a2c'), CD = K.lined(K.coat(fin('#33262f', K.SKIN), 6), '#c8432e'), EM = glow('#ff8a34'), IR = fin('#5a5468', K.METAL), HT = glow('#fff0b0');
    var up = PI, h1 = T.apply(null, B.key([33, -8 + wave(B, 1, 1.5)], [-12, -70], [46, 6]).map(function (v) { return v * u; })), h0 = T.apply(null, B.key([-22, -4 + wave(B, 2, 1.5)], [16, -72], [36, -2]).map(function (v) { return v * u; }));
    var G2 = sub(T, 0, 0, -B.lean - B.go * 0.12 + PI); // flames stand up whatever the body does
    fire(G2, B, [[-9, -8, 0.28 + B.go * 0.25, 58, 24, -8], [5, -10, 0.02, 66, 26, 4], [15, -4, -0.3, 44, 18, 6]], F3, 1);
    function log(p, q, w, M, far, len) { // a burnt log: bark, a glowing cut end, cracks alight
      var F = bone(p, q, len); form(F, -w + ' 0!, ' + w * 0.9 + ' -1!, ' + w * 1.1 + ' ' + len * 0.4 + ', ' + w + ' ' + len + '!, ' + -w * 0.9 + ' ' + (len + 1) + '!, ' + -w * 1.15 + ' ' + len * 0.6, M, { own: true, up: 1, k: 0.9 }); form(F, -w * 0.9 + ' ' + (len - 1) + ', 0 ' + (len - 2.6) + ', ' + w * 0.95 + ' ' + (len - 1) + ', 0 ' + (len + 2.6), EM, { own: true, k: 0.3 }); var c = F(0, len * u); K.rc(0, c[0] - w * 0.3 * u, c[1] - 0.8 * u, w * 0.7 * u, Math.max(1, 1.6 * u), '#fff0b0');
      [[0.2, 0.3], [0.5, -0.4], [0.72, 0.2]].forEach(function (g, j) { var a = F(g[1] * w * u, len * g[0] * u), b = F((g[1] + 0.35) * w * u, len * (g[0] + 0.16) * u); K.line(0, a, b, j % 2 ? '#ff8a34' : '#ffc05a'); }); return F;
    }
    function arm(far) {
      var s = T((far ? -9 : 9) * u, -36 * u), h = far ? h0 : h1, el = K.ik(s, h, 21 * u, 21 * u, far ? -1 : 1), M = far ? CD : CH; if (!far) K.Z(1);
      log(s, el, 5, M, far, 21); var F = log(el, h, 6.4, M, far, 24), hp = F(0, 25 * u), Q = K.frame(hp[0], hp[1], PI + (B.over ? 0.8 : 0)); fire(Q, B, [[-4, -4, 0.2, 19, 11, -3], [3, -4, -0.14, 23, 12, 3], [0, -4, 0, 15, 13, 0]], F3, { pow: 1 + B.up * 0.5 }); if (!far) K.Z(0); return F;
    }
    arm(true); if (B.up > 0.4) arm(false);
    // legs that never touch the ground: two short logs and falling embers
    log(T(-8 * u, 0), T((-13 - B.go * 7 + wave(B, 1.4, 2)) * u, 26 * u), 5, CD, true, 26); log(T(7 * u, 1 * u), T((8 - B.go * 7 + wave(B, 0.4, 2)) * u, 29 * u), 5.4, CH, false, 28);
    // the belly: a fire in an iron basket
    form(T, '-15 -36, -4 -41, 10 -40, 18 -32, 18 -16, 12 -2, 0 4, -11 -1, -17 -14', soft('#ff8a34'), { own: true, k: 0.6 }); form(T, '-7 -30, 3 -33, 12 -27, 12 -14, 4 -4, -5 -8, -10 -18', soft('#ffd05a'), { own: true, k: 0.5 }); form(T, '-1 -24, 5 -25, 8 -18, 4 -10, -1 -12', soft('#fff6cc'), { own: true, k: 0.4 });
    [[-38, 17, 18], [-26, 20, 21], [-14, 18, 19], [-3, 12, 13]].forEach(function (q) { form(T, -q[1] + ' ' + (q[0] + 1) + '!, -4 ' + (q[0] - 1.4) + ', 8 ' + (q[0] - 1) + ', ' + q[2] + ' ' + (q[0] + 2) + '!, ' + q[2] + ' ' + (q[0] + 5.2) + '!, 8 ' + (q[0] + 2.6) + ', -4 ' + (q[0] + 2) + ', ' + -q[1] + ' ' + (q[0] + 4.4) + '!', IR, { own: true, bev: 1.3 }); }); [[-12, -9], [1, 1], [13, 9]].forEach(function (q) { form(T, (q[0] - 1.6) + ' -38!, ' + (q[0] + 1.6) + ' -38!, ' + (q[1] + 1.4) + ' 2!, ' + (q[1] - 1.4) + ' 2!', IR, { own: true, bev: 1.2 }); });
    // the head: nothing but fire and a charred jaw
    var N = sub(T, 7 * u, -46 * u, B.val(0.02, -0.25, 0.2) - B.hurt * 0.4), op = mouth(B); K.Z(1); var Q = sub(N, 0, -2 * u, PI - N.a);
    fire(Q, B, [[10, -2, 0.55 + B.go * 0.2, 27, 11, -5], [5, 2, 0.3, 36, 13, -4], [-1, 4, 0.04, 42, 14, 2], [-7, 2, -0.24, 30, 11, 4]], F3, { pow: 1 + B.up * 0.25 });
    form(N, '-11 -4, -6 -14, 4 -16, 13 -10, 15 -1, 10 7, 0 9, -9 5', soft('#ffb040'), { own: true, k: 0.7 }); form(N, '-8 4!, 0 3!, 8 ' + (3 + op * 4) + '!, 16 ' + (op * 5 + 1) + '!, 15 ' + (7 + op * 6) + '!, 5 ' + (12 + op * 5) + '!, -6 11!', CH, { own: true, bev: 1.6 }); B0.teeth(N, u, 4, 2.6 + op * 3, 14, 0.6 + op * 4, 3, -3.4, '#ffe9a0');
    form(N, '-6 -11!, 4 -7!, 4.6 -2!, -2 -3!', soft('#7a1220'), { own: true, k: 0.2 }); form(N, '8 -6.6!, 16.4 -11!, 15.4 -4!, 9.4 -2!', soft('#7a1220'), { own: true, k: 0.2 }); [[-0.6, -6.4], [10.4, -6.6]].forEach(function (q) { if (!K.blink()) { var e = N(q[0] * u, q[1] * u); K.rc(0, e[0], e[1], Math.max(2, 3 * u), Math.max(2, 3 * u), '#fff6cc'); } }); K.Z(0);
    if (B.up <= 0.4) arm(false);
    for (k = 0; k < 9; k++) { var f = (B.f + k / 9) % 1, p = T((-26 + (k * 19) % 56 + sin(B.t + k) * 3) * u, (12 - f * 118) * u); K.lit(p[0], p[1], f < 0.4 ? '#ffe27a' : f < 0.75 ? '#ff9330' : '#c8432e'); }
    if (B.over) { K.slash(T(4 * u, -38 * u), K.dst(T(4 * u, -38 * u), h1) + 12 * u, -2.2, K.ang(T(4 * u, -38 * u), h1), 17 * u, ['#fffbe0', '#ffe27a', '#ff9330', '#e2452a']); fire(K.frame(h1[0], B.gy, PI), B, [[-14, 0, -0.5, 18, 10, 4], [-5, 0, -0.15, 28, 13, 2], [6, 0, 0.15, 26, 12, -2], [15, 0, 0.5, 17, 9, -4]], F3, 1); }
  };

  // the tornado: a funnel of wind with a storm for shoulders, everything it tore loose still going round: fence boards, a
  // cartwheel, leaves
  GHOST.twister = function (W, H, anim, i, n) {
    var B = drift(W, H, anim, i, n, { leg: 4, lean: 0.04, dive: 0.14, rear: -0.08, x: 0.46, dip: 0, glide: 0.1 }), u = U, k, sp = B.walk ? 2 : 1;
    var W1 = ramp('#c4d2de'), W2 = ramp('#8fa4bc'), W3 = ramp('#5f7596'), W4 = ramp('#3c4b70'), DK = ramp('#1c2444'), WD = K.coat(fin('#9a6c46', K.SKIN), 6), GR = ramp('#6fae48'), IR = fin('#6a7488', K.METAL);
    var R0 = [4, 7, 10, 14, 19, 25, 31, 35], N0 = R0.length, pw = 1 + B.up * 0.12 + B.hit * 0.22; function at(k2) { var q = k2 / (N0 - 1); return [B.hip[0] + (sin(B.t * sp - q * 3.4) * (3 + q * 3) + (B.lean + B.go * 0.1) * q * 80) * u, B.gy - (4 + q * 74) * u]; }
    function thing(k2, far) { // debris on its orbit: in front for half the turn
      var a = B.t * sp + k2 * 1.7, r = 26 + (k2 * 9) % 22, y = 18 + (k2 * 23) % 60; if ((sin(a) < 0) !== far) return; var c = [B.hip[0] + (cos(a) * r * pw + (B.hit * 14)) * u, B.gy - (y + sin(a) * 6) * u], F = K.frame(c[0], c[1], a * 1.3 + k2);
      if (k2 % 4 === 0) { form(F, '-3.4 -13!, 0 -16!, 3.4 -13!, 3.2 12!, -3.2 12!', WD, { own: true, bev: 1.3 }); K.rc(0, F(0, -8 * u)[0], F(0, -8 * u)[1], 1, 1, '#33262f'); } else if (k2 % 4 === 1) { for (var j = 0; j < 8; j++) K.tube(0, F(cos(j * 0.785) * 8 * u, sin(j * 0.785) * 8 * u), F(cos(j * 0.785 + 0.785) * 8 * u, sin(j * 0.785 + 0.785) * 8 * u), 3 * u, 3 * u, WD); K.line(0, F(-7 * u, 0), F(7 * u, 0), '#7a5638'); K.line(0, F(0, -7 * u), F(0, 7 * u), '#7a5638'); } else B0.leaf(F, u, 0, -5, 0, 11, k2 % 4 === 2 ? GR : ramp('#c8a03c'));
    }
    for (k = 0; k < 6; k++) thing(k, true);
    for (k = 0; k < 9; k++) K.puff(0, B.hip[0] + ((k - 4) * 6 + sin(B.t * 2 + k) * 2) * u, B.gy - (2 + (k * 5 + i) % 4) * u, (3 + k % 3) * u, k % 2 ? '#b8a68c' : '#8f8070', true); // dust at its foot
    // rings from the ground up: the far lip of each dark, the near side in bands of wind that run round it
    for (k = 0; k < N0; k++) {
      var c = at(k), r = R0[k] * pw, h = 5.6 + k * 1.2, F = K.frame(c[0], c[1], B.lean * 0.6 + sin(B.t * sp - k * 0.6) * 0.07), M = [W2, W1, W2, W1, W2, W1, W3, W2][k];
      form(F, -r + ' -1, ' + -r * 0.6 + ' ' + -h * 0.75 + ', 0 ' + -h + ', ' + r * 0.6 + ' ' + -h * 0.75 + ', ' + r + ' -1, 0 1', W4, { own: true, k: 0.3 });
      form(F, -r * 1.02 + ' -2!, ' + -r * 0.7 + ' ' + h * 0.35 + ', 0 ' + h * 0.75 + ', ' + r * 0.75 + ' ' + h * 0.3 + ', ' + r * 1.1 + ' -3!, ' + r * 0.86 + ' ' + (h * 0.8) + ', ' + r * 0.2 + ' ' + h * 1.45 + ', ' + -r * 0.6 + ' ' + h * 1.1 + ', ' + -r * 0.95 + ' ' + h * 0.4, M, { own: true, k: 0.7 });
      var ph = (B.f * sp * 2 + k * 0.37) % 1; for (var j2 = 0; j2 < 2; j2++) { var q = (ph + j2 * 0.5) % 1, xx = (-1 + q * 2) * r * 0.86, ln = 0.35 * r; groove(F, (xx - ln / 2) + ' ' + (h * 0.95 - Math.abs(xx) / r * h * 0.7) + ', ' + (xx + ln / 2) + ' ' + (h * 0.95 - Math.abs(xx + ln / 2) / r * h * 0.7), -1.8, 1.8); }
    }
    // the storm on top, and in it a face
    var T = K.frame(at(N0 - 1)[0], at(N0 - 1)[1], B.lean + B.val(0, -0.1, 0.1)); K.Z(1);
    form(T, '-39 2, -45 -7, -38 -17, -26 -18, -20 -28, -6 -31, 4 -26, 15 -31, 27 -25, 30 -16, 41 -13, 44 -3, 34 5, 18 4, 6 10, -8 5, -22 9', W3, { own: true, k: 0.8 }); form(T, '-30 -8, -26 -18, -14 -26, 0 -25, 12 -28, 24 -20, 27 -11, 16 -13, 8 -8, -4 -14, -14 -7', W1, { own: true, k: 0.8 }); form(T, '-40 -2, -30 -9, -18 -4, -8 -8, 4 -2, 16 -7, 30 -8, 42 -5, 34 4, 18 3, 6 9, -8 4, -22 8, -34 5', W2, { own: true, k: 0.8 });
    if (!K.blink()) { form(T, '-1 -8!, 10 -4!, 8 1!, 1 0!', DK, { own: true, k: 0.3 }); form(T, '16 -3!, 28 -9!, 27 -2!, 19 1!', DK, { own: true, k: 0.3 }); [[3, -4.6], [20, -4.6]].forEach(function (q) { var e = T(q[0] * u, q[1] * u); K.rc(0, e[0], e[1], Math.max(2, 4 * u), Math.max(2, 3 * u), '#fff3a0'); }); } else K.rc(0, T(0, -3 * u)[0], T(0, -3 * u)[1], 26 * u, 1, '#1c2444');
    var op = mouth(B); if (op) form(T, '5 5!, 13 2!, 23 4!, 21 ' + (7 + op * 6) + '!, 13 ' + (10 + op * 7) + '!, 7 ' + (8 + op * 6) + '!', DK, { own: true, k: 0.3 }); K.Z(0);
    if ((i + (B.up ? 1 : 0)) % 3 === 0 || B.hit > 0.5) K.bolt(0, T(-24 * u, 6 * u), [B.hip[0] + (B.hit ? 40 : -22) * u, B.gy - (B.hit ? 2 : 24) * u], 7, i);
    for (k = 0; k < 6; k++) thing(k, false);
    if (B.over) for (k = 0; k < 4; k++) K.slash([B.hip[0] + 6 * u, B.gy - (20 + k * 17) * u], (30 + k * 7) * u, -0.9, 0.7, 6 * u, ['#ffffff', '#dbe6f0', '#a8bad0']);
  };
});
