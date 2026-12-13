// Shared hull shape (5.4 m deep-V runabout) used by both the mesh and the physics.
// Local frame: +z bow, +y up, x across; t = 0 at the transom, t = 1 at the bow.
export const HULL = {
  length: 5.4,
  transomZ: -2.7,
  mass: 950,
  cg: [0, 0.12, -0.85],
};

const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Half beam at the sheer, keel height, sheer height, deadrise (rad), half beam at the chine.
export function section(t) {
  const hb = 1.04 * Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, t - 0.38) / 0.62, 2.1))) * (0.92 + 0.08 * sm(0, 0.3, t));
  const keel = -0.3 + 0.36 * Math.pow(Math.max(0, t - 0.62) / 0.38, 1.9);
  const sheer = 0.5 + 0.22 * Math.pow(t, 2.2);
  const deadrise = (18 + 30 * Math.pow(Math.max(0, t - 0.3) / 0.7, 1.4)) * Math.PI / 180;
  const chine = hb * (0.8 - 0.25 * sm(0.75, 1, t));
  return { hb, keel, sheer, deadrise, chine };
}

export const zAt = (t) => HULL.transomZ + t * HULL.length;
export const tAt = (z) => (z - HULL.transomZ) / HULL.length;
