// Page side of tools/build_ui_art.js: paints the skill icons, the menu icons and the window art pixel by pixel.
var UIART = (function () {
  var IS = ICONSHADE, N = IS.N, COLS = 32, BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  function cv(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; c.g = c.getContext('2d', { willReadFrequently: true }); return c; }
  function out(c) { return { w: c.width, h: c.height, px: Array.from(c.g.getImageData(0, 0, c.width, c.height).data) }; }
  function rgb(h) { var v = parseInt(h.slice(1), 16); return [v >> 16 & 255, v >> 8 & 255, v & 255]; }
  function hex(a) { return '#' + a.map(function (v) { return ('0' + Math.max(0, Math.min(255, Math.round(v))).toString(16)).slice(-2); }).join(''); }
  function mix(a, b, t) { a = rgb(a); b = rgb(b); return hex(a.map(function (v, i) { return v + (b[i] - v) * t; })); }
  function px(g, x, y, c) { if (c) { g.fillStyle = c; g.fillRect(x, y, 1, 1); } }

  // ---- skill icons: a lit plate in the skill's own effect colours with the shaded silhouette on it ----
  // a1, a2: diagonal light; a3 (the job's big one): rays out of the middle; passives: a calm dark plate with an engraved rim
  function plate(g, ox, oy, R, slot, seed) {
    var P = [mix(R[6], '#05060a', 0.62), mix(R[6], '#05060a', 0.3), R[6], mix(R[6], R[5], 0.45), mix(R[6], R[5], 0.85)], x, y, ps = slot[0] === 'p';
    for (y = 0; y < N; y++) for (x = 0; x < N; x++) {
      var dx = x - 11.5, dy = y - 11.5, d = Math.sqrt(dx * dx + dy * dy), b = (BAY[(y & 3) * 4 + (x & 3)] + 0.5) / 16 - 0.5, t;
      if (ps) { t = 1.7 - d * 0.1 + b * 0.8; if (Math.abs(dx) + Math.abs(dy) > 17.5) t = 0; else if (Math.abs(dx) + Math.abs(dy) > 16) t = 2.6; }
      else {
        t = 3.4 - Math.sqrt((x - 8) * (x - 8) + (y - 7) * (y - 7)) * 0.17 + b;
        if (slot === 'a3') { var an = Math.atan2(dy, dx) / 6.2832 * 12 + (seed % 7) / 7; if (((an % 1) + 1) % 1 < 0.42 && d > 4) t += 1.1; }
        else if (((x + y * (slot === 'a1' ? 1 : -1) + 96 + seed % 9) % 11) < 2) t += 0.9;
      }
      px(g, ox + x, oy + y, P[Math.max(0, Math.min(4, Math.round(t)))]);
    }
  }
  function skillIcon(g, ox, oy, A, id, RH) {
    var I = O.skillfx.info(id), slot = id.split('.')[1], ps = slot[0] === 'p', R = RH[I.el], C = I.ac === 'prism' ? RH.star : RH[I.ac] || R, seed = O.util.hash(id) >>> 0;
    plate(g, ox, oy, R, slot, seed);
    function ramp(Q) { return ps ? [mix(Q[5], '#263042', 0.4), mix(Q[4], '#425068', 0.45), mix(Q[3], '#6f7e96', 0.45), mix(Q[2], '#b0bccb', 0.4), Q[1]] : [Q[5], Q[4], Q[3], Q[2], Q[0]]; }
    IS.render(A, { mats: [ramp(R), ramp(C), ['#323e53', '#56657e', '#8d9bb0', '#d6dee7', '#f4f7fa'], ramp(R)], shiny: true, outline: mix(R[6], '#05060a', 0.75) }, g, ox, oy);
  }

  // ---- small glyphs, 12 px cells ----
  var K = { k: '#0b0e15', w: '#f4f7fa', y: '#ffd36b', o: '#ffb24a', b: '#c2662f', d: '#7d5442', r: '#ef5a45', R: '#8a1f2e', c: '#6fe4dc', t: '#17787e', s: '#8d9bb0', S: '#425068', v: '#b067d4', V: '#36195a', g: '#86bf68', G: '#2c6440', p: '#f2cfa8', i: '#24181a', u: '#3f80e0', l: '#bff8ff' };
  var MINI = {
    close: ['............', '.kk......kk.', '.kwkk..kkwk.', '..kwwkkwwk..', '...kwwwwk...', '....kwwk....', '....kwwk....', '...kwwwwk...', '..kwwkkwwk..', '.kwkk..kkwk.', '.kk......kk.', '............'],
    ptr: ['............', '...kk.......', '...kykk.....', '...kyyykk...', '...kyyyyykk.', '...kyyyyyyok', '...kyyyyyook', '...kyyyook..', '...kyook....', '...kook.....', '...kk.......', '............'],
    coin: ['............', '...kkkkkk...', '..kyyyyyok..', '.kyywwyyook.', '.kywyyyyobk.', '.kyyyyyoobk.', '.kyyyyyoobk.', '.kyyyyooobk.', '.kyyooooobk.', '..kooobbbk..', '...kkkkkk...', '............'],
    sun: ['.....kk.....', '.k..kyyk..k.', 'kykkkyykkkyk', '.kyyyyyyyyk.', '..kyywwyyk..', 'kkyywwwyyykk', 'kyyyywwyyyyk', '.kkyyyyyyokk', '..kyyyyyok..', '.kykkyokkok.', '.kk.koyk.kk.', '.....kk.....'],
    moon: ['...kkkk.....', '..kwwwk.....', '.kwwlk......', '.kwlk....k..', 'kwwlk...kwk.', 'kwwlk....k..', 'kwwllk......', 'kwwwllk..kk.', '.kwwwllkklk.', '.kkwwwwllk..', '..kkkwwkk...', '....kkk.....'],
    eclipse: ['............', '...krrrrk...', '..rrRRRRrr..', '.rrRkkkkRrr.', '.rRkkkkkkRr.', '.rRkkkkkkRr.', '.rRkkkkkkRr.', '.rRkkkkkkRr.', '.rrRkkkkRrr.', '..rrRRRRrr..', '...krrrrk...', '............'],
    meteor: ['............', '.........kk.', '.......kkyk.', '.....kkyyk..', '....kyook...', '...kyook....', '..kkook.....', '.kyyyk......', 'kywwyk......', 'kywyok......', '.kyok.......', '..kk........'],
    void: ['............', '...VVVVVV...', '..VvvvvvvV..', '.VvvVVVVvvV.', '.VvVkkkkVvV.', '.VvVkwwkVvV.', '.VvVkkwkVvV.', '.VvvVVkkVvV.', '..VvvvVVvV..', '...VVvvvVV..', '.....VVV....', '............'],
    pin: ['...kkkkk....', '..krrrrrk...', '.krwwrrrRk..', '.krwrrrrRk..', '.krrrrrrRk..', '.kRrrrrRRk..', '..kRrrRRk...', '...kRRRk....', '...kRRRk....', '....kRk.....', '....kRk.....', '.....k......'],
    up: ['............', '.....kk.....', '....kggk....', '...kggggk...', '..kggggggk..', '.kggggggGGk.', '.kkkkggGkkk.', '....kggGk...', '....kggGk...', '....kGGGk...', '....kkkkk...', '............'],
    check: ['............', '..........kk', '.........kgk', '........kggk', '.kk....kggk.', 'kggk..kggk..', 'kgggkkggGk..', '.kggggGGk...', '..kggGGk....', '...kGGk.....', '....kk......', '............'],
    lock: ['............', '....kkkk....', '...kssssk...', '..kskkkksk..', '..ksk..ksk..', '.kkkkkkkkkk.', '.kyyyyyyyok.', '.kyyykkyyok.', '.kyyykkyyok.', '.kyoookooobk', '.kkkkkkkkkk.', '............'],
    time: ['............', '.kkkkkkkkkk.', '.kddddddddk.', '.kkkkkkkkkk.', '..kwllllsk..', '...kwyysk...', '....kyok....', '....kwsk....', '...kwyosk...', '..kwyyyosk..', '.kddddddddk.', '.kkkkkkkkkk.'],
    dot: ['............', '............', '............', '....kkkk....', '...kssssk...', '...ksssSk...', '...kssSSk...', '...ksSSSk...', '....kkkk....', '............', '............', '............'],
    leaf: ['.....kkk....', '....kgggk...', '...kggggGk..', '...kggwgGk..', '..kgggwgGGk.', '..kggwggGGk.', '..kggwgGGGk.', '..kggwgGGk..', '...kgwGGGk..', '....kwGGk...', '.....kwk....', '.....kk.....'],
    snow: ['.....kk.....', '..k.kwwk.k..', '.kwkkwwkkwk.', '..kwwllwwk..', '.kkwllllwkk.', 'kwwllkkllwwk', 'kwwllkkllwwk', '.kkwllllwkk.', '..kwwllwwk..', '.kwkkwwkkwk.', '..k.kwwk.k..', '.....kk.....'],
    fall: ['............', '..k......k..', '.kok.kk.kok.', '.kookookook.', '..kooooook..', '.kobooooobk.', 'kooobooboook', '.kkoobboookk', '...kobbok...', '....kbbk....', '.....kbk....', '.....kk.....'],
    heat: ['.....kk.....', '....krrk....', '....krrrk...', '..k.krorrk..', '.krkrroorrk.', '.krrroyoorrk', '.krroyyyoork', '.krroywyoork', '.kRroywyorRk', '..kRrooorRk.', '...kRRRRRk..', '....kkkkk...']
  };

  // ---- window art ----
  function frame(w, h, f) { var c = cv(w, h), x, y; for (y = 0; y < h; y++) for (x = 0; x < w; x++) px(c.g, x, y, f(x, y, Math.min(x, w - 1 - x), Math.min(y, h - 1 - y))); return c; }
  function win() { // iron band (the hide texture shows inside), riveted brass brackets on the corners
    return frame(48, 48, function (x, y, ex, ey) {
      var e = Math.min(ex, ey), tl = ey <= ex ? y < 24 : x < 24, a = Math.max(ex, ey), s = ex + ey;
      if (s < 3) return null; if (e === 0 || s === 3) return '#07090e';
      if (a <= 12 && e <= 4 || s <= 9) { // bracket
        var arm = a >= 11 || (e === 4 && a > 5) || s === 10;
        if (a === 12 || (e === 4 && a > 5)) return '#1c100e'; if (ex >= 2 && ex <= 4 && ey >= 2 && ey <= 4) return ex === 2 && ey === 2 ? '#fff0a8' : ex === 4 || ey === 4 ? '#7d5442' : '#ffd36b';
        if (e === 1) return tl ? '#ffd36b' : '#c2662f'; if (arm) return '#7d5442'; return e === 3 ? '#8a4a24' : tl ? '#e09038' : '#b0602c';
      }
      if (e === 1) return tl ? '#8d9bb0' : '#425068'; if (e === 2) return tl ? '#56657e' : '#323e53'; if (e === 3) return '#07090e'; if (e === 4) return tl ? '#0d1018' : '#263042';
      return null;
    });
  }
  function noise(i, n, s) { return ((((i % n) * 7919 + s * 104729) ^ ((i % n) * 31 + s)) >>> 3) % 5; }
  function paper() { // a deckled sheet: its middle 32 px repeats along every side
    return frame(64, 64, function (x, y, ex, ey) {
      var side = ey <= ex ? (y < 32 ? 0 : 1) : (x < 32 ? 2 : 3), along = side < 2 ? x : y, e = Math.min(ex, ey), s = ex + ey, r = noise(along, 32, side), cut = r === 0 ? 1 : 0;
      if (s < 4) return null; var d = Math.min(e - cut, s - 4), dark = side === 1 || side === 3;
      if (d < 0) return null; if (d === 0) return '#3a2418'; if (d === 1) return dark ? '#a4764a' : '#c79a68'; if (d === 2) return dark ? '#c9a472' : '#f7e8c4'; if (d === 3) return r > 2 ? '#dcc190' : '#e6d0a0';
      return null;
    });
  }
  function grain(w, h, a, list) { return frame(w, h, function (x, y) { var n = ((x * 73856093) ^ (y * 19349663) ^ (x * y * 83492791)) >>> 0, i; for (i = 0; i < list.length; i++) if (n % list[i][1] === i) return list[i][0]; return a; }); }
  function plateBar() { // the title strip of a window: a brass-ended leather strap
    return frame(40, 18, function (x, y, ex, ey) {
      if (ex + ey < 2) return null; if (ey === 0 || ex === 0 || ex + ey === 2) return '#07090e';
      if (ex < 8) { if (ex === 7) return '#1c100e'; if (ex >= 3 && ex <= 4 && y >= 8 && y <= 9) return ex === 3 && y === 8 ? '#fff0a8' : '#7d5442'; return y === 1 ? '#ffd36b' : y < 6 ? '#e09038' : y < 12 ? '#c2662f' : y < 16 ? '#8a4a24' : '#4a302a'; }
      if (y === 1) return '#7d5442'; if (y === 16) return '#1c100e'; if (y === 3 || y === 14) return x % 4 < 2 ? '#b98a68' : '#352322'; return y < 9 ? '#4a302a' : '#3e2826';
    });
  }
  function pad() { // touch button: an eight-sided stud, see-through in the middle
    return frame(24, 24, function (x, y, ex, ey) {
      var s = ex + ey, e = Math.min(ex, ey, s - 5), tl = x + y < 23; if (s < 5) return null;
      if (e === 0) return '#07090ee0'; if (e === 1) return tl ? '#8d9bb0e0' : '#323e53e0'; if (e === 2) return tl ? '#425068e0' : '#263042e0'; return '#141a26a8';
    });
  }
  function disc(n, r, f) { return frame(n, n, function (x, y) { var c = (n - 1) / 2, d = Math.sqrt((x - c) * (x - c) + (y - c) * (y - c)); return d > r ? null : f(d, x - c, y - c); }); }
  function stick() { return disc(60, 29.6, function (d, x, y) {
    if (d > 28.4) return '#07090ed0'; if (d > 27) return x + y < 0 ? '#6f7e96c0' : '#323e53c0'; if (d > 25.6) return '#1c2433b0';
    var a = Math.min(Math.abs(x), Math.abs(y)), b = Math.max(Math.abs(x), Math.abs(y)); if (b > 17 && b < 23 && a < 23 - b) return '#ffd36bb0'; return '#0d101870'; }); }
  function knob() { return disc(24, 11.6, function (d, x, y) { if (d > 10.4) return '#07090e'; if (d > 9) return x + y < 0 ? '#ffd36b' : '#7d5442'; if (d > 7.6) return '#352322'; return x + y < -5 ? '#6f7e96' : x + y > 5 ? '#263042' : '#425068'; }); }
  function rule() { // ornament under a place name
    return frame(121, 9, function (x, y) { var a = Math.abs(x - 60), b = Math.abs(y - 4); if (a + b <= 4) return a + b === 4 ? '#1c100e' : a + b === 3 ? '#c2662f' : a + b < 2 ? '#fff0a8' : '#ffb24a';
      if ((a === 9 || a === 13) && b < 2 && a + b < 14) return b ? null : '#ffb24a'; if (b === 0 && a > 16) return a > 54 ? (a % 2 ? null : '#7d5442') : a > 40 ? '#7d5442' : '#d8ae88'; if (y === 5 && a > 16 && a < 54) return '#07090e90'; return null; });
  }
  function twice(c, k) { var d = cv(c.width * k, c.height * k); d.g.imageSmoothingEnabled = false; d.g.drawImage(c, 0, 0, d.width, d.height); return d; }
  function cursor() { // a gauntlet-blue arrow, already at 2x: browsers do not scale cursors
    var P = ['k...............', 'kk..............', 'kwk.............', 'kwwk............', 'kwwsk...........', 'kwwssk..........', 'kwwsssk.........', 'kwwssssk........', 'kwwsssssk.......', 'kwwsssSSSk......', 'kwwsskkkkkk.....', 'kwskyyk.........', 'kwk.kyok........', 'kk..kyok........', '.....kook.......', '.....kkk........'];
    var c = cv(16, 16); P.forEach(function (r, y) { for (var x = 0; x < 16; x++) px(c.g, x, y, K[r[x]]); }); return twice(c, 2);
  }

  // ---- the name of the game: drawn strokes, 8x supersampled, then lit pixel by pixel. The first ring holds a star, the last is an eclipse ----
  function logo() {
    var W = 172, H = 56, Z = 8, m = cv(W * Z, H * Z), g = m.g; g.scale(Z, Z); g.translate(5, 5); g.fillStyle = '#fff';
    function poly() { g.beginPath(); for (var i = 0; i < arguments.length; i += 2) g[i ? 'lineTo' : 'moveTo'](arguments[i], arguments[i + 1]); g.closePath(); g.fill(); }
    function bar(x0, x1, y, h, l, r) { poly(x0 - l, y + h * 0.15, x0, y - h / 2, x1, y - h / 2, x1 + r, y - h * 0.15, x1, y + h / 2, x0, y + h / 2); } // tapering to points l and r long
    function stem(x, y0, y1, w) { poly(x - w / 2 - 2.6, y0 - 1.6, x + w / 2, y0 + 0.6, x + w / 2, y1 - 1.2, x, y1 + 2.8, x - w / 2, y1 - 1.8, x - w / 2, y0 + 2.6); } // slanted head, sharpened foot
    function ring(cx, cy, rx, ry, ix, iy, ox, oy) { g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, 7); g.ellipse(cx + ox, cy + oy, ix, iy, 0, 7, 0, true); g.fill('evenodd'); }
    ring(19, 13.4, 13, 12.2, 7.4, 8, 0, 0); poly(16.6, 25, 21.4, 25, 21.4, 34, 16.6, 34); // 오
    bar(2, 80, 36, 5.2, 6, 3); // one blade runs under 오 and 르
    bar(46, 73, 3.6, 4.6, 3, 0); poly(68.4, 1.4, 74, 1.4, 74, 16, 68.4, 16); bar(47, 73, 14.6, 4.2, 0, 0); poly(47, 13, 52, 13, 52, 27, 47, 27); bar(47, 75, 25.8, 4.6, 0, 4); // 르
    poly(88, 1.6, 93.2, 1.6, 93.2, 33, 88, 33); bar(88, 103, 3.8, 4.6, 0, 4); bar(90, 102, 16.8, 4, 0, 3); bar(88, 105, 31.4, 4.8, 0, 5); bar(105, 112, 16.8, 3.8, 0, 0); stem(113.4, 1.6, 38, 4.8); stem(122.4, -1.4, 43.4, 5.2); // 테
    ring(141, 18, 12.6, 13.4, 8, 9.2, 2.6, -1.4); stem(159.4, -1.4, 43.4, 5.4); bar(160, 164, 17.6, 4.4, 0, 5); // 아
    var D = g.getImageData(0, 0, W * Z, H * Z).data, a = new Uint8Array(W * H), x, y, i, j;
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) { var n = 0; for (j = 0; j < Z; j++) for (i = 0; i < Z; i++) if (D[((y * Z + j) * W * Z + x * Z + i) * 4 + 3] > 127) n++; a[y * W + x] = n > Z * Z * 0.5 ? 1 : 0; }
    var c = cv(W, H), G = ['#fff8dc', '#fff0a8', '#ffd36b', '#ffb24a', '#e0803a', '#b0562c', '#7a3626'];
    function at(X, Y) { return X >= 0 && Y >= 0 && X < W && Y < H && a[Y * W + X]; }
    function near(X, Y, r) { for (var v = -r; v <= r; v++) for (var u = -r; u <= r; u++) if (Math.abs(u) + Math.abs(v) <= r + (r > 1 ? 1 : 0) && at(X + u, Y + v)) return true; return false; }
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      if (at(x, y)) {
        var b = (BAY[(y & 3) * 4 + (x & 3)] + 0.5) / 16, t = 1.4 + (y - 5) / 42 * 3.1 + b - 0.5;
        if (!at(x, y - 1) || !at(x - 1, y)) t -= 1.7; if (!at(x, y + 1) || !at(x + 1, y)) t += 1.5; if (at(x, y - 1) && !at(x, y - 2)) t -= 0.5;
        px(c.g, x, y, G[Math.max(0, Math.min(6, Math.round(t)))]);
      } else if (near(x, y, 1)) px(c.g, x, y, '#2a1016'); else if (near(x, y, 2) || at(x, y - 3) || at(x - 1, y - 3) || at(x - 1, y - 4)) px(c.g, x, y, '#0a070c');
    }
    [[24, 18]].forEach(function (s) { // the star in the ring
      for (var v = -5; v <= 5; v++) for (var u = -5; u <= 5; u++) { var A = Math.abs(u), B = Math.abs(v), k = A * B === 0 ? A + B <= 5 : A + B <= 2; if (k && !at(s[0] + u, s[1] + v)) px(c.g, s[0] + u, s[1] + v, A + B === 0 ? '#ffffff' : A + B <= 1 ? '#bff8ff' : A + B <= 3 ? '#6fe4dc' : '#2aa8a8'); } });
    return c;
  }

  function paint(o) {
    var A = {}, k, RH = o.RH, uiN = Object.keys(o.UI), a = cv(16 * N, Math.ceil(uiN.length / 16) * N), s = cv(COLS * N, Math.ceil(o.ids.length / COLS) * N), ui = {}, sk = {}, mi = Object.keys(MINI), m = cv(12 * mi.length, 12);
    Object.keys(o.need).forEach(function (n) { A[n] = IS.analyze(IS.raster(o.need[n], 21), {}); });
    uiN.forEach(function (n, i) {
      var r = o.UI[n], shiny = r.slice(1).indexOf('gold') >= 0 || /steel|glass|ice|teal|pink/.test(r[1]);
      IS.render(A[r[0]], { mats: r.slice(1).map(function (q) { return o.M[q]; }), shiny: shiny, outline: '#120a0e' }, a.g, i % 16 * N, Math.floor(i / 16) * N); ui[n] = i;
    });
    o.ids.forEach(function (id, i) { skillIcon(s.g, i % COLS * N, Math.floor(i / COLS) * N, A[o.skills[id]], id, RH_ALL()); if (/\.a1$/.test(id)) sk[id.split('.')[0]] = i; });
    mi.forEach(function (n, i) { MINI[n].forEach(function (r, y) { for (var x = 0; x < 12; x++) px(m.g, i * 12 + x, y, K[r[x]]); }); ui['.' + n] = i; });
    var art = { icons: a, skills: s, mini: m, win: twice(win(), 2), paper: twice(paper(), 2), sheet: grain(48, 48, '#ead6ac', [['#e2cc9e', 23], ['#f2e2bc', 29], ['#d8bf90', 97]]), hide: grain(32, 32, '#141a26', [['#171e2b', 7], ['#111622', 11]]),
      strap: twice(plateBar(), 2), pad: twice(pad(), 2), stick: stick(), knob: knob(), rule: rule(), cursor: cursor(), logo: logo() };
    UIART.last = art; for (k in art) art[k] = out(art[k]);
    return { cols: COLS, ui: ui, sk: sk, art: art };
  }
  function RH_ALL() { return RH_ALL.c || (RH_ALL.c = O.skillfx.ramps()); }
  function load(src) { return new Promise(function (ok) { var i = new Image(); i.onload = function () { ok(i); }; i.src = src; }); }
  function sheet(art) { // previews: the skill atlas and the rest
    return Promise.all(Object.keys(art).map(function (k) { return load(art[k]).then(function (i) { return [k, i]; }); })).then(function (L) {
      var I = {}; L.forEach(function (q) { I[q[0]] = q[1]; });
      var a = cv(I.skills.width * 2, I.skills.height * 2); a.g.imageSmoothingEnabled = false; a.g.drawImage(I.skills, 0, 0, a.width, a.height);
      var c = cv(1200, 1500), y = 10; c.g.fillStyle = '#3d4a3f'; c.g.fillRect(0, 0, 1200, 1500); c.g.imageSmoothingEnabled = false;
      ['logo', 'icons', 'mini', 'win', 'paper', 'strap', 'pad', 'stick', 'knob', 'rule', 'cursor'].forEach(function (k) { var i = I[k], z = /icons|stick|cursor|win|paper|strap|pad/.test(k) ? 2 : 4; if (/paper|pad|knob/.test(k)) { y -= 192; } var x = { paper: 260, pad: 560, knob: 760 }[k] || 10; if (k === 'pad' || k === 'knob') y += 0; c.g.drawImage(i, x, y, i.width * z, i.height * z); y += /paper|pad|knob/.test(k) ? 192 : Math.max(i.height * z, k === 'strap' || k === 'stick' ? 192 : 0) + 12; });
      return { skills: a.toDataURL(), ui: c.toDataURL() };
    });
  }
  return { paint: paint, sheet: sheet };
})();
