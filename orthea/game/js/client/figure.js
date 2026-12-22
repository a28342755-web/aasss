// People — players, NPCs and humanoid monsters — shaped from the same clay as the monsters (client/creature.js) over the
// rig's skeleton (client/rig.js). Every costume has its own cut and every job its own token of the trade, so a job reads
// from its outline first and its colours second. Looks come from sprites.js as flat option lists (torso, cut, hat, carry,
// float ...). Shapes go in back to front. Facing right with the body turned a little to the viewer, so the near shoulder
// sits behind the chest line and the far one ahead of it; the caller mirrors.
var O = globalThis.O || (globalThis.O = {});

O.figure = O.part('O.figure=', function () {
  var K, L, p, j, B, T, hc, ph, style, SK, HR, CL, PA, BT, MT, LE, TR, SL, D = Math.PI / 180, RM = {}, Z = 1; // Z: how many times life size this one is drawn
  var GOLD = '#ffd36b', INK = '#160f12', WHITE = '#f4f7fa', BONE = '#f2cfa8', STEEL = '#8d9bb0', WOOD = '#7d5442';
  function sh(c, a) { return O.sprites.shade(c, a); }
  function ramp(c) { return RM[c] || (RM[c] = O.rig.ramp(c)); }
  function back(M) { return ramp(sh(M.b, -0.26)); } // the far side of the body sits a step into the shade
  function mid(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
  function off(a, x, y) { return [a[0] + x, a[1] + y]; }
  function big(a) { return Z === 1 ? a : [a[0] * Z, a[1] * Z]; }
  function tube(a, b, w0, w1, M) { K.tube(null, big(a), big(b), w0 * Z, w1 * Z, M); }
  function strip(a, b, w0, w1, M) { K.tube(null, big(a), big(b), w0 * Z, w1 * Z, M, null, 0, 0, true); } // a tube cut square at both ends
  function chain(q, w0, w1, M) { var n = q.length - 1; for (var i = 0; i < n; i++) tube(q[i], q[i + 1], w0 + (w1 - w0) * i / n, w0 + (w1 - w0) * (i + 1) / n, M); }
  function ball(q, rx, ry, M, cut) { K.blob(null, q[0] * Z, q[1] * Z, rx * Z, ry * Z, M, null, 0, cut); }
  function slab(q, rx, ry, M, ang) { K.box(null, big(q), rx * Z, ry * Z, ang || 0, M); }
  function panel(q, col) { var f = []; q.forEach(function (a) { f.push(a[0] * Z, a[1] * Z); }); K.poly(null, f, col); }
  function dot(q, col, w, h) { if (Z === 1) return K.rc(null, q[0], q[1], w || 1, h || 1, col); var x = Math.round(q[0]), y = Math.round(q[1]), X = Math.round(x * Z), Y = Math.round(y * Z); K.rc(null, X, Y, Math.round((x + (w || 1)) * Z) - X, Math.round((y + (h || 1)) * Z) - Y, col); } // edges on one grid, so dots that touched still touch
  function line(a, b, col) { var n = Math.max(1, Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])))); for (var i = 0; i <= n; i++) dot(mid(a, b, i / n), col); }
  function disc(q, rx, ry, col) { var o = [], k; for (k = 0; k < 18; k++) o.push(off(q, Math.cos(k * 20 * D) * rx, Math.sin(k * 20 * D) * ry)); panel(o, col); }
  function axis(a, b) { // points t along a -> b, s across it
    var x = b[0] - a[0], y = b[1] - a[1], l = Math.sqrt(x * x + y * y) || 1, f = function (t, s) { s = s || 0; return [a[0] + (x * t - y * s) / l, a[1] + (y * t + x * s) / l]; };
    f.l = l; f.a = Math.atan2(y, x); return f;
  }
  // torso space: t runs from the neck (0) to the hips (1), s forward from the spine; head space: from the middle of the skull
  function at(t, s) { return [j.neck[0] + T.x * t + T.fx * s, j.neck[1] + T.y * t + T.fy * s]; }
  function hd(x, y) { return [hc[0] + x * T.c - y * T.s, hc[1] + x * T.s + y * T.c]; }

  // ---------------- back gear ----------------
  function wing(far) {
    var c1 = L.wing || WHITE, c2 = L.wing2 || '#d6dee7', M1 = ramp(far ? sh(c1, -0.28) : c1), M2 = ramp(far ? sh(c2, -0.28) : c2), k, t, r, a, e;
    var A = at(0.16, -B.ch * 0.5 + (far ? 3 : 0)), W = off(A, -8.5 + (far ? 2 : 0), -9.5 - p.wing * 5 - (far ? 2 : 0));
    if (L.wingType === 'bat') { // membrane between long fingers
      var F = [off(W, -9, -6 - p.wing * 3), off(W, -13, 3 - p.wing * 2), off(W, -9.5, 12), off(A, -3, 12)];
      for (k = 0; k < 3; k++) panel([W, F[k], mid(mid(F[k], F[k + 1], 0.5), W, 0.22), F[k + 1]], M2.b);
      panel([A, W, F[3]], M2.b); for (k = 0; k < 3; k++) tube(W, F[k], 1.9, 0.9, M1); tube(A, W, 3.4, 2.4, M1); tube(W, off(W, 1.4, -4), 2, 0.8, M1); return;
    }
    for (k = 0; k < 7; k++) { // coverts along the arm, long primaries fanning from straight back to down
      t = k / 6; r = mid(W, A, t * 0.85); a = (208 + p.wing * 22 - t * 96) * D; e = off(r, Math.cos(a) * (13.5 - t * 4.5), Math.sin(a) * (13.5 - t * 4.5));
      tube(r, e, 3.6, 1.6, M1); tube(mid(r, e, 0.66), e, 2.8, 1.2, M2);
    }
    tube(A, W, 4.4, 3.4, M1);
  }
  // slung across the back: the tool or trophy a job is known by (c = half the chest)
  var CARRY = {
    greatsword: function (c) { var Q = axis(at(-0.85, -c * 1.15), at(1.35, -c - 7.5)); tube(Q(0), Q(7), 2.4, 2.4, ramp('#561424')); ball(Q(-0.6), 1.9, 1.9, ramp(GOLD)); tube(Q(8, -4.6), Q(8, 4.6), 2.6, 2.6, ramp(GOLD)); panel([Q(9, -3.1), Q(Q.l, -3.4), Q(Q.l + 5, 1), Q(Q.l, 3.4), Q(9, 3.1)], '#b0bccb'); line(Q(10), Q(Q.l), '#56657e'); },
    blades: function (c) { for (var k = 0; k < 3; k++) { var Q = axis(at(-0.95 + k * 0.2, -c * 0.9 - k * 3.6), at(1.05, -c - 3 - k * 2.4)); tube(Q(7), Q(Q.l), 3.4, 2.4, ramp(['#8a1f2e', '#2654b0', '#2c6440'][k])); dot(Q(Q.l), GOLD, 2, 2); tube(Q(0), Q(5), 2, 2, ramp('#4a302a')); ball(Q(-0.6), 1.5, 1.5, ramp(GOLD)); tube(Q(6, -2.4), Q(6, 2.4), 2, 2, ramp(GOLD)); } },
    harpoon: function (c) { var Q = axis(at(-1.7, -c * 0.7), at(1.4, -c - 7)); tube(Q(6), Q(Q.l), 2, 2, ramp('#9a6c52')); panel([Q(-3), Q(4, -3.4), Q(6.4, -1), Q(6.4, 1), Q(4, 3.4)], '#d6dee7'); ball(Q(Q.l * 0.62), 4, 4, ramp('#d8ae88')); dot(off(Q(Q.l * 0.62), -1, -1), INK, 2, 2); },
    ballista: function (c) { var Q = axis(at(-0.75, -c - 4), at(1.15, -c + 0.5)); tube(Q(0), Q(Q.l), 3.8, 3.4, ramp(WOOD)); chain([Q(8, -11), Q(3.4, -6), Q(2.4), Q(3.4, 6), Q(8, 11)], 2.6, 2.6, ramp('#56657e')); line(Q(8, -11), Q(12), WHITE); line(Q(12), Q(8, 11), WHITE); tube(Q(-4), Q(0), 1, 3, ramp('#d6dee7')); },
    cannon: function (c) { tube(at(0.12, -c - 2), at(-0.5, c + 6), 6.8, 6, ramp('#56657e')); strip(at(-0.49, c + 5), at(-0.55, c + 8), 8.4, 8.4, ramp('#8d9bb0')); dot(at(-0.62, c + 7.4), INK, 2, 4); strip(at(-0.1, -c + 1), at(-0.16, -c + 3), 7.6, 7.6, ramp('#c2662f')); ball(at(0.14, -c - 2.4), 4, 4, ramp('#425068')); dot(at(-0.02, -c), GOLD, 2, 2); },
    mecharm: function (c) { var b = Math.sin(ph) * 1.2, M = ramp('#c2662f'), q = [at(0.4, -c), at(-0.35, -c - 7), at(-1.55, -c - 1 + b), at(-1.6, c + 3 + b)]; chain(q, 4.2, 2.8, M); ball(q[1], 2.7, 2.7, ramp(STEEL)); ball(q[2], 2.7, 2.7, ramp(STEEL)); tube(q[3], off(q[3], 4, 1.4), 2.2, 1, ramp(STEEL)); tube(q[3], off(q[3], 2.6, 4.4), 2.2, 1, ramp(STEEL)); dot(off(q[3], -1, -1), '#6fe4dc', 2, 2); },
    wrench: function (c) { var Q = axis(at(-0.78, -c * 1.3), at(1.15, -c - 5)), M = ramp('#b0bccb'); tube(Q(4), Q(Q.l), 3, 2.8, M); chain([Q(5), Q(1.6, -4.4), Q(-3.4, -3.8)], 4, 2.4, M); chain([Q(5), Q(1.6, 4.4), Q(-3.4, 3.8)], 4, 2.4, M); ball(Q(Q.l), 2.8, 2.8, M); dot(Q(Q.l), INK, 2, 2); },
    key: function (c) { var q = at(0.42, -c), M = ramp(GOLD), s = Math.cos(ph) * 0.35 + 0.65; tube(q, off(q, -6, 0), 2.4, 2.4, M); ball(off(q, -8, -3.6 * s), 2.9, 3 * s + 0.4, M); ball(off(q, -8, 3.6 * s), 2.9, 3 * s + 0.4, M); dot(off(q, -9, -3.6 * s), INK, 2, 1); dot(off(q, -9, 3.6 * s), INK, 2, 1); },
    broom: function (c) { var Q = axis(at(-0.75, -c * 1.35), at(1.4, -c - 6)); tube(Q(0), Q(Q.l), 1.8, 1.8, ramp('#9a6c52')); for (var k = -2; k < 3; k++) tube(Q(1, k * 0.7), Q(-8, k * 2), 2.4, 2, ramp('#ffb24a')); tube(Q(0.6, -1.8), Q(0.6, 1.8), 2, 2, ramp('#c4323a')); },
    net: function (c) { var Q = axis(at(-0.5, -c * 1.35), at(1.3, -c - 5)), q = Q(-7), k; tube(Q(0), Q(Q.l), 1.8, 1.8, ramp('#9a6c52')); for (k = 0; k < 24; k++) dot(off(q, Math.cos(k * 15 * D) * 6.4, Math.sin(k * 15 * D) * 6.4), '#d8ae88'); for (k = -1; k < 2; k++) { line(off(q, -5, k * 4), off(q, 5, k * 4 + 1), '#8d9bb0'); line(off(q, k * 4, -5), off(q, k * 4 + 1, 5), '#8d9bb0'); } },
    lantern: function (c) { var e = at(-1.5, c + 6); chain([at(0.95, -c - 1), at(-0.9, -c - 3.4), at(-1.62, -1), e], 1.8, 1.4, ramp(WOOD)); line(e, off(e, 0, 3), '#8d9bb0'); slab(off(e, 0, 6), 2.6, 3.2, ramp(GOLD)); dot(off(e, -1, 5), WHITE, 2, 2); slab(off(e, 0, 2.6), 2.2, 1, ramp('#56657e')); },
    planks: function (c) { for (var k = 0; k < 3; k++) { var Q = axis(at(-0.95, -c * 0.95 - k * 1.8), at(1.2, -c - 3.4 - k * 1.8)); strip(Q(0), Q(Q.l), 3, 3, ramp(['#d8ae88', '#b98a68', '#9a6c52'][k])); dot(Q(1), '#624034', 1, 1); } tube(at(0.2, -c - 7), at(0.3, -c + 1), 1.6, 1.6, ramp('#4a302a')); },
    roll: function (c) { [['#c2662f', 0.16], ['#9a6c52', 0.62]].forEach(function (r) { var q = at(r[1], -c - 2.6); tube(off(q, -3, 0.6), off(q, 4, -0.6), 5.6, 5.6, ramp(r[0])); dot(off(q, -5, 0), INK, 2, 1); dot(off(q, 0, -2), BONE, 1, 5); }); },
    sack: function (c) { var q = at(0.5, -c - 4); ball(q, 6.2, 6.6, ramp('#d8ae88')); tube(off(q, 1.6, -6), off(q, 2.6, -9), 3, 4.4, ramp('#d8ae88')); tube(off(q, 0.4, -6.4), off(q, 3.4, -5.8), 1.8, 1.8, ramp('#8a1f2e')); dot(off(q, -3, -1), GOLD, 3, 4); dot(off(q, -2, 0), '#c2662f', 1, 2); },
    scope: function (c) { var Q = axis(at(-1.05, -c * 1.35), at(0.95, -c - 4)), M = ramp('#c2662f'); tube(Q(0), Q(8), 5.6, 5.4, ramp(GOLD)); tube(Q(8), Q(15), 4.4, 4.4, M); tube(Q(15), Q(Q.l), 3.4, 3.2, ramp(GOLD)); dot(Q(0), '#6fe4dc', 2, 2); },
    clock: function () { var q = hd(-3.4, 1), k; disc(q, 12.6, 12.6, GOLD); disc(q, 10.4, 10.4, '#d6dee7'); for (k = 0; k < 12; k++) dot(off(q, Math.cos(k * 30 * D) * 8.8, Math.sin(k * 30 * D) * 8.8), k % 3 ? '#56657e' : '#8a1f2e', k % 3 ? 1 : 2, k % 3 ? 1 : 2); line(q, off(q, -6, -6), INK); line(q, off(q, Math.cos(ph) * 8, Math.sin(ph) * 8), '#8a1f2e'); },
    disc: function () { var q = hd(-1.6, 0), k, M = ramp(GOLD); for (k = 0; k < 12; k++) tube(off(q, Math.cos(k * 30 * D) * 9.6, Math.sin(k * 30 * D) * 9.6), off(q, Math.cos(k * 30 * D) * (k % 2 ? 12.4 : 14.8), Math.sin(k * 30 * D) * (k % 2 ? 12.4 : 14.8)), 2.4, 0.8, M); for (k = 0; k < 16; k++) tube(off(q, Math.cos(k * 22.5 * D) * 9.4, Math.sin(k * 22.5 * D) * 9.4), off(q, Math.cos((k + 1) * 22.5 * D) * 9.4, Math.sin((k + 1) * 22.5 * D) * 9.4), 1.8, 1.8, M); },
    portal: function (c) { var q = at(0.05, -c - 4), k; disc(q, 7.4, 14.6, '#ff6fc8'); disc(q, 5.6, 12.6, '#36195a'); disc(off(q, 0.6, 0), 3.4, 9.6, '#1e1030'); for (k = 0; k < 6; k++) dot(off(q, Math.cos(ph + k * 2.1) * 3.6, -10 + ((k * 23 + ph * 3) % 20)), k % 2 ? WHITE : '#6fe4dc'); },
    books: function (c) { ['#8a1f2e', '#2654b0', '#3f804c', '#c2662f'].forEach(function (b, k) { var q = at(0.92 - k * 0.27, -c - 3 + (k % 2)); slab(off(q, 0.6, 0), 4.2, 1.7, ramp(BONE)); slab(q, 4, 1.9, ramp(b)); dot(off(q, -3, 0), GOLD, 1, 1); }); line(at(-0.02, -c - 3), at(1.05, -c - 3), '#352322'); },
    flag: function (c) { var q = at(0.95, -c), e = off(q, -3, -34); tube(q, e, 1.6, 1.4, ramp('#d8ae88')); panel([e, off(e, -13, 3 + Math.sin(ph) * 1.4), off(e, 0.6, 8.6)], TR); dot(off(e, -5, 3), WHITE, 3, 2); },
    palette: function (c) { var q = at(0.42, -c - 2.6), k; tube(off(q, 1, -4), off(q, 2, -12), 1.4, 1.4, ramp('#9a6c52')); dot(off(q, 1, -14), '#3f80e0', 2, 3); tube(off(q, -1, -4), off(q, -2.6, -10.6), 1.4, 1.4, ramp('#d8ae88')); dot(off(q, -4, -13), '#ff6fc8', 2, 3); ball(q, 5, 6.4, ramp('#d8ae88')); for (k = 0; k < 5; k++) dot(off(q, -3 + (k % 2) * 3, -4 + k * 2), ['#c4323a', '#ffd36b', '#3f804c', '#2654b0', '#b067d4'][k], 2, 2); },
    spines: function (c) { for (var k = 0; k < 5; k++) chain([at(-0.02 + k * 0.23, -c * 0.7), at(-0.18 + k * 0.25, -c - 5 + Math.abs(k - 1.5)), at(-0.55 + k * 0.27, -c - 8.6 + Math.abs(k - 1.5) * 1.6)], 3.2, 0.8, ramp(BONE)); },
    axe: function (c) { var Q = axis(at(-0.8, -c * 1.2), at(1.35, -c - 5)); tube(Q(0), Q(Q.l), 2, 2, ramp('#9a6c52')); panel([Q(1, -0.6), Q(-1, -6), Q(4, -7.4), Q(8, -5), Q(7, -0.6)], '#d6dee7'); line(Q(0, -6.4), Q(7, -5.8), WHITE); },
    hose: function (c) { var q = at(0.55, -c - 2.6), k; tube(at(-0.05, -c - 2.6), at(0.95, -c - 2.6), 6, 6, ramp('#c4323a')); slab(at(-0.2, -c - 2.6), 2, 1.4, ramp(STEEL)); for (k = 0; k < 3; k++) dot(off(q, -3, -4 + k * 4), WHITE, 6, 1); }
  };
  function backGear() {
    var c = B.ch, q, k;
    if (L.carry && CARRY[L.carry]) CARRY[L.carry](c);
    if (L.race === 'skyfolk' || L.wing) { if (!L.onewing) wing(true); wing(false); }
    if (L.mantle && !p.lie) { var MN = ramp(L.mantle), ft = Math.max(j.anB[1], j.anF[1]) - 1; for (k = 0; k < 5; k++) strip(at(0.08, -c * 0.7 + k * 1.8), [j.hip[0] - 11 + k * 3.8 + Math.sin(ph + k) * 0.6, ft - k * 0.7], 3.6, 5.6, MN); }
    if (L.banner) {
      q = at(0.95, -c - 0.5); tube(q, off(q, -2, -37), 1.6, 1.4, ramp(WOOD)); ball(off(q, -2.1, -38.5), 1.4, 1.8, ramp(GOLD));
      for (k = 0; k < 5; k++) tube(off(q, -2, -35 + k * 2.4), off(q, -13 + (k === 2 ? 2 : 0), -34 + k * 2.4 + Math.sin(ph + k) * 0.8), 3, 2.4, ramp(TR));
      dot(off(q, -8, -31), WHITE, 2, 3); dot(off(q, -9, -30), WHITE, 4, 1);
    }
    if (L.sheath) { q = at(0.94, 0); tube(q, off(q, -14, 8), 3, 2.2, ramp('#4a302a')); ball(off(q, -14.4, 8.3), 1.4, 1.4, ramp(GOLD)); }
    if (L.quiver) {
      var qa = at(-0.14, -c - 2.2), qb = at(0.78, -c - 0.4);
      for (k = 0; k < 3; k++) { var ar = off(qa, -1.8 + k * 1.8, -1); tube(ar, off(ar, -1.4, -5 - k % 2), 1, 1, ramp('#d8ae88')); tube(off(ar, -1, -4 - k % 2), off(ar, -1.8, -7 - k % 2), 2.6, 1.6, ramp(k === 1 ? '#c4323a' : WHITE)); }
      tube(qa, qb, 5.6, 4.6, ramp(WOOD)); tube(off(qa, -2, 0.4), off(qa, 2.2, 0.8), 1.8, 1.8, ramp('#b98a68'));
    }
    if (L.pack) {
      q = at(0.45, -c - 2.6); tube(off(q, -2.4, -6.6), off(q, 2.6, -6.6), 3.8, 3.8, ramp('#b98a68')); dot(off(q, -3.4, -7), WOOD, 1, 2); // bedroll
      slab(q, 4, 5.4, ramp(WOOD)); slab(off(q, -0.2, -2.6), 4.2, 2.4, ramp('#9a6c52')); slab(off(q, -1.6, 2.6), 2, 1.9, ramp('#624034')); dot(off(q, -1, -0.4), GOLD, 1, 2);
    }
    if (L.lute) { q = at(0.8, -c - 1.6); tube(q, at(-0.45, -c + 0.6), 2.2, 1.6, ramp('#624034')); ball(q, 4.6, 5.2, ramp('#c2662f')); dot(off(q, -0.6, -1.6), INK, 2, 2); line(off(q, 0.4, 2.6), at(-0.4, -c + 0.6), BONE); }
    if (L.tank) {
      q = at(0.4, -c - 1.8); tube(off(q, 0, -4), off(q, 0, 4), 6.4, 6.4, ramp(L.tank)); slab(off(q, 0, -6.4), 3.6, 1.5, ramp(STEEL)); slab(off(q, 0, 6), 3.6, 1.5, ramp(STEEL));
      dot(off(q, -1, 2 - (ph * 1.2) % 6), WHITE); dot(off(q, 1, 3 - (ph * 1.2 + 3) % 6), WHITE);
    }
    if (L.scroll) { tube(at(-0.12, -c - 2.6), at(0.72, -c + 0.4), 3.4, 3.4, ramp(BONE)); dot(at(-0.16, -c - 2.8), '#c4323a', 2, 2); tube(at(0.12, -c - 3.6), at(0.8, -c - 0.6), 2.8, 2.8, ramp('#d8ae88')); }
    if (L.btail) { var TM = ramp(L.btail), b = Math.sin(ph) * 2; K.tex(TM, 1); q = at(0.98, -B.hp * 0.7); chain([q, off(q, -6, 3), off(q, -11, -1 + b), off(q, -14, -8 + b)], 4.6, 2.4, TM); }
  }

  // ---------------- things that drift around a magic user ----------------
  var ORBIT = { orb: 4, rune: 3, card: 4, crystal: 3, star: 4 }, COUNT = { wisp: 3, skull: 2, book: 2, note: 3, gear: 2, eye: 2, flame: 3, moon: 1, coin: 3, pixel: 1, puppet: 1, butterfly: 3, juggle: 5, leaf: 4 }, SPOT = [[-14, -4], [12, -14], [-8, -15], [-17, 7], [3, -18]];
  var FLOAT = {
    orb: function (q, k) { ball(q, 2.5, 2.5, ramp(['#ff8a3d', '#3f80e0', '#86bf68', '#fff0a8'][k % 4])); dot(off(q, 0, -2), WHITE); },
    wisp: function (q) { var M = ramp(L.orb || '#6fe4dc'); tube(q, off(q, -1.6, -6), 3.8, 0.8, M); ball(q, 2.4, 2.4, M); dot(off(q, 0, 0), INK); dot(off(q, 2, 0), INK); },
    skull: function (q) { var M = ramp(BONE); slab(off(q, 0.6, 2.8), 1.7, 1.3, M); ball(q, 3, 2.8, M); dot(off(q, 0, 0), INK, 1, 2); dot(off(q, 2, 0), L.glowEye || INK, 1, 2); },
    book: function (q, k) { slab(off(q, 0.8, 0.4), 3, 3.6, ramp(BONE), (k - 0.5) * 0.5); slab(q, 3, 3.6, ramp(['#8a1f2e', '#2654b0', '#3f804c'][k % 3]), (k - 0.5) * 0.5); dot(off(q, -1, -1), GOLD, 2, 1); },
    card: function (q, k) { var t = (k - 1.5) * 1.6; panel([off(q, -3 + t, -4), off(q, 2.6 + t, -4.4 + t * 0.4), off(q, 3 - t, 4), off(q, -2.6 - t, 4.4 - t * 0.4)], WHITE); dot(off(q, 0, -1), k % 2 ? '#c4323a' : '#2654b0', 2, 3); dot(off(q, -2, -3), k % 2 ? '#c4323a' : '#2654b0'); },
    note: function (q, k) { var M = ramp([GOLD, '#6fe4dc', '#ff6fc8'][k % 3]); ball(off(q, 0, 2.4), 1.7, 1.4, M); tube(off(q, 1.4, 2), off(q, 1.6, -3.4), 1.1, 1.1, M); tube(off(q, 1.6, -3.4), off(q, 4, -1.6), 1.6, 0.8, M); },
    rune: function (q) { panel([off(q, 0, -4), off(q, 3, 0), off(q, 0, 4), off(q, -3, 0)], '#56657e'); dot(off(q, 0, -1), L.gem || L.orb || '#6fe4dc', 1, 3); dot(off(q, -1, 0), L.gem || L.orb || '#6fe4dc', 3, 1); },
    gear: function (q, k) { var M = ramp(k % 2 ? STEEL : '#c2662f'), a; for (a = 0; a < 8; a++) tube(q, off(q, Math.cos(a * 45 * D + ph / 8) * 4.4, Math.sin(a * 45 * D + ph / 8) * 4.4), 1.8, 1.8, M); ball(q, 3, 3, M); dot(off(q, -0.5, -0.5), INK, 2, 2); },
    eye: function (q) { ball(q, 3, 2.6, ramp(WHITE)); dot(off(q, 0, -1), L.glowEye || '#b067d4', 2, 3); dot(off(q, 1, 0), INK); },
    crystal: function (q, k) { panel([off(q, 0, -5), off(q, 2.6, -1), off(q, 0, 5), off(q, -2.6, -1)], L.gem || ['#6fe4dc', '#7ab8ff', '#b067d4'][k % 3]); line(off(q, -1, -3), off(q, -1, 2), WHITE); },
    flame: function (q, k) { tube(q, off(q, -1.4 + Math.sin(ph + k), -6.4), 4.2, 0.8, ramp('#ff8a3d')); dot(off(q, -1, -1), '#fff0a8', 2, 2); },
    moon: function (q) { chain([off(q, 3, -6), off(q, -2.4, -4.6), off(q, -4, 0.4), off(q, -1.4, 5), off(q, 4, 5.6)], 3.2, 2, ramp('#fff0a8')); dot(off(q, 3, -1), WHITE, 1, 3); dot(off(q, 2, 0), WHITE, 3, 1); },
    star: function (q, k) { var M = ramp(k % 2 ? WHITE : GOLD); tube(off(q, 0, -3), off(q, 0, 3), 1.2, 1.2, M); tube(off(q, -3, 0), off(q, 3, 0), 1.2, 1.2, M); },
    coin: function (q) { ball(q, 1.5 + Math.abs(Math.cos(ph)) * 0.9, 2.5, ramp(GOLD)); dot(off(q, 0, -1), '#c2662f', 1, 2); },
    pixel: function () { for (var k = 0; k < 11; k++) dot(at(-1.4 + ((k * 7 + Math.floor(ph * 2)) % 22) * 0.13, -14 + ((k * 13 + Math.floor(ph * 3)) % 27)), ['#6fe4dc', '#ff6fc8', WHITE][k % 3], 2 + k % 3, 1 + k % 2); },
    puppet: function () { var h = off(j.haB, 1, 0), q = off(h, 1, 11 + Math.sin(ph)), M = ramp('#36195a'); line(h, off(q, 0, -4), '#d6dee7'); line(off(h, -3, 0), off(q, -4, 2), '#d6dee7'); line(off(h, 3, 0), off(q, 4, 2), '#d6dee7'); tube(off(h, -4, -1), off(h, 4, -1), 1.6, 1.6, ramp(WOOD)); tube(q, off(q, 0, 5), 3.4, 3, M); tube(off(q, 0, 1), off(q, -4, 3), 1.6, 1.4, M); tube(off(q, 0, 1), off(q, 4, 3), 1.6, 1.4, M); tube(off(q, -0.6, 5), off(q, -2, 10), 1.8, 1.4, M); tube(off(q, 0.6, 5), off(q, 2, 10), 1.8, 1.4, M); ball(off(q, 0, -2.4), 2.3, 2.2, ramp('#d6dee7')); dot(off(q, 0, -3), '#b067d4', 1, 1); dot(off(q, 1, -3), '#b067d4', 1, 1); },
    butterfly: function (q, k) { var w = 1 + Math.abs(Math.sin(ph * 2 + k)) * 1.8, c = ['#7ab8ff', '#ff6fc8', GOLD][k % 3]; ball(off(q, -w, -1), w, 2, ramp(c)); ball(off(q, w, -1), w, 2, ramp(c)); dot(off(q, 0, -2), INK, 1, 4); },
    juggle: function (q, k) { ball(q, 2.2, 2.2, ramp(['#c4323a', '#ffd36b', '#3f80e0', '#86bf68', '#ff6fc8'][k % 5])); dot(off(q, 0, -1), WHITE); },
    leaf: function (q, k) { tube(off(q, -2.4, 1), off(q, 2.4, -1), 1, 3, ramp(k % 2 ? '#86bf68' : '#5c9e56')); }
  };
  function floats(front) {
    var f = FLOAT[L.float], n = ORBIT[L.float] || COUNT[L.float] || 0, k, a, q; if (!f || p.lie) return;
    for (k = 0; k < n; k++) {
      if (ORBIT[L.float]) { a = (k + ph / 6.2832) / n * 6.2832; if ((Math.sin(a) > 0) !== front) continue; q = off(at(0.05, -1), Math.cos(a) * 16.5, Math.sin(a) * 5 - 1); } // each slides into the next one's place per loop
      else if (L.float === 'juggle') { if (front) continue; a = (180 + 180 * (k + ph / 6.2832) / n) * D; q = off(hc, 1 + Math.cos(a) * 14, 3 + Math.sin(a) * 18); }
      else { if (front !== (L.float === 'puppet' || L.float === 'pixel')) continue; q = off(hc, SPOT[k][0], SPOT[k][1] + Math.sin(ph + k * 2) * 1.2); }
      f(q, k);
    }
  }

  // ---------------- limbs ----------------
  function foot(an, kn, M, far) {
    var dx = an[0] - kn[0], dy = an[1] - kn[1], l = Math.sqrt(dx * dx + dy * dy) || 1, grounded = !p.air && !p.rot && dy > l * 0.5;
    var fx = grounded ? 1 : dy / l * 0.86 + dx / l * 0.5, fy = grounded ? 0 : -dx / l * 0.86 + dy / l * 0.5; // flat on the ground, toe pointed in the air
    if (L.talon) { for (var k = -1; k <= 1; k++) { var e = off(an, fx * 4.5 + k * 0.6, fy * 4.5 + k * 1.1 + 0.4); tube(an, e, 1.8, 1.2, M); dot(e, WHITE); } tube(an, off(an, -3, 1), 1.6, 1, M); return; }
    var s = L.shoe, toe = off(an, (s === 'curl' ? 5 : 4.1) * fx, 4.1 * fy + (grounded ? 0.5 : 0)); if (s === 'bare' || s === 'sandal') M = far ? back(SK) : SK;
    tube(off(an, -0.7 * fx, 0), toe, 3.6, s === 'heel' || s === 'curl' ? 1.8 : 2.6, M);
    if (s === 'curl') { tube(toe, off(toe, 1.8, -3.4), 1.6, 1.1, M); dot(off(toe, 1.6, -5), GOLD, 2, 2); }
    if (s === 'cap') ball(off(toe, -0.2, -0.3), 2.3, 1.9, ramp(far ? '#6f7e96' : '#b0bccb'));
    if (grounded) { dot(off(an, -2, 1), s === 'sandal' ? BT.b : s === 'bare' ? M.dk : far ? INK : M.dk, 8, 1); if (s === 'sandal') { dot(off(an, 1, -1), BT.b, 1, 2); dot(off(an, 3, 0), BT.b, 1, 1); } if (s === 'heel') dot(off(an, 1, 1), far ? '#141a26' : INK, 2, 1); }
  }
  var LOWSHOE = { sandal: 1, bare: 1, curl: 1, heel: 1, spat: 1, low: 1 };
  function leg(near) {
    var s = B.hp * 0.26, w = Math.max(0, B.hp - 4.6) * (near ? 0.75 : -0.75), h = near ? at(1, s + w * 0.6) : at(1, -s + w * 0.6), kn = off(near ? j.knF : j.knB, w, 0), an = off(near ? j.anF : j.anB, w, 0), k = B.limb;
    var baggy = style === 'gi' || L.pants === 'baggy', trunks = L.pants === 'trunks', M = near ? PA : back(PA), metal = L.greave || (style === 'plate' && !L.boots), S1 = metal ? (near ? MT : back(MT)) : M, BM = metal && !L.boot ? S1 : near ? BT : back(BT);
    if (L.bones) { var bn = near ? SK : back(SK); tube(h, kn, 2.8, 2, bn); ball(kn, 1.8, 1.8, bn); tube(kn, an, 2.4, 1.8, bn); foot(an, kn, bn, !near); return; }
    if (trunks) { tube(h, kn, 6.2 * k, 4.9 * k, near ? SK : back(SK)); strip(h, mid(h, kn, 0.62), 7.2 * k, 6.8 * k, M); } else tube(h, kn, (baggy ? 7.8 : 6.4) * k, (baggy ? 7 : 4.9) * k, M);
    if (L.talon) { tube(mid(h, kn, 0.7), mid(kn, an, 0.3), 5 * k, 3.6, near ? CL : back(CL)); tube(mid(kn, an, 0.25), an, 2.2, 1.8, BM); foot(an, kn, BM, !near); return; }
    if (metal) { if (style === 'plate') tube(mid(h, kn, 0.3), mid(h, kn, 0.86), 6 * k, 5 * k, S1); tube(mid(kn, an, 0.14), an, 5.2 * k, 4, S1); ball(off(kn, 0.8, 0), 2.7 * k, 2.6, S1); if (near) dot(off(kn, 0.6, -1), S1.hi, 2, 1); }
    else {
      if (trunks) M = near ? SK : back(SK);
      if (baggy) { tube(kn, mid(kn, an, 0.62), 6.8 * k, 6.2 * k, M); tube(mid(kn, an, 0.6), mid(kn, an, 0.72), 4.6 * k, 4.6 * k, M); } else { tube(kn, an, 4.7 * k, 3.6 * k, M); ball(off(mid(kn, an, 0.3), -0.7, 0), 2.3 * k, 3, M); } // calf
      var low = !L.boots && LOWSHOE[L.shoe], top = mid(kn, an, L.boots ? 0.2 : low ? 0.86 : baggy ? 0.72 : 0.58);
      if (L.pants === 'short') { var SX = near ? ramp(L.sock || L.skin) : back(ramp(L.sock || L.skin)); tube(mid(kn, an, 0.2), an, 4.2 * k, 3, SX); tube(mid(kn, an, 0.1), mid(kn, an, 0.2), 5.2 * k, 5.2 * k, near ? ramp(sh(PA.b, 0.2)) : back(PA)); } // knee breeches over stockings or a bare shin
      if (low && L.shoe !== 'spat') { if (L.shoe === 'sandal') { tube(mid(kn, an, 0.62), mid(kn, an, 0.7), 4, 4, near ? BT : back(BT)); tube(mid(kn, an, 0.84), mid(kn, an, 0.92), 3.8, 3.8, near ? BT : back(BT)); } else if (L.shoe !== 'bare') tube(top, an, 3.6 * k, 3.6, BM); }
      else if (L.shoe === 'spat') { tube(mid(kn, an, 0.66), an, 4.6 * k, 4.4, near ? ramp(WHITE) : ramp(STEEL)); if (near) dot(off(mid(kn, an, 0.8), 1, 0), INK, 1, 2); }
      else if (L.wraps && !L.boots) { tube(top, an, 4 * k, 3.4, near ? ramp('#d6dee7') : ramp(STEEL)); dot(off(mid(top, an, 0.5), -1.5, 0), STEEL, 3, 1); }
      else { tube(top, an, 4.7 * k, 4, BM); tube(off(top, -2 * k, 0), off(top, 2 * k, 0.2), 2.2, 2.2, near ? ramp(sh(BT.b, 0.22)) : back(BT)); }
      if (L.kneepad && near) slab(off(kn, 0.8, 0), 2.4, 2.4, ramp(STEEL));
      if (L.shoe === 'fur') { K.tex(ramp(BONE), 1); ball(off(top, 0, 0.4), 3.4 * k, 2.4, near ? ramp(BONE) : back(ramp(BONE))); } // fleece turned over the boot top
    }
    foot(an, kn, BM, !near);
  }
  // cloth hung from the waist: square-cut gores of one material merge into folds, a hem band runs along their ends.
  // s0..s1 is the stretch of the waist they hang from (-1 back, 1 front); striding legs push the front and back out
  function gores(n, s0, s1, t0, len, flare, M, hem) {
    var fwd = Math.max(0, Math.max(j.knF[0], j.knB[0], j.anF[0] - 2, j.anB[0] - 2) - j.hip[0] - B.hp - flare * 0.8), bwd = Math.max(0, j.hip[0] - B.hp - flare * 0.8 - Math.min(j.knF[0], j.knB[0], j.anF[0] + 1, j.anB[0] + 1));
    var span = Math.abs(s1 - s0) || 0.6, w0 = B.hp * 1.5 * span / n + 1.8, w1 = w0 + flare * span * 1.1 / n + 0.8, tl = Math.sqrt(T.x * T.x + T.y * T.y), reach = Math.min(1, len / (18.4 * B.leg)), e = [], i;
    for (i = 0; i < n; i++) {
      var s = n > 1 ? s0 + (s1 - s0) * i / (n - 1) : (s0 + s1) / 2, a = at(t0, s * B.hp * 0.72), sway = Math.sin(ph + i * 1.3) * 0.5 * reach;
      e.push(p.rot ? at(t0 + len / tl, s * (B.hp * 0.72 + flare)) : off(a, s * flare + (s > 0 ? fwd : bwd) * s * reach - (p.lean || 0) * 0.12 * reach + sway, len - Math.abs(s) * 0.8 - (fwd + bwd) * 0.12 * reach));
      strip(a, e[i], w0, w1, M);
    }
    if (hem) for (i = 0; i < n; i++) { var u = i ? e[i - 1] : off(e[0], -w1 * 0.42, 0), z = i < n - 1 ? e[i] : off(e[i], w1 * 0.42, 0); tube(off(u, 0, -0.7), off(z, 0, -0.7), 1.7, 1.7, hem); }
    return e;
  }
  function arm(near) {
    var r = near ? at(0.17, -B.ch * 0.52) : at(0.16, B.ch * 0.46), el = near ? j.elF : j.elB, ha = near ? j.haF : j.haB, wr = mid(el, ha, 0.88), k = B.limb;
    var M = near ? SL : back(SL), skin = near ? SK : back(SK), bare = style === 'bare' || L.sleeve === 'none', GL = L.gauntlet ? ramp(near ? L.gauntlet : sh(L.gauntlet, -0.26)) : null, u;
    if (L.bones) { tube(r, el, 2.4, 1.8, skin); ball(el, 1.6, 1.6, skin); tube(el, ha, 2.2, 1.6, skin); ball(ha, 1.6, 1.8, skin); return; }
    if (near) K.front(1);
    if (style === 'plate') { K.sep(true); tube(r, el, 4.8 * k, 4 * k, M); tube(el, wr, 4.4 * k, 3.8 * k, M); ball(el, 2.3 * k, 2.2 * k, M); K.sep(false); }
    else if (bare) { tube(r, el, 4.8 * k, 3.8 * k, skin); ball(mid(r, el, 0.45), 2.6 * k, 2.8 * k, skin); tube(el, wr, 4.1 * k, 2.8 * k, skin); ball(r, 2.8 * k, 2.7 * k, skin); if (L.paint && near) { dot(off(mid(r, el, 0.6), -2, 0), L.paint, 4, 1); dot(off(mid(r, el, 0.6), -2, 2), L.paint, 4, 1); } }
    else {
      ball(r, (L.sleeve === 'puff' ? 3.7 : 2.7) * k, (L.sleeve === 'puff' ? 3.5 : 2.7) * k, M); tube(r, el, 4.8 * k, 4 * k, M);
      if (L.sleeve === 'short') { tube(mid(r, el, 0.7), el, 3.8 * k, 3.8 * k, skin); tube(el, wr, 4 * k, 2.8 * k, skin); }
      else if (style === 'robe' && L.sleeve !== 'tight') { u = mid(el, ha, 0.94); strip(el, u, 4.4 * k, 8, M); var Q = axis(el, u); tube(Q(Q.l - 0.4, -3.4), Q(Q.l - 0.4, 3.4), 1.8, 1.8, near ? ramp(TR) : ramp(sh(TR, -0.3))); }
      else tube(el, wr, (style === 'vest' ? 4.6 : 4.1) * k, 3.1 * k, M);
      if (style === 'coat') tube(mid(el, ha, 0.52), mid(el, ha, 0.86), 4.9 * k, 5.2 * k, near ? ramp(L.trim ? TR : sh(CL.b, 0.16)) : back(CL)); // turned-back cuff
    }
    if (L.wraps) { tube(mid(el, ha, 0.25), wr, 3.8 * k, 3.4 * k, near ? ramp('#d6dee7') : ramp(STEEL)); if (near) { dot(off(mid(el, ha, 0.4), -1, 0), STEEL, 3, 1); dot(off(mid(el, ha, 0.7), -1, 0), STEEL, 3, 1); } }
    else if (L.bracer) tube(mid(el, ha, 0.3), wr, 4.4 * k, 4 * k, ramp(near ? L.bracer : sh(L.bracer, -0.26)));
    if (GL) tube(mid(el, ha, L.fists ? 0.2 : 0.4), wr, (L.fists ? 6 : 5) * k, (L.fists ? 6.4 : 4.6) * k, GL);
    if (near) K.front(0);
  }
  function hand(near) {
    var ha = near ? j.haF : j.haB, k = Math.min(1.3, 0.6 + B.limb * 0.4), M = L.gauntlet ? ramp(near ? L.gauntlet : sh(L.gauntlet, -0.26)) : style === 'plate' ? (near ? MT : back(MT)) : near ? SK : back(SK);
    if (L.wraps && !L.gauntlet) M = near ? ramp('#d6dee7') : ramp(STEEL);
    if (L.fists) { ball(off(ha, 0.8, 0), 4.2 * k, 3.9 * k, M); dot(off(ha, 1, -2 * k), M.hi, 2, 1); if (L.fists > 1) for (var i = 0; i < 3; i++) dot(off(ha, 3 * k, -2 + i * 2), GOLD); return; }
    ball(ha, 1.9 * k, 1.9 * k, M);
  }
  function spirits() { // the extra arms of a six-armed fighting spirit
    var M = ramp(L.arms), k;
    for (k = 0; k < 4; k++) {
      var near = k % 2, up = k < 2, r = near ? at(0.14, -B.ch * 0.8) : at(0.14, B.ch * 0.5), a = ((up ? -52 : 24) + Math.sin(ph + k * 1.6) * 7) * D, s = near ? -1 : 1;
      var el = off(r, s * Math.cos(a) * 9, Math.sin(a) * 9), ha = p.smear ? off(el, 9.4 + s * 2, up ? 2.6 : -2) : off(el, s * (up ? 2.4 : 5) + 1.6, up ? -8.6 : -6.4), N = near ? M : back(M); // all fists fly forward on a strike
      tube(r, el, 4.6, 3.8, N); tube(el, ha, 4, 3, N); ball(ha, 2.5, 2.5, N);
    }
  }
  function pauldron(near) {
    var lv = L.pauld || (style === 'plate' ? 1 : 0); if (!lv || (L.onepauld && !near)) return;
    var q = near ? at(0.1, -B.ch * 0.6) : at(0.1, B.ch * 0.56), c = L.pauldCol || MT.b, M = ramp(near ? c : sh(c, -0.28)), r = 3 + lv * 0.75 + Math.max(0, B.limb - 1) * 1.6, k;
    if (L.pauldType === 'skull') { ball(off(q, 0, -0.6), r + 0.6, r + 0.2, M); if (near) { dot(off(q, -1, -1), INK, 2, 2); dot(off(q, 2, -1), INK, 2, 2); for (k = 0; k < 3; k++) dot(off(q, -1 + k * 2, r), INK, 1, 2); } return; }
    if (lv === 3) for (k = 0; k < 3; k++) tube(off(q, -r * 0.7 + k * r * 0.45, -r * 0.3), off(q, -r - 3.4 + k * 2.6, -r * 0.5 - 0.6 - k * 2.1), 2.6, 0.8, ramp(near ? '#d6dee7' : STEEL));
    slab(off(q, -0.3, r * 0.75), r * 0.9, 1.7, M, 0.12); ball(q, r + 0.4, r, M, 0.35);
    if (near) dot(off(q, -r * 0.7, r * 0.2), L.pauldCol ? M.hi : TR, r * 1.5, 1);
    if (L.fringe && near) for (k = 0; k < 4; k++) dot(off(q, -r + 0.6 + k * 2, r * 0.75), k % 2 ? GOLD : '#ffb24a', 1, 3); // epaulette
  }

  // ---------------- torso ----------------
  var COAT = { jacket: 2.6, tails: 12, trench: 15.5 }, ROBE = { short: 9.5, slit: 15.5, wide: 16.4 };
  function belt(t) {
    var c = L.belt || '#4a302a'; tube(at(t, -B.wa - 0.2), at(t, B.wa + 0.2), 2.4, 2.4, ramp(c)); dot(off(at(t, B.wa * 0.35), -1, -1), L.buckle || GOLD, 3, 2); dot(off(at(t, B.wa * 0.35), 0, 0), INK);
    if (L.buckle) { slab(at(t, B.wa * 0.4), 3, 2.6, ramp(L.buckle)); dot(at(t, B.wa * 0.4), '#c4323a', 1, 1); } // a champion's plate
    if (L.pouch) { slab(off(at(t, -B.wa * 0.7), 0, 2.4), 2, 2.2, ramp(WOOD)); dot(off(at(t, -B.wa * 0.7), -1, 1), '#d8ae88', 3, 1); slab(off(at(t, B.wa * 0.95), 0, 2), 1.5, 1.7, ramp('#624034')); }
  }
  function body(M) { ball(at(0.3, 0.4), B.ch, B.tor * 5.4, M); tube(at(0.42, 0.2), at(0.92, 0), B.wa * 2 + 0.8, B.wa * 2, M); } // rib cage, waist, slope of the shoulders
  function under() { // panels on the far side hang behind the legs
    if (style === 'coat' && L.cut !== 'jacket' && L.cut !== 'tails') gores(2, 0.6, 1.05, 0.82, (COAT[L.cut] || 11) * B.leg, 2.4, back(CL), L.trim ? ramp(sh(TR, -0.3)) : null);
    if (style === 'robe' && L.cut === 'slit') gores(3, -0.2, 1.05, 0.82, 15 * B.leg, 3, back(CL), ramp(sh(TR, -0.3)));
  }
  function torso() {
    var c = B.ch, w = B.wa, g = B.leg, k, e, shirt = L.shirt || '#d6dee7', hem = ramp(TR);
    if (L.bones) { // spine, open ribs, pelvis
      tube(at(0, 0), at(1, 0), 2, 2, back(SK)); for (k = 0; k < 4; k++) tube(at(0.1 + k * 0.15, -4.2 + k * 0.4), at(0.16 + k * 0.15, 4 - k * 0.6), 1.7, 1.4, SK); tube(at(0.98, -3), at(0.98, 3), 3, 3, SK);
      gores(3, -0.8, 0.8, 0.95, (L.sash ? 8 : 5.6) * g, 1, L.sash ? ramp(L.sash) : CL); return;
    }
    ball(at(1, 0), B.hp, 3.3, style === 'plate' || style === 'robe' ? CL : PA);
    if (style === 'plate') {
      K.sep(true); gores(4, -0.85, 0.85, 0.88, 5 * g, 1.8, MT); // fauld
      ball(at(0.3, 0.4), c + 0.6, B.tor * 5.6, MT); slab(at(0.7, 0.1), w + 0.7, 2, MT); slab(at(0.88, 0), w + 0.9, 1.8, MT); K.sep(false);
      line(at(0.06, c * 0.42), at(0.52, c * 0.4), MT.hi); dot(at(0.3, c * 0.42 + 1), MT.sd, 1, 4); // keel of the breastplate
    } else if (style === 'robe') {
      body(CL);
      if (L.cut === 'layer') gores(5, -1, 1, 0.8, 16 * g, 3.8, ramp(L.cloth2 || sh(CL.b, -0.35)), hem);
      if (L.cut === 'slit') e = gores(4, -1, 0.1, 0.8, 15.6 * g, 4, CL, hem); else e = gores(5, L.cut === 'wide' ? -1.25 : -1, 1, 0.8, (L.cut === 'layer' ? 11 : ROBE[L.cut] || 16) * g, L.cut === 'wide' ? 7.4 : L.cut === 'layer' ? 4.6 : 4, CL, hem);
      k = at(0.8, w * 0.42); line(at(0.1, w * 0.5), k, TR); if (L.cut !== 'slit') line(k, off(e[3], 0, 0), TR); line(at(0.02, -1.4), at(0.26, w * 0.5), TR); // crossed collar and front seam
    } else if (style === 'coat') {
      body(CL); gores(L.cut === 'tails' ? 3 : 4, -1, L.cut === 'tails' ? -0.35 : 0.28, 0.82, (COAT[L.cut] || 11.5) * g, 2.8, CL, L.trim ? hem : null); if (L.cut === 'jacket') gores(4, -0.9, 0.95, 0.82, 3 * g, 0.6, CL, L.trim ? hem : null);
      panel([at(-0.02, 0.4), at(-0.02, 3.4), at(0.84, w * 0.72), at(0.84, w * 0.3)], shirt);
      tube(at(-0.02, -0.4), at(0.56, w * 0.16), 2.4, 1.3, ramp(sh(CL.b, 0.18))); tube(at(0, 4), at(0.5, w * 0.86), 1.8, 1.1, ramp(sh(CL.b, 0.18))); // lapels
      for (k = 0; k < 3; k++) dot(at(0.6 + k * 0.17, w * 0.02), L.trim ? TR : GOLD); // buttons
      if (L.tie) { dot(at(0.06, 2), L.tie, 2, 2); dot(at(0.22, 2.2), L.tie, 1, 4); }
      if (L.frog) for (k = 0; k < 3; k++) line(at(0.16 + k * 0.2, -w * 0.1), at(0.14 + k * 0.2, w * 0.95), L.frog); // hussar braid across the chest
    } else if (style === 'leather') {
      if (L.scales) K.tex(LE, 2); if (L.cut !== 'jacket') gores(4, -0.95, 0.95, 0.86, 5.4 * g, 1.2, LE); body(LE);
      for (k = 0; k < 4; k++) dot(at(0.12 + k * 0.14, c * 0.4 - (k % 2)), LE.hi, 2, 1); line(at(0.08, c * 0.4), at(0.7, c * 0.34), LE.dk); // lacing
      tube(at(0.02, -c * 0.4), at(0.04, c * 0.5), 2.2, 2.2, CL); // collar of the shirt beneath
    } else if (style === 'vest') {
      body(ramp(shirt)); panel([at(0.02, -c * 0.7), at(0.1, -c), at(0.88, -w - 0.3), at(0.9, w * 0.1), at(0.5, w * 0.1), at(0.05, 0.2)], CL.b); panel([at(0.06, c * 0.72), at(0.3, c + 0.2), at(0.88, w + 0.3), at(0.88, w * 0.72)], CL.b);
      dot(at(0.5, w * 0.24), TR); dot(at(0.66, w * 0.22), TR);
    } else if (style === 'gi') {
      gores(3, -0.8, 0.9, 0.84, 4.4 * g, 1, CL); body(CL); panel([at(-0.02, 0.2), at(-0.02, 3.2), at(0.3, c * 0.42)], SK.b); tube(at(-0.02, -0.6), at(0.8, w * 0.8), 1.9, 1.5, L.trim ? hem : ramp(sh(CL.b, -0.24)));
    } else if (style === 'bare') {
      body(SK); ball(at(0.24, c * 0.42), c * 0.5, 2.7, SK); line(at(0.42, c * 0.06), at(0.4, c * 0.8), SK.sd); // chest
      dot(at(0.56, w * 0.34), SK.sd, 3, 1); dot(at(0.7, w * 0.34), SK.sd, 3, 1); line(at(0.46, w * 0.44), at(0.8, w * 0.4), SK.sd); // abdomen
      if (L.cut === 'kilt') { gores(5, -0.95, 0.95, 0.9, 7.6 * g, 2, LE); for (k = 0; k < 4; k++) dot(off(at(0.95, (-0.7 + k * 0.45) * B.hp), 0, 4 * g), GOLD, 1, 1); }
    } else { body(CL); if (L.cut !== 'jacket') gores(4, -0.95, 0.95, 0.84, 6.4 * g, 1.6, CL, hem); }
    if (L.overalls) { var OV = L.overalls; panel([at(0.3, 0.2), at(0.3, c * 0.84), at(0.92, w), at(0.92, -w * 0.2)], OV); line(at(0, -c * 0.1), at(0.32, 0.6), OV); line(at(0.02, c * 0.7), at(0.32, c * 0.7), OV); dot(at(0.34, 1), GOLD); dot(at(0.34, c * 0.66), GOLD); }
    if (L.strap) { tube(at(0.04, c * 0.5), at(0.8, -w * 0.9), 2, 2, ramp('#4a302a')); dot(at(0.36, c * 0.1), GOLD, 2, 2); }
    if (L.xstrap) { line(at(0.04, -c * 0.5), at(0.8, w * 0.9), '#24181a'); line(at(0.08, -c * 0.5), at(0.84, w * 0.9), '#4a302a'); line(at(0.04, c * 0.6), at(0.8, -w * 0.9), '#24181a'); line(at(0.08, c * 0.6), at(0.84, -w * 0.9), '#4a302a'); dot(at(0.42, 0), '#b0bccb', 2, 2); }
    if (L.stripe) { line(at(0.36, -c), at(0.36, c), L.stripe); line(at(0.6, -w), at(0.6, w), WHITE); }
    if (L.paint) { line(at(0.14, c * 0.2), at(0.36, c * 0.95), L.paint); line(at(0.24, 0), at(0.46, c * 0.8), L.paint); }
    if (style !== 'robe' && style !== 'gi' || L.sash) { if (L.sash) sash(); else belt(0.86); }
    if (L.apron) { gores(3, 0, 0.92, 0.56, 14 * g, 1, ramp(L.apron)); panel([at(0.16, 0.4), at(0.16, c * 0.8), at(0.62, w), at(0.62, 0)], L.apron); line(at(0, -0.8), at(0.16, 0.6), L.apron); dot(at(1, w * 0.2), sh(L.apron, -0.25), 4, 1); }
    if (L.tabard) {
      var TB = ramp(L.tabard), em = L.emblem || TR, tq = at(0.34, c * 0.3); gores(3, 0, 0.85, 0.86, 10 * g, 0.8, TB, ramp(em)); panel([at(0.02, -0.6), at(0.02, c * 0.78), at(0.86, w * 0.9), at(0.86, -w * 0.1)], L.tabard);
      dot(off(tq, 0, -2), em, 1, 6); dot(off(tq, -2, -1), em, 5, 1); belt(0.86);
    }
    if (L.chains) { for (k = 0; k < 9; k++) { var cq = at(0.02 + k * 0.1, -c * 0.8 + k * (c * 0.8 + w) / 8); dot(cq, k % 2 ? L.chains : sh(L.chains, 0.4), k % 2 ? 1 : 2, k % 2 ? 1 : 2); } for (k = 0; k < 6; k++) dot(off(at(0.9, -w), -1 - k * 0.3 + Math.sin(ph) * k * 0.2, k * 2), k % 2 ? L.chains : sh(L.chains, 0.4), k % 2 ? 1 : 2, 2); }
    if (L.bag) { line(at(0.02, c * 0.6), at(0.9, -w), '#4a302a'); var bq = off(at(1, -w * 0.8), -1.6, 1); slab(bq, 4.6, 4, ramp(L.bag)); slab(off(bq, 0, -1.6), 4.8, 2.2, ramp(sh(L.bag, 0.2))); if (L.bag === WHITE || L.cross) { dot(off(bq, 0, -1), '#c4323a', 1, 5); dot(off(bq, -2, 1), '#c4323a', 5, 1); } else { dot(off(bq, -3, -6), WHITE, 5, 2); dot(off(bq, 0, 0), GOLD, 1, 2); } }
    if (L.bandolier) { tube(at(0.04, c * 0.6), at(0.84, -w * 0.9), 2.4, 2.4, ramp('#4a302a')); for (k = 0; k < 4; k++) dot(at(0.14 + k * 0.18, c * 0.36 - k * (c * 0.36 + w * 0.7) / 4), ['#86bf68', '#c4323a', '#7ab8ff', '#ffb24a'][k], 1, 2); }
    if (L.medal) { dot(at(0.24, c * 0.5), '#c4323a', 2, 1); dot(at(0.3, c * 0.5), GOLD, 2, 2); dot(at(0.24, c * 0.86), '#2654b0', 1, 1); dot(at(0.3, c * 0.86), GOLD, 1, 2); }
  }
  function sash() { // a wide wrap with a knot and two hanging tails
    var M = ramp(L.sash), q = at(0.84, B.wa * 0.55); tube(at(0.82, -B.wa), at(0.84, B.wa), 3.4, 3.4, M); tube(q, off(q, 1.6, 8), 2.4, 1.6, M); tube(q, off(q, -1.2, 6.4), 2.2, 1.6, M); ball(q, 1.6, 1.6, M);
  }
  function shoulders() { // what lies over the shoulders: cape clasp, fur, scarf, collar, beads
    var c = B.ch, k;
    if (L.cape) { var CM = ramp(L.cape); tube(at(0.05, -c * 0.9), at(0.07, c * 0.5), 3.6, 2.8, CM); dot(at(0.12, c * 0.42), GOLD, 2, 2); }
    if (L.capelet) { var CP = ramp(L.capelet); ball(at(0.22, 0), c + 1.6, 4.8, CP, 0.7); for (k = 0; k < 6; k++) dot(at(0.44 + (k % 2) * 0.06, (-0.9 + k * 0.36) * c), CP.dk, 1, 1); dot(at(0.1, c * 0.4), GOLD, 2, 2); }
    if (L.fur) { var FM = ramp(L.fur); K.tex(FM, 1); for (k = 0; k < 7; k++) { var s = -1 + k / 3; ball(at(0.05 + Math.abs(s) * 0.09, s * (c + 0.6)), 2.7, 2.5, FM); } for (k = 0; k < 4; k++) tube(at(0.14, (-0.9 + k * 0.6) * c), at(0.32, (-1.05 + k * 0.62) * c), 2.4, 0.8, FM); }
    if (L.leaves) { for (k = 0; k < 8; k++) tube(at(0.02, (-0.9 + k * 0.25) * c), at(0.36 + (k % 2) * 0.12, (-1.1 + k * 0.31) * c), 3.4, 1, ramp(k % 2 ? '#5c9e56' : '#86bf68')); }
    if (L.scarf) { var SC = ramp(L.scarf); ball(at(-0.02, 0.3), 4.4, 2.3, SC); tube(at(0, 1.8), at(0.42, 2.8), 2.6, 2, SC); }
    if (L.collar) { panel([at(-0.1, -2.4), at(-0.1, 3), at(0.16, 2.4), at(0.06, 0.6), at(0.12, -1.6)], L.collar); dot(at(0.16, 1.8), sh(L.collar, -0.3), 1, 2); }
    if (L.ruff) for (k = 0; k < 7; k++) ball(at(-0.06 + (k % 2) * 0.05, -4.6 + k * 1.6), 1.7, 1.9, ramp(L.ruff));
    if (L.highcollar) { var HC = ramp(L.highcollar); tube(at(0.08, -3.4), at(-0.55, -5.8), 4.4, 3, HC); tube(at(0.08, 3), at(-0.2, 5), 3, 2, HC); }
    if (L.beads) for (k = 0; k < 7; k++) { var a = (200 - k * 36) * D; ball(at(0.14 - Math.sin(a) * 0.3 + 0.12, Math.cos(a) * c * 0.72 + 0.4), 1.4, 1.4, ramp(L.beads)); }
    if (L.tape) { line(at(-0.02, -1.6), at(0.75, -0.6), L.tape); line(at(-0.02, 2.4), at(0.62, c * 0.62), L.tape); for (k = 0; k < 3; k++) dot(at(0.16 + k * 0.2, -1.2 + k * 0.2), INK); }
    if (style === 'coat' && !L.collar && !L.scarf && !L.fur && !L.ruff && !L.highcollar) tube(at(-0.14, -2.6), at(0.04, -1.6), 2.2, 2.2, ramp(sh(CL.b, 0.18))); // raised collar
  }

  // ---------------- head ----------------
  function eyes() {
    if (p.lie) return;
    var e = L.glowEye || L.eye || '#3f80e0';
    if (L.bones) { dot(hd(0, -0.6), INK, 2, 3); dot(hd(3, -0.6), INK, 2, 3); dot(hd(4, 2.4), INK); dot(hd(1, 4), INK, 1, 2); dot(hd(3, 4), INK, 1, 2); if (L.glowEye) { dot(hd(1, 0.4), L.glowEye); dot(hd(3, 0.4), L.glowEye); } return; }
    if (p.wince) { dot(hd(0, 0.4), INK, 3, 1); dot(hd(4, 0.4), INK, 1, 1); dot(hd(2, 3.4), WHITE, 2, 1); return; }
    var f = L.face, bc = f === 'old' ? HR.li : HR.dk;
    if (p.blink || (f === 'gentle' && !L.glowEye)) { dot(hd(-1, 0.8), SK.dk); dot(hd(0, p.blink ? 0.8 : -0.2), SK.dk, 2, 1); if (!p.blink) dot(hd(2, 0.8), SK.dk); dot(hd(4, p.blink ? 0.8 : -0.2), SK.dk, 1, 1); } // smiling eyes arch upward
    else if (L.glowEye) { dot(hd(0, 0), e, 3, 1); dot(hd(1, 0), WHITE); dot(hd(4, 0), e, 1, 1); if (f === 'fierce') dot(hd(-1, -1), e); }
    else if (f === 'cute') { dot(hd(0, -1.4), INK, 2, 3); dot(hd(0, 0.6), e, 2, 1); dot(hd(0, -1.4), WHITE); dot(hd(4, -1.4), INK, 1, 3); }
    else if (f === 'sly' || f === 'tired') { dot(hd(-1, -0.6), SK.sd, 3, 1); dot(hd(0, 0.4), INK, 2, 1); dot(hd(1, 0.4), e); dot(hd(4, 0.4), INK); if (f === 'tired') { dot(hd(0, 1.6), SK.sd, 2, 1); dot(hd(4, 1.6), SK.sd); } }
    else { dot(hd(0, -0.4), INK, 2, 2); dot(hd(0, 0.6), e); dot(hd(0, -0.4), WHITE); dot(hd(4, -0.4), INK, 1, 2); }
    if (f === 'stern' || f === 'fierce') { dot(hd(-1, -3), bc, 2, 1); dot(hd(1, -2), bc, 2, 1); dot(hd(4, -2), bc, 1, 1); if (f === 'fierce') dot(hd(-1, -2), bc, 1, 1); } // brows drawn down to the nose
    else if (f === 'sly') { dot(hd(-1, -2), bc, 2, 1); dot(hd(1, -3), bc, 1, 1); dot(hd(4, -3), bc, 1, 1); }
    else if (f === 'old') { dot(hd(-2, -2), bc, 4, 2); dot(hd(4, -2), bc, 2, 1); }
    else { dot(hd(-1, f === 'cute' ? -3 : -2), bc, 3, 1); dot(hd(4, f === 'cute' ? -3 : -2), bc, 1, 1); }
    if (f === 'old') { dot(hd(-2, 1.4), SK.sd, 1, 2); dot(hd(1, 2), SK.sd); }
    if (f === 'cute' || f === 'gentle') { dot(hd(-1, 2), '#e8786a', 2, 1); dot(hd(4, 2), '#e8786a'); }
    if (L.freckles) { dot(hd(-1, 1.8), SK.sd); dot(hd(1, 1.8), SK.sd); dot(hd(4, 1.8), SK.sd); }
    if (L.scar) { dot(hd(1, -4), '#e0705f'); dot(hd(1, -3), '#e0705f'); dot(hd(0, 1.4), '#e0705f'); dot(hd(0, 2.4), '#e0705f'); }
    if (L.tattoo) { dot(hd(-2, 0.6), L.tattoo, 1, 3); dot(hd(-1, 2.6), L.tattoo, 2, 1); dot(hd(4, 1.6), L.tattoo, 1, 2); }
    if (L.paint) { dot(hd(0, 2), L.paint, 2, 1); dot(hd(4, 2), L.paint, 1, 1); }
    if (L.mask) return;
    if (L.stubble) { dot(hd(-1, 3.6), SK.sd, 2, 1); dot(hd(0, 4.8), SK.sd, 4, 1); dot(hd(4, 4), SK.sd); }
    if (p.smear) { dot(hd(2, 3), '#561424', 2, 2); return; } // a shout on the strike
    if (L.lips) dot(hd(2, 3.2), '#c4323a', 3, 1); else if (f === 'fierce') { dot(hd(1, 3), INK, 4, 1); dot(hd(2, 3), WHITE, 2, 1); } else if (f === 'sly') { dot(hd(2, 3.6), SK.dk, 2, 1); dot(hd(4, 2.8), SK.dk); }
    else if (f === 'gentle' || f === 'cute') { dot(hd(2, 3.4), '#a0403c', 2, 1); dot(hd(1, 2.8), SK.dk); } else dot(hd(f === 'stern' ? 2 : 3, 3.2), SK.dk, f === 'stern' ? 3 : 2, 1);
    if (L.mustache) { tube(hd(1, 2), hd(5, 2), 1.5, 1.5, HR); dot(hd(-1, 1.4), HR.b); dot(hd(6, 1.4), HR.b); }
  }
  function hairBack() {
    var hs = L.hs || 0; ball(hd(-1.6, -0.9), 5.3, 5.4, HR);
    if (hs === 2) { ball(hd(-2.6, 1.8), 3.8, 4.4, HR); tube(hd(-4, 2), hd(-3.6, 6.2), 3.4, 1.6, HR); }
    var sw = Math.sin(ph) * 0.8, k;
    if (hs === 4) { chain([hd(-4, 1), hd(-6.4, 5), hd(-6.6 + sw * 0.4, 9.4), hd(-7.4 + sw, 14)], 3.6, 1.6, HR); for (k = 0; k < 4; k++) dot(hd(-7 + sw * k * 0.25, 4 + k * 2.6), HR.sd, 3, 1); dot(hd(-8 + sw, 13), L.trim ? TR : '#c4323a', 3, 2); }
    if (hs === 5) { ball(hd(-2, 1.6), 5.4, 5, HR); tube(hd(-4.4, 0), hd(-4.2, 5), 4, 4.6, HR); }
    if (hs === 6) { tube(hd(-2, -4), hd(-8.4, -2.4), 6, 1.6, HR); tube(hd(-3, -1), hd(-8, 2), 5, 1.4, HR); }
    if (hs === 7) { for (k = 0; k < 7; k++) ball(hd(-1.4 + Math.cos((150 - k * 44) * D) * 5.8, -2.2 - Math.sin((150 - k * 44) * D) * 5), 3.3, 3.2, HR); ball(hd(-5.4, 3), 3, 3, HR); }
    if (hs === 8) { chain([hd(-4, -4), hd(-9, -5), hd(-11.4 + sw * 0.5, 0), hd(-11 + sw, 8)], 3.6, 1.2, HR); dot(hd(-6, -6), L.trim ? TR : '#ff6fc8', 2, 3); }
    if (hs === 9) for (k = 0; k < 6; k++) { var a = (124 + k * 26) * D; tube(hd(-2, -0.6), hd(-2 + Math.cos(a) * 11.4, -0.6 - Math.sin(a) * 10 + (k > 3 ? 2 : 0)), 5.6, 1, HR); }
    if (hs === 11) { ball(hd(-5.6, -5.4), 3.2, 3, HR); dot(hd(-6, -5), HR.sd, 2, 1); tube(hd(-8.6, -8), hd(-2.6, -3.4), 1.1, 1.1, ramp(L.trim ? TR : GOLD)); }
    if (hs === 12) for (k = 0; k < 5; k++) { chain([hd(-1 - k * 1.1, -3 + k), hd(-4.6 - k * 0.7, 2 + k * 0.6), hd(-4.8 - k * 0.8 + sw * 0.6, 8 + k * 0.4)], 2, 1.6, HR); dot(hd(-5.4 - k * 0.8 + sw * 0.6, 6.6 + k * 0.4), k % 2 ? GOLD : BONE, 2, 1); }
    if (hs === 3 && !L.long) { tube(hd(-3.6, -1), hd(-5.4, 6), 5, 4.4, HR); tube(hd(-5.2, 5), hd(-6.6, 13), 4.2, 1.6, HR); tube(hd(-3.4, 4), hd(-3.8, 11), 3, 1.4, HR); }
    if (L.ponytail) { var b = Math.sin(ph) * 0.8; chain([hd(-4.6, -3.6), hd(-8.6, -3.4), hd(-10.6 + b * 0.4, 1), hd(-10.4 + b, 6)], 2.8, 1.2, HR); dot(hd(-6.4, -4.6), L.trim ? TR : '#c4323a', 2, 3); }
    if (L.topknot) { ball(hd(-2.4, -7.6), 2.2, 2, HR); dot(hd(-3, -6), L.trim ? TR : '#c4323a', 3, 1); }
  }
  function hairFront() {
    var hs = L.hs || 0, k;
    if (L.mohawk) { for (k = 0; k < 6; k++) { var a = (-150 + k * 26) * D; tube(hd(Math.cos(a) * 4, -1 + Math.sin(a) * 4), hd(Math.cos(a) * 9.4 - 1.4, -1 + Math.sin(a) * 9.4), 3, 1, HR); } return; }
    ball(hd(-0.9, -3.4), 5.4, 3, HR); if (hs !== 13) tube(hd(-2.4, -2.4), hd(-1.8, 1.8), 2.8, 1.2, HR); // crown, sideburn
    if (hs === 4 || hs === 11) { tube(hd(1, -5.6), hd(4.8, -2.6), 2.8, 1.4, HR); tube(hd(0, -5.4), hd(-3, -1), 3, 2, HR); return; } // parted and drawn back
    if (hs === 5 || hs === 14) { for (k = 0; k < 5; k++) strip(hd(-2.6 + k * 1.9, -5), hd(-2.8 + k * 2, hs === 14 ? -1.9 : -1.5 - (k % 2) * 0.6), 2.6, 2.4, HR); tube(hd(-3, -2), hd(-2.6, hs === 14 ? 0.6 : 5), 3.2, 2.6, HR); return; }
    if (hs === 6) { tube(hd(4.4, -4.4), hd(-4, -6), 3.2, 3.4, HR); tube(hd(3.4, -3.4), hd(-3, -4), 1.8, 2.6, HR); dot(hd(1, -6), HR.hi, 3, 1); return; }
    if (hs === 7) { for (k = 0; k < 5; k++) ball(hd(-4 + k * 2.1, -4.8 - (k % 2) * 1.6), 2.3, 2.2, HR); ball(hd(4.4, -3.2), 1.7, 1.6, HR); return; }
    if (hs === 8) { chain([hd(2.6, -5), hd(6, -7), hd(8.6, -2), hd(7.6, 4)], 2.6, 1, back(HR)); tube(hd(1.6, -5.6), hd(4.6, -1.8), 2.8, 1, HR); tube(hd(0, -5.6), hd(-0.6, -1.6), 2.8, 1.2, HR); return; }
    if (hs === 9) { for (k = 0; k < 4; k++) tube(hd(-1.6 + k * 1.6, -4.6), hd(-0.6 + k * 1.9, -0.8 - (k % 2) * 1.4), 2.8, 0.8, HR); tube(hd(-2.6, -2), hd(-2, 6), 3.4, 1, HR); return; }
    if (hs === 10) { tube(hd(-1, -5.6), hd(4.8, -4.4), 3.4, 2.4, HR); tube(hd(3.6, -4.8), hd(3.6, 2.6), 3, 1, HR); tube(hd(1.6, -5), hd(1.8, 0), 2.6, 1, HR); return; }
    if (hs === 12) { for (k = 0; k < 3; k++) tube(hd(0 + k * 1.7, -5), hd(1 + k * 2, -1.8), 1.8, 1.4, HR); return; }
    if (hs === 13) { chain([hd(-4.6, -5.4), hd(0, -7.8), hd(4.6, -7), hd(6.4, -4.4)], 3, 2.4, HR); dot(hd(-3, -1.8), HR.sd, 2, 1); dot(hd(-2, 0), HR.sd, 1, 1); return; }
    if (hs === 0) { // spiky
      for (k = 0; k < 5; k++) { var s = (-172 + k * 32) * D; tube(hd(-0.8 + Math.cos(s) * 3.6, -2.4 + Math.sin(s) * 2.6), hd(-1.4 + Math.cos(s) * 8.2, -2.6 + Math.sin(s) * 6.8), 3.4, 0.8, HR); }
      tube(hd(0, -5), hd(1.4, -1.6), 2.8, 0.9, HR); tube(hd(2.4, -4.8), hd(4.6, -2), 2.8, 0.9, HR);
    } else if (hs === 1) { tube(hd(3.6, -4.4), hd(-4.4, -5.8), 3.4, 3, HR); tube(hd(-3, -5), hd(-7.6, -4.2), 3.4, 0.9, HR); tube(hd(-3, -2.6), hd(-7.4, -0.8), 3.2, 0.9, HR); tube(hd(2.6, -5), hd(5.4, -2.4), 2.8, 1, HR); }
    else if (hs === 2) { tube(hd(-1, -5), hd(0.2, -1.4), 3.2, 1.4, HR); tube(hd(1.6, -5.2), hd(2.6, -1.8), 3, 1.4, HR); tube(hd(3.4, -4.6), hd(5, -1.6), 2.4, 1.2, HR); tube(hd(-2.8, -2), hd(-1.6, 4.4), 3.2, 1.6, HR); }
    else { tube(hd(1.8, -5.4), hd(5.2, -1.2), 3.2, 1, HR); tube(hd(0.4, -5.4), hd(-1.6, -0.4), 3.2, 1.2, HR); tube(hd(-2.4, -2), hd(-2.2, 5.6), 2.8, 1, HR); }
  }
  function beard() {
    var lng = style === 'robe' || L.race === 'dwarf' || L.beard === 'long'; ball(hd(1.6, 4), 3.6, 2.4, HR); tube(hd(-1.4, 1.6), hd(0.4, 4.4), 2.2, 2.4, HR);
    if (lng) { tube(hd(1.8, 4.4), hd(2.6, 11.5), 5.4, 1.6, HR); dot(hd(1.6, 7), HR.sd, 1, 3); } else tube(hd(2, 4.6), hd(3, 7.4), 3.6, 1.4, HR);
    dot(hd(1, 3), HR.li, 4, 1); // moustache
  }
  function horn(far, k, col) {
    var t = L.hornType || 'bull', M = ramp(far ? sh(col, -0.3) : col), x = far ? 2.2 : -1.8, d = far ? 1 : -1;
    if (t === 'back') chain([hd(x + 1, -4.4), hd(x - 3, -8 * k), hd(x - 8.4 * k, -10.6 * k), hd(x - 12.6 * k, -9.4 * k)], 3.2 * k, 0.9, M);
    else if (t === 'ram') { if (far) return; chain([hd(-1.4, -4.4), hd(-5.6 * k, -6.6 * k), hd(-8.8 * k, -2.6), hd(-6.8 * k, 2.4), hd(-3.6, 2.2), hd(-3.8, -0.8)], 4 * k, 1.2, M); }
    else if (t === 'one') { if (far) return; tube(hd(2.6, -4.6), hd(6.6, -14 * k), 3, 0.8, M); }
    else if (t === 'antler') { chain([hd(x, -4.6), hd(x + d * 4, -9), hd(x + d * 3 - 1, -15.4)], 2.6, 1, M); tube(hd(x + d * 3, -8), hd(x + d * 7, -11.6), 1.9, 0.9, M); tube(hd(x + d * 3.6, -11.6), hd(x + d * 7.4, -16), 1.7, 0.8, M); }
    else if (t === 'side') chain([hd(x + d * 1.6, -3.4), hd(x + d * 6 * k, -4), hd(x + d * 9 * k, -8.4 * k)], 3.4 * k, 0.9, M);
    else chain([hd(x, -4.6), hd(x + d * 3.4 * k, -7.4 * k), hd(x + d * 3.6 * k, -11.4 * k), hd(x + d * 1.4 * k, -14 * k)], 3.2 * k, 0.9, M);
  }
  function helm() {
    var t = L.helmType || 'open', M = ramp(L.helm), hornC = L.horns || BONE, k;
    if (t === 'horned') horn(true, 1.2, hornC);
    if (t === 'winged') for (k = 0; k < 4; k++) tube(hd(-2, -3 + k), hd(-11 + k * 0.4, -12 + k * 3.4), 2.8, 1, ramp(k % 2 ? '#d6dee7' : WHITE));
    if (L.plume) { var PL = ramp(L.plume), b = Math.sin(ph) * 0.8; chain([hd(-0.6, -6.4), hd(-3.6, -11.4), hd(-8.6, -11.4), hd(-12 + b, -7), hd(-13 + b, -1.6)], 3.4, 2.4, PL); tube(hd(-8, -10.6), hd(-12, -4), 3.4, 1, PL); }
    if (t === 'dragon') { tube(hd(-1, -5), hd(-10, -9.6), 3, 0.9, ramp(sh(M.b, 0.25))); tube(hd(-2.6, -2.4), hd(-10.6, -4.6), 2.8, 0.9, ramp(sh(M.b, 0.25))); }
    ball(hd(-0.4, -1.8), 6.2, 5.6, M, t === 'great' ? 1 : 0.35);
    if (t === 'great') { tube(hd(0, -1), hd(0.5, 3.4), 11.4, 9.6, M); dot(hd(0, 0), INK, 6, 1); dot(hd(0, 1), M.dk, 6, 1); for (k = 0; k < 3; k++) dot(hd(1 + k * 2, 3.4), M.dk); line(hd(2.6, -6.4), hd(2.8, -1), M.hi); if (L.glowEye) { dot(hd(1, 0), L.glowEye, 2, 1); dot(hd(4, 0), L.glowEye); } }
    else if (t === 'dragon') { tube(hd(1.4, -1.4), hd(8.4, 1.2), 4.6, 1.8, M); dot(hd(0, 0.6), INK, 4, 1); dot(hd(4, 2.6), WHITE); dot(hd(6, 2.4), WHITE); if (L.glowEye) dot(hd(1, 0.4), L.glowEye, 2, 1); }
    else { tube(hd(-5.8, -1.4), hd(5.4, -1.4), 1.9, 1.7, ramp(sh(M.b, 0.2))); tube(hd(-2.8, -0.6), hd(-1.4, 4), 3.6, 2.2, M); if (t !== 'cap') dot(hd(2, -1), M.b, 1, 4); dot(hd(-3, -5), M.hi, 2, 1); }
    if (t === 'spike') tube(hd(-0.4, -6), hd(-0.4, -13), 3, 0.8, ramp(sh(M.b, 0.25)));
    if (L.crest) { var CR = ramp(L.crest); for (k = 0; k < 7; k++) { var a = (-34 - k * 24) * D; tube(hd(-0.4 + Math.cos(a) * 5.6, -2 + Math.sin(a) * 5), hd(-0.4 + Math.cos(a) * 9.6, -2 + Math.sin(a) * 9.2), 2.8, 2, CR); } }
    if (t === 'horned') horn(false, 1.2, hornC);
  }
  function hoodBack() { var M = ramp(L.hood); ball(hd(-1.4, -0.9), 6.9, 6.8, M); tube(hd(-4, -4), hd(-10, -5), 6, 1.4, M); if (L.hoodEars) { tube(hd(1.8, -5), hd(3.8, -11), 3, 1, back(M)); } }
  function hoodFront() {
    var M = ramp(L.hood); tube(hd(-3.4, -5), hd(4.4, -4.8), 3.8, 2.8, M); tube(hd(-3.6, -4), hd(-2.6, 4.6), 4, 4, M); // the opening's edge frames the face
    ball(at(0.08, 0), B.ch + 0.9, 3.3, M); if (L.hoodEars) tube(hd(-2.4, -5), hd(-3.6, -11.4), 3.4, 1, M);
  }
  var MASK = {
    cloth: function (M) { ball(hd(1.8, 3), 4, 2.7, M); tube(hd(-3.6, 1), hd(1, 2), 2.6, 3, M); },
    beak: function (M) { ball(hd(1.4, 0.4), 4.4, 4.6, M); chain([hd(3.6, 1), hd(8, 2.4), hd(12, 6)], 4.8, 1, M); dot(hd(0, -1), '#c2662f', 4, 4); dot(hd(1, 0), L.glowEye || '#c4323a', 2, 2); line(hd(4, 3), hd(9, 4), M.sd); },
    skull: function (M) { ball(hd(0.8, -0.4), 5, 5, M); slab(hd(2, 4), 2.8, 1.7, M); dot(hd(-1, -1), INK, 3, 3); dot(hd(3, -1), INK, 2, 3); dot(hd(3, 2.4), INK); for (var k = 0; k < 3; k++) dot(hd(0 + k * 2, 4), INK, 1, 2); if (L.glowEye) { dot(hd(0, 0), L.glowEye); dot(hd(4, 0), L.glowEye); } },
    domino: function (M) { dot(hd(-2, -1), M.b, 8, 3); dot(hd(-2, -2), M.hi, 8, 1); dot(hd(0, 0), INK, 2, 1); dot(hd(4, 0), INK); },
    lucha: function (M) { ball(hd(0.2, -0.5), 5.4, 5.4, M); ball(hd(1.4, 2.4), 3.7, 3.1, M); dot(hd(-1, -1), WHITE, 4, 3); dot(hd(4, -1), WHITE, 2, 3); dot(hd(0, 0), INK, 2, 1); dot(hd(4, 0), INK); dot(hd(2, 3), WHITE, 3, 2); dot(hd(3, 3), INK, 2, 1); line(hd(1, -5), hd(1, -2), GOLD); },
    gas: function (M) { ball(hd(1.6, 1.8), 4.4, 3.8, M); ball(hd(5.4, 3.6), 2.4, 2.2, ramp('#56657e')); dot(hd(5, 3), INK, 2, 2); ball(hd(0.4, -0.4), 2, 2, ramp('#c2662f')); dot(hd(0, -1), '#6fe4dc', 2, 2); dot(hd(4, -1), '#6fe4dc', 1, 2); },
    veil: function (M) { strip(hd(1.6, 1.2), hd(2, 6.6), 7.4, 8.6, M); dot(hd(-2, 1), GOLD, 7, 1); }
  };
  var HAT = {
    wizard: function (M, TM) { ball(hd(-0.4, -4), 9.8, 2.1, M); chain([hd(-0.6, -4.6), hd(-2, -10.4), hd(-5.8, -14.4), hd(-10.4, -13.6)], 10.4, 1, M); tube(hd(-5, -6.2), hd(4, -6), 2.2, 2.2, TM); dot(hd(1, -7), '#fff0a8', 2, 2); },
    tall: function (M, TM) { ball(hd(-0.4, -4), 10.6, 2.2, M); chain([hd(-0.6, -4.6), hd(-0.8, -11), hd(-1.4, -16.4), hd(-3, -20)], 10.8, 1.2, M); tube(hd(-5.2, -6.2), hd(4.2, -6), 2.4, 2.4, TM); [[0, -9], [-3, -12], [0, -14]].forEach(function (s) { dot(hd(s[0], s[1]), '#fff0a8', 1, 1); }); dot(hd(0, -8), '#fff0a8', 2, 2); },
    brim: function (M, TM) { ball(hd(0, -3.8), 9.6, 1.9, M); tube(hd(-0.4, -5), hd(-0.6, -7.8), 10, 8.4, M); tube(hd(-4.6, -5.4), hd(3.8, -5.4), 1.9, 1.9, TM); dot(hd(-2, -10), M.sd, 3, 1); },
    tricorne: function (M) { ball(hd(-0.4, -6.4), 5.4, 3.6, M); chain([hd(-9.8, -7), hd(-4, -4.6), hd(3, -4.6), hd(9.4, -7.4)], 3.4, 2.8, M); line(hd(-9, -8), hd(-4, -6), TR); line(hd(-4, -6), hd(3, -6), TR); line(hd(3, -6), hd(9, -8.6), TR); },
    bicorne: function (M) { chain([hd(-11, -3), hd(-7, -7.6), hd(0, -9.4), hd(6.6, -7.2), hd(10.6, -3)], 4.6, 4.6, M); ball(hd(-0.4, -6), 6.6, 3.6, M); line(hd(-10, -5), hd(-6, -9.6), TR); line(hd(-6, -9.6), hd(0, -11.6), TR); line(hd(0, -11.6), hd(6, -9.4), TR); line(hd(6, -9.4), hd(10, -5), TR); ball(hd(1.4, -6.6), 2, 2, ramp('#c4323a')); dot(hd(1, -7), WHITE, 1, 1); },
    top: function (M, TM) { slab(hd(-0.4, -10.4), 4.8, 5.6, M); slab(hd(-0.4, -15), 5.4, 1.2, M); ball(hd(-0.2, -4.4), 8.2, 1.7, M); tube(hd(-4.4, -6.6), hd(3.8, -6.6), 2.2, 2.2, TM); },
    beret: function (M) { ball(hd(-1.8, -5.2), 7, 3, M); tube(hd(-5, -3.4), hd(4.4, -3.6), 1.8, 1.6, ramp(sh(M.b, -0.25))); dot(hd(-2, -9), M.sd, 1, 2); },
    toque: function (M) { ball(hd(-3.6, -10), 3.6, 3.4, M); ball(hd(3, -9.6), 3.2, 3, M); ball(hd(-0.2, -11.4), 4.2, 3.6, M); slab(hd(-0.2, -5.6), 5.4, 2.2, M); },
    cap: function (M) { ball(hd(-0.8, -5.2), 6.2, 3.4, M, 0.4); tube(hd(-5.6, -3.6), hd(4.6, -3.6), 1.9, 1.9, ramp(sh(M.b, -0.3))); tube(hd(3.4, -3), hd(8.2, -2.2), 2, 1.5, ramp('#141a26')); dot(hd(1, -6), TR, 2, 2); },
    beanie: function (M) { ball(hd(-0.6, -4), 5.9, 4.6, M, 0.3); tube(hd(-5.8, -2.8), hd(5, -3), 2.6, 2.6, ramp(sh(M.b, 0.25))); ball(hd(-1, -9.4), 2, 1.9, ramp(sh(M.b, 0.3))); },
    mitre: function (M, TM) { panel([hd(-5.4, -4), hd(-6.2, -9.4), hd(-1, -16), hd(4.4, -9.4), hd(4.6, -4)], M.b); tube(hd(-5, -4.6), hd(4.4, -4.6), 2.2, 2.2, TM); line(hd(-0.8, -14), hd(-0.4, -6), TR); line(hd(-3, -10), hd(2, -10), TR); },
    helmet: function (M, TM) { ball(hd(-0.4, -4), 6.4, 5, M, 0.3); tube(hd(-8, -2.8), hd(7.6, -2.8), 2, 2, ramp(sh(M.b, -0.2))); tube(hd(-5, -8), hd(4, -7.6), 1.8, 1.8, M); slab(hd(2.6, -5.4), 1.7, 2, TM); },
    pith: function (M, TM) { ball(hd(-0.4, -4.4), 6.2, 4.8, M, 0.3); chain([hd(-9.6, -1.4), hd(-4, -3.2), hd(4, -3.4), hd(9.4, -2)], 2.6, 2.4, M); tube(hd(-5.4, -4.2), hd(4.8, -4.4), 1.7, 1.7, TM); ball(hd(-0.4, -9.2), 1.2, 1.1, M); },
    wide: function (M) { for (var k = 0; k < 7; k++) { var s = -1 + k / 3; tube(hd(0, -10.6), hd(s * 11.6, -4.6 + (1 - Math.abs(s)) * 0.8), 2, 4.4, M); } tube(hd(-12, -3.8), hd(11.4, -3.8), 1.6, 1.6, ramp(sh(M.b, -0.25))); line(hd(3, -2), hd(2, 5), '#4a302a'); }, // conical straw
    grad: function (M) { ball(hd(-0.4, -4), 5.8, 3.6, M, 0.3); panel([hd(-9, -7.4), hd(-0.4, -10.6), hd(8.6, -7.4), hd(-0.2, -4.6)], M.b); line(hd(-0.4, -8), hd(-7, -6.4), GOLD); dot(hd(-8, -6), GOLD, 1, 5); dot(hd(-9, -2), GOLD, 3, 2); },
    jester: function (M, TM) { ball(hd(-0.6, -4), 5.8, 3.8, M, 0.3); chain([hd(-3, -5), hd(-8, -9), hd(-12, -5)], 5, 1.4, M); chain([hd(0, -6), hd(-0.6, -12), hd(3, -16)], 5, 1.4, TM); chain([hd(2.6, -5), hd(8, -8.6), hd(11.6, -4)], 4.8, 1.4, M); [[-12.4, -3.6], [3.8, -17], [12, -2.8]].forEach(function (q) { ball(hd(q[0], q[1]), 1.8, 1.8, ramp(GOLD)); }); },
    turban: function (M) { ball(hd(-2.6, -4.8), 5, 3.6, M); ball(hd(2, -5.4), 4.4, 3.2, M); ball(hd(-0.4, -8), 4.4, 2.8, M); tube(hd(-5.4, -2.8), hd(4.8, -3.6), 2.6, 2.4, ramp(sh(M.b, 0.18))); tube(hd(-5.6, -3), hd(-9, 6), 3.4, 2, M); dot(hd(3, -6), L.gem || '#6fe4dc', 2, 2); },
    laurel: function (M) { for (var k = 0; k < 6; k++) tube(hd(-5.4 + k * 2, -2.8 - (k % 2)), hd(-7 + k * 2.2, -6 - (k % 2) * 0.8), 2.4, 0.9, M); },
    leaf: function (M) { for (var k = 0; k < 6; k++) { var a = (-168 + k * 30) * D; tube(hd(Math.cos(a) * 4 - 0.4, -3 + Math.sin(a) * 3), hd(Math.cos(a) * 10 - 0.6, -3 + Math.sin(a) * 9.4), 4, 1, k % 2 ? M : ramp(sh(M.b, 0.22))); } tube(hd(-5.4, -3), hd(5, -3.2), 2, 2, ramp('#7d5442')); },
    nightcap: function (M) { ball(hd(-0.4, -4), 5.9, 3.6, M, 0.4); chain([hd(-1, -5), hd(-5, -9.4), hd(-10, -7.4), hd(-12, 0)], 9, 2, M); ball(hd(-12.2, 2), 2.2, 2.2, ramp(WHITE)); tube(hd(-5.8, -2.8), hd(5, -3), 2.6, 2.6, ramp(WHITE)); dot(hd(-4, -7), '#fff0a8', 1, 1); dot(hd(-1, -6), '#fff0a8', 1, 1); },
    nurse: function (M) { slab(hd(-0.6, -6.4), 5.4, 2.8, M); tube(hd(-5.4, -3.6), hd(4.6, -3.6), 1.6, 1.6, ramp('#d6dee7')); dot(hd(0, -8), '#c4323a', 1, 5); dot(hd(-2, -6), '#c4323a', 5, 1); },
    pelt: function (M) { K.tex(M, 1); ball(hd(-1.6, -3.6), 6.6, 4.8, M); tube(hd(1, -5), hd(8, -3.8), 5.6, 3, M); tube(hd(-3.4, -6), hd(-5, -12), 4, 1, M); tube(hd(-0.4, -7), hd(0.4, -12.4), 3.6, 1, back(M)); dot(hd(3, -6), GOLD, 2, 1); dot(hd(8, -5), INK, 2, 2); dot(hd(3, -2), WHITE, 1, 2); dot(hd(6, -2), WHITE, 1, 2); tube(hd(-4.6, -2), hd(-5, 5), 4.6, 3.4, M); }, // a beast's head worn as a hood
    chest: function (M) { var G2 = ramp(GOLD), k; panel([hd(-7, -9.4), hd(-6.6, -13.4), hd(-1, -16.4), hd(6, -14.8), hd(7.4, -10.6)], M.b); line(hd(-6, -13), hd(-1, -16), GOLD); line(hd(-1, -16), hd(6, -14.6), GOLD); slab(hd(-0.4, -5), 7, 3, M); tube(hd(-7, -7.8), hd(6.4, -7.8), 2, 2, G2); for (k = 0; k < 5; k++) { dot(hd(-5 + k * 2.6, -9), WHITE, 1, 2); dot(hd(-4 + k * 2.6, -10.6), WHITE, 1, 1); } dot(hd(0, -7), GOLD, 2, 4); dot(hd(-2, -12), '#c4323a', 5, 1); dot(hd(4, -12), '#fff0a8', 2, 2); }
  };
  function head() {
    var nk = 1 + Math.max(0, B.limb - 1) * 0.9, k, cap = L.helm || L.hood, M;
    tube(at(0.08, 0.2), hd(-0.6, 3.4), 4.4 * nk, 3.8 * nk, back(SK));
    shoulders();
    if (L.horns && !L.helm) horn(true, 0.9, L.horns);
    if (L.hood) hoodBack(); else if (!L.bald && !L.helm) hairBack(); else if (L.helm && L.hs === 3) tube(hd(-3.6, 1), hd(-6, 10), 4.4, 1.6, HR);
    if (L.veil) for (k = 0; k < 3; k++) strip(hd(-2 - k * 1.4, -5), hd(-4 - k * 2, 13 - k), 4, 5, ramp(L.veil));
    var fx = L.hood ? 0.8 : 0;
    ball(hd(0.2 + fx, -0.5), L.hood ? 4.6 : 5, 5, SK); ball(hd(1.4 + fx * 0.6, 2.4), 3.5 * Math.min(1.12, nk), 3, SK); // skull and jaw
    if (!L.bones) { dot(hd(5, 1), SK.li, 1, 2); ball(hd(-1.6, 0.8), 1.3, 1.6, SK); dot(hd(-1.8, 0.8), SK.sd); }
    if (L.ears) tube(hd(-1.6, 0.6), hd(-8, -3.4), 3, 0.9, SK);
    if (!(L.helm && /great/.test(L.helmType || ''))) eyes();
    if (L.beard || L.race === 'dwarf') beard();
    if (L.mask) { (MASK[L.maskType] || MASK.cloth)(ramp(L.mask)); if (!L.maskType || L.maskType === 'veil') eyes(); }
    if (!cap && !L.bald && L.maskType !== 'lucha') hairFront(); else if (L.bald && !cap && !L.bones) { if (L.mohawk) hairFront(); dot(hd(-1, -4.6), SK.hi, 3, 1); }
    if (L.hood) hoodFront(); if (L.helm) helm();
    if (L.band && !L.helm) { M = ramp(L.band); tube(hd(-5.6, -2.8), hd(5, -3), 2.4, 2.2, M); if (L.bandTail) { k = Math.sin(ph) * 1.2; tube(hd(-5.6, -2.6), hd(-12.4, 0.6 + k), 2.4, 1.2, M); tube(hd(-5.6, -2.4), hd(-10.4, 3.4 + k), 2.2, 1, M); } }
    if (L.hat) {
      M = L.hatType || 'wizard';
      if (L.feather) { var FM = ramp(L.feather); if (M === 'top' || M === 'brim') tube(hd(-3, -6.4), hd(-9, -13), 2.8, 0.9, FM); else chain([hd(-2, -6.6), hd(-8, -11.4), hd(-13, -9.4)], 3, 1, FM); }
      HAT[M](ramp(L.hat), ramp(TR));
      if (L.flower) [[-5, -6, '#ff6fc8'], [-1, -5, WHITE], [3, -6, '#ffd36b']].forEach(function (f) { ball(hd(f[0], f[1]), 1.9, 1.8, ramp(f[2])); dot(hd(f[0], f[1]), '#c2662f'); });
    }
    if (L.crown) { M = ramp(L.crown); for (k = 0; k < 4; k++) tube(hd(-4.6 + k * 3, -5.4), hd(-5.2 + k * 3.4, -10 - (k % 3 ? 1.4 : 0)), 2.4, 1, M); tube(hd(-5, -4.8), hd(4.8, -4.8), 2.8, 2.8, M); dot(hd(-3, -5), '#c4323a'); dot(hd(1, -5), '#3f80e0', 2, 1); }
    if (L.circlet) { line(hd(-5, -3), hd(5, -3), L.circlet); dot(hd(2, -4), L.gem || L.circlet, 2, 2); }
    if (L.horns && !L.helm) horn(false, 0.9, L.horns);
    if (L.goggles) { line(hd(-5, -3), hd(5, -3), '#352322'); [[-0.6, 0], [3.8, 1]].forEach(function (g) { ball(hd(g[0], -3), 2.1, 2, ramp('#c2662f')); dot(hd(g[0] - 1, -4), '#6fe4dc', 2, 2); dot(hd(g[0] - 1, -4), WHITE); }); }
    if (L.glasses) { dot(hd(-1, -1), GOLD, 4, 1); dot(hd(-1, 2), GOLD, 4, 1); dot(hd(-2, 0), GOLD, 1, 2); dot(hd(2, 0), GOLD, 1, 2); dot(hd(4, -1), GOLD, 1, 4); }
    if (L.monocle) { dot(hd(3, -1), GOLD, 3, 1); dot(hd(3, 2), GOLD, 3, 1); dot(hd(5, 0), GOLD, 1, 2); line(hd(5, 3), hd(3, 7), GOLD); }
    if (L.scouter) { dot(hd(-2, -1), '#56657e', 2, 3); dot(hd(3, -1), L.scouter, 3, 3); dot(hd(3, -1), WHITE); line(hd(-1, 0), hd(2, -1), '#56657e'); }
    if (L.phones) { tube(hd(-1.6, -6.6), hd(-1.4, -1), 2, 2.4, ramp('#56657e')); ball(hd(-1.4, 0.8), 3, 3.2, ramp(L.phones)); dot(hd(-2, 0), WHITE, 2, 2); }
    if (L.eyepatch) { dot(hd(-1, -1), INK, 4, 4); line(hd(-5, -3.4), hd(5, -1), INK); }
    if (L.quillear) tube(hd(-2, 0), hd(-8, -8), 1, 3, ramp(WHITE));
  }

  // ---------------- the free hand: a tool of the trade, held up where the body does not hide it ----------------
  var PROP = {
    mace: function (h) { tube(off(h, -1, 4), off(h, 2, -11), 2, 2, ramp(WOOD)); for (var k = 0; k < 6; k++) tube(off(h, 2.6, -13.6), off(h, 2.6 + Math.cos(k * 60 * D) * 4.4, -13.6 + Math.sin(k * 60 * D) * 4.4), 2.6, 1.2, ramp('#d6dee7')); ball(off(h, 2.6, -13.6), 2.8, 2.8, ramp(GOLD)); },
    censer: function (h) { var s = Math.sin(ph) * 3.4, q = off(h, s, 11), k; line(h, off(q, 0, -3), '#d6dee7'); ball(q, 3.4, 2.8, ramp(GOLD)); tube(off(q, 0, -2), off(q, 0, -4.4), 3.4, 1, ramp(GOLD)); dot(off(q, -1, 0), '#ef5a45', 3, 1); for (k = 0; k < 3; k++) dot(off(q, 2 + k * 1.6 - s * 0.4, -5 - k * 3), '#d6dee7', 2, 1); },
    cross: function (h) { tube(off(h, 0, 5), off(h, 1.6, -13), 2.6, 2.6, ramp('#d6dee7')); tube(off(h, -4, -7), off(h, 6, -8), 2.6, 2.6, ramp('#d6dee7')); dot(off(h, 1, -8), GOLD, 2, 2); },
    torch: function (h) { tube(off(h, -1, 4), off(h, 1, -7), 2, 2.8, ramp(WOOD)); tube(off(h, 1, -8), off(h, 1 + Math.sin(ph) * 1.4, -17), 5.6, 1, ramp('#ef5a45')); tube(off(h, 1, -8), off(h, 1, -13), 3.4, 0.8, ramp(GOLD)); },
    ball: function (h) { var q = off(h, 1, -5), c = L.gem || L.orb || '#7ab8ff'; ball(q, 4.2, 4.2, ramp(c)); dot(off(q, -2, -3), WHITE, 2, 1); dot(off(q, 1, 1), sh(c, 0.5), 2, 1); tube(off(h, -3, -1), off(h, 4, -1), 2, 2, ramp(GOLD)); },
    saber: function (h) { chain([off(h, 0, -1), off(h, 3, -8), off(h, 4.4, -15), off(h, 3.6, -22)], 2.4, 0.9, ramp('#d6dee7')); tube(off(h, -3, -1.4), off(h, 3.4, -2.6), 1.8, 1.8, ramp(GOLD)); },
    fan: function (h) { for (var k = 0; k < 6; k++) { var a = (-150 + k * 24) * D; tube(h, off(h, Math.cos(a) * 11, Math.sin(a) * 11), 1.4, 3.6, ramp(k % 2 ? WHITE : L.trim || '#c4323a')); } },
    wrench: function (h) { tube(off(h, 0, 4), off(h, 2, -9), 2.6, 2.4, ramp('#b0bccb')); chain([off(h, 2, -9), off(h, -0.6, -12.6), off(h, 1, -15.6)], 2.8, 2, ramp('#b0bccb')); chain([off(h, 2, -9), off(h, 5.6, -11.8), off(h, 5.4, -15)], 2.8, 2, ramp('#b0bccb')); },
    plan: function (h) { panel([off(h, -3, -12), off(h, 9, -10), off(h, 8, 1), off(h, -4, 0)], '#2654b0'); line(off(h, -1, -9), off(h, 6, -8), '#bff8ff'); line(off(h, 0, -6), off(h, 0, -2), '#bff8ff'); line(off(h, 0, -2), off(h, 5, -2), '#bff8ff'); line(off(h, 5, -2), off(h, 5, -6), '#bff8ff'); tube(off(h, -4, -12), off(h, -4.6, 1), 2.6, 2.6, ramp('#d6dee7')); },
    remote: function (h) { slab(off(h, 1, -4), 3.4, 4.4, ramp('#425068')); dot(off(h, 0, -6), ph < 3.1 ? '#ef5a45' : '#8a1f2e', 2, 2); dot(off(h, 0, -3), GOLD, 1, 1); dot(off(h, 2, -3), '#6fe4dc', 1, 1); tube(off(h, 3, -8), off(h, 5, -15), 1.1, 1.1, ramp('#b0bccb')); dot(off(h, 5, -16), '#ef5a45', 2, 2); },
    lens: function (h) { tube(off(h, -1, 3), off(h, 2, -4), 2.4, 2.4, ramp(WOOD)); disc(off(h, 4.4, -8.6), 5.4, 5.4, GOLD); disc(off(h, 4.4, -8.6), 3.8, 3.8, '#bff8ff'); dot(off(h, 2, -11), WHITE, 2, 2); },
    cards: function (h) { for (var k = 0; k < 4; k++) { var a = (-128 + k * 26) * D, c = off(h, Math.cos(a) * 7.4, Math.sin(a) * 7.4); slab(c, 2.3, 3.6, ramp(WHITE), a + 1.57); dot(c, k % 2 ? '#c4323a' : '#141a26', 1, 2); } },
    quill: function (h) { chain([off(h, -1, 2), off(h, 2, -5), off(h, 6, -13)], 1, 1, ramp(BONE)); chain([off(h, 1.6, -4), off(h, 5.6, -8), off(h, 8, -15)], 3.6, 0.9, ramp(L.feather || WHITE)); },
    ring: function (h) { var k; disc(off(h, 2, -8), 6.6, 6.6, GOLD); disc(off(h, 2, -8), 5, 5, '#1c2433'); for (k = 0; k < 10; k++) dot(off(h, 2 + Math.cos(k * 36 * D + ph) * 3.8, -8 + Math.sin(k * 36 * D + ph) * 1.8), GOLD); tube(off(h, 2, -13), off(h, 2, -3), 1.1, 1.1, ramp(GOLD)); dot(off(h, 1, -9), '#7ab8ff', 2, 2); }, // astrolabe
    compass: function (h) { disc(off(h, 1.6, -5), 5.4, 5, GOLD); disc(off(h, 1.6, -5), 4, 3.8, WHITE); line(off(h, 1.6, -5), off(h, 1.6 + Math.cos(ph) * 3, -5 + Math.sin(ph) * 2.6), '#c4323a'); dot(off(h, 1, -11), GOLD, 2, 2); },
    pick: function (h) { tube(off(h, -1, 5), off(h, 2, -11), 2, 2, ramp(WOOD)); chain([off(h, -5, -8), off(h, 1, -12.4), off(h, 8, -10)], 1.4, 1.4, ramp('#b0bccb')); tube(off(h, -1, -12), off(h, 5, -12), 3.2, 3.2, ramp('#b0bccb')); },
    can: function (h) { slab(off(h, 1, 4), 4.2, 3.8, ramp('#6f7e96')); chain([off(h, 4, 5), off(h, 9, 1), off(h, 11, -1)], 2, 2.8, ramp('#6f7e96')); chain([off(h, -2, 1), h, off(h, 4, 1)], 1.5, 1.5, ramp('#b0bccb')); for (var k = 0; k < 4; k++) dot(off(h, 11 + k, 1 + (k * 5 + ph * 2) % 9), '#7ab8ff', 1, 2); },
    sprout: function (h) { panel([off(h, -3, -4), off(h, 5, -4), off(h, 4, 2), off(h, -2, 2)], '#c2662f'); tube(off(h, 1, -4), off(h, 1, -11), 1.4, 1.2, ramp('#5c9e56')); ball(off(h, -2, -11), 3, 1.8, ramp('#86bf68')); ball(off(h, 4, -13), 3, 1.8, ramp('#5c9e56')); },
    tongs: function (h) { tube(off(h, -2, 3), off(h, 4, -8), 1.6, 1.6, ramp('#56657e')); tube(off(h, 1, 4), off(h, 7, -7), 1.6, 1.6, ramp('#56657e')); slab(off(h, 7, -11), 4, 2.4, ramp('#ff8a3d'), -0.4); dot(off(h, 6, -12), '#fff0a8', 3, 1); },
    helmet: function (h) { ball(off(h, 1, -5), 5, 5, ramp('#b0bccb'), 0.5); tube(off(h, -4, -3), off(h, 6, -3), 1.9, 1.9, ramp('#d6dee7')); dot(off(h, 3, -3), INK, 3, 1); chain([off(h, 0, -10), off(h, -4, -13), off(h, -8, -10)], 2.6, 1.2, ramp('#c4323a')); },
    flask: function (h) { ball(off(h, 1, -4), 4, 4, ramp(L.orb || '#86bf68')); tube(off(h, 1, -7), off(h, 1, -11), 2.4, 2.4, ramp('#d6dee7')); dot(off(h, 0, -13), '#b98a68', 3, 2); dot(off(h, -1, -6), WHITE, 1, 2); dot(off(h, 3, -14 - (ph * 1.3) % 6), L.orb || '#bfe08e', 2, 2); },
    gem: function (h) { var c = L.gem || '#ff6fc8', q = off(h, 1.4, -8); panel([off(q, -5, -2), off(q, -2, -5), off(q, 3, -5), off(q, 6, -2), off(q, 0.5, 5)], c); line(off(q, -4, -2), off(q, 5, -2), sh(c, 0.6)); dot(off(q, -1, -4), WHITE, 2, 1); dot(off(q, 5, -7), WHITE, 1, 3); dot(off(q, 4, -6), WHITE, 3, 1); },
    knife: function (h) { tube(off(h, -1, 3), off(h, 0, -1), 2.4, 2.4, ramp('#624034')); panel([off(h, -1.4, -1), off(h, 1.6, -2), off(h, 5, -10), off(h, 1, -8)], '#d6dee7'); },
    saw: function (h) { tube(off(h, -2, 2), off(h, 1, -2), 3.4, 3, ramp(WOOD)); panel([off(h, 0, -2), off(h, 3, -4), off(h, 10, -14), off(h, 6, -13)], '#d6dee7'); for (var k = 0; k < 4; k++) dot(off(h, 1 + k * 2, -4 - k * 3), INK); },
    pan: function (h) { tube(off(h, -1, 1), off(h, 5, -3), 1.9, 1.9, ramp('#24181a')); ball(off(h, 9, -5), 5, 2.4, ramp('#425068')); ball(off(h, 9, -9 - Math.abs(Math.sin(ph)) * 5), 3.2, 1.6, ramp('#ffb24a')); dot(off(h, 8, -9 - Math.abs(Math.sin(ph)) * 5), WHITE, 3, 1); },
    toy: function (h) { var q = off(h, 1.4, -5); tube(off(q, 0, 0), off(q, 0, 5), 4, 3.6, ramp('#3f80e0')); ball(off(q, 0, -3), 2.8, 2.6, ramp(BONE)); dot(off(q, 0, -4), INK); dot(off(q, 2, -4), INK); tube(off(q, -1, 5), off(q, -2, 9), 1.8, 1.8, ramp('#c4323a')); tube(off(q, 1, 5), off(q, 2, 9), 1.8, 1.8, ramp('#c4323a')); tube(off(q, -2, 1), off(q, -5, 1), 1.4, 1.4, ramp(GOLD)); dot(off(q, -7, 0), GOLD, 2, 3); },
    rule: function (h) { strip(off(h, 0, 5), off(h, 3, -14), 2.6, 2.6, ramp('#ffd36b')); strip(off(h, -4, -13), off(h, 9, -15.4), 2.8, 2.8, ramp('#ffd36b')); for (var k = 0; k < 5; k++) dot(off(h, 0.6 + k * 0.5, 2 - k * 3), WOOD, 1, 1); },
    purse: function (h) { ball(off(h, 1, 5), 4.2, 4.2, ramp('#d8ae88')); tube(h, off(h, 1, 2), 3.4, 2, ramp('#d8ae88')); tube(off(h, -1.6, 1), off(h, 3.4, 1), 1.6, 1.6, ramp('#c4323a')); dot(off(h, 0, 4), GOLD, 3, 3); },
    basket: function (h) { chain([off(h, -4, 4), off(h, -2, -1), off(h, 3, -1), off(h, 6, 4)], 1.5, 1.5, ramp(WOOD)); slab(off(h, 1, 6), 5.6, 3, ramp('#b98a68')); ball(off(h, -2, 3), 2, 2, ramp('#c4323a')); ball(off(h, 1.6, 2), 2.1, 2, ramp('#ffb24a')); ball(off(h, 5, 3), 2, 2, ramp('#86bf68')); },
    gavel: function (h) { var s = Math.max(0, Math.sin(ph)) * 0.5; tube(off(h, -1, 3), off(h, 4 + s * 4, -8), 1.9, 1.9, ramp(WOOD)); slab(off(h, 5 + s * 4, -10), 5, 2.8, ramp('#9a6c52'), 0.5 + s); dot(off(h, 2, -11), GOLD, 1, 3); },
    contract: function (h) { panel([off(h, -2, -12), off(h, 7, -11), off(h, 6, 1), off(h, -3, 0)], '#fff0c8'); for (var k = 0; k < 3; k++) line(off(h, 0, -9 + k * 2.6), off(h, 4, -8.6 + k * 2.6), WOOD); ball(off(h, 4, -1.4), 1.8, 1.8, ramp('#c4323a')); },
    stone: function (h) { slab(off(h, 1, -3), 4.6, 2.2, ramp('#6f7e96'), -0.2); dot(off(h, -2, -6), GOLD, 1, 1); dot(off(h, 3 + (ph * 2) % 4, -8), '#fff0a8', 1, 2); dot(off(h, 6, -6 - (ph * 2) % 3), GOLD); },
    tray: function (h) { ball(off(h, 2, -2), 7, 1.4, ramp('#d6dee7')); slab(off(h, 0, -5), 2, 2.4, ramp(WHITE)); dot(off(h, 2, -6), WHITE, 1, 2); ball(off(h, 5.4, -4.6), 2.4, 1.8, ramp('#ffb24a')); dot(off(h, 0, -9 - ph % 2), '#d6dee7', 1, 2); },
    cane: function (h) { tube(off(h, 0, -1), off(h, 1, 17), 1.8, 1.6, ramp('#24181a')); ball(off(h, 0, -2.6), 2.4, 2.4, ramp(GOLD)); dot(off(h, 0, -4), WHITE); },
    palette: function (h) { ball(off(h, 2, -3), 6, 4.6, ramp('#d8ae88')); ['#c4323a', '#ffd36b', '#3f804c', '#2654b0', '#ff6fc8'].forEach(function (c, k) { dot(off(h, -2 + k * 2, -6 + (k % 2) * 3), c, 2, 2); }); dot(off(h, 3, -1), INK, 2, 1); },
    chisel: function (h) { tube(off(h, -1, 3), off(h, 1, -3), 2.8, 2.6, ramp('#c2662f')); tube(off(h, 1, -3), off(h, 3, -11), 1.9, 2.4, ramp('#d6dee7')); dot(off(h, 5, -13), WHITE); dot(off(h, 7, -10), WHITE); },
    mask: function (h) { ball(off(h, 2, -6), 4.8, 5.2, ramp(WHITE)); dot(off(h, 0, -8), INK, 2, 1); dot(off(h, 4, -8), INK, 2, 1); chain([off(h, 0, -4), off(h, 2, -2.6), off(h, 4.4, -4)], 1, 1, ramp('#c4323a')); tube(h, off(h, 0, 5), 1.4, 1.4, ramp(GOLD)); },
    scissors: function (h) { var o = Math.abs(Math.sin(ph)) * 2.4; tube(h, off(h, 4 - o, -12), 2, 0.9, ramp('#d6dee7')); tube(h, off(h, 5 + o, -11), 2, 0.9, ramp('#b0bccb')); disc(off(h, -2, 3), 2.6, 2.6, '#c4323a'); disc(off(h, 3, 4), 2.6, 2.6, '#c4323a'); },
    baton: function (h) { tube(h, off(h, 7 + Math.sin(ph) * 3, -10 + Math.cos(ph) * 3), 1.4, 0.8, ramp(WHITE)); ball(off(h, -0.6, 1), 1.6, 1.6, ramp(WOOD)); },
    marshal: function (h) { tube(off(h, -3, 3), off(h, 4, -9), 3, 3, ramp('#c4323a')); ball(off(h, 4.6, -10), 2.2, 2.2, ramp(GOLD)); ball(off(h, -3.6, 4), 2, 2, ramp(GOLD)); dot(off(h, 0, -3), GOLD, 1, 1); dot(off(h, 2, -6), GOLD, 1, 1); },
    rose: function (h) { chain([off(h, 0, 4), off(h, 1, -4), off(h, 2, -9)], 1.2, 1.2, ramp('#3f804c')); ball(off(h, 2.4, -11), 3, 2.8, ramp('#c4323a')); dot(off(h, 2, -12), '#ef5a45', 2, 1); ball(off(h, -1, -3), 1.8, 1, ramp('#5c9e56')); },
    stamp: function (h) { slab(off(h, 1, 3), 3.4, 1.6, ramp('#8a1f2e')); tube(off(h, 1, 2), off(h, 1, -3), 2, 3, ramp(WOOD)); ball(off(h, 1, -4), 2.2, 2, ramp(WOOD)); },
    cuffs: function (h) { disc(off(h, -1, 5), 3.8, 3.8, '#b0bccb'); disc(off(h, -1, 5), 2.2, 2.2, '#263042'); disc(off(h, 6, 7), 3.8, 3.8, '#b0bccb'); disc(off(h, 6, 7), 2.2, 2.2, '#263042'); dot(off(h, 2, 5), '#d6dee7', 2, 1); },
    syringe: function (h) { tube(off(h, 0, 2), off(h, 2, -6), 4, 4, ramp('#d6dee7')); tube(off(h, 0.6, 0), off(h, 1.8, -5), 2.2, 2.2, ramp('#6fe4dc')); line(off(h, 2, -8), off(h, 4, -14), WHITE); tube(off(h, -2, 3), off(h, 2, 4), 1.6, 1.6, ramp('#c4323a')); },
    nozzle: function (h) { tube(off(h, -5, 3), off(h, 4, -1), 3.4, 3.4, ramp('#c4323a')); tube(off(h, 4, -1), off(h, 9, -3), 3, 4.2, ramp(GOLD)); for (var k = 0; k < 6; k++) dot(off(h, 11 + k * 2.4, -4 + (k * k) * 0.16 + Math.sin(ph * 2 + k) * 1.2), k % 2 ? '#bff8ff' : '#7ab8ff', 2, 2); },
    letter: function (h) { slab(off(h, 2, -5), 5.4, 3.8, ramp(WHITE), -0.15); line(off(h, -3, -8), off(h, 2, -4), STEEL); line(off(h, 2, -4), off(h, 7, -9), STEEL); dot(off(h, 1, -5), '#c4323a', 2, 2); },
    bucket: function (h) { chain([off(h, -3, 4), off(h, 0.4, -1), off(h, 5, 4)], 1.2, 1.2, ramp('#b0bccb')); panel([off(h, -4, 4), off(h, 6, 4), off(h, 5, 12), off(h, -3, 12)], '#7ab8ff'); ball(off(h, 1, 4), 5, 1.6, ramp(WHITE)); dot(off(h, 4, 0), WHITE, 2, 2); },
    lantern: function (h) { line(h, off(h, 0, 3), '#8d9bb0'); slab(off(h, 0, 7), 3, 3.8, ramp(GOLD)); dot(off(h, -1, 5), WHITE, 2, 3); slab(off(h, 0, 3), 2.6, 1, ramp('#56657e')); },
    flag: function (h) { tube(off(h, 0, 5), off(h, 1, -16), 1.4, 1.4, ramp('#d8ae88')); panel([off(h, 1, -16), off(h, 13, -13 + Math.sin(ph) * 1.6), off(h, 1.4, -8)], TR); dot(off(h, 4, -13), WHITE, 3, 2); },
    tea: function (h) { ball(off(h, 1, 0), 4, 1, ramp(WHITE)); slab(off(h, 1, -3), 3, 2.4, ramp(WHITE)); chain([off(h, 4, -4), off(h, 6.4, -3), off(h, 4, -1.6)], 1.2, 1.2, ramp(WHITE)); dot(off(h, -1, -5), '#c2662f', 5, 1); dot(off(h, 0 + Math.sin(ph) * 1.2, -9), '#d6dee7', 1, 3); dot(off(h, 2 - Math.sin(ph), -11), '#d6dee7', 1, 2); },
    scepter: function (h) { tube(off(h, -1, 6), off(h, 2, -12), 2, 2, ramp(GOLD)); ball(off(h, 2.4, -14), 3, 3, ramp('#c4323a')); tube(off(h, 2.4, -17), off(h, 2.4, -20), 1.4, 1.4, ramp(GOLD)); dot(off(h, 1, -19), GOLD, 4, 1); },
    dice: function (h) { [[0, -6, 0.4], [7, -10, -0.3]].forEach(function (d, k) { var q = off(h, d[0], d[1] - Math.abs(Math.sin(ph + k)) * 4); slab(q, 2.8, 2.8, ramp(WHITE), d[2]); dot(off(q, -1, -1), '#c4323a'); dot(off(q, 1, 1), '#c4323a'); }); },
    spyglass: function (h) { tube(off(h, -3, 0), off(h, 3, -1), 2.6, 2.8, ramp(GOLD)); tube(off(h, 3, -1), off(h, 9, -2), 3.4, 3.6, ramp('#c2662f')); tube(off(h, 9, -2), off(h, 11, -2.3), 4.6, 4.6, ramp(GOLD)); dot(off(h, 12, -3), '#6fe4dc', 1, 2); },
    horn: function (h) { chain([off(h, -4, -2), off(h, 1, 1), off(h, 6, -1), off(h, 9, -7)], 1.6, 6, ramp(BONE)); tube(off(h, 0, 0.6), off(h, 2, 1), 3, 3, ramp(GOLD)); dot(off(h, 8, -10), INK, 3, 1); },
    trap: function (h) { chain([off(h, -5, 4), off(h, 0, 7), off(h, 7, 4)], 2, 2, ramp('#8d9bb0')); for (var k = 0; k < 5; k++) tube(off(h, -4 + k * 2.6, 5.6 - Math.abs(k - 2)), off(h, -4 + k * 2.6, 1.4 - Math.abs(k - 2)), 1.8, 0.7, ramp('#d6dee7')); line(h, off(h, 1, 6), '#56657e'); },
    bell: function (h) { var s = Math.sin(ph * 2) * 1.4; tube(h, off(h, s * 0.4, 2), 1.8, 1.8, ramp(WOOD)); ball(off(h, s, 5), 3.6, 3.4, ramp(GOLD), 0.5); tube(off(h, s - 4, 7), off(h, s + 4, 7), 1.8, 1.8, ramp(GOLD)); dot(off(h, s * 1.8, 9), '#c2662f', 2, 2); },
    sickle: function (h) { tube(off(h, -1, 4), off(h, 1, -5), 2.2, 2.2, ramp(WOOD)); chain([off(h, 1, -6), off(h, 6, -10), off(h, 11, -8), off(h, 13, -2)], 3, 0.8, ramp('#d6dee7')); for (var k = 0; k < 7; k++) dot(off(h, -1 + Math.sin(ph + k * 0.7) * 1.6, 5 + k * 2), k % 2 ? '#b0bccb' : '#56657e', k % 2 ? 1 : 2, 2); },
    bone: function (h) { tube(off(h, -3, 3), off(h, 4, -9), 2.4, 2.4, ramp(BONE)); ball(off(h, 3, -11), 1.9, 1.9, ramp(BONE)); ball(off(h, 6, -9), 1.9, 1.9, ramp(BONE)); ball(off(h, -4.4, 2.6), 1.9, 1.9, ramp(BONE)); ball(off(h, -2.4, 5), 1.9, 1.9, ramp(BONE)); },
    lute: function (h) { var q = at(0.72, B.ch * 0.5); tube(q, off(h, 1.6, -2), 2.4, 1.9, ramp('#624034')); slab(off(h, 2.6, -3), 2, 2.6, ramp('#4a302a'), 0.7); ball(q, 5.4, 6, ramp('#c2662f')); dot(off(q, 0, -1), INK, 3, 3); line(off(q, -2, 3), h, BONE); },
    brand: function (h) { tube(off(h, -1, 5), off(h, 2, -10), 1.8, 1.8, ramp('#56657e')); tube(off(h, -2, -12), off(h, 6, -13), 2.4, 2.4, ramp('#ef5a45')); tube(off(h, 2, -17), off(h, 2.4, -9), 2.4, 2.4, ramp('#ef5a45')); dot(off(h, 1, -14), '#fff0a8', 2, 2); },
    light: function (h) { tube(off(h, 0, -1), off(h, 5, -19), 3, 1, ramp('#fff0a8')); line(off(h, 1, -3), off(h, 4.6, -16), WHITE); tube(off(h, -3, -1), off(h, 3.4, -2), 1.8, 1.8, ramp(GOLD)); },
    ribbon: function (h) { var k, q = [h]; tube(h, off(h, 3, -7), 1.2, 1.2, ramp(GOLD)); q = [off(h, 3, -7)]; for (k = 1; k < 8; k++) q.push(off(h, 3 + k * 2.2, -7 + Math.sin(ph + k * 0.9) * 4 + k * 1.2)); chain(q, 2.2, 1.4, ramp('#ff6fc8')); }
  };

  // ---------------- hands full: shield and weapons ----------------
  function shield() {
    var q = p.shieldUp ? off(j.haB, 5, -2) : off(j.haB, 1.6, 0), t = L.shieldType || 'kite', M = L.shieldCol || STEEL, rim = sh(M, 0.35), em = L.emblem || GOLD, k, a;
    if (t === 'tower') { slab(q, 7, 12.4, ramp(rim)); slab(q, 5.6, 11, ramp(M)); dot(off(q, -1, -8), em, 2, 16); dot(off(q, -4, -3), em, 8, 2); dot(off(q, -5, -10), WHITE); dot(off(q, 4, -10), WHITE); dot(off(q, -5, 9), WHITE); dot(off(q, 4, 9), WHITE); }
    else if (t === 'round') { disc(q, 8, 8, '#b0bccb'); disc(q, 6.2, 6.2, M); ball(q, 2.3, 2.3, ramp(em)); for (k = 0; k < 4; k++) { a = (k * 90 + 45) * D; dot(off(q, Math.cos(a) * 5, Math.sin(a) * 5), em, 1, 1); } }
    else { panel([off(q, -6.4, -8), off(q, 0, -9.6), off(q, 6.4, -8), off(q, 6, 1), off(q, 0, 10.4), off(q, -6, 1)], rim); panel([off(q, -4.8, -6.6), off(q, 0, -8), off(q, 4.8, -6.6), off(q, 4.4, 0.6), off(q, 0, 8), off(q, -4.4, 0.6)], M); dot(off(q, 0, -5), em, 1, 9); dot(off(q, -3, -2), em, 7, 1); }
  }
  // blade, fittings, grip by grade: iron, steel, mithril, gold over crimson, star-steel
  var GR = [null, [STEEL, WOOD, '#624034'], ['#d6dee7', '#c2662f', '#4a302a'], ['#6fe4dc', STEEL, '#263042'], [GOLD, '#c4323a', '#561424'], ['#b067d4', GOLD, '#1e1030']];
  var Q, BL, GD, GP, WD, CORE, AN; // the weapon in hand: Q(a, b) = a along it from the grip, b toward its edge; metal, fittings, grip, haft
  function blade(a0, a1, hw, tip) { panel([Q(a0, -hw), Q(a1, -hw * 0.9), Q(a1 + tip, 0), Q(a1, hw * 0.9), Q(a0, hw)], BL.b); line(Q(a0 + 1, 0), Q(a1 - 1, 0), CORE); line(Q(a0, hw * 0.7), Q(a1, hw * 0.7), BL.hi); }
  function sweep(a0, a1, hw, bend, tip) { // a curved single edge
    var q = [], k, t; for (k = 0; k <= 5; k++) { t = k / 5; q.push(Q(a0 + (a1 - a0) * t, bend * t * t - hw)); } q.push(Q(a1 + tip, bend * 1.3)); for (k = 5; k >= 0; k--) { t = k / 5; q.push(Q(a0 + (a1 - a0) * t, bend * t * t + hw)); }
    panel(q, BL.b); for (k = 1; k < 6; k++) line(Q(a0 + (a1 - a0) * (k - 1) / 5, bend * (k - 1) * (k - 1) / 25 + hw * 0.6), Q(a0 + (a1 - a0) * k / 5, bend * k * k / 25 + hw * 0.6), BL.hi);
  }
  function grip(a, b, w) { tube(Q(a), Q(b), w || 2.4, w || 2.4, GP); ball(Q(a - 0.8), 1.6, 1.6, GD); }
  function crescent(a, r, side) { panel([Q(a - r * 0.35, side * 0.6), Q(a - r * 0.85, side * r * 0.86), Q(a - r * 0.3, side * r * 1.12), Q(a + r * 0.5, side * r * 1.1), Q(a + r * 0.95, side * r * 0.72), Q(a + r * 0.3, side * 0.6)], BL.b); line(Q(a - r * 0.6, side * r), Q(a + r * 0.8, side * r * 0.9), BL.hi); }
  function haft(a, b) { tube(Q(a), Q(b), 2.3, 2.2, WD); }
  var STYLE = { // a job's own make of a weapon type; another type in hand falls back to the plain shapes below
    sword: {
      broad: function () { blade(2.8, 13, 2.6, 3); grip(-3, 1); tube(Q(1.8, -3.4), Q(1.8, 3.4), 2.2, 2.2, GD); },
      katana: function () { sweep(2.4, 20, 1.3, -3, 2.4); tube(Q(1.4, -1.9), Q(1.4, 1.9), 2.2, 2.2, GD); tube(Q(-6), Q(0.6), 2.2, 2.2, GP); for (var k = 0; k < 3; k++) dot(Q(-5 + k * 2.2), WHITE); },
      rapier: function () { tube(Q(3), Q(23), 1.5, 0.8, BL); line(Q(4), Q(21), BL.hi); ball(Q(2.4), 2.9, 2.7, GD); chain([Q(2, 2), Q(-1.4, 3.8), Q(-4, 1)], 1.3, 1.3, GD); grip(-3.6, 1, 2); },
      great: function () { blade(5, 24, 3.2, 4.4); tube(Q(3.4, -6), Q(4.4, 0), 2, 2.8, GD); tube(Q(4.4, 0), Q(3.4, 6), 2.8, 2, GD); grip(-6.6, 3); dot(Q(4), '#c4323a', 2, 2); },
      saber: function () { sweep(2.6, 17.5, 1.6, -4.4, 3); chain([Q(2.2, 2.4), Q(-1.4, 4), Q(-4.2, 1.2)], 1.7, 1.5, GD); tube(Q(1.8, -2), Q(1.8, 2.6), 2, 2, GD); grip(-3.8, 1, 2.2); },
      holy: function () { blade(4, 19, 2, 3.4); line(Q(4), Q(20), '#fff0a8'); chain([Q(2.4, 0.6), Q(3.8, 3.8), Q(8, 6.4)], 2.8, 0.9, ramp(WHITE)); chain([Q(2.4, -0.6), Q(3.8, -3.8), Q(8, -6.4)], 2.8, 0.9, ramp(WHITE)); ball(Q(2.4), 1.8, 1.8, ramp(GOLD)); grip(-3.6, 1); },
      flame: function () { var q = [], k; for (k = 0; k < 7; k++) q.push(Q(3 + k * 2.7, -1.6 - (k % 2) * 1.3)); q.push(Q(23, 0)); for (k = 6; k >= 0; k--) q.push(Q(3 + k * 2.7, 1.6 + (k % 2) * 1.3)); panel(q, BL.b); line(Q(4), Q(20), '#ef5a45'); tube(Q(2, -4), Q(2, 4), 2.4, 2.4, GD); grip(-4, 1); },
      crystal: function () { panel([Q(3, -1.4), Q(9, -2), Q(11, 0), Q(9, 2), Q(3, 1.4)], '#6fe4dc'); panel([Q(12, -1.9), Q(17, -1.7), Q(18.6, 0), Q(17, 1.7), Q(12, 1.9), Q(13.4, 0)], '#7ab8ff'); panel([Q(20, -1.2), Q(24, 0), Q(20, 1.2)], '#bff8ff'); line(Q(4), Q(16), WHITE); tube(Q(1.8, -3.6), Q(2.8, 3.6), 2, 2, GD); grip(-3.6, 1); },
      void: function () { panel([Q(3, -2), Q(10, -1.8), Q(8.6, 2), Q(3, 2)], '#263042'); panel([Q(12, -2.4), Q(17, -2.2), Q(15.6, 1.6), Q(10.6, 1.8)], '#263042'); panel([Q(19, -2.4), Q(25, -0.4), Q(17.6, 1.4)], '#36195a'); line(Q(10, -2), Q(9, 2), '#ff6fc8'); line(Q(18, -2), Q(17, 2), '#ff6fc8'); tube(Q(1.8, -3.4), Q(1.8, 3.4), 2.2, 2.2, GD); grip(-3.6, 1); }
    },
    axe: {
      double: function () { haft(-5, 18); crescent(13.4, 6.4, 1); crescent(13.4, 6.4, -1); slab(Q(13.4), 2, 2.4, GD); tube(Q(18), Q(21), 2, 0.8, BL); },
      great: function () { haft(-7, 19); crescent(13, 9, 1); slab(Q(13), 2, 3, GD); tube(Q(13, -1), Q(13, -5), 3, 1, BL); },
      cleaver: function () { haft(-5, 6); panel([Q(5, -2), Q(19, -3), Q(20, 6.4), Q(6, 5.6)], BL.b); line(Q(6, 5), Q(19.4, 5.8), BL.hi); dot(Q(17, 0), INK, 2, 2); },
      hatchet: function () { haft(-4, 11.6); crescent(9.6, 5, 1); },
      maul: function () { haft(-6, 13); slab(Q(15), 7, 4.4, BL, AN); slab(Q(15), 2, 5, GD, AN); for (var k = -1; k < 2; k += 2) tube(Q(15, k * 6), Q(15, k * 10), 3.4, 1, BL); },
      spiked: function () { haft(-5, 17); crescent(13, 6, 1); for (var k = 0; k < 3; k++) tube(Q(10 + k * 3, -1), Q(9.4 + k * 3.6, -5.6), 2.4, 0.8, BL); tube(Q(17), Q(22), 2.4, 0.8, BL); }
    },
    spear: {
      pike: function () { haft(-13, 27); panel([Q(26, -1), Q(28, -1.7), Q(33, 0), Q(28, 1.7), Q(26, 1)], BL.b); tube(Q(22), Q(26), 2.6, 2.6, GD); },
      lance: function () { tube(Q(-9), Q(3), 3, 3, GP); tube(Q(4), Q(29), 6, 1.2, BL); for (var k = 0; k < 4; k++) line(Q(7 + k * 5, -2.4 + k * 0.4), Q(9 + k * 5, 2.2 - k * 0.4), GD.b); ball(Q(3.4), 3.6, 4.6, GD); },
      trident: function () { haft(-10, 20); tube(Q(20, -4), Q(20, 4), 2, 2, GD); [-4, 0, 4].forEach(function (b) { tube(Q(20, b), Q(b ? 27 : 30, b), 2.2, 0.9, BL); }); },
      glaive: function () { haft(-10, 17); sweep(17.5, 28, 2, 4.6, 2.4); tube(Q(15.6), Q(17.6), 3, 3, GD); },
      partisan: function () { haft(-10, 20); panel([Q(20, -1), Q(23, -4.6), Q(25, -2), Q(32, 0), Q(25, 2), Q(23, 4.6), Q(20, 1)], BL.b); line(Q(22), Q(30), BL.hi); tube(Q(18, 0), Q(20, 0), 3.2, 3.2, GD); },
      dragon: function () { haft(-10, 20); panel([Q(19, -1), Q(21, -5), Q(24, -2), Q(26, -4), Q(33, 0), Q(26, 4), Q(24, 2), Q(21, 5), Q(19, 1)], BL.b); chain([Q(18, 0), off(Q(17, 1), 0, 4), off(Q(16, 1), 0, 8)], 2.6, 1, ramp('#c4323a')); },
      twin: function () { haft(-14, 20); [1, -1].forEach(function (d) { var a = d > 0 ? 20 : -14; panel([Q(a, -1), Q(a + d * 3, -2.8), Q(a + d * 9, 0), Q(a + d * 3, 2.8), Q(a, 1)], BL.b); }); tube(Q(-3), Q(3), 3, 3, GP); },
      bolt: function () { chain([Q(-10), Q(2), Q(8, 1.4), Q(12, -1.2), Q(18, 0.6)], 2.2, 2.2, ramp('#ffd36b')); panel([Q(17, -2), Q(24, -3.4), Q(22.6, -0.6), Q(32, 0.6), Q(22, 3.2), Q(23.4, 1), Q(17, 2)], '#fff0a8'); }
    },
    bow: {
      long: function () { limbs(17, 4.6, ramp('#9a6c52')); },
      short: function () { limbs(9.4, 5.6, ramp('#c2662f')); },
      horn: function () { limbs(12.4, 7, ramp(BONE)); },
      storm: function () { var M = ramp('#7ab8ff'), a = Q(1, -14), b = Q(1, 14); chain([a, Q(6, -8), Q(4, -6), Q(8, 0), Q(4, 6), Q(6, 8), b], 1.8, 1.8, M); bowstring(a, b); },
      cross: function () { stock(12); chain([Q(6, -9), Q(10, -5), Q(11.4, 0), Q(10, 5), Q(6, 9)], 2, 2, BL); line(Q(6, -9), Q(1, 0), WHITE); line(Q(1, 0), Q(6, 9), WHITE); tube(Q(2, -1), Q(15, -1), 1.2, 1.2, ramp('#d8ae88')); },
      scope: function () { stock(18); chain([Q(12, -7), Q(15.4, -4), Q(16.4, 0), Q(15.4, 4), Q(12, 7)], 1.8, 1.8, BL); line(Q(12, -7), Q(4, 0), WHITE); line(Q(4, 0), Q(12, 7), WHITE); tube(Q(1, -4), Q(9, -4), 3, 3, ramp('#56657e')); dot(Q(9.4, -4), '#ef5a45', 1, 2); },
      gun: function () { tube(Q(-3, 2.4), Q(2, 0), 3.4, 3, WD); tube(Q(1, -0.6), Q(16, -0.6), 2.8, 2.4, BL); tube(Q(15, -0.6), Q(17, -0.6), 3.4, 3.4, GD); tube(Q(2, -2.6), Q(4, -1), 1.8, 1.4, GD); dot(Q(17, -1), INK, 1, 1); },
      launcher: function () { tube(Q(-5, 0), Q(13, 0), 4.6, 4.6, ramp('#56657e')); tube(Q(11, 0), Q(14, 0), 5.8, 5.8, GD); tube(Q(13, 0), Q(20, 0), 1.6, 1.6, WD); panel([Q(19, -3), Q(26, 0), Q(19, 3), Q(21, 0)], BL.b); tube(Q(0, 1), Q(0, 5), 2.4, 2, GP); },
      flask: function () { tube(Q(-4, 0), Q(10, 0), 4, 4, ramp('#8d9bb0')); ball(Q(3, -4), 3, 3, ramp('#86bf68')); dot(Q(2, -5), WHITE); tube(Q(9, 0), Q(12, 0), 5, 5, GD); tube(Q(0, 1), Q(0, 5), 2.4, 2, GP); }
    },
    dagger: {
      kris: function () { chain([Q(2), Q(5, 1.2), Q(8, -1), Q(11, 0.8), Q(14, 0)], 3, 0.9, BL); tube(Q(1.2, -2.4), Q(1.2, 2.4), 1.8, 1.8, GD); grip(-2.6, 0.6, 2.2); },
      kunai: function () { panel([Q(2, 0), Q(5, -2.2), Q(12, 0), Q(5, 2.2)], BL.b); tube(Q(-2.6), Q(2), 1.6, 1.6, GP); chain([Q(-3, 0), Q(-4.6, 1.4), Q(-5.6, 0), Q(-4.6, -1.4), Q(-3, 0)], 1.1, 1.1, BL); },
      claw: function () { for (var k = -1; k < 2; k++) chain([Q(0, k * 2), Q(6, k * 3.6), Q(13, k * 3.4 + 2)], 1.8, 0.7, BL); tube(Q(0, -2.8), Q(0, 2.8), 2.4, 2.4, GD); },
      cutlass: function () { sweep(2, 13, 2, -3.4, 2.4); chain([Q(1.8, 2.8), Q(-1.6, 3.8), Q(-3.6, 0.8)], 1.8, 1.6, GD); grip(-3, 0.6, 2.2); },
      cane: function () { tube(Q(-3), Q(17), 1.8, 1.6, ramp('#263042')); ball(Q(-4), 2.2, 2.2, ramp('#d6dee7')); tube(Q(15), Q(18), 1.8, 1.4, ramp(GOLD)); },
      sickle: function () { chain([Q(1), Q(5.4, -0.6), Q(9.4, 2.2), Q(9.8, 7.4)], 3.2, 0.9, BL); tube(Q(-2.8), Q(1.4), 2.4, 2.2, WD); },
      fang: function () { chain([Q(1), Q(5, -1), Q(10, -0.6), Q(14, 2)], 3.8, 0.8, ramp(BONE)); grip(-2.6, 0.6, 2.2); }
    },
    staff: {
      mace: function () { haft(-6, 13); tube(Q(12), Q(20), 3.4, 3.4, GD); for (var k = -1; k < 2; k++) panel([Q(12.6, k * 1.4), Q(14.4, k * 5.4), Q(18.4, k * 5.4), Q(20, k * 1.4)], k ? BL.b : BL.hi); tube(Q(20), Q(22.4), 2.4, 0.9, BL); tube(Q(10.6), Q(12), 3, 3, GD); },
      wand: function (o) { tube(Q(-4), Q(12), 1.9, 1.6, WD); var c = Q(15); for (var k = 0; k < 5; k++) tube(c, off(c, Math.cos((k * 72 - 90) * D) * 4, Math.sin((k * 72 - 90) * D) * 4), 2.6, 0.8, ramp(o)); dot(c, WHITE); },
      skull: function (o) { haft(-11, 17); ball(Q(20), 3.4, 3.2, ramp(BONE)); dot(off(Q(20), -1, -1), o, 1, 2); dot(off(Q(20), 2, -1), o, 1, 2); tube(Q(18, 2), Q(23, 6), 2.2, 0.9, ramp(BONE)); tube(Q(18, -2), Q(23, -6), 2.2, 0.9, ramp(BONE)); },
      crook: function (o) { haft(-11, 16); chain([Q(16, 0), Q(21, 0.6), Q(24.6, 4), Q(22, 8), Q(18.6, 6.4)], 2.6, 2, WD); dot(Q(18, 5), o, 2, 2); },
      crescent: function (o) { haft(-11, 17); chain([Q(25, -6), Q(19.4, -5.4), Q(17, 0), Q(19.4, 5.4), Q(25, 6)], 1.4, 1.4, GD); chain([Q(19.4, -5), Q(17.4, 0), Q(19.4, 5)], 2.6, 2.6, GD); ball(Q(22.6), 2.6, 2.6, ramp(o)); dot(off(Q(22.6), 0, -2), WHITE); },
      crystal: function (o) { haft(-11, 16); panel([Q(16, -1.6), Q(21, -4), Q(24, -2.4), Q(18, 0)], sh(o, -0.2)); panel([Q(16, 1.6), Q(20, 4.4), Q(23, 3), Q(18, 0)], sh(o, -0.2)); panel([Q(16, -2), Q(22, -2.2), Q(28, 0), Q(22, 2.2), Q(16, 2)], o); line(Q(17, -1), Q(25, -0.6), WHITE); tube(Q(14.6), Q(16.6), 3.4, 3.4, GD); },
      torch: function () { haft(-10, 16); tube(Q(15), Q(18.6), 4, 5, GD); var c = Q(20); tube(c, off(c, Math.sin(ph) * 1.4, -8), 6, 1, ramp('#ef5a45')); tube(c, off(c, Math.sin(ph + 1), -5), 3.6, 0.8, ramp(GOLD)); },
      hour: function (o) { haft(-11, 15); slab(Q(16), 1.4, 3.6, GD, -Math.PI / 2 + 1.57); panel([Q(17, -3), Q(17, 3), Q(21, 0.6), Q(21, -0.6)], '#bff8ff'); panel([Q(21, -0.6), Q(21, 0.6), Q(25, 3), Q(25, -3)], '#bff8ff'); dot(Q(18), o, 2, 2); dot(Q(23), o, 1, 2); tube(Q(16, -3.6), Q(16, 3.6), 2, 2, GD); tube(Q(26, -3.6), Q(26, 3.6), 2, 2, GD); },
      tree: function () { chain([Q(-11), Q(4, 0.8), Q(14, -0.6), Q(20, 1)], 2.6, 2.2, WD); tube(Q(14, -0.6), Q(20, -5), 2, 0.9, WD); tube(Q(18, 0.6), Q(24, 5), 2, 0.9, WD); [[20, -5], [24, 5], [22, 0.6], [25, -1.6], [18, -4]].forEach(function (a, k) { ball(Q(a[0], a[1]), 2.3, 2, ramp(k % 2 ? '#86bf68' : '#5c9e56')); }); },
      reaper: function (o) { haft(-11, 21); chain([Q(21, -1), Q(22.4, 5), Q(19, 11), Q(13, 14)], 4.4, 0.9, BL); ball(Q(21), 2, 2, ramp(o)); },
      whip: function () { grip(-4, 4, 2.8); var s1 = Math.sin(ph) * 1.4; chain([Q(4), Q(9, 3), off(Q(12, 4), 2, 6 + s1), off(Q(9, 2), 2, 13), off(Q(3, 0), 5, 17 + s1)], 1.9, 0.9, ramp('#4a302a')); },
      strings: function () { tube(Q(-2, -5), Q(-2, 5), 2, 2, WD); tube(Q(-5, 0), Q(6, 0), 2, 2, WD); for (var k = -1; k < 2; k++) line(Q(-2, k * 4), off(Q(-2, k * 4), k, 14 + Math.sin(ph + k) * 1.4), '#d6dee7'); },
      fork: function (o) { tube(Q(-9), Q(10), 2.4, 2.4, ramp(STEEL)); chain([Q(23, -4), Q(13, -4), Q(10, 0)], 2.4, 2.6, ramp(STEEL)); chain([Q(23, 4), Q(13, 4), Q(10, 0)], 2.4, 2.6, ramp(STEEL)); dot(Q(23, -4), o, 2, 2); dot(Q(23, 4), o, 2, 2); },
      dream: function () { tube(Q(-9), Q(13), 1.9, 1.9, ramp('#d6dee7')); chain([Q(23, -4.4), Q(16.6, -4), Q(14, 0.6), Q(17, 5), Q(22, 5)], 2.6, 1.6, ramp('#fff0a8')); line(Q(19, 1), off(Q(19, 1), 0, 4), '#d6dee7'); ball(off(Q(19, 1), 0, 6), 1.7, 1.7, ramp('#7ab8ff')); },
      glitch: function () { [[-9, 0], [-2, 1.4], [4, -1], [10, 1], [16, -0.6]].forEach(function (a, k) { strip(Q(a[0], a[1]), Q(a[0] + 5, a[1]), 2.6, 2.6, ramp(['#263042', '#6fe4dc', '#263042', '#ff6fc8', '#263042'][k])); }); slab(Q(23), 3, 3, ramp('#6fe4dc')); slab(off(Q(23), 2, 1), 2, 2, ramp('#ff6fc8')); },
      cane: function () { var r = p.rest ? -1 : 1, a = r < 0 ? 1 : 12; tube(Q(a), Q(r < 0 ? 19 : -10), 2, 1.8, ramp('#263042')); ball(Q(r < 0 ? -1.4 : 14), 2.7, 2.7, ramp(GOLD)); dot(off(Q(r < 0 ? -1.4 : 14), 0, -1), WHITE); }, // leaned on at rest, swung by the shaft
      sun: function () { haft(-11, 15); var c = Q(20), k; for (k = 0; k < 8; k++) tube(c, off(c, Math.cos(k * 45 * D) * 7, Math.sin(k * 45 * D) * 7), 2.6, 0.8, ramp(GOLD)); ball(c, 3.6, 3.6, ramp('#fff0a8')); }
    },
    book: {
      grand: function () { var h = Q(0), M = ramp(L.book || '#561424'); slab(off(h, 3.4, -3.2), 5.4, 6.8, ramp(BONE)); slab(off(h, 2.4, -3.6), 5.4, 6.8, M); dot(off(h, -3, -10), GOLD, 2, 2); dot(off(h, 5, -10), GOLD, 2, 2); dot(off(h, -3, 1), GOLD, 2, 2); dot(off(h, 5, 1), GOLD, 2, 2); ball(off(h, 2.4, -4), 1.9, 2.2, ramp(L.gem || L.orb || GOLD)); },
      scroll: function () { var h = Q(0); tube(off(h, -1, -7), off(h, 7, -7), 2.8, 2.8, ramp('#d8ae88')); panel([off(h, 0, -6), off(h, 6, -6), off(h, 6.6, 6), off(h, 0.4, 7)], '#fff0c8'); for (var k = 0; k < 4; k++) line(off(h, 1, -4 + k * 2.6), off(h, 4 + k % 2, -4 + k * 2.6), WOOD); dot(off(h, 5, 4), '#c4323a', 2, 2); },
      map: function () { var h = Q(0); panel([off(h, -5, -8), off(h, 0, -6.4), off(h, 5, -8), off(h, 10, -6.4), off(h, 10, 3), off(h, 5, 1.4), off(h, 0, 3), off(h, -5, 1.4)], '#f2cfa8'); line(off(h, -3, -4), off(h, 2, -1), '#c4323a'); line(off(h, 2, -1), off(h, 7, -4), '#c4323a'); dot(off(h, 7, -5), '#c4323a', 2, 2); ball(off(h, 1, -5), 1.6, 1, ramp('#5c9e56')); },
      tablet: function () { var h = Q(0), c = L.gem || L.orb || '#6fe4dc'; slab(off(h, 2.4, -3), 5, 7, ramp('#6f7e96')); line(off(h, 0, -7), off(h, 5, -7), c); line(off(h, 2, -7), off(h, 2, -1), c); line(off(h, 0, -4), off(h, 5, -2), c); dot(off(h, 1, 1), c, 3, 1); },
      ledger: function () { var h = Q(0); slab(off(h, 3, -2), 4.6, 5.6, ramp('#fff0c8')); slab(off(h, 2, -2.4), 4.4, 5.6, ramp('#2c6440')); dot(off(h, 0, -5), '#fff0c8', 4, 3); dot(off(h, 6, -7), '#c4323a', 1, 5); }
    }
  };
  function bowstring(a, b) { var pull = p.bow ? j.haB : null; line(a, pull || b, WHITE); if (pull) { line(pull, b, WHITE); var A = axis(pull, Q(6)); tube(pull, A(26), 1, 1, ramp('#d8ae88')); tube(A(25), A(29), 3, 0.8, ramp('#d6dee7')); } }
  function limbs(r, d, M) { var q = [], k; for (k = -4; k <= 4; k++) q.push(Q(2 + d * (1 - k * k / 16) + (Math.abs(k) === 4 ? 1.6 : 0), k * r / 4)); chain(q.slice(0, 5), 1.7, 2.9, M); chain(q.slice(4), 2.9, 1.7, M); tube(mid(q[4], q[3], 0.4), mid(q[4], q[5], 0.4), 3.2, 3.2, GP); ball(q[0], 1.5, 1.5, GD); ball(q[8], 1.5, 1.5, GD); bowstring(q[0], q[8]); }
  function stock(l) { tube(Q(-6, 1.6), Q(-1, 0.4), 4, 3, WD); tube(Q(-1, 0.2), Q(l, 0), 3, 2.6, WD); tube(Q(0, 1), Q(-1, 4.4), 2, 1.6, GP); }
  // a life job's tool of the trade: whatever ordinary weapon it carries is made up as this, in the weapon grade's metal
  var TOOL = {
    hayfork: function () { haft(-11, 15); tube(Q(15, -3.8), Q(15, 3.8), 2.2, 2.2, BL); tube(Q(15), Q(26), 1.8, 0.8, BL); tube(Q(15, -3.8), Q(24.6, -3.6), 1.8, 0.8, BL); tube(Q(15, 3.8), Q(24.6, 3.6), 1.8, 0.8, BL); },
    spade: function () { haft(-9, 13); tube(Q(-10, -2.4), Q(-10, 2.4), 2, 2, GP); panel([Q(13, -3.4), Q(21, -3.6), Q(25, 0), Q(21, 3.6), Q(13, 3.4)], BL.b); line(Q(14, 2.4), Q(21, 2.6), BL.hi); line(Q(13), Q(19), BL.sd); },
    saw: function () { panel([Q(3, -1.4), Q(22, 0.4), Q(22, 2.6), Q(3, 5)], BL.b); line(Q(4, -0.6), Q(21, 0.8), BL.hi); for (var k = 0; k < 7; k++) dot(Q(5 + k * 2.5, 5.2 - k * 0.32), INK); chain([Q(3, -1.4), Q(-3, -0.6), Q(-3.4, 3), Q(3, 4.6)], 2.4, 2.4, WD); },
    divider: function () { tube(Q(0), Q(22, -5.6), 2.8, 0.8, BL); tube(Q(0), Q(22, 5.6), 2.8, 0.8, BL); chain([Q(11, -3), Q(12.6, 0), Q(11, 3)], 1.5, 1.5, GD); ball(Q(-1), 2.6, 2.6, GD); tube(Q(-3), Q(-6), 2, 1.4, GP); },
    gavel: function () { haft(-5, 12); slab(Q(15), 6.8, 4, ramp('#9a6c52'), AN); slab(Q(15, -4.6), 1.1, 4.4, GD, AN); slab(Q(15, 4.6), 1.1, 4.4, GD, AN); },
    pen: function () { tube(Q(-8), Q(8), 3.2, 4, ramp('#263042')); tube(Q(8), Q(10.4), 4.4, 4.2, GD); panel([Q(10, -2.6), Q(16, -1.8), Q(22, 0), Q(16, 1.8), Q(10, 2.6)], BL.b); line(Q(13), Q(20), INK); tube(Q(-8, 1.6), Q(-1, 2), 1.4, 1.2, GD); },
    glass: function () { haft(-6, 6); disc(Q(13.4), 7.6, 7.6, GD.b); disc(Q(13.4), 5.6, 5.6, '#bff8ff'); disc(off(Q(13.4), 1, 1), 3.6, 3.6, '#7ab8ff'); dot(off(Q(13.4), -3, -3), WHITE, 3, 2); },
    key: function () { tube(Q(0), Q(19), 2.8, 2.6, BL); tube(Q(14, 0), Q(14, 5.4), 2.4, 2.4, BL); tube(Q(18, 0), Q(18, 5.4), 2.4, 2.4, BL); disc(Q(-4), 4.6, 4.6, BL.b); disc(Q(-4), 2.4, 2.4, INK); ball(Q(1.4), 2, 2, GD); },
    umbrella: function () { tube(Q(2), Q(23), 1.6, 1, BL); panel([Q(3, -1.4), Q(6, -3.6), Q(19, -1), Q(19, 1), Q(6, 3.6), Q(3, 1.4)], '#263042'); line(Q(5, 1), Q(18, 0.4), STEEL); line(Q(7, -2), Q(18, -0.6), '#141a26'); tube(Q(12, -2), Q(12, 2), 1.6, 1.6, ramp('#c4323a')); chain([Q(2), Q(-5), Q(-8, 2), Q(-6.4, 4.4)], 2, 1.8, GP); },
    shears: function () { panel([Q(4, 1.4), Q(20, -5), Q(22, -3.4), Q(7, -1.6)], BL.sd); panel([Q(4, -1.4), Q(20, 5), Q(22, 3.4), Q(7, 1.6)], BL.b); line(Q(8, 1.2), Q(20, 4.4), BL.hi); ball(Q(6), 1.5, 1.5, GD); [-3.6, 3.6].forEach(function (b) { disc(Q(-1.4, b), 3.6, 3.6, '#c4323a'); disc(Q(-1.4, b), 1.8, 1.8, INK); }); },
    syringe: function () { tube(Q(-1), Q(12), 6, 6, ramp('#d6dee7')); tube(Q(3), Q(11), 3.4, 3.4, ramp('#6fe4dc')); for (var k = 0; k < 3; k++) dot(Q(4 + k * 3, 2.4), INK); tube(Q(-7), Q(-1), 1.8, 1.8, GP); tube(Q(-7.4, -3), Q(-7.4, 3), 2, 2, GD); tube(Q(12), Q(14.4), 3.6, 2, GD); tube(Q(14), Q(22), 1.2, 0.8, BL); },
    nightstick: function () { tube(Q(-6), Q(14), 2.8, 3.4, ramp('#24181a')); tube(Q(1), Q(1, 5.6), 2.4, 2.2, ramp('#24181a')); tube(Q(10), Q(11.6), 4, 4, GD); line(Q(3, -1), Q(9, -1), '#7d5442'); },
    fireaxe: function () { tube(Q(-6), Q(18), 2.4, 2.4, ramp('#c4323a')); crescent(13.4, 6, 1); tube(Q(13.4, -1), Q(12, -7.6), 3.4, 0.8, BL); slab(Q(13.4), 2, 2.6, GD, AN); tube(Q(-6), Q(-2), 2.8, 2.8, GP); },
    broom: function () { tube(Q(-13), Q(12), 1.9, 1.9, WD); for (var k = -2; k < 3; k++) tube(Q(12, k), Q(21.6, k * 2.5), 2.8, 2.2, ramp('#d8ae88')); tube(Q(13, -3), Q(13, 3), 2, 2, GD); },
    needle: function () { tube(Q(-3), Q(24), 2, 0.7, BL); dot(Q(-1), INK, 1, 2); chain([Q(-3), off(Q(-3), -3, 4), off(Q(-3), -1 + Math.sin(ph), 9), off(Q(-3), -5, 13)], 1.3, 1, ramp('#c4323a')); },
    club: function () { tube(Q(-3), Q(5), 1.9, 2, GP); tube(Q(5), Q(13), 2.6, 6, ramp('#c4323a')); tube(Q(13), Q(18), 6, 3.6, ramp('#c4323a')); tube(Q(10), Q(11.4), 5.4, 5.8, ramp(WHITE)); tube(Q(14.6), Q(16), 6, 5.4, ramp(GOLD)); ball(Q(-3.6), 1.5, 1.5, GD); },
    scale: function () { haft(-10, 16); tube(Q(16, -8), Q(16, 8), 1.8, 1.8, GD); ball(Q(17), 1.9, 1.9, GD); [-8, 8].forEach(function (b, k) { var e = Q(16, b), d = Math.sin(ph) * (k ? 1 : -1); line(e, off(e, 0, 5 + d), BL.b); ball(off(e, 0, 6.6 + d), 3.2, 1.5, BL); }); },
    pick: function () { haft(-8, 16); chain([Q(10, -9), Q(14.4, -5), Q(16, 0)], 0.9, 3.6, BL); chain([Q(16, 0), Q(14.4, 5), Q(10, 9)], 3.6, 0.9, BL); slab(Q(16), 2, 2.2, GD, AN); },
    hammer: function () { haft(-6, 12); slab(Q(15), 6.6, 4.2, BL, AN); slab(Q(15, 5.4), 1.4, 4.8, GD, AN); tube(Q(15, -5), Q(15, -9), 4.4, 1.4, BL); },
    toyham: function () { tube(Q(-5), Q(11), 2.4, 2.4, ramp('#ffd36b')); slab(Q(14.4), 6.4, 4.4, ramp('#c4323a'), AN); slab(Q(14.4, -6.4), 1.4, 5, BL, AN); slab(Q(14.4, 6.4), 1.4, 5, BL, AN); dot(Q(14.4), WHITE, 2, 2); },
    mallet: function () { haft(-5, 10); tube(Q(10), Q(19), 7.4, 7.4, ramp('#b98a68')); strip(Q(11), Q(12.2), 8, 8, GD); strip(Q(17), Q(18.2), 8, 8, GD); },
    brush: function () { tube(Q(-9), Q(13), 2, 2.4, WD); tube(Q(13), Q(16), 4, 4.4, GD); tube(Q(16), Q(19), 5, 5.2, ramp(BONE)); tube(Q(19), Q(25, 1.4), 5, 0.9, ramp('#3f80e0')); dot(Q(24, 3), '#3f80e0', 1, 2); },
    scope: function () { tube(Q(-10), Q(1), 3.2, 3.4, ramp('#c2662f')); tube(Q(1), Q(11), 4.2, 4.4, BL); tube(Q(11), Q(20), 5.2, 5.6, ramp('#c2662f')); tube(Q(19.6), Q(21.6), 6.6, 6.6, GD); tube(Q(0), Q(2), 4.8, 4.8, GD); dot(Q(22), '#bff8ff', 2, 2); },
    pole: function () { haft(-11, 24); ball(Q(25), 1.8, 1.8, GD); var w = Math.sin(ph) * 1.6, f = Q(1)[1] < Q(0)[1] - 0.6 ? 1 : -1; panel([Q(23), off(Q(21), 14 * f, w), off(Q(16), 11 * f, w * 0.6), off(Q(13), 14 * f, w), Q(11)], TR); dot(off(Q(17.4), 6 * f - 1, -1), WHITE, 3, 3); }, // flies ahead of the face when upright, trails when swung
    fans: function () { for (var k = 0; k < 7; k++) { var a = (-54 + k * 18) * D; tube(Q(0), Q(Math.cos(a) * 14, Math.sin(a) * 14), 1.4, 3.8, k % 2 ? BL : ramp('#c4323a')); } ball(Q(0), 1.7, 1.7, GD); },
    stick: function () { tube(Q(-4), Q(23), 1.8, 1.1, WD); line(Q(-1, 2.6), Q(22, 1.4), WHITE); tube(Q(-2, 0), Q(-2, 3), 2.4, 2, GD); },
    rosewand: function () { tube(Q(-6), Q(13), 2, 2, GD); tube(Q(7), Q(9, 4.4), 1.8, 0.9, ramp('#5c9e56')); tube(Q(9), Q(11, -4.4), 1.8, 0.9, ramp('#5c9e56')); ball(Q(17), 4.4, 4.2, ramp('#c4323a')); ball(Q(18, -1), 2.2, 2, ramp('#ef5a45')); dot(Q(18), '#ff9ab8', 2, 1); },
    casebox: function () { var h = Q(0), c = off(h, 0, 7); chain([off(h, -3, 2.4), h, off(h, 3, 2.4)], 1.6, 1.6, GP); slab(c, 7.4, 5, ramp('#624034')); slab(off(c, 0, -2), 7.6, 1.2, ramp('#7d5442')); dot(off(c, -4, -1), GOLD, 2, 2); dot(off(c, 3, -1), GOLD, 2, 2); },
    chefknife: function () { panel([Q(3, -1.6), Q(20, -1.6), Q(23, 0.6), Q(15, 4.2), Q(3, 4)], BL.b); line(Q(4, 3.4), Q(15, 3.6), BL.hi); tube(Q(-5), Q(3), 2.8, 2.8, ramp('#24181a')); dot(Q(-3), BONE); dot(Q(0), BONE); },
    gemrod: function (o) { haft(-8, 11); var c = L.gem || o; panel([Q(11, -2), Q(14, -5.4), Q(18, -5), Q(23, 0), Q(18, 5), Q(14, 5.4), Q(11, 2)], c); line(Q(14, -5), Q(14, 5), sh(c, 0.6)); line(Q(14, 0), Q(21, 0), sh(c, 0.4)); dot(Q(16, 2), WHITE, 2, 1); tube(Q(10), Q(12), 3.6, 3.6, GD); },
    stamp: function () { tube(Q(-5), Q(9), 3, 3.4, WD); ball(Q(-5.6), 2.8, 2.8, GD); slab(Q(11.4), 6.4, 2.6, BL, AN); slab(Q(14.2), 5.6, 1, ramp('#c4323a'), AN); },
    paper: function () { tube(Q(-5), Q(16), 5, 5, ramp('#d6dee7')); for (var k = 0; k < 4; k++) line(Q(-1 + k * 4, -1.6), Q(1 + k * 4, 1.6), STEEL); tube(Q(4), Q(5.4), 5.8, 5.8, ramp('#c4323a')); dot(Q(16.6), INK, 2, 2); },
    duster: function () { tube(Q(-6), Q(8), 1.9, 1.9, WD); [[10, -2], [10, 2], [13, 0], [15, -2.6], [15, 2.6], [18, 0]].forEach(function (a, k) { ball(Q(a[0], a[1]), 3, 3, ramp(k % 2 ? '#d6dee7' : '#b0bccb')); }); tube(Q(7), Q(9), 3, 3, GD); },
    quill: function () { chain([Q(-4), Q(8, 0.6), Q(22, 3)], 1.4, 1, BL); chain([Q(6, -0.6), Q(13, -2.4), Q(23, 2.4)], 5.4, 1, ramp(L.feather || WHITE)); line(Q(8), Q(20, 1.6), STEEL); }
  };
  function weapon(w, ang, h, far) {
    var g = Math.max(1, Math.min(5, L.wg || 2)), m = GR[g], u = [Math.sin(ang * D), Math.cos(ang * D)], tone = function (c) { return ramp(far ? sh(c, -0.22) : c); }, k, orb;
    BL = tone(m[0]); GD = tone(m[1]); GP = tone(m[2]); WD = tone(g > 3 ? m[2] : WOOD); CORE = g > 4 ? '#ff6fc8' : BL.sd; AN = -ang * D;
    Q = function (a, b) { b = b || 0; return [h[0] + u[0] * a + u[1] * b, h[1] + u[1] * a - u[0] * b]; };
    var own = STYLE[w] && STYLE[w][L.ws] || STYLE[w] && STYLE[w][L.wb] || L.tool && w !== 'book' && tooled(w) && (TOOL[L.tool] || STYLE.staff[L.tool] || STYLE.axe[L.tool] || STYLE.sword[L.tool]); if (own && !(w === 'book' && p.open > 0.5)) return own(L.orb || ['', '#7ab8ff', '#7ab8ff', '#6fe4dc', GOLD, '#ff6fc8'][g]);
    switch (w) {
      case 'sword': case 'pixel_cutter': {
        if (w === 'pixel_cutter') { BL = ramp('#6fe4dc'); GD = ramp('#2aa8a8'); }
        var len = [0, 16, 17.5, 18.5, 18, 20][g], hw = [0, 1.7, 1.8, 1.5, 2.4, 2.2][g];
        blade(3, len, hw, 3); if (g === 4) for (k = 0; k < 4; k++) tube(Q(6 + k * 3, hw), Q(7.6 + k * 3, hw + 2), 1.6, 0.8, BL);
        tube(Q(-3.4, 0), Q(1, 0), 2.4, 2.4, GP); tube(Q(1.8, -3.4 - g * 0.3), Q(1.8 + (g > 2 ? 1 : 0), 3.4 + g * 0.3), 2.4, 2, GD); ball(Q(-4.2, 0), 1.7, 1.7, GD); if (g > 2) dot(Q(1.8, 0), g > 3 ? '#ff6fc8' : '#3f80e0', 2, 2); break;
      }
      case 'dagger': blade(2, 9 + g * 0.5, 1.5, 2.4); tube(Q(-2.4, 0), Q(0.6, 0), 2.2, 2.2, GP); tube(Q(1.2, -2.2), Q(1.2, 2.2), 1.8, 1.8, GD); break;
      case 'axe': tube(Q(-5, 0), Q(17, 0), 2.4, 2.2, WD); panel([Q(10, 0.6), Q(8.4, 6.4), Q(10.6, 9), Q(15, 9.6), Q(18.4, 7.4), Q(16.6, 0.6)], BL.b); line(Q(9, 7.6), Q(17.8, 8.2), BL.hi);
        if (g > 2) panel([Q(11, -0.6), Q(9.8, -4.8), Q(13, -6.6), Q(16.4, -4.8), Q(15.6, -0.6)], BL.b); else tube(Q(13.4, -0.8), Q(13.4, -4), 2.6, 1, BL); slab(Q(13.4, 0), 2, 2.4, GD, -ang * D); break;
      case 'goliath_hammer': case 'hammer': { var gh = w !== 'hammer', HM = ramp(gh ? '#ffb24a' : m[0]); tube(Q(-5, 0), Q(13, 0), 2.6, 2.4, WD); slab(Q(15, 0), 6.4, 4, HM, -ang * D); slab(Q(15, -5.6), 1.6, 4.6, GD, -ang * D); slab(Q(15, 5.6), 1.6, 4.6, GD, -ang * D); if (gh) dot(Q(15, 0), '#c4323a', 2, 2); break; }
      case 'wreck_anchor': { var AN = ramp('#6f7e96'); tube(Q(-3, 0), Q(15, 0), 2.8, 2.8, AN); tube(Q(1, -4.4), Q(1, 4.4), 2.4, 2.4, AN); chain([Q(10, -7.6), Q(14.6, -5), Q(16.4, 0), Q(14.6, 5), Q(10, 7.6)], 2.8, 2.8, AN); tube(Q(10, 7.6), Q(8.4, 5.4), 3, 1, AN); tube(Q(10, -7.6), Q(8.4, -5.4), 3, 1, AN); ball(Q(-4.4, 0), 2, 2, ramp('#17787e')); break; }
      case 'atlantis_key': { var KY = ramp(GOLD); tube(Q(0, 0), Q(16, 0), 2.6, 2.4, KY); ball(Q(-3, 0), 3.8, 3.8, KY); dot(Q(-3, 0), '#17787e', 2, 2); tube(Q(12.4, 0), Q(12.4, 5), 2.2, 2.2, KY); tube(Q(15.4, 0), Q(15.4, 4), 2.2, 2.2, KY); break; }
      case 'spear': case 'aeolus_vane': case 'morpheus_net':
        tube(Q(-10, 0), Q(22, 0), 2.1, 2, w === 'aeolus_vane' ? ramp('#d6dee7') : WD);
        if (w === 'morpheus_net') { for (k = 0; k < 14; k++) { var na = k / 14 * Math.PI * 2; dot(Q(25 + Math.cos(na) * 5, Math.sin(na) * 5), '#b067d4'); } line(Q(21, -2), Q(29, 2), '#ff6fc8'); line(Q(21, 2), Q(29, -2), '#ff6fc8'); break; }
        panel([Q(21, -0.8), Q(23, -2.6 - g * 0.2), Q(30 + g * 0.4, 0), Q(23, 2.6 + g * 0.2), Q(21, 0.8)], BL.b); line(Q(23, 0), Q(28.6, 0), BL.hi); if (g > 2) { tube(Q(21.4, 1), Q(24, 5), 2, 0.9, BL); tube(Q(21.4, -1), Q(24, -5), 2, 0.9, BL); }
        tube(Q(19.4, 0), Q(21, 0), 3, 3, GD); if (w === 'aeolus_vane') { tube(Q(17, 0), Q(13.4, 5), 2.4, 1, ramp('#7ab8ff')); tube(Q(17, 0), Q(13.4, -5), 2.4, 1, ramp(WHITE)); } break;
      case 'ceres_scythe': case 'scythe': { var CS = ramp(w === 'scythe' ? '#b0bccb' : '#bfe08e'); tube(Q(-7, 0), Q(20, 0), 2.2, 2, WD); chain([Q(20.4, -1), Q(20.6, 5), Q(17.6, 10), Q(12.4, 12.4)], 4, 1, CS); ball(Q(20, 0), 1.9, 1.9, w === 'scythe' ? GD : ramp(GOLD)); break; }
      case 'staff': case 'solarium_sundial': {
        var sd = w !== 'staff'; orb = sd ? '#ffb24a' : L.orb || (g > 1 ? ['', '', '#7ab8ff', '#6fe4dc', GOLD, '#ff6fc8'][g] : '#7ab8ff'); tube(Q(-11, 0), Q(17, 0), 2.3, 2.6, WD);
        if (sd) { ball(Q(20, 0), 4.6, 4.6, ramp(GOLD)); ball(Q(20, 0), 2.6, 2.6, ramp('#c2662f')); for (k = 0; k < 8; k++) { var sa = k / 8 * Math.PI * 2; tube(Q(20 + Math.cos(sa) * 5, Math.sin(sa) * 5), Q(20 + Math.cos(sa) * 7.6, Math.sin(sa) * 7.6), 1.6, 0.8, ramp(GOLD)); } break; }
        chain([Q(16, 0), Q(18, 3.8), Q(22, 4.2), Q(24.6, 1.8)], 2.4, 1, GD); if (g > 1) chain([Q(16, 0), Q(18, -3.8), Q(22, -4)], 2.2, 1, GD); ball(Q(20.4, 0), 2.9, 2.9, ramp(orb)); dot(off(Q(20.4, 0), 0, -2), WHITE, 1, 1); break;
      }
      case 'prism_fork': tube(Q(-4, 0), Q(8, 0), 2.6, 2.6, ramp(STEEL)); chain([Q(18, -3.4), Q(9.6, -3.4), Q(8, 0)], 2.2, 2.4, ramp('#ff6fc8')); chain([Q(18, 3.4), Q(9.6, 3.4), Q(8, 0)], 2.2, 2.4, ramp('#6fe4dc')); break;
      case 'iris_brush': tube(Q(-6, 0), Q(13, 0), 2, 2.2, ramp('#9a6c52')); tube(Q(13, 0), Q(15, 0), 3.4, 3.6, ramp(GOLD)); tube(Q(16, 0), Q(18, 0), 4, 4.2, ramp('#ff6fc8')); tube(Q(18.4, 0), Q(23, 0.8), 4, 1, ramp('#3f80e0')); break;
      case 'bow': limbs(12 + g * 0.6, 5.4, ramp(g === 1 ? WOOD : g === 2 ? '#9a6c52' : m[0])); break;
      case 'red_hwatu': for (k = 0; k < 3; k++) slab(Q(4 + k * 0.6, -2.6 + k * 2.6), 2.2, 3.4, ramp(k === 1 ? WHITE : '#c4323a'), (k - 1) * 0.35); break;
      case 'metatron_quill': chain([Q(-2, 0), Q(8, 0.6), Q(19, 3)], 1.2, 1, ramp(GOLD)); chain([Q(6, -0.4), Q(12, -1.6), Q(20, 2.4)], 4.4, 1, ramp(WHITE)); break;
      case 'seraphim_baton': tube(Q(-3, 0), Q(12, 0), 2.2, 2.2, ramp(WHITE)); chain([Q(11, 1), Q(14, 4), Q(18, 4.6)], 2.8, 0.9, ramp('#d6dee7')); chain([Q(11, -1), Q(14, -4), Q(18, -4.6)], 2.8, 0.9, ramp('#d6dee7')); ball(Q(14.6, 0), 2.5, 2.5, ramp(GOLD)); dot(Q(14.6, 0), WHITE); break;
      case 'siren_conch': ball(off(h, 2, -1), 4, 3.4, ramp('#e0a982')); tube(off(h, 0, -1), off(h, -5, 1.6), 4.4, 1, ramp('#e0a982')); ball(off(h, 4.4, -1), 1.8, 2.4, ramp('#ff6fc8')); break;
      case 'book': case 'golden_abacus': {
        var ab = w === 'golden_abacus', bc = ab ? GOLD : L.book || ['', WOOD, '#2654b0', '#17787e', '#8a1f2e', '#552a80'][g];
        if (p.open > 0.5 && !ab) { panel([off(h, -7, -2), off(h, 0, 0), off(h, 0, -6), off(h, -7, -7)], BONE); panel([off(h, 1, 0), off(h, 8, -2), off(h, 8, -7), off(h, 1, -6)], BONE); line(off(h, -7, -1), off(h, 0, 1), bc); line(off(h, 1, 1), off(h, 8, -1), bc); dot(off(h, -5, -5), WOOD, 3, 1); dot(off(h, 3, -5), WOOD, 3, 1); break; }
        slab(off(h, 2.6, -2.6), 3.9, 5, ramp(BONE)); slab(off(h, 1.8, -2.8), 3.9, 5, ramp(bc)); if (ab) for (k = 0; k < 3; k++) { dot(off(h, -1, -6 + k * 3), WOOD, 6, 1); dot(off(h, k * 2 - 1, -7 + k * 3), '#c4323a', 2, 2); } else { dot(off(h, 0, -5), GOLD, 4, 1); dot(off(h, 1, -4), GOLD, 2, 3); }
      }
    }
  }

  // ---------------- the whole figure ----------------
  var PAT = { plaid: 10, stripe: 11, argyle: 12, dots: 13, mail: 14 }; // cloth patterns (texture codes in creature.js)
  var PANTS = { leather: '#4a302a', coat: '#263042', vest: '#323e53', plate: '#323e53', bare: '#4a302a' }, BOOTS = { leather: '#624034', coat: '#352322', robe: '#352322', gi: '#24181a' };
  function tail() { // a fish tail in place of legs: scaled, banded with light, a forked fin
    var sw = p.tail * 1.5, M = ramp(L.tail || '#2aa8a8'), F = ramp(L.fin || '#6fe4dc'), h = at(0.96, 0), a = off(h, -3, 8.6), b = off(h, 1.6 + sw, 15.6);
    K.tex(M, 2); tube(b, off(b, 8, 1.4), 4.2, 1, F); tube(b, off(b, -4.4, 2), 3.8, 1, F); tube(h, a, B.hp * 2, 7, M); tube(a, b, 7, 3, M); tube(off(a, -2, -2), off(a, -7, 1), 3, 1, F);
  }
  function paint(cv, look, pose, joints, phase, wAng, z) { // phase: 0..2 pi through the loop, so everything that sways loops cleanly
    K = O.creature.clay; Z = z || 1; L = look; p = pose; j = joints; ph = phase; hc = j.head;
    B = O.rig.build(look); style = L.bare ? 'bare' : L.torso || (L.armor ? 'plate' : L.robe ? 'robe' : L.coat ? 'coat' : 'cloth');
    var dx = j.hip[0] - j.neck[0], dy = j.hip[1] - j.neck[1], l = Math.sqrt(dx * dx + dy * dy) || 1, r = p.rot * D;
    T = { x: dx, y: dy, fx: dy / l, fy: -dx / l, c: Math.cos(r), s: Math.sin(r) };
    SK = ramp(L.skin); HR = ramp(L.hair || '#24181a'); CL = ramp(L.cloth); MT = ramp(L.metal || L.armor || STEEL); LE = ramp(L.leather || WOOD); TR = L.trim || (style === 'plate' ? MT.hi : sh(L.cloth, 0.34));
    PA = ramp(L.cloth2 || PANTS[style] || sh(L.cloth, -0.42)); BT = ramp(L.boot || BOOTS[style] || '#4a302a'); if (style === 'gi' && !L.cloth2) PA = CL;
    SL = style === 'plate' ? MT : style === 'vest' ? ramp(L.shirt || '#d6dee7') : style === 'bare' ? SK : CL;
    var w = L.weapon && L.weapon !== 'shield' ? L.weapon : null, sd = L.shield || L.weapon === 'shield';
    K.begin(cv.width, cv.height, 48 * Z); K.tex(MT, 20); if (L.helm) K.tex(ramp(L.helm), 20); if (L.pants === 'stripe') { K.tex(PA, 11); K.tex(back(PA), 11); } if (PAT[L.pat]) { K.tex(CL, PAT[L.pat]); K.tex(back(CL), PAT[L.pat]); }
    backGear(); floats(false); if (L.arms) spirits(); pauldron(false);
    if (L.dual && w && !sd) weapon(w, p.aB + p.lean + p.eB + 40, j.haB, true);
    arm(false); if (!sd) { if (L.prop && !L.dual && !p.bow && !p.lie && PROP[L.prop]) PROP[L.prop](j.haB); hand(false); } else if (!p.shieldUp) shield(); // a lowered shield hangs on the far side
    if (L.race === 'merfolk') tail(); else { under(); leg(false); leg(true); }
    torso(); if (w && p.back) weapon(w, wAng, off(j.haF, Math.sin(wAng * D) * 6, Math.cos(wAng * D) * 6)); head(); floats(true);
    if (sd && p.shieldUp) shield();
    arm(true); pauldron(true); if (w && !p.back) weapon(w, wAng, j.haF); hand(true);
    K.end(cv);
  }
  function over(x, look, pose, joints) { // light that takes no outline: the halo
    if (!look.halo || pose.lie || pose.rot) return;
    var q = joints.head, y = look.helm || look.hat ? -13 : -11;
    for (var k = 0; k < 40; k++) { var a = k / 40 * Math.PI * 2; x.fillStyle = Math.sin(a) > 0 ? '#fff0a8' : GOLD; x.fillRect(Math.round(q[0] - 0.6 + Math.cos(a) * 6), Math.round(q[1] + y + Math.sin(a) * 1.8), 1, 1); }
  }
  function tooled(w) { return /^(sword|axe|dagger|spear|staff|book)$/.test(w); }
  return { paint: paint, over: over, tooled: tooled };
});
