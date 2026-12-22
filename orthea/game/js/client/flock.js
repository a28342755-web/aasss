// What flaps: the moon's raven, two hawks of the snow and the bats of the caves, each on the wings of its kind. Feathers come
// from client/wings.js, skin from client/dragons.js; a stroke goes from high behind to low in front, as a real one does.
// Units: hundredths of the height.
O.part('', function () {
  var K = O.creature.kit, B0 = K.body, C = B0.cut, A = B0.air, Q4 = B0.four, PL = B0.plume, form = K.form, fold = K.fold, groove = K.groove, patch = K.patch, sub = K.sub, ramp = K.ramp, fin = B0.fin, eye = B0.eye, shard = C.shard, glow = C.glow, tongue = A.tongue, wave = A.wave, soft = A.soft, strip = Q4.strip, curve = Q4.curve, aloft = B0.sky.aloft, skin = B0.sky.wing, sin = Math.sin, cos = Math.cos, PI = Math.PI;
  var F = {}, KIND = [[/레이븐/, 'raven'], [/산악 블리자드/, 'eagle'], [/호크/, 'falcon'], [/케이브 배트/, 'blind'], [/에코 배트/, 'echo'], [/갱도 박쥐/, 'mine'], [/배트|박쥐/, 'fox']], old = K.draw.bird;
  K.draw.bird = function (x, P, W, H, anim, i, n) { for (var k = 0; k < KIND.length; k++) if (KIND[k][0].test(P.name || '')) return F[KIND[k][1]](W, H, anim, i, n, P); return old(x, P, W, H, anim, i, n); };
  function down(c) { return K.coat(fin(c, K.SKIN), 1); } // short feathers, or fur
  function still(B, v) { var S = Object.create(B); S.beat = function (lag) { return v - (lag || 0) * 0.12; }; return S; } // the same beast with its wings held
  function trail(B, x, y, l, w, c) { if (B.over) [-1, 0.15, 1.1].forEach(function (q, j) { K.streak(B.T((x + (j === 1 ? -14 : 6)) * B.u, (y + q * w) * B.u), B.T.a, l * (j === 1 ? 1.3 : 1) * B.u, 3.4 * B.u, ['#ffffff', '#dde6f0', '#a8b8cc']); }); for (var k = 0; c && B.hit > 0.4 && k < 9; k++) { var q = B.T((x - k * 7 - (k * 5 % 3) * 4) * B.u, (y + ((k * 7) % 5 - 2) * w * 0.5) * B.u); K.lit(q[0], q[1], c[k % c.length]); } }

  // the raven of Artemis: blue-black, shaggy at the throat, the moon on its brow and along its wings. It carries the one arrow
  // she would not leave behind, and it knows which end is which
  F.raven = function (W, H, anim, i, n) {
    var B = aloft(W, H, anim, i, n, { h: 50, x: 0.46, lunge: 18, back: 10, crouch: 5, rear: -0.36, dive: 0.3, bob: 0, heave: 2.6, tilt: 0.1 }), T = B.T, u = B.u, k;
    var BK = down('#46507a'), BD = down('#2b3154'), QU = fin('#39426c', K.GLOSS), QF = fin('#252a4a', K.GLOSS), CV = fin('#5c6aa4', K.SKIN), SV = fin('#e6eefc', K.METAL), SD = fin('#8f9cc0', K.METAL), IK = fin('#444a68', K.GLOSS), LG = fin('#62627c', K.SKIN), CL = fin('#1e2030', K.GLOSS), WD = ramp('#c49468');
    var sp = { e: [-8, 14], w: [6, 33], h: [5, 47], a: [1.74, 0.02], l: [22, 36, 42], n: 11, q: 6.8, p: 1.15, t: 0.6, sweep: 0.24 }, wo = { sp: sp, M: QU, C: CV, CT: SV, D: BK, A: BK, F: { M: QF, C: BD, CT: SD, A: BD } }, lo = { M: BK, MF: BD, S: LG, CL: CL, a: [0.2, 0.85, 0.1], l: [9, 9], w: 0.85, hit: 0.9, cl: 5, thigh: '-6 -5, 0 -8, 6 -5, 7 2, 5 8, 3 13!, 0 10, -3 14!, -5 8, -7 3' };
    PL.wing(B, T, 13, -10, true, wo); PL.claw(B, 6, 8, true, lo);
    var ax = B.val(0, -10, 24), ay = B.val(27, 24, 22), Q = sub(T, ax * u, ay * u, B.val(0.05, -0.16, -0.12) - B.pitch * 0.5); form(Q, '-34 -1.6!, 34 -1.6!, 34 1.6!, -34 1.6!', WD, { own: true }); form(Q, '30 -5!, 48 0!, 30 5!, 34 0', SV, { own: true, bev: 1.4 }); [[-24, 0], [-31, 1]].forEach(function (q) { form(Q, (q[0] + 7) + ' 0, ' + (q[0] - 3) + ' -7!, ' + (q[0] - 9) + ' -7!, ' + (q[0] - 3) + ' 0, ' + (q[0] - 9) + ' 7!, ' + (q[0] - 3) + ' 7!', q[1] ? SD : SV, { own: true, k: 0.5 }); }); // her arrow
    PL.tail(B, -22, 1, 1.52 - B.hit * 0.1, 5, 0.62, 33, 8, QU);
    form(T, '-28 3, -26 -7, -12 -14, 5 -17, 20 -15, 31 -8, 33 2, 27 11, 12 16, -6 15, -20 10', BK, { own: true, k: 0.92 }); patch(T, '-30 12, -10 4, 14 8, 34 -2, 34 14, 10 20, -20 18', { tone: 2 }); PL.claw(B, -1, 9, false, lo);
    var N = sub(T, 28 * u, -13 * u, B.val(0.02, -0.3, 0.06) - B.pitch * 0.6 - B.hurt * 0.4 + B.late * 0.05), op = B.mouth; K.Z(1);
    form(N, '-12 4, 9 3, 10 9, 6 19!, 3 12, -1 21!, -4 13, -9 19!, -10 11, -16 14!', BK, { own: true, k: 0.6 }); // the beard of a raven
    if (op > 0.2) form(N, '6 -2, 22 0, 18 ' + (3 + op * 8) + ', 6 ' + (4 + op * 3), ramp('#8c2c4c'), { own: true, k: 0.2 }); form(N, '6 0, 20 ' + (1 + op * 8) + ', 27 ' + (1 + op * 10) + '!, 18 ' + (4 + op * 9) + ', 6 5', IK, { own: true });
    form(N, '-13 6, -14 -5, -8 -14, 2 -16, 11 -12, 15 -4, 12 4, 2 8, -8 9', BK, { own: true, k: 0.92 }); form(N, '8 -10, 17 -11, 26 -7, 33 1!, 24 -1, 10 1, 7 -4', IK, { own: true, k: 0.7 }); form(N, '6 -11, 17 -11.4, 20 -8, 9 -7', BD, { own: true, k: 0.4 });
    form(N, '-8 -13, -13 -21, -11 -30!, -7 -22, 0 -18.6, 7 -21, 13 -27!, 12 -18, 6 -12.6, -1 -11.6', SV, { own: true, bev: 1.4 }); eye(N, u, 3, -6.4, 4.4, 3.8, '#f4f8ff', '#5a78d8'); K.Z(0); // the moon for a crown
    PL.wing(B, T, 5, -11, false, wo); trail(B, 0, -4, 34, 14); if (B.over) K.streak(Q(64 * u, 0), Q.a, 96 * u, 12 * u, ['#ffffff', '#dfe8ff', '#a8b8e8', '#5c6aa4']);
  };

  // the hawk of the high snow: an eagle in all but name. Slate under rime, a white hood with ice frozen into its crest, trousers
  // to the toes; it comes down feet first with the whole sky behind it
  F.eagle = function (W, H, anim, i, n) {
    var B = aloft(W, H, anim, i, n, { h: 52, x: 0.45, lunge: 20, back: 10, crouch: 7, rear: -0.3, dive: -0.42, bob: 0, heave: 3.4, tilt: 0.1 }), T = B.T, u = B.u, k;
    var SL = down('#667699'), SD = down('#424e72'), WH = down('#f4f7fc'), WD = down('#b6c2dc'), QU = fin('#54628a', K.SKIN), QF = fin('#39446a', K.SKIN), RM = fin('#c6dcf0', K.SKIN), IK = ramp('#2a3050'), IC = fin('#a4ecff', K.GLOSS), YL = fin('#f4b83c', K.GLOSS), OR = fin('#c87a2c', K.GLOSS), CL = fin('#2a2c40', K.GLOSS);
    var sp = { e: [-10, 15], w: [6, 36], h: [8, 50], a: [1.78, -0.2], l: [28, 40, 48], n: 10, q: 8, p: 1.1, t: 0.9, g: 0.1, sweep: 0.2 }, wo = { s: 1.04, sp: sp, M: QU, T: IK, C: RM, D: SL, A: SL, F: { M: QF, T: IK, C: WD, D: SD, A: SD } }, lo = { M: WH, MF: WD, S: YL, SF: OR, CL: CL, a: [0.5, 0.95, 0.5], l: [12, 11], w: 1.25, hit: 1.5, cl: 8, thigh: '-9 -7, 0 -11, 9 -7, 11 2, 9 10, 6 13, 4 20!, 1 15, -3 21!, -6 14, -9 7' }, S = B.hit ? still(B, 1.04) : B;
    PL.wing(S, T, 14, -12, true, wo); PL.claw(B, 6, 8, true, lo); PL.tail(B, -24, 2, 1.45 - B.hit * 0.2, 5, 0.9, 30, 10, WH, IK);
    form(T, '-28 4, -28 -9, -14 -18, 6 -22, 23 -19, 34 -10, 37 2, 31 14, 14 20, -6 19, -22 13', SL, { own: true, k: 0.94 }); patch(T, '6 24, 14 6, 26 -4, 40 -10, 42 14, 24 24', { M: WH }); for (k = 0; k < 4; k++) { var s = [[-16, -2], [-4, 6], [-14, 10], [4, -8]][k]; fold(T, (s[0] - 5) + ' ' + s[1] + ', ' + s[0] + ' ' + (s[1] + 3) + ', ' + (s[0] + 5) + ' ' + s[1], 1.8, 3); } var f3 = PL.claw(B, -4, 9, false, lo);
    var N = sub(T, 31 * u, -17 * u, B.val(0.04, -0.3, 0.3) - B.pitch * 0.9 - B.hurt * 0.4 + B.late * 0.05), op = B.mouth; K.Z(1);
    form(N, '-14 2, 10 2, 14 10, 9 13, 8 20!, 2 14, -4 21!, -8 13, -16 17!, -15 9, -21 8!', WH, { own: true, k: 0.75 }); [[-8, -14, -1.02, 25], [-3, -16, -0.72, 23], [-11, -9, -1.36, 20]].forEach(function (q, j) { shard(N, q[0], q[1], q[2] - B.up * 0.25 + wave(B, j, 0.04), q[3], IC, 0.26); });
    if (op > 0.2) form(N, '6 -2, 20 0, 16 ' + (4 + op * 9) + ', 6 ' + (5 + op * 3), ramp('#a83048'), { own: true, k: 0.2 }); form(N, '6 1, 15 ' + (2 + op * 8) + ', 19 ' + (2 + op * 10) + '!, 14 ' + (6 + op * 8) + ', 6 6', OR, { own: true });
    form(N, '-14 6, -15 -6, -9 -16, 2 -18, 12 -14, 16 -5, 13 5, 2 9, -8 10', WH, { own: true, k: 0.94 }); form(N, '10 -9, 17 -10, 23 -6, 25.4 1, 23.4 9!, 20 3, 16 1.4, 10 2, 8.4 -4', YL, { own: true, k: 0.8 }); patch(N, '8 -11, 13 -12, 13.6 4, 8 4', { M: OR });
    patch(N, '-5 -11, 6 -12, 12 -6, 8 -1, 0 -1, -5 -5', { M: SD }); eye(N, u, 1.6, -7, 5, 4.4, '#ffd23a', '#2a2030'); form(N, '-7 -12, 3 -14, 14 -8!, 7 -7.4, -4 -8.6', WH, { own: true, k: 0.4 }); K.Z(0); // the brow that makes it a hawk
    PL.wing(S, T, 4, -13, false, wo); if (B.over) { var c = T(0, 0), e = f3(0, 9 * u); K.slash(c, K.dst(c, e) + 3 * u, K.ang(c, e) - 1.4, K.ang(c, e) + 0.15, 11 * u, ['#ffffff', '#dff8ff', '#9ce4ff', '#5a8ac8']); K.slash(c, K.dst(c, e) - 7 * u, K.ang(c, e) - 1.1, K.ang(c, e) + 0.1, 5 * u, ['#ffffff', '#dff8ff', '#9ce4ff']); }
    for (k = 0; k < 6; k++) { var f = (B.f + k / 6) % 1, p = T((-46 + ((k * 37) % 80) - f * 14) * u, (-30 + f * 66) * u); K.lit(p[0], p[1], k % 2 ? '#ffffff' : '#bfe8ff'); }
  };

  // the blizzard hawk: a gyrfalcon, white and flecked, all scythe wing and barred tail. It does not land on you, it goes through
  F.falcon = function (W, H, anim, i, n) {
    var B = aloft(W, H, anim, i, n, { h: 50, x: 0.47, lunge: 24, back: 11, crouch: 8, rear: -0.46, dive: 0.42, bob: 0, heave: 2.4, tilt: 0.14 }), T = B.T, u = B.u, k;
    var WH = down('#f6f8fc'), WD = down('#b4c0dc'), QU = fin('#dde6f2', K.SKIN), QF = fin('#94a4c6', K.SKIN), CV = fin('#f4f8ff', K.SKIN), IK = ramp('#3c4668'), GR = fin('#7a88ac', K.SKIN), YL = fin('#f4b83c', K.GLOSS), OR = fin('#c87a2c', K.GLOSS), BE = fin('#5a688c', K.GLOSS), CL = fin('#2a2c40', K.GLOSS), IC = fin('#a4ecff', K.GLOSS);
    var sp = { e: [-7, 12], w: [13, 30], h: [4, 47], a: [1.62, 0.5], l: [18, 25, 54], n: 11, q: 5.8, p: 2, t: 0.3, b: 9, g: 0.42, sweep: 0.26 }, st = { e: [-12, 6], w: [4, 13], h: [-12, 17], a: [1.9, 1.35], l: [22, 30, 62], n: 9, q: 5.6, p: 1.4, t: 0.3, b: 9, g: 0.42 }, wo = { sp: B.hit ? st : sp, M: QU, T: IK, C: CV, D: GR, A: WH, F: { M: QF, T: IK, C: WD, D: GR, A: WD } }, lo = { M: WH, MF: WD, S: YL, SF: OR, CL: CL, a: [0.9, 1.45, 1.2], l: [8, 9], w: 0.8, hit: 0.2, cl: 5, thigh: '-6 -5, 0 -8, 6 -5, 7 2, 5 8, 2 12, -2 12, -5 8, -7 3' }, S = B.hit ? still(B, 0.62) : B;
    PL.wing(S, T, 12, -8, true, wo); PL.claw(B, 0, 6, true, lo);
    for (k = 0; k < 4; k++) { var TF = sub(T, -22 * u, 1 * u, 1.56 + (k - 1.5) * (0.13 - B.hit * 0.06) + wave(B, 1 + k * 0.2, 0.06)); form(TF, strip([[0, 0], [0, 22], [0, 44 - Math.abs(k - 1.5) * 3]], 6, 7), k % 2 ? WH : QU, { own: true, k: 0.5 }); [14, 23, 32].forEach(function (y) { patch(TF, '-9 ' + y + ', 9 ' + y + ', 9 ' + (y + 4) + ', -9 ' + (y + 4), { M: GR }); }); patch(TF, '-9 39, 9 39, 9 50, -9 50', { M: IK }); }
    form(T, '-27 2, -23 -8, -8 -14, 10 -15, 25 -12, 32 -3, 30 6, 18 12, 0 13, -16 9', WH, { own: true, k: 0.92 }); patch(T, '-28 10, -8 4, 12 6, 32 0, 32 16, -20 18', { tone: 1 });
    [[-15, -1], [-7, 5], [-4, -5], [3, 1], [5, 8], [12, -3], [14, 5], [21, 1], [-13, 6]].forEach(function (q) { patch(T, (q[0] - 3) + ' ' + (q[1] - 1.4) + ', ' + (q[0] + 2.4) + ' ' + (q[1] - 2) + ', ' + (q[0] + 3) + ' ' + (q[1] + 1.4) + ', ' + (q[0] - 2) + ' ' + (q[1] + 1.8), { M: GR }); }); PL.claw(B, -7, 7, false, lo);
    var N = sub(T, 28 * u, -10 * u, B.val(0.06, -0.3, -0.06) - B.pitch * 0.6 - B.hurt * 0.4 + B.late * 0.05), op = B.mouth; K.Z(1);
    if (op > 0.2) form(N, '6 -1, 18 0, 15 ' + (3 + op * 8) + ', 6 ' + (4 + op * 3), ramp('#a83048'), { own: true, k: 0.2 }); form(N, '5 1, 15 ' + (2 + op * 8) + ', 19 ' + (2 + op * 10) + '!, 14 ' + (5 + op * 8) + ', 5 5', BE, { own: true });
    form(N, '-13 6, -14 -4, -9 -13, 1 -15, 10 -12, 14 -4, 12 4, 2 8, -7 9', WH, { own: true, k: 0.94 }); patch(N, '-16 -8, -6 -19, 8 -15, 6 -11, -6 -10, -14 -1', { M: GR }); patch(N, '0 -3, 6 -2, 6 5, 4 12, 0 11, 0 4', { M: IK }); // cap and moustache
    form(N, '9 -8, 15 -8.6, 20 -5, 21.6 1, 19.6 7!, 17 2, 13 0.6, 9 1', BE, { own: true, k: 0.8 }); patch(N, '7 -10, 12.4 -10, 12 3, 8 3', { M: YL }); patch(N, '-2 -10, 7 -10, 8 -3, 5 -1.4, -2 -2', { M: YL }); K.rc(0, N(0, 0)[0], N(0, -8.4 * u)[1], Math.max(3, 5 * u), Math.max(2, 4.6 * u), '#241c30'); if (!K.blink()) K.rc(0, N(0, 0)[0] + Math.max(1, 2.6 * u), N(0, -8.4 * u)[1], Math.max(1, 1.8 * u), Math.max(1, 1.8 * u), '#ffffff'); K.Z(0);
    PL.wing(S, T, 5, -9, false, wo); if (B.hit) { trail(B, -20, -2, 46, 15, ['#ffffff', '#bfe8ff', '#8fd0ff']); if (B.over) { K.streak(T(46 * u, -26 * u), T.a, 90 * u, 8 * u, ['#ffffff', '#dff8ff', '#9ce4ff', '#5a8ac8']); K.streak(T(40 * u, 17 * u), T.a, 100 * u, 9 * u, ['#ffffff', '#dff8ff', '#9ce4ff', '#5a8ac8']); K.slash(T(22 * u, -8 * u), 34 * u, B.pitch - 1.1, B.pitch + 1.1, 7 * u, ['#ffffff', '#dff8ff', '#9ce4ff', '#5a8ac8']); } }
    for (k = 0; k < 6; k++) { var f = (B.f + k / 6) % 1, p = T((-30 - f * 46 + (k % 3) * 9) * u, (-16 + ((k * 13) % 32) + f * 10) * u); K.lit(p[0], p[1], k % 2 ? '#ffffff' : '#9ce0ff'); }
  };

  // ---------------- bats ----------------
  var BAT = { e: [-9, 14], w: [9, 34], tips: [[9, 80], [-24, 78], [-50, 56], [-52, 26]], att: [-28, -10], sweep: 0.24 };
  // the hooks it sleeps by, and the apron of skin between them
  function hooks(B, x, y, M, S, CL) { var u = B.u; form(B.T, (x + 8) + ' ' + (y - 5) + ', ' + (x - 12) + ' ' + (y - 6) + ', ' + (x - 22) + ' ' + (y + 6 + wave(B, 1, 2)) + '!, ' + (x - 12) + ' ' + (y + 6) + ', ' + (x - 8) + ' ' + (y + 13) + '!, ' + (x - 1) + ' ' + (y + 6), S, { own: true, k: 0.4 }); [[3, 0.5], [-3, 0.95]].forEach(function (q, j) { var L = sub(B.T, (x + q[0]) * u, y * u, q[1] + wave(B, j, 0.12) - B.hit * 1.5 + B.up * 0.3); form(L, strip([[0, -2], [1, 5], [0, 11]], 5, 3), M, { own: true }); [-0.4, 0.3].forEach(function (a) { shard(L, a * 4, 11, PI + a, 6, CL, 0.32); }); }); }
  // ears: base (x, y) on the head, leaning a, l long, w wide; the inside faces us
  function ear(B, N, x, y, a, l, w, M, IN, k) { var E = sub(N, x * B.u, y * B.u, a + wave(B, 1 + (k || 0), 0.06) - B.up * 0.16 - B.hit * 0.34); form(E, Q4.sc('-4 3, -6 -3, -5 -7, -1 -10!, 4 -6, 5 -2, 3.4 3', w / 5, l / 10), M, { own: true, k: 0.7 }); if (IN) form(E, Q4.sc('-2 1, -3 -3, -2 -6, 0 -8!, 2.4 -5, 2.8 -2, 1.6 1', w / 5, l / 10), IN, { own: true, k: 0.3 }); return E; }
  function snap(B, N, op, x, MO, TK) { if (op < 0.2) return; form(N, x + ' 0, ' + (x + 15) + ' -1, ' + (x + 14) + ' ' + (3 + op * 9) + ', ' + (x + 6) + ' ' + (5 + op * 10) + ', ' + x + ' ' + (3 + op * 5), MO, { own: true, k: 0.2 }); }
  function fangs(N, op, x, y, TK) { [[x, 7], [x + 8, 6]].forEach(function (q) { form(N, (q[0] - 2) + ' ' + y + '!, ' + (q[0] + 2) + ' ' + y + '!, ' + q[0] + ' ' + (y + q[1] * (0.7 + op * 0.5)) + '!', TK, { own: true }); }); }

  // the cave bat: born white and without eyes. It has a flower for a nose and hears you think
  F.blind = function (W, H, anim, i, n) {
    var B = aloft(W, H, anim, i, n, { h: 50, x: 0.46, lunge: 22, back: 10, crouch: 6, rear: -0.36, dive: 0.42, pitch: -0.12, bob: 0, heave: 3.4, tilt: 0.16, beats: 2 }), T = B.T, u = B.u, k, op = Math.max(B.mouth, B.idle && i > 6 ? 0.35 : 0);
    var FU = down('#f4e8e0'), FD = down('#c4a8b0'), SK = fin('#f0a8a0', K.SKIN), SD = fin('#b8687c', K.SKIN), BN = fin('#d88a90', K.SKIN), VN = fin('#8c3c5c', K.SKIN), PK = fin('#ff8c98', K.SKIN), TK = fin('#ffffff', K.GLOSS), MO = ramp('#6a1838'), wo = { s: 0.94, sp: BAT, M: BN, W: SK, D: SD, WF: SD, MF: VN, CL: TK };
    skin(B, T, 13, -10, true, wo); hooks(B, -14, 9, BN, SD, TK); form(T, '-20 9, -21 -3, -11 -14, 5 -17, 19 -13, 25 -3, 21 9, 14 12, 13 18!, 6 14, 1 20!, -5 14, -12 18!, -14 12', FU, { own: true, k: 0.92 }); patch(T, '-24 14, -14 4, 6 9, 26 2, 26 22, -20 22', { tone: 2 });
    var N = sub(T, 24 * u, -13 * u, B.val(0.1, -0.24, 0.2) - B.pitch * 0.7 - B.hurt * 0.4 + B.late * 0.07); K.Z(1); ear(B, N, 5, -14, 0.34, 27, 9, FD, PK, 1); ear(B, N, -7, -12, -0.5, 32, 11, FU, PK);
    snap(B, N, op, 1, MO); form(N, '0 3, 13 ' + (3 + op * 9) + ', 10 ' + (8 + op * 9) + ', 1 ' + (9 + op * 6) + ', -7 9', FD, { own: true });
    form(N, '-15 5, -17 -6, -11 -16, 1 -19, 12 -15, 18 -5, 16 2, 8 4, 0 4, -8 10', FU, { own: true, k: 0.94 }); fangs(N, op, 6, 1, TK); fold(N, '0 -9, 4 -7, 8 -9', -2.4, 3); groove(N, '-1 -9, 4 -6.6, 9 -9', 2.6, 2); // where eyes would be
    for (k = 0; k < 6; k++) { var pa = -2.35 + k * 0.78, pl = 12 + (B.idle ? sin(B.t * 2 + k * 1.1) : B.up * 3) * 1.6; form(sub(N, 16 * u, -4 * u, pa + 1.5708), '-2.6 0, -4.2 ' + -pl * 0.6 + ', 0 ' + -pl + ', 4.2 ' + -pl * 0.6 + ', 2.6 0', k % 2 ? PK : SK, { own: true, k: 0.6 }); } form(N, '12.6 -4, 14 -7.4, 18 -7.4, 19.6 -4, 18 -0.8, 14 -0.8', MO, { own: true, k: 0.3 }); K.Z(0); // the flower
    skin(B, T, 6, -11, false, wo); if (B.over) { trail(B, -10, -2, 34, 12); K.slash(N(6 * u, 0), 24 * u, -1.2, 1.2, 8 * u, ['#ffffff', '#ffd8d4', '#f08c94', '#8c3c5c']); }
  };

  // the echo bat: ears with a small bat attached. The scream goes out, and it reads what comes back
  F.echo = function (W, H, anim, i, n) {
    var B = aloft(W, H, anim, i, n, { h: 48, x: 0.44, lunge: 10, back: 9, crouch: 5, rear: -0.34, dive: -0.06, pitch: -0.14, bob: 0, heave: 3, tilt: 0.14, beats: 2 }), T = B.T, u = B.u, k, op = Math.max(B.mouth, B.up * 0.7, B.idle && (i === 3 || i === 4) ? 0.5 : 0);
    var FU = down('#7a5cc4'), FD = down('#4a3688'), RF = down('#d6c4f4'), SK = fin('#4c3a98', K.SKIN), SD = fin('#33266c', K.SKIN), BN = fin('#8a70d8', K.SKIN), IN = fin('#ff9cc0', K.SKIN), ID = fin('#c0608e', K.SKIN), TK = fin('#ffffff', K.GLOSS), MO = ramp('#4a1040'), CY = '#8ff4ff', wo = { s: 0.92, sp: BAT, M: BN, W: SK, D: SD, WF: SD, MF: FD, CL: TK };
    skin(B, T, 12, -8, true, wo); hooks(B, -14, 9, BN, SD, TK); form(T, '-20 8, -20 -4, -10 -14, 5 -16, 18 -12, 24 -2, 20 9, 13 12, 11 18!, 5 14, 0 19!, -6 14, -12 17!, -14 12', FU, { own: true, k: 0.92 });
    var N = sub(T, 23 * u, -12 * u, B.val(0.08, -0.2, 0.04) - B.pitch * 0.7 - B.hurt * 0.4 + B.late * 0.07);
    form(T, '6 -20, 18 -20, 27 -10, 28 2, 23 4, 22 12!, 15 6, 10 14!, 7 4, 1 7!, 2 -6', RF, { own: true, k: 0.75 }); K.Z(1);
    [[6, -11, 0.36, 50, 11, 1], [-6, -10, -0.52, 58, 14, 0]].forEach(function (q) { var E = sub(N, q[0] * u, q[1] * u, q[2] + wave(B, 1 + q[5], 0.07) - B.up * 0.25 + B.hit * 0.18), M = q[5] ? FD : FU; form(E, Q4.sc('-3.4 3, -5.6 -2, -6 -6, -3 -9.4, 1 -10!, 4 -7, 5 -3, 3.4 3', q[4] / 5, q[3] / 10), M, { own: true, k: 0.7 }); form(E, Q4.sc('-1.6 1, -3.6 -2, -4 -6, -2 -8.4, 1 -8.8!, 2.8 -6, 3.2 -3, 1.8 1', q[4] / 5, q[3] / 10), q[5] ? ID : IN, { own: true, k: 0.3 }); for (k = 1; k < 6; k++) groove(E, Q4.sc('-3 ' + (-k * 1.35 - 0.6) + ', 2.4 ' + -k * 1.35, q[4] / 5, q[3] / 10), 2.4, 1.6); });
    form(N, '-13 6, -15 -5, -9 -14, 2 -16, 12 -12, 17 -4, 17 4, 10 10, -2 11', FU, { own: true, k: 0.94 }); form(N, '4 -3, 15 -5, 19 ' + (0 - op * 2) + ', 18 ' + (6 + op * 5) + ', 11 ' + (9 + op * 7) + ', 4 ' + (6 + op * 5), op > 0.2 ? MO : FD, { own: true, k: 0.25 }); if (op > 0.2) { fangs(N, op, 7, -2, TK); form(N, '8 ' + (8 + op * 4) + ', 14 ' + (6 + op * 5) + ', 12 ' + (9 + op * 6) + ', 8 ' + (8 + op * 6), IN, { own: true, k: 0.4 }); } else fangs(N, 0.2, 8, 4, TK);
    form(N, '11 -5, 16 -10, 21 -5, 18 -1, 13 -1', IN, { own: true, k: 0.8 }); eye(N, u, 4.4, -7, 4.6, 4.2, CY, '#ffffff'); K.Z(0); skin(B, T, 4, -9, false, wo);
    var m = N(20 * u, 3 * u), rings = B.hit ? 4 : B.idle && i > 4 && i < 9 ? 2 : 0; for (k = 0; k < rings; k++) { var r = (B.hit ? 12 + k * 13 + (1 - B.hit) * 12 : 6 + (i - 4) * 4 + k * 8) * u, sp = B.hit ? 0.85 : 0.6; for (var a = -sp; a <= sp; a += 0.6 / r) { K.lit(m[0] + cos(a) * r, m[1] + sin(a) * r, k ? k % 2 ? CY : '#c8b0ff' : '#ffffff'); if (B.hit > 0.6 && k < 3) K.lit(m[0] + cos(a) * (r + 1.2), m[1] + sin(a) * (r + 1.2), k % 2 ? '#4ab0e0' : '#ffffff'); } }
    if (B.up > 0.5) for (k = 0; k < 5; k++) { var b = -1 + k * 0.5, d = (28 - B.up * 16 + (i % 2) * 3) * u; K.lit(m[0] + cos(b) * d, m[1] + sin(b) * d, CY); }
  };

  // the giant bat: a fox that learned to fly. A muzzle, a gold mantle, wings to put a cow in the shade
  F.fox = function (W, H, anim, i, n) {
    var B = aloft(W, H, anim, i, n, { h: 52, x: 0.45, lunge: 24, back: 11, crouch: 7, rear: -0.34, dive: 0.34, pitch: -0.1, bob: 0, heave: 4, tilt: 0.14 }), T = B.T, u = B.u, k, op = B.mouth;
    var FU = down('#8a4a38'), FD = down('#5a2e30'), GD = down('#f0ae48'), SK = fin('#9a5a48', K.SKIN), SD = fin('#5c3038', K.SKIN), BN = fin('#6e3c38', K.SKIN), BD = fin('#442630', K.SKIN), HN = fin('#efe2c4', K.GLOSS), IN = fin('#d8887c', K.SKIN), MO = ramp('#6a1828'), TK = fin('#ffffff', K.GLOSS), NS = fin('#2c1c28', K.GLOSS);
    var sp = { e: [-11, 17], w: [12, 41], tips: [[12, 94], [-30, 90], [-60, 64], [-64, 28]], att: [-32, -8], sweep: 0.2 }, wo = { sp: sp, M: BN, W: SK, D: SD, WF: SD, MF: BD, CL: HN, torn: 1 };
    skin(B, T, 14, -11, true, wo); hooks(B, -17, 11, BN, SD, HN); form(T, '-24 10, -25 -4, -13 -16, 6 -20, 22 -16, 30 -4, 26 11, 16 14, 13 21!, 6 16, 0 22!, -7 16, -14 20!, -17 13', FU, { own: true, k: 0.92 }); patch(T, '-28 16, -14 5, 8 11, 30 2, 30 24, -22 24', { tone: 2 });
    var N = sub(T, 30 * u, -15 * u, B.val(0.12, -0.3, 0.08) - B.pitch * 0.7 - B.hurt * 0.4 + B.late * 0.06);
    [[2, -17, -0.7], [12, -21, -0.2], [22, -20, 0.3], [0, -6, -1.6], [2, 5, -2.2], [10, 12, -2.8], [20, 11, 2.9]].forEach(function (q, j) { form(sub(T, q[0] * u, q[1] * u, q[2] + wave(B, j * 0.5, 0.06)), '-6 3, 0 5, 6 3, 5 -5, 0 -12!, -5 -5', GD, { own: j % 2 === 0, k: 0.6 }); }); form(T, '1 -18, 13 -23, 26 -18, 31 -6, 28 7, 17 13, 5 9, -1 -3', GD, { own: true, k: 0.85 }); K.Z(1); // the mantle
    ear(B, N, 4, -12, 0.2, 17, 6, FD, IN, 1); ear(B, N, -6, -12, -0.36, 20, 7.4, FU, IN); if (op > 0.2) form(N, '4 2, 26 0, 23 ' + (4 + op * 9) + ', 6 ' + (6 + op * 5), MO, { own: true, k: 0.2 }); form(N, '-2 4, 14 ' + (5 + op * 8) + ', 26 ' + (4 + op * 12) + ', 23 ' + (8 + op * 11) + ', 6 ' + (10 + op * 6) + ', -4 9', FD, { own: true });
    form(N, '-13 6, -15 -5, -9 -14, 2 -16, 11 -12, 18 -6, 29 -3, 33 1, 30 5, 18 6, 4 7, -6 10', FU, { own: true, k: 0.92 }); patch(N, '17 -9, 30 -5, 36 6, 20 9, 13 3', { M: GD }); patch(N, '-3 -11, 8 -11, 14 -5, 8 -2, 0 -3', { M: FD }); if (op > 0.2) fangs(N, op, 17, 3, TK); else groove(N, '30 5, 18 4, 8 3', 2, 1.4); form(N, '27 -5, 34 -4, 36 0, 32 3, 27 0', NS, { own: true, k: 0.9 });
    eye(N, u, 3, -8, 6, 4.8, '#ffc03a', '#3a1418'); K.Z(0);
    skin(B, T, 5, -12, false, wo); if (B.over) { trail(B, -14, -2, 40, 15); K.slash(N(10 * u, 2 * u), 34 * u, -1.3, 1.2, 12 * u, ['#ffffff', '#ffe6bc', '#f0ae48', '#8a4a38']); }
  };

  // the bat of the mine: soot, coal grown into its back, and the lamp of a man who has no further use for it
  F.mine = function (W, H, anim, i, n) {
    var B = aloft(W, H, anim, i, n, { h: 58, x: 0.44, lunge: 12, back: 9, crouch: 4, rear: -0.3, dive: -0.2, pitch: -0.08, bob: 0, heave: 3, tilt: 0.12, beats: 2 }), T = B.T, u = B.u, k, op = B.mouth;
    var FU = down('#5c5a70'), FD = down('#3c3a52'), SK = fin('#4e4a66', K.SKIN), SD = fin('#322f4a', K.SKIN), BN = fin('#77728c', K.SKIN), CO = fin('#3a3850', K.GLOSS), TK = fin('#fff6e0', K.GLOSS), IR = fin('#9aa4bc', K.METAL), BR = fin('#c08a3c', K.METAL), WF = down('#9a7060'), LI = glow('#ffc24a'), LH = glow('#fff2b0'), IN = fin('#b07a80', K.SKIN), MO = ramp('#4a1828'), wo = { s: 0.9, sp: BAT, M: BN, W: SK, D: SD, WF: SD, MF: FD, CL: TK, torn: 1 };
    skin(B, T, 12, -8, true, wo); form(T, '-20 8, -21 -4, -11 -14, 5 -17, 18 -13, 24 -3, 20 9, 12 12, 9 17!, 3 13, -4 18!, -8 13, -15 14!', FU, { own: true, k: 0.92 }); patch(T, '-10 20, 0 11, 12 9, 24 8, 24 20, 4 24', { M: WF });
    [[-14, -12, -0.7, 15], [-6, -16, -0.42, 19], [3, -17, -0.1, 17]].forEach(function (q) { shard(T, q[0], q[1], q[2], q[3], CO, 0.42); }); [[-12, -16], [-4, -23], [4, -24]].forEach(function (q, j) { var p = T(q[0] * u, q[1] * u); if ((B.i + j) % 5) K.lit(p[0], p[1], '#ff8a3c'); });
    // the lamp swings on its ring, always a little late
    var h = T(B.val(-2, -8, 14) * u, B.val(22, 18, 14) * u), sw = B.val(wave(B, 1.1, 0.3) + (B.go ? 0.25 : 0), 0.9, -1.35) + B.hurt * 0.6, L = K.frame(h[0], h[1], sw); [[-7, 10], [2, 10]].forEach(function (q) { var a = T(q[0] * u, q[1] * u); K.tube(0, a, h, 4.4 * u, 3.4 * u, BN); });
    form(L, A.arc ? '-1 0, 1 0, 1 7, -1 7' : '-1 0, 1 0, 1 7, -1 7', IR, { own: true }); form(L, '-7 10!, -3 5!, 3 5!, 7 10!', BR, { own: true, bev: 1 }); form(L, '-7 10, 7 10, 10 17, 8 25, -8 25, -10 17', LI, { own: true, k: 0.6 }); form(L, '-3.6 12, 3.6 12, 5 18, 3 24, -3 24, -5 18', LH, { own: true, k: 0.4 }); form(L, '-9 25!, 9 25!, 7 30!, -7 30!', BR, { own: true, bev: 1 });  var lp = L(0, 18 * u); for (k = 0; k < 10; k++) { var a2 = k * 0.628 + B.i * 0.3, r2 = (17 + (k * 7 % 3) * 5) * u; K.lit(lp[0] + cos(a2) * r2, lp[1] + sin(a2) * r2, k % 3 ? '#ffb042' : '#ffe6a0'); }
    var N = sub(T, 23 * u, -13 * u, B.val(0.12, -0.2, 0.06) - B.pitch * 0.7 - B.hurt * 0.4 + B.late * 0.07); K.Z(1); ear(B, N, 6, -12, 0.42, 22, 8, FD, IN, 1); ear(B, N, -7, -11, -0.42, 26, 10, FU, IN); snap(B, N, op, 2, MO); form(N, '0 3, 14 ' + (3 + op * 8) + ', 11 ' + (8 + op * 8) + ', 1 ' + (9 + op * 5) + ', -7 9', FD, { own: true });
    form(N, '-14 5, -16 -6, -10 -15, 1 -17, 11 -14, 17 -5, 17 2, 8 4, 0 4, -8 9', FU, { own: true, k: 0.94 }); form(N, '10 -5, 15 -12, 21 -6, 20 1, 13 2', IN, { own: true, k: 0.7 }); fangs(N, op, 7, 2, TK); eye(N, u, 4, -7, 5, 4, '#ff7a2a', '#fff0b0'); K.Z(0);
    skin(B, T, 4, -9, false, wo); if (B.over) { K.slash(T(0, 4 * u), 54 * u, 0.9 - 1.6, 0.9, 13 * u, ['#ffffff', '#fff0b0', '#ffb042', '#a8542c']); for (k = 0; k < 7; k++) { var s = 0.2 + k * 0.17; K.lit(lp[0] + cos(s * 5) * (8 + k * 3) * u, lp[1] + sin(s * 7) * (8 + k * 2) * u, k % 2 ? '#ffe6a0' : '#ff8a3c'); } }
  };
});
