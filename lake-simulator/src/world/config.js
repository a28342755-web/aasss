// World layout, in meters. Water surface is y = 0.
export const WATER_LEVEL = 0;

// High-res heightmap covering the lake and its shores.
export const DETAIL = { size: 8192, res: 2048 }; // 4 m / texel
// Low-res heightmap covering the distant ranges.
export const FAR = { size: 32768, res: 1024 }; // 32 m / texel
// Shore signed-distance field (positive = in water), same extent as DETAIL.
export const SHORE = { size: 8192, res: 1024 };

export const SEED = 1337;

// Quality presets (?q=, or the settings panel). pixelRatio caps the device ratio; post 'low' swaps
// MSAA, motion blur and DoF for FXAA.
export const QUALITY = {
  low:    { pixelRatio: 0.75, reflection: 0.25, shadowMap: 1024, treeDensity: 0.5,  post: 'low' },
  medium: { pixelRatio: 1.0,  reflection: 0.35, shadowMap: 2048, treeDensity: 0.75, post: 'high' },
  high:   { pixelRatio: 1.0,  reflection: 0.5,  shadowMap: 2048, treeDensity: 1.0,  post: 'high' },
  ultra:  { pixelRatio: 1.5,  reflection: 0.75, shadowMap: 4096, treeDensity: 1.0,  post: 'high' },
};
