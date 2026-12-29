"""Builds the floor, path-traces its light with Cycles and writes assets/world.json, lightmaps, wear masks and the sky.
python bake.py <sky.hdr> <scratch dir> [texel metres] [samples]       final: 0.02 128, draft: 0.05 16"""
import math, os, sys, time
import bpy
import numpy as np
from PIL import Image
from scipy import ndimage as nd
import level, materials, pack
from geo import parts, charts, colliders
from materials import T, FLAT, noise, step

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets'); SKY, TMP = sys.argv[1:3]; TEXEL = float((sys.argv + [.02] * 3)[3]); SPP = int((sys.argv + [128] * 4)[4] if len(sys.argv) > 4 else 128); t0 = time.time()
AZ, EL = math.radians(28), math.radians(17); SUN_DIR = np.array([-math.sin(AZ) * math.cos(EL), -math.cos(AZ) * math.cos(EL), math.sin(EL)]); SUN = np.array([1., .79, .56]); SUN *= 6 / (SUN @ [.2126, .7152, .0722])   # irradiance over pi; the sky averages 1
LAMP = np.array([1., .70, .42]) * 34
log = lambda *a: print(f'[{time.time() - t0:6.0f}s]', *a, flush=True)
lin = lambda c: np.asarray(c, float) ** 2.2
sc = bpy.context.scene
for o in list(bpy.data.objects): bpy.data.objects.remove(o)

# ---------------------------------------------------------------- geometry
holes = level.build(); lm = [p for p in parts if p[0] == 'LM']; vx = [p for p in parts if p[0] in ('VX', 'DC')]
MATS = [m for m in T]; mid = {m: i for i, m in enumerate(MATS)}; mid['decal'] = len(MATS)
def mean(m):
    a = np.asarray(Image.open(f'{ROOT}/tex/{T[m][0]}_c.jpg').convert('RGB'), float) / 255; return lin(a).mean((0, 1)) * lin(T[m][2])
AVG = {m: mean(m) for m in T}; AVG['decal'] = np.array([.4, .4, .38]); AVG['mirror'] = AVG['steel'] = AVG['alu'] = np.array([.35, .35, .35])
sizes = [(max(3, round(c[3] / TEXEL)), max(3, round(c[4] / TEXEL))) if c[5][2] >= 0 else (max(3, round(c[3] / TEXEL / 2)), max(3, round(c[4] / TEXEL / 2))) for c in charts]
W = 2048 if TEXEL < .03 else 1024; order = sorted(range(len(charts)), key=lambda i: -min(sizes[i])); rect = [None] * len(charts); shelves = []; PAD = 3; H = 0     # shelf packing, long side horizontal
for i in order:
    a, b = sizes[i]; turn = b > a; w, h = (b, a) if turn else (a, b); assert w + 2 * PAD <= W, (w, W)
    s = next((s for s in shelves if s[1] >= h and s[2] + w + 2 * PAD <= W), None)
    if s is None: s = [H, h, 0]; shelves.append(s); H += h + 2 * PAD
    rect[i] = (s[2] + PAD, s[0] + PAD, w, h, turn); s[2] += w + 2 * PAD
H = -(-H // 4) * 4; log('atlas', W, H, 'fill', round(sum(a * b for a, b in sizes) / W / H, 2))
def uv1(P, i):                                         # lightmap coordinates, v pointing up
    o, du, dv, w, h, _ = charts[i]; x, y, a, b, turn = rect[i]; u, v = (P - o) @ du / w, (P - o) @ dv / h
    if turn: u, v = v, u
    return np.stack([(x + u * a) / W, (y + v * b) / H], 1)
def join(L):
    off = np.cumsum([0] + [len(p[2]) for p in L]); return tuple(np.concatenate(x) for x in ([p[2] for p in L], [p[3] for p in L], [p[4] for p in L], [p[5] + o for p, o in zip(L, off)], [np.full(len(p[2]), mid[p[1]]) for p in L], [np.full(len(p[5]), mid[p[1]]) for p in L]))
def mesh(name, P, F, mats, fm=None, uv=None, hidden=False):
    me = bpy.data.meshes.new(name); me.vertices.add(len(P)); me.vertices.foreach_set('co', P.astype('f4').ravel()); me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.ravel().astype('i4')); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, F.size, 3, dtype='i4'))
    for m in mats: me.materials.append(m)
    if fm is not None: me.polygons.foreach_set('material_index', fm.astype('i4'))
    if uv is not None: me.uv_layers.new(name='bake').data.foreach_set('uv', uv[F.ravel()].astype('f4').ravel())
    me.update(); o = bpy.data.objects.new(name, me); sc.collection.objects.link(o)
    if hidden: o.visible_camera = o.visible_diffuse = o.visible_glossy = o.visible_transmission = o.visible_shadow = o.visible_volume_scatter = False
    return o
def mat(name, col=None, emit=None, tilt=False):
    m = bpy.data.materials.new(name); n = m.node_tree if m.node_tree else (setattr(m, 'use_nodes', True) or m.node_tree); n.nodes.clear(); out = n.nodes.new('ShaderNodeOutputMaterial'); img = n.nodes.new('ShaderNodeTexImage'); img.name = 'target'
    if emit is not None: e = n.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (*emit, 1); n.links.new(e.outputs[0], out.inputs[0]); return m
    b = n.nodes.new('ShaderNodeBsdfDiffuse'); b.inputs[0].default_value = (*np.clip(col, 0, .9), 1); n.links.new(b.outputs[0], out.inputs[0])
    if tilt:                                           # shading normal leaning along a direction stored on the vertices
        g = n.nodes.new('ShaderNodeNewGeometry'); a = n.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'lean'; s = n.nodes.new('ShaderNodeVectorMath'); s.operation = 'ADD'; q = n.nodes.new('ShaderNodeVectorMath'); q.operation = 'NORMALIZE'
        n.links.new(g.outputs['True Normal'], s.inputs[0]); n.links.new(a.outputs['Vector'], s.inputs[1]); n.links.new(s.outputs[0], q.inputs[0]); n.links.new(q.outputs[0], b.inputs['Normal'])
    return m
P, N, UV, F, VM, FM = join(lm); LC = np.concatenate([np.full(len(p[2]), p[6]) for p in lm]); L1 = np.concatenate([uv1(p[2], p[6]) for p in lm])
bmats = [mat(m, AVG[m], tilt=True) for m in [*MATS, 'decal']]; LO = mesh('lm', P, F, bmats, FM, L1); lean = LO.data.attributes.new('lean', 'FLOAT_VECTOR', 'POINT')
vP, vN, vUV, vF, vVM, vFM = join(vx); solidV = [p for p in vx if p[0] == 'VX']; a = join(solidV); mesh('vx', a[0], a[3], [mat(m + '_v', AVG[m]) for m in [*MATS, 'decal']], a[5])
em = [p for p in parts if p[0] == 'EM']; a = [np.concatenate([p[2] for p in em]), np.concatenate([p[5] + 4 * i for i, p in enumerate(em)])]; mesh('em', a[0], a[1], [mat('lamp', emit=LAMP)])
q = [p for p in parts if p[0] == 'SC']; mesh('core', np.concatenate([p[2] for p in q]), np.concatenate([p[5] + 4 * i for i, p in enumerate(q)]), [mat('dark', (.05, .05, .05))])

# ---------------------------------------------------------------- light
im = bpy.data.images.load(SKY); w, h = im.size; a = np.empty(w * h * 4, 'f4'); im.pixels.foreach_get(a); sky = a.reshape(h, w, 4)[::-1, :, :3]; sky = sky[:h // 2 * 2].reshape(h // 2, 2, w // 2, 2, 3).mean((1, 3)); sky = np.roll(sky, int(sky.shape[1] * .52), 1)
l = sky @ [.2126, .7152, .0722]; cap = 6 * np.median(l[:l.shape[0] // 2]); sky *= np.minimum(1, cap / np.maximum(l, 1e-6))[..., None]; l = sky @ [.2126, .7152, .0722]; sky = l[..., None] * .55 + sky * .45; el = (np.arange(l.shape[0]) + .5) / l.shape[0]; ww = np.cos((el - .5) * math.pi) * (el < .5); sky /= (l.mean(1) * ww).sum() / ww.sum(); sky *= np.array([.93, 1., 1.10]); sky[el > .5] *= .8
Image.fromarray((np.clip(sky / 2.2, 0, 1) ** (1 / 2.2) * 255 + .5).astype('u1')).save(f'{ROOT}/tex/sky.jpg', quality=86)
si = bpy.data.images.new('sky', sky.shape[1], sky.shape[0], float_buffer=True); si.colorspace_settings.name = 'Non-Color'; a = np.ones((*sky.shape[:2], 4), 'f4'); a[..., :3] = sky[::-1]; si.pixels.foreach_set(a.ravel()); si.update()
wd = bpy.data.worlds.new('w'); sc.world = wd; n = wd.node_tree if wd.node_tree else (setattr(wd, 'use_nodes', True) or wd.node_tree); e = n.nodes.new('ShaderNodeTexEnvironment'); e.image = si; n.links.new(e.outputs[0], n.nodes['Background'].inputs[0])
from mathutils import Vector
s = bpy.data.lights.new('sun', 'SUN'); s.energy = float(SUN.max() * math.pi); s.color = SUN / SUN.max(); s.angle = .0093; sun = bpy.data.objects.new('sun', s); sun.rotation_euler = Vector(SUN_DIR).to_track_quat('Z', 'Y').to_euler(); sc.collection.objects.link(sun)
def portal(c, wx, hz, yaw): q = bpy.data.lights.new('portal', 'AREA'); q.shape = 'RECTANGLE'; q.size, q.size_y = wx, hz; q.cycles.is_portal = True; o = bpy.data.objects.new('portal', q); o.location = c; o.rotation_euler = (math.radians(90), 0, math.radians(yaw)); sc.collection.objects.link(o)      # lights shine along local -Z
zc, zh = (level.SILL + level.HEAD) / 2, level.HEAD - level.SILL
for a, b in level.WIN_S: portal(((a + b) / 2, -.27, zc), b - a, zh, 180)
for a, b in level.WIN_N: portal(((a + b) / 2, 16.27, zc), b - a, zh, 0)
portal((-.27, 7.9, zc), 1.6, zh, 90); portal((28.27, 7.9, zc), 1.9, zh, -90)
c = sc.cycles; sc.render.engine = 'CYCLES'; c.max_bounces = 7; c.diffuse_bounces = 7; c.sample_clamp_indirect = 6; c.use_adaptive_sampling = False; c.use_denoising = False; sc.render.threads_mode = 'FIXED'; sc.render.threads = 4; sc.render.bake.margin = 6; sc.render.bake.margin_type = 'EXTEND'; sc.render.bake.use_clear = True

def bake(obj, w, h, spp, passes, sun_on):
    img = bpy.data.images.new('b', w, h, float_buffer=True, alpha=False); img.colorspace_settings.name = 'Non-Color'
    for m in obj.data.materials: t = m.node_tree.nodes['target']; t.image = img; m.node_tree.nodes.active = t
    sun.hide_render = not sun_on; c.samples = spp; bpy.ops.object.select_all(action='DESELECT'); obj.select_set(True); bpy.context.view_layer.objects.active = obj
    bpy.ops.object.bake(type='DIFFUSE', pass_filter=passes, use_selected_to_active=False); a = np.empty(w * h * 4, 'f4'); img.pixels.foreach_get(a); bpy.data.images.remove(img); return a.reshape(h, w, 4)[..., :3].copy()
def light(obj, w, h, spp):                             # everything except direct sun, which the game computes itself
    d = bake(obj, w, h, spp, {'DIRECT'}, False); i = bake(obj, w, h, spp, {'INDIRECT'}, True); return d, i

def denoise(img):                                      # OIDN on a picture: show it to a one-sample render as an emitting plane
    h, w = img.shape[:2]; s = bpy.data.scenes.new('dn'); im = bpy.data.images.new('dn', w, h, float_buffer=True, alpha=False); im.colorspace_settings.name = 'Non-Color'; a = np.ones((h, w, 4), 'f4'); a[..., :3] = img; im.pixels.foreach_set(a.ravel()); im.update(); me = bpy.data.meshes.new('q'); q = h / w / 2
    me.from_pydata([(-.5, -q, 0), (.5, -q, 0), (.5, q, 0), (-.5, q, 0)], [], [(0, 1, 2, 3)]); me.uv_layers.new().data.foreach_set('uv', [0, 0, 1, 0, 1, 1, 0, 1]); m = bpy.data.materials.new('q'); n = m.node_tree if m.node_tree else (setattr(m, 'use_nodes', True) or m.node_tree); n.nodes.clear(); t = n.nodes.new('ShaderNodeTexImage'); t.image = im; t.interpolation = 'Closest'
    e = n.nodes.new('ShaderNodeEmission'); o = n.nodes.new('ShaderNodeOutputMaterial'); n.links.new(t.outputs[0], e.inputs[0]); n.links.new(e.outputs[0], o.inputs[0]); me.materials.append(m); s.collection.objects.link(bpy.data.objects.new('q', me)); k = bpy.data.cameras.new('k'); k.type = 'ORTHO'; k.ortho_scale = max(1, h / w); ko = bpy.data.objects.new('k', k); ko.location.z = 1; s.collection.objects.link(ko); s.camera = ko
    r = s.render; r.engine = 'CYCLES'; r.resolution_x, r.resolution_y, r.resolution_percentage = w, h, 100; r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_depth = '32'; r.use_compositing = False; y = s.cycles; y.pixel_filter_type = 'BOX'; y.filter_width = .01; y.samples = 1; y.use_denoising = True; y.denoiser = 'OPENIMAGEDENOISE'; y.denoising_input_passes = 'RGB'; y.use_adaptive_sampling = False; s.view_settings.view_transform = 'Raw'
    r.filepath = f'{TMP}/dn.exr'; bpy.ops.render.render(write_still=True, scene=s.name); q = bpy.data.images.load(r.filepath); q.colorspace_settings.name = 'Non-Color'; b = np.empty(w * h * 4, 'f4'); q.pixels.foreach_get(b); bpy.data.scenes.remove(s); return np.maximum(b.reshape(h, w, 4)[..., :3], 0)

log('scene ready', len(vF) + len(F), 'triangles')
d, i = light(LO, W, H, SPP); log('lightmap traced'); E0 = denoise(d) + denoise(i); np.save(f'{TMP}/E0.npy', E0.astype('f2')); LUM = np.array([.2126, .7152, .0722])
du, dv = np.array([charts[k][1] for k in LC]), np.array([charts[k][2] for k in LC]); G = np.zeros((H // 2, W // 2, 3)); C = np.zeros((H // 2, W // 2)); K = .7; tang = K / math.hypot(1, K)
dirs = []                                              # per-texel tangent frame, to turn the three leaning bakes into one world-space gradient
CU, CV = np.zeros((H // 2, W // 2, 3)), np.zeros((H // 2, W // 2, 3))
for k, ch in enumerate(charts): x, y, a, b, _ = rect[k]; s = np.s_[max(0, (y - PAD) // 2):(y + b + PAD) // 2 + 1, max(0, (x - PAD) // 2):(x + a + PAD) // 2 + 1]; CU[s], CV[s] = ch[1], ch[2]
for j in range(3):
    a = j * 2 * math.pi / 3; lean.data.foreach_set('vector', ((du * math.cos(a) + dv * math.sin(a)) * K).astype('f4').ravel()); LO.data.update(); d, i = light(LO, W // 2, H // 2, max(8, SPP // 2)); e = denoise(d + i) @ LUM; C += e / 3; G += e[..., None] * (CU * math.cos(a) + CV * math.sin(a)); log('gradient', j)
G *= (2 / 3 / tang) / np.maximum(C, 1e-4)[..., None]; lean.data.foreach_set('vector', np.zeros(len(P) * 3, 'f4'))

# light on props: one tiny triangle per distinct vertex, just off the surface and pulled in from the edge
cen = vP[vF].mean(1); acc, cnt = np.zeros_like(vP), np.zeros(len(vP)); [np.add.at(acc, vF[:, k], cen) for k in range(3)]; [np.add.at(cnt, vF[:, k], 1) for k in range(3)]; pull = acc / np.maximum(cnt, 1)[:, None] - vP; pl = np.linalg.norm(pull, axis=1, keepdims=True); Q = vP + pull / np.maximum(pl, 1e-6) * np.minimum(pl * .3, .012) + vN * .002
key = np.round(np.concatenate([vP * 500, vN * 8], 1)).astype(np.int32); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); SP, SN = Q[first], vN[first]
g = np.stack(np.meshgrid(np.arange(.5, 28), np.arange(.5, 16), [.35, 1.2, 2.1], indexing='ij'), -1).reshape(-1, 3); k = np.arange(48) + .5; ph = np.arccos(1 - 2 * k / 48); th = math.pi * (1 + 5 ** .5) * k; DIR = np.stack([np.cos(th) * np.sin(ph), np.sin(th) * np.sin(ph), np.cos(ph)], 1)      # probes: 48 directions each
SN[np.linalg.norm(SN, axis=1) < .5] = [0, 0, 1]; nS = len(SP); SP = np.concatenate([SP, (g[:, None] + DIR * .01).reshape(-1, 3)]); SN = np.concatenate([SN, np.tile(DIR, (len(g), 1))]); m = len(SP); sw = 1024; sh = -(-m // sw); t1 = np.cross(SN, np.where(np.abs(SN[:, 2:]) < .9, [[0, 0, 1.]], [[1., 0, 0]])); t1 /= np.linalg.norm(t1, axis=1, keepdims=True); t2 = np.cross(SN, t1)
tri = np.stack([SP - t1 * .0004 - t2 * .0004, SP + t1 * .0008 - t2 * .0004, SP - t1 * .0004 + t2 * .0008], 1).reshape(-1, 3); ij = np.stack([np.arange(m) % sw, np.arange(m) // sw], 1); tuv = (ij[:, None] + np.array([[.2, .2], [1.4, .2], [.2, 1.4]])).reshape(-1, 2) / [sw, sh]
so = mesh('samples', tri, np.arange(3 * m).reshape(-1, 3), [mat('white', (.8, .8, .8))], None, tuv, hidden=True); sc.render.bake.margin = 0; d, i = light(so, sw, sh, SPP * 4); e = (d + i).reshape(-1, 3)[:m]; VE, PE = e[:nS][inv], e[nS:].reshape(len(g), 48, 3); log('props traced', nS, 'points')
ed = np.concatenate([vF[:, [0, 1]], vF[:, [1, 2]], vF[:, [2, 0]]]); s, q = VE.copy(), np.ones(len(VE)); [(np.add.at(s, ed[:, a], VE[ed[:, b]]), np.add.at(q, ed[:, a], 1)) for a, b in ((0, 1), (1, 0))]; VE = VE * .5 + s / q[:, None] * .5     # takes the last noise out along edges
o = 0
for p in vx:
    n = len(p[2]); o += n
    if p[6] == 'even': VE[o - n:o] = VE[o - n:o].mean(0)
from scipy.spatial import cKDTree
c = np.flatnonzero(vVM == mid['curtain']); side = lambda k: np.concatenate([vP[c], vN[c] * k * .1], 1); VE[c] += VE[c[cKDTree(side(1)).query(side(-1))[1]]] * .3     # thin cloth glows with the light behind it
x, y, z = DIR.T; X, Y, Z = x, z, -y; Bs = np.stack([np.ones(48), Y, Z, X, X * Y, Y * Z, 3 * Z * Z - 1, X * Z, X * X - Y * Y], 1); SH = np.einsum('kd,pdc->pkc', np.linalg.pinv(Bs), PE)           # Y up, order of js/shade.js

# ---------------------------------------------------------------- wear: red grime, green water, blue paint loss
M = np.zeros((H, W, 3)); n1, n2, n3, n4 = (noise(1024, *a) for a in ((3, 512, 1.7, 401), (4, 300, 1.5, 402), (2, 60, 2.2, 403), (6, 512, 1.2, 404))); st = noise(1024, 6, 400, 1.2, 405, .07, 1); leaks = np.array(holes)[::4]
smp = lambda n, u, v: nd.map_coordinates(n, [v / .02, u / .02], order=1, mode='grid-wrap')
for k, (o, du_, dv_, w, h, nn) in enumerate(charts):
    x, y, a, b, turn = rect[k]; j, i = np.mgrid[-PAD:b + PAD, -PAD:a + PAD]; u, v = np.clip((i + .5) / a, 0, 1), np.clip((j + .5) / b, 0, 1); u, v = (v, u) if turn else (u, v); u, v = u * w, v * h; edge = np.minimum(np.minimum(u, w - u), np.minimum(v, h - v))
    if abs(nn[2]) > .5:
        px, py = o[0] + u, o[1] + v; near = np.zeros_like(px); drop = np.zeros_like(px)
        for hx, hy in holes: drop += np.exp(-((px - hx) ** 2 + (py - hy) ** 2) / .20)
        for hx, hy in leaks: near += np.exp(-((px - hx) ** 2 + (py - hy) ** 2) / .5)
        A, B, Cn, D = (smp(n, px, py) for n in (n1, n2, n3, n4)); win = np.zeros_like(px)
        for a0, a1 in level.WIN_S: win += np.exp(-np.maximum(py, 0) / .35) * step(a0 - .3, a0 + .2, px) * step(a1 + .3, a1 - .2, px)
        for a0, a1 in level.WIN_N: win += np.exp(-np.maximum(16 - py, 0) / .35) * step(a0 - .3, a0 + .2, px) * step(a1 + .3, a1 - .2, px)
        walk = np.exp(-((py - 7.9) / .6) ** 2) * (abs(o[1] - 6.6) < .01); r = .70 * np.exp(-edge / .16) + .30 + .22 * A + .45 * np.minimum(drop, 1) - .34 * walk; f = Cn * .8 + .22 * B + 1.5 * np.minimum(near, 1.2) + .9 * win; g_ = .45 * step(.7, 1.5, f) + .55 * step(1.55, 1.85, f); bl = .32 + .13 * B + .10 * D + .12 * near
        if nn[2] < 0: r, g_, bl = .35 + .2 * A, step(.6, 1.9, f), 0 * px
    else:
        A, B, Cn, D, S = (smp(n, u + k * 3.7, v + k * 1.3) for n in (n1, n2, n3, n4, st)); top = level.CEIL - v; r = .55 * np.exp(-v / .10) + .28 * np.exp(-v / .6) + .35 * np.exp(-np.abs(top) / .12) + .42 * np.exp(-np.minimum(u, w - u) / .07) + .16 + .13 * A + .5 * step(.5, 2.2, S + .5 * Cn) * np.clip(v / level.CEIL, 0, 1) ** 1.3
        damp = np.maximum(step(-.2, .9, Cn * .8 + .2 * B + .35 - v / .30), step(.9, 2.0, S * .55 + Cn + .5 - top * .55) * (top > -.1)); g_ = damp; bl = .27 + .15 * B + .13 * Cn + .07 * D + .30 * damp + .12 * np.exp(-v / .25)
    M[y - PAD:y + b + PAD, x - PAD:x + a + PAD] = np.stack([r, g_, bl], -1)
img = lambda a, n, q: Image.fromarray((np.clip(a, 0, 1)[::-1] * 255 + np.random.default_rng(1).random(a.shape)).clip(0, 255).astype('u1')).save(f'{ROOT}/tex/{n}.jpg', quality=q, subsampling=0)
img((np.log2(np.maximum(E0, 2 ** -8)) + 8) / 14, 'lm', 93); img(np.clip(G / 2, -1, 1) * .5 + .5, 'lg', 88); img(M, 'wear', 86); log('images written')

# ---------------------------------------------------------------- export, Y up, cut into rooms
Z = list(level.ZONES.items()); BOX = np.array([z[1] for z in Z])
def zone(c): d = np.maximum(BOX[None, :, [0, 2]] - c[:, None, :2], 0) + np.maximum(c[:, None, :2] - BOX[None, :, [1, 3]], 0); return (d ** 2).sum(-1).argmin(1)
LO3, HI3 = np.array([-.6, -.2, -16.6]), np.array([28.6, 3.4, .6]); up = lambda p: np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1); q16 = lambda p: np.round((up(p) - LO3) / (HI3 - LO3) * 65535).clip(0, 65535).astype('u2'); s8 = lambda n: np.round(up(n) * 127).astype('i1'); arr, chunks = {}, []
def chunk(kind, P, N, UV, F, extra, z=None):
    fz = zone(P[F].mean(1)) if z is None else z
    for k in np.unique(fz):
        f = F[fz == k]; v, ix = np.unique(f, return_inverse=True); nme = f'{kind}{k}'; p = up(P[v]); arr[nme + '.p'] = q16(P[v]); arr[nme + '.n'] = s8(N[v]); arr[nme + '.uv'] = np.round(UV[v] * (4096 if kind == 'DC' else 1000)).clip(-32767, 32767).astype('i2')
        for e, a in extra.items(): arr[f'{nme}.{e}'] = a[v]
        arr[nme + '.i'] = ix.reshape(-1).astype('u4' if len(v) > 65535 else 'u2'); chunks.append(dict(name=nme, kind=kind, zone=int(k), min=np.round(p.min(0), 2).tolist(), max=np.round(p.max(0), 2).tolist()))
col = np.concatenate([np.round((np.log2(np.clip(VE, 2 ** -10, 16)) + 10) / 14 * 255), vVM[:, None]], 1).astype('u1'); isdc = vFM == mid['decal']
chunk('LM', P, N, UV, F, {'uv1': np.round(L1 * 65535).astype('u2'), 'c': np.stack([VM * 0, VM * 0, VM * 0, VM], 1).astype('u1')}); isbig = np.array([T[m][0] in materials.BIG for m in MATS] + [False])[vFM]; chunk('VX', vP, vN, vUV, vF[~isdc & ~isbig], {'c': col}); chunk('VB', vP, vN, vUV, vF[isbig], {'c': col}); chunk('DC', vP, vN, vUV, vF[isdc], {'c': col})
for kd in ('GL', 'EM', 'SC'):
    q = [p for p in parts if p[0] == kd]; off = np.cumsum([0] + [len(p[2]) for p in q]); chunk(kd, np.concatenate([p[2] for p in q]), np.concatenate([p[3] for p in q]), np.concatenate([p[4] for p in q]), np.concatenate([p[5] + o for p, o in zip(q, off)]), {}, *((np.zeros(sum(len(p[5]) for p in q), int),) if kd == 'SC' else ()))
arr['probe.sh'] = np.round(SH * 2048).clip(-32767, 32767).astype('i2'); arr['probe.zone'] = zone(g).astype('u1'); lay = {n: i for i, n in enumerate(materials.BIG)} | {n: i for i, n in enumerate(materials.SMALL)}
mt = [[lay[t[0]], round(1 / t[1], 4), t[3], t[4], *np.round(lin(t[2]), 4).tolist(), t[5], *((lay[t[6]], t[7], t[8]) if len(t) > 6 else (0, 0, 0)), float(t[0] in materials.BIG)] for t in T.values()]
fix = lambda c: [c[0], c[2], -c[1], c[3], c[5], c[4], c[6], c[7]]        # centre, half size, turn about Y, material
pack.write(f'{ROOT}/world.json', dict(lo=LO3.tolist(), hi=HI3.tolist(), chunks=chunks, mats=mt, matNames=MATS, big=materials.BIG, small=materials.SMALL, zones={k: [v[0], v[1], -v[3], -v[2]] for k, v in level.ZONES.items()}, colliders=[fix(c) for c in colliders], sunDir=[SUN_DIR[0], SUN_DIR[2], -SUN_DIR[1]], sun=SUN.tolist(), lamp=LAMP.tolist(), probeGrid=dict(n=[28, 16, 3], y=[.35, 1.2, 2.1]), spawn=level.SPAWN, avg={m: np.round(AVG[m], 3).tolist() for m in T}), arr)
log('done; E0 percentiles', np.round(np.percentile(E0[M[..., 0] != 0] @ LUM, [5, 25, 50, 75, 95, 99.5]), 4), 'gradient', np.round(np.percentile(np.abs(G), [50, 90, 99]), 2))
