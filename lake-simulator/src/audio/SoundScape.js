// Procedural soundscape (Web Audio, no samples). Engine and hull sounds are HRTF-positioned at the boat;
// wind, lapping water, rain and leaf rustle surround the listener; birds (day), crickets (night) and
// thunder come from points around it. The listener is the camera.
import * as THREE from 'three/webgpu';

const ss = THREE.MathUtils.smoothstep;

export class SoundScape {
  constructor() {
    this.ctx = null; this.volume = 0.8; this.muted = false;
    this.gust = 1; this.prevVy = 0; this.nextBird = 2; this.nextCricket = 1;
    this._f = new THREE.Vector3(); this._p = new THREE.Vector3();
  }

  // browsers only allow audio after a user gesture
  start() {
    if (this.ctx) return;
    const ctx = this.ctx = new AudioContext();
    const comp = ctx.createDynamicsCompressor();
    comp.connect(ctx.destination);
    // the frame loop stops in background tabs; don't leave the engine droning
    document.addEventListener('visibilitychange', () => (document.hidden ? ctx.suspend() : ctx.resume()));
    this.master = this._gain(this.muted ? 0 : this.volume, comp);
    const len = ctx.sampleRate * 3, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;

    // outboard: firing pulses + crank sub-harmonic + intake/exhaust chuff, saturated and load-filtered
    this.engPan = this._panner(5, this.master);
    this.engGain = this._gain(0, this.engPan);
    this.engLP = this._filter('lowpass', 800, 0.8, this.engGain);
    const shaper = ctx.createWaveShaper();
    shaper.curve = Float32Array.from({ length: 1024 }, (_, i) => Math.tanh((i / 511.5 - 1) * 2.5));
    shaper.connect(this.engLP);
    this.saw = this._osc('sawtooth', 27, this._gain(0.45, shaper));
    this.sub = this._osc('square', 13, this._gain(0.22, shaper));
    const am = this._gain(0.5, shaper);
    this.chuff = this._filter('bandpass', 250, 1.4, am);
    this._noise(this.chuff);
    this.amOsc = this._osc('square', 27, this._gain(0.45, am.gain));

    // hull: water rushing along the sides; slaps are one-shots into the same panner
    this.hullPan = this._panner(4, this.master);
    this.hiss = this._gain(0, this.hullPan);
    this._noise(this._filter('bandpass', 1400, 0.5, this.hiss));

    // ambience around the listener: two decorrelated wind bands, lapping, rain, leaves
    this.wind = [-0.6, 0.6].map((pan) => {
      const sp = ctx.createStereoPanner(); sp.pan.value = pan; sp.connect(this.master);
      const g = this._gain(0, sp), bp = this._filter('bandpass', 400, 0.7, g);
      this._noise(bp);
      return { g, bp };
    });
    this.lap = this._gain(0, this.master);
    this._noise(this._filter('lowpass', 480, 0.7, this.lap));
    this.rain = this._gain(0, this.master);
    this._noise(this._filter('highpass', 1300, 0.5, this._filter('lowpass', 8000, 0.5, this.rain)));
    this.leaves = this._gain(0, this.master);
    this._noise(this._filter('highpass', 3200, 0.6, this.leaves));
  }

  setVolume(v, muted = this.muted) {
    this.volume = v; this.muted = muted;
    if (this.ctx) this.master.gain.setTargetAtTime(muted ? 0 : v, this.ctx.currentTime, 0.05);
  }

  // s: { camera, boatPos, boatVel, enginePos, rpm, throttle, propDepth, speed, wind, windDir, rain, sunY, shore }
  update(dt, s) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime, L = ctx.listener, cam = s.camera.position, f = s.camera.getWorldDirection(this._f);
    if (L.positionX) {
      L.positionX.value = cam.x; L.positionY.value = cam.y; L.positionZ.value = cam.z;
      L.forwardX.value = f.x; L.forwardY.value = f.y; L.forwardZ.value = f.z;
      L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0;
    } else { L.setPosition(cam.x, cam.y, cam.z); L.setOrientation(f.x, f.y, f.z, 0, 1, 0); } // Firefox
    const set = (param, v, tc = 0.08) => param.setTargetAtTime(v, t, tc);

    // engine: 4-stroke 4-cylinder fires twice per revolution; a ventilating prop races and roars
    const hz = s.rpm / 30, load = Math.abs(s.throttle), vent = s.propDepth < 0.05 && load > 0.2 ? 1.35 : 1;
    set(this.saw.frequency, hz, 0.04); set(this.sub.frequency, hz / 2, 0.04); set(this.amOsc.frequency, hz, 0.04);
    set(this.chuff.frequency, 160 + hz * 3);
    set(this.engLP.frequency, 260 + 1900 * load + hz * 4);
    set(this.engGain.gain, (0.1 + 0.32 * load) * vent);
    this._place(this.engPan, s.enginePos);

    // hull hiss with speed; slaps when the hull is thrown up by a wave, gentle ones while drifting
    this._place(this.hullPan, s.boatPos);
    set(this.hiss.gain, Math.min(1, (s.speed / 14) ** 2) * 0.32);
    const ay = (s.boatVel.y - this.prevVy) / Math.max(dt, 1e-3);
    this.prevVy = s.boatVel.y;
    if (ay > 6) this._slap(Math.min(1, (ay - 6) / 18), 360);
    else if (s.speed < 3 && Math.random() < dt * (0.25 + s.wind * 0.12)) this._slap(0.12 + Math.random() * 0.18, 700);

    // wind: aboard (or right behind) the boat its own motion adds apparent wind
    this.gust = THREE.MathUtils.clamp(this.gust + (Math.random() - 0.5) * dt * 1.6 + (1 - this.gust) * dt * 0.3, 0.35, 1.5);
    const aboard = cam.distanceTo(s.boatPos) < 25;
    const wx = s.windDir.x * s.wind - (aboard ? s.boatVel.x : 0), wz = s.windDir.y * s.wind - (aboard ? s.boatVel.z : 0);
    const app = Math.hypot(wx, wz);
    this.wind.forEach((w, i) => {
      set(w.g.gain, Math.min(1, (app / 16) ** 2) * 0.45 * this.gust * (i ? 1.1 - 0.2 * this.gust : 0.9 + 0.2 * this.gust), 0.25);
      set(w.bp.frequency, 220 + app * 22 + this.gust * 180 * (i ? 1.3 : 1), 0.3);
    });

    // water lapping, louder near the shore; rain; leaves in the wind near forested shores
    // shore: signed distance to the waterline (+ over water, - on land)
    // shortcut: forest proximity = closeness to land (most shores are wooded), use the tree grid if bare shores sound wrong
    const shoreK = 1 - ss(Math.abs(s.shore), 3, 80), forestK = 1 - ss(s.shore, 20, 220);
    set(this.lap.gain, (0.025 + s.wind * 0.003 + shoreK * 0.1) * (0.65 + 0.35 * Math.sin(t * 0.9) * Math.sin(t * 0.37)), 0.2);
    set(this.rain.gain, s.rain * 0.3, 0.5);
    set(this.leaves.gain, forestK * (0.006 + s.wind * 0.004) * this.gust, 0.3);

    // birds by day, crickets at night, only near the woods and not in rain
    const day = ss(s.sunY, -0.02, 0.12), night = 1 - ss(s.sunY, -0.16, -0.02);
    if (forestK > 0.15 && s.rain < 0.3) {
      if (day > 0.5 && (this.nextBird -= dt) < 0) { this._bird(s, 1); this.nextBird = (1.2 + Math.random() * 5) / forestK; }
      if (night > 0.5 && (this.nextCricket -= dt) < 0) { this._bird(s, 0); this.nextCricket = (0.3 + Math.random()) / forestK; }
    }
  }

  // thunder `delay` seconds after the flash (sound travels ~340 m/s): close strikes crack, far ones rumble
  thunder(delay) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t0 = ctx.currentTime + delay, near = 1 - ss(delay, 1, 8), dur = 4 + Math.random() * 4;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const g = this._gain(0, this.master), lp = this._filter('lowpass', 300 + 1500 * near, 0.6, g);
    src.connect(lp);
    lp.frequency.setValueAtTime(300 + 1500 * near, t0);
    lp.frequency.exponentialRampToValueAtTime(110, t0 + dur * 0.6);
    const env = Float32Array.from({ length: 256 }, (_, i) => {
      const x = i / 255 * dur;
      return (0.35 + 0.65 * near) * Math.exp(-x / (1.1 + dur * 0.25)) * (0.55 + 0.45 * Math.abs(Math.sin(x * 3.1 + Math.sin(x * 7.3)))) * Math.min(1, x / 0.03);
    });
    g.gain.setValueCurveAtTime(env, t0, dur);
    src.start(t0, Math.random() * 2); src.stop(t0 + dur + 0.1);
    src.onended = () => g.disconnect();
  }

  _slap(k, cutoff) {
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
    const g = this._gain(0, this.hullPan);
    src.connect(this._filter('lowpass', cutoff * (0.8 + Math.random() * 0.4), 1.2, g));
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.9 * k, t + 0.006); g.gain.exponentialRampToValueAtTime(0.001, t + 0.09 + 0.12 * k);
    src.start(t, Math.random() * 2.5); src.stop(t + 0.3);
    src.onended = () => g.disconnect();
  }

  // a short call somewhere in the trees around the listener: bird phrase (kind 1) or cricket chirp (0)
  _bird(s, kind) {
    const ctx = this.ctx, a = Math.random() * Math.PI * 2, r = 30 + Math.random() * 110;
    const pan = this._panner(kind ? 8 : 3, this.master);
    this._place(pan, this._p.set(s.camera.position.x + Math.cos(a) * r, s.camera.position.y + 6 + Math.random() * 10, s.camera.position.z + Math.sin(a) * r));
    const g = this._gain(0, pan), o = this._osc('sine', 3000, g);
    let t = ctx.currentTime + 0.05;
    if (kind) {
      const base = 2200 + Math.random() * 2800, n = 2 + (Math.random() * 6 | 0), dur = 0.05 + Math.random() * 0.08, up = Math.random() < 0.5;
      for (let i = 0; i < n; i++) {
        const f0 = base * (0.85 + Math.random() * 0.3);
        o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * (up ? 1.35 : 0.7), t + dur);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.1, t + 0.01); g.gain.linearRampToValueAtTime(0, t + dur);
        t += dur + 0.03 + Math.random() * 0.08;
      }
    } else {
      o.frequency.value = 4300 + Math.random() * 500;
      for (let i = 0; i < 3; i++) { g.gain.setValueAtTime(0.025, t); g.gain.setValueAtTime(0, t + 0.018); t += 0.035; }
    }
    o.stop(t + 0.1);
    o.onended = () => pan.disconnect();
  }

  _place(p, v) { p.positionX.value = v.x; p.positionY.value = v.y; p.positionZ.value = v.z; }
  _gain(v, dest) { const g = this.ctx.createGain(); g.gain.value = v; g.connect(dest); return g; }
  _filter(type, hz, q, dest) { const b = this.ctx.createBiquadFilter(); b.type = type; b.frequency.value = hz; b.Q.value = q; b.connect(dest); return b; }
  _osc(type, hz, dest) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = hz; o.connect(dest); o.start(); return o; }
  _noise(dest) { const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true; s.connect(dest); s.start(0, Math.random() * 3); return s; }
  _panner(ref, dest) {
    const p = this.ctx.createPanner();
    Object.assign(p, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: ref, rolloffFactor: 1.1, maxDistance: 4000 });
    p.connect(dest);
    return p;
  }
}
