// Skeletal pixel rig for humanoids (players, NPCs, humanoid monsters) at 24 px/m. Poses are keyframes of joint angles
// (lean, shoulder/elbow, hip/knee, weapon) sampled with easing into many frames, rasterised pixel by pixel with face,
// cloth folds, armour plates and a rim light, then cached. Capes, long hair and scarves are left to the renderer's cloth
// simulation (joint anchors are exported). Facing right; the caller mirrors.
var O = globalThis.O || (globalThis.O = {});

O.rig = O.part('O.rig=', function () {
  var K = 1.5, CW = 96, CH = 80, FX = 40, FY = 74; // scale vs. the 16 px rig, canvas, foot anchor (feet bottom row = FY - 1)
  var D = Math.PI / 180, cache = new Map(), jcache = {};
  function dir(a) { return [Math.sin(a * D), Math.cos(a * D)]; } // 0 = down, 90 = forward, 180 = up
  function S() { return O.sprites; }

  // ---------------- poses & animations ----------------
  var BASE = { lean: 0, tilt: 0, aB: -8, eB: 12, aF: 8, eF: 12, hB: -4, kB: 0, hF: 4, kF: 0, w: null, rot: 0, air: 0, dy: 0, slide: 0,
    smear: null, glow: 0, bow: 0, aim: 0, back: 0, tail: 0, wing: 0, shieldUp: 0, lie: 0, blink: 0, wince: 0, open: 0, gc: null };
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
  // a job's own way of standing: base pose, plus what breathing b (-1..1) and the frame i add to it
  function stance(o, fn, blink) { return { fps: 8, loop: true, frames: cyc(12, function (p, i) { var b = Math.sin(p), q = { rest: 1, dy: b > 0.3 ? 1 : 0, blink: i === (blink || 6) ? 1 : 0 }, k, e = fn ? fn(b, i, p) : null; for (k in o) q[k] = o[k]; for (k in e) q[k] = (typeof o[k] === 'number' && k !== 'dy' ? o[k] : 0) + e[k]; return q; }) }; }
  var ANIM = {
    idle_plant: stance({ aF: 30, eF: 60, w: 3, aB: 27, eB: 66, hF: 14, kF: -3, hB: -14, kB: -3, lean: 1 }, function (b) { return { aF: b, aB: b }; }), // both hands on a planted weapon
    idle_cross: stance({ aF: 34, eF: 104, w: 236, back: 1, aB: 28, eB: 114, hF: 11, hB: -11, lean: -3, tilt: -2 }, function (b) { return { aF: b, aB: b }; }), // arms folded
    idle_vow: stance({ aF: 38, eF: 86, w: 179, aB: 10, eB: 24, hF: 6, hB: -6 }, function (b) { return { aF: b }; }), // blade upright before the face
    idle_post: stance({ aF: 38, eF: 42, w: 179, aB: -12, eB: 16, hF: 8, hB: -8, lean: -1 }, function (b) { return { aF: b }; }), // a long weapon stood beside the body
    idle_perch: stance({ aF: 26, eF: 34, w: 172, aB: 92, eB: 74, hF: 10, hB: -10, lean: -3, tilt: -9 }, function (b) { return { aB: b * 3, eB: -b * 4, tilt: -b * 2 }; }), // the forearm held up for a dragon to come down on
    idle_kneel: stance({ hF: 80, kF: -84, hB: -10, kB: -98, lean: 4, aF: 82, eF: 4, aB: 58, eB: 70, w: 92 }, function (b) { return { aF: b * 2, tilt: b }; }),
    idle_aim: stance({ aF: 88, eF: 2, aB: 84, eB: 150, bow: 1, w: 90, lean: -3, hF: 16, kF: -7, hB: -18, kB: -6 }, function (b) { return { aF: b, aB: b }; }),
    idle_sky: stance({ aF: 132, eF: 2, aB: 126, eB: 152, bow: 1, aim: 134, w: 134, lean: -10, tilt: -12, hF: 18, kF: -10, hB: -20, kB: -6 }, function (b) { return { aF: b, aB: b }; }),
    idle_prowl: stance({ lean: 40, tilt: -24, aF: 34, eF: 24, w: 74, aB: 8, eB: 14, hF: 54, kF: -92, hB: -4, kB: -74 }, function (b) { return { aF: b * 4, lean: b * 2 }; }),
    idle_twirl: stance({ aF: 60, eF: 36, w: 90, aB: -18, eB: 40, hF: 13, kF: -6, hB: -13, kB: -6, lean: 1 }, function (b, i) { return { w: i * 30, aF: b * 4 }; }), // the weapon spun round the hand, a turn per loop
    idle_fence: stance({ lean: -4, aF: 72, eF: 24, w: 87, aB: -104, eB: -46, hF: 34, kF: -40, hB: -32, kB: -10 }, function (b) { return { aF: b * 3, w: b * 3 }; }),
    idle_high: stance({ aF: 112, eF: 66, w: 222, aB: 100, eB: 78, lean: 2, hF: 22, kF: -18, hB: -20, kB: -8 }, function (b) { return { aF: b * 2, aB: b * 2, w: b * 2 }; }),
    idle_calm: stance({ aF: 10, eF: 16, w: 24, aB: -14, eB: 22, hF: 9, hB: -9, lean: -1, tilt: 2 }, function (b) { return { aF: b * 2, aB: -b * 2 }; }),
    idle_lotus: stance({ air: 1, hF: 88, kF: -150, hB: 68, kB: -142, aF: 30, eF: 44, w: 168, aB: 40, eB: 40 }, function (b) { return { dy: 5 + Math.round(b * 1.6) }; }), // cross-legged above the ground
    idle_pray: stance({ lean: 2, tilt: 9, aF: 42, eF: 98, aB: 44, eB: 96, w: 176, hF: 5, hB: -5 }, function (b) { return { eF: b * 2, eB: b * 2 }; }),
    idle_open: stance({ lean: -4, tilt: -5, aF: 58, eF: 24, w: 152, aB: 82, eB: 20, hF: 8, hB: -8 }, function (b) { return { aF: b * 5, aB: b * 6, wing: b * 0.6 }; }),
    idle_hip: stance({ lean: -3, aF: -46, eF: 112, w: 342, aB: 62, eB: 56, hF: 13, kF: -2, hB: -7, kB: -7 }, function (b) { return { aB: b * 3, tilt: b * 2 }; }),
    idle_salute: stance({ lean: -2, aF: 4, eF: 14, w: 14, aB: 104, eB: 136, hF: 4, hB: -4 }, function (b) { return { aB: b }; }),
    idle_point: stance({ lean: -4, tilt: -3, aF: -40, eF: 104, w: 340, aB: 88, eB: 2, hF: 17, kF: -6, hB: -15, kB: -4 }, function (b) { return { aB: b * 3 }; }),
    idle_hunch: stance({ lean: 20, tilt: 9, aF: 46, eF: 60, w: 166, aB: 62, eB: 54, hF: 24, kF: -34, hB: -10, kB: -30 }, function (b) { return { eF: b * 5, eB: -b * 6 }; }),
    idle_tinker: stance({ lean: 9, tilt: 11, aF: 40, eF: 64, w: 150, aB: 50, eB: 64, hF: 8, hB: -8 }, function (b, i, p) { return { eF: Math.sin(p * 3) * 6, eB: -Math.sin(p * 3) * 4 }; }),
    idle_wave: stance({ lean: -2, aF: 12, eF: 26, w: 30, aB: 128, eB: 26, hF: 7, hB: -7 }, function (b, i, p) { return { aB: Math.sin(p * 2) * 10, eB: -Math.sin(p * 2) * 16, tilt: b * 3 }; }),
    idle_strum: stance({ lean: -4, aF: 26, eF: 66, w: 300, aB: 66, eB: 40, hF: 9, hB: -9 }, function (b, i, p) { return { eF: Math.sin(p * 2) * 12, tilt: b * 5 }; }),
    idle_look: stance({ lean: 6, tilt: -3, aF: 12, eF: 34, w: 40, aB: 92, eB: 132, hF: 18, kF: -12, hB: -14, kB: -6 }, function (b) { return { tilt: b * 5 }; }), // hand shading the brow
    idle_think: stance({ lean: 1, tilt: 5, aF: 30, eF: 82, w: 160, aB: 36, eB: 134, hF: 7, hB: -7 }, function (b) { return { tilt: b * 2 }; }),
    idle_orate: stance({ lean: -4, tilt: -5, aF: 30, eF: 66, w: 150, aB: 86, eB: 34, hF: 11, hB: -9 }, function (b) { return { aB: b * 18, eB: -b * 10 }; }),
    idle_brace: stance({ lean: 11, aF: 34, eF: 62, w: 92, aB: 66, eB: 40, shieldUp: 1, hF: 38, kF: -52, hB: -26, kB: -30 }, function (b) { return { aF: b * 2 }; }),
    idle_lowspear: stance({ lean: 17, tilt: -8, aF: 40, eF: 22, w: 66, aB: 14, eB: 62, hF: 40, kF: -56, hB: -24, kB: -32 }, function (b) { return { aF: b * 2, w: b * 2 }; }),
    idle_back: stance({ lean: 2, aF: 128, eF: -112, w: 240, back: 1, aB: 58, eB: 30, hF: 16, kF: -6, hB: -16, kB: -6 }, function (b) { return { aB: b * 5 }; }),
    idle_rifle: stance({ lean: 4, aF: 36, eF: 50, w: 84, aB: 62, eB: 26, hF: 15, kF: -8, hB: -15, kB: -6 }, function (b) { return { aF: b, aB: b }; }),
    idle_grab: stance({ lean: 15, tilt: -6, aF: 58, eF: 38, w: 120, aB: 86, eB: 26, hF: 36, kF: -48, hB: -26, kB: -32 }, function (b) { return { aF: b * 7, aB: -b * 6 }; }),
    idle_victory: stance({ lean: -5, tilt: -8, aF: 122, eF: 14, w: 172, aB: 216, eB: 10, hF: 15, hB: -13 }, function (b) { return { aF: b * 5, aB: b * 4 }; }),
    idle_champ: stance({ lean: -4, tilt: -8, aF: -38, eF: 100, w: 300, aB: 138, eB: 22, hF: 15, hB: -14 }, function (b) { return { aB: b * 4, tilt: b * 2 }; }), // one fist straight up
    idle_knuckle: stance({ lean: 38, tilt: -26, aF: 2, eF: 8, w: 60, aB: 26, eB: 6, hF: 46, kF: -70, hB: -6, kB: -60 }, function (b) { return { lean: b * 2, tilt: -b * 2 }; }), // on the knuckles like an ape
    idle_wall: stance({ lean: 9, aF: -46, eF: 58, w: 250, aB: 70, eB: 36, shieldUp: 1, hF: 38, kF: -52, hB: -26, kB: -30 }, function (b) { return { aF: b * 3, w: b * 3 }; }), // behind the shield, the weapon drawn back
    idle_timid: stance({ lean: -4, tilt: 6, aF: 14, eF: 44, w: 66, aB: 54, eB: 74, shieldUp: 1, hF: 14, kF: -24, hB: -6, kB: -22 }, function (b, i) { return { dy: i % 3 === 1 ? 1 : 0, aB: b * 2 }; }), // trembling behind the shield
    idle_set: stance({ lean: 28, tilt: -16, aF: -16, eF: 62, w: 116, aB: 22, eB: 14, hF: 80, kF: -114, hB: 30, kB: -106 }, function (b) { return { aB: b * 3, tilt: b * 3 }; }), // squatting over something on the ground
    idle_crane: stance({ lean: 2, aF: 46, eF: 104, w: 150, aB: 70, eB: 60, hF: 74, kF: -92, hB: -4, kB: -4 }, function (b) { return { hF: b * 4, kF: b * 5 }; }), // one knee up, ready to kick
    idle_horse: stance({ lean: 3, aF: -34, eF: 118, aB: 82, eB: 6, w: 300, hF: 46, kF: -54, hB: -40, kB: -30 }, function (b) { return { aB: b * 3, aF: b * 2 }; }), // fist at the hip, palm out
    idle_ready: stance({ lean: 5, tilt: 3, aF: 54, eF: 2, aB: 50, eB: 124, bow: 1, aim: 54, w: 54, hF: 17, kF: -10, hB: -16, kB: -8 }, function (b) { return { aF: b * 2, aim: b * 2, w: b * 2 }; }), // an arrow on the string, pointed at the ground
    idle_enchant: stance({ lean: -2, aF: 62, eF: 70, w: 92, aB: 84, eB: 30, hF: 13, hB: -13 }, function (b, i) { return { aB: b * 8, glow: i % 4 === 1 ? 1 : 0 }; }), // the free hand runs along the raised blade
    idle_reverse: stance({ lean: 15, tilt: -9, aF: 44, eF: 86, w: 268, aB: -24, eB: 46, hF: 38, kF: -54, hB: -26, kB: -32 }, function (b) { return { aF: b * 3, w: b * 3 }; }), // reverse grip across the chest
    idle_peek: stance({ lean: 11, aF: 38, eF: 136, w: 150, aB: 48, eB: 128, hF: 22, kF: -26, hB: -20, kB: -18 }, function (b, i, p) { return { dy: Math.abs(Math.sin(p)) > 0.5 ? 1 : 0, lean: b * 3 }; }),
    idle: { fps: 8, loop: true, frames: cyc(12, function (p, i) { var b = Math.sin(p); return { dy: b > 0.3 ? 1 : 0, aF: 4 + b * 3, aB: -10 - b * 3, eF: 20 + b * 4, eB: 16 + b * 2, hF: 9, kF: -3, hB: -9, kB: -3, tilt: b * 2, wing: b * 0.3, tail: b, blink: i === 8 ? 1 : 0 }; }) },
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
    ride: { fps: 8, loop: true, frames: cyc(12, function (p, i) { var b = Math.sin(p); return { air: 1, lean: 14 + b * 2, tilt: -6, aF: 62 + b * 4, eF: 18, w: 60, aB: 56 + b * 4, eB: 24, hF: 66, kF: -62, hB: 58, kB: -58, dy: b > 0.3 ? 1 : 0, blink: i === 6 ? 1 : 0 }; }) }, // astride the dragon, leaning into the wind
    // family stances (idle variants): every job family stands and breathes its own way
    idle_guard: { fps: 8, loop: true, frames: cyc(12, function (p, i) { var b = Math.sin(p); return { lean: 4, aF: 52 + b * 2, eF: 40, w: 72 + b * 3, aB: 62, eB: 50, hF: 14, kF: -18, hB: -14, kB: -14, shieldUp: 1, dy: b > 0.3 ? 1 : 0, blink: i === 6 ? 1 : 0 }; }) },
    idle_heavy: { fps: 8, loop: true, frames: cyc(12, function (p, i) { var b = Math.sin(p); return { lean: 3, aF: 128 + b * 3, eF: -112, w: 234 + b * 3, back: 1, aB: -16 - b * 3, eB: 18, hF: 18, kF: -6, hB: -18, kB: -4, dy: b > 0.3 ? 1 : 0, tilt: b, blink: i === 5 ? 1 : 0 }; }) },
    idle_spear: { fps: 8, loop: true, frames: cyc(12, function (p, i) { var b = Math.sin(p); return { lean: 8, aF: 72 + b * 2, eF: 22, w: 84 + b * 2, aB: 58, eB: 42, hF: 22, kF: -22, hB: -22, kB: -12, dy: b > 0.3 ? 1 : 0, blink: i === 3 ? 1 : 0 }; }) },
    idle_bow: { fps: 8, loop: true, frames: cyc(12, function (p, i) { var b = Math.sin(p); return { lean: 2, aF: 58 + b * 3, eF: 8, aB: 22 + b * 2, eB: 48, hF: 10, hB: -10, dy: b > 0.3 ? 1 : 0, tilt: b * 1.5, blink: i === 6 ? 1 : 0 }; }) },
    idle_crouch: { fps: 10, loop: true, frames: cyc(12, function (p, i) { var b = Math.sin(p); return { lean: 14, aF: -26 + b * 4, eF: 62, w: 70, aB: 48 - b * 4, eB: 66, hF: 40, kF: -62, hB: -8, kB: -52, dy: b > 0 ? 1 : 0, blink: i === 2 ? 1 : 0 }; }) },
    idle_caster: { fps: 8, loop: true, frames: cyc(12, function (p, i) { var b = Math.sin(p); return { lean: -2, aF: 28, eF: 22, w: 172, aB: 62 + b * 8, eB: 40 - b * 6, hF: 6, hB: -6, glow: i % 6 === 1 ? 1 : 0, dy: b > 0.3 ? 1 : 0, tilt: -b, blink: i === 6 ? 1 : 0 }; }) },
    idle_fight: { fps: 12, loop: true, frames: cyc(9, function (p, i) { var b = Math.sin(p); return { lean: 8, aF: 42 + b * 6, eF: 112, aB: 30 - b * 6, eB: 122, hF: 22, kF: -24, hB: -22, kB: -14, dy: Math.abs(b) > 0.5 ? 1 : 0 }; }) },
    idle_iai: { fps: 6, loop: true, frames: cyc(12, function (p, i) { var b = Math.sin(p); return { lean: 12, aF: 22, eF: 34, w: 248 + b * 2, aB: 40, eB: 80, hF: 32, kF: -42, hB: -26, kB: -20, dy: b > 0.4 ? 1 : 0, blink: i === 4 ? 1 : 0 }; }) },
    idle_command: { fps: 8, loop: true, frames: cyc(12, function (p, i) { var b = Math.sin(p); return { lean: -3, aF: 24 + b * 2, eF: 88, aB: -34, eB: 104, hF: 6, hB: -6, dy: b > 0.4 ? 1 : 0, tilt: -1, blink: i === 5 ? 1 : 0 }; }) },
    idle_read: { fps: 8, loop: true, frames: cyc(12, function (p, i) { var b = Math.sin(p); return { lean: 3, tilt: 5, aF: 38, eF: 78 + b, aB: 44, eB: 74 + b * 4, hF: 7, hB: -7, dy: b > 0.3 ? 1 : 0, blink: i === 6 ? 1 : 0 }; }) },
    idle_trade: { fps: 8, loop: true, frames: cyc(12, function (p, i) { var b = Math.sin(p); return { lean: -3, aF: 30, eF: 70 + b * 3, aB: 62 + b * 7, eB: 34 - b * 8, hF: 9, hB: -9, dy: b > 0.3 ? 1 : 0, tilt: -b * 2, blink: i === 7 ? 1 : 0 }; }) },
    idle_float: { fps: 8, loop: true, frames: cyc(12, function (p, i) { var b = Math.sin(p); return { air: 1, lean: 5, tilt: 2, aF: 26 + b * 5, eF: 40, w: 168, aB: 52 + b * 8, eB: 30, hF: 20, kF: -44 + b * 4, hB: -4, kB: -30 - b * 4, dy: Math.round(b * 1.6), wing: b * 0.6, tail: b, blink: i === 6 ? 1 : 0 }; }) },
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
  var LONGT = { great: 1, hayfork: 1, spade: 1, crook: 1, broom: 1, pole: 1, tree: 1, scope: 1, scale: 1, pick: 1 }, GUN = { cross: 1, scope: 1, gun: 1, launcher: 1, flask: 1 }; // long tools; bow makes that rest at the hip
  var UPRIGHT = { spear: 1, staff: 1, aeolus_vane: 1, morpheus_net: 1, solarium_sundial: 1, prism_fork: 1, iris_brush: 1 };
  // every family: its own stance, and a signature move on alternate hits when the weapon suits it (melee / cast / bow)
  var FAM_IDLE = { knight: 'idle_guard', warrior: 'idle_heavy', farm: 'idle_heavy', craft: 'idle_heavy', lancer: 'idle_spear', archer: 'idle_bow', huntsman: 'idle_bow',
    rogue: 'idle_crouch', mage: 'idle_caster', summoner: 'idle_caster', cleric: 'idle_caster', academic: 'idle_read', econ: 'idle_trade', unique: 'idle_caster',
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
  function idleAnim(fam, job) { var J = job && S().jobLook(job); return (J && J.idle) || FAM_IDLE[fam] || 'idle'; } // a job's own stance first
  function guardAnim(weapon, shield) { return shield ? 'guard' : !weapon ? 'guard_fist' : UPRIGHT[weapon] || weapon === 'bow' ? 'guard_pole' : 'guard'; }
  var FAM_DODGE = { knight: 'dodge', warrior: 'dodge', lancer: 'dodge', farm: 'dodge', craft: 'dodge', martial: 'dodge_slide', rogue: 'dodge_slide', huntsman: 'dodge_slide' };
  function dodgeAnim(fam) { return FAM_DODGE[fam] || 'dodge_step'; } // heavy kit rolls, brawlers and skirmishers slide, the rest step-dash

  // ---------------- weapon reach (for smears and glows; the weapons themselves are shaped in client/figure.js) ----------------
  var GLOWC = '#7ab8ff'; // energy colour of the frame
  function wpt(h, ang, a, b) { var u = dir(ang); a *= K; b *= K; return [h[0] + u[0] * a + u[1] * b, h[1] + u[1] * a - u[0] * b]; }
  function weaponLen(w) { return ({ spear: 19, aeolus_vane: 19, morpheus_net: 18, staff: 15, solarium_sundial: 15, prism_fork: 13, iris_brush: 13, axe: 12, goliath_hammer: 12, hammer: 12, wreck_anchor: 12, atlantis_key: 11, ceres_scythe: 15, scythe: 15, dagger: 7, red_hwatu: 6 }[w] || 13) * K; }

  // ---------------- skeleton ----------------
  // proportions: about 47 px tall, head ~1/5 of the height (dwarves stockier)
  // body builds, so jobs differ in mass and height, not only in colour: leg, torso and arm length, limb thickness, half widths of chest, waist and hips
  var BUILD = {}, DWARF = {};
  [['normal', 1, 1, 1, 1, 5.5, 4.3, 4.8], ['heavy', 0.95, 1.05, 1.02, 1.22, 7, 6.2, 6], ['brute', 0.98, 1.12, 1.1, 1.42, 8, 5.6, 5.3], ['athletic', 1.03, 1.03, 1.02, 1.12, 6.4, 4.6, 5],
    ['slim', 1.07, 0.97, 1, 0.86, 4.8, 3.5, 4.2], ['tall', 1.13, 1.1, 1.07, 0.94, 5.2, 4, 4.6], ['stout', 0.84, 0.98, 0.95, 1.1, 6.4, 7.4, 6.4], ['small', 0.8, 0.84, 0.86, 0.9, 4.7, 4, 4.4]].forEach(function (b) {
    BUILD[b[0]] = { leg: b[1], tor: b[2], arm: b[3], limb: b[4], ch: b[5], wa: b[6], hp: b[7] };
    DWARF[b[0]] = { leg: b[1], tor: b[2] * 0.86, arm: b[3], limb: b[4] * 1.12, ch: b[5] + 1, wa: b[6] + 1.2, hp: b[7] + 0.8 };
  });
  function build(look) { var t = look.race === 'dwarf' ? DWARF : BUILD; return t[look.build] || t.normal; }
  function solve(look, p) {
    var B = build(look), dw = look.race === 'dwarf', TH = (dw ? 6.6 : 9.4) * B.leg, SH = (dw ? 6.2 : 9) * B.leg, TOR = 14 * B.tor, UA = (dw ? 6 : 7.2) * B.arm, FA = (dw ? 5.6 : 6.6) * B.arm;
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
  function ramp(c) { var sh = S().shade; return { hi: sh(c, 0.45), li: sh(c, 0.2), b: c, sd: sh(c, -0.27), dk: sh(c, -0.5) }; } // five-step material ramp
  var AURA = { fire: ['#ff8a3d', '#ffd36b'], ice: ['#7ab8ff', '#bff8ff'], dark: ['#7c41a8', '#36195a'], holy: ['#ffd36b', '#fff0a8'], bolt: ['#fff0a8', '#7ab8ff'],
    nature: ['#86bf68', '#bfe08e'], void: ['#ff6fc8', '#b067d4'], poison: ['#86bf68', '#5c9e56'], wind: ['#d6dee7', '#bff8ff'], arcane: ['#3f80e0', '#7ab8ff'],
    blood: ['#c4323a', '#8a1f2e'], spirit: ['#6fe4dc', '#bff8ff'], gold: ['#ffb24a', '#fff0a8'], time: ['#b0bccb', '#6fe4dc'], shadow: ['#263042', '#552a80'] };

  function rested(look, p) {
    var wp = look.weapon && look.weapon !== 'shield' ? look.weapon : null, long = isLong(look, wp), k, q;
    if (p.rest && !p.bow && (long ? Math.cos(p.w * Math.PI / 180) > 0.3 && !(look.ws === 'cane' && wp === 'staff') : wp === 'bow' && !GUN[look.ws] && p.aF < 20)) { // at rest a long weapon stands beside the body, a bow is held clear of it
      q = {}; for (k in p) q[k] = p[k]; q.aF = 38; q.eF = 42; q.w = 178; p = q;
    }
    return p;
  }
  function isLong(look, wp) { return UPRIGHT[wp] || (LONGT[look.tool] && wp !== 'book' && O.figure.tooled(wp)); }
  function draw(look, p, fi, n) {
    var c = document.createElement('canvas'); c.width = CW; c.height = CH; p = rested(look, p);
    var wp = look.weapon && look.weapon !== 'shield' ? look.weapon : null, long = isLong(look, wp), x = c.getContext('2d'), j = solve(look, p), wAng = p.w;
    GLOWC = p.gc || look.orb || '#7ab8ff';
    if (wAng == null) wAng = long ? 160 : j.fa + 35;
    if (wp === 'bow') wAng = p.aim || 90;
    O.figure.paint(c, look, p, j, fi / n * Math.PI * 2, wAng);
    if (look.spirit) { x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(160,255,220,0.35)'; x.fillRect(0, 0, CW, CH); x.globalCompositeOperation = 'source-over'; }
    O.clay.rim(c, look.aura && AURA[look.aura] ? AURA[look.aura][1] : '#d6dee7');
    S().outline(c);
    O.figure.over(x, look, p, j);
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
    return S().snap(c);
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
  // One frame takes some milliseconds to draw, too long in the middle of a fight. With soon, a worker running this same code draws it and the rest of
  // its animation (2: it is wanted now, 1: it may be some time later), and the answer is null until it is there. Without a worker it is drawn on the spot.
  var ids = new WeakMap(), hand = null, line = [], busy = 0, asked = {};
  function keyOf(look, anim, i) { var s = ids.get(look); if (!s) ids.set(look, s = '|' + JSON.stringify(look)); return anim + i + s; }
  function keep(key, c) { // 1200 frames of 96x80 are ~37 MB; the one longest unused goes first
    cache.set(key, c); if (cache.size > 1200) { var old = cache.keys().next().value; cache.delete(old); delete jcache[old]; delete asked[old]; }
    return c;
  }
  function frame(look, anim, idx, soon) {
    var A = ANIM[anim] || ANIM.idle, n = A.frames.length, i = ((idx % n) + n) % n, key = keyOf(look, anim, i), k, q, c = cache.get(key);
    if (c) { cache.delete(key); cache.set(key, c); return c; }
    if (soon && hand === null) open();
    if (!soon || !hand) return keep(key, draw(look, A.frames[i], i, n));
    for (k = 0; k < n; k++) { q = keyOf(look, anim, (i + k) % n); if (!cache.has(q) && !(asked[q] >= soon)) { asked[q] = soon; line[soon].push({ key: q, look: look, p: A.frames[(i + k) % n], i: (i + k) % n, n: n }); } }
    next(); return null;
  }
  function next() { while (hand && busy < 2 && (line[2].length || line[1].length)) { var q = (line[2].length ? line[2] : line[1]).shift(); if (asked[q.key] !== 3) { asked[q.key] = 3; busy++; hand.postMessage(q); } } } // two at a time, so that what is wanted can overtake
  function open() {
    hand = false; line = [0, [], []]; if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') return;
    try {
      var w = new Worker(URL.createObjectURL(new Blob(['var O = {}, document = { createElement: function () { var c = new OffscreenCanvas(1, 1), g = c.getContext; c.getContext = function (k) { return g.call(c, k, { willReadFrequently: true }); }; return c; } };\n' +
        O.part.people + 'onmessage = function (e) { var q = e.data, b = O.rig.draw(q.look, q.p, q.i, q.n).transferToImageBitmap(); postMessage({ key: q.key, b: b }, [b]); };'], { type: 'text/javascript' })));
      w.onmessage = function (e) { keep(e.data.key, e.data.b); busy--; next(); };
      w.onerror = function (e) { if (e.preventDefault) e.preventDefault(); w.terminate(); hand = false; }; // blocked or broken: draw here from now on
      hand = w;
    } catch (e) { hand = false; }
  }
  function joints(look, anim, idx) {
    var A = ANIM[anim] || ANIM.idle, n = A.frames.length, i = ((idx % n) + n) % n, key = keyOf(look, anim, i);
    return jcache[key] || (jcache[key] = solve(look, rested(look, A.frames[i])));
  }
  function index(anim, t, dur) {
    var A = ANIM[anim] || ANIM.idle, n = A.frames.length;
    if (dur) return Math.min(n - 1, Math.max(0, Math.floor(t / dur * n)));
    var i = Math.floor(t * A.fps);
    return A.loop ? i % n : Math.min(n - 1, i);
  }
  return { frame: frame, draw: draw, joints: joints, index: index, attackAnim: attackAnim, idleAnim: idleAnim, dodgeAnim: dodgeAnim, guardAnim: guardAnim, P: P, keys: keys,
    base: function (w) { return ATK[w] || 'punch'; }, CHAIN: CHAIN, KIND: KIND, STANCE: { slash: SW, stab: DG, smash: AX, thrust: SP, shoot: BW, bolt: ST, tome: BK, shove: SH, punch: FI }, build: build, ANIM: ANIM, CW: CW, CH: CH, FX: FX, FY: FY, K: K, ramp: ramp };
}, 'people');
