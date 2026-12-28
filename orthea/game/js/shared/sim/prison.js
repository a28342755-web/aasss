// Inside the prisons (prison system plan): the four hand-made maps, doors that open and shut, what a warder sees, and how the three ranks of warders fight.
// The rules around it (sentences, labour, escape) are in server/prison.js. A closed door is a layer of stone over the map (map.extra), so the page and the server agree on it.
var O = globalThis.O || (globalThis.O = {});

O.gaol = (function () {
  var T = O.DATA.T, R = T.prison, S = R.sight, AT = O.DATA.prisons;
  var SOLID = 1, PLAT = 2, LADDER = 3, AIR = 0;
  var TAN = Math.tan(S.half * Math.PI / 180);

  // Everything is stone until a plan cuts it. Rooms have names the rules know: yard (outside, open to all), visit (visitors), custody (cells and workplace),
  // solo (the lonely cell), hall, watch, store, vault, court (warders only), back (outside, behind it), pipe (under the floor).
  // Doors: cell, check, gate, store, vault, breach (the weak outer wall), bars (in the pipe). Hatches join a floor and the pipe under it.
  var PLAN = {
    // harbour rock: two storeys side by side, a sewer beneath that ends at the quay
    r7_p: { w: 176, h: 39, base: 33, cut: function (d) {
      d.room('yard', 1, 0, 27, 32); d.room('visit', 31, 17, 46, 23); d.air(28, 20, 30, 23);
      d.steps([[12, 14, 31], [15, 17, 29], [18, 20, 27], [21, 23, 25], [24, 27, 24]]); d.rope(26, 24, 32);
      d.room('custody', 31, 26, 66, 32); d.room('solo', 49, 19, 54, 23);
      d.room('hall', 69, 26, 110, 32); d.room('watch', 58, 17, 88, 23); d.shaft(84, 87, 24, 25, 32);
      d.room('store', 91, 17, 106, 23); d.room('vault', 109, 17, 121, 23);
      d.room('court', 113, 26, 140, 32); d.air(125, 15, 140, 25); d.room('back', 144, 0, 174, 32);
      d.door('breach', 28, 29, 30, 32); d.door('cell', 67, 28, 68, 32); d.door('check', 111, 28, 112, 32); d.door('gate', 141, 28, 143, 32);
      d.door('store', 89, 19, 90, 23); d.door('vault', 107, 19, 108, 23);
      d.room('pipe', 38, 35, 76, 36); d.room('pipe', 79, 35, 152, 36); d.door('bars', 77, 35, 78, 36);
      d.hole(150, 152, 33, 36);
      d.hatch('drain', 40, 33, 40, 37); d.hatch('manhole', 74, 33, 72, 37); d.hatch('old', 98, 33, 98, 37); d.hatch('end', 134, 33, 134, 37);
      d.covers(33, [78, 91, 104, 118, 131, 148, 156]); d.covers(24, [64, 74, 96, 102]);
      d.steps([[80, 83, 29], [94, 99, 29], [120, 124, 29], [133, 136, 29]]);
      d.posts([[34, 60, 33], [71, 88, 33], [92, 109, 33], [60, 80, 24], [114, 127, 33], [126, 139, 33], [146, 164, 33]]); d.night([[6, 15, 33], [15, 25, 33]]);
      d.squads([[70, 33], [109, 33], [139, 33], [60, 24], [87, 24], [120, 24]]); d.boss(119, 24, 138, 33);
      d.folk({ chief: [38, 24], bent: [63, 33], fence: [9, 33], lost: [33, 33] });
      d.nodes({ gaolwork: [56, 33], gaolwindow: [36, 33], gaollever: [62, 24], gaolkeys: [70, 24], gaollocker: [99, 24], gaolvault: [116, 24], gaolwall: [27, 33], gaolboat: [162, 33] });
      d.way(3, 33, 'back'); d.way(172, 33, 'far'); d.start(5, 33, 45, 33, 51, 24);
    } },
    // a dead mine that goes down: visitors on top, the workings at the bottom, an old shaft back up into the dark
    r11_p: { w: 150, h: 53, base: 44, cut: function (d) {
      d.room('yard', 1, 4, 30, 13); d.room('visit', 34, 7, 56, 13); d.air(31, 10, 33, 13);
      d.room('custody', 6, 35, 50, 43); d.steps([[14, 17, 42], [18, 22, 40], [14, 17, 38]]); d.rope(19, 35, 39);
      d.room('hall', 54, 35, 100, 43); d.room('solo', 94, 22, 99, 27);
      d.room('watch', 60, 20, 89, 27); d.shaft(86, 89, 28, 34, 43); d.room('store', 41, 20, 56, 27); d.room('vault', 22, 20, 36, 27);
      d.room('court', 104, 35, 116, 43); d.room('back', 120, 3, 147, 43);
      d.door('breach', 18, 14, 20, 34, 19); d.door('cell', 51, 39, 53, 43); d.door('check', 101, 39, 103, 43); d.door('gate', 117, 39, 119, 43);
      d.door('store', 57, 23, 59, 27); d.door('vault', 37, 23, 40, 27);
      d.room('pipe', 9, 47, 56, 48); d.room('pipe', 60, 47, 126, 48); d.door('bars', 57, 47, 59, 48);
      d.hole(123, 125, 44, 48);
      d.hatch('drain', 11, 44, 11, 49); d.hatch('manhole', 58, 44, 54, 49); d.hatch('old', 78, 44, 78, 49); d.hatch('end', 110, 44, 110, 49);
      d.covers(44, [62, 71, 82, 95, 108, 128]); d.covers(28, [66, 77, 45, 52, 30]);
      d.steps([[64, 69, 40], [73, 77, 42], [79, 84, 40], [90, 95, 40]]);
      // the way up: ledges with a ladder at every second end
      d.steps([[120, 133, 38], [124, 147, 32], [120, 140, 26], [126, 147, 20], [120, 140, 14], [130, 147, 8]]);
      d.rope(122, 38, 43); d.rope(128, 32, 37); d.rope(138, 26, 31); d.rope(127, 20, 25); d.rope(139, 14, 19); d.rope(131, 8, 13);
      d.posts([[25, 47, 44], [56, 76, 44], [79, 99, 44], [62, 84, 28], [105, 115, 44], [121, 140, 44]]); d.night([[4, 13, 14], [16, 28, 14]]);
      d.squads([[56, 44], [99, 44], [115, 44], [62, 28], [84, 28], [43, 28]]); d.boss(33, 28, 112, 44);
      d.folk({ chief: [42, 14], bent: [47, 44], fence: [24, 14] });
      d.nodes({ gaolwork: [32, 44], gaolwindow: [9, 44], gaollever: [80, 28], gaolkeys: [70, 28], gaollocker: [48, 28], gaolvault: [27, 28], gaolwall: [19, 14], gaolscrawl: [39, 44], gaolsecret: [145, 44] });
      d.way(3, 14, 'back'); d.way(144, 8, 'far'); d.start(5, 14, 28, 44, 96, 28);
    } },
    // a tower alone in the sky: cells at the top, a quay for cloud ships halfway, nothing at all below that
    r19_p: { w: 112, h: 88, base: 78, sky: 1, cut: function (d) {
      d.open(1, 0, 27, 77); d.open(28, 0, 75, 7); d.open(76, 0, 110, 65); d.open(98, 66, 110, 87); d.open(76, 73, 110, 87);
      d.name('yard', 1, 0, 27, 77); d.name('back', 76, 40, 110, 87);
      d.room('visit', 37, 73, 66, 77); d.air(28, 74, 36, 77);
      d.room('custody', 37, 21, 61, 29); d.room('solo', 46, 12, 51, 17); d.room('hall', 64, 21, 72, 29);
      d.room('hall', 37, 33, 72, 41);
      d.room('watch', 37, 45, 49, 53); d.room('store', 52, 45, 61, 53); d.room('vault', 64, 45, 72, 53);
      d.room('hall', 37, 57, 50, 65); d.room('court', 53, 57, 72, 65); d.shaft(67, 70, 30, 32, 41); d.shaft(40, 43, 42, 44, 53); d.shaft(45, 48, 54, 56, 65);
      d.door('cell', 62, 25, 63, 29); d.door('store', 50, 49, 51, 53); d.door('vault', 62, 49, 63, 53); d.door('check', 51, 61, 52, 65); d.door('gate', 73, 61, 75, 65);
      d.door('breach', 28, 26, 36, 29); d.steps([[22, 27, 30]]); d.rope(24, 30, 77);
      d.room('pipe', 30, 34, 32, 44); d.room('pipe', 30, 47, 32, 69); d.room('pipe', 33, 68, 90, 69); d.door('bars', 30, 45, 32, 46, 31);
      d.rope(31, 34, 69); d.steps([[30, 30, 42], [32, 32, 42], [30, 30, 57], [32, 32, 57]]); d.hole(87, 89, 66, 69);
      d.hatch('drain', 40, 30, 31, 42); d.hatch('manhole', 38, 42, 30, 42); d.hatch('old', 42, 66, 42, 70); d.hatch('end', 69, 66, 69, 70);
      d.covers(42, [47, 56, 66]); d.covers(54, [39, 57]); d.covers(66, [44, 57, 66, 79, 86]);
      d.steps([[49, 53, 38], [58, 62, 38], [59, 63, 62], [68, 71, 62]]);
      d.posts([[39, 58, 30], [38, 54, 42], [55, 71, 42], [38, 48, 54], [54, 71, 66], [77, 94, 66]]); d.night([[4, 13, 78], [14, 26, 78]]);
      d.squads([[38, 42], [71, 42], [65, 30], [49, 54], [54, 66], [71, 66]]); d.boss(68, 54, 70, 66);
      d.folk({ chief: [46, 78], bent: [57, 30], fence: [11, 78], lost: [38, 30] });
      d.nodes({ gaolwork: [49, 30], gaolwindow: [43, 30], gaollever: [38, 54], gaolkeys: [42, 54], gaollocker: [56, 54], gaolvault: [68, 54], gaolwall: [27, 30], gaolballoon: [19, 78], gaolrail: [96, 66] });
      d.way(3, 78, 'back'); d.start(5, 78, 46, 30, 48, 18);
    } },
    // chambers in a sea trench: everyone swims, so rooms are high and doors matter more than floors
    r22_p: { w: 142, h: 52, base: 45, cut: function (d) {
      d.room('yard', 1, 0, 26, 23); d.room('visit', 30, 16, 48, 23); d.air(27, 20, 29, 23);
      d.room('custody', 8, 36, 44, 44); d.room('solo', 32, 28, 37, 33);
      d.room('hall', 47, 34, 84, 44); d.room('watch', 52, 20, 74, 28); d.shaft(54, 57, 29, 33, 33);
      d.room('store', 77, 20, 89, 28); d.room('vault', 92, 20, 105, 28); d.room('court', 87, 34, 108, 44); d.room('back', 112, 0, 140, 44);
      d.door('breach', 12, 24, 14, 35); d.door('cell', 45, 40, 46, 44); d.door('check', 85, 40, 86, 44); d.door('gate', 109, 40, 111, 44);
      d.door('store', 75, 24, 76, 28); d.door('vault', 90, 24, 91, 28);
      d.room('pipe', 9, 47, 50, 48); d.room('pipe', 53, 47, 120, 48); d.door('bars', 51, 47, 52, 48);
      d.hole(118, 120, 45, 48);
      d.hatch('drain', 18, 45, 18, 49); d.hatch('manhole', 50, 45, 48, 49); d.hatch('old', 68, 45, 68, 49); d.hatch('end', 102, 45, 102, 49);
      d.covers(45, [56, 64, 74, 81, 92, 100, 116, 126]); d.covers(29, [62, 70, 81, 87]);
      d.posts([[16, 42, 45], [49, 65, 45], [66, 83, 45], [58, 73, 29], [88, 107, 45], [113, 132, 45]]); d.night([[4, 13, 24], [14, 25, 24]]);
      d.squads([[49, 45], [83, 45], [107, 45], [73, 29], [58, 29], [78, 29]]); d.boss(102, 29, 105, 45);
      d.folk({ chief: [37, 24], bent: [41, 45], fence: [16, 24], lost: [11, 45] });
      d.nodes({ gaolwork: [31, 45], gaolwindow: [24, 45], gaollever: [66, 29], gaolkeys: [60, 29], gaollocker: [83, 29], gaolvault: [98, 29], gaolwall: [13, 24], gaolshackle: [72, 29], gaoltide: [128, 45] });
      d.way(3, 24, 'back'); d.way(138, 45, 'far'); d.start(5, 24, 27, 45, 34, 34);
    } }
  };

  // cuts the plan into the tiles of a map (called once by O.mapgen.build) and leaves what the rules need in map.jail
  function lay(map, set) {
    var id = map.id, at = AT[id], x, y, sub = map.sub;
    var J = map.jail = { rooms: [], doors: {}, hatches: {}, covers: [], posts: [], night: [], squads: [], boss: [], start: null, cell: null, solo: null };
    function fill(x0, y0, x1, y1, v) { for (var yy = y0; yy <= y1; yy++) for (var xx = x0; xx <= x1; xx++) set(xx, yy, v); }
    function node(type, nx, ny, key) { map.nodes.push({ id: id + ':' + (key || type), type: type, key: key, x: nx + 0.5, y: ny }); }
    function middle(p) { return { x: p[0] + 0.5, y: p[1] }; }
    for (y = 0; y < map.h; y++) for (x = 0; x < map.w; x++) set(x, y, SOLID);
    var d = {
      air: function (a, b, c, e) { fill(a, b, c, e, AIR); },
      open: function (a, b, c, e) { fill(a, b, c, e, AIR); },
      name: function (n, a, b, c, e) { J.rooms.push({ n: n, x0: a, y0: b, x1: c + 1, y1: e + 1, sky: 1 }); },
      room: function (n, a, b, c, e) { fill(a, b, c, e, AIR); J.rooms.push({ n: n, x0: a, y0: b, x1: c + 1, y1: e + 1 }); },
      steps: function (l) { l.forEach(function (p) { fill(p[0], p[2], p[1], p[2], PLAT); map.platforms.push([p[0], p[1], p[2]]); }); },
      rope: function (a, b, c) { for (var yy = b; yy <= c; yy++) set(a, yy, yy === b && map.get(a, yy) === PLAT ? PLAT : LADDER); },
      // a way between two storeys: planks over the opening, a ladder down to the floor below
      shaft: function (a, b, top, low, foot) { fill(a, top, b, low, AIR); if (!map.water) { fill(a, top, b, top, PLAT); for (var yy = top + 1; yy <= foot; yy++) set(a + 1, yy, LADDER); } },
      hole: function (a, b, top, foot) { fill(a, top, b, foot, AIR); if (!map.water) { fill(a, top, b, top, PLAT); for (var yy = top + 1; yy <= foot; yy++) set(a + 1, yy, LADDER); } },
      door: function (n, a, b, c, e, rope) { fill(a, b, c, e, AIR); if (rope) for (var yy = b; yy <= e; yy++) set(rope, yy, LADDER); if (rope && n === 'breach') fill(a, b, c, b, PLAT); J.doors[n] = { x0: a, y0: b, x1: c, y1: e }; if (!/breach|bars/.test(n)) node('gaollock', (a + c) / 2, e + 1, n); else if (n === 'bars') node('gaolbars', rope || a - 1, rope ? b : e + 1, n); }, // across a shaft one stands on them, in a pipe one stands before them
      hatch: function (n, a, b, c, e) { J.hatches[n] = [{ x: a + 0.5, y: b }, { x: c + 0.5, y: e }]; node(n === 'drain' ? 'gaoldrain' : 'gaolhatch', a, b, n); node('gaolhatch', c, e, n + '2'); },
      covers: function (fy, l) { l.forEach(function (cx) { J.covers.push({ x: cx + 1, y: fy, w: 2 }); if (!map.water) { fill(cx, fy - 2, cx + 1, fy - 2, PLAT); map.platforms.push([cx, cx + 1, fy - 2]); } }); },
      posts: function (l) { J.posts = l; }, night: function (l) { J.night = l; }, squads: function (l) { J.squads = l.map(middle); },
      boss: function (a, b, c, e) { J.boss = [middle([a, b]), middle([c, e])]; },
      folk: function (o) { for (var r in o) map.npcs.push({ id: 'n_' + id + '_' + r, x: o[r][0] + 0.5, y: o[r][1] }); },
      nodes: function (o) { for (var t in o) node(t, o[t][0], o[t][1]); },
      way: function (a, b, to) { var s = to === 'back' ? AT[id].back : AT[id].far; map.portals.push({ x: a + 0.5, y: b, to: s, side: to === 'back' ? 'gate' : null, label: placeName(s), out: to }); },
      start: function (a, b, c, e, f, g) { map.entry = middle([a, b]); J.cell = middle([c, e]); J.solo = middle([f, g]); }
    };
    PLAN[id].cut(d);
    sub.note = at.note;
    doors(map, null);
  }
  function placeName(id) { return O.DATA.world.subregions.filter(function (s) { return s.id === id; })[0].name; }
  // open: {door: anything} or a list of names; what is not in it is shut
  function doors(map, open) {
    var e = {}, is = {}, k, x, y, D;
    if (open && open.forEach) open.forEach(function (n) { is[n] = 1; }); else is = open || {};
    for (k in map.jail.doors) { if (is[k]) continue; D = map.jail.doors[k]; for (y = D.y0; y <= D.y1; y++) for (x = D.x0; x <= D.x1; x++) e[y * map.w + x] = SOLID; }
    map.extra = e;
  }
  function room(map, x, y) { // the room a body's feet are in
    var l = map.jail.rooms, i, r;
    for (i = 0; i < l.length; i++) { r = l[i]; if (x >= r.x0 && x < r.x1 && y > r.y0 && y <= r.y1 + 0.05) return r.n; }
    for (var k in map.jail.doors) { r = map.jail.doors[k]; if (x >= r.x0 && x < r.x1 + 1 && y > r.y0 && y <= r.y1 + 1.05) return 'door:' + k; }
    return null;
  }
  function within(map, b) { // the door a body stands in, be it only with a shoulder: shut on it, the stone would push it up to the next storey
    for (var i = -1; i < 2; i += 2) { var r = room(map, b.x + i * 0.3, b.y); if (r && r.indexOf('door:') === 0) return r.slice(5); }
    return null;
  }

  // ---------------- what a warder sees ----------------
  function covered(map, a) { return Math.abs(a.vx || 0) < 0.8 && map.jail.covers.some(function (c) { return Math.abs(a.x - c.x) <= c.w / 2 + 0.25 && Math.abs(a.y - c.y) < 0.6; }); }
  function clear(map, x0, y0, x1, y1) { // nothing of stone between two points
    var n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) / 0.4), i;
    for (i = 1; i < n; i++) if (map.get(Math.floor(x0 + (x1 - x0) * i / n), Math.floor(y0 + (y1 - y0) * i / n)) === SOLID) return false;
    return true;
  }
  function eye(m) { return m.y - Math.min(m.h * 0.8, 2.2); }
  function reach(m, keen) { return S.range * (m.warder === 1 ? 1 : 1.4) * (keen || 1); }
  // search: they are looking for someone and check behind things too
  function sees(map, m, a, keen, search) {
    var dx = a.x - m.x, y1 = a.y - 0.9, y0 = eye(m), dy = y1 - y0, d = Math.sqrt(dx * dx + dy * dy), near = d < S.near;
    if (d > reach(m, keen)) return false;
    if (covered(map, a) && !(search && near)) return false;
    if (!near && (dx * m.facing <= 0 || d > 2.1 && Math.abs(dy) > Math.abs(dx) * TAN)) return false; // nobody stands under their nose unseen
    return clear(map, m.x, y0, a.x, y1);
  }

  // ---------------- how they walk and fight (called by shared/sim/instance.js for monsters with m.warder) ----------------
  function pace(m) { return m.hunt ? [0, 0.88, 0.95, 0.8][m.warder] : 0.3; }
  // the beat: from one end to the other, a look around at each end
  function walk(inst, m, input) {
    var now = inst.time, b = m.beat, look = m.lookAt;
    if (look != null) { // something was heard: go and see
      if (Math.abs(m.x - look) < 0.8 || now > m.lookUntil) { if (now > m.lookUntil) m.lookAt = null; else if (now > (m.turnAt || 0)) { m.facing *= -1; m.turnAt = now + 1; } return; }
      input.right = look > m.x; input.left = look < m.x; input.move *= 2; m.facing = input.right ? 1 : -1; return;
    }
    if (m.away > now) b = [m.x, m.x]; // called off (server/prison.js)
    if (m.waitUntil > now) return;
    if (m.x <= b[0] && m.patrolDir < 0 || m.x >= b[1] && m.patrolDir > 0) { m.patrolDir *= -1; m.waitUntil = now + 1.6; return; }
    input.right = m.patrolDir > 0; input.left = m.patrolDir < 0; m.facing = m.patrolDir;
  }
  // what they do, in turn. kind: how the page already shows such a blow, big: with the rank's strong blow
  var SEQ = { 1: ['basic', 'basic', 'club'], 2: ['basic', 'rush', 'snare', 'basic', 'net'], 3: ['basic', 'doom', 'bind', 'basic', 'rally', 'doom'] };
  var MOVE = { basic: { kind: 'basic', t: 0.5, mult: 1 }, club: { kind: 'strong', t: 0.9, mult: 1, big: 1, status: { key: '기절', dur: 1 } }, rush: { kind: 'strong', t: 0.8, mult: 0.7, big: 1 },
    snare: { kind: 'proj', t: 0.7, mult: 0.6 }, net: { kind: 'aoe', t: 1.1, mult: 0.4, r: 3 }, doom: { kind: 'strong', t: 1.1, mult: 1, big: 1, pen: 0.5 }, bind: { kind: 'aoe', t: 1.4, mult: 0.5, r: 9 }, rally: { kind: 'basic', t: 0.8, mult: 0 } };
  function choose(inst, m, near) {
    var l = SEQ[m.warder], g = near ? l[m.nextPattern++ % l.length] : m.warder === 2 ? 'snare' : 'bind', M = MOVE[g];
    return { g: g, kind: M.kind, at: inst.time + M.t, mult: M.mult * (M.big ? m.strongMul : 1), r: M.r || 0, status: M.status, pen: M.pen };
  }
  // true: done here. Plain blows, the stunning club and the blow through armour are ordinary blows and go on in executeMonsterAttack
  function run(inst, m, w) {
    var C = O.combat, map = inst.map, t = inst.avatars[m.target], x = m.x, f = m.facing, n = 0, id, a, d;
    if (w.g === 'rush') { // shield first, as far as a wall lets them
      d = Math.min(7, t ? Math.abs(t.x - m.x) + 1 : 7);
      while (n < d && map.get(Math.floor(x + f * (m.pw / 2 + 0.35)), Math.floor(m.y - 0.6)) !== SOLID) { x += f * 0.3; n += 0.3; }
      for (id in inst.avatars) { a = inst.avatars[id]; if (!a.dead && (a.x - m.x) * f > -0.5 && Math.abs(a.x - m.x) <= n + m.w / 2 + 0.5 && Math.abs(a.y - m.y) < 2.2) C.hitPlayer(inst, m, a, { mult: w.mult, kind: 'strong', kb: 4 }); }
      m.x = x; inst.emit({ t: 'fx', k: 'slam', x: x, y: m.y, r: 2, sp: m.species });
    } else if (w.g === 'snare') {
      d = t ? Math.atan2(t.y - 0.9 - (m.y - m.h * 0.6), t.x - x) : f > 0 ? 0 : Math.PI;
      inst.projectiles.push({ id: 'p' + (inst.seq++), team: 'm', owner: m.id, x: x + f * 0.6, y: m.y - m.h * 0.6, vx: Math.cos(d) * 12, vy: Math.sin(d) * 12, range: 14, traveled: 0, mult: w.mult, r: 0.35, sp: m.species, big: 0, status: { key: '속박', dur: 2.5 } });
    } else if (w.g === 'net' || w.g === 'bind') { // the net falls on whoever is hunted, the barrier spreads around the governor
      var c = w.g === 'net' && t ? t : m;
      for (id in inst.avatars) { a = inst.avatars[id]; if (!a.dead && Math.abs(a.x - c.x) <= w.r && Math.abs(a.y - c.y) <= 3 && C.hitPlayer(inst, m, a, { mult: w.mult, kind: 'aoe', status: { key: '속박', dur: w.g === 'net' ? 1.6 : 2.2 } }) && w.g === 'net') a.muteUntil = inst.time + 4; }
      inst.emit({ t: 'fx', k: 'slam', x: c.x, y: c.y, r: w.r, sp: m.species });
    } else if (w.g === 'rally') {
      inst.monsters.forEach(function (o) { if (o.warder && !o.dead && o !== m && Math.abs(o.x - m.x) < 24) { o.raidBuff = 1.3; o.rallyUntil = inst.time + 10; inst.emit({ t: 'fx', k: 'mark', x: o.x, y: o.y - o.h - 0.3, txt: '돌격!' }); } });
    } else return false;
    return true;
  }
  return { PLAN: PLAN, lay: lay, doors: doors, room: room, within: within, covered: covered, clear: clear, sees: sees, reach: reach, eye: eye, pace: pace, walk: walk, choose: choose, run: run };
})();
