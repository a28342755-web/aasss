// Skill VFX in pixel art: charge-ups, crescent slashes, element blasts, projectiles and living zones, drawn pixel by pixel into
// a 720x405 buffer (crisp edges, Bayer-dithered alpha) in two passes. back() is the ground layer (far halves of circles and
// rings, scorch, cracks, smoke, rocks) drawn before the light map, so it is lit with the world; front() is the emissive layer
// (slashes, flames, bolts, beams, orbs, sparks) drawn after it, so it stays bright at night and feeds the bloom.
// Own code; the look follows the structure of the Sprite Fusion pixel-art VFX recipes (MIT, Hugo Duprez): colour ramps from a
// white cutting edge to a dark back, outExpo heads with smoothstep tails, stacked flash / ring / flame / smoke / spark layers.
var O = globalThis.O || (globalThis.O = {});

O.skillfx = (function () {
  var R = null, S = null, PX = 24, W = 720, H = 405, cv = null, cg = null, img = null, B = null, off = false, low = false;
  var bx0 = 1e9, by0 = 1e9, bx1 = -1, by1 = -1, AL = 1, SA = 1, CH = 0, CY = 0, HD = 0, now = 0, ST = null, POS = {};
  var E = [], P = [], GL = [], LI = [], INFO = {}, REP = {}, byId = null, DIM = { a: 0, n: 0, x: 360, y: 200 };
  var BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(function (v) { return (v + 0.5) / 16; });

  // ---------------- colour ramps: white edge (0) to dark back (last) ----------------
  var RH = {
    steel: ['#ffffff', '#eaf3ff', '#bdd3f2', '#86b4ea', '#5683cf', '#3a569f', '#232f62'],
    ki: ['#ffffff', '#fff6de', '#ffdca0', '#ffb35c', '#f0812e', '#b5511c', '#5e2810'],
    shadow: ['#ffffff', '#efe6ff', '#c8b6ee', '#9a84d6', '#6e56b4', '#46327e', '#221641'],
    jade: ['#ffffff', '#eafff4', '#b6f2d2', '#74d8ac', '#40ac84', '#2a7a5e', '#173f34'],
    arcane: ['#ffffff', '#eeeeff', '#c4c8ff', '#9198ff', '#6a64ec', '#4636b4', '#22186a'],
    fire: ['#ffffff', '#fff3b0', '#ffd65a', '#ff9a2e', '#f0561c', '#b02a16', '#5a1210'],
    ice: ['#ffffff', '#e8fcff', '#aef0ff', '#6cd2f8', '#3c9ce0', '#2a62aa', '#1a3470'],
    bolt: ['#ffffff', '#fffde2', '#fff27a', '#ffd23c', '#a88cff', '#6448d8', '#2c1e72'],
    holy: ['#ffffff', '#fffbe8', '#fff0aa', '#ffd86a', '#f2b03e', '#b87a26', '#5e3c14'],
    dark: ['#f6eeff', '#dcb8ff', '#ac7cff', '#7c4aea', '#5628b2', '#34167c', '#180a3c'],
    poison: ['#f8ffe2', '#dcff8e', '#acf052', '#70c83a', '#42992e', '#28661f', '#143614'],
    wind: ['#ffffff', '#f0fffb', '#cafff0', '#90efdc', '#5ec8b6', '#3a9286', '#22564f'],
    earth: ['#fff6e0', '#f2d8a6', '#d4ac6c', '#aa7e46', '#7e5832', '#583c24', '#2e2016'],
    void: ['#fff2ff', '#ffbcf8', '#ff70f0', '#d644e2', '#8e26ba', '#50157a', '#1e0838'],
    water: ['#ffffff', '#e2f8ff', '#a0deff', '#5cb6fa', '#2e88e2', '#1e5aaa', '#12326a'],
    blood: ['#fff2f2', '#ffb4b4', '#ff6464', '#e43636', '#aa1e2a', '#6c1022', '#360812'],
    nature: ['#fbffe8', '#dcffa6', '#ade96c', '#7cca52', '#4e9c3a', '#2e6c2a', '#183f1a'],
    flame: ['#ffffff', '#fff7c8', '#ffe27a', '#ffbe3c', '#ff8a26', '#f0561c', '#c0321a', '#7a1c14', '#421410'],
    smoke: ['#bdb4b8', '#958c94', '#6e6674', '#4c4658', '#2e2a3a'],
    hot: ['#ffffff', '#fff6b4', '#ffe274', '#ff9c36', '#ee5c22'],
    mon: ['#ffffff', '#ffd0d0', '#ff7a7a', '#e23a4a', '#a01c3a', '#5a0c26', '#2a0614'],
    gold: ['#ffffff', '#fff6c8', '#ffe070', '#f0b030', '#c07a18', '#7a4a10', '#3a2208'],
    wood: ['#f4e2bc', '#d8b884', '#a8804c', '#6e4e2c'],
    stone: ['#f2e8d8', '#cfc0a6', '#a8977c', '#827260', '#5e5244', '#3c342c', '#211c18']
  };
  function C(h) { var v = parseInt(h.slice(1), 16); return (255 << 24) | ((v & 255) << 16) | (v & 0xff00) | ((v >> 16) & 255); } // ABGR, little-endian
  var RU = {}, k0; for (k0 in RH) RU[k0] = RH[k0].map(C);
  var INK = C('#140c1c');
  // parsed element -> look; then the skill's own words (name first); then the job family
  var ELK = { '화염': 'fire', '빙결': 'ice', '번개': 'bolt', '뇌전': 'bolt', '신성': 'holy', '빛': 'holy', '암흑': 'dark', '독': 'poison', '바람': 'wind', '대지': 'earth', '공허': 'void', '물': 'water', '마력': 'arcane' };
  var TXT = [[/화염|불꽃|불길|화상|용암|태양|작열|폭염|불덩이|화구|업화|발화/, 'fire'], [/빙결|얼음|서리|냉기|혹한|눈보라|빙하|동결|빙창/, 'ice'], [/번개|전격|감전|뇌전|낙뢰|뇌격|전류|벼락/, 'bolt'],
    [/신성|성스|축복|심판|성광|빛의|성역|천상|광휘|성검/, 'holy'], [/암흑|어둠|저주|그림자|흑마|망령|사령|흑염/, 'dark'], [/맹독|독침|독성|부식|산성|독을|독무|역병|독안개/, 'poison'],
    [/바람|폭풍|돌풍|기류|회오리|질풍|선풍|태풍/, 'wind'], [/대지|바위|지진|암석|흙|지면을|땅을|낙석|암벽/, 'earth'], [/공허|차원|시공|균열|허공|심연/, 'void'],
    [/해류|파도|수압|조류|물줄기|물보라|물결|해일|수류|물방울/, 'water'], [/출혈|피의|혈|선혈|피를/, 'blood'], [/자연|덩굴|숲|꽃|나무|가시|새싹|뿌리|잎/, 'nature'], [/마력|비전|마나|룬|주문/, 'arcane']];
  var FAM = { knight: 'steel', swordsman: 'steel', lancer: 'steel', tactician: 'steel', warrior: 'ki', martial: 'ki', rogue: 'shadow', archer: 'jade', huntsman: 'jade', mage: 'arcane',
    summoner: 'arcane', academic: 'arcane', cleric: 'holy', unique: 'void', farm: 'nature', craft: 'ki', econ: 'gold', art: 'void', social: 'wind' };
  // slash presets (facing right, y down): tail angle, head angle, squash, tilt, radius scale, band scale, sweep s, trail s
  var PRE = { power: [-2.4, 0.95, 0.62, -0.35, 1, 0.42, 0.06, 0.24], sweep: [-2.7, 0.45, 0.34, -0.08, 1.35, 0.3, 0.07, 0.26], uppercut: [1.3, -1.9, 0.9, 0.25, 1, 0.4, 0.06, 0.24],
    leap: [-1.9, 1.25, 0.95, 0, 1.05, 0.46, 0.07, 0.24], flurry: [-2.2, 0.6, 0.55, 0, 0.75, 0.36, 0.045, 0.16] };
  var RUNE = [0x5ea4, 0x2bed, 0x7497, 0x5be1, 0x6b56, 0x3893, 0x7a5c, 0x4f92], NOTE = [0x6, 0x5, 0x4, 0x4, 0xc, 0xc]; // 3x5 glyph bits; a 4x6 quaver

  // ---------------- small helpers ----------------
  function oExpo(t) { return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t); }
  function oCub(t) { t = Math.min(1, Math.max(0, t)); return 1 - (1 - t) * (1 - t) * (1 - t); }
  function oBack(t) { t = Math.min(1, Math.max(0, t)) - 1; return 1 + 2.7 * t * t * t + 1.7 * t * t; }
  function smooth(t) { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function rng(seed) { var s = (seed >>> 0) || 1; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function X(x) { return Math.round(x * PX - R.cam.x); }
  function Y(y) { return Math.round(y * PX - R.cam.y); }
  function gnd(x, y) { var g = R.ground ? R.ground(x, y - 0.3) : y; return g == null || !isFinite(g) || g > y + 3 || g < y - 3 ? y : g; }
  function wrap(a) { return a - 6.2832 * Math.floor((a + 3.1416) / 6.2832); }

  // ---------------- pixel buffer ----------------
  function init() {
    if (B) return true;
    R = O.render; S = O.sprites; PX = R.PX; W = R.VW; H = R.VH;
    cv = document.createElement('canvas'); cv.width = W; cv.height = H; cg = cv.getContext('2d');
    img = cg.createImageData(W, H); B = new Uint32Array(img.data.buffer);
    return true;
  }
  function dirty(a, b, c, d) { if (a < bx0) bx0 = a; if (b < by0) by0 = b; if (c > bx1) bx1 = c; if (d > by1) by1 = d; }
  // one pixel; alpha below 1 becomes an ordered-dither pattern; CH keeps only the far (-1) or near (1) half around CY;
  // HD (thin lines, rings, stars): own alpha is a hard cut instead, as a dithered 1 px line reads as dotted noise
  function pp(x, y, c, a) {
    if (x < 0 || y < 0 || x >= W || y >= H || (CH && (y < CY ? -1 : 1) !== CH)) return;
    if (HD) { if (a < 0.4) return; a = AL; } else a *= AL;
    if (a < 1 && BAY[((y & 3) << 2) | (x & 3)] > a) return;
    B[y * W + x] = c;
  }
  function flush(cx) {
    var ax = Math.max(0, Math.floor(bx0)), ay = Math.max(0, Math.floor(by0)), bx = Math.min(W - 1, Math.ceil(bx1)), by = Math.min(H - 1, Math.ceil(by1));
    if (bx >= ax && by >= ay) {
      var w = bx - ax + 1, h = by - ay + 1;
      cg.putImageData(img, 0, 0, ax, ay, w, h); cx.drawImage(cv, ax, ay, w, h, ax, ay, w, h);
      for (var y = ay; y <= by; y++) B.fill(0, y * W + ax, y * W + bx + 1);
    }
    bx0 = by0 = 1e9; bx1 = by1 = -1;
  }
  var GR = [6, 10, 16, 24, 36, 54, 80], LR = [48, 72, 100, 140, 190]; // cached glow / light sizes (S.glow caches per colour + radius)
  function q(r, list) { for (var i = 0; i < list.length - 1; i++) if (r <= list[i]) return list[i]; return list[list.length - 1]; }
  function glow(c, r, x, y, a) { if (a > 0.06 && (!low || r > 12)) GL.push(c, q(r, GR), x, y, Math.min(0.6, a * AL * 0.5)); } // soft: stacked glows + bloom wash out to white
  function lit(c, r, x, y, k) { if (k > 0.03) LI.push(c, q(r, LR), x, y, Math.min(1, k * AL)); }
  function flushGlow(cx) {
    cx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < GL.length; i += 5) { var r = GL[i + 1]; cx.globalAlpha = GL[i + 4]; cx.drawImage(S.glow(GL[i], r), Math.round(GL[i + 2] - r), Math.round(GL[i + 3] - r)); }
    cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over'; GL.length = 0;
  }

  // ---------------- primitives (screen px) ----------------
  function blk(x, y, s, c, a) { x = Math.round(x - (s - 1) / 2); y = Math.round(y - (s - 1) / 2); dirty(x, y, x + s, y + s); for (var j = 0; j < s; j++) for (var i = 0; i < s; i++) pp(x + i, y + j, c, a); }
  function disc(x, y, r, c, a) {
    x = Math.round(x); y = Math.round(y);
    if (r < 0.75) { dirty(x, y, x, y); pp(x, y, c, a); return; }
    var ri = Math.ceil(r), rr = r * r + r * 0.6; dirty(x - ri, y - ri, x + ri, y + ri);
    for (var j = -ri; j <= ri; j++) for (var i = -ri; i <= ri; i++) if (i * i + j * j <= rr) pp(x + i, y + j, c, a);
  }
  function ell(x, y, rx, ry, c, a) { // filled ellipse
    x = Math.round(x); y = Math.round(y); ry = Math.max(1, ry); var iy = Math.ceil(ry); dirty(x - rx - 1, y - iy, x + rx + 1, y + iy);
    for (var j = -iy; j <= iy; j++) { var wi = Math.round(rx * Math.sqrt(Math.max(0, 1 - j * j / (ry * ry)))); for (var i = -wi; i <= wi; i++) pp(x + i, y + j, c, a); }
  }
  function ring(x, y, rx, ry, th, c, a) { // ellipse outline, th px thick (radially)
    if (rx < 0.75) return; x = Math.round(x); y = Math.round(y);
    var n = Math.ceil(rx * 6.4) + 8, t = Math.max(1, Math.round(th)), kk = ry / rx, s, i, an;
    dirty(x - rx - 1, y - ry - 1, x + rx + 1, y + ry + 1); HD = 1;
    for (s = 0; s < t; s++) { var r0 = rx - s, r1 = ry - s * kk; if (r0 < 0.5) break; for (i = 0; i < n; i++) { an = i / n * 6.2832; pp(Math.round(x + Math.cos(an) * r0), Math.round(y + Math.sin(an) * r1), c, a); } }
    HD = 0;
  }
  function tline(xa, ya, xb, yb, w, c, a) { // Bresenham with a w x w brush
    xa = Math.round(xa); ya = Math.round(ya); xb = Math.round(xb); yb = Math.round(yb);
    var o = (w - 1) >> 1, dx = Math.abs(xb - xa), dy = -Math.abs(yb - ya), sx = xa < xb ? 1 : -1, sy = ya < yb ? 1 : -1, er = dx + dy, n = 0, e2, i, j;
    dirty(Math.min(xa, xb) - o - 1, Math.min(ya, yb) - o - 1, Math.max(xa, xb) + w, Math.max(ya, yb) + w); HD = 1;
    for (;;) {
      if (w <= 1) pp(xa, ya, c, a); else for (j = 0; j < w; j++) for (i = 0; i < w; i++) pp(xa + i - o, ya + j - o, c, a);
      if ((xa === xb && ya === yb) || ++n > 3000) break;
      e2 = 2 * er; if (e2 >= dy) { er += dy; xa += sx; } if (e2 <= dx) { er += dx; ya += sy; }
    }
    HD = 0;
  }
  function line(xa, ya, xb, yb, c, a) { tline(xa, ya, xb, yb, 1, c, a); }
  function tri(ax, ay, bx, by, qx, qy, c, a) { // filled triangle (scanlines)
    var y0 = Math.max(0, Math.round(Math.min(ay, by, qy))), y1 = Math.min(H - 1, Math.round(Math.max(ay, by, qy))), y, xs, m, i;
    dirty(Math.min(ax, bx, qx) - 1, y0, Math.max(ax, bx, qx) + 1, y1);
    var E3 = [[ax, ay, bx, by], [bx, by, qx, qy], [qx, qy, ax, ay]];
    for (y = y0; y <= y1; y++) {
      xs = []; var yc = y + 0.5;
      for (i = 0; i < 3; i++) { var e = E3[i]; if ((e[1] <= yc && e[3] > yc) || (e[3] <= yc && e[1] > yc)) xs.push(e[0] + (yc - e[1]) / (e[3] - e[1]) * (e[2] - e[0])); }
      if (xs.length < 2) continue;
      m = Math.round(Math.min(xs[0], xs[1])); var mx = Math.round(Math.max(xs[0], xs[1]));
      for (i = m; i <= mx; i++) pp(i, y, c, a);
    }
  }
  function star(x, y, r, c, a) { // 4-point twinkle, fading toward the tips
    x = Math.round(x); y = Math.round(y); r = Math.round(r); if (r < 1) { dirty(x, y, x, y); pp(x, y, c, a); return; }
    dirty(x - r, y - r, x + r, y + r); HD = 1;
    for (var i = -r; i <= r; i++) { var f = a * Math.min(1, 1.6 * (1 - Math.abs(i) / (r + 1))); pp(x + i, y, c, f); if (i) pp(x, y + i, c, f); }
    if (r > 3) { pp(x + 1, y + 1, c, a * 0.7); pp(x - 1, y - 1, c, a * 0.7); pp(x + 1, y - 1, c, a * 0.7); pp(x - 1, y + 1, c, a * 0.7); }
    HD = 0;
  }
  function glyph(bits, w, h, x, y, c, a) { x = Math.round(x); y = Math.round(y); dirty(x, y, x + w, y + h); for (var j = 0; j < h; j++) for (var i = 0; i < w; i++) if ((bits[j] >> (w - 1 - i)) & 1) pp(x + i, y + j, c, a); }
  function rune(id, x, y, c, a) { var b = RUNE[id % RUNE.length], rows = []; for (var j = 0; j < 5; j++) rows.push((b >> (12 - j * 3)) & 7); glyph(rows, 3, 5, x - 1, y - 2, c, a); }
  // a tapered band from A to B (half-widths wa, wb); colour by distance from the axis (white core), + sh, + td toward A
  function streak(xa, ya, xb, yb, wa, wb, ru, sh, td, a) {
    var dx = xb - xa, dy = yb - ya, L2 = dx * dx + dy * dy; if (L2 < 1) return;
    var m = Math.max(wa, wb) + 1, x0 = Math.max(0, Math.floor(Math.min(xa, xb) - m)), x1 = Math.min(W - 1, Math.ceil(Math.max(xa, xb) + m)),
      y0 = Math.max(0, Math.floor(Math.min(ya, yb) - m)), y1 = Math.min(H - 1, Math.ceil(Math.max(ya, yb) + m)), il = 1 / Math.sqrt(L2), n = ru.length - 1, x, y;
    if (x1 < x0 || y1 < y0) return;
    dirty(x0, y0, x1, y1);
    for (y = y0; y <= y1; y++) for (x = x0; x <= x1; x++) {
      var px = x + 0.5 - xa, py = y + 0.5 - ya, t = (px * dx + py * dy) / L2; if (t < 0 || t > 1) continue;
      var d = Math.abs(px * dy - py * dx) * il, w = wa + (wb - wa) * t + 0.35; if (d > w) continue;
      var i = Math.floor(d / w * 3 + sh + td * (1 - t)); pp(x, y, ru[i < 0 ? 0 : i > n ? n : i], a);
    }
  }
  // a crescent: outer edge radius Rr px around (x, y); the arc runs from angle A0 (tail) to A1 (head), pt..ph (0..1) of it is
  // shown; T is the band at its widest; sq squashes it, tl tilts it, dr mirrors it, sp spins it after the squash (whirls)
  function crescent(x, y, Rr, T, A0, A1, pt, ph, sq, tl, dr, sp, ru, sh, a) {
    if (ph - pt < 0.005 || Rr < 2) return;
    x = Math.round(x); y = Math.round(y); sp = wrap(sp || 0);
    var cs = Math.cos(tl), sn = Math.sin(tl), n = ru.length - 1, span = A1 - A0, R2 = Rr * Rr, rin = Math.max(0, Rr - T - 1), r2i = rin * rin;
    var ix = Math.ceil(Rr * Math.sqrt(cs * cs + sq * sq * sn * sn)) + 1, iy = Math.ceil(Rr * Math.sqrt(sn * sn + sq * sq * cs * cs)) + 1, i, j;
    dirty(x - ix, y - iy, x + ix, y + iy);
    for (j = -iy; j <= iy; j++) {
      var yy = y + j; if (yy < 0 || yy >= H) continue;
      for (i = -ix; i <= ix; i++) {
        var lx = i * dr, u = lx * cs + j * sn, v = (j * cs - lx * sn) / sq, r2 = u * u + v * v;
        if (r2 > R2 || r2 < r2i) continue;
        var an = Math.atan2(v, u) - sp; if (an < -3.1416) an += 6.2832; else if (an > 3.1416) an -= 6.2832;
        var qq = (an - A0) / span; if (qq < pt || qq > ph) continue;
        var f = (qq - pt) / (ph - pt), w = T * (f < 0.7 ? Math.pow(f / 0.7, 0.6) : Math.pow((1 - f) / 0.3, 0.5)), dd = Rr - Math.sqrt(r2);
        if (dd > w) continue;
        var k = Math.floor(dd / (w + 1) * 3.4 + (1 - f) * 2 + sh); if (dd < 1.5 && f > 0.2) k -= 2; // the white cutting edge
        pp(x + i, yy, ru[k < 0 ? 0 : k > n ? n : k], a * (f < 0.2 ? 0.35 + f * 3.25 : 1));
      }
    }
  }
  function arcPt(e, an, rad) { var u = Math.cos(an + (e.sp || 0)) * rad, w = Math.sin(an + (e.sp || 0)) * rad * e.sq, cs = Math.cos(e.tl), sn = Math.sin(e.tl); return [(u * cs - w * sn) * e.dir, u * sn + w * cs]; }
  function boltPts(xa, ya, xb, yb, depth, jag, r) { // midpoint displacement
    var p = [xa, ya, xb, yb], d, i;
    for (d = 0; d < depth; d++) {
      var qn = [p[0], p[1]];
      for (i = 2; i < p.length; i += 2) {
        var ax = p[i - 2], ay = p[i - 1], bx = p[i], by = p[i + 1], dx = bx - ax, dy = by - ay, L = Math.sqrt(dx * dx + dy * dy) || 1, o = (r() - 0.5) * jag * L;
        qn.push((ax + bx) / 2 - dy / L * o, (ay + by) / 2 + dx / L * o, bx, by);
      }
      p = qn;
    }
    return p;
  }
  function boltDraw(p, ru, a, th) { // outline, body, white core
    var i; for (i = 2; i < p.length; i += 2) tline(p[i - 2], p[i - 1], p[i], p[i + 1], th + 2, ru[5], a);
    for (i = 2; i < p.length; i += 2) tline(p[i - 2], p[i - 1], p[i], p[i + 1], th, ru[2], a);
    for (i = 2; i < p.length; i += 2) tline(p[i - 2], p[i - 1], p[i], p[i + 1], 1, ru[0], a);
  }
  function orb(x, y, r, ru, a) { disc(x, y, r + 1.3, ru[3], a * 0.55); disc(x, y, r, ru[2], a); disc(x - r * 0.22, y - r * 0.22, r * 0.62, ru[1], a); disc(x - r * 0.3, y - r * 0.3, Math.max(0.5, r * 0.3), ru[0], a); }
  function circle(x, y, r, rot, ru, a, hot) { // a ground magic circle (flat ellipse): two rings, rotating ticks, a hexagram, glyph dots
    var ry = r * 0.32, s = hot ? 1 : 0, i, an, c, sn, t2;
    ring(x, y, r, ry, 2, ru[Math.max(0, 1 - s)], a); ring(x, y, r * 0.8, ry * 0.8, 1, ru[2 - s], a);
    for (i = 0; i < 20; i++) { an = rot + i * 0.31416; c = Math.cos(an); sn = Math.sin(an); line(x + c * r * 0.82, y + sn * ry * 0.82, x + c * r * (i % 2 ? 0.92 : 0.98), y + sn * ry * (i % 2 ? 0.92 : 0.98), ru[i % 2 ? 3 : 1], a); }
    for (t2 = 0; t2 < 2; t2++) { var b = -rot * 0.6 + t2 * 1.0472; for (i = 0; i < 3; i++) { var a0 = b + i * 2.0944, a1 = a0 + 2.0944; line(x + Math.cos(a0) * r * 0.78, y + Math.sin(a0) * ry * 0.78, x + Math.cos(a1) * r * 0.78, y + Math.sin(a1) * ry * 0.78, ru[2 - s], a * 0.85); } }
    ring(x, y, r * 0.3, ry * 0.3, 1, ru[1], a * 0.8);
    for (i = 0; i < 6; i++) { an = -rot * 0.5 + i * 1.0472; blk(x + Math.cos(an) * r * 0.9, y + Math.sin(an) * ry * 0.9, 2, ru[0], a); }
  }

  // ---------------- particles (world metres, m/s) ----------------
  function part(k, x, y, vx, vy, l, s, ru, o) {
    if (P.length >= (low ? 350 : 800)) return null;
    var p = { k: k, x: x, y: y, vx: vx, vy: vy, g: 0, dg: 0, t: 0, l: l, s: s, r: ru, c0: 0, cs: ru ? ru.length - 1 : 0, a: SA, L: 1, dl: 0, ro: Math.random() * 6.28, vr: 0, b: 0 };
    if (o) for (var key in o) p[key] = o[key];
    P.push(p); return p;
  }
  function burst(k, x, y, n, v0, v1, l, s, ru, o) { // n particles flying out in all directions (o.up biases them upward)
    for (var i = 0; i < n; i++) { var an = Math.random() * 6.2832, v = rnd(v0, v1); part(k, x, y, Math.cos(an) * v, Math.sin(an) * v - (o && o.up || 0), l * rnd(0.7, 1.2), s, ru, o); }
  }
  function step(dt) {
    var out = [], i, p, gy;
    for (i = 0; i < P.length; i++) {
      p = P[i];
      if (p.dl > 0) { p.dl -= dt; out.push(p); continue; }
      p.t += dt; if (p.t >= p.l) continue;
      if (p.dg) { var f = Math.exp(-p.dg * dt); p.vx *= f; p.vy *= f; }
      p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.ro += p.vr * dt;
      if (p.b && p.vy > 0) {
        gy = R.ground(p.x, p.y - 0.05);
        if (p.y > gy) {
          if (p.k === 'dr') { SA = p.a; burst('mo', p.x, gy - 0.02, 2, 0.6, 1.4, 0.18, 1, p.r, { c0: 1, cs: 2, g: 8, up: 1 }); continue; } // a drop splashes
          p.y = gy; p.vy = -p.vy * p.b; p.vx *= 0.55; if (Math.abs(p.vy) < 0.9) { p.vy = 0; p.g = 0; p.vx *= 0.5; }
        }
      }
      out.push(p);
    }
    P = out;
  }
  function drawPart(p) {
    var u = p.t / p.l, x = X(p.x), y = Y(p.y), ru = p.r, n = ru ? ru.length - 1 : 0, ci = ru ? Math.min(n, Math.floor(p.c0 + u * (p.cs + 0.99))) : 0, c = ru ? ru[ci] : INK,
      fa = p.a * (u > 0.65 ? 1 - (u - 0.65) / 0.35 : 1), s = p.s, i, r;
    if (x < -20 || x > W + 20 || y < -20 || y > H + 20) return;
    switch (p.k) {
      case 'sp': line(x, y, x - p.vx * 0.03 * PX, y - p.vy * 0.03 * PX, c, fa); break; // spark: a streak along its motion
      case 'mo': blk(x, y, s, c, fa); break;
      case 'em': if (Math.random() < 0.85) blk(x, y, s, c, fa); break; // embers flicker
      case 'ln': line(x, y, x - p.vx * 0.012 * PX * s, y - p.vy * 0.012 * PX * s, c, fa); break; // speed / aura line
      case 'fl': // flame: stacked discs, a lit cap up-left
        r = s * (1 - u * 0.55); disc(x, y, r, c, fa); disc(x - r * 0.25, y - r * 0.3, r * 0.62, ru[Math.max(0, ci - 2)], fa);
        if (u < 0.3) disc(x - r * 0.3, y - r * 0.4, r * 0.28, ru[0], fa); break;
      case 'pu': // smoke / dust / gas puff: shadow, body, highlight
        r = s * (0.55 + u * 0.9); disc(x + 1, y + 1, r, ru[Math.min(n, ci + 1)], fa * 0.9); disc(x, y, r * 0.9, c, fa * 0.9); disc(x - r * 0.3, y - r * 0.35, r * 0.4, ru[Math.max(0, ci - 1)], fa * 0.8); break;
      case 'sh': { var cs = Math.cos(p.ro), sn = Math.sin(p.ro); line(x - cs * s, y - sn * s, x + cs * s, y + sn * s, ru[Math.min(n, 2 + Math.floor(u * 2))], fa); blk(x + cs * s, y + sn * s, 1, ru[0], fa); pp(Math.round(x - sn), Math.round(y + cs), ru[Math.min(n, 4)], fa); break; }
      case 'ro': blk(x, y, s, ru[3], fa); blk(x - (s >> 1), y - (s >> 1), 1, ru[1], fa); if (s > 2) blk(x + (s >> 1), y + (s >> 1), 1, ru[5], fa); break;
      case 'lf': { var fl2 = Math.sin(p.t * 12 + p.ro) > 0; pp(x, y, ru[2], fa); pp(x + (fl2 ? 1 : -1), y - 1, ru[4], fa); pp(x + (fl2 ? -1 : 1), y, ru[3], fa); dirty(x - 1, y - 1, x + 1, y); break; }
      case 'dr': line(x, y, x - p.vx * 0.02 * PX, y - p.vy * 0.02 * PX, ru[3], fa); blk(x, y, 1, ru[1], fa); break;
      case 'bu': ring(x, y, s, s, 1, ru[1], fa); pp(x - 1, y - 1, ru[0], fa); break;
      case 'cr': blk(x, y, 1, ru[0], fa); for (i = 1; i <= s; i++) { pp(x + i, y, ru[1], fa); pp(x - i, y, ru[1], fa); pp(x, y - i, ru[1], fa); pp(x, y + i + 1, ru[1], fa); } dirty(x - s, y - s, x + s, y + s + 1); break;
      case 'st': star(x, y, s * (1 - u * 0.7) * (0.7 + 0.3 * Math.sin(p.t * 30 + p.ro)), c, fa); break;
      case 'ru': rune(Math.floor(p.ro * 10), x, y, c, fa * (Math.random() < 0.9 ? 1 : 0.3)); break;
      case 'no': glyph(NOTE, 4, 6, x - 2, y - 3, c, fa); break;
      case 'co': { var cw = Math.round(Math.abs(Math.cos(p.t * 14 + p.ro)) * 2); for (i = -cw; i <= cw; i++) { pp(x + i, y - 1, ru[i < 0 ? 1 : 2], fa); pp(x + i, y, ru[3], fa); pp(x + i, y + 1, ru[4], fa); } dirty(x - 2, y - 1, x + 2, y + 1); break; }
      case 'px': blk(x, y, s, c, fa); break;
      case 'wi': r = s * (0.6 + u * 0.6); disc(x + Math.sin(p.t * 9 + p.ro) * 2, y, r, c, fa * 0.85); break;
    }
  }
  function drawParts(ly) { for (var i = 0; i < P.length; i++) { var p = P[i]; if (p.L === ly && !(p.dl > 0)) drawPart(p); } }
  // one particle of an element's flavour around (x, y) m; v scales its speed
  function flavour(el, x, y, v, o) {
    var ru = RU[el] || RU.arcane, an = Math.random() * 6.2832, sp = v * rnd(0.3, 1), vx = Math.cos(an) * sp, vy = Math.sin(an) * sp;
    switch (el) {
      case 'fire': return Math.random() < 0.6 ? part('fl', x, y, vx, vy - 1.5, rnd(0.25, 0.5), rnd(2, 3.5), RU.flame, { g: -5, dg: 3, c0: 1, cs: 7 }) : part('em', x, y, vx, vy - 2, rnd(0.4, 0.8), 1, RU.flame, { g: -3, c0: 1, cs: 5 });
      case 'ice': return Math.random() < 0.5 ? part('sh', x, y, vx, vy, rnd(0.3, 0.55), 2, ru, { g: 9, vr: rnd(-12, 12) }) : part('st', x, y, vx * 0.3, vy * 0.3, rnd(0.25, 0.45), 2, ru, { c0: 0, cs: 2 });
      case 'bolt': return part('sp', x, y, vx * 2, vy * 2, rnd(0.1, 0.2), 1, ru, { dg: 6, c0: 0, cs: 3 });
      case 'holy': return Math.random() < 0.5 ? part('cr', x, y, vx * 0.3, -rnd(1, 2.5), rnd(0.4, 0.7), 2, ru, { c0: 0, cs: 2 }) : part('st', x, y, vx * 0.4, vy * 0.4 - 1, rnd(0.3, 0.5), 3, ru, { c0: 0, cs: 2 });
      case 'dark': return part('wi', x, y, vx * 0.4, -rnd(0.6, 1.6), rnd(0.4, 0.7), rnd(1.5, 2.5), ru, { c0: 2, cs: 4 });
      case 'poison': return Math.random() < 0.6 ? part('bu', x, y, vx * 0.3, -rnd(0.8, 1.8), rnd(0.35, 0.6), rnd(1, 2), ru, { c0: 1, cs: 3 }) : part('dr', x, y, vx * 0.4, vy * 0.3, rnd(0.4, 0.7), 1, ru, { g: 16, b: 1 });
      case 'wind': return part('ln', x, y, vx * 1.5, vy * 0.4, rnd(0.18, 0.3), 3, ru, { c0: 1, cs: 3 });
      case 'earth': return part('ro', x, y, vx, vy - 3, rnd(0.5, 0.9), Math.random() < 0.4 ? 3 : 2, ru, { g: 22, b: 0.35, L: 0 });
      case 'void': return part('mo', x, y, -vy, vx, rnd(0.25, 0.45), Math.random() < 0.3 ? 2 : 1, ru, { c0: 0, cs: 5, dg: 2 });
      case 'water': return part('dr', x, y, vx, vy - 3, rnd(0.4, 0.7), 1, ru, { g: 18, b: 1 });
      case 'blood': return part('dr', x, y, vx, vy - 2, rnd(0.4, 0.7), 1, ru, { g: 20, b: 1 });
      case 'nature': return part('lf', x, y, vx, vy - 1, rnd(0.5, 0.9), 1, ru, { g: 2, dg: 2 });
      case 'gold': return part('co', x, y, vx * 0.6, -rnd(3, 5), rnd(0.5, 0.8), 1, ru, { g: 16, b: 0.4 });
      default: return part(Math.random() < 0.3 ? 'st' : 'mo', x, y, vx, vy, rnd(0.25, 0.5), Math.random() < 0.3 ? 2 : 1, ru, { c0: 0, cs: 4, dg: 2 });
    }
  }

  // ---------------- per-skill look ----------------
  function info(id, weapon) {
    var key = id + '|' + (weapon === undefined ? '?' : weapon == null ? '' : weapon), I = INFO[key]; // '?': weapon unknown, no motion composed
    if (I) return I;
    if (!byId) byId = O.util.byId(O.DATA.skills);
    var s = byId[id] || { id: id, name: '', desc: '', job: '' }, fx = O.skillparse.get(s), job = O.prog.jobById[s.job] || {}, el = ELK[fx.element] || null, i;
    if (weapon !== undefined) O.motion.anims(id, weapon); // composes the motion and records the skill's archetype
    if (!el) for (i = 0; i < TXT.length; i++) if (TXT[i][0].test(s.name)) { el = TXT[i][1]; break; }
    if (!el) for (i = 0; i < TXT.length; i++) if (TXT[i][0].test(s.desc || '')) { el = TXT[i][1]; break; }
    el = el || FAM[job.family] || 'arcane';
    var a3 = /\.a3$/.test(id), mp = (fx.cost && fx.cost.MP) || 0, tier = job.tier || 1, p = 1, arch = O.motion.arch(id) || (fx.projectile ? 'shot' : fx.radius ? 'nova' : 'power'), t = s.name + ' ' + (s.desc || '');
    if (a3 || fx.radius >= 6 || mp > 25) p++;
    if (mp >= 40 || fx.cast >= 1 || (tier >= 3 && a3)) p++;
    I = INFO[key] = { id: id, el: el, ru: RU[el], rh: RH[el], arch: arch, base: O.rig.base(weapon), p: p, sc: 1 + (tier - 1) * 0.15, work: job.kind === 'special', fx: fx,
      up: /^(nova|heal|summon|rally|ward)$/.test(arch), ps: el === 'earth' ? 'rock' : /투척|던져|투창|단검|표창|부메랑|비수/.test(t) ? 'blade' : /화살|사격|저격|연사|속사|난사|석궁|활시위|궁술|화살비/.test(t) || /archer|huntsman/.test(job.family) ? 'arrow' : 'orb' };
    I.circ = !I.work && (I.up || arch === 'place' || /^(bolt|tome)$/.test(I.base)); // casters and rituals draw a circle; fighters flare an aura
    return I;
  }
  function plain(el) { var k = ELK[el] || 'steel'; return { el: k, ru: RU[k], rh: RH[k], arch: 'power', base: 'slash', p: 1, sc: 1, fx: {}, ps: 'orb' }; }

  // ---------------- effects ----------------
  function add(o) { if (o.t0 == null) o.t0 = now; if (o.al == null) o.al = SA; E.push(o); return o; }
  function who(e) { var o = e.mine ? ST.me : POS[e.id]; if (o) { e.x = o.x; e.y = o.y; e.dir = o.facing || e.dir || 1; } return o; }

  // charge-up while the skill is cast, then its release
  function fxCharge(e, a, ly) {
    who(e);
    var I = e.I, ru = I.ru, rh = I.rh, x = e.x, y = e.y, dir = e.dir, p = I.p, ch = a < e.cd, k = e.cd > 0 ? Math.min(1, a / e.cd) : 1;
    var hx = x + dir * 0.45, hy = y - (I.up ? 1.75 : 1.15), gx = X(x), gy = Y(gnd(x, y));
    if (e.circ && a < e.cd + 0.4) { // the magic circle at the feet: far half behind the caster, near half in front
      var fade = ch ? 1 : 1 - (a - e.cd) / 0.4, rr = (22 + 7 * p) * I.sc * oBack(a / 0.22) * (ch ? 1 : 1 + (a - e.cd) * 0.3);
      CH = ly ? 1 : -1; CY = gy; AL = e.al;
      circle(gx, gy, rr, a * (1.1 + 0.45 * p) * dir, ru, fade * 0.95, !ch);
      CH = 0;
      if (ly === 0) lit(rh[2], 70 + 24 * p, gx, gy - 8, 0.7 * fade); else glow(rh[2], rr * 0.9, gx, gy - 2, 0.35 * fade);
    }
    if (ly === 0) return;
    AL = e.al; SA = e.al;
    if (e.mine && p >= 3) { var af = a - e.cd, dm = ch ? (e.cd >= 0.25 ? 0.3 * oCub(k * 2) : 0) : af < 0.3 ? 0.26 * (1 - af / 0.3) : 0; if (dm > DIM.n) { DIM.n = dm; DIM.x = X(x); DIM.y = Y(y - 1); } }
    if (ch) {
      var hxs = X(hx), hys = Y(hy), r = (e.circ ? 1 + (1.6 + 0.6 * p) * oCub(k) : 0.8 + 0.8 * oCub(k)) + (Math.random() < 0.5 ? 0.5 : 0);
      orb(hxs, hys, r, ru, 1); glow(rh[3], r * 3 + 8, hxs, hys, 0.5);
      if (!e.circ) star(hxs, hys, 2 + (2 + p) * oCub(k) * (0.75 + 0.25 * Math.sin(a * 40)), ru[0], 1); // a fighter's weapon glint
      if (e.aura) aura(e, a, k, x, y, gx, gy);
      e.acc = (e.acc || 0) + ST.dt * (26 + 14 * p);
      for (; e.acc >= 1; e.acc--) { // energy converging on the hand
        var an = Math.random() * 6.2832, dd = rnd(0.9, 1.7) + p * 0.25, cs = Math.cos(an), sn = Math.sin(an);
        part(Math.random() < 0.25 ? 'st' : 'mo', hx + cs * dd, hy + sn * dd, -cs * dd / 0.3, -sn * dd / 0.3, 0.3, Math.random() < 0.3 ? 2 : 1, ru, { c0: 3, cs: -3 });
      }
      if (I.el === 'bolt' && Math.random() < 0.6) { var rb = rng(Math.random() * 1e9); boltDraw(boltPts(hxs, hys, hxs + rnd(-14, 14), hys + rnd(-14, 14), 3, 0.7, rb), ru, 0.9, 1); }
      if (p >= 2 && Math.random() < ST.dt * (10 + 8 * p)) part('ln', x + rnd(-0.45, 0.45), y - rnd(0, 1.5), 0, -rnd(3, 5), 0.3, 3 + p, ru, { c0: 1, cs: 3 }); // rising aura
      if (p >= 2) glow(rh[4], 26 + 8 * p, gx, Y(y - 0.9), 0.2 + 0.1 * Math.sin(a * 18));
    }
    if (!e.rel && !ch) { e.rel = true; release(e, hx, hy, x, y, dir); }
  }
  // a fighter's power-up: a stomp of dust, element flames licking up the body (some behind it, some in front), a lit ground
  function aura(e, a, k, x, y, gx, gy) {
    var I = e.I, ru = I.ru, p = I.p, g = gnd(x, y);
    if (!e.st) { e.st = 1; SA = e.al; add({ f: fxGRing, x: x, y: g, d: 0.4, r: 30 + 8 * p, I: I, al: e.al }); burst('pu', x, g - 0.1, 4 + p, 1.2, 3, 0.45, 4, RU.smoke, { L: 0, dg: 3, c0: 1, cs: 3 }); }
    e.acc2 = (e.acc2 || 0) + ST.dt * (24 + 18 * p) * (0.35 + 0.65 * k);
    for (; e.acc2 >= 1; e.acc2--) {
      var sd = Math.random() < 0.5 ? -1 : 1, hh = Math.random();
      part('fl', x + sd * rnd(0.15, 0.4) * (1 - hh * 0.4), g - hh * 1.5, sd * rnd(0, 0.5), -rnd(2.5, 4.5) * (0.7 + 0.3 * k), rnd(0.2, 0.34), rnd(1.5, 2.2 + 0.5 * p), ru, { c0: 1, cs: 5, dg: 2, L: Math.random() < 0.4 ? 0 : 1 });
    }
    if (p >= 3 && Math.random() < ST.dt * 14) part('sp', x + rnd(-0.5, 0.5), g - rnd(0, 0.3), rnd(-1, 1), -rnd(6, 10), 0.25, 1, ru, { c0: 0, cs: 3, dg: 3 }); // sparks shooting up
    lit(I.rh[3], 70 + 20 * p, gx, gy - 20, 0.5 * k);
  }
  function release(e, hx, hy, x, y, dir) {
    var I = e.I, ru = I.ru, p = I.p, ar = I.arch, gy = gnd(x, y), i;
    SA = e.al;
    add({ f: fxFlash, x: hx, y: hy, d: 0.24, r: 5 + 3 * p, I: I, al: e.al });
    burst('sp', hx, hy, 4 + 2 * p, 4, 9, 0.2, 1, ru, { dg: 5, c0: 0, cs: 3 });
    if (e.mine && p >= 3) { R.shake(2.5, 0.3); R.punch(0.03, 0.5, 0.18); } else if (e.mine && p >= 2) R.shake(1, 0.12);
    if (I.work) return workFx(I, hx, hy, x, gy, dir);
    switch (ar) {
      case 'heal':
        add({ f: fxPillar, x: x, y: gy, d: 0.8, w: 5 + 2 * p, h: 70 + 16 * p, I: I });
        add({ f: fxGRing, x: x, y: gy, d: 0.6, r: (40 + 10 * p) * I.sc, I: I });
        for (i = 0; i < 6 + 3 * p; i++) part(i % 2 ? 'cr' : 'st', x + rnd(-1, 1), gy - rnd(0, 1.2), 0, -rnd(1.5, 3.5), rnd(0.6, 1), 2, ru, { c0: 0, cs: 3, dl: i * 0.03 });
        break;
      case 'ward': add({ f: fxDome, x: x, y: y, d: 0.9, r: (24 + 4 * p) * I.sc, I: I }); break;
      case 'rally':
        add({ f: fxGRing, x: x, y: gy, d: 0.7, r: (60 + 14 * p) * I.sc, I: I });
        for (i = 0; i < 10 + 4 * p; i++) part(i % 3 ? 'mo' : 'st', x + rnd(-1.6, 1.6), gy - 0.1, 0, -rnd(2, 5), rnd(0.5, 0.9), i % 3 ? 2 : 3, ru, { c0: 0, cs: 4, dl: rnd(0, 0.2) });
        break;
      case 'roar':
        add({ f: fxRoar, x: x + dir * 0.2, y: y - 1.5, d: 0.5, I: I, dir: dir });
        burst('pu', x, gy - 0.1, 5, 1, 3, 0.5, 4, RU.smoke, { L: 0, dg: 3, c0: 1, cs: 3 });
        if (e.mine) R.shake(2, 0.25);
        break;
      case 'vanish':
        burst('pu', x, y - 0.8, 10 + 3 * p, 0.6, 2.4, 0.7, 5, RU.shadow, { c0: 3, cs: 3, dg: 2, up: 0.6 });
        burst('wi', x, y - 0.8, 6, 0.4, 1.4, 0.6, 2, RU.shadow, { c0: 2, cs: 4, up: 1 });
        break;
      case 'blink': {
        var d = I.fx.dash ? Math.min(12, I.fx.dash) : 5, sx0 = x - (I.fx.back ? -dir : dir) * d;
        for (i = 0; i < 18 + 4 * p; i++) part('px', sx0 + rnd(-0.35, 0.35), y - rnd(0.1, 1.8), rnd(-1, 1), -rnd(1, 3), rnd(0.3, 0.6), Math.random() < 0.4 ? 2 : 1, ru, { c0: 1, cs: 4, dg: 1 });
        for (i = 0; i < 16; i++) { var an = Math.random() * 6.2832, dd = rnd(0.8, 1.4); part('mo', x + Math.cos(an) * dd, y - 0.9 + Math.sin(an) * dd, -Math.cos(an) * dd / 0.22, -Math.sin(an) * dd / 0.22, 0.22, 2, ru, { c0: 2, cs: -2 }); }
        add({ f: fxGRing, x: x, y: gy, d: 0.4, r: 34, I: I });
        break;
      }
      case 'summon': add({ f: fxSummon, x: x + dir * 1.2, y: gnd(x + dir * 1.2, y), d: 1, I: I }); break;
      case 'place': add({ f: fxStamp, x: x + dir * 1.5, y: gnd(x + dir * 1.5, y), d: 0.7, I: I }); break;
      case 'hook': add({ f: fxChain, x: hx, y: hy, dir: dir, d: 0.42, len: 5.5, I: I }); break;
      case 'dash':
        burst('pu', x, gy - 0.1, 4, 1, 2.5, 0.45, 4, RU.smoke, { L: 0, dg: 3, c0: 1, cs: 3 });
        for (i = 0; i < 8 + 3 * p; i++) part('ln', x - dir * rnd(0, 2), y - rnd(0.2, 1.7), dir * rnd(9, 16), 0, 0.22, 4, ru, { c0: 1, cs: 3, dl: i * 0.015 });
        break;
      case 'leap':
        burst('pu', x, gy - 0.1, 6, 1.5, 3.5, 0.5, 4, RU.smoke, { L: 0, dg: 3, c0: 1, cs: 3 });
        for (i = 0; i < 8; i++) part('ln', x + rnd(-0.5, 0.5), y - rnd(0, 1.2), 0, -rnd(8, 14), 0.2, 4, ru, { c0: 1, cs: 3 });
        break;
      case 'shot': case 'barrage':
        add({ f: fxMuzzle, x: hx + dir * 0.2, y: hy, dir: dir, d: 0.18, I: I });
        break;
      default: // weapon skills: a glint on the weapon, the strike itself comes with the hit events
        for (i = 0; i < 3 + p; i++) part('st', hx + rnd(-0.3, 0.3), hy + rnd(-0.4, 0.2), 0, 0, rnd(0.15, 0.3), 3 + p, ru, { c0: 0, cs: 2, dl: i * 0.03 });
    }
  }
  // special jobs: a small flourish that says what the work is
  function workFx(I, hx, hy, x, gy, dir) {
    var ar = I.arch, i;
    if (/^(till|dig|sow|harvest|tend|rescue|carry)$/.test(ar)) { burst('ro', x + dir * 0.7, gy - 0.1, 6, 1.5, 4, 0.7, 2, RU.earth, { g: 20, b: 0.3, L: 0, up: 3 }); burst('lf', x + dir * 0.6, gy - 0.5, 6, 1, 3, 0.9, 1, RU.nature, { g: 2, dg: 2, up: 2 }); }
    else if (/^(hammer|repair|sculpt)$/.test(ar)) { burst('sp', hx + dir * 0.3, hy + 0.3, 14, 4, 11, 0.35, 1, RU.hot, { g: 18, dg: 1, c0: 0, cs: 4, up: 3 }); part('st', hx + dir * 0.3, hy + 0.3, 0, 0, 0.2, 6, RU.hot, { cs: 2 }); }
    else if (ar === 'stir') { burst('bu', hx, hy, 8, 0.4, 1.4, 0.7, 2, RU.jade, { c0: 1, cs: 3, up: 1.5 }); burst('pu', hx, hy - 0.3, 4, 0.3, 0.9, 0.8, 3, RU.smoke, { c0: 0, cs: 2, up: 1 }); }
    else if (ar === 'trade') { for (i = 0; i < 8; i++) part('co', hx, hy, rnd(-2, 2), -rnd(4, 7), rnd(0.6, 0.9), 1, RU.gold, { g: 18, b: 0.45, dl: i * 0.04 }); }
    else if (/^(play|dance|orate|guide)$/.test(ar)) { for (i = 0; i < 6; i++) part('no', hx + rnd(-0.4, 0.4), hy - 0.2, rnd(-0.8, 0.8), -rnd(1.2, 2.4), rnd(0.8, 1.2), 1, i % 2 ? RU.holy : RU.void, { c0: 1, cs: 2, dl: i * 0.08 }); }
    else if (ar === 'paint') { var pal = ['fire', 'water', 'nature', 'holy', 'void']; for (i = 0; i < 12; i++) part('dr', hx, hy, dir * rnd(1, 4), -rnd(1, 4), rnd(0.5, 0.8), 1, RU[pal[i % 5]], { g: 14, b: 1 }); }
    else if (ar === 'fish') burst('dr', x + dir * 2.5, gy - 0.1, 10, 1, 3.5, 0.6, 1, RU.water, { g: 16, b: 1, up: 3 });
    else { for (i = 0; i < 5; i++) part('ru', hx + rnd(-0.5, 0.5), hy, 0, -rnd(0.8, 1.6), rnd(0.7, 1), 1, I.ru, { c0: 1, cs: 2, dl: i * 0.06 }); }
    part('st', hx, hy, 0, 0, 0.25, 5, I.ru, { c0: 0, cs: 2 });
  }
  function fxFlash(e, a, ly) {
    if (ly !== 1) return;
    var k = a / e.d, x = X(e.x), y = Y(e.y), ru = e.I.ru, i; AL = e.al;
    if (k < 0.25) disc(x, y, e.r * (1 - k * 3) * 0.45, ru[0], 1);
    for (i = 0; i < 8; i++) { var an = i * 0.7854 + 0.39, r0 = e.r * (0.3 + 0.9 * oExpo(k)), r1 = r0 + e.r * (i % 2 ? 0.5 : 1.1) * (1 - k); tline(x + Math.cos(an) * r0, y + Math.sin(an) * r0, x + Math.cos(an) * r1, y + Math.sin(an) * r1, k < 0.35 && i % 2 === 0 ? 2 : 1, ru[i % 2 ? 2 : 0], 1 - k); }
    star(x, y, e.r * 1.6 * (1 - k), ru[0], 1); glow(e.I.rh[3], e.r * 2.5, x, y, 0.7 * (1 - k));
  }
  function fxGRing(e, a, ly) { // a flat ring racing out over the ground; far half behind the caster
    var k = a / e.d, x = X(e.x), gy = Y(e.y), r = e.r * oExpo(k * 1.4), ru = e.I.ru;
    AL = e.al; CH = ly ? 1 : -1; CY = gy;
    ring(x, gy, r, r * 0.26, Math.max(1, 3 * (1 - k)), ru[Math.min(5, 1 + Math.floor(k * 4))], 1 - smooth(k));
    if (k > 0.15) ring(x, gy, r * 0.7, r * 0.18, 1, ru[2], (1 - k) * 0.7);
    CH = 0;
    if (ly === 0) lit(e.I.rh[2], r + 20, x, gy - 6, 0.6 * (1 - k));
  }
  function fxPillar(e, a, ly) { // a column of light from the ground (or the sky)
    var k = a / e.d, x = X(e.x), gy = Y(e.y), top = e.sky ? -8 : gy - e.h, w = e.w * (k < 0.12 ? oExpo(k / 0.12) : 1 - smooth((k - 0.12) / 0.88)), ru = e.I.ru;
    if (ly === 0) { lit(e.I.rh[1], 100 + e.w * 4, x, gy - 30, 0.9 * (1 - k)); return; }
    AL = e.al;
    if (w >= 0.4) streak(x, gy, x, top, w * 1.15, w * 0.75, ru, 0.6 + k * 2, 0, 1);
    if (k < 0.5) for (var i = 0; i < 2; i++) blk(x + rnd(-w, w), rnd(top, gy), 1, ru[0], 1);
    glow(e.I.rh[1], e.w * 3.4, x, gy - 8, 1 - k); glow(e.I.rh[2], e.w * 2.6, x, (gy + Math.max(0, top)) / 2, 0.6 * (1 - k));
  }
  function fxDome(e, a, ly) { // a shield dome: rim, a diamond lattice rising from the ground, a shimmer band sweeping up
    var k = a / e.d, x = X(e.x), gy = Y(gnd(e.x, e.y)), r = e.r * (k < 0.15 ? oBack(k / 0.15) : 1), ry = r * 1.2, ru = e.I.ru, fade = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3, up = Math.min(1, k / 0.22);
    if (ly === 0) { lit(e.I.rh[2], r * 2.4, x, gy - r * 0.6, 0.7 * fade); return; }
    AL = e.al;
    var ri = Math.ceil(r), sh = gy - ry * ((a * 1.6) % 1), i, j;
    dirty(x - ri, gy - ry - 1, x + ri, gy);
    for (j = Math.floor(-ry); j <= 0; j++) {
      if (-j > ry * up * 1.05) continue;
      var yy = gy + j, wi = r * Math.sqrt(Math.max(0, 1 - j * j / (ry * ry)));
      for (i = Math.floor(-wi); i <= wi; i++) {
        var dd = Math.sqrt(i * i / (r * r) + j * j / (ry * ry)), xx = x + i;
        if (dd > 0.88) pp(xx, yy, ru[dd > 0.95 ? 1 : 2], fade);
        else if (((xx + yy + Math.round(a * 20)) & 7) === 0 || ((xx - yy) & 7) === 0) pp(xx, yy, ru[Math.abs(yy - sh) < 3 ? 0 : 3], fade * 0.7);
        else if (Math.abs(yy - sh) < 2) pp(xx, yy, ru[2], fade * 0.5);
      }
    }
    glow(e.I.rh[2], r * 1.2, x, gy - ry * 0.5, 0.35 * fade);
  }
  function fxRoar(e, a, ly) { // shock rings bursting out of the head, radial speed lines
    if (ly !== 1) return;
    var x = X(e.x), y = Y(e.y), ru = e.I.ru, i;
    AL = e.al;
    for (i = 0; i < 3; i++) { var k = (a - i * 0.08) / (e.d - 0.16); if (k < 0 || k > 1) continue; var r = 6 + 44 * oExpo(k); ring(x, y, r, r * 0.9, Math.max(1, 3 * (1 - k)), ru[1 + i + Math.floor(k * 3)], 1 - k); }
    var k2 = a / e.d;
    if (k2 < 0.6) for (i = 0; i < 12; i++) { var an = i * 0.5236 + 0.2, r0 = 18 + 50 * k2, r1 = r0 + 10 + (i % 3) * 5; line(x + Math.cos(an) * r0, y + Math.sin(an) * r0 * 0.8, x + Math.cos(an) * r1, y + Math.sin(an) * r1 * 0.8, ru[1], 1 - k2 / 0.6); }
    glow(e.I.rh[2], 40, x, y, 0.6 * (1 - k2));
  }
  function fxSummon(e, a, ly) { // a big ground circle, a beam rising out of it
    var k = a / e.d, x = X(e.x), gy = Y(e.y), ru = e.I.ru, fade = k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25, r = (34 + 6 * e.I.p) * oBack(k / 0.25);
    AL = e.al; CH = ly ? 1 : -1; CY = gy; circle(x, gy, r, a * 2.2, ru, fade, k > 0.3 && k < 0.4); CH = 0;
    if (ly === 0) { lit(e.I.rh[2], 120, x, gy - 20, 0.8 * fade); return; }
    if (k > 0.25 && k < 0.8) { var w = 6 * Math.sin((k - 0.25) / 0.55 * 3.1416); streak(x, gy, x, gy - 80, w, w * 0.4, ru, 0.5, 0, 1); }
    if (Math.random() < 0.6) part('mo', e.x + rnd(-1, 1), e.y - 0.1, 0, -rnd(2, 4), 0.5, 2, ru, { c0: 0, cs: 4 });
    glow(e.I.rh[2], 30, x, gy - 20, 0.5 * fade);
  }
  function fxStamp(e, a, ly) { // a trap / totem / zone placed: the circle slams down from bigger and fades
    var k = a / e.d, x = X(e.x), gy = Y(e.y), r = 26 * (1.5 - 0.5 * oExpo(k / 0.2)), fade = k < 0.5 ? 1 : 1 - (k - 0.5) / 0.5;
    AL = e.al; CH = ly ? 1 : -1; CY = gy; circle(x, gy, r, a * 3, e.I.ru, fade, k < 0.15); CH = 0;
    if (ly === 0) { lit(e.I.rh[2], 72, x, gy - 6, 0.6 * fade); if (!e.done) { e.done = 1; SA = e.al; burst('pu', e.x, e.y - 0.1, 4, 1, 2.5, 0.45, 3, RU.smoke, { L: 0, dg: 3, c0: 1, cs: 3 }); } }
  }
  function fxChain(e, a, ly) { // a chain shot forward and reeled back, a hook at its head
    if (ly !== 1) return;
    var k = a / e.d, ext = k < 0.3 ? oExpo(k / 0.3) : 1 - smooth((k - 0.3) / 0.7), x = X(e.x), y = Y(e.y), L = e.len * PX * ext, ru = RU.steel, i;
    AL = e.al;
    dirty(Math.min(x, x + e.dir * L) - 3, y - 4, Math.max(x, x + e.dir * L) + 3, y + 4);
    for (i = 0; i < L; i += 4) { var lx = Math.round(x + e.dir * i), ly = Math.round(y + Math.sin(i * 0.3) * (1 - ext) * 2);
      if ((i >> 2) & 1) { pp(lx - 1, ly, ru[2], 1); pp(lx + 1, ly, ru[3], 1); pp(lx, ly - 1, ru[1], 1); pp(lx, ly + 1, ru[5], 1); } // a link face-on (a ring)
      else { pp(lx - 2, ly, ru[3], 1); pp(lx - 1, ly, ru[1], 1); pp(lx, ly, ru[0], 1); pp(lx + 1, ly, ru[1], 1); pp(lx + 2, ly, ru[3], 1); } } // edge-on
    var hx = x + e.dir * L; tri(hx, y - 3, hx, y + 3, hx + e.dir * 5, y, ru[1], 1); pp(Math.round(hx + e.dir * 4), y, ru[0], 1);
    glow(e.I.rh[2], 10, hx, y, 0.6);
  }
  function fxMuzzle(e, a, ly) { // a cone of light where a shot leaves the hand
    if (ly !== 1) return;
    var k = a / e.d, x = X(e.x), y = Y(e.y), ru = e.I.ru, L = 10 + 16 * oExpo(k);
    AL = e.al;
    streak(x, y, x + e.dir * L, y, 4 * (1 - k), 0.5, ru, k * 2, 0, 1);
    ring(x, y, 4 + 10 * k, 6 + 14 * k, 1, ru[1 + Math.floor(k * 3)], 1 - k);
    glow(e.I.rh[2], 16, x, y, 1 - k);
  }
  // the crescent slash
  function fxSlash(e, a, ly) {
    if (ly !== 1) return;
    var ph, pt, hold = 0.05;
    if (a < e.sw) { ph = oExpo(a / e.sw); pt = 0; } else if (a < e.sw + hold) { ph = 1; pt = 0; } else { ph = 1; pt = smooth((a - e.sw - hold) / e.tr); }
    if (pt >= 0.98) return;
    var x = X(e.x), y = Y(e.y), T = e.T * (1 - pt * 0.55), sh = pt * 2.2, ru = e.ru;
    AL = e.al;
    if (!low) crescent(x, y, e.R * 0.82, T * 0.55, e.a0, e.a1, Math.max(0, pt - 0.04), ph * 0.9, e.sq, e.tl, e.dir, e.sp, ru, 2 + sh, 0.55); // the echo
    crescent(x, y, e.R, T, e.a0, e.a1, pt, ph, e.sq, e.tl, e.dir, e.sp, ru, sh, 1);
    if (a < e.sw + hold) { var hp = arcPt(e, e.a0 + (e.a1 - e.a0) * ph, e.R - 2); star(x + hp[0], y + hp[1], 4 + e.p, ru[0], 1); glow(e.rh[1], 14 + 5 * e.p, x + hp[0], y + hp[1], 0.8); }
    glow(e.rh[3], e.R * 1.1, x, y, 0.45 * (1 - pt));
  }
  function slashFx(x, y, dir, I, pre, R0, flip, al, spin) {
    var P8 = PRE[pre] || PRE.power, a0 = P8[0], a1 = P8[1], tl = P8[3];
    if (flip) { a0 = -a0; a1 = -a1; tl = -tl; }
    if (pre === 'flurry') { tl += rnd(-0.6, 0.6); if (Math.random() < 0.5) { var t = a0; a0 = a1; a1 = t; } }
    var Rp = R0 * PX * P8[4], e = add({ f: fxSlash, x: x, y: y, dir: dir, R: Rp, T: Rp * P8[5] * (0.9 + 0.08 * I.p), a0: a0, a1: a1, sq: P8[2], tl: tl, sp: spin || 0, sw: P8[6], tr: P8[7] + 0.03 * I.p, d: P8[6] + 0.05 + P8[7] + 0.03 * I.p,
      ru: I.ru, rh: I.rh, p: I.p, al: al });
    // sparks thrown off along the arc, tangent to the sweep
    var n = 5 + 3 * I.p, sg = a1 > a0 ? 1 : -1;
    for (var i = 0; i < n; i++) {
      var an = a0 + (a1 - a0) * rnd(0.35, 1), pt = arcPt(e, an, Rp), tg = arcPt(e, an + sg * 1.5708, 1), v = rnd(5, 11);
      part('sp', x + pt[0] / PX, y + pt[1] / PX, tg[0] * v, tg[1] * v, rnd(0.15, 0.3), 1, I.ru, { dg: 4, g: 6, c0: 0, cs: 3 });
    }
    if (I.el !== 'steel' && I.el !== 'jade' && I.el !== 'shadow') for (i = 0; i < 2 + I.p; i++) { var a2 = a0 + (a1 - a0) * Math.random(), q2 = arcPt(e, a2, Rp * 0.9); flavour(I.el, x + q2[0] / PX, y + q2[1] / PX, 2); }
    return e;
  }
  function fxSpin(e, a, ly) { // a whirl: two crescents spinning around the body, far halves behind it
    var k = a / e.d, x = X(e.x), y = Y(e.y), pt = smooth((k - 0.5) / 0.5), sp = a * 24 * e.dir;
    AL = e.al; CH = ly ? 1 : -1; CY = y;
    crescent(x, y, e.R, e.T * (1 - pt * 0.5), -2.6, 0, pt, 1, 0.36, 0, 1, sp, e.ru, pt * 2, 1);
    crescent(x, y, e.R, e.T * (1 - pt * 0.5), -2.6, 0, pt, 1, 0.36, 0, 1, sp + 3.1416, e.ru, pt * 2 + 1, 1);
    CH = 0;
    if (ly === 1) glow(e.rh[2], e.R, x, y, 0.5 * (1 - k)); else lit(e.rh[2], e.R * 2, x, y, 0.6 * (1 - k));
  }
  function fxThrust(e, a, ly) { // a piercing lance of light
    if (ly !== 1) return;
    var k = a / e.d, ext = oExpo(a / 0.06), fade = k < 0.4 ? 1 : 1 - (k - 0.4) / 0.6, x = X(e.x), y = Y(e.y), L = e.L * ext, w = e.w * fade, tip = x + e.dir * L, ru = e.ru;
    AL = e.al;
    streak(x, y, x + e.dir * L * 0.78, y, 0.6, w, ru, (1 - fade) * 2, 1.5, 1);
    streak(x + e.dir * L * 0.78, y, tip, y, w, 0.3, ru, (1 - fade) * 2, 0, 1);
    if (k < 0.5) { var rr = 3 + 12 * oExpo(k * 2); ring(tip, y, rr * 0.5, rr, 1, ru[1 + Math.floor(k * 6)], 1 - k * 2); star(tip, y, 6 + e.p * 2, ru[0], 1 - k); }
    glow(e.rh[1], 18, tip, y, fade * 0.8);
  }
  function fxFist(e, a, ly) { // a martial impact: flash, a burst star, a ring, speed lines along the blow
    if (ly !== 1) return;
    var k = a / e.d, x = X(e.x), y = Y(e.y), ru = e.ru, i;
    AL = e.al;
    if (k < 0.2) disc(x, y, 8 + 2 * e.p, ru[0], 1);
    var r = 6 + (20 + 6 * e.p) * oExpo(k * 1.5); ring(x, y, r, r, Math.max(1, 3 - k * 3), ru[1 + Math.floor(k * 4)], 1 - k);
    for (i = 0; i < 8; i++) { var an = i * 0.785 + 0.39, r0 = r * 0.5, r1 = r * (i % 2 ? 1.2 : 1.6); tline(x + Math.cos(an) * r0, y + Math.sin(an) * r0, x + Math.cos(an) * r1, y + Math.sin(an) * r1, k < 0.3 ? 2 : 1, ru[i % 2 ? 2 : 0], 1 - k); }
    for (i = 0; i < 4; i++) line(x - e.dir * (10 + i * 4), y - 8 + i * 5, x - e.dir * (26 + i * 6 + 20 * k), y - 8 + i * 5, ru[2], (1 - k) * 0.8);
    glow(e.rh[1], 24 + 6 * e.p, x, y, 1 - k);
  }
  function fxBeam(e, a, ly) { // a line spell: a beam from the hand to the end of its reach
    if (ly === 0) { lit(e.rh[2], 140, X(e.x + e.dir * e.L / 2), Y(e.y), 0.8 * (1 - a / e.d)); return; }
    var k = a / e.d, x = X(e.x), y = Y(e.y), w = e.w * (k < 0.15 ? oExpo(k / 0.15) : 1 - smooth((k - 0.15) / 0.85)) + (Math.random() < 0.5 ? 0.6 : 0), end = x + e.dir * e.L * PX * oExpo(a / 0.05), ru = e.ru;
    AL = e.al;
    if (w > 0.3) streak(x, y, end, y, w * 0.6, w, ru, k * 2.5, 0.5, 1);
    if (e.arrow) tri(end, y - 3, end, y + 3, end + e.dir * 6, y, ru[0], 1 - k);
    star(end, y, 5 + 2 * e.p, ru[0], 1 - k); star(x, y, 4, ru[0], 1 - k);
    glow(e.rh[1], 16 + 4 * e.p, end, y, 1 - k); glow(e.rh[2], 14, x, y, 1 - k);
  }
  function fxImpact(e, a, ly) { // a ground slam: cracks (lit), a flat shockwave, an air ring, a flash
    var k = a / e.d, x = X(e.x), gy = Y(e.y), ru = e.ru, i, j;
    AL = e.al;
    if (ly === 0) {
      var ck = Math.min(1, a / 0.08), cf = k < 0.55 ? 1 : 1 - (k - 0.55) / 0.45;
      for (i = 0; i < e.cr.length; i++) { var c = e.cr[i], m = Math.max(1, Math.round(c.length / 2 * ck)); for (j = 1; j < m; j++) { line(x + c[(j - 1) * 2], gy + c[(j - 1) * 2 + 1], x + c[j * 2], gy + c[j * 2 + 1], INK, cf); line(x + c[(j - 1) * 2], gy + c[(j - 1) * 2 + 1] + 1, x + c[j * 2], gy + c[j * 2 + 1] + 1, ru[4], cf * 0.6); } }
      CH = -1; CY = gy; var r0 = e.r * oExpo(k * 1.6); ring(x, gy, r0, r0 * 0.22, Math.max(1, 3 * (1 - k)), ru[1 + Math.floor(k * 4)], 1 - k); CH = 0;
      lit(e.rh[2], e.r + 40, x, gy - 10, 0.8 * (1 - k)); return;
    }
    CH = 1; CY = gy; var r1 = e.r * oExpo(k * 1.6); ring(x, gy, r1, r1 * 0.22, Math.max(1, 3 * (1 - k)), ru[1 + Math.floor(k * 4)], 1 - k); CH = 0;
    var ra = 4 + 28 * oExpo(k * 2); ring(x, gy - 6, ra, ra * 0.7, Math.max(1, 2 - k * 2), ru[2], 1 - k * 1.4);
    if (k < 0.12) ell(x, gy - 2, 14 + 4 * e.p, 4, ru[0], 1);
    glow(e.rh[1], 30 + 6 * e.p, x, gy - 6, 1 - k);
  }
  function impact(x, gy, I, rpx, al) { // spawns a ground slam
    var r = rng(Math.random() * 1e9), cr = [], i, j;
    for (i = 0; i < 4 + I.p; i++) { var dr = i % 2 ? 1 : -1, cx = 0, cy = 0, pts = [0, 0]; for (j = 0; j < 5; j++) { cx += dr * (4 + r() * 7); cy += (r() - 0.5) * 3; pts.push(Math.round(cx), Math.round(cy)); } cr.push(pts); }
    add({ f: fxImpact, x: x, y: gy, d: 0.6 + 0.1 * I.p, r: rpx, cr: cr, ru: I.ru, rh: I.rh, p: I.p, al: al });
    SA = al;
    for (i = 0; i < 6 + 3 * I.p; i++) part('ro', x + rnd(-0.4, 0.4), gy - 0.1, rnd(-5, 5), -rnd(4, 9), rnd(0.6, 1), Math.random() < 0.4 ? 3 : 2, RU.earth, { g: 24, b: 0.35, L: 0 });
    for (i = 0; i < 6; i++) { var s = i % 2 ? 1 : -1; part('pu', x + s * rnd(0.2, 0.8), gy - 0.15, s * rnd(2, 5), -rnd(0, 0.6), rnd(0.45, 0.7), rnd(3, 5), RU.smoke, { L: 0, dg: 3, c0: 0, cs: 3 }); }
    burst('sp', x, gy - 0.3, 6 + 2 * I.p, 4, 10, 0.25, 1, RU.hot, { g: 14, dg: 2, c0: 0, cs: 4, up: 3 });
  }

  // element blasts: a shared flash / air ring / ground ring, then the element's own show
  function fxBlast(e, a, ly) {
    var k = a / e.d, x = X(e.x), y = Y(e.y), gy = Y(e.gy), c = e.c, ru = e.ru, i, j;
    AL = e.al; SA = e.al;
    // the full area as a flat ring on the ground
    CH = ly ? 1 : -1; CY = gy; var rg = e.r * PX * oExpo(k * 1.5); ring(x, gy, rg, rg * 0.24, Math.max(1, 3 * (1 - k)), ru[2 + Math.floor(k * 4)], (1 - smooth(k)) * 0.9); CH = 0;
    if (ly === 0) {
      lit(e.rh[2], c * 3 + 40, x, y, 1 - smooth(k));
      if (e.el === 'fire' || e.el === 'dark' || e.el === 'void') { var sf = k < 0.5 ? 0.5 : 0.5 * (1 - (k - 0.5) / 0.5); ell(x, gy, c * 1.2, 3 + c * 0.12, INK, sf); } // scorch
      if (e.el === 'poison' && k > 0.1) ell(x, gy, c * 1.4 * oExpo(k * 3), 2 + c * 0.1, ru[5], 0.6 * (1 - smooth(k))); // puddle
      return;
    }
    if (k < 0.05) disc(x, y, c * 0.35, ru[0], 1);
    var ra = c * (0.6 + 1.4 * oExpo(k * 2.5)); if (k < 0.5) ring(x, y, ra, ra * 0.85, Math.max(1, 3 - k * 6), ru[2 + Math.floor(k * 6)], 1 - k * 2);
    glow(e.rh[3], c * 1.3, x, y, 0.7 * (1 - smooth(k * 1.5))); glow(e.rh[4], c * 2, x, y, 0.4 * (1 - smooth(k)));
    var r = rng(e.seed + Math.floor(a * 30)); // re-randomised 30 times a second: crackle and flicker
    switch (e.el) {
      case 'fire': puffs(e, a, x, y, c, RU.flame, 0.62, 4, 0.6); break;
      case 'poison': puffs(e, a, x, y + c * 0.3, c * 1.1, RU.poison, 0.9, 2, 0.15); break;
      case 'ice': iceSpikes(e, a, x, gy, ru, RU.ice); if (k < 0.3) star(x, y, c * (1 - k / 0.3), ru[0], 1); break;
      case 'earth': iceSpikes(e, a, x, gy, ru, RU.stone); break;
      case 'nature': iceSpikes(e, a, x, gy, ru, RU.nature); break;
      case 'bolt': {
        var top = Math.max(-6, gy - 300), fl = [1, 0.55, 0.95, 0.4, 0.7, 0, 0.9, 0.5][Math.floor(a / 0.034)] || 0;
        if (fl > 0 && (e.p > 1 || a < 0.17)) { var bp = boltPts(x + (r() - 0.5) * 30, top, x, gy - 2, 6, 0.55, r); boltDraw(bp, ru, fl, 2 + (e.p > 2 ? 1 : 0));
          for (i = 0; i < 2; i++) { var fi2 = 4 + Math.floor(r() * (bp.length / 2 - 8)) * 2; boltDraw(boltPts(bp[fi2], bp[fi2 + 1], bp[fi2] + (r() - 0.5) * 60, bp[fi2 + 1] + 30 + r() * 30, 4, 0.6, r), ru, fl * 0.8, 1); } }
        if (a < 0.3) for (i = 0; i < 7; i++) { var an = i * 0.8976 + r(), L = c * (0.6 + r() * 0.7); boltDraw(boltPts(x, y, x + Math.cos(an) * L, y + Math.sin(an) * L * 0.8, 3, 0.7, r), ru, 1 - a / 0.3, 1); }
        if (a < 0.45) for (i = 0; i < 2 + e.p; i++) { var cx2 = x + (r() - 0.5) * Math.min(e.r * PX * 2, 160); boltDraw(boltPts(cx2, gy - 1, cx2 + (r() - 0.5) * 30, gy - 1 - r() * 6, 3, 0.8, r), ru, 0.8 * (1 - a / 0.45), 1); }
        break;
      }
      case 'holy': {
        var w = (8 + 3 * e.p) * (k < 0.1 ? oExpo(k / 0.1) : 1 - smooth((k - 0.1) / 0.6)); if (w > 0.4) streak(x, gy, x, -8, w * 1.2, w * 0.8, ru, k * 2, 0, 1);
        if (k < 0.7) for (i = 0; i < 10; i++) { var an2 = i * 0.628 + a * 1.5, r0 = c * 0.5, r1 = c * (i % 2 ? 1.4 : 2.1) * oExpo(k * 3); line(x + Math.cos(an2) * r0, y + Math.sin(an2) * r0, x + Math.cos(an2) * r1, y + Math.sin(an2) * r1, ru[i % 2 ? 2 : 1], 1 - k / 0.7); }
        break;
      }
      case 'dark': case 'void': {
        if (k < 0.18) { var ri = c * 2 * (1 - k / 0.18); ring(x, y, ri, ri * 0.85, 2, ru[2], 1); }
        else {
          var k2 = (k - 0.18) / 0.82, rs = c * (k2 < 0.25 ? oBack(k2 / 0.25) : 1 - smooth((k2 - 0.4) / 0.6)) * 0.9;
          if (rs > 1) { disc(x, y, rs + 2, ru[1], 1); disc(x, y, rs, e.el === 'void' ? ru[6] : INK, 1); ring(x, y, rs, rs, 1, ru[2], 1); }
          for (i = 0; i < 7; i++) { var an3 = i * 0.8976 + e.seed % 7, pts = [], L3 = c * (1 + 0.7 * ((i * 37) % 5) / 5) * smooth(k2 * 2.5) * (1 - smooth((k2 - 0.6) / 0.4));
            for (j = 0; j <= 6; j++) { var rr = rs + L3 * j / 6, wob = Math.sin(j * 1.3 + a * 14 + i) * 3; pts.push(x + Math.cos(an3) * rr - Math.sin(an3) * wob, y + Math.sin(an3) * rr * 0.8 + Math.cos(an3) * wob); }
            for (j = 2; j < pts.length; j += 2) tline(pts[j - 2], pts[j - 1], pts[j], pts[j + 1], j < 6 ? 2 : 1, ru[j < 6 ? 3 : 2], 1); }
          if (e.el === 'void' && k2 < 0.8) boltDraw(boltPts(x + 2, y - c * 1.6, x - 2, y + c * 0.8, 4, 0.5, rng(e.seed)), [ru[0], ru[0], ru[1], ru[2], ru[3], INK, INK], 1, 2);
        }
        break;
      }
      case 'wind': { // a whirlwind: solid arcs spinning up a funnel that widens to the top; front arcs bright and thick, back ones dark
        var fw = 1 - smooth((k - 0.55) / 0.45);
        if (fw > 0.05) for (i = 0; i < 7; i++) {
          var lv = i / 6, rx = c * (0.3 + lv * 1.1) * oExpo(k * 3), ry2 = Math.max(2, rx * 0.28), cyl = y + c * 0.7 - lv * c * 2, rot = a * (15 - lv * 5) + i * 1.3;
          for (j = 0; j < 2; j++) { var s0 = rot + j * 3.1416, px0 = null, py0 = 0;
            for (var t2 = 0; t2 <= 1.71; t2 += 0.19) { var an4 = s0 + t2, qx = x + Math.cos(an4) * rx, qy = cyl + Math.sin(an4) * ry2, fr = Math.sin(an4) > 0;
              if (px0 !== null) tline(px0, py0, qx, qy, fr && t2 < 1.2 ? 2 : 1, ru[fr ? 1 + (i % 2) : 3 + (i % 2)], fw);
              px0 = qx; py0 = qy; } }
        }
        break;
      }
      case 'water': {
        var hgt = c * 2.2 * Math.sin(Math.min(1, k * 2.2) * 3.1416); if (hgt > 1) streak(x, gy, x, gy - hgt, 5 + e.p, 2, ru, 0.5, 0, 1);
        for (i = 0; i < 3; i++) { var kr = (k - i * 0.12) / 0.6; if (kr > 0 && kr < 1) { var rw = c * (0.5 + 1.5 * kr); CH = 1; CY = gy; ring(x, gy, rw, rw * 0.22, 1, ru[1 + i], 1 - kr); CH = 0; } }
        break;
      }
      case 'arcane': default: {
        if (k < 0.6) for (i = 0; i < 8; i++) { var an5 = i * 0.7854 + a * 2, L5 = c * (i % 2 ? 1.1 : 1.9) * oExpo(k * 4) * (1 - k / 0.6); line(x, y, x + Math.cos(an5) * L5, y + Math.sin(an5) * L5, ru[i % 2 ? 2 : 0], 1); }
        if (e.el === 'ki' && k < 0.4) { var rk = c * 0.8 * (1 - k / 0.4); disc(x, y, rk, ru[3], 1); disc(x, y - rk * 0.2, rk * 0.6, ru[1], 1); }
      }
    }
  }
  // a cloud of overlapping puffs: each swells (speed sw), cools down the ramp over part pl of the blast and rises by rise x size;
  // outer puffs first, so the hot centre sits on top
  function puffs(e, a, x, y, c, ra, pl, sw, rise) {
    var rf = rng(e.seed), pf = [], n = ra.length - 1, i;
    for (i = 0; i < 9; i++) pf.push([rf() * 6.2832, i ? 0.3 + 0.7 * rf() : 0, 0.4 + 0.3 * rf(), rf() * 0.05]);
    pf.sort(function (u, v) { return v[1] - u[1]; });
    for (i = 0; i < pf.length; i++) {
      var f = pf[i], kk = (a - f[3]) / (e.d * pl); if (kk < 0 || kk > 1) continue;
      var gr = oExpo(kk * sw), px2 = x + Math.cos(f[0]) * f[1] * c * 0.75 * gr, py2 = y + Math.sin(f[0]) * f[1] * c * 0.55 * gr - c * rise * kk * kk,
        rad = c * f[2] * gr * (1 - 0.75 * smooth((kk - 0.45) / 0.55)), ci = Math.min(n - 1, Math.floor(1 + kk * (n - 1.5) + f[1] * 1.5));
      if (rad < 0.8) continue;
      disc(px2, py2, rad, ra[Math.min(n, ci + 1)], 1); disc(px2 - rad * 0.15, py2 - rad * 0.2, rad * 0.74, ra[ci], 1);
      if (ci < n - 2) disc(px2 - rad * 0.28, py2 - rad * 0.36, rad * 0.38, ra[Math.max(0, ci - 2)], 1);
    }
  }
  function iceSpikes(e, a, x, gy, ru, rr) { // spikes punch up from the ground, hold, then shatter
    var i;
    for (i = 0; i < e.sp.length; i++) {
      var s = e.sp[i], t = a - s.dl; if (t < 0) continue;
      var h = s.h * oBack(t / 0.1), x0 = x + s.x;
      if (a > e.d * 0.6) { if (!s.gone) { s.gone = 1; SA = e.al; for (var j = 0; j < 3; j++) part(e.el === 'earth' ? 'ro' : 'sh', e.x + s.x / PX, e.gy - s.h / PX * rnd(0.2, 0.8), rnd(-3, 3), -rnd(2, 6), rnd(0.4, 0.7), 2, rr, { g: 20, b: e.el === 'earth' ? 0.35 : 0, vr: rnd(-10, 10), L: e.el === 'earth' ? 0 : 1 }); } continue; }
      var tip = x0 + s.lean;
      if (e.el === 'earth') { // a rock pillar: two faces, a flat lit top, a crack
        var tw = s.w * 0.5, ty = gy - h, pk = ty - s.w * 0.6, pkx = tip + (s.x < 0 ? -tw * 0.4 : tw * 0.4); // a broken top: one corner juts up
        tri(x0 - s.w - 1, gy + 1, x0 + s.w + 1, gy + 1, tip, ty - 1, rr[6], 1); // dark rim
        tri(x0 - s.w, gy, x0, gy, tip, ty, rr[2], 1); tri(x0 - s.w, gy, tip - tw, ty, tip, ty, rr[2], 1);
        tri(x0, gy, x0 + s.w, gy, tip, ty, rr[4], 1); tri(x0 + s.w, gy, tip + tw, ty, tip, ty, rr[4], 1);
        tri(tip - tw, ty, tip + tw, ty, pkx, pk, rr[1], 1); line(tip - tw, ty, pkx, pk, rr[0], 1); line(x0 - s.w, gy, tip - tw, ty, rr[1], 1);
        line(tip - 1, ty + h * 0.3, tip + 1, ty + h * 0.55, rr[6], 1); line(tip + 1, ty + h * 0.55, tip, ty + h * 0.75, rr[6], 1); continue;
      }
      tri(x0 - s.w, gy, x0, gy, tip, gy - h, rr[1], 1); tri(x0, gy, x0 + s.w, gy, tip, gy - h, rr[3], 1);
      line(x0 - s.w, gy, tip, gy - h, rr[0], 1);
    }
  }
  function blast(x, y, r, I, al, big) { // spawns an element blast centred at (x, y) m with area radius r m
    var gy = gnd(x, y + 0.6), c = Math.round((14 + 8 * I.p) * I.sc * (big ? 1 : 0.55)), el = I.el, ru = I.ru, i, seed = Math.floor(Math.random() * 1e9);
    y = Math.min(y, gy - c / PX * 0.8); // the core sits on the ground, not in it
    var e = add({ f: fxBlast, x: x, y: y, gy: gy, r: r, c: c, el: el, ru: ru, rh: I.rh, p: I.p, d: el === 'bolt' ? 0.55 : el === 'wind' ? 0.75 : 0.65 + 0.1 * I.p, seed: seed, al: al, sp: [] });
    SA = al;
    if (el === 'ice' || el === 'earth' || el === 'nature') { // the spikes, spread over the shown core and staggered outward
      var n = el === 'earth' ? 3 + I.p : 4 + 2 * I.p, spr = Math.min(r * PX, c * 2.4);
      for (i = 0; i < n; i++) { var sx0 = (i / (n - 1) - 0.5) * 2 * spr + rnd(-4, 4), far = Math.abs(sx0) / (spr || 1);
        e.sp.push({ x: sx0, h: (el === 'nature' ? 16 : el === 'earth' ? 12 + 6 * I.p : 14 + 8 * I.p) * (1 - far * 0.55) * rnd(0.7, 1.25), w: el === 'nature' ? 2 : el === 'earth' ? 5 + I.p : 3 + (I.p > 1 ? 1 : 0), lean: sx0 * (el === 'earth' ? 0.12 : 0.25), dl: far * 0.12 }); }
    }
    var ctr = function (k, n2, v0, v1, l, s, rr, o) { burst(k, x, y, n2, v0, v1, l, s, rr, o); };
    switch (el) {
      case 'fire':
        ctr('fl', 10 + 6 * I.p, 2, 6, 0.5, 3 + I.p, RU.flame, { g: -6, dg: 4, c0: 1, cs: 7 });
        ctr('em', 8 + 5 * I.p, 3, 9, 0.7, 1, RU.flame, { g: -2, dg: 1.5, c0: 1, cs: 5 });
        for (i = 0; i < 4 + 2 * I.p; i++) part('pu', x + rnd(-0.6, 0.6), y + rnd(-0.4, 0.2), rnd(-0.6, 0.6), -rnd(0.5, 1.2), rnd(0.8, 1.3), rnd(4, 7), RU.smoke, { L: 0, dl: rnd(0.12, 0.25), c0: 1, cs: 3, dg: 1 });
        break;
      case 'ice': ctr('sh', 8 + 4 * I.p, 3, 8, 0.5, 2, ru, { g: 14, vr: 12 }); ctr('st', 5, 0.5, 2, 0.5, 2, ru, { c0: 0, cs: 2 }); break;
      case 'bolt': ctr('sp', 10 + 5 * I.p, 6, 14, 0.25, 1, ru, { dg: 4, g: 10, c0: 0, cs: 3, up: 2 }); break;
      case 'holy': for (i = 0; i < 8 + 3 * I.p; i++) part(i % 2 ? 'cr' : 'st', x + rnd(-1, 1), gy - rnd(0, 0.6), rnd(-0.5, 0.5), -rnd(2, 4), rnd(0.6, 1), i % 2 ? 2 : 3, ru, { c0: 0, cs: 3, dl: rnd(0, 0.2) }); break;
      case 'dark':
        for (i = 0; i < 14; i++) { var an = Math.random() * 6.2832, dd = rnd(1.2, 2.2); part('mo', x + Math.cos(an) * dd, y + Math.sin(an) * dd, -Math.cos(an) * dd / 0.18, -Math.sin(an) * dd / 0.18, 0.18, 2, ru, { c0: 2, cs: -2 }); }
        ctr('wi', 8 + 3 * I.p, 0.5, 2, 0.8, 2, ru, { c0: 2, cs: 4, up: 1, dl: 0.15 });
        break;
      case 'void': for (i = 0; i < 18; i++) { var an2 = Math.random() * 6.2832, d2 = rnd(1, 2.2); part('mo', x + Math.cos(an2) * d2, y + Math.sin(an2) * d2, -Math.sin(an2) * 6 - Math.cos(an2) * 4, Math.cos(an2) * 6 - Math.sin(an2) * 4, 0.4, Math.random() < 0.3 ? 2 : 1, ru, { c0: 0, cs: 5 }); } break;
      case 'poison':
        for (i = 0; i < 8 + 3 * I.p; i++) part('pu', x + rnd(-0.8, 0.8), y + rnd(-0.3, 0.4), rnd(-1.5, 1.5), -rnd(0.2, 0.8), rnd(0.8, 1.2), rnd(4, 7), RU.poison, { c0: 2, cs: 4, dg: 2 });
        ctr('bu', 8, 0.5, 2, 0.8, 2, ru, { c0: 1, cs: 3, up: 1.2 }); ctr('dr', 6, 2, 5, 0.6, 1, ru, { g: 16, b: 1, up: 3 });
        break;
      case 'wind': for (i = 0; i < 14; i++) { var a3 = Math.random() * 6.2832; part('lf', x + Math.cos(a3), y + rnd(-1, 0.6), -Math.sin(a3) * 6, -rnd(2, 5), rnd(0.5, 0.8), 1, RU.nature, { dg: 1 }); part('ln', x + rnd(-1, 1), y + rnd(-1, 0.6), (Math.random() < 0.5 ? -1 : 1) * rnd(8, 14), 0, 0.2, 4, ru, { c0: 1, cs: 3, dl: rnd(0, 0.3) }); } break;
      case 'earth':
        ctr('ro', 8 + 3 * I.p, 3, 8, 0.9, 3, ru, { g: 24, b: 0.35, L: 0, up: 4 });
        for (i = 0; i < 8; i++) { var s2 = i % 2 ? 1 : -1; part('pu', x + s2 * rnd(0.2, 1), gy - 0.2, s2 * rnd(2, 5), -rnd(0, 0.5), rnd(0.6, 0.9), rnd(4, 6), RU.earth, { L: 0, dg: 2.5, c0: 2, cs: 3 }); }
        break;
      case 'water': ctr('dr', 14 + 4 * I.p, 3, 7, 0.8, 1, ru, { g: 18, b: 1, up: 5 }); break;
      case 'blood': ctr('dr', 14 + 4 * I.p, 3, 8, 0.7, 1, ru, { g: 20, b: 1, up: 3 }); ctr('sp', 6, 4, 9, 0.2, 1, ru, { dg: 4, c0: 0, cs: 3 }); break;
      case 'nature': ctr('lf', 12 + 3 * I.p, 2, 6, 0.9, 1, ru, { g: 2, dg: 2, up: 2 }); break;
      case 'arcane': ctr('st', 6 + 2 * I.p, 1, 4, 0.5, 3, ru, { c0: 0, cs: 3 }); ctr('ru', 4 + I.p, 0.3, 1, 0.8, 1, ru, { c0: 1, cs: 2, up: 1.4 }); break;
      case 'ki': ctr('fl', 8 + 4 * I.p, 2, 6, 0.4, 3, RU.ki, { g: -5, dg: 4, c0: 1, cs: 5 }); ctr('sp', 8, 5, 12, 0.25, 1, RU.hot, { dg: 3, c0: 0, cs: 4 }); break;
      case 'shadow': ctr('wi', 10, 0.5, 2.5, 0.7, 2, ru, { c0: 2, cs: 4, up: 0.8 }); ctr('sp', 8, 5, 12, 0.25, 1, ru, { dg: 3, c0: 0, cs: 3 }); break;
      default: ctr('sp', 10 + 3 * I.p, 5, 12, 0.25, 1, ru, { dg: 3, c0: 0, cs: 3 }); ctr('mo', 6, 1, 4, 0.5, 2, ru, { c0: 0, cs: 4, dg: 2 });
    }
    if (big !== false) for (i = 0; i < 4; i++) { var sd = i % 2 ? 1 : -1; part('pu', x + sd * rnd(0.2, 0.6), gy - 0.15, sd * rnd(2, 4), -rnd(0, 0.5), rnd(0.4, 0.6), rnd(3, 5), RU.smoke, { L: 0, dg: 3, c0: 1, cs: 3 }); }
    return e;
  }

  // ---------------- living zones and projectiles ----------------
  function zoneDraw(z, ly) {
    var sk = z.sk || (z.hit && z.hit.skill), I = sk ? info(sk) : plain(z.el), ru = I.ru, x = X(z.x), gw = gnd(z.x, z.y), gy = Y(gw), rx = Math.max(8, z.r * PX), ry = Math.max(4, rx * 0.22), i;
    if (x + rx < -10 || x - rx > W + 10) return;
    AL = 1; SA = 1; CH = ly ? 1 : -1; CY = gy;
    var ix = Math.ceil(rx), iy = Math.ceil(ry), ph = Math.round(now * 12); dirty(x - ix, gy - iy, x + ix, gy + iy);
    for (var j = -iy; j <= iy; j++) { var wi = Math.round(rx * Math.sqrt(Math.max(0, 1 - j * j / (ry * ry)))); for (i = -wi; i <= wi; i++) if (((x + i + gy + j + ph) & 3) === 0 && ((gy + j) & 1) === 0) pp(x + i, gy + j, ru[4], 0.8); }
    ring(x, gy, rx, ry, 2, ru[1], 0.9); ring(x, gy, rx * 0.86, ry * 0.86, 1, ru[3], 0.7);
    for (i = 0; i < 16; i++) { var an = now * 0.8 + i * 0.3927, c = Math.cos(an), sn = Math.sin(an); line(x + c * rx * 0.88, gy + sn * ry * 0.88, x + c * rx * 0.96, gy + sn * ry * 0.96, ru[0], 0.8); }
    CH = 0;
    if (ly !== 1) return;
    glow(I.rh[2], Math.min(80, rx * 0.5), x, gy - 6, 0.35);
    if (Math.random() < ST.dt * (8 + z.r * 4)) { var px = z.x + rnd(-z.r, z.r) * 0.9; flavour(I.el, px, gw - rnd(0, 0.4), 1.2); }
    if (I.el === 'bolt' && Math.random() < 0.3) { var bx = x + rnd(-rx, rx) * 0.8; boltDraw(boltPts(bx, gy - 1, bx + rnd(-20, 20), gy - rnd(4, 14), 3, 0.8, rng(Math.random() * 1e9)), ru, 0.8, 1); }
  }
  function projDraw(p) {
    var x = X(p.x), y = Y(p.y); if (x < -40 || x > W + 40 || y < -40 || y > H + 40) return;
    var mon = p.team === 'm' || p.tm === 'm', sk = p.sk || (p.hit && p.hit.skill), sp = Math.sqrt(p.vx * p.vx + p.vy * p.vy) || 1, ux = p.vx / sp, uy = p.vy / sp, i;
    AL = 1; SA = 1;
    if (mon) { // a monster's bolt: a dark-rimmed red orb with a short tail
      streak(x - ux * 14, y - uy * 14, x, y, 0.5, 3, RU.mon, 1, 1.5, 1); orb(x, y, 3, RU.mon, 1); ring(x, y, 4.5, 4.5, 1, RU.mon[5], 0.8);
      glow(RH.mon[2], 16, x, y, 0.8); return;
    }
    var I = sk ? info(sk) : null, mg = p.mg || (p.hit && p.hit.text === '마력탄'), style = I ? I.ps : mg ? 'orb' : 'arrow', ru = I ? I.ru : mg ? RU.arcane : RU.jade, rh = I ? I.rh : mg ? RH.arcane : RH.jade, pw = I ? I.p : 0;
    if (style === 'arrow') {
      var tl = I ? 22 + 6 * pw : 10;
      if (I || !mg) streak(x - ux * tl, y - uy * tl, x - ux * 4, y - uy * 4, 0.3, I ? 2 : 0.8, ru, I ? 0.5 : 2.5, 2, I ? 1 : 0.6);
      line(x - ux * 9, y - uy * 9, x + ux * 2, y + uy * 2, RU.wood[1], 1); // shaft
      tri(x + ux * 2 - uy * 2.2, y + uy * 2 + ux * 2.2, x + ux * 2 + uy * 2.2, y + uy * 2 - ux * 2.2, x + ux * 6, y + uy * 6, I ? ru[0] : C('#e6eef4'), 1); // head
      line(x - ux * 9 - uy * 2, y - uy * 9 + ux * 2, x - ux * 7, y - uy * 7, I ? ru[2] : C('#ffffff'), 1); line(x - ux * 9 + uy * 2, y - uy * 9 - ux * 2, x - ux * 7, y - uy * 7, I ? ru[2] : C('#ffffff'), 1); // fletching
      if (I) { glow(rh[2], 12 + 3 * pw, x + ux * 4, y + uy * 4, 0.8); if (Math.random() < 0.5) flavour(I.el, p.x - ux * 0.3, p.y - uy * 0.3, 0.8); }
      return;
    }
    if (style === 'blade') { // a spinning thrown blade
      var ro = now * 26, r0 = 4 + pw; streak(x - ux * 16, y - uy * 16, x, y, 0.3, 2, ru, 1, 1.5, 0.8);
      for (i = 0; i < 4; i++) { var an = ro + i * 1.5708; tline(x, y, x + Math.cos(an) * r0, y + Math.sin(an) * r0, i % 2 ? 1 : 2, ru[i % 2 ? 2 : 0], 1); }
      blk(x, y, 2, ru[3], 1); glow(rh[2], 12, x, y, 0.7); return;
    }
    var rr = I ? 2.5 + pw * 0.9 : 2, el = I ? I.el : 'arcane', tl2 = 14 + 6 * pw;
    streak(x - ux * tl2, y - uy * tl2, x, y, 0.4, rr + 0.5, ru, 0.8, 2.2, 1); // the trail
    if (style === 'rock') { disc(x, y, rr + 1, ru[4], 1); disc(x - 1, y - 1, rr, ru[2], 1); pp(x - 1, y - 2, ru[0], 1); dirty(x - 2, y - 2, x, y); }
    else if (el === 'ice') { tri(x - uy * rr, y + ux * rr, x + uy * rr, y - ux * rr, x + ux * (rr * 2.4), y + uy * (rr * 2.4), ru[1], 1); tri(x - uy * rr, y + ux * rr, x + uy * rr, y - ux * rr, x - ux * rr, y - uy * rr, ru[3], 1); }
    else orb(x, y, rr, ru, 1);
    if (el === 'void' || el === 'arcane') ring(x, y, rr + 3, rr + 3, 1, ru[2], 0.6 + 0.4 * Math.sin(now * 20));
    if (el === 'bolt' && Math.random() < 0.7) boltDraw(boltPts(x, y, x + rnd(-10, 10), y + rnd(-10, 10), 2, 0.8, rng(Math.random() * 1e9)), ru, 0.9, 1);
    glow(rh[2], rr * 5 + 6, x, y, 0.9);
    if (Math.random() < 0.7) flavour(el, p.x - ux * 0.2, p.y - uy * 0.2, 0.8);
  }

  // ---------------- events from the game ----------------
  function cast(o) { // {id, skill, dur, weapon, mine, al}: a skill begins (its cast time may be 0)
    if (!init()) return false;
    var I = info(o.skill, o.weapon || null);
    if (!(o.al > 0)) return true;
    SA = o.al;
    var big = o.dur > 0.15 || I.p >= 2;
    add({ f: fxCharge, id: o.id, mine: !!o.mine, I: I, cd: Math.max(0, o.dur || 0), d: Math.max(0, o.dur || 0) + 0.45, x: o.x || 0, y: o.y || 0, dir: o.dir || 1, circ: I.circ && big, aura: !I.circ && !I.work && big, al: o.al });
    return true;
  }
  function event(e, al, weapon) { // an 'fx' event from the sim (slash / aoe / zone / slam); weapon: the caster's, for its motion archetype
    if (!init() || !(al > 0)) return !!B;
    var I = e.sk ? info(e.sk, weapon || null) : plain(e.el), rk = e.id + '|' + e.sk + '|' + e.k, rep = REP[rk], again = rep && now - rep.t < 0.3;
    REP[rk] = { t: now, n: again ? rep.n + 1 : 0 };
    var n = REP[rk].n, y = e.y, dir = e.dir || 1;
    SA = al;
    if (e.k === 'slam') { impact(e.x, gnd(e.x, y), plain('대지'), (e.r || 2) * PX, al); return true; }
    if (e.k === 'zone') { add({ f: fxStamp, x: e.x, y: gnd(e.x, y), d: 0.6, I: I, al: al }); add({ f: fxGRing, x: e.x, y: gnd(e.x, y), d: 0.6, r: (e.r || 4) * PX, I: I, al: al }); return true; }
    if (e.k === 'aoe') {
      var gy = gnd(e.x, y), ar = I.arch;
      if (again) { add({ f: fxGRing, x: e.x, y: gy, d: 0.35, r: Math.min(e.r * PX, 120), I: I, al: al }); for (var i = 0; i < 4; i++) flavour(I.el, e.x + rnd(-1, 1), y - rnd(0.3, 1.3), 3); return true; }
      if (/^(heal|ward|rally|roar|vanish|blink|hook|place|dash)$/.test(ar)) { add({ f: fxGRing, x: e.x, y: gy, d: 0.5, r: Math.min(e.r * PX, 160), I: I, al: al }); for (var j2 = 0; j2 < 5; j2++) flavour(I.el, e.x + rnd(-1, 1) * Math.min(e.r, 4), gy - rnd(0.1, 1), 2); return true; }
      if (ar === 'whirl') { var Rw = Math.min(3.2, Math.max(1.4, e.r * 0.5)) * PX * I.sc; add({ f: fxSpin, x: e.x, y: y - 0.9, R: Rw, T: Rw * 0.3, d: 0.42, dir: dir, ru: I.ru, rh: I.rh, al: al }); impactLite(e.x, gy, I, al); return true; }
      if (ar === 'slam' || ar === 'leap' || (ar === 'power' && /^(smash|punch)$/.test(I.base))) { impact(e.x, gy, I, Math.min(e.r * PX, 200), al); blast(e.x, gy - 0.6, e.r, I, al, false); return true; }
      blast(e.x, Math.min(gy - 0.6, y - 0.4), e.r, I, al, true);
      return true;
    }
    if (e.k !== 'slash') return false;
    var span = e.r || 2, b = I.base, ar2 = I.arch, cy = y - 1.0;
    if (ar2 === 'dash' || ar2 === 'blink') { add({ f: fxThrust, x: e.x - dir * Math.min(span, 8), y: cy, dir: dir, L: Math.min(span, 8) * PX + 16, w: 3 + I.p, d: 0.3, ru: I.ru, rh: I.rh, p: I.p, al: al }); slashFx(e.x + dir * 0.5, y - 0.95, dir, I, 'power', 1.3 * I.sc, n % 2, al); return true; }
    if (ar2 === 'hook') { add({ f: fxChain, x: e.x + dir * 0.4, y: cy, dir: dir, d: 0.4, len: Math.min(span, 6), I: I, al: al }); return true; }
    if (b === 'stab' || b === 'thrust') { add({ f: fxThrust, x: e.x + dir * 0.3, y: cy - (n % 2 ? 0.25 : 0) + (n % 3 === 2 ? 0.3 : 0), dir: dir, L: Math.min(span, 4.5) * PX, w: 2.5 + I.p, d: 0.24, ru: I.ru, rh: I.rh, p: I.p, al: al }); return true; }
    if (b === 'punch' || b === 'shove') { add({ f: fxFist, x: e.x + dir * (0.9 + (n % 2) * 0.3), y: cy + (n % 2 ? -0.3 : 0), dir: dir, d: 0.28, ru: I.ru, rh: I.rh, p: I.p, al: al }); burst('sp', e.x + dir, cy, 6, 4, 10, 0.2, 1, I.ru, { dg: 4, c0: 0, cs: 3 }); return true; }
    if (b === 'shoot' || b === 'bolt' || b === 'tome') { add({ f: fxBeam, x: e.x + dir * 0.5, y: y - 1.15, dir: dir, L: Math.min(span, 9), w: b === 'shoot' ? 2 : 3 + I.p, arrow: b === 'shoot', d: 0.34, ru: I.ru, rh: I.rh, p: I.p, al: al }); for (var k = 0; k < 4 + 2 * I.p; k++) flavour(I.el, e.x + dir * rnd(0.5, Math.min(span, 9)), y - 1.15, 2); return true; }
    var pre = ar2 === 'flurry' ? 'flurry' : ar2 === 'sweep' || ar2 === 'whirl' ? 'sweep' : ar2 === 'uppercut' ? 'uppercut' : ar2 === 'leap' || ar2 === 'slam' ? 'leap' : 'power';
    var R0 = Math.min(2.6, Math.max(1.1, span * 0.55)) * I.sc * (n && pre !== 'flurry' ? rnd(0.85, 1) : 1);
    slashFx(e.x + dir * 0.5, y - 0.95, dir, I, pre, R0, n % 2 === 1 && pre !== 'uppercut', al);
    if (b === 'smash' && !n) impactLite(e.x + dir * 1.4, gnd(e.x + dir * 1.4, y), I, al);
    return true;
  }
  function impactLite(x, gy, I, al) { SA = al; add({ f: fxGRing, x: x, y: gy, d: 0.4, r: 40, I: I, al: al }); burst('pu', x, gy - 0.1, 4, 1.5, 3, 0.45, 4, RU.smoke, { L: 0, dg: 3, c0: 1, cs: 3 }); burst('ro', x, gy - 0.1, 4, 2, 5, 0.6, 2, RU.earth, { g: 22, b: 0.3, L: 0, up: 4 }); }

  // ---------------- the two passes ----------------
  function layer(ly) { for (var i = 0; i < E.length; i++) { var e = E[i], a = now - e.t0; if (a >= 0) e.f(e, a, ly); } AL = 1; CH = 0; }
  function back(cx, st) { // before the light map: update, then the ground layer
    if (!init()) return false;
    ST = st; now = st.time; low = R.quality() === 'low'; LI.length = 0; POS = {};
    (st.avatars || []).forEach(function (a) { POS[a.id] = a; });
    E = E.filter(function (e) { return now - e.t0 < e.d; });
    step(Math.min(0.05, st.dt || 0.016));
    (st.zones || []).forEach(function (z) { zoneDraw(z, 0); });
    layer(0); drawParts(0); flush(cx);
    return true;
  }
  function front(cx, st) { // after the light map: the ultimate's dim, then the emissive layer and its glows
    if (!B || ST !== st) return false;
    if (DIM.a > 0.01) { cx.fillStyle = 'rgba(8,4,22,' + DIM.a.toFixed(3) + ')'; cx.fillRect(0, 0, W, H); }
    DIM.n = 0;
    (st.zones || []).forEach(function (z) { zoneDraw(z, 1); });
    layer(1);
    (st.projectiles || []).forEach(projDraw);
    drawParts(1);
    flush(cx); flushGlow(cx);
    DIM.a += (DIM.n - DIM.a) * 0.5;
    return true;
  }
  function lights(L) { for (var i = 0; i < LI.length; i += 5) L(LI[i], LI[i + 1], LI[i + 2], LI[i + 3], LI[i + 4]); LI.length = 0; }
  function clear() { E = []; P = []; GL.length = 0; LI.length = 0; REP = {}; DIM.a = DIM.n = 0; }
  // cosmetic code must never break the game: on an error it logs once and switches itself off (render falls back)
  function guard(f) { return function (a, b, c) { if (off) return false; try { return f(a, b, c); } catch (err) { off = true; CH = 0; AL = 1; HD = 0; if (window.console) console.error('skillfx off:', err); return false; } }; }
  return { cast: guard(cast), event: guard(event), back: guard(back), front: guard(front), lights: guard(lights), clear: clear, info: info, on: function () { return !off; },
    stats: function () { return { fx: E.length, parts: P.length }; } };
})();
