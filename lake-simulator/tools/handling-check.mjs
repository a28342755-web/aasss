// Boat handling regression check on flat water: `npm run check`.
// Bounds are for a 5.4 m outboard runabout: ~29 kn top speed, carving full-lock turns near 0.5-0.6 g.
import * as THREE from 'three/webgpu';
import { BoatPhysics } from '../src/boat/BoatPhysics.js';

const p = new BoatPhysics({ waterHeight: () => 0, groundHeight: () => -50 });
const dt = 1 / 60;
const run = (sec, throttle, steer) => { p.throttle = throttle; p.steer = steer; for (let i = 0; i < sec / dt; i++) p.update(dt); };
const state = () => {
  const vS = p.vel.dot(new THREE.Vector3(1, 0, 0).applyQuaternion(p.quat)), v = Math.hypot(p.vel.x, p.vel.z);
  return { v, drift: Math.abs(Math.atan2(vS, p.speed)) * 180 / Math.PI, radius: v / Math.max(Math.abs(p.angVel.y), 1e-6) };
};
const checks = [];
const expect = (name, value, lo, hi) => checks.push([name, value, lo, hi, value >= lo && value <= hi]);

run(2, 0, 0);
expect('settles at rest (m/s)', state().v, 0, 0.05);
run(15, 1, 0);
expect('top speed (m/s)', state().v, 13, 17);
run(8, 1, 0.3);
expect('gentle turn drift (deg)', state().drift, 0, 3);
run(6, 1, 0); run(8, 1, 1);
const hard = state();
expect('full-lock radius (m)', hard.radius, 15, 35);
expect('full-lock drift (deg)', hard.drift, 2, 10);
expect('full-lock lateral g', hard.v * hard.v / hard.radius / 9.81, 0.3, 0.75);
run(6, 0.35, 0); run(4, 0.35, 1);
expect('low-speed turn radius (m)', state().radius, 3, 12);

for (const [name, v, lo, hi, ok] of checks) console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${v.toFixed(2)} (${lo}..${hi})`);
if (checks.some((c) => !c[4])) process.exit(1);
