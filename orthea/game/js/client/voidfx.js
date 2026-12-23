// What the last boss does to the field, in pixel art: the floor turning into void and the three footholds over it, the ends of the
// field being eaten away, the invincible barrier with its ten seconds, the void marks over heads, the weather of its first phase.
// It draws st.vo (O.apeiron.view), the same picture offline and online. Strips are painted once and then only copied.
var O = globalThis.O || (globalThis.O = {});

O.voidfx = (function () {
  var C = ['#ffbcf8', '#ff70f0', '#d644e2', '#8e26ba', '#50157a', '#1e0838', '#07030e'], LEN = 192, TALL = 44, NF = 8, strips = null, slab = null, domes = {};
  function canvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function noise(x, y) { return (O.util.hash(x + ':' + y) >>> 0) % 1000 / 1000; }

  // a strip of black flame with a burning edge; it repeats sideways and in time. up: along a floor; else along a wall, tongues to the right
  function flames(up) {
    var out = [], f, x, y, w = 6.2832 / LEN, c, g, h, top, d, t;
    for (f = 0; f < NF; f++) {
      c = canvas(up ? LEN : TALL, up ? TALL : LEN); g = c.getContext('2d'); t = f / NF * 6.2832; top = [];
      for (x = 0; x < LEN; x++) top.push(Math.max(5, Math.round(19 + 8 * Math.sin(3 * w * x + t) + 6 * Math.sin(8 * w * x - 2 * t + 1.3) + 7 * Math.pow(Math.abs(Math.sin(9.5 * w * x + t / 2)), 3) + 4 * Math.sin(23 * w * x + 3 * t))));
      for (x = 0; x < LEN; x++) {
        h = top[x];
        for (y = 0; y < h; y++) {
          d = h - y - Math.max(0, h - Math.min(top[(x + 1) % LEN], top[(x + LEN - 1) % LEN])) * 0.6; // steep sides burn as brightly as the tips
          g.fillStyle = d <= 1 ? C[1] : d <= 2 ? C[2] : d <= 4 ? C[3] : d <= 8 ? ((x + y) % 2 || d <= 6 ? C[4] : C[5]) : d <= 13 ? C[5] : noise(x, y + 7 * (f >> 1)) > 0.985 ? C[3] : C[6];
          if (up) g.fillRect(x, TALL - 1 - y, 1, 1); else g.fillRect(y, x, 1, 1);
        }
        if (h > 30 && x % 3 === 0) { d = 3 + (f * 5 + x) % 10; g.fillStyle = C[d > 8 ? 3 : 2]; if (up) g.fillRect(x, TALL - 1 - h - d, 2, 2); else g.fillRect(h + d, x, 2, 2); } // torn-off sparks
      }
      out.push(c);
    }
    return out;
  }
  // a foothold: a slab of pale rune stone, crystals under it
  function foothold() {
    var c = canvas(72, 26), g = c.getContext('2d'), x, y, d;
    function p(col, a, b, w, h) { g.fillStyle = col; g.fillRect(a, b, w, h); }
    for (x = 4; x < 68; x++) { d = 11 + Math.round(6 * Math.pow(Math.abs(Math.sin(x * 0.43)), 2) + 7 * Math.max(0, 1 - Math.abs(x - 36) / 26)); for (y = 8; y < d; y++) p(d - y < 2 ? '#2aa8a8' : (x * 0.43 / 3.1416 % 1) < 0.45 ? '#323e53' : '#1c2433', x, y, 1, 1); }
    p('#07090e', 0, 0, 72, 10); p('#56657e', 1, 1, 70, 8); p('#8d9bb0', 1, 1, 70, 3); p('#f4f7fa', 2, 0, 68, 2); p('#323e53', 1, 7, 70, 2);
    [6, 20, 34, 48, 62].forEach(function (a, i) { p('#11505a', a - 1, 3, 6, 5); p('#6fe4dc', a, 4, 4, 1); p('#bff8ff', a + (i % 2 ? 0 : 3), 4, 1, 3); p('#6fe4dc', a + 1, 6, 2, 1); });
    return c;
  }
  // the barrier: an egg of six-sided cells, dense at the rim
  function dome(rx, ry) {
    var key = rx + ',' + ry, c = domes[key]; if (c) return c;
    c = domes[key] = canvas(rx * 2 + 2, ry * 2 + 2); var g = c.getContext('2d'), I = g.createImageData(c.width, c.height), x, y, e, q, r, s, a, b, i, col, al, R = 13;
    for (y = 0; y < c.height; y++) for (x = 0; x < c.width; x++) {
      a = (x - rx) / rx; b = (y - ry) / ry; e = Math.sqrt(a * a + b * b); if (e > 1) continue;
      r = Math.round((y - ry) / (R * 1.5)); q = Math.round((x - rx) / (R * 1.732) - (r & 1) / 2); s = 1e9; // how far to the middle of the nearest cell, and of the next one: the same at a cell's side
      for (var j = r - 1, best = [1e9, 1e9]; j <= r + 1; j++) for (var k = q - 1; k <= q + 1; k++) { s = Math.pow(x - rx - (k + (j & 1) / 2) * R * 1.732, 2) + Math.pow(y - ry - j * R * 1.5, 2); if (s < best[0]) best = [s, best[0]]; else if (s < best[1]) best[1] = s; }
      s = Math.sqrt(best[1]) - Math.sqrt(best[0]) < 1.9;
      col = e > 0.985 ? [255, 188, 248] : e > 0.955 ? [255, 112, 240] : s ? [214, 68, 226] : [80, 21, 122]; al = e > 0.955 ? 255 : s ? 70 + 150 * e * e : 26 + 90 * Math.pow(e, 5);
      i = (y * c.width + x) * 4; I.data[i] = col[0]; I.data[i + 1] = col[1]; I.data[i + 2] = col[2]; I.data[i + 3] = al;
    }
    g.putImageData(I, 0, 0); return c;
  }
  function init() { if (!strips) { strips = { floor: flames(true), wall: flames(false) }; slab = foothold(); } }

  // K: what the renderer lends: sx, sy, map, spawn, W, H, PX. ground: in front of the monsters, behind the players
  function ground(cx, st, K) {
    var v = st.vo, f = v && v.f; if (!f) return;
    init();
    f.slice(2).forEach(function (x, i) {
      var X = K.sx(x) - 36, Y = K.sy(K.map.base - O.apeiron.TOP), k = Math.min(1, (2.6 - f[0]) / 0.35, (f[1] + 0.6) / 0.6), a, b, bob = Math.round(Math.sin(st.time * 2 + i * 2)); // builds up out of blocks, falls apart the same way
      if (X < -80 || X > K.W + 8) return;
      if (k >= 1) cx.drawImage(slab, X, Y + bob); else for (a = 0; a < 72; a += 4) for (b = 0; b < 26; b += 4) if (noise(a, b + i) < k) cx.drawImage(slab, a, b, 4, Math.min(4, 26 - b), X + a, Y + b, 4, Math.min(4, 26 - b));
      if (Math.random() < 0.35) K.spawn({ t: 'mote', x: x + (Math.random() - 0.5) * 2.6, y: K.map.base - O.apeiron.TOP - 0.05, vx: 0, vy: -1.1, life: 0.8, c: '#bff8ff', s: 1, add: 1 });
    });
  }
  // every surface in view, as runs [x0, x1, y] in tiles
  function surfaces(K, x0, x1) {
    var out = [], ex = K.map.extra || {}, x, y, open = {}, next, t;
    for (x = Math.max(0, x0); x <= Math.min(K.map.w - 1, x1); x++) {
      next = {};
      for (y = 2; y <= K.map.base; y++) if ((t = K.map.get(x, y)) && !ex[y * K.map.w + x] && (t === O.mapgen.SOLID || t === O.mapgen.PLAT) && K.map.get(x, y - 1) !== O.mapgen.SOLID) { if (open[y]) { open[y][1] = x; next[y] = open[y]; } else out.push(next[y] = [x, x, y]); }
      open = next;
    }
    return out;
  }
  function floorFire(cx, st, K, f, ledges) { // the ledges burn behind everyone, the floor in front
    var live = f[0] <= 0, rise = live ? Math.round(TALL * Math.min(1, -f[0] / 0.18 + 0.35, Math.max(0, f[1]) / 0.3)) : Math.round(5 + 2 * Math.sin(st.time * 16)), fr = strips.floor[Math.floor(st.time * 12) % NF], a = Math.floor(K.toX(0)), b = Math.ceil(K.toX(K.W));
    if (rise < 1) return;
    cx.globalAlpha = live ? 1 : 0.55 + 0.35 * Math.sin(st.time * 16);
    surfaces(K, a, b).forEach(function (r) {
      if (r[2] < K.map.base !== ledges) return;
      var x = K.sx(r[0]), end = K.sx(r[1] + 1), y = K.sy(r[2]) + 2, h = live && r[2] < K.map.base ? Math.min(rise, 26) : rise, u, w; // the ledges burn lower than the floor
      while (x < end) { u = ((Math.round(r[0] * K.PX) + x - K.sx(r[0])) % LEN + LEN) % LEN; w = Math.min(LEN - u, end - x); cx.drawImage(fr, u, 0 + (live ? 0 : 8), w, h, x, y - h, w, h); x += w; }
    });
    cx.globalAlpha = 1;
    if (!ledges && Math.random() < (live ? 0.9 : 0.5)) K.spawn({ t: 'mote', x: K.toX(Math.random() * K.W), y: K.map.base - 0.1, vx: (Math.random() - 0.5) * 0.6, vy: -2 - Math.random() * 2, life: 0.9, c: C[Math.random() < 0.5 ? 1 : 2], s: 1, add: 1 });
  }
  function wall(cx, st, K, at, dir) { // dir 1: the left end, eaten from the left
    var x = K.sx(at), fr = strips.wall[Math.floor(st.time * 10 + (dir < 0 ? 3 : 0)) % NF], back = strips.wall[Math.floor(st.time * 6) % NF], y, off = Math.floor(st.time * 26) % LEN;
    if (dir > 0 ? x < -TALL : x > K.W + TALL) return;
    cx.save(); if (dir < 0) { cx.translate(x, 0); cx.scale(-1, 1); x = 0; }
    cx.globalAlpha = 0.45; for (y = -off; y < K.H; y += LEN) cx.drawImage(back, x + 4, y);
    cx.globalAlpha = 1; cx.fillStyle = C[6]; cx.fillRect(x - 800, 0, 790, K.H);
    for (y = off - LEN; y < K.H; y += LEN) cx.drawImage(fr, x - 12, y);
    cx.restore();
    if (Math.random() < 0.6) K.spawn({ t: 'mote', x: at + dir * 0.5, y: K.map.base - Math.random() * 12, vx: dir * (0.6 + Math.random()), vy: -0.4, life: 1, c: C[2], s: 1, add: 1 });
  }
  function pips(cx, st, x, y, n) { // void marks over a head: one, two, three
    for (var i = 0; i < 3; i++) {
      var a = x - 10 + i * 8, hot = n > 2 && st.time % 0.4 < 0.2; cx.fillStyle = '#07030e'; cx.fillRect(a, y - 1, 6, 7);
      cx.fillStyle = i < n ? hot ? '#ffffff' : C[1] : '#2a1440'; cx.fillRect(a + 2, y, 2, 5); cx.fillRect(a + 1, y + 1, 4, 3); if (i < n) { cx.fillStyle = hot ? C[1] : C[3]; cx.fillRect(a + 2, y + 3, 2, 2); }
    }
  }
  // the first phase's four environments, blown through the picture
  var AIR = { cold: ['#e8fcff', -1.4, 2.2], heat: ['#ff9a2e', 0.4, -3], pressure: ['#6cd2f8', 0.2, -1.6], storm: ['#cafff0', 16, 0.6] };
  function air(st, K, env) {
    var a = AIR[env], i; if (!a) return;
    for (i = 0; i < 2; i++) K.spawn({ t: env === 'storm' ? 'spark' : 'mote', x: K.toX(Math.random() * K.W), y: K.map.base - Math.random() * 15, vx: a[1] * (0.7 + Math.random() * 0.6), vy: a[2] * (0.7 + Math.random() * 0.6), life: 0.9, c: a[0], s: env === 'cold' || env === 'pressure' ? 2 : 1, add: 1 });
  }
  // front: over everyone and after the light map, so that it burns at night too
  function front(cx, st, K) {
    var v = st.vo, m, d, rx, ry, x, y, i, n; if (!v) return;
    init(); if (v.env) air(st, K, v.env);
    if (v.f) floorFire(cx, st, K, v.f, false);
    if (v.f && v.f[0] > 0) v.f.slice(2).forEach(function (q) { // this way: up here
      var X = K.sx(q), Y = K.sy(K.map.base - O.apeiron.TOP) - 34 + Math.floor(st.time * 5) % 2 * 3; if (X < 0 || X > K.W) return;
      for (i = 0; i < 6; i++) { cx.fillStyle = '#07090e'; cx.fillRect(X - 7 + i, Y + i * 2 - 1, 14 - i * 2, 4); } for (i = 0; i < 6; i++) { cx.fillStyle = i < 2 ? '#ffffff' : '#6fe4dc'; cx.fillRect(X - 6 + i, Y + i * 2, 12 - i * 2, 2); }
    });
    if (v.p === 3) { wall(cx, st, K, v.lo, 1); wall(cx, st, K, v.hi, -1); }
    m = v.b && (st.monsters || []).filter(function (o) { return o.id === v.id; })[0];
    if (m) {
      rx = Math.round(m.w * K.PX * 0.5 + 34); ry = Math.round(m.h * K.PX * 0.5 + 26); x = K.sx(m.x); y = K.sy(m.y) - ry + 14; d = dome(rx, ry);
      cx.globalAlpha = 0.72 + 0.2 * Math.sin(st.time * 5); cx.drawImage(d, x - rx, y - ry); cx.globalAlpha = 1;
      for (i = 0, n = Math.ceil(v.b); i < 10; i++) { // ten lamps round it: one goes out every second
        var a = -1.571 + i * 0.6283, X = Math.round(x + Math.cos(a) * (rx + 9)), Y = Math.round(y + Math.sin(a) * (ry + 9)), on = i < n;
        cx.fillStyle = '#07030e'; cx.fillRect(X - 5, Y - 5, 10, 10); cx.fillStyle = on ? C[n < 4 && st.time % 0.3 < 0.15 ? 0 : 1] : '#2a1440'; cx.fillRect(X - 2, Y - 4, 4, 8); cx.fillRect(X - 4, Y - 2, 8, 4); if (on) { cx.fillStyle = '#ffffff'; cx.fillRect(X - 1, Y - 2, 2, 2); }
      }
    }
    if (v.c[st.meId]) pips(cx, st, K.sx(st.me.x), K.sy(st.me.y) - 74, v.c[st.meId]);
    (st.avatars || []).forEach(function (o) { if (v.c[o.id]) pips(cx, st, K.sx(o.x), K.sy(o.y) - 74, v.c[o.id]); });
  }
  function back(cx, st, K) { if (st.vo && st.vo.f) { init(); floorFire(cx, st, K, st.vo.f, true); } }
  return { back: back, ground: ground, front: front };
})();
