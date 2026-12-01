// World renderer: parallax backgrounds, cached tile layer, nodes/NPCs/stations/portals, monsters (HP bars, primer tints,
// telegraphs), players & companions, projectiles/zones/summons, VFX particles, darkness & light mask, weather, text layer.
var O = globalThis.O || (globalThis.O = {});

O.render = (function () {
  var PX = 16, VW = 480, VH = 270;
  var S = O.sprites, MG = O.mapgen;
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
    var theme = map.sub.theme;
    tileLayer = document.createElement('canvas'); tileLayer.width = map.w * PX; tileLayer.height = map.h * PX;
    var t = tileLayer.getContext('2d');
    for (var y = 0; y < map.h; y++) for (var x = 0; x < map.w; x++) {
      var v = map.get(x, y);
      if (v === MG.SOLID) t.drawImage(S.tile(theme, map.get(x, y - 1) === MG.SOLID ? 'fill' : 'top'), x * PX, y * PX);
      else if (v === MG.PLAT) t.drawImage(S.tile(theme, 'plat'), x * PX, y * PX);
      else if (v === MG.LADDER) t.drawImage(S.tile(theme, 'ladder'), x * PX, y * PX);
      else if (v === MG.HAZARD) t.drawImage(S.tile(theme, 'hazard'), x * PX, y * PX);
    }
    particles = []; texts = []; weather = [];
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
    updateCam(st.me.x, st.me.y, dt);
    var theme = mapRef.sub.theme;
    // sky + parallax
    var sk = skyColors(st), g = cx.createLinearGradient(0, 0, 0, VH);
    g.addColorStop(0, sk[0]); g.addColorStop(1, sk[1]); cx.fillStyle = g; cx.fillRect(0, 0, VW, VH);
    if (st.clock && st.clock.eclipse && st.clock.eclipse.active && mapRef.sub.realm !== 'katabra') { cx.fillStyle = '#a01818'; cx.beginPath(); cx.arc(380, 40, 14, 0, 7); cx.fill(); }
    else if (st.daylight < 0.5 && mapRef.sub.realm !== 'katabra' && mapRef.sub.realm !== 'thalassia') { cx.fillStyle = '#f0f0d8'; cx.beginPath(); cx.arc(380, 40, 10, 0, 7); cx.fill(); for (var s2 = 0; s2 < 30; s2++) cx.fillRect((s2 * 97) % VW, (s2 * 53) % 120, 1, 1); }
    var far = S.background(theme, 'far', 960, VH), mid = S.background(theme, 'mid', 960, VH);
    var fx = -(cam.x * 0.2) % 960, mx = -(cam.x * 0.45) % 960;
    cx.globalAlpha = 0.9; cx.drawImage(far, fx, -cam.y * 0.1); cx.drawImage(far, fx + 960, -cam.y * 0.1);
    cx.globalAlpha = 1; cx.drawImage(mid, mx, -cam.y * 0.2 + 10); cx.drawImage(mid, mx + 960, -cam.y * 0.2 + 10);
    if (mapRef.water) { cx.fillStyle = 'rgba(20,80,140,0.18)'; cx.fillRect(0, 0, VW, VH); }
    // tiles
    cx.drawImage(tileLayer, Math.round(cam.x), Math.round(cam.y), VW, VH, 0, 0, VW, VH);
    // portals
    mapRef.portals.forEach(function (p, i) {
      if (p.secret && !(st.secretOk || [])[i]) return; // Stage 2 secret passages stay hidden until usable
      var x = sx(p.x), y = sy(p.y);
      if (x < -20 || x > VW + 20) return;
      var t = (st.time * 3) % 6;
      cx.fillStyle = p.transport ? 'rgba(255,210,90,0.5)' : p.gate ? 'rgba(160,120,255,0.5)' : 'rgba(120,220,255,0.5)';
      cx.fillRect(x - 6, y - 26, 12, 26);
      cx.fillStyle = '#ffffff'; cx.fillRect(x - 1, y - 24 + t * 3, 2, 2);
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
    // NPCs
    (st.npcs || []).forEach(function (n) {
      var x = sx(n.x), y = sy(n.y); if (x < -16 || x > VW + 16) return;
      var spr = S.npcSprite(n.def); cx.drawImage(spr, x - 11, y - 30);
      if (n.mark) { cx.fillStyle = st.time % 1 < 0.5 ? '#ffd040' : '#c070ff'; cx.fillRect(x - 2, y - 40, 4, 6); }
    });
    // drops
    (st.drops || []).forEach(function (d) {
      var x = sx(d.x), y = sy(d.y);
      if (d.or) { cx.fillStyle = '#ffd040'; cx.fillRect(x - 2, y - 5 - Math.sin(st.time * 5) * 1, 4, 4); }
      else { var def = O.content.items[d.item]; if (def) cx.drawImage(S.itemIcon(d.item, def), x - 7, y - 15 - Math.sin(st.time * 4 + d.x) * 1); }
    });
    // monsters
    (st.monsters || []).forEach(function (m) { drawMonster(m, st); });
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
    drawWeather(st, dt);
    drawLight(st);
    drawText(st, dt);
  }
  function drawStation(s) {
    var x = sx(s.x), y = sy(s.y); if (x < -30 || x > VW + 30) return;
    var col = { inn: '#c8803a', shop: '#3a8ac8', bank: '#d8b040', board: '#8a6a4a', altar: '#a070ff', workbench: '#8a6a3a', forge: '#c84a2a', auction: '#4aa070', house: '#a05a5a', campfire: '#ff8030' }[s.type] || '#888';
    if (s.type === 'campfire') { cx.fillStyle = '#6a4a2a'; cx.fillRect(x - 5, y - 2, 10, 2); cx.fillStyle = Math.random() < 0.5 ? '#ffb040' : '#ff6020'; cx.fillRect(x - 2, y - 7, 4, 5); return; }
    cx.fillStyle = S.shade(col, -0.4); cx.fillRect(x - 12, y - 22, 24, 22);
    cx.fillStyle = col; cx.fillRect(x - 13, y - 26, 26, 5);
    cx.fillStyle = '#f0e8d0'; cx.fillRect(x - 4, y - 12, 8, 12);
  }
  function drawMonster(m, st) {
    if (m.dead || m.d) return;
    var x = sx(m.x), y = sy(m.y); if (x < -120 || x > VW + 120) return;
    var cls = m.cls || O.monsters.classify(m.name || m.n);
    var frame = Math.floor(st.time * (m.boss || m.b ? 2 : 4) + (O.util.hash(m.id) % 4)) % 2;
    var spr = O.sprites.monster(cls, m.w, m.h, m.grade || m.g, frame, m.night || m.ng);
    var face = m.facing || m.f || -1;
    cx.save();
    if (face > 0) { cx.translate(x, 0); cx.scale(-1, 1); cx.translate(-x, 0); }
    var wind = m.windup ? m.windup.kind : m.wu;
    if (wind) { cx.globalAlpha = 0.6 + 0.4 * Math.sin(st.time * 30); }
    cx.drawImage(spr, Math.round(x - spr.width / 2), Math.round(y - spr.height + 2));
    cx.restore(); cx.globalAlpha = 1;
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
  function drawAvatar(a, st, me) {
    if (!a) return;
    var x = sx(a.x), y = sy(a.y); if (!me && (x < -20 || x > VW + 20)) return;
    var fam = a.job ? (O.prog.jobById[a.job] || {}).family : null;
    var frames = S.playerFrames(a.look || {}, fam, a.fashion || a.fa, a.weaponId || a.w);
    var pose = a.dead || a.d ? 'dead' : a.pose || 'idle';
    var list = frames[pose] || frames.idle;
    var f = list[Math.floor(st.time * (pose === 'walk' ? 8 : 2)) % list.length];
    var face = a.facing || a.f || 1;
    var spr = f[face > 0 ? 0 : 1];
    if (me && a.flash) cx.globalAlpha = 0.5 + 0.5 * Math.sin(st.time * 40);
    cx.drawImage(spr, x - 11, y - 30);
    cx.globalAlpha = 1;
    if (me && a.guarding) { cx.strokeStyle = 'rgba(160,200,255,0.9)'; cx.beginPath(); cx.arc(x + face * 6, y - 14, 10, face > 0 ? -1 : 2.1, face > 0 ? 1 : 4.2); cx.stroke(); }
    if (me && a.dodging) { cx.fillStyle = 'rgba(255,255,255,0.25)'; cx.fillRect(x - 12 - face * 6, y - 28, 22, 28); }
    if (a.shield > 0) { cx.strokeStyle = 'rgba(120,220,255,0.7)'; cx.strokeRect(x - 10, y - 31, 20, 31); }
  }
  // particles API
  function burst(x, y, color, n, spd, g) {
    for (var i = 0; i < (n || 8); i++) { var a = Math.random() * 6.28, v = (spd || 4) * (0.4 + Math.random()); particles.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2, g: g == null ? 12 : g, life: 0.4 + Math.random() * 0.4, c: color, s: Math.random() < 0.3 ? 3 : 2, a: api.fxAlpha }); }
  }
  function slash(x, y, dir, r, color) { for (var i = 0; i < 10; i++) particles.push({ x: x + dir * (0.5 + Math.random() * r), y: y - 0.5 - Math.random() * 1.5, vx: dir * 4, vy: -1 + Math.random() * 2, g: 0, life: 0.18 + Math.random() * 0.1, c: color || '#ffffff', a: api.fxAlpha }); }
  function ring(x, y, r, color) { for (var i = 0; i < 24; i++) { var a = i / 24 * 6.28; particles.push({ x: x + Math.cos(a) * r * 0.3, y: y - 0.3, vx: Math.cos(a) * r * 3, vy: Math.sin(a) * r * 0.8, g: 0, life: 0.35, c: color || '#ffd080', a: api.fxAlpha }); } }
  function text(x, y, str, color, size, life) { texts.push({ x: x, y: y, s: str, c: color || '#fff', z: size || 11, life: life || 0.9, vy: -1.2, t0: life || 0.9 }); }
  function drawText(st, dt) {
    tx.setTransform(1, 0, 0, 1, 0, 0); tx.clearRect(0, 0, tv.width, tv.height);
    var k = tv.width / VW;
    tx.textAlign = 'center'; tx.textBaseline = 'bottom';
    // names
    (st.npcs || []).forEach(function (n) { var x = sx(n.x), y = sy(n.y) - 31; if (x < -30 || x > VW + 30) return; label(n.def.name, x * k, y * k, '#ffe9a8', 10 * k / 2.2); });
    (st.avatars || []).forEach(function (a) { var x = sx(a.x), y = sy(a.y) - 31; label((a.title || a.tl ? '«' + (a.title || a.tl) + '» ' : '') + (a.name || a.n), x * k, y * k, a.companion || a.cp ? '#a0e0ff' : '#ffffff', 10 * k / 2.2); });
    if (st.me) label(st.me.name, sx(st.me.x) * k, (sy(st.me.y) - 31) * k, '#b0ffb0', 10 * k / 2.2);
    (st.monsters || []).forEach(function (m) { if (m.dead || m.d) return; var g = m.grade || m.g; if (g >= 3 || m.boss || m.b) label((m.title ? m.title + ' ' : '') + (m.name || m.n) + ' [G' + g + ']', sx(m.x) * k, (sy(m.y) - m.h * 16 - 8) * k, g >= 4 ? '#ffb347' : '#ff9090', 10 * k / 2.2); });
    mapRef.portals.forEach(function (p, i) { var x = sx(p.x); if (x < -40 || x > VW + 40 || (p.secret && !(st.secretOk || [])[i])) return; label('▲ ' + p.label, x * k, (sy(p.y) - 28) * k, p.transport ? '#ffd860' : '#9fe7ff', 9 * k / 2.2); });
    mapRef.stations.forEach(function (s) { var x = sx(s.x); if (x < -40 || x > VW + 40) return; label(STATION_NAME[s.type] || s.type, x * k, (sy(s.y) - 27) * k, '#fff', 9 * k / 2.2); });
    if (st.nearLabel) label(st.nearLabel, sx(st.me.x) * k, (sy(st.me.y) - 42) * k, '#ffff80', 10 * k / 2.2);
    // floating damage / combo text
    texts = texts.filter(function (t) { t.life -= dt; return t.life > 0; });
    texts.forEach(function (t) {
      t.y += t.vy * dt;
      tx.globalAlpha = Math.min(1, t.life / t.t0 * 2);
      tx.font = 'bold ' + Math.round(t.z * k / 2.2 * 2.2) + 'px "DungGeunMo","Galmuri11",monospace,sans-serif';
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
    if (dark < 0.05) return;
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
  }
  function hole(x, y, r) {
    var g = lx.createRadialGradient(x, y, r * 0.15, x, y, r);
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    lx.fillStyle = g; lx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function toScreen(x, y) { return { x: sx(x), y: sy(y) }; }
  function toWorld(px, py) { return { x: (px + cam.x) / PX, y: (py + cam.y) / PX }; }
  var api = { init: init, resize: resize, setMap: setMap, draw: draw, burst: burst, slash: slash, ring: ring, text: text, toScreen: toScreen, toWorld: toWorld,
    cam: cam, PRIMER_COL: PRIMER_COL, EL_COL: EL_COL, VW: VW, VH: VH, PX: PX, fxAlpha: 1 };
  return api;
})();
