// Falling bodies and dropped things, simulated by Jolt.
import initJolt from '../vendor/jolt.js';
import * as THREE from '../vendor/three.min.js';

const V = THREE.Vector3, Q = THREE.Quaternion, D = Math.PI / 180, X = new V(1, 0, 0), Z = new V(0, 0, 1), one = new V(1, 1, 1);
// bone, length, radius, mass kg | parent part, middle and half range of the bend, half range sideways, twist, muscle Nm
const PARTS = [
  ['Pelvis', 0, .118, 14], ['Spine1', 0, .135, 27, 0, 20, 34, 20, 22, 26], ['Head', .12, .092, 5.5, 1, 0, 38, 32, 45, 5],
  ['R UpperArm', .27, .046, 2.4, 1, 0, 85, 80, 50, 5], ['R Forearm', .34, .038, 1.9, 3, -62, 66, 5, 55, 3], ['L UpperArm', .27, .046, 2.4, 1, 0, 85, 80, 50, 5], ['L Forearm', .34, .038, 1.9, 5, -62, 66, 5, 55, 3],
  ['R Thigh', .39, .072, 9, 0, 45, 62, 30, 22, 15], ['R Calf', .38, .05, 4, 7, -70, 70, 4, 6, 11], ['R Foot', .13, .038, 1.2, 8, 14, 30, 14, 12, 12],
  ['L Thigh', .39, .072, 9, 0, 45, 62, 30, 22, 15], ['L Calf', .38, .05, 4, 10, -70, 70, 4, 6, 11], ['L Foot', .13, .038, 1.2, 11, 14, 30, 14, 12, 12],
];

export async function loadPhysics(boxes) {
  const J = await initJolt(), S = new J.JoltSettings(), pair = new J.ObjectLayerPairFilterTable(2), bp = new J.BroadPhaseLayerInterfaceTable(2, 2); S.mMaxWorkerThreads = 0;
  pair.EnableCollision(0, 1); pair.EnableCollision(1, 1); bp.MapObjectToBroadPhaseLayer(0, new J.BroadPhaseLayer(0)); bp.MapObjectToBroadPhaseLayer(1, new J.BroadPhaseLayer(1));
  S.mObjectLayerPairFilter = pair; S.mBroadPhaseLayerInterface = bp; S.mObjectVsBroadPhaseLayerFilter = new J.ObjectVsBroadPhaseLayerFilterTable(bp, 2, pair, 2);
  const jolt = new J.JoltInterface(S), sys = jolt.GetPhysicsSystem(), bi = sys.GetBodyInterface(), tune = sys.GetPhysicsSettings(), v3 = v => new J.Vec3(v.x, v.y, v.z), r3 = v => new J.RVec3(v.x, v.y, v.z), q4 = q => new J.Quat(q.x, q.y, q.z, q.w);
  tune.mPenetrationSlop = .002; sys.SetPhysicsSettings(tune);          // a cartridge case is only a centimetre thick
  const add = (shape, p, q, dynamic, tune) => { const c = new J.BodyCreationSettings(shape, r3(p), q4(q), dynamic ? J.EMotionType_Dynamic : J.EMotionType_Static, dynamic ? 1 : 0); c.mFriction = .75; c.mRestitution = .05; tune?.(c); const b = bi.CreateBody(c); bi.AddBody(b.GetID(), dynamic ? J.EActivation_Activate : J.EActivation_DontActivate); J.destroy(c); return b; };
  const mass = (c, m) => { c.mOverrideMassProperties = J.EOverrideMassProperties_CalculateInertia; c.mMassPropertiesOverride.mMass = m; }, box = (x, y, z) => new J.BoxShape(new J.Vec3(x, y, z), Math.min(.004, x * .5, y * .5, z * .5));
  add(box(20, .5, 14), { x: 14, y: -.5, z: -8 }, new Q(), false);
  for (const b of boxes) if (b.m !== 'glass') add(box(Math.max(b.hx, .01), Math.max(b.hy, .01), Math.max(b.hz, .01)), b, new Q().setFromAxisAngle(new V(0, 1, 0), b.a), false);
  const dolls = new Set(), props = new Set(), get = (b, p, q) => { const a = b.GetPosition(), c = b.GetRotation(); p.set(a.GetX(), a.GetY(), a.GetZ()); q.set(c.GetX(), c.GetY(), c.GetZ(), c.GetW()); };

  const lin = new J.Vec3(), ang = new J.Vec3(), va = new V(), vb = new V(), vc = new V(), qa = new Q(); const spin = (from, to, out) => { qa.copy(from).invert().premultiply(to); if (qa.w < 0) qa.set(-qa.x, -qa.y, -qa.z, -qa.w); const s = Math.hypot(qa.x, qa.y, qa.z); return out.set(qa.x, qa.y, qa.z).multiplyScalar(s < 1e-6 ? 2 : 2 * Math.atan2(s, qa.w) / s); };
  class Doll {
    /** Take over a posed rig. `vel` is how it was moving. */
    constructor(rig, vel) {
      this.rig = rig; this.t = 0; rig.root.updateMatrixWorld(true); const filter = new J.GroupFilterTable(PARTS.length), P = rig.P; for (let i = 0; i < PARTS.length; i++) for (let j = 0; j < i; j++) if (PARTS[i][4] === j || PARTS[j][4] === PARTS[i][4] || i < 7 && j < 2 || (i === 7 || i === 10) && j < 2) filter.DisableCollision(i, j);
      const at = n => rig.bone(n).getWorldPosition(new V());
      this.parts = PARTS.map(([name, len, r, m], i) => {
        const bone = rig.bone(name), p = bone.getWorldPosition(new V()), q = bone.getWorldQuaternion(new Q()), inv = q.clone().invert(); let a, b;
        if (len) { a = new V(r * .6, 0, 0); b = new V(Math.max(len - r * .4, r * .7), 0, 0); } else { a = at(i ? 'R UpperArm' : 'R Thigh'); b = at(i ? 'L UpperArm' : 'L Thigh'); const mid = a.clone().add(b).multiplyScalar(.5); a.lerp(mid, i ? .52 : .1); b.lerp(mid, i ? .52 : .1); if (i) { const d = p.clone().sub(mid).multiplyScalar(.38); a.add(d); b.add(d); } a.sub(p).applyQuaternion(inv); b.sub(p).applyQuaternion(inv); }
        const half = a.distanceTo(b) / 2, turn = new Q().setFromUnitVectors(new V(0, 1, 0), b.clone().sub(a).normalize()), shape = new J.RotatedTranslatedShapeSettings(v3(a.add(b).multiplyScalar(.5)), q4(turn), new J.CapsuleShapeSettings(Math.max(half, .005), r)).Create().Get();
        const body = add(shape, p, q, true, c => { mass(c, m); c.mLinearVelocity = v3(vel); c.mCollisionGroup = new J.CollisionGroup(filter, 0, i); c.mAngularDamping = .35; c.mLinearDamping = .05; c.mFriction = .85; }); return { bone, body, p, q };
      });
      const R = P.restWorld ??= (() => { const w = []; P.meta.parents.forEach((k, i) => { const q = new Q().fromArray(P.a['rest.q'], i * 4); w.push(k < 0 ? q : w[k].clone().multiply(q)); }); return w; })();
      this.joints = PARTS.map(([name, , , , par, mid, bend, side, twist, nm], i) => {
        if (par === undefined) return null; const a = this.parts[par], b = this.parts[i], rel = R[P.at[PARTS[par][0]]].clone().invert().multiply(R[P.at[name]]), f = a.q.clone().multiply(rel), c = new J.SwingTwistConstraintSettings();
        c.mSpace = J.EConstraintSpace_WorldSpace; c.mPosition1 = c.mPosition2 = r3(b.p); c.mTwistAxis1 = v3(X.clone().applyAxisAngle(Z, mid * D).applyQuaternion(f)); c.mPlaneAxis1 = v3(Z.clone().applyQuaternion(f)); c.mTwistAxis2 = v3(X.clone().applyQuaternion(b.q)); c.mPlaneAxis2 = v3(Z.clone().applyQuaternion(b.q));
        c.mNormalHalfConeAngle = bend * D; c.mPlaneHalfConeAngle = side * D; c.mTwistMinAngle = -twist * D; c.mTwistMaxAngle = twist * D; c.mMaxFrictionTorque = nm; const k = J.castObject(c.Create(a.body, b.body), J.SwingTwistConstraint); sys.AddConstraint(k); J.destroy(c); return { k, nm };
      }); dolls.add(this);
    }
    /** Pull the body along with the posed rig: k = 1 goes wherever the clip goes unless something is in the way, 0 lets it fall. */
    follow(k, dt) { this.k = k; for (const h of this.parts) { const p = h.bone.getWorldPosition(new V()), q = h.bone.getWorldQuaternion(new Q()); h.tv = h.tp ? p.clone().sub(h.tp).divideScalar(dt) : new V(); h.tw = h.tq ? spin(h.tq, q, new V()).divideScalar(dt) : new V(); h.tp = p; h.tq = q; } }
    before() {
      this.behind = 0; if (!(this.k > 0)) return; for (const h of this.parts) { get(h.body, h.p, h.q); const m = h.body.GetCenterOfMassPosition(), v = h.body.GetLinearVelocity(), w = h.body.GetAngularVelocity(), k = this.k; va.subVectors(h.tp, h.p); this.behind = Math.max(this.behind, va.length()); va.multiplyScalar(18).add(h.tv); spin(h.q, h.tq, vb).multiplyScalar(18).add(h.tw).clampLength(0, 22);
        vc.set(m.GetX() - h.p.x, m.GetY() - h.p.y, m.GetZ() - h.p.z); va.add(vc.crossVectors(vb, vc)).clampLength(0, 7); lin.Set(v.GetX() + (va.x - v.GetX()) * k, v.GetY() + (va.y - v.GetY()) * k, v.GetZ() + (va.z - v.GetZ()) * k); ang.Set(w.GetX() + (vb.x - w.GetX()) * k, w.GetY() + (vb.y - w.GetY()) * k, w.GetZ() + (vb.z - w.GetZ()) * k); h.body.SetLinearVelocity(lin); h.body.SetAngularVelocity(ang); }
    }
    push(part, impulse, point) { const b = this.parts[part].body; bi.ActivateBody(b.GetID()); b.AddImpulse(v3(impulse), r3(point)); }
    after(dt) {
      this.t = this.k > .5 ? 0 : this.t + dt; if (this.t < 1.2) { const w = Math.max(.06, 1 - this.t / .7); for (const j of this.joints) j?.k.SetMaxFrictionTorque(j.nm * w); }      // the muscles let go
      if (this.t > .3 && this.t < 2.4 && this.parts[0].p.y > .22) { const f = this.side ??= new V(Math.random() - .5, 0, Math.random() - .5).normalize().multiplyScalar(8.5); for (const i of [0, 1]) this.parts[i].body.AddForce(v3(f.clone().multiplyScalar(PARTS[i][3]))); }          // nobody stays balanced on their knees
      if (!this.parts[0].body.IsActive()) return; const { rig } = this, h = this.parts[0], par = h.bone.parent; get(h.body, h.p, h.q); par.updateWorldMatrix(true, false); const m = par.matrixWorld.clone().invert().multiply(new THREE.Matrix4().compose(h.p, h.q, one)); m.decompose(h.bone.position, h.bone.quaternion, new V()); h.bone.updateWorldMatrix(false, false);
      for (let i = 1; i < this.parts.length; i++) { const k = this.parts[i]; get(k.body, k.p, k.q); k.bone.parent.updateWorldMatrix(true, false); rig.world(k.bone, k.q); }
    }
    remove() { for (const j of this.joints) if (j) sys.RemoveConstraint(j.k); for (const p of this.parts) { bi.RemoveBody(p.body.GetID()); bi.DestroyBody(p.body.GetID()); } dolls.delete(this); }
  }
  /** Something small and rigid that has been let go of. */
  function drop(obj, half, m, p, q, vel, spin, mid = new V()) { const body = add(new J.RotatedTranslatedShapeSettings(v3(mid), new J.Quat(0, 0, 0, 1), new J.BoxShapeSettings(new J.Vec3(...half), Math.min(.004, Math.min(...half) * .5))).Create().Get(), p, q, true, c => { mass(c, m); c.mLinearVelocity = v3(vel); c.mAngularVelocity = v3(spin); c.mRestitution = .22; c.mFriction = .55; c.mMotionQuality = J.EMotionQuality_LinearCast; }), k = { obj, body, loud: 0 }; props.add(k); return k; }
  function lose(k) { if (!props.delete(k)) return; bi.RemoveBody(k.body.GetID()); bi.DestroyBody(k.body.GetID()); k.obj.removeFromParent(); }
  let rest = 0;
  function step(dt, onKnock) {
    rest = Math.min(rest + dt, .1); let busy = props.size + dolls.size; while (rest >= 1 / 60) { rest -= 1 / 60; if (busy) { for (const d of dolls) d.before(); jolt.Step(1 / 60, 1); } }
    for (const d of dolls) d.after(dt); for (const k of props) { if (!k.body.IsActive()) continue; get(k.body, k.obj.position, k.obj.quaternion); const v = k.body.GetLinearVelocity(), s = Math.hypot(v.GetX(), v.GetY(), v.GetZ()); if (k.loud - s > .8) onKnock?.(k, k.loud - s); k.loud = s; }
  }
  function clear() { for (const d of [...dolls]) d.remove(); for (const k of [...props]) lose(k); }
  return { Doll, drop, lose, step, clear, PARTS };
}
