import { WEATHER } from '../sky/Environment.js';

// Start screen (its click is the gesture that unlocks audio), a quiet speed readout and a settings panel.
// Tab opens settings, H hides all UI, M mutes, C cycles cameras.
const CONTROLS = [
  ['W / S', 'throttle / reverse'], ['A / D', 'steer'], ['C', 'camera: chase, helm, free'],
  ['drag / wheel', 'look / zoom'], ['L', 'lock mouse (free camera)'], ['Tab', 'settings'], ['H', 'hide UI'], ['M', 'mute'],
];

export class Hud {
  constructor({ env, rig, post, renderer, audio, quality }) {
    Object.assign(this, { env, rig, post, renderer, audio });
    const el = (tag, cls, html = '', parent = document.body) => { const e = document.createElement(tag); if (cls) e.className = cls; e.innerHTML = html; parent.appendChild(e); return e; };
    const keys = CONTROLS.map(([k, v]) => `<div><b>${k}</b><span>${v}</span></div>`).join('');

    this.start = el('div', 'hud-start', `<div class="hud-start-inner"><div class="load-title">LAKE</div><div class="hud-keys">${keys}</div><div class="hud-go">Click to start</div></div>`);
    this.start.addEventListener('click', () => { this.start.remove(); audio.start(); });

    this.root = el('div', 'hud');
    this.gauge = el('div', 'hud-gauge', '', this.root);
    this.panel = el('div', 'hud-panel hidden', '', this.root);
    const row = (label, ctrl) => { const r = el('label', 'hud-row', `<span>${label}</span>`, this.panel); r.appendChild(ctrl); ctrl.addEventListener('change', () => ctrl.blur()); return ctrl; };
    const select = (opts, value, on) => { const s = document.createElement('select'); s.innerHTML = opts.map(([v, t]) => `<option value="${v}">${t}</option>`).join(''); s.value = value; s.addEventListener('change', () => on(s.value)); return s; };
    const range = (min, max, step, value, on) => { const r = document.createElement('input'); Object.assign(r, { type: 'range', min, max, step, value }); r.addEventListener('input', () => on(+r.value)); return r; };

    this.time = row('Time of day', range(0, 24, 0.05, env.hours, (v) => { env.hours = v; }));
    row('Time flow', select([[0, 'Paused'], [1, 'Real time'], [10, '10×'], [60, '60×']], env.timeScale, (v) => { env.timeScale = +v; }));
    this.weather = row('Weather', select(Object.keys(WEATHER).map((k) => [k, k[0].toUpperCase() + k.slice(1)]), env.weatherName, (v) => env.setWeather(v)));
    this.cam = row('Camera', select([['chase', 'Chase'], ['helm', 'Helm'], ['free', 'Free']], rig.mode, (v) => rig.setMode(v)));
    row('Exposure (EV)', range(-2, 2, 0.1, post.ev, (v) => { post.ev = v; }));
    row('Render scale', range(0.5, 2, 0.05, renderer.getPixelRatio(), (v) => renderer.setPixelRatio(v)));
    // presets size the post chain, shadow map and forest at load time, so switching reloads with ?q=
    row('Quality', select([['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']], quality, (v) => { const p = new URLSearchParams(location.search); p.set('q', v); location.search = p; }));
    this.vol = row('Volume', range(0, 1, 0.05, audio.volume, (v) => audio.setVolume(v)));
  }

  update(input, boat) {
    if (input.hit('Tab')) this.panel.classList.toggle('hidden');
    if (input.hit('KeyH')) this.root.classList.toggle('hidden');
    if (input.hit('KeyM')) this.audio.setVolume(this.audio.volume, !this.audio.muted);
    if (document.activeElement !== this.time) this.time.value = this.env.hours;
    this.cam.value = this.rig.mode;
    const kn = Math.abs(boat.phys.speed) * 1.944, h = this.env.hours;
    this.gauge.textContent = `${kn.toFixed(0).padStart(2)} kn   ${Math.round(boat.phys.rpm / 100) * 100} rpm   ${String(h | 0).padStart(2, '0')}:${String((h % 1) * 60 | 0).padStart(2, '0')}${this.audio.muted ? '   muted' : ''}`;
  }
}
