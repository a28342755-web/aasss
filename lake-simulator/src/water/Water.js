import * as THREE from 'three/webgpu';
import {
  Fn, uniform, uniformArray, attribute, positionWorld, positionView, cameraPosition, cameraNear, cameraFar,
  vec2, vec3, vec4, float, texture, uv, mix, smoothstep, saturate, clamp, max, min, dot, normalize, length, exp, pow,
  sin, cos, sqrt, log2, abs, Loop, fwidth, select, screenUV, varying, reflector,
  viewportSharedTexture, viewportDepthTexture, perspectiveDepthToViewZ, Discard,
} from 'three/tsl';
import { HULL } from '../boat/hull.js';
import { Waves, NWAVES, GRAV } from './waves.js';
import { SHORE } from '../world/config.js';
import { withPrev } from '../core/post.js';

// Camera-centred polar grid: spacing grows with distance so vertex density follows screen density.
function radialGrid(seg, rMax, minStep) {
  const radii = [];
  for (let r = minStep; r < rMax; r += Math.max(minStep, r * (2 * Math.PI / seg))) radii.push(r);
  radii.push(rMax);
  const pos = new Float32Array((1 + radii.length * seg) * 3);
  let k = 3;
  for (const r of radii) for (let i = 0; i < seg; i++, k += 3) { const a = (i / seg) * Math.PI * 2; pos[k] = r * Math.cos(a); pos[k + 2] = r * Math.sin(a); }
  const idx = [];
  for (let i = 0; i < seg; i++) idx.push(0, 1 + ((i + 1) % seg), 1 + i);
  for (let j = 0; j < radii.length - 1; j++) for (let i = 0; i < seg; i++) {
    const a = 1 + j * seg + i, b = 1 + j * seg + ((i + 1) % seg), c = a + seg, d = b + seg;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
  return g;
}

// Small tileable ripple field (capillary/short gravity waves) as a sum of periodic dispersive waves,
// rendered every frame. Stores slopes and squared slopes so mip-mapping preserves slope variance (LEAN).
class RippleCascade {
  constructor(tile, nMin, nMax, count, windAngle, seed, res = 256) {
    this.tile = tile;
    this.rt = new THREE.RenderTarget(res, res, {
      type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping,
    });
    this.rt.texture.anisotropy = 8;
    let s = seed;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const waves = [], seen = new Set();
    while (waves.length < count) {
      const n = nMin * Math.pow(nMax / nMin, rnd());
      const a = windAngle + (rnd() - 0.5) * 2.4 + (rnd() < 0.15 ? Math.PI : 0); // mostly downwind, some cross/back waves
      const nx = Math.round(n * Math.cos(a)), nz = Math.round(n * Math.sin(a));
      if ((nx === 0 && nz === 0) || seen.has(nx + ',' + nz)) continue;
      seen.add(nx + ',' + nz);
      const k = (2 * Math.PI * Math.hypot(nx, nz)) / tile;
      waves.push(new THREE.Vector4(nx, nz, Math.sqrt(GRAV * k + 7.28e-5 * k * k * k), rnd() * Math.PI * 2));
    }
    this.time = uniform(0);
    const arr = uniformArray(waves, 'vec4');
    const amp = Math.sqrt(2 / count); // unit total slope variance; scaled at sampling time
    const mat = new THREE.MeshBasicNodeMaterial();
    mat.fragmentNode = Fn(() => {
      const p = uv().mul(Math.PI * 2);
      const sx = float(0).toVar(), sz = float(0).toVar();
      Loop(count, ({ i }) => {
        const w = arr.element(i);
        const c = cos(dot(w.xy, p).sub(w.z.mul(this.time)).add(w.w)).mul(amp).div(length(w.xy));
        sx.addAssign(w.x.mul(c)); sz.addAssign(w.y.mul(c));
      });
      return vec4(sx, sz, sx.mul(sx), sz.mul(sz));
    })();
    this.quad = new THREE.QuadMesh(mat);
  }

  render(renderer, t) {
    this.time.value = t;
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(this.rt);
    this.quad.render(renderer);
    renderer.setRenderTarget(prev);
  }
}

const _m = new THREE.Matrix4(), _pl = new THREE.Plane(), _c = new THREE.Vector4(), _q = new THREE.Vector4();
const _up = new THREE.Vector3(0, 1, 0), _o = new THREE.Vector3();

export class Water {
  constructor({ sky, sunColor, cloudShadow, sunShadow, sdfTex, noiseTex, data, windDir, wake, reflectionScale = 0.5 }) {
    this.data = data;
    const windAngle = Math.atan2(windDir.y, windDir.x);
    this.waves = new Waves(windAngle);
    this.cascades = [new RippleCascade(9.7, 3, 42, 48, windAngle, 11), new RippleCascade(2.3, 5, 56, 48, windAngle, 29)];
    this.time = 0;
    const U = this.u = {
      time: uniform(0), centre: uniform(new THREE.Vector2()), chop: uniform(1), wind: uniform(3),
      windDir: uniform(windDir.clone()),
      ripple: uniform(new THREE.Vector2(0.05, 0.04)), // per-cascade slope std-dev scale
      absorb: uniform(new THREE.Vector3(0.36, 0.085, 0.075)), scatter: uniform(new THREE.Color(0.0007, 0.0052, 0.0058)),
      foamAmt: uniform(1), rain: uniform(0),
      boatInv: uniform(new THREE.Matrix4().makeTranslation(0, -1e5, 0)),
      debug: uniform(0),
    };
    const WA = uniformArray(this.waves.gpuA, 'vec4'), WB = uniformArray(this.waves.gpuB, 'vec4');
    const sdfAt = (p) => texture(sdfTex, p.div(SHORE.size).add(0.5)).x;
    // boat wake simulation (height, velocity, foam) on a boat-centred grid
    this.wakeTex = texture(wake.texture);
    const wakeUV = (p) => p.sub(wake.origin).div(wake.size);
    const wakeFade = (q) => smoothstep(0, 0.06, min(min(q.x, q.y), min(float(1).sub(q.x), float(1).sub(q.y))));
    this.wake = wake;
    const noise = (p) => texture(noiseTex, p);

    const geo = radialGrid(320, 26000, 0.12);
    const mat = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: true });

    // ---- vertex: Gerstner displacement with per-wave LOD fade by grid spacing and shore attenuation
    const P0 = attribute('position', 'vec3'); // raw grid vertex (positionLocal gets replaced by positionNode)
    const rest = P0.xz.add(U.centre);
    const vRest = varying(rest, 'vRest');
    mat.positionNode = withPrev(Fn(() => {
      const r = length(P0.xz);
      const spacing = max(0.12, r.mul((2 * Math.PI) / 320));
      const sdf = sdfAt(rest);
      const d = vec3(0).toVar();
      Loop(NWAVES, ({ i }) => {
        const a = WA.element(i), b = WB.element(i);
        const att = smoothstep(0, max(3, b.w.mul(0.6)), sdf).mul(smoothstep(2.5, 5, b.w.div(spacing)));
        const th = a.z.mul(dot(a.xy, rest)).sub(a.w.mul(U.time)).add(b.y);
        const c = cos(th).mul(b.z).mul(att);
        d.addAssign(vec3(a.x.mul(c), sin(th).mul(b.x).mul(att), a.y.mul(c)));
      });
      // small waves lapping onto the shore
      const lap = sin(sdf.mul(1.7).add(U.time.mul(2.3)).add(noise(rest.mul(1 / 90)).x.mul(6))).mul(0.025).add(0.012)
        .mul(smoothstep(28, 4, sdf)).mul(smoothstep(-0.5, 1.5, sdf)).mul(mix(0.5, 2.5, saturate(U.wind.div(10))));
      const wq = wakeUV(rest);
      const wh = this.wakeTex.sample(wq).level(0).x.mul(wakeFade(wq));
      return vec3(rest.x.add(d.x), d.y.add(lap).add(wh), rest.y.add(d.z));
    })());

    // ---- reflection: planar mirror of the whole scene, half resolution, mip-mapped for rough water
    this.reflection = reflector({ resolutionScale: reflectionScale, generateMipmaps: true, bounces: false });
    this.reflection.target.rotation.x = -Math.PI / 2;
    const refl = this.reflection;
    // the reversed-depth pass uses a float depth buffer; the copy target must match
    this._depthTex = new THREE.DepthTexture(1, 1);
    this._depthTex.type = THREE.FloatType;

    mat.colorNode = Fn(() => {
      // no water inside the hull: cut the surface by the boat's planform (same shape as hull.js)
      const bp = U.boatInv.mul(vec4(positionWorld, 1)).xyz;
      const bt = bp.z.sub(HULL.transomZ).div(HULL.length);
      const bhb = sqrt(max(float(1).sub(pow(max(bt.sub(0.38), 0).div(0.62), 2.1)), 0)).mul(1.04 * 0.96);
      Discard(bt.greaterThan(0.004).and(bt.lessThan(0.995)).and(abs(bp.x).lessThan(bhb)).and(bp.y.lessThan(0.75)));
      const p = vRest;
      const toCam = cameraPosition.sub(positionWorld);
      const dist = length(toCam);
      const V = toCam.div(dist);
      const L = sky.u.sunDir;
      const sdf = sdfAt(p);
      const fw = max(length(fwidth(p)), 0.002);

      // Gerstner slopes per pixel; waves smaller than a few pixels become roughness instead (no aliasing)
      const sx = float(0).toVar(), sz = float(0).toVar(), J = float(0).toVar(), lost = float(0).toVar(), hgt = float(0).toVar();
      Loop(NWAVES, ({ i }) => {
        const a = WA.element(i), b = WB.element(i);
        const A = b.x.mul(smoothstep(0, max(3, b.w.mul(0.6)), sdf));
        const fade = smoothstep(1.5, 5, b.w.div(fw));
        const th = a.z.mul(dot(a.xy, p)).sub(a.w.mul(U.time)).add(b.y);
        const ka = a.z.mul(A);
        const c = cos(th).mul(ka).mul(fade), s = sin(th);
        sx.addAssign(a.x.mul(c)); sz.addAssign(a.y.mul(c));
        J.addAssign(s.mul(ka).mul(U.chop).mul(fade));
        hgt.addAssign(s.mul(A));
        lost.addAssign(ka.mul(ka).mul(0.5).mul(float(1).sub(fade)));
      });

      // wind gusts ("cat's paws") drift across the lake and modulate the ripples; sheltered shores are calmer
      const gustN = noise(p.mul(1 / 380).sub(U.windDir.mul(U.time.mul(0.012)))).x.add(noise(p.mul(1 / 97).sub(U.windDir.mul(U.time.mul(0.03)))).y.mul(0.35));
      const gust = mix(0.25, 1.45, smoothstep(0.42, 0.78, gustN)).mul(mix(0.45, 1, smoothstep(5, 120, sdf)));
      const k1 = U.ripple.x.mul(gust), k2 = U.ripple.y.mul(gust);
      const c0 = this.cascades[0], c1 = this.cascades[1];
      const r1 = texture(c0.rt.texture, p.div(c0.tile)), r2 = texture(c1.rt.texture, p.div(c1.tile).add(vec2(0.37, 0.61)));
      const dSlope = r1.xy.mul(k1).add(r2.xy.mul(k2));
      const dVar = max(r1.z.sub(r1.x.mul(r1.x)).add(r1.w.sub(r1.y.mul(r1.y))), 0).mul(k1.mul(k1))
        .add(max(r2.z.sub(r2.x.mul(r2.x)).add(r2.w.sub(r2.y.mul(r2.y))), 0).mul(k2.mul(k2)));

      // rain: expanding ring ripples in a jittered cell grid
      const rainSlope = vec2(0).toVar();
      const rainNear = smoothstep(60, 10, dist); // resolved rings near the camera, their slope variance farther out
      const rp = p.mul(2.2);
      for (let l = 0; l < 2; l++) {
        const q = rp.add(l * 0.5).mul(1 + l * 0.37);
        const cell = q.floor(), f = q.fract();
        const hsh = noise(cell.mul(1 / 64.0).add(l * 0.31)).zw;
        const tt = U.time.mul(1.3).add(hsh.x.mul(7)).fract();
        const dv = f.sub(hsh.mul(0.6).add(0.2));
        const rr = length(dv);
        const ring = sin(rr.sub(tt.mul(0.45)).mul(60)).mul(smoothstep(0.08, 0, abs(rr.sub(tt.mul(0.45)))) ).mul(float(1).sub(tt));
        rainSlope.addAssign(dv.div(max(rr, 1e-3)).mul(ring).mul(0.35).mul(U.rain).mul(rainNear));
      }

      // wake: slopes from the simulated height field, plus its foam
      const wq = wakeUV(p), wf = wakeFade(wq);
      const e = 1 / 512;
      const wakeSlope = vec2(
        this.wakeTex.sample(wq.add(vec2(e, 0))).x.sub(this.wakeTex.sample(wq.sub(vec2(e, 0))).x),
        this.wakeTex.sample(wq.add(vec2(0, e))).x.sub(this.wakeTex.sample(wq.sub(vec2(0, e))).x),
      ).div(2 * wake.size / 512).mul(wf);
      const wakeFoam = this.wakeTex.sample(wq).z.mul(wf);
      const slope = vec2(sx, sz).div(max(float(1).sub(J), 0.25)).add(dSlope).add(rainSlope).add(wakeSlope);
      const N = normalize(vec3(slope.x.negate(), 1, slope.y.negate()));
      const variance = dVar.add(lost).add(0.00012).add(U.rain.mul(float(0.03).sub(rainNear.mul(0.026))));

      // ---- Fresnel (water n=1.333)
      const NdV = saturate(dot(N, V)).max(0.02);
      const F = float(0.02).add(float(0.98).mul(pow(float(1).sub(NdV), 5))).toVar();

      // ---- reflection: distortion + vertical smear along the view (anisotropic glitter streaks)
      const sigma = sqrt(variance);
      const rUV = screenUV.flipX().add(vec2(slope.x, slope.y).mul(0.22).div(max(dist.mul(0.004), 1)).clamp(-0.06, 0.06)).toVar();
      const lod = log2(float(1).add(variance.mul(1400))).clamp(0, 6);
      const streak = sigma.mul(0.35).min(0.12);
      const R = vec3(0).toVar();
      for (const o of [-1.5, -0.5, 0.5, 1.5]) R.addAssign(refl.sample(rUV.add(vec2(0, streak.mul(o * 0.33)))).level(lod).rgb);
      R.mulAssign(0.25);

      // ---- refraction + absorption through the water column
      const rOff = slope.mul(0.03).div(max(dist.mul(0.02), 1));
      const zW = positionView.z;
      const sceneDepth = (q) => perspectiveDepthToViewZ(viewportDepthTexture(q, null, this._depthTex).x, cameraNear, cameraFar);
      const uvA = screenUV.add(rOff);
      const zA = sceneDepth(uvA);
      const useA = zA.lessThan(zW);
      const uvR = select(useA, uvA, screenUV);
      const zB = select(useA, zA, sceneDepth(screenUV));
      const path = max(zW.sub(zB), 0).mul(dist.div(max(zW.negate(), 1e-3)));
      const vert = path.mul(V.y.max(0.15));
      const Tr = exp(U.absorb.mul(path.add(vert)).negate());
      const sunUp = max(L.y, 0);
      const cloud = cloudShadow(positionWorld).mul(sunShadow(positionWorld));
      const down = vec3(sunColor).mul(sunUp).mul(cloud).mul(0.55).add(vec3(sky.u.zenith).mul(2.2));
      const deep = down.mul(U.scatter);
      const bottom = viewportSharedTexture(uvR).rgb;
      const refr = bottom.mul(Tr).add(deep.mul(float(1).sub(Tr)));

      // ---- sun glint: Beckmann lobe with the filtered slope variance (+ sun disk size)
      const H = normalize(L.add(V));
      const NdH = max(dot(N, H), 1e-3), NdL = dot(N, L);
      const v2 = variance.add(3e-5);
      const c2 = NdH.mul(NdH);
      const D = exp(float(1).sub(c2).div(c2.mul(v2)).negate()).div(c2.mul(c2).mul(v2).mul(Math.PI));
      const Fs = float(0.02).add(float(0.98).mul(pow(float(1).sub(saturate(dot(V, H))), 5)));
      const G = float(1).div(float(1).add(v2.mul(4)));
      const spec = vec3(sunColor).mul(cloud).mul(Fs.mul(D).mul(G).div(NdV.mul(4)).min(4000)).mul(smoothstep(-0.02, 0.05, NdL));

      // ---- subsurface glow in backlit wave crests
      const back = pow(saturate(dot(V.negate().xz.normalize(), L.xz.normalize())), 3).mul(saturate(hgt.mul(4).add(0.2)));
      const sss = vec3(sunColor).mul(cloud).mul(vec3(0.004, 0.03, 0.026)).mul(back).mul(sunUp.mul(4).min(1)).mul(float(1).sub(F));

      // ---- foam: shoreline band + whitecaps on steep crests in strong wind
      const fn = noise(p.mul(1 / 6.5).add(U.windDir.mul(U.time.mul(0.05)))).z.add(noise(p.mul(1 / 1.9)).z.mul(0.5));
      const shoreFoam = smoothstep(3.5, 0.3, sdf.add(fn.mul(2.2))).mul(smoothstep(-0.3, 0.2, sdf)).mul(mix(0.06, 1, smoothstep(2.5, 10, U.wind))); // calm water laps without breaking
      const whitecap = smoothstep(0.5, 0.78, J.add(fn.mul(0.25))).mul(smoothstep(7, 12, U.wind));
      const foam = saturate(shoreFoam.add(whitecap)).mul(U.foamAmt).mul(smoothstep(0.9, 1.3, fn.mul(1.4).add(shoreFoam.mul(0.4)))).toVar();
      // wake foam: dense near the boat, breaking up into lacy streaks as it decays. Churned whitewater is never
      // uniformly white: turbulent clots on top, a turquoise body of sub-surface bubbles around them
      const lace = noise(p.mul(1 / 4.3)).x.mul(0.55).add(noise(p.mul(1 / 1.3)).y.mul(0.3)).add(noise(p.mul(1 / 0.37)).w.mul(0.25));
      const churn = noise(p.mul(1 / 0.9).add(U.time.mul(0.35))).y.mul(0.6).add(noise(p.mul(1 / 0.28)).x.mul(0.4));
      foam.assign(max(foam, smoothstep(lace.mul(0.8).add(0.05), lace.mul(0.8).add(0.3), wakeFoam).mul(mix(0.3, 1, churn.mul(churn)))));
      const foamCol = vec3(sunColor).mul(cloud).mul(sunUp).mul(0.85 / Math.PI).add(vec3(sky.u.zenith).mul(2.4));

      const col = mix(mix(refr.add(sss), R, F).add(spec), foamCol.mul(vec3(0.3, 0.5, 0.48)), smoothstep(0.2, 0.75, wakeFoam).mul(0.55)); // bubbles only where churned hard; thin remnants are surface lace
      const wdbg = this.wakeTex.sample(wq);
      return select(U.debug.greaterThan(0.5), vec4(wdbg.x.mul(8).add(0.5), wdbg.z, wdbg.x.mul(-8).add(0.5), 1), vec4(mix(col, foamCol, foam), 1));
    })();

    this.material = mat;
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
    this.mesh.add(this.reflection.target);
  }

  // three's reflector derives its oblique near plane from a standard-depth projection. With a reversed
  // depth buffer, convert to standard, apply the clip plane (y = 0), and convert back.
  fixReflectionProjection(vcam, mainCam) {
    const m = _m.copy(mainCam.projectionMatrix), e = m.elements;
    const flip = () => { for (const j of [2, 6, 10, 14]) e[j] = e[j + 1] - e[j]; }; // reversed <-> standard (row3 = row4 - row3)
    flip();
    e[8] *= -1; e[12] *= -1; // mirrored view offset, as the reflector does
    _pl.setFromNormalAndCoplanarPoint(_up, _o).applyMatrix4(vcam.matrixWorldInverse);
    _c.set(_pl.normal.x, _pl.normal.y, _pl.normal.z, _pl.constant);
    _q.set((Math.sign(_c.x) + e[8]) / e[0], (Math.sign(_c.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    _c.multiplyScalar(1 / _c.dot(_q));
    e[2] = _c.x; e[6] = _c.y; e[10] = _c.z; e[14] = _c.w;
    flip();
    vcam.projectionMatrix.copy(m);
    vcam.projectionMatrixInverse.copy(m).invert();
  }

  setBoat(matrixWorld) { this.u.boatInv.value.copy(matrixWorld).invert(); }

  isReflectionCamera(cam, mainCam) { return cam === this.reflection.reflector.getVirtualCamera(mainCam); }

  setWind(U) {
    this.waves.setWind(U);
    this.u.wind.value = U;
    this.u.chop.value = this.waves.chop;
    const v = 0.0006 + 0.0034 * Math.min(U, 16); // ripple slope variance (Cox-Munk-like, lake scale)
    this.u.ripple.value.set(Math.sqrt(v * 0.6), Math.sqrt(v * 0.4));
  }

  update(dt, camera, renderer) {
    this.wakeTex.value = this.wake.texture;
    this.time += dt;
    this.u.time.value = this.time;
    this.u.centre.value.set(camera.position.x, camera.position.z);
    if (renderer) for (const c of this.cascades) c.render(renderer, this.time);
  }

  // CPU surface height for buoyancy (same waves and shore damping as the shader).
  heightAt(x, z) {
    return this.waves.heightAt(x, z, this.time, this.data.shoreDistance(x, z));
  }
}
