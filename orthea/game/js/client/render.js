// World renderer (720x405 internal, 24 px/m): the painted scene of the place with its sky (client/backdrop.js), the painted
// ground, buildings and props of the map on one tile layer, portals/nodes, NPCs and players on the skeletal rig with
// simulated capes/hair/scarves, monsters with hit flash / squash / telegraph, a particle system (sparks, smoke, shock
// rings, impact flashes, debris, motes), a multiply light map (light of the hour + coloured lights), an additive
// bloom-source pass, then hand-off to O.post (WebGL bloom + grading) or a plain canvas blit. Names, damage numbers and
// labels go on a separate high-resolution text canvas.
var O = globalThis.O || (globalThis.O = {});

O.render = (function () {
  var S = O.sprites, MG = O.mapgen, RG = O.rig;
  var PX = S.PX, VW = 720, VH = 405, U = PX / 16; // U scales legacy 16 px offsets
  var gameCv, cv, cx, tv, tx, glCv, dpr = 1, usePost = false, quality = 'high';
  var tileLayer = null, mapRef = null, light = null, lx = null, nodeCv = {}, emitters = [], moving = [], fogTex = null;
  var bgCv = null, bgx = null, mask = null, mk = null; // backdrop pass + world coverage mask
  var particles = [], texts = [], weather = [], npcLooks = {}, meTrail = [], mfx = {}, corpses = [], cloth = {}, puffAt = 0, rt = 0, rimC = '#ffe6b8';
  var shk = { tr: 0, on: true }, fxs = { flash: 0, ca: 0, zoom: 0, ink: 0 }, inkAt = 0, perf = { n: 0, t: 0, last: 0, from: 0, step: 0, was: 0, done: false };
  var PRIMER_COL = { '빙결': '#7fe9ff', '혹한': '#7fe9ff', '화상': '#ff9a3c', '침수': '#4aa8ff', '습기': '#4aa8ff', '감전': '#ffe95a', '부식': '#b6ff4a', '산성': '#b6ff4a',
    '출혈': '#8a2be2', '맹독': '#8a2be2', '에어본': '#d0a070', '속박': '#ff5a5a', '골절': '#ff5a5a', '기절': '#ffd0d0', '수면': '#8080ff', '공포': '#5a3d8a',
    '시야 차단': '#c0c0ff', '실명': '#c0c0ff', '저주': '#fff1a8', '역병': '#fff1a8', '암흑': '#fff1a8', '불안정 룬 각인': '#7f9cff', '약점 스캔': '#7f9cff', '공허 잠식': '#ff3cf0', '시간 정지': '#ff3cf0' };
  var EL_COL = { '화염': '#ff7a2a', '빙결': '#8fe8ff', '번개': '#fff060', '신성': '#fff4b0', '암흑': '#a060ff', '대지': '#c09060', '바람': '#d0ffff', '공허': '#ff40f0', '독': '#90ff60', '마력': '#90a0ff', '빛': '#fff8c0' };

  // ---------------- setup ----------------
  function init(canvas, text) {
    gameCv = canvas; tv = text; tx = tv.getContext('2d');
    gameCv.width = VW; gameCv.height = VH;
    cv = document.createElement('canvas'); cv.width = VW; cv.height = VH; // offscreen scene for post-processing
    glCv = document.createElement('canvas'); glCv.id = 'gl'; gameCv.parentNode.insertBefore(glCv, gameCv.nextSibling);
    light = document.createElement('canvas'); light.width = VW; light.height = VH; lx = light.getContext('2d');
    bgCv = document.createElement('canvas'); bgCv.width = VW; bgCv.height = VH; bgx = bgCv.getContext('2d'); bgx.imageSmoothingEnabled = false;
    mask = document.createElement('canvas'); mask.width = VW; mask.height = VH; mk = mask.getContext('2d');
    var own = null; try { own = localStorage.getItem(GFX); } catch (e) { /* private mode */ }
    if (own) setQuality(own); else if (!mode('high')) mode('low');
  }
  var GFX = 'orthea.gfx2'; // the player's own choice; under the older name the guard below used to leave its verdict too, and for good
  function setQuality(q) { // the player has chosen, so nothing here corrects it any more
    perf.done = true; perf.step = 0; try { localStorage.setItem(GFX, q); } catch (e) { /* not persisted */ }
    return mode(q, true);
  }
  function mode(q, forced) {
    quality = q; if (!cv) return false;
    usePost = q === 'high' && !!O.post && O.post.init(glCv, forced);
    cx = (usePost ? cv : gameCv).getContext('2d'); cx.imageSmoothingEnabled = false;
    glCv.style.display = usePost ? 'block' : 'none'; gameCv.style.display = usePost ? 'none' : 'block';
    resize();
    return usePost;
  }
  // Weak device guard. 3 s under 45 pictures a second, and the finished picture is put out at the art's own size and enlarged by the page (step 1: it looks
  // the same); if that is not enough, this visit goes on without the post-processing (step 2). Where that does not help either, the screen or a battery saver sets the pace: all back.
  function watch() {
    var n = performance.now(), gap = Math.min(100, n - perf.last), ms; perf.last = n; if (perf.done || n < perf.from) return;
    perf.t += gap; perf.n++; if (perf.t < 3000) return;
    ms = perf.t / perf.n; perf.t = perf.n = 0;
    if (perf.step === 2) { perf.done = true; if (ms > perf.was * 0.85) { perf.step = 0; mode('high'); } }
    else if (ms > 22) { if (!perf.step) perf.was = ms; if (++perf.step === 1) resize(); else mode('low'); }
  }
  function resize() {
    if (!tv) return {};
    var w = window.innerWidth, h = window.innerHeight, scale = Math.min(w / VW, h / VH);
    var cw = Math.floor(VW * scale), ch = Math.floor(VH * scale);
    [gameCv, tv, glCv].forEach(function (c) { if (!c) return; c.style.width = cw + 'px'; c.style.height = ch + 'px'; c.style.left = Math.floor((w - cw) / 2) + 'px'; c.style.top = Math.floor((h - ch) / 2) + 'px'; });
    dpr = Math.min(2, window.devicePixelRatio || 1);
    tv.width = Math.floor(cw * dpr); tv.height = Math.floor(ch * dpr);
    if (glCv) { glCv.width = perf.step ? VW : Math.min(2560, Math.floor(cw * dpr)); glCv.height = perf.step ? VH : Math.min(1440, Math.floor(ch * dpr)); }
    return { scale: scale, left: (w - cw) / 2, top: (h - ch) / 2 };
  }
  var vines = [];
  function setMap(map) {
    perf.from = performance.now() + 2000; perf.t = perf.n = 0; // what a new place costs while it comes in is not held against the device
    mapRef = map; var theme = map.sub.theme, K = O.scenery, G = K.GROUND[theme] || K.GROUND.plains, r = O.util.rng(O.util.hash(map.id + ':decor')), stage = {}, x, y, v;
    vines = [];
    var vc = /forest|swamp|jungle|grove|marsh|bog/.test(theme) ? ['#2c6440', '#5c9e56'] : /cave|ruin|dwarf|necro|deep|crystal|mine/.test(theme) ? ['#3c4a36', '#6a7a4a'] : null;
    if (vc) (map.platforms || []).forEach(function (pl) { for (var n = 1 + Math.floor(r() * 2), i = 0; i < n; i++) {
      var vx = (pl[0] + 0.3 + r() * (pl[1] - pl[0] + 0.4)) * PX, vy = (pl[2] + 0.45) * PX, len = 4 + Math.floor(r() * 6), pts = [];
      for (var k = 0; k <= len; k++) pts.push([vx, vy + k * 4, vx, vy + k * 4]);
      vines.push({ p: pts, c: vc, front: vines.length % 3 === 0, ph: r() * 6.283 }); } });
    // flat colours to stand on until the painted ground is there (client/backdrop.js asks the painters in client/scenery.js)
    tileLayer = document.createElement('canvas'); tileLayer.width = map.w * PX; tileLayer.height = map.h * PX; var t = tileLayer.getContext('2d');
    for (y = 0; y < map.h; y++) for (x = 0; x < map.w; x++) if ((v = map.get(x, y)) !== MG.AIR) { t.fillStyle = shade(v === MG.HAZARD ? 'lava' : v === MG.SOLID ? G.c : G.a); t.fillRect(x * PX + (v === MG.LADDER ? 6 : 0), y * PX, v === MG.LADDER ? 12 : PX, v === MG.PLAT ? 7 : PX); }
    emitters = []; moving = []; nodeCv = {};
    O.backdrop.open(map.sub, map.portals.map(function (p) { return p.to; }), function (m, img) {
      if (m.k === 'ground') t.putImageData(img, 0, 0); else { var c = document.createElement('canvas'); c.width = m.w; c.height = m.h; c.getContext('2d').putImageData(img, 0, 0); t.globalCompositeOperation = 'destination-over'; t.drawImage(c, 0, -m.oy); }
      stage[m.k] = m.act; moving = (stage.ground || []).concat(stage.dress || []);
      emitters = moving.filter(function (a) { return a.t === 'glow' || a.t === 'fire'; }).map(function (a) { return { x: a.x / PX, y: a.y / PX, c: hueOf(a.m || 'fire'), n: K.MAT[a.m || 'fire'].n, f: a.t === 'fire', r: (a.r || 34 * (a.s || 1)) / PX }; });
      emitters = emitters.reduce(function (A, e) { if (!A.some(function (o) { return o.c === e.c && Math.abs(o.x - e.x) < 1 && Math.abs(o.y - e.y) < 1; })) A.push(e); return A; }, []); // one light for a cluster of candles
      moving = moving.filter(function (a) { return a.t !== 'glow'; });
    });
    fogTex = fogTexture(theme);
    [8, 11, 14, 17].forEach(function (z) { tag('0', '#ffffff', Math.max(1, Math.round(z * tv.width / VW / 8)), 1); }); // the first use of a letter size takes some 10 ms: here, not at the first blow
    particles = []; texts = []; weather = []; mfx = {}; acts = {}; wings = {}; corpses = []; meTrail = []; cloth = {}; seen = {}; puffAt = 0;
    if (O.skillfx) O.skillfx.clear(); if (O.pfx) O.pfx.clear();
  }
  function shade(m) { var K = O.scenery; return '#' + K.shade(K.MAT[m], 3.4, K.DAY).map(function (v) { return (256 + Math.min(255, Math.round(v))).toString(16).slice(1); }).join(''); } // the middle tone of a painter's material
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
  function camps(f) { mapRef.stations.forEach(function (s) { var x = sx(s.x); if (s.type === 'campfire' && x > -160 && x < VW + 160) f(s, x, sy(s.y)); }); }

  // ---------------- frame ----------------
  function draw(st, dt) {
    if (!mapRef) return;
    st.dt = dt; rt = st.time; few.n = 2;
    if (usePost || perf.step) watch();
    updateCam(st.me, dt);
    var shx = 0, shy = 0;
    if (shk.tr > 0) { shk.tr = Math.max(0, shk.tr - dt * 1.5); var kk = shk.tr * shk.tr * 9 * U, tq = st.time * 29; // trauma model: big hits shake hard, small ones barely
      shx = Math.round(kk * (Math.sin(tq) * 0.6 + Math.sin(tq * 2.13 + 1.7) * 0.4)); shy = Math.round(kk * (Math.sin(tq * 1.37 + 0.5) * 0.6 + Math.sin(tq * 2.71 + 2.3) * 0.4)); cam.x += shx; cam.y += shy; }
    var theme = mapRef.sub.theme, sub = mapRef.sub, hor = sy(mapRef.base);
    var ph0 = st.clock && st.clock.phase; // the key light (upper left, like the light shafts) rims every sprite in the scene's colour
    rimC = sub.realm === 'thalassia' ? '#7ab8ff' : sub.realm === 'katabra' || /crystal/.test(theme) ? '#d29cff' : /inferno|lava/.test(theme) ? '#ff8a3d' : ph0 === 'night' ? '#a8c8ff' : ph0 === 'dusk' || ph0 === 'dawn' ? '#ff9a5a' : '#ffe6b8';
    // backdrop pass on its own canvas (client/backdrop.js), painted in the light of the hour: the world's light map must neither crush it at night nor halo it
    O.backdrop.draw(bgx, st, sub, cam.x, hor, { lite: quality === 'low', calm: !shk.on, mist: function (y) { var c0 = cx; cx = bgx; fogBand(st, y, 0.2, 0.18); cx = c0; } });
    if (st.vision && st.vision > 0) { bgx.fillStyle = 'rgba(4,4,10,' + (st.vision <= 7 ? 0.4 : 0.22) + ')'; bgx.fillRect(0, 0, VW, VH); }
    cx.clearRect(0, 0, VW, VH);
    // world
    cx.drawImage(tileLayer, Math.round(cam.x), Math.round(cam.y), VW, VH, 0, 0, VW, VH);
    var lend = (st.vo || st.ja) && { sx: sx, sy: sy, toX: function (x) { return (x + cam.x) / PX; }, map: mapRef, spawn: spawn, art: sheet, camx: Math.round(cam.x), W: VW, H: VH, PX: PX }; // the last boss's field, a prison
    if (st.ja) O.gaolfx.doors(cx, st, lend);
    O.backdrop.live(cx, moving, Math.round(cam.x), Math.round(cam.y), st.time, quality === 'low');
    mapRef.portals.forEach(function (p, i) {
      if (p.secret && !(st.secretOk || [])[i]) return;
      var x = sx(p.x), y = sy(p.y); if (x < -30 || x > VW + 30) return;
      if (O.pfx && O.pfx.portal(cx, x, y, portalKind(p))) return;
      cx.drawImage(S.portal(portalKind(p), Math.floor(st.time * 10)), x - 15, y - 48);
      if (Math.random() < 0.3) spawn({ t: 'mote', x: p.x + (Math.random() - 0.5) * 1.2, y: p.y - Math.random() * 2, vx: 0, vy: -0.6, life: 0.8, c: PORTAL_COL[portalKind(p)], s: 1, add: 1 });
    });
    camps(function (s, x, y) { if (O.pfx) O.pfx.station(cx, x, y, s.type); if (Math.random() < 0.4) spawn({ t: 'ember', x: s.x + (Math.random() - 0.5) * 0.5, y: s.y - 0.4, vx: (Math.random() - 0.5) * 0.6, vy: -1.6 - Math.random(), life: 1.2, c: '#ffb040', s: 1, add: 1 }); }); // the buildings are painted with the ground
    (st.nodes || []).forEach(function (n) {
      var x = sx(n.x), y = sy(n.y), a; if (x < -80 || x > VW + 80) return;
      if (n.type === 'corpse') { if (O.pfx && O.pfx.corpse(cx, x, y)) return; cx.fillStyle = 'rgba(120,60,40,0.85)'; cx.fillRect(x - 9, y - 6, 18, 6); return; }
      a = nodeArt(n); cx.globalAlpha = n.ready === false ? 0.35 : 1; cx.drawImage(a.cv, x - 66, y - 112); cx.globalAlpha = 1;
      if (n.ready !== false) O.backdrop.live(cx, a.act, 66 - x, -y, st.time, quality === 'low');
      a = LIVE[n.gd || n.type]; if (a) drawMonster({ id: n.id, x: n.x, y: n.y, w: a[1] / 60, h: a[1] / PX, H: a[1], g: 1, f: st.me && st.me.x < n.x ? -1 : 1, cls: O.monsters.classify(a[0]) }, st);
    });
    if (st.reveal) st.reveal.forEach(function (rv) { cx.fillStyle = 'rgba(255,255,120,0.9)'; [-1, 1].forEach(function (a) { [-1, 1].forEach(function (b) { var x = sx(rv.x) + a * 26, y = sy(rv.y) - 20 + b * 23; cx.fillRect(a < 0 ? x : x - 7, y - 1, 8, 2); cx.fillRect(x - 1, b < 0 ? y : y - 7, 2, 8); }); }); });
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
    if (st.vo) O.voidfx.back(cx, st, lend);
    (st.monsters || []).forEach(function (m) { drawMonster(m, st); });
    corpses = corpses.filter(drawCorpse);
    if (st.vo) O.voidfx.ground(cx, st, lend); // its footholds stand in front of it
    (st.summons || []).forEach(function (s) {
      var kind = s.kind || s.k, f = mfx[s.id], x = sx(s.x), y = sy(s.y), nm = s.name || s.n || ''; // the server sends k and n
      if (DRAGONS[nm]) return drawDragon(s, DRAGONS[nm], st);
      if (kind === 'trap') { cx.fillStyle = '#6a5030'; cx.fillRect(x - 9, y - 3, 18, 3); cx.fillStyle = '#c0a060'; cx.fillRect(x - 8, y - 4, 16, 1); return; }
      if (f && Math.abs(s.x - f.px) > 0.005) f.way = s.x > f.px ? 1 : -1;
      var cls = O.monsters.classify(kind === 'turret' ? '은신처 방어 봇' : petOf(nm));
      drawMonster({ id: s.id, x: s.x, y: s.y - (cls.flying ? 0.5 : 0), w: 0.8, h: 1, g: 1, f: f && f.way || 1, pet: 1, cls: cls }, st);
    });
    (st.avatars || []).forEach(function (a) { if (a.gd) drawGuard(a, st); else drawAvatar(a, st, false); });
    drawAvatar(st.me, st, true);
    drawVines(true);
    if (!(O.skillfx && O.skillfx.on())) (st.projectiles || []).forEach(function (p) { drawProjectile(p, st); });
    if (O.pfx) O.pfx.mid(cx); // pixelfx: dust and smoke, lit with the world
    if (st.ja) O.gaolfx.mid(cx, st, lend);
    updateParticles(st, dt, false);
    if (/swamp|necro|abyss|deep/.test(theme) || (ph0 !== 'day' && /forest|plains|mountain/.test(theme))) fogBand(st, hor - 18, 0.1, 1.1); // ground mist in front
    drawWeather(st, dt);
    var amb = lightMap(st);
    cx.globalCompositeOperation = 'destination-over'; cx.drawImage(bgCv, 0, 0); cx.globalCompositeOperation = 'source-over';
    glowPass(st, amb);
    O.backdrop.front(cx, cam.x, hor);
    if (O.pfx) O.pfx.front(cx); // pixelfx: what shines
    if (O.skillfx) O.skillfx.front(cx, st); // skill effects: emissive layer, after the light map so they stay bright
    if (st.vo) O.voidfx.front(cx, st, lend);
    if (st.ja) O.gaolfx.front(cx, st, lend);
    updateParticles(st, dt, true); // additive particles after lighting so they stay bright
    if (!usePost) cx.drawImage(S.vignette(VW, VH), 0, 0);
    else O.post.frame(cv, grading(st));
    drawText(st, dt);
    cam.x -= shx; cam.y -= shy;
    fxs.flash = Math.max(0, fxs.flash - dt * 4); fxs.ca = Math.max(0, fxs.ca - dt * 3); fxs.zoom = Math.max(0, fxs.zoom - dt * 0.25); fxs.ink = Math.max(0, fxs.ink - dt);
  }
  // title screen: a village on the plains at night, panning slowly behind the menu
  var TITLE = { id: 'r1_1', theme: 'plains', realm: 'erdeon' };
  function title(t) {
    if (!cv) return;
    var st = { time: t, dt: 0.016, clock: { phase: 'night', phaseProgress: 0.5 } };
    O.backdrop.open(TITLE); tx.setTransform(1, 0, 0, 1, 0, 0); tx.clearRect(0, 0, tv.width, tv.height); // no names left over from the world
    O.backdrop.draw(cx, st, TITLE, t * 14, Math.round(VH * 0.85), {}); O.backdrop.front(cx, t * 14, 285);
    if (usePost) O.post.frame(cv, { lift: [0, 0.008, 0.03], gain: [0.97, 0.99, 1.08], gam: [1.04, 1.03, 1], sat: 0.98, con: 1.12, bloom: 0.9, th: 0.6, vig: 0.7, grain: 0.012, tint: [1, 1, 1], time: t, zc: [0.5, 0.5], zoom: 1 });
    else cx.drawImage(S.vignette(VW, VH), 0, 0);
  }

  // ---------------- atmosphere ----------------
  function add(img, x, y) { cx.globalCompositeOperation = 'lighter'; cx.drawImage(img, Math.round(x - img.width / 2), Math.round(y - img.height / 2)); cx.globalCompositeOperation = 'source-over'; }
  function fogBand(st, y, a, par) {
    if (!fogTex) return;
    var ox = -((cam.x * par + st.time * 6) % 1440);
    cx.globalAlpha = a; cx.drawImage(fogTex, ox, Math.round(y - 60)); cx.drawImage(fogTex, ox + 1440, Math.round(y - 60)); cx.globalAlpha = 1;
  }

  // ---------------- lighting ----------------
  // the light of the place and the hour, against the plain daylight the world is painted in; null = no light map needed
  function ambient(st) {
    var E = O.backdrop.light, D = O.scenery.DAY, v = st.vision > 0 ? (st.vision <= 7 ? 0.55 : 0.75) : 1;
    var a = [0, 1, 2].map(function (i) { return Math.round(255 * v * Math.min(1, (E.amb[i] * 0.35 + E.sun[i] * 0.65) / (D.amb[i] * 0.35 + D.sun[i] * 0.65))); });
    return a[0] + a[1] + a[2] > 735 ? null : a;
  }
  function L(col, r, x, y, k) { if (x < -r || x > VW + r || y < -r || y > VH + r) return; lx.globalAlpha = k == null ? 1 : k; lx.drawImage(S.glow(col, Math.round(r)), Math.round(x - r), Math.round(y - r)); }
  function lightMap(st) {
    var a = ambient(st); if (!a) return 0;
    lx.globalCompositeOperation = 'source-over'; lx.globalAlpha = 1; lx.fillStyle = 'rgb(' + a.join(',') + ')'; lx.fillRect(0, 0, VW, VH);
    lx.globalCompositeOperation = 'lighter';
    var dark = 1 - (a[0] + a[1] + a[2]) / 765, pr = (st.vision && st.vision > 0 ? st.vision : 7.5) * PX, pale = /snow|cloud|city/.test(mapRef.sub.theme) ? 0.55 : 1; // white ground throws the lamp back: a weaker one keeps its shading
    L('#ffe2c0', pr, sx(st.me.x), sy(st.me.y) - 20, 0.9 * pale); L('#ffffff', pr * 0.45, sx(st.me.x), sy(st.me.y) - 20, 0.5 * pale);
    (st.avatars || []).forEach(function (o) { L('#ffe2c0', 4 * PX, sx(o.x), sy(o.y) - 20, 0.6); });
    camps(function (s, x, y) { L('#ff9a40', 150 * (1 + Math.sin(st.time * 11 + s.x) * 0.06), x, y - 12); });
    mapRef.portals.forEach(function (p, i) { if (p.secret && !(st.secretOk || [])[i]) return; L(PORTAL_COL[portalKind(p)], 100, sx(p.x), sy(p.y) - 24, 0.7); });
    emitters.forEach(function (e) { L(e.c, e.r * PX * 1.7, sx(e.x), sy(e.y), 0.6 * (e.n ? O.backdrop.light.lamp : 1)); });
    (st.projectiles || []).forEach(function (p) { L(p.team === 'm' || p.tm === 'm' ? '#ff6060' : '#ffe8b0', 46, sx(p.x), sy(p.y)); });
    (st.zones || []).forEach(function (z) { L(EL_COL[z.el] || '#a0c0ff', Math.min(140, z.r * PX * 1.2), sx(z.x), sy(z.y) - 6, 0.8); });
    nodeGlow(st, function (a, x, y) { L(hueOf(a.m), a.r * 1.7, x, y, 0.6); });
    (st.monsters || []).forEach(function (m) { if (m.dead || m.d) return; var cls = kindOf(m); if (/fire|holy|crystal|dark/.test(cls.element) || cls.body === 'ghost' || cls.body === 'core') L(cls.palette[1], Math.max(40, m.w * PX * 1.6), sx(m.x), sy(m.y) - m.h * PX * 0.5, 0.55); });
    particles.forEach(function (p) { if (p.add && p.lit !== false && p.t !== 'mote') L(p.c, (p.t === 'flash' ? 70 : 26) * (p.life / p.max), sx(p.x), sy(p.y), 0.5); });
    (st.lights || []).forEach(function (q) { L('#a0d8ff', q.r * PX, sx(q.x), sy(q.y)); });
    relicLights(st, function (x, y) { L('#ffd36b', 52, x, y, 0.8); });
    if (O.skillfx) O.skillfx.lights(L); if (O.pfx) O.pfx.lights(L); // spells light up their surroundings
    lx.globalAlpha = 1; lx.globalCompositeOperation = 'source-over';
    mk.clearRect(0, 0, VW, VH); mk.drawImage(cx.canvas, 0, 0); // world coverage before the multiply makes every pixel opaque
    cx.globalCompositeOperation = 'multiply'; cx.drawImage(light, 0, 0);
    cx.globalCompositeOperation = 'destination-in'; cx.drawImage(mask, 0, 0); cx.globalCompositeOperation = 'source-over';
    return dark;
  }
  // bright additive halos (they become bloom in the post pass)
  function glowPass(st, dark) {
    cx.globalCompositeOperation = 'screen'; cx.globalAlpha = 0.45 + 0.55 * Math.min(1, dark * 1.4); // screen, not lighter: many lamps side by side must not burn out to white
    function G(col, r, x, y) { if (x < -r || x > VW + r) return; cx.drawImage(S.glow(col, Math.round(r)), Math.round(x - r), Math.round(y - r)); }
    camps(function (s, x, y) { G('#ff8a30', 46 + Math.sin(st.time * 13 + s.x) * 3, x, y - 13); });
    relicLights(st, function (x, y) { G('#ffb24a', 20, x, y); });
    mapRef.portals.forEach(function (p, i) { if (p.secret && !(st.secretOk || [])[i]) return; G(PORTAL_COL[portalKind(p)], 30 + Math.round(Math.sin(st.time * 3) * 3), sx(p.x), sy(p.y) - 24); });
    (st.zones || []).forEach(function (z) { G(EL_COL[z.el] || '#a0c0ff', Math.min(70, z.r * PX * 0.7), sx(z.x), sy(z.y) - 6); });
    cx.globalAlpha *= 0.5; nodeGlow(st, function (a, x, y) { G(hueOf(a.m), a.r * 0.6 + Math.sin(st.time * 3 + x) * 2, x, y); });
    emitters.forEach(function (e) { if (!e.f && (!e.n || O.backdrop.light.lamp > 0.3)) G(e.c, e.r * PX * 0.6 + Math.sin(st.time * 3 + e.x) * 2, sx(e.x), sy(e.y)); });
    cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over'; cx.fillStyle = '#fffbe0';
    (st.nodes || []).forEach(function (n) { // a glint now and then: this can be gathered
      var u = st.time * 0.6 + n.x * 0.37, k = Math.floor(u), x = sx(n.x) + Math.round(Math.sin(k * 7 + n.x) * 14), y = sy(n.y) - 9 - Math.round(Math.abs(Math.sin(k * 5 + n.x * 3)) * 18); u -= k;
      if (n.ready === false || n.type === 'corpse' || u > 0.3) return; k = u < 0.08 || u > 0.22 ? 1 : 3; cx.fillRect(x - k, y, k * 2 + 1, 1); cx.fillRect(x, y - k, 1, k * 2 + 1);
    });
  }
  // the guardians and the wild goat live and breathe: their pictures (client/bestiary.js) and how tall they stand, px
  var LIVE = { egg: ['에테르온의 알', 45], deer: ['드리아스의 방랑 사슴', 88], mole: ['크리스탈 몰러', 54], fox: ['클라우드 스프라이트 구름여우', 60], turtle: ['펄 쉘 거북', 54], livestock_wild: ['마운틴 고트', 50] };
  function sheet(Y) { var c = document.createElement('canvas'), d = new ImageData(Y.w, Y.h); c.width = Y.w; c.height = Y.h; O.scenery.colour(Y, O.scenery.DAY, new Uint32Array(d.data.buffer)); c.getContext('2d').putImageData(d, 0, 0); return c; } // a painter's picture in plain daylight
  // gathering points and chests: painted once per kind, place and look (client/scenery.js)
  function nodeArt(n) {
    var t = n.type === 'guardian' ? 'guardian_' + n.gd : n.type === 'gaolhatch' && /2$/.test(n.id) ? 'gaolrungs' : n.type, v = (O.util.hash(n.id || '') >>> 0) % 3, key = t + v, a = nodeCv[key], Y;
    if (a) return a; Y = O.scenery.node(t, mapRef.sub.theme, v);
    return (nodeCv[key] = { cv: sheet(Y), act: Y.act.filter(function (q) { return q.t !== 'glow'; }), glow: Y.act.filter(function (q) { return q.t === 'glow'; }) });
  }
  function hueOf(m) { var D = O.scenery.MAT[m]; return D.e || D.n || D.c || D; }
  function nodeGlow(st, f) { (st.nodes || []).forEach(function (n) { var x = sx(n.x), y = sy(n.y); if (n.ready === false || n.type === 'corpse' || x < -200 || x > VW + 200) return; nodeArt(n).glow.forEach(function (a) { f(a, x + a.x - 66, y + a.y); }); }); }
  // post-processing grade per realm / time of day + transient hit effects
  function grading(st) {
    var sub = mapRef.sub, c = st.clock || {}, ph = c.phase, th = sub.theme;
    // a light finish only: the scenes and the light map already carry the colours of the place and the hour
    var G = { lift: [0.0, 0.005, 0.015], gain: [1.03, 1.0, 0.97], gam: [1.05, 1.04, 1.0], sat: 1.02, con: 1.1, bloom: 0.75, th: 0.64, vig: 0.42, grain: 0.012, tint: [1, 1, 1] };
    function set(o) { for (var k in o) G[k] = o[k]; }
    if (sub.realm === 'katabra') set({ lift: [0.012, 0.0, 0.025], gain: [1.0, 0.98, 1.03], sat: 1.05, th: 0.7 });
    else if (sub.realm === 'thalassia') set({ lift: [0.0, 0.01, 0.025], gain: [0.95, 1.01, 1.05], con: 1.06, th: 0.72 });
    else if (sub.realm === 'aerion') set({ gain: [1.01, 1.01, 1.03], sat: 1.05 });
    if (/volcano|inferno/.test(th)) set({ lift: [0.02, 0.0, 0.0], gain: [1.05, 0.98, 0.93], bloom: 0.9 });
    if (st.daylight > 0.5 && sub.realm !== 'katabra' && sub.realm !== 'thalassia') set({ th: 0.82, bloom: 0.45 });
    if (sub.realm === 'erdeon' || sub.realm === 'aerion') {
      if (ph === 'dawn') set({ lift: [0.015, 0.004, 0.01], gain: [1.04, 0.99, 0.95], sat: 1.1 });
      if (ph === 'dusk') set({ lift: [0.018, 0.0, 0.022], gain: [1.03, 0.96, 0.99], sat: 1.08 });
      if (ph === 'night') set({ lift: [0.0, 0.006, 0.022], gain: [0.95, 0.98, 1.05], sat: 0.96, bloom: 0.95, th: 0.64 });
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
    var spr = picture('npc' + d.id, look, pose, idx, face), ox = face > 0 ? RG.FX : RG.CW - RG.FX; if (!spr) return;
    shadow(n.x, n.y, 0.55);
    drawCloth('npc' + d.id, look, pose, idx, face, x, y, ONE, st);
    cx.drawImage(spr, x - ox, y - RG.FY); rim(spr, x - ox, y - RG.FY, 1);
    if (n.mark) { var my = y - 66 - Math.round(Math.sin(st.time * 4) * 2); cx.fillStyle = st.time % 1 < 0.5 ? '#ffd040' : '#c070ff'; cx.fillRect(x - 3, my, 6, 9); cx.fillRect(x - 3, my + 11, 6, 3); }
  }
  var few = { n: 0 };
  function rim(spr, x, y, dir, w, h) { var a = cx.globalAlpha, c = S.sceneRim(spr, rimC, dir, few); if (!c) return; cx.globalAlpha = a * 0.75; cx.drawImage(c, x, y, w || spr.width, h || spr.height); cx.globalAlpha = a; }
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
  // what a summoning skill brings, by its name: a creature of this world, drawn small and edged in a friendly blue
  var PETS = [[/맹수|야수|야성|협공|양치기/, '포레스트 울프'], [/포식자/, '와이번'], [/군집/, '프로스트 울프'], [/용병/, '망명자 용병'], [/해골|시체/, '스켈레톤'], [/데스나이트|행진/, '데스나이트'], [/골렘/, '브로큰 골렘'],
    [/자동인형|오버클럭|탑승/, '고대 오토마톤'], [/발리스타|방어 시설/, '은신처 방어 봇'], [/분신|그림자/, '섀도우 우드 스토커'], [/원소|정령왕/, '파이어 엘리멘탈'], [/파동|블리자드|빙결/, '폭포 정령'], [/숲/, '물에 잠긴 숲의 정령'], [/회오리/, '토네이도 엘리멘탈'], [/표본|룬/, '수정 정령']];
  function petOf(n) { for (var i = 0; i < PETS.length; i++) if (PETS[i][0].test(n)) return PETS[i][1]; return '클라우드 스프라이트'; }
  function petHit(e) { // its blow lands: it turns to its prey and strikes, from afar with a streak of sparks
    var f = mfx[e.id], i; if (!f) return; f.st = rt; f.way = e.tx > e.x ? 1 : -1;
    if (wings[e.id]) { f.act = 'cast'; if (O.skillfx) O.skillfx.spit(e); return; }
    if (Math.abs(e.tx - e.x) > 2.5) for (i = 0; i < 8; i++) spawn({ t: 'spark', x: e.x + f.way * 0.5, y: e.y - 0.8, vx: (e.tx - e.x) * (5 + i * 0.35), vy: (e.ty - e.y + 0.8) * (5 + i * 0.35), life: 0.17, c: EL_COL[e.el] || '#ffe9a0', s: 2, add: 1 });
  }
  // 에테르온 (shared/sim/dragon.js), H px tall. seat: where its tamer sits, px ahead of its middle and over its feet. While a skill goes on it is
  // drawn where that skill has it, by the tamer as they are drawn: a message of where it is would come late
  var DRAGONS = { '에테르온 해츨링': { H: 36 }, '에테르온 드레이크': { H: 76 }, '에인션트 천상룡': { H: 118 } }, acts = {}, wings = {}; // acts: by tamer; wings: where each dragon is drawn
  function act(id, skill, cast) { var a = O.dragon.ACT[skill]; if (a) acts[id] = { how: a[0], sk: skill, t0: rt, cast: cast, end: rt + cast + a[1] }; }
  function drawDragon(s, D, st) {
    var who = s.owner || s.o, o = who === st.meId ? st.me : (st.avatars || []).filter(function (a) { return a.id === who; })[0], a = acts[who], f = mfx[s.id], p = wings[s.id], x = s.x, y = s.y, pose = null, t = 0, k = 9, way, up = 0, i;
    if (!D.cls) { D.cls = Object.assign({}, O.monsters.classify(s.name || s.n), { flying: true }); ['cast', 'walk', 'hard', 'slam', 'roar'].forEach(function (n) { O.bake.get(D.cls, D.H, n, 0, 1, 0); }); }
    if (a && (a.end < rt || !o)) { delete acts[who]; a = null; }
    way = o ? o.facing || o.f || 1 : f && f.way || 1; if (f && rt - f.st < 0.7) way = f.way;
    if (a) {
      t = rt - a.t0 - a.cast; k = 26; a.pet = s.id; x = o.x; y = o.y; way = o.facing || o.f || 1;
      if (a.how === 'breath') { x += way * (0.7 + D.H / 110); y -= (62 - D.H * 0.5) / PX; pose = ['cast', t < 0 ? Math.max(0, Math.floor((t / Math.max(0.1, a.cast) + 1) * 4)) : t > a.end - a.t0 - a.cast - 0.24 ? 8 + Math.floor((t - (a.end - a.t0 - a.cast - 0.24)) / 0.06) : 5 + Math.floor(t * 9) % 3]; }
      else if (a.how === 'guard') { x += way * (0.5 + D.H / 120); y -= 0.25; pose = t < 0.5 ? ['roar', 5 + Math.floor(t * 8) % 3] : null; }
      else if (a.how === 'lift') { x -= way * 0.12; y -= 33 / PX; pose = ['walk', Math.floor(rt * 22) % 12]; }
      else { // on its back; a dive starts from above
        if (a.sk === 'dragon_tamer3.a1') { up = t < 0 ? 74 * Math.sin((1 + t / a.cast) * 1.571) : t < 0.09 ? 74 * (1 - t / 0.09) : 0; pose = t < 0 ? ['idle', 3] : t < 0.09 ? ['hard', 5] : t < 0.4 ? ['slam', 6 + Math.floor(t * 8) % 2] : null; }
        if (a.sk === 'dragon_tamer2.a1') { up = t < 0 ? 30 * Math.sin((1 + t / a.cast) * 1.571) : t < 0.4 ? 30 * (1 - t / 0.4) : 0; pose = t < 0 ? ['idle', 3] : t < 0.45 ? ['hard', 5 + Math.floor(t * 9) % 2] : null; }
        y -= up / PX; k = 40;
      }
    }
    if (!p || Math.abs(p.x - x) > 9) p = wings[s.id] = { x: x, y: y };
    i = a && a.on ? 1 : Math.min(1, st.dt * k); p.x += (x - p.x) * i; p.y += (y - p.y) * i;
    if (a && a.how === 'ride' && Math.abs(x - p.x) + Math.abs(y - p.y) < 0.5) a.on = 1;
    drawMonster({ id: s.id, x: p.x, y: p.y, w: D.H / 40, h: D.H / PX, H: D.H, g: 1, f: way, cls: D.cls, pose: pose }, st);
    f = mfx[s.id]; if (a && a.on && f && f.spr && f.spr.seat) { o.seat = [sx(p.x) + f.face * f.spr.seat[0], sy(p.y) + 3 - f.fl + f.spr.seat[1]]; if (!/^atk|:/.test(o.anim) || rt < a.t0 + a.cast + 0.5) { o.anim = 'ride'; o.animT = null; } }
  }
  // the motion each kind of blow is struck with, and how long its telegraph lasts where nobody has said
  var ACT = { basic: 'atk', strong: 'hard', aoe: 'slam', proj: 'cast', volley: 'cast', summon: 'roar', wipe: 'roar', gaze: 'roar', fault: 'slam' }, WARN = { basic: 0.55, strong: 0.9, proj: 0.6, wipe: 3 };
  function tele(id, dur) { var f = mfx[id]; if (f) f.dur = dur; }
  function kindOf(m) { return m.cls || O.monsters.classify((O.monsters.byId[m.sp] || { name: m.n }).name); } // by species: outlaws, poachers and guards go by names of their own
  // monsters: frame cycles that go with the ground covered, a wind-up drawn out over the telegraph, the blow, the way back, hit flash + squash
  function drawMonster(m, st) {
    if (m.dead || m.d || corpses.some(function (c) { return c.id === m.id; })) return;
    var f = mfx[m.id] || (mfx[m.id] = { px: m.x, py: m.y, mv: 0, ph: (O.util.hash(m.id) >>> 0) % 100 / 25, ph0: (O.util.hash(m.id) >>> 0) % 7 });
    var x = sx(m.x), y = sy(m.y), cls = kindOf(m);
    if (!f.H) { f.g = m.grade || m.g; f.night = m.night || m.ng; f.H = m.H || O.monsters.size(f.g, cls).px; O.bake.get(cls, f.H, 'idle', 0, f.g, f.night); } // its pictures are ready before it comes into view
    if (x < -180 || x > VW + 180) { f.px = m.x; f.py = m.y; f.spr = null; return; } // one that dies out of sight leaves no body
    var gone = Math.abs(m.x - f.px) * PX, moving = gone > 0.07, air = !cls.flying && !mapRef.water && Math.abs(m.y - f.py) * PX > Math.max(0.4, gone * 1.2); f.px = m.x; f.py = m.y; f.v = (f.v || 0) + (gone / Math.max(0.001, st.dt) - (f.v || 0)) * Math.min(1, st.dt * 9);
    f.mv = moving ? Math.min(1, f.mv + 0.2) : Math.max(0, f.mv - 0.08);
    var face = m.facing || m.f || -1, wind = m.windup ? m.windup.kind : m.wu;
    var hurtT = f.sq ? st.time - f.sq : 9, NF = O.antics.NF;
    if (wind) { if (!f.at) f.act = ACT[wind] || 'atk'; f.at = (f.at || 0) + st.dt; } else if (f.at) { f.st = st.time; f.at = 0; f.dur = 0; if (O.skillfx && (f.act === 'atk' || f.act === 'hard')) O.skillfx.blow(m, f, f.act === 'hard'); } // telegraph over: the blow lands now
    // twelve pictures to a blow: 0-3 gather and hold, 4 the last moment before it lands, 5 the smear, 6-7 the blow held, 8-11 the way back, which a hit or a step cuts short
    var big = m.boss || m.b ? 1.3 : 1, strT = f.st ? (st.time - f.st) / big : 9, anim = wind || strT < 0.25 || strT < 0.53 && hurtT > 0.3 && f.mv < 0.7 ? f.act || 'atk' : hurtT < 0.3 ? 'hurt' : f.mv > 0.3 ? 'walk' : 'idle';
    // one phase counts the steps (4 to a cycle, by the ground covered, so that a planted foot stays where it is; no faster than legs can go) and the idle (5).
    // It breaks into a run where walking would take more than some two cycles a second
    var Z = O.DATA.shapes[cls.name] || [], pace; if (anim === 'walk') { f.run = Z[3] && f.v > Z[2] * f.H * (f.run ? 1.2 : 1.8); pace = f.run ? Z[3] : Z[2]; if (f.run) anim = 'run'; if (f.anim !== 'walk' && f.anim !== 'run') f.ph = 1; } f.anim = anim; // sets off from standing, one foot already in the air
    f.ph += anim === 'walk' || anim === 'run' ? (air ? 0 : pace ? Math.min(gone / (pace * f.H) * 4, st.dt * 13) : Math.max(st.dt * (cls.flying ? 7 : 3), Math.min(gone / f.H * 4.4, st.dt * 11)) / big) : st.dt * 5 / big;
    var fi = wind ? (f.at < 0.07 ? 0 : f.at < 0.16 ? 1 : (f.dur || WARN[wind] || 1.2) - f.at < 0.12 ? 4 : f.at < 0.28 || Math.floor(f.at * 5) % 3 === 0 ? 2 : 3) : NF[anim] === 12 && anim !== 'walk' && anim !== 'idle' ? (strT < 0.05 ? 5 : strT < 0.15 ? 6 : strT < 0.25 ? 7 : Math.min(11, 8 + Math.floor((strT - 0.25) / 0.07)))
      : anim === 'hurt' ? Math.min(NF.hurt - 1, Math.floor(hurtT / 0.075)) : Math.floor(f.ph * (anim === 'walk' ? 3 : anim === 'run' ? 2 : 1.5));
    if (m.pose) { anim = m.pose[0]; fi = Math.min(NF[anim] - 1, m.pose[1]); }
    var spr = O.bake.get(cls, f.H, anim, fi, f.g, f.night); if (!spr) return;
    var beat = Math.floor(f.ph / 2); if (beat !== f.beat) { if ((f.run || f.H > 90) && (anim === 'walk' || anim === 'run') && !air && !cls.flying && !mapRef.water && st.time - puffAt > 0.1) { puffAt = st.time; dust(m.x - face * m.w * 0.25, m.y, f.H > 90 ? 4 : 2); } f.beat = beat; } // a runner's or a heavy one's step raises dust
    if (f.look && face !== f.look) f.turn = st.time; f.look = face;
    // one squashed drawing as a blow lands, two narrow ones on turning round: still the old way, then the new
    var k = st.time - f.sq < 0.05 ? Math.min(0.18, 9 / f.H) : 0, tw = st.time - f.turn, dir = tw < 0.035 ? -face : face, scx = (1 + k) * (tw < 0.07 ? 0.6 : 1), scy = 1 - k;
    var fl = cls.flying ? Math.round(Math.sin(st.time * 2.2 + f.ph0) * 3) : 0; // animated frames: only the float and hit squash here
    shadow(m.x, m.y, Math.max(0.45, m.w * 0.5));
    var w = Math.round(spr.width * scx), h = Math.round(spr.height * scy), ox = -Math.round(spr.ox * scx);
    var jolt = O.pfx ? O.pfx.monster(m, f, wind) : 0, foot = y + 3 - fl + Math.round((spr.low || 0) * scy); // pixelfx: recoil from a hit
    cx.save(); cx.translate(x + jolt + (wind && f.at > 0.33 ? Math.floor(st.time * 30) % 2 : 0), foot); if (dir < 0) cx.scale(-1, 1);
    if (wind || m.pet) { // the telegraph: a red edge that pulses round the drawing and only a breath of red over it. A summon's edge is blue
      var red = S.silhouette(spr, wind ? '#ff3030' : '#7ab8ff'), eo = m.boss || m.b ? 2 : 1, pul = 0.5 + 0.5 * Math.sin(st.time * (wind ? 24 : 3)); cx.globalAlpha = 0.55 + 0.45 * pul;
      for (var e = 0; e < 4; e++) cx.drawImage(red, ox + (e < 2 ? (e ? eo : -eo) : 0), -h + (e < 2 ? 0 : e === 2 ? -eo : eo), w, h); cx.globalAlpha = 1;
    }
    if (f.flash > st.time) cx.drawImage(S.silhouette(spr, '#ffffff'), ox, -h, w, h);
    else { cx.drawImage(spr, ox, -h, w, h); rim(spr, ox, -h, dir, w, h); }
    if (wind) { cx.globalAlpha = 0.04 + 0.1 * pul; cx.drawImage(red, ox, -h, w, h); cx.globalAlpha = 1; }
    cx.restore();
    f.spr = spr; f.x = m.x; f.y = m.y; f.fl = fl; f.face = face; f.cls = cls; f.boss = m.boss || m.b;
    if (O.pfx) O.pfx.suffer(cx, m, f, x + jolt, foot, w, h); // pixelfx: statuses and marks on the body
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
    if (st.vo && st.vo.id === m.id) return; // its life is across the top of the screen
    if (hp < mh || m.boss || m.b) {
      var bw = Math.max(26, Math.min(96, m.w * 18)), by = top - 9;
      cx.fillStyle = '#140810'; cx.fillRect(x - bw / 2 - 1, by - 1, bw + 2, 6); cx.fillStyle = '#401018'; cx.fillRect(x - bw / 2, by, bw, 4);
      var fw = Math.round(bw * Math.max(0, hp / mh)); cx.fillStyle = (m.grade || m.g) >= 3 ? '#ff4060' : '#e83a3a'; cx.fillRect(x - bw / 2, by, fw, 4); cx.fillStyle = 'rgba(255,255,255,0.35)'; cx.fillRect(x - bw / 2, by, fw, 1);
    }
  }
  // a guard on the people's side (server/guards.js) looks like those who come for outlaws, with a summon's blue edge
  function drawGuard(a, st) {
    var cls = O.monsters.classify(O.monsters.byId[a.gd].name), z = O.monsters.size(2, cls), q = /^atk/.test(a.anim) ? a.animT / (a.animDur || 1) : -1;
    drawMonster({ id: a.id, x: a.x, y: a.y, w: z.w, h: z.h, g: 2, f: a.facing, hp: a.hp, mh: a.mh, dead: a.dead, pet: 1, cls: cls, // its blow lands a quarter of the way into the swing
      pose: q < 0 ? null : ['atk', q < 0.25 ? Math.floor(q * 20) : q < 0.45 ? 5 + Math.floor((q - 0.25) * 15) : Math.min(11, 8 + Math.floor((q - 0.45) * 7.3))] }, st);
  }
  // one that has died: it goes down where it stood, out of the air first, and then comes apart
  function drawCorpse(c) {
    var f = c.f, T = rt - c.t0, len = f.boss ? 0.9 : 0.56, k = O.antics.NF.die, spr, low = mapRef.water ? f.y : mapRef.surfBelow(f.x, f.y - 0.1), y = Math.min(low, f.y + 11 * T * T), a;
    if (!c.end) {
      spr = O.bake.get(f.cls, f.H, 'die', Math.min(k - 1, Math.floor(T / len * k)), f.g, f.night) || f.spr; f.spr = spr;
      if (T >= len && y >= low) { f.y = y; c.end = rt; if (O.pfx && O.pfx.kill(f)) return false; crumble(f); }
    } else spr = f.spr;
    a = c.end ? 1 - (rt - c.end) / 0.35 : 1; if (a <= 0) return false;
    cx.save(); cx.translate(sx(f.x), sy(c.end ? f.y : y) + 3 + (spr.low || 0)); if (f.face < 0) cx.scale(-1, 1); cx.globalAlpha = a; cx.drawImage(T < 0.05 ? S.silhouette(spr, '#ffffff') : spr, -spr.ox, -spr.height); cx.restore();
    return true;
  }
  // someone in a pose. While that is still being drawn (client/rig.js) they stay in the last one they were seen in; null: never seen yet
  var seen = {};
  function picture(id, look, anim, idx, face) {
    var s = S.avatarSprite(look, anim, idx, face, 2), w = seen[id];
    if (s) { if (!w) w = seen[id] = []; w[0] = look; w[1] = anim; w[2] = idx; return s; }
    return w && S.avatarSprite(w[0], w[1], w[2], face, 2) || (id.slice(0, 2) === 'me' ? S.avatarSprite(look, anim, idx, face) : null);
  }
  function lookOf(a) { return S.lookFor(a.look || {}, a.job ? (O.prog.jobById[a.job] || {}).family : null, a.fashion || a.fa, a.weaponId || a.w, a.off, a.job, a.wg); } // the same one every time for the same outfit
  // a pose or a skill this person is about to need: composed now, drawn when the worker has nothing else to do
  function ready(a, what) {
    var w = a.weaponId || null, k; if (RG.ANIM[what]) return RG.frame(lookOf(a), what, 0, 1);
    O.skillfx.info(what, w); k = O.motion.anims(what, w); RG.frame(lookOf(a), k + ':c', 0, 1); RG.frame(lookOf(a), k + ':r', 0, 1);
  }
  var HIP = 19; // the hips over the feet, px, sitting astride
  function drawAvatar(a, st, me) {
    if (!a) return;
    var x = sx(a.x), y = sy(a.y); if (!me && (x < -60 || x > VW + 60)) return;
    if (a.mi) { var box = nodeArt({ type: 'chest', id: 'mimic' }); cx.drawImage(box.cv, x - 66, y - 112); return O.backdrop.live(cx, box.act, 66 - x, -y, st.time, quality === 'low'); } // 완벽 의태: a chest like any other
    var look = lookOf(a);
    var anim = a.anim || (a.dead || a.d ? 'dead' : 'idle');
    var idx = RG.index(anim, a.animT != null ? a.animT : st.time + (a.seed || 0), a.animDur);
    var face = a.facing || a.f || 1, ox = face > 0 ? RG.FX : RG.CW - RG.FX;
    var cid = (me ? 'me' : 'av') + (a.id || a.name), spr = picture(cid, look, anim, idx, face); if (!spr) return;
    if (a.seat) { x = a.seat[0]; y = a.seat[1] + HIP; } else shadow(a.x, a.y, 0.6); // on the dragon's back
    if (O.pfx) O.pfx.trail(cx, a, me, spr, ox, anim); // pixelfx: after-images of a dodge or dash
    if (me) {
      if (a.dashing && !(O.pfx && O.pfx.on()) && (!meTrail.length || st.time - meTrail[meTrail.length - 1].t > 0.025)) meTrail.push({ spr: spr, x: a.x, y: a.y, t: st.time, ox: ox });
      meTrail = meTrail.filter(function (t) { return st.time - t.t < 0.24; });
      meTrail.forEach(function (t) { var al = 1 - (st.time - t.t) / 0.24; cx.globalAlpha = 0.45 * al; cx.drawImage(S.silhouette(t.spr, '#9fd8ff'), sx(t.x) - t.ox, sy(t.y) - RG.FY); });
      cx.globalAlpha = 1;
    }
    if (a.oo && anim !== 'dead') relic(cid, a.oo, x - face * 24, y - 42, st.time);
    var q = squash(cid, a, anim, face, st), dw = Math.round(spr.width * q.sx), dh = Math.round(spr.height * q.sy);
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
  // an only-one floats behind its owner's shoulder and drifts after them; lightMap and glowPass give it a light of its own
  var relics = {};
  function relic(id, oo, x, y, t) {
    var r = relics[id], im = S.itemIcon('oo_' + oo), k; x += cam.x; y += cam.y;
    if (!r || t - r.t > 0.5 || Math.abs(x - r.x) + Math.abs(y - r.y) > 200) r = relics[id] = { x: x, y: y, t: t }; // new here, or its owner jumped
    k = 1 - Math.exp((r.t - t) * 9); r.x += (x - r.x) * k; r.y += (y - r.y) * k; r.t = t;
    x = Math.round(r.x - cam.x) - 12; y = Math.round(r.y - cam.y + Math.sin(t * 2.2) * 2) - 12;
    cx.globalAlpha = 0.5 + 0.25 * Math.sin(t * 2.9);
    [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(function (d) { cx.drawImage(S.silhouette(im, '#ffb24a'), x + d[0], y + d[1]); });
    cx.globalAlpha = 1; cx.drawImage(im, x, y);
  }
  function relicLights(st, f) { for (var id in relics) if (relics[id].t === st.time) f(relics[id].x - cam.x, relics[id].y - cam.y); }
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
  function kill(id) { var f = mfx[id]; if (f && f.spr) { corpses.push({ id: id, f: f, t0: rt }); delete mfx[id]; } }
  function muzzle(id) { var f = mfx[acts[id] && acts[id].how === 'breath' && acts[id].pet || id], m = f && f.spr && f.spr.muz; return m ? [f.x + f.face * m[0] / PX, f.y + (m[1] + 3 - f.fl) / PX] : null; } // where the shot leaves it, m
  function crumble(f) { // where pixelfx is off: a puff and some bits of it
    var pal = f.cls.palette || ['#ffe0a0', '#ffffff', '#a08060'];
    for (var i = 0; i < 14; i++) spawn({ t: 'debris', x: f.x, y: f.y - 0.6, vx: (Math.random() - 0.5) * 9, vy: -3 - Math.random() * 6, g: 22, life: 0.7 + Math.random() * 0.5, c: pal[i % 3], s: 2 + (i % 2) });
    for (var k = 0; k < 6; k++) spawn({ t: 'smoke', x: f.x + (Math.random() - 0.5) * 0.8, y: f.y - 0.4 - Math.random() * 0.6, vx: (Math.random() - 0.5) * 1.2, vy: -0.8, life: 0.7, c: '200,190,200', r: 4, grow: 10 });
  }
  function shake(mag, dur) { if (!shk.on) return; shk.tr = Math.min(1, (shk.tr || 0) + mag * 0.12 + dur * 0.4); }
  // comic impact frame: ~70 ms of stark two-tone (WebGL only). Off with the shake setting and at most ~2 a second, for photosensitive players
  function ink() { var n = Date.now(); if (!shk.on || n - inkAt < 450) return; inkAt = n; fxs.ink = 0.07; }
  function punch(zoom, ca, flash) { if (!shk.on) return; fxs.zoom = Math.max(fxs.zoom, zoom || 0); fxs.ca = Math.max(fxs.ca, ca || 0); fxs.flash = Math.max(fxs.flash, flash || 0); }
  function dust(x, y, n, col) {
    var c0 = col || shade(((mapRef && O.scenery.GROUND[mapRef.sub.theme]) || O.scenery.GROUND.plains).a);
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
    function head(a) { return a.seat ? [a.seat[0], a.seat[1] + HIP - 52] : [sx(a.x), sy(a.y) - (a.gd ? 71 : 52)]; }
    if (st.me) label(st.me.name, head(st.me)[0] * k, head(st.me)[1] * k, '#b8e89a');
    if (st.nearLabel) label(st.nearLabel, head(st.me)[0] * k, (head(st.me)[1] - 16) * k, '#ffd36b');
    (st.npcs || []).forEach(function (n) { var x = sx(n.x), y = sy(n.y) - 52; if (x < -40 || x > VW + 40) return; label(n.def.name, x * k, y * k, '#fff0a8'); });
    (st.avatars || []).forEach(function (a) { var x = head(a)[0], y = head(a)[1]; if (x < -60 || x > VW + 60 || a.mi) return; label((a.title || a.tl ? '«' + (a.title || a.tl) + '» ' : '') + (a.name || a.n), x * k, y * k, a.companion || a.cp ? '#9fd0ff' : st.mates && st.mates[a.id] ? '#8fe08a' : '#f4f7fa'); });
    (st.monsters || []).forEach(function (m) { if (m.dead || m.d || st.vo && st.vo.id === m.id) return; var g = m.grade || m.g; if (g >= 3 || m.boss || m.b || (m.name || m.n) !== (O.monsters.byId[m.species || m.sp] || {}).name) label((m.title ? m.title + ' ' : '') + (m.name || m.n) + ' G' + g, sx(m.x) * k, (sy(m.y) - m.h * PX - 14) * k, g >= 4 ? '#ffb24a' : '#ff9a8a'); });
    mapRef.portals.forEach(function (p, i) { var x = sx(p.x); if (x < -60 || x > VW + 60 || (p.secret && !(st.secretOk || [])[i])) return; label('▲ ' + p.label, x * k, (sy(p.y) - 52) * k, p.transport ? '#ffd36b' : '#bff8ff'); });
    mapRef.stations.forEach(function (s) { var x = sx(s.x); if (x < -60 || x > VW + 60) return; label(STATION_NAME[s.type] || s.type, x * k, (sy(s.y) - (s.type === 'campfire' ? 46 : O.scenery.TRADE[s.type][1])) * k, '#d6dee7'); });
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
      var cl = kindOf(m), s = O.bake.get(cl, cut.H || 60, 'roar', 6, g, m.night || m.ng, true); if (!s) { cut.t0 = st.time; return; } // it waits for the picture:
      if (!cut.H) { cut.H = 60 * Math.min(156 / s.height, 270 / s.width); cut.t0 = st.time; return; } // a small one first, to see how large the roar may be drawn with its head on the panel
      var w = document.createElement('canvas'), wx = w.getContext('2d');
      w.width = s.width; w.height = s.height; wx.drawImage(s, 0, 0); wx.globalCompositeOperation = 'source-in'; wx.fillStyle = '#fff'; wx.fillRect(0, 0, w.width, w.height);
      cut.spr = s; cut.sil = w; cut.band = cutBand(k, y0, h, sl, acc, bx, by);
    }
    tx.save(); tx.setTransform(k, 0, 0, k, 0, 0); tx.imageSmoothingEnabled = false; tx.globalAlpha = Math.min(1, io * 1.5);
    if (cut.still) io = 1; // reduced motion: fade only, no slides
    tx.drawImage(cut.band, (io - 1) * VW, y0 - 4, VW, h + sl + 8);
    var dw = cut.spr.width, dh = cut.spr.height; // the boss slides in from the right, its feet breaking the panel edge
    tx.save(); tx.translate(bx + cut.spr.ox + (1 - io) * 200, y0 + h + sl * 0.5 - dh); tx.scale(-1, 1); // faces the caption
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
    var sub = mapRef.sub, c = st.clock || {}, kind = null; if (mapRef.jail && !mapRef.water) return; // under a roof
    if (/volcano|inferno/.test(sub.theme)) kind = 'ember';
    else if (sub.theme === 'snow' || (c.season === 'winter' && sub.realm === 'erdeon' && sub.kind !== 'safe')) kind = 'snow';
    else if (sub.theme === 'desert' && c.phase === 'day') kind = 'sand';
    else if (sub.realm === 'thalassia') kind = 'bubble';
    else if (/crystal|void/.test(sub.theme) || (c.voidNight && c.voidNight.active)) kind = 'spark';
    else if (sub.realm === 'aerion' && (c.phase === 'night' || c.season === 'summer')) kind = 'wind';
    else if (O.env.raining(sub, c)) kind = 'rain';
    else if (c.phase === 'night' && /forest|plains|swamp/.test(sub.theme)) kind = 'firefly';
    if (c.meteor && c.meteor.active && (sub.realm === 'erdeon' || sub.realm === 'aerion') && Math.random() < 0.05) spawn({ t: 'spark', x: cam.x / PX + Math.random() * 30, y: cam.y / PX, vx: -9, vy: 11, life: 1.2, c: '#fff8c0', s: 2, add: 1 });
    if (!kind) return;
    while (weather.length < (kind === 'firefly' ? 24 : 110)) weather.push({ x: Math.random() * VW, y: Math.random() * VH, v: Math.random() });
    weather.forEach(function (w) {
      var z = 0.5 + w.v; // depth: near flakes are bigger and faster
      if (kind === 'snow') { w.y += (16 + w.v * 22) * dt; w.x += Math.sin(st.time + w.v * 6) * 9 * dt; cx.fillStyle = w.v > 0.75 ? '#ffffff' : 'rgba(255,255,255,0.7)'; var sz = w.v > 0.85 ? 3 : w.v > 0.5 ? 2 : 1; cx.fillRect(w.x, w.y, sz, sz); }
      else if (kind === 'rain') { w.y += 300 * z * dt; w.x -= 50 * dt; cx.fillStyle = 'rgba(180,205,255,' + (0.35 + 0.35 * w.v) + ')'; cx.fillRect(w.x, w.y, 1, 4 + 5 * w.v); if (w.y > sy(mapRef.base) - 2 && Math.random() < 0.08) spawn({ x: (w.x + cam.x) / PX, y: mapRef.base - 0.05, vx: (Math.random() - 0.5) * 2, vy: -2, g: 14, life: 0.2, c: '#c0d8ff', s: 1 }); }
      else if (kind === 'sand') { w.x -= (110 + w.v * 120) * dt; w.y += Math.sin(st.time * 2 + w.v) * 14 * dt; cx.fillStyle = 'rgba(230,200,140,' + (0.3 + 0.4 * w.v) + ')'; cx.fillRect(w.x, w.y, 3, 1); }
      else if (kind === 'bubble') { w.y -= (14 + w.v * 20) * dt; w.x += Math.sin(st.time * 2 + w.v * 7) * 6 * dt; var br = w.v > 0.88 ? 5 : w.v > 0.55 ? 3 : 1, bx = Math.round(w.x), b0 = Math.round(w.y); cx.fillStyle = 'rgba(200,238,252,' + (0.25 + 0.35 * w.v) + ')'; if (br === 1) cx.fillRect(bx, b0, 1, 1); else { cx.fillRect(bx + 1, b0, br - 2, 1); cx.fillRect(bx + 1, b0 + br - 1, br - 2, 1); cx.fillRect(bx, b0 + 1, 1, br - 2); cx.fillRect(bx + br - 1, b0 + 1, 1, br - 2); if (br > 3) { cx.fillStyle = '#ffffff'; cx.fillRect(bx + 1, b0 + 1, 1, 1); } } }
      else if (kind === 'ember') { w.y -= (20 + w.v * 14) * dt; w.x += Math.sin(st.time * 3 + w.v * 9) * 12 * dt; cx.globalCompositeOperation = 'lighter'; cx.fillStyle = w.v > 0.5 ? '#ffb040' : '#ff6020'; cx.fillRect(w.x, w.y, w.v > 0.8 ? 2 : 1, w.v > 0.8 ? 2 : 1); cx.globalCompositeOperation = 'source-over'; }
      else if (kind === 'spark') { cx.globalCompositeOperation = 'lighter'; cx.fillStyle = 'rgba(230,160,255,' + (0.3 + 0.7 * Math.abs(Math.sin(st.time * 2 + w.v * 9))) + ')'; cx.fillRect(w.x, w.y, 1 + (w.v > 0.8 ? 1 : 0), 1 + (w.v > 0.8 ? 1 : 0)); cx.globalCompositeOperation = 'source-over'; }
      else if (kind === 'wind') { w.x += (180 + w.v * 120) * dt; cx.fillStyle = 'rgba(255,255,255,' + (0.2 + 0.25 * w.v) + ')'; cx.fillRect(w.x, w.y, 9 + 6 * w.v, 1); }
      else if (kind === 'firefly') { w.x += Math.sin(st.time * 0.8 + w.v * 9) * 10 * dt; w.y += Math.cos(st.time * 0.6 + w.v * 7) * 8 * dt; var on = Math.max(0, Math.sin(st.time * 2.2 + w.v * 13)); if (on > 0.05) { cx.globalCompositeOperation = 'lighter'; cx.globalAlpha = on; cx.drawImage(S.glow('#d8ff80', 7), Math.round(w.x) - 7, Math.round(w.y) - 7); cx.fillStyle = '#f8ffc0'; cx.fillRect(Math.round(w.x), Math.round(w.y), 2, 2); cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over'; } }
      if (w.y > VH) w.y = -2; if (w.y < -4) w.y = VH; if (w.x < -14) w.x = VW + 5; if (w.x > VW + 14) w.x = -5;
    });
  }

  function toScreen(x, y) { return { x: sx(x), y: sy(y) }; }
  function toWorld(px, py) { return { x: (px + cam.x) / PX, y: (py + cam.y) / PX }; }
  var api = { init: init, resize: resize, setMap: setMap, draw: draw, ready: ready, title: title, burst: burst, slash: slash, ring: ring, text: text, impact: impact, toScreen: toScreen, toWorld: toWorld,
    hit: hit, kill: kill, tele: tele, muzzle: muzzle, petHit: petHit, act: act, shake: shake, punch: punch, ink: ink, cutin: cutin, skillcut: skillcut, dust: dust, shk: shk, cam: cam, setQuality: setQuality, quality: function () { return quality; },
    PRIMER_COL: PRIMER_COL, EL_COL: EL_COL, VW: VW, VH: VH, PX: PX, fxAlpha: 1, ground: function (x, y) { return mapRef ? mapRef.surfBelow(x, y) : y; } };
  return api;
})();
