// The officer: feet, a camera clipped to the collar, and both arms on a pistol that is pointed independently of the camera.
import * as THREE from '../vendor/three.min.js';
import { U, lit } from './shade.js';
import { Rig, makeGun } from './people.js';
import { Mover } from './motion.js';

const V = THREE.Vector3, Q = THREE.Quaternion, D = Math.PI / 180, X = new V(1, 0, 0), Y = new V(0, 1, 0), Z = new V(0, 0, 1), clamp = THREE.MathUtils.clamp, ease = t => t * t * (3 - 2 * t), ramp = (t, a, b) => ease(clamp((t - a) / (b - a), 0, 1));
const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches ? .25 : 1, ROUNDS = 15, OUT = .3, HOME = 1.24, CAM = 1.47, NECK = new V(-.03, -.13, -.13), FRONT = { stand: ['aim'], run: ['run'], low: ['crouch'] };          // the camera's height; the middle of the shoulders seen from it
const spring = (s, k, c, dt) => { for (let n = Math.ceil(dt / .008), h = dt / n; n--;) { s.v += (-k * s.x - c * s.v) * h; s.x += s.v * h; } return s.x; };
const wave = (t, a) => Math.sin(t * 1.13 + a) * .5 + Math.sin(t * 2.31 + a * 2.7) * .3 + Math.sin(t * 4.07 + a * 5.1) * .2;

export class Player {
  constructor(P, world, space, scene, cam) {
    Object.assign(this, { P, world, space, cam }); this.arms = new Rig(P).wear([['arms']], { fade: 0, norm: 1.7 }); const gun = makeGun(P, this.arms.sh, 0); this.gun = gun; this.arms.mats.push(gun.m);
    this.lamp = new THREE.MeshBasicMaterial({ color: 0x10100f }); gun.part.lens.material = this.lamp; this.spare = new THREE.Mesh(P.geo.mag, gun.m); this.spare.frustumCulled = this.spare.matrixAutoUpdate = false;
    this.body = new Rig(P).wear([['vest'], ['camo'], ['camopants'], ['boots'], ['hands'], ['knit']]); this.body.root.visible = false; this.walk = new Mover(P.M, this.body); this.scene = scene; scene.add(this.arms.root, this.spare, this.body.root);
    const m = new Mover(P.M, this.arms); m.place(0, FRONT.stand); m.show(.02, false); const [l, r] = ['L', 'R'].map(k => this.arms.bone(k + ' UpperArm').getWorldPosition(new V())); this.neck = l.add(r).multiplyScalar(.5).sub(NECK); this.still = this.arms.bones.map(b => b.quaternion.clone());          // shoulders of somebody who aims
    this.s = Object.fromEntries(['kick', 'side', 'back', 'roll', 'cp', 'cr', 'cy', 'dy'].map(n => [n, { x: 0, v: 0 }])); this.gp = new V(); this.gq = new Q(); this.muzzle = new V(); this.dir = new V(); this.feet = new V(); this.on = {}; this.left = { p: new V(), q: new Q() }; this.trig = 0;
  }
  spawn([x, y, yaw]) {
    Object.assign(this, { ay: yaw, ap: -.05, cy: yaw, cp: -.05, by: yaw, vel: new V(), h: 0, lean: 0, leanTo: 0, phase: 0, ads: 0, low: 1, run: 0, hp: 100, blood: 0, rounds: ROUNDS, reload: -1, cool: 0, slide: 0, flash: 0, light: false, dead: false, since: 9, near: 9, wx: 0, wy: 0, t: 0, breath: 0, shots: 0, spin: { x: 0, y: 0 }, seat: true, jolt: 0 });
    this.feet.set(x, 0, -y); for (const k in this.s) this.s[k].x = this.s[k].v = 0; this.scene.add(this.gun.g); this.arms.root.visible = true; this.locked = false; this.spare.visible = false; this.gun.part.mag.visible = true; this.gun.part.mag.position.set(0, 0, 0); this.body.root.visible = false; this.cam.quaternion.identity(); this.walk.place(yaw + Math.PI, FRONT.stand);
  }
  get eye() { return this.cam.position; }
  /** The magazine change is a set of tables with 30 rows a second: the row of table `k`, `w` numbers wide, for this moment, on a smooth curve through its neighbours; zeros while nothing is changed. */
  row(k, w) {
    const F = this.P.a[k], e = F.length / w - 1, f = Math.min(this.reload * 30, e - .001), i = f | 0, t = f - i; if (f < 0) return new Array(w).fill(0);
    return Array.from({ length: w }, (_, c) => { const [a, b, d, g] = [Math.max(0, i - 1), i, i + 1, Math.min(e, i + 2)].map(r => F[r * w + c]); return b + .5 * t * (d - a + t * (2 * a - 5 * b + 4 * d - g + t * (3 * (b - d) + g - a))); });
  }

  /** in: {x, z, yaw, pitch, fire, aim, sprint, crouch, lean} */
  update(dt, inp) {
    this.t += dt; const { s, feet, vel, P } = this, on = this.on; this.since += dt; this.cool -= dt;
    // --- pointing: the pistol leads, the chest follows
    const zoom = 1 - .42 * this.ads; this.ay -= inp.yaw * zoom; this.ap = clamp(this.ap - inp.pitch * zoom, -58 * D, 62 * D); this.wx += (inp.yaw / Math.max(dt, .004) - this.wx) * Math.min(1, dt * 12); this.wy += (inp.pitch / Math.max(dt, .004) - this.wy) * Math.min(1, dt * 12);
    const c0 = this.cy, p0 = this.cp, f = 1 - Math.exp(-dt * (3.4 + 13 * this.ads)), lx = (13 - 11.5 * this.ads) * D, ly = (8 - 7 * this.ads) * D; this.cy += (this.ay - this.cy) * f; this.cp += (this.ap - this.cp) * f; this.cy = clamp(this.cy, this.ay - lx, this.ay + lx); this.cp = clamp(this.cp, this.ap - ly, this.ap + ly);
    // --- walking; to change a magazine he steps back from whatever is right in front of him
    const busy = this.reload >= 0, fz = busy ? Math.min(inp.z, (this.near - .52) * 4) : inp.z, mv = Math.hypot(inp.x, fz), run = inp.sprint && inp.z > .4 && !inp.crouch && !inp.aim && !busy, top = inp.crouch ? 1.1 : inp.aim ? 1.35 : run ? 4.5 : 2.25, k = mv > 1 ? 1 / mv : 1, sx = inp.x * k * top, sz = fz * k * top, S = Math.sin(this.cy), C = Math.cos(this.cy), a = 1 - Math.exp(-dt * (mv ? 7 : 10));
    vel.x += (sx * C - sz * S - vel.x) * a; vel.z += (-sx * S - sz * C - vel.z) * a; const ox = feet.x, oz = feet.z; feet.x += vel.x * dt; feet.z += vel.z * dt; this.space.push(feet, .25, .28, inp.crouch ? 1.15 : 1.65); vel.x = (feet.x - ox) / dt; vel.z = (feet.z - oz) / dt; const sp = this.speed = Math.hypot(vel.x, vel.z);
    this.h += ((inp.crouch ? .56 : 0) - this.h) * (1 - Math.exp(-dt * 7)); this.run += ((run && sp > 2.4 ? 1 : 0) - this.run) * (1 - Math.exp(-dt * 7)); this.breath += ((this.run > .5 ? 1 : 0) - this.breath) * dt * (this.run > .5 ? .22 : .09);
    const stride = .74 + .5 * this.run - .16 * (inp.crouch ? 1 : 0), old = Math.floor(this.phase); this.phase += sp * dt / stride;
    if (Math.floor(this.phase) !== old && sp > .4) { const w = CALM * Math.min(1, .28 + sp * .17), side = Math.floor(this.phase) & 1 ? 1 : -1; s.cp.v -= 46 * w * D; s.cr.v += side * 26 * w * D; s.dy.v -= .34 * w; s.kick.v -= 40 * w * D; this.jolt = w; on.step?.(sp, inp.crouch); }
    // --- leaning, limited by whatever is beside the head
    const lean = inp.lean * 15 * D; this.lean += (lean - this.lean) * (1 - Math.exp(-dt * 8)); const side = Math.sin(this.lean) * 1.25, room = this.space.ray(feet.x, 1.4 - this.h, feet.z, C * Math.sign(side), 0, -S * Math.sign(side), 1) - .2, shift = Math.sign(side) * Math.min(Math.abs(side), Math.max(0, room));
    // --- the camera and its loose clip
    const b = this.t, w = CALM * Math.min(1, sp / 2), ph = this.phase * Math.PI; this.jolt *= Math.exp(-dt * 9); const rattle = this.jolt * Math.sin(b * 88) * .32 * D, br = Math.sin(b * (1.7 + 2.2 * this.breath)) * (.22 + .5 * this.breath) * D;
    const T = this.row('swap.body', 4), pitch = this.cp + T[0] * D + spring(s.cp, 260, 17, dt) + br + rattle + wave(b, 1) * .22 * D, yaw = this.cy + T[1] * D + spring(s.cy, 300, 20, dt) + Math.sin(ph) * .75 * w * D + wave(b, 4) * .2 * D, roll = T[2] * D + spring(s.cr, 210, 13, dt) + Math.sin(ph) * .7 * w * D - this.lean * .55 - sx * .35 * D + rattle * .7;
    this.cam.position.set(feet.x + C * shift + C * Math.sin(ph) * .016 * w, CAM - this.h - .03 * this.run + T[3] + spring(s.dy, 320, 24, dt) + Math.cos(ph * 2) * .012 * w - Math.abs(this.lean) * .12 + br * .12, feet.z - S * shift - S * Math.sin(ph) * .016 * w); this.cam.rotation.set(pitch, yaw, roll, 'YXZ');
    this.spin.x += ((this.cp - p0) / dt + s.cp.v * .8 - this.spin.x) * Math.min(1, dt * 30); this.spin.y += ((this.cy - c0) / dt + s.cy.v * .8 - this.spin.y) * Math.min(1, dt * 30);
    // --- weapon handling
    if (busy) {
      const r = this.reload, n = this.reload += dt, mag = this.gun.part.mag, cue = t => r < t && n >= t, fall = Math.max(0, n - OUT);
      if (cue(OUT - .02)) on.magOut?.();
      if (mag.visible && n < HOME) { mag.position.fromArray(P.gun.magAxis).multiplyScalar(.8 * fall + 4 * fall * fall); if (fall > .1) { this.gun.g.updateMatrixWorld(true); on.letGo?.(mag, vel); mag.visible = false; } }          // it slides down the well and is gone
      if (cue(.46)) on.cloth?.(); if (cue(.55)) this.spare.visible = true;
      if (cue(HOME - .27)) on.magIn?.();          // so that the recording clicks when the magazine does
      if (cue(HOME)) { this.spare.visible = false; mag.visible = true; mag.position.set(0, 0, 0); s.kick.v += 60 * D; s.back.v -= .4; s.cp.v += 14 * D; this.jolt = Math.max(this.jolt, .5); }
      if (cue(1.66) && this.locked) { this.locked = false; on.slide?.(); s.kick.v -= 60 * D; s.back.v -= .3; }
      if (n * 30 >= P.a['swap.body'].length / 4 - 1) { this.reload = -1; this.rounds = ROUNDS; }
    }
    this.ads += ((inp.aim && !busy && this.run < .4 ? 1 : 0) - this.ads) * (1 - Math.exp(-dt * 11)); const near = this.near = this.space.ray(feet.x, 1.4 - this.h, feet.z, -Math.sin(this.ay), 0, -Math.cos(this.ay), 1.2, this.space.boxes), low = busy ? 0 : Math.max(this.run, clamp((.86 - near) / .34, 0, 1)); this.low += (low - this.low) * (1 - Math.exp(-dt * 9));
    if (inp.fire && !busy && this.cool <= 0 && this.low < .45) this.rounds > 0 ? this.shoot() : this.dry(); if (inp.reload && !busy && this.rounds < ROUNDS) this.startReload();
    this.pose(dt, sp, ph, w);
  }
  dry() { this.cool = .3; this.on.dry?.(); this.startReload(); }
  startReload() { this.reload = 0; this.on.cloth?.(); }
  shoot() {
    this.rounds--; this.shots++; this.cool = .13; this.since = 0; this.flash = 1; const { s } = this, a = 1 - .35 * this.ads, r = () => Math.random() - .5; s.kick.v += (235 + 50 * r()) * D * a; s.side.v += 90 * r() * D; s.back.v += 1.55; s.roll.v += 130 * r() * D; s.cp.v += (30 + 16 * r()) * D; s.cy.v += 38 * r() * D; s.cr.v += 44 * r() * D; this.jolt = 1.5; this.ap += .35 * D; this.ay += .25 * r() * D;
    this.locked = this.rounds === 0; this.on.shot?.(this.muzzle, this.dir);
  }
  pose(dt, sp, ph, w) {
    const { s, gp, gq, P, cam } = this, n = this.reload, T = this.row('swap.gun', 6), b = this.t, ads = ease(this.ads), low = ease(clamp(this.low, 0, 1)), calm = 1 - .62 * ads;
    const kick = spring(s.kick, 420, 23, dt), side = spring(s.side, 380, 24, dt), back = clamp(spring(s.back, 620, 38, dt), -.02, .07), roll = spring(s.roll, 380, 20, dt);
    const by = this.by = this.cy + (this.ay - this.cy) * .45, pitch = this.ap + kick + (wave(b * .8, 7) * .55 + Math.sin(ph * 2) * .5 * w) * calm * D - clamp(this.wy * .012, -.05, .05) * calm - low * 50 * D + T[3] * D, yaw = this.ay + side + (wave(b * .7, 11) * .6 + Math.sin(ph) * .8 * w) * calm * D + clamp(this.wx * .014, -.07, .07) * calm + T[4] * D;
    gq.setFromAxisAngle(Y, yaw + Math.PI).multiply(new Q().setFromAxisAngle(X, -pitch)).multiply(new Q().setFromAxisAngle(Z, roll + this.lean * .5 + T[5] * D + clamp(this.wx * .02, -.09, .09) + (1 - ads) * 7 * D));
    const off = new V(THREE.MathUtils.lerp(-.052, 0, ads), THREE.MathUtils.lerp(-.012, .0520, ads), THREE.MathUtils.lerp(.485, .468, ads)); off.lerp(new V(-.015, -.13, .335), low); off.x += T[0] + Math.sin(ph) * .006 * w * calm; off.y += T[1] + Math.abs(Math.cos(ph)) * .007 * w * calm; off.z += T[2] - back;
    const piv = new V(0, -.10, .12).applyAxisAngle(Y, by).add(cam.position); gp.copy(off).applyQuaternion(new Q().setFromAxisAngle(Y, yaw - T[4] * D + Math.PI).multiply(new Q().setFromAxisAngle(X, -(pitch - kick * .8 - T[3] * D)))).add(piv);
    const { g, part } = this.gun; g.position.copy(gp); g.quaternion.copy(gq); g.updateMatrixWorld(true); this.muzzle.set(...P.gun.muzzle).applyMatrix4(g.matrixWorld); this.dir.set(0, 0, 1).applyQuaternion(gq); part.slide.position.z = this.locked ? -.037 : -.044 * Math.max(0, this.since < .022 ? this.since / .022 : 1 - (this.since - .022) / .045); part.trigger.rotation.x = this.since < .12 ? -.16 : 0;
    const { arms } = this, root = arms.root, bq = new Q().setFromAxisAngle(Y, by + Math.PI).multiply(new Q().setFromAxisAngle(X, -this.cp * .5)); root.quaternion.copy(bq); root.position.copy(cam.position).sub(this.neck.clone().applyQuaternion(bq)); arms.bones.forEach((b, i) => b.quaternion.copy(this.still[i])); root.updateMatrixWorld(true);
    // --- changing the magazine: a path worked out beforehand around the pistol, by way of the belt (tools/grips.py)
    const F = P.a; let left = null; this.trig += ((this.ads > .4 || this.since < .9 && n < 0 ? 1 : 0) - this.trig) * Math.min(1, dt * 22); const drop = n < 0 ? 0 : ramp(n, .1, OUT) * (1 - ramp(n, OUT + .06, .55));
    if (drop) arms.fingers('R', F['hand.beside'], F['hand.catch'], drop); else arms.fingers('R', F['hand.beside'], F['hand.trigger'], this.trig);
    if (n >= 0) {
      const at = (k, p, q) => { const r = this.row(k, 7); p.fromArray(r); q.fromArray(r, 3).normalize(); }, f = this.row('swap.fingers', 60); left = this.left; at('swap.at', left.p, left.q); left.p.applyQuaternion(gq).add(gp); left.q.premultiply(gq);
      arms.grip.y = this.row('swap.shut', 1)[0]; arms.fingers('L', f); arms.hold(gp, gq, by + Math.PI, left);
      if (this.spare.visible) { const p = new V(), q = new Q(); at('swap.mag', p, q); this.spare.matrix.compose(p, q, new V(1, 1, 1)).premultiply(arms.bone('L Hand').matrixWorld); this.spare.matrixWorldNeedsUpdate = true; }
    } else { arms.grip.y = 1; arms.fingers('L', F['hand.support']); arms.hold(gp, gq, by + Math.PI); }
    arms.light(this.world, cam.position.x - Math.sin(this.cy) * .3, cam.position.y - .1, cam.position.z - Math.cos(this.cy) * .3);
    // --- the shadow on the floor belongs to a whole person
    const B = this.walk; B.step(dt, { x: this.vel.x, z: this.vel.z, yaw: by + Math.PI, kinds: this.h > .3 ? FRONT.low : sp > 2.6 ? FRONT.run : FRONT.stand }); B.p.set(this.feet.x + Math.sin(by) * .12, 0, this.feet.z + Math.cos(by) * .12); B.yaw = by + Math.PI; B.show(dt, false);
  }
  /** Lights that hang on the weapon. */
  glow(dt) {
    if (this.light) { const p = U.uSpotPos.value.set(...this.P.gun.light).applyMatrix4(this.gun.g.matrixWorld), d = U.uSpotDir.value.copy(this.dir), r = this.space.ray(p.x, p.y, p.z, d.x, d.y, d.z, 24, this.space.boxes); U.uSpotCol.value.set(3.5, 3.4, 3.15); U.uBouncePos.value.copy(p).addScaledVector(d, Math.max(.05, r - .25)); U.uBounceCol.value.set(3.5, 3.35, 3).multiplyScalar(.016); this.lamp.color.setRGB(.98, .955, .88); } else { U.uSpotCol.value.set(0, 0, 0); U.uBounceCol.value.set(0, 0, 0); this.lamp.color.setRGB(.06, .06, .06); }
    U.uFlash.value[0].set(this.muzzle.x + this.dir.x * .08, this.muzzle.y + this.dir.y * .08, this.muzzle.z + this.dir.z * .08, this.flash); this.flash = this.flash > .5 ? this.flash * .32 : 0;
  }
  /** Dying: the legs go, the camera hits the floor with the chest it is clipped to. */
  collapse() { const r = this.cam.rotation; this.dead = true; this.arms.root.visible = this.spare.visible = false; this.fly = { t: 0, v: new V(this.vel.x * .5, -.2, this.vel.z * .5), w: Math.random() < .5 ? -1.9 : 1.9, x: r.x, y: r.y, z: r.z }; }
  fall(dt) {
    const f = this.fly, c = this.cam.position; f.t += dt; f.v.y -= 7.6 * dt; c.addScaledVector(f.v, dt); this.space.push(c, .16, .05, 1.2); f.z += f.w * dt; if (Math.abs(f.z) > 1.32) { f.z = Math.sign(f.z) * 1.32; f.w *= -.15; } f.x += (.12 - f.x) * dt * 1.6;
    if (c.y < .11) { c.y = .11; if (f.v.y < -1) this.jolt = 2.5; f.v.y *= -.2; f.v.x *= .4; f.v.z *= .4; } this.jolt *= Math.exp(-dt * 7); const k = this.jolt * Math.sin(f.t * 71) * .012; this.cam.rotation.set(f.x + k, f.y + k * .6, f.z + k, 'YXZ'); this.spin.x = this.spin.y = k * 40;
  }
  hurt(dmg, from) { this.hp -= dmg; this.blood = Math.min(1, this.blood + dmg * .011); this.calm = 0; const s = this.s, r = Math.random() - .5; s.cp.v += 110 * D * (.6 + r); s.cr.v += 160 * r * D; s.cy.v += 90 * r * D; s.kick.v -= 130 * D; s.side.v += 160 * r * D; this.jolt = 1.6; this.on.hurt?.(); return this.hp <= 0; }
}
