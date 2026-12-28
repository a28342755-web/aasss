// What a prison shows while it is played: its doors, the light of the warders' lanterns (exactly what they see), smoke, the tide in
// the drains, the red alarm and the small floor plan. It draws st.ja (O.breakout.view) and st.jl (O.breakout.mine), the same
// picture offline and online.
var O = globalThis.O || (globalThis.O = {});

O.gaolfx = (function () {
  var S = O.DATA.T.prison.sight, HALF = S.half * Math.PI / 180, STEP = Math.PI / 72, map = null, pics = {}, way = {}, plan = {}, dots = null, balls = null, cloud = null, rnd = Math.random;
  var RAYS = [], i; // [angle from where they look, how far]: the cone, the ground right before their feet, and what is too near to miss
  for (i = -HALF; i < HALF + 1e-6; i += STEP) RAYS.push([i, 0]);
  [40, 55, 70, 89].forEach(function (a) { RAYS.push([a / 57.3, 2.1]); }); [92, 115, 140, 165, 180, 195, 220, 245, 268].forEach(function (a) { RAYS.push([a / 57.3, S.near]); }); [-89, -70, -55, -40].forEach(function (a) { RAYS.push([a / 57.3, 2.1]); });
  var CALM = [255, 214, 130], WARY = [255, 146, 48], HUNT = [255, 62, 48];

  function isOpen(ja, name) { return !!ja && ja.o.indexOf(name) >= 0; }
  // what there is to use and see: not the lock of an open door or a wall that is down, nor old pipes nobody has sounded out
  function nodes(list, ja, sounded) {
    return list.filter(function (n) { var k = String(n.id).split(':')[1]; return !(n.type === 'gaolwall' ? isOpen(ja, 'breach') : /^gaol(lock|bars)$/.test(n.type) ? isOpen(ja, k) : /^old2?$/.test(k) && !sounded); })
      .map(function (n) { return n.type === 'gaoldrain' && isOpen(ja, 'drain') ? Object.assign({}, n, { type: 'gaolhole' }) : n; });
  }

  // ---------------- doors ----------------
  function doors(cx, st, e) {
    if (map !== e.map) { map = e.map; pics = {}; way = {}; cloud = null; }
    Object.keys(map.jail.doors).forEach(function (n) {
      var D = map.jail.doors[n], is = isOpen(st.ja, n) ? 1 : 0, p = way[n], x = e.sx(D.x0), y = e.sy(D.y0), w = (D.x1 - D.x0 + 1) * e.PX, h = (D.y1 - D.y0 + 1) * e.PX, shut, q, k;
      function pic(open) { return pics[n + open] || (pics[n + open] = e.art(O.scenery.door(n, map.sub.theme, D.x1 - D.x0 + 1, D.y1 - D.y0 + 1, open, map.id))); }
      if (p == null) p = is; else if (p !== is) {
        if (/^(breach|bars)$/.test(n)) { p = is; if (is) for (k = 0; k < 26; k++) e.spawn(k % 3 ? { t: 'debris', x: D.x0 + rnd() * (D.x1 - D.x0 + 1), y: D.y0 + rnd() * (D.y1 - D.y0 + 1), vx: (rnd() - 0.5) * 9, vy: -3 - rnd() * 5, g: 20, life: 0.8 + rnd() * 0.5, c: k % 2 ? '#6f6a72' : '#3d3a46', s: 3 + k % 3 } : { t: 'smoke', x: D.x0 + rnd() * (D.x1 - D.x0 + 1), y: D.y0 + rnd() * (D.y1 - D.y0 + 1), vx: (rnd() - 0.5) * 2, vy: -0.6, life: 1.4, r: 8, grow: 22, c: '150,144,140' }); }
        else p = is ? Math.min(1, p + st.dt * 3) : Math.max(0, p - st.dt * 5);
      }
      way[n] = p; if (x > e.W || x + w < 0 || y > e.H || y + h < 0) return;
      if (!p) return cx.drawImage(pic(''), x, y);
      cx.drawImage(pic(1), x, y); if (p === 1) return;
      shut = pic('');
      if (/^(cell|check)$/.test(n)) { q = Math.round(h * p); cx.drawImage(shut, 0, q, w, h - q, x, y, w, h - q); } // a portcullis goes up
      else if (n === 'gate') { q = Math.round(w / 2 * (1 - p)); if (q) { cx.drawImage(shut, w / 2 - q, 0, q, h, x, y, q, h); cx.drawImage(shut, w / 2, 0, q, h, x + w - q, y, q, h); } }
      else { q = Math.round(w * (1 - p)); if (q) cx.drawImage(shut, 0, 0, q, h, x + w - q, y, q, h); }
    });
  }

  // ---------------- what they see ----------------
  function ray(x, y, dx, dy, r) { // how far, before something of stone
    var d = 0, s = 0.25; while (d < r) { if (map.get(Math.floor(x + dx * (d + s)), Math.floor(y + dy * (d + s))) === O.mapgen.SOLID) { if (s < 0.05) break; s /= 2; } else d += s; } return Math.min(d, r);
  }
  function lantern(cx, st, e, m, c) {
    var x0 = m.x, y0 = O.gaol.eye(m), f = m.facing || m.f || 1, r = O.gaol.reach({ warder: m.warder || m.wd }), x = e.sx(x0), y = e.sy(y0), R = r * e.PX, g, pts;
    if (x < -R || x > e.W + R || y < -R || y > e.H + R) return;
    pts = RAYS.map(function (a) { var dx = Math.cos(a[0]) * f, dy = Math.sin(a[0]), d = ray(x0, y0, dx, dy, a[1] || r) * e.PX; return [x + dx * d, y + dy * d, !a[1]]; });
    function path(only) { var on = false; cx.beginPath(); pts.forEach(function (p) { if (only && !p[2]) return; if (on) cx.lineTo(p[0], p[1]); else cx.moveTo(p[0], p[1]); on = true; }); if (!only) cx.closePath(); }
    g = cx.createRadialGradient(x, y, 4, x, y, R); g.addColorStop(0, 'rgba(' + c + ',0.42)'); g.addColorStop(0.5, 'rgba(' + c + ',0.24)'); g.addColorStop(1, 'rgba(' + c + ',0.1)');
    cx.globalCompositeOperation = 'screen'; cx.fillStyle = g; path(); cx.fill();
    if (!dots) { dots = document.createElement('canvas'); dots.width = dots.height = 4; g = dots.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 2, 2); g.fillRect(2, 2, 2, 2); }
    cx.save(); path(); cx.clip(); cx.globalAlpha = 0.06; cx.fillStyle = cx.createPattern(dots, 'repeat'); cx.fillRect(x - R, y - R, R * 2, R * 2); cx.restore();
    cx.strokeStyle = 'rgba(' + c + ',0.6)'; cx.lineWidth = 1; cx.setLineDash([3, 3]); path(1); cx.stroke(); cx.setLineDash([]); cx.globalCompositeOperation = 'source-over';
  }
  function eye(cx, x, y, k, shut) { // over my head: closed behind cover, filling up while somebody is looking, red once they come
    cx.fillStyle = '#07090e'; cx.fillRect(x - 8, y - 2, 17, 5); cx.fillRect(x - 6, y - 4, 13, 9); cx.fillRect(x - 3, y - 5, 7, 11);
    cx.fillStyle = shut ? '#6f7e96' : k >= 1 ? '#ff5a48' : '#f4f7fa';
    if (shut) { cx.fillRect(x - 6, y, 13, 1); [-5, -2, 2, 5].forEach(function (d) { cx.fillRect(x + d, y + 1, 1, 2); }); return; }
    cx.fillRect(x - 7, y - 1, 15, 3); cx.fillRect(x - 5, y - 3, 11, 7); cx.fillStyle = '#07090e'; cx.fillRect(x - 2, y - 3, 5, 7);
    if (k < 1) { cx.fillStyle = '#ff9230'; k = Math.round(k * 7); cx.fillRect(x - 5, y + 4 - k, 11, k); cx.fillStyle = '#07090e'; cx.fillRect(x - 1, y - 2, 3, 5); }
  }

  // ---------------- in front of everybody ----------------
  function mid(cx, st, e) { // lit with the world: water in the drains, smoke
    if (st.ja.fl) map.jail.rooms.forEach(function (r) {
      var x = Math.max(0, e.sx(r.x0)), x1 = Math.min(e.W, e.sx(r.x1)), y = e.sy(r.y1 - 1.7), b = e.sy(r.y1), t; if (r.n !== 'pipe' || x >= x1 || y > e.H || b < 0) return;
      for (; x < x1; x += 4) { t = y + Math.round(Math.sin((x + e.camx) * 0.06 + st.time * 3) * 2 + Math.sin((x + e.camx) * 0.021 - st.time * 1.7) * 2); cx.fillStyle = 'rgba(52,120,160,0.55)'; cx.fillRect(x, t, 4, b - t); cx.fillStyle = 'rgba(190,230,240,0.8)'; cx.fillRect(x, t, 4, 1); }
    });
    smoke(cx, st, e);
  }
  function ball(R) { // one ball of smoke in four flat tones, lit from above
    var c = document.createElement('canvas'), n = c.width = c.height = R * 2 + 4, g = c.getContext('2d'), x, y, u, v, d;
    for (y = 0; y < n; y++) for (x = 0; x < n; x++) {
      u = (x + 0.5 - n / 2) / R; v = (y + 0.5 - n / 2) / R; d = u * u + v * v; if (Math.sqrt(d) > 1 + 0.06 * Math.sin(Math.atan2(v, u) * 6 + R)) continue;
      d = Math.sqrt(Math.max(0, 1 - d)) * 0.56 - u * 0.36 - v * 0.75 + (x + y) % 2 * 0.1; g.fillStyle = d > 0.72 ? '#d3d8e0' : d > 0.3 ? '#aab2c0' : d > -0.2 ? '#828b9d' : '#5c6579'; g.fillRect(x, y, 1, 1);
    }
    return c;
  }
  function smoke(cx, st, e) { // the balls swell, drift and shrink away
    var s = st.ja.sm, t = st.time, k, i, a, r, b, g;
    if (s && (!cloud || cloud.x !== s[0] || cloud.y !== s[1])) { cloud = { x: s[0], y: s[1], t: t, c: document.createElement('canvas') }; cloud.c.width = 232; cloud.c.height = 124; balls = balls || [5, 9, 13, 17, 21].map(ball); }
    if (!cloud) return;
    if (!s && !cloud.end) cloud.end = t;
    k = Math.min(1, (t - cloud.t) * 2.5) * (cloud.end ? 1 - (t - cloud.end) : 1); if (k <= 0 && cloud.end) { cloud = null; return; }
    g = cloud.c.getContext('2d'); g.clearRect(0, 0, 232, 124);
    for (i = 23; i >= 0; i--) { // the outer ones first
      a = i * 2.4 + t * 0.12; r = Math.sqrt((i + 0.5) / 24); b = balls[Math.min(4, Math.floor(k * (3 + i * 7 % 5 * 0.5)))];
      g.drawImage(b, Math.round(116 + Math.cos(a) * r * 88 + Math.sin(t * 0.9 + i) * 3 - b.width / 2), Math.round(68 + Math.sin(a) * r * 34 + Math.sin(t * 1.3 + i * 2) * 2 - b.height / 2));
    }
    cx.globalAlpha = 0.82; cx.drawImage(cloud.c, e.sx(cloud.x) - 116, e.sy(cloud.y) - 104); cx.globalAlpha = 1;
  }
  function front(cx, st, e) { // light: lanterns, the alarm
    var me = st.me, jl = st.jl || {}, spy = jl.spot > 0, k, g, x;
    (st.monsters || []).forEach(function (m) {
      if (!(m.warder || m.wd) || m.dead || m.d || m.aw || m.away > st.now) return;
      lantern(cx, st, e, m, m.hu || m.hunt ? HUNT : spy && O.gaol.sees(map, { x: m.x, y: m.y, h: m.h, warder: m.warder || m.wd, facing: m.facing || m.f }, me, 1) ? WARY : CALM);
    });
    if (st.ja.al != null) { // a red lamp going round, slow enough not to flicker
      k = 0.5 + 0.5 * Math.sin(st.time * 3); g = Math.round(255 - 74 * k); cx.globalCompositeOperation = 'multiply'; cx.fillStyle = 'rgb(255,' + g + ',' + g + ')'; cx.fillRect(0, 0, e.W, e.H);
      x = ((st.time * 0.36) % 1) * (e.W + 420) - 210; g = cx.createLinearGradient(x - 200, 0, x + 200, 0); g.addColorStop(0, 'rgba(255,40,30,0)'); g.addColorStop(0.5, 'rgba(255,40,30,0.26)'); g.addColorStop(1, 'rgba(255,40,30,0)');
      cx.globalCompositeOperation = 'screen'; cx.fillStyle = g; cx.fillRect(x - 200, 0, 400, e.H); cx.globalCompositeOperation = 'source-over';
    }
    if (jl.hunted) eye(cx, e.sx(me.x), e.sy(me.y) - 88, 1);
    else if (spy) eye(cx, e.sx(me.x), e.sy(me.y) - 88, jl.spot);
    else if (jl.out && O.gaol.covered(map, me)) eye(cx, e.sx(me.x), e.sy(me.y) - 88, 0, 1);
  }

  // ---------------- the floor plan, two pixels to a metre ----------------
  // sounded: an echo locator has made the old pipes show
  function floor(cv, m, me, ja, sounded) {
    var W = cv.width, H = cv.height, g = cv.getContext('2d'), k = m.id + (sounded ? 1 : 0), c = plan[k], x, y, ox, oy, n, D;
    if (!c) {
      c = document.createElement('canvas'); c.width = m.w * 2; c.height = m.h * 2; D = c.getContext('2d');
      m.jail.rooms.forEach(function (r) { if (r.n === 'pipe' && !sounded) return; for (y = Math.max(0, r.y0 - 1); y < r.y1; y++) for (x = r.x0; x < r.x1; x++) { n = m.tiles[y * m.w + x]; if (n === O.mapgen.SOLID) continue; D.fillStyle = n === O.mapgen.PLAT ? '#8d9bb0' : n === O.mapgen.LADDER ? '#d8ae88' : r.n === 'pipe' ? '#1f5a5e' : r.n === 'yard' || r.n === 'back' ? '#1c2433' : '#323e53'; D.fillRect(x * 2, y * 2, n === O.mapgen.LADDER ? 1 : 2, n === O.mapgen.PLAT ? 1 : 2); } });
      if (sounded) ['old', 'end', 'manhole', 'drain'].forEach(function (h) { (m.jail.hatches[h] || []).forEach(function (p) { D.fillStyle = '#60ffb0'; D.fillRect(Math.floor(p.x) * 2 - 1, Math.floor(p.y) * 2 - 3, 4, 3); }); });
      plan[k] = c;
    }
    ox = Math.round(Math.max(0, Math.min(c.width - W, me.x * 2 - W / 2))); oy = Math.round(Math.max(0, Math.min(c.height - H, me.y * 2 - H / 2))); if (c.width < W) ox = -((W - c.width) >> 1); if (c.height < H) oy = -((H - c.height) >> 1);
    g.fillStyle = '#0d1018'; g.fillRect(0, 0, W, H); g.drawImage(c, -ox, -oy);
    for (n in m.jail.doors) { D = m.jail.doors[n]; if (n === 'bars' && !sounded || n === 'breach' && !isOpen(ja, n)) continue; g.fillStyle = isOpen(ja, n) ? '#8fd06a' : '#c4323a'; g.fillRect(D.x0 * 2 - ox, D.y0 * 2 - oy, (D.x1 - D.x0 + 1) * 2, (D.y1 - D.y0 + 1) * 2); }
    m.portals.forEach(function (p) { g.fillStyle = '#ffd36b'; g.fillRect(Math.round(p.x * 2) - ox - 1, Math.round(p.y * 2) - oy - 5, 3, 5); });
    g.fillStyle = '#07090e'; g.fillRect(Math.round(me.x * 2) - ox - 2, Math.round(me.y * 2) - oy - 5, 5, 6); g.fillStyle = '#f4f7fa'; g.fillRect(Math.round(me.x * 2) - ox - 1, Math.round(me.y * 2) - oy - 4, 3, 4);
  }
  return { isOpen: isOpen, nodes: nodes, doors: doors, mid: mid, front: front, floor: floor };
})();
