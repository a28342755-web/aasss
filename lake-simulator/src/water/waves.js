import * as THREE from 'three/webgpu';
import { smoothstep } from '../core/noise.js';

export const GRAV = 9.81;
// Fixed wavelengths/directions: wind only rescales amplitudes, so phases never jump when weather changes.
const LAMBDA = [22, 16.5, 12.4, 9.3, 7.1, 5.4, 4.1, 3.1, 2.35, 1.8, 1.38, 1.06];
const SPREAD = [0, 0.5, -0.42, 0.22, -0.68, 0.62, -0.16, 0.86, -0.52, 0.34, -0.98, 0.12];
export const NWAVES = LAMBDA.length;

// Shared Gerstner wave set: the GPU displaces the water mesh with it, the CPU samples it for buoyancy.
export class Waves {
  constructor(windAngle) {
    this.dirs = []; this.k = []; this.w = []; this.phase = [];
    this.amp = new Float32Array(NWAVES);
    this.chop = 1;
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < NWAVES; i++) {
      const a = windAngle + SPREAD[i];
      this.dirs.push([Math.cos(a), Math.sin(a)]);
      this.k.push(2 * Math.PI / LAMBDA[i]);
      this.w.push(Math.sqrt(GRAV * this.k[i]));
      this.phase.push(rnd() * Math.PI * 2);
    }
    // vec4(dirX, dirZ, k, omega), vec4(amp, phase, chop*amp, lambda)
    this.gpuA = LAMBDA.map((l, i) => new THREE.Vector4(this.dirs[i][0], this.dirs[i][1], this.k[i], this.w[i]));
    this.gpuB = LAMBDA.map((l, i) => new THREE.Vector4(0, this.phase[i], 0, l));
    this.wind = -1;
    this.setWind(3);
  }

  // Fetch-limited lake spectrum: the peak wavelength grows with wind; shorter waves saturate in steepness.
  setWind(U) {
    if (Math.abs(U - this.wind) < 1e-3) return;
    this.wind = U;
    const lp = Math.min(20, 0.75 + 0.065 * U * U);
    const s0 = 0.01 + 0.05 * smoothstep(0.5, 13, U);
    let ss = 0;
    for (let i = 0; i < NWAVES; i++) {
      const r = LAMBDA[i] / lp;
      const s = s0 * Math.min(1, Math.exp(-1.2 * (r * r - 1)));
      this.amp[i] = s / this.k[i];
      ss += s;
    }
    this.chop = Math.min(1.2, 0.9 / ss);
    for (let i = 0; i < NWAVES; i++) { this.gpuB[i].x = this.amp[i]; this.gpuB[i].z = this.amp[i] * this.chop; }
  }

  // Shallow water and shores damp each wave (same rule as the shader).
  static shoreAtt(sdf, lambda) { return smoothstep(0, Math.max(3, lambda * 0.6), sdf); }

  // Displacement of the rest point (x0, z0) at time t; att(i) gives per-wave attenuation.
  displace(x0, z0, t, sdf, out) {
    let dx = 0, dy = 0, dz = 0;
    for (let i = 0; i < NWAVES; i++) {
      const A = this.amp[i] * Waves.shoreAtt(sdf, LAMBDA[i]);
      if (A < 1e-5) continue;
      const d = this.dirs[i];
      const th = this.k[i] * (d[0] * x0 + d[1] * z0) - this.w[i] * t + this.phase[i];
      const c = Math.cos(th);
      dx += this.chop * A * d[0] * c; dz += this.chop * A * d[1] * c; dy += A * Math.sin(th);
    }
    out[0] = dx; out[1] = dy; out[2] = dz;
    return out;
  }

  // Surface height at world (x, z): invert the horizontal Gerstner shift with a few fixed-point steps.
  heightAt(x, z, t, sdf) {
    const o = this._o || (this._o = [0, 0, 0]);
    let x0 = x, z0 = z;
    for (let it = 0; it < 3; it++) {
      this.displace(x0, z0, t, sdf, o);
      x0 = x - o[0]; z0 = z - o[2];
    }
    return this.displace(x0, z0, t, sdf, o)[1];
  }
}

// self-check: the inverted rest point lands on the queried position
{
  const w = new Waves(0.6); w.setWind(12);
  const o = [0, 0, 0], x = 13.7, z = -4.2, t = 3.3;
  const h = w.heightAt(x, z, t, 500);
  let x0 = x, z0 = z;
  for (let i = 0; i < 3; i++) { w.displace(x0, z0, t, 500, o); x0 = x - o[0]; z0 = z - o[2]; }
  w.displace(x0, z0, t, 500, o);
  console.assert(Math.hypot(x0 + o[0] - x, z0 + o[2] - z) < 0.05 && Math.abs(o[1] - h) < 1e-6, 'Waves.heightAt inversion');
}
