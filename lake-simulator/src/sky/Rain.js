// Falling rain: GPU-animated streaks in a 50 m box that tiles world space around the camera, so drops
// stay put while the camera moves. Streak length is the fall distance during a 1/40 s exposure.
import * as THREE from 'three/webgpu';
import { uniform, instanceIndex, hash, float, vec3, vec4, uv, positionGeometry, cameraPosition, normalize, cross, length, floor, max, abs, smoothstep } from 'three/tsl';
import { withPrev } from '../core/post.js';

const BOX = vec3(50, 24, 50), N = 20000;

export class Rain {
  constructor(sky) {
    const U = this.u = { amount: uniform(0), time: uniform(0), wind: uniform(new THREE.Vector2()), center: uniform(new THREE.Vector3()) };
    const i = float(instanceIndex).mul(4); // hash() takes integer seeds
    const vel = vec3(U.wind.x.mul(0.6), hash(i.add(3)).mul(-2).sub(7.5), U.wind.y.mul(0.6));
    const p = vec3(hash(i), hash(i.add(1)), hash(i.add(2))).mul(BOX).add(vel.mul(U.time)).sub(U.center).add(BOX.mul(0.5));
    const rel = p.sub(BOX.mul(floor(p.div(BOX)))).sub(BOX.mul(0.5)); // wrapped into the box around the camera
    const world = U.center.add(rel);
    const A = normalize(vel), S = normalize(cross(A, world.sub(cameraPosition)));
    const w = max(0.0015, length(world.sub(cameraPosition)).mul(0.0011)); // about a pixel wide at any distance
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
    m.positionNode = withPrev(world.add(A.mul(positionGeometry.y.mul(length(vel).div(40)))).add(S.mul(positionGeometry.x.mul(w))));
    const fade = smoothstep(25, 12, length(rel.xz)).mul(smoothstep(12, 7, abs(rel.y))).mul(U.amount);
    // drops refract the diffuse sky light: a little brighter than the overcast behind them
    m.colorNode = vec4(sky.overcastColor().mul(1.3), fade.mul(float(1).sub(abs(uv().x.mul(2).sub(1)))).mul(0.35));
    const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1));
    g.instanceCount = N;
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 11; // after the (transparent, depth-writing) water, which would otherwise paint over the drops
  }

  update(dt, amount, windDir, windSpeed, cameraPos) {
    const U = this.u;
    U.time.value += dt; U.amount.value = amount;
    U.wind.value.copy(windDir).multiplyScalar(windSpeed);
    U.center.value.copy(cameraPos);
    this.mesh.visible = amount > 0.01;
  }
}
