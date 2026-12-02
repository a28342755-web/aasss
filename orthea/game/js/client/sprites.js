// Procedural 2D dot (pixel) art: characters, 15 monster body types × element palettes, NPC races, tiles, backgrounds,
// item & node icons. Everything is drawn at native resolution into cached offscreen canvases with an outline pass.
var O = globalThis.O || (globalThis.O = {});

O.sprites = (function () {
  var cache = {};
  function canvas(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  function rgb(hex) { var n = parseInt(hex.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function hex(r, g, b) { return '#' + [r, g, b].map(function (v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? '0' : '') + v.toString(16); }).join(''); }
  // hue-shifted ramp: lights drift toward warm cream, shadows toward cool violet (richer than plain tint/darken)
  function shade(c, a) { var p = rgb(c); return a >= 0 ? hex(p[0] + (255 - p[0]) * a, p[1] + (246 - p[1]) * a, p[2] + (214 - p[2]) * a) : hex(p[0] + (28 - p[0]) * -a, p[1] + (16 - p[1]) * -a, p[2] + (48 - p[2]) * -a); }
  var SC = 1.5, PX = 24; // world art is authored in 16 px/m units and re-rasterised at 1.5x (24 px/m) — crisp, not upscaled
  function R(ctx, x, y, w, h, c) { ctx.fillStyle = c; if (ctx.__sc) ctx.fillRect(x, y, w, h); else ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
  // canvas context proxy that scales every coordinate by s and snaps rectangles to whole pixels
  function sctx(real, s) {
    var X = { __sc: s, __real: real };
    ['fillStyle', 'strokeStyle', 'globalAlpha', 'globalCompositeOperation', 'imageSmoothingEnabled'].forEach(function (k) { Object.defineProperty(X, k, { get: function () { return real[k]; }, set: function (v) { real[k] = v; } }); });
    Object.defineProperty(X, 'lineWidth', { get: function () { return real.lineWidth / s; }, set: function (v) { real.lineWidth = v * s; } });
    X.fillRect = function (x, y, w, h) { var x0 = Math.round(x * s), y0 = Math.round(y * s); real.fillRect(x0, y0, Math.max(1, Math.round((x + w) * s) - x0), Math.max(1, Math.round((y + h) * s) - y0)); };
    X.clearRect = function (x, y, w, h) { real.clearRect(Math.round(x * s), Math.round(y * s), Math.round(w * s), Math.round(h * s)); };
    X.beginPath = function () { real.beginPath(); }; X.closePath = function () { real.closePath(); }; X.fill = function () { real.fill(); }; X.stroke = function () { real.stroke(); };
    X.moveTo = function (x, y) { real.moveTo(x * s, y * s); }; X.lineTo = function (x, y) { real.lineTo(x * s, y * s); };
    X.ellipse = function (x, y, rx, ry, rot, a0, a1) { real.ellipse(x * s, y * s, rx * s, ry * s, rot, a0, a1); };
    X.arc = function (x, y, r, a0, a1) { real.arc(x * s, y * s, r * s, a0, a1); };
    X.drawImage = function (img, a, b, c2, d) { if (arguments.length === 3) real.drawImage(img, a * s, b * s, img.width * s, img.height * s); else real.drawImage(img, a * s, b * s, c2 * s, d * s); };
    X.createLinearGradient = function (a, b, c2, d) { return real.createLinearGradient(a * s, b * s, c2 * s, d * s); };
    X.createRadialGradient = function (a, b, r0, c2, d, r1) { return real.createRadialGradient(a * s, b * s, r0 * s, c2 * s, d * s, r1 * s); };
    return X;
  }
  // light from the upper left: lit top edges, shaded bottom edges — gives sprites volume before the outline pass
  function rimLight(c) {
    var x = c.getContext('2d'), w = c.width, h = c.height, d = x.getImageData(0, 0, w, h), s = d.data, o = new Uint8ClampedArray(s);
    function a(xx, yy) { return xx < 0 || yy < 0 || xx >= w || yy >= h ? 0 : s[(yy * w + xx) * 4 + 3]; }
    for (var y = 0; y < h; y++) for (var xx = 0; xx < w; xx++) {
      var i = (y * w + xx) * 4; if (!s[i + 3]) continue;
      var lit = !a(xx, y - 1) || !a(xx - 1, y - 1), shd = !a(xx, y + 1) || !a(xx + 1, y + 1);
      if (lit && !shd) { o[i] = s[i] + (255 - s[i]) * 0.2; o[i + 1] = s[i + 1] + (255 - s[i + 1]) * 0.2; o[i + 2] = s[i + 2] + (255 - s[i + 2]) * 0.22; }
      else if (shd && !lit) { o[i] = s[i] * 0.78; o[i + 1] = s[i + 1] * 0.78; o[i + 2] = s[i + 2] * 0.84; }
    }
    d.data.set(o); x.putImageData(d, 0, 0);
    return c;
  }
  function E(ctx, cx, cy, rx, ry, c) { // filled ellipse, pixel stepped
    if (ctx.__sc) { var s = ctx.__sc, re = ctx.__real, RX = rx * s, RY = Math.max(0.5, ry * s), CX = cx * s, CY = cy * s; re.fillStyle = c; for (var yy = -Math.round(RY); yy <= Math.round(RY); yy++) { var ww = Math.round(RX * Math.sqrt(Math.max(0, 1 - (yy * yy) / (RY * RY + 0.01)))); re.fillRect(Math.round(CX - ww), Math.round(CY + yy), ww * 2 + 1, 1); } return; }
    ctx.fillStyle = c;
    for (var y = -ry; y <= ry; y++) { var w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry + 0.01)))); ctx.fillRect(Math.round(cx - w), Math.round(cy + y), w * 2 + 1, 1); }
  }
  function outline(c, col) {
    var ctx = c.getContext('2d'), w = c.width, h = c.height;
    var d = ctx.getImageData(0, 0, w, h), s = d.data, o = new Uint8ClampedArray(s);
    var oc = col ? rgb(col) : null;
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var i = (y * w + x) * 4; if (s[i + 3] > 0) continue;
      var j = x > 0 && s[i - 1] > 0 ? i - 4 : x < w - 1 && s[i + 7] > 0 ? i + 4 : y > 0 && s[i - w * 4 + 3] > 0 ? i - w * 4 : y < h - 1 && s[i + w * 4 + 3] > 0 ? i + w * 4 : -1;
      if (j < 0) continue;
      if (oc) { o[i] = oc[0]; o[i + 1] = oc[1]; o[i + 2] = oc[2]; }
      else { o[i] = s[j] * 0.28 + 10; o[i + 1] = s[j + 1] * 0.24 + 6; o[i + 2] = s[j + 2] * 0.3 + 22; } // selective outline: deep, cool version of the edge colour
      o[i + 3] = 255;
    }
    d.data.set(o); ctx.putImageData(d, 0, 0);
    return c;
  }
  // single-colour silhouette of a sprite (hit flash, telegraph glow), cached per source canvas
  var silCache = new WeakMap();
  function silhouette(src, col) {
    var m = silCache.get(src); if (!m) silCache.set(src, m = {});
    if (m[col]) return m[col];
    var c = canvas(src.width, src.height), x = c.getContext('2d');
    x.drawImage(src, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, c.width, c.height);
    return (m[col] = c);
  }
  function flip(src) { var c = canvas(src.width, src.height), x = c.getContext('2d'); x.translate(src.width, 0); x.scale(-1, 1); x.drawImage(src, 0, 0); return c; }

  // ---------------- humanoids (players, NPCs, humanoid monsters) — drawn by the skeletal rig (client/rig.js) ----------------
  var SKIN = ['#f2c9a0', '#e0a878', '#b97a52', '#7d4f33'], HAIR = ['#2b1d16', '#6b3d1e', '#c9a050', '#d8d8d8', '#a33a2a', '#3a4fa0'];
  var CLOTH = ['#3f6fb5', '#b54a3f', '#3f9b5a', '#8a5ab5', '#c8a040', '#4a4a5a', '#d07a30', '#2f8f9f'];
  var FAM_COLOR = { knight: '#8a9bb5', warrior: '#a8483a', lancer: '#4a7ab0', archer: '#4f8a3f', rogue: '#3a3a4a', mage: '#5a3fa0', summoner: '#3f8a8a', cleric: '#e8e0c0',
    martial: '#c87a2a', huntsman: '#6a5a3a', swordsman: '#2f4f7f', tactician: '#7f6f2f', farm: '#7aa04a', craft: '#8a6a4a', econ: '#c8a040', academic: '#4a5aa0',
    art: '#c84a8a', social: '#4a8ac8', unique: '#6a2a6a' };
  var FASHION = { fas_novice: '#7a8a5a', fas_knight: '#8a9bb5', fas_desert: '#d8b878', fas_snow: '#e8eef8', fas_sky: '#f8f4e8', fas_sea: '#3fa0a0', fas_noble: '#8a2a5a', fas_social: '#c8a040' };
  // family silhouettes: helmets, hoods, hats, robes, capes, shields — so jobs read at a glance
  var FAM_LOOK = {
    knight: { helm: '#a8b4c8', cape: 1, shield: 1, armor: '#c8d0e0', plume: '#c03838' }, warrior: { band: '#c03030', gauntlet: '#8a6a4a', armor: '#9a8a7a' },
    lancer: { helm: '#c0c8d8', armor: '#a8b8d0', scarf: '#3a6ab0' }, archer: { band: '#5a8a3a', long: 1, scarf: '#6a9a3a' },
    rogue: { hood: '#2a2a34', scarf: '#a02838' }, mage: { hat: 1, robe: 1 }, summoner: { hood: 1, robe: 1, orb: '#90ffb0' }, cleric: { robe: 1, cape: 1, halo: 1, orb: '#fff4b0' },
    martial: { band: '#d03030', gauntlet: '#e0c080' }, huntsman: { hood: '#5a4a2a', cape: 1 }, swordsman: { long: 1, band: '#20304a', scarf: '#c84040', coat: 1 }, tactician: { cape: 1, trim: '#e8c050', hat: 1, coat: 1 },
    farm: { hat: '#d8c070' }, craft: { band: '#6a4a2a', gauntlet: '#5a4a3a' }, econ: { trim: '#e8c050', cape: 1, coat: 1 }, academic: { robe: 1, trim: '#e8e0c0' },
    art: { band: '#ff70b0', long: 1 }, social: { cape: 1, trim: '#ffffff' }, unique: { hood: '#3a1a4a', robe: 1, orb: '#ff60f0' } };
  function lookFor(look, family, fashion, weapon, offhand) {
    var cloth = fashion && FASHION[fashion] ? FASHION[fashion] : (FAM_COLOR[family] || CLOTH[(look && look.color) || 0]);
    var o = { skin: SKIN[(look && look.skin) || 0], hair: HAIR[(look && look.hair) || 0], cloth: cloth, weapon: weapon || null }, F = FAM_LOOK[family] || {};
    for (var k in F) o[k] = F[k] === 1 ? (k === 'hood' || k === 'hat' || k === 'cape' || k === 'coat' ? shade(cloth, k === 'coat' ? -0.12 : -0.28) : 1) : F[k];
    if (offhand === 'shield') o.shield = 1; else if (offhand === false) delete o.shield;
    if (o.shield) o.shieldCol = shade(cloth, -0.1);
    return o;
  }
  function npcLook(npc) {
    var h = O.util.hash(npc.id) >>> 0, role = (npc.title + npc.name + npc.type); // unsigned: palette indices must not go negative
    var cloth = /사제|신관|대사제/.test(role) ? '#e8e0c0' : /경비|감시|교관|기사/.test(role) ? '#6a7a95' : /상인|잡화|브로커/.test(role) ? '#c88a3a' : /연구|학자|스콜라|현자/.test(role) ? '#4a5aa0'
      : /촌장|행정관|총리|시종장/.test(role) ? '#8a3a5a' : /광부|채굴|대장장이|장인/.test(role) ? '#7a5a3a' : CLOTH[h % CLOTH.length];
    var o = { skin: SKIN[h % 4], hair: HAIR[(h >>> 3) % 6], cloth: cloth, race: npc.race, beard: /촌장|광부|대장장이/.test(role) && h % 2 === 0, long: h % 3 === 0,
      weapon: /경비|감시|교관/.test(role) ? 'spear' : /연구|학자|현자|사서/.test(role) ? 'book' : null };
    if (/브로커|밀수|도굴꾼/.test(role)) o.hood = '#3a3040';
    if (/경비|기사/.test(role)) o.helm = '#9aa8c0';
    if (/사제|신관/.test(role)) { o.robe = 1; o.halo = /대사제/.test(role); }
    if (/현자|연구|학자|마법/.test(role)) { o.robe = 1; o.hat = shade(cloth, -0.3); }
    if (/촌장|행정관|총리|귀족|왕/.test(role)) { o.cape = shade(cloth, -0.3); o.trim = '#e8c050'; }
    if (/농부|목장|정원/.test(role)) o.hat = '#d8c070';
    if (npc.race === 'spirit') o.spirit = 1;
    return o;
  }
  var flipCache = {};
  // rig frame for a look/animation, mirrored for left-facing entities
  function avatarSprite(look, anim, idx, face) {
    var c = O.rig.frame(look, anim, idx);
    if (face > 0) return c;
    var k = anim + idx + '|' + JSON.stringify(look);
    return flipCache[k] || (flipCache[k] = flip(c));
  }

  // ---------------- monsters ----------------
  function monster(cls, w, h, grade, frame, night) {
    var key = 'mon:' + cls.body + cls.seed + ':' + w + 'x' + h + ':' + frame + (night ? 'n' : '');
    if (cache[key]) return cache[key];
    var pal = cls.palette, base = night ? shade(pal[0], -0.35) : pal[0], light = pal[1], dark = pal[2];
    var hi = shade(base, 0.3), lo = shade(base, -0.3);
    var W = Math.max(8, Math.round(w * 16)), Hh = Math.max(8, Math.round(h * 16));
    var c = canvas((W + 4) * SC, (Hh + 4) * SC), x = sctx(c.getContext('2d'), SC);
    var r = O.util.rng(cls.seed), cx = (W + 4) / 2, by = Hh + 2;
    var ph = (frame % 4) / 4 * Math.PI * 2, sn = Math.sin(ph), cs = Math.cos(ph), bob = Math.round(sn);
    function eye(ex, ey, big) { R(x, ex, ey, big ? 2 : 1, big ? 2 : 2, '#101010'); R(x, ex, ey, 1, 1, '#ffffff'); }
    switch (cls.body) {
      case 'slime': { // squash & stretch
        var sy = 1 + 0.13 * sn, sx = 1 - 0.1 * sn, ry = Hh * 0.36 * sy, rx = W * 0.45 * sx, cy0 = by - ry;
        E(x, cx, cy0, rx, ry, lo); E(x, cx, cy0 - 1, rx - 1, ry - 1, base);
        E(x, cx - rx * 0.35, cy0 - ry * 0.45, rx * 0.25, ry * 0.18, hi); R(x, cx - rx * 0.45, cy0 - ry * 0.6, 2, 1, '#ffffff');
        eye(cx - rx * 0.25, cy0 - ry * 0.1, true); eye(cx + rx * 0.2, cy0 - ry * 0.1, true);
        if (sn < -0.3) R(x, cx - 1, cy0 + ry * 0.3, 3, 1, lo); break;
      }
      case 'beast': { // quadruped gait: diagonal leg pairs alternate, head bobs, tail wags
        var bodyY = by - Hh * 0.48 + bob * 0.5, bl = W * 0.36, bh = Hh * 0.2;
        var legX = [cx - bl * 0.75, cx + bl * 0.65], legTop = bodyY + bh * 0.5;
        [[legX[0] + 2, sn, lo], [legX[1] + 2, -sn, lo]].forEach(function (L) { R(x, L[0] - L[1] * 2, legTop, 2, by - legTop - Math.max(0, L[1]) * 2, L[2]); }); // far legs
        R(x, cx - bl - W * 0.12, bodyY - bh * 0.3 + Math.round(sn * 1.5), W * 0.14, 2, dark); // tail
        E(x, cx, bodyY, bl, bh, base); E(x, cx, bodyY - bh * 0.45, bl * 0.8, bh * 0.35, hi); E(x, cx, bodyY + bh * 0.55, bl * 0.75, bh * 0.25, lo);
        [[legX[0], -sn], [legX[1], sn]].forEach(function (L) { var lift = Math.max(0, L[1]) * 2; R(x, L[0] + L[1] * 2, legTop, 3, by - legTop - lift, dark); R(x, L[0] + L[1] * 2, by - 1 - lift, 4, 1, shade(dark, -0.3)); });
        var hx = cx + bl * 0.95, hy = bodyY - bh * 0.6 + Math.round(cs);
        E(x, hx, hy, W * 0.15, Hh * 0.15, base); E(x, hx + W * 0.1, hy + 2, W * 0.08, Hh * 0.07, light);
        R(x, hx - 2, hy - Hh * 0.16 - 2, 2, 3, dark); if (r() < 0.6) { R(x, hx - 4, hy - Hh * 0.18, 2, 4, light); R(x, hx + 1, hy - Hh * 0.2, 2, 4, light); }
        eye(hx + 2, hy - 1, false); break;
      }
      case 'bug': { // tripod gait, antennae twitch
        var by2 = by - Hh * 0.38 + bob * 0.5;
        for (var i = 0; i < 6; i++) { var lx = cx - W * 0.28 + (i % 3) * W * 0.28, ph2 = (i % 2 ? sn : -sn) * 2, far = i >= 3; R(x, lx + ph2, by2, 2, by - by2 - (ph2 > 0 ? 1 : 0), far ? lo : dark); }
        E(x, cx - W * 0.22, by2, W * 0.2, Hh * 0.17, lo); E(x, cx + W * 0.05, by2 - 1, W * 0.22, Hh * 0.2, base); E(x, cx + W * 0.05, by2 - Hh * 0.12, W * 0.16, Hh * 0.07, hi);
        E(x, cx + W * 0.3, by2 - 1, W * 0.1, Hh * 0.12, base); eye(cx + W * 0.33, by2 - 2, false);
        R(x, cx + W * 0.32, by2 - Hh * 0.3 + bob, 1, Hh * 0.16, dark); R(x, cx + W * 0.36 + cs, by2 - Hh * 0.34, 1, Hh * 0.16, dark); break;
      }
      case 'bird': { // 4-phase wing flap, body bobs against it
        var byb = by - Hh * 0.5 - sn * 2, wy = -sn * Hh * 0.32;
        x.fillStyle = lo; x.beginPath(); x.moveTo(cx - W * 0.02, byb - 1); x.lineTo(cx - W * 0.36, byb + wy * 0.8 - 2); x.lineTo(cx + W * 0.04, byb + 2); x.fill(); // far wing
        R(x, cx - W * 0.34, byb, W * 0.14, 2, dark); // tail
        E(x, cx, byb, W * 0.22, Hh * 0.18, base); E(x, cx + W * 0.02, byb - Hh * 0.08, W * 0.15, Hh * 0.07, hi); E(x, cx + W * 0.02, byb + Hh * 0.1, W * 0.14, Hh * 0.06, light);
        E(x, cx + W * 0.2, byb - Hh * 0.12, W * 0.1, Hh * 0.1, base); R(x, cx + W * 0.29, byb - Hh * 0.12, 3, 1, '#f0c040'); eye(cx + W * 0.22, byb - Hh * 0.16, false);
        x.fillStyle = light; x.beginPath(); x.moveTo(cx - W * 0.05, byb - 2); x.lineTo(cx - W * 0.46, byb + wy - 3); x.lineTo(cx - W * 0.3, byb + wy + 1); x.lineTo(cx + W * 0.06, byb + 2); x.fill(); // near wing
        break;
      }
      case 'fish': { // body undulation + tail sweep
        var byf = by - Hh * 0.45 + bob * 0.5;
        x.fillStyle = dark; x.beginPath(); x.moveTo(cx - W * 0.3, byf); x.lineTo(cx - W * 0.48, byf - Hh * 0.18 + sn * 3); x.lineTo(cx - W * 0.48, byf + Hh * 0.18 + sn * 3); x.fill();
        E(x, cx, byf, W * 0.36, Hh * 0.22, base); E(x, cx, byf - Hh * 0.1, W * 0.28, Hh * 0.07, hi); E(x, cx, byf + Hh * 0.12, W * 0.26, Hh * 0.06, light);
        R(x, cx - W * 0.05, byf - Hh * 0.3 + Math.round(cs), W * 0.18, 2, dark); for (var st2 = 0; st2 < 3; st2++) R(x, cx - W * 0.15 + st2 * W * 0.1, byf - 2, 1, 4, lo);
        eye(cx + W * 0.22, byf - 2, true); break;
      }
      case 'plant': { // stem sways, head snaps
        var top = cx + sn * 2;
        x.fillStyle = '#2f6a2a'; for (var t2 = 0; t2 <= 10; t2++) { var tt = t2 / 10; x.fillRect(Math.round(cx + (top - cx) * tt * tt - 1), Math.round(by - Hh * 0.62 * tt), 3, 2); }
        for (var k = 0; k < 3; k++) E(x, cx + (k - 1) * W * 0.25 + sn * k * 0.6, by - Hh * (0.3 + k * 0.12), W * 0.16, Hh * 0.07, k % 2 ? '#6ab04a' : '#4a8a3a');
        E(x, top, by - Hh * 0.75 - Math.max(0, cs), W * 0.26, Hh * 0.2, base); E(x, top - 2, by - Hh * 0.82, W * 0.12, Hh * 0.07, hi);
        R(x, top - W * 0.14, by - Hh * 0.68, W * 0.28, 1 + (cs > 0 ? 1 : 0), '#2a0a0a'); eye(top - 3, by - Hh * 0.8, false); eye(top + 2, by - Hh * 0.8, false); break;
      }
      case 'ghost': { // floats, wisps ripple
        var gy = by - Hh * 0.55 - Math.round(sn * 2);
        x.globalAlpha = 0.85; E(x, cx, gy, W * 0.32, Hh * 0.36, base); E(x, cx - W * 0.1, gy - Hh * 0.18, W * 0.14, Hh * 0.1, hi);
        for (var t3 = 0; t3 < 4; t3++) E(x, cx - W * 0.24 + t3 * W * 0.16, gy + Hh * 0.34 + Math.round(Math.sin(ph + t3 * 1.4) * 1.5), W * 0.08, Hh * 0.08, base);
        x.globalAlpha = 1; R(x, cx - W * 0.12, gy - 2, 2, 3, '#ffffff'); R(x, cx + W * 0.06, gy - 2, 2, 3, '#ffffff'); R(x, cx - W * 0.04, gy + 3, 3, 1 + (sn > 0 ? 1 : 0), '#202040'); break;
      }
      case 'golem': case 'titan': { // heavy stomp: weight shifts, arms swing, legs lift in turn
        var gw = W * 0.7, sh2 = Math.round(sn);
        R(x, cx - gw * 0.35, by - Hh * 0.3 - Math.max(0, sn) * 2, gw * 0.25, Hh * 0.3, lo); R(x, cx + gw * 0.1, by - Hh * 0.3 - Math.max(0, -sn) * 2, gw * 0.25, Hh * 0.3, dark);
        R(x, cx - gw / 2 + sh2, by - Hh * 0.75, gw, Hh * 0.47, base); R(x, cx - gw / 2 + sh2, by - Hh * 0.75, gw, 3, hi); R(x, cx - gw / 2 + sh2, by - Hh * 0.32, gw, 2, lo);
        R(x, cx - gw * 0.1 + sh2, by - Hh * 0.6, 1, Hh * 0.2, lo); R(x, cx + gw * 0.15 + sh2, by - Hh * 0.55, Hh * 0.12, 1, lo); // cracks
        R(x, cx - gw * 0.3 + sh2, by - Hh * 0.95, gw * 0.6, Hh * 0.22, cls.body === 'titan' ? '#c89a70' : base); R(x, cx - gw * 0.3 + sh2, by - Hh * 0.95, gw * 0.6, 2, hi);
        R(x, cx - gw * 0.15 + sh2, by - Hh * 0.88, 2, 2, '#ffd040'); R(x, cx + gw * 0.08 + sh2, by - Hh * 0.88, 2, 2, '#ffd040');
        R(x, cx - gw / 2 - W * 0.12 + sh2, by - Hh * 0.72 + Math.round(sn * 2), W * 0.12, Hh * 0.4, dark); R(x, cx + gw / 2 + sh2, by - Hh * 0.72 - Math.round(sn * 2), W * 0.12, Hh * 0.4, lo); break;
      }
      case 'serpent': { // travelling sine wave
        for (var s2 = 0; s2 < 7; s2++) { var sxp = cx - W * 0.42 + s2 * W * 0.13, syp = by - Hh * 0.25 - Math.sin(s2 * 1.1 - ph) * Hh * 0.12; E(x, sxp, syp, W * 0.1, Hh * 0.12, s2 % 2 ? base : light); R(x, sxp - 1, syp - Hh * 0.08, 2, 1, hi); }
        var hy2 = by - Hh * 0.45 - Math.sin(7 * 1.1 - ph) * Hh * 0.06;
        E(x, cx + W * 0.42, hy2, W * 0.12, Hh * 0.14, base); R(x, cx + W * 0.46, hy2 - 2, 2, 2, '#ff3030'); if (sn > 0) R(x, cx + W * 0.53, hy2 + 1, 3, 1, '#ff6080');
        if (/히드라|다두사/.test(cls.name || '')) { E(x, cx + W * 0.3, by - Hh * 0.7 + bob, W * 0.1, Hh * 0.12, base); E(x, cx + W * 0.15, by - Hh * 0.62 - bob, W * 0.1, Hh * 0.12, base); } break;
      }
      case 'boss_dragon': { // big wing beat, tail sway, breathing
        var wy2 = -sn * Hh * 0.25;
        x.fillStyle = lo; x.beginPath(); x.moveTo(cx - W * 0.02, by - Hh * 0.52); x.lineTo(cx - W * 0.22, by - Hh * 0.92 + wy2); x.lineTo(cx + W * 0.12, by - Hh * 0.56); x.fill();
        R(x, cx - W * 0.48, by - Hh * 0.38 + Math.round(sn * 2), W * 0.18, 3, base); // tail
        R(x, cx - W * 0.2, by - Hh * 0.22, 4, Hh * 0.22, lo); R(x, cx + W * 0.15, by - Hh * 0.22, 4, Hh * 0.22, dark);
        E(x, cx, by - Hh * 0.4 - bob * 0.5, W * 0.32, Hh * 0.2, base); E(x, cx, by - Hh * 0.47, W * 0.25, Hh * 0.07, hi); E(x, cx, by - Hh * 0.33, W * 0.24, Hh * 0.06, light);
        E(x, cx + W * 0.32, by - Hh * 0.65 - bob, W * 0.13, Hh * 0.12, base); R(x, cx + W * 0.4, by - Hh * 0.68 - bob, 3, 2, '#ffd040');
        x.fillStyle = dark; x.beginPath(); x.moveTo(cx - W * 0.05, by - Hh * 0.5); x.lineTo(cx - W * 0.32, by - Hh * 0.98 + wy2); x.lineTo(cx - W * 0.1, by - Hh * 0.85 + wy2); x.lineTo(cx + W * 0.15, by - Hh * 0.55); x.fill(); break;
      }
      case 'kraken': { // tentacles wave out of phase
        for (var q = 0; q < 6; q++) { var txp = cx - W * 0.35 + q * W * 0.14, wav = Math.sin(ph + q * 1.1); x.fillStyle = q % 2 ? base : dark; for (var tq = 0; tq < 8; tq++) x.fillRect(Math.round(txp + Math.sin(ph + q + tq * 0.5) * 2 * (tq / 8)), Math.round(by - Hh * 0.38 + tq * Hh * 0.045 + wav), 3, 2); }
        E(x, cx, by - Hh * 0.6 - bob, W * 0.3, Hh * 0.3, base); E(x, cx - W * 0.08, by - Hh * 0.72 - bob, W * 0.14, Hh * 0.1, hi);
        R(x, cx - W * 0.1, by - Hh * 0.62 - bob, 3, 3, '#ffff60'); R(x, cx + W * 0.06, by - Hh * 0.62 - bob, 3, 3, '#ffff60'); break;
      }
      case 'core': { // pulsing orb, orbiting ring
        var pr = W * 0.28 + sn;
        E(x, cx, by - Hh * 0.5, pr, pr * Hh / W, base); E(x, cx - W * 0.06, by - Hh * 0.56, W * 0.1, Hh * 0.1, light); R(x, cx - W * 0.08, by - Hh * 0.6, 2, 1, '#ffffff');
        x.strokeStyle = light; x.lineWidth = 1; x.beginPath(); x.ellipse(cx, by - Hh * 0.5, W * 0.45, Hh * 0.12, ph * 0.5, 0, Math.PI * 2); x.stroke(); break;
      }
      default: { // humanoid / undead: rig walk cycle scaled to the monster's size
        var hl = { skin: cls.body === 'undead' ? '#d8d0c0' : '#c89a70', hair: dark, cloth: base, cloth2: dark, weapon: r() < 0.5 ? 'sword' : 'axe' };
        if (cls.body !== 'undead' && r() < 0.4) hl.hood = dark; if (cls.body === 'undead') hl.boot = '#5a5050';
        var hs = O.rig.frame(hl, 'walk', frame * 3), RG = O.rig, sc = Hh * SC / 44, re = x.__real;
        re.imageSmoothingEnabled = false;
        re.drawImage(hs, 0, 0, RG.CW, RG.CH, Math.round(cx * SC - RG.FX * sc), Math.round(by * SC - RG.FY * sc), Math.round(RG.CW * sc), Math.round(RG.CH * sc));
        return (cache[key] = c);
      }
    }
    if (grade >= 4) { var re2 = x.__real; re2.globalCompositeOperation = 'source-atop'; re2.fillStyle = 'rgba(255,220,120,0.18)'; re2.fillRect(0, 0, c.width, c.height); re2.globalCompositeOperation = 'source-over'; } // tint the body only
    return (cache[key] = outline(rimLight(c)));
  }

  // ---------------- tiles & backgrounds ----------------
  var THEME = {
    plains: { top: '#5fb04a', fill: '#7a5a3a', plat: '#9a7a4a', sky: ['#7ec8f0', '#d8f0ff'], far: '#8fb0c8', mid: '#5a9a5a', acc: '#e8e070' },
    forest: { top: '#3f8a3a', fill: '#5a4030', plat: '#7a5a3a', sky: ['#6ab0d0', '#c8e8d0'], far: '#5a8a6a', mid: '#2f6a3a', acc: '#a0e080' },
    snow: { top: '#f0f6ff', fill: '#8a9ab0', plat: '#c8d8e8', sky: ['#a8c8e8', '#f0f8ff'], far: '#c8d8f0', mid: '#e8f0ff', acc: '#ffffff' },
    desert: { top: '#e8c878', fill: '#b08850', plat: '#c8a060', sky: ['#f0c880', '#fff0c8'], far: '#e0b070', mid: '#c89a58', acc: '#fff0a0' },
    swamp: { top: '#5a7a3a', fill: '#3a3a28', plat: '#5a5a3a', sky: ['#7a8a6a', '#b8c0a0'], far: '#5a6a4a', mid: '#3a4a2a', acc: '#a0c060' },
    volcano: { top: '#5a3a30', fill: '#3a2a26', plat: '#6a4a3a', sky: ['#7a3a2a', '#d8803a'], far: '#5a2a20', mid: '#3a1a18', acc: '#ff8030' },
    coast: { top: '#e8d8a0', fill: '#a08a60', plat: '#8a6a4a', sky: ['#6ac0f0', '#d8f4ff'], far: '#4a90c8', mid: '#3a80b8', acc: '#ffffff' },
    mountain: { top: '#8a9a7a', fill: '#6a6a6a', plat: '#7a7a7a', sky: ['#7aa8d8', '#e0ecf8'], far: '#8a9ab0', mid: '#6a7a8a', acc: '#f0f0f0' },
    cave: { top: '#6a6058', fill: '#3a342e', plat: '#5a5048', sky: ['#1a1614', '#2a2420'], far: '#2a2420', mid: '#3a322a', acc: '#8a7a60' },
    crystal: { top: '#8a6ab0', fill: '#3a2a4a', plat: '#7a5aa0', sky: ['#1a1428', '#3a2a50'], far: '#4a3a70', mid: '#6a4aa0', acc: '#e0a0ff' },
    dwarf: { top: '#8a7a6a', fill: '#4a4038', plat: '#9a8060', sky: ['#2a2018', '#4a3a28'], far: '#4a3a2a', mid: '#6a5038', acc: '#ffc060' },
    necro: { top: '#5a5a5a', fill: '#2a2a2e', plat: '#4a4a50', sky: ['#14141a', '#2a2a38'], far: '#2a2a38', mid: '#3a3a48', acc: '#a0ffb0' },
    abyss: { top: '#2a4a6a', fill: '#141e2a', plat: '#2a3a50', sky: ['#05080e', '#101a28'], far: '#0a1420', mid: '#14243a', acc: '#60e0ff' },
    inferno: { top: '#6a2a1a', fill: '#2a1410', plat: '#5a2a1a', sky: ['#2a0a06', '#6a1a0a'], far: '#4a1208', mid: '#6a1a0a', acc: '#ffa030' },
    void: { top: '#3a1a4a', fill: '#14081a', plat: '#4a2a5a', sky: ['#05020a', '#1a0a28'], far: '#2a0a3a', mid: '#3a1a50', acc: '#ff40f0' },
    sky: { top: '#f0f8ff', fill: '#c8d8e8', plat: '#ffffff', sky: ['#5ab0f0', '#e0f4ff'], far: '#ffffff', mid: '#e8f4ff', acc: '#ffe080' },
    cloud: { top: '#e0ecf8', fill: '#b8c8d8', plat: '#f0f8ff', sky: ['#9ac0e8', '#f0e8ff'], far: '#f0f0ff', mid: '#c8e0f0', acc: '#ffc0e0' },
    wind: { top: '#c8d8c8', fill: '#8a9aa0', plat: '#d8e8f0', sky: ['#6aa0d0', '#d0e8f8'], far: '#a0b8d0', mid: '#8aa0b8', acc: '#ffffff' },
    city: { top: '#e8e0d0', fill: '#a8a090', plat: '#f0e8d8', sky: ['#7ab8f0', '#fff0e0'], far: '#f8f0e0', mid: '#e0d0b8', acc: '#ffd860' },
    storm: { top: '#7a7a8a', fill: '#4a4a5a', plat: '#8a8a9a', sky: ['#2a2a3a', '#5a5a70'], far: '#3a3a4a', mid: '#4a4a5a', acc: '#e0e0ff' },
    coral: { top: '#e8a8a0', fill: '#3a6a8a', plat: '#e07a7a', sky: ['#2a80b8', '#60c0e0'], far: '#2a7ab0', mid: '#1a6aa0', acc: '#ffd0a0' },
    seacity: { top: '#c8d8e0', fill: '#3a5a7a', plat: '#d8e0e8', sky: ['#1a6aa0', '#4aa0d0'], far: '#1a5a90', mid: '#2a6aa0', acc: '#ffe0a0' },
    seaforest: { top: '#3a8a6a', fill: '#1a3a4a', plat: '#2a7a5a', sky: ['#0a4a6a', '#2a8aa0'], far: '#0a3a5a', mid: '#1a5a5a', acc: '#80ffd0' },
    seamount: { top: '#4a5a6a', fill: '#1a2a3a', plat: '#5a6a7a', sky: ['#082a44', '#1a4a6a'], far: '#0a2a40', mid: '#14344a', acc: '#ff8040' },
    deep: { top: '#1a2a3a', fill: '#05101a', plat: '#2a3a4a', sky: ['#020408', '#081420'], far: '#040a12', mid: '#08141e', acc: '#40c0ff' }
  };
  function mix(a, b, t) { var A = rgb(a), B = rgb(b); return hex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t); }
  function rgba(c, a) { var p = rgb(c); return 'rgba(' + p[0] + ',' + p[1] + ',' + p[2] + ',' + a + ')'; }
  // 24 px terrain tiles, three variants each: speckled soil with strata, pebbles, cracks and roots; turf with hanging
  // blades; theme inclusions (crystal shards, embers, coral bits, ice); planks with grain; lava with crust
  function tile(theme, kind, v) {
    v = v || 0;
    var key = 'tile:' + theme + kind + v; if (cache[key]) return cache[key];
    var P = THEME[theme] || THEME.plains, T2 = PX, c = canvas(T2, T2), x = c.getContext('2d'), r = O.util.rng(O.util.hash(key)), i;
    var dark = shade(P.fill, -0.22), lite = shade(P.fill, 0.14);
    if (kind === 'fill' || kind === 'top') {
      R(x, 0, 0, T2, T2, P.fill);
      for (i = 0; i < 4; i++) { var sy0 = 3 + Math.floor(r() * 20); for (var sx0 = 0; sx0 < T2; sx0++) if (r() < 0.75) R(x, sx0, sy0 + Math.round(Math.sin(sx0 * 0.4 + v) * 0.8), 1, 1, i % 2 ? dark : shade(P.fill, -0.1)); } // strata
      for (i = 0; i < 26; i++) R(x, Math.floor(r() * T2), Math.floor(r() * T2), 1 + Math.floor(r() * 2), 1, r() < 0.5 ? dark : lite);
      for (i = 0; i < 3; i++) { var px = Math.floor(r() * 19), py = 7 + Math.floor(r() * 14), pw = 3 + Math.floor(r() * 3); R(x, px, py, pw, 3, shade(P.fill, 0.2)); R(x, px + 1, py - 1, pw - 2, 1, shade(P.fill, 0.2)); R(x, px, py + 2, pw, 1, shade(P.fill, -0.32)); R(x, px + 1, py, 1, 1, shade(P.fill, 0.42)); }
      if (r() < 0.5) { var cx0 = Math.floor(r() * 18), cy0 = 9 + Math.floor(r() * 10); for (i = 0; i < 5; i++) R(x, cx0 + i, cy0 + Math.floor(i * 0.6), 1, 1, shade(P.fill, -0.42)); } // crack
      if (/crystal|void|abyss|deep/.test(theme) && r() < 0.7) { var gx = 3 + Math.floor(r() * 16), gy = 10 + Math.floor(r() * 10); R(x, gx, gy, 2, 4, P.acc); R(x, gx + 2, gy + 1, 2, 3, shade(P.acc, -0.3)); R(x, gx, gy, 1, 2, '#ffffff'); }
      if (/volcano|inferno/.test(theme) && r() < 0.6) { R(x, Math.floor(r() * 22), 8 + Math.floor(r() * 14), 2, 1, '#ff8030'); }
      if (/coral|seacity|seaforest|seamount/.test(theme) && r() < 0.6) { R(x, Math.floor(r() * 20), 9 + Math.floor(r() * 12), 3, 2, '#e08a8a'); }
      if (kind === 'top') {
        if (/plains|forest|swamp|mountain|coast|wind/.test(theme)) for (i = 0; i < 3; i++) { var rx0 = Math.floor(r() * 22); for (var ry = 7; ry < 7 + 4 + Math.floor(r() * 6); ry++) R(x, rx0 + Math.round(Math.sin(ry) * 0.7), ry, 1, 1, '#5a3a22'); } // roots
        var turf = /snow/.test(theme) ? 5 : 6;
        R(x, 0, 0, T2, turf, P.top); R(x, 0, 0, T2, 1, shade(P.top, 0.4)); R(x, 0, 1, T2, 1, shade(P.top, 0.18)); R(x, 0, turf - 1, T2, 1, shade(P.top, -0.12));
        for (var j = 0; j < T2; j++) { var dp = Math.floor(r() * 4); if (dp) R(x, j, turf, 1, dp, j % 3 === 0 ? shade(P.top, -0.25) : P.top); if (r() < 0.25) R(x, j, 2 + Math.floor(r() * 2), 1, 1, shade(P.top, 0.3)); } // ragged hanging edge + tufts
        R(x, 0, turf + 3, T2, 1, shade(P.fill, -0.18));
        if (theme === 'snow') { for (i = 0; i < T2; i += 4) R(x, i + Math.floor(r() * 2), turf, 2, 1, '#c8dcf0'); }
      }
    } else if (kind === 'plat') {
      var stone = /sky|cloud|city|seacity/.test(theme);
      R(x, 0, 0, T2, 7, P.plat); R(x, 0, 0, T2, 1, shade(P.plat, 0.42)); R(x, 0, 6, T2, 1, shade(P.plat, -0.5)); R(x, 0, 3, T2, 1, shade(P.plat, -0.14));
      if (stone) { R(x, 11, 0, 1, 6, shade(P.plat, -0.3)); R(x, 1, 1, 3, 1, '#ffffff'); }
      else { for (i = 0; i < 4; i++) R(x, Math.floor(r() * 20), 1 + Math.floor(r() * 4), 3 + Math.floor(r() * 3), 1, shade(P.plat, -0.22)); R(x, 11, 0, 1, 6, shade(P.plat, -0.35)); R(x, 3, 2, 1, 1, '#e8e0d0'); R(x, 19, 4, 1, 1, '#e8e0d0'); }
      R(x, 4, 7, 3, 4, shade(P.plat, -0.45)); R(x, 17, 7, 3, 4, shade(P.plat, -0.45)); R(x, 4, 7, 1, 4, shade(P.plat, -0.2)); R(x, 17, 7, 1, 4, shade(P.plat, -0.2));
    } else if (kind === 'ladder') {
      R(x, 7, 0, 3, T2, '#9a7038'); R(x, 14, 0, 3, T2, '#9a7038'); R(x, 7, 0, 1, T2, '#d0a868'); R(x, 14, 0, 1, T2, '#d0a868'); R(x, 9, 0, 1, T2, '#6a4a20'); R(x, 16, 0, 1, T2, '#6a4a20');
      for (var k = 0; k < 4; k++) { R(x, 7, k * 6 + 2, 10, 2, '#8a6a3a'); R(x, 7, k * 6 + 2, 10, 1, '#b08a50'); R(x, 7, k * 6 + 4, 10, 1, '#4a3018'); }
    } else if (kind === 'hazard') {
      R(x, 0, 0, T2, T2, '#d8461a');
      for (i = 0; i < 9; i++) R(x, Math.floor(r() * 21), Math.floor(r() * 21), 3 + Math.floor(r() * 3), 2, r() < 0.5 ? '#ffd040' : '#ff8a2a');
      for (i = 0; i < 4; i++) { var kx = Math.floor(r() * 18), ky = Math.floor(r() * 18); R(x, kx, ky, 5, 3, '#6a2410'); R(x, kx + 1, ky, 3, 1, '#8a3418'); }
      R(x, 0, 0, T2, 1, '#fff0a0'); R(x, 0, 1, T2, 1, '#ffc050');
    }
    return (cache[key] = c);
  }
  // small props standing on top surfaces (bottom-aligned 16x16)
  var DECOR = { plains: ['grass', 'grass', 'flower', 'flower', 'rock'], forest: ['grass', 'fern', 'mushroom', 'flower', 'rock'], snow: ['snowtuft', 'rock', 'snowtuft'],
    desert: ['cactus', 'rock', 'bone', 'drygrass'], swamp: ['reed', 'reed', 'mushroom', 'grass'], volcano: ['rock', 'ember', 'rock'], coast: ['shell', 'grass', 'rock'],
    mountain: ['rock', 'grass', 'flower'], cave: ['rock', 'mushroom', 'stalag'], crystal: ['crystal', 'crystal', 'rock'], dwarf: ['rock', 'lantern', 'stalag'],
    necro: ['bone', 'rock', 'tomb'], abyss: ['crystal', 'rock'], inferno: ['ember', 'rock'], void: ['crystal', 'rock'], sky: ['cloudtuft', 'flower'], cloud: ['cloudtuft', 'flower'],
    wind: ['grass', 'rock'], city: ['flower', 'lamp'], storm: ['rock'], coral: ['coral', 'kelp', 'shell'], seacity: ['coral', 'shell'], seaforest: ['kelp', 'kelp', 'coral'],
    seamount: ['rock', 'coral'], deep: ['kelp', 'crystal'] };
  var FLOWER = ['#ff6a8a', '#ffd84a', '#ffffff', '#8ac8ff', '#c88aff'];
  function decor(theme, kind, v) {
    var key = 'dec:' + theme + kind + v; if (cache[key]) return cache[key];
    var P = THEME[theme] || THEME.plains, c = canvas(16 * SC, 16 * SC), x = sctx(c.getContext('2d'), SC), r = O.util.rng(O.util.hash(key)), b = 15;
    switch (kind) {
      case 'grass': case 'drygrass': case 'fern': for (var i = 0; i < 4; i++) { var gx = 3 + i * 3 + Math.floor(r() * 2), gh = 2 + Math.floor(r() * 4); R(x, gx, b - gh + 1, 1, gh, kind === 'drygrass' ? '#c8a860' : i % 2 ? shade(P.top, 0.25) : shade(P.top, -0.1)); if (kind === 'fern') R(x, gx - 1, b - gh + 2, 3, 1, shade(P.top, 0.15)); } break;
      case 'flower': { var fc = FLOWER[v % FLOWER.length]; R(x, 7, b - 3, 1, 4, shade(P.top, -0.2)); R(x, 6, b - 5, 3, 2, fc); R(x, 7, b - 5, 1, 1, '#fff6c0'); R(x, 9, b - 1, 2, 1, shade(P.top, 0.2)); break; }
      case 'rock': E(x, 8, b - 1, 3 + v % 2, 2, shade(P.fill, 0.15)); R(x, 6, b - 3, 2, 1, shade(P.fill, 0.45)); R(x, 5, b, 7, 1, shade(P.fill, -0.35)); break;
      case 'mushroom': R(x, 7, b - 2, 2, 3, '#e8e0d0'); E(x, 8, b - 3, 3, 1, v % 2 ? '#d84a3a' : '#c8a060'); R(x, 7, b - 4, 1, 1, '#ffffff'); break;
      case 'snowtuft': E(x, 8, b, 5, 2, '#ffffff'); R(x, 5, b - 1, 3, 1, '#e8f4ff'); break;
      case 'cactus': R(x, 7, b - 7, 3, 8, '#4a9a4a'); R(x, 4, b - 5, 2, 3, '#4a9a4a'); R(x, 4, b - 5, 3, 1, '#4a9a4a'); R(x, 11, b - 6, 2, 3, '#4a9a4a'); R(x, 8, b - 7, 1, 7, '#6ac06a'); break;
      case 'bone': R(x, 5, b - 1, 6, 1, '#e8e0d0'); R(x, 4, b - 2, 2, 2, '#e8e0d0'); R(x, 10, b - 2, 2, 2, '#e8e0d0'); break;
      case 'reed': for (var q = 0; q < 3; q++) { R(x, 5 + q * 3, b - 8 + q, 1, 9 - q, '#6a8a3a'); R(x, 5 + q * 3, b - 10 + q, 1, 3, '#8a5a2a'); } break;
      case 'ember': E(x, 8, b - 1, 3, 2, '#3a2a26'); R(x, 7, b - 2, 1, 1, '#ffb040'); R(x, 9, b - 1, 1, 1, '#ff6020'); break;
      case 'shell': E(x, 8, b - 1, 2, 2, '#f0c8c0'); R(x, 7, b - 2, 1, 2, '#ffffff'); break;
      case 'stalag': x.fillStyle = shade(P.fill, 0.2); x.beginPath(); x.moveTo(5, b + 1); x.lineTo(8, b - 6); x.lineTo(11, b + 1); x.fill(); R(x, 7, b - 3, 1, 3, shade(P.fill, 0.4)); break;
      case 'crystal': x.fillStyle = P.acc; x.beginPath(); x.moveTo(6, b + 1); x.lineTo(7, b - 6 - v % 3); x.lineTo(9, b + 1); x.fill(); x.fillStyle = shade(P.acc, -0.3); x.beginPath(); x.moveTo(9, b + 1); x.lineTo(11, b - 3); x.lineTo(12, b + 1); x.fill(); R(x, 7, b - 4, 1, 3, '#ffffff'); break;
      case 'lantern': R(x, 7, b - 8, 1, 9, '#5a4a3a'); R(x, 6, b - 10, 3, 3, '#ffd060'); R(x, 6, b - 11, 3, 1, '#3a2a1a'); break;
      case 'tomb': R(x, 5, b - 6, 6, 7, '#8a8a90'); R(x, 6, b - 7, 4, 1, '#8a8a90'); R(x, 7, b - 5, 2, 1, '#5a5a60'); R(x, 6, b - 6, 1, 6, '#a8a8b0'); break;
      case 'cloudtuft': E(x, 8, b, 5, 2, '#ffffff'); E(x, 6, b - 1, 3, 2, '#ffffff'); break;
      case 'lamp': R(x, 7, b - 11, 1, 12, '#6a6a7a'); R(x, 6, b - 13, 3, 3, '#fff0a0'); break;
      case 'coral': R(x, 7, b - 6, 2, 7, '#ff7a8a'); R(x, 5, b - 4, 2, 3, '#ff9a8a'); R(x, 10, b - 5, 2, 4, '#ff8a9a'); R(x, 7, b - 6, 1, 2, '#ffd0d0'); break;
      case 'kelp': for (var y2 = 0; y2 < 12; y2++) R(x, 7 + Math.round(Math.sin(y2 * 0.6 + v) * 1.5), b - y2, 2, 1, y2 % 3 ? '#3a8a4a' : '#5aaa5a'); break;
    }
    return (cache[key] = outline(c, rgba(shade(P.fill, -0.6), 0.9)));
  }
  // parallax layers: far (hazy silhouettes) / mid / near (dark, close); haze pulls each layer toward the sky colour
  function background(theme, layer, w, h) {
    var key = 'bg:' + theme + layer + w; if (cache[key]) return cache[key];
    var P = THEME[theme] || THEME.plains, c = canvas(w * SC, h * SC), x = sctx(c.getContext('2d'), SC), r = O.util.rng(O.util.hash(key));
    var skyc = P.sky[1], col = layer === 'far' ? mix(P.far, skyc, 0.25) : layer === 'mid' ? P.mid : shade(P.mid, -0.38);
    var base = layer === 'far' ? h * 0.52 : layer === 'mid' ? h * 0.68 : h * 0.82, i;
    function ridge(amp, step, jag) { x.beginPath(); x.moveTo(0, h); var y0 = base; for (var m = 0; m <= w; m += step) { y0 = base - Math.abs(Math.sin(m * 0.011 + 1.7) * 0.6 + Math.sin(m * 0.029) * 0.4) * amp - r() * jag; x.lineTo(m, y0); } x.lineTo(w, h); x.fill(); }
    // layered canopy: dark underside, mid clusters, lit crown and leaf glints; trunk with a lit edge and branches
    function tree(tx, ty, s, cc) {
      var tr = shade(cc, -0.5), tw = Math.max(2, s * 0.07);
      R(x, tx - tw / 2, ty - s * 0.62, tw, s * 0.62, tr); R(x, tx - tw / 2, ty - s * 0.62, 1, s * 0.62, shade(tr, 0.25)); R(x, tx - s * 0.14, ty - s * 0.56, s * 0.13, 1, tr); R(x, tx + tw / 2, ty - s * 0.5, s * 0.13, 1, tr);
      [[0, -0.72, 0.38, 0.24, -0.22], [-0.24, -0.64, 0.24, 0.17, -0.28], [0.25, -0.64, 0.24, 0.17, -0.25], [-0.12, -0.86, 0.24, 0.17, -0.04], [0.13, -0.84, 0.22, 0.16, 0.0], [-0.04, -0.98, 0.16, 0.11, 0.16]].forEach(function (b) { E(x, tx + b[0] * s, ty + b[1] * s, b[2] * s, b[3] * s, shade(cc, b[4])); });
      for (var q2 = 0; q2 < 7; q2++) R(x, tx - s * 0.28 + r() * s * 0.32, ty - s * (0.8 + r() * 0.22), 2, 1, shade(cc, 0.32));
    }
    x.fillStyle = col;
    if (/sky|cloud|city|storm|wind/.test(theme)) {
      if (layer === 'far') for (i = 0; i < 16; i++) { var cx2 = r() * w, cy2 = base + (r() - 0.3) * h * 0.25; E(x, cx2, cy2, 30 + r() * 40, 8 + r() * 10, shade(col, 0.25)); E(x, cx2 - 10, cy2 - 4, 18 + r() * 20, 6 + r() * 6, shade(col, 0.4)); }
      else if (layer === 'mid') for (i = 0; i < 7; i++) { var ix = r() * w, iy = base - r() * h * 0.25, iw = 30 + r() * 40; x.fillStyle = shade(P.fill, -0.15); x.beginPath(); x.moveTo(ix - iw / 2, iy); x.lineTo(ix + iw / 2, iy); x.lineTo(ix + iw * 0.15, iy + iw * 0.45); x.lineTo(ix - iw * 0.1, iy + iw * 0.4); x.fill(); R(x, ix - iw / 2, iy - 3, iw, 4, P.top); if (theme === 'city') { R(x, ix - 4, iy - 22, 8, 20, '#f0e8d8'); R(x, ix - 1, iy - 30, 2, 9, '#ffd860'); } else tree(ix, iy - 2, 14, shade(P.top, -0.2)); }
      else for (i = 0; i < 10; i++) E(x, r() * w, h * 0.92 + r() * 10, 30 + r() * 30, 10 + r() * 8, shade(col, 0.5));
    } else if (/coral|seacity|seaforest|seamount|deep|abyss/.test(theme)) {
      ridge(layer === 'far' ? h * 0.2 : h * 0.12, 10, 4);
      for (i = 0; i < (layer === 'near' ? 12 : 22); i++) { var kx = r() * w, kh = (layer === 'near' ? 50 : 25) + r() * 60; for (var t2 = 0; t2 < kh; t2 += 2) R(x, kx + Math.sin(t2 * 0.08 + kx) * 3, h - t2, layer === 'near' ? 4 : 3, 2, shade(col, (t2 % 6) ? 0 : 0.1)); }
      if (theme === 'seacity' && layer === 'mid') for (i = 0; i < 5; i++) { var dx2 = r() * w; E(x, dx2, base, 18, 14, shade(col, 0.2)); R(x, dx2 - 2, base - 30, 4, 18, shade(col, 0.25)); }
      if (layer === 'far') { x.fillStyle = 'rgba(200,240,255,0.08)'; for (i = 0; i < 6; i++) { var rx2 = r() * w; x.beginPath(); x.moveTo(rx2, 0); x.lineTo(rx2 + 20, 0); x.lineTo(rx2 + 60, h); x.lineTo(rx2 + 30, h); x.fill(); } } // light shafts
    } else if (/cave|crystal|dwarf|necro|inferno|void/.test(theme)) {
      var n = layer === 'near' ? 10 : 22;
      for (i = 0; i < n; i++) { var sx2 = r() * w, sw = (layer === 'near' ? 14 : 6) + r() * 14, sh2 = (layer === 'near' ? 50 : 20) + r() * 50; x.fillStyle = col; x.beginPath(); x.moveTo(sx2, 0); x.lineTo(sx2 + sw, 0); x.lineTo(sx2 + sw / 2, sh2); x.fill(); x.beginPath(); x.moveTo(sx2, h); x.lineTo(sx2 + sw, h); x.lineTo(sx2 + sw / 2, h - sh2 * 0.8); x.fill(); }
      if (layer === 'mid') for (i = 0; i < 6; i++) { var px2 = r() * w; R(x, px2, h * 0.25, 10 + r() * 8, h * 0.75, shade(col, -0.1)); R(x, px2, h * 0.25, 2, h * 0.75, shade(col, 0.12)); }
      if (theme === 'crystal' || theme === 'void' || theme === 'abyss') for (var q = 0; q < 14; q++) { x.fillStyle = rgba(P.acc, layer === 'far' ? 0.45 : 0.8); var qx = r() * w, qy = h * 0.35 + r() * h * 0.55; x.beginPath(); x.moveTo(qx, qy); x.lineTo(qx + 3, qy - 9); x.lineTo(qx + 6, qy); x.fill(); }
      if (theme === 'dwarf' && layer === 'mid') for (i = 0; i < 4; i++) { var ax = r() * w; R(x, ax, base - 30, 30, 30, shade(col, 0.1)); x.clearRect(ax + 8, base - 22, 14, 22); R(x, ax + 13, base - 26, 4, 3, '#ffc060'); }
      if (theme === 'necro' && layer !== 'far') for (i = 0; i < 8; i++) { var gx2 = r() * w; R(x, gx2, base - 10, 6, 10, shade(col, 0.15)); R(x, gx2 + 2, base - 14, 2, 4, shade(col, 0.15)); }
      if (theme === 'inferno' && layer === 'far') for (i = 0; i < 4; i++) { var lx = r() * w; for (var lf = 0; lf < h; lf += 3) R(x, lx + Math.sin(lf * 0.1) * 2, lf, 4, 3, lf % 9 ? '#ff7a20' : '#ffc040'); }
    } else if (/forest|swamp/.test(theme)) {
      var nt = layer === 'far' ? 40 : layer === 'mid' ? 22 : 9;
      if (layer === 'far') ridge(h * 0.08, 6, 6);
      for (i = 0; i < nt; i++) { var tx2 = r() * w, s3 = (layer === 'far' ? 30 : layer === 'mid' ? 60 : 110) * (0.7 + r() * 0.6); tree(tx2, h - (layer === 'near' ? 0 : h * 0.05), s3, layer === 'far' ? col : shade(col, (r() - 0.5) * 0.2)); }
      if (theme === 'swamp' && layer === 'mid') { x.fillStyle = 'rgba(120,150,110,0.35)'; x.fillRect(0, h * 0.9, w, h * 0.1); }
    } else { // mountains / dunes / hills / coast / volcano
      if (layer === 'far') {
        ridge(h * 0.36, 8, 8);
        if (theme === 'snow' || theme === 'mountain') { x.fillStyle = mix('#ffffff', skyc, 0.2); x.globalCompositeOperation = 'source-atop'; x.fillRect(0, 0, w, base - h * 0.22); x.globalCompositeOperation = 'source-over'; }
        if (theme === 'volcano') { x.fillStyle = shade(col, -0.2); x.beginPath(); x.moveTo(w * 0.3, h); x.lineTo(w * 0.42, base - h * 0.32); x.lineTo(w * 0.5, base - h * 0.32); x.lineTo(w * 0.62, h); x.fill(); R(x, w * 0.42, base - h * 0.33, w * 0.08, 3, '#ff8030'); }
      } else if (layer === 'mid') {
        ridge(theme === 'desert' ? h * 0.12 : h * 0.18, 6, theme === 'desert' ? 0 : 4);
        if (theme === 'desert') { x.globalCompositeOperation = 'source-atop'; x.fillStyle = shade(col, 0.18); x.fillRect(0, 0, w, base - h * 0.08); x.globalCompositeOperation = 'source-over'; }
        else if (theme !== 'volcano') for (i = 0; i < 18; i++) tree(r() * w, base - r() * h * 0.05, 18 + r() * 14, shade(col, -0.12));
        if (theme === 'coast') { R(x, 0, h * 0.86, w, h * 0.14, '#3a8ac8'); for (i = 0; i < 30; i++) R(x, r() * w, h * 0.87 + r() * h * 0.12, 6, 1, '#a8dcff'); }
      } else {
        ridge(h * 0.1, 5, 3);
        for (i = 0; i < 8; i++) { if (theme === 'desert' || theme === 'volcano') E(x, r() * w, base, 10 + r() * 10, 6, shade(col, -0.1)); else tree(r() * w, base + 4, 40 + r() * 30, shade(col, -0.05)); }
      }
    }
    // atmospheric perspective: farther layers fade into the sky near their base
    x.globalCompositeOperation = 'source-atop';
    var g = x.createLinearGradient(0, base - h * 0.35, 0, h);
    g.addColorStop(0, rgba(skyc, layer === 'far' ? 0.15 : 0)); g.addColorStop(1, rgba(skyc, layer === 'far' ? 0.6 : layer === 'mid' ? 0.32 : 0.1));
    x.fillStyle = g; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'source-over';
    return (cache[key] = c);
  }
  // drifting cloud strip for skies that are visible
  function clouds(theme, w) {
    var key = 'cl:' + theme + w; if (cache[key]) return cache[key];
    var c = canvas(w * SC, 110 * SC), x = sctx(c.getContext('2d'), SC), r = O.util.rng(O.util.hash(key)), col = theme === 'storm' ? '#8a8aa0' : theme === 'volcano' ? '#a07060' : '#ffffff';
    for (var i = 0; i < 9; i++) { var cx2 = r() * w, cy2 = 18 + r() * 70, s = 0.6 + r(); x.globalAlpha = 0.55 + r() * 0.3; E(x, cx2, cy2, 26 * s, 6 * s, col); E(x, cx2 - 12 * s, cy2 - 4 * s, 14 * s, 6 * s, col); E(x, cx2 + 10 * s, cy2 - 3 * s, 12 * s, 5 * s, col); x.globalAlpha = 0.25; E(x, cx2, cy2 + 3 * s, 24 * s, 3 * s, shade(col, -0.25)); }
    x.globalAlpha = 1;
    return (cache[key] = c);
  }
  // soft additive light sprite
  function glow(col, r) {
    var key = 'gl:' + col + r; if (cache[key]) return cache[key];
    var c = canvas(r * 2, r * 2), x = c.getContext('2d'), g = x.createRadialGradient(r, r, 0, r, r, r);
    g.addColorStop(0, rgba(col, 0.75)); g.addColorStop(0.35, rgba(col, 0.3)); g.addColorStop(1, rgba(col, 0));
    x.fillStyle = g; x.fillRect(0, 0, r * 2, r * 2);
    return (cache[key] = c);
  }
  function vignette(w, h) {
    var key = 'vig:' + w + 'x' + h; if (cache[key]) return cache[key];
    var c = canvas(w, h), x = c.getContext('2d'), g = x.createRadialGradient(w / 2, h * 0.55, h * 0.35, w / 2, h * 0.55, w * 0.62);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(8,4,16,0.38)'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    return (cache[key] = c);
  }
  // village buildings and props (32x32, bottom-centre anchored); campfire / forge / altar animate by frame
  function station(type, frame) {
    var key = 'st:' + type + (frame % 4); if (cache[key]) return cache[key];
    var c = canvas(36 * SC, 36 * SC), x = sctx(c.getContext('2d'), SC), b = 35, f = frame % 4;
    function house(wall, roof, sign) {
      R(x, 6, b - 18, 24, 18, wall); R(x, 6, b - 18, 24, 2, shade(wall, 0.2)); R(x, 6, b - 18, 1, 18, shade(wall, 0.15)); R(x, 29, b - 18, 1, 18, shade(wall, -0.3));
      for (var i = 0; i < 9; i++) R(x, 3 + i * 1.5, b - 19 - i, 30 - i * 3, 1, i === 0 ? shade(roof, -0.3) : i % 3 === 0 ? shade(roof, 0.15) : roof);
      R(x, 15, b - 10, 6, 10, '#5a3a22'); R(x, 16, b - 9, 4, 9, '#7a5030'); R(x, 19, b - 5, 1, 1, '#ffd060');
      R(x, 9, b - 14, 4, 4, '#ffd880'); R(x, 23, b - 14, 4, 4, '#ffd880'); R(x, 11, b - 14, 1, 4, '#8a6a4a'); R(x, 25, b - 14, 1, 4, '#8a6a4a');
      if (sign) { R(x, 27, b - 24, 8, 6, '#c8a060'); R(x, 28, b - 23, 6, 4, sign); }
    }
    switch (type) {
      case 'inn': house('#c8a070', '#a0402a', '#e04040'); break;
      case 'shop': house('#d8c8a0', '#3a6aa8', '#40a0ff'); for (var a = 0; a < 6; a++) R(x, 6 + a * 4, b - 18, 4, 3, a % 2 ? '#ffffff' : '#3a8ac8'); break;
      case 'bank': R(x, 5, b - 20, 26, 20, '#d8d0c0'); R(x, 4, b - 23, 28, 3, '#b8b0a0'); for (var cl = 0; cl < 4; cl++) R(x, 8 + cl * 6, b - 18, 2, 16, '#f0e8d8'); R(x, 15, b - 30, 6, 6, '#e8c050'); R(x, 17, b - 28, 2, 2, '#a07a20'); break;
      case 'board': R(x, 8, b - 18, 2, 18, '#6a4a2a'); R(x, 26, b - 18, 2, 18, '#6a4a2a'); R(x, 6, b - 22, 24, 12, '#8a6a4a'); R(x, 6, b - 22, 24, 1, '#a88a64'); R(x, 8, b - 20, 6, 5, '#f0e8d0'); R(x, 16, b - 19, 5, 6, '#e8dcc0'); R(x, 23, b - 20, 5, 4, '#f0e0c0'); break;
      case 'altar': R(x, 10, b - 8, 16, 8, '#8a8a9a'); R(x, 8, b - 10, 20, 3, '#a8a8b8'); var ay = b - 20 + Math.round(Math.sin(f * Math.PI / 2)); x.fillStyle = '#c080ff'; x.beginPath(); x.moveTo(18, ay - 6); x.lineTo(22, ay); x.lineTo(18, ay + 6); x.lineTo(14, ay); x.fill(); R(x, 17, ay - 3, 1, 4, '#ffffff'); break;
      case 'workbench': R(x, 6, b - 12, 24, 3, '#8a6a3a'); R(x, 6, b - 12, 24, 1, '#a88a5a'); R(x, 8, b - 9, 2, 9, '#6a4a2a'); R(x, 26, b - 9, 2, 9, '#6a4a2a'); R(x, 12, b - 15, 6, 3, '#9aa0b0'); R(x, 21, b - 16, 2, 4, '#7a5a3a'); break;
      case 'forge': R(x, 4, b - 22, 18, 22, '#6a5a50'); R(x, 4, b - 22, 18, 2, '#8a7a6a'); R(x, 14, b - 32, 6, 10, '#5a4a40'); R(x, 8, b - 12, 10, 8, '#2a1a10'); R(x, 9, b - 11 + (f % 2), 8, 7 - (f % 2), f % 2 ? '#ff7a20' : '#ffb040'); R(x, 24, b - 8, 10, 3, '#4a4a55'); R(x, 27, b - 5, 4, 5, '#3a3a45'); break;
      case 'auction': R(x, 6, b - 16, 24, 16, '#4aa070'); for (var t = 0; t < 7; t++) R(x, 4 + t * 2, b - 17 - t, 28 - t * 4, 1, t % 2 ? '#ffffff' : '#3a8a5a'); R(x, 15, b - 10, 6, 10, '#2a5a3a'); R(x, 27, b - 26, 2, 10, '#6a4a2a'); R(x, 25, b - 28, 6, 3, '#e8c050'); break;
      case 'house': house('#c8b090', '#7a4a5a', null); break;
      case 'campfire':
        R(x, 11, b - 3, 14, 3, '#5a3a20'); R(x, 13, b - 4, 10, 2, '#7a5030');
        var fl = [[0, 9, '#ff6020'], [1, 7, '#ffa040'], [2, 4, '#ffe080']];
        fl.forEach(function (q) { var hh = q[1] + ((f + q[0]) % 2) * 2; R(x, 18 - 3 + q[0], b - 3 - hh, 6 - q[0] * 2, hh, q[2]); });
        break;
    }
    return (cache[key] = outline(rimLight(c), '#1a1020'));
  }
  // swirling portal oval (6 frames); kind: plain | gate | transport | secret
  function portal(kind, frame) {
    var key = 'pt:' + kind + (frame % 6); if (cache[key]) return cache[key];
    var c = canvas(20 * SC, 32 * SC), x = sctx(c.getContext('2d'), SC), col = { gate: '#a070ff', transport: '#ffd060', secret: '#60ffb0' }[kind] || '#60d8ff';
    for (var ring = 0; ring < 4; ring++) { x.globalAlpha = 0.25 + ring * 0.18; E(x, 10, 16, 8 - ring * 2, 14 - ring * 3, ring % 2 ? shade(col, 0.3) : col); }
    x.globalAlpha = 1;
    for (var i = 0; i < 6; i++) { var a = (i / 6 + frame / 6) * Math.PI * 2; R(x, 10 + Math.cos(a) * 6, 16 + Math.sin(a) * 11, 2, 1, '#ffffff'); }
    return (cache[key] = c);
  }
  // ---------------- icons ----------------
  var POTION = { hp: '#e04040', mp: '#4060e0', end: '#e0b030' };
  function itemIcon(id, def, world) {
    var key = 'icon:' + id + (world ? ':w' : ''); if (cache[key]) return cache[key];
    var c = world ? canvas(14 * SC, 14 * SC) : canvas(14, 14), x = world ? sctx(c.getContext('2d'), SC) : c.getContext('2d'), d = def || {};
    var gcol = O.DATA.T.gradeColors[Math.min(5, d.grade || 1)] || '#fff';
    var cat = d.cat;
    if (cat === 'con' || cat === 'book' || cat === 'tool') {
      if (/potion/.test(id)) { var pc = /mp/.test(id) ? POTION.mp : /end/.test(id) ? POTION.end : POTION.hp; R(x, 5, 2, 4, 2, '#d8d8d8'); E(x, 7, 8, 4, 4, pc); R(x, 5, 6, 2, 2, '#ffffff'); }
      else if (/meal|stew|feast|fish_grill|dish/.test(id)) { E(x, 7, 9, 5, 3, '#c8c8c8'); E(x, 7, 8, 4, 2, '#d08040'); }
      else if (/elixir|antidote|cure|flask/.test(id)) { R(x, 5, 1, 4, 3, '#a0a0a0'); E(x, 7, 8, 4, 5, /cold|ice/.test(id) ? '#80e0ff' : /heat/.test(id) ? '#ff8040' : /pressure/.test(id) ? '#4080ff' : '#80e080'); }
      else if (cat === 'book') { R(x, 3, 2, 8, 10, '#7a3a2a'); R(x, 4, 3, 6, 8, '#e8dcc0'); }
      else if (/lute/.test(id)) { E(x, 6, 9, 3, 3, '#a0682a'); R(x, 7, 2, 1, 6, '#6a4a2a'); }
      else { R(x, 3, 3, 8, 8, '#a08a6a'); R(x, 4, 4, 6, 6, '#c8b08a'); }
    } else if (cat === 'wpn' || cat === 'shd' || cat === 'oo') {
      var w = d.wtype || (d.onlyOne ? 'sword' : 'sword');
      O.rig.weapon(x, d.onlyOne || w, w === 'bow' ? [5, 7] : [3, 11], w === 'bow' ? 90 : 135, {}, 1);
      if (cat === 'oo') { x.globalCompositeOperation = 'source-atop'; R(x, 0, 0, 14, 14, 'rgba(255,200,60,0.4)'); x.globalCompositeOperation = 'source-over'; }
    } else if (cat === 'art') { x.strokeStyle = '#e0c060'; x.beginPath(); x.arc(7, 6, 4, 0, Math.PI * 2); x.stroke(); R(x, 6, 10, 3, 3, /ring/.test(id) ? '#c060ff' : '#60c0ff'); }
    else if (cat === 'fas') { R(x, 3, 3, 8, 9, FASHION[id] || '#7a8a5a'); R(x, 1, 3, 2, 5, FASHION[id] || '#7a8a5a'); R(x, 11, 3, 2, 5, FASHION[id] || '#7a8a5a'); }
    else if (cat === 'trade') { R(x, 2, 4, 10, 8, '#a07a4a'); R(x, 2, 4, 10, 2, '#c8a070'); R(x, 6, 4, 2, 8, '#6a4a2a'); }
    else if (cat === 'key') { R(x, 3, 2, 8, 10, '#f0e8d0'); R(x, 4, 4, 6, 1, '#6a5a4a'); R(x, 4, 6, 6, 1, '#6a5a4a'); R(x, 8, 9, 3, 3, '#c03030'); }
    else { nodeShape(x, d.node || (d.byp ? 'byp' : 'mat'), d.grade || 1); }
    R(x, 0, 13, 14, 1, gcol);
    return (cache[key] = outline(c, '#120a14'));
  }
  function nodeShape(x, t, g) {
    switch (t) {
      case 'herb': case 'cactus': case 'seaweed': case 'mushroom': R(x, 6, 6, 1, 6, '#3f7a3a'); E(x, 5, 6, 3, 2, t === 'mushroom' ? '#c84a3a' : '#5fc04a'); E(x, 9, 8, 3, 2, '#4aa03a'); break;
      case 'tree': R(x, 3, 6, 8, 5, '#8a5a2a'); E(x, 3, 8, 2, 3, '#c8a070'); break;
      case 'ore': case 'obsidian': case 'stone': E(x, 7, 8, 5, 4, t === 'obsidian' ? '#2a2030' : '#7a7a80'); R(x, 5, 7, 2, 2, ['', '#c87a40', '#d8d8e0', '#80e0ff', '#c080ff', '#ffd040'][g] || '#c87a40'); break;
      case 'fish': case 'shell': case 'pearl': E(x, 7, 7, 5, 3, t === 'pearl' ? '#f0f0ff' : '#80b0d0'); R(x, 2, 6, 2, 3, '#6090b0'); break;
      case 'crystal': case 'ice': case 'windcrystal': case 'voidshard': x.fillStyle = t === 'voidshard' ? '#c040ff' : t === 'ice' ? '#c0f0ff' : '#d080ff'; x.beginPath(); x.moveTo(7, 1); x.lineTo(11, 7); x.lineTo(7, 13); x.lineTo(3, 7); x.fill(); break;
      case 'coral': R(x, 6, 4, 2, 8, '#ff7a7a'); R(x, 3, 6, 2, 5, '#ff9a8a'); R(x, 9, 5, 2, 6, '#ff8a7a'); break;
      case 'cloud': E(x, 7, 8, 5, 3, '#ffffff'); break;
      case 'bone': R(x, 3, 6, 8, 2, '#e8e0d0'); E(x, 3, 7, 2, 2, '#e8e0d0'); E(x, 11, 7, 2, 2, '#e8e0d0'); break;
      default: E(x, 7, 8, 4, 4, '#a08060'); R(x, 6, 6, 2, 2, '#e0c090');
    }
  }
  function nodeIcon(type) {
    var key = 'node:' + type; if (cache[key]) return cache[key];
    var c = canvas(16 * SC, 16 * SC), x = sctx(c.getContext('2d'), SC);
    var map = { fossil: 'bone', rune: 'stone', relic: 'stone', farmplot: 'herb', sapling: 'herb', scenic: 'crystal', docs: 'tree', score: 'bone', clue: 'voidshard', memory: 'crystal',
      shadow: 'voidshard', anomaly: 'voidshard', meteor: 'ore', gate: 'voidshard', debris: 'stone', fire: 'obsidian', acro: 'cloud', tradegoods: 'tree', gamble: 'crystal' };
    if (type === 'livestock' || type === 'livestock_wild') { var s = monster({ body: 'beast', seed: O.util.hash(type), palette: ['#e8e0d0', '#ffffff', '#8a7a6a'] }, 1.0, 0.9, 1, 0); x.drawImage(s, 0, 0, 16, 16); return (cache[key] = c); }
    if (type === 'injured') { R(x, 2, 11, 10, 3, '#8a6a4a'); E(x, 12, 11, 2, 2, '#f2c9a0'); R(x, 2, 14, 4, 1, '#3a2a22'); R(x, 6, 3, 4, 4, '#ff3030'); R(x, 7, 2, 2, 6, '#ff3030'); R(x, 5, 4, 6, 2, '#ff3030'); return (cache[key] = outline(c)); }
    nodeShape(x, map[type] || type, 2);
    return (cache[key] = outline(c));
  }
  // ---- generated art (tools/gen_art.py). Each image ships as a script holding a PNG data URI, listed in O.ART
  // (assets/index.js): a data URI never taints the canvas, also when the Android app runs from file://. Getters return null
  // until the image has loaded, or for good if it was never generated, and callers then keep the procedural art.
  var imgs = {};
  function img(key) {
    if (!(key in imgs)) {
      imgs[key] = null;
      if (typeof document === 'undefined' || !(O.ART && O.ART[key])) return null;
      var sc = document.createElement('script');
      sc.onload = function () {
        var data = O.ARTDATA && O.ARTDATA[key], im = new Image();
        if (!data) { imgs[key] = false; return; }
        delete O.ARTDATA[key]; sc.remove();
        im.onload = function () { imgs[key] = im; };
        im.onerror = function () { imgs[key] = false; };
        im.src = data;
      };
      sc.onerror = function () { imgs[key] = false; };
      sc.src = 'assets/pack/' + key.replace('/', '_') + '.js';
      document.head.appendChild(sc);
    }
    return imgs[key] || null;
  }
  // realm panorama (pixel art, horizontally seamless) blown up by a whole factor so its pixels stay crisp blocks;
  // .tone = mean colour of its lower part
  function backdrop(theme, variant, h) {
    var im = img('bg/' + theme + '_' + variant); if (!im) return null;
    var key = 'bd:' + theme + variant + h; if (cache[key]) return cache[key];
    var k = Math.max(1, Math.round(h / im.height)), c = canvas(im.width * k, im.height * k), g = c.getContext('2d');
    g.imageSmoothingEnabled = false; g.drawImage(im, 0, 0, c.width, c.height);
    h = c.height;
    if (!c.tone) {
      var d = c.getContext('2d').getImageData(0, Math.round(h * 0.55), c.width, h - Math.round(h * 0.55)).data, t = [0, 0, 0], n = 0;
      for (var i = 0; i < d.length; i += 4 * 7) { t[0] += d[i]; t[1] += d[i + 1]; t[2] += d[i + 2]; n++; }
      c.tone = hex(t[0] / n, t[1] / n, t[2] / n);
    }
    return (cache[key] = c);
  }
  // monster sprite from the generator, re-made as pixel art at its exact on-screen height: area downscale, hard alpha,
  // every pixel snapped back to the sprite's own palette, lone pixels removed; then the nocturnal / G4+ tint and the shared
  // rim light and outline. Faces right like the procedural sprites.
  function monsterArt(id, hpx, grade, night) {
    var key = 'ma:' + id + hpx + ':' + (grade >= 4 ? 1 : 0) + (night ? 'n' : '');
    if (cache[key]) return cache[key];
    var im = img('mon/' + id); if (!im) return null;
    var h = Math.max(8, Math.round(hpx)), w = Math.max(4, Math.round(im.width * h / im.height));
    var c = canvas(w + 2, h + 2), g = c.getContext('2d'), pal = palette(im);
    g.imageSmoothingEnabled = h < im.height; g.imageSmoothingQuality = 'high'; g.drawImage(im, 1, 1, w, h);
    var d = g.getImageData(0, 0, c.width, c.height), p = d.data;
    for (var i = 0; i < p.length; i += 4) {
      if (p[i + 3] <= 120) { p[i + 3] = 0; continue; }
      var best = 0, bd = 1e9;
      for (var j = 0; j < pal.length; j += 3) { var dr = p[i] - pal[j], dg = p[i + 1] - pal[j + 1], db = p[i + 2] - pal[j + 2], dd = dr * dr + dg * dg + db * db; if (dd < bd) { bd = dd; best = j; } }
      p[i] = pal[best]; p[i + 1] = pal[best + 1]; p[i + 2] = pal[best + 2]; p[i + 3] = 255;
    }
    despeck(p, c.width, c.height);
    g.putImageData(d, 0, 0);
    if (night || grade >= 4) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = night ? 'rgba(40,16,80,0.38)' : 'rgba(255,220,120,0.16)'; g.fillRect(0, 0, c.width, c.height); g.globalCompositeOperation = 'source-over'; }
    return (cache[key] = outline(rimLight(c)));
  }

  function palette(im) { // the sprite's own colours (its pack is palette-reduced), read once
    if (im.pal) return im.pal;
    var c = canvas(im.width, im.height), g = c.getContext('2d'); g.drawImage(im, 0, 0);
    var p = g.getImageData(0, 0, c.width, c.height).data, seen = {}, pal = [];
    for (var i = 0; i < p.length; i += 4) { if (p[i + 3] < 128) continue; var k = p[i] << 16 | p[i + 1] << 8 | p[i + 2]; if (!seen[k]) { seen[k] = 1; pal.push(p[i], p[i + 1], p[i + 2]); } }
    return (im.pal = pal.length ? pal : [0, 0, 0]);
  }
  // pixel-art clean-up: a lone opaque dot goes, a pixel with no same-coloured neighbour takes the most common neighbour colour
  function despeck(p, w, h) {
    var o = new Uint8ClampedArray(p);
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var i = (y * w + x) * 4; if (!p[i + 3]) continue;
      var opaque = 0, same = 0, cnt = {}, bestK = -1, bestN = 0;
      for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
        var xx = x + dx, yy = y + dy; if ((!dx && !dy) || xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        var j = (yy * w + xx) * 4; if (!p[j + 3]) continue;
        if (!dx || !dy) opaque++;
        if (p[j] === p[i] && p[j + 1] === p[i + 1] && p[j + 2] === p[i + 2]) { same++; continue; }
        var k = p[j] << 16 | p[j + 1] << 8 | p[j + 2]; cnt[k] = (cnt[k] || 0) + 1; if (cnt[k] > bestN) { bestN = cnt[k]; bestK = k; }
      }
      if (!opaque) o[i + 3] = 0;
      else if (!same && bestK >= 0) { o[i] = bestK >> 16 & 255; o[i + 1] = bestK >> 8 & 255; o[i + 2] = bestK & 255; }
    }
    p.set(o);
  }

  return { PX: PX, SC: SC, rimLight: rimLight, sctx: sctx, lookFor: lookFor, npcLook: npcLook, avatarSprite: avatarSprite, silhouette: silhouette, monster: monster, tile: tile, background: background, itemIcon: itemIcon,
    img: img, backdrop: backdrop, monsterArt: monsterArt,
    decor: decor, DECOR: DECOR, clouds: clouds, glow: glow, vignette: vignette, station: station, portal: portal, mix: mix, rgba: rgba,
    nodeIcon: nodeIcon, THEME: THEME, shade: shade, FAM_COLOR: FAM_COLOR, canvas: canvas, outline: outline, rgb: rgb };
})();
