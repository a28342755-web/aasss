// Procedural monsters in the same pixel style as the character rig: shaded body parts on five-step ramps, animated per
// body type (quadruped gaits, wing beats, slithering, scuttling, tentacles, wobbling slimes, swaying plants, floating
// wraiths, heavy golem steps), species features read from the plan's monster names (tusks, horns, manes, stripes, spikes,
// shells, claws, extra heads, crystals, moss, lava cracks), glowing eyes and element accents, then the shared rim light,
// outline and palette. Frames are drawn at their on-screen size, so pixels stay crisp. Humanoid monsters (bandits,
// skeletons, knights, sirens ...) are drawn by the character rig with a monster look. Facing right; the caller mirrors.
var O = globalThis.O || (globalThis.O = {});

O.creature = (function () {
  var cache = {}, cachePx = 0, specs = {}, BLINK = false, EYEH = 0;
  function keep(key, c) { cachePx += c.width * c.height; if (cachePx > 1.2e7) { cache = {}; cachePx = c.width * c.height; } return (cache[key] = c); } // ~48 MB, frames re-bake on demand
  var NF = { idle: 10, walk: 12, atk: 9, hurt: 4 };
  function S() { return O.sprites; }
  function R() { return O.rig; }
  function ramp(c) { return R().ramp(c); }
  function tube(x, a, b, w0, w1, M) { R().tube(x, a, b, w0, w1, M); }
  function rc(x, X, Y, w, h, col) { R().rc(x, X, Y, w, h, col); }
  function px(x, X, Y, col) { x.fillStyle = col; x.fillRect(Math.round(X), Math.round(Y), 1, 1); }
  function poly(x, pts, col) { x.fillStyle = col; x.beginPath(); x.moveTo(pts[0], pts[1]); for (var k = 2; k < pts.length; k += 2) x.lineTo(pts[k], pts[k + 1]); x.closePath(); x.fill(); }
  // ellipse lit from the upper front: highlight, light, base, shade, deep; optional lighter belly band
  function blob(x, cx, cy, rx, ry, M, belly, tex) {
    rx = Math.max(1, rx); ry = Math.max(1, ry);
    for (var yy = -Math.round(ry); yy <= Math.round(ry); yy++) {
      var w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (yy * yy) / (ry * ry))));
      for (var xx = -w; xx <= w; xx++) {
        var lx = xx / rx, ly = yy / ry, l = lx * 0.35 - ly * 0.8, col = l > 0.6 ? M.hi : l > 0.15 ? M.li : l > -0.35 ? M.b : l > -0.75 ? M.sd : M.dk;
        if (belly && ly > 0.4 && Math.abs(lx) < 0.8) col = belly;
        if (tex && ((Math.round(cx + xx) * 7 + Math.round(cy + yy) * 13) % tex === 0) && l < 0.5) col = M.sd; // fur / scale / grain texture
        x.fillStyle = col; x.fillRect(Math.round(cx + xx), Math.round(cy + yy), 1, 1);
      }
    }
  }
  // eyes: closed on blink / hurt frames; large monsters get an iris, pupil and catch light
  function eye(x, X, Y, col, big) {
    if (BLINK) { rc(x, X - 1, Y + 1, big ? 3 : 2, 1, '#141a26'); return; }
    if (big && EYEH > 46) { rc(x, X - 1, Y - 1, 4, 3, col); rc(x, X + 1, Y, 1, 2, '#06070d'); px(x, X - 1, Y - 1, '#fff0a8'); return; }
    rc(x, X, Y, big ? 2 : 1, big ? 2 : 1, col); px(x, X + (big ? 1 : 0), Y, '#fff0a8');
  }
  // rim light in the creature's element colour on edges facing the sky, a little occlusion on edges facing the ground
  var RIM = { fire: '#ffb24a', ice: '#bff8ff', dark: '#b067d4', holy: '#fff0a8', water: '#7ab8ff', wind: '#f4f7fa', earth: '#d8ae88', crystal: '#ff6fc8', poison: '#bfe08e', none: '#d6dee7' };
  function rimTint(c, col) {
    var g = c.getContext('2d'), w = c.width, h = c.height, d = g.getImageData(0, 0, w, h), s = d.data, o = new Uint8ClampedArray(s), C = S().rgb(col);
    function a(xx, yy) { return xx < 0 || yy < 0 || xx >= w || yy >= h ? 0 : s[(yy * w + xx) * 4 + 3]; }
    for (var y = 0; y < h; y++) for (var xx = 0; xx < w; xx++) {
      var i = (y * w + xx) * 4; if (!s[i + 3]) continue;
      if (!a(xx, y - 1) || !a(xx + 1, y - 1)) { o[i] = s[i] + (C[0] - s[i]) * 0.45; o[i + 1] = s[i + 1] + (C[1] - s[i + 1]) * 0.45; o[i + 2] = s[i + 2] + (C[2] - s[i + 2]) * 0.45; }
      else if (!a(xx, y + 1)) { o[i] = s[i] * 0.72; o[i + 1] = s[i + 1] * 0.72; o[i + 2] = s[i + 2] * 0.8; }
    }
    d.data.set(o); g.putImageData(d, 0, 0);
    return c;
  }

  // ---------------- species features from the plan's names ----------------
  var RULES = [
    [/보어/, 'beast', { col: '#624034', tusk: 1, bristle: 1, hoof: 1, bh: 0.5, bl: 1.35, snout: 0.75, ear: 'flop' }],
    [/울프|늑대|하운드/, 'beast', { col: '#56657e', ear: 'point', tail: 'bush', snout: 1, mane: 1, ll: 0.42 }],
    [/혼드 불|불$/, 'beast', { col: '#4a302a', horn: 'bull', hoof: 1, bh: 0.5, bl: 1.4, snout: 0.7, ear: 'flop' }],
    [/판테르/, 'beast', { col: '#141a26', cat: 1, tail: 'long', ear: 'point', bl: 1.45 }],
    [/타이거/, 'beast', { col: '#c2662f', cat: 1, tail: 'long', ear: 'point', stripe: 1, bl: 1.45 }],
    [/레오파드/, 'beast', { col: '#b0bccb', cat: 1, tail: 'long', ear: 'point', spot: 1, bl: 1.45 }],
    [/고트/, 'beast', { col: '#b98a68', horn: 'curl', hoof: 1, beard: 1, ear: 'flop' }],
    [/랫|(?<!박)쥐/, 'beast', { col: '#56657e', ear: 'round', tail: 'thin', snout: 1, bl: 1.2, ll: 0.3 }],
    [/몰러/, 'beast', { col: '#352322', ear: 'none', tail: 'thin', snout: 1.1, claw: 1, ll: 0.26, bh: 0.5 }],
    [/호크|레이븐/, 'bird', {}],
    [/살라만다|(?<!블)리자드/, 'beast', { col: '#c4323a', low: 1, tail: 'long', ear: 'none', scale: 1, ll: 0.26, bl: 1.5 }],
    [/수호수|수호 짐승/, 'beast', { col: '#8d9bb0', mane: 1, ear: 'round', tail: 'bush', rune: 1, stone: 1 }],
    [/스카이 늑대|하수인/, 'beast', { col: '#b0bccb', ear: 'point', tail: 'bush', mane: 1 }],
    [/페가수스/, 'beast', { col: '#d6dee7', hoof: 1, wings: 'feather', horse: 1, mane: 1, snout: 1.3, ear: 'point', ll: 0.52, bl: 1.35, tail: 'bush' }],
    [/그리폰/, 'beast', { col: '#9a6c52', wings: 'feather', beak: 1, ear: 'none', tail: 'tuft', ll: 0.4 }],
    [/트레저 미믹|미믹/, 'chest', {}],
    [/록 페이커/, 'golem', { boulder: 1 }],
    [/베히모스|마그마 로드|제단|디멘션 왜퍼/, 'beast', { heavy: 1, plate: 1, horn: 'bull', bl: 1.4, bh: 0.55, ll: 0.34 }],
    [/드래곤|드레이크|와이번|천상룡/, 'dragon', {}],
    [/히드라|다두사/, 'serpent', { heads: 3 }],
    [/웜/, 'serpent', { worm: 1 }],
    [/블러드 리치/, 'serpent', { leech: 1, col: '#8a1f2e' }],
    [/슬러지 리치/, 'serpent', { leech: 1, col: '#3f804c' }],
    [/파이톤/, 'serpent', { col: '#3f804c' }],
    [/라미아/, 'serpent', { col: '#7c41a8' }],
    [/뱀장어|뱀/, 'serpent', { col: '#2c6440' }],
    [/고스트 레비아탄/, 'serpent', { fin: 1, col: '#8d9bb0' }],
    [/레비아탄/, 'serpent', { fin: 1, col: '#18357a' }],
    [/크라켄|옥토퍼스|스퀴드/, 'kraken', {}],
    [/젤리피시/, 'slime', { jelly: 1 }],
    [/슬라임|슬러지/, 'slime', {}],
    [/크랩|쉘/, 'bug', { crab: 1 }],
    [/스콜피온/, 'bug', { scorpion: 1 }],
    [/거미|스파이더/, 'bug', { spider: 1 }],
    [/토드/, 'bug', { toad: 1 }],
    [/크롤러|모스터/, 'bug', { crawler: 1 }],
    [/샤크/, 'fish', { shark: 1 }],
    [/아귀/, 'fish', { angler: 1 }],
    [/피쉬|파이크|괴물/, 'fish', {}],
    [/텀블러/, 'golem', { boulder: 1 }],
    [/배트|박쥐/, 'bird', { bat: 1, col: '#352322' }],
    [/버터플라이|페어리|스프라이트/, 'bird', { butterfly: 1 }],
    [/엔트|트리거/, 'plant', { tree: 1 }],
    [/스포어/, 'plant', { shroom: 1 }],
    [/블룸|아네모네/, 'plant', { flower: 1 }],
    [/덩굴|해초/, 'plant', { vine: 1 }],
    [/부시/, 'plant', { bush: 1 }],
    [/아틀란티스의 심장|파괴신|아페이론/, 'core', {}],
    [/가고일/, 'golem', { gargoyle: 1 }],
    [/엘리멘탈|임프|토네이도|폭포 정령|아쿠아 스피릿|수정 정령/, 'ghost', { elemental: 1 }],
    [/트롤|예티|자이언트|키클롭스|미노타우로스|티폰/, 'brute', {}],
    [/골렘|오토마톤|자동인형|봇|수호자|가디언|가드|파수꾼 골렘/, 'golem', {}],
    [/망령|유령|영혼|팬텀|레이스|스펙터|환영|화신|미라지|타락한 구름|유충/, 'ghost', {}]
  ];
  // monsters drawn by the character rig, with their look
  var HUMAN = [
    [/고스트 파이럿/, { skin: '#6fe4dc', cloth: '#263042', hat: '#141a26', hatType: 'tricorne', spirit: 1, weapon: 'sword', glowEye: '#6fe4dc', torso: 'coat' }],
    [/고블린/, { skin: '#5c9e56', cloth: '#4a302a', hood: '#352322', weapon: 'dagger', small: 1 }],
    [/오크/, { skin: '#3f804c', cloth: '#352322', bare: 1, helm: '#56657e', helmType: 'horned', weapon: 'axe', big: 1 }],
    [/트로글다이트/, { skin: '#2c6440', cloth: '#1e4a32', bare: 1, weapon: 'spear', glowEye: '#bfe08e' }],
    [/고트맨/, { skin: '#9a6c52', cloth: '#4a302a', bare: 1, horns: '#d8ae88', fur: '#7d5442', weapon: 'axe' }],
    [/하피/, { skin: '#b98a68', cloth: '#7d5442', race: 'skyfolk', hs: 3, glowEye: '#ffd36b' }],
    [/세이렌(?!의 유충)|네레이드/, { skin: '#6fe4dc', cloth: '#17787e', race: 'merfolk', hs: 3, orb: '#bff8ff', weapon: 'staff' }],
    [/수호천사|실피드|아이올로스|이리스/, { skin: '#f2cfa8', cloth: '#f4f7fa', race: 'skyfolk', halo: 1, robe: 1, weapon: 'sword', spirit: 1 }],
    [/데스나이트/, { skin: '#d6dee7', cloth: '#141a26', torso: 'plate', metal: '#141a26', helm: '#141a26', helmType: 'horned', glowEye: '#ef5a45', cape: '#561424', weapon: 'sword' }],
    [/크리스탈 나이트/, { skin: '#b067d4', cloth: '#7c41a8', torso: 'plate', metal: '#b067d4', helm: '#b067d4', helmType: 'great', weapon: 'sword', shield: 1, shieldCol: '#7c41a8' }],
    [/유령 왕실 기사|로열 가드 언데드/, { skin: '#6fe4dc', cloth: '#425068', torso: 'plate', metal: '#8d9bb0', helm: '#8d9bb0', helmType: 'great', spirit: 1, weapon: 'sword', shield: 1 }],
    [/친위대|궁전|왕궁/, { skin: '#e0a982', cloth: '#f4f7fa', torso: 'plate', metal: '#d6dee7', helm: '#ffd36b', plume: '#c4323a', weapon: 'spear' }],
    [/파수꾼/, { skin: '#b77a5c', cloth: '#352322', torso: 'leather', mask: '#263042', weapon: 'spear' }],
    [/스켈레톤/, { skin: '#d6dee7', cloth: '#263042', bare: 1, glowEye: '#6fe4dc', weapon: 'sword', shield: 1, shieldCol: '#4a302a', bald: 1 }],
    [/좀비/, { skin: '#86bf68', cloth: '#425068', glowEye: '#ef5a45', bald: 1 }],
    [/미라 왕족/, { skin: '#d8ae88', cloth: '#d8ae88', wraps: 1, glowEye: '#ffd36b', crown: '#ffd36b', bald: 1 }],
    [/컬티스트|이단자|사제|빙결의 사제/, { skin: '#b0bccb', cloth: '#1e1030', hood: '#141a26', robe: 1, glowEye: '#b067d4', weapon: 'book' }],
    [/교관/, { skin: '#d6dee7', cloth: '#425068', torso: 'plate', metal: '#56657e', glowEye: '#ef5a45', weapon: 'sword', bald: 1 }],
    [/시민/, { skin: '#6fe4dc', cloth: '#425068', spirit: 1, hs: 1 }],
    [/스토커(?! 웜)/, { skin: '#b77a5c', cloth: '#141a26', hood: '#141a26', mask: '#141a26', glowEye: '#ef5a45', weapon: 'dagger' }],
    [/록 슬레이어/, { skin: '#9a6c52', cloth: '#7d5442', torso: 'plate', metal: '#9a6c52', helm: '#7d5442', weapon: 'goliath_hammer' }],
    [/스케어크로우/, { skin: '#d8ae88', cloth: '#7d5442', hat: '#b98a68', hatType: 'brim', glowEye: '#ff8a3d', wraps: 1, weapon: 'ceres_scythe' }],
    [/도둑|도적|소매치기|밀수꾼|도굴꾼|파괴범|용병/, { skin: '#e0a982', cloth: '#352322', hood: '#263042', mask: '#263042', weapon: 'dagger' }]
  ];
  var EYE = { fire: '#ffd36b', ice: '#bff8ff', poison: '#bfe08e', dark: '#ff6fc8', holy: '#fff0a8', water: '#7ab8ff', wind: '#f4f7fa', earth: '#ffb24a', crystal: '#ff6fc8', none: '#ef5a45' };
  function spec(cls) {
    if (specs[cls.name]) return specs[cls.name];
    var n = cls.name, el = cls.element, sp = { body: cls.body, el: el, col: cls.palette[0], acc: cls.palette[1], dark: cls.palette[2], eye: EYE[el] || '#ef5a45', seed: cls.seed >>> 0 };
    for (var h = 0; h < HUMAN.length; h++) if (HUMAN[h][0].test(n)) { sp.body = 'rig'; sp.look = HUMAN[h][1]; break; }
    if (sp.body !== 'rig') for (var i = 0; i < RULES.length; i++) if (RULES[i][0].test(n)) { sp.body = RULES[i][1]; for (var k in RULES[i][2]) sp[k] = RULES[i][2][k]; break; }
    if (sp.body === 'humanoid' || sp.body === 'undead') { sp.body = 'rig'; sp.look = { skin: cls.palette[1], cloth: cls.palette[2], hood: cls.palette[2], weapon: 'dagger', glowEye: sp.eye }; }
    if (sp.body === 'titan') sp.body = 'brute';
    if (el === 'none' && sp.body === 'ghost') { sp.col = '#8d9bb0'; sp.eye = '#6fe4dc'; }
    if (el === 'none' && sp.body === 'slime') sp.col = /스톤|록/.test(n) ? '#6f7e96' : /플랜트/.test(n) ? '#3f804c' : /타임/.test(n) ? '#3f80e0' : '#5c9e56';
    if (el !== 'none' && !RULES.some(function (r) { return r[0].test(n) && r[2].col; })) sp.col = cls.palette[0];
    if (/아이스|프로스트|스노우|블리자드|빙결|글레이셜/.test(n)) sp.frost = 1;
    if (/라바|마그마|파이어|볼케이노|인페르노|썬 파이어|스미스|포지/.test(n)) sp.lava = 1;
    if (/크리스탈|수정|프리즘|레인보우|결정|루미너스/.test(n)) sp.crystal = 1;
    if (/모스|이끼|덩굴|레이크/.test(n)) sp.moss = 1;
    if (/골렘|가고일/.test(n) && el === 'none') sp.col = /오닉스|블랙/.test(n) ? '#263042' : /라이트|로열|선가드/.test(n) ? '#d6dee7' : '#6f7e96';
    if (/오토마톤|자동인형|봇/.test(n)) { sp.metal = 1; sp.col = /브라스|고대/.test(n) ? '#c2662f' : '#8d9bb0'; }
    return (specs[cls.name] = sp);
  }

  // ---------------- body drawers: (x, P, W, H, anim, i, n) at the final pixel size ----------------
  // wind-up / recoil (-), strike (+); the first strike frame overshoots (a > 1): pounce peak, hop apex, slam impact
  function atkK(anim, i) { return anim === 'atk' ? [-0.3, -0.6, -0.85, -1, 1.2, 1, 0.7, 0.4, 0.1][i] : anim === 'hurt' ? [-1.3, -1, -0.6, -0.25][i] : 0; }
  function dust(x, X, Y, n, u, col) { for (var d = 0; d < n; d++) rc(x, X + (d - n / 2) * 2.5 * u, Y - ((d * 7) % 5) * u, 2 * u, 2 * u, d % 2 ? col : '#cfc6b4'); } // impact debris
  var DRAW = {
    beast: function (x, P, W, H, anim, i, n) {
      var u = H / 24, gy = H + 1, t = i / n * 6.283, s = Math.sin(t), c = Math.cos(t), walk = anim === 'walk', a = atkK(anim, i);
      var BL = H * (P.bl || 1.3) * 0.8, BH = H * (P.bh || 0.42) * 1.12 * (P.low ? 0.75 : 1), LL = H * (P.ll || 0.38) * 0.9, M = ramp(P.col), MB = ramp(S().shade(P.col, -0.3));
      var bob = walk ? Math.abs(c) * u * 0.8 : anim === 'idle' && s > 0.3 ? 0.5 : 0, bx = W / 2 - BL * 0.08 + a * 3 * u, by = gy - LL - BH * 0.5 + (a < 0 ? -a * 2 * u : -a * BH * (a > 1 ? 0.6 : 0.2)) - bob;
      function leg(hx, ph, far) {
        var front = hx > bx, reach = front && a > 0 ? Math.min(1, a) : 0, sw = walk ? Math.sin(ph) * 0.55 : a > 0 && !front ? -0.8 * a : a * (far ? -0.25 : 0.35), lift = walk ? Math.max(0, Math.cos(ph)) * LL * 0.28 : 0, MM = far ? MB : M;
        var hip = [hx, by + BH * 0.25], knee = [hx + Math.sin(sw) * LL * 0.45 + reach * LL * 0.2, hip[1] + LL * 0.5 - lift * 0.4 - reach * LL * 0.35];
        var foot = [knee[0] + Math.sin(sw * 0.7) * LL * 0.25 + reach * LL * 0.35, Math.min(gy - lift, knee[1] + LL * (0.55 - reach * 0.35))]; // airborne feet hang, never stretch
        tube(x, hip, knee, LL * 0.5, LL * 0.36, MM); tube(x, knee, foot, LL * 0.36, LL * 0.26, MM);
        rc(x, foot[0] - LL * 0.16, foot[1] - 1, Math.max(3, LL * 0.38), 2, P.hoof ? '#141a26' : MM.dk);
        if (P.claw && !far) { px(x, foot[0] + LL * 0.18, foot[1], '#d6dee7'); px(x, foot[0] + LL * 0.1, foot[1], '#d6dee7'); }
      }
      var fx = bx + BL * 0.3, hx = bx - BL * 0.3;
      if (P.wings) wing(x, [bx - BL * 0.05, by - BH * 0.3], H * 0.9, s, true, P);
      leg(fx - 2 * u, t + Math.PI, true); leg(hx - 2 * u, t, true);
      // tail
      var tb = [bx - BL * 0.48, by - BH * 0.1], ta = 0.5 + s * 0.25, tl = H * (P.tail === 'long' ? 0.75 : P.tail === 'thin' ? 0.6 : 0.45);
      var t1 = [tb[0] - Math.cos(ta) * tl * 0.5, tb[1] - Math.sin(ta) * tl * 0.4], t2 = [t1[0] - tl * 0.45, t1[1] + (P.tail === 'long' ? -tl * 0.25 : tl * 0.1) + s * u];
      if (P.tail !== 'none') { tube(x, tb, t1, P.tail === 'bush' ? H * 0.16 : H * 0.07, P.tail === 'bush' ? H * 0.14 : H * 0.05, M); tube(x, t1, t2, P.tail === 'bush' ? H * 0.14 : H * 0.05, P.tail === 'bush' ? H * 0.06 : 1.5, M); }
      if (P.tail === 'tuft' || P.lava) rc(x, t2[0] - 2, t2[1] - 2, 3, 3, P.lava ? '#ffb24a' : M.dk);
      // body
      var bel = P.cat || P.low ? null : S().shade(P.col, 0.28), tx = P.scale ? 5 : P.mane || P.bristle ? 9 : 0;
      blob(x, bx - BL * 0.22, by + BH * 0.02, BL * 0.3, BH * 0.48, M, bel, tx); // haunch
      blob(x, bx, by, BL * 0.5, BH * 0.46, M, bel, tx);
      blob(x, bx + BL * 0.24, by - BH * 0.04, BL * 0.3, BH * 0.54, M, bel, tx); // chest
      if (!P.scale && !P.plate && H > 16) for (var fs = 0; fs < 12; fs++) { var fxs = bx - BL * 0.45 + fs * BL * 0.08, top = by - BH * (0.42 - Math.abs(fs - 6) * 0.004); rc(x, fxs, top + (fs % 2), 1, 2, M.li); rc(x, fxs + 1, by + BH * 0.4 - (fs % 3), 1, 2, M.dk); }
      if (P.stripe) for (var k = -3; k <= 3; k++) for (var yy = -BH * 0.4; yy < BH * 0.25; yy++) px(x, bx + k * BL * 0.12 + yy * 0.4, by + yy, '#141a26');
      if (P.spot) for (var q = 0; q < 12; q++) px(x, bx - BL * 0.4 + ((q * 37) % 100) / 100 * BL * 0.8, by - BH * 0.3 + ((q * 53) % 100) / 100 * BH * 0.5, '#263042');
      if (P.bristle || P.mane) for (var b = 0; b < 10; b++) { var xb = bx - BL * 0.35 + b * BL * 0.075; rc(x, xb, by - BH * 0.5 - (P.bristle ? 2 + (b % 2) * 2 : 1 + (b % 3)) * u * 0.6, 1, (P.bristle ? 3 : 2) * u * 0.7 + 1, b % 2 ? M.dk : M.sd); }
      if (P.plate) for (var pl = 0; pl < 5; pl++) { var xp = bx - BL * 0.3 + pl * BL * 0.15; poly(x, [xp - 3 * u, by - BH * 0.42, xp + 3 * u, by - BH * 0.42, xp, by - BH * 0.42 - 4 * u], pl % 2 ? M.li : M.hi); }
      if (P.frost) for (var fr = 0; fr < 5; fr++) { var xf = bx - BL * 0.3 + fr * BL * 0.14; poly(x, [xf - 1.5 * u, by - BH * 0.45, xf + 1.5 * u, by - BH * 0.45, xf, by - BH * 0.45 - (3 + fr % 2 * 2) * u], '#bff8ff'); }
      if (P.lava) for (var lv = 0; lv < 6; lv++) px(x, bx - BL * 0.3 + lv * BL * 0.12, by + ((lv * 3) % 5 - 2) * u, i % 2 ? '#ffb24a' : '#ff8a3d');
      if (P.rune) { rc(x, bx - 2 * u, by - 1, 4 * u, 1, '#6fe4dc'); rc(x, bx, by - 3 * u, 1, 5 * u, '#6fe4dc'); }
      leg(fx, t, false); leg(hx, t + Math.PI, false);
      if (a > 1) dust(x, hx - BL * 0.2, gy - 1, 5, u, M.sd); // kicked up at take-off
      // neck + head
      var hh = H * 0.19 * (P.heavy ? 1.15 : 1), hx2 = bx + BL * 0.5 + hh * 0.4 + a * 2 * u, hy2 = by - BH * 0.35 + (a > 0 ? 2 * u : a < 0 ? -u : 0) + (walk ? s * 0.6 : 0) - (P.horse ? H * 0.28 : 0);
      if (P.wings) wing(x, [bx - BL * 0.02, by - BH * 0.35], H * 0.95, Math.sin(t + 0.5), false, P);
      tube(x, [bx + BL * 0.35, by - BH * 0.1], [hx2 - hh * 0.4, hy2], BH * 0.55, hh * 1.1, M);
      if (P.mane) for (var mn = 0; mn < 6; mn++) rc(x, bx + BL * 0.3 + mn * hh * 0.25, hy2 - hh * 0.9 + mn * 0.5, 2, hh * 0.9, mn % 2 ? M.sd : M.dk);
      blob(x, hx2, hy2, hh * 1.05, hh * 0.9, M);
      var sn = hh * (P.snout || 0.9), open = a > 0.5;
      if (P.beak) poly(x, [hx2 + hh * 0.6, hy2 - hh * 0.4, hx2 + hh * 0.6 + sn * 1.2, hy2 + hh * 0.1, hx2 + hh * 0.6, hy2 + hh * 0.4], '#ffb24a');
      else {
        blob(x, hx2 + hh * 0.55 + sn * 0.45, hy2 + hh * 0.25, hh * 0.45 + sn * 0.4, hh * 0.52, M); // muzzle
        rc(x, hx2 + hh * 0.45 + sn, hy2 + hh * 0.05, 2, 2, '#141a26'); // nose
        if (open) { rc(x, hx2 + hh * 0.4, hy2 + hh * 0.6, sn + 1, hh * 0.45, '#2e0b14'); for (var tt = 0; tt < 3; tt++) px(x, hx2 + hh * 0.5 + tt * sn * 0.3, hy2 + hh * 0.6, '#f4f7fa'); }
        else if (a < -0.5) { rc(x, hx2 + hh * 0.35, hy2 + hh * 0.55, sn * 0.9, 2, '#2e0b14'); rc(x, hx2 + hh * 0.4, hy2 + hh * 0.55, sn * 0.8, 1, '#f4f7fa'); } // snarl
        else rc(x, hx2 + hh * 0.35, hy2 + hh * 0.6, sn * 0.9, 1, M.dk);
      }
      if (P.tusk) { tube(x, [hx2 + hh * 0.4 + sn * 0.7, hy2 + hh * 0.55], [hx2 + hh * 0.35 + sn * 0.9, hy2 - hh * 0.15], 2, 1, ramp('#f4f7fa')); }
      if (P.beard) rc(x, hx2 + hh * 0.3, hy2 + hh * 0.7, 2, hh * 0.8, M.li);
      if (P.ear === 'point') { poly(x, [hx2 - hh * 0.5, hy2 - hh * 0.5, hx2 - hh * 0.05, hy2 - hh * 0.6, hx2 - hh * 0.35, hy2 - hh * 1.6], M.b); px(x, hx2 - hh * 0.3, hy2 - hh * 0.9, M.dk); }
      if (P.ear === 'round') blob(x, hx2 - hh * 0.3, hy2 - hh * 0.8, hh * 0.35, hh * 0.35, M);
      if (P.ear === 'flop') poly(x, [hx2 - hh * 0.6, hy2 - hh * 0.5, hx2 - hh * 0.1, hy2 - hh * 0.6, hx2 - hh * 0.8, hy2 + hh * 0.2], M.sd);
      if (P.horn === 'bull') { tube(x, [hx2 - hh * 0.2, hy2 - hh * 0.6], [hx2 + hh * 0.5, hy2 - hh * 1.5], Math.max(3, hh * 0.5), 1, ramp('#d8ae88')); tube(x, [hx2 - hh * 0.6, hy2 - hh * 0.5], [hx2 - hh * 1.1, hy2 - hh * 1.4], Math.max(3, hh * 0.45), 1, ramp('#b98a68')); }
      if (P.horn === 'curl') { tube(x, [hx2 - hh * 0.3, hy2 - hh * 0.6], [hx2 - hh * 1.1, hy2 - hh * 1.2], 3, 2, ramp('#d8ae88')); tube(x, [hx2 - hh * 1.1, hy2 - hh * 1.2], [hx2 - hh * 1.2, hy2 - hh * 0.3], 2, 1, ramp('#b98a68')); }
      eye(x, hx2 + hh * 0.35, hy2 - hh * 0.3, P.eye, H > 30);
    },
    dragon: function (x, P, W, H, anim, i, n) {
      var u = H / 30, gy = H + 1, t = i / n * 6.283, s = Math.sin(t), walk = anim === 'walk', a = atkK(anim, i), M = ramp(P.col), MB = ramp(S().shade(P.col, -0.3));
      var BL = H * 1.05, BH = H * 0.36, LL = H * 0.3, bx = W * 0.44 + a * 3 * u, by = gy - LL - BH * 0.5 - (P.flying || anim !== 'walk' ? Math.abs(s) * 2 * u : 0), wf = anim === 'atk' ? (a < 0 ? 1 : -0.7) : null;
      wing(x, [bx - BL * 0.05, by - BH * 0.4], H * 1.3, wf === null ? s : wf, true, P, true);
      [[bx + BL * 0.25 - 2 * u, t + Math.PI, MB], [bx - BL * 0.25 - 2 * u, t, MB], [bx + BL * 0.25, t, M], [bx - BL * 0.25, t + Math.PI, M]].forEach(function (L, k) {
        if (k === 2) { // body between far and near legs
          var tb = [bx - BL * 0.5, by], t1 = [tb[0] - H * 0.35, tb[1] + H * 0.08 + s * u], t2 = [t1[0] - H * 0.35, t1[1] - H * 0.15 - s * 2 * u];
          tube(x, tb, t1, BH * 0.5, BH * 0.3, M); tube(x, t1, t2, BH * 0.3, 2, M); poly(x, [t2[0], t2[1] - 3 * u, t2[0] - 5 * u, t2[1], t2[0], t2[1] + 3 * u], M.dk);
          blob(x, bx, by, BL * 0.5, BH * 0.5, M, S().shade(P.acc || P.col, 0.2), 6);
          for (var sp2 = 0; sp2 < 7; sp2++) { var xs = bx - BL * 0.45 + sp2 * BL * 0.15; poly(x, [xs - 2 * u, by - BH * 0.45, xs + 2 * u, by - BH * 0.45, xs - u, by - BH * 0.45 - 4 * u], M.dk); }
        }
        var sw = walk ? Math.sin(L[1]) * 0.5 : a * 0.3, lift = walk ? Math.max(0, Math.cos(L[1])) * LL * 0.3 : 0, hip = [L[0], by + BH * 0.2], knee = [L[0] + Math.sin(sw) * LL * 0.5, hip[1] + LL * 0.55 - lift * 0.4], foot = [knee[0] + 2 * u, gy - lift];
        tube(x, hip, knee, LL * 0.42, LL * 0.3, L[2]); tube(x, knee, foot, LL * 0.3, LL * 0.22, L[2]); rc(x, foot[0] - 2, foot[1] - 1, 5 * u, 2, L[2].dk); px(x, foot[0] + 3 * u, foot[1], '#d6dee7');
      });
      wing(x, [bx + BL * 0.02, by - BH * 0.45], H * 1.3, wf === null ? Math.sin(t + 0.4) : wf, false, P, true);
      var nk0 = [bx + BL * 0.42, by - BH * 0.2], nk1 = [nk0[0] + H * 0.18 + a * 3 * u, nk0[1] - H * 0.28 + (a > 0 ? H * 0.12 : a * H * 0.1)], hd = [nk1[0] + H * 0.12, nk1[1] - H * 0.02];
      tube(x, nk0, nk1, BH * 0.55, BH * 0.38, M);
      if (anim === 'atk' && a < -0.5) for (var gl = 0; gl < 3; gl++) rc(x, nk0[0] + (nk1[0] - nk0[0]) * (0.3 + gl * 0.3) - u, nk0[1] + (nk1[1] - nk0[1]) * (0.3 + gl * 0.3) + BH * 0.1, 3 * u, 2 * u, gl === 2 ? '#fff0a8' : '#ffb24a'); // fire rising in the throat
      blob(x, hd[0], hd[1], H * 0.12, H * 0.09, M); tube(x, hd, [hd[0] + H * 0.17, hd[1] + H * 0.04], H * 0.12, H * 0.08, M);
      tube(x, [hd[0] - H * 0.06, hd[1] - H * 0.05], [hd[0] - H * 0.2, hd[1] - H * 0.16], 3 * u, 1, ramp('#d8ae88')); tube(x, [hd[0] - H * 0.02, hd[1] - H * 0.07], [hd[0] - H * 0.12, hd[1] - H * 0.2], 2 * u, 1, ramp('#b98a68'));
      eye(x, hd[0] + H * 0.03, hd[1] - H * 0.04, P.eye, true);
      if (a > 0.5) { rc(x, hd[0], hd[1] + H * 0.05, H * 0.16, H * 0.04, '#2e0b14'); for (var f = 0; f < (a > 1 ? 14 : 10); f++) { var fx = hd[0] + H * 0.2 + f * H * 0.05, fy = hd[1] + H * 0.06 + Math.sin(f + i) * H * 0.04; rc(x, fx, fy, 3 * u, 2 * u, f % 3 ? '#ff8a3d' : '#fff0a8'); } }
    },
    serpent: function (x, P, W, H, anim, i, n) {
      var u = H / 20, gy = H + 1, t = i / n * 6.283, a = atkK(anim, i), M = ramp(P.col), belly = S().shade(P.col, 0.35);
      if (P.heads) { // hydra: a body mound with several necks
        blob(x, W * 0.42, gy - H * 0.22, H * 0.55, H * 0.24, M, belly, 6);
        for (var hN = 0; hN < P.heads; hN++) {
          var base = [W * 0.32 + hN * H * 0.28, gy - H * 0.35], sw = Math.sin(t + hN * 2) * 3 * u + a * 4 * u, top = [base[0] + H * 0.25 + sw, base[1] - H * (0.45 + 0.08 * (hN % 2) - Math.min(1, a) * 0.08)];
          var mid = [(base[0] + top[0]) / 2 - 2 * u, (base[1] + top[1]) / 2 + 2 * u];
          tube(x, base, mid, H * 0.22, H * 0.17, M); tube(x, mid, top, H * 0.17, H * 0.13, M); blob(x, top[0] + H * 0.06, top[1], H * 0.14, H * 0.1, M);
          blob(x, top[0] + H * 0.18, top[1] + H * 0.04, H * 0.09, H * 0.07, M); eye(x, top[0] + H * 0.07, top[1] - H * 0.04, P.eye, true);
          if (a > 0.5) { rc(x, top[0] + H * 0.08, top[1] + H * 0.05, H * 0.12, 2, '#2e0b14'); px(x, top[0] + H * 0.14, top[1] + H * 0.07, '#f4f7fa'); }
        }
        return;
      }
      var N = 11, pts = [];
      for (var k = 0; k < N; k++) {
        var q = k / (N - 1), xk = W * (P.leech ? 0.3 : 0.2) + q * W * (P.leech ? 0.35 : 0.5) + (q > 0.7 ? a * 6 * u * (q - 0.7) / 0.3 : 0), wave = Math.sin(t * (P.worm ? 1 : 1.5) - k * 0.9) * (P.leech ? 1.5 : 3) * u;
        var rise = q > 0.6 && !P.leech ? (q - 0.6) / 0.4 * H * (P.worm ? 0.5 : 0.55) * (1 - Math.max(-1, Math.min(1, a)) * 0.3) : 0;
        pts.push([xk, gy - H * 0.16 - wave * (q < 0.72 ? 0.5 : 0.2) - rise]);
      }
      for (k = 0; k < N; k++) {
        var r = H * (P.leech ? 0.26 : 0.15 + 0.08 * (k / (N - 1))) * (P.worm ? 1.3 : 1);
        blob(x, pts[k][0], pts[k][1], r * 1.15, r, M, belly, P.worm ? 0 : 4);
        if (P.worm && k % 2) rc(x, pts[k][0] - 1, pts[k][1] - r, 2, r * 2, M.sd);
      }
      if (P.fin) for (k = 2; k < N - 2; k += 2) poly(x, [pts[k][0] - 2 * u, pts[k][1] - H * 0.12, pts[k][0] + 2 * u, pts[k][1] - H * 0.12, pts[k][0], pts[k][1] - H * 0.26], M.li);
      var hd = pts[N - 1], hr = H * (P.worm ? 0.24 : 0.2);
      if (P.worm) { blob(x, hd[0] + hr * 0.3, hd[1], hr, hr * 1.05, M); rc(x, hd[0] + hr * 0.7, hd[1] - hr * 0.6, hr * 0.6, hr * 1.2, '#2e0b14'); for (var tt = -2; tt <= 2; tt++) px(x, hd[0] + hr * 0.75, hd[1] + tt * hr * 0.25, '#f4f7fa'); return; }
      if (P.leech) { rc(x, hd[0] + hr * 0.6, hd[1] - hr * 0.3, hr * 0.5, hr * 0.6, '#2e0b14'); return; }
      blob(x, hd[0] + hr * 0.4, hd[1], hr * 1.3, hr * 0.85, M);
      eye(x, hd[0] + hr * 0.7, hd[1] - hr * 0.35, P.eye, true);
      if (a > 0.5) { rc(x, hd[0] + hr * 0.6, hd[1] + hr * 0.2, hr * 1.2, hr * 0.5, '#2e0b14'); px(x, hd[0] + hr * 1.2, hd[1] + hr * 0.2, '#f4f7fa'); px(x, hd[0] + hr * 1.5, hd[1] + hr * 0.2, '#f4f7fa'); }
      else if (i % 3 === 0) { rc(x, hd[0] + hr * 1.6, hd[1] + hr * 0.2, hr * 0.6, 1, '#c4323a'); px(x, hd[0] + hr * 2.2, hd[1], '#c4323a'); px(x, hd[0] + hr * 2.2, hd[1] + hr * 0.4, '#c4323a'); }
    },
    slime: function (x, P, W, H, anim, i, n) {
      var u = H / 20, gy = H + 1, t = i / n * 6.283, s = Math.sin(t), M = ramp(P.col), a = atkK(anim, i);
      if (P.jelly) { // bell + drifting tentacles, glowing
        var jb = gy - H * 0.62 + s * u - a * 2 * u, jr = 1 - Math.max(0, a) * 0.15;
        for (var tn = 0; tn < 5; tn++) for (var yy = 0; yy < H * 0.45; yy += 1) px(x, W / 2 - H * 0.25 + tn * H * 0.12 + Math.sin(yy * 0.3 + t + tn) * 1.5, jb + yy, yy % 4 ? M.li : M.hi);
        blob(x, W / 2, jb, H * 0.38 * jr, H * 0.28 / jr, M); for (var g = 0; g < 4; g++) px(x, W / 2 - H * 0.2 + g * H * 0.12, jb + H * 0.12, '#bff8ff');
        return;
      }
      var air = a > 1, sl = a > 0 && !air ? a : 0, ws = a < 0 ? Math.min(1, -a) : 0;
      var rx = H * 0.48 * (1 + 0.08 * s) * (1 + ws * 0.15 - (air ? 0.15 : 0) + sl * 0.3), ry = H * 0.42 * (1 - 0.08 * s) * (1 - ws * 0.22 + (air ? 0.2 : 0) - sl * 0.4), cy = gy - ry - (air ? H * 0.3 : 0);
      if (sl > 0.9) for (var sd = -1; sd <= 1; sd += 2) for (var dq = 0; dq < 3; dq++) rc(x, W / 2 + sd * (rx + 1 + dq * 2 * u) - u, gy - (2 + dq * 2) * u, 2 * u, 2 * u, dq % 2 ? M.li : M.b); // splash
      blob(x, W / 2 + a * 2 * u, cy, rx, ry, M, null);
      rc(x, W / 2 - rx * 0.55, cy - ry * 0.6, rx * 0.35, 2 * u, M.hi); px(x, W / 2 - rx * 0.6, cy - ry * 0.3, '#f4f7fa'); // specular
      for (var b = 0; b < 3; b++) px(x, W / 2 - rx * 0.2 + b * rx * 0.3, cy + ry * 0.2 - ((i + b * 2) % 6) * u, M.li); // rising bubbles
      if (P.frost) for (var f = 0; f < 3; f++) poly(x, [W / 2 - rx * 0.3 + f * rx * 0.3 - 2 * u, cy - ry * 0.85, W / 2 - rx * 0.3 + f * rx * 0.3 + 2 * u, cy - ry * 0.85, W / 2 - rx * 0.3 + f * rx * 0.3, cy - ry * 0.85 - 4 * u], '#bff8ff');
      if (P.lava) for (var l = 0; l < 4; l++) rc(x, W / 2 - rx * 0.5 + l * rx * 0.3, cy + ry * 0.1 + (l % 2) * u * 2, 3 * u, 1, i % 2 ? '#ffb24a' : '#ff8a3d');
      if (/스톤|록/.test(P.name || '')) rc(x, W / 2 - rx * 0.4, cy, rx * 0.8, 1, M.dk);
      var ex = W / 2 + rx * 0.15 + a * 2 * u, ey = cy - ry * 0.15;
      rc(x, ex, ey, 2 * u, 3 * u, '#141a26'); rc(x, ex + rx * 0.4, ey, 2 * u, 3 * u, '#141a26'); px(x, ex, ey, '#f4f7fa'); px(x, ex + rx * 0.4, ey, '#f4f7fa');
      if (anim === 'atk') { rc(x, ex - u, ey - 2 * u, 3 * u, 1, '#141a26'); rc(x, ex + rx * 0.4, ey - 2 * u, 3 * u, 1, '#141a26'); }
    },
    bug: function (x, P, W, H, anim, i, n) {
      var u = H / 20, gy = H + 1, t = i / n * 6.283, walk = anim === 'walk', a = atkK(anim, i), M = ramp(P.col), MB = ramp(S().shade(P.col, -0.32));
      function legs(cx, cy, cnt, span, len, far, rear) {
        for (var l = 0; l < cnt; l++) {
          var ph = t * 1.5 + l * 1.7 + (far ? 1 : 0), lift = walk ? Math.max(0, Math.sin(ph)) * 2 * u : 0, bx = cx - span / 2 + l * span / Math.max(1, cnt - 1);
          var fore = rear && l === cnt - 1, up = fore && a < 0 ? Math.min(1, -a) : 0, stab = fore && a > 0 ? a : 0; // the fore leg rears, then stabs
          var knee = [bx + (l - cnt / 2) * u * 1.5 + up * 2 * u, cy - len * 0.55 - lift - up * H * 0.25];
          var foot = up ? [knee[0] + 3 * u, knee[1] + H * 0.12] : [bx + (l - cnt / 2) * u * 3 + (walk ? Math.cos(ph) * u : 0) + stab * 4 * u, gy - lift * 0.3];
          tube(x, [bx, cy], knee, 2 * u, 1.6 * u, far ? MB : M); tube(x, knee, foot, 1.6 * u, 1, far ? MB : M);
        }
      }
      if (P.crab) {
        var cx = W / 2, cy = gy - H * 0.4;
        legs(cx, cy, 3, H * 0.6, H * 0.5, true);
        blob(x, cx, cy, H * 0.55, H * 0.3, M, null, 7); rc(x, cx - H * 0.3, cy - H * 0.25, H * 0.6, 1, M.hi);
        var op = anim === 'atk' && a < -0.5, raise = anim === 'atk' && a < 0 ? -a * 4 * u : 0, thrust = a > 0 ? a * 3 * u : 0;
        [[-1, MB], [1, M]].forEach(function (sd) { var sx = cx + sd[0] * H * 0.45, arm = [sx + sd[0] * H * 0.15 + thrust, cy - H * 0.35 - raise]; tube(x, [sx, cy - H * 0.1], arm, 3 * u, 2.5 * u, sd[1]); blob(x, arm[0] + sd[0] * 2 * u, arm[1] - 2 * u, H * 0.16, H * 0.12, sd[1]); rc(x, arm[0] + sd[0] * 2 * u, arm[1] - (op ? 5 : 3) * u, 1, op ? 4 * u : 2 * u, '#2e0b14'); });
        legs(cx, cy, 3, H * 0.55, H * 0.45, false);
        tube(x, [cx + H * 0.1, cy - H * 0.25], [cx + H * 0.14, cy - H * 0.45], 1.5 * u, 1, M); tube(x, [cx + H * 0.25, cy - H * 0.25], [cx + H * 0.3, cy - H * 0.45], 1.5 * u, 1, M);
        eye(x, cx + H * 0.13, cy - H * 0.5, '#141a26'); eye(x, cx + H * 0.29, cy - H * 0.5, '#141a26');
        return;
      }
      if (P.toad) {
        var tx = W / 2, ty = gy - H * 0.32 + (anim === 'walk' ? -Math.abs(Math.sin(t)) * 3 * u : 0) + (a < 0 ? -a * 2 * u : 0);
        tube(x, [tx - H * 0.3, ty + H * 0.1], [tx - H * 0.45, gy], 5 * u, 3 * u, MB);
        blob(x, tx, ty, H * 0.5, H * 0.32, M, S().shade(P.col, 0.35), 5);
        blob(x, tx + H * 0.35, ty - H * 0.22, H * 0.14, H * 0.12, M); eye(x, tx + H * 0.37, ty - H * 0.27, '#ffd36b', true);
        rc(x, tx + H * 0.15, ty + H * 0.02, H * 0.38, 1, M.dk);
        if (anim === 'atk' && a < -0.5) blob(x, tx + H * 0.3, ty + H * 0.06, H * 0.13, H * 0.1, ramp('#ff9ab8')); // throat puffs
        if (a > 0.5) for (var tg = 0; tg < (a > 1 ? 11 : 8); tg++) px(x, tx + H * 0.5 + tg * 2 * u, ty + H * 0.03, '#ff6fc8');
        tube(x, [tx + H * 0.25, ty + H * 0.15], [tx + H * 0.3, gy], 4 * u, 3 * u, M);
        return;
      }
      if (P.scorpion) {
        var sx2 = W * 0.45 + a * 2 * u, sy = gy - H * 0.28;
        legs(sx2, sy, 4, H * 0.7, H * 0.35, true);
        blob(x, sx2, sy, H * 0.5, H * 0.2, M, null, 5);
        var segs = [[sx2 - H * 0.45, sy - H * 0.05]], ang0 = 2.2 - (a > 0 ? a * 1.6 : a * 0.4);
        for (var sg = 1; sg <= 5; sg++) { var an = ang0 - sg * 0.42, pr = segs[sg - 1]; segs.push([pr[0] + Math.cos(an) * H * 0.14, pr[1] - Math.sin(an) * H * 0.14]); }
        for (sg = 1; sg <= 5; sg++) tube(x, segs[sg - 1], segs[sg], H * (0.14 - sg * 0.015), H * (0.12 - sg * 0.015), M);
        var tip = segs[5]; poly(x, [tip[0], tip[1], tip[0] + 4 * u, tip[1] + 2 * u, tip[0] + 1, tip[1] + 4 * u], '#ef5a45');
        var arm2 = [sx2 + H * 0.5, sy - H * 0.05]; tube(x, [sx2 + H * 0.3, sy], arm2, 3 * u, 2.5 * u, M); blob(x, arm2[0] + 3 * u, arm2[1] - u, H * 0.14, H * 0.09, M);
        legs(sx2, sy, 4, H * 0.65, H * 0.32, false);
        eye(x, sx2 + H * 0.38, sy - H * 0.12, P.eye);
        return;
      }
      // spider / crawler / beetle
      var bx = W * 0.48 + a * 2 * u, by = gy - H * (P.spider ? 0.42 : 0.3), hy = by - (a < 0 ? Math.min(1, -a) * H * 0.18 : -a * H * 0.04);
      legs(bx, by, P.spider ? 4 : 3, H * 0.6, H * (P.spider ? 0.6 : 0.4), true, true);
      if (P.spider) { blob(x, bx - H * 0.32, by - H * 0.05, H * 0.36, H * 0.3, M, null, 6); rc(x, bx - H * 0.36, by - H * 0.12, 3 * u, 4 * u, P.crystal ? '#ff6fc8' : '#c4323a'); }
      if (P.crawler) for (var cr = 0; cr < 4; cr++) blob(x, bx - H * 0.45 + cr * H * 0.2, by, H * 0.16, H * 0.14, M);
      blob(x, bx, by, H * (P.spider ? 0.2 : 0.42), H * (P.spider ? 0.16 : 0.24), M, null, P.spider ? 0 : 7);
      if (!P.spider) { rc(x, bx - H * 0.3, by - H * 0.18, H * 0.5, 1, M.hi); for (var sl = 1; sl < 4; sl++) rc(x, bx - H * 0.42 + sl * H * 0.2, by - H * 0.2, 1, H * 0.38, M.dk); }
      else { px(x, bx - H * 0.4, by - H * 0.25, M.hi); px(x, bx - H * 0.38, by - H * 0.27, M.hi); }
      legs(bx, by, P.spider ? 4 : 3, H * 0.55, H * (P.spider ? 0.55 : 0.36), false, true);
      var hx = bx + H * (P.spider ? 0.18 : 0.4); blob(x, hx, hy, H * 0.11, H * 0.1, M);
      if (a > 0.5) { rc(x, hx + H * 0.06, hy + H * 0.02, H * 0.08, H * 0.06, '#2e0b14'); px(x, hx + H * 0.08, hy + H * 0.08, '#f4f7fa'); px(x, hx + H * 0.13, hy + H * 0.08, '#f4f7fa'); } // fangs bared
      eye(x, hx + H * 0.04, hy - H * 0.05, P.eye); if (P.spider) { eye(x, hx + H * 0.08, hy - H * 0.01, P.eye); px(x, hx + H * 0.12, hy + H * 0.06, '#f4f7fa'); }
    },
    fish: function (x, P, W, H, anim, i, n) {
      var u = H / 18, t = i / n * 6.283, s = Math.sin(t), a = atkK(anim, i), M = ramp(P.col), cx = W / 2 + a * 3 * u, cy = H * 0.55 + Math.sin(t) * u;
      var L = H * (P.shark ? 1.1 : 0.85), Ht = H * (P.angler ? 0.42 : 0.3), tail = anim === 'atk' ? (a < 0 ? 3.5 : -3.5) * u : s * 4 * u;
      if (a > 1) for (var bb = 0; bb < 5; bb++) rc(x, cx - L * 0.8 - bb * 3 * u, cy - Ht * 0.3 + ((bb * 5) % 4) * u, Math.max(1, u * 1.5), Math.max(1, u * 1.5), '#bff8ff'); // wake
      poly(x, [cx - L * 0.45, cy, cx - L * 0.75, cy - Ht * 0.8 + tail, cx - L * 0.68, cy + tail * 0.3, cx - L * 0.75, cy + Ht * 0.8 + tail], M.sd);
      blob(x, cx, cy, L * 0.5, Ht * 0.5, M, P.shark ? '#d6dee7' : S().shade(P.col, 0.3), 6);
      poly(x, [cx - L * 0.05, cy - Ht * 0.45, cx + L * 0.12, cy - Ht * 0.45, cx - L * 0.12, cy - Ht * (P.shark ? 1.25 : 0.95)], M.b);
      poly(x, [cx + L * 0.05, cy + Ht * 0.15, cx - L * 0.1, cy + Ht * 0.15, cx - L * 0.02, cy + Ht * 0.55 + s * u], M.sd);
      for (var g = 0; g < 3; g++) rc(x, cx + L * 0.22 - g * 2 * u, cy - Ht * 0.2, 1, Ht * 0.35, M.dk);
      eye(x, cx + L * 0.33, cy - Ht * 0.15, P.angler ? '#ffd36b' : P.dark || P.el === 'dark' ? '#f4f7fa' : '#141a26', H > 24);
      var op = a > 0.5;
      rc(x, cx + L * 0.32, cy + Ht * 0.08, L * 0.18, op ? Ht * 0.3 : 1, op ? '#2e0b14' : M.dk);
      if (P.shark || P.angler || op) for (var tt = 0; tt < 4; tt++) px(x, cx + L * 0.34 + tt * 2 * u, cy + Ht * 0.08, '#f4f7fa');
      if (P.angler) { tube(x, [cx + L * 0.25, cy - Ht * 0.45], [cx + L * 0.55, cy - Ht * 1.1], 1.5 * u, 1, M); rc(x, cx + L * 0.55 - u, cy - Ht * 1.2, 3 * u, 3 * u, '#fff0a8'); }
      if (P.frost) for (var f = 0; f < 4; f++) poly(x, [cx - L * 0.3 + f * L * 0.15, cy - Ht * 0.45, cx - L * 0.25 + f * L * 0.15, cy - Ht * 0.45, cx - L * 0.28 + f * L * 0.15, cy - Ht * 0.9], '#bff8ff');
    },
    plant: function (x, P, W, H, anim, i, n) {
      var u = H / 24, gy = H + 1, t = i / n * 6.283, s = Math.sin(t), a = atkK(anim, i), M = ramp(P.col), LF = ramp(P.moss || P.el === 'poison' ? '#3f804c' : '#2c6440');
      if (P.tree) {
        var tx = W / 2, sway = s * u + a * 2 * u, TR = ramp('#624034');
        [[-1, 0.3], [1, 0.3]].forEach(function (r, k) { tube(x, [tx + r[0] * 3 * u, gy - H * 0.25], [tx + r[0] * 6 * u + (anim === 'walk' ? Math.sin(t + k * 3) * 3 * u : 0), gy], 5 * u, 3 * u, k ? TR : ramp(TR.sd)); });
        tube(x, [tx, gy - H * 0.2], [tx + sway * 0.5, gy - H * 0.72], H * 0.3, H * 0.24, TR);
        for (var bk = 0; bk < 5; bk++) rc(x, tx - H * 0.08 + bk * 2 * u, gy - H * (0.3 + (bk % 3) * 0.12), 1, H * 0.1, TR.dk);
        tube(x, [tx - H * 0.1, gy - H * 0.55], [tx - H * 0.4 + sway, gy - H * 0.75 - a * 3 * u], 4 * u, 2 * u, TR); tube(x, [tx + H * 0.1, gy - H * 0.58], [tx + H * 0.42 + sway + a * 4 * u, gy - H * 0.7], 4 * u, 2 * u, TR);
        for (var cn = 0; cn < 5; cn++) blob(x, tx - H * 0.25 + cn * H * 0.13 + sway, gy - H * (0.82 + (cn % 2) * 0.08), H * 0.17, H * 0.13, /클라우드/.test(P.name || '') ? ramp('#d6dee7') : LF);
        eye(x, tx + H * 0.02 + sway * 0.5, gy - H * 0.55, P.eye || '#ffd36b', true); eye(x, tx + H * 0.1 + sway * 0.5, gy - H * 0.55, P.eye || '#ffd36b', true); rc(x, tx, gy - H * 0.45, H * 0.12, 1, TR.dk);
        return;
      }
      if (P.shroom) {
        var mx = W / 2; tube(x, [mx, gy], [mx + s * u, gy - H * 0.45], H * 0.22, H * 0.18, ramp('#d6dee7'));
        blob(x, mx + s * u, gy - H * 0.55, H * 0.42, H * 0.25, M, null); for (var dp = 0; dp < 5; dp++) rc(x, mx - H * 0.25 + dp * H * 0.12 + s * u, gy - H * 0.65 + (dp % 2) * 2 * u, 2 * u, 2 * u, '#f4f7fa');
        for (var sp = 0; sp < 4; sp++) px(x, mx - H * 0.3 + sp * H * 0.2, gy - H * 0.7 - ((i * 3 + sp * 5) % 12) * u, P.acc || '#b067d4');
        if (a > 0.5) for (var sb = 0; sb < 12; sb++) { var sa = sb / 12 * 6.283; rc(x, mx + Math.cos(sa) * H * (0.3 + a * 0.15), gy - H * 0.55 + Math.sin(sa) * H * 0.25 * a, 2 * u, 2 * u, sb % 2 ? P.acc || '#b067d4' : '#e0c6ff'); } // spore burst
        eye(x, mx + H * 0.08, gy - H * 0.35, '#141a26'); eye(x, mx + H * 0.18, gy - H * 0.35, '#141a26');
        return;
      }
      if (P.bush) {
        var bx = W / 2, hop = anim === 'walk' ? Math.abs(s) * 2 * u : 0;
        for (var r2 = 0; r2 < 2; r2++) tube(x, [bx - 3 * u + r2 * 6 * u, gy - H * 0.2 - hop], [bx - 4 * u + r2 * 8 * u + (anim === 'walk' ? Math.sin(t + r2 * 3) * 2 * u : 0), gy], 2 * u, 1.5 * u, ramp('#624034'));
        [[-0.25, -0.45, 0.3], [0.2, -0.5, 0.3], [0, -0.7, 0.28], [-0.05, -0.35, 0.35]].forEach(function (b) { blob(x, bx + b[0] * H + a * 2 * u, gy + b[1] * H - hop, b[2] * H, b[2] * H * 0.8, LF, null, 5); });
        for (var th = 0; th < 6; th++) px(x, bx - H * 0.35 + th * H * 0.14, gy - H * (0.5 + (th % 3) * 0.15) - hop, '#d8ae88');
        eye(x, bx + H * 0.08 + a * 2 * u, gy - H * 0.55 - hop, P.eye, true); eye(x, bx + H * 0.2 + a * 2 * u, gy - H * 0.55 - hop, P.eye, true);
        return;
      }
      // vine / flower: stalks rising from roots, a snapping head or a big flower
      var stalk = P.flower ? 1 : 3;
      for (var k = 0; k < stalk; k++) {
        var base = [W / 2 - 4 * u + k * 4 * u, gy], top = [W / 2 + (k - 1) * 6 * u + s * 2 * u + (k === 1 || P.flower ? a * 6 * u : 0), gy - H * (P.flower ? 0.6 : 0.5 + (k === 1 ? 0.25 : 0))];
        tube(x, base, [base[0] + s * u, (base[1] + top[1]) / 2], 4 * u, 3 * u, LF); tube(x, [base[0] + s * u, (base[1] + top[1]) / 2], top, 3 * u, 2.5 * u, LF);
        for (var tn2 = 0; tn2 < 3; tn2++) px(x, base[0] + 2 * u, base[1] - H * (0.15 + tn2 * 0.12), '#d8ae88');
        if (P.flower) { for (var pt = 0; pt < 8; pt++) { var pa = pt / 8 * 6.283 + t * 0.2; blob(x, top[0] + Math.cos(pa) * H * 0.16, top[1] + Math.sin(pa) * H * 0.14, H * 0.1, H * 0.08, M); } blob(x, top[0], top[1], H * 0.1, H * 0.1, ramp('#ffd36b')); for (var sp2 = 0; sp2 < 4; sp2++) px(x, top[0] - H * 0.2 + sp2 * H * 0.13, top[1] - H * 0.2 - ((i * 2 + sp2 * 3) % 10) * u, '#bfe08e'); continue; }
        if (k === 1) { var op = anim === 'atk' && a < -0.5; blob(x, top[0] + 2 * u, top[1] - (op ? 3 : 1) * u, H * 0.14, H * 0.08, M); blob(x, top[0] + 2 * u, top[1] + (op ? 3 : 1) * u, H * 0.14, H * 0.08, M); for (var tt = 0; tt < 4; tt++) { px(x, top[0] - H * 0.05 + tt * 2 * u, top[1] - (op ? 1 : 0), '#f4f7fa'); } eye(x, top[0], top[1] - 4 * u, P.eye); }
        else blob(x, top[0], top[1], H * 0.08, H * 0.06, LF);
      }
    },
    kraken: function (x, P, W, H, anim, i, n) {
      var u = H / 30, t = i / n * 6.283, a = atkK(anim, i), M = ramp(P.col), cx = W / 2, cy = H * 0.35 + Math.sin(t) * u, squid = /스퀴드/.test(P.name || '');
      function tent(k, hit) {
        var bx = cx - H * 0.22 + k * H * 0.075, pts = [[bx, cy + H * 0.2]], raise = a < 0 ? Math.min(1, -a) : 0;
        for (var sg = 1; sg <= 5; sg++) {
          var p0 = pts[sg - 1], th = a < 0 ? Math.PI / 2 - raise * (1 + sg * 0.5) : -0.3 + sg * 0.32 + (1.2 - a) * 0.5;
          pts.push(hit ? [p0[0] + Math.cos(th) * H * 0.16, p0[1] + Math.sin(th) * H * 0.16] : [p0[0] + Math.sin(t + k + sg * 0.8) * 2.5 * u + (k - 3) * u * 1.3 + (a > 0 && k > 3 ? a * 3 * u : 0), p0[1] + H * 0.11]);
        }
        for (sg = 1; sg <= 5; sg++) tube(x, pts[sg - 1], pts[sg], H * (0.08 - sg * 0.012) * (hit ? 1.4 : 1), H * (0.07 - sg * 0.012) * (hit ? 1.4 : 1), k % 2 ? ramp(M.sd) : M);
        for (sg = 1; sg < 5; sg += 2) px(x, pts[sg][0] + u, pts[sg][1], M.hi);
        if (hit && a > 1) dust(x, pts[5][0], pts[5][1] + 2 * u, 6, u, M.li); // slam splash
      }
      var atk = anim === 'atk';
      for (var k = 0; k < 7; k++) if (!(atk && k === 5)) tent(k, false);
      blob(x, cx, cy - (squid ? H * 0.12 : 0), H * 0.28, H * (squid ? 0.38 : 0.28), M, null, 6);
      if (squid) poly(x, [cx - H * 0.3, cy - H * 0.4, cx + H * 0.3, cy - H * 0.4, cx, cy - H * 0.62], M.li);
      eye(x, cx + H * 0.08, cy + H * 0.02, P.eye, true); eye(x, cx - H * 0.1, cy + H * 0.02, P.eye, true);
      if (atk) tent(5, true);
    },
    core: function (x, P, W, H, anim, i, n) {
      var u = H / 40, t = i / n * 6.283, M = ramp(P.col), cx = W / 2, cy = H * 0.5 + Math.sin(t) * 2 * u, heart = /심장/.test(P.name || ''), god = /파괴신/.test(P.name || ''), R = 1 + atkK(anim, i) * 0.2;
      for (var r = 0; r < 2; r++) for (var k = 0; k < 28; k++) { var an = k / 28 * 6.283 + t * (r ? -0.5 : 0.5); px(x, cx + Math.cos(an) * H * (0.46 + r * 0.04), cy + Math.sin(an) * H * (0.16 + r * 0.06), k % 3 ? M.li : '#fff0a8'); }
      blob(x, cx, cy, H * 0.3, H * 0.3, heart ? ramp('#c4323a') : M, null, heart ? 0 : 5);
      blob(x, cx - H * 0.05, cy - H * 0.05, H * 0.12, H * 0.12, ramp(heart ? '#ef5a45' : P.acc || '#bff8ff'));
      if (god) { tube(x, [cx - H * 0.15, cy - H * 0.25], [cx - H * 0.3, cy - H * 0.5], 4 * u, 1, ramp('#263042')); tube(x, [cx + H * 0.15, cy - H * 0.25], [cx + H * 0.3, cy - H * 0.5], 4 * u, 1, ramp('#263042')); }
      eye(x, cx + H * 0.06, cy - H * 0.04, '#fff0a8', true);
      for (var sh = 0; sh < 5; sh++) { var sa = sh / 5 * 6.283 + t, sr = H * 0.4 * R; poly(x, [cx + Math.cos(sa) * sr, cy + Math.sin(sa) * sr - 3 * u, cx + Math.cos(sa) * sr + 2 * u, cy + Math.sin(sa) * sr, cx + Math.cos(sa) * sr, cy + Math.sin(sa) * sr + 3 * u], P.acc || '#bff8ff'); }
    },
    ghost: function (x, P, W, H, anim, i, n) {
      var u = H / 24, t = i / n * 6.283, s = Math.sin(t), a = atkK(anim, i), M = ramp(P.col), cx = W / 2 + a * 2 * u, cy = H * 0.3 + s * u + (a < 0 ? a * 2 * u : 0);
      if (P.elemental) {
        var nm = P.name || '', kind = /임프/.test(nm) ? 'imp' : /토네이도/.test(nm) ? 'wind' : /폭포|아쿠아|워터/.test(nm) ? 'water' : /수정/.test(nm) ? 'crystal' : 'fire';
        var EC = { fire: ['#ff8a3d', '#ffd36b'], water: ['#3f80e0', '#7ab8ff'], wind: ['#b0bccb', '#bff8ff'], crystal: ['#b067d4', '#ff6fc8'], imp: ['#c4323a', '#ff8a3d'] }[kind], AC = ramp(EC[1]);
        M = ramp(EC[0]);
        if (kind === 'fire') { // stacked flame tongues licking upward around a white-hot core
          for (var k = 0; k < 7; k++) { var fx = cx + (k - 3) * H * 0.07, fl = H * (0.35 + ((k * 5 + i * 3) % 7) * 0.05) * (1 - Math.abs(k - 3) * 0.12); poly(x, [fx - H * 0.1, cy + H * 0.45, fx + H * 0.1, cy + H * 0.45, fx + Math.sin(t * 2 + k) * 2 * u, cy + H * 0.45 - fl - H * 0.2], k % 2 ? M.b : M.li); }
          blob(x, cx, cy + H * 0.2, H * 0.17, H * 0.2, AC); blob(x, cx, cy + H * 0.24, H * 0.08, H * 0.1, ramp('#fff0a8'));
        } else if (kind === 'water') {
          for (var w2 = 0; w2 < 8; w2++) blob(x, cx + Math.sin(t + w2 * 0.8) * H * 0.08, cy + H * 0.45 - w2 * H * 0.08, H * (0.12 + w2 * 0.015), H * 0.06, w2 % 2 ? M : AC);
          blob(x, cx + H * 0.02, cy - H * 0.05, H * 0.18, H * 0.16, M); for (var d = 0; d < 4; d++) px(x, cx - H * 0.3 + d * H * 0.2, cy + H * 0.1 + ((i * 3 + d * 4) % 10) * u, M.hi);
        } else if (kind === 'wind') { // tornado funnel of rotating bands
          for (var b2 = 0; b2 < 9; b2++) { var bw = H * (0.36 - b2 * 0.035), by2 = cy - H * 0.15 + b2 * H * 0.08, off = Math.sin(t * 2 + b2 * 0.7) * 2 * u; rc(x, cx - bw + off, by2, bw * 2, H * 0.06, b2 % 2 ? M.li : M.b); rc(x, cx - bw * 0.3 + off + ((i + b2) % 3) * u * 2, by2, bw * 0.4, 1, M.hi); }
        } else if (kind === 'crystal') {
          poly(x, [cx, cy - H * 0.35, cx + H * 0.16, cy, cx, cy + H * 0.35, cx - H * 0.16, cy], M.b); poly(x, [cx, cy - H * 0.35, cx + H * 0.16, cy, cx, cy], M.li); poly(x, [cx - H * 0.16, cy, cx, cy + H * 0.35, cx, cy], M.sd);
          for (var c2 = 0; c2 < 3; c2++) poly(x, [cx + (c2 - 1) * H * 0.22, cy + H * 0.25, cx + (c2 - 1) * H * 0.22 + H * 0.05, cy + H * 0.25, cx + (c2 - 1) * H * 0.22 + H * 0.02, cy + H * 0.12], AC.li);
        } else { // imp: horned little devil with bat wings and a tail
          wing(x, [cx - H * 0.05, cy + H * 0.05], H * 0.6, s, true, P, true);
          tube(x, [cx - H * 0.1, cy + H * 0.25], [cx - H * 0.35, cy + H * 0.35 + s * u], 2 * u, 1, M); poly(x, [cx - H * 0.38, cy + H * 0.3, cx - H * 0.3, cy + H * 0.38, cx - H * 0.42, cy + H * 0.42], M.dk);
          blob(x, cx, cy + H * 0.15, H * 0.18, H * 0.2, M); blob(x, cx + H * 0.04, cy - H * 0.1, H * 0.14, H * 0.13, M);
          tube(x, [cx - H * 0.04, cy - H * 0.2], [cx - H * 0.1, cy - H * 0.36], 2 * u, 1, ramp('#263042')); tube(x, [cx + H * 0.08, cy - H * 0.2], [cx + H * 0.12, cy - H * 0.36], 2 * u, 1, ramp('#263042'));
          wing(x, [cx, cy + H * 0.05], H * 0.6, Math.sin(t + 0.5), false, P, true);
        }
        eye(x, cx + H * 0.06, cy - H * (kind === 'imp' ? 0.12 : 0.05), '#fff0a8', true); if (kind !== 'imp') eye(x, cx - H * 0.06, cy - H * 0.05, '#fff0a8', true);
        if (a > 0.5) for (var bp = 0; bp < 12; bp++) { var ba = bp / 12 * 6.283; rc(x, cx + Math.cos(ba) * H * 0.4 * a, cy + H * 0.15 + Math.sin(ba) * H * 0.3 * a, 2 * u, 2 * u, bp % 2 ? AC.hi : M.li); } // flare
        return;
      }
      // hooded wraith: tattered robe tapering into wisps, reaching arms, glowing eyes
      for (var r = 0; r < 14; r++) { var w = H * (0.26 - r * 0.012), yy = cy + H * 0.12 + r * H * 0.045, sw = Math.sin(t + r * 0.5) * (r * 0.25) * u; rc(x, cx - w + sw, yy, w * 2, Math.max(1, H * 0.05), r > 10 ? M.sd : r % 4 === 0 ? M.li : M.b); if (r > 9) rc(x, cx - w + sw + (r % 2) * w, yy + H * 0.04, w * 0.6, 1, M.dk); }
      tube(x, [cx + H * 0.1, cy + H * 0.2], [cx + H * 0.35 + a * 4 * u, cy + H * 0.3 + s * u], 3 * u, 2 * u, M); for (var cl = 0; cl < 3; cl++) px(x, cx + H * 0.38 + a * 4 * u + cl * u, cy + H * 0.32 + cl * u, '#d6dee7');
      blob(x, cx, cy, H * 0.17, H * 0.19, M); blob(x, cx + H * 0.06, cy + H * 0.02, H * 0.09, H * 0.1, { hi: '#141a26', li: '#0d1018', b: '#06070d', sd: '#06070d', dk: '#06070d' }); // hood opening
      eye(x, cx + H * 0.02, cy, P.eye, H > 30); eye(x, cx + H * 0.1, cy, P.eye, H > 30);
    },
    golem: function (x, P, W, H, anim, i, n) {
      var u = H / 30, gy = H + 1, t = i / n * 6.283, s = Math.sin(t), walk = anim === 'walk', a = atkK(anim, i), M = ramp(P.col), MB = ramp(S().shade(P.col, -0.3)), cx = W / 2;
      if (P.boulder) { cx += a * 3 * u; if (a > 1) dust(x, cx + H * 0.3, gy - 1, 6, u, M.dk); blob(x, cx, gy - H * 0.45, H * 0.45, H * 0.45, M, null, 6); for (var k = 0; k < 5; k++) rc(x, cx - H * 0.3 + k * H * 0.13, gy - H * (0.3 + (k % 3) * 0.15), H * 0.08, 1, M.dk); eye(x, cx + H * 0.15, gy - H * 0.55, P.eye, true); return; }
      var step = walk ? s : 0, ty = gy - H * 0.52 + (walk ? Math.abs(s) * u : 0) + (a < 0 ? -a * 2 * u : 0);
      if (P.gargoyle) wing(x, [cx - H * 0.1, ty - H * 0.15], H * 0.75, Math.sin(t), false, P, true);
      [[-1, MB], [1, M]].forEach(function (L, k) { var hip = [cx + L[0] * H * 0.1, ty + H * 0.2], foot = [hip[0] + (k ? step : -step) * 3 * u, gy - (walk && (k ? s > 0 : s < 0) ? 2 * u : 0)]; tube(x, hip, foot, H * 0.17, H * 0.15, L[1]); rc(x, foot[0] - H * 0.1, foot[1] - 2 * u, H * 0.22, 2 * u, L[1].dk); });
      var armUp = a < 0 ? -a : 0, smash = a > 0 ? a : 0, MA = MB;
      tube(x, [cx - H * 0.22, ty - H * 0.15], [cx - H * 0.3 - step * 2 * u, ty + H * 0.25], H * 0.16, H * 0.14, MA); blob(x, cx - H * 0.3 - step * 2 * u, ty + H * 0.3, H * 0.1, H * 0.09, MA);
      blob(x, cx, ty, H * 0.3, H * 0.3, M, null, P.metal ? 0 : 7); // torso
      if (P.metal) { for (var rv = 0; rv < 4; rv++) px(x, cx - H * 0.2 + rv * H * 0.13, ty - H * 0.2, M.hi); blob(x, cx + H * 0.02, ty, H * 0.07, H * 0.07, ramp(P.lava ? '#ff8a3d' : '#6fe4dc')); }
      else for (var cr = 0; cr < 4; cr++) rc(x, cx - H * 0.15 + cr * H * 0.1, ty - H * 0.1 + (cr % 2) * H * 0.12, 1, H * 0.12, M.dk);
      if (P.moss) for (var ms = 0; ms < 7; ms++) rc(x, cx - H * 0.28 + ms * H * 0.08, ty - H * 0.3 + (ms % 3) * u, H * 0.06, 2 * u, ms % 2 ? '#3f804c' : '#5c9e56');
      if (P.crystal || P.el === 'holy') { rc(x, cx - H * 0.12, ty, H * 0.24, 1, P.el === 'holy' ? '#fff0a8' : '#ff6fc8'); rc(x, cx, ty - H * 0.12, 1, H * 0.24, P.el === 'holy' ? '#fff0a8' : '#ff6fc8'); }
      if (P.crystal) for (var cs = 0; cs < 3; cs++) poly(x, [cx - H * 0.2 + cs * H * 0.15, ty - H * 0.25, cx - H * 0.12 + cs * H * 0.15, ty - H * 0.25, cx - H * 0.16 + cs * H * 0.15, ty - H * 0.45], cs % 2 ? '#ff6fc8' : '#b067d4');
      if (P.frost) for (var fr = 0; fr < 3; fr++) poly(x, [cx - H * 0.2 + fr * H * 0.15, ty - H * 0.25, cx - H * 0.14 + fr * H * 0.15, ty - H * 0.25, cx - H * 0.17 + fr * H * 0.15, ty - H * 0.4], '#bff8ff');
      if (P.lava && !P.metal) for (var lv = 0; lv < 5; lv++) px(x, cx - H * 0.15 + lv * H * 0.08, ty + ((lv * 7) % 5 - 2) * u * 2, i % 2 ? '#ffb24a' : '#ff8a3d');
      var hd = [cx + H * 0.12, ty - H * 0.32]; blob(x, hd[0], hd[1], H * 0.12, H * 0.1, M);
      if (P.gargoyle) { tube(x, [hd[0] - H * 0.04, hd[1] - H * 0.06], [hd[0] - H * 0.12, hd[1] - H * 0.2], 2 * u, 1, ramp('#d8ae88')); }
      rc(x, hd[0] - H * 0.02, hd[1] - u, H * 0.14, 2 * u, '#06070d'); eye(x, hd[0] + H * 0.04, hd[1] - u, P.eye, true);
      var sho = [cx + H * 0.2, ty - H * 0.15], hand = smash ? [cx + H * 0.45, ty + H * (a > 1 ? 0.38 : 0.25)] : armUp ? [cx + H * 0.3, ty - H * 0.45] : [cx + H * 0.3 + step * 2 * u, ty + H * 0.25];
      tube(x, sho, hand, H * 0.17, H * 0.15, M); blob(x, hand[0], hand[1] + H * 0.05, H * 0.12, H * 0.11, M);
      if (a > 1) dust(x, hand[0], gy - 1, 7, u, M.dk);
      blob(x, sho[0], sho[1], H * 0.12, H * 0.1, M); // shoulder boulder
    },
    brute: function (x, P, W, H, anim, i, n) {
      var u = H / 36, gy = H + 1, t = i / n * 6.283, s = Math.sin(t), walk = anim === 'walk', a = atkK(anim, i), cx = W / 2, nm = P.name || '';
      var col = /예티/.test(nm) ? '#d6dee7' : /트롤/.test(nm) ? '#3f804c' : /키클롭스/.test(nm) ? '#b77a5c' : /미노타우로스/.test(nm) ? '#4a302a' : /티폰/.test(nm) ? '#425068' : P.col;
      var M = ramp(col), MB = ramp(S().shade(col, -0.3)), ty = gy - H * 0.5 + (walk ? Math.abs(s) * u * 1.5 : 0), lean = H * 0.08;
      [[-1, MB], [1, M]].forEach(function (L, k) { var hip = [cx + L[0] * H * 0.08, ty + H * 0.18], knee = [hip[0] + (k ? s : -s) * 3 * u * (walk ? 1 : 0) + 2 * u, hip[1] + H * 0.16], foot = [knee[0], gy]; tube(x, hip, knee, H * 0.15, H * 0.13, L[1]); tube(x, knee, foot, H * 0.13, H * 0.11, L[1]); rc(x, foot[0] - H * 0.06, gy - 2 * u, H * 0.16, 2 * u, L[1].dk); });
      if (/티폰/.test(nm)) for (var sg = 0; sg < 6; sg++) blob(x, cx - H * 0.3 - sg * H * 0.06, gy - H * 0.1 - Math.sin(t + sg) * 2 * u, H * 0.08, H * 0.07, ramp('#2aa8a8'));
      tube(x, [cx - H * 0.18, ty - H * 0.1], [cx - H * 0.28, ty + H * 0.3], H * 0.13, H * 0.12, MB); blob(x, cx - H * 0.28, ty + H * 0.34, H * 0.08, H * 0.07, MB);
      blob(x, cx - H * 0.04, ty + H * 0.08, H * 0.24, H * 0.22, M, null, /예티|트롤/.test(nm) ? 6 : 0); // belly
      blob(x, cx + lean * 0.3, ty - H * 0.06, H * 0.3, H * 0.24, M, S().shade(col, 0.25), /예티|트롤/.test(nm) ? 6 : 0); // chest
      blob(x, cx + lean * 0.3 + H * 0.16, ty - H * 0.18, H * 0.14, H * 0.11, M); // shoulder hump
      if (/예티/.test(nm)) for (var f = 0; f < 10; f++) rc(x, cx - H * 0.25 + f * H * 0.05, ty - H * 0.3 + (f % 3) * u, 1, 3 * u, M.sd);
      if (/자이언트|스톤/.test(nm)) { rc(x, cx - H * 0.25, ty + H * 0.12, H * 0.5, H * 0.08, '#4a302a'); rc(x, cx - H * 0.25, ty + H * 0.12, H * 0.5, 1, '#7d5442'); }
      var hd = [cx + lean + H * 0.12, ty - H * 0.3 + (a > 0 ? H * 0.06 : 0)]; blob(x, hd[0], hd[1], H * 0.12, H * 0.11, M);
      if (/미노타우로스/.test(nm)) { tube(x, [hd[0] + H * 0.05, hd[1]], [hd[0] + H * 0.17, hd[1] + H * 0.04], H * 0.1, H * 0.08, M); tube(x, [hd[0] - H * 0.02, hd[1] - H * 0.08], [hd[0] + H * 0.12, hd[1] - H * 0.2], 3 * u, 1, ramp('#d6dee7')); tube(x, [hd[0] - H * 0.08, hd[1] - H * 0.08], [hd[0] - H * 0.2, hd[1] - H * 0.18], 3 * u, 1, ramp('#b0bccb')); rc(x, hd[0] + H * 0.15, hd[1] + H * 0.06, 2 * u, 2 * u, '#ffd36b'); }
      if (/트롤/.test(nm)) { tube(x, [hd[0] + H * 0.08, hd[1]], [hd[0] + H * 0.17, hd[1] + H * 0.05], 3 * u, 2 * u, M); px(x, hd[0] + H * 0.07, hd[1] + H * 0.07, '#f4f7fa'); }
      if (/키클롭스/.test(nm)) { rc(x, hd[0] + H * 0.02, hd[1] - H * 0.05, H * 0.08, H * 0.06, '#f4f7fa'); rc(x, hd[0] + H * 0.05, hd[1] - H * 0.04, 2 * u, 2 * u, '#141a26'); tube(x, [hd[0], hd[1] - H * 0.1], [hd[0] + H * 0.02, hd[1] - H * 0.2], 2 * u, 1, ramp('#d8ae88')); }
      else eye(x, hd[0] + H * 0.06, hd[1] - H * 0.03, P.eye, true);
      if (/예티/.test(nm)) { tube(x, [hd[0] - H * 0.05, hd[1] - H * 0.08], [hd[0] - H * 0.15, hd[1] - H * 0.2], 2 * u, 1, ramp('#7ab8ff')); }
      var club = a > 0 ? [cx + H * 0.5, ty + H * (a > 1 ? 0.32 : 0.2)] : a < 0 ? [cx + H * 0.15, ty - H * 0.5] : [cx + H * 0.32, ty + H * 0.28 + s * u];
      tube(x, [cx + H * 0.2, ty - H * 0.12], club, H * 0.14, H * 0.12, M); blob(x, club[0], club[1], H * 0.08, H * 0.07, M);
      if (/트롤|자이언트|키클롭스/.test(nm)) { var tip = [club[0] + (a > 0 ? H * 0.22 : H * 0.05), club[1] - (a > 1 ? -H * 0.14 : a > 0 ? -H * 0.05 : H * 0.3)]; tube(x, club, tip, H * 0.06, H * 0.12, ramp(/키클롭스/.test(nm) ? '#56657e' : '#624034')); }
      if (a > 1) dust(x, club[0] + H * 0.15, gy - 1, 7, u, M.dk);
    }
  };
  DRAW.chest = function (x, P, W, H, anim, i, n) {
    var u = H / 20, gy = H + 1, t = i / n * 6.283, a = atkK(anim, i), hop = anim === 'walk' ? Math.abs(Math.sin(t)) * 3 * u : 0, cx = W / 2 + a * 2 * u, WD = ramp('#7d5442'), GD = ramp('#ffb24a');
    var open = anim === 'atk' ? Math.max(0, a) * 0.9 + (a < 0 ? 0.15 : 0) : anim === 'walk' ? 0.25 + 0.15 * Math.sin(t * 2) : 0.08 + 0.06 * Math.sin(t), bw = H * 0.55, bh = H * 0.42, by = gy - bh - hop - (a > 1 ? 3 * u : 0);
    tube(x, [cx - bw * 0.5, by + bh], [cx - bw * 0.55, gy], 3 * u, 2 * u, WD); tube(x, [cx + bw * 0.5, by + bh], [cx + bw * 0.55, gy], 3 * u, 2 * u, WD);
    rc(x, cx - bw, by, bw * 2, bh, WD.b); rc(x, cx - bw, by, bw * 2, 2 * u, WD.li); rc(x, cx - bw, by + bh - 2 * u, bw * 2, 2 * u, WD.sd);
    for (var p2 = 0; p2 < 3; p2++) rc(x, cx - bw + p2 * bw * 0.66 + bw * 0.3, by, 1, bh, WD.dk); // planks
    rc(x, cx - bw, by, 3 * u, bh, GD.b); rc(x, cx + bw - 3 * u, by, 3 * u, bh, GD.b); // metal corners
    var lidY = by - H * 0.42 * open, mouth = by - lidY;
    if (mouth > 2) { rc(x, cx - bw + 2 * u, lidY + 2 * u, bw * 2 - 4 * u, mouth, '#2e0b14'); for (var tt = 0; tt < 7; tt++) { var tx = cx - bw + 4 * u + tt * (bw * 2 - 8 * u) / 6; poly(x, [tx - 1.5 * u, by, tx + 1.5 * u, by, tx, by - 3 * u], '#f4f7fa'); poly(x, [tx - 1.5 * u, lidY + 2 * u, tx + 1.5 * u, lidY + 2 * u, tx, lidY + 5 * u], '#f4f7fa'); }
      tube(x, [cx, by - 1], [cx + bw * 0.8 + a * 4 * u, by + H * 0.08], 4 * u, 3 * u, ramp('#c4323a')); eye(x, cx - bw * 0.3, lidY + mouth * 0.45, '#ffd36b', true); eye(x, cx + bw * 0.2, lidY + mouth * 0.45, '#ffd36b', true); }
    poly(x, [cx - bw - u, by - (by - lidY) * 0.2, cx + bw + u, by - (by - lidY) * 0.2, cx + bw, lidY - H * 0.14, cx - bw, lidY - H * 0.14], WD.li); // lid
    rc(x, cx - bw, lidY - H * 0.14, bw * 2, 2 * u, WD.hi); rc(x, cx - 2 * u, lidY - H * 0.04, 4 * u, 4 * u, GD.b); px(x, cx, lidY - H * 0.02, '#141a26'); // lock
  };
  // wing from a shoulder joint, flapping with the frame phase: feathered = one filled shape with a serrated trailing edge
  // (light coverts, dark primaries); membrane = skin stretched between finger bones
  function wing(x, sh, len, s, far, P, membrane) {
    var up = -0.9 + (s + 1) * 0.75, M = ramp(far ? S().shade(P.wcol || P.col, -0.25) : P.wcol || P.col), tip = [sh[0] - Math.cos(up) * len * 0.75, sh[1] - Math.sin(up) * len * 0.75];
    if (membrane) {
      for (var k = 0; k < 4; k++) {
        var an = up + k * 0.35 - 0.45, L = len * (0.75 - k * 0.1), f = [sh[0] - Math.cos(an) * L, sh[1] - Math.sin(an) * L], g = [sh[0] - Math.cos(an + 0.35) * L * 0.85, sh[1] - Math.sin(an + 0.35) * L * 0.85];
        poly(x, [sh[0], sh[1], f[0], f[1], (f[0] + g[0]) / 2 + 1, (f[1] + g[1]) / 2 + 2, g[0], g[1]], k % 2 ? M.sd : M.b); tube(x, sh, f, 2, 1, ramp(M.dk));
      }
      return;
    }
    var back = [sh[0] - Math.cos(up + 0.9) * len * 0.45, sh[1] - Math.sin(up + 0.9) * len * 0.45];
    poly(x, [sh[0], sh[1], tip[0], tip[1], back[0], back[1]], M.b);
    for (var q = 0; q <= 6; q++) { var e = [tip[0] + (back[0] - tip[0]) * q / 6, tip[1] + (back[1] - tip[1]) * q / 6]; tube(x, e, [e[0] + Math.cos(up + 1.6) * len * 0.12, e[1] + Math.sin(up + 1.6) * len * 0.12 + 1], 2, 1, q < 3 ? ramp(M.dk) : ramp(M.sd)); } // feather tips
    poly(x, [sh[0], sh[1], sh[0] + (tip[0] - sh[0]) * 0.55, sh[1] + (tip[1] - sh[1]) * 0.55, sh[0] + (back[0] - sh[0]) * 0.55, sh[1] + (back[1] - sh[1]) * 0.55], M.li); // coverts
  }
  DRAW.bird = function (x, P, W, H, anim, i, n) {
    var u = H / 20, t = i / n * 6.283, s = Math.sin(t * (P.bat || P.butterfly ? 1.5 : 1)), a = atkK(anim, i), M = ramp(P.col), cx = W / 2 + a * 3 * u, cy = H * 0.5 + Math.sin(t) * u + a * (a < 0 ? 3 : 5) * u;
    var wf = anim === 'atk' && !P.butterfly ? (a < 0 ? 1 : 0.15) : null; // wings raised, then swept back for the dive
    if (a > 0.5 && !P.butterfly) for (var sk = 0; sk < 3; sk++) rc(x, cx - H * (0.7 + sk * 0.1), cy - H * 0.15 + sk * H * 0.12, H * 0.28, 1, sk === 1 ? '#f4f7fa' : M.li); // speed streaks
    if (P.butterfly) { var WC = ramp(/플로라|페어리/.test(P.name || '') ? '#86bf68' : /코랄/.test(P.name || '') ? '#ff6fc8' : /클라우드/.test(P.name || '') ? '#d6dee7' : '#3f80e0'); [[-1, 0.7], [1, 1]].forEach(function (w) { blob(x, cx - 2 * u, cy - H * 0.3 * (0.6 + 0.5 * s * w[1]), H * 0.48, H * 0.36 * (0.5 + 0.5 * Math.abs(s)), w[1] < 1 ? ramp(WC.sd) : WC); blob(x, cx - 4 * u, cy + H * 0.12, H * 0.26, H * 0.2, w[1] < 1 ? ramp(WC.dk) : ramp(WC.li)); }); blob(x, cx, cy, H * 0.22, H * 0.1, M); blob(x, cx + H * 0.2, cy - H * 0.06, H * 0.09, H * 0.09, M); eye(x, cx + H * 0.22, cy - H * 0.08, '#141a26'); rc(x, cx + H * 0.22, cy - H * 0.3, 1, H * 0.18, M.dk); for (var g = 0; g < 3; g++) px(x, cx - H * 0.25 + g * H * 0.2, cy + H * 0.2 + ((i + g) % 4) * u, '#fff0a8'); return; }
    wing(x, [cx - H * 0.05, cy - H * 0.05], H * (P.bat ? 1.0 : 1.1), wf === null ? s : wf, true, P, P.bat);
    if (!P.bat) poly(x, [cx - H * 0.3, cy, cx - H * 0.62, cy - H * 0.08, cx - H * 0.6, cy + H * 0.12], M.sd); // tail feathers
    blob(x, cx, cy, H * (P.bat ? 0.26 : 0.4), H * (P.bat ? 0.24 : 0.26), M, P.bat ? null : S().shade(P.col, 0.3), P.bat ? 0 : 6);
    var hd = [cx + H * (P.bat ? 0.22 : 0.36), cy - H * 0.18]; blob(x, hd[0], hd[1], H * 0.17, H * 0.16, M);
    if (P.bat) { poly(x, [hd[0] - H * 0.1, hd[1] - H * 0.08, hd[0] - H * 0.02, hd[1] - H * 0.1, hd[0] - H * 0.08, hd[1] - H * 0.3], M.b); px(x, hd[0] + H * 0.08, hd[1] + H * 0.08, '#f4f7fa'); }
    else poly(x, [hd[0] + H * 0.1, hd[1] - H * 0.04, hd[0] + H * 0.28 + (a > 0 ? H * 0.04 : 0), hd[1] + H * 0.03, hd[0] + H * 0.1, hd[1] + H * 0.07], '#ffb24a');
    eye(x, hd[0] + H * 0.04, hd[1] - H * 0.04, P.eye, H > 24);
    wing(x, [cx, cy - H * 0.08], H * (P.bat ? 1.0 : 1.1), wf === null ? Math.sin(t * (P.bat ? 1.5 : 1) + 0.4) : wf, false, P, P.bat);
    if (a > 0) { tube(x, [cx + H * 0.05, cy + H * 0.15], [cx + H * 0.25, cy + H * 0.35], 2 * u, 1, ramp('#ffb24a')); px(x, cx + H * 0.27, cy + H * 0.37, '#d6dee7'); }
  };

  // ---------------- public ----------------
  var SIZE = { chest: [2, 1.6], beast: [2.4, 1.35], dragon: [2.8, 1.4], serpent: [2.8, 1.25], bird: [2.4, 1.2], bug: [2.6, 1.2], fish: [2.4, 1.1], plant: [1.8, 1.2], kraken: [1.9, 1.3], core: [2, 1.2], ghost: [1.8, 1.2], golem: [2, 1.3], brute: [2, 1.3], slime: [2, 1.45] };
  function sprite(cls, hpx, anim, idx, grade, night) {
    var P = spec(cls); P.name = cls.name;
    if (P.body === 'rig') return rigSprite(P, hpx, anim, idx, grade, night);
    var nf = NF[anim] || 6, i = ((idx % nf) + nf) % nf, H = Math.max(10, Math.round(hpx)), key = cls.name + '|' + H + anim + i + (grade >= 4 ? 'g' : '') + (night ? 'n' : '');
    if (cache[key]) return cache[key];
    var dim = SIZE[P.body] || SIZE.beast, W = Math.round(H * dim[0]) + 8, CH = Math.round(H * dim[1]) + 6, c = S().canvas(W, CH), x = c.getContext('2d');
    BLINK = (anim === 'idle' && i === 6) || anim === 'hurt'; EYEH = H;
    x.save(); x.translate(4, CH - H - 3);
    (DRAW[P.body] || DRAW.beast)(x, P, W - 8, H, anim, i, nf);
    x.restore(); BLINK = false;
    if (night || grade >= 4) { x.globalCompositeOperation = 'source-atop'; x.fillStyle = night ? 'rgba(40,16,80,0.34)' : 'rgba(255,220,120,0.14)'; x.fillRect(0, 0, W, CH); x.globalCompositeOperation = 'source-over'; }
    return keep(key, S().snap(S().outline(rimTint(c, RIM[P.el] || RIM.none))));
  }
  // humanoid monsters: the character rig with their look, scaled by whole steps when much larger than a person
  function rigSprite(P, hpx, anim, idx, grade, night) {
    var look = {}, L = P.look, k;
    look.skin = '#e0a982'; look.hair = '#24181a'; look.cloth = '#263042';
    for (k in L) look[k] = L[k];
    if (night) look.cloth = S().shade(look.cloth, -0.25);
    var ra = anim === 'atk' ? O.rig.attackAnim(look.weapon) : anim === 'hurt' ? 'hurt' : anim, A = O.rig.ANIM[ra] || O.rig.ANIM.idle, n = A.frames.length, fi = anim === 'atk' ? (idx <= 3 ? idx : Math.min(n - 1, 4 + Math.round((idx - 4) / (NF.atk - 5) * (n - 5)))) : idx % n, fr = O.rig.frame(look, ra, fi);
    var scale = Math.max(1, Math.round(hpx / (L.small ? 34 : L.big ? 40 : 46))), key = 'rig|' + P.name + scale + ra + fi + (night ? 'n' : '');
    if (cache[key]) return cache[key];
    // re-frame so the feet sit at the bottom centre like every monster sprite (rig frames anchor feet at FX, FY)
    var half = Math.max(O.rig.FX, O.rig.CW - O.rig.FX), c = S().canvas(half * 2 * scale, (O.rig.FY + 1) * scale), x = c.getContext('2d');
    x.imageSmoothingEnabled = false; x.drawImage(fr, (half - O.rig.FX) * scale, 0, fr.width * scale, fr.height * scale);
    return keep(key, c);
  }
  return { sprite: sprite, spec: spec, NF: NF };
})();
