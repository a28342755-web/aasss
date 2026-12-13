// Albedo functions shared by the runtime tree materials and the impostor bake, so both match exactly.
import { Fn, texture, vec2, vec3, mix, dot, smoothstep } from 'three/tsl';
import { loadTextureArray } from '../world/textures.js';

const LUMA = vec3(0.3, 0.59, 0.11);
const LAYER = { pine: 0, conifer: 1, birch: 1, broad: 1 };

export async function loadBark() {
  const names = ['bark_pine', 'bark_brown'];
  const [albedo, normal, arm] = await Promise.all([
    loadTextureArray(names.map((n) => `assets/tex/${n}_diff.jpg`), { srgb: true }),
    loadTextureArray(names.map((n) => `assets/tex/${n}_nor.jpg`)),
    loadTextureArray(names.map((n) => `assets/tex/${n}_arm.jpg`)),
  ]);
  return { albedo, normal, arm, layer: LAYER };
}

// bark colour per kind; col = per-vertex tint (pine's orange upper trunk), y = height in the model
export function barkAlbedo(bark, noiseTex, kind) {
  return Fn(([uv, col, y]) => {
    const a = texture(bark.albedo, uv).depth(LAYER[kind]).rgb;
    if (kind === 'birch') {
      // white papery bark with dark horizontal lenticels and a black fissured base
      const n = texture(noiseTex, uv.mul(vec2(0.35, 2.4)));
      const dash = smoothstep(0.64, 0.7, n.x).mul(smoothstep(0.3, 0.5, n.y));
      const white = vec3(0.6, 0.59, 0.55).mul(dot(a, LUMA).mul(1.5).add(0.6));
      return mix(mix(white, vec3(0.045, 0.04, 0.035), dash.mul(0.85)), a.mul(0.55), smoothstep(2.4, 0.4, y));
    }
    if (kind === 'broad') return mix(vec3(dot(a, LUMA)), a, 0.45).mul(vec3(0.95, 0.94, 0.9)).mul(col);
    if (kind === 'conifer') return a.mul(vec3(0.82, 0.78, 0.76)).mul(col);
    return a.mul(col);
  });
}
