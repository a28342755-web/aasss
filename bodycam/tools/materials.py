"""Surface textures: scanned CC0 maps finished with procedural relief, wear and print.
python materials.py <sources>  ->  assets/tex/<layer>_c.jpg (colour) and <layer>_n.jpg (normal x, y, roughness)"""
import math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as nd
from scipy.spatial import cKDTree

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'tex')
BIG = ['paint', 'plaster', 'concrete', 'terrazzo', 'ptile', 'ceramic', 'mosaic', 'walltile', 'greentile', 'slab', 'debris', *(f'scan{i}' for i in range(1, 7))]     # 1024 px, architecture and scans
SMALL = ['enamel', 'bare', 'alu', 'galv', 'wood', 'veneer', 'plank', 'laminate', 'rubber', 'fabric', 'plastic', 'vinyl', 'porcelain', 'marble', 'ceiling', 'gypsum', 'block', 'dust', 'rust', 'paper', 'paper2', 'card', 'plain']

#  name: layer, metres per repeat, tint, normal strength, roughness factor, metalness, [layer under the paint, how easily it flakes, how it takes water]
T = {
    'paint_white': ('paint', 2, (.93, .92, .87), 1, 1, 0, 'plaster', 1, .6), 'paint_green': ('paint', 2, (.57, .67, .59), 1, .8, 0, 'plaster', .8, .5), 'paint_blue': ('paint', 2, (.53, .62, .67), 1, .8, 0, 'plaster', .8, .5),
    'paint_grey': ('paint', 2, (.56, .58, .57), 1, .85, 0, 'plaster', .9, .5), 'concrete': ('concrete', 2, (1, 1, 1), 1, 1, 0, 'concrete', 0, .8), 'slab_ceiling': ('slab', 2.4, (1, 1, 1), 1, 1, 0, 'concrete', 0, .5),
    'floor_vinyl': ('ptile', 1.2, (1, 1, 1), 1, 1, 0, 'concrete', .7, 1), 'terrazzo': ('terrazzo', 1.2, (1, 1, 1), 1, 1, 0, 'concrete', .12, 1), 'floor_tile': ('ceramic', 1.2, (1, 1, 1), 1, 1, 0, 'concrete', .3, 1),
    'floor_mosaic': ('mosaic', .6, (1, 1, 1), 1, 1, 0, 'concrete', .4, 1), 'tile_wall': ('walltile', 1.2, (1, 1, 1), 1, 1, 0, 'plaster', .45, .3), 'tile_green': ('greentile', 1.2, (1, 1, 1), 1, 1, 0, 'plaster', .4, .3),
    'steel_cream': ('enamel', 1, (.90, .86, .74), 1, 1, 0), 'steel_grey': ('enamel', 1, (.60, .62, .62), 1, 1, 0), 'steel_white': ('enamel', 1, (.95, .95, .92), .8, .9, 0), 'steel_dark': ('enamel', .7, (.15, .15, .16), 1, 1, 0), 'red_steel': ('enamel', 1, (.62, .13, .10), 1, .9, 0),
    'frame': ('enamel', 1, (.70, .71, .66), 1, 1, 0), 'steel_door': ('enamel', 1.3, (.58, .63, .62), 1, 1, 0), 'steel': ('bare', .5, (1, 1, 1), 1, 1, 1), 'alu': ('alu', .6, (1, 1, 1), 1, 1, .9), 'tbar': ('enamel', 1, (.88, .88, .85), .5, 1, 0), 'duct': ('galv', .8, (1, 1, 1), 1, 1, .8), 'pipe_white': ('enamel', .8, (.85, .84, .78), 1, 1, 0),
    'rail_wood': ('wood', .8, (.62, .42, .28), 1, .75, 0), 'door': ('veneer', 1, (.86, .74, .58), 1, .9, 0), 'laminate_wood': ('veneer', 1, (.78, .62, .44), 1, .8, 0), 'plank': ('plank', .9, (1, .93, .85), 1, 1, 0), 'laminate': ('laminate', 1, (.88, .88, .84), 1, 1, 0),
    'rubber': ('rubber', .5, (.16, .16, .16), 1, 1, 0), 'cable': ('rubber', .3, (.10, .10, .10), .5, .8, 0), 'cable_white': ('rubber', .3, (.72, .70, .64), .5, .8, 0), 'hose': ('fabric', .25, (.86, .80, .66), 1, 1, 0), 'curtain': ('fabric', .5, (.72, .86, .80), 1, 1, 0),
    'seat': ('plastic', .7, (.16, .26, .41), 1, 1, 0), 'mattress': ('vinyl', .8, (.42, .55, .56), 1, 1, 0), 'vinyl_black': ('vinyl', .6, (.13, .13, .14), 1, .9, 0), 'ceramic': ('porcelain', .8, (.95, .95, .93), 1, 1, 0), 'marble': ('marble', .9, (.92, .90, .85), 1, 1, 0),
    'render': ('gypsum', 1.2, (.92, .91, .86), .7, .9, 0), 'skirting': ('rubber', .6, (.24, .22, .20), 1, .8, 0), 'ceiling_tile': ('ceiling', .6, (1, 1, 1), 1, 1, 0), 'ceiling_stain': ('ceiling', .6, (1, 1, 1), 1, 1, 0), 'gypsum': ('gypsum', .5, (.97, .96, .92), 1, 1, 0),
    'block': ('block', .5, (1, 1, 1), 1, 1, 0), 'rubble': ('block', .6, (1.08, 1.05, 1), 1, 1, 0), 'dust': ('dust', .5, (1, 1, 1), 1, 1, 0), 'rebar': ('rust', .2, (1, 1, 1), 1, 1, 0), 'paper': ('paper', 1, (1, 1, 1), .6, 1, 0), 'paper2': ('paper2', 1, (1, 1, 1), .6, 1, 0), 'cardboard': ('card', .5, (1, 1, 1), 1, 1, 0),
    'flake_white': ('gypsum', .3, (.96, .95, .90), .5, .7, 0), 'flake_green': ('gypsum', .3, (.52, .67, .57), .5, .6, 0), 'mirror': ('plain', 1, (.86, .88, .87), 0, .16, 1), 'lamp_tube': ('plain', 1, (.93, .94, .92), 0, .3, 0), 'lamp_glass': ('plain', 1, (.7, .7, .66), 0, .15, 0), 'shard': ('plain', 1, (.50, .55, .53), 0, .13, 0),
    'debris': ('debris', 2, (.90, .92, .93), 1, 1, 0), **{f'scan{i}{m}': (f'scan{i}', 4, (1, 1, 1), 1, 1, int(m == 'm')) for i in range(1, 7) for m in ('', 'm')},      # drawn by scans.py
}
TILE = {'ptile': (.3, .3), 'ceramic': (.2, .2), 'mosaic': (.05, .05), 'walltile': (.2, .24), 'greentile': (.15, .15)}      # metres; these come off as a whole
RUST = {'steel_cream': .10, 'steel_grey': .08, 'steel_white': .05, 'steel_dark': .05, 'red_steel': .06, 'frame': .10, 'steel_door': .09, 'pipe_white': .12}      # share of the paint gone from steel
for k, v in RUST.items(): T[k] = (*T[k], 'rust', v, 0)
for k, v in {'door': .055, 'laminate_wood': .06, 'laminate': .05}.items(): T[k] = (*T[k], 'card', v, 0)      # veneer chipped off its board
def rows(T=T):                                               # one line of the shader's table per surface
    lay = {n: i for L in (BIG, SMALL) for i, n in enumerate(L)}
    return [[lay[t[0]], round(1 / t[1], 4), t[3], t[4], *(round(x ** 2.2, 4) for x in t[2]), t[5], *((lay[t[6]], t[7], t[8]) if len(t) > 6 else (0, 0, 0)), float(t[0] in BIG), *TILE.get(t[0], (0, 0)), float(k == 'ceiling_stain'), 0] for k, t in T.items()]
FLAT = {'glass': (.02, .02, .02)}
CLOTH = ['terlenka', 'scuba_suede', 'jogging_melange', 'denim_fabric_05']      # twill of uniforms and jackets, gloves, sweatshirts, jeans: Poly Haven scans

def noise(n, lo=1, hi=None, beta=2., seed=0, sx=1., sy=1.):
    """Tileable noise with zero mean and unit deviation, limited to lo..hi cycles per tile; sx, sy stretch it."""
    r = np.random.default_rng(seed); f = np.fft.fft2(r.normal(size=(n, n))); q = np.fft.fftfreq(n) * n; k = np.hypot(q[None] * sx, q[:, None] * sy); k[0, 0] = 1e9
    a = k ** (-beta / 2) * (k >= lo) * (k <= (hi or n / 2)); x = np.real(np.fft.ifft2(f * a)); return ((x - x.mean()) / x.std()).astype('f4')

def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t): t = t[..., None] if np.ndim(a) == 3 and np.ndim(t) == 2 or np.ndim(b) == 1 and np.size(b) == 3 else t; return a * (1 - t) + np.asarray(b) * t
def rgb(l, c=(1, 1, 1)): return l[..., None] * np.asarray(c, 'f4')
def blur(x, s): return nd.gaussian_filter(x, s if x.ndim == 2 else (s, s, 0), mode='wrap')

def save(name, col, h=None, size=1., rough=.5, nxy=None):
    """h is relief in millimetres over `size` metres."""
    n = col.shape[0]; os.makedirs(OUT, exist_ok=True); g = np.zeros((n, n, 2), 'f4')
    if h is not None: k = n / (size * 1000) / 2; g[..., 0] = -(np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; g[..., 1] = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k; g /= np.sqrt(1 + (g ** 2).sum(-1, keepdims=True))
    if nxy is not None: g = g + nxy
    Image.fromarray((np.clip(col, 0, 1) * 255 + .5).astype('u1')).save(f'{OUT}/{name}_c.jpg', quality=88, subsampling=0)
    Image.fromarray((np.clip(np.dstack([g * .5 + .5, np.broadcast_to(rough, (n, n))]), 0, 1) * 255 + .5).astype('u1')).save(f'{OUT}/{name}_n.jpg', quality=86, subsampling=0)

def scan(path, n):
    im = Image.open(path).convert('RGB'); m = min(im.size); im = im.resize((n, n), Image.LANCZOS) if im.width != im.height or m != n else im; return np.asarray(im, 'f4') / 255
def lum(c): return c @ np.array([.2126, .7152, .0722], 'f4')
def lines(n, count, seed, lo, hi, width=1, angle=None):      # scratches, wrapped around the tile
    r = np.random.default_rng(seed); im = Image.new('L', (3 * n, 3 * n)); d = ImageDraw.Draw(im)
    for _ in range(count):
        x, y, a, l, v = r.random() * n, r.random() * n, r.random() * math.pi if angle is None else angle + r.normal() * .12, (lo + (hi - lo) * r.random() ** 3) * n, int(60 + 195 * r.random())
        for i in range(3):
            for j in range(3): d.line([x + i * n, y + j * n, x + i * n + math.cos(a) * l, y + j * n + math.sin(a) * l], fill=v, width=width)
    return np.asarray(im, 'f4')[n:2 * n, n:2 * n] / 255

def cells(n, count, seed, k=2):                              # periodic Voronoi: distances to the k nearest seeds and their numbers
    r = np.random.default_rng(seed); p = r.random((count, 2)) * n; q = np.concatenate([p + [i * n, j * n] for i in (-1, 0, 1) for j in (-1, 0, 1)]); w = np.stack([noise(n, 8, 90, 2, seed + 5), noise(n, 8, 90, 2, seed + 6)], -1) * 1.6
    g = np.stack(np.meshgrid(np.arange(n) + .5, np.arange(n) + .5), -1) + w; d, i = cKDTree(q).query(g.reshape(-1, 2), k=k, workers=4); return d.reshape(n, n, k), (i % count).reshape(n, n, k)

def tiles(n, nu, nv, grout, seed, brick=0):                  # tile number, distance to the joint in pixels, position inside the tile
    y, x = np.mgrid[:n, :n]; v = (y + .5) / n * nv; j = np.floor(v).astype(int); u = ((x + .5) / n * nu + brick * (j % 2)) % nu; i = np.floor(u).astype(int); fu, fv = u - i, v - j
    d = np.minimum(np.minimum(fu, 1 - fu) * n / nu, np.minimum(fv, 1 - fv) * n / nv) - grout / 2; return (j * nu + i) % (nu * nv), d, fu, fv, i, j

def glazed(name, n, size, nu, nv, col, grout_px, seed, wav=.35, rgh=.13, crack=.04, gc=(.42, .40, .36), var=.03, flat=False):
    r = np.random.default_rng(seed); t, d, fu, fv, _, _ = tiles(n, nu, nv, grout_px, seed); m = step(-.3, 1.3, d); g = noise(n, 2, None, 1.6, seed); f = noise(n, 60, None, .6, seed + 1); tone = (1 + r.normal(size=nu * nv) * var)[t]
    c = rgb(tone * (1 + f * .012 + g * .012), col); jn = rgb(1 + noise(n, 20, None, 1, seed + 2) * .13 - .2 * step(0, 1.5, g), gc); c = mix(jn, c, m); c = mix(c, (.30, .25, .18), step(8, 0, d) * m * .22 * step(-.5, 1.5, g))
    d2, i2 = cells(n, 26, seed + 3); cr = step(1.3, .2, (d2[..., 1] - d2[..., 0]) / 2) * (r.random(nu * nv) < crack)[t] * m; c = mix(c, (.13, .12, .10), cr * .8)
    tx, ty = r.normal(size=(2, nu * nv)) * .006; h = m * .55 - cr * .3 + noise(n, 3, 40, 2.4, seed + 4) * wav * .06; h = h + (step(6, 0, d) * -.10 if not flat else 0)
    save(name, c, h, size, np.where(m > .5, rgh + .05 * np.clip(g + .5, 0, 3) + .2 * cr, .85), np.stack([tx[t], ty[t]], -1) * m[..., None])

def weave(src, i, n=512, w=64):                              # cloth seen from close by, 13 cm per repeat: relief in r and g, light and dark yarn in b
    c, g = (scan(f'{src}/cloth/{CLOTH[i]}_{k}.jpg', 1024) for k in ('Diffuse', 'nor_gl')); L = lum(c ** 2.2); g = g[..., :2] - g[..., :2].mean((0, 1)); a = np.dstack([.5 + g * .15 / g.std(), .5 * L / blur(L, 70)])[:n + w, :n + w]; t = step(0, 1, np.arange(w) / w)
    for _ in range(2): a = a.swapaxes(0, 1); a[:w] = a[:w] * t[:, None, None] + a[n:] * (1 - t[:, None, None]); a = a[:n]      # its rim fades into itself
    Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype('u1')).save(f'{OUT}/cloth{i}_w.jpg', quality=88, subsampling=0)

def chips(n, count, seed, warp):
    r = np.random.default_rng(seed); p = r.random((count, 2)) * n; q = np.concatenate([p + [i * n, j * n] for i in (-1, 0, 1) for j in (-1, 0, 1)])
    g = np.stack(np.meshgrid(np.arange(n) + .5, np.arange(n) + .5), -1) + np.stack([noise(n, 3, 200, 2.3, seed + k) for k in (5, 6)], -1) * warp; d, i = cKDTree(q).query(g.reshape(-1, 2), k=2, workers=4); return ((d[:, 1] - d[:, 0]) / 2).reshape(n, n), r.random(count).astype('f4')[(i[:, 0] % count).reshape(n, n)]
def peel(n=2048):                                            # paint comes off in chips of three sizes. r: the order they go in (uniform), g: distance to the crack round the chip, b: how far it has lifted
    rank = lambda x: (lambda o: (o.__setitem__(np.argsort(x, axis=None), np.linspace(0, 1, x.size, dtype='f4')), o.reshape(x.shape))[1])(np.empty(x.size, 'f4')); A, B, C = chips(n, 150, 11, n * .016), chips(n, 1700, 21, n * .006), chips(n, 17000, 31, n * .0022)
    o = rank(.34 * rank(noise(n, 1, 9, 2.6, 1)) + .30 * A[1] + .22 * B[1] + .14 * C[1] + noise(n, 40, None, .8, 3) * .004); edge = np.minimum(np.minimum(A[0], B[0] / .8), C[0] / .55) / (14 * n / 2048)
    Image.fromarray((np.dstack([o, np.clip(edge, 0, 1), .5 * A[1] + .5 * B[1]]) * 255 + .5).astype('u1')).save(f'{OUT}/peel.webp', quality=92, method=6)

def main(src):
    fit, aen = f'{src}/fitout', f'{src}/aenv'; B, M = 1024, 512
    # --- architecture
    pl = scan(f'{fit}/wall.plaster-white_0.png', B); L = lum(pl); L /= L.mean(); pn = scan(f'{fit}/wall.plaster-white_1.png', B)[..., :2] * 2 - 1; soft = blur(L, 3); fine = L / soft
    orange = noise(B, 170, 420, .5, 1); crack, _ = cells(B, 11, 9); hair = step(1.1, .1, (crack[..., 1] - crack[..., 0]) / 2) * step(.1, .9, noise(B, 1, 6, 2, 3))
    c = rgb(.86 * (1 + (soft - 1) * .32) * (1 + (fine - 1) * .5) * (1 + noise(B, 1, 30, 2.2, 4) * .012), (1, .992, .97)); c = mix(c, (.36, .33, .28), hair * .55); c = mix(c, (.45, .40, .33), lines(B, 160, 5, .004, .10) * .25)
    save('paint', c, orange * .035 + noise(B, 6, 80, 2.2, 6) * .10 - hair * .35, 2, .44 + .06 * noise(B, 2, 60, 1.6, 7) + .25 * hair, pn * .25)
    c = rgb(.60 * (1 + (soft - 1) * .9) * (1 + (fine - 1) * 1.3) * (1 + noise(B, 40, None, .8, 8) * .05), (1, .955, .89)); save('plaster', c, noise(B, 30, None, 1.5, 10) * .16, 2, .92, pn * .8)
    cf = lum(scan(f'{fit}/floor.concrete_0.png', B)); cf /= blur(cf, 120); pit = step(1.6, 2.6, noise(B, 90, 260, .5, 11)); c = rgb(.50 * np.clip(cf, .3, 1.8) ** .75 * (1 + noise(B, 60, None, .5, 12) * .045) * (1 - pit * .3), (1, .985, .95))
    save('concrete', c, noise(B, 12, None, 1.8, 13) * .14 - pit * .5, 2, .78 - .10 * step(.9, 1.3, cf))
    r = np.random.default_rng(3); d, i = cells(B, 15000, 21); gap = (d[..., 1] - d[..., 0]) / 2; k = len(PAL := np.array([(.86, .84, .78), (.80, .77, .69), (.70, .67, .60), (.50, .49, .47), (.30, .29, .28), (.55, .38, .30), (.90, .89, .86), (.62, .55, .44)])); ci = r.choice(k, 15000, p=[.24, .18, .14, .12, .08, .07, .11, .06]); keep = r.random(15000) < .74
    chip = step(.2, 1.1, gap - .25) * keep[i[..., 0]]; mtx = rgb(.60 * (1 + noise(B, 100, None, .3, 22) * .07), (1, .96, .88)); c = mix(mtx, 0, chip * 0) * (1 - chip[..., None]) + (PAL[ci] * (1 + r.normal(size=(15000, 1)) * .06))[i[..., 0]] * chip[..., None]
    y, x = np.mgrid[:B, :B]; e = np.minimum(np.minimum(x, B - 1 - x), np.minimum(y, B - 1 - y)); brass = step(3.2, 2.0, e); c = mix(c * (1 + noise(B, 1, 12, 2, 23)[..., None] * .03), (.55, .43, .22), brass * .9); c = mix(c, (.35, .31, .25), step(6, 2.5, e) * (1 - brass) * .5); s = lines(B, 500, 24, .01, .22)
    save('terrazzo', c, -step(5, 2, e) * .15 - s * .01, 1.2, .25 + .05 * noise(B, 2, 50, 1.8, 25) + .16 * s + .05 * (1 - chip), None)
    t, d, fu, fv, ti, tj = tiles(B, 4, 4, 1.0, 0); m1 = noise(B, 5, 200, 1.9, 31, 1, .45) * .8 + noise(B, 40, None, 1, 32) * .35; m2 = noise(B, 5, 200, 1.9, 33, .45, 1) * .8 + noise(B, 40, None, 1, 34) * .35; m = np.where((ti + tj) % 2, m1, m2); tone = 1 + r.normal(size=16)[t] * .022
    c = mix(rgb(tone, (.66, .60, .49)), (.47, .42, .33), step(.2, 1.6, m) * .55); c = mix(c, (.80, .76, .67), step(-.4, -1.8, m) * .6); jn = step(1.4, .1, d); c = mix(c, (.16, .14, .11), jn * .8); sc = lines(B, 90, 35, .02, .10, 3); c = mix(c, (.12, .11, .10), blur(sc, .8) * .5)
    save('ptile', c, -jn * .4 + noise(B, 3, 30, 2, 36) * .05 + r.normal(size=16)[t] * .05, 1.2, .36 + .06 * noise(B, 2, 80, 1.5, 37) + .12 * lines(B, 700, 38, .01, .2), np.stack([r.normal(size=16)[t], r.normal(size=16)[t]], -1) * .004)
    glazed('ceramic', B, 1.2, 6, 6, (.63, .64, .58), 3.4, 41, .5, .24, .05, (.27, .25, .21), .03); glazed('mosaic', B, .6, 12, 12, (.56, .66, .68), 4.2, 43, .5, .2, .03, (.40, .38, .34), .07); glazed('walltile', B, 1.2, 6, 5, (.86, .86, .82), 2.6, 45, 1.6, .10, .03, (.52, .49, .43), .012); glazed('greentile', B, 1.2, 8, 8, (.38, .58, .50), 2.8, 47, 1.5, .11, .04, (.44, .42, .37), .035)
    ws = scan(f'{fit}/wall.concrete_0.png', B); l = lum(ws); l /= l.mean(); c = rgb(.47 * l ** .8 * (1 + noise(B, 40, None, .7, 51) * .05), (1, .975, .93)); wn = scan(f'{fit}/wall.concrete_1.png', B)[..., :2] * 2 - 1; pit = step(1.9, 2.7, noise(B, 60, 200, .6, 52)); save('slab', mix(c, (.12, .11, .1), pit * .6), -pit * .8, 2.4, .88, wn)
    # --- metals and coatings
    sc = lines(M, 130, 63, .01, .16); fine = lines(M, 900, 68, .004, .05); grime = noise(M, 1, 60, 2, 64); wipe = noise(M, 2, 90, 1.7, 65)
    c = rgb(.90 * (1 + grime * .022 + noise(M, 60, None, .3, 66) * .006)); c = mix(c, (.60, .53, .43), step(.4, 2.2, wipe) * .28); c = mix(c, (.55, .53, .49), sc * .4 + fine * .12)
    save('enamel', c, noise(M, 60, 170, .6, 67) * .014 - sc * .01, 1, .36 + .06 * grime + .16 * step(.2, 2, wipe) + .12 * sc)
    for nm, f, tone, tint, rg, dirt in (('bare', 'Metal009', .66, (1, .985, .955), .30, .35), ('alu', 'Metal009', .60, (.985, .99, 1), .40, .5)):
        a = lum(scan(f'{aen}/{f}_2K-JPG/{f}_2K_Color.jpg', M)); a /= a.mean(); g = noise(M, 1, 90, 1.7, 70 + len(nm)); sp = step(1.6, 2.6, noise(M, 20, None, 1, 71 + len(nm))); c = rgb(tone * (1 + (a - 1) * 1.2) * (1 - dirt * .28 * step(-.6, 1.8, g)), tint); c = mix(c, (.40, .36, .30), sp * dirt * .7); save(nm, c, lines(M, 300, 72, .02, .3, 1, 0) * -.004, .5, np.clip(rg + .12 * step(-.5, 1.6, g) + .35 * sp * dirt + (a - 1) * .6 + .08 * lines(M, 200, 73, .02, .2), .1, 1))
    _, i = cells(M, 420, 75); z = r.random(420)[i[..., 0]]; c = rgb(.52 + .12 * z + noise(M, 2, 40, 2, 76) * .02, (.98, 1, 1.01)); save('galv', c, noise(M, 3, 14, 2, 77) * .12, .8, .38 + .14 * z + .06 * noise(M, 2, 60, 1.6, 78))
    # --- wood, plastics, cloth
    for nm, f, n_ in (('wood', 'wall.walnut', 1), ('veneer', 'wall.oak', 1)):
        a = scan(f'{fit}/{f}_0.png', M); a = a / a.mean((0, 1)) ; g = noise(M, 1, 40, 2, 81); w = step(1.5, 2.3, noise(M, 4, None, 1.5, 82)); c = np.clip(a, .4, 1.6) * .84 * (1 + g[..., None] * .025); c = mix(c, (.50, .47, .42), lines(M, 90, 83, .01, .14) * .5); c = mix(c, (1., .93, .80), w * .4); save(nm, c, lum(a) * .10 - w * .15, .8, .42 + .06 * g + .25 * w)
    a = scan(f'{aen}/brown_planks_04_2k_jpg/brown_planks_04_diff_2k.jpg', 2048); w = a[70:300, 150:1174]; w = np.concatenate([w, w[::-1]], 0); w = np.asarray(Image.fromarray((w * 255).astype('u1')).resize((M, M), Image.LANCZOS), 'f4') / 255; save('plank', np.clip(w * 1.12, 0, 1).transpose(1, 0, 2), lum(blur(w, .7)).transpose(1, 0) * 1.6, .9, .82)
    g = noise(M, 1, 60, 1.8, 91); save('laminate', mix(rgb(.88 + g * .012), (.45, .40, .32), lines(M, 60, 92, .01, .1) * .4), noise(M, 60, 200, .3, 93) * .006, 1, .38 + .05 * g); g = noise(M, 1, None, 1.5, 94); save('rubber', rgb(.80 + g * .06) * (1 + noise(M, 60, None, .2, 95)[..., None] * .03), noise(M, 50, None, 1, 96) * .02, .5, .66 + .06 * g)
    y, x = np.mgrid[:M, :M]; wv = np.sin(x * math.tau * 170 / M) * (np.sin(y * math.tau * 85 / M) > 0) + np.sin(y * math.tau * 170 / M) * (np.sin(x * math.tau * 85 / M) > 0); g = noise(M, 1, 50, 2, 98); st = step(1.0, 1.9, noise(M, 1, 24, 2.4, 99)); c = mix(rgb(.86 + wv * .025 + noise(M, 120, None, 0, 97) * .02 + g * .012), (.60, .49, .33), st * .35); save('fabric', c, wv * .05, .5, .93)
    sc = lines(M, 420, 101, .01, .12); g = noise(M, 1, 50, 1.9, 102); c = mix(rgb(.9 + g * .035), (1, 1, 1), sc * .35); save('plastic', c * (1 + noise(M, 70, None, .2, 103)[..., None] * .02), noise(M, 90, None, .4, 104) * .012, .7, .42 + .05 * g + .22 * sc)
    le = scan(f'{fit}/fabric.leather_1.png', M)[..., :2] * 2 - 1; g = noise(M, 1, 40, 2.2, 106); cr = np.exp(-np.abs(noise(M, 2, 14, 2.4, 107)) * 26); st = step(.9, 2, noise(M, 1, 30, 2.2, 108)); c = mix(rgb(.88 + g * .03 - cr * .10), (.42, .34, .24), st * .5); save('vinyl', c, -cr * .5 + noise(M, 2, 9, 2.6, 109) * 1.2, .8, .40 + .06 * g + .2 * st, le * .35)
    g = noise(M, 1, 60, 1.8, 111); save('porcelain', mix(rgb(.92 + g * .008), (.52, .42, .28), step(1.1, 2.6, noise(M, 1, 90, 1.9, 112)) * .6), None, 1, .10 + .08 * step(0, 2, g)); a = scan(f'{fit}/wall.stone_0.png', M); a = a / a.mean((0, 1)); save('marble', np.clip(.80 * a, 0, 1) * (1 + noise(M, 1, 50, 2, 113)[..., None] * .02), None, 1, .24 + .10 * step(-.5, 1.5, noise(M, 1, 40, 2, 114)))
    # --- ceiling board, plaster, masonry
    y, x = np.mgrid[:M, :M] / M; f1 = noise(M, 16, 60, .8, 121, 1, .55); worm = step(.16, .04, np.abs(f1)) * step(.35, .9, noise(M, 24, 70, .8, 122)); pin = step(2.35, 2.7, noise(M, 110, 250, 0, 123)); hole = np.maximum(worm, pin); g = noise(M, 1, 40, 2.2, 124); c0 = mix(rgb(.86 + g * .014, (1, .985, .94)), (.33, .31, .28), hole * .72); h = -hole * .9 + noise(M, 60, None, .8, 125) * .02; save('ceiling', c0, h, .6, .95)
    g = noise(M, 1, None, 1.7, 141); save('gypsum', rgb(.88 + g * .022 + noise(M, 80, None, .2, 142) * .012, (1, .985, .95)), noise(M, 10, None, 1.7, 143) * .12, .5, .93)
    d, i = cells(M, 2600, 145); z = r.random(2600)[i[..., 0]]; ag = step(.6, 1.4, (d[..., 1] - d[..., 0]) / 2) * (z > .55); g = noise(M, 1, None, 1.5, 146); c = rgb(.47 + g * .035 + noise(M, 70, None, .3, 147) * .03, (1, .975, .93)); c = mix(c, rgb(.30 + z * .35, (1, .96, .90)), ag * .6); pt = step(1.5, 2.3, noise(M, 30, 120, .8, 148)); save('block', c * (1 - pt[..., None] * .35), g * .4 + ag * .15 - pt * .9, .5, .95)
    g = noise(M, 2, None, 1.2, 151); save('dust', rgb(.50 + g * .05, (1, .955, .89)), noise(M, 12, None, 1.2, 152) * .5, .5, 1); g = noise(M, 3, None, 1.3, 153); save('rust', mix(rgb(.26 + g * .05, (1, .60, .38)), (.52, .29, .14), step(.2, 1.8, g) * .7), g * .15, .2, .85)
    # --- print
    gb = lambda s, b='Regular': ImageFont.truetype(f'{src}/fonts/NanumGothic-{b}.ttf', s); pen = lambda s: ImageFont.truetype(f'{src}/fonts/NanumPenScript-Regular.ttf', s); W = '환자 성명 병실 담당 간호 기록 투약 혈압 체온 맥박 호흡 검사 결과 처방 주사 수액 배액 섭취 관찰 상태 안정 수면 통증 호소 교환 드레싱 보호자 설명 퇴원 예정 외래 재진 확인'.split()
    for nm, k in (('paper', 1), ('paper2', 2)):
        im = Image.new('RGB', (724, 1024), (236, 233, 222)); g = ImageDraw.Draw(im); ink = (52, 50, 54); blue = (42, 52, 110); q = np.random.default_rng(k)
        g.text((362, 62), ('간 호 기 록 지', '투 약 및 처 치 기 록')[k - 1], font=gb(40, 'Bold'), fill=ink, anchor='mm'); g.text((60, 112), '입원 병동', font=gb(19, 'Bold'), fill=ink)
        for i in range(24): yy = 142 + i * 35; g.line([55, yy, 669, yy], fill=ink, width=2 if i in (0, 2, 23) else 1)
        for xx in ((55, 160, 290, 560, 669) if k == 1 else (55, 200, 318, 436, 554, 669)): g.line([xx, 142, xx, 142 + 23 * 35], fill=ink, width=1)
        for i in range(23):
            yy = 160 + i * 35
            for xx, wd in ((62, 90), (168, 110), (298, 250), (567, 95)):
                if q.random() < (.95 if i < 2 else .62 * (i < 17)): s = ' '.join(q.choice(W, 1 + wd // 90)); g.text((xx + q.integers(6), yy + q.integers(-3, 4)), s if i < 2 else (s if xx > 160 and xx < 560 else f'{q.integers(1, 13)}/{q.integers(1, 29)} {q.integers(6, 24)}:{q.integers(0, 6)}0'), font=gb(16) if i < 2 else pen(27), fill=ink if i < 2 else blue, anchor='lm')
        a = np.asarray(im.resize((M, M), Image.LANCZOS), 'f4') / 255; st = step(.7, 1.5, noise(M, 1, 30, 2.3, 160 + k)); fold = np.exp(-np.abs(np.mgrid[:M, :M][0] / M - .5) * 160) + np.exp(-np.abs(np.mgrid[:M, :M][1] / M - .5) * 160); foot = step(.3, .9, noise(M, 20, None, .8, 165 + k)) * step(.1, .8, noise(M, 1, 7, 2, 167 + k))
        a = mix(a, a * np.array([.80, .70, .52]), st * .7); a = mix(a, a * .68, np.clip(fold, 0, 1) * .5); a = mix(a, (.30, .27, .23), foot * .55); save(nm, a * .94, noise(M, 1, 30, 2.4, 170 + k) * .8 + fold * .4, .3, .85)
    g = noise(M, 1, 80, 1.8, 181); y, x = np.mgrid[:M, :M]; fl = np.sin(x * math.tau * 70 / M); save('card', rgb(.66 + g * .03 + fl * .010, (1, .80, .58)), fl * .06, .5, .9); save('plain', np.ones((8, 8, 3)), None, 1, 1.)
    # --- cloth from close by, flaking paint, and noise shared by the shader (tint, chipped edges, dust, water)
    for i in range(len(CLOTH)): weave(src, i)
    peel()
    nz = lambda *a: np.clip(noise(256, *a) * .17 + .5, 0, 1); Image.fromarray((np.dstack([nz(1, 128, 2.1, 201), nz(6, 128, 1.1, 202), nz(1, 20, 1.6, 203)]) * 255).astype('u1')).save(f'{OUT}/noise.png')

if __name__ == '__main__': main(sys.argv[1])
