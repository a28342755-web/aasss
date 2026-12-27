// pixelfx in the game (O.pfx): hits, kills, swings, guards, dodges, dust, statuses, portals and fires, drawn by the pixelfx
// library (https://github.com/patch-gg/pixelfx, MIT) around the game's own sprites. Cosmetic only: it reads the frame state and
// never touches the rules. Every hook in the renderer has the old drawing as its fallback, and an error switches this off for good.
/*! This file contains pixelfx 0.3.1, https://github.com/patch-gg/pixelfx

MIT License

Copyright (c) 2026 Patch
Copyright (c) 2026 Hugo Duprez
Copyright (c) 2026 rehan-remade (core/act.js, adapted from https://github.com/rehan-remade/hollow-crown)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
import { createFx, createFrame, clearFrame, clamp, hex, toHex, mix, PAL, WHITE, BLACK } from "pixelfx/core/index.js";
import * as hitSpark from "pixelfx/fx/impacts/hit-spark.js";
import * as critHit from "pixelfx/fx/impacts/crit-hit.js";
import * as bluntHit from "pixelfx/fx/impacts/blunt-hit.js";
import * as parry from "pixelfx/fx/impacts/parry.js";
import * as shieldBlock from "pixelfx/fx/impacts/shield-block.js";
import * as heavyLanding from "pixelfx/fx/impacts/heavy-landing.js";
import * as groundSlam from "pixelfx/fx/impacts/ground-slam.js";
import * as poof from "pixelfx/fx/spawn/poof.js";
import * as disintegrate from "pixelfx/fx/spawn/disintegrate.js";
import * as dissolveBurn from "pixelfx/fx/spawn/dissolve-burn.js";
import * as shatterDeath from "pixelfx/fx/spawn/shatter-death.js";
import * as spawnPortal from "pixelfx/fx/spawn/spawn-portal.js";
import * as heal from "pixelfx/fx/holy/heal.js";
import * as divineShield from "pixelfx/fx/holy/divine-shield.js";
import * as holyPillar from "pixelfx/fx/holy/holy-pillar.js";
import * as smite from "pixelfx/fx/holy/smite.js";
import * as blinkIn from "pixelfx/fx/arcane/blink-in.js";
import * as blinkOut from "pixelfx/fx/arcane/blink-out.js";
import * as portalFx from "pixelfx/fx/arcane/portal.js";
import * as manaBurst from "pixelfx/fx/arcane/mana-burst.js";
import * as campfire from "pixelfx/fx/fire/campfire.js";
import * as iceShatter from "pixelfx/fx/ice/ice-shatter.js";
import * as electrified from "pixelfx/fx/lightning/electrified.js";
import * as thunderclap from "pixelfx/fx/lightning/thunderclap.js";
import * as burning from "pixelfx/fx/status/burning.js";
import * as frozen from "pixelfx/fx/status/frozen.js";
import * as poisoned from "pixelfx/fx/status/poisoned.js";
import * as stunned from "pixelfx/fx/status/stunned.js";
import * as sleep from "pixelfx/fx/status/sleep.js";
import * as cursed from "pixelfx/fx/status/cursed.js";
import * as bleeding from "pixelfx/fx/status/bleeding.js";
import * as slowed from "pixelfx/fx/status/slowed.js";
import * as swordSlash from "pixelfx/fx/melee/sword-slash.js";
import * as heavyCleave from "pixelfx/fx/melee/heavy-cleave.js";
import * as hammerSmash from "pixelfx/fx/melee/hammer-smash.js";
import * as spinSlash from "pixelfx/fx/melee/spin-slash.js";
import * as doubleSlash from "pixelfx/fx/melee/double-slash.js";
import * as daggerFlurry from "pixelfx/fx/melee/dagger-flurry.js";
import * as thrust from "pixelfx/fx/melee/thrust.js";
import * as smallExplosion from "pixelfx/fx/explosions/small-explosion.js";
import * as implosion from "pixelfx/fx/explosions/implosion.js";
import * as darkExplosion from "pixelfx/fx/shadow/dark-explosion.js";
import * as lootBeam from "pixelfx/fx/pickups/loot-beam.js";
import * as levelUp from "pixelfx/fx/ui/level-up.js";
import * as splash from "pixelfx/fx/water/splash.js";
import { puff, guard, ring, wave, pop, remains, coin } from "./own.js";
import "./fast.js";

const O = globalThis.O || (globalThis.O = {}), FPS = 30;
const calm = globalThis.matchMedia ? matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
let R = null, S = null, G = null, ST = null, now = 0, low = false, few = false, mapAt = 0, last = {};
let live = [], glows = [], shine = 1;
const people = new Map(), auras = new Map(), trails = new Map(), healed = new Map(), warned = new Map(), known = new Set();
const has = (list, ...names) => names.some((n) => list.includes(n));
const mine = (id) => G.char && id === G.char.id;
/** How strongly someone's effects show: other players' follow the party effect setting. */
const share = (id) => (!id || mine(id) ? 1 : (G.settings.partyFx ?? 100) / 100);
/** A ramp of n steps from dark through one colour to white, for effects tinted by a single colour of the game's. */
const tint = (c, n = 7) => Array.from({ length: n }, (_, i) => { const u = i / (n - 1); return toHex(u < 0.6 ? mix(BLACK, hex(c), 0.22 + (0.78 * u) / 0.6) : mix(hex(c), WHITE, (u - 0.6) / 0.4)); });

// ---------------- the studio ----------------
// Drawing an effect pixel by pixel is by far the dearest thing in a fight, so it is done apart from the game, in a worker made from this
// very file's text (O.pfxMain). Where no worker is to be had, a few milliseconds of every frame go to it instead. It is asked for
//   { body: id, a }                              a sprite that effects are drawn around, before the first of them
//   { id, mod, o, on, b, t0, dt, n }             n pictures of effect `mod`, from t0 seconds in, dt apart; on: the body it is drawn around
// and hands back { id, k, p }, p being picture k: { w, h, c, b, f, l }: what goes behind a body, what goes over it and the light, side by
// side in w x h pixels, each as [column, width, height, x, y from the effect's origin] or null when there is nothing on it.
export const ALL = { hitSpark, critHit, bluntHit, parry, shieldBlock, heavyLanding, groundSlam, poof, disintegrate, dissolveBurn, shatterDeath, spawnPortal, heal, divineShield, holyPillar, smite, blinkIn, blinkOut, portalFx, manaBurst, campfire, iceShatter, electrified, thunderclap, burning, frozen, poisoned, stunned, sleep, cursed, bleeding, slowed, swordSlash, heavyCleave, hammerSmash, spinSlash, doubleSlash, daggerFlurry, thrust, smallExplosion, implosion, darkExplosion, lootBeam, levelUp, splash, puff, guard, ring, wave, pop, remains, coin };
const bodies = new Map(), jobs = [], desks = new Map();
/** The frames a picture of w x h is drawn into: used and wiped at once, so one pair a size will do. */
function desk(w, h) {
  const k = w + "x" + h; let d = desks.get(k); if (d) return d;
  if (desks.size > 30) desks.clear(); // every body has its own size
  d = { back: createFrame(w, h), front: createFrame(w, h) }; d.front.light = d.back.light; // one light for both layers
  desks.set(k, d); return d;
}
/** The part of a layer that is drawn on: [left, top, width, height], or null. */
function edge(px, w, h) {
  let i = 0, j = w * h - 1; while (i <= j && !px[i]) i++; if (i > j) return null; while (!px[j]) j--;
  const y0 = (i / w) | 0, y1 = (j / w) | 0; let x0 = w, x1 = -1;
  for (let y = y0; y <= y1; y++) { const r = y * w; let x = 0; while (x < x0 && !px[r + x]) x++; x0 = x; x = w - 1; while (x > x1 && !px[r + x]) x--; x1 = x; }
  return [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
}
function shot(fx, { w, h, ox, oy }) {
  const { back, front } = desk(w, h);
  back.ox = front.ox = -ox; back.oy = front.oy = -oy; back.color.fill(0); clearFrame(front);
  fx.draw(back, "back"); fx.draw(front, "front");
  const all = [back.color, front.color, back.light], cut = all.map((px) => edge(px, w, h)), W = cut.reduce((n, c) => n + (c ? c[2] : 0), 0), H = Math.max(...cut.map((c) => (c ? c[3] : 0))), px = new Uint32Array(W * H);
  let at = 0; const [b, f, l] = cut.map((c, i) => {
    if (!c) return null;
    const [x, y, cw, ch] = c, from = at; at += cw;
    for (let r = 0; r < ch; r++) { const q = (y + r) * w + x; px.set(all[i].subarray(q, q + cw), r * W + from); }
    return [from, cw, ch, x - ox, y - oy];
  });
  return { w: W, h: H, px, b, f, l };
}
function order(m) {
  if (m.body) return void bodies.set(m.body, m.a);
  if (m.forget) return bodies.clear();
  jobs.unshift({ ...m, k: 0, fx: createFx(ALL[m.mod], { ...m.o, ...(m.on ? { actor: bodies.get(m.on) } : {}), x: 0, y: 0 }) }); // what has just begun is what is waited for
}
/** Draw what was asked for, a picture of each in turn, for ms milliseconds. */
function work(ms, hand) {
  const end = performance.now() + ms;
  while (jobs.length) {
    const j = jobs.shift(); j.fx.update(j.t0 + j.k * j.dt - j.fx.t); hand({ id: j.id, k: j.k, p: shot(j.fx, j.b) });
    if (++j.k < j.n) jobs.push(j);
    if (performance.now() >= end) break;
  }
}
if (typeof document === "undefined" && typeof postMessage === "function") { // this is the worker
  const bell = new MessageChannel(); let on = false;
  const next = () => { on = jobs.length > 0; if (on) bell.port2.postMessage(0); };
  const raw = (m) => postMessage(m, [m.p.px.buffer]);
  const hand = (m) => { // as a bitmap if it can be, which the page has only to draw
    const { p } = m; if (!p.w || typeof createImageBitmap === "undefined") return raw(m);
    createImageBitmap(new ImageData(new Uint8ClampedArray(p.px.buffer), p.w, p.h)).then((c) => { p.c = c; p.px = null; postMessage(m, [c]); }, () => raw(m));
  };
  bell.port1.onmessage = () => { work(0, hand); next(); }; // one at a time, so that what comes in meanwhile is heard
  onmessage = (e) => { order(e.data); if (!on) next(); };
}

// ---------------- the game's side of it ----------------
let studio = null, sent = new WeakMap(), serial = 0, held = 0; // studio: the worker, or false; held: pixels kept
const films = new Map(), rolls = new Map(), KEEP = 9e6; // rolls: who waits for pictures, by id; KEEP: the most pixels to keep, 4 bytes each
function open() {
  studio = false; if (typeof Worker === "undefined" || !O.pfxMain) return;
  try {
    const v = new Worker(URL.createObjectURL(new Blob(["(" + O.pfxMain + ")()"], { type: "text/javascript" })));
    v.onmessage = (e) => got(e.data);
    v.onerror = (e) => { if (e.preventDefault) e.preventDefault(); v.terminate(); studio = false; live = []; held = 0; sent = new WeakMap(); for (const l of [films, rolls, auras, loops]) l.clear(); }; // blocked or broken: draw here from now on
    studio = v;
  } catch (e) { studio = false; }
}
const ask = (m) => { if (studio === null) open(); if (studio) studio.postMessage(m); else order(m); };
/** The number a body goes by; a new one is sent over first. */
function bodyNo(a) {
  let n = sent.get(a); if (n) return n;
  if (++serial % 700 === 0) { sent = new WeakMap(); ask({ forget: 1 }); }
  sent.set(a, (n = serial)); ask({ body: n, a: { mask: a.mask, pixels: a.pixels, x: a.x, y: a.y, w: a.w, h: a.h, k: a.k, head: a.head, chest: a.chest, eyes: a.eyes } });
  return n;
}
function got({ id, k, p }) {
  const r = rolls.get(id); if (!r) return;
  if (r.worn) { const old = r.p; r.busy = false; r.p = lay(p, old && old.c); if (old && old.c !== p.c) shut(old); return; }
  r.out[k] = p; r.px += p.w * p.h; held += p.w * p.h; if (++r.got === r.n) rolls.delete(id);
  if (held > KEEP) for (const [key, f] of films) { if (held <= KEEP * 0.8) break; if (f !== r && now - f.seen > 5 && !live.some((e) => e.f === f)) { films.delete(key); rolls.delete(f.id); held -= f.px; f.gone = true; f.out.forEach(shut); } }
}
const shut = (p) => { if (p && p.c && p.c.close) p.c.close(); };
/** A picture that came as plain pixels goes on a canvas (an old one if it is big enough), once it is about to be shown. */
function lay(p, old) {
  if (p.c || !p.w) return p;
  if (old && old.width >= p.w && old.height >= p.h) p.c = old; else { p.c = document.createElement("canvas"); p.c.width = p.w; p.c.height = p.h; }
  p.c.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(p.px.buffer), p.w, p.h), 0, 0); p.px = null; return p;
}
/** Draw layer q of picture p with its origin at screen (x, y), mirrored for whoever faces left. */
function put(g, p, q, x, y, flip) {
  if (!q) return;
  if (!flip) return void g.drawImage(p.c, q[0], 0, q[1], q[2], x + q[3], y + q[4], q[1], q[2]);
  g.save(); g.translate(x, y); g.scale(-1, 1); g.drawImage(p.c, q[0], 0, q[1], q[2], q[3], q[4], q[1], q[2]); g.restore();
}
/** The canvas an effect needs: its own size, grown for a body bigger than the library's stock 24 x 38 one. */
function box(meta, o) {
  let [w, h] = meta.size, [ox, oy] = meta.origin;
  const a = o.actor, left = a ? Math.max(0, -a.x - 12) : 0, right = a ? Math.max(0, a.x + a.w - 12) : 0, gy = a ? Math.max(0, -a.y - 38) : 0; // what has fallen lies to one side of its feet
  w += left + right; h += gy; ox += left; oy += gy;
  return { w, h, ox, oy };
}

/** The film of an effect with these options, n pictures dt apart from t0 seconds in: the one there is, or a new one begun. */
function film(mod, o, t0, dt, n, take) {
  const { actor, ...own } = o, on = actor ? bodyNo(actor) : 0, key = [mod.meta.name, on, t0, n, take, JSON.stringify(own)].join();
  let f = films.get(key);
  if (f) films.delete(key); else { f = { id: "f" + ++serial, n, out: [], got: 0, px: 0, t0, D: mod.meta.duration }; rolls.set(f.id, f); ask({ id: f.id, mod: MOD.get(mod), o: { seed: 8 + 7 * take, ...own }, on, b: box(mod.meta, o), t0, dt, n }); }
  f.seen = now; films.set(key, f); return f; // the last played is the last to be thrown away
}
const MOD = new Map(Object.keys(ALL).map((k) => [ALL[k], k]));

// ---------------- bodies: a sprite of the game as the library's actor (mask, colours, feet at 0, 0) ----------------
const actors = new WeakMap();
let read = null;
function actorOf(spr, ax, ay, mirror) {
  const k = ax + "," + ay + (mirror ? "m" : ""); let m = actors.get(spr); if (!m) actors.set(spr, (m = {}));
  if (m[k]) return m[k];
  if (!read) read = document.createElement("canvas").getContext("2d", { willReadFrequently: true }); // kept off the graphics chip, where reading back is slow
  const W = (read.canvas.width = spr.width), H = (read.canvas.height = spr.height); read.drawImage(spr, 0, 0);
  const src = new Uint32Array(read.getImageData(0, 0, W, H).data.buffer);
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  const at = (x, y) => src[y * W + (mirror ? W - 1 - x : x)];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (at(x, y) >>> 24 > 127) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) { x0 = x1 = W >> 1; y0 = y1 = H - 4; }
  const w = x1 - x0 + 1, h = y1 - y0 + 1, data = new Uint8Array(w * h), pixels = new Uint32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = at(x0 + x, y0 + y); if (c >>> 24 > 127) { data[y * w + x] = 1; pixels[y * w + x] = (c | 0xff000000) >>> 0; } }
  const x = x0 - (mirror ? W - ax : ax), y = y0 - ay;
  return (m[k] = { mask: { w, h, data }, pixels, x, y, w, h, k: 2, head: [0, y], chest: [0, Math.round(y * 0.65)], eyes: [] });
}
/** The colour a body is mostly made of. */
function hueOf(a) {
  if (a.hue) return a.hue;
  const n = new Map(); let best = 0, top = 0;
  for (const c of a.pixels) {
    const r = c & 255, g = (c >> 8) & 255, b = (c >> 16) & 255, hi = Math.max(r, g, b); if (hi < 70) continue;
    const k = c & 0xe0e0e0, v = (n.get(k) || 0) + 0.3 + (hi - Math.min(r, g, b)) / 255; n.set(k, v); if (v > top) { top = v; best = c; }
  }
  return (a.hue = best ? toHex(best) : "#b09a80");
}
/** Stands in for someone who may walk off: an effect that follows them must not draw the pose they had when it began. */
const NOBODY = { mask: { w: 24, h: 38, data: new Uint8Array(24 * 38) }, pixels: null, x: -12, y: -38, w: 24, h: 38, k: 2, head: [0, -38], chest: [0, -26], eyes: [] };
/** An avatar as it was last drawn. */
const person = (id) => { const s = people.get(id); return s && s.spr ? { actor: actorOf(s.spr, s.ox, O.rig.FY, s.face < 0), flip: s.face < 0 } : null; };
const where = (id) => (mine(id) ? ST && ST.me : people.get(id));

// ---------------- one-shots ----------------
// A fight plays the same few effects over and over, so each is drawn once, as a film of pictures, and played back from then on. There are
// three takes of each, so that no two in a row are alike.
const takes = new Map();
/** Start an effect at (x, y) metres, y at the feet. how: lit (shaded by the scene, for dust and smoke), rate, skip (seconds in), end (seconds in, faded out by then), body (a whole death, only so many at once), at (() => {x, y} to follow), up (upside down about a height in px), glow ([colour, px] cast on the scene), al. */
function play(mod, x, y, o = {}, how = {}) {
  const s = R.toScreen(x, y), al = how.al ?? 1;
  if (al <= 0 || s.x < -150 || s.x > R.VW + 150 || s.y < -150 || s.y > R.VH + 200) return;
  if (live.length >= (few ? 12 : 48)) live.shift();
  const { flip = false, ...own } = { light: 0.75, ...o }, D = mod.meta.duration, t0 = (how.skip || 0) + 0.028, n = Math.max(1, Math.ceil((Math.min(D, how.end || D) - t0) * FPS)), take = o.actor || few ? 0 : ((takes.get(mod) || 0) + 1) % 3; takes.set(mod, take);
  if (mod.meta.options.stone && o.stone == null) own.stone = soil(x, y)[1]; // dust and rubble of the ground it hits
  live.push({ ...how, al, x, y, flip, f: film(mod, own, t0, 1 / FPS, n, take), t: 0, rate: how.rate || 1, p: null });
}
function step(dt) {
  if (!studio) work(3, got);
  live = live.filter((e) => {
    const f = e.f, p = e.at && e.at(), t = e.t + dt * e.rate, k = Math.floor(t * FPS); if (p) { e.x = p.x; e.y = p.y; }
    if (k >= f.n) return false;
    if (f.out[k]) { e.t = t; e.p = lay(f.out[k]); return true; }
    return (e.late = (e.late || 0) + dt) < 1; // it waits for its picture
  });
}
function blit(cx, layer, e, k = 1) {
  const p = e.p, q = p[layer]; if (!q) return;
  const s = R.toScreen(e.x, e.y); cx.globalAlpha = e.al * k * (e.end ? clamp((e.end - e.f.t0 - e.t) / 0.3) : 1);
  if (e.up) { cx.save(); cx.translate(0, 2 * (s.y - e.up)); cx.scale(1, -1); put(cx, p, q, s.x, s.y, e.flip); cx.restore(); } else put(cx, p, q, s.x, s.y, e.flip);
  cx.globalAlpha = 1;
}

// ---------------- loops: one film each, going round ----------------
const loops = new Map();
function loop(cx, key, mod, o, fps, x, y, flip) {
  let l = loops.get(key), p;
  if (!l || l.f.gone) loops.set(key, (l = { f: film(mod, { light: 0.8, ...o }, 0, 1 / fps, Math.round(mod.meta.duration * fps), 0), p: null }));
  l.f.seen = now; p = l.f.out[Math.floor(now * fps) % l.f.n]; if (p) l.p = lay(p); p = l.p; if (!p) return;
  put(cx, p, p.b, x, y, flip); put(cx, p, p.f, x, y, flip); glows.push((g) => put(g, p, p.l, x, y, flip));
}

// ---------------- statuses worn by a body ----------------
const WET = { palette: ["#0e2e5a", "#14508c", "#1c76bc", "#36a2e0", "#78ccf4", "#c4ecff"] }, ACID = { palette: PAL.poison }, VENOM = { palette: ["#160a26", "#33124e", "#571c80", "#8a2be2", "#b060f4", "#d8a0ff", "#f6e4ff"] };
const seal = (c) => [ring, { palette: tint(c, 5), at: 0, links: 12 }], chain = (c) => [ring, { palette: tint(c, 5) }];
const WORN = {
  화상: [burning], 빙결: [frozen], 혹한: [frozen], 침수: [bleeding, WET], 습기: [bleeding, WET], 감전: [electrified], 부식: [poisoned, ACID], 산성: [poisoned, ACID], 맹독: [poisoned, VENOM], 출혈: [bleeding], 역병: [poisoned, ACID],
  기절: [stunned], 골절: [stunned], 속박: chain("#ff5a5a"), 수면: [sleep], 공포: [cursed], 저주: [cursed], 암흑: [cursed], 둔화: [slowed], "시간 정지": [slowed], 에어본: seal("#d0a070"), "시야 차단": seal("#c0c0ff"), 실명: seal("#c0c0ff"),
  "불안정 룬 각인": seal("#7f9cff"), "약점 스캔": seal("#7f9cff"), "공허 잠식": seal("#ff3cf0"),
};
/** Draw up to two statuses on a body whose feet are at screen (x, y): behind it what goes behind, over it the rest. */
function wear(cx, id, kinds, spr, ax, ay, x, y, flip, mirror) {
  let n = 0;
  for (const k of kinds) {
    const d = WORN[k], key = id + k; if (!d || n >= (few ? 1 : 2)) continue;
    let q = auras.get(key);
    if (!q) { if (auras.size >= (few ? 4 : 14)) continue; auras.set(key, (q = { id: "w" + ++serial, worn: true, t0: now, t: -9, p: null })); rolls.set(q.id, q); }
    n++; q.seen = now;
    if (!q.busy && (q.spr !== spr || now - q.t > (studio === false ? 0.12 : 0.05))) { // a new pose, or time for the next picture
      const [w, h] = d[0].meta.size, [ox, oy] = d[0].meta.origin, half = Math.max(ox, w - ox) + Math.max(0, ax - 12, spr.width - ax - 12), up = oy + Math.max(0, spr.height - 38);
      q.busy = true; q.spr = spr; q.t = now;
      ask({ id: q.id, mod: MOD.get(d[0]), o: { light: 0.7, ...d[1] }, on: bodyNo(actorOf(spr, ax, ay, mirror)), b: { w: half * 2, h: h - oy + up, ox: half, oy: up }, t0: now - q.t0, dt: 0, n: 1 });
    }
    const p = q.p; if (!p) continue;
    if (p.b) { cx.globalCompositeOperation = "destination-over"; put(cx, p, p.b, x, y, flip); cx.globalCompositeOperation = "source-over"; }
    put(cx, p, p.f, x, y, flip); glows.push((g) => put(g, p, p.l, x, y, flip));
  }
}
function undress(k, q) { auras.delete(k); rolls.delete(q.id); shut(q.p); }
const rims = new WeakMap();
/** The 1 px outline just outside a sprite, in one colour. */
function outline(spr, col) {
  let m = rims.get(spr); if (!m) rims.set(spr, (m = {}));
  if (m[col]) return m[col];
  const c = document.createElement("canvas"), g = c.getContext("2d"), s = S.silhouette(spr, col); c.width = spr.width + 2; c.height = spr.height + 2;
  for (const [dx, dy] of [[0, 1], [2, 1], [1, 0], [1, 2]]) g.drawImage(s, dx, dy);
  g.globalCompositeOperation = "destination-out"; g.drawImage(spr, 1, 1);
  return (m[col] = c);
}

// ---------------- monsters ----------------
/** The look a species fights in (O.skillfx.foe), as a palette for an effect. */
const look = (sp) => { const I = sp && O.skillfx.foe(sp); return I && { I, palette: tint(I.rh[3], 8), glow: I.rh[3] }; };
/** One that was not there a frame ago: a boss steps out of a portal, the rest out of a puff of smoke. One that just died begins to fall at once: the news of it comes a frame later, and until then nothing would be drawn. */
function appear(list) {
  for (const m of list || []) {
    if (m.dead || m.d) { if (known.delete(m.id)) R.kill(m.id); continue; }
    if (known.has(m.id)) continue;
    known.add(m.id); if (now - mapAt < 2) continue; // the ones a map opens with
    if (m.boss || m.b) { const L = look(m.species || m.sp); play(spawnPortal, m.x, m.y, { palette: L.palette }, { rate: 1.4, glow: [L.glow, 90] }); } else play(poof, m.x, m.y, { light: 0.3 }, { lit: true, skip: 0.06, rate: 1.7 });
  }
}
/** Called for each monster before it is drawn: notices its blow landing; returns px of recoil from the last hit. */
function monster(m, f, wind) {
  f.id = m.id; f.half = m.w / 2;
  if (wind) { f.kind = wind; f.wind0 = f.wind0 || now; } else if (f.kind) { strike(m, f); f.kind = null; f.wind0 = 0; }
  if (!f.jolt || !R.shk.on || calm.matches) return 0;
  const u = now - f.jolt; if (u > 0.16) return 0;
  return Math.round(f.push * 4 * (1 - u / 0.16) + (G.hitstop > 0 ? (Math.floor(now * 40) % 2 ? 1 : -1) : 0));
}
/** Claws, teeth and blades are in the pictures themselves (client/antics.js); a blow that strikes the ground raises its dust. */
function strike(m, f) {
  if (/^(basic|strong)$/.test(f.kind) && f.spr && f.spr.quake) play(puff, m.x + f.face * (f.half + 0.3), m.y, { palette: soil(m.x, m.y), n: 6, push: f.face, size: 4 }, { lit: true });
}
/** The blow that just landed: thrown the way it was struck, by the kind of weapon that struck it. */
function hit(f, crit) {
  if (last.dot) return true;
  if (f.jolt && now - f.jolt < 0.05) return true;
  const by = last.by && where(last.by), dir = by ? (f.x >= by.x ? 1 : -1) : -f.face || 1, al = share(last.by), h = f.spr ? f.spr.height : 40;
  f.jolt = now; f.push = dir;
  const arm = (people.get(last.by) || {}).weapon, base = arm ? O.rig.base(arm) : "", o = { flip: dir < 0, height: Math.max(8, Math.round(h * 0.056) * 8), light: 0.5 }, magic = /bolt|tome/.test(base);
  if (crit) play(critHit, f.x, f.y, magic ? { ...o, palette: PAL.arcane } : o, { al, skip: 0.045, glow: ["#ffd040", 90] });
  else if (/smash|punch|shove/.test(base)) play(bluntHit, f.x, f.y, o, { al, glow: ["#ffc98a", 60] });
  else play(hitSpark, f.x, f.y, magic ? { ...o, palette: PAL.arcane } : o, { al, glow: [magic ? "#9a48ec" : "#ffb35c", 60] });
  return true;
}
/** Death: what has fallen (f.spr, the last picture of its fall) comes apart pixel by pixel, burns or shatters by what it was suffering from. */
function kill(f) {
  const spr = f.spr, flip = f.face < 0, actor = actorOf(spr, spr.ox, spr.height - 3 - (spr.low || 0)), k = f.kinds || [], x = f.x, y = f.y, c = hueOf(actor), crowd = live.filter((e) => e.body).length >= (few ? 1 : 4);
  const o = { actor, flip }, dir = (f.push || (ST.me.x > x ? -1 : 1)) * (flip ? -1 : 1);
  if (f.boss) { play(smallExplosion, x, y, {}, { end: 2.4, glow: ["#ff9a3c", 200] }); play(wave, x, y, { r: 150 }, {}); }
  const slime = /slime/.test((f.cls || {}).body);
  if (slime) play(splash, x, y, { palette: tint(c, 8), stone: false }, { lit: true, rate: 1.3 });
  if (crowd) { if (!slime) play(poof, x, y, {}, { lit: true, rate: 1.3 }); } // a whole pack at once: smoke is enough
  else if (has(k, "빙결", "혹한")) play(shatterDeath, x, y, o, { body: true, skip: 1.35, rate: 1.3, glow: ["#7fe9ff", 80] });
  else if (has(k, "화상") || actor.w * actor.h > 9000) play(dissolveBurn, x, y, o, { body: true, skip: 0.3, rate: 1.7, glow: ["#ff8a2a", 90] });
  else play(disintegrate, x, y, { ...o, palette: tint(c, 8), accent: tint(c, 3), wind: dir, light: 0.45 }, { body: true, skip: 0.46, rate: 1.5, glow: [c, 70] });
  return true;
}
/** What a monster suffers from, on its body, and an outline in the colour of the mark a combo can set off. (x, y): bottom middle of the sprite, drawn w x h. */
function suffer(cx, m, f, x, y, w, h) {
  const marks = m.primer ? Object.keys(m.primer) : m.pr || [], spr = f.spr, flip = f.face < 0;
  f.kinds = [...new Set([...(m.status ? Object.keys(m.status) : m.st || []), ...marks])];
  if (marks.length) {
    const c = outline(spr, R.PRIMER_COL[marks[0]] || "#ffffff");
    cx.save(); cx.translate(x, y); if (flip) cx.scale(-1, 1); cx.globalAlpha = 0.75 + 0.25 * Math.sin(now * 7);
    cx.drawImage(c, -Math.round((spr.ox * w) / spr.width) - 1, -h - 1, Math.round((c.width * w) / spr.width), Math.round((c.height * h) / spr.height)); cx.restore();
  }
  if (f.kinds.length) wear(cx, m.id, f.kinds, spr, spr.ox, spr.height, x, y, flip, false);
  return true;
}
/** The floor a coming blow will hit: chevrons running in, filling from both ends until it lands. */
let chev = null;
function warn(cx, f, x, y, r, wipe) {
  if (!chev) {
    chev = document.createElement("canvas"); chev.width = 12; chev.height = 9; const g = chev.getContext("2d");
    for (let j = 0; j < 9; j++) for (let i = 0; i < 12; i++) { const on = (i + 12 - Math.abs(j - 4)) % 12 < 5; g.fillStyle = on ? "rgba(255,86,64,0.85)" : (i + j) % 2 ? "rgba(150,16,32,0.55)" : "rgba(150,16,32,0.25)"; g.fillRect(i, j, 1, 1); }
  }
  const u = clamp((now - (f.wind0 || now)) / (warned.get(f.id) || (wipe ? 3 : 1.2))), run = Math.floor(now * 30) % 12, w = Math.round(r);
  cx.save(); cx.translate(x, y - 9);
  for (const s of [1, -1]) {
    cx.save(); cx.scale(s, 1); cx.beginPath(); cx.rect(0, 0, w, 9); cx.clip(); cx.scale(-1, 1); // the tile's chevrons point right: turned inward on both sides
    for (let i = -w - 12; i < 12; i += 12) if (x - s * i > -24 && x - s * i < R.VW + 24) cx.drawImage(chev, i + run, 0);
    cx.scale(-1, 1); cx.fillStyle = "rgba(255,206,120,0.5)"; cx.fillRect(Math.round(w * (1 - u)), 0, w, 9);
    cx.restore(); cx.save(); cx.scale(s, 1);
    cx.fillStyle = "#ff5640"; cx.fillRect(0, 0, w, 1); cx.fillRect(0, 9, w, 1); cx.fillStyle = "#ffe2b0"; cx.fillRect(w - 1, -7, 2, 17); cx.fillRect(Math.round(w * (1 - u)), 0, 1, 9);
    cx.restore();
  }
  cx.restore();
  return true;
}

// ---------------- avatars ----------------
// an attack pose (the rig's atk_ name) and the swing that fits it: effect, options, how far in it makes contact (s), upward cut
const POSE = {
  slash: [swordSlash, { radius: 46 }, 0.045], slash2: [swordSlash, { radius: 44 }, 0.045, 1], slash3: [heavyCleave, {}, 0.32], cleave: [heavyCleave, {}, 0.32], iai: [swordSlash, { radius: 56 }, 0.045], riposte: [doubleSlash, { palette: PAL.holy }, 0.045], spin: [spinSlash, {}, 0.12],
  stab: [thrust, { reach: 44 }, 0.05], stabB: [thrust, { reach: 48 }, 0.05], stab2: [daggerFlurry, {}, 0.04], stab3: [daggerFlurry, {}, 0.04], thrust: [thrust, { reach: 66 }, 0.05], lunge: [thrust, { reach: 78 }, 0.05], twirl: [spinSlash, {}, 0.12], vault: [heavyCleave, {}, 0.32],
  smash: [hammerSmash, {}, 0.13], heave: [swordSlash, { radius: 44 }, 0.045, 1], bash: [thrust, { reach: 34 }, 0.05], shove: [thrust, { reach: 32 }, 0.05], shoveUp: [swordSlash, { radius: 36 }, 0.045, 1], shove3: [hammerSmash, {}, 0.13],
  punch: [thrust, { reach: 30 }, 0.05], punchB: [thrust, { reach: 32 }, 0.05], upper: [swordSlash, { radius: 34 }, 0.045, 1], kick: [swordSlash, { radius: 36 }, 0.045, 1],
};
const HAND = { knight: PAL.ice, swordsman: PAL.ice, lancer: PAL.electric, tactician: PAL.metal, warrior: PAL.ember, martial: PAL.ember, huntsman: PAL.leaf, rogue: PAL.arcane, cleric: PAL.holy, craft: PAL.lava, farm: PAL.leaf, art: PAL.neon };
function swing(id, a, pose, face) {
  const al = share(id), fam = a.job && (O.prog.jobById[a.job] || {}).family, d = POSE[pose], follow = () => where(id);
  if (!d) return void (/shoot|volley/.test(pose) ? 0 : play(pop, a.x + face * 1.1, a.y - 1.35, { palette: PAL.arcane, n: 9, speed: 70 }, { al, glow: ["#9a48ec", 50] }));
  const o = { ...d[1], flip: face < 0, light: 0.55 }; if (HAND[fam] && !o.palette) o.palette = HAND[fam];
  play(d[0], a.x, a.y, o, { al, skip: d[2], end: d[2] + 0.8, up: d[3] && 26, at: follow, glow: ["#bcd8ff", 60] });
}
/** Called for each avatar after its sprite is drawn. */
function avatar(cx, a, me, spr, ox, x, y, face, anim) {
  const id = me ? G.char.id : a.id; let s = people.get(id); if (!s) people.set(id, (s = { t: 0, y: a.y }));
  Object.assign(s, { x: a.x, y: a.y, spr, ox, face, weapon: a.weaponId || a.w, seen: now });
  if (/^atk_/.test(anim) && a.animDur) { // the swing leaves the weapon as the pose strikes, a quarter into its period
    if (a.animT < s.t) s.cut = false;
    if (!s.cut && a.animT >= a.animDur * 0.25) { s.cut = true; swing(id, a, anim.slice(4), face); }
    s.t = a.animT;
  } else { s.t = 0; s.cut = false; }
  if (!me) { // the player's own steps are already announced by the game
    if (s.air && anim !== "air" && !/^dodge/.test(anim)) play(puff, a.x, a.y, { palette: soil(a.x, a.y) }, { lit: true, al: share(id) });
    if (anim === "run" && now > (s.step || 0)) { s.step = now + 0.24; play(puff, a.x - face * 0.3, a.y, { palette: soil(a.x, a.y), n: 2, push: -face, spread: 34, size: 2.4, grit: 1 }, { lit: true, al: share(id) }); }
  }
  s.air = anim === "air";
  if (me && a.guarding) loop(cx, "guard", guard, {}, 15, x + face * 2, y, face < 0);
  if (a.shield > 0) loop(cx, "shield", divineShield, { palette: PAL.electric, radius: 30, actor: NOBODY }, 15, x, y - 2, false);
  if (me) { const on = Object.keys(G.pst || {}).filter((k) => G.pst[k] > now); if (on.length && !a.dead) wear(cx, "me", on, spr, ox, O.rig.FY, x, y, face < 0, face < 0); }
  return true;
}
const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], ECHO = ["#172a78", "#2550d0", "#3f8cff", "#7cc8ff", "#c8f0ff"], echoes = new WeakMap();
/** An after-image: the sprite's shape in one step of the ramp, eaten away by the dither as it fades (k 1..0). */
function echo(spr, k) {
  const i = clamp(Math.ceil(k * 5) - 1, 0, 4); let m = echoes.get(spr); if (!m) echoes.set(spr, (m = []));
  if (m[i]) return m[i];
  const c = document.createElement("canvas"), g = c.getContext("2d"); c.width = spr.width; c.height = spr.height; g.drawImage(spr, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height), p = new Uint32Array(d.data.buffer), v = hex(ECHO[i]);
  for (let j = 0; j < p.length; j++) p[j] = p[j] >>> 24 > 127 && (i + 1) * 2.7 > BAY[(((j / c.width) & 3) << 2) | (j % c.width & 3)] ? v : 0;
  g.putImageData(d, 0, 0);
  return (m[i] = c);
}
/** The trail of a dodge or dash, drawn behind the avatar. */
function trail(cx, a, me, spr, ox, anim) {
  const id = me ? G.char.id : a.id, on = me ? a.dashing : /^dodge/.test(anim); let l = trails.get(id);
  if (!l) { if (!on) return true; trails.set(id, (l = [])); }
  if (on && (!l.length || now - l[l.length - 1].t > 0.045)) l.push({ spr, x: a.x, y: a.y, t: now, ox });
  while (l.length && now - l[0].t > 0.3) l.shift();
  cx.globalAlpha = 0.85 * share(id);
  for (const q of l) { const s = R.toScreen(q.x, q.y); cx.drawImage(echo(q.spr, 1 - (now - q.t) / 0.3), s.x - q.ox, s.y - O.rig.FY); }
  cx.globalAlpha = 1; if (!l.length) trails.delete(id);
  return true;
}

// ---------------- the world ----------------
const GATE = { secret: PAL.cyber, transport: PAL.gold, gate: PAL.arcane, plain: PAL.ice };
function portal(cx, x, y, kind) { loop(cx, "portal" + kind, portalFx, { palette: GATE[kind] || PAL.ice }, 15, x, y); return true; }
function station(cx, x, y, type) { if (type !== "campfire") return false; loop(cx, "fire", campfire, { light: 0.4 }, 15, x, y); return true; }
/** What is left to harvest where a monster fell. */
function corpse(cx, x, y) { loop(cx, "remains", remains, {}, 12, x, y); return true; }
/** Drops: spinning coins, and a beam over a find worth running to. Returns true when the drop itself is drawn. */
function drop(cx, x, y, d) {
  if (x < -60 || x > R.VW + 60) return true;
  if (d.or) { loop(cx, "coin", coin, {}, 15, x, y); return true; }
  const it = O.content.items[d.item] || {}, pal = it.grade === 6 ? "gold" : /^wpn_/.test(d.item) ? "arcane" : it.rare ? "electric" : ""; // a rare by-product has no grade of its own
  if (pal) loop(cx, "beam" + pal, lootBeam, { palette: PAL[pal], light: 0.35 }, 12, x, y);
  return false;
}
/** Dust in the colour of what it is kicked from: the land's own, or wood on a platform. */
const soils = {};
function soil(x, y, col) {
  const wood = G.map.get(Math.floor(x), Math.floor(y + 0.1)) === O.mapgen.PLAT, c = wood ? "#a37c55" : col || S.shade((S.THEME[G.map.sub.theme] || S.THEME.plains).top, 0.35), t = mix(hex(c), hex("#b7a48c"), 0.6);
  return (soils[c] = soils[c] || [mix(t, BLACK, 0.55), mix(t, BLACK, 0.28), t, mix(t, WHITE, 0.45)].map(toHex));
}
function dust(x, y, n, col) {
  const palette = soil(x, y, col), me = G.me || {}, v = me.vx || 0, dir = me.dashTime > 0 ? -me.facing : 0;
  if (n >= 10) play(heavyLanding, x, y, { actor: NOBODY, stone: palette[1] }, { lit: true, rate: 1.4 });
  play(puff, x, y, { palette, n: n >= 10 ? 9 : n < 3 ? 2 : n + 1, push: dir || (n === 1 ? -Math.sign(v) || 0 : n === 5 ? -me.facing || 0 : 0), spread: n >= 10 ? 90 : n < 3 ? 30 : n >= 5 ? 80 : 52, size: n >= 10 ? 5 : n < 3 ? 2.2 : 3.6, grit: Math.min(6, n) }, { lit: true });
  return true;
}
function blink(x0, x1, y, id) { const b = person(id || G.char.id); if (!b) return false; play(blinkOut, x0, y, b, { skip: 0.28, rate: 2.2, glow: ["#9a48ec", 70] }); play(blinkIn, x1, y, b, { skip: 0.3, rate: 2.2, glow: ["#9a48ec", 70] }); return true; }

// ---------------- events ----------------
const COMBO = { // each status combo detonates in its own element; the last number skips to the moment the hit-stop should hold on
  shatter: [iceShatter, {}, 0.6], thermal: [smallExplosion, { size: 0.7 }, 0.07], overload: [thunderclap, { reach: 80, light: 0.4 }, 0.2], meltdown: [splash, { palette: PAL.poison, stone: false }, 0.2], hemotoxin: [darkExplosion, { palette: PAL.blood }, 0.53], crash: [groundSlam, {}, 0.08],
  rupture: [critHit, { palette: PAL.blood }, 0.04], nightmare: [darkExplosion, {}, 0.53], blindside: [smite, { palette: PAL.metal, light: 0.45 }, 0.61], purify: [smite, { light: 0.45 }, 0.61], rune: [manaBurst, { palette: PAL.electric, light: 0.45 }, 0.31], void: [implosion, { palette: PAL.neon }, 0.4],
};
function event(e) {
  if (e.t === "dmg") last = e;
  else if (e.t === "tele") warned.set(e.id, e.dur); // how long this wind-up lasts
  else if (e.t === "hurt") {
    const p = where(e.id), al = share(e.id), s = people.get(e.id); if (!p || !s) return;
    const flip = s.face < 0, x = p.x + s.face * 0.4;
    if (e.just) play(parry, x, p.y, { flip }, { al, glow: ["#bfe8ff", 110] });
    else if (e.guard) play(shieldBlock, x, p.y, { flip }, { al: al * 0.85, rate: 1.6, glow: ["#7cc8ff", 70] });
    else play(hitSpark, p.x, p.y, { palette: PAL.blood, flip: e.dir < 0, height: 24 }, { al, glow: ["#ff5a50", 50] });
  } else if (e.t === "heal") {
    if (now - (healed.get(e.id) || -9) < 1.5) return; healed.set(e.id, now);
    const p = where(e.id); if (p) play(heal, p.x, p.y, { actor: NOBODY, palette: PAL.heal }, { al: share(e.id), rate: 1.2, at: () => where(e.id), glow: ["#7ee88a", 70] });
  } else if (e.t === "combo") {
    const d = COMBO[e.k]; if (d) play(d[0], e.x, R.ground(e.x, e.y), d[1], { skip: d[2], end: d[2] + 1.7, rate: 1.3, al: Math.max(0.4, share(e.by)), glow: [e.color, 140] });
  } else if (e.t === "fx") {
    const L = look(e.sp);
    if (e.k === "wipe") { // it takes the whole field: the great burst where it stands, and its element breaking out all along the ground
      if (!L || /dark|void|blood/.test(L.I.el)) play(darkExplosion, e.x, R.ground(e.x, e.y), { palette: L ? L.palette : PAL.lava }, { skip: 0.53, end: 2.4, glow: [L ? L.glow : "#ff5040", 260] });
      else for (const r of [165, 110]) play(wave, e.x, R.ground(e.x, e.y), { palette: tint(L.glow, 5), r }, { rate: r / 165, glow: [L.glow, 260] });
      if (L) for (const dx of few ? [-6, 0, 6] : [-10, -5, 0, 5, 10]) skillBlast(L.I, e.x + dx, R.ground(e.x + dx, e.y), 5, 1);
    }
    else if (e.k === "splat") play(bluntHit, e.x, e.y + 1, { height: 22 }, { glow: ["#ffc98a", 60] });
    else if (e.k === "summon") play(spawnPortal, e.x, R.ground(e.x, e.y - 0.5), L ? { palette: L.palette } : {}, { skip: 0.2, rate: 1.5, glow: [L ? L.glow : "#9a48ec", 90] });
    else if (e.k === "power") play(holyPillar, e.x, R.ground(e.x, e.y - 0.5), {}, { skip: 0.5, rate: 1.4, glow: ["#ffe080", 200] });
  }
}
/** Server messages: a level gained lifts the player in light, a job unlocked brings down a pillar. */
function news(kind) {
  const p = ST && ST.me; if (!p) return;
  if (kind === "level") { play(levelUp, p.x, p.y, { actor: NOBODY, text: " " }, { at: () => ST.me, glow: ["#ffe066", 120] }); R.text(p.x, p.y - 3.4, "LEVEL UP!", "#ffde5e", 17, 2); } else play(holyPillar, p.x, p.y, {}, { skip: 0.3, glow: ["#fff09a", 200] });
}

// ---------------- skills ----------------
// O.skillfx keeps what a skill is made of: the charge, the flash, the job's own marks. What lands is drawn here, in the colours of
// the skill's element (I.rh, the game's ramp): the closing blow of an area, a melee swing, a summon arriving. Each returns true
// when it drew, and the caller then leaves out its own drawing of the same thing.
const BLAST = { // element: [effect, options from the reach in metres, seconds to skip to the moment it goes off, true to leave the skill's own blast standing too]
  fire: [smallExplosion, (r) => ({ size: clamp(r / 3.6, 0.7, 1.4) }), 0.07],
  bolt: [thunderclap, (r) => ({ reach: Math.round(clamp(r * 24, 56, 130)), light: 0.4 }), 0.2, true],
  holy: [smite, () => ({ light: 0.45 }), 0.61, true],
  ice: [iceShatter, () => ({}), 0.68, true], // past the block that is struck, to the burst
  dark: [darkExplosion, () => ({}), 0.53],
  shadow: [darkExplosion, () => ({ palette: PAL.shadow }), 0.53],
  blood: [darkExplosion, () => ({ palette: PAL.blood }), 0.53],
  void: [implosion, () => ({ palette: PAL.neon }), 0.4, true],
  arcane: [manaBurst, () => ({ light: 0.45 }), 0.31, true],
  poison: [splash, () => ({ palette: PAL.poison, stone: false }), 0.2, true],
  water: [splash, () => ({ stone: false }), 0.2, true],
  earth: [groundSlam, (r) => ({ reach: Math.round(clamp(r * 24, 56, 130)) }), 0.08],
};
function skillBlast(I, x, y, r, al) {
  const d = BLAST[I.el]; if (!d) return false;
  play(d[0], x, y, I.tint ? { ...d[1](r), palette: tint(I.rh[3], 8) } : d[1](r), { skip: d[2], end: d[2] + 1.7, rate: 1.3, al, glow: [I.rh[3], clamp(r * 30, 90, 220)] });
  return !d[3];
}
/** A melee skill's swing, by the weapon's motion and the skill's own: e is the 'slash' (or whirl 'aoe') event, n how many came in a row. */
function skillSlash(I, e, n, al) {
  const dir = e.dir || 1, span = e.r || 2, b = I.base, ar = I.arch, p = I.p, c = I.rh[3];
  let d;
  if (ar === "flurry") d = b === "slash" ? [doubleSlash, {}, 0.04] : [daggerFlurry, {}, 0.04];
  else if (ar === "whirl") d = [spinSlash, { radius: 40 + 10 * p }, 0.12];
  else if (b === "stab" || b === "thrust") d = [thrust, { reach: Math.round(clamp(span * 24, 44, 120)) }, 0.05];
  else if (b === "punch" || b === "shove") d = [thrust, { reach: 30 + 6 * p }, 0.05];
  else if (b === "smash") d = [hammerSmash, {}, 0.13];
  else if (ar === "leap" || ar === "slam" || (ar === "power" && p >= 3)) d = [heavyCleave, {}, 0.32];
  else d = [swordSlash, { radius: Math.round(clamp(span * 17, 38, 62)) }, 0.045];
  play(d[0], e.x, e.y, { palette: tint(c, 7), light: 0.55, ...d[1], flip: (n % 2 ? -dir : dir) < 0 }, { al, skip: d[2], end: d[2] + 0.8, up: ar === "uppercut" && 26, at: () => where(e.id), glow: [c, 60] });
  return true;
}
/** The moment a skill leaves its caster: a summon steps out of a portal, a vanish is a puff of smoke, a roar or a rally a shockwave. */
function skillCast(I, id, x, y, gy, dir, al) {
  const c = I.rh[3], a = I.arch;
  if (a === "summon") play(spawnPortal, x + dir * 1.2, gy, { palette: tint(c, 8) }, { skip: 0.2, rate: 1.5, al, glow: [c, 90] });
  else if (a === "vanish") play(poof, x, y, { palette: tint(c, 6) }, { lit: true, skip: 0.06, rate: 1.7, al });
  else if (a === "roar" || a === "rally") play(wave, x, gy, { palette: tint(c, 5), r: a === "roar" ? 70 : 90 }, { al, glow: [c, 90] });
  else return false;
  return true;
}

// ---------------- online movement ----------------
// Snapshots come about twelve times a second. Everyone is drawn gliding from where they were to the newest spot over one
// snapshot's time, so nobody jumps and the run pose, which is read off the drawn speed, stays a run.
const track = new Map(); let shots = null, shotAt = 0;
function glide(list) {
  if (track.size > 600) track.clear(); // ids of the long gone
  return (list || []).map((m) => {
    let s = track.get(m.id); const far = s && Math.abs(m.x - s.x1) + Math.abs(m.y - s.y1) > 5;
    if (!s || far) track.set(m.id, (s = { src: m, x0: m.x, y0: m.y, x1: m.x, y1: m.y, t: G.t, d: 0.09 }));
    if (s.src !== m) { const k = clamp((G.t - s.t) / s.d); s.x0 += (s.x1 - s.x0) * k; s.y0 += (s.y1 - s.y0) * k; s.x1 = m.x; s.y1 = m.y; s.d = s.d * 0.7 + clamp((G.t - s.t) * 1.1, 0.04, 0.25) * 0.3; s.t = G.t; s.src = m; }
    const k = clamp((G.t - s.t) / s.d);
    return Object.assign({}, m, { x: s.x0 + (s.x1 - s.x0) * k, y: s.y0 + (s.y1 - s.y0) * k });
  });
}
/** Shots have no id to follow: they fly on at their own speed until the next snapshot. */
function fly(list) {
  if (list !== shots) { shots = list; shotAt = G.t; }
  const u = Math.min(0.2, G.t - shotAt); return (list || []).map((p) => Object.assign({}, p, { x: p.x + p.vx * u, y: p.y + p.vy * u, tr: p.tr + Math.hypot(p.vx, p.vy) * u }));
}

// ---------------- the passes ----------------
function back(cx, st) { // behind everyone, before the scene's light
  ST = st; now = st.time; low = R.quality() === "low"; few = low || calm.matches;
  shine = low ? 0.9 - 0.4 * clamp(st.daylight || 0) : 0.4; // the post pass blooms whatever is bright, so the glow goes in low; plain rendering gets more
  appear(st.monsters);
  step(Math.min(0.05, st.dt || 0.016));
  for (const [k, q] of auras) if (now - q.seen > 0.5 || q.seen > now) undress(k, q);
  for (const e of live) if (e.p) blit(cx, "b", e);
}
function mid(cx) { for (const e of live) if (e.p && e.lit) blit(cx, "f", e); } // dust and smoke: lit with the world
function front(cx) { // after the scene's light: what shines, then all the glow
  for (const e of live) if (e.p && !e.lit) blit(cx, "f", e);
  cx.globalCompositeOperation = "lighter";
  for (const e of live) if (e.p) blit(cx, "l", e, shine);
  cx.globalAlpha = shine; for (const g of glows) g(cx); cx.globalAlpha = 1;
  cx.globalCompositeOperation = "source-over"; glows.length = 0;
}
function lights(L) { for (const e of live) if (e.glow) { const s = R.toScreen(e.x, e.y), k = 1 - clamp((e.f.t0 + e.t) / (e.f.D * 0.7)); if (k > 0) L(e.glow[0], e.glow[1] * 1.4, s.x, s.y - 22, 0.9 * k * e.al); } }
function clear() { live = []; glows.length = 0; auras.forEach((q, k) => undress(k, q)); for (const l of [people, trails, track, healed, warned, known]) l.clear(); mapAt = now; }

// cosmetic code must never break the game: on an error it logs once and switches itself off, and every hook falls back
let off = false;
const safe = (fn, none) => (...a) => {
  if (off) return none;
  try { R = R || O.render; S = S || O.sprites; G = G || (O.game && O.game.G); return fn(...a); } catch (err) { off = true; console.error("pfx off:", err); return none; }
};
O.pfx = {
  back: safe(back), mid: safe(mid), front: safe(front), lights: safe(lights), clear: safe(clear), event: safe(event), news: safe(news), monster: safe(monster, 0), hit: safe(hit), kill: safe(kill), suffer: safe(suffer), warn: safe(warn),
  avatar: safe(avatar), trail: safe(trail), portal: safe(portal), station: safe(station), drop: safe(drop), corpse: safe(corpse), dust: safe(dust), blink: safe(blink), on: () => !off,
  blast: safe(skillBlast), slash: safe(skillSlash), cast: safe(skillCast), blasts: BLAST,
  burst: safe((x, y, c, n, v) => { play(pop, x, y, { palette: tint(c, 5), n: Math.min(16, n || 8), speed: (v || 4) * 24 }, { al: R.fxAlpha, glow: [c, 40] }); return true; }),
  ring: safe((x, y, r, c) => { play(wave, x, y, { palette: tint(c || "#ffd080", 5), r: Math.min(165, Math.round(r * R.PX / 8) * 8) }, { al: R.fxAlpha, glow: [c || "#ffd080", 90] }); return true; }),
  glide: (list) => safe(glide, list)(list), fly: (list) => safe(fly, list)(list),
  /** Seconds the scene moves on this frame: nearly held while a blow connects. */
  dt: (dt) => (!off && G && G.hitstop > 0 ? dt * 0.15 : dt),
  stats: () => ({ live: live.length, auras: auras.size, loops: loops.size, films: films.size, held, waiting: rolls.size, studio: !!studio, off }),
};
