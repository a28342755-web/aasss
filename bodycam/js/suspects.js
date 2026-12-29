// Armed people who hear, look, hide behind corners and shoot back.
import * as THREE from '../vendor/three.min.js';
import { Rig, makeGun } from './people.js';

const V = THREE.Vector3, Q = THREE.Quaternion, D = Math.PI / 180, X = new V(1, 0, 0), Y = new V(0, 1, 0), clamp = THREE.MathUtils.clamp, rnd = (a, b) => a + Math.random() * (b - a), wrap = a => ((a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
const LOOKS = [[['body0', 'body0'], ['head0', 'mask'], ['neck0', 'neck0']], [['body1', 'body1'], ['head1', 'mask'], ['neck1', 'neck1']], [['body2', 'body2'], ['head2', 'mask'], ['neck2', 'neck2']], [['body3', 'body3'], ['head3', 'mask']]];
// bone, far end (bone or offset), radius, damage, ragdoll part
const HIT = [['Head', [.13, 0, 0], .105, 100, 2], ['Spine2', 'Neck', .165, 62, 1], ['Spine', 'Spine2', .155, 50, 1], ['Pelvis', 'Spine', .15, 42, 0], ['R UpperArm', 'R Forearm', .058, 18, 3], ['R Forearm', 'R Hand', .048, 14, 4], ['L UpperArm', 'L Forearm', .058, 18, 5], ['L Forearm', 'L Hand', .048, 14, 6], ['R Thigh', 'R Calf', .088, 24, 7], ['R Calf', 'R Foot', .062, 18, 8], ['L Thigh', 'L Calf', .088, 24, 10], ['L Calf', 'L Foot', .062, 18, 11]];

export class Suspect {
  constructor(game, look, x, y) {
    this.game = game; const { P, scene } = game; this.rig = new Rig(P).wear(LOOKS[look]); this.root = this.rig.root; scene.add(this.root); this.gun = makeGun(P, this.rig.sh); this.rig.mats.push(this.gun.m); this.gun.g.matrixAutoUpdate = false; this.gun.g.matrix.copy(P.gunInHand); this.rig.bone('R Hand').add(this.gun.g);
    this.p = this.root.position.set(x, 0, -y); this.face = rnd(-3.1, 3.1); this.legs = this.face; this.vel = new V(); this.hp = 100; this.mode = 'calm'; this.up = 0; this.see = 0; this.clip = Math.random() < .3 ? 'crouch' : Math.random() < .5 ? 'look' : 'idle'; this.rig.t = rnd(0, 100); this.nerve = Math.random(); this.close = this.hunts = false; this.wait = rnd(2, 7); this.pitch = 0; this.kick = { x: 0, v: 0 }; this.jerk = new V(); this.jerkV = new V(); this.muzzle = new V(); this.path = []; this.mem = null; this.cool = 0; this.burst = 0; this.stun = 0; this.lame = 0; this.seenFor = 0; this.lost = 9; this.eye = new V(); this.wallFace();
  }
  wallFace() { let best = 0; for (let i = 0; i < 10; i++) { const a = rnd(-3.14, 3.14), d = this.game.space.ray(this.p.x, 1.4, this.p.z, Math.sin(a), 0, Math.cos(a), 12); if (d > best) { best = d; this.face = this.legs = a; } } }       // nobody stares at a wall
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
    let speed = 0, wantUp = 0, crouch = false; const hurt = this.hp < 60;
    if (this.mode === 'calm') { crouch = this.clip === 'crouch'; if (this.wait < 0) { this.wait = rnd(5, 13); if (this.nerve > .45 && !crouch) { const a = rnd(0, 6.28), x = p.x + Math.cos(a) * 3, z = p.z + Math.sin(a) * 3; if (space.free[space.cell(x, z)] && space.walkable(p, { x, z })) this.path = [{ x, z }]; else this.wallFace(); } } speed = 1.0; }
    else if (this.mode === 'alert') { wantUp = .75; this.think -= dt; if (this.think < 0) { this.think = rnd(3, 7); this.hunts = this.may; if (this.hunts && this.mem) this.goto(this.mem.x, this.mem.z); else this.path = []; } speed = 1.35; crouch = this.nerve < .25 && !this.path.length; }
    else { wantUp = 1;
      if (this.lost > 1.1 && (this.plan === null || this.wait < 0)) { this.wait = rnd(2, 4.5); this.hunts = this.may; this.plan = this.hunts ? 'push' : 'hold'; if (this.plan === 'push' && this.mem) this.goto(this.mem.x, this.mem.z); }
      if (this.lost < .3 && this.wait < 0) { this.wait = rnd(1.2, 3.2); const r = Math.random(); if (r < (hurt ? .75 : .42)) { const h = this.hideout(); if (h) { this.goto(h.x, h.z); this.plan = 'cover'; } } else if (r < .7) { const s = Math.random() < .5 ? 1 : -1, x = p.x + Math.cos(to) * 1.1 * s, z = p.z - Math.sin(to) * 1.1 * s; if (space.walkable(p, { x, z })) this.path = [{ x, z }]; } else this.path = []; }
      speed = this.plan === 'cover' ? 2.9 : this.plan === 'push' ? (this.lost > 3 ? 1.5 : 2.2) : 1.4; crouch = this.nerve < .2 && !this.path.length && dist > 4;
      if (this.lost > 14) { this.mode = 'alert'; this.think = 0; this.hunts = false; } }
    if (this.lame) speed = Math.min(speed, .75); if (this.stun > .1) speed = 0; if (this.path.length && dist < 2.2 && vis) this.path = [];
    // --- walking along the path, around the others
    const v = new V(); if (this.path.length && speed) { const t = this.path[0], ex = t.x - p.x, ez = t.z - p.z, l = Math.hypot(ex, ez); if (l < .18) this.path.shift(); else v.set(ex / l * speed, 0, ez / l * speed); }
    this.vel.lerp(v, 1 - Math.exp(-dt * 6)); for (const o of game.suspects) if (o !== this && !o.dead) { const ax = p.x - o.p.x, az = p.z - o.p.z, l = Math.hypot(ax, az); if (l < .6 && l > .01) { p.x += ax / l * (.6 - l) * .3; p.z += az / l * (.6 - l) * .3; } }
    const ox = p.x, oz = p.z; p.addScaledVector(this.vel, dt); space.push(p, .24, .3, 1.6); const sp = Math.hypot(p.x - ox, p.z - oz) / dt; this.walked = (this.walked ?? 0) + sp * dt; if (this.walked > .45 + sp * .22) { this.walked = 0; game.step(this, sp); }
    // --- where the eyes and the gun point
    const m = this.mem, aimAt = vis && this.see > .5 || !m || this.mode === 'calm' ? null : Math.atan2(m.x - p.x, m.z - p.z); let want = vis && this.see > .35 ? to : aimAt ?? (sp > .3 ? Math.atan2(this.vel.x, this.vel.z) : this.face); if (!vis && this.path.length && sp > .4 && this.lost > .8) { const t = this.path[0]; want = Math.atan2(t.x - p.x, t.z - p.z); }
    this.face += clamp(wrap(want - this.face), -1, 1) * Math.min(1, dt * (this.mode === 'fight' ? 9 : 4.5)); const go = sp > .25 ? Math.atan2(this.vel.x, this.vel.z) : this.face, back = Math.abs(wrap(go - this.face)) > 1.9; let lt = back ? go + Math.PI : go; const twist = clamp(wrap(lt - this.face), -1.05, 1.05); lt = this.face + twist; this.legs += wrap(lt - this.legs) * Math.min(1, dt * (sp > .25 ? 9 : 4));
    const ph = Math.atan2(e.y - .16 - 1.4, Math.max(.6, dist)); this.pitch += ((vis ? ph : 0) - this.pitch) * Math.min(1, dt * 8); this.up += clamp((this.stun > .15 ? .2 : wantUp) - this.up, -dt * 3.2, dt * 4.2);
    this.animate(dt, sp, back, crouch);
    // --- trigger discipline is poor
    if (this.mode === 'fight' && vis && this.see >= 1 && this.up > .9 && this.stun < .05 && this.cool <= 0 && Math.abs(wrap(to - this.face)) < .16 && game.suspects.filter(s => s !== this && !s.dead && s.since < .8).length < 2) { if (this.burst <= 0) this.burst = 1 + (Math.random() * (dist < 6 ? 3.4 : 2.2) | 0); this.fire(dist); this.burst--; this.cool = this.burst > 0 ? rnd(.19, .4) : rnd(.8, 1.9); }
  }
  fire(dist) {
    const { game } = this, pl = game.player, e = pl.eye, mz = this.muzzle, aim = new V(e.x, e.y - .15, e.z).sub(mz).normalize(), err = .056 + .115 * Math.exp(-this.seenFor / 1.5) + .012 * Math.min(3, pl.speed) / 2 + (this.vel.length() > .5 ? .022 : 0) + (this.hp < 60 ? .014 : 0) + (pl.h > .3 ? .008 : 0);
    const a = rnd(0, 6.28), r = err * Math.sqrt(-2 * Math.log(Math.max(1e-4, Math.random()))) * .62; aim.applyAxisAngle(Y, Math.cos(a) * r); aim.y += Math.sin(a) * r; aim.normalize(); this.kick.v += 7.5; this.since = 0; game.enemyShot(this, mz, aim, dist);
  }
  animate(dt, sp, back, crouch) {
    const { rig, root, kick } = this, P = rig.P, at = P.at, a = P.a; root.rotation.y = this.legs; const s = back ? -1 : 1;
    const c = this.lame && sp > .15 ? ['limp', sp / .7] : sp > 2.1 ? ['run', sp / 2.9] : sp > 1.15 ? ['walk', sp / 1.5] : sp > .2 ? [this.mode === 'calm' ? 'walk' : 'stalk', sp / (this.mode === 'calm' ? 1.5 : .8)] : [crouch ? 'crouch' : this.mode === 'calm' ? this.clip === 'crouch' ? 'idle' : this.clip : 'idle', 1]; rig.play(c[0], dt, c[1] * s);
    root.updateMatrixWorld(true); const w = this.up * this.up * (3 - 2 * this.up); this.since = (this.since ?? 9) + dt;
    kick.v += (-330 * kick.x - 24 * kick.v) * dt; kick.x += kick.v * dt; this.jerkV.addScaledVector(this.jerk, -150 * dt).multiplyScalar(Math.exp(-dt * 13)); this.jerk.addScaledVector(this.jerkV, dt);
    // chest faces along the barrel, the lumbar spine shares the twist; hits throw the torso about
    const R = new Q().setFromAxisAngle(Y, this.face + this.jerk.y).multiply(new Q().setFromAxisAngle(X, -(this.pitch + kick.x * .10) * w + this.jerk.x - (1 - w) * .02)), S1 = rig.bone('Spine1'), S2 = rig.bone('Spine2'), full = R.clone().multiply(P.chest.Spine2), half = S1.getWorldQuaternion(new Q()), k = .35 + .65 * w; if (rig.clip === 'crouch') full.multiply(new Q());
    rig.world(S1, half.slerp(R.clone().multiply(P.chest.Spine1), k * .5)); const cq = S2.getWorldQuaternion(new Q()); rig.world(S2, cq.slerp(full, k)); const neck = rig.bone('Neck'); neck.updateWorldMatrix(true, false); rig.world(neck, neck.getWorldQuaternion(new Q()).slerp(R.clone().multiply(P.chest.Neck), .7 * k)); const hd = rig.bone('Head'), lookR = new Q().setFromAxisAngle(Y, this.face).multiply(new Q().setFromAxisAngle(X, -this.pitch * .8 * w + .05)); hd.updateWorldMatrix(true, false); rig.world(hd, hd.getWorldQuaternion(new Q()).slerp(lookR.multiply(P.chest.Head), this.mode === 'calm' ? .25 : .85));
    const q = new Q(), r = new Q(); for (const side of 'LR') for (const i of P.arm[side]) rig.bones[i].quaternion.copy(q.fromArray(a['pose.ready'], i * 4).slerp(r.fromArray(a['pose.aim'], i * 4), w)); if (kick.x > .02) rig.bone('R Forearm').rotateZ(-kick.x * .5);
    this.gun.part.slide.position.z = -.044 * Math.max(0, this.since < .025 ? this.since / .025 : 1 - (this.since - .025) / .05); root.updateMatrixWorld(true); this.muzzle.set(...P.gun.muzzle).applyMatrix4(this.gun.g.matrixWorld);
    rig.light(this.game.world, this.p.x, 1.15, this.p.z);
  }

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
    this.hp -= h.dmg * rnd(.85, 1.2); const s = wrap(Math.atan2(d.x, d.z) - this.face); this.jerkV.x += Math.cos(s) * (h.zone < 4 ? -3.2 : -1.4) * rnd(.8, 1.2); this.jerkV.y += Math.sin(s) * 2.6 + rnd(-1.6, 1.6); this.stun = Math.max(this.stun, h.zone < 4 ? rnd(.3, .6) : rnd(.12, .35)); if (h.zone > 7) this.lame = 1; this.mode = 'fight'; this.plan = null; this.lost = Math.min(this.lost, .5); this.mem = { x: this.game.player.eye.x, z: this.game.player.eye.z }; if (this.hp <= 0) this.die(h, d, point); return this.dead;
  }
  die(h, d, point) {
    this.dead = true; const { game, gun, rig } = this, g = gun.g; g.updateWorldMatrix(true, false); const p = new V(), q = new Q(); g.matrixWorld.decompose(p, q, new V()); game.scene.add(g); g.matrixAutoUpdate = true; g.position.copy(p); g.quaternion.copy(q); this.weapon = game.physics.drop(g, [.014, .058, .092], .85, p, q, this.vel.clone().add(new V(rnd(-.7, .7), .5, rnd(-.7, .7))), new V(rnd(-5, 5), rnd(-4, 4), rnd(-5, 5)), new V(0, -.03, .075));
    this.doll = new game.physics.Doll(rig, this.vel); this.doll.push(h.part, d.clone().multiplyScalar(h.zone === 0 ? 7 : 11), point);
  }
  /** After death only the light on the body has to follow it. */
  settle() { const p = this.doll.parts[0].p; this.rig.light(this.game.world, p.x, Math.max(.3, p.y), p.z); }
  remove() { this.root.removeFromParent(); this.gun.g.removeFromParent(); for (const m of this.rig.mats) m.dispose(); this.rig.skeleton.dispose(); }
}
