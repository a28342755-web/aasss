// World renderer (720x405 internal, 24 px/m): sky, sun/moon, clouds, three hazy parallax layers with fog bands and light
// shafts, a pre-baked shaded tile layer, buildings/portals/nodes, NPCs and players on the skeletal rig with simulated
// capes/hair/scarves, monsters with hit flash / squash / telegraph, a particle system (sparks, smoke, shock rings,
// impact flashes, debris, motes), foreground silhouettes, a multiply light map (tinted ambient + coloured lights), an
// additive bloom-source pass, then hand-off to O.post (WebGL bloom + grading) or a plain canvas blit. Names, damage
// numbers and labels go on a separate high-resolution text canvas.
var O = globalThis.O || (globalThis.O = {});

O.render = (function () {
  var S = O.sprites, MG = O.mapgen, RG = O.rig;
  var PX = S.PX, VW = 720, VH = 405, U = PX / 16, TS = VW / 480; // U scales legacy 16 px offsets, TS keeps label size
  var gameCv, cv, cx, tv, tx, glCv, dpr = 1, usePost = false, quality = 'high';
  var tileLayer = null, mapRef = null, light = null, lx = null, emitters = [], fgProps = [], fogTex = null;
  var bgCv = null, bgx = null, mask = null, mk = null; // backdrop pass + world coverage mask
  var particles = [], texts = [], weather = [], motes = [], npcLooks = {}, meTrail = [], mfx = {}, ghosts = [], cloth = {}, rt = 0, rimC = '#ffe6b8';
  var shk = { tr: 0, on: true }, fxs = { flash: 0, ca: 0, zoom: 0, ink: 0 }, inkAt = 0, perf = { n: 0, acc: 0, done: false };
  var PRIMER_COL = { '빙결': '#7fe9ff', '혹한': '#7fe9ff', '화상': '#ff9a3c', '침수': '#4aa8ff', '습기': '#4aa8ff', '감전': '#ffe95a', '부식': '#b6ff4a', '산성': '#b6ff4a',
    '출혈': '#8a2be2', '맹독': '#8a2be2', '에어본': '#d0a070', '속박': '#ff5a5a', '골절': '#ff5a5a', '기절': '#ffd0d0', '수면': '#8080ff', '공포': '#5a3d8a',
    '시야 차단': '#c0c0ff', '실명': '#c0c0ff', '저주': '#fff1a8', '역병': '#fff1a8', '암흑': '#fff1a8', '불안정 룬 각인': '#7f9cff', '약점 스캔': '#7f9cff', '공허 잠식': '#ff3cf0', '시간 정지': '#ff3cf0' };
  var EL_COL = { '화염': '#ff7a2a', '빙결': '#8fe8ff', '번개': '#fff060', '신성': '#fff4b0', '암흑': '#a060ff', '대지': '#c09060', '바람': '#d0ffff', '공허': '#ff40f0', '독': '#90ff60', '마력': '#90a0ff', '빛': '#fff8c0' };
  var EMIT = { crystal: 1, lantern: 1, ember: 1, lamp: 1 };

  // ---------------- setup ----------------
  function init(canvas, text) {
    gameCv = canvas; tv = text; tx = tv.getContext('2d');
    gameCv.width = VW; gameCv.height = VH;
    cv = document.createElement('canvas'); cv.width = VW; cv.height = VH; // offscreen scene for post-processing
    glCv = document.createElement('canvas'); glCv.id = 'gl'; gameCv.parentNode.insertBefore(glCv, gameCv.nextSibling);
    light = document.createElement('canvas'); light.width = VW; light.height = VH; lx = light.getContext('2d');
    bgCv = document.createElement('canvas'); bgCv.width = VW; bgCv.height = VH; bgx = bgCv.getContext('2d'); bgx.imageSmoothingEnabled = false;
    mask = document.createElement('canvas'); mask.width = VW; mask.height = VH; mk = mask.getContext('2d');
    try { quality = localStorage.getItem('orthea.gfx') || 'high'; } catch (e) { quality = 'high'; }
    setQuality(quality); perf.done = false; // the startup choice may still be auto-corrected
    resize();
  }
  function setQuality(q) {
    quality = q; if (perf) perf.done = true; // an explicit choice is never overridden by the auto guard
    if (!cv) return false;
    usePost = q === 'high' && !!O.post && O.post.init(glCv);
    cx = (usePost ? cv : gameCv).getContext('2d'); cx.imageSmoothingEnabled = false;
    glCv.style.display = usePost ? 'block' : 'none'; gameCv.style.display = usePost ? 'none' : 'block';
    try { localStorage.setItem('orthea.gfx', q); } catch (e) { /* not persisted */ }
    resize();
    return usePost;
  }
  function resize() {
    if (!tv) return {};
    var w = window.innerWidth, h = window.innerHeight, scale = Math.min(w / VW, h / VH);
    var cw = Math.floor(VW * scale), ch = Math.floor(VH * scale);
    [gameCv, tv, glCv].forEach(function (c) { if (!c) return; c.style.width = cw + 'px'; c.style.height = ch + 'px'; c.style.left = Math.floor((w - cw) / 2) + 'px'; c.style.top = Math.floor((h - ch) / 2) + 'px'; });
    dpr = Math.min(2, window.devicePixelRatio || 1);
    tv.width = Math.floor(cw * dpr); tv.height = Math.floor(ch * dpr);
    if (glCv) { glCv.width = Math.min(2560, Math.floor(cw * dpr)); glCv.height = Math.min(1440, Math.floor(ch * dpr)); }
    return { scale: scale, left: (w - cw) / 2, top: (h - ch) / 2 };
  }
  var vines = [];
  function setMap(map) {
    mapRef = map;
    var theme = map.sub.theme, dec = S.DECOR[theme] || S.DECOR.plains, r = O.util.rng(O.util.hash(map.id + ':decor'));
    vines = [];
    var vc = /forest|swamp|jungle|grove|marsh|bog/.test(theme) ? ['#2c6440', '#5c9e56'] : /cave|ruin|dwarf|necro|deep|crystal|mine/.test(theme) ? ['#3c4a36', '#6a7a4a'] : null;
    if (vc) (map.platforms || []).forEach(function (pl) { for (var n = 1 + Math.floor(r() * 2), i = 0; i < n; i++) {
      var vx = (pl[0] + 0.3 + r() * (pl[1] - pl[0] + 0.4)) * PX, vy = (pl[2] + 0.45) * PX, len = 4 + Math.floor(r() * 6), pts = [];
      for (var k = 0; k <= len; k++) pts.push([vx, vy + k * 4, vx, vy + k * 4]);
      vines.push({ p: pts, c: vc, front: vines.length % 3 === 0, ph: r() * 6.283 }); } });
    var P = S.THEME[theme] || S.THEME.plains;
    tileLayer = O.terrain.paint(map, P, theme); // the ground at full resolution with organic edges (client/terrain.js)
    var t = tileLayer.getContext('2d'), surf = tileLayer.surf;
    for (var ly = 0; ly < map.h - 1; ly++) for (var lx = 0; lx < map.w; lx++) if (map.get(lx, ly) === MG.PLAT && map.get(lx, ly + 1) === MG.LADDER) t.drawImage(S.tile(theme, 'ladder', 0), lx * PX, ly * PX); // the rope's top rung sits behind its plank, so it no longer hangs a tile short
    O.terrain.planks(t, map, P, theme);
    function solid(x, y) { return map.get(x, y) === MG.SOLID; }
    emitters = [];
    for (var y = 0; y < map.h; y++) for (var x = 0; x < map.w; x++) {
      var v = map.get(x, y), px = x * PX, py = y * PX, vr = (x * 7 + y * 13) % 3;
      if (v === MG.SOLID) {
        if (!solid(x, y - 1) && map.get(x, y - 1) === MG.AIR && r() < 0.5) {
          var kind = dec[Math.floor(r() * dec.length)];
          t.drawImage(S.decor(theme, kind, Math.floor(r() * 5)), px, py + surf[px + 12] - PX + 1);
          if (EMIT[kind]) emitters.push({ x: x + 0.5, y: y - 0.4, c: kind === 'crystal' ? P.acc : kind === 'ember' ? '#ff7020' : '#ffd070', r: kind === 'crystal' ? 1.6 : 2 });
        }
      } else if (v === MG.LADDER) t.drawImage(S.tile(theme, 'ladder', 0), px, py);
      else if (v === MG.HAZARD) t.drawImage(S.tile(theme, 'hazard', vr), px, py);
    }
    fgProps = [];
    for (var fx = 2; fx < map.w * 1.2; fx += 5 + r() * 7) fgProps.push({ x: fx, k: Math.floor(r() * 3), s: 0.7 + r() * 0.6 });
    fogTex = fogTexture(theme);
    particles = []; texts = []; weather = []; motes = []; mfx = {}; ghosts = []; meTrail = []; cloth = {};
    if (O.skillfx) O.skillfx.clear(); if (O.pfx) O.pfx.clear();
  }
  function fogTexture(theme) {
    var c = document.createElement('canvas'); c.width = 1440; c.height = 120; var x = c.getContext('2d'), r = O.util.rng(O.util.hash(theme + 'fog'));
    var col = /volcano|inferno/.test(theme) ? '255,150,110' : /swamp|necro/.test(theme) ? '190,215,170' : /crystal|void/.test(theme) ? '210,170,255' : /coral|sea|deep|abyss/.test(theme) ? '150,210,240' : '230,236,245';
    for (var i = 0; i < 26; i++) { var gx = r() * 1440, gy = 40 + r() * 50, gr = 60 + r() * 120, g = x.createRadialGradient(gx, gy, 0, gx, gy, gr); g.addColorStop(0, 'rgba(' + col + ',0.35)'); g.addColorStop(1, 'rgba(' + col + ',0)'); x.fillStyle = g; x.fillRect(gx - gr, gy - gr, gr * 2, gr * 2); }
    return c;
  }

  // ---------------- camera ----------------
  var cam = { x: 0, y: 0, lx: 0 };
  function updateCam(me, dt) {
    cam.lx += (((me.facing || 1) * 52 + (me.vx || 0) * 6) - cam.lx) * Math.min(1, dt * 2.5); // look ahead where you're heading
    var tx2 = me.x * PX - VW / 2 + cam.lx, ty2 = me.y * PX - VH * 0.6 + Math.max(0, (me.vy || 0)) * 4;
    cam.x += (tx2 - cam.x) * Math.min(1, dt * 5); cam.y += (ty2 - cam.y) * Math.min(1, dt * 5);
    cam.x = Math.max(0, Math.min(mapRef.w * PX - VW, cam.x)); cam.y = Math.max(0, Math.min(mapRef.h * PX - VH, cam.y));
  }
  function sx(x) { return Math.round(x * PX - cam.x); }
  function sy(y) { return Math.round(y * PX - cam.y); }

  function skyColors(st, sub) {
    var P = S.THEME[sub.theme] || S.THEME.plains, l = st.daylight, night = ['#05060c', '#16203a'];
    var underground = sub.realm === 'katabra' || /deep|abyss/.test(sub.theme);
    if (underground) return [P.sky[0], P.sky[1]];
    var day = [S.mix(P.sky[0], '#26344c', 0.32), S.mix(P.sky[1], '#7d8ea6', 0.28)]; // cinematic: even the day sky is a little overcast
    var ph = st.clock && st.clock.phase, hz = ph === 'dawn' ? '#ff9a5a' : ph === 'dusk' ? '#ff5a4a' : null;
    return [S.mix(night[0], day[0], l), hz ? S.mix(S.mix(night[1], day[1], l), hz, 0.5) : S.mix(night[1], day[1], l)];
  }

  // ---------------- frame ----------------
  function draw(st, dt) {
    if (!mapRef) return;
    st.dt = dt; rt = st.time;
    // weak device guard: if post-processing holds the game under ~24 fps for 5 s, drop to the plain renderer once
    if (usePost && !perf.done) { perf.acc += dt; perf.n++; if (perf.acc > 5) { perf.done = true; if (perf.n / perf.acc < 24) setQuality('low'); } }
    updateCam(st.me, dt);
    var shx = 0, shy = 0;
    if (shk.tr > 0) { shk.tr = Math.max(0, shk.tr - dt * 1.5); var kk = shk.tr * shk.tr * 9 * U, tq = st.time * 29; // trauma model: big hits shake hard, small ones barely
      shx = Math.round(kk * (Math.sin(tq) * 0.6 + Math.sin(tq * 2.13 + 1.7) * 0.4)); shy = Math.round(kk * (Math.sin(tq * 1.37 + 0.5) * 0.6 + Math.sin(tq * 2.71 + 2.3) * 0.4)); cam.x += shx; cam.y += shy; }
    var theme = mapRef.sub.theme, sub = mapRef.sub, P0 = S.THEME[theme] || S.THEME.plains;
    var open = sub.realm !== 'katabra' && sub.realm !== 'thalassia' && !/cave|crystal|dwarf|necro|inferno|void|abyss|deep/.test(theme);
    var ph0 = st.clock && st.clock.phase; // the key light (upper left, like the light shafts) rims every sprite in the scene's colour
    rimC = sub.realm === 'thalassia' ? '#7ab8ff' : sub.realm === 'katabra' || /crystal/.test(theme) ? '#d29cff' : /inferno|lava/.test(theme) ? '#ff8a3d' : ph0 === 'night' ? '#a8c8ff' : ph0 === 'dusk' || ph0 === 'dawn' ? '#ff9a5a' : '#ffe6b8';
    // backdrop pass on its own canvas, lit on its own: the world's light map must neither crush it at night nor halo it
    var cx0 = cx; cx = bgx;
    var layers = backdrop(st, sub, sy(mapRef.base));
    if (mapRef.water) { cx.fillStyle = 'rgba(20,80,140,0.16)'; cx.fillRect(0, 0, VW, VH); }
    var amb0 = ambient(st);
    if (amb0) { // the silhouettes already carry the time of day through the haze colour: only part of the ambient tint
      cx.globalCompositeOperation = 'multiply'; cx.fillStyle = 'rgb(' + amb0.map(function (v) { return Math.round(v + (255 - v) * 0.55); }).join(',') + ')'; cx.fillRect(0, 0, VW, VH); cx.globalCompositeOperation = 'source-over';
    }
    backdropLights(st, layers);
    cx = cx0; cx.clearRect(0, 0, VW, VH);
    // world
    cx.drawImage(tileLayer, Math.round(cam.x), Math.round(cam.y), VW, VH, 0, 0, VW, VH);
    mapRef.portals.forEach(function (p, i) {
      if (p.secret && !(st.secretOk || [])[i]) return;
      var x = sx(p.x), y = sy(p.y); if (x < -30 || x > VW + 30) return;
      if (O.pfx && O.pfx.portal(cx, x, y, portalKind(p))) return;
      cx.drawImage(S.portal(portalKind(p), Math.floor(st.time * 10)), x - 15, y - 48);
      if (Math.random() < 0.3) spawn({ t: 'mote', x: p.x + (Math.random() - 0.5) * 1.2, y: p.y - Math.random() * 2, vx: 0, vy: -0.6, life: 0.8, c: PORTAL_COL[portalKind(p)], s: 1, add: 1 });
    });
    mapRef.stations.forEach(function (s) { var x = sx(s.x), y = sy(s.y); if (x < -60 || x > VW + 60) return; if (O.pfx && O.pfx.station(cx, x, y, s.type)) return; cx.drawImage(S.station(s.type, Math.floor(rt * 6)), x - 27, y - 54); if (s.type === 'campfire' && Math.random() < 0.4) spawn({ t: 'ember', x: s.x + (Math.random() - 0.5) * 0.5, y: s.y - 0.4, vx: (Math.random() - 0.5) * 0.6, vy: -1.6 - Math.random(), life: 1.2, c: '#ffb040', s: 1, add: 1 }); if (s.type === 'forge' && Math.random() < 0.15) spawn({ t: 'smoke', x: s.x - 0.2, y: s.y - 2.6, vx: 0.2, vy: -0.8, life: 1.6, c: '90,80,80', r: 3, grow: 9 }); });
    (st.nodes || []).forEach(function (n) {
      var x = sx(n.x), y = sy(n.y); if (x < -24 || x > VW + 24) return;
      if (n.type === 'onlyone') { var pa = 0.5 + 0.3 * Math.sin(st.time * 4); cx.fillStyle = 'rgba(255,220,80,' + pa + ')'; cx.fillRect(x - 6, y - 22, 12, 18); cx.fillStyle = '#fff'; cx.fillRect(x - 1, y - 20, 3, 13); return; }
      if (n.type === 'guardian') { var gs = S.monster({ body: n.gd === 'deer' ? 'beast' : n.gd === 'turtle' ? 'slime' : n.gd === 'fox' ? 'beast' : 'bug', seed: O.util.hash(n.gd), palette: ['#ffffff', '#fff8d0', '#c8b070'] }, 1.1, 1.0, 1, Math.floor(st.time * 6) % 4); shadow(n.x, n.y, 0.7); cx.drawImage(gs, x - gs.width / 2, y - gs.height + 3); return; }
      if (n.type === 'corpse') { if (O.pfx && O.pfx.corpse(cx, x, y)) return; cx.fillStyle = 'rgba(120,60,40,0.85)'; cx.fillRect(x - 9, y - 6, 18, 6); return; }
      var ic = S.nodeIcon(n.type); cx.globalAlpha = n.ready === false ? 0.35 : 1; cx.drawImage(ic, x - 12, y - 24); cx.globalAlpha = 1;
    });
    if (st.reveal) st.reveal.forEach(function (rv) { cx.strokeStyle = 'rgba(255,255,120,0.85)'; cx.lineWidth = 2; cx.strokeRect(sx(rv.x) - 14, sy(rv.y) - 27, 28, 28); cx.lineWidth = 1; });
    vinesStep(st, dt); drawVines(false);
    if (!(O.skillfx && O.skillfx.back(cx, st))) (st.zones || []).forEach(function (z) { drawZone(z, st); }); // skill effects: ground layer (client/skillfx.js)
    if (O.pfx) O.pfx.back(cx, st); // pixelfx (client/pfx.js): behind everyone; also steps the effects
    (st.npcs || []).forEach(function (n) { drawNpc(n, st); });
    (st.drops || []).forEach(function (d) {
      var x = sx(d.x), y = sy(d.y), bob = Math.round(Math.sin(st.time * 4 + d.x) * 2);
      if (O.pfx && O.pfx.drop(cx, x, y, d)) return;
      if (d.or) { cx.fillStyle = '#b08020'; cx.fillRect(x - 3, y - 8 + bob, 7, 7); cx.fillStyle = '#ffd040'; cx.fillRect(x - 3, y - 8 + bob, 6, 6); cx.fillStyle = '#fff6c0'; cx.fillRect(x - 2, y - 7 + bob, 2, 2); }
      else { var def = O.content.items[d.item]; if (def) cx.drawImage(S.itemIcon(d.item), x - 12, y - 25 + bob); }
    });
    (st.monsters || []).forEach(function (m) { drawMonster(m, st); });
    ghosts = ghosts.filter(function (gh) { return st.time - gh.t0 < 0.55; });
    ghosts.forEach(function (gh) {
      var a = (st.time - gh.t0) / 0.55, gx = sx(gh.x), gy = sy(gh.y) + 3, slump = Math.min(1, a * 1.6);
      cx.save(); cx.translate(gx + Math.round((gh.face < 0 ? 1 : -1) * slump * 3), gy); if (gh.face < 0) cx.scale(-1, 1);
      cx.globalAlpha = a < 0.6 ? 1 : 1 - (a - 0.6) / 0.4; var w = gh.spr.width * (1 + slump * 0.22), h = gh.spr.height * (1 - slump * 0.78);
      cx.drawImage(a < 0.15 ? S.silhouette(gh.spr, '#ffffff') : gh.spr, -Math.round(w / 2), -Math.round(h), Math.round(w), Math.round(h));
      cx.restore(); cx.globalAlpha = 1;
    });
    (st.summons || []).forEach(function (s) {
      var x = sx(s.x), y = sy(s.y);
      if (s.kind === 'trap') { cx.fillStyle = '#6a5030'; cx.fillRect(x - 9, y - 3, 18, 3); cx.fillStyle = '#c0a060'; cx.fillRect(x - 8, y - 4, 16, 1); return; }
      if (s.kind === 'turret') { cx.fillStyle = '#5a5a6a'; cx.fillRect(x - 8, y - 15, 16, 15); cx.fillStyle = '#8a8a9a'; cx.fillRect(x - 7, y - 15, 14, 3); cx.fillStyle = '#ffd060'; cx.fillRect(x - 2, y - 19, 4, 5); return; }
      var ps = S.monster({ body: 'ghost', seed: O.util.hash(s.n || s.name || 'pet'), palette: ['#a0e0ff', '#ffffff', '#4080c0'] }, 0.8, 0.9, 1, Math.floor(st.time * 6) % 4);
      cx.globalAlpha = 0.88; cx.drawImage(ps, x - ps.width / 2, y - ps.height); cx.globalAlpha = 1;
    });
    (st.avatars || []).forEach(function (a) { drawAvatar(a, st, false); });
    drawAvatar(st.me, st, true);
    drawVines(true);
    if (!(O.skillfx && O.skillfx.on())) (st.projectiles || []).forEach(function (p) { drawProjectile(p, st); });
    if (O.pfx) O.pfx.mid(cx); // pixelfx: dust and smoke, lit with the world
    updateParticles(st, dt, false);
    drawForeground(st);
    framing(st);
    drawWeather(st, dt);
    var amb = lightMap(st);
    cx.globalCompositeOperation = 'destination-over'; cx.drawImage(bgCv, 0, 0); cx.globalCompositeOperation = 'source-over';
    glowPass(st, amb);
    if (O.pfx) O.pfx.front(cx); // pixelfx: what shines
    if (O.skillfx) O.skillfx.front(cx, st); // skill effects: emissive layer, after the light map so they stay bright
    updateParticles(st, dt, true); // additive particles after lighting so they stay bright
    var ph = st.clock && st.clock.phase;
    if (!usePost) { if (ph === 'dawn' || ph === 'dusk') { cx.fillStyle = ph === 'dawn' ? 'rgba(255,170,100,0.10)' : 'rgba(255,110,150,0.12)'; cx.fillRect(0, 0, VW, VH); } cx.drawImage(S.vignette(VW, VH), 0, 0); }
    else O.post.frame(cv, grading(st));
    drawText(st, dt);
    cam.x -= shx; cam.y -= shy;
    fxs.flash = Math.max(0, fxs.flash - dt * 4); fxs.ca = Math.max(0, fxs.ca - dt * 3); fxs.zoom = Math.max(0, fxs.zoom - dt * 0.25); fxs.ink = Math.max(0, fxs.ink - dt);
  }
  // sky + cinematic parallax (+ light shafts) on the current context; returns the layers for backdropLights
  function backdrop(st, sub, hor) {
    var theme = sub.theme, P0 = S.THEME[theme] || S.THEME.plains, q = { daylight: Math.round(st.daylight * 10) / 10, clock: st.clock }, sk = skyColors(q, sub);
    var open = sub.realm !== 'katabra' && sub.realm !== 'thalassia' && !/cave|crystal|dwarf|necro|inferno|void|abyss|deep/.test(theme);
    proceduralSky(st, theme, sub, P0, open);
    // cinematic parallax: silhouettes tinted from the sky haze (far) to the realm's dark tone (near), lit top edges
    var layers = S.parallax(theme), dark = S.mix(S.shade(P0.mid, -0.8), '#070912', 0.5), lit = q.daylight > 0.5 ? '#ffd9a0' : '#9fc0ff';
    layers.forEach(function (L, i) {
      var body = S.mix(sk[1], dark, L.t), tc = S.tintLayer(L, body, S.mix(body, lit, 0.3 + 0.1 * i));
      L.x0 = -Math.round((cam.x * L.par) % S.LW); L.y0 = Math.round(VH - S.LH + (hor - VH * 0.85) * L.v);
      for (var xx = L.x0; xx < VW; xx += S.LW) cx.drawImage(tc, xx, L.y0);
      if (L.y0 + S.LH < VH) { cx.fillStyle = body; cx.fillRect(0, L.y0 + S.LH, VW, VH - L.y0 - S.LH); }
      var hz = cx.createLinearGradient(0, L.y0 + S.LH * 0.45, 0, L.y0 + S.LH); // haze pooling at the foot of each layer
      hz.addColorStop(0, S.rgba(sk[1], 0)); hz.addColorStop(1, S.rgba(sk[1], (0.32 - i * 0.07) * (1 - 0.5 * q.daylight)));
      cx.fillStyle = hz; cx.fillRect(0, L.y0 + S.LH * 0.45, VW, S.LH * 0.55);
      if (i === 1) fogBand(st, L.y0 + S.LH * 0.8, 0.16, 0.18);
    });
    lightShafts(st, open, sub);
    return layers;
  }
  function backdropLights(st, layers) {
    // emissive points stay bright: windows, lanterns, crystals, lava, spirit lights (bloom picks them up)
    layers.forEach(function (L, i) {
      L.lights.forEach(function (l, n) {
        var fl = l.f ? 0.75 + 0.25 * Math.sin(st.time * (2 + n % 5) + n) : 1;
        for (var xx = L.x0; xx < VW; xx += S.LW) {
          var lx = Math.round(xx + l.x), ly = Math.round(L.y0 + l.y); if (lx < -20 || lx > VW + 20) continue;
          cx.globalAlpha = fl * (0.55 + i * 0.12); add(S.glow(l.c, l.g), lx, ly); cx.globalAlpha = 1;
          cx.fillStyle = l.c; cx.fillRect(lx, ly, l.s, l.s);
        }
      });
    });
  }
  // title screen: the same cinematic parallax under a night sky, panning slowly behind the menu
  function title(t) {
    if (!cv) return;
    var st = { time: t, dt: 0.016, daylight: 0.08, clock: { phase: 'night' } }, sub = { theme: 'plains', realm: 'erdeon' };
    cam.x = t * 14; cam.y = 0; tx.setTransform(1, 0, 0, 1, 0, 0); tx.clearRect(0, 0, tv.width, tv.height); // no names left over from the world
    cx.drawImage(bgCv, 0, 0); // keep the last frame under the redraw (no flash)
    var cx0 = cx; cx = bgx; backdropLights(st, backdrop(st, sub, Math.round(VH * 0.85))); cx = cx0;
    cx.drawImage(bgCv, 0, 0);
    if (usePost) O.post.frame(cv, { lift: [0, 0.012, 0.05], gain: [0.86, 0.93, 1.1], gam: [1.12, 1.1, 1.03], sat: 0.85, con: 1.2, bloom: 1.0, th: 0.52, vig: 0.9, grain: 0.035, tint: [1, 1, 1], time: t, zc: [0.5, 0.5], zoom: 1 });
    else cx.drawImage(S.vignette(VW, VH), 0, 0);
  }
  // sky: gradient, eclipse / big moon with stars / soft sun, a distant flock
  function proceduralSky(st, theme, sub, P0, open) {
    var sk = skyColors(st, sub), g = cx.createLinearGradient(0, 0, 0, VH);
    g.addColorStop(0, sk[0]); g.addColorStop(1, sk[1]); cx.fillStyle = g; cx.fillRect(0, 0, VW, VH);
    if (st.clock && st.clock.eclipse && st.clock.eclipse.active && sub.realm !== 'katabra') { add(S.glow('#ff3020', 70), 540, 74); cx.fillStyle = '#a01818'; cx.beginPath(); cx.arc(540, 74, 24, 0, 7); cx.fill(); }
    else if (st.daylight < 0.5 && open) {
      for (var s2 = 0; s2 < 90; s2++) { cx.globalAlpha = 0.25 + 0.75 * Math.abs(Math.sin(st.time * 1.3 + s2 * 1.7)); cx.fillStyle = s2 % 7 ? '#d6dee7' : '#7ab8ff'; cx.fillRect((s2 * 97.3) % VW, (s2 * 53.7) % 230, s2 % 13 ? 1 : 2, s2 % 13 ? 1 : 2); } cx.globalAlpha = 1;
      add(S.glow('#9fc0ff', 120), 540, 78); add(S.glow('#d6dee7', 40), 540, 78);
      cx.fillStyle = '#e9eef3'; cx.beginPath(); cx.arc(540, 78, 26, 0, 7); cx.fill();
      cx.fillStyle = '#b0bccb'; [[531, 70, 5], [550, 84, 4], [545, 66, 3], [534, 88, 2]].forEach(function (c) { cx.beginPath(); cx.arc(c[0], c[1], c[2], 0, 7); cx.fill(); });
    } else if (open) { cx.globalAlpha = 0.22; add(S.glow('#ffd9a0', 90), 560, 70); cx.globalAlpha = 0.6; add(S.glow('#fff0a8', 22), 560, 70); cx.globalAlpha = 1; cx.fillStyle = '#fff0d0'; cx.beginPath(); cx.arc(560, 70, 13, 0, 7); cx.fill(); }
    if (open && st.daylight > 0.3) birds(st);
  }
  function add(img, x, y) { cx.globalCompositeOperation = 'lighter'; cx.drawImage(img, Math.round(x - img.width / 2), Math.round(y - img.height / 2)); cx.globalCompositeOperation = 'source-over'; }

  // ---------------- atmosphere ----------------
  function birds(st) { // a distant flock drifting across the sky, wings beating out of phase
    var t = st.time, base = ((t * 18) % (VW + 400)) - 200 - cam.x * 0.05;
    cx.fillStyle = 'rgba(40,40,60,0.55)';
    for (var i = 0; i < 7; i++) { var bx = Math.round(base + i * 17 - (i % 3) * 9), by = Math.round(70 + (i % 4) * 9 + Math.sin(t * 0.8 + i) * 4), f = Math.sin(t * 9 + i * 1.7) > 0; cx.fillRect(bx, by, 2, 1); cx.fillRect(bx - 2, by + (f ? -1 : 1), 2, 1); cx.fillRect(bx + 2, by + (f ? -1 : 1), 2, 1); }
  }
  // big dark framing silhouettes hanging into the top of the screen (parallax 1.3) — foreground depth like a stage proscenium
  function framing(st) {
    var th = mapRef.sub.theme, P = S.THEME[th] || S.THEME.plains, col = S.shade(P.fill, -0.75);
    var kind = /forest|swamp|seaforest/.test(th) ? 'leaves' : /cave|crystal|dwarf|necro|inferno|void|abyss/.test(th) ? 'stalac' : /coral|seacity|seamount|deep/.test(th) ? 'kelp' : null;
    if (!kind) return;
    var span = 520, off = -((cam.x * 1.3) % span);
    cx.fillStyle = col; cx.globalAlpha = 0.95;
    for (var k = -1; k < 3; k++) {
      var bx = Math.round(off + k * span), seed = Math.floor((cam.x * 1.3) / span) + k, r = O.util.rng(O.util.hash(th + seed));
      if (kind === 'leaves') { for (var i = 0; i < 9; i++) { var lx2 = bx + r() * 260, ly = -10 + r() * 34, rr = 14 + r() * 24; cx.beginPath(); cx.ellipse(lx2, ly + Math.sin(st.time * 0.9 + i) * 2, rr, rr * 0.55, r() - 0.5, 0, 6.283); cx.fill(); } cx.fillRect(bx + 40, -4, 160, 10); for (var v = 0; v < 3; v++) { var vx2 = bx + 60 + v * 60 + r() * 20, vl = 30 + r() * 50; for (var q = 0; q < vl; q += 2) cx.fillRect(Math.round(vx2 + Math.sin(q * 0.15 + st.time + v) * 2), q, 2, 2); } }
      else if (kind === 'stalac') { for (var s2 = 0; s2 < 5; s2++) { var sx2 = bx + r() * 300, sw2 = 16 + r() * 28, sh2 = 30 + r() * 70; cx.beginPath(); cx.moveTo(sx2, -2); cx.lineTo(sx2 + sw2, -2); cx.lineTo(sx2 + sw2 * 0.55, sh2); cx.fill(); } }
      else for (var e = 0; e < 4; e++) { var ex = bx + r() * 300, el = 40 + r() * 70; for (var q2 = 0; q2 < el; q2 += 2) cx.fillRect(Math.round(ex + Math.sin(q2 * 0.08 + st.time * 1.2 + e) * 4), VH - q2, 5, 2); }
    }
    cx.globalAlpha = 1;
  }
  function fogBand(st, y, a, par) {
    if (!fogTex) return;
    var ox = -((cam.x * par + st.time * 6) % 1440);
    cx.globalAlpha = a; cx.drawImage(fogTex, ox, Math.round(y - 60)); cx.drawImage(fogTex, ox + 1440, Math.round(y - 60)); cx.globalAlpha = 1;
  }
  function lightShafts(st, open, sub) {
    var c = st.clock || {}, day = st.daylight > 0.45;
    var on = (open && day) || (sub.realm === 'thalassia' && day && !/deep|abyss/.test(sub.theme)) || /forest|crystal/.test(sub.theme);
    if (!on) return;
    var col = sub.realm === 'thalassia' ? '170,230,255' : /crystal/.test(sub.theme) ? '220,180,255' : c.phase === 'dusk' || c.phase === 'dawn' ? '255,200,150' : '255,246,220';
    cx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < 5; i++) {
      var bx = ((i * 211 + 90) - cam.x * 0.25) % (VW + 300) - 150 + Math.sin(st.time * 0.3 + i) * 14, w = 40 + (i % 3) * 26, a = 0.05 + 0.03 * Math.sin(st.time * 0.7 + i * 2);
      var gr = cx.createLinearGradient(0, 0, 0, VH); gr.addColorStop(0, 'rgba(' + col + ',' + (a * 2).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(' + col + ',0)');
      cx.fillStyle = gr; cx.beginPath(); cx.moveTo(bx, 0); cx.lineTo(bx + w, 0); cx.lineTo(bx + w + 150, VH); cx.lineTo(bx + 150, VH); cx.fill();
    }
    cx.globalCompositeOperation = 'source-over';
    if (motes.length < 40) motes.push({ x: Math.random() * VW, y: Math.random() * VH, v: Math.random(), p: Math.random() * 6 });
    motes.forEach(function (m) { m.y += (sub.realm === 'thalassia' ? -4 : 2) * st.dt * (0.5 + m.v); m.x += Math.sin(st.time * 0.6 + m.p) * 4 * st.dt; if (m.y > VH) m.y = 0; if (m.y < 0) m.y = VH; cx.globalAlpha = 0.25 + 0.5 * Math.abs(Math.sin(st.time * 1.7 + m.p)); cx.fillStyle = 'rgb(' + col + ')'; cx.fillRect(Math.round(m.x), Math.round(m.y), m.v > 0.8 ? 2 : 1, m.v > 0.8 ? 2 : 1); });
    cx.globalAlpha = 1;
  }

  // ---------------- lighting ----------------
  // ambient (multiply) tint per realm / time; null = full daylight (skip the light map)
  function ambient(st) {
    var sub = mapRef.sub, c = st.clock || {}, ph = c.phase, a = null;
    if (sub.realm === 'katabra') { var floor = mapRef.region.num - 8; a = ph === 'night' ? [34, 28, 54] : ph === 'dusk' || ph === 'dawn' ? [86, 76, 112] : floor <= 3 ? [186, 176, 205] : [118, 108, 146]; }
    else if (/deep|abyss/.test(sub.theme)) a = ph === 'night' ? [18, 26, 46] : [32, 48, 74];
    else if (sub.realm === 'thalassia') a = ph === 'night' ? [40, 62, 92] : [Math.max(80, 170 - sub.depth * 25), Math.max(110, 205 - sub.depth * 22), 228];
    else if (ph === 'night') a = [88, 100, 152];
    else if (ph === 'dusk') a = [228, 184, 196];
    else if (ph === 'dawn') a = [236, 206, 188];
    if (st.vision && st.vision > 0) a = (a || [255, 255, 255]).map(function (v) { return Math.round(v * (st.vision <= 7 ? 0.35 : 0.55)); });
    return a;
  }
  function L(col, r, x, y, k) { if (x < -r || x > VW + r || y < -r || y > VH + r) return; lx.globalAlpha = k == null ? 1 : k; lx.drawImage(S.glow(col, Math.round(r)), Math.round(x - r), Math.round(y - r)); }
  function lightMap(st) {
    var a = ambient(st); if (!a) return 0;
    lx.globalCompositeOperation = 'source-over'; lx.globalAlpha = 1; lx.fillStyle = 'rgb(' + a.join(',') + ')'; lx.fillRect(0, 0, VW, VH);
    lx.globalCompositeOperation = 'lighter';
    var dark = 1 - (a[0] + a[1] + a[2]) / 765, pr = (st.vision && st.vision > 0 ? st.vision : 7.5) * PX;
    L('#ffe2c0', pr, sx(st.me.x), sy(st.me.y) - 20, 0.9); L('#ffffff', pr * 0.45, sx(st.me.x), sy(st.me.y) - 20, 0.5);
    (st.avatars || []).forEach(function (o) { L('#ffe2c0', 4 * PX, sx(o.x), sy(o.y) - 20, 0.6); });
    mapRef.stations.forEach(function (s) {
      var x = sx(s.x), y = sy(s.y), fl = 1 + Math.sin(st.time * 11 + s.x) * 0.06;
      if (s.type === 'campfire') L('#ff9a40', 150 * fl, x, y - 12); else if (s.type === 'forge') L('#ff7a30', 120 * fl, x - 10, y - 18);
      else if (s.type === 'altar') L('#c890ff', 110, x, y - 40); else L('#ffd890', 90, x, y - 26, 0.85);
    });
    mapRef.portals.forEach(function (p, i) { if (p.secret && !(st.secretOk || [])[i]) return; L(PORTAL_COL[portalKind(p)], 100, sx(p.x), sy(p.y) - 24); });
    mapRef.hazards.forEach(function (h) { for (var k = 0; k < h[1]; k += 2) L('#ff6a20', 70, sx(h[0] + k + 1), sy(mapRef.base) - 4); });
    emitters.forEach(function (e) { L(e.c, e.r * PX, sx(e.x), sy(e.y), 0.8); });
    (st.projectiles || []).forEach(function (p) { L(p.team === 'm' || p.tm === 'm' ? '#ff6060' : '#ffe8b0', 46, sx(p.x), sy(p.y)); });
    (st.zones || []).forEach(function (z) { L(EL_COL[z.el] || '#a0c0ff', Math.min(140, z.r * PX * 1.2), sx(z.x), sy(z.y) - 6, 0.8); });
    (st.nodes || []).forEach(function (n) { if (n.type === 'onlyone') L('#ffd860', 80, sx(n.x), sy(n.y) - 12); else if (/crystal|voidshard|windcrystal|clue|memory|meteor|glowcoral|spiritherb|fairy|gate/.test(n.type)) L(n.type === 'spiritherb' || n.type === 'fairy' || n.type === 'glowcoral' ? '#a0ffc0' : '#c8a0ff', 56, sx(n.x), sy(n.y) - 12); });
    (st.monsters || []).forEach(function (m) { if (m.dead || m.d) return; var cls = m.cls || O.monsters.classify(m.name || m.n); if (/fire|holy|crystal|dark/.test(cls.element) || cls.body === 'ghost' || cls.body === 'core') L(cls.palette[1], Math.max(40, m.w * PX * 1.6), sx(m.x), sy(m.y) - m.h * PX * 0.5, 0.55); });
    particles.forEach(function (p) { if (p.add && p.lit !== false && p.t !== 'mote') L(p.c, (p.t === 'flash' ? 70 : 26) * (p.life / p.max), sx(p.x), sy(p.y), 0.5); });
    (st.lights || []).forEach(function (q) { L('#a0d8ff', q.r * PX, sx(q.x), sy(q.y)); });
    if (O.skillfx) O.skillfx.lights(L); if (O.pfx) O.pfx.lights(L); // spells light up their surroundings
    lx.globalAlpha = 1; lx.globalCompositeOperation = 'source-over';
    mk.clearRect(0, 0, VW, VH); mk.drawImage(cx.canvas, 0, 0); // world coverage before the multiply makes every pixel opaque
    cx.globalCompositeOperation = 'multiply'; cx.drawImage(light, 0, 0);
    cx.globalCompositeOperation = 'destination-in'; cx.drawImage(mask, 0, 0); cx.globalCompositeOperation = 'source-over';
    return dark;
  }
  // bright additive halos (they become bloom in the post pass)
  function glowPass(st, dark) {
    cx.globalCompositeOperation = 'lighter'; cx.globalAlpha = 0.45 + 0.55 * Math.min(1, dark * 1.4);
    function G(col, r, x, y) { if (x < -r || x > VW + r) return; cx.drawImage(S.glow(col, Math.round(r)), Math.round(x - r), Math.round(y - r)); }
    mapRef.stations.forEach(function (s) {
      var x = sx(s.x), y = sy(s.y), fl = Math.sin(st.time * 13 + s.x) * 3;
      if (s.type === 'campfire') G('#ff8a30', 46 + fl, x, y - 13); else if (s.type === 'forge') G('#ff7020', 38 + fl, x - 12, y - 20);
      else if (s.type === 'altar') G('#c080ff', 34, x, y - 44); else if (/inn|shop|house/.test(s.type)) { G('#ffd080', 20, x - 14, y - 27); G('#ffd080', 20, x + 14, y - 27); }
    });
    mapRef.portals.forEach(function (p, i) { if (p.secret && !(st.secretOk || [])[i]) return; G(PORTAL_COL[portalKind(p)], 30 + Math.round(Math.sin(st.time * 3) * 3), sx(p.x), sy(p.y) - 24); });
    mapRef.hazards.forEach(function (h) { for (var k = 0; k < h[1]; k += 2) G('#ff6020', 30, sx(h[0] + k + 1), sy(mapRef.base) - 3); });
    emitters.forEach(function (e) { G(e.c, 14 + Math.sin(st.time * 3 + e.x) * 2, sx(e.x), sy(e.y)); });
    (st.zones || []).forEach(function (z) { G(EL_COL[z.el] || '#a0c0ff', Math.min(70, z.r * PX * 0.7), sx(z.x), sy(z.y) - 6); });
    (st.nodes || []).forEach(function (n) { if (n.type === 'onlyone') G('#ffd860', 30, sx(n.x), sy(n.y) - 12); else if (/crystal|voidshard|windcrystal|clue|memory|meteor|glowcoral|spiritherb|fairy|gate/.test(n.type)) G(n.type === 'spiritherb' || n.type === 'fairy' ? '#a0ffb0' : '#c8a0ff', 18, sx(n.x), sy(n.y) - 12); });
    cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over';
  }
  // post-processing grade per realm / time of day + transient hit effects
  function grading(st) {
    var sub = mapRef.sub, c = st.clock || {}, ph = c.phase, th = sub.theme;
    // cinematic base grade: deep teal-navy shadows, warm highlights, darker mids, strong contrast, bloom on bright emissives
    var G = { lift: [0.0, 0.01, 0.03], gain: [1.06, 1.0, 0.92], gam: [1.12, 1.1, 1.03], sat: 0.96, con: 1.16, bloom: 0.8, th: 0.62, vig: 0.9, grain: 0.035, tint: [1, 1, 1] };
    function set(o) { for (var k in o) G[k] = o[k]; }
    if (sub.realm === 'katabra') set({ lift: [0.035, 0.0, 0.065], gain: [0.96, 0.92, 1.08], sat: 1.05, con: 1.12, bloom: 0.9, th: 0.62 });
    else if (sub.realm === 'thalassia') set({ lift: [0.0, 0.025, 0.06], gain: [0.86, 1.02, 1.1], sat: 1.02, con: 1.04, bloom: 0.95, th: 0.62 });
    else if (sub.realm === 'aerion') set({ gain: [1.02, 1.03, 1.06], sat: 1.06, bloom: 0.7 });
    if (/volcano|inferno/.test(th)) set({ lift: [0.06, 0.0, 0.0], gain: [1.1, 0.93, 0.84], bloom: 0.9, th: 0.62 });
    if (/void|necro/.test(th)) set({ lift: [0.03, 0.0, 0.05], gain: [0.95, 0.9, 1.05], sat: 0.9 });
    if (st.daylight > 0.5 && sub.realm !== 'katabra' && sub.realm !== 'thalassia') set({ th: 0.8, bloom: 0.5 });
    if (sub.realm === 'erdeon' || sub.realm === 'aerion') {
      if (ph === 'dawn') set({ lift: [0.04, 0.012, 0.03], gain: [1.09, 0.97, 0.88], sat: 1.18 });
      if (ph === 'dusk') set({ lift: [0.05, 0.0, 0.06], gain: [1.07, 0.9, 0.96], sat: 1.14 });
      if (ph === 'night') set({ lift: [0.0, 0.012, 0.05], gain: [0.86, 0.93, 1.1], sat: 0.85, con: 1.2, bloom: 1.0, th: 0.64 }); // lit pale fur / armour keeps its detail, emissives still bloom
    }
    G.flash = fxs.flash; G.ink = fxs.ink > 0 ? 1 : 0; G.ca = fxs.ca; G.zoom = 1 + fxs.zoom; G.zc = [(sx(st.me.x)) / VW, 1 - (sy(st.me.y) - 20) / VH]; G.time = st.time;
    return G;
  }

  // ---------------- entities ----------------
  function portalKind(p) { return p.secret ? 'secret' : p.transport ? 'transport' : p.gate ? 'gate' : 'plain'; }
  var PORTAL_COL = { secret: '#60ffb0', transport: '#ffd060', gate: '#a070ff', plain: '#60d8ff' };
  function drawZone(z, st) {
    var x = sx(z.x), y = sy(z.y), r = z.r * PX, col = EL_COL[z.el] || '#a0c0ff';
    cx.fillStyle = S.rgba(col, 0.22); cx.beginPath(); cx.ellipse(x, y - 2, r, Math.max(4, r * 0.18), 0, 0, 6.283); cx.fill();
    cx.strokeStyle = S.rgba(col, 0.7); cx.lineWidth = 2; cx.setLineDash([6, 5]); cx.lineDashOffset = -st.time * 30;
    cx.beginPath(); cx.ellipse(x, y - 2, r * 0.92, Math.max(3, r * 0.16), 0, 0, 6.283); cx.stroke(); cx.setLineDash([]); cx.lineWidth = 1;
    if (Math.random() < 0.5) spawn({ t: 'mote', x: z.x + (Math.random() - 0.5) * z.r * 2, y: z.y - 0.1, vx: 0, vy: -1.2, life: 0.9, c: col, s: 1, add: 1 });
  }
  function drawProjectile(p, st) {
    var x = sx(p.x), y = sy(p.y), mon = p.team === 'm' || p.tm === 'm', col = mon ? '#ff6a6a' : '#ffe8a0';
    for (var i = 4; i >= 1; i--) { cx.globalAlpha = 0.12 * (5 - i); cx.fillStyle = col; cx.fillRect(Math.round(x - p.vx * 0.012 * i * PX / 16) - 1, Math.round(y - p.vy * 0.012 * i * PX / 16) - 1, 3, 3); }
    cx.globalAlpha = 1; cx.fillStyle = mon ? '#ffb0b0' : '#ffffff'; cx.fillRect(x - 2, y - 2, 4, 4); cx.fillStyle = col; cx.fillRect(x - 1, y - 3, 2, 6);
    add(S.glow(col, 12), x, y);
  }
  function drawNpc(n, st) {
    var x = sx(n.x), y = sy(n.y); if (x < -60 || x > VW + 60) return;
    var d = n.def, look = npcLooks[d.id] || (npcLooks[d.id] = S.npcLook(d)), h = O.util.hash(d.id) >>> 0;
    var face = Math.abs(st.me.x - n.x) < 6 ? (st.me.x > n.x ? 1 : -1) : (h % 2 ? 1 : -1), pose = look.idle || 'idle', idx = RG.index(pose, st.time + (h % 9) * 0.11);
    var spr = S.avatarSprite(look, pose, idx, face), ox = face > 0 ? RG.FX : RG.CW - RG.FX;
    shadow(n.x, n.y, 0.55);
    drawCloth('npc' + d.id, look, pose, idx, face, x, y, ONE, st);
    cx.drawImage(spr, x - ox, y - RG.FY); rim(spr, x - ox, y - RG.FY, 1);
    if (n.mark) { var my = y - 66 - Math.round(Math.sin(st.time * 4) * 2); cx.fillStyle = st.time % 1 < 0.5 ? '#ffd040' : '#c070ff'; cx.fillRect(x - 3, my, 6, 9); cx.fillRect(x - 3, my + 11, 6, 3); }
  }
  function rim(spr, x, y, dir, w, h) { var a = cx.globalAlpha; cx.globalAlpha = a * 0.75; cx.drawImage(S.sceneRim(spr, rimC, dir), x, y, w || spr.width, h || spr.height); cx.globalAlpha = a; }
  // squash & stretch: an underdamped spring (scale -> 1) per character, kicked by events read off its animation and fall speed
  var sq = {}, ONE = { sx: 1, sy: 1 };
  function squash(id, a, anim, face, st) {
    var s = sq[id], dt = Math.min(0.033, st.dt || 0.016);
    if (!s) s = sq[id] = { sx: 1, sy: 1, vx: 0, vy: 0, anim: anim, y: a.y, fall: 0 };
    var vy = (a.y - s.y) / Math.max(dt, 0.001); s.y = a.y;
    if (anim !== s.anim) {
      var k = Math.min(1, Math.max(0.3, s.fall / 12));
      if (s.anim === 'air' && !/^dodge|^air/.test(anim)) { s.vy -= 7 * k; s.vx += 6 * k; kickCloth(id, 0, -110 * k); } // touch-down: squash by impact, cloak flares up
      if (anim === 'jump_prep') { s.vy -= 2.5; s.vx += 2.5; }
      else if (anim === 'air' && s.anim !== 'air') { s.vy += 4.5; s.vx -= 3.5; kickCloth(id, 0, 70); } // take-off stretch, cloth drags behind
      else if (/^dodge/.test(anim)) { s.vx += 5; s.vy -= 3; kickCloth(id, -face * 140, -30); }
      else if (/^(hurt|knockback|wallhit|guard_hit)/.test(anim)) { s.vx += 3; s.vy -= 3; kickCloth(id, -face * 90, -40); }
      else if (/^atk_|^sk:.*:r$/.test(anim)) kickCloth(id, face * 50, -20); // a swing whips the cloth forward
      s.anim = anim;
    }
    s.fall = vy;
    var w = 44, z = 0.42, h = dt / 6; // 7 Hz, a little overshoot; sub-stepped so the damping stays stable at any frame rate
    for (var n = 0; n < 6; n++) {
      s.vx += (-w * w * (s.sx - 1) - 2 * z * w * s.vx) * h; s.sx = Math.max(0.75, Math.min(1.3, s.sx + s.vx * h));
      s.vy += (-w * w * (s.sy - 1) - 2 * z * w * s.vy) * h; s.sy = Math.max(0.75, Math.min(1.3, s.sy + s.vy * h));
    }
    return s;
  }
  function kickCloth(id, ivx, ivy) { var C = cloth[id], k, i, r, f; for (k in C) { r = C[k]; for (i = 1; i < r.length; i++) { f = i / (r.length - 1) / 60; r[i][2] -= ivx * f; r[i][3] -= ivy * f; } } } // velocity = pos - prev
  // vines: verlet with wind and a push from bodies passing through (players, companions, monsters); every third hangs in front
  function vinesStep(st, dt) {
    if (!vines.length) return;
    var bodies = (st.avatars || []).concat([st.me]).concat(st.monsters || []), t = st.time, d2 = Math.min(0.033, dt || 0.016);
    vines.forEach(function (v) {
      var p = v.p, x0 = p[0][0] - cam.x; if (x0 < -40 || x0 > VW + 40) return;
      for (var k = 1; k < p.length; k++) { var q = p[k], wnd = (Math.sin(t * 1.3 + v.ph + k * 0.4) * 9 + 4) * d2 * d2 * 60, nx = q[0] + (q[0] - q[2]) * 0.94 + wnd, ny = q[1] + (q[1] - q[3]) * 0.94 + 300 * d2 * d2; q[2] = q[0]; q[3] = q[1]; q[0] = nx; q[1] = ny;
        bodies.forEach(function (b) { if (!b || b.dead || b.d) return; var bx = b.x * PX, by = b.y * PX, dx = q[0] - bx; if (Math.abs(dx) < 7 && q[1] < by && q[1] > by - (b.h || 1.65) * PX) q[0] += (dx >= 0 ? 1 : -1) * (7 - Math.abs(dx)) * 0.35 + (b.vx || 0) * d2 * 4; }); }
      for (var it = 0; it < 3; it++) for (k = 1; k < p.length; k++) { var A = p[k - 1], B = p[k], ex = B[0] - A[0], ey = B[1] - A[1], dl = Math.sqrt(ex * ex + ey * ey) || 1, df = (dl - 4) / dl; if (k === 1) { B[0] -= ex * df; B[1] -= ey * df; } else { A[0] += ex * df * 0.5; A[1] += ey * df * 0.5; B[0] -= ex * df * 0.5; B[1] -= ey * df * 0.5; } }
    });
  }
  function drawVines(front) {
    vines.forEach(function (v) {
      if (v.front !== front) return; var p = v.p; if (p[0][0] - cam.x < -40 || p[0][0] - cam.x > VW + 40) return;
      cx.strokeStyle = v.c[0]; cx.lineWidth = 1; cx.beginPath(); cx.moveTo(Math.round(p[0][0] - cam.x) + 0.5, Math.round(p[0][1] - cam.y));
      for (var k = 1; k < p.length; k++) cx.lineTo(Math.round(p[k][0] - cam.x) + 0.5, Math.round(p[k][1] - cam.y));
      cx.stroke();
      cx.fillStyle = v.c[1]; for (k = 1; k < p.length; k += 2) cx.fillRect(Math.round(p[k][0] - cam.x) + (k % 4 === 1 ? 0 : -2), Math.round(p[k][1] - cam.y), 2, 1); // leaves
    });
  }
  // monsters: frame cycles that speed up while moving, a held wind-up and the strike, hit flash + squash, red telegraph pulse
  function drawMonster(m, st) {
    if (m.dead || m.d) return;
    var f = mfx[m.id] || (mfx[m.id] = { px: m.x, mv: 0, ph: (O.util.hash(m.id) >>> 0) % 100 / 25, ph0: (O.util.hash(m.id) >>> 0) % 7 });
    var x = sx(m.x), y = sy(m.y); if (x < -180 || x > VW + 180) { f.px = m.x; return; }
    var cls = m.cls || O.monsters.classify(m.name || m.n);
    var moving = Math.abs(m.x - f.px) > 0.003; f.px = m.x;
    f.mv = moving ? Math.min(1, f.mv + 0.2) : Math.max(0, f.mv - 0.08);
    f.ph += st.dt * (m.boss || m.b ? 4 : 6) * (1 + f.mv * 0.8);
    var low = /beast|bug|fish|serpent|slime|bird/.test(cls.body), face = m.facing || m.f || -1, wind = m.windup ? m.windup.kind : m.wu;
    var hurtT = f.sq ? st.time - f.sq : 9, NF = O.creature.NF;
    if (wind) f.at = (f.at || 0) + st.dt * 12; else if (f.at) { f.st = st.time; f.at = 0; } // telegraph over: the blow lands now
    var strT = f.st ? st.time - f.st : 9, anim = wind || strT < 0.33 ? 'atk' : hurtT < 0.3 ? 'hurt' : f.mv > 0.3 ? 'walk' : 'idle';
    // attack frames 0-3 gather and hold at the coil until the telegraph ends, 4+ strike (overshoot) and settle
    var fi = anim === 'atk' ? (wind ? Math.min(3, Math.floor(f.at)) : Math.min(NF.atk - 1, 4 + Math.floor(strT / 0.066))) : anim === 'hurt' ? Math.min(NF.hurt - 1, Math.floor(hurtT / 0.075)) : Math.floor(f.ph * (anim === 'walk' ? 3 : 2));
    var spr = O.creature.sprite(cls, m.h * PX * (low ? 0.72 : 1), anim, fi, m.grade || m.g, m.night || m.ng);
    var k = f.sq ? Math.max(0, 1 - (st.time - f.sq) / 0.16) : 0, scx = 1 + 0.2 * k, scy = 1 - 0.18 * k;
    var fl = cls.flying ? Math.round(Math.sin(st.time * 2.2 + f.ph0) * 3) : 0; // animated frames: only the float and hit squash here
    shadow(m.x, m.y, Math.max(0.45, m.w * 0.6));
    var w = Math.round(spr.width * scx), h = Math.round(spr.height * scy);
    var jolt = O.pfx ? O.pfx.monster(m, f, wind) : 0; // pixelfx: recoil from a hit
    cx.save(); cx.translate(x + jolt + (wind && f.at > 4 ? Math.floor(st.time * 30) % 2 : 0), y + 3 - fl); if (face < 0) cx.scale(-1, 1);
    if (f.flash > st.time) cx.drawImage(S.silhouette(spr, '#ffffff'), -Math.round(w / 2), -h, w, h);
    else { cx.drawImage(spr, -Math.round(w / 2), -h, w, h); cx.globalAlpha = 0.75; cx.drawImage(S.sceneRim(spr, rimC, face < 0 ? -1 : 1), -Math.round(w / 2), -h, w, h); cx.globalAlpha = 1; }
    if (wind) { cx.globalAlpha = 0.3 + 0.3 * Math.sin(st.time * 24); cx.drawImage(S.silhouette(spr, '#ff3030'), -Math.round(w / 2), -h, w, h); cx.globalAlpha = 1; }
    cx.restore();
    f.spr = spr; f.x = m.x; f.y = m.y; f.face = face; f.cls = cls;
    if (O.pfx) O.pfx.suffer(cx, m, f, x + jolt, y + 3 - fl, w, h); // pixelfx: statuses and marks on the body
    var top = y - m.h * PX;
    var prim = m.primer ? Object.keys(m.primer) : (m.pr || []);
    if (prim.length) {
      var pc = PRIMER_COL[prim[0]] || '#fff';
      if (!(O.pfx && O.pfx.on())) { cx.strokeStyle = S.rgba(pc, 0.85); cx.lineWidth = 2; cx.strokeRect(x - m.w * PX / 2 - 3, top - 3, m.w * PX + 6, m.h * PX + 6); cx.lineWidth = 1; }
      var pt = st.primers && st.primers[m.id], left = pt ? 1 - (st.time - pt.t0) / pt.win : 0;
      if (left > 0) { cx.strokeStyle = PRIMER_COL[pt.k] || '#fff'; cx.lineWidth = 2; cx.beginPath(); cx.arc(x, top - 18, 5, -1.571, -1.571 + left * 6.283); cx.stroke(); cx.lineWidth = 1; }
      var rh = st.rhythm;
      if (rh && st.time < rh.until) { var ph = ((st.time - rh.t0) % rh.period) / rh.period; cx.strokeStyle = ph > 0.85 || ph < 0.15 ? '#ffffff' : 'rgba(255,230,140,0.6)'; cx.lineWidth = 2; cx.beginPath(); cx.arc(x, y - m.h * PX / 2, m.w * PX / 2 + 6 + (1 - ph) * 24, 0, 6.283); cx.stroke(); cx.lineWidth = 1; }
    }
    if (wind === 'aoe' || wind === 'wipe') { var r = (m.windup && m.windup.r) || (wind === 'wipe' ? 40 : 6); if (!(O.pfx && O.pfx.warn(cx, f, x, y, r * PX, wind === 'wipe'))) { cx.fillStyle = 'rgba(255,40,40,' + (0.14 + 0.1 * Math.sin(st.time * 20)) + ')'; cx.fillRect(x - r * PX, y - 8, r * 2 * PX, 8); } }
    var hp = m.hp, mh = m.maxHp || m.mh;
    if (hp < mh || m.boss || m.b) {
      var bw = Math.max(26, Math.min(96, m.w * 28)), by = top - 9;
      cx.fillStyle = '#140810'; cx.fillRect(x - bw / 2 - 1, by - 1, bw + 2, 6); cx.fillStyle = '#401018'; cx.fillRect(x - bw / 2, by, bw, 4);
      var fw = Math.round(bw * Math.max(0, hp / mh)); cx.fillStyle = (m.grade || m.g) >= 3 ? '#ff4060' : '#e83a3a'; cx.fillRect(x - bw / 2, by, fw, 4); cx.fillStyle = 'rgba(255,255,255,0.35)'; cx.fillRect(x - bw / 2, by, fw, 1);
    }
  }
  function drawAvatar(a, st, me) {
    if (!a) return;
    var x = sx(a.x), y = sy(a.y); if (!me && (x < -60 || x > VW + 60)) return;
    var fam = a.job ? (O.prog.jobById[a.job] || {}).family : null;
    var look = S.lookFor(a.look || {}, fam, a.fashion || a.fa, a.weaponId || a.w, a.off, a.job, a.wg);
    var anim = a.anim || (a.dead || a.d ? 'dead' : 'idle');
    var idx = RG.index(anim, a.animT != null ? a.animT : st.time + (a.seed || 0), a.animDur);
    var face = a.facing || a.f || 1, ox = face > 0 ? RG.FX : RG.CW - RG.FX;
    var spr = S.avatarSprite(look, anim, idx, face);
    shadow(a.x, a.y, 0.6);
    if (O.pfx) O.pfx.trail(cx, a, me, spr, ox, anim); // pixelfx: after-images of a dodge or dash
    if (me) {
      if (a.dashing && !(O.pfx && O.pfx.on()) && (!meTrail.length || st.time - meTrail[meTrail.length - 1].t > 0.025)) meTrail.push({ spr: spr, x: a.x, y: a.y, t: st.time, ox: ox });
      meTrail = meTrail.filter(function (t) { return st.time - t.t < 0.24; });
      meTrail.forEach(function (t) { var al = 1 - (st.time - t.t) / 0.24; cx.globalAlpha = 0.45 * al; cx.drawImage(S.silhouette(t.spr, '#9fd8ff'), sx(t.x) - t.ox, sy(t.y) - RG.FY); });
      cx.globalAlpha = 1;
    }
    var cid = (me ? 'me' : 'av') + (a.id || a.name), q = squash(cid, a, anim, face, st), dw = Math.round(spr.width * q.sx), dh = Math.round(spr.height * q.sy);
    var dx = Math.round(x - ox * q.sx), dy = Math.round(y - RG.FY * q.sy); // scaled about the feet
    drawCloth(cid, look, anim, idx, face, x, y, q, st);
    cx.globalAlpha = me && a.flash ? 0.55 + 0.45 * Math.sin(st.time * 40) : 1;
    cx.drawImage(spr, dx, dy, dw, dh); rim(spr, dx, dy, 1, dw, dh);
    if (anim === 'frozen') { cx.globalAlpha = 0.45; cx.drawImage(S.silhouette(spr, '#bff8ff'), dx, dy, dw, dh); } // encased in frost
    cx.globalAlpha = 1;
    if (O.pfx && O.pfx.avatar(cx, a, me, spr, ox, x, y, face, anim)) return spr; // pixelfx: swings, steps, guard, shield, statuses
    if (me && a.guarding) { cx.strokeStyle = 'rgba(160,210,255,0.6)'; cx.lineWidth = 2; cx.beginPath(); cx.arc(x + face * 10, y - 22, 17, face > 0 ? -1 : 2.1, face > 0 ? 1 : 4.2); cx.stroke(); cx.lineWidth = 1; }
    if (a.shield > 0) { cx.strokeStyle = 'rgba(120,220,255,' + (0.5 + 0.2 * Math.sin(st.time * 6)) + ')'; cx.lineWidth = 2; cx.beginPath(); cx.ellipse(x, y - 22, 18, 26, 0, 0, 6.283); cx.stroke(); cx.lineWidth = 1; }
    return spr;
  }
  // capes, scarves and long hair: verlet ropes anchored to the rig joints of the frame being shown, painted pixel by pixel into
  // one scratch buffer per character (outline first, then folds that run down the cloth) so they match the sprites
  var CB = null, clothM = {};
  function abgr(c) { var p = S.rgb(S.near(c)); return (0xff000000 | p[2] << 16 | p[1] << 8 | p[0]) >>> 0; }
  function clothRamp(c) { if (clothM[c]) return clothM[c]; var M = RG.ramp(c), d = S.rgb(M.dk); return (clothM[c] = [M.li, M.b, M.sd, M.dk].map(abgr).concat(abgr('#' + (0x1000000 + (Math.round(d[0] * 0.28 + 10) << 16 | Math.round(d[1] * 0.24 + 6) << 8 | Math.round(d[2] * 0.3 + 22))).toString(16).slice(1)))); }
  function ribbon(r, sp, ox, oy) {
    var n = r.length, M = clothRamp(sp.col), H = sp.hem && clothRamp(sp.hem), N = [], P = CB.p, i, k, pass, u;
    function put(x, y, c) { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < 128 && y < 128) P[y * 128 + x] = c; }
    for (i = 0; i < n; i++) { var p0 = r[Math.max(0, i - 1)], p1 = r[Math.min(n - 1, i + 1)], dx = p1[0] - p0[0], dy = p1[1] - p0[1], l = Math.sqrt(dx * dx + dy * dy) || 1; N.push([-dy / l, dx / l]); }
    for (pass = 0; pass < 2; pass++) for (i = 0; i < n - 1; i++) {
      var A = r[i], B = r[i + 1], L = Math.max(2, Math.ceil(sp.seg * 2.4)) + (!pass && i === n - 2 ? 3 : 0), base = Math.max(2, Math.ceil(sp.seg * 2.4));
      for (k = 0; k < L; k++) {
        var t = k / base, f = Math.min(1, (i + t) / (n - 1)), x = A[0] + (B[0] - A[0]) * t - ox, y = A[1] + (B[1] - A[1]) * t - oy, nx = N[i][0] + (N[i + 1][0] - N[i][0]) * t, ny = N[i][1] + (N[i + 1][1] - N[i][1]) * t, h = (sp.w0 + (sp.w1 - sp.w0) * f) / 2;
        if (!pass) { for (u = -h - 1; u <= h + 1.01; u += 0.7) put(x + nx * u, y + ny * u, M[4]); continue; }
        for (u = -h; u <= h; u += 0.7) {
          var s2 = Math.sin(u * 1.25 + f * 2.6 + sp.ph) - (ny * u < -h * 0.4 ? -0.35 : ny * u > h * 0.4 ? 0.35 : 0);
          put(x + nx * u, y + ny * u, (H && f > 1 - 2 / (n * sp.seg) ? H : M)[s2 > 0.5 ? 0 : s2 > -0.3 ? 1 : s2 > -0.8 ? 2 : 3]);
        }
      }
    }
  }
  function drawCloth(id, look, anim, idx, face, fx, fy, q, st) {
    if (!(look.cape || look.long || look.scarf || look.weapon) || anim === 'dodge' || anim === 'dead') { delete cloth[id]; return; }
    var j = RG.joints(look, anim, idx); if (!j) return;
    var oa = face > 0 ? RG.FX : RG.CW - RG.FX, ch = RG.build(look).ch, C = cloth[id] || (cloth[id] = {}), specs = [];
    function wpt(p) { return [fx + ((face > 0 ? p[0] : RG.CW - p[0]) - oa) * q.sx + cam.x, fy + (p[1] - RG.FY) * q.sy + cam.y]; } // follows the squash
    // dmp: velocity kept per step (inertia), grav: weight, wnd: wind response, it: constraint passes (stiffness)
    if (look.cape) specs.push({ k: 'cape', a: wpt([j.sho[0] - ch * 0.62, j.sho[1] - 0.5]), n: 7, seg: 4.4, w0: ch * 1.1, w1: ch * 2.3, col: look.cape, hem: look.trim, dmp: 0.92, grav: 620, wnd: 0.9, it: 5 });
    if (look.scarf) specs.push({ k: 'scarf', a: wpt([j.neck[0] - 2.4, j.neck[1] + 1]), n: 7, seg: 3.6, w0: 3, w1: 3.6, col: look.scarf, dmp: 0.95, grav: 260, wnd: 0.75, it: 3 });
    if (look.long && !look.hood && !look.helm) specs.push({ k: 'hair', a: wpt([j.head[0] - 3.6, j.head[1]]), n: 5, seg: 3.4, w0: 5.4, w1: 2.4, col: look.hair, dmp: 0.88, grav: 460, wnd: 0.8, it: 4 });
    if (look.weapon && /sword|spear|staff|dagger|axe/.test(look.weapon)) specs.push({ k: 'tassel', a: wpt([j.haF[0], j.haF[1] + 1]), n: 3, seg: 2.4, w0: 1.4, w1: 1, col: look.trim || '#c4323a', dmp: 0.96, grav: 300, wnd: 1.4, it: 2 }); // pommel tassel
    var dt = Math.min(0.033, st.dt || 0.016), wind = Math.sin(st.time * 1.7 + fx * 0.01) * 2.4 + (mapRef.sub.realm === 'aerion' ? 5 : 0); // a breeze; streaming out behind a runner comes from the ropes' own inertia
    if (!CB) { var cv = S.canvas(128, 128), g = cv.getContext('2d'), d8 = g.createImageData(128, 128); CB = { c: cv, x: g, d: d8, p: new Uint32Array(d8.data.buffer) }; }
    CB.p.fill(0);
    var ox = Math.round(fx + cam.x) - 64, oy = Math.round(fy + cam.y) - 92;
    specs.forEach(function (sp) {
      var r = C[sp.k], i, k, it, m;
      if (!r || r.length !== sp.n || Math.abs(r[0][0] - sp.a[0]) + Math.abs(r[0][1] - sp.a[1]) > 90) { r = C[sp.k] = []; for (i = 0; i < sp.n; i++) r.push([sp.a[0] - face * i, sp.a[1] + i * sp.seg, sp.a[0] - face * i, sp.a[1] + i * sp.seg]); } // new, or carried off by a jump between places
      r[0][0] = r[0][2] = sp.a[0]; r[0][1] = r[0][3] = sp.a[1];
      for (k = 1; k < sp.n; k++) { var p = r[k], nx = p[0] + (p[0] - p[2]) * sp.dmp + (wind - face * 3.2) * sp.wnd * dt * dt * 60, ny = p[1] + (p[1] - p[3]) * sp.dmp + sp.grav * dt * dt; p[2] = p[0]; p[3] = p[1]; p[0] = nx; p[1] = Math.min(ny, fy + cam.y - 1); } // never below the feet
      for (it = 0; it < sp.it; it++) for (m = 1; m < sp.n; m++) { var A = r[m - 1], B = r[m], dx = B[0] - A[0], dy = B[1] - A[1], d = Math.sqrt(dx * dx + dy * dy) || 1, df = (d - sp.seg) / d; if (m === 1) { B[0] -= dx * df; B[1] -= dy * df; } else { A[0] += dx * df * 0.5; A[1] += dy * df * 0.5; B[0] -= dx * df * 0.5; B[1] -= dy * df * 0.5; } }
      sp.ph = sp.k === 'cape' ? st.time * 1.3 : 0; ribbon(r, sp, ox, oy);
    });
    CB.x.putImageData(CB.d, 0, 0); cx.drawImage(CB.c, ox - Math.round(cam.x), oy - Math.round(cam.y));
  }
  function shadow(wx, wy, w) {
    var gy = mapRef.surfBelow(wx, wy - 0.05), h = Math.max(0, gy - wy), k = Math.max(0.25, 1 - h / 5);
    cx.fillStyle = 'rgba(10,6,20,' + (0.36 * k).toFixed(3) + ')';
    cx.beginPath(); cx.ellipse(sx(wx), sy(gy) - 1, w * PX * 0.75 * k, 3.4 * k, 0, 0, 6.283); cx.fill();
  }
  function drawForeground(st) {
    var theme = mapRef.sub.theme, P = S.THEME[theme] || S.THEME.plains, col = S.shade(P.fill, -0.62);
    var sea = /coral|seacity|seaforest|seamount|deep|abyss/.test(theme), sky = /sky|cloud|city|wind|storm/.test(theme), cave = /cave|crystal|dwarf|necro|inferno|void/.test(theme);
    fgProps.forEach(function (f) {
      var X = Math.round(f.x * PX - cam.x * 1.15); if (X < -50 || X > VW + 50) return;
      var wx = (X + cam.x) / PX, gy = mapRef.surfAt(Math.max(0, Math.min(mapRef.w - 1, wx))), Y = Math.round(gy * PX - cam.y) + 10, s = f.s * U;
      cx.fillStyle = col; cx.globalAlpha = 0.92;
      if (sky) { cx.fillStyle = '#ffffff'; cx.globalAlpha = 0.5; cx.beginPath(); cx.ellipse(X, Y, 16 * s, 6 * s, 0, 0, 6.283); cx.fill(); }
      else if (sea) for (var k = 0; k < 18 * s; k++) cx.fillRect(Math.round(X + Math.sin(k * 0.35 + st.time * 1.5 + f.x) * 3), Y - k, 4, 1);
      else if (cave || f.k === 2) { cx.beginPath(); cx.moveTo(X - 7 * s, Y); cx.lineTo(X - 2 * s, Y - 11 * s); cx.lineTo(X + 3 * s, Y - 6 * s); cx.lineTo(X + 8 * s, Y); cx.fill(); }
      else for (var b = 0; b < 8; b++) { var h = (6 + (b * 37 % 9)) * s, lean = Math.sin(st.time * 1.6 + f.x + b) * 2; cx.beginPath(); cx.moveTo(X - 12 + b * 3, Y); cx.lineTo(X - 11 + b * 3 + lean, Y - h); cx.lineTo(X - 9 + b * 3, Y); cx.fill(); }
    });
    cx.globalAlpha = 1;
    if (/swamp|necro|abyss|deep/.test(theme) || (st.clock && st.clock.phase !== 'day' && /forest|plains|mountain/.test(theme))) fogBand(st, sy(mapRef.base) - 18, 0.1, 1.1); // ground mist in front
  }

  // ---------------- particles ----------------
  function spawn(p) { p.max = p.life; if (p.a == null) p.a = api.fxAlpha; particles.push(p); if (particles.length > 700) particles.shift(); }
  function updateParticles(st, dt, additive) {
    if (!additive) particles = particles.filter(function (p) { p.life -= dt; return p.life > 0; });
    particles.forEach(function (p) {
      if (!!p.add !== additive) return;
      if (!additive || p.t === 'mote' || p.t === 'ember' || p.t === 'spark' || p.t === 'flash' || p.t === 'ring') {
        if (!p.moved || p.moved !== st.time) { p.moved = st.time; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.g || 0) * dt; if (p.drag) { p.vx *= Math.exp(-p.drag * dt); p.vy *= Math.exp(-p.drag * dt); }
          if (p.t === 'debris') { var gy = mapRef.surfBelow(p.x, p.y - 0.02); if (p.y > gy) { p.y = gy; p.vy = -p.vy * 0.35; p.vx *= 0.6; } } }
      }
      var k = p.life / p.max, x = sx(p.x), y = sy(p.y);
      if (additive) cx.globalCompositeOperation = 'lighter';
      cx.globalAlpha = Math.min(1, k * 2) * (p.a == null ? 1 : p.a);
      switch (p.t) {
        case 'spark': { cx.strokeStyle = p.c; cx.lineWidth = p.s || 1; cx.beginPath(); cx.moveTo(x, y); cx.lineTo(x - p.vx * 0.04 * PX, y - p.vy * 0.04 * PX); cx.stroke(); cx.lineWidth = 1; break; }
        case 'smoke': { var r = (p.r + (1 - k) * (p.grow || 6)); cx.globalAlpha = k * 0.45 * (p.a == null ? 1 : p.a); cx.fillStyle = 'rgb(' + p.c + ')'; cx.beginPath(); cx.arc(x, y, r, 0, 6.283); cx.fill(); break; }
        case 'ring': { var rr = p.r0 + (p.r1 - p.r0) * (1 - k); cx.strokeStyle = p.c; cx.lineWidth = Math.max(1, 4 * k); cx.beginPath(); cx.ellipse(x, y, rr, rr * (p.flat || 1), 0, 0, 6.283); cx.stroke(); cx.lineWidth = 1; break; }
        case 'flash': { var fr = (p.r || 16) * (0.5 + k * 0.7); cx.fillStyle = p.c; for (var i = 0; i < 4; i++) { var ang = i * Math.PI / 2 + p.rot; cx.beginPath(); cx.moveTo(x + Math.cos(ang) * fr, y + Math.sin(ang) * fr); cx.lineTo(x + Math.cos(ang + 1.4) * fr * 0.18, y + Math.sin(ang + 1.4) * fr * 0.18); cx.lineTo(x + Math.cos(ang - 1.4) * fr * 0.18, y + Math.sin(ang - 1.4) * fr * 0.18); cx.fill(); } cx.fillStyle = '#ffffff'; cx.beginPath(); cx.arc(x, y, fr * 0.22, 0, 6.283); cx.fill(); break; }
        case 'debris': cx.fillStyle = p.c; cx.fillRect(x - 1, y - 1, p.s || 3, p.s || 2); break;
        default: { var s = Math.round((p.s || 2) * U); cx.fillStyle = p.c; cx.fillRect(x, y, s, s); }
      }
      cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over';
    });
  }
  // particle API (world coordinates in metres)
  function burst(x, y, color, n, spd, g) { if (O.pfx && O.pfx.burst(x, y, color, n, spd)) return; for (var i = 0; i < (n || 8); i++) { var a = Math.random() * 6.28, v = (spd || 4) * (0.4 + Math.random()); spawn({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2, g: g == null ? 12 : g, life: 0.4 + Math.random() * 0.4, c: color, s: Math.random() < 0.3 ? 3 : 2 }); } }
  function slash(x, y, dir, r, color) { for (var i = 0; i < 12; i++) spawn({ t: 'spark', x: x + dir * (0.4 + Math.random() * r), y: y - 0.5 - Math.random() * 1.5, vx: dir * (6 + Math.random() * 6), vy: -2 + Math.random() * 4, drag: 4, life: 0.18 + Math.random() * 0.14, c: color || '#ffffff', s: 2, add: 1 }); }
  function ring(x, y, r, color) { if (O.pfx && O.pfx.ring(x, y, r, color)) return; spawn({ t: 'ring', x: x, y: y - 0.2, vx: 0, vy: 0, life: 0.42, r0: 4, r1: r * PX, flat: 0.32, c: color || '#ffd080', add: 1 }); for (var i = 0; i < 14; i++) { var a = i / 14 * 6.28; spawn({ t: 'spark', x: x, y: y - 0.3, vx: Math.cos(a) * r * 3, vy: Math.sin(a) * r * 0.9, drag: 3, life: 0.35, c: color || '#ffd080', s: 1, add: 1 }); } }
  // hit impact: star flash, velocity sparks, small shock ring
  function impact(x, y, col, power) {
    power = power || 1;
    spawn({ t: 'flash', x: x, y: y, vx: 0, vy: 0, life: 0.1 + 0.04 * power, r: 14 + 8 * power, rot: Math.random(), c: col || '#fff4d0', add: 1 });
    for (var i = 0; i < 6 + 4 * power; i++) { var a = Math.random() * 6.28, v = 6 + Math.random() * 8 * power; spawn({ t: 'spark', x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2, g: 14, drag: 2, life: 0.2 + Math.random() * 0.2, c: Math.random() < 0.5 ? '#ffffff' : (col || '#ffe090'), s: power > 1 ? 2 : 1, add: 1 }); }
    if (power > 1) spawn({ t: 'ring', x: x, y: y, vx: 0, vy: 0, life: 0.3, r0: 6, r1: 34, flat: 1, c: col || '#fff0c0', add: 1 });
  }
  function text(x, y, str, color, size, life) { texts.push({ x: x, y: y, s: str, c: color || '#fff', z: size || 11, life: life || 0.9, vy: -2.4, vx: (Math.random() - 0.5) * 0.8, t0: life || 0.9 }); }
  // juice API
  function hit(id, crit) { var f = mfx[id]; if (f) { f.flash = rt + 0.09; f.sq = rt; if (O.pfx && O.pfx.hit(f, crit)) return; impact(f.x + (Math.random() - 0.5) * 0.3, f.y - (f.spr ? f.spr.height / PX * 0.55 : 0.8), crit ? '#ffd040' : null, crit ? 2 : 1); } }
  function kill(id) {
    var f = mfx[id]; if (!f || !f.spr) return;
    if (O.pfx && O.pfx.kill(f)) { delete mfx[id]; return; }
    ghosts.push({ spr: f.spr, x: f.x, y: f.y, face: f.face, t0: rt });
    var pal = f.cls && f.cls.palette || ['#ffe0a0', '#ffffff', '#a08060'];
    for (var i = 0; i < 14; i++) spawn({ t: 'debris', x: f.x, y: f.y - 0.6, vx: (Math.random() - 0.5) * 9, vy: -3 - Math.random() * 6, g: 22, life: 0.7 + Math.random() * 0.5, c: pal[i % 3], s: 2 + (i % 2) });
    for (var k = 0; k < 6; k++) spawn({ t: 'smoke', x: f.x + (Math.random() - 0.5) * 0.8, y: f.y - 0.4 - Math.random() * 0.6, vx: (Math.random() - 0.5) * 1.2, vy: -0.8, life: 0.7, c: '200,190,200', r: 4, grow: 10 });
    impact(f.x, f.y - 0.6, pal[1], 2);
    delete mfx[id];
  }
  function shake(mag, dur) { if (!shk.on) return; shk.tr = Math.min(1, (shk.tr || 0) + mag * 0.12 + dur * 0.4); }
  // comic impact frame: ~70 ms of stark two-tone (WebGL only). Off with the shake setting and at most ~2 a second, for photosensitive players
  function ink() { var n = Date.now(); if (!shk.on || n - inkAt < 450) return; inkAt = n; fxs.ink = 0.07; }
  function punch(zoom, ca, flash) { if (!shk.on) return; fxs.zoom = Math.max(fxs.zoom, zoom || 0); fxs.ca = Math.max(fxs.ca, ca || 0); fxs.flash = Math.max(fxs.flash, flash || 0); }
  function dust(x, y, n, col) {
    var c0 = col || S.shade((S.THEME[mapRef ? mapRef.sub.theme : 'plains'] || S.THEME.plains).top, 0.35);
    if (O.pfx && O.pfx.dust(x, y, n || 5, c0)) return;
    for (var i = 0; i < (n || 5); i++) spawn({ x: x + (Math.random() - 0.5) * 0.7, y: y - 0.05, vx: (Math.random() - 0.5) * 3, vy: -Math.random() * 2.2, g: 4, life: 0.25 + Math.random() * 0.3, c: c0, s: Math.random() < 0.4 ? 2 : 1 });
    for (var k = 0; k < Math.ceil((n || 5) / 3); k++) spawn({ t: 'smoke', x: x + (Math.random() - 0.5) * 0.6, y: y - 0.1, vx: (Math.random() - 0.5) * 1.5, vy: -0.4, life: 0.45, c: '220,214,200', r: 2, grow: 6 });
  }

  // ---------------- text overlay ----------------
  // pixel text with a dark outline, kept as a picture: n device px to a font pixel (Galmuri 11 is drawn on a 12 px grid, so other sizes would blur)
  var tags = {}, tagN = 0, placed = [];
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', function () { tags = {}; }); // drawn before the font came
  function tag(s, c, n, bold) {
    var k = s + c + n + (bold || ''), t = tags[k], g, f = (bold ? 'bold ' : '') + 12 * n + 'px "Galmuri11","Noto Sans KR",sans-serif'; if (t) return t;
    if (++tagN > 300) { tags = {}; tagN = 1; }
    t = tags[k] = document.createElement('canvas'); g = t.getContext('2d'); g.font = f; t.width = Math.ceil(g.measureText(s).width) + 2 * n; t.height = 16 * n;
    g.font = f; g.textBaseline = 'alphabetic'; g.fillStyle = '#07090e';
    [[0, 1], [2, 1], [1, 0], [1, 2], [2, 2]].forEach(function (d) { g.fillText(s, d[0] * n, (11 + d[1]) * n); });
    g.fillStyle = c; g.fillText(s, n, 12 * n); return t;
  }
  function label(s, x, y, c) { // names that would cover each other are stacked upwards
    var n = Math.max(1, Math.round(dpr)), t = tag(s, c, n), i, q; x = Math.round(x - t.width / 2); y = Math.round(y - t.height);
    for (i = 0; i < placed.length; i++) { q = placed[i]; if (x < q[0] + q[2] && q[0] < x + t.width && y < q[1] + t.height - 2 * n && q[1] < y + t.height - 2 * n) { y = q[1] - t.height + 2 * n; i = -1; } }
    placed.push([x, y, t.width]); tx.drawImage(t, x, y);
  }
  function drawText(st, dt) {
    tx.setTransform(1, 0, 0, 1, 0, 0); tx.clearRect(0, 0, tv.width, tv.height); tx.imageSmoothingEnabled = false; placed = [];
    var k = tv.width / VW;
    if (st.me) label(st.me.name, sx(st.me.x) * k, (sy(st.me.y) - 52) * k, '#b8e89a');
    if (st.nearLabel) label(st.nearLabel, sx(st.me.x) * k, (sy(st.me.y) - 68) * k, '#ffd36b');
    (st.npcs || []).forEach(function (n) { var x = sx(n.x), y = sy(n.y) - 52; if (x < -40 || x > VW + 40) return; label(n.def.name, x * k, y * k, '#fff0a8'); });
    (st.avatars || []).forEach(function (a) { var x = sx(a.x), y = sy(a.y) - 52; if (x < -60 || x > VW + 60) return; label((a.title || a.tl ? '«' + (a.title || a.tl) + '» ' : '') + (a.name || a.n), x * k, y * k, a.companion || a.cp ? '#9fd0ff' : '#f4f7fa'); });
    (st.monsters || []).forEach(function (m) { if (m.dead || m.d) return; var g = m.grade || m.g; if (g >= 3 || m.boss || m.b) label((m.title ? m.title + ' ' : '') + (m.name || m.n) + ' G' + g, sx(m.x) * k, (sy(m.y) - m.h * PX - 14) * k, g >= 4 ? '#ffb24a' : '#ff9a8a'); });
    mapRef.portals.forEach(function (p, i) { var x = sx(p.x); if (x < -60 || x > VW + 60 || (p.secret && !(st.secretOk || [])[i])) return; label('▲ ' + p.label, x * k, (sy(p.y) - 52) * k, p.transport ? '#ffd36b' : '#bff8ff'); });
    mapRef.stations.forEach(function (s) { var x = sx(s.x); if (x < -60 || x > VW + 60) return; label(STATION_NAME[s.type] || s.type, x * k, (sy(s.y) - (s.type === 'campfire' ? 30 : 58)) * k, '#d6dee7'); });
    texts = texts.filter(function (t) { t.life -= dt; return t.life > 0; });
    texts.forEach(function (t) {
      t.y += t.vy * dt; t.x += t.vx * dt; t.vy *= Math.exp(-dt * 3);
      var age = t.t0 - t.life, pop = age < 0.05 ? 2 : age < 0.1 ? 1.5 : 1, i = tag(t.s, t.c, Math.max(1, Math.round(t.z * k / 8)), 1), w = i.width * pop, h = i.height * pop;
      tx.globalAlpha = Math.min(1, t.life / t.t0 * 2); tx.drawImage(i, Math.round(sx(t.x) * k - w / 2), Math.round(sy(t.y) * k - h), w, h);
    });
    tx.globalAlpha = 1;
    drawCutin(st, k); drawSkillcut(st, k);
  }
  // boss cut-in: a slanted comic panel slams in (ink, halftone, focus lines), the boss large in its wind-up with a white
  // outline and a caption box with its title and name; ~1.7 s on the text layer so it stays crisp
  var cut = null;
  function cutin(m) { cut = { m: m, t0: -1, still: !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) }; ink(); }
  function cutBand(k, y0, h, sl, acc, bx, by) { // the panel art, drawn once per cut-in at the text layer's scale
    var c = document.createElement('canvas'), g = c.getContext('2d'), i, x, y;
    c.width = Math.ceil(VW * k); c.height = Math.ceil((h + sl + 8) * k); g.scale(k, k); g.translate(0, 4 - y0);
    function band() { g.beginPath(); g.moveTo(0, y0 + sl); g.lineTo(VW, y0); g.lineTo(VW, y0 + h); g.lineTo(0, y0 + h + sl); g.closePath(); }
    band(); g.fillStyle = '#0c0a10'; g.fill(); g.save(); g.clip();
    g.fillStyle = acc; // halftone dots that grow toward the boss
    for (y = y0 - 4, i = 0; y < y0 + h + sl + 4; y += 7, i++) for (x = (i % 2) * 3.5; x < VW + 4; x += 7) { var r = 2.7 * x * x / (VW * VW); if (r > 0.4) { g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill(); } }
    g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 1.2; // focus lines on the boss
    for (i = 0; i < 48; i++) { var a = i * 2.39996, ra = 70 + i * 37 % 60, rb = ra + 160 + i * 53 % 140; g.beginPath(); g.moveTo(bx + Math.cos(a) * ra, by + Math.sin(a) * ra * 0.55); g.lineTo(bx + Math.cos(a) * rb, by + Math.sin(a) * rb * 0.55); g.stroke(); }
    g.restore(); band(); g.lineWidth = 3; g.strokeStyle = '#f4efe6'; g.stroke();
    return c;
  }
  function drawCutin(st, k) {
    if (!cut) return;
    if (cut.t0 < 0) cut.t0 = st.time;
    var T = st.time - cut.t0, m = cut.m; if (T > 1.7) { cut = null; return; }
    var io = T < 0.14 ? 1 - Math.pow(1 - T / 0.14, 3) : T > 1.4 ? 1 - (T - 1.4) / 0.3 : 1, y0 = 78, h = 132, sl = 24, g = m.grade || m.g || 3, acc = g >= 4 ? '#e8283c' : '#f0a020';
    var bx = VW * 0.72, by = y0 + h * 0.5, ink0 = '#0c0a10', paper = '#f4efe6', font = function (z) { return z + 'px "DungGeunMo","Galmuri11",monospace,sans-serif'; };
    if (!cut.spr) {
      var s = O.creature.sprite(m.cls || O.monsters.classify(m.name || m.n), m.h * PX, 'atk', 3, g, m.night || m.ng), w = document.createElement('canvas'), wx = w.getContext('2d');
      w.width = s.width; w.height = s.height; wx.drawImage(s, 0, 0); wx.globalCompositeOperation = 'source-in'; wx.fillStyle = '#fff'; wx.fillRect(0, 0, w.width, w.height);
      cut.spr = s; cut.sil = w; cut.band = cutBand(k, y0, h, sl, acc, bx, by);
    }
    tx.save(); tx.setTransform(k, 0, 0, k, 0, 0); tx.imageSmoothingEnabled = false; tx.globalAlpha = Math.min(1, io * 1.5);
    if (cut.still) io = 1; // reduced motion: fade only, no slides
    tx.drawImage(cut.band, (io - 1) * VW, y0 - 4, VW, h + sl + 8);
    var sc = Math.max(1, Math.round(170 / cut.spr.height)), dw = cut.spr.width * sc, dh = cut.spr.height * sc; // the boss slides in from the right, its feet breaking the panel edge
    tx.save(); tx.translate(bx + dw / 2 + (1 - io) * 200, y0 + h + sl * 0.5 - dh); tx.scale(-1, 1); // faces the caption
    [[-2, 0], [2, 0], [0, -2], [0, 2]].forEach(function (o) { tx.drawImage(cut.sil, o[0], o[1], dw, dh); });
    tx.drawImage(cut.spr, 0, 0, dw, dh); tx.restore();
    var ti = m.title || (O.monsters.byId[m.species || m.sp] || {}).title, title = (ti ? ti + '  ' : '') + 'G' + g, name = m.name || m.n || '', bh = 52, cx0 = 40 + (io - 1) * 260, cy0 = y0 + h * 0.36; // caption box (online snapshots carry no title, so it comes from the species table)
    tx.font = font(11); var tw = tx.measureText(title).width; tx.font = font(22); var bw = Math.max(tw, tx.measureText(name).width) + 28;
    tx.fillStyle = paper; tx.fillRect(cx0, cy0, bw, bh); tx.lineWidth = 2; tx.strokeStyle = ink0; tx.strokeRect(cx0, cy0, bw, bh);
    tx.fillStyle = acc; tx.fillRect(cx0 - 6, cy0 + 6, 6, bh - 12);
    tx.textAlign = 'left'; tx.textBaseline = 'top'; tx.fillStyle = ink0;
    tx.font = font(11); tx.fillText(title, cx0 + 14, cy0 + 7);
    tx.font = font(22); tx.fillText(name, cx0 + 14, cy0 + 22);
    tx.restore();
  }
  // the player's ultimate: a slim slanted band with the job and the skill's name slides across the top in the job's accent;
  // ~1.1 s on the text layer, at most one per 3 s, fade only with reduced motion
  var scut = null, scutAt = -9;
  function skillcut(o) {
    var n = Date.now() / 1000; if (!o || !o.name || n - scutAt < 3) return;
    scutAt = n; scut = { o: o, t0: -1, still: !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) }; ink();
  }
  function drawSkillcut(st, k) {
    if (!scut) return;
    if (scut.t0 < 0) scut.t0 = st.time;
    var T = st.time - scut.t0, o = scut.o, y0 = 112, h = 46, sl = 12, i; if (T > 1.15) { scut = null; return; } // y0: just under the HUD's bars
    var io = T < 0.12 ? 1 - Math.pow(1 - T / 0.12, 3) : T > 0.9 ? 1 - (T - 0.9) / 0.25 : 1, font = function (z) { return z + 'px "DungGeunMo","Galmuri11",monospace,sans-serif'; };
    if (!scut.band) scut.band = cutBand(k, y0, h, sl, o.acc, VW * 0.86, y0 + h * 0.5);
    tx.save(); tx.setTransform(k, 0, 0, k, 0, 0); tx.imageSmoothingEnabled = false; tx.globalAlpha = Math.min(1, io * 1.5);
    var off = scut.still ? 0 : T > 0.9 ? (1 - io) * VW * 0.4 : (io - 1) * VW; // in from the left, out to the right
    tx.drawImage(scut.band, off, y0 - 4, VW, h + sl + 8);
    tx.fillStyle = 'rgba(255,255,255,0.55)'; // speed lines racing back
    for (i = 0; i < 6; i++) tx.fillRect(VW - ((T * 900 + i * 157) % (VW + 200)) + 100 + off, y0 + 8 + i * 7 + (i % 2) * 2, 40 + (i * 23) % 50, 1);
    tx.textAlign = 'left'; tx.textBaseline = 'alphabetic'; tx.lineJoin = 'round';
    var x0 = 70 + off * 1.15;
    tx.font = font(11); tx.fillStyle = o.acc; tx.fillText(o.job || '', x0, y0 + 24);
    tx.font = font(24); tx.lineWidth = 4; tx.strokeStyle = '#0c0a10'; tx.strokeText(o.name, x0, y0 + 47); tx.fillStyle = '#ffffff'; tx.fillText(o.name, x0, y0 + 47);
    tx.restore();
  }
  var STATION_NAME = { inn: '여관', shop: '잡화점', bank: '은행', board: '공공 의뢰 게시판', altar: '전향 의식 제단', workbench: '작업대', forge: '대장간', auction: '경매장', house: '하우징', campfire: '야영 모닥불' };
  // ---------------- weather ----------------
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
    else if (c.phase === 'night' && /forest|plains|swamp/.test(sub.theme)) kind = 'firefly';
    if (c.meteor && c.meteor.active && (sub.realm === 'erdeon' || sub.realm === 'aerion') && Math.random() < 0.05) spawn({ t: 'spark', x: cam.x / PX + Math.random() * 30, y: cam.y / PX, vx: -9, vy: 11, life: 1.2, c: '#fff8c0', s: 2, add: 1 });
    if (!kind) return;
    while (weather.length < (kind === 'fog' ? 8 : kind === 'firefly' ? 24 : 110)) weather.push({ x: Math.random() * VW, y: Math.random() * VH, v: Math.random() });
    weather.forEach(function (w) {
      var z = 0.5 + w.v; // depth: near flakes are bigger and faster
      if (kind === 'snow') { w.y += (16 + w.v * 22) * dt; w.x += Math.sin(st.time + w.v * 6) * 9 * dt; cx.fillStyle = w.v > 0.75 ? '#ffffff' : 'rgba(255,255,255,0.7)'; var sz = w.v > 0.85 ? 3 : w.v > 0.5 ? 2 : 1; cx.fillRect(w.x, w.y, sz, sz); }
      else if (kind === 'rain') { w.y += 300 * z * dt; w.x -= 50 * dt; cx.fillStyle = 'rgba(180,205,255,' + (0.35 + 0.35 * w.v) + ')'; cx.fillRect(w.x, w.y, 1, 4 + 5 * w.v); if (w.y > sy(mapRef.base) - 2 && Math.random() < 0.08) spawn({ x: (w.x + cam.x) / PX, y: mapRef.base - 0.05, vx: (Math.random() - 0.5) * 2, vy: -2, g: 14, life: 0.2, c: '#c0d8ff', s: 1 }); }
      else if (kind === 'sand') { w.x -= (110 + w.v * 120) * dt; w.y += Math.sin(st.time * 2 + w.v) * 14 * dt; cx.fillStyle = 'rgba(230,200,140,' + (0.3 + 0.4 * w.v) + ')'; cx.fillRect(w.x, w.y, 3, 1); }
      else if (kind === 'fog') { w.x += 9 * dt; cx.fillStyle = 'rgba(200,220,190,0.09)'; cx.fillRect(w.x - 120, w.y - 30, 240, 60); }
      else if (kind === 'bubble') { w.y -= (14 + w.v * 20) * dt; w.x += Math.sin(st.time * 2 + w.v * 7) * 6 * dt; cx.strokeStyle = 'rgba(210,245,255,' + (0.3 + 0.4 * w.v) + ')'; cx.strokeRect(w.x, w.y, 2 + (w.v > 0.7 ? 2 : 0), 2 + (w.v > 0.7 ? 2 : 0)); }
      else if (kind === 'ember') { w.y -= (20 + w.v * 14) * dt; w.x += Math.sin(st.time * 3 + w.v * 9) * 12 * dt; cx.globalCompositeOperation = 'lighter'; cx.fillStyle = w.v > 0.5 ? '#ffb040' : '#ff6020'; cx.fillRect(w.x, w.y, w.v > 0.8 ? 2 : 1, w.v > 0.8 ? 2 : 1); cx.globalCompositeOperation = 'source-over'; }
      else if (kind === 'spark') { cx.globalCompositeOperation = 'lighter'; cx.fillStyle = 'rgba(230,160,255,' + (0.3 + 0.7 * Math.abs(Math.sin(st.time * 2 + w.v * 9))) + ')'; cx.fillRect(w.x, w.y, 1 + (w.v > 0.8 ? 1 : 0), 1 + (w.v > 0.8 ? 1 : 0)); cx.globalCompositeOperation = 'source-over'; }
      else if (kind === 'wind') { w.x += (180 + w.v * 120) * dt; cx.fillStyle = 'rgba(255,255,255,' + (0.2 + 0.25 * w.v) + ')'; cx.fillRect(w.x, w.y, 9 + 6 * w.v, 1); }
      else if (kind === 'firefly') { w.x += Math.sin(st.time * 0.8 + w.v * 9) * 10 * dt; w.y += Math.cos(st.time * 0.6 + w.v * 7) * 8 * dt; var on = Math.max(0, Math.sin(st.time * 2.2 + w.v * 13)); if (on > 0.05) { cx.globalCompositeOperation = 'lighter'; cx.globalAlpha = on; cx.drawImage(S.glow('#d8ff80', 7), Math.round(w.x) - 7, Math.round(w.y) - 7); cx.fillStyle = '#f8ffc0'; cx.fillRect(Math.round(w.x), Math.round(w.y), 2, 2); cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over'; } }
      if (w.y > VH) w.y = -2; if (w.y < -4) w.y = VH; if (w.x < -14) w.x = VW + 5; if (w.x > VW + 14) w.x = -5;
    });
  }

  function toScreen(x, y) { return { x: sx(x), y: sy(y) }; }
  function toWorld(px, py) { return { x: (px + cam.x) / PX, y: (py + cam.y) / PX }; }
  var api = { init: init, resize: resize, setMap: setMap, draw: draw, title: title, burst: burst, slash: slash, ring: ring, text: text, impact: impact, toScreen: toScreen, toWorld: toWorld,
    hit: hit, kill: kill, shake: shake, punch: punch, ink: ink, cutin: cutin, skillcut: skillcut, dust: dust, shk: shk, cam: cam, setQuality: setQuality, quality: function () { return quality; },
    PRIMER_COL: PRIMER_COL, EL_COL: EL_COL, VW: VW, VH: VH, PX: PX, fxAlpha: 1, ground: function (x, y) { return mapRef ? mapRef.surfBelow(x, y) : y; } };
  return api;
})();
