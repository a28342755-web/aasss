"""Cuts and layers CC0 recordings (npm game-sound-effects: Kenney, OpenGameArt, FSD50K) into assets/sounds.json, 24 kHz mono.
python sounds.py <unpacked package>/public/sounds"""
import os, sys
import numpy as np
import soundfile as sf
from scipy.signal import butter, sosfilt, resample_poly
import pack

SRC, SR = sys.argv[1] + '/', 24000; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets'); rng = np.random.default_rng(5); bank = {}
def load(n): x, sr = sf.read(SRC + n + '.mp3'); x = x.mean(1) if x.ndim > 1 else x; return resample_poly(x, 80, 147) if sr == 44100 else resample_poly(x, SR, sr)
def band(x, lo=None, hi=None, o=2):
    for f, t in ((lo, 'high'), (hi, 'low')):
        if f: x = sosfilt(butter(o, f, t, fs=SR, output='sos'), x)
    return x
def norm(x, p=.89): return x / (np.abs(x).max() + 1e-9) * p
def tail(x, a=.002, b=.03): n = len(x); e = np.ones(n); i, j = min(n, int(a * SR) + 1), min(n, int(b * SR) + 1); e[:i] *= np.linspace(0, 1, i); e[-j:] *= np.linspace(1, 0, j) ** 2; return x * e
def put(name, x, p=.89): bank[name] = np.round(np.clip(norm(x, p), -1, 1) * 32767).astype('i2')
def onsets(x, gap=.12, k=6.):                          # where the level jumps
    n = int(.004 * SR); e = np.sqrt(np.convolve(x ** 2, np.ones(n) / n, 'same')); slow = np.concatenate([np.zeros(n * 3) + 1e-4, e[:-n * 3]]) + .012; out = []
    for i in np.flatnonzero(e / slow > k):
        if not out or i - out[-1] > gap * SR: out.append(i)
    return [max(0, i - n) for i in out] + [len(x)]
def mix(*L): n = max(len(a) + int(o * SR) for a, o, g in L); y = np.zeros(n); [y.__setitem__(slice(int(o * SR), int(o * SR) + len(a)), y[int(o * SR):int(o * SR) + len(a)] + a * g) for a, o, g in L]; return y

# --- gunshots: the recorded report, a pressure thump the small microphone cannot follow, everything driven into clipping
shots = []
for k in range(1, 5):
    x = load(f'opengameart/gunshot-{k}'); o = onsets(x); shots += [x[a:b] for a, b in zip(o, o[1:]) if b - a > .14 * SR]
weight = [np.sqrt((s[int(.02 * SR):int(.16 * SR)] ** 2).mean()) / (np.abs(s).max() + 1e-9) for s in shots]; best = [shots[i] for i in np.argsort(weight)[::-1][:5]]
for i, s in enumerate(best):
    s = norm(band(s, 45), 1); t = np.arange(int(.17 * SR)) / SR; thump = np.sin(2 * np.pi * (58 * t + 62 * .03 * (1 - np.exp(-t / .03)))) * np.exp(-t / .045); crack = band(rng.normal(size=int(.03 * SR)), 1800) * np.exp(-np.arange(int(.03 * SR)) / SR / .0045); body = band(rng.normal(size=int(.32 * SR)), 180, 2600) * np.exp(-np.arange(int(.32 * SR)) / SR / .055)
    y = np.tanh(3.4 * mix((s, 0, 1.), (thump, .001, .75), (norm(crack, 1), 0, .55), (norm(body, 1), .003, .34))); put(f'shot{i}', tail(band(y, 55, 9000), .0003, .12), .97)
# --- the pistol's own mechanism
r2 = load('opengameart/reload-2'); o = onsets(r2, .08, 4); put('magout', tail(load('opengameart/reload-1'))); put('magin', tail(r2[int(.86 * SR):])); put('slide', tail(load('opengameart/reload-4'))); put('dry', tail(load('opengameart/lever-1'))); put('switch', tail(band(load('opengameart/reload-3'), 1500)), .5)
c = []
for k in (1, 2):
    x = load(f'freesound/casing-{k}'); o = onsets(x, .05, 5); c += [x[a:min(b, a + int(.34 * SR))] for a, b in zip(o, o[1:]) if b - a > .05 * SR]
c = sorted(c, key=lambda s: -np.abs(s).max())[:4]
for i, s in enumerate(c): put(f'case{i}', tail(s, .0005, .05), .8)
# --- boots on grit: a dull heel, broken plaster under it
for i in range(6):
    heel = band(load(f'impact-sounds/footstep_concrete_00{i % 5}'), 60, 1400); n = int(.17 * SR); g = np.zeros(n)
    for _ in range(int(rng.integers(26, 50))): a = int(abs(rng.normal(.045, .035)) * SR) % (n - 200); m = int(rng.integers(30, 180)); g[a:a + m] += rng.normal(size=m) * np.exp(-np.arange(m) / m * 5) * rng.random() ** 2
    put(f'step{i}', tail(mix((norm(heel, 1), 0, .8), (norm(band(g, 900, 7000), 1), .008, .5)), .001, .04), .8)
for i in range(4): put(f'cloth{i}', tail(band(load(f'rpg-audio/cloth{i + 1}'), 150, 6500), .01, .08), .6)
# --- impacts
for i, (a, b) in enumerate(((2, 0), (3, 1), (5, 2))): put(f'wall{i}', tail(mix((norm(band(load(f'opengameart/ground_slam-{a}'), 250), 1), 0, .9), (norm(band(load(f'impact-sounds/impactMining_00{b}'), None, 900), 1), 0, .4)), .0003, .06))
for i in range(2): put(f'metal{i}', tail(mix((norm(load(f'impact-sounds/impactMetal_medium_00{i}'), 1), 0, .8), (norm(load(f'impact-sounds/impactMetal_light_00{i}'), 1), .002, .5)), .0003, .05)); put(f'glass{i}', tail(mix((norm(load(f'impact-sounds/impactGlass_medium_00{i}'), 1), 0, .7), (norm(band(load(f'impact-sounds/impactGlass_light_00{i}'), 1200), 1), .012, .7)), .0003, .05)); put(f'wood{i}', tail(mix((norm(load(f'impact-sounds/impactPlank_medium_00{i}'), 1), 0, .8), (norm(band(load('opengameart/ground_slam-3'), 900), 1), 0, .4)), .0003, .05)); put(f'flesh{i}', tail(mix((norm(load(f'impact-sounds/impactPunch_heavy_00{i}'), 1), 0, .9), (norm(band(load('rpg-audio/cloth2'), 300), 1), 0, .3)), .001, .05))
put('fall', tail(mix((norm(load('impact-sounds/impactSoft_heavy_000'), 1), .0, .8), (norm(load('opengameart/ground_slam-4'), 1), .02, .6), (norm(load('rpg-audio/cloth1'), 1), .0, .4), (norm(load('impact-sounds/impactSoft_heavy_001'), 1), .19, .5)), .002, .1))
t = np.arange(int(.05 * SR)) / SR
for i in range(2): put(f'near{i}', tail(band(rng.normal(size=len(t)), 1500) * np.exp(-t / .0035) + .5 * np.sin(2 * np.pi * np.cumsum(5200 - 60000 * t * (.7 + .3 * i)) / SR) * np.exp(-t / .012), .0002, .01), .9)
# --- lungs, wind through broken panes, water
b = load('opengameart/breath-3'); o = [int(q * SR) for q in (.12, 1.28, 2.44)]
for i, a in enumerate(o): put(f'breath{i}', tail(band(b[a:a + int(.62 * SR)], 180, 5000), .04, .12), .7)
for i in range(2): put(f'gasp{i}', tail(band(load(f'freesound/gasp-{i + 1}'), 120, 5000), .01, .1), .8)
w = load('opengameart/wind-4'); n = int(9 * SR); f = int(1.5 * SR); loop = w[:n + f].copy(); loop[:f] = loop[:f] * np.linspace(0, 1, f) ** .5 + loop[n:n + f] * np.linspace(1, 0, f) ** .5; put('wind', band(loop[:n], 60, 3500), .8)
for i in range(3): put(f'drip{i}', tail(load(f'freesound/drip-{i + 1}')[:int(.7 * SR)], .001, .05), .7)
t = np.arange(int(.12 * SR)) / SR; put('beep', tail(np.sin(2 * np.pi * 2730 * t) + .15 * np.sin(2 * np.pi * 8190 * t), .003, .006), .5)

assert len(shots) >= 5 and len(c) == 4 and all(np.isfinite(v).all() and np.abs(v).max() > 9000 for v in bank.values()), 'a sound came out empty'
pack.write(f'{OUT}/sounds.json', dict(rate=SR), bank); print(len(shots), 'reports found;', {k: round(len(v) / SR, 2) for k, v in bank.items()})
