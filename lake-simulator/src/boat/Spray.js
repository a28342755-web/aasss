// Boat spray as GPU particles. 30 times a second the CPU records the emitters (spray root at each chine,
// the propeller, slam bursts) into a small history texture. Each particle's flight is evaluated in the vertex
// shader from its birth record: ballistic with air drag toward the wind, ending where it falls back into the
// lake. Droplets are drawn as shutter-length streaks, fine mist as soft expanding puffs.
import * as THREE from 'three/webgpu';
import {
  uniform, instanceIndex, hash, float, int, uint, ivec2, vec3, vec4, uv, textureLoad, texture, positionGeometry, positionWorld,
  cameraPosition, normalize, cross, length, exp, max, min, mix, smoothstep, select, dot, pow, mod, sqrt, clamp,
} from 'three/tsl';
import { withPrev } from '../core/post.js';
import { HULL } from './hull.js';

const HZ = 30, SLOTS = 64, LIFE = 60; // record rate, history length, ticks one particle slot spans (2 s)
const PER_CHINE = 80, PER_PROP = 48, PER = PER_CHINE * 2 + PER_PROP, N = LIFE * PER;
const ROWS = 6; // chine L, chine R, prop: xyz + intensity; boat velocity + burst; side axis; carve L/R
const ss = THREE.MathUtils.smoothstep;

export class Spray {
  constructor(sky, sunAt) {
    this.data = new Float32Array(SLOTS * ROWS * 4);
    const tex = this.tex = new THREE.DataTexture(this.data, SLOTS, ROWS, THREE.RGBAFormat, THREE.FloatType);
    tex.minFilter = tex.magFilter = THREE.NearestFilter; // read with textureLoad only
    tex.needsUpdate = true;
    const U = this.u = { tick: uniform(0), frac: uniform(0), wind: uniform(new THREE.Vector3()) };
    this.tick = SLOTS; this.acc = 0; this.prevVy = 0; this.slam = 0;
    this._v = [0, 1, 2].map(() => new THREE.Vector3());

    const T = U.tick, g = float(instanceIndex.mod(LIFE)), m = instanceIndex.div(LIFE);
    const b = T.sub(mod(T.sub(g).add(LIFE * 4), LIFE)); // latest birth tick of this particle slot
    const age = T.sub(b).add(U.frac).div(HZ);
    const col = int(mod(b, SLOTS));
    const rec = (row) => textureLoad(texture(tex), ivec2(col, row));
    const seed = instanceIndex.add(uint(mod(b, 1024)).mul(N)).mul(16); // integer seeds: hash() needs exact uints
    const r = (k) => hash(seed.add(k)); // 0 kind, 1-4 velocity, 5-6 position, 7 drag, 8 alive, 9 size, 10 life, 11 puff

    const isProp = m.greaterThanEqual(PER_CHINE * 2), isR = m.greaterThanEqual(PER_CHINE).and(isProp.not());
    const emit = select(isProp, rec(2), select(isR, rec(1), rec(0)));
    const vel = rec(3), side = rec(4).xyz, burst = vel.w;
    const up = vec3(0, 1, 0), fwd = normalize(cross(side, up));
    const spd = length(vel.xz);
    // three kinds: coherent sheet fragments (the white fan), scattered droplets, and a faint mist
    const mist = r(0).lessThan(select(isProp, 0.3, 0.12)), sheet = mist.not().and(r(0).lessThan(select(isProp, 0.65, 0.62)));
    const spread = select(sheet, 0.35, 1);
    const ro = r(2).sub(0.5).mul(spread).add(0.5), ru = r(3).sub(0.5).mul(spread).add(0.5);
    // chine sheet: leaves with part of the hull's speed, thrown outward and up harder the faster the hull runs
    const out = side.mul(select(isR, 1, -1)), carve = select(isR, rec(5).y, rec(5).x);
    const vChine = vel.xyz.mul(r(1).mul(0.45).add(0.3))
      .add(out.mul(ro.mul(spd.mul(0.22).add(1.6)).add(1.1).mul(burst.mul(0.7).add(1))))
      .add(up.mul(ru.mul(spd.mul(0.15).add(1.2)).add(0.5).mul(burst.mul(0.6).add(1))))
      .add(fwd.mul(r(4).sub(0.5).mul(spread.mul(1.2))))
      .add(out.mul(ro.add(0.5)).add(up.mul(ru.mul(0.7))).mul(carve.mul(1.2))); // skidding through a turn throws a wall outward
    // propeller: a rooster tail kicked up and back, spreading sideways
    const vProp = vel.xyz.mul(r(1).mul(0.4).add(0.35)).sub(fwd.mul(ro.mul(2).add(0.8)))
      .add(up.mul(ru.mul(spd.mul(0.18).add(1.5)).add(0.8))).add(side.mul(r(4).sub(0.5).mul(spread.mul(2.2))));
    const v0 = select(isProp, vProp, vChine);
    const p0 = emit.xyz.add(fwd.mul(select(isProp, r(5).mul(0.6), r(5).mul(0.9).sub(0.6)))).add(out.mul(select(isProp, 0, r(6).mul(0.12))));
    // linear drag toward the moving air: v(t) = vt + (v0 - vt) e^-kt, vt = terminal fall + wind
    const k = select(mist, r(7).mul(3).add(5), r(7).mul(1.4).add(1.6));
    const vt = vec3(0, float(-9.81).div(k), 0).add(U.wind);
    const e = exp(k.negate().mul(age));
    const world = p0.add(vt.mul(age)).add(v0.sub(vt).mul(float(1).sub(e).div(k)));
    const vNow = vt.add(v0.sub(vt).mul(e));

    const life = select(mist, r(10).mul(0.7).add(0.5), float(1.95));
    const alive = r(8).lessThan(emit.w).and(age.lessThan(life)).and(world.y.greaterThan(emit.y.sub(0.03)));
    // sizes in metres, kept at least a pixel wide; drops and fragments stretch over the shutter, mist puffs expand
    const dist = length(world.sub(cameraPosition));
    const px = dist.mul(0.0011);
    const trueW = select(sheet, r(9).mul(0.05).add(0.04), r(9).mul(0.02).add(0.012));
    const wd = max(trueW, px);
    const len = select(sheet, max(r(11).mul(0.15).add(0.1), length(vNow).div(60)), max(length(vNow).div(120), wd));
    const puff = mix(0.1, r(11).mul(0.4).add(0.3), sqrt(min(age.div(life), 1)));
    const w = select(mist, puff, wd), h = select(mist, puff, len);
    const A = select(mist, vec3(0, 1, 0), normalize(vNow)), S = normalize(cross(A, world.sub(cameraPosition)));
    const A2 = select(mist, normalize(cross(world.sub(cameraPosition), S)), A); // puffs face the camera
    const pos = world.add(S.mul(positionGeometry.x.mul(w))).add(A2.mul(positionGeometry.y.mul(h))).mul(select(alive, 1, 0));
    // energy-conserving thinning for sub-pixel widths and long streaks
    const dropA = pow(trueW.div(wd), 2).mul(wd.div(len)).mul(0.85);
    const sheetA = trueW.div(wd).mul(0.5).mul(smoothstep(life, life.mul(0.6), age));
    const mistA = pow(float(1).sub(age.div(life)), 2).mul(smoothstep(0, 0.06, age)).mul(0.07);
    const alpha = select(mist, mistA, select(sheet, sheetA, dropA)).toVarying();

    const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
    mat.positionNode = withPrev(pos);
    // water droplets scatter strongly forward: spray glows against the sun, stays soft white with it behind you
    const L = sky.u.lightDir, cosT = dot(normalize(positionWorld.sub(cameraPosition)), L);
    const hg = min(float(0.51).div(pow(float(1.49).sub(cosT.mul(1.4)), 1.5)), 6); // 4pi * Henyey-Greenstein, g = 0.7
    const light = sunAt(positionWorld).mul(hg.mul(0.45).add(0.55).div(Math.PI)).add(vec3(sky.u.zenith).mul(2.4));
    const d = length(uv().mul(2).sub(1));
    mat.colorNode = vec4(light, alpha.mul(pow(clamp(float(1).sub(d.mul(d)), 0, 1), 2)));

    const geo = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1));
    geo.instanceCount = N;
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 11; // after the depth-writing water
  }

  update(dt, phys, waterHeight, windDir, windSpeed) {
    this.u.wind.value.set(windDir.x * windSpeed, 0, windDir.y * windSpeed);
    // slams: the hull thrown upward by a wave, strongest since the last record
    const ay = (phys.vel.y - this.prevVy) / Math.max(dt, 1e-3);
    this.prevVy = phys.vel.y; this.slam = Math.max(this.slam, ay);
    this.acc += dt;
    while (this.acc >= 1 / HZ) { this.acc -= 1 / HZ; this._record(phys, waterHeight); this.tick++; this.slam = 0; }
    this.u.tick.value = this.tick - 1;
    this.u.frac.value = this.acc * HZ;
  }

  _record(p, waterHeight) {
    const [a, side, fw] = this._v, q = p.quat;
    side.set(1, 0, 0).applyQuaternion(q); fw.set(0, 0, 1).applyQuaternion(q);
    const vF = p.vel.dot(fw), vS = p.vel.dot(side);
    // spray root: the stagnation line at the forward end of the wetted bottom
    let root = -1;
    for (let i = p.stations.length - 1; i >= 0; i--) if (p.wetness[i] > 0.02) { root = i; break; }
    const base = root < 0 ? 0 : ss(vF, 3.5, 11) * 0.6;
    const burst = root < 0 ? 0 : ss(this.slam, 6, 20);
    const o = (this.tick % SLOTS) * 4, row = (r) => o + r * SLOTS * 4, D = this.data;
    const put = (r, x, y, z, w) => { const i = row(r); D[i] = x; D[i + 1] = y; D[i + 2] = z; D[i + 3] = w; };
    const st = p.stations[Math.max(root, 0)];
    const carve = [-vS, vS].map((lat) => (root < 0 ? 0 : Math.max(lat, 0) * ss(vF, 3, 8))); // the chine leading a sideways skid
    for (const [r, sgn] of [[0, -1], [1, 1]]) {
      p.toWorld(a.set(sgn * st.chine, st.keel + st.chine * Math.tan(st.deadrise) * 0.6, st.z + 0.1), a);
      put(r, a.x, waterHeight(a.x, a.z), a.z, Math.min(1, base + carve[r] * 0.3 + burst));
    }
    p.toWorld(a.set(0, -0.55, HULL.transomZ - 0.55), a);
    const prop = p.propDepth < -0.15 ? 0 : Math.min(1, Math.abs(p.throttle) * (0.12 + 0.88 * ss(vF, 5, 16)) * (p.propDepth < 0.12 ? 1.5 : 1));
    put(2, a.x, waterHeight(a.x, a.z), a.z, prop);
    put(3, p.vel.x, p.vel.y, p.vel.z, burst);
    put(4, side.x, side.y, side.z, 0);
    put(5, carve[0], carve[1], 0, 0);
    this.tex.needsUpdate = true;
  }
}

