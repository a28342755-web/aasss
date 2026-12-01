// Procedural 2D dot (pixel) art: characters, 15 monster body types × element palettes, NPC races, tiles, backgrounds,
// item & node icons. Everything is drawn at native resolution into cached offscreen canvases with an outline pass.
var O = globalThis.O || (globalThis.O = {});

O.sprites = (function () {
  var cache = {};
  function canvas(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  function rgb(hex) { var n = parseInt(hex.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function hex(r, g, b) { return '#' + [r, g, b].map(function (v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? '0' : '') + v.toString(16); }).join(''); }
  function shade(c, a) { var p = rgb(c); return a >= 0 ? hex(p[0] + (255 - p[0]) * a, p[1] + (255 - p[1]) * a, p[2] + (255 - p[2]) * a) : hex(p[0] * (1 + a), p[1] * (1 + a), p[2] * (1 + a)); }
  function R(ctx, x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
  function E(ctx, cx, cy, rx, ry, c) { // filled ellipse, pixel stepped
    ctx.fillStyle = c;
    for (var y = -ry; y <= ry; y++) { var w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry + 0.01)))); ctx.fillRect(Math.round(cx - w), Math.round(cy + y), w * 2 + 1, 1); }
  }
  function outline(c, col) {
    var ctx = c.getContext('2d'), w = c.width, h = c.height;
    var d = ctx.getImageData(0, 0, w, h), s = d.data, o = new Uint8ClampedArray(s);
    var oc = rgb(col || '#1a1020');
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var i = (y * w + x) * 4; if (s[i + 3] > 0) continue;
      var n = (x > 0 && s[i - 1] > 0) || (x < w - 1 && s[i + 7] > 0) || (y > 0 && s[i - w * 4 + 3] > 0) || (y < h - 1 && s[i + w * 4 + 3] > 0);
      if (n) { o[i] = oc[0]; o[i + 1] = oc[1]; o[i + 2] = oc[2]; o[i + 3] = 255; }
    }
    d.data.set(o); ctx.putImageData(d, 0, 0);
    return c;
  }
  function flip(src) { var c = canvas(src.width, src.height), x = c.getContext('2d'); x.translate(src.width, 0); x.scale(-1, 1); x.drawImage(src, 0, 0); return c; }

  // ---------------- humanoids (players, NPCs, humanoid monsters) ----------------
  var SKIN = ['#f2c9a0', '#e0a878', '#b97a52', '#7d4f33'], HAIR = ['#2b1d16', '#6b3d1e', '#c9a050', '#d8d8d8', '#a33a2a', '#3a4fa0'];
  var CLOTH = ['#3f6fb5', '#b54a3f', '#3f9b5a', '#8a5ab5', '#c8a040', '#4a4a5a', '#d07a30', '#2f8f9f'];
  var FAM_COLOR = { knight: '#8a9bb5', warrior: '#a8483a', lancer: '#4a7ab0', archer: '#4f8a3f', rogue: '#3a3a4a', mage: '#5a3fa0', summoner: '#3f8a8a', cleric: '#e8e0c0',
    martial: '#c87a2a', huntsman: '#6a5a3a', swordsman: '#2f4f7f', tactician: '#7f6f2f', farm: '#7aa04a', craft: '#8a6a4a', econ: '#c8a040', academic: '#4a5aa0',
    art: '#c84a8a', social: '#4a8ac8', unique: '#6a2a6a' };
  function humanoid(o) {
    // o: {w,h,skin,hair,cloth,cloth2,race,pose,frame,weapon,beard,hood,cape,tail}
    var key = 'hum:' + JSON.stringify(o);
    if (cache[key]) return cache[key];
    var W = 22, H = 30, c = canvas(W, H), x = c.getContext('2d');
    var cx = 11, by = 29, pose = o.pose || 'idle', f = o.frame || 0;
    var dwarf = o.race === 'dwarf', mer = o.race === 'merfolk';
    var legH = dwarf ? 5 : 8, bodyH = dwarf ? 8 : 9, headR = 4;
    var hipY = by - legH, neckY = hipY - bodyH, headCY = neckY - headR + 1;
    if (pose === 'dead') { // lying down
      R(x, 2, by - 5, 18, 5, o.cloth); R(x, 15, by - 7, 6, 6, o.skin); R(x, 16, by - 8, 6, 3, o.hair);
      return (cache[key] = outline(c));
    }
    var bob = pose === 'idle' ? (f % 2) : 0;
    // legs / tail
    var cl2 = o.cloth2 || shade(o.cloth, -0.35);
    if (mer) {
      R(x, cx - 3, hipY - bob, 6, legH - 2, '#3fa0a0'); R(x, cx - 2, by - 3, 5, 2, '#2f8080'); R(x, cx - 4 + (f % 2), by - 2, 8, 2, '#5fc0b0');
    } else {
      var l = [0, 0], st = pose === 'walk' ? [[-2, 1], [0, 0], [2, -1], [0, 0]][f % 4] : pose === 'jump' ? [-1, 1] : [0, 0];
      R(x, cx - 3 + st[0], hipY - bob, 3, legH + bob - (pose === 'jump' ? 2 : 0), cl2);
      R(x, cx + 1 + st[1], hipY - bob, 3, legH + bob - (pose === 'jump' ? 3 : 0), cl2);
      R(x, cx - 3 + st[0], by - 1 - (pose === 'jump' ? 2 : 0), 3, 1, '#3a2a20'); R(x, cx + 1 + st[1], by - 1 - (pose === 'jump' ? 3 : 0), 3, 1, '#3a2a20');
    }
    // body
    R(x, cx - 4, neckY - bob, 8, bodyH, o.cloth);
    R(x, cx - 4, neckY - bob, 8, 2, shade(o.cloth, 0.25));
    R(x, cx - 4, hipY - 2 - bob, 8, 1, shade(o.cloth, -0.4)); // belt
    if (o.cape) R(x, cx - 5, neckY - bob, 2, bodyH + 2, o.cape);
    // arms
    var armY = neckY + 1 - bob;
    if (pose === 'attack') { R(x, cx + 3, armY, 6, 2, o.cloth); R(x, cx + 8, armY, 2, 2, o.skin); R(x, cx - 5, armY + 1, 2, 5, o.cloth); }
    else if (pose === 'cast') { R(x, cx - 6, armY - 4, 2, 6, o.cloth); R(x, cx + 4, armY - 4, 2, 6, o.cloth); R(x, cx - 6, armY - 5, 2, 2, o.skin); R(x, cx + 4, armY - 5, 2, 2, o.skin); }
    else if (pose === 'climb') { R(x, cx - 5, armY - 3 + (f % 2) * 2, 2, 6, o.cloth); R(x, cx + 3, armY - 1 - (f % 2) * 2, 2, 6, o.cloth); }
    else { var sw = pose === 'walk' ? [1, 0, -1, 0][f % 4] : 0; R(x, cx - 6, armY + sw, 2, 6, o.cloth); R(x, cx + 4, armY - sw, 2, 6, o.cloth); R(x, cx - 6, armY + 6 + sw, 2, 1, o.skin); R(x, cx + 4, armY + 6 - sw, 2, 1, o.skin); }
    // head
    E(x, cx, headCY - bob, headR, headR, o.skin);
    if (pose !== 'climb') { R(x, cx + 1, headCY - bob, 1, 1, '#1a1020'); R(x, cx + 3, headCY - bob, 1, 1, '#1a1020'); }
    // hair / hood
    if (o.hood) { E(x, cx, headCY - 1 - bob, headR + 1, headR, o.hood); R(x, cx - headR - 1, headCY - bob, 2, 4, o.hood); }
    else { E(x, cx - 1, headCY - 3 - bob, headR, 2, o.hair); R(x, cx - headR, headCY - 2 - bob, 2, 4, o.hair); }
    if (o.beard || dwarf) R(x, cx - 1, headCY + 2 - bob, 5, 3, o.hair);
    if (o.race === 'skyfolk') { R(x, cx - 9, neckY - 2 - bob + (f % 2), 5, 3, '#ffffff'); R(x, cx - 10, neckY - bob + (f % 2), 4, 3, '#e8f0ff'); }
    if (o.race === 'spirit') { x.globalCompositeOperation = 'source-atop'; R(x, 0, 0, W, H, 'rgba(160,255,200,0.35)'); x.globalCompositeOperation = 'source-over'; }
    // weapon
    drawWeapon(x, o.weapon, pose, cx, armY, f);
    return (cache[key] = outline(c));
  }
  function drawWeapon(x, w, pose, cx, ay, f) {
    if (!w) return;
    var ext = pose === 'attack', hx = ext ? cx + 9 : cx + 5, hy = ext ? ay : ay + 5;
    switch (w) {
      case 'sword': case 'pixel_cutter': R(x, hx, hy - (ext ? 1 : 7), ext ? 9 : 1, ext ? 1 : 8, '#d8e0f0'); R(x, hx - (ext ? 1 : 1), hy, 3, 1, '#8a6a3a'); break;
      case 'axe': case 'goliath_hammer': case 'wreck_anchor': case 'atlantis_key': case 'ceres_scythe':
        R(x, hx, hy - 7, 1, 9, '#7a5a3a'); R(x, hx, hy - 8, 4, 3, w === 'axe' ? '#b8c0c8' : '#c8a050'); break;
      case 'spear': case 'aeolus_vane': case 'morpheus_net': R(x, hx - (ext ? 2 : 0), hy - (ext ? 0 : 11), ext ? 14 : 1, ext ? 1 : 14, '#8a6a3a'); R(x, hx + (ext ? 11 : 0), hy - (ext ? 1 : 13), 2, 3, '#d8e0f0'); break;
      case 'bow': R(x, hx, hy - 6, 1, 12, '#8a5a2a'); R(x, hx - 2, hy - 6, 2, 1, '#8a5a2a'); R(x, hx - 2, hy + 5, 2, 1, '#8a5a2a'); R(x, hx - 2, hy - 5, 1, 10, '#e8e8d8'); break;
      case 'staff': case 'solarium_sundial': case 'prism_fork': case 'iris_brush': R(x, hx, hy - 10, 1, 13, '#6a4a2a'); R(x, hx - 1, hy - 12, 3, 3, w === 'staff' ? '#7fd0ff' : '#ffd060'); break;
      case 'dagger': case 'red_hwatu': R(x, hx, hy - (ext ? 0 : 3), ext ? 4 : 1, ext ? 1 : 4, w === 'red_hwatu' ? '#d02020' : '#d8e0f0'); break;
      case 'book': case 'golden_abacus': case 'metatron_quill': case 'seraphim_baton': case 'siren_conch': R(x, hx - 1, hy - 2, 4, 5, w === 'book' ? '#7a3a2a' : '#d8b040'); R(x, hx, hy - 1, 2, 3, '#f0e8d0'); break;
      case 'shield': R(x, cx - 8, ay, 4, 7, '#8a9bb5'); R(x, cx - 7, ay + 1, 2, 5, '#c8d0e0'); break;
      case 'abyss_gauge': R(x, hx - 1, hy - 1, 3, 3, '#3a7ab0'); break;
    }
  }
  function playerFrames(look, family, fashion, weapon) {
    var key = 'pf:' + JSON.stringify([look, family, fashion, weapon]);
    if (cache[key]) return cache[key];
    var cloth = fashion && FASHION[fashion] ? FASHION[fashion] : (FAM_COLOR[family] || CLOTH[(look && look.color) || 0]);
    var base = { skin: SKIN[(look && look.skin) || 0], hair: HAIR[(look && look.hair) || 0], cloth: cloth, weapon: weapon, cape: family === 'knight' || family === 'cleric' ? shade(cloth, -0.3) : null,
      hood: family === 'rogue' || family === 'mage' ? shade(cloth, -0.2) : null };
    var poses = { idle: 2, walk: 4, jump: 1, attack: 1, climb: 2, cast: 1, dead: 1, hurt: 1 };
    var out = {};
    for (var p in poses) { out[p] = []; for (var i = 0; i < poses[p]; i++) { var s = humanoid(Object.assign({}, base, { pose: p === 'hurt' ? 'idle' : p, frame: i })); out[p].push([s, flip(s)]); } }
    return (cache[key] = out);
  }
  var FASHION = { fas_novice: '#7a8a5a', fas_knight: '#8a9bb5', fas_desert: '#d8b878', fas_snow: '#e8eef8', fas_sky: '#f8f4e8', fas_sea: '#3fa0a0', fas_noble: '#8a2a5a', fas_social: '#c8a040' };
  function npcSprite(npc) {
    var h = O.util.hash(npc.id);
    var role = (npc.title + npc.name + npc.type);
    var cloth = /사제|신관|대사제/.test(role) ? '#e8e0c0' : /경비|감시|교관|기사/.test(role) ? '#6a7a95' : /상인|잡화|브로커/.test(role) ? '#c88a3a' : /연구|학자|스콜라|현자/.test(role) ? '#4a5aa0'
      : /촌장|행정관|총리|시종장/.test(role) ? '#8a3a5a' : /광부|채굴|대장장이|장인/.test(role) ? '#7a5a3a' : CLOTH[h % CLOTH.length];
    var s = humanoid({ skin: SKIN[h % 4], hair: HAIR[(h >> 3) % 6], cloth: cloth, race: npc.race, pose: 'idle', frame: 0, beard: /촌장|광부|대장장이/.test(role) && h % 2 === 0,
      hood: /브로커|밀수|도굴꾼/.test(role) ? '#3a3040' : null, weapon: /경비|감시|교관/.test(role) ? 'spear' : null });
    return s;
  }

  // ---------------- monsters ----------------
  function monster(cls, w, h, grade, frame, night) {
    var key = 'mon:' + cls.body + cls.seed + ':' + w + 'x' + h + ':' + frame + (night ? 'n' : '');
    if (cache[key]) return cache[key];
    var pal = cls.palette, base = night ? shade(pal[0], -0.35) : pal[0], light = pal[1], dark = pal[2];
    var W = Math.max(8, Math.round(w * 16)), Hh = Math.max(8, Math.round(h * 16));
    var c = canvas(W + 4, Hh + 4), x = c.getContext('2d');
    var r = O.util.rng(cls.seed + frame * 7), cx = (W + 4) / 2, by = Hh + 2;
    var bob = frame % 2;
    switch (cls.body) {
      case 'slime':
        E(x, cx, by - Hh * 0.35 + bob, W * 0.45, Hh * 0.35 - bob, base); E(x, cx - W * 0.12, by - Hh * 0.5, W * 0.12, Hh * 0.1, light);
        R(x, cx - W * 0.15, by - Hh * 0.4, 2, 2, '#101010'); R(x, cx + W * 0.1, by - Hh * 0.4, 2, 2, '#101010'); break;
      case 'beast': case 'bug':
        var legs = cls.body === 'bug' ? 3 : 2;
        E(x, cx, by - Hh * 0.45, W * 0.38, Hh * 0.22, base); E(x, cx, by - Hh * 0.52, W * 0.3, Hh * 0.1, light);
        for (var i = 0; i < legs * 2; i++) { var lx = cx - W * 0.3 + i * (W * 0.6 / (legs * 2 - 1)); R(x, lx, by - Hh * 0.28, 2, Hh * 0.28 - ((i + frame) % 2), dark); }
        E(x, cx + W * 0.36, by - Hh * 0.55, W * 0.15, Hh * 0.15, base);
        R(x, cx + W * 0.42, by - Hh * 0.6, 2, 2, '#101010');
        if (r() < 0.5) { R(x, cx + W * 0.34, by - Hh * 0.78, 2, Hh * 0.12, light); R(x, cx + W * 0.42, by - Hh * 0.8, 2, Hh * 0.12, light); }
        R(x, cx - W * 0.45, by - Hh * 0.55 - bob, W * 0.1, 2, dark); break;
      case 'bird':
        E(x, cx, by - Hh * 0.5, W * 0.22, Hh * 0.2, base); E(x, cx + W * 0.2, by - Hh * 0.62, W * 0.1, Hh * 0.1, base);
        var wy = frame % 2 ? -Hh * 0.25 : Hh * 0.05;
        x.fillStyle = light; x.beginPath(); x.moveTo(cx - W * 0.05, by - Hh * 0.55); x.lineTo(cx - W * 0.45, by - Hh * 0.5 + wy); x.lineTo(cx + W * 0.05, by - Hh * 0.45); x.fill();
        R(x, cx + W * 0.27, by - Hh * 0.62, 2, 1, '#f0c040'); R(x, cx + W * 0.22, by - Hh * 0.66, 1, 1, '#101010'); break;
      case 'fish':
        E(x, cx, by - Hh * 0.45 + bob, W * 0.36, Hh * 0.22, base); E(x, cx, by - Hh * 0.5 + bob, W * 0.26, Hh * 0.08, light);
        x.fillStyle = dark; x.beginPath(); x.moveTo(cx - W * 0.32, by - Hh * 0.45); x.lineTo(cx - W * 0.48, by - Hh * 0.6 + bob * 2); x.lineTo(cx - W * 0.48, by - Hh * 0.3 - bob * 2); x.fill();
        R(x, cx + W * 0.22, by - Hh * 0.5 + bob, 2, 2, '#101010'); break;
      case 'plant':
        R(x, cx - 1, by - Hh * 0.6, 3, Hh * 0.6, '#3f7a3a');
        for (var k = 0; k < 3; k++) E(x, cx + (k - 1) * W * 0.25, by - Hh * (0.35 + k * 0.12), W * 0.16, Hh * 0.07, k % 2 ? '#5fa04a' : '#4a8a3a');
        E(x, cx, by - Hh * 0.75 + bob, W * 0.25, Hh * 0.2, base); R(x, cx - 2, by - Hh * 0.78, 1, 1, '#101010'); R(x, cx + 2, by - Hh * 0.78, 1, 1, '#101010'); break;
      case 'ghost':
        x.globalAlpha = 0.85; E(x, cx, by - Hh * 0.55 - bob, W * 0.32, Hh * 0.38, base);
        for (var t = 0; t < 3; t++) E(x, cx - W * 0.2 + t * W * 0.2, by - Hh * 0.18 - ((t + frame) % 2), W * 0.1, Hh * 0.08, base);
        x.globalAlpha = 1; R(x, cx - W * 0.12, by - Hh * 0.62 - bob, 2, 3, '#ffffff'); R(x, cx + W * 0.06, by - Hh * 0.62 - bob, 2, 3, '#ffffff'); break;
      case 'golem': case 'titan':
        var gw = W * 0.7;
        R(x, cx - gw / 2, by - Hh * 0.75, gw, Hh * 0.45, base); R(x, cx - gw / 2, by - Hh * 0.75, gw, 3, light);
        R(x, cx - gw * 0.3, by - Hh * 0.95, gw * 0.6, Hh * 0.22, cls.body === 'titan' ? '#c89a70' : base);
        R(x, cx - gw * 0.15, by - Hh * 0.88, 2, 2, '#ffd040'); R(x, cx + gw * 0.08, by - Hh * 0.88, 2, 2, '#ffd040');
        R(x, cx - gw / 2 - W * 0.12, by - Hh * 0.72 + bob, W * 0.12, Hh * 0.4, dark); R(x, cx + gw / 2, by - Hh * 0.72 - bob, W * 0.12, Hh * 0.4, dark);
        R(x, cx - gw * 0.35, by - Hh * 0.3, gw * 0.25, Hh * 0.3, dark); R(x, cx + gw * 0.1, by - Hh * 0.3, gw * 0.25, Hh * 0.3, dark); break;
      case 'serpent':
        for (var s2 = 0; s2 < 6; s2++) { var sx = cx - W * 0.4 + s2 * W * 0.15, sy = by - Hh * 0.25 - Math.sin((s2 + frame) * 1.2) * Hh * 0.12; E(x, sx, sy, W * 0.1, Hh * 0.12, s2 % 2 ? base : light); }
        E(x, cx + W * 0.42, by - Hh * 0.45, W * 0.12, Hh * 0.14, base); R(x, cx + W * 0.46, by - Hh * 0.5, 2, 2, '#ff3030');
        if (/히드라|다두사/.test(cls.name || '')) { E(x, cx + W * 0.3, by - Hh * 0.7, W * 0.1, Hh * 0.12, base); E(x, cx + W * 0.15, by - Hh * 0.62, W * 0.1, Hh * 0.12, base); } break;
      case 'boss_dragon':
        E(x, cx, by - Hh * 0.4, W * 0.32, Hh * 0.2, base); E(x, cx + W * 0.32, by - Hh * 0.65, W * 0.13, Hh * 0.12, base);
        R(x, cx + W * 0.4, by - Hh * 0.68, 3, 2, '#ffd040');
        var wy2 = frame % 2 ? -Hh * 0.2 : 0;
        x.fillStyle = dark; x.beginPath(); x.moveTo(cx - W * 0.05, by - Hh * 0.5); x.lineTo(cx - W * 0.3, by - Hh * 0.95 + wy2); x.lineTo(cx + W * 0.15, by - Hh * 0.55); x.fill();
        R(x, cx - W * 0.45, by - Hh * 0.38, W * 0.15, 3, base); R(x, cx - W * 0.2, by - Hh * 0.22, 4, Hh * 0.22, dark); R(x, cx + W * 0.15, by - Hh * 0.22, 4, Hh * 0.22, dark); break;
      case 'kraken':
        E(x, cx, by - Hh * 0.6, W * 0.3, Hh * 0.3, base); R(x, cx - W * 0.1, by - Hh * 0.62, 3, 3, '#ffff60'); R(x, cx + W * 0.06, by - Hh * 0.62, 3, 3, '#ffff60');
        for (var q = 0; q < 6; q++) { var tx = cx - W * 0.35 + q * W * 0.14; R(x, tx, by - Hh * 0.35, 3, Hh * 0.35 - ((q + frame) % 2) * 3, q % 2 ? base : dark); } break;
      case 'core':
        E(x, cx, by - Hh * 0.5, W * 0.28, Hh * 0.28, base); E(x, cx - W * 0.06, by - Hh * 0.56, W * 0.1, Hh * 0.1, light);
        x.strokeStyle = light; x.lineWidth = 1; x.beginPath(); x.ellipse(cx, by - Hh * 0.5, W * 0.45, Hh * 0.12, frame * 0.3, 0, Math.PI * 2); x.stroke(); break;
      default: // humanoid / undead
        var hs = humanoid({ skin: cls.body === 'undead' ? '#d8d0c0' : '#c89a70', hair: dark, cloth: base, pose: frame % 2 ? 'walk' : 'idle', frame: frame,
          weapon: r() < 0.5 ? 'sword' : 'axe', hood: cls.body === 'undead' ? null : (r() < 0.3 ? dark : null) });
        x.imageSmoothingEnabled = false; x.drawImage(hs, 0, 0, hs.width, hs.height, (W + 4 - W * 1.1) / 2, by - Hh * 1.05, W * 1.1, Hh * 1.05);
        return (cache[key] = c);
    }
    if (grade >= 4) { x.fillStyle = 'rgba(255,220,120,0.18)'; x.fillRect(0, 0, c.width, c.height); }
    return (cache[key] = outline(c));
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
  function tile(theme, kind) {
    var key = 'tile:' + theme + kind; if (cache[key]) return cache[key];
    var P = THEME[theme] || THEME.plains, c = canvas(16, 16), x = c.getContext('2d'), r = O.util.rng(O.util.hash(key));
    if (kind === 'fill' || kind === 'top') {
      R(x, 0, 0, 16, 16, P.fill);
      for (var i = 0; i < 10; i++) R(x, Math.floor(r() * 15), Math.floor(r() * 15), 2, 1, shade(P.fill, r() < 0.5 ? -0.15 : 0.1));
      if (kind === 'top') { R(x, 0, 0, 16, 4, P.top); R(x, 0, 0, 16, 1, shade(P.top, 0.3)); for (var j = 0; j < 6; j++) R(x, Math.floor(r() * 15), 4, 1, 1 + Math.floor(r() * 2), P.top); }
    } else if (kind === 'plat') {
      R(x, 0, 0, 16, 5, P.plat); R(x, 0, 0, 16, 1, shade(P.plat, 0.35)); R(x, 0, 4, 16, 1, shade(P.plat, -0.4)); R(x, 7, 0, 1, 5, shade(P.plat, -0.25));
    } else if (kind === 'ladder') {
      R(x, 6, 0, 1, 16, '#c8a060'); R(x, 9, 0, 1, 16, '#c8a060'); for (var k = 0; k < 4; k++) R(x, 6, k * 4 + 1, 4, 1, '#a07a40');
    } else if (kind === 'hazard') {
      R(x, 0, 0, 16, 16, '#ff6a1a'); for (var h = 0; h < 6; h++) R(x, Math.floor(r() * 14), Math.floor(r() * 14), 3, 2, '#ffd040');
    }
    return (cache[key] = c);
  }
  function background(theme, layer, w, h) {
    var key = 'bg:' + theme + layer + w; if (cache[key]) return cache[key];
    var P = THEME[theme] || THEME.plains, c = canvas(w, h), x = c.getContext('2d'), r = O.util.rng(O.util.hash(key));
    var col = layer === 'far' ? P.far : P.mid, base = layer === 'far' ? h * 0.45 : h * 0.62;
    if (/sky|cloud|city|storm|wind/.test(theme)) { // clouds / floating isles
      for (var i = 0; i < 14; i++) { var cx = r() * w, cy = base + (r() - 0.5) * h * 0.4; E(x, cx, cy, 20 + r() * 30, 6 + r() * 8, shade(col, layer === 'far' ? 0.2 : 0)); }
    } else if (/coral|seacity|seaforest|seamount|deep|abyss/.test(theme)) {
      for (var k = 0; k < 18; k++) { var kx = r() * w, kh = 20 + r() * 60; R(x, kx, h - kh, 3 + r() * 5, kh, col); if (r() < 0.5) E(x, kx, h - kh, 6, 4, shade(P.acc, -0.2)); }
    } else if (/cave|crystal|dwarf|necro|inferno|void/.test(theme)) {
      for (var s = 0; s < 22; s++) { var sx = r() * w, sw = 6 + r() * 14, sh = 20 + r() * 50; x.fillStyle = col; x.beginPath(); x.moveTo(sx, 0); x.lineTo(sx + sw, 0); x.lineTo(sx + sw / 2, sh); x.fill(); x.beginPath(); x.moveTo(sx, h); x.lineTo(sx + sw, h); x.lineTo(sx + sw / 2, h - sh * 0.8); x.fill(); }
      if (theme === 'crystal' || theme === 'void') for (var q = 0; q < 12; q++) R(x, r() * w, h * 0.3 + r() * h * 0.6, 2, 6, P.acc);
    } else if (/forest|swamp/.test(theme)) {
      for (var t = 0; t < 26; t++) { var tx = r() * w, th = 40 + r() * 70; R(x, tx, h - th * 0.5, 3, th * 0.5, shade(col, -0.3)); E(x, tx + 1, h - th * 0.55, 10 + r() * 8, th * 0.3, col); }
    } else { // mountains / dunes / hills
      x.fillStyle = col; x.beginPath(); x.moveTo(0, h);
      for (var m = 0; m <= w; m += 8) x.lineTo(m, base - Math.abs(Math.sin(m * 0.013 + r() * 0.2)) * h * (layer === 'far' ? 0.35 : 0.2) - r() * 6);
      x.lineTo(w, h); x.fill();
      if (theme === 'snow' || theme === 'mountain') { x.fillStyle = '#ffffff'; for (var n = 0; n < w; n += 40) R(x, n + r() * 20, base - h * 0.3, 8, 3, '#ffffff'); }
    }
    return (cache[key] = c);
  }

  // ---------------- icons ----------------
  var POTION = { hp: '#e04040', mp: '#4060e0', end: '#e0b030' };
  function itemIcon(id, def) {
    var key = 'icon:' + id; if (cache[key]) return cache[key];
    var c = canvas(14, 14), x = c.getContext('2d'), d = def || {};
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
      var hm = humanoid({ skin: '#000', hair: '#000', cloth: '#000', pose: 'idle', weapon: null });
      x.save(); drawWeapon(x, d.onlyOne || w, 'attack', -2, 7, 0); x.restore();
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
    var c = canvas(16, 16), x = c.getContext('2d');
    var map = { fossil: 'bone', rune: 'stone', relic: 'stone', farmplot: 'herb', sapling: 'herb', scenic: 'crystal', docs: 'tree', score: 'bone', clue: 'voidshard', memory: 'crystal',
      shadow: 'voidshard', anomaly: 'voidshard', meteor: 'ore', gate: 'voidshard', debris: 'stone', fire: 'obsidian', acro: 'cloud', tradegoods: 'tree', gamble: 'crystal' };
    if (type === 'livestock' || type === 'livestock_wild') { var s = monster({ body: 'beast', seed: O.util.hash(type), palette: ['#e8e0d0', '#ffffff', '#8a7a6a'] }, 1.0, 0.9, 1, 0); x.drawImage(s, 0, 0, 16, 16); return (cache[key] = c); }
    if (type === 'injured') { var p = humanoid({ skin: '#f2c9a0', hair: '#2b1d16', cloth: '#8a6a4a', pose: 'dead' }); x.drawImage(p, -3, -12); R(x, 6, 2, 4, 4, '#ff3030'); return (cache[key] = c); }
    nodeShape(x, map[type] || type, 2);
    return (cache[key] = outline(c));
  }
  return { humanoid: humanoid, playerFrames: playerFrames, npcSprite: npcSprite, monster: monster, tile: tile, background: background, itemIcon: itemIcon,
    nodeIcon: nodeIcon, THEME: THEME, shade: shade, FAM_COLOR: FAM_COLOR, canvas: canvas, outline: outline, rgb: rgb };
})();
