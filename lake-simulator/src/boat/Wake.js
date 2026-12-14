import * as THREE from 'three/webgpu';
import {
  Fn, uniform, uv, vec2, vec3, vec4, float, int, ivec2, texture, textureLoad, mix, smoothstep, max, min, abs, sqrt, pow,
  clamp, select, length, fract, sin, dot,
} from 'three/tsl';
import { HULL } from './hull.js';

const RES = 512, CELL = 0.3; // 153.6 m simulated around the boat

// TSL mirror of hull.js: keel height and bottom half-width at t (0 = transom .. 1 = bow)
const hullBottom = (t, ax) => {
  const hb = sqrt(max(float(1).sub(pow(max(t.sub(0.38), 0).div(0.62), 2.1)), 0)).mul(1.04);
  const keel = float(-0.3).add(pow(max(t.sub(0.62), 0).div(0.38), 1.9).mul(0.36));
  const dr = float(18).add(pow(max(t.sub(0.3), 0).div(0.7), 1.4).mul(30)).mul(Math.PI / 180);
  const inside = t.greaterThan(0).and(t.lessThan(1)).and(ax.lessThan(hb));
  return { y: keel.add(min(ax, hb.mul(0.8)).mul(dr.tan())), inside };
};

// Linear wave equation on a boat-following grid. The hull's change in draft each step is the source term,
// so a moving hull radiates bow waves and a V wake, and heave makes rings. B channel carries foam.
export class Wake {
  constructor() {
    const opts = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.rts = [new THREE.RenderTarget(RES, RES, opts), new THREE.RenderTarget(RES, RES, opts)];
    this.cur = 0;
    this.size = RES * CELL;
    this.origin = uniform(new THREE.Vector2());   // world xz of texel (0,0) for the current state
    this.shift = uniform(new THREE.Vector2());    // texel shift since the previous step
    this.boatInv = uniform(new THREE.Matrix4());
    this.boatInvPrev = uniform(new THREE.Matrix4());
    this.boatM = uniform(new THREE.Matrix4());
    this.boatMPrev = uniform(new THREE.Matrix4());
    this.c = uniform(2.5);
    this.dt = uniform(1 / 60);
    this.speed = uniform(0);
    this.throttle = uniform(0);
    this.time = uniform(0);
    this.src = texture(this.rts[0].texture);
    this._o = new THREE.Vector2(); this._first = true;

    const mat = new THREE.MeshBasicNodeMaterial();
    mat.fragmentNode = Fn(() => {
      const ij = ivec2(uv().mul(RES).floor());
      const read = (di, dj) => {
        const q = ij.add(ivec2(this.shift)).add(ivec2(di, dj));
        const ok = q.x.greaterThanEqual(0).and(q.y.greaterThanEqual(0)).and(q.x.lessThan(RES)).and(q.y.lessThan(RES));
        return select(ok, textureLoad(this.src, q.clamp(0, RES - 1)), vec4(0));
      };
      const c0 = read(0, 0);
      const lap = read(1, 0).x.add(read(-1, 0).x).add(read(0, 1).x).add(read(0, -1).x).sub(c0.x.mul(4)).div(CELL * CELL);
      // hull draft now and one step ago at this texel
      const wp = this.origin.add(vec2(ij).add(0.5).mul(CELL));
      const draft = (inv, M) => {
        const lp = inv.mul(vec4(wp.x, 0, wp.y, 1)).xyz;
        const t = lp.z.sub(HULL.transomZ).div(HULL.length);
        const hb = hullBottom(t, abs(lp.x));
        const yb = M.mul(vec4(lp.x, hb.y, lp.z, 1)).y;
        return select(hb.inside, max(yb.negate(), 0), float(0));
      };
      const dNow = draft(this.boatInv, this.boatM), dPrev = draft(this.boatInvPrev, this.boatMPrev);
      let v = c0.y.add(lap.mul(this.c.mul(this.c)).mul(this.dt));
      v = v.mul(float(1).sub(this.dt.mul(0.35))); // radiation/viscous loss
      // water displaced by the hull entering a cell rises there and radiates out (bow crest); leaving cells drop (transom hollow)
      let h = c0.x.add(v.mul(this.dt)).add(dNow.sub(dPrev).mul(1.0));
      // edges absorb so waves leave the domain instead of reflecting
      const e = min(min(ij.x, ij.y), min(int(RES - 1).sub(ij.x), int(RES - 1).sub(ij.y)));
      const edge = smoothstep(0, 24, float(e));
      h = h.mul(mix(0.9, 1, edge)); v = v.mul(mix(0.9, 1, edge));
      // foam: churned by the propeller, the hull's wetted edge at speed and steep sim waves; dense whitewater
      // collapses within a second or two, thin lacy remnants linger
      const lp = this.boatInv.mul(vec4(wp.x, 0, wp.y, 1)).xyz;
      const prop = smoothstep(1.3, 0, length(vec2(lp.x.mul(0.9), lp.z.sub(HULL.transomZ - 0.7).mul(0.6)))).mul(abs(this.throttle));
      const edgeFoam = smoothstep(0.0, 0.04, abs(dNow.sub(dPrev))).mul(smoothstep(2, 9, this.speed));
      const steep = smoothstep(0.35, 0.8, length(vec2(read(1, 0).x.sub(read(-1, 0).x), read(0, 1).x.sub(read(0, -1).x)).div(2 * CELL)));
      const jitter = fract(sin(dot(wp.floor(), vec2(12.9898, 78.233)).add(this.time.mul(3.1))).mul(43758.5453));
      // foam spreads sideways a little each step so the trail widens behind the boat
      const spread = read(1, 0).z.add(read(-1, 0).z).add(read(0, 1).z).add(read(0, -1).z).mul(0.25).sub(c0.z).mul(this.dt.mul(1.6));
      const foam = clamp(c0.z.add(spread).mul(float(1).sub(this.dt.mul(c0.z.mul(c0.z).mul(1.3).add(0.2)))).add(prop.mul(this.dt).mul(4).mul(jitter.add(0.5))).add(edgeFoam.mul(this.dt).mul(3)).add(steep.mul(this.dt).mul(0.4)), 0, 1); // chop alone only keeps a thin lace alive
      // a little turbulence from the propeller keeps the wake surface broken
      v = v.add(prop.mul(jitter.sub(0.5)).mul(0.9).mul(this.dt).mul(this.speed.add(2)));
      return vec4(h.clamp(-1.5, 1.5), v.clamp(-6, 6), foam, 1);
    })();
    this.quad = new THREE.QuadMesh(mat);
  }

  update(renderer, dt, boatGroup, phys, time) {
    const m = boatGroup.matrixWorld;
    const p = phys.pos;
    // snap the domain to the cell grid so the simulated waves stay fixed in the world
    const ox = Math.floor(p.x / CELL) * CELL - this.size / 2, oz = Math.floor(p.z / CELL) * CELL - this.size / 2;
    if (this._first) { this._o.set(ox, oz); this.boatMPrev.value.copy(m); this.boatInvPrev.value.copy(m).invert(); this._first = false; }
    this.shift.value.set(Math.round((ox - this._o.x) / CELL), Math.round((oz - this._o.y) / CELL));
    this._o.set(ox, oz);
    this.origin.value.copy(this._o);
    this.boatM.value.copy(m);
    this.boatInv.value.copy(m).invert();
    // wave speed tied to boat speed keeps the wake near the Kelvin angle (~19.5 deg)
    const sp = phys.vel.length();
    this.c.value = THREE.MathUtils.clamp(sp * 0.34, 1.4, 6.5);
    this.speed.value = sp;
    this.throttle.value = phys.throttle;
    this.time.value = time;
    // substeps keep c*dt/dx well inside the stability limit
    const n = Math.max(1, Math.ceil(dt * 60 - 0.01));
    this.dt.value = Math.min(dt / n, 1 / 30);
    const prev = renderer.getRenderTarget();
    for (let i = 0; i < n; i++) {
      this.src.value = this.rts[this.cur].texture;
      renderer.setRenderTarget(this.rts[1 - this.cur]);
      this.quad.render(renderer);
      this.cur = 1 - this.cur;
      // the hull moved once per frame: later substeps only propagate
      this.boatMPrev.value.copy(m);
      this.boatInvPrev.value.copy(this.boatInv.value);
      this.shift.value.set(0, 0);
    }
    renderer.setRenderTarget(prev);
  }

  get texture() { return this.rts[this.cur].texture; }
}
