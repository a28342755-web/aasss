// Giants: the minotaur, the trolls, the yeti, the stone giant, the cyclopes and Typhon. Every part is an outline drawn by
// hand on its own bone (client/creature.js, "drawn forms"): the body is cut, folded and patched like a costume, posed by a
// small skeleton, and lit as one mass. Units are hundredths of the giant's height; x runs forward, y down.
O.part('', function () {
  var K = O.creature.kit, form = K.form, fold = K.fold, groove = K.groove, patch = K.patch, bone = K.bone, sub = K.sub, ramp = K.ramp, mix = K.mix, sin = Math.sin, cos = Math.cos, PI = Math.PI;
  function fin(c, f) { return K.finish(ramp(c), f); }
  function dim(c) { return K.shade(c, -0.3); } // the far side of a body
  // how the body stands in this frame: hips, a torso frame leaning on them, and how far each action has come
  function pose(W, H, anim, i, n, o) {
    var a = K.atkK(anim, i), f = i / n, B = { H: H, u: H / 100, gy: H + 1, f: f, t: f * 2 * PI, i: i, run: anim === 'run', walk: anim === 'walk' || anim === 'run', idle: anim === 'idle' };
    B.up = anim === 'atk' && a < 0 ? -a : 0; B.hit = a > 0 ? Math.min(1, a) : 0; B.over = a > 1 ? 1 : 0; B.hurt = anim === 'hurt' ? -a : 0;
    B.br = B.idle ? sin(B.t) : 0; B.late = B.idle ? sin(B.t - 0.9) : B.walk ? sin(2 * B.t - 1.2) : 0; // breath, and what follows it late
    var bob = B.run ? -cos((f - 0.18) * 4 * PI) * 2.4 : B.walk ? -cos((f - 0.04) * 4 * PI) * 1.3 : B.br * 0.5;
    B.hip = [W * (o.x || 0.45) + (B.hit * 7 - B.up * 4 - B.hurt * 5) * B.u, B.gy - (o.leg + bob - B.up * (o.dip === undefined ? 1 : o.dip) - B.hit * 4 - B.over * 4) * B.u];
    B.lean = o.lean + B.hit * (o.dive === undefined ? 0.3 : o.dive) + B.up * (o.rear === undefined ? -0.2 : o.rear) - B.hurt * 0.28 + (B.run ? 0.13 : 0) + (B.walk ? sin(2 * B.t) * 0.02 : B.br * 0.008);
    B.T = K.frame(B.hip[0], B.hip[1], B.lean);
    B.key = function (r, w, h) { return [r[0] + (w[0] - r[0]) * B.up + (h[0] - r[0]) * B.hit, r[1] + (w[1] - r[1]) * B.up + (h[1] - r[1]) * B.hit]; }; // a point keyed at rest, wound up and struck
    B.val = function (r, w, h) { return r + (w - r) * B.up + (h - r) * B.hit; };
    B.at = function (g) { return [B.hip[0] + g[0] * B.u, B.gy + g[1] * B.u]; }; // from under the hips on the ground
    return B;
  }
  // where a foot stands: stepping in the walk, braced wide in the blow
  function foot(B, far, base, stride, lift, wide) {
    if (B.run) return K.step(B.f + (far ? 0.5 : 0), B.hip[0] + (base - 2) * B.u, stride * 1.05 * B.u, (lift * 1.3 + 5) * B.u, B.gy, 0.36, stride * 0.3 * B.u); // both feet off the ground between the steps
    if (B.walk) return K.step(B.f + (far ? 0.5 : 0), B.hip[0] + base * B.u, stride * B.u, lift * B.u, B.gy);
    wide = wide || 10; return [B.hip[0] + (base + (far ? -wide - 1 : wide) + (far ? -7 : 5) * B.hit + (far ? -2 : 3) * B.up - B.hurt * 2) * B.u, B.gy, 0];
  }
  // a staff or a spear to walk with: its foot stands while the body goes past and is set down ahead again, in step with the far
  // foot; at a run it is carried clear of the ground. h the hand, a where the staff points -> both as they are now
  function pole(B, h, a, stride) {
    if (B.run) return [[h[0] + 2 * B.u, h[1] - 9 * B.u], a + 0.55]; if (!B.walk) return [h, a];
    var s = K.step(B.f + 0.5, h[0] - 3 * B.u, stride * B.u, 8 * B.u, B.gy), q = [h[0], h[1] - (B.gy - s[1]) * 0.9]; return [q, K.ang(s, q)];
  }
  // ---- limbs shared by those with human bones; each giant may bring outlines of its own ----
  function legOf(B, far, o) {
    var u = B.u, M = far ? o.mb : o.m, hp = B.T((far ? -(o.gap || 5) : o.gap || 5) * u, (far ? 0 : 1) * u), ft = foot(B, far, o.base === undefined ? 2 : o.base, o.stride || 24, o.lift || 8, o.wide), an = [ft[0] - u, ft[1] - (5 + ft[2] * 2) * u], kn = K.ik(hp, an, o.len[0] * u, o.len[1] * u, -1), F;
    F = K.frame(an[0], an[1], ft[2] * 0.4); form(F, o.foot || '-6 -3, 2 -4, 8 -0.5, 14 1.5, 16 5!, -7 5!, -8.5 1', far ? o.fb || M : o.fm || M, { k: 0.8 });
    if (!o.boot) { groove(F, '10.5 0.5, 11.4 5', 1.6, 1.4); groove(F, '13.2 1.6, 14 5', 1.4, 1.3); }
    F = bone(kn, an, o.len[1]); form(F, o.shin || '-5.5 -3, 0 -5, 6.5 -2.5, 6.4 4, 5 11, 4.6 19, -4.6 19, -6 13, -8.4 7, -7.4 1', M, { lift: [0, 1, 14] }); groove(F, '3 1, 2 14', 1.2, 2);
    F = bone(hp, kn, o.len[0]); form(F, o.thigh || '-10 -7, 0 -10, 10 -7, 11.4 2, 9.4 11, 6.4 21, -5 21, -8.4 13, -12 4', M, { lift: [0, far ? 1 : 3.5, 16], tex: o.tex, up: 1 }); fold(F, '-7 20, 0 17, 7 19', -1.4, 4);
    return { kn: kn, an: an, F: F, ft: ft };
  }
  var UPPER = '-9.5 -4, -5 -10.5, 3 -11.5, 10 -7, 11.5 1, 9 9, 9.5 16, 6.5 25, -5.5 25, -8 17, -9.5 8', FORE = '-6.5 -4, 0 -6, 6.5 -4, 9.5 3, 8.5 11, 5.5 21, -4.5 21, -7 13, -8.5 4';
  function armOf(B, sh, h, o) { // o: m, len, upper, fore, root how deep the shoulder sinks into the body, muscle 0 for fur and bark
    var u = B.u, el = K.ik(sh, h, o.len[0] * u, o.len[1] * u, o.bend || 1), mus = o.muscle === undefined ? 1 : o.muscle, F, E;
    E = bone(sh, el, 24); form(E, o.upper || UPPER, o.m, { lift: [o.root === undefined ? -5 : o.root, 1.5, 14], tex: o.tex, up: 1 });
    if (mus) { fold(E, '-9.5 2, -3 10, 2 12.5, 10 5', -3 * mus, 5); groove(E, '0 13, 1 23', 1.6 * mus, 2.4); fold(E, '2 24, 4 17, 9 13', 1.4 * mus, 4); }
    F = bone(el, h, 22); form(F, o.fore || FORE, o.m2 || o.m, { tex: o.tex, up: 1 }); if (mus) fold(F, '5 -3, 5.5 7, 2 18', 1.7 * mus, 5);
    return { el: el, U: E, F: F };
  }
  // a closed fist round a haft that runs along the fist's own y, or hanging free
  function fist(h, a, M, s) {
    var F = K.frame(h[0], h[1], a); s = s || 1; function P(d) { return s === 1 ? d : d.replace(/-?[\d.]+/g, function (v) { return v * s; }); }
    form(F, P('-7 -5, 2 -7, 7.5 -5, 9 1, 7 7, -2 8, -8 5, -9 -1'), M, {}); groove(F, P('8.4 -2.4, 1 -2'), 1.9, 1.3); groove(F, P('9.4 1, 1.5 1.5'), 1.9, 1.3); groove(F, P('8.4 4.4, 1.5 4.6'), 1.9, 1.3); fold(F, P('-6 1, 0 -1, 3 -5'), 1.4, 3);
    return F;
  }
  // an open hand: palm, thumb and three fingers curled by c (0 spread .. 1 closed), nails or claws of colour cl
  function hand(h, a, M, c, cl, len) {
    var F = K.frame(h[0], h[1], a), u = h.u || 1, k; len = len || 1;
    form(F, '-5 -5, 4 -5, 6.5 1, 6 7, -3 8, -6.5 3', M, {});
    for (k = 0; k < 3; k++) { var an = -0.35 + k * 0.32 + c * 0.35, p0 = [4.6 - k * 3.4, 5.6], l = (9 - k) * len, p1 = [p0[0] + sin(-an + 0.5) * l, p0[1] + cos(-an + 0.5) * l], p2 = [p1[0] + sin(-an - c * 1.2 + 0.1) * l * 0.8, p1[1] + cos(-an - c * 1.2 + 0.1) * l * 0.8];
      var q0 = F(p0[0] * u, p0[1] * u), q1 = F(p1[0] * u, p1[1] * u), q2 = F(p2[0] * u, p2[1] * u); K.tube(0, q0, q1, 4.2 * u, 3.6 * u, M); K.tube(0, q1, q2, 3.6 * u, 2.4 * u, M);
      if (cl) { var d = K.ang(q1, q2); form(K.frame(q2[0], q2[1], d - 1.57), '-1.5 -1, 1.5 -1, 1 3, ' + (0.4 - c) + ' 6.5!, -1.4 3', cl, { own: true }); } }
    var t0 = F(5 * u, -1 * u), t1 = F((9.5 - c * 2) * u, 3.5 * u), t2 = F((9 - c * 4) * u, 8.5 * u); K.tube(0, t0, t1, 4 * u, 3.4 * u, M); K.tube(0, t1, t2, 3.4 * u, 2.2 * u, M);
    if (cl) form(K.frame(t2[0], t2[1], K.ang(t1, t2) - 1.57), '-1.4 -1, 1.4 -1, 0.8 3, 0 5.5!, -1.2 3', cl, { own: true });
    return F;
  }
  // an eye that glares from under its brow; shut on blinks and hurt frames
  function eye(N, u, x, y, w, h, col, core) {
    var p = N(x * u, y * u), X = Math.round(p[0]), Y = Math.round(p[1]), a = Math.max(2, Math.round(w * u)), b = Math.max(1, Math.round(h * u));
    if (K.blink()) { K.rc(0, X, Y + b - 1, a, 1, '#1a0c12'); return; }
    K.rc(0, X - 1, Y - 1, a + 2, 1, '#140a10'); K.rc(0, X, Y, a, b, col); K.rc(0, X + Math.ceil(a / 2), Y, Math.max(1, Math.floor(a / 3)), Math.max(1, b - 1), core || '#fff0b8');
  }
  function mouth(B) { return B.hit > 0.4 ? 1 : B.hurt > 0.3 ? 0.8 : B.up > 0.7 ? 0.45 : 0; }
  function teeth(N, u, x0, y0, x1, y1, m, h, col) { for (var k = 0; k < m; k++) { var p = N((x0 + (x1 - x0) * k / (m - 1 || 1)) * u, (y0 + (y1 - y0) * k / (m - 1 || 1)) * u); K.rc(0, p[0], p[1] - (h < 0 ? Math.max(1, -h * u) - 1 : 0), 1, Math.max(1, Math.abs(h) * u), col || '#f4ead0'); } }
  K.body = { pose: pose, foot: foot, pole: pole, legOf: legOf, armOf: armOf, fist: fist, hand: hand, eye: eye, mouth: mouth, teeth: teeth, leaf: leaf, fin: fin }; // client/golems.js stands and swings on the same skeleton
  var GIANT = {};
  K.draw.brute = function (x, P, W, H, anim, i, n) {
    var nm = P.name || '';
    GIANT[/미노/.test(nm) ? 'mino' : /예티/.test(nm) ? 'yeti' : /딥 포레스트/.test(nm) ? 'deep' : /미스트/.test(nm) ? 'mist' : /트롤/.test(nm) ? 'moss' : /대장장이/.test(nm) ? 'smith' : /키클롭스/.test(nm) ? 'guard' : /티폰/.test(nm) ? 'typhon' : 'stone'](W, H, anim, i, n, P);
  };

  // the minotaur: a wedge of shoulders on a narrow waist, a bull's hind legs, a double axe laid over its shoulder; both
  // fists heave it behind the back and bury it in the ground
  GIANT.mino = function (W, H, anim, i, n) {
    var B = pose(W, H, anim, i, n, { leg: 43, lean: 0.12, dive: 0.46, x: 0.46 }), T = B.T, u = B.u, k;
    var HD = fin('#7a4a34', K.SKIN), HF = fin('#5a3528', K.SKIN), FR = K.coat(ramp('#3a2420'), 1), FF = K.coat(ramp('#2c1b1e'), 1), HN = fin('#e6d6b4', K.GLOSS), HO = fin('#3a3038', K.GLOSS), IR = fin('#8a93a8', K.METAL), GD = fin('#d8a23c', K.METAL), LT = fin('#6a3a28', K.SKIN), CL = ramp('#8a2030'), WD = K.coat(fin('#6a4430', K.SKIN), 6);
    function leg(far) {
      var M = far ? FF : FR, S = far ? HF : HD, hp = T(far ? -5 * u : 5 * u, far ? 0 : 1 * u), ft = foot(B, far, 2, 26, 9), hk = [ft[0] - (5 - ft[2] * 4) * u, ft[1] - (14 - ft[2] * 2) * u], kn = K.ik(hp, hk, 20 * u, 15 * u, -1), F;
      F = bone(hk, ft, 13); form(F, '-3.6 -3, 3 -3, 3 5, 4 10, -4 10, -3 4', S, {});
      F = K.frame(ft[0], ft[1], ft[2] * 0.5); form(F, '-4.6 -6, 3.5 -6.4, 8 0!, -5.6 0!', far ? fin('#2a2430', K.GLOSS) : HO, { k: 0.7 }); groove(F, '2.5 -6, 4 -0.5', 1.2, 1.2);
      F = bone(kn, hk, 16); form(F, '-6 -4, 1 -5, 6.5 -2, 5.5 5, 3.6 12, 3.4 17, -3.6 17, -5 10, -8 3', S, {});
      F = bone(hp, kn, 19); form(F, '-12 -8, 0 -12, 11 -8, 12.5 3, 10 13, 7 22, 3 26, -1 22, -4 25, -7 19, -11 13, -13.5 3', M, { up: 1, tex: 1 }); // shaggy breeches
    }
    var sh0 = T(-3 * u, -40 * u), sh1 = T(1 * u, -38 * u);
    var g = B.key([27, -62], [-4, -97], [40, -34]), hd = B.at([g[0], g[1] + (B.idle ? B.late * 0.6 : 0)]), wa = B.val(-2.62, -2.9, 0.5) + (B.walk ? sin(2 * B.t - 1) * 0.04 : B.br * 0.015) - B.hurt * 0.3, ax = [cos(wa), sin(wa)];
    function at(d) { return [hd[0] + ax[0] * d * u, hd[1] + ax[1] * d * u]; }
    function arm(far) {
      var M = far ? HF : HD; if (!far) K.Z(1);
      var A = armOf(B, far ? sh0 : sh1, far ? fh : hd, { m: M, len: [24, 22], root: far ? 0 : -5 });
      form(A.F, '-7.6 8, 9.2 8, 6.6 20, -5.6 20', LT, { bev: 1.6, own: true }); groove(A.F, '-7 12, 8.5 12', 1.4, 1.2); groove(A.F, '-6.4 16, 7.6 16', 1.4, 1.2); // laced bracer
      if (!far) K.Z(0);
    }
    function axe() {
      var F = K.frame(hd[0], hd[1], wa + 1.57);
      form(F, '-1.8 22, 1.8 22, 1.8 -44, -1.8 -44', WD, { bev: 1.4 }); form(F, '-2.8 20, 2.8 20, 3.4 25, 0 28, -3.4 25', GD, {});
      [1, -1].forEach(function (d) {
        var A = function (dx, dy) { return F(dx * d, dy); }; A.inv = function (X, Y) { var q = F.inv(X, Y); return [q[0] * d, q[1]]; }; A.a = F.a;
        form(A, '1 -30, 7 -29, 14 -21, 20 -17, 24 -27, 25 -36, 24 -45, 20 -54, 14 -50, 7 -43, 1 -42', IR, { k: 0.5, r: 6 });
        patch(A, '19 -14, 26 -14, 30 -36, 26 -58, 19 -57, 22 -45, 22.6 -36, 21.6 -26', { tone: -1 }); groove(A, '6 -31, 11 -36, 6 -41', 1.6, 1.3); // the ground edge, an engraved line
      });
      form(F, '-4.4 -28, 4.4 -28, 4.4 -44, 0 -52!, -4.4 -44', IR, { bev: 1.6 }); form(F, '-2 -34, 0 -37, 2 -34, 0 -31', GD, { own: true });
    }
    var fr = B.up || B.hit ? at(15) : T((22 + (B.walk ? sin(B.t) * 5 : 0)) * u, -9 * u), fh = B.hurt ? T(20 * u, -20 * u) : fr;
    leg(true); arm(true); fist(fh, wa + 1.57, HF); if (B.up > 0.4) axe(); // heaved behind the back
    // torso: back, chest, a belly that narrows to the belt
    form(T, '-12 4, -13 -5, -11 -14, -16 -24, -20 -34, -17 -43, -8 -48, 4 -48, 13 -44, 20 -37, 22.5 -28, 19 -20, 15 -13, 15 -5, 12 3, 2 8, -8 8', HD, { k: 0.75 + B.br * 0.02 });
    fold(T, '1 -27, 9 -22, 19 -23, 23 -28', -3.6, 7); fold(T, '3 -40, 8 -36, 21 -36', 1.2, 4); // the chest over the ribs, the collarbone
    fold(T, '-15 -36, -8 -28, -6 -16', 2.2, 7); groove(T, '12 -21, 13 -12, 12 -2', 1.8, 2.2); groove(T, '4 -15, 14.5 -15.5', 1.5, 1.8); groove(T, '3 -9, 14.5 -9.5', 1.5, 1.8); fold(T, '-9 -5, 0 -2, 8 4', -1.8, 5);
    form(T, '-19 -30, -21 -38, -17 -47, -8 -54, 3 -56, 12 -52, 14 -45, 10 -40, 11 -34, 6 -38, 3 -33, -1 -39, -5 -32, -8 -39, -12 -31, -14 -38', FR, { tex: 1, k: 0.8, own: true }); // a dark mane down the neck
    leg(false);
    var sw = B.walk ? sin(B.t - 0.8) * 0.12 : B.late * 0.02 - B.hit * 0.25 + B.up * 0.12, L = sub(T, 3 * u, 1 * u, -B.lean + sw); // a torn loincloth that swings after the hips
    form(L, '-7 -3, 9 -3, 11 8, 10 20, 7 16, 5 25, 1 18, -2 23, -5 16, -8 19, -9 8', CL, { own: true, k: 0.35 }); groove(L, '-2 0, -3 16', 1.6, 2.6); groove(L, '4 0, 5 18', 1.6, 2.6);
    form(T, '-14 -5, -4 -3, 8 -3, 16.5 -6, 16 0, 8 3, -4 3, -14 1', LT, { own: true, bev: 1.8 }); form(T, '4 -5.5, 12 -5.5, 12.6 2, 8 5.5, 3.4 2', GD, { own: true, bev: 1.8 }); form(T, '6.4 -3, 9.6 -3, 8 2', ramp('#3a1a18'), { own: true, k: 0.3 });
    if (B.up <= 0.4 && !B.hit) { K.front(2); axe(); K.level(0); } // at rest it lies over the near shoulder
    var hw = B.val(0.16, -0.3, 0.5) + B.late * 0.03 - B.hurt * 0.5, N = sub(T, 16 * u, -52 * u, hw - B.lean * 0.6), op = mouth(B);
    K.Z(1);
    form(N, '-6 -7, -2 -11, 3 -9, 1 -16, 5 -23, 13 -28!, 10 -20, 9 -13, 5 -6, -2 -4', fin('#c0ac90', K.GLOSS), {}); // far horn
    form(N, '-9 -4, -6 -10, 0 -11.5, 5 -9, 10 -3.5, 16 2, 19.5 5, 21.5 9, 20 13, 16 14.5, 9 12.5, 1 11, -6 9, -10 3', HD, { k: 0.8 });
    if (op) { form(N, '4 9, 18 13, 17 15, 13 ' + (17 + op * 4) + ', 6 14', ramp('#3a0c18'), { own: true, k: 0.2 }); form(N, '-3 9, 5 12, 12 ' + (16 + op * 4) + ', 17 ' + (16 + op * 5) + ', 16 ' + (20 + op * 5) + ', 9 ' + (19 + op * 4) + ', -2 14', HD, {}); teeth(N, u, 8, 12.4, 15, 13.4, 3, 2); }
    else groove(N, '19.5 11.5, 13 11, 7 9', 2, 1.4);
    patch(N, '13 -1, 24 2, 24 18, 14 17, 11 11, 13 5', { M: fin('#a8745c', K.SKIN) }); // pale wet muzzle
    fold(N, '-2 -8, 4 -6.5, 10 -1', -1.6, 4); fold(N, '-7 6, 0 5, 6 0', 1.4, 5);
    var ns = N(18.4 * u, 7.6 * u); K.rc(0, ns[0], ns[1], Math.max(1, 1.8 * u), Math.max(1, 1.8 * u), '#2a0c16');
    form(N, '-7 -3, -11 -5, -17 -4, -20 0, -15 3, -9 3', HF, { own: true, k: 0.5 }); // ear
    form(N, '-9 -3, -10 -12, -4 -16, 3 -14, 8 -8, 3 -9, 5 -4, 0 -8, 0 -3, -4 -7, -5 0', FR, { own: true, tex: 1 }); // forelock
    form(N, '-6 -7, -1 -11.5, 5 -10, 13 -12, 19 -18, 21 -27!, 25 -17, 21 -9, 13 -4.5, 3 -4, -4 -3', HN, { own: true }); groove(N, '3 -11, 4 -4', 1.6, 1.2); groove(N, '8 -11.5, 9 -4', 1.4, 1.2); patch(N, '18 -30, 28 -30, 28 -15, 19 -15', { M: fin('#7a5a40', K.GLOSS) });
    eye(N, u, 4.4, -2.6, 3.4, 2, '#ff5a36', '#ffe08a');
    var rg = N(19 * u, 13 * u); for (k = 0; k < 7; k++) { var ra = 0.2 + k * 0.45; K.px(0, rg[0] + cos(ra) * 2.4 * u, rg[1] + 1.6 * u + sin(ra) * 2.4 * u, k < 3 ? '#ffe9a0' : '#c08a30'); } // nose ring
    K.Z(0);
    if (B.hit) { K.front(3); axe(); K.level(0); fist(fh, wa + 1.57, HF); }
    arm(false); K.Z(1); fist(hd, wa + 1.57, HD);
    var Q = sub(T, -1 * u, -40 * u, -0.12); form(Q, '-12 3, -12.5 -5, -7 -11, 2 -12, 9.5 -8, 11.5 0, 7 4.5, 0 2.5, -7 6', IR, { own: true }); fold(Q, '-12 0, -2 -4, 11 -3', 1.6, 4); // a spiked iron pauldron
    for (k = 0; k < 3; k++) { var pb = [-8 + k * 6.4, -9.4 - (k === 1 ? 2 : 0)]; form(Q, (pb[0] - 2.6) + ' ' + (pb[1] + 2) + ', ' + (pb[0] - 3.4) + ' ' + (pb[1] - 5) + ', ' + (pb[0] - 5.4) + ' ' + (pb[1] - 11) + '!, ' + (pb[0] + 1.4) + ' ' + (pb[1] - 6) + ', ' + (pb[0] + 2.8) + ' ' + (pb[1] + 2), HN, { own: true }); }
    K.Z(0);
    if (B.over) { K.slash(sh1, K.dst(sh1, at(50)), -2.2, K.ang(sh1, at(36)), 14 * u, ['#ffffff', '#f4ead0', '#e0b88a', '#a86a4a']); K.dust(0, at(36)[0], B.gy - 1, 9, Math.max(1, u * 1.4), '#8a7460'); }
  };

  // a leaf hung at (x, y) of frame F, turned by a
  function leaf(F, u, x, y, a, l, M) { var Q = sub(F, x * u, y * u, a), w = l * 0.3; form(Q, '0 0, ' + w + ' ' + l * 0.34 + ', ' + w * 0.7 + ' ' + l * 0.7 + ', 0 ' + l + '!, ' + -w * 0.7 + ' ' + l * 0.7 + ', ' + -w + ' ' + l * 0.34, M, { own: true, k: 0.6 }); }
  // the moss troll: a hill that learned to walk. A garden on its hump, a drooping nose over an underbite, a tree trunk
  // dragged behind until it comes over the top
  GIANT.moss = function (W, H, anim, i, n) {
    var B = pose(W, H, anim, i, n, { leg: 27, lean: 0.4, dive: 0.3, rear: -0.42, x: 0.42, dip: 2 }), T = B.T, u = B.u, k, U;
    var SK = fin('#83965c', K.SKIN), SB = fin('#5c6e48', K.SKIN), BL = fin('#b8b680', K.SKIN), MS = K.coat(ramp('#4c8a34'), 1), WD = K.coat(fin('#7a5638', K.SKIN), 6), TK = fin('#efe2bd', K.GLOSS), RG = ramp('#7a4c34'), CP = fin('#c8432e', K.GLOSS), ST = ramp('#e8dcc0'), FL = fin('#7f8a98', K.STONE);
    var g = B.key([10, -19], [-16, -92], [58, -32]), hd = B.at([g[0] - (B.walk ? 2 : 0), g[1] + B.late * 0.5]), wa = B.val(2.86, 3.95, 6.75) + (B.walk ? sin(2 * B.t) * 0.03 : 0) - B.hurt * 0.3;
    function at(d) { return [hd[0] + cos(wa) * d * u, hd[1] + sin(wa) * d * u]; }
    function trunk() {
      var F = K.frame(hd[0], hd[1], wa + 1.57);
      form(F, '6 -24, 12 -30, 15 -29, 13 -25, 7 -17', WD, {}); form(F, '-2.6 9, 2.6 9, 3.2 -8, 4.8 -20, 7.6 -32, 8.4 -43, 5 -46, 2 -44, 0 -49, -3 -45, -6 -48, -8.6 -42, -7 -30, -4.6 -18, -3.2 -8', WD, { up: 1 });
      groove(F, '3 -38, 0 -41, -3 -37, 0 -33, 3 -36', 2, 1.3); patch(F, '-10 -50, -2 -50, -3 -38, -6 -30, -5 -20, -10 -20', { M: MS, tex: 1, rag: true });
      form(F, '5 -42, 9 -45, 16 -47!, 13 -40, 7 -35', FL, { own: true, bev: 1.4 }); form(F, '-6 -36, -10 -38, -16 -36!, -12 -31, -6 -29', FL, { own: true, bev: 1.4 }); // flints wedged into it
    }
    function arm(far) {
      var h = far ? B.hurt ? B.at([34, -40]) : B.at(B.key([45 + (B.walk ? sin(B.t) * 5 : 0), -23 + B.late], [30, -58], [36, -12])) : hd; if (!far) K.Z(1);
      var A = armOf(B, T(far ? 0 : 3 * u, far ? -45 * u : -43 * u), h, { m: far ? SB : SK, len: [24, 24], root: far ? 0 : -6, muscle: 0.7, upper: '-11 -5, -6 -12, 3 -13, 11 -8, 12.6 2, 9.5 11, 9.5 18, 7 25, -6 25, -9 17, -11 7', fore: '-7 -4, 0 -6, 7 -4, 11 4, 11 12, 7 21, -6 21, -9.4 13, -9.6 5' });
      form(A.F, '-9 13, 10 11, 9 16, 7.6 20, -7 20', RG, { own: true, k: 0.4 }); groove(A.F, '-8 15, 9.6 14', 1.5, 1.2); groove(A.F, '-7 18, 8 17.6', 1.5, 1.2); // rag wound round the wrist
      if (far) { h.u = u; hand(h, 0.35 + B.late * 0.05 - B.hurt, SB, 0.5, TK); }
      if (!far) K.Z(0);
      return A;
    }
    legOf(B, true, { m: SK, mb: SB, len: [15, 14], base: 3, stride: 20, lift: 6, wide: 10, thigh: '-11 -8, 0 -11, 11 -8, 13 2, 10 12, 7 18, -7 18, -11 11, -13 3', shin: '-7 -3, 0 -5, 7.5 -3, 8 5, 6.6 14, -6.4 14, -8.4 6' });
    arm(true); if (B.up > 0.4) trunk();
    // what grows on its back, rooted under the moss
    U = sub(T, -20 * u, -50 * u, -B.lean - 0.35 + B.late * 0.05);
    ['0 4, -3 -3, -9 -7, -15 -6!, -9 -2, -3 6', '1 4, 0 -5, -4 -12, -10 -16!, -7 -9, -3 2', '3 4, 4 -5, 3 -12, 6 -18!, 0 -11, -1 1'].forEach(function (d) { form(U, d, ramp('#6fae48'), { own: true, k: 0.4 }); }); // fern
    [[-8, -60, 1.1], [0, -61, 0.75], [9, -55, 0.6]].forEach(function (q, j) { U = sub(T, q[0] * u, q[1] * u, -B.lean + (j - 1) * 0.25 + B.late * 0.03); var z = q[2]; function P(d) { return d.replace(/-?[\d.]+/g, function (v) { return v * z; }); } form(U, P('-2.4 4, 2.4 4, 1.8 -6, -1.8 -6'), ST, { own: true }); form(U, P('-8.4 -5, -7 -10, 0 -13.4, 7 -10, 8.4 -5, 0 -3.6'), CP, { own: true }); var a = U(-3 * z * u, -9 * z * u), b = U(2.6 * z * u, -7.6 * z * u); K.rc(0, a[0], a[1], Math.max(1, 2 * z * u), Math.max(1, 1.4 * z * u), '#fff1d8'); K.rc(0, b[0], b[1], Math.max(1, 1.6 * z * u), Math.max(1, 1.2 * z * u), '#fff1d8'); }); // toadstools
    form(T, '-12 6, -20 -5, -25 -19, -28 -34, -24 -49, -13 -58, 1 -59, 12 -53, 18 -44, 22 -33, 28 -21, 30 -8, 24 4, 11 11, -3 11', SK, { k: 0.8 });
    patch(T, '9 -40, 20 -36, 32 -22, 34 -4, 24 9, 9 13, 3 5, 6 -10, 5 -26', { M: BL }); fold(T, '4 6, 14 6, 27 -2', -2, 5); fold(T, '2 -28, 12 -25, 25 -27', -2.6, 6); groove(T, '23 -6, 25 -4', 2.6, 1.6); fold(T, '-22 -12, -10 -4, 2 -2', -2, 6);
    U = sub(T, 6 * u, 6 * u, -B.lean + (B.walk ? sin(B.t - 0.8) * 0.1 : B.late * 0.02)); form(U, '-18 -6, -4 -2, 12 -3, 13 6, 10 15, 6 11, 3 19, -2 13, -7 18, -10 10, -16 12, -19 2', RG, { own: true, k: 0.4 }); groove(U, '-3 0, -4 12', 1.6, 2.4); groove(U, '5 0, 5 12', 1.6, 2.4); groove(U, '-11 -2, -13 9', 1.6, 2.4);
    legOf(B, false, { m: SK, mb: SB, len: [15, 14], base: 3, stride: 20, lift: 6, wide: 10, thigh: '-11 -8, 0 -11, 11 -8, 13 2, 10 12, 7 18, -7 18, -11 11, -13 3', shin: '-7 -3, 0 -5, 7.5 -3, 8 5, 6.6 14, -6.4 14, -8.4 6' });
    form(T, '-30 -20, -31 -36, -27 -51, -15 -61, 1 -63, 14 -56, 20 -45, 14 -47, 12 -38, 6 -46, 3 -32, -3 -44, -7 -26, -12 -40, -17 -20, -20 -34, -25 -12', MS, { own: true, tex: 1, k: 0.7 }); // the moss
    for (k = 0; k < 6; k++) { var fq = T((-25 + k * 7.4) * u, (-42 - [0, 9, 15, 13, 12, 3][k]) * u); K.rc(0, fq[0], fq[1], Math.max(1, 1.3 * u), Math.max(1, 1.3 * u), k % 2 ? '#ffe28a' : '#f6f0ff'); } // small flowers
    if (B.up <= 0.4 && !B.hit) trunk();
    // head: slung low before the hump
    var N = sub(T, 21 * u, -42 * u, B.val(-0.34, 0.18, -0.4) + B.late * 0.03 - B.hurt * 0.45), op = mouth(B), jw = op * 5; K.Z(1);
    form(N, '-6 4, 4 4, 12 5, 18 ' + (7 + jw) + ', 20 ' + (12 + jw) + ', 15 ' + (18 + jw) + ', 5 ' + (19 + jw * 0.8) + ', -5 ' + (15 + jw * 0.4) + ', -10 9', SK, { k: 0.8 }); if (op) form(N, '2 6, 17 7, 17 ' + (10 + jw) + ', 6 ' + (11 + jw), ramp('#4a1420'), { own: true, k: 0.2 });
    form(N, '-12 5, -13 -5, -8 -13, 1 -16, 9 -14, 13 -8, 13 -3, 15 3, 13 8, 4 9, -5 9', SK, { k: 0.85 }); fold(N, '-2 -7, 6 -8, 14 -6', -2.8, 4); fold(N, '-6 6, 2 4, 7 -1', 1.6, 5); groove(N, '12 9, 5 9.6, -2 7', 1.8, 1.4);
    form(N, '6 -6, 12 -9, 18 -5, 23 2, 24 8, 19 11, 14 8, 11 3, 8 0', fin('#9aa066', K.SKIN), { k: 0.95 }); var ns = N(17.5 * u, 9 * u); K.rc(0, ns[0], ns[1], Math.max(1, 1.8 * u), Math.max(1, 1.2 * u), '#2c2a1a'); var wt = N(16 * u, -4 * u); K.px(0, wt[0], wt[1], '#d8d49a'); // the nose, with a wart
    [[13, 12], [6, 13]].forEach(function (q) { form(sub(N, q[0] * u, (q[1] + jw) * u, 0.12), '-1.8 2, 1.8 2, 1.6 -3, 0.4 -8!, -1.4 -4', TK, { own: true }); }); // tusks of the underbite
    form(N, '-3 -6, -10 -10, -19 -11, -27 -6!, -20 -4, -22 0, -14 1, -8 1', SB, { own: true, k: 0.6 }); groove(N, '-6 -5, -20 -7', 1.6, 1.8); var er = N(-15 * u, 1.6 * u); K.rc(0, er[0], er[1], Math.max(1, 1.4 * u), Math.max(2, 3.4 * u), '#e0b848'); // ear with a ring
    form(N, '-13 -2, -14 -11, -7 -18, 3 -19, 12 -14, 9 -11, 11 -7, 5 -11, 3 -6, -1 -11, -5 -4, -8 -9', MS, { own: true, tex: 1 });
    eye(N, u, 6.4, -5.6, 3, 2, '#ffd84a', '#fff8c8'); K.Z(0);
    if (B.hit) { K.front(3); trunk(); K.level(0); }
    arm(false); K.Z(1); fist(hd, wa + 1.57, SK, 1.1); U = T(1 * u, -44 * u); form(K.frame(U[0], U[1], T.a), '-13 4, -14 -5, -8 -13, 3 -14, 12 -9, 14 1, 10 10, 7 2, 3 13, -1 4, -5 12, -9 3', MS, { own: true, tex: 1, k: 0.7 }); K.Z(0); // moss runs down over the shoulder
    if (B.over) { var c = T(3 * u, -43 * u); K.slash(c, K.dst(c, at(48)), -2.3, K.ang(c, at(40)), 15 * u, ['#ffffff', '#eef0c8', '#b8c87a', '#6f8a4a']); K.dust(0, at(38)[0], B.gy - 1, 11, Math.max(1, u * 1.4), '#7a6448'); }
  };

  // the deep-forest troll: tall, starved, all bark and root. Antlers of branches, a mantle of leaves, hands like rakes
  // that hang to its knees and tear downward one after the other
  GIANT.deep = function (W, H, anim, i, n) {
    var B = pose(W, H, anim, i, n, { leg: 42, lean: 0.34, dive: 0.42, rear: -0.36, x: 0.42 }), T = B.T, u = B.u, k;
    var BK = K.coat(fin('#7c5c3e', K.SKIN), 6), BD = K.coat(fin('#54402f', K.SKIN), 6), WD = K.coat(fin('#a07c54', K.SKIN), 6), CW = fin('#e8d6a4', K.GLOSS), LF = ['#4f8a3a', '#6ea844', '#3a6c3a', '#b98a34', '#7fb24e', '#456f34'].map(function (c) { return ramp(c); });
    function leg(far) { legOf(B, far, { m: BK, mb: BD, len: [22, 22], base: 1, stride: 28, lift: 9, wide: 9, gap: 4, boot: 1, foot: '-6 -4, 1 -5, 6 -2, 12 1, 18 5!, 9 4, 7 5!, 1 3, -4 5!, -11 5!, -7 1', shin: '-4.6 -4, 1 -6, 6 -3, 4.8 4, 3.4 11, 4 20, -4 20, -3.6 12, -5.6 6', thigh: '-6.6 -5, 0 -8, 7 -5, 7 5, 5 14, 6.4 22, -5.4 22, -5 14, -7.6 5' }); }
    var h1 = B.key([25 + (B.walk ? sin(B.t + 0.6) * 9 : 0), -26 + B.late], [-14, -112], [62, -20]), h0 = B.key([38 - (B.walk ? sin(B.t + 0.6) * 9 : 0), -31 + B.late * 0.7], [12, -118], [44, -14]); if (B.hurt) { h1 = [22, -44]; h0 = [44, -52]; }
    function arm(far) {
      var h = B.at(far ? h0 : h1), M = far ? BD : BK; if (!far) K.Z(1); h.u = u * 1.05;
      armOf(B, T(far ? 0 : 3 * u, far ? -41 * u : -39 * u), h, { m: M, len: [31, 31], root: far ? 0 : -4, muscle: 0, upper: '-6 -4, -3 -8, 3 -8, 6.6 -4, 6 4, 4 12, 5.6 20, 5 26, -4.4 26, -5 19, -4 10, -6 4', fore: '-5 -4, 0 -6, 5 -3, 5 5, 4 12, 5 21, -4 21, -4.6 13, -6 5' });
      hand(h, B.val(0.25, 2.5, -0.35) + (far ? 0.15 : 0), M, B.up ? 0.1 : 0.35, CW, 1.45); if (!far) K.Z(0);
    }
    leg(true); arm(true); if (B.up > 0.4) arm(false);
    form(T, '-7 6, -9 -4, -7 -14, -11 -25, -14 -35, -11 -43, -3 -47, 6 -45, 12 -38, 14 -29, 10 -20, 7 -12, 9 -3, 7 5, 0 9', BK, { k: 0.8, up: 1 });
    for (k = 0; k < 3; k++) fold(T, '-3 ' + (-31 + k * 5) + ', 5 ' + (-28 + k * 5) + ', 12 ' + (-31 + k * 5), -2, 3); groove(T, '3 -44, 1 -34, 4 -22', 1.6, 1.6); var hl = T(5 * u, -8 * u); form(T, '2 -10, 5 -13, 7 -9, 6 -4, 3 -5', ramp('#2a1a14'), { own: true, k: 0.2 }); K.lit(hl[0], hl[1], '#ffb24a'); // starved ribs, a hollow with an ember in it
    leg(false);
    // leaf kilt and mantle: one leaf at a time, each row over the one below
    for (k = 0; k < 7; k++) leaf(T, u, -9 + k * 2.9, -1 + sin(k) * 1.4, -B.lean + 0.35 - k * 0.11 + B.late * 0.05, 15 + (k * 5) % 6, LF[(k * 2 + 1) % 6]);
    for (k = 0; k < 6; k++) leaf(T, u, -14 + k * 4.8, -33 + Math.abs(k - 2) * 0.8, -B.lean + 0.6 - k * 0.2 + B.late * 0.06, 14 + (k * 3) % 5, LF[(k + 2) % 6]);
    for (k = 0; k < 6; k++) leaf(T, u, -14 + k * 4.6, -41 + Math.abs(k - 3) * 1.1, -B.lean + 0.7 - k * 0.24 + B.late * 0.04, 13 + (k * 7) % 5, LF[(k * 5) % 6]);
    if (B.up <= 0.4) arm(false);
    for (k = 0; k < 4; k++) leaf(T, u, -7 + k * 5, -46 + k * 0.8, -B.lean + 0.5 - k * 0.32 + B.late * 0.03, 12 + (k * 5) % 4, LF[(k * 4 + 3) % 6]);
    var N = sub(T, 10 * u, -50 * u, B.val(-0.26, 0.24, -0.34) + B.late * 0.03 - B.hurt * 0.5), op = mouth(B); K.Z(1);
    function antler(F, far, M) { var q = [[0, 0], [-5, -11], [-3, -21], [-9, -31], [-7, -41]].map(function (p) { return F(p[0] * u, p[1] * u); }), j; for (j = 0; j < 4; j++) K.tube(0, q[j], q[j + 1], (4.4 - j) * u, (3.4 - j * 0.9) * u, M); [[1, -14, -17], [2, 8, -29], [3, -20, -37], [1, 6, -15], [2, 1, -34]].forEach(function (t, m) { var e = F(t[1] * u, t[2] * u); K.tube(0, q[t[0]], e, 2.4 * u, 1 * u, M); if (m % 2 === (far ? 0 : 1) || m === 2) leaf(F, u, t[1], t[2], 0.5 - m * 0.4 + B.late * 0.08, 7, LF[(m * 2 + (far ? 2 : 1)) % 6]); }); leaf(F, u, -7, -40, 2.6 + B.late * 0.06, 9, LF[1]); }
    antler(sub(N, 5 * u, -10 * u, 0.42), true, BD);
    form(N, '-8 -7, -3 -13, 5 -13, 10 -9, 11 -2, 15 3, 13 7, 10 10, 8 16, 4 ' + (22 + op * 3) + '!, 0 15, -5 9, -9 1', BK, { k: 0.8, up: 1 }); fold(N, '-2 -6, 5 -6.4, 11 -4', -2.6, 4); groove(N, '1 9, 7 10.4, 12 9', 2, 1.4); groove(N, '-4 -10, -5 2', 1.4, 1.4);
    if (op) form(N, '2 9, 12 8, 10 ' + (13 + op * 4) + ', 4 ' + (14 + op * 4), ramp('#2a120c'), { own: true, k: 0.2 });
    ['-4 8, -1 9, 0 18, -4 28!, -5 18', '1 12, 4 13, 5 23, 2 33!, 0 22', '6 13, 8.4 12, 9 21, 10 28!, 6.4 21'].forEach(function (d, j) { form(sub(N, 0, 0, B.late * 0.05 * (j + 1)), d, WD, { own: true, up: 1, k: 0.6 }); }); // a beard of roots
    antler(sub(N, -2 * u, -11 * u, -0.12), false, WD);
    form(N, '3 -4, 6 -6, 10 -4, 9 -0.4, 5 0', ramp('#1c100c'), { own: true, k: 0.2 }); eye(N, u, 5.6, -3.4, 2.6, 2, '#ffb02e', '#fff2b0'); K.Z(0);
    if (B.over) { var c = T(3 * u, -39 * u), e = B.at(h1); for (k = 0; k < 3; k++) K.slash([c[0] + k * 5 * u, c[1] + k * 6 * u], K.dst(c, e) + (8 - k * 9) * u, -1.75, K.ang(c, e) + 0.12, 5 * u, ['#ffffff', '#f0f4b0', '#8fc24a']); }
  };

  // the mist troll: a stooped old thing in a drowned cloak that ends in fog, all nose and ears under its cowl, and a
  // lantern of cold light on a crooked staff that it swings like a censer
  GIANT.mist = function (W, H, anim, i, n) {
    var B = pose(W, H, anim, i, n, { leg: 33, lean: 0.5, dive: 0.2, rear: -0.3, x: 0.4 }), T = B.T, u = B.u, k;
    var SK = fin('#8fb0ae', K.SKIN), SB = fin('#5f7f88', K.SKIN), CK = ramp('#4b5a78'), CD = ramp('#333e58'), CI = ramp('#6d7fa0'), WD = K.coat(fin('#6d5a4c', K.SKIN), 6), IR = fin('#59617a', K.METAL), GL = K.finish(ramp('#8ff2e4'), K.GLOW), CW = fin('#dfe8d8', K.GLOSS);
    var g = B.key([40, -46], [8, -84], [62, -42]), hd = B.at([g[0] + (B.walk ? sin(B.t) * 2 : 0), g[1] + B.late * 0.5]), wa = B.val(-1.42, -2.05, 0.02) + (B.walk ? sin(B.t) * 0.05 : 0) - B.hurt * 0.4;
    function at(d, e) { return [hd[0] + (cos(wa) * d - sin(wa) * (e || 0)) * u, hd[1] + (sin(wa) * d + cos(wa) * (e || 0)) * u]; }
    function staff() {
      var F = K.frame(hd[0], hd[1], wa + 1.57), lo = B.up || B.hit ? 34 : 46; form(F, '-1.6 ' + lo + ', 1.4 ' + lo + ', 2.2 20, 1.2 4, 2.4 -14, 1.8 -30, 5 -41, 13 -46, 19 -42, 20 -36!, 16 -39, 12 -41, 7 -37, 4.6 -28, 5 -13, 3.6 4, 4.6 20', WD, { up: 1 }); groove(F, '1 0, 2 -12, 1 -26', 1.4, 1.2);
      var p = F(19.6 * u, -37 * u), sw = B.val(0, 0.5, -1.1) + (B.walk ? sin(B.t - 1.1) * 0.3 : B.late * 0.1) + B.hurt * 0.6, L = K.frame(p[0], p[1], sw), q = L(0, 13 * u);
      K.line(0, p, L(0, 6 * u), '#2a3044'); form(L, '-4 6.6, 0 3.6, 4 6.6, 5 9, -5 9', IR, { own: true }); form(L, '-4 9, 4 9, 4.6 14, 3.6 19, -3.6 19, -4.6 14', GL, { own: true }); form(L, '-5 18.4, 5 18.4, 4 22, 0 24.6, -4 22', IR, { own: true }); K.line(0, L(0, 9 * u), L(0, 18 * u), '#2a3044');
      K.lit(q[0] - u, q[1], '#ffffff'); K.lit(q[0] + u * 1.4, q[1] + u, '#ffffff');
      for (var j = 0; j < 7; j++) { var a = j * 0.9 + B.t * 0.5, r = (8 + (j * 5 + i) % 6) * u; K.lit(q[0] + cos(a) * r, q[1] + sin(a) * r * 0.9, j % 2 ? '#c8fff4' : '#6fd8d0'); }
    }
    function sleeve(far) {
      var h = far ? B.hurt ? B.at([34, -60]) : B.at(B.key([31, -37 + B.late], [26, -78], [40, -26])) : hd, A; if (!far) K.Z(1);
      A = armOf(B, T(far ? 0 : 3 * u, far ? -39 * u : -37 * u), h, { m: far ? CD : CK, m2: far ? SB : SK, len: [23, 23], root: far ? 0 : -4, muscle: 0, upper: '-6 -4, -2 -9, 4 -9, 7 -4, 6.6 6, 6 16, 6 26, -5 26, -6 14, -7 4', fore: '-3 -4, 0 -5, 3.6 -4, 4.4 4, 3.4 14, 3 22, -3 22, -3.4 12, -4 4' });
      form(A.F, '-6 -6, 0 -8, 7 -6, 9 2, 13 9, 14 18!, 9 14, 6 19!, 3 12, -1 15!, -4 9, -7 3', far ? CD : CK, { own: true, k: 0.6 }); groove(A.F, '2 -4, 6 12', 1.6, 2); // the torn sleeve
      if (far) { h.u = u * 0.9; hand(h, B.val(0.5, 2.4, 0), SB, 0.3, CW, 1.3); } else fist(hd, wa + 1.57, SK, 0.8); if (!far) K.Z(0);
    }
    legOf(B, true, { m: SK, mb: SB, len: [17, 17], base: 2, stride: 20, wide: 6, gap: 3, thigh: '-6 -5, 0 -7, 7 -5, 7 4, 5 12, 4 18, -4 18, -5 10, -7 4', shin: '-4 -4, 0 -5, 5 -3, 4 4, 3 17, -3 17, -5 6', foot: '-5 -3, 2 -4, 9 -0.5, 16 1.5, 20 4!, 14 5!, -7 5!, -8 1' });
    legOf(B, false, { m: SK, mb: SB, len: [17, 17], base: 2, stride: 20, wide: 6, gap: 3, thigh: '-6 -5, 0 -7, 7 -5, 7 4, 5 12, 4 18, -4 18, -5 10, -7 4', shin: '-4 -4, 0 -5, 5 -3, 4 4, 3 17, -3 17, -5 6', foot: '-5 -3, 2 -4, 9 -0.5, 16 1.5, 20 4!, 14 5!, -7 5!, -8 1' });
    sleeve(true); if (B.up > 0.4) staff();
    // the cloak: wide at the hem, rags that lag behind the step and thin out into fog
    var C = sub(T, 0, 0, -B.lean * 0.55), w = B.walk ? sin(B.t - 1.4) * 3 : B.late * 1.2, rag = function (x, y, q) { return (x + w * q) + ' ' + y; };
    form(C, '-16 -38, -22 -28, -25 -14, -29 2, ' + rag(-36, 16, 1) + ', ' + rag(-43, 28, 1.6) + '!, ' + rag(-31, 23, 1.2) + ', ' + rag(-29, 33, 1.3) + '!, ' + rag(-21, 22, 0.9) + ', ' + rag(-15, 34, 1) + '!, ' + rag(-9, 21, 0.7) + ', ' + rag(-2, 31, 0.8) + '!, ' + rag(3, 19, 0.5) + ', 9 24!, 10 8, 14 -6, 20 -20, 20 -34, 8 -46, -6 -46', CK, { k: 0.6 });
    groove(C, '-8 -36, -17 -16, -24 14', 2.2, 4); groove(C, '-1 -34, -8 -10, -12 18', 2.2, 4); groove(C, '8 -28, 1 -4, 0 16', 2.2, 4); fold(C, '18 -30, 6 -16, -4 -20, -12 -34', 1.8, 6);
    patch(C, '-38 12, -26 14, -14 13, 0 12, 12 10, 12 40, -50 40', { tone: 1 }); patch(C, '8 -44, 24 -36, 22 -20, 14 -4, 12 16, 6 20, 8 0, 12 -20', { M: CI }); // the lining turned out in front
    for (k = 0; k < 9; k++) { var fx = B.hip[0] + (-34 + k * 8 + sin(B.t + k * 1.7) * 2.4) * u, fy = B.gy - (2 + (k * 7) % 5) * u; K.puff(0, fx, fy, (2.6 + (k * 3) % 3) * u, k % 2 ? '#a8bcc8' : '#7d93a8', true); } // it walks in its own fog
    if (B.up <= 0.4 && !B.hit) staff();
    var N = sub(T, 15 * u, -45 * u, B.val(-0.36, 0.1, -0.3) + B.late * 0.03 - B.hurt * 0.4), op = mouth(B); K.Z(1);
    form(N, '6 -6, 14 -8, 22 -14, 33 -19!, 28 -10, 19 -4, 9 -1', SB, { own: true, k: 0.5 }); // far ear pokes out past the cowl
    form(N, '-4 -6, 3 -9, 9 -8, 12 -4, 18 0, 24 6, 25 11, 21 11, 16 8, 12 8, ' + (14) + ' ' + (13 + op * 4) + ', 9 ' + (17 + op * 5) + ', 1 15, -4 8', SK, {}); if (op) form(N, '3 10, 12 9, 13 ' + (11 + op * 4) + ', 6 ' + (13 + op * 3), ramp('#241020'), { own: true, k: 0.2 }); else groove(N, '12.6 10.4, 8 11.4, 3 9.6', 2, 1.4); teeth(N, u, 10, 10, 6, 10.6, 2, 1.8, '#dfe8d8'); fold(N, '14 2, 18 6, 23 10', 1.4, 3);
    form(N, '-16 14, -19 2, -18 -10, -11 -19, 0 -23, 9 -19, 13 -10, 11 -6, 6 -12, 1 -11, -2 -4, -1 5, 2 13, -4 17, -9 14, -12 20', CK, { own: true, k: 0.8 }); fold(N, '12 -8, 4 -14, -3 -8, -3 4, 1 13', 2.4, 4); groove(N, '-6 -18, -12 -8, -13 6', 1.8, 2.4); // the cowl
    form(N, '-4 -4, -10 -12, -22 -20, -31 -22!, -24 -13, -14 -4, -6 1', SK, { own: true, k: 0.5 }); groove(N, '-6 -4, -22 -17', 1.8, 1.8); // near ear
    form(N, '3 -5, 7 -6.6, 11 -4, 10 -1, 5 -0.6', ramp('#1c2436'), { own: true, k: 0.2 }); eye(N, u, 6, -3.8, 2.8, 1.8, '#8ff2e4', '#ffffff');
    for (k = 0; k < 3; k++) form(sub(N, (2 + k * 3) * u, 15 * u, -B.lean * 0.2 + B.late * 0.08), '-1.6 -3, 1.6 -3, 1 6, ' + (-1 + k * 0.6) + ' ' + (14 - k * 3) + '!, -1.4 5', ramp('#c8d6d8'), { own: true, up: 1 }); K.Z(0); // wisps of beard
    if (B.hit) { K.front(3); staff(); K.level(0); }
    sleeve(false);
    if (B.over) { var c = T(3 * u, -37 * u), e = at(38, 20); K.slash(c, K.dst(c, e), -2.2, K.ang(c, e), 13 * u, ['#ffffff', '#c8fff4', '#6fd8d0', '#3a8a9a']); for (k = 0; k < 6; k++) K.puff(0, e[0] + (k - 2) * 5 * u, B.gy - (3 + (k * 5) % 9) * u, (3 + k % 3) * u, k % 2 ? '#c8dce0' : '#8fb0c0', true); }
  };

  // the cyclops at the gate: a hoplite built like a wall, bronze from crest to greaves, one eye in the helmet's slot; a
  // round shield before it, a spear drawn back over the shoulder and driven through
  GIANT.guard = function (W, H, anim, i, n) {
    var B = pose(W, H, anim, i, n, { leg: 43, lean: 0.06, dive: 0.34, rear: -0.2, x: 0.4 }), T = B.T, u = B.u, k;
    var SK = fin('#b27a5a', K.SKIN), SB = fin('#855640', K.SKIN), BZ = fin('#c08a3e', K.METAL), BD = fin('#8a5a30', K.METAL), IR = fin('#a8b4c8', K.METAL), CR = K.coat(ramp('#c02c34'), 1), CL = ramp('#a02834'), CB = ramp('#6e1c2c'), LT = ramp('#7a4a30'), WD = K.coat(fin('#7a5a3c', K.SKIN), 6);
    var g = B.key([18, -44], [-14, -84], [46, -62]), hd = B.at([g[0], g[1] + B.late * 0.5]), wa = B.val(-1.42, -0.12, 0.1) - B.hurt * 0.25, po = pole(B, hd, wa, 26); hd = po[0]; wa = po[1];
    function at(d, e) { return [hd[0] + (cos(wa) * d - sin(wa) * (e || 0)) * u, hd[1] + (sin(wa) * d + cos(wa) * (e || 0)) * u]; }
    function spear() { var F = K.frame(hd[0], hd[1], wa + 1.57); form(F, '-1.5 42, 1.5 42, 1.5 -52, -1.5 -52', WD, { bev: 1.2 }); form(F, '-2 40, 2 40, 1 48, 0 52!, -1 48', IR, { own: true }); form(F, '-2.4 -48, 2.4 -48, 2.8 -53, 6 -59, 4 -70, 0 -80!, -4 -70, -6 -59, -2.8 -53', IR, { own: true, bev: 1.6 }); groove(F, '0 -52, 0 -76', 1.8, 1.4); form(F, '-3 -47, 3 -47, 5 -40, 3 -33, 1 -38, -1 -31, -3 -37, -5 -40', CR, { own: true, tex: 1 }); }
    function greave(L) { form(L.F, '-1 0, 1 0, 1 1, -1 1', SK, {}); }
    function leg(far) {
      var L = legOf(B, far, { m: SK, mb: SB, len: [22, 21], base: 2, stride: 26, lift: 8, wide: 11, boot: 1 }), F = bone(L.kn, L.an, 21), M = far ? BD : BZ;
      form(F, '-6 1, -1 -7, 6 -6, 8 -1, 7 7, 5.4 18, 6 21, -5 21, -6 14, -8 7', M, { own: true }); groove(F, '3 -3, 4.6 6, 2 19', 1.4, 2); fold(F, '-7 2, 0 4, 8 1', 1.8, 3); // greave with a knee cop
      var f = K.frame(L.an[0], L.an[1], L.ft[2] * 0.4); form(f, '-6 -1, 3 -2, 8 0, 9 3, -7 3', LT, { own: true, k: 0.5 });
      return L;
    }
    function arm(far) {
      var h = far ? B.at(B.key([30 + (B.walk ? sin(B.t) * 2 : 0), -57 + B.late * 0.5], [36, -62], [24, -52])) : hd; if (B.hurt && far) h = B.at([26, -50]); if (!far) K.Z(1);
      var A = armOf(B, T(far ? 2 * u : 1 * u, far ? -39 * u : -38 * u), h, { m: far ? SB : SK, len: [24, 23], root: far ? 0 : -5, upper: '-8.6 -4, -4 -9.6, 3 -10.4, 9.4 -6, 10.6 1, 8.4 9, 8.6 16, 6 25, -5 25, -7.4 17, -8.6 8' });
      form(A.F, '-7 5, 9 5, 7 20, -6 20', far ? BD : BZ, { own: true, bev: 1.6 }); groove(A.F, '1 6, 1.4 19', 1.6, 1.6); // vambrace
      if (!far) K.Z(0); return h;
    }
    leg(true);
    // short cloak behind
    var sw = B.walk ? sin(B.t - 1.2) * 3 : B.late, C = sub(T, 0, 0, -B.lean); form(C, '-6 -46, -16 -42, -22 -28, -25 -12, ' + (-30 - sw * 1.4 - B.hit * 8) + ' 6, ' + (-26 - sw) + ' 14!, ' + (-20 - sw) + ' 7, ' + (-14 - sw * 0.6) + ' 13!, -8 4, 2 -20', CL, { k: 0.5 }); groove(C, '-9 -38, -16 -16, -20 6', 2.2, 4); groove(C, '-14 -36, -22 -10, -26 8', 1.8, 3);
    if (B.up > 0.4) spear();
    // muscled cuirass
    form(T, '-11 4, -13 -5, -12 -15, -16 -26, -18 -36, -14 -44, -5 -48, 5 -47, 13 -42, 18 -34, 19 -26, 16 -16, 14 -6, 13 3, 2 7', BZ, { k: 0.8 });
    fold(T, '2 -26, 9 -22, 19 -24', -3.4, 6); groove(T, '12 -22, 12 -8', 1.8, 2); groove(T, '4 -14, 14 -14.5', 1.5, 1.8); groove(T, '3 -8, 13 -8.5', 1.5, 1.8); fold(T, '-14 -34, -7 -24, -6 -10', 2, 6); fold(T, '-14 -40, 0 -42, 14 -40', 1.6, 3);
    leg(false);
    for (k = 0; k < 7; k++) form(sub(T, (-11 + k * 4) * u, 2 * u, -B.lean + (3 - k) * 0.05 + (B.walk ? sin(B.t - 0.6 + k * 0.3) * 0.08 : 0)), '-2.4 0, 2.4 0, 2.4 13, 0 15.4, -2.4 13', k % 2 ? CB : CL, { own: true, k: 0.5 }); // pteruges
    for (k = 0; k < 7; k++) { var st = sub(T, (-11 + k * 4) * u, 2 * u, -B.lean + (3 - k) * 0.05)(0, 12 * u); K.px(0, st[0], st[1], '#ffd97a'); }
    form(T, '-13 -1, 0 2, 14 -2, 14 4, 0 8, -13 5', LT, { own: true, bev: 1.8 }); form(T, '4 0, 10 -1, 10 5, 4 6.4', BZ, { own: true, bev: 1.6 });
    // helmet: crest first, cheek guards, one slot, one eye
    var N = sub(T, 6 * u, -50 * u, B.val(0, -0.12, -0.3) + B.late * 0.02 - B.hurt * 0.4); form(N, '-7 6, -6 -4, 5 -4, 7 5, 0 9', SB, {}); K.Z(1);
    form(N, '7 -20, 1 -30, -9 -33, -19 -28, -25 -17, -27 -3, ' + (-30 - sw * 0.6) + ' 10!, -21 3, -17 -8, -12 -17, -4 -20', CR, { own: true, tex: 1, k: 0.6 }); fold(N, '6 -20, -6 -23, -15 -14, -20 0', 2, 4);
    form(N, '-10 0, -11 -9, -7 -18, 1 -21.5, 9 -18, 13 -11, 13 -5, 15.6 0, 14 3, 12 9, 7 12.6!, 5 5, 1 6, -3 10, -8 8', BZ, { own: true, k: 0.85 });
    fold(N, '-11 -8, 0 -11, 13 -9', 2, 3); form(N, '3 -8, 12 -8.6, 12.6 -2, 8 -1, 6.6 7, 4.6 4, 3 -1', ramp('#1c1016'), { own: true, k: 0.2 });
    var ey = N(5.6 * u, -6.6 * u); if (K.blink()) K.rc(0, ey[0], ey[1] + 2 * u, 5 * u, 1, '#8a5a40'); else { K.rc(0, ey[0], ey[1], Math.max(3, 5.6 * u), Math.max(2, 4 * u), '#fff2dc'); K.rc(0, ey[0] + 2.2 * u, ey[1], Math.max(2, 2.8 * u), Math.max(2, 4 * u), '#e0701c'); K.rc(0, ey[0] + 3 * u, ey[1] + 1 * u, Math.max(1, 1.4 * u), Math.max(1, 2 * u), '#2a0c10'); }
    form(N, '-8 -13, -1 -16, 6 -14, 4 -12, -1 -13.4, -6 -10.6', BD, { own: true, k: 0.4 }); K.Z(0);
    // shield arm: the bowl of the shield faces the enemy
    var sh = arm(true), Q = K.frame(sh[0] + 6 * u, sh[1], 0.12 + T.a * 0.4); K.front(2); form(Q, '-9 0, -8 -14, -3 -24, 3 -27, 9 -20, 12 -8, 12 6, 9 19, 3 26, -3 24, -8 14', BZ, { own: true, k: 0.6 }); fold(Q, '3 -23, 8 -10, 8 8, 3 22', 2.4, 3); patch(Q, '-6 -14, 2 -21, 7 -8, 7 8, 2 20, -6 14', { M: fin('#7a2030', K.SKIN) });
    form(Q, '-1 -5, 4 -8, 8 -3, 8 4, 4 9, -1 6', IR, { own: true }); groove(Q, '1 -19, 4 -9', 1.6, 1.4); groove(Q, '1 18, 4 9', 1.6, 1.4); K.level(0);
    if (B.up <= 0.4) { K.front(2); spear(); K.level(0); }
    arm(false); K.Z(1); fist(hd, wa + 1.57, SK, 0.95);
    var P = sub(T, 0, -40 * u, 0); form(P, '-12 4, -12.6 -4, -7 -10, 2 -11, 9 -7, 11 1, 7 6, -1 5, -7 8', BZ, { own: true }); fold(P, '-12 0, -2 -4, 11 -2', 1.8, 4); var bs = P(-1 * u, 0); K.rc(0, bs[0], bs[1], Math.max(1, 1.6 * u), Math.max(1, 1.6 * u), '#ffe9a0'); K.Z(0);
    if (B.over) for (k = -2; k <= 2; k++) { var e0 = at(-26 + Math.abs(k) * 9, k * 4), e1 = at(74 - Math.abs(k) * 11, k * 4.4), m = Math.ceil(K.dst(e0, e1)), j; for (j = 0; j < m; j++) if (j / m > 0.12 * Math.abs(k)) K.lit(e0[0] + (e1[0] - e0[0]) * j / m, e0[1] + (e1[1] - e0[1]) * j / m, k ? (j % 3 ? '#ffe9b8' : '#e0a860') : '#ffffff'); } // the thrust's wake
  };

  // the cyclops smith: a furnace of a man, all belly and forearms, scorched apron, goggles pushed off the one eye, a beard
  // that still smoulders; tongs with a hot blank in one hand, the sledge in the other
  GIANT.smith = function (W, H, anim, i, n) {
    var B = pose(W, H, anim, i, n, { leg: 30, lean: 0.12, dive: 0.42, rear: -0.24, x: 0.42 }), T = B.T, u = B.u, k;
    var SK = fin('#c08260', K.SKIN), SB = fin('#8e5a46', K.SKIN), AP = fin('#6a4632', K.SKIN), AD = fin('#4a3028', K.SKIN), BT = fin('#3a2c30', K.SKIN), IR = fin('#7f8aa0', K.METAL), ID = fin('#4c5468', K.METAL), HOT = K.finish(ramp('#ff9a2e'), K.GLOW), BR = K.coat(ramp('#b8421e'), 1), WD = K.coat(fin('#7a5a3c', K.SKIN), 6), GD = fin('#d8a23c', K.METAL), GV = fin('#5a3a2e', K.SKIN);
    var g = B.key(B.walk ? [20, -42] : [22, -36], [-10, -94], [50, -36]), hd = B.at([g[0] + (B.walk ? sin(B.t) * 3 : 0), g[1] + B.late * (B.walk ? 1.4 : 0.5)]), wa = B.val(B.walk ? 0.3 : 0.62, -2.45, 0.5) + (B.walk ? sin(2 * B.t - 2) * 0.12 : 0) - B.hurt * 0.2; // the hammer rests on its head only while he stands
    function at(d, e) { return [hd[0] + (cos(wa) * d - sin(wa) * (e || 0)) * u, hd[1] + (sin(wa) * d + cos(wa) * (e || 0)) * u]; }
    function sledge() {
      var F = K.frame(hd[0], hd[1], wa + 1.57); form(F, '-1.9 14, 1.9 14, 1.9 -34, -1.9 -34', WD, { bev: 1.3 }); form(F, '-2.8 14, 2.8 14, 2.8 8, -2.8 8', GV, { own: true });
      form(F, '-15 -27!, -9 -29, 9 -29, 15 -27!, 16 -36, 15 -45!, 9 -43, -9 -43, -15 -45!, -16 -36', ID, { own: true, bev: 2.2 }); groove(F, '-9 -29, -9 -43', 2, 1.4); groove(F, '9 -29, 9 -43', 2, 1.4); form(F, '-4 -28, 4 -28, 4 -46, -4 -46', GD, { own: true, bev: 1.4 });
      form(F, '12 -28, 16 -27, 17 -36, 16 -45, 12 -44, 13 -36', HOT, { own: true }); // the face still glows
    }
    function arm(far) {
      var h = far ? B.hurt ? B.at([36, -40]) : B.at(B.key([38 + (B.walk ? sin(B.t) * -3 : 0), -50 + B.late], [34, -58], [22, -40])) : hd; if (!far) K.Z(1);
      var A = armOf(B, T(far ? 2 * u : 1 * u, far ? -36 * u : -35 * u), h, { m: far ? SB : SK, len: [23, 22], root: far ? 0 : -5, upper: '-10 -4, -5 -11, 3 -12, 11 -7, 12.6 2, 10 10, 10 17, 7 25, -6 25, -8.6 17, -10 7', fore: '-7 -4, 0 -6, 7 -4, 11.6 4, 10.6 12, 7 21, -6 21, -9 13, -10 4' });
      form(A.F, '-9 9, -4 7, 5 7, 12 10, 11 16, 8 21, -7 21, -10 15', GV, { own: true }); groove(A.F, '-9 13, 11 13.4', 1.5, 1.2); // gauntlet cuff
      if (!far) K.Z(0); return h;
    }
    function boot(far) { var L = legOf(B, far, { m: AD, mb: BT, len: [16, 15], base: 2, stride: 22, lift: 6, wide: 9, boot: 1, thigh: '-10 -7, 0 -10, 10 -7, 12 2, 9.6 11, 8 18, -7 18, -9.6 11, -12 3', shin: '-7 -3, 0 -5, 7 -3, 7.6 4, 6 14, -6 14, -8 6', foot: '-7 -5, 3 -6, 9 -3, 15 -0.5, 16.4 5!, -8 5!, -8.4 0', fm: BT, fb: BT }), F = bone(L.kn, L.an, 15); form(F, '-7.6 4, 7.6 4, 6.6 9, -6.6 9', BT, { own: true, bev: 1.4 }); var f = K.frame(L.an[0], L.an[1], L.ft[2] * 0.4); form(f, '8 -3, 14 -1, 16.4 5!, 8 5!', ID, { own: true }); }
    boot(true);
    var th = arm(true), P = K.frame(th[0], th[1], -0.62 + B.up * 0.4 + B.hit * 0.9); // tongs and the hot blank
    if (!B.hurt) { form(P, '-9 -1.4, 3 -1.6, 10 -4, 18 -1.4, 17.6 0, 10 -1.6, 3 1, -9 0.6', ID, { own: true }); form(P, '-9 1, 3 -0.6, 10 3, 18 1, 17.6 2.6, 10 5, 3 1.6, -9 2.6', ID, { own: true }); form(P, '15 -2.6, 27 -3.6, 34 0!, 27 3.6, 15 3', HOT, { own: true }); var hp = P(26 * u, 0); K.lit(hp[0], hp[1], '#ffffff'); for (k = 0; k < 4; k++) K.lit(hp[0] + (k * 3 - 4) * u, hp[1] - (5 + ((k * 5 + i * 2) % 11)) * u, k % 2 ? '#ffd36b' : '#ff7a2e'); }
    fist(th, -0.4, GV, 0.95); if (B.up > 0.4) sledge();
    form(T, '-13 5, -18 -5, -19 -18, -21 -30, -18 -41, -9 -47, 4 -48, 14 -44, 20 -36, 23 -26, 27 -14, 26 -2, 18 7, 5 11, -6 10', SK, { k: 0.85 });
    fold(T, '-16 -34, -9 -24, -10 -10', 2.2, 7); fold(T, '-18 -4, -8 2, 0 4', -2, 5);
    boot(false);
    var A = sub(T, 0, 0, 0), q = B.walk ? sin(B.t - 0.8) * 1.6 : B.late * 0.4; form(A, '6 -39, 17 -40, 24 -28, 29 -14, 29 -1, ' + (27 + q) + ' 13, ' + (24 + q) + ' 21!, ' + (17 + q) + ' 18, ' + (9 + q) + ' 23!, ' + (3 + q) + ' 17, 0 4, 0 -14, 3 -28', AP, { own: true, k: 0.7 });
    fold(A, '4 -22, 14 -20, 26 -22', -2.6, 6); groove(A, '9 4, 8 17', 1.8, 3); groove(A, '18 4, 19 16', 1.8, 3); patch(A, '-2 12, 10 14, 30 9, 30 26, -2 26', { tone: 1 }); // scorched hem
    form(A, '7 -10, 20 -11, 21 0, 8 1', AD, { own: true, bev: 1.4 }); form(A, '10 -17, 12 -17, 12 -8, 10 -8', IR, { own: true }); form(A, '15 -18, 18 -16, 17 -8, 15.4 -8', IR, { own: true }); // tools in the pocket
    form(T, '-19 -9, -8 -4, 2 -4, 2 1, -8 1.6, -18 -3', AD, { own: true, bev: 1.6 }); form(T, '-15 -43, -11 -46, 2 -40, 9 -37, 7 -33, -2 -36', AD, { own: true, bev: 1.6 }); // straps
    if (B.up <= 0.4 && !B.hit) { K.front(2); sledge(); K.level(0); }
    var N = sub(T, 8 * u, -47 * u, B.val(-0.06, -0.3, 0.1) + B.late * 0.03 - B.hurt * 0.45), op = mouth(B); K.Z(1);
    form(N, '-11 4, -12 -7, -8 -16, 1 -19.6, 9 -17.6, 13 -12, 13.6 -6, 18 -1, 16.4 4, 13 7, 5 12, -6 10', SK, { k: 0.9 }); form(N, '-6 -3, -10 -5, -11 0, -8 4, -5 2', SB, { own: true, k: 0.6 });
    if (op) form(N, '4 6, 14 5, 14 ' + (8 + op * 5) + ', 6 ' + (10 + op * 4), ramp('#4a1418'), { own: true, k: 0.2 });
    form(N, '-9 4, -4 8, 3 ' + (8 + op * 5) + ', 9 ' + (8.6 + op * 5) + ', 14 ' + (6 + op * 5) + ', 17 ' + (9 + op * 5) + ', 17 ' + (18 + op * 4) + ', 12 ' + (28 + op * 3) + '!, 9 21, 4 30!, 1 21, -4 26!, -6 16', BR, { own: true, tex: 1 }); form(N, '3 5, 10 3, 16 5, 19 9!, 13 8, 8 8, 2 10!', BR, { own: true, tex: 1 }); // beard and moustache
    for (k = 0; k < 4; k++) { var bp = N((4 + k * 3.4) * u, (19 + (k * 7) % 6) * u); K.lit(bp[0], bp[1], k % 2 ? '#ffd36b' : '#ff8a3a'); }
    var ey = N(5.4 * u, -8 * u); form(N, '3 -10, 8 -12, 13.4 -9.6, 13.6 -4, 9 -2, 4 -3.6', ramp('#fff0d6'), { own: true, k: 0.6 }); if (K.blink()) form(N, '2 -11, 8 -13, 14.4 -10, 14.4 -4, 9 -1.6, 3 -3', SK, { own: true }); else { var ir = N(10 * u, -7 * u); K.rc(0, ir[0] - 1.6 * u, ir[1] - 2 * u, Math.max(2, 3.6 * u), Math.max(2, 4 * u), '#3f8a5a'); K.rc(0, ir[0], ir[1] - 1 * u, Math.max(1, 1.8 * u), Math.max(1, 2 * u), '#141018'); K.px(0, ir[0], ir[1] - 1.4 * u, '#ffffff'); }
    form(N, '1 -11, 7 -15, 14.6 -11.6, 14 -9, 8 -11.4, 2 -8.4', BR, { own: true, tex: 1 }); // the one brow
    form(N, '-13 -8, -8 -13, 3 -17, 13 -15.4, 13 -13, 3 -14, -7 -10, -12 -5', AD, { own: true, k: 0.5 }); form(N, '0 -20, 5 -23, 11 -21.6, 13.4 -17, 10 -13.6, 4 -14, 0.6 -16.6', IR, { own: true }); form(N, '3 -19, 7 -20.6, 10.6 -18, 8 -15.6, 4 -16', K.finish(ramp('#7ab8d8'), K.GLOSS), { own: true }); K.Z(0); // goggles
    if (B.hit) { K.front(3); sledge(); K.level(0); }
    arm(false); K.Z(1); fist(hd, wa + 1.57, GV, 1.05); K.Z(0);
    if (B.over) { var c = T(1 * u, -35 * u), e = at(37); K.slash(c, K.dst(c, at(46)), -2.2, K.ang(c, e), 14 * u, ['#ffffff', '#ffe9a0', '#ff9a2e', '#c4401e']); K.dust(0, e[0], B.gy - 1, 8, Math.max(1, u * 1.4), '#7a6458'); for (k = 0; k < 16; k++) { var a = -0.15 - (k / 15) * 2.8, r = (12 + (k * 7) % 17) * u; K.lit(e[0] + cos(a) * r, B.gy - 3 * u + sin(a) * r * 0.8, k % 3 ? '#ffd36b' : '#ffffff'); K.lit(e[0] + cos(a) * (r - 2 * u), B.gy - 3 * u + sin(a) * (r - 2 * u) * 0.8, '#ff8a2e'); } }
  };

  // the stone giant: a cliff in the shape of a man, split into blocks, a pine rooted on its shoulder, a beard of
  // dripstone, a hide round its hips; it swings a broken temple column
  GIANT.stone = function (W, H, anim, i, n) {
    var B = pose(W, H, anim, i, n, { leg: 32, lean: 0.3, dive: 0.4, rear: -0.36, x: 0.42, dip: 2 }), T = B.T, u = B.u, k;
    var RK = K.coat(fin('#8b8a86', K.STONE), 3), RD = K.coat(fin('#5f606c', K.STONE), 3), RL = K.coat(fin('#a9a598', K.STONE), 3), MB = K.coat(fin('#d8d0bc', K.STONE), 0), MS = K.coat(ramp('#5b8f3c'), 1), HD = K.coat(ramp('#7a5236'), 1), LT = ramp('#5a3a2a'), PN = K.coat(ramp('#2f7048'), 1), TR = K.coat(fin('#6a4c38', K.SKIN), 6);
    var g = B.key(B.walk ? [22, -43] : [24, -34], [-10, -98], [52, -34]), hd = B.at([g[0] + (B.walk ? sin(B.t) * 3 : 0), g[1] + B.late * (B.walk ? 1.6 : 0.4)]), wa = B.val(B.walk ? 0.24 : 0.72, -2.5, 0.5) + (B.walk ? sin(2 * B.t - 2) * 0.07 : 0) - B.hurt * 0.2; // walking, it carries the column clear of the ground
    function at(d) { return [hd[0] + cos(wa) * d * u, hd[1] + sin(wa) * d * u]; }
    function rock(F, d, M, o) { o = o || {}; o.own = true; o.bev = o.bev || Math.max(1.4, 3.2 * u); return form(F, d, M, o); }
    function column() {
      var F = K.frame(hd[0], hd[1], wa + 1.57);
      rock(F, '-5 16!, 5 15!, 6 -20!, 6.6 -34!, -6.6 -34!, -6 -20!', MB); for (var j = 0; j < 3; j++) groove(F, (-3 + j * 3) + ' 14, ' + (-3.6 + j * 3.6) + ' -33', 2.2, 1.4); // flutes
      rock(F, '-7 12!, -2 19!, 1 15!, 4 21!, 7 13!, 6 8!, -6 8!', MB); rock(F, '-8 -33!, 8 -33!, 9.4 -39!, 13 -42!, 12.6 -47!, 4 -48!, 2 -45!, -4 -49!, -12 -47!, -13 -42!, -9.4 -39!', MB); groove(F, '-9 -39, 9 -39', 2.4, 1.4); patch(F, '-14 -50, 2 -50, 4 -44, -2 -40, -14 -40', { M: MS, tex: 1, rag: true });
    }
    function leg(far) {
      var M = far ? RD : RK, hp = T(far ? -6 * u : 6 * u, u), ft = foot(B, far, 2, 22, 7, 10), an = [ft[0] - u, ft[1] - (6 + ft[2] * 2) * u], kn = K.ik(hp, an, 17 * u, 14 * u, -1), F;
      F = bone(hp, kn, 17); rock(F, '-10 -6!, 2 -10!, 11 -5!, 11 8!, 7 18!, -7 18!, -11 7!', M);
      F = bone(kn, an, 14); rock(F, '-8 -4!, 0 -8!, 9 -5!, 9.6 3!, 8 13!, -8 13!, -10 4!', M); fold(F, '-9 2, 0 4, 9 1', 2, 3);
      F = K.frame(an[0], an[1], ft[2] * 0.4); rock(F, '-9 -4!, 4 -6!, 12 -2!, 17 2!, 17 6!, -10 6!', M); groove(F, '8 -1, 9 6', 2.4, 1.6); groove(F, '13 1, 13.4 6', 2.2, 1.5);
    }
    function arm(far) {
      var h = far ? B.hurt ? B.at([36, -40]) : B.walk ? at(17) : B.at(B.key([44, -26 + B.late * 0.5], [28, -60], [34, -16])) : hd, M = far ? RD : RK, sh = T(far ? 0 : 1 * u, far ? -43 * u : -42 * u), el = K.ik(sh, h, 26 * u, 25 * u, 1), F; if (!far) K.Z(1);
      F = bone(sh, el, 26); rock(F, '-9 -4!, 0 -10!, 9 -5!, 9 10!, 7 24!, -7 25!, -10 10!', M); groove(F, '-4 2, 1 9, -1 15, 4 21', 2.4, 1.4);
      F = bone(el, h, 25); rock(F, '-8 -5!, 1 -8!, 9 -4!, 13 8!, 11 18!, 6 23!, -7 23!, -12 14!, -11 3!', far ? RD : RL); fold(F, '-11 6, 0 10, 12 7', 3, 3); groove(F, '5 -6, 2 0, 6 5', 2.6, 1.4); groove(F, '-6 12, -1 16, -3 22', 2.6, 1.4);
      F = K.frame(h[0], h[1], far ? 0.1 : wa + 1.57); rock(F, '-9 -6!, 2 -9!, 9 -6!, 11 1!, 8 8!, -3 9!, -10 5!', M); groove(F, '10 -2.6, 2 -2.4', 2.6, 1.6); groove(F, '11 1.6, 2 1.8', 2.6, 1.6); groove(F, '9 5.4, 2 5.4', 2.4, 1.5);
      if (!far) K.Z(0);
    }
    leg(true); arm(true); if (B.up > 0.4) column();
    var P = sub(T, -10 * u, -46 * u, -B.lean + B.late * 0.03 - (B.walk ? sin(2 * B.t - 1) * 0.04 : 0)); // the pine
    form(P, '-2 6, 2 6, 1 -20, -1 -20', TR, { own: true }); [['-13 -4, -8 -8, 0 -13, 8 -8, 13 -4, 6 -2, 3 0, 0 -2, -4 0, -7 -2'], ['-10 -13, -6 -17, 0 -22, 6 -17, 10 -13, 5 -11, 0 -12, -5 -11'], ['-7 -21, -3 -26, 0 -34!, 3 -26, 7 -21, 3 -19.6, 0 -20.6, -3 -19.6']].forEach(function (d) { form(P, d[0], PN, { own: true, tex: 1 }); });
    rock(T, '-13 -6!, 0 -9!, 14 -7!, 15 5!, 4 10!, -8 9!, -14 4!', RD); rock(T, '-11 -21!, 4 -23!, 16 -20!, 18 -10!, 13 -3!, -8 -3!, -14 -10!', RK); fold(T, '-12 -10, 2 -7, 17 -11', 2, 3);
    rock(T, '-20 -43!, -8 -52!, 8 -52!, 20 -45!, 25 -32!, 20 -20!, 7 -16!, -9 -18!, -20 -28!', RK); fold(T, '-2 -40, 3 -28, 16 -25, 24 -30', -3, 4); groove(T, '-14 -44, -6 -36, -9 -26', 2.6, 1.6); groove(T, '-6 -36, 2 -34', 2.2, 1.4); patch(T, '-26 -56, 14 -58, 16 -48, 4 -45, -8 -46, -18 -36, -26 -34', { M: MS, tex: 1, rag: true });
    leg(false);
    var L = sub(T, 1 * u, 2 * u, -B.lean + (B.walk ? sin(B.t - 0.8) * 0.1 : B.late * 0.02)); form(L, '-15 -6, 0 -3, 15 -7, 17 4, 14 16, 10 11, 7 20, 2 13, -3 21, -7 13, -12 17, -16 5', HD, { own: true, tex: 1, k: 0.6 }); form(L, '-15 -8, 0 -5, 15 -9, 15.6 -4, 0 0, -15.6 -3', LT, { own: true, bev: 1.6 }); form(L, '2 -5, 8 -6, 9 2, 5 6, 1 1', fin('#efe2bd', K.GLOSS), { own: true }); // hide and a bone clasp
    if (B.up <= 0.4 && !B.hit) { K.front(2); column(); K.level(0); }
    var N = sub(T, 13 * u, -47 * u, B.val(-0.2, 0.16, -0.32) + B.late * 0.02 - B.hurt * 0.4), op = mouth(B); K.Z(1);
    [[-4, 7, 13], [0, 9, 17], [4.4, 10, 21], [8.6, 10, 16], [12, 8, 11]].forEach(function (q, j) { rock(sub(N, q[0] * u, (q[1] + op * 4) * u, B.late * 0.02), '-3 -3!, 3 -3!, 2 ' + q[2] * 0.5 + '!, 0 ' + q[2] + '!, -2.4 ' + q[2] * 0.45 + '!', j % 2 ? RL : MB, { bev: 1.2 }); }); // beard of dripstone
    rock(N, '-9 5!, -11 -8!, -5 -16!, 6 -17!, 12 -12!, 13 -5!, 17 1!, 14 5!, 13 10!, 3 12!, -6 10!', RL); if (op) rock(N, '4 7!, 13 6!, 13 ' + (9 + op * 4) + '!, 5 ' + (10 + op * 4) + '!', ramp('#241a26'), { bev: 1 }); else groove(N, '13 6.6, 4 7.4', 2.6, 1.5);
    rock(N, '-3 -10!, 6 -13!, 14 -10!, 14.6 -6.4!, 5 -7!', RK, { bev: 1.4 }); groove(N, '-8 -4, -3 0, -5 7', 2.2, 1.4); patch(N, '-14 -20, 8 -20, 8 -14, -2 -12, -8 -6, -14 -6', { M: MS, tex: 1, rag: true, mass: 0 });
    form(N, '4 -6, 11 -6.4, 11 -2.6, 5 -2.4', ramp('#1a1622'), { own: true, k: 0.2 }); eye(N, u, 6.4, -5.2, 2.6, 1.8, '#9fe0ff', '#ffffff'); K.Z(0);
    if (B.hit) { K.front(3); column(); K.level(0); }
    arm(false); K.Z(1); var Q = sub(T, 0, -44 * u, 0.1); rock(Q, '-14 3!, -15 -7!, -6 -15!, 6 -15!, 14 -7!, 13 4!, 3 9!, -7 8!', RL); groove(Q, '-10 -8, -2 -3, 2 6', 2.6, 1.6); patch(Q, '-18 -18, 12 -18, 10 -9, 2 -8, -6 -4, -18 0', { M: MS, tex: 1, rag: true }); K.Z(0);
    if (B.over) { var c = T(1 * u, -42 * u); K.slash(c, K.dst(c, at(50)), -2.2, K.ang(c, at(40)), 15 * u, ['#ffffff', '#ece8da', '#c0b8a4', '#8b8a86']); K.dust(0, at(42)[0], B.gy - 1, 12, Math.max(1, u * 1.7), '#8b8a86'); }
  };

  // Typhon: the storm with a body. A titan's torso on two coiling serpents, bat wings, snakes rising off its back; it
  // tears a bolt out of the air and drives it into the ground
  GIANT.typhon = function (W, H, anim, i, n) {
    var B = pose(W, H, anim, i, n, { leg: 36, lean: 0.1, dive: 0.4, rear: -0.24, x: 0.45 }), T = B.T, u = B.u, k, t = B.t;
    var SK = fin('#6f80a8', K.SKIN), SB = fin('#4a5680', K.SKIN), SC = K.coat(fin('#2f8a6e', K.GLOSS), 2), SD = K.coat(fin('#1f5f5a', K.GLOSS), 2), SE = K.coat(fin('#2a7a68', K.GLOSS), 2), BL = '#d9b878', MM = fin('#7a3f66', K.SKIN), MD = fin('#502c50', K.SKIN), BN = fin('#3a3450', K.SKIN), HR = K.coat(ramp('#cfd8ea'), 1), HN = fin('#5a4a52', K.GLOSS), HC = fin('#e6d6b4', K.GLOSS), GD = fin('#d8a23c', K.METAL), HOT = K.finish(ramp('#ffb02e'), K.GLOW), BO = K.finish(ramp('#ffe66e'), K.GLOW);
    function body(pts, w0, w1, M, wig) { // a serpent's length along drawn points, belly to the ground side
      var P = pts.map(function (p, j) { return B.at([p[0] + (B.walk ? sin(t * 2 - j * 0.9) * wig * 2.6 : sin(t - j * 0.8) * wig * 0.4), p[1] - (B.walk && j > 1 ? Math.max(0, cos(t * 2 - j * 0.9)) * 3 : 0)]); }), m = P.length, V = [], j, q; for (j = 0; j < m - 1; j++) for (q = 0; q < 6; q++) { var a = P[Math.max(0, j - 1)], b = P[j], c = P[j + 1], d = P[Math.min(m - 1, j + 2)], f = q / 6; V.push([0, 1].map(function (e) { return 0.5 * (2 * b[e] + (c[e] - a[e]) * f + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * f * f + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * f * f * f); })); }
      V.push(P[m - 1]); function rad(j) { return (w0 + (w1 - w0) * Math.pow(j / (V.length - 1), 1.3)) * u; }
      var ms; for (j = V.length - 2; j >= 0; j--) ms = K.tube(0, V[j + 1], V[j], rad(j + 1), rad(j), M, BL);
      for (j = 3; j < V.length - 6; j += 5) { var Q = K.frame(V[j][0], V[j][1], K.ang(V[j + 1], V[j])), r = rad(j) / u / 2; patch(Q, -r * 0.55 + ' ' + -r * 1.1 + ', ' + r * 0.55 + ' ' + -r * 1.1 + ', ' + r * 0.8 + ' ' + -r * 0.5 + ', 0 ' + -r * 0.02 + ', ' + -r * 0.8 + ' ' + -r * 0.5, { tone: 1, mass: ms }); } // saddle marks down its back
      return V;
    }
    function wing(far) {
      var fl = B.idle || B.walk ? sin(t - 0.4) * 0.1 : -B.up * 0.35 + B.hit * 0.4 + B.hurt * 0.2, Q = sub(T, (far ? -3 : -9) * u, -38 * u, (far ? 0.34 : -0.06) + fl), M = far ? MD : MM, q = function (x, y) { return Q(x * u, y * u); };
      form(Q, '2 4, -10 -16, -8 -34, -4 -52!, -20 -52, -38 -64!, -37 -48, -56 -42!, -46 -30, -58 -14!, -42 -12, -44 6!, -28 0, -14 8', M, { own: true, k: 0.35, r: 5 });
      [['-5 -50, -24 -48, -38 -63'], ['-6 -48, -28 -38, -55 -42'], ['-7 -45, -30 -26, -57 -14'], ['-8 -40, -26 -16, -43 5']].forEach(function (d) { fold(Q, d[0], 2.6, 5); });
      K.tube(0, q(2, 2), q(-10, -22), 6.4 * u, 5 * u, BN); K.tube(0, q(-10, -22), q(-5, -52), 5 * u, 3.4 * u, BN); [[-38, -64], [-56, -42], [-58, -14], [-44, 6]].forEach(function (e, j) { var m = [(-6 + e[0]) / 2, (-48 + e[1]) / 2 - 3]; K.tube(0, q(-6, -50 + j * 2.4), q(m[0], m[1]), 2.8 * u, 2 * u, BN); K.tube(0, q(m[0], m[1]), q(e[0], e[1]), 2 * u, 1 * u, BN); });
      form(sub(Q, -5 * u, -52 * u, 0), '-2.4 2, 2.4 1, 3 -4, 1 -10!, -2 -4', HC, { own: true }); // thumb claw
    }
    function snake(p0, p1, p2, sz, M, j) { // one of the heads on its back
      var a = T(p0[0] * u, p0[1] * u), sw = sin(t + j * 1.7) * 3, e = T((p2[0] + sw + B.hit * 14 - B.up * 6) * u, (p2[1] + cos(t + j * 1.3) * 1.6 + B.hit * 12) * u), m = T((p1[0] - sw * 0.6) * u, p1[1] * u), V = K.bez(a, K.mix(a, m, 0.7), K.mix(m, e, 0.4), e, 9), q; for (q = 0; q < 9; q++) K.tube(0, V[q], V[q + 1], (9 - q * 0.45) * sz * u, (8.6 - q * 0.45) * sz * u, M, null);
      var N = K.frame(e[0], e[1], K.ang(V[7], e) * 0.35 + 0.1 + B.up * -0.4 + B.hit * 0.3), op = B.idle ? (sin(t + j * 2) > 0.75 ? 0.5 : 0.12) : mouth(B) || 0.3, z = sz; function P(d) { return d.replace(/-?[\d.]+/g, function (v) { return v * z; }); }
      form(N, P('-3 2, 5 3, 14 ' + (3 + op * 7) + ', 13 ' + (6 + op * 8) + ', 4 ' + (7 + op * 4) + ', -5 5'), M, {}); if (op > 0.2) form(N, P('2 2, 14 1, 13 ' + (3 + op * 6) + ', 4 5'), ramp('#5a1830'), { own: true, k: 0.2 });
      form(N, P('-8 1, -8 -5, -3 -9, 5 -9, 12 -5, 17 -1, 16 2, 8 3, -2 5'), M, {}); fold(N, P('-2 -5, 5 -6.4, 11 -3'), -2, 3); if (op > 0.2) { var f0 = N(13 * z * u, 2 * z * u); form(K.frame(f0[0], f0[1], 0.1), P('-1.4 -1, 1.4 -1, 0 4!'), HC, { own: true }); }
      var ey = N(4.4 * z * u, -4.6 * z * u); K.rc(0, ey[0], ey[1], Math.max(2, 2.4 * z * u), Math.max(1, 1.8 * z * u), '#ffd84a'); K.px(0, ey[0] + z * u, ey[1], '#3a1410'); form(N, P('-6 -6, -10 -11, -16 -13!, -12 -7, -8 -3'), M, { own: true });
    }
    var g = B.key([25, -56], [-2, -112], [50, -30]), hd = B.at([g[0] + (B.walk ? sin(t) * 2 : 0), g[1] + B.late * 0.8]), g2 = B.key([40, -44], [34, -84], [22, -40]), h2 = B.hurt ? B.at([34, -60]) : B.at([g2[0], g2[1] - B.late * 0.8]);
    wing(true);
    body([[0, -38], [-16, -32], [-32, -18], [-24, -8], [4, -8], [32, -10], [50, -22], [44, -34]], 22, 3, SD, 1.4);
    snake([-10, -44], [-30, -56], [-24, -78], 0.9, SD, 0);
    // far arm: an open claw full of storm
    armOf(B, T(-2 * u, -42 * u), h2, { m: SB, len: [25, 24] }); h2.u = u; hand(h2, B.val(-0.9, -1.4, 0.2), SB, 0.15, HC, 1.15);
    form(T, '-13 6, -14 -5, -12 -15, -17 -25, -21 -36, -17 -45, -7 -50, 5 -50, 15 -45, 21 -37, 23.5 -28, 19 -19, 16 -12, 16 -4, 13 6, 2 10', SK, { k: 0.78 });
    fold(T, '1 -28, 9 -23, 20 -24, 24 -29', -3.6, 7); fold(T, '2 -42, 8 -38, 21 -38', 1.2, 4); fold(T, '-16 -38, -8 -29, -6 -16', 2.2, 7); groove(T, '12 -21, 13 -12, 12 -2', 1.8, 2.2); groove(T, '4 -15, 15 -15.5', 1.5, 1.8); groove(T, '3 -9, 15 -9.5', 1.5, 1.8);
    patch(T, '-22 10, 24 12, 20 -4, 12 -1, 8 -6, 3 0, -3 -7, -8 -2, -13 -10, -20 -6', { M: SC, tex: 2, rag: true }); // skin turns to scale at the waist
    [[8, -33, 4], [16, -31, 3]].forEach(function (q) { var a = T(q[0] * u, q[1] * u), b = T((q[0] - 3) * u, (q[1] + q[2] * 2.4) * u); K.line(0, a, b, '#ffd36b'); }); // storm-light in old scars
    body([[2, -38], [18, -34], [32, -22], [22, -8], [-8, -7], [-36, -8], [-56, -14], [-64, -28]], 24, 2.6, SC, -1.4);
    snake([-6, -46], [-18, -66], [-4, -88], 1, SE, 1); wing(false);
    form(T, '-16 0, 0 5, 17 0, 17 6, 0 11, -16 6', GD, { own: true, bev: 1.8 }); form(T, '3 1, 11 0, 12 8, 7 12, 2 8', HOT, { own: true }); // girdle
    var N = sub(T, 13 * u, -53 * u, B.val(0, -0.26, 0.2) + B.late * 0.03 - B.hurt * 0.5), op = Math.max(mouth(B), 0), sw = B.late; K.Z(1);
    form(N, '-4 -12, 0 -22, 8 -28, 18 -30!, 12 -24, 6 -18, 4 -11', fin('#44383e', K.GLOSS), {}); // far horn
    form(N, '6 -16, -6 -19, -18 -15, ' + (-26 - sw) + ' -6, ' + (-34 - sw * 2) + ' 4!, ' + (-25 - sw) + ' 4, ' + (-29 - sw * 1.6) + ' 16!, -19 11, ' + (-18 - sw) + ' 22!, -9 13, -5 18!, -2 4', HR, { own: true, tex: 1 }); // a mane blown back
    form(N, '-8 4, -10 -6, -6 -14, 3 -17, 11 -14, 13.6 -8, 13 -4.6, 17.4 1, 15 4, 13.6 9, 6 13, -4 11', SK, { k: 0.85 }); if (op) { form(N, '4 5, 14 4, 13 ' + (9 + op * 5) + ', 6 ' + (11 + op * 4), HOT, { own: true }); teeth(N, u, 6, 5, 13, 4.4, 4, 2); }
    form(N, '-6 5, 1 8, 7 ' + (9 + op * 5) + ', 13 ' + (8 + op * 5) + ', 16 ' + (12 + op * 5) + ', 14 ' + (22 + op * 3) + ', 10 ' + (31 + sw) + '!, 6 22, 1 ' + (28 + sw) + '!, -2 17, -7 20!, -8 11', HR, { own: true, tex: 1 }); // beard
    fold(N, '1 -8, 8 -9.6, 14 -7', -2.8, 4); form(N, '2 -8, 9 -8.6, 11 -5, 7 -3, 3 -4', ramp('#1a1028'), { own: true, k: 0.2 }); eye(N, u, 5, -7, 3.4, 2, '#ffb02e', '#fff6c8');
    form(N, '-6 -10, -4 -20, 2 -28, 12 -33, 23 -32!, 15 -28, 9 -21, 6 -13, 0 -10', HN, { own: true }); groove(N, '-4 -18, 5 -15', 1.8, 1.3); groove(N, '1 -26, 9 -21', 1.8, 1.3); form(N, '-10 -9, -4 -13, 4 -15, 13 -13.4, 13.6 -11, 9 -11.4, 7 -8.4!, 4 -12, -3 -10, -9 -6.4', GD, { own: true, k: 0.5 }); K.Z(0); // horns over a thin crown
    // the bolt: a jagged bar of light gripped in the near fist
    var ba = B.val(-1.1, -0.5, 1.05), F = K.frame(hd[0], hd[1], ba), z = 1 + B.up * 0.7; function bolt() { form(F, [[-26, 1], [-14, -4], [-12, 0], [2, -4], [4, 0], [16, -4], [18, 0], [34, -1], [20, 5], [16, 2], [6, 6], [2, 2], [-10, 6], [-14, 2]].map(function (p) { return p[0] * z + ' ' + p[1] * 1.1 + '!'; }).join(','), BO, { own: true }); }
    armOf(B, T(1 * u, -40 * u), hd, { m: K.Z(1) || SK, len: [26, 25], root: -5 }); bolt(); fist(hd, ba, SK, 1.05);
    form(sub(T, -1 * u, -42 * u, 0), '-13 4, -13.6 -5, -8 -12, 3 -13, 11 -8, 13 1, 8 7, -1 5, -8 9', GD, { own: true }); fold(sub(T, -1 * u, -42 * u, 0), '-13 0, -2 -5, 12 -2', 1.8, 4); K.Z(0);
    for (k = 0; k < 3; k++) { var e = F((28 * z - k * 26) * u, 0); K.bolt(0, e, [e[0] + (sin(k * 2.3 + i) * 13) * u, e[1] + (cos(k * 1.7 + i) * 13) * u], 7 + k, i); }
    if (B.up > 0.3) for (k = 0; k < 4; k++) K.bolt(0, F((-20 + k * 14) * z * u, 0), [hd[0] + (-40 + k * 26) * u, hd[1] - (22 + (k * 7 + i * 5) % 12) * u], 20 + k, i);
    if (B.over) { var gp = F(34 * u, 0); for (k = 0; k < 5; k++) K.bolt(0, [gp[0], B.gy - 2], [gp[0] + (k - 2) * 24 * u, B.gy - (8 + (k * 11) % 26) * u], 40 + k, i); K.dust(0, gp[0], B.gy - 1, 12, Math.max(1, u * 1.2), '#ffe66e'); K.slash(T(0, -40 * u), 92 * u, -2.1, 0.5, 12 * u, ['#ffffff', '#fff2a8', '#ffc83a', '#c4701e']); }
  };

  // the snow yeti: an ape on its knuckles under a shaggy white coat, slate face, ram's horns; it rears up with both fists
  // overhead and brings them down together
  GIANT.yeti = function (W, H, anim, i, n) {
    var B = pose(W, H, anim, i, n, { leg: 34, lean: 0.78, dive: 0.14, rear: -0.82, x: 0.36, dip: -6 }), T = B.T, u = B.u, k;
    var FR = K.coat(ramp('#c4d4e6'), 1), FB = K.coat(ramp('#8fa2c0'), 1), SK = fin('#4a5a78', K.SKIN), SB = fin('#37455f', K.SKIN), HN = fin('#d8c8a8', K.GLOSS), IC = fin('#bfeaff', K.GLOSS), CLW = fin('#2a2f42', K.GLOSS);
    var sh0 = T(-4 * u, -45 * u), sh1 = T(2 * u, -42 * u), st = B.walk ? K.step(B.f + 0.25, 0, 22, 9, 0) : [0, 0, 0], s2 = B.walk ? K.step(B.f + 0.75, 0, 22, 9, 0) : [0, 0, 0];
    var h1 = B.key([40 + st[0], -9 + st[1] + B.late * 0.4], [2, -120], [52, -10]), h0 = B.key([52 + s2[0], -9 + s2[1]], [14, -122], [60, -10]);
    if (B.hurt) { h1 = [26, -34]; h0 = [44, -30]; }
    function arm(far) {
      var M = far ? FB : FR, h = B.at(far ? h0 : h1); if (!far) K.Z(1);
      var A = armOf(B, far ? sh0 : sh1, h, { m: M, len: [28, 27], root: far ? 0 : -6, muscle: 0, tex: 1, upper: '-11 -6, -5 -13, 4 -14, 12 -8, 13 2, 11 12, 9 25, -7 26, -10 17, -12 7', fore: '-8 -5, 1 -7, 9 -4, 12 5, 11 14, 8 22, -7 22, -12 17, -11 7' });
      form(A.F, '-9 14, -4 12, 8 13, 10 19, 7 24, 3 20, 0 26, -4 20, -8 25, -11 19', M, { own: true, tex: 1 }); // the cuff of fur over the wrist
      if (B.up > 0.3 || B.hit) fist(h, far ? 0.1 : 0, far ? SB : SK, 1.12); else { var F = K.frame(h[0], h[1], 0); form(F, '-7 -4, 3 -5, 8 -1, 9 6, 5 9.4!, -6 9.4!, -8 3', far ? SB : SK, {}); groove(F, '6 2, 5.4 9', 1.8, 1.3); groove(F, '1.8 2, 1.4 9', 1.8, 1.3); groove(F, '-2.6 2, -2.6 9', 1.8, 1.3); }
      if (!far) K.Z(0);
    }
    legOf(B, true, { m: FR, mb: FB, fm: SK, fb: SB, len: [19, 18], base: 0, stride: 20, tex: 1, wide: 7, thigh: '-12 -8, 0 -12, 12 -8, 13 3, 11 13, 8 22, 2 26, -3 22, -8 24, -11 14, -14 4', shin: '-7 -4, 1 -6, 8 -3, 8 5, 7 14, 4 20, 0 15, -4 20, -8 13, -9 5' });
    if (B.up <= 0.3) arm(true);
    form(T, '-12 5, -15 -5, -16 -15, -22 -27, -26 -38, -23 -49, -13 -56, 0 -57, 12 -50, 20 -40, 22 -28, 18 -16, 15 -6, 12 5, 2 10, -7 10', FR, { tex: 1, k: 0.85 });
    fold(T, '-24 -40, -12 -30, -7 -16', 2.4, 9); fold(T, '-14 -18, -4 -12, 8 -8, 14 -10', -1.6, 6);
    patch(T, '4 -30, 14 -34, 26 -30, 24 0, 6 8, 2 -6', { M: K.coat(ramp('#e2ecf6'), 1), rag: true }); // paler belly
    form(T, '-24 -36, -30 -44, -27 -52, -20 -59, -10 -64, 2 -64, 11 -58, 9 -50, 4 -54, 1 -46, -4 -53, -8 -44, -13 -51, -17 -41, -20 -48', FR, { tex: 1, own: true, k: 0.8 }); // a ruff standing up on its shoulders
    for (k = 0; k < 4; k++) form(sub(T, (-26 + k * 4) * u, (-42 + k * 12) * u, 0.2), '-1.6 0, 2 0, 1.2 5, ' + (0.4 - k * 0.3) + ' ' + (11 - k) + '!, -0.8 5', IC, { own: true }); // icicles in its coat
    legOf(B, false, { m: FR, mb: FB, fm: SK, fb: SB, len: [19, 18], base: 0, stride: 20, tex: 1, wide: 7, thigh: '-13 -8, 0 -13, 13 -8, 14 3, 12 13, 8 22, 2 26, -3 22, -8 24, -12 14, -15 4', shin: '-7 -4, 1 -6, 8 -3, 8 5, 7 14, 4 20, 0 15, -4 20, -8 13, -9 5' });
    if (B.up > 0.3) { arm(true); arm(false); } // raised, the arms frame the roaring face
    var N = sub(T, 15 * u, -50 * u, B.val(-0.72, 0.5, -0.5) + B.late * 0.03 - B.hurt * 0.5), op = mouth(B); K.Z(1);
    form(N, '-4 -11, 1 -15, -2 -22, -9 -26, -16 -23, -18 -16!, -13 -19, -7 -18, -8 -11', fin('#b0a088', K.GLOSS), {}); // far horn
    form(N, '-13 3, -15 -6, -10 -14, -1 -17, 8 -14, 12 -7, 11 2, 12 9, 7 16, 3 12, 0 19, -4 13, -9 16, -10 9', FR, { tex: 1, k: 0.9 });
    form(N, '0 -8, 6 -11, 12 -9, 15 -4, 16 1, 18.5 5, 17 9, 11 11, 5 10, 1 5, 2 -1', SK, { own: true, k: 0.8 }); // bare slate face
    fold(N, '1 -4, 8 -5.4, 15 -4', -2.4, 4); groove(N, '15 2, 14 4', 1.6, 1.4); var ns = N(16.6 * u, 3.4 * u); K.px(0, ns[0], ns[1], '#141a26');
    if (op) { form(N, '5 7, 17 7.4, 16 ' + (12 + op * 4) + ', 7 ' + (13 + op * 3), ramp('#3a0c1c'), { own: true, k: 0.2 }); form(N, '3 ' + (10 + op * 3) + ', 10 ' + (12 + op * 4) + ', 16 ' + (11 + op * 5) + ', 14 ' + (15 + op * 5) + ', 6 ' + (15 + op * 4), SK, { own: true }); teeth(N, u, 15, 8, 9, 8.4, 2, 3.4); teeth(N, u, 14, 11 + op * 4, 9, 12 + op * 3.4, 2, -2.4); }
    else { groove(N, '17 7, 11 7.8, 6 6.4', 2, 1.4); teeth(N, u, 14.4, 6.6, 9.6, 6.8, 2, -2.6); }
    eye(N, u, 9.6, -2.8, 3, 1.8, '#8ff0ff', '#ffffff');
    form(N, '3 14, 10 12, 14 13, 12 19, 10 26, 7 20, 5 24, 2 19', FR, { tex: 1, own: true }); // beard
    form(N, '4 -9, 5 -16, 1 -22, -7 -24, -14 -20, -16 -11, -12 -3, -5 0, 0 -2!, -5 -5, -9 -9, -8 -14, -4 -16, -1 -14, -2 -8', HN, { own: true }); for (k = 0; k < 5; k++) groove(N, ['5 -16, -1 -14', '-1 -23, -3 -16', '-10 -23, -7 -15', '-16 -13, -9 -11', '-13 -4, -8 -7'][k], 1.9, 1.2); // ram's horn, ridged
    K.Z(0);
    if (B.up <= 0.3) arm(false);
    var br = N(20 * u, 8 * u); if (!B.hurt && !B.up) for (k = 0; k < 3; k++) K.lit(br[0] + (k * 4 + (B.i * 1.3) % 5) * u, br[1] - (k * 1.6 + B.i * 0.3) * u, k % 2 ? '#dff4ff' : '#a8cbe6'); // breath in the cold
    if (B.over) { var gp = B.at([56, 0]); K.slash([sh1[0], sh1[1]], K.dst(sh1, B.at(h1)) + 8 * u, -1.9, K.ang(sh1, B.at(h1)) - 0.05, 16 * u, ['#ffffff', '#dff4ff', '#a8cbe6', '#6f94c0']); for (k = 0; k < 9; k++) form(K.frame(gp[0] + (k - 4) * 6 * u, B.gy, (k - 4) * 0.16), '-2.4 1, 2.4 1, ' + (0.6) + ' ' + (-7 - (k * 5) % 9) + '!', IC, { own: true }); K.dust(0, gp[0], B.gy - 2, 9, Math.max(1, u * 1.4), '#dff4ff'); }
  };
});
