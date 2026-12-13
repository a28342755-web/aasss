import * as THREE from 'three/webgpu';
import { transmittanceCPU, SUN_E } from './Sky.js';

const LAT = 46.6 * Math.PI / 180;
const DAY_OF_YEAR = 196; // mid July

// Weather presets; the environment eases toward the selected one.
export const WEATHER = {
  clear:    { coverage: 0.3,  cirrus: 0.55, haze: 1.0, fog: 0,      fogH: 90,  wind: 3.5, rain: 0, dark: 0,    low: 1500, high: 2700, density: 1.0, wet: 0 },
  cloudy:   { coverage: 0.62, cirrus: 0.25, haze: 1.5, fog: 0,      fogH: 90,  wind: 5.5, rain: 0, dark: 0.12, low: 1350, high: 2600, density: 1.1, wet: 0 },
  overcast: { coverage: 0.97, cirrus: 0.0,  haze: 2.2, fog: 0.0003, fogH: 160, wind: 6,   rain: 0, dark: 0.35, low: 850,  high: 2200, density: 1.3, wet: 0.15 },
  fog:      { coverage: 0.8,  cirrus: 0.0,  haze: 3.5, fog: 0.0075, fogH: 110, wind: 1.2, rain: 0, dark: 0.15, low: 700,  high: 1900, density: 1.2, wet: 0.35 },
  rain:     { coverage: 1.0,  cirrus: 0.0,  haze: 3.0, fog: 0.0016, fogH: 260, wind: 8,   rain: 1, dark: 0.62, low: 650,  high: 2100, density: 1.6, wet: 1 },
  windy:    { coverage: 0.5,  cirrus: 0.7,  haze: 1.2, fog: 0,      fogH: 90,  wind: 15,  rain: 0, dark: 0.05, low: 1700, high: 2900, density: 0.9, wet: 0 },
};

export class Environment {
  constructor({ sky, sun, renderer, scene }) {
    this.sky = sky; this.sun = sun; this.renderer = renderer; this.scene = scene;
    this.hours = 17.2;
    this.timeScale = 0; // game minutes per real second (0 = frozen)
    this.weatherName = 'clear';
    this.w = { ...WEATHER.clear };
    this.windDir = new THREE.Vector2(0.8, 0.6).normalize();
    this.cloudOffset = new THREE.Vector2();
    this.sunDir = new THREE.Vector3();
    this.moonDir = new THREE.Vector3();
    this.lightningT = 0; this.nextLightning = 8;
    this.onThunder = null;
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.envScene = new THREE.Scene();
    this.envScene.backgroundNode = sky.backgroundNode();
    this.envRT = null;
    this._envSun = new THREE.Vector3(9, 9, 9); this._envT = -1e9; this._envW = -1;
    this.exposureHint = 1;
  }

  setWeather(name, instant = false) {
    this.weatherName = name;
    if (instant) Object.assign(this.w, WEATHER[name]);
  }

  static sunDirection(hours, out) {
    const decl = 23.44 * Math.PI / 180 * Math.sin(2 * Math.PI * (284 + DAY_OF_YEAR) / 365);
    const H = (hours - 12.5) * 15 * Math.PI / 180;
    const sinEl = Math.sin(LAT) * Math.sin(decl) + Math.cos(LAT) * Math.cos(decl) * Math.cos(H);
    const el = Math.asin(sinEl);
    let az = Math.acos(Math.min(1, Math.max(-1, (Math.sin(decl) - sinEl * Math.sin(LAT)) / (Math.cos(el) * Math.cos(LAT)))));
    if (H > 0) az = 2 * Math.PI - az;
    // north = -z, east = +x
    return out.set(Math.cos(el) * Math.sin(az), sinEl, -Math.cos(el) * Math.cos(az));
  }

  update(dt, cameraPos) {
    this.hours = (this.hours + dt * this.timeScale / 60 + 24) % 24;
    const target = WEATHER[this.weatherName];
    const k = 1 - Math.exp(-dt / 6); // ~6 s easing
    for (const key in target) this.w[key] += (target[key] - this.w[key]) * k;
    const w = this.w, U = this.sky.u;

    Environment.sunDirection(this.hours, this.sunDir);
    Environment.sunDirection(this.hours + 12.4, this.moonDir);
    this.moonDir.y = Math.abs(this.moonDir.y) * 0.8 + 0.12; this.moonDir.normalize();
    const sunUp = this.sunDir.y;
    const night = THREE.MathUtils.smoothstep(-sunUp, 0.03, 0.2);
    U.night.value = night;
    U.sunDir.value.copy(this.sunDir);
    U.moonDir.value.copy(this.moonDir);
    const useMoon = sunUp < -0.16;
    U.lightDir.value.copy(useMoon ? this.moonDir : this.sunDir);
    U.lightE.value = useMoon ? SUN_E * 1.2e-3 : SUN_E;

    const tr = transmittanceCPU(900 + 300, this.sunDir.y);
    const cloudDim = 1 - w.coverage * 0.75 * (w.coverage > 0.85 ? 1 : 0.4) - w.dark * 0.3;
    U.sunColor.value.setRGB(tr[0], tr[1], tr[2]);
    const mtr = transmittanceCPU(1200, this.moonDir.y);
    const moonK = 1.4e-3 * night;
    U.moonColor.value.setRGB(mtr[0] * moonK * 0.9, mtr[1] * moonK * 0.95, mtr[2] * moonK);
    U.coverage.value = w.coverage; U.cirrus.value = w.cirrus; U.haze.value = w.haze;
    U.fogDensity.value = w.fog; U.fogHeight.value = w.fogH; U.cloudDark.value = w.dark;
    U.cloudLow.value = w.low; U.cloudHigh.value = w.high; U.cloudDensity.value = w.density;
    U.time.value += dt;
    U.starRot.value = this.hours / 24 * Math.PI * 2 * 1.0027;

    const windSpeed = w.wind;
    this.cloudOffset.x += this.windDir.x * (windSpeed * 2.2 + 4) * dt;
    this.cloudOffset.y += this.windDir.y * (windSpeed * 2.2 + 4) * dt;
    U.cloudOffset.value.copy(this.cloudOffset);

    // lightning during rain
    U.lightning.value = 0;
    if (w.rain > 0.6) {
      this.nextLightning -= dt;
      if (this.nextLightning <= 0) {
        this.lightningT = 0.35; this.nextLightning = 7 + Math.random() * 18;
        this.onThunder?.(1.5 + Math.random() * 6);
      }
    }
    if (this.lightningT > 0) {
      this.lightningT -= dt;
      const f = Math.max(0, Math.sin(this.lightningT * 60) * Math.sin(this.lightningT * 23)) * (this.lightningT / 0.35);
      U.lightning.value = f * 1.5;
    }

    // directional light: sun by day, moon at night
    const sun = this.sun;
    const dir = sunUp > -0.05 ? this.sunDir : this.moonDir;
    sun.position.copy(dir).multiplyScalar(5000).add(cameraPos);
    sun.target.position.copy(cameraPos);
    const sc = sunUp > -0.05 ? U.sunColor.value : U.moonColor.value;
    sun.color.copy(sc).multiplyScalar(Math.max(0.05, cloudDim));
    sun.intensity = SUN_E * (sunUp > -0.05 ? THREE.MathUtils.smoothstep(sunUp, -0.05, 0.02) : 1);
    this.directVisible = Math.max(0.05, cloudDim);

    this.windSpeed = windSpeed;
    this.rain = w.rain;
    this.wetness = w.wet;
    this.fog = w.fog;
    this.coverage = w.coverage;
  }

  // Refresh LUT every change; rebuild the IBL environment when the sky changed noticeably.
  refresh(cameraPos, force = false) {
    const sky = this.sky;
    if (sky.needsLUTUpdate() || force) sky.updateLUT(this.renderer);
    const now = performance.now();
    const moved = this._envSun.distanceTo(this.sunDir) > 0.004;
    const wk = this.w.coverage + this.w.haze * 0.1 + this.w.fog * 50 + this.w.dark;
    if (force || this.envRT === null || ((moved || Math.abs(wk - this._envW) > 0.01) && now - this._envT > 1500)) {
      this._envSun.copy(this.sunDir); this._envT = now; this._envW = wk;
      this.envRT = this.pmrem.fromScene(this.envScene, 0, 0.1, 100, { size: 128, renderTarget: this.envRT, position: cameraPos });
      this.scene.environment = this.envRT.texture;
      this._sampleSkyColors();
    }
  }

  // Approximate zenith/horizon colours on the CPU for cheap ambient terms (cloud lighting, fog).
  _sampleSkyColors() {
    const U = this.sky.u, s = this.sunDir.y;
    const tr = U.sunColor.value;
    const day = THREE.MathUtils.smoothstep(s, -0.12, 0.25);
    const gray = this.w.coverage * 0.8;
    const zen = new THREE.Color(0.10, 0.25, 0.62).multiplyScalar(day * 2.2);
    const hor = new THREE.Color(0.55, 0.62, 0.72).multiplyScalar(day * 2.6).lerp(new THREE.Color(tr.r * 1.6, tr.g * 1.0, tr.b * 0.7), (1 - day) * 0.6 * Math.max(0, 1 - Math.abs(s) * 6));
    const nightC = new THREE.Color(0.006, 0.009, 0.02);
    zen.lerp(new THREE.Color(0.55, 0.57, 0.6).multiplyScalar(day * 1.6), gray).add(nightC);
    hor.lerp(new THREE.Color(0.6, 0.62, 0.64).multiplyScalar(day * 1.7), gray).add(nightC);
    U.zenith.value.copy(zen); U.horizon.value.copy(hor);
  }
}
