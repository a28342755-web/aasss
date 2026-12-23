// How the monsters move: idle, walk, run, being hit, dying, and five kinds of attack for every body. A pose is worked out from the time alone, so
// that hair, tails and cloth can follow the body as it was a moment ago. Lengths are pixels of the original pictures, facing right, y down;
// directions are degrees: 0 ahead, 90 down, 180 behind, -90 up.
O.antics = O.part('O.antics=', function () {
  var P = O.puppet, PI = Math.PI, TAU = PI * 2, D = PI / 180, clamp = P.clamp;
  // frames of each: atk a quick blow, hard a heavy one, slam all round, cast from afar, roar a boss calling its own or ending it all
  var NF = { idle: 12, walk: 12, atk: 12, hurt: 4, run: 8, hard: 12, slam: 12, cast: 12, roar: 12, die: 8 }, BLOW = { atk: 1, hard: 1, slam: 1, cast: 1, roar: 1 };
  function S(x) { return Math.sin(x * TAU); } // x in turns
  function C(x) { return Math.cos(x * TAU); }
  function wrap(a) { return a - Math.round(a / TAU) * TAU; }
  function angle(p, q) { return Math.atan2(q[1] - p[1], q[0] - p[0]); }

  // ---------------- the time line of a blow ----------------
  // frames 0-3 gather, 4 is the last moment before it breaks loose, 5 the smear, 6 the blow, 7 holds it, 8-11 the way back
  var GO = [0, 0.32, 0.7, 0.94, 1, 1.07], HIT = [0, 0.55, 1.1, 1], BACK = [0, 0.1, 0.42, 0.78, 0.95, 1], LONG = [0, 0.02, 0.06, 0.3, 0.75, 1], UP = [0, 0, 0, 0, 1, 0.45, 0], HOP = [0, 0, 0, 0, 0, 1, 0.35, 0];
  function on(a, x) { x = clamp(x, 0, a.length - 1); var i = Math.min(a.length - 2, Math.floor(x)); return a[i] + (a[i + 1] - a[i]) * (x - i); }
  function key(c, t, rest, coil, hit) { return t <= 4 ? rest + (coil - rest) * on(GO, t + 1) : t <= 7 ? coil + (hit - coil) * on(HIT, t - 4) : hit + (rest - hit) * on(c.v.hold ? LONG : BACK, t - 7); }
  // the same for a direction: the short way to the coil, from there exactly the way given. Returns the turn away from rest
  function swing(c, t, rest, coil, hit) { var a = wrap(coil * D - rest), b = a + (hit - coil) * D; return t <= 4 ? a * on(GO, t + 1) : t <= 7 ? a + (b - a) * on(HIT, t - 4) : b + (Math.round(b / TAU) * TAU - b) * on(c.v.hold ? LONG : BACK, t - 7); }

  // ---------------- parts ----------------
  function Q(c, a) { return c.po.n[a.n] || (c.po.n[a.n] = {}); }
  function each(c, l, f) { (c.R.by[l] || []).forEach(function (a, k) { if (a !== c.R.T) f(a, Q(c, a), k); }); }
  function one(c, l) { return c.R.by[l] && c.R.by[l][0]; }
  function dir(a, b) { return Math.atan2(a.dir[b][1], a.dir[b][0]); }
  function turn(q, i, v) { q.a = q.a || []; while (q.a.length <= i) q.a.push(0); q.a[i] += v; }
  // a soft part: a wave that runs to the tip and grows on its way, and the pull of the air when the body moves
  function flow(c, a, amp, turns, cyc, pull) {
    var q = Q(c, a), was = 0, b, f, A; for (b = 0; b < a.m; b++) { f = (b + 1) / a.m; A = amp * Math.pow(f, 0.7) * S(cyc * c.ph - f * turns + a.n * 0.17) + (pull ? (typeof pull === 'function' ? pull(b) : pull) * f * Math.sin(dir(a, b)) : 0); turn(q, b, A - was); was = A; }
  }
  function whip(c, a, coil, hit, lag, t) { var q = Q(c, a), b, was = 0, f, v; for (b = 0; b < a.m; b++) { f = (b + 1) / a.m; v = key(c, (t === undefined ? c.t : t) - f * (lag || 0.6), 0, coil, hit) * D * f; turn(q, b, v - was); was = v; } }
  // a foot: on the ground it goes back exactly as fast as the ground does, then it is lifted forward
  function step(c, a, ph, L, duty, lift, dx, pitch) {
    ph -= Math.floor(ph); var A = L * duty, s = (ph - duty) / (1 - duty), x = ph < duty ? A / 2 - L * ph : -A / 2 + A * P.ease(0, 1, s), y = ph < duty ? 0 : -lift * Math.pow(Math.sin(PI * s), 0.8), t = a.J[a.m], q = Q(c, a);
    q.ik = [t[0] + x + (dx || 0), t[1] + y]; q.air = ph >= duty; q.pitch = ph < duty ? 0 : (pitch || 0) * Math.sin(PI * s) * (s < 0.5 ? 1 : -0.4);
  }
  // the longest step these legs can take: each foot reaches so far out from under its hip when the body goes down by a share of its height
  function span(a, sink) { var h = Math.abs(a.J[a.m][1] - a.J[0][1]) * (1 - sink), l = a.sum * 1.02; return Math.sqrt(Math.max(1, l * l - h * h)); }
  function stride(c, ls, A, sink) { ls.split('').forEach(function (l) { each(c, l, function (a) { A = Math.min(A, 2 * span(a, sink)); }); }); return A; }
  function under(a, A, sink, dx) { var o = a.J[0][0] - a.J[a.m][0], s = Math.max(0, span(a, sink) - A / 2); return clamp(dx, o - s, o + s); } // where the middle of its way has to be for that
  function put(c, a, x, y, pitch) { var t = a.J[a.m], q = Q(c, a); q.ik = [t[0] + x, t[1] + y]; q.air = y < -0.6; q.pitch = pitch || 0; }
  // during a blow a foot moves in the air alone: from rest to where it is at the coil, on to where the blow wants it, and back. k: which pair it goes with, late: one pair after the other also in the blow
  function tread(c, coil, hit, k, late) {
    var w = [[k, 0, coil], [late ? 4 + k : 4, coil, hit], [(c.v.hold ? 9 : 8) + k, hit, 0]], x = 0, y = 0, i, g; for (i = 0; i < 3; i++) { g = clamp((c.t - w[i][0]) / 2, 0, 1); if (g > 0) { x = w[i][1] + (w[i][2] - w[i][1]) * g; y = Math.abs(w[i][2] - w[i][1]) > 0.6 ? Math.sin(PI * g) : 0; } }
    return [x, -y * (c.t < 7 ? 2.8 : 1.8) * c.u];
  }
  function legLen(c, ls) { var s = 0, n = 0; ls.split('').forEach(function (l) { var a = one(c, l); if (a) { s += Math.abs(a.J[a.m][1] - a.J[0][1]); n++; } }); return n ? Math.max(3, s / n) : 0; }
  function lean(c, v) { var T = c.po.T; T.a = T.a || [0, 0, 0]; if (c.R.by.B) { T.a[0] += v * 0.35; T.a[1] = (T.a[1] || 0) + v * 0.65; } else T.r = (T.r || 0) + v; }
  function body(c, t, i) { var b = c.v.body || [[0, 0, 0], [0, 0, 0]]; return key(c, t, 0, b[0][i], b[1][i]) * (i < 2 ? c.u : D); }
  function rush(c, lag) { return function (b) { var t = c.t - (b + 1) * (lag || 0.35); return clamp((body(c, t, 0) - body(c, t - 1, 0)) * 0.13, -0.9, 0.9); }; } // how hard the air pulls during a blow
  function air(c, t) { return ((c.v.leap || 0) * on(UP, t) + (c.v.hop || 0) * on(HOP, t)) * c.u; }
  function jaw(c, t, j) { return (t <= 4 ? j[0] * on(GO, t + 1) : t === 5 ? j[1] : key(c, t, 0, j[0], j[2])) * D; }
  function cloth(c, amp, pull) { each(c, 's', function (a) { flow(c, a, amp, 0.6, c.anim === 'run' ? 2 : 1, BLOW[c.anim] ? rush(c) : pull || 0); }); each(c, 'f', function (a) { fire(c, a); }); }
  function fire(c, a) { var q = Q(c, a), k; flow(c, a, 0.2, 0.9, 2, 0); q.ls = []; for (k = 0; k < a.m; k++) q.ls.push(1 + 0.16 * S(2 * c.ph + a.n * 0.31 - k * 0.3) + 0.08 * S(3 * c.ph + k * 0.4)); }
  // wings: + down, - up; which way round that is depends on the side they point to. The outer half comes after the inner
  function side(a) { return a.J[a.m][0] < a.J[0][0] ? -1 : 1; }
  function wings(c, f) { ['w', 'v'].forEach(function (l, far) { each(c, l, function (a, q, k) { turn(q, 0, f(0.12 * far + 0.1 * k) * side(a)); if (a.m > 1) turn(q, 1, (f(0.12 * far + 0.1 * k + 0.7) - f(0.12 * far + 0.1 * k)) * 0.7 * side(a)); }); }); }
  function flap(c, k, amp, mid) { wings(c, function (lag) { return (mid || 0) + amp * S(k * c.ph - lag * 0.24); }); }

  // ---------------- on all fours ----------------
  // body: [forward, down, nose down], h: neck and skull, a c: the front feet, b d the hind ones, each at the coil and at the blow; j: the jaw at the coil, in the smear, after the blow; w: wings
  var BEAST = {
    bite: { body: [[-4, 2, 3], [8, -0.5, -2]], h: [[-24, -10], [18, 4]], j: [10, 46, 0], a: [[0, 0], [7, 0]], c: [[-1, 0], [9, 0]], fang: 1 },
    claw: { body: [[-3, 1, -12], [6, 1, 6]], h: [[-10, -8], [14, 0]], j: [8, 22, 14], a: [[-2, -11], [13, -1]], c: [[0, 0], [5, 0]], w: [-14, 10], arc: 'a', rip: 1 },
    pounce: { body: [[-4, 5, 3], [13, -6, -12]], h: [[8, -14], [2, 12]], j: [6, 30, 24], a: [[0, 0], [20, -7]], c: [[0, 0], [22, -10]], b: [[0, 0], [4, 0]], d: [[0, 0], [2, 0]], w: [-24, 30], arc: 'a', rip: 1 },
    charge: { body: [[-8, 3, 5], [18, 0, -3]], h: [[22, 10], [-6, -6]], j: [0, 6, 6], a: [[-4, 0], [21, -2]], c: [[-3, 0], [24, 0]], b: [[0, 0], [8, 0]], d: [[0, 0], [12, 0]], w: [-10, -20], streak: 1, quake: 1 },
    gore: { body: [[-5, 1, 7], [11, -1, -7]], h: [[34, 12], [-34, -10]], j: [0, 0, 10], a: [[-3, -4], [9, 0]], c: [[0, 0], [11, 0]], b: [[0, 0], [3, 0]], w: [-10, 14], arc: 'h' },
    stomp: { body: [[-4, -2, -30], [2, 3, 6]], h: [[-14, -4], [20, 4]], j: [16, 26, 10], a: [[3, -13], [3, 0]], c: [[7, -15], [4, 0]], w: [-34, 26], hind: 1, quake: 2 },
    kick: { body: [[-4, -2, -36], [5, -2, -18]], h: [[-8, -4], [12, 10]], j: [8, 18, 10], a: [[4, -16], [18, -13]], c: [[6, -14], [16, -17]], w: [-40, 34], hind: 1, arc: 'a' },
    dig: { body: [[-2, 4, 12], [7, -2, -14]], h: [[16, 8], [-14, -6]], a: [[5, 0], [14, -13]], c: [[4, 0], [12, -9]], arc: 'a', rip: 1, quake: 1 },
    howl: { body: [[-1, 3, 4], [0, -1, -7]], h: [[24, 10], [-48, -16]], j: [0, 24, 32], w: [16, -30], hold: 1, voice: 1 },
    breath: { body: [[-3, 1, -5], [4, 1, 1]], h: [[-34, -14], [5, -4]], j: [6, 34, 40], a: [[0, 0], [2, 0]], w: [-16, 14], hold: 1, orb: 'm' },
    gust: { body: [[-2, -3, -20], [3, 1, 3]], h: [[-10, -8], [14, 4]], j: [6, 20, 12], a: [[2, -8], [2, 0]], c: [[4, -9], [2, 0]], w: [-52, 74], hind: 1, wind: 1 },
    tongue: { body: [[-3, 2, 6], [4, -1, -6]], h: [[10], [-12]], e: [0.3, 2.4, 0], line: 1 }
  };
  function beast(c) {
    var R = c.R, T = c.po.T, by = R.by, u = c.u, ph = c.ph, L = legLen(c, 'ac'), Lb = legLen(c, 'bd') || L, J = R.T.J, m = c.anim, heavy = c.how === 'heavy', two = !by.b && !by.d, winged = by.w || by.v, v = c.v, t = c.t, k = 2;
    var gait = { a: 0.25, b: 0, c: 0.75, d: 0.5 }, mv = m === 'walk' || m === 'run', off = c.fly ? 3 * u : 0;
    T.px = (J[0][0] + J[2][0]) / 2; T.py = J[1][1]; T.a = [0, 0, 0]; T.r = 0; T.x = 0; T.y = -off;
    function hang(a, q) { q.a = [0.42 + 0.14 * S(k * ph + a.n * 0.23), 0.36 + 0.1 * S(k * ph - 0.15 + a.n * 0.23)]; }
    function nod(amp) {
      var f = m === 'walk' ? 2 : 1; each(c, 'h', function (a, q, i) { turn(q, 0, amp * S(f * ph - 0.16 - i * 0.21) + (m === 'run' ? 0.05 : 0)); if (a.m > 1) turn(q, 1, -amp * 0.7 * S(f * ph - 0.26 - i * 0.21)); });
      each(c, 'j', function (a, q) { turn(q, 0, 0.05 + 0.045 * S((c.how === 'pant' ? 3 : 1) * ph)); });
    }
    if (BLOW[m]) {
      var B = v.body, hd = v.h || [[0, 0], [0, 0]], W = v.w || [-8, 8];
      T.x = body(c, t, 0); T.y += body(c, t, 1) - air(c, t); T.r = body(c, t, 2); if (by.b && v.hind) { T.px = J[0][0]; T.py = J[0][1] + 2; }
      T.a[1] = key(c, t, 0, B[0][2] * 0.35, B[1][2] * 0.35) * D;
      ['a', 'c', 'b', 'd'].forEach(function (l) { each(c, l, function (a, q) {
        if (c.fly && !v[l]) { q.a = [0.4, 0.3]; return; } var f = v[l] || [[0, 0], [0, 0]], w = tread(c, f[0][0] * u, f[1][0] * u, l === 'a' || l === 'd' ? 0 : 1), x = w[0], y = w[1];
        if (t < 7 && f[0][1] < -2 || f[1][1] < -2) { x = key(c, t, 0, f[0][0], f[1][0]) * u; y = key(c, t, 0, f[0][1], f[1][1]) * u; } // a paw that is raised
        put(c, a, x, Math.min(0, y) - off - air(c, t), y < -2 ? 0.3 : 0); q.knee = l === 'a' || l === 'c' || two ? -1 : 1;
      }); });
      each(c, 'h', function (a, q, i) { var tt = t - i * 0.7; turn(q, 0, key(c, tt, 0, hd[0][0], hd[1][0]) * D); if (a.m > 1) turn(q, 1, key(c, tt, 0, hd[0][1] || 0, hd[1][1] || 0) * D); });
      each(c, 'j', function (a, q) { turn(q, 0, jaw(c, t, v.j || [0, 0, 0])); });
      each(c, 't', function (a) { flow(c, a, 0.12, 0.5, 1, function (b) { return -key(c, t - b * 0.3, 0, -0.5, 0.7); }); });
      wings(c, function (lag) { return key(c, t - lag, 0, W[0], W[1]) * D; }); tongue(c); cloth(c, 0.08); return;
    }
    if (c.fly && winged) { // on the wing: the legs hang and trail, the body rises as the wings go down
      T.y += 1.8 * u * C(k * ph + 0.06); T.r = (mv ? 0.12 : 0.02) + 0.03 * S(k * ph); ['a', 'b', 'c', 'd'].forEach(function (l) { each(c, l, hang); }); flap(c, k, mv ? 0.62 : 0.5, 0.06); nod(0.05); each(c, 't', function (a) { flow(c, a, 0.2, 0.55, 1, mv ? -0.3 : 0); });
    } else if (mv) {
      var run = m === 'run', duty = run ? 0.3 : L < 7 ? 0.5 : 0.62, A = L * (run ? 1.25 : 0.92), sink = run ? 0.2 : 0.1, st, len = { a: L, c: L, b: Lb, d: Lb };
      if (two) gait = { a: 0, c: 0.5 }; else if (run) gait = { b: 0, d: 0.1, c: 0.44, a: 0.55 }; if (R.plan === 'toad') { gait = { b: 0, d: 0.03, a: 0.12, c: 0.15 }; duty = 0.46; A = L * 1.5; }
      A = stride(c, 'abcd', A, sink); st = A / duty; c.pace = st;
      ['a', 'b', 'c', 'd'].forEach(function (l) { each(c, l, function (a, q) { step(c, a, ph + gait[l], st, duty, len[l] * (run ? 0.5 : heavy ? 0.26 : 0.34), under(a, A, sink, (J[l === 'a' || l === 'c' ? 2 : 0][0] - a.J[a.m][0]) * 0.12), 0.6); q.ik[1] -= off; q.knee = l === 'a' || l === 'c' || two ? -1 : 1; }); });
      if (R.plan === 'toad') { T.y += -3.5 * u * Math.max(0, S(ph - 0.42)) + u; T.r = -0.13 * S(ph - 0.3); T.a = [0.05 * S(ph), 0.12 * S(ph - 0.1), 0]; }
      else if (run) { T.y += 1.4 * u * C(ph - 0.28) - 0.6 * u; T.r = (two ? 0.05 : 0.085) * S(ph + 0.12); T.a = [0, (two ? 0.07 : 0.15) * S(ph + 0.02), 0]; }
      else { T.y += (heavy ? 0.9 : 0.55) * u * C(2 * ph + 0.12); T.r = 0.02 * S(2 * ph + 0.05); T.a = [0, (R.plan === 'lizard' ? 0.09 : 0.03) * S(ph), 0]; }
      nod(run ? 0.13 : 0.08); flap(c, 1, run ? 0.2 : 0.07); each(c, 't', function (a) { flow(c, a, 0.2, 0.5, 1, run ? -0.5 : 0); });
    } else {
      T.y += 0.55 * u * (1 + S(ph)); if (c.fly) T.y += 1.4 * u * S(ph); T.a = [0.012 * S(ph), 0.02 * S(ph + 0.1), 0]; ['a', 'b', 'c', 'd'].forEach(function (l) { each(c, l, function (a) { put(c, a, 0, c.fly ? T.y : 0); }); }); nod(0.05); flap(c, 1, 0.05); each(c, 't', function (a) { flow(c, a, 0.2, 0.55, 1); });
    }
    cloth(c, 0.13, m === 'run' ? 0.8 : m === 'walk' ? 0.35 : 0); tongue(c); if (m === 'hurt') shock(c, 5);
    if (m === 'die') { var g = on([0.1, 0.35, 0.65, 0.92, 1.04, 1, 1, 1], c.i); T.y += g * L * 0.72; T.r += -0.1 * g; T.a[1] += 0.14 * g; T.x -= 5 * u * g; ['a', 'b', 'c', 'd'].forEach(function (l, k) { each(c, l, function (a) { put(c, a, (k % 2 ? 5 : -3) * u * g, 0); }); }); each(c, 'h', function (a, q) { turn(q, 0, 0.95 * g); }); flap(c, 0, 0, 0.6 * g); }
  }
  function tongue(c) { if (c.R.plan === 'toad' || c.R.plan === 'mimic') each(c, 'e', function (a, q) { var e = c.v.line && c.v.e; if (e) lash(c, a, q, e); else flow(c, a, 0.16, 0.7, 1); }); }
  function lash(c, a, q, e) { var b, was = 0, k = key(c, c.t, 0, 0.3, 1), A; for (b = 0; b < a.m; b++) { A = k * wrap(e[2] * D + 0.05 * S(b * 0.3) - dir(a, b)); turn(q, b, A - was); was = A; } q.keep = 1; q.l = key(c, c.t, 1, e[0], e[1]); q.w = q.l > 1.4 ? 0.8 : 1; } // a tongue shoots out straight
  // a hit: thrown back, then up again
  function shock(c, back) { var T = c.po.T, k = [1, 0.8, 0.42, 0.14][c.i] || 0; T.x = (T.x || 0) - back * k * c.u; lean(c, -0.2 * k); each(c, 'h', function (a, q) { turn(q, 0, -0.4 * k); if (a.m > 1) turn(q, 1, 0.12 * k); }); each(c, 'j', function (a, q) { turn(q, 0, 0.5 * k); }); }

  // ---------------- on two legs, floating, or in a robe: whatever has arms ----------------
  // A: directions of the upper arm, the lower arm and what is held, at the coil and at the blow; D: the other arm; k: what is held stays upright
  var HUMAN = {
    slash: { body: [[-3, 1, -10], [6, 1.5, 13]], A: [[-120, -140, -165], [32, 12, 38]], D: [[55, 10], [125, 100]], step: 7, h: [6, -4], arc: 'X' },
    rise: { body: [[-2, 3, 12], [6, -1, -9]], A: [[135, 110, 150], [-30, -45, -55]], D: [[40, -10], [140, 120]], step: 6, h: [-6, 4], arc: 'X' },
    stab: { body: [[-5, 1, -5], [9, 2, 13]], A: [[150, 25, 3], [6, -3, 0]], D: [[30, -20], [140, 110]], step: 10, h: [0, -6], arc: 'X', line: 1 },
    chop: { body: [[-3, -1, -17], [6, 3, 22]], A: [[-105, -130, -150], [44, 34, 62]], D: [[-80, -110], [60, 40]], step: 6, h: [8, -10], arc: 'X', quake: 1 },
    whirl: { body: [[-2, 3, 10], [2, 1, -5]], A: [[172, 178, 184], [6, 2, -6]], D: [[20, -10], [175, 170]], step: 4, ring: 1 },
    smash: { body: [[-2, 4, 8], [5, 4, 26]], A: [[-108, -128, -145], [46, 38, 58]], D: [[-95, -110], [56, 44]], step: 5, h: [-8, -10], leap: 13, arc: 'X', quake: 2 },
    jab: { body: [[-4, 1, -9], [8, 1, 13]], A: [[160, 55, 20], [2, -4, 0]], D: [[10, -50], [135, 60]], step: 8, arc: 'A', line: 1 },
    hook: { body: [[-4, 0, -14], [7, 1, 15]], A: [[142, 118, 140], [6, -14, -12]], D: [[30, -20], [140, 90]], step: 7, arc: 'X' },
    pound: { body: [[-1, -3, -16], [5, 4, 24]], A: [[-95, -70, -90], [60, 82, 80]], D: [[-115, -85, -90], [56, 78, 80]], h: [14, -12], quake: 2, arc: 'A' },
    claw: { body: [[-3, 0, -12], [7, 1, 15]], A: [[-100, -135, -120], [48, 25, 30]], D: [[70, 20], [135, 110]], step: 7, arc: 'A', rip: 1 },
    rake: { body: [[-4, 3, -4], [9, 1, 18]], A: [[-110, -140, -120], [50, 30, 30]], D: [[-90, -130, -110], [35, 10, 20]], late: 0.8, step: 9, arc: 'A', rip: 1 },
    shoot: { body: [[1, 1, 4], [-4, 0, -8]], A: [[30, -3, 0], [5, -20, -20]], D: [[45, 5], [30, -10]], shot: 1 },
    throw: { body: [[-5, 0, -18], [7, 1, 17]], A: [[-140, -175, -150], [18, 30, 30]], D: [[0, -20], [130, 110]], step: 8, let: 1 },
    cast: { body: [[-2, -1, -9], [4, 1, 10]], A: [[-40, -62, -84], [8, -12, -42]], D: [[-20, -60], [-5, -15]], orb: 'X' },
    hex: { body: [[-1, -2, -12], [5, 0, 13]], A: [[-14, -52, -60], [4, -6, 0]], D: [[-150, -118, -100], [150, 170, 170]], orb: 'A' },
    raise: { body: [[0, 3, 12], [0, -2, -9]], A: [[75, 40, 20], [-62, -88, -88]], D: [[85, 60, 60], [-118, -92, -92]], h: [12, -16], hold: 1, orb: 'X', voice: 1 },
    shout: { body: [[-1, 3, 14], [1, -1, -13]], A: [[70, -10, -20], [48, 20, 20]], D: [[80, 10, 10], [150, 120, 120]], h: [16, -26], j: [0, 30, 34], hold: 1, voice: 1 },
    blow: { body: [[-1, 1, -10], [2, 0, 8]], h: [-12, 8], D: [[60, 20], [150, 120]], hold: 1, voice: 1 },
    bash: { body: [[-4, 1, -8], [11, 1, 13]], A: [[125, 45, 'k'], [2, 0, 'k']], D: [[110, 70], [140, 110]], step: 11, streak: 1 },
    gore: { body: [[-5, 2, 14], [13, 2, 30]], h: [14, -26], A: [[110, 60, 40], [150, 130, 120]], D: [[110, 70, 60], [155, 130, 120]], step: 13, streak: 1 },
    bite: { body: [[-4, 1, -12], [10, 2, 20]], h: [-20, 8], j: [12, 50, 2], A: [[60, 10, 0], [130, 110, 90]], D: [[80, 20, 20], [140, 120, 110]], step: 10, fang: 1 },
    spew: { body: [[-3, 0, -13], [4, 1, 14]], h: [-20, 6], j: [10, 44, 34], A: [[70, 20, 10], [120, 90, 80]], D: [[80, 30, 30], [130, 100, 100]], hold: 1, orb: 'm' },
    pounce: { body: [[-4, 6, 16], [13, 0, 12]], A: [[-80, -110, -110], [28, 12, 20]], D: [[-100, -125, -120], [35, 15, 20]], h: [-10, 4], hop: 9, step: 13, arc: 'X', rip: 1 },
    stomp: { body: [[-2, -2, -14], [2, 3, 10]], A: [[20, -20, -30], [70, 60, 50]], D: [[150, 170, 170], [120, 110, 100]], foot: 11, quake: 2 }
  };
  // arms: how much they swing, lift: how high the feet go, bob, lean, duty: how long a foot stays on the ground, A: length of a step in legs
  var HOW = {
    heavy: { duty: 0.62, A: 0.95, lift: 0.3, bob: 1.1, lean: 0.03, arms: 0.2, roll: 0.05 }, dead: { duty: 0.6, A: 0.85, lift: 0.22, bob: 0.6, lean: 0.12, arms: 0.1, roll: 0.05 },
    sly: { duty: 0.5, A: 1.1, lift: 0.45, bob: 0.9, lean: 0.2, arms: 0.3, roll: 0 }, plain: { duty: 0.56, A: 1.05, lift: 0.36, bob: 0.8, lean: 0.06, arms: 0.34, roll: 0 }
  };
  function arm(c, l, w, s, t) {
    var a0 = one(c, l), w0 = one(c, w), h0 = one(c, 'h'); if (l === 'A' && a0 && h0 && s[0][2] !== 'k' && s[0][2] < -100 && a0.sum + (w0 ? w0.sum * 0.8 : 0) < a0.J[0][1] - c.R.box[1] + 4) s = [[-52, -78, w0 ? -98 : s[0][2]], s[1]];
    each(c, l, function (a, q) {
      var ln = c.po.T.a ? body(c, c.t, 2) * 0.35 : 0, A, B; q.keep = 1;
      A = swing(c, t, dir(a, 0), a.m > 1 ? s[0][0] : (s[0][0] + s[0][1]) / 2, a.m > 1 ? s[1][0] : (s[1][0] + s[1][1]) / 2); B = a.m > 1 ? swing(c, t - 0.2, dir(a, 1), s[0][1], s[1][1]) : A; q.a = [A + ln, B - A];
      if (t >= 5 && t < 7 && (c.v.arc || c.v.line)) q.l = 1.08; if (c.t < 5 && wrap(s[0][1] * D) < -1.5) q.z = l === 'A' ? 43 : 41;
    });
    each(c, w, function (a, q, k) { if (k || a.host.k === 'X') { if (c.t < 5 && Q(c, a.host).z) q.z = Q(c, a.host).z - 1; return; } if (c.t < 5 && Q(c, a.host).z) q.z = Q(c, a.host).z - 1; q.keep = 1; var r = angle(a.J[0], a.J[a.m]); q.a = [c.hangs ? 0.25 * S(c.t / 6) : s[0][2] === 'k' || s[0][2] === undefined ? 0 : swing(c, t - 0.1, r, s[0][2], s[1][2])]; });
  }
  function human(c) {
    var R = c.R, T = c.po.T, by = R.by, u = c.u, ph = c.ph, m = c.anim, v = c.v, k = HOW[c.how] || HOW.plain, L = legLen(c, 'ac'), run = m === 'run', mv = m === 'walk' || run, t = c.t, float = !L && !c.base || c.fly, J = R.T.J, off = float ? 3.5 * u : 0, A, st, duty, sink;
    T.a = [0, 0, 0]; T.x = 0; T.y = -off; T.r = 0;
    function leg(l, f) { each(c, l, function (a, q) { f(a, q); q.knee = -1; }); }
    if (BLOW[m]) {
      T.x = body(c, t, 0) * (c.base ? 0.6 : 1); T.y += body(c, t, 1) - air(c, t); lean(c, body(c, t, 2));
      arm(c, 'A', 'X', v.A || [[0, 0], [0, 0]], t); if (!v.A) each(c, 'A', function (a, q) { q.a = [0.06 * S(t / 6), 0]; q.keep = 0; });
      if (v.D) arm(c, 'D', 'Y', v.D[0][2] === undefined ? [v.D[0].concat('k'), v.D[1].concat('k')] : v.D, t - (v.late || 0.15));
      each(c, 'h', function (a, q) { var h = v.h || [4, -4]; turn(q, 0, key(c, t - 0.4, 0, h[0], h[1]) * D - body(c, t - 0.4, 2) * 0.55); }); each(c, 'j', function (a, q) { turn(q, 0, jaw(c, t, v.j || [0, 8, 6])); });
      if (float) { leg('a', dangle); leg('c', dangle); }
      else {
        var hop = air(c, t), go = tread(c, 0, Math.min((v.step || 0) * u, L * 1.1), 0), back = tread(c, 0, Math.max(0, (v.body ? v.body[1][0] : 0) * u - L * 0.75), 1), up = v.foot ? key(c, t, 0, v.foot, 0) * u * Math.min(1, L / 12) : 0;
        leg('a', function (a) { put(c, a, go[0], go[1] - hop - up, up || hop > 2 ? 0.3 : 0); }); leg('c', function (a) { put(c, a, back[0], back[1] - hop, back[1] < -1 || hop > 2 ? 0.35 : 0); });
      }
      each(c, 't', function (a) { flow(c, a, 0.12, 0.5, 1, function (b) { return -key(c, t - b * 0.3, 0, -0.5, 0.7); }); }); each(c, 'e', function (a) { flow(c, a, 0.3, 0.8, 2); });
      wings(c, function (lag) { return key(c, t - lag, 0, -34, 40) * D; }); cloth(c, 0.1); if (v.let) each(c, 'X', function (a, q) { if (t >= 6 && t < 10) q.off = 1; }); return;
    }
    function dangle(a, q) { q.a = [0.24 + 0.12 * S(ph + a.n * 0.21), 0.42 + 0.12 * S(ph - 0.15 + a.n * 0.21)]; }
    if (float) { T.y += 1.9 * u * S(ph); lean(c, (mv ? (run ? 0.34 : 0.22) : 0.03) + 0.03 * S(ph + 0.2)); leg('a', dangle); leg('c', dangle); each(c, 'h', function (a, q) { turn(q, 0, (mv ? -0.12 : 0) + 0.05 * S(ph - 0.2)); }); }
    else if (mv && L) {
      duty = run ? 0.38 : k.duty; A = stride(c, 'ac', Math.max(L * (run ? 1.25 : k.A), R.H * (run ? 0.26 : 0.2)), sink = run ? 0.2 : 0.12); st = A / duty; c.pace = st;
      [['a', 0], ['c', 0.5]].forEach(function (g) { each(c, g[0], function (a, q) { step(c, a, ph + g[1], st, duty, L * (run ? 0.55 : k.lift), under(a, A, sink, (J[0][0] - a.J[a.m][0]) * 0.7), 0.55); q.knee = -1; }); });
      if (!by.c) { T.y -= 5 * u * Math.max(0, S(ph - 0.3)); each(c, 'a', function (a, q) { q.ik = null; q.a = [0.12 * S(ph)]; }); T.r = 0.1 * S(ph - 0.1); }
      T.y += (run ? 1.5 : k.bob) * u * C(2 * ph - (run ? 0.38 : 0.22)) + (run ? -0.4 : 0.5) * u; lean(c, (run ? 0.2 : k.lean) + (k.roll || 0) * S(ph + 0.1) + 0.02 * S(2 * ph));
      each(c, 'h', function (a, q) { turn(q, 0, -(run ? 0.12 : k.lean * 0.6) + 0.045 * S(2 * ph - 0.2)); });
    } else if (mv) { c.pace = R.H * 0.5; T.x = 1.2 * u * S(ph); T.y += 0.7 * u * C(2 * ph); lean(c, 0.07 + 0.05 * S(ph)); each(c, 'h', function (a, q) { turn(q, 0, -0.05 + 0.05 * S(ph - 0.2)); }); }
    else { T.y += 0.5 * u * (1 + S(ph)); lean(c, (c.how === 'sly' ? 0.03 : 0.012) * S(ph + 0.1) + (c.how === 'dead' ? 0.045 * S(ph) : 0)); leg('a', function (a) { put(c, a, 0, 0); }); leg('c', function (a) { put(c, a, 0, 0); }); each(c, 'h', function (a, q) { turn(q, 0, (c.how === 'dead' ? 0.1 : 0.045) * S(ph - 0.18)); }); }
    // arms: against the legs when it walks, with the breath when it stands
    each(c, 'A', function (a, q) { var s = mv && L && !float ? k.arms * (run ? 1.5 : 1) * (by.X ? 0.45 : 1) * C(ph) : 0.05 * S(ph - 0.12); turn(q, 0, s + (float && mv ? 0.3 : 0)); if (a.m > 1) turn(q, 1, s * 0.5 - (run && !by.X ? 0.5 : 0) + 0.035 * S(ph - 0.25)); });
    each(c, 'D', function (a, q) { var s = mv && L && !float ? -k.arms * (run ? 1.5 : 1) * (by.Y ? 0.4 : 1) * C(ph) : -0.05 * S(ph - 0.2); turn(q, 0, s + (float && mv ? 0.35 : 0)); if (a.m > 1) turn(q, 1, s * 0.5 - (run && !by.Y ? 0.5 : 0) - 0.035 * S(ph - 0.3)); });
    ['X', 'Y'].forEach(function (l) { each(c, l, function (a, q, i) { if (i && a.host.k === 'X') return; q.keep = c.hangs ? 1 : 0.65; q.a = [c.hangs ? 0.16 * S(ph - 0.1) : 0.05 * S((mv ? 2 : 1) * ph - 0.3) + (run ? 0.12 : 0)]; }); });
    each(c, 'j', function (a, q) { turn(q, 0, 0.04 + 0.05 * S(ph)); }); each(c, 't', function (a) { flow(c, a, c.base ? 0.16 : 0.2, 0.7, 1, 0); }); each(c, 'e', function (a) { flow(c, a, 0.34, 0.8, mv ? 2 : 1); });
    var fast = R.plan === 'fairy' ? 4 : 1; flap(c, c.fly && (by.w || by.v) ? Math.max(2, fast) : 1, c.fly || fast > 1 ? 0.4 : 0.08, 0); cloth(c, float ? 0.3 : 0.12, run ? 0.8 : mv ? 0.4 : 0);
    if (R.plan === 'mud') { T.r = 0; T.ls = [1 + 0.05 * S(ph), 1 + 0.03 * S(ph - 0.2)]; T.ws = [1 - 0.04 * S(ph), 1 - 0.03 * S(ph - 0.2)]; if (mv) { T.a = [0.1 * S(ph), 0.12 * S(ph - 0.2)]; T.x = 1.5 * u * S(ph); } }
    if (m === 'hurt') { shock(c, 5); each(c, 'A', function (a, q) { turn(q, 0, -0.5 * ([1, 0.8, 0.4, 0.1][c.i] || 0)); }); each(c, 'D', function (a, q) { turn(q, 0, 0.5 * ([1, 0.8, 0.4, 0.1][c.i] || 0)); }); }
    if (m === 'die') {
      var g = on([0.08, 0.25, 0.5, 0.82, 1.03, 0.98, 1, 1], c.i); each(c, 'h', function (a, q) { turn(q, 0, -0.35 * g); });
      if (float || !L) { T.y += off * g; T.ls = [1 - 0.55 * g, 1 - 0.6 * g]; T.ws = [1 + 0.25 * g, 1 + 0.1 * g]; }
      else { T.px = J[0][0] - 2; T.py = R.floor - 3; T.r = -1.42 * g; T.x = -4 * u * g; T.y += 0; ['a', 'c'].forEach(function (l) { each(c, l, function (a, q) { q.ik = null; q.a = [0.1 * g, 0]; }); }); }
      each(c, 'A', function (a, q) { turn(q, 0, -0.7 * g); }); each(c, 'D', function (a, q) { turn(q, 0, 0.6 * g); });
    }
  }
  // feet stay where they are put and legs as long as they are: what is missing the body gives. It is moved, and turned if it lies across its legs, until it can reach all the feet that stand
  function settle(c, f) {
    var S = c.R.sink = c.R.sink || {}, k = c.anim + (c.fly ? 1 : 0), i, e;
    if (c.anim === 'walk' || c.anim === 'run') { if (S[k] === undefined) for (S[k] = i = 0; i < NF[c.anim]; i++) { e = context(c.R, c.cls, c.anim, i); f(e); S[k] = Math.max(S[k], follow(e)); } c.po.T.y += S[k] * 0.7; } // most of it all the way, so that it does not bounce at every step
    follow(c);
  }
  function follow(c) {
    var R = c.R, T = c.po.T, G = P.pose(R, c.po), legs = [], C = [0, 0], c0, th = 0, wr, i, px = T.px === undefined ? R.T.J[0][0] : T.px, py = T.py === undefined ? R.T.J[0][1] : T.py, x0 = 1e9, x1 = -1e9;
    R.line.forEach(function (a) { var g = G.T[a.n].want, h = G.T[a.n].hip; if (!g || c.po.n[a.n].air) return; legs.push([h[0], h[1], h[0] + g[0], h[1] + g[1], g[2]]); C[0] += h[0]; C[1] += h[1]; x0 = Math.min(x0, h[0]); x1 = Math.max(x1, h[0]); }); if (!legs.length) return 0;
    C = c0 = [C[0] / legs.length, C[1] / legs.length]; wr = R.T.across && x1 - x0 > 6 ? 4 / ((x1 - x0) * (x1 - x0)) : 0;
    for (i = 0; i < 24; i++) { var most = 0; legs.forEach(function (l) {
      var s = Math.sin(th), k = Math.cos(th), X = l[0] - c0[0], Y = l[1] - c0[1], rx = X * k - Y * s, ry = X * s + Y * k, dx = l[2] - C[0] - rx, dy = l[3] - C[1] - ry, d = Math.sqrt(dx * dx + dy * dy), e = d - l[4]; if (e < 0.02) return;
      dx /= d; dy /= d; var q = rx * dy - ry * dx, g = e / (1 + wr * q * q); C = [C[0] + dx * g, C[1] + dy * g]; th = clamp(th + wr * q * g, -0.3, 0.3); most = Math.max(most, e);
    }); if (most < 0.05) break; }
    var s = Math.sin(th), k = Math.cos(th), X = c0[0] - px - (T.x || 0), Y = c0[1] - py - (T.y || 0), dy = C[1] - py - (T.y || 0) - X * s - Y * k; T.x = C[0] - px - X * k + Y * s; T.y = (T.y || 0) + dy; T.r = (T.r || 0) + th; return C[1] - c0[1];
  }
  // nothing that is swung goes into the ground
  // nothing sinks into the ground: the body is lifted, what hangs on it turns away. The little that is left is pressed flat when it is drawn (puppet.js)
  function clear(c) {
    var R = c.R, G = P.pose(R, c.po), d = P.depth(R, G, R.T), i; if (d > 1) { c.po.T.y = (c.po.T.y || 0) - d + 0.6; follow(c); G = P.pose(R, c.po); } // as far as the feet can follow
    function away(q, all) { // the smallest turn that keeps them all out
      var a0, best, at0 = 0, k, d; function sink() { return Math.max.apply(0, all.map(function (e) { P.stand(G, e, Q(c, e)); return P.depth(R, G, e); })); }
      turn(q, 0, 0); a0 = q.a[0]; best = sink(); for (i = 1; i <= 28 && best > 1.2; i++) { q.a[0] = a0 + (k = (i + 1 >> 1) * (i & 1 ? 0.08 : -0.08)); d = sink(); if (d < best - 0.3) { best = d; at0 = k; } } q.a[0] = a0 + at0; return sink();
    }
    R.line.forEach(function (a) {
      if (a === R.T || a === R.T.still) return; var q = Q(c, a); P.stand(G, a, q); if (q.ik || (G.off && G.off[a.n]) || P.depth(R, G, a) <= 1.2) return;
      if (away(q, [a]) > 2.5 && a.grip && /[AD]/.test(a.host.k)) away(Q(c, a.host), [a.host, a]);
    });
  }

  // ---------------- birds, bats, butterflies ----------------
  var FLYER = {
    dive: { body: [[-6, -8, -24], [13, 5, 26]], w: [-38, 24], legs: [-10, 30], h: [-8, -10], streak: 1 },
    talon: { body: [[-5, -7, 16], [9, 1, -24]], w: [-45, 40], legs: [20, -70], h: [6, 14], rip: 1, arc: 'a' },
    gust: { body: [[-3, -5, -14], [1, -1, 8]], w: [-62, 78], legs: [0, 20], h: [6, -6], wind: 1 },
    peck: { body: [[-4, -3, -10], [10, 3, 16]], w: [-24, 26], h: [-22, 20], legs: [5, 15], fang: 1 },
    screech: { body: [[-2, 1, 8], [2, -3, -16]], w: [20, -40], h: [14, -20], legs: [0, 20], hold: 1, voice: 1 },
    spit: { body: [[-3, -2, -14], [3, 0, 12]], w: [-30, 30], h: [-16, 10], legs: [0, 20], orb: 'm' },
    dash: { body: [[-8, -2, -16], [17, 0, 10]], w: [-30, 40], legs: [0, 40], h: [0, 0], streak: 1 }
  };
  function flyer(c) {
    var R = c.R, T = c.po.T, u = c.u, ph = c.ph, m = c.anim, v = c.v, t = c.t, mv = m === 'walk' || m === 'run', J = R.T.J, crow = R.plan === 'crow', k = R.plan === 'bat' || R.plan === 'butterfly' ? 3 : 2, off = 4 * u, n; if (m === 'run') k = 2;
    T.a = [0, 0, 0]; T.px = J[1][0]; T.py = J[1][1]; T.x = 0; T.y = -off; T.r = 0;
    function legs(f) { ['a', 'c'].forEach(function (l, i) { each(c, l, function (a, q) { q.a = [f(i), 0.3 + 0.08 * S(ph * 2 - 0.1 - i * 0.2)]; }); }); }
    var open = crow ? 1.45 : 0; // a folded wing is lifted and spread
    if (crow) ['w', 'v'].forEach(function (l) { each(c, l, function (a, q) { q.l = l === 'v' ? 1.05 : 1.2; q.w = 1.45; if (l === 'v') { q.x = 6; q.y = -1; } }); });
    if (BLOW[m]) {
      T.x = body(c, t, 0); T.y += body(c, t, 1); T.r = body(c, t, 2); each(c, 'h', function (a, q) { turn(q, 0, key(c, t - 0.3, 0, v.h[0], v.h[1]) * D - T.r * 0.5); });
      wings(c, function (lag) { return -open + key(c, t - lag, 0, v.w[0], v.w[1]) * D * (crow ? 0.8 : 1); }); legs(function (i) { return key(c, t - i * 0.4, 0.2, v.legs[0], v.legs[1]) * D; }); each(c, 't', function (a) { flow(c, a, 0.1, 0.5, 1, function (b) { return -key(c, t - b * 0.3, 0, -0.4, 0.5); }); }); cloth(c, 0.08); return;
    }
    n = c.how === 'glide' ? 1 : k; T.y += 1.9 * u * C(n * ph + 0.08) + 0.8 * u * S(ph); T.r = (mv ? 0.16 : 0) + 0.035 * S(n * ph + 0.1); flap(c, n, (mv ? 0.62 : 0.55) * (crow ? 0.95 : 1), -open + (crow ? 0.2 : 0.14)); legs(function (i) { return (mv ? 0.6 : 0.16) + 0.1 * S(ph - i * 0.2); });
    each(c, 'h', function (a, q) { turn(q, 0, (mv ? -0.1 : 0) - 0.04 * S(n * ph)); }); each(c, 't', function (a) { flow(c, a, 0.14, 0.4, n, mv ? -0.2 : 0); }); cloth(c, 0.18, mv ? 0.7 : 0.1); each(c, 'X', function (a, q) { q.a = [0.03 * S(ph)]; });
    if (m === 'hurt') shock(c, 6);
    if (m === 'die') { var g = on([0.05, 0.2, 0.45, 0.75, 1, 1, 1, 1], c.i); T.y += off * g + 3 * u * g; T.r = -2.4 * g; T.x = -5 * u * g; }
  }

  // ---------------- worms, snakes, sea serpents ----------------
  var SNAKE = {
    strike: { n: [-42, 50], h: [8, -34], l: [0.94, 1.2], x: [-3, 5], j: [12, 52, 4], fang: 1 },
    lunge: { n: [-62, 72], h: [14, -50], l: [0.86, 1.32], x: [-6, 10], j: [10, 56, 4], fang: 1, streak: 1 },
    slam: { n: [-36, 92], h: [-16, 4], l: [1.12, 1.06], x: [-3, 4], j: [6, 10, 6], quake: 2 },
    spit: { n: [-30, 24], h: [-26, 6], l: [0.97, 1.06], x: [-3, 3], j: [16, 48, 36], orb: 'm' },
    hiss: { n: [22, -24], h: [18, -14], l: [0.92, 1.08], x: [-1, 1], j: [8, 52, 50], hold: 1, voice: 1 }
  };
  function snake(c) {
    var R = c.R, T = c.po.T, u = c.u, ph = c.ph, m = c.anim, v = c.v, t = c.t, mv = m === 'walk' || m === 'run', n = R.T.trunk ? R.T : null, off = c.fly ? 3.5 * u : 0, M = n ? n.m : 2, b, f, was = 0, ls = [];
    T.a = []; T.x = 0; T.y = -off; T.r = 0;
    function coil(cc, hit, lag) { was = 0; for (b = 0; b < M; b++) { f = (b + 1) / M; var A = key(c, t - f * (lag || 0.5), 0, cc, hit) * D * f; T.a.push(A - was); was = A; } }
    if (BLOW[m]) {
      T.x = key(c, t, 0, v.x[0], v.x[1]) * u; if (n) { coil(v.n[0], v.n[1]); for (b = 0; b < M; b++) ls.push(key(c, t, 1, v.l[0], v.l[1])); T.ls = ls; } else T.r = key(c, t, 0, v.n[0], v.n[1]) * D * 0.1;
      each(c, 'h', function (a, q) { turn(q, 0, key(c, t - 0.3, 0, v.h[0], v.h[1]) * D); }); each(c, 'j', function (a, q, i) { turn(q, 0, jaw(c, t, v.j) * (R.by.j.length > 1 && !i ? -0.8 : 1)); });
      each(c, 'e', function (a, q, i) { if (R.plan === 'coil' && !n) { whip(c, a, v.n[0] * (0.8 + 0.1 * i), v.n[1] * (a.J[a.m][0] > R.T.J[0][0] - 4 ? 1.1 : 0.7), 0.6, t - (i % 3) * 0.35); q.l = key(c, t - (i % 3) * 0.35, 1, 0.92, 1.18); } else flow(c, a, 0.4, 0.8, 2); });
      each(c, 't', function (a) { flow(c, a, 0.16, 0.8, 1, function (b) { return key(c, t - b * 0.3, 0, 0.3, -0.35); }); }); wings(c, function (lag) { return key(c, t - lag, 0, -30, 34) * D; }); each(c, 'a', fin); each(c, 'c', fin); cloth(c, 0.12); return;
    }
    function fin(a, q) { q.a = [0.16 * S(2 * ph + a.n * 0.2)]; }
    var amp = mv ? 0.24 : 0.12; for (b = 0; b < M; b++) { f = (b + 1) / M; var A = amp * f * S(ph - f * 0.55) + (mv ? 0.12 * f : 0); T.a.push(A - was); was = A; ls.push(1 + (mv ? 0.05 : 0.025) * S(ph - f * 0.9)); }
    if (n) T.ls = ls; else { T.a = [0, 0, 0]; T.ls = [1 + 0.02 * S(ph), 1]; }
    T.y += (c.fly ? 1.8 : 0.4) * u * S(ph - 0.1); if (mv) { T.x = 2 * u * S(ph - 0.15); c.pace = R.H * 0.55; }
    each(c, 'h', function (a, q) { turn(q, 0, -was * 0.7 + 0.06 * S(ph - 0.35)); }); each(c, 'j', function (a, q, i) { turn(q, 0, (0.06 + 0.07 * S(ph)) * (R.by.j.length > 1 && !i ? -1 : 1)); }); each(c, 't', function (a) { flow(c, a, mv ? 0.36 : 0.16, 0.9, 1); });
    each(c, 'e', function (a) { flow(c, a, R.plan === 'coil' && !n ? 0.22 : 0.5, 0.6, R.plan === 'coil' && !n ? 1 : 2); }); flap(c, c.fly ? 2 : 1, c.fly ? 0.45 : 0.1, 0); each(c, 'a', fin); each(c, 'c', fin); cloth(c, 0.18, mv ? 0.3 : 0);
    if (m === 'hurt') { var s = [1, 0.8, 0.4, 0.1][c.i] || 0; for (b = 0; b < M; b++) T.a[b] -= 0.6 * s / M; each(c, 'e', function (a, q) { turn(q, 0, -0.35 * s); }); shock(c, 3); }
    if (m === 'die') { var g = on([0.08, 0.25, 0.5, 0.82, 1.03, 0.98, 1, 1], c.i); for (b = 0; b < M; b++) T.a[b] += 1.5 * g / M; T.ls = T.ls.map(function (x) { return x * (1 - 0.25 * g); }); each(c, 'e', function (a, q) { turn(q, 0, (a.J[a.m][0] > R.cx ? 1 : -1) * 0.9 * g); q.l = 1 - 0.2 * g; }); }
  }

  // ---------------- fish ----------------
  var FISH = {
    bite: { body: [[-7, 0, -8], [13, 1, 8]], j: [10, 50, 2], t: [-30, 40], fang: 1 },
    ram: { body: [[-11, 2, -12], [19, 0, 4]], j: [4, 10, 4], t: [-45, 50], streak: 1 },
    slap: { body: [[-3, -4, 24], [8, 3, -38]], j: [6, 14, 6], t: [-50, 70], arc: 't' },
    thrash: { body: [[-2, -5, -26], [4, 4, 20]], j: [16, 44, 20], t: [-60, 80], quake: 1 },
    spit: { body: [[-3, 0, -16], [-5, 0, 8]], j: [14, 46, 34], t: [20, -30], orb: 'm' },
    roar: { body: [[-2, 1, 10], [1, -1, -16]], j: [6, 52, 50], t: [20, -30], hold: 1, voice: 1 }
  };
  function fish(c) {
    var R = c.R, T = c.po.T, u = c.u, ph = c.ph, m = c.anim, v = c.v, t = c.t, mv = m === 'walk' || m === 'run', J = R.T.J, k = m === 'run' ? 2 : 1; T.px = J[1][0]; T.py = J[1][1]; T.x = 0; T.y = -3 * u; T.r = 0; T.a = [0, 0, 0];
    function fin(a, q, i) { q.a = [0.3 * S(k * ph + i * 0.2 + (a.k === 'c' ? 0.15 : 0)) + 0.1]; }
    if (BLOW[m]) {
      T.x = body(c, t, 0); T.y += body(c, t, 1); T.r = body(c, t, 2); T.a = [key(c, t, 0, 0.12, -0.12), key(c, t - 0.4, 0, -0.12, 0.12), 0]; each(c, 'j', function (a, q) { turn(q, 0, jaw(c, t, v.j)); });
      each(c, 'h', function (a, q) { turn(q, 0, key(c, t, 0, -12, 4) * D); }); each(c, 't', function (a, q) { whip(c, a, v.t[0], v.t[1], 0.7); q.l = key(c, t, 1, 0.75, 1.1); }); each(c, 'e', function (a) { flow(c, a, 0.2, 0.7, 1, rush(c)); }); each(c, 'a', fin); each(c, 'c', fin); cloth(c, 0.12); return;
    }
    var w = mv ? 1 : 0.6; T.y += 1.6 * u * S(ph); T.r = 0.03 * S(ph + 0.2) + (mv ? 0.02 : 0); T.a = [0.09 * w * S(k * ph), 0.07 * w * S(k * ph - 0.3), 0];
    each(c, 't', function (a, q) { flow(c, a, 0.42 * w, 0.4, k); q.l = 0.86 + 0.16 * C(2 * k * ph + 0.1); }); each(c, 'a', fin); each(c, 'c', fin); each(c, 'j', function (a, q) { turn(q, 0, 0.05 + 0.07 * S(ph)); }); each(c, 'h', function (a, q) { turn(q, 0, -0.03 * S(k * ph - 0.1)); }); each(c, 'e', function (a) { flow(c, a, 0.16, 0.6, 1, mv ? 0.2 : 0); }); cloth(c, 0.16, 0);
    if (m === 'hurt') shock(c, 6); if (m === 'die') { var g = on([0.05, 0.2, 0.45, 0.8, 1, 1, 1, 1], c.i); T.r = -PI * g; T.y += 2 * u * g; }
  }

  // ---------------- squids, octopuses, jellyfish, and all that is mostly tentacles ----------------
  var REACH = {
    lash: { body: [[-4, -2, -10], [6, 1, 10]], e: [-95, 62, 1.25], arc: 'e' },
    grab: { body: [[-6, 0, -6], [9, 0, 8]], e: [50, -34, 1.5], streak: 1 },
    slam: { body: [[0, 3, 0], [1, 4, 6]], e: [-120, 40, 1.12], all: 1, leap: 9, quake: 2 },
    ink: { body: [[3, -2, 10], [-6, 0, -12]], e: [36, -30, 1.1], all: 1, sq: [[0.82, 1.16], [1.16, 0.9]], orb: 'm' },
    writhe: { body: [[0, 3, 0], [0, -3, 0]], e: [40, -60, 1.15], all: 1, hold: 1, voice: 1, sq: [[0.9, 1.1], [1.12, 1.04]] }
  };
  function reach(c) {
    var R = c.R, T = c.po.T, u = c.u, ph = c.ph, m = c.anim, v = c.v, t = c.t, mv = m === 'walk' || m === 'run', off = (c.fly || R.plan === 'jelly' ? 4 : R.plan === 'octo' ? 0 : 3) * u, J = R.T.J, cx = R.cx; T.x = 0; T.y = -off; T.r = 0; T.a = [0, 0, 0]; T.px = J[1][0]; T.py = J[1][1];
    function out(a) { return a.J[a.m][0] >= a.J[0][0] ? 1 : -1; }
    if (BLOW[m]) {
      T.x = body(c, t, 0); T.y += body(c, t, 1) - air(c, t); T.r = body(c, t, 2); if (v.sq) { T.ls = [key(c, t, 1, v.sq[0][0], v.sq[1][0]), key(c, t, 1, v.sq[0][0], v.sq[1][0])]; T.ws = [key(c, t, 1, v.sq[0][1], v.sq[1][1]), key(c, t, 1, v.sq[0][1], v.sq[1][1])]; }
      each(c, 'h', function (a, q) { turn(q, 0, -body(c, t - 0.4, 2) * 0.8); q.l = key(c, t, 1, 0.9, 1.08); });
      each(c, 'e', function (a, q, i) { var s = out(a), front = a.J[a.m][0] > cx - 2, late = (i % 3) * 0.3; if (v.all || front) { whip(c, a, v.e[0] * s, v.e[1] * s, 0.8, t - late); q.l = key(c, t - late, 1, 0.9, v.e[2]); } flow(c, a, 0.16, 0.7, 1); }); cloth(c, 0.1); return;
    }
    var beat = P.ease(0, 1, S(ph) * 0.5 + 0.5); T.y += (off ? 2.2 : 0.6) * u * S(ph + 0.05); T.r = (mv ? 0.12 : 0) + 0.02 * S(ph); T.ls = [0.96 + 0.09 * beat, 0.96 + 0.09 * beat]; T.ws = [1.05 - 0.09 * beat, 1.05 - 0.09 * beat]; if (mv) c.pace = R.H * 0.6;
    each(c, 'h', function (a, q) { q.a = [0.04 * S(ph - 0.2)]; q.l = 0.97 + 0.07 * beat; q.w = 1.03 - 0.05 * beat; }); each(c, 'e', function (a, q, i) { flow(c, a, mv ? 0.42 : 0.3, 0.75, 1, mv ? 0.3 : 0); turn(q, 0, out(a) * (0.14 - 0.24 * beat) * (R.plan === 'jelly' ? 0.5 : 0.8)); }); cloth(c, 0.15);
    if (m === 'hurt') { shock(c, 5); each(c, 'e', function (a, q) { turn(q, 0, -out(a) * 0.4 * ([1, 0.8, 0.4, 0.1][c.i] || 0)); }); }
    if (m === 'die') { var g = on([0.05, 0.2, 0.45, 0.8, 1.04, 1, 1, 1], c.i); T.y += off * g; T.ls = [1 - 0.5 * g, 1 - 0.45 * g]; T.ws = [1 + 0.25 * g, 1 + 0.15 * g]; each(c, 'e', function (a, q) { turn(q, 0, -out(a) * 0.35 * g); }); each(c, 'h', function (a, q) { turn(q, 0, -0.7 * g); }); }
  }

  // ---------------- crabs, scorpions, spiders, crawlers, and the bot on its thin legs ----------------
  // A D: what the pincers do: turns of the first two joints, moved by x y, stretched
  var BUG = {
    pinch: { body: [[-4, 0, -4], [7, 1, 5]], A: [[-38, 34, -3, -2, 0.92], [6, -20, 5, 0, 1.22]], D: [[-20, 20, 0, 0, 1], [10, -10, 3, 0, 1.1]], arc: 'A' },
    shears: { body: [[-5, 1, -5], [9, 1, 6]], A: [[-50, 40, -3, -3, 0.9], [14, -26, 5, 0, 1.2]], D: [[-60, 40, -2, -3, 0.9], [16, -26, 7, 0, 1.25]], arc: 'A', fang: 'A' },
    sting: { body: [[-3, 1, -6], [5, 0, 8]], A: [[-14, 10, 0, 0, 1], [0, 0, 2, 0, 1]], t: [-40, 58, 1.34], arc: 't' },
    charge: { body: [[-8, 3, 4], [16, 0, -4]], A: [[-20, 20, -2, 0, 0.95], [-10, -10, 4, 0, 1.1]], D: [[-20, 20, -2, 0, 0.95], [-10, -10, 4, 0, 1.1]], streak: 1 },
    clamp: { body: [[0, -3, -8], [2, 5, 5]], A: [[-80, -20, 0, -2, 1.1], [22, 10, 2, 0, 1.05]], D: [[-80, -20, 0, -2, 1.1], [22, 10, 2, 0, 1.05]], legs: -6, leap: 8, quake: 2 },
    froth: { body: [[-2, 2, 5], [1, -3, -14]], A: [[-10, 0, 0, 0, 1], [-34, 10, 0, 0, 1]], D: [[-10, 0, 0, 0, 1], [-34, 10, 0, 0, 1]], hold: 1, orb: 'm' },
    stab: { body: [[-4, -2, -18], [6, 2, 10]], legs: -11, reach: 6, fang: 1 },
    leapon: { body: [[-6, 5, 6], [14, -2, -8]], hop: 9, reach: 4, streak: 1, fang: 1 },
    web: { body: [[1, 2, 10], [-3, -2, 16]], q: [-14, 40], orb: 'q' },
    rear: { body: [[0, 2, 6], [0, -3, -22]], legs: -10, hold: 1, voice: 1, A: [[10, 0, 0, 0, 1], [-60, -20, 0, -2, 1.05]], D: [[10, 0, 0, 0, 1], [-60, -20, 0, -2, 1.05]] },
    blast: { body: [[1, 1, 3], [-5, 0, -7]], X: [2, -6], shot: 1 },
    trample: { body: [[-2, -4, -10], [3, 4, 4]], legs: -8, leap: 7, quake: 2 }
  };
  function bug(c) {
    var R = c.R, T = c.po.T, u = c.u, ph = c.ph, m = c.anim, v = c.v, t = c.t, mv = m === 'walk' || m === 'run', J = R.T.J, legs = (R.by.l || []).slice().sort(function (p, q) { return p.J[p.m][0] - q.J[q.m][0]; }), n = legs.length, L = 0, st, duty = 0.5;
    legs.forEach(function (a) { L += (R.floor - a.J[0][1]) / n; }); T.x = 0; T.y = 0; T.r = 0; T.a = [0, 0, 0]; T.px = J[1][0]; T.py = J[1][1]; var A = stride(c, 'l', clamp(L * (m === 'run' ? 1.5 : 0.95), 7, 22), 0.15); st = A / duty;
    if (BLOW[m]) {
      T.x = body(c, t, 0); T.y = body(c, t, 1) - air(c, t); T.r = body(c, t, 2);
      legs.forEach(function (a, i) { var front = i >= n - 2, w = tread(c, 0, clamp(v.body[1][0] * 0.7, -4, 12) * u + (v.reach && front ? v.reach * u : 0), i % 2, true), y = w[1] - air(c, t); if (v.legs && front) y += key(c, t, 0, v.legs, 0) * u; put(c, a, w[0], y); Q(c, a).knee = a.J[a.m][0] >= a.J[0][0] ? -1 : 1; });
      ['A', 'D'].forEach(function (l, i) { each(c, l, function (a, q) { var s = v[l] || v.A || [[0, 0, 0, 0, 1], [0, 0, 0, 0, 1]], tt = t - i * 0.4; q.a = [key(c, tt, 0, s[0][0], s[1][0]) * D, key(c, tt, 0, s[0][1], s[1][1]) * D]; q.x = key(c, tt, 0, s[0][2], s[1][2]) * u; q.y = key(c, tt, 0, s[0][3], s[1][3]) * u; q.l = key(c, tt, 1, s[0][4], s[1][4]); }); });
      each(c, 't', function (a, q) { if (v.t) { whip(c, a, v.t[0], v.t[1], 0.5); q.l = key(c, t, 1, 0.92, v.t[2]); } else flow(c, a, 0.08, 0.5, 1, rush(c)); }); each(c, 'q', function (a, q) { var s = v.q || [4, -4]; q.a = [key(c, t, 0, s[0], s[1]) * D]; if (v.q) q.l = key(c, t, 1, 1.12, 0.9); });
      each(c, 'h', function (a, q) { q.a = [key(c, t, 0, -10, 10) * D]; }); each(c, 'X', function (a, q) { var s = v.X || [0, 0]; q.keep = 1; q.a = [key(c, t, 0, s[0], s[1]) * D]; q.x = key(c, t, 0, 0, v.shot ? -5 : 0); }); cloth(c, 0.12); return;
    }
    if (mv) { // two sets of legs take turns
      c.pace = st; T.y = 0.7 * u * C(2 * ph) - 0.5 * u; T.r = 0.025 * S(2 * ph); legs.forEach(function (a, i) { step(c, a, ph + (R.plan === 'crawl' ? -i * 0.17 : (i % 2) * 0.5) + (a.fl.indexOf('-') >= 0 ? 0.08 : 0), st, duty, (R.plan === 'crawl' ? 2.5 : 4) * u, under(a, A, 0.15, 0), 0); Q(c, a).knee = a.J[a.m][0] >= a.J[0][0] ? -1 : 1; });
    } else { T.y = 0.55 * u * (S(ph) + 1); legs.forEach(function (a) { put(c, a, 0, 0); Q(c, a).knee = a.J[a.m][0] >= a.J[0][0] ? -1 : 1; }); }
    if (R.plan === 'crawl') T.a = [0.06 * S(ph), 0.06 * S(ph - 0.3), 0];
    each(c, 'A', function (a, q) { q.a = [0.06 * S(ph - 0.1), (mv ? 0.1 : 0.14) * S(ph - 0.25)]; }); each(c, 'D', function (a, q) { q.a = [0.06 * S(ph + 0.35), (mv ? 0.1 : 0.14) * S(ph + 0.2)]; }); each(c, 't', function (a) { flow(c, a, 0.13, 0.5, 1); }); each(c, 'q', function (a, q) { q.a = [0.05 * S(ph - 0.2)]; q.l = 1 + 0.035 * S(ph); q.w = 1 + 0.035 * S(ph); });
    each(c, 'h', function (a, q) { q.a = [0.06 * S(ph - 0.3)]; }); each(c, 'X', function (a, q) { q.a = [0.03 * S(ph - 0.2)]; }); cloth(c, 0.16, mv ? 0.2 : 0);
    if (m === 'hurt') shock(c, 5); if (m === 'die') { var g = on([0.05, 0.2, 0.5, 0.85, 1.05, 1, 1, 1], c.i); T.y += g * L * 0.62; T.r = 0.12 * g; legs.forEach(function (a) { var s = a.J[a.m][0] >= a.J[0][0] ? 1 : -1; put(c, a, s * 5 * u * g, 0); }); each(c, 'A', function (a, q) { q.a = [0.5 * g]; }); each(c, 't', function (a, q) { turn(q, 0, 0.7 * g); }); }
  }

  // ---------------- all that has no limbs to speak of ----------------
  // sq: height and width at the coil and at the blow; bits: how far the loose pieces fly
  var BLOB = {
    bump: { body: [[-4, 0, -6], [12, 0, 8]], sq: [[0.74, 1.18], [1.06, 1.02]], hop: 9, streak: 1 },
    crush: { body: [[-3, 0, 0], [10, 0, 0]], sq: [[0.66, 1.24], [0.62, 1.36]], hop: 16, quake: 2 },
    slam: { body: [[0, 0, 0], [0, 0, 0]], sq: [[0.62, 1.28], [0.55, 1.45]], leap: 18, quake: 2 },
    spit: { body: [[-3, 0, -8], [2, 0, 8]], sq: [[1.14, 1.12], [0.8, 1.14]], orb: 'm', bits: [0.8, 1.2] },
    swell: { body: [[0, 0, 0], [0, 0, 0]], sq: [[0.78, 1.14], [1.2, 1.16]], hold: 1, voice: 1, bits: [0.7, 1.35], e: [20, -30, 1.1] },
    burst: { body: [[-2, -2, -6], [5, 0, 6]], sq: [[0.86, 0.86], [1.12, 1.12]], bits: [0.55, 2.1], orb: 'm' },
    ram: { body: [[-7, -2, -14], [15, 1, 14]], sq: [[0.9, 1.06], [0.96, 1.1]], bits: [0.8, 0.9], A: [[-120, -110], [30, 10]], D: [[-140, -120], [50, 30]], streak: 1 },
    bolt: { body: [[0, -4, 0], [0, 4, 0]], sq: [[0.8, 1.14], [1.1, 0.96]], z: 1.5, hold: 1, quake: 1 },
    chomp: { body: [[-5, 0, -8], [10, 0, 8]], sq: [[0.9, 1.06], [1.02, 1]], h: [-46, 4], hop: 7, e: [30, -10, 0.4], fang: 1 },
    lick: { body: [[-3, 0, -6], [3, 0, 4]], sq: [[0.94, 1.03], [1, 1]], h: [-20, -34], e: [0.4, 2.3, -8], line: 1 },
    snap: { body: [[-1, 0, -4], [2, 0, 4]], n: [-46, 58], h: [-16, 26], j: [14, 52, 0], l: [0.94, 1.22], e: [-20, 20, 1.05], fang: 1 },
    gulp: { body: [[-2, 1, -6], [4, 0, 6]], n: [-70, 84], h: [-24, 34], j: [20, 60, 0], l: [0.84, 1.42], e: [-30, 30, 1.05], fang: 1, streak: 1 },
    whip: { body: [[-1, 0, -6], [2, 0, 8]], n: [-20, 24], h: [-10, 10], j: [6, 16, 8], e: [-80, 64, 1.3], arc: 'e' },
    thrash: { body: [[0, 2, 0], [0, -1, 0]], sq: [[0.9, 1.06], [1.06, 1]], n: [-14, 10], h: [10, -16], j: [6, 40, 30], e: [-100, 50, 1.16], quake: 2, all: 1 },
    spore: { body: [[0, 1, 0], [0, -1, 0]], sq: [[0.8, 1.12], [1.12, 0.96]], n: [-16, 14], h: [-20, 10], j: [0, 44, 36], e: [20, -20, 1.06], hold: 1, orb: 'm' },
    roll: { body: [[-6, 0, 0], [15, -1, 0]], spin: [-60, 360], streak: 1, quake: 1 },
    toss: { body: [[-3, 0, -10], [4, 0, 8]], sq: [[0.94, 1.02], [1, 1]], h: [-18, 14], orb: 'm' },
    tuck: { body: [[-3, 1, 0], [13, 0, 0]], sq: [[0.9, 1.03], [0.96, 1.02]], h: [60, 60], streak: 1 },
    spin: { body: [[-3, -1, -10], [12, 0, 10]], sq: [[0.86, 1.12], [1.12, 0.9]], bits: [0.8, 1.5], A: [[-150, -130], [20, 0]], D: [[-150, -130], [20, 0]], streak: 1, ring: 1 }
  };
  function blob(c) {
    var R = c.R, T = c.po.T, u = c.u, ph = c.ph, m = c.anim, v = c.v, t = c.t, mv = m === 'walk' || m === 'run', plan = R.plan, J = R.T.J, k = c.po.bits = { d: 1, a: 0 }, n = R.T.trunk ? R.T : null, off = c.fly || /cloud|core|crystal|drift|whirl/.test(plan) ? 3.5 * u : 0, M = n ? n.m : 2, b, s; T.x = 0; T.y = -off; T.a = [0, 0, 0]; T.r = 0;
    if (BLOW[m]) {
      T.x = body(c, t, 0) * (c.cls.stationary ? 0.5 : 1); T.y += body(c, t, 1) - air(c, t); if (n) { for (b = 0, s = 0; b < M; b++) { var f = (b + 1) / M, A = key(c, t - f * 0.5, 0, (v.n || [-10, 10])[0], (v.n || [-10, 10])[1]) * D * f; T.a[b] = A - s; s = A; } T.ls = []; for (b = 0; b < M; b++) T.ls.push(key(c, t, 1, (v.l || [1, 1])[0], (v.l || [1, 1])[1])); }
      else { if (off || v.spin) T.r = body(c, t, 2); else T.a = [body(c, t, 2) * 0.5, body(c, t - 0.4, 2) * 0.5, 0]; if (v.sq) { T.ls = [0, 0.25].map(function (l) { return key(c, t - l, 1, v.sq[0][0], v.sq[1][0]); }); T.ws = [0, 0.25].map(function (l) { return key(c, t - l, 1, v.sq[0][1], v.sq[1][1]); }); if (air(c, t) > 4 * u) { T.ls = [1.14, 1.14]; T.ws = [0.92, 0.92]; } } }
      if (v.spin) { T.px = R.cx; T.py = (J[0][1] + J[J.length - 1][1]) / 2; T.r = t <= 7 ? key(c, t, 0, v.spin[0], v.spin[1]) * D : 0; each(c, 'l', function (a, q) { q.l = 0.5; }); }
      each(c, 'h', function (a, q) { var h = v.h || [6, -6]; turn(q, 0, key(c, t - 0.2, 0, h[0], h[1]) * D); }); each(c, 'j', function (a, q) { turn(q, 0, jaw(c, t, v.j || [0, 12, 8])); }); if (v.bits) { k.d = key(c, t, 1, v.bits[0], v.bits[1]); k.a = t < 5 ? 0 : 0.3; }
      each(c, 'e', function (a, q, i) { if (v.line) return lash(c, a, q, v.e); var e = v.e || [-20, 20, 1], o = a.J[a.m][0] >= a.J[0][0] ? 1 : -1, l = plan === 'mimic' ? 0 : (i % 4) * 0.22; if (plan === 'mimic' || v.all || o > 0) { whip(c, a, e[0] * o, e[1] * o, 0.7, t - l); q.l = key(c, t - l, 1, plan === 'mimic' ? 0.5 : 0.94, e[2]); } flow(c, a, 0.12, 0.7, 1); });
      arm(c, 'A', 'X', v.A || [[60, 20], [80, 60]], t); arm(c, 'D', 'Y', v.D || [[100, 60], [100, 80]], t - 0.2); each(c, 'z', function (a, q, i) { if (v.z) { q.l = key(c, t, 1, 0.5, v.z); if (t < 5 && (t + i) % 2) q.off = 1; } else if ((t + i) % 3 === 0) q.off = 1; }); each(c, 't', function (a) { flow(c, a, 0.16, 0.7, 1, rush(c)); }); cloth(c, 0.12); return;
    }
    each(c, 'h', function (a, q) { turn(q, 0, (plan === 'mimic' ? -0.1 : 0) + (plan === 'mimic' ? 0.1 : 0.06) * S(ph - 0.2)); }); each(c, 'j', function (a, q) { turn(q, 0, 0.08 + 0.08 * S(ph)); }); each(c, 'z', function (a, q, i) { if ((c.i + i * 5) % 7 < 3) q.off = 1; }); each(c, 't', function (a) { flow(c, a, 0.2, 0.7, 1); });
    each(c, 'e', function (a, q, i) { flow(c, a, plan === 'mimic' ? 0.2 : 0.26, 0.8, 1); }); each(c, 'A', function (a, q) { q.a = [0.12 * S(ph - 0.1), 0.1 * S(ph - 0.25)]; }); each(c, 'D', function (a, q) { q.a = [-0.12 * S(ph - 0.2), -0.1 * S(ph - 0.35)]; });
    if (n) { for (b = 0, s = 0; b < M; b++) { var g1 = (b + 1) / M, A1 = 0.1 * g1 * S(ph - g1 * 0.4); T.a[b] = A1 - s; s = A1; } }
    else if (plan === 'whirl') { T.a = [0.14 * S(2 * ph), -0.2 * S(2 * ph - 0.2), 0]; T.y += 1.2 * u * S(ph); if (mv) T.r = 0.12; k.a = ph; k.whirl = 1; if (mv) c.pace = R.H * 0.7; }
    else if (off) { T.y += 2 * u * S(ph); T.r = (mv ? 0.08 : 0) + 0.025 * S(ph + 0.15); T.ls = [1 + 0.02 * S(ph + 0.2), 1 + 0.02 * S(ph)]; k.a = plan === 'core' || plan === 'crystal' || plan === 'drift' ? ph : 0; if (mv) c.pace = R.H * 0.6; }
    else if (plan === 'roll' && m === 'run') { T.px = R.cx; T.py = (J[0][1] + J[J.length - 1][1]) / 2; T.r = TAU * ph; c.pace = PI * R.H * 0.94; T.y = -1; each(c, 'l', function (a, q) { q.l = 0.5; }); }
    else if (plan === 'plant' || plan === 'vine' || plan === 'egg') { T.a = [0.03 * S(ph), 0.05 * S(ph - 0.15), 0]; T.ls = [1, 1 + 0.02 * S(ph)]; if (plan === 'egg') { T.px = R.cx; T.py = R.floor; T.r = 0.05 * S(ph) * (S(ph * 0.5) > 0 ? 1 : 0.3); } if (mv) c.pace = R.H * 0.4; }
    else if (mv && (plan === 'snail' || plan === 'roll')) { T.ls = [1 + 0.03 * S(2 * ph), 1]; T.ws = [1 + 0.05 * S(ph), 1 + 0.03 * S(ph)]; T.x = 1.2 * u * S(ph); c.pace = R.H * 0.4; each(c, 'l', function (a, q, i) { q.a = [0.3 * S(ph + i * 0.5)]; }); }
    else if (mv) { // hops: it stays where it is while it touches the ground, all of the way is made in the air
      var way = R.w * (m === 'run' ? 1.5 : 1), up = ph < 0.36 ? 0 : ph > 0.84 ? 0 : S((ph - 0.36) / 0.96), at0 = ph < 0.36 ? 0 : ph > 0.84 ? 1 : (ph - 0.36) / 0.48; c.pace = way; T.x = (at0 - ph + 0.1) * way; T.y = -up * (m === 'run' ? 9 : 7) * u;
      var q0 = on([0.82, 0.74, 0.78, 0.94, 1.18, 1.14, 1.04, 1, 1.02, 1.1, 0.92, 0.76, 0.82], ph * 12); T.ls = [q0, 0.5 + q0 / 2]; T.ws = [1.6 - q0 * 0.6, 1.4 - q0 * 0.4]; T.a = [0, 0.1 * (at0 > 0 && at0 < 1 ? 1 - at0 * 2 : 0), 0]; each(c, 'h', function (a, q) { turn(q, 0, -0.3 * up); });
    } else { s = 0.055 * S(ph); T.ls = [1 + s, 1 + 0.05 * S(ph - 0.1)]; T.ws = [1 - s * 0.9, 1 - 0.04 * S(ph - 0.1)]; T.a = [0.015 * S(ph + 0.2), 0.03 * S(ph), 0]; }
    cloth(c, 0.16); if (m === 'hurt') { shock(c, 5); var h = [1, 0.8, 0.4, 0.1][c.i] || 0; if (!n) { T.ls = [1 - 0.2 * h, 1 - 0.16 * h]; T.ws = [1 + 0.16 * h, 1 + 0.14 * h]; } k.d = 1 + 0.3 * h; }
    if (m === 'die') { var g = on([0.05, 0.25, 0.55, 0.85, 1.04, 1, 1, 1], c.i); T.y += off * g; k.d = 1 + g; if (n) for (b = 0; b < M; b++) T.a[b] += 1.7 * g / M; else { T.ls = [1 - 0.72 * g, 1 - 0.72 * g]; T.ws = [1 + 0.4 * g, 1 + 0.4 * g]; } each(c, 'e', function (a, q) { turn(q, 0, (a.J[a.m][0] > R.cx ? 1 : -1) * 0.8 * g); q.l = 1 - 0.3 * g; }); }
  }

  // ---------------- who does what ----------------
  var FAMILY = { quad: beast, drake: beast, lizard: beast, goyle: beast, wyvern: beast, toad: beast, swim: beast, bird: flyer, bat: flyer, crow: flyer, butterfly: flyer, worm: snake, serp: snake, sky: snake, coil: snake, fish: fish, squid: reach, octo: reach, jelly: reach, crab: bug, spider: bug, bot: bug, crawl: bug };
  'biped treant robe ghost statue naga mud angel fairy scare hatch waddle shroom'.split(' ').forEach(function (p) { FAMILY[p] = human; });
  var WAYS = {}; // the five blows, in the order atk hard slam cast roar
  [[beast, BEAST, 'bite pounce stomp breath howl'], [human, HUMAN, 'claw pound stomp hex shout'], [flyer, FLYER, 'talon dive gust spit screech'], [snake, SNAKE, 'strike lunge slam spit hiss'], [fish, FISH, 'bite ram thrash spit roar'], [reach, REACH, 'lash grab slam ink writhe'], [bug, BUG, 'pinch charge clamp froth rear'], [blob, BLOB, 'bump crush slam spit swell']].forEach(function (f, i) { f[0].verbs = f[1]; f[0].ways = f[2]; });
  ('0 gore charge stomp breath howl|5 bite pounce stomp howl howl|17 gore charge stomp breath howl|18 claw pounce stomp breath howl|19 claw pounce stomp howl howl|57 gore claw stomp breath howl|69 gore claw stomp breath howl|51 bite claw stomp breath howl|83 claw pounce stomp breath howl|103 gore charge stomp breath howl|121 dig claw stomp breath howl|180 claw gore stomp breath howl|202 gore kick stomp breath howl|219 gore kick stomp breath howl|220 dig claw stomp breath howl|234 gore kick stomp breath howl|' +
    '64 bite claw stomp breath howl|84 claw pounce gust gust howl|88 bite claw stomp breath howl|131 claw gust stomp gust howl|140 pounce claw stomp gust howl|155 bite pounce gust breath howl|164 kick charge stomp gust howl|165 charge kick gust gust howl|172 bite claw gust breath howl|226 bite claw stomp breath howl|227 claw bite stomp breath howl|230 claw bite gust breath howl|25 claw pounce gust breath howl|62 claw pounce stomp breath howl|81 pounce claw gust breath howl|113 claw gust stomp breath howl|138 gust claw stomp gust howl|162 pounce gust stomp breath howl|205 claw pounce gust breath howl|89 bite pounce gust breath howl|46 tongue pounce stomp tongue howl|222 bite charge stomp breath howl|' +
    '2 slash pounce whirl throw shout|10 rise bash\' chop cast raise|11 rise chop smash throw shout|36 stab slash whirl throw raise|38 rake pounce smash hex shout|40 slash whirl chop hex raise|43 slash pounce whirl hex shout|44 chop hook pound cast raise|49 rake bite pound hex shout|66 chop hook smash spew shout|67 slash rise smash cast raise|70 stab pounce whirl throw shout|73 stab whirl chop cast raise|80 jab bash\' pound hex raise|82 chop gore smash throw shout|87 chop stomp smash throw shout|90 chop rise smash throw shout|92 chop slash smash throw shout|93 bash jab\' stomp hex shout|98 bash jab\' stomp throw\' shout|100 shoot stab whirl shoot shout|105 stab bash\' whirl cast raise|110 chop stab smash rise shout|112 stab rise whirl cast raise|114 slash stab whirl cast raise|115 rise chop smash cast raise|116 stab bash\' smash cast raise|117 chop hook smash throw shout|118 chop stomp smash throw shout|119 slash stab whirl cast raise|122 chop hook\' smash throw shout|123 rake whirl pounce hex shout|124 gore chop smash throw shout|125 stab chop whirl cast raise|126 claw pounce whirl throw\' raise|128 chop hook smash cast shout|141 chop rise smash throw shout|147 slash pounce whirl throw\' shout|152 rise bash\' chop throw\' shout|' +
    '9 hook pound stomp throw shout|16 bite claw stomp spew shout|21 jab claw pound hex raise|22 claw pounce rake hex shout|24 pound jab smash throw shout|28 jab pound stomp hex shout|31 slash stab whirl cast raise|41 hook jab pound hex raise|58 claw pounce stomp throw shout|63 jab hook pound stomp shout|65 jab rake pound hex raise|68 hook pound smash hex shout|107 pound jab stomp hex raise|145 rake claw pounce hex shout|154 slash stab smash cast raise|157 jab gore stomp blow blow|159 shoot pounce whirl shoot shout|166 stab chop smash throw raise|168 stab whirl chop cast raise|169 bash hook\' stomp hex raise|171 hook pound smash hex shout|173 jab gore pound hex raise|182 stab chop smash cast raise|183 shoot jab\' whirl shoot shout|184 jab pound stomp hex shout|185 rise slash whirl throw\' shout|186 slash pounce whirl throw\' shout|187 hook jab smash throw\' shout|188 slash bite smash cast shout|192 chop hook smash throw shout|200 rake hex pound hex raise|209 chop jab\' smash throw\' shout|211 claw pounce rake hex shout|214 claw\' hex\' shout hex\' shout|223 claw hex pound hex raise|228 slash rise smash cast raise|229 hook pound smash hex shout|15 claw pound stomp hex shout|142 pound claw stomp hex raise|151 pound hook stomp throw shout|7 slash whirl pounce throw shout|' +
    '30 claw pounce shout hex shout|42 hex claw raise hex raise|48 rake pounce shout hex shout|50 rake pounce shout hex shout|75 jab hex raise hex raise|78 slash stab whirl cast shout|127 slash stab smash cast raise|137 hex claw raise hex shout|139 slash whirl chop hex shout|149 gore pounce shout spew shout|167 hex jab raise hex shout|177 claw hex raise hex shout|190 claw hex raise hex raise|215 slash whirl chop hex raise|232 slash rake whirl cast raise|32 chop stab raise cast raise|56 slash stab raise hex raise|111 hex claw raise hex shout|189 hex pound raise hex raise|233 hex pound raise hex raise|39 slash stab whirl cast shout|181 chop stab whirl cast raise|197 hex claw raise hex shout|3 pound hook smash throw shout|45 claw pound smash spew shout|55 hook pound smash spew shout|136 pound hex raise hex shout|134 cast stab whirl cast raise|143 claw pounce raise hex raise|150 hex claw raise hex raise|225 bite claw stomp spew shout|6 gore pounce stomp throw shout|47 gore pounce stomp spew shout|' +
    '26 talon dive gust gust screech|37 talon peck gust gust screech|156 dive talon gust gust screech|158 peck talon gust gust screech|77 dash dive gust spit screech|86 peck dash gust screech screech|91 dive peck gust screech screech|94 dash peck gust screech screech|101 peck dive screech screech screech|133 dash dive gust gust screech|20 peck dive gust gust screech|76 talon peck gust screech screech|85 dash talon gust gust screech|102 peck talon screech screech screech|198 talon dash gust spit screech|' +
    '53 strike lunge slam spit hiss|52 strike lunge slam spit hiss|34 lunge strike slam spit hiss|104 lunge strike slam spit hiss|216 strike slam lunge spit hiss|74 ram bite thrash spit roar|29 ram bite thrash spit roar|201 bite slap thrash spit roar|217 bite slap thrash spit roar|204 grab lash slam ink writhe|195 grab lash slam ink writhe|212 lash slam grab ink writhe|' +
    '33 sting shears clamp froth rear|72 pinch clamp charge froth rear|175 shears charge clamp froth rear|178 shears pinch clamp froth rear|206 pinch shears clamp froth rear|54 stab leapon trample web rear|99 stab charge trample web rear|109 stab leapon trample web rear|163 leapon stab trample web rear|203 leapon stab trample web rear|146 trample charge trample blast rear|97 leapon charge trample froth rear|' +
    '106 burst ram slam burst swell|130 bump bolt slam spit swell|153 bolt ram slam bolt swell|218 burst swell slam burst swell|160 spin ram slam spin swell|231 ram spin slam burst swell|79 chomp lick slam lick swell|174 toss tuck slam toss swell|12 snap whip thrash spore thrash|132 snap gulp thrash spore thrash|176 whip thrash thrash spore thrash|144 whip thrash thrash whip thrash|194 whip thrash thrash spore thrash|179 roll bump slam roll swell|224 bump bump bump bump swell').split('|').forEach(function (w) { w = w.split(' '); WAYS[w[0]] = w.slice(1); });
  function way(R, anim) { var k = { atk: 0, hard: 1, slam: 2, cast: 3, roar: 4 }[anim]; return (WAYS[R.i] || (FAMILY[R.plan] || blob).ways.split(' '))[k]; }
  // how it carries itself
  var CARRY = [[/골렘|가디언|오토마톤|자이언트|트롤|예티|마그마 로드|파괴신|오크|티폰|키클롭스|미노타우로스|엔트|트리거|록 슬레이어|가드 언데드|수호자|베히모스|수호수|혼드 불|보어/, 'heavy'], [/스켈레톤|좀비|미라|컬티스트|이단자/, 'dead'], [/도둑|도적단|스토커|소매치기|도굴꾼|밀수꾼|고블린|임프|용병|파괴범|자동인형/, 'sly'], [/울프|하운드|타이거/, 'pant'], [/호크|레이븐/, 'glide']];
  var HANGS = { 49: 1, 214: 1 }; // a lantern hangs from the hand

  // ---------------- a picture of one moment ----------------
  function context(R, cls, anim, i) {
    var n = NF[anim], c = { R: R, cls: cls || {}, anim: anim, i: i, t: i, ph: i / n, u: R.H / 38, po: { T: {}, n: {} }, v: {}, fly: !!(cls && cls.flying), base: R.plan === 'naga' || R.plan === 'robe' || R.plan === 'statue' || R.plan === 'mud', hangs: HANGS[R.i] }, k;
    for (k = 0; k < CARRY.length; k++) if (CARRY[k][0].test(R.name)) { c.how = CARRY[k][1]; break; }
    return c;
  }
  function verb(R, anim) { var f = FAMILY[R.plan] || blob, w = way(R, anim); return w.slice(-1) === "'" ? swap(f.verbs[w.slice(0, -1)]) : f.verbs[w]; }
  function swap(v) { var o = {}, k; for (k in v) o[k] = v[k]; o.A = v.D && v.D[0][2] !== undefined ? v.D : v.D && [v.D[0].concat('k'), v.D[1].concat('k')]; o.D = v.A; if (o.arc === 'A') o.arc = 'D'; else if (o.arc === 'X') o.arc = 'Y'; return o; }
  function at(R, cls, anim, t, quick) { // the pose at any moment, also between two frames
    var c = context(R, cls, anim, t), f = FAMILY[R.plan] || blob; if (BLOW[anim]) c.v = verb(R, anim);
    c.quick = quick; f(c); settle(c, f); if (!quick) clear(c); bits(c); c.G = P.pose(R, c.po); return c;
  }
  // loose pieces: embers rise, drops fall, wisps are left behind, sound runs ahead, shards circle, sparks come and go; the rest rides along
  var LOOSE = {}; ('up 35 41 58 59 61 64 65 69 206 207|drip 14 45 47 52 54 55 109 132 216|wisp 129 156 158 161 167|ring 101 102 157|orbit 106 115 162 218 223 229 231|blink 21 22 30 32 42 48 75 97 111 143 173 190 215 232 233|toss 17 23 34 43 121').split('|').forEach(function (l) { l = l.split(' '); l.slice(1).forEach(function (i) { LOOSE[i] = l[0]; }); });
  function bits(c) {
    var R = c.R, u = c.u, k = c.po.bits || { d: 1, a: 0 }, x0 = R.cx, y0 = (R.box[1] + R.box[3]) / 2, way = LOOSE[R.i], mv = c.anim === 'walk' || c.anim === 'run'; R.bits.forEach(function (a, i) {
      var p = a.J[0], dx = p[0] - x0, dy = p[1] - y0, q = Q(c, a), s = (i * 0.37 + a.n * 0.13) % 1, X = dx * k.d, Y = dy * k.d, f = c.ph + s, fr = f - Math.floor(f);
      if (k.whirl) { var w = Math.max(6, Math.abs(dx)), h0 = Math.asin(clamp(dx / w, -1, 1)) / TAU; X = w * S(k.a * 2 + h0 + s); q.z = C(k.a * 2 + h0 + s) > 0 ? 80 : 2; }
      else if (way === 'orbit') { X += 1.8 * u * S(f); Y += 1.8 * u * C(f); }
      else if (way === 'up') { X += 0.9 * u * S(2 * f); Y += (2 - 7 * fr) * u; q.l = 1.1 - 0.6 * fr; q.off = fr > 0.86; }
      else if (way === 'drip') { Y += (-1 + 7 * fr * fr) * u; q.off = fr > 0.82; }
      else if (way === 'wisp') { X -= 5 * u * (fr - 0.4) * (mv ? 1.6 : 1); Y += 0.8 * u * S(f); q.l = 1.1 - 0.45 * fr; q.off = fr > 0.85; }
      else if (way === 'ring') { fr = c.ph * 2 + dx / 12; fr = 1 - (fr - Math.floor(fr)); X += 4 * u * (fr - 0.4); q.l = 0.85 + 0.35 * fr; q.off = fr > 0.8; }
      else if (way === 'blink') { Y += 0.6 * u * S(f); q.off = fr > 0.7; }
      else if (way === 'toss' && (mv || BLOW[c.anim])) { fr = (2 * f) % 1; X -= 3 * u * fr; Y -= 5 * u * Math.sin(PI * fr); q.off = fr > 0.9; }
      else if (a.host && a.size > 4) Y += 0.6 * u * S(f); // a speck stays put
      if (!a.host && c.fly) q.off = 1; q.x = X - dx; q.y = Math.min(Y - dy, R.floor - p[1] - 1); q.r = a.size > 3 ? 0.1 * S(f) : 0;
    });
  }

  // ---------------- what a blow leaves in the air ----------------
  // three shades from the bright edge to the fading end
  var INK = { none: ['ffffff', 'cfdcea', '8496b0'], fire: ['fff4c0', 'ffb13a', 'e2521a'], ice: ['ffffff', 'b8ecff', '5aa6dc'], poison: ['f2ffc4', 'a6e04a', '4e8c2c'], dark: ['f0dcff', 'a868e8', '4c2a86'], holy: ['ffffff', 'ffeaa0', 'd8a63c'], water: ['f0fcff', '7fd0f6', '2f7ec4'], wind: ['ffffff', 'd2f2ec', '7fb4b8'], earth: ['fff2d4', 'd9b680', '8a6238'], crystal: ['fff0ff', 'e4a4ff', '9a50d0'] };
  Object.keys(INK).forEach(function (k) { INK[k] = INK[k].map(function (h) { h = parseInt(h, 16); return [h >> 16, h >> 8 & 255, h & 255]; }); });
  function inkOf(R, cls) { if (INK[cls.element] && cls.element !== 'none') return INK[cls.element]; if (R.ink === undefined) { var b = 0; R.ink = null; R.pal.forEach(function (p, i) { if (R.glow[i + 1] && R.area[i + 1] > Math.max(b, 0.012)) { b = R.area[i + 1]; R.ink = [p.map(function (x) { return x + (255 - x) * 0.78; }), p.map(function (x) { return x + (255 - x) * 0.12; }), p.map(function (x) { return x * 0.62; })]; } }); } return R.ink || INK.none; }
  // a brush on a finished picture; lengths in pixels of the original, z: over which parts it goes (0 only where nothing is)
  function Brush(p, R) { this.p = p; this.S = p.S; this.R = R; }
  Brush.prototype = {
    dot: function (X, Y, c, al, z) { var p = this.p; if (X < 0 || Y < 0 || X >= p.w || Y >= p.h) return; var i = Y * p.w + X, d = p.px, k = i * 4; if (p.own[i] && z < 99 && (!z || this.top(p.own[i]) > z)) return; var a = al / 255, b = d[k + 3] / 255 * (1 - a), o = a + b; for (var j = 0; j < 3; j++) d[k + j] = (c[j] * a + d[k + j] * b) / o; d[k + 3] = o * 255; },
    top: function (id) { var L = this.lay; if (!L) { L = this.lay = []; this.R.parts.forEach(function (a) { L[a.n + 1] = a.z; }); } return L[id]; },
    disc: function (x, y, r, c, al, z) { var S = this.S, X = x * S + this.p.gx, Y = y * S + this.p.gy, q = Math.max(0.55, r * S), i, j; for (j = Math.floor(Y - q); j <= Y + q; j++) for (i = Math.floor(X - q); i <= X + q; i++) { var u = i + 0.5 - X, v = j + 0.5 - Y; if (u * u + v * v <= q * q) this.dot(i, j, c, al, z); } },
    line: function (x0, y0, x1, y1, r0, r1, c, al, z) { var n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * this.S) + 1, seen = {}, i, me = this; var dot = this.dot; this.dot = function (X, Y, c, al, z) { var k = X + ',' + Y; if (!seen[k]) { seen[k] = 1; dot.call(me, X, Y, c, al, z); } }; for (i = 0; i <= n; i++) this.disc(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, (r0 + (r1 - r0) * i / n) / 2, c, al, z); delete this.dot; },
    quad: function (a, b, c, d, col, al, z) { this.tri(a, b, c, col, al, z); this.tri(a, c, d, col, al, z); },
    tri: function (a, b, c, col, al, z) { var S = this.S, g = this.p, f = function (p) { return [p[0] * S + g.gx, p[1] * S + g.gy]; }, x, y; a = f(a); b = f(b); c = f(c); var x0 = Math.floor(Math.min(a[0], b[0], c[0])), x1 = Math.ceil(Math.max(a[0], b[0], c[0])), y0 = Math.floor(Math.min(a[1], b[1], c[1])), y1 = Math.ceil(Math.max(a[1], b[1], c[1])), e = function (p, q, u, v) { return (q[0] - p[0]) * (v - p[1]) - (q[1] - p[1]) * (u - p[0]); }, A = e(a, b, c[0], c[1]); if (Math.abs(A) < 0.01) return; for (y = y0; y <= y1; y++) for (x = x0; x <= x1; x++) { var u = e(a, b, x + 0.5, y + 0.5) / A, v = e(b, c, x + 0.5, y + 0.5) / A, w = e(c, a, x + 0.5, y + 0.5) / A; if (u >= 0 && v >= 0 && w > 0 || u > 0 && v >= 0 && w >= 0) this.dot(x, y, col, al, z); } }
  };
  function lead(R, l) { var b = (R.by[l] || [])[0]; if (b && l === 'e') R.by.e.forEach(function (a) { if (a.J[a.m][0] + a.sum * 0.5 > b.J[b.m][0] + b.sum * 0.5) b = a; }); return b; }
  function mouth(c) { var h = one(c, 'h'), j = one(c, 'j'), R = c.R, p; if (h && /^(squid|octo|jelly)$/.test(R.plan)) { p = P.tip(R, c.G, h, 0.1); return [p[0] + R.w * 0.18, p[1]]; } /* the beak is among the arms */ if (h && R.plan !== 'mimic' && R.plan !== 'shroom') { p = P.tip(R, c.G, h); if (j) p = P.mid(p, P.tip(R, c.G, j), 0.5); return p; } p = [R.box[2] - R.w * 0.12, R.box[1] + (R.box[3] - R.box[1]) * 0.45]; return [p[0] + (c.po.T.x || 0), p[1] + (c.po.T.y || 0)]; }
  function spot(c, l) { // where a glow gathers
    if (l === 'm') return mouth(c); var a = one(c, l) || one(c, 'A') || one(c, 'D'); if (!a) return mouth(c); var p = P.tip(c.R, c.G, a), q = P.tip(c.R, c.G, a, 0.6), d = P.dist(p, q) || 1, e = a.k === 'X' ? 0 : 3.2 * c.u; return [p[0] + (p[0] - q[0]) / d * e, p[1] + (p[1] - q[1]) / d * e];
  }
  // the marks of one picture, each { b: points it needs room for, f: how it is drawn }
  function marks(c) {
    var v = c.v, t = c.t, R = c.R, u = c.u, out = [], ink = inkOf(R, c.cls), floor = R.floor;
    function seen(l, from, to, t0, t1, n) { var r = [], i, a; for (i = 0; i <= n; i++) { var k = at(R, c.cls, c.anim, t0 + (t1 - t0) * i / n, true); a = lead(R, l); if (!a) return r; r.push([P.tip(R, k.G, a, to), P.tip(R, k.G, a, from)]); } return r; }
    function low(p) { return [p[0], Math.min(p[1], floor)]; }
    function band(l, z) { // the way a blade has gone
      if (t < 5 || t > 7) return; var t0 = t === 5 ? 4.25 : t === 6 ? 4.95 : 5.7, t1 = t === 7 ? 6.35 : t, W = seen(l, 0.42, 1, t0, t1, 11), n = W.length - 1; if (n < 1) return;
      out.push({ b: W.map(function (w) { return w[0]; }), f: function (B) { for (var i = 0; i < n; i++) { var s = i / n, e = (i + 1) / n, w0 = Math.pow(s, 0.8), w1 = Math.pow(e, 0.8), a = low(W[i][0]), b = low(W[i + 1][0]), p = low(P.mid(W[i][0], W[i][1], w0 * (t === 7 ? 0.35 : 1))), q = low(P.mid(W[i + 1][0], W[i + 1][1], w1 * (t === 7 ? 0.35 : 1))); B.quad(a, b, q, p, ink[e > 0.72 ? 0 : e > 0.34 ? 1 : 2], t === 7 ? 90 + 60 * e : 110 + 130 * e, z); if (t < 7) B.line(a[0], a[1], b[0], b[1], 0.5 + s, 0.5 + e, ink[0], 150 + 105 * e, z); } } });
    }
    function rips(l) { // three claws tear the air in front
      if (t < 5 || t > 7) return; var a = one(c, l); if (!a) return; var o = c.G.T[a.n][1], tp = P.tip(R, c.G, a), r = Math.max(9 * u, P.dist([o.x, o.y], tp) * 1.05), an = t === 5 ? -0.9 : angle([o.x, o.y], tp), a0 = t === 5 ? -1.9 : an - 1.75, a1 = t === 5 ? -0.35 : an + 0.12;
      out.push({ b: [[o.x + r * 1.35, o.y - r * 1.2], [o.x + r, Math.min(floor, o.y + r)]], f: function (B) { for (var k = 0; k < 3; k++) { var q = null, i, n = 14, rr = r * (1.2 - 0.2 * k); for (i = 0; i <= n; i++) { var g = i / n, A = a0 + (a1 - a0) * (g * 0.92 + k * 0.05), x = o.x + Math.cos(A) * rr, y = Math.min(floor, o.y + Math.sin(A) * rr * 0.95), w = Math.sin(PI * Math.pow(g, 1.5)) * (t === 7 ? 0.8 : 2.1) * u + 0.2; if (q) B.line(q[0], q[1], x, y, q[2], w, ink[g > 0.45 ? 0 : 1], (t === 7 ? 120 : 245) * (0.35 + 0.65 * g), 99); q = [x, y, w]; } } } });
    }
    function star(p, r, z) { out.push({ b: [[p[0] - r, p[1] - r], [p[0] + r, p[1] + r]], f: function (B) { [0, 1, 2, 3, 4, 5, 6, 7].forEach(function (k) { var a = k * PI / 4 + 0.2, L = k % 2 ? r * 0.55 : r; B.line(p[0], p[1], p[0] + Math.cos(a) * L, p[1] + Math.sin(a) * L, r * 0.34, 0.4, ink[1], 255, z); B.line(p[0], p[1], p[0] + Math.cos(a) * L * 0.7, p[1] + Math.sin(a) * L * 0.7, r * 0.22, 0.3, ink[0], 255, z); }); B.disc(p[0], p[1], r * 0.3, ink[0], 255, z); } }); }
    if (v.rip) (v.arc || 'a').split('').forEach(function (l) { rips(l === 'X' ? 'A' : l); }); else if (v.arc && v.arc !== 'h' && !v.line) band(v.arc === 'X' && !one(c, 'X') ? 'A' : v.arc === 'Y' && !one(c, 'Y') ? 'D' : v.arc, 57); else if (v.arc === 'h') band('h', 44);
    if (v.line && t >= 5 && t <= 7) { // a thrust: the air it has pushed through
      var la = one(c, v.arc || 'e') || one(c, 'A') || one(c, 'D'); if (la) { var tp = P.tip(R, c.G, la), rt = P.tip(R, c.G, la, 0.15), an = angle(rt, tp), ca = Math.cos(an), sa = Math.sin(an), L = P.dist(rt, tp); out.push({ b: [[tp[0] + 5 * u, tp[1]]], f: function (B) { [[-3.4, 0.75, 1], [3.2, 0.95, 1], [-1.8, 1.15, 0], [1.8, 1.05, 0]].forEach(function (g, k) { if (t === 7 && k < 2) return; var o = g[0] * u * 0.9, e = L * g[1] * (t === 5 ? 0.7 : 1), x = tp[0] + ca * 3 * u - sa * o, y = tp[1] + sa * 3 * u + ca * o; B.line(x - ca * e, y - sa * e, x, y, 0.3, t === 7 ? 0.7 : 1.3, ink[g[2]], t === 7 ? 120 : 220, k > 1 ? 57 : 0); }); } }); if (t === 6) star([tp[0] + ca * 2 * u, tp[1] + sa * 2 * u], 4.5 * u, 99); }
    }
    if (v.streak && t >= 5 && t <= 7) { var bx = R.box, X0 = c.po.T.x || 0, Y0 = c.po.T.y || 0, hh = bx[3] - bx[1]; out.push({ b: [[bx[0] + X0 - 14 * u, bx[1]]], f: function (B) { [0.16, 0.34, 0.47, 0.62, 0.8].forEach(function (f, k) { var y = bx[1] + hh * f + Y0, x = bx[0] + X0 + (k % 2 ? 9 : 5) * u, L = [11, 17, 9, 15, 12][k] * u * (t === 5 ? 1.2 : t === 6 ? 1 : 0.55); B.line(x - L, y, x, y, 0.3, k % 2 ? 1.5 : 0.9, ink[k % 2 ? 0 : 1], t === 7 ? 110 : 210, 0); }); } }); }
    if (v.fang && t >= 5 && t <= 7) {
      var m0 = v.fang === 1 ? mouth(c) : spot(c, v.fang), rr = 9.5 * u * Math.min(1.3, R.H / 34); m0[1] = Math.min(m0[1], floor - rr * 0.5); out.push({ b: [[m0[0] + rr * 1.7, m0[1] - rr * 1.1], [m0[0], m0[1] + rr * 1.1]], f: function (B) {
        var i, n = 12, q, s, g, x, y; if (t === 5) for (s = -1; s <= 1; s += 2) { q = null; for (i = 0; i <= n; i++) { g = i / n; x = m0[0] - rr * 0.1 + g * rr * 1.5; y = m0[1] + s * rr * (0.35 + 0.6 * Math.sin(PI * (0.15 + 0.7 * g))); if (q) B.line(q[0], q[1], x, y, 0.4 + 1.5 * Math.sin(PI * (i - 1) / n), 0.4 + 1.5 * Math.sin(PI * g), ink[0], 235, 99); q = [x, y]; if (i % 3 === 2 && i < n) B.line(x, y, x + 0.3, y - s * rr * 0.34, 2 * u, 0.4, ink[0], 245, 99); } }
        else { q = null; for (i = 0; i <= n; i++) { g = i / n; x = m0[0] - rr * 0.1 + g * rr * 1.5; y = m0[1] + (i % 2 ? 1 : -1) * rr * 0.17 * Math.sin(PI * (0.1 + 0.8 * g)); if (q) B.line(q[0], q[1], x, y, t === 6 ? 1.5 : 0.8, t === 6 ? 1.5 : 0.8, ink[0], t === 6 ? 245 : 110, 99); q = [x, y]; } [-0.5, -0.17, 0.17, 0.5].forEach(function (f) { [-1, 1].forEach(function (s) { var X = m0[0] + rr * (0.65 + f * 1.1), d = t === 6 ? 0.42 : 0.62; B.line(X + f * rr * 0.2, m0[1] + s * rr * d, X + f * rr * 0.55, m0[1] + s * rr * (d + 0.36 - Math.abs(f) * 0.25), 1.2, 0.4, ink[1], t === 6 ? 230 : 110, 99); }); }); }
      } });
    }
    if (v.ring && t >= 5 && t <= 8) { var RX = 23 * u, RY = 6.5 * u, cx = R.cx + (c.po.T.x || 0) + 1, cy = (R.box[1] + R.box[3]) / 2 + 3 * u + Math.min(0, c.po.T.y || 0); out.push({ b: [[cx - RX, cy - RY], [cx + RX, cy + RY]], f: function (B) { var a0 = t === 5 ? 0.45 : t === 6 ? -0.25 : -0.1, a1 = t === 5 ? 1.02 : t === 6 ? 0.98 : 0.62, n = 40, i; for (i = 0; i < n; i++) { var g = i / n, g1 = (i + 1) / n, f = function (g, k) { var a = (a0 + (a1 - a0) * g) * TAU; return [cx + Math.cos(a) * RX * k, cy + Math.sin(a) * RY * k]; }, th = Math.sin(PI * Math.pow(g1, 1.6)) * (t < 7 ? 0.6 : 0.16) + 0.03, p = f(g, 1), q = f(g1, 1), front = p[1] > cy; B.quad(p, q, f(g1, 1 - th), f(g, 1 - th), ink[g > 0.6 ? 0 : g > 0.3 ? 1 : 2], (t > 6 ? 120 : 225) * (0.35 + 0.65 * g), front ? 99 : 0); } } }); }
    if (v.orb) { // light gathers, sparks fly in, then it bursts
      var o = spot(c, v.orb), g0 = clamp(t / 4, 0, 1), rad = (1.2 + 2.6 * g0) * u; if (t <= 4) out.push({ b: [[o[0] - 13 * u, o[1] - 13 * u], [o[0] + 13 * u, o[1] + 13 * u]], f: function (B) { for (var k = 0; k < 7; k++) { var a = k * 2.4 + 0.5, d = (((k * 0.37 + 1 - t * 0.24) % 1) + 1) % 1, r0 = (2 + 10 * d) * u, r1 = r0 + 2.6 * u * (0.4 + d); B.line(o[0] + Math.cos(a) * r1, o[1] + Math.sin(a) * r1, o[0] + Math.cos(a) * r0, o[1] + Math.sin(a) * r0, 0.3, 1.1, ink[d < 0.4 ? 0 : 1], 230 - 120 * d, 99); } B.disc(o[0], o[1], rad * (1.5 + 0.2 * (t % 2)), ink[2], 110, 99); B.disc(o[0], o[1], rad * (1.12 + 0.12 * (t % 2)), ink[1], 235, 99); B.disc(o[0] - 0.3 * u, o[1] - 0.3 * u, rad * 0.62, ink[0], 255, 99); } }); if (t === 5) star(o, 8.5 * u, 99); if (t === 6) star(o, 4 * u, 99);
    }
    if (v.shot) { var g = one(c, 'X') || one(c, 'A'), gp = g ? P.tip(R, c.G, g) : mouth(c); if (t === 5) star([gp[0] + 3 * u, gp[1]], 7 * u, 99); if (t === 6 || t === 7) out.push({ b: [[gp[0] + 14 * u, gp[1] - 9 * u]], f: function (B) { [[4, 0, 2.4], [8, -1.6, 1.8], [6, -4, 1.4]].forEach(function (q) { var k = t - 5; B.disc(gp[0] + q[0] * u * (0.7 + 0.35 * k), gp[1] + q[1] * u * k * 0.7, q[2] * u * (1.3 - 0.35 * k), INK.none[1], 210 - 70 * k, 99); }); } }); }
    if (v.voice && t >= 5 && t <= 9) { var mo = mouth(c); if (R.plan === 'ghost' || v.orb === 'X') mo = [R.cx + (c.po.T.x || 0) + 5 * u, mo[1]]; out.push({ b: [[mo[0] + 26 * u, mo[1] - 17 * u], [mo[0], mo[1] + 14 * u]], f: function (B) { for (var k = 0; k < 3; k++) { var d = ((t - 5) * 0.27 + k / 3) % 1, r = (6 + 18 * d) * u, i, q = null; for (i = 0; i <= 8; i++) { var a = (-0.62 + 1.0 * i / 8) - 0.12, x = mo[0] + Math.cos(a) * r, y = mo[1] + Math.sin(a) * r; if (q) B.line(q[0], q[1], x, y, 1.3 - 0.6 * d, 1.3 - 0.6 * d, ink[d < 0.5 ? 0 : 1], 235 - 170 * d, 0); q = [x, y]; } } } }); }
    if (v.wind && t >= 5 && t <= 9) { var wx = R.box[2] + (c.po.T.x || 0), wy = (R.box[1] + R.box[3]) / 2 + (c.po.T.y || 0); out.push({ b: [[wx + 32 * u, wy - 14 * u], [wx, wy + 13 * u]], f: function (B) { [[-8, 1, 0], [-2, 0.75, 6], [3, 1.1, -3], [9, 0.7, 4]].forEach(function (o, k) { var d = (t - 5) / 4.4, x0 = wx + (-20 + 30 * d + o[2]) * u, L = (24 - 12 * d) * o[1] * u, y = wy + o[0] * u, r = 2.4 * u, i, q = [x0, y]; for (i = 1; i <= 22; i++) { var g = i / 22, X, Y; if (g < 0.6) { X = x0 + g / 0.6 * L; Y = y - Math.sin(g / 0.6 * PI) * 1.2 * u; } else { var a = PI / 2 - (g - 0.6) / 0.4 * 4.4; X = x0 + L + Math.cos(a) * r; Y = y - r + Math.sin(a) * r; } B.line(q[0], q[1], X, Y, 0.3 + 1.1 * Math.min(1, g * 1.6), 0.3 + 1.1 * Math.min(1, g * 1.6), ink[k % 2], 235 - 170 * d, 0); q = [X, Y]; } }); } }); }
    return out;
  }
  // what is bright in the picture itself burns brighter while a blow is being charged
  function shine(c) {
    var v = c.v, t = c.t, k = !BLOW[c.anim] || !(v.orb || v.voice || v.shot || c.anim === 'hard' || c.anim === 'slam') ? 0 : t <= 4 ? on(GO, t + 1) * (t % 2 ? 0.8 : 1) : t < 8 ? 0.9 : t < 10 ? 0.4 : 0; if (!k) return null;
    return [0].concat(c.R.pal.map(function (p, i) { return c.R.glow[i + 1] ? p.map(function (x) { return x + (255 - x) * 0.55 * k; }) : p; }));
  }
  function picture(R, cls, anim, i, scale) {
    var c = at(R, cls, anim, i), M = BLOW[anim] ? marks(c) : [], b = null, p, B;
    M.forEach(function (m) { m.b.forEach(function (q) { b = b || [q[0], q[1], q[0], q[1]]; b = [Math.min(b[0], q[0] - 1), Math.min(b[1], q[1] - 1), Math.max(b[2], q[0] + 1), Math.max(b[3], Math.min(q[1], R.floor) + 1)]; }); });
    p = P.draw(R, c.G, scale, { box: b, own: !!b, pal: shine(c) }); if (b) { B = new Brush(p, R); M.forEach(function (m) { m.f(B); }); } p = trim(p);
    if (anim === 'cast') { B = c.v.orb ? spot(c, c.v.orb) : one(c, 'X') && (c.v.shot || c.v.let) ? P.tip(R, c.G, one(c, 'X')) : mouth(c); p.muz = [(B[0] - R.cx) * scale, (B[1] - R.floor) * scale]; } // where the shot leaves it
    if (R.plan === 'drake') { M = c.G.T[one(c, 'w').n][0]; B = c.G.T[one(c, 'h').n][0]; p.seat = [((M.x + B.x) / 2 - R.cx) * scale, ((M.y + B.y) / 2 - R.floor) * scale]; } // between neck and wing, where one can sit
    return p;
  }
  // cut to what is painted; the ground line stays in it. ox: the body's middle, low: the rows below the ground
  function trim(p) {
    var w = p.w, h = p.h, x0 = w, x1 = 0, y0 = h, y1 = p.oy, x, y, q, W, H; for (y = 0; y < h; y++) for (x = 0; x < w; x++) if (p.px[(y * w + x) * 4 + 3]) { if (x < x0) x0 = x; if (x >= x1) x1 = x + 1; if (y < y0) y0 = y; if (y >= y1) y1 = y + 1; }
    x0 = Math.min(x0, p.ox); x1 = Math.max(x1, p.ox + 1); y0 = Math.min(y0, p.oy - 1); W = x1 - x0; H = y1 - y0; q = new Uint8ClampedArray(W * H * 4); for (y = 0; y < H; y++) q.set(p.px.subarray(((y + y0) * w + x0) * 4, ((y + y0) * w + x1) * 4), y * W * 4);
    return { w: W, h: H, px: q, ox: p.ox - x0, low: y1 - p.oy };
  }
  // one picture for the game, px pixels tall when it stands still; night and the great ones have a cast of their own
  function sprite(cls, px, anim, i, night) { // night: the violet cast of the kinds that change after dark
    var R = O.bestiary.rig(cls.name), p = picture(R, cls, anim, i, px / R.H), t = [40, 16, 80, 0.34], d = p.px, k, j; p.quake = BLOW[anim] && verb(R, anim).quake || 0;
    if (night) for (k = 0; k < d.length; k += 4) if (d[k + 3]) for (j = 0; j < 3; j++) d[k + j] += (t[j] - d[k + j]) * t[3];
    return p;
  }
  return { NF: NF, picture: picture, sprite: sprite, at: at, way: way };
});
