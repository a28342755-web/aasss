// Deterministic side-scrolling tile maps for every sub-region (client and server build identical maps from the id).
var O = globalThis.O || (globalThis.O = {});

O.mapgen = (function () {
  var W = O.DATA.world, U = O.util;
  var subById = U.byId(W.subregions), regById = U.byId(W.regions), npcById = U.byId(W.npcs);
  var AIR = 0, SOLID = 1, PLAT = 2, LADDER = 3, HAZARD = 5;
  var cache = {};

  // theme -> gathering node types (+ special collectibles placed by name below)
  var THEME_NODES = {
    plains: ['herb', 'tree', 'fish', 'stone'], forest: ['tree', 'herb', 'mushroom'], snow: ['ore', 'ice', 'fish'], desert: ['ore', 'cactus', 'stone'],
    swamp: ['herb', 'mushroom', 'fish'], volcano: ['ore', 'obsidian'], coast: ['fish', 'shell', 'tree'], mountain: ['ore', 'stone', 'herb'],
    cave: ['ore', 'stone', 'mushroom'], crystal: ['crystal', 'ore'], dwarf: ['ore', 'scrap', 'stone'], necro: ['bone', 'herb'], abyss: ['fish', 'pearl'],
    inferno: ['obsidian', 'ore'], void: ['voidshard'], sky: ['herb', 'cloud'], cloud: ['tree', 'cloud', 'herb'], wind: ['windcrystal', 'ore'],
    city: [], storm: ['windcrystal'], coral: ['coral', 'seaweed', 'pearl'], seacity: ['pearl'], seaforest: ['seaweed', 'coral'],
    seamount: ['ore', 'coral'], deep: ['pearl', 'voidshard']
  };
  var SPECIAL_NODES = {
    '아그로스 평초원': ['fossil', 'livestock_wild'], '페트라 암석지대': ['fossil', 'stone', 'stone'], '크리오스 빙하': ['fossil'],
    '영겁의 결정동굴': ['rune', 'rune'], '고대 해양제국 렐리아 유적': ['rune', 'relic'], '세리아 농장지대': ['farmplot', 'farmplot', 'farmplot', 'livestock'],
    '혼(Horn) 목초지': ['livestock', 'livestock', 'livestock'], '아스트라꽃밭': ['scenic', 'herb'], '루미에 무지개 계곡': ['scenic'], '펠라고론 폭포': ['scenic'],
    '크리스탈리스 얼음호수': ['scenic', 'fish'], '루미노아 발광림': ['scenic'], '드라코스 봉우리': ['scenic'], '고대 에테리움 유적': ['relic', 'relic'],
    '나그람 폐허': ['relic', 'shadow'], '카르케스 수몰촌': ['shadow', 'debris'], '드워마르 왕궁 폐허': ['relic'], '님페아 성소': ['relic', 'score'],
    '환영술사의 노래굴': ['score'], '에코 협곡': ['score'], '실바니아 고대 성소': ['score', 'clue'], '파도의 인도자 등대': ['score'],
    '뒤틀린 시공간의 틈새': ['clue', 'anomaly'], '아페이론의 공허 구덩이': ['clue'], '칠흑의 무저갱': ['clue'], '공허의 부속': ['clue'],
    '침묵의 묘역': ['memory', 'memory'], '언데드(Tomb) 구역': ['memory'], '에우노스 마을': ['docs', 'stage'], '드워마르 수도': ['docs', 'stage'],
    '아스트라이아 수도': ['docs', 'stage'], '대현자의 관측소': ['docs', 'telescope'], '팔루스 늪지': ['debris'], '스티기아 수로': ['debris'],
    '칼데라 평원': ['fire'], '피로스 용암강': ['fire'], '끓어오르는 용암 늪': ['fire'], '에테르 절벽': ['acro'], '스트라토스 부유절벽': ['acro'],
    '마스터포지 공방지구': ['scrap', 'scrap'], '메탈론 대광산': ['ore', 'ore'], '오르티스 거목지대': ['tree', 'tree'], '케라스 고목림': ['tree', 'sapling'],
    '아에테르 수목원': ['herb', 'tree'], '실바 해저정원': ['seaweed', 'coral'], '아메티스 수정림': ['crystal', 'crystal'], '아주리아 진주해역': ['pearl', 'pearl'],
    '포르투스 항구': ['tradegoods'], '네레이온 항구': ['tradegoods'], '아르카디움 지하시장': ['gamble'], '심해 진주 상업지구': ['tradegoods'],
    '스노우리아 마을': ['stage'], '넵투누스 수도': ['stage', 'docs'], '아우라 마을': ['stage'], '펠피노스 해저촌': ['stage'], '라피스 동굴촌': ['stage']
  };
  var FORGE_TOWNS = { '에우노스 마을': 1, '스노우리아 마을': 1, '드워마르 수도': 1, '넵투누스 수도': 1, '아우라 마을': 1 };
  var AUCTION_TOWNS = { '에우노스 마을': 1, '드워마르 수도': 1, '아스트라이아 수도': 1, '넵투누스 수도': 1 };

  function regionChain(sub) { return regById[sub.region].subregions; }
  function hubOf(region) {
    var subs = region.subregions.map(function (id) { return subById[id]; });
    if (region.realm === 'katabra') return subs[subs.length - 1].id;
    var safe = subs.filter(function (s) { return s.kind === 'safe'; })[0];
    return (safe || subs[0]).id;
  }
  function linksFor(sub) {
    var out = [];
    W.links.forEach(function (l) {
      var A = regById[l[0]], B = regById[l[1]];
      if (hubOf(A) === sub.id) out.push({ to: B.subregions[0], label: B.name });
      if (B.subregions[0] === sub.id) out.push({ to: hubOf(A), label: A.name });
    });
    W.transports.forEach(function (t) {
      if (t.from === sub.id) out.push({ to: t.to, label: t.name + ' (' + t.fee + ' Or)', transport: t.id, fee: t.fee });
      if (t.to === sub.id) out.push({ to: t.from, label: t.name + ' 귀환 (' + t.fee + ' Or)', transport: t.id, fee: t.fee });
    });
    return out;
  }

  function build(subId) {
    if (cache[subId]) return cache[subId];
    var sub = subById[subId], reg = regById[sub.region];
    var r = U.rng(U.hash(subId) ^ 0x9e3779b9);
    var safe = sub.kind === 'safe', arena = sub.kind === 'boss' || sub.kind === 'raid';
    var sky = sub.realm === 'aerion' && !safe, water = sub.realm === 'thalassia', cave = sub.realm === 'katabra';
    var jail = sub.kind === 'prison' && O.gaol.PLAN[subId]; // laid out by hand (shared/sim/prison.js)
    if (jail) { sky = !!jail.sky; cave = false; }
    var w = jail ? jail.w : safe ? 96 : arena ? (sub.kind === 'raid' ? 84 : 72) : sub.kind === 'dungeon' ? 130 : 150 + Math.floor(r() * 50);
    var h = jail ? jail.h : safe || arena ? 30 : 38;
    var tiles = new Uint8Array(w * h);
    function set(x, y, v) { if (x >= 0 && y >= 0 && x < w && y < h) tiles[y * w + x] = v; }
    var map = null; // map.extra: tiles laid over it for a while (the last boss's footholds)
    function get(x, y) { return x < 0 || x >= w ? SOLID : y < 0 ? AIR : y >= h ? (sky ? AIR : SOLID) : map && map.extra && map.extra[y * w + x] || tiles[y * w + x]; }
    var base = jail ? jail.base : h - 5;
    if (jail) {
      map = { id: subId, sub: sub, region: reg, w: w, h: h, tiles: tiles, sky: sky, water: water, cave: false, safe: false, arena: false, spawns: [], npcs: [], stations: [], nodes: [], portals: [],
        platforms: [], islands: [], hazards: [], base: base, get: get, surfAt: surfAt, surfBelow: surfBelow };
      O.gaol.lay(map, set);
      return (cache[subId] = map);
    }
    var ground = new Int16Array(w);
    var g = 0;
    for (var x = 0; x < w; x++) {
      if (!safe && !arena && x > 6 && x < w - 6 && r() < 0.06) g = U.clamp(g + (r() < 0.5 ? -1 : 1), -3, 2);
      ground[x] = base - g;
    }
    var islands = [];
    if (sky) {
      // floating islands over the void (Aerion); edges always have a landing island
      var cx = 0;
      while (cx < w) {
        var len = cx === 0 ? 14 : 10 + Math.floor(r() * 18);
        var top = base - Math.floor(r() * 4);
        islands.push([cx, Math.min(w - 1, cx + len), top]);
        cx += len + (cx + len >= w - 14 ? 0 : 3 + Math.floor(r() * 4));
        if (w - cx < 16) { islands.push([cx, w - 1, base]); break; }
      }
      islands.forEach(function (isl) {
        for (var x2 = isl[0]; x2 <= isl[1]; x2++) for (var y2 = isl[2]; y2 < Math.min(h, isl[2] + 3 + ((x2 * 7) % 3)); y2++) set(x2, y2, SOLID);
        for (var x3 = isl[0]; x3 <= isl[1]; x3++) ground[x3] = isl[2];
      });
      for (var x4 = 0; x4 < w; x4++) if (!islands.some(function (i) { return x4 >= i[0] && x4 <= i[1]; })) ground[x4] = h + 5;
    } else {
      for (var x5 = 0; x5 < w; x5++) for (var y5 = ground[x5]; y5 < h; y5++) set(x5, y5, SOLID);
    }
    if (cave) { // ceiling with stalactites
      for (var x6 = 0; x6 < w; x6++) { var ch = 2 + ((U.hash(subId + x6) % 3) === 0 ? 2 : 0); for (var y6 = 0; y6 < ch; y6++) set(x6, y6, SOLID); }
    }
    // side walls
    for (var y7 = 0; y7 < h; y7++) { set(0, y7, SOLID); set(w - 1, y7, SOLID); }
    // hazards (lava pools) in volcanic themes
    var hazards = [];
    if (/volcano|inferno/.test(sub.theme) && !safe) {
      for (var k = 0; k < 3; k++) {
        var hx = 20 + Math.floor(r() * (w - 40)), hl = 3 + Math.floor(r() * 3);
        for (var x8 = hx; x8 < hx + hl; x8++) { set(x8, ground[x8], HAZARD); }
        hazards.push([hx, hl]);
      }
    }
    // platform layers + ropes
    var platforms = [];
    if (!safe) {
      var layers = arena ? 2 : 4;
      for (var L = 1; L <= layers; L++) {
        var px = 4 + Math.floor(r() * 6);
        while (px < w - 8) {
          var plen = 6 + Math.floor(r() * 12), py = base - 4 * L - (L > 2 ? Math.floor(r() * 2) : 0);
          if (py < (cave ? 6 : 3)) break;
          for (var x9 = px; x9 < Math.min(w - 2, px + plen); x9++) if (get(x9, py) === AIR) set(x9, py, PLAT);
          platforms.push([px, Math.min(w - 3, px + plen - 1), py]);
          // rope from platform down to the surface below
          var rx = px + 1 + Math.floor(r() * Math.max(1, plen - 2));
          var yy = py + 1;
          while (yy < h && get(rx, yy) === AIR) { set(rx, yy, LADDER); yy++; }
          px += plen + 4 + Math.floor(r() * 10);
        }
        // small jumpable steps (2 tiles) near the ground
        if (L === 1) for (var sx = 10; sx < w - 10; sx += 18 + Math.floor(r() * 10)) {
          var sy = ground[sx] - 2; if (sy > 4) for (var x10 = sx; x10 < sx + 4; x10++) if (get(x10, sy) === AIR) set(x10, sy, PLAT);
        }
      }
    }
    // surfaces where things can stand
    function surfaces() {
      var list = [];
      for (var y = 1; y < h; y++) for (var x = 2; x < w - 2; x++) {
        var t = get(x, y);
        if ((t === SOLID || t === PLAT) && get(x, y - 1) === AIR && get(x, y - 2) !== SOLID) list.push([x + 0.5, y]);
      }
      return list;
    }
    var surf = surfaces();
    function surfAt(xm) { // ground surface (lowest solid top) at column; NPCs, stations, portals and entries stand here
      var x = Math.floor(xm);
      for (var y = h - 1; y > 0; y--) { var t = get(x, y); if ((t === SOLID || t === HAZARD) && get(x, y - 1) !== SOLID && get(x, y - 1) !== HAZARD) return y; }
      for (var y2 = 1; y2 < h; y2++) { var t2 = get(x, y2); if ((t2 === SOLID || t2 === PLAT) && get(x, y2 - 1) === AIR) return y2; }
      return base;
    }
    function surfBelow(xm, ym) { // first standable surface at or below ym (falling drops)
      var x = Math.floor(xm);
      for (var y = Math.max(1, Math.floor(ym)); y < h; y++) { var t = get(x, y); if ((t === SOLID || t === PLAT || t === HAZARD) && get(x, y - 1) !== SOLID) return y; }
      return surfAt(xm);
    }
    // monsters
    var spawns = [];
    var mons = sub.monsters.slice();
    if (mons.length) {
      var count = arena ? 1 : sub.grade === 3 ? 3 + Math.floor(r() * 2) : sub.grade === 2 ? 8 + Math.floor(r() * 3) : 12 + Math.floor(r() * 4);
      if (arena) {
        spawns.push({ x: w * 0.65, y: surfAt(w * 0.65), species: mons[0], grade: sub.grade, boss: true });
      } else {
        var cands = surf.filter(function (p) { return p[0] > 12 && p[0] < w - 12; });
        for (var i = 0; i < count && cands.length; i++) {
          var p = cands[Math.floor((i + 0.5) / count * cands.length + (r() - 0.5) * 6) % cands.length] || cands[0];
          spawns.push({ x: p[0], y: p[1], species: mons[i % mons.length], grade: sub.grade });
        }
      }
    }
    // NPCs and stations along the ground
    var npcs = [], stations = [];
    var spot = 10;
    function placeOnGround(xm) { return { x: xm, y: surfAt(xm) }; }
    sub.npcs.forEach(function (nid, i) {
      var xm = safe ? 14 + i * (w - 30) / Math.max(1, sub.npcs.length) : 7 + i * 3.5;
      var p = placeOnGround(xm); npcs.push({ id: nid, x: p.x, y: p.y });
    });
    if (safe) {
      var st = ['inn', 'shop', 'bank', 'board', 'altar', 'workbench'];
      if (FORGE_TOWNS[sub.name]) st.push('forge');
      if (AUCTION_TOWNS[sub.name]) st.push('auction');
      st.push('house');
      st.forEach(function (type, i) { var p = placeOnGround(10 + i * (w - 20) / st.length + 4); stations.push({ type: type, x: p.x, y: p.y }); });
    } else if (sub.kind === 'field') {
      var pw = placeOnGround(w * 0.5); stations.push({ type: 'campfire', x: pw.x, y: pw.y });
    }
    // gathering nodes
    var nodes = [];
    var types = (THEME_NODES[sub.theme] || []).slice();
    var special = SPECIAL_NODES[sub.name] || [];
    var nn = safe ? 0 : arena ? 1 : 7;
    var nc = surf.filter(function (p) { return p[0] > 5 && p[0] < w - 5; });
    for (var j = 0; j < nn && nc.length && types.length; j++) {
      var q = nc[Math.floor(r() * nc.length)];
      nodes.push({ id: subId + ':n' + j, type: types[j % types.length], x: q[0], y: q[1] });
    }
    special.forEach(function (t, j) {
      var q = safe ? placeOnGround(20 + j * 9 + 3) : (function () { var c = nc[Math.floor(r() * nc.length)] || [w / 2, base]; return { x: c[0], y: c[1] }; })();
      nodes.push({ id: subId + ':s' + j, type: t, x: q.x, y: q.y });
    });
    // portals: chain edges + region gates + transports
    var portals = [];
    var chain = regionChain(sub), idx = chain.indexOf(subId);
    if (idx > 0) portals.push({ x: 2.5, y: surfAt(2.5), to: chain[idx - 1], side: 'right', label: subById[chain[idx - 1]].name });
    if (idx < chain.length - 1) portals.push({ x: w - 3.5, y: surfAt(w - 3.5), to: chain[idx + 1], side: 'left', label: subById[chain[idx + 1]].name });
    linksFor(sub).forEach(function (lk, i) {
      var xm = safe ? w * 0.5 + (i - 1) * 7 : w * 0.25 + i * 6;
      var p = placeOnGround(xm);
      portals.push({ x: p.x, y: p.y, to: lk.to, side: 'gate', label: lk.label, transport: lk.transport, fee: lk.fee, gate: true });
    });
    // 평판 Stage 2(신뢰): 비밀 통로(허브 → 심층) / 안전지대 숏컷(심층 → 허브)
    var hub = hubOf(reg), hi = chain.indexOf(hub), deep = chain.filter(function (id) { return !/boss|raid/.test(subById[id].kind) && id !== hub; }).pop();
    if (subId === hub && deep && Math.abs(chain.indexOf(deep) - hi) >= 2) { var sp = placeOnGround(w * 0.82); portals.push({ x: sp.x, y: sp.y, to: deep, side: 'gate', label: '비밀 통로 → ' + subById[deep].name, secret: true, gate: true }); }
    if (!safe && subId !== hub && hi >= 0 && Math.abs(idx - hi) >= 2) { var bp = placeOnGround(w * 0.62); portals.push({ x: bp.x, y: bp.y, to: hub, side: 'gate', label: '안전지대 숏컷 → ' + subById[hub].name, secret: true, back: true, gate: true }); }
    Object.keys(O.DATA.prisons).forEach(function (id) { // the gate of this land's prison stands where there is most room for it
      if (O.DATA.prisons[id].back !== subId) return;
      var taken = portals.concat(npcs, stations, nodes), best = 0, far = -1;
      for (var gx = 8.5; gx < w - 8; gx++) {
        var gap = taken.reduce(function (m, o) { return Math.min(m, Math.abs(o.x - gx)); }, 99);
        if (gap > far && get(Math.floor(gx), surfAt(gx)) !== HAZARD) { far = gap; best = gx; }
      }
      var gp = placeOnGround(best); portals.push({ x: gp.x, y: gp.y, to: id, side: 'gate', label: O.DATA.prisons[id].name, gate: true });
    });
    var entry = { x: idx > 0 ? 5 : w * 0.3, y: surfAt(idx > 0 ? 5 : w * 0.3) };
    map = { id: subId, sub: sub, region: reg, w: w, h: h, tiles: tiles, sky: sky, water: water, cave: cave, safe: safe, arena: arena,
      spawns: spawns, npcs: npcs, stations: stations, nodes: nodes, portals: portals, entry: entry, platforms: platforms, islands: islands,
      hazards: hazards, base: base, get: get, surfAt: surfAt, surfBelow: surfBelow };
    cache[subId] = map;
    return map;
  }
  function entryFor(map, side) {
    if (side === 'left') return { x: 5, y: map.surfAt(5) - 0.01 };
    if (side === 'right') return { x: map.w - 6, y: map.surfAt(map.w - 6) - 0.01 };
    if (side && side.gate) return { x: side.x, y: side.y };
    return { x: map.entry.x, y: map.entry.y - 0.01 };
  }
  return { build: build, entryFor: entryFor, AIR: AIR, SOLID: SOLID, PLAT: PLAT, LADDER: LADDER, HAZARD: HAZARD, hubOf: hubOf };
})();
