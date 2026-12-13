// Instanced props (rocks, reeds): one InstancedMesh per variant, refilled each frame from precomputed
// matrices of the 64 m cells near the camera that are in view or in the mirrored view (water reflections).
import * as THREE from 'three/webgpu';
import { DETAIL } from '../world/config.js';

const CELL = 64, NCX = DETAIL.size / CELL, NC = NCX * NCX;

export class Scatter {
  // rec: stride-8 records [x, y, z, ...]; variant(i) -> index into parts; matrix(i, m4) writes instance i's transform
  constructor(rec, parts, { radius, variant, matrix, height }) {
    this.radius = radius; this.height = height;
    const n = rec.length / 8, NV = parts.length;
    const key = new Int32Array(n), cnt = new Int32Array(NV * NC + 1), cap = new Int32Array(NV);
    this.ylo = new Float32Array(NC).fill(1e9); this.yhi = new Float32Array(NC).fill(-1e9);
    for (let i = 0; i < n; i++) {
      const cx = Math.floor(rec[i * 8] / CELL + NCX / 2), cz = Math.floor(rec[i * 8 + 2] / CELL + NCX / 2);
      if (cx < 0 || cz < 0 || cx >= NCX || cz >= NCX) { key[i] = -1; continue; }
      const c = cz * NCX + cx, v = variant(i), y = rec[i * 8 + 1];
      key[i] = v * NC + c; cnt[key[i] + 1]++; cap[v]++;
      this.ylo[c] = Math.min(this.ylo[c], y); this.yhi[c] = Math.max(this.yhi[c], y);
    }
    for (let k = 1; k <= NV * NC; k++) cnt[k] += cnt[k - 1];
    this.start = cnt;
    const fill = cnt.slice(), m4 = new THREE.Matrix4();
    this.mats = new Float32Array(cnt[NV * NC] * 16);
    for (let i = 0; i < n; i++) if (key[i] >= 0) { matrix(i, m4); m4.toArray(this.mats, fill[key[i]]++ * 16); }
    this.group = new THREE.Group();
    this.meshes = parts.map(({ geometry, material, castShadow = false }, v) => {
      const mesh = new THREE.InstancedMesh(geometry, material, Math.max(cap[v], 1));
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = castShadow; mesh.receiveShadow = true;
      this.group.add(mesh);
      return mesh;
    });
    this._fr = new THREE.Frustum(); this._m = new THREE.Matrix4(); this._box = new THREE.Box3();
    this.stats = 0;
  }

  update(camera) {
    const fr = this._fr.setFromProjectionMatrix(this._m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
    const p = camera.position, R = this.radius, b = this._box, NV = this.meshes.length;
    const lo = (v) => Math.max(0, Math.floor((v - R) / CELL + NCX / 2)), hi = (v) => Math.min(NCX - 1, Math.floor((v + R) / CELL + NCX / 2));
    const counts = new Array(NV).fill(0);
    for (let cz = lo(p.z), cz1 = hi(p.z); cz <= cz1; cz++) {
      for (let cx = lo(p.x), cx1 = hi(p.x); cx <= cx1; cx++) {
        const c = cz * NCX + cx;
        if (this.ylo[c] > this.yhi[c]) continue;
        const x0 = (cx - NCX / 2) * CELL, z0 = (cz - NCX / 2) * CELL;
        const dx = Math.max(x0 - p.x, 0, p.x - x0 - CELL), dz = Math.max(z0 - p.z, 0, p.z - z0 - CELL);
        if (dx * dx + dz * dz > R * R) continue;
        b.min.set(x0, this.ylo[c] - 1, z0); b.max.set(x0 + CELL, this.yhi[c] + this.height, z0 + CELL);
        if (!fr.intersectsBox(b)) { // mirrored about the water plane: still needed for reflections
          b.min.y = -this.yhi[c] - this.height; b.max.y = 1 - this.ylo[c];
          if (!fr.intersectsBox(b)) continue;
        }
        for (let v = 0; v < NV; v++) {
          const a = this.start[v * NC + c], e = this.start[v * NC + c + 1];
          if (e > a) { this.meshes[v].instanceMatrix.array.set(this.mats.subarray(a * 16, e * 16), counts[v] * 16); counts[v] += e - a; }
        }
      }
    }
    this.stats = 0;
    this.meshes.forEach((m, v) => {
      m.count = counts[v]; this.stats += counts[v];
      m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, counts[v] * 16); m.instanceMatrix.needsUpdate = true;
    });
  }
}
