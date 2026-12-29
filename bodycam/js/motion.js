// How people move: a library of clips is searched a few times a second for the moment that best continues the body and leads where it wants to go.
import * as THREE from '../vendor/three.min.js';
import { loadPack } from './pack.js';

const V = THREE.Vector3, Q = THREE.Quaternion, FPS = 30, PATH = 12, clamp = THREE.MathUtils.clamp, E = new Float32Array(3), G = new Float32Array(3), qa = new Q(), qb = new Q(), va = new V(), vb = new V();
export const wrap = a => ((a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;

export async function loadMotion() {
  const { meta, a } = await loadPack('assets/motion.json'), D = meta.dims, x = new Float32Array(a.x.length), by = {};
  for (let i = 0; i < x.length; i++) { const d = i % D; x[i] = (a.lo[d] + a.x[i] / 65535 * (a.hi[d] - a.lo[d])) * a.scale[d]; } for (const [k, s, e] of meta.spans) (by[k] ??= []).push([s, e]);
  return { ...meta, q: a.q, hip: a.hip, root: a.root, feet: a.feet, scale: a.scale, x, D, by };
}

/** Rotation vector that takes quaternion a[i] to b[j], the short way round. */
function turn(out, a, i, b, j) {
  const ax = -a[i], ay = -a[i + 1], az = -a[i + 2], aw = a[i + 3], bx = b[j], by = b[j + 1], bz = b[j + 2], bw = b[j + 3];
  let x = bw * ax + bx * aw + by * az - bz * ay, y = bw * ay - bx * az + by * aw + bz * ax, z = bw * az + bx * ay - by * ax + bz * aw, w = bw * aw - bx * ax - by * ay - bz * az; if (w < 0) { x = -x; y = -y; z = -z; w = -w; }
  const s = Math.hypot(x, y, z), k = s < 1e-7 ? 2 : 2 * Math.atan2(s, w) / s; out[0] = x * k; out[1] = y * k; out[2] = z * k;
}
/** Critically damped return to zero. */
function relax(o, w, rate, dt) { const e = Math.exp(-rate * dt); for (let i = 0; i < o.length; i++) { const j = w[i] + o[i] * rate; o[i] = e * (o[i] + j * dt); w[i] = e * (w[i] - j * rate * dt); } }

export class Mover {
  constructor(M, rig) {
    const n = M.bones.length * 4, f = k => new Float32Array(k); Object.assign(this, { M, rig, p: rig.root.position, yaw: 0, f: 0, last: 0, act: null, kinds: null, kind: '', wait: 0, rate: 1, pace: 1, dt: 1 / 60, vel: new V(), drift: f(3) });
    Object.assign(this, { q: f(n), was: f(n), src: f(n), nxt: f(n), o: f(n / 4 * 3), w: f(n / 4 * 3), h: f(3), hWas: f(3), hSrc: f(3), hNxt: f(3), ho: f(3), hw: f(3), want: f(M.D) }); this.bones = M.bones.map(b => rig.bone(b));
    this.legs = ['L', 'R'].map((s, k) => ({ bit: k * 2, hip: rig.bone(s + ' Thigh'), knee: rig.bone(s + ' Calf'), heel: rig.bone(s + ' Foot'), toe: rig.bone(s + ' Toe0'), ahead: Math.sign(new V(0, 1, 0).applyQuaternion(rig.P.rest[s + ' Thigh']).z), a: new V(), t: new V(), o: new V(), on: 0, loose: false }));
  }
  /** Stand somewhere, already in the middle of a clip. */
  place(yaw, kinds) { const s = this.M.by[kinds[0]], [a, b] = s[Math.random() * s.length | 0]; this.yaw = yaw; this.kinds = null; this.f = a + Math.random() * (b - a - 1); this.last = b; this.kind = kinds[0]; this.sample(this.f, this.q, this.h); this.was.set(this.q); this.hWas.set(this.h); this.o.fill(0); this.w.fill(0); this.ho.fill(0); this.hw.fill(0); this.vel.set(0, 0, 0); this.wait = Math.random() * .3; for (const l of this.legs) { l.on = 0; l.loose = false; l.o.set(0, 0, 0); } }

  sample(f, q, h) {
    const { M } = this, i = Math.floor(f), t = f - i, n = q.length, A = i * n, B = A + n, s = M.q;
    for (let k = 0; k < n; k += 4) { const a = A + k, b = B + k, u = s[a] * s[b] + s[a + 1] * s[b + 1] + s[a + 2] * s[b + 2] + s[a + 3] * s[b + 3] < 0 ? -t : t; let l = 0; for (let e = 0; e < 4; e++) { const v = q[k + e] = s[a + e] * (1 - t) + s[b + e] * u; l += v * v; } l = 1 / Math.sqrt(l); for (let e = 0; e < 4; e++) q[k + e] *= l; }
    for (let k = 0; k < 3; k++) h[k] = (M.hip[i * 3 + k] * (1 - t) + M.hip[i * 3 + 3 + k] * t) / 8000;
  }
  path(f, k) { const i = Math.floor(f), r = this.M.root; return r[i * 3 + k] + (r[i * 3 + 3 + k] - r[i * 3 + k]) * (f - i); }
  /** Velocity of the clip at a frame, in the body's own axes: to the left, ahead, turning. */
  flow(f, out) { const a = this.path(f, 2), dx = (this.path(f + 1, 0) - this.path(f, 0)) * FPS, dz = (this.path(f + 1, 1) - this.path(f, 1)) * FPS, c = Math.cos(a), s = Math.sin(a); out[0] = c * dx - s * dz; out[1] = s * dx + c * dz; out[2] = (this.path(f + 1, 2) - a) * FPS; }

  /** Go on from another frame; the difference to the pose now showing fades away. */
  jump(f, last, act = null) {
    const { q, was, src, nxt, o, w, h, dt } = this; this.flow(this.f, E); this.flow(f, G); for (let k = 0; k < 3; k++) this.drift[k] += E[k] * this.rate - G[k];
    this.sample(f, src, this.hSrc); this.sample(f + 1, nxt, this.hNxt);
    for (let k = 0, j = 0; k < q.length; k += 4, j += 3) { turn(E, src, k, q, k); o.set(E, j); turn(E, was, k, q, k); turn(G, src, k, nxt, k); for (let e = 0; e < 3; e++) w[j + e] = clamp(E[e] / dt - G[e] * FPS, -9, 9); }
    for (let e = 0; e < 3; e++) { this.ho[e] = h[e] - this.hSrc[e]; this.hw[e] = clamp((h[e] - this.hWas[e]) / dt - (this.hNxt[e] - this.hSrc[e]) * FPS, -2, 2); } Object.assign(this, { f, last, act });
  }
  /** One particular action, start to end. */
  play(name, pace = 1) { const v = this.M.acts[name], [a, b] = v[Math.random() * v.length | 0]; this.pace = pace; this.kind = name; this.jump(a, b, name); return (b - a) / FPS / pace; }

  search({ x, z, yaw, kinds }) {
    const { M, want: W, vel } = this, { D, x: X, scale: S } = M, c = Math.cos(this.yaw), s = Math.sin(this.yaw), g = wrap(yaw - this.yaw), jx = vel.x - x, jz = vel.z - z, i = Math.round(this.f);
    for (let k = 0; k < 3; k++) { const t = (k + 1) / 3, y = 5.2, e = Math.exp(-y * t), px = 2 * jx / y - e * (2 * jx / y + jx * t) + x * t, pz = 2 * jz / y - e * (2 * jz / y + jz * t) + z * t, a = g * (1 - (1 + 6.5 * t) * Math.exp(-6.5 * t)), d = k * 4; W[d] = (c * px - s * pz) * S[d]; W[d + 1] = (s * px + c * pz) * S[d + 1]; W[d + 2] = Math.sin(a) * S[d + 2]; W[d + 3] = Math.cos(a) * S[d + 3]; }
    for (let d = PATH; d < D; d++) W[d] = X[i * D + d];
    let own = Infinity, best = Infinity, at = -1, end = 0, kind = ''; if (kinds.includes(this.kind) && this.f < this.last - 1) { own = 0; for (let d = 0; d < PATH; d++) own += (X[i * D + d] - W[d]) ** 2; }
    for (const n of kinds) for (const [a, b] of M.by[n]) { const luck = Math.random() * .12; for (let k = a, j = a * D; k < b - 14; k++, j += D) { let u = luck; for (let d = 0; d < PATH; d++) { const v = X[j + d] - W[d]; u += v * v; } if (u >= best) continue; for (let d = PATH; d < D; d++) { const v = X[j + d] - W[d]; u += v * v; } if (u < best) { best = u; at = k; end = b; kind = n; } } }
    if (best < own * .8 - .35 && (Math.abs(at - this.f) > 9 || own === Infinity)) { this.jump(at, end); this.kind = kind; }
  }

  /** Decide and travel. `goal`: velocity x, z and heading wanted, and the kinds of clip that suit. The caller may push `p` out of a wall before the body is shown. */
  step(dt, goal) {
    if (this.act && this.f >= this.last) { this.act = null; this.wait = 0; } this.wait -= dt;
    if (!this.act && (this.wait <= 0 || goal.kinds !== this.kinds || this.f >= this.last)) { this.search(goal); this.wait = .15 + Math.random() * .1; this.kinds = goal.kinds; }
    this.flow(this.f, E); const v = Math.hypot(E[0], E[1]), g = Math.hypot(goal.x, goal.z); this.rate += ((this.act ? this.pace : g > .3 && v > .3 ? clamp(g / v, .88, 1.14) : 1) - this.rate) * Math.min(1, dt * 8);
    const f0 = this.f, f1 = this.f = Math.min(f0 + dt * FPS * this.rate, this.last), a = this.yaw - this.path(f0, 2), c = Math.cos(a), s = Math.sin(a), rx = this.path(f1, 0) - this.path(f0, 0), rz = this.path(f1, 1) - this.path(f0, 1), C = Math.cos(this.yaw), S = Math.sin(this.yaw), d = this.drift;
    let dx = c * rx + s * rz + (C * d[0] + S * d[1]) * dt, dz = c * rz - s * rx + (C * d[1] - S * d[0]) * dt; const l = Math.hypot(dx, dz) / dt;
    if (!this.act && g > .3 && l > .25) { const b = clamp(wrap(Math.atan2(goal.x, goal.z) - Math.atan2(dx, dz)), -.17, .17), u = Math.cos(b), w = Math.sin(b); [dx, dz] = [u * dx + w * dz, u * dz - w * dx]; }          // legs forgive ten degrees
    this.yaw += this.path(f1, 2) - this.path(f0, 2) + d[2] * dt + (this.act ? 0 : clamp(wrap(goal.yaw - this.yaw), -1, 1) * Math.min(1, dt * 3) * clamp(l - .15, 0, 1)); for (let k = 0; k < 3; k++) d[k] *= Math.exp(-dt * 9);
    this.p.x += dx; this.p.z += dz; const e = Math.min(1, dt * 14); this.vel.x += (dx / dt - this.vel.x) * e; this.vel.z += (dz / dt - this.vel.z) * e; this.dt = dt;
  }

  show(dt, feet = true) {
    const { q, was, src, o, w, h, rig } = this; was.set(q); this.hWas.set(h); this.sample(this.f, src, this.hSrc); relax(o, w, 11, dt); relax(this.ho, this.hw, 11, dt);
    for (let k = 0, j = 0, b = 0; k < q.length; k += 4, j += 3, b++) { const x = o[j], y = o[j + 1], z = o[j + 2], l = Math.hypot(x, y, z), n = l < 1e-6 ? .5 : Math.sin(l / 2) / l; qa.set(x * n, y * n, z * n, Math.cos(l / 2)).multiply(qb.fromArray(src, k)).normalize().toArray(q, k); this.bones[b].quaternion.copy(qa); }
    for (let e = 0; e < 3; e++) h[e] = this.hSrc[e] + this.ho[e]; this.bones[0].position.fromArray(h); rig.root.rotation.y = this.yaw; rig.root.updateMatrixWorld(true); if (feet) for (const l of this.legs) this.plant(l, dt);
  }
  /** What carries weight stays where it was put down; the leg makes up the difference. */
  plant(l, dt) {
    const c = this.M.feet[Math.round(this.f)] >> l.bit & 3, a = va.setFromMatrixPosition(l.heel.matrixWorld), t = vb.setFromMatrixPosition(l.toe.matrixWorld), heel = c & 1, o = l.o; if (!c) l.loose = false; if (o.x * o.x + o.z * o.z > .034) l.loose = true;
    if (c && l.on && !l.loose) { o.x -= heel ? a.x - l.a.x : t.x - l.t.x; o.z -= heel ? a.z - l.a.z : t.z - l.t.z; } else { const e = Math.exp(-dt * 11); o.x *= e; o.z *= e; } l.on = c; l.a.copy(a); l.t.copy(t);
    const y = this.rig.P.ankle; o.y = Math.max(o.y + ((heel ? y - a.y : 0) - o.y) * Math.min(1, dt * 18), y - .015 - a.y, -.006 - t.y); if (o.lengthSq() > 1e-6) this.leg(l, a.add(o));
  }
  leg({ hip, knee, heel, ahead }, T) {
    const a = new V().setFromMatrixPosition(hip.matrixWorld), k = new V().setFromMatrixPosition(knee.matrixWorld), e = new V().setFromMatrixPosition(heel.matrixWorld), A = a.distanceTo(k), B = k.distanceTo(e), foot = heel.getWorldQuaternion(new Q()), u = T.clone().sub(a), L = A + B, easy = L * .985, far = u.length(), D = far < easy ? far : easy + L * .0145 * (1 - Math.exp((easy - far) / (L * .0145))); u.normalize();          // a knee straightens slowly, it does not snap
    const pole = new V(0, ahead, 0).applyQuaternion(hip.getWorldQuaternion(new Q())); pole.addScaledVector(u, -pole.dot(u)).normalize(); const c = clamp((A * A + D * D - B * B) / (2 * A * D), -1, 1), n = a.clone().addScaledVector(u, A * c).addScaledVector(pole, A * Math.sqrt(1 - c * c)), end = a.clone().addScaledVector(u, D);
    this.rig.swing(hip, k.sub(a).normalize(), n.clone().sub(a).normalize()); const e1 = new V().setFromMatrixPosition(heel.matrixWorld), k1 = new V().setFromMatrixPosition(knee.matrixWorld); this.rig.swing(knee, e1.sub(k1).normalize(), end.sub(n).normalize()); this.rig.world(heel, foot); heel.updateWorldMatrix(false, true);
  }
}
