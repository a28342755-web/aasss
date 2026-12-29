// Bodies: one shared skeleton, clothes skinned to it, hands solved for the pistol, and the pistol that goes in them.
import * as THREE from '../vendor/three.min.js';
import { loadPack } from './pack.js';
import { loadMotion, wrap } from './motion.js';
import { lit, setProbe } from './shade.js';
import { layers } from './world.js';

const V = THREE.Vector3, Q = THREE.Quaternion, M4 = THREE.Matrix4, Z_UP = new Q(-Math.SQRT1_2, 0, 0, Math.SQRT1_2), RAD = Math.PI / 180;
const POLE = { R: new V(-.6, -1, -.1), L: new V(.65, -1, -.1) }, v0 = new V(), v1 = new V(), v2 = new V(), q0 = new Q(), q1 = new Q(), q2 = new Q(), m0 = new M4();
const WEAVE = { hands: [1, 3.1], hoodie: [2, 10.6], worn: [1, 10.2], army: [0, 10.9], camo: [0, 9.2], vest: [0, 8.7], jeans: [3, 11], camopants: [0, 10.1], cargo: [0, 10.4], denim: [3, 10.5], boots: [1, 3.3], slit: [2, 5.3], knit: [2, 4.9], hood: [0, 6.6], face0: [1, 3.6, .15], face1: [1, 4, .15] };          // which cloth, repeats per picture, strength
const CLOTH = ['arms', 'gun', 'hoodie', 'worn', 'army', 'camo', 'vest', 'jeans', 'camopants', 'cargo', 'denim', 'boots', 'slit', 'knit', 'hood', 'face0', 'face1'];

/** Row `f` of a table `w` numbers wide, on a smooth curve through its neighbours. */
export function row(F, w, f) {
  const e = F.length / w - 1, x = Math.max(0, Math.min(f, e - .001)), i = x | 0, t = x - i;
  return Array.from({ length: w }, (_, c) => { const [a, b, d, g] = [Math.max(0, i - 1), i, i + 1, Math.min(e, i + 2)].map(r => F[r * w + c]); return b + .5 * t * (d - a + t * (2 * a - 5 * b + 4 * d - g + t * (3 * (b - d) + g - a))); });
}

export async function loadPeople(tick, lite) {
  const [body, gun, M] = await Promise.all([loadPack('assets/people.json'), loadPack('assets/gun.json'), loadMotion()]), { meta, a } = body, tl = new THREE.TextureLoader(), T = {}; let done = 0;
  await Promise.all(CLOTH.map(async n => { const [c, d] = await Promise.all(['c', 'n'].map(s => tl.loadAsync(`assets/p_${n}_${s}.jpg`)));
    if (lite && n !== 'arms' && n !== 'gun') for (const t of [c, d]) { const k = Object.assign(document.createElement('canvas'), { width: 512, height: 512 }); k.getContext('2d').drawImage(t.image, 0, 0, 512, 512); t.image = k; }          // phones have little memory for pictures
    c.colorSpace = THREE.SRGBColorSpace; c.anisotropy = d.anisotropy = 8; T[n] = { a: c, b: d }; tick(++done / CLOTH.length); })); T.hands = T.arms;
  const geo = {}, build = (src, n, skin) => { const g = new THREE.BufferGeometry(), A = (k, s, f, norm) => g.setAttribute(k, new THREE.BufferAttribute(src[`${n}.${f}`], s, norm)); A('position', 3, 'p'); A('normal', 3, 'n', true); A('uv', 2, 'uv'); if (skin) { A('skinIndex', 4, 'j'); A('skinWeight', 4, 'w', true); A('aCol', src[n + '.o'].length * 3 / src[n + '.p'].length, 'o', true); } g.setIndex(new THREE.BufferAttribute(src[`${n}.i`], 1)); return geo[n] = g; };
  for (const n in meta.mesh) build(a, n, true); for (const n of gun.meta.parts) build(gun.a, n);
  const P = { meta, a, T, geo, gun: gun.meta, M, hand: {}, finger: {}, weave: lite ? null : { value: await layers(['cloth0', 'cloth1', 'cloth2', 'cloth3'], 'w', 512, false, 8, () => {}) } }; P.at = Object.fromEntries(meta.bones.map((n, i) => [n, i]));
  for (const s of 'RL') { P.hand[s] = { p: new V().fromArray(a['grip.' + s]), q: new Q().fromArray(a['grip.' + s], 3) }; P.finger[s] = [0, 1, 2, 3, 4].flatMap(f => ['', 1, 2].map(k => P.at[`${s} Finger${f}${k}`])); }
  P.gunInHand = new M4().compose(P.hand.R.p, P.hand.R.q, new V(1, 1, 1)).invert(); const rig = new Rig(P); rig.root.updateMatrixWorld(true); P.inverse = rig.bones.map(b => b.matrixWorld.clone().invert()); P.rest = Object.fromEntries(meta.bones.map((n, i) => [n, rig.bones[i].getWorldQuaternion(new Q())])); P.ankle = rig.bone('L Foot').matrixWorld.elements[13]; return P;
}

export class Rig {
  constructor(P) {
    this.P = P; this.root = new THREE.Group(); const up = new THREE.Group(); up.quaternion.copy(Z_UP); this.root.add(up); const { a, meta } = P;
    this.bones = meta.bones.map((n, i) => { const b = new THREE.Bone(); b.name = n; b.position.fromArray(a['rest.t'], i * 3); b.quaternion.fromArray(a['rest.q'], i * 4); return b; });
    meta.parents.forEach((p, i) => (p < 0 ? up : this.bones[p]).add(this.bones[i])); this.mats = []; if (P.inverse) this.skeleton = new THREE.Skeleton(this.bones, P.inverse);
  }
  bone(n) { return this.bones[this.P.at[n]]; }
  /** Clothes as [name, tint]; all of them share one set of light probes. */
  wear(clothes, opt = {}) {
    const sh = { value: Array.from({ length: 9 }, () => new V()) }; this.sh = sh.value; this.grip = new THREE.Vector2(1, 1);          // how closed the right and the left hand are
    const near = n => !this.P.weave ? '' : n === 'arms' ? 'if(A.b>A.r) weave(0.,6.4,.4) else weave(1.,3.1,mix(.45,.2,smoothstep(1.3,1.8,A.r/max(A.b,.001))))' : `weave(${WEAVE[n][0].toFixed(1)},${WEAVE[n][1].toFixed(2)},${(WEAVE[n][2] ?? .4).toFixed(2)})`;
    for (const [n, tint] of clothes) { const m = lit('SH', { ...this.P.T[n], tint, side: THREE.DoubleSide, code: near(n), ...opt, extra: { uSH: sh, uGrip: { value: this.grip }, ...this.P.weave && { tWeave: this.P.weave } } }), k = new THREE.SkinnedMesh(this.P.geo[n], m); k.frustumCulled = false; this.root.add(k); k.bind(this.skeleton, new M4()); this.mats.push(m); }
    return this;
  }
  /** Give a bone a world orientation. */
  world(b, q) { b.parent.getWorldQuaternion(q0); b.quaternion.copy(q0.invert()).multiply(q); b.updateWorldMatrix(false, false); }
  /** Turn a bone, and all that hangs on it, by a rotation given in world axes. */
  turn(b, q) { this.world(b, q2.copy(q).multiply(b.getWorldQuaternion(q1))); b.updateWorldMatrix(false, true); }
  swing(b, from, to) { this.turn(b, new Q().setFromUnitVectors(from, to)); }
  /** Fifteen finger bones of one hand: a solved pose, or somewhere on the way to another. */
  fingers(s, a, b, w = 0) { this.P.finger[s].forEach((k, i) => { const q = this.bones[k].quaternion.fromArray(a, i * 4).normalize(); if (w > 0) q.slerp(q0.fromArray(b, i * 4), w); }); }

  /** Hand of side `s` to world position T and orientation R, elbow towards the pole, `out` times as far from the ribs. */
  reach(s, T, R, yaw, out = 1, share = .55) {
    const U = this.bone(s + ' UpperArm'), F = this.bone(s + ' Forearm'), H = this.bone(s + ' Hand'), L1 = F.position.length(), L2 = H.position.length(), a = U.getWorldPosition(new V()), u = new V().subVectors(T, a), D = Math.min(u.length(), (L1 + L2) * .998); u.normalize();
    const c = Math.max(-1, Math.min(1, (L1 * L1 + D * D - L2 * L2) / (2 * L1 * D))), p = POLE[s].clone().setX(POLE[s].x * out).applyAxisAngle(v0.set(0, 1, 0), yaw); p.addScaledVector(u, -p.dot(u)).normalize();
    const x1 = u.clone().multiplyScalar(c).addScaledVector(p, Math.sqrt(1 - c * c)), x2 = u.clone().multiplyScalar(D).addScaledVector(x1, -L1).normalize(), z = v1.crossVectors(x2, x1).normalize(), frame = (x, z) => { const y = v2.crossVectors(z, x).normalize(); return new Q().setFromRotationMatrix(m0.makeBasis(x, y, v0.crossVectors(x, y))); };
    const Qu = frame(x1, z), Qf = frame(x2, z), hz = new V(0, 0, 1).applyQuaternion(R), fz = new V(0, 0, 1).applyQuaternion(Qf); hz.addScaledVector(x2, -hz.dot(x2)).normalize();
    let tw = Math.atan2(v0.crossVectors(fz, hz).dot(x2), fz.dot(hz)) - (s === 'R' ? 91 : -91) * RAD; const usual = (s === 'R' ? 40 : -60) * RAD; tw = usual + wrap(tw - usual);          // counted from how a pistol is held, so that it never goes round the long way
    this.world(U, Qu); this.world(F, new Q().setFromAxisAngle(x2, tw * share).multiply(Qf)); this.world(H, R);
  }
  /** Both hands on a gun given by position and orientation; `left` overrides the support hand while it is busy. */
  hold(gp, gq, yaw, left) { const h = this.P.hand; this.reach('R', h.R.p.clone().applyQuaternion(gq).add(gp), gq.clone().multiply(h.R.q), yaw); if (left) this.reach('L', left.p, left.q, yaw); else this.reach('L', h.L.p.clone().applyQuaternion(gq).add(gp), gq.clone().multiply(h.L.q), yaw); }

  /** The left hand `n` seconds into a magazine change: a path worked out beforehand around the pistol, by way of the belt (tools/grips.py). Returns where it belongs. */
  swap(n, gp, gq, out) { const F = this.P.a, r = row(F['swap.at'], 7, n * 30); out.p.fromArray(r).applyQuaternion(gq).add(gp); out.q.fromArray(r, 3).normalize().premultiply(gq); this.grip.y = row(F['swap.shut'], 1, n * 30)[0]; this.fingers('L', row(F['swap.fingers'], 60, n * 30)); return out; }
  /** The fresh magazine in that hand. */
  carry(spare, n) { const r = row(this.P.a['swap.mag'], 7, n * 30); spare.matrix.compose(v0.fromArray(r), q0.fromArray(r, 3).normalize(), v1.set(1, 1, 1)).premultiply(this.bone('L Hand').matrixWorld); spare.matrixWorldNeedsUpdate = true; }

  light(world, x, y, z) { world.sampleSH(x, y, z, this.sh); const p = world.probes[world.zoneAt(x, z)]; if (p !== this.probe) { this.probe = p; for (const m of this.mats) setProbe(m, p); } }
}

const AROUND = Array.from({ length: 64 }, (_, i) => { const y = 1 - (i + .5) / 32, r = Math.sqrt(1 - y * y), a = i * 2.39996, x = Math.cos(a) * r, z = Math.sin(a) * r; return [x, y, z, [1, y, z, x, x * y, y * z, 3 * z * z - 1, x * z, x * x - y * y]]; }), BAND = [1, 1.5, 1.5, 1.5, 4, 4, 4, 4, 4], NORM = [1, 3, 3, 3, 15, 15, 1.25, 15, 3.75];
/** The wearer's chest and head stand between his arms and whatever shines from behind him: takes that part out of the nine light coefficients. */
export function inFront(sh, yaw) {
  const out = sh.map(() => [0, 0, 0]), bx = Math.sin(yaw) * .98, bz = Math.cos(yaw) * .98;
  for (const [x, y, z, B] of AROUND) { const t = Math.min(1, Math.max(0, (x * bx + z * bz - y * .2 - .3) / .45)), v = (1 - .8 * t * t * (3 - 2 * t)) / 64; for (const c of [0, 1, 2]) { let l = 0; for (let k = 0; k < 9; k++) l += sh[k].getComponent(c) * BAND[k] * B[k]; l = Math.max(0, l) * v; for (let k = 0; k < 9; k++) out[k][c] += l * B[k] * NORM[k] / BAND[k]; } }
  sh.forEach((s, k) => s.fromArray(out[k]));
}

export function makeGun(P, sh, fade = 1) {
  const g = new THREE.Group(), m = lit('SH', { ...P.T.gun, code: 'alb=max(alb,vec3(.028)); sk=mix(2.4,1.1,smoothstep(.44,.50,rough)); metal=smoothstep(.2,.3,alb.r)*step(alb.g,.6);', fade, extra: { uSH: { value: sh } } }), part = {};
  for (const n of P.gun.parts) { part[n] = new THREE.Mesh(P.geo[n], m); part[n].frustumCulled = false; g.add(part[n]); }
  return { g, m, part };
}
