import * as THREE from 'three/webgpu';
import { buildBoat } from './BoatModel.js';
import { BoatPhysics } from './BoatPhysics.js';

// Player boat: input -> throttle/steering, physics, model sync.
export class Boat {
  constructor({ scene, water, data, start = [-400, 600], heading = 2.2 }) {
    this.model = buildBoat();
    scene.add(this.model.group);
    this.water = water;
    this.phys = new BoatPhysics({ waterHeight: (x, z) => water.heightAt(x, z), groundHeight: (x, z) => data.heightAt(x, z) });
    this.phys.pos.set(start[0], 0, start[1]);
    this.phys.quat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), heading);
    this.throttle = 0;
    this.steer = 0;
    this.propAngle = 0;
    this.script = null; // { throttle, steer } overrides the controls (captures, demos)
    // settle on the water before the first frame
    for (let i = 0; i < 240; i++) this.phys.step(1 / 120);
  }

  update(dt, input, enabled = true) {
    // hold W/S (or triggers) for throttle, A/D to steer; both return to neutral when released
    let tgt = 0;
    if (enabled) {
      tgt = input.axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']);
      const rt = input.gamepadTrigger(7) - input.gamepadTrigger(6);
      if (Math.abs(rt) > 0.05) tgt = rt;
      tgt = tgt < 0 ? tgt * 0.45 : tgt;
    }
    let st = enabled ? input.axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight'], 0) : 0;
    if (this.script) { tgt = this.script.throttle; st = this.script.steer; }
    this.throttle += THREE.MathUtils.clamp(tgt - this.throttle, -dt * 0.9, dt * (tgt > this.throttle ? 0.55 : 1.4));
    this.steer += THREE.MathUtils.clamp(st - this.steer, -dt * 2.2, dt * 2.2);
    const p = this.phys;
    p.throttle = this.throttle;
    p.steer = this.steer;
    p.update(dt);

    const g = this.model.group;
    g.position.copy(p.pos);
    g.quaternion.copy(p.quat);
    g.updateMatrixWorld();
    this.model.outboard.rotation.y = p.steer * 0.52;
    this.model.wheel.rotation.z = -p.steer * 2.4;
    this.propAngle += (p.rpm / 60) * 0.45 * Math.PI * 2 * dt * Math.sign(this.throttle || 1);
    this.model.prop.rotation.z = this.propAngle;
    this.water.setBoat(g.matrixWorld);
  }

  get speed() { return this.phys.vel.length(); }
}
