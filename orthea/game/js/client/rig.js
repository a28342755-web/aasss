// Skeletal pixel rig for humanoids (players, NPCs, humanoid monsters) at 24 px/m. Poses are keyframes of joint angles
// (lean, shoulder/elbow, hip/knee, weapon) sampled with easing into many frames, rasterised pixel by pixel with face,
// cloth folds, armour plates and a rim light, then cached. Capes, long hair and scarves are left to the renderer's cloth
// simulation (joint anchors are exported). Facing right; the caller mirrors.
var O = globalThis.O || (globalThis.O = {});

O.rig = (function () {
  var K = 1.5, CW = 96, CH = 80, FX = 40, FY = 74; // scale vs. the 16 px rig, canvas, foot anchor (feet bottom row = FY - 1)
  var D = Math.PI / 180, cache = {}, jcache = {}, cacheN = 0;
  function dir(a) { return [Math.sin(a * D), Math.cos(a * D)]; } // 0 = down, 90 = forward, 180 = up
  function S() { return O.sprites; }

  // ---------------- poses & animations ----------------
  var BASE = { lean: 0, tilt: 0, aB: -8, eB: 12, aF: 8, eF: 12, hB: -4, kB: 0, hF: 4, kF: 0, w: null, rot: 0, air: 0, dy: 0, slide: 0,
    smear: null, glow: 0, bow: 0, tail: 0, wing: 0, shieldUp: 0, lie: 0, blink: 0, wince: 0, open: 0, gc: null };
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
      var p = lerp(P(a[1]), P(b[1]), b[2] === 'lin' ? lt : b[2] ? 1 - Math.pow(1 - lt, 3) : ease(lt)); // strikes snap like a drawn smear frame, then the contact pose holds
      p.smear = null;
      if (b[2] === 'arc' && lt > 0.05 && a[1].w != null) p.smear = [a[1].w, p.w];
      else if (b[2] && b[2] !== 'arc' && b[2] !== 'lin' && lt > 0.3) p.smear = b[2]; // 'lin': linear segment, no smear
      if (b[1].glow && lt > 0.5) p.glow = b[1].glow;
      out.push(p);
    }
    return out;
  }
  // basic attacks follow the combat split (v2.64): windup to 25 %, strike 25-42 % (inside the 20 % active window, so the blow
  // lands when the sim applies it), follow-through inertia to 55 %, a cancel-ready pose at the cancel point c (half the
  // recovery = 72.5 %, sword / dagger 61.5 %), back in the stance by 100 %. 14 frames played over the weapon's real period.
  function atk(c, S0, W, H, sw, F, R, E) { var end = P(S0), k; for (k in E) end[k] = E[k]; return { fps: 14, loop: false, cancel: c, frames: keys(14, [[0, S0], [0.25, W], [0.42, H, sw], [0.55, F], [c, R], [1, end]]) }; }
  var CA = 0.725, CB = 0.615,
    SW = { lean: 4, aF: 42, eF: 28, w: 72, aB: -12, eB: 22, hF: 12, kF: -10, hB: -12, kB: -6 },
    DG = { lean: 12, aF: 44, eF: 74, w: 96, aB: 22, eB: 84, hF: 22, kF: -30, hB: -16, kB: -20, dy: 1 },
    AX = { lean: 6, aF: 34, eF: 22, w: 44, aB: 30, eB: 30, hF: 14, kF: -14, hB: -14, kB: -10 },
    SP = { lean: 4, aF: 70, eF: 22, w: 86, aB: 58, eB: 42, hF: 22, kF: -22, hB: -22, kB: -12 },
    BW = { aF: 76, eF: 8, aB: 12, eB: 30, hF: 12, kF: -6, hB: -12, kB: -4 },
    ST = { aF: 50, eF: 30, w: 160, aB: 30, eB: 30, hF: 8, hB: -8 },
    BK = { aF: 60, eF: 72, w: 100, aB: 12, eB: 30, hF: 8, hB: -8 },
    SH = { lean: 4, aF: 52, eF: 40, w: 72, aB: 62, eB: 50, shieldUp: 1, hF: 14, kF: -18, hB: -14, kB: -14 },
    FI = { lean: 6, aF: 34, eF: 96, aB: 26, eB: 104, hF: 14, kF: -12, hB: -12, kB: -8 };
  var ANIM = {
    idle: { fps: 8, loop: true, frames: cyc(12, function (p, i) { var b = Math.sin(p); return { dy: b > 0.3 ? 1 : 0, aF: 8 + b * 3, aB: -8 - b * 3, eF: 14 + b * 4, eB: 12 + b * 2, tilt: b * 2, wing: b * 0.3, tail: b, blink: i === 8 ? 1 : 0 }; }) },
    walk: { fps: 28, loop: true, strideM: 1.33, frames: cyc(16, function (p) { var s = Math.sin(p), c = Math.cos(p);
      return { lean: 2, hF: 24 * s, kF: -4 - 30 * Math.max(0, c), hB: -24 * s, kB: -4 - 30 * Math.max(0, -c), aF: -16 * s, eF: 14 + 8 * Math.max(0, s), aB: 16 * s, eB: 14 + 8 * Math.max(0, -s),
        dy: Math.abs(s) > 0.7 ? 1 : 0, tail: s, wing: s * 0.3 }; }) },
    run: { fps: 34, loop: true, strideM: 2.26, frames: cyc(16, function (p) { var s = Math.sin(p), c = Math.cos(p); // flight phase high, mid-stance low, pumping bent arms
      return { lean: 13, tilt: 3, hF: 46 * s, kF: -12 - 74 * Math.max(0, c), hB: -46 * s, kB: -12 - 74 * Math.max(0, -c), aF: -42 * s + 12, eF: 84, aB: 42 * s + 12, eB: 84,
        dy: Math.abs(s) > 0.7 ? -1 : Math.abs(s) < 0.35 ? 1 : 0, tail: s * 2, wing: s * 0.6 }; }) },
    skid: { fps: 1, loop: true, frames: [P({ lean: 18, tilt: 4, hF: 24, kF: -34, hB: -46, kB: -14, aF: 70, eF: 20, aB: 50, eB: 40, slide: -2, dy: 1 })] }, // pivoting out of a sprint
    jump_prep: { fps: 1, loop: true, frames: [P({ lean: 14, hF: 34, kF: -60, hB: -26, kB: -50, aF: 40, eF: 30, aB: -30, eB: 30, dy: 3 })] }, // the 30 ms crouch before take-off
    // take-off, rise, slowing, apex tuck, fall start, fall, fast-fall brace (frame picked from the vertical speed)
    air: { fps: 1, loop: false, frames: [P({ air: 1, lean: 10, hF: 20, kF: -20, hB: -30, kB: -10, aF: 120, eF: 10, aB: 100, eB: 10 }),
      P({ air: 1, lean: 6, hF: 50, kF: -90, hB: -10, kB: -40, aF: 155, eF: -10, aB: 130, eB: -10, wing: 1 }),
      P({ air: 1, lean: 4, hF: 60, kF: -100, hB: 10, kB: -80, aF: 130, eF: 10, aB: 110, eB: 10, wing: 0.5 }),
      P({ air: 1, lean: 0, hF: 66, kF: -110, hB: 30, kB: -100, aF: 100, eF: 30, aB: 80, eB: 30 }),
      P({ air: 1, lean: -2, hF: 40, kF: -60, hB: 0, kB: -50, aF: 120, eF: 20, aB: 90, eB: 20, wing: -0.3 }),
      P({ air: 1, lean: -4, hF: 18, kF: -15, hB: -22, kB: -25, aF: 110, eF: 10, aB: 70, eB: 10, wing: -0.6 }),
      P({ air: 1, lean: 4, tilt: -6, hF: 22, kF: -30, hB: -18, kB: -36, aF: 150, eF: 30, aB: 140, eB: 40, wing: -1 })] },
    atk_slash: atk(CB, SW, { lean: -10, tilt: -4, aF: 168, eF: 20, w: 212, aB: -32, eB: 32, hF: 10, kF: -12, hB: -18, kB: -6 },
      { lean: 16, tilt: 4, aF: 66, eF: 2, w: 42, aB: -48, eB: 26, hF: 32, kF: -18, hB: -30, kB: -6, slide: 3 }, 'arc',
      { lean: 13, aF: 40, eF: 8, w: 6, aB: -40, eB: 30, hF: 28, kF: -16, hB: -26, kB: -6, slide: 3 },
      { lean: 7, aF: 48, eF: 24, w: 66, aB: -18, eB: 24, hF: 18, kF: -12, hB: -16, kB: -6, slide: 2 }),
    atk_slash2: atk(CB, SW, { lean: 12, aF: 24, eF: 78, w: -28, aB: 8, eB: 40, hF: 20, kF: -26, hB: -14, kB: -12, dy: 1 },
      { lean: -6, tilt: -6, aF: 150, eF: 6, w: 150, aB: -34, eB: 30, hF: 20, kF: -10, hB: -24, kB: -4, slide: 2 }, 'arc',
      { lean: -4, tilt: -4, aF: 162, eF: 12, w: 178, aB: -30, eB: 30, hF: 18, kF: -8, hB: -22, slide: 2 },
      { lean: 5, aF: 60, eF: 26, w: 80, aB: -16, eB: 24, hF: 16, kF: -10, hB: -14, kB: -6, slide: 1 }),
    atk_slash3: atk(CB, SW, { lean: -12, tilt: -6, aF: 182, eF: 8, w: 196, aB: 156, eB: 18, hF: 44, kF: -84, hB: 8, kB: -72, dy: -8 },
      { lean: 26, tilt: 6, aF: 66, eF: 0, w: 48, aB: 60, eB: 16, hF: 40, kF: -44, hB: -32, kB: -44, dy: 2, slide: 5 }, 'arc',
      { lean: 24, aF: 44, eF: 4, w: 14, aB: 46, eB: 18, hF: 38, kF: -52, hB: -32, kB: -48, dy: 3, slide: 5 },
      { lean: 10, aF: 50, eF: 22, w: 64, aB: -10, eB: 24, hF: 20, kF: -18, hB: -18, kB: -12, dy: 1, slide: 3 }),
    // dagger: short wind-up, a stepping stab, a reverse-grip pivot cut, a shadow lunge (tier 3)
    atk_stab: atk(CB, DG, { lean: 6, aF: 30, eF: 104, w: 94, aB: 30, eB: 92, hF: 16, kF: -24, hB: -20, kB: -16, dy: 1, slide: -1 },
      { lean: 24, aF: 92, eF: 0, w: 92, aB: -8, eB: 60, hF: 42, kF: -20, hB: -32, kB: -8, slide: 4 }, 'line',
      { lean: 20, aF: 88, eF: 8, w: 90, aB: -4, eB: 62, hF: 40, kF: -22, hB: -30, kB: -10, slide: 4 },
      { lean: 14, aF: 52, eF: 64, w: 96, aB: 18, eB: 82, hF: 26, kF: -28, hB: -18, kB: -18, dy: 1, slide: 2 }),
    atk_stabB: atk(CB, DG, { lean: 20, tilt: 4, aF: 36, eF: 116, w: 236, aB: 40, eB: 70, hF: 34, kF: -46, hB: -10, kB: -36, dy: 2 },
      { lean: 6, aF: 112, eF: 8, w: 28, aB: -20, eB: 40, hF: 26, kF: -20, hB: -26, kB: -10, slide: 3 }, 'arc',
      { lean: 4, aF: 100, eF: 14, w: 4, aB: -26, eB: 40, hF: 24, kF: -18, hB: -24, slide: 3 },
      { lean: 12, aF: 50, eF: 66, w: 96, aB: 18, eB: 80, hF: 24, kF: -28, hB: -16, kB: -18, dy: 1, slide: 2 }),
    atk_stab3: atk(CB, DG, { lean: 26, aF: 20, eF: 110, w: 100, aB: 40, eB: 100, hF: 50, kF: -80, hB: -10, kB: -70, dy: 4 },
      { lean: 34, tilt: 6, aF: 96, eF: 0, w: 94, aB: -30, eB: 30, hF: 60, kF: -10, hB: -46, kB: 0, slide: 9 }, 'line',
      { lean: 28, aF: 90, eF: 6, w: 92, aB: -24, eB: 34, hF: 54, kF: -14, hB: -42, kB: -4, slide: 9 },
      { lean: 16, aF: 54, eF: 60, w: 96, aB: 16, eB: 80, hF: 28, kF: -30, hB: -18, kB: -20, dy: 1, slide: 5 }),
    // axe: raised high, accelerating chop that stops dead on impact, slow dragging recovery; a rising heave; a spinning cleave
    atk_smash: atk(CA, AX, { lean: -16, tilt: -6, aF: 196, eF: 4, w: 206, aB: 178, eB: 10, hF: 10, kF: -6, hB: -14, kB: -4, dy: -1 },
      { lean: 26, tilt: 6, aF: 58, eF: 0, w: 52, aB: 56, eB: 8, hF: 36, kF: -50, hB: -32, kB: -50, dy: 2, slide: 2 }, 'arc',
      { lean: 29, tilt: 8, aF: 48, eF: 0, w: 36, aB: 46, eB: 8, hF: 38, kF: -56, hB: -34, kB: -54, dy: 3, slide: 2 },
      { lean: 13, aF: 40, eF: 18, w: 48, aB: 36, eB: 22, hF: 20, kF: -26, hB: -20, kB: -22, dy: 1, slide: 1 }),
    atk_heave: atk(CA, AX, { lean: 18, aF: 10, eF: 20, w: -40, aB: 4, eB: 24, hF: 30, kF: -40, hB: -18, kB: -30, dy: 2, slide: -1 },
      { lean: -10, tilt: -8, aF: 150, eF: 6, w: 152, aB: 140, eB: 10, hF: 22, kF: -10, hB: -26, kB: -4, slide: 2 }, 'arc',
      { lean: -12, tilt: -8, aF: 164, eF: 6, w: 176, aB: 154, eB: 10, hF: 20, kF: -8, hB: -24, slide: 2 },
      { lean: 6, aF: 60, eF: 18, w: 70, aB: 52, eB: 22, hF: 16, kF: -14, hB: -16, kB: -10, slide: 1 }),
    atk_cleave: atk(CA, AX, { lean: -8, aF: 132, eF: 10, w: 222, aB: 120, eB: 16, hF: 16, kF: -14, hB: -20, kB: -10, dy: -1 },
      { lean: 20, aF: 70, eF: 0, w: 448, aB: 66, eB: 8, hF: 34, kF: -40, hB: -30, kB: -36, dy: 2, slide: 4 }, 'arc',
      { lean: 22, aF: 56, eF: 0, w: 470, aB: 54, eB: 8, hF: 36, kF: -46, hB: -32, kB: -40, dy: 2, slide: 4 },
      { lean: 10, aF: 40, eF: 18, w: 408, aB: 34, eB: 22, hF: 20, kF: -24, hB: -20, kB: -20, dy: 1, slide: 2 }, { w: 404 }),
    // spear: precise stepping thrust, the shaft spun round the hands, a vaulting down-thrust (tier 3)
    atk_thrust: atk(CA, SP, { lean: -8, aF: 62, eF: 78, w: 90, aB: 38, eB: 78, hF: 10, kF: -16, hB: -30, kB: -18, slide: -3 },
      { lean: 18, aF: 92, eF: 0, w: 90, aB: 86, eB: 4, hF: 44, kF: -8, hB: -38, kB: 0, slide: 5 }, 'line',
      { lean: 17, aF: 91, eF: 2, w: 90, aB: 85, eB: 6, hF: 42, kF: -10, hB: -36, kB: -2, slide: 5 },
      { lean: 8, aF: 74, eF: 22, w: 88, aB: 60, eB: 40, hF: 26, kF: -20, hB: -24, kB: -10, slide: 2 }),
    atk_twirl: atk(CA, SP, { lean: -4, aF: 120, eF: 18, w: 150, aB: 108, eB: 26, hF: 18, kF: -16, hB: -18, kB: -12 },
      { lean: 10, aF: 84, eF: 8, w: 470, aB: 80, eB: 14, hF: 28, kF: -22, hB: -26, kB: -12, slide: 2 }, 'arc',
      { lean: 12, aF: 80, eF: 10, w: 446, aB: 76, eB: 16, hF: 28, kF: -22, hB: -26, slide: 2 },
      { lean: 6, aF: 72, eF: 22, w: 446, aB: 60, eB: 40, hF: 24, kF: -22, hB: -22, kB: -12, slide: 1 }, { w: 446 }),
    atk_vault: atk(CA, SP, { lean: -8, aF: 158, eF: 18, w: 150, aB: 146, eB: 22, hF: 52, kF: -92, hB: 18, kB: -82, dy: -9 },
      { lean: 30, aF: 100, eF: 0, w: 66, aB: 96, eB: 8, hF: 42, kF: -46, hB: -30, kB: -40, dy: 2, slide: 8 }, 'line',
      { lean: 28, aF: 96, eF: 2, w: 70, aB: 92, eB: 10, hF: 40, kF: -50, hB: -30, kB: -44, dy: 3, slide: 8 },
      { lean: 12, aF: 76, eF: 20, w: 86, aB: 62, eB: 38, hF: 26, kF: -22, hB: -24, kB: -14, dy: 1, slide: 4 }),
    // bow: nock and full draw by the 25 % mark, release, recoil; a kneeling shot; a leaning power shot (tier 3)
    atk_shoot: atk(CA, BW, { aF: 90, eF: 0, aB: 84, eB: 152, bow: 1, lean: -4, tilt: -2, hF: 14, kF: -8, hB: -14, kB: -6 },
      { aF: 90, eF: 0, aB: 46, eB: 40, lean: -7, hF: 12, kF: -6, hB: -14, kB: -6, slide: -1 }, 'arrow',
      { aF: 96, eF: 4, aB: 28, eB: 30, lean: -4, hF: 12, hB: -12, slide: -1 },
      { aF: 82, eF: 6, aB: 16, eB: 30, lean: -1, hF: 12, kF: -6, hB: -12, kB: -4 }),
    atk_shootLow: atk(CA, BW, { aF: 84, eF: 0, aB: 78, eB: 150, bow: 1, lean: 8, hF: 70, kF: -104, hB: -24, kB: -110, dy: 6 },
      { aF: 84, eF: 0, aB: 42, eB: 40, lean: 4, hF: 70, kF: -104, hB: -24, kB: -110, dy: 6, slide: -1 }, 'arrow',
      { aF: 90, eF: 4, aB: 26, eB: 30, lean: 4, hF: 66, kF: -100, hB: -24, kB: -106, dy: 6, slide: -1 },
      { aF: 80, eF: 6, aB: 16, eB: 30, lean: 2, hF: 30, kF: -40, hB: -16, kB: -30, dy: 2 }),
    atk_shootPower: atk(CA, BW, { aF: 98, eF: 0, aB: 92, eB: 156, bow: 1, lean: -12, tilt: -6, hF: 22, kF: -18, hB: -26, kB: -10, slide: -1 },
      { aF: 98, eF: 0, aB: 40, eB: 30, lean: -14, tilt: -6, hF: 18, kF: -10, hB: -28, kB: -8, slide: -4 }, 'arrow',
      { aF: 104, eF: 6, aB: 22, eB: 30, lean: -10, hF: 16, hB: -24, slide: -4 },
      { aF: 84, eF: 6, aB: 16, eB: 30, lean: -2, hF: 12, kF: -6, hB: -14, kB: -4, slide: -2 }),
    // staff: mana gathered in the raised orb, the staff thrust out as the bolt leaves; a low-to-high sweep; an overhead slam
    atk_bolt: atk(CA, ST, { aF: 122, eF: 10, w: 176, aB: 112, eB: 20, glow: 2, lean: -6, dy: -1, hF: 10, hB: -12 },
      { aF: 96, eF: 0, w: 100, aB: 60, eB: 20, glow: 2, lean: 10, hF: 18, kF: -6, hB: -18 }, 'burst',
      { aF: 92, eF: 4, w: 96, aB: 50, eB: 22, glow: 1, lean: 9, hF: 18, hB: -18 },
      { aF: 62, eF: 24, w: 142, aB: 34, eB: 28, lean: 3, hF: 10, hB: -10 }),
    atk_boltArc: atk(CA, ST, { aF: 20, eF: 26, w: -30, aB: 16, eB: 30, glow: 1, lean: 8, hF: 16, kF: -14, hB: -12, kB: -10, dy: 1 },
      { aF: 132, eF: 4, w: 128, aB: 40, eB: 20, glow: 2, lean: -4, hF: 14, hB: -16 }, 'arc',
      { aF: 140, eF: 6, w: 144, aB: 40, eB: 22, glow: 1, lean: -4, hF: 14, hB: -14 },
      { aF: 64, eF: 24, w: 150, aB: 32, eB: 28, lean: 2, hF: 10, hB: -10 }),
    atk_boltSlam: atk(CA, ST, { aF: 182, eF: 4, w: 184, aB: 172, eB: 10, glow: 3, lean: -10, tilt: -6, dy: -2, hF: 10, hB: -14 },
      { aF: 70, eF: 0, w: 70, aB: 66, eB: 6, glow: 3, lean: 24, hF: 32, kF: -40, hB: -28, kB: -36, dy: 2, slide: 2 }, 'burst',
      { aF: 62, eF: 2, w: 64, aB: 60, eB: 8, glow: 2, lean: 24, hF: 32, kF: -44, hB: -28, kB: -40, dy: 3, slide: 2 },
      { aF: 60, eF: 22, w: 140, aB: 34, eB: 28, lean: 6, hF: 14, kF: -12, hB: -12, kB: -8, dy: 1, slide: 1 }),
    // tome: the book opens, the free hand traces a sigil and a circle forms as the spell leaves, the book shuts
    atk_tome: atk(CA, BK, { aF: 80, eF: 58, w: 108, open: 1, aB: 116, eB: 28, glow: 1, lean: -4, hF: 10, hB: -12 },
      { aF: 84, eF: 50, w: 100, open: 1, aB: 92, eB: 0, glow: 2, lean: 8, hF: 16, kF: -6, hB: -16 }, 'circle',
      { aF: 84, eF: 50, w: 100, open: 1, aB: 96, eB: 4, glow: 1, lean: 7, hF: 16, hB: -16 },
      { aF: 64, eF: 68, w: 100, aB: 20, eB: 30, lean: 2, hF: 10, hB: -10 }),
    atk_tomeB: atk(CA, BK, { aF: 160, eF: 12, w: 168, open: 1, aB: 40, eB: 30, glow: 2, lean: -6, tilt: -6, dy: -1 },
      { aF: 112, eF: 18, w: 118, open: 1, aB: 84, eB: 6, glow: 2, lean: 8, hF: 16, hB: -16 }, 'burst',
      { aF: 104, eF: 22, w: 112, open: 1, aB: 76, eB: 10, glow: 1, lean: 7, hF: 16, hB: -16 },
      { aF: 66, eF: 64, w: 100, aB: 18, eB: 30, lean: 2, hF: 10, hB: -10 }),
    atk_tome3: atk(CA, BK, { aF: 90, eF: 40, w: 104, open: 1, aB: 150, eB: 20, glow: 3, lean: -8, tilt: -4, hF: 12, kF: -8, hB: -16, kB: -6 },
      { aF: 92, eF: 30, w: 96, open: 1, aB: 94, eB: 0, glow: 3, lean: 12, hF: 22, kF: -14, hB: -20, kB: -8, slide: 2 }, 'circle',
      { aF: 92, eF: 32, w: 96, open: 1, aB: 98, eB: 4, glow: 2, lean: 11, hF: 22, kF: -14, hB: -20, slide: 2 },
      { aF: 66, eF: 66, w: 100, aB: 20, eB: 30, lean: 3, hF: 12, hB: -10, slide: 1 }),
    // shield as the weapon: a stepping shove, a rising lift, a stomp and full-weight bash (tier 3)
    atk_shove: atk(CA, SH, { lean: -12, aF: 40, eF: 40, w: 70, aB: 40, eB: 92, shieldUp: 1, hF: 8, kF: -12, hB: -22, kB: -14, slide: -2 },
      { lean: 22, aF: 36, eF: 34, w: 70, aB: 96, eB: 0, shieldUp: 1, hF: 36, kF: -18, hB: -32, kB: -4, slide: 5 }, 'fistB',
      { lean: 19, aF: 38, eF: 34, w: 70, aB: 92, eB: 6, shieldUp: 1, hF: 34, kF: -18, hB: -30, kB: -6, slide: 5 },
      { lean: 8, aF: 48, eF: 38, w: 72, aB: 70, eB: 40, shieldUp: 1, hF: 18, kF: -18, hB: -16, kB: -14, slide: 2 }),
    atk_shoveUp: atk(CA, SH, { lean: 14, aF: 40, eF: 40, w: 70, aB: 20, eB: 80, shieldUp: 1, hF: 26, kF: -36, hB: -16, kB: -28, dy: 2 },
      { lean: -8, tilt: -6, aF: 50, eF: 40, w: 74, aB: 150, eB: 0, shieldUp: 1, hF: 20, kF: -8, hB: -24, kB: -4, dy: -1, slide: 2 }, 'fistB',
      { lean: -6, aF: 50, eF: 40, w: 74, aB: 156, eB: 4, shieldUp: 1, hF: 18, kF: -8, hB: -22, slide: 2 },
      { lean: 6, aF: 50, eF: 40, w: 72, aB: 74, eB: 44, shieldUp: 1, hF: 16, kF: -16, hB: -14, kB: -12, slide: 1 }),
    atk_shove3: atk(CA, SH, { lean: -16, aF: 40, eF: 40, w: 70, aB: 36, eB: 100, shieldUp: 1, hF: 60, kF: -70, hB: -20, kB: -16, dy: -2, slide: -2 },
      { lean: 28, aF: 36, eF: 30, w: 70, aB: 98, eB: 0, shieldUp: 1, hF: 44, kF: -30, hB: -36, kB: -8, dy: 2, slide: 7 }, 'fistB',
      { lean: 24, aF: 38, eF: 30, w: 70, aB: 94, eB: 4, shieldUp: 1, hF: 42, kF: -32, hB: -34, kB: -10, dy: 2, slide: 7 },
      { lean: 10, aF: 48, eF: 38, w: 72, aB: 72, eB: 40, shieldUp: 1, hF: 20, kF: -20, hB: -16, kB: -14, dy: 1, slide: 3 }),
    // bare hands (the martial line's own body mechanics): jab, cross, rising uppercut (tier 3)
    atk_punch: atk(CA, FI, { lean: -4, aF: 40, eF: 108, aB: 30, eB: 116, hF: 14, kF: -14, hB: -16, kB: -10, slide: -1 },
      { lean: 13, aF: 92, eF: 0, aB: 20, eB: 112, hF: 26, kF: -12, hB: -24, kB: -6, slide: 3 }, 'fist',
      { lean: 11, aF: 88, eF: 8, aB: 22, eB: 110, hF: 24, kF: -12, hB: -22, slide: 3 },
      { lean: 7, aF: 38, eF: 92, aB: 26, eB: 104, hF: 16, kF: -12, hB: -14, kB: -8, slide: 1 }),
    atk_punchB: atk(CA, FI, { lean: -6, tilt: -2, aF: 30, eF: 104, aB: 10, eB: 120, hF: 12, kF: -12, hB: -20, kB: -12, slide: -1 },
      { lean: 16, aF: 30, eF: 100, aB: 92, eB: 0, hF: 28, kF: -14, hB: -26, kB: -4, slide: 4 }, 'fistB',
      { lean: 14, aF: 32, eF: 100, aB: 88, eB: 8, hF: 26, kF: -14, hB: -24, slide: 4 },
      { lean: 7, aF: 36, eF: 94, aB: 30, eB: 104, hF: 16, kF: -12, hB: -14, kB: -8, slide: 1 }),
    atk_upper: atk(CA, FI, { lean: 18, aF: 10, eF: 120, aB: 30, eB: 110, hF: 30, kF: -50, hB: -16, kB: -40, dy: 3 },
      { lean: -12, tilt: -8, aF: 160, eF: 10, aB: 20, eB: 110, hF: 20, kF: -6, hB: -26, kB: -2, dy: -3, slide: 2 }, 'fist',
      { lean: -10, tilt: -6, aF: 168, eF: 14, aB: 22, eB: 108, hF: 18, kF: -6, hB: -24, dy: -2, slide: 2 },
      { lean: 6, aF: 40, eF: 92, aB: 26, eB: 104, hF: 16, kF: -12, hB: -14, kB: -8, slide: 1 }),
    cast: { fps: 12, loop: true, frames: cyc(6, function (p) { var s = Math.sin(p); return { aF: 140 + s * 4, eF: -10, aB: 125 - s * 4, eB: -5, glow: 1 + (s > 0 ? 1 : 0), lean: -3, w: 168, dy: s > 0.5 ? -1 : 0 }; }) },
    hurt: { fps: 20, loop: false, frames: keys(5, [[0, { lean: -20, tilt: -18, aF: 145, eF: 30, aB: 35, eB: 50, hF: -6, hB: -26, kB: -12, slide: -2, wince: 1 }], [0.5, { lean: -12, tilt: -10, aF: 100, eF: 30, aB: 20, eB: 40, hF: 0, hB: -18, slide: -1, wince: 1 }], [1, { lean: -4, tilt: -3, aF: 50, eF: 30, aB: 0, eB: 30, hF: 4, hB: -12 }]]) },
    dodge: { fps: 30, loop: false, frames: keys(12, [[0, { lean: 20, hF: 40, kF: -70, hB: -20, kB: -60, aF: 60, eF: 60, aB: 40, eB: 60, dy: 3 }],
      [0.075, { lean: 30, hF: 60, kF: -100, hB: 20, kB: -100, aF: 70, eF: 80, aB: 50, eB: 80, dy: 4, rot: 20 }],
      [0.7, { lean: 30, hF: 80, kF: -130, hB: 60, kB: -130, aF: 60, eF: 80, aB: 40, eB: 80, dy: 3, rot: 340 }, 'lin'],
      [1, { lean: 6, hF: 12, kF: -12, hB: -12, kB: -8, aF: 30, eF: 30, aB: 10, eB: 30 }]]) },
    dodge_step: { fps: 30, loop: false, frames: keys(12, [[0, { lean: 16, hF: 30, kF: -50, hB: -20, kB: -40, aF: 40, eF: 50, aB: 20, eB: 50, dy: 2 }],
      [0.075, { lean: 24, hF: 50, kF: -30, hB: -40, kB: -20, aF: 20, eF: 40, aB: 60, eB: 30, dy: 2 }],
      [0.45, { lean: 26, hF: 60, kF: -20, hB: -50, kB: -10, aF: 10, eF: 40, aB: 70, eB: 30, dy: 1, slide: 2 }],
      [0.7, { lean: 18, hF: 40, kF: -50, hB: -30, kB: -40, aF: 30, eF: 50, aB: 30, eB: 40, dy: 2 }],
      [1, { lean: 6, hF: 12, kF: -12, hB: -12, kB: -8, aF: 30, eF: 30, aB: 10, eB: 30 }]]) },
    dodge_slide: { fps: 30, loop: false, frames: keys(12, [[0, { lean: 16, hF: 40, kF: -60, hB: -20, kB: -50, aF: 40, eF: 40, aB: 20, eB: 40, dy: 3 }],
      [0.075, { lean: -10, hF: 80, kF: -10, hB: -10, kB: -110, aF: 30, eF: 20, aB: -40, eB: 10, dy: 8 }],
      [0.7, { lean: -14, hF: 84, kF: -6, hB: -6, kB: -116, aF: 40, eF: 20, aB: -60, eB: 0, dy: 8 }],
      [1, { lean: 6, hF: 12, kF: -12, hB: -12, kB: -8, aF: 30, eF: 30, aB: 10, eB: 30 }]]) },
    guard: { fps: 6, loop: true, frames: cyc(6, function (p) { var b = Math.sin(p); return { lean: -4, aF: 75, eF: 70, w: 170, aB: 70, eB: 40, hF: 18, kF: -25, hB: -18, kB: -25, shieldUp: 1, dy: b > 0.3 ? 1 : 0 }; }) },
    guard_raise: { fps: 60, loop: false, frames: keys(3, [[0, { lean: 2, aF: 40, eF: 40, w: 100, aB: 30, eB: 40, hF: 12, kF: -12, hB: -12, kB: -10 }], [1, { lean: -4, aF: 75, eF: 70, w: 170, aB: 70, eB: 40, hF: 18, kF: -25, hB: -18, kB: -25, shieldUp: 1 }]]) }, // the 50 ms guard start-up
    guard_fist: { fps: 6, loop: true, frames: cyc(6, function (p) { var b = Math.sin(p); return { lean: 2, tilt: 6, aF: 60, eF: 120, aB: 70, eB: 125, hF: 16, kF: -22, hB: -16, kB: -20, dy: b > 0.3 ? 1 : 0 }; }) },
    guard_pole: { fps: 6, loop: true, frames: cyc(6, function (p) { var b = Math.sin(p); return { lean: -4, aF: 85, eF: 40, w: 150, aB: 80, eB: 50, hF: 18, kF: -24, hB: -18, kB: -22, shieldUp: 1, dy: b > 0.3 ? 1 : 0 }; }) },
    guard_hit: { fps: 30, loop: false, frames: keys(6, [[0, { lean: -12, aF: 70, eF: 80, w: 175, aB: 66, eB: 50, shieldUp: 1, hF: 10, kF: -28, hB: -26, kB: -30, slide: -3, wince: 1 }], [1, { lean: -4, aF: 75, eF: 70, w: 170, aB: 70, eB: 40, hF: 18, kF: -25, hB: -18, kB: -25, shieldUp: 1 }]]) },
    guard_parry: { fps: 27, loop: false, frames: keys(8, [[0, { lean: -4, aF: 75, eF: 70, w: 170, aB: 70, eB: 40, hF: 18, kF: -25, hB: -18, kB: -25, shieldUp: 1 }],
      [0.25, { lean: 8, aF: 110, eF: 20, w: 120, aB: 100, eB: 10, shieldUp: 1, hF: 24, kF: -20, hB: -22, kB: -16, slide: 1 }, 'burst'], [1, { lean: -2, aF: 70, eF: 60, w: 150, aB: 64, eB: 40, hF: 16, kF: -20, hB: -16, kB: -20, shieldUp: 1 }]]) },
    hurt_back: { fps: 20, loop: false, frames: keys(5, [[0, { lean: 26, tilt: 14, aF: -30, eF: 40, aB: -40, eB: 50, hF: 24, kF: -20, hB: -4, kB: -30, slide: 2, wince: 1 }],
      [0.5, { lean: 16, tilt: 8, aF: 0, eF: 30, aB: -20, eB: 40, hF: 16, kF: -16, hB: -8, kB: -20, slide: 1, wince: 1 }], [1, { lean: 4, tilt: 2, aF: 20, eF: 30, aB: 0, eB: 30, hF: 6, hB: -8 }]]) },
    knockback: { fps: 20, loop: false, frames: keys(6, [[0, { lean: -24, tilt: -20, aF: 130, eF: 30, aB: 110, eB: 40, hF: 30, kF: -40, hB: 10, kB: -50, dy: -2, wince: 1 }],
      [0.6, { lean: -30, tilt: -16, aF: 150, eF: 20, aB: 130, eB: 30, hF: 40, kF: -20, hB: 20, kB: -30, dy: -3, wince: 1 }], [1, { lean: -14, tilt: -8, aF: 90, eF: 30, aB: 60, eB: 30, hF: 20, kF: -40, hB: -20, kB: -40, dy: 1 }]]) },
    wallhit: { fps: 17, loop: false, frames: keys(6, [[0, { lean: -8, tilt: -10, aF: 160, eF: 10, aB: 150, eB: 10, hF: 6, hB: -6, slide: -2, wince: 1 }],
      [0.4, { lean: -6, tilt: -8, aF: 150, eF: 20, aB: 140, eB: 20, hF: 10, kF: -10, hB: -6, kB: -6, slide: -2, dy: 1, wince: 1 }], [1, { lean: 10, aF: 40, eF: 40, aB: 30, eB: 40, hF: 30, kF: -50, hB: -20, kB: -40, dy: 3 }]]) },
    down: { fps: 16, loop: false, frames: keys(10, [[0, { lean: 30, hF: 70, kF: -110, hB: 40, kB: -100, aF: 60, eF: 40, aB: 50, eB: 40, dy: 8, wince: 1 }],
      [0.25, { rot: -80, aF: 150, aB: 130, hF: 10, hB: -10, eF: 10, eB: 10, lie: 1, wince: 1 }], [0.55, { rot: -80, aF: 140, aB: 120, hF: 14, hB: -8, eF: 10, eB: 10, lie: 1 }],
      [0.8, { lean: 34, hF: 80, kF: -120, hB: 30, kB: -110, aF: 30, eF: 40, aB: 20, eB: 40, dy: 7 }], [1, { lean: 6, hF: 12, kF: -12, hB: -12, kB: -8, aF: 30, eF: 30, aB: 10, eB: 30 }]]) },
    frozen: { fps: 16, loop: true, frames: cyc(4, function (p, i) { return { lean: 2, aF: 20, eF: 60, aB: 10, eB: 60, hF: 4, kF: -4, hB: -4, kB: -2, wince: 1, slide: i % 2 }; }) },
    cower: { fps: 12, loop: true, frames: cyc(6, function (p, i) { return { lean: 18, tilt: 16, aF: 150, eF: 130, aB: 140, eB: 130, hF: 40, kF: -70, hB: -10, kB: -60, dy: 4, slide: i % 2, wince: 1 }; }) },
    dazed: { fps: 8, loop: true, frames: cyc(8, function (p) { var b = Math.sin(p); return { lean: -4 + 6 * b, tilt: 10 * b, aF: 10, eF: 20, aB: -10, eB: 20, hF: 6, kF: -10, hB: -6, kB: -10, blink: 1 }; }) },
    climb: { fps: 11, loop: true, frames: cyc(8, function (p) { var s = Math.sin(p); return { aF: 150 + 25 * s, eF: -10, aB: 150 - 25 * s, eB: -10, hF: 30 + 25 * s, kF: -60, hB: 30 - 25 * s, kB: -60 }; }) },
    // family stances (idle variants): every job family stands and breathes its own way
    idle_guard: { fps: 8, loop: true, frames: cyc(12, function (p, i) { var b = Math.sin(p); return { lean: 4, aF: 52 + b * 2, eF: 40, w: 72 + b * 3, aB: 62, eB: 50, hF: 14, kF: -18, hB: -14, kB: -14, shieldUp: 1, dy: b > 0.3 ? 1 : 0, blink: i === 6 ? 1 : 0 }; }) },
    idle_heavy: { fps: 8, loop: true, frames: cyc(12, function (p, i) { var b = Math.sin(p); return { lean: 3, aF: 128 + b * 3, eF: -112, w: 215 + b * 4, aB: -16 - b * 3, eB: 18, hF: 18, kF: -6, hB: -18, kB: -4, dy: b > 0.3 ? 1 : 0, tilt: b, blink: i === 5 ? 1 : 0 }; }) },
    idle_spear: { fps: 8, loop: true, frames: cyc(12, function (p, i) { var b = Math.sin(p); return { lean: 8, aF: 72 + b * 2, eF: 22, w: 84 + b * 2, aB: 58, eB: 42, hF: 22, kF: -22, hB: -22, kB: -12, dy: b > 0.3 ? 1 : 0, blink: i === 3 ? 1 : 0 }; }) },
    idle_bow: { fps: 8, loop: true, frames: cyc(12, function (p, i) { var b = Math.sin(p); return { lean: 2, aF: 58 + b * 3, eF: 8, aB: 22 + b * 2, eB: 48, hF: 10, hB: -10, dy: b > 0.3 ? 1 : 0, tilt: b * 1.5, blink: i === 6 ? 1 : 0 }; }) },
    idle_crouch: { fps: 10, loop: true, frames: cyc(12, function (p, i) { var b = Math.sin(p); return { lean: 14, aF: 42 + b * 4, eF: 84, w: 230, aB: 34 - b * 4, eB: 92, hF: 40, kF: -62, hB: -8, kB: -52, dy: b > 0 ? 1 : 0, blink: i === 2 ? 1 : 0 }; }) },
    idle_caster: { fps: 8, loop: true, frames: cyc(12, function (p, i) { var b = Math.sin(p); return { lean: -2, aF: 28, eF: 22, w: 172, aB: 62 + b * 8, eB: 40 - b * 6, hF: 6, hB: -6, glow: i % 6 === 1 ? 1 : 0, dy: b > 0.3 ? 1 : 0, tilt: -b, blink: i === 6 ? 1 : 0 }; }) },
    idle_fight: { fps: 12, loop: true, frames: cyc(9, function (p, i) { var b = Math.sin(p); return { lean: 8, aF: 42 + b * 6, eF: 112, aB: 30 - b * 6, eB: 122, hF: 22, kF: -24, hB: -22, kB: -14, dy: Math.abs(b) > 0.5 ? 1 : 0 }; }) },
    idle_iai: { fps: 6, loop: true, frames: cyc(12, function (p, i) { var b = Math.sin(p); return { lean: 12, aF: 22, eF: 34, w: 248 + b * 2, aB: 40, eB: 80, hF: 32, kF: -42, hB: -26, kB: -20, dy: b > 0.4 ? 1 : 0, blink: i === 4 ? 1 : 0 }; }) },
    idle_command: { fps: 8, loop: true, frames: cyc(12, function (p, i) { var b = Math.sin(p); return { lean: -3, aF: 24 + b * 2, eF: 88, aB: -34, eB: 104, hF: 6, hB: -6, dy: b > 0.4 ? 1 : 0, tilt: -1, blink: i === 5 ? 1 : 0 }; }) },
    idle_dance: { fps: 10, loop: true, frames: cyc(12, function (p) { var b = Math.sin(p), c = Math.cos(p); return { lean: b * 7, tilt: -b * 6, aF: 120 + b * 30, eF: 20, aB: 110 - b * 30, eB: 24, hF: 10 + c * 12, kF: -10 - Math.max(0, c) * 20, hB: -10 + c * 12, kB: -8, dy: Math.abs(b) > 0.7 ? 1 : 0, wing: b }; }) },
    land: { fps: 33, loop: false, frames: keys(6, [[0, { lean: 12, hF: 38, kF: -64, hB: -32, kB: -52, aF: 70, eF: 30, aB: 60, eB: 30, dy: 3 }], [0.33, { lean: 10, hF: 34, kF: -56, hB: -30, kB: -44, aF: 60, eF: 30, aB: 50, eB: 30, dy: 2 }],
      [1, { lean: 3, hF: 8, kF: -8, hB: -8, kB: -6, aF: 20, eF: 18, aB: -10, eB: 16 }]]) },
    // ---- family signatures (tier 2+ add them to the chain when the weapon suits) and the perfect-guard riposte ----
    atk_bash: atk(CA, SH, { lean: -14, aF: 20, eF: 40, w: 60, aB: 50, eB: 82, shieldUp: 1, hF: 6, kF: -10, hB: -18, kB: -10, slide: -2 },
      { lean: 20, aF: 30, eF: 30, w: 70, aB: 94, eB: 0, shieldUp: 1, hF: 34, kF: -18, hB: -30, kB: -6, slide: 4 }, 'fistB',
      { lean: 17, aF: 32, eF: 30, w: 70, aB: 90, eB: 6, shieldUp: 1, hF: 32, kF: -18, hB: -28, slide: 4 },
      { lean: 7, aF: 44, eF: 34, w: 72, aB: 70, eB: 40, shieldUp: 1, hF: 16, kF: -16, hB: -14, kB: -12, slide: 2 }),
    atk_spin: atk(CA, AX, { lean: -8, aF: 44, eF: 20, w: 20, aB: -20, eB: 20, hF: 16, kF: -14, hB: -16, kB: -10 },
      { lean: 14, aF: 110, eF: 6, w: 330, aB: 96, eB: 10, hF: 30, kF: -24, hB: -30, kB: -12, dy: -1 }, 'arc',
      { lean: 16, aF: 72, eF: 0, w: 384, aB: 100, eB: 10, hF: 30, kF: -26, hB: -30, kB: -12, slide: 2 },
      { lean: 8, aF: 40, eF: 20, w: 404, aB: 32, eB: 28, hF: 18, kF: -16, hB: -16, kB: -12, slide: 1 }, { w: 404 }),
    atk_lunge: atk(CA, SP, { lean: -10, aF: 62, eF: 72, w: 88, aB: 40, eB: 72, hF: 10, kF: -22, hB: -30, kB: -20, slide: -3 },
      { lean: 28, aF: 92, eF: 0, w: 90, aB: 86, eB: 6, hF: 58, kF: -6, hB: -48, kB: 0, slide: 8 }, 'line',
      { lean: 26, aF: 92, eF: 2, w: 90, aB: 86, eB: 8, hF: 56, kF: -8, hB: -46, slide: 8 },
      { lean: 10, aF: 74, eF: 24, w: 86, aB: 58, eB: 40, hF: 26, kF: -20, hB: -24, kB: -10, slide: 3 }),
    atk_volley: atk(CA, BW, { aF: 92, eF: 0, aB: 88, eB: 150, bow: 1, lean: 2, hF: 30, kF: -40, hB: -8, kB: -30, dy: 2, slide: -2 },
      { aF: 92, eF: 0, aB: 44, eB: 40, lean: -2, hF: 24, kF: -30, hB: -10, kB: -24, dy: 2, slide: -3 }, 'arrow',
      { aF: 96, eF: 4, aB: 26, eB: 30, lean: -2, hF: 22, kF: -26, hB: -10, kB: -20, dy: 1, slide: -3 },
      { aF: 80, eF: 6, aB: 16, eB: 30, hF: 14, kF: -8, hB: -12, kB: -4, slide: -1 }),
    atk_stab2: atk(CB, DG, { lean: 4, tilt: -4, aF: 60, eF: 40, w: 120, aB: 60, eB: 50, hF: 14, kF: -20, hB: -22, kB: -16, slide: -2 },
      { lean: 22, aF: 95, eF: 0, w: 92, aB: 30, eB: 100, hF: 46, kF: -40, hB: -20, kB: -30, slide: 5 }, 'line',
      { lean: 20, aF: 92, eF: 4, w: 92, aB: 30, eB: 98, hF: 44, kF: -40, hB: -20, kB: -30, slide: 5 },
      { lean: 14, aF: 46, eF: 76, w: 96, aB: 24, eB: 84, hF: 24, kF: -30, hB: -16, kB: -20, dy: 1, slide: 2 }),
    atk_channel: atk(CA, ST, { aF: 100, eF: 10, w: 120, aB: 100, eB: 10, glow: 2, lean: -8, hF: 8, hB: -14 },
      { aF: 96, eF: 0, w: 96, aB: 92, eB: 4, glow: 3, lean: 10, hF: 18, hB: -18 }, 'burst',
      { aF: 94, eF: 2, w: 96, aB: 90, eB: 6, glow: 2, lean: 9, hF: 18, hB: -18 },
      { aF: 56, eF: 24, w: 150, aB: 30, eB: 30, lean: 2, hF: 10, hB: -10 }),
    atk_summon: atk(CA, ST, { aF: 172, eF: -6, w: 182, aB: 162, eB: 0, glow: 2, lean: -8, dy: -1 },
      { aF: 110, eF: 0, w: 110, aB: 104, eB: 0, glow: 3, lean: 12, hF: 20, hB: -20 }, 'burst',
      { aF: 106, eF: 2, w: 108, aB: 100, eB: 2, glow: 2, lean: 11, hF: 20, hB: -20 },
      { aF: 54, eF: 20, w: 150, aB: 30, eB: 20, lean: 2 }),
    atk_pray: atk(CA, { aF: 40, eF: 30, aB: 30, eB: 30 }, { aF: 62, eF: 122, aB: 62, eB: 124, lean: 8, tilt: 10, glow: 1, hF: 14, kF: -20, hB: -10 },
      { aF: 168, eF: 0, aB: 160, eB: 0, lean: -6, tilt: -10, glow: 3, dy: -1 }, 'burst',
      { aF: 164, eF: 4, aB: 156, eB: 4, lean: -5, tilt: -8, glow: 2, dy: -1 },
      { aF: 50, eF: 30, aB: 40, eB: 30, lean: 1 }),
    atk_kick: atk(CA, FI, { lean: -12, aF: 60, eF: 90, aB: 20, eB: 110, hF: 60, kF: -90, hB: -10, kB: -6, dy: -1 },
      { lean: -22, aF: 80, eF: 60, aB: 10, eB: 100, hF: 104, kF: -4, hB: -4, kB: 0 }, 'kick',
      { lean: -20, aF: 76, eF: 64, aB: 12, eB: 100, hF: 98, kF: -10, hB: -4, kB: 0 },
      { lean: 6, aF: 40, eF: 100, aB: 28, eB: 110, hF: 20, kF: -22, hB: -18, kB: -12 }),
    atk_iai: atk(CB, { lean: 14, aF: 20, eF: 34, w: 250, aB: 40, eB: 80, hF: 34, kF: -44, hB: -26, kB: -20 },
      { lean: 18, aF: 10, eF: 40, w: 262, aB: 50, eB: 90, hF: 40, kF: -50, hB: -30, kB: -24, slide: -1 },
      { lean: 26, aF: 120, eF: 0, w: 62, aB: -30, eB: 20, hF: 50, kF: -20, hB: -40, kB: -6, slide: 7 }, 'arc',
      { lean: 24, aF: 100, eF: 2, w: 40, aB: -30, eB: 22, hF: 48, kF: -22, hB: -38, kB: -8, slide: 7 },
      { lean: 12, aF: 60, eF: 20, w: 40, aB: -20, eB: 30, hF: 26, kF: -18, hB: -22, kB: -10, slide: 5 }),
    atk_command: atk(CA, { aF: 24, eF: 88, aB: -34, eB: 104, lean: -3 }, { aF: 140, eF: 20, aB: -30, eB: 100, lean: -6, glow: 1, dy: -1 },
      { aF: 92, eF: 0, aB: -30, eB: 100, lean: 10, glow: 2, hF: 16, hB: -16 }, 'burst',
      { aF: 90, eF: 4, aB: -30, eB: 100, lean: 9, glow: 1, hF: 16, hB: -16 },
      { aF: 40, eF: 60, aB: -34, eB: 104, lean: 0 }),
    atk_riposte: atk(CB, { lean: -4, aF: 75, eF: 70, w: 170, aB: 70, eB: 40, hF: 18, kF: -25, hB: -18, kB: -25, shieldUp: 1 },
      { lean: -10, aF: 60, eF: 90, w: 100, aB: 60, eB: 50, shieldUp: 1, hF: 14, kF: -24, hB: -22, kB: -20, slide: -1 },
      { lean: 26, aF: 94, eF: 0, w: 92, aB: 50, eB: 60, shieldUp: 1, hF: 50, kF: -10, hB: -40, kB: -2, slide: 7 }, 'line',
      { lean: 24, aF: 92, eF: 2, w: 92, aB: 50, eB: 60, shieldUp: 1, hF: 48, kF: -12, hB: -38, slide: 7 },
      { lean: 8, aF: 48, eF: 30, w: 72, aB: 40, eB: 40, hF: 18, kF: -14, hB: -16, kB: -10, slide: 3 }, SW),
    dead: { fps: 16, loop: false, frames: keys(10, [[0, { lean: 10, tilt: -10, aF: 120, eF: 30, aB: 40, eB: 30, hF: 0, hB: -20, wince: 1 }], [0.35, { lean: 28, hF: 85, kF: -120, hB: 40, kB: -110, aF: 30, eF: 20, aB: 10, eB: 20 }],
      [0.7, { rot: -55, lean: 10, aF: 120, aB: 100, hF: 10, hB: -10 }], [1, { rot: -90, lean: 0, aF: 160, aB: 150, hF: 5, hB: -5, eF: 10, eB: 10, lie: 1 }]]) }
  };
  var ATK = { sword: 'slash', dagger: 'stab', axe: 'smash', spear: 'thrust', bow: 'shoot', staff: 'bolt', book: 'tome', shield: 'shove',
    ceres_scythe: 'slash', goliath_hammer: 'smash', scythe: 'slash', hammer: 'smash', solarium_sundial: 'bolt', wreck_anchor: 'smash', golden_abacus: 'tome', red_hwatu: 'stab',
    prism_fork: 'bolt', pixel_cutter: 'slash', aeolus_vane: 'thrust', iris_brush: 'bolt', metatron_quill: 'tome', seraphim_baton: 'bolt',
    siren_conch: 'tome', morpheus_net: 'thrust', abyss_gauge: 'punch', atlantis_key: 'smash' };
  var CHAIN = { slash: ['slash', 'slash2', 'slash3'], stab: ['stab', 'stabB', 'stab3'], smash: ['smash', 'heave', 'cleave'], thrust: ['thrust', 'twirl', 'vault'],
    shoot: ['shoot', 'shootLow', 'shootPower'], bolt: ['bolt', 'boltArc', 'boltSlam'], tome: ['tome', 'tomeB', 'tome3'], shove: ['shove', 'shoveUp', 'shove3'], punch: ['punch', 'punchB', 'upper'] };
  var UPRIGHT = { spear: 1, staff: 1, aeolus_vane: 1, morpheus_net: 1, solarium_sundial: 1, prism_fork: 1, iris_brush: 1 };
  // every family: its own stance, and a signature move on alternate hits when the weapon suits it (melee / cast / bow)
  var FAM_IDLE = { knight: 'idle_guard', warrior: 'idle_heavy', farm: 'idle_heavy', craft: 'idle_heavy', lancer: 'idle_spear', archer: 'idle_bow', huntsman: 'idle_bow',
    rogue: 'idle_crouch', mage: 'idle_caster', summoner: 'idle_caster', cleric: 'idle_caster', academic: 'idle_caster', econ: 'idle_caster', unique: 'idle_caster',
    martial: 'idle_fight', swordsman: 'idle_iai', tactician: 'idle_command', social: 'idle_command', art: 'idle_dance' };
  var FAM_ALT = { knight: 'bash', warrior: 'spin', farm: 'spin', craft: 'smash', lancer: 'lunge', archer: 'volley', huntsman: 'volley', rogue: 'stab2', mage: 'channel',
    summoner: 'summon', cleric: 'pray', academic: 'channel', econ: 'command', unique: 'summon', martial: 'kick', swordsman: 'iai', tactician: 'command', social: 'command', art: 'spin' };
  var KIND = { slash: 'melee', stab: 'melee', smash: 'melee', thrust: 'melee', shove: 'melee', punch: 'melee', bash: 'melee', spin: 'melee', lunge: 'melee', stab2: 'melee', kick: 'melee', iai: 'melee',
    bolt: 'cast', tome: 'cast', channel: 'cast', summon: 'cast', pray: 'cast', command: 'cast', shoot: 'bow', volley: 'bow' };
  var KIND_ALT = { melee: 'spin', cast: 'channel', bow: 'volley' }; // the signature when the family's own does not suit the weapon
  // the combo grows with evolution: tier 1 two moves, tier 2 adds the family signature, tier 3 adds the finisher
  function attackAnim(weapon, fam, n, tier, counter) {
    var base = ATK[weapon] || 'punch', ch = CHAIN[base], alt = FAM_ALT[fam], seq = [ch[0], ch[1]];
    if (counter && KIND[base] === 'melee') return 'atk_riposte';
    if (tier >= 2) seq.push(alt && KIND[alt] === KIND[base] && ch.indexOf(alt) < 0 ? alt : KIND_ALT[KIND[base]]);
    if (tier >= 3) seq.push(ch[2]);
    return 'atk_' + seq[(n || 0) % seq.length];
  }
  function idleAnim(fam) { return FAM_IDLE[fam] || 'idle'; }
  function guardAnim(weapon, shield) { return shield ? 'guard' : !weapon ? 'guard_fist' : UPRIGHT[weapon] || weapon === 'bow' ? 'guard_pole' : 'guard'; }
  var FAM_DODGE = { knight: 'dodge', warrior: 'dodge', lancer: 'dodge', farm: 'dodge', craft: 'dodge', martial: 'dodge_slide', rogue: 'dodge_slide', huntsman: 'dodge_slide' };
  function dodgeAnim(fam) { return FAM_DODGE[fam] || 'dodge_step'; } // heavy kit rolls, brawlers and skirmishers slide, the rest step-dash

  // ---------------- raster helpers ----------------
  function seg(x, a, b, th, col) {
    var dx = b[0] - a[0], dy = b[1] - a[1], n = Math.max(1, Math.ceil(Math.sqrt(dx * dx + dy * dy) * 2)), h = th / 2;
    x.fillStyle = col;
    for (var i = 0; i <= n; i++) { var t = i / n; x.fillRect(Math.round(a[0] + dx * t - h), Math.round(a[1] + dy * t - h), th, th); }
  }
  function dot(x, p, w, h, col) { x.fillStyle = col; x.fillRect(Math.round(p[0] - w / 2), Math.round(p[1] - h / 2), w, h); }
  function disc(x, c, r, col) { x.fillStyle = col; for (var y = -r; y <= r; y++) { var w = Math.round(Math.sqrt(Math.max(0, r * r - y * y))); x.fillRect(Math.round(c[0] - w), Math.round(c[1] + y), w * 2 + 1, 1); } }

  // ---------------- weapons (local axis: along = a, perpendicular = b, +b = blade edge side); lengths in 16 px units ----------------
  var WK = K, OPEN = false, GLOWC = '#7ab8ff'; // weapon scale (K on characters, 1 for 14 px item icons); book open; energy colour of the frame
  function wpt(h, ang, a, b) { var u = dir(ang); a *= WK; b *= WK; return [h[0] + u[0] * a + u[1] * b, h[1] + u[1] * a - u[0] * b]; }
  var STEEL = '#e4eaf4', STEEL_M = '#b8c2d4', STEEL_D = '#7a849a', WOOD = '#8a5a30', WOOD_D = '#5a3a1e', GOLD = '#f0c860', BRASS = '#c89a40';
  function weaponLen(w) { return ({ spear: 19, aeolus_vane: 19, morpheus_net: 18, staff: 15, solarium_sundial: 15, prism_fork: 13, iris_brush: 13, axe: 12, goliath_hammer: 12, hammer: 12, wreck_anchor: 12, atlantis_key: 11, ceres_scythe: 15, scythe: 15, dagger: 7, red_hwatu: 6 }[w] || 13) * K; }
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
      case 'goliath_hammer': case 'shield': case 'hammer':
        seg(x, Q(-2, 0), Q(9, 0), 3, WOOD); seg(x, Q(9.5, -3.4), Q(9.5, 3.4), 6, w === 'goliath_hammer' ? '#c8a050' : STEEL_D); seg(x, Q(8.4, -3.4), Q(8.4, 3.4), 1, '#fff0c0'); seg(x, Q(10.8, -3.4), Q(10.8, 3.4), 1, '#6a4a20'); break;
      case 'wreck_anchor': seg(x, Q(-2, 0), Q(10, 0), 3, '#5a6a7a'); seg(x, Q(2, -3), Q(2, 3), 2, '#5a6a7a'); seg(x, Q(10, -4), Q(10, 4), 3, '#7a8a9a'); dot(x, Q(9, -4.5), 3, 3, '#8a9aaa'); dot(x, Q(9, 4.5), 3, 3, '#8a9aaa'); break;
      case 'atlantis_key': disc(x, Q(-2, 0), 3, BRASS); disc(x, Q(-2, 0), 1, '#3a2a10'); seg(x, Q(0, 0), Q(10, 0), 3, BRASS); seg(x, Q(8, 1), Q(8, 4), 3, GOLD); seg(x, Q(10, 1), Q(10, 3), 2, GOLD); break;
      case 'spear': case 'aeolus_vane': case 'morpheus_net':
        seg(x, Q(-6, 0), Q(15, 0), 2, w === 'aeolus_vane' ? '#e0e8f0' : WOOD); seg(x, Q(13.5, -0.6), Q(14.5, 0.6), 1, '#c03030');
        x.fillStyle = STEEL; var t0 = Q(15, -1.6), t1 = Q(19.5, 0), t2 = Q(15, 1.6); x.beginPath(); x.moveTo(t0[0], t0[1]); x.lineTo(t1[0], t1[1]); x.lineTo(t2[0], t2[1]); x.fill(); seg(x, Q(15.5, 0), Q(18.5, 0), 1, '#ffffff');
        if (w === 'morpheus_net') { seg(x, Q(12, -3), Q(17, -3), 1, '#c0b0ff'); seg(x, Q(12, -3), Q(15, 0), 1, '#c0b0ff'); }
        if (w === 'aeolus_vane') { seg(x, Q(11, 0), Q(13, -3), 1, '#ffffff'); seg(x, Q(11, 0), Q(13, 3), 1, '#ffffff'); } break;
      case 'ceres_scythe': case 'scythe': seg(x, Q(-4, 0), Q(14, 0), 2, WOOD); seg(x, Q(14, 0), Q(12.5, 5), 3, w === 'scythe' ? STEEL_M : '#c8e0b0'); seg(x, Q(12.5, 5), Q(8, 6.2), 2, w === 'scythe' ? STEEL : '#e0ffd0'); seg(x, Q(13, 0.5), Q(9, 5.5), 1, '#ffffff'); break;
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
        if (OPEN && w === 'book') { // open: two pages spread over the palm, inked lines, a glowing glyph
          x.fillStyle = S().shade(bc, -0.3); x.fillRect(Math.round(h[0] - 5), Math.round(h[1] - 3), 12, 3);
          x.fillStyle = '#f0e8d0'; x.fillRect(Math.round(h[0] - 5), Math.round(h[1] - 5), 5, 3); x.fillRect(Math.round(h[0] + 1), Math.round(h[1] - 5), 5, 3);
          x.fillStyle = '#b0a080'; x.fillRect(Math.round(h[0] - 4), Math.round(h[1] - 4), 3, 1); x.fillRect(Math.round(h[0] + 2), Math.round(h[1] - 4), 3, 1);
          x.fillStyle = GLOWC; x.fillRect(Math.round(h[0]), Math.round(h[1] - 7), 1, 2); break;
        }
        x.fillStyle = S().shade(bc, -0.3); x.fillRect(Math.round(h[0] - 2), Math.round(h[1] - 5), 8, 9);
        x.fillStyle = bc; x.fillRect(Math.round(h[0] - 1), Math.round(h[1] - 5), 7, 8);
        x.fillStyle = w === 'golden_abacus' ? '#8a5a20' : '#f0e8d0'; x.fillRect(Math.round(h[0]), Math.round(h[1] - 4), 5, 6);
        x.fillStyle = GOLD; x.fillRect(Math.round(h[0] + 5), Math.round(h[1] - 2), 1, 2); break;
    }
    return null;
  }

  // ---------------- skeleton ----------------
  // proportions: about 47 px tall, head ~1/5 of the height (dwarves stockier)
  function solve(look, p) {
    var dw = look.race === 'dwarf', TH = dw ? 6.6 : 9.4, SH = dw ? 6.2 : 9, TOR = dw ? 12 : 14, UA = dw ? 6 : 7.2, FA = dw ? 5.6 : 6.6;
    var j = {}, up = [Math.sin(p.lean * D), -Math.cos(p.lean * D)];
    j.hip = [0, 0]; j.neck = [up[0] * TOR, up[1] * TOR]; j.sho = [j.neck[0] - up[0] * 2, j.neck[1] - up[1] * 2];
    var ht = (p.lean + p.tilt) * D; j.head = [j.neck[0] + Math.sin(ht) * 6.2, j.neck[1] - Math.cos(ht) * 6.2];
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
    low = Math.max(low, j.head[1] + 5);
    var oy = p.air ? FY - 1 - (TH + SH) - 4 : FY - 1 - low, ox = FX + p.slide;
    for (var n in j) if (j[n] && j[n].length === 2) j[n] = [j[n][0] + ox, j[n][1] + oy + p.dy];
    j.rotd = p.rot; j.lean = p.lean;
    return j;
  }

  // ---------------- character ----------------
  // materials are five-step ramps (highlight, light, base, shade, deep); limbs are tapered tubes lit on the front/top edge
  function ramp(c) { var sh = S().shade; return { hi: sh(c, 0.45), li: sh(c, 0.2), b: c, sd: sh(c, -0.27), dk: sh(c, -0.5) }; }
  function rc(x, X, Y, w, h, col) { x.fillStyle = col; x.fillRect(Math.round(X), Math.round(Y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h))); }
  function tube(x, a, b, w0, w1, M) {
    var dx = b[0] - a[0], dy = b[1] - a[1], L = Math.sqrt(dx * dx + dy * dy) || 1, nx = -dy / L, ny = dx / L;
    if (ny > 0 || (ny === 0 && nx < 0)) { nx = -nx; ny = -ny; }
    var n = Math.max(2, Math.ceil(L * 2));
    for (var i = 0; i <= n; i++) {
      var t = i / n, w = w0 + (w1 - w0) * t, cxp = a[0] + dx * t, cyp = a[1] + dy * t;
      for (var s = -w / 2; s <= w / 2 + 0.01; s += 0.5) { var u = s / (w / 2 || 1); x.fillStyle = u > 0.5 ? M.li : u < -0.8 ? M.dk : u < -0.35 ? M.sd : M.b; x.fillRect(Math.round(cxp + nx * s), Math.round(cyp + ny * s), 1, 1); }
    }
  }
  function along(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
  var AURA = { fire: ['#ff8a3d', '#ffd36b'], ice: ['#7ab8ff', '#bff8ff'], dark: ['#7c41a8', '#36195a'], holy: ['#ffd36b', '#fff0a8'], bolt: ['#fff0a8', '#7ab8ff'],
    nature: ['#86bf68', '#bfe08e'], void: ['#ff6fc8', '#b067d4'], poison: ['#86bf68', '#5c9e56'], wind: ['#d6dee7', '#bff8ff'], arcane: ['#3f80e0', '#7ab8ff'],
    blood: ['#c4323a', '#8a1f2e'], spirit: ['#6fe4dc', '#bff8ff'], gold: ['#ffb24a', '#fff0a8'], time: ['#b0bccb', '#6fe4dc'], shadow: ['#263042', '#552a80'] };

  function draw(look, p, fi) {
    var c = document.createElement('canvas'); c.width = CW; c.height = CH;
    var x = c.getContext('2d'), sh = S().shade, j = solve(look, p), fwd = j.rotd ? Math.cos(j.rotd * D) : 1;
    var dw = look.race === 'dwarf', mer = look.race === 'merfolk', torso = look.torso || (look.armor ? 'plate' : look.robe ? 'robe' : look.coat ? 'coat' : 'cloth');
    var CL = ramp(look.cloth), PA = ramp(look.cloth2 || sh(look.cloth, -0.42)), SK = ramp(look.skin), HR = ramp(look.hair), BT = ramp(look.boot || '#352322');
    var MT = ramp(look.metal || look.armor || '#8d9bb0'), TR = look.trim || '#ffb24a', bare = look.bare, plateArms = torso === 'plate' && !bare;
    var BW = look.bones ? 0.6 : 1, ARM = bare ? SK : plateArms ? MT : CL, ARMB = bare ? ramp(SK.sd) : plateArms ? ramp(MT.sd) : ramp(CL.sd), hc = j.head;
    // ---- behind the body: wings, back gear
    if (look.race === 'skyfolk') for (var f = 0; f < 6; f++) tube(x, j.sho, [j.sho[0] - 5 - f * 2.6, j.sho[1] - 10 + f * 3.4 - p.wing * 4], 4, 2, ramp(f % 2 ? (look.wing2 || '#d6dee7') : (look.wing || '#f4f7fa')));
    var back = [j.sho[0] - 3, j.sho[1] + 1], low = [j.hip[0] - 4, j.hip[1] - 2];
    if (look.quiver) { tube(x, [back[0] + 1, back[1] - 2], [low[0], low[1] + 2], 5, 4, ramp('#7d5442')); for (var q = 0; q < 3; q++) { rc(x, back[0] - 1 + q * 2, back[1] - 6 - (q % 2), 1, 4, '#b98a68'); rc(x, back[0] - 1 + q * 2, back[1] - 8 - (q % 2), 2, 2, q === 1 ? '#c4323a' : '#f4f7fa'); } }
    if (look.sheath) tube(x, [low[0] - 3, low[1] - 4], [low[0] + 9, low[1] + 6], 3, 2, ramp('#24181a'));
    if (look.pack) { rc(x, back[0] - 4, back[1], 6, 10, '#624034'); rc(x, back[0] - 4, back[1], 6, 2, '#9a6c52'); rc(x, back[0] - 3, back[1] + 4, 4, 3, '#4a302a'); }
    if (look.lute) { tube(x, [back[0] + 2, back[1] - 6], [low[0], low[1]], 2, 2, ramp('#7d5442')); for (var lu = 0; lu < 7; lu++) rc(x, low[0] - 4 + Math.abs(lu - 3) * 0.6, low[1] - 3 + lu, 8 - Math.abs(lu - 3) * 1.2, 1, lu < 2 ? '#d8ae88' : '#b98a68'); rc(x, low[0] - 1, low[1], 2, 2, '#24181a'); }
    if (look.banner) { rc(x, back[0] - 1, back[1] - 22, 1, 34, '#4a302a'); for (var bn = 0; bn < 9; bn++) rc(x, back[0], back[1] - 21 + bn, 9 - (bn > 6 ? (bn - 6) * 3 : 0), 1, bn < 2 ? sh(TR, 0.2) : TR); }
    if (look.tank) { tube(x, [back[0] - 1, back[1] - 1], [back[0] - 1, back[1] + 9], 5, 5, ramp('#425068')); rc(x, back[0] - 2, back[1] + 1, 2, 6, look.tank); }
    if (look.scroll) tube(x, [back[0] - 4, back[1] + 1], [back[0] + 2, back[1] + 9], 3, 3, ramp('#d8ae88'));
    if (look.mantle && !p.lie) { var MN = ramp(look.mantle), mb = [j.hip[0] - 8, Math.max(j.anB[1], j.anF[1]) - 2]; tube(x, [j.sho[0] - 2, j.sho[1] - 1], mb, 7, 13, MN); tube(x, [j.sho[0] - 4, j.sho[1] + 4], [mb[0] - 2, mb[1]], 2, 3, ramp(MN.sd)); } // a stiff cape hung from the shoulders
    // ---- far arm and leg (darker: depth)
    tube(x, j.sho, j.elB, 5.2 * BW, 4.4 * BW, ARMB); tube(x, j.elB, j.haB, 4.4 * BW, 3.6 * BW, ARMB);
    rc(x, j.haB[0] - 1.5, j.haB[1] - 1.5, 3, 3, look.gauntlet ? sh(look.gauntlet, -0.3) : SK.sd);
    function claw(a, col) { rc(x, a[0] - 3, a[1], 7, 2, col); rc(x, a[0] + 4, a[1] + 1, 2, 1, '#f4f7fa'); rc(x, a[0] - 4, a[1] + 1, 1, 1, '#f4f7fa'); } // splayed toes, pale claws
    if (mer) {
      var sw = p.tail * K, TL = ramp(look.tail || '#2aa8a8'), FN = ramp(look.fin || '#6fe4dc'), t1 = [j.hip[0] - 3, j.hip[1] + 9], t2 = [j.hip[0] + 1.5 + sw, j.hip[1] + 15];
      tube(x, j.hip, t1, 9, 6.5, TL); tube(x, t1, t2, 6.5, 3, TL);
      for (var sc = 0; sc < 7; sc++) { var sq = sc < 4 ? along(j.hip, t1, 0.15 + sc * 0.24) : along(t1, t2, 0.15 + (sc - 4) * 0.3); rc(x, sq[0] - 1 + (sc % 2) * 2, sq[1], 1, 1, TL.li); } // scales
      tube(x, t2, [t2[0] + 7, t2[1] + 2], 3.5, 1, FN); tube(x, t2, [t2[0] - 3, t2[1] + 2], 3, 1, FN); rc(x, t2[0] + 5, t2[1] + 1, 2, 1, FN.hi); // a forked fin
    } else {
      var PB = ramp(PA.sd), BB = ramp(BT.sd), LG = look.greave ? MT : PA, LGB = look.greave ? ramp(MT.sd) : PB;
      tube(x, j.hip, j.knB, 6.6 * BW, 5.4 * BW, PB); var TW = look.talon ? 0.5 : BW; tube(x, j.knB, j.anB, 5.4 * TW, 4.4 * TW, look.boots || look.talon ? BB : LGB);
      if (look.talon) claw(j.anB, BT.sd); else { rc(x, j.anB[0] - 2, j.anB[1] - 1, 6, 3, BT.sd); rc(x, j.anB[0] - 2, j.anB[1] + 1, 6, 1, BT.dk); }
      tube(x, j.hip, j.knF, 6.6 * BW, 5.4 * BW, PA); tube(x, j.knF, j.anF, 5.4 * TW, 4.4 * TW, look.boots || look.talon ? BT : LG);
      if (look.greave || look.kneepad) { rc(x, j.knF[0] - 2, j.knF[1] - 2, 4, 4, MT.b); rc(x, j.knF[0] - 1, j.knF[1] - 2, 2, 1, MT.hi); }
      if (look.talon) claw(j.anF, BT.b); else {
        var bootTop = along(j.knF, j.anF, look.boots ? 0.35 : 0.62); // boot with folded cuff, toe cap and sole
        rc(x, bootTop[0] - 2.5, bootTop[1], 5, 2, BT.li);
        rc(x, j.anF[0] - 2, j.anF[1] - 1.5, 7, 3, BT.b); rc(x, j.anF[0] + 3, j.anF[1] - 1.5, 2, 1, BT.hi); rc(x, j.anF[0] - 2, j.anF[1] + 1, 7, 1, BT.dk);
      }
    }
    // ---- robe skirt / coat tails (back half)
    var skirt = torso === 'robe' || look.skirt, coatTail = torso === 'coat';
    function skirtRows(front) {
      var len = skirt ? 15 : 10;
      for (var r = 0; r <= len; r++) {
        var hw = 5.4 + r * (skirt ? 0.42 : 0.3), yy = j.hip[1] - 1 + r, sx0 = j.hip[0] + (j.anF[0] + j.anB[0] - 2 * j.hip[0]) * 0.12 * r / len;
        if (coatTail && front) { rc(x, sx0 + 1, yy, hw - 1, 1, r === len ? CL.dk : CL.b); rc(x, sx0 + hw - 1, yy, 1, 1, CL.li); continue; }
        rc(x, sx0 - hw, yy, hw * 2, 1, r === len ? (look.trim || CL.dk) : r < 2 ? CL.li : CL.b);
        rc(x, sx0 - hw, yy, 2, 1, CL.sd); rc(x, sx0 + hw - 1, yy, 1, 1, CL.li);
        if (r > 3 && r % 3 === 0) rc(x, sx0 - 1 + (r % 2), yy, 1, 2, CL.sd); // fold
      }
    }
    if ((skirt || coatTail) && !j.rotd) skirtRows(false);
    // ---- torso: rows along the lean, shaded across (back shadow, front light), style details
    var rows = 16, tw = dw ? 8.6 : 7.6;
    function hw(t) { return t < 0.12 ? tw - 0.4 + t * 3 : t < 0.42 ? tw - 0.2 : t < 0.78 ? tw - 0.2 - (t - 0.42) * 4.6 : tw - 1.8 + (t - 0.78) * 2.4; }
    var TM = torso === 'plate' ? MT : torso === 'leather' ? ramp(look.leather || '#7d5442') : bare || torso === 'bare' ? SK : CL;
    for (var k2 = 0; k2 <= rows; k2++) {
      var tt = k2 / rows, cxp = j.neck[0] + (j.hip[0] - j.neck[0]) * tt, cyp = j.neck[1] + (j.hip[1] - j.neck[1]) * tt, half = hw(tt), belt = tt > 0.8 && tt <= 0.9, hips = tt > 0.9;
      for (var xx = -half; xx < half; xx++) {
        var u = (xx + 0.5) / half, col = u < -0.75 ? TM.dk : u < -0.4 ? TM.sd : u > 0.6 ? (tt < 0.35 ? TM.hi : TM.li) : TM.b;
        if (hips) col = u < -0.4 ? PA.sd : u > 0.6 ? PA.li : PA.b;
        if (belt) col = u > 0.6 ? sh(look.belt || '#352322', 0.25) : (look.belt || '#352322');
        if (!belt && !hips) {
          if (torso === 'plate' && (k2 % 4 === 3 || Math.abs(xx) < 0.6 && tt > 0.15)) col = k2 % 4 === 3 ? TM.sd : TM.li; // plate seams, centre ridge
          if (torso === 'coat' && Math.abs(xx - 1) < 1.2 + tt * 2) col = u > 0 ? ramp(look.shirt || '#d6dee7').li : ramp(look.shirt || '#d6dee7').b; // open front, shirt
          if (torso === 'robe' && Math.abs(xx - 0.5) < 1) col = TR; // centre trim band
          if (torso === 'gi' && Math.abs(xx - (half - 1) + tt * half * 1.6) < 0.8) col = TM.dk; // wrap line
          if (torso === 'vest' && Math.abs(xx) < 2.2) col = ramp(look.shirt || '#d6dee7').b;
          if ((bare || torso === 'bare') && ((k2 === 5 && Math.abs(xx) < half - 1.5) || (tt > 0.45 && tt < 0.78 && Math.abs(xx) < 1 && k2 % 2))) col = SK.sd; // chest line, abs
          if (torso === 'leather' && Math.abs(xx) < 0.6 && k2 % 2) col = TM.dk; // stitching
          if (look.bones && Math.abs(xx + 0.5) > 1) { if (tt > 0.6) continue; if (tt > 0.12 && k2 % 2 === 0) col = '#160f12'; } // ribs over an open belly; the spine stays
        }
        x.fillStyle = col; x.fillRect(Math.round(cxp + xx), Math.round(cyp), 1, 1);
      }
      if (belt && k2 === Math.round(rows * 0.85)) { rc(x, cxp + 1, cyp - 1, 3, 3, look.buckle || '#ffd36b'); rc(x, cxp + 2, cyp, 1, 1, '#352322'); }
      if (belt && look.pouch && k2 === Math.round(rows * 0.85)) { rc(x, cxp - half + 1, cyp, 3, 4, '#624034'); rc(x, cxp - half + 1, cyp, 3, 1, '#9a6c52'); rc(x, cxp + half - 4, cyp, 3, 3, '#4a302a'); }
      if (torso === 'coat' && !belt && !hips && k2 % 4 === 2 && tt < 0.8) rc(x, cxp + 2.6 + tt * 2, cyp, 1, 1, TR); // buttons
    }
    var A = along(j.neck, j.hip, 0.06), B = along(j.neck, j.hip, 0.82);
    if (look.apron) { for (var ap = 0; ap < 18; ap++) { var pp = along(j.neck, j.hip, 0.3 + ap * 0.045); rc(x, pp[0] - 3.5, pp[1], 7, 1, ap > 15 ? sh(look.apron, -0.3) : ap % 5 === 0 ? sh(look.apron, -0.15) : look.apron); } rc(x, A[0] - 3, A[1] + 1, 1, 4, look.apron); rc(x, A[0] + 2, A[1] + 1, 1, 4, look.apron); }
    if (look.tabard) { for (var tb = 0; tb < 22; tb++) { var tp = along(j.neck, j.hip, 0.12 + tb * 0.05); rc(x, tp[0] - 2.5, tp[1], 5, 1, tb > 19 ? sh(look.tabard, -0.3) : look.tabard); } var em = along(j.neck, j.hip, 0.42); rc(x, em[0] - 0.5, em[1] - 3, 1, 6, look.emblem || TR); rc(x, em[0] - 2.5, em[1] - 1, 5, 1, look.emblem || TR); }
    if (look.strap) for (var st2 = 0; st2 <= 10; st2++) { var sp2 = along([A[0] + 4, A[1]], [B[0] - 4, B[1]], st2 / 10); rc(x, sp2[0], sp2[1], 2, 1, st2 === 5 ? '#d8ae88' : '#4a302a'); }
    if (look.xstrap) for (var st3 = 0; st3 <= 10; st3++) { var sp3 = along([A[0] - 4, A[1]], [B[0] + 4, B[1]], st3 / 10); rc(x, sp3[0], sp3[1], 2, 1, '#352322'); }
    if (look.sash) { for (var ss = 0; ss <= 10; ss++) { var sp4 = along([A[0] + 4, A[1] + 1], [B[0] - 4, B[1] - 1], ss / 10); rc(x, sp4[0], sp4[1], 3, 1, look.sash); } rc(x, B[0] - 5, B[1] + 1, 2, 5, look.sash); rc(x, B[0] - 3, B[1] + 1, 1, 4, sh(look.sash, -0.3)); }
    if (look.fur) for (var fu = -7; fu <= 7; fu++) rc(x, j.sho[0] + fu, j.sho[1] - 1 + Math.abs(fu) * 0.25 + (fu % 2 ? 1 : 0), 1, 2, fu % 3 ? look.fur : sh(look.fur, 0.3));
    if ((skirt || coatTail) && !j.rotd) skirtRows(true);
    // ---- neck, collar
    rc(x, j.neck[0] - 1, j.neck[1] - 2, 3, 3, SK.sd);
    if (look.collar) { rc(x, j.neck[0] - 3, j.neck[1] - 2, 6, 3, look.collar); rc(x, j.neck[0] + 1, j.neck[1] - 2, 2, 2, sh(look.collar, 0.3)); }
    // ---- head: shaded face, small mature features, hair styles, headgear
    var bald = look.bald;
    for (var hy = -5; hy <= 5; hy++) { var hw2 = Math.round(Math.sqrt(Math.max(0, 27 - hy * hy))); for (var hx = -hw2; hx <= hw2; hx++) { x.fillStyle = hx < -2 ? SK.sd : hx > 2 && hy > -2 && hy < 3 ? SK.li : SK.b; x.fillRect(Math.round(hc[0] + hx * fwd), Math.round(hc[1] + hy), 1, 1); } }
    rc(x, hc[0] + 1 * fwd - (fwd < 0 ? 4 : 0), hc[1] + 4, 4, 2, SK.b); rc(x, hc[0] + 1 * fwd - (fwd < 0 ? 4 : 0), hc[1] + 5, 4, 1, SK.sd); // jaw
    if (!p.lie) {
      var ex = hc[0] + 2.5 * fwd, ey = hc[1];
      if (look.bones) { rc(x, ex - 1, ey - 1, 3, 3, '#160f12'); rc(x, ex - 3.5 * fwd - 0.5, ey - 1, 2, 3, '#160f12'); rc(x, hc[0] + 4 * fwd, hc[1] + 1.5, 1, 1, '#160f12'); } // sockets, nose hole
      if (p.wince) { rc(x, ex - 1, ey, 3, 1, '#160f12'); rc(x, ex - 1, ey + 1, 1, 1, '#160f12'); } // squeezed shut
      else if (look.glowEye) { rc(x, ex - 0.5, ey, 2, 1, look.glowEye); rc(x, ex - 3.5 * fwd, ey, 1, 1, sh(look.glowEye, -0.2)); }
      else if (p.blink) rc(x, ex - 0.5, ey + 1, 2, 1, '#24181a');
      else { rc(x, ex - 0.5, ey, 2, 2, '#160f12'); rc(x, ex - 0.5, ey, 1, 1, look.eye || '#b0bccb'); rc(x, ex - 3 * fwd, ey + 0.5, 1, 1, '#24181a'); }
      rc(x, ex - 1, ey - 1.6, 3, 1, HR.dk); // brow
      rc(x, hc[0] + 4.6 * fwd, hc[1] + 1, 1, 2, SK.li); // nose
      if (p.wince) rc(x, hc[0] + 2 * fwd, hc[1] + 3, 3, 1, '#f4f7fa'); // gritted teeth
      else if (p.smear) { rc(x, hc[0] + 2.5 * fwd, hc[1] + 2.5, 2, 2, '#2e0b14'); rc(x, ex - 1, ey - 1, 3, 1, HR.dk); } // strike: shout, narrowed brow
      else rc(x, hc[0] + 3 * fwd, hc[1] + 3, 2, 1, SK.dk); // mouth
      rc(x, hc[0] - 1.6 * fwd, hc[1] + 0.5, 1, 2, SK.dk); // ear
    }
    if (look.mask) { rc(x, hc[0] - 1, hc[1] + 2, 7, 4, look.mask); rc(x, hc[0] + 2, hc[1] + 2, 3, 1, sh(look.mask, 0.3)); }
    if (look.beard || dw) for (var by = 1; by <= 6; by++) rc(x, hc[0] + 2 - (9 - by) / 2, hc[1] + 2 + by, 9 - by, 1, by === 6 ? HR.dk : by === 1 ? HR.li : HR.b);
    var cap = look.helm || look.hood || look.hat || look.crown;
    if (!bald && !look.helm && !look.hood) { // hair: 0 spiky, 1 swept, 2 bob, 3 long
      var hs = look.hs || 0;
      for (var yy = -6; yy <= (hs === 2 ? 3 : 0); yy++) { var w3 = Math.round(Math.sqrt(Math.max(0, 30 - yy * yy))); x.fillStyle = yy <= -5 ? HR.li : HR.b; x.fillRect(Math.round(hc[0] - w3), Math.round(hc[1] + yy), yy < -2 ? w3 * 2 + 1 : w3 + 1, 1); } // below the brow only the back half: the face stays clear
      rc(x, hc[0] - 5, hc[1] - 3, 2, hs === 2 ? 7 : 5, HR.sd); // back of head shade
      if (hs === 0) for (var sp = 0; sp < 4; sp++) rc(x, hc[0] - 4 + sp * 2.5, hc[1] - 8 + (sp % 2), 2, 3, sp % 2 ? HR.b : HR.li);
      if (hs === 1) { rc(x, hc[0] + 1, hc[1] - 4, 5, 2, HR.b); rc(x, hc[0] + 4, hc[1] - 3, 2, 2, HR.b); }
      if (hs === 3 && !look.dynHair) tube(x, [hc[0] - 4, hc[1]], [hc[0] - 6, hc[1] + 9], 3, 2, HR);
      if (look.ponytail) { tube(x, [hc[0] - 5, hc[1] - 2], [hc[0] - 9, hc[1] + 5], 3, 2, HR); rc(x, hc[0] - 6, hc[1] - 3, 2, 2, TR); }
      if (look.mohawk) for (var mh = -4; mh <= 2; mh++) rc(x, hc[0] + mh, hc[1] - 8 + Math.abs(mh + 1) * 0.4, 1, 3, mh % 2 ? HR.li : HR.b);
      rc(x, hc[0] - 3, hc[1] - 5, 4, 1, HR.hi); // shine
      rc(x, hc[0] + 2, hc[1] - 3, 3, 2, HR.b); // bangs
    }
    if (look.helm) {
      var HM = ramp(look.helm), ht2 = look.helmType || 'open';
      for (var my = -6; my <= (ht2 === 'great' ? 4 : 1); my++) { var mw = Math.round(Math.sqrt(Math.max(0, 34 - my * my))); for (var mx = -mw; mx <= mw; mx++) { x.fillStyle = my <= -5 ? HM.hi : mx < -2 ? HM.sd : mx > 2 ? HM.li : HM.b; x.fillRect(Math.round(hc[0] + mx), Math.round(hc[1] + my), 1, 1); } }
      if (ht2 === 'great') { rc(x, hc[0] + 1, hc[1] - 0.5, 5, 1, HM.dk); for (var vh = 0; vh < 3; vh++) rc(x, hc[0] + 2 + vh * 1.4, hc[1] + 1.5, 1, 1, HM.dk); }
      else { rc(x, hc[0] + 1, hc[1] - 1, 6, 1, HM.dk); rc(x, hc[0] + 3.5, hc[1] - 1, 1, 4, HM.b); }
      rc(x, hc[0] - 2, hc[1] - 5, 1, 1, '#f4f7fa');
      if (ht2 === 'horned') { tube(x, [hc[0] - 3, hc[1] - 4], [hc[0] - 7, hc[1] - 11], 3, 1, ramp('#d8ae88')); tube(x, [hc[0] + 3, hc[1] - 4], [hc[0] + 6, hc[1] - 11], 3, 1, ramp('#d8ae88')); }
      if (ht2 === 'dragon') { tube(x, [hc[0] - 2, hc[1] - 5], [hc[0] - 9, hc[1] - 8], 3, 1, HM); tube(x, [hc[0] + 4, hc[1] - 1], [hc[0] + 8, hc[1] + 1], 2, 1, HM); }
      if (look.plume) tube(x, [hc[0] - 1, hc[1] - 6], [hc[0] - 8, hc[1] - 10], 3, 2, ramp(look.plume));
      if (look.crest) rc(x, hc[0] - 1, hc[1] - 9, 2, 4, look.crest);
    } else if (look.hood) {
      var HD = ramp(look.hood);
      for (var oy2 = -7; oy2 <= 6; oy2++) { var ow = Math.round(Math.sqrt(Math.max(0, 50 - oy2 * oy2))); for (var ox2 = -ow - 1; ox2 <= (oy2 < -2 ? ow + 1 : 1); ox2++) { x.fillStyle = oy2 < -5 ? HD.li : ox2 < -3 ? HD.sd : HD.b; x.fillRect(Math.round(hc[0] + ox2), Math.round(hc[1] + oy2), 1, 1); } }
      rc(x, hc[0] + 1, hc[1] - 3, 6, 2, HD.dk); // shadow over the eyes
      if (look.hoodEars) { rc(x, hc[0] - 5, hc[1] - 10, 2, 4, HD.b); rc(x, hc[0] + 1, hc[1] - 10, 2, 4, HD.b); }
    }
    if (look.hat) {
      var HT = ramp(look.hat), type = look.hatType || 'wizard';
      if (type === 'wizard') for (var a2 = 0; a2 < 11; a2++) { var w4 = a2 === 0 ? 18 : 13 - a2 * 1.15; rc(x, hc[0] - w4 / 2 - a2 * 0.8, hc[1] - 5 - a2, w4, 1, a2 === 0 ? HT.dk : a2 === 2 ? TR : a2 % 3 === 1 ? HT.li : HT.b); }
      else if (type === 'brim') { rc(x, hc[0] - 9, hc[1] - 5, 18, 2, HT.sd); rc(x, hc[0] - 5, hc[1] - 9, 10, 4, HT.b); rc(x, hc[0] - 5, hc[1] - 9, 10, 1, HT.li); rc(x, hc[0] - 5, hc[1] - 6, 10, 1, TR); }
      else if (type === 'tricorne') { rc(x, hc[0] - 8, hc[1] - 6, 16, 2, HT.b); rc(x, hc[0] - 5, hc[1] - 9, 10, 3, HT.b); rc(x, hc[0] - 8, hc[1] - 7, 2, 2, HT.li); rc(x, hc[0] + 6, hc[1] - 7, 2, 2, HT.li); rc(x, hc[0] - 8, hc[1] - 5, 16, 1, TR); }
      else if (type === 'top') { rc(x, hc[0] - 7, hc[1] - 5, 14, 2, HT.dk); rc(x, hc[0] - 4, hc[1] - 13, 8, 8, HT.b); rc(x, hc[0] + 2, hc[1] - 13, 2, 8, HT.li); rc(x, hc[0] - 4, hc[1] - 7, 8, 1, TR); }
      else if (type === 'beret') { rc(x, hc[0] - 6, hc[1] - 7, 11, 3, HT.b); rc(x, hc[0] - 6, hc[1] - 7, 11, 1, HT.li); rc(x, hc[0] - 1, hc[1] - 9, 2, 2, HT.b); if (look.feather) tube(x, [hc[0] - 4, hc[1] - 7], [hc[0] - 9, hc[1] - 13], 2, 1, ramp(look.feather)); }
      else if (type === 'toque') { rc(x, hc[0] - 5, hc[1] - 6, 10, 2, '#d6dee7'); rc(x, hc[0] - 6, hc[1] - 12, 12, 6, '#f4f7fa'); rc(x, hc[0] - 6, hc[1] - 12, 3, 6, '#d6dee7'); }
      else if (type === 'cap') { rc(x, hc[0] - 5, hc[1] - 8, 10, 4, HT.b); rc(x, hc[0] - 5, hc[1] - 8, 10, 1, HT.li); rc(x, hc[0] + 3, hc[1] - 5, 5, 1, HT.dk); rc(x, hc[0] - 1, hc[1] - 7, 2, 2, TR); }
      else if (type === 'mitre') { for (var mi = 0; mi < 9; mi++) rc(x, hc[0] - 4 + mi * 0.3, hc[1] - 5 - mi, 8 - mi * 0.6, 1, mi % 3 === 0 ? TR : HT.b); }
      else if (type === 'helmet') { for (var fy = -7; fy <= -2; fy++) { var fw = Math.round(Math.sqrt(Math.max(0, 40 - (fy + 1) * (fy + 1)))); rc(x, hc[0] - fw, hc[1] + fy, fw * 2 + 1, 1, fy === -7 ? HT.li : HT.b); } rc(x, hc[0] - 7, hc[1] - 2, 15, 1, HT.dk); rc(x, hc[0] - 1, hc[1] - 6, 2, 3, TR); }
    }
    if (look.crown) { var CR = look.crown; rc(x, hc[0] - 4, hc[1] - 7, 9, 2, CR); for (var cw = 0; cw < 3; cw++) rc(x, hc[0] - 4 + cw * 4, hc[1] - 10, 1, 3, CR); rc(x, hc[0], hc[1] - 7, 1, 1, '#c4323a'); }
    if (look.circlet) { rc(x, hc[0] - 4, hc[1] - 4, 9, 1, look.circlet); rc(x, hc[0] + 2, hc[1] - 5, 2, 2, look.gem || '#6fe4dc'); }
    if (look.band && !look.helm) { rc(x, hc[0] - 5, hc[1] - 4, 11, 2, look.band); rc(x, hc[0] - 6, hc[1] - 3, 2, 1, sh(look.band, -0.3)); if (look.bandTail) { tube(x, [hc[0] - 6, hc[1] - 3], [hc[0] - 11, hc[1] + 1], 2, 1, ramp(look.band)); } }
    if (look.ears) tube(x, [hc[0] - 1.5 * fwd, hc[1] + 1], [hc[0] - 6 * fwd, hc[1] - 3], 2.4, 1, SK); // long pointed ears
    if (look.horns) { tube(x, [hc[0] - 2, hc[1] - 5], [hc[0] - 6, hc[1] - 10], 2, 1, ramp(look.horns)); tube(x, [hc[0] + 2, hc[1] - 5], [hc[0] + 4, hc[1] - 10], 2, 1, ramp(look.horns)); }
    if (look.goggles) { rc(x, hc[0] - 5, hc[1] - 4, 11, 1, '#352322'); rc(x, hc[0] + 0, hc[1] - 5, 3, 3, '#b98a68'); rc(x, hc[0] + 1, hc[1] - 4, 1, 1, '#bff8ff'); rc(x, hc[0] + 3, hc[1] - 5, 3, 3, '#b98a68'); rc(x, hc[0] + 4, hc[1] - 4, 1, 1, '#bff8ff'); }
    if (look.glasses) { rc(x, hc[0] + 1, hc[1] - 1, 3, 3, '#ffd36b'); rc(x, hc[0] + 2, hc[1], 1, 1, '#d6dee7'); rc(x, hc[0] - 1, hc[1], 2, 1, '#ffd36b'); }
    if (look.eyepatch) { rc(x, hc[0] + 1.5, hc[1] - 0.5, 3, 3, '#160f12'); rc(x, hc[0] - 4, hc[1] - 2, 6, 1, '#160f12'); }
    if (look.veil) for (var vy = -6; vy <= 8; vy++) rc(x, hc[0] - 6, hc[1] + vy, 3, 1, vy % 2 ? look.veil : sh(look.veil, 0.25));
    if (look.halo) { rc(x, hc[0] - 4, hc[1] - 11, 9, 1, '#fff0a8'); rc(x, hc[0] - 5, hc[1] - 10, 1, 1, '#fff0a8'); rc(x, hc[0] + 5, hc[1] - 10, 1, 1, '#fff0a8'); }
    // ---- shield (back hand) in front of the torso
    if (look.shield || look.weapon === 'shield') {
      var spp = p.shieldUp ? [j.haB[0] + 5, j.haB[1] - 3] : [j.haB[0] + 2, j.haB[1] - 1], SC2 = ramp(look.shieldCol || '#8d9bb0');
      for (var syy = -9; syy <= 7; syy++) { var shw = syy < 2 ? 5.5 : 5.5 - (syy - 1) * 0.95; rc(x, spp[0] - shw - 1, spp[1] + syy, shw * 2 + 2, 1, SC2.dk); rc(x, spp[0] - shw, spp[1] + syy, shw * 2, 1, syy < -7 ? SC2.hi : syy < -3 ? SC2.li : SC2.b); rc(x, spp[0] - shw, spp[1] + syy, 1, 1, SC2.sd); }
      rc(x, spp[0] - 0.5, spp[1] - 6, 2, 10, look.emblem || '#ffd36b'); rc(x, spp[0] - 3, spp[1] - 3, 7, 2, look.emblem || '#ffd36b');
    }
    // ---- near arm (+ pauldron, bracer, gauntlet)
    tube(x, j.sho, j.elF, 5.2 * BW, 4.4 * BW, ARM); tube(x, j.elF, j.haF, 4.4 * BW, 3.6 * BW, ARM);
    if (look.bracer || look.wraps) { var b0 = along(j.elF, j.haF, 0.45), b1 = along(j.elF, j.haF, 0.9); tube(x, b0, b1, 4, 3.6, look.wraps ? ramp('#d6dee7') : ramp(look.bracer)); if (look.wraps) rc(x, b0[0], b0[1], 1, 1, '#8d9bb0'); }
    else rc(x, along(j.elF, j.haF, 0.78)[0] - 1.5, along(j.elF, j.haF, 0.78)[1] - 1, 3, 2, ARM.sd); // cuff
    if (look.pauld || torso === 'plate') { var PD = ramp(look.pauldCol || MT.b), big = look.pauld === 2; for (var pd = -3; pd <= 2; pd++) { var pw = (big ? 4.5 : 3.5) - Math.max(0, pd) * 0.7; rc(x, j.sho[0] - pw, j.sho[1] + pd, pw * 2 + 1, 1, pd === -3 ? PD.hi : pd < 0 ? PD.li : PD.b); } rc(x, j.sho[0] - 1, j.sho[1] - 2, 2, 1, '#f4f7fa'); }
    else rc(x, j.sho[0] - 2, j.sho[1] - 1, 4, 2, ARM.li);
    rc(x, j.haF[0] - 1.5, j.haF[1] - 1.5, 3, 3, look.gauntlet || SK.b); rc(x, j.haF[0] + 0.5, j.haF[1] + 0.5, 1, 1, look.gauntlet ? sh(look.gauntlet, -0.3) : SK.sd);
    // ---- weapon
    var wp = look.weapon && look.weapon !== 'shield' ? look.weapon : null, wAng = p.w; GLOWC = p.gc || look.orb || '#7ab8ff';
    if (wp) {
      if (wAng == null) wAng = UPRIGHT[wp] ? 160 : j.fa + 35;
      if (wp === 'bow') wAng = 90;
      OPEN = p.open > 0.5; var ends = drawWeapon(x, wp, j.haF, wAng, look);
      if (wp === 'bow' && ends) { var pull = p.bow ? j.haB : null; seg(x, ends.top, pull || ends.bot, 1, '#f4f7fa'); if (pull) { seg(x, pull, ends.bot, 1, '#f4f7fa'); seg(x, pull, [pull[0] + 18, pull[1]], 1, '#b98a68'); dot(x, [pull[0] + 18, pull[1]], 3, 2, STEEL); } }
    }
    if (look.spirit) { x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(160,255,220,0.35)'; x.fillRect(0, 0, CW, CH); x.globalCompositeOperation = 'source-over'; }
    S().rimLight(c);
    S().outline(c);
    // ---- after the outline: element aura, smears, casting sparks
    if (look.aura && AURA[look.aura] && !p.lie) {
      var AC = AURA[look.aura], au = look.aura, t0 = (fi || 0) * 0.9;
      for (var ai = 0; ai < 7; ai++) {
        var ph = t0 + ai * 2.1, rx = j.hip[0] + Math.sin(ph * 1.3 + ai) * 9, ry = j.hip[1] - 6 - ((ph * 5 + ai * 7) % 26);
        x.fillStyle = ai % 2 ? AC[0] : AC[1]; x.globalAlpha = 0.55 + 0.45 * (ai % 3) / 2;
        if (au === 'bolt') { x.fillRect(Math.round(rx), Math.round(ry), 1, 2); x.fillRect(Math.round(rx) + 1, Math.round(ry) + 2, 1, 2); }
        else if (au === 'wind') x.fillRect(Math.round(rx - 2), Math.round(ry), 4, 1);
        else if (au === 'blood' || au === 'poison') x.fillRect(Math.round(rx), Math.round(j.hip[1] - 20 + ((ph * 4 + ai * 5) % 22)), 1, 2);
        else x.fillRect(Math.round(rx), Math.round(ry), ai % 3 ? 1 : 2, ai % 3 ? 1 : 2);
      }
      x.globalAlpha = 1;
    }
    if (p.smear === 'fist' || p.smear === 'fistB' || p.smear === 'kick') { var hd = p.smear === 'fist' ? j.haF : p.smear === 'kick' ? j.anF : j.haB; for (var q2 = 0; q2 < (p.smear === 'kick' ? 6 : 4); q2++) { x.fillStyle = 'rgba(255,255,255,' + (0.85 - q2 * 0.14) + ')'; x.fillRect(Math.round(hd[0] - 4 - q2 * 3), Math.round(hd[1] - 2 + (q2 - 1.5) * 2), 4, 1); } }
    else if (p.smear === 'burst' || p.smear === 'circle' || (p.smear && wp)) smear(x, p.smear, j, wp, wAng); // body-move smears (strings above) never reach the arc code
    if (p.glow) {
      var gc = GLOWC, gh = wp && /staff|sundial|fork|brush/.test(wp) ? wpt(j.haF, wAng, weaponLen(wp) / K - 1, 0) : j.haF;
      for (var g = 0; g < 6 + p.glow * 4; g++) { var ga = g * 2.4 + p.glow, gr = 3 + (g % 4) + p.glow * 1.5; x.globalAlpha = 0.45 + 0.55 * ((g + p.glow) % 2); x.fillStyle = g % 3 ? gc : '#ffffff'; x.fillRect(Math.round(gh[0] + Math.cos(ga) * gr), Math.round(gh[1] + Math.sin(ga) * gr), g % 4 ? 1 : 2, g % 4 ? 1 : 2); }
      x.globalAlpha = 1;
    }
    return { c: c, j: j };
  }
  function smear(x, sm, j, wp, wAng) {
    if (sm === 'line' || sm === 'arrow') { var tip = wpt(j.haF, wAng, weaponLen(wp) / K, 0); for (var i = 1; i < 14; i++) { x.fillStyle = 'rgba(255,255,255,' + (0.75 - i * 0.05).toFixed(2) + ')'; x.fillRect(Math.round(tip[0] - i * 2), Math.round(tip[1] + (i % 4 === 0 ? 1 : 0)), 3, 1); x.fillRect(Math.round(tip[0] - i * 2.2), Math.round(tip[1] - 3 + (i % 3)), 2, 1); } return; }
    if (sm === 'circle') { // a spell circle seen edge-on in front of the casting hand: outer ring, inner ring, glyph ticks
      var hb = j.haB;
      for (var r = 0; r < 24; r++) { var ra = r / 24 * Math.PI * 2; x.fillStyle = r % 6 ? GLOWC : '#ffffff'; x.fillRect(Math.round(hb[0] + 7 + Math.cos(ra) * 3), Math.round(hb[1] + Math.sin(ra) * 8), 1, 1); if (r % 2) { x.fillStyle = GLOWC; x.fillRect(Math.round(hb[0] + 7 + Math.cos(ra) * 1.5), Math.round(hb[1] + Math.sin(ra) * 4.5), 1, 1); } }
      x.fillStyle = '#ffffff'; x.fillRect(Math.round(hb[0] + 7), Math.round(hb[1] - 1), 1, 3); return;
    }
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
    if (!cache[key]) { if (++cacheN > 1200) { cache = {}; jcache = {}; cacheN = 1; } var r = draw(look, A.frames[i], i); cache[key] = S().snap(r.c); jcache[key] = r.j; } // ~37 MB of 96x80 frames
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
  return { frame: frame, joints: joints, index: index, attackAnim: attackAnim, idleAnim: idleAnim, dodgeAnim: dodgeAnim, guardAnim: guardAnim, P: P, keys: keys,
    base: function (w) { return ATK[w] || 'punch'; }, CHAIN: CHAIN, KIND: KIND, STANCE: { slash: SW, stab: DG, smash: AX, thrust: SP, shoot: BW, bolt: ST, tome: BK, shove: SH, punch: FI }, weapon: drawWeapon, ANIM: ANIM, CW: CW, CH: CH, FX: FX, FY: FY, K: K,
    ramp: ramp, tube: tube, rc: rc };
})();
