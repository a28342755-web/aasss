// Everything is heard through the small microphone on the chest: corridor echo, hard limiting, little above 8 kHz.
import { loadPack } from './pack.js';

export async function loadSound() {
  const sets = {}; let ctx, dry, echo, last = {};
  for (const { meta, a } of await Promise.all(['sounds', 'voices'].map(n => loadPack(`assets/${n}.json`)))) for (const n in a) (sets[n.replace(/\d+$/, '')] ??= []).push([a[n], meta.rate]);
  const buffer = ([pcm, rate]) => { const b = ctx.createBuffer(1, pcm.length, rate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = pcm[i] / 32768; return b; }, node = (type, o) => Object.assign(ctx['create' + type](), o);
  const filter = (type, f, gain = 0) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.gain.value = gain; n.Q.value = .7; return n; }, gain = v => { const g = ctx.createGain(); g.gain.value = v; return g; }, chain = (...n) => { n.reduce((p, q) => (p.connect(q), q)); return n[0]; };

  function start() {                                     // only a click may open the audio device
    if (ctx) return ctx.resume(); ctx = new (window.AudioContext ?? window.webkitAudioContext)({ latencyHint: 'interactive' }); for (const n in sets) sets[n] = sets[n].map(buffer);
    const limit = ctx.createDynamicsCompressor(); Object.entries({ threshold: -10, knee: 6, ratio: 5, attack: .0015, release: .26 }).forEach(([k, v]) => limit[k].value = v); const clip = node('WaveShaper', { curve: Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i - 512) / 512 * 2.1) / Math.tanh(2.1)) });
    dry = gain(1); chain(dry, filter('highpass', 85), filter('peaking', 2400, 3.5), filter('lowpass', 8300), limit, gain(.62), clip, gain(.85), ctx.destination);          // the limiter makes everything louder by itself: test/ measures what comes out
    const sr = ctx.sampleRate, n = sr * 1.7 | 0, ir = ctx.createBuffer(2, n, sr); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let y = 0; for (let i = 0; i < n; i++) { const t = i / sr; y += ((Math.random() * 2 - 1) * Math.exp(-t / .27) - y) * (.05 + .55 * Math.exp(-t * 4)); d[i] = t < .006 ? 0 : y; } for (let e = 1; e < 10; e++) d[(.0151 * e + .0009 * c * e) * sr | 0] += .55 * .74 ** e * (e & 1 ? -1 : 1); }      // 2.6 m between bare walls
    echo = gain(1); chain(echo, node('Convolver', { buffer: ir }), dry);
    const loop = (b, v) => { const s = node('BufferSource', { buffer: b, loop: true }); chain(s, gain(v), dry); s.start(); }; loop(sets.wind[0], .014); const h = ctx.createBuffer(1, sr * 2, sr), d = h.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; loop(h, .003); return ctx.resume();
  }
  /** `at` places it in the building; `blocked` means a wall is in between. */
  function play(name, { at, gain: g = 1, rate = 1, wet = .3, blocked = false, muffle = 850, delay = 0, from = 0 } = {}) {
    if (!ctx || ctx.state !== 'running') return; const set = sets[name]; let i = Math.random() * set.length | 0; if (i === last[name]) i = (i + 1) % set.length; last[name] = i; const s = node('BufferSource', { buffer: set[i] }), v = gain(g * (blocked ? .55 : 1)); s.playbackRate.value = rate * (.95 + Math.random() * .1); blocked ? chain(s, filter('lowpass', muffle), v) : s.connect(v);
    if (at) { const p = ctx.createPanner(); Object.assign(p, { panningModel: 'equalpower', distanceModel: 'inverse', refDistance: 1.8, rolloffFactor: .85 }); p.positionX.value = at.x; p.positionY.value = at.y; p.positionZ.value = at.z; chain(v, p, dry); } else v.connect(dry);
    const l = ctx.listener, r = at ? Math.hypot(at.x - ear.x, at.z - ear.z) : 0; chain(v, gain(wet / (1 + r * .07)), echo); s.start(ctx.currentTime + delay, from); return s;
  }
  const ear = { x: 0, z: 0 };
  function listen(cam) { if (!ctx) return; const e = cam.matrixWorld.elements, l = ctx.listener; ear.x = e[12]; ear.z = e[14]; if (l.positionX) { l.positionX.value = e[12]; l.positionY.value = e[13]; l.positionZ.value = e[14]; l.forwardX.value = -e[8]; l.forwardY.value = -e[9]; l.forwardZ.value = -e[10]; l.upX.value = e[4]; l.upY.value = e[5]; l.upZ.value = e[6]; } else { l.setPosition(e[12], e[13], e[14]); l.setOrientation(-e[8], -e[9], -e[10], e[4], e[5], e[6]); } }
  return { start, play, listen, pause: () => ctx?.suspend(), get state() { return ctx?.state; } };
}
