"""The third floor of a closed hospital, 28 x 16 m. South is -Y (sun side), the corridor runs west to east."""
import math, os
import numpy as np
from scipy.ndimage import gaussian_filter
from geo import *
from decals import RECT, SIZE
from scans import NPZ, STONES
SCANS = dict(np.load(NPZ))

H, CEIL = 3.0, 2.62                 # structural slab, suspended ceiling
CY0, CY1, T = 6.6, 9.2, .15         # corridor, partition thickness
SILL, HEAD, DH = .88, 2.42, 2.12
ROOMS = {  # x0, x1, y0, y1, floor, wall below, wall above, split height
    'stair': (0, 4.2, 0, 6.45, 'terrazzo', 'paint_grey', 'paint_white', 1.22), 'exam': (4.35, 11, 0, 6.45, 'floor_tile', 'paint_blue', 'paint_white', 1.22),
    'lobby': (11.15, 20, 0, 6.6, 'terrazzo', 'paint_green', 'paint_white', 1.22), 'office': (20.15, 28, 0, 6.45, 'floor_vinyl', 'paint_white', 'paint_white', 1.22),
    'wardA': (0, 7, 9.35, 16, 'floor_vinyl', 'paint_green', 'paint_white', 1.22), 'wash': (7.15, 11, 9.35, 16, 'floor_mosaic', 'tile_wall', 'paint_white', 1.8),
    'wardB': (11.15, 18, 9.35, 16, 'floor_vinyl', 'paint_blue', 'paint_white', 1.22), 'theatre': (18.15, 28, 9.35, 16, 'floor_tile', 'tile_green', 'paint_white', 2.1)}
ZONES = {**{k: v[:4] for k, v in ROOMS.items()}, 'corW': (0, 9.5, CY0, CY1), 'corM': (9.5, 19.5, CY0, CY1), 'corE': (19.5, 28, CY0, CY1)}
WIN_S = [(1.3, 2.9), (5.0, 6.9), (8.2, 10.1), (11.8, 13.8), (14.6, 16.6), (17.4, 19.4), (21.3, 23.3), (24.8, 26.8)]
WIN_N = [(.9, 2.8), (4.1, 6.0), (12.0, 13.9), (15.2, 17.1), (20.2, 22.1), (24.6, 26.5)]
DOORS_S = [(1.1, 2.9), (5.2, 6.15), (25.3, 26.25)]
DOORS_N = [(4.5, 5.9), (8.3, 9.2), (12.1, 13.5), (21.2, 22.8)]
SIDE_DOOR = (20.075, 4.3, 5.2)      # office to lobby
def jagged(y0, y1, top, seed):      # a hole knocked through block work: one rectangle per 20 cm course
    r = np.random.default_rng(seed); out = []; z = 0.
    while z < top:
        k = 1 - (z / top) ** 3 * .55; m = (y0 + y1) / 2; w = (y1 - y0) / 2 * k; q = lambda: round(r.integers(-1, 2) * .13, 2)
        out.append((round(m - w + q(), 2), round(m + w + q(), 2), round(z, 2), round(min(z + .2, top), 2))); z += .2
    return out
BREAK_EL, BREAK_BT = jagged(2.0, 3.9, 2.2, 3), jagged(11.6, 13.2, 2.0, 8)

def face(m, side, r, holes=(), sp=1.22, base=True, z1=H):
    x0, x1, y0, y1 = r; o = [(a, b, c, d) for a, b, c, d in holes]
    A, B, f = {'s': ((x1, y0), (x0, y0), lambda a, b: (x1 - b, x1 - a)), 'n': ((x0, y1), (x1, y1), lambda a, b: (a - x0, b - x0)), 'w': ((x0, y0), (x0, y1), lambda a, b: (a - y0, b - y0)), 'e': ((x1, y1), (x1, y0), lambda a, b: (y1 - b, y1 - a))}[side]
    hs = [(*f(a, b), c, d) for a, b, c, d in o]; wall(m, A, B, 0, z1, hs, sp, uoff=float(rng.random() * 9)); L = abs(A[0] - B[0]) + abs(A[1] - B[1])
    cuts = sorted((h[0], h[1]) for h in hs if h[2] <= .01); d = ((B[0] - A[0]) / L, (B[1] - A[1]) / L); n = (d[1], -d[0]); u = 0; ang = math.degrees(math.atan2(d[1], d[0]))
    segs = []; [segs.append((u, c[0])) or (u := c[1]) for c in cuts]; segs.append((u, L))
    for a, b in segs:
        if b - a < .05: continue
        c = (a + b) / 2
        if base:
            with at(A[0] + d[0] * c + n[0] * .006, A[1] + d[1] * c + n[1] * .006, .05, ang): box('skirting', (0, 0, 0), ((b - a) / 2, .006, .05), .003, .4, skip=('+y', '-z'))
        with at(A[0] + d[0] * c - n[0] * .06, A[1] + d[1] * c - n[1] * .06, H / 2, ang): solid((0, 0, 0), ((b - a) / 2, .06, H / 2))
    for a, b, lo, hi in hs:         # above doors, below and above windows
        c = (a + b) / 2
        with at(A[0] + d[0] * c - n[0] * .06, A[1] + d[1] * c - n[1] * .06, 0, ang):
            if lo > .01: solid((0, 0, lo / 2), ((b - a) / 2, .06, lo / 2))
            if hi < H - .01: solid((0, 0, (hi + H) / 2), ((b - a) / 2, .06, (H - hi) / 2))

def glass(x0, x1, z0, z1, state):
    if state == 'gone': return
    if state == 'broken':
        for i in range(9):
            e = rng.integers(4); w, h = x1 - x0, z1 - z0; t = rng.random(); s = .05 + rng.random() * .16; k = .06 + rng.random() ** 2 * .34
            P = [(x0 + w * t, z0), (x0 + min(w, w * t + s), z0), (x0 + w * t + s * rng.random(), z0 + k)] if e == 0 else [(x0, z0 + h * t), (x0, z0 + min(h, h * t + s)), (x0 + k, z0 + h * t + s * rng.random())] if e == 1 else \
                [(x1, z0 + h * t), (x1, z0 + min(h, h * t + s)), (x1 - k, z0 + h * t + s * rng.random())] if e == 2 else [(x0 + w * t, z1), (x0 + min(w, w * t + s), z1), (x0 + w * t + s * rng.random(), z1 - k)]
            P = np.array([(p[0], 0, p[1]) for p in P]); add('glass', P, np.tile([0, 1., 0], (3, 1)), P[:, [0, 2]], [[0, 1, 2]], 'GL')
        return
    P = np.array([(x0, 0, z0), (x1, 0, z0), (x1, 0, z1), (x0, 0, z1)]); add('glass', P, np.tile([0, 1., 0], (4, 1)), P[:, [0, 2]] + rng.random(2) * 3, [[0, 1, 2], [0, 2, 3]], 'GL')
    solid(((x0 + x1) / 2, 0, (z0 + z1) / 2), ((x1 - x0) / 2, .004, (z1 - z0) / 2), 'glass')

def window(x, y, w, side=1, z0=SILL, z1=HEAD, boards=0):
    """Two sliding aluminium sashes under a fixed light; side = +1 when the room lies towards +Y."""
    with at(x + w / 2, y, 0, 0 if side > 0 else 180):   # local: room at +Y, wall 25 cm deep towards -Y
        h = w / 2; D = .25
        box('marble', (0, -.045, z0 - .014), (h + .05, .095, .016), .005, .3)
        box('render', (0, -D / 2, z1 - .004), (h, D / 2, .006), .001, .3, skip=('+z',))
        for s in (-1, 1): box('render', (s * (h - .004), -D / 2, (z0 + z1) / 2), (.006, D / 2, (z1 - z0) / 2), .001, .3)
        box('render', (0, -D + .05, z0 - .01), (h, .06, .012), .002, .3)
        with at(0, -.125, 0):
            tr = z1 - .46 if z1 - z0 > 1 else z1; f = .028
            for c, k in (((0, 0, z0 + f + .004), (h, .05, f)), ((0, 0, z1 - f - .01), (h, .05, f)), ((-h + f, 0, (z0 + z1) / 2), (f, .05, (z1 - z0) / 2)), ((h - f, 0, (z0 + z1) / 2), (f, .05, (z1 - z0) / 2))): box('alu', c, k, .003, .3)
            if tr < z1:
                box('alu', (0, 0, tr), (h - 2 * f, .045, .022), .003, .3); box('alu', (0, 0, (tr + z1) / 2), (.018, .03, (z1 - tr) / 2 - .05), .003, .3)
                for s in (-1, 1): glass(min(s * .02, s * (h - 2 * f)), max(s * .02, s * (h - 2 * f)), tr + .02, z1 - 2 * f, rng.choice(['ok', 'ok', 'ok', 'broken']))
            lo, hi = z0 + 2 * f + .006, tr - .022
            for s in (-1, 1):                                        # sashes, one of them sometimes slid open
                slide = rng.choice([0, 0, 0, .35, .8]) if s > 0 else 0; cx = s * (h - 2 * f) / 2 - s * slide * (h - 2 * f); k = (h - 2 * f) / 2 + .012
                with at(cx, s * .018, 0):
                    for c, q in (((0, 0, lo + .026), (k, .014, .026)), ((0, 0, hi - .02), (k, .014, .02)), ((-k + .02, 0, (lo + hi) / 2), (.02, .014, (hi - lo) / 2)), ((k - .02, 0, (lo + hi) / 2), (.02, .014, (hi - lo) / 2))): box('alu', c, q, .003, .3)
                    box('rubber', (s * (k - .02), .016, (lo + hi) / 2 - .1), (.009, .006, .06), .002, .2)
                    glass(-k + .04, k - .04, lo + .052, hi - .04, rng.choice(['ok', 'ok', 'ok', 'broken', 'gone']))
        for i in range(boards):                                      # plywood and planks nailed over the inside
            zc = z0 + .13 + i * (z1 - z0 - .1) / boards + rng.normal() * .03
            with at(rng.normal() * .03, .022 + .003 * (i % 2), zc, roll=float(rng.normal() * 3.2)): box('plank', (0, 0, 0), (h + .12 + rng.random() * .1, .011, .085 + rng.random() * .02), .002, .3, hit='wood', grain=0)

def door(x, y, w, side=1, swing=70, leaf='door', panel=True, both=False, hinge=-1, thick=T):
    """Steel frame lining an opening of width w starting at x in a wall centred on y; the leaf opens by `swing` degrees towards `side`."""
    with at(x + w / 2, y, 0, 0 if side > 0 else 180):
        h = w / 2; d = thick / 2 + .012
        for s in (-1, 1): box('frame', (s * (h - .02), 0, DH / 2), (.022, d, DH / 2), .004, .3); box('frame', (s * (h + .022), d - .004, DH / 2 + .02), (.028, .006, DH / 2 + .02), .002, .3); box('frame', (s * (h + .022), -d + .004, DH / 2 + .02), (.028, .006, DH / 2 + .02), .002, .3)
        box('frame', (0, 0, DH - .02), (h, d, .022), .004, .3); box('frame', (0, d - .004, DH + .022), (h + .05, .006, .028), .002, .3); box('frame', (0, -d + .004, DH + .022), (h + .05, .006, .028), .002, .3)
        for s in ((-1, 1) if both else (hinge,)):
            a = swing if np.isscalar(swing) else swing[0 if s < 0 else 1]
            if a is None: continue
            lw = (w - .09) / (2 if both else 1)
            with at(s * (h - .045), d - .02, 0, -s * 0 + (a if s < 0 else -a)): door_leaf(lw, -s, leaf, panel)

def door_leaf(w, dx, leaf='door', panel=True):
    """Leaf hanging from the local origin along dx * X."""
    c = dx * w / 2; z = 1.035
    if panel:                                                        # vision panel cut out as four boxes around a wired-glass pane
        px, pw, p0, p1 = dx * (w - .2), .085, 1.15, 1.75; L, R = sorted((0, dx * w)); a, b = px - pw, px + pw
        for x0, x1, z0, z1 in ((L, a, .01, 2.06), (b, R, .01, 2.06), (a, b, .01, p0), (a, b, p1, 2.06)): box(leaf, ((x0 + x1) / 2, 0, (z0 + z1) / 2), ((x1 - x0) / 2, .02, (z1 - z0) / 2), .0015, .22, grain=2, uv0=(0, 0))
        with at(0, 0, 0): glass(a, b, p0, p1, rng.choice(['ok', 'broken']))
        for q in (p0, p1): box('frame', (px, 0, q), (pw + .012, .024, .012), .003, .3)
        for q in (a, b): box('frame', (q, 0, (p0 + p1) / 2), (.012, .024, (p1 - p0) / 2), .003, .3)
    else: box(leaf, (c, 0, z), (w / 2, .02, 1.025), .002, .22, grain=2)
    solid((c, 0, z), (w / 2, .025, 1.03), 'wood')
    for s in (-1, 1):
        box('steel', (c, s * .0208, .17), (w / 2 - .03, .0009, .14), .0005, .3); hx = dx * (w - .065)
        box('steel', (hx, s * .0225, 1.0), (.021, .003, .085), .002, .3); tube('steel', [(hx, s * .024, 1.03), (hx, s * .07, 1.03), (hx - dx * .115, s * .072, 1.03)], .0085, 8, bend=.02)
    for q in (.25, 1.0, 1.85): bar('steel', (0, .024, q - .05), (0, .024, q + .05), .008, 8)

def troffer(x, y, yaw=0, drop=0, tilt=0):                            # fluorescent fitting, optionally hanging from one end
    with at(x, y, CEIL - drop, yaw, 0, tilt):
        box('steel_white', (0, 0, .045), (.6, .148, .045), .003, .3, skip=('-z',)); box('steel_white', (0, 0, .004), (.6, .15, .003), .001, .3)
        for s in (-1, 1): bar('lamp_tube', (-.57, s * .06, -.012), (.57, s * .06, -.012), .0128, 8); [box('steel_white', (e * .585, s * .06, -.01), (.012, .014, .016), .003) for e in (-1, 1)]
    if drop:
        for k in range(2): cable((x - .4 + k * .75, y + .05, H - .05), (x - .35 + k * .6, y, CEIL - drop + (.09 if k else .15)), .12, .003)

def cable(a, b, sag=.2, r=.004, mat='cable', seg=6):
    a, b = np.array(a, float), np.array(b, float); t = np.linspace(0, 1, 14)[:, None]; p = a + (b - a) * t; p[:, 2] -= 4 * sag * (t * (1 - t))[:, 0]; tube(mat, p + np.array([rng.normal(), rng.normal(), 0]) * .02 * np.sin(math.pi * t), r, seg)

def ceiling(x0, x1, y0, y1, miss=.3, seed=0, clear=()):
    """600 mm lay-in grid with stained, sagging, broken and missing tiles; returns the empty cells so debris can lie under them."""
    r = np.random.default_rng(seed); nx, ny = int((x1 - x0) // .6), int((y1 - y0) // .6); ox, oy = x0 + ((x1 - x0) - nx * .6) / 2, y0 + ((y1 - y0) - ny * .6) / 2; empty = []
    noise = r.random((nx + 3, ny + 3)); noise = (noise[:-2, 1:-1] + noise[2:, 1:-1] + noise[1:-1, :-2] + noise[1:-1, 2:] + 2 * noise[1:-1, 1:-1]) / 6
    cut = np.quantile(noise, miss)
    for a, b, c, d in ((x0, ox, y0, y1), (ox + nx * .6, x1, y0, y1), (ox, ox + nx * .6, y0, oy), (ox, ox + nx * .6, oy + ny * .6, y1)):   # cut margin pieces
        if b - a > .02 and d - c > .02: box('ceiling_tile', ((a + b) / 2, (c + d) / 2, CEIL + .012), ((b - a) / 2, (d - c) / 2, .007), .001, .6, skip=('+z',))
    for i in range(nx + 1): box('tbar', (ox + i * .6, (y0 + y1) / 2, CEIL + .008), (.012, (y1 - y0) / 2, .013), .001, .6)
    for i in range(nx):
        for j in range(ny):
            tile = 'ceiling_stain' if noise[i, j] < cut * 1.5 and r.random() < .5 else 'ceiling_tile'; cx, cy = ox + (i + .5) * .6, oy + (j + .5) * .6
            if not (noise[i, j] < cut and r.random() < .35): box('tbar', (cx, oy + (j + 1) * .6, CEIL + .006), (.288, .012, .012), .001, .6)
            if any(a <= cx <= b and c <= cy <= d for a, b, c, d in clear): continue
            if noise[i, j] < cut: empty.append((cx, cy)); continue
            k = r.random()
            if k < .07:                                              # slipped out on one side
                with at(cx, cy, CEIL - .02, r.integers(4) * 90): 
                    with at(-.29, 0, .02, 0, 0, 14 + r.random() * 30): box(tile, (.297, 0, 0), (.297, .297, .007), .001, .3)
            elif k < .13: w = .1 + r.random() * .13; box(tile, (cx - .297 + w, cy, CEIL + .012), (w, .297, .007), .001, .3); empty.append((cx, cy))
            else: box(tile, (cx, cy, CEIL + .012 - (.012 * r.random() if r.random() < .3 else 0)), (.297, .297, .007), .001, .3, skip=('+z',), uv0=(0, 0) if tile == 'ceiling_stain' else None)
    return empty

def paper(x, y, z=.004, seed=0, mat='paper'):
    r = np.random.default_rng(seed); a, b, c = r.normal(size=3) * .02; k = r.random() * .05
    with at(x, y, z, float(r.random() * 360), float(r.normal() * 1.5), float(r.normal() * 1.5)): sheet(mat, lambda u, v: ((u - .5) * .21, (v - .5) * .297, max(0, a * (u - .5) + b * (v - .5) + k * abs(u - .5) ** 1.5 * (v > .4) + .012 * max(0, u + v - 1.7) * (1 + c))), 4, 5, (1, 1))

def scan(name, x, y, z=0, yaw=0, pitch=0, roll=0, k=1, hit=None):         # an object from scans.py, its front towards -Y
    V = [(key.split('/')[1], v, SCANS[key[:-1] + 'f']) for key, v in SCANS.items() if key.startswith(name + '/') and key.endswith('v')]; k = np.broadcast_to(k, 3)
    with at(x, y, z, yaw, pitch, roll):
        for m, v, f in V: add(m, v[:, :3] * k, v[:, 3:6] / k, v[:, 6:], f)
        if hit: q = np.concatenate([v[:, :3] for _, v, _ in V]) * k; lo, hi = q.min(0), q.max(0); solid((lo + hi) / 2, (hi - lo) / 2, hit)

def heap(x, y, rad, h, r):                                           # broken plaster and concrete, its relief measured on the scan
    a = np.linspace(-1.4, 1.4, int(2.8 * rad / .035) + 1) * rad; X, Y = np.meshgrid(a, a, indexing='ij'); t, f, c = r.random(5) * 6.28, r.uniform(1.5, 5, 5), r.random(5) * 6.28
    W = sum(np.sin((X * math.cos(i) + Y * math.sin(i)) * j + k) for i, j, k in zip(t, f, c)) / 2.5; e = np.clip(1 - (X ** 2 + Y ** 2) / (1.25 * rad) ** 2 + .28 * W, 0, 1.2); D = SCANS['debris'] / 255.; n = len(D)
    Z = -.03 + h * e ** 1.4 * (.8 + .3 * W) + .085 * (D[(-1 - (Y + y) * n / 2).astype(int) % n, ((X + x) * n / 2).astype(int) % n] - .3) * np.minimum(1, e * 4); g = np.gradient(Z, a[1] - a[0]); F = grid(len(a) - 1, len(a) - 1)
    add('debris', np.stack([X + x, Y + y, Z], -1).reshape(-1, 3), np.stack([-g[0] * .7, -g[1] * .7, np.ones_like(Z)], -1).reshape(-1, 3), np.stack([X + x, Y + y], -1).reshape(-1, 2), F[(Z.ravel()[F] > -.012).any(1)])

def torn(x, hs, r, m=8):                                              # broken block and plaster round a hole knocked through a wall 15 cm thick
    q = np.array([(a, z) for a, _, *zz in hs for z in zz] + [(b, z) for _, b, *zz in hs[::-1] for z in zz[::-1]]); s = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T) + 1e-6)]; c = np.stack([np.interp(np.arange(0, s[-1], .012), s, k) for k in q.T], 1)
    g = np.gradient(gaussian_filter(c, (3, 0)), axis=0); n = np.stack([g[:, 1], -g[:, 0]], 1) / np.maximum(np.hypot(*g.T), 1e-9)[:, None]; e = len(c) - 1; at_ = lambda i, o, dx: (x + dx, c[i, 0] + n[i, 0] * o, max(0, c[i, 1] + n[i, 1] * o))
    jag = lambda w: np.interp(np.arange(e + 1), np.cumsum(r.uniform(.3, 1.7, 2 * e) * w) - w, r.random(2 * e))          # straight breaks of about w steps, 0 to 1
    ends = [.004 + .035 * jag(9) + .012 * jag(2), .012 + .075 * jag(8) + .02 * jag(2.5), .012 + .075 * jag(8) + .02 * jag(2.5), .004 + .035 * jag(9) + .012 * jag(2)]; d = np.array([np.interp(np.linspace(0, 1, m + 1), [0, .3, .7, 1], k) for k in np.stack(ends, 1)]) + r.random((e + 1, m + 1)) * .005
    sheet('block', lambda u, v: at_(round(u * e), d[round(u * e), round(v * m)], (v - .5) * .152), e, m, (s[-1], .3), two_sided=False)
    for k, j in ((-1, 0), (1, m)):                                   # where the plaster came off the wall around it
        o = .004 + .13 * jag(11) ** 2.2 + .022 * jag(2.5); sheet('rubble', lambda u, v: at_(round(u * e), d[round(u * e), j] if (v < .5) == (k > 0) else -o[round(u * e)], k * .076), e, 1, (s[-1], .08), two_sided=False)

def rubble(x, y, rad, n, mats=('rubble',), lo=.015, hi=.12, seed=0, mound=0):
    r = np.random.default_rng(seed)
    if mound: heap(x, y, rad, mound, r)
    for i in range(n):
        d = abs(r.normal()) * rad * .62; a = r.random() * 6.283; s = lo + (hi - lo) * r.random() ** 3.2; hgt = mound * max(0, 1 - (d / rad / 1.25) ** 2) ** 1.5; c = (x + math.cos(a) * d, y + math.sin(a) * d, hgt + s * .32)
        if s > .035: scan(str(r.choice(STONES)) + ('' if s > .075 else 's'), *c, *(r.random(3) * 360), k=s * r.uniform(.75, 1.2, 3))
        else: chunk(str(r.choice(mats)), c, (s, s * (.6 + .4 * r.random()), s * (.4 + .4 * r.random())), int(r.integers(1 << 30)))

def tile_debris(x, y, seed):                                         # a fallen ceiling tile: straight factory edges outside, ragged breaks inside
    r = np.random.default_rng(seed); S = r.random((r.integers(4, 9), 2)) * .6 - .3
    for i, c in enumerate(S):
        if r.random() < .25: continue
        q = np.array([[-.297, -.297], [.297, -.297], [.297, .297], [-.297, .297]]); cut = np.zeros(4, bool)
        for o in np.delete(S, i, 0):                                 # the part of the tile nearer to this point than to any other
            m, w = o - c, (o @ o - c @ c) / 2; k = q @ m - w; Q, C = [], []
            for j in range(len(q)):
                t = (j + 1) % len(q)
                if k[j] <= 0: Q.append(q[j]); C.append(cut[j])
                if k[j] * k[t] < 0: Q.append(q[j] + (q[t] - q[j]) * k[j] / (k[j] - k[t])); C.append(k[j] <= 0 or cut[j])
            q, cut = np.array(Q), np.array(C)
            if len(q) < 3: break
        if len(q) < 3: continue
        P = np.concatenate([a + (b - a) * u + (r.normal(size=(len(u), 2)) * .006 * (u > 0) if e else 0) for a, b, e in zip(q, np.roll(q, -1, 0), cut) for u in [np.arange(0, 1, 1 / max(1, round(np.linalg.norm(b - a) / .045)))[:, None]]]); n = len(P); m = P.mean(0); j = np.arange(n); t = (j + 1) % n
        out = P - m; out /= np.linalg.norm(out, axis=1, keepdims=True) + 1e-9; face_up = r.random() < .7
        with at(x + r.normal() * .22, y + r.normal() * .22, .014 + .01 * r.random(), r.random() * 360, r.normal() * 2.5, r.normal() * 2.5):
            add('ceiling_tile' if face_up else 'gypsum', np.c_[np.r_[[m], P] - m, np.zeros(n + 1)], np.tile([0, 0, 1.], (n + 1, 1)), np.r_[[m], P] + .3, np.stack([0 * j, j + 1, t + 1], 1), chart='even')
            add('gypsum', np.c_[np.r_[P, P] - m, np.r_[np.zeros(n), np.full(n, -.014)]], np.c_[np.r_[out, out], np.full(2 * n, .15)], np.c_[np.r_[j, j] * .045, np.r_[np.zeros(n), np.full(n, .014)]], np.concatenate([np.stack([j, j + n, t + n], 1), np.stack([j, t + n, t], 1)]), chart='even')

def flakes(n, seed):                                                 # paint flakes: dense along walls, sparse in the open
    r = np.random.default_rng(seed); P, N, UV, F = {}, {}, {}, {}
    for i in range(n):
        z = list(ROOMS.values())[r.integers(8)] if r.random() < .6 else (0, 28, CY0, CY1); x0, x1, y0, y1 = z[:4]; s = .006 + r.random() ** 2.5 * .035; m = 'flake_white' if r.random() < .72 else 'flake_green'
        if r.random() < .75: t = abs(r.normal()) * .22 + .02; k = r.integers(4); x = x0 + t if k == 0 else x1 - t if k == 1 else x0 + r.random() * (x1 - x0); y = y0 + t if k == 2 else y1 - t if k == 3 else y0 + r.random() * (y1 - y0)
        else: x, y = x0 + r.random() * (x1 - x0), y0 + r.random() * (y1 - y0)
        a = np.sort(r.random(4)) * 6.283; p = np.stack([np.cos(a) * s, np.sin(a) * s, .002 + r.random(4) * s * .45], 1) + [x, y, 0]; nn = np.cross(p[1] - p[0], p[2] - p[0]); nn /= np.linalg.norm(nn) + 1e-9; nn = nn * (1 if nn[2] > 0 else -1); b = len(P.setdefault(m, [])) * 4
        P[m].append(p); N.setdefault(m, []).append(np.tile(nn * .5 + [0, 0, .7], (4, 1))); UV.setdefault(m, []).append(p[:, :2]); F.setdefault(m, []).append(np.array([[0, 1, 2], [0, 2, 3]]) + b)
    for m in P: add(m, np.concatenate(P[m]), np.concatenate(N[m]), np.concatenate(UV[m]), np.concatenate(F[m]))

def bed(x, y, yaw=0, mattress=True, tip=0):
    with at(x, y, .431 if tip else 0, yaw, tip):                      # tipped: on its side, resting on a guard rail and two castors
        z = .48
        for s in (-1, 1):
            tube('steel_cream', [(-.98, s * .42, z), (.98, s * .42, z)], .019, 8); [bar('steel_cream', (e * .9, s * .42, z), (e * .9, s * .42, .09), .016, 8) for e in (-1, 1)]
            for e in (-1, 1): tube('rubber', [(e * .9 + .055 * math.cos(a), s * .42, .062 + .055 * math.sin(a)) for a in np.linspace(0, 6.283, 21)[:-1]], .013, 8, closed=True); bar('steel_grey', (e * .9, s * .42 - .006, .062), (e * .9, s * .42 + .006, .062), .046, 20); bar('steel_dark', (e * .9, s * .42 - .019, .062), (e * .9, s * .42 + .019, .062), .009, 8); [box('steel', (e * .9, s * .42 + q * .017, .092), (.013, .0015, .034), .001) for q in (-1, 1)]; box('steel', (e * .9, s * .42, .127), (.016, .0185, .004), .002)          # fork and axle
            tube('steel', [(-.42, s * .47, z + .04), (-.42, s * .47, z + .36), (.42, s * .47, z + .36), (.42, s * .47, z + .04)], .011, 8, bend=.06); [bar('steel', (q, s * .47, z + .05), (q, s * .47, z + .35), .007, 6) for q in (-.21, 0, .21)]
        for q in np.linspace(-.85, .85, 9): box('steel_cream', (q, 0, z + .012), (.03, .41, .004), .002, .4)
        for e in (-1, 1):
            t = .52 if e < 0 else .36; tube('steel_cream', [(e * .99, -.42, z - .1), (e * .99, -.42, z + t), (e * .99, .42, z + t), (e * .99, .42, z - .1)], .018, 8, bend=.09); box('laminate', (e * .99, 0, z + t * .52), (.009, .39, t * .36), .006, .2)
        if mattress: box('mattress', (.01, .01, z + .075), (.94, .41, .055), .03, .12)
        solid((0, 0, z / 2 + .06), (1.0, .30, .47) if tip else (1.0, .47, z / 2 + .06), 'metal')

def chairs(x, y, yaw=0, n=4, mat='seat', missing=()):
    with at(x, y, 0, yaw):
        L = n * .52; box('steel_dark', (0, .02, .36), (L / 2, .025, .02), .003, .3)
        for s in (-1, 1): q = s * (L / 2 - .25); box('steel_dark', (q, .02, .19), (.02, .02, .16), .003); tube('steel_dark', [(q, -.27, .02), (q, 0, .045), (q, .3, .02)], .016, 8)
        def seat(u, v):                                              # one moulded shell: seat pan flowing into the back
            t = .5 - .5 * math.cos(math.pi * v); r = .075; q = max(0, r - .95 * min(t, 1 - t)); q = r - math.sqrt(max(0, r * r - q * q))      # rounded corners, rim rolled outwards
            w = (u - .5) * (.46 - 2 * q); c = max((abs(u - .5) * 2) ** 9, max(0, 1 - 30 * min(t, 1 - t)) ** 2); e = (abs(u - .5) * 2) ** 3 - 1.5 * c
            if t < .46: k = t / .46; return (w, -.24 + k * .42, .43 - .028 * math.sin(k * 3.0) + .018 * e - .03 * max(0, .18 - k) * 4)
            k = (t - .46) / .54; a = min(1, k * 3); return (w * (1 - .12 * k), .18 + .055 * math.sin(a * 1.57) + .075 * k, .43 + .02 * a + .42 * k * a + .010 * e)
        for i in range(n):
            if i in missing: continue
            with at(-L / 2 + (i + .5) * .52, 0, 0): sheet(mat, seat, 14, 26, (.46, .95), thick=.005); box('steel_dark', (0, .0, .384), (.09, .1, .006), .002)
        solid((0, 0, .3), (L / 2, .27, .3), 'metal'); solid((0, .24, .65), (L / 2, .05, .22), 'metal')

def cabinet(x, y, yaw, w, d, h, mat='steel_cream', doors=2, open_=(), z=0, drawers=0):
    with at(x, y, z, yaw):                                           # front faces -Y
        t = .01; box(mat, (0, d / 2 - t, h / 2), (w / 2, t, h / 2), .002, .25); box(mat, (0, 0, h - t), (w / 2, d / 2, t), .003, .25); box(mat, (0, 0, .05), (w / 2, d / 2, .012), .003, .25)
        for s in (-1, 1): box(mat, (s * (w / 2 - t), 0, h / 2), (t, d / 2, h / 2), .003, .25)
        n = drawers or doors
        for i in range(n):
            if drawers:
                hh = (h - .1) / n; out = .22 * d if i in open_ else 0; box(mat, (0, -d / 2 - .008 - out, .07 + hh * (i + .5)), (w / 2 - .012, .009, hh / 2 - .005), .003, .25); box('steel_dark', (0, -d / 2 - .02 - out, .07 + hh * (i + .75)), (.06, .006, .008), .002)
            else:
                dw = w / n; sgn = -1 if i % 2 == 0 else 1; hx = -w / 2 + dw * (i + (0 if sgn < 0 else 1))
                with at(hx, -d / 2 - .004, 0, (-100 * -sgn if i in open_ else 0)): box(mat, (-sgn * dw / 2, -.004, h / 2 + .02), (dw / 2 - .004, .008, h / 2 - .05), .003, .25); box('steel_dark', (-sgn * (dw - .05), -.018, h / 2), (.006, .008, .06), .003); [box('steel_dark', (-sgn * dw / 2, -.0125, h - .16 - q * .025), (dw / 2 - .07, .0008, .004), .0003) for q in range(5)]
        for q in np.linspace(.35, h - .3, max(1, int(h / .45))): box(mat, (0, .01, q), (w / 2 - .02, d / 2 - .02, .008), .002, .3)
        solid((0, 0, h / 2), (w / 2, d / 2, h / 2), 'metal')

def desk(x, y, yaw, w=1.4, d=.7):
    with at(x, y, 0, yaw):
        box('laminate_wood', (0, 0, .725), (w / 2, d / 2, .014), .003, .2, grain=0); [box('steel_grey', (s * (w / 2 - .04), 0, .355), (.018, d / 2 - .04, .355), .004, .25) for s in (-1, 1)]; box('steel_grey', (0, d / 2 - .08, .45), (w / 2 - .06, .008, .24), .003, .25)
        cabinet(w / 2 - .3, 0, 0, .4, d - .12, .62, 'steel_grey', drawers=3, open_=(2,)); solid((0, 0, .37), (w / 2, d / 2, .37), 'wood')

def fcu(x, y, yaw=0, w=1.2):                                         # fan-coil unit under a window, front towards -Y
    with at(x, y, 0, yaw):
        box('steel_cream', (0, 0, .34), (w / 2, .115, .30), .008, .2, hit='metal'); box('steel_dark', (0, 0, .035), (w / 2 - .03, .1, .035), .003, .3)
        for i in range(int(w / .035)): q = -w / 2 + .05 + i * .035; q < w / 2 - .05 and box('steel_dark', (q, 0, .6405), (.011, .075, .0008), .0003)
        for i in range(9): box('steel_dark', (-.05, -.1155, .1 + i * .017), (w / 2 - .14, .0008, .005), .0003)

def hydrant(x, y, yaw):                                              # fire hose cabinet, its door ajar
    with at(x, y, .35, yaw):
        for c, h in (((0, 0, 0), (.4, .1, .012)), ((0, 0, 1.2), (.4, .1, .012)), ((-.4, 0, .6), (.012, .1, .61)), ((.4, 0, .6), (.012, .1, .61)), ((0, .09, .6), (.4, .008, .6))): box('red_steel', c, h, .003, .25)
        with at(-.4, -.1, 0, -28): box('red_steel', (.4, -.004, .6), (.4, .009, .6), .004, .2); box('steel', (.72, -.02, .6), (.012, .01, .05), .003); decal('hydrant', .4, -.0132, .93); decal('splat', .22, -.0131, .3, 0, 0, 0, .55); decal('drip2', .52, -.013, .62, k=.85)
        tube('hose', [(-.27 + .034 * (i // 2) + (.0 if i % 2 else .0), -.035 + .010 * math.sin(i), .34 if (i // 2 + i) % 2 else .96) for i in range(26)], .021, 7, bend=.016)
        bar('steel', (.2, .02, .95), (.2, .02, 1.12), .03, 12); tube('red_steel', [(.2, .02, .9), (.2, .02, 1.0), (.05, .02, 1.05)], .02, 10, bend=.04); solid((0, 0, .6), (.41, .1, .62), 'metal')

def rail(x0, x1, y, side):                                           # wooden bumper rail on steel brackets
    L = x1 - x0
    if L < .5: return
    box('rail_wood', ((x0 + x1) / 2, y + side * .062, .86), (L / 2, .017, .065), .014, .25, grain=0); [box('steel', (q, y + side * .025, .85), (.018, .026, .03), .004) for q in np.arange(x0 + .2, x1 - .1, 1.2)]

CURTAINS = [(4.5, 7.6, 3.95, .55), (.2, 2.7, 12.85, .55), (4.4, 6.9, 12.9, .4), (11.4, 13.8, 12.7, .55), (15.3, 17.9, 13.2, .7)]          # from, to, y, how much of the rail is covered
HUNG = []                                                            # west end, east end and plane of each, in the game's axes
def curtain(i, z1=2.34):                                             # hanging as drape.py let it settle
    x0, x1, y, _ = CURTAINS[i]; G = np.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'curtains.npz'))[f'c{i}'].astype(float); nu, nv = len(G) - 1, G.shape[1] - 1; HUNG.append([round(x0 + G[..., 0].min(), 3), round(x0 + G[..., 0].max(), 3), -y])
    sheet('curtain', lambda u, v: G[round(u * nu), round(v * nv)] + (x0, y, z1), nu, nv, ((nu / 12) * .21, 1.92)); bar('alu', (x0 - .1, y, z1 + .02), (x1 + .1, y, z1 + .02), .011, 8)
    for p in G[::12, 0]: abs(p[2]) < .01 and bar('steel', (x0 + p[0], y, z1 + .02), (x0 + p[0], y + p[1], z1 - .012), .0022, 5)

def surgical_lamp(x, y):
    with at(x, y, 0):
        bar('steel_white', (0, 0, H), (0, 0, H - .06), .17, 24); bar('steel_white', (0, 0, H - .05), (0, 0, 2.52), .035, 14); tube('steel_white', [(0, 0, 2.56), (.75, .15, 2.56), (.80, .16, 2.42)], .027, 12, bend=.08); tube('steel_white', [(.8, .16, 2.44), (1.12, .62, 2.2)], .022, 12)
        with at(1.15, .68, 2.06, 35, 28, 12):
            prof = [(.02, .11), (.22, .105), (.36, .07), (.40, .0), (.385, -.03)]
            tube('steel_white', [(0, 0, z) for _, z in prof], [r for r, _ in prof], 32, caps=False); tube('steel_white', [(.385 * math.cos(a), .385 * math.sin(a), -.03) for a in np.linspace(0, 6.283, 33)[:-1]], .012, 8, closed=True)
            sheet('steel_white', lambda u, v: ((.385 * u) * math.cos(6.283 * v), (.385 * u) * math.sin(6.283 * v), -.022), 3, 28, (1, 1), two_sided=False); add('steel_white', *(lambda q: (q, np.tile([0, 0, -1.], (len(q), 1)), q[:, :2], [[0, k + 1, k] for k in range(1, 32)]))(np.array([[0, 0, -.024]] + [[.385 * math.cos(a), .385 * math.sin(a), -.024] for a in np.linspace(0, 6.283, 32)])))
            for k in range(7):
                a = k * 6.283 / 6; px, py = (0, 0) if k == 6 else (.245 * math.cos(a), .245 * math.sin(a)); tube('mirror', [(px, py, -.026), (px, py, -.034)], [.094, .098], 24); tube('steel', [(px + .098 * math.cos(b), py + .098 * math.sin(b), -.034) for b in np.linspace(0, 6.283, 25)[:-1]], .005, 6, closed=True); tube('lamp_glass', [(px, py, -.034), (px, py, -.05)], [.02, .012], 12)
            tube('steel', [(0, .40, .02), (0, .52, -.03), (0, .52, -.16)], .012, 10, bend=.04)

def op_table(x, y, yaw):
    with at(x, y, 0, yaw):
        box('steel', (0, 0, .04), (.42, .24, .04), .012, .2); box('steel', (0, 0, .4), (.13, .11, .34), .012, .2); box('steel', (0, 0, .76), (.34, .2, .03), .006, .2)
        for c, h, p in ((-.62, .30, 0), (.02, .32, 0), (.62, .26, 9)): 
            with at(c, 0, .82, 0, 0, p): box('vinyl_black', (0, 0, 0), (h, .25, .032), .018, .12); [box('steel', (0, s * .272, -.02), (h, .008, .014), .003) for s in (-1, 1)]
        solid((0, 0, .43), (.92, .28, .43), 'metal')

def trolley(x, y, yaw):
    with at(x, y, 0, yaw):
        for sx in (-1, 1):
            for sy in (-1, 1): bar('steel', (sx * .33, sy * .22, .08), (sx * .33, sy * .22, .88), .0115, 8); tube('rubber', [(sx * .33 + .035 * math.cos(a), sy * .22, .04 + .035 * math.sin(a)) for a in np.linspace(0, 6.283, 17)[:-1]], .010, 8, closed=True); bar('steel_dark', (sx * .33, sy * .22 - .006, .04), (sx * .33, sy * .22 + .006, .04), .029, 14)
        for z in (.25, .82): box('steel', (0, 0, z), (.34, .23, .008), .004, .2); [box('steel', (0, s * .228, z + .02), (.34, .004, .018), .002) for s in (-1, 1)]
        solid((0, 0, .44), (.34, .23, .44), 'metal')

def basin(x, y, yaw):
    with at(x, y, .78, yaw):
        def f(u, v):
            a = 6.283 * u; k = 1 - v; e = .5 + .5 * k; return (.25 * math.cos(a) * e if v < .5 else .25 * math.cos(a) * (.75 - (v - .5) * 1.35), (.19 * math.sin(a)) * (e if v < .5 else (.75 - (v - .5) * 1.35)), (-.0 if v < .1 else -.16 * math.sin(min(1, (v - .1) / .75) * 1.57)))
        sheet('ceramic', f, 28, 12, (1, .4), thick=.012); box('ceramic', (0, .2, -.02), (.27, .045, .035), .014, .1); tube('steel', [(0, .2, .02), (0, .2, .13), (0, .07, .12)], .011, 10, bend=.03); tube('steel', [(0, 0, -.17), (0, 0, -.32), (0, .2, -.32)], .016, 10, bend=.05); solid((0, .05, -.1), (.27, .22, .12), 'tile')

def stairs(x, y):                                                     # nine steps; stairwell() closes off the rest
    for i in range(9): box('concrete', (x, y + i * .28, .08 + i * .165), (.56, .15, .0825), .006, .15, hit='concrete')

def stairwell():
    """The flight runs up between two walls and is boarded over; the steel door under it leads down, the way the officer came."""
    m = ('paint_grey', 'paint_white'); d = (4.3, 5.2, 0, DH); face(m, 'e', (0, 2.96, 1.6, 6.45), [d]); face(m, 'w', (3.08, 4.2, 1.6, 6.45))
    for k, a, b in (('paint_grey', 0, 1.22), ('paint_white', 1.22, H)): box(k, (3.02, 1.655, (a + b) / 2), (.07, .065, (b - a) / 2), .008, .2, hit='concrete')
    box('skirting', (3.02, 1.655, .05), (.077, .072, .05), .003, .3)
    with at(3.02, 0, 0, 90): door(4.3, 0, .9, 1, 0, 'steel_door', panel=False, thick=.12)
    with at(2.96, 4.75, 2.38, -90): box('steel_white', (0, -.02, 0), (.26, .02, .11), .004, .3)
    decal('exit', 2.92, 4.75, 2.38, -90); decal('f3', 2.96, 3.3, 1.75, -90)
    for i in range(9): box('rubber', (3.64, 1.53 + i * .28, .164 + i * .165), (.53, .022, .003), .0015, .3)                # non-slip strips
    tube('rail_wood', [(4.12, 1.1, 1.0), (4.12, 1.45, 1.0), (4.12, 3.96, 2.48)], .022, 12, bend=.1); [bar('steel_dark', (4.2, q, z - .07), (4.12, q, z - .015), .007, 6) for q, z in ((1.25, 1.0), (2.45, 1.59), (3.6, 2.27))]
    for i in range(8):
        with at(3.64, 3.93 + .003 * (i % 2), 1.575 + i * .187, roll=float(rng.normal() * 1.1)): box('plank', (0, 0, 0), (.553, .011, .088), .002, .3, hit='wood', grain=0)
    plate('stop', 3.62, 3.914, 2.2, 0)

def decal(name, x, y, z, yaw=0, pitch=0, roll=0, k=1):                 # centred quad facing -Y before the turn
    w, h, a, b, c, d = RECT[name]
    with at(x, y, z, yaw, pitch, roll):
        q = [(u, v) for u in np.linspace(0, 1, 5) for v in np.linspace(0, 1, 5)]; P = [((u - .5) * w * k, -.0025, (v - .5) * h * k) for u, v in q]
        add('decal', P, np.tile([0, -1., 0], (25, 1)), [((a + u * c) / SIZE, 1 - (b + (1 - v) * d) / SIZE) for u, v in q], grid(4, 4), 'DC')

def plate(name, x, y, z, yaw):                                       # a sign with thickness
    w, h = RECT[name][:2]
    with at(x, y, z, yaw): box('steel_white', (0, -.008, 0), (w / 2 + .004, .008, h / 2 + .004), .002, .3)
    decal(name, x - math.sin(math.radians(yaw)) * -.0165, y - math.cos(math.radians(yaw)) * .0165, z, yaw)

def work_light(x, y, yaw):                                           # site floodlight on a tripod: the only power left, a battery pack
    with at(x, y, 0, yaw):
        for a in (90, 210, 330): bar('steel_dark', (0, 0, .62), (.42 * math.cos(math.radians(a)), .42 * math.sin(math.radians(a)), .01), .011, 8)
        bar('steel_dark', (0, 0, .5), (0, 0, 1.5), .013, 8); box('red_steel', (0, 0, 1.52), (.17, .02, .015), .003)
        with at(0, 0, 1.62, 0, 14): box('steel_dark', (0, .03, 0), (.15, .04, .10), .01, .2); add('lamp', [(-.125, -.0125, -.075), (.125, -.0125, -.075), (.125, -.0125, .075), (-.125, -.0125, .075)], np.tile([0, -1., 0], (4, 1)), [(0, 0), (1, 0), (1, 1), (0, 1)], [[0, 1, 2], [0, 2, 3]], 'EM')
        box('rubber', (.2, .32, .11), (.12, .09, .11), .012, .2); cable((.2, .3, .2), (0, .02, 1.45), .3, .004); solid((0, 0, .8), (.12, .12, .8), 'metal')

def cores():                                                          # unlit planes inside the walls and around the floor: no light or sky through any crack
    def plane(a, b, holes=()):
        d = np.subtract(b, a); L = float(np.hypot(*d)); d = d / L; o = a[0] if abs(d[0]) > .5 else a[1]
        us = sorted({0, L, *(round(q - o, 4) for h in holes for q in h[:2])}); zs = sorted({-.05, H + .05, *(q for h in holes for q in h[2:])})
        for u0, u1 in zip(us, us[1:]):
            for z0, z1 in zip(zs, zs[1:]):
                if any(h[0] - o < (u0 + u1) / 2 < h[1] - o and h[2] < (z0 + z1) / 2 < h[3] for h in holes): continue
                P = [(a[0] + d[0] * u, a[1] + d[1] * u, z) for u, z in ((u0, z0), (u1, z0), (u1, z1), (u0, z1))]; add('core', P, np.tile([d[1], -d[0], 0], (4, 1)), np.zeros((4, 2)), [[0, 1, 2], [0, 2, 3]], 'SC')
    w = lambda L: [(a, b, SILL, HEAD) for a, b in L]; dr = lambda L: [(a, b, -.05, DH) for a, b in L]
    plane((-.25, -.24), (28.25, -.24), w(WIN_S)); plane((-.25, 16.24), (28.25, 16.24), w(WIN_N) + [(8.4, 9.7, 1.98, 2.5)]); plane((-.24, -.25), (-.24, 16.25), [(7.1, 8.7, SILL, HEAD)]); plane((28.24, -.25), (28.24, 16.25), [(6.95, 8.85, SILL, HEAD)])
    plane((0, 6.525), (11.05, 6.525), dr([d for d in DOORS_S if d[0] < 11])); plane((20.07, 6.525), (28, 6.525), dr([d for d in DOORS_S if d[0] > 20])); plane((0, 9.275), (28, 9.275), dr(DOORS_N))
    plane((4.275, 0), (4.275, 6.5)); plane((11.075, 0), (11.075, 6.5), BREAK_EL); plane((20.075, 0), (20.075, 6.5), dr([SIDE_DOOR[1:]])); plane((7.075, 9.3), (7.075, 16)); plane((11.075, 9.3), (11.075, 16)); plane((18.075, 9.3), (18.075, 16), BREAK_BT)
    for z in (-.02, H + .03): add('core', [(-.25, -.25, z), (28.25, -.25, z), (28.25, 16.25, z), (-.25, 16.25, z)], np.tile([0, 0, 1.], (4, 1)), np.zeros((4, 2)), [[0, 1, 2], [0, 2, 3]], 'SC')

def build():
    cores()
    # --- structure
    slab('terrazzo', 0, 28, CY0, CY1, 0); slab('slab_ceiling', 0, 28, 0, 16, H, up=False); dn, ds = [(a, b, 0, DH) for a, b in DOORS_N], [(a, b, 0, DH) for a, b in DOORS_S]
    for k, (x0, x1, y0, y1, fl, lo, up, sp) in ROOMS.items():
        r = (x0, x1, y0, y1); slab(fl, *r, 0); m = (lo, up); north = y0 > 9; inside = lambda a: x0 < a[0] < x1
        wins = [(a, b, SILL, HEAD) for a, b in (WIN_N if north else WIN_S) if inside((a, b))] if k != 'wash' else [(8.4, 9.7, 1.98, 2.5)]
        side = {'e': [], 'w': []}
        if k == 'exam': side['e'] = BREAK_EL
        if k == 'lobby': side['w'] = BREAK_EL; side['e'] = [(*SIDE_DOOR[1:], 0, DH)]
        if k == 'office': side['w'] = [(*SIDE_DOOR[1:], 0, DH)]
        if k == 'wardB': side['e'] = BREAK_BT
        if k == 'theatre': side['w'] = BREAK_BT
        face(m, 'n' if north else 's', r, wins, sp)
        if k != 'lobby': face(m, 's' if north else 'n', r, [d for d in (dn if north else ds) if inside(d)], sp)
        for s in 'we': face(m, s, r, side[s], sp)
        for w in wins:
            if k == 'wash': window(w[0], y1, w[1] - w[0], -1, 1.98, 2.5)
            else: window(w[0], y1 if north else y0, w[1] - w[0], -1 if north else 1, boards={'theatre': 6 if w[0] > 23 else 3}.get(k, 0))
    g = ('paint_green', 'paint_white')
    face(g, 's', (0, 11.075, CY0, CY1), [d for d in ds if d[0] < 11]); face(g, 's', (20.075, 28, CY0, CY1), [d for d in ds if d[0] > 20]); face(g, 'n', (0, 28, CY0, CY1), dn)
    face(g, 'w', (0, 28, CY0, CY1), [(7.1, 8.7, SILL, HEAD)]); face(g, 'e', (0, 28, CY0, CY1), [(6.95, 8.85, SILL, HEAD)])
    for x, w0, w1, s in ((0, 7.1, 8.7, 1), (28, 6.95, 8.85, -1)):
        with at(x, 0, 0, -90 if s > 0 else 90): window(-w1 if s > 0 else w0, 0, w1 - w0, 1)
    for x in (11.11, 20.04): box('paint_white', (x, 6.5, H / 2), (.12, .11, H / 2), .01, .2, hit='concrete')          # wall ends beside the lobby
    for x in (14.1, 17.1): box('paint_white', (x, 6.45, H / 2), (.2, .2, H / 2), .012, .2, hit='concrete'); box('skirting', (x, 6.45, .05), (.207, .207, .05), .003, .3)
    for a, b in DOORS_S[:1]: slab('concrete', a, b, 6.45, CY0, .001)
    for a, b in DOORS_S[1:] + DOORS_N: slab('concrete', a, b, *((6.45, CY0) if (a, b) in DOORS_S else (CY1, 9.35)), .001)
    slab('concrete', 20, 20.15, *SIDE_DOOR[1:], .001)
    for x, hs in ((11.075, BREAK_EL), (18.075, BREAK_BT)):                                                             # raw block ends inside the holes
        slab('concrete', x - .075, x + .075, hs[0][0], hs[0][1], .002)
        torn(x, hs, np.random.default_rng(int(x)))
        for i in range(7): z = .3 + i * .27; y, s = (hs[min(len(hs) - 1, int(z / .2))][i % 2], 1 if i % 2 == 0 else -1); tube('rebar', [(x, y - s * .05, z), (x + .01, y + s * .1, z - .01), (x + rng.normal() * .1, y + s * (.18 + rng.random() * .12), z - .05 - rng.random() * .15)], .0055, 6, bend=.04)
    # --- openings
    ym0, ym1 = (6.45 + CY0) / 2, (CY1 + 9.35) / 2
    door(1.1, ym0, 1.8, -1, (88, 95), 'steel_door', both=True); door(5.2, ym0, .95, -1, 72); door(25.3, ym0, .95, -1, 38, hinge=1)
    door(4.5, ym1, 1.4, 1, (84, 66), 'door', both=True); door(8.3, ym1, .9, 1, 100); door(12.1, ym1, 1.4, 1, (None, 96), 'door', both=True); door(21.2, ym1, 1.6, 1, (88, 55), 'steel_door', both=True)
    with at(SIDE_DOOR[0], 0, 0, 90): door(4.3, 0, .9, 1, 78)
    with at(13.1, 9.72, .05, 8, 0, 0):                                                                                  # the missing leaf leans on the ward wall
        with at(-1.55, .12, 0, 4, -11): door_leaf(.65, 1)
    # --- ceilings, services above them
    E = {k: ceiling(*ZONES[k], m, s, c) for k, m, s, c in (('exam', .42, 5, ()), ('lobby', .38, 11, ()), ('office', .22, 7, ()), ('wardA', .3, 9, ()), ('wash', .25, 13, ()), ('wardB', .45, 17, ()))}
    E['cor'] = ceiling(0, 28, CY0, CY1, .36, 23)
    box('duct', (9.5, 8.55, 2.84), (9.4, .22, .11), .004, .5); [box('duct', (q, 8.55, 2.84), (.012, .24, .13), .002, .4) for q in np.arange(.8, 19, 1.5)]
    tube('pipe_white', [(.1, 7.0, 2.86), (27.9, 7.0, 2.86)], .055, 14); tube('pipe_white', [(.1, 7.2, 2.88), (27.9, 7.2, 2.88)], .035, 12); tube('red_steel', [(.1, 7.75, 2.9), (27.9, 7.75, 2.9)], .024, 12)
    for q in np.arange(1.6, 28, 3.1): tube('red_steel', [(q, 7.75, 2.9), (q, 7.75, 2.64)], .013, 8); bar('steel', (q, 7.75, 2.64), (q, 7.75, 2.6), .017, 8)
    for q in np.arange(.5, 28, 1.2):
        for yy in (6.95, 7.8, 8.4): bar('steel', (q, yy, CEIL + .02), (q, yy, H), .0025, 4)
    for a, b in (((3, 8.2, 2.96), (6, 7.6, 2.7)), ((9, 7.4, 2.95), (12.4, 8.3, 2.66)), ((14, 7.3, 2.95), (15.6, 7.9, 2.5)), ((22, 8.0, 2.95), (24.4, 7.3, 2.62))): cable(a, b, .25, .006)
    for x, y, d in ((7.3, 7.9, .75), (12.9, 7.6, .95), (15.2, 3.4, .8), (18.8, 7.9, .55), (8.3, 3.1, .9), (14.0, 12.8, 1.0), (3.2, 12.2, .6), (24.2, 7.5, .7)):
        a = rng.random() * 6.28; cable((x, y, H), (x + .06 * math.cos(a), y + .06 * math.sin(a), H - d), .0, .007); cable((x + .03, y, H), (x + .1 * math.cos(a + 1), y + .1 * math.sin(a), H - d * .8), .02, .0055, 'cable_white')
    for x, y, yaw, d, t in ((3.0, 7.9, 0, 0, 0), (6.6, 7.9, 0, .34, 19), (10.8, 7.9, 0, 0, 0), (16.2, 7.9, 0, .5, -27), (20.4, 7.9, 0, 0, 0), (24.6, 7.9, 0, .18, 9), (13.2, 3.3, 90, 0, 0), (17.6, 3.0, 90, .42, 22), (7.6, 3.4, 0, 0, 0), (24, 3.2, 0, 0, 0), (3.4, 12.7, 90, .3, -16), (14.5, 12.6, 90, 0, 0)): troffer(x, y, yaw, d, t)
    # --- corridor
    for a, b in ((0.1, .95), (3.05, 5.05), (6.3, 7.35), (8.35, 11.0), (20.15, 25.1), (26.4, 27.9)): rail(a, b, CY0, 1)
    for a, b in ((.1, 4.3), (6.1, 8.1), (9.4, 11.9), (13.7, 17.0), (18.2, 21.0), (23.0, 27.9)): rail(a, b, CY1, -1)
    hydrant(17.6, 9.1, 0); hydrant(7.85, 6.7, 180); bed(9.9, 7.12, 3); chairs(24.0, 6.98, 180, 4, missing=(2,)); trolley(19.2, 8.85, 12)
    # --- lobby
    for w in (11.8, 14.6, 17.4): fcu(w + 1, .13, 180, 1.5)
    chairs(13.2, 2.55, 0, 4); chairs(13.0, 4.25, 4, 4, missing=(0,)); chairs(16.9, 3.7, 97, 3); 
    with at(18.2, 2.8, 0, -90):                                                                                         # reception counter
        box('steel_dark', (-1.2, .012, .5), (1.69, .01, .49), .001, .4); [box('laminate_wood', (-2.9 + .68 * (i + .5), 0, .5), (.337, .018, .5), .002, .2, grain=0, uv0=(i * 1.7, .3)) for i in range(5)]; box('marble', (-1.2, .24, 1.02), (1.78, .3, .02), .008, .2); box('laminate', (-1.2, .46, .73), (1.7, .24, .012), .004, .2); [box('laminate', (q, .34, .5), (.01, .34, .5), .003, .2) for q in (-2.88, -1.2, .48)]; box('steel', (-1.2, -.022, .08), (1.7, .002, .08), .001, .3); solid((-1.2, .2, .52), (1.75, .32, .53), 'wood')
    cabinet(19.7, 1.9, -90, .9, .42, 1.8, open_=(1,)); rubble(11.35, 2.95, .85, 330, ('rubble', 'block', 'gypsum'), .012, .17, 5, .16); rubble(10.75, 2.9, .55, 170, ('rubble', 'block', 'gypsum'), .012, .15, 6, .09)
    # --- exam room
    for w in (5.0, 8.2): fcu(w + .95, .13, 180, 1.4)
    desk(9.9, 5.6, 180, 1.4); cabinet(6.9, 6.2, 0, 1.2, .42, 1.8, 'steel_grey', open_=(0,)); bed(6.2, 2.7, 84); curtain(0); trolley(8.1, 4.4, 40); cabinet(4.62, 1.2, 90, .8, .45, .85, 'steel_cream', drawers=3, open_=(1, 2))
    # --- office
    for w in (21.3, 24.8): fcu(w + 1, .13, 180, 1.5)
    desk(22.6, 2.4, 4, 1.4); desk(24.3, 2.5, 176, 1.4); desk(26.6, 4.6, 92, 1.2); [cabinet(20.6 + i * .42, 6.2, 0, .4, .45, 1.8, 'steel_grey', doors=1, open_=(0,) if i in (1, 4) else ()) for i in range(7)]; cabinet(27.7, 1.6, -90, .9, .42, 1.8, open_=(0,))
    # --- wards
    for w in (.9, 4.1): fcu(w + .95, 15.87, 0, 1.4)
    for w in (12.0, 15.2): fcu(w + .95, 15.87, 0, 1.4)
    bed(1.2, 14.0, 2); bed(1.25, 11.7, -4, mattress=False); bed(5.6, 14.1, 181); bed(3.8, 12.0, 32, tip=84.7); curtain(1); curtain(2); cabinet(6.7, 12.3, -90, .45, .42, .85, 'steel_cream', drawers=2, open_=(1,))
    bed(12.4, 14.2, 1); bed(12.45, 11.65, 176, mattress=False); bed(16.8, 14.4, 175); curtain(3); curtain(4); chairs(16.4, 9.75, 180, 3, missing=(1,)); rubble(18.0, 12.4, .8, 300, ('rubble', 'block', 'gypsum'), .012, .16, 9, .13)
    # --- wash room
    for i in range(3): basin(10.73, 10.75 + i * .95, -90)
    box('mirror', (10.988, 11.7, 1.5), (.004, 1.35, .42), .002, .3)
    for x in (8.5, 9.75): box('laminate', (x, 15.2, 1.08), (.012, .78, .93), .004, .25, hit='wood')
    for x, a in ((7.82, 60), (9.12, 14), (10.38, 105)):
        with at(x - .62, 14.4, .15, -a): box('laminate', (.3, 0, .93), (.29, .011, .93), .004, .22)
        with at(x, 15.65, 0): box('ceramic', (0, .2, .56), (.19, .085, .17), .02, .1); sheet('ceramic', lambda u, v: ((.13 + .06 * v) * math.cos(6.283 * u), -.08 + (.18 + .06 * v) * math.sin(6.283 * u), .4 * v), 20, 6, (1, .4)); sheet('ceramic', lambda u, v: ((.19 - .07 * v) * math.cos(6.283 * u), -.08 + (.24 - .08 * v) * math.sin(6.283 * u), .4 - .16 * v * v), 20, 6, (1, .4)); solid((0, .05, .3), (.19, .3, .3), 'tile')
    # --- operating theatre
    slab('paint_white', 18.15, 28, 9.35, 16, 2.78, up=False); surgical_lamp(22.6, 12.7); op_table(23.6, 13.3, 12); trolley(21.4, 14.3, 30); trolley(25.6, 11.2, 75); cabinet(19.2, 15.72, 0, 1.6, .45, 2.0, 'steel_grey', doors=4, open_=(1,)); cabinet(27.72, 12.4, -90, 1.8, .45, .9, 'steel_grey', doors=4, open_=(0, 3)); chairs(26.5, 9.8, 180, 2)
    stairs(3.64, 1.65)
    # --- things on the floor
    k = 0
    for cells in E.values():
        for c in cells:
            k += 1
            if rng.random() < .62: tile_debris(*c, k)
            if rng.random() < .3: rubble(*c, .3, 9, ('rubble', 'gypsum'), .006, .035, k)
    for i in range(95):
        z = list(ROOMS.values())[int(rng.choice([1, 2, 3, 3, 3, 4, 6]))] if rng.random() < .62 else (0, 28, CY0, CY1); paper(rng.uniform(z[0] + .3, z[1] - .3), rng.uniform(z[2] + .3, z[3] - .3), .004 + i * 1e-5, i, str(rng.choice(['paper', 'paper2', 'cardboard'], p=[.45, .40, .15])))
    flakes(5200, 3)
    for a, b, y, s in [(*w, 0, 1) for w in WIN_S] + [(*w, 16, -1) for w in WIN_N]:                                      # window glass on the floor
        for i in range(16):
            c = np.array([rng.uniform(a, b), y + s * (.3 + abs(rng.normal()) * .5), .004]); q = c + np.c_[rng.normal(size=(3, 2)) * .028, np.zeros(3)]; nn = np.cross(q[1] - q[0], q[2] - q[0]); q = q if nn[2] > 0 else q[::-1]; add('shard', q, np.tile([0, 0, 1.], (3, 1)), q[:, :2], [[0, 1, 2]])

    # --- things people left behind
    scan('wheelchair_01', 4.35, 7.12, 0, -122, hit='metal'); scan('korean_fire_extinguisher_01', 7.18, 6.86, 0, 176, hit='metal'); scan('korean_fire_extinguisher_01', 18.32, 8.98, 0, 5, hit='metal'); scan('korean_fire_extinguisher_01', 24.9, 6.28, 0, -4, hit='metal')
    with at(11.15, 5.35, 1.0, 90): box('steel_grey', (0, -.17, -.012), (.25, .17, .012), .003, .2); [box('steel_grey', (q, -.16, -.1), (.008, .13, .08), .002, .2) for q in (-.2, .2)]
    scan('korean_public_payphone_01', 11.27, 5.38, 1.0, 90); scan('television_02', 18.42, 4.9, 1.04, -84); scan('wall_clock', 19.997, 3.35, 2.08, -90, 0, 4); scan('wall_clock', 15.9, 9.197, 2.12, 0, 0, -9)
    scan('security_camera_01', 14.5, 8.9, 2.2); scan('power_box_01', 19.75, 9.15, 1.55); scan('medical_box', 4.63, 1.2, .862, 78); scan('vintage_crutches_01', 11.45, 10.7, .012, 90, -8); scan('metal_stool_02', 7.45, 3.6, 0, 30, hit='metal'); scan('metal_stool_02', 22.75, 12.1, .22, 70, 90, 0)
    scan('plastic_monobloc_chair_01', 27.15, 7.2, 0, 235, hit='wood'); scan('plastic_monobloc_chair_01', 12.6, 6.0, .32, 25, 0, 90); scan('plastic_monobloc_chair_01', 3.4, 15.4, 0, 20, hit='wood')
    for x, y, a in ((.42, 6.05, 20), (.62, 5.5, 130), (15.0, 8.9, 80), (15.52, 8.94, 200), (15.24, 8.48, 310), (6.6, 9.75, 45), (27.6, 5.95, 160)): scan('trashbag', x, y, -.004, a, k=(1, 1, .92 + .1 * math.sin(a)), hit='wood')
    for x, y, z, a in ((.36, 4.85, 0, 8), (23.75, 6.12, 0, 93), (23.79, 6.1, .335, 84), (24.32, 6.14, 0, 88), (19.68, .42, 0, 4), (19.7, .45, .335, -9), (10.76, 6.1, 0, 95), (.45, 15.6, 0, 12)): scan('cardboard_box_01', x, y, z + .006, a, hit='wood')
    for i, (x, y, z) in enumerate([(q + dx, r_ + dy, .745) for q, r_ in ((22.5, 2.4), (24.3, 2.5), (9.8, 5.6)) for dx, dy in ((-.35, .05), (-.12, -.1), (.2, .08))] + [(18.44, 3.0, 1.045), (18.4, 4.1, 1.045), (18.5, 2.5, 1.045)]): paper(x, y, z + i * 1e-4, 900 + i, ('paper', 'paper2')[i % 2])

    # --- signs, paint, water marks
    for n, x, y, yaw in (('r302', 6.55, CY0, 180), ('r305', 26.6, CY0, 180), ('r303', 4.2, CY1, 0), ('wc', 9.55, CY1, 0), ('r304', 13.85, CY1, 0)): plate(n, x, y, 1.62, yaw)
    plate('or', 22.0, CY1, 2.34, 0); plate('stop', 23.25, CY1, 1.58, 0)
    with at(11.4, 7.9, 2.36, -90): box('steel_white', (0, 0, 0), (.96, .02, .18), .003, .3); [bar('steel', (s * .8, 0, .18), (s * .8, 0, .27), .006, 6) for s in (-1, 1)]
    decal('dir', 11.379, 7.9, 2.36, -90); decal('dir', 11.421, 7.9, 2.36, 90)
    with at(3.6, 7.9, 2.44, -90): box('steel_white', (0, 0, 0), (.26, .035, .11), .004, .3); [bar('steel', (s * .2, 0, .11), (s * .2, 0, .2), .005, 6) for s in (-1, 1)]
    decal('exit', 3.566, 7.9, 2.44, -90); decal('exit', 3.634, 7.9, 2.44, 90)
    with at(26.9, 7.9, 2.44, -90): box('steel_white', (0, 0, 0), (.26, .035, .11), .004, .3); [bar('steel', (s * .2, 0, .11), (s * .2, 0, .2), .005, 6) for s in (-1, 1)]
    decal('exit', 26.866, 7.9, 2.44, -90)
    decal('graf1', 15.6, CY1, 1.75, 0); decal('graf2', 25.2, 9.35, 1.55, 180); decal('graf3', 9.6, 6.45, 1.5, 0); decal('cross', 11.15, 12.4, 1.5, 90)
    decal('notice', 10.3, CY0, 1.5, 180, 0, 2); decal('notice', 18.0, CY1, 1.52, 0, 0, -3); decal('wash', 7.15, 9.9, 1.55, 90, 0, 1); decal('calendar', 20.15, 5.75, 1.6, 90, 0, -2); decal('calendar', 11, 5.2, 1.6, -90); decal('soot', 20.6, 9.35, .75, 180); decal('soot', 28, 3.4, .7, -90)
    r = np.random.default_rng(77)
    for i in range(46):                                                                                                 # runs under the ceiling, blotches on walls and floors
        k = list(ROOMS.values())[r.integers(8)] if i % 3 else (0, 28, CY0, CY1); x0, x1, y0, y1 = k[:4]; e = r.integers(4); n = ('drip1', 'drip2')[r.integers(2)]; z = CEIL - RECT[n][1] / 2 + r.random() * .1
        x, y, yaw = ((x0 + r.random() * (x1 - x0), y0, 180), (x0 + r.random() * (x1 - x0), y1, 0), (x0, y0 + r.random() * (y1 - y0), 90), (x1, y0 + r.random() * (y1 - y0), -90))[e]
        if any(a - .35 < x < b + .35 for a, b in (WIN_S if y < 1 else WIN_N if y > 15 else DOORS_S + DOORS_N if e < 2 else ())) or (e > 1 and (k[0] == 0 and k[1] == 28 or 10.9 < x < 11.3 and 1.4 < y < 4.4 or 17.8 < x < 18.3 and 11 < y < 13.8 or 19.9 < x < 20.3 and 3.7 < y < 5.8)) or (k[1] == 20 and e == 1) or (k[0] == 0 and k[1] == 28 and e == 0 and 10.6 < x < 20.4): continue
        decal(n, x, y, z, yaw)
    for i in range(26):
        k = list(ROOMS.values())[r.integers(8)] if i % 2 else (0, 28, CY0, CY1); decal('splat', k[0] + .8 + r.random() * (k[1] - k[0] - 1.6), k[2] + .7 + r.random() * (k[3] - k[2] - 1.4), .001 + i * 6e-5, r.random() * 360, -90, 0, .5 + r.random() * .9)
    work_light(26.2, 14.2, 113); stairwell()
    return [c for v in E.values() for c in v]

SPAWN = dict(player=[2.0, 5.2, 0], suspects=[[26.6, 7.9], [23.6, 11.0], [19.4, 14.6], [14.6, 14.8], [2.2, 10.3], [8.9, 11.6], [22.2, 4.4], [26.3, 1.4], [19.35, 5.7], [12.2, 1.4], [9.6, 1.5], [16.9, 8.2], [4.6, 15.0]])
if __name__ == '__main__':
    build(); tri = {}
    for k, m, P, _, _, F, _ in parts: tri[k, m] = tri.get((k, m), 0) + len(F)
    for k, m, P, N, _, F, _ in parts:                                # a face wound against its normals would be invisible
        g = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); assert ((g * N[F].sum(1)).sum(1) < -1e-7).mean() < .2 or k == 'GL', (k, m)
    print('triangles', sum(tri.values()), 'colliders', len(colliders)); print('charts', len(charts), 'm2', round(sum(c[3] * c[4] for c in charts))); print(sorted(((v, *k) for k, v in tri.items()), reverse=True)[:12])
