// Map backgrounds at run time. The scene of a place (client/scenery.js) is painted and coloured in a Web Worker, kept as
// one canvas per layer and drawn with parallax under a dithered sky with sun, moon, stars and drifting clouds. What moves
// (water, fire, smoke, mills, flags, fish, storms ...) is drawn right after its own layer, so nearer layers cover it.
// Two dark strips of near plants, rocks or dripstone frame the view. Without workers the same steps run on the main
// thread, one a frame. The ground of the map and what stands on it come from the same painters and the same worker.
var O = globalThis.O || (globalThis.O = {});

O.backdrop = (function () {
  var K = O.scenery, S = O.sprites, VW = 720, VH = 405, GL = 285, PI2 = Math.PI * 2;
  var sin = Math.sin, cos = Math.cos, abs = Math.abs, min = Math.min, max = Math.max, fl = Math.floor, rd = Math.round, sqrt = Math.sqrt;
  var cur = null, next = null, E = null, want = null, asked = '', job = 0, worker = null, steps = [], prop = {}, skyCv = null, skyKey = '', cx = null, bolt = { at: 6, t0: -9 }, motes = [], put = null;

  // ---------------- painting: this function runs in the worker (as source text), or here when there is none ----------------
  function studio(K, U, send) {
    var kept = {}, order = [];
    function keep(k, f) { if (!kept[k]) { kept[k] = f(); order.push(k); if (order.length > 15) delete kept[order.shift()]; } return kept[k]; } // the last five places stay painted, so walking back and forth costs nothing
    function scene(id) {
      return keep(id, function () {
        var s = K.paint(id), r = U.rng(U.hash('sky' + id)), Q = s.layers.slice();
        s.clouds = s.cloud === 0 || K.AIR[s.climate].under ? [] : K.clouds(r, s.cloud || {}); s.edges = K.edges(s.climate, r); s.parts = Q.concat(s.clouds, s.edges);
        s.meta = JSON.parse(JSON.stringify(s, function (k, v) { return k === 'px' || k === 'parts' ? undefined : v; }));
        return s;
      });
    }
    function paint(q, s, i) { // part i of a scene in the light q.E; the near strips stand in the shade
      var Y = s.parts[i], e = q.E, j, d;
      if (i >= s.parts.length - 2) { d = {}; for (j in e) d[j] = e[j]; j = /cloud|sky|city/.test(s.climate) ? 0.6 : 0.35; d.amb = e.amb.map(function (v) { return v * j; }); d.sun = e.sun.map(function (v) { return v * j; }); d.lamp = 0; e = d; }
      send({ job: q.job, i: i, meta: i ? 0 : s.meta, w: Y.w, h: Y.h, px: K.colour(Y, e, new Uint32Array(Y.w * Y.h)).buffer });
    }
    function earth(q, k) { // the ground of a map, or what stands on it ('dress'), in plain daylight: the light map of the world tints both
      var Y = keep(q.id + k, function () { return K[k](q.map) || {}; });
      if (q.E) send({ job: q.job, k: k, act: Y.act, w: Y.w, h: Y.h, oy: Y.oy, px: Y.px && K.colour(Y, K.DAY, new Uint32Array(Y.w * Y.h)).buffer });
    }
    return function (q) { // a job as a list of steps: the ground first, for the feet need it, then the scene, then the props. Without a light (q.E) it only paints ahead
      var list = []; if (q.map) list.push(function () { earth(q, 'ground'); });
      list.push(function () { var s = scene(q.id), i; if (q.E) for (i = s.parts.length - 1; i >= 0; i--) list.unshift(paint.bind(null, q, s, i)); });
      if (q.map) list.push(function () { earth(q, 'dress'); });
      return list;
    };
  }
  function start() {
    worker = false; var plan = studio(K, O.util, got); steps.go = function (q) { steps.list = q.E ? plan(q) : []; };
    try {
      var src = 'var U={rng:' + O.util.rng + ',hash:' + O.util.hash + '},O={util:U},K=(' + O.sceneryMaker + ')(),jobs=[],on=0,plan=(' + studio + ')(K,U,function(m){postMessage(m,m.px?[m.px]:[]);});' +
        'function go(){while(jobs[0]&&!jobs[0].length)jobs.shift();if(!jobs[0]){on=0;return;}jobs[0].shift()();setTimeout(go,0);}' + // one step a time, so a newer wish can overtake
        'onmessage=function(e){if(e.data.E)jobs=[];jobs.push(plan(e.data));if(!on){on=1;setTimeout(go,0);}};';
      var w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
      w.onmessage = function (e) { got(e.data); }; w.onerror = function (e) { if (e.preventDefault) e.preventDefault(); worker = false; w.terminate(); if (want) ask(want); }; // blocked or broken: paint here instead
      worker = w;
    } catch (e) { worker = false; }
  }
  function lay(id) { // what the painter of the ground must know about a map; taken: what needs room around it
    var m = O.mapgen.build(id); return { id: id, theme: m.sub.theme, safe: m.safe, sky: m.sky, w: m.w, h: m.h, tiles: m.tiles, islands: m.islands, taken: m.portals.concat(m.npcs, m.nodes, [m.entry]).map(function (p) { return p.x; }), stations: m.stations.map(function (p) { return [p.type, p.x, p.y]; }), water: m.water, jail: m.jail && { rooms: m.jail.rooms, doors: m.jail.doors, covers: m.jail.covers, at: m.portals.concat(m.npcs, m.nodes).map(function (p) { return [p.x, p.y]; }), wall: m.nodes.filter(function (n) { return /window|drain|lever|keys|locker|vault|scrawl|shackle/.test(n.type); }).map(function (p) { return [p.x, p.y]; }) } }; // wall: what hangs where a bay would be furnished
  }
  function ask(id) { asked = id + E.key; var q = { id: id, E: E, job: ++job, map: put ? lay(id) : 0 }; if (worker) worker.postMessage(q); else steps.go(q); }
  function got(m) { // one coloured part; a new place only shows once all of it is there
    if (m.job !== job) return;
    if (m.k) { if (m.px) put(m, new ImageData(new Uint8ClampedArray(m.px), m.w, m.h)); if (m.k === 'dress') put = null; return; }
    if (m.meta && !(cur && cur.id === m.meta.id)) { next = m.meta; next.parts = next.layers.concat(next.clouds, next.edges); next.t0 = -1; }
    var s = next || cur; if (!s) return;
    var Y = s.parts[m.i], c = Y.cv; if (!c) { c = Y.cv = document.createElement('canvas'); c.width = m.w; c.height = m.h; }
    c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(m.px), m.w, m.h), 0, 0);
    if (next && m.i === s.parts.length - 1) { cur = next; next = null; motes = []; }
  }
  var CLIM = { plains: 'open', forest: 'wood', mountain: 'alp', seaforest: 'seawood', gaol: 'coast', gaolmine: 'dwarf', gaolsky: 'city', gaolsea: 'seamount' };
  function open(sub, near, stage) { // enter a place; stage(part, picture) takes the ground and the props of its map. The places next to it are painted ahead
    if (worker === null) start();
    if (want !== sub.id || stage) { if (want !== sub.id) { cur = null; prop = {}; } next = null; asked = ''; job++; want = sub.id; put = stage || null; } // job++: a late picture of the last visit must not land on this one, so a half painted one starts again
    steps.near = near || [];
  }

  // ---------------- small helpers ----------------
  function css(c) { return 'rgb(' + rd(min(255, c[0])) + ',' + rd(min(255, c[1])) + ',' + rd(min(255, c[2])) + ')'; }
  function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function hash(a, b) { var h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function mat(m, Y) { return (Y && Y.tone && Y.tone[m]) || K.MAT[m] || K.MAT.foam; }
  function hue(m, Y) { var D = mat(m, Y); return D.e || D.n || D.c || D; }
  function col(m, s, Y) { var h = Y ? Y.haze : 0, k = E.key + m + s + h; return prop[k] || (prop[k] = css(mix(K.shade(mat(m, Y), s, E), E.haze, h))); } // a painter's colour in this light, at this depth
  function R(x, y, w, h, c) { cx.fillStyle = c; cx.fillRect(rd(x), rd(y), max(1, rd(w)), max(1, rd(h))); }
  function halo(c, r, x, y, a) { if (a < 0.03) return; r = max(4, rd(r / 4) * 4); var g = S.glow(c, r); cx.globalCompositeOperation = 'lighter'; cx.globalAlpha = min(1, a); cx.drawImage(g, rd(x - r), rd(y - r)); cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over'; }
  function kept(key, w, h, f) { // a small picture painted once (animation frames, discs, bows of light)
    if (prop[key]) return prop[key]; var c = document.createElement('canvas'); c.width = rd(w); c.height = rd(h); f(c.getContext('2d'), c.width, c.height); return (prop[key] = c);
  }
  function crisp(g, w, h) { var d = g.getImageData(0, 0, w, h), a = d.data; for (var i = 3; i < a.length; i += 4) a[i] = a[i] > 110 ? 255 : 0; g.putImageData(d, 0, 0); } // no soft edges
  function dots(key, w, h, f) { return kept(key, w, h, function (g) { var d = g.createImageData(w, h), B = K.BAYER; for (var y = 0, i = 0; y < h; y++) for (var x = 0; x < w; x++, i += 4) { var c = f(x, y); if (!c) continue; d.data[i] = c[0]; d.data[i + 1] = c[1]; d.data[i + 2] = c[2]; d.data[i + 3] = c[3] * 255 > (B[(y & 3) << 2 | x & 3] + 0.5) * 16 ? 255 : 0; } g.putImageData(d, 0, 0); }); } // alpha becomes a dither pattern

  // ---------------- sky ----------------
  function sky() { // three colours in dithered steps
    if (skyKey === E.key) return; skyKey = E.key;
    if (!skyCv) { skyCv = document.createElement('canvas'); skyCv.width = VW; skyCv.height = VH; }
    var g = skyCv.getContext('2d'), d = g.createImageData(VW, VH), p = new Uint32Array(d.data.buffer), pal = [], q, x, y;
    for (q = 0; q <= 31; q++) { var t = min(1, q / 30), c = t < 0.5 ? mix(E.top, E.mid, t * 2) : mix(E.mid, E.hor, t * 2 - 1); pal.push((0xff000000 | rd(min(255, c[2])) << 16 | rd(min(255, c[1])) << 8 | rd(min(255, c[0]))) >>> 0); }
    for (y = 0; y < VH; y++) { t = min(1, y / 290) * 30; for (x = 0; x < VW; x++) p[y * VW + x] = pal[min(31, fl(t + K.BAYER[(y & 3) << 2 | x & 3] / 16))]; }
    g.putImageData(d, 0, 0);
  }
  function ball(R0, body, edge, spots) { return dots('ball' + R0 + body + edge, R0 * 6, R0 * 6, function (x, y) { // a disc with a dithered glow around it
    var dx = x - R0 * 3 + 0.5, dy = y - R0 * 3 + 0.5, d = sqrt(dx * dx + dy * dy); if (d < R0) { var l = -(dx + dy) / R0, b = S.rgb(body), e = S.rgb(edge), k = 0.5 - l * 0.34; if (spots) spots.forEach(function (s) { if (Math.hypot(dx - s[0] * R0, dy - s[1] * R0) < s[2] * R0) k += 0.42; }); return mix(b, e, max(0, min(1, k))).concat(1); }
    var a = Math.pow(max(0, 1 - (d - R0) / (R0 * 2)), 2.4) * 0.55; return S.rgb(body).concat(a); }); }
  function heavens(st, camx, under) {
    var c = st.clock || {}, ph = c.phase || 'day', p = c.phaseProgress === undefined ? 0.5 : c.phaseProgress, t = st.time, i, x, y, dk = E.dark, b;
    if (under) return;
    if (dk > 0.15) {
      b = dots('milky', VW, 250, function (x, y) { var u = (x * 0.42 + y) / 250 - 1.0, n = hash(x >> 3, y >> 2) * 0.4 + hash(x >> 5, y >> 4) * 0.6, a = max(0, 1 - abs(u + (n - 0.5) * 0.5) * 3.4) * 0.17 * (0.4 + n); return [150 + n * 60, 160 + n * 30, 230, a]; });
      cx.globalAlpha = dk * 0.6; cx.drawImage(b, 0, 0); cx.globalAlpha = 1;
      for (i = 0; i < 130; i++) { var tw = 0.45 + 0.55 * abs(sin(t * (0.5 + hash(i, 3)) + i * 1.7)), big = i % 17 === 0; cx.globalAlpha = dk * tw * (0.4 + 0.6 * hash(i, 5)); x = fl(hash(i, 1) * VW); y = fl(Math.pow(hash(i, 2), 1.4) * 230); cx.fillStyle = i % 7 ? '#dfe8f4' : i % 2 ? '#9fc8ff' : '#ffdcb0'; cx.fillRect(x, y, 1, 1); if (big) { cx.fillRect(x - 1, y, 3, 1); cx.fillRect(x, y - 1, 1, 3); } } cx.globalAlpha = 1;
    }
    if (cur && cur.aurora && dk > 0.4) aurora(t, dk);
    if (/volcano|storm/.test(cur.climate)) return; // nothing shines through ash or thunderheads
    if (c.meteor && c.meteor.active) for (i = 0; i < 7; i++) { // a shower of falling stars
      var per = 1.2 + hash(i, 21) * 1.8, n = t / per + hash(i, 22), k = i + fl(n) * 11, u = (n - fl(n)) / 0.36, len = 24 + hash(k, 25) * 34, d; if (u >= 1) continue;
      for (var q = 0; q < len; q += 2) { d = u * 150 - q; if (d < 0) break; cx.globalAlpha = (1 - q / len) * sin(u * 3.14); cx.fillStyle = q < 6 ? '#ffffff' : '#bcd8ff'; cx.fillRect(rd(60 + hash(k, 23) * VW - d * 0.87), rd(4 + hash(k, 24) * 100 + d * 0.5), 2, q ? 1 : 2); } cx.globalAlpha = 1;
    }
    if (c.eclipse && c.eclipse.active) { b = ball(24, '#c01a14', '#300808'); halo('#ff3020', 96, 250, 74, 0.8); cx.drawImage(b, 250 - 72, 74 - 72); return; }
    if (ph !== 'night') { y = ph === 'day' ? 66 : ph === 'dawn' ? 250 - 184 * sqrt(p) : 66 + 190 * p * p; b = ph === 'day' ? ball(13, '#fff8dc', '#ffeeb0') : ball(17, '#ffe2a0', '#ff9a5a'); halo(ph === 'day' ? '#fff0c0' : '#ff9a50', ph === 'day' ? 84 : 130, 250, y, (1 - dk) * (ph === 'day' ? 0.5 : 0.8)); if (dk < 0.96) { cx.globalAlpha = min(1, 2.2 - dk * 2.2); cx.drawImage(b, rd(250 - b.width / 2), rd(y - b.height / 2)); cx.globalAlpha = 1; } }
    if (dk > 0.5) { y = ph === 'night' ? 70 : 70 + 90 * (1 - dk) * 2; b = ball(20, '#eef3f8', '#9fb0cc', [[-0.3, -0.2, 0.26], [0.34, 0.28, 0.2], [0.12, -0.5, 0.13], [-0.2, 0.46, 0.14], [0.5, -0.22, 0.1]]); halo('#9fc0ff', 120, 262, y, 0.55 * (dk - 0.5) * 2); cx.globalAlpha = min(1, (dk - 0.5) * 3); cx.drawImage(b, rd(262 - b.width / 2), rd(y - b.height / 2)); cx.globalAlpha = 1; }
  }
  function aurora(t, a) { // three hanging curtains of light
    cx.globalCompositeOperation = 'lighter';
    [['#5affb0', 70, 0.011, 0.23], ['#58c8ff', 44, 0.008, 0.17], ['#b478ff', 100, 0.014, 0.12]].forEach(function (q, n) {
      var b = kept('au' + n, 1, 96, function (g) { var G = g.createLinearGradient(0, 0, 0, 96); G.addColorStop(0, S.rgba(q[0], 0)); G.addColorStop(0.7, S.rgba(q[0], 0.9)); G.addColorStop(1, S.rgba(q[0], 0)); g.fillStyle = G; g.fillRect(0, 0, 1, 96); });
      for (var x = 0; x < VW; x += 4) { var u = x * q[2] + n * 2 + t * 0.05, f = sin(u) + 0.5 * sin(u * 2.3 + t * 0.11), h = 60 + 34 * sin(u * 1.7 + 1), s = 0.55 + 0.45 * sin(x * 0.11 + t * (0.7 + n * 0.2)) * sin(x * 0.031 - t * 0.3); cx.globalAlpha = a * q[3] * max(0.1, s); cx.drawImage(b, x, rd(q[1] + f * 22 - h * 0.5), 4, rd(h)); }
    }); cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over';
  }
  function drift(st, camx) { // clouds, each place with its own set and spacing
    var L = cur.clouds, r = O.util.rng(O.util.hash('drift' + cur.id)); if (!L.length) return;
    for (var i = 0; i < 9; i++) { var Y = L[i % L.length]; if (!Y.cv) return; var w = Y.w, sp = 1.2 + r() * 2.4 + (w < 170 ? 1.4 : 0), x0 = (i + r() * 0.8) * (VW + 520) / 9, y = 14 + r() * (w > 190 ? 64 : 130), span = VW + 520, x = (((x0 + st.time * sp - camx * 0.02) % span) + span) % span - 330; cx.drawImage(Y.cv, rd(x), rd(y)); }
  }
  function wings(x, y, s, f, c) { // a gliding or beating bird, three pixels wide or a whole hawk
    var u = f > 0.4 ? -1 : f < -0.4 ? 1 : 0; cx.fillStyle = c; for (var i = 1; i <= s; i++) { var d = i > s * 0.6 ? 2 : 1, yy = rd(u * i * 0.55 - (u ? 0 : i > s * 0.5 ? 1 : 0)); cx.fillRect(rd(x) - i, rd(y) + yy, 1, d === 2 || s < 4 ? 1 : 2); cx.fillRect(rd(x) + i, rd(y) + yy, 1, d === 2 || s < 4 ? 1 : 2); } cx.fillRect(rd(x), rd(y), 1, 2); if (s > 5) { cx.fillRect(rd(x) - 1, rd(y) - 1, 3, 3); cx.fillRect(rd(x), rd(y) + 2, 1, 3); }
  }
  function flock(st, camx) {
    var t = st.time, i, g = cur.gulls || 0, e = cur.eagles || 0, dark = css(mix([52, 54, 78], E.haze, 0.45));
    if (E.dark < 0.7 && !cur.storm) for (i = 0; i < 9; i++) { var row = fl((i + 1) / 2), side = i & 1 ? 1 : -1, x = ((t * 15 - camx * 0.05) % (VW + 500)) - 200 - row * 13; wings(x, 84 + side * row * 5 + sin(t * 0.7) * 6, 3, sin(t * 8 - row * 0.7), dark); }
    for (i = 0; i < g; i++) { x = (((i * 197 + t * (11 + i * 3) - camx * 0.09) % (VW + 120)) + VW + 120) % (VW + 120) - 60; wings(x, 70 + (i * 53) % 90 + sin(t * 0.9 + i * 2) * 14, 5, sin(t * (i % 3 ? 5 : 1.3) + i), css(mix([246, 250, 255], E.haze, 0.2))); }
    for (i = 0; i < e; i++) { x = 330 + i * 150 + cos(t * 0.24 + i * 2.4) * (90 + i * 20) - camx * 0.06 % 60; wings(x, 74 + i * 26 + sin(t * 0.24 + i * 2.4) * 22, 9, sin(t * 0.8 + i) > 0.9 ? sin(t * 9) : 0, dark); }
  }

  // ---------------- what moves inside a layer; (x, y) is the item's place on screen ----------------
  var FIRE = { fire: ['#ff7a24', '#ffb440', '#fff0b0'], lava: ['#ff5a1a', '#ff9a30', '#ffe08a'], glowb: ['#3a90ff', '#7fd8ff', '#eafcff'], glowg: ['#3fcf6a', '#a4ff9a', '#f2ffe8'], glowr: ['#d02038', '#ff5a5a', '#ffd8c8'], glowp: ['#9a3ce0', '#dc8cff', '#fbe8ff'], glowy: ['#ffa030', '#ffe08a', '#fffbe0'] };
  function flame(x, y, w, h, t, f) { for (var k = 0; k < 3; k++) { var W = w * [1, 0.66, 0.32][k], H = h * [1, 0.7, 0.4][k] * (0.86 + 0.16 * sin(t * 11 + x + k)); cx.fillStyle = f[k]; for (var j = 0; j < H; j++) { var q = j / H, ww = max(1, W * (1 - q * q) * (0.86 + 0.2 * sin(j * 0.9 - t * 13 + x))), o = sin(j * 0.45 - t * 9 + x * 0.7) * q * w * 0.28; cx.fillRect(rd(x - ww / 2 + o), rd(y - j), rd(ww), 1); } } }
  function puff(x, y, r, c, a) { if (a < 0.03) return; r = max(2, rd(r)); var b = dots('puff' + r + c, r * 2, r * 2, function (i, j) { var dx = i - r + 0.5, dy = j - r + 0.5, d = sqrt(dx * dx + dy * dy) / r, k = S.rgb(c); if (d > 0.9 + 0.12 * sin(Math.atan2(dy, dx) * 5 + r)) return 0; return (dx + dy < -r * 0.3 ? mix(k, [255, 255, 255], 0.16) : dx + dy > r * 0.5 ? mix(k, [20, 16, 34], 0.2) : k).concat(1); }); cx.globalAlpha = min(1, a); cx.drawImage(b, rd(x - r), rd(y - r)); cx.globalAlpha = 1; }
  function hex(c) { return '#' + ((1 << 24) | rd(min(255, c[0])) << 16 | rd(min(255, c[1])) << 8 | rd(min(255, c[2]))).toString(16).slice(1); }
  function rise(x, y, t, n, h, r0, r1, c, a, lean) { for (var k = 0; k < n; k++) { var p = (t * 0.11 + k / n + x * 0.01) % 1; puff(x + p * p * h * (lean || 0.5) + sin(p * 7 + k) * 3, y - p * h, r0 + (r1 - r0) * p, c, a * min(1, p * 6) * (1 - p)); } }
  function spin(key, r, turns, n, ang, f) { var k = ((fl(ang / (PI2 / turns) * n) % n) + n) % n, z = rd(r * 2 + 6), b = kept(key + k, z, z, function (g) { g.translate(z / 2, z / 2); g.rotate(k / n * PI2 / turns); f(g, r); g.setTransform(1, 0, 0, 1, 0, 0); crisp(g, z, z); }); return b; } // something that turns: frames over one symmetric part of the turn
  function mid(b, x, y) { cx.drawImage(b, rd(x - b.width / 2), rd(y - b.height / 2)); }
  function dash(x, y, w, c, a) { cx.globalAlpha = a; cx.fillStyle = c; cx.fillRect(rd(x), rd(y), rd(w), 1); }

  // sea creatures: silhouettes in three tones, drawn to the right; f = phase of the swimming stroke
  var SWIM = {
    whale: function (g, s, f, c) { var b = sin(f) * s * 0.05; blob(g, [[-0.5, 0.0], [-0.3, -0.13], [0.0, -0.2], [0.34, -0.16], [0.5, -0.04], [0.48, 0.06], [0.3, 0.14], [0.0, 0.14], [-0.28, 0.06]], s, c[1]); g.save(); g.clip(); blob(g, [[-0.5, 0.05], [0.0, 0.06], [0.52, 0.04], [0.5, 0.3], [-0.2, 0.3]], s, c[2]); blob(g, [[-0.4, -0.16], [0.0, -0.3], [0.4, -0.22], [0.4, -0.13], [0.0, -0.15], [-0.3, -0.08]], s, c[0]); g.restore(); path(g, [[-0.48 * s, 0], [-0.66 * s, b - 0.02 * s], [-0.8 * s, b * 2 - 0.1 * s], [-0.72 * s, b * 2], [-0.82 * s, b * 2 + 0.07 * s], [-0.64 * s, b + 0.05 * s], [-0.44 * s, 0.04 * s]], c[1]); path(g, [[0.12 * s, 0.09 * s], [-0.1 * s, 0.24 * s + b], [-0.04 * s, 0.1 * s]], c[0]); g.fillStyle = c[3]; g.fillRect(0.36 * s, -0.03 * s, max(1, s * 0.012), max(1, s * 0.012)); },
    ray: function (g, s, f, c) { var b = sin(f) * s * 0.2; path(g, [[0.34 * s, 0], [0.1 * s, -0.08 * s], [-0.1 * s, -b - 0.3 * s], [-0.16 * s, -0.06 * s], [-0.3 * s, 0], [-0.16 * s, 0.06 * s], [-0.06 * s, b * 0.6 + 0.2 * s], [0.12 * s, 0.07 * s]], c[1]); path(g, [[0.34 * s, 0], [0.1 * s, -0.08 * s], [-0.1 * s, -b - 0.3 * s], [-0.08 * s, -0.04 * s]], c[0]); path(g, [[-0.28 * s, -1], [-0.8 * s, sin(f + 1) * s * 0.06], [-0.28 * s, 1]], c[1]); },
    turtle: function (g, s, f, c) { var b = sin(f) * s * 0.18; path(g, [[0.16 * s, 0.04 * s], [0.1 * s, 0.3 * s + b], [-0.08 * s, 0.4 * s + b], [0.0, 0.06 * s]], c[0]); path(g, [[-0.3 * s, 0.04 * s], [-0.5 * s, 0.2 * s - b * 0.5], [-0.38 * s, 0.02 * s]], c[0]); blob(g, [[-0.42, 0.04], [-0.24, -0.2], [0.06, -0.24], [0.3, -0.06], [0.3, 0.06], [0.0, 0.12]], s, c[1]); blob(g, [[-0.26, -0.1], [-0.12, -0.18], [0.08, -0.18], [0.02, -0.08]], s, c[0]); blob(g, [[0.28, -0.06], [0.44, -0.12], [0.54, -0.04], [0.44, 0.04], [0.28, 0.04]], s, c[2]); },
    squid: function (g, s, f, c) { var k, b = sin(f) * 0.06; for (k = 0; k < 5; k++) path(g, [[-0.1 * s, (k - 2) * 0.05 * s], [-0.5 * s, ((k - 2) * (0.1 + b) + sin(f + k) * 0.03) * s], [-0.86 * s, ((k - 2) * (0.07 + b * 2)) * s], [-0.5 * s, ((k - 2) * (0.1 + b) + 0.03) * s]], c[k & 1]); blob(g, [[-0.14, -0.1], [0.2, -0.15], [0.6, 0], [0.2, 0.15], [-0.14, 0.1]], s, c[1]); path(g, [[0.36 * s, -0.08 * s], [0.5 * s, -0.22 * s], [0.66 * s, 0], [0.5 * s, 0.22 * s], [0.36 * s, 0.08 * s]], c[0]); g.fillStyle = c[3]; g.fillRect(-0.04 * s, -0.04 * s, s * 0.06, s * 0.06); },
    seal: function (g, s, f, c) { var b = sin(f) * s * 0.08; blob(g, [[-0.5, 0.06], [-0.2, -0.12], [0.2, -0.16], [0.36, -0.22], [0.52, -0.14], [0.5, -0.04], [0.26, 0.08], [-0.1, 0.12]], s, c[1]); path(g, [[-0.46 * s, 0.04 * s], [-0.72 * s, b], [-0.66 * s, b + 0.12 * s], [-0.42 * s, 0.1 * s]], c[0]); path(g, [[0.12 * s, 0.05 * s], [-0.04 * s, 0.26 * s + b], [0.0, 0.06 * s]], c[0]); g.fillStyle = c[3]; g.fillRect(0.44 * s, -0.13 * s, 2, 2); },
    plesio: function (g, s, f, c) { var b = sin(f) * s * 0.12; path(g, [[0.1 * s, 0.06 * s], [-0.02 * s, 0.34 * s + b], [-0.1 * s, 0.06 * s]], c[0]); path(g, [[-0.26 * s, 0.05 * s], [-0.42 * s, 0.26 * s - b], [-0.36 * s, 0.03 * s]], c[0]); blob(g, [[-0.62, 0.02], [-0.3, -0.12], [0.04, -0.15], [0.26, -0.1], [0.5, -0.26], [0.68, -0.3], [0.8, -0.24], [0.7, -0.19], [0.54, -0.17], [0.28, 0.04], [0.0, 0.12], [-0.3, 0.09]], s, c[1]); blob(g, [[-0.3, -0.06], [0.0, -0.12], [0.2, -0.08], [0.0, -0.03]], s, c[0]); g.fillStyle = c[3]; g.fillRect(0.7 * s, -0.27 * s, 2, 2); },
    horse: function (g, s, f, c) { var b = sin(f) * 0.03; blob(g, [[0.36, -0.42], [0.2, -0.44], [0.06, -0.52], [-0.1, -0.44], [-0.14, -0.2], [-0.24, 0.02], [-0.18, 0.24], [-0.02, 0.42 + b], [0.12, 0.44], [0.16, 0.34], [0.04, 0.34], [0.04, 0.2], [0.12, 0.04], [0.06, -0.16], [0.1, -0.32], [0.36, -0.36]], s, c[1]); path(g, [[-0.18 * s, -0.12 * s], [-0.36 * s, -0.06 * s + b * s], [-0.22 * s, 0.06 * s]], c[0]); g.fillStyle = c[3]; g.fillRect(0.1 * s, -0.42 * s, 2, 2); }
  };
  function path(g, p, c) { g.fillStyle = c; g.beginPath(); p.forEach(function (q, i) { if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); g.closePath(); g.fill(); }
  function blob(g, p, s, c) { var n = p.length, i; g.fillStyle = c; g.beginPath(); for (i = 0; i <= n; i++) { var a = p[i % n], b = p[(i + 1) % n], mx = (a[0] + b[0]) / 2 * s, my = (a[1] + b[1]) / 2 * s; if (i) g.quadraticCurveTo(a[0] * s, a[1] * s, mx, my); else g.moveTo(mx, my); } g.closePath(); g.fill(); }

  var ACT = {
    glow: function (a, x, y, t, Y) { var D = mat(a.m, Y); halo(hue(a.m, Y), a.r, x, y, (D.n ? E.lamp : 1) * (a.k || 1) * (1 - Y.haze * 0.5) * (0.62 + 0.05 * sin(t * 3 + a.x))); },
    fire: function (a, x, y, t, Y) { var s = a.s || 1, f = FIRE[a.m] || FIRE.fire; halo(f[1], 30 * s, x, y - 5 * s, 0.62 + 0.12 * sin(t * 13 + a.x)); flame(x, y, 6 * s, 13 * s, t, f); },
    jet: function (a, x, y, t, Y) { var p = (t * 0.19 + (a.k || 0)) % 1, q = p < 0.12 ? p / 0.12 : p < 0.5 ? 1 : p < 0.62 ? (0.62 - p) / 0.12 : 0, f = FIRE[a.m] || FIRE.fire; if (q <= 0) return halo(f[0], a.w * 2, x, y, 0.4); halo(f[0], a.h * 0.7, x, y - a.h * 0.4 * q, 0.55 * q); flame(x, y, a.w * (0.7 + 0.3 * q), a.h * q, t, f); },
    smoke: function (a, x, y, t, Y) { rise(x, y, t, a.big ? 9 : 6, a.big ? 96 : 56, 3, a.big ? 15 : 9, hex(mix([150, 146, 160], E.haze, 0.35 + Y.haze * 0.5)), 0.5); },
    plume: function (a, x, y, t, Y) { rise(x, y + 2, t * 0.7, 13, 70 + a.r * 5, a.r * 0.5, a.r * 2.1, hex(mix(mix([52, 42, 58], E.haze, 0.3), [255, 110, 40], 0.1)), 0.85, 0.7); halo('#ff7a30', a.r * 2, x, y, 0.5); },
    flag: function (a, x, y, t, Y) { var s = a.s || 1, n = rd(9 * s); for (var i = 0; i < n; i++) { var q = i / n, w = sin(i * 0.55 / s - t * 6 + a.x) * q * 2.2 * s, h = 5 * s * (1 - q * 0.25); R(x + i, y + w, 1, h, col(a.m, cos(i * 0.55 / s - t * 6 + a.x) > 0 ? 5 : 3, Y)); } },
    mill: function (a, x, y, t, Y) { var r = a.r, w = a.wheel, c1 = col('timber', 4, Y), c2 = col(w ? 'timber' : 'cloth3', 5, Y), c3 = col('timber', 2, Y);
      mid(spin('mill' + r + w + Y.haze + E.key, r, w ? 8 : 4, w ? 5 : 14, t * (w ? 0.7 : 0.55), function (g) { var k; if (w) { g.strokeStyle = c1; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, r * 0.86, 0, 7); g.stroke(); g.lineWidth = 2; g.beginPath(); g.arc(0, 0, r * 0.5, 0, 7); g.stroke(); } for (k = 0; k < (w ? 8 : 4); k++) { g.fillStyle = c3; g.fillRect(-1, 0, 2, r); if (w) { g.fillStyle = c2; g.fillRect(-r * 0.16, r * 0.84, r * 0.32, 3); } else { g.fillStyle = c2; g.fillRect(1, r * 0.24, r * 0.2, r * 0.74); g.fillStyle = c1; for (var j = 0; j < 5; j++) g.fillRect(1, r * (0.24 + j * 0.18), r * 0.2, 1); g.fillRect(r * 0.1, r * 0.24, 1, r * 0.74); } g.rotate(PI2 / (w ? 8 : 4)); } g.fillStyle = c3; g.fillRect(-3, -3, 6, 6); }), x, y); if (w) ACT.spray({ x: a.x, w: r }, x, y + r, t, Y); },
    pin: function (a, x, y, t, Y) { var c1 = col(a.m, 5, Y), c2 = col('cloth3', 5, Y), r = max(5, a.r); mid(spin('pin' + rd(r) + a.m + Y.haze + E.key, r, 4, 6, t * (2 + hash(a.x, 1) * 1.4) + a.x, function (g) { for (var k = 0; k < 8; k++) { path(g, [[0, 0], [r, 0], [r * 0.62, r * 0.5]], k & 1 ? c1 : c2); g.rotate(PI2 / 8); } }), x, y); },
    sock: function (a, x, y, t, Y) { for (var i = 0; i < a.s; i++) { var q = i / a.s, w = sin(i * 0.22 - t * 6) * q * 4 + q * 5, h = a.s * (0.34 - 0.17 * q); R(x + i, y + w - h / 2, 1, h, col(fl(q * 5) & 1 ? 'cloth3' : a.m, 5, Y)); R(x + i, y + w + h * 0.2, 1, h * 0.3, col(fl(q * 5) & 1 ? 'cloth3' : a.m, 3, Y)); } },
    fall: function (a, x, y, t, Y, oy) { var h = a.y1 - a.y0, y0 = a.y0 + oy, c = FIRE[a.m] ? FIRE[a.m][2] : col('foam', 7, Y), d = FIRE[a.m] ? FIRE[a.m][1] : col('foam', 5, Y), k = 0; if (h < 4) return;
      for (var i = 0; i < a.w; i += 2, k++) for (var n = 0; n < 2; n++) { var l = 6 + hash(k, n) * 20, v = (60 + hash(n, k) * 60) * (FIRE[a.m] ? 0.3 : 1), p = (t * v + hash(k, n + 7) * (h + l)) % (h + l) - l, a0 = max(0, p), a1 = min(h, p + l); if (a1 > a0) { cx.globalAlpha = 0.3 + 0.4 * hash(k, 9 + n); R(x - a.w / 2 + i, y0 + a0, n ? 1 : 2, a1 - a0, n ? c : d); } } cx.globalAlpha = 1;
      if (a.w > 6 && !FIRE[a.m]) { for (i = 0; i < 5; i++) { p = (t * 0.6 + i / 5) % 1; puff(x + (hash(i, fl(t * 0.6 + i / 5)) - 0.5) * a.w * 1.5, y0 + h - p * 9, 3 + p * (4 + a.w * 0.16), hex(mix([246, 252, 255], E.haze, Y.haze + 0.1)), 0.5 * (1 - p)); } } },
    water: function (a, x, y, t, Y, oy, ox) { var c = FIRE[a.m] ? FIRE[a.m][2] : col('foam', 6, Y), x0 = max(0, a.x0 + ox), x1 = min(VW, a.x1 + ox), h = a.y1 - a.y0; for (var i = fl((x0 - ox) / 36); i * 36 + ox < x1; i++) for (var n = 0; n < 3; n++) { var T = t * 0.45 + hash(i, n) * 9, q = T % 1, id = fl(T), v = hash(i * 7 + n, id), px = ox + i * 36 + v * 36, py = a.y0 + oy + hash(id, i * 5 + n) * h; if (px < x0 || px > x1) continue; dash(px, py, 4 + 14 * (py - a.y0 - oy) / (h + 1) * v + 2, c, sin(q * Math.PI) * 0.6); } cx.globalAlpha = 1;
      if (!FIRE[a.m] && E.dark < 0.98 && !K.AIR[cur.climate].under) for (i = 0; i < 16; i++) { py = a.y0 + oy + i / 16 * h; v = sin(t * 2.2 + i * 2.1); dash(250 - 9 - i + v * 7, py, 12 + i * 1.6 + v * 5, css(mix([255, 244, 214], E.hor, 0.3)), 0.32 * (1 - E.dark)); } cx.globalAlpha = 1; },
    heat: function (a, x, y, t, Y, oy, ox) { ACT.water(a, x, y, t, Y, oy, ox); },
    bubble: function (a, x, y, t, Y) { var c = FIRE[a.m] ? FIRE[a.m][1] : col('foam', 6, Y); for (var i = 0; i < 7; i++) { var p = (t * (0.16 + 0.05 * hash(i, a.x)) + hash(a.x, i)) % 1, r = 1 + fl(hash(i, 3) * 3), px = rd(x + sin(p * 9 + i) * (3 + p * 8)), py = rd(y - p * 130); cx.globalAlpha = 0.75 * (1 - p); cx.fillStyle = c; if (r < 2) cx.fillRect(px, py, 1, 1); else { cx.fillRect(px + 1, py, r, 1); cx.fillRect(px, py + 1, 1, r); cx.fillRect(px + r + 1, py + 1, 1, r); cx.fillRect(px + 1, py + r + 1, r, 1); } } cx.globalAlpha = 1; },
    spray: function (a, x, y, t, Y) { var c = col('foam', 6, Y), p = (t * 0.32 + hash(a.x, 4)) % 1, i; for (i = 0; i < 18; i++) { var q = (p + hash(i, 5) * 0.3) % 1, h = (5 + hash(i, 6) * 16) * min(1.6, a.w / 60 + 0.3); cx.globalAlpha = 0.8 * (1 - q); R(x + (hash(i, a.x) - 0.5) * a.w * (0.7 + q * 0.4), y - sin(q * Math.PI) * h, i % 4 ? 1 : 2, i % 4 ? 1 : 2, c); } for (i = 0; i < 6; i++) dash(x - a.w / 2 + ((i * 0.17 + t * 0.03) % 1) * a.w, y + 2 + i % 3 * 2, a.w * 0.1, c, 0.5); cx.globalAlpha = 1; },
    swirl: function (a, x, y, t, Y) { var c = col('foam', 6, Y); for (var k = 0; k < 90; k++) { var q = 1 - (k / 90 + t * 0.05) % 1, n = k % 5, g = n * PI2 / 5 + (1 - q) * 6 + t * 0.7 / (0.25 + q); cx.globalAlpha = 0.5 * min(1, (1 - q) * 5) * q; R(x + cos(g) * a.rx * q, y + sin(g) * a.ry * q, 3 + 6 * q, 1, c); } cx.globalAlpha = 1; },
    whirl: function (a, x, y, t, Y, oy) { var c = col(a.m, 6, Y), d = col(a.m, 1, Y), h = a.y1 - a.y0; for (var k = 0; k < 90; k++) { var q = hash(k, 1), g = (t * (2.4 + q * 2.6) + hash(k, 2) * PI2) % PI2, w = a.w1 + (a.w0 - a.w1) * Math.pow(1 - q, 2.1), s = cos(g); if (sin(g) < 0) continue; cx.globalAlpha = 0.42 * sin(g); R(x + s * w * 0.96, a.y0 + oy + q * h, 5 + w * 0.13 * sin(g), 1, k % 3 ? c : d); } for (k = 0; k < 12; k++) { q = hash(k, 4); g = t * (1.6 + q) + k; w = a.w1 + (a.w0 - a.w1) * Math.pow(1 - q, 2.1); if (sin(g) > -0.2) R(x + cos(g) * w * 1.25, a.y0 + oy + q * h + sin(g * 2) * 4, 3 + k % 3, 2 + k % 2, col('timber', 2, Y)); } cx.globalAlpha = 1; },
    beam: function (a, x, y, t, Y) { var c = hue(a.m, Y), w = rd(a.r * 2), b = kept('beam' + c + w, w, 1, function (g) { var G = g.createLinearGradient(0, 0, w, 0); G.addColorStop(0, S.rgba(c, 0)); G.addColorStop(0.5, S.rgba(c, 0.9)); G.addColorStop(1, S.rgba(c, 0)); g.fillStyle = G; g.fillRect(0, 0, w, 1); }); cx.globalCompositeOperation = 'lighter'; cx.globalAlpha = 0.34 + 0.08 * sin(t * 2.4); cx.drawImage(b, rd(x - w / 2), -2, w, rd(y) + 2); cx.globalAlpha = 0.5; cx.drawImage(b, rd(x - w / 6), -2, rd(w / 3), rd(y) + 2); for (var i = 0; i < 10; i++) { var p = (t * 0.22 + hash(i, 3)) % 1; cx.globalAlpha = 1 - p; R(x + (hash(i, 8) - 0.5) * w * 0.7, y - p * y, 1, 3, c); } cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over'; },
    beam2: function (a, x, y, t, Y) { var k = K.MAT[a.m].n ? max(0.12, E.lamp) : 1, c = hue(a.m, Y), g = a.d ? 1 : cos(t * 0.45 + a.x), n; cx.globalCompositeOperation = 'lighter'; (a.d ? [a.d] : [1, -1]).forEach(function (s) { n = s * g * a.r; var G = cx.createLinearGradient(x, 0, x + n, 0); G.addColorStop(0, S.rgba(c, 0.34 * k)); G.addColorStop(1, S.rgba(c, 0)); path(cx, [[x, y - 2], [x + n, y - 6 - abs(n) * 0.11], [x + n, y + 6 + abs(n) * 0.11], [x, y + 3]], G); }); cx.globalCompositeOperation = 'source-over'; halo(c, 16 + 20 * abs(1 - abs(g)), x, y, 0.8 * k); },
    ring: function (a, x, y, t, Y) { var c = hue(a.m, Y), n = max(14, rd(a.r * 0.6)), i, g; cx.globalCompositeOperation = 'lighter'; for (i = 0; i < n; i++) { g = i / n * PI2 + t * 0.25; cx.globalAlpha = i % 6 ? 0.55 : 1; R(x + cos(g) * a.r - 1, y + sin(g) * a.r - 1, i % 6 ? 2 : 4, i % 6 ? 1 : 3, c); g = i / n * PI2 - t * 0.4; if (i & 1) { cx.globalAlpha = 0.35; R(x + cos(g) * a.r * 0.86, y + sin(g) * a.r * 0.86, 1, 1, c); } } cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over'; },
    prism: function (a, x, y, t, Y) { cx.globalCompositeOperation = 'lighter'; ['#ff5a5a', '#ffb050', '#fff080', '#80ff9a', '#70c8ff', '#c08aff'].forEach(function (c, i) { var g = 0.18 + i * 0.075 + 0.02 * sin(t * 0.7 + i), d = a.dir || 1, G = cx.createLinearGradient(x, y, x + d * a.r, y); G.addColorStop(0, S.rgba(c, 0.3)); G.addColorStop(1, S.rgba(c, 0)); path(cx, [[x, y], [x + d * a.r, y + a.r * (g - 0.03)], [x + d * a.r, y + a.r * (g + 0.04)]], G); }); cx.globalCompositeOperation = 'source-over'; },
    corona: function (a, x, y, t, Y) { var c = hue(a.m, Y), z = rd(a.r * 4.4), b = kept('cor' + c + z, z, z, function (g) { var G = g.createRadialGradient(z / 2, z / 2, a.r * 0.94, z / 2, z / 2, a.r * 2.2); G.addColorStop(0, S.rgba(c, 0)); G.addColorStop(0.04, S.rgba(c, 0.85)); G.addColorStop(0.3, S.rgba(c, 0.28)); G.addColorStop(1, S.rgba(c, 0)); g.fillStyle = G; g.fillRect(0, 0, z, z); }); cx.globalCompositeOperation = 'lighter'; cx.globalAlpha = 0.8 + 0.12 * sin(t * 1.7); mid(b, x, y); for (var i = 0; i < 18; i++) { var g = i / 18 * PI2 + t * 0.06, l = a.r * (1.12 + 0.3 * abs(sin(t * 1.1 + i * 2.7))); cx.globalAlpha = 0.5; for (var d = a.r; d < l; d += 3) R(x + cos(g) * d, y + sin(g) * d, 2, 2, c); } cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over'; },
    rift: function (a, x, y, t, Y) { var c = hue(a.m, Y); halo(c, a.h * 0.62, x, y + a.h * 0.5, 0.6 + 0.2 * sin(t * 2.1)); cx.globalCompositeOperation = 'lighter'; for (var i = 0; i < 26; i++) { var p = (t * (0.24 + hash(i, 1) * 0.2) + hash(i, 2)) % 1, g = hash(i, 3) * PI2, d = (1 - p) * a.h * 0.7; cx.globalAlpha = p; R(x + cos(g) * d, y + a.h * 0.5 + sin(g) * d * 0.7, 2, 1, c); } cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over'; },
    rainbow: function (a, x, y, t, Y) { var R0 = a.r + a.w, b = dots('bow' + a.r + a.w, R0 * 2, R0, function (i, j) { var d = Math.hypot(i - R0, j - R0), q = (R0 - d) / a.w, C = [[255, 90, 90], [255, 170, 70], [255, 236, 110], [120, 230, 130], [100, 190, 255], [160, 120, 255]]; return q > 0 && q < 1 ? C[fl(q * 6)].concat(0.75) : 0; }), k = 0.42 * (1 - E.dark); if (k > 0.03) { cx.globalAlpha = k; cx.drawImage(b, rd(x - R0), rd(y - R0)); cx.globalAlpha = 1; } },
    wind: function (a, x, y, t, Y) { var c = col('foam', 7, Y); for (var n = 0; n < 2; n++) { var p = (t * 0.2 + a.k + n * 0.47) % 1; for (var j = 0; j < 30; j++) { var u = p * 1.7 - j * 0.016; if (u < 0 || u > 1.24) continue; var v = u > 1 ? (u - 1) * 18 : 0, r = a.l * 0.07 * (1.24 - u) / 0.24; cx.globalAlpha = 0.62 * (1 - j / 30); R(u > 1 ? x + a.l + sin(v) * r : x + u * a.l, (u > 1 ? y - r + cos(v) * r : y) + sin(min(u, 1) * 6 + a.k * 9) * 5 + n * 9, 3, 1, c); } } cx.globalAlpha = 1; },
    fish: function (a, x, y, t, Y) { var px = x + sin(t * 0.13 + a.x) * 110, py = y + sin(t * 0.21 + a.x) * 18, d = cos(t * 0.13 + a.x) > 0 ? 1 : -1, b = col(a.m, 5, Y), e = col(a.m, 3, Y); for (var i = 0; i < a.n; i++) { var g = hash(i, 1) * PI2, q = sqrt(hash(i, 2)), fx = px + cos(g) * q * (20 + a.n * 1.5) + sin(t * 1.1 + i) * 3, fy = py + sin(g) * q * (8 + a.n * 0.5) + sin(t * 1.7 + i * 2) * 2, z = i % 4 ? 0 : 1; R(fx, fy, 4 + z, 2, b); R(fx, fy + 1 + z, 4 + z, 1, e); R(fx + (d > 0 ? -2 : 4 + z), fy + (sin(t * 12 + i * 2) > 0 ? -1 : 0), 2, 3, e); } },
    swim: function (a, x, y, t, Y) { var s = a.s, w = s * 2, h = s * 1.3, span = VW + s * 3, px = (((x + t * (a.kind === 'horse' ? 0 : 5 + 380 / (s + 30))) % span) + span) % span - s * 1.5, k = fl(t * (a.kind === 'whale' ? 2.2 : 5) % 10), c = [col(a.m, 5, Y), col(a.m, 3.4, Y), col(a.m, 1.6, Y), col('foam', 6, Y)]; if (a.kind === 'horse') px = x; mid(kept('sw' + a.kind + s + a.m + k + Y.haze + E.key, w, h, function (g, W, H) { g.translate(W / 2, H / 2); SWIM[a.kind](g, s, k / 10 * PI2, c); g.setTransform(1, 0, 0, 1, 0, 0); crisp(g, W, H); }), px, y + sin(t * 0.5 + a.x) * s * 0.12); },
    jelly: function (a, x, y, t, Y) { var s = a.s, f = t * 1.7 + a.x, b = 1 + 0.16 * sin(f), yy = y + sin(t * 0.3 + a.x) * 16 - 3 * sin(f), xx = x + sin(t * 0.17 + a.x) * 14, c = S.rgb(hue(a.m, Y)), c1 = css(mix(c, [255, 255, 255], 0.5)), c2 = css(c), c3 = css(mix(c, E.haze, 0.45)), j, i; halo(hue(a.m, Y), s * 3, xx, yy, 0.5); for (i = -2; i < 3; i++) for (j = 0; j < s * 2.1; j++) { cx.globalAlpha = 0.75 * (1 - j / (s * 2.1)); R(xx + i * s * 0.36 * b + sin(j * 0.24 - f + i) * (1 + j * 0.09), yy + s * 0.4 + j, 1, 1, i % 2 ? c3 : c2); } cx.globalAlpha = 0.86; for (j = 0; j < s; j++) { var w = s * b * sqrt(1 - Math.pow(1 - j / s, 2)); R(xx - w, yy - s * 0.6 + j, w * 2, 1, j < s * 0.3 ? c1 : j < s * 0.74 ? c2 : c3); } cx.globalAlpha = 1; },
    birds: function (a, x, y, t, Y) { var c = col(a.m, 6, Y); for (var i = 0; i < a.n; i++) { var g = t * (0.3 + i * 0.03) + i * 1.9; wings(x + cos(g) * (34 + i * 9), y + sin(g) * (9 + i * 2), 4, sin(t * 7 + i * 2), c); } }
  };
  var SPAN = { fall: 1, water: 1, heat: 1, whirl: 1 }; // items given by a range instead of a point

  // ---------------- a frame ----------------
  function layer(Y, x0, y0, wob, t) { // the visible part of a layer, repeated sideways; wob: hot air shivers above its foot
    var x, sx0, w, sy0 = max(0, -y0), h = min(Y.h - sy0, VH - max(0, y0)), j; if (h <= 0) return;
    for (x = x0; x < VW; x += Y.w) { sx0 = max(0, -x); w = min(Y.w - sx0, VW - max(0, x)); if (w <= 0) continue; cx.drawImage(Y.cv, sx0, sy0, w, h, max(0, x), max(0, y0), w, h); if (wob) for (j = 0; j < 22; j++) { var yy = 196 + j * 4, s = rd(sin(j * 0.9 + t * 5) * 1.2), q = yy - y0; if (s && q > 0 && q + 4 < Y.h) cx.drawImage(Y.cv, sx0, q, w, 4, max(0, x) + s, yy, w, 4); } }
  }
  function acts(Y, x0, y0, t, lite) {
    for (var i = 0; i < Y.act.length; i++) { var a = Y.act[i], f = ACT[a.t], oy = y0 + Y.oy, r = max(a.r || 0, a.w || 0, a.l || 0, a.rx || 0, (a.s || 0) * 4, a.n ? 170 : 0, 40); if (!f || (lite && a.t !== 'glow' && a.t !== 'fire' && a.t !== 'mill' && a.t !== 'flag')) continue;
      for (var x = x0; x < VW + r; x += Y.w) { if (a.x0 !== undefined) { f(a, 0, 0, t, Y, oy, x); continue; } if (a.t === 'swim') { f(a, a.x + x0, a.y + oy, t, Y); break; } var X = a.x + x; if (X < -r || X > VW + r || (!SPAN[a.t] && (a.y + oy < -r - 60 || a.y + oy > VH + r))) continue; f(a, X, (a.y || 0) + oy, t, Y, oy, x); } }
  }
  function shafts(st, camx) { // slanting light, only where the painter let the sun in
    var k = (1 - E.dark) * (K.AIR[cur.climate].under ? 0.8 : 1); if (k < 0.1) return; var c = css(mix(E.sun.map(function (v) { return v * 215; }), E.haze, 0.3)).replace('rgb', 'rgba').replace(')', ','), t = st.time;
    cx.globalCompositeOperation = 'lighter'; for (var i = 0; i < 6; i++) { var x = (((hash(i, 11) * 940 - camx * 0.2) % 940) + 940) % 940 - 200 + sin(t * 0.21 + i) * 10, w = 12 + hash(i, 12) * 54, a = (0.05 + 0.06 * hash(i, 13)) * (0.7 + 0.3 * sin(t * 0.5 + i * 2.1)) * k, g = cx.createLinearGradient(0, 0, 0, 330); g.addColorStop(0, c + (a * 1.7).toFixed(3) + ')'); g.addColorStop(1, c + '0)'); path(cx, [[x, 0], [x + w, 0], [x + w * 1.5 + 130, 330], [x + 130, 330]], g); } cx.globalCompositeOperation = 'source-over';
  }
  function dust(st, camx) { // drifting specks: pollen, plankton, sparks
    var c = hue(cur.motes), dt = min(0.05, st.dt || 0.016), i, m, up = K.AIR[cur.climate].under && !/coral|sea|deep/.test(cur.climate) ? -1 : 1;
    while (motes.length < 34) motes.push({ x: Math.random() * VW, y: Math.random() * VH, v: Math.random(), p: Math.random() * 6 });
    cx.globalCompositeOperation = 'lighter'; cx.fillStyle = c; for (i = 0; i < motes.length; i++) { m = motes[i]; m.y += up * 5 * dt * (0.5 + m.v); m.x += sin(st.time * 0.6 + m.p) * 5 * dt; if (m.y > VH) m.y = 0; if (m.y < 0) m.y = VH; var X = (((m.x - camx * (0.2 + m.v * 0.4)) % VW) + VW) % VW; cx.globalAlpha = 0.2 + 0.55 * abs(sin(st.time * 1.3 + m.p)); cx.fillRect(rd(X), rd(m.y), m.v > 0.8 ? 2 : 1, m.v > 0.8 ? 2 : 1); } cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over';
  }
  function sparks(st, camx) { for (var i = 0; i < 30; i++) { var p = (st.time * (0.06 + 0.07 * hash(i, 21)) + hash(i, 22)) % 1, x = (((hash(i, 23) * VW + sin(st.time * 1.4 + i) * 12 + p * 60 - camx * 0.3) % VW) + VW) % VW; cx.globalAlpha = min(1, 3 * (1 - p)) * (0.5 + 0.5 * sin(st.time * 9 + i)); R(x, 310 - p * 300, i % 5 ? 1 : 2, i % 5 ? 1 : 2, i % 3 ? '#ff9a3c' : '#ffe08a'); } cx.globalAlpha = 1; }
  function rain(st) { cx.fillStyle = css(mix(E.haze, [255, 255, 255], 0.35)); for (var i = 0; i < 90; i++) { var v = 240 + hash(i, 1) * 160, y = (st.time * v + hash(i, 2) * 460) % 460 - 20, x = (((hash(i, 3) * (VW + 200) - y * 0.32 - st.time * 20) % (VW + 60)) + VW + 60) % (VW + 60) - 30; cx.globalAlpha = 0.16 + 0.2 * hash(i, 4); cx.fillRect(rd(x), rd(y), 1, 5 + hash(i, 5) * 7); } cx.globalAlpha = 1; }
  function thunder(st, calm) { // now and then a bolt far off; the sky only brightens a little, for photosensitive players
    var t = st.time; if (t > bolt.at || t < bolt.t0) { bolt.t0 = t; bolt.at = t + 7 + Math.random() * 9; bolt.x = 60 + Math.random() * 600; bolt.s = fl(Math.random() * 999); }
    var q = t - bolt.t0; if (q > 0.5) return; cx.globalAlpha = (calm ? 0.05 : 0.15) * (1 - q / 0.5); cx.fillStyle = '#c8d8ff'; cx.fillRect(0, 0, VW, VH); cx.globalAlpha = 1; if (q > 0.24) return;
    (function arm(x, y, n, w, s) { for (var i = 0; i < n; i++) { var nx = x + (hash(i, s) - 0.5) * 34, ny = y + 9 + hash(s, i) * 12, k = max(1, rd(ny - y)); for (var j = 0; j < k; j++) R(x + (nx - x) * j / k, y + j, w, 1, w > 1 ? '#f4f8ff' : '#a8c0ff'); if (w > 1 && hash(i, s + 5) < 0.25) arm(nx, ny, fl(n * 0.4), 1, s + i + 1); x = nx; y = ny; } })(bolt.x, 0, 15, 2, bolt.s); halo('#a8c0ff', 120, bolt.x, 60, 0.4 * (1 - q / 0.24));
  }
  function ripples(st) { // light through the surface of the sea
    cx.globalCompositeOperation = 'lighter'; var c = css(mix(E.hor, [255, 255, 255], 0.3)); for (var n = 0; n < 3; n++) { cx.globalAlpha = 0.12; cx.fillStyle = c; for (var x = 0; x < VW; x += 3) { var h = 7 + n * 8 + sin(x * 0.021 + st.time * (0.6 + n * 0.2) + n * 2) * 5 + sin(x * 0.053 - st.time * 0.9 + n) * 4; cx.fillRect(x, 0, 3, max(0, rd(h))); } } cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over';
  }
  // the whole backdrop on context c; hor: where the map's floor line is on screen; o.lite: only the still picture and its lights
  function draw(c, st, sub, camx, hor, o) {
    cx = c; o = o || {}; cx.imageSmoothingEnabled = false; if (worker === null) start();
    var clim = cur ? cur.climate : CLIM[sub.theme] || (K.AIR[sub.theme] ? sub.theme : 'open'), e = K.env(clim, st.clock || {}), under = K.AIR[clim].under, i, Y, t = st.time, lite = o.lite;
    if (!E || E.key !== e.key) E = e; if (want && !next && asked !== want + E.key) ask(want);
    if (worker && cur && !next && !put && cur.id === want && steps.near.length) { e = steps.near.shift(); worker.postMessage({ id: e, map: lay(e) }); } if (!worker && steps.list && steps.list.length) steps.list.shift()();
    sky(); cx.drawImage(skyCv, 0, 0); if (!cur) return;
    cur.storm = clim === 'storm'; heavens(st, camx, under); if (!under) { drift(st, camx); if (!lite) flock(st, camx); }
    for (i = 0; i < cur.layers.length; i++) { Y = cur.layers[i]; var x0 = -rd(camx * Y.par) % Y.w, y0 = rd((hor - GL) * Y.v) - Y.oy; layer(Y, x0, y0, cur.heat && i && i < 3 && !lite, t); acts(Y, x0, y0, t, lite); if (!i && cur.bolt) thunder(st, o.calm); if (i === 1 && cur.rain && !lite) rain(st); if (i === 2 && cur.fog && o.mist) o.mist(y0 + Y.oy + 240); }
    if (cur.shafts) shafts(st, camx); if (cur.surface && !lite) ripples(st); if (cur.motes && !lite) dust(st, camx); if (cur.embers && !lite) sparks(st, camx);
    if (cur.t0 === -1) cur.t0 = t; var fade = 1 - (t - cur.t0) / 0.5; if (fade > 0 && fade <= 1) { cx.globalAlpha = fade; cx.drawImage(skyCv, 0, 0); cx.globalAlpha = 1; }
  }
  function front(c, camx, hor) { // the near strips, drawn over the world
    if (!cur) return; cx = c; var a = cur.edges[0], b = cur.edges[1]; if (!a.cv || !b.cv) return;
    layer(a, -rd(camx * a.par) % a.w, 0); layer(b, -rd(camx * b.par) % b.w, rd(VH - b.h + max(0, 4 + (hor - GL) * 1.2)));
  }
  function live(c, act, camx, camy, t, lite) { // what moves among the props of the world: drawn in daylight, for the light map comes after it
    if (!E) return; var c0 = cx, e0 = E; cx = c; E = K.DAY; acts({ w: 1e9, act: act, haze: 0, oy: 0 }, -camx, -camy, t, lite); cx = c0; E = e0;
  }
  return { open: open, draw: draw, front: front, live: live, get light() { return E || K.DAY; }, get ready() { return !!cur; }, scene: function () { return cur; } };
})();
