import * as THREE from 'three/webgpu';
import { Fn, uniform, uv, vec2, vec4, float, texture, max, min, abs, saturate, length, select, Loop } from 'three/tsl';
import { DETAIL, FAR } from './config.js';
import { floatTexture } from './textures.js';

// Terrain sun/moon shadows: every texel marches the heightfield toward the light once per light move.
// Water texels start at the water surface, so the lake gets the shadows of the surrounding ridges.
export class SunShadow {
  constructor(data, lightDir, { size = 16384, res = 1024 } = {}) {
    this.size = size;
    this.lightDir = lightDir; // uniform vec3 shared with the sky
    this.rt = new THREE.RenderTarget(res, res, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    const det = floatTexture(data.detail, DETAIL.res, DETAIL.res, { filter: true, half: true });
    const far = floatTexture(data.far, FAR.res, FAR.res, { filter: true, half: true });
    // texel centres sit on the heightmap grid points
    const at = (tex, g, p) => texture(tex, p.div(g.size).add(0.5).mul((g.res - 1) / g.res).add(0.5 / g.res)).level(0).x;
    const H = (p) => select(max(abs(p.x), abs(p.y)).lessThan(DETAIL.size / 2 - 64), at(det, DETAIL, p), at(far, FAR, p));

    const mat = new THREE.MeshBasicNodeMaterial();
    mat.fragmentNode = Fn(() => {
      const L = this.lightDir;
      const xz = uv().sub(0.5).mul(size);
      const lh = max(length(L.xz), 1e-4);
      const dir = L.xz.div(lh), tanE = L.y.div(lh);
      const h0 = max(H(xz), 0).add(0.6);
      const vis = float(1).toVar(), t = float(6).toVar();
      Loop(64, () => {
        const d = h0.add(t.mul(tanE)).sub(H(xz.add(dir.mul(t))));
        vis.assign(min(vis, saturate(d.div(t.mul(0.02)).add(0.5)))); // penumbra widens with distance
        t.mulAssign(1.115);
      });
      return vec4(select(L.y.greaterThan(-0.02), vis, float(0)), 0, 0, 1);
    })();
    this.quad = new THREE.QuadMesh(mat);
    this._last = new THREE.Vector3(9, 9, 9);
  }

  update(renderer) {
    const L = this.lightDir.value;
    if (L.distanceTo(this._last) < 0.0015) return;
    this._last.copy(L);
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(this.rt);
    this.quad.render(renderer);
    renderer.setRenderTarget(prev);
  }

  // Shadow factor at a world position (1 = lit); outside the covered area everything is lit.
  node() {
    const tex = this.rt.texture, size = this.size;
    return Fn(([p]) => {
      const q = p.xz.div(size).add(0.5);
      return select(max(abs(q.x.sub(0.5)), abs(q.y.sub(0.5))).lessThan(0.499), texture(tex, q).x, float(1));
    });
  }
}
