// Camera-like image chain: MSAA scene pass -> shutter motion blur -> depth of field -> faint lens glare
// -> vignette -> metered auto exposure + tone curve -> sensor grain (-> FXAA on low quality).
import * as THREE from 'three/webgpu';
import {
  Fn, pass, mrt, output, velocity, uniform, float, int, vec2, vec3, vec4, uv, texture, log, max, min, dot, mix, pow, length,
  fract, hash, screenCoordinate, renderOutput, convertToTexture, positionPrevious, select, mat4, abs, sign, sin, asin,
} from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { dof } from 'three/addons/tsl/display/DepthOfFieldNode.js';
import { motionBlur } from 'three/addons/tsl/display/MotionBlur.js';
import { fxaa } from 'three/addons/tsl/display/FXAANode.js';

const MW = 32, MH = 18; // metering grid
const F_NUMBER = 2.8, SENSOR_MM = 24, BOKEH_PX = 16; // lens; blur radius (px) at full CoC

// three takes an object's previous position from the raw geometry; materials that place vertices in a
// positionNode would report bogus motion. They report camera motion only (as three's fat lines do).
export const withPrev = (p) => Fn((builder) => {
  if (!builder.needsPreviousData()) return p;
  const v = p.toVar();
  positionPrevious.assign(v);
  return v;
})();

export class Post {
  // fixedExposure: number disables metering; ev: exposure compensation in stops
  constructor(renderer, scene, camera, { quality = 'high', fixedExposure = null, ev = 0 } = {}) {
    this.renderer = renderer; this.fixed = fixedExposure; this.ev = ev;
    const hi = quality !== 'low', webgpu = renderer.backend.isWebGPUBackend;
    const scenePass = pass(scene, camera, { samples: hi ? 4 : 0 });
    if (hi) scenePass.setMRT(mrt({ output, velocity }));
    this.u = { focus: uniform(12), grain: uniform(0), cocK: uniform(0) };
    let col = scenePass.getTextureNode('output');
    if (hi) {
      // 180-degree shutter: blur over half the frame's screen motion (NDC delta -> uv, y down)
      // the sky writes no velocity: reproject its view direction with last frame's camera rotation
      const R = this.rot = { inv: uniform(new THREE.Matrix4()), prev: uniform(new THREE.Matrix4()), m: new THREE.Matrix4(), p: new THREE.Matrix4() };
      const ndc = vec2(uv().x.mul(2).sub(1), uv().y.mul(-2).add(1));
      const wd = R.inv.mul(vec4(ndc, 0.5, 1)), pc = R.prev.mul(vec4(wd.xyz.div(wd.w), 0));
      const depth = scenePass.getTextureNode('depth').r;
      const sky = webgpu ? depth.lessThan(1e-7) : depth.greaterThan(0.9999999);
      const vel = select(sky, ndc.sub(pc.xy.div(pc.w)), scenePass.getTextureNode('velocity').xy);
      const v0 = vel.mul(vec2(0.25, -0.25));
      const v = v0.mul(min(float(1), float(0.02).div(max(length(v0), 1e-6)))); // cuts/teleports would smear the whole frame
      col = convertToTexture(motionBlur(col, v, int(10))); // one evaluation, shared by DoF, glare and output
    }
    if (hi && webgpu) {
      // thin lens: blur diameter cocK * |1 - focus/z| px (cocK from focal length, f-number and focus, see update).
      // A wide lens focused past a few metres keeps the landscape sharp; only near things soften.
      // three's DoF ramps smoothstep(0, range, |z - focus|): feed it a pseudo distance that inverts that ramp
      const s = this.u.focus, z = max(scenePass.getViewZNode().negate(), 0.05);
      const c = min(this.u.cocK.mul(abs(float(1).sub(s.div(z)))).mul(0.5 / BOKEH_PX), 1);
      const t = float(0.5).sub(sin(asin(float(1).sub(c.mul(2))).div(3)));
      col = dof(col, s.add(sign(z.sub(s)).mul(t)).negate(), s, 1, BOKEH_PX);
    }
    this.glare = bloom(col, 0.05, 0.35, 4);
    col = col.add(this.glare);
    col = col.mul(mix(1, 0.8, pow(length(uv().sub(0.5)).mul(1.414), 2.6))); // natural lens fall-off
    let ldr = renderOutput(col);
    // sensor noise, re-seeded every frame
    const n = fract(hash(screenCoordinate.x.add(screenCoordinate.y.mul(4099))).add(this.u.grain)).sub(0.5);
    ldr = vec4(ldr.rgb.add(n.mul(0.008)), 1);
    if (!hi) ldr = fxaa(ldr);
    if (hi && new URLSearchParams(location.search).has('dbgvel')) ldr = vec4(scenePass.getTextureNode('velocity').xy.abs().mul(40), 0, 1);
    this.pipeline = new THREE.RenderPipeline(renderer);
    this.pipeline.outputColorTransform = false;
    this.pipeline.outputNode = ldr;

    // metering: log-luminance of the HDR frame on a small grid, read back asynchronously
    this.sceneTex = scenePass.getTexture('output');
    const src = texture(this.sceneTex);
    const meter = new THREE.NodeMaterial();
    meter.fragmentNode = Fn(() => {
      const acc = float(0).toVar();
      for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
        const q = uv().add(vec2((i - 1) / 3 / MW, (j - 1) / 3 / MH));
        acc.addAssign(log(max(dot(src.sample(q).rgb, vec3(0.2126, 0.7152, 0.0722)), 1e-5)));
      }
      return vec4(acc.div(9), 0, 0, 1);
    })();
    this.meterQuad = new THREE.QuadMesh(meter);
    this.meterRT = new THREE.RenderTarget(MW, MH, { type: THREE.FloatType, depthBuffer: false });
    this.logExp = Math.log(fixedExposure ?? 0.45);
    this.target = this.logExp;
    this.pending = false; this.frame = 0; this.lum = 0; this.measured = 0; this.applied = 0;
  }

  // dt <= 0 snaps exposure to the latest measurement (still captures)
  update(dt, focus, camera) {
    this.u.focus.value = focus;
    const fmm = SENSOR_MM / 2 / Math.tan(camera.fov * Math.PI / 360);
    this.u.cocK.value = fmm * fmm / (F_NUMBER * Math.max(focus * 1000 - fmm, 1)) / SENSOR_MM * this.renderer.getDrawingBufferSize(_size).y;
    if (this.rot) { // rotation-only view-projection, this frame's inverse and last frame's
      const R = this.rot;
      R.prev.value.copy(R.p);
      R.m.copy(camera.matrixWorldInverse).setPosition(0, 0, 0);
      R.p.multiplyMatrices(camera.projectionMatrix, R.m);
      R.inv.value.copy(R.p).invert();
    }
    this.u.grain.value = (this.u.grain.value + 0.61803) % 1;
    const glareThreshold = 3 / this.renderer.toneMappingExposure; // only what is about to clip glows
    this.glare.threshold.value = glareThreshold;
    if (this.fixed !== null) { this.renderer.toneMappingExposure = this.fixed; return; }
    const k = dt <= 0 ? 1 : 1 - Math.exp(-dt / (this.target > this.logExp ? 1.4 : 0.7));
    this.logExp += (this.target - this.logExp) * k;
    this.renderer.toneMappingExposure = Math.exp(this.logExp);
    this.applied = this.measured; // readings this frame's exposure has seen (still captures wait for one)
  }

  render() {
    this.pipeline.render();
    if (this.fixed !== null || this.pending || this.frame++ % 3) return;
    const r = this.renderer, prev = r.getRenderTarget();
    r.setRenderTarget(this.meterRT); this.meterQuad.render(r); r.setRenderTarget(prev);
    this.pending = true;
    r.readRenderTargetPixelsAsync(this.meterRT, 0, 0, MW, MH).then((px) => {
      this.pending = false;
      this.lum = meteredLogLum(px);
      this.target = exposureFor(this.lum) + this.ev * Math.LN2;
      this.measured++;
    });
  }
}

// centre-weighted average of the grid's log-luminance
const _size = new THREE.Vector2();

export function meteredLogLum(px) {
  let s = 0, w = 0;
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    const dx = (x + 0.5) / MW * 2 - 1, dy = (y + 0.5) / MH * 2 - 1, wt = 1 - 0.55 * (dx * dx + dy * dy) / 2;
    s += px[(y * MW + x) * 4] * wt; w += wt;
  }
  return s / w;
}

// exposure (log) for a metered scene: mid-grey key, lowered for dim scenes so night stays night
export function exposureFor(logLum) {
  const dim = THREE.MathUtils.smoothstep(logLum, Math.log(0.003), Math.log(0.25));
  const key = 0.2 * (0.12 + 0.88 * dim); // a moonlit night meters about 3 stops under day
  return THREE.MathUtils.clamp(Math.log(key) - logLum, Math.log(0.05), Math.log(60));
}

console.assert(exposureFor(Math.log(0.5)) < exposureFor(Math.log(0.005)) && Math.abs(meteredLogLum(new Float32Array(MW * MH * 4).fill(2)) - 2) < 1e-6, 'post: metering self-check');
