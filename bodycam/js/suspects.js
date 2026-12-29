// Armed people who hear, look, hide behind corners and shoot back.
import * as THREE from '../vendor/three.min.js';
import { Rig, makeGun } from './people.js';
import { Mover, wrap } from './motion.js';

const V = THREE.Vector3, Q = THREE.Quaternion, X = new V(1, 0, 0), Y = new V(0, 1, 0), Z = new V(0, 0, 1), { clamp, lerp } = THREE.MathUtils, rnd = (a, b) => a + Math.random() * (b - a), any = a => a[Math.random() * a.length | 0], soft = t => t * t * (3 - 2 * t);
const LOOKS = [
  [['hoodie'], ['jeans'], ['knit'], ['face0'], ['hands']], [['worn', [.72, .88, 1.05]], ['cargo'], ['boots'], ['slit'], ['face0'], ['hands']], [['army'], ['denim'], ['boots'], ['knit'], ['face1'], ['hands']],
  [['camo'], ['vest'], ['camopants'], ['boots'], ['slit'], ['hood'], ['face0'], ['hands']], [['hoodie', [.13, .14, .16]], ['cargo'], ['boots'], ['slit'], ['face1'], ['hands']],
  [['army', [.32, .32, .36]], ['jeans', [.5, .5, .55]], ['knit'], ['face0'], ['hands']], [['worn', [.3, .32, .38]], ['denim'], ['boots'], ['slit'], ['face1'], ['hands']],
];
const WAY = { calm: ['calm'], ready: ['ready'], aim: ['aim'], run: ['run'], brake: ['run', 'aim'], limp: ['limp'], low: ['crouch'] }, HANGS = ['calm', 'run'];          // kinds of clip; where the pistol hangs in one hand
const REEL = ['hit_chest', 'hit_chest', 'hit_gut', 'hit_gut', 'hit_chest', 'hit_chest', 'hit_l', 'hit_l', 'hit_leg', 'hit_leg', 'hit_leg', 'hit_leg'];
// bone, far end (bone or offset), radius, damage, ragdoll part
const HIT = [['Head', [.13, 0, 0], .105, 100, 2], ['Spine2', 'Neck', .165, 62, 1], ['Spine', 'Spine2', .155, 50, 1], ['Pelvis', 'Spine', .15, 42, 0], ['R UpperArm', 'R Forearm', .058, 18, 3], ['R Forearm', 'R Hand', .048, 14, 4], ['L UpperArm', 'L Forearm', .058, 18, 5], ['L Forearm', 'L Hand', .048, 14, 6], ['R Thigh', 'R Calf', .088, 24, 7], ['R Calf', 'R Foot', .062, 18, 8], ['L Thigh', 'L Calf', .088, 24, 10], ['L Calf', 'L Foot', .062, 18, 11]];

export class Suspect {
  constructor(game, look, x, y) {
    this.game = game; const { P, scene } = game; look %= LOOKS.length; this.rig = new Rig(P).wear(LOOKS[look]); this.root = this.rig.root; scene.add(this.root); this.gun = makeGun(P, this.rig.sh); this.rig.mats.push(this.gun.m); this.gun.g.matrixAutoUpdate = false; this.gun.g.matrix.copy(P.gunInHand); this.rig.bone('R Hand').add(this.gun.g);
    this.p = this.root.position.set(x, 0, -y); this.face = rnd(-3.1, 3.1); this.mover = new Mover(P.M, this.rig); this.vel = this.mover.vel; this.two = this.off = this.trig = 0; this.turning = this.nod = 0; this.relaxed = true; this.low = false; this.mean = new V(0, 0, .5); this.hp = 100; this.mode = 'calm'; this.up = 0; this.see = 0; this.nerve = Math.random(); this.close = this.hunts = false; this.wait = rnd(2, 7); this.pitch = 0; this.kick = { x: 0, v: 0 }; this.jerk = new V(); this.jerkV = new V(); this.muzzle = new V(); this.path = []; this.mem = null; this.cool = 0; this.burst = 0; this.stun = 0; this.lame = 0; this.seenFor = 0; this.lost = 9; this.eye = new V(); this.wallFace(); this.mover.place(this.face, WAY.calm);
  }
  wallFace() { let best = 0; for (let i = 0; i < 10; i++) { const a = rnd(-3.14, 3.14), d = this.game.space.ray(this.p.x, 1.4, this.p.z, Math.sin(a), 0, Math.cos(a), 12); if (d > best) { best = d; this.face = a; } } }       // nobody stares at a wall
  /** A noise somebody at this place could have heard. */
  hear(at, reach) { if (this.dead) return; const d = Math.hypot(at.x - this.p.x, at.z - this.p.z); if (d > reach || this.mode === 'fight' && this.lost < 1) return; if (this.mode === 'calm') { this.mode = 'alert'; this.think = rnd(.25, .8) + d * .02; } this.mem = { x: at.x + rnd(-1, 1), z: at.z + rnd(-1, 1) }; this.close = d < 11 || reach > 90; }
  /** Only two of them go looking at a time, the rest wait where they are with the gun up. */
  get may() { return this.nerve > .42 && this.hp >= 60 && this.close && this.game.suspects.filter(s => s !== this && !s.dead && s.hunts).length < 2; }

  goto(x, z) { this.path = this.game.space.path(this.p.x, this.p.z, this.game.space.field(x, z)); }
  hideout() {                                          // a spot nearby that the officer cannot see
    const { space, player } = this.game, e = player.eye; let best = null, bs = 1e9; for (let i = 0; i < 26; i++) { const a = rnd(0, 6.28), r = rnd(.8, 5), x = this.p.x + Math.cos(a) * r, z = this.p.z + Math.sin(a) * r; if (!space.free[space.cell(x, z)] || space.sees({ x, y: 1.45, z }, e)) continue; const s = r + (space.walkable(this.p, { x, z }) ? 0 : 3); if (s < bs) { bs = s; best = { x, z }; } } return best;
  }
  update(dt) {
    if (this.dead) return; const { game, rig, p } = this, { player: pl, space, world } = game, e = pl.eye, dx = e.x - p.x, dz = e.z - p.z, dist = Math.hypot(dx, dz), to = Math.atan2(dx, dz), chest = { x: e.x, y: e.y - .12, z: e.z };
    rig.bone('Head').getWorldPosition(this.eye); const cos = Math.cos(wrap(to - this.face)), look = this.mode === 'calm' ? .1 : -.35, vis = !pl.dead && dist < 30 && cos > look && (this.tick = (this.tick ?? Math.random() * 4 | 0) + 1) % 3 ? this.vis : !pl.dead && dist < 30 && cos > look && (space.sees(this.eye, e) || space.sees(this.eye, chest)); this.vis = vis;
    // --- noticing takes time: longer when calm, shorter up close or in the beam of a torch
    this.see = clamp(this.see + (vis ? dt / ((this.mode === 'calm' ? .75 : .30) * clamp(dist / 9, .45, 1.6) * (pl.light ? .7 : 1)) : -dt * .5), 0, 1);
    if (vis && this.see >= 1) { this.mem = { x: e.x, z: e.z }; this.lost = 0; this.seenFor += dt; if (this.mode !== 'fight') { this.mode = 'fight'; this.close = true; this.cool = rnd(.25, .75); this.plan = null; game.shout?.(this); } } else { this.lost += dt; this.seenFor = Math.max(0, this.seenFor - dt * .7); }
    this.stun = Math.max(0, this.stun - dt); this.cool -= dt; this.wait -= dt;
    // --- decisions
    let speed = 0, wantUp = 0, crouch = false; const hurt = this.hp < 60, busy = !!this.mover.act;
    if (this.mode === 'calm') { if (this.wait < 0) { this.wait = rnd(5, 13); if (this.nerve > .45) { const a = rnd(0, 6.28), x = p.x + Math.cos(a) * 3, z = p.z + Math.sin(a) * 3; if (space.free[space.cell(x, z)] && space.walkable(p, { x, z })) this.path = [{ x, z }]; else this.wallFace(); } } speed = 1.0; }
    else if (this.mode === 'alert') { this.think -= dt; if (this.think < 0) { this.think = rnd(3, 7); this.hunts = this.may; if (this.hunts && this.mem) this.goto(this.mem.x, this.mem.z); else this.path = []; } speed = 1.2; crouch = this.nerve < .25 && !this.path.length; }
    else { wantUp = 1;
      if (this.lost > 1.1 && (this.plan === null || this.wait < 0)) { this.wait = rnd(2, 4.5); this.hunts = this.may; this.plan = this.hunts ? 'push' : 'hold'; if (this.plan === 'push' && this.mem) this.goto(this.mem.x, this.mem.z); }
      if (this.lost < .3 && this.wait < 0) { this.wait = rnd(1.2, 3.2); const r = Math.random(); if (r < (hurt ? .75 : .42)) { const h = this.hideout(); if (h) { this.goto(h.x, h.z); this.plan = 'cover'; } } else if (r < .7) { const s = Math.random() < .5 ? 1 : -1, x = p.x + Math.cos(to) * 1.1 * s, z = p.z - Math.sin(to) * 1.1 * s; if (space.walkable(p, { x, z })) this.path = [{ x, z }]; } else this.path = []; }
      speed = this.plan === 'cover' ? 2.9 : this.plan === 'push' ? (this.lost > 3 ? 1.25 : 1.75) : 1.1; crouch = this.nerve < .2 && !this.path.length && dist > 4;
      if (this.lost > 14) { this.mode = 'alert'; this.think = 0; this.hunts = false; } }
    if (this.lame) speed = Math.min(speed, .62); if (this.path.length && dist < 2.2 && vis) this.path = [];
    // --- where the eyes and the gun point
    const { mover } = this, t = this.path[0], sp = Math.hypot(this.vel.x, this.vel.z), m = this.mem, aimAt = vis && this.see > .5 || !m || this.mode === 'calm' ? null : Math.atan2(m.x - p.x, m.z - p.z), way = t ? Math.atan2(t.x - p.x, t.z - p.z) : null, run = way !== null && speed > 2; let want = vis && this.see > .35 ? to : aimAt ?? way ?? this.face; if (!vis && way !== null && this.lost > .8) want = way;
    // --- a way of walking for it: along the path, slower sideways and backwards, around the others
    const head = run ? way : want, v = new V(); if (t && speed && !busy) { const l = Math.hypot(t.x - p.x, t.z - p.z), last = this.path.length < 2, side = Math.abs(wrap(way - head)), k = Math.min(run ? speed : side > 1.9 ? .8 : side > .9 ? .85 : speed, last ? Math.max(.35, l * 2.4) : 9); if (l < (last ? .16 : .32)) this.path.shift(); else v.set(Math.sin(way) * k, 0, Math.cos(way) * k); }
    const off = Math.abs(wrap(want - mover.yaw)); if (off > (this.low ? 1.1 : .5)) crouch = false;          // nobody turns round on one knee
    if (crouch && sp < .3 && !this.low && !busy) { this.low = true; mover.play(any(['sit', 'kneel']), 1.15); } else if (!crouch && this.low && (!busy || mover.act !== 'rise')) { this.low = false; mover.play('rise', 1.35); }
    if (this.mode !== 'calm' && this.relaxed) { this.relaxed = false; const g = wrap(want - mover.yaw), a = Math.abs(g); mover.play(a > .9 && a < 2.7 ? g > 0 ? 'startle_l' : 'startle_r' : 'raise', this.mode === 'fight' ? 1 : .9); }
    if (this.mode === 'calm') this.relaxed = true;
    const ox = p.x, oz = p.z; mover.step(dt, { x: v.x, z: v.z, yaw: head, kinds: this.low ? WAY.low : this.lame && v.lengthSq() ? WAY.limp : this.mode === 'calm' ? WAY.calm : run ? WAY.run : sp > 1.9 ? WAY.brake : this.mode === 'alert' ? WAY.ready : WAY.aim });
    for (const o of game.suspects) if (o !== this && !o.dead) { const ax = p.x - o.p.x, az = p.z - o.p.z, l = Math.hypot(ax, az); if (l < .6 && l > .01) { p.x += ax / l * (.6 - l) * .3; p.z += az / l * (.6 - l) * .3; } } space.push(p, .24, .3, 1.6);
    const gone = Math.hypot(p.x - ox, p.z - oz) / dt; this.stuck = v.lengthSq() && gone < .12 ? (this.stuck ?? 0) + dt : 0; if (this.stuck > 1.1) { this.stuck = 0; this.path = []; }          // whatever is in the way will not move
    this.walked = (this.walked ?? 0) + gone * dt; if (this.walked > .45 + gone * .22) { this.walked = 0; game.step(this, gone); }
    const y = this.mode === 'fight' ? 11 : 6, ph = vis ? Math.atan2(e.y - .16 - 1.45, Math.max(.6, dist)) : 0, lead = this.mode === 'calm' ? mover.yaw : want; this.turning += (y * y * clamp(wrap(lead - this.face), -1.2, 1.2) - 2 * y * this.turning) * dt; this.face += this.turning * dt; this.nod += (y * y * (ph - this.pitch) - 2 * y * this.nod) * dt; this.pitch += this.nod * dt;
    this.up += clamp((this.stun > .15 ? .3 : wantUp) - this.up, -dt * 2.6, dt * 3.4); this.show(dt);
    // --- trigger discipline is poor
    if (this.mode === 'fight' && vis && this.see >= 1 && this.up > .94 && this.two > .96 && this.off > .96 && this.stun < .05 && !run && this.cool <= 0 && Math.abs(wrap(to - this.face)) < .12 && game.suspects.filter(s => s !== this && !s.dead && s.since < .8).length < 2) { if (this.burst <= 0) this.burst = 1 + (Math.random() * (dist < 6 ? 3.4 : 2.2) | 0); this.fire(dist); this.burst--; this.cool = this.burst > 0 ? rnd(.19, .4) : rnd(.8, 1.9); }
  }
  fire(dist) {
    const { game } = this, pl = game.player, e = pl.eye, mz = this.muzzle, aim = new V(e.x, e.y - .15, e.z).sub(mz).normalize(), err = .056 + .115 * Math.exp(-this.seenFor / 1.5) + .012 * Math.min(3, pl.speed) / 2 + (this.vel.length() > .5 ? .022 : 0) + (this.hp < 60 ? .014 : 0) + (pl.h > .3 ? .008 : 0);
    const a = rnd(0, 6.28), r = err * Math.sqrt(-2 * Math.log(Math.max(1e-4, Math.random()))) * .62; aim.applyAxisAngle(Y, Math.cos(a) * r); aim.y += Math.sin(a) * r; aim.normalize(); this.kick.v += 7.5; this.since = 0; game.enemyShot(this, mz, aim, dist);
  }
  /** Nobody to look out for: stand about. */
  idle(dt) { this.mover.step(dt, { x: 0, z: 0, yaw: this.face, kinds: WAY.calm }); this.show(dt); }
  /** The clip carries the body; trunk, arms and head bring the pistol to where it points. */
  show(dt) {
    const { rig, mover, kick, jerk, mean } = this, { P } = rig, F = P.a, b = n => rig.bone(n), at = n => new V().setFromMatrixPosition(b(n).matrixWorld), hangs = HANGS.includes(mover.kind), reel = REEL.includes(mover.act) || mover.act === 'flinch', near = (v, t, down, up) => v + clamp(t - v, -dt * down, dt * up);
    mover.show(dt); this.since = (this.since ?? 9) + dt; this.two = near(this.two, hangs ? 0 : reel ? .25 : 1, reel ? 3 : 1.9, reel ? 9 : 1.9); this.off = near(this.off, hangs ? 0 : this.two > .2 || reel ? 1 : 0, 2.1, 2); this.trig = near(this.trig, this.mode === 'fight' && this.up > .6 ? 1 : 0, 3, 5); const w = soft(this.two), l = soft(this.off), u = soft(this.up);
    kick.v += (-330 * kick.x - 24 * kick.v) * dt; kick.x += kick.v * dt; this.jerkV.addScaledVector(jerk, -190 * dt).multiplyScalar(Math.exp(-dt * 15)); jerk.addScaledVector(this.jerkV, dt); this.age = (this.age ?? rnd(0, 50)) + dt; const drift = a => (Math.sin(this.age * 1.3 + a) + Math.sin(this.age * 2.9 + a * 2.3) * .5) * .009;
    // --- the trunk makes up what the feet have not turned yet
    const twist = clamp(wrap(this.face - mover.yaw), -.95, .95) * w, side = new V(Math.cos(this.face), 0, -Math.sin(this.face)); for (const [n, k] of [['Spine1', .42], ['Spine2', .58]]) rig.turn(b(n), new Q().setFromAxisAngle(Y, (twist + jerk.y) * k).multiply(new Q().setFromAxisAngle(side, (jerk.x - this.pitch * .4 * w * u) * k)));
    if (w > 0) {
      const mid = at('L UpperArm').add(at('R UpperArm')).multiplyScalar(.5), face = this.face + drift(1) * u, back = new Q().setFromAxisAngle(Y, -this.face), hands = at('L Hand').add(at('R Hand')).multiplyScalar(.5).sub(mid).applyQuaternion(back); if (!reel) mean.lerp(hands, 1 - Math.exp(-dt * 2)); const sway = hands.sub(mean).multiplyScalar(reel ? 0 : .5).clampLength(0, .045);
      const el = lerp(-.60, .17 + this.pitch, u), r = lerp(.50, .555, u) - kick.x * .05, gp = new V(0, Math.sin(el) * r, Math.cos(el) * r).add(sway).applyAxisAngle(Y, face).add(mid), gq = new Q().setFromAxisAngle(Y, face).multiply(new Q().setFromAxisAngle(X, -(lerp(-.80, this.pitch, u) + kick.x * .16 + drift(4)))).multiply(new Q().setFromAxisAngle(Z, drift(7)));
      for (let i = 0; i < 2; i++) for (const s of 'RL') { const t = P.hand[s].p.clone().applyQuaternion(gq).add(gp).sub(at(s + ' UpperArm')), over = t.length() - .548; if (over > 0) gp.addScaledVector(t.normalize(), -over); }          // no arm is longer than it is
      this.arm('R', w, () => rig.reach('R', P.hand.R.p.clone().applyQuaternion(gq).add(gp), gq.clone().multiply(P.hand.R.q), this.face, 1.45));
    }
    if (hangs) { if (l > 0) ['UpperArm', 'Forearm', 'Hand'].forEach((n, i) => b('L ' + n).quaternion.slerp(this.last[i], l)); }          // letting go: no more pulling on a pistol that has left
    else if (l > 0) { const m = b('R Hand').matrixWorld.clone().multiply(P.gunInHand), q = new Q().setFromRotationMatrix(m); this.arm('L', l, () => rig.reach('L', P.hand.L.p.clone().applyMatrix4(m), q.multiply(P.hand.L.q), this.face, 1.45)); this.last = ['UpperArm', 'Forearm', 'Hand'].map(n => b('L ' + n).quaternion.clone()); }
    if (w > 0) { const hd = b('Head'), look = new Q().setFromAxisAngle(Y, this.face).multiply(new Q().setFromAxisAngle(X, .04 - this.pitch * .8)).multiply(P.rest.Head); rig.world(hd, hd.getWorldQuaternion(new Q()).slerp(look, w * lerp(.45, .8, u))); }
    rig.fingers('R', F['hand.beside'], F['hand.trigger'], this.trig); rig.fingers('L', F['hand.relaxed'], F['hand.support'], l); rig.grip.y = l;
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
    this.hp -= h.dmg * rnd(.85, 1.2); const s = wrap(Math.atan2(d.x, d.z) - this.face), trunk = h.zone < 4; this.jerkV.x -= Math.cos(s) * (trunk ? 3 : 1.4) * rnd(.8, 1.2); this.jerkV.y += Math.sin(s) * 2.2 + rnd(-1.2, 1.2); if (h.zone > 7) this.lame = 1; this.mode = 'fight'; this.plan = null; this.lost = Math.min(this.lost, .5); this.mem = { x: this.game.player.eye.x, z: this.game.player.eye.z };
    if (this.hp <= 0) this.die(h, d); else if (this.stun < .25) { this.relaxed = this.low = false; this.path = []; this.stun = Math.min(1.1, this.mover.play(trunk || h.zone > 7 ? REEL[h.zone] : any([REEL[h.zone], 'flinch']), 1.25) * .62); } return this.dead;
  }
  die(h, d) {
    const { game, gun, rig, mover } = this, g = gun.g, behind = Math.cos(Math.atan2(d.x, d.z) - this.face) > .25, sp = this.vel.length(); this.dead = true; g.updateWorldMatrix(true, false); const p = new V(), q = new Q(); g.matrixWorld.decompose(p, q, new V()); game.scene.add(g); g.matrixAutoUpdate = true; g.position.copy(p); g.quaternion.copy(q); this.weapon = game.physics.drop(g, [.014, .058, .092], .85, p, q, this.vel.clone().add(new V(rnd(-.7, .7), .5, rnd(-.7, .7))), new V(rnd(-5, 5), rnd(-4, 4), rnd(-5, 5)), new V(0, -.03, .075));
    this.doll = new game.physics.Doll(rig, this.vel); const act = any(sp > 1.9 ? ['die_run'] : h.zone === 0 ? ['die_drop'] : this.low ? ['die_side', 'die_drop'] : behind ? ['die_fwd', 'die_knees'] : h.zone === 1 ? ['die_back', 'die_stagger', 'die_spin', 'die_knees'] : h.zone < 4 ? ['die_knees', 'die_fwd', 'die_side'] : ['die_side', 'die_spin']); mover.play(act, 1.12);
    const down = h => { let f = Math.ceil(mover.f); while (f < mover.last && mover.M.hip[f * 3 + 2] > h * 8000) f++; return f; }; if (this.low) mover.jump(down(mover.h[2]), mover.last, act); const flat = down(.24); this.ride = ((flat < mover.last ? flat : down(.46)) - mover.f) / 30 / 1.12; this.given = 1; for (const s of 'LR') rig.fingers(s, rig.P.a['hand.relaxed']); rig.grip.set(0, 0);
  }
  /** Going down the way the clip does, unless something is in the way, until the hips are on the floor; from then on it is weight and joints. */
  settle(dt) {
    const { doll, mover } = this; if (this.given > 0) { this.ride -= dt; mover.step(dt, { x: 0, z: 0, yaw: mover.yaw, kinds: WAY.calm }); mover.show(dt, false); if (this.ride < 0 || doll.behind > .3) this.given -= dt / .28; doll.follow(Math.max(0, this.given), dt); }
    const p = doll.parts[0].p; this.rig.light(this.game.world, p.x, Math.max(.3, p.y), p.z);
  }
  remove() { this.root.removeFromParent(); this.gun.g.removeFromParent(); for (const m of this.rig.mats) m.dispose(); this.rig.skeleton.dispose(); }
}
