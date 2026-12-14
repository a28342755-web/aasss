// Forest: every scattered tree is drawn. Near trees are instanced procedural meshes (two LODs),
// farther ones hemi-octahedral impostors. One draw per model/LOD; instance lists are rebuilt each frame
// from 128 m cells (frustum + mirrored-frustum culled, so water reflections still contain the forest).
import * as THREE from 'three/webgpu';
import {
  Fn, uniform, attribute, positionGeometry, normalGeometry, uv, texture, textureLoad, varying,
  vec2, vec3, vec4, float, int, ivec2, floor, sin, cos, dot, cross, normalize, max, abs, mix, smoothstep, saturate,
  select, pow, length, fract, clamp, exp, screenCoordinate, cameraPosition, cameraViewMatrix, positionWorld, dFdx, dFdy, log2,
  normalView, positionViewDirection,
} from 'three/tsl';
import { DETAIL } from '../world/config.js';
import { MODELS, SPECIES_MODEL, buildModel } from './treeGen.js';
import { createFoliageAtlas } from './foliageAtlas.js';
import { barkAlbedo } from './treeShading.js';
import { bakeImpostor, IMP } from './Impostors.js';
import { withPrev } from '../core/post.js';

const CELL = 128, NCX = DETAIL.size / CELL, NC = NCX * NCX;
const ROW = 1024; // trees per data-texture row (2 RGBA32F texels each)
const BAND = { l0: [40, 50], imp: [120, 150] }; // cross-fade bands (m): LOD0->LOD1, mesh->impostor
const MAX_NEAR = 6000;

// light passing through leaves: added inside the direct-light loop so it gets the same
// shadow map / cloud / terrain shadowing as the reflected sun light
class LeafLighting extends THREE.PhysicalLightingModel {
  constructor(trans) { super(); this.trans = trans; }
  direct(args, builder) {
    super.direct(args, builder);
    args.reflectedLight.directDiffuse.addAssign(this.trans(args.lightDirection).mul(args.lightColor));
  }
}

const Y = vec3(0, 1, 0);

// Canopy map over the detail region (8 m texels): x = crown cover 0..1, y = canopy top height (world y).
export function buildCanopy(trees, res = 1024) {
  const cover = new Float32Array(res * res), top = new Float32Array(res * res), cell = DETAIL.size / res;
  for (let i = 0; i < trees.length; i += 8) {
    const [R, H] = MODELS[SPECIES_MODEL[trees[i + 5]]].size, s = trees[i + 3];
    const ix = Math.floor((trees[i] / DETAIL.size + 0.5) * res), iz = Math.floor((trees[i + 2] / DETAIL.size + 0.5) * res);
    if (ix < 1 || iz < 1 || ix >= res - 1 || iz >= res - 1) continue;
    const a = Math.PI * (R * s) ** 2 / (cell * cell), k = iz * res + ix;
    cover[k] += a; top[k] += a * (trees[i + 1] + H * s * 0.85);
  }
  const blur = (src) => { // separable 3-tap box, twice
    let a = src, b = new Float32Array(src.length);
    for (let pass = 0; pass < 2; pass++) {
      for (let z = 0; z < res; z++) for (let x = 1; x < res - 1; x++) { const k = z * res + x; b[k] = (a[k - 1] + a[k] + a[k + 1]) / 3; }
      for (let z = 1; z < res - 1; z++) for (let x = 0; x < res; x++) { const k = z * res + x; a[k] = (b[k - res] + b[k] + b[k + res]) / 3; }
    }
    return a;
  };
  blur(cover); blur(top);
  const data = new Uint16Array(res * res * 2);
  for (let k = 0; k < res * res; k++) {
    const c = cover[k];
    data[k * 2] = THREE.DataUtils.toHalfFloat(Math.min(1, c));
    data[k * 2 + 1] = THREE.DataUtils.toHalfFloat(c > 1e-4 ? top[k] / c : 0);
  }
  const tex = new THREE.DataTexture(data, res, res, THREE.RGFormat, THREE.HalfFloatType);
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

// Transmittance of direct light through the forest canopy: march toward the light through the cover map.
// Fades out near the camera, where tree meshes cast real shadow-map shadows.
export function canopyShadeNode(canopy, lightDir, cam) {
  const at = (xz) => texture(canopy, xz.div(DETAIL.size).add(0.5));
  return Fn(([p]) => {
    const depth = max(at(p.xz).y.sub(p.y), 0);
    const ly = max(lightDir.y, 0.08), step = lightDir.xz.div(ly);
    const tau = float(0).toVar();
    for (let k = 0; k < 4; k++) {
      const h = depth.mul((k + 0.5) / 4), c = at(p.xz.add(step.mul(h)));
      tau.addAssign(c.x.mul(select(p.y.add(h).lessThan(c.y), float(1), float(0))));
    }
    const T = exp(tau.mul(depth).div(ly.mul(4 * 7)).negate()); // ~7 m mean free path in closed canopy
    return mix(float(1), T, smoothstep(70, 120, length(p.sub(cam))));
  });
}
const rotY = (v, c, s) => vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)));
export const ign = () => fract(float(52.9829189).mul(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715)))));

export class Forest {
  constructor({ data, noiseTex }) {
    this.noiseTex = noiseTex;
    this.u = { time: uniform(0), windDir: uniform(new THREE.Vector2(0.8, 0.6)), windAmp: uniform(0.001), flutter: uniform(0.02), mainCam: uniform(new THREE.Vector3()) };
    this.group = new THREE.Group();
    this.group.name = 'forest';
    this._sort(data.trees);
    this._frustum = new THREE.Frustum(); this._m = new THREE.Matrix4(); this._box = new THREE.Box3();
    this.stats = { imp: 0, near: 0 };
  }

  // Counting sort by (model, cell); the sorted array doubles as the GPU data texture.
  _sort(src) {
    const n = src.length / 8, NM = MODELS.length;
    const key = new Int32Array(n), counts = new Int32Array(NM * NC);
    const cellOf = (v) => Math.min(NCX - 1, Math.max(0, Math.floor((v + DETAIL.size / 2) / CELL)));
    for (let i = 0; i < n; i++) {
      key[i] = SPECIES_MODEL[src[i * 8 + 5]] * NC + cellOf(src[i * 8 + 2]) * NCX + cellOf(src[i * 8]);
      counts[key[i]]++;
    }
    const start = new Int32Array(NM * NC);
    for (let k = 1; k < NM * NC; k++) start[k] = start[k - 1] + counts[k - 1];
    const rows = Math.ceil(n / ROW), T = new Float32Array(rows * ROW * 8), cur = start.slice();
    const cellLo = new Float32Array(NC).fill(1e9), cellHi = new Float32Array(NC).fill(-1e9);
    for (let i = 0; i < n; i++) {
      const k = cur[key[i]]++, o = k * 8, m = (key[i] / NC) | 0, c = key[i] % NC;
      T.set(src.subarray(i * 8, i * 8 + 8), o);
      T[o + 5] = m;
      cellLo[c] = Math.min(cellLo[c], T[o + 1]);
      cellHi[c] = Math.max(cellHi[c], T[o + 1] + 26 * 1.3 * T[o + 3]);
    }
    this.n = n; this.T = T; this.start = start; this.counts = counts; this.cellLo = cellLo; this.cellHi = cellHi;
    this.modelTotal = MODELS.map((_, m) => { let s = 0; for (let c = 0; c < NC; c++) s += counts[m * NC + c]; return s; });
    const tex = new THREE.DataTexture(T, ROW * 2, rows, THREE.RGBAFormat, THREE.FloatType);
    tex.minFilter = tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    this.treeTex = tex;
  }

  // Builds models, bakes impostors and creates the draw objects. Needs bark textures loaded.
  build(renderer, bark) {
    const t0 = performance.now();
    this.atlas = createFoliageAtlas().texture;
    const quad = new THREE.PlaneGeometry(2, 2);
    this.draws = MODELS.map((M, m) => {
      const kind = M.bark, albedo = barkAlbedo(bark, this.noiseTex, kind);
      const lods = [buildModel(m, 0), buildModel(m, 1)];
      const imp = bakeImpostor(renderer, lods[0], { barkAlbedo: albedo, atlas: this.atlas });
      const mk = (geo, tid, mat, shadow) => {
        const g = new THREE.InstancedBufferGeometry();
        g.index = geo.index;
        for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
        g.setAttribute('tid', tid);
        g.instanceCount = 0;
        g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
        const mesh = new THREE.Mesh(g, mat);
        mesh.frustumCulled = false; mesh.castShadow = shadow; mesh.receiveShadow = true;
        this.group.add(mesh);
        return mesh;
      };
      const tidAttr = (len) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, len)), 1); a.setUsage(THREE.DynamicDrawUsage); return a; };
      const nearCap = Math.min(MAX_NEAR, this.modelTotal[m]);
      const L = lods.map((geo, lod) => {
        const tid = tidAttr(nearCap);
        return { tid, meshes: [mk(geo.bark, tid, this._barkMaterial(M, geo.H, bark, albedo, lod), true), mk(geo.leaves, tid, this._leafMaterial(M, geo.H, lod), true)] };
      });
      const it = tidAttr(this.modelTotal[m]);
      const impMesh = mk(quad, it, this._impostorMaterial(M, imp), false);
      return { lods: L, imp: { tid: it, mesh: impMesh, bake: imp }, H: lods[0].H, nearCap, geo: lods[0] };
    });
    console.log('forest build', ((performance.now() - t0) / 1000).toFixed(1), 's');
  }

  // ---------------------------------------------------------------- shared instance nodes
  _inst() {
    const tid = attribute('tid', 'float');
    const row = floor(tid.div(ROW)), col = tid.sub(row.mul(ROW));
    const A = textureLoad(this.treeTex, ivec2(int(col.mul(2)), int(row))); // x, y, z, scale
    const B = textureLoad(this.treeTex, ivec2(int(col.mul(2).add(1)), int(row))); // rot, model, rand, density
    return { A, B, c: cos(B.x), s: sin(B.x) };
  }

  // whole-tree sway in the wind: travelling gusts plus a slow oscillation, growing with height^2
  _sway(A, y, Hs) {
    const U = this.u, ph = A.x.mul(0.071).add(A.z.mul(0.053));
    const gust = sin(U.time.mul(0.45).sub(dot(A.xz, U.windDir).mul(0.014))).mul(0.5).add(0.5);
    const osc = sin(U.time.mul(1.1).add(ph)).mul(0.3).add(sin(U.time.mul(2.3).add(ph.mul(1.7))).mul(0.12));
    const h = saturate(y.div(Hs));
    return U.windDir.mul(U.windAmp.mul(Hs).mul(h.mul(h)).mul(gust.mul(0.6).add(0.35).add(osc)));
  }

  // per-tree tint: brightness/hue spread, and a few dead conifers
  _tint(B, conifer) {
    const r = B.z, r2 = fract(r.mul(7.31));
    const t = mix(vec3(0.8, 0.88, 0.84), vec3(1.12, 1.07, 0.92), r).mul(mix(vec3(1.06, 0.98, 0.9), vec3(0.92, 1.0, 1.08), r2));
    return conifer ? select(r.lessThan(0.012), vec3(2.4, 1.0, 0.7), t) : t;
  }

  // lower crowns in dense stands get less sky light
  _occ(dens, hFrac) { return mix(float(1), saturate(hFrac).mul(0.6).add(0.35), dens.mul(0.85)); }

  // leaf transmission: forward-scattered peak toward the sun plus diffuse light through leaves facing away
  _translucent(m, albedo, ao, k) {
    m.setupLightingModel = () => new LeafLighting((L) => {
      const back = pow(saturate(dot(positionViewDirection, L.negate())), 4).mul(0.9).add(saturate(dot(normalView, L).negate()).mul(0.35));
      return albedo.mul(vec3(1.25, 1.45, 0.55)).mul(back).mul(ao.mul(ao)).mul(k / Math.PI);
    });
  }

  _keep(dist, lod) { // dithered LOD cross-fade, complementary between neighbouring levels
    const h = ign();
    const v0 = float(1).sub(saturate(dist.sub(BAND.l0[0]).div(BAND.l0[1] - BAND.l0[0])));
    const vi = saturate(dist.sub(BAND.imp[0]).div(BAND.imp[1] - BAND.imp[0]));
    const on = float(1), off = float(0);
    if (lod === 0) return select(h.lessThan(v0), on, off);
    if (lod === 1) return select(h.greaterThanEqual(v0).and(h.lessThan(float(1).sub(vi))), on, off);
    return select(h.greaterThanEqual(float(1).sub(vi)), on, off);
  }

  _meshPosition(I, H, leaves) {
    const U = this.u, p = positionGeometry, Hs = float(H).mul(I.A.w);
    const sw = this._sway(I.A, p.y.mul(I.A.w), Hs);
    let w = rotY(p.mul(I.A.w), I.c, I.s).add(I.A.xyz).add(vec3(sw.x, 0, sw.y));
    if (leaves) {
      const f = attribute('aux', 'vec2').y.mul(U.flutter), t = U.time;
      w = w.add(vec3(sin(t.mul(4.1).add(p.x.mul(3.1)).add(p.y)), sin(t.mul(3.3).add(p.y.mul(2.7))).mul(0.6), sin(t.mul(4.7).add(p.z.mul(3.3)).add(p.y))).mul(f));
    }
    return w;
  }

  _barkMaterial(M, H, bark, albedo, lod) {
    const m = new THREE.MeshStandardNodeMaterial({ metalness: 0, alphaTest: 0.5 });
    const I = this._inst();
    m.positionNode = withPrev(this._meshPosition(I, H, false));
    const vN = varying(rotY(normalGeometry, I.c, I.s), 'vBarkN');
    const vT = varying(rotY(attribute('tangent3', 'vec3'), I.c, I.s), 'vBarkT');
    const vI = varying(vec4(length(I.A.xyz.sub(this.u.mainCam)), I.B.w, positionGeometry.y.div(H), attribute('aux', 'vec2').x), 'vBarkI');
    const layer = bark.layer[M.bark];
    const nm = texture(bark.normal, uv()).depth(layer).xyz.mul(2).sub(1);
    const arm = texture(bark.arm, uv()).depth(layer);
    m.colorNode = vec4(albedo(uv(), attribute('color', 'vec3'), positionGeometry.y), this._keep(vI.x, lod));
    m.normalNode = Fn(() => {
      const N = normalize(vN), T = normalize(vT), Bt = cross(N, T);
      const n = normalize(T.mul(nm.x).add(Bt.mul(nm.y)).add(N.mul(nm.z)));
      return cameraViewMatrix.mul(vec4(n, 0)).xyz;
    })();
    m.roughnessNode = arm.y;
    m.aoNode = arm.x.mul(vI.w).mul(this._occ(vI.y, vI.z));
    return m;
  }

  _leafMaterial(M, H, lod) {
    const m = new THREE.MeshPhysicalNodeMaterial({ metalness: 0, roughness: 0.8, side: THREE.DoubleSide, alphaTest: 0.5 });
    m.specularIntensityNode = float(0.2); // leaf clusters have no coherent Fresnel rim on the crown macro-normal
    const I = this._inst();
    m.positionNode = withPrev(this._meshPosition(I, H, true));
    const vN = varying(rotY(normalGeometry, I.c, I.s), 'vLeafN');
    const vI = varying(vec4(length(I.A.xyz.sub(this.u.mainCam)), I.B.w, positionGeometry.y.div(H), attribute('aux', 'vec2').x), 'vLeafI');
    const vTint = varying(this._tint(I.B, M.kind === 'conifer'), 'vLeafTint');
    const t = texture(this.atlas, uv());
    // keep minified cards from thinning out: boost coverage with the mip level
    const duv = uv().mul(vec2(this.atlas.image.width, this.atlas.image.height));
    const mip = log2(max(dot(dFdx(duv), dFdx(duv)), dot(dFdy(duv), dFdy(duv)))).mul(0.5);
    const alpha = t.a.mul(max(mip.sub(1), 0).mul(0.3).add(1));
    const albedo = t.rgb.mul(vTint);
    m.colorNode = vec4(albedo, alpha.mul(this._keep(vI.x, lod)));
    const nW = normalize(vN);
    m.normalNode = cameraViewMatrix.mul(vec4(nW, 0)).xyz;
    const ao = vI.w.mul(this._occ(vI.y, vI.z));
    m.aoNode = ao;
    this._translucent(m, albedo, ao, M.trans);
    return m;
  }

  _impostorMaterial(M, imp) {
    const m = new THREE.MeshPhysicalNodeMaterial({ metalness: 0, roughness: 0.85, alphaTest: 0.5 });
    m.specularIntensityNode = float(0.2);
    const I = this._inst(), N = imp.N, A = I.A;
    const s = A.w;
    const center = A.xyz.add(vec3(0, imp.cy, 0).mul(s));
    const V = normalize(cameraPosition.sub(center));
    // view direction in model space, folded onto the upper hemisphere, hemi-octahedral grid coordinates
    const Vl = rotY(V, I.c, I.s.negate());
    const Vh = normalize(vec3(Vl.x, max(Vl.y, 0.001), Vl.z));
    const o = Vh.div(abs(Vh.x).add(abs(Vh.y)).add(abs(Vh.z)));
    const g = vec2(o.x.add(o.z), o.x.sub(o.z)).mul(0.5).add(0.5).mul(N - 1);
    const base = clamp(floor(g), 0, N - 2), f = g.sub(base);
    const upper = f.x.add(f.y).greaterThan(1);
    const fA = select(upper, base.add(1), base), fB = base.add(vec2(1, 0)), fC = base.add(vec2(0, 1));
    const w = select(upper, vec3(f.x.add(f.y).sub(1), float(1).sub(f.y), float(1).sub(f.x)), vec3(float(1).sub(f.x).sub(f.y), f.x, f.y));
    // billboard: faces the camera, kept upright for low views so trunks stay vertical
    const nb = normalize(vec3(V.x, V.y.mul(smoothstep(0.3, 0.75, abs(V.y))), V.z));
    const rb = normalize(cross(Y, nb)), ub = cross(nb, rb);
    const q = positionGeometry.xy;
    const off = rb.mul(q.x.mul(imp.hw).mul(s)).add(ub.mul(q.y.mul(imp.hh).mul(s)));
    const sw = this._sway(A, off.y.add(float(imp.cy).mul(s)), float(imp.cy * 2).mul(s));
    m.positionNode = withPrev(center.add(off).add(vec3(sw.x, 0, sw.y)));
    // where this billboard point lands in each of the three frames
    const offL = rotY(off, I.c, I.s.negate()).div(s);
    const frameUV = (fr) => {
      const u = fr.div(N - 1).mul(2).sub(1);
      const x = u.x.add(u.y).mul(0.5), z = u.x.sub(u.y).mul(0.5);
      const d = normalize(vec3(x, float(1).sub(abs(x)).sub(abs(z)), z));
      const r = normalize(cross(Y, d)), up = cross(d, r);
      // render-target uv origin is top-left in three (both backends): v grows downward
      return vec4(dot(offL, r).div(imp.hw).mul(0.5).add(0.5), dot(offL, up).div(imp.hh).mul(-0.5).add(0.5), fr);
    };
    const vA = varying(frameUV(fA), 'vImpA'), vB = varying(frameUV(fB), 'vImpB'), vC = varying(frameUV(fC), 'vImpC');
    const vW = varying(w, 'vImpW');
    const vI = varying(vec4(length(A.xyz.sub(this.u.mainCam)), I.B.w, A.y, s), 'vImpI');
    const vR = varying(vec2(I.c, I.s), 'vImpR');
    const vTint = varying(this._tint(I.B, M.kind === 'conifer'), 'vImpTint');

    const sample = (v) => {
      const inside = v.x.greaterThan(0).and(v.x.lessThan(1)).and(v.y.greaterThan(0)).and(v.y.lessThan(1));
      const auv = v.zw.add(clamp(v.xy, 0.002, 0.998)).div(N);
      return { a: texture(imp.albedo, auv), n: texture(imp.normal, auv), m: select(inside, float(1), float(0)) };
    };
    const SA = sample(vA), SB = sample(vB), SC = sample(vC);
    const wa = vW.x.mul(SA.a.a).mul(SA.m), wb = vW.y.mul(SB.a.a).mul(SB.m), wc = vW.z.mul(SC.a.a).mul(SC.m);
    const cov = wa.add(wb).add(wc).toVar();
    const inv = float(1).div(max(cov, 0.001));
    const albedo = SA.a.rgb.mul(wa).add(SB.a.rgb.mul(wb)).add(SC.a.rgb.mul(wc)).mul(inv).mul(vTint).toVar();
    const nL = SA.n.xyz.mul(2).sub(1).mul(wa).add(SB.n.xyz.mul(2).sub(1).mul(wb)).add(SC.n.xyz.mul(2).sub(1).mul(wc));
    const nW = normalize(rotY(nL, vR.x, vR.y)).toVar();
    const aoB = SA.n.w.mul(wa).add(SB.n.w.mul(wb)).add(SC.n.w.mul(wc)).mul(inv);
    const duv = vA.xy.mul(vec2(imp.albedo.image.width / N, imp.albedo.image.height / N));
    const mip = log2(max(dot(dFdx(duv), dFdx(duv)), dot(dFdy(duv), dFdy(duv)))).mul(0.5);
    m.colorNode = vec4(albedo, cov.mul(max(mip.sub(0.5), 0).mul(0.22).add(1)).mul(this._keep(vI.x, 2)));
    m.normalNode = cameraViewMatrix.mul(vec4(nW, 0)).xyz;
    const ao = aoB.mul(this._occ(vI.y, positionWorld.y.sub(vI.z).div(vI.w.mul(imp.cy * 2))));
    m.aoNode = ao;
    this._translucent(m, albedo, ao, M.trans);
    return m;
  }

  // ---------------------------------------------------------------- per-frame selection
  update(camera, dt, windSpeed, windDir, light) {
    const U = this.u;
    U.time.value += dt;
    U.windDir.value.copy(windDir);
    U.windAmp.value = 9e-5 * windSpeed * windSpeed + 0.0006;
    U.flutter.value = 0.008 + 0.0035 * windSpeed;
    const cp = camera.position;
    U.mainCam.value.copy(cp);
    if (!this.draws) return;
    this._m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const fr = this._frustum.setFromProjectionMatrix(this._m, camera.coordinateSystem, camera.reversedDepth);
    const box = this._box, T = this.T, NM = MODELS.length;
    const visible = (b) => {
      if (fr.intersectsBox(b)) return true;
      const y0 = b.min.y, y1 = b.max.y;
      b.min.y = -y1; b.max.y = -y0;
      const v = fr.intersectsBox(b);
      b.min.y = y0; b.max.y = y1;
      return v;
    };
    // shadow casters just outside the view still need drawing: test a second sphere at the shadow tip
    const ly = Math.max(0.12, light.y), sx = -light.x / ly, sz = -light.z / ly;
    const planes = fr.planes;
    const sphereIn = (x, y, z, r) => {
      for (let k = 0; k < 6; k++) { const p = planes[k]; if (p.normal.x * x + p.normal.y * y + p.normal.z * z + p.constant < -r) return false; }
      return true;
    };
    const nImp = new Int32Array(NM), nL = [new Int32Array(NM), new Int32Array(NM)];
    const far2 = 7500 * 7500, nearR = BAND.imp[1] + 8;
    for (let c = 0; c < NC; c++) {
      if (this.cellHi[c] < this.cellLo[c]) continue;
      const cx = c % NCX, cz = (c / NCX) | 0;
      const x0 = -DETAIL.size / 2 + cx * CELL, z0 = -DETAIL.size / 2 + cz * CELL;
      box.min.set(x0, this.cellLo[c], z0); box.max.set(x0 + CELL, this.cellHi[c], z0 + CELL);
      const dx = Math.max(x0 - cp.x, 0, cp.x - x0 - CELL), dz = Math.max(z0 - cp.z, 0, cp.z - z0 - CELL);
      const dy = Math.max(this.cellLo[c] - cp.y, 0, cp.y - this.cellHi[c]);
      const d2 = dx * dx + dy * dy + dz * dz;
      const near = d2 < nearR * nearR;
      if (d2 > far2 || (!near && !visible(box))) continue;
      for (let m = 0; m < NM; m++) {
        const k = m * NC + c, s0 = this.start[k], n = this.counts[k];
        if (!n) continue;
        const D = this.draws[m], it = D.imp.tid.array;
        if (!near) { for (let i = s0; i < s0 + n; i++) it[nImp[m]++] = i; continue; }
        const H = D.H;
        for (let i = s0; i < s0 + n; i++) {
          const o = i * 8, x = T[o], y = T[o + 1], z = T[o + 2], hs = H * T[o + 3] * 0.5;
          const ex = x - cp.x, ey = y - cp.y, ez = z - cp.z, d = Math.sqrt(ex * ex + ey * ey + ez * ez);
          const inView = sphereIn(x, y + hs, z, hs + 3) || sphereIn(x, -y - hs, z, hs + 3);
          if (d > BAND.imp[0] && inView) it[nImp[m]++] = i;
          if (d < BAND.imp[1] && (inView || (d < 90 && sphereIn(x + sx * hs, y, z + sz * hs, hs * 1.5 + 4)))) {
            if (d < BAND.l0[1] && nL[0][m] < D.nearCap) D.lods[0].tid.array[nL[0][m]++] = i;
            if (d > BAND.l0[0] && nL[1][m] < D.nearCap) D.lods[1].tid.array[nL[1][m]++] = i;
          }
        }
      }
    }
    let imp = 0, near = 0;
    const push = (attr, n, meshes) => {
      attr.needsUpdate = true; attr.clearUpdateRanges(); attr.addUpdateRange(0, Math.max(1, n));
      for (const me of meshes) { me.geometry.instanceCount = n; me.visible = n > 0; }
    };
    for (let m = 0; m < NM; m++) {
      const D = this.draws[m];
      push(D.imp.tid, nImp[m], [D.imp.mesh]); imp += nImp[m];
      for (let l = 0; l < 2; l++) { push(D.lods[l].tid, nL[l][m], D.lods[l].meshes); near += nL[l][m]; }
    }
    this.stats.imp = imp; this.stats.near = near;
  }
}
