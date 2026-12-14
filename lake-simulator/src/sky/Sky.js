import * as THREE from 'three/webgpu';
import {
  Fn, uniform, vec2, vec3, vec4, float, int, uv, texture, mix, smoothstep, clamp, saturate, abs, max, min, exp, sqrt,
  dot, normalize, length, pow, sin, cos, atan, asin, floor, fract, sign, Loop, If, Break, select, positionWorldDirection,
  cameraPosition, positionWorld, output, hash, mx_noise_float,
} from 'three/tsl';

// Physical constants (meters). Lake surface sits at 900 m above sea level.
const RE = 6360e3, RA = 6460e3, LAKE_ALT = 900;
const BETA_R = [5.802e-6, 13.558e-6, 33.1e-6];
const BETA_M = 3.996e-6, BETA_M_EXT = 4.44e-6;
const BETA_O = [0.65e-6, 1.881e-6, 0.085e-6];
const HR = 8000, HM = 1200;
export const SUN_E = 22; // sun irradiance scale (scene units)

// ---------- CPU side: sun/moon transmittance for light colours ----------
function rayLen(alt, mu) { // distance to top of atmosphere from altitude alt with cos zenith mu
  const r = RE + alt, b = r * mu, c = r * r - RA * RA;
  return -b + Math.sqrt(Math.max(0, b * b - c));
}
export function transmittanceCPU(alt, dirY) {
  const mu = dirY;
  // below the geometric horizon: let the light fade through the planet limb smoothly
  const r = RE + alt;
  const muHorizon = -Math.sqrt(Math.max(0, 1 - (RE / r) ** 2));
  if (mu < muHorizon - 0.02) return [0, 0, 0];
  const muC = Math.max(mu, muHorizon + 1e-4);
  const L = rayLen(alt, muC), n = 48, ds = L / n;
  let oR = 0, oM = 0, oO = 0;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) * ds;
    const h = Math.sqrt(r * r + t * t + 2 * r * t * muC) - RE;
    oR += Math.exp(-h / HR) * ds; oM += Math.exp(-h / HM) * ds; oO += Math.max(0, 1 - Math.abs(h - 25000) / 15000) * ds;
  }
  const fade = mu < muHorizon ? Math.max(0, 1 + (mu - muHorizon) / 0.02) : 1;
  return [0, 1, 2].map((c) => Math.exp(-(BETA_R[c] * oR + BETA_M_EXT * oM + BETA_O[c] * oO)) * fade);
}

// ---------- GPU side ----------
const raySphere = Fn(([ro, rd, rad]) => { // far intersection distance (ro relative to planet centre)
  const b = dot(ro, rd), c = dot(ro, ro).sub(rad.mul(rad));
  const d = b.mul(b).sub(c);
  return select(d.lessThan(0), float(-1), b.negate().add(sqrt(max(d, 0))));
});
const raySphereNear = Fn(([ro, rd, rad]) => {
  const b = dot(ro, rd), c = dot(ro, ro).sub(rad.mul(rad));
  const d = b.mul(b).sub(c);
  return select(d.lessThan(0), float(-1), b.negate().sub(sqrt(max(d, 0))));
});

export const dirToLutUV = Fn(([d]) => {
  const az = atan(d.x, d.z).div(Math.PI * 2).add(0.5);
  const el = asin(clamp(d.y, -1, 1));
  const v = sign(el).mul(sqrt(abs(el).div(Math.PI / 2))).mul(0.5).add(0.5);
  return vec2(az, v);
});
const lutUVToDir = Fn(([p]) => {
  const az = p.x.sub(0.5).mul(Math.PI * 2);
  const s = p.y.mul(2).sub(1);
  const el = s.mul(abs(s)).mul(Math.PI / 2);
  return vec3(sin(az).mul(cos(el)), sin(el), cos(az).mul(cos(el)));
});

const phaseR = (mu) => mu.mul(mu).add(1).mul(3 / (16 * Math.PI));
const phaseHG = (mu, g) => {
  const g2 = g * g;
  return float(1 - g2).div(float(1 + g2).sub(mu.mul(2 * g)).pow(1.5)).mul(1 / (4 * Math.PI));
};

export class Sky {
  constructor(noiseTex) {
    this.noiseTex = noiseTex;
    this.u = {
      sunDir: uniform(new THREE.Vector3(0, 1, 0)),
      moonDir: uniform(new THREE.Vector3(0, -1, 0)),
      lightDir: uniform(new THREE.Vector3(0, 1, 0)),   // dominant light used by the LUT (sun, or moon at night)
      lightE: uniform(SUN_E),
      sunColor: uniform(new THREE.Color(1, 1, 1)),     // transmitted sun irradiance at the lake
      moonColor: uniform(new THREE.Color(0, 0, 0)),
      haze: uniform(1),                                // aerosol multiplier
      coverage: uniform(0.35),
      cloudDensity: uniform(1),
      cloudLow: uniform(1500), cloudHigh: uniform(2700),
      cloudDark: uniform(0),                           // storm darkening
      cirrus: uniform(0.5),
      cloudOffset: uniform(new THREE.Vector2()),
      fogDensity: uniform(0),                          // ground fog extinction (1/m)
      fogHeight: uniform(80),
      night: uniform(0),
      starRot: uniform(0),
      time: uniform(0),
      lightning: uniform(0),
      zenith: uniform(new THREE.Color(0.2, 0.4, 0.8)), // sampled sky colours for cheap ambient terms
      horizon: uniform(new THREE.Color(0.6, 0.7, 0.8)),
      sunDisk: uniform(1), // 0 while rendering the water reflection (the water draws its own sun glint)
    };
    this.lutRT = new THREE.RenderTarget(256, 128, { type: THREE.HalfFloatType, depthBuffer: false });
    const t = this.lutRT.texture;
    t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
    t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false;
    const mat = new THREE.MeshBasicNodeMaterial();
    mat.fragmentNode = this._lutNode();
    this.lutQuad = new THREE.QuadMesh(mat);
    this.lut = texture(t);
    this._last = new THREE.Vector4(9, 9, 9, 9);
  }

  sampleSky(dir) { return texture(this.lutRT.texture, dirToLutUV(dir)).rgb; }

  // Single scattering with ozone, plus a crude multiple-scattering floor.
  _lutNode() {
    const U = this.u;
    return Fn(() => {
      const d = lutUVToDir(uv()).toVar();
      const ro = vec3(0, RE + LAKE_ALT + 2, 0);
      const tTop = raySphere(ro, d, RA);
      const tGround = raySphereNear(ro, d, RE);
      const L = select(tGround.greaterThan(0), tGround, tTop).toVar();
      const N = 28;
      const mu = dot(d, U.lightDir);
      const pR = phaseR(mu), pM = phaseHG(mu, 0.8);
      const sumR = vec3(0).toVar(), sumM = vec3(0).toVar();
      const odR = float(0).toVar(), odM = float(0).toVar(), odO = float(0).toVar();
      const tPrev = float(0).toVar();
      Loop(N, ({ i }) => {
        // quadratic sample distribution: dense near the camera, sparse far away
        const s = float(i).add(0.5).div(N);
        const t = s.mul(s).mul(L);
        const ds = t.sub(tPrev).toVar(); tPrev.assign(t);
        const p = ro.add(d.mul(t));
        const h = length(p).sub(RE);
        const rR = exp(h.negate().div(HR)), rM = exp(h.negate().div(HM)).mul(U.haze);
        const rO = max(float(0), float(1).sub(abs(h.sub(25000)).div(15000)));
        odR.addAssign(rR.mul(ds)); odM.addAssign(rM.mul(ds)); odO.addAssign(rO.mul(ds));
        // light path to the sun
        const tl = raySphere(p, U.lightDir, RA);
        const lOD = vec3(0).toVar();
        const lR = float(0).toVar(), lM = float(0).toVar(), lO = float(0).toVar();
        const M = 6;
        Loop(M, ({ i: j }) => {
          const tj = float(j).add(0.5).div(M).mul(tl);
          const q = p.add(U.lightDir.mul(tj));
          const hq = length(q).sub(RE);
          lR.addAssign(exp(hq.negate().div(HR))); lM.addAssign(exp(hq.negate().div(HM)).mul(U.haze));
          lO.addAssign(max(float(0), float(1).sub(abs(hq.sub(25000)).div(15000))));
        });
        const lds = tl.div(M);
        // planet shadow: soft fade when the light path grazes the ground
        const shadow = select(raySphereNear(p, U.lightDir, RE).greaterThan(0), float(0), float(1));
        lOD.assign(vec3(...BETA_R).mul(odR.add(lR.mul(lds))).add(float(BETA_M_EXT).mul(odM.add(lM.mul(lds)))).add(vec3(...BETA_O).mul(odO.add(lO.mul(lds)))));
        const Tr = exp(lOD.negate()).mul(shadow);
        sumR.addAssign(Tr.mul(rR).mul(ds));
        sumM.addAssign(Tr.mul(rM).mul(ds));
      });
      const single = sumR.mul(vec3(...BETA_R)).mul(pR).add(sumM.mul(BETA_M).mul(pM));
      const ms = sumR.mul(vec3(...BETA_R)).add(sumM.mul(BETA_M)).mul(0.11 / (4 * Math.PI));
      return vec4(single.add(ms).mul(U.lightE), 1);
    })();
  }

  needsLUTUpdate() {
    const d = this.u.lightDir.value;
    const k = this.u.haze.value * 100 + this.u.lightE.value;
    if (Math.abs(d.x - this._last.x) + Math.abs(d.y - this._last.y) + Math.abs(d.z - this._last.z) + Math.abs(k - this._last.w) > 2e-4) {
      this._last.set(d.x, d.y, d.z, k);
      return true;
    }
    return false;
  }

  updateLUT(renderer) {
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(this.lutRT);
    this.lutQuad.render(renderer);
    renderer.setRenderTarget(prev);
  }

  // ---- clouds: ray-marched 2.5D layer driven by a tiling noise texture ----
  cloudDensityNode() {
    const U = this.u, N = this.noiseTex;
    return Fn(([p]) => {
      const xz = p.xz.add(U.cloudOffset);
      const w1 = texture(N, xz.div(14000)).x, w2 = texture(N, xz.div(5200).add(0.3)).y;
      const base = w1.mul(0.6).add(w2.mul(0.4));
      const cov = U.coverage;
      const shape = saturate(base.sub(float(1).sub(cov)).div(max(cov, 0.15)).mul(1.6));
      const hf = saturate(p.y.sub(U.cloudLow).div(U.cloudHigh.sub(U.cloudLow)));
      // rounded tops, flat-ish bases
      const prof = smoothstep(0, 0.12, hf).mul(smoothstep(1, 0.35, hf.sub(shape.mul(0.35))));
      const det = texture(N, xz.div(780).add(vec2(hf.mul(0.21), 0))).w.mul(0.65).add(texture(N, xz.div(260)).z.mul(0.35));
      const d = shape.mul(prof).sub(float(1).sub(det).mul(0.42).mul(float(1).sub(shape.mul(0.55))));
      return saturate(d.mul(2.2)).mul(U.cloudDensity);
    });
  }

  cloudsNode() {
    const U = this.u;
    const density = this.cloudDensityNode();
    return Fn(([ro, rd]) => {
      const col = vec3(0).toVar(), trans = float(1).toVar(); // in-scattered light, transmittance
      const dy = rd.y;
      const t0 = U.cloudLow.sub(ro.y).div(dy), t1 = U.cloudHigh.sub(ro.y).div(dy);
      const tin = max(min(t0, t1), 0), tout = min(max(t0, t1), 60000);
      If(tout.greaterThan(tin).and(abs(dy).greaterThan(0.005)), () => {
        const N = 22;
        const ds = tout.sub(tin).div(N);
        const jitter = hash(rd.x.mul(91373).add(rd.y.mul(35711)).add(rd.z.mul(17333)).add(1e5));
        const mu = dot(rd, U.sunDir);
        const phase = phaseHG(mu, 0.6).mul(0.7).add(phaseHG(mu, -0.25).mul(0.3));
        const sunL = vec3(U.sunColor).mul(SUN_E).add(vec3(U.moonColor).mul(SUN_E));
        const lightDir = select(U.sunDir.y.greaterThan(-0.05), U.sunDir, U.moonDir);
        const amb = mix(vec3(U.horizon), vec3(U.zenith), 0.5).mul(1.6).add(U.lightning.mul(6));
        Loop(N, ({ i }) => {
          If(trans.lessThan(0.02), () => { Break(); });
          const t = tin.add(ds.mul(float(i).add(jitter)));
          const p = ro.add(rd.mul(t));
          const dens = density(p);
          If(dens.greaterThan(0.002), () => {
            // light sampling toward the light: 3 taps
            const od = density(p.add(lightDir.mul(90))).mul(90)
              .add(density(p.add(lightDir.mul(300))).mul(210))
              .add(density(p.add(lightDir.mul(700))).mul(400));
            const sigma = float(0.0062);
            const Tl = exp(od.mul(sigma).negate());
            const powder = float(1).sub(exp(dens.mul(-6))).mul(0.65).add(0.35);
            const hf = saturate(p.y.sub(U.cloudLow).div(U.cloudHigh.sub(U.cloudLow)));
            const scat = sunL.mul(phase).mul(Tl).mul(powder).mul(4).add(amb.mul(hf.mul(0.65).add(0.35)));
            const ext = dens.mul(sigma).mul(ds);
            const Ts = exp(ext.negate());
            const lit = scat.mul(float(1).sub(U.cloudDark.mul(0.75)));
            col.addAssign(lit.mul(trans).mul(float(1).sub(Ts)));
            trans.mulAssign(Ts);
          });
        });
        // fade very distant clouds into the horizon haze
        const fade = exp(tin.div(-38000));
        col.mulAssign(fade);
        trans.assign(mix(float(1), trans, fade));
      });
      return vec4(col, trans);
    });
  }

  // Shadow factor of the cloud layer on a surface point (one density lookup along the sun ray).
  cloudShadowNode() {
    const U = this.u;
    const density = this.cloudDensityNode();
    return Fn(([p]) => {
      const mid = U.cloudLow.add(U.cloudHigh).mul(0.5);
      const t = mid.sub(p.y).div(max(U.sunDir.y, 0.05));
      const q = p.add(U.sunDir.mul(t));
      return exp(density(q).mul(-2.2)).mul(0.85).add(0.15);
    });
  }

  backgroundNode() {
    const U = this.u;
    const clouds = this.cloudsNode();
    return Fn(() => {
      const d = positionWorldDirection.toVar();
      const dh = vec3(d.x, max(d.y, 0.0015), d.z).normalize();
      const sky = this.sampleSky(dh).toVar();
      // sun disk with limb darkening, attenuated by the atmosphere along the view
      const cs = dot(d, U.sunDir);
      const sunR = 0.00475;
      const disk = smoothstep(Math.cos(sunR * 1.15), Math.cos(sunR * 0.85), cs);
      const limb = pow(saturate(float(1).sub(float(1).sub(cs).div(1 - Math.cos(sunR)))), 0.45).mul(0.6).add(0.4);
      const aboveH = smoothstep(-0.004, 0.003, d.y);
      sky.addAssign(vec3(U.sunColor).mul(disk).mul(limb).mul(3500).mul(aboveH).mul(U.sunDisk));
      // moon
      const cm = dot(d, U.moonDir);
      const moonDisk = smoothstep(Math.cos(0.0049), Math.cos(0.0044), cm);
      const maria = mx_noise_float(d.mul(900)).mul(0.25).add(0.8);
      sky.addAssign(vec3(0.9, 0.92, 1.0).mul(moonDisk).mul(maria).mul(U.night).mul(1.8).mul(aboveH));
      // stars + faint galactic band, only at night
      const ca = cos(U.starRot), sa = sin(U.starRot);
      const sd = vec3(d.x.mul(ca).sub(d.z.mul(sa)), d.y, d.x.mul(sa).add(d.z.mul(ca)));
      const q = sd.mul(260);
      const cell = floor(q);
      const ci0 = cell.add(1000);
      const h1 = hash(ci0.x.add(ci0.y.mul(1571)).add(ci0.z.mul(2711013)));
      const h2 = hash(ci0.x.mul(7).add(ci0.y.mul(3313)).add(ci0.z.mul(911077)).add(17));
      const sp = cell.add(vec3(h1, h2, fract(h1.add(h2).mul(7.3))));
      const star = smoothstep(0.18, 0.0, length(q.sub(sp))).mul(step01(h1, 0.94)).mul(pow(h2, 8).mul(6).add(0.06)); // the moonlit sky drowns all but the bright ones
      const tw = sin(U.time.mul(h2.mul(5).add(2)).add(h1.mul(60))).mul(0.25).add(0.75);
      const band = pow(saturate(float(1).sub(abs(dot(sd, normalize(vec3(0.3, 0.55, -0.78)))).mul(3.2))), 2).mul(mx_noise_float(sd.mul(9)).mul(0.5).add(0.6));
      const nightSky = vec3(star.mul(tw)).mul(0.22).add(vec3(0.55, 0.6, 0.8).mul(band).mul(0.006)).add(vec3(0.004, 0.006, 0.012));
      sky.addAssign(nightSky.mul(U.night).mul(saturate(float(1).sub(U.coverage.mul(1.1)))).mul(aboveH));
      // clouds
      const ro = vec3(cameraPosition.x, max(cameraPosition.y, 1), cameraPosition.z);
      const c = clouds(ro, d);
      sky.assign(sky.mul(c.a).add(c.rgb));
      // cirrus veil
      const cxz = d.xz.div(max(d.y, 0.06)).mul(9000).add(U.cloudOffset.mul(1.7));
      const ci = smoothstep(0.52, 0.82, texture(this.noiseTex, cxz.div(vec2(26000, 9000))).y.mul(0.7).add(texture(this.noiseTex, cxz.div(3100)).w.mul(0.3)));
      const ciAmt = ci.mul(U.cirrus).mul(smoothstep(0.02, 0.15, d.y)).mul(0.5);
      sky.addAssign(vec3(U.sunColor).mul(SUN_E * 0.06).add(vec3(U.zenith).mul(0.4)).mul(ciAmt).mul(float(1).sub(U.coverage.mul(0.8))));
      sky.assign(mix(sky, this.overcastColor(), this.overcast().mul(smoothstep(0.3, 0.0, d.y))));
      // below the horizon: blend into a dim ground haze so reflections of the far edge are not black
      const below = smoothstep(0.0, -0.08, d.y);
      sky.assign(mix(sky, vec3(U.horizon).mul(0.35), below));
      // ground fog and storm dimming toward the horizon
      // same height-falloff integral as fogNode, taken to infinity: rho0 * H / sin(elevation), so far
      // mountains and the sky behind them end up equally fogged
      const tauSky = U.fogDensity.mul(U.fogHeight).mul(exp(max(cameraPosition.y, 0).negate().div(U.fogHeight))).div(max(d.y, 0.01));
      sky.assign(mix(sky, this.fogColor(d), float(1).sub(exp(tauSky.negate()))));
      return sky.add(vec3(U.lightning.mul(0.6)));
    })();
  }

  // Colour of light scattered by ground fog/haze toward direction d.
  fogColor(d) {
    const U = this.u;
    const mu = dot(d, U.sunDir);
    const sunScatter = vec3(U.sunColor).mul(SUN_E * 0.045).mul(phaseHG(mu, 0.55).mul(4).add(0.25));
    return mix(vec3(U.horizon).mul(0.9).add(sunScatter.mul(float(1).sub(U.coverage.mul(0.7)))), this.overcastColor(), this.overcast());
  }

  // Under a closed cloud deck the sun no longer lights the haze: fog, aerial perspective and the
  // horizon all take the deck's diffuse light, so far mountains fade into a sky of the same grey.
  overcast() { return smoothstep(0.55, 0.95, this.u.coverage); }
  overcastColor() {
    const U = this.u;
    return mix(vec3(U.horizon), vec3(U.zenith), 0.5).mul(float(1).sub(U.cloudDark.mul(0.75)).mul(0.88)).add(U.lightning.mul(0.6));
  }

  // Aerial perspective on every lit surface: Rayleigh + aerosol haze + low ground fog.
  fogNode() {
    const U = this.u;
    return Fn(() => {
      const v = positionWorld.sub(cameraPosition);
      const dist = length(v);
      const d = v.div(max(dist, 1e-3));
      const h0 = cameraPosition.y, h1 = positionWorld.y;
      const dh = h1.sub(h0);
      // integrated exponential density along the ray: rho(h0) * dist * (1 - e^-k)/k
      const integ = (H) => {
        const k = dh.div(H);
        const f = select(abs(k).lessThan(1e-3), float(1), float(1).sub(exp(k.negate())).div(k));
        return exp(h0.add(LAKE_ALT).negate().div(H)).mul(dist).mul(f);
      };
      const tauR = vec3(...BETA_R).mul(integ(HR));
      const tauM = float(BETA_M_EXT * 1.7).mul(U.haze).mul(integ(HM));
      const kf = dh.div(U.fogHeight);
      const ff = select(abs(kf).lessThan(1e-3), float(1), float(1).sub(exp(kf.negate())).div(kf));
      const tauF = U.fogDensity.mul(exp(max(h0, 0).negate().div(U.fogHeight))).mul(dist).mul(ff);
      const T = exp(tauR.add(tauM).add(tauF).negate());
      const skyCol = mix(this.sampleSky(vec3(d.x, max(d.y, 0.02), d.z).normalize()), this.overcastColor(), this.overcast());
      const fogFrac = tauF.div(max(tauF.add(tauM).add(tauR.y), 1e-6));
      const inscat = mix(skyCol, this.fogColor(d), saturate(fogFrac));
      return vec4(output.rgb.mul(T).add(inscat.mul(float(1).sub(T))), output.a);
    })();
  }
}

function step01(x, edge) { return smoothstep(edge, edge + 0.0005, x); }
