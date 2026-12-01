// Skeletal pixel rig for humanoids (players, NPCs, humanoid monsters). Each animation frame is solved from joint
// angles (lean, shoulder/elbow, hip/knee, weapon) and rasterised pixel by pixel, then cached — walking, weapon swings
// with smear arcs, casting, rolling, falling and dying are real motion instead of 1–2 static frames. Facing right.
var O = globalThis.O || (globalThis.O = {});

O.rig = (function () {
  var CW = 60, CH = 50, FX = 26, FY = 46; // canvas, foot anchor (feet bottom row = FY - 1)
  var D = Math.PI / 180, cache = {};
  function dir(a) { return [Math.sin(a * D), Math.cos(a * D)]; } // 0 = down, 90 = forward, 180 = up
  function S() { return O.sprites; }

  // ---------------- poses ----------------
  var BASE = { lean: 0, tilt: 0, aB: -8, eB: 12, aF: 8, eF: 12, hB: -4, kB: 0, hF: 4, kF: 0, w: null, rot: 0, air: 0, dy: 0, slide: 0,
    smear: null, glow: 0, bow: 0, cape: 0.3, tail: 0, wing: 0, shieldUp: 0, lie: 0 };
  function P(o) { var p = {}, k; for (k in BASE) p[k] = BASE[k]; for (k in o) p[k] = o[k]; return p; }
  function cyc(n, fn) { var out = []; for (var i = 0; i < n; i++) out.push(P(fn(i / n * Math.PI * 2, i))); return out; }
  var ANIM = {
    idle: { fps: 4, loop: true, frames: cyc(4, function (p, i) { var b = Math.sin(p); return { dy: i >= 2 ? 1 : 0, aF: 8 + b * 3, aB: -8 - b * 3, eF: 14 + b * 3, eB: 12, tilt: b * 2, cape: 0.2 + 0.12 * b, wing: b * 0.3, tail: b }; }) },
    walk: { fps: 12, loop: true, frames: cyc(8, function (p) { var s = Math.sin(p), c = Math.cos(p);
      return { lean: 7, hF: 30 * s, kF: -48 * Math.max(0, c), hB: -30 * s, kB: -48 * Math.max(0, -c), aF: -26 * s, eF: 20 + 14 * Math.max(0, s), aB: 26 * s, eB: 20 + 14 * Math.max(0, -s),
        cape: 0.7 + 0.3 * Math.abs(c), tail: s * 2, wing: s * 0.5 }; }) },
    jump: { fps: 1, loop: true, frames: [P({ air: 1, lean: 6, hF: 45, kF: -85, hB: -5, kB: -60, aF: 150, eF: -10, aB: 130, eB: -10, cape: 1, wing: 1 })] },
    fall: { fps: 1, loop: true, frames: [P({ air: 1, lean: -4, hF: 18, kF: -15, hB: -22, kB: -25, aF: 110, eF: 10, aB: 70, eB: 10, cape: -0.7, wing: -0.6 })] },
    atk_slash: { fps: 14, loop: false, frames: [
      P({ lean: -8, aF: 165, eF: 15, w: 205, aB: -30, eB: 30, hF: 10, hB: -14 }),
      P({ lean: 10, aF: 105, eF: 0, w: 120, smear: [205, 120], aB: -40, eB: 20, hF: 26, kF: -10, hB: -26, kB: -4, cape: 0.9 }),
      P({ lean: 14, aF: 55, eF: 8, w: 45, smear: [120, 45], aB: -45, eB: 25, hF: 28, kF: -14, hB: -28, cape: 1 }),
      P({ lean: 5, aF: 40, eF: 25, w: 75, aB: -20, eB: 20, hF: 16, hB: -16, cape: 0.6 })] },
    atk_thrust: { fps: 14, loop: false, frames: [
      P({ lean: -6, aF: 70, eF: 70, w: 92, aB: -20, eB: 40, hF: 14, hB: -14, slide: -2 }),
      P({ lean: 14, aF: 92, eF: 0, w: 90, smear: 'line', aB: -40, eB: 20, hF: 30, kF: -8, hB: -30, cape: 1 }),
      P({ lean: 12, aF: 90, eF: 2, w: 90, aB: -40, eB: 20, hF: 30, kF: -8, hB: -30, cape: 0.9 }),
      P({ lean: 4, aF: 70, eF: 40, w: 95, hF: 14, hB: -14, cape: 0.5 })] },
    atk_smash: { fps: 12, loop: false, frames: [
      P({ lean: -12, aF: 190, eF: 0, w: 195, aB: 170, eB: 10, hF: 8, hB: -12 }),
      P({ lean: 6, aF: 135, eF: 0, w: 140, smear: [195, 140], aB: 120, eB: 10, hF: 20, hB: -20, cape: 0.8 }),
      P({ lean: 22, aF: 60, eF: 0, w: 70, smear: [140, 70], aB: 60, eB: 10, hF: 34, kF: -45, hB: -30, kB: -45, cape: 1 }),
      P({ lean: 10, aF: 50, eF: 20, w: 80, aB: 40, eB: 20, hF: 20, kF: -20, hB: -20, kB: -20, cape: 0.6 })] },
    atk_shoot: { fps: 12, loop: false, frames: [
      P({ aF: 90, eF: 0, aB: 85, eB: 95, bow: 0.5, lean: -2, hF: 12, hB: -12 }),
      P({ aF: 90, eF: 0, aB: 80, eB: 150, bow: 1, lean: -4, hF: 12, hB: -12 }),
      P({ aF: 90, eF: 0, aB: 40, eB: 60, bow: 0, lean: 2, hF: 12, hB: -12, smear: 'arrow' }),
      P({ aF: 75, eF: 10, aB: 10, eB: 30, bow: 0, hF: 10, hB: -10 })] },
    atk_cast: { fps: 12, loop: false, frames: [
      P({ aF: 150, eF: -10, w: 175, aB: 120, eB: 20, glow: 1, lean: -4 }),
      P({ aF: 100, eF: 0, w: 100, aB: 60, eB: 20, glow: 2, lean: 10, hF: 18, hB: -18, smear: 'burst' }),
      P({ aF: 95, eF: 0, w: 98, aB: 50, eB: 20, glow: 1, lean: 8, hF: 18, hB: -18 }),
      P({ aF: 60, eF: 20, w: 80, aB: 10, eB: 15, lean: 2 })] },
    atk_punch: { fps: 16, loop: false, frames: [
      P({ aF: 40, eF: 100, aB: 30, eB: 110, lean: -4, hF: 14, hB: -14 }),
      P({ aF: 92, eF: 0, aB: 20, eB: 110, lean: 12, hF: 24, kF: -10, hB: -24, smear: 'fist' }),
      P({ aF: 40, eF: 100, aB: 92, eB: 0, lean: 14, hF: 24, kF: -10, hB: -24, smear: 'fistB' }),
      P({ aF: 30, eF: 60, aB: 20, eB: 60, lean: 4, hF: 12, hB: -12 })] },
    cast: { fps: 6, loop: true, frames: [P({ aF: 140, eF: -10, aB: 125, eB: -5, glow: 2, lean: -3, w: 170, cape: 0.5 }), P({ aF: 135, eF: -5, aB: 130, eB: -10, glow: 1, lean: -3, w: 165, cape: 0.7 })] },
    hurt: { fps: 8, loop: false, frames: [P({ lean: -16, tilt: -14, aF: 140, eF: 30, aB: 30, eB: 50, hF: -6, hB: -24, kB: -10, cape: 1 }), P({ lean: -10, tilt: -8, aF: 100, eF: 30, aB: 10, eB: 40, hF: 0, hB: -18, cape: 0.6 })] },
    dodge: { fps: 16, loop: false, frames: [0, 90, 180, 270].map(function (r) { return P({ rot: r, lean: 30, hF: 80, kF: -130, hB: 60, kB: -130, aF: 60, eF: 80, aB: 40, eB: 80, cape: 0 }); }) },
    guard: { fps: 1, loop: true, frames: [P({ lean: -4, aF: 75, eF: 70, w: 170, aB: 70, eB: 40, hF: 18, kF: -25, hB: -18, kB: -25, shieldUp: 1 })] },
    climb: { fps: 6, loop: true, frames: cyc(4, function (p) { var s = Math.sin(p); return { aF: 150 + 25 * s, eF: -10, aB: 150 - 25 * s, eB: -10, hF: 30 + 25 * s, kF: -60, hB: 30 - 25 * s, kB: -60, cape: 0 }; }) },
    dead: { fps: 6, loop: false, frames: [
      P({ lean: 25, hF: 85, kF: -120, hB: 40, kB: -110, aF: 30, eF: 20, aB: 10, eB: 20 }),
      P({ rot: -50, lean: 10, aF: 120, aB: 100, hF: 10, hB: -10, cape: 0 }),
      P({ rot: -90, lean: 0, aF: 160, aB: 150, hF: 5, hB: -5, eF: 10, eB: 10, cape: 0, lie: 1 })] }
  };
  // weapon id -> attack animation and drawing style
  var ATK = { sword: 'slash', dagger: 'slash', axe: 'smash', spear: 'thrust', bow: 'shoot', staff: 'cast', book: 'cast', shield: 'smash',
    ceres_scythe: 'slash', goliath_hammer: 'smash', solarium_sundial: 'cast', wreck_anchor: 'smash', golden_abacus: 'cast', red_hwatu: 'slash',
    prism_fork: 'cast', pixel_cutter: 'slash', aeolus_vane: 'thrust', iris_brush: 'cast', metatron_quill: 'cast', seraphim_baton: 'cast',
    siren_conch: 'cast', morpheus_net: 'thrust', abyss_gauge: 'punch', atlantis_key: 'smash' };
  var UPRIGHT = { spear: 1, staff: 1, aeolus_vane: 1, morpheus_net: 1, solarium_sundial: 1, prism_fork: 1, iris_brush: 1 };
  function attackAnim(weapon) { return 'atk_' + (ATK[weapon] || 'punch'); }

  // ---------------- raster helpers ----------------
  function seg(x, a, b, th, col) {
    var dx = b[0] - a[0], dy = b[1] - a[1], n = Math.max(1, Math.ceil(Math.sqrt(dx * dx + dy * dy) * 2)), h = th / 2;
    x.fillStyle = col;
    for (var i = 0; i <= n; i++) { var t = i / n; x.fillRect(Math.round(a[0] + dx * t - h), Math.round(a[1] + dy * t - h), th, th); }
  }
  function dot(x, p, w, h, col) { x.fillStyle = col; x.fillRect(Math.round(p[0] - w / 2), Math.round(p[1] - h / 2), w, h); }
  function disc(x, c, r, col) { x.fillStyle = col; for (var y = -r; y <= r; y++) { var w = Math.round(Math.sqrt(Math.max(0, r * r - y * y))); x.fillRect(Math.round(c[0] - w), Math.round(c[1] + y), w * 2 + 1, 1); } }

  // ---------------- weapons (local axis: along = a, perpendicular = b, +b = blade edge side) ----------------
  function wpt(h, ang, a, b) { var u = dir(ang); return [h[0] + u[0] * a + u[1] * b, h[1] + u[1] * a - u[0] * b]; }
  var STEEL = '#dfe6f2', STEEL_D = '#8d97ab', WOOD = '#8a5a30', GOLD = '#e8c050', BRASS = '#c89a40';
  function weaponLen(w) { return { spear: 19, aeolus_vane: 19, morpheus_net: 18, staff: 15, solarium_sundial: 15, prism_fork: 13, iris_brush: 13, axe: 12, goliath_hammer: 12, wreck_anchor: 12, atlantis_key: 11, ceres_scythe: 15, dagger: 7, red_hwatu: 6 }[w] || 13; }
  function drawWeapon(x, w, h, ang, look) {
    var L = weaponLen(w), Q = function (a, b) { return wpt(h, ang, a, b); };
    switch (w) {
      case 'sword': case 'pixel_cutter':
        seg(x, Q(-2, 0), Q(0, 0), 2, '#6a4422'); seg(x, Q(1, -2), Q(1, 2), 1, w === 'pixel_cutter' ? '#40ffd0' : GOLD);
        seg(x, Q(2, 0), Q(12, 0), 2, w === 'pixel_cutter' ? '#9ffff0' : STEEL); seg(x, Q(3, 0.6), Q(11, 0.6), 1, '#ffffff'); dot(x, Q(13, 0), 1, 1, STEEL); break;
      case 'dagger': seg(x, Q(-1, 0), Q(0, 0), 2, '#5a3a20'); seg(x, Q(1, 0), Q(6, 0), 2, STEEL); dot(x, Q(7, 0), 1, 1, '#ffffff'); break;
      case 'red_hwatu': seg(x, Q(0, -1), Q(5, -1), 3, '#d02020'); seg(x, Q(1, 1), Q(5, 1), 2, '#f0e0c0'); break;
      case 'axe': seg(x, Q(-2, 0), Q(11, 0), 2, WOOD); seg(x, Q(8, 1), Q(8, 5), 2, STEEL_D); seg(x, Q(10, 1), Q(10, 6), 2, STEEL); seg(x, Q(9, 6), Q(11, 6), 1, '#ffffff'); break;
      case 'goliath_hammer': case 'shield':
        seg(x, Q(-2, 0), Q(9, 0), 2, WOOD); seg(x, Q(10, -3), Q(10, 3), 4, w === 'goliath_hammer' ? '#c8a050' : STEEL_D); seg(x, Q(9, -3), Q(9, 3), 1, '#fff0c0'); break;
      case 'wreck_anchor': seg(x, Q(-2, 0), Q(10, 0), 2, '#5a6a7a'); seg(x, Q(2, -3), Q(2, 3), 1, '#5a6a7a'); seg(x, Q(10, -4), Q(10, 4), 2, '#7a8a9a'); dot(x, Q(9, -4), 2, 2, '#7a8a9a'); dot(x, Q(9, 4), 2, 2, '#7a8a9a'); break;
      case 'atlantis_key': disc(x, Q(-2, 0), 2, BRASS); seg(x, Q(0, 0), Q(10, 0), 2, BRASS); seg(x, Q(8, 1), Q(8, 4), 2, GOLD); seg(x, Q(10, 1), Q(10, 3), 1, GOLD); break;
      case 'spear': case 'aeolus_vane': case 'morpheus_net':
        seg(x, Q(-6, 0), Q(15, 0), 1, w === 'aeolus_vane' ? '#e0e8f0' : WOOD); seg(x, Q(15, 0), Q(18, 0), 2, STEEL); dot(x, Q(19, 0), 1, 1, '#ffffff');
        if (w === 'morpheus_net') { seg(x, Q(13, -3), Q(17, -3), 1, '#c0b0ff'); seg(x, Q(13, -3), Q(16, 0), 1, '#c0b0ff'); }
        if (w === 'aeolus_vane') { seg(x, Q(11, 0), Q(13, -3), 1, '#ffffff'); seg(x, Q(11, 0), Q(13, 3), 1, '#ffffff'); } break;
      case 'ceres_scythe': seg(x, Q(-4, 0), Q(14, 0), 1, WOOD); seg(x, Q(14, 0), Q(12, 5), 2, '#c8e0b0'); seg(x, Q(12, 5), Q(8, 6), 1, '#e0ffd0'); break;
      case 'staff': case 'solarium_sundial':
        seg(x, Q(-4, 0), Q(12, 0), 2, '#6a4422'); disc(x, Q(13.5, 0), 2, w === 'staff' ? (look.orb || '#7fd0ff') : '#ffd060'); dot(x, Q(14, -1), 1, 1, '#ffffff'); break;
      case 'prism_fork': seg(x, Q(-2, 0), Q(6, 0), 2, '#b0a0d0'); seg(x, Q(6, -2), Q(13, -2), 1, '#e0c0ff'); seg(x, Q(6, 2), Q(13, 2), 1, '#c0ffff'); seg(x, Q(6, -2), Q(6, 2), 1, '#e0c0ff'); break;
      case 'iris_brush': seg(x, Q(-2, 0), Q(10, 0), 1, '#8a6a4a'); seg(x, Q(10, 0), Q(11, 0), 2, '#ff6060'); seg(x, Q(12, 0), Q(13, 0), 2, '#60c0ff'); break;
      case 'bow': {
        var top = null, bot = null;
        for (var s = -7; s <= 7; s++) { var bend = 2.6 * (1 - (s * s) / 49); var p = Q(1.5 + bend, s); dot(x, p, 2, 1, s % 3 === 0 ? '#6a3a1a' : '#9a6a3a'); if (s === -7) top = p; if (s === 7) bot = p; }
        return { top: top, bot: bot };
      }
      case 'book': case 'golden_abacus': case 'metatron_quill': case 'seraphim_baton': case 'siren_conch':
        if (w === 'metatron_quill') { seg(x, Q(0, 0), Q(10, 0), 1, '#f0f0ff'); seg(x, Q(3, 1), Q(10, 2), 1, '#ffffff'); seg(x, Q(3, -1), Q(9, -2), 1, GOLD); break; }
        if (w === 'seraphim_baton') { seg(x, Q(-1, 0), Q(9, 0), 1, '#ffffff'); dot(x, Q(10, 0), 2, 2, GOLD); break; }
        if (w === 'siren_conch') { disc(x, h, 2, '#f0c8c0'); dot(x, [h[0] + 2, h[1] - 1], 2, 2, '#ffe8e0'); break; }
        x.fillStyle = w === 'golden_abacus' ? GOLD : (look.book || '#7a3a2a'); x.fillRect(Math.round(h[0] - 1), Math.round(h[1] - 3), 5, 6);
        x.fillStyle = w === 'golden_abacus' ? '#8a5a20' : '#f0e8d0'; x.fillRect(Math.round(h[0]), Math.round(h[1] - 2), 3, 4); break;
    }
    return null;
  }

  // ---------------- character ----------------
  function solve(look, p) {
    var dw = look.race === 'dwarf', TH = dw ? 3 : 5, SH = dw ? 3 : 5, TOR = dw ? 8 : 9, UA = dw ? 3 : 4, FA = dw ? 3 : 4;
    var j = {}, up = [Math.sin(p.lean * D), -Math.cos(p.lean * D)];
    j.hip = [0, 0]; j.neck = [up[0] * TOR, up[1] * TOR]; j.sho = [j.neck[0] - up[0], j.neck[1] - up[1]];
    var ht = (p.lean + p.tilt) * D; j.head = [j.neck[0] + Math.sin(ht) * 4.5, j.neck[1] - Math.cos(ht) * 4.5];
    function limb(o, a1, a2, l1, l2) { var d1 = dir(a1), k = [o[0] + d1[0] * l1, o[1] + d1[1] * l1], d2 = dir(a1 + a2); return [k, [k[0] + d2[0] * l2, k[1] + d2[1] * l2]]; }
    var aB = limb(j.sho, p.aB + p.lean, p.eB, UA, FA), aF = limb(j.sho, p.aF + p.lean, p.eF, UA, FA);
    var lB = limb(j.hip, p.hB, p.kB, TH, SH), lF = limb(j.hip, p.hF, p.kF, TH, SH);
    j.elB = aB[0]; j.haB = aB[1]; j.elF = aF[0]; j.haF = aF[1]; j.knB = lB[0]; j.anB = lB[1]; j.knF = lF[0]; j.anF = lF[1];
    j.fa = p.aF + p.lean + p.eF; // near forearm world angle
    if (p.rot) { // whole-body rotation around the belly (rolls, falls)
      var c = [up[0] * 4, up[1] * 4], cr = Math.cos(p.rot * D), sr = Math.sin(p.rot * D);
      for (var k in j) if (j[k] && j[k].length === 2) { var dx = j[k][0] - c[0], dy = j[k][1] - c[1]; j[k] = [c[0] + dx * cr - dy * sr, c[1] + dx * sr + dy * cr]; }
    }
    // place on the ground: lowest body point touches the floor unless airborne
    var low = -1e9;
    ['anB', 'anF', 'knB', 'knF', 'haB', 'haF', 'hip'].forEach(function (k) { low = Math.max(low, j[k][1] + 1); });
    low = Math.max(low, j.head[1] + 4);
    var oy = p.air ? FY - 1 - (TH + SH) - 3 : FY - 1 - low;
    var ox = FX + p.slide;
    for (var n in j) if (j[n] && j[n].length === 2) j[n] = [j[n][0] + ox, j[n][1] + oy + p.dy];
    j.rotd = p.rot;
    return j;
  }
  function draw(look, p) {
    var c = document.createElement('canvas'); c.width = CW; c.height = CH;
    var x = c.getContext('2d'), sh = S().shade, j = solve(look, p);
    var dw = look.race === 'dwarf', mer = look.race === 'merfolk';
    var cl = look.cloth, clL = sh(cl, 0.22), clD = sh(cl, -0.3), pants = look.cloth2 || sh(cl, -0.38), pantsD = sh(pants, -0.25);
    var skin = look.skin, skinD = sh(skin, -0.22), boot = look.boot || '#3a2a22', bootD = sh(boot, -0.3), hair = look.hair;
    // wings (skyfolk) and cape behind the body
    if (look.race === 'skyfolk') for (var f = 0; f < 4; f++) seg(x, j.sho, [j.sho[0] - 3 - f * 1.6, j.sho[1] - 6 + f * 2.2 - p.wing * 3], 2, f % 2 ? '#e8f0ff' : '#ffffff');
    if (look.cape) {
      var fl = p.cape, len = 10;
      for (var r = 0; r <= len; r++) { var t = r / len, px = j.sho[0] - 1 - t * (2 + 5 * fl) - (r > 6 ? (r - 6) * 0.5 * fl : 0), py = j.sho[1] + t * (len - 3 * Math.max(0, -fl)) - t * t * 3 * Math.max(0, fl); x.fillStyle = r === len ? sh(look.cape, -0.25) : look.cape; x.fillRect(Math.round(px - 1), Math.round(py), 3, 1); }
    }
    // far arm & leg (darker for depth)
    seg(x, j.sho, j.elB, 3, clD); seg(x, j.elB, j.haB, 2, clD); dot(x, j.haB, 2, 2, skinD);
    if (mer) {
      var sw = p.tail;
      seg(x, j.hip, [j.hip[0] - 2, j.hip[1] + 5], 4, '#3fa0a0'); seg(x, [j.hip[0] - 2, j.hip[1] + 5], [j.hip[0] + 1 + sw, j.hip[1] + 9], 3, '#2f8f8f');
      seg(x, [j.hip[0] + sw, j.hip[1] + 10], [j.hip[0] + 4 + sw, j.hip[1] + 10], 2, '#5fc0b0');
    } else {
      seg(x, j.hip, j.knB, 3, pantsD); seg(x, j.knB, j.anB, 3, pantsD); seg(x, j.anB, [j.anB[0] + 2, j.anB[1]], 2, bootD);
      seg(x, j.hip, j.knF, 3, pants); seg(x, j.knF, j.anF, 3, pants); seg(x, j.anF, [j.anF[0] + 2, j.anF[1]], 2, boot);
      dot(x, [j.knF[0] + 0.5, j.knF[1]], 1, 1, S().shade(pants, 0.15));
    }
    // robe skirt over the thighs
    if (look.robe && !j.rotd) for (var rr = 0; rr <= 6; rr++) { var hw = 3 + rr * 0.45; x.fillStyle = rr === 6 ? clD : rr === 0 ? clL : cl; x.fillRect(Math.round(j.hip[0] - hw), Math.round(j.hip[1] - 1 + rr), Math.round(hw * 2) + 1, 1); }
    // torso: crisp rows along the lean, light from above, belt
    var tw = dw ? 5 : 4, rows = 12;
    for (var k2 = 0; k2 <= rows; k2++) {
      var tt = k2 / rows, cxp = j.neck[0] + (j.hip[0] - j.neck[0]) * tt, cyp = j.neck[1] + (j.hip[1] - j.neck[1]) * tt, half = tw - tt * 1.2;
      x.fillStyle = tt < 0.18 ? clL : tt > 0.86 ? (look.belt || sh(cl, -0.5)) : cl;
      x.fillRect(Math.round(cxp - half), Math.round(cyp), Math.round(half * 2), 1);
      x.fillStyle = clD; x.fillRect(Math.round(cxp - half), Math.round(cyp), 1, 1);
    }
    if (look.trim) seg(x, [j.neck[0] + 1, j.neck[1] + 1], [j.hip[0] + 1, j.hip[1] - 2], 1, look.trim);
    // head
    var hc = j.head, fwd = j.rotd ? Math.cos(j.rotd * D) : 1;
    disc(x, hc, 4, skin);
    dot(x, [hc[0] - 1, hc[1] + 3], 4, 1, skinD); // jaw shadow
    if (!p.lie) { dot(x, [hc[0] + 2 * fwd, hc[1] + 0.5], 1, 2, '#1a1020'); dot(x, [hc[0] + 3 * fwd, hc[1] + 2], 1, 1, sh(skin, -0.12)); }
    if (look.hood) { for (var hy = -5; hy <= 3; hy++) { var hw2 = Math.round(Math.sqrt(Math.max(0, 25 - hy * hy))); x.fillStyle = hy < -3 ? sh(look.hood, 0.2) : look.hood; x.fillRect(Math.round(hc[0] - hw2 - 1), Math.round(hc[1] + hy), hy < -1 ? hw2 * 2 + 2 : hw2 + 1, 1); } }
    else if (look.helm) { for (var my = -5; my <= 0; my++) { var mw = Math.round(Math.sqrt(Math.max(0, 22 - my * my))); x.fillStyle = my === -5 ? sh(look.helm, 0.35) : look.helm; x.fillRect(Math.round(hc[0] - mw), Math.round(hc[1] + my), mw * 2 + 1, 1); } dot(x, [hc[0] + 1, hc[1] + 1], 6, 1, sh(look.helm, -0.45)); dot(x, [hc[0] - 3, hc[1] + 2], 2, 3, look.helm); }
    else {
      for (var yy = -5; yy <= 1; yy++) { var hw3 = Math.round(Math.sqrt(Math.max(0, 22 - yy * yy))); x.fillStyle = yy === -5 ? sh(hair, 0.25) : hair; x.fillRect(Math.round(hc[0] - hw3), Math.round(hc[1] + yy), yy < -1 ? hw3 * 2 + 1 : hw3, 1); }
      if (look.long) seg(x, [hc[0] - 3, hc[1]], [hc[0] - 4, hc[1] + 6], 2, hair);
      dot(x, [hc[0] + 2, hc[1] - 2], 2, 1, hair); // bangs
    }
    if (look.hat) { for (var a2 = 0; a2 < 7; a2++) { var hw4 = a2 === 0 ? 12 : 10 - a2 * 1.4; x.fillStyle = a2 === 0 ? sh(look.hat, -0.25) : look.hat; x.fillRect(Math.round(hc[0] - hw4 / 2 - a2 * 0.6), Math.round(hc[1] - 4 - a2), Math.max(1, Math.round(hw4)), 1); } dot(x, [hc[0] - 4, hc[1] - 11], 2, 2, sh(look.hat, 0.3)); }
    if (look.band) dot(x, [hc[0], hc[1] - 2], 9, 1, look.band);
    if (look.halo) { x.fillStyle = '#ffe880'; x.fillRect(Math.round(hc[0] - 3), Math.round(hc[1] - 8), 7, 1); }
    if (look.beard || dw) for (var by = 1; by <= 4; by++) dot(x, [hc[0] + 1, hc[1] + 2 + by], 6 - by, 1, by === 4 ? sh(hair, -0.2) : hair);
    if (look.ears) dot(x, [hc[0] - 1, hc[1] - 1], 1, 3, skin);
    // shield on the far arm, in front of the torso
    var shield = look.shield || look.weapon === 'shield';
    if (shield) {
      var sp = p.shieldUp ? [j.haB[0] + 3, j.haB[1] - 2] : [j.haB[0] + 1, j.haB[1] - 1];
      x.fillStyle = sh(look.shieldCol || '#8a9bb5', -0.35); x.fillRect(Math.round(sp[0] - 3), Math.round(sp[1] - 5), 6, 9);
      x.fillStyle = look.shieldCol || '#8a9bb5'; x.fillRect(Math.round(sp[0] - 2), Math.round(sp[1] - 4), 4, 7);
      x.fillStyle = '#f0e0a0'; x.fillRect(Math.round(sp[0] - 1), Math.round(sp[1] - 2), 2, 2);
    }
    // near arm
    seg(x, j.sho, j.elF, 3, cl); seg(x, j.elF, j.haF, 2, cl); dot(x, [j.sho[0], j.sho[1]], 3, 2, clL); dot(x, j.haF, 2, 2, look.gauntlet || skin);
    // weapon in the near hand
    var wp = look.weapon && look.weapon !== 'shield' ? look.weapon : null, bowEnds = null, wAng = p.w;
    if (wp) {
      if (wAng == null) wAng = UPRIGHT[wp] ? 160 : j.fa + 35; // upright weapons lean forward so the orb/tip clears the face
      if (wp === 'bow') wAng = 90; // bow limbs always stand vertical in front of the hand
      bowEnds = drawWeapon(x, wp, j.haF, wAng, look);
      if (wp === 'bow' && bowEnds) { var pull = p.bow ? j.haB : null; seg(x, bowEnds.top, pull || bowEnds.bot, 1, '#e8e8d8'); if (pull) { seg(x, pull, bowEnds.bot, 1, '#e8e8d8'); seg(x, pull, [pull[0] + 12, pull[1]], 1, '#c8a060'); dot(x, [pull[0] + 12, pull[1]], 2, 1, STEEL); } }
    }
    if (look.spirit) { x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(160,255,200,0.35)'; x.fillRect(0, 0, CW, CH); x.globalCompositeOperation = 'source-over'; }
    S().outline(c);
    // effects after the outline: smear arcs, speed lines, casting sparks
    if (p.smear && wp) smear(x, p.smear, j, wp, wAng);
    else if (p.smear === 'fist' || p.smear === 'fistB') { var hd = p.smear === 'fist' ? j.haF : j.haB; for (var q = 0; q < 3; q++) { x.fillStyle = 'rgba(255,255,255,' + (0.8 - q * 0.25) + ')'; x.fillRect(Math.round(hd[0] - 3 - q * 2), Math.round(hd[1] - 1 + (q - 1) * 2), 3, 1); } }
    if (p.glow) { var gc = look.orb || '#9fd8ff'; x.fillStyle = gc; var gh = wp && /staff|sundial|fork|brush/.test(wp) ? wpt(j.haF, wAng, weaponLen(wp) - 1, 0) : j.haF; for (var g = 0; g < 4 + p.glow * 3; g++) { var ga = g * 2.4 + p.glow, gr = 2 + (g % 3) + p.glow; x.globalAlpha = 0.5 + 0.5 * ((g + p.glow) % 2); x.fillRect(Math.round(gh[0] + Math.cos(ga) * gr), Math.round(gh[1] + Math.sin(ga) * gr), 1, 1); } x.globalAlpha = 1; }
    return c;
  }
  function smear(x, sm, j, wp, wAng) {
    if (sm === 'line' || sm === 'arrow') { var tip = wpt(j.haF, wAng, weaponLen(wp), 0); for (var i = 1; i < 10; i++) { x.fillStyle = 'rgba(255,255,255,' + (0.7 - i * 0.07) + ')'; x.fillRect(Math.round(tip[0] - i * 1.6), Math.round(tip[1] + (i % 3 === 0 ? 1 : 0)), 2, 1); } return; }
    if (sm === 'burst') { var hh = j.haF; for (var b = 0; b < 8; b++) { var a = b / 8 * Math.PI * 2; x.fillStyle = 'rgba(200,240,255,0.8)'; x.fillRect(Math.round(hh[0] + 6 + Math.cos(a) * 4), Math.round(hh[1] + Math.sin(a) * 4), 1, 1); } return; }
    // arc between two weapon angles, pivoting at the shoulder; three fading bands
    var r0 = Math.sqrt(Math.pow(j.haF[0] - j.sho[0], 2) + Math.pow(j.haF[1] - j.sho[1], 2)) + weaponLen(wp) - 1;
    var a0 = sm[0], a1 = sm[1], st = a1 > a0 ? 4 : -4;
    for (var band = 0; band < 3; band++) {
      var rr = r0 - band * 2.2;
      for (var a2 = a0; st > 0 ? a2 <= a1 : a2 >= a1; a2 += st) {
        var tt = (a2 - a0) / (a1 - a0), d = dir(a2);
        x.fillStyle = 'rgba(255,255,255,' + ((0.15 + 0.75 * tt) * (1 - band * 0.3)).toFixed(2) + ')';
        x.fillRect(Math.round(j.sho[0] + d[0] * rr), Math.round(j.sho[1] + d[1] * rr), 2, 2);
      }
    }
  }

  // ---------------- public ----------------
  function frame(look, anim, idx) {
    var A = ANIM[anim] || ANIM.idle, n = A.frames.length, i = ((idx % n) + n) % n;
    var key = anim + i + '|' + JSON.stringify(look);
    return cache[key] || (cache[key] = draw(look, A.frames[i]));
  }
  // frame index for an animation `t` seconds after it started (one-shot animations clamp on the last frame)
  function index(anim, t, dur) {
    var A = ANIM[anim] || ANIM.idle, n = A.frames.length;
    if (dur) return Math.min(n - 1, Math.max(0, Math.floor(t / dur * n)));
    var i = Math.floor(t * A.fps);
    return A.loop ? i % n : Math.min(n - 1, i);
  }
  return { frame: frame, index: index, attackAnim: attackAnim, weapon: drawWeapon, ANIM: ANIM, CW: CW, CH: CH, FX: FX, FY: FY };
})();
