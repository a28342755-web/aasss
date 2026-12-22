// Folk: the monsters that go on two legs like people. The restless dead first (this file), then the winged and the finned
// (client/wings.js), then the living (client/rogues.js). One small body carries them all, hips, a leaning torso, two limbs on
// each side and a head, but every one of them stands, fights and is dressed in its own way, in outlines drawn for it
// (client/creature.js, "drawn forms"). Units: hundredths of the height; x runs forward, y down.
O.part('', function () {
  var K = O.creature.kit, B0 = K.body, C = B0.cut, A = B0.air, Q4 = B0.four, form = K.form, fold = K.fold, groove = K.groove, patch = K.patch, bone = K.bone, sub = K.sub, ramp = K.ramp, fin = B0.fin, eye = B0.eye, tongue = A.tongue, wave = A.wave, soft = A.soft, rock = C.rock, shard = C.shard, gem = C.gem, glow = C.glow, strip = Q4.strip, sc = Q4.sc, dim = Q4.dim, sin = Math.sin, cos = Math.cos, PI = Math.PI, u = 1;
  // o: leg hip height, lean, dive and rear how far it throws itself into a blow and back from it, float: nothing under its feet
  function body(W, H, anim, i, n, o) {
    C.unit(H); u = H / 100; o.leg = o.leg || 43; if (o.lean === undefined) o.lean = 0.05; o.x = o.x || 0.45;
    var B = B0.pose(W, H, anim, i, n, o); B.i = i;
    if (o.float) { B.hip[1] += (B.walk ? sin(B.t * 2) * 1.2 : B.br * 1.8) * u; B.T = K.frame(B.hip[0], B.hip[1], B.lean + (B.walk ? 0.12 : 0)); }
    B.sway = B.walk ? sin(B.t * 2 - 1.2) * 2 - (B.run ? 8 : 3) : B.late * 1.2 - B.hit * 8 + B.up * 4 - B.hurt * 5; // where loose cloth has got to at its hem
    B.sh = function (far) { return B.T((far ? 5 : -3) * u, (far ? -30.5 : -29.5) * u); };
    B.op = B0.mouth(B); return B;
  }
  // ---- limbs in cloth: trousers over boots, sleeves over hands ----
  var THIGH = '-7 -5, 0 -7.4, 7 -5, 7.6 3, 6 12, 5.4 22, -5 22, -6.4 12, -8 3', SHIN = '-5 -4, 0 -5, 5.4 -3, 5.6 5, 4.6 20, -4.4 20, -6 8', FOOT = '-5.4 -6, 3.4 -6.4, 8 -2, 13 1, 14 5!, -5.8 5!, -6.6 0';
  function leg(B, far, o) { // o: m, mb cloth, bt, bb boots, up how high the boots reach (0 bare shin .. 20)
    var L = B0.legOf(B, far, { m: o.m, mb: o.mb, fm: o.bt, fb: o.bb || o.bt, len: o.len || [22, 21], base: o.base === undefined ? 1 : o.base, stride: o.stride || 26, lift: o.lift || 8, wide: o.wide === undefined ? 6 : o.wide, gap: o.gap === undefined ? 3.4 : o.gap, boot: 1, thigh: o.thigh || THIGH, shin: o.shin || SHIN, foot: o.foot || FOOT, tex: o.tex });
    if (o.up) form(bone(L.kn, L.an, 21), '-6 ' + (21 - o.up) + ', 0 ' + (22.4 - o.up) + ', 6.4 ' + (20 - o.up) + ', 5.6 21, -5.4 21', far ? o.bb || o.bt : o.bt, { own: true, up: 1 });
    return L;
  }
  var UP = '-5.4 -3, -2.6 -8, 3.4 -9, 7 -4, 7 6, 5.4 25, -4.8 25, -6.2 9', FO = '-4.8 -4, 0 -6, 5 -4, 5.6 6, 4.2 22, -3.8 22, -5.2 8';
  function arm(B, far, h, o) { // o: m sleeve, m2 forearm, hand, a the angle of what it holds, s size of the fist (0: no hand)
    if (!far) K.Z(1); var L = B0.armOf(B, B.sh(far), h, { m: o.m, m2: o.m2, len: o.len || [16, 15], bend: o.bend, root: far ? 0 : -2.4, muscle: o.muscle || 0, upper: o.upper || UP, fore: o.fore || FO, tex: o.tex });
    if (o.cuff) form(L.F, '-5.6 13, 6 13, 5.6 20, -5.2 20', o.cuff, { own: true }); if (o.s !== 0) B0.fist(h, o.a === undefined ? L.F.a : o.a + 1.5708, o.hand, o.s || 0.62); if (!far) K.Z(0); return L;
  }
  // a head in profile, chin at the origin: brow, nose, jaw; o: ec eye, op mouth, ear, beard outlines are the wearer's own, z how big
  function face(B, N, M, o) {
    o = o || {}; var op = B.op, z = o.z || 1; function S(d) { return z === 1 ? d : Q4.sc(d, z, z); } if (op > 0.3) form(N, S('1 -4, 9 -4.4, 9 ' + (-1 + op * 2) + ', 3 ' + (op * 2)), ramp('#4a1622'), { k: 0.2, own: true });
    form(N, S('-9 -8, -9.6 -15, -6 -21.6, 1 -23.6, 7.4 -21, 9.6 -15.4, 9 -12, 12.4 -7.6, 9.6 -6, ' + (op > 0.3 ? '8.6 -4, 1 -3.6, 0 ' + op * 2 + ', 5 ' + (0.4 + op * 3) + ', 9 ' + (-1 + op * 3) + ', 8 ' + (2 + op * 3.4) : '10 -2.6, 7 1.4') + ', 1 1.8, -5 -1.4'), M, { k: 0.85 });
    if (o.ear !== 0) { form(N, S('-3.6 -13, -0.6 -13.6, 0.2 -9.4, -2 -7.4, -4 -9.4'), M, { own: true, k: 0.6 }); }
    eye(N, u, 4.4 * z, -12.2 * z, (o.w || 3.4) * z, 2.4 * z, o.ec || '#2a1a24', o.core || '#fff6e0'); if (op <= 0.3 && u > 0.7) groove(N, S('9.6 -3.4, 4.6 -2.8'), 2, 1.2);
  }
  // ---- cloth ----
  function hem(xa, xb, y, m, d, s) { var o = [], k; for (k = 0; k <= m * 2; k++) o.push((xa + (xb - xa) * k / (m * 2) + s).toFixed(1) + ' ' + (y + (k % 2 ? -d * (0.6 + (k * 7 % 5) / 6) : (k * 3) % 4)).toFixed(1) + (k % 2 ? '' : '!')); return o.join(', '); } // m points, torn d deep, blown aside by s
  // a lock of hair, a ribbon, a streamer: a line that starts toward a (0 hangs down, + backwards) and keeps turning by bend, waving late
  function lock(B, F, x, y, a, l, w, bend, M, ph, amp) { var p = Q4.curve(x, y, 1.5708 + a, l / 7, 7, bend, function (k) { return wave(B, k * 0.75 + (ph || 0), (amp || 0.16) * (0.35 + k * 0.16)); }); form(F, strip(p, w, 1), M, { own: true, up: 1, k: 0.8 }); return p; }
  // a cape from the shoulders: o: x0 back, x1 front, y the hem, m and d its tears, w how far it stands off
  function cape(B, M, o) {
    var s = B.sway, w = o.w || 6, F = sub(B.T, 0, -32 * u, -B.lean * 0.7), y = o.y + 32; form(F, (o.x1 || 0) + ' -1, ' + (o.x0 || -9) + ' 1, ' + ((o.x0 || -9) - w * 0.7 + s * 0.3) + ' ' + y * 0.4 + ', ' + hem((o.x0 || -9) - w * 1.6, (o.x1 || 0) + (o.f || 0), y, o.m || 3, o.d || 7, s * 1.5) + ', ' + ((o.x1 || 0) + s * 0.3) + ' ' + y * 0.4, M, { own: true, k: 0.5, tex: o.tex });
    for (var k = 0; k < (o.g || 2); k++) groove(F, ((o.x0 || -9) + 3 + k * 5) + ' ' + y * 0.2 + ', ' + ((o.x0 || -9) + 1 + k * 4.4 - w * 0.6 + s) + ' ' + y * 0.78, 2.2, 2.2); return F;
  }
  // a robe down to the feet: it hangs straight whatever the body does, and each step pushes the hem
  function robe(B, M, o) {
    var F = K.frame(B.hip[0], B.hip[1], 0), l = (B.gy - B.hip[1]) / u + (o.up || 0), st = B.walk ? sin(B.t) * 3 : 0, s = B.sway * 0.7, a = o.a || 9, b = o.b || 10, w = o.w || 6; if (o.under) o.under(F, l);
    form(F, -a + ' -4, ' + a + ' -4, ' + (a + 1 + Math.max(0, st) + B.hit * 4) + ' ' + l * 0.45 + ', ' + hem(b + 3 + st + B.hit * 8, -b - w + s * 1.4 - B.hit * 4, l, o.m || 3, o.d || 3, 0) + ', ' + (-a - w * 0.4 + s * 0.5) + ' ' + l * 0.45, M, { own: true, k: 0.6, tex: o.tex });
    [[-0.45, -0.9], [0.1, 0], [0.6, 0.75]].slice(0, o.g || 3).forEach(function (q) { groove(F, a * q[0] + ' ' + l * 0.16 + ', ' + (b * q[1] + st * 0.6 + s * 0.6) + ' ' + l * 0.86, 2.2, 2.4); }); return F;
  }
  // ---- arms and armour ----
  function at(h, a, d, e) { return [h[0] + (cos(a) * d - sin(a) * (e || 0)) * u, h[1] + (sin(a) * d + cos(a) * (e || 0)) * u]; }
  function haft(h, a, d0, d1, w, M) { var F = K.frame(h[0], h[1], a + 1.5708); form(F, -w + ' ' + d0 + '!, ' + w + ' ' + d0 + '!, ' + w + ' ' + -d1 + '!, ' + -w + ' ' + -d1 + '!', M, { own: true, up: 1 }); return F; } // from d0 behind the hand to d1 before it
  function blade(h, a, l, w, M, GD, WD, d) { // d: an outline of its own (0 at the guard, -y toward the tip)
    var F = K.frame(h[0], h[1], a + 1.5708); form(F, '-1.6 -3!, 1.6 -3!, 1.6 6.6!, -1.6 6.6!', WD, { own: true });
    form(F, d || -w + ' -3!, ' + w + ' -3!, ' + w * 0.9 + ' ' + (-l + w * 2) + '!, 0 ' + -l + '!, ' + -w * 0.9 + ' ' + (-l + w * 2) + '!', M, { own: true, bev: 1.2 }); if (!d && w * u > 1.6) groove(F, '0 -5, 0 ' + -l * 0.7, 1.6, 1.2);
    if (GD) form(F, '-5.4 -4.6!, 5.4 -4.6!, 5 -1.8!, -5 -1.8!', GD, { own: true }); return F;
  }
  function streak(p, a, l, w, cols) { var L = l * u, k, j; for (k = 0; k < L; k++) { var hw = w * u * (0.15 + 0.85 * k / L) * 0.5; for (j = -hw; j <= hw; j++) K.lit(p[0] - cos(a) * k - sin(a) * j, p[1] - sin(a) * k + cos(a) * j, cols[Math.min(cols.length - 1, Math.floor(k / L * cols.length))]); } } // what a thrust leaves behind its point p
  function sweep(B, c, p, back, w, cols) { K.slash(c, K.dst(c, p), K.ang(c, p) - back, K.ang(c, p) + 0.06, w * u, cols); }
  var WHITE = ['#ffffff', '#e8eef6', '#b4c0d4', '#7c88a4'], COLD = ['#ffffff', '#d4fff8', '#7fe0dc', '#3a8a9a'], BLOOD = ['#ffffff', '#ffc4b0', '#f0503c', '#8a1c30'], GOLDEN = ['#ffffff', '#fff2b8', '#ffc94a', '#c07a2a'], BRUTAL = ['#ffffff', '#f4ead0', '#d8b48a', '#8a6248'];
  B0.folk = { lock: lock, hem: hem, cape: cape, robe: robe, body: body, leg: leg, arm: arm, face: face, at: at, haft: haft, blade: blade, streak: streak, sweep: sweep, WHITE: WHITE, COLD: COLD, BLOOD: BLOOD, GOLDEN: GOLDEN, BRUTAL: BRUTAL, THIGH: THIGH, SHIN: SHIN, FOOT: FOOT, UP: UP, FO: FO };
  K.draw.folk = function (x, P, W, H, anim, i, n) { P.make(W, H, anim, i, n, P); };

  // ---- bones ----
  var LONG = '-3.4 -0.6, -2.8 -3.4, 0 -2.6, 3 -3.2, 3.4 -0.4, 1.9 3.4, 1.7 17, 3.2 20.4, 2.8 23.6, 0 22.6, -3 23.4, -3.4 20, -1.9 17, -1.8 3.4';
  function limb(p, q, M) { form(bone(p, q, 22), LONG, M, { own: true, up: 1 }); }
  function boneLeg(B, far, M, o) {
    o = o || {}; var hp = B.T((far ? 3.4 : -2.4) * u, 1 * u), ft = B0.foot(B, far, o.base === undefined ? 1 : o.base, o.stride || 26, o.lift || 8, o.wide === undefined ? 6 : o.wide), an = [ft[0] - u, ft[1] - (3 + ft[2] * 2) * u], kn = K.ik(hp, an, (o.len || 22) * u, (o.len || 22) * u, -1);
    limb(hp, kn, M); limb(kn, [an[0], an[1] - 1.6 * u], M); form(K.frame(an[0], an[1], ft[2] * 0.4), '-4.4 -1.6, -1 -3.4, 4 -2, 11 1, 11.6 3!, -4.8 3!', M, { own: true }); return { kn: kn, an: an };
  }
  function boneArm(B, far, h, M, bend) { if (!far) K.Z(1); var s = B.sh(far), el = K.ik(s, h, 16 * u, 15 * u, bend || 1); limb(s, el, M); limb(el, h, M); form(K.frame(h[0], h[1], K.ang(el, h) - 1.57), '-2.8 -3.4, 2.8 -3.4, 3.8 0.6, 2.6 4, -2.6 4, -3.8 0.6', M, { own: true }); if (!far) K.Z(0); return el; }
  // the cage: dark inside, a rope of vertebrae, four ribs a side with gaps you can see through to it, a collarbone, the hips
  function cage(B, M, D) {
    var T = B.T, k; form(T, '-7.4 -30, 8 -30, 11 -22, 9 -13, 2 -10, -6 -13, -9 -21', D, { k: 0.3, own: true });
    form(T, '-3.6 -34, 1.6 -34, 0.6 -20, 1.4 -6, 2.4 0, -3 0, -3.4 -8, -4.4 -20', M, { own: true, tex: 5, up: 1 });
    for (k = 0; k < 4; k++) { var y = -29 + k * 4.8, w = [10, 12, 11.4, 8.4][k]; form(T, '-3.6 ' + (y - 1.2) + ', 3 ' + (y + 0.6) + ', ' + w + ' ' + (y - 0.4) + ', ' + (w + 0.6) + ' ' + (y + 2) + ', 4 ' + (y + 3.4) + ', -4 ' + (y + 1.8), M, { own: true }); form(T, '-4 ' + (y - 0.8) + ', -9 ' + (y + 1) + ', -9.4 ' + (y + 3) + ', -4 ' + (y + 1.8), M, { own: true }); }
    form(T, '-8 -32.6, -1 -34, 8 -32.4, 7.6 -29.8, 0 -31, -7.6 -30', M, { own: true });
    form(T, '-7 -3.4, -2 -5, 4 -4.6, 8 -2.6, 6.4 2.6, 2.6 1.4, 0.6 4.4, -2 1.6, -6 3', M, { own: true });
  }
  // a skull: brow over a socket with a light in it, the hole of the nose, teeth; the jaw is a bone of its own
  function skull(B, N, M, D, ec) {
    var op = B.op; form(N, '-2 -7, 6.6 -6, 8.8 ' + (-2 + op * 3) + ', 7 ' + (1.6 + op * 3.6) + ', 1 ' + (1.4 + op * 2.4) + ', -3.4 -3', M, { own: true });
    form(N, '-9.6 -9.4, -10.4 -16, -7 -22.6, 0.6 -25, 7.6 -22.4, 10.4 -16.4, 9.6 -12, 11 -7.6, 7.6 -4.6, 1 -4.8, -4.4 -6', M, { own: true, k: 0.85 });
    form(N, '1.8 -15.4, 8.6 -15.4, 9 -10.6, 5 -8.6, 1.2 -10.6', D, { own: true, k: 0.2 }); form(N, '8.8 -9.6, 11 -7.4, 8.4 -7', D, { own: true, k: 0.2 });
    if (op > 0.3) form(N, '1 -5.4, 9 -5.4, 8.4 ' + (-2 + op * 2.6) + ', 2 ' + (-2 + op * 2), D, { own: true, k: 0.2 }); if (u > 0.7) groove(N, '2 -4.8, 9 -4.8', 2, 1);
    if (!K.blink()) { var e = N(5.6 * u, -12.6 * u), s = Math.max(1, Math.round(2 * u)); K.rc(0, e[0] - 0.5 * s, e[1] - 0.5 * s, s + 1, s, ec); if (u > 0.7) K.lit(e[0], e[1], '#ffffff'); }
  }
  var DEAD = {};

  // the drowned legionary: weed for hair, coral grown through its shoulder, a scallop shell for a shield and a sabre that
  // the sea has eaten thin
  DEAD.drowned = function (W, H, anim, i, n) {
    var B = body(W, H, anim, i, n, { lean: 0.16, dive: 0.4, rear: -0.26 }), T = B.T, k, BN = fin('#d9d3b2', K.SKIN), BD = fin('#9a9880', K.SKIN), DK = ramp('#262436'), SW = ramp('#3f8f58'), SD = ramp('#2a6450'), SH = fin('#f4d8b8', K.SKIN), SB = fin('#d8745e', K.SKIN), CO = fin('#ee5f7c', K.SKIN), RU = fin('#a89a88', K.METAL), GD = fin('#c89a44', K.METAL), WD = ramp('#5a3c34');
    var h = B.at(B.key([13, -30 + B.late * 0.6], [-13, -84], [37, -34])), wa = B.val(-0.5, -2.7, 0.62) + B.late * 0.03 - B.hurt * 0.4, g = B.at(B.key([23, -52 + B.late * 0.5], [21, -56], [14, -48])); if (B.hurt) g = B.at([18, -60]);
    function sabre() { blade(h, wa, 40, 3, RU, GD, WD, '-2.4 -3!, 2.4 -3!, 3.4 -14, 3 -26, -0.6 -36, -6 -41!, -3 -32, -1.4 -22, -3 -17!, -1.6 -12'); }
    boneLeg(B, true, BD, { wide: 8 }); if (B.up > 0.4) sabre(); boneArm(B, true, g, BD);
    [[-6, 0.4, 20, -4], [-1, 0.1, 24, -3], [4, -0.1, 20, -2]].forEach(function (q, j) { tongue(T, q[0], 0, q[1] - B.lean - B.sway * 0.03 + wave(B, j, 0.06), q[2], 6, q[3] + wave(B, j + 1, 2), j % 2 ? SW : SD); }); // a skirt of weed
    cage(B, BN, DK); [[-2, -30, 0.1, 22], [4, -29, -0.15, 15]].forEach(function (q, j) { tongue(T, q[0], q[1], q[2] - B.lean + wave(B, j + 2, 0.08), q[3], 4.6, wave(B, j + 1, 2.4), j ? SD : SW); });
    boneLeg(B, false, BN, { wide: 8 });
    var N = sub(T, 2 * u, -34 * u, B.val(0.02, -0.3, 0.16) - B.lean * 0.6 + B.late * 0.03 - B.hurt * 0.5); [[-6, -16, 1.0, 22, 7, -5], [-3, -21, 1.35, 24, 7, -6]].forEach(function (q, j) { tongue(N, q[0], q[1], q[2] - N.a - B.sway * 0.05 + wave(B, j + 1, 0.08), q[3], q[4], q[5] + wave(B, j, 3), SD); });
    skull(B, N, BN, DK, '#6ff0e0'); [[-1, -23, 0.55, 17], [-6, -21, 0.8, 21], [3, -23.4, 0.15, 11]].forEach(function (q, j) { tongue(N, q[0], q[1], q[2] - N.a + wave(B, j, 0.06), q[3], 6, -3 + wave(B, j + 1, 2), SW); });
    var F = K.frame(g[0], g[1], B.hurt * -0.5 + B.up * -0.2 + 0.08), z = ['-4 12!, -9 4', '-13 -4']; for (k = 0; k < 6; k++) { var fa = -2.66 + k * 0.42; z.push((cos(fa) * 15).toFixed(1) + ' ' + (-3 + sin(fa) * 15).toFixed(1), (cos(fa + 0.21) * 12.6).toFixed(1) + ' ' + (-3 + sin(fa + 0.21) * 12.6).toFixed(1) + '!'); } z.push('13 -4', '9 4, 4 12!'); form(F, z.join(', '), SH, { own: true, k: 0.5 });
    for (k = 0; k < 6; k++) { fa = -2.84 + k * 0.42; patch(F, '0 13, ' + (cos(fa) * 17).toFixed(1) + ' ' + (-3 + sin(fa) * 17).toFixed(1) + ', ' + (cos(fa + 0.2) * 17).toFixed(1) + ' ' + (-3 + sin(fa + 0.2) * 17).toFixed(1), { M: SB }); } form(F, '-6 9!, 6 9!, 7 15!, -7 15!', SH, { own: true, bev: 1.2 }); // the scallop
    if (B.up <= 0.4) sabre(); boneArm(B, false, h, BN);
    var Q = sub(T, -4 * u, -32 * u, -0.3); [[[0, 2], [-3, -6], [-9, -12]], [[-3, -5], [2, -12], [0, -19]], [[-1, 1], [5, -5], [6, -12]]].forEach(function (p) { form(Q, strip(p, 4.8, 2.6), CO, { own: true }); }); // coral
    if (B.over) sweep(B, B.sh(false), at(h, wa, 38), 2.4, 11, WHITE);
  };

  // the relic guard: still at its post. A crest of rotten horsehair, verdigris bronze, a shield as tall as its ribs with the
  // sun of a dead empire on it, the spear planted upright until it stabs over the rim
  DEAD.relic = function (W, H, anim, i, n) {
    var B = body(W, H, anim, i, n, { lean: 0.02, dive: 0.3, rear: -0.14 }), T = B.T, k, BN = fin('#e4d9b4', K.SKIN), BD = fin('#a2987e', K.SKIN), DK = ramp('#2a2030'), VG = fin('#5fae94', K.METAL), VD = fin('#3c7468', K.METAL), GD = fin('#d6a544', K.METAL), CR = K.coat(ramp('#c8503a'), 1), CP = ramp('#6a4a6c'), WD = ramp('#6a4a38'), IR = fin('#b8c2d0', K.METAL);
    var h = B.at(B.key([6, -42 + B.late * 0.4], [-12, -70], [32, -66])), wa = B.val(-1.2, -0.1, 0.06) - B.hurt * 0.3, g = B.at(B.key([17, -44 + B.late * 0.4], [22, -46], [12, -44])), r = '-0.6 ';
    function spear() { var F = haft(h, wa, 38, 42, 1.4, WD); form(F, '-3.6 -44!, 0 -46, 3.6 -44!, 4 -50, 0 -62!, -4 -50', IR, { own: true, bev: 1.2 }); form(F, '-2.4 -39!, 2.4 -39!, 2.4 -44!, -2.4 -44!', GD, { own: true }); }
    form(T, '-4 -32, -9 -30, -13 -14, ' + (-16 + B.sway) + ' 4, ' + (-19 + B.sway * 1.4) + ' 20!, ' + (-13 + B.sway) + ' 14, ' + (-9 + B.sway) + ' 24!, -4 10, 0 -10', CP, { own: true, k: 0.5 }); // what is left of a cape
    boneLeg(B, true, BD, { wide: 5 }); boneArm(B, true, g, BD); if (B.up > 0.4) spear(); cage(B, BN, DK);
    form(T, '-8 -4, 9 -4, 9.6 0, -8.6 0', GD, { own: true }); for (k = 0; k < 4; k++) form(sub(T, (-6 + k * 4) * u, 0, -B.lean + (1.5 - k) * 0.06 - B.sway * 0.01), '-2.2 -0.6, 2.2 -0.6, 2 11, 0 13, -2 11', k % 2 ? VD : VG, { own: true }); // a belt of plates
    boneLeg(B, false, BN, { wide: 5 });
    var N = sub(T, 2 * u, -34 * u, B.val(0, -0.12, -0.2) - B.lean * 0.7 + B.late * 0.02 - B.hurt * 0.4); form(N, '-2 -24, -9 -27, -15 -23, -17 -14, ' + (-19 + B.sway * 0.6) + ' -3!, -12 -7, -10 -14, -4 -19', CR, { own: true, tex: 1 }); form(N, '-7 -27, 0 -35, 9 -33, 12 -25, 5 -27, -2 -22', CR, { own: true, tex: 1 }); // the crest, half of it gone
    skull(B, N, BN, DK, '#ffcf5a'); form(N, '-11 -6, -11.6 -16, -7 -24, 1 -26.6, 8.4 -23.4, 11 -17, 9 -15.4, 1.4 -16, 0.6 -10, 2 -3, -3 -2, -5 -6', VG, { own: true }); form(N, '7.6 -17, 11 -17, 11.6 -8, 9.4 -7', VG, { own: true }); fold(N, '-10 -14, -2 -19, 10 -18', 1.6, 3); // helmet and nose guard
    var F = K.frame(g[0], g[1], B.hurt * -0.35 - B.up * 0.1), z = '-9 -20!, 0 -23, 9 -20!, 11 0, 9 19!, 0 23, -9 19!, -11 0'; form(F, z, VD, { own: true, k: 0.5 }); form(F, sc(z, 0.78, 0.84), VG, { own: true, bev: 1.4 }); form(F, '0 -7!, 1.8 -2.4, 7 0!, 1.8 2.4, 0 7!, -1.8 2.4, -7 0!, -1.8 -2.4', GD, { own: true }); if (u > 0.5) { groove(F, '0 -17, 0 -9', 2, 1.2); groove(F, '0 9, 0 17', 2, 1.2); }
    if (B.up <= 0.4) spear(); boneArm(B, false, h, BN); form(sub(T, -4 * u, -31 * u, -0.1), '-7 4, -7 -2, -1 -5.4, 5 -3, 6 4, 0 2.4', VG, { own: true });
    if (B.over) streak(at(h, wa, 58), wa, 54, 7, WHITE);
  };

  // the sand dervish: two sickle swords, a scarf that never settles, sand running out between its ribs; it crouches wide and
  // spins both blades through
  DEAD.dervish = function (W, H, anim, i, n) {
    var B = body(W, H, anim, i, n, { leg: 37, lean: 0.3, dive: 0.3, rear: -0.5, x: 0.43 }), T = B.T, k, BN = fin('#ecd49a', K.SKIN), BD = fin('#b08e60', K.SKIN), DK = ramp('#3a2430'), SC = ramp('#d8503e'), SD = ramp('#97303a'), IR = fin('#d0d6e0', K.METAL), GD = fin('#dba23a', K.METAL), WD = ramp('#5a3a34'), o = { wide: 12, len: 21, stride: 30 };
    var h = B.at(B.key([-17, -46 + B.late], [-20, -78], [38, -30])), wa = B.val(-2.2, -2.7, 0.35) - B.hurt * 0.4 + B.late * 0.04, g = B.at(B.key([29, -38 + B.late * 0.6], [10, -84], [34, -58])), wb = B.val(-0.75, -1.9, -0.5) + B.hurt * 0.3, S = '-2 -3!, 2 -3!, 2.8 -10, 6.4 -19, 5.4 -30, -1 -37, -9 -39!, -3 -33, 0.4 -27, 1 -19, -1.8 -11';
    boneLeg(B, true, BD, o); blade(g, wb, 38, 3, IR, GD, WD, S); boneArm(B, true, g, BD);
    [[-5, 0.5, 21, -5], [1, 0.2, 18, -3]].forEach(function (q, j) { tongue(T, q[0], 0, q[1] - B.lean - B.sway * 0.05, q[2], 8, q[3] + wave(B, j, 2.4), j ? SC : SD); });
    cage(B, BN, DK); form(T, '-8 -5, 0 -3, 9 -5, 9 0, 0 2.6, -8 0', SC, { own: true }); for (k = 0; k < 7; k++) { var f = (B.f * 2 + k / 7) % 1, p = T((-4 + (k * 5) % 11) * u, -14 * u); K.lit(p[0] - f * 4 * u, p[1] + f * (B.gy - p[1]), k % 2 ? '#ffe2a0' : '#d8a860'); } // sand
    boneLeg(B, false, BN, o);
    var N = sub(T, 4 * u, -33.4 * u, B.val(-0.24, 0.16, -0.2) + B.late * 0.03 - B.hurt * 0.4); [[-8, -14, 1.55, 34, 9, 6, SD], [-8, -11, 1.25, 28, 8, -4, SC]].forEach(function (q, j) { tongue(N, q[0], q[1], q[2] - N.a * 0.6 + wave(B, j * 1.2, 0.12) - B.hit * 0.3, q[3], q[4], q[5] + wave(B, j + 1, 5), q[6]); }); // its scarf in the wind
    skull(B, N, BN, DK, '#ff9a3c'); form(N, '-11 -9, -11.6 -17, -7 -24.4, 1 -26.6, 8.6 -23.6, 11.6 -16, 6 -17, 0 -15, -6 -8', SC, { own: true }); groove(N, '-10 -13, 0 -20, 9 -19', 2.2, 1.6); groove(N, '-8 -21, 2 -24', 1.8, 1.4); form(N, '-6 -4, 2 -1.4, 8 -2.4, 7 4, -1 6, -9 2', SD, { own: true, k: 0.6 });
    blade(h, wa, 38, 3, IR, GD, WD, S); boneArm(B, false, h, BN);
    if (B.over) { sweep(B, B.sh(false), at(h, wa, 34), 2.7, 9, GOLDEN); sweep(B, B.sh(true), at(g, wb, 32), 1.5, 7, GOLDEN); }
  };

  // the rootbound archer: a sapling has grown up through a skeleton and does the standing for it. Branches for antlers, leaves
  // on its shoulders, a bow that is still alive
  DEAD.rooted = function (W, H, anim, i, n) {
    var B = body(W, H, anim, i, n, { lean: 0.12, dive: -0.02, rear: -0.1 }), T = B.T, k, BN = fin('#cdd0a4', K.SKIN), BD = fin('#8c9474', K.SKIN), DK = ramp('#242a28'), BK = K.coat(fin('#7a5436', K.SKIN), 6), BB = K.coat(fin('#553a2e', K.SKIN), 6), LF = [ramp('#63b04a'), ramp('#3f8a42'), ramp('#94c94e')], GL = '#d2ff7a';
    var g = B.at(B.hurt ? [24, -52] : B.key([25, -56 + B.late * 0.5], [31, -66], [31, -66])), h = B.at(B.hurt ? [10, -60] : B.key([17, -52 + B.late * 0.5], [-1, -67], [-6, -68])), ba = B.val(0.12, -0.02, -0.02) - B.hurt * 0.4;
    function leafy(F, x, y, a, l, j) { var w = l * 0.32; form(sub(F, x * u, y * u, a), '0 1, ' + w + ' ' + -l * 0.36 + ', 0 ' + -l + '!, ' + -w + ' ' + -l * 0.36, LF[j % 3], { own: true, k: 0.6 }); }
    function bow() { var F = K.frame(g[0], g[1], ba), p = [[-9, -31], [-2, -20], [2.6, -8], [2.4, 6], [-2, 19], [-9, 29]], s = B.up && !B.hit ? h : F(-7 * u, 0); K.line(0, F(-8 * u, -29 * u), s, GL); K.line(0, s, F(-8 * u, 27 * u), GL); form(F, strip(p, 3.4, 3), BK, { own: true, up: 1 }); leafy(F, -8, -29, -0.6, 9, 0); leafy(F, -1, -20, 0.9, 7, 2); leafy(F, -7, 27, 2.7, 8, 1);
      if (B.up > 0.2) { var e = F(9 * u, 0); K.line(0, s, e, '#e8dcb0'); form(K.frame(e[0], e[1], ba + 1.57), '-2.6 0!, 2.6 0!, 0 -7!', glow('#c8ff6a'), { own: true }); } }
    form(T, '-3 -30, -10 -29, -15 -16, ' + (-17 + B.sway) + ' 2, ' + (-21 + B.sway * 1.3) + ' 13!, ' + (-14 + B.sway) + ' 10, ' + (-12 + B.sway) + ' 19!, -6 6, -1 -10', K.coat(ramp('#4c7d3c'), 1), { own: true, k: 0.5 }); // a mantle of moss
    boneLeg(B, true, BD, { wide: 6 }); boneArm(B, true, g, BD, -1); cage(B, BN, DK);
    form(T, '1 6, -3 -3, 3 -10, -2 -18, 4 -26, 1 -35, 5 -36, 8 -26, 3 -18, 7 -9, 4 -2, 7 6', BK, { own: true, up: 1 }); // the trunk within
    var L = boneLeg(B, false, BN, { wide: 6 }), R = bone(B.hip, L.kn, 22); form(R, '-5 -3, 2 -4, 5 4, 1 10, 4 17, 1 23, -3 18, 0 11, -5 5', BK, { own: true, up: 1 }); form(bone(L.kn, L.an, 22), '1 -2, 4 5, -1 11, 3 18, 6 22!, -5 22!, -4 12, 0 5', BK, { own: true, up: 1 });
    var N = sub(T, 3 * u, -34 * u, B.val(0, 0.04, 0.06) - B.lean * 0.6 + B.late * 0.03 - B.hurt * 0.5);
    [[[-3, -21], [-7, -30], [-14, -35]], [[-7, -30], [-7, -39]], [[1, -22], [4, -32], [1, -42]], [[4, -32], [11, -37]]].forEach(function (p, j) { form(N, strip(p, j % 2 ? 2.6 : 4.4, j % 2 ? 1.6 : 2.2), j < 2 ? BB : BK, { own: true, up: 1 }); }); [[-14, -34, -0.9], [-7, -38, -0.1], [1, -41, -0.3], [10, -36, 0.9], [-11, -32, -2]].forEach(function (q, j) { leafy(N, q[0], q[1], q[2] + wave(B, j, 0.06), 8, j); });
    skull(B, N, BN, DK, '#c8ff6a'); form(N, '-10 -9, -11 -17, -7 -24, -1 -25, 0 -20, -5 -15, -6 -8', K.coat(ramp('#4c7d3c'), 1), { own: true, k: 0.6 });
    bow(); boneArm(B, false, h, BN); for (k = 0; k < 4; k++) leafy(T, -8 + k * 3.6, -30 + (k % 2) * 2, -1.9 + k * 0.5 + B.late * 0.04, 9, k + 1);
    if (B.over) streak(at(g, ba, 50), ba, 46, 5, ['#ffffff', '#ecffb0', '#a8e04a', '#4f8a3a']);
  };

  // the drowned villager: swollen with water, one arm out for you, the other hanging; the head has given up holding itself
  DEAD.bloated = function (W, H, anim, i, n) {
    var B = body(W, H, anim, i, n, { leg: 40, lean: 0.22, dive: 0.36, rear: -0.3, x: 0.43 }), T = B.T, k, SK = fin('#93b07c', K.SKIN), SD = fin('#64805f', K.SKIN), BE = fin('#b9c79a', K.SKIN), SH = ramp('#6d8296'), SB = ramp('#465668'), PT = ramp('#5a4450'), PB = ramp('#3c2e3c'), HR = ramp('#2c3a3a'), WO = ramp('#a83248'), DK = ramp('#2c1826'), BN = fin('#e6dfc0', K.SKIN), CL = fin('#d8d6a8', K.GLOSS);
    var h = B.at(B.key([13 + (B.walk ? sin(B.t) * 3 : 0), -19 + B.late], [14, -76], [45, -44])), g = B.at(B.key([37 + B.late * 0.6, -55 + (B.walk ? sin(B.t * 2) * 2 : B.br)], [26, -84], [48, -56])), sl = '-5.4 -3, -2.6 -8, 3.4 -9, 7 -4, 7.4 8, 8 20, 5 16, 3 24!, 0 17, -4 23!, -5 14, -6.2 6'; if (B.hurt) { h = B.at([6, -34]); g = B.at([24, -66]); }
    function limbs(far, p) { var M = far ? SD : SK; if (!far) K.Z(1); var L = B0.armOf(B, B.sh(far), p, { m: M, len: [16, 16], root: far ? 0 : -2, muscle: 0, upper: sc(UP, 0.92, 1), fore: FO }); form(L.U, sl, far ? SB : SH, { own: true, up: 1 }); p.u = u * 0.62; B0.hand(p, L.F.a + B.val(0.2, -0.3, 0.1), M, B.val(0.45, 0, 0.6), CL, 1.15); if (!far) K.Z(0); }
    var lo = { m: PT, mb: PB, bt: SK, bb: SD, wide: 7, stride: 18, lift: 4, shin: '-5 -4, 0 -5, 5.4 -3, 6 6, 7 12!, 3 10, 1 15!, -3 11, -7 14!, -6 6' };
    function shinOf(far) { var L = leg(B, far, lo); form(bone(L.kn, L.an, 21), '-4 9, 4.4 9, 4 20, -3.8 20', far ? SD : SK, { own: true, up: 1 }); return L; }
    shinOf(true); limbs(true, g);
    form(T, '-9 4, -12 -8, -13 -20, -11 -31, -3 -36, 6 -34, 12 -27, 13 -18, 17 -8, 15 2, 5 7, -4 7', SH, { k: 0.85, own: true }); patch(T, '5 -20, 20 -22, 22 10, 6 12, 2 2, 8 -4, 3 -12', { M: BE }); fold(T, '2 -14, 10 -17, 16 -12', -2.4, 4); groove(T, '12 -5, 14 -3', 3, 1.6); fold(T, '3 4, 11 3, 16 -3', -2, 4); // the belly
    form(T, '-9 -21, -4 -23, -1 -17, -3 -10, -9 -11', WO, { own: true, k: 0.2 }); for (k = 0; k < 3; k++) form(T, '-9 ' + (-20 + k * 3.6) + ', -2 ' + (-19.6 + k * 3.6) + ', -2 ' + (-17.8 + k * 3.6) + ', -9 ' + (-18 + k * 3.6), BN, { own: true }); // ribs through a hole in its side
    var L = shinOf(false); form(bone(L.kn, L.an, 21), '-5.4 15, 5.4 15, 5.4 18.4, -5.2 18.4', fin('#8a8f9c', K.METAL), { own: true });
    var N = sub(T, 7 * u, -32 * u, B.val(0.34, -0.5, 0) - B.lean * 0.4 + B.late * 0.07 - B.hurt * 0.6 + (B.walk ? sin(B.t * 2 - 0.6) * 0.06 : 0)); K.Z(1);
    if (B.op > 0.3) form(N, '0 -5, 9 -5, 8 ' + (1 + B.op * 4) + ', 2 ' + (2 + B.op * 3), DK, { own: true, k: 0.2 }); form(N, '-3 -5, 2 ' + (-1 + B.op * 3) + ', 9 ' + (-2.4 + B.op * 4) + ', 9 ' + (1.6 + B.op * 4) + ', 3 ' + (3.4 + B.op * 4) + ', -5 0', SK, { own: true });
    form(N, '-9 -7, -10 -15, -6 -21.6, 1 -23.6, 7.6 -21, 10 -15.4, 9.4 -11.6, 11.6 -7.4, 9 -4.6, 0 -4.4, -5 -4', SK, { own: true, k: 0.85 }); form(N, '3 -14.6, 8.4 -14.4, 8.6 -9.8, 3.4 -9.6', DK, { own: true, k: 0.2 }); eye(N, u, 4.6, -12.8, 3, 2.4, '#ffe04a', '#ffffff'); if (u > 0.5) B0.teeth(N, u, 3, -4, 8.4, -4.2, 3, 1.8, '#e6dfc0');
    form(N, '-10 -8, -11 -17, -7 -24.6, 2 -26, 9 -22.6, 10 -17, 5 -20, 0 -17, -3 -20, -4 -12, -6 -14, -7 0!, -9 -4, -11 4!', HR, { own: true }); K.Z(0);
    limbs(false, h); for (k = 0; k < 4; k++) { var f = (B.f + k / 4) % 1, p = (k % 2 ? h : g); K.lit(p[0] + (k - 1) * u, p[1] + 4 * u + f * f * (B.gy - p[1]), '#a8dce8'); } // still dripping
    if (B.over) { sweep(B, B.sh(true), at(g, 0.2, 9), 1.5, 5, ['#ffffff', '#dff0b8', '#93b07c']); sweep(B, B.sh(false), at(h, 0.4, 9), 1.5, 5, ['#ffffff', '#dff0b8', '#93b07c']); }
  };

  // the mummied king: a gold mask on a body of rags, striped headcloth, the crook grown to a staff in one hand and the flail
  // across its breast. Its wrappings have come loose and go where it points
  DEAD.pharaoh = function (W, H, anim, i, n) {
    var B = body(W, H, anim, i, n, { lean: -0.02, dive: 0.2, rear: -0.1, x: 0.44 }), T = B.T, k, LN = fin('#e6d2a6', K.SKIN), LD = fin('#a88c6a', K.SKIN), LZ = fin('#3767cc', K.SKIN), GD = fin('#f0b83a', K.METAL), GB = fin('#a8742c', K.METAL), DK = ramp('#2a1c30'), GL = '#6ff4e0', TQ = fin('#3fc0ae', K.SKIN);
    var h = B.at(B.key([21, -52 + B.late * 0.4], [4, -84], [36, -62])), g = B.at(B.key([10, -59 + B.late * 0.4], [22, -72], [12, -54])), wa = B.val(-1.5, -2.0, -0.12) - B.hurt * 0.3, wb = B.val(-2.2, -1.2, -2.1) + B.hurt * 0.4, po = B0.pole(B, h, wa, 22); h = po[0]; wa = po[1];
    function bands(F, m, x0, x1, y0, y1) { for (var j = 0; j < m; j++) { var y = y0 + (y1 - y0) * (j + 0.2) / m, z = (y1 - y0) / m * 0.42, d = j % 2 ? 2.4 : -1.6; patch(F, x0 + ' ' + y + ', ' + x1 + ' ' + (y + d) + ', ' + x1 + ' ' + (y + d + z) + ', ' + x0 + ' ' + (y + z), { M: LD }); } }
    function band(F, x, y, a, l, c, j) { tongue(F, x, y, a + wave(B, j * 1.3, 0.12), l, 5, c + wave(B, j, 5), j % 2 ? LD : LN); }
    var lo = { m: LN, mb: LD, bt: LN, bb: LD, wide: 5, stride: 22, lift: 5, foot: '-4.4 -5, 3 -5.4, 7 -1.6, 12 1, 13 5!, -5 5!, -5.6 0', thigh: '-5.4 -4, 0 -6.4, 5.8 -4, 6 4, 4.6 12, 4.2 22, -4.2 22, -5 12, -6 3', shin: '-4 -4, 0 -5, 4.6 -3, 4.4 5, 3.4 20, -3.4 20, -5 8' };
    band(T, -6, -24, 0.95 - B.sway * 0.05, 34, -6, 0); band(T, -6, -8, 0.55 - B.sway * 0.05, 32, -5, 1); var L = leg(B, true, lo);
    var F = haft(g, wb, 9, 15, 1.5, GD); [[-1.6, 0], [0.4, 0.24], [2.4, 0.48]].forEach(function (q, j) { var p = F(q[0] * u, -15 * u); tongue(K.frame(p[0], p[1], 0), 0, 0, q[1] - 0.1 - B.sway * 0.03 + wave(B, j, 0.06), 15, 3.2, wave(B, j, 1.6), j % 2 ? LZ : GD); }); arm(B, true, g, { m: LD, hand: LD, a: wb }); // the flail
    form(T, '-7 3, -7 -8, -7 -18, -10 -27, -6 -33, 0 -35, 7 -33, 10 -27, 8 -18, 7 -7, 7 3, 0 5', LN, { own: true, k: 0.8 }); bands(T, 5, -13, 13, -26, 1);
    L = leg(B, false, lo); var Q = bone(B.T(-3 * u, u), L.kn, 22); bands(Q, 3, -8, 8, 3, 21); bands(bone(L.kn, L.an, 21), 3, -7, 7, 1, 19);
    var AP = sub(T, 1 * u, 0, -B.lean - B.sway * 0.012); form(AP, '-9 -4, 9 -4, 11 4, 6 13!, 1 8, -7 15!, -11 5', fin('#f4e6c4', K.SKIN), { own: true, k: 0.6 }); groove(AP, '-6 0, -7 10', 2, 1.6); form(AP, '1 -3, 8 -3, 8 16, 5 20!, 2 16', LZ, { own: true }); form(AP, '3.4 -3, 6 -3, 6 16, 4 16', GD, { own: true }); form(T, '-8.6 -6, 9 -6, 9 -1.6, -8.6 -1.6', GD, { own: true }); // kilt, apron, belt
    var N = sub(T, 1 * u, -34 * u, B.val(0, -0.16, 0.12) - B.lean + B.late * 0.02 - B.hurt * 0.4), st = [];
    form(N, '-4 -24, -12 -18, -15 -6, -15 4, -11 12!, -5 11!, -2 0, 2 -10', LZ, { own: true, k: 0.7 }); for (k = 0; k < 5; k++) patch(N, '-20 ' + (-15 + k * 5.6) + ', 4 ' + (-17 + k * 5.6) + ', 4 ' + (-14.4 + k * 5.6) + ', -20 ' + (-12.4 + k * 5.6), { M: GD }); // the headcloth falls behind
    form(N, '-6 -6, -7 -16, -2 -21, 4 -21.6, 8.6 -19, 9.4 -14.6, 9 -12, 12.2 -7.8, 9.6 -6, 9.8 -2.6, 6 1.6, 0 1, -4 -2', GD, { own: true, k: 0.85 }); form(N, '2.6 -15, 11 -14.6, 9.6 -9.6, 4 -9.8, -2 -11!', DK, { own: true, k: 0.2 }); eye(N, u, 4.6, -13.4, 4, 2.6, GL, '#ffffff'); if (u > 0.5) groove(N, '10 -4.4, 5 -4', 2, 1.4); // the mask, its eyes lined in black
    form(N, '4.6 1, 8 0, 9 8, 7.6 13!, 5 8', LZ, { own: true });
    form(N, '9 -16, 10 -21, 5 -27, -3 -28.6, -10 -25, -13 -17, -9 -10, -5 -2, -5 8!, 1 8!, 1 -4, -1 -12, 3 -16.6', LZ, { own: true, k: 0.75 }); for (k = 0; k < 3; k++) patch(N, '-9 ' + (-9 + k * 6) + ', 4 ' + (-9 + k * 6) + ', 4 ' + (-6 + k * 6) + ', -9 ' + (-6 + k * 6), { M: GD }); for (k = 0; k < 3; k++) patch(N, (-15 + k * 7) + ' ' + (-14 - k * 2) + ', ' + (-8 + k * 5.4) + ' -31, ' + (-5 + k * 5.4) + ' -31, ' + (-11.4 + k * 7) + ' ' + (-14 - k * 2), { M: GD });
    form(N, '-1 -16.4, 5 -20, 11 -18.6, 11 -15.4, 5 -16.4, 0 -13', GD, { own: true }); form(N, '9 -18, 13 -23, 11.4 -28, 15 -29, 17 -22, 12 -16', GD, { own: true }); // brow band and cobra
    K.Z(1); var F2 = haft(h, wa, 46, 30, 1.7, GB); form(F2, strip([[0, -28], [-0.6, -36], [3, -43], [10, -43], [12, -36]], 4, 3), GD, { own: true }); for (k = 0; k < 6; k++) if (k !== 3) form(F2, '-2 ' + (40 - k * 13) + '!, 2 ' + (40 - k * 13) + '!, 2 ' + (35 - k * 13) + '!, -2 ' + (35 - k * 13) + '!', k % 2 ? GD : LZ, { own: true }); K.Z(0); // the crook
    var A1 = arm(B, false, h, { m: LN, hand: LN, a: wa }); bands(A1.F, 3, -7, 7, 0, 19); bands(A1.U, 3, -8, 9, 2, 22);
    K.Z(1); form(T, '-10 -27, -4 -23, 4 -23, 10 -27, 11 -31, 6 -35, -4 -35, -10 -31', GD, { own: true, k: 0.6 }); patch(T, '-11 -29, 0 -26, 12 -29, 12 -27, 0 -23.6, -11 -27', { M: TQ }); patch(T, '-9 -33, 0 -31, 10 -33, 11 -31.4, 0 -28.8, -10 -31.4', { M: LZ }); K.Z(0); // the broad collar lies over the shoulder
    if (B.hit > 0.3) for (k = 0; k < 3; k++) tongue(K.frame(h[0], h[1], 0), 2, -2 + k * 3, -1.75 + k * 0.2, 40 - k * 7, 5, (k - 1) * 6, k === 1 ? LN : LD); else band(A1.F, 0, 17, 0.4 - A1.F.a, 22, -5, 3); // the wrappings strike
    if (B.up > 0.5) for (k = 0; k < 6; k++) { var a = k * 1.05 + B.i, q = at(h, wa, 38); K.lit(q[0] + cos(a) * 11 * u, q[1] + sin(a) * 11 * u, k % 2 ? GL : '#ffffff'); }
  };

  // ---- the armoured dead ----
  // the death knight: black plate with nobody left in it but the cold. A sword as long as it is tall drags behind until it
  // comes over in one arc
  DEAD.reaver = function (W, H, anim, i, n) {
    var B = body(W, H, anim, i, n, { leg: 41, lean: 0.16, dive: 0.34, rear: -0.36, x: 0.47 }), T = B.T, k, PL = fin('#565e84', K.METAL), PD = fin('#343a56', K.METAL), ED = fin('#c8a878', K.METAL), CP = ramp('#a02444'), CD = ramp('#5c1836'), DK = ramp('#12121e'), HN = fin('#e4d8b8', K.GLOSS), SW = fin('#98a2c4', K.METAL), WD = ramp('#4a2c38'), GL = '#7feaff';
    var h = B.at(B.key([-16, -36 + B.late * 0.5], [-11, -87], [35, -31])), wa = B.val(2.62, 3.75, 6.75) - B.hurt * 0.3, g = B.at(B.hurt ? [22, -56] : B.key([23, -38 + B.late * 0.7], [30, -66], [6, -36]));
    function sword() {
      var F = blade(h, wa, 58, 5, SW, ED, WD, '-3.6 -3!, 3.6 -3!, 5 -9!, 4.4 -20, 6.4 -24!, 5.4 -30, 5.6 -44, 0 -59!, -5.6 -44, -5.4 -30, -6.4 -24!, -4.4 -20, -5 -9!'); patch(F, '0 0, 8 0, 8 -46, 0 -60', { tone: 1 }); for (k = 0; k < 4; k++) { var p = F(0, (-13 - k * 9) * u); K.rc(0, p[0] - u, p[1] - u, Math.max(1, 2.2 * u), Math.max(2, 3.4 * u), k % 2 ? '#3a9ac8' : GL); }
      form(F, '-7 -5!, -5 -1.4!, 5 -1.4!, 7 -5!, 9 -7!, 3 -5, -3 -5, -9 -7!', ED, { own: true }); form(F, '-2.4 6!, 2.4 6!, 3 10, 0 12, -3 10', ED, { own: true });
    }
    cape(B, CP, { x0: -10, x1: 3, y: 34, m: 4, d: 11, w: 8, g: 3 }); if (B.up > 0.2 || !B.hit) sword();
    var lo = { m: PL, mb: PD, bt: PL, bb: PD, wide: 9, stride: 26, len: [21, 20], gap: 4, thigh: '-7.6 -5, 0 -8, 8 -5, 8.6 4, 7 13, 6 22, -5.6 22, -7 13, -8.6 4', shin: '-5.6 -4, 0 -5, 6 -3, 7 4, 5.4 20, -5 20, -7 8', foot: '-6 -6, 4 -6.4, 9 -2, 17 3!, 17 5!, -7 5!, -7 0' };
    function greave(far) { var L = leg(B, far, lo), F = bone(L.kn, L.an, 21); form(F, '-5 -5, 2 -8, 9 -3!, 6 4, -4 4', far ? PD : ED, { own: true, bev: 1.4 }); if (!far) { groove(F, '2 5, 1 18', 2, 2); patch(F, '-8 5, -2 5, -2 20, -8 20', { tone: 1 }); } }
    greave(true); arm(B, true, g, { m: PD, s: 0 }); g.u = u * 0.6; B0.hand(g, B.val(-0.7, -1.2, 0.2), PD, 0.2, HN, 1.1);
    form(T, '-9 4, -9 -8, -14 -20, -13 -31, -4 -37, 8 -36, 15 -28, 14 -18, 8 -8, 10 4, 0 7', PL, { own: true, k: 0.8 }); patch(T, '-16 -16, -8 -9, 9 -9, 12 -2, -14 -2', { M: PD }); fold(T, '2 -34, 6 -22, 1 -11', -2.4, 5); groove(T, '-12 -17, -4 -12, 4 -12, 13 -17', 2.4, 1.8); // breastplate over a narrow waist
    [[0, -27], [2.6, -22], [0, -17]].forEach(function (q, j) { form(T, (2 + q[0]) + ' ' + (q[1] - 3.4) + '!, ' + (5 + q[0]) + ' ' + q[1] + '!, ' + (2 + q[0]) + ' ' + (q[1] + 3.4) + '!, ' + (-1 + q[0]) + ' ' + q[1] + '!', glow(j % 2 ? '#a8f4ff' : '#4fc8f0'), { own: true, k: 0.3 }); }); // the cold shows through
    greave(false); [[-6, 0.24], [0, 0.02], [6, -0.2]].forEach(function (q, j) { form(sub(T, q[0] * u, 1 * u, q[1] - B.lean * 0.6 - B.sway * 0.012), '-5 -3, 5 -3, 5.6 7, 0 15!, -5.6 7', j === 1 ? PL : PD, { own: true, bev: 1.4 }); }); form(T, '-10 -4, 10 -4, 10 0.4, -10 0.4', ED, { own: true });
    var N = sub(T, 3 * u, -35 * u, B.val(0.02, -0.12, 0.14) - B.lean * 0.7 + B.late * 0.03 - B.hurt * 0.45);
    form(N, strip([[4, -20], [8, -30], [6, -40], [-1, -47]], 6, 1), fin('#a89c84', K.GLOSS), { own: true });
    form(N, '-9 -1, -11 -13, -8 -22, 0 -26, 8 -23, 12 -15, 12.6 -8!, 9 -1, 3 5!, -4 2', PL, { own: true, k: 0.8 }); patch(N, '-13 -2, -4 -2, -5 -26, -13 -20', { tone: 1 }); form(N, '1 -15.6!, 13 -14!, 12.6 -9.6!, 2 -10.4!', DK, { own: true, k: 0.2 }); form(N, '6 -9.6, 8.4 -9.4, 7.6 1, 5.4 1', DK, { own: true, k: 0.2 }); if (!K.blink()) { var e = N(5 * u, -13.6 * u); K.rc(0, e[0], e[1], Math.max(2, 5 * u), Math.max(1, 2.4 * u), GL); K.lit(e[0] + Math.max(1, 3 * u), e[1], '#ffffff'); }
    form(N, '-9 -19, 0 -23, 11 -18.4, 12 -15.4, 0 -18, -10 -15', ED, { own: true }); form(N, strip([[-3, -21], [-11, -28], [-15, -39], [-11, -50]], 7.4, 1), HN, { own: true }); Q4.ridges(N, [[-3, -21], [-11, -28], [-15, -39], [-11, -50]], 7.4, 1, 3, 1.6); // horned helm
    if (B.hit && !(B.up > 0.2)) sword(); arm(B, false, h, { m: PL, m2: PD, hand: PL, a: wa, s: 0.74 });
    K.Z(1); var Q = sub(T, -4 * u, -31 * u, B.val(0, -0.4, 0.3)); form(Q, '-10 9, -11 3, -4 0, 6 1, 9 6, 7 11, -2 12', PD, { own: true, bev: 1.6 }); form(Q, '-13 4, -13 -4, -7 -10, 2 -11, 9 -6, 10 2, 2 3, -6 6', PL, { own: true, k: 0.7 }); fold(Q, '-12 2, -4 -1, 9 0', -1.6, 3); shard(Q, -6, -8, -0.6, 12, HN, 0.3); K.Z(0);
    if (!B.up && !B.hit && !B.hurt) { var t = at(h, wa, 58); for (k = 0; k < 3; k++) K.lit(t[0] - (k * 3 + (B.i * 5 + k) % 4) * u, Math.min(B.gy - 1, t[1]) - ((B.i * 3 + k * 5) % 6) * u, k % 2 ? '#ffffff' : GL); } // the point scrapes sparks of frost
    if (B.over) { sweep(B, B.sh(false), at(h, wa, 55), 2.7, 15, COLD); K.dust(0, at(h, wa, 50)[0], B.gy - 1, 8, Math.max(1, u * 1.6), '#9adcf0'); }
  };

  // the ghost of the king's champion: from the waist down it is weather. Tilting helm with a burning plume, the royal blue on
  // its shield, and a lance it still rides at people with
  DEAD.champion = function (W, H, anim, i, n) {
    var B = body(W, H, anim, i, n, { leg: 47, float: 1, lean: 0.08, dive: 0.4, rear: -0.24, x: 0.4 }), T = B.T, k, PL = K.lined(fin('#b4d0e6', K.METAL), '#5a7ca8'), PD = fin('#6a8cb4', K.METAL), GD = fin('#e8c050', K.METAL), BL = ramp('#3a62d0'), WH = ramp('#e4f0f8'), DK = ramp('#141c34'), M1 = soft('#a8dcf0'), M2 = soft('#6aa4d4'), M3 = soft('#d8f6ff'), GL = '#8ffcff';
    var h = B.at(B.key([10, -52 + B.br * 1.6], [-15, -60], [26, -58])), wa = B.val(-0.95, -0.03, 0.02) - B.hurt * 0.3, g = B.T(B.val(20, 15, 13) * u, B.val(-9, -14, -18) * u);
    function lance() {
      var F = haft(h, wa, 20, 8, 2, fin('#8a5a4a', K.SKIN)); form(F, '-3.8 -9!, 3.8 -9!, 1.2 -66!, 0 -70!, -1.2 -66!', WH, { own: true, k: 0.6 }); for (k = 0; k < 4; k++) { var y = -14 - k * 12, w = 3.6 - k * 0.6; patch(F, -w - 1 + ' ' + y + ', ' + (w + 1) + ' ' + (y - 4) + ', ' + (w + 1) + ' ' + (y - 9) + ', ' + (-w - 1) + ' ' + (y - 5), { M: BL }); }
      form(F, '-8 -4!, 8 -4!, 4 -12, -4 -12', GD, { own: true, bev: 1.4 }); var p = F(0, -52 * u); tongue(K.frame(p[0], p[1], 0), 0, 0, 1.2 + wave(B, 1, 0.12) - B.hit * -0.3, 17, 8, 3 + wave(B, 2, 4), BL); // the pennant
    }
    [[-12, 2, 0.5, 42, 12, -9, M2], [-5, 5, 0.26, 44, 13, -7, M1], [4, 5, 0.1, 36, 11, -5, M2], [0, 2, 0.2, 28, 9, -5, M3]].forEach(function (q, j) { tongue(T, q[0], q[1], q[2] - B.lean - B.sway * 0.03 + wave(B, j, 0.08), q[3], q[4], q[5] + wave(B, j + 1, 4), q[6]); });
    arm(B, true, g, { m: PD, hand: PD, a: -1.2 }); if (B.up > 0.4) lance();
    form(T, '-10 7, -9 -6, -13 -19, -12 -30, -4 -36, 7 -35, 13 -28, 13 -18, 9 -6, 11 7, 5 3, 0 9!, -5 4', PL, { own: true, k: 0.8 }); patch(T, '-1 -38, 16 -36, 16 -8, 1 -6', { M: BL }); form(T, '4 -29!, 6.4 -24!, 12 -23!, 8 -19.4!, 9 -14!, 4 -17!, -1 -14!, 0 -19.4!, -4 -23!, 1.6 -24!', GD, { own: true, k: 0.4 }); // his coat of arms: a star
    [[-7, 0.2], [0, 0], [7, -0.2]].forEach(function (q, j) { form(sub(T, q[0] * u, 1 * u, q[1] - B.sway * 0.015), '-5 -3, 5 -3, 5 6, 0 12!, -5 6', j === 1 ? PL : PD, { own: true, bev: 1.4 }); }); form(T, '-10 -5, 10 -5, 10 -1, -10 -1', GD, { own: true });
    var F = K.frame(g[0], g[1], B.hurt * -0.4 + 0.06), z = '0 20!, -9 9, -12 -4, -12 -14!, 0 -17, 12 -14!, 12 -4, 9 9'; form(F, z, GD, { own: true, k: 0.4 }); form(F, sc(z, 0.8, 0.82), BL, { own: true, k: 0.5 }); patch(F, '0 -20, 14 -20, 14 1, 0 1', { M: WH }); patch(F, '-14 1, 0 1, 0 22, -14 22', { M: WH }); // quartered shield
    var N = sub(T, 2 * u, -35 * u, B.val(0, 0.02, -0.26) - B.lean * 0.7 + B.late * 0.03 - B.hurt * 0.4); [[-3, -23, 2.3, 30, 9, 8, M2], [0, -24, 2.7, 26, 8, 7, M1], [-1, -23, 2.5, 17, 5, 5, M3]].forEach(function (q, j) { tongue(N, q[0], q[1], -q[2] + 2 * PI - N.a + wave(B, j, 0.1) + B.hit * -0.4, q[3], q[4], q[5] + wave(B, j + 1, 4), q[6]); }); // a plume of cold fire
    form(N, '-9 -2, -11 -13, -8 -22, 0 -25.4, 7 -23, 11 -17, 17 -9!, 11 -1, 4 4, -4 2', PL, { own: true, k: 0.8 }); form(N, '2 -17!, 11.6 -15!, 12.6 -12!, 3 -13.4!', DK, { own: true, k: 0.2 }); if (!K.blink()) { var e = N(6 * u, -14.8 * u); K.rc(0, e[0], e[1], Math.max(2, 4 * u), Math.max(1, 1.8 * u), GL); } form(N, '1.4 -23.6, 4 -23, 2.6 -12, 6 2, 3 3, -0.4 -12', GD, { own: true }); C.rivet(N, 0.6, -13); if (u > 0.5) for (k = 0; k < 3; k++) { var v = N((6 + k * 2.6) * u, (-4 + k * 0.4) * u); K.rc(0, v[0], v[1], 1, Math.max(1, 2 * u), '#2a3a62'); }
    form(N, '-10 -17, -9 -26!, -5 -22, -1 -29!, 3 -23.4, 8 -27!, 9 -19, 0 -21', GD, { own: true, k: 0.5 }); // the crown brazed to it
    if (B.up <= 0.4) lance(); arm(B, false, h, { m: PL, hand: PL, a: wa, s: 0.7 }); K.Z(1); form(sub(T, -4 * u, -31 * u, 0), '-10 5, -11 -3, -5 -8, 3 -9, 9 -4, 9 4, 0 5', PL, { own: true, k: 0.7 }); form(sub(T, -4 * u, -31 * u, 0), '-10 3, 0 2, 9 2, 9 5, 0 6, -10 6.4', GD, { own: true }); K.Z(0);
    if (B.over) streak(at(h, wa, 70), wa, 74, 13, ['#ffffff', '#d4fbff', '#8fd8f4', '#4f86c8']);
  };

  // the last halberdier of a dead king: slashed sleeves and puffed breeches in red and gold, a white ruff, a morion with its
  // feather, and the sword that killed it still through its back
  DEAD.halberdier = function (W, H, anim, i, n) {
    var B = body(W, H, anim, i, n, { leg: 44, lean: -0.02, dive: 0.34, rear: -0.24, x: 0.45 }), T = B.T, k, RD = ramp('#c23440'), RB = ramp('#7c2438'), YL = ramp('#eab548'), YD = ramp('#a87434'), WH = ramp('#efe8dc'), WB = ramp('#b8aca8'), BK = ramp('#3a3448'), BB = ramp('#282436'), IR = fin('#b4bed0', K.METAL), GD = fin('#dca63c', K.METAL), SK = fin('#a9b88c', K.SKIN), BN = fin('#ece4c8', K.SKIN), DK = ramp('#2a1828'), WD = ramp('#704a38');
    var h = B.at(B.key([18, -50 + B.late * 0.3], [-6, -86], [36, -36])), wa = B.val(-1.5, -2.3, 0.38) - B.hurt * 0.25, g = B.at(B.key([-9, -38 + B.late], [6, -76], [22, -42])), po = B0.pole(B, h, wa, 24); h = po[0]; wa = po[1]; if (B.hurt) g = B.at([-14, -52]);
    function stripes(F, x0, x1, y0, y1, m, C) { for (var j = 0; j < m; j++) { var x = x0 + (x1 - x0) * (j + 0.25) / m, w = (x1 - x0) / m * 0.5; patch(F, x + ' ' + y0 + ', ' + (x + w) + ' ' + y0 + ', ' + (x + w) + ' ' + y1 + ', ' + x + ' ' + y1, { M: C }); } }
    function halberd() {
      var F = haft(h, wa, 48, 40, 1.6, WD); F = sub(F, 0, -B.val(12, 0, 0) * u, 0); if (!B.up && !B.hit) form(F, '-1.6 -29!, 1.6 -29!, 1.6 -18!, -1.6 -18!', WD, { own: true, up: 1 }); form(F, '-1.8 -38!, 1.8 -38!, 2.6 -44, 0 -64!, -2.6 -44', IR, { own: true, bev: 1.2 }); form(F, '1 -34!, 8 -30, 14 -24!, 15 -34, 14 -46!, 8 -40, 1 -39!', IR, { own: true, bev: 1.4 }); form(F, '-1 -36!, -8 -33, -14 -28!, -10 -37, -1 -40!', IR, { own: true, bev: 1.2 }); form(F, '-2.4 -30!, 2.4 -30!, 2.4 -26!, -2.4 -26!', GD, { own: true }); var p = F(0, -27 * u); tongue(K.frame(p[0], p[1], 0), 0, 0, 0.1 - B.sway * 0.05, 11, 6, wave(B, 1, 2), RD);
    }
    var lo = { m: WH, mb: WB, bt: BK, bb: BB, wide: 5, stride: 24, lift: 7, thigh: '-4 -4, 4 -4, 4.6 10, 4 22, -4 22, -4.6 10', shin: '-4 -4, 0 -5, 4.4 -3, 5 5, 3.6 20, -3.6 20, -5.4 8' };
    function breech(far) { var L = leg(B, far, lo), F = bone(B.T((far ? -3 : 3) * u, 0), L.kn, 22), M = far ? RB : RD; form(F, '-8 -7, 0 -10, 8 -7, 11 2, 9 11, 5 17!, -5 17!, -10 11, -11 2', M, { own: true, k: 0.9 }); stripes(F, -11, 11, -12, 20, 3, far ? YD : YL); form(F, '-5.6 15, 5.6 15, 5.4 19, -5.4 19', far ? YD : YL, { own: true }); }
    var S = sub(T, -8 * u, -21 * u, 1.86); form(S, '-1.6 -4!, 1.6 -4!, 1.6 13!, -1.6 13!', WD, { own: true }); form(S, '-6 -1!, 6 -1!, 6 2!, -6 2!', GD, { own: true }); form(S, '-2.6 12, 2.6 12, 2.6 16, -2.6 16', GD, { own: true }); // a hilt between the shoulders
    breech(true); if (B.up > 0.4 || B.hit) arm(B, true, B.up > 0.4 ? at(h, wa, -13) : B.hit > 0.3 ? at(h, wa, -15) : g, { m: RB, m2: YD, hand: SK, a: wa }); else arm(B, true, B.at([13, -31]), { m: RB, m2: YD, hand: SK }); if (B.up > 0.4) halberd();
    form(T, '-8 4, -8 -6, -11 -18, -11 -29, -4 -35, 7 -34, 12 -27, 12 -17, 8 -6, 9 4, 0 6', RD, { own: true, k: 0.85 }); stripes(T, -13, 14, -38, 6, 4, YL); form(T, '-9 -5, 9.6 -5, 9.6 -1, -9 -1', BK, { own: true }); form(T, '1 -6, 6 -6, 6 0, 1 0', GD, { own: true }); breech(false);
    var Q = T(9 * u, -17 * u), Q2 = K.frame(Q[0], Q[1], T.a + 1.98); form(Q2, '-2 0!, 2 0!, 1.6 -13, 0 -18!, -1.6 -13', IR, { own: true, bev: 1 }); patch(Q2, '-3 0, 3 0, 3 -5, -3 -6', { M: ramp('#7c1f30') }); // and its point in front
    var N = sub(T, 1 * u, -33 * u, B.val(0.24, -0.1, 0.02) - B.lean + B.late * 0.05 - B.hurt * 0.5); tongue(N, -6, -22, 1.9 - N.a + wave(B, 1, 0.1), 26, 9, 9 + wave(B, 2, 3), RD);
    if (B.op > 0.3) form(N, '1 -5, 8 -5, 8 ' + (B.op * 4) + ', 2 ' + B.op * 3, DK, { own: true, k: 0.2 }); form(N, '0 -5, 8 -4.6, 9.4 ' + (-1.6 + B.op * 4) + ', 6 ' + (2 + B.op * 4) + ', -1 1', BN, { own: true });
    form(N, '-8 -6, -9 -15, -5 -20, 2 -21, 8 -19, 9.6 -14.6, 9 -11.4, 11 -8, 8 -5, 0 -4.4, -5 -2', SK, { own: true, k: 0.85 }); form(N, '3 -14.4, 8.8 -14.2, 8.8 -9.6, 3.4 -9.6', DK, { own: true, k: 0.2 }); eye(N, u, 5, -12.8, 3, 2.4, '#ff6a4a', '#ffe0c0'); if (u > 0.5) B0.teeth(N, u, 3, -4.6, 8.4, -4.4, 3, 2.2, '#ffffff');
    form(N, '-12 -1, -13 3, -7 6, 0 7, 8 6, 13 2, 11 -2, 5 1, -5 1', WH, { own: true, k: 0.7 }); for (k = 0; k < 5; k++) patch(N, (-13 + k * 5.6) + ' -3, ' + (-10.6 + k * 5.6) + ' -3, ' + (-9.6 + k * 5) + ' 9, ' + (-12 + k * 5) + ' 9', { tone: 2 }); // the ruff
    form(N, '-17 -14!, -9 -17, -9 -24, -4 -29, 3 -30, 9 -26, 10 -18, 18 -17!, 10 -12.6, 0 -14, -9 -11.6', IR, { own: true, k: 0.75 }); form(N, '-8 -25, -5 -34, 2 -39, 8 -35, 9 -26, 3 -30, -3 -29', IR, { own: true, k: 0.6 }); fold(N, '-14 -14, 0 -17.6, 15 -16', 1.6, 2.4); form(N, '-9 -19, 0 -22, 10 -20, 10 -17.6, 0 -19, -9 -16', GD, { own: true }); // the morion
    if (B.up <= 0.4) halberd(); var A1 = arm(B, false, h, { m: RD, m2: RD, hand: SK, a: wa, upper: '-6 -4, -4 -10, 5 -11, 9 -5, 10 5, 7 14, 5 18!, -5 18!, -9 12, -9 3', fore: '-5 -5, 5 -5, 6 3, 4 20, -4 20, -6 5' }); patch(A1.U, '-7 -12, -2 -12, -2 20, -5 20', { M: YL }); patch(A1.U, '3 -12, 7 -12, 8 20, 3 20', { M: YL }); K.Z(1); form(A1.F, '-5.6 13, 5.6 13, 6 19, -5.8 19', WH, { own: true }); K.Z(0);
    if (B.over) { sweep(B, B.sh(false), at(h, wa, 46), 2.6, 14, WHITE); K.dust(0, at(h, wa, 44)[0], B.gy - 1, 6, Math.max(1, u * 1.4), '#8b8074'); }
  };

  // the ghost of a pirate captain: a peg for one leg, a hook for one hand, the coat open on ribs. What burns under the hat is
  // not a lamp, and there is still a parrot, what is left of it
  DEAD.corsair = function (W, H, anim, i, n) {
    var B = body(W, H, anim, i, n, { leg: 42, lean: 0.06, dive: 0.36, rear: -0.34, x: 0.46 }), T = B.T, k, CT = ramp('#33477c'), CD = ramp('#212c56'), LN = ramp('#b8344a'), GD = fin('#eab53e', K.METAL), SK = K.lined(fin('#8fe8cc', K.SKIN), '#2f8a84'), SD = fin('#4fae9e', K.SKIN), FL = soft('#6ff0c0'), FM = soft('#c8ffe0'), FD = soft('#2f9a8c'), DK = ramp('#101a2c'), BN = fin('#e8e4cc', K.SKIN), WD = K.coat(fin('#8a5a3c', K.SKIN), 6), IR = fin('#c2cad8', K.METAL), HT = ramp('#3b2c40'), BT = ramp('#4a3034'), PT = ramp('#6c5a78');
    var h = B.at(B.key([-17, -38 + B.late * 0.6], [-16, -86], [37, -38])), wa = B.val(2.85, 3.7, 6.55) - B.hurt * 0.4, g = B.at(B.hurt ? [20, -58] : B.key([24, -44 + B.late * 0.8], [30, -64], [2, -40]));
    function cutlass() { blade(h, wa, 40, 3, IR, null, WD, '-2.6 -3!, 2.6 -3!, 3.4 -14, 4.4 -26, 6 -34, 3 -41!, -2.6 -33, -3 -22, -1.8 -12'); var F = K.frame(h[0], h[1], wa + 1.5708); form(F, strip([[-3, -4], [-8, -1], [-7, 6], [-1, 8]], 3, 2.4), GD, { own: true }); form(F, '-5 -4.4!, 5 -4.4!, 5 -2!, -5 -2!', GD, { own: true }); }
    [[-11, 0.45, 30, -8], [-3, 0.22, 34, -7], [6, 0.05, 28, -5]].forEach(function (q, j) { tongue(T, q[0], 6, q[1] - B.lean - B.sway * 0.03 + wave(B, j, 0.09), q[2], 10, q[3] + wave(B, j + 1, 4), j % 2 ? FL : FD); }); // ghost fire under the coat
    // the peg, then the boot
    var hp = B.T(4 * u, 0), ft = B0.foot(B, true, 1, 26, 8, 8), kn = K.ik(hp, [ft[0], ft[1] - 2 * u], 22 * u, 21 * u, -1); form(bone(hp, kn, 22), THIGH, PT, { own: true, up: 1 }); var pg = bone(kn, ft, 21); form(pg, '-4.6 -3, 5 -3, 4 3, 2 6, 1.6 20!, -1.6 20!, -2 6, -4 3', WD, { own: true, up: 1 }); form(pg, '-4 2, 4.4 2, 4 5, -3.6 5', GD, { own: true });
    if (B.up > 0.2 || !B.hit) cutlass();
    var A0 = arm(B, true, g, { m: CD, s: 0 }); form(A0.F, '-5.6 13, 5.8 13, 6 20, -5.6 20', GD, { own: true }); var Hk = K.frame(g[0], g[1], A0.F.a); form(Hk, strip([[0, 0], [0, 5], [4, 10], [10, 8], [10, 2]], 3.6, 1), IR, { own: true, up: 1 }); // the hook
    form(T, '-7 4, -7 -8, -9 -20, -8 -31, -2 -35, 7 -34, 11 -27, 11 -17, 8 -7, 9 4, 1 6', DK, { own: true, k: 0.4 }); for (k = 0; k < 4; k++) form(T, '-2 ' + (-28 + k * 5) + ', 4 ' + (-27.4 + k * 5) + ', ' + (10.4 - k * 0.8) + ' ' + (-28.6 + k * 5) + ', ' + (10.4 - k * 0.8) + ' ' + (-26 + k * 5) + ', 4 ' + (-24.6 + k * 5) + ', -2 ' + (-25.4 + k * 5), k % 2 ? SD : SK, { own: true });
    form(T, '-8 -6, 10 -6, 10 0, -8 0', ramp('#c43a48'), { own: true }); form(T, '2 -7, 8 -7, 8 1, 2 1', GD, { own: true });
    var L = leg(B, false, { m: PT, mb: PT, bt: BT, wide: 8, up: 15 }); form(bone(L.kn, L.an, 21), '-7.6 2, 8 1, 7 7, -6.6 8', BT, { own: true, k: 0.7 }); // a wide bucket boot
    var F = sub(T, 0, -32 * u, -B.lean * 0.5), s = B.sway, st = B.walk ? sin(B.t) * 2 : 0; form(F, '0 -2, -8 0, -13 10, -13 28, ' + (-20 + s) + ' 44, ' + hem(-26, -6, 58, 3, 9, s * 1.4) + ', ' + (-2 + st) + ' 40, -2 26, -3 10', CT, { own: true, k: 0.6 }); patch(F, '-8 60, -1 50, -1 26, 0 6, -5 8, -5 26, ' + (-8 + s) + ' 46', { M: LN }); groove(F, '-9 8, -9 26, ' + (-15 + s) + ' 46', 2.4, 2.4); fold(F, '-14 28, -8 30, -3 28', 1.8, 3); // the coat, its lining, its skirts
    form(F, (12 + B.hit * 3) + ' 0, 7 -2, 9 10, 9 26, ' + (12 + st - s * 0.3) + ' 44!, ' + (17 + st - s * 0.3) + ' 40!, 13 24, 14 10', CT, { own: true, k: 0.6 }); if (u > 0.5) for (k = 0; k < 4; k++) C.rivet(F, 10.4 + (k > 2 ? 1.6 : 0), 5 + k * 8, '#ffd76a');
    var N = sub(T, 2 * u, -34 * u, B.val(0.02, -0.2, 0.14) - B.lean * 0.7 + B.late * 0.03 - B.hurt * 0.5), op = B.op;
    [[3, 0.35, 23, -5, FD], [0, 0.65, 20, -6, FL]].forEach(function (q, j) { tongue(N, q[0], -2, q[1] - N.a + wave(B, j, 0.08), q[2], 9, q[3] + wave(B, j + 1, 3), q[4]); });
    if (op > 0.3) form(N, '2 -5, 9 -5, 8 ' + op * 4 + ', 2 ' + op * 3, DK, { own: true, k: 0.2 }); form(N, '-7 -6, -8 -14, -4 -19, 2 -20, 8 -18, 9.6 -14, 9 -11, 12 -7, 9 -4.6, 1 -4.4, -4 -2', SK, { own: true, k: 0.85 });
    [[5, 0.05, 17, 2, FM], [2, 0.3, 21, -2, FL], [8, -0.25, 12, 3, FL]].forEach(function (q, j) { tongue(N, q[0], -5 + op * 3, q[1] - N.a + wave(B, j + 1, 0.1), q[2], 7, q[3] + wave(B, j + 2, 3), q[4]); }); // a beard of it
    form(N, '3 -14.6, 9 -14.4, 9 -9.6, 3.4 -9.6', DK, { own: true, k: 0.2 }); eye(N, u, 5, -12.8, 3.6, 2.6, '#ffe45a', '#ffffff'); K.line(0, N(-6 * u, -16 * u), N(4 * u, -10 * u), '#1c1428');
    form(N, '-20 -17!, -12 -22, -6 -21, 0 -30, 8 -30, 11 -21, 20 -23!, 14 -14, 5 -13, -6 -13, -14 -13.6', HT, { own: true, k: 0.7 }); form(N, '-20 -17!, -11 -18.6, 0 -17.6, 12 -18, 20 -23!, 14 -15.4, 4 -14.6, -8 -14.6', HT, { own: true, k: 0.5 }); fold(N, '-18 -17, 0 -17, 18 -21', 2, 2); form(N, '-19 -17.6!, -10 -20, 0 -19, 11 -19.6, 20 -23!, 12 -17, 0 -16.4, -10 -17', GD, { own: true }); form(N, '0 -27, 6 -27, 6 -23, 4 -21.4, 2 -21.4, 0 -23', BN, { own: true }); if (u > 0.5) { [1.6, 4].forEach(function (q) { var p = N(q * u, -25 * u); K.rc(0, p[0], p[1], Math.max(1, 1.2 * u), Math.max(1, 1.4 * u), '#2a1c30'); }); } tongue(N, -9, -20, 1.9 - N.a + wave(B, 1, 0.1), 24, 9, 8 + wave(B, 2, 3), LN); // the hat
    if (B.hit && !(B.up > 0.2)) cutlass(); arm(B, false, h, { m: CT, hand: SK, a: wa }); var A1 = K.ik(B.sh(false), h, 16 * u, 15 * u, 1); K.Z(1); form(bone(A1, h, 22), '-7.6 9, 7.6 9, 6.4 18, -6 18', CT, { own: true }); form(bone(A1, h, 22), '-7 15.6, 7 15.6, 6.4 18.6, -6.4 18.6', GD, { own: true });
    var P = sub(T, -8 * u, -36 * u, B.late * 0.05 - B.up * 0.3), wg = B.up * 0.8 + B.hurt * 0.6; form(P, '-1 2, -5 9, -8 15!, -3 12, 1 4', FD, { own: true }); form(P, '2 1, -4 1, -6 -6, -4 -13, 1 -16, 5 -12, 4 -5', SK, { own: true, k: 0.8 }); form(P, '3 -14, 9 -13, 8 -8!, 4 -10', GD, { own: true }); form(sub(P, -2 * u, -9 * u, 0.5 + wg), '2 -2, -3 -1, -5 6, -3 13!, 1 6', FL, { own: true, k: 0.6 }); var pe = P(2 * u, -12.6 * u); K.rc(0, pe[0], pe[1], Math.max(1, 1.8 * u), Math.max(1, 1.8 * u), '#101a2c'); K.Z(0); // the parrot
    if (B.over) sweep(B, B.sh(false), at(h, wa, 38), 2.6, 13, COLD);
  };

  // a citizen of the city under the sea: she floats where she drowned, hair standing in water that is not there, the gown
  // still trimmed with gold and a weight on her ankle. She only wants to be held up
  DEAD.lady = function (W, H, anim, i, n) {
    var B = body(W, H, anim, i, n, { leg: 45, float: 1, lean: 0.1, dive: 0.5, rear: -0.36, x: 0.42 }), T = B.T, k, SK = K.lined(fin('#d6f6ee', K.SKIN), '#4a9aa4'), SD = fin('#8ec8cc', K.SKIN), G1 = K.lined(fin('#4fa8b4', K.SKIN), '#1f5a74'), G2 = fin('#2d7890', K.SKIN), G3 = soft('#8fe4dc'), HR = K.lined(fin('#2c4a7a', K.SKIN), '#16264e'), H2 = fin('#4470a4', K.SKIN), GD = fin('#e0bc5a', K.METAL), DK = ramp('#0e1c30'), CO = fin('#ee6f80', K.SKIN), PE = '#f4fbff', IR = fin('#6c7686', K.METAL);
    var h = B.at(B.hurt ? [16, -74] : B.key([25 + B.late, -60 + B.br * 2], [4, -88], [43, -58])), g = B.at(B.hurt ? [26, -78] : B.key([31 + B.late, -68 - B.br * 1.6], [14, -96], [46, -68]));
    // the chain, pulled taut by a stone
    var ck = K.frame(B.hip[0] - 12 * u, B.hip[1] + 26 * u, 0), pr = ck(0, 0); for (k = 1; k < 5; k++) { var cp = ck((-k * 2.4 + wave(B, k * 0.5, 1.4)) * u, k * 4.4 * u); K.tube(0, pr, cp, 2 * u, 2 * u, IR); pr = cp; } 
    [[-10, 0.75, 44, -14, G2], [-4, 0.5, 48, -12, G1], [3, 0.28, 42, -8, G2]].forEach(function (q, j) { var F = tongue(T, q[0], 2, q[1] - B.lean - B.sway * 0.03 + wave(B, j, 0.1), q[2], 15, q[3] + wave(B, j + 1, 5), q[4]); patch(F, '-20 ' + (q[2] - 14) + ', 20 ' + (q[2] - 15) + ', 20 ' + (q[2] - 11.4) + ', -20 ' + (q[2] - 10.4), { M: GD }); }); // the gown, banded with gold
    tongue(T, 5, 3, 0.05 - B.lean + wave(B, 2, 0.1), 32, 11, -5 + wave(B, 3, 4), G3);
    // hair, slow and upward
    var N = sub(T, 3 * u, -35 * u, B.val(0.22, -0.3, 0) - B.lean + B.late * 0.05 - B.hurt * 0.5); [[0, -19, 2.55, 44, 12, 0.03, H2], [-2, -17, 2.25, 52, 14, 0.05, HR], [-5, -13, 1.95, 54, 14, 0.06, H2], [-6, -9, 1.65, 48, 13, 0.07, HR], [-6, -5, 1.3, 36, 10, 0.1, H2]].forEach(function (q, j) { lock(B, N, q[0], q[1], q[2], q[3], q[4], q[5], q[6], j * 0.7, 0.2); });
    function reach(far, p) { var M = far ? SD : SK; if (!far) K.Z(1); var L = B0.armOf(B, B.sh(far), p, { m: M, len: [16, 17], bend: far ? 1 : 1, root: far ? 0 : -2, muscle: 0, upper: '-3.4 -3, 0 -6, 4 -3, 3.8 8, 3 25, -2.6 25, -3.6 8', fore: '-2.8 -4, 0 -4, 3 -3, 3 6, 2.4 22, -2 22, -3 8' }); form(L.U, '-6 -4, -2 -9, 5 -9, 8 -3, 8 6, 4 13, -3 12, -7 5', far ? G2 : G1, { own: true, k: 0.8 }); p.u = u * 0.46; B0.hand(p, L.F.a + B.val(0.1, -0.4, 0.05), M, B.val(0.1, 0, 0.5), M, 1.5); tongue(L.F, 0, 14, -L.F.a + 0.5 + wave(B, 1, 0.12), 18, 6, wave(B, 2, 3) - 3, far ? G2 : G3); if (!far) K.Z(0); }
    reach(true, g);
    form(T, '-6 6, -5 -4, -5 -12, -9 -22, -8 -31, -2 -35, 5 -34, 10 -28, 11 -20, 6 -11, 7 -3, 8 6, 0 9', G1, { own: true, k: 0.85 }); form(T, '-6 -7, 0 -5, 7 -7, 8 -3, 0 -1, -6.4 -3', GD, { own: true }); fold(T, '2 -15, 8 -17, 11 -21', -2, 4); patch(T, '-9 -34, 1 -28, 11 -31, 10 -36, 0 -38', { M: SK });
    [[-7, -31], [-3.6, -28.6], [0, -27.4], [3.6, -28], [7, -30]].forEach(function (q) { var p = T(q[0] * u, q[1] * u), s = Math.max(1, Math.round(2.2 * u)); K.rc(0, p[0], p[1], s, s, PE); }); // pearls
    // the face: white, and three holes in it
    form(N, '-6 -6, -7 -14, -3 -20, 3 -21, 7.6 -18, 9 -13, 8.6 -10, 10.6 -7, 8.6 -4.6, 8 ' + (-1 + B.op * 3) + ', 4 ' + (1.6 + B.op * 4) + ', -2 -1', SK, { own: true, k: 0.85 }); form(N, '3.4 -13.4, 8 -13.6, 7.8 -9.6, 4 -9.4', DK, { own: true, k: 0.2 }); eye(N, u, 4.8, -12.4, 2.6, 2.2, '#7ffff0', '#ffffff'); form(N, '4 -4.6, 8 -4.8, 7.4 ' + (-1.4 + B.op * 3.4) + ', 4.4 ' + (-1.6 + B.op * 3), DK, { own: true, k: 0.2 });
    form(N, '-7 -4, -9 -13, -5 -21, 2 -23.4, 8 -21, 9 -16.6, 3 -17, -1 -13, -2 -5, -5 -1!', HR, { own: true, k: 0.8 }); [[-2, -22, -0.5], [2, -23, -0.05], [6, -22, 0.4]].forEach(function (q) { form(sub(N, q[0] * u, q[1] * u, q[2]), '-1.6 1, 1.6 1, 2 -5, 0.4 -9!, -1.4 -5', CO, { own: true }); }); form(N, '-4 -20, 2 -24.4, 9 -21.4, 9 -19, 2 -21.6, -4 -17.6', GD, { own: true }); // a comb of coral
    reach(false, h);
    for (k = 0; k < 6; k++) { var f = (B.f + k / 6) % 1, bp = T((sin(k * 2.4 + B.t) * 16 - 4) * u, (4 - f * 74) * u), br = Math.max(1, (k % 3 + 1) * u); if (f < 0.9) { K.lit(bp[0], bp[1], '#e8ffff'); if (br > 1) { K.lit(bp[0] + 1, bp[1], '#8fe4dc'); K.lit(bp[0], bp[1] + 1, '#8fe4dc'); } } }
    if (B.over) { sweep(B, B.sh(true), at(g, 0.2, 10), 1.5, 5, COLD); sweep(B, B.sh(false), at(h, 0.3, 10), 1.5, 5, COLD); }
  };

  // the soul of a temple priest: a jackal mask with the desert night in its eyes, a leopard skin over the shoulder, gold on
  // blue. It is made of the smoke that runs from the censer it swings
  DEAD.jackal = function (W, H, anim, i, n) {
    var B = body(W, H, anim, i, n, { leg: 46, float: 1, lean: 0.03, dive: 0.26, rear: -0.26, x: 0.43 }), T = B.T, k, JK = K.lined(fin('#343a5c', K.GLOSS), '#161a34'), JD = fin('#20243e', K.GLOSS), GD = fin('#eebb44', K.METAL), GB = fin('#a87030', K.METAL), LN = fin('#f0e6cf', K.SKIN), LD = fin('#b0a4a8', K.SKIN), TQ = fin('#38b8b4', K.SKIN), LZ = fin('#2f58b8', K.SKIN), SK = fin('#8a5f52', K.SKIN), SD = fin('#5e4048', K.SKIN), LP = fin('#e2a848', K.SKIN), S1 = soft('#5fdcc8'), S2 = soft('#2f9aa4'), S3 = soft('#b8fff0'), GL = '#7ffff0';
    var h = B.at(B.key([12, -53 + B.br], [-4, -92], [33, -66])), sw = B.val(1.57 + wave(B, 0.8, 0.22), 3.5, 6.35) + B.hurt * 0.8, c = at(h, sw, B.val(19, 24, 30)), g = B.at(B.key([29, -66 - B.br], [28, -62], [20, -46]));
    [[-12, 0.55, 46, -13, S2], [-5, 0.3, 50, -10, S1], [4, 0.14, 44, -7, S2], [0, 0.24, 32, -7, S3]].forEach(function (q, j) { tongue(T, q[0], 4, q[1] - B.lean - B.sway * 0.03 + wave(B, j, 0.1), q[2], 14, q[3] + wave(B, j + 1, 5), q[4]); });
    var L0 = arm(B, true, g, { m: SD, s: 0 }); form(L0.F, '-4 12, 5 12, 5 19, -4 19', GB, { own: true }); B0.fist(g, 0.2, SD, 0.6); var AK = K.frame(g[0], g[1], 0.05 + B.late * 0.04); form(AK, '-1.6 1!, 1.6 1!, 2 14!, -2 14!', GD, { own: true }); form(AK, '-7 2!, 7 2!, 7 5!, -7 5!', GD, { own: true }); form(AK, A.arc(0, 2 * PI - 0.01, 6, 3).replace(/(-?[\d.]+) (-?[\d.]+)/g, function (m, x, y) { return (+x * 0.8).toFixed(1) + ' ' + (+y * 1.2 - 6).toFixed(1); }), GD, { own: true, k: 0.5 }); // the ankh
    form(T, '-8 10, -8 -4, -7 -12, -11 -22, -11 -31, -4 -35, 7 -34, 12 -28, 12 -20, 8 -12, 8 -4, 10 10, 5 7, 1 13!, -4 8', SK, { own: true, k: 0.85 }); fold(T, '2 -18, 8 -19, 12 -23', -2.2, 4); groove(T, '4 -15, 4 -7', 2, 2); patch(T, '-14 -6, 14 -6, 16 16, -14 16', { M: LN });
    var AP = sub(T, 3 * u, -2 * u, -B.lean - B.sway * 0.014); form(sub(T, 0, -2 * u, -B.lean - B.sway * 0.01), '-10 -3, 10 -3, 13 16, 12 30!, 6 25, 1 32!, -5 26, -11 31!, -13 14', LN, { own: true, k: 0.7 }); [-6, -1, 8].forEach(function (q) { groove(AP, q * 0.7 - 3 + ' 2, ' + (q - 3) + ' 24', 2, 2.2); }); form(AP, '-3 -3, 5 -3, 6 24, 1.4 29!, -3 24', LZ, { own: true }); for (k = 0; k < 4; k++) form(AP, '-3 ' + (2 + k * 6) + ', 5.4 ' + (2 + k * 6) + ', 5.6 ' + (4.4 + k * 6) + ', -3 ' + (4.4 + k * 6), GD, { own: true }); form(T, '-9 -6, 9 -6, 9.4 -1.6, -9.4 -1.6', GD, { own: true });
    form(T, '-9 -34, -3 -36, 6 -20, 12 -8, 11 -2!, 6 -4, 0 -14, -4 -10, -9 -4, -12 4, -15 14!, -17 6, -14 -8, -13 -24', LP, { own: true, k: 0.6 }); [[-9, -27], [-5, -22], [-11, -18], [-3, -28], [1, -19], [-9, -11], [-13, -3], [6, -11], [-14, 6]].forEach(function (q) { var p = T(q[0] * u, q[1] * u), s = Math.max(1, 2.6 * u); K.rc(0, p[0], p[1], s, s, '#5c2f2c'); if (u > 0.7) K.rc(0, p[0] + s * 0.3, p[1] + s * 0.3, 1, 1, '#e2a848'); }); // the leopard skin
    form(T, '-12 -28, -4 -23, 5 -23, 13 -28, 13 -33, 6 -36, -4 -36, -11 -33', GD, { own: true, k: 0.6 }); patch(T, '-13 -29.6, 0 -26, 14 -29.6, 14 -27.6, 0 -24, -13 -27', { M: TQ }); patch(T, '-11 -34, 0 -31.4, 13 -34, 13 -32, 0 -29.4, -12 -31.6', { M: LZ });
    var N = sub(T, 1 * u, -34 * u, B.val(0.04, -0.2, 0.16) - B.lean + B.late * 0.03 - B.hurt * 0.45), op = B.op;
    form(N, '1 -19, 3 -31, 8 -41!, 9 -30, 7 -19', JD, { own: true, k: 0.6 }); form(N, '-5 -4, -11 0, -13 8, -9 12!, -3 11!, 0 -2', LZ, { own: true, k: 0.6 }); [0, 1, 2].forEach(function (q) { patch(N, '-16 ' + (-1 + q * 5) + ', 2 ' + (-2 + q * 5) + ', 2 ' + (0.4 + q * 5) + ', -16 ' + (1.4 + q * 5), { M: GD }); });
    if (op > 0.3) form(N, '6 -8, 20 -8, 18 ' + (-3 + op * 5) + ', 6 ' + (-3 + op * 4), ramp('#7a2440'), { own: true, k: 0.2 }); form(N, '2 -7, 10 ' + (-5 + op * 4) + ', 20 ' + (-6 + op * 7) + '!, 18 ' + (-3 + op * 7) + ', 8 ' + (0 + op * 4) + ', 0 1', JD, { own: true });
    form(N, '-8 -3, -10 -13, -6 -20, 1 -22, 7 -20, 11 -15, 20 -12, 23.4 -9, 22 -6.6, 11 -6.4, 4 -3, -2 0', JK, { own: true, k: 0.85 }); fold(N, '6 -17, 12 -13, 21 -11', -1.6, 3); form(N, '-6 -18, -7 -30, -2 -43!, 2 -30, 2 -19', JK, { own: true, k: 0.6 }); form(N, '-4 -20, -4.4 -29, -2 -36!, 0 -28, -0.4 -20', fin('#a86a5a', K.SKIN), { own: true });
    form(N, '4 -15.6, 10 -14.6, 9 -11.6, 4 -11.8, -2 -10!', GD, { own: true }); eye(N, u, 5.4, -14.6, 3.8, 2.6, GL, '#ffffff'); var np = N(21 * u, -10 * u); K.rc(0, np[0], np[1], Math.max(1, 2 * u), Math.max(1, 2 * u), '#0c0e1c'); if (op > 0.3) [10, 14, 18].forEach(function (q) { var p = N(q * u, -6.6 * u); K.rc(0, p[0], p[1], 1, Math.max(1, 2 * u), '#fbf6e4'); }); form(N, '-10 -8, -7 -7, 1 -3, 3 0, -4 2, -9 -2', GD, { own: true });
    // the censer: three chains to a pierced gold ball, its smoke lagging behind every swing
    [-1, 0, 1].forEach(function (q) { K.line(0, h, at(c, sw, -5, q * 3.4), q ? '#a87030' : '#ffe08a'); }); var P = K.frame(c[0], c[1], sw - 1.57); form(P, '-5 -6!, 0 -9, 5 -6!, 3 -3, -3 -3', GD, { own: true }); form(P, '-7 -3, 7 -3, 8 2, 5 7, 0 9, -5 7, -8 2', GB, { own: true, k: 0.9 }); form(P, '-8 -2, 8 -2, 8 1, -8 1', GD, { own: true }); [[-3.6, 4], [0, 5], [3.6, 4]].forEach(function (q) { var p = P(q[0] * u, q[1] * u); K.rc(0, p[0] - 0.5, p[1], Math.max(1, 1.8 * u), Math.max(1, 1.8 * u), GL); });
    for (k = 0; k < 6; k++) { var f = (B.f + k / 6) % 1, x = c[0] - f * (6 + B.go * 8) * u + sin(k * 2.2 + B.t) * 3 * u, y = c[1] - (6 + f * 30) * u; K.puff(0, x, y, (1.4 + f * 4) * u, k % 2 ? '#5fdcc8' : '#b8fff0', f > 0.35); }
    var L1 = arm(B, false, h, { m: SK, hand: SK, a: sw }); K.Z(1); form(L1.U, '-6 10, 6 10, 6 15, -5.6 15', GD, { own: true }); form(L1.F, '-4.6 13, 5 13, 5 20, -4.4 20', GD, { own: true }); form(L1.F, '-4.6 15.6, 5 15.6, 5 17.6, -4.4 17.6', TQ, { own: true }); K.Z(0);
    if (B.over) { K.slash(h, 36 * u, sw - 2.8, sw, 13 * u, ['#ffffff', '#c8fff4', '#5fdcc8', '#2f7a94']); for (k = 0; k < 8; k++) { var a = sw - k * 0.3, r = at(h, a, 32 + (k % 3) * 3); K.puff(0, r[0], r[1], (4.6 - k * 0.4) * u, k % 2 ? '#5fdcc8' : '#b8fff0', true); } }
  };

  // the crystal knight: a duellist who grew their armour. Facets for plate, a crown of splinters on each shoulder, a train of
  // long shards for a cape, and one great point to run people through with
  DEAD.facet = function (W, H, anim, i, n) {
    var B = body(W, H, anim, i, n, { leg: 47, lean: 0.1, dive: 0.44, rear: -0.22, x: 0.44 }), T = B.T, k, C1 = fin('#5cb4ee', K.GLOSS), C2 = fin('#3b78d4', K.GLOSS), C3 = fin('#b4ecff', K.GLOSS), CD = fin('#2c4a94', K.GLOSS), PK = fin('#ee6fd4', K.GLOSS), PD = fin('#a83fb0', K.GLOSS), US = fin('#3a3566', K.SKIN), UD = fin('#262348', K.SKIN), CO = glow('#ff9aee'), GL = '#ffd0ff';
    var h = B.at(B.key([13, -40 + B.late * 0.5], [-19, -62], [34, -64])), wa = B.val(0.42, -0.1, -0.02) - B.hurt * 0.6, g = B.at(B.hurt ? [18, -66] : B.key([-15, -48 + B.late], [22, -72], [-20, -58]));
    function facet(F, d, M, fs) { gem(F, d, M, fs, { bev: 1.1 }); }
    function point() {
      var F = K.frame(h[0], h[1], wa + 1.5708); form(F, '-1.8 -4!, 1.8 -4!, 1.8 9!, -1.8 9!', US, { own: true }); facet(F, '-3 9!, 0 7!, 3 9!, 0 14!', PK, [['0 5, 5 9, 0 15', 1]]);
      facet(F, '-4 -8!, -5.6 -20!, -3.6 -46!, 0 -68!, 4 -44!, 6 -18!, 4 -8!', C3, [['0 -70, 0.6 -44, 1 -8, 9 -8, 9 -46', C1], ['-9 -22, -5.6 -20, 0.4 -26, 0.8 -8, -9 -6', 1]]); facet(F, '-9 -11!, -4 -4!, 4 -4!, 9 -11!, 5 -9!, -5 -9!', PK, [['0 -14, 12 -14, 12 0, 0 0', 1]]);
    }
    function plateLeg(far) {
      var m = far ? CD : C1, L = leg(B, far, { m: US, mb: UD, bt: m, bb: m, len: [24, 23], wide: 8, stride: 28, foot: '-6 -6!, 3 -7!, 9 -2!, 19 3!, 19 5!, -7 5!', thigh: '-5.4 -4, 0 -6, 5.6 -4, 5.4 6, 4 22, -4 22, -5.4 8', shin: '-4 -3, 4 -3, 4 6, 3.4 20, -3.4 20, -4.4 8' }), F = bone(B.T((far ? -3 : 3) * u, u), L.kn, 22), S = bone(L.kn, L.an, 21);
      facet(F, '-7 -3!, 0 -8!, 7 -3!, 8 6!, 4 16!, -4 15!, -8 5!', m, [['0 -10, 10 -6, 10 8, 4 18, 1 4', far ? 1 : C2], ['-9 -5, -1 -9, 0 2, -9 6', -1]]); facet(S, '-6 -1!, 1 -8!, 8 -2!, 7 8!, 3 19!, -4 19!, -7 7!', m, [['1 -9, 10 -4, 9 10, 3 20, 2 6', far ? 1 : C2], ['-8 -2, 0 -7, 1 4, -8 8', -1]]); facet(S, '-3 -4!, 4 -14!, 7 -3!, 2 2!', far ? CD : C3, [['4 -15, 9 -3, 3 3', 1]]);
    }
    // the train
    [[-9, -26, 0.62, 46, CD], [-7, -20, 0.42, 52, C2], [-5, -12, 0.24, 44, CD]].forEach(function (q, j) { var F = sub(T, q[0] * u, q[1] * u, q[2] - B.lean - B.sway * 0.045 + wave(B, j, 0.05)), l = q[3]; facet(F, '-4 0!, 4 0!, 6 ' + l * 0.5 + '!, 0 ' + l + '!, -6 ' + l * 0.4 + '!', q[4], [['0 0, 8 0, 9 ' + l * 0.5 + ', 0 ' + (l + 2), 1], ['-9 0, -4 0, -2 ' + l * 0.4 + ', -9 ' + l * 0.5, -1]]); });
    plateLeg(true); function off() { arm(B, true, g, { m: US, hand: UD, fore: '-3.6 -4, 0 -5, 4 -3, 4 6, 3 22, -3 22, -4 8' }); var e = K.ik(B.sh(true), g, 16 * u, 15 * u, 1); facet(bone(e, g, 22), '-5 -2!, 1 -7!, 6 -1!, 6 10!, 3 18!, -4 18!, -6 8!', CD, [['1 -8, 9 0, 8 12, 3 20, 2 4', 1]]); } off(); if (B.up > 0.3) point();
    facet(T, '-7 5!, -6 -6!, -11 -19!, -11 -30!, -3 -36!, 7 -35!, 13 -27!, 12 -17!, 6 -6!, 8 5!, 0 9!', C1, [['3 -38, 16 -34, 16 -12, 6 -4, 4 -18', C2], ['-14 -34, -2 -38, 3 -18, -4 -14, -13 -20', -1], ['-13 -17, -4 -13, 4 -17, 7 -5, -9 -4', 1], ['-8 -5, 9 -5, 9 0, -8 0', US]]);
    var cr = T(4 * u, -23 * u), pr = 4.4 + B.br * 0.6 + B.up * 1.6; form(K.frame(cr[0], cr[1], 0.3), '0 ' + -pr * 1.4 + '!, ' + pr + ' 0!, 0 ' + pr * 1.4 + '!, ' + -pr + ' 0!', CO, { own: true, k: 0.4 }); if (u > 0.7) K.lit(cr[0] - u, cr[1] - 2 * u, '#ffffff'); // the stone that grows it
    [[-6, 0.3, C2], [0, 0.04, C1], [6, -0.24, C2]].forEach(function (q, j) { facet(sub(T, q[0] * u, 1 * u, q[1] - B.lean * 0.5 - B.sway * 0.012), '-5 -3!, 5 -3!, 5 8!, 0 17!, -5 8!', q[2], [['0 -4, 8 -4, 8 10, 0 18', 1]]); }); plateLeg(false);
    var N = sub(T, 2 * u, -35 * u, B.val(0, -0.06, -0.24) - B.lean * 0.7 + B.late * 0.02 - B.hurt * 0.45);
    [[-5, -20, -0.95, 19, PD], [-2, -23, -0.5, 25, PK], [3, -23, -0.05, 17, PD]].forEach(function (q) { shard(N, q[0], q[1], q[2], q[3], q[4], 0.2); }); // the crest
    facet(N, '-8 -1!, -10 -13!, -6 -22!, 2 -25!, 9 -21!, 12 -13!, 16 -7!, 9 0!, 2 4!, -4 2!', C1, [['3 -27, 14 -22, 18 -6, 9 2, 7 -12', C2], ['-12 -14, -6 -24, 3 -26, 4 -16, -4 -12', -1], ['-11 -11, -3 -10, 2 5, -9 4', 1]]); form(N, '1 -13!, 12 -15.6!, 13 -11.4!, 3 -10!', UD, { own: true, k: 0.2 }); if (!K.blink()) { var e = N(5 * u, -13.6 * u); K.rc(0, e[0], e[1], Math.max(2, 5.4 * u), Math.max(1, 2 * u), '#ff8ae8'); K.lit(e[0] + Math.max(1, 3 * u), e[1], '#ffffff'); }
    if (B.up <= 0.3) point(); var A1 = arm(B, false, h, { m: US, hand: C1, a: wa, s: 0.66, fore: '-3.6 -4, 0 -5, 4 -3, 4 6, 3 22, -3 22, -4 8' }); K.Z(1); facet(A1.F, '-6 -2!, 1 -8!, 7 -1!, 7 10!, 4 18!, -5 18!, -7 8!', C1, [['1 -9, 10 0, 9 12, 4 20, 2 4', C2], ['-9 -2, 0 -8, 1 3, -9 9', -1]]); facet(A1.F, '-5 2!, -9 -9!, 0 -5!', PK, [['-5 3, -9 -10, -3 -2', 1]]);
    var Q = sub(T, -5 * u, -31 * u, B.val(0, -0.3, 0.3)); [[-6, -3, -0.85, 17, C2], [-1, -6, -0.4, 21, C3], [4, -5, 0.1, 14, C2]].forEach(function (q) { shard(Q, q[0], q[1], q[2], q[3], q[4], 0.26); }); facet(Q, '-11 5!, -11 -3!, -4 -9!, 5 -8!, 10 -1!, 8 6!, -2 8!', C1, [['0 -11, 12 -8, 12 8, 3 9, 2 -2', C2], ['-13 -5, -4 -10, 1 -3, -12 2', -1]]); K.Z(0);
    if (B.over) { streak(at(h, wa, 68), wa, 66, 8, ['#ffffff', '#ffd8ff', '#ee8ae0', '#5c6fd8']); for (k = 0; k < 5; k++) { var z = at(h, wa, 60 - k * 9, (k % 2 ? 1 : -1) * (6 + k)); shard(K.frame(z[0], z[1], wa + 1.57 + (k % 2 ? 0.7 : -0.7)), 0, 0, 0, 9 - k, k % 2 ? PK : C3, 0.26); } }
  };

  K.folk = [[/^스켈레톤$/, DEAD.drowned], [/유적 가드 스켈레톤/, DEAD.relic], [/샌드 스켈레톤/, DEAD.dervish], [/고목 스켈레톤/, DEAD.rooted], [/디케이드 좀비/, DEAD.bloated], [/미라 왕족/, DEAD.pharaoh], [/데스나이트/, DEAD.reaver], [/유령 왕실 기사/, DEAD.champion], [/로열 가드 언데드/, DEAD.halberdier], [/고스트 파이럿/, DEAD.corsair], [/유령 시민/, DEAD.lady], [/사제 영혼/, DEAD.jackal], [/크리스탈 나이트/, DEAD.facet]];
});
