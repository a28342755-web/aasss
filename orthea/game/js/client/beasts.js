// Beasts drawn one by one: each has its own trunk, head and legs as hand-cut outlines on a four-legged stance. Units:
// hundredths of the height; the trunk frame T has x running forward along the spine and y down (client/giants.js).
O.part('', function () {
  var K = O.creature.kit, B0 = K.body, C = B0.cut, A = B0.air, form = K.form, fold = K.fold, groove = K.groove, patch = K.patch, bone = K.bone, sub = K.sub, ramp = K.ramp, fin = B0.fin, eye = B0.eye, rock = C.rock, shard = C.shard, glow = C.glow, tongue = A.tongue, wave = A.wave, soft = A.soft, fire = A.fire, sin = Math.sin, cos = Math.cos, PI = Math.PI, U = 1;
  function fur(c) { return K.coat(ramp(c), 1); }
  function dim(c, a) { return K.shade(c, a === undefined ? -0.3 : a); }
  // the stance. o: h height of the trunk's centre, x, lunge / back how far it is thrown forward and gathers back, crouch,
  // rear and dive the pitch of the spine wound up and struck
  function stand(W, H, anim, i, n, o) {
    U = H / 100; C.unit(H); var a = K.atkK(anim, i), f = i / n, B = { H: H, u: U, gy: H + 1, f: f, t: f * 2 * PI, i: i, run: anim === 'run', walk: anim === 'walk' || anim === 'run', idle: anim === 'idle' };
    function d(v, w) { return v === undefined ? w : v; }
    B.up = anim === 'atk' && a < 0 ? -a : 0; B.hit = a > 0 ? Math.min(1, a) : 0; B.over = a > 1 ? 1 : 0; B.hurt = anim === 'hurt' ? -a : 0;
    B.br = B.idle ? sin(B.t) : 0; B.late = B.idle ? sin(B.t - 0.9) : B.walk ? sin(2 * B.t - 1.2) : 0; B.go = B.walk ? 1 : 0;
    B.x = W * d(o.x, 0.46) + (B.hit * d(o.lunge, 14) - B.up * d(o.back, 7) - B.hurt * 5) * U; B.y = B.gy - (o.h + (B.run ? -cos((f - 0.1) * 4 * PI) * 3 : B.walk ? -cos(f * 4 * PI) * d(o.bob, 1.1) : B.br * 0.5) - B.up * d(o.crouch, 4) - B.hit * d(o.drop, 0)) * U;
    B.pitch = d(o.pitch, 0) + B.up * d(o.rear, -0.1) + B.hit * d(o.dive, 0.08) - B.hurt * 0.12 + (B.run ? -0.09 * cos(B.t - 1.885) : B.walk ? sin(2 * B.t + 0.6) * 0.02 : 0); B.T = K.frame(B.x, B.y, B.pitch);
    B.val = function (r, w, h) { return r + (w - r) * B.up + (h - r) * B.hit; }; B.key = function (r, w, h) { return [B.val(r[0], w[0], h[0]), B.val(r[1], w[1], h[1])]; };
    B.mouth = B0.mouth(B); return B;
  }
  function sc(d, a, b) { return d.replace(/(-?[\d.]+) (-?[\d.]+)/g, function (m, x, y) { return (x * a).toFixed(2) + ' ' + (y * b).toFixed(2); }); }
  function at(d, x, y) { return d.replace(/(-?[\d.]+) (-?[\d.]+)/g, function (m, a, b) { return (+a + x).toFixed(1) + ' ' + (+b + y).toFixed(1); }); }
  var THIGH = '-9 -2, -3 -5, 6 -4, 10 0, 9 4, 5 9, 3.4 11, -4 11, -7 7, -11 2', SHANK = '-6 -1, 5 -1.4, 5 3, 3 7, 3 10.6, -3 10.6, -4 7, -7 3', CANNON = '-3.4 -0.6, 3.2 -0.6, 2.6 5, 3.2 10.4, -3.2 10.4, -2.8 5', PAW = '-6 -5, 1 -7, 8 -4, 11 0.4!, -6 0.4!, -7.6 -2', HOOF = '-4 -6!, 3.4 -6.4!, 7 0.4!, -5 0.4!';
  // a leg from its root (q.x, q.y) in the trunk to the ground: q.l three lengths, q.w three widths, hind true, ph the beat of
  // its step, base how far ahead of the root it stands, foot the outline of the paw, M coat, D the far side's, FM foot;
  // lift [wound up, struck] = [forward, up] of the foot when the beast rears or swipes
  function leg(B, q, far) {
    var rx = q.x + (far ? q.gap || 5 : 0), r = B.T(rx * U, (q.y + (far ? -1 : 0)) * U), M = far ? q.D : q.M, bx = B.x + (rx + (q.base || 0)) * U + (q.hind ? -1 : 1) * (B.hit * 5 + B.up * 2) * U, L = q.lift, F, s = q.s || 1;
    var ft = B.run ? K.step(B.f + (q.hind ? 0 : 0.5) + (far ? 0.1 : 0), bx, (q.stride || 26) * U, ((q.step || 7) * 1.5 + 2) * U, B.gy, 0.3, (q.stride || 26) * 0.4 * U) : B.walk ? K.step(B.f + q.ph + (far ? 0.5 : 0), bx, (q.stride || 26) * U, (q.step || 7) * U, B.gy) : [bx, B.gy, 0]; if (L) ft = [ft[0] + (L[0][0] * B.up + L[1][0] * B.hit) * U, ft[1] - (L[0][1] * B.up + L[1][1] * B.hit) * U, Math.max(ft[2], Math.min(1, (L[0][1] * B.up + L[1][1] * B.hit) / 14))];
    var hk = [ft[0] + ((q.hind ? -(q.back || 3) : -(q.back || 1)) - ft[2] * q.l[2] * 0.5) * U, ft[1] - q.l[2] * (1 - ft[2] * 0.25) * U], kn = K.ik(r, hk, q.l[0] * U, q.l[1] * U, q.hind ? -1 : 1);
    F = K.frame(ft[0], ft[1], ft[2] * 0.6); form(F, sc(q.foot || PAW, s, s), far ? q.FD || q.FM || M : q.FM || M, { own: !!q.FM });
    if (!q.hoof) { groove(F, sc('6 -4, 7.4 0', s, s), 1.6, 1.3); groove(F, sc('2.4 -5, 3.4 0', s, s), 1.6, 1.3); if (q.claw) [10, 6.4, 3].forEach(function (c) { form(F, sc((c - 1.4) + ' -2.6!, ' + (c + 1.4) + ' -2.4!, ' + (c + 3.6) + ' 0.6!, ' + (c - 0.6) + ' 0.4!', s, s), q.claw, { own: true, k: 0.6 }); }); } else if (q.hoof < 2) groove(F, sc('1.6 -6, 2.2 0', s, s), 1.6, 1.3); // cloven, unless hoof: 2
    F = bone(hk, ft, q.l[2]); form(F, sc(CANNON, q.w[2] / 3, q.l[2] / 10), M, { up: 1 }); F = bone(kn, hk, q.l[1]); form(F, sc(SHANK, q.w[1] / 5, q.l[1] / 10), M, { up: 1 });
    F = bone(r, kn, q.l[0]); form(F, sc(q.thigh || THIGH, q.w[0] / 10, q.l[0] / 10), M, { up: 1, lift: [far ? 0 : 0.5, 1.5, q.l[0]] }); return { hk: hk, kn: kn, r: r, F: F, ft: ft };
  }
  // the outline of a horn, tusk, tail or tentacle: a centre line [[x, y] ...] and its width at both ends
  function strip(p, w0, w1) {
    var L = [], R = [], m = p.length - 1; p.forEach(function (c, k) { var a = p[Math.max(0, k - 1)], b = p[Math.min(m, k + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.sqrt(dx * dx + dy * dy) || 1, w = (w0 + (w1 - w0) * k / m) / 2, tip = k === m && w1 < 1.6, e = k === m || !k ? '!' : '';
      L.push((c[0] - dy / l * w).toFixed(2) + ' ' + (c[1] + dx / l * w).toFixed(2) + e); if (!tip) R.unshift((c[0] + dy / l * w).toFixed(2) + ' ' + (c[1] - dx / l * w).toFixed(2) + e); }); return L.concat(R).join(', ');
  }
  function curve(x, y, a, l, m, bend, sway) { var p = [[x, y]]; for (var k = 0; k < m; k++) { a += bend + (sway ? sway(k) : 0); x += cos(a) * l; y += sin(a) * l; p.push([x, y]); } return p; } // a line that keeps turning
  function ridges(F, p, w0, w1, m, h) { var n = p.length - 1; for (var k = 1; k <= m; k++) { var q = k / (m + 1) * n, a = Math.floor(q), c = K.mix(p[a], p[a + 1], q - a), dx = p[a + 1][0] - p[a][0], dy = p[a + 1][1] - p[a][1], l = Math.sqrt(dx * dx + dy * dy) || 1, w = (w0 + (w1 - w0) * q / n) * 0.62; groove(F, (c[0] - dy / l * w) + ' ' + (c[1] + dx / l * w) + ', ' + (c[0] + dy / l * w) + ' ' + (c[1] - dx / l * w), h || 2, 1.3, { end: 1 }); } }
  // hair standing along a line [[x, y] ...]: one ragged mass, len(q) long at q of the way, leaning by a
  function crest(F, p, a, len, m, M, B, sway, join) {
    var o = [], k, n = p.length - 1; for (k = 0; k <= n; k++) o.push(p[k][0].toFixed(1) + ' ' + (p[k][1] + 4).toFixed(1));
    for (k = m; k >= 0; k--) { var q = k / m, z = q * n, j = Math.min(n - 1, Math.floor(z)), c = K.mix(p[j], p[j + 1], z - j), l = len(q) * (0.78 + ((k * 7) % 5) * 0.09), w = wave(B, q * 2.4, sway || 0.08), c2 = K.mix(p[j], p[j + 1], Math.max(0, z - j - 0.5 * n / m));
      o.push((c[0] + sin(a + w) * l).toFixed(1) + ' ' + (c[1] - cos(a + w) * l).toFixed(1) + '!'); if (k) o.push((c2[0] + sin(a) * l * 0.34).toFixed(1) + ' ' + (c2[1] - cos(a) * l * 0.34).toFixed(1)); }
    form(F, o.join(', '), M, { own: !join, tex: 1, k: 0.75 });
  }
  function snort(B, p, m) { if (B.up > 0.3 || B.idle && B.i > 6) for (var k = 0; k < (m || 3); k++) K.puff(0, p[0] + (3 + k * 4 + (B.i % 3)) * U, p[1] + k * 1.2 * U, (1.6 + k * 0.7) * U, '#e9eef4', k > 0); }
  function kick(B, x, col) { if (B.over) { K.dust(0, B.x + x * U, B.gy - 1, 9, Math.max(1, U * 1.5), col || '#a08a6c'); } if (B.up > 0.8 && B.i % 2) K.dust(0, B.x - 40 * U, B.gy - 1, 4, Math.max(1, U), col || '#a08a6c'); }
  B0.four = { stand: stand, leg: leg, sprawl: sprawl, strip: strip, curve: curve, ridges: ridges, crest: crest, snort: snort, kick: kick, sc: sc, at: at, fur: fur, dim: dim, THIGH: THIGH, SHANK: SHANK, PAW: PAW }; // for the drawers in the next files
  var BEAST = {}, KIND = [[/혼드 불/, 'bull'], [/딥 고트/, 'goat'], [/보어/, 'boar'], [/머드 록키/, 'cobble'], [/몰러/, 'mole'], [/부두 랫/, 'dockrat'], [/갱도 쥐/, 'minerat'], [/미라지 리/, 'frill'], [/화산 살라만다/, 'vent'], [/살라만다/, 'ember'], [/딥 테라/, 'cavern'], [/인페르노 베/, 'inferno'], [/마그마 로드/, 'magma'], [/유적 수호수/, 'ruin'], [/제단 수호수/, 'sphinx'], [/디멘션 왜퍼/, 'warper']], old = K.draw.beast;
  K.draw.beast = function (x, P, W, H, anim, i, n) { for (var k = 0; k < KIND.length; k++) if (KIND[k][0].test(P.name || '')) return BEAST[KIND[k][1]](W, H, anim, i, n, P); return old(x, P, W, H, anim, i, n); };

  // the horned bull: all shoulder. A hump of dark curls, a loose dewlap, horns as wide as it is tall; it paws the ground
  // with its head low and comes through you
  BEAST.bull = function (W, H, anim, i, n) {
    var B = stand(W, H, anim, i, n, { h: 50, x: 0.42, lunge: 24, back: 8, crouch: 5, rear: 0.05, dive: 0.06 }), T = B.T, u = U, k;
    var HD = fin('#6e4636', K.SKIN), HF = fin(dim('#6e4636'), K.SKIN), CR = fur('#33232a'), HN = fin('#e9dcbd', K.GLOSS), HO = fin('#2c2530', K.GLOSS), MZ = fin('#a87a6e', K.SKIN), GD = fin('#d8a23c', K.METAL);
    var hl = { x: -40, y: -3, l: [23, 18, 14], w: [14, 7, 4], hind: true, ph: 0, base: -2, stride: 28, M: HD, D: HF, foot: HOOF, hoof: 1, FM: HO, s: 1.1, back: 5 }, fl = { x: 22, y: 8, l: [17, 17, 12], w: [12, 7.6, 4.6], ph: 0.75, base: 1, stride: 28, M: HD, D: HF, foot: HOOF, hoof: 1, FM: HO, s: 1.2, lift: [[-6, 9], [10, 0]] };
    leg(B, hl, true); leg(B, fl, true);
    var tl = curve(-53, -14, B.val(2.2, 3.5, 3.1) + B.go * 0.5, 9, 5, -0.12, function (q) { return wave(B, q * 0.7, 0.16); }); form(T, strip(tl, 5, 2.6), HD, { own: true }); var te = tl[5]; form(T, (te[0] - 3) + ' ' + (te[1] - 5) + ', ' + (te[0] + 3) + ' ' + (te[1] - 5) + ', ' + (te[0] + 4) + ' ' + (te[1] + 4) + ', ' + (te[0] - 1) + ' ' + (te[1] + 13) + '!, ' + (te[0] - 5) + ' ' + (te[1] + 4), CR, { own: true, tex: 1 });
    // narrow behind, a barrel in the middle, and then a wall of shoulder
    form(T, '-55 -10, -46 -20, -30 -21, -14 -18, 0 -26, 12 -40, 26 -45, 40 -38, 50 -22, 52 -4, 48 14, 38 27, 24 27, 6 23, -12 16, -30 9, -44 12, -56 4', HD, { k: 0.9 });
    fold(T, '6 -34, 20 -12, 14 16', 3.4, 11); fold(T, '-24 -19, -33 -2, -27 8', -3, 10); [[-14, -10], [-8, -13], [-2, -15]].forEach(function (q, j) { groove(T, (q[0] + 2) + ' ' + (13 + j * 3) + ', ' + (q[0] - 1) + ' ' + (2 + j) + ', ' + (q[0] + 4) + ' ' + q[1], 1.3, 3); });
    form(T, '24 14, 40 4, 54 4, 60 14, 55 25, 46 31, 37 33, 28 29', HD, { k: 0.6 }); groove(T, '50 6, 53 16, 46 28', 2, 2.4); groove(T, '42 8, 44 18, 38 29', 1.8, 2.2); // the dewlap
    leg(B, hl, false);
    patch(T, '-6 -40, 26 -56, 60 -36, 62 0, 46 16, 40 2, 32 14, 27 -4, 18 6, 15 -12, 6 -6, 4 -20, -6 -18', { M: CR, tex: 1, rag: true }); // the shoulders go black and curly
    crest(T, [[4, -30], [14, -41], [26, -45], [38, -39], [48, -26]], -0.1, function (q) { return 4 + sin(q * PI) * 4; }, 9, CR, B, 0.06, true);
    var N = sub(T, 50 * u, -9 * u, B.val(0.12, 0.56, 0.44) - B.hurt * 0.5 + B.late * 0.03), op = B.mouth; K.Z(1);
    form(N, strip([[2, -12], [12, -20], [24, -23], [34, -33], [35, -47]], 9, 1), fin('#b9a88c', K.GLOSS), { own: true }); form(N, '-14 -8, -6 -17, 8 -17, 18 -7, 26 7, 31 18, 27 27, 16 27, 7 19, -5 17, -14 9', HD, { own: true, k: 0.9 });
    if (op) form(N, '9 20, 26 26, 23 ' + (29 + op * 5) + ', 10 26', ramp('#3a0c18'), { own: true, k: 0.2 }); form(N, '21 12, 28 10, 33 18, 30 28, 20 28, 17 20', MZ, { k: 0.7 }); var ns = N(28 * u, 14 * u); K.rc(0, ns[0], ns[1], Math.max(1, 2.8 * u), Math.max(1, 2.6 * u), '#2a0c16'); groove(N, '31 23, 19 22.4', 1.8, 1.4); fold(N, '-2 -10, 8 -8, 18 4', -1.8, 4); fold(N, '-8 12, 3 11, 10 4', 1.8, 5);
    form(N, '-9 -4, -18 -7, -28 -3, -23 4, -12 4', HF, { own: true, k: 0.5 }); form(N, '-17 -8, -9 -21, 6 -21, 16 -9, 11 -10, 10 -1!, 4 -9, 1 3!, -4 -7, -8 4!, -11 -5', CR, { own: true, tex: 1 });
    eye(N, u, 8, -4, 4.4, 2.8, '#ff5a36', '#ffe08a'); var hp = [[-3, -13], [9, -21], [25, -22], [39, -30], [45, -47]]; form(N, strip(hp, 12, 1), HN, { own: true }); ridges(N, hp, 12, 1, 3, 1.6); patch(N, '34 -56, 54 -56, 54 -28, 38 -28', { M: fin('#6a4a3a', K.GLOSS) });
    var rg = N(28 * u, 25 * u); for (k = 0; k < 9; k++) { var ra = -0.3 + k * 0.46; K.rc(0, rg[0] + cos(ra) * 4.4 * u, rg[1] + (1 + sin(ra) * 5) * u, Math.max(1, 1.5 * u), Math.max(1, 1.5 * u), k < 4 ? '#ffe9a0' : '#d29a34'); } K.Z(0); snort(B, N(32 * u, 16 * u));
    leg(B, fl, false); kick(B, 40); if (B.over) K.speed(0, B.x - 56 * u, B.y - 4 * u, 34 * u, 11 * u);
  };

  // the goat of the deep snow: wool to its knees hung with ice, and horns that go once round and come back
  BEAST.goat = function (W, H, anim, i, n) {
    var B = stand(W, H, anim, i, n, { h: 41, x: 0.45, lunge: 14, back: 9, crouch: 1, rear: -0.5, dive: 0.16 }), T = B.T, u = U, k;
    var WL = fur('#e4e8ee'), WD = fur('#a9b3c8'), LG = fin('#8d93a8', K.SKIN), LD = fin('#666c84', K.SKIN), HN = fin('#8f7358', K.STONE), HD = fin('#5f4b42', K.STONE), HO = fin('#2c2a38', K.GLOSS), IC = fin('#b8e4f8', K.GLOSS), FC = fin('#c3c4d2', K.SKIN);
    var hl = { x: -26, y: 4, l: [16, 13, 11], w: [8, 4.6, 3], hind: true, ph: 0, base: -1, stride: 20, M: LG, D: LD, foot: HOOF, hoof: 1, FM: HO, s: 0.9 }, fl = { x: 20, y: 6, l: [14, 12, 10], w: [7, 4.6, 3], ph: 0.75, base: 1, stride: 20, M: LG, D: LD, foot: HOOF, hoof: 1, FM: HO, s: 0.9, lift: [[8, 26], [8, 0]] };
    leg(B, hl, true); leg(B, fl, true); leg(B, hl, false); leg(B, fl, false);
    tongue(T, -36, -14, 2.2 + wave(B, 1, 0.2) + B.up * 0.4, 15, 9, 3, WL);
    var s = B.go * -3; function hem(x, y, j) { return (x + s + wave(B, j * 0.6 + 1, 1.2)).toFixed(1) + ' ' + y; }
    form(T, '-38 -16, -18 -24, 6 -24, 26 -20, 36 -8, 36 6, ' + hem(33, 25, 0) + '!, 27 14, ' + hem(22, 30, 1) + '!, 15 17, ' + hem(8, 32, 2) + '!, 2 18, ' + hem(-6, 33, 3) + '!, -12 18, ' + hem(-20, 31, 4) + '!, -26 16, ' + hem(-35, 27, 5) + '!, -38 10, -44 -4', WL, { k: 0.8 });
    fold(T, '8 -20, 17 -4, 9 13', 2.4, 8); fold(T, '-16 -20, -24 -4, -17 12', -2.4, 8); groove(T, '-8 -4, -9 16', 2.2, 2.6); groove(T, '2 -2, 3 17', 2.2, 2.6); groove(T, '24 -2, 25 14', 2.2, 2.6); groove(T, '-30 -2, -31 14', 2.2, 2.6); patch(T, '-50 6, -20 8, 10 10, 40 4, 40 40, -50 40', { tone: 1, rag: true });
    [[-28, 20, 11], [-14, 23, 14], [5, 23, 12], [19, 20, 10]].forEach(function (q, j) { shard(T, q[0] + s, q[1], PI + wave(B, j, 0.06), q[2], IC, 0.2); });
    // neck, face, beard
    var NK = sub(T, 28 * u, -12 * u, B.val(0.34, 0.1, 0.95) - B.hurt * 0.4 + B.late * 0.02); form(NK, '-13 10, -12 -6, -7 -20, 2 -26, 10 -21, 12 -8, 16 4, 10 14, -2 16', WL, { k: 0.85 }); groove(NK, '4 -18, 8 0, 4 12', 2, 2.4);
    var N = sub(NK, 5 * u, -25 * u, B.val(0.2, 0.55, 0.2)), op = B.mouth, h0 = curve(-3, -9, -1.9, 13.5, 9, -0.36), h1 = curve(3, -10, -1.75, 12.5, 9, -0.36); K.Z(1);
    form(N, strip(h1, 9, 1.4), HD, { own: true }); ridges(N, h1, 9, 1.4, 9, 2.6); if (op) form(N, '5 7, 17 11, 15 ' + (13 + op * 3) + ', 4 12', ramp('#5a2030'), { own: true, k: 0.2 });
    tongue(N, 6, 10, -0.3 - N.a * 0.6 + wave(B, 1, 0.12), 21, 8, -2, WL); form(N, '-10 -4, -3 -11, 5 -10, 12 -2, 20 7, 21 12, 16 15, 8 12, -2 11, -10 6', FC, { own: true, k: 0.85 }); patch(N, '14 2, 26 6, 24 18, 12 16', { tone: 1 }); fold(N, '-2 -6, 5 -5, 12 2', -1.4, 3); var ns = N(18.4 * u, 7.4 * u); K.rc(0, ns[0], ns[1], Math.max(1, 1.8 * u), Math.max(1, 1.4 * u), '#2c2a38');
    form(N, '-6 -1, -16 -1, -25 5, -16 6, -7 5', FC, { own: true, k: 0.5 }); eye(N, u, 4, -2.8, 4, 2.4, '#ffd36b', '#2c2a38'); form(N, '-12 -7, -4 -15, 6 -12, 8 -6, 2 -8, -1 -3, -5 -8, -8 0', WL, { own: true, tex: 1 });
    form(N, strip(h0, 11, 1.4), HN, { own: true }); ridges(N, h0, 11, 1.4, 10, 3); K.Z(0);
    for (k = 0; k < 6; k++) { var p = T((-52 + (k * 37 + i * 7) % 110) * u, (-62 + (k * 29 + i * 6) % 100) * u); K.lit(p[0], p[1], '#ffffff'); }
    kick(B, 38, '#dfe8f3'); if (B.over) { var hc = N(4 * u, -10 * u); K.slash([hc[0] - 34 * u, hc[1] + 6 * u], 52 * u, -1.5, 0.5, 11 * u, ['#ffffff', '#e8f4fc', '#a8cfea', '#6f9cc8']); }
  };

  // the wild boar: a wedge with a razor back. Everything slopes down and forward from the bristles to the tusks
  BEAST.boar = function (W, H, anim, i, n) {
    var B = stand(W, H, anim, i, n, { h: 43, x: 0.4, lunge: 24, back: 8, crouch: 4, rear: 0.06, dive: 0.02 }), T = B.T, u = U, k;
    var FR = fur('#7a5140'), FD = fur(dim('#7a5140')), BR = fur('#38262a'), SK = fin('#b98474', K.SKIN), TK = fin('#f2e6c6', K.GLOSS), HO = fin('#2a222a', K.GLOSS), DK = ramp('#2a0c16');
    var hl = { x: -35, y: 4, l: [18, 13, 9], w: [11, 6, 3.6], hind: true, ph: 0, base: 0, stride: 22, M: FR, D: FD, foot: HOOF, hoof: 1, FM: HO, s: 0.95 }, fl = { x: 20, y: 8, l: [14, 13, 8], w: [10, 6, 3.8], ph: 0.75, base: 1, stride: 22, M: FR, D: FD, foot: HOOF, hoof: 1, FM: HO, s: 0.95, lift: [[-6, 7], [9, 0]] };
    leg(B, hl, true); leg(B, fl, true);
    var tl = curve(-48, -8, 2.5 + B.up * 1.2 + B.hit * 0.9, 5, 4, -0.16, function (q) { return wave(B, q * 0.6, 0.16); }); form(T, strip(tl, 4, 2.4), FR, { own: true }); tongue(T, tl[4][0], tl[4][1] - 1, 0.35 + B.up * 1.2 + B.hit * 0.9 + wave(B, 2, 0.3), 11, 6, 2, BR);
    form(T, '-51 0, -47 -14, -30 -23, -8 -31, 14 -42, 32 -38, 45 -20, 46 2, 34 18, 8 22, -18 18, -36 14, -50 12', FR, { k: 0.82 }); fold(T, '4 -34, 17 -10, 8 14', 2.8, 10); fold(T, '-22 -20, -28 -4, -20 12', -2.6, 9); patch(T, '-56 10, -20 10, 10 13, 44 6, 44 30, -56 30', { tone: 1, rag: true }); groove(T, '-12 -14, -8 2, -12 14', 1.4, 3);
    // the razor back: bristles from the hips to the brow, standing up when it is angry
    crest(T, [[-40, -17], [-26, -24], [-8, -31], [10, -40], [26, -40], [38, -32]], -0.75 + B.up * 0.45 - B.hit * 0.3, function (q) { return 9 + sin(q * PI) * 13; }, 11, BR, B, 0.07);
    leg(B, hl, false);
    var N = sub(T, 42 * u, -10 * u, B.val(0.1, 0.34, -0.12) - B.hurt * 0.4 + B.late * 0.03), op = B.mouth; K.Z(1);
    form(N, strip([[24, 14], [31, 11], [35, 3], [33, -5]], 6, 1), fin('#c8b890', K.GLOSS), { own: true });
    if (op) { form(N, '6 12, 32 14, 30 ' + (17 + op * 4) + ', 6 18', DK, { own: true, k: 0.2 }); form(N, '-2 14, 14 ' + (15 + op * 4) + ', 30 ' + (16 + op * 6) + ', 28 ' + (21 + op * 6) + ', 10 ' + (22 + op * 3) + ', -6 20', FR, { own: true }); }
    form(N, '-16 -18, -2 -20, 10 -13, 20 -4, 32 1, 40 4!, 41 15!, 30 17, 14 17, 0 18, -14 12, -20 -2', FR, { k: 0.85, own: true }); patch(N, '16 -10, 44 0, 44 20, 20 20, 22 6', { M: fur('#94695a') }); fold(N, '-4 -12, 8 -8, 20 2', -1.8, 4); groove(N, '26 1, 27 6', 1.6, 1.3); groove(N, '31 2.4, 32 7', 1.6, 1.3);
    form(N, '37 2!, 43 3!, 45 10, 43 17!, 37 17!', SK, { own: true, bev: 1.6 }); [[39.6, 7], [39.6, 12]].forEach(function (g) { var p = N(g[0] * u, g[1] * u); K.rc(0, p[0], p[1], Math.max(1, 2.2 * u), Math.max(1, 2 * u), '#2a0c16'); });
    form(N, '-14 -14, -21 -26, -13 -34!, -5 -24, -3 -14', FD, { own: true, k: 0.6 }); eye(N, u, 7, -6.4, 3.6, 2.2, '#ffb24a', '#fff0b0');
    var tk = curve(24, 15, -0.2, 7, 5, -0.36); form(N, strip(tk, 7, 1), TK, { own: true }); if (!op) groove(N, '36 16, 20 15.4, 10 12', 2, 1.5); K.Z(0); snort(B, N(45 * u, 9 * u));
    leg(B, fl, false); kick(B, 46); if (B.over) { var tp = N(tk[5][0] * u, tk[5][1] * u); K.slash([tp[0] - 26 * u, tp[1] - 6 * u], 40 * u, 1.1, -0.9, 10 * u, ['#ffffff', '#f4ead0', '#d8b48c', '#a8765a']); K.speed(0, B.x - 48 * u, B.y - 4 * u, 28 * u, 9 * u); }
  };

  // the mud rocky: a badger that rolls in river clay until the stones stay on. Cobbles overlap down its back like a
  // pangolin's scales, mud drips off the belly, and it digs with claws like picks
  BEAST.cobble = function (W, H, anim, i, n) {
    var B = stand(W, H, anim, i, n, { h: 42, x: 0.43, lunge: 16, back: 6, crouch: 5, rear: -0.26, dive: 0.12, bob: 1.4 }), T = B.T, u = U, k;
    var MD = fin('#8a6248', K.SKIN), MF = fin(dim('#8a6248'), K.SKIN), S = [C.rough('#8f98a4'), C.rough('#a89c88'), C.rough('#747f90')], WH = fur('#ece4d2'), BK = fur('#3a3038'), CL = fin('#e6d8b4', K.GLOSS), MS = K.coat(ramp('#5f9a3c'), 1);
    var hl = { x: -34, y: 12, l: [14, 11, 6], w: [12, 7, 5], hind: true, ph: 0, base: 0, stride: 18, step: 5, M: MD, D: MF, claw: CL, s: 1.1 }, fl = { x: 24, y: 12, l: [13, 11, 5], w: [11, 7.4, 5.6], ph: 0.75, base: 5, stride: 18, step: 5, M: MD, D: MF, claw: CL, s: 1.3, lift: [[4, 34], [14, 0]] };
    leg(B, hl, true); leg(B, fl, true);
    [[-52, 8, 10], [-61, 11, 8], [-68, 14, 6]].forEach(function (q, j) { var y = q[1] + wave(B, j * 0.7 + 1, 1.6); rock(T, (q[0] - q[2]) + ' ' + y + ', ' + (q[0] - q[2] * 0.5) + ' ' + (y - q[2] * 0.8) + ', ' + (q[0] + q[2] * 0.7) + ' ' + (y - q[2] * 0.7) + ', ' + (q[0] + q[2]) + ' ' + (y + q[2] * 0.3) + ', ' + q[0] + ' ' + (y + q[2] * 0.8), S[(j + 1) % 3], { k: 0.8 }); }); // a tail of pebbles
    form(T, '-56 12, -53 -8, -38 -24, -12 -33, 14 -31, 34 -20, 46 -4, 44 12, 32 21, 24 27!, 18 21, 4 23, -4 31!, -11 23, -28 22, -36 28!, -42 20, -54 19', MD, { k: 0.8 }); patch(T, '-58 12, 48 10, 48 40, -58 40', { tone: 1 });
    // cobbles, back to front, each row lapping over the one below
    [[1, -46, 2, 11], [0, -31, 7, 11], [2, -15, 9, 12], [1, 2, 9, 12], [0, 18, 7, 11], [2, 32, 1, 10], [2, -43, -13, 12], [1, -26, -10, 13], [0, -8, -9, 14], [2, 11, -9, 13], [1, 27, -12, 11], [0, -33, -26, 12], [2, -16, -28, 13], [1, 2, -28, 13], [0, 18, -25, 12]].forEach(function (q, j) {
      var r = q[3], w = 1 + (j % 3) * 0.08, y = q[2] + B.br * 0.3 - (j > 10 ? 1 : 0); rock(T, (q[1] - r * w) + ' ' + (y + 2) + ', ' + (q[1] - r * 0.7) + ' ' + (y - r * 0.66) + ', ' + (q[1] + r * 0.2) + ' ' + (y - r * 0.9) + ', ' + (q[1] + r * 0.9) + ' ' + (y - r * 0.4) + ', ' + (q[1] + r * w) + ' ' + (y + r * 0.3) + ', ' + (q[1] + r * 0.1) + ' ' + (y + r * 0.76) + ', ' + (q[1] - r * 0.7) + ' ' + (y + r * 0.6), S[q[0]], { k: 0.75 }); });
    form(T, '-40 -30, -28 -40, -14 -38, -2 -42, 6 -36, 0 -31, -8 -34, -13 -27, -20 -33, -28 -26, -33 -31', MS, { own: true, tex: 1 }); B0.leaf(T, u, -14, -38, 3.4 + wave(B, 1, 0.1), 11, ramp('#7cc04c')); B0.leaf(T, u, -13, -38, 2.7 + wave(B, 1.4, 0.1), 9, ramp('#5f9a3c'));
    leg(B, hl, false);
    var N = sub(T, 42 * u, -6 * u, B.val(0.12, -0.26, 0.28) - B.hurt * 0.4 + B.late * 0.03), op = B.mouth; K.Z(1);
    if (op) { form(N, '6 8, 26 8, 23 ' + (11 + op * 4) + ', 6 15', ramp('#4a1420'), { own: true, k: 0.2 }); form(N, '-2 11, 12 ' + (12 + op * 3) + ', 24 ' + (10 + op * 6) + ', 23 ' + (15 + op * 6) + ', 8 ' + (18 + op * 3) + ', -6 17', WH, { own: true }); B0.teeth(N, u, 9, 9.6, 23, 9, 4, 2.4, '#fff8e8'); }
    form(N, '-14 -8, -6 -17, 6 -16, 17 -7, 28 1, 32 5, 29 10, 18 11, 6 13, -8 14, -16 5', WH, { own: true, k: 0.88 }); patch(N, '-18 -4, -4 -8, 8 -8, 24 1, 24 6, 8 3, -4 5, -18 7', { M: BK }); patch(N, '-8 -20, 2 -18, 12 -13, 26 -1, 20 -3, 8 -9, -4 -12, -14 -12', { M: BK });
    form(N, '26 0, 31 1, 34 5, 31 9, 26 8', fin('#2a2028', K.GLOSS), { own: true }); form(N, '-12 -9, -18 -17, -12 -23, -5 -20, -4 -12', BK, { own: true, k: 0.6 }); eye(N, u, 8, -4.4, 3.4, 2.4, '#ffd36b', '#fff6d0'); if (!op) groove(N, '30 9.6, 18 9.4, 8 8', 1.8, 1.3); K.Z(0);
    leg(B, fl, false); for (k = 0; k < 3; k++) { var f = (B.f + k / 3) % 1, p = T((-32 + k * 27) * u, 24 * u); if (!B.hurt) K.rc(0, p[0], p[1] + f * 14 * u, Math.max(1, 1.8 * u), Math.max(1, 2.4 * u), '#6a4836'); }
    if (B.over) { var h = [B.x + 52 * u, B.gy - 8 * u]; for (k = 0; k < 3; k++) K.slash([h[0] - 26 * u, h[1] - (20 - k * 7) * u], (32 - k * 2) * u, -1.6, 0.7, 5 * u, ['#ffffff', '#f0e4c8', '#c8a878']); kick(B, 54, '#8a6248'); }
  };

  // the tunnel mole: velvet, blind, and nothing but digging. Hands like shovels, a pink star for a nose, and a miner's
  // helmet it must have got from somebody
  BEAST.mole = function (W, H, anim, i, n) {
    var B = stand(W, H, anim, i, n, { h: 40, x: 0.42, lunge: 14, back: 6, crouch: 4, rear: -0.34, dive: 0.16, bob: 1.6 }), T = B.T, u = U, k;
    var VL = fur('#5b5272'), VD = fur('#3f3852'), PK = fin('#f09a9c', K.SKIN), PD = fin('#b8686e', K.SKIN), CL = fin('#f2e8d2', K.GLOSS), HM = fin('#e0a92e', K.GLOSS), HD = fin('#9a6a24', K.GLOSS), LP = glow('#fff0a0'), IR = fin('#6a7488', K.METAL);
    function foot(far) { var ft = B.walk ? K.step(B.f + (far ? 0.5 : 0), B.x - (far ? 24 : 32) * u, 16 * u, 4 * u, B.gy) : [B.x - (far ? 24 : 32) * u, B.gy, 0], F = K.frame(ft[0], ft[1], ft[2] * 0.4); form(F, '-9 -8, 2 -10, 12 -5, 17 0.4!, -10 0.4!', far ? PD : PK, { own: true }); [6, 10, 14].forEach(function (c) { form(F, (c - 1.6) + ' -3!, ' + (c + 1.4) + ' -3!, ' + (c + 4) + ' 0.6!, ' + (c - 1) + ' 0.4!', CL, { own: true }); }); }
    function hand(far) { // the shovel: a broad pink palm turned out, five nails like pick heads
      var st = B.walk ? K.step(B.f + (far ? 0.25 : 0.75), 0, 18 * u, 8 * u, 0) : [0, 0, 0], g = B.key([far ? 44 : 34, 27], [far ? 40 : 28, -34], [far ? 62 : 58, 22]), s = T((far ? 26 : 18) * u, 6 * u), h = [B.x + g[0] * u + st[0], B.gy - 11 * u + (g[1] - 27) * u + st[1]], a = B.val(-0.75, -1.9, -0.35) + (st[1] < 0 ? -0.3 : 0), F = K.frame(h[0], h[1], a), M = far ? PD : PK;
      if (!far) K.Z(1); K.tube(0, s, h, 17 * u, 12 * u, far ? VD : VL); [[-9, 9, 0.62], [-3, 11, 0.26], [4, 11, -0.06], [10, 9, -0.4], [13, 4, -0.8]].forEach(function (q) { form(sub(F, q[0] * u, q[1] * u, q[2] - 0.35), '-3 -4!, 3 -4!, 3.4 5, 1 15!, -3 6', CL, { own: true, k: 0.7 }); }); form(F, '-11 -9, -4 -12, 9 -11, 16 -5, 15 6, 6 10, -7 11, -14 6, -14 -2', M, { own: true, k: 0.3 }); groove(F, '-6 11, -5 1', 2, 1.6); groove(F, '0 12, 0 0', 2, 1.6); groove(F, '6 11, 5 0', 2, 1.6); groove(F, '11 8, 9 -2', 2, 1.6); if (!far) K.Z(0); return h;
    }
    foot(true); hand(true);
    form(T, '-52 16, -54 -6, -42 -28, -18 -42, 8 -43, 30 -34, 46 -18, 54 -2, 52 14, 38 28, 8 34, -30 33, -48 27', VL, { k: 0.88 }); fold(T, '10 -36, 24 -14, 14 14', 2.4, 10); fold(T, '-26 -34, -36 -8, -26 20', -2.2, 10); patch(T, '-60 16, -20 17, 20 20, 56 8, 56 46, -60 46', { tone: 1, rag: true }); form(T, strip(curve(-48, 14, 3.3 + wave(B, 1, 0.16), 5, 4, 0.16), 6, 2.4), PK, { own: true });
    foot(false);
    var N = sub(T, 44 * u, -6 * u, B.val(0.1, -0.2, 0.2) - B.hurt * 0.4 + B.late * 0.05), op = B.mouth; K.Z(1);
    if (op) { form(N, '2 10, 20 9, 18 ' + (12 + op * 4) + ', 2 16', ramp('#5a1626'), { own: true, k: 0.2 }); form(N, '-6 13, 8 ' + (14 + op * 4) + ', 17 ' + (12 + op * 6) + ', 15 ' + (17 + op * 6) + ', 0 ' + (20 + op * 3), PK, { own: true }); B0.teeth(N, u, 8, 10, 16, 9.6, 2, 4, '#fff8e8'); }
    form(N, '-20 -16, -6 -18, 8 -11, 18 -3, 24 3, 22 9, 10 12, -8 14, -22 8', VL, { k: 0.85 }); form(N, '12 -5, 20 -3, 27 2, 26 8, 18 10, 11 6', PK, { own: true, k: 0.8 });
    for (k = 0; k < 9; k++) { var na = -1.9 + k * 0.47 + wave(B, k * 0.9, 0.14), l = 10 + (k % 3) * 1.6 + B.up * 2; form(sub(N, 26 * u, 4 * u, na - 1.57), '-1.5 0, 1.5 0, 1.5 ' + l * 0.7 + ', 0 ' + l + ', -1.5 ' + l * 0.7, k % 2 ? PK : fin('#ff7f92', K.SKIN), { own: true }); } var nc = N(26 * u, 4 * u); K.rc(0, nc[0] - 1.4 * u, nc[1] - 1.4 * u, 3 * u, 3 * u, '#7a2438'); // the star
    groove(N, '3 -7, 8 -6', 2.4, 1.6); // where an eye would be
    [[-0.35, 17], [0, 19], [0.3, 16]].forEach(function (q) { var a = N(12 * u, 6 * u), b = N((12 + cos(2.3 + q[0]) * q[1]) * u, (6 + sin(2.3 + q[0]) * q[1]) * u); K.line(0, a, b, '#d8d0e0'); });
    // the helmet, a size too small
    var Q = sub(N, -8 * u, -15 * u, -0.12 + B.late * 0.03 - B.hurt * 0.3); form(Q, '-15 3, -13 -8, -4 -15, 7 -14, 14 -6, 15 2', HM, { own: true, k: 0.9 }); form(Q, '-18 1!, 0 -1, 21 1!, 20 5!, 0 4, -18 5!', HM, { own: true, bev: 1.4 }); groove(Q, '-4 -14, -2 0', 2, 1.6); patch(Q, '-20 -20, -6 -16, -8 -4, -10 4, -20 6', { M: HD }); form(Q, '9 -11!, 16 -10!, 17 -2!, 10 -2!', IR, { own: true, bev: 1.2 }); form(Q, '15 -10, 19 -9, 19 -3, 15 -3', LP, { own: true });
    var lp = Q(19 * u, -6 * u); if (!B.hurt) for (k = 1; k < 9; k++) for (var j = -1; j <= 1; j++) if ((k + j + i) % 2) K.lit(lp[0] + k * 4 * u, lp[1] + (k * 0.6 + j * k * 1.1) * u, k < 4 ? '#fff6c8' : '#ffe08a'); K.Z(0);
    hand(false); if (B.over) { kick(B, 58, '#7a6552'); K.slash(T(18 * u, 0), 58 * u, -1.8, 0.55, 14 * u, ['#ffffff', '#f4e4d0', '#d0a88c', '#8a6a5a']); }
  };

  // a rat, shared by the two that live off people: hunched back, whiskers, a tail as long as the rest. g holds the build
  function rat(W, H, anim, i, n, g) {
    var B = stand(W, H, anim, i, n, { h: 37, x: 0.5, lunge: 18, back: 7, crouch: 5, rear: -0.24, dive: 0.1, bob: 1.6 }), T = B.T, u = U, k, s = g.fat;
    var FR = fur(g.col), FD = fur(dim(g.col)), PK = fin(g.skin, K.SKIN), PD = fin(dim(g.skin, -0.24), K.SKIN), BL = fur(g.bel), CL = fin('#efe4cc', K.GLOSS);
    var hl = { x: -25, y: 10, l: [15, 13, 6], w: [13 * s, 6, 3], hind: true, ph: 0, base: -2, stride: 20, M: FR, D: FD, FM: PK, FD: PD, foot: '-7 -4, 2 -5, 11 -2.4, 15 0.4!, -7 0.4!', back: 5 }, fl = { x: 17, y: 11, l: [11, 10, 5], w: [7 * s, 4.4, 2.6], ph: 0.5, base: 3, stride: 20, M: FR, D: FD, FM: PK, FD: PD, s: 0.8, foot: '-5 -4, 2 -5, 9 -2.4, 13 0.4!, -5 0.4!', lift: [[2, 24], [12, 10]] };
    var tl = curve(-42, 8, B.val(3.0, 2.7, 3.2), 12, 9, g.curl, function (q) { return wave(B, q * 0.55 + 0.5, 0.1); }); form(T, strip(tl, 7, 1.2), PK, { own: true }); ridges(T, tl, 7, 1.2, 12, 1.6);
    leg(B, hl, true); leg(B, fl, true);
    form(T, '-44 14, -47 -6, -36 ' + (-26 * s) + ', -12 ' + (-37 * s) + ', 12 ' + (-32 * s) + ', 28 -18, 34 -2, 29 14, 8 ' + (21 * s) + ', -24 ' + (22 * s), FR, { k: 0.88 }); patch(T, '-30 14, 0 12, 26 8, 34 -4, 38 30, -40 34', { M: BL, rag: true }); fold(T, '2 -26, 12 -8, 4 10', 2.2, 8); fold(T, '-18 -28, -31 -8, -22 14', -2.6, 10);
    if (g.back) g.back(B, T, u);
    leg(B, hl, false);
    var N = sub(T, 32 * u, -13 * u, B.val(0.06, -0.22, 0.12) - B.hurt * 0.4 + B.late * 0.04 + (B.idle ? sin(B.t * 3) * 0.02 : 0)), op = Math.max(B.mouth, g.gape || 0), E = g.ear; K.Z(1);
    form(N, '-2 -10, -8 ' + (-17 * E) + ', -4 ' + (-26 * E) + ', 6 ' + (-26 * E) + ', 9 ' + (-17 * E) + ', 6 -9', FD, { own: true, k: 0.4 });
    if (op) { form(N, '6 8, 24 9, 21 ' + (12 + op * 4) + ', 5 14', ramp('#5a1626'), { own: true, k: 0.2 }); form(N, '-6 12, 8 ' + (13 + op * 3) + ', 20 ' + (12 + op * 6) + ', 19 ' + (16 + op * 6) + ', 4 ' + (19 + op * 3), FR, { own: true }); }
    form(N, '-14 -7, -4 -14, 8 -11, 18 -3, 28 3, 33 7, 30 11, 18 11, 4 12, -10 12, -17 3', FR, { k: 0.88, own: true }); patch(N, '2 6, 20 6, 36 8, 34 16, -14 18, -10 8', { M: BL }); form(N, '28 2, 32 2, 36 6, 33 10, 28 8', PK, { own: true });
    form(N, '22 10!, 27 10!, 27 ' + (15 + op * 2) + '!, 24.6 ' + (18 + op * 2) + '!, 22 ' + (15 + op * 2) + '!', fin('#f0cc6a', K.GLOSS), { own: true, bev: 1 }); groove(N, '24.5 10, 24.5 17', 1.4, 1.1, { end: 1 });
    eye(N, u, 9, -5.4, 4.4, 3.4, g.eye, '#ffffff'); if (g.scar) K.line(0, N(5 * u, -12 * u), N(13 * u, 3 * u), '#e8b0a0'); // whiskers twitch
    [[-0.3, 20], [0.02, 22], [0.32, 18]].forEach(function (q, j) { var w = wave(B, j, 0.12), a = N(24 * u, 6 * u), b = N((24 + cos(2.5 + q[0] + w) * q[1]) * u, (6 + sin(2.5 + q[0] + w) * q[1]) * u); K.line(0, a, b, '#e8e2ee'); });
    form(N, g.torn ? '-12 -8, -20 -18, -18 -30, -10 -33, -9 -25!, -5 -32!, 1 -28, 3 -18, -1 -9' : '-11 -8, -18 ' + (-18 * E) + ', -15 ' + (-30 * E) + ', -6 ' + (-33 * E) + ', 2 ' + (-27 * E) + ', 4 ' + (-17 * E) + ', 0 -8', FR, { own: true, k: 0.4 }); form(N, g.torn ? '-10 -11, -15 -19, -13 -26, -9 -22, -4 -24, 0 -19, -2 -11' : '-9 -11, -14 ' + (-19 * E) + ', -11 ' + (-27 * E) + ', -5 ' + (-28 * E) + ', 0 ' + (-22 * E) + ', 0 -12', PK, { own: true, k: 0.3 }); if (g.head) g.head(B, N, u); K.Z(0);
    leg(B, fl, false); if (B.over) { kick(B, 40, g.dust); for (k = 0; k < 2; k++) K.slash(N((2 - k * 6) * u, (4 + k * 4) * u), (40 - k * 5) * u, -0.9, 0.8, 7 * u, ['#ffffff', '#f4ead0', '#c8a890']); }
    return B;
  }
  // the dock rat: fat on fish heads, one ear torn, a rope for a collar and a herring's bones in its teeth
  BEAST.dockrat = function (W, H, anim, i, n) {
    rat(W, H, anim, i, n, { fat: 1.1, col: '#6d7c86', bel: '#a4a89c', skin: '#e0958e', ear: 0.86, curl: 0.3, torn: 1, scar: 1, eye: '#c8f06a', gape: 0.35, dust: '#8a8478',
      back: function (B, T, u) { var BR = fin('#e6dcc4', K.STONE); [[-30, -22, 5], [-23, -29, 4], [-36, -12, 3.6]].forEach(function (q) { var p = T(q[0] * u, q[1] * u); A.orb(p[0], p[1], q[2], BR); K.rc(0, p[0] - 0.8 * u, p[1] - 0.8 * u, Math.max(1, 1.8 * u), Math.max(1, 1.8 * u), '#3a3440'); }); // barnacles
        var RP = K.coat(fin('#c89a5c', K.SKIN), 5); form(T, '14 -30!, 21 -27!, 32 6!, 26 12!, 20 -8', RP, { own: true, k: 0.9 }); groove(T, '16 -26, 22 -26', 1.6, 1.2); },
      head: function (B, N, u) { var F = sub(N, 27 * u, 14 * u, -N.a + 0.2 + wave(B, 1.2, 0.14) + B.hit * 0.5), k, W2 = '#f0f2ea'; K.line(0, F(-11 * u, 0), F(13 * u, 1 * u), W2); for (k = 0; k < 4; k++) K.line(0, F((-6 + k * 4.4) * u, -3.4 * u), F((-4.6 + k * 4.4) * u, 4 * u), W2); form(F, '12 -4!, 17 -4, 21 0.6!, 17 4.6, 12 4!', ramp('#dfe4da'), { own: true }); K.px(0, F(17 * u, -0.6 * u)[0], F(17 * u, -0.6 * u)[1], '#141a26'); form(F, '-10 0!, -16 -5!, -14 0.4, -16 5!', ramp('#dfe4da'), { own: true }); } });
  };
  // the mine rat: starved lean, white-eyed from the dark, ore grown up through its spine
  BEAST.minerat = function (W, H, anim, i, n) {
    rat(W, H, anim, i, n, { fat: 0.84, col: '#8a5f4c', bel: '#c49a7c', skin: '#e8a898', ear: 1.12, curl: 0.18, eye: '#e8fbff', dust: '#7a6552',
      back: function (B, T, u) { var C1 = fin('#7ad8ff', K.GLOSS), C2 = fin('#4a8cf0', K.GLOSS), k; [[-38, -14, -1.05, 13], [-31, -21, -0.8, 17], [-22, -26, -0.5, 21], [-12, -29, -0.22, 25], [-2, -28, 0.02, 20], [7, -25, 0.3, 15]].forEach(function (q, j) { shard(T, q[0], q[1] + 4, q[2], q[3], j % 2 ? C1 : C2, 0.24); }); for (k = 0; k < 4; k++) { var p = T((-30 + k * 12) * u, (-46 - (k * 7 + B.i * 2) % 14) * u); K.lit(p[0], p[1], k % 2 ? '#dff6ff' : '#7ad8ff'); } } });
  };

  // the mirage lizard: runs upright on its hind legs, tail out behind, and throws open a frill as wide as itself
  BEAST.frill = function (W, H, anim, i, n) {
    var B = stand(W, H, anim, i, n, { h: 39, x: 0.45, lunge: 14, back: 7, crouch: -2, rear: -0.3, dive: 0.26, bob: 2.4, pitch: 0 }), T = B.T, u = U, k;
    var SN = K.coat(fin('#d9ac62', K.SKIN), 2), SD = K.coat(fin(dim('#d9ac62'), K.SKIN), 2), BE = fin('#f4e4bc', K.SKIN), FR = fin('#2fb8ac', K.SKIN), FD = fin('#ee6a3c', K.SKIN), CL = fin('#4a3a3a', K.GLOSS), DK = ramp('#5a1626');
    var hl = { x: -6, y: 4, l: [18, 16, 11], w: [13, 6, 3.4], hind: true, ph: 0, base: 2, stride: 38, step: 11, M: SN, D: SD, foot: '-5 -4, 3 -5, 13 -2.4, 17 0.4!, -5 0.4!', back: 5 };
    if (B.go) for (k = 0; k < 5; k++) { var hx = B.x - (30 + k * 13 + (B.i % 3) * 3) * u; K.rc(0, hx, B.gy - (10 + (k * 17) % 46) * u, (12 - k) * u, 1, k % 2 ? '#f6e6c0' : '#d9c08c'); }
    leg(B, hl, true);
    var tl = curve(-11, 3, 2.62 - B.go * 0.35 + B.up * 0.2 - B.hit * 0.5, 9.4, 8, 0.07 + B.go * 0.01, function (q) { return wave(B, q * 0.6, 0.11); }); form(T, strip(tl, 15, 1), SN, { k: 0.8 }); for (k = 1; k < 7; k++) { var tp = T(tl[k][0] * u, tl[k][1] * u), td = T(tl[k][0] * u + 1, tl[k][1] * u); patch(T, (tl[k][0] - 2) + ' ' + (tl[k][1] - 8) + ', ' + (tl[k][0] + 2) + ' ' + (tl[k][1] - 8) + ', ' + (tl[k][0] + 2) + ' ' + (tl[k][1] + 1) + ', ' + (tl[k][0] - 2) + ' ' + (tl[k][1] + 1), { M: FD }); }
    function arm(far) { var s0 = T((far ? 20 : 15) * u, (far ? -15 : -12) * u), h = T((B.val(26, 30, 38) + (far ? 4 : 0) + wave(B, far ? 1 : 0, 1.6)) * u, (B.val(3, -20, -2) - (far ? 4 : 0) + wave(B, far ? 2 : 1, 1.6)) * u), e = K.ik(s0, h, 10 * u, 10 * u, 1), F = bone(s0, e, 10); form(F, '-3.4 -2, 3.4 -2, 2.6 5, 2.6 11, -2.6 11, -2.8 5', far ? SD : SN); F = bone(e, h, 9); form(F, '-2.4 -1, 2.4 -1, 2 6, 3.4 10, -3 10, -2 6', far ? SD : SN); [-2.4, 2.2].forEach(function (c) { form(F, (c - 1.4) + ' 8!, ' + (c + 1.4) + ' 8!, ' + c * 2.2 + ' 15.6!', CL, { own: true }); }); }
    arm(true);
    form(T, '-19 7, -17 -6, -4 -13, 10 -20, 21 -29, 30 -25, 28 -12, 17 1, 3 12, -11 14', SN, { k: 0.85 }); patch(T, '30 -24, 34 -10, 18 8, 4 18, -10 20, 0 8, 14 -2, 22 -14', { M: BE }); [[-10, -10], [-1, -14], [8, -19]].forEach(function (q) { patch(T, (q[0] - 2) + ' ' + (q[1] - 5) + ', ' + (q[0] + 3) + ' ' + (q[1] - 5) + ', ' + (q[0] + 2) + ' ' + (q[1] + 9) + ', ' + (q[0] - 1) + ' ' + (q[1] + 8), { M: FD }); });
    leg(B, hl, false);
    // the frill: folded on the neck like an umbrella, open it is all you see
    var N = sub(T, 25 * u, -31 * u, B.val(0.16, 0.42, -0.08) - B.hurt * 0.4 + B.late * 0.04), op = Math.max(B.up * 0.9, B.mouth), fo = B.val(0.3, 1.0, 0.92) + B.hurt * 0.4, r0 = 33, o = [], m = 9; form(T, '16 -22, 21 -33, 28 -36, 33 -30, 30 -18', SN, { k: 0.8 });
    function rim(rr, sh) { o = []; for (k = 0; k <= m; k++) { var a = 1.75 + (k / m) * (1.3 + fo * 2.7) - 0.15 * fo + sh, l = rr * (0.46 + 0.54 * fo) * (0.86 + 0.14 * sin(k / m * PI)); o.push((-3 + cos(a) * l).toFixed(1) + ' ' + (2 + sin(a) * l).toFixed(1) + '!'); if (k < m) { var a2 = a + (1.3 + fo * 2.7) / m / 2; o.push((-3 + cos(a2) * l * 0.88).toFixed(1) + ' ' + (2 + sin(a2) * l * 0.88).toFixed(1)); } } return '3 3!, ' + o.join(', ') + ', 4 -3!'; }
    form(N, rim(r0, 0), FD, { own: true, k: 0.4 }); form(N, rim(r0 * 0.78, 0), FR, { own: true, k: 0.4 }); for (k = 0; k <= m; k++) { var ga = 1.75 + (k / m) * (1.3 + fo * 2.7) - 0.15 * fo, gl = r0 * (0.46 + 0.54 * fo) * 0.86; groove(N, '-3 2, ' + (-3 + cos(ga) * gl) + ' ' + (2 + sin(ga) * gl), 2.2, 1.5); if (k < m && fo > 0.6) { var sa = ga + 0.2, sp = N((-3 + cos(sa) * gl * 0.62) * u, (2 + sin(sa) * gl * 0.62) * u); K.rc(0, sp[0], sp[1], Math.max(1, 2.4 * u), Math.max(1, 2.4 * u), '#ffe08a'); } }
    K.Z(1); if (op) { form(N, '2 3, 20 4, 18 ' + (7 + op * 6) + ', 2 9', DK, { own: true, k: 0.2 }); form(N, '-4 5, 8 ' + (7 + op * 4) + ', 20 ' + (6 + op * 9) + ', 18 ' + (9 + op * 9) + ', 6 ' + (12 + op * 4) + ', -5 9', BE, { own: true }); form(N, '8 ' + (5 + op * 3) + ', 20 ' + (4 + op * 4) + ', 28 ' + (3 + op * 3) + '!, 20 ' + (6 + op * 5) + ', 9 ' + (8 + op * 4), fin('#e8607a', K.SKIN), { own: true }); }
    form(N, '-9 -3, -4 -9, 5 -9, 14 -5, 24 1, 25 5, 16 7, 4 8, -7 6', SN, { own: true, k: 0.85 }); patch(N, '6 3, 28 3, 26 10, -8 10', { M: BE }); form(N, '0 -8, 4 -13!, 8 -8', SD, { own: true }); eye(N, u, 6, -4.4, 4, 3.4, '#ffd36b', '#2a1a20'); var np = N(22 * u, 1.6 * u); K.px(0, np[0], np[1], '#4a3a3a'); K.Z(0);
    arm(false); if (B.over) { K.slash(T(10 * u, -20 * u), 40 * u, -1.0, 0.7, 9 * u, ['#ffffff', '#fbe9b8', '#e8b45a', '#c07a3c']); kick(B, 30, '#d9c08c'); }
  };

  // sprawled legs, for the things that carry their belly low: elbow above the back of the foot, toes spread
  function sprawl(B, x, y, far, o) {
    var u = U, s = B.T(x * u, y * u), bx = s[0] + (o.fwd || 0) * u + (o.hind ? -1 : 1) * B.hit * 4 * u, ft = B.walk ? K.step(B.f + o.ph + (far ? 0.5 : 0), bx, 24 * u, 6 * u, B.gy) : [bx, B.gy, 0], w = o.w || 9, F, M = far ? o.D : o.M;
    if (o.lift) ft = [ft[0] + (o.lift[0][0] * B.up + o.lift[1][0] * B.hit) * u, ft[1] - (o.lift[0][1] * B.up + o.lift[1][1] * B.hit) * u, ft[2]]; var h = [ft[0] - 2 * u, ft[1] - 4 * u], e = K.ik(s, h, (o.a || 13) * u, (o.b || 13) * u, o.hind ? -1 : 1);
    F = bone(s, e, 10); form(F, sc('-5 -3, 5 -3, 5 4, 4 11, -4 11, -5 4', w / 9, 1), M, { up: 1 }); F = bone(e, h, 10); form(F, sc('-4 -2, 4 -2, 3 5, 3.4 10, -3.4 10, -3 5', w / 9, 1), M, { up: 1 });
    F = K.frame(ft[0], ft[1], ft[2] * 0.5); [[-0.2, 13], [0.02, 15], [0.24, 13], [1.1, 7]].forEach(function (q) { form(sub(F, 0, -3 * u, -1.57 + q[0]), sc('-2.2 -2, 2.2 -2, 2 6, 2.6 10, 0 13, -2.6 10, -2 6', w / 9, q[1] / 13), far ? o.FD : o.FM, { own: true }); }); form(F, sc('-6 -5, 3 -6, 7 -1, 5 0.4!, -6 0.4!', w / 9, 1), M, {});
  }
  // the salamander of the lava river: wet black skin blotched like embers, belly on the ground, and its back on fire
  BEAST.ember = function (W, H, anim, i, n) {
    var B = stand(W, H, anim, i, n, { h: 25, x: 0.47, lunge: 16, back: 8, crouch: 1, rear: -0.14, dive: 0.05, bob: 1 }), T = B.T, u = U, k, F3 = [soft('#e2452a'), soft('#ff9330'), soft('#ffe27a')];
    var SK = fin('#463048', K.GLOSS), SD = fin('#2e2036', K.GLOSS), OR = fin('#ff8a34', K.GLOSS), YL = fin('#ffc45a', K.GLOSS), DK = ramp('#5a0c18'), sw = B.go ? sin(B.t * 2) : 0;
    var o1 = { ph: 0, hind: true, w: 11, M: SK, D: SD, FM: OR, FD: fin('#b4502c', K.GLOSS), fwd: -5 }, o2 = { ph: 0.5, w: 10, M: SK, D: SD, FM: OR, FD: fin('#b4502c', K.GLOSS), fwd: 9, lift: [[4, 20], [12, 4]] };
    var tl = curve(-36, 3, 2.95 + B.up * 0.3 - B.hit * 0.2, 10, 8, 0.07, function (q) { return wave(B, q * 0.6, 0.16); });
    // fire first: it stands behind the body
    var Q = sub(T, 0, 0, PI - T.a), fl = []; for (k = 0; k < 8; k++) { var bx = 30 - k * 10.5; fl.push([-bx, 6 + sin(k / 7 * PI) * 5, B.go * 0.25 + 0.12 - B.hit * 0.3, (17 + sin(k / 7 * PI) * 24 + (k % 2) * 8) * (1 + B.up * 0.35), 15, k % 2 ? 3 : -3]); } fire(Q, B, fl, F3, 1);
    sprawl(B, -26, 0, true, o1); sprawl(B, 22, 0, true, o2);
    form(T, strip(tl, 21, 1), SK, { k: 0.85 }); [1, 3, 5].forEach(function (j) { patch(T, (tl[j][0] - 5) + ' ' + (tl[j][1] - 9) + ', ' + (tl[j][0] + 4) + ' ' + (tl[j][1] - 8) + ', ' + (tl[j][0] + 5) + ' ' + (tl[j][1] - 1) + ', ' + (tl[j][0] - 4) + ' ' + (tl[j][1] + 1), { M: OR }); }); var tq = K.frame(T(tl[8][0] * u, tl[8][1] * u)[0], T(tl[8][0] * u, tl[8][1] * u)[1], PI - 0.7); fire(tq, B, [[0, -4, 0, 20, 11, 3]], F3, 1);
    form(T, '-46 2, -42 -10, -24 -16, 0 -17, 22 -15, 36 -10, 42 0, 36 13, 14 16, -14 16, -38 13', SK, { k: 0.9 }); patch(T, '-50 8, -20 10, 10 10, 44 5, 44 24, -50 24', { M: OR }); [[-30, -9, 8], [-11, -13, 7], [8, -11, 8], [-20, 3, 5], [0, 1, 5], [24, -6, 5]].forEach(function (q) { patch(T, (q[0] - q[2]) + ' ' + q[1] + ', ' + (q[0] - q[2] * 0.3) + ' ' + (q[1] - q[2] * 0.7) + ', ' + (q[0] + q[2]) + ' ' + (q[1] - q[2] * 0.2) + ', ' + (q[0] + q[2] * 0.5) + ' ' + (q[1] + q[2] * 0.7) + ', ' + (q[0] - q[2] * 0.6) + ' ' + (q[1] + q[2] * 0.5), { M: q[2] > 6 ? OR : YL }); });
    sprawl(B, -24, 4, false, o1);
    var N = sub(T, 38 * u, -4 * u, B.val(-0.06, -0.42, 0.1) + sw * 0.05 - B.hurt * 0.4 + B.late * 0.03), op = B.mouth; K.Z(1);
    if (op) { form(N, '2 5, 40 4, 38 ' + (8 + op * 6) + ', 4 12', DK, { own: true, k: 0.2 }); form(N, '8 6, 30 6, 28 ' + (8 + op * 4) + ', 10 10', soft('#ff9330'), { own: true, k: 0.2 }); form(N, '-8 9, 14 ' + (11 + op * 4) + ', 38 ' + (8 + op * 9) + ', 40 ' + (12 + op * 9) + ', 16 ' + (18 + op * 5) + ', -10 17', OR, { own: true }); }
    form(N, '-12 -10, 4 -15, 18 -15, 32 -9, 42 -1, 42 5, 28 9, 8 10, -12 10', SK, { k: 0.9 }); patch(N, '16 4, 44 0, 44 12, -10 14, -8 8', { M: OR }); patch(N, '-4 -14, 6 -18, 12 -12, 4 -8', { M: YL }); if (!op) groove(N, '42 3, 24 6, 4 7', 2, 1.5); form(N, '12 -13, 15 -21, 23 -21, 27 -12', SK, { own: true, k: 0.8 }); eye(N, u, 20, -15.6, 5, 4, '#ffd84a', '#ffffff'); [[36, -3], [39, -2.4]].forEach(function (q) { var p = N(q[0] * u, q[1] * u); K.px(0, p[0], p[1], '#1a0c1a'); }); K.Z(0);
    sprawl(B, 24, 4, false, o2);
    for (k = 0; k < 6; k++) { var f = (B.f + k / 6) % 1, p = T((-44 + k * 14) * u, (-22 - f * 44) * u); K.lit(p[0], p[1], f < 0.5 ? '#ffe27a' : '#ff9330'); }
    if (B.over) { var mc = N(42 * u, 8 * u); fire(K.frame(mc[0], mc[1], -1.45), B, [[-3, -4, 0.14, 34, 15, 3], [3, -4, -0.1, 40, 14, -3], [0, -4, 0, 24, 18, 0]], F3, 1); }
  };
  // the one from the furnaces of the sea bed: a boulder of cooled crust with smoking vents along its back
  BEAST.vent = function (W, H, anim, i, n) {
    var B = stand(W, H, anim, i, n, { h: 33, x: 0.45, lunge: 14, back: 7, crouch: 2, rear: -0.18, dive: 0.1, bob: 1.2 }), T = B.T, u = U, k;
    var RK = C.rough('#5c5a6c'), RD = C.rough('#403c50'), GL = glow('#ff7a2c'), SK = fin('#6e3c40', K.SKIN), SD = fin('#4a2834', K.SKIN), TW = fin('#e8dcc8', K.STONE), RW = fin('#e2525a', K.SKIN), HT = glow('#ffd06a');
    var o1 = { ph: 0, hind: true, w: 15, a: 13, b: 14, M: SK, D: SD, FM: SK, FD: SD, fwd: -3 }, o2 = { ph: 0.5, w: 15, a: 13, b: 14, M: SK, D: SD, FM: SK, FD: SD, fwd: 7, lift: [[4, 26], [12, 2]] };
    sprawl(B, -28, 6, true, o1); sprawl(B, 24, 6, true, o2);
    var tl = curve(-40, 4, 3.0, 9, 5, 0.1, function (q) { return wave(B, q * 0.7, 0.14); }), te = tl[5]; form(T, strip(tl, 26, 12), SK, { k: 0.85 }); form(T, (te[0] + 12) + ' ' + (te[1] - 12) + ', ' + (te[0] - 6) + ' ' + (te[1] - 24) + ', ' + (te[0] - 18) + ' ' + (te[1] - 14) + '!, ' + (te[0] - 16) + ' ' + te[1] + ', ' + (te[0] - 20) + ' ' + (te[1] + 9) + '!, ' + (te[0] - 4) + ' ' + (te[1] + 14) + ', ' + (te[0] + 12) + ' ' + (te[1] + 8), RW, { own: true, k: 0.5 }); [-14, -5, 4].forEach(function (y) { groove(T, (te[0] + 6) + ' ' + (te[1] + y * 0.5) + ', ' + (te[0] - 14) + ' ' + (te[1] + y * 1.1), 1.8, 1.8); });
    // vents: chimneys grown crooked, breathing in turn
    [[-26, -17, -0.3, 25, 8], [-8, -23, -0.1, 34, 9], [11, -20, 0.2, 22, 8]].forEach(function (q, j) { var F = sub(T, q[0] * u, q[1] * u, PI + q[2]), w = q[4], l = q[3]; rock(F, -w + ' -4!, ' + w + ' -4!, ' + w * 0.72 + ' ' + l * 0.5 + '!, ' + w * 0.84 + ' ' + (l - 3) + '!, ' + w * 0.5 + ' ' + l + '!, ' + -w * 0.6 + ' ' + (l - 1) + '!, ' + -w * 0.6 + ' ' + l * 0.5 + '!', RD, { bev: 1.6 }); form(F, -w * 0.5 + ' ' + (l - 2.4) + ', 0 ' + (l - 3.4) + ', ' + w * 0.5 + ' ' + (l - 2.4) + ', 0 ' + (l + 1), HT, { own: true, k: 0.3 });
      for (k = 0; k < 4; k++) { var f = (B.f * (B.walk ? 1 : 1) + k / 4 + j * 0.31) % 1, p = F(sin(f * 5 + j * 2) * 4 * u - f * 6 * B.go * u, (l + 3 + f * 24) * u); K.puff(0, p[0], p[1], (2.4 + f * 5 + B.up * 2) * u, f < 0.4 ? '#565064' : '#77718a', true); } });
    form(T, '-50 6, -50 -8, -34 -20, -8 -26, 18 -24, 36 -14, 44 0, 38 18, 12 24, -18 24, -42 18', SK, { k: 0.9 }); patch(T, '-54 14, 0 16, 46 10, 46 34, -54 34', { tone: 1 });
    form(T, '-48 -2, -34 -13, -8 -18, 16 -16, 36 -7, 42 3, 34 9, 12 4, -10 3, -32 8, -47 9', GL, { own: true, k: 0.3 }); // the heat between the plates
    [['-52 6!, -51 -8!, -38 -21!, -28 -20!, -31 -6!, -38 5!, -46 11!'], ['-29 -20!, -10 -28!, 0 -27!, -2 -10!, -8 3!, -22 6!, -31 -5!'], ['2 -27!, 20 -25!, 28 -19!, 24 -4!, 14 5!, -2 4!, 0 -10!'], ['30 -18!, 42 -8!, 46 2!, 38 10!, 24 8!, 26 -4!']].forEach(function (d, j) { rock(T, d[0], j % 2 ? RK : C.rough('#6a6678'), { bev: 2 }); }); [[-36, -8, -30, 0], [-16, -18, -12, -8], [12, -18, 16, -8]].forEach(function (q, j) { K.line(0, T(q[0] * u, q[1] * u), T(q[2] * u, q[3] * u), j % 2 ? '#ffb04a' : '#ff7a2c'); });
    [[-44, 12], [-39, 15], [-34, 13]].forEach(function (q, j) { form(T, (q[0] - 2) + ' ' + (q[1] - 8) + '!, ' + (q[0] + 2) + ' ' + (q[1] - 8) + '!, ' + (q[0] + 2.6) + ' ' + (q[1] + 5) + '!, ' + (q[0] - 2.6) + ' ' + (q[1] + 5) + '!', TW, { own: true, bev: 1 }); form(T, (q[0] - 3) + ' ' + (q[1] - 13 - j) + ', ' + q[0] + ' ' + (q[1] - 16 - j) + ', ' + (q[0] + 3) + ' ' + (q[1] - 13 - j) + ', ' + (q[0] + 1.6) + ' ' + (q[1] - 7) + ', ' + (q[0] - 1.6) + ' ' + (q[1] - 7), RW, { own: true }); }); // tube worms
    sprawl(B, -26, 10, false, o1);
    var N = sub(T, 38 * u, 0, B.val(0, -0.36, 0.14) - B.hurt * 0.4 + B.late * 0.03), op = B.mouth; K.Z(1);
    if (op) { form(N, '2 5, 36 6, 34 ' + (10 + op * 6) + ', 4 14', HT, { own: true, k: 0.2 }); } form(N, '-10 6, 12 ' + (9 + op * 4) + ', 36 ' + (7 + op * 8) + ', 38 ' + (13 + op * 8) + ', 14 ' + (20 + op * 5) + ', -10 18', SK, { own: true });
    form(N, '-14 -14, 2 -18, 20 -16, 34 -8, 41 1, 38 9, 20 11, -10 12', SK, { own: true, k: 0.9 }); rock(N, '-14 -14!, -2 -21!, 14 -21!, 28 -15!, 36 -7!, 22 -5!, 8 -7!, -8 -3!', RK, { bev: 2 }); rock(N, '6 -20!, 12 -28!, 18 -19!', RD, { bev: 1.2 }); rock(N, '19 -18!, 25 -25!, 28 -15!', RD, { bev: 1.2 }); form(N, '14 -6, 20 -9, 27 -6, 26 0, 19 2, 14 -1', SD, { own: true, k: 0.6 }); eye(N, u, 20.6, -3.6, 5.6, 4, '#ffb04a', '#fff6c8'); K.line(0, N(-6 * u, -12 * u), N(6 * u, -14 * u), '#ff7a2c'); patch(N, '-14 5, 10 6, 42 3, 42 14, -14 16', { M: fin('#a8604c', K.SKIN) }); if (!op) { K.line(0, N(39 * u, 7 * u), N(20 * u, 10 * u), '#ff8a34'); K.line(0, N(20 * u, 10 * u), N(4 * u, 10 * u), '#c8432e'); } [[36, -1], [32, -3]].forEach(function (q) { var p = N(q[0] * u, q[1] * u); K.px(0, p[0], p[1], '#2a1020'); }); K.Z(0);
    sprawl(B, 26, 8, false, o2); if (B.over) { kick(B, 48, '#ff9330'); for (k = 0; k < 5; k++) shard(K.frame(B.x + (38 + k * 8) * u, B.gy, 0), 0, 2, (k - 2) * 0.24, 16 + (k * 7) % 12, k % 2 ? GL : RK, 0.24); }
  };

  // the deep terra behemoth: a hippopotamus as big as a cave, and the cave has started to grow on it. Dripstone and
  // crystals on the back, a jaw like a trapdoor
  BEAST.cavern = function (W, H, anim, i, n) {
    var B = stand(W, H, anim, i, n, { h: 45, x: 0.42, lunge: 16, back: 8, crouch: 4, rear: -0.1, dive: 0.07, bob: 1.6 }), T = B.T, u = U, k;
    var SK = K.coat(fin('#93808c', K.SKIN), 4), SD = K.coat(fin(dim('#93808c'), K.SKIN), 4), LM = C.rough('#d6c39a'), LD = C.rough('#a48f78'), CR = fin('#58d8d0', K.GLOSS), CD = fin('#2f94b4', K.GLOSS), PK = fin('#d08a8e', K.SKIN), TK = fin('#f2e6c6', K.GLOSS), NL = fin('#e0d0b0', K.GLOSS), DK = ramp('#5a1626');
    var ft = '-9 -8, 4 -9, 12 -5, 14 0.4!, -9 0.4!', hl = { x: -38, y: 14, l: [15, 13, 9], w: [17, 12, 10], hind: true, ph: 0, base: 0, stride: 20, step: 5, M: SK, D: SD, foot: ft, FM: null, hoof: 1, s: 1 }, fl = { x: 24, y: 16, l: [14, 13, 8], w: [15, 12, 10], ph: 0.75, base: 2, stride: 20, step: 5, M: SK, D: SD, foot: ft, hoof: 1, lift: [[0, 6], [8, 0]] };
    function nails(l) { [2, 7, 12].forEach(function (c) { var F = K.frame(l.ft[0], l.ft[1], 0); form(F, (c - 2.4) + ' -4!, ' + (c + 2) + ' -4!, ' + (c + 2.4) + ' 0.4!, ' + (c - 2.4) + ' 0.4!', NL, { own: true, bev: 1 }); }); }
    nails(leg(B, hl, true)); nails(leg(B, fl, true));
    [[-44, -24, -0.7, 15], [-33, -32, -0.42, 22], [-20, -37, -0.24, 30], [-6, -40, -0.06, 25], [8, -39, 0.12, 33], [21, -35, 0.3, 21], [32, -28, 0.5, 14]].forEach(function (q, j) { shard(T, q[0], q[1] + 5, q[2], q[3], j % 2 ? LD : LM, 0.27); });
    var tl = curve(-56, -6, 2.4, 5, 4, -0.14, function (q) { return wave(B, q * 0.8, 0.2); }); form(T, strip(tl, 6, 3), SK, { own: true });
    form(T, '-60 10, -61 -12, -48 -32, -20 -42, 10 -43, 34 -36, 50 -20, 55 0, 50 20, 34 33, 0 37, -36 34, -54 26', SK, { k: 0.92 }); patch(T, '-64 18, -20 22, 20 22, 58 10, 58 50, -64 50', { tone: 1 }); fold(T, '18 -34, 30 -10, 22 18', 3, 12); fold(T, '-34 -34, -46 -8, -34 22', -3, 12); groove(T, '40 -20, 46 0, 40 20', 2.6, 3); groove(T, '48 -12, 52 4, 47 18', 2.2, 2.6); groove(T, '-14 30, -4 22, 4 30', 1.8, 2.4);
    // flowstone poured over the back, crystals where it broke
    form(T, '-54 -22, -40 -38, -14 -46, 14 -46, 34 -38, 46 -26, 40 -20, 36 -8!, 31 -20, 24 -24, 20 -4!, 13 -24, 4 -28, 0 -12!, -6 -28, -16 -28, -21 -8!, -27 -24, -36 -22, -40 -6!, -45 -16', LM, { own: true, k: 0.75 }); [[-26, -40], [2, -45], [27, -40]].forEach(function (q) { groove(T, q[0] + ' ' + q[1] + ', ' + (q[0] + 2) + ' ' + (q[1] + 14), 2, 2.4); });
    [[-28, -30, -0.5, 16, 0], [-24, -31, 0.1, 21, 1], [-19, -30, 0.6, 14, 0], [14, -32, -0.3, 14, 1], [18, -32, 0.24, 18, 0]].forEach(function (q) { shard(T, q[0], q[1], q[2], q[3], q[4] ? CR : CD, 0.24); });
    nails(leg(B, hl, false));
    var N = sub(T, 46 * u, -8 * u, B.val(0.1, -0.24, 0.1) - B.hurt * 0.3 + B.late * 0.03), op = B.mouth, g = op * 22 + B.up * 10; K.Z(1);
    form(N, '2 8, 40 8, 40 ' + (14 + g * 0.7) + ', 20 ' + (20 + g * 0.8) + ', 0 20', DK, { own: true, k: 0.2 }); if (g > 6) form(N, '8 ' + (10 + g * 0.5) + ', 24 ' + (12 + g * 0.6) + ', 36 ' + (12 + g * 0.72) + ', 24 ' + (20 + g * 0.7) + ', 8 ' + (18 + g * 0.5), PK, { own: true });
    form(N, strip([[36, 20 + g], [39, 10 + g * 0.8], [36, 1 + g * 0.7]], 9, 1), TK, { own: true }); form(N, strip([[22, 20 + g * 0.8], [24, 12 + g * 0.7], [22, 5 + g * 0.6]], 7, 1), TK, { own: true });
    form(N, '-14 6, 0 14, 18 ' + (16 + g * 0.6) + ', 34 ' + (14 + g * 0.9) + ', 46 ' + (14 + g) + ', 46 ' + (26 + g) + ', 34 ' + (32 + g) + ', 12 ' + (30 + g * 0.6) + ', -10 22', SK, { own: true, k: 0.85 });
    form(N, '-20 -14, -6 -23, 10 -21, 20 -12, 34 -12, 47 -6, 52 5, 46 14, 30 15, 10 14, -12 14', SK, { own: true, k: 0.92 }); patch(N, '-14 9, 14 9, 34 9, 56 4, 54 20, -14 18', { M: PK }); fold(N, '2 -14, 14 -8, 22 2', -2, 5); form(N, '34 -11, 38 -17, 45 -15, 47 -7', SK, { own: true, k: 0.7 }); var np = N(42 * u, -11 * u); K.rc(0, np[0], np[1], Math.max(1, 2.6 * u), Math.max(1, 1.8 * u), '#3a1626');
    form(N, '4 -19, 7 -26, 14 -25, 17 -17', SK, { own: true, k: 0.7 }); eye(N, u, 11, -20.6, 4, 2.8, '#58d8d0', '#eafffa'); form(N, '-12 -18, -17 -28, -9 -31, -3 -21', SD, { own: true, k: 0.5 }); K.Z(0);
    nails(leg(B, fl, false)); for (k = 0; k < 3; k++) { var f = (B.f + k / 3) % 1, p = T((-39 + k * 40) * u, (-4 + f * 30) * u); K.rc(0, p[0], p[1], 1, Math.max(1, 2 * u), '#bfeee8'); }
    if (B.over) { kick(B, 60, '#c8b48c'); for (k = 0; k < 6; k++) shard(K.frame(B.x + (50 + k * 8) * u, B.gy, 0), 0, 2, (k - 2.5) * 0.2, 14 + (k * 7) % 14, k % 3 === 1 ? CR : LM, 0.24); }
  };

  // the inferno behemoth: horned like a siege engine. A bone frill with the fire standing up behind it, cracks of heat
  // through a hide like old iron
  BEAST.inferno = function (W, H, anim, i, n) {
    var B = stand(W, H, anim, i, n, { h: 46, x: 0.4, lunge: 22, back: 9, crouch: 5, rear: 0.05, dive: 0.05, bob: 1.6 }), T = B.T, u = U, k, F3 = [soft('#e2452a'), soft('#ff9330'), soft('#ffe27a')];
    var SK = fin('#6a3a44', K.SKIN), SD = fin('#472632', K.SKIN), BN = fin('#e2cda4', K.STONE), HN = fin('#f0dcb0', K.GLOSS), OB = fin('#332a3c', K.GLOSS), GL = glow('#ff7a2c'), DK = ramp('#5a0c18');
    var ft = '-8 -8, 4 -9, 11 -5, 13 0.4!, -8 0.4!', hl = { x: -36, y: 4, l: [20, 16, 10], w: [18, 10, 7], hind: true, ph: 0, base: -2, stride: 24, step: 6, M: SK, D: SD, foot: ft, hoof: 1, FM: SK, FD: SD }, fl = { x: 18, y: 12, l: [15, 14, 9], w: [15, 10, 7.4], ph: 0.75, base: 2, stride: 24, step: 6, M: SK, D: SD, foot: ft, hoof: 1, FM: SK, FD: SD, lift: [[-5, 7], [9, 0]] };
    function nails(l) { [1, 6, 11].forEach(function (c) { form(K.frame(l.ft[0], l.ft[1], 0), (c - 2.4) + ' -4!, ' + (c + 2) + ' -4!, ' + (c + 3) + ' 0.4!, ' + (c - 2.4) + ' 0.4!', OB, { own: true, bev: 1 }); }); }
    nails(leg(B, hl, true)); nails(leg(B, fl, true));
    var tl = curve(-48, 0, 2.7 + B.up * 0.4 - B.hit * 0.3, 9, 5, 0.1, function (q) { return wave(B, q * 0.7, 0.14); }); form(T, strip(tl, 22, 5), SK, { k: 0.8 }); var te = T(tl[5][0] * u, tl[5][1] * u); fire(K.frame(te[0], te[1], PI + 0.7 - B.go * 0.2), B, [[-3, -4, 0.2, 22, 12, 3], [3, -4, -0.2, 26, 11, -3]], F3, 1);
    // the fire along its spine
    var Q = sub(T, 0, 0, PI - T.a), fl2 = []; [[-38, 20, 20], [-24, 27, 26], [-9, 31, 32], [7, 32, 27]].forEach(function (q, j) { fl2.push([-q[0], q[1] - 6, 0.22 + B.go * 0.2 + B.hit * 0.4, q[2] * (1 + B.up * 0.4), 17, j % 2 ? 4 : -2]); }); fire(Q, B, fl2, F3, 1);
    form(T, '-54 8, -55 -8, -42 -24, -16 -34, 12 -34, 34 -24, 42 -4, 38 18, 16 29, -20 28, -44 22', SK, { k: 0.88 }); patch(T, '-60 16, -10 18, 44 8, 44 40, -60 40', { tone: 1 }); fold(T, '14 -26, 25 -6, 18 16', 3, 11); fold(T, '-26 -26, -38 -4, -28 18', -3, 12);
    [['-20 -28!, -16 -17!, -22 -8!, -14 2!, -12 1!, -19 -8!, -13 -17!, -16 -29!'], ['2 -31!, 4 -18!, -2 -8!, 6 6!, 8 5!, 1 -8!, 7 -18!, 5 -31!'], ['-44 -14!, -38 -6!, -42 4!, -40 5!, -35 -6!, -41 -16!']].forEach(function (d) { form(T, d[0], GL, { own: true, k: 0.2 }); });
    [[-32, -28, -0.5, 13], [-14, -34, -0.2, 16], [3, -35, 0.02, 15]].forEach(function (q) { shard(T, q[0], q[1] + 5, q[2], q[3], OB, 0.34); });
    nails(leg(B, hl, false));
    var N = sub(T, 38 * u, -6 * u, B.val(0.06, 0.4, 0.16) - B.hurt * 0.45 + B.late * 0.03), op = B.mouth; K.Z(1);
    var NQ = sub(N, -8 * u, -20 * u, PI - N.a); fire(NQ, B, [[12, -8, 0.6 + B.go * 0.2, 34, 16, 4], [4, 0, 0.3 + B.go * 0.2, 44, 18, -3], [-7, 0, 0.02 + B.go * 0.2, 38, 15, 3]], F3, { pow: 1 + B.up * 0.3 });
    // the shield: bone plates round the rim, a horn on each
    [[-27, 6, -1.9], [-31, -9, -1.55], [-28, -25, -1.1], [-18, -37, -0.6], [-3, -43, -0.1], [11, -38, 0.42]].forEach(function (q) { shard(N, q[0], q[1], q[2], 13, HN, 0.34); });
    form(N, '-4 16!, -22 14, -30 0, -30 -16, -20 -33, -4 -41, 12 -36, 18 -22, 12 -6', BN, { own: true, k: 0.6 }); form(N, '-4 10, -17 8, -22 -2, -21 -14, -12 -26, 0 -31, 9 -26, 11 -14, 4 -4', SD, { own: true, k: 0.5 }); [[-14, -14, -8, -4], [-4, -24, 0, -12]].forEach(function (q) { K.line(0, N(q[0] * u, q[1] * u), N(q[2] * u, q[3] * u), '#ff8a34'); K.line(0, N((q[0] + 1) * u, q[1] * u), N((q[2] + 1.4) * u, q[3] * u), '#ffc05a'); });
    form(N, strip([[8, -14], [22, -25], [40, -30], [58, -27]], 10, 1), fin('#b8a07c', K.GLOSS), { own: true });
    if (op) { form(N, '4 12, 34 14, 28 ' + (17 + op * 5) + ', 4 20', DK, { own: true, k: 0.2 }); form(N, '-6 14, 10 ' + (18 + op * 4) + ', 28 ' + (16 + op * 9) + '!, 24 ' + (23 + op * 8) + ', 8 ' + (26 + op * 4) + ', -8 22', SK, { own: true }); }
    form(N, '-10 -10, 2 -17, 16 -14, 28 -5, 37 6, 39 18!, 32 14, 24 17, 8 17, -8 14', SK, { own: true, k: 0.9 }); form(N, '26 -6, 34 0, 40 8, 39 19!, 33 13, 25 11', BN, { own: true, k: 0.6 }); fold(N, '-2 -10, 8 -9, 18 0', -1.8, 4); form(N, strip([[26, -5], [31, -14], [37, -20]], 9, 1), HN, { own: true });
    form(N, strip([[-1, -14], [14, -22], [34, -24], [54, -17]], 12, 1), HN, { own: true }); ridges(N, [[-1, -14], [14, -22], [34, -24], [54, -17]], 12, 1, 3, 1.6); patch(N, '42 -28, 58 -26, 58 -12, 42 -16', { M: GL }); eye(N, u, 9, -5, 4.4, 3, '#ffb63f', '#fff6cc'); K.Z(0); snort(B, N(40 * u, 9 * u));
    nails(leg(B, fl, false)); for (k = 0; k < 6; k++) { var f = (B.f + k / 6) % 1, p = T((-40 + (k * 23) % 78) * u, (-36 - f * 44) * u); K.lit(p[0], p[1], f < 0.5 ? '#ffe27a' : '#ff9330'); }
    kick(B, 50, '#a8705a'); if (B.over) { K.speed(0, B.x - 54 * u, B.y - 4 * u, 32 * u, 11 * u); fire(K.frame(B.x + 64 * u, B.gy, PI), B, [[-12, 0, -0.4, 20, 11, 3], [-3, 0, -0.1, 32, 14, 2], [8, 0, 0.2, 28, 12, -2]], F3, 1); }
  };

  // the magma lord: an ape of basalt on its knuckles, a volcano between its shoulders. It lifts both fists and the
  // ground opens
  BEAST.magma = function (W, H, anim, i, n) {
    var B = stand(W, H, anim, i, n, { h: 47, x: 0.42, lunge: 12, back: 6, crouch: -2, rear: -0.34, dive: 0.3, bob: 1.8 }), T = B.T, u = U, k, F3 = [soft('#e2452a'), soft('#ff9330'), soft('#ffe27a')];
    var BS = K.lined(C.rough('#574a56'), '#ff7a2c'), BD = K.lined(C.rough('#3c323f'), '#c8432e'), TP = C.rough('#6d6270'), LV = glow('#ff8a34'), HT = glow('#ffd06a'), OB = fin('#3a3048', K.GLOSS), DK = ramp('#5a0c18'), st = function (ph) { return B.walk ? K.step(B.f + ph, 0, 26 * u, 6 * u, 0) : [0, 0, 0]; };
    function hind(far) { var s = st(far ? 0.5 : 0), r = T((far ? -22 : -30) * u, 12 * u), f = [B.x + (far ? -24 : -34) * u + s[0] - B.hit * 3 * u, B.gy + s[1]], e = K.ik(r, [f[0], f[1] - 6 * u], 17 * u, 16 * u, -1), M = far ? BD : BS, F = bone(r, e, 17); rock(F, '-9 -4!, 8 -5!, 9 8!, 6 18!, -6 18!, -10 7!', M, { bev: 2 }); F = bone(e, [f[0], f[1] - 6 * u], 16); rock(F, '-7 -2!, 7 -2!, 6 12!, 7 18!, -7 18!, -6 8!', M, { bev: 1.8 }); F = K.frame(f[0], f[1], 0); rock(F, '-8 -8!, 4 -9!, 13 -5!, 15 0.4!, -9 0.4!', M, { bev: 1.6 }); }
    function fore(far) { // an arm like a fallen column; the fist is bigger than the head
      var s = st(far ? 0.25 : 0.75), r = T((far ? 18 : 10) * u, (far ? -20 : -17) * u), g = B.key([far ? 38 : 25, 10], [far ? 20 : -4, 112], [far ? 62 : 56, 12]), h = [B.x + g[0] * u + s[0], B.gy - g[1] * u + s[1]], e = K.ik(r, h, 27 * u, 25 * u, far ? 1 : -1), M = far ? BD : BS, F; if (!far) K.Z(1);
      F = bone(r, e, 27); rock(F, '-12 -8!, 0 -14!, 12 -7!, 12 8!, 8 28!, -7 28!, -12 10!', M, { bev: 2.4 }); F = bone(e, h, 25); form(F, '-7 -5, 7 -5, 6 2, -6 2', LV, { own: true }); rock(F, '-9 0!, 8 -1!, 13 10!, 12 24!, -11 25!, -13 12!', M, { bev: 2.4 }); [[-4, 4, 1, 12], [1, 12, -4, 21], [6, 8, 7, 18]].forEach(function (q, j) { K.line(0, F(q[0] * u, q[1] * u), F(q[2] * u, q[3] * u), j % 2 ? '#ffb04a' : '#ff7a2c'); }); F = K.frame(h[0], h[1], B.up > 0.4 ? -0.5 : 0); rock(F, '-13 -8!, 0 -13!, 12 -9!, 15 2!, 11 10.4!, -11 10.4!, -15 2!', far ? BD : BS, { bev: 2.4 }); [-7, 0, 7].forEach(function (c) { groove(F, c + ' 9, ' + (c * 0.9 + 1) + ' -1', 2.4, 1.8); }); if (!far) K.Z(0); return h; }
    hind(true); var h0 = fore(true); if (B.up > 0.4) fore(false);
    // the cone on its back, and what runs out of it
    var V = sub(T, -10 * u, -26 * u, -0.24); for (k = 0; k < 5; k++) { var f = (B.f + k / 5) % 1, p = V((sin(k * 2 + f * 4) * 6) * u, (-30 - f * 34) * u); K.puff(0, p[0], p[1], (3.4 + f * 7) * u, f < 0.35 ? '#5c5262' : '#7d7486', true); }
    fire(sub(V, 0, -22 * u, PI - V.a), B, [[-5, -6, 0.2, 19, 11, -2], [4, -6, -0.1, 25, 13, 2]], F3, { pow: 1 + B.up * 1.1 + B.hit * 0.8 }); rock(V, '-28 8!, -20 -10!, -12 -25!, -5 -22!, 2 -26!, 9 -23!, 13 -27!, 20 -10!, 28 6!, 4 12!', TP, { bev: 2.4 });
    form(V, '-9 -24, 0 -22, 10 -25, 12 -12, 17 0, 15 12, 9 6, 7 -8, 2 -15, -3 -4, -5 12, -10 16, -11 2, -8 -10', LV, { own: true, k: 0.5 }); form(V, '-5 -21, 5 -22, 6 -14, 0 -16, -5 -6, -6 -13', HT, { own: true, k: 0.4 });
    rock(T, '-40 14!, -44 -6!, -34 -24!, -14 -34!, 10 -36!, 28 -26!, 34 -8!, 26 10!, 8 18!, -20 24!', BS, { bev: 3 }); form(T, '-15 -34!, -9.6 -21!, -15.4 -9!, -10 7!, -12.4 -8.4!, -5 -20!, -9 -35!', LV, { own: true, k: 0.2 }); form(T, '5 -36!, 9 -21!, 5 -8!, 11 9!, 8 -7.6!, 13.4 -20!, 11 -36!', LV, { own: true, k: 0.2 }); [[-12, -33, -7.6, -21], [8, -35, 11, -21]].forEach(function (q) { K.line(0, T(q[0] * u, q[1] * u), T(q[2] * u, q[3] * u), '#ffe27a'); });
    hind(false);
    // the head hangs from the front of the hump, crowned
    var N = sub(T, 32 * u, -15 * u, B.val(0.16, -0.05, -0.16) - T.a * 0.4 - B.hurt * 0.4 + B.late * 0.02), op = Math.max(B.mouth, B.up * 0.7); K.Z(1);
    [[-10, -13, -0.7, 17], [-3, -16, -0.3, 23], [5, -16, 0.04, 27], [12, -13, 0.4, 19]].forEach(function (q) { shard(N, q[0], q[1] + 4, q[2], q[3], OB, 0.27); });
    form(N, '-6 6, 18 6, 17 ' + (12 + op * 7) + ', -4 ' + (14 + op * 4), HT, { own: true, k: 0.2 }); rock(N, '-12 8!, -4 ' + (10 + op * 5) + '!, 8 ' + (12 + op * 7) + '!, 20 ' + (9 + op * 8) + '!, 21 ' + (17 + op * 8) + '!, 8 ' + (24 + op * 7) + '!, -9 ' + (19 + op * 4) + '!', BS, { bev: 2 }); if (op) [[0, 10], [7, 11], [14, 10]].forEach(function (q) { form(N, (q[0] - 2) + ' ' + (q[1] + op * 6 + 1) + '!, ' + (q[0] + 2) + ' ' + (q[1] + op * 6 + 1) + '!, ' + q[0] + ' ' + (q[1] - 5 + op * 5) + '!', OB, { own: true }); });
    rock(N, '-13 -8!, -4 -15!, 10 -15!, 19 -8!, 23 2!, 18 9!, 6 8!, -8 9!, -15 2!', BS, { bev: 2.4 }); patch(N, '-3 -8!, 10 -4!, 24 -8!, 23 2!, 10 4!, -2 2!', { M: DK, mass: 0 }); form(N, '-6 -11!, 10 -7!, 25 -11!, 24 -6!, 10 -2!, -5 -6!', TP, { bev: 1.6, own: true }); if (!K.blink()) { form(N, '0 -4!, 8 -1!, 7 2!, 1 0!', HT, { k: 0.2 }); form(N, '13 -1!, 21 -4!, 20 0!, 14 2!', HT, { k: 0.2 }); } K.Z(0);
    var h1 = B.up > 0.4 ? null : fore(false);
    for (k = 0; k < 7; k++) { var f2 = (B.f + k / 7) % 1, p2 = V((-14 + (k * 11) % 30 + sin(B.t + k) * 3) * u, (-24 - f2 * 40) * u); K.lit(p2[0], p2[1], f2 < 0.5 ? '#ffe27a' : '#ff7a2c'); }
    if (B.over && h1) { K.dust(0, h1[0], B.gy - 1, 12, Math.max(1, u * 1.6), '#7a6a72'); for (k = 0; k < 7; k++) shard(K.frame(h1[0] + (k - 2) * 8 * u, B.gy, 0), 0, 2, (k - 3) * 0.2, 16 + (k * 9) % 20, k % 2 ? LV : TP, 0.24); K.slash(T(10 * u, -18 * u), K.dst(T(10 * u, -18 * u), h1) + 12 * u, -2, K.ang(T(10 * u, -18 * u), h1), 18 * u, ['#fffbe0', '#ffd06a', '#ff8a34', '#c8432e']); }
  };

  function wire(F, p, w, M) { form(F, strip(p, w, w), M, { own: true, k: 0.6 }); }
  function curl(F, x, y, r, M, dir) { form(F, (x - r) + ' ' + y + ', ' + (x - r * 0.7) + ' ' + (y - r * 0.7) + ', ' + x + ' ' + (y - r) + ', ' + (x + r * 0.7) + ' ' + (y - r * 0.7) + ', ' + (x + r) + ' ' + y + ', ' + (x + r * 0.7) + ' ' + (y + r * 0.7) + ', ' + x + ' ' + (y + r) + ', ' + (x - r * 0.7) + ' ' + (y + r * 0.7), M, { own: true, k: 0.8 }); var o = []; for (var k = 0; k < 7; k++) { var a = (dir || 1) * k * 0.95 + 0.6, l = r * (0.86 - k * 0.12); o.push((x + cos(a) * l).toFixed(1) + ' ' + (y + sin(a) * l).toFixed(1)); } groove(F, o.join(', '), 2, 1.5); } // a carved lock of mane
  // the guardian of the drowned ruins: a temple lion of green marble, curls for a mane, one paw on a stone ball; the
  // reef has been growing on it for a thousand years
  BEAST.ruin = function (W, H, anim, i, n) {
    var B = stand(W, H, anim, i, n, { h: 44, x: 0.43, lunge: 15, back: 7, crouch: 3, rear: -0.24, dive: 0.12, bob: 1.6 }), T = B.T, u = U, k;
    var MB = C.smooth('#a9c4b8'), MD = C.smooth('#7b9a96'), ML = C.smooth('#d4e2d4'), GD = fin('#d8a23c', K.METAL), CO = K.coat(ramp('#e8607a'), 4), CP = ramp('#f0a07c'), GL = '#7af0e0', DK = ramp('#1f3a44'), CL = fin('#efe8d0', K.GLOSS);
    var ft = '-9 -7, 0 -10, 8 -8, 13 -3, 13 0.4!, -9 0.4!', hl = { x: -36, y: 6, l: [18, 14, 9], w: [16, 9, 6], hind: true, ph: 0, base: -1, stride: 22, step: 6, M: MB, D: MD, foot: ft, claw: CL }, fl = { x: 20, y: 8, l: [16, 14, 9], w: [13, 9.4, 7], ph: 0.75, base: 4, stride: 22, step: 6, M: MB, D: MD, foot: ft, claw: CL, s: 1.1, lift: [[8, 38], [18, 0]] };
    leg(B, hl, true); leg(B, fl, true);
    // the tail: a stone flame of curls
    var V = sub(T, -46 * u, -12 * u, -0.5 + wave(B, 1, 0.08) + B.up * 0.2); form(V, '-8 6, -16 -6, -18 -22, -10 -38, -2 -48!, 4 -34, 12 -26!, 9 -12, 10 2', ML, { own: true, k: 0.8 }); curl(V, -7, -8, 7.4, ML, 1); curl(V, 2, -20, 6.4, ML, -1); curl(V, -7, -26, 6, ML, 1);
    form(T, '-50 10, -52 -8, -40 -22, -16 -26, 8 -28, 28 -30, 42 -20, 47 0, 40 20, 18 25, -14 19, -36 20', MB, { k: 0.88 }); fold(T, '12 -24, 26 -4, 18 16', 3, 11); fold(T, '-24 -20, -36 0, -26 16', -3, 12); patch(T, '-56 12, -10 12, 44 8, 44 36, -56 36', { tone: 1 }); groove(T, '-12 -24!, -8 -14!, -14 -4!, -9 6!', 2.4, 1.5); groove(T, '-8 -14!, -1 -10!', 2, 1.4); // a crack
    // coral and shells on its back
    [[-34, -20, -0.35, 1], [-20, -25, -0.05, 1.35], [-6, -26, 0.25, 0.9]].forEach(function (q, j) { var F = sub(T, q[0] * u, q[1] * u, PI + q[2]), s = q[3], M = j === 1 ? CO : CP; wire(F, [[0, -4], [0, 8 * s], [2 * s, 18 * s], [0, 27 * s]], 4.4, M); wire(F, [[0, 7 * s], [-6 * s, 13 * s], [-7 * s, 22 * s]], 3.4, M); wire(F, [[1, 12 * s], [7 * s, 17 * s], [9 * s, 25 * s]], 3.4, M); wire(F, [[-6 * s, 14 * s], [-11 * s, 18 * s]], 3, M); }); A.orb(T(8 * u, -28 * u)[0], T(8 * u, -28 * u)[1], 4.4, CP);
    curl(T, -36, 6, 7, MB, -1); leg(B, hl, false);
    if (!B.walk && !B.up && !B.hit && !B.hurt) { var bp = [B.x + 47 * u, B.gy - 10 * u]; A.orb(bp[0], bp[1], 10.4, ML); var bf = K.frame(bp[0], bp[1], 0); groove(bf, '-10 0, 0 3, 10 0', 1.8, 1.5); groove(bf, '-2 -10, 2 0, -2 10', 1.8, 1.5); }
    var N = sub(T, 42 * u, -26 * u, B.val(0.02, -0.26, 0.14) - B.hurt * 0.35 + B.late * 0.03), op = Math.max(B.mouth, 0.3); K.Z(1);
    form(N, '-18 28, -26 14, -24 -4, -14 -18, 2 -22, 14 -14, 12 6, 4 22, -6 32', ML, { own: true, k: 0.8 }); [[-19, 20, 6.4], [-22, 7, 7], [-20, -6, 7], [-12, -17, 7], [-9, 26, 6]].forEach(function (q, j) { curl(N, q[0], q[1], q[2], ML, j % 2 ? 1 : -1); });
    form(N, '-14 24!, 4 30!, 20 24!, 22 29!, 5 36!, -16 30!', GD, { own: true, bev: 1.6 }); A.orb(N(7 * u, 38 * u)[0], N(7 * u, 38 * u)[1], 5, GD); groove(K.frame(N(7 * u, 38 * u)[0], N(7 * u, 38 * u)[1], 0), '-4 1, 4 1', 1.6, 1.3); // collar and bell
    form(N, '0 6, 30 6, 30 ' + (13 + op * 9) + ', 0 ' + (17 + op * 7), DK, { own: true, k: 0.2 }); form(N, '6 ' + (15 + op * 5) + ', 16 ' + (11 + op * 6) + ', 26 ' + (13 + op * 7) + ', 24 ' + (19 + op * 7) + ', 8 ' + (20 + op * 6), CO, { own: true });
    form(N, '-12 8, 4 ' + (15 + op * 7) + ', 20 ' + (13 + op * 10) + ', 31 ' + (11 + op * 10) + ', 32 ' + (20 + op * 10) + ', 14 ' + (26 + op * 8) + ', -8 20', MB, { own: true, k: 0.85 }); [[8, 15 + op * 8, 6], [27, 13 + op * 10, 8]].forEach(function (q) { form(N, (q[0] - 2.4) + ' ' + q[1] + '!, ' + (q[0] + 2.4) + ' ' + q[1] + '!, ' + (q[0] + 0.6) + ' ' + (q[1] - q[2]) + '!', CL, { own: true }); });
    form(N, '-14 -4, -8 -14, 6 -17, 16 -11, 26 -8, 34 0, 34 8, 26 11, 8 11, -10 12', MB, { own: true, k: 0.9 }); [[13, 9, 7], [32, 7, 9]].forEach(function (q) { form(N, (q[0] - 2.6) + ' ' + q[1] + '!, ' + (q[0] + 2.4) + ' ' + q[1] + '!, ' + (q[0] - 0.6) + ' ' + (q[1] + q[2]) + '!', CL, { own: true }); }); form(N, '25 -9, 31 -10, 37 -4, 34 1, 27 -1', MD, { own: true, k: 0.8 }); [[-2, -10, 4.6], [6, -13, 4.6], [14, -10, 4]].forEach(function (q, j) { curl(N, q[0], q[1], q[2], ML, 1); }); fold(N, '14 2, 24 0, 32 5', 2, 4); form(N, '4 -4, 12 -6, 18 -2, 14 2, 6 2', DK, { own: true, k: 0.3 }); eye(N, u, 11.6, -2.2, 5, 3.4, GL, '#ffffff'); form(N, '-12 -10, -19 -19, -10 -21, -3 -14', MD, { own: true, k: 0.5 }); K.Z(0);
    curl(T, 24, 2, 7.4, MB, 1); leg(B, fl, false); for (k = 0; k < 4; k++) { var f = (B.f + k / 4) % 1, p = T((-44 + k * 26) * u, (-24 - f * 50) * u); K.lit(p[0], p[1], '#c8f6ee'); }
    if (B.over) { kick(B, 60, '#a9c4b8'); K.slash(T(18 * u, -10 * u), 58 * u, -1.7, 0.7, 15 * u, ['#ffffff', '#d8f6ee', '#7ad8c8', '#3f8f94']); }
  };

  // the altar's sphinx: sandstone lion, gold mask split from brow to lip, the striped cloth of a dead king, and stone
  // wings that still open
  BEAST.sphinx = function (W, H, anim, i, n) {
    var B = stand(W, H, anim, i, n, { h: 42, x: 0.44, lunge: 15, back: 7, crouch: 2, rear: -0.3, dive: 0.12, bob: 1.4 }), T = B.T, u = U, k;
    var SS = C.smooth('#c9a066'), SD = C.smooth('#94704e'), GD = fin('#e2ae42', K.METAL), LP = fin('#2f5aa8', K.SKIN), BK = fin('#33283a', K.GLOSS), WG = C.smooth('#dcb878'), DK = ramp('#2a1626'), GR = '#7dffb0', CL = fin('#4a3a3a', K.GLOSS);
    var ft = '-7 -6, 2 -8, 11 -5, 15 -1, 15 0.4!, -7 0.4!', hl = { x: -34, y: 5, l: [18, 15, 10], w: [14, 7, 4.6], hind: true, ph: 0, base: -1, stride: 24, M: SS, D: SD, foot: ft, claw: CL }, fl = { x: 20, y: 7, l: [16, 15, 9], w: [11, 7.4, 5.4], ph: 0.75, base: 3, stride: 24, M: SS, D: SD, foot: ft, claw: CL, lift: [[8, 36], [20, 2]] };
    function wing(far) { // rows of cut feathers, folded up over the back like a pylon
      var a = B.val(-0.16, -0.62, 0.35) + (far ? 0.2 : 0) + wave(B, 1, 0.04) - B.hurt * 0.3, V = sub(T, (far ? 14 : 8) * u, -17 * u, a), M = far ? SD : WG, op = 1 + B.up * 0.12, j; if (!far) K.Z(1);
      for (j = 6; j >= 0; j--) form(sub(V, (-4 - j * 4.6) * u, (-6 + j * 1.2) * u, PI - 0.24 - j * 0.115 * op), '-4 -2!, 4 -2!, 4.4 ' + (46 - j * 5) * 0.7 + ', 1 ' + (48 - j * 5) + '!, -4 ' + (46 - j * 5) * 0.8, j % 2 ? M : far ? SD : SS, { own: true, k: 0.5 });
      for (j = 4; j >= 0; j--) form(sub(V, (-1 - j * 5) * u, (-3 + j * 1.4) * u, PI - 0.2 - j * 0.12 * op), '-4 -2!, 4 -2!, 4 ' + (24 - j * 2.4) * 0.7 + ', 0 ' + (26 - j * 2.4) + '!, -4 ' + (24 - j * 2.4) * 0.7, far ? SD : LP, { own: true, k: 0.5 });
      form(V, '10 6, 6 -8, 8 -30, 2 -44, -4 -40, -3 -22, -12 -8, -20 2, -8 8', far ? SD : WG, { own: true, k: 0.8 }); if (!far) { form(V, '7 -26!, -3 -24!, -3.4 -20!, 7 -21!', GD, { own: true, bev: 1 }); K.Z(0); } }
    wing(true); leg(B, hl, true); leg(B, fl, true);
    var tl = curve(-50, -6, 2.9 + B.up * 0.5, 9, 7, 0.34, function (q) { return wave(B, q * 0.6, 0.12); }); form(T, strip(tl, 6, 3.4), SS, { own: true }); shard(T, tl[7][0], tl[7][1], Math.atan2(tl[7][0] - tl[6][0], -(tl[7][1] - tl[6][1])), 13, GD, 0.34);
    form(T, '-50 8, -52 -8, -40 -20, -14 -22, 10 -26, 30 -28, 42 -16, 44 2, 36 18, 16 21, -14 14, -36 17', SS, { k: 0.9 }); fold(T, '12 -20, 25 -2, 17 14', 2.8, 11); fold(T, '-22 -18, -34 0, -24 14', -2.8, 12); [[-10, -8], [-3, -10], [4, -12]].forEach(function (q) { groove(T, q[0] + ' 13, ' + (q[0] - 3) + ' 2, ' + (q[0] + 1) + ' ' + q[1], 1.3, 2.4); }); form(T, '-19 -22!, -12 -22!, -10 13!, -17 15!', GD, { own: true, k: 0.4 }); form(T, '-16.4 -22!, -14 -22!, -12.4 14!, -14.6 14!', LP, { own: true, k: 0.3 });
    leg(B, hl, false); wing(false);
    var N = sub(T, 36 * u, -24 * u, B.val(0.02, -0.18, 0.14) - T.a * 0.5 - B.hurt * 0.35 + B.late * 0.02); K.Z(1);
    // the cloth: stripes that follow its fall
    form(N, '-16 30!, -23 14, -22 -6, -12 -22, 2 -28, 14 -24, 18 -12, 16 0, 12 14, 15 30!, 6 33!, -4 24', LP, { own: true, k: 0.8 }); for (k = 0; k < 6; k++) { var y = -16 + k * 8.4; form(N, '-24 ' + (y + 7) + '!, -13 ' + (y - 1) + '!, 2 ' + (y - 4) + '!, 2 ' + (y - 0.4) + '!, -12 ' + (y + 3) + '!, -24 ' + (y + 11) + '!', GD, { own: true, k: 0.3 }); }
    form(N, '2 -20, 12 -21, 19 -13, 20 -3, 24 1!, 20 5, 20 12, 13 20, 5 19, 0 8, 0 -8', GD, { own: true, k: 0.9 }); form(N, '-1 -25!, 18 -23!, 20 -16!, -1 -17!', GD, { own: true, bev: 1.4 }); form(N, strip([[16, -20], [23, -27], [22, -35], [27, -40]], 4.4, 3), GD, { own: true }); K.px(0, N(27 * u, -40 * u)[0], N(27 * u, -40 * u)[1], GR); // the cobra on its brow
    form(N, '8 -8!, 18 -9!, 17 -4!, 9 -3!', DK, { own: true, k: 0.2 }); eye(N, u, 14, -6, 4.4, 2.6, GR, '#ffffff'); groove(N, '4 -11, 12 -12, 18 -11', 2, 1.6); groove(N, '12 12, 19 11', 2, 1.6); K.line(0, N(8 * u, -4 * u), N(-1 * u, -1 * u), '#2a1626'); [[12, -20, 9, -12], [9, -12, 12, -9], [12, -2, 9, 6], [9, 6, 12, 14]].forEach(function (q) { K.line(0, N(q[0] * u, q[1] * u), N(q[2] * u, q[3] * u), B.up || B.hit ? '#7dffb0' : '#5a3a26'); });
    form(N, '10 19!, 16 18!, 18 32!, 14 36!, 10 31!', LP, { own: true, bev: 1.2 }); groove(N, '11 24, 17 23', 1.6, 1.2); groove(N, '11 29, 17 28', 1.6, 1.2); K.Z(0); form(T, '26 -14, 42 -6, 44 4, 36 12, 24 2', GD, { own: true, k: 0.5 }); groove(T, '28 -10, 40 0, 36 9', 1.8, 1.6);
    leg(B, fl, false); if (B.up > 0.5 || B.hit) { var ep = N(17 * u, -6 * u); for (k = 0; k < 6; k++) K.lit(ep[0] + (3 + k * 3) * u, ep[1] + k * 0.8 * u, k < 3 ? '#dfffe8' : GR); }
    if (B.over) { kick(B, 62, '#c9a066'); for (k = 0; k < 3; k++) K.slash(T(18 * u, (-14 + k * 6) * u), (58 - k * 5) * u, -1.6, 0.75, 6 * u, ['#ffffff', '#f8e2a8', '#d8a23c', '#94704e']); }
  };

  // the dimension warper: a stag from the far side. White plates that no longer quite touch, held on a body of night
  // sky; between its antlers there is a hole, and something is always about to come through
  BEAST.warper = function (W, H, anim, i, n) {
    var B = stand(W, H, anim, i, n, { h: 58, x: 0.43, lunge: 16, back: 8, crouch: 0, rear: -0.24, dive: 0.12, bob: 1.6 }), T = B.T, u = U, k, j;
    var VD = K.finish(ramp('#3a2f78'), K.GLOSS), VB = K.finish(ramp('#282058'), K.GLOSS), PL = fin('#d8d2ee', K.GLOSS), PD = fin('#9a90c4', K.GLOSS), GD = fin('#d8a23c', K.METAL), CY = glow('#6ae8ff'), MG = glow('#ff5ad0'), DK = ramp('#120c30');
    function fl(a, m) { return sin(B.t + a) * (m || 1.2); } // the plates breathe apart
    function limb(q, far) { // night for the thigh, a gap, then porcelain, and a hoof that never lands
      var rx = q.x + (far ? 7 : 0), s = B.walk ? K.step(B.f + q.ph + (far ? 0.5 : 0), 0, 30 * u, 9 * u, 0) : [0, fl(q.ph * 6 + (far ? 2 : 0), 0.7) * u, 0], r = B.T(rx * u, q.y * u), L = q.lift || [[0, 0], [0, 0]], f = [B.x + (rx + q.base) * u + s[0] + (L[0][0] * B.up + L[1][0] * B.hit) * u, B.gy - 5 * u + s[1] - (L[0][1] * B.up + L[1][1] * B.hit) * u], hk = [f[0] + (q.hind ? -6 : 0) * u, f[1] - 22 * u], kn = K.ik(r, hk, 22 * u, 17 * u, q.hind ? -1 : 1), F, M = far ? VB : VD, P = far ? PD : PL;
      F = bone(kn, hk, 17); form(F, '-3.4 -3, 3.4 -3, 2.4 10, 2 18, -2 18, -2.6 10', M, { own: true }); F = bone(r, kn, 22); form(F, '-9 -6, 8 -7, 9 4, 5 14, 4 23, -4 23, -7 12, -11 2', M, { up: 1, k: 0.9 }); rock(sub(F, 0, 14 * u, 0), '-5 -6!, 4 -8!, 7 2!, 3 11!, -4 10!, -7 1!', P, { bev: 1.6 });
      F = bone(hk, f, 22); form(F, '-1.4 -3, 1.4 -3, 1 24, -1 24', far ? MG : CY, { own: true, k: 0.2 }); rock(F, '-5 -2!, 4 -3!, 5 6!, 2.6 15!, -2.6 15!, -4 6!', P, { bev: 1.4 }); if (!far) form(F, '-4.6 4!, 5 3!, 5 6!, -4.4 7!', GD, { own: true, bev: 1 }); F = K.frame(f[0], f[1], (s[2] || 0) * 0.6); rock(F, '-4 -3!, 3 -4!, 9 4!, -4 4!', far ? PD : GD, { bev: 1.2 }); }
    var hq = { x: -33, y: 0, base: -4, hind: true, ph: 0 }, fq = { x: 22, y: 0, base: 1, ph: 0.75, lift: [[12, 26], [16, 4]] };
    // tail: cubes, each a beat behind the last
    for (k = 6; k >= 0; k--) { var c = T((-52 - k * 8.6 - k * k * 0.3) * u, (-6 + k * 3.6 - k * k * 0.9 + sin(B.t * (B.go ? 2 : 1) - k * 0.7) * (1.6 + k * 0.9)) * u), F2 = K.frame(c[0], c[1], 0.4 + k * 0.5 + sin(B.t - k * 0.6) * 0.2), sz = 6.6 - k * 0.62; rock(F2, -sz + ' ' + -sz + '!, ' + sz + ' ' + -sz + '!, ' + sz + ' ' + sz + '!, ' + -sz + ' ' + sz + '!', k % 2 ? PD : PL, { bev: 1.6 }); if (k % 2 === 0) form(F2, -sz * 0.4 + ' ' + -sz * 0.4 + '!, ' + sz * 0.4 + ' ' + -sz * 0.4 + '!, ' + sz * 0.4 + ' ' + sz * 0.4 + '!, ' + -sz * 0.4 + ' ' + sz * 0.4 + '!', k % 4 ? MG : CY, { own: true }); }
    limb(hq, true); limb(fq, true);
    form(T, '-50 0, -48 -16, -34 -23, -12 -20, 10 -24, 30 -31, 42 -24, 45 -6, 37 12, 18 20, -6 10, -28 9, -44 14', VD, { k: 0.92 });
    for (k = 0; k < 26; k++) { var sx = -46 + (k * 37) % 88, sy = -18 + (k * 23) % 32, sp = T(sx * u, sy * u), tw = (k * 5 + B.i) % 9; if (tw) K.px(0, sp[0], sp[1], tw < 4 ? '#ffffff' : tw < 7 ? '#8fd0ff' : '#ff9ae0'); } // stars under the skin
    form(T, '-14 -14, -4 -4, 6 -10, 12 2, 6 4, 0 0, -8 6, -14 -4', MG, { own: true, k: 0.2 }); form(T, '-9 -10, -4 -1, 5 -6, 8 0, 4 1, 0 -3, -7 2, -10 -4', CY, { own: true, k: 0.2 }); // where it was torn
    limb(hq, false);
    // plates of the trunk
    [['-52 4!, -53 -12!, -40 -26!, -26 -26!, -30 -10!, -38 6!', PL, 0, -1.2], ['-24 -26!, -10 -24!, -12 -12!, -22 -9!', PD, 1.4, -1], ['2 -27!, 18 -33!, 34 -38!, 47 -28!, 44 -12!, 30 -6!, 14 -10!, 4 -16!', PL, 2.6, -1.4], ['20 -2!, 40 -8!, 44 2!, 34 17!, 18 23!, 12 12!', PL, 3.4, 0.8]].forEach(function (q) { rock(sub(T, fl(q[2], 0.8) * u, (fl(q[2] + 1, 0.7) + q[3]) * u, 0), q[0], q[1], { bev: 2.2 }); });
    form(T, '6 -20!, 30 -29!, 44 -21!, 43 -18!, 30 -25!, 8 -16!', GD, { own: true, k: 0.3 }); form(T, '-48 -8!, -37 -20!, -28 -20!, -29 -17!, -36 -17!, -46 -5!', GD, { own: true, k: 0.3 });
    // neck: vertebrae of porcelain on a rope of night
    var na = B.val(0.5, 0.16, 0.86) - B.hurt * 0.4 + B.late * 0.02 - T.a * 0.3, NK = sub(T, 35 * u, -22 * u, na); K.Z(1); form(NK, '-12 10, -10 -6, -6 -22, -5 -38, 5 -38, 7 -22, 12 -4, 12 12', VD, { k: 0.9 }); [[4, 11.4], [-7, 9.6], [-17, 8], [-27, 6.8]].forEach(function (q, z) { rock(sub(NK, fl(z * 0.8, 0.6) * u, 0, 0), -q[1] + ' ' + (q[0] + 3) + '!, ' + -q[1] * 0.8 + ' ' + (q[0] - 5) + '!, ' + q[1] * 0.5 + ' ' + (q[0] - 7) + '!, ' + q[1] + ' ' + (q[0] - 1) + '!, ' + q[1] * 0.4 + ' ' + (q[0] + 3) + '!', z % 2 ? PD : PL, { bev: 1.6 }); });
    var N = sub(NK, 0, -40 * u, B.val(0.16, 0.2, -0.36) - B.hurt * 0.2), op = B.mouth, rc = N(-4 * u, -33 * u), rr = 20 + B.up * 4 + B.hit * 3;
    // the hole between the antlers
    for (j = 0; j < 3; j++) { var RF = K.frame(rc[0], rc[1], B.t * (j % 2 ? -0.5 : 0.5) + j); form(RF, A.arc(0, 6.28, rr * [0.86, 0.7, 0.52][j], 0.1).split(', ').slice(0, 10).join(', '), [MG, CY, DK][j], { own: true, k: 0.2 }); }
    for (k = 0; k < 14; k++) { var qa = k * 0.9 + B.t * 1.0, ql = rr * 0.46 * ((k * 0.37 + B.f) % 1); K.lit(rc[0] + cos(qa) * ql * u, rc[1] + sin(qa) * ql * u, k % 3 ? '#8fd0ff' : '#ffffff'); }
    [-1, 1].forEach(function (sd) { // antlers: two broken arcs with tines, not joined to anything
      var M = sd < 0 ? PD : PL, R = K.frame(rc[0] + fl(sd, 0.8) * u, rc[1] + fl(sd + 1, 0.6) * u, 0), a0 = sd < 0 ? 1.95 : -1.25, a1 = sd < 0 ? 4.5 : 1.15; form(R, A.arc(a0, a1, rr + 5, rr + 0.6), M, { own: true, k: 0.7 }); for (k = 0; k < 5; k++) { var ta = a0 + 0.3 + k * (a1 - a0 - 0.5) / 4; shard(R, cos(ta) * (rr + 3), sin(ta) * (rr + 3), ta + 1.57 + sd * 0.35 * (sd < 0 ? 1 : -1), 11 + (k % 2) * 7, k === 2 ? GD : M, 0.2); } });
    if (op) rock(N, '2 8!, 20 14!, 18 ' + (18 + op * 5) + '!, 0 ' + (14 + op * 2) + '!', PD, { bev: 1.2 }); form(N, '-9 -8, 2 -12, 12 -4, 22 8, 21 14, 10 13, -4 10, -11 2', VB, { own: true, k: 0.8 });
    rock(N, '-10 -8!, 1 -14!, 11 -9!, 22 4!, 28 13!, 22 16!, 12 9!, 0 6!, -9 3!', PL, { bev: 2 }); form(N, '-7 -8!, 1 -12!, 9 -7!, 8 -4!, 0 -8!, -6 -5!', GD, { own: true, k: 0.3 }); form(N, '2 -4!, 12 -1!, 10 3!, 3 1!', DK, { own: true, k: 0.2 }); eye(N, u, 7.6, -0.6, 5, 2.6, '#ff5ad0', '#ffffff'); var th = N(3 * u, -9.6 * u); K.rc(0, th[0], th[1], Math.max(2, 3 * u), Math.max(2, 3 * u), '#6ae8ff'); K.line(0, N(14 * u, 3 * u), N(24 * u, 13 * u), '#9a90c4'); K.Z(0);
    limb(fq, false);
    for (k = 0; k < 7; k++) { var pa = B.t + k * 0.9, pp = T((cos(pa) * (52 + (k * 7) % 14)) * u, (-6 + sin(pa) * 22) * u), PF = K.frame(pp[0], pp[1], pa * 2); if (k % 2) shard(PF, 0, 0, 0, 7, k % 4 === 1 ? PL : CY, 0.4); else K.lit(pp[0], pp[1], '#ff9ae0'); }
    if (B.over || B.hit > 0.5) { var gx = B.x + 82 * u, gh = B.over ? 96 : 60; [[5, MG], [3, CY], [1.4, DK]].forEach(function (q) { form(K.frame(gx, B.gy - 4 * u, 0), '0 0!, ' + (q[0] * 1.6 + 2) + ' ' + -gh * 0.24 + '!, ' + q[0] * 0.8 + ' ' + -gh * 0.45 + '!, ' + (q[0] * 1.5 + 3) + ' ' + -gh * 0.7 + '!, 1 ' + -gh + '!, ' + (-q[0] * 1.2 + 2) + ' ' + -gh * 0.68 + '!, ' + -q[0] * 1.7 + ' ' + -gh * 0.42 + '!, ' + -q[0] * 0.8 + ' ' + -gh * 0.2 + '!', q[1], { own: true, k: 0.2 }); }); }
  };
});
