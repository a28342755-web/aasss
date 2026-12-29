// Armed people: eyes, legs, hands and wounds. What they do with them is decided in mind.js.
import * as THREE from '../vendor/three.min.js';
import { Rig, makeGun, row } from './people.js';
import { Mover, wrap } from './motion.js';
import { Mind } from './mind.js';

const V = THREE.Vector3, Q = THREE.Quaternion, X = new V(1, 0, 0), Y = new V(0, 1, 0), Z = new V(0, 0, 1), { clamp, lerp } = THREE.MathUtils, rnd = (a, b) => a + Math.random() * (b - a), any = a => a[Math.random() * a.length | 0], soft = t => t * t * (3 - 2 * t), RAD = Math.PI / 180;
const ROUNDS = 15, OUT = .3, HOME = 1.24, LOOKS = [
  [['hoodie'], ['jeans'], ['knit'], ['face0'], ['hands']], [['worn', [.72, .88, 1.05]], ['cargo'], ['boots'], ['slit'], ['face0'], ['hands']], [['army'], ['denim'], ['boots'], ['knit'], ['face1'], ['hands']],
  [['camo'], ['vest'], ['camopants'], ['boots'], ['slit'], ['hood'], ['face0'], ['hands']], [['hoodie', [.17, .175, .19]], ['cargo'], ['boots'], ['slit'], ['face1'], ['hands']],
  [['army', [.32, .32, .36]], ['jeans', [.5, .5, .55]], ['knit'], ['face0'], ['hands']], [['worn', [.3, .32, .38]], ['denim'], ['boots'], ['slit'], ['face1'], ['hands']],
];
const WAY = { calm: ['calm'], ready: ['ready'], aim: ['aim'], run: ['run'], brake: ['run', 'aim'], limp: ['limp'], low: ['crouch'] }, HANGS = ['calm', 'run'];          // kinds of clip; where the pistol hangs in one hand
const REEL = ['hit_chest', 'hit_chest', 'hit_gut', 'hit_gut', 'hit_chest', 'hit_chest', 'hit_l', 'hit_l', 'hit_leg', 'hit_leg', 'hit_leg', 'hit_leg'];
// bone, far end (bone or offset), radius, damage, ragdoll part
const HIT = [['Head', [.13, 0, 0], .105, 100, 2], ['Spine2', 'Neck', .165, 62, 1], ['Spine', 'Spine2', .155, 50, 1], ['Pelvis', 'Spine', .15, 42, 0], ['R UpperArm', 'R Forearm', .058, 18, 3], ['R Forearm', 'R Hand', .048, 14, 4], ['L UpperArm', 'L Forearm', .058, 18, 5], ['L Forearm', 'L Hand', .048, 14, 6], ['R Thigh', 'R Calf', .088, 24, 7], ['R Calf', 'R Foot', .062, 18, 8], ['L Thigh', 'L Calf', .088, 24, 10], ['L Calf', 'L Foot', .062, 18, 11]];

export class Suspect {
  constructor(game, look, x, y) {
    this.game = game; const { P, scene } = game; look %= LOOKS.length; this.rig = new Rig(P).wear(LOOKS[look]); this.root = this.rig.root; scene.add(this.root); this.gun = makeGun(P, this.rig.sh); this.rig.mats.push(this.gun.m); this.gun.g.matrixAutoUpdate = false; this.gun.g.matrix.copy(P.gunInHand); this.rig.bone('R Hand').add(this.gun.g);
    this.p = this.root.position.set(x, 0, -y); this.mover = new Mover(P.M, this.rig); this.vel = this.mover.vel; this.two = this.off = this.trig = this.heed = 0; this.turning = this.nod = 0; this.relaxed = true; this.low = false; this.mean = new V(0, 0, .5); this.hp = 100; this.mode = 'calm'; this.up = 0; this.see = 0; this.pitch = 0; this.kick = { x: 0, v: 0 }; this.jerk = new V(); this.jerkV = new V(); this.muzzle = new V(); this.path = []; this.cool = 0; this.burst = 0; this.stun = 0; this.lame = 0; this.eye = new V(); this.beat = Math.random() * 3 | 0;
    this.rounds = ROUNDS; this.changing = -1; this.voice = 'ABC'[look % 3]; this.tone = rnd(.94, 1.05); this.talk = 0; this.aimAt = new V(); this.spare = new THREE.Mesh(P.geo.mag, this.gun.m); this.spare.visible = this.spare.frustumCulled = this.spare.matrixAutoUpdate = false; scene.add(this.spare); this.hand = { p: new V(), q: new Q() }; this.mind = new Mind(this); this.face = this.gaze = this.mind.wide(this.p); this.mover.place(this.face, WAY.calm);
  }
  /** Start on a fresh magazine, if he is not at it already. */
  change() { if (this.changing < 0 && this.rounds < ROUNDS && this.two > .9) { this.changing = 0; if (Math.random() < .5) this.game.call?.(this, 'reload'); } }
  update(dt) {
    if (this.dead) return; const { game, rig, p, mover, mind } = this, { player: pl, space } = game, e = pl.eye, dx = e.x - p.x, dz = e.z - p.z, dist = Math.hypot(dx, dz), to = Math.atan2(dx, dz), chest = new V(e.x, e.y - .15, e.z), calm = this.mode === 'calm';
    // --- eyes: sharp where the head points, slower at the edges, slower still for somebody who crouches, keeps still or stands in the dark
    rig.bone('Head').getWorldPosition(this.eye); const off = Math.abs(wrap(to - this.gaze)), could = !pl.dead && dist < 30 && off < (calm ? 1.4 : 1.75); this.beat = (this.beat + 1) % 3; this.vis = could && (this.beat ? this.vis : space.sees(this.eye, e) || space.sees(this.eye, chest)); const vis = this.vis;
    this.see = clamp(this.see + (vis ? dt / ((calm ? .8 : .3) * clamp(dist / 9, .45, 1.6) * (1 + Math.max(0, off - .7) * 1.6) * (pl.speed < .4 ? 1.15 : 1) * (pl.h > .3 ? 1.25 : 1) * (pl.light ? .65 : lerp(1.7, 1, clamp(pl.lit * 3, 0, 1)))) : -dt * .5), 0, 1);
    this.stun = Math.max(0, this.stun - dt); this.cool -= dt; const it = mind.think(dt, vis, dist), busy = !!mover.act, t = this.path[0], sp = Math.hypot(this.vel.x, this.vel.z), way = t ? Math.atan2(t.x - p.x, t.z - p.z) : null; let { speed, crouch } = it; if (this.lame) speed = Math.min(speed, .62); if (this.path.length && dist < 1.6 && vis) this.path = [];
    // --- a way of walking for it: along the path, slower sideways and backwards; the head turns first, the body after it
    const run = way !== null && speed > 2, want = calm && way !== null ? way : it.turn ? it.look : this.face, head = run ? way : want, v = new V(); if (t && speed && !busy) { const l = Math.hypot(t.x - p.x, t.z - p.z), last = this.path.length < 2, side = Math.abs(wrap(way - head)), k = Math.min(run ? speed : side > 1.9 ? Math.min(speed, 1) : speed, last ? Math.max(this.lame ? .6 : .35, l * 2.4) : 9); if (l < (last ? .16 : .32)) this.path.shift(); else v.set(Math.sin(way) * k, 0, Math.cos(way) * k); }
    const eyes = clamp(wrap((run ? way : calm && way !== null ? way : it.look) + (it.glance ?? 0) - this.face), -1.25, 1.25); this.gaze += clamp(wrap(this.face + eyes - this.gaze), -dt * 5.5, dt * 5.5); this.heed += ((Math.abs(eyes) > .06 ? 1 : 0) - this.heed) * Math.min(1, dt * 4);
    if (Math.abs(wrap(want - mover.yaw)) > (this.low ? 1.1 : .5)) crouch = false;          // nobody turns round on one knee
    if (crouch && sp < .3 && !this.low && !busy) { this.low = true; mover.play(any(['sit', 'kneel']), 1.15); } else if (!crouch && this.low && (!busy || mover.act !== 'rise')) { this.low = false; mover.play('rise', 1.35); }
    if (!calm && this.relaxed) { this.relaxed = false; const g = wrap(want - mover.yaw), a = Math.abs(g); mover.play(a > .9 && a < 2.7 ? g > 0 ? 'startle_l' : 'startle_r' : 'raise', this.mode === 'fight' ? 1 : .9); }
    if (calm) this.relaxed = true;
    const ox = p.x, oz = p.z; mover.step(dt, { x: v.x, z: v.z, yaw: head, kinds: this.low ? WAY.low : this.lame && v.lengthSq() ? WAY.limp : calm ? WAY.calm : run ? WAY.run : sp > 1.9 ? WAY.brake : this.mode === 'alert' ? WAY.ready : WAY.aim });
    for (const o of game.suspects) if (o !== this && !o.dead) { const ax = p.x - o.p.x, az = p.z - o.p.z, l = Math.hypot(ax, az); if (l < .6 && l > .01) { p.x += ax / l * (.6 - l) * .3; p.z += az / l * (.6 - l) * .3; } } space.push(p, .24, .3, 1.6);
    const gone = Math.hypot(p.x - ox, p.z - oz) / dt; this.stuck = v.lengthSq() && gone < .12 ? (this.stuck ?? 0) + dt : 0; if (this.stuck > 1.1) { this.stuck = 0; this.path = []; }          // whatever is in the way will not move
    this.walked = (this.walked ?? 0) + gone * dt; if (this.walked > .45 + gone * .22) { this.walked = 0; game.step(this, gone); }
    // --- the gun follows what he sees a moment late, so that somebody who keeps moving is missed
    if (vis) this.aimAt.lerp(chest, this.mind.seenFor < .05 ? 1 : 1 - Math.exp(-dt * 7.5 * mind.wit)); else if (mind.blind) this.aimAt.set(mind.mem.x, 1.25, mind.mem.z); const aim = vis || mind.blind ? Math.atan2(this.aimAt.x - p.x, this.aimAt.z - p.z) : want;
    const y = this.mode === 'fight' ? 11 : 6, ph = vis ? Math.atan2(this.aimAt.y - 1.45, Math.max(.6, dist)) : 0, lead = calm ? mover.yaw : run ? way : aim; this.turning += (y * y * clamp(wrap(lead - this.face), -1.2, 1.2) - 2 * y * this.turning) * dt; this.face += this.turning * dt; this.nod += (y * y * (ph - this.pitch) - 2 * y * this.nod) * dt; this.pitch += this.nod * dt;
    this.up += clamp((this.stun > .15 ? .3 : it.up) - this.up, -dt * 2.6, dt * 3.4); if (this.changing >= 0) this.reload(dt); this.show(dt);
    // --- the trigger: never through a friend, never more than two of them at once
    if (this.mode === 'fight' && (vis && this.see >= 1 || mind.blind > 0) && this.up > .94 && this.two > .96 && this.off > .96 && this.stun < .05 && !run && this.cool <= 0 && this.changing < 0 && this.rounds > 0 && Math.abs(wrap(aim - this.face)) < .12 && this.open(dist) && game.suspects.filter(s => s !== this && !s.dead && s.since < .8).length < 2) {
      if (this.burst <= 0) this.burst = 1 + (Math.random() * (dist < 5 ? 3.6 : dist < 11 ? 2.4 : 1.4) | 0); this.fire(dist); this.burst--; this.cool = this.burst > 0 ? rnd(.19, .4) : rnd(.7, 1.7); if (mind.blind) mind.blind--; if (!this.rounds) mind.left = Math.min(mind.left, rnd(.1, .4)); }
  }
  /** Nobody of his own between him and what he aims at. */
  open(d, from = this.p, face = this.face) { const s = Math.sin(face), c = Math.cos(face); return !this.game.suspects.some(o => { if (o === this || o.dead) return false; const x = o.p.x - from.x, z = o.p.z - from.z, l = x * s + z * c; return l > 0 && l < d && Math.abs(x * c - z * s) < .42; }); }
  fire(dist) {
    const { game, mind } = this, pl = game.player, mz = this.muzzle, aim = this.aimAt.clone().sub(mz).normalize(), err = (.052 + .115 * Math.exp(-mind.seenFor / 1.4) + (this.vel.length() > .5 ? .022 : 0) + (this.hp < 60 ? .014 : 0) + (pl.h > .3 ? .008 : 0) + mind.fear * .02 + (mind.blind ? .03 : 0)) / mind.wit;
    const a = rnd(0, 6.28), r = err * Math.sqrt(-2 * Math.log(Math.max(1e-4, Math.random()))) * .62; aim.applyAxisAngle(Y, Math.cos(a) * r); aim.y += Math.sin(a) * r; aim.normalize(); this.kick.v += 7.5; this.since = 0; this.rounds--; game.enemyShot(this, mz, aim, dist);
  }
  /** The same magazine change as the officer's, a little slower. */
  reload(dt) {
    const { game, gun } = this, r = this.changing, n = this.changing += dt * .85, mag = gun.part.mag, cue = t => r < t && n >= t, fall = Math.max(0, n - OUT);
    if (cue(OUT - .02)) game.noise(this, 'magout'); if (mag.visible && n < HOME) { mag.position.fromArray(this.game.P.gun.magAxis).multiplyScalar(.8 * fall + 4 * fall * fall); if (fall > .1) { gun.g.updateMatrixWorld(true); game.drop(mag, this.vel, gun); mag.visible = false; } }
    if (cue(.55)) this.spare.visible = true; if (cue(HOME - .27)) game.noise(this, 'magin'); if (cue(HOME)) { this.spare.visible = false; mag.visible = true; mag.position.set(0, 0, 0); } if (cue(1.66) && !this.rounds) game.noise(this, 'slide'); if (n * 30 >= this.game.P.a['swap.body'].length / 4 - 1) this.whole();
  }
  whole() { this.changing = -1; this.rounds = ROUNDS; this.spare.visible = false; this.gun.part.mag.visible = true; this.gun.part.mag.position.set(0, 0, 0); }
  /** Nobody to look out for: stand about. */
  idle(dt) { this.mover.step(dt, { x: 0, z: 0, yaw: this.face, kinds: WAY.calm }); this.show(dt); }
  /** The clip carries the body; trunk, arms and head bring the pistol to where it points. */
  show(dt) {
    const { rig, mover, kick, jerk, mean } = this, { P } = rig, F = P.a, b = n => rig.bone(n), at = n => new V().setFromMatrixPosition(b(n).matrixWorld), hangs = HANGS.includes(mover.kind), reel = REEL.includes(mover.act) || mover.act === 'flinch', near = (v, t, down, up) => v + clamp(t - v, -dt * down, dt * up);
    mover.show(dt); this.since = (this.since ?? 9) + dt; this.two = near(this.two, hangs ? 0 : reel ? .25 : 1, reel ? 3 : 1.9, reel ? 9 : 1.9); this.off = near(this.off, hangs ? 0 : this.two > .2 || reel ? 1 : 0, 2.1, 2); this.trig = near(this.trig, this.mode === 'fight' && this.up > .6 ? 1 : 0, 3, 5); const n = this.changing, c = n < 0 ? 0 : soft(clamp(Math.min(n / .25, (2.1 - n) / .3), 0, 1)), T = n < 0 ? [0, 0, 0, 0, 0, 0] : row(P.a['swap.gun'], 6, n * 30), w = soft(this.two), l = soft(this.off), u = lerp(soft(this.up), 1, c);
    kick.v += (-330 * kick.x - 24 * kick.v) * dt; kick.x += kick.v * dt; this.jerkV.addScaledVector(jerk, -190 * dt).multiplyScalar(Math.exp(-dt * 15)); jerk.addScaledVector(this.jerkV, dt); this.age = (this.age ?? rnd(0, 50)) + dt; const drift = a => (Math.sin(this.age * 1.3 + a) + Math.sin(this.age * 2.9 + a * 2.3) * .5) * .009;
    // --- the trunk makes up what the feet have not turned yet
    const twist = clamp(wrap(this.face - mover.yaw), -.95, .95) * w, side = new V(Math.cos(this.face), 0, -Math.sin(this.face)); for (const [n, k] of [['Spine1', .42], ['Spine2', .58]]) rig.turn(b(n), new Q().setFromAxisAngle(Y, (twist + jerk.y) * k).multiply(new Q().setFromAxisAngle(side, (jerk.x - this.pitch * .4 * w * u) * k)));
    if (w > 0) {
      const mid = at('L UpperArm').add(at('R UpperArm')).multiplyScalar(.5), face = this.face + drift(1) * u, back = new Q().setFromAxisAngle(Y, -this.face), hands = at('L Hand').add(at('R Hand')).multiplyScalar(.5).sub(mid).applyQuaternion(back); if (!reel) mean.lerp(hands, 1 - Math.exp(-dt * 2)); const sway = hands.sub(mean).multiplyScalar(reel ? 0 : .5).clampLength(0, .045);
      const el = lerp(lerp(-.60, .17 + this.pitch, u), .036, c), r = lerp(lerp(.50, .555, u) - kick.x * .05, .5, c), gp = new V(T[0], Math.sin(el) * r + T[1], Math.cos(el) * r + T[2]).add(sway.multiplyScalar(1 - c)).applyAxisAngle(Y, face).add(mid), gq = new Q().setFromAxisAngle(Y, face + T[4] * RAD).multiply(new Q().setFromAxisAngle(X, -(lerp(lerp(-.80, this.pitch, u), 0, c) + T[3] * RAD + kick.x * .16 + drift(4)))).multiply(new Q().setFromAxisAngle(Z, drift(7) + T[5] * RAD));
      for (let i = 0; i < 2; i++) for (const s of 'RL') { const t = P.hand[s].p.clone().applyQuaternion(gq).add(gp).sub(at(s + ' UpperArm')), over = t.length() - .548; if (over > 0) gp.addScaledVector(t.normalize(), -over); }          // no arm is longer than it is
      this.arm('R', w, () => rig.reach('R', P.hand.R.p.clone().applyQuaternion(gq).add(gp), gq.clone().multiply(P.hand.R.q), this.face, 1.45));
    }
    if (hangs) { if (l > 0) ['UpperArm', 'Forearm', 'Hand'].forEach((n, i) => b('L ' + n).quaternion.slerp(this.last[i], l)); }          // letting go: no more pulling on a pistol that has left
    else if (l > 0) { const m = b('R Hand').matrixWorld.clone().multiply(P.gunInHand), q = new Q().setFromRotationMatrix(m); if (n >= 0) { const h = rig.swap(n, new V().setFromMatrixPosition(m), q, this.hand); rig.reach('L', h.p, h.q, this.face, 1.45); if (this.spare.visible) rig.carry(this.spare, n); } else this.arm('L', l, () => rig.reach('L', P.hand.L.p.clone().applyMatrix4(m), q.multiply(P.hand.L.q), this.face, 1.45)); this.last = ['UpperArm', 'Forearm', 'Hand'].map(n => b('L ' + n).quaternion.clone()); }
    const ahead = clamp(wrap(this.gaze - this.face), -1.25, 1.25) * this.heed; if (Math.abs(ahead) > .01) for (const [n, k] of [['Spine2', .12], ['Neck', .38], ['Head', .5]]) if (n !== 'Spine2' || w < .1) rig.turn(b(n), new Q().setFromAxisAngle(Y, ahead * k));
    if (w > 0) { const hd = b('Head'), look = new Q().setFromAxisAngle(Y, this.face + ahead).multiply(new Q().setFromAxisAngle(X, .04 - this.pitch * .8)).multiply(P.rest.Head); rig.world(hd, hd.getWorldQuaternion(new Q()).slerp(look, w * lerp(.7, .85, u))); }
    rig.fingers('R', F['hand.beside'], F['hand.trigger'], this.trig); if (n < 0) { rig.fingers('L', F['hand.relaxed'], F['hand.support'], l); rig.grip.y = l; }
    this.gun.part.slide.position.z = -.044 * Math.max(0, this.since < .025 ? this.since / .025 : 1 - (this.since - .025) / .05); this.root.updateMatrixWorld(true); this.muzzle.set(...P.gun.muzzle).applyMatrix4(this.gun.g.matrixWorld);
    rig.light(this.game.world, this.p.x, 1.15, this.p.z);
  }
  /** An arm part of the way between the clip and where it has to be. */
  arm(s, w, place) { const B = ['UpperArm', 'Forearm', 'Hand'].map(n => this.rig.bone(`${s} ${n}`)), was = B.map(b => b.quaternion.clone()); place(); if (w < 1) B.forEach((b, i) => b.quaternion.copy(was[i].slerp(b.quaternion, w))); B[0].updateWorldMatrix(false, true); }

  /** Nearest body part on a ray, or null. */
  struck(o, d, max) {
    let best = null; const c = this.root.position, tx = c.x - o.x, tz = c.z - o.z, along = tx * d.x + tz * d.z; if (!this.doll && along < -1.2) return null;
    const a = new V(), b = new V(), u = new V(), w = new V();
    HIT.forEach(([from, to, r, dmg, part], i) => { const bone = this.rig.bone(from); bone.getWorldPosition(a); Array.isArray(to) ? b.set(...to).applyMatrix4(bone.matrixWorld) : this.rig.bone(to).getWorldPosition(b);
      // closest approach of the ray to the limb's axis
      u.subVectors(b, a); w.subVectors(o, a); const B = d.dot(u), C = u.dot(u), E = d.dot(w), F = u.dot(w), den = C - B * B; let s = clamp(den > 1e-8 ? (F - B * E) / den : 0, 0, 1), t = B * s - E; if (t < 0) return; const px = o.x + d.x * t - a.x - u.x * s, py = o.y + d.y * t - a.y - u.y * s, pz = o.z + d.z * t - a.z - u.z * s, q = px * px + py * py + pz * pz; if (q > r * r) return; t -= Math.sqrt(r * r - q); if (t < max && (!best || t < best.t)) best = { t, dmg, part, zone: i, who: this };
    }); return best;
  }
  hit(h, d, point) {
    if (this.dead) { this.doll?.push(h.part, d.clone().multiplyScalar(5), point); return false; }
    this.hp -= h.dmg * rnd(.85, 1.2); const s = wrap(Math.atan2(d.x, d.z) - this.face), trunk = h.zone < 4; this.jerkV.x -= Math.cos(s) * (trunk ? 3 : 1.4) * rnd(.8, 1.2); this.jerkV.y += Math.sin(s) * 2.2 + rnd(-1.2, 1.2); if (h.zone > 7) this.lame = 1; if (this.hp > 0) { this.mind.struck(); if (Math.random() < .6) this.game.call?.(this, 'hurt', true); }
    if (this.hp <= 0) this.die(h, d); else if (this.stun < .25) { this.relaxed = this.low = false; this.path = []; if (this.changing >= 0 && this.changing < HOME) { this.changing = -1; this.spare.visible = false; this.gun.part.mag.visible = true; this.gun.part.mag.position.set(0, 0, 0); } this.stun = Math.min(1.1, this.mover.play(trunk || h.zone > 7 ? REEL[h.zone] : any([REEL[h.zone], 'flinch']), 1.25) * .62); } return this.dead;
  }
  die(h, d) {
    const { game, gun, rig, mover } = this, g = gun.g, behind = Math.cos(Math.atan2(d.x, d.z) - this.face) > .25, sp = this.vel.length(); this.dead = true; this.cry?.stop(); if (this.changing >= 0) this.whole(); g.updateWorldMatrix(true, false); const p = new V(), q = new Q(); g.matrixWorld.decompose(p, q, new V()); game.scene.add(g); g.matrixAutoUpdate = true; g.position.copy(p); g.quaternion.copy(q); this.weapon = game.physics.drop(g, [.014, .058, .092], .85, p, q, this.vel.clone().add(new V(rnd(-.7, .7), .5, rnd(-.7, .7))), new V(rnd(-5, 5), rnd(-4, 4), rnd(-5, 5)), new V(0, -.03, .075));
    this.doll = new game.physics.Doll(rig, this.vel); const act = any(sp > 1.9 ? ['die_run'] : h.zone === 0 ? ['die_drop'] : this.low ? ['die_side', 'die_drop'] : behind ? ['die_fwd', 'die_knees'] : h.zone === 1 ? ['die_back', 'die_stagger', 'die_spin', 'die_knees'] : h.zone < 4 ? ['die_knees', 'die_fwd', 'die_side'] : ['die_side', 'die_spin']); mover.play(act, 1.12);
    const down = h => { let f = Math.ceil(mover.f); while (f < mover.last && mover.M.hip[f * 3 + 2] > h * 8000) f++; return f; }; if (this.low) mover.jump(down(mover.h[2]), mover.last, act); const flat = down(.24); this.ride = ((flat < mover.last ? flat : down(.46)) - mover.f) / 30 / 1.12; this.given = 1; for (const s of 'LR') rig.fingers(s, rig.P.a['hand.relaxed']); rig.grip.set(0, 0);
  }
  /** Going down the way the clip does, unless something is in the way, until the hips are on the floor; from then on it is weight and joints. */
  settle(dt) {
    const { doll, mover } = this; if (this.given > 0) { this.ride -= dt; mover.step(dt, { x: 0, z: 0, yaw: mover.yaw, kinds: WAY.calm }); mover.show(dt, false); if (this.ride < 0 || doll.behind > .3) this.given -= dt / .28; doll.follow(Math.max(0, this.given), dt); }
    const p = doll.parts[0].p; this.rig.light(this.game.world, p.x, Math.max(.3, p.y), p.z);
  }
  remove() { this.root.removeFromParent(); this.spare.removeFromParent(); this.gun.g.removeFromParent(); for (const m of this.rig.mats) m.dispose(); this.rig.skeleton.dispose(); }
}
