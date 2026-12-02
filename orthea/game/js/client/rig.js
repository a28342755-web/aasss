// Skeletal pixel rig for humanoids (players, NPCs, humanoid monsters) at 24 px/m. Poses are keyframes of joint angles
// (lean, shoulder/elbow, hip/knee, weapon) sampled with easing into many frames, rasterised pixel by pixel with face,
// cloth folds, armour plates and a rim light, then cached. Capes, long hair and scarves are left to the renderer's cloth
// simulation (joint anchors are exported). Facing right; the caller mirrors.
var O = globalThis.O || (globalThis.O = {});

O.rig = (function () {
  var K = 1.5, CW = 96, CH = 80, FX = 40, FY = 74; // scale vs. the 16 px rig, canvas, foot anchor (feet bottom row = FY - 1)
  var D = Math.PI / 180, cache = {}, jcache = {};
  function dir(a) { return [Math.sin(a * D), Math.cos(a * D)]; } // 0 = down, 90 = forward, 180 = up
  function S() { return O.sprites; }

  // ---------------- poses & animations ----------------
  var BASE = { lean: 0, tilt: 0, aB: -8, eB: 12, aF: 8, eF: 12, hB: -4, kB: 0, hF: 4, kF: 0, w: null, rot: 0, air: 0, dy: 0, slide: 0,
    smear: null, glow: 0, bow: 0, tail: 0, wing: 0, shieldUp: 0, lie: 0, blink: 0 };
  function P(o) { var p = {}, k; for (k in BASE) p[k] = BASE[k]; for (k in o) p[k] = o[k]; return p; }
  function cyc(n, fn) { var out = []; for (var i = 0; i < n; i++) out.push(P(fn(i / n * Math.PI * 2, i))); return out; }
  function lerp(a, b, t) { var p = {}; for (var k in BASE) { var va = a[k], vb = b[k]; p[k] = typeof va === 'number' && typeof vb === 'number' ? va + (vb - va) * t : (t < 0.5 ? va : vb); } return p; }
  function ease(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
  // keyframes [[time 0..1, pose, swing?]] sampled into n frames; frames inside a swing segment carry a smear arc
  function keys(n, ks) {
    var out = [];
    for (var i = 0; i < n; i++) {
      var t = i / (n - 1), j = 0;
      while (j < ks.length - 2 && t > ks[j + 1][0]) j++;
      var a = ks[j], b = ks[j + 1], lt = Math.max(0, Math.min(1, (t - a[0]) / Math.max(1e-6, b[0] - a[0])));
      var p = lerp(P(a[1]), P(b[1]), b[2] ? lt : ease(lt));
      p.smear = null;
      if (b[2] === 'arc' && lt > 0.05 && a[1].w != null) p.smear = [a[1].w, p.w];
      else if (b[2] && b[2] !== 'arc' && lt > 0.3) p.smear = b[2];
      if (b[1].glow && lt > 0.5) p.glow = b[1].glow;
      out.push(p);
    }
    return out;
  }
  var ANIM = {
    idle: { fps: 6, loop: true, frames: cyc(8, function (p, i) { var b = Math.sin(p); return { dy: b > 0.3 ? 1 : 0, aF: 8 + b * 3, aB: -8 - b * 3, eF: 14 + b * 4, eB: 12 + b * 2, tilt: b * 2, wing: b * 0.3, tail: b, blink: i === 5 ? 1 : 0 }; }) },
    walk: { fps: 16, loop: true, frames: cyc(12, function (p) { var s = Math.sin(p), c = Math.cos(p);
      return { lean: 7, hF: 30 * s, kF: -50 * Math.max(0, c), hB: -30 * s, kB: -50 * Math.max(0, -c), aF: -26 * s, eF: 20 + 16 * Math.max(0, s), aB: 26 * s, eB: 20 + 16 * Math.max(0, -s),
        dy: Math.abs(c) > 0.7 ? 0 : 1, tail: s * 2, wing: s * 0.5 }; }) },
    jump: { fps: 1, loop: true, frames: [P({ air: 1, lean: 6, hF: 45, kF: -85, hB: -5, kB: -60, aF: 150, eF: -10, aB: 130, eB: -10, wing: 1 })] },
    fall: { fps: 1, loop: true, frames: [P({ air: 1, lean: -4, hF: 18, kF: -15, hB: -22, kB: -25, aF: 110, eF: 10, aB: 70, eB: 10, wing: -0.6 })] },
    atk_slash: { fps: 20, loop: false, frames: keys(7, [
      [0, { lean: 0, aF: 30, eF: 30, w: 60, aB: -10, eB: 20, hF: 6, hB: -6 }],
      [0.3, { lean: -10, aF: 168, eF: 18, w: 210, aB: -30, eB: 30, hF: 10, hB: -16 }],
      [0.55, { lean: 14, aF: 70, eF: 4, w: 55, aB: -45, eB: 24, hF: 28, kF: -14, hB: -28, kB: -4 }, 'arc'],
      [1, { lean: 5, aF: 40, eF: 25, w: 75, aB: -20, eB: 20, hF: 16, hB: -16 }]]) },
    atk_thrust: { fps: 20, loop: false, frames: keys(7, [
      [0, { aF: 50, eF: 40, w: 95, hF: 8, hB: -8 }],
      [0.35, { lean: -8, aF: 70, eF: 75, w: 92, aB: -20, eB: 40, hF: 14, hB: -14, slide: -3 }],
      [0.6, { lean: 15, aF: 92, eF: 0, w: 90, aB: -40, eB: 20, hF: 30, kF: -8, hB: -30, slide: 2 }, 'line'],
      [1, { lean: 4, aF: 70, eF: 40, w: 95, hF: 14, hB: -14 }]]) },
    atk_smash: { fps: 18, loop: false, frames: keys(7, [
      [0, { aF: 40, eF: 20, w: 80, aB: 30, eB: 20, hF: 6, hB: -6 }],
      [0.35, { lean: -14, aF: 192, eF: 0, w: 198, aB: 172, eB: 10, hF: 8, hB: -12, dy: -1 }],
      [0.6, { lean: 24, aF: 60, eF: 0, w: 65, aB: 60, eB: 10, hF: 34, kF: -48, hB: -30, kB: -48 }, 'arc'],
      [1, { lean: 10, aF: 50, eF: 20, w: 80, aB: 40, eB: 20, hF: 20, kF: -20, hB: -20, kB: -20 }]]) },
    atk_shoot: { fps: 16, loop: false, frames: keys(7, [
      [0, { aF: 60, eF: 10, aB: 20, eB: 30, bow: 0, hF: 10, hB: -10 }],
      [0.4, { aF: 90, eF: 0, aB: 82, eB: 150, bow: 1, lean: -4, hF: 12, hB: -12 }],
      [0.55, { aF: 90, eF: 0, aB: 40, eB: 60, bow: 0, lean: 3, hF: 12, hB: -12 }, 'arrow'],
      [1, { aF: 75, eF: 10, aB: 10, eB: 30, bow: 0, hF: 10, hB: -10 }]]) },
    atk_cast: { fps: 16, loop: false, frames: keys(7, [
      [0, { aF: 40, eF: 30, w: 150, aB: 10, eB: 20 }],
      [0.35, { aF: 155, eF: -10, w: 178, aB: 125, eB: 20, glow: 1, lean: -5 }],
      [0.6, { aF: 100, eF: 0, w: 100, aB: 60, eB: 20, glow: 2, lean: 10, hF: 18, hB: -18 }, 'burst'],
      [1, { aF: 60, eF: 20, w: 80, aB: 10, eB: 15, lean: 2 }]]) },
    atk_punch: { fps: 22, loop: false, frames: keys(7, [
      [0, { aF: 30, eF: 90, aB: 25, eB: 100, hF: 10, hB: -10 }],
      [0.3, { aF: 40, eF: 105, aB: 30, eB: 115, lean: -6, hF: 14, hB: -14 }],
      [0.5, { aF: 92, eF: 0, aB: 20, eB: 110, lean: 13, hF: 24, kF: -10, hB: -24 }, 'fist'],
      [0.75, { aF: 40, eF: 100, aB: 92, eB: 0, lean: 14, hF: 24, kF: -10, hB: -24 }, 'fistB'],
      [1, { aF: 30, eF: 60, aB: 20, eB: 60, lean: 4, hF: 12, hB: -12 }]]) },
    cast: { fps: 8, loop: true, frames: cyc(4, function (p) { var s = Math.sin(p); return { aF: 140 + s * 4, eF: -10, aB: 125 - s * 4, eB: -5, glow: 1 + (s > 0 ? 1 : 0), lean: -3, w: 168, dy: s > 0.5 ? -1 : 0 }; }) },
    hurt: { fps: 12, loop: false, frames: keys(3, [[0, { lean: -18, tilt: -16, aF: 145, eF: 30, aB: 35, eB: 50, hF: -6, hB: -26, kB: -12 }], [1, { lean: -6, tilt: -4, aF: 60, eF: 30, aB: 0, eB: 30, hF: 4, hB: -12 }]]) },
    dodge: { fps: 28, loop: false, frames: cyc(8, function (p) { return { rot: p / Math.PI * 180, lean: 30, hF: 80, kF: -130, hB: 60, kB: -130, aF: 60, eF: 80, aB: 40, eB: 80 }; }) },
    guard: { fps: 1, loop: true, frames: [P({ lean: -4, aF: 75, eF: 70, w: 170, aB: 70, eB: 40, hF: 18, kF: -25, hB: -18, kB: -25, shieldUp: 1 })] },
    climb: { fps: 8, loop: true, frames: cyc(6, function (p) { var s = Math.sin(p); return { aF: 150 + 25 * s, eF: -10, aB: 150 - 25 * s, eB: -10, hF: 30 + 25 * s, kF: -60, hB: 30 - 25 * s, kB: -60 }; }) },
    dead: { fps: 10, loop: false, frames: keys(6, [[0, { lean: 10, tilt: -10, aF: 120, eF: 30, aB: 40, eB: 30, hF: 0, hB: -20 }], [0.35, { lean: 28, hF: 85, kF: -120, hB: 40, kB: -110, aF: 30, eF: 20, aB: 10, eB: 20 }],
      [0.7, { rot: -55, lean: 10, aF: 120, aB: 100, hF: 10, hB: -10 }], [1, { rot: -90, lean: 0, aF: 160, aB: 150, hF: 5, hB: -5, eF: 10, eB: 10, lie: 1 }]]) }
  };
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
  // limb with a lit upper edge and a shaded lower edge (reads as a cylinder)
  function limb(x, a, b, th, col, lightCol, darkCol) {
    seg(x, a, b, th, col);
    var dx = b[0] - a[0], dy = b[1] - a[1], l = Math.sqrt(dx * dx + dy * dy) || 1, nx = -dy / l, ny = dx / l; if (ny > 0) { nx = -nx; ny = -ny; }
    var o = th / 2 - 0.5;
    seg(x, [a[0] + nx * o, a[1] + ny * o], [b[0] + nx * o, b[1] + ny * o], 1, lightCol);
    seg(x, [a[0] - nx * o, a[1] - ny * o], [b[0] - nx * o, b[1] - ny * o], 1, darkCol);
  }
  function dot(x, p, w, h, col) { x.fillStyle = col; x.fillRect(Math.round(p[0] - w / 2), Math.round(p[1] - h / 2), w, h); }
  function disc(x, c, r, col) { x.fillStyle = col; for (var y = -r; y <= r; y++) { var w = Math.round(Math.sqrt(Math.max(0, r * r - y * y))); x.fillRect(Math.round(c[0] - w), Math.round(c[1] + y), w * 2 + 1, 1); } }

  // ---------------- weapons (local axis: along = a, perpendicular = b, +b = blade edge side); lengths in 16 px units ----------------
  var WK = K; // weapon scale: K on characters, 1 for 14 px item icons
  function wpt(h, ang, a, b) { var u = dir(ang); a *= WK; b *= WK; return [h[0] + u[0] * a + u[1] * b, h[1] + u[1] * a - u[0] * b]; }
  var STEEL = '#e4eaf4', STEEL_M = '#b8c2d4', STEEL_D = '#7a849a', WOOD = '#8a5a30', WOOD_D = '#5a3a1e', GOLD = '#f0c860', BRASS = '#c89a40';
  function weaponLen(w) { return ({ spear: 19, aeolus_vane: 19, morpheus_net: 18, staff: 15, solarium_sundial: 15, prism_fork: 13, iris_brush: 13, axe: 12, goliath_hammer: 12, wreck_anchor: 12, atlantis_key: 11, ceres_scythe: 15, dagger: 7, red_hwatu: 6 }[w] || 13) * K; }
  function drawWeapon(x, w, h, ang, look, k) {
    WK = k || K;
    var Q = function (a, b) { return wpt(h, ang, a, b); };
    switch (w) {
      case 'sword': case 'pixel_cutter': {
        var blade = w === 'pixel_cutter' ? '#9ffff0' : STEEL, edge = w === 'pixel_cutter' ? '#40ffd0' : STEEL_D;
        seg(x, Q(-2.2, 0), Q(0, 0), 3, '#5a3a20'); dot(x, Q(-2.8, 0), 3, 3, GOLD);
        seg(x, Q(0.9, -2.4), Q(0.9, 2.4), 2, w === 'pixel_cutter' ? '#40ffd0' : GOLD); dot(x, Q(0.9, 0), 2, 2, '#ff5060');
        seg(x, Q(2, 0), Q(12, 0), 3, blade); seg(x, Q(2, -0.9), Q(11.5, -0.9), 1, edge); seg(x, Q(2.5, 0.9), Q(11.2, 0.9), 1, '#ffffff');
        seg(x, Q(2.5, 0), Q(9, 0), 1, STEEL_M); dot(x, Q(12.8, 0), 2, 2, blade); break;
      }
      case 'dagger': seg(x, Q(-1.5, 0), Q(0, 0), 3, '#5a3a20'); seg(x, Q(0.6, -1.2), Q(0.6, 1.2), 1, GOLD); seg(x, Q(1, 0), Q(6, 0), 3, STEEL); seg(x, Q(1.5, 0.8), Q(5.5, 0.8), 1, '#ffffff'); dot(x, Q(7, 0), 1, 1, '#ffffff'); break;
      case 'red_hwatu': seg(x, Q(0, -1), Q(5, -1), 4, '#d02020'); seg(x, Q(1, 1), Q(5, 1), 3, '#f0e0c0'); dot(x, Q(3, 1), 2, 2, '#202020'); break;
      case 'axe': seg(x, Q(-2, 0), Q(11, 0), 3, WOOD); seg(x, Q(-2, -0.7), Q(11, -0.7), 1, WOOD_D);
        seg(x, Q(7.5, 1), Q(7.5, 5), 3, STEEL_D); seg(x, Q(9.5, 1), Q(9.5, 6.2), 3, STEEL_M); seg(x, Q(11, 1.5), Q(11, 6.5), 2, STEEL); seg(x, Q(8.5, 6.5), Q(11.5, 6.5), 1, '#ffffff'); break;
      case 'goliath_hammer': case 'shield':
        seg(x, Q(-2, 0), Q(9, 0), 3, WOOD); seg(x, Q(9.5, -3.4), Q(9.5, 3.4), 6, w === 'goliath_hammer' ? '#c8a050' : STEEL_D); seg(x, Q(8.4, -3.4), Q(8.4, 3.4), 1, '#fff0c0'); seg(x, Q(10.8, -3.4), Q(10.8, 3.4), 1, '#6a4a20'); break;
      case 'wreck_anchor': seg(x, Q(-2, 0), Q(10, 0), 3, '#5a6a7a'); seg(x, Q(2, -3), Q(2, 3), 2, '#5a6a7a'); seg(x, Q(10, -4), Q(10, 4), 3, '#7a8a9a'); dot(x, Q(9, -4.5), 3, 3, '#8a9aaa'); dot(x, Q(9, 4.5), 3, 3, '#8a9aaa'); break;
      case 'atlantis_key': disc(x, Q(-2, 0), 3, BRASS); disc(x, Q(-2, 0), 1, '#3a2a10'); seg(x, Q(0, 0), Q(10, 0), 3, BRASS); seg(x, Q(8, 1), Q(8, 4), 3, GOLD); seg(x, Q(10, 1), Q(10, 3), 2, GOLD); break;
      case 'spear': case 'aeolus_vane': case 'morpheus_net':
        seg(x, Q(-6, 0), Q(15, 0), 2, w === 'aeolus_vane' ? '#e0e8f0' : WOOD); seg(x, Q(13.5, -0.6), Q(14.5, 0.6), 1, '#c03030');
        x.fillStyle = STEEL; var t0 = Q(15, -1.6), t1 = Q(19.5, 0), t2 = Q(15, 1.6); x.beginPath(); x.moveTo(t0[0], t0[1]); x.lineTo(t1[0], t1[1]); x.lineTo(t2[0], t2[1]); x.fill(); seg(x, Q(15.5, 0), Q(18.5, 0), 1, '#ffffff');
        if (w === 'morpheus_net') { seg(x, Q(12, -3), Q(17, -3), 1, '#c0b0ff'); seg(x, Q(12, -3), Q(15, 0), 1, '#c0b0ff'); }
        if (w === 'aeolus_vane') { seg(x, Q(11, 0), Q(13, -3), 1, '#ffffff'); seg(x, Q(11, 0), Q(13, 3), 1, '#ffffff'); } break;
      case 'ceres_scythe': seg(x, Q(-4, 0), Q(14, 0), 2, WOOD); seg(x, Q(14, 0), Q(12.5, 5), 3, '#c8e0b0'); seg(x, Q(12.5, 5), Q(8, 6.2), 2, '#e0ffd0'); seg(x, Q(13, 0.5), Q(9, 5.5), 1, '#ffffff'); break;
      case 'staff': case 'solarium_sundial': {
        seg(x, Q(-4, 0), Q(12, 0), 3, '#6a4422'); seg(x, Q(-4, 0.8), Q(12, 0.8), 1, '#8a6040');
        seg(x, Q(11, -2), Q(13.5, -2.4), 1, GOLD); seg(x, Q(11, 2), Q(13.5, 2.4), 1, GOLD);
        var orb = w === 'staff' ? (look.orb || '#7fd0ff') : '#ffd060'; disc(x, Q(13.8, 0), 3, S().shade(orb, -0.25)); disc(x, Q(13.6, -0.3), 2, orb); dot(x, Q(14.4, -1), 2, 2, '#ffffff'); break;
      }
      case 'prism_fork': seg(x, Q(-2, 0), Q(6, 0), 3, '#b0a0d0'); seg(x, Q(6, -2), Q(13, -2), 2, '#e0c0ff'); seg(x, Q(6, 2), Q(13, 2), 2, '#c0ffff'); seg(x, Q(6, -2), Q(6, 2), 2, '#e0c0ff'); break;
      case 'iris_brush': seg(x, Q(-2, 0), Q(10, 0), 2, '#8a6a4a'); seg(x, Q(10, 0), Q(11, 0), 3, '#ff6060'); seg(x, Q(11.5, 0), Q(12.5, 0), 3, '#ffd060'); seg(x, Q(13, 0), Q(13.6, 0), 3, '#60c0ff'); break;
      case 'bow': {
        var top = null, bot = null;
        for (var s = -7; s <= 7; s += 0.5) { var bend = 2.6 * (1 - (s * s) / 49), p = Q(1.5 + bend, s); dot(x, p, 2, 2, Math.abs(s) < 1.5 ? '#3a2410' : (Math.round(s * 2) % 3 === 0 ? '#6a3a1a' : '#a06a3a')); if (s === -7) top = p; if (s === 7) bot = p; }
        return { top: top, bot: bot };
      }
      case 'book': case 'golden_abacus': case 'metatron_quill': case 'seraphim_baton': case 'siren_conch':
        if (w === 'metatron_quill') { seg(x, Q(0, 0), Q(10, 0), 1, '#f0f0ff'); seg(x, Q(3, 1), Q(10, 2), 2, '#ffffff'); seg(x, Q(3, -1), Q(9, -2), 2, GOLD); break; }
        if (w === 'seraphim_baton') { seg(x, Q(-1, 0), Q(9, 0), 2, '#ffffff'); dot(x, Q(10, 0), 3, 3, GOLD); break; }
        if (w === 'siren_conch') { disc(x, h, 3, '#f0c8c0'); dot(x, [h[0] + 3, h[1] - 1], 3, 3, '#ffe8e0'); dot(x, [h[0] - 1, h[1] + 1], 2, 1, '#c89088'); break; }
        var bc = w === 'golden_abacus' ? GOLD : (look.book || '#7a3a2a');
        x.fillStyle = S().shade(bc, -0.3); x.fillRect(Math.round(h[0] - 2), Math.round(h[1] - 5), 8, 9);
        x.fillStyle = bc; x.fillRect(Math.round(h[0] - 1), Math.round(h[1] - 5), 7, 8);
        x.fillStyle = w === 'golden_abacus' ? '#8a5a20' : '#f0e8d0'; x.fillRect(Math.round(h[0]), Math.round(h[1] - 4), 5, 6);
        x.fillStyle = GOLD; x.fillRect(Math.round(h[0] + 5), Math.round(h[1] - 2), 1, 2); break;
    }
    return null;
  }

  // ---------------- skeleton ----------------
  function solve(look, p) {
    var dw = look.race === 'dwarf', TH = (dw ? 3.5 : 5.2) * K, SH = (dw ? 3.5 : 5) * K, TOR = (dw ? 7.5 : 8.8) * K, UA = (dw ? 3.4 : 4.1) * K, FA = (dw ? 3.4 : 4.1) * K;
    var j = {}, up = [Math.sin(p.lean * D), -Math.cos(p.lean * D)];
    j.hip = [0, 0]; j.neck = [up[0] * TOR, up[1] * TOR]; j.sho = [j.neck[0] - up[0] * 1.5, j.neck[1] - up[1] * 1.5];
    var ht = (p.lean + p.tilt) * D; j.head = [j.neck[0] + Math.sin(ht) * 6.8, j.neck[1] - Math.cos(ht) * 6.8];
    function chain(o, a1, a2, l1, l2) { var d1 = dir(a1), k = [o[0] + d1[0] * l1, o[1] + d1[1] * l1], d2 = dir(a1 + a2); return [k, [k[0] + d2[0] * l2, k[1] + d2[1] * l2]]; }
    var aB = chain(j.sho, p.aB + p.lean, p.eB, UA, FA), aF = chain(j.sho, p.aF + p.lean, p.eF, UA, FA);
    var lB = chain(j.hip, p.hB, p.kB, TH, SH), lF = chain(j.hip, p.hF, p.kF, TH, SH);
    j.elB = aB[0]; j.haB = aB[1]; j.elF = aF[0]; j.haF = aF[1]; j.knB = lB[0]; j.anB = lB[1]; j.knF = lF[0]; j.anF = lF[1];
    j.fa = p.aF + p.lean + p.eF;
    if (p.rot) {
      var c = [up[0] * 6, up[1] * 6], cr = Math.cos(p.rot * D), sr = Math.sin(p.rot * D);
      for (var k in j) if (j[k] && j[k].length === 2) { var dx = j[k][0] - c[0], dy = j[k][1] - c[1]; j[k] = [c[0] + dx * cr - dy * sr, c[1] + dx * sr + dy * cr]; }
    }
    var low = -1e9;
    ['anB', 'anF', 'knB', 'knF', 'haB', 'haF', 'hip'].forEach(function (k) { low = Math.max(low, j[k][1] + 1.5); });
    low = Math.max(low, j.head[1] + 6);
    var oy = p.air ? FY - 1 - (TH + SH) - 4 : FY - 1 - low, ox = FX + p.slide;
    for (var n in j) if (j[n] && j[n].length === 2) j[n] = [j[n][0] + ox, j[n][1] + oy + p.dy];
    j.rotd = p.rot; j.lean = p.lean;
    return j;
  }

  // ---------------- character ----------------
  function draw(look, p) {
    var c = document.createElement('canvas'); c.width = CW; c.height = CH;
    var x = c.getContext('2d'), sh = S().shade, j = solve(look, p);
    var dw = look.race === 'dwarf', mer = look.race === 'merfolk', armored = look.armor;
    var cl = look.cloth, clL = sh(cl, 0.24), clD = sh(cl, -0.3), clDD = sh(cl, -0.45), pants = look.cloth2 || sh(cl, -0.38), pantsL = sh(pants, 0.18), pantsD = sh(pants, -0.28);
    var skin = look.skin, skinL = sh(skin, 0.15), skinD = sh(skin, -0.22), boot = look.boot || '#3a2a22', bootL = sh(boot, 0.25), bootD = sh(boot, -0.3), hair = look.hair, hairL = sh(hair, 0.3), hairD = sh(hair, -0.3);
    var fwd = j.rotd ? Math.cos(j.rotd * D) : 1;
    // wings behind everything (skyfolk)
    if (look.race === 'skyfolk') for (var f = 0; f < 5; f++) seg(x, j.sho, [j.sho[0] - 4 - f * 2.4, j.sho[1] - 9 + f * 3.3 - p.wing * 4], 3, f % 2 ? '#e8f0ff' : '#ffffff');
    // far arm & leg, darker for depth
    limb(x, j.sho, j.elB, 4, clD, cl, clDD); limb(x, j.elB, j.haB, 3, clD, cl, clDD); dot(x, j.haB, 3, 3, look.gauntlet ? sh(look.gauntlet, -0.25) : skinD);
    if (mer) {
      var sw = p.tail * K;
      seg(x, j.hip, [j.hip[0] - 3, j.hip[1] + 8], 6, '#3fa0a0'); seg(x, [j.hip[0] - 3, j.hip[1] + 8], [j.hip[0] + 1.5 + sw, j.hip[1] + 14], 4, '#2f8f8f');
      seg(x, [j.hip[0] - 2, j.hip[1] + 2], [j.hip[0] - 3, j.hip[1] + 8], 1, '#7fe0d0');
      seg(x, [j.hip[0] + sw - 1, j.hip[1] + 15], [j.hip[0] + 6 + sw, j.hip[1] + 15], 3, '#5fc0b0');
    } else {
      limb(x, j.hip, j.knB, 5, pantsD, pants, sh(pants, -0.45)); limb(x, j.knB, j.anB, 4, pantsD, pants, sh(pants, -0.45));
      seg(x, j.anB, [j.anB[0] + 3.5, j.anB[1]], 3, bootD);
      limb(x, j.hip, j.knF, 5, pants, pantsL, pantsD); limb(x, j.knF, j.anF, 4, pants, pantsL, pantsD);
      seg(x, [j.anF[0], j.anF[1] - 1.5], [j.anF[0] + 0.5, j.anF[1] - 1.5], 4, boot); seg(x, j.anF, [j.anF[0] + 4, j.anF[1]], 3, boot);
      seg(x, [j.anF[0] - 1, j.anF[1] - 3], [j.anF[0] + 1.5, j.anF[1] - 3], 1, bootL); dot(x, [j.anF[0] + 2, j.anF[1] + 1.5], 6, 1, bootD);
      dot(x, [j.knF[0] + 1, j.knF[1]], 2, 2, pantsL);
    }
    // robe skirt
    if (look.robe && !j.rotd) for (var rr = 0; rr <= 9; rr++) { var hw = 4.5 + rr * 0.6; x.fillStyle = rr === 9 ? (look.trim || clDD) : rr < 2 ? clL : cl; x.fillRect(Math.round(j.hip[0] - hw), Math.round(j.hip[1] - 1 + rr), Math.round(hw * 2) + 1, 1); x.fillStyle = clD; x.fillRect(Math.round(j.hip[0] - hw), Math.round(j.hip[1] - 1 + rr), 1, 1); if (rr > 3) { x.fillRect(Math.round(j.hip[0] - 1 + (rr % 3)), Math.round(j.hip[1] - 1 + rr), 1, 1); } }
    // torso: rows along the lean with top light, back shadow, front rim, fold lines, belt + buckle
    var tw = dw ? 7.4 : 6.4, rows = 18;
    function halfW(t) { return t < 0.12 ? tw - 0.6 + t * 5 : t < 0.35 ? tw : t < 0.78 ? tw - (t - 0.35) * 4.4 : tw - 1.9 + (t - 0.78) * 3; } // shoulders, chest, waist, hips
    for (var k2 = 0; k2 <= rows; k2++) {
      var tt = k2 / rows, cxp = j.neck[0] + (j.hip[0] - j.neck[0]) * tt, cyp = j.neck[1] + (j.hip[1] - j.neck[1]) * tt, half = halfW(tt);
      var belt = tt > 0.84;
      x.fillStyle = belt ? (look.belt || sh(cl, -0.55)) : tt < 0.16 ? clL : cl; x.fillRect(Math.round(cxp - half), Math.round(cyp), Math.round(half * 2), 1);
      if (!belt) { x.fillStyle = clD; x.fillRect(Math.round(cxp - half), Math.round(cyp), 2, 1); x.fillStyle = clL; x.fillRect(Math.round(cxp + half - 1), Math.round(cyp), 1, 1); }
      if (!belt && tt > 0.3 && tt < 0.8 && k2 % 4 === 1) { x.fillStyle = clD; x.fillRect(Math.round(cxp - 1 + (k2 % 3)), Math.round(cyp), 2, 1); } // folds
      if (belt && k2 === rows - 1) { x.fillStyle = '#e8c050'; x.fillRect(Math.round(cxp + 1), Math.round(cyp - 1), 3, 3); }
    }
    if (armored && !j.rotd) { var cp = [j.neck[0] + (j.hip[0] - j.neck[0]) * 0.4, j.neck[1] + (j.hip[1] - j.neck[1]) * 0.4]; x.fillStyle = sh(armored, -0.2); x.fillRect(Math.round(cp[0] - 4), Math.round(cp[1] - 4), 9, 8); x.fillStyle = armored; x.fillRect(Math.round(cp[0] - 3), Math.round(cp[1] - 4), 7, 6); x.fillStyle = '#ffffff'; x.fillRect(Math.round(cp[0] - 2), Math.round(cp[1] - 3), 2, 1); x.fillStyle = sh(armored, -0.4); x.fillRect(Math.round(cp[0] + 3), Math.round(cp[1] + 2), 1, 1); }
    if (look.trim) seg(x, [j.neck[0] + 2, j.neck[1] + 1], [j.hip[0] + 2, j.hip[1] - 3], 1, look.trim);
    // neck
    dot(x, [j.neck[0] + 0.5, j.neck[1] - 1], 4, 3, skinD);
    // head
    var hc = j.head;
    disc(x, hc, 6, skin);
    for (var sy = 1; sy <= 5; sy++) dot(x, [hc[0] - 3.5, hc[1] + sy], 4, 1, skinD); // back cheek shade
    dot(x, [hc[0] + 1, hc[1] + 5.5], 7, 1, skinD); // jaw
    if (!p.lie) {
      var ex = hc[0] + 3 * fwd, ey = hc[1];
      if (p.blink) dot(x, [ex, ey + 1], 3, 1, '#2a1a20');
      else { dot(x, [ex, ey], 3, 3, '#ffffff'); dot(x, [ex + 0.5 * fwd, ey + 0.5], 2, 2, look.eye || '#2a1a30'); dot(x, [ex - 0.5, ey - 0.5], 1, 1, '#ffffff'); }
      dot(x, [ex - 0.5, ey - 2.5], 3, 1, hairD); // brow
      dot(x, [hc[0] + 5 * fwd, hc[1] + 1.5], 1, 2, skinL); // nose light
      dot(x, [hc[0] + 3.5 * fwd, hc[1] + 3.5], 2, 1, sh(skin, -0.35)); // mouth
      dot(x, [hc[0] - 1.5 * fwd, hc[1] + 0.5], 2, 3, skinD); // ear
    }
    if (look.hood) {
      for (var hy = -7; hy <= 5; hy++) { var hw2 = Math.round(Math.sqrt(Math.max(0, 49 - hy * hy))); x.fillStyle = hy < -5 ? sh(look.hood, 0.2) : hy > 3 ? sh(look.hood, -0.2) : look.hood; x.fillRect(Math.round(hc[0] - hw2 - 1), Math.round(hc[1] + hy), hy < -2 ? hw2 * 2 + 2 : hw2 + 2, 1); }
      seg(x, [hc[0] - 6, hc[1] - 2], [hc[0] - 7, hc[1] + 6], 2, sh(look.hood, -0.25)); dot(x, [hc[0] + 2, hc[1] - 3], 7, 1, sh(look.hood, -0.35));
    } else if (look.helm) {
      for (var my = -7; my <= 0; my++) { var mw = Math.round(Math.sqrt(Math.max(0, 46 - my * my))); x.fillStyle = my <= -6 ? sh(look.helm, 0.35) : my === -4 ? sh(look.helm, 0.15) : look.helm; x.fillRect(Math.round(hc[0] - mw), Math.round(hc[1] + my), mw * 2 + 1, 1); }
      dot(x, [hc[0] + 2.5, hc[1] + 0.5], 8, 2, sh(look.helm, -0.55)); dot(x, [hc[0] + 4.5, hc[1] + 2], 2, 4, look.helm); // visor slit, nose guard
      dot(x, [hc[0] - 4.5, hc[1] + 2], 3, 5, sh(look.helm, -0.15)); dot(x, [hc[0] - 1, hc[1] - 4], 1, 1, '#ffffff');
      if (look.plume) seg(x, [hc[0] - 1, hc[1] - 7], [hc[0] - 7, hc[1] - 10], 2, look.plume);
    } else {
      for (var yy = -7; yy <= 2; yy++) { var hw3 = Math.round(Math.sqrt(Math.max(0, 46 - yy * yy))); x.fillStyle = yy <= -6 ? hairL : hair; x.fillRect(Math.round(hc[0] - hw3), Math.round(hc[1] + yy), yy < -2 ? hw3 * 2 + 1 : hw3, 1); }
      seg(x, [hc[0] - 3, hc[1] - 6], [hc[0] + 2, hc[1] - 5], 1, hairL); // shine streak
      dot(x, [hc[0] + 3, hc[1] - 3], 3, 2, hair); dot(x, [hc[0] + 5, hc[1] - 2.5], 1, 2, hair); // bangs
      if (look.long && !look.dynHair) seg(x, [hc[0] - 4, hc[1] + 1], [hc[0] - 6, hc[1] + 9], 3, hair);
    }
    if (look.hat) {
      for (var a2 = 0; a2 < 10; a2++) { var hw4 = a2 === 0 ? 18 : 14 - a2 * 1.4; x.fillStyle = a2 === 0 ? sh(look.hat, -0.3) : a2 === 2 ? (look.trim || sh(look.hat, 0.3)) : a2 % 3 === 1 ? sh(look.hat, 0.12) : look.hat; x.fillRect(Math.round(hc[0] - hw4 / 2 - a2 * 0.7), Math.round(hc[1] - 5 - a2), Math.max(1, Math.round(hw4)), 1); }
      dot(x, [hc[0] - 7, hc[1] - 15], 3, 3, sh(look.hat, 0.25));
    }
    if (look.band) { dot(x, [hc[0], hc[1] - 3], 13, 2, look.band); dot(x, [hc[0] - 7, hc[1] - 2], 2, 2, sh(look.band, -0.2)); }
    if (look.halo) { x.fillStyle = '#fff2a0'; x.fillRect(Math.round(hc[0] - 5), Math.round(hc[1] - 12), 11, 1); x.fillRect(Math.round(hc[0] - 6), Math.round(hc[1] - 11), 1, 1); x.fillRect(Math.round(hc[0] + 6), Math.round(hc[1] - 11), 1, 1); }
    if (look.beard || dw) for (var by = 1; by <= 6; by++) dot(x, [hc[0] + 1.5, hc[1] + 3 + by], 9 - by, 1, by === 6 ? hairD : by === 1 ? hairL : hair);
    // shield on the far arm, in front of the torso
    if (look.shield || look.weapon === 'shield') {
      var sp = p.shieldUp ? [j.haB[0] + 5, j.haB[1] - 3] : [j.haB[0] + 2, j.haB[1] - 1], scol = look.shieldCol || '#8a9bb5';
      for (var syy = -8; syy <= 6; syy++) { var shw = syy < 2 ? 5 : 5 - (syy - 1); x.fillStyle = sh(scol, -0.4); x.fillRect(Math.round(sp[0] - shw - 1), Math.round(sp[1] + syy), shw * 2 + 2, 1); x.fillStyle = syy < -6 ? sh(scol, 0.3) : scol; x.fillRect(Math.round(sp[0] - shw), Math.round(sp[1] + syy), shw * 2, 1); }
      x.fillStyle = '#f0d070'; x.fillRect(Math.round(sp[0] - 1), Math.round(sp[1] - 4), 2, 7); x.fillRect(Math.round(sp[0] - 3), Math.round(sp[1] - 2), 6, 2);
    }
    // near arm (+ shoulder pad on armoured families)
    limb(x, j.sho, j.elF, 4, cl, clL, clD); limb(x, j.elF, j.haF, 3, cl, clL, clD);
    dot(x, [(j.elF[0] * 0.25 + j.haF[0] * 0.75), (j.elF[1] * 0.25 + j.haF[1] * 0.75)], 3, 2, clD); // cuff
    if (armored) { disc(x, [j.sho[0], j.sho[1] + 1], 3, armored); dot(x, [j.sho[0] - 1, j.sho[1] - 1], 2, 1, '#ffffff'); } else dot(x, [j.sho[0], j.sho[1]], 4, 2, clL);
    dot(x, j.haF, 3, 3, look.gauntlet || skin); dot(x, [j.haF[0] + 1, j.haF[1] + 1], 1, 1, look.gauntlet ? sh(look.gauntlet, -0.3) : skinD);
    // weapon in the near hand
    var wp = look.weapon && look.weapon !== 'shield' ? look.weapon : null, wAng = p.w;
    if (wp) {
      if (wAng == null) wAng = UPRIGHT[wp] ? 160 : j.fa + 35;
      if (wp === 'bow') wAng = 90;
      var ends = drawWeapon(x, wp, j.haF, wAng, look);
      if (wp === 'bow' && ends) { var pull = p.bow ? j.haB : null; seg(x, ends.top, pull || ends.bot, 1, '#f0f0e0'); if (pull) { seg(x, pull, ends.bot, 1, '#f0f0e0'); seg(x, pull, [pull[0] + 18, pull[1]], 1, '#c8a060'); dot(x, [pull[0] + 18, pull[1]], 3, 2, STEEL); dot(x, [pull[0] + 1, pull[1]], 2, 3, '#e8e0d0'); } }
    }
    if (look.spirit) { x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(160,255,200,0.35)'; x.fillRect(0, 0, CW, CH); x.globalCompositeOperation = 'source-over'; }
    S().rimLight(c);
    S().outline(c);
    // after the outline: smear arcs, speed lines, casting sparks
    if (p.smear && wp) smear(x, p.smear, j, wp, wAng);
    else if (p.smear === 'fist' || p.smear === 'fistB') { var hd = p.smear === 'fist' ? j.haF : j.haB; for (var q = 0; q < 4; q++) { x.fillStyle = 'rgba(255,255,255,' + (0.85 - q * 0.2) + ')'; x.fillRect(Math.round(hd[0] - 4 - q * 3), Math.round(hd[1] - 2 + (q - 1.5) * 2), 4, 1); } }
    if (p.glow) {
      var gc = look.orb || '#9fd8ff', gh = wp && /staff|sundial|fork|brush/.test(wp) ? wpt(j.haF, wAng, weaponLen(wp) / K - 1, 0) : j.haF;
      for (var g = 0; g < 6 + p.glow * 4; g++) { var ga = g * 2.4 + p.glow, gr = 3 + (g % 4) + p.glow * 1.5; x.globalAlpha = 0.45 + 0.55 * ((g + p.glow) % 2); x.fillStyle = g % 3 ? gc : '#ffffff'; x.fillRect(Math.round(gh[0] + Math.cos(ga) * gr), Math.round(gh[1] + Math.sin(ga) * gr), g % 4 ? 1 : 2, g % 4 ? 1 : 2); }
      x.globalAlpha = 1;
    }
    return { c: c, j: j };
  }
  function smear(x, sm, j, wp, wAng) {
    if (sm === 'line' || sm === 'arrow') { var tip = wpt(j.haF, wAng, weaponLen(wp) / K, 0); for (var i = 1; i < 14; i++) { x.fillStyle = 'rgba(255,255,255,' + (0.75 - i * 0.05).toFixed(2) + ')'; x.fillRect(Math.round(tip[0] - i * 2), Math.round(tip[1] + (i % 4 === 0 ? 1 : 0)), 3, 1); x.fillRect(Math.round(tip[0] - i * 2.2), Math.round(tip[1] - 3 + (i % 3)), 2, 1); } return; }
    if (sm === 'burst') { var hh = j.haF; for (var b = 0; b < 12; b++) { var a = b / 12 * Math.PI * 2; x.fillStyle = b % 2 ? 'rgba(200,240,255,0.85)' : 'rgba(255,255,255,0.9)'; x.fillRect(Math.round(hh[0] + 9 + Math.cos(a) * 6), Math.round(hh[1] + Math.sin(a) * 6), 2, 2); } return; }
    // crescent smear between two weapon angles, pivoting at the shoulder; bands fade toward the trailing edge
    var r0 = Math.sqrt(Math.pow(j.haF[0] - j.sho[0], 2) + Math.pow(j.haF[1] - j.sho[1], 2)) + weaponLen(wp) - 1.5;
    var a0 = sm[0], a1 = sm[1], st = a1 > a0 ? 3 : -3;
    if (Math.abs(a1 - a0) < 6) return;
    for (var band = 0; band < 4; band++) {
      var rr = r0 - band * 2.4;
      for (var a2 = a0; st > 0 ? a2 <= a1 : a2 >= a1; a2 += st) {
        var tt = (a2 - a0) / (a1 - a0), d = dir(a2);
        x.fillStyle = band === 0 ? 'rgba(255,255,255,' + (0.25 + 0.75 * tt).toFixed(2) + ')' : 'rgba(210,235,255,' + ((0.1 + 0.6 * tt) * (1 - band * 0.25)).toFixed(2) + ')';
        x.fillRect(Math.round(j.sho[0] + d[0] * rr), Math.round(j.sho[1] + d[1] * rr), 2, 2);
      }
    }
  }

  // ---------------- public ----------------
  function frame(look, anim, idx) {
    var A = ANIM[anim] || ANIM.idle, n = A.frames.length, i = ((idx % n) + n) % n;
    var key = anim + i + '|' + JSON.stringify(look);
    if (!cache[key]) { var r = draw(look, A.frames[i]); cache[key] = S().snap(r.c); jcache[key] = r.j; }
    return cache[key];
  }
  // joint anchors of a cached frame (canvas coords) for capes / hair / scarves simulated by the renderer
  function joints(look, anim, idx) {
    var A = ANIM[anim] || ANIM.idle, n = A.frames.length, i = ((idx % n) + n) % n, key = anim + i + '|' + JSON.stringify(look);
    if (!jcache[key]) frame(look, anim, idx);
    return jcache[key];
  }
  function index(anim, t, dur) {
    var A = ANIM[anim] || ANIM.idle, n = A.frames.length;
    if (dur) return Math.min(n - 1, Math.max(0, Math.floor(t / dur * n)));
    var i = Math.floor(t * A.fps);
    return A.loop ? i % n : Math.min(n - 1, i);
  }
  return { frame: frame, joints: joints, index: index, attackAnim: attackAnim, weapon: drawWeapon, ANIM: ANIM, CW: CW, CH: CH, FX: FX, FY: FY, K: K };
})();
