import * as THREE from 'three/webgpu';
import { zAt } from '../boat/hull.js';

const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
const damp = (k, dt) => 1 - Math.exp(-k * dt);

// Chase (third person), helm (first person) and free-fly cameras, all with some inertia.
export class CameraRig {
  constructor(camera, { boat, water, data, input }) {
    Object.assign(this, { camera, boat, water, data, input });
    this.mode = 'chase';
    this.orbitYaw = 0; this.orbitPitch = 0.16; this.dist = 11;
    this.look = new THREE.Vector3();
    this.pos = new THREE.Vector3();
    this.headYaw = 0; this.headPitch = 0;
    this.freeVel = new THREE.Vector3();
    this.freeYaw = 0; this.freePitch = 0;
    this.lastInput = 0;
    this.shake = 0;
    this._init = false;
  }

  setMode(m) {
    if (m === 'free') { _e.setFromQuaternion(this.camera.quaternion, 'YXZ'); this.freeYaw = _e.y; this.freePitch = _e.x; this.freeVel.set(0, 0, 0); }
    if (m === 'helm') { this.headYaw = 0; this.headPitch = -0.05; }
    this.mode = m;
  }

  cycle() { this.setMode({ chase: 'helm', helm: 'free', free: 'chase' }[this.mode]); }

  // keep any camera above the water surface and the ground
  _clampHeight(p, margin) {
    const g = this.data.heightAt(p.x, p.z);
    const w = this.water.heightAt(p.x, p.z);
    p.y = Math.max(p.y, Math.max(g, w) + margin);
  }

  update(dt, now) {
    const { camera, input, boat } = this;
    const m = input.mouse;
    const bp = boat.phys.pos;
    const fwd = boat.phys.forward;
    const heading = Math.atan2(fwd.x, fwd.z);

    if (this.mode === 'chase') {
      if (m.dx || m.dy) { this.orbitYaw -= m.dx * 0.004; this.orbitPitch = THREE.MathUtils.clamp(this.orbitPitch + m.dy * 0.003, -0.05, 1.45); this.lastInput = now; }
      if (m.wheel) this.dist = THREE.MathUtils.clamp(this.dist * (1 + m.wheel * 0.1), 4, 60);
      // swing back behind the boat a couple of seconds after the mouse was used
      if (now - this.lastInput > 2.5 && now < this.lastInput + 1e8) this.orbitYaw += (0 - this.orbitYaw) * damp(0.8, dt);
      const yaw = heading + Math.PI + this.orbitYaw;
      const speed = boat.speed;
      const d = this.dist * (1 + Math.min(speed, 16) * 0.012);
      const target = _v.set(bp.x + Math.sin(yaw) * Math.cos(this.orbitPitch) * d, bp.y + 1.2 + Math.sin(this.orbitPitch) * d, bp.z + Math.cos(yaw) * Math.cos(this.orbitPitch) * d);
      if (!this._init) { this.pos.copy(target); this.look.copy(bp); this._init = true; }
      this.pos.lerp(target, damp(3.2, dt));
      this._clampHeight(this.pos, 0.6);
      // look slightly ahead of the boat, with lag so heave/pitch read as motion rather than a locked frame
      const ahead = _v.copy(bp).addScaledVector(fwd, 2 + speed * 0.15); ahead.y = bp.y + 0.9;
      this.look.lerp(ahead, damp(6, dt));
      camera.position.copy(this.pos);
      camera.lookAt(this.look);
      camera.fov = 55 + Math.min(speed, 18) * 0.35;
    } else if (this.mode === 'helm') {
      if (m.dx || m.dy) { this.headYaw = THREE.MathUtils.clamp(this.headYaw - m.dx * 0.003, -2.2, 2.2); this.headPitch = THREE.MathUtils.clamp(this.headPitch - m.dy * 0.003, -0.9, 0.6); this.lastInput = now; }
      if (now - this.lastInput > 3) { this.headYaw *= 1 - damp(1.2, dt); }
      const g = boat.model.group;
      const eye = _v.set(0, 1.42, zAt(0.37) - 0.05).applyMatrix4(g.matrixWorld);
      camera.position.copy(eye);
      // the head keeps the horizon steadier than the hull: only half of the hull roll and pitch reach the view
      _e.setFromQuaternion(boat.phys.quat, 'YXZ');
      _e.set(_e.x * 0.55 + this.headPitch, _e.y + this.headYaw, _e.z * 0.45);
      _q.setFromEuler(_e);
      // engine vibration grows with rpm
      const vib = (boat.phys.rpm / 6000) * 0.0025;
      _q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(now * 91) * vib, Math.sin(now * 77) * vib * 0.6, 0)));
      camera.quaternion.slerp(_q, damp(14, dt));
      camera.fov = 68;
    } else {
      if (!m.locked && input.hit('KeyL')) this.input.el.requestPointerLock?.();
      if (m.dx || m.dy) { this.freeYaw -= m.dx * 0.0025; this.freePitch = THREE.MathUtils.clamp(this.freePitch - m.dy * 0.0025, -1.5, 1.5); }
      const fast = input.key('ShiftLeft', 'ShiftRight') ? 6 : 1;
      const accel = new THREE.Vector3(input.axis(['KeyA'], ['KeyD']), input.axis(['KeyQ'], ['KeyE']), -input.axis(['KeyS'], ['KeyW']));
      accel.applyEuler(new THREE.Euler(this.freePitch, this.freeYaw, 0, 'YXZ')).multiplyScalar(40 * fast);
      this.freeVel.lerp(accel, damp(2.5, dt));
      camera.position.addScaledVector(this.freeVel, dt);
      this._clampHeight(camera.position, 0.5);
      _e.set(this.freePitch, this.freeYaw, 0);
      _q.setFromEuler(_e);
      camera.quaternion.slerp(_q, damp(10, dt));
      camera.fov = 60;
    }
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
}
