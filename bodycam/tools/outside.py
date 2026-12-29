"""The neighbourhood seen from the third-floor windows: modelled in metres, path-traced in the light of the day (daylight.py) and flattened onto
simple shapes, which the game draws in place so that near and far move against each other as one walks past a window.
python outside.py <Poly Haven folder> <fonts folder> <sky.hdr> <work folder> [look x,y,z,yaw,pitch[,fov];... | draft | final] [pack]"""
import math, os, pickle, sys, time, zlib
from contextlib import contextmanager
import bpy
import numpy as np
from mathutils import Matrix, Vector
from PIL import Image, ImageDraw, ImageFont
import daylight as day, geo, level, pack
from geo import at, box, sheet, tube, wall

SRC, FONTS, SKY, TMP = sys.argv[1:5]; MODE = sys.argv[5] if len(sys.argv) > 5 else 'draft'; ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets')
GZ, EYE = -7.4, np.array([14., 8., 1.55]); t0 = time.time(); log = lambda *a: print(f'[{time.time() - t0:6.0f}s]', *a, flush=True)
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene

GAIN = 4.                                              # brightest light the pictures can hold
def ragged(items, k, cover):                           # the foot of a tree ends in leaves, not in a straight cut
    r = np.random.default_rng(5)
    for q in items:
        if q['sheet'] != k or not q['tree']: continue
        x, y, w, h = q['rect']; px = h / q['high']; b = np.interp(np.arange(w), np.linspace(0, w - 1, max(4, int(w / px / .035))), r.random(max(4, int(w / px / .035)))) * .16 + .16; rows = np.arange(h)[::-1, None] / px; cover[len(cover) - y - h:len(cover) - y, x:x + w] *= np.clip((rows - b) * px + .5, 0, 1)
def mend(items, rgb):                                  # no light reached the ground a trunk stands on: put the leaves next to it there
    from scipy import ndimage as nd
    for q in items:
        P, F = q['P'], np.asarray(q['F']); n = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]).sum(0)
        if q['sheet'] or n[2] < .5 * np.linalg.norm(n): continue
        x, y, w, h = q['rect']; a = rgb[len(rgb) - y - h:len(rgb) - y, x:x + w]; spots, _ = nd.label(nd.binary_dilation(nd.binary_opening(a @ day.LUM < .022, iterations=1), iterations=3))          # ordinary shade is .05 and more
        for i, (r, c) in enumerate(nd.find_objects(spots), 1):
            d = r.stop - r.start + 1; d = d if r.stop + d <= h else -d
            if abs(d) < 40 and c.stop - c.start < 60 and r.start + d >= 0: a[r, c] = np.where((spots[r, c] == i)[..., None], a[r.start + d:r.stop + d, c], a[r, c])
def export(mode):
    """assets/outside.json, the sky, and two pictures: walls and ground (JPEG), cut-outs (WebP). `draft pack` or `final pack` repeats this step alone."""
    from scipy import ndimage as nd
    items, ribbons = (pickle.load(open(f'{TMP}/{mode}_{n}.pkl', 'rb')) for n in ('items', 'ribbons')); size = []
    for k, name in enumerate(('outside.jpg', 'outside_cut.webp')):
        a = np.load(f'{TMP}/{mode}_{k}.npy').astype('f4'); cover = np.clip(a[..., 3], 0, 1); ragged(items, k, cover); rgb = a[..., :3] / np.maximum(cover, .02)[..., None]; i = nd.distance_transform_edt(cover < (.97 if k == 0 else .5), return_distances=False, return_indices=True); rgb = np.where((cover < (.97 if k == 0 else .12))[..., None], rgb[i[0], i[1]], rgb)
        if not k: mend(items, rgb)
        v = np.clip(rgb / GAIN, 0, 1); v = np.where(v < .0031308, v * 12.92, 1.055 * np.maximum(v, 1e-9) ** (1 / 2.4) - .055); v = (v * 255 + .5).astype('u1'); size.append(v.shape[1::-1])
        if k: Image.fromarray(np.dstack([v, (cover * 255 + .5).astype('u1')])).save(f'{ROOT}/tex/{name}', quality=84, alpha_quality=88, method=6)
        else: Image.fromarray(v).save(f'{ROOT}/tex/{name}', quality=87)
        log(name, size[-1], round(os.path.getsize(f'{ROOT}/tex/{name}') / 1e6, 2), 'MB')
    Image.fromarray((np.clip(day.picture(SKY) / 2.2, 0, 1) ** (1 / 2.2) * 255 + .5).astype('u1')).save(f'{ROOT}/tex/sky.jpg', quality=88)
    up = lambda p: np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1).astype('f4'); arr = {}
    for k, key in enumerate('sc'):                     # solid shapes in any order, cut-outs from far to near
        L = sorted([q for q in items if q['sheet'] == k], key=lambda q: -q['far']); off = np.cumsum([0] + [len(q['P']) for q in L]); w, h = size[k]; arr[key + '.p'] = up(np.concatenate([q['P'] for q in L])); arr[key + '.i'] = np.concatenate([q['F'] + o for q, o in zip(L, off)]).astype('u4').ravel()
        arr[key + '.t'] = (np.concatenate([(np.array(q['rect'][:2]) + q['t'] * q['rect'][2:]) / (w, h) for q in L]) * 65535 + .5).astype('u2')
        if k: arr['c.s'] = np.concatenate([(q['t'][:, 1] * q['high'] if q['tree'] else q['t'][:, 1] * 0) for q in L]).astype('f4')          # how far up a tree: the wind moves the top
    p, t, s_, c, idx = [], [], [], [], []              # wires and rails: two points per joint, spread apart by the shader
    for pts, rad, tone in ribbons:
        q = np.asarray(pts, float); d = np.gradient(q, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); m = len(q); b = sum(map(len, p)); p.append(np.repeat(q, 2, 0)); t.append(np.repeat(d, 2, 0)); s_.append(np.tile([rad, -rad], m)); c.append(np.tile(np.asarray(tone, float) * .9 + .01, (2 * m, 1))); i = np.arange(m - 1) * 2 + b; idx.append(np.stack([i, i + 1, i + 2, i + 1, i + 3, i + 2], 1).ravel())
    arr.update({'w.p': up(np.concatenate(p)), 'w.d': up(np.concatenate(t)), 'w.r': np.concatenate(s_).astype('f4'), 'w.c': np.concatenate(c).astype('f4'), 'w.i': np.concatenate(idx).astype('u4')})
    z0, z1 = level.SILL, level.HEAD; wins = [[a, z0, -.3, b, z1, .3] for a, b in level.WIN_S] + [[a, z0, -16.3, b, z1, -15.7] for a, b in level.WIN_N] + [[-.3, z0, -8.7, .3, z1, -7.1], [27.7, z0, -8.85, 28.3, z1, -6.95]]
    pack.write(f'{ROOT}/outside.json', dict(gain=GAIN, windows=wins), arr); log({k: v.shape for k, v in arr.items()})
if sys.argv[-1] == 'pack': export(MODE); sys.exit()

# ---------------------------------------------------------------- bookkeeping: colours, pictures, simple shapes
class Parts(list):                                     # every primitive also remembers its colour and the picture it belongs to
    tone, pic = (1., 1., 1.), 'solid'
    def append(s, p): list.append(s, (*p[:6], s.tone, s.pic))
P = geo.parts = Parts(); patches, cards, things, ribbons = [], [], [], []     # surfaces, upright cut-outs, placed models, thin round things
@contextmanager
def of(tone=None, pic=None):
    old = P.tone, P.pic; P.tone, P.pic = tone or P.tone, pic or P.pic
    try: yield
    finally: P.tone, P.pic = old
def world(p): M = geo.stack[-1]; return np.asarray(p, float) @ M[:3, :3].T + M[:3, 3]
def patch(o, u, v, m=1., k=1.): o, u, v = (np.asarray(q, float) for q in (o, u, v)); patches.append(dict(G=world([[o, o + v], [o + u, o + u + v]]), m=m, k=k))      # seen from the side u x v points to; rays start m in front
def four(a, b, c, d, m=.6, k=1.): patches.append(dict(G=world([[a, d], [b, c]]), m=m, k=k))
def free(c, r):                                        # the first of the passes in which nothing overlaps
    k = 0
    while any(q['pass'] == k and np.linalg.norm(q['c'] - c) < q['r'] + r + 1 for q in cards): k += 1
    return k
@contextmanager
def card(r=1.):
    c = world([0, 0, 0]); k = free(c, r); n = len(P); q = dict(c=c, r=r); q['pass'] = k
    with of(pic=f'c{k}'): yield
    q['V'] = np.concatenate([p[2] for p in P[n:]]); cards.append(q)
def B(mat, c, h, **k): box(mat, c, h, 0, 99, **k)
def quad(mat, a, b, c, d, uv=((0, 0), (1, 0), (1, 1), (0, 1))): n = np.cross(np.subtract(b, a), np.subtract(d, a)); geo.add(mat, [a, b, c, d], [n] * 4, uv, [[0, 1, 2], [0, 2, 3]])
def line(pts, r, tone=(.06, .06, .06)): ribbons.append((world(pts), r, tone))
def sag(a, b, s, n=10): t = np.linspace(0, 1, n + 1)[:, None]; return np.asarray(a, float) * (1 - t) + np.asarray(b, float) * t - np.array([0, 0, 4 * s]) * t * (1 - t)

# ---------------------------------------------------------------- surfaces
lin = lambda c: tuple(float(x) ** 2.2 for x in c)
class Nodes:                                           # g('Math', a, b, operation='ADD') adds a node, wires its inputs and returns its first output
    def __init__(s, t): s.t = t; t.nodes.clear()
    def __call__(s, kind, *a, out=0, **kw):
        n = s.t.nodes.new('ShaderNode' + kind)
        for k, v in kw.items(): setattr(n, k, v) if hasattr(n, k) else s.put(n.inputs[k.replace('_', ' ')], v)
        for i, v in enumerate(a):
            if v is not None: s.put(n.inputs[i], v)
        return n.outputs[out]
    def put(s, i, v): s.t.links.new(v, i) if isinstance(v, bpy.types.NodeSocket) else setattr(i, 'default_value', v)
    def ramp(s, x, a, b, c=0., d=1.): return s('MapRange', x, a, b, c, d)
HAZE, GLOW, CLEAR = (.72, .77, .86), (1.65, 1.52, 1.32), 1600      # colour of the air, the same towards the sun, metres to lose two thirds
def finish(g, shader):                                 # air between the thing and the window, and nothing behind a cut-out
    p, lp = g('NewGeometry'), g.t.nodes.new('ShaderNodeLightPath'); d = g('VectorMath', p, tuple(EYE), operation='SUBTRACT'); l = g.t.nodes.new('ShaderNodeVectorMath'); l.operation = 'LENGTH'; g.put(l.inputs[0], d); w = g.t.nodes.new('ShaderNodeVectorMath'); w.operation = 'DOT_PRODUCT'; g.put(w.inputs[0], g('VectorMath', d, operation='NORMALIZE')); g.put(w.inputs[1], tuple(day.SUN_DIR))
    f = g('Math', g('Math', 1., g('Math', g('Math', l.outputs['Value'], -1 / CLEAR, operation='MULTIPLY'), operation='EXPONENT'), operation='SUBTRACT'), lp.outputs['Is Camera Ray'], operation='MULTIPLY'); glow = g('Math', g('Math', w.outputs['Value'], 0., operation='MAXIMUM'), 9., operation='POWER')
    s = g('MixShader', f, shader, g('Emission', g('Mix', glow, None, None, None, None, None, (*HAZE, 1), (*GLOW, 1), data_type='RGBA', out=2), 1.))
    a = g.t.nodes.new('ShaderNodeAttribute'); a.attribute_type = 'OBJECT'; a.attribute_name = 'reach'; far = g('Math', g('Math', lp.outputs['Ray Length'], a.outputs['Fac'], operation='GREATER_THAN'), g('Math', g('Math', a.outputs['Fac'], 0., operation='GREATER_THAN'), lp.outputs['Is Camera Ray'], operation='MULTIPLY'), operation='MULTIPLY')
    g.t.links.new(g('MixShader', far, s, g('BsdfTransparent')), g.t.nodes.new('ShaderNodeOutputMaterial').inputs[0])
pic_cache = {}
def picture(f, data=False):
    if f not in pic_cache: pic_cache[f] = bpy.data.images.load(f); pic_cache[f].colorspace_settings.name = 'Non-Color' if data else 'sRGB'
    return pic_cache[f]
S = {}                                                 # name: texture, its size in metres, tint, roughness, relief, dirt, extra
for n, t, *a in (('brick', 'red_brick_03', 1., (1.12, 1.0, .94), .9, 1., .5), ('brick2', 'brick_wall_006', 3., (.8, .74, .7), .9, 1., .5), ('plaster', 'beige_wall_001', 3., (1.34, 1.50, 1.72), .85, .5, .9), ('conc', 'concrete_floor_worn_001', 3., (1.5, 1.47, 1.4), .9, 1., .7), ('stone', 'painted_plaster_wall', 1.6, (1.0, .97, .9), .6, .3, .5),
                 ('green', 'painted_concrete', 2., (.95, 1.0, .9), .7, 1., .6), ('grey', 'concrete_floor_worn_001', 3., (1.15, 1.15, 1.12), .9, 1., .9), ('asphalt', 'asphalt_02', 3., (1.05, 1.03, 1.0), .92, 1., .5), ('tiles', 'grey_roof_tiles', 3., (1, 1, 1), .8, 1.4, .3), ('iron', 'corrugated_iron_02', 2.7, (1.4, 1.4, 1.4), .6, 1., .6),
                 ('block', 'concrete_block_wall', 2., (1.9, 1.95, 2.1), .95, 1., .8), ('pave', 'brick_pavement_02', 2., (1.35, 1.3, 1.25), .9, 1., .5), ('leaf', 'leaves_forest_ground', 1.3, (.98, .90, .82), .95, 1.5, .5), ('litter', 'brown_mud_leaves_01', 1.3, (.95, .8, .7), .95, 1.5, .2), ('dirt', 'rocky_trail', 2., (.8, .78, .74), .95, 1.5, .4),
                 ('flat', None, 1., (1, 1, 1), .7, 0., .55), ('clean', None, 1., (1, 1, 1), .5, 0., .15), ('gloss', None, 1., (1, 1, 1), .12, 0., .06), ('pvc', None, 1., (.80, .80, .78), .45, 0., .3), ('alu', None, 1., (.33, .29, .25), .4, 0., .2), ('steel', None, 1., (.62, .63, .63), .4, 0., .3), ('rubber', None, 1., (.09, .09, .09), .8, 0., .1), ('glass', None, 1., (1, 1, 1), .03, 0., .12), ('carglass', None, 1., (.12, .13, .14), .02, 0., .05)): S[n] = (t, *a)
made, PALE = {}, dict(plaster=.5, conc=.75, leaf=.52, litter=.6, hill=.45, tiles=.7)      # winter takes the colour out
def surface(name):
    if name in made: return made[name]
    m = made[name] = bpy.data.materials.new(name); g = Nodes(day.tree(m)); a = g.t.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'tone'; pos = g('NewGeometry')
    if name.startswith('img:'): c = g('TexImage', image=picture(name[4:])); rough, dirt, bump, t = .5, .35, 0, None
    else:
        t, size, tint, rough, bump, dirt = S[name]
        if t:
            uv = g('Mapping', g('UVMap'), None, None, (1 / size,) * 3); im = picture(f'{SRC}/t/{t}_Diffuse.jpg'); c = g('TexImage', uv, image=im)
            if name in ('asphalt', 'conc', 'leaf', 'green', 'grey'): c = g('Mix', g.ramp(g('TexNoise', g('Mapping', pos, None, None, (.55, .55, .55)), Detail=2., out=0), .46, .54), None, None, None, None, None, c, g('TexImage', g('Mapping', g('UVMap'), (.37, .11, 0), (0, 0, .9), (.71 / size,) * 3), image=im), data_type='RGBA', out=2)      # laid twice, turned, so that no crack repeats in step
            if name in PALE: c = g('HueSaturation', Saturation=PALE[name], Color=c)
            c = g('VectorMath', c, tuple(x ** 2.2 for x in tint), operation='MULTIPLY')
        else: c = lin(tint)
    c = g('VectorMath', c, a.outputs['Vector'], operation='MULTIPLY')
    blot = g.ramp(g('TexNoise', g('Mapping', pos, None, None, (.35, .35, .35)), Detail=5., out=0), .35, .72, 1.12, 1 - .42 * dirt); run = g('Math', 1., g('Math', g.ramp(g('TexNoise', g('Mapping', pos, None, None, (2.7, 2.7, .10)), Detail=3., out=0), .50, .72, 0., .75 * dirt), g.ramp(g('TexNoise', g('Mapping', pos, None, None, (.42, .42, .30)), Detail=2., out=0), .46, .62), operation='MULTIPLY'), operation='SUBTRACT')       # blotches, and here and there streaks that run down
    c = g('VectorMath', c, None, None, g('Math', blot, run, operation='MULTIPLY'), operation='SCALE'); b = g.t.nodes.new('ShaderNodeBsdfPrincipled'); g.put(b.inputs['Base Color'], c); b.inputs['Roughness'].default_value = rough
    if name == 'steel': b.inputs['Metallic'].default_value = .6
    if t and bump:
        if os.path.exists(f'{SRC}/t/{t}_Rough.jpg'): g.put(b.inputs['Roughness'], g('TexImage', uv, image=picture(f'{SRC}/t/{t}_Rough.jpg', True)))
        g.put(b.inputs['Normal'], g('NormalMap', bump, g('TexImage', uv, image=picture(f'{SRC}/t/{t}_nor_gl.jpg', True))))
    if name == 'bark': q = g('TexNoise', g('Mapping', pos, None, None, (22, 22, 3.5)), Detail=5., out=0); g.put(b.inputs['Normal'], g('Bump', .8, .02, None, q)); g.put(b.inputs['Base Color'], g('VectorMath', c, None, None, g.ramp(q, .35, .65, .45, 1.25), operation='SCALE'))
    finish(g, b.outputs[0]); return m
def text(s, w, h, bg, fg, font='NanumGothic-ExtraBold', px=110, small=None, vertical=False):      # a painted or printed sign as a surface
    f = f'{TMP}/sign_{zlib.crc32(repr((s, w, h, bg, fg, font, small)).encode())}.png'; W, H = int(w * px), int(h * px); im = Image.new('RGB', (W, H), tuple(int(x * 255) for x in bg)); d = ImageDraw.Draw(im); fill = tuple(int(x * 255) for x in fg)
    if vertical:
        k = H / len(s) * .92; q = ImageFont.truetype(f'{FONTS}/{font}.ttf', int(min(k, W * .8))); [d.text((W / 2, H * .04 + k * (i + .5)), c, fill, q, 'mm') for i, c in enumerate(s)]
    else:
        q = ImageFont.truetype(f'{FONTS}/{font}.ttf', int(H * (.5 if small else .66))); z = min(1, W * .9 / d.textlength(s, q)); q = q.font_variant(size=int(q.size * z)); d.text((W / 2, H * (.4 if small else .5)), s, fill, q, 'mm')
        if small: d.text((W / 2, H * .82), small, fill, q.font_variant(size=int(H * .17)), 'mm')
    im.save(f); return 'img:' + f

# ---------------------------------------------------------------- houses, built with their front towards -Y
FH = 2.85
def window(u0, u1, z0, z1, r, frame='pvc', bars=False, sill=True, split=2):
    w, h, c, z, d = (u1 - u0) / 2, (z1 - z0) / 2, (u0 + u1) / 2, (z0 + z1) / 2, .13
    for a, b in (((c, d / 2, z0), (w, d / 2, .006)), ((c, d / 2, z1), (w, d / 2, .006)), ((u0, d / 2, z), (.006, d / 2, h)), ((u1, d / 2, z), (.006, d / 2, h))): B('conc', a, b)
    f = .03
    for a, b in (((c, d - .02, z0 + f), (w, .03, f)), ((c, d - .02, z1 - f), (w, .03, f)), ((u0 + f, d - .02, z), (f, .03, h)), ((u1 - f, d - .02, z), (f, .03, h))): B(frame, a, b)
    for k in range(1, split): B(frame, (u0 + 2 * w * k / split, d - .03, z), (.03, .025, h))
    for k in range(split):                             # what shows behind each pane: dark room, curtain, blind, paper
        q = r.random(); t = (.10, .11, .12) if q < .5 else (.60, .57, .50) if q < .72 else (.42, .36, .28) if q < .82 else (.66, .68, .68) if q < .92 else (.30, .36, .42)
        with of(lin(np.array(t) * r.uniform(.85, 1.1))): B('glass', (u0 + 2 * w * (k + .5) / split, d + .012 + .02 * (k % 2), z), (w / split, .003, h))
    if sill: B('conc', (c, -.02, z0 - .035), (w + .07, .06, .03))
    if bars:
        for u in np.arange(u0 + .06, u1, .125): B('alu' if frame == 'alu' else 'steel', (u, -.07, z), (.008, .008, h))
        for y in (z0 + .04, z, z1 - .04): B('alu' if frame == 'alu' else 'steel', (c, -.07, y), (w, .01, .012))
ROOM = dict(living=(2.5, .75, 1.65), room=(1.7, .95, 1.35), kitchen=(1.25, 1.15, .95), bath=(.6, 1.65, .5), stair=(1.0, 2.05, 1.15))
def front(L, n, H, r, plan, mat, frame, band, ground, tone):
    """One side of a house, L wide, from left to right as seen: plan is a list of (kind, u). Returns the holes for the wall."""
    holes, todo = [], []
    for kind, u in plan:
        w, s, h = ROOM[kind]
        for f in range(n):
            if f == 0 and ground: continue
            z = f * FH + s
            if kind == 'stair' and f == n - 1: continue
            holes.append((u, u + w, z, z + h)); todo.append((u, u + w, z, z + h, r, frame, f == 0 or (kind in ('bath', 'kitchen') and r.random() < .5), kind != 'bath', 2 if w > .8 else 1))
    if band:
        for f in range(1, n + 1): B('conc', (L / 2, -.015, f * FH + .02), (L / 2 + .015, .03, .13))
    return holes, todo
def side(a, b, z1, holes, mats, split=None): wall(mats, a, b, 0, z1, holes, split, cell=99, uoff=float(geo.rng.random()) * 5)
def pipes(L, n, r, plan, low):                         # gas in yellow, rain in grey, cables in black, flues; nothing below `low`, where the shop is
    if len(plan) > 1:
        u = plan[1][1] - .28; g = lin(((.80, .66, .16), (.74, .70, .56))[int(r.random() < .5)])
        meters = []
        with of(g):
            tube('clean', [(u, -.07, low + .3), (u, -.07, n * FH - .8)], .022, 6)
            for z in [f * FH + 2.45 for f in range(n) if f * FH + 2.45 > low]: tube('clean', [(u, -.07, z), (min(L - .2, u + r.uniform(1.2, 2.6)), -.07, z)], .016, 6); meters.append((u + .2, z - .36))
        with of(lin((.66, .66, .63))): [B('clean', (a, -.10, z), (.09, .065, .11)) for a, z in meters]
    with of(lin((.50, .50, .48))): x = L - .12 if r.random() < .5 else .12; tube('clean', [(x, -.09, .1), (x, -.09, n * FH + .3)], .05, 8)
    for f in range(1, n + 1): z = f * FH - .22 + r.uniform(-.06, .06); tube('rubber', [(u, -.03, z + .03 * math.sin(u * 2.1 + f)) for u in np.linspace(.1, L - .1, 9)], .011, 4, caps=False)
    for kind, u in plan:
        if kind in ('kitchen', 'bath'):
            for f in range(n):
                if r.random() < .6: tube('steel', [(u - .22, .05, f * FH + 2.2), (u - .22, -.32, f * FH + 2.16)], .05, 8)
def ac(x, y, z, yaw=0, old=False): things.append(('ac_old' if old else 'ac', geo.stack[-1] @ geo_at(x, y, z, yaw), 'solid', 0))
def geo_at(x, y, z, yaw=0, s=1.): m = np.eye(4); m[:3, :3] = geo.rot(yaw) * s; m[:3, 3] = x, y, z; return m

def tank(kind):                                        # rooftop water tanks: polyethylene drums or a steel box, on a stand
    for x in (-.5, .5):
        for y in (-.5, .5): B('steel', (x, y, .22), (.03, .03, .22))
    if kind == 'box':
        for i in range(3): B('steel', (0, 0, .85 + i * .5), (.78, .78, .235)); B('steel', (0, 0, 1.1 + i * .5), (.82, .82, .02))
        return
    with of(lin((.80, .66, .24) if kind == 'yellow' else (.22, .38, .58))): z = [.44, .46, .8, .83, .86, 1.2, 1.23, 1.26, 1.6, 1.64, 1.8, 1.9, 1.92]; tube('clean', [(0, 0, q) for q in z], [.6, .66, .67, .70, .67, .67, .70, .67, .67, .64, .42, .25, .2], 24); tube('rubber', [(.66, 0, .6), (.95, 0, .6), (.95, 0, 0)], .02, 6)
def jars(r):                                           # soy-sauce crocks
    for i in range(int(r.integers(5, 10))):
        x, y, s = (i % 4) * .55 - .8 + r.uniform(-.06, .06), (i // 4) * .55 - .3 + r.uniform(-.05, .05), r.uniform(.45, 1.05)
        with at(x, y), of(lin(np.array((.30, .17, .11)) * r.uniform(.8, 1.3))): tube('gloss', [(0, 0, z * s * .7) for z in (0, .02, .3, .6, .85, .95, .97, 1.0, 1.02, 1.09, 1.12, 1.13)], np.array([.17, .18, .27, .31, .26, .21, .23, .23, .25, .2, .05, .01]) * s * .9, 18)
def dish(r):
    with at(yaw=r.uniform(-20, 20)): tube('steel', [(0, 0, 0), (0, 0, .8)], .025, 6); a = np.linspace(0, .3, 5); n = np.array([0, -.80, .6]); tilt = geo.rot(0, 53); p = [tilt @ np.array([0, 0, q * q * 1.3]) + [0, -.05, .85] for q in a]; ring = np.linspace(0, 2 * math.pi, 21); V = np.concatenate([(tilt @ np.stack([q * np.cos(ring), q * np.sin(ring), np.full(21, q * q * 1.3)])).T + [0, -.05, .85] for q in a]); geo.add('pvc', V, np.tile(n, (len(V), 1)), V[:, :2], geo.grid(4, 20)); tube('steel', [(0, -.05, .85), tuple(tilt @ np.array([0, 0, .36]) + [0, -.05, .85])], .012, 5)
def laundry(r, L=3.2):
    for x in (-L / 2, L / 2): tube('steel', [(x, 0, 0), (x, 0, 1.75)], .02, 6); tube('steel', [(x, -.3, 1.72), (x, .3, 1.72)], .012, 5)
    for y in (-.25, .25):
        tube('steel', [(-L / 2, y, 1.72), (0, y, 1.66), (L / 2, y, 1.72)], .005, 4, caps=False); u = -L / 2 + .15
        while u < L / 2 - .5:
            w, h = r.uniform(.35, .85), r.uniform(.5, 1.05); c = [(.75, .74, .72), (.22, .27, .38), (.52, .28, .27), (.35, .42, .40), (.80, .77, .70), (.16, .16, .18)][int(r.integers(6))]; f = r.uniform(3, 7)
            with of(lin(c)): sheet('flat', lambda a, b, u=u, w=w, h=h, y=y, f=f: (u + a * w, y + .035 * math.sin(a * f * 2) * b + .02 * b, 1.68 - b * h), 8, 5, (w, h))
            u += w + r.uniform(.05, .4)
def clutter(r):                                        # planters, foam boxes, buckets, a stool
    for i in range(int(r.integers(4, 9))):
        x, y, s = r.uniform(-1.1, 1.1), r.uniform(-.5, .5), r.uniform(.14, .28)
        with at(x, y, 0, r.uniform(0, 90)), of(lin([(.86, .86, .84), (.62, .20, .14), (.20, .32, .55), (.35, .24, .17), (.5, .5, .48)][int(r.integers(5))])): B('flat', (0, 0, s * .5), (s, s * .7, s * .5))

def roof(W, D, H, par, mat, floor, r, busy=1.):
    """Flat roof behind a parapet: paint, coping, stairhead with its tank, and what people keep up there."""
    t, z = .16, H + par
    quad(floor, (0, 0, H), (W, 0, H), (W, D, H), (0, D, H), [(0, 0), (W, 0), (W, D), (0, D)])
    for c, h in (((W / 2, t / 2, H + par / 2), (W / 2 - .004, t / 2 - .004, par / 2)), ((W / 2, D - t / 2, H + par / 2), (W / 2 - .004, t / 2 - .004, par / 2)), ((t / 2, D / 2, H + par / 2), (t / 2 - .004, D / 2 - t, par / 2)), ((W - t / 2, D / 2, H + par / 2), (t / 2 - .004, D / 2 - t, par / 2))): B('conc', c, h, skip=('+z', '-z'))
    for c, h in (((W / 2, t / 2, z + .03), (W / 2 + .05, t / 2 + .05, .03)), ((W / 2, D - t / 2, z + .03), (W / 2 + .05, t / 2 + .05, .03)), ((t / 2, D / 2, z + .03), (t / 2 + .05, D / 2, .03)), ((W - t / 2, D / 2, z + .03), (t / 2 + .05, D / 2, .03))): B('stone', c, h)
    z += .06; i = t + .05
    patch((i, i, H), (W - 2 * i, 0, 0), (0, D - 2 * i, 0), .5); patch((0, 0, z), (W, 0, 0), (0, i, 0), .3); patch((0, D - i, z), (W, 0, 0), (0, i, 0), .3); patch((0, 0, z), (i, 0, 0), (0, D, 0), .3); patch((W - i, 0, z), (i, 0, 0), (0, D, 0), .3)
    patch((i, D - i, H), (W - 2 * i, 0, 0), (0, 0, z - H), .3); patch((W - i, i, H), (0, 0, z - H), (0, D - 2 * i, 0), .3); patch((i, D - i, H), (0, 0, z - H), (0, -(D - 2 * i), 0), .3)
    w, d, h = min(3.4, W * .34), min(3.6, D * .4), 2.35; x, y = r.choice([.3, W - w - .3]), D - d - .3 - r.uniform(0, 1.2)
    with at(x, y, H):                                  # stairhead
        side((0, 0), (w, 0), h, [(.35, 1.25, 0, 2.0)], (mat,)); side((w, 0), (w, d), h, [], (mat,)); side((w, d), (0, d), h, [], (mat,)); side((0, d), (0, 0), h, [], (mat,))
        with of(lin([(.38, .46, .40), (.50, .50, .50), (.45, .30, .22)][int(r.integers(3))])): B('flat', (.8, .1, 1.), (.45, .03, 1.))
        with of((1, 1, 1)): B('conc', (w / 2, d / 2, h + .08), (w / 2 + .16, d / 2 + .16, .08))
        q = h + .16; patch((0, 0, 0), (w, 0, 0), (0, 0, q)); patch((w, 0, 0), (0, d, 0), (0, 0, q)); patch((0, d, 0), (0, -d, 0), (0, 0, q)); patch((-.16, -.16, q), (w + .32, 0, 0), (0, d + .32, 0), .3)
        if r.random() < .75 * busy:
            with at(w / 2, d / 2, q), card(1.2): tank(['yellow', 'blue', 'box'][int(r.integers(3))])
    spots = [(u, v) for u in np.arange(1.6, W - 1.4, 2.7) for v in (1.6, D * .55) if not (x - 1.4 < u < x + w + 1.4 and v > y - 1.3)]; r.shuffle(spots)
    for (u, v), what in zip(spots, r.permutation([jars, laundry, dish, clutter, dish, clutter])[:int(round(4 * busy))]):
        with at(u, v, H, r.uniform(-12, 12)), of((1, 1, 1)), card(1.7): what(r)

def house(x, y, yaw, W, D, n, mat='brick', tone=(1, 1, 1), frame='pvc', band=True, floor='green', seed=0, plans=None, shops=(), par=.95, busy=1., plain=()):
    """A block of flats of the kind that fills Korean side streets: n floors, brick or plaster, flat roof."""
    r = np.random.default_rng(seed); H = n * FH + .3; z1 = H + par
    with at(x, y, GZ, yaw), of(tone):
        for k, (a, b) in enumerate((((0, 0), (W, 0)), ((W, 0), (W, D)), ((W, D), (0, D)), ((0, D), (0, 0)))):
            L = W if k % 2 == 0 else D; plan = (plans or {}).get(k)
            if plan is None:
                plan, u = [], r.uniform(.5, .9); kinds = ['room', 'kitchen', 'bath', 'stair', 'room', 'kitchen'] if k == 0 else ['living', 'room', 'living'] if k == 2 else ['bath', 'room', 'kitchen']; r.shuffle(kinds)
                for q in kinds * 2:
                    if u + ROOM[q][0] > L - .5: break
                    if q == 'stair' and any(p[0] == 'stair' for p in plan): continue
                    plan.append((q, u)); u += ROOM[q][0] + (r.uniform(.75, 1.7) if k % 2 == 0 else r.uniform(1.6, 3.2))
            with at(a[0], a[1], 0, (0, 90, 180, 270)[k]):
                shop = shops if k == 0 else (); holes, todo = front(L, n, H, r, plan, mat, frame, band, bool(shop), tone); top = [(u0, u1, .12, 2.55) for u0, u1, *_ in shop]
                side((0, 0), (L, 0), z1, holes + top, ('stone' if shop and mat != 'stone' else mat, mat), FH if shop else None)
                with of((1, 1, 1)):
                    [window(*q) for q in todo]
                    if k not in plain: pipes(L, n, r, plan, 3.3 if shop else 0)
                    for s in shop: shopfront(*s, r)
                    for q in todo:
                        if k in (0, 1, 3) and q[2] > 2.6 and q[1] - q[0] > 1.1 and r.random() < .42: ac(q[1] + .55 if q[1] + 1.1 < L else q[0] - .55, -.24, max(q[2] - .55, 3.6 if shop else 0), 0, r.random() < .5)
                patch((0, 0, 0), (L, 0, 0), (0, 0, z1 + .06), 1.1)
        roof(W, D, H, par, mat, floor, r, busy)
def shopfront(u0, u1, name, bg, fg, kind, r):
    c, w = (u0 + u1) / 2, (u1 - u0) / 2
    B('conc', (c, .1, .06), (w, .1, .06)); B('conc', (u0, .1, 1.3), (.006, .1, 1.25)); B('conc', (u1, .1, 1.3), (.006, .1, 1.25))
    if kind == 'shut':                                 # roller shutter
        with of(lin((.62, .63, .62))):
            for i in range(24): B('steel', (c, .1 + .012 * (i % 2), .17 + i * .1), (w, .01, .047))
    else:
        k = max(2, round(2 * w / 1.1))
        for i in range(k):
            a, b = u0 + 2 * w * i / k, u0 + 2 * w * (i + 1) / k
            with of(lin(np.array((.20, .19, .17)) * r.uniform(.6, 2.2))): B('glass', ((a + b) / 2, .14, 1.35), (w / k, .004, 1.2))
            B('alu', (a + .03, .12, 1.35), (.03, .03, 1.2)); B('alu', ((a + b) / 2, .12, .2), (w / k, .03, .08)); B('alu', ((a + b) / 2, .12, 2.5), (w / k, .03, .05))
            if r.random() < .5: quad(text(['영업중', '카드', '배달', '문의', '예약'][int(r.integers(5))], .5, .2, (.75, .15, .12), (.95, .95, .92)), (a + .2, .13, 1.4), (a + .7, .13, 1.4), (a + .7, .13, 1.6), (a + .2, .13, 1.6))
    h = .92; B('steel', (c, -.12, 2.62 + h / 2), (w + .1, .1, h / 2)); quad(text(name, 2 * w + .2, h, bg, fg), (u0 - .1, -.225, 2.62), (u1 + .1, -.225, 2.62), (u1 + .1, -.225, 2.62 + h), (u0 - .1, -.225, 2.62 + h))
def blade(u, z, s, bg, fg, h=2.2):                     # sign that sticks out from a corner, read from along the street
    with at(u, -.62, z):
        B('steel', (0, 0, h / 2), (.09, .42, h / 2)); t = text(s, .8, h - .06, bg, fg, vertical=True); quad(t, (.095, -.4, .03), (.095, .4, .03), (.095, .4, h - .03), (.095, -.4, h - .03)); quad(t, (-.095, .4, .03), (-.095, -.4, .03), (-.095, -.4, h - .03), (-.095, .4, h - .03))
def cottage(x, y, yaw, W, D, tone, tile, seed=0, h=2.7):
    """One-storey house with a hipped roof of cement tiles."""
    r = np.random.default_rng(seed); e, p = .55, .48; m = D / 2 + e; zr = h + m * p
    with at(x, y, GZ, yaw), of(tone):
        for k, (a, b) in enumerate((((0, 0), (W, 0)), ((W, 0), (W, D)), ((W, D), (0, D)), ((0, D), (0, 0)))):
            L = W if k % 2 == 0 else D; todo = [(u, u + 1.6, .8, 2.1, r, 'alu', True, True, 2) for u in np.arange(1.0, L - 1.8, 3.2)]
            with at(a[0], a[1], 0, (0, 90, 180, 270)[k]):
                side((0, 0), (L, 0), h, [q[:4] for q in todo], ('plaster',)); patch((0, 0, 0), (L, 0, 0), (0, 0, h), .5)
                with of((1, 1, 1)): [window(*q) for q in todo]
        a, b, c, d = (-e, -e, h - .1), (W + e, -e, h - .1), (W + e, D + e, h - .1), (-e, D + e, h - .1); s, t = (m - e, D / 2, zr), (W - m + e, D / 2, zr); q = math.hypot(m, m * p)
        with of(tile):
            for A, Bb, Cc, Dd in ((a, b, t, s), (b, c, t, t), (c, d, s, t), (d, a, s, s)):
                L = np.linalg.norm(np.subtract(Bb, A)); f = lambda v: ((np.asarray(v) - A) @ (np.subtract(Bb, A) / L), 0 if v in (A, Bb) else q); quad('tiles', A, Bb, Cc, Dd, [f(A), f(Bb), f(Cc), f(Dd)]); four(A, Bb, Cc, Dd)
            for u, v in ((a, s), (b, t), (c, t), (d, s), (s, t)): tube('conc', [u, v], .10, 8)
        with of((1, 1, 1)): tube('steel', [(-e, -e, h - .14), (W + e, -e, h - .14)], .06, 6)

# ---------------------------------------------------------------- poles and wires
def pole(x, y, h=12, boxes=True, lamp=None):
    with at(x, y, GZ), card(1.6):
        with of(lin((.60, .59, .56))): tube('flat', [(0, 0, z) for z in np.linspace(0, h, 7)], np.linspace(.19, .11, 7), 16)
        for i in range(6):
            with of(lin((.80, .62, .08) if i % 2 else (.10, .10, .10))): tube('flat', [(0, 0, .5 + i * .22), (0, 0, .72 + i * .22)], .196, 16, caps=False)
        for z, w in ((h - .35, 1.05), (h - 1.5, .8)): B('steel', (0, -.13, z), (w, .04, .04)); [tube('clean', [(u, -.13, z + .04), (u, -.13, z + .1), (u, -.13, z + .14), (u, -.13, z + .2), (u, -.13, z + .26)], [.03, .06, .035, .06, .03], 8) for u in (-w + .08, 0, w - .08)]
        for z in (h - 2.6, h - 2.85, h - 3.1): tube('clean', [(0, -.2, z - .05), (0, -.2, z + .05)], .045, 8)
        if boxes:
            for u in (-.42, .42):
                with of(lin((.52, .55, .54))): tube('flat', [(u, -.32, z) for z in (h - 4.4, h - 4.38, h - 3.6, h - 3.5, h - 3.46)], [.24, .26, .26, .22, .05], 18); tube('clean', [(u, -.32, h - 3.46), (u, -.32, h - 3.2)], .04, 8)
            B('steel', (0, -.2, h - 4.45), (.8, .12, .04)); B('flat', (.0, -.24, 3.4), (.2, .12, .3))
        with of(lin((.12, .12, .12))): B('flat', (.18, -.1, h - 5.2), (.22, .1, .13)); tube('flat', [(.0, -.17, h - 5.6), (.25, -.2, h - 5.9), (0, -.2, h - 6.15), (-.25, -.2, h - 5.9), (0, -.17, h - 5.6)], .025, 6)
        for z in np.arange(2.2, h - 4.6, .45): B('steel', ((-1) ** int(z / .45) * .2, 0, z), (.09, .008, .008))
        if lamp: tube('steel', [(0, 0, 6.6), (0, lamp * .8, 7.3), (0, lamp * 1.7, 7.45)], .03, 8); B('pvc', (0, lamp * 1.95, 7.42), (.12, .3, .05))
def wires(ps, h=12):                                   # three high lines, a rack of low ones, and the black tangle below
    r = np.random.default_rng(3)
    for (x0, y0), (x1, y1) in zip(ps, ps[1:]):
        d = np.array([x1 - x0, y1 - y0]); d = d / np.linalg.norm(d); n = np.array([-d[1], d[0]])
        def run(off, z, s, rad, tone=(.05, .05, .055)): line(sag((x0 + n[0] * off, y0 + n[1] * off, GZ + z), (x1 + n[0] * off, y1 + n[1] * off, GZ + z), s), rad, tone)
        for off in (-.97, 0, .97): run(off, h - .08, .35, .007)
        for off in (-.7, 0, .7): run(off, h - 1.24, .4, .007)
        for z in (h - 2.6, h - 2.85, h - 3.1): run(.2, z, .45, .009)
        for i in range(7): run(.2 + r.uniform(-.05, .05), h - 5.2 - i * .07, r.uniform(.4, .85), r.choice([.008, .012, .017]))
def drop(a, b): line(sag((a[0], a[1], GZ + a[2]), (b[0], b[1], GZ + b[2]), .5), .009)

# ---------------------------------------------------------------- models: trees, vehicles, scans
lib = {}                                               # name: [(mesh, matrix)], shared by all copies
def mesh(name, V, F, mats, fm=None, uv=None, tone=None, smooth=True):
    F = np.asarray(F, 'i4'); me = bpy.data.meshes.new(name); me.vertices.add(len(V)); me.vertices.foreach_set('co', np.asarray(V, 'f4').ravel()); me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.ravel()); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, F.size, F.shape[1], dtype='i4'))
    for m in mats: me.materials.append(m)
    if fm is not None: me.polygons.foreach_set('material_index', np.asarray(fm, 'i4'))
    if uv is not None: me.uv_layers.new(name='UVMap').data.foreach_set('uv', np.asarray(uv, 'f4')[F.ravel()].ravel())
    a = me.attributes.new('tone', 'FLOAT_VECTOR', 'POINT'); a.data.foreach_set('vector', np.broadcast_to(np.ones(3, 'f4') if tone is None else np.asarray(tone, 'f4'), (len(V), 3)).ravel()); me.polygons.foreach_set('use_smooth', np.full(len(F), smooth)); me.update(); return me
def prisms(A, Bb, ra, rb, k):                          # many short round sticks at once
    d = Bb - A; d /= np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-9); x = np.cross(d, np.where(np.abs(d[:, 2:]) < .9, [[0, 0, 1.]], [[1., 0, 0]])); x /= np.linalg.norm(x, axis=1, keepdims=True); y = np.cross(d, x); t = np.arange(k) / k * 2 * math.pi; o = x[:, None] * np.cos(t)[None, :, None] + y[:, None] * np.sin(t)[None, :, None]
    V = np.stack([A[:, None] + o * ra[:, None, None], Bb[:, None] + o * rb[:, None, None]], 1).reshape(-1, 3); i = np.arange(k); q = np.stack([i, (i + 1) % k, (i + 1) % k + k, i + k], 1); return V, (q[None] + np.arange(len(A))[:, None, None] * 2 * k).reshape(-1, 4)
def bare(seed, H=11., spread=1., leaves=0):
    """A leafless tree grown branch by branch: each turns a little at random and bends towards the light."""
    r = np.random.default_rng(seed); seg, tips = [[], []], []; unit = lambda v: v / np.linalg.norm(v)
    def grow(p, d, R0, L, lv):
        k = max(3, int(L / (.55, .4, .28, .16, .12)[lv])); pts, dirs = [p], [d]
        for i in range(k): d = unit(d + r.normal(size=3) * (.07, .16, .2, .24, .26)[lv] + np.array([0, 0, (.05, .07, .06, .03, .0)[lv]])); p = p + d * L / k; pts.append(p); dirs.append(d)
        rad = np.linspace(R0, max(.0028, R0 * (.32, .25, .25, .3, .5)[lv]), k + 1); rad[0] *= 1 + .8 * (lv == 0); [seg[lv > 1].append((*pts[i], *pts[i + 1], rad[i], rad[i + 1])) for i in range(k)]
        if lv == 4: tips.append(p); return
        n = (int(r.integers(9, 13)), int(r.integers(7, 10)), int(r.integers(6, 9)), int(r.integers(4, 6)))[lv]; g = r.uniform(0, 6)
        for j in range(n):
            t = (.34 if lv == 0 else .22) + (.66 if lv == 0 else .78) * (j + r.uniform(.1, .9)) / n; i = min(int(t * k), k - 1); q = pts[i] + (pts[i + 1] - pts[i]) * (t * k - i); a = math.radians(r.uniform(38, 66) if lv == 0 else r.uniform(28, 58)); g += 2.4 + r.uniform(-.4, .4); e = dirs[i + 1]; x = unit(np.cross(e, [0, 0, 1.] if abs(e[2]) < .9 else [1., 0, 0])); y = np.cross(e, x)
            grow(q, unit(e * math.cos(a) + (x * math.cos(g) + y * math.sin(g)) * math.sin(a)), rad[i] * r.uniform(.42, .66), L * (.52 * spread, .55, .52, .5)[lv] * (1.12 - .62 * t) * r.uniform(.75, 1.2), lv + 1)
    grow(np.zeros(3), unit(np.array([r.normal() * .06, r.normal() * .06, 1.])), H * .0135, H * .86, 0); V, F, n = [], [], 0
    for s, k in zip(seg, (9, 3)): s = np.array(s); v, f = prisms(s[:, :3], s[:, 3:6], s[:, 6], s[:, 7], k); V.append(v); F.append(f + n); n += len(v)
    fm = [0] * sum(len(f) for f in F); V, F = np.concatenate(V), np.concatenate(F); tone = np.tile(np.array(lin((.50, .47, .43))), (len(V), 1)) * (1 - .35 * np.clip(V[:, 2:] / H, 0, 1))
    if leaves:                                         # oaks keep their dead leaves through the winter
        c = np.array(tips)[r.integers(0, len(tips), leaves)] + r.normal(size=(leaves, 3)) * .09; a, b = r.normal(size=(2, leaves, 3)); a /= np.linalg.norm(a, axis=1, keepdims=True); b = np.cross(a, b); b /= np.linalg.norm(b, axis=1, keepdims=True); s = r.uniform(.05, .09, (leaves, 1)); q = np.stack([c - a * s, c + b * s * .5, c + a * s, c - b * s * .5], 1).reshape(-1, 3)
        F = np.concatenate([F, np.arange(4 * leaves).reshape(-1, 4) + len(V)]); fm += [1] * leaves; V = np.concatenate([V, q]); tone = np.concatenate([tone, np.repeat(np.array(lin((.50, .39, .28))) * r.uniform(.6, 1.3, (leaves, 1)), 4, 0)])
    return mesh(f'bare{seed}', V, F, [surface('bark'), surface('leaves')], fm, None, tone)
S['leaves'], S['bark'] = (None, 1., (1, 1, 1), .8, 0., .1), (None, 1., (1, 1, 1), .9, 0., .5)

def body(name, st, W, colour, glass, trim=()):
    """A vehicle body lofted through stations along its length: (x, half width, sill, waist, half width of the roof, roof). Panels listed in `glass` become windows."""
    st = np.array(st, float); n = len(st); V = []
    for x, w, z0, zb, wr, zr in st:
        up = zr - zb > .12; h = zb - z0; q = [(0, z0), (w * .8, z0), (w * .97, z0 + .08), (w, z0 + h * .45), (w * .985, zb - .07), (w * .95, zb)] + ([(w * .93, zb + .03), (wr * 1.02, zr - .09), (wr * .9, zr - .02), (0, zr)] if up else [(w * .85, zb + (zr - zb) * .5), (w * .7, zb + (zr - zb) * .8), (w * .5, zr - .005), (0, zr)])
        V += [(x, y, z) for y, z in q]
    k = 10; V = np.array(V); F, M = [], []
    for i in range(n - 1):
        for j in range(k - 1): F.append((i * k + j, (i + 1) * k + j, (i + 1) * k + j + 1, i * k + j + 1)); M.append(1 if (i, j) in glass else 2 if (i, j) in trim or j in (0, 1) else 0)
    m = V * [1, -1, 1]; F2 = [tuple(q + len(V) for q in f[::-1]) for f in F]; F += F2; M += M
    for e in (0, n - 1):
        for j in range(k - 1): a, b, c, d = e * k + j, e * k + j + 1, e * k + j + 1 + len(V), e * k + j + len(V); F.append((a, b, c, d) if e == 0 else (d, c, b, a)); M.append(0)
    me = mesh(name, np.concatenate([V, m]), F, [surface(colour), surface('carglass'), surface('rubber')], M); o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); w = o.modifiers.new('w', 'WELD'); w.merge_threshold = .002; s = o.modifiers.new('s', 'SUBSURF'); s.levels = s.render_levels = 3; dg = bpy.context.evaluated_depsgraph_get(); out = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o); return out
for c, t, r in (('white', (.86, .86, .85), .2), ('silver', (.60, .61, .62), .22), ('black', (.05, .05, .055), .15), ('grey', (.27, .28, .30), .18), ('blue', (.10, .22, .42), .25), ('navy', (.07, .09, .15), .16)): S['car_' + c] = (None, 1., t, r, 0., .16)
def wheels(xs, w, R):
    for x in xs:
        for s in (-1, 1):
            y = s * (w - .10); tube('rubber', [(x, y + s * q, R) for q in (-.10, -.09, .08, .09)], [R * .9, R, R, R * .9], 24); tube('steel', [(x, y + s * q, R) for q in (.06, .085, .095)], [R * .66, R * .64, .03], 20); tube('rubber', [(x, y - s * .02, R + .04), (x, y + s * .112, R + .04)], R * 1.17, 24, caps=True)
            for a in np.arange(5) * 72: a = math.radians(a + 11 * x); B('rubber', (x + math.cos(a) * R * .42, y + s * .098, R + math.sin(a) * R * .42), (.035, .003, .035))
def lamps(x0, x1, w, z, plate=True):                   # rear end at x0, front at x1
    for s in (-1, 1):
        with of(lin((.92, .93, .95))): B('gloss', (x1 - .10, s * w * .74, z), (.10, .17, .07))
        with of(lin((.45, .03, .03))): B('gloss', (x0 + .06, s * w * .78, z + .12), (.07, .14, .09))
    with of(lin((.9, .9, .88))): B('flat', (x1 + .015, 0, z - .22), (.01, .26, .055)); B('flat', (x0 - .005, 0, z - .05), (.01, .26, .055))
    with of((1, 1, 1)): B('rubber', (x1 - .02, 0, z - .03), (.03, w * .42, .07)); B('rubber', (x1 - .03, 0, z - .3), (.05, w * .7, .06))
SEDAN = [(-2.32, .70, .42, .86, .55, .90), (-2.24, .84, .28, .96, .6, 1.0), (-1.75, .90, .24, .98, .62, 1.06), (-1.45, .91, .24, .98, .62, 1.10), (-.78, .915, .22, .96, .60, 1.40), (-.30, .915, .22, .95, .61, 1.455), (-.18, .915, .22, .95, .61, 1.46), (.42, .915, .22, .94, .60, 1.42), (1.20, .91, .24, .93, .66, 1.02), (1.32, .905, .24, .92, .66, 1.0), (2.05, .86, .26, .78, .55, .86), (2.25, .76, .32, .66, .5, .72), (2.32, .62, .4, .6, .4, .64)]
SUV = [(-2.25, .72, .5, .95, .55, 1.0), (-2.2, .88, .34, 1.05, .62, 1.12), (-2.0, .92, .3, 1.08, .66, 1.56), (-1.6, .93, .3, 1.08, .67, 1.66), (-.95, .935, .28, 1.07, .67, 1.70), (-.83, .935, .28, 1.07, .67, 1.70), (-.10, .935, .28, 1.06, .67, 1.70), (.02, .935, .28, 1.06, .67, 1.69), (.55, .935, .28, 1.05, .65, 1.64), (1.18, .93, .3, 1.04, .7, 1.14), (1.32, .925, .3, 1.03, .7, 1.11), (2.05, .88, .32, .92, .6, .99), (2.25, .78, .38, .78, .55, .84), (2.32, .64, .46, .7, .45, .74)]
VAN = [(-2.5, .74, .5, 1.0, .6, 1.05), (-2.45, .92, .34, 1.1, .76, 1.75), (-2.3, .95, .3, 1.12, .78, 1.9), (-1.25, .955, .28, 1.12, .78, 1.93), (-1.12, .955, .28, 1.12, .78, 1.93), (.05, .955, .28, 1.12, .78, 1.92), (.18, .955, .28, 1.12, .78, 1.92), (1.05, .95, .3, 1.10, .76, 1.84), (1.90, .93, .32, 1.06, .74, 1.22), (2.05, .92, .32, 1.04, .7, 1.16), (2.42, .84, .36, .9, .6, .98), (2.52, .7, .46, .8, .5, .84)]
def vehicle(kind, colour):
    name = f'{kind}_{colour}'
    if name in lib: return name
    n = len(P); lib[name] = []
    with of((1, 1, 1), 'lib'), flat_stack():
        if kind == 'truck':                            # one-tonne lorry with drop sides, the workhorse of every market street
            lib[name].append((body(name, [(.95, .84, .42, 1.05, .78, 1.92), (1.02, .86, .36, 1.08, .8, 1.98), (1.25, .865, .34, 1.08, .8, 1.99), (1.85, .865, .34, 1.06, .78, 1.95), (2.22, .85, .34, 1.02, .8, 1.10), (2.36, .82, .36, .95, .7, 1.0), (2.42, .74, .44, .85, .6, .9)], .86, 'car_' + colour, {(2, 6), (3, 7), (3, 8), (3, 6)}), np.eye(4)))
            B('steel', (-.7, 0, .62), (1.62, .3, .07)); B('car_' + colour, (-.7, 0, .78), (1.62, .84, .03))
            for s in (-1, 1): B('car_' + colour, (-.7, s * .84, .98), (1.62, .02, .19))
            B('car_' + colour, (-2.32, 0, .98), (.02, .84, .19)); B('steel', (.9, 0, 1.3), (.02, .8, .5))
            with of(lin((.16, .33, .24))): sheet('flat', lambda a, b: (-2.2 + 2.95 * a, -.82 + 1.64 * b, 1.0 + .42 * (math.sin(math.pi * a) * math.sin(math.pi * b)) ** .45 + .03 * math.sin(a * 23) * math.sin(b * 17)), 24, 14, (3, 1.6))
            wheels((-1.45, 1.55), .86, .31); lamps(-2.33, 2.44, .84, .72)
        else:
            st, glass, w, R, xs = dict(sedan=(SEDAN, {(4, 6), (6, 6), (7, 7), (7, 8), (3, 7), (3, 8)}, .915, .32, (-1.4, 1.42)), suv=(SUV, {(2, 6), (3, 6), (5, 6), (7, 6), (8, 7), (8, 8), (1, 7), (1, 8)}, .935, .35, (-1.35, 1.38)), van=(VAN, {(2, 6), (4, 6), (6, 6), (7, 7), (7, 8), (1, 6)}, .955, .33, (-1.55, 1.55)))[kind]
            lib[name].append((body(name, st, w, 'car_' + colour, glass), np.eye(4))); wheels(xs, w, R); lamps(st[0][0], st[-1][0], w, dict(sedan=.68, suv=.80, van=.82)[kind])
            for s in (-1, 1): B('car_' + colour, (.95 if kind != 'van' else 1.45, s * (w + .09), 1.02), (.06, .09, .055))
    part = [P.pop() for _ in range(len(P) - n)]; lib[name].append((joined(part, name + '_p'), np.eye(4))); return name
@contextmanager
def flat_stack():
    geo.stack.append(np.eye(4))
    try: yield
    finally: geo.stack.pop()
def joined(L, name):
    names = sorted({p[1] for p in L}); at0 = np.cumsum([0] + [len(p[2]) for p in L]); fm = np.concatenate([np.full(len(p[5]), names.index(p[1])) for p in L])
    return mesh(name, np.concatenate([p[2] for p in L]), np.concatenate([p[5] + o for p, o in zip(L, at0)]), [surface(m) for m in names], fm, np.concatenate([p[4] for p in L]), np.concatenate([np.tile(p[6], (len(p[2]), 1)) for p in L]), False)
def scan(name, f, pick=None, fix=None):
    """A downloaded model as shared meshes; its materials get the same air as ours."""
    old = set(bpy.data.objects); mats = set(bpy.data.materials)
    if f.endswith('.blend'):
        with bpy.data.libraries.load(f) as (a, b): b.objects = [pick]
        new = [bpy.data.objects[pick]]
    else: bpy.ops.import_scene.gltf(filepath=f); new = [o for o in bpy.data.objects if o not in old]
    dg = bpy.context.evaluated_depsgraph_get(); out = [(o.data, np.array(fix if fix is not None else np.eye(4)) @ np.array(o.matrix_world if not f.endswith('.blend') else np.eye(4))) for o in new if o.type == 'MESH' and (pick is None or o.name == pick)]
    for m in set(bpy.data.materials) - mats:
        t = day.tree(m); o = next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL' and n.is_active_output); s = o.inputs[0].links[0].from_socket; t.nodes.remove(o); g = Nodes.__new__(Nodes); g.t = t; finish(g, s)
    for o in new:
        if o.name in bpy.data.objects: bpy.data.objects.remove(o)
    lib[name] = out
def place(name, x, y, z, yaw=0, s=1., pic='solid', r=None, reach=0):
    """Puts a model down; with r it becomes an upright cut-out of that radius."""
    M = geo.stack[-1] @ geo_at(x, y, z, yaw, s)
    if r:
        c = M[:3, 3]; q = dict(c=c, r=r); q['pass'] = k = free(c, r); pic = f'c{k}'; V = []
        for me, m in lib[name]: v = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3)[::max(1, len(me.vertices) // 40000)]; A = M @ m; V.append(v @ A[:3, :3].T + A[:3, 3])
        q['V'] = np.concatenate(V); q['tree'] = name[:4] in ('pine', 'bare'); cards.append(q)
    things.append((name, M, pic, reach or (2.2 * r + 2 if r else 0)))

# ---------------------------------------------------------------- the place
R = np.random.default_rng(11)
from scipy import ndimage as nd
def smooth(seed, s): a = nd.gaussian_filter(np.random.default_rng(seed).normal(size=(256, 256)), s, mode='wrap'); return a / a.std()
N1, N2, N3 = smooth(1, 6), smooth(2, 2), smooth(3, 12)
def at_noise(n, x, y, cell): x, y = np.broadcast_arrays(np.asarray(x, float), np.asarray(y, float)); return nd.map_coordinates(n, [y.ravel() / cell, x.ravel() / cell], order=1, mode='grid-wrap').reshape(x.shape)
def slope(x, y): y = np.asarray(y, float); return GZ + 3.25 + .40 * np.maximum(y - 22, 0) - .0012 * np.maximum(y - 40, 0) ** 2 + (.55 * at_noise(N1, x, y, 1.1) + .10 * at_noise(N2, x, y, .5)) * np.clip((y - 22) / 4, 0, 1)
def surface_grid(mat, xs, ys, z, uvs=1.):
    X, Y = np.meshgrid(xs, ys, indexing='ij'); Z = z(X, Y); G = np.stack([X, Y, Z], -1); n = np.cross(np.gradient(G, axis=0), np.gradient(G, axis=1)).reshape(-1, 3); geo.add(mat, G.reshape(-1, 3), n, np.stack([X.ravel(), Y.ravel()], 1) * uvs, geo.grid(len(xs) - 1, len(ys) - 1)); return G
def flat(mat, x0, x1, y0, y1, z=GZ, tone=None, uv=1.):
    with of(tone): quad(mat, (x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z), [(x0 * uv, y0 * uv), (x1 * uv, y0 * uv), (x1 * uv, y1 * uv), (x0 * uv, y1 * uv)])
def leaves(n, where, z=lambda x, y: GZ):               # fallen leaves: single ones, thick where the wind leaves them
    p = where(n * 3); keep = np.clip(at_noise(N2, p[:, 0], p[:, 1], .35) * .5 + .35, .02, 1) > R.random(len(p)); p = p[keep][:n]; m = len(p); a = R.uniform(0, 6.28, m); s = R.uniform(.025, .055, m)[:, None]; tilt = R.normal(size=(m, 2)) * .25; u = np.stack([np.cos(a), np.sin(a), tilt[:, 0]], 1) * s; v = np.stack([-np.sin(a), np.cos(a), tilt[:, 1]], 1) * s * .7; c = np.column_stack([p, np.broadcast_to(z(p[:, 0], p[:, 1]), m) + .012]); V = np.stack([c - u, c + v, c + u, c - v], 1).reshape(-1, 3)
    for tone in ((.46, .37, .27), (.57, .47, .32), (.34, .27, .21)):
        q = R.random(m) < .34; i = np.flatnonzero(q); W = V.reshape(-1, 4, 3)[i].reshape(-1, 3)
        with of(lin(tone)): geo.add('leaves', W, np.tile([0, 0, 1.], (len(W), 1)), np.zeros((len(W), 2)), (np.array([[0, 1, 2], [0, 2, 3]])[None] + np.arange(len(i))[:, None, None] * 4).reshape(-1, 3))
def weeds(pts, h=.35, z=lambda x, y: GZ):
    k = 16; A = np.repeat(np.column_stack([pts, z(pts[:, 0], pts[:, 1]) * np.ones(len(pts))]), k, 0) + np.column_stack([R.normal(size=(len(pts) * k, 2)) * .05, np.zeros(len(pts) * k)]); d = np.column_stack([R.normal(size=(len(A), 2)) * .5, np.ones(len(A))]); L = h * R.uniform(.4, 1.3, len(A))[:, None]; V, F = prisms(A, A + d * L, np.full(len(A), .004), np.full(len(A), .001), 3)
    with of(lin((.58, .50, .33))): geo.add('leaves', V, V * 0 + [0, 0, 1], V[:, :2], np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]]))
def block_wall(a, b, h, mat='plaster', tone=(.8, .79, .75), z=GZ, k=1.):
    a, b = np.asarray(a, float), np.asarray(b, float); L = np.linalg.norm(b - a); ang = math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))
    with at(a[0], a[1], z, ang), of(lin(tone)):
        B(mat, (L / 2, .1, h / 2), (L / 2, .1, h / 2)); B('conc', (L / 2, .1, h + .03), (L / 2, .13, .03))
        for u0 in np.arange(0, L, 12.):
            u1 = min(L, u0 + 12); patch((u0, 0, 0), (u1 - u0, 0, 0), (0, 0, h + .06), .5, k); patch((u1, .2, 0), (u0 - u1, 0, 0), (0, 0, h + .06), .5, k); patch((u0, -.03, h + .06), (u1 - u0, 0, 0), (0, .26, 0), .3, k)
def bags(n):
    for i in range(n):
        with at(R.uniform(-1, 1), R.uniform(-.5, .5), 0, R.uniform(0, 360)), of(lin([(.09, .09, .10), (.75, .74, .70), (.16, .25, .45), (.09, .09, .10)][int(R.integers(4))])): s = R.uniform(.22, .36); tube('gloss', [(R.normal() * .02, R.normal() * .02, z * s) for z in (0, .1, .6, 1.1, 1.5, 1.65, 1.7, 1.85)], np.array([.2, .8, 1.05, .9, .4, .12, .1, .22]) * s, 14)

def neighbourhood():
    # --- south: the hospital's own yard, a wall, a street, then rows of houses
    flat('asphalt', -6, 31, -17, -.2); flat('asphalt', -90, 90, -60, -17, GZ - .01, (.9, .9, .92)); flat('conc', -6, 31, 16.2, 22.2, GZ, (.72, .71, .68)); flat('asphalt', 31, 90, -17, 40, GZ - .01, (.95, .94, .95)); flat('conc', -90, -6, -17, 40, GZ - .01, (.7, .7, .68)); flat('dirt', -600, 600, -600, 400, GZ - .3, (.6, .58, .55))
    for x in np.arange(-3.5, 1.6, 2.6): flat('flat', x - .06, x + .06, -16.5, -11.6, GZ + .004, lin((.66, .66, .62)))
    for x in np.arange(11.5, 30.2, 2.6): flat('flat', x - .06, x + .06, -16.5, -11.6, GZ + .004, lin((.66, .66, .62)))
    flat('flat', -90, 90, -21.0, -20.88, GZ - .004, lin((.75, .58, .16))); flat('flat', -90, 90, -24.55, -24.45, GZ - .004, lin((.7, .7, .67)))
    for x0 in np.arange(-6, 31, 12.4): patch((x0, -17, GZ), (12.4, 0, 0), (0, 9, 0), 2.6, .62); patch((x0, -8, GZ), (12.4, 0, 0), (0, 7.8, 0), 2.6, .62)
    for x0 in np.arange(-60, 80, 20): patch((x0, -27, GZ), (20, 0, 0), (0, 10, 0), 2.6, .8)
    for x0 in np.arange(-70, 90, 20):
        for y0 in (-78, -61, -44): patch((x0, y0, GZ - .06), (20, 0, 0), (0, 17, 0), .5, .4)
    for x0 in (-66, -46, -26, 31, 51, 71):
        for y0 in (-18, 0, 18): patch((x0, y0, GZ - .06), (20, 0, 0), (0, 18, 0), .5, .45)
    block_wall((-6, -17), (2.6, -17), 1.8, tone=(.66, .66, .65)); block_wall((9.4, -17), (31, -17), 1.8, tone=(.66, .66, .65)); block_wall((-6, 22), (-6, -17), 1.9, 'block', (.95, .95, .92)); block_wall((31, -17), (31, 16), 1.6, tone=(.74, .76, .74))
    with of(lin((.30, .38, .36))):                     # the gate, chained
        for u in np.arange(2.7, 9.4, .16): B('flat', (u, -17.1, GZ + .95), (.015, .015, .85))
        for z in (.12, .95, 1.78): B('flat', (6, -17.1, GZ + z), (3.4, .025, .03))
        for u in (2.7, 6, 9.3): B('flat', (u, -17.1, GZ + .95), (.05, .05, .95))
    quad(text('출입금지', 1.5, .8, (.90, .88, .82), (.72, .10, .08), small='관계자 외 출입을 금합니다'), (5.3, -17.06, GZ + .75), (3.8, -17.06, GZ + .75), (3.8, -17.06, GZ + 1.55), (5.3, -17.06, GZ + 1.55)); patch((9.4, -17.0, GZ), (-6.8, 0, 0), (0, 0, 1.85), .5)
    edge = lambda n: np.concatenate([np.column_stack([R.uniform(-6, 31, n // 2), -17 + np.abs(R.normal(size=n // 2)) * .7]), np.column_stack([R.uniform(-6, 31, n // 4), -.3 - np.abs(R.normal(size=n // 4)) * 1.1]), np.column_stack([R.uniform(-6, 31, n // 4), R.uniform(-17, -.3, n // 4)])]); leaves(16000, edge)
    weeds(np.concatenate([np.column_stack([R.uniform(-6, 31, 90), -16.95 + np.abs(R.normal(size=90)) * .15]), np.column_stack([R.uniform(-6, 31, 60), R.uniform(-16, -2, 60)])]))
    with at(24.5, -15.2, GZ, 14): bags(9)
    with at(22.3, -15.9, GZ, -8), of(lin((.72, .68, .60))): B('flat', (0, 0, .12), (.95, .45, .11)); B('flat', (.1, .15, .34), (.93, .46, .10))
    with at(27.2, -14.6, GZ, 32), of(lin((.42, .33, .24))): [B('flat', (0, (i - 2) * .2, .13), (.55, .07, .012)) for i in range(5)]; [B('flat', (x, 0, .06), (.05, .5, .05)) for x in (-.45, 0, .45)]
    place('sheet_car', 15.4, -13.9, GZ, 4, pic='car'); place('dark_car', 20.9, -13.6, GZ, 183, pic='car')
    tones = [lin(t) for t in ((1.0, .98, .96), (.86, .80, .76), (1.08, 1.0, .94), (.80, .72, .66), (.95, .88, .80))]
    Y = lambda t, b=(.12, .12, .13): (t, b)
    house(-23.5, -25.6, 180, 11.5, 10, 3, 'brick', tones[0], seed=2)
    house(-10.6, -25.2, 180, 11.4, 9.5, 2, 'plaster', lin((.86, .83, .76)), 'alu', False, 'green', seed=5)
    house(4.4, -25.4, 180, 13.2, 11, 3, 'stone', lin((.90, .89, .85)), 'alu', False, 'grey', seed=8, plain=(0,), plans={0: [('room', .7), ('living', 3.2), ('stair', 6.4), ('living', 8.1), ('room', 11.1)]},
          shops=[(.4, 4.4, '은하세탁소', (.93, .92, .88), (.10, .22, .50), 'glass'), (4.9, 8.2, '대성전기', (.86, .70, .12), (.12, .12, .13), 'glass'), (8.7, 12.8, '우리분식', (.72, .13, .10), (.96, .94, .88), 'shut')])
    with at(4.4, -25.4, GZ, 180):
        for z, s, bg, fg, u0, u1 in ((5.55, '당구장', (.12, .36, .24), (.96, .95, .90), 3.0, 6.1), (5.5, '미소헤어', (.93, .93, .91), (.62, .12, .30), 7.9, 11.0), (8.5, '태권도', (.92, .92, .90), (.12, .20, .52), 3.0, 6.1), (8.45, '피아노 학원', (.95, .88, .55), (.35, .20, .12), 7.9, 11.4)): B('steel', ((u0 + u1) / 2, -.1, z + .4), ((u1 - u0) / 2, .09, .4)); quad(text(s, u1 - u0, .8, bg, fg), (u0, -.195, z), (u1, -.195, z), (u1, -.195, z + .8), (u0, -.195, z + .8))
        blade(13.2, 3.7, '당구장', (.12, .36, .24), (.96, .95, .90)); blade(13.2, 6.3, '태권도', (.92, .92, .90), (.12, .20, .52))
    house(16.6, -25.0, 180, 10.6, 9.5, 2, 'brick', tones[2], 'alu', True, 'green', seed=13, busy=1.4, shops=[(.5, 4.6, '삼거리슈퍼', (.16, .36, .66), (.96, .96, .94), 'glass'), (6.0, 9.8, '동네철물', (.92, .91, .87), (.70, .12, .10), 'shut')])
    house(30.4, -25.8, 180, 12.6, 10.5, 4, 'brick', tones[1], seed=17)
    cottage(42.6, -26.5, 180, 10.4, 8.5, lin((.84, .80, .70)), lin((.42, .62, .80)), seed=3); house(56.2, -25.6, 180, 12, 10, 3, 'brick', tones[3], seed=21); house(70, -25.4, 180, 12, 10, 4, 'plaster', lin((.88, .87, .84)), seed=22)
    cottage(-36.5, -26.3, 180, 10.2, 8.6, lin((.80, .78, .72)), lin((.86, .46, .30)), seed=4); house(-49, -25.6, 180, 12, 10, 3, 'brick', tones[4], seed=23)
    row = R.uniform(-1, 1, 40)
    for i, (x1, n, m, t) in enumerate(((-31, 3, 'brick', 1), (-17.5, 4, 'plaster', 2), (-4.5, 3, 'brick', 0), (8.6, 4, 'brick', 3), (22.4, 3, 'plaster', 0), (35.6, 3, 'brick', 4), (49, 4, 'brick', 1), (63, 3, 'plaster', 2))): house(x1, -40.5 + row[i], 180, 11.6 + row[i + 8], 10, n, m, tones[t] if m == 'brick' else lin(((.90, .86, .76), (.80, .82, .82), (.88, .88, .86))[t % 3]), 'pvc' if i % 2 else 'alu', i % 3 != 2, 'green' if i % 3 else 'grey', seed=30 + i, busy=.9)
    for i, (x1, n, m, t) in enumerate(((-24, 4, 'brick', 2), (-10, 3, 'brick', 1), (3, 5, 'plaster', 1), (17, 4, 'brick', 4), (31, 4, 'plaster', 0), (45, 5, 'brick', 0))): house(x1, -56 + row[i + 16], 180, 12 + row[i + 20], 10, n, m, tones[t] if m == 'brick' else lin((.86, .85, .80)), seed=50 + i, busy=.7)
    ps = [(-44, -18.3), (-14, -18.4), (13.4, -18.2), (41, -18.4), (68, -18.4)]
    for k, p in enumerate(ps): pole(*p, boxes=k in (0, 2, 3), lamp=(-1 if k % 2 else None))
    wires(ps); drop((13.4, -18.2, 9.2), (6, -25.4, 8.4)); drop((13.4, -18.2, 9.1), (14.5, -25, 5.8)); drop((13.4, -18.2, 9.0), (22, -25.8, 8.3)); drop((13.4, -18.2, 8.0), (18.5, -.3, 9.4)); drop((-14, -18.4, 9.1), (-14, -25.2, 5.7)); drop((-14, -18.4, 9), (-6, -25.4, 8)); drop((41, -18.4, 9), (37, -26.5, 3)); drop((41, -18.4, 9.1), (28, -25.8, 9.6))
    for x, kind, c, yaw in ((-21, 'suv', 'white', 0), (-3.8, 'truck', 'blue', 180), (4.6, 'sedan', 'silver', 180), (17.8, 'sedan', 'white', 180), (23.3, 'van', 'grey', 180), (33.4, 'suv', 'black', 180), (39.8, 'sedan', 'navy', 180)): place(vehicle(kind, c), x, -23.45 + R.uniform(-.1, .1), GZ, yaw + R.uniform(-1.5, 1.5), r=2.7, reach=9)
    # --- west: lower roofs, seen from above through the corridor window
    house(-8.2, 4.4, 90, 10.6, 9.4, 2, 'brick', tones[1], 'alu', False, 'green', seed=61, busy=1.5); cottage(-8.6, -9.4, 90, 10.5, 8.4, lin((.86, .83, .74)), lin((.55, .55, .56)), seed=62); house(-9, 17, 90, 9.6, 9, 2, 'plaster', lin((.82, .84, .82)), 'pvc', False, 'grey', seed=63)
    cottage(-21.5, 3.4, 90, 10.8, 8.6, lin((.80, .76, .68)), lin((.45, .66, .60)), seed=64); house(-22, -9.5, 90, 10.8, 9.6, 3, 'brick', tones[0], seed=65); house(-22, 15.8, 90, 11, 9.8, 3, 'brick', tones[4], seed=66)
    for i, (y0, n, m) in enumerate(((-22, 4, 'plaster'), (-8, 3, 'brick'), (5.5, 4, 'brick'), (19.5, 3, 'plaster'))): house(-37 + row[i], y0, 90, 11.8, 10, n, m, tones[i] if m == 'brick' else lin((.87, .84, .77)), seed=70 + i, busy=.8)
    # --- east: a side road that runs uphill beside the wall, with more houses
    house(39, 9.5, 270, 11.4, 9.6, 3, 'brick', tones[2], 'alu', True, 'green', seed=81, shops=[(.6, 5.0, '한마음약국', (.94, .94, .92), (.10, .45, .25), 'glass'), (5.9, 10.6, '부동산', (.20, .30, .60), (.96, .95, .90), 'glass')]); house(39, 22.6, 270, 11, 9.6, 2, 'plaster', lin((.85, .80, .70)), 'alu', False, 'green', seed=82, busy=1.5); house(39, -3.5, 270, 11.2, 9.6, 4, 'stone', lin((.86, .86, .83)), 'pvc', False, 'grey', seed=83)
    for i, (y1, n, m) in enumerate(((-8, 3, 'brick'), (6, 4, 'plaster'), (20, 3, 'brick'), (34, 3, 'plaster'))): house(53 + row[i], y1, 270, 11.8, 10, n, m, tones[i] if m == 'brick' else lin((.86, .86, .82)), seed=90 + i, busy=.8)
    qs = [(31.9, -18.4), (32.0, 15.5), (32.0, 41)]; pole(*qs[1], boxes=True); wires([(41, -18.4), qs[1], qs[2]])
    for y0 in (-17, 3): patch((31, y0, GZ), (8, 0, 0), (0, 20, 0), 2.6, .8)
    for y, kind, c in ((-9.5, 'sedan', 'grey'), (3.2, 'van', 'black'), (13.6, 'suv', 'navy')): place(vehicle(kind, c), 37.9, y, GZ, 90 + R.uniform(-1, 1), r=2.7, reach=9)
    # --- north: a lane, a retaining wall and the wooded hill behind the hospital, in the shade of the building at its foot
    with of(lin((.86, .85, .80))):
        B('conc', (12.5, 22.3, GZ + 1.5), (60, .3, 1.75))
        for x in np.arange(-44, 70, 3.): B('rubber', (x, 21.995, GZ + 1.6), (.012, .006, 1.6))
        for x in np.arange(-43, 70, 3.):
            for z in (.7, 1.9): tube('rubber', [(x + .2, 21.9, GZ + z), (x + .2, 22.1, GZ + z)], .045, 10); B('grey', (x + .2, 21.993, GZ + z / 2 - .02), (.07 + .03 * math.sin(x), .004, z / 2 - .04))
        B('conc', (12.5, 22.25, GZ + 3.3), (60, .38, .07))
    for x0 in np.arange(-20, 50, 10.): patch((x0, 21.99, GZ), (10, 0, 0), (0, 0, 3.37), .5, .75); patch((x0, 21.87, GZ + 3.37), (10, 0, 0), (0, .76, 0), .4, .8)
    for x0 in np.arange(-6, 31, 12.4): patch((x0, 16.2, GZ), (12.4, 0, 0), (0, 5.8, 0), 1.2, .5)
    for z in (.45, .95): line([(x, 22.5, GZ + 3.35 + z) for x in (-40, 70)], .024, (.30, .36, .32))
    for x in np.arange(-39, 70, 2.): line([(x, 22.5, GZ + 3.3), (x, 22.5, GZ + 4.32)], .024, (.30, .36, .32))
    surface_grid('leaf', np.arange(-60, 90.1, .35), np.arange(22.5, 110, .35), slope); xs, ys = np.linspace(-45, 75, 41), np.array([22.6, 24, 26, 28, 30.5, 33, 36, 39.5, 43.5, 48, 54, 61, 70, 82, 100]); X, Yg = np.meshgrid(xs, ys, indexing='ij'); G = np.stack([X, Yg, slope(X, Yg)], -1)
    for i in range(0, 40, 10):
        for j0, j1, k in ((0, 5, .62), (5, 9, .75), (9, 14, .8)): patches.append(dict(G=G[i:i + 11, j0:j1 + 1], m=1.6, k=k))
    hill = lambda n: np.column_stack([R.uniform(-25, 55, n), 22.7 + np.abs(R.normal(size=n)) * 6]); leaves(26000, hill, slope); weeds(hill(260), .4, slope)
    for i in range(26): x, y = R.uniform(-25, 55), 23.5 + abs(R.normal()) * 11; s = R.uniform(.25, .8); geo.chunk('conc', (x, y, float(slope(x, y)) + s * .1), np.array([s, s * R.uniform(.6, 1), s * .6]), 100 + i)
    for i in range(60): x, y = R.uniform(-25, 55), 23.2 + abs(R.normal()) * 9; place('branch', x, y, float(slope(x, y)) + .02, R.uniform(0, 360), R.uniform(.8, 1.8))
    pts = []
    for _ in range(9000):
        x, y = R.uniform(-58, 86), 24.2 + 84 * R.random() ** 1.5; d = 2.7 + (y - 24) * .03
        if all((x - a) ** 2 + (y - b) ** 2 > d * d for a, b in pts): pts.append((x, y))
    trees = sorted(pts, key=lambda q: q[1]); log('trees', len(trees))
    for x, y in trees:
        pine = at_noise(N3, x, y, 1.3) + R.normal() * .5 > .55; near = y < 47 and -24 < x < 54; z = float(slope(x, y)) - .16; name = f'pine{int(R.integers(3))}' if pine else f'bare{int(R.integers(7))}'; s = R.uniform(.62, .9) if pine else R.uniform(.8, 1.25)
        if near: place(name, x, y, z, R.uniform(0, 360), s, r=3.4 if pine else 3.)
        else: place(name, x, y, z, R.uniform(0, 360), s, 'wood')
    for i in range(34): x, y = R.uniform(-22, 52), 23.3 + abs(R.normal()) * 7; place('shrub', x, y, float(slope(x, y)) - .02, R.uniform(0, 360), R.uniform(2.2, 4.2))

def middle():                                          # simpler houses out to the tower blocks
    r = np.random.default_rng(77); taken = []
    for _ in range(2600):
        a = r.uniform(math.radians(158), math.radians(385)); d = 74 + 190 * r.random() ** .8; x, y = EYE[0] + d * math.cos(a), EYE[1] + d * math.sin(a)
        if any((x - u) ** 2 + (y - v) ** 2 < 15 ** 2 for u, v in taken): continue
        taken.append((x, y)); w, dp, f = r.uniform(9, 14), r.uniform(9, 12), int(r.choice([2, 3, 3, 4, 4, 5])); H = f * FH + r.uniform(.8, 1.3); t = [(.50, .30, .25), (.56, .36, .29), (.45, .28, .24), (.82, .79, .71), (.72, .72, .70), (.86, .85, .82), (.62, .55, .47)][int(r.integers(7))]
        with at(x, y, GZ, r.choice([0, 90]) + r.normal() * 5):
            with of(lin(np.array(t) * r.uniform(.85, 1.1))): B('flat', (0, 0, H / 2), (w / 2, dp / 2, H / 2)); q = (r.uniform(-w / 4, w / 4), r.uniform(-dp / 4, dp / 4)); B('flat', (*q, H + 1.1), (1.6, 1.7, 1.2))
            with of(lin([(.30, .48, .38), (.52, .52, .50), (.28, .45, .36)][int(r.integers(3))])): B('flat', (0, 0, H + .01), (w / 2 - .2, dp / 2 - .2, .01))
            if r.random() < .6:
                with of(lin([(.80, .66, .24), (.22, .38, .58), (.68, .68, .67)][int(r.integers(3))])): tube('clean', [(*q, H + 2.4), (*q, H + 3.9), (*q, H + 4.2)], [.65, .65, .3], 12)
            for yaw, L, e in ((0, w, dp / 2), (90, dp, w / 2), (180, w, dp / 2), (270, dp, w / 2)):
                with at(yaw=yaw):
                    k = int(L // 2.9)
                    for i in range(k):
                        for j in range(f):
                            u, z, ww, hh = -L / 2 + L * (i + .5) / k, j * FH + 1.7, r.choice([.45, .8, 1.0]), r.choice([.4, .7]); B('pvc', (u, -e - .02, z), (ww + .06, .03, hh + .06))
                            with of(lin(np.array((.16, .18, .20)) * r.uniform(.6, 2.4))): B('glass', (u, -e - .055, z), (ww, .006, hh))
    with at(-22, -96, GZ):                             # a church: brick, a needle spire and a red cross
        with of(lin((.52, .32, .27))): B('flat', (0, 0, 6), (7, 11, 6)); B('flat', (0, 12, 9), (2.4, 2.4, 9))
        with of(lin((.45, .47, .50))): tube('clean', [(0, 12, 18), (0, 12, 18.1), (0, 12, 29)], [3.2, 2.9, .12], 4)
        with of(lin((.80, .08, .07))): B('clean', (0, 12, 31), (.16, .16, 2.0)); B('clean', (0, 12, 31.6), (1.0, .16, .16))
def tower(x, y, yaw, units, floors, no, stripe):       # flats of the nineties: slabs with a number on the gable
    F, w, D = 2.75, 9.6, 11.; W, H = units * w, floors * F + 1.2; r = np.random.default_rng(no)
    with at(x, y, GZ, yaw):
        with of(lin((.84, .82, .77))): B('flat', (0, 0, H / 2), (W / 2, D / 2, H / 2)); [B('flat', (-W / 2 + w * (i + .5), 0, H + 1.6), (2.3, 3., 1.7)) for i in range(0, units, 2)]
        with of(lin(stripe)):
            for i in range(units + 1): B('flat', (-W / 2 + w * i, -D / 2 - .5, H / 2), (.16, .55, H / 2)); B('flat', (-W / 2 + w * i, D / 2 + .1, H / 2), (.5, .12, H / 2))
        for f in range(floors):
            z = f * F + 1.0; v = r.uniform(.6, 1.5, (units, 5))
            with of(lin((.80, .79, .76))): B('flat', (0, -D / 2 - .45, z - .35), (W / 2, .5, .55))
            for i in range(units):
                x0 = -W / 2 + w * i
                for j in range(4):
                    with of(lin(np.array((.20, .23, .27)) * v[i, j])): B('glass', (x0 + w * (j + .5) / 4, -D / 2 - .8, z + .85), (w / 8 - .05, .02, .68))
                for u, hw, hh in ((1.6, .75, .6), (4.8, .5, .7), (8.0, .75, .6)):
                    with of(lin(np.array((.15, .17, .20)) * v[i, 4])): B('glass', (x0 + u, D / 2 + .02, z + .55), (hw, .02, hh))
        t = text(str(no), 6, 5, (.80, .78, .73), stripe, 'NanumGothic-ExtraBold', 24)
        for s in (-1, 1): a, z = s * (W / 2 + .03), H - 9; q = [(a, -3 * s, z), (a, 3 * s, z), (a, 3 * s, z + 5), (a, -3 * s, z + 5)]; quad(t, *q)
def distance():                                        # tower blocks, then hills one behind the other
    for x, y, yaw, u, f, no, s in ((-150, -205, 12, 6, 17, 101, (.40, .46, .52)), (-84, -236, 8, 5, 20, 102, (.40, .46, .52)), (-30, -262, 4, 6, 20, 103, (.40, .46, .52)), (52, -240, -6, 6, 18, 201, (.62, .38, .28)), (112, -214, -10, 5, 18, 202, (.62, .38, .28)), (172, -190, -14, 6, 15, 203, (.62, .38, .28)), (-226, -96, 60, 5, 15, 105, (.40, .46, .52)), (-252, -30, 78, 6, 15, 106, (.40, .46, .52)), (-246, 44, 96, 5, 18, 107, (.40, .46, .52)), (262, -60, -80, 6, 20, 204, (.45, .50, .45)), (270, 18, -92, 5, 20, 205, (.45, .50, .45)), (250, 86, -100, 5, 17, 206, (.45, .50, .45)), (20, -360, 0, 6, 25, 301, (.35, .40, .55)), (100, -372, 0, 6, 25, 302, (.35, .40, .55)), (-70, -380, 6, 6, 23, 303, (.35, .40, .55))): tower(x, y, yaw, u, f, no, s)
    a, d = np.radians(np.linspace(0, 360, 1441)), 420 * (3200 / 420) ** np.linspace(0, 1, 120); A, Dd = np.meshgrid(a, d, indexing='ij'); X, Yy = Dd * np.cos(A), Dd * np.sin(A); ridge = lambda n, c: 1 - np.abs(np.clip(at_noise(n, X, Yy, c), -2, 2)) / 1.6
    h = np.clip((Dd - 430) / 900, 0, 1) ** 1.2 * (70 + 60 * ridge(N3, 34.) + 85 * np.maximum(0, at_noise(N1, X, Yy, 95.)) + 36 * ridge(N1, 22.)) + np.clip((Dd - 1500) / 1500, 0, 1) * 150 * np.maximum(0, .5 + at_noise(N3, X, Yy, 75.)) + 3.2 * at_noise(N2, X, Yy, 3.) * np.clip((Dd - 430) / 300, 0, 1); V = np.stack([X + EYE[0], Yy + EYE[1], GZ - 1 + h], -1); n = np.cross(np.gradient(V, axis=0), np.gradient(V, axis=1)); n *= np.sign(n[..., 2:])
    with of(lin((.40, .36, .29))): geo.add('hill', V.reshape(-1, 3), n.reshape(-1, 3), np.stack([X.ravel(), Yy.ravel()], 1), geo.grid(1440, 119)[:, ::-1])
S['hill'] = ('leaves_forest_ground', 21., (1.5, 1.55, 1.35), .95, 0., .8)

# ---------------------------------------------------------------- the scene
scan('ac', f'{SRC}/m/exterior_aircon_unit/exterior_aircon_unit.gltf', 'exterior_aircon_unit', geo_at(.5, 0, 0)); scan('ac_old', f'{SRC}/m/exterior_aircon_unit/exterior_aircon_unit.gltf', 'exterior_aircon_unit_rusted', geo_at(-.5, 0, 0)); scan('branch', f'{SRC}/m/dry_branches_medium_01/dry_branches_medium_01.gltf'); scan('shrub', f'{SRC}/m/shrub_04/shrub_04.gltf')
for i in range(3): scan(f'pine{i}', f'{SRC}/b/pine/pine.blend', f'pine_tree_01_{'abc'[i]}_LOD1')
for i in range(7): lib[f'bare{i}'] = [(bare(200 + i, (11, 9, 12, 8, 13, 10, 7)[i], (1, 1.15, .9, 1.2, .85, 1, 1.2)[i], (0, 700, 0, 0, 0, 1300, 0)[i]), np.eye(4))]
scan('sheet_car', f'{SRC}/m/car_sheet.glb', None, geo_at(0, 0, 0, 40)); scan('dark_car', f'{SRC}/m/covered_car/covered_car.gltf', None, geo_at(0, 0, 0, 90)); log('models', {k: sum(len(m.polygons) for m, _ in v) for k, v in lib.items()})
neighbourhood(); log('near', len(P), 'parts', len(patches), 'surfaces', len(cards), 'cut-outs')
with of(pic='mid'): middle()
with of(pic='far'): distance()
with of(lin((.80, .76, .66)), 'none'):                 # the hospital itself: seen only as shadow and as a reflection in other people's windows
    B('flat', (14, 8, GZ + 7), (14.3, 8.3, 7)); [B('glass', (14, -.32, GZ + z), (13, .03, .8)) for z in (2, 5.4, 9, 12.4)]
objs = {}
for pic in sorted({p[7] for p in P}): o = bpy.data.objects.new(pic, joined([p for p in P if p[7] == pic], pic)); sc.collection.objects.link(o); o['reach'] = 7. if pic[0] == 'c' and pic != 'car' else 0.; objs.setdefault(pic, []).append(o)
for name, M, pic, reach in things:
    for me, m in lib[name]: o = bpy.data.objects.new(name, me); o.matrix_world = Matrix((M @ m).tolist()); o['reach'] = float(reach); sc.collection.objects.link(o); objs.setdefault(pic, []).append(o)
for o in objs['none']: o.visible_camera = False
sky = day.picture(SKY); day.light(sc, sky); r = sc.render; r.engine = 'CYCLES'; c = sc.cycles; c.max_bounces = 5; c.diffuse_bounces = 3; c.glossy_bounces = 3; c.transparent_max_bounces = 64; c.sample_clamp_indirect = 8; c.use_denoising = True; r.threads_mode = 'FIXED'; r.threads = 4; r.use_persistent_data = True; r.film_transparent = True; sc.view_settings.view_transform = 'Raw'; r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_depth = '16'; r.image_settings.color_mode = 'RGBA'
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.clip_end = 60000; log('scene', {k: len(v) for k, v in objs.items()})
def take(f):
    if sys.argv[-1] != 'resume' or not os.path.exists(f): r.filepath = f; bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(f); im.colorspace_settings.name = 'Non-Color'; w, h = im.size; a = np.empty(w * h * 4, 'f4'); im.pixels.foreach_get(a); bpy.data.images.remove(im); return a.reshape(h, w, 4)[::-1]

if MODE == 'look':                                     # ordinary pictures from given places, to judge the model
    for pts, rad, tone in ribbons:
        with of(tone, 'wire'): tube('flat', pts, rad, 5, caps=False)
    w = [p for p in P if p[7] == 'wire']; sc.collection.objects.link(bpy.data.objects.new('wires', joined(w, 'wires'))) if w else None
    for o in sum(objs.values(), []): o['reach'] = 0.
    c.samples = 28; r.resolution_x, r.resolution_y = 1120, 630; r.film_transparent = False
    for i, v in enumerate(sys.argv[6].split(';')):
        x, y, z, yaw, pitch, *f = map(float, v.split(',')); cam.location = x, y, z; cam.rotation_euler = math.radians(90 + pitch), 0, math.radians(yaw); cam.data.angle = math.radians(f[0] if f else 75); a = take(f'{TMP}/look{i}.exr')[..., :3]; a = a * 1.1; a = a / (1 + a.max(-1, keepdims=True) * .55) * 1.25; Image.fromarray((np.clip(a, 0, 1) ** (1 / 2.2) * 255).astype('u1')).save(f'{TMP}/look{i}.jpg', quality=92); log('look', i)
    sys.exit()

# ---------------------------------------------------------------- flattening: each shape gets the picture it shows from the window that sees it best
SEE = [((a + b) / 2, .7, 1.55) for a, b in level.WIN_S], [((a + b) / 2, 15.3, 1.55) for a, b in level.WIN_N], [(.7, 7.9, 1.55)], [(27.3, 7.9, 1.55)]; EYES = np.concatenate(SEE); OUT = np.repeat([[0, -1], [0, 1], [-1, 0], [1, 0]], [len(q) for q in SEE], 0); PX = 1146 * dict(draft=.4, final=.75).get(MODE, 1.)
def best(c, n=None):                                   # the window from which a spot looks largest, None if no window shows it
    d = EYES - c; l = np.linalg.norm(d, axis=1); s = np.where(((c[None, :2] - EYES[:, :2]) * OUT).sum(1) > .9, 1 / l ** 2, 0) * (1 if n is None else np.maximum(d @ n / l - .02, 0)); return EYES[s.argmax()] if s.max() > 0 else None
def tris(nu, nv): return geo.grid(nu, nv)
items = []                                             # P: points, t: places in the picture 0..1, F: triangles, eye, m: start of the rays, size in pixels, pic, sheet
def add_patch(G, m, k, pic='solid', eye=None, sheet=0, size=None, tree=False):
    nu, nv = G.shape[0] - 1, G.shape[1] - 1; c = G.reshape(-1, 3).mean(0); u, v = G[-1].mean(0) - G[0].mean(0), G[:, -1].mean(0) - G[:, 0].mean(0); n = np.cross(u, v); n /= np.linalg.norm(n); eye = best(c, n) if eye is None else eye
    if eye is None: return
    d = c - eye; l = np.linalg.norm(d); f = lambda e: np.linalg.norm(e) * PX * k / l * max(.3, math.sqrt(max(0, 1 - ((e / np.linalg.norm(e)) @ d / l) ** 2))); T = np.stack(np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1), indexing='ij'), -1).reshape(-1, 2)
    items.append(dict(P=G.reshape(-1, 3), t=T, F=tris(nu, nv), eye=np.broadcast_to(eye, (len(T), 3)), m=m, size=size or (max(4, round(f(u))), max(4, round(f(v)))), pic=pic, sheet=sheet, far=l, tree=tree, high=np.linalg.norm(v)))
for p in patches: add_patch(p['G'], p['m'], p['k'])
for q in cards:                                        # upright, turned to its window, at the near edge of small things and through the trunk of trees
    e = best(q['c'])
    if e is None: continue
    n = np.append(e[:2] - q['c'][:2], 0); n /= np.linalg.norm(n); a = (q['V'] - q['c']) @ n; o = q['c'] + n * (0 if q['r'] > 2.8 else min(a.max(), q['r'] * 1.2)); du = np.array([-n[1], n[0], 0]); d = q['V'] - e; h = e + d * (((o - e) @ n) / (d @ n))[:, None]; x, z = (h - o) @ du, h[:, 2]; x0, x1, z0, z1 = x.min() - .04, x.max() + .04, z.min() - .03, z.max() + .04; A = np.array([*(o + du * x0)[:2], z0]); add_patch(np.array([[A, A + [0, 0, z1 - z0]], [A + du * (x1 - x0), A + du * (x1 - x0) + [0, 0, z1 - z0]]]), max(.3, a.max() - (o - q['c']) @ n + .4), .92, f"c{q['pass']}", e, 1, tree=q.get('tree', False))
def ring(pic, Rr, az0, az1, el0, el1, k):              # what lies further away, on part of a cylinder around the building
    a = np.radians(np.linspace(az0, az1, 49)); add_patch(np.stack([np.stack([EYE[0] + Rr * np.cos(a), EYE[1] + Rr * np.sin(a), np.full(49, EYE[2] + Rr * math.tan(math.radians(e)))], 1) for e in (el0, el1)], 1)[::-1], 2., 1., pic, EYE, 1, (round(math.radians(az1 - az0) * PX * k), round(math.radians(el1 - el0) * PX * k)))
ring('wood', 63, 5, 90, -4, 27, .62); ring('wood', 63, 90, 178, -4, 27, .62); ring('mid', 96, 155, 270, -6, 9, .9); ring('mid', 96, 270, 385, -6, 9, .9); ring('far', 300, -20, 80, -2, 14, .7); ring('far', 300, 80, 180, -2, 14, .7); ring('far', 300, 180, 270, -2, 14, .9); ring('far', 300, 270, 340, -2, 14, .9)
def hull(name, tris_wanted, px):                       # the two covered cars stay solid: fewer triangles, light painted over their own unwrapping
    for M, me, m in [(M, me, m) for n, M, pic, _ in things if n == name for me, m in lib[name]]:
        o = bpy.data.objects.new('h', me.copy()); sc.collection.objects.link(o); q = o.modifiers.new('d', 'DECIMATE'); q.ratio = min(1, tris_wanted / len(me.polygons)); w = o.modifiers.new('t', 'TRIANGULATE'); e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); K = len(e.polygons); li = np.empty(K * 3, 'i4'); e.loops.foreach_get('vertex_index', li); v = np.empty(len(e.vertices) * 3, 'f4'); e.vertices.foreach_get('co', v); t = np.empty(K * 6, 'f4'); e.uv_layers.active.data.foreach_get('uv', t); A = M @ m; v = v.reshape(-1, 3) @ A[:3, :3].T + A[:3, 3]; bpy.data.objects.remove(o)
        fn = np.cross(v[li[1::3]] - v[li[::3]], v[li[2::3]] - v[li[::3]]); vn = np.zeros_like(v); [np.add.at(vn, li[k::3], fn) for k in range(3)]; vn /= np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-9); t = np.clip(t.reshape(-1, 2), 0, 1); items.append(dict(P=v[li], t=t, F=np.arange(K * 3).reshape(-1, 3), eye=v[li] + vn[li], m=.12, size=(px, px), pic='car', sheet=0, far=15, tree=False, high=1.))
hull('sheet_car', 2600, 560); hull('dark_car', 2600, 512)
def pack_sheet(k, W):                                  # tallest first, each as low as it fits
    L = sorted([q for q in items if q['sheet'] == k], key=lambda q: -q['size'][1]); f = 1.
    while True:
        top = np.zeros(W // 4, int)
        for q in L:
            w, h = min(W - 8, max(4, round(q['size'][0] * f))), max(4, round(q['size'][1] * f)); n = -(-(w + 8) // 4); room = np.lib.stride_tricks.sliding_window_view(top, n).max(1); x = int(room.argmin()); q['rect'] = x * 4 + 4, int(room[x]) + 4, w, h; top[x:x + n] = room[x] + h + 8
        if top.max() <= W: log('packed at', round(f, 2), 'of full size'); return int(top.max())
        f *= .98
SIDE = 3072 if MODE == 'final' else 2048; sheets = []
Zp = -40000.; pm = bpy.data.materials.new('portal'); g = Nodes(day.tree(pm)); pa, ea, ma = (g.t.nodes.new('ShaderNodeAttribute') for _ in range(3)); pa.attribute_name, ea.attribute_name, ma.attribute_name = 'at', 'eye', 'gap'; d = g('VectorMath', g('VectorMath', pa.outputs['Vector'], ea.outputs['Vector'], operation='SUBTRACT'), operation='NORMALIZE'); g.t.links.new(g('BsdfRayPortal', Color=(1, 1, 1, 1), Position=g('VectorMath', pa.outputs['Vector'], g('VectorMath', d, None, None, ma.outputs['Fac'], operation='SCALE'), operation='SUBTRACT'), Direction=d), g.t.nodes.new('ShaderNodeOutputMaterial').inputs[0])
cam.data.type = 'ORTHO'; cam.rotation_euler = 0, 0, 0; c.pixel_filter_type = 'BOX'; c.filter_width = 1.; c.samples = 64 if MODE == 'final' else 24; c.use_adaptive_sampling = True; c.adaptive_threshold = .025; c.adaptive_min_samples = 12
for k in (0, 1):
    H = -(-pack_sheet(k, SIDE) // 4) * 4; total = np.zeros((H, SIDE, 4), 'f4'); L = [q for q in items if q['sheet'] == k]; log('sheet', k, SIDE, H, len(L), 'shapes'); r.resolution_x, r.resolution_y = SIDE, H; cam.data.ortho_scale = max(SIDE, H); cam.location = SIDE / 2, H / 2, Zp + 10
    for pic in sorted({q['pic'] for q in L}):
        Q = [q for q in L if q['pic'] == pic]; off = np.cumsum([0] + [len(q['P']) for q in Q]); V = np.concatenate([np.column_stack([q['rect'][0] + q['t'][:, 0] * q['rect'][2], q['rect'][1] + q['t'][:, 1] * q['rect'][3], np.full(len(q['P']), Zp)]) for q in Q]); me = bpy.data.meshes.new('sheet'); me.from_pydata(V.tolist(), [], np.concatenate([q['F'] + o for q, o in zip(Q, off)]).tolist()); me.materials.append(pm)
        for n, a in (('at', np.concatenate([q['P'] for q in Q])), ('eye', np.concatenate([q['eye'] for q in Q]))): me.attributes.new(n, 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', a.astype('f4').ravel())
        me.attributes.new('gap', 'FLOAT', 'POINT').data.foreach_set('value', np.concatenate([np.full(len(q['P']), q['m'], 'f4') for q in Q])); o = bpy.data.objects.new('sheet', me); sc.collection.objects.link(o); o.visible_shadow = o.visible_diffuse = o.visible_glossy = o.visible_transmission = False
        for p, b in objs.items():
            for w in b: w.visible_camera = p == pic
        r.use_border = r.use_crop_to_border = True
        for i, j in ((0, 0), (1, 0), (0, 1), (1, 1)): r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = i / 2, i / 2 + .5, j / 2, j / 2 + .5; total[H - H // 2 * (j + 1):H - H // 2 * j, SIDE // 2 * i:SIDE // 2 * (i + 1)] += take(f'{TMP}/{MODE}_{k}_{pic}_{i}{j}.exr'); log('  ', pic, len(Q), i, j)          # in quarters: less memory, and `resume` goes on after a stop
        bpy.data.objects.remove(o)
    np.save(f'{TMP}/{MODE}_{k}.npy', total.astype('f2')); sheets.append(total)
pickle.dump([{**q, 'F': np.asarray(q['F'])} for q in items], open(f'{TMP}/{MODE}_items.pkl', 'wb')); pickle.dump(ribbons, open(f'{TMP}/{MODE}_ribbons.pkl', 'wb')); export(MODE)
