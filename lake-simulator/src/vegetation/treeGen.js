// Procedural tree models. Each model is a bark geometry (trunk and branch tubes) and a foliage geometry
// (needle fronds or leaf cards). Foliage normals are "crown normals" (pointing out of the crown volume),
// which shade a tree as a soft volume the way real crowns read from a distance.
import * as THREE from 'three/webgpu';
import { mulberry32 } from '../core/noise.js';
import { SLOT, slotUV } from './foliageAtlas.js';

const V = THREE.Vector3;
const UP = new V(0, 1, 0);
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

class Parts {
  constructor() { this.pos = []; this.nrm = []; this.uv = []; this.aux = []; this.tan = []; this.col = []; this.idx = []; }
  get count() { return this.pos.length / 3; }
  vert(p, n, u, v, t = UP, c = [1, 1, 1]) {
    this.pos.push(p.x, p.y, p.z); this.nrm.push(n.x, n.y, n.z); this.uv.push(u, v);
    this.aux.push(1, 0); this.tan.push(t.x, t.y, t.z); this.col.push(c[0], c[1], c[2]);
    return this.count - 1;
  }
  geometry(withBarkAttrs) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aux', new THREE.Float32BufferAttribute(this.aux, 2)); // x = ambient occlusion, y = flutter weight
    if (withBarkAttrs) {
      g.setAttribute('tangent3', new THREE.Float32BufferAttribute(this.tan, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    }
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

// Tube along a polyline with parallel-transported frames. flare(i, theta) scales the radius (root buttresses).
function tube(B, pts, radii, sides, { uRep = 1, vTile = 1.4, col = () => [1, 1, 1], flare = null } = {}) {
  const n = pts.length, base = B.count;
  let nrm = null, vAcc = 0;
  for (let i = 0; i < n; i++) {
    const t = (i === 0 ? pts[1].clone().sub(pts[0]) : i === n - 1 ? pts[i].clone().sub(pts[i - 1]) : pts[i + 1].clone().sub(pts[i - 1])).normalize();
    if (!nrm) nrm = new V().crossVectors(t, Math.abs(t.y) < 0.95 ? UP : new V(1, 0, 0)).normalize();
    else nrm.sub(t.clone().multiplyScalar(nrm.dot(t))).normalize();
    const bin = new V().crossVectors(t, nrm);
    if (i > 0) vAcc += pts[i].distanceTo(pts[i - 1]);
    const c = col(i / (n - 1), pts[i]);
    for (let j = 0; j <= sides; j++) {
      const th = j / sides * Math.PI * 2, ct = Math.cos(th), st = Math.sin(th);
      const d = nrm.clone().multiplyScalar(ct).addScaledVector(bin, st);
      const r = radii[i] * (flare ? flare(i, th) : 1);
      const tg = nrm.clone().multiplyScalar(-st).addScaledVector(bin, ct);
      B.vert(pts[i].clone().addScaledVector(d, r), d, j / sides * uRep, vAcc / vTile, tg, c);
    }
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < sides; j++) {
    const a = base + i * (sides + 1) + j, b = a + sides + 1;
    B.idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
}

// Foliage strip along a path, rolled around the path; uv spans the slot's twig axis.
function frond(L, path, width, roll, slot) {
  const base = L.count, m = path.length;
  for (let i = 0; i < m; i++) {
    const t = (i === m - 1 ? path[i].clone().sub(path[i - 1]) : path[i + 1].clone().sub(path[i])).normalize();
    const side = new V().crossVectors(t, UP);
    if (side.lengthSq() < 1e-4) side.set(1, 0, 0); else side.normalize();
    const s = side.clone().multiplyScalar(Math.cos(roll)).add(new V().crossVectors(t, side).multiplyScalar(Math.sin(roll)));
    const nc = new V().crossVectors(s, t).normalize();
    const a = i / (m - 1);
    const [u0, v0] = slotUV(slot, a, 0), [u1, v1] = slotUV(slot, a, 1);
    L.vert(path[i].clone().addScaledVector(s, -width / 2), nc, u0, v0);
    L.vert(path[i].clone().addScaledVector(s, width / 2), nc, u1, v1);
  }
  for (let i = 0; i < m - 1; i++) { const a = base + i * 2; L.idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
}

// Single card: twig end at `at`, extending along u for lu, width lv along v.
function card(L, at, u, v, lu, lv, slot) {
  const base = L.count, nc = new V().crossVectors(u, v).normalize();
  for (const [a, b] of [[0, 0], [0, 1], [1, 0], [1, 1]]) {
    const p = at.clone().addScaledVector(u, a * lu).addScaledVector(v, (b - 0.5) * lv);
    const [uu, vv] = slotUV(slot, a, b);
    L.vert(p, nc, uu, vv);
  }
  L.idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
}

// Orient a card at a twig point: faces out of the crown, aligned with the twig.
function cardAt(L, rng, at, twigDir, crownN, size, slot, hang = 0) {
  const nc = crownN.clone().add(new V(rng() - 0.5, rng() - 0.5, rng() - 0.5).multiplyScalar(0.9)).normalize();
  const d = twigDir.clone().lerp(new V(0, -1, 0), hang).normalize();
  let u = d.sub(nc.clone().multiplyScalar(d.dot(nc)));
  if (u.lengthSq() < 1e-4) u = new V().crossVectors(nc, new V(1, 0, 0));
  u.normalize();
  const v = new V().crossVectors(nc, u);
  card(L, at.clone().addScaledVector(u, -size * 0.12), u, v, size, size * (0.8 + 0.3 * rng()), slot);
}

function resample(path, s0, s1, n) { // n+1 points between fractions s0..s1 of a polyline (by index)
  const out = [];
  for (let i = 0; i <= n; i++) {
    const f = lerp(s0, s1, i / n) * (path.length - 1), k = Math.min(path.length - 2, Math.floor(f));
    out.push(path[k].clone().lerp(path[k + 1], f - k));
  }
  return out;
}

// Crown-normal / AO / flutter pass over the foliage vertices, and AO on bark.
function finish(bark, leaves, crown) {
  const p = new V(), n = new V();
  for (let i = 0; i < leaves.count; i++) {
    p.fromArray(leaves.pos, i * 3); n.fromArray(leaves.nrm, i * 3);
    const cn = crown.normal(p);
    if (n.dot(cn) < 0) n.negate();
    n.multiplyScalar(0.25).add(cn).normalize();
    leaves.nrm[i * 3] = n.x; leaves.nrm[i * 3 + 1] = n.y; leaves.nrm[i * 3 + 2] = n.z;
    const [ao, fl] = crown.ao(p);
    leaves.aux[i * 2] = ao; leaves.aux[i * 2 + 1] = fl;
  }
  for (let i = 0; i < bark.count; i++) {
    p.fromArray(bark.pos, i * 3);
    bark.aux[i * 2] = crown.barkAO(p); bark.aux[i * 2 + 1] = 0;
  }
}

// ---------------------------------------------------------------- conifers (spruce, fir)
function conifer(rng, P, lod) {
  const bark = new Parts(), leaves = new Parts();
  const H = P.H, cb = P.crownBase * H, R0 = P.R;
  const prof = (hr) => R0 * Math.pow(Math.max(0, 1 - hr), P.exp) * (1 - 0.3 * Math.exp(-hr * 14));
  const lean = new V((rng() - 0.5) * 0.5, 0, (rng() - 0.5) * 0.5);
  const axisAt = (y) => new V(lean.x * (y / H) ** 2, y, lean.z * (y / H) ** 2);
  const rAt = (y) => P.trunkR * Math.pow(Math.max(0, 1 - y / H), 0.85) + 0.02;
  const nT = lod ? 6 : 14, tp = [], tr = [];
  for (let i = 0; i <= nT; i++) { const y = -0.8 + (H + 0.8) * i / nT; tp.push(axisAt(y)); tr.push(rAt(Math.max(0, y))); }
  tube(bark, tp, tr, lod ? 5 : 9, {
    uRep: 2, flare: (i, th) => 1 + 0.6 * Math.exp(-Math.max(0, tp[i].y) / 0.6) * (0.6 + 0.4 * Math.cos(5 * th + 1.3)),
  });
  let y = cb, w = 0;
  while (y < H - 0.45) {
    const hr = (y - cb) / (H - cb), R = prof(hr);
    const n = P.perWhorl + ((rng() * 2) | 0) - (lod ? 1 : 0);
    const az0 = w * 2.4 + rng();
    for (let k = 0; k < n; k++) {
      const az = az0 + k * 2 * Math.PI / n + (rng() - 0.5) * 0.6;
      const L = Math.max(0.3, R * (0.78 + 0.4 * rng()));
      const pitch = lerp(P.pitchLow, P.pitchTop, Math.pow(hr, 1.3)) + (rng() - 0.5) * 0.3;
      const dir = new V(Math.cos(az), 0, Math.sin(az));
      const b0 = axisAt(y).addScaledVector(dir, rAt(y) * 0.7);
      const seg = lod ? 2 : 4, path = [];
      for (let i = 0; i <= seg; i++) {
        const s = i / seg;
        const dy = L * (Math.tan(pitch) * s - P.droop * (1 - hr * 0.7) * s * s + P.upturn * s * s * s);
        path.push(b0.clone().addScaledVector(dir, L * s).add(new V(0, dy, 0)));
      }
      if (!lod && hr < 0.75) tube(bark, [path[0], path[Math.ceil(seg / 2)]], [rAt(y) * 0.22 + 0.012, 0.01], 3);
      const fp = resample(path, P.bare * (1 - hr * 0.6), 1, seg);
      const fw = L * P.frondW * (lod ? 1.3 : 1);
      if (lod) frond(leaves, fp, fw, (rng() - 0.5) * 0.5, P.slot);
      else { const r = 0.5 + rng() * 0.25; frond(leaves, fp, fw, r, P.slot); frond(leaves, fp, fw * 0.9, -r, P.slot); }
    }
    y += P.step * (0.8 + 0.4 * rng()) * (1 - 0.4 * hr);
    w++;
  }
  // leader: two crossed upright fronds
  const top = axisAt(H + 0.2), lb = axisAt(H - 1.3);
  for (const r of [0, Math.PI / 2]) frond(leaves, [lb, lb.clone().lerp(top, 0.5), top], 0.55, r + Math.PI / 2, P.slot);
  // dead lower branches: bare stubs and twig cards under the live crown
  if (P.dead) for (let yy = 1.4; yy < cb - 0.3; yy += (lod ? 1.2 : 0.55) + rng() * 0.5) {
    const az = rng() * Math.PI * 2, dir = new V(Math.cos(az), -0.25 - rng() * 0.3, Math.sin(az)).normalize();
    const L = 0.5 + rng() * (0.6 + 1.2 * yy / cb);
    const a = axisAt(yy), b = a.clone().addScaledVector(dir, L);
    if (!lod) tube(bark, [a, b], [0.035, 0.008], 3);
    if (rng() < 0.7) card(leaves, a.clone().addScaledVector(dir, 0.1), dir, new V().crossVectors(dir, UP).normalize(), L * 1.1, L * 0.7, SLOT.dead);
  }
  finish(bark, leaves, {
    normal: (p) => {
      const r = new V(p.x - lean.x * (p.y / H) ** 2, 0, p.z - lean.z * (p.y / H) ** 2);
      return r.lengthSq() < 1e-4 ? UP.clone() : r.normalize().add(new V(0, 0.3 + R0 / (H - cb), 0)).normalize();
    },
    ao: (p) => {
      const hr = Math.max(0, (p.y - cb) / (H - cb)), R = Math.max(0.35, prof(hr));
      const rel = Math.hypot(p.x, p.z) / R;
      return [(0.3 + 0.7 * sstep(0.15, 1.05, rel)) * (0.62 + 0.38 * Math.sqrt(hr)), Math.min(1, 0.25 + rel * 0.75)];
    },
    barkAO: (p) => p.y > cb ? 0.35 : lerp(0.75, 0.5, sstep(0, cb, p.y)),
  });
  return { bark, leaves, H, R: R0 * 1.1 };
}

// ---------------------------------------------------------------- broadleaf / pine (recursive branching)
function branching(rng, P, lod) {
  const bark = new Parts(), leaves = new Parts();
  const H = P.H, C = new V(0, P.crown.cy * H, 0), Rh = P.crown.rh * H, Rv = P.crown.rv * H;
  const crownN = (p) => new V((p.x - C.x) / (Rh * Rh), (p.y - C.y) / (Rv * Rv), (p.z - C.z) / (Rh * Rh)).normalize();
  const ell = (p) => Math.sqrt(((p.x - C.x) / Rh) ** 2 + ((p.y - C.y) / Rv) ** 2 + ((p.z - C.z) / Rh) ** 2);
  // trunk with lean and a gentle S-curve
  const lean = new V((rng() - 0.5), 0, (rng() - 0.5)).multiplyScalar(P.lean);
  const wob = rng() * 6;
  const top = P.trunkTop * H;
  const axisAt = (y) => { const f = y / H; return new V(lean.x * f * f + Math.sin(f * 5 + wob) * 0.12 * f, y, lean.z * f * f + Math.cos(f * 4 + wob) * 0.12 * f); };
  const rAt = (y) => P.trunkR * Math.pow(Math.max(0.04, 1 - y / (top * 1.08)), 0.9);
  const nT = lod ? 6 : 12, tp = [], tr = [];
  for (let i = 0; i <= nT; i++) { const y = -0.8 + (top + 0.8) * i / nT; tp.push(axisAt(y)); tr.push(rAt(Math.max(0, y))); }
  const barkCol = (y) => P.barkCol ? P.barkCol(y / H) : [1, 1, 1];
  tube(bark, tp, tr, lod ? 5 : 8, {
    uRep: 2, col: (t, p) => barkCol(p.y),
    flare: (i, th) => 1 + 0.5 * Math.exp(-Math.max(0, tp[i].y) / 0.5) * (0.6 + 0.4 * Math.cos(4 * th + 0.7)),
  });

  const leafAlong = (path, s0, density, size) => {
    const segs = path.length - 1;
    let len = 0; for (let i = 1; i < path.length; i++) len += path[i].distanceTo(path[i - 1]);
    const n = Math.max(1, Math.round(len * density * (lod ? 0.45 : 1)));
    for (let k = 0; k < n; k++) {
      const f = lerp(s0, 1, (k + rng()) / n) * segs, i = Math.min(segs - 1, Math.floor(f));
      const at = path[i].clone().lerp(path[i + 1], f - i);
      const d = path[i + 1].clone().sub(path[i]).normalize();
      const sz = size * (0.75 + 0.5 * rng()) * (lod ? 1.4 : 1);
      if (P.tuft) { // crossed tuft cards pointing along the shoot
        const nc = crownN(at), side = new V().crossVectors(d, nc).normalize();
        const u = d.clone().lerp(nc, 0.25).normalize();
        card(leaves, at, u, side, sz, sz * 0.85, P.slot);
        card(leaves, at, u, new V().crossVectors(u, side).normalize(), sz, sz * 0.85, P.slot);
      } else cardAt(leaves, rng, at, d, crownN(at), sz, P.slot, P.hang);
    }
  };

  // a branch: polyline grown from `o` along `d`, bending toward +y by `bend` per segment
  const grow = (o, d, len, nseg, bend) => {
    const pts = [o.clone()], dir = d.clone();
    for (let i = 0; i < nseg; i++) {
      dir.y += bend; dir.add(new V(rng() - 0.5, rng() - 0.5, rng() - 0.5).multiplyScalar(0.18)).normalize();
      pts.push(pts[i].clone().addScaledVector(dir, len / nseg));
    }
    return pts;
  };
  const perp = (d) => { const a = new V().crossVectors(d, Math.abs(d.y) < 0.9 ? UP : new V(1, 0, 0)).normalize(); return [a, new V().crossVectors(d, a)]; };

  for (let k = 0; k < P.n1; k++) {
    const t = lerp(P.limbStart, P.trunkTop * 0.97, (k + rng() * 0.8) / P.n1);
    const y = t * H, o = axisAt(y);
    const az = k * 2.39996 + rng() * 0.6;
    const ang = lerp(P.a1[0], P.a1[1], Math.pow(1 - (t - P.limbStart) / (P.trunkTop - P.limbStart + 1e-3), 1.2)) + (rng() - 0.5) * 0.25;
    const d = new V(Math.sin(ang) * Math.cos(az), Math.cos(ang), Math.sin(ang) * Math.sin(az));
    // reach the crown envelope
    const dyc = (y - C.y) / Rv, env = Math.sqrt(Math.max(0.05, 1 - dyc * dyc)) * Rh;
    const len = Math.max(0.6, env / Math.max(0.35, Math.sin(ang)) * P.limbLen * (0.8 + 0.4 * rng()));
    const limb = grow(o, d, len, lod ? 3 : 5, P.bend1);
    const r0 = Math.max(0.02, rAt(y) * P.limbR);
    tube(bark, limb, limb.map((_, i) => lerp(r0, 0.012, i / (limb.length - 1))), lod ? 3 : 5, { col: (_, p) => barkCol(p.y) });
    if (P.leafOnLimb) leafAlong(limb, 0.45, P.cards * 0.6, P.card);
    for (let j = 0; j < P.n2; j++) {
      const s = lerp(0.25, 0.95, (j + rng()) / P.n2);
      const f = s * (limb.length - 1), i = Math.min(limb.length - 2, Math.floor(f));
      const o2 = limb[i].clone().lerp(limb[i + 1], f - i);
      const ld = limb[i + 1].clone().sub(limb[i]).normalize();
      const [pa, pb] = perp(ld), th = rng() * Math.PI * 2;
      const a2 = P.a2 + (rng() - 0.5) * 0.3;
      const d2 = ld.clone().multiplyScalar(Math.cos(a2)).add(pa.clone().multiplyScalar(Math.cos(th) * Math.sin(a2))).add(pb.clone().multiplyScalar(Math.sin(th) * Math.sin(a2))).normalize();
      const l2 = len * P.len2 * (1 - s * 0.45) * (0.7 + 0.6 * rng());
      const br = grow(o2, d2, l2, lod ? 2 : 4, P.bend2);
      if (!lod || r0 > 0.06) tube(bark, br, br.map((_, q) => lerp(r0 * 0.45, 0.006, q / (br.length - 1))), 3, { col: (_, p) => barkCol(p.y) });
      leafAlong(br, P.tuft ? 0.55 : 0.2, P.cards, P.card);
      if (!lod && P.n3) for (let q = 0; q < P.n3; q++) {
        const s3 = lerp(0.3, 0.9, (q + rng()) / P.n3), f3 = s3 * (br.length - 1), i3 = Math.min(br.length - 2, Math.floor(f3));
        const o3 = br[i3].clone().lerp(br[i3 + 1], f3 - i3), bd = br[i3 + 1].clone().sub(br[i3]).normalize();
        const [qa] = perp(bd);
        const d3 = bd.clone().add(qa.multiplyScalar(rng() < 0.5 ? -0.9 : 0.9)).add(new V(0, 0.2, 0)).normalize();
        const tw = grow(o3, d3, l2 * 0.45, 2, P.bend2);
        leafAlong(tw, 0.1, P.cards * 1.2, P.card * 0.85);
      }
    }
  }
  if (P.leader) leafAlong([axisAt(top * 0.9), axisAt(top)], 0, P.cards * 2, P.card);
  finish(bark, leaves, {
    normal: crownN,
    ao: (p) => { const e = ell(p), hv = (p.y - (C.y - Rv)) / (2 * Rv); return [(0.3 + 0.7 * sstep(0.25, 1.0, e)) * (0.65 + 0.35 * Math.min(1, Math.max(0, hv))), Math.min(1, e)]; },
    barkAO: (p) => (ell(p) < 1 ? 0.45 : 0.8),
  });
  return { bark, leaves, H, R: Rh * 1.15 };
}

// ---------------------------------------------------------------- species models
// heights are for instance scale 1; trees are scaled 0.4-1.25 by the scatter
export const MODELS = [
  { name: 'spruceA', size: [3.2, 25], kind: 'conifer', bark: 'conifer', trans: 0.25, gen: (rng, lod) => conifer(rng, { H: 25, crownBase: 0.2, R: 2.9, exp: 0.95, step: 0.34, perWhorl: 6, pitchLow: -0.42, pitchTop: 0.5, droop: 0.5, upturn: 0.45, bare: 0.32, frondW: 0.62, trunkR: 0.3, slot: SLOT.spruce, dead: true }, lod) },
  { name: 'spruceB', size: [2.8, 24], kind: 'conifer', bark: 'conifer', trans: 0.25, gen: (rng, lod) => conifer(rng, { H: 24, crownBase: 0.3, R: 2.4, exp: 0.85, step: 0.32, perWhorl: 6, pitchLow: -0.55, pitchTop: 0.35, droop: 0.75, upturn: 0.6, bare: 0.3, frondW: 0.6, trunkR: 0.28, slot: SLOT.spruce, dead: true }, lod) },
  { name: 'fir', size: [3.5, 23], kind: 'conifer', bark: 'conifer', trans: 0.2, gen: (rng, lod) => conifer(rng, { H: 23, crownBase: 0.14, R: 3.1, exp: 0.78, step: 0.4, perWhorl: 5, pitchLow: -0.18, pitchTop: 0.4, droop: 0.12, upturn: 0.22, bare: 0.25, frondW: 0.58, trunkR: 0.3, slot: SLOT.fir, dead: true }, lod) },
  { name: 'pine', size: [5.0, 23.5], kind: 'pine', bark: 'pine', trans: 0.3, gen: (rng, lod) => branching(rng, {
    H: 21, trunkTop: 0.96, trunkR: 0.27, lean: 0.8, limbStart: 0.52, n1: 24, a1: [1.25, 0.7], limbLen: 1.0, limbR: 0.45, bend1: 0.1,
    n2: 6, a2: 0.7, len2: 0.55, bend2: 0.1, n3: 0, cards: 2.6, card: 1.1, tuft: true, leafOnLimb: true, leader: true, hang: 0,
    crown: { cy: 0.79, rh: 0.19, rv: 0.2 }, slot: SLOT.pine,
    barkCol: (f) => { const k = sstep(0.4, 0.65, f); return [lerp(1, 1.4, k), lerp(1, 0.95, k), lerp(1, 0.72, k)]; },
  }, lod) },
  { name: 'birch', size: [4.6, 17.4], kind: 'broad', bark: 'birch', trans: 0.6, gen: (rng, lod) => branching(rng, {
    H: 17, trunkTop: 0.92, trunkR: 0.17, lean: 1.4, limbStart: 0.3, n1: 20, a1: [0.85, 0.45], limbLen: 0.95, limbR: 0.5, bend1: 0.02,
    n2: 7, a2: 0.75, len2: 0.6, bend2: -0.22, n3: 0, cards: 4.5, card: 0.75, tuft: false, leafOnLimb: true, leader: true, hang: 0.55,
    crown: { cy: 0.62, rh: 0.19, rv: 0.36 }, slot: SLOT.birch,
  }, lod) },
  { name: 'broad', size: [6.2, 17.2], kind: 'broad', bark: 'broad', trans: 0.5, gen: (rng, lod) => branching(rng, {
    H: 18, trunkTop: 0.62, trunkR: 0.3, lean: 0.9, limbStart: 0.3, n1: 9, a1: [1.0, 0.45], limbLen: 0.95, limbR: 0.55, bend1: 0.06,
    n2: 8, a2: 0.85, len2: 0.55, bend2: 0.05, n3: 4, cards: 3.2, card: 1.0, tuft: false, leafOnLimb: true, leader: false, hang: 0.1,
    crown: { cy: 0.6, rh: 0.29, rv: 0.36 }, slot: SLOT.broad,
  }, lod) },
];
// scatter species id (0..8) -> model index
export const SPECIES_MODEL = [0, 1, 2, 0, 3, 3, 4, 5, 4];

// Impostor frame extents: hw = max distance from the trunk axis, hh = bounding-sphere radius about (0, cy, 0).
function bounds(parts) {
  let top = 0, hw = 0, hh = 0;
  for (const P of parts) for (let i = 1; i < P.pos.length; i += 3) top = Math.max(top, P.pos[i]);
  const cy = top / 2;
  for (const P of parts) for (let i = 0; i < P.pos.length; i += 3) {
    if (P.pos[i + 1] < -0.2) continue;
    const r2 = P.pos[i] ** 2 + P.pos[i + 2] ** 2;
    hw = Math.max(hw, Math.sqrt(r2)); hh = Math.max(hh, Math.sqrt(r2 + (P.pos[i + 1] - cy) ** 2));
  }
  return { hw: hw * 1.02, hh: hh * 1.02, cy };
}

export function buildModel(i, lod) {
  const m = MODELS[i];
  const r = m.gen(mulberry32(1000 + i * 77), lod);
  return { bark: r.bark.geometry(true), leaves: r.leaves.geometry(false), H: r.H, R: r.R, bounds: bounds([r.bark, r.leaves]) };
}
