import * as THREE from 'three/webgpu';
import { Fn, positionLocal, vec3, float, mix, smoothstep, pow, abs, max, fract, transformNormalToView } from 'three/tsl';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { HULL, section, zAt } from './hull.js';

const ST = 64; // stations along the hull

// Strip between successive cross-sections; pts(t) returns [[x, y], ...] for one side.
function loftStrip(pts, t0, t1, mirror) {
  const rows = [];
  for (let i = 0; i <= ST; i++) { const t = t0 + (t1 - t0) * (i / ST); rows.push(pts(t).map(([x, y]) => [x, y, zAt(t)])); }
  const n = rows[0].length, pos = [], idx = [];
  for (const sgn of mirror ? [1, -1] : [1]) {
    const base = pos.length / 3;
    for (const r of rows) for (const p of r) pos.push(p[0] * sgn, p[1], p[2]);
    for (let i = 0; i < ST; i++) for (let j = 0; j < n - 1; j++) {
      const a = base + i * n + j, b = a + 1, c = a + n, d = c + 1;
      if (sgn > 0) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const lerp = (a, b, t) => a + (b - a) * t;
const FLOOR = 0.1;

function bottomPts(t) {
  const s = section(t), cy = s.keel + s.chine * Math.tan(s.deadrise), out = [];
  for (let i = 0; i <= 8; i++) { const u = i / 8; out.push([s.chine * u, lerp(s.keel, cy, u) - Math.sin(Math.PI * u) * 0.012]); }
  out.push([s.chine + 0.045, cy + 0.006]); // spray rail / chine flat
  return out;
}
function sidePts(t) {
  const s = section(t), cy = s.keel + s.chine * Math.tan(s.deadrise), out = [];
  for (let i = 0; i <= 8; i++) {
    const u = i / 8, f = 1 - Math.pow(1 - u, 2.2); // flare: most of the outward sweep low down
    out.push([lerp(s.chine + 0.045, s.hb, f), lerp(cy + 0.006, s.sheer, u)]);
  }
  return out;
}
function innerPts(t) {
  const s = section(t), out = [];
  for (let i = 0; i <= 4; i++) { const u = i / 4; out.push([Math.max(0, s.hb - 0.06 - (1 - u) * 0.05), lerp(s.sheer - 0.03, FLOOR, u)]); }
  return out;
}
const capPts = (t) => { const s = section(t); return [[s.hb + 0.005, s.sheer], [s.hb - 0.025, s.sheer + 0.012], [s.hb - 0.06, s.sheer - 0.03]]; };
function deckPts(t) {
  const s = section(t), out = [];
  for (let i = 0; i <= 6; i++) { const u = i / 6; out.push([s.hb * (1 - u) + 0.0, s.sheer + 0.045 * (1 - Math.pow(1 - u, 2)) * Math.min(1, s.hb * 3)]); }
  return out.reverse();
}
function floorPts(t) {
  const s = section(t);
  const w = Math.max(0, s.hb - 0.11);
  return [[0, FLOOR], [w, FLOOR]];
}

// Diamond non-slip pattern as a procedural tangent-space normal.
const nonSlip = Fn(() => {
  const p = positionLocal.xz.mul(38);
  const d = abs(fract(p.x.add(p.y)).sub(0.5)).add(abs(fract(p.x.sub(p.y)).sub(0.5)));
  const h = smoothstep(0.35, 0.5, d);
  return transformNormalToView(vec3(h.mul(0.3).sub(0.15), 1, h.mul(0.3).sub(0.15)).normalize());
});

export function buildBoat() {
  const group = new THREE.Group();
  const gel = new THREE.MeshPhysicalNodeMaterial({ color: 0xdedcd6, roughness: 0.22, clearcoat: 0.8, clearcoatRoughness: 0.08 });

  // outer hull: navy sheer stripe, boot stripe, slightly algae-stained waterline
  const hullMat = new THREE.MeshPhysicalNodeMaterial({ roughness: 0.2, clearcoat: 0.9, clearcoatRoughness: 0.06 });
  hullMat.colorNode = Fn(() => {
    const p = positionLocal;
    const t = p.z.sub(HULL.transomZ).div(HULL.length).clamp(0, 1);
    const sheer = float(0.5).add(pow(t, 2.2).mul(0.22));
    const white = vec3(0.78, 0.78, 0.75);
    const navy = vec3(0.012, 0.025, 0.06);
    const stripe = smoothstep(sheer.sub(0.205), sheer.sub(0.2), p.y).mul(float(1).sub(smoothstep(sheer.sub(0.065), sheer.sub(0.06), p.y)));
    const boot = smoothstep(0.075, 0.08, p.y).mul(float(1).sub(smoothstep(0.115, 0.12, p.y)));
    const stain = smoothstep(0.1, 0.0, abs(p.y.sub(0.02))).mul(0.25);
    const c = mix(white, navy, max(stripe, boot)).toVar();
    return mix(c, vec3(0.32, 0.36, 0.22), stain.mul(float(1).sub(max(stripe, boot))));
  })();
  const add = (geo, mat, cast = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; group.add(m); return m; };

  add(loftStrip(bottomPts, 0, 1, true), hullMat);
  add(loftStrip(sidePts, 0, 1, true), hullMat);
  add(loftStrip(innerPts, 0.012, 0.66, true), gel);
  add(loftStrip(capPts, 0, 1, true), gel);
  add(loftStrip(deckPts, 0.655, 0.995, true), gel);
  const floorMat = new THREE.MeshPhysicalNodeMaterial({ color: 0xc9c7c0, roughness: 0.75 });
  floorMat.normalNode = nonSlip();
  add(loftStrip(floorPts, 0.01, 0.66, true), floorMat);

  // transom: fan from the centre of section 0, plus the cockpit-side face
  {
    const outline = [...bottomPts(0), ...sidePts(0).slice(1)];
    const pos = [0, (section(0).keel + section(0).sheer) / 2, HULL.transomZ];
    for (const sgn of [1, -1]) for (const [x, y] of outline) pos.push(x * sgn, y, HULL.transomZ);
    const n = outline.length, idx = [];
    for (let i = 0; i < n - 1; i++) { idx.push(0, 1 + i + 1, 1 + i); idx.push(0, 1 + n + i, 1 + n + i + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    add(g, hullMat);
    const s0 = section(0.012);
    const inner = new THREE.Mesh(new THREE.PlaneGeometry(2 * (s0.hb - 0.06), s0.sheer - FLOOR), gel);
    inner.position.set(0, (s0.sheer + FLOOR) / 2, zAt(0.012)); group.add(inner);
  }

  // rub rail
  const rubMat = new THREE.MeshStandardNodeMaterial({ color: 0x0b0b0b, roughness: 0.55 });
  for (const sgn of [1, -1]) {
    const pts = [];
    for (let i = 0; i <= 40; i++) { const t = i / 40 * 0.995, s = section(t); pts.push(new THREE.Vector3(sgn * (s.hb + 0.012), s.sheer - 0.012, zAt(t))); }
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.022, 8), rubMat);
  }

  // console with windshield and wheel
  const zc = zAt(0.53);
  const con = add(new RoundedBoxGeometry(0.72, 0.92, 0.62, 3, 0.07), gel);
  con.position.set(0, FLOOR + 0.46, zc);
  const glass = new THREE.MeshPhysicalNodeMaterial({ color: 0x0c1414, roughness: 0.04, transparent: true, opacity: 0.32, depthWrite: false });
  const ws = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.36, 24, 1, true, -0.9, 1.8), glass);
  ws.position.set(0, FLOOR + 1.07, zc - 0.25); ws.rotation.x = -0.35; group.add(ws);
  const dash = add(new RoundedBoxGeometry(0.6, 0.06, 0.3, 2, 0.02), new THREE.MeshStandardNodeMaterial({ color: 0x1a1c1e, roughness: 0.6 }));
  dash.position.set(0, FLOOR + 0.93, zc - 0.17); dash.rotation.x = 0.45;
  const wheel = new THREE.Group();
  const wheelMat = new THREE.MeshStandardNodeMaterial({ color: 0x151515, roughness: 0.45 });
  wheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.016, 8, 32), wheelMat));
  for (let i = 0; i < 3; i++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.014, 0.01), wheelMat); sp.position.x = 0.095; const g = new THREE.Group(); g.add(sp); g.rotation.z = i * 2.094; wheel.add(g); }
  wheel.position.set(0, FLOOR + 0.98, zc - 0.36); wheel.rotation.x = -0.55; group.add(wheel);

  // seats: leaning-post bench and stern bench
  const vinyl = new THREE.MeshPhysicalNodeMaterial({ color: 0xc8c0ae, roughness: 0.48, sheen: 0.3 });
  const seat = add(new RoundedBoxGeometry(1.05, 0.14, 0.5, 3, 0.05), vinyl); seat.position.set(0, FLOOR + 0.62, zAt(0.37));
  const base = add(new RoundedBoxGeometry(0.9, 0.55, 0.45, 2, 0.04), gel); base.position.set(0, FLOOR + 0.28, zAt(0.37));
  const back = add(new RoundedBoxGeometry(1.0, 0.42, 0.1, 3, 0.04), vinyl); back.position.set(0, FLOOR + 0.9, zAt(0.37) - 0.24); back.rotation.x = 0.18;
  const s1 = section(0.06);
  const bench = add(new RoundedBoxGeometry(2 * s1.hb - 0.2, 0.42, 0.5, 2, 0.04), gel); bench.position.set(0, FLOOR + 0.21, zAt(0.06));
  const cushion = add(new RoundedBoxGeometry(2 * s1.hb - 0.32, 0.1, 0.46, 3, 0.04), vinyl); cushion.position.set(0, FLOOR + 0.46, zAt(0.06));

  // bow rail
  const steel = new THREE.MeshStandardNodeMaterial({ color: 0xd8dade, metalness: 1, roughness: 0.16 });
  for (const sgn of [1, -1]) {
    const pts = [];
    for (let i = 0; i <= 16; i++) { const t = 0.7 + (i / 16) * 0.28, s = section(t); pts.push(new THREE.Vector3(sgn * Math.max(0, s.hb - 0.07), s.sheer + 0.32, zAt(t))); }
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.012, 6), steel);
    for (const t of [0.72, 0.84, 0.94]) {
      const s = section(t), st = add(new THREE.CylinderGeometry(0.01, 0.01, 0.32, 6), steel);
      st.position.set(sgn * Math.max(0, s.hb - 0.07), s.sheer + 0.16, zAt(t));
    }
  }

  // navigation lights (emissive at night via intensity uniform on the material)
  const navR = new THREE.MeshStandardNodeMaterial({ color: 0x300000, emissive: 0xff2010, emissiveIntensity: 0 });
  const navG = new THREE.MeshStandardNodeMaterial({ color: 0x003000, emissive: 0x10ff40, emissiveIntensity: 0 });
  const sb = section(0.9);
  const lr = add(new THREE.SphereGeometry(0.03, 10, 8), navR, false); lr.position.set(sb.hb, sb.sheer + 0.05, zAt(0.9));
  const lg = add(new THREE.SphereGeometry(0.03, 10, 8), navG, false); lg.position.set(-sb.hb, sb.sheer + 0.05, zAt(0.9));

  // outboard on the transom, steered about a vertical axis
  const outboard = new THREE.Group();
  const s0 = section(0);
  outboard.position.set(0, s0.sheer - 0.05, HULL.transomZ - 0.1);
  const cowl = new THREE.MeshPhysicalNodeMaterial({ color: 0x050505, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05 });
  const leg = new THREE.MeshStandardNodeMaterial({ color: 0x1c1d1f, roughness: 0.35, metalness: 0.3 });
  const part = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; outboard.add(m); return m; };
  part(new RoundedBoxGeometry(0.44, 0.52, 0.68, 4, 0.12), cowl, 0, 0.3, -0.12);
  part(new RoundedBoxGeometry(0.38, 0.1, 0.6, 2, 0.04), leg, 0, 0.02, -0.1);
  const mid = s0.sheer - 0.05; // outboard origin height above the waterline
  part(new RoundedBoxGeometry(0.15, mid + 0.4, 0.3, 2, 0.05), leg, 0, -(mid + 0.4) / 2, -0.05);
  part(new THREE.BoxGeometry(0.3, 0.012, 0.42), leg, 0, -mid - 0.3, -0.05);
  const torp = part(new THREE.CapsuleGeometry(0.065, 0.32, 6, 12), leg, 0, -mid - 0.45, -0.07); torp.rotation.x = Math.PI / 2;
  part(new THREE.BoxGeometry(0.02, 0.14, 0.22), leg, 0, -mid - 0.55, 0.0);
  const prop = new THREE.Group();
  prop.position.set(0, -mid - 0.45, -0.3);
  const bladeGeo = new THREE.SphereGeometry(0.12, 12, 6); bladeGeo.scale(1, 0.42, 0.08);
  for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(bladeGeo, steel); b.position.set(Math.cos(i * 2.094) * 0.1, Math.sin(i * 2.094) * 0.1, 0); b.rotation.set(0.35, 0, i * 2.094); prop.add(b); }
  outboard.add(prop);
  group.add(outboard);

  return { group, outboard, prop, wheel, navLights: [navR, navG], glass };
}
