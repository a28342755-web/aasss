import * as THREE from '../vendor/three.min.js';
import { U, OCC } from './shade.js';
import { loadWorld } from './world.js';
import { BodyCam } from './post.js';
import { loadPeople, makeGun } from './people.js';
import { Space } from './space.js';
import { loadPhysics } from './physics.js';
import { Player } from './player.js';
import { Suspect } from './suspects.js';
import { Effects } from './effects.js';
import { loadSound } from './sound.js';

const $ = id => document.getElementById(id), V = THREE.Vector3, rnd = (a, b) => a + Math.random() * (b - a), clamp = THREE.MathUtils.clamp, ENEMIES = 7, D = Math.PI / 180;
const touch = matchMedia('(pointer: coarse)').matches, lite = touch || navigator.deviceMemory <= 4 || new URLSearchParams(location.search).has('lite'), canvas = $('view');
const game = window.game = { mode: 'load', suspects: [], time: 0, hits: 0, taken: 0 }, fail = e => { console.error(e); $('status').textContent = '실행하지 못했다. ' + (e?.message ?? e); game.mode = 'failed'; };

// --- loading
let renderer, view, cam = new THREE.PerspectiveCamera(90, 1, .03, 90), scene = game.scene = new THREE.Scene();
async function load() {
  if (!canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' })) throw new Error('이 브라우저는 WebGL 2를 지원하지 않는다.');
  renderer = new THREE.WebGLRenderer({ canvas, context: canvas.getContext('webgl2'), antialias: false }); renderer.setPixelRatio(1); renderer.autoClear = false; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; view = game.view = new BodyCam(renderer, { lite }); U.uFlashCol.value.set(.65, .39, .175);
  const bar = [0, 0], show = () => $('bar').style.width = (bar[0] * 82 + bar[1] * 18) + '%';
  const [world, P, sound] = await Promise.all([loadWorld(renderer, scene, { lite, onProgress: f => { bar[0] = f; show(); } }), loadPeople(f => { bar[1] = f; show(); }, lite), loadSound()]);
  const space = new Space(world.meta, [...world.solid.children, ...world.seeThrough.children.filter(m => m.userData.glass)]), physics = await loadPhysics(space.boxes), player = new Player(P, world, space, scene, cam);
  Object.assign(game, { P, world, space, physics, player, sound, beam: U.uBouncePos.value }); game.fx = new Effects({ P, scene, world, space, physics, player, noise: world.noise }); wire(); size(); populate(); player.spawn(world.meta.spawn.player); player.arms.root.visible = false; player.gun.g.removeFromParent();
  await Promise.all([renderer.compileAsync(scene, cam), view.ready()]); game.mode = 'menu'; requestAnimationFrame(frame); for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);      // the exposure settles before the picture is shown
  document.body.dataset.mode = 'menu'; $('start').disabled = false;
}

// --- rules
function populate() {
  for (const s of game.suspects) s.remove(); const { spawn } = game.world.meta, spots = spawn.suspects.slice().sort(() => Math.random() - .5).slice(0, ENEMIES); game.suspects = spots.map(([x, y], i) => new Suspect(game, i, x, y));
}
function begin() {
  const { player, fx, physics, world, sound } = game; physics.clear(); fx.clear(); if (game.played) populate(); game.played = true; player.spawn(world.meta.spawn.player); Object.assign(game, { time: 0, talk: 0, calls: 0, hits: 0, taken: 0, quiet: 0, over: 0, mode: 'play', dead: 0 }); view.cut = 3; say(''); sound.play('beep', { gain: .2, wet: 0, delay: .25 }); sound.play('beep', { gain: .2, wet: 0, delay: .47 });
}
const near = p => Math.hypot(p.x - cam.position.x, p.z - cam.position.z), behind = p => !game.space.sees(p, cam.position), left = () => game.suspects.filter(s => !s.dead).length;
const heard = (name, p, o = {}) => game.sound.play(name, { at: p, blocked: behind(p), ...o });
function strike(o, d, from) {                            // one bullet, whoever fired it: glass first, then whatever stops it
  const { space, fx } = game, { hit, panes } = space.bullet(o, d, 60); let best = null; for (const s of game.suspects) if (s !== from) { const h = s.struck(o, d, hit?.t ?? 60); if (h && (!best || h.t < best.t)) best = h; }
  for (const g of panes) if (!best || g.t < best.t) { const p = o.clone().addScaledVector(d, g.t); if (g.mat === 'glass') { fx.pane(p, new V(...g.n)); heard('glass', p, { gain: 1 }); } else fx.impact(p, new V(...g.n), g.mat, d); } return { hit, best };
}
function wall(hit, o, d) { const p = o.clone().addScaledVector(d, hit.t), k = game.fx.impact(p, new V(...hit.n), hit.mat, d); heard(['wall', 'metal', 'wood', 'glass', 'wall', 'cloth'][k], p, { gain: k === 1 ? .8 : 1.1 }); }
game.enemyShot = (s, muzzle, aim, dist) => {
  const { player: pl, fx } = game, o = muzzle.clone(), d = aim.clone(); fx.shot(o, d, s.gun, s.vel, true); heard('shot', o, { gain: 6, wet: .75 }); const { hit, best } = strike(o, d, s), end = Math.min(hit?.t ?? 60, best?.t ?? 60);
  // distance between the bullet's path and the officer's upright axis
  const e = pl.eye, u = new V(e.x - pl.feet.x, e.y - .1, e.z - pl.feet.z), w = o.clone().sub(new V(pl.feet.x, .15, pl.feet.z)), b = d.dot(u), c = u.dot(u), q = clamp((u.dot(w) - b * d.dot(w)) / (c - b * b), 0, 1), t = b * q - d.dot(w), miss = o.clone().addScaledVector(d, t).sub(new V(pl.feet.x, .15, pl.feet.z).addScaledVector(u, q)).length();
  if (!pl.dead && t > 0 && t < end && miss < .20) { game.taken++; game.quiet = 0; game.sound.play('flesh', { gain: 1, wet: .1 }); game.sound.play('gasp', { gain: .35, wet: .1, delay: .06 }); if (pl.hurt(rnd(20, 30))) die(); return; }
  for (const s2 of game.suspects) if (s2 !== s && !s2.dead) s2.mind.hear(s.p, 'friend', 45);
  if (best) { best.who.hit(best, d, o.clone().addScaledVector(d, best.t)); return; } if (hit) wall(hit, o, d); if (!pl.dead && t > 0 && t < end && miss < 1.1) { game.sound.play('near', { gain: .55, wet: .2 }); pl.jolt = Math.max(pl.jolt, .7); }
};
/** Out loud: one voice at a time, and nobody goes on and on. */
game.call = (s, what, now) => { if (s.dead || game.time < s.talk || !now && game.time < game.talk || what !== 'listen' && left() < 2) return; game.talk = game.time + 1.3; s.talk = game.time + rnd(3, 7); game.calls++; s.cry = heard(what + s.voice, s.eye, { gain: what === 'listen' ? .4 : .9, wet: .5, muffle: 2200, rate: s.tone, delay: now ? .1 : rnd(.05, .3) }); };
game.shout = (s, what) => { game.call(s, what); for (const o of game.suspects) if (o !== s && !o.dead && Math.hypot(o.p.x - s.p.x, o.p.z - s.p.z) * (game.space.look(o.p, s.p) ? 1 : 1.35) < 15) what === 'body' ? o.mind.hear(s.p, 'friend', 99) : o.mind.tell(s, s.mind.mem); };
game.noise = (s, name) => heard(name, s.muzzle, { gain: .45, wet: .3 });
game.step = (s, sp) => { const r = near(s.p); if (r < 16) heard('step', { x: s.p.x, y: .1, z: s.p.z }, { gain: sp > 2 ? 1 : .6, wet: .25 }); };
function die() { const { player: pl, physics, sound } = game, g = pl.gun.g; pl.collapse(); game.over = 1e-3; g.updateMatrixWorld(true); const v = pl.dir.clone().multiplyScalar(1.2); physics.drop(g, [.014, .058, .092], .85, g.position.clone(), g.quaternion.clone(), v, new V(rnd(-3, 3), rnd(-3, 3), rnd(-3, 3)), new V(0, -.03, .075)); sound.play('fall', { gain: .9, wet: .2, delay: .45 }); }
function wire() {
  const { player: pl, sound, fx } = game, alarm = (kind, reach) => { for (const s of game.suspects) s.mind.hear(pl.feet, kind, reach); }; pl.on = {
    step: (sp, low) => { sound.play('step', { gain: low ? .10 : .13 + sp * .05, wet: .22 }); if (Math.random() < .4) sound.play('cloth', { gain: .07 + sp * .02, wet: .05 }); if (!low) alarm('step', sp > 3 ? 10 : 3.6); },
    magOut: () => { sound.play('magout', { gain: .4, wet: .12 }); alarm('mag', 9); }, letGo: game.drop, magIn: () => sound.play('magin', { gain: .5, wet: .12 }), slide: () => sound.play('slide', { gain: .5, wet: .15, from: .16 }), dry: () => sound.play('dry', { gain: .45, wet: .1 }), cloth: () => sound.play('cloth', { gain: .2, wet: .05 }),
    shot: (muzzle, dir) => {
      const d = dir.clone(), o = muzzle.clone(); if (touch) { let best = 2.6 * D; for (const s of game.suspects) if (!s.dead && !behind(s.eye)) { const c = s.rig.bone('Spine2').getWorldPosition(new V()).sub(o).normalize(), a = c.angleTo(dir); if (a < best) { best = a; d.copy(c); } } }          // thumbs get a little help
      fx.shot(o, dir, pl.gun, pl.vel); sound.play('shot', { gain: 3.2, wet: .8 }); game.quiet = 0; alarm('shot', 45);
      const back = cam.position.clone().lerp(o, .35), { hit, best } = strike(back, o.clone().addScaledVector(d, 12).sub(back).normalize()); const q = o.clone().addScaledVector(d, 12).sub(back).normalize(), end = Math.min(hit?.t ?? 60, best?.t ?? 60); for (const s of game.suspects) if (!s.dead && s !== best?.who) { const w = s.eye.clone().sub(back), t = Math.min(end, w.dot(q)); if (t > 0 && w.addScaledVector(q, -t).length() < 1) s.mind.scare(.42); }
      if (!best) return hit && wall(hit, back, q); game.hits++; const p = back.clone().addScaledVector(q, best.t); fx.blood(p, q); heard('flesh', p, { gain: .8 }); if (best.who.hit(best, q, p)) { heard('fall', best.who.p, { gain: .7, delay: .55 }); setTimeout(() => best.who.doll && game.suspects.includes(best.who) && fx.pool(best.who), 2600); const n = left(); say(n ? `남은 인원 ${n}명` : '모두 제압했다'); }
    } };
}
game.drop = (mag, vel, gun = game.player.gun) => {        // the empty magazine falls out of the grip
  const { P, player: pl, physics, scene } = game, o = new THREE.Mesh(mag.geometry, game.steel ??= makeGun(P, pl.arms.sh).m), g = gun.g, b = mag.geometry.boundingBox ?? (mag.geometry.computeBoundingBox(), mag.geometry.boundingBox), mid = b.getCenter(new V()); scene.add(o);
  physics.drop(o, b.getSize(new V()).multiplyScalar(.5).toArray(), .09, mag.getWorldPosition(new V()), g.quaternion.clone(), new V().fromArray(P.gun.magAxis).applyQuaternion(g.quaternion).multiplyScalar(1.8).add(vel), new V(rnd(-3, 3), rnd(-2, 2), rnd(-3, 3)), mid);
};
let hush; function say(t) { $('say').textContent = t; clearTimeout(hush); if (t) hush = setTimeout(() => $('say').textContent = '', 2600); }

// --- controls
const keys = new Set(), pad = { x: 0, z: 0, held: false, aim: false, low: false, run: false }, look = { x: 0, y: 0 }; let trigger = 0, reload = false, locked = false, sense = 1; const KEYS = 'KeyW KeyA KeyS KeyD KeyQ KeyE KeyC KeyR KeyF ShiftLeft ArrowUp ArrowDown ArrowLeft ArrowRight Space'.split(' '), on = (el, t, f, o) => el.addEventListener(t, f, o), key = (...k) => k.some(c => keys.has(c)) ? 1 : 0;
on(window, 'keydown', e => { if (game.mode !== 'play' || !KEYS.includes(e.code) || e.ctrlKey || e.metaKey) return; e.preventDefault(); if (e.repeat) return; keys.add(e.code); if (e.code === 'KeyR') reload = true; if (e.code === 'KeyF') lamp(); if (e.code === 'KeyC') pad.low = !pad.low; }); on(window, 'keyup', e => keys.delete(e.code)); on(window, 'blur', () => { keys.clear(); if (game.mode === 'play' && !game.over) pause(); });
function lamp() { game.player.light = !game.player.light; game.sound.play('switch', { gain: .3, wet: .05 }); }
on(canvas, 'mousedown', e => { if (game.mode !== 'play' || touch) return; if (e.button === 0) trigger = .14; if (e.button === 2) pad.aim = true; }); on(window, 'mouseup', e => { if (e.button === 2 && !touch) pad.aim = false; }); on(canvas, 'contextmenu', e => e.preventDefault());
on(document, 'mousemove', e => { if (game.mode === 'play' && !touch) { look.x += clamp(e.movementX, -250, 250) * .0020 * sense; look.y += clamp(e.movementY, -250, 250) * .0020 * sense; } }); on(document, 'pointerlockchange', () => { const was = locked; locked = document.pointerLockElement === canvas; if (was && !locked && game.mode === 'play' && !game.over) pause(); });
const fingers = new Map(), knob = $('knob'), stick = $('stick');
on(canvas, 'pointerdown', e => { if (!touch || game.mode !== 'play') return; canvas.setPointerCapture(e.pointerId); const l = e.clientX < innerWidth * .42 && ![...fingers.values()].some(f => f.stick); fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, ox: e.clientX, oy: e.clientY, stick: l }); if (l) { stick.style.cssText = `display:block;left:${e.clientX}px;top:${e.clientY}px`; knob.style.transform = ''; } });
const drag = e => { const f = fingers.get(e.pointerId); if (!f) return; if (f.stick) { const x = e.clientX - f.ox, y = e.clientY - f.oy, l = Math.hypot(x, y), k = Math.min(1, l / 52); pad.x = l > 6 ? x / l * k : 0; pad.z = l > 6 ? -y / l * k : 0; pad.run = l > 78 && pad.z > .6; knob.style.transform = `translate(${x / Math.max(l, 1) * Math.min(l, 52)}px,${y / Math.max(l, 1) * Math.min(l, 52)}px)`; } else { look.x += (e.clientX - f.x) * .0052 * sense; look.y += (e.clientY - f.y) * .0046 * sense; f.x = e.clientX; f.y = e.clientY; } };
const lift = e => { const f = fingers.get(e.pointerId); if (f?.stick) { Object.assign(pad, { x: 0, z: 0, run: false }); stick.style.display = 'none'; } fingers.delete(e.pointerId); }; on(window, 'pointermove', drag); on(window, 'pointerup', lift); on(window, 'pointercancel', lift);
const press = (id, down, up) => { on($(id), 'pointerdown', e => { e.preventDefault(); fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); down(); }); if (up) for (const t of ['pointerup', 'pointercancel']) on($(id), t, up); };
press('fire', () => { trigger = .14; pad.held = true; }, () => pad.held = false); press('aim', () => { pad.aim = !pad.aim; $('aim').setAttribute('aria-pressed', pad.aim); }); press('low', () => { pad.low = !pad.low; $('low').setAttribute('aria-pressed', pad.low); }); press('mag', () => reload = true); press('lamp', lamp); on($('halt'), 'click', () => pause());
function grab() { if (touch) return; try { canvas.requestPointerLock()?.catch?.(() => {}); } catch { /* the page still follows the bare mouse */ } }
function screen(mode) { document.body.dataset.mode = game.mode = mode; }
function pause() { if (game.mode !== 'play') return; screen('pause'); keys.clear(); pad.held = pad.aim = false; game.sound.pause(); document.exitPointerLock?.(); $('resume').focus(); }
const go = first => () => { game.sound.start(); if (first) begin(); screen('play'); Object.assign(pad, first ? { low: false, aim: false } : {}); grab(); }; on($('start'), 'click', go(true)); on($('again'), 'click', go(true)); on($('resume'), 'click', go(false)); on($('restart'), 'click', go(true)); on($('sense'), 'input', e => sense = +e.target.value);
function size() { view.resize(innerWidth, innerHeight); renderer.setSize(view.w, view.h, false); } on(window, 'resize', () => view && size());

// --- one step of the world
game.tick = (dt, inp) => {
  const { player: pl, fx, physics, sound, world } = game; game.time += dt; game.quiet += dt;
  if (pl.dead) pl.fall(dt); else { pl.update(dt, inp); if (game.quiet > 5 && pl.hp < 70) pl.hp = Math.min(70, pl.hp + dt * 5); pl.blood = Math.max(pl.hp < 40 ? .3 : 0, pl.blood - dt * .035); }
  for (const s of game.suspects) s.dead ? s.settle(dt) : s.update(dt); physics.step(dt, (k, v) => k.brass ? v > 1 && (k.rang = (k.rang ?? 0) + 1) < 4 && heard('case', k.obj.position, { gain: Math.min(.3, v * .07), wet: .3 }) : heard('metal', k.obj.position, { gain: Math.min(.4, v * .1), rate: .8 })); fx.update(dt);
  if (game.quiet > 30 && !game.over) { game.quiet = 12; const s = game.suspects.filter(s => !s.dead).sort((a, b) => near(a.p) - near(b.p))[0]; if (s) { s.mind.nerve = 1; s.mind.hear(pl.feet, 'shot', 99); } }          // nobody waits in a corner forever
  game.air = (game.air ?? 0) - dt * (1 + pl.breath * 1.2 + (pl.hp < 60 ? .5 : 0)); if (game.air < 0 && !pl.dead) { game.air = 2.3; const g = Math.max(pl.breath * .3, pl.hp < 60 ? .17 : 0); if (g > .04) sound.play('breath', { gain: g, wet: .04, rate: .95 + pl.breath * .25 }); } game.drip = (game.drip ?? 3) - dt; if (game.drip < 0) { game.drip = rnd(1.5, 7); heard('drip', { x: 9, y: .4, z: -12.6 }, { gain: .3, wet: .8 }); }
  if (!game.over && !left()) game.over = 1e-3; if (game.over) game.over += dt;
};
const spheres = [['Pelvis', .19], ['Spine2', .21], ['L Foot', .11], ['R Foot', .11]], at = new V();
function draw(dt) {
  const { player: pl, world, suspects } = game, list = suspects.map(s => [near(s.dead ? s.doll.parts[0].p : s.p), s]).sort((a, b) => a[0] - b[0]).slice(0, OCC / 4); let n = 0; for (const [, s] of list) for (const [b, r] of spheres) { s.rig.bone(b).getWorldPosition(at); U.uOcc.value[n++].set(at.x, at.y, at.z, r); } for (const m of world.mats) if (m.uniforms?.uOccN) m.uniforms.uOccN.value = n;
  pl.glow(dt); world.wind.value += dt; world.brush(dt, [...pl.dead ? [] : [cam.position], ...suspects.filter(s => !s.dead).map(s => s.p)], p => heard('cloth', { x: p.x, y: 1.2, z: p.z }, { gain: .5 })); world.nearFirst(cam); world.shadows(cam.position, suspects.flatMap(s => s.dead ? [s.root, s.gun.g] : [s.root]), pl.light && !pl.dead, pl.dead || game.mode === 'menu' ? null : pl.body.root); if (pl.dead) pl.light = false;
  const t = 55387 + game.time | 0, p = v => String(v).padStart(2, '0'); view.label([`2026-12-29 T${p(t / 3600 | 0)}:${p((t / 60 | 0) % 60)}:${p(t % 60)} +09`, 'BWC-7 #04172']); view.k = .50 - .11 * pl.ads; view.render(scene, cam, dt, { spin: pl.spin, hurt: game.mode === 'menu' ? 0 : pl.blood, dead: game.dead ?? 0, motion: Math.hypot(pl.spin.x, pl.spin.y) + pl.speed * .3 });
}
game.draw = draw; let last = 0, idle = 0; const pace = [];
function frame(t) {
  requestAnimationFrame(frame); const dt = clamp((t - last) / 1000, .001, .05); last = t; if (game.mode === 'pause' || game.mode === 'end' || game.manual) return;
  if (game.mode === 'menu') { idle += dt; cam.position.set(1.55, 1.46 + Math.sin(idle * 1.4) * .004, -7.95); cam.rotation.set((-4 + Math.sin(idle * 1.1) * .35) * D, (-88 + Math.sin(idle * .7) * .6) * D, Math.sin(idle * .9) * .3 * D, 'YXZ'); game.time = 0; game.player.speed = 0; for (const s of game.suspects) s.idle(dt); }
  else {
    trigger -= dt; if (pad.held && game.player.cool < -.09) trigger = .1; const f = touch ? pad.z : key('KeyW', 'ArrowUp') - key('KeyS', 'ArrowDown'), s = touch ? pad.x : key('KeyD', 'ArrowRight') - key('KeyA', 'ArrowLeft'), shots = game.player.shots; game.tick(dt, { x: s, z: f, yaw: look.x, pitch: look.y, fire: trigger > 0, aim: pad.aim, sprint: touch ? pad.run : key('ShiftLeft') > 0, crouch: pad.low, lean: key('KeyE') - key('KeyQ'), reload }); look.x = look.y = 0; reload = false; if (game.player.shots !== shots || game.player.reload >= 0) trigger = 0;
    if (game.player.dead) { game.dead = clamp((game.over - 2.3) / 1.1, 0, 1); if (game.over > 3.6) finish(false); } else if (game.over > 3.2) finish(true);
  }
  cam.updateMatrixWorld(); game.sound.listen(cam); draw(dt); pace.push(t); if (pace.length > 40) { const d = pace.slice(1).map((v, i) => v - pace[i]).sort((a, b) => a - b)[20]; pace.length = 0; if (d > 23 && view.scale > .5) view.setScale(Math.max(.5, view.scale * Math.sqrt(18 / d))); }          // shortcut: resolution only ever goes down, raise it again if long sessions start on a busy machine
}
function finish(won) {
  screen('end'); document.exitPointerLock?.(); const { shots } = game.player, s = game.time | 0; $('verdict').textContent = won ? '3층을 확보했다' : '총에 맞아 쓰러졌다'; $('facts').textContent = `${s / 60 | 0}분 ${s % 60}초 동안 ${shots}발을 쏴 ${game.hits}발을 맞혔고, ${ENEMIES}명 가운데 ${ENEMIES - left()}명을 제압했다.` + (won && game.taken ? ` 맞은 총알은 ${game.taken}발이다.` : ''); $('again').focus();
}
load().catch(fail);
