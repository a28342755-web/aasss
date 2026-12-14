import * as THREE from 'three/webgpu';
import {
  Fn, uniform, attribute, positionLocal, positionWorld, vec2, vec3, vec4, float, int, ivec2,
  textureLoad, texture, mix, smoothstep, clamp, saturate, abs, max, min, floor, fract, dot, normalize, length,
  select, exp2, pow, sin, struct, cameraViewMatrix, positionView,
} from 'three/tsl';
import { DETAIL, FAR, SHORE } from './config.js';
import { TerrainData } from './TerrainData.js';
import { floatTexture, normalTexture } from './textures.js';
import { withPrev } from '../core/post.js';

const GRID = 64;          // quads per node edge
const LEAF = 64;          // leaf node size (m)
const ROOT = FAR.size;    // 32768
const LEVELS = Math.log2(ROOT / LEAF) + 1; // 10
const BASE_RANGE = 136;

function gridGeometry(n) {
  const g = new THREE.InstancedBufferGeometry();
  const pos = new Float32Array((n + 1) * (n + 1) * 3);
  for (let j = 0, k = 0; j <= n; j++) for (let i = 0; i <= n; i++, k += 3) { pos[k] = i / n; pos[k + 2] = j / n; }
  const idx = new Uint32Array(n * n * 6);
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1;
    // alternate the diagonal to avoid directional artifacts
    if ((i + j) & 1) idx.set([a, c, b, b, c, d], k); else idx.set([a, c, d, a, d, b], k);
    k += 6;
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

// Bilinear height fetch from an unfilterable R32F texture.
const bilinear = (tex, res, size) => Fn(([xz]) => {
  const f = clamp(xz.div(size).add(0.5).mul(res - 1), 0, res - 1.001);
  const i = ivec2(floor(f));
  const t = fract(f);
  const h00 = textureLoad(tex, i).x, h10 = textureLoad(tex, i.add(ivec2(1, 0))).x;
  const h01 = textureLoad(tex, i.add(ivec2(0, 1))).x, h11 = textureLoad(tex, i.add(ivec2(1, 1))).x;
  return mix(mix(h00, h10, t.x), mix(h01, h11, t.x), t.y);
});

export class Terrain {
  constructor(data, { layers, noiseTex, sun, env, canopy }) {
    this.canopy = canopy;
    this.data = data;
    this.lodCamera = uniform(new THREE.Vector3());
    this.uniforms = { wetness: uniform(0), snowLine: uniform(1650), canopyStart: uniform(0), debug: uniform(0), time: uniform(0), causticStrength: uniform(1), sunDir: sun.direction, waterLevelWave: uniform(0) };

    // GPU data
    this.detailTex = floatTexture(data.detail, DETAIL.res, DETAIL.res);
    this.farTex = floatTexture(data.far, FAR.res, FAR.res);
    this.detailNrm = normalTexture(data.detail, DETAIL.res, DETAIL.size);
    this.farNrm = normalTexture(data.far, FAR.res, FAR.size);
    this.sdfTex = floatTexture(data.sdf, SHORE.res, SHORE.res, { filter: true, half: true });

    this._buildBounds();

    const geo = gridGeometry(GRID);
    this.maxInstances = 2048;
    this.nodeAttr = new THREE.InstancedBufferAttribute(new Float32Array(this.maxInstances * 4), 4);
    this.nodeAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('nodeData', this.nodeAttr);
    geo.instanceCount = 0;
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
    geo.boundingBox = new THREE.Box3(new THREE.Vector3(-1e7, -1e4, -1e7), new THREE.Vector3(1e7, 1e4, 1e7));

    this.material = this._material(layers, noiseTex, env);
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.castShadow = true;
    this.mesh.name = 'terrain';

    this._frustum = new THREE.Frustum();
    this._mat = new THREE.Matrix4();
    this._box = new THREE.Box3();
  }

  // Shared GPU height function: detail map inside the lake region, far map outside, blended.
  heightNode() {
    if (this._heightFn) return this._heightFn;
    const dH = bilinear(this.detailTex, DETAIL.res, DETAIL.size);
    const fH = bilinear(this.farTex, FAR.res, FAR.size);
    const lim = DETAIL.size / 2 - 64;
    this._heightFn = Fn(([xz]) => {
      const e = max(abs(xz.x), abs(xz.y));
      const w = smoothstep(lim - 384, lim, e);
      const hf = fH(xz);
      return select(e.greaterThan(lim), hf, mix(dH(xz), hf, w));
    });
    return this._heightFn;
  }

  normalNode() {
    const lim = DETAIL.size / 2 - 64;
    return Fn(([xz]) => {
      const nd = texture(this.detailNrm, xz.div(DETAIL.size).add(0.5)).xyz.mul(2).sub(1);
      const nf = texture(this.farNrm, xz.div(FAR.size).add(0.5)).xyz.mul(2).sub(1);
      const e = max(abs(xz.x), abs(xz.y));
      return normalize(mix(nd, nf, smoothstep(lim - 384, lim, e)));
    });
  }

  _buildBounds() {
    // min/max pyramid matching quadtree nodes (level 0 = LEAF meters)
    const n0 = ROOT / LEAF;
    let mn = new Float32Array(n0 * n0).fill(1e9), mx = new Float32Array(n0 * n0).fill(-1e9);
    const acc = (arr, res, size) => {
      const step = size / (res - 1);
      for (let j = 0; j < res; j++) {
        const z = -size / 2 + j * step;
        const cz = Math.min(n0 - 1, Math.max(0, Math.floor((z + ROOT / 2) / LEAF)));
        for (let i = 0; i < res; i++) {
          const x = -size / 2 + i * step;
          const cx = Math.min(n0 - 1, Math.max(0, Math.floor((x + ROOT / 2) / LEAF)));
          const v = arr[j * res + i], k = cz * n0 + cx;
          if (v < mn[k]) mn[k] = v; if (v > mx[k]) mx[k] = v;
        }
      }
    };
    acc(this.data.far, FAR.res, FAR.size);
    acc(this.data.detail, DETAIL.res, DETAIL.size);
    // fill empty cells by neighbours (far map is coarser than leaf cells)
    for (let j = 0; j < n0; j++) for (let i = 0; i < n0; i++) {
      const k = j * n0 + i;
      if (mn[k] > 1e8) { const h = this.data.heightAt(-ROOT / 2 + (i + 0.5) * LEAF, -ROOT / 2 + (j + 0.5) * LEAF); mn[k] = h - 40; mx[k] = h + 40; }
    }
    this.bounds = [{ mn, mx, n: n0 }];
    let n = n0;
    while (n > 1) {
      const m = n / 2, pmn = this.bounds[this.bounds.length - 1].mn, pmx = this.bounds[this.bounds.length - 1].mx;
      const cmn = new Float32Array(m * m), cmx = new Float32Array(m * m);
      for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
        const a = (2 * j) * n + 2 * i, b = a + n;
        cmn[j * m + i] = Math.min(pmn[a], pmn[a + 1], pmn[b], pmn[b + 1]);
        cmx[j * m + i] = Math.max(pmx[a], pmx[a + 1], pmx[b], pmx[b + 1]);
      }
      this.bounds.push({ mn: cmn, mx: cmx, n: m });
      n = m;
    }
  }

  // CDLOD quadtree selection. Culls against the view frustum and its mirror (for water reflections).
  update(camera) {
    const cp = camera.position;
    this.lodCamera.value.copy(cp);
    this._mat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this._frustum.setFromProjectionMatrix(this._mat, camera.coordinateSystem, camera.reversedDepth);
    const out = this.nodeAttr.array;
    let count = 0;
    const box = this._box;
    const ranges = [];
    for (let l = 0; l < LEVELS; l++) ranges.push(l === LEVELS - 1 ? 1e9 : BASE_RANGE * Math.pow(2, l));
    const inRange = (b, r) => {
      const dx = Math.max(b.min.x - cp.x, 0, cp.x - b.max.x), dy = Math.max(b.min.y - cp.y, 0, cp.y - b.max.y), dz = Math.max(b.min.z - cp.z, 0, cp.z - b.max.z);
      return dx * dx + dy * dy + dz * dz < r * r;
    };
    const visible = (b) => {
      if (this._frustum.intersectsBox(b)) return true;
      const y0 = b.min.y, y1 = b.max.y;
      b.min.y = -y1; b.max.y = -y0; // mirrored copy for the reflection camera
      const v = this._frustum.intersectsBox(b);
      b.min.y = y0; b.max.y = y1;
      return v;
    };
    const select = (level, ix, iz) => {
      const size = LEAF * Math.pow(2, level);
      const bl = this.bounds[level];
      const k = iz * bl.n + ix;
      const x0 = -ROOT / 2 + ix * size, z0 = -ROOT / 2 + iz * size;
      box.min.set(x0, bl.mn[k] - 6, z0); box.max.set(x0 + size, bl.mx[k] + 6, z0 + size);
      if (!visible(box)) return;
      if (level === 0 || !inRange(box, ranges[level - 1])) {
        if (count < this.maxInstances) { out.set([x0, z0, size, level], count * 4); count++; }
        return;
      }
      for (let c = 0; c < 4; c++) select(level - 1, ix * 2 + (c & 1), iz * 2 + (c >> 1));
    };
    select(LEVELS - 1, 0, 0);
    this.mesh.geometry.instanceCount = count;
    this.nodeAttr.needsUpdate = true;
    this.nodeAttr.clearUpdateRanges();
    this.nodeAttr.addUpdateRange(0, count * 4);
    this.selected = count;
  }

  _material(layers, noiseTex, env) {
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 1, metalness: 0 });
    const heightAt = this.heightNode();
    const nrmAt = this.normalNode();
    const cam = this.lodCamera;
    const U = this.uniforms;

    m.positionNode = withPrev(Fn(() => {
      const nd = attribute('nodeData', 'vec4');
      const g = positionLocal.xz;
      const p = nd.xy.add(g.mul(nd.z)).toVar();
      const h0 = heightAt(p);
      const d = length(vec3(p.x, h0, p.y).sub(cam));
      const range = exp2(nd.w).mul(BASE_RANGE);
      const k = saturate(d.sub(range.mul(0.62)).div(range.mul(0.33)));
      const fr = fract(g.mul(GRID * 0.5)).mul(2 / GRID);
      p.subAssign(fr.mul(nd.z).mul(k));
      return vec3(p.x, heightAt(p), p.y);
    })());

    const Surf = struct({ albedo: 'vec3', rough: 'float', normal: 'vec3', ao: 'float' });
    const noise = (uv) => texture(noiseTex, uv);
    const L = (name) => ['rock', 'rock2', 'scree', 'forest', 'grass', 'pebbles', 'mud', 'sand', 'snow'].indexOf(name);
    const { albedo: albTex, normal: nrmTex, arm: armTex } = layers;

    // planar sample of one layer with two scales to hide tiling
    const sampleLayer = (layer, uv, macro) => {
      const a1 = texture(albTex, uv).depth(layer), a2 = texture(albTex, uv.mul(0.23).add(0.37)).depth(layer);
      const n1 = texture(nrmTex, uv).depth(layer), n2 = texture(nrmTex, uv.mul(0.23).add(0.37)).depth(layer);
      const r1 = texture(armTex, uv).depth(layer), r2 = texture(armTex, uv.mul(0.23).add(0.37)).depth(layer);
      return { alb: mix(a1.rgb, a2.rgb, macro), nrm: mix(n1.xyz, n2.xyz, macro).mul(2).sub(1), arm: mix(r1.xyz, r2.xyz, macro) };
    };

    const surface = Fn(() => {
      const wp = positionWorld;
      const xz = wp.xz;
      const h = wp.y;
      const n = nrmAt(xz).toVar();
      const slope = float(1).sub(n.y);
      const nz = noise(xz.mul(1 / 211)).toVar();
      const nz2 = noise(xz.mul(1 / 37.3)).toVar();
      const macro = smoothstep(0.3, 0.7, noise(xz.mul(1 / 83)).y);
      const shore = texture(this.sdfTex, xz.div(SHORE.size).add(0.5)).x; // + over water

      // ---- mountain-scale erosion the heightfield is too coarse for: gullies and ridges fluting the slopes
      // down the fall line (noise stretched vertically in the dominant biplanar projection); height in metres
      const alongX = abs(n.x).greaterThan(abs(n.z));
      const fu = select(alongX, xz.y, xz.x), T = select(alongX, vec3(0, 0, 1), vec3(1, 0, 0));
      // ridged profile: knife-edge crests between V-shaped couloirs
      const flute = (s, l, a, d) => {
        const q = vec2(fu.div(s), h.div(l)), e = vec2(d / s, 0);
        const r = (o) => float(1).sub(abs(noise(q.add(o)).y.sub(0.5)).mul(4)).mul(a);
        return { h: r(vec2(0)), d: r(e).sub(r(e.negate())).div(2 * d) };
      };
      const g1 = flute(600, 4200, 26, 3), g2 = flute(170, 1300, 8, 1);
      const steepK = smoothstep(0.1, 0.4, slope);
      const gullyH = g1.h.add(g2.h).mul(steepK);
      const gully = smoothstep(-4, -16, gullyH);

      // ---- layer weights (height/slope/altitude rules)
      const rockW = smoothstep(0.28, 0.42, slope.add(nz.x.sub(0.5).mul(0.12)));
      // snow on gentle high ground, and lingering into summer in shaded couloirs a little lower
      const snowG = smoothstep(U.snowLine.sub(250), U.snowLine.add(200), h.add(nz.y.sub(0.5).mul(300))).mul(gully).mul(float(1).sub(smoothstep(0.5, 0.7, slope)));
      const snowW = max(smoothstep(U.snowLine.add(nz.y.sub(0.5).mul(500)), U.snowLine.add(160).add(nz.y.sub(0.5).mul(500)), h).mul(float(1).sub(smoothstep(0.32, 0.5, slope))), snowG);
      const treeLine = float(1050).add(nz.x.sub(0.5).mul(320));
      // dense forest below the tree line except on steep ground and in meadow clearings
      const ruleW = smoothstep(0.3, 0.42, nz.y.add(nz2.z.mul(0.2))).mul(float(1).sub(smoothstep(treeLine.sub(200), treeLine, h)))
        .mul(float(1).sub(smoothstep(0.3, 0.45, slope))).mul(smoothstep(1.5, 6, h));
      // inside the scattered region the forest floor sits exactly under the trees
      const cover = this.canopy ? texture(this.canopy, xz.div(DETAIL.size).add(0.5)).x : float(0);
      const inScatter = float(1).sub(smoothstep(DETAIL.size / 2 - 500, DETAIL.size / 2 - 100, max(abs(xz.x), abs(xz.y))));
      const forestW = mix(ruleW, smoothstep(0.12, 0.45, cover), this.canopy ? inScatter : float(0)).toVar();
      const screeW = smoothstep(0.2, 0.3, slope).mul(0.8).add(smoothstep(treeLine, treeLine.add(300), h).mul(0.5));
      const beach = float(1).sub(smoothstep(0.6, 2.8, h.add(nz2.x.mul(1.5))));
      const sandy = smoothstep(0.38, 0.62, nz.x);
      const under = float(1).sub(smoothstep(-2.5, -0.4, h.add(nz2.y)));
      const deep = smoothstep(-9, -3, h).oneMinus(); // 1 when deeper than ~9m

      // choose two ground layers + weights
      const gA = select(forestW.greaterThan(0.5), float(L('forest')), float(L('grass')));
      const gB = select(under.greaterThan(0.5), select(deep.greaterThan(0.5), float(L('mud')), select(sandy.greaterThan(0.5), float(L('sand')), float(L('pebbles')))),
        select(beach.greaterThan(0.01), select(sandy.greaterThan(0.5), float(L('sand')), float(L('pebbles'))),
          select(snowW.greaterThan(0.01), float(L('snow')), float(L('scree')))));
      const wB = max(max(beach, under), max(snowW, screeW)).toVar();

      const uv = xz.mul(1 / 4.5);
      const A = sampleLayer(int(gA), uv, macro);
      const B = sampleLayer(int(gB), uv.mul(1.15).add(0.5), macro);
      // height-aware blend using AO as a height proxy
      const bw = saturate(wB.mul(2).sub(1).add(B.arm.x.sub(A.arm.x).mul(0.6)).mul(2.5).add(0.5)).mul(smoothstep(0, 0.25, wB));

      // the scanned forest-floor and sand read too bright and orange: forest floor is dark litter with moss
      // patches, lake sand is grey granite sand
      const aAlb = select(gA.equal(float(L('forest'))), A.alb.mul(mix(vec3(0.42, 0.4, 0.36), vec3(0.3, 0.44, 0.22), smoothstep(0.45, 0.75, nz2.z))), A.alb);
      const bAlb = select(gB.equal(float(L('sand'))), mix(vec3(dot(B.alb, vec3(0.3, 0.59, 0.11))), B.alb, 0.5).mul(0.8), B.alb);
      const alb = mix(aAlb, bAlb, bw).toVar();
      const tn = mix(A.nrm, B.nrm, bw).toVar();
      const arm = mix(A.arm, B.arm, bw).toVar();

      // ---- rock: biplanar (dominant two axes) on steep ground, with strata banding
      const an = abs(n);
      const ruvX = wp.zy.mul(1 / 9), ruvZ = wp.xy.mul(1 / 9);
      const useX = an.x.greaterThan(an.z);
      const ruv = select(useX, ruvX, ruvZ);
      const rLayer = select(nz2.w.greaterThan(0.55), int(L('rock2')), int(L('rock')));
      const ra = texture(albTex, ruv).depth(rLayer).rgb;
      const rn = texture(nrmTex, ruv).depth(rLayer).xyz.mul(2).sub(1);
      const rr = texture(armTex, ruv).depth(rLayer).xyz;
      // strata bands, faded out before they alias into contour lines
      const strata = sin(h.mul(0.9).add(nz.x.mul(9)).add(nz2.y.mul(3))).mul(0.5).add(0.5).mul(smoothstep(900, 250, length(positionView)));
      // alpine limestone/granite reads grey: pull the scan colours toward their luminance
      const rl = dot(ra, vec3(0.3, 0.59, 0.11));
      const rockAlb = mix(vec3(rl), ra, 0.35).mul(0.9).mul(mix(1, 0.86, strata)).mul(mix(0.8, 1.05, nz.z)).toVar();
      // dark water-stain streaks down steep faces
      rockAlb.mulAssign(mix(1, 0.68, smoothstep(0.58, 0.74, noise(vec2(fu.div(60), h.div(900))).w).mul(smoothstep(0.45, 0.7, slope))));
      const rw = rockW.mul(float(1).sub(under.mul(0.6))).mul(float(1).sub(snowG));

      alb.assign(mix(alb, rockAlb, rw));
      arm.assign(mix(arm, rr, rw));

      // ---- normal: UDN blend in world space
      const groundN = normalize(vec3(n.x.add(tn.x.mul(0.9)), n.y, n.z.add(tn.y.mul(0.9))));
      const rockN = select(useX,
        normalize(vec3(n.x, n.y.add(rn.y.mul(0.8)), n.z.add(rn.x.mul(0.8)))),
        normalize(vec3(n.x.add(rn.x.mul(0.8)), n.y.add(rn.y.mul(0.8)), n.z)));
      const N = normalize(mix(groundN, rockN, rw).sub(T.mul(g1.d.add(g2.d).mul(steepK)))).toVar();

      // ---- macro colour variation and distant forest canopy
      const big = noise(xz.mul(1 / 1900)).x;
      alb.mulAssign(mix(0.78, 1.18, big).mul(mix(0.9, 1.08, nz.w)));
      const distCam = length(positionView);
      // forest canopy colour where tree instances end (canopyStart is set by the vegetation system)
      const canopy = forestW.mul(float(1).sub(rw)).mul(smoothstep(U.canopyStart, U.canopyStart.mul(1.6).add(50), distCam)).mul(0.92);
      const leafy = smoothstep(0.55, 0.75, big.add(nz.w.mul(0.3)));
      alb.assign(mix(alb, mix(vec3(0.028, 0.045, 0.026), vec3(0.06, 0.075, 0.03), leafy).mul(mix(0.75, 1.25, nz2.x)), canopy));
      // ridges catch light-coloured bare rock, couloirs stay dark and damp, holding shrubs below the high ground
      alb.mulAssign(mix(1, mix(0.7, 1.12, smoothstep(-20, 18, gullyH)), steepK.mul(float(1).sub(snowG))));
      const shrubs = gully.mul(steepK).mul(float(1).sub(smoothstep(treeLine.add(250), treeLine.add(700), h))).mul(smoothstep(0.35, 0.6, nz2.x.add(nz.y.mul(0.3)))).mul(float(1).sub(snowG));
      alb.assign(mix(alb, vec3(0.05, 0.066, 0.03).mul(mix(0.8, 1.3, nz.w)), shrubs.mul(0.8)));

      // ---- wetness: shoreline band, underwater, rain
      const wetLine = float(0.35).add(sin(U.time.mul(0.9).add(shore.mul(0.8))).mul(0.12));
      const wet = max(max(float(1).sub(smoothstep(wetLine, wetLine.add(0.9), h)), U.wetness.mul(float(1).sub(snowW))), under).toVar();
      alb.mulAssign(mix(1, 0.55, wet.mul(float(1).sub(rw.mul(0.4)))));
      const rough = mix(arm.y, 0.18, wet.mul(0.85)).toVar();

      // ---- underwater caustics
      const depth = h.negate();
      const cuv = xz.mul(0.55);
      const c1 = noise(cuv.add(vec2(U.time.mul(0.05), U.time.mul(0.03)))).z;
      const c2 = noise(cuv.mul(1.31).sub(vec2(U.time.mul(0.04), U.time.mul(-0.05)))).z;
      const caustic = pow(saturate(float(1).sub(abs(c1.sub(c2)).mul(3.2))), 6).mul(smoothstep(0.05, 0.6, depth)).mul(saturate(float(1).sub(depth.div(9))));
      alb.addAssign(caustic.mul(U.causticStrength).mul(0.55).mul(max(U.sunDir.y, 0)));

      // debug view (?dbg): red rock, green forest, blue shore/underwater, white snow
      alb.assign(mix(alb, vec3(rw, forestW.mul(float(1).sub(rw)), max(beach, under)).add(snowW).mul(0.5), U.debug));
      const viewN = cameraViewMatrix.mul(vec4(N, 0)).xyz;
      return Surf(alb, rough, viewN, arm.x.mul(float(1).sub(cover.mul(0.55))).mul(mix(1, 0.5, gully.mul(steepK))));
    });

    const S = surface().toVar();
    m.colorNode = vec4(S.get('albedo'), 1);
    m.roughnessNode = S.get('rough');
    m.normalNode = S.get('normal');
    m.aoNode = S.get('ao');
    return m;
  }
}
