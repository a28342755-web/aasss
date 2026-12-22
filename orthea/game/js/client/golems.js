// Golems: each is built round one idea (a gatehouse, a geode, an iceberg, a cairn, a wound-up toy ...) and cut from
// outlines drawn by hand (client/creature.js, "drawn forms"), on the skeleton of client/giants.js. Stone parts are masses
// of their own with a chiselled bevel, so joints read as gaps between blocks. Units: hundredths of the height.
(function () {
  var K = O.creature.kit, B0 = K.body, form = K.form, fold = K.fold, groove = K.groove, patch = K.patch, bone = K.bone, sub = K.sub, ramp = K.ramp, fin = B0.fin, eye = B0.eye, mouth = B0.mouth, sin = Math.sin, cos = Math.cos, PI = Math.PI;
  function glow(c) { return K.finish(ramp(c), K.GLOW); }
  function rough(c) { return K.coat(fin(c, K.STONE), 3); }
  function smooth(c) { return K.coat(fin(c, K.STONE), 0); }
  // a block of stone, metal or ice: its own mass, a hard bevel
  function rock(F, d, M, o) { o = o || {}; o.own = true; if (!o.k) o.bev = o.bev || Math.max(1.4, G() * 3); return form(F, d, M, o); }
  function G() { return U; } var U = 1; // pixels per hundredth in this frame
  // a cut stone or crystal: the block, then its facets, each [outline, tone] or [outline, material]
  function gem(F, d, M, fs, o) { rock(F, d, M, o || { bev: 1.2 }); (fs || []).forEach(function (f) { patch(F, f[0], typeof f[1] === 'number' ? { tone: f[1] } : { M: f[1] }); }); }
  function shard(F, x, y, a, l, M, w) { w = (w || 0.2) * l; gem(sub(F, x * U, y * U, a), -w + ' 2!, ' + -w * 1.05 + ' ' + -l * 0.55 + '!, 0 ' + -l + '!, ' + w + ' ' + -l * 0.62 + '!, ' + w * 0.9 + ' 2!', M, [['0 ' + -l + ', ' + w * 0.15 + ' 3, ' + w * 1.4 + ' 3, ' + w * 1.4 + ' ' + -l * 0.7, 1], [-w * 1.4 + ' ' + -l * 0.6 + '!, 0 ' + -l + '!, ' + -w * 0.45 + ' ' + -l * 0.4 + '!, ' + -w * 0.5 + ' 3!, ' + -w * 1.4 + ' 3!', -1]]); }
  function rivet(F, x, y, c) { var p = F(x * U, y * U), r = Math.max(1, Math.round(1.4 * U)); K.rc(0, p[0], p[1], r, r, c || '#e8edf6'); if (U > 0.7) K.rc(0, p[0], p[1] + r, r, 1, '#2a2c3a'); }
  function smoke(B, p, c1, c2, m) { for (var k = 0; k < (m || 4); k++) { var f = ((B.f + k / (m || 4)) % 1), x = p[0] - f * 9 * U + sin(k * 2.1 + B.t) * 2 * U, y = p[1] - f * 26 * U; K.puff(0, x, y, (1.6 + f * 3.4) * U, k % 2 ? c1 : c2, f > 0.4); } }
  // legs and arms as chains of blocks: o gives the outline of every link in its own bone frame
  function leg(B, far, o) {
    var hp = B.T((far ? -(o.gap || 6) : o.gap || 6) * U, (o.up || 1) * U), ft = B0.foot(B, far, o.base === undefined ? 2 : o.base, o.stride || 20, o.lift || 6, o.wide), an = [ft[0] - U, ft[1] - ((o.heel || 6) + ft[2] * 2) * U], kn = K.ik(hp, an, o.len[0] * U, o.len[1] * U, o.bend || -1), M = far ? o.mb : o.m, F;
    F = bone(hp, kn, o.len[0]); (o.piece || rock)(F, o.thigh, M); F = bone(kn, an, o.len[1]); (o.piece || rock)(F, o.shin, o.m2 && !far ? o.m2 : M); if (o.knee) rock(F, o.knee, far ? o.mb : o.mk || M);
    F = K.frame(an[0], an[1], ft[2] * 0.4); (o.piece || rock)(F, o.foot, far ? o.mb : o.mf || M); return { an: an, kn: kn, F: F };
  }
  function arm(B, sh, h, far, o) {
    var el = K.ik(sh, h, o.len[0] * U, o.len[1] * U, o.bend || 1), M = far ? o.mb : o.m, F, E;
    E = bone(sh, el, o.len[0]); if (o.upper) (o.piece || rock)(E, o.upper, M); F = bone(el, h, o.len[1]); (o.piece || rock)(F, o.fore, far ? o.mb : o.m2 || M); if (o.elbow) rock(K.frame(el[0], el[1], F.a), o.elbow, far ? o.mb : o.me || M);
    return { el: el, U: E, F: F };
  }
  function blockFist(h, a, M, s) { var F = K.frame(h[0], h[1], a); s = s || 1; function P(d) { return d.replace(/-?[\d.]+/g, function (v) { return v * s; }); } rock(F, P('-9 -7!, 3 -9!, 10 -6!, 11 2!, 8 9!, -4 10!, -10 5!'), M); groove(F, P('11 -2.6, 3 -2.6'), 2.8, 1.6); groove(F, P('11.4 2, 3 2'), 2.8, 1.6); groove(F, P('9 6, 3 6'), 2.4, 1.5); return F; }
  function slam(B, c, e, cols, dustc, w) { var a = K.ang(c, e); K.slash(c, K.dst(c, e) + 9 * U, -2.1, a, (w || 14) * U, cols); K.dust(0, e[0], B.gy - 1, 11, Math.max(1, U * 1.6), dustc); }
  var GOLEM = {};
  var KIND = [[/브로큰/, 'broken'], [/글레이셜/, 'glacial'], [/썬 파이어/, 'sun'], [/오닉스/, 'onyx'], [/디펙트/, 'defect'], [/스미스/, 'forge'], [/록키 가드/, 'cairn'], [/프리즘/, 'prism'], [/레이크/, 'lake'], [/결정의/, 'geode'], [/고대 오토마톤/, 'antique'], [/^가드 골렘/, 'gate']];
  var old = K.draw.golem;
  K.draw.golem = function (x, P, W, H, anim, i, n) { U = H / 100; for (var k = 0; k < KIND.length; k++) if (KIND[k][0].test(P.name || '')) return GOLEM[KIND[k][1]](W, H, anim, i, n, P); return old(x, P, W, H, anim, i, n); };

  // the guard golem: a gatehouse that stands up. Battlements for shoulders, a barred rune gate in the chest, a slit of a
  // helm sunk behind the parapet, square pillars for arms
  GOLEM.gate = function (W, H, anim, i, n) {
    var B = B0.pose(W, H, anim, i, n, { leg: 25, lean: 0.03, dive: 0.32, rear: -0.18, x: 0.44, dip: 2 }), T = B.T, u = U, k;
    var ST = rough('#8b93a4'), SD = rough('#5e6579'), SL = smooth('#a8b0be'), IR = fin('#5a6478', K.METAL), RN = glow('#5fe0d8'), DK = ramp('#1a2030');
    var L = { len: [13, 12], m: ST, mb: SD, gap: 9, wide: 8, stride: 18, heel: 7, thigh: '-10 -6!, 10 -6!, 11 12!, -11 12!', shin: '-9 -3!, 9 -3!, 10 9!, -10 9!', foot: '-11 -5!, 9 -5!, 15 0!, 15 7!, -12 7!' };
    var h1 = B.at(B.hurt ? [20, -34] : B.key([25 + (B.walk ? -sin(B.t) * 5 : 0), -17 + B.late * 0.4], [-8, -96], [52, -13])), h0 = B.at(B.hurt ? [40, -40] : B.key([38 + (B.walk ? sin(B.t) * 5 : 0), -19 + B.late * 0.4], [20, -92], [46, -12]));
    function limb(far) {
      if (!far) K.Z(1); var A = arm(B, T(far ? 7 * u : -2 * u, -41 * u), far ? h0 : h1, far, { len: [23, 24], m: ST, mb: SD, upper: '-8 -8!, 8 -8!, 8 24!, -8 24!', fore: '-10 -3!, 10 -3!, 12 20!, -12 20!' });
      rock(A.F, '-12.4 2!, 12.4 2!, 12.8 7!, -12.8 7!', IR); if (!far) { rivet(A.F, -8, 4.4); rivet(A.F, 6, 4.4); [['-4 10, 4 10, 4 12, -4 12'], ['-1 12, 1 12, 1 17, -1 17']].forEach(function (d) { rock(A.F, d[0], RN, { bev: 1 }); }); }
      blockFist(far ? h0 : h1, A.F.a, far ? SD : SL, 1.22); if (!far) K.Z(0);
    }
    leg(B, true, L); if (B.up > 0.4) limb(false); limb(true);
    // the helm behind the parapet
    var N = sub(T, 8 * u, -52 * u, B.val(0, -0.1, 0.12) - B.hurt * 0.2); rock(N, '-10 6!, -10 -8!, -4 -14!, 7 -14!, 13 -8!, 13 6!', SL); rock(N, '-2 -7!, 14 -7!, 14 -2.6!, -2 -2.6!', DK, { bev: 1 }); if (!K.blink()) { var ey = N(5 * u, -5.8 * u); K.rc(0, ey[0], ey[1], Math.max(2, 5 * u), Math.max(1, 2.2 * u), '#8ff6ee'); K.rc(0, ey[0] + 1.4 * u, ey[1], Math.max(1, 2 * u), Math.max(1, 1.6 * u), '#ffffff'); }
    rock(T, '-15 -8!, 16 -8!, 17 4!, 9 8!, -9 8!, -16 4!', SD);
    rock(T, '-22 -47!, 24 -48!, 26 -30!, 23 -9!, 15 -3!, -14 -3!, -21 -10!, -24 -30!', ST); groove(T, '-23 -36, -3 -36', 2.2, 1.4); groove(T, '-22 -22, -4 -22', 2.2, 1.4); groove(T, '-12 -36, -12 -22', 2.2, 1.4); groove(T, '-16 -47, -16 -36', 2.2, 1.4); groove(T, '-17 -22, -17 -8', 2.2, 1.4); groove(T, '-7 -22, -7 -6', 2, 1.4); // courses of masonry
    rock(T, '3 -6!, 2 -26!, 6 -34, 12 -37, 18 -34, 22 -26!, 22 -7!', SL); rock(T, '6 -7!, 5.4 -25!, 8 -31, 12 -33.4, 16 -31, 19 -25!, 19 -8!', DK, { bev: 1 });
    rock(T, '11 -28!, 13.6 -28!, 13.6 -10!, 11 -10!', RN, { bev: 1 }); rock(T, '7.6 -22!, 17 -22!, 17 -19.6!, 7.6 -19.6!', RN, { bev: 1 }); rock(T, '8.6 -14.6!, 16 -14.6!, 16 -12.4!, 8.6 -12.4!', RN, { bev: 1 }); // the rune gate
    rock(T, '-25 -44!, 25 -45!, 26 -40!, -25 -39!', IR); for (k = 0; k < 5; k++) rivet(T, -20 + k * 10, -42.6);
    leg(B, false, L); if (B.up <= 0.4) limb(false);
    K.Z(1); var Q = sub(T, -4 * u, -44 * u, B.up * -0.2 + B.hit * 0.1); rock(Q, '-17 4!, -18 -9!, 15 -9!, 14 4!, 6 9!, -9 9!', SL); [-17, -5.6, 5.8].forEach(function (q) { rock(Q, q + ' -7!, ' + q + ' -17!, ' + (q + 8) + ' -17!, ' + (q + 8) + ' -7!', ST); }); groove(Q, '-14 -2, 12 -2', 2, 1.4); K.Z(0); // battlements
    if (B.over) slam(B, T(-2 * u, -40 * u), h1, ['#ffffff', '#d8f6f4', '#8fd8d4', '#6f88a0'], '#8b93a4');
  };

  // the guardian of crystals: a boulder split open like a geode. Raw rock outside, a blaze of crystal within; it walks on
  // its knuckles under a ridge of shards and one arm is all blade
  GOLEM.geode = function (W, H, anim, i, n) {
    var B = B0.pose(W, H, anim, i, n, { leg: 27, lean: 0.5, dive: 0.2, rear: -0.5, x: 0.4, dip: -3 }), T = B.T, u = U, k;
    var ST = rough('#6d6480'), SD = rough('#484258'), SL = rough('#877d9a'), C1 = fin('#e85ac0', K.GLOSS), C2 = fin('#b04ae0', K.GLOSS), C3 = fin('#ff9ae0', K.GLOSS), CD = fin('#7a2f8e', K.GLOSS), CO = glow('#ff8ae0');
    var L = { len: [15, 13], m: ST, mb: SD, gap: 7, wide: 8, stride: 18, thigh: '-11 -5!, 1 -11!, 12 -5!, 11 9!, 6 15!, -7 15!, -12 6!', shin: '-8 -4!, 8 -4!, 9 6!, 7 11!, -8 11!, -10 4!', foot: '-9 -4!, 3 -7!, 11 -3!, 16 2!, 15 6!, -10 6!' };
    var st = B.walk ? K.step(B.f + 0.2, 0, 18, 7, 0) : [0, 0], s2 = B.walk ? K.step(B.f + 0.7, 0, 18, 7, 0) : [0, 0];
    var h1 = B.at(B.hurt ? [28, -30] : B.key([34 + st[0], -11 + st[1]], [-10, -104], [56, -24])), h0 = B.at(B.hurt ? [46, -36] : B.key([50 + s2[0], -10 + s2[1]], [40, -52], [40, -11]));
    leg(B, true, L);
    [[-26, -36, -1.0, 20], [-20, -46, -0.62, 27], [-10, -53, -0.25, 34], [1, -54, 0.1, 26], [10, -50, 0.42, 18]].forEach(function (q, j) { shard(T, q[0], q[1], q[2] - 0.12, q[3] + (B.idle ? B.br * 0.4 : 0), [C2, C1, C3, C1, C2][j], 0.2); }); // the ridge
    var A = arm(B, T(2 * u, -40 * u), h0, true, { len: [22, 22], m: ST, mb: SD, upper: '-8 -5!, 0 -9!, 8 -5!, 8 10!, 6 22!, -7 22!, -9 8!', fore: '-8 -4!, 2 -7!, 10 -2!, 12 9!, 9 19!, -8 20!, -11 8!' }); blockFist(h0, 0.05, SD, 1.05);
    rock(T, '-12 3!, -19 -8!, -23 -22!, -27 -36!, -18 -50!, -4 -56!, 12 -52!, 22 -42!, 24 -28!, 19 -12!, 12 0!, 0 6!', ST); groove(T, '-22 -30, -12 -34, -4 -46', 2.6, 1.6); groove(T, '-18 -12, -9 -18, -10 -32', 2.4, 1.5);
    rock(T, '-2 -6!, -5 -20!, 0 -36!, 9 -41!, 20 -34!, 21 -20!, 13 -6!, 5 -2!', CD, { bev: 1.6 }); // the hollow, lined with crystal
    [[2, -10, 0.5, 12], [15, -13, -0.7, 12], [4, -31, 2.3, 11], [16, -29, -2.4, 10], [0, -20, 1.4, 11]].forEach(function (q, j) { shard(T, q[0], q[1], q[2], q[3], j % 2 ? C1 : C2, 0.24); }); var c = T(9 * u, -20 * u), pr = 5.2 + (B.idle ? B.br * 0.7 : 0) + B.up * 2; form(K.frame(c[0], c[1], 0.4), '0 ' + -pr * 1.4 + '!, ' + pr + ' 0!, 0 ' + pr * 1.4 + '!, ' + -pr + ' 0!', CO, { own: true });
    leg(B, false, L);
    // head: a hood of rock over a crystal face
    var N = sub(T, 19 * u, -44 * u, B.val(-0.42, 0.24, -0.2) - B.hurt * 0.4), op = mouth(B); K.Z(1);
    shard(N, -2, -12, -0.7, 14, C2, 0.22); shard(N, 4, -13, -0.2, 11, C1, 0.24); rock(N, '-3 -6!, 10 -8!, 15 0!, 13 8!, 7 13!, -2 9!', CD, { bev: 1.4 }); if (op) rock(N, '4 7!, 13 6!, 11 ' + (10 + op * 4) + '!, 5 ' + (11 + op * 4) + '!', CO, { bev: 1 });
    rock(N, '-11 5!, -12 -8!, -4 -15!, 8 -15!, 16 -8!, 16 -4!, 5 -5!, 2 2!, 3 9!, -4 12!', SL); eye(N, u, 7, -2.6, 3.4, 2, '#ffb0ee', '#ffffff'); K.Z(0);
    // the blade arm
    K.Z(1); var sh = T(-4 * u, -42 * u); A = arm(B, sh, h1, false, { len: [24, 22], m: ST, mb: SD, upper: '-10 -4!, 0 -10!, 10 -5!, 10 10!, 7 24!, -8 24!, -11 9!', fore: '-10 -5!, 2 -9!, 11 -3!, 12 7!, 7 14!, -8 14!, -12 5!' });
    var F = A.F; gem(F, '-7 8!, 7 8!, 10 20!, 6 38!, 0 48!, -5 34!, -9 20!', C1, [['0 48, 1 8, 12 8, 12 22, 7 40', 1], ['-9 8!, -3 8!, -4 26!, 0 48!, -8 36!, -12 20!', -1]], { bev: 1.2 }); shard(F, -8, 10, -2.6, 13, C2, 0.24); shard(F, 9, 9, 2.5, 11, C3, 0.24);
    rock(sub(T, -4 * u, -43 * u, 0), '-14 4!, -14 -6!, -6 -14!, 6 -13!, 13 -5!, 12 5!, 2 9!, -8 9!', SL); shard(T, -8, -53, -0.45, 14, C3, 0.24); shard(T, 0, -55, 0.02, 17, C1, 0.24); K.Z(0);
    for (k = 0; k < 5; k++) { var p = T((-18 + k * 9 + sin(B.t + k) * 2) * u, (-70 - (k * 7) % 12 + cos(B.t + k * 2) * 2) * u); K.lit(p[0], p[1], k % 2 ? '#ffd8f6' : '#ff8ae0'); }
    if (B.over) { var e = F(0, 44 * u); K.slash(sh, K.dst(sh, e) + 3 * u, -2.2, K.ang(sh, e), 15 * u, ['#ffffff', '#ffd8f6', '#ff8ae0', '#b04ae0']); for (k = 0; k < 7; k++) shard(K.frame(e[0] + (k * 8 - 22) * u, B.gy, 0), 0, 0, (k - 3) * 0.17, 12 + (k * 5) % 9, k % 2 ? C1 : C2, 0.22); }
  };

  // the glacial golem: an iceberg on legs. Snow on its back, a dead king's sword frozen inside its chest, icicles for a beard
  GOLEM.glacial = function (W, H, anim, i, n) {
    var B = B0.pose(W, H, anim, i, n, { leg: 23, lean: 0.24, dive: 0.34, rear: -0.34, x: 0.42, dip: 2 }), T = B.T, u = U, k;
    var IC = fin('#7cc4ea', K.GLOSS), ID = fin('#4a8cc4', K.GLOSS), IL = fin('#b4e6fa', K.GLOSS), DP = fin('#2f5f9e', K.GLOSS), SN = ramp('#eef6fc'), SW = fin('#8a96ae', K.METAL), GD = fin('#d8a23c', K.METAL);
    function ice(F, d, M) { rock(F, d, M, { bev: Math.max(1.2, 2 * u) }); }
    var L = { len: [12, 11], piece: ice, m: IC, mb: ID, gap: 8, wide: 9, stride: 18, thigh: '-11 -5!, 0 -9!, 12 -5!, 10 13!, -9 13!', shin: '-9 -3!, 9 -3!, 11 9!, -10 9!', foot: '-11 -4!, 4 -6!, 13 -1!, 18 6!, -13 6!' };
    var h1 = B.at(B.hurt ? [24, -30] : B.key([28 + (B.walk ? -sin(B.t) * 6 : 0), -13 + B.late * 0.4], [-14, -92], [54, -12])), h0 = B.at(B.hurt ? [42, -34] : B.key([44 + (B.walk ? sin(B.t) * 6 : 0), -15 + B.late * 0.4], [30, -56], [40, -12]));
    function limb(far) {
      if (!far) K.Z(1); var M = far ? ID : IC, A = arm(B, T(far ? 4 * u : 0, -37 * u), far ? h0 : h1, far, { piece: ice, len: [21, 22], m: IC, mb: ID, upper: '-9 -5!, 1 -10!, 10 -4!, 8 11!, 6 21!, -7 21!, -10 8!', fore: '-8 -6!, 4 -8!, 11 0!, 13 11!, 9 20!, -9 20!, -13 9!' });
      patch(A.F, '-14 -6, -3 -8, -5 8, -8 22, -16 20', { tone: -1 }); patch(A.F, '6 -6, 14 2, 14 22, 5 22, 8 8', { tone: 1 }); shard(A.F, -9, 2, -2.2, 15, far ? ID : IL, 0.22); // a spur at the elbow
      var F = K.frame((far ? h0 : h1)[0], (far ? h0 : h1)[1], A.F.a); ice(F, '-11 -7!, 3 -10!, 12 -5!, 13 4!, 7 11!, -6 11!, -12 4!', far ? ID : IL); [[8, 8, 2.5, 10], [1, 10, 2.9, 11], [-6, 9, 3.3, 9]].forEach(function (q) { shard(F, q[0], q[1], q[2] - 3.14 + 3.14, q[3], M, 0.24); }); if (!far) K.Z(0);
    }
    leg(B, true, L); limb(true); if (B.up > 0.4) limb(false);
    ice(T, '-15 3!, -22 -10!, -28 -30!, -23 -46!, -15 -50!, -11 -66!, -2 -57!, 5 -70!, 12 -54!, 22 -46!, 26 -30!, 22 -14!, 15 1!, 3 7!', IC);
    patch(T, '-30 -30, -22 -50, -13 -52, -14 -30, -20 -6', { tone: -1 }); patch(T, '4 -56, 6 -72, 14 -52, 28 -44, 28 -20, 18 2, 10 6, 17 -20, 12 -40', { tone: 1 }); patch(T, '-10 -34, 2 -44, 14 -36, 15 -16, 5 -4, -7 -12', { M: DP }); patch(T, '-6 -34, 2 -40, 4 -26, -4 -16, -8 -22', { tone: -1 });
    var S = sub(T, 4 * u, -22 * u, 2.7); patch(S, '-1.8 -4!, 1.8 -4!, 1.4 16!, 0 20!, -1.4 16!', { M: SW }); patch(S, '-6 -6, 6 -6, 6 -4, -6 -4', { M: GD }); patch(S, '-1.2 -13, 1.2 -13, 1.2 -6, -1.2 -6', { M: GD }); // the sword in the ice
    groove(T, '-18 -40, -8 -30, -11 -14', 1.8, 1.4); groove(T, '16 -40, 20 -26, 15 -12', 1.8, 1.4);
    form(T, '-26 -38, -25 -47, -16 -53, -11 -68, -7 -61, -2 -59, 4 -72, 9 -61, 14 -55, 23 -48, 24 -42, 18 -46, 14 -40, 9 -48, 4 -43, 0 -51, -5 -44, -9 -52, -14 -40, -18 -46, -21 -34', SN, { own: true, k: 0.6 }); // snow
    leg(B, false, L); if (B.up <= 0.4) limb(false);
    var N = sub(T, 22 * u, -40 * u, B.val(-0.2, 0.18, -0.24) - B.hurt * 0.4), op = mouth(B); K.Z(1); [[-3, 8, 11], [1, 10, 15], [5, 10, 18], [9, 9, 13], [12, 7, 9]].forEach(function (q) { shard(N, q[0], q[1] + op * 3, 3.14, q[2], IL, 0.2); });
    ice(N, '-9 6!, -11 -7!, -5 -15!, 6 -15!, 13 -9!, 14 -3!, 18 3!, 14 10!, 2 11!', IL); if (op) rock(N, '5 5!, 15 4!, 14 ' + (7 + op * 3) + '!, 6 ' + (8 + op * 3) + '!', DP, { bev: 1 }); patch(N, '-12 -4, -4 -14, -2 0, -6 8, -12 8', { tone: -1 }); rock(N, '-1 -9!, 14 -9!, 15 -5!, 1 -5!', IC, { bev: 1.2 }); rock(N, '4 -5!, 12 -5!, 11 -1.6!, 5 -2!', DP, { bev: 1 }); eye(N, u, 6.4, -4.4, 3, 1.8, '#f4fbff', '#ffffff'); form(N, '-13 -5, -8 -16, 2 -19, 11 -14, 6 -14, 2 -11, -3 -13, -7 -6, -10 -9', SN, { own: true }); K.Z(0);
    for (k = 0; k < 4; k++) { var q = N((20 + k * 4 + (i * 1.7 + k * 3) % 6) * u, (5 + k * 1.4) * u); if (!B.hurt) K.lit(q[0], q[1], k % 2 ? '#dff4ff' : '#a8d8f0'); }
    if (B.over) { slam(B, T(0, -38 * u), h1, ['#ffffff', '#dff4ff', '#9bd8f0', '#4a8cc4'], '#dff4ff'); for (k = 0; k < 6; k++) shard(K.frame(h1[0] + (k * 8 - 14) * u, B.gy, 0), 0, 0, (k - 2) * 0.16, 12 + (k * 7) % 10, k % 2 ? IL : IC, 0.2); }
  };

  // the rocky guard: a cairn. Balanced boulders with a grumpy face on the middle one, a sprout on top, two stone fists
  // that hang in the air beside it, held by nothing
  GOLEM.cairn = function (W, H, anim, i, n) {
    var B = B0.pose(W, H, anim, i, n, { leg: 14, lean: 0.06, dive: 0.3, rear: -0.2, x: 0.45, dip: 2 }), T = B.T, u = U, k, sq = B.br * 0.6;
    var ST = rough('#b08a5e'), SD = rough('#7c5f48'), SL = rough('#c8a878'), GR = K.coat(ramp('#5f9a3c'), 1), DK = ramp('#2a1a18');
    var h1 = B.at(B.hurt ? [30, -44] : B.key([33 + (B.walk ? -sin(B.t) * 7 : 0), -30 + B.late * 2], [-14, -96], [58, -14])), h0 = B.at(B.hurt ? [44, -50] : B.key([44 + (B.walk ? sin(B.t) * 7 : 0), -34 - B.late * 2], [30, -58], [40, -30]));
    var L = { len: [7, 7], m: ST, mb: SD, gap: 9, wide: 4, stride: 14, heel: 6, up: -2, thigh: '-9 -4, 0 -7, 9 -4, 9 6, -9 6', shin: '-8 -3, 8 -3, 9 6, -9 6', foot: '-10 -5, 0 -8, 10 -5, 14 1, 13 7!, -11 7!, -12 1' };
    function fistOf(h, far, a) { var F = K.frame(h[0], h[1], a); rock(F, '-12 -6, -4 -13, 7 -12, 14 -4, 13 6, 5 13, -7 12, -14 4', far ? SD : SL, { k: 0.8 }); groove(F, '13 -4, 5 -3', 2.8, 1.8); groove(F, '14 1, 5 1.6', 2.8, 1.8); groove(F, '11 7, 4 6.4', 2.6, 1.8); groove(F, '-9 -6, -5 0, -9 6', 2, 1.4); }
    leg(B, true, L); fistOf(h0, true, 0.1); if (B.up > 0.4) { K.Z(1); fistOf(h1, false, -0.4); K.Z(0); }
    rock(T, '-22 4, -28 -8, -25 -22, -12 -29, 8 -30, 23 -24, 28 -10, 23 4, 10 11, -9 11', ST, { k: 0.75 }); groove(T, '-22 -14, -10 -10, -8 2', 2.6, 1.6); groove(T, '16 -26, 14 -14, 24 -6', 2.4, 1.6); // the base stone
    leg(B, false, L);
    var M = sub(T, (2 + B.late * 0.5) * u, (-40 - sq * 0.4) * u, B.val(0.02, -0.14, 0.14) + (B.walk ? sin(B.t * 2 - 0.6) * 0.04 : 0)); // the stone with the face
    rock(M, '-20 9, -24 -2, -19 -14, -6 -20, 9 -19, 20 -12, 24 -1, 20 9, 8 15, -10 15', SL, { k: 0.78 }); groove(M, '-18 -8, -8 -4, -12 8', 2.4, 1.6);
    var op = mouth(B); form(M, '-2 -6, 8 -8.6, 22 -5, 21 0, 10 -2.6, 0 -1', ST, { own: true, k: 0.7 }); form(M, '3 -1.4, 9 -2.8, 19 -1, 18 3, 5 3', DK, { own: true, k: 0.2 }); eye(M, u, 5.4, -1, 3.2, 2.6, '#ffb24a', '#fff0b0'); eye(M, u, 14, -0.6, 3.2, 2.6, '#ffb24a', '#fff0b0');
    if (op) rock(M, '4 7!, 9 5!, 14 7!, 18 5!, 17 ' + (9 + op * 3) + '!, 5 ' + (10 + op * 3) + '!', DK, { bev: 1 }); else groove(M, '4 8.4, 8 7, 12 9, 16 7, 19 8', 3, 1.5);
    var C = sub(T, (-3 + B.late * 1.1) * u, (-62 - sq) * u, B.val(-0.06, -0.24, 0.2) + (B.walk ? sin(B.t * 2 - 1.2) * 0.07 : 0)); rock(C, '-15 5, -16 -4, -9 -11, 4 -12, 13 -6, 14 3, 6 8, -8 9', ST, { k: 0.8 }); // the cap stone and what grows on it
    form(C, '-17 -1, -13 -9, -4 -14, 7 -13, 14 -6, 9 -7, 5 -2, 0 -8, -5 -1, -9 -6, -13 2', GR, { own: true, tex: 1 }); var sp = B.late * 0.1 + (B.walk ? sin(B.t * 2 - 1.8) * 0.12 : 0) - B.hit * 0.4 + B.up * 0.3; form(sub(C, 0, -11 * u, sp), '-1.2 2, 1.2 2, 1 -7, 2 -13, 0.4 -13, -0.8 -7', ramp('#6fae48'), { own: true }); var tp = sub(sub(C, 0, -11 * u, sp), 1 * u, -12 * u, 0); B0.leaf(tp, u, 0, 1, -2.1, 14, ramp('#7cc44e')); B0.leaf(tp, u, 0, 1, 2.0, 12, ramp('#5fa83c'));
    if (B.up <= 0.4) { K.Z(1); fistOf(h1, false, B.val(0.05, -0.4, 0.6)); K.Z(0); }
    if (B.over) slam(B, T(0, -40 * u), h1, ['#ffffff', '#f4e4c8', '#d0ac7c', '#8a6a4a'], '#b08a5e', 12);
  };

  // the lake guard: a drowned boulder come ashore with its pond still on its back: reeds, lily pads, waterfalls down its
  // flanks; it goes on all fours like a great stone toad
  GOLEM.lake = function (W, H, anim, i, n) {
    var B = B0.pose(W, H, anim, i, n, { leg: 25, lean: 0.86, dive: -0.06, rear: -0.62, x: 0.3, dip: -8 }), T = B.T, u = U, k;
    var ST = rough('#5f7c80'), SD = rough('#3f565e'), SL = rough('#7f9a98'), MS = K.coat(ramp('#4f8a48'), 1), WT = fin('#58b8d8', K.GOO), RD = ramp('#7aa04a'), CT = K.coat(ramp('#7a4a2c'), 1), LP = fin('#4fa85a', K.GLOSS), DK = ramp('#14242a');
    var st = B.walk ? K.step(B.f + 0.25, 0, 18, 6, 0) : [0, 0], s2 = B.walk ? K.step(B.f + 0.75, 0, 18, 6, 0) : [0, 0], h1 = B.at(B.hurt ? [48, -16] : B.key([48 + st[0], -9 + st[1]], [34, -86], [66, -10])), h0 = B.at(B.hurt ? [62, -18] : B.key([62 + s2[0], -9 + s2[1]], [48, -88], [76, -10]));
    var L = { len: [15, 13], m: ST, mb: SD, gap: 5, wide: 6, base: -4, stride: 16, thigh: '-13 -8, 0 -14, 13 -8, 15 4, 9 15, -8 15, -15 5', shin: '-9 -4, 0 -7, 9 -3, 10 6, 7 11, -8 11, -11 4', foot: '-11 -3, 2 -7, 12 -3, 20 3, 19 6!, -12 6!' };
    L.piece = function (F, d, M) { rock(F, d, M, { k: 0.8 }); };
    function limb(far) {
      if (!far) K.Z(1); var h = far ? h0 : h1, M = far ? SD : ST, A = arm(B, T(far ? 6 * u : 0, far ? -49 * u : -46 * u), h, far, { piece: L.piece, len: [21, 20], m: ST, mb: SD, upper: '-11 -4, -4 -12, 6 -11, 12 -3, 11 10, 7 21, -8 21, -12 9', fore: '-9 -4, 1 -8, 10 -3, 13 7, 9 18, -9 18, -13 7' });
      form(A.F, '-12 6, -4 3, 6 4, 13 8, 11 13, 8 11, 5 18, 2 11, -2 20, -5 12, -9 16, -12 12', MS, { own: true, tex: 1, k: 0.6 }); var F = K.frame(h[0], h[1], B.up || B.hit ? A.F.a : 0); form(F, '-12 -4, -2 -9, 9 -6, 16 2, 18 8.6!, 10 8.6!, 9 6, 7 8.6!, -1 8.6!, -2 6, -4 8.6!, -13 8.6!', far ? SD : SL, { own: true, k: 0.8 }); if (!far) K.Z(0);
    }
    leg(B, true, L); limb(true);
    var bk = function (x, y, a) { return sub(T, x * u, y * u, -B.lean + a); }; // reeds and cattails rooted in the pond
    [[-31, -26, -0.34, 24], [-28, -34, -0.12, 32], [-25, -42, 0.08, 27], [-22, -49, 0.26, 20]].forEach(function (q, j) { var F = bk(q[0], q[1], q[2] + B.late * 0.05 * (1 + j * 0.2) - B.hit * 0.2), l = q[3]; form(F, '-1.2 4, 1.2 4, 0.8 ' + -l + ', -0.8 ' + -l, RD, { own: true }); form(F, '-2.2 ' + (-l + 6) + ', -2.4 ' + (-l - 1) + ', 0 ' + (-l - 4) + ', 2.4 ' + (-l - 1) + ', 2.2 ' + (-l + 6), CT, { own: true }); form(F, '0 2, -3 ' + -l * 0.4 + ', -9 ' + -l * 0.72 + '!, -5 ' + -l * 0.36 + ', -2 3', RD, { own: true, k: 0.5 }); form(F, '0 2, 4 ' + -l * 0.36 + ', 9 ' + -l * 0.6 + '!, 5 ' + -l * 0.28 + ', 2 3', RD, { own: true, k: 0.5 }); });
    rock(T, '-14 9, -23 0, -29 -14, -32 -30, -28 -47, -15 -59, 2 -62, 16 -57, 23 -45, 22 -30, 21 -14, 16 0, 5 10', ST, { k: 0.78 });
    groove(T, '-20 -12, -8 -20, -6 -38', 2.6, 1.8); groove(T, '-2 -8, 6 -22, 18 -24', 2.4, 1.8);
    form(T, '-34 -16, -37 -30, -32 -48, -19 -60, -12 -60, -20 -48, -21 -38, -17 -34, -23 -28, -21 -20, -27 -24, -29 -12', MS, { own: true, tex: 1, k: 0.6 });
    [[-36, -23, 0.0, 7], [-35, -33, 0.0, 9], [-31, -44, 0.0, 7]].forEach(function (q, j) { var F = bk(q[0], q[1], 0); form(F, -q[3] + ' 0, ' + -q[3] * 0.6 + ' -3, 0 -3.6, ' + q[3] * 0.7 + ' -3, ' + q[3] + ' 0, 0 2', LP, { own: true, k: 0.7 }); if (j === 1) form(F, '-3.4 -3, -4.4 -7, -1.6 -6, 0 -9.4, 1.6 -6, 4.4 -7, 3.4 -3, 0 -2', fin('#f4b8d8', K.GLOSS), { own: true }); }); // lily pads, one in flower
    [[-16, -33, 34, 1], [-11, -36, 42, 0.7], [-4, -46, 26, 0.8]].forEach(function (q, j) { var F = bk(q[0], q[1], 0), l = q[2], w = q[3]; form(F, -1.4 * w + ' 0, ' + 1.2 * w + ' 0, ' + 1.8 * w + ' ' + l * 0.4 + ', ' + 0.6 * w + ' ' + l * 0.62 + ', ' + 1.6 * w + ' ' + l + ', ' + -1.4 * w + ' ' + l * 0.94 + ', ' + -0.8 * w + ' ' + l * 0.6 + ', ' + -1.9 * w + ' ' + l * 0.36, WT, { own: true, k: 0.6 }); for (var m = 0; m < 3; m++) { var p = F((m - 1) * u, ((i * 4 + m * l / 3 + j * 9) % l) * u); K.lit(p[0], p[1], '#ffffff'); K.lit(p[0], p[1] + u * 1.6, '#c8f4ff'); } }); // water still running off it
    leg(B, false, L);
    var N = sub(T, 16 * u, -58 * u, B.val(-0.78, -0.2, -0.86) + B.late * 0.02 - B.hurt * 0.2), op = Math.max(mouth(B), 0); K.Z(1);
    L.piece(N, '-12 8, 2 10, 16 9, 22 ' + (10 + op * 5) + ', 19 ' + (16 + op * 6) + ', 6 ' + (19 + op * 5) + ', -8 15', SL); if (op) rock(N, '0 8!, 21 8!, 20 ' + (10 + op * 5) + '!, 4 ' + (13 + op * 4) + '!', DK, { bev: 1 });
    L.piece(N, '-14 9, -17 -3, -11 -13, 0 -16, 7 -20, 14 -17, 17 -9, 24 -1, 25 6, 18 9, 4 9', ST); groove(N, '24 3, 14 5, 2 3', 1.6, 1.6); groove(N, '20 -2, 21 -1', 3, 1.8); form(N, '6 -17, 12 -19, 17 -14, 16 -8, 9 -7, 5 -11', DK, { own: true, k: 0.4 }); eye(N, u, 9, -14, 5, 4, '#6fe4dc', '#ffffff');
    form(N, '-18 -1, -15 -13, -5 -18, 3 -18, 0 -12, -3 -14, -5 -6, -9 -12, -12 -2', MS, { own: true, tex: 1 }); K.Z(0);
    limb(false); K.Z(1); form(sub(T, 0, -47 * u, 0), '-14 4, -14 -7, -6 -14, 6 -13, 13 -5, 9 -3, 7 5, 3 -2, 0 9, -4 0, -7 8, -10 1', MS, { own: true, tex: 1, k: 0.7 }); K.Z(0);
    if (B.over) { K.slash(T(0, -40 * u), K.dst(T(0, -40 * u), h1) + 6 * u, -1.9, K.ang(T(0, -40 * u), h1), 13 * u, ['#ffffff', '#c8f4ff', '#58b8d8', '#2f7a9e']); for (k = 0; k < 18; k++) { var a = -0.2 - k / 17 * 2.7, r = (10 + (k * 11) % 22) * u; K.lit(h1[0] + cos(a) * r, B.gy + sin(a) * r, k % 3 ? '#8fe0f4' : '#ffffff'); K.lit(h1[0] + cos(a) * r, B.gy + sin(a) * r + u, '#58b8d8'); } }
  };

  // the ancient automaton: a bronze diving bell on heron legs, one great lens, a winding key in its back and a piston fist
  GOLEM.antique = function (W, H, anim, i, n) {
    var B = B0.pose(W, H, anim, i, n, { leg: 40, lean: 0.06, dive: 0.26, rear: -0.24, x: 0.4 }), T = B.T, u = U, k;
    var BZ = fin('#c4803c', K.METAL), BD = fin('#85522e', K.METAL), BL = fin('#dca050', K.METAL), VG = fin('#5fae98', K.METAL), IR = fin('#5c6578', K.METAL), GS = fin('#4fd8d0', K.GLOSS), DK = ramp('#1c1a24');
    function plate(F, d, M) { rock(F, d, M, { k: 0.7 }); }
    function wheel(p, r, teeth, a, M) { var F = K.frame(p[0], p[1], a), d = [], j; for (j = 0; j < teeth * 4; j++) { var q = j / (teeth * 4) * 2 * PI, rr = j % 4 < 2 ? r : r * 0.78; d.push((cos(q) * rr).toFixed(2) + ' ' + (sin(q) * rr).toFixed(2) + '!'); } rock(F, d.join(','), M, { bev: 1.2 }); rock(F, '-2 0, 0 -2, 2 0, 0 2', DK, { k: 0.3 }); }
    function legA(far) {
      var hp = T((far ? -5 : 5) * u, 0), ft = B0.foot(B, far, 2, 26, 10, 8), an = [ft[0] - (6 - ft[2] * 3) * u, ft[1] - (15 - ft[2] * 3) * u], kn = K.ik(hp, an, 20 * u, 17 * u, -1), M = far ? BD : BZ, F;
      F = bone(an, ft, 15); rock(F, '-2.6 -2, 2.6 -2, 2.2 14, -2.2 14', IR); F = K.frame(ft[0], ft[1], ft[2] * 0.5); plate(F, '-8 -3, -2 -6, 4 -5, 10 -2, 14 0!, -10 0!', far ? BD : BL); groove(F, '5 -5, 7 0', 2, 1.3);
      F = bone(kn, an, 17); rock(F, '-3 -2, 3 -2, 2.4 17, -2.4 17', IR); plate(F, '-5 0, 0 -4, 6 0, 5.4 9, 3.4 14, -3.4 14, -6 8', M); F = bone(hp, kn, 20); plate(F, '-8 -6, 0 -10, 8 -6, 9 3, 6 13, 4 19, -4 19, -6 13, -9 3', M); if (!far) groove(F, '-5 6, 6 5', 1.8, 1.4); wheel(kn, 5.4, 7, (B.walk ? B.t : 0) + (far ? 0.3 : 0), far ? BD : VG); wheel(an, 3.6, 6, 0, BD);
    }
    var ex = B.hit * 26 + B.over * 6, h1 = B.at(B.hurt ? [30, -44] : B.key([30 + (B.walk ? -sin(B.t) * 3 : 0), -38 + B.late * 0.6], [4, -62], [40, -56])), h0 = B.at(B.hurt ? [42, -52] : B.key([41 + (B.walk ? sin(B.t) * 3 : 0), -44 + B.late], [42, -66], [30, -46]));
    function limb(far) {
      if (!far) K.Z(1); var M = far ? BD : BZ, h = far ? h0 : h1, A = arm(B, T(far ? 6 * u : 0, -34 * u), h, far, { len: [18, 18], m: IR, mb: IR, upper: '-3 -4, 3 -4, 2.6 18, -2.6 18', fore: '-2.6 -2, 2.6 -2, 2.6 18, -2.6 18' }), a = far ? A.F.a : B.val(A.F.a, 1.75 - 1.57 - 1.6, -1.5), F = K.frame(h[0], h[1], a);
      plate(A.U, '-6 0, 0 -5, 6 0, 6 9, 4 14, -4 14, -6 9', M); wheel(A.el, 5, 7, B.t * (B.walk ? 1 : 0.2), VG);
      if (far) { plate(F, '-7 -5, 0 -8, 7 -5, 7 3, 0 6, -7 3', M); form(F, '-6 3, -9 9, -7 16, -2 19!, -4 13, -2 5', IR, { own: true }); form(F, '6 3, 9 9, 7 16, 2 19!, 4 13, 2 5', IR, { own: true }); } // a pincer
      else { rock(F, '-3 0!, 3 0!, 3 ' + (12 + ex) + '!, -3 ' + (12 + ex) + '!', IR, { k: 0.8 }); plate(F, '-9 -9, 0 -13, 9 -9, 10 4, 7 9, -7 9, -10 4', M); groove(F, '-9 -1, 9 -1', 2, 1.4); rivet(F, -5, 4, '#ffe0a0'); rivet(F, 4, 4, '#ffe0a0'); var Q = sub(F, 0, (12 + ex) * u, 0); rock(Q, '-11 -2!, 11 -2!, 12 8!, 8 13!, -8 13!, -12 8!', BL); groove(Q, '-4 2, -4 13', 2.6, 1.5); groove(Q, '4 2, 4 13', 2.6, 1.5); } // the piston fist
      if (!far) K.Z(0); return F;
    }
    legA(true); limb(true); var ky = T(-24 * u, -28 * u), KF = K.frame(ky[0], ky[1], T.a), kw = cos(B.idle ? B.t : B.walk ? 2 * B.t : 0.4); // the key turns
    rock(KF, '-6 -2!, 8 -2!, 8 2!, -6 2!', IR); form(KF, '-6 0, -9 ' + -9 * kw + ', -15 ' + -11 * kw + ', -19 ' + -5 * kw + ', -13 0, -19 ' + 5 * kw + ', -15 ' + 11 * kw + ', -9 ' + 9 * kw, BL, { own: true });
    plate(T, '-9 4, -12 -3, 0 -6, 12 -3, 9 4, 0 7', IR); legA(false);
    plate(T, '-13 -3, -21 -12, -24 -26, -20 -40, -9 -49, 5 -50, 17 -43, 23 -30, 21 -15, 13 -4, 0 0', BZ); fold(T, '-23 -20, 0 -14, 22 -20', 2.6, 3); fold(T, '-19 -42, 0 -37, 18 -42', 2.2, 3); patch(T, '-26 -14, -12 -10, -8 0, -18 2, -26 -4', { M: VG }); patch(T, '-24 -34, -18 -46, -10 -50, -8 -46, -15 -40, -18 -30', { M: VG }); for (k = 0; k < 6; k++) rivet(T, -17 + k * 6.4, -17.4 + Math.abs(k - 2.5) * -0.9 + 3, '#ffe0a0');
    // the lens
    var N = sub(T, 12 * u, -28 * u, B.val(0, -0.14, 0.06) - B.hurt * 0.2); plate(N, '-12 0, -8 -10, 2 -13, 11 -9, 15 0, 11 9, 2 13, -8 10', BD); form(N, '-7 0, -4 -7, 3 -9, 9 -6, 11 0, 9 6, 3 9, -4 7', GS, { own: true }); form(N, '0 0, 2 -4, 5 -5, 8 -3, 9 0, 8 3, 5 5, 2 4', DK, { own: true, k: 0.4 }); if (!K.blink()) { var e = N(5 * u, -1.6 * u); K.rc(0, e[0] - u, e[1], Math.max(2, 3.4 * u), Math.max(2, 3.4 * u), '#d8fffa'); } var gl = N(-2 * u, -5 * u); K.rc(0, gl[0], gl[1], Math.max(1, 3 * u), Math.max(1, 1.6 * u), '#ffffff');
    var C = sub(T, -6 * u, -48 * u, -T.a - 0.1); rock(C, '-5 4!, 5 4!, 5 -7!, -5 -7!', BD); rock(C, '-7 -7!, 7 -7!, 6 -11!, -6 -11!', BL); smoke(B, C(0, -13 * u), '#d8dde6', '#aeb6c4', 4); // the stack
    var F1 = limb(false); K.Z(1); plate(sub(T, -1 * u, -35 * u, 0), '-9 4, -10 -4, -4 -10, 5 -10, 10 -4, 9 4, 0 7', BL); K.Z(0);
    if (B.over) { var c = F1(0, (24 + ex) * u); for (k = -2; k <= 2; k++) for (var j = 0; j < 30 - Math.abs(k) * 6; j++) K.lit(c[0] - (j + 6) * u * 1.1, c[1] + k * 5 * u, k ? (j % 3 ? '#ffe0a0' : '#c4803c') : '#ffffff'); for (k = 0; k < 10; k++) { var a = -1.4 + k * 0.31; K.line(0, [c[0] + cos(a) * 9 * u, c[1] + sin(a) * 9 * u], [c[0] + cos(a) * (16 + (k % 3) * 4) * u, c[1] + sin(a) * (16 + (k % 3) * 4) * u], k % 2 ? '#fff0c0' : '#ffb24a'); } }
  };
  // the broken golem: a marble hero in ruins, held together by a light nobody put out. Half a face, one arm gone to
  // floating fragments, a rusted sword still through its back, ivy
  GOLEM.broken = function (W, H, anim, i, n) {
    var B = B0.pose(W, H, anim, i, n, { leg: 40, lean: 0.16, dive: 0.36, rear: -0.3, x: 0.43 }), T = B.T, u = U, k;
    var MB = smooth('#cfcabc'), MD = smooth('#8f9098'), ML = smooth('#ece8da'), GL = glow('#6fe4dc'), RU = fin('#9a6248', K.METAL), GN = ramp('#5f9a4a'), DK = ramp('#22303c');
    function cut(F, d, M) { rock(F, d, M, { k: 0.8 }); }
    var L = { len: [20, 18], piece: cut, m: MB, mb: MD, gap: 6, wide: 10, stride: 24, lift: 7, thigh: '-9 -6, 0 -10, 9 -6, 10 3, 8 12, 6 19!, -5 19!, -8 12, -10 3', shin: '-6 -2!, 0 -4, 6 -2!, 7 4, 5 11, 5 17!, -5 17!, -7 9, -8 3', foot: '-7 -4, 1 -6, 7 -3, 13 0, 15 6!, -8 6!' };
    var g = B.key([22 + (B.walk ? -sin(B.t) * 6 : 0), -30 + B.late * 0.4], [-14, -94], [52, -22]), h1 = B.at(B.hurt ? [18, -40] : g), fl = function (j) { return sin(B.t + j * 1.7) * 1.4 * u; };
    // the arm that is not there: fragments strung on light
    var s0 = T(5 * u, -39 * u), h0 = B.at(B.hurt ? [40, -46] : B.key([42 + (B.walk ? sin(B.t) * 5 : 0), -34], [28, -78], [36, -30])), sp = B.hurt ? 1.6 : 1; for (k = 0; k < 10; k++) { var q = K.mix(s0, h0, (k + (i * 0.5) % 1) / 10); K.lit(q[0], q[1] + fl(k), k % 2 ? '#c8fff8' : '#6fe4dc'); }
    [[0.18, '-7 -4!, 2 -7!, 7 -1!, 5 6!, -4 7!'], [0.46, '-5 -5!, 5 -4!, 6 4!, -2 6!, -6 1!'], [0.7, '-5 -3!, 1 -6!, 6 -1!, 3 6!, -5 4!']].forEach(function (f, j) { var p = K.mix(s0, h0, f[0]); rock(K.frame(p[0] + (j - 1) * 3 * (sp - 1) * u, p[1] + fl(j) * sp, 0.3 + j + sin(B.t + j) * 0.1), f[1], MD); }); h0.u = u; blockFist([h0[0], h0[1] + fl(4)], -0.7 + B.up * 1.6, MD, 0.86);
    var S = sub(T, -6 * u, -34 * u, 2.05); rock(S, '-1.8 -30!, 1.8 -30!, 1.6 12!, -1.6 12!', RU); rock(S, '-6 -31!, 6 -31!, 6 -34!, -6 -34!', RU); rock(S, '-1.4 -34!, 1.4 -34!, 1.4 -42!, -1.4 -42!', DK, { k: 0.6 }); // the sword
    leg(B, true, L); if (B.up > 0.4) limb();
    cut(T, '-10 5!, -12 -4, -10 -14, -14 -24, -17 -34, -13 -43, -4 -48, 6 -48!, 13 -43, 18 -35, 19 -27, 15 -17, 13 -8, 13 4!, 2 8!', MB); fold(T, '1 -27, 9 -22, 19 -24', -3.2, 6); groove(T, '12 -21, 12 -8', 1.8, 2); groove(T, '4 -14, 14 -14.5', 1.4, 1.8); fold(T, '-13 -34, -7 -24, -6 -12', 1.8, 6);
    rock(T, '2 -38!, 8 -41!, 10 -34!, 15 -31!, 9 -26!, 6 -30!, 0 -31!', DK, { bev: 1 }); rock(T, '4 -37!, 8 -38!, 9 -33!, 11.6 -31!, 8 -29!, 5 -32!', GL, { bev: 1 }); // the hole in its chest
    ['-15 -30, -9 -27, -11 -20, -5 -15, -7 -8', '10 -26, 7 -19, 11 -14, 8 -6', '-2 -47, 1 -41, -3 -36'].forEach(function (d) { groove(T, d, 4, 1.5); });
    var C = sub(T, 0, 2 * u, -B.lean + B.late * 0.02 + (B.walk ? sin(B.t - 0.8) * 0.06 : 0)); cut(C, '-13 -6, 0 -3, 14 -7, 15 3, 13 14!, 8 11, 6 19!, 1 14, -3 20!, -7 13, -12 16!, -14 4', ML); groove(C, '-7 -3, -6 12', 2.4, 2.4); groove(C, '1 -2, 2 13', 2.4, 2.4); groove(C, '8 -4, 9 10', 2.4, 2.4); // carved drapery
    leg(B, false, L);
    var N = sub(T, 7 * u, -50 * u, B.val(0, -0.16, 0.12) + B.late * 0.02 - B.hurt * 0.4), op = mouth(B); rock(N, '-6 8!, -6 -2!, 6 -2!, 7 6!', MD); K.Z(1);
    rock(N, '-2 -16!, 8 -14!, 12 -4!, 10 8!, 2 8!', GL, { k: 0.6 }); // light where the face broke off
    cut(N, '-9 2, -10 -8, -6 -16, 1 -18!, 3 -12!, 0 -8!, 5 -5!, 4 -1!, 9 1!, 12 4!, 11 9, 5 12!, -3 9', MB); fold(N, '-9 -9, -4 -12, 2 -11', 1.8, 3); groove(N, '-8 -4, -3 -2, -4 4', 2.4, 1.4); if (op) rock(N, '3 6!, 11 5!, 10 ' + (8 + op * 3) + '!, 4 ' + (9 + op * 2) + '!', DK, { bev: 1 });
    rock(K.frame(N(14 * u, -13 * u)[0], N(14 * u, -13 * u)[1] + fl(2), 0.5), '-3 -2!, 2 -4!, 4 1!, 0 4!', MB); rock(K.frame(N(17 * u, -4 * u)[0], N(17 * u, -4 * u)[1] + fl(5), -0.3), '-2 -2!, 2 -2!, 2 2!, -1 3!', ML); // chips of the brow, adrift
    eye(N, u, 4.4, -6.4, 3.6, 2.4, '#e8fffc', '#ffffff'); K.Z(0);
    function limb() {
      K.Z(1); var A = arm(B, T(-1 * u, -38 * u), h1, false, { piece: cut, len: [23, 22], m: MB, mb: MD, upper: '-9 -4, -4 -11, 4 -11, 10 -5, 10 3, 8 12, 7 23!, -5 23!, -8 14, -10 6', fore: '-6 -4!, 1 -6!, 7 -3!, 9 5, 7 14, 5 21!, -4 21!, -7 12, -8 4' }); fold(A.U, '-9 2, -2 10, 3 12, 10 5', -2.6, 5); groove(A.F, '-3 0, 2 5, -1 10, 3 16', 3, 1.4); blockFist(h1, A.F.a, ML, 0.98);
      form(A.U, '-10 -2, -6 2, 0 0, 5 5, 9 3, 7 9, 2 9, -2 14!, -4 7, -9 8!', GN, { own: true, k: 0.4 }); K.Z(0);
    }
    if (B.up <= 0.4) limb();
    [[-14, -38, 26, 0.2], [-9, -44, 17, -0.1], [14, -30, 15, 0.1]].forEach(function (v, j) { var F = sub(T, v[0] * u, v[1] * u, -B.lean + v[3] + B.late * 0.05), m; for (m = 0; m < v[2]; m++) { var p = F(sin(m * 0.5) * 1.2 * u, m * u); K.px(0, p[0], p[1], '#3f6a34'); } for (m = 0; m < 3; m++) B0.leaf(F, u, 0, v[2] * (m + 1) / 3.4, (m % 2 ? 0.9 : -0.9), 7, m % 2 ? GN : ramp('#7fb85a')); }); // ivy
    if (B.over) slam(B, T(-1 * u, -38 * u), h1, ['#ffffff', '#d8fffa', '#8fe4dc', '#5f8f98'], '#cfcabc', 12);
  };

  // the sunfire golem: a furnace heart in a cracked basalt shell, a sun of beaten gold for a face, its corona turning behind
  GOLEM.sun = function (W, H, anim, i, n) {
    var B = B0.pose(W, H, anim, i, n, { leg: 30, lean: 0.2, dive: 0.36, rear: -0.34, x: 0.43, dip: 2 }), T = B.T, u = U, k;
    var BS = rough('#4a3a40'), BD = rough('#33282f'), BL = rough('#665058'), LV = glow('#ff7a22'), LD = glow('#d8481c'), GD = fin('#eab040', K.METAL), GK = fin('#a86a24', K.METAL), HT = glow('#ffd36b');
    function magma(F, d, M) { form(F, d, M, { own: true, k: 0.8 }); }
    var pulse = B.idle ? B.br * 0.5 : 0;
    var h1 = B.at(B.hurt ? [22, -30] : B.key([29 + (B.walk ? -sin(B.t) * 6 : 0), -17 + B.late * 0.4], [-8, -100], [52, -14])), h0 = B.at(B.hurt ? [42, -36] : B.key([43 + (B.walk ? sin(B.t) * 6 : 0), -20 + B.late * 0.4], [20, -98], [44, -14]));
    // corona: a ring of gold with tongues of fire
    var C = T(-3 * u, -48 * u), rot = (B.idle ? B.f : B.walk ? B.f : i * 0.08) * 0.785, R = 24 + pulse + B.up * 4; for (k = 0; k < 8; k++) { var a = rot + k * 0.785, l = (k % 2 ? 9 : 14) + B.up * 5 + sin(B.t * 2 + k) * 1.2, F = K.frame(C[0] + cos(a) * (R - 3) * u, C[1] + sin(a) * (R - 3) * u, a + 1.57); form(F, '-4.4 2, -4 -' + l * 0.4 + ', 1 -' + l + '!, 4 -' + l * 0.3 + ', 4.4 2', k % 2 ? LD : LV, { own: true, k: 0.6 }); }
    var ring = [], in_ = []; for (k = 0; k < 16; k++) { ring.push((cos(k / 8 * PI) * R).toFixed(1) + ' ' + (sin(k / 8 * PI) * R).toFixed(1)); in_.push((cos(k / 8 * PI) * (R - 5)).toFixed(1) + ' ' + (sin(k / 8 * PI) * (R - 5)).toFixed(1)); } rock(K.frame(C[0], C[1], rot), ring.join(','), GD, { k: 0.4 }); rock(K.frame(C[0], C[1], rot), in_.join(','), GK, { bev: 1.4 }); for (k = 0; k < 8; k++) { var rp = K.frame(C[0], C[1], rot)(cos(k * 0.785 + 0.39) * (R - 2.6) * u, sin(k * 0.785 + 0.39) * (R - 2.6) * u); K.rc(0, rp[0], rp[1], Math.max(1, 1.6 * u), Math.max(1, 1.6 * u), '#fff0b8'); }
    function shell(F, core, plates, M) { magma(F, core, LV); plates.forEach(function (d) { rock(F, d, M); }); }
    function legS(far) {
      var M = far ? BD : BS, hp = T((far ? -7 : 7) * u, u), ft = B0.foot(B, far, 2, 22, 7, 9), an = [ft[0] - u, ft[1] - (6 + ft[2] * 2) * u], kn = K.ik(hp, an, 16 * u, 14 * u, -1), F = bone(hp, kn, 16);
      shell(F, '-8 -6, 8 -6, 7 17, -6 17', ['-11 -7!, 0 -11!, 11 -6!, 10 4!, -10 5!', '-9 7!, 9 6!, 8 15!, -8 15!'], M); F = bone(kn, an, 14); shell(F, '-6 -3, 6 -3, 6 13, -6 13', ['-9 -4!, 0 -7!, 9 -3!, 8 5!, -8 6!', '-8 8!, 8 7!, 9 13!, -9 13!'], M); F = K.frame(an[0], an[1], ft[2] * 0.4); rock(F, '-10 -4!, 3 -6!, 12 -2!, 17 2!, 16 6!, -11 6!', M); groove(F, '9 -2, 10 6', 3, 1.6);
    }
    function limb(far) {
      if (!far) K.Z(1); var h = far ? h0 : h1, sh = T(far ? 5 * u : 0, -40 * u), el = K.ik(sh, h, 24 * u, 23 * u, 1), M = far ? BD : BS, F = bone(sh, el, 24); shell(F, '-7 -5, 7 -5, 6 24, -6 24', ['-11 -4!, -3 -12!, 8 -10!, 12 -1!, 8 9!, -9 9!', '-8 12!, 8 11!, 7 21!, -7 22!'], M);
      F = bone(el, h, 23); shell(F, '-8 -5, 8 -5, 10 20, -9 20', ['-10 -5!, 2 -8!, 10 -2!, 11 6!, -10 7!', '-13 10!, 0 8!, 13 10!, 12 19!, -11 20!'], far ? BD : BL); F = K.frame(h[0], h[1], F.a); magma(F, '-9 -6, 2 -8, 10 -5, 12 3, 8 10, -4 11, -10 5', far ? LD : HT); rock(F, '-11 -6!, -1 -10!, 6 -8!, 3 1!, -6 4!, -12 2!', M); groove(F, '12 0, 5 0.6', 2, 1.4); groove(F, '11 4.6, 4 4.8', 2, 1.4);
      if (!far) K.Z(0);
    }
    legS(true); limb(true); if (B.up > 0.4) limb(false);
    magma(T, '-12 5, -16 -10, -20 -28, -14 -46, 0 -52, 14 -47, 22 -34, 20 -16, 14 4, 2 9', LV);
    ['-14 5!, 0 9!, 14 4!, 12 -3!, 0 0!, -13 -3!', '-16 -7!, -3 -4!, -2 -14!, -10 -18!, -19 -15!', '1 -4!, 14 -7!, 19 -16!, 9 -18!, 1 -14!', '-22 -19!, -9 -22!, -6 -34!, -14 -45!, -23 -36!', '15 -21!, 24 -24!, 23 -38!, 13 -46!, 15 -34!', '-11 -47!, 2 -54!, 12 -49!, 11 -43!, 0 -41!, -8 -43!'].forEach(function (d, j) { rock(T, d, j % 2 ? BS : BL); });
    var ht = T(4 * u, -28 * u); form(K.frame(ht[0], ht[1], 0), '-7 -1, -4 -9, 4 -10, 9 -3, 7 7, 0 10, -6 6', HT, { own: true, k: 0.7 }); K.lit(ht[0] - u, ht[1] - 2 * u, '#ffffff'); K.lit(ht[0], ht[1] - 2 * u, '#ffffff');
    legS(false);
    var N = sub(T, 12 * u, -52 * u, B.val(-0.1, -0.2, 0) + B.late * 0.02 - B.hurt * 0.4), op = mouth(B); K.Z(1);
    for (k = 0; k < 9; k++) { var ra = -3.5 + k * 0.62; form(sub(N, (cos(ra) * 9 + 1) * u, (sin(ra) * 10 - 2) * u, ra + 1.57), '-3 2, -2.4 -3, 0.6 ' + (k % 2 ? -7 : -11) + '!, 2.6 -3, 3 2', k % 2 ? GK : GD, { own: true }); }
    rock(N, '-9 -2, -6 -11, 2 -14, 9 -11, 12 -4, 15 1, 12 4, 11 8, 4 12, -5 8', GD, { k: 0.7 }); fold(N, '1 -5, 7 -7, 13 -4', -2.6, 3); fold(N, '-3 6, 2 3, 5 -2', 1.6, 4); form(N, '4 -4.6, 11 -5, 11 -1.6, 5 -1.4', ramp('#4a1a14'), { own: true, k: 0.2 }); eye(N, u, 6.4, -4, 3, 2, '#fff6c8', '#ffffff'); if (op) form(N, '3 5, 12 4, 11 ' + (7 + op * 4) + ', 5 ' + (8 + op * 4), HT, { own: true }); else groove(N, '12 5, 8 6.6, 4 5.4', 2.6, 1.4); K.Z(0);
    if (B.up <= 0.4) limb(false);
    K.Z(1); rock(sub(T, 0, -42 * u, 0), '-15 4!, -15 -6!, -5 -14!, 7 -13!, 14 -5!, 12 5!, 2 9!, -8 8!', BL); K.Z(0);
    for (k = 0; k < 7; k++) { var em = T((-24 + (k * 13) % 48) * u, (-50 - ((k * 9 + i * 3) % 34)) * u); K.lit(em[0], em[1], k % 3 ? '#ffd36b' : '#ff8a3d'); }
    if (B.up > 0.5) { var s0 = [(h1[0] + h0[0]) / 2, Math.min(h1[1], h0[1]) - 13 * u]; form(K.frame(s0[0], s0[1], 0), '-9 0, -6 -7, 0 -9, 7 -6, 9 1, 6 7, 0 9, -7 6', HT, { own: true, k: 0.9 }); for (k = 0; k < 8; k++) { var sa = k * 0.785 + i * 0.3; K.line(0, [s0[0] + cos(sa) * 11 * u, s0[1] + sin(sa) * 11 * u], [s0[0] + cos(sa) * 16 * u, s0[1] + sin(sa) * 16 * u], k % 2 ? '#ffd36b' : '#ff8a3d'); } }
    if (B.over) { slam(B, T(0, -40 * u), h1, ['#ffffff', '#fff0a8', '#ffb02e', '#e0481c'], '#ff8a3d', 18); for (k = 0; k < 6; k++) form(K.frame(h1[0] + (k * 8 - 16) * u, B.gy, (k - 2) * 0.1), '-4 1, -3 -7, 1 ' + (-14 - (k * 7) % 11) + '!, 3 -6, 4 1', k % 2 ? LV : HT, { own: true, k: 0.6 }); }
  };

  // the onyx golem: a temple statue in polished black, jackal-long ears, a broad gold collar, forearms that are blades
  GOLEM.onyx = function (W, H, anim, i, n) {
    var B = B0.pose(W, H, anim, i, n, { leg: 47, lean: 0.03, dive: 0.34, rear: -0.18, x: 0.43 }), T = B.T, u = U, k;
    var ON = K.coat(fin('#3c3554', K.GLOSS), 0), OD = K.coat(fin('#2a2640', K.GLOSS), 0), GD = fin('#e0a83a', K.METAL), LZ = fin('#3a58c8', K.GLOSS), CL = ramp('#efe6d2'), PU = glow('#c48bff');
    function piece(F, d, M) { rock(F, d, M, { k: 0.85 }); }
    var L = { len: [24, 23], piece: piece, m: ON, mb: OD, gap: 4, wide: 9, stride: 30, lift: 8, heel: 5, thigh: '-8 -6, 0 -9, 8 -5, 8 4, 6 14, 4.6 23, -4 23, -6.4 13, -9 3', shin: '-4 -4, 0 -5, 4.6 -3, 5 4, 4 12, 2.8 23, -2.8 23, -4.6 13, -6 6', foot: '-6 -3, 1 -5, 6 -2, 14 1, 17 5!, -7 5!' };
    var h1 = B.at(B.hurt ? [16, -58] : B.key([14 + (B.walk ? -sin(B.t) * 8 : 0), -44 + B.late * 0.4], [-16, -86], [34, -52])), h0 = B.at(B.hurt ? [36, -62] : B.key([25 + (B.walk ? sin(B.t) * 8 : 0), -46 + B.late * 0.4], [32, -84], [18, -50]));
    function limb(far) { // forearm ends in a crescent blade edged with gold
      if (!far) K.Z(1); var h = far ? h0 : h1, M = far ? OD : ON, A = arm(B, T((far ? 5 : -2) * u, -42 * u), h, far, { piece: piece, len: [22, 14], m: ON, mb: OD, upper: '-6 -4, -2 -8, 4 -8, 7 -3, 7 4, 5 12, 5 21, -4 21, -5 12, -7 4', fore: '-5 -4, 0 -6, 5 -3, 6 4, 4 13, -4 13, -6 5' }), a = B.val(0.32, far ? -2.3 : 2.5, -1.15) + (far ? 0.12 : 0) + (B.walk ? (far ? 1 : -1) * sin(B.t) * 0.12 : 0), F = K.frame(h[0], h[1], a);
      rock(A.U, '-6.4 12!, 6.4 11!, 6 15!, -6 16!', GD); rock(A.F, '-6.4 2!, 6.4 2!, 6 6!, -6 6!', GD);
      gem(F, '-3.6 -4!, 3.6 -4!, 4.6 6, 9 16, 9 28, 3 38, -6 45!, 0 34, 1 25, -2 16, -4.6 7', M, [['4 -4, 5 8, 7 17, 6 28, -4 44, 14 40, 14 4', -1]], { k: 0.7 }); fold(F, '4 6, 9 16, 9 28, 3 38, -6 45', 3, 1.6, { end: 1 }); rock(F, '-5 -5!, 5 -5!, 5 -1!, -5 -1!', GD); if (!far) K.Z(0); return F;
    }
    leg(B, true, L); limb(true); if (B.up > 0.4) limb(false);
    piece(T, '-8 5, -9 -4, -7 -14, -12 -26, -17 -36, -14 -45, -5 -49, 6 -49, 14 -45, 18 -36, 15 -26, 9 -14, 10 -4, 9 4, 0 8', ON); fold(T, '1 -28, 8 -24, 16 -27', -2.6, 5); groove(T, '7 -22, 6 -6', 1.8, 2); fold(T, '-14 -34, -7 -26, -5 -14', 1.8, 5);
    leg(B, false, L);
    var C = sub(T, 1 * u, 0, -T.a + B.late * 0.02 + (B.walk ? sin(B.t - 0.8) * 0.07 : 0)); form(C, '-9 -3, 9 -4, 11 6, 12 20!, 7 18, -7 18, -12 20!, -11 6', CL, { own: true, k: 0.4 }); for (k = 0; k < 4; k++) groove(C, (-6 + k * 4) + ' 0, ' + (-8 + k * 5) + ' 18', 1.8, 1.8); form(C, '0 -3, 6 -3, 7 14, 6.4 25, 3 27!, 0 25, -1 12', LZ, { own: true, k: 0.4 }); [2, 9, 16].forEach(function (y) { rock(C, '-0.6 ' + y + '!, 6.8 ' + y + '!, 6.8 ' + (y + 2.6) + '!, -0.8 ' + (y + 2.6) + '!', GD, { bev: 1 }); }); // kilt and its gilded panel
    rock(T, '-10 -5!, 10 -6!, 10 -1!, -10 0!', GD);
    form(T, '-17 -40, -12 -48, 0 -51, 12 -48, 18 -40, 15 -33, 7 -28, -2 -28, -12 -32', GD, { own: true, k: 0.5 }); form(T, '-15 -40, -9 -46, 0 -48, 10 -46, 15.4 -40, 12 -36, 5 -33, -3 -33, -11 -36', LZ, { own: true, k: 0.3 }); form(T, '-12 -41, -7 -45, 0 -47, 8 -45, 12 -41, 8 -39, 2 -38, -5 -38', GD, { own: true, k: 0.3 }); // the collar
    var N = sub(T, 4 * u, -54 * u, B.val(0, -0.14, 0) + B.late * 0.02 - B.hurt * 0.4); rock(N, '-5 7!, -5 -2!, 5 -2!, 5 7!', OD, { k: 0.6 }); K.Z(1);
    piece(N, '4 -13, 5 -24, 9 -36!, 11 -23, 9 -12', OD); // far ear
    piece(N, '-8 3, -9 -7, -4 -14, 4 -14, 9 -10, 14 -5, 22 -2, 25 1, 23 4, 14 5, 7 7, 0 8', ON); groove(N, '24 2, 15 1.6, 8 3', 1.8, 1.3); piece(N, '-6 -11, -8 -23, -4 -38!, 1 -24, 2 -12', ON); patch(N, '-5 -13, -5 -24, -4 -32, -1 -23, -1 -13', { M: GD }); rock(N, '-9 -6!, -4 -11!, 3 -12!, 3 -9!, -3 -8!, -7 -3!', GD, { bev: 1.2 });
    form(N, '-9 -8, -13 0, -13 13, -10 18!, -6 17, -5 8, -4 -2', GD, { own: true, k: 0.5 }); for (k = 0; k < 4; k++) groove(N, '-14 ' + (2 + k * 4) + ', -5 ' + (1 + k * 4), 2.6, 1.3); eye(N, u, 4.6, -6.6, 4, 2, '#d8a8ff', '#ffffff'); var ln = N(4 * u, -4.4 * u); K.rc(0, ln[0] - 3 * u, ln[1], Math.max(2, 4 * u), 1, '#e0a83a'); K.Z(0);
    var F1; if (B.up <= 0.4) F1 = limb(false);
    K.Z(1); rock(sub(T, -2 * u, -43 * u, 0), '-9 3, -9 -5, -3 -9, 4 -9, 9 -4, 8 3, 2 5, -4 6', GD, { k: 0.7 }); K.Z(0);
    if (B.over) { var c = T(0, -42 * u); K.slash(c, 66 * u, -2.6, 0.5, 12 * u, ['#ffffff', '#e8d0ff', '#a86ae8', '#4a2a88']); K.slash([c[0] - 6 * u, c[1] + 10 * u], 58 * u, 1.9, -0.7, 9 * u, ['#ffffff', '#ffe9a0', '#e0a83a', '#8a5a24']); }
  };

  // the furnace that walks: the smith golem has no head, its face is the fire door in its belly; twin stacks on the
  // shoulders, a sledge for one hand, an anvil for the other. The defective one leaks, limps on a peg and is all patches
  GOLEM.forge = function (W, H, anim, i, n) {
    var B = B0.pose(W, H, anim, i, n, { leg: 26, lean: 0.08, dive: 0.4, rear: -0.24, x: 0.43, dip: 2 }), T = B.T, u = U, k;
    var IR = fin('#59566a', K.METAL), ID = fin('#3c3a4c', K.METAL), IL = fin('#7c7a90', K.METAL), CU = fin('#c06a34', K.METAL), HOT = glow('#ff8a2e'), HL = glow('#ffd36b'), DK = ramp('#2a1218');
    function plate(F, d, M) { rock(F, d, M, { bev: Math.max(1.4, 2.6 * u) }); }
    var L = { len: [13, 12], piece: plate, m: IR, mb: ID, gap: 10, wide: 8, stride: 18, heel: 7, thigh: '-9 -6!, 9 -6!, 10 11!, -10 11!', shin: '-10 -3!, 10 -3!, 12 9!, -12 9!', foot: '-12 -5!, 8 -5!, 16 0!, 17 7!, -13 7!', knee: '-6 -4!, 7 -4!, 8 3!, -6 4!', mk: CU };
    var g = B.key([30, -32], [-12, -98], [52, -22]), hd = B.at(B.hurt ? [24, -40] : [g[0] + (B.walk ? sin(B.t) * 3 : 0), g[1] + B.late * 0.5]), h0 = B.at(B.hurt ? [42, -36] : B.key([42 - (B.walk ? sin(B.t) * 3 : 0), -30 + B.late * 0.5], [42, -46], [30, -30])), wa = B.val(0.95, 3.75, 6.75) + (B.walk ? sin(B.t) * 0.05 : 0);
    function hammer() { // the arm itself is the haft
      K.Z(1); var A = arm(B, T(-3 * u, -44 * u), hd, false, { piece: plate, len: [21, 21], m: IR, mb: ID, upper: '-7 -4!, 7 -4!, 6 21!, -6 21!', fore: '-8 -5!, 8 -5!, 9 8!, 6 20!, -6 20!, -9 8!' }), F = K.frame(hd[0], hd[1], wa + 1.57); rock(A.F, '-10 1!, 10 1!, 10 5!, -10 5!', CU); rock(F, '-4 6!, 4 6!, 4 -12!, -4 -12!', CU); plate(F, '-17 -11!, 17 -11!, 18 -20!, 17 -29!, -17 -29!, -18 -20!', IL); groove(F, '-11 -11, -11 -29', 2.6, 1.5); groove(F, '11 -11, 11 -29', 2.6, 1.5); rock(F, '13 -11!, 18 -11!, 19 -20!, 18 -29!, 13 -29!', HOT, { k: 0.5 }); rock(F, '-18 -11!, -13 -11!, -13 -29!, -18 -29!, -19 -20!', ID); K.Z(0); return F;
    }
    leg(B, true, L); var A0 = arm(B, T(6 * u, -40 * u), h0, true, { piece: plate, len: [18, 17], m: IR, mb: ID, upper: '-6 -4!, 6 -4!, 6 18!, -6 18!', fore: '-7 -4!, 7 -4!, 7 16!, -7 16!' }); // the anvil hand
    var V = K.frame(h0[0], h0[1], B.val(0.05, -0.15, 0.1)); plate(V, '-10 -9!, 8 -9!, 21 -7!, 13 -2!, 6 1!, 5 7!, 11 12!, -11 12!, -6 7!, -7 0!, -13 -4!', IL); groove(V, '-11 -5.6, 14 -5.6', 2, 1.4); if (B.up > 0.4) hammer();
    [[-15, -0.12], [3, 0.1]].forEach(function (q, j) { var S = sub(T, q[0] * u, -47 * u, -T.a + q[1]); plate(S, '-5 6!, 5 6!, 4.6 -16!, -4.6 -16!', j ? ID : IR); rock(S, '-6.6 -15!, 6.6 -15!, 6 -20!, -6 -20!', CU); rock(S, '-4 -20!, 4 -20!, 4 -18!, -4 -18!', HOT, { bev: 1 }); smoke(B, S(0, -21 * u), j ? '#8a8494' : '#6f6a7c', '#4e4a5c', 4); });
    plate(T, '-15 3!, -24 -8!, -27 -26!, -20 -42!, -8 -51!, 8 -51!, 21 -42!, 28 -26!, 26 -9!, 16 3!, 0 7!', IR); patch(T, '-30 -30, -20 -46, -6 -54, -6 -46, -14 -38, -19 -22, -18 -4, -30 -4', { tone: 1 });
    rock(T, '-26 -31!, 27 -32!, 28 -27.4!, -27 -26.4!', CU); for (k = 0; k < 6; k++) rivet(T, -21 + k * 9, -29.6, '#ffd8a0');
    // the face: two vents and a grated door, the fire inside breathing
    var fb = B.idle ? B.br : 0, op = mouth(B); [[4, -38], [16, -38]].forEach(function (q) { rock(T, (q[0] - 5) + ' ' + (q[1] - 3) + '!, ' + (q[0] + 4) + ' ' + (q[1] - 1) + '!, ' + (q[0] + 4) + ' ' + (q[1] + 4) + '!, ' + (q[0] - 4) + ' ' + (q[1] + 3) + '!', DK, { bev: 1 }); if (!K.blink()) rock(T, (q[0] - 3.4) + ' ' + (q[1] - 1) + '!, ' + (q[0] + 3) + ' ' + (q[1] + 0.6) + '!, ' + (q[0] + 3) + ' ' + (q[1] + 3) + '!, ' + (q[0] - 3) + ' ' + (q[1] + 2) + '!', HL, { bev: 1 }); });
    rock(T, '-7 -4!, -9 -16!, -3 -25, 9 -27, 21 -25, 27 -16!, 24 -4!, 9 0!', CU, { bev: 1.6 }); rock(T, '-4 -6!, -6 -15!, -1 -22, 9 -24, 19 -22, 23.6 -15!, 21 -6!, 9 -3!', DK, { bev: 1 });
    rock(T, '-2 -6!, -4 -14!, 0 -20, 9 -22 , 17 -20, 21 -14!, 19 -6!, 9 -4!', HOT, { k: 0.4 }); form(T, '0 -5, 1 -11, 4 -9, 7 ' + (-17 - fb * 2 - op * 3) + ', 10 -10, 13 ' + (-15 - fb * 2) + '!, 16 -9, 18 -5, 9 -4', HL, { own: true, k: 0.4 }); for (k = 0; k < 5; k++) rock(T, (-1.6 + k * 4.8) + ' -4!, ' + (0.6 + k * 4.8) + ' -4!, ' + (0.6 + k * 4.4) + ' -23!, ' + (-1.6 + k * 4.4) + ' -23!', ID, { bev: 1 }); // the grate
    leg(B, false, L);
    if (B.up <= 0.4) hammer();
    K.Z(1); plate(sub(T, -4 * u, -45 * u, 0), '-13 5!, -14 -5!, -6 -12!, 6 -12!, 13 -5!, 12 5!', IL); rock(sub(T, -4 * u, -45 * u, 0), '-14 2!, 13 2!, 12.6 6!, -13.6 6!', CU); K.Z(0);
    for (k = 0; k < 6; k++) { var em = T((2 + (k * 7) % 20) * u, (-18 - ((k * 11 + i * 3) % 26)) * u); K.lit(em[0], em[1], k % 2 ? '#ffd36b' : '#ff8a3d'); }
    if (B.over) { var c = T(-3 * u, -44 * u), e = [hd[0] + cos(wa) * 20 * u, hd[1] + sin(wa) * 20 * u]; slam(B, c, e, ['#ffffff', '#fff0a8', '#ff9a2e', '#c4401e'], '#8a7a7a', 16); for (k = 0; k < 14; k++) { var a = -0.1 - k / 13 * 2.9, r = (12 + (k * 7) % 18) * u; K.lit(e[0] + cos(a) * r, B.gy - 2 * u + sin(a) * r * 0.8, k % 3 ? '#ffd36b' : '#ffffff'); } }
  };
  GOLEM.defect = function (W, H, anim, i, n) {
    var B = B0.pose(W, H, anim, i, n, { leg: 30, lean: 0.26, dive: 0.3, rear: -0.34, x: 0.42, dip: 2 }), T = B.T, u = U, k, lim = B.walk ? sin(B.t) * 0.09 : 0; T = B.T = K.frame(B.hip[0], B.hip[1], B.lean + lim);
    var RS = fin('#a8623c', K.METAL), RD = fin('#6e4234', K.METAL), PT = fin('#6f8fae', K.METAL), IR = fin('#6a6c7e', K.METAL), HOT = glow('#ff8a2e'), HL = glow('#ffd36b'), WD = K.coat(fin('#8a6442', K.SKIN), 6), DK = ramp('#2a1218'), BR = fin('#cf9a48', K.METAL);
    function plate(F, d, M) { rock(F, d, M, { k: 0.6 }); }
    // a good leg behind, a wooden peg in front
    var L = { len: [15, 13], piece: plate, m: RS, mb: RD, gap: 7, wide: 7, stride: 18, thigh: '-8 -5, 0 -8, 8 -5, 8 6, 6 14, -6 14, -8 6', shin: '-7 -3!, 7 -3!, 9 10!, -9 10!', foot: '-10 -4!, 7 -5!, 15 1!, 15 6!, -11 6!' }; leg(B, true, L);
    var h0 = B.at(B.hurt ? [44, -54] : B.key([40, -42 + B.late], [38, -70], [34, -38])), g = B.key([25, -28], [-12, -92], [52, -26]), hd = B.at(B.hurt ? [22, -38] : [g[0] + (B.walk ? sin(B.t) * 3 : 0), g[1] + B.late * 0.5]), wa = B.val(1.1, 3.8, 6.75);
    var s0 = T(9 * u, -36 * u), md = [(s0[0] + h0[0]) / 2 + 2 * u, Math.max(s0[1], h0[1]) + 5 * u], V = K.bez(s0, md, md, h0, 8); for (k = 0; k < 8; k++) K.tube(0, V[k], V[k + 1], 3.4 * u, 3 * u, k % 2 ? IR : RD); // the other arm: a torn cable, spitting
    for (k = 0; k < 3; k++) K.bolt(0, h0, [h0[0] + (4 + (k * 7 + i * 5) % 12) * u, h0[1] + (((k * 11 + i * 7) % 20) - 10) * u], 60 + k, i); form(K.frame(h0[0], h0[1], K.ang(V[6], h0) - 1.57), '-2.4 -2, 2.4 -2, 3 3!, 1 1.6, 0 5!, -1 1.6, -3 3!', BR, { own: true });
    function hammer() { K.Z(1); var A = arm(B, T(-3 * u, -38 * u), hd, false, { piece: plate, len: [20, 19], m: RS, mb: RD, upper: '-6 -4, 0 -7, 6 -4, 5 19, -5 19', fore: '-4 -4!, 4 -4!, 4 18!, -4 18!' }), F = K.frame(hd[0], hd[1], wa + 1.57); plate(A.F, '-7 0!, 7 0!, 6 9!, -6 9!', PT); rivet(A.F, -4, 4); rivet(A.F, 3, 4); rock(F, '-2.4 6!, 2.4 6!, 2.4 -20!, -2.4 -20!', WD); plate(F, '-12 -18!, 13 -17!, 12 -30!, -4 -32!, -13 -30!', IR); groove(F, '-12 -24, -5 -22, -7 -30', 3.4, 1.5); rock(F, '-4 -17!, 4 -17!, 4 -32!, -4 -32!', BR); K.Z(0); }
    if (B.up > 0.4) hammer();
    var S = sub(T, -9 * u, -44 * u, -T.a - 0.5); plate(S, '-4.4 5!, 4.4 5!, 4 -9!, -4 -9!', RD); S = sub(S, 0, -8 * u, 0.9 + B.late * 0.04); plate(S, '-4.4 3!, 4.4 3!, 4 -9!, -4 -9!', RS); rock(S, '-6 -8!, 6 -8!, 5.4 -12!, -5.4 -12!', BR); smoke(B, S(0, -13 * u), '#6f6a7c', '#3c3848', 5); // a bent flue
    plate(T, '-15 3, -22 -8, -24 -24, -19 -40, -7 -48, 8 -47, 19 -39, 24 -24, 22 -8, 14 3, 0 7', RS); plate(T, '-24 -30!, -10 -34!, -8 -18!, -23 -14!', PT); rivet(T, -20, -28); rivet(T, -12, -30); rivet(T, -20, -17.6); rivet(T, -11.4, -20); plate(T, '6 -47!, 18 -40!, 15 -31!, 3 -36!', PT); rivet(T, 8, -43); rivet(T, 14, -38.6); groove(T, '-6 -46, -3 -40, -7 -36, -4 -30', 4, 1.5);
    rock(T, '-3 -4!, -5 -15!, 1 -25, 11 -27, 19 -22!, 21 -10!, 16 -3!', DK, { bev: 1.2 }); rock(T, '-1 -5!, -3 -14!, 2 -22, 11 -24, 16.6 -20!, 18.4 -10!, 14 -5!', HOT, { k: 0.4 }); form(T, '0 -5, 2 -13, 5 -10, 8 ' + (-20 - B.br * 2) + '!, 11 -10, 14 ' + (-16 - B.br) + '!, 16 -6, 8 -4', HL, { own: true, k: 0.4 });
    var D = sub(T, 20 * u, -22 * u, 0.5 + B.late * 0.12 + (B.walk ? sin(B.t * 2) * 0.14 : 0) + B.hit * 0.5); plate(D, '-1 -2!, 9 0!, 11 16!, 1 18!', RD); for (k = 0; k < 3; k++) rock(D, '2 ' + (3 + k * 4.4) + '!, 8 ' + (3.6 + k * 4.4) + '!, 8 ' + (5.4 + k * 4.4) + '!, 2 ' + (4.8 + k * 4.4) + '!', HOT, { bev: 1 }); // the fire door hangs off one hinge
    var hp = T(6 * u, 2 * u), ft = B0.foot(B, false, 2, 18, 5, 7), an = [ft[0], ft[1] - ft[2] * u], F = bone(hp, an, 28); rock(F, '-4 6!, 4 6!, 2.6 27!, -2.6 27!', WD); plate(F, '-8 -4!, 8 -4!, 7 8!, -7 8!', RS); rock(F, '-5 8!, 5 8!, 4.6 12!, -4.6 12!', BR); rock(F, '-3.6 24!, 3.6 24!, 3.6 28!, -3.6 28!', IR); // the peg
    var N = sub(T, 10 * u, -49 * u, B.val(-0.1, -0.3, 0.1) + B.late * 0.04 + (B.walk ? sin(B.t * 2 - 0.7) * 0.08 : 0) - B.hurt * 0.4); rock(N, '-3 8!, 3 8!, 2.4 -2!, -2.4 -2!', IR); K.Z(1); plate(N, '-10 1!, -11 -9!, -5 -15, 5 -15, 11 -9!, 12 1!, 0 4!', RS); plate(N, '-11 -8!, -5 -15, 1 -15!, -1 -6!', PT); form(N, '1 -4, 3 -10, 8 -11, 12 -7, 11 -2, 6 0', BR, { own: true, k: 0.6 }); form(N, '3 -4, 4.4 -8.6, 8 -9.4, 10.4 -6.6, 9.4 -3, 6 -1.8', i % 5 === 3 && !B.hit ? DK : HL, { own: true, k: 0.4 }); groove(N, '4 -9, 7 -6, 6 -2', 3, 1.3); rock(N, '2 2!, 12 1!, 12 4!, 3 5!', DK, { bev: 1 }); rock(sub(N, -8 * u, -12 * u, -0.5 + B.late * 0.2), '-1 0!, 1 0!, 0.6 -9!, -0.6 -9!', IR, { k: 0.4 }); var an2 = sub(N, -8 * u, -12 * u, -0.5 + B.late * 0.2)(0, -10 * u); K.rc(0, an2[0] - u, an2[1] - u, Math.max(2, 2.4 * u), Math.max(2, 2.4 * u), '#ef5a45'); K.Z(0); // cracked lamp for an eye
    if (B.up <= 0.4) hammer(); K.Z(1); plate(sub(T, -3 * u, -39 * u, 0), '-9 4, -10 -4, -4 -9, 5 -9, 10 -3, 9 4, 0 7', PT); K.Z(0);
    for (k = 0; k < 2; k++) { var bf = (B.f * 2 + k * 0.5) % 1; if (B.walk || B.hurt || B.over) { var bp = T((20 + bf * 10) * u, (-30 + bf * bf * 40 - k * 8) * u); K.rc(0, bp[0], bp[1], 2, 2, '#cf9a48'); } } // it sheds bolts
    if (B.over) { var c = T(-3 * u, -38 * u), e = [hd[0] + cos(wa) * 24 * u, hd[1] + sin(wa) * 24 * u]; slam(B, c, e, ['#ffffff', '#ffe0b0', '#d88a4a', '#8a4a34'], '#8a7a7a', 12); }
  };

  // the prism golem: no stone at all, a cluster of great cut crystals hanging in the air round one white heart; light
  // breaks into colours on every facet
  GOLEM.prism = function (W, H, anim, i, n) {
    var B = B0.pose(W, H, anim, i, n, { leg: 40, lean: 0.06, dive: 0.26, rear: -0.24, x: 0.44 }), T = B.T, u = U, k, bob = function (j, a) { return sin(B.t + j * 1.3) * (a || 1.6) * u * (B.walk || B.idle ? 1 : 0.4); };
    var A1 = fin('#c8b4ff', K.GLOSS), A2 = fin('#8fd8ff', K.GLOSS), A3 = fin('#ff9ed4', K.GLOSS), A4 = fin('#ffe48a', K.GLOSS), A5 = fin('#8ff0c0', K.GLOSS), AW = fin('#f0ecff', K.GLOSS), AD = fin('#7a68c4', K.GLOSS), HRT = glow('#ffffff'), op = B.hurt * 5 + B.up * 2;
    function cr(F, d, M, fs) { gem(F, d, M, fs, { bev: 1.2 }); }
    var h1 = B.at(B.hurt ? [28, -52] : B.key([33 + (B.walk ? -sin(B.t) * 5 : 0), -34], [-10, -88], [54, -30])), h0 = B.at(B.hurt ? [48, -58] : B.key([45 + (B.walk ? sin(B.t) * 5 : 0), -42], [36, -92], [46, -44]));
    function hand(p, far, a) {
      var F = K.frame(p[0], p[1] + bob(far ? 3 : 1), a), M = far ? AD : A1; if (!far) K.Z(1); cr(F, '0 -14!, 9 -5!, 9 6!, 0 13!, -9 6!, -9 -5!', M, [['0 -14!, 9 -5!, 0 -2!, -9 -5!', -1], ['0 -2!, 9 -5!, 9 6!, 0 13!', far ? A2 : A3], ['0 -2, 0 13, -4 11, -4 -3', 1]]); [[8, -9, 0.7], [12, 0, 1.4], [9, 9, 2.1]].forEach(function (q, j) { var S = sub(F, (q[0] + op * 0.3) * u, q[1] * u, q[2]); cr(S, '-2.4 0!, 0 -11!, 2.4 0!, 0 3!', [A2, A4, A3][j], [['0 -11, 0 3, 3 1', 1]]); }); if (!far) K.Z(0);
    }
    function chain(p0, p1, far) { for (var j = 1; j < 3; j++) { var p = K.mix(p0, p1, j / 3), F = K.frame(p[0], p[1] + bob(j + (far ? 4 : 0), 1), K.ang(p0, p1) - 1.57 + j); if (!far) K.Z(1); cr(F, '0 -8!, 6 -1!, 3 7!, -4 6!, -6 -2!', far ? AD : j === 1 ? A2 : A1, [['0 -8, 6 -1, 0 0, -6 -2', -1], ['0 0, 3 7, -4 6', 1]]); if (!far) K.Z(0); } }
    var sh0 = T(8 * u, -38 * u), sh1 = T(-4 * u, -38 * u); chain(sh0, h0, true); hand(h0, true, 0.2 - B.up * 0.6 + B.hit * 0.4);
    // the spindle it hovers on
    var P = sub(T, 1 * u, 2 * u, -B.lean * 1.2 + B.late * 0.03); cr(P, '-12 -2!, 0 -7!, 12 -2!, 8 14!, 0 ' + (34) + '!, -8 14!', A1, [['-12 -2!, 0 -7!, 12 -2!, 0 2!', AW], ['0 2!, 12 -2!, 8 14!, 0 34!', A2], ['0 2!, 0 34!, -3 22!, -4 1!', 1]]);
    [[-19, 4, 0.2], [18, 6, -0.3], [-13, 20, 0.5], [14, 22, -0.6]].forEach(function (q, j) { var F = sub(P, (q[0] + (q[0] > 0 ? op : -op)) * u, q[1] * u + bob(j + 5, 2), q[2] + sin(B.t + j) * 0.1); cr(F, '0 -7!, 4 0!, 0 8!, -4 0!', [A3, A5, A4, A2][j], [['0 -7, 0 8, 5 0', 1]]); });
    if (B.up > 0.4) { chain(sh1, h1, false); hand(h1, false, -0.5); }
    // the great stone: an octagon cut like a jewel
    cr(T, '-9 -4!, -22 -15!, -24 -32!, -12 -47!, 8 -48!, 22 -34!, 23 -17!, 11 -5!', A1, [['-12 -47!, 8 -48!, 10 -38!, -10 -37!', AW], ['-12 -47!, -10 -37!, -14 -21!, -22 -15!, -24 -32!', A3], ['8 -48!, 22 -34!, 23 -17!, 14 -21!, 10 -38!', A2], ['-22 -15!, -14 -21!, 14 -21!, 23 -17!, 11 -5!, -9 -4!', AD], ['-14 -21!, 14 -21!, 11 -5!, 2 -4.6!', A5], ['-10 -37!, 2 -37.6!, -6 -21!, -14 -21!', -1]]);
    var c = T(0, -29 * u), q = 4.6 + B.br * 0.6 + B.up * 2; form(K.frame(c[0], c[1], 0), '0 ' + -q * 1.7 + '!, ' + q * 0.4 + ' ' + -q * 0.4 + '!, ' + q * 1.7 + ' 0!, ' + q * 0.4 + ' ' + q * 0.4 + '!, 0 ' + q * 1.7 + '!, ' + -q * 0.4 + ' ' + q * 0.4 + '!, ' + -q * 1.7 + ' 0!, ' + -q * 0.4 + ' ' + -q * 0.4 + '!', HRT, { own: true, k: 0.3 }); // the heart
    [[-17, -46, -0.5, 17, A2], [-8, -50, -0.16, 22, A3], [16, -42, 0.6, 14, A4]].forEach(function (z, j) { shard(T, z[0], z[1] - op * 0.4, z[2], z[3], z[4], 0.24); });
    // head: one cut diamond with a visor of light
    var N = sub(T, 8 * u, (-61 - op * 0.6) * u + bob(2), B.val(0, -0.2, 0.2) - B.hurt * 0.4); cr(N, '0 -14!, 11 -6!, 14 1!, 6 11!, -5 10!, -12 0!, -9 -8!', A1, [['0 -14!, 11 -6!, 1 -4!, -9 -8!', AW], ['1 -4!, 11 -6!, 14 1!, 6 11!', A2], ['-9 -8!, 1 -4!, -1 10!, -5 10!, -12 0!', A3]]); if (!K.blink()) { rock(N, '1 -3!, 13 -4!, 13 0!, 3 1!', HRT, { bev: 1 }); }
    if (B.up <= 0.4) { chain(sh1, h1, false); hand(h1, false, B.val(0.1, 0, 0.9)); }
    // a thread of rainbow thrown on the air
    var RB = ['#ff8a9a', '#ffc87a', '#fff08a', '#9af0b0', '#8fd0ff', '#c8a0ff']; if (!B.hurt) for (k = 0; k < 6; k++) for (var j = 0; j < 20; j++) { var a = 2.5 + j * 0.045, r = (54 + k * 1.5) * u; if ((j + k + i) % 5) K.lit(c[0] + cos(a) * r, c[1] + sin(a) * r * 0.9, RB[k]); }
    if (B.over) for (k = 0; k < 6; k++) { var y0 = h1[1] + (k * 2.6 - 7) * u; for (j = 0; j < 44 - Math.abs(k - 2.5) * 5; j++) { K.lit(h1[0] + (12 + j) * u, y0 + j * (k - 2.5) * 0.14 * u, RB[k]); K.lit(h1[0] + (12 + j) * u, y0 + j * (k - 2.5) * 0.14 * u + 1, j % 7 === 0 ? '#ffffff' : RB[k]); } } // the beam
  };
})();
