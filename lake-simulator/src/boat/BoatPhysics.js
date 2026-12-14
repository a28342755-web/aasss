import * as THREE from 'three/webgpu';
import { HULL, section, zAt } from './hull.js';

const RHO = 1000, G = 9.81;
const STATIONS = 14;
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _f = new THREE.Vector3(), _r = new THREE.Vector3();
const _q = new THREE.Quaternion();

// 6-DOF rigid body: strip-theory buoyancy on V sections (port/starboard halves sample their own water level),
// planing lift, hull drag, outboard thrust and lower-unit side force, terrain contact.
export class BoatPhysics {
  constructor({ waterHeight, groundHeight }) {
    this.waterHeight = waterHeight;
    this.groundHeight = groundHeight;
    this.pos = new THREE.Vector3();
    this.quat = new THREE.Quaternion();
    this.vel = new THREE.Vector3();
    this.angVel = new THREE.Vector3();
    this.mass = HULL.mass;
    const L = HULL.length, B = 2.0, H = 1.0, m = this.mass;
    this.Ibody = new THREE.Vector3(m / 12 * (B * B + H * H) * 0.8, m / 12 * (L * L + B * B) * 0.75, m / 12 * (L * L + H * H) * 0.75);
    this.cg = new THREE.Vector3(...HULL.cg);
    this.throttle = 0; // -0.4 .. 1
    this.steer = 0;    // -1 .. 1
    this.rpm = 800;
    this.propDepth = 0;
    this.speed = 0;
    this.wetness = []; // per-station immersion, used for spray/wake
    this.stations = [];
    const dz = L / STATIONS;
    for (let i = 0; i < STATIONS; i++) {
      const t = (i + 0.5) / STATIONS;
      const s = section(t), s2 = section(t + 0.01);
      this.stations.push({ t, z: zAt(t), dz, ...s, rocker: Math.atan((s2.keel - s.keel) / (0.01 * L)) });
    }
    this.contact = 0;
  }

  // local point -> world
  toWorld(p, out) { return out.copy(p).applyQuaternion(this.quat).add(this.pos); }

  // world velocity of a local point
  pointVel(local, out) {
    _r.copy(local).sub(this.cg).applyQuaternion(this.quat);
    return out.copy(this.angVel).cross(_r).add(this.vel);
  }

  step(dt) {
    const F = new THREE.Vector3(0, -this.mass * G, 0);
    const T = new THREE.Vector3();
    const q = this.quat;
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    const side = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
    const cgW = this.toWorld(this.cg, new THREE.Vector3());
    const vF = this.vel.dot(fwd), vS = this.vel.dot(side);
    const trim = Math.asin(Math.max(-1, Math.min(1, fwd.y))); // bow-up positive
    this.speed = vF;
    const addForce = (f, at) => { F.add(f); _r.copy(at).sub(cgW); T.add(_r.cross(f)); };
    const P = new THREE.Vector3(), Pw = new THREE.Vector3(), pv = new THREE.Vector3();

    // ---- buoyancy + planing lift + vertical damping per half station
    let wetLen = 0;
    for (const s of this.stations) {
      let stationImm = 0;
      for (const sgn of [-1, 1]) {
        P.set(sgn * s.chine * 0.55, s.keel, s.z);
        this.toWorld(P, Pw);
        const wh = this.waterHeight(Pw.x, Pw.z);
        // depth of the water above the keel line, measured along the hull's up axis
        const d = Math.max(0, (wh - Pw.y) * Math.max(up.y, 0.2));
        if (d <= 0) continue;
        const tb = Math.tan(s.deadrise), hc = s.chine * tb;
        const dd = Math.min(d, s.sheer - s.keel);
        const area = dd < hc ? dd * dd / (2 * tb) : hc * hc / (2 * tb) + s.chine * (dd - hc) + (dd - hc) * (s.hb - s.chine) * 0.5;
        const width = dd < hc ? dd / tb : s.chine;
        stationImm += dd;
        // buoyancy acts at the centroid of the immersed half section
        P.set(sgn * Math.min(width, s.chine) * 0.45, s.keel + dd * 0.55, s.z);
        this.toWorld(P, Pw);
        _f.set(0, RHO * G * area * s.dz, 0);
        // planing: dynamic pressure ~ v^2 * local angle of attack (trim + keel rocker), reduced by deadrise
        const vp = Math.max(0, vF);
        const aoa = Math.min(0.3, Math.max(0, trim + s.rocker));
        const lift = 0.5 * RHO * vp * vp * width * s.dz * (0.9 * aoa + 0.004) * (1 - 0.55 * Math.sin(s.deadrise)) * Math.min(1, dd / 0.04);
        _f.addScaledVector(up, lift);
        // heave/roll/pitch damping from water pressure on the moving bottom
        this.pointVel(P, pv);
        _f.addScaledVector(up, -pv.dot(up) * width * s.dz * 900);
        addForce(_w.copy(_f), Pw);
      }
      if (stationImm > 0) wetLen += s.dz;
      this.wetness[this.stations.indexOf(s)] = stationImm;
    }
    this.wetLength = wetLen;
    const immersed = wetLen > 0;

    // ---- hull resistance: skin friction + wave-making hump near hull speed, strong lateral resistance
    if (immersed) {
      const k = wetLen / HULL.length;
      const drag = (0.5 * RHO * 0.0042 * 7.5 * vF * Math.abs(vF) + Math.sign(vF) * 2300 * Math.exp(-Math.pow((Math.abs(vF) - 4.6) / 2.1, 2))) * k;
      addForce(_f.copy(fwd).multiplyScalar(-drag), cgW);
      // a running V-bottom is a low-aspect lifting surface: side force grows with speed x sideslip, so it carves
      // with a few degrees of drift instead of skidding, and pays for the turn with induced drag
      const lift = 700 * Math.abs(vF) * vS * k;
      const lat = 0.5 * RHO * 1.1 * 0.75 * vS * Math.abs(vS) * k + vS * 400 + lift;
      this.toWorld(_v.set(0, -0.15, -1.35), Pw); // lateral resistance centre aft of the CG keeps the hull tracking
      addForce(_f.copy(side).multiplyScalar(-lat), Pw);
      addForce(_f.copy(fwd).multiplyScalar(-Math.abs(lift * vS) / Math.max(1, Math.hypot(vF, vS)) * Math.sign(vF)), cgW);
      // V-hulls bank into turns
      T.addScaledVector(fwd, -this.angVel.dot(up) * Math.max(0, vF) * 260);
      // the wetted length sweeping sideways as the hull yaws resists it harder the faster it runs
      T.addScaledVector(up, -this.angVel.dot(up) * Math.abs(vF) * k * 500);
    }

    // ---- outboard: thrust along the (steered) leg, side force from the lower unit
    const steerAng = this.steer * 0.52;
    const legLocal = _v.set(0, -0.55, HULL.transomZ - 0.25);
    this.toWorld(legLocal, Pw);
    const propWater = this.waterHeight(Pw.x, Pw.z);
    this.propDepth = propWater - Pw.y;
    const sub = Math.min(1, Math.max(0, (this.propDepth + 0.05) / 0.25));
    const targetRpm = 800 + Math.abs(this.throttle) * 4800 * (sub > 0.3 ? 1 : 1.15);
    this.rpm += (targetRpm - this.rpm) * Math.min(1, dt * 3);
    const dir = new THREE.Vector3(Math.sin(steerAng), 0, Math.cos(steerAng)).applyQuaternion(q);
    const thrustMax = this.throttle >= 0 ? 6200 : 2600;
    // propeller thrust falls off as boat speed approaches the prop's pitch speed
    const slip = Math.max(0, 1 - Math.max(0, vF) / (21 * Math.max(0.05, Math.abs(this.throttle))));
    const thrust = this.throttle * thrustMax * sub * (0.35 + 0.65 * slip);
    addForce(_f.copy(dir).multiplyScalar(thrust), Pw);
    const vLeg = this.pointVel(legLocal, pv);
    const sideL = new THREE.Vector3(Math.cos(steerAng), 0, -Math.sin(steerAng)).applyQuaternion(q);
    const vn = vLeg.dot(sideL);
    addForce(_f.copy(sideL).multiplyScalar(-0.5 * RHO * 0.06 * vn * Math.abs(vn) * sub - vn * 150 * sub), Pw);

    // ---- terrain contact on keel and chine points
    this.contact = 0;
    for (const s of [this.stations[0], this.stations[4], this.stations[8], this.stations[STATIONS - 1]]) {
      for (const x of [-s.chine, 0, s.chine]) {
        P.set(x, x === 0 ? s.keel : s.keel + s.chine * Math.tan(s.deadrise), s.z);
        this.toWorld(P, Pw);
        const gh = this.groundHeight(Pw.x, Pw.z);
        const pen = gh - Pw.y + 0.02;
        if (pen <= 0) continue;
        this.contact = Math.max(this.contact, pen);
        const e = 1.0;
        const n = new THREE.Vector3(this.groundHeight(Pw.x - e, Pw.z) - this.groundHeight(Pw.x + e, Pw.z), 2 * e, this.groundHeight(Pw.x, Pw.z - e) - this.groundHeight(Pw.x, Pw.z + e)).normalize();
        this.pointVel(P, pv);
        const vn2 = pv.dot(n);
        _f.copy(n).multiplyScalar(pen * 1.6e5 - Math.min(0, vn2) * 9000);
        // friction on gravel
        _w.copy(pv).addScaledVector(n, -vn2);
        _f.addScaledVector(_w, -2500);
        addForce(_f, Pw);
      }
    }

    // gameplay: when grounded with the prop out of the water, reverse throttle pushes the hull off the beach
    if (this.contact > 0 && this.throttle < 0 && sub < 0.5) addForce(_f.copy(fwd).multiplyScalar(this.throttle * 5200), cgW);

    // ---- air drag and angular damping
    F.addScaledVector(this.vel, -this.vel.length() * 1.6);
    T.addScaledVector(this.angVel, -(immersed ? 900 : 60));

    // ---- integrate (semi-implicit Euler, body-frame inertia)
    this.vel.addScaledVector(F, dt / this.mass);
    _q.copy(q).invert();
    const tb = T.applyQuaternion(_q);
    const wb = this.angVel.clone().applyQuaternion(_q);
    const I = this.Ibody;
    // gyroscopic term w x (I w)
    const Iw = new THREE.Vector3(wb.x * I.x, wb.y * I.y, wb.z * I.z);
    tb.sub(wb.clone().cross(Iw));
    wb.x += tb.x / I.x * dt; wb.y += tb.y / I.y * dt; wb.z += tb.z / I.z * dt;
    this.angVel.copy(wb.applyQuaternion(q));
    // move the CG, then rebuild pos from it so rotation happens about the CG
    const cgNew = cgW.addScaledVector(this.vel, dt);
    const wl = this.angVel.length();
    if (wl > 1e-9) { _q.setFromAxisAngle(_w.copy(this.angVel).divideScalar(wl), wl * dt); q.premultiply(_q).normalize(); }
    this.pos.copy(cgNew).sub(_r.copy(this.cg).applyQuaternion(q));
  }

  update(dt) {
    const n = Math.max(1, Math.ceil(dt / (1 / 120)));
    for (let i = 0; i < n; i++) this.step(dt / n);
  }

  // world-space transform helpers for rendering
  get forward() { return new THREE.Vector3(0, 0, 1).applyQuaternion(this.quat); }
}
