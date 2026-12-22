// Golems: each is built round one idea (a gatehouse, a geode, an iceberg, a cairn, a wound-up toy ...) and cut from
// outlines drawn by hand (client/creature.js, "drawn forms"), on the skeleton of client/giants.js. Stone parts are masses
// of their own with a chiselled bevel, so joints read as gaps between blocks. Units: hundredths of the height.
O.part('', function () {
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
  B0.cut = { unit: function (H) { U = H / 100; }, G: G, glow: glow, rough: rough, smooth: smooth, rock: rock, gem: gem, shard: shard, rivet: rivet, smoke: smoke, leg: leg, arm: arm, slam: slam }; // for the drawers in the next files
  var GOLEM = {};
  var KIND = [[/브로큰/, 'broken'], [/글레이셜/, 'glacial'], [/썬 파이어/, 'sun'], [/오닉스/, 'onyx'], [/디펙트/, 'defect'], [/스미스/, 'forge'], [/록키 가드/, 'cairn'], [/프리즘/, 'prism'], [/레이크/, 'lake'], [/결정의/, 'geode'], [/고대 오토마톤/, 'antique'], [/^가드 골렘/, 'gate'],
    [/타락한 정령/, 'fallen'], [/아이스 가디언/, 'centaur'], [/툼 가드/, 'coffin'], [/포지 가드/, 'blades'], [/라이트 가드/, 'seraph'], [/크리스탈 가드/, 'knight'], [/템페스트/, 'totem'], [/로열 가드 골렘/, 'royal'], [/로열 가드 오토/, 'wheel'], [/자동인형/, 'doll'], [/방어 봇/, 'bot']];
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
    // light goes in at the front and leaves by the back in its six colours
    var RB = ['#ff8a9a', '#ffc87a', '#fff08a', '#9af0b0', '#8fd0ff', '#c8a0ff'], c0 = T(-14 * u, -27 * u), j, y; if (!B.hurt) for (j = 0; j < 46 * u; j++) { var hw = 5 * u + j * 0.32; for (y = Math.ceil(-hw); y < hw; y++) { var bd = Math.floor((y / hw + 1) * 3), fl = (45 - Math.abs(bd - 2.5) * 3 - (bd * 5 + (i >> 1)) % 4 * 1.6) * u; if (j < fl) K.haze(c0[0] - j, c0[1] + y + j * 0.24, RB[bd]); if (j < fl * 0.62) K.haze(c0[0] - j, c0[1] + y + j * 0.24, RB[bd]); } }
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
    if (B.over) for (k = 0; k < 6; k++) { var y0 = h1[1] + (k * 2.6 - 7) * u; for (j = 0; j < 44 - Math.abs(k - 2.5) * 5; j++) { K.lit(h1[0] + (12 + j) * u, y0 + j * (k - 2.5) * 0.14 * u, RB[k]); K.lit(h1[0] + (12 + j) * u, y0 + j * (k - 2.5) * 0.14 * u + 1, j % 7 === 0 ? '#ffffff' : RB[k]); } } // the beam
  };
  // ---- the guardians: each keeps its post in a body of its own ----
  // a fallen spirit guardian: empty armour worn by violet fire, legs burnt away, its halo broken, the chains that held it
  // still on its wrists
  GOLEM.fallen = function (W, H, anim, i, n) {
    var B = B0.pose(W, H, anim, i, n, { leg: 42, lean: 0.2, dive: 0.5, rear: -0.36, x: 0.44, dip: -3 }), T = B.T, u = U, k; B.hip[1] += sin(B.t) * 1.6 * u; T = B.T = K.frame(B.hip[0], B.hip[1], B.lean);
    var AR = fin('#4a3f66', K.METAL), AD = fin('#312a48', K.METAL), AL = fin('#6d5f92', K.METAL), GD = fin('#c89a4a', K.METAL), F1 = glow('#a23cf0'), F2 = glow('#e08aff'), F0_ = ramp('#5a1f9a'), IR = fin('#6a6c80', K.METAL), DK = ramp('#140c22');
    function plate(F, d, M) { rock(F, d, M, { k: 0.5 }); }
    var h1 = B.at(B.hurt ? [14, -52] : B.key([23 + (B.walk ? -sin(B.t) * 3 : 0), -36 + B.late], [-16, -88], [50, -26])), h0 = B.at(B.hurt ? [38, -56] : B.key([39 + (B.walk ? sin(B.t) * 3 : 0), -40 - B.late], [34, -78], [44, -36]));
    // the fire it stands in
    var sw = sin(B.t) * 3, s2 = cos(B.t * 1.0 + 1) * 3, bk = -B.lean * 0.7 - B.hit * 0.5 + B.up * 0.2, Q = sub(T, 0, -3 * u, bk);
    form(Q, '-15 -6, 13 -6, 17 6, 12 18, ' + (15 + sw) + ' 27!, 6 23, ' + (4 + s2) + ' 36!, -3 26, ' + (-10 + sw) + ' 41!, -12 27, ' + (-22 + s2) + ' 32!, -18 17, -20 5', F0_, { own: true, k: 0.4 }); form(Q, '-11 -5, 10 -5, 12 6, 7 15, ' + (9 + sw * 0.7) + ' 21!, 2 17, ' + (-2 + s2 * 0.8) + ' 29!, -7 19, ' + (-14 + sw * 0.6) + ' 25!, -13 12, -14 4', F1, { own: true, k: 0.4 }); form(Q, '-6 -5, 6 -5, 6 4, 2 9, ' + (1 + sw * 0.4) + ' 17!, -4 10, ' + (-8 + s2 * 0.4) + ' 14!, -8 5', F2, { own: true, k: 0.4 });
    // the broken halo
    var C = T(-2 * u, -56 * u), hr = B.idle || B.walk ? sin(B.t) * 0.1 : 0; [[-2.9, -1.7], [-1.5, -0.75], [-0.4, 0.5], [2.0, 3.1]].forEach(function (q, j) { var d = [], a, m, R = 19 + (B.hurt + B.up) * 4 + (j % 2) * 1.6; for (m = 0; m <= 4; m++) { a = q[0] + (q[1] - q[0]) * m / 4; d.push((cos(a) * R).toFixed(1) + ' ' + (sin(a) * R).toFixed(1) + (m % 4 ? '' : '!')); } for (m = 4; m >= 0; m--) { a = q[0] + (q[1] - q[0]) * m / 4; d.push((cos(a) * (R - 3.6)).toFixed(1) + ' ' + (sin(a) * (R - 3.6)).toFixed(1) + (m % 4 ? '' : '!')); } rock(K.frame(C[0], C[1], hr), d.join(','), GD, { bev: 1.2 }); });
    function chain(h, a, m) { var p = [h[0], h[1]], v = a; for (var j = 0; j < m; j++) { v += (1.57 - v) * 0.24; var q = [p[0] + cos(v) * 4.4 * u, p[1] + sin(v) * 4.4 * u]; K.tube(0, p, q, (j % 2 ? 1.8 : 3) * u, (j % 2 ? 1.8 : 3) * u, IR); p = q; } }
    function limb(far) {
      if (!far) K.Z(1); var h = far ? h0 : h1, M = far ? AD : AR, sh = T((far ? 7 : -3) * u, -37 * u), el = K.ik(sh, h, 20 * u, 18 * u, 1), F = bone(sh, el, 20); form(F, '-4 -4, 4 -4, 4 21, -4 21', F1, { own: true, k: 0.4 }); plate(F, '-6 2!, 6 1!, 5 14!, -5 15!', M); F = bone(el, h, 18); form(F, '-4 -4, 4 -4, 4 18, -4 18', F2, { own: true, k: 0.4 }); plate(F, '-10 -4!, -4 -9!, 5 -6!, 8 0!, 6 14!, -6 14!', far ? AD : AL); rock(F, '-6.6 10!, 6.6 10!, 6.6 14!, -6.6 14!', GD);
      chain(F(0, 13 * u), 1.57 + (B.hit ? 1.7 : B.up ? -0.6 : 0) + sin(B.t - 1) * 0.35, far ? 4 : 6); var hf = K.frame(h[0], h[1], F.a); hf.u = u; plate(hf, '-7 -3!, 6 -4!, 8 3!, 4 7!, -5 7!', M); [[6, 3, -0.7], [2, 6, -0.3], [-3, 6, 0.1]].forEach(function (q) { var c = sub(hf, q[0] * u, q[1] * u, q[2] + B.up * -0.5); form(c, '-2 -1, 2 -1, 1.6 5, -0.6 11!, -1.8 5', M, { own: true }); }); if (!far) K.Z(0);
    }
    limb(true); if (B.up > 0.4) limb(false);
    // the shell of a breastplate, fire showing at the waist and through the split
    form(T, '-9 4, -10 -10, -8 -20, 8 -20, 10 -10, 8 4', F1, { own: true, k: 0.4 }); plate(T, '-10 -1!, 10 -2!, 12 5!, 3 9!, -9 7!', AR); plate(T, '-13 -14!, -17 -30!, -14 -42!, -5 -47!, 7 -47!, 15 -41!, 18 -30!, 14 -17!, 5 -12!, -5 -11!', AR); fold(T, '-15 -26, 0 -21, 17 -27', 2.2, 4); rock(T, '4 -44!, 9 -36!, 5 -31!, 10 -22!, 6 -15!, 3 -24!, 6 -30!, 1 -36!', F2, { bev: 1 }); rock(T, '-15 -42!, 14 -43!, 12 -37!, -13 -36!', GD); // split open
    var N = sub(T, 6 * u, -51 * u, B.val(-0.1, -0.24, -0.2) + B.late * 0.03 - B.hurt * 0.4), fl = sin(B.t * 2) * 2; K.Z(1);
    form(N, '-8 0, -11 -11, ' + (-15 + fl) + ' -20!, -7 -17, ' + (-7 + fl) + ' -29!, 0 -19, ' + (4 + fl) + ' -25!, 5 -14, 6 -4', F1, { own: true, k: 0.4 }); form(N, '-4 0, -7 -9, ' + (-7 + fl * 0.7) + ' -17!, -1 -12, ' + (fl * 0.6) + ' -19!, 4 -10, 5 -3', F2, { own: true, k: 0.4 });
    plate(N, '-9 -6!, -3 -11!, 6 -11!, 12 -6!, 14 1!, 10 8!, 7 6!, 4 10!, -4 9!, -9 4!', AL); rock(N, '1 -4.6!, 13 -5.4!, 13.6 -1.4!, 5 -0.4!', DK, { bev: 1 }); eye(N, u, 6, -4, 4, 2, '#f0c8ff', '#ffffff'); groove(N, '3 8, 4 2', 2, 1.3); groove(N, '7 6, 8 1', 2, 1.3);
    form(N, '-4 -8, -12 -13, -15 -22, -11 -32!, -10 -22, -6 -16, 1 -11', AD, { own: true }); form(N, '6 -10, 10 -16, 10 -26, 16 -32!, 15 -22, 14 -14, 10 -8', AD, { own: true }); K.Z(0); // horns
    if (B.up <= 0.4) limb(false); K.Z(1); plate(sub(T, -4 * u, -39 * u, 0), '-12 5!, -13 -4!, -19 -13!, -5 -11!, 6 -11!, 12 -3!, 10 6!, 1 9!', AL); K.Z(0);
    for (k = 0; k < 6; k++) { var em = T((-20 + (k * 11) % 38) * u, (-14 - ((k * 13 + i * 4) % 52)) * u); K.lit(em[0], em[1], k % 2 ? '#e8b0ff' : '#a23cf0'); }
    if (B.over) { var sc = T(-3 * u, -38 * u); [0, 6, 12].forEach(function (q) { K.slash([sc[0] - q * u, sc[1]], K.dst(sc, h1) + (8 - q * 0.4) * u, -1.9, K.ang(sc, h1) + 0.1, 5 * u, ['#ffffff', '#f0c8ff', '#a23cf0', '#5a1f9a']); }); }
  };

  // the ice guardian: a centaur cut from a glacier, icicles for mane and tail, a crown of rime and a long lance
  GOLEM.centaur = function (W, H, anim, i, n) {
    var B = B0.pose(W, H, anim, i, n, { leg: 45, lean: 0.05, dive: 0.3, rear: -0.1, x: 0.55, dip: -7 }), u = U, k, tilt = B.val(0, -0.5, 0.12) - B.hurt * 0.2 + (B.walk ? sin(B.t * 2) * 0.03 : 0), HB = K.frame(B.hip[0], B.hip[1], tilt), T = B.T;
    var IC = fin('#86c8f0', K.GLOSS), ID = fin('#5090cc', K.GLOSS), IL = fin('#c4ecfc', K.GLOSS), DP = fin('#3a6cb0', K.GLOSS), SV = fin('#a8b8d0', K.METAL), WH = ramp('#eef6fc');
    function ice(F, d, M) { rock(F, d, M, { bev: Math.max(1.2, 1.8 * u) }); }
    function legC(px, py, far, hind, ph) {
      var hp = HB(px * u, py * u), gx = B.hip[0] + (px + (hind ? -2 : 3)) * u, ft = B.walk ? K.step(B.f + ph, gx, 24 * u, 9 * u, B.gy) : [gx + (far ? 7 : 0) * u + B.hit * (hind ? -5 : 8) * u, B.gy, 0], M = far ? ID : IC;
      if (!hind && B.up) { ft = [hp[0] + (16 - (far ? 6 : 0)) * u * B.up + (1 - B.up) * (ft[0] - hp[0]), hp[1] + (16 + (far ? 7 : 0)) * u * B.up + (1 - B.up) * (ft[1] - hp[1]), B.up]; }
      var hk = hind ? [ft[0] - 5 * u, ft[1] - 15 * u] : [ft[0] - 0.6 * u, ft[1] - 13 * u], kn = K.ik(hp, hk, (hind ? 17 : 16) * u, 14 * u, hind ? -1 : 1), F;
      F = bone(hk, ft, 14); ice(F, '-3 -2!, 3 -2!, 3 9!, -3 9!', M); form(F, '-5 7, -2 4, 4 5, 7 9, 9 14!, -6 14!, -7 11', WH, { own: true, tex: 1 }); F = bone(kn, hk, 14); ice(F, '-4 -2!, 4 -2!, 3 14!, -3 14!', M); F = bone(hp, kn, 17); ice(F, hind ? '-10 -8!, 4 -12!, 11 -3!, 7 9!, 4 17!, -5 17!, -9 7!' : '-7 -7!, 4 -8!, 8 0!, 5 16!, -4 16!, -8 4!', M);
    }
    legC(-1, 9, true, false, 0.5); legC(-36, 8, true, true, 0.0);
    // tail
    var tw = (B.walk ? sin(B.t * 2) * 0.1 : B.late * 0.05) + B.up * 0.3; [[0.75, 24], [0.5, 30], [0.25, 26], [0.02, 18]].forEach(function (q, j) { shard(HB, -42, -1 + j, -3.14 + q[0] + tw, q[1], j % 2 ? IC : IL, 0.13); });
    var sh1 = T(-1 * u, -27 * u), sh0 = T(7 * u, -27 * u), g = B.key([22, -54], [-6, -72], [30, -54]), hd = B.at(B.hurt ? [16, -60] : [g[0] + B.late * 0.3, g[1] + B.late * 0.5]), la = B.val(-1.12, -0.36, 0.1) + (B.walk ? sin(B.t * 2) * 0.03 : 0); if (B.up) hd[1] -= 16 * u * B.up;
    function at(d) { return [hd[0] + cos(la) * d * u, hd[1] + sin(la) * d * u]; }
    function lance() { var F = K.frame(hd[0], hd[1], la + 1.57); rock(F, '-1.5 26!, 1.5 26!, 1.5 -16!, -1.5 -16!', SV); gem(F, '-5 -14!, 5 -14!, 3 -30!, 0 -66!, -3 -30!', IL, [['0 -66, 1 -12, 7 -12, 5 -34', 1]]); ice(F, '-8 -11!, 0 -14!, 8 -11!, 5 -6!, -5 -6!', IC); }
    var h0 = at(-13), A = arm(B, sh0, h0, true, { len: [17, 16], piece: ice, m: IC, mb: ID, upper: '-5 -3!, 5 -3!, 4 17!, -4 17!', fore: '-5 -3!, 5 -3!, 4 15!, -4 15!' });
    if (B.up <= 0.4 && !B.hit) lance();
    // the barrel of the horse, facets along it
    ice(HB, '11 -10!, 14 0!, 11 12!, 0 18!, -16 17!, -32 15!, -42 9!, -45 -1!, -40 -10!, -26 -12!, -10 -9!, 0 -13!', IC); patch(HB, '16 -2, 6 4, -10 4, -26 2, -46 4, -40 20, 12 20', { tone: 1 }); patch(HB, '-10 -12, 0 -16, 12 -12, 6 -4, -8 -2', { tone: -1 }); patch(HB, '-46 -4, -40 -14, -28 -14, -32 -2, -40 4', { tone: -1 }); groove(HB, '-24 -10, -28 2, -24 14', 2.4, 1.5); groove(HB, '-4 -8, -8 4, -4 16', 2.4, 1.5);
    form(HB, '-46 -6, -38 -14, -26 -15, -10 -12, -8 -6, -13 -7, -15 0!, -19 -7, -24 1!, -28 -7, -34 4!, -38 -5, -43 2!', WH, { own: true }); // snow on its back
    legC(-36, 9, false, true, 0.5); legC(1, 9, false, false, 0.0);
    ice(T, '-8 4!, -10 -8!, -13 -22!, -10 -32!, 4 -34!, 13 -30!, 14 -18!, 10 -6!, 10 4!', IL); patch(T, '-14 -34, -4 -34, -4 -10, -6 6, -14 6', { tone: 1 }); rock(T, '2 -26!, 8 -28!, 11 -21!, 6 -14!, 1 -20!', DP, { bev: 1.2 }); groove(T, '-9 -10, 0 -7, 11 -11', 2.4, 1.5);
    var N = sub(T, 4 * u, -36 * u, B.val(0, 0.16, 0.06) - tilt * 0.4 + B.late * 0.02 - B.hurt * 0.4); K.Z(1); [[-6, 0, -2.5, 17], [-7, -6, -2.0, 18], [-6, -11, -1.5, 16]].forEach(function (q, j) { shard(N, q[0], q[1], q[2] + B.late * 0.05 + (B.walk ? sin(B.t * 2 - 1) * 0.1 : 0) - B.hit * 0.3, q[3], j % 2 ? IC : IL, 0.18); }); // mane
    ice(N, '-7 3!, -8 -8!, -2 -14!, 6 -14!, 11 -8!, 11 0!, 7 7!, 0 6!', IL); ice(N, '-1 -8!, 12 -8!, 11 -4!, 1 -3!', DP); eye(N, u, 5, -6.6, 4, 2, '#f4fbff', '#ffffff'); groove(N, '4 6, 6 -2', 2, 1.3); [[-5, -12, -0.5, 13], [0, -13, -0.12, 18], [5, -13, 0.22, 14], [9, -10, 0.6, 9]].forEach(function (q, j) { shard(N, q[0], q[1], q[2], q[3], j % 2 ? IL : IC, 0.2); }); K.Z(0); // crown of rime
    if (B.up > 0.4 || B.hit) { K.Z(1); lance(); K.Z(0); }
    K.Z(1); A = arm(B, sh1, hd, false, { len: [17, 17], piece: ice, m: IC, mb: ID, upper: '-6 -3!, 6 -3!, 5 17!, -5 17!', fore: '-6 -4!, 6 -4!, 5 14!, -5 14!' }); blockFist(hd, la, IL, 0.6); ice(sub(T, -2 * u, -28 * u, 0), '-10 5!, -11 -3!, -5 -10!, 5 -9!, 10 -2!, 8 6!, 0 8!', IL); shard(T, -9, -34, -0.8, 14, IC, 0.22); shard(T, -3, -36, -0.4, 13, IL, 0.22); K.Z(0);
    if (B.over) { var tip = at(66); for (k = -2; k <= 2; k++) for (var j = 0; j < 40 - Math.abs(k) * 9; j++) K.lit(tip[0] - (j * 1.0 + 4) * u, tip[1] - j * sin(la) * u + k * 4 * u, k ? '#a8dcf4' : '#ffffff'); for (k = 0; k < 7; k++) { var a = -1.6 + k * 0.53 + la; shard(K.frame(tip[0], tip[1], 0), cos(a) * 5, sin(a) * 5, a + 1.57, 7 + k % 3 * 3, IL, 0.2); } }
  };

  // the tomb guard: a stone coffin that gets up. A king's face carved on the lid; the lid swings, and what lies inside
  // swings a bronze sickle-sword
  GOLEM.coffin = function (W, H, anim, i, n) {
    var B = B0.pose(W, H, anim, i, n, { leg: 17, lean: 0.03, dive: 0.34, rear: -0.2, x: 0.44, dip: 2 }), T = B.T, u = U, k;
    T = B.T = K.frame(B.hip[0], B.hip[1], B.lean + (B.walk ? sin(B.t) * 0.07 : 0));
    var SA = rough('#d0a468'), SD = rough('#8e6a48'), SL = smooth('#e6c48a'), DK = ramp('#241420'), GD = fin('#e2a93a', K.METAL), LZ = fin('#2f6fb0', K.GLOSS), TQ = fin('#3fa89a', K.GLOSS), RD = ramp('#a83a34'), BD = ramp('#d8c8a0'), BZ = fin('#c07a3a', K.METAL), GL = glow('#ffd36b');
    var L = { len: [8, 8], m: SA, mb: SD, gap: 9, wide: 7, stride: 14, heel: 6, thigh: '-8 -6!, 8 -6!, 8 8!, -8 8!', shin: '-7 -3!, 7 -3!, 8 6!, -8 6!', foot: '-9 -5!, 8 -5!, 13 0!, 13 6!, -10 6!' };
    var op = B.val(0.16, 0.95, 0.5) + (B.idle ? B.late * 0.05 : 0) + B.hurt * 0.3, g = B.key([27, -36], [0, -100], [50, -22]), hd = B.at(B.hurt ? [26, -44] : [g[0], g[1] + B.late]), wa = B.val(-0.7, -2.2, 0.75);
    leg(B, true, L);
    rock(T, '-19 3!, -20 -40!, -13 -66!, 0 -75!, 13 -66!, 17 -40!, 15 3!', SD); rock(T, '-13 -1!, -14 -39!, -8 -61!, 0 -68!, 11 -62!, 14 -39!, 12 -1!', DK, { bev: 1 }); // the box and the dark in it
    var N = sub(T, 6 * u, -52 * u, B.val(0, -0.1, 0.2) - B.hurt * 0.3); form(N, '-8 6, -9 -5, -4 -12, 4 -12, 9 -6, 9 2, 6 8, 0 10', BD, { own: true, k: 0.7 }); groove(N, '-8 -6, 0 -3, 9 -7', 1.8, 1.4); groove(N, '-9 0, 0 3, 9 0', 1.8, 1.4); groove(N, '-6 6, 6 -10', 1.8, 1.4); if (!K.blink()) { var ep = N(4 * u, -2.6 * u); K.rc(0, ep[0], ep[1], Math.max(2, 3 * u), Math.max(1, 2 * u), '#ffd36b'); }
    leg(B, false, L);
    function sword() {
      K.Z(1); var sh = T(12 * u, -38 * u), el = K.ik(sh, hd, 18 * u, 18 * u, 1); [[sh, el], [el, hd]].forEach(function (q) { var F = bone(q[0], q[1], 20); form(F, '-3.6 -3, 3.6 -3, 3.4 21, -3.4 21', BD, { own: true, k: 0.8 }); for (k = 0; k < 5; k++) groove(F, '-4 ' + (k * 4 + 2.4) + ', 4 ' + k * 4, 1.6, 1.3); });
      for (k = 0; k < 3; k++) { var m = K.mix(sh, el, 0.3 + k * 0.3), R = sub(K.frame(m[0], m[1], 0), 0, 0, 0.2 + B.late * 0.1 - B.hit * 0.8 + k * 0.2); form(R, '-1.4 0, 1.4 0, 1.6 ' + (8 + k * 3) + ', -0.6 ' + (9 + k * 3) + '!, -1.6 6', BD, { own: true }); }
      var F = K.frame(hd[0], hd[1], wa + 1.57); rock(F, '-1.8 8!, 1.8 8!, 1.8 -12!, -1.8 -12!', BZ); form(F, '-2 -11!, 2 -11!, 3 -19, 10 -26, 12 -35, 7 -46!, 6 -36, 2 -29, -3 -22', BZ, { own: true, k: 0.6 }); fold(F, '3 -18, 9 -27, 9 -36, 7 -45', 2, 1.8); rock(F, '-3.4 -9!, 3.4 -9!, 3 -13!, -3 -13!', GD); blockFist(hd, wa, BD, 0.52); K.Z(0);
    }
    sword();
    // the lid, hinged on the far side, swinging out over the front
    var w = Math.max(0.42, cos(op)), LF = K.frame(T((-1 + op * 11) * u, 1 * u)[0], T(0, 1 * u)[1], T.a + op * 0.05); function X(d) { return d.replace(/(-?[\d.]+) (-?[\d.]+)/g, function (m, a, b) { return (a * w).toFixed(2) + ' ' + b; }); } K.Z(1);
    rock(LF, X('-19 2!, -20 -40!, -13 -65!, 0 -74!, 14 -65!, 18 -40!, 16 2!'), SA); rock(LF, X('-15 -1!, -16 -40!, -10 -62!, 0 -69!, 11 -62!, 14.4 -40!, 13 -1!'), SL);
    form(LF, X('-13 -36, -14 -50, -9 -61, 0 -66, 9 -61, 13 -50, 12 -36, 7 -33, 7 -46, -6 -46, -7 -33'), LZ, { own: true, k: 0.5 }); [-42, -48, -54].forEach(function (y) { patch(LF, X('-14 ' + y + ', -7 ' + (y + 1) + ', -7 ' + (y + 3) + ', -14 ' + (y + 2)), { M: GD }); patch(LF, X('6 ' + (y + 1) + ', 14 ' + y + ', 14 ' + (y + 2) + ', 6 ' + (y + 3)), { M: GD }); });
    form(LF, X('-6 -42, -6.4 -52, -4 -58, 1 -60, 6 -57, 7.4 -50, 6 -42, 1 -38'), GD, { own: true, k: 0.8 }); rock(LF, X('-0.4 -50!, 2.4 -50!, 3.4 -45!, -0.6 -45!'), GD, { bev: 1 }); [[-4.4, -51], [3.4, -51]].forEach(function (q) { var p = LF(q[0] * w * u, q[1] * u); K.rc(0, p[0], p[1], Math.max(2, 3 * u * w), Math.max(1, 1.6 * u), '#241420'); if (B.up || B.hit) K.rc(0, p[0] + 1, p[1], Math.max(1, 1.4 * u * w), Math.max(1, 1.2 * u), '#ffd36b'); }); var mt = LF(-1.6 * w * u, -42.4 * u); K.rc(0, mt[0], mt[1], Math.max(2, 5 * u * w), 1, '#6a3a1c'); rock(LF, X('-1 -39!, 3 -39!, 2.4 -31!, -0.4 -31!'), LZ, { bev: 1 });
    [[-29, TQ], [-24, GD], [-20, RD]].forEach(function (q, j) { form(LF, X((-13 + j) + ' ' + q[0] + ', 0 ' + (q[0] + 4) + ', ' + (12 - j) + ' ' + q[0] + ', ' + (12 - j) + ' ' + (q[0] + 3.4) + ', 0 ' + (q[0] + 7.4) + ', ' + (-13 + j) + ' ' + (q[0] + 3.4)), q[1], { own: true, k: 0.3 }); }); // painted collar
    [[-7, -10], [0, -8], [7, -10]].forEach(function (q, j) { rock(LF, X((q[0] - 2) + ' ' + (q[1] - 3) + '!, ' + (q[0] + 2) + ' ' + (q[1] - 3) + '!, ' + (q[0] + 2) + ' ' + (q[1] + 6) + '!, ' + (q[0] - 2) + ' ' + (q[1] + 6) + '!'), j === 1 ? RD : LZ, { bev: 1 }); }); K.Z(0);
    for (k = 0; k < 6; k++) { var q2 = T((-14 + (k * 9) % 28) * u, (-4 + (k * 5 + i * 3) % 16) * u); K.lit(q2[0], q2[1], '#e6c48a'); } // sand still running out
    if (B.over) slam(B, T(4 * u, -36 * u), [hd[0] + cos(wa) * 26 * u, hd[1] + sin(wa) * 26 * u], ['#ffffff', '#ffe9b0', '#e2a93a', '#8a5a2c'], '#d0a468', 13);
  };

  // the forge guard: everything the forge threw away, on its feet. Shields for shoulders and face, a mane of unfinished
  // blades, and in its fists a sword still red from the fire
  GOLEM.blades = function (W, H, anim, i, n) {
    var B = B0.pose(W, H, anim, i, n, { leg: 30, lean: 0.34, dive: 0.3, rear: -0.36, x: 0.46, dip: 2 }), T = B.T, u = U, k;
    var IR = fin('#6a6f84', K.METAL), ID = fin('#444759', K.METAL), IL = fin('#a4acc0', K.METAL), BZ = fin('#b8743a', K.METAL), HOT = glow('#ff8a2e'), HL = glow('#ffe08a'), RD = fin('#9a3034', K.GLOSS), BL = fin('#38568e', K.GLOSS), LT = fin('#6a4430', K.SKIN), DK = ramp('#1c1622');
    function plate(F, d, M) { rock(F, d, M, { k: 0.55 }); }
    function blade(F, x, y, a, l, w, j) { var Q = sub(F, x * u, y * u, a); if (j % 3 === 2) { form(Q, -w + ' 2!, ' + w + ' 2!, ' + w * 1.5 + ' ' + -l * 0.5 + ', ' + w * 0.2 + ' ' + -l + '!, ' + -w * 0.3 + ' ' + -l * 0.5, IL, { own: true, k: 0.4 }); } else { gem(Q, -w + ' 2!, ' + -w + ' ' + -l * 0.8 + '!, 0 ' + -l + '!, ' + w + ' ' + -l * 0.8 + '!, ' + w + ' 2!', j % 2 ? IR : IL, [['0 ' + -l + ', 0 3, ' + w * 1.4 + ' 3, ' + w * 1.4 + ' ' + -l, 1]]); } }
    var L = { len: [15, 14], piece: plate, m: IR, mb: ID, gap: 6, wide: 11, stride: 22, thigh: '-8 -6, 0 -10, 9 -6, 9 5, 6 14, -5 14, -9 5', shin: '-6 -4!, 2 -7!, 7 -3!, 8 5!, 5 13!, -5 13!, -7 5!', foot: '-8 -4!, 3 -6!, 11 -1!, 16 5!, 15 6!, -9 6!', knee: '-5 -4!, 3 -7!, 7 0!, 3 5!, -5 4!', mk: BZ };
    var g = B.key([28, -30], [-20, -78], [46, -24]), hd = B.at(B.hurt ? [20, -40] : [g[0], g[1] + B.late * 0.5]), wa = B.val(-0.55, -2.4, 0.42) - B.hurt * 0.5;
    leg(B, true, L);
    var h0 = [hd[0] - cos(wa) * 9 * u, hd[1] - sin(wa) * 9 * u]; arm(B, T(9 * u, -34 * u), h0, true, { len: [18, 18], piece: plate, m: IR, mb: ID, upper: '-5 -4, 0 -7, 5 -4, 5 18, -5 18', fore: '-5 -4, 5 -4, 5 16, -5 16' });
    [[-19, -14, -1.65, 26, 2.6], [-22, -21, -1.35, 34, 3], [-22, -29, -1.05, 38, 3.2], [-18, -36, -0.74, 41, 3], [-12, -41, -0.46, 36, 3.2], [-6, -44, -0.18, 30, 2.6]].forEach(function (q, j) { blade(T, q[0] + 6, q[1] + 2, q[2] + B.late * 0.02 * (j % 2 ? 1 : -1) - B.up * 0.12 + B.hit * 0.18 + (B.walk ? sin(B.t * 2 + j) * 0.03 : 0), q[3], q[4], j); }); // the mane of blades
    function sword() {
      K.Z(1); var F = K.frame(hd[0], hd[1], wa + 1.57); gem(F, '-4.4 -9!, -5 -46!, 0 -57!, 5 -46!, 4.4 -9!', HOT, [['0 -57, 1 -8, 8 -8, 8 -46', HL]], { k: 0.3 }); rock(F, '-9 -8!, 9 -8!, 8 -12!, -8 -12!', BZ); rock(F, '-1.8 14!, 1.8 14!, 1.8 -8!, -1.8 -8!', LT); rock(F, '-3 13!, 3 13!, 2 17!, -2 17!', BZ);
      for (k = 0; k < 5; k++) { var e = F(((k * 7) % 9 - 4) * u, (-14 - k * 8 - (i * 2 + k) % 5) * u); K.lit(e[0], e[1] - 5 * u, k % 2 ? '#ffd36b' : '#ff8a3d'); }
      arm(B, T(-1 * u, -34 * u), hd, false, { len: [19, 18], piece: plate, m: IR, mb: ID, upper: '-6 -4, 0 -8, 6 -4, 6 19, -6 19', fore: '-7 -5!, 0 -8!, 7 -4!, 5 16!, -5 16!' }); blockFist(hd, wa, ID, 0.62); K.Z(0);
    }
    if (B.up > 0.4) sword();
    plate(T, '-11 5!, -13 -8!, -17 -24!, -13 -36!, -3 -42!, 9 -40!, 16 -30!, 15 -14!, 11 4!, 0 8!', ID); [['-14 -10!, 14 -13!, 14 -7!, -13 -4!', BZ], ['-16 -21!, 16 -24!, 15.6 -17!, -14 -14!', IR]].forEach(function (q) { plate(T, q[0], q[1]); }); rock(T, '0 -34!, 7 -36!, 10 -29!, 3 -26!', HOT, { bev: 1 }); plate(T, '-10 1!, 10 -1!, 13 9!, 6 14!, 1 9!, -5 15!, -13 9!', LT);
    leg(B, false, L);
    // the face: a dented kite shield, two slits
    var N = sub(T, 14 * u, -42 * u, B.val(-0.28, 0.1, -0.24) + B.late * 0.02 - B.hurt * 0.3); K.Z(1); plate(N, '-7 -12!, 1 -15!, 10 -12!, 12 -3!, 8 8!, 2 15!, -4 9!, -8 -1!', RD); rock(N, '-0.6 -15!, 3 -15!, 4.6 14!, 1 15!', BZ, { bev: 1 }); rock(N, '-7 -5.6!, 12 -6.4!, 11.6 -2.6!, -7 -1.6!', BZ, { bev: 1 }); [[-4.4, -5], [6.4, -5.2]].forEach(function (q) { var p = N(q[0] * u, q[1] * u), a = Math.max(2, 4 * u); K.rc(0, p[0], p[1], a, Math.max(2, 2.6 * u), '#1c1216'); if (!K.blink()) K.rc(0, p[0] + 1, p[1] + 0.5 * u, a - 1, Math.max(1, 1.6 * u), '#ffb24a'); }); K.Z(0);
    if (B.up <= 0.4) sword();
    var S = sub(T, -3 * u, -35 * u, 0.12 + B.up * -0.4 + B.hit * 0.3); K.Z(1); form(S, '-13 0, -10 -10, 0 -14, 10 -10, 13 0, 10 10, 0 13, -10 10', BL, { own: true, k: 0.6 }); form(S, '-13 0, -10 -10, 0 -14, 10 -10, 13 0, 10 10, 0 13, -10 10, -7 7, 0 9.4, 7 7, 9.4 0, 7 -7, 0 -10, -7 -7, -9.4 0', IL, { own: true, k: 0.3 }); rock(S, '-3.4 0, 0 -3.4, 3.4 0, 0 3.4', BZ, { k: 0.8 }); K.Z(0); // a round shield for a shoulder
    if (B.over) slam(B, T(-1 * u, -34 * u), [hd[0] + cos(wa) * 48 * u, hd[1] + sin(wa) * 48 * u], ['#ffffff', '#fff0a8', '#ff9a2e', '#c4401e'], '#6a6f84', 15);
  };

  // the light guard: an angel off a cathedral wall. Marble robe to the ground, wings of gilded blades, a ring of light and
  // a sword as tall as itself
  GOLEM.seraph = function (W, H, anim, i, n) {
    var B = B0.pose(W, H, anim, i, n, { leg: 43, lean: 0.02, dive: 0.26, rear: -0.14, x: 0.46, dip: -3 }), T = B.T, u = U, k;
    var MB = smooth('#e4dcc8'), MD = smooth('#a49cae'), ML = smooth('#f8f2e2'), GD = fin('#e6b040', K.METAL), GK = fin('#a87428', K.METAL), LG = glow('#fff0a8'), ST = fin('#c8d4e8', K.METAL), BLU = ramp('#4a6ab8');
    var flap = B.idle ? B.late * 0.06 : B.walk ? sin(B.t * 2) * 0.08 : 0, g = B.key([20, -46], [2, -102], [44, -36]), hd = B.at(B.hurt ? [16, -54] : [g[0], g[1] + B.late * 0.4]), wa = B.val(-1.42, -2.35, 0.55);
    function wing(far) { // three ranks of blades fanned from the shoulder
      var R = T((far ? 3 : -6) * u, -41 * u), sp = B.val(0, 0.35, -0.5) + flap + B.hurt * 0.3; if (far) sp += 0.3; [[10, 27, 4.2, 0.98], [8, 19, 4, 0.72], [6, 12, 3.6, 0.5]].forEach(function (q, row) { for (var j = 0; j < q[0] - 3; j++) { var a = -0.42 - sp * 0.5 - j * (0.25 + sp * 0.02) * (1 + row * 0.1), F = K.frame(R[0], R[1], a), r0 = 5 + row * 0, l = (q[1] + 25 - j * (3.4 - row)) * (far ? 0.92 : 1); form(sub(F, 0, -r0 * u, 0), '-2.4 2, 2.4 2, ' + q[2] * 0.8 + ' ' + -l * 0.7 + ', 0 ' + -l + '!, ' + -q[2] * 0.7 + ' ' + -l * 0.66, far ? (row ? MD : GK) : row === 0 ? GD : row === 1 ? MB : ML, { own: true, k: 0.6 }); } });
    }
    wing(true);
    var hc = T(3 * u, -64 * u), hr = 13 + B.br * 0.5; for (k = 0; k < 16; k++) { var a = k / 16 * 2 * PI + B.t / 16, p = [hc[0] + cos(a) * hr * u, hc[1] + sin(a) * hr * u]; form(K.frame(p[0], p[1], a), '-1.6 -2.7, 1.6 -2.7, 1.6 2.7, -1.6 2.7', LG, { own: true, k: 0.2 }); if (k % 4 === 0) form(K.frame(p[0], p[1], a + 1.57), '-2 -1!, 0 -9!, 2 -1!', LG, { own: true, k: 0.2 }); } // the ring
    wing(false);
    var h0 = [hd[0] - cos(wa) * 8 * u, hd[1] - sin(wa) * 8 * u]; arm(B, T(6 * u, -39 * u), h0, true, { len: [17, 17], piece: function (F, d, M) { rock(F, d, M, { k: 0.8 }); }, m: MB, mb: MD, upper: '-5 -3, 5 -3, 5 17, -6 17', fore: '-4 -3, 4 -3, 3.4 16, -3.4 16' });
    // the robe falls to the ground and trails
    var tr = (B.walk ? 4 + sin(B.t * 2) * 1.4 : B.late * 0.8) + B.hit * 5 - B.up * 2, R0 = K.frame(B.hip[0], B.hip[1], B.lean * 0.3); form(R0, '-9 -6, 8 -7, 11 6, 13 22, ' + (17 + B.hit * 5) + ' 43!, 6 42, -4 43.4!, -14 42, ' + (-24 - tr) + ' 43.4!, -18 28, -13 10', MB, { own: true, k: 0.7 }); ['-7 6, -10 22, ' + (-15 - tr * 0.6) + ' 40', '-3 2, -4 20, -7 40'].forEach(function (d) { groove(R0, d, 3, 2.2); }); groove(R0, '9 4, 11 22, 12 40', 2.4, 1.8); form(R0, '14 38, ' + (17 + B.hit * 5) + ' 43.4!, 6 43, -4 43.8!, -14 43, ' + (-24 - tr) + ' 43.8!, ' + (-21 - tr * 0.8) + ' 38, -12 39, -4 40, 6 39', GD, { own: true, k: 0.4 });
    form(R0, '-1 -5, 7 -5, 8 12, 9 30, 4 34!, 0 30, -1 12', BLU, { own: true, k: 0.4 }); form(R0, '3 6, 5 10, 3 14, 1 10', GD, { own: true, k: 0.4 }); form(R0, '3.6 18, 5.6 22, 4 26, 1.6 22', GD, { own: true, k: 0.4 }); // the sash with its suns
    rock(T, '-10 2, -11 -10, -13 -24, -10 -36, -1 -41, 8 -39, 14 -31, 13 -20, 9 -8, 10 1, 0 5', ML, { k: 0.75 }); fold(T, '-9 -30, -2 -22, 3 -12', -2, 5); rock(T, '-9 -27!, 2 -23!, 13 -28!, 13 -20!, 4 -13!, -8 -17!', GD); rock(T, '-11 -3!, 10 -5!, 10.6 0!, -11 2!', GD); form(T, '3 -25, 6 -20, 4 -16, 0 -20', LG, { own: true, k: 0.3 });
    var N = sub(T, 3 * u, -46 * u, B.val(0.04, -0.12, 0.1) + B.late * 0.02 - B.hurt * 0.4); rock(N, '-4 8, -4 -1, 4 -1, 5 7', MD, { k: 0.6 }); K.Z(1); form(N, '-7 2, -12 -5, -11 -15, -4 -21, 5 -20, 9 -15, 4 -13, 0 -8, -2 0, -6 7, -10 9', ML, { own: true }); groove(N, '-10 -8, -5 -15, 4 -17', 1.8, 1.6); groove(N, '-8 0, -5 -8, -1 -12', 1.8, 1.6); rock(N, '-3 0, -4 -9, 0 -15, 6 -15, 10 -10, 10.6 -6, 13 -3!, 10.6 -1.6, 10 2, 5 5, 0 4', ML, { k: 0.75 }); rock(N, '-10 -11!, 9 -16!, 10 -13!, -9 -7.6!', GD); eye(N, u, 5.4, -8, 3.6, 2, '#b8702a', '#fff0a8'); groove(N, '10 0.4, 7 0.6', 1.6, 1.2); K.Z(0);
    (function () { K.Z(1); var F = K.frame(hd[0], hd[1], wa + 1.57); gem(F, '-3.8 -11!, -4 -52!, 0 -62!, 4 -52!, 3.8 -11!', ST, [['0 -62, 0.4 -10, 7 -10, 7 -52', 1]], { k: 0.5 }); rock(F, '-0.8 -14!, 1 -14!, 0.8 -44!, -0.6 -44!', LG, { bev: 1 }); rock(F, '-11 -9!, -8 -13!, 8 -13!, 11 -9!, 3 -7!, -3 -7!', GD); rock(F, '-1.7 11!, 1.7 11!, 1.7 -8!, -1.7 -8!', BLU, { k: 0.6 }); rock(F, '-3 12, 0 9, 3 12, 0 15', GD, { k: 0.6 });
      var A = arm(B, T(-3 * u, -39 * u), hd, false, { len: [18, 17], piece: function (F, d, M) { rock(F, d, M, { k: 0.8 }); }, m: MB, mb: MD, upper: '-6 -4, 0 -7, 6 -4, 7 12, 9 20!, 2 17, -8 21!, -7 8', fore: '-4 -3, 4 -3, 3.6 16, -3.6 16' }); blockFist(hd, wa, ML, 0.5); K.Z(0); })();
    if (B.over) { var c = T(-3 * u, -39 * u), e = [hd[0] + cos(wa) * 52 * u, hd[1] + sin(wa) * 52 * u]; K.slash(c, K.dst(c, e), -2.7, K.ang(c, e), 19 * u, ['#ffffff', '#fffbe0', '#ffe08a', '#e6b040']); for (k = 0; k < 9; k++) { var fx = e[0] + (k * 6 - 24) * u, fl = (10 + (k * 7) % 16) * u; for (var j = 0; j < fl; j++) K.lit(fx, B.gy - j - 1, j < fl * 0.6 ? '#ffffff' : '#ffe08a'); } }
  };
  // the crystal guard: a chess knight come off its board, cut from ruby. It has no legs, it hops on its turned foot, and
  // levels a halberd with the arms nobody expects of it
  GOLEM.knight = function (W, H, anim, i, n) {
    var hop = B0.pose(W, H, anim, i, n, { leg: 0, lean: 0, x: 0.44 }), u = U, k, hf = (hop.f * 2) % 1, hy = hop.walk ? Math.max(0, sin(hf * PI * 2 - 0.9)) * 13 : hop.up * 6 - hop.hit * 1, sq = hop.walk ? (hy > 0 ? 0 : 2.4) : hop.br * 0.6, B = B0.pose(W, H, anim, i, n, { leg: 40 + hy - sq, lean: 0.02 + (hop.walk ? cos(hf * PI * 2 - 0.9) * 0.1 : 0), dive: 0.36, rear: -0.26, x: 0.44, dip: 0 }), T = B.T;
    var RB = fin('#d8385e', K.GLOSS), RL = fin('#f47a96', K.GLOSS), RD = fin('#8e2450', K.GLOSS), RW = fin('#ffc4d4', K.GLOSS), GD = fin('#e2b04a', K.METAL), GL = glow('#ffe0ea'), WD = fin('#5a3450', K.SKIN);
    var g = B.key([27, -46], [-4, -84], [40, -30]), hd = B.at(B.hurt ? [22, -52] : [g[0], g[1] - hy + B.late * 0.5]), wa = B.val(-1.3, -2.45, 0.62) - B.hurt * 0.3;
    function at(d) { return [hd[0] + cos(wa) * d * u, hd[1] + sin(wa) * d * u]; }
    function hal() {
      K.Z(1); var F = K.frame(hd[0], hd[1], wa + 1.57); rock(F, '-1.6 32!, 1.6 32!, 1.6 -34!, -1.6 -34!', WD, { k: 0.6 }); rock(F, '-2.4 32!, 2.4 32!, 0 38!', GD); gem(F, '-3 -33!, 3 -33!, 4 -44!, 0 -57!, -4 -44!', RW, [['0 -57, 0 -32, 7 -32, 7 -46', 1]]); gem(F, '2 -36!, 9 -44!, 16 -45!, 17 -33!, 12 -22!, 8 -27!, 2 -28!', RL, [['16 -46!, 18 -32!, 12 -21!, 11 -34!', RW], ['2 -29, 9 -33, 12 -21, 6 -24', 1]]); gem(F, '-2 -36!, -9 -39!, -14 -33!, -9 -31!, -2 -28!', RB, [['-2 -31, -14 -33, -9 -28, -2 -27', 1]]); rock(F, '-3 -26!, 3 -26!, 3 -30!, -3 -30!', GD); K.Z(0);
    }
    var h0 = at(-15); function facArm(sh, h, far) { return arm(B, sh, h, far, { len: [17, 17], m: RB, mb: RD, upper: '-4.6 -4!, 3 -6!, 5.6 0!, 4 17!, -4 17!', fore: '-5 -4!, 4 -5!, 6 4!, 3 15!, -3 15!, -6 4!' }); }
    facArm(T(6 * u, -24 * u), h0, true); blockFist(h0, wa, RD, 0.5); if (B.up > 0.4) { hal(); }
    // the turned foot and stem of a chessman
    var P = K.frame(B.hip[0], B.hip[1], B.lean * 0.4), y1 = 40 - 1; rock(P, '-19 ' + (y1 - 9) + '!, 17 ' + (y1 - 9) + '!, 21 ' + (y1 - 5) + '!, 21 ' + y1 + '!, -23 ' + y1 + '!, -23 ' + (y1 - 5) + '!', RD); patch(P, '-24 ' + (y1 - 6) + ', 22 ' + (y1 - 6) + ', 18 ' + (y1 - 10) + ', -20 ' + (y1 - 10), { tone: -1 }); rock(P, '-16 ' + (y1 - 14) + '!, 14 ' + (y1 - 14) + '!, 16 ' + (y1 - 8) + '!, -18 ' + (y1 - 8) + '!', GD);
    gem(P, '-9 -2!, 8 -2!, 7 10!, 12 25!, -14 25!, -9 10!', RB, [['-9 -2, -3 -2, -3 10, -7 26, -15 26, -10 10', -1], ['3 -2, 9 -2, 8 10, 14 26, 5 26, 3 10', 1]]); rock(P, '-13 -4!, 12 -4!, 12 1!, -13 1!', GD);
    // the horse: chest, arched neck, mane of shards
    [[-16, -14, -1.3, 13], [-20, -23, -1.05, 16], [-20, -33, -0.8, 17], [-15, -43, -0.5, 17], [-8, -50, -0.2, 15]].forEach(function (q, j) { shard(T, q[0] + 5, q[1], q[2] + B.late * 0.03 - B.hit * 0.25 + (B.walk ? -cos(hf * PI * 2) * 0.12 : 0), q[3], j % 2 ? RW : RL, 0.24); });
    gem(T, '-12 -3!, -17 -14!, -16 -30!, -8 -46!, 4 -53!, 14 -47!, 13 -36!, 9 -30!, 15 -20!, 13 -8!, 10 -3!', RB, [['-12 -3, -18 -14, -17 -30, -9 -46, -4 -48, -8 -30, -8 -14, -6 -3', RL], ['9 -30!, 16 -20!, 13 -3!, 4 -3!, 5 -16!', RD], ['-8 -30, 2 -34, 5 -16, -8 -14', -1]]);
    var N = sub(T, 6 * u, -46 * u, B.val(0.06, -0.22, 0.12) - B.hurt * 0.4 + B.late * 0.02), op = mouth(B); K.Z(1); shard(N, 0, -6, 0.1, 13, RL, 0.24); shard(N, -5, -6, -0.15, 14, RB, 0.24);
    if (op) gem(N, '2 6!, 18 11!, 17 ' + (13 + op * 3) + '!, 6 ' + (13 + op * 4) + '!', RD, []); gem(N, '-8 2!, -6 -8!, 2 -11!, 10 -7!, 23 3!, 24 9!, 19 12!, 10 9!, 2 11!, -5 9!', RB, [['-6 -8!, 2 -11!, 10 -7!, 23 3!, 14 3!, 3 -4!', RW], ['14 3!, 24 3!, 24 10!, 19 13!, 10 9!', RL], ['-8 2!, 3 -4!, 2 11!, -5 10!', 1]]); eye(N, u, 5, -3.4, 4, 2.4, '#5a1030', '#ffffff'); var ns = N(20 * u, 6 * u); K.rc(0, ns[0], ns[1], Math.max(1, 1.8 * u), Math.max(1, 1.4 * u), '#5a1030'); rock(N, '9 -9!, 12.6 -6!, 9.4 10!, 6 10!', GD, { bev: 1 }); K.Z(0);
    if (B.up <= 0.4) hal(); K.Z(1); facArm(T(-3 * u, -23 * u), hd, false); blockFist(hd, wa, RL, 0.56); gem(sub(T, -3 * u, -24 * u, 0), '-9 4!, -10 -4!, -3 -10!, 6 -8!, 9 0!, 6 7!, -2 8!', RL, [['-10 -4, -3 -10, 6 -8, 0 -2', RW]]); K.Z(0);
    if (B.over) { slam(B, T(-3 * u, -24 * u), at(48), ['#ffffff', '#ffd8e4', '#f47a96', '#8e2450'], '#f47a96', 15); for (k = 0; k < 5; k++) shard(K.frame(at(46)[0] + (k * 8 - 16) * u, B.gy, 0), 0, 0, (k - 2) * 0.2, 9 + (k * 5) % 7, k % 2 ? RL : RB, 0.22); }
  };

  // the tempest guardian: a great stone face with a storm for hair and beard, and two stone hands; nothing else is needed
  GOLEM.totem = function (W, H, anim, i, n) {
    var B = B0.pose(W, H, anim, i, n, { leg: 48, lean: 0, dive: 0.28, rear: -0.22, x: 0.44, dip: -4 }), u = U, k, by = sin(B.t) * 2; B.hip[1] += by * u; var T = K.frame(B.hip[0], B.hip[1], B.lean + (B.walk ? 0.08 : 0));
    var ST = rough('#7d8ea8'), SD = rough('#566482'), SL = smooth('#a4b4c8'), BOLT = glow('#fff08a'), CY = glow('#a8f0ff'), C1 = fin('#5c6c94', K.SKIN), C2 = fin('#8896b8', K.SKIN), C3 = fin('#b8c4dc', K.SKIN), DK = ramp('#1a2036');
    function cloud(F, list, M) { list.forEach(function (q, j) { var p = F((q[0] + sin(B.t + j * 1.4) * 1.2) * u, (q[1] + cos(B.t + j * 0.9) * 0.9) * u), r = q[2] * u; form(K.frame(p[0], p[1], j), -r / u + ' 0, ' + -0.7 * q[2] + ' ' + -0.72 * q[2] + ', 0 ' + -q[2] + ', ' + 0.74 * q[2] + ' ' + -0.7 * q[2] + ', ' + q[2] + ' 0, ' + 0.7 * q[2] + ' ' + 0.72 * q[2] + ', 0 ' + q[2] + ', ' + -0.72 * q[2] + ' ' + 0.7 * q[2], M, { k: 1 }); }); }
    cloud(T, [[-26, -30, 8], [-30, -18, 7], [-25, -6, 8], [-17, 8, 8], [-20, -40, 7]], C1);
    function hand(h, far, pose) { // an open palm, or a fist that falls
      var F = K.frame(h[0], h[1] + cos(B.t + (far ? 2 : 0)) * 1.4 * u, pose), M = far ? SD : ST; if (!far) K.Z(1);
      if (B.up > 0.5 || B.hit) { blockFist([h[0], h[1]], pose, M, 1.25); } else { rock(F, '-9 -5!, 2 -9!, 9 -5!, 9 6!, 0 10!, -9 7!', M); [[8, -5, 0.9, 9], [10, -0.5, 1.35, 10], [9, 4.4, 1.8, 9]].forEach(function (q) { var S = sub(F, q[0] * u, q[1] * u, q[2]); rock(S, '-2.4 2!, -2.4 ' + -q[3] * 0.6 + '!, 2.4 ' + -q[3] * 0.6 + '!, 2.4 2!', M); rock(sub(S, 0, -q[3] * 0.62 * u, 0.5), '-2.2 1!, -2 ' + -q[3] * 0.5 + '!, 2 ' + -q[3] * 0.5 + '!, 2.2 1!', M); }); rock(sub(F, 1 * u, -8 * u, 0.4), '-2.6 2!, -2 -8!, 2 -8!, 2.6 2!', M); }
      var S2 = sub(F, -3 * u, 0, 0); if (!far) { rock(S2, '-3 -3!, 3 -3!, 3 -1!, 0 -1!, 3 4!, 1 4!, -2 0!, -3 0!', CY, { bev: 1 }); K.Z(0); }
    }
    var h1 = B.at(B.hurt ? [30, -40] : B.key([34 + (B.walk ? sin(B.t) * 4 : 0), -26], [4, -108], [48, -12])), h0 = B.at(B.hurt ? [44, -54] : B.key([42 - (B.walk ? sin(B.t) * 4 : 0), -62], [32, -106], [56, -14])); hand(h0, true, B.val(-0.3, 0.1, 0.2)); if (B.up > 0.4) hand(h1, false, 0);
    // the face: a slab with a brow, cut in broad planes
    rock(T, '-20 -36!, -12 -46!, 8 -47!, 19 -38!, 22 -20!, 19 4!, 11 18!, -4 21!, -16 12!, -22 -10!', ST); groove(T, '-20 -14, -10 -18, -6 -34', 2.6, 1.6); groove(T, '-17 6, -8 0, -9 -12', 2.4, 1.6);
    rock(T, '-17 -33!, -9 -42!, 7 -43!, 16 -35!, 15 -29!, -15 -27!', SL); rock(T, '-3 -39!, 2 -39!, -0.6 -34.6!, 3.4 -34.6!, -3.4 -28!, -1 -33!, -4.6 -33!', BOLT, { bev: 1 }); // a bolt cut in the brow
    [[-9, -22], [9, -23]].forEach(function (q, j) { rock(T, (q[0] - 6) + ' ' + (q[1] - 3) + '!, ' + (q[0] + 6) + ' ' + (q[1] - (j ? 5 : 1)) + '!, ' + (q[0] + 5) + ' ' + (q[1] + 5) + '!, ' + (q[0] - 5) + ' ' + (q[1] + 5) + '!', DK, { bev: 1 }); if (!K.blink()) rock(T, (q[0] - 3.4) + ' ' + (q[1] - 0.6) + '!, ' + (q[0] + 4) + ' ' + (q[1] - 1.4) + '!, ' + (q[0] + 3) + ' ' + (q[1] + 3.6) + '!, ' + (q[0] - 3) + ' ' + (q[1] + 3.6) + '!', CY, { bev: 1 }); });
    rock(T, '-1 -26!, 5 -27!, 8 -9!, 5 -5!, -3 -5!, -4 -9!', SL); var op = mouth(B); rock(T, '-9 0!, 13 -1!, 12 ' + (6 + op * 6) + '!, -8 ' + (7 + op * 6) + '!', DK, { bev: 1 }); rock(T, '-7 1!, 11 0.4!, 10.6 3!, -6.6 3.4!', SL, { bev: 1 }); for (k = 0; k < 4; k++) groove(T, (-3 + k * 4) + ' 0, ' + (-3 + k * 4) + ' 4', 2, 1.2); if (op) rock(T, '-6 5!, 10 4.6!, 9 ' + (5 + op * 5) + '!, -5 ' + (6 + op * 5) + '!', BOLT, { k: 0.3 }); rock(T, '-13 -14!, -9 -16!, -7 -4!, -12 -2!', SD, { bev: 1 });
    // storm above and below
    cloud(T, [[-19, -46, 8], [-9, -53, 9], [2, -54, 9], [12, -48, 7.4], [-26, -36, 6]], C2); cloud(T, [[-12, -56, 6], [0, -60, 6.4]], C3); K.Z(1); cloud(T, [[-14, 16, 8], [-4, 22, 8.4], [7, 19, 7.6], [15, 12, 6], [0, 30, 6.4], [-9, 28, 5.4]], C2); cloud(T, [[2, 24, 5], [-7, 20, 4.6]], C3); K.Z(0);
    if (B.up <= 0.4) hand(h1, false, B.val(0.2, 0, 0.3));
    for (k = 0; k < 3; k++) { var p0 = T((-14 + k * 11) * u, (30 + (k % 2) * 4) * u); if ((k + i) % 3 !== 0 || B.up) K.bolt(0, p0, [p0[0] + (((k * 7 + i * 5) % 9) - 4) * u, Math.min(B.gy - 1, p0[1] + 15 * u)], 30 + k * 7, i); }
    if (B.up > 0.5) { K.bolt(0, h1, h0, 11, i); K.bolt(0, h1, h0, 47, i); } if (B.over) { K.slash(T(0, -20 * u), K.dst(T(0, -20 * u), h1) + 10 * u, -1.8, K.ang(T(0, -20 * u), h1) + 0.1, 15 * u, ['#ffffff', '#fff6c0', '#a8f0ff', '#5c6c94']); for (k = 0; k < 4; k++) K.bolt(0, [h1[0] + (k * 9 - 12) * u, h1[1] - 26 * u], [h1[0] + (k * 12 - 18) * u, B.gy - 1], 90 + k * 13, i); K.dust(0, h1[0], B.gy - 1, 12, Math.max(1, 1.6 * u), '#a4b4c8'); }
  };

  // the royal guard golem: full plate and a tower shield as tall as the man behind it, crimson plume, blue cloak, halberd
  GOLEM.royal = function (W, H, anim, i, n) {
    var B = B0.pose(W, H, anim, i, n, { leg: 40, lean: 0.03, dive: 0.32, rear: -0.2, x: 0.42 }), T = B.T, u = U, k;
    var SV = fin('#a8b2c8', K.METAL), SD = fin('#6c7690', K.METAL), SL = fin('#d4dcea', K.METAL), GD = fin('#e2aa3a', K.METAL), BL = ramp('#2f4f9e'), RD = ramp('#c4323e'), DK = ramp('#1a1c2c'), WD = K.coat(fin('#6a4430', K.SKIN), 6);
    function plate(F, d, M) { rock(F, d, M, { k: 0.75 }); }
    var L = { len: [19, 19], piece: plate, m: SV, mb: SD, gap: 6, wide: 9, stride: 24, lift: 7, thigh: '-8 -7, 0 -10, 8 -7, 9 4, 6 18, -5 18, -9 4', shin: '-6 -4!, 3 -6!, 7 -2!, 7 6, 5 17!, -5 17!, -8 7', foot: '-7 -4!, 3 -6!, 10 -2!, 16 5!, 15 6!, -8 6!', knee: '-5 -4!, 3 -7!, 8 0!, 3 6!, -5 4!', mk: GD };
    var g = B.key([-15, -44], [-22, -88], [32, -40]), hd = B.at(B.hurt ? [-16, -50] : [g[0], g[1] + B.late * 0.4]), wa = B.val(-1.98, -2.5, 0.4) + (B.walk ? sin(B.t * 2) * 0.03 : 0), sx = B.key([27, -31], [30, -36], [16, -34]), sh = B.at([sx[0] - B.hurt * 5, sx[1] + (B.walk ? sin(B.t * 2) : B.late * 0.5)]);
    // the cloak
    var bl = B.late * 1.6 + (B.walk ? 5 : 0) + B.hit * 11 - B.up * 4; form(T, '-6 -41, 5 -43, 4 -20, -3 6, ' + (-10 - bl * 0.6) + ' 35!, ' + (-17 - bl) + ' 31, ' + (-24 - bl * 1.3) + ' 34!, -21 6, -17 -24', BL, { own: true, k: 0.6 }); groove(T, '-10 -34, -14 -4, ' + (-17 - bl) + ' 31', 3, 2.2); groove(T, '-4 -30, -8 0, ' + (-11 - bl * 0.6) + ' 32', 2.6, 2); form(T, '-4 -44, 8 -45, 13 -40, 9 -36, -10 -35, -15 -39', ramp('#f0ead8'), { own: true, tex: 1 }); // ermine
    function halb() {
      K.Z(1); var F = K.frame(hd[0], hd[1], wa + 1.57); rock(F, '-1.5 38!, 1.5 38!, 1.5 -40!, -1.5 -40!', WD); gem(F, '-2.6 -38!, 2.6 -38!, 2 -48!, 0 -62!, -2 -48!', SL, [['0 -62, 0 -38, 5 -38, 5 -50', 1]]); form(F, '1 -42, 7 -47!, 14 -46, 18 -38, 15 -28, 9 -26!, 6 -32, 1 -33', SL, { own: true, k: 0.5 }); fold(F, '10 -46, 13.6 -38, 11 -28', -2, 2); form(F, '-1 -41, -9 -42, -13 -34!, -8 -36, -1 -34', SV, { own: true, k: 0.5 }); rock(F, '-2.6 -31!, 2.6 -31!, 2.6 -42!, -2.6 -42!', GD); form(sub(F, 0, -30 * u, 0), '-2 0, 2 0, ' + (3 + B.late) + ' 8, ' + (1 + B.late * 1.6) + ' 13!, -3 8', RD, { own: true, tex: 1 });
      arm(B, T(-4 * u, -37 * u), hd, false, { len: [18, 18], piece: plate, m: SV, mb: SD, upper: '-6 -4, 0 -7, 6 -4, 6 18, -6 18', fore: '-7 -5!, 1 -8!, 7 -4!, 5 16!, -5 16!' }); blockFist(hd, wa, SD, 0.56); K.Z(0);
    }
    leg(B, true, L); if (B.up > 0.4) halb();
    plate(T, '-10 3, -11 -8, -14 -24, -11 -37, -2 -42, 8 -41, 15 -32, 15 -19, 11 -6, 11 3, 0 7', SV); fold(T, '-12 -20, 0 -13, 15 -21', 2.4, 4); groove(T, '4 -38, 6 -16', 1.8, 1.4); ['-12 -9!, 12 -11!, 12 -6!, -12 -4!', '-11 -3!, 12 -5!, 13 1!, -12 3!'].forEach(function (d, j) { plate(T, d, j ? SV : GD); }); plate(T, '-11 2!, 2 0!, 3 9!, -7 13!', SD); plate(T, '0 0!, 12 -1!, 13 9!, 4 13!', SV);
    leg(B, false, L);
    var N = sub(T, 3 * u, -46 * u, B.val(0.02, -0.12, 0.08) + B.late * 0.02 - B.hurt * 0.4), pl = B.late * 0.12 - B.hit * 0.3 + (B.walk ? sin(B.t * 2 - 1) * 0.1 : 0); K.Z(1); form(sub(N, -2 * u, -13 * u, pl), '2 2, 5 -5, 1 -13, -8 -17, -17 -13, -23 -3, -24 9!, -18 3, -14 -3, -9 -5, -4 1', RD, { own: true, tex: 1 }); // plume
    plate(N, '-8 6, -10 -5, -6 -13, 2 -15, 9 -11, 12 -4, 12 4, 7 9, 0 9', SL); rock(N, '1 -5!, 12.6 -5.6!, 12.6 -2.4!, 2 -1.6!', DK, { bev: 1 }); eye(N, u, 6, -4.6, 4, 1.8, '#6fe4dc', '#ffffff'); rock(N, '-1 -15!, 2.4 -15!, 3.6 -5!, 0.6 -5!', GD, { bev: 1 }); for (k = 0; k < 3; k++) groove(N, '7 ' + (1 + k * 2.4) + ', 11.6 ' + (0.6 + k * 2.4), 2, 1); K.Z(0);
    // the shield
    var S = K.frame(sh[0], sh[1], B.val(0.03, -0.14, 0.1) - B.hurt * 0.2); K.Z(1); rock(S, '-13 -28!, -8 -34!, 0 -36!, 9 -33!, 13 -27!, 13 20!, 0 29!, -13 20!', GD); rock(S, '-10 -26!, -6 -31!, 0 -32.6!, 7 -30!, 10 -25!, 10 18!, 0 25!, -10 18!', BL, { bev: 1.6 }); rock(S, '-1.8 -32!, 1.8 -32!, 1.8 24!, -1.8 24!', SL, { bev: 1 }); rock(S, '-10 -9!, 10 -9!, 10 -5!, -10 -5!', SL, { bev: 1 });
    form(S, '-7 -15, -7 -24!, -3.4 -19, 0 -26!, 3.4 -19, 7 -24!, 7 -15', GD, { own: true, k: 0.5 }); form(S, '0 -13, 6 -7, 0 -1, -6 -7', RD, { own: true, k: 0.8 }); form(S, '-5 4, 0 0, 5 4, 3 12, 0 16!, -3 12', GD, { own: true, k: 0.5 }); [[-11.4, -24], [11, -24], [-11.4, 17], [11, 17]].forEach(function (q) { rivet(S, q[0], q[1], '#fff6d0'); }); K.Z(0);
    if (B.up <= 0.4) halb(); K.Z(1); plate(sub(T, -4 * u, -38 * u, 0), '-11 4!, -12 -4, -5 -10, 5 -9, 11 -2!, 8 6!, -2 9!', SL); rock(sub(T, -4 * u, -38 * u, 0), '-12 2!, 10 1!, 8 6!, -2 9!, -11 6!', GD, { bev: 1 }); K.Z(0);
    if (B.over) { var c = T(-4 * u, -37 * u), e = [hd[0] + cos(wa) * 50 * u, hd[1] + sin(wa) * 50 * u]; K.slash(c, K.dst(c, e), -2.6, K.ang(c, e), 16 * u, ['#ffffff', '#e8f0ff', '#a8c0f0', '#5a78c8']); }
  };

  // the royal automaton: a lancer on a single great wheel, silver and blue enamel, a key turning in its back
  GOLEM.wheel = function (W, H, anim, i, n) {
    var B = B0.pose(W, H, anim, i, n, { leg: 40, lean: 0.1, dive: 0.42, rear: -0.3, x: 0.44, dip: 0 }), T = B.T, u = U, k;
    var SV = fin('#c0c8d8', K.METAL), SD = fin('#7c86a0', K.METAL), GD = fin('#e6b040', K.METAL), GK = fin('#9a6a2c', K.METAL), BL = fin('#3a5fc0', K.GLOSS), RB = fin('#3a3848', K.SKIN), DK = ramp('#1a1c2c'), PL = ramp('#4a7ad8'), EYE = '#6fe4dc';
    function plate(F, d, M) { rock(F, d, M, { k: 0.75 }); }
    var wr = 25, wc = [B.hip[0] + (B.idle ? sin(B.t) * 1.2 : 0) * u + B.hit * 3 * u, B.gy - wr * u], rot = B.walk ? B.f * PI / 2 * 1 : B.idle ? sin(B.t) * 0.05 : B.up * -0.5 + B.hit * 1.2; // four-fold spokes, so a quarter turn loops
    var rim = [], hub = []; for (k = 0; k < 24; k++) { var a = k / 12 * PI; rim.push((cos(a) * wr).toFixed(1) + ' ' + (sin(a) * wr).toFixed(1)); hub.push((cos(a) * (wr - 5)).toFixed(1) + ' ' + (sin(a) * (wr - 5)).toFixed(1)); }
    var WF = K.frame(wc[0], wc[1], rot);
    // back half of the rider: key, plume behind
    var ky = T(-14 * u, -24 * u), KF = K.frame(ky[0], ky[1], T.a), kw = cos(B.t); 
    rock(KF, '-9 -1.6!, 4 -1.6!, 4 1.6!, -9 1.6!', GK); form(KF, '-8 0, -10 ' + -6 * kw + ', -15 ' + -7 * kw + ', -17 0, -15 ' + 7 * kw + ', -10 ' + 6 * kw, GD, { own: true, k: 0.7 });
    var g = B.key([16, -58], [-10, -66], [32, -54]), hd = B.at(B.hurt ? [12, -62] : [g[0], g[1] + B.late * 0.5]), la = B.val(-0.95, -0.16, 0.06) + (B.walk ? sin(B.t * 2) * 0.03 : 0) - B.hurt * 0.3;
    var sh0 = T(8 * u, -31 * u), S0 = B.at(B.key([26, -56], [28, -60], [14, -58])); arm(B, sh0, S0, true, { len: [13, 13], piece: plate, m: SV, mb: SD, upper: '-4 -4, 4 -4, 4 13, -4 13', fore: '-4 -3, 4 -3, 4 12, -4 12' });
    rock(WF, rim.join(','), RB, { k: 0.4 }); rock(WF, hub.join(','), SV, { k: 0.4 }); var in2 = []; for (k = 0; k < 24; k++) { a = k / 12 * PI; in2.push((cos(a) * (wr - 8)).toFixed(1) + ' ' + (sin(a) * (wr - 8)).toFixed(1)); } rock(WF, in2.join(','), DK, { k: 0.2 });
    for (k = 0; k < 8; k++) { var SF = K.frame(wc[0], wc[1], rot + k * PI / 4); rock(SF, k % 2 ? '-1.2 0!, 1.2 0!, 1.2 -17!, -1.2 -17!' : '-2 0!, 2 0!, 1.4 -10!, 3 -17!, -3 -17!, -1.4 -10!', k % 2 ? GK : GD, { bev: 1 }); } for (k = 0; k < 12; k++) { a = rot + k * PI / 6; var bp = [wc[0] + cos(a) * (wr - 1.6) * u, wc[1] + sin(a) * (wr - 1.6) * u]; K.rc(0, bp[0], bp[1], Math.max(1, 1.6 * u), Math.max(1, 1.6 * u), '#8d93a8'); }
    form(K.frame(wc[0], wc[1], 0), '-6 0, -4 -4.6, 0 -6, 4 -4.6, 6 0, 4 4.6, 0 6, -4 4.6', GD, { own: true }); form(K.frame(wc[0], wc[1], 0), '-2.6 0, 0 -2.6, 2.6 0, 0 2.6', BL, { own: true });
    // the fork and saddle
    var FK = bone(T(0, -3 * u), wc, 20); plate(FK, '-7 -6, 0 -9, 7 -6, 6 6, 3 21, -3 21, -6 6', SV); groove(FK, '0 -4, 0 16', 2, 1.4); plate(T, '-16 -2!, -13 -7!, 12 -7!, 15 -2!, 11 3!, -12 3!', BL); rock(T, '-17 -3!, 16 -4!, 15.4 -1!, -16 0!', GD, { bev: 1 });
    // body
    plate(T, '-9 -5, -13 -18, -10 -30, -1 -35, 9 -33, 15 -24, 14 -13, 9 -5, 0 -3', SV); fold(T, '-12 -16, 0 -10, 14 -17', 2.4, 4); form(T, '3 -30, 9 -26, 9 -18, 4 -13!, -1 -18, -1 -26', BL, { own: true, k: 0.6 }); form(T, '4 -26, 6 -22, 4 -17, 2 -22', GD, { own: true, k: 0.4 }); rock(T, '-9 -32!, 10 -34!, 12 -30!, -10 -28!', GD, { bev: 1 });
    // kettle helm, blue plume
    var N = sub(T, 3 * u, -38 * u, B.val(0, -0.1, 0) - T.a * 0.4 + B.late * 0.02 - B.hurt * 0.4), pl = B.late * 0.12 - B.hit * 0.4 + (B.walk ? -0.2 + sin(B.t * 2 - 1) * 0.1 : 0); K.Z(1); form(sub(N, -1 * u, -14 * u, pl), '2 3, 4 -5, 0 -13, -9 -18, -19 -14, -26 -5!, -18 -7, -22 2!, -14 -3, -9 -2, -4 2', PL, { own: true, tex: 1 });
    plate(N, '-7 5, -8 -6, -2 -10, 6 -10, 10 -5, 9 4, 4 8, -3 8', SD); rock(N, '0 -5!, 10.4 -5.4!, 10.4 0!, 1 0!', DK, { bev: 1 }); if (!K.blink()) { var ep = N(5 * u, -3.8 * u), er = Math.max(2, 3 * u); K.rc(0, ep[0], ep[1], er, er, EYE); K.rc(0, ep[0] + 1, ep[1], Math.max(1, er - 2), Math.max(1, er - 2), '#ffffff'); } plate(N, '-13 -6!, -8 -10, -5 -15, 3 -17, 9 -13, 12 -9, 16 -5!, 2 -7!', SV); rock(N, '-13 -6.4!, 16 -5.4!, 15 -3.4!, -12 -4.4!', GD, { bev: 1 }); groove(N, '3 7, 3 2', 1.8, 1.2); groove(N, '6 6, 6 2', 1.8, 1.2); K.Z(0);
    // round shield on the far arm, lance under the near
    form(K.frame(S0[0] + 2 * u, S0[1], 0.1), '-8 0, -6 -10, 0 -14, 6 -10, 8 0, 6 10, 0 14, -6 10', GD, { own: true, k: 0.6 }); form(K.frame(S0[0] + 2 * u, S0[1], 0.1), '-5.4 0, -4 -7.6, 0 -10.6, 4 -7.6, 5.4 0, 4 7.6, 0 10.6, -4 7.6', BL, { own: true, k: 0.5 }); form(K.frame(S0[0] + 2 * u, S0[1], 0.1), '-2 0, 0 -4, 2 0, 0 4', SV, { own: true });
    K.Z(1); var LF = K.frame(hd[0], hd[1], la + 1.57); rock(LF, '-1.6 17!, 1.6 17!, 1.6 -10!, -1.6 -10!', GK); rock(LF, '-7 -6!, 7 -6!, 3.4 -15!, -3.4 -15!', GD); gem(LF, '-3.4 -14!, 3.4 -14!, 1.8 -40!, 0 -64!, -1.8 -40!', SV, [['0 -64, 0.6 -14, 5 -14, 4 -42', 1]]); for (k = 0; k < 3; k++) groove(LF, '-4 ' + (-20 - k * 11) + ', 4 ' + (-25 - k * 11), 2, 1.4); var pn = sub(LF, 0, -38 * u, -la - 1.57 + B.late * 0.12 + (B.walk ? 0.1 : 0) - B.hit * 0.1); form(pn, '0 -4!, ' + -7 + ' -5, -15 ' + (-3 + B.late * 2) + '!, -10 0, -16 ' + (4 + B.late * 2) + '!, -7 3, 0 4!', PL, { own: true, k: 0.4 });
    arm(B, T(-3 * u, -30 * u), hd, false, { len: [16, 15], piece: plate, m: SV, mb: SD, upper: '-5 -4, 0 -7, 5 -4, 5 16, -5 16', fore: '-6 -4!, 1 -7!, 6 -3!, 4 14!, -4 14!' }); blockFist(hd, la, SD, 0.5); plate(sub(T, -3 * u, -31 * u, 0), '-9 3!, -9 -4, -3 -9, 5 -8, 10 -1!, 7 5!, -1 7!', BL); rock(sub(T, -3 * u, -31 * u, 0), '-9 1!, 9 0!, 7 5!, -1 7!, -9 4!', GD, { bev: 1 }); K.Z(0);
    if (B.walk || B.hit) for (k = 0; k < 6; k++) K.lit(wc[0] - (14 + (k * 7 + i * 3) % 16) * u, B.gy - 1 - (k * 5 + i * 2) % 7 * u, k % 2 ? '#e8e2d0' : '#b8b0a0');
    if (B.over) { var tip = [hd[0] + cos(la) * 64 * u, hd[1] + sin(la) * 64 * u]; for (k = -2; k <= 2; k++) for (var j = 0; j < 44 - Math.abs(k) * 10; j++) K.lit(tip[0] - (j + 4) * u, tip[1] - j * sin(la) * u + k * 4.4 * u, k ? '#8fb0f0' : '#ffffff'); for (k = 0; k < 9; k++) { a = -1.5 + k * 0.37 + la; K.line(0, [tip[0] + cos(a) * 4 * u, tip[1] + sin(a) * 4 * u], [tip[0] + cos(a) * (10 + (k % 3) * 4) * u, tip[1] + sin(a) * (10 + (k % 3) * 4) * u], k % 2 ? '#ffffff' : '#a8d0ff'); } }
  };

  // the runaway doll: a music-box dancer that will not stop. Cracked porcelain face, a spring for a waist, a skirt of
  // saw teeth, one leg on point, scissors for hands
  GOLEM.doll = function (W, H, anim, i, n) {
    var B = B0.pose(W, H, anim, i, n, { leg: 50, lean: 0.02, dive: 0.34, rear: -0.24, x: 0.45 }), T = B.T, u = U, k;
    var PC = fin('#f2e6dc', K.GLOSS), PD = fin('#b89ca4', K.GLOSS), GD = fin('#d89a3c', K.METAL), IR = fin('#7a8298', K.METAL), SL = fin('#d0d8e6', K.METAL), RD = fin('#c23048', K.GLOSS), HR = fin('#d8604a', K.GLOSS), LC = ramp('#fbeef0'), PK = fin('#e88aa4', K.SKIN), DK = ramp('#22121e');
    var spin = B.walk ? B.t : B.idle ? sin(B.t) * 0.3 : 0, sw = B.late * 0.03 + (B.walk ? sin(B.t * 2) * 0.05 : 0);
    // legs: one on point, one drawn up; they swap in the walk
    function dleg(far) {
      var hp = T((far ? -2 : 3) * u, 0), F, kn, an, up; if (B.walk) { var st = K.step(B.f + (far ? 0.5 : 0), B.hip[0], 22 * u, 15 * u, B.gy); an = [st[0], st[1] - 4 * u]; up = st[2]; } else { an = far ? [B.hip[0] + B.val(-13, 6, -22) * u, B.gy - B.val(26, 30, 14) * u] : [B.hip[0] + (1 + B.hit * 7) * u, B.gy - 4 * u]; up = far ? 1 : 0; }
      kn = K.ik(hp, an, 24 * u, 23 * u, -1); var M = far ? PD : PC; F = bone(hp, kn, 24); form(F, '-4.6 -4, 0 -6, 4.6 -4, 4.4 6, 2.8 22, -2.6 22, -4.6 8', M, { own: true }); form(K.frame(kn[0], kn[1], 0), '-2.8 0, 0 -2.8, 2.8 0, 0 2.8', GD, { own: true }); F = bone(kn, an, 23); form(F, '-2.8 -1, 2.6 -1, 2.4 6, 1.6 21, -1.6 21, -4 8', M, { own: true }); F = K.frame(an[0], an[1], up * 0.7); form(F, '-2.6 -5, 2.4 -5, 2.4 0, 1.4 4.6!, -0.6 4.6!, -2.6 1', far ? fin('#8e2438', K.GLOSS) : RD, { own: true }); groove(F, '-2.6 -4, 2.4 -1', 1.6, 1.2);
    }
    var h1 = B.at(B.hurt ? [16, -72] : B.key([20 + (B.idle ? sin(B.t) * 1.4 : 0), -52 + B.late], [-14, -84], [38, -44])), h0 = B.at(B.hurt ? [30, -78] : B.key([25, -88 + B.late], [18, -96], [44, -58]));
    function scis(h, a, op, far) { [[-1, op], [1, -op]].forEach(function (q) { var F = K.frame(h[0], h[1], a + q[1]); gem(F, '-1.8 3!, 1.8 3!, 2.2 -14!, ' + q[0] * -1 + ' -27!, -2.2 -14!', far ? IR : SL, [[q[0] > 0 ? '-3 3, 0 3, 0 -27, -3 -27' : '0 3, 3 3, 3 -27, 0 -27', 1]]); }); form(K.frame(h[0], h[1], 0), '-2.8 0, 0 -2.8, 2.8 0, 0 2.8', GD, { own: true }); }
    function darm(far) {
      if (!far) K.Z(1); var h = far ? h0 : h1, sh = T((far ? 5 : -3) * u, -32 * u), el = K.ik(sh, h, 15 * u, 15 * u, far ? -1 : 1), M = far ? PD : PC, F = bone(sh, el, 15); form(F, '-2.6 -2, 2.6 -2, 2.2 14, -2.2 14', M, { own: true }); form(K.frame(el[0], el[1], 0), '-2.4 0, 0 -2.4, 2.4 0, 0 2.4', GD, { own: true }); F = bone(el, h, 15); form(F, '-2.6 0, 2.6 0, 2 14, -2 14', M, { own: true });
      scis(h, B.val(far ? 0.7 : 1.9, far ? -0.4 : -0.9, 2.0) + (B.walk ? sin(B.t * 2) * 0.1 : 0), B.val(0.12 + (B.idle ? Math.max(0, sin(B.t * 2)) * 0.16 : 0), 0.5, 0.02), far); if (!far) form(sub(T, -3 * u, -33 * u, 0), '-6 2, -5 -4, 0 -6, 5 -4, 6 2, 3 1, 1 4!, -1 1, -4 4!', LC, { own: true }); K.Z(0);
    }
    // the hair behind, the far arm, the key
    var N0 = T(2 * u, -40 * u), hb = B.late * 0.1 - B.hit * 0.5 + (B.walk ? sin(B.t * 2 - 1) * 0.14 : 0), TW = K.frame(N0[0] - 7 * u, N0[1] - 11 * u, hb + 0.2); form(TW, '0 -3, -6 -5, -13 -1, -17 8, -15 17, -19 25!, -11 21, -9 12, -7 5, -1 4', HR, { own: true }); groove(TW, '-3 -2, -10 3, -13 14', 2.2, 1.8);
    darm(true); var ky = T(-9 * u, -24 * u), KF = K.frame(ky[0], ky[1], T.a), kw = cos(B.t); rock(KF, '-6 -1.4!, 4 -1.4!, 4 1.4!, -6 1.4!', GD); form(KF, '-5 0, -7 ' + -5 * kw + ', -12 ' + -6 * kw + ', -14 0, -12 ' + 6 * kw + ', -7 ' + 5 * kw, GD, { own: true, k: 0.7 });
    dleg(true); dleg(false);
    // waist spring, saw skirt, bodice
    for (k = 0; k < 4; k++) { var p = T(sin(B.t + k * 0.5) * 0.4 * u, (-15 + k * 4) * u); form(K.frame(p[0], p[1], T.a + 0.16), '-5 0, -4 -1.6, 4 -1.6, 5 0, 4 1.6, -4 1.6', IR, { own: true, k: 0.6 }); }
    var SK = sub(T, 0, 1 * u, sw - B.lean * 0.5 + B.hit * 0.2), d = [], m = 13; for (k = 0; k <= m; k++) { var xx = -25 + 50 * k / m, yy = 4 + (1 - Math.pow((xx) / 25, 2)) * 4; d.push(xx.toFixed(1) + ' ' + (yy + (k % 2 ? 5 : 0)).toFixed(1) + '!'); } form(SK, '-6 -4, 6 -4, 16 -1, 25 4!, ' + d.reverse().join(',') + ', -16 -1', SL, { own: true, k: 0.6 }); form(SK, '-7 -5, 7 -5, 15 -2, 20 3!, 14 3, 10 6!, 5 4, 0 7!, -5 4, -10 6!, -14 3, -20 3!, -15 -2', PK, { own: true, k: 0.6 }); form(SK, '-5.4 -7, 5.4 -7, 10 -2, 4 -1, 0 2!, -4 -1, -10 -2', LC, { own: true, k: 0.6 }); // saw teeth under lace
    form(T, '-6 -14, -7 -22, -8 -31, -3 -36, 5 -36, 9 -30, 7 -21, 6 -14, 0 -12', RD, { own: true }); groove(T, '1 -34, 2 -14', 2, 1.4); [[2, -30], [2, -24.6], [2, -19]].forEach(function (q) { rivet(T, q[0], q[1], '#ffe0a0'); }); form(T, '-8 -31, -4 -37, 5 -37, 9 -31, 4 -31, 1 -28, -3 -31', LC, { own: true });
    // the face
    var N = sub(T, 2 * u, -45 * u, B.val(0.1, -0.24, 0.2) + (B.idle ? B.late * 0.05 : 0) + (B.walk ? sin(B.t) * 0.12 : 0) - B.hurt * 0.6), op = mouth(B); form(sub(T, 1 * u, -35 * u, 0), '-2 2, 2 2, 1.6 -5, -1.6 -5', GD, { own: true }); K.Z(1); form(N, '-9 0, -11 -9, -7 -16, 1 -18, 8 -15, 10 -10, 4 -10, -3 -4, -6 5', HR, { own: true });
    form(N, '-5 2, -6 -6, -2 -12, 5 -13, 9 -9, 9 -3, 10 -1, 8 4, 3 7, -2 6', PC, { own: true }); form(N, '-7 -5, -5 -13, 2 -16, 8 -13, 9 -9, 4 -10, 0 -7, -3 -8, -4 -3', HR, { own: true }); form(sub(N, -4 * u, -16 * u, 0), '0 0, -7 -5, -8 3!, 0 1, 6 4!, 6 -4', RD, { own: true });
    var ep = N(5 * u, -6 * u), es = Math.max(2, 3 * u); K.rc(0, ep[0] - 1, ep[1] - 1, es + 1, es + 1, '#2a1420'); if (!K.blink()) { K.rc(0, ep[0], ep[1], es - 1, es, B.up || B.hit ? '#ff4a3a' : '#e8a040'); } groove(N, '3 -12, 5 -8, 2.6 -5, 4 -2', 5, 1.2); K.rc(0, N(2 * u, 0)[0], N(2 * u, 0)[1], Math.max(1, 2 * u), Math.max(1, 1.4 * u), '#f0a0b0'); if (op) rock(N, '4 2!, 9 1.4!, 8.4 ' + (4 + op * 3) + '!, 4.6 ' + (4 + op * 3) + '!', DK, { bev: 1 }); else { var mp = N(6 * u, 2.6 * u); K.rc(0, mp[0], mp[1], Math.max(2, 3 * u), 1, '#c23048'); } K.Z(0);
    darm(false);
    if (B.over) { var c = T(-3 * u, -30 * u); K.slash(c, 58 * u, -2.2, 0.35, 9 * u, ['#ffffff', '#ffe4ea', '#e88aa4', '#8e2438']); K.slash([c[0], c[1] - 4 * u], 46 * u, 1.7, -0.9, 7 * u, ['#ffffff', '#e8f0fa', '#a8b8d0', '#5a6480']); }
  };

  // the hideout's defence bot: an iron stove with a gun in it, knocked together from scrap and painted by thieves
  GOLEM.bot = function (W, H, anim, i, n) {
    var B = B0.pose(W, H, anim, i, n, { leg: 34, lean: 0, dive: 0.02, rear: 0.05, x: 0.42, dip: 3 }), u = U, k, kick = B.over * 9 + B.hurt * 5, T = K.frame(B.hip[0] - kick * u, B.hip[1], B.lean + (B.walk ? sin(B.t * 2) * 0.03 : 0) - B.over * 0.1);
    var IR = fin('#7a8298', K.METAL), ID = fin('#4e5468', K.METAL), YL = fin('#e0a82e', K.GLOSS), RS = fin('#a8582e', K.METAL), DK = ramp('#181a26'), GR = fin('#5a7a4a', K.SKIN), SL = fin('#b4bccc', K.METAL), HOT = glow('#ffb24a');
    function crab(x0, reach, far, ph, back) { var hp = T(x0 * u, 1 * u), gx = B.hip[0] + (x0 + reach) * u, ft = B.walk ? K.step(B.f * 1 + ph, gx, 16 * u, 9 * u, B.gy) : [gx - kick * 0.4 * u, B.gy, 0], top = [(hp[0] * 0.45 + ft[0] * 0.55) + (back ? -4 : 4) * u, Math.min(hp[1], ft[1]) - (4 - ft[2] * 4) * u], M = far ? ID : IR, F; F = bone(hp, top, 16); rock(F, '-3.4 -2!, 3.4 -2!, 2.6 16!, -2.6 16!', M); F = bone(top, ft, 30); rock(F, '-3 0!, 3 0!, 3.4 14!, 1.4 30!, -1.4 30!, -3.4 14!', M); rock(F, '-2 12!, 2 12!, 2 19!, -2 19!', far ? ID : YL, { bev: 1 }); form(K.frame(top[0], top[1], 0), '-3.6 0, 0 -3.6, 3.6 0, 0 3.6', far ? ID : RS, { own: true }); }
    crab(-12, -16, true, 0.5, 1); crab(12, 15, true, 0, 0);
    // periscope and aerial
    var A = sub(T, -10 * u, -36 * u, B.late * 0.04); rock(A, '-2.4 4!, 2.4 4!, 2.4 -14!, -2.4 -14!', ID); rock(A, '-3 -13!, 9 -13!, 9 -20!, -3 -20!', IR); var ep = A(7 * u, -18.6 * u), es = Math.max(2, 4 * u); K.rc(0, ep[0], ep[1], es, es, '#3a0c10'); if (!K.blink()) K.rc(0, ep[0] + 1, ep[1] + 1, es - 1, es - 1, B.up ? '#ff5a3a' : '#e0402e'); var A2 = sub(T, -18 * u, -34 * u, -0.2 + B.late * 0.12 + B.over * 0.3); form(A2, '-0.8 3, 0.8 3, 0.5 -21, -0.5 -21', SL, { own: true }); form(sub(A2, 0, -21 * u, 0), '0 0!, 11 3!, 0 7!', fin('#c23048', K.SKIN), { own: true });
    // the gun
    var gx = 20 - B.up * 4; rock(T, gx - 4 + ' -23!, ' + (gx + 16) + ' -22!, ' + (gx + 16) + ' -10!, ' + (gx - 4) + ' -9!', ID); rock(T, gx + 12 + ' -25!, ' + (gx + 21) + ' -26!, ' + (gx + 22) + ' -6!, ' + (gx + 12) + ' -7!', IR); rock(T, gx + 20 + ' -21!, ' + (gx + 23) + ' -21!, ' + (gx + 23) + ' -11!, ' + (gx + 20) + ' -11!', DK, { bev: 1 }); groove(T, gx + 3 + ' -23, ' + (gx + 3) + ' -9', 2, 1.5); groove(T, gx + 8 + ' -23, ' + (gx + 8) + ' -9', 2, 1.5);
    // the stove body, patched
    rock(T, '-24 -2!, -26 -26!, -20 -36!, 14 -37!, 22 -28!, 23 -8!, 18 1!, -18 3!', IR); rock(T, '-22 -33!, 17 -34!, 12 -41!, -16 -40!', ID); rock(T, '-24 -5!, 22 -7!, 19 1!, -19 3!', YL); for (k = 0; k < 6; k++) patch(T, (-22 + k * 8) + ' -7, ' + (-18 + k * 8) + ' -7, ' + (-22 + k * 8) + ' 4, ' + (-26 + k * 8) + ' 4', { M: DK, mass: 0 });
    rock(T, '-22 -28!, -8 -30!, -7 -17!, -21 -15!', RS); [[-20, -26.6], [-10.6, -28], [-19.4, -17.6], [-10, -19]].forEach(function (q) { rivet(T, q[0], q[1]); }); rock(T, '-3 -30!, 15 -31!, 17 -10!, -2 -9!', ID); rock(T, '-1 -28!, 13 -29!, 14 -20!, 0 -19!', DK, { bev: 1 }); if (!K.blink()) [[2, -26], [9, -26.6]].forEach(function (q) { var p = T(q[0] * u, q[1] * u); K.rc(0, p[0], p[1], Math.max(2, 3.4 * u), Math.max(2, 3 * u), '#ffb24a'); K.rc(0, p[0], p[1], Math.max(1, 1.4 * u), Math.max(1, 1.2 * u), '#fff0b8'); }); for (k = 0; k < 4; k++) groove(T, (1 + k * 4) + ' -16, ' + (1 + k * 4) + ' -11', 3, 1.5); // eyes in the firebox
    crab(-13, -9, false, 0.25, 1); crab(13, 9, false, 0.75, 0);
    var ex = sub(T, -20 * u, -20 * u, -1.3); rock(ex, '-3 0!, 3 0!, 3 -8!, -3 -8!', RS); smoke(B, ex(0, -10 * u), '#8a8494', '#5a5668', 3);
    if (B.up > 0.4) { var ch = T((gx + 22) * u, -16 * u); for (k = 0; k < 6; k++) { var a = k * 1.05 + i; K.lit(ch[0] + cos(a) * (3 + B.up * 4) * u, ch[1] + sin(a) * (3 + B.up * 4) * u, k % 2 ? '#ffd36b' : '#ff8a3d'); } }
    if (B.over) { var m0 = T((gx + 23) * u, -16 * u), F = K.frame(m0[0], m0[1], 0); form(F, '0 -6, 9 -10, 8 -4, 22 -7!, 15 -1, 30 0!, 15 2, 21 8!, 8 5, 8 11!, 0 6', HOT, { own: true, k: 0.3 }); form(F, '0 -3, 9 -3, 18 0!, 9 3, 0 3', glow('#fff6d0'), { own: true, k: 0.2 }); for (k = -1; k <= 1; k++) for (var j = 0; j < 26; j++) K.lit(m0[0] + (32 + j) * u, m0[1] + k * 3 * u, k ? '#ffb24a' : '#ffffff'); }
  };
});
