// Hemi-octahedral impostor bake: an N x N grid of orthographic views over the upper hemisphere,
// albedo (+coverage) and object-space normal (+AO) per view. At runtime the three nearest views are blended.
import * as THREE from 'three/webgpu';
import { Fn, vec4, texture, uv, attribute, positionGeometry, normalGeometry } from 'three/tsl';

export const IMP = { N: 8, FW: 128, FH: 256 };

// direction toward the viewer of frame (i, j); frames sit on grid vertices so the outer ring is the horizon
export function frameDir(i, j, N, out = new THREE.Vector3()) {
  const ux = i / (N - 1) * 2 - 1, uy = j / (N - 1) * 2 - 1;
  const x = (ux + uy) * 0.5, z = (ux - uy) * 0.5;
  return out.set(x, 1 - Math.abs(x) - Math.abs(z), z).normalize();
}

// self-check: the runtime encode (o = d / |d|_1; g = (o.x + o.z, o.x - o.z)) inverts frameDir
for (const [i, j] of [[0, 0], [3, 5], [7, 2]]) {
  const d = frameDir(i, j, 8), s = Math.abs(d.x) + Math.abs(d.y) + Math.abs(d.z);
  const gi = ((d.x + d.z) / s * 0.5 + 0.5) * 7, gj = ((d.x - d.z) / s * 0.5 + 0.5) * 7;
  console.assert(Math.abs(gi - i) < 1e-4 && Math.abs(gj - j) < 1e-4, 'impostor frame encoding mismatch', i, j, gi, gj);
}

// model: { bark, leaves (geometries), H, R }; albedo fns from treeShading
export function bakeImpostor(renderer, model, { barkAlbedo, atlas }, { N, FW, FH } = IMP) {
  const W = N * FW, H = N * FH;
  const { hw, hh, cy } = model.bounds;
  const target = (srgb) => {
    const rt = new THREE.RenderTarget(W, H, { type: THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    rt.texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    rt.texture.mipmapsAutoUpdate = false;
    return rt;
  };
  const out = { albedo: target(true), normal: target(false) };
  const tmp = new THREE.RenderTarget(FW, FH, { type: THREE.UnsignedByteType, depthBuffer: true });
  tmp.texture.colorSpace = THREE.SRGBColorSpace;
  const tmpN = new THREE.RenderTarget(FW, FH, { type: THREE.UnsignedByteType, depthBuffer: true });

  const leafA = texture(atlas, uv());
  const mats = {
    albedo: [
      new THREE.MeshBasicNodeMaterial({ colorNode: vec4(barkAlbedo(uv(), attribute('color', 'vec3'), positionGeometry.y), 1) }),
      new THREE.MeshBasicNodeMaterial({ colorNode: vec4(leafA.rgb, 1), maskNode: leafA.a.greaterThan(0.5), side: THREE.DoubleSide }),
    ],
    normal: [
      new THREE.MeshBasicNodeMaterial({ colorNode: vec4(normalGeometry.mul(0.5).add(0.5), attribute('aux', 'vec2').x) }),
      new THREE.MeshBasicNodeMaterial({ colorNode: vec4(normalGeometry.mul(0.5).add(0.5), attribute('aux', 'vec2').x), maskNode: leafA.a.greaterThan(0.5), side: THREE.DoubleSide }),
    ],
  };
  const scene = new THREE.Scene();
  const bark = new THREE.Mesh(model.bark), leaves = new THREE.Mesh(model.leaves);
  bark.frustumCulled = leaves.frustumCulled = false;
  scene.add(bark, leaves);
  const cam = new THREE.OrthographicCamera(-hw, hw, hh, -hh, 1, 400);
  const center = new THREE.Vector3(0, cy, 0), d = new THREE.Vector3();
  const blitMat = new THREE.MeshBasicNodeMaterial({ depthTest: false, depthWrite: false, blending: THREE.NoBlending });
  const blit = new THREE.QuadMesh(blitMat);

  const prev = { rt: renderer.getRenderTarget(), autoClear: renderer.autoClear, color: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha() };
  // clear colours: transparent texels carry a plausible colour/normal so filtering doesn't fringe
  const clears = { albedo: [new THREE.Color(0.05, 0.075, 0.04), 0], normal: [new THREE.Color(0.5, 1, 0.5), 0.6] };
  for (const pass of ['albedo', 'normal']) {
    const rt = out[pass], src = pass === 'albedo' ? tmp : tmpN;
    renderer.autoClear = true;
    renderer.setRenderTarget(rt);
    renderer.setClearColor(clears[pass][0], 0);
    renderer.clear();
    bark.material = mats[pass][0]; leaves.material = mats[pass][1];
    blitMat.colorNode = texture(src.texture, uv());
    blitMat.needsUpdate = true;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      frameDir(i, j, N, d);
      cam.position.copy(center).addScaledVector(d, 200);
      cam.up.set(0, 1, 0);
      cam.lookAt(center);
      renderer.autoClear = true;
      renderer.setClearColor(clears[pass][0], clears[pass][1]);
      renderer.setRenderTarget(src);
      renderer.render(scene, cam);
      renderer.autoClear = false;
      renderer.setRenderTarget(rt);
      rt.viewport.set(i * FW, j * FH, FW, FH);
      rt.scissor.set(i * FW, j * FH, FW, FH);
      rt.scissorTest = true;
      rt.texture.mipmapsAutoUpdate = i === N - 1 && j === N - 1;
      blit.render(renderer);
    }
    rt.viewport.set(0, 0, W, H); rt.scissorTest = false;
  }
  renderer.setRenderTarget(prev.rt);
  renderer.autoClear = prev.autoClear;
  renderer.setClearColor(prev.color, prev.alpha);
  tmp.dispose(); tmpN.dispose();
  for (const m of [...mats.albedo, ...mats.normal, blitMat]) m.dispose();
  return { albedo: out.albedo.texture, normal: out.normal.texture, rt: out, hw, hh, cy, N };
}
