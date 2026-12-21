// People — players, NPCs and humanoid monsters — shaped from the same clay as the monsters (client/creature.js) over the
// rig's skeleton (client/rig.js). Every costume has its own cut and every job its own token of the trade, so a job reads
// from its outline first and its colours second. Looks come from sprites.js as flat option lists (torso, cut, hat, carry,
// float ...). Shapes go in back to front. Facing right with the body turned a little to the viewer, so the near shoulder
// sits behind the chest line and the far one ahead of it; the caller mirrors.
var O = globalThis.O || (globalThis.O = {});

O.figure = (function () {
  var K, L, p, j, B, T, hc, ph, style, SK, HR, CL, PA, BT, MT, LE, TR, SL, D = Math.PI / 180, RM = {};
  var GOLD = '#ffd36b', INK = '#160f12', WHITE = '#f4f7fa', BONE = '#f2cfa8', STEEL = '#8d9bb0', WOOD = '#7d5442';
  function sh(c, a) { return O.sprites.shade(c, a); }
  function ramp(c) { return RM[c] || (RM[c] = O.rig.ramp(c)); }
  function back(M) { return ramp(sh(M.b, -0.26)); } // the far side of the body sits a step into the shade
  function mid(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
  function off(a, x, y) { return [a[0] + x, a[1] + y]; }
  function tube(a, b, w0, w1, M) { K.tube(null, a, b, w0, w1, M); }
  function strip(a, b, w0, w1, M) { K.tube(null, a, b, w0, w1, M, null, 0, 0, true); } // a tube cut square at both ends
  function chain(q, w0, w1, M) { var n = q.length - 1; for (var i = 0; i < n; i++) tube(q[i], q[i + 1], w0 + (w1 - w0) * i / n, w0 + (w1 - w0) * (i + 1) / n, M); }
  function ball(q, rx, ry, M, cut) { K.blob(null, q[0], q[1], rx, ry, M, null, 0, cut); }
  function slab(q, rx, ry, M, ang) { K.box(null, q, rx, ry, ang || 0, M); }
  function panel(q, col) { var f = []; q.forEach(function (a) { f.push(a[0], a[1]); }); K.poly(null, f, col); }
  function dot(q, col, w, h) { K.rc(null, q[0], q[1], w || 1, h || 1, col); }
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
    tube(off(an, -0.7 * fx, 0), off(an, 4.1 * fx, 4.1 * fy + (grounded ? 0.5 : 0)), 3.6, 2.6, M);
    if (grounded) dot(off(an, -2, 1), far ? INK : M.dk, 8, 1);
  }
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
      var top = mid(kn, an, L.boots ? 0.2 : baggy ? 0.72 : 0.58);
      if (L.wraps && !L.boots) { tube(top, an, 4 * k, 3.4, near ? ramp('#d6dee7') : ramp(STEEL)); dot(off(mid(top, an, 0.5), -1.5, 0), STEEL, 3, 1); }
      else { tube(top, an, 4.7 * k, 4, BM); tube(off(top, -2 * k, 0), off(top, 2 * k, 0.2), 2.2, 2.2, near ? ramp(sh(BT.b, 0.22)) : back(BT)); }
      if (L.kneepad && near) slab(off(kn, 0.8, 0), 2.4, 2.4, ramp(STEEL));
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
    if (p.blink) { dot(hd(0, 0.8), SK.dk, 3, 1); dot(hd(4, 0.8), SK.dk, 1, 1); }
    else if (L.glowEye) { dot(hd(0, 0), e, 3, 1); dot(hd(1, 0), WHITE); dot(hd(4, 0), e, 1, 1); }
    else { dot(hd(0, -0.4), INK, 2, 2); dot(hd(0, 0.6), e); dot(hd(0, -0.4), WHITE); dot(hd(4, -0.4), INK, 1, 2); }
    dot(hd(-1, -2), HR.dk, 3, 1); dot(hd(4, -2), HR.dk, 1, 1); // brows
    if (L.paint) { dot(hd(0, 2), L.paint, 2, 1); dot(hd(4, 2), L.paint, 1, 1); }
    if (L.mask) return;
    if (p.smear) dot(hd(2, 3), '#561424', 2, 2); else dot(hd(3, 3.2), SK.dk, 2, 1); // mouth: a shout on the strike
  }
  function hairBack() {
    var hs = L.hs || 0; ball(hd(-1.6, -0.9), 5.3, 5.4, HR);
    if (hs === 2) { ball(hd(-2.6, 1.8), 3.8, 4.4, HR); tube(hd(-4, 2), hd(-3.6, 6.2), 3.4, 1.6, HR); }
    if (hs === 3 && !L.long) { tube(hd(-3.6, -1), hd(-5.4, 6), 5, 4.4, HR); tube(hd(-5.2, 5), hd(-6.6, 13), 4.2, 1.6, HR); tube(hd(-3.4, 4), hd(-3.8, 11), 3, 1.4, HR); }
    if (L.ponytail) { var b = Math.sin(ph) * 0.8; chain([hd(-4.6, -3.6), hd(-8.6, -3.4), hd(-10.6 + b * 0.4, 1), hd(-10.4 + b, 6)], 2.8, 1.2, HR); dot(hd(-6.4, -4.6), L.trim ? TR : '#c4323a', 2, 3); }
    if (L.topknot) { ball(hd(-2.4, -7.6), 2.2, 2, HR); dot(hd(-3, -6), L.trim ? TR : '#c4323a', 3, 1); }
  }
  function hairFront() {
    var hs = L.hs || 0, k;
    if (L.mohawk) { for (k = 0; k < 6; k++) { var a = (-150 + k * 26) * D; tube(hd(Math.cos(a) * 4, -1 + Math.sin(a) * 4), hd(Math.cos(a) * 9.4 - 1.4, -1 + Math.sin(a) * 9.4), 3, 1, HR); } return; }
    ball(hd(-0.9, -3.4), 5.4, 3, HR); tube(hd(-2.4, -2.4), hd(-1.8, 1.8), 2.8, 1.2, HR); // crown, sideburn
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

  // ---------------- hands full: shield and weapons ----------------
  function shield() {
    var q = p.shieldUp ? off(j.haB, 5, -2) : off(j.haB, 1.6, 0), t = L.shieldType || 'kite', M = L.shieldCol || STEEL, rim = sh(M, 0.35), em = L.emblem || GOLD, k, a;
    if (t === 'tower') { slab(q, 7, 12.4, ramp(rim)); slab(q, 5.6, 11, ramp(M)); dot(off(q, -1, -8), em, 2, 16); dot(off(q, -4, -3), em, 8, 2); dot(off(q, -5, -10), WHITE); dot(off(q, 4, -10), WHITE); dot(off(q, -5, 9), WHITE); dot(off(q, 4, 9), WHITE); }
    else if (t === 'round') { disc(q, 8, 8, '#b0bccb'); disc(q, 6.2, 6.2, M); ball(q, 2.3, 2.3, ramp(em)); for (k = 0; k < 4; k++) { a = (k * 90 + 45) * D; dot(off(q, Math.cos(a) * 5, Math.sin(a) * 5), em, 1, 1); } }
    else { panel([off(q, -6.4, -8), off(q, 0, -9.6), off(q, 6.4, -8), off(q, 6, 1), off(q, 0, 10.4), off(q, -6, 1)], rim); panel([off(q, -4.8, -6.6), off(q, 0, -8), off(q, 4.8, -6.6), off(q, 4.4, 0.6), off(q, 0, 8), off(q, -4.4, 0.6)], M); dot(off(q, 0, -5), em, 1, 9); dot(off(q, -3, -2), em, 7, 1); }
  }
  // blade, fittings, grip by grade: iron, steel, mithril, gold over crimson, star-steel
  var GR = [null, [STEEL, WOOD, '#624034'], ['#d6dee7', '#c2662f', '#4a302a'], ['#6fe4dc', STEEL, '#263042'], [GOLD, '#c4323a', '#561424'], ['#b067d4', GOLD, '#1e1030']];
  function weapon(w, ang, h, far) {
    var g = Math.max(1, Math.min(5, L.wg || 2)), m = GR[g], u = [Math.sin(ang * D), Math.cos(ang * D)], tone = function (c) { return ramp(far ? sh(c, -0.22) : c); }, BL = tone(m[0]), GD = tone(m[1]), GP = tone(m[2]), WD = tone(g > 3 ? m[2] : WOOD), k, orb;
    function Q(a, b) { return [h[0] + u[0] * a + u[1] * b, h[1] + u[1] * a - u[0] * b]; } // a along the weapon, b toward its edge
    function blade(a0, a1, hw, tip) { panel([Q(a0, -hw), Q(a1, -hw * 0.9), Q(a1 + tip, 0), Q(a1, hw * 0.9), Q(a0, hw)], BL.b); line(Q(a0 + 1, 0), Q(a1 - 1, 0), g > 4 ? '#ff6fc8' : BL.sd); line(Q(a0, hw * 0.7), Q(a1, hw * 0.7), BL.hi); }
    switch (w) {
      case 'sword': case 'pixel_cutter': {
        if (w === 'pixel_cutter') { BL = ramp('#6fe4dc'); GD = ramp('#2aa8a8'); }
        var len = [0, 16, 17.5, 18.5, 18, 20][g], hw = [0, 1.7, 1.8, 1.5, 2.4, 2.2][g];
        blade(3, len, hw, 3); if (g === 4) for (k = 0; k < 4; k++) tube(Q(6 + k * 3, hw), Q(7.6 + k * 3, hw + 2), 1.6, 0.8, BL);
        tube(Q(-3.4, 0), Q(1, 0), 2.4, 2.4, GP); tube(Q(1.8, -3.4 - g * 0.3), Q(1.8 + (g > 2 ? 1 : 0), 3.4 + g * 0.3), 2.4, 2, GD); ball(Q(-4.2, 0), 1.7, 1.7, GD); if (g > 2) dot(Q(1.8, 0), g > 3 ? '#ff6fc8' : '#3f80e0', 2, 2); break;
      }
      case 'dagger': if (L.sickle) { chain([Q(1, 0), Q(5.4, -0.6), Q(9, 2), Q(9.6, 6.6)], 3, 0.9, BL); tube(Q(-2.4, 0), Q(1, 0), 2.4, 2.2, WD); break; } blade(2, 9 + g * 0.5, 1.5, 2.4); tube(Q(-2.4, 0), Q(0.6, 0), 2.2, 2.2, GP); tube(Q(1.2, -2.2), Q(1.2, 2.2), 1.8, 1.8, GD); break;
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
        if (L.staffType === 'skull') { ball(Q(20, 0), 3.4, 3.2, ramp(BONE)); dot(off(Q(20, 0), -1, -1), orb, 1, 2); dot(off(Q(20, 0), 2, -1), orb, 1, 2); tube(Q(18, 2), Q(23, 6), 2.2, 0.9, ramp(BONE)); tube(Q(18, -2), Q(23, -6), 2.2, 0.9, ramp(BONE)); break; }
        if (L.staffType === 'crook') { chain([Q(16, 0), Q(21, 0.6), Q(24.6, 4), Q(22, 8), Q(18.6, 6.4)], 2.6, 2, WD); dot(Q(18, 5), orb, 2, 2); break; }
        if (L.staffType === 'crescent') { chain([Q(25, -6), Q(19.4, -5.4), Q(17, 0), Q(19.4, 5.4), Q(25, 6)], 1.4, 1.4, GD); chain([Q(19.4, -5), Q(17.4, 0), Q(19.4, 5)], 2.6, 2.6, GD); ball(Q(22.6, 0), 2.6, 2.6, ramp(orb)); dot(off(Q(22.6, 0), 0, -2), WHITE); break; }
        chain([Q(16, 0), Q(18, 3.8), Q(22, 4.2), Q(24.6, 1.8)], 2.4, 1, GD); if (g > 1) chain([Q(16, 0), Q(18, -3.8), Q(22, -4)], 2.2, 1, GD); ball(Q(20.4, 0), 2.9, 2.9, ramp(orb)); dot(off(Q(20.4, 0), 0, -2), WHITE, 1, 1); break;
      }
      case 'prism_fork': tube(Q(-4, 0), Q(8, 0), 2.6, 2.6, ramp(STEEL)); chain([Q(18, -3.4), Q(9.6, -3.4), Q(8, 0)], 2.2, 2.4, ramp('#ff6fc8')); chain([Q(18, 3.4), Q(9.6, 3.4), Q(8, 0)], 2.2, 2.4, ramp('#6fe4dc')); break;
      case 'iris_brush': tube(Q(-6, 0), Q(13, 0), 2, 2.2, ramp('#9a6c52')); tube(Q(13, 0), Q(15, 0), 3.4, 3.6, ramp(GOLD)); tube(Q(16, 0), Q(18, 0), 4, 4.2, ramp('#ff6fc8')); tube(Q(18.4, 0), Q(23, 0.8), 4, 1, ramp('#3f80e0')); break;
      case 'bow': {
        var r = 12 + g * 0.6, pts = []; for (k = -4; k <= 4; k++) pts.push(Q(2 + 5.4 * (1 - k * k / 16) - (Math.abs(k) === 4 ? -1.6 : 0), k * r / 4));
        var BW = ramp(g === 1 ? WOOD : g === 2 ? '#9a6c52' : m[0]); chain(pts.slice(0, 5), 1.6, 2.8, BW); chain(pts.slice(4), 2.8, 1.6, BW); tube(pts[4], mid(pts[4], pts[5], 0.4), 3.2, 3, GP); tube(pts[4], mid(pts[4], pts[3], 0.4), 3, 3, GP); if (g > 2) { ball(pts[0], 1.6, 1.6, GD); ball(pts[8], 1.6, 1.6, GD); }
        var pull = p.bow ? j.haB : null; line(pts[0], pull || pts[8], WHITE); if (pull) { line(pull, pts[8], WHITE); tube(pull, off(pull, 26, 0), 1, 1, ramp('#d8ae88')); tube(off(pull, 25, 0), off(pull, 29, 0), 3, 0.8, ramp('#d6dee7')); } break;
      }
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
  var PANTS = { leather: '#4a302a', coat: '#263042', vest: '#323e53', plate: '#323e53', bare: '#4a302a' }, BOOTS = { leather: '#624034', coat: '#352322', robe: '#352322', gi: '#24181a' };
  function tail() { // a fish tail in place of legs: scaled, banded with light, a forked fin
    var sw = p.tail * 1.5, M = ramp(L.tail || '#2aa8a8'), F = ramp(L.fin || '#6fe4dc'), h = at(0.96, 0), a = off(h, -3, 8.6), b = off(h, 1.6 + sw, 15.6);
    K.tex(M, 2); tube(b, off(b, 8, 1.4), 4.2, 1, F); tube(b, off(b, -4.4, 2), 3.8, 1, F); tube(h, a, B.hp * 2, 7, M); tube(a, b, 7, 3, M); tube(off(a, -2, -2), off(a, -7, 1), 3, 1, F);
  }
  function paint(cv, look, pose, joints, phase, wAng) { // phase: 0..2 pi through the loop, so everything that sways loops cleanly
    K = O.creature.clay; L = look; p = pose; j = joints; ph = phase; hc = j.head;
    B = O.rig.build(look); style = L.bare ? 'bare' : L.torso || (L.armor ? 'plate' : L.robe ? 'robe' : L.coat ? 'coat' : 'cloth');
    var dx = j.hip[0] - j.neck[0], dy = j.hip[1] - j.neck[1], l = Math.sqrt(dx * dx + dy * dy) || 1, r = p.rot * D;
    T = { x: dx, y: dy, fx: dy / l, fy: -dx / l, c: Math.cos(r), s: Math.sin(r) };
    SK = ramp(L.skin); HR = ramp(L.hair || '#24181a'); CL = ramp(L.cloth); MT = ramp(L.metal || L.armor || STEEL); LE = ramp(L.leather || WOOD); TR = L.trim || (style === 'plate' ? MT.hi : sh(L.cloth, 0.34));
    PA = ramp(L.cloth2 || PANTS[style] || sh(L.cloth, -0.42)); BT = ramp(L.boot || BOOTS[style] || '#4a302a'); if (style === 'gi' && !L.cloth2) PA = CL;
    SL = style === 'plate' ? MT : style === 'vest' ? ramp(L.shirt || '#d6dee7') : style === 'bare' ? SK : CL;
    var w = L.weapon && L.weapon !== 'shield' ? L.weapon : null, sd = L.shield || L.weapon === 'shield';
    K.begin(cv.width, cv.height, 48);
    backGear(); floats(false); if (L.arms) spirits(); pauldron(false);
    if (L.dual && w && !sd) weapon(w, p.aB + p.lean + p.eB + 40, j.haB, true);
    arm(false); if (!sd) hand(false); else if (!p.shieldUp) shield(); // a lowered shield hangs on the far side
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
  return { paint: paint, over: over };
})();
