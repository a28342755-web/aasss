// Shore props: scanned rocks (dark and glossy in the splash zone) and procedural reed / sedge clumps
// swaying in the wind. Both are Scatter instances fed by the terrain worker's rock and reed records.
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  positionWorld, positionLocal, positionGeometry, normalGeometry, materialColor, materialRoughness, cameraViewMatrix,
  smoothstep, mix, float, vec2, vec3, vec4, sin, dot, length, normalize,
} from 'three/tsl';
import { mulberry32 } from '../core/noise.js';
import { Scatter } from './Scatter.js';
import { ign } from './Forest.js';
import { withPrev } from '../core/post.js';

// dithered dissolve over the last 20% of the draw radius (distance from the main camera, also in the shadow pass)
const fadeMask = (u, R) => ign().greaterThanEqual(smoothstep(R * 0.8, R, length(positionWorld.xz.sub(u.mainCam.xz))));

export async function createRocks(rec, u) {
  const R = 450, loader = new GLTFLoader(), mats = new Map(), parts = [];
  const files = ['namaqualand_boulder_02', 'rock_07', 'rock_09', 'rock_moss_set_02'];
  const gltfs = await Promise.all(files.map((f) => loader.loadAsync(`assets/models/${f}.glb`)));
  for (const g of gltfs) g.scene.traverse((o) => {
    if (!o.isMesh) return;
    // normalise every scan to a 1 m footprint standing on y = 0, so the record's size is metres
    const geo = o.geometry.clone(); geo.computeBoundingBox();
    const b = geo.boundingBox, k = 1 / Math.max(b.max.x - b.min.x, b.max.z - b.min.z);
    geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2).scale(k, k, k);
    if (!mats.has(o.material)) mats.set(o.material, rockMaterial(o.material, u, R));
    parts.push({ geometry: geo, material: mats.get(o.material), castShadow: true, h: (b.max.y - b.min.y) * k });
  });
  const e = new THREE.Euler(), q = new THREE.Quaternion(), t = new THREE.Vector3(), s = new THREE.Vector3();
  const variant = (i) => rec[i * 8 + 5] % parts.length;
  return new Scatter(rec, parts, {
    radius: R, height: 4, variant,
    matrix: (i, m) => {
      // the scans are flat-ish: scale up and stretch a little vertically so shore boulders stand out of the water
      const o = i * 8, big = rec[o + 3] * 1.5, r = rec[o + 6], vy = 1 + 0.4 * ((r * 3.7) % 1);
      const sink = Math.min(0.5, 0.15 + 0.6 * rec[o + 7]) * parts[variant(i)].h * big * vy;
      e.set((r - 0.5) * 0.5, rec[o + 4], ((r * 7.31) % 1 - 0.5) * 0.5);
      m.compose(t.set(rec[o], rec[o + 1] - sink, rec[o + 2]), q.setFromEuler(e), s.set(big, big * vy, big));
    },
  });
}

function rockMaterial(src, u, R) {
  const m = new THREE.MeshStandardNodeMaterial({ map: src.map, normalMap: src.normalMap, normalScale: src.normalScale, roughnessMap: src.roughnessMap, metalness: 0 });
  const wet = float(1).sub(smoothstep(0.1, 0.8, positionWorld.y)); // splash zone above the waterline (y = 0) and below
  m.colorNode = materialColor.mul(mix(1, 0.5, wet));
  m.roughnessNode = mix(materialRoughness, 0.2, wet.mul(0.8));
  m.maskNode = fadeMask(u, R);
  m.positionNode = withPrev(positionLocal); // the instance list is rebuilt per frame: no valid previous matrices
  return m;
}

export function createReeds(rec, u) {
  const R = 300, rng = mulberry32(4242), mats = [reedMaterial(u, R), reedMaterial(u, R)], parts = [];
  for (let type = 0; type < 2; type++) for (let k = 0; k < 3; k++) parts.push({ geometry: reedClump(rng, type === 0), material: mats[type] });
  return new Scatter(rec, parts, {
    radius: R, height: 3,
    variant: (i) => rec[i * 8 + 5] * 3 + Math.min(2, Math.floor(rec[i * 8 + 6] * 3)),
    // no rotation: clumps are radially random already, and unrotated normals keep the shader simple
    matrix: (i, m) => { const o = i * 8, sc = rec[o + 3]; m.makeScale(sc, sc, sc).setPosition(rec[o], rec[o + 1], rec[o + 2]); },
  });
}

function reedMaterial(u, R) {
  const m = new THREE.MeshPhysicalNodeMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide });
  m.specularIntensityNode = float(0.3);
  // bend grows with height^2; phase from the instanced position so neighbouring blades and clumps differ
  const y = positionGeometry.y, ph = dot(positionLocal.xz, vec2(0.37, 0.29));
  const sway = sin(u.time.mul(1.9).add(ph)).mul(0.6).add(sin(u.time.mul(0.7).add(ph.mul(0.3))).mul(0.4)).add(0.5);
  const k = u.windAmp.mul(13).min(0.1);
  m.positionNode = withPrev(positionLocal.add(vec3(u.windDir.x, 0, u.windDir.y).mul(y.mul(y).mul(k).mul(sway))));
  // soft clump normal (outward + up) on both faces, instead of flipping per blade side
  m.normalNode = normalize(cameraViewMatrix.mul(vec4(normalGeometry, 0)).xyz);
  m.maskNode = fadeMask(u, R);
  return m;
}

// one clump of tapered blades (tall: reeds with a few cattail heads standing in water; else: shore sedge tussock)
function reedClump(rng, tall) {
  const P = [], N = [], C = [], I = [];
  const lerp3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const strip = (bx, bz, ox, oz, H, lean, w0, tw, cols, segs = 5) => {
    const base = P.length / 3, sx = Math.cos(tw), sz = Math.sin(tw);
    const nl = Math.hypot(ox * 0.8, 0.6, oz * 0.8), nx = ox * 0.8 / nl, ny = 0.6 / nl, nz = oz * 0.8 / nl;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs, bend = lean * t * t * H;
      const cx = bx + ox * bend, cy = H * t * (1 - 0.3 * lean * t), cz = bz + oz * bend;
      const w = w0 * Math.pow(1 - t, 0.6) + 0.0015;
      P.push(cx - sx * w, cy, cz - sz * w, cx + sx * w, cy, cz + sz * w);
      N.push(nx, ny, nz, nx, ny, nz);
      const c = t < 0.5 ? lerp3(cols[0], cols[1], t * 2) : lerp3(cols[1], cols[2], t * 2 - 1);
      C.push(...c, ...c);
      if (s) { const a = base + (s - 1) * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
  };
  const n = tall ? 46 : 42;
  for (let b = 0; b < n; b++) {
    const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * (tall ? 0.55 : 0.16), ox = Math.cos(a), oz = Math.sin(a);
    const v = 0.8 + rng() * 0.4, dry = rng() < (tall ? 0.35 : 0.25);
    const tip = dry ? [0.16, 0.13, 0.06] : (tall ? [0.07, 0.11, 0.03] : [0.06, 0.1, 0.03]);
    const cols = (tall ? [[0.1, 0.09, 0.05], [0.06, 0.1, 0.03], tip] : [[0.06, 0.07, 0.03], [0.05, 0.09, 0.025], tip]).map((c) => c.map((x) => x * v));
    if (tall) strip(r * ox, r * oz, ox, oz, 1.0 + rng() * 1.2, 0.1 + rng() * 0.25, 0.012 + rng() * 0.008, rng() * Math.PI, cols);
    else strip(r * ox, r * oz, ox, oz, 0.3 + rng() * 0.5, 0.3 + rng() * 0.5, 0.004 + rng() * 0.004, rng() * Math.PI, cols);
  }
  if (tall) for (let k = 0; k < 3; k++) { // cattails: thin stalk + crossed brown head
    const a = rng() * Math.PI * 2, r = rng() * 0.4, x = r * Math.cos(a), z = r * Math.sin(a), H = 1.6 + rng() * 0.6;
    strip(x, z, 0, 0, H, 0, 0.004, rng() * Math.PI, [[0.08, 0.08, 0.04], [0.07, 0.09, 0.035], [0.08, 0.09, 0.04]], 3);
    for (const tw of [0, Math.PI / 2]) {
      const p0 = P.length / 3;
      strip(x, z, 0, 0, 0.22, 0, 0.014, tw, [[0.05, 0.03, 0.015], [0.06, 0.035, 0.018], [0.05, 0.03, 0.015]], 1);
      for (let i = p0 * 3 + 1; i < P.length; i += 3) P[i] += H - 0.3; // lift the head to the stalk top
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setIndex(I);
  return g;
}
