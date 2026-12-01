// World renderer: parallax backgrounds, cached tile layer, nodes/NPCs/stations/portals, monsters (HP bars, primer tints,
// telegraphs), players & companions, projectiles/zones/summons, VFX particles, darkness & light mask, weather, text layer.
var O = globalThis.O || (globalThis.O = {});

O.render = (function () {
  var PX = 16, VW = 480, VH = 270;
  var S = O.sprites, MG = O.mapgen, RG = O.rig, npcLooks = {}, meTrail = [], mfx = {}, ghosts = [], rt = 0;
  var shk = { t: 0, dur: 0, mag: 0, on: true }, fgProps = [];
  var cv, cx, tv, tx, dpr = 1, scale = 1;
  var tileLayer = null, mapRef = null, light = null, lx = null;
  var particles = [], texts = [], weather = [];
  var PRIMER_COL = { '빙결': '#7fe9ff', '혹한': '#7fe9ff', '화상': '#ff9a3c', '침수': '#4aa8ff', '습기': '#4aa8ff', '감전': '#ffe95a', '부식': '#b6ff4a', '산성': '#b6ff4a',
    '출혈': '#8a2be2', '맹독': '#8a2be2', '에어본': '#d0a070', '속박': '#ff5a5a', '골절': '#ff5a5a', '기절': '#ffd0d0', '수면': '#8080ff', '공포': '#5a3d8a',
    '시야 차단': '#c0c0ff', '실명': '#c0c0ff', '저주': '#fff1a8', '역병': '#fff1a8', '암흑': '#fff1a8', '불안정 룬 각인': '#7f9cff', '약점 스캔': '#7f9cff', '공허 잠식': '#ff3cf0', '시간 정지': '#ff3cf0' };
  var EL_COL = { '화염': '#ff7a2a', '빙결': '#8fe8ff', '번개': '#fff060', '신성': '#fff4b0', '암흑': '#a060ff', '대지': '#c09060', '바람': '#d0ffff', '공허': '#ff40f0', '독': '#90ff60', '마력': '#90a0ff', '빛': '#fff8c0' };

  function init(canvas, text) {
    cv = canvas; cx = cv.getContext('2d'); tv = text; tx = tv.getContext('2d');
    cv.width = VW; cv.height = VH; cx.imageSmoothingEnabled = false;
    light = document.createElement('canvas'); light.width = VW; light.height = VH; lx = light.getContext('2d');
    resize();
  }
  function resize() {
    var w = window.innerWidth, h = window.innerHeight;
    scale = Math.min(w / VW, h / VH);
    var cw = Math.floor(VW * scale), ch = Math.floor(VH * scale);
    [cv, tv].forEach(function (c) { c.style.width = cw + 'px'; c.style.height = ch + 'px'; c.style.left = Math.floor((w - cw) / 2) + 'px'; c.style.top = Math.floor((h - ch) / 2) + 'px'; });
    dpr = Math.min(2, window.devicePixelRatio || 1);
    tv.width = Math.floor(cw * dpr); tv.height = Math.floor(ch * dpr);
    return { scale: scale, left: (w - cw) / 2, top: (h - ch) / 2 };
  }
  function setMap(map) {
    mapRef = map;
    var theme = map.sub.theme, dec = S.DECOR[theme] || S.DECOR.plains, r = O.util.rng(O.util.hash(map.id + ':decor'));
    tileLayer = document.createElement('canvas'); tileLayer.width = map.w * PX; tileLayer.height = map.h * PX;
    var t = tileLayer.getContext('2d');
    function solid(x, y) { return map.get(x, y) === MG.SOLID; }
    for (var y = 0; y < map.h; y++) for (var x = 0; x < map.w; x++) {
      var v = map.get(x, y), px = x * PX, py = y * PX;
      if (v === MG.SOLID) {
        var top = !solid(x, y - 1), d = 0;
        t.drawImage(S.tile(theme, top ? 'top' : 'fill'), px, py);
        while (d < 6 && solid(x, y - d - 1)) d++;
        if (d) { t.fillStyle = 'rgba(8,4,16,' + Math.min(0.55, d * 0.1).toFixed(2) + ')'; t.fillRect(px, py, PX, PX); } // deeper = darker
        if (!solid(x - 1, y)) { t.fillStyle = 'rgba(255,255,255,0.12)'; t.fillRect(px, py, 1, PX); }            // lit left edge
        if (!solid(x + 1, y)) { t.fillStyle = 'rgba(0,0,0,0.25)'; t.fillRect(px + PX - 2, py, 2, PX); }          // shaded right edge
        if (y + 1 < map.h && !solid(x, y + 1)) { t.fillStyle = 'rgba(0,0,0,0.3)'; t.fillRect(px, py + PX - 3, PX, 3); } // overhang
        if (top && map.get(x, y - 1) === MG.AIR && r() < 0.45) t.drawImage(S.decor(theme, dec[Math.floor(r() * dec.length)], Math.floor(r() * 5)), px, py - PX + 1);
      } else if (v === MG.PLAT) { t.drawImage(S.tile(theme, 'plat'), px, py); }
      else if (v === MG.LADDER) t.drawImage(S.tile(theme, 'ladder'), px, py);
      else if (v === MG.HAZARD) t.drawImage(S.tile(theme, 'hazard'), px, py);
    }
    // foreground props drift faster than the ground (parallax 1.15) for depth
    fgProps = [];
    for (var fx = 2; fx < map.w * 1.2; fx += 5 + r() * 7) fgProps.push({ x: fx, k: Math.floor(r() * 3), s: 0.7 + r() * 0.6 });
    particles = []; texts = []; weather = []; mfx = {}; ghosts = []; meTrail = [];
  }

  var cam = { x: 0, y: 0 };
  function updateCam(px, py, dt) {
    var tx2 = px * PX - VW / 2, ty2 = py * PX - VH * 0.6;
    cam.x += (tx2 - cam.x) * Math.min(1, dt * 6); cam.y += (ty2 - cam.y) * Math.min(1, dt * 6);
    cam.x = Math.max(0, Math.min(mapRef.w * PX - VW, cam.x)); cam.y = Math.max(0, Math.min(mapRef.h * PX - VH, cam.y));
  }
  function sx(x) { return Math.round(x * PX - cam.x); }
  function sy(y) { return Math.round(y * PX - cam.y); }

  function skyColors(st) {
    var P = S.THEME[mapRef.sub.theme] || S.THEME.plains, l = st.daylight;
    var night = ['#0a1028', '#1a2448'];
    function mix(a, b, t) { var A = S.rgb(a), B = S.rgb(b); return 'rgb(' + Math.round(A[0] + (B[0] - A[0]) * t) + ',' + Math.round(A[1] + (B[1] - A[1]) * t) + ',' + Math.round(A[2] + (B[2] - A[2]) * t) + ')'; }
    var underground = mapRef.sub.realm === 'katabra' || /deep|abyss/.test(mapRef.sub.theme);
    if (underground) return [P.sky[0], P.sky[1]];
    return [mix(night[0], P.sky[0], l), mix(night[1], P.sky[1], l)];
  }

  // st: full frame state assembled by game.js
  function draw(st, dt) {
    if (!mapRef) return;
    st.dt = dt; rt = st.time;
    updateCam(st.me.x, st.me.y, dt);
    var shx = 0, shy = 0;
    if (shk.t > 0) { shk.t -= dt; var kk = Math.max(0, shk.t / shk.dur) * shk.mag; shx = Math.round((Math.random() * 2 - 1) * kk); shy = Math.round((Math.random() * 2 - 1) * kk); cam.x += shx; cam.y += shy; }
    var theme = mapRef.sub.theme;
    // sky, sun / moon, drifting clouds
    var sk = skyColors(st), g = cx.createLinearGradient(0, 0, 0, VH), sub = mapRef.sub;
    g.addColorStop(0, sk[0]); g.addColorStop(1, sk[1]); cx.fillStyle = g; cx.fillRect(0, 0, VW, VH);
    var open = sub.realm !== 'katabra' && sub.realm !== 'thalassia' && !/cave|crystal|dwarf|necro|inferno|void|abyss|deep/.test(theme);
    if (st.clock && st.clock.eclipse && st.clock.eclipse.active && sub.realm !== 'katabra') { cx.fillStyle = '#a01818'; cx.beginPath(); cx.arc(380, 40, 14, 0, 7); cx.fill(); }
    else if (st.daylight < 0.5 && open) { cx.globalCompositeOperation = 'lighter'; cx.drawImage(S.glow('#c8d0ff', 30), 350, 10); cx.globalCompositeOperation = 'source-over'; cx.fillStyle = '#f0f0d8'; cx.beginPath(); cx.arc(380, 40, 10, 0, 7); cx.fill(); for (var s2 = 0; s2 < 40; s2++) { cx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(st.time * 1.5 + s2)); cx.fillRect((s2 * 97) % VW, (s2 * 53) % 130, 1, 1); } cx.globalAlpha = 1; }
    else if (open) { cx.globalCompositeOperation = 'lighter'; cx.drawImage(S.glow('#fff0b0', 70), 384 - 70, 36 - 70); cx.globalCompositeOperation = 'source-over'; cx.fillStyle = '#fff8e0'; cx.beginPath(); cx.arc(384, 36, 9, 0, 7); cx.fill(); }
    if (open) { var cl = S.clouds(theme, 960), co = -((cam.x * 0.06 + st.time * 3) % 960); cx.globalAlpha = 0.35 + 0.5 * st.daylight; cx.drawImage(cl, co, 2 - cam.y * 0.02); cx.drawImage(cl, co + 960, 2 - cam.y * 0.02); cx.globalAlpha = 1; }
    // three parallax layers anchored to the ground horizon (far moves least)
    var hor = sy(mapRef.base), P0 = S.THEME[theme] || S.THEME.plains;
    [['far', 0.15, 0.25], ['mid', 0.35, 0.45], ['near', 0.6, 0.7]].forEach(function (L) {
      var img = S.background(theme, L[0], 960, VH), ox = -((cam.x * L[1]) % 960), oy = Math.round((hor - VH * 0.85) * L[2]);
      cx.drawImage(img, ox, oy); cx.drawImage(img, ox + 960, oy);
      if (oy < 0) { cx.fillStyle = L[0] === 'near' ? S.shade(P0.mid, -0.38) : L[0] === 'mid' ? P0.mid : S.mix(P0.far, P0.sky[1], 0.25); cx.globalAlpha = 0.85; cx.fillRect(0, VH + oy, VW, -oy); cx.globalAlpha = 1; }
    });
    if (mapRef.water) { cx.fillStyle = 'rgba(20,80,140,0.18)'; cx.fillRect(0, 0, VW, VH); }
    // tiles
    cx.drawImage(tileLayer, Math.round(cam.x), Math.round(cam.y), VW, VH, 0, 0, VW, VH);
    // portals
    mapRef.portals.forEach(function (p, i) {
      if (p.secret && !(st.secretOk || [])[i]) return; // Stage 2 secret passages stay hidden until usable
      var x = sx(p.x), y = sy(p.y);
      if (x < -20 || x > VW + 20) return;
      cx.drawImage(S.portal(portalKind(p), Math.floor(st.time * 8)), x - 10, y - 32);
    });
    // stations
    mapRef.stations.forEach(function (s) { drawStation(s); });
    // nodes
    (st.nodes || []).forEach(function (n) {
      var x = sx(n.x), y = sy(n.y); if (x < -16 || x > VW + 16) return;
      if (n.type === 'onlyone') { cx.fillStyle = 'rgba(255,220,80,' + (0.4 + 0.3 * Math.sin(st.time * 4)) + ')'; cx.fillRect(x - 5, y - 14, 10, 12); cx.fillStyle = '#fff'; cx.fillRect(x - 1, y - 12, 2, 8); return; }
      if (n.type === 'guardian') { var gs = S.monster({ body: n.gd === 'deer' ? 'beast' : n.gd === 'turtle' ? 'slime' : n.gd === 'fox' ? 'beast' : 'bug', seed: O.util.hash(n.gd), palette: ['#ffffff', '#fff8d0', '#c8b070'] }, 1.1, 1.0, 1, Math.floor(st.time * 2) % 2); cx.drawImage(gs, x - gs.width / 2, y - gs.height + 2); return; }
      if (n.type === 'corpse') { cx.fillStyle = 'rgba(120,60,40,0.8)'; cx.fillRect(x - 6, y - 4, 12, 4); return; }
      var ic = S.nodeIcon(n.type); cx.globalAlpha = n.ready === false ? 0.35 : 1; cx.drawImage(ic, x - 8, y - 16); cx.globalAlpha = 1;
    });
    if (st.reveal) st.reveal.forEach(function (r) { cx.strokeStyle = 'rgba(255,255,120,0.8)'; cx.strokeRect(sx(r.x) - 9, sy(r.y) - 18, 18, 18); });
    // zones
    (st.zones || []).forEach(function (z) { cx.fillStyle = (EL_COL[z.el] || '#a0c0ff') + '40'; cx.fillRect(sx(z.x - z.r), sy(z.y) - 4, z.r * 2 * PX, 4); });
    // NPCs: breathing idle, turn toward a nearby player
    (st.npcs || []).forEach(function (n) {
      var x = sx(n.x), y = sy(n.y); if (x < -40 || x > VW + 40) return;
      var d = n.def, look = npcLooks[d.id] || (npcLooks[d.id] = S.npcLook(d)), h = O.util.hash(d.id);
      var face = Math.abs(st.me.x - n.x) < 6 ? (st.me.x > n.x ? 1 : -1) : (h % 2 ? 1 : -1);
      var spr = S.avatarSprite(look, 'idle', RG.index('idle', st.time + (h % 9) * 0.11), face);
      shadow(n.x, n.y, 0.55);
      cx.drawImage(spr, x - (face > 0 ? RG.FX : RG.CW - RG.FX), y - RG.FY);
      if (n.mark) { cx.fillStyle = st.time % 1 < 0.5 ? '#ffd040' : '#c070ff'; cx.fillRect(x - 2, y - 42 - Math.round(Math.sin(st.time * 4)), 4, 6); }
    });
    // drops
    (st.drops || []).forEach(function (d) {
      var x = sx(d.x), y = sy(d.y);
      if (d.or) { cx.fillStyle = '#ffd040'; cx.fillRect(x - 2, y - 5 - Math.sin(st.time * 5) * 1, 4, 4); }
      else { var def = O.content.items[d.item]; if (def) cx.drawImage(S.itemIcon(d.item, def), x - 7, y - 15 - Math.sin(st.time * 4 + d.x) * 1); }
    });
    // monsters, then the dissolving ghosts of the freshly killed
    (st.monsters || []).forEach(function (m) { drawMonster(m, st); });
    ghosts = ghosts.filter(function (g) { return st.time - g.t0 < 0.5; });
    ghosts.forEach(function (g) {
      var a = (st.time - g.t0) / 0.5, gx = sx(g.x), gy = sy(g.y) + 2;
      cx.save(); cx.translate(gx, gy - Math.round(a * 6)); if (g.face < 0) cx.scale(-1, 1);
      cx.globalAlpha = 1 - a; var w = g.spr.width * (1 + a * 0.3), h = g.spr.height * (1 - a * 0.5);
      cx.drawImage(a < 0.16 ? S.silhouette(g.spr, '#ffffff') : g.spr, -Math.round(w / 2), -Math.round(h), Math.round(w), Math.round(h));
      cx.restore(); cx.globalAlpha = 1;
    });
    // summons
    (st.summons || []).forEach(function (s) {
      var x = sx(s.x), y = sy(s.y);
      if (s.kind === 'trap') { cx.fillStyle = '#c0a060'; cx.fillRect(x - 6, y - 2, 12, 2); return; }
      if (s.kind === 'turret') { cx.fillStyle = '#8a8a9a'; cx.fillRect(x - 5, y - 10, 10, 10); cx.fillStyle = '#ffd060'; cx.fillRect(x - 1, y - 12, 2, 3); return; }
      var ps = S.monster({ body: 'ghost', seed: O.util.hash(s.n || s.name || 'pet'), palette: ['#a0e0ff', '#ffffff', '#4080c0'] }, 0.8, 0.9, 1, Math.floor(st.time * 3) % 2);
      cx.globalAlpha = 0.85; cx.drawImage(ps, x - ps.width / 2, y - ps.height); cx.globalAlpha = 1;
    });
    // players (others then me)
    (st.avatars || []).forEach(function (a) { drawAvatar(a, st, false); });
    drawAvatar(st.me, st, true);
    // projectiles
    (st.projectiles || []).forEach(function (p) {
      cx.fillStyle = p.team === 'm' || p.tm === 'm' ? '#ff5050' : '#fff0a0';
      cx.fillRect(sx(p.x) - 2, sy(p.y) - 1, 4, 2);
      cx.fillStyle = 'rgba(255,255,255,0.4)'; cx.fillRect(sx(p.x - p.vx * 0.02) - 1, sy(p.y - p.vy * 0.02), 2, 1);
    });
    // particles
    particles = particles.filter(function (p) { p.life -= dt; return p.life > 0; });
    particles.forEach(function (p) {
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.g || 0) * dt;
      cx.globalAlpha = Math.min(1, p.life * 2) * (p.a || 1); cx.fillStyle = p.c; cx.fillRect(sx(p.x), sy(p.y), p.s || 2, p.s || 2);
    });
    cx.globalAlpha = 1;
    drawForeground(st);
    drawWeather(st, dt);
    var dark = drawLight(st);
    drawGlows(st, dark || 0);
    var ph = st.clock && st.clock.phase; // time-of-day grading
    if (ph === 'dawn' || ph === 'dusk') { cx.fillStyle = ph === 'dawn' ? 'rgba(255,170,100,0.10)' : 'rgba(255,110,150,0.12)'; cx.fillRect(0, 0, VW, VH); }
    cx.drawImage(S.vignette(VW, VH), 0, 0);
    drawText(st, dt);
    cam.x -= shx; cam.y -= shy;
  }
  // juice API used by game.js
  function hit(id) { var f = mfx[id]; if (f) { f.flash = rt + 0.09; f.sq = rt; } }
  function kill(id) {
    var f = mfx[id]; if (!f || !f.spr) return;
    ghosts.push({ spr: f.spr, x: f.x, y: f.y, face: f.face, t0: rt });
    var pal = f.cls && f.cls.palette || ['#ffe0a0', '#ffffff', '#a08060'];
    burst(f.x, f.y - 0.6, pal[0], 10, 5); burst(f.x, f.y - 0.6, pal[1], 6, 4);
    delete mfx[id];
  }
  function shake(mag, dur) { if (!shk.on) return; var cur = shk.t > 0 ? shk.mag * shk.t / shk.dur : 0; if (mag >= cur) { shk.mag = mag; shk.dur = dur; shk.t = dur; } }
  function dust(x, y, n, col) {
    var c0 = col || S.shade((S.THEME[mapRef ? mapRef.sub.theme : 'plains'] || S.THEME.plains).top, 0.35);
    for (var i = 0; i < (n || 5); i++) particles.push({ x: x + (Math.random() - 0.5) * 0.7, y: y - 0.05, vx: (Math.random() - 0.5) * 3, vy: -Math.random() * 2.2, g: 4, life: 0.25 + Math.random() * 0.3, c: c0, s: Math.random() < 0.4 ? 2 : 1 });
  }
  function drawStation(s) {
    var x = sx(s.x), y = sy(s.y); if (x < -40 || x > VW + 40) return;
    cx.drawImage(S.station(s.type, Math.floor(rt * 6)), x - 27, y - 54, 54, 54); // 1.5x so buildings out-scale people
  }
  function portalKind(p) { return p.secret ? 'secret' : p.transport ? 'transport' : p.gate ? 'gate' : 'plain'; }
  var PORTAL_COL = { secret: '#60ffb0', transport: '#ffd060', gate: '#a070ff', plain: '#60d8ff' };
  // foreground silhouettes in front of the action (parallax 1.15), sized to stay below head height
  function drawForeground(st) {
    var theme = mapRef.sub.theme, P = S.THEME[theme] || S.THEME.plains, col = S.shade(P.fill, -0.6);
    var sea = /coral|seacity|seaforest|seamount|deep|abyss/.test(theme), sky = /sky|cloud|city|wind|storm/.test(theme), cave = /cave|crystal|dwarf|necro|inferno|void/.test(theme);
    fgProps.forEach(function (f) {
      var X = Math.round(f.x * PX - cam.x * 1.15); if (X < -30 || X > VW + 30) return;
      var wx = (X + cam.x) / PX, gy = mapRef.surfAt(Math.max(0, Math.min(mapRef.w - 1, wx))), Y = Math.round(gy * PX - cam.y) + 7, s = f.s;
      cx.fillStyle = col; cx.globalAlpha = 0.9;
      if (sky) { cx.fillStyle = '#ffffff'; cx.globalAlpha = 0.55; cx.beginPath(); cx.ellipse(X, Y, 16 * s, 6 * s, 0, 0, 6.283); cx.fill(); }
      else if (sea) for (var k = 0; k < 18 * s; k++) cx.fillRect(Math.round(X + Math.sin(k * 0.5 + st.time * 1.5 + f.x) * 2), Y - k, 3, 1);
      else if (cave || f.k === 2) { cx.beginPath(); cx.moveTo(X - 7 * s, Y); cx.lineTo(X - 2 * s, Y - 11 * s); cx.lineTo(X + 3 * s, Y - 6 * s); cx.lineTo(X + 8 * s, Y); cx.fill(); }
      else for (var b = 0; b < 7; b++) { var h = (6 + (b * 37 % 9)) * s, lean = Math.sin(st.time * 1.6 + f.x + b) * 1.2; cx.beginPath(); cx.moveTo(X - 8 + b * 2.4, Y); cx.lineTo(X - 7 + b * 2.4 + lean, Y - h); cx.lineTo(X - 6 + b * 2.4, Y); cx.fill(); }
    });
    cx.globalAlpha = 1;
  }
  // additive light: stronger the darker the scene
  function drawGlows(st, dark) {
    cx.globalCompositeOperation = 'lighter'; cx.globalAlpha = 0.35 + 0.65 * Math.min(1, dark * 1.3);
    function G(col, r, x, y) { if (x < -r || x > VW + r) return; cx.drawImage(S.glow(col, r), Math.round(x - r), Math.round(y - r)); }
    mapRef.stations.forEach(function (s) {
      var x = sx(s.x), y = sy(s.y), fl = Math.sin(st.time * 13 + s.x) * 2;
      if (s.type === 'campfire') G('#ff8a30', 38 + Math.round(fl), x, y - 9);
      else if (s.type === 'forge') G('#ff7020', 32 + Math.round(fl), x - 8, y - 13);
      else if (s.type === 'altar') G('#c080ff', 28, x, y - 30);
      else if (/inn|shop|house/.test(s.type)) { G('#ffd080', 16, x - 10, y - 19); G('#ffd080', 16, x + 10, y - 19); }
    });
    mapRef.portals.forEach(function (p, i) { if (p.secret && !(st.secretOk || [])[i]) return; G(PORTAL_COL[portalKind(p)], 22 + Math.round(Math.sin(st.time * 3) * 2), sx(p.x), sy(p.y) - 16); });
    mapRef.hazards.forEach(function (h) { for (var k = 0; k < h[1]; k += 2) G('#ff6020', 26, sx(h[0] + k + 1), sy(mapRef.base) - 2); });
    (st.projectiles || []).forEach(function (p) { G(p.team === 'm' || p.tm === 'm' ? '#ff5050' : '#ffe8a0', 9, sx(p.x), sy(p.y)); });
    (st.zones || []).forEach(function (z) { G(EL_COL[z.el] || '#a0c0ff', Math.min(60, z.r * PX), sx(z.x), sy(z.y) - 4); });
    (st.nodes || []).forEach(function (n) { if (n.type === 'onlyone') G('#ffd860', 22, sx(n.x), sy(n.y) - 8); else if (/crystal|voidshard|windcrystal|clue|memory|meteor|glowcoral|spiritherb|fairy|gate/.test(n.type)) G(n.type === 'spiritherb' || n.type === 'fairy' ? '#a0ffb0' : '#c8a0ff', 13, sx(n.x), sy(n.y) - 8); });
    cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over';
  }
  // monsters: 4-frame cycles that speed up while moving, hop, hit flash + squash, red telegraph pulse
  function drawMonster(m, st) {
    if (m.dead || m.d) return;
    var f = mfx[m.id] || (mfx[m.id] = { px: m.x, mv: 0, ph: (O.util.hash(m.id) % 100) / 25 });
    var x = sx(m.x), y = sy(m.y); if (x < -120 || x > VW + 120) { f.px = m.x; return; }
    var cls = m.cls || O.monsters.classify(m.name || m.n);
    var moving = Math.abs(m.x - f.px) > 0.003; f.px = m.x;
    f.mv = moving ? Math.min(1, f.mv + 0.2) : Math.max(0, f.mv - 0.08);
    f.ph += st.dt * (m.boss || m.b ? 4 : 6) * (1 + f.mv * 0.8);
    var spr = S.monster(cls, m.w, m.h, m.grade || m.g, Math.floor(f.ph) % 4, m.night || m.ng);
    var face = m.facing || m.f || -1, wind = m.windup ? m.windup.kind : m.wu;
    var k = f.sq ? Math.max(0, 1 - (st.time - f.sq) / 0.16) : 0, scx = 1 + 0.2 * k, scy = 1 - 0.18 * k;
    if (wind) { scx *= 0.93; scy *= 1.07; }
    var hop = (cls.body === 'slime' || cls.body === 'beast' || cls.body === 'bug') && f.mv > 0.5 ? Math.abs(Math.sin(f.ph * Math.PI / 2)) * 2 : 0;
    shadow(m.x, m.y, Math.max(0.45, m.w * 0.6));
    var w = Math.round(spr.width * scx), h = Math.round(spr.height * scy);
    cx.save(); cx.translate(x, y + 2 - Math.round(hop)); if (face < 0) cx.scale(-1, 1); // sprites are drawn facing right
    cx.drawImage(f.flash > st.time ? S.silhouette(spr, '#ffffff') : spr, -Math.round(w / 2), -h, w, h);
    if (wind) { cx.globalAlpha = 0.3 + 0.3 * Math.sin(st.time * 24); cx.drawImage(S.silhouette(spr, '#ff3030'), -Math.round(w / 2), -h, w, h); cx.globalAlpha = 1; }
    cx.restore();
    f.spr = spr; f.x = m.x; f.y = m.y; f.face = face; f.cls = cls;
    // primer tint ring (XVI §5 1단계)
    var prim = m.primer ? Object.keys(m.primer) : (m.pr || []);
    if (prim.length) {
      cx.strokeStyle = PRIMER_COL[prim[0]] || '#fff'; cx.lineWidth = 1; cx.strokeRect(x - m.w * 8 - 2, y - m.h * 16 - 2, m.w * 16 + 4, m.h * 16 + 4);
      var pt = st.primers && st.primers[m.id], left = pt ? 1 - (st.time - pt.t0) / pt.win : 0; // combo window timer
      if (left > 0) { cx.strokeStyle = PRIMER_COL[pt.k] || '#fff'; cx.beginPath(); cx.arc(x, y - m.h * 16 - 12, 3, -1.571, -1.571 + left * 6.283); cx.stroke(); }
      var rh = st.rhythm; // bard / music master rhythm ring: closes on the beat
      if (rh && st.time < rh.until) { var ph = ((st.time - rh.t0) % rh.period) / rh.period; cx.strokeStyle = ph > 0.85 || ph < 0.15 ? '#ffffff' : 'rgba(255,230,140,0.6)'; cx.beginPath(); cx.arc(x, y - m.h * 8, m.w * 8 + 4 + (1 - ph) * 16, 0, 6.283); cx.stroke(); }
    }
    if (wind === 'aoe' || wind === 'wipe') { var r = (m.windup && m.windup.r) || (wind === 'wipe' ? 40 : 6); cx.fillStyle = 'rgba(255,40,40,' + (0.12 + 0.08 * Math.sin(st.time * 20)) + ')'; cx.fillRect(x - r * PX, y - 6, r * 2 * PX, 6); }
    // HP bar
    var hp = m.hp, mh = m.maxHp || m.mh;
    if (hp < mh || m.boss || m.b) {
      var bw = Math.max(16, Math.min(60, m.w * 18)); cx.fillStyle = '#200'; cx.fillRect(x - bw / 2, y - m.h * 16 - 6, bw, 3);
      cx.fillStyle = (m.grade || m.g) >= 3 ? '#ff4060' : '#e03030'; cx.fillRect(x - bw / 2, y - m.h * 16 - 6, bw * Math.max(0, hp / mh), 3);
    }
  }
  // players & companions: skeletal rig animation chosen by game.js (anim / animT / animDur)
  function drawAvatar(a, st, me) {
    if (!a) return;
    var x = sx(a.x), y = sy(a.y); if (!me && (x < -40 || x > VW + 40)) return;
    var fam = a.job ? (O.prog.jobById[a.job] || {}).family : null;
    var look = S.lookFor(a.look || {}, fam, a.fashion || a.fa, a.weaponId || a.w, a.off);
    var anim = a.anim || (a.dead || a.d ? 'dead' : 'idle');
    var idx = RG.index(anim, a.animT != null ? a.animT : st.time + (a.seed || 0), a.animDur);
    var face = a.facing || a.f || 1, ox = face > 0 ? RG.FX : RG.CW - RG.FX;
    var spr = S.avatarSprite(look, anim, idx, face);
    shadow(a.x, a.y, 0.6);
    if (me) { // afterimages while dodging / dashing
      if (a.dashing && (!meTrail.length || st.time - meTrail[meTrail.length - 1].t > 0.03)) meTrail.push({ spr: spr, x: a.x, y: a.y, t: st.time, ox: ox });
      meTrail = meTrail.filter(function (t) { return st.time - t.t < 0.22; });
      meTrail.forEach(function (t) { cx.globalAlpha = 0.35 * (1 - (st.time - t.t) / 0.22); cx.drawImage(t.spr, sx(t.x) - t.ox, sy(t.y) - RG.FY); });
    }
    cx.globalAlpha = me && a.flash ? 0.55 + 0.45 * Math.sin(st.time * 40) : 1;
    cx.drawImage(spr, x - ox, y - RG.FY);
    cx.globalAlpha = 1;
    if (me && a.guarding) { cx.strokeStyle = 'rgba(160,200,255,0.55)'; cx.beginPath(); cx.arc(x + face * 7, y - 15, 11, face > 0 ? -1 : 2.1, face > 0 ? 1 : 4.2); cx.stroke(); }
    if (a.shield > 0) { cx.strokeStyle = 'rgba(120,220,255,' + (0.5 + 0.2 * Math.sin(st.time * 6)) + ')'; cx.beginPath(); cx.ellipse(x, y - 15, 12, 17, 0, 0, 6.283); cx.stroke(); }
    return spr;
  }
  // soft contact shadow on the ground below an entity; shrinks while airborne
  function shadow(wx, wy, w) {
    var gy = mapRef.surfBelow(wx, wy - 0.05), h = Math.max(0, gy - wy), k = Math.max(0.25, 1 - h / 5);
    cx.fillStyle = 'rgba(10,6,20,' + (0.32 * k).toFixed(3) + ')';
    cx.beginPath(); cx.ellipse(sx(wx), sy(gy) - 1, w * PX * 0.75 * k, 2.2 * k, 0, 0, 6.283); cx.fill();
  }
  // particles API
  function burst(x, y, color, n, spd, g) {
    for (var i = 0; i < (n || 8); i++) { var a = Math.random() * 6.28, v = (spd || 4) * (0.4 + Math.random()); particles.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2, g: g == null ? 12 : g, life: 0.4 + Math.random() * 0.4, c: color, s: Math.random() < 0.3 ? 3 : 2, a: api.fxAlpha }); }
  }
  function slash(x, y, dir, r, color) { for (var i = 0; i < 10; i++) particles.push({ x: x + dir * (0.5 + Math.random() * r), y: y - 0.5 - Math.random() * 1.5, vx: dir * 4, vy: -1 + Math.random() * 2, g: 0, life: 0.18 + Math.random() * 0.1, c: color || '#ffffff', a: api.fxAlpha }); }
  function ring(x, y, r, color) { for (var i = 0; i < 24; i++) { var a = i / 24 * 6.28; particles.push({ x: x + Math.cos(a) * r * 0.3, y: y - 0.3, vx: Math.cos(a) * r * 3, vy: Math.sin(a) * r * 0.8, g: 0, life: 0.35, c: color || '#ffd080', a: api.fxAlpha }); } }
  function text(x, y, str, color, size, life) { texts.push({ x: x, y: y, s: str, c: color || '#fff', z: size || 11, life: life || 0.9, vy: -2.4, vx: (Math.random() - 0.5) * 0.8, t0: life || 0.9 }); }
  function drawText(st, dt) {
    tx.setTransform(1, 0, 0, 1, 0, 0); tx.clearRect(0, 0, tv.width, tv.height);
    var k = tv.width / VW;
    tx.textAlign = 'center'; tx.textBaseline = 'bottom';
    // names
    (st.npcs || []).forEach(function (n) { var x = sx(n.x), y = sy(n.y) - 33; if (x < -30 || x > VW + 30) return; label(n.def.name, x * k, y * k, '#ffe9a8', 10 * k / 2.2); });
    (st.avatars || []).forEach(function (a) { var x = sx(a.x), y = sy(a.y) - 33; label((a.title || a.tl ? '«' + (a.title || a.tl) + '» ' : '') + (a.name || a.n), x * k, y * k, a.companion || a.cp ? '#a0e0ff' : '#ffffff', 10 * k / 2.2); });
    if (st.me) label(st.me.name, sx(st.me.x) * k, (sy(st.me.y) - 33) * k, '#b0ffb0', 10 * k / 2.2);
    (st.monsters || []).forEach(function (m) { if (m.dead || m.d) return; var g = m.grade || m.g; if (g >= 3 || m.boss || m.b) label((m.title ? m.title + ' ' : '') + (m.name || m.n) + ' [G' + g + ']', sx(m.x) * k, (sy(m.y) - m.h * 16 - 8) * k, g >= 4 ? '#ffb347' : '#ff9090', 10 * k / 2.2); });
    mapRef.portals.forEach(function (p, i) { var x = sx(p.x); if (x < -40 || x > VW + 40 || (p.secret && !(st.secretOk || [])[i])) return; label('▲ ' + p.label, x * k, (sy(p.y) - 34) * k, p.transport ? '#ffd860' : '#9fe7ff', 9 * k / 2.2); });
    mapRef.stations.forEach(function (s) { var x = sx(s.x); if (x < -40 || x > VW + 40) return; label(STATION_NAME[s.type] || s.type, x * k, (sy(s.y) - (s.type === 'campfire' ? 24 : 56)) * k, '#fff', 9 * k / 2.2); });
    if (st.nearLabel) label(st.nearLabel, sx(st.me.x) * k, (sy(st.me.y) - 45) * k, '#ffff80', 10 * k / 2.2);
    // floating damage / combo text
    texts = texts.filter(function (t) { t.life -= dt; return t.life > 0; });
    texts.forEach(function (t) {
      t.y += t.vy * dt; t.x += t.vx * dt; t.vy *= Math.exp(-dt * 3);
      var age = t.t0 - t.life, pop = 1 + 0.7 * Math.max(0, 1 - age / 0.12); // pop in, then settle
      tx.globalAlpha = Math.min(1, t.life / t.t0 * 2);
      tx.font = 'bold ' + Math.round(t.z * k * pop) + 'px "DungGeunMo","Galmuri11",monospace,sans-serif';
      tx.lineWidth = 3 * k / 2.2; tx.strokeStyle = '#140a14'; tx.strokeText(t.s, sx(t.x) * k, sy(t.y) * k);
      tx.fillStyle = t.c; tx.fillText(t.s, sx(t.x) * k, sy(t.y) * k);
    });
    tx.globalAlpha = 1;
  }
  var STATION_NAME = { inn: '여관', shop: '잡화점', bank: '은행', board: '공공 의뢰 게시판', altar: '전향 의식 제단', workbench: '작업대', forge: '대장간', auction: '경매장', house: '하우징', campfire: '야영 모닥불' };
  function label(s, x, y, c, z) {
    tx.font = Math.round(z * 2.2) + 'px "DungGeunMo","Galmuri11",monospace,sans-serif';
    tx.lineWidth = Math.max(2, z * 0.6); tx.strokeStyle = 'rgba(10,6,14,0.85)'; tx.strokeText(s, x, y); tx.fillStyle = c; tx.fillText(s, x, y);
  }
  function drawWeather(st, dt) {
    var sub = mapRef.sub, c = st.clock || {}, kind = null;
    if (sub.theme === 'snow' || (c.season === 'winter' && sub.realm === 'erdeon' && sub.kind !== 'safe')) kind = 'snow';
    else if (sub.theme === 'desert' && c.phase === 'day') kind = 'sand';
    else if (sub.theme === 'swamp') kind = 'fog';
    else if (sub.realm === 'thalassia') kind = 'bubble';
    else if (/volcano|inferno/.test(sub.theme)) kind = 'ember';
    else if (/crystal|void/.test(sub.theme) || (c.voidNight && c.voidNight.active)) kind = 'spark';
    else if (sub.realm === 'aerion' && (c.phase === 'night' || c.season === 'summer')) kind = 'wind';
    else if (O.env.raining(sub, c)) kind = 'rain';
    if (c.meteor && c.meteor.active && (sub.realm === 'erdeon' || sub.realm === 'aerion') && Math.random() < 0.05) particles.push({ x: cam.x / PX + Math.random() * 30, y: cam.y / PX, vx: -8, vy: 10, g: 0, life: 1.2, c: '#fff8c0', s: 2 });
    if (!kind) return;
    while (weather.length < (kind === 'fog' ? 6 : 70)) weather.push({ x: Math.random() * VW, y: Math.random() * VH, v: Math.random() });
    weather.forEach(function (w) {
      if (kind === 'snow') { w.y += (12 + w.v * 10) * dt; w.x += Math.sin(st.time + w.v * 6) * 6 * dt; cx.fillStyle = '#fff'; cx.fillRect(w.x, w.y, 1 + (w.v > 0.7), 1 + (w.v > 0.7)); }
      else if (kind === 'rain') { w.y += 180 * dt; w.x -= 30 * dt; cx.fillStyle = 'rgba(180,200,255,0.6)'; cx.fillRect(w.x, w.y, 1, 4); }
      else if (kind === 'sand') { w.x -= (80 + w.v * 80) * dt; w.y += Math.sin(st.time * 2 + w.v) * 10 * dt; cx.fillStyle = 'rgba(230,200,140,0.6)'; cx.fillRect(w.x, w.y, 2, 1); }
      else if (kind === 'fog') { w.x += 6 * dt; cx.fillStyle = 'rgba(200,220,190,0.10)'; cx.fillRect(w.x - 80, w.y - 20, 160, 40); }
      else if (kind === 'bubble') { w.y -= (10 + w.v * 14) * dt; cx.strokeStyle = 'rgba(200,240,255,0.6)'; cx.strokeRect(w.x, w.y, 2, 2); }
      else if (kind === 'ember') { w.y -= (14 + w.v * 10) * dt; w.x += Math.sin(st.time * 3 + w.v * 9) * 8 * dt; cx.fillStyle = w.v > 0.5 ? '#ffb040' : '#ff6020'; cx.fillRect(w.x, w.y, 1, 1); }
      else if (kind === 'spark') { cx.fillStyle = 'rgba(230,160,255,' + (0.3 + 0.7 * Math.abs(Math.sin(st.time * 2 + w.v * 9))) + ')'; cx.fillRect(w.x, w.y, 1, 1); }
      else if (kind === 'wind') { w.x += (120 + w.v * 80) * dt; cx.fillStyle = 'rgba(255,255,255,0.35)'; cx.fillRect(w.x, w.y, 6, 1); }
      if (w.y > VH) w.y = -2; if (w.y < -4) w.y = VH; if (w.x < -10) w.x = VW + 5; if (w.x > VW + 10) w.x = -5;
    });
  }
  // darkness: night / Katabra silence / deep sea / vision penalties, with light around the player and light sources
  function drawLight(st) {
    var sub = mapRef.sub, c = st.clock || {}, dark = 0;
    if (sub.realm === 'katabra') {
      var floor = mapRef.region.num - 8;
      dark = c.phase === 'night' ? 0.88 : c.phase === 'dusk' || c.phase === 'dawn' ? 0.6 : floor <= 3 ? 0.25 : 0.55;
    } else if (/deep|abyss/.test(sub.theme)) dark = c.phase === 'night' ? 0.75 : 0.65;
    else if (sub.realm === 'thalassia') dark = (1 - st.daylight) * 0.55 + (sub.depth - 1) * 0.12;
    else dark = (1 - st.daylight) * 0.62;
    if (st.vision && st.vision > 0) dark = Math.max(dark, st.vision <= 7 ? 0.85 : 0.7);
    if (dark < 0.05) return dark;
    lx.globalCompositeOperation = 'source-over'; lx.clearRect(0, 0, VW, VH);
    lx.fillStyle = 'rgba(4,6,18,' + dark + ')'; lx.fillRect(0, 0, VW, VH);
    lx.globalCompositeOperation = 'destination-out';
    var rad = (st.vision && st.vision > 0 ? st.vision : 9) * PX;
    hole(sx(st.me.x), sy(st.me.y) - 14, rad);
    (st.lights || []).forEach(function (L) { hole(sx(L.x), sy(L.y), L.r * PX); });
    mapRef.stations.forEach(function (s) { hole(sx(s.x), sy(s.y) - 10, 70); });
    mapRef.hazards.forEach(function (h) { hole(sx(h[0] + h[1] / 2), sy(mapRef.base), 60); });
    lx.globalCompositeOperation = 'source-over';
    cx.drawImage(light, 0, 0);
    return dark;
  }
  function hole(x, y, r) {
    var g = lx.createRadialGradient(x, y, r * 0.15, x, y, r);
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    lx.fillStyle = g; lx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function toScreen(x, y) { return { x: sx(x), y: sy(y) }; }
  function toWorld(px, py) { return { x: (px + cam.x) / PX, y: (py + cam.y) / PX }; }
  var api = { init: init, resize: resize, setMap: setMap, draw: draw, burst: burst, slash: slash, ring: ring, text: text, toScreen: toScreen, toWorld: toWorld,
    hit: hit, kill: kill, shake: shake, dust: dust, shk: shk, cam: cam, PRIMER_COL: PRIMER_COL, EL_COL: EL_COL, VW: VW, VH: VH, PX: PX, fxAlpha: 1 };
  return api;
})();
