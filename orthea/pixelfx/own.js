// Effects the pixelfx library has no match for, written to its contract (docs/AUTHORING.md): dust underfoot, a held
// guard, the ring under a marked target, a shockwave and a pop of stars in any colour. Facing right, feet on y = 0.
import { Particles, P, Rng, fit, band, sparkle, clamp, ease, TAU, WHITE } from "pixelfx/core/index.js";

const DUST = ["#4f3f2c", "#7a6348", "#a68d68", "#d8c49c"];

/** Dust kicked off the ground: n puffs thrown to both sides, or all one way with push (-1 or 1). */
export const puff = {
  meta: { name: "Dust puff", size: [128, 52], origin: [64, 46], duration: 0.62, loop: false, options: { palette: DUST, n: 5, spread: 60, push: 0, size: 3.6, grit: 3, seed: 1 } },
  create(o) {
    const C = fit(o.palette, 4), R = new Rng(o.seed), ps = new Particles({ rng: R, ground: () => 0 }), list = [];
    for (let i = 0; i < o.n; i++) {
      const side = o.push || (i % 2 ? 1 : -1), u = R.next();
      list.push({ x: side * R.range(1, 6), y: 0, vx: side * o.spread * (0.3 + 1.1 * u), vy: -R.range(3, 15) * (1.3 - u), s: o.size * (1.2 - 0.55 * u), age: -R.range(0, 0.05), life: R.range(0.34, 0.56) });
    }
    for (let i = 0; i < o.grit; i++) ps.spawn(P.GRIT, R.range(-3, 3), -1, (o.push || R.sign()) * R.range(15, 90), -R.range(60, 150), 0.5, C[1 + R.int(0, 1)], 1);
    return {
      update(dt) {
        for (const q of list) {
          if ((q.age += dt) < 0) continue;
          q.vx -= q.vx * 5.5 * dt; q.vy -= q.vy * 2.5 * dt; q.x += q.vx * dt; q.y += q.vy * dt;
        }
        ps.update(dt);
      },
      draw(p) {
        for (const q of list) {
          const u = q.age / q.life; if (u < 0 || u >= 1) continue;
          // a little cloud: lit from the top left, dark underneath, eaten away by the dither as it thins
          const r = q.s * (0.55 + 0.75 * Math.sqrt(u)), y = Math.min(q.y - r * 0.7, -1);
          p.circle(q.x, y, r, (d, a) => { const l = -d * (Math.sin(a) + 0.55 * Math.cos(a)); return l > 0.45 ? C[3] : l > -0.25 ? C[2] : l > -0.8 ? C[1] : C[0]; }, clamp(1.9 * (1 - u)));
        }
        ps.draw(p);
      },
    };
  },
};

/** A guard held up: a curved plate of light in front of the body, a shimmer running down it. */
export const guard = {
  meta: { name: "Guard plate", size: [56, 72], origin: [14, 62], duration: 0.8, loop: true, options: { palette: ["#172a78", "#2550d0", "#3f8cff", "#7cc8ff", "#c8f0ff", "#ffffff"] } },
  draw(p, t, o) {
    const C = fit(o.palette, 6), u = t / 0.8, R = 25, A = 0.92;
    p.arc(4, -25, R, (q) => 1 + 4.2 * Math.sin(Math.PI * q), -A, A, (q, v) => {
      const s = Math.abs(((q - u + 1.5) % 1) - 0.5) < 0.09; // the shimmer
      return v > 0.72 ? (s ? WHITE : C[4]) : s ? C[4] : v > 0.4 ? C[3] : C[2];
    }, (q, v) => (v > 0.72 ? 1 : 0.25 + 0.5 * v));
    for (const s of [-1, 1]) { const x = 4 + Math.cos(A * s) * R, y = -25 + Math.sin(A * s) * R; p.px(x, y, WHITE); p.glow(x, y, 5, C[3], 0.4); }
    for (let k = -2; k <= 2; k++) p.glow(4 + Math.cos(k * 0.4) * R, -25 + Math.sin(k * 0.4) * R, 9, C[2], 0.22);
  },
};

/** A marked target: links circling the body at height `at` (0 feet .. 1 head), or a seal on the floor. */
export const ring = {
  meta: { name: "Mark ring", size: [84, 84], origin: [42, 70], duration: 1.2, loop: true, actor: 2, options: { palette: ["#3a0c1c", "#8c1c34", "#e2405a", "#ff9a9a", "#ffffff"], at: 0.45, links: 10 } },
  half(p, t, o, far) {
    const C = fit(o.palette, 5), a = o.actor, r = Math.max(13, a.w * 0.62), y = o.at ? -a.h * o.at : -1, n = o.links;
    const turn = (g) => ((((g / TAU) * n + (t / 1.2) * 2 * (o.at ? 1 : -1)) % 1) + 1) % 1;
    const keep = (g) => Math.sin(g) < 0 === far;
    band(p, 0, y, r, 0.3, 2.5, far ? 0.6 : 1.1, C, (g) => keep(g) && turn(g) < 0.62);
    if (!o.at) band(p, 0, y, r * 0.72, 0.3, 1, far ? 0.5 : 0.9, C.slice(0, 4), (g) => keep(g) && turn(-g) < 0.4);
    if (!far) for (let k = -1; k <= 1; k++) p.glow(k * r * 0.7, y + 2, 10, C[2], 0.2);
  },
  drawBack(p, t, o) { ring.half(p, t, o, true); },
  draw(p, t, o) { ring.half(p, t, o, false); },
};

/** A shockwave racing out along the floor to r px, throwing up sparks of its colour. */
export const wave = {
  meta: { name: "Shockwave", size: [360, 130], origin: [180, 84], duration: 0.6, loop: false, options: { palette: ["#6e4a10", "#c48412", "#ffc44a", "#fff0b0", "#ffffff"], r: 90, seed: 1 } },
  create(o) {
    const C = fit(o.palette, 5), R = new Rng(o.seed), ps = new Particles({ rng: R, ground: () => 6 });
    for (let i = 0; i < 18; i++) {
      const g = R.range(0, TAU), v = o.r * R.range(1.6, 3);
      ps.spawn(R.chance(0.35) ? P.STAR : P.MOTE, Math.cos(g) * 8, Math.sin(g) * 2, Math.cos(g) * v, Math.sin(g) * v * 0.3 - R.range(10, 70), R.range(0.25, 0.5), C[2 + R.int(0, 2)], R.range(0.6, 1.8));
    }
    let t = 0;
    const half = (p, far) => {
      const u = clamp(t / 0.42); if (u >= 1) return;
      const keep = (g) => Math.sin(g) < 0 === far;
      band(p, 0, 0, 5 + (o.r - 5) * ease.outCubic(u), 0.28, 1 + 5 * (1 - u), 1.25 - u, C, keep, u < 0.15);
      if (t > 0.06) band(p, 0, 0, 5 + (o.r * 0.74 - 5) * ease.outCubic(clamp((t - 0.06) / 0.42)), 0.28, 1, 0.9 - u, C.slice(0, 4), keep);
      if (!far) for (let k = 0; k < 6; k++) { const g = (k / 6) * TAU, r = o.r * ease.outCubic(u); p.glow(Math.cos(g) * r, Math.sin(g) * r * 0.28, 16, C[2], 0.3 * (1 - u)); }
    };
    return { update(dt) { t += dt; ps.update(dt); }, drawBack(p) { half(p, true); }, draw(p) { half(p, false); ps.draw(p); } };
  },
};

/** A pop of stars and motes flung out from a point, in the palette's colour. */
export const pop = {
  meta: { name: "Star pop", size: [112, 112], origin: [56, 56], duration: 0.7, loop: false, options: { palette: ["#6e4a10", "#c48412", "#ffc44a", "#fff0b0", "#ffffff"], n: 12, speed: 110, seed: 1 } },
  create(o) {
    const C = fit(o.palette, 5), R = new Rng(o.seed), ps = new Particles({ rng: R });
    for (let i = 0; i < o.n; i++) {
      const g = (i / o.n) * TAU + R.range(-0.3, 0.3), v = o.speed * R.range(0.5, 1.4);
      ps.spawn(i % 3 ? P.MOTE : P.STAR, 0, 0, Math.cos(g) * v, Math.sin(g) * v - 20, R.range(0.3, 0.65), C[2 + R.int(0, 2)], i % 3 ? 0.8 : R.range(1.2, 2.8));
    }
    let t = 0;
    return {
      update(dt) { t += dt; ps.update(dt); },
      draw(p) { const k = Math.exp(-t / 0.05); if (k > 0.05) { p.circle(0, 0, 4 * k + 1, WHITE); p.glow(0, 0, 26, C[2], 0.5 * k); } ps.draw(p); },
    };
  },
};

const HEAP = [
  "....kkkk...............",
  "...kWWWWk......kk.kk...",
  "...kWWWWWk....kWBkWWk..",
  "...kkWkkWk.kk..kWWWk...",
  "...kWWkWWkkWBk.kBWk.kk.",
  "....kBWBk.kWWBkkWBkkWBk",
  "..kkkkBkkkkkBWWWWWWWWk.",
  ".kWWBWWWWWWBkkkBBkkkkk.",
  "..kkBBkkkBBk..kkk......",
];
/** Bones left where a monster fell, a glint running over them so they are seen. */
export const remains = {
  meta: { name: "Remains", size: [36, 24], origin: [18, 19], duration: 2.4, loop: true, options: { palette: ["#2a1a1c", "#a8916c", "#e8dcb8"] } },
  draw(p, t, o) {
    const [k, B, W] = o.palette;
    p.sprite(HEAP, { k, B, W }, -11, -8);
    for (const [x, y, t0] of [[-6, -6, 0.2], [8, -5, 0.9], [0, -2, 1.5]]) { const u = (t - t0) / 0.4; if (u > 0 && u < 1) sparkle(p, x, y, 1 + 3 * Math.sin(u * Math.PI), WHITE, "#ffe9a0", 0.5); }
  },
};

/** A coin hovering and turning, small enough to lie beside the characters. */
export const coin = {
  meta: { name: "Coin", size: [36, 32], origin: [18, 27], duration: 1.2, loop: true, options: { palette: ["#4a2c08", "#86520c", "#c48412", "#f0b424", "#ffe066", "#fff6c4"] } },
  draw(p, t, o) {
    const C = fit(o.palette, 6), u = t / 1.2, c = Math.cos(u * TAU), w = Math.max(1.4, Math.abs(c) * 4.6), y = -9 + Math.round(Math.sin(u * TAU));
    p.ellipse(0.5, y, w + 1.2, 5.9, C[0]);
    p.ellipse(0.5, y, w, 4.7, (d, a) => { const l = Math.sin(a) + Math.cos(a) * (c < 0 ? -1 : 1); return d > 0.7 ? (l < 0 ? C[4] : C[2]) : l < -0.3 ? C[4] : C[3]; });
    if (w > 2.6) { p.line(0, y - 2, 0, y + 1, C[1]); p.px(1, y - 2, C[5]); }
    const k = Math.max(0, Math.cos(u * TAU * 2 - 0.6)) ** 6; if (k > 0.1) sparkle(p, -2, y - 3, 1 + 3 * k, WHITE, C[5], 0.5 * k);
    p.glow(0, y, 9, C[3], 0.22);
  },
};