// World layout, in meters. Water surface is y = 0.
export const WATER_LEVEL = 0;

// High-res heightmap covering the lake and its shores.
export const DETAIL = { size: 8192, res: 2048 }; // 4 m / texel
// Low-res heightmap covering the distant ranges.
export const FAR = { size: 32768, res: 1024 }; // 32 m / texel
// Shore signed-distance field (positive = in water), same extent as DETAIL.
export const SHORE = { size: 8192, res: 1024 };

export const SEED = 1337;

export const QUALITY = {
  low:    { pixelRatio: 0.75, reflection: 0.25, shadowMap: 1024, cascades: 2, treeDensity: 0.45, impostorDist: 4500, motionBlur: false, dof: false, msaa: 0, wakeRes: 256 },
  medium: { pixelRatio: 1.0,  reflection: 0.35, shadowMap: 2048, cascades: 3, treeDensity: 0.7,  impostorDist: 6000, motionBlur: true,  dof: false, msaa: 4, wakeRes: 384 },
  high:   { pixelRatio: 1.0,  reflection: 0.5,  shadowMap: 2048, cascades: 4, treeDensity: 1.0,  impostorDist: 8000, motionBlur: true,  dof: true,  msaa: 4, wakeRes: 512 },
  ultra:  { pixelRatio: 1.5,  reflection: 0.75, shadowMap: 4096, cascades: 4, treeDensity: 1.0,  impostorDist: 9000, motionBlur: true,  dof: true,  msaa: 4, wakeRes: 512 },
};
