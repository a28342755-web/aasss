// Bodies: one shared skeleton, motion-captured clips, two-handed grip by inverse kinematics, and the pistol that goes in it.
import * as THREE from '../vendor/three.min.js';
import { loadPack } from './pack.js';
import { lit, setProbe } from './shade.js';

const V = THREE.Vector3, Q = THREE.Quaternion, M4 = THREE.Matrix4, Z_UP = new Q(-Math.SQRT1_2, 0, 0, Math.SQRT1_2), RAD = Math.PI / 180;
const ARM = ['Clavicle', 'UpperArm', 'Forearm', 'Hand', ...[0, 1, 2, 3, 4].flatMap(f => [`Finger${f}`, `Finger${f}1`, `Finger${f}2`])];
const POLE = { R: new V(-.6, -1, -.1), L: new V(.65, -1, -.1) }, v0 = new V(), v1 = new V(), v2 = new V(), q0 = new Q(), q1 = new Q(), m0 = new M4();

const DYE = 'alb=mix(alb*2.3,alb,smoothstep(.012,.085,lum(alb))); alb=mix(alb,mix(vec3(lum(alb)),alb,.58)*.8,smoothstep(.06,.2,alb.r-alb.b));';          // black cloth in the scans is darker than any real cloth, skin is redder

export async function loadPeople(tick) {
  const [body, gun] = await Promise.all([loadPack('assets/people.json'), loadPack('assets/gun.json')]), { meta, a } = body, tl = new THREE.TextureLoader(), T = {};
  const pair = async n => { const [c, d] = await Promise.all(['c', 'n'].map(s => tl.loadAsync(`assets/p_${n}_${s}.jpg`))); c.colorSpace = THREE.SRGBColorSpace; c.anisotropy = d.anisotropy = 8; T[n] = { a: c, b: d }; tick(); };
  await Promise.all(['arms', 'gun', 'mask', 'body0', 'body1', 'body2', 'body3', 'neck0', 'neck1', 'neck2'].map(pair));
  const geo = {}, build = (src, n, skin) => { const g = new THREE.BufferGeometry(), A = (k, s, f, norm) => g.setAttribute(k, new THREE.BufferAttribute(src[`${n}.${f}`], s, norm)); A('position', 3, 'p'); A('normal', 3, 'n', true); A('uv', 2, 'uv'); if (skin) { A('skinIndex', 4, 'j'); A('skinWeight', 4, 'w', true); } g.setIndex(new THREE.BufferAttribute(src[`${n}.i`], 1)); return geo[n] = g; };
  for (const n in meta.mesh) build(a, n, true); for (const n of gun.meta.parts) build(gun.a, n);
  const P = { meta, a, T, geo, gun: gun.meta, clips: {} }; P.at = Object.fromEntries(meta.bones.map((n, i) => [n, i])); P.arm = { R: ARM.map(n => P.at['R ' + n]), L: ARM.map(n => P.at['L ' + n]) };
  for (const [n, count] of Object.entries(meta.clips)) { const t = a[`clip.${n}.t`], e = (count - 1) * 3, k = 1 / (count - 1); P.clips[n] = { n: count, q: a[`clip.${n}.q`], t, dx: (t[e] - t[0]) * k, dy: (t[e + 1] - t[1]) * k }; }
  const rig = new Rig(P); rig.root.updateMatrixWorld(true); P.inverse = rig.bones.map(b => b.matrixWorld.clone().invert());
  // where both hands and the chest sit relative to the gun when it is aimed level
  rig.pose(a['pose.aim']); rig.root.updateMatrixWorld(true); const G = new M4().makeTranslation(meta.poses.aim[0], meta.poses.aim[2], -meta.poses.aim[1]), Gi = G.clone().invert(); P.hand = {}; P.chest = {};
  for (const s of 'RL') { const m = new M4().multiplyMatrices(Gi, rig.bone(s + ' Hand').matrixWorld), p = new V(), q = new Q(); m.decompose(p, q, v0); P.hand[s] = { p, q }; }
  for (const n of ['Spine', 'Spine1', 'Spine2', 'Neck', 'Head']) P.chest[n] = rig.bone(n).getWorldQuaternion(new Q());
  P.gunInHand = new M4().multiplyMatrices(rig.bone('R Hand').matrixWorld.clone().invert(), G); return P;
}

export class Rig {
  constructor(P) {
    this.P = P; this.root = new THREE.Group(); const up = new THREE.Group(); up.quaternion.copy(Z_UP); this.root.add(up); const { a, meta } = P;
    this.bones = meta.bones.map((n, i) => { const b = new THREE.Bone(); b.name = n; b.position.fromArray(a['rest.t'], i * 3); b.quaternion.fromArray(a['rest.q'], i * 4); return b; });
    meta.parents.forEach((p, i) => (p < 0 ? up : this.bones[p]).add(this.bones[i])); this.meshes = []; this.mats = [];
    if (P.inverse) this.skeleton = new THREE.Skeleton(this.bones, P.inverse);
    this.q = new Float32Array(meta.bones.length * 4); this.from = new Float32Array(this.q.length); this.hip = new V(); this.hipFrom = new V(); this.mix = 1; this.t = 0; this.clip = null;
  }
  bone(n) { return this.bones[this.P.at[n]]; }
  wear(names, opt = {}) {                               // [mesh, texture] pairs that share one set of light probes
    const sh = { value: Array.from({ length: 9 }, () => new V()) }; this.sh = sh.value;
    for (const [mesh, t, o] of names) { const m = lit('SH', { ...this.P.T[t], code: DYE, ...opt, ...o, extra: { uSH: sh } }), k = new THREE.SkinnedMesh(this.P.geo[mesh], m); k.frustumCulled = false; this.root.add(k); k.bind(this.skeleton, new M4()); this.meshes.push(k); this.mats.push(m); }
    return this;
  }
  pose(src, from = 0, to = this.bones.length) { for (let i = from; i < to; i++) this.bones[i].quaternion.fromArray(src, i * 4); }

  /** Advance a clip; a change of clip cross-fades from whatever pose is showing. */
  play(name, dt, rate = 1, fade = .22) {
    const c = this.P.clips[name]; if (name !== this.clip) { if (this.clip) { this.from.set(this.q); this.hipFrom.copy(this.hip); this.mix = 0; } this.clip = name; this.t = this.t % c.n; this.fade = fade; }
    this.t = (this.t + dt * 30 * rate) % c.n; if (this.t < 0) this.t += c.n; const i = Math.floor(this.t), j = (i + 1) % c.n, f = this.t - i, q = this.q, N = q.length, A = i * N, B = j * N;
    for (let k = 0; k < N; k += 4) { let d = 0, l = 0; for (let e = 0; e < 4; e++) d += c.q[A + k + e] * c.q[B + k + e]; const s = d < 0 ? -f : f; for (let e = 0; e < 4; e++) { const v = c.q[A + k + e] * (1 - f) + c.q[B + k + e] * s; q[k + e] = v; l += v * v; } l = 1 / Math.sqrt(l); for (let e = 0; e < 4; e++) q[k + e] *= l; }
    const T = c.t, a = i * 3, b = j * 3, g = (o, slope) => T[a + o] * (1 - f) + (T[b + o] + (j ? 0 : slope * c.n)) * f - slope * this.t; this.hip.set(g(0, c.dx) - T[0], g(1, c.dy) - T[1], T[a + 2] * (1 - f) + T[b + 2] * f);
    if (this.mix < 1) { this.mix = Math.min(1, this.mix + dt / this.fade); const w = this.mix * this.mix * (3 - 2 * this.mix); for (let k = 0; k < N; k += 4) { q0.fromArray(this.from, k).slerp(q1.fromArray(q, k), w).toArray(q, k); } this.hip.lerpVectors(this.hipFrom, this.hip, w); }
    this.pose(q); this.bones[0].position.copy(this.hip);
  }
  world(b, q) { b.parent.getWorldQuaternion(q0); b.quaternion.copy(q0.invert()).multiply(q); b.updateWorldMatrix(false, false); }    // give a bone a world orientation

  /** Hand of side `s` to world position T and orientation R, elbow towards the pole; same construction as tools/rig.py. */
  reach(s, T, R, yaw, share = .55) {
    const U = this.bone(s + ' UpperArm'), F = this.bone(s + ' Forearm'), H = this.bone(s + ' Hand'), L1 = F.position.length(), L2 = H.position.length(), a = U.getWorldPosition(new V()), u = new V().subVectors(T, a), D = Math.min(u.length(), (L1 + L2) * .998); u.normalize();
    const c = Math.max(-1, Math.min(1, (L1 * L1 + D * D - L2 * L2) / (2 * L1 * D))), p = POLE[s].clone().applyAxisAngle(v0.set(0, 1, 0), yaw); p.addScaledVector(u, -p.dot(u)).normalize();
    const x1 = u.clone().multiplyScalar(c).addScaledVector(p, Math.sqrt(1 - c * c)), x2 = u.clone().multiplyScalar(D).addScaledVector(x1, -L1).normalize(), z = v1.crossVectors(x2, x1).normalize(), frame = (x, z) => { const y = v2.crossVectors(z, x).normalize(); return new Q().setFromRotationMatrix(m0.makeBasis(x, y, v0.crossVectors(x, y))); };
    const Qu = frame(x1, z), Qf = frame(x2, z), hz = new V(0, 0, 1).applyQuaternion(R), fz = new V(0, 0, 1).applyQuaternion(Qf); hz.addScaledVector(x2, -hz.dot(x2)).normalize();
    let tw = Math.atan2(v0.crossVectors(fz, hz).dot(x2), fz.dot(hz)) - (s === 'R' ? 91 : -91) * RAD; tw = ((tw + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
    this.world(U, Qu); this.world(F, new Q().setFromAxisAngle(x2, tw * share).multiply(Qf)); this.world(H, R);
  }
  /** Both hands on a gun given by position and orientation; `left` overrides the support hand while it is busy. */
  hold(gp, gq, yaw, left) { const h = this.P.hand; this.reach('R', h.R.p.clone().applyQuaternion(gq).add(gp), gq.clone().multiply(h.R.q), yaw); if (left) this.reach('L', left.p, left.q, yaw); else this.reach('L', h.L.p.clone().applyQuaternion(gq).add(gp), gq.clone().multiply(h.L.q), yaw); }

  light(world, x, y, z) { world.sampleSH(x, y, z, this.sh); const p = world.probes[world.zoneAt(x, z)]; if (p !== this.probe) { this.probe = p; for (const m of this.mats) setProbe(m, p); } }
}

export function makeGun(P, sh, fade = 1) {
  const g = new THREE.Group(), m = lit('SH', { ...P.T.gun, metal: 0, spec: 1.3, rough: .78, code: 'alb*=mix(.35,1.,smoothstep(.12,.35,lum(alb)));', fade, extra: { uSH: { value: sh } } }), part = {};
  for (const n of P.gun.parts) { part[n] = new THREE.Mesh(P.geo[n], m); part[n].frustumCulled = false; g.add(part[n]); }
  return { g, m, part };
}
