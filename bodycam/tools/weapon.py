"""An original service pistol with a rail light, modelled to the grip in rig.py and textured by baking procedural wear.
python weapon.py  ->  assets/gun.json, assets/p_gun_c.jpg, assets/p_gun_n.jpg      gun space: web of the shooting hand at 0, -Y muzzle, +Z up, +X left"""
import math, os, sys
import bpy, bmesh
import numpy as np
from PIL import Image
import pack

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets'); SIZE = 1024
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
col = bpy.context.scene.collection
def new(name, bm):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); col.objects.link(o); return o
def prism(name, pts, hw, x=0.):                         # side profile (y, z) extruded across the gun
    bm = bmesh.new(); f = bm.faces.new([bm.verts.new((x - hw, y, z)) for y, z in pts]); r = bmesh.ops.extrude_face_region(bm, geom=[f]); bmesh.ops.translate(bm, verts=[v for v in r['geom'] if isinstance(v, bmesh.types.BMVert)], vec=(2 * hw, 0, 0)); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return new(name, bm)
def section(name, pts, y0, y1):                         # front profile (x, z) extruded along the gun
    bm = bmesh.new(); f = bm.faces.new([bm.verts.new((x, y0, z)) for x, z in pts]); r = bmesh.ops.extrude_face_region(bm, geom=[f]); bmesh.ops.translate(bm, verts=[v for v in r['geom'] if isinstance(v, bmesh.types.BMVert)], vec=(0, y1 - y0, 0)); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return new(name, bm)
def cyl(name, y0, y1, r, z, x=0., seg=28, r2=None, axis='y'):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=abs(y1 - y0)); o = new(name, bm)
    if axis == 'y': o.rotation_euler = (math.radians(90) * (1 if y1 < y0 else -1), 0, 0); o.location = (x, (y0 + y1) / 2, z)
    else: o.rotation_euler = (0, math.radians(90), 0); o.location = ((y0 + y1) / 2, x, z)
    return o
def box(name, c, h, rx=0.): o = prism(name, [(-h[1], -h[2]), (h[1], -h[2]), (h[1], h[2]), (-h[1], h[2])], h[0]); o.rotation_euler.x = math.radians(rx); o.location = c; return o
def cut(o, tools, op='DIFFERENCE'):
    for t in tools: m = o.modifiers.new('b', 'BOOLEAN'); m.object = t; m.operation = op; m.solver = 'EXACT'
    bake(o); [bpy.data.objects.remove(t) for t in tools]; return o
def bake(o): bpy.context.view_layer.update(); g = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(g)); o.modifiers.clear(); o.data = me
def bevel(o, w, seg=2, ang=28): m = o.modifiers.new('v', 'BEVEL'); m.width = w; m.segments = seg; m.limit_method = 'ANGLE'; m.angle_limit = math.radians(ang); m.harden_normals = False; m.miter_outer = 'MITER_ARC'; bake(o); return o
def rounded(p, r, n=5):                                 # round the corners of a closed profile; r per corner or one for all
    out = []; r = r if isinstance(r, (list, tuple)) else [r] * len(p)
    for i, b in enumerate(p):
        a, c = np.array(p[i - 1]), np.array(p[(i + 1) % len(p)]); b = np.array(b); u, v = (a - b), (c - b); lu, lv = np.linalg.norm(u), np.linalg.norm(v); k = min(r[i], lu * .48, lv * .48)
        if k < 1e-5: out.append(tuple(b)); continue
        s, e = b + u / lu * k, b + v / lv * k; out += [tuple((1 - t) ** 2 * s + 2 * t * (1 - t) * b + t * t * e) for t in np.linspace(0, 1, n)]
    return out

# --- slide
SL = prism('slide', rounded([(.017, .0158), (.017, .0422), (-.1655, .0422), (-.1695, .037), (-.1695, .0158)], [.001, .003, .002, .002, .001]), .02)
SL = cut(SL, [section('x', [(-.0127, .0150), (.0127, .0150), (.0127, .0338), (.0102, .0408), (.0072, .0426), (-.0072, .0426), (-.0102, .0408), (-.0127, .0338)], .03, -.19)], 'INTERSECT')
tools = [box('p', (-.0072, -.0760, .0400), (.0090, .0225, .0112)), cyl('m', -.150, -.180, .0079, .0310), cyl('g', -.150, -.180, .0048, .0196), box('n', (.0127, -.0455, .0166), (.0016, .0045, .0024))]
for i in range(9): tools += [box('s', (s * .0133, .0095 - i * .0036, .0268), (.0014, .00095, .0095), 8) for s in (-1, 1)]
for i in range(6): tools += [box('s', (s * .0133, -.1335 - i * .0036, .0262), (.0014, .00095, .0080), 8) for s in (-1, 1)]
bevel(cut(SL, tools), .00045)
rear = bevel(cut(prism('rear', [(.0085, .0415), (.0085, .0474), (-.0015, .0474), (-.0045, .0415)], .0098), [box('n', (0, .002, .0478), (.0018, .02, .0030))]), .0003, 1); front = bevel(prism('front', [(-.1555, .0415), (-.1555, .0472), (-.1595, .0472), (-.1625, .0415)], .0018), .0003, 1)
dots = [cyl('dot', .0086, .0082, .00135, .0451, s * .0052, 14) for s in (-1, 1)] + [cyl('dot', -.1553, -.1557, .00135, .0449, 0, 14)]
extr = bevel(box('extr', (-.0126, -.0420, .0318), (.0009, .0100, .0021)), .0003, 1); plate = bevel(prism('plate', rounded([(.0170, .0175), (.0170, .0405), (.0182, .0405), (.0182, .0175)], .0005), .0098), .0003, 1)
# --- barrel, visible in the port and at the muzzle
hood = bevel(box('hood', (0, -.0745, .0330), (.0098, .0205, .0082)), .0008); tubeo = cyl('barrel', -.050, -.1712, .0069, .0310, seg=32); tubeo = bevel(cut(tubeo, [cyl('i', -.120, -.180, .0046, .0310, seg=24)]), .0004, 1, 40); rod = bevel(cyl('rod', -.140, -.1690, .0040, .0196, seg=20), .0004, 1, 40)
# --- frame
FR = prism('frame', rounded([(.0205, .0112), (.0120, .0158), (-.1400, .0158), (-.1425, .0100), (-.1400, .0002), (-.0520, .0002), (-.0480, -.0200), (-.0185, -.1040), (.0345, -.1040), (.0365, -.0940), (.0120, -.0300), (.0020, -.0070), (.0085, .0010), (.0225, .0072)], [.001, .001, .001, .002, .001, .001, .010, .003, .003, .012, .030, .008, .010, .002], 5), .0133)
waist = [box('w', (s * .0166, -.012, -.055), (.0028, .016, .036), 18) for s in (-1, 1)]; notch = [box('r', (0, -.1240 - i * .0100, -.0006), (.02, .0022, .0022)) for i in range(2)] + [box('u', (s * .0148, -.120, .0040), (.0030, .026, .0011)) for s in (-1, 1)] + [box('well', (0, .0070, -.103), (.0098, .0165, .012), 18)]
bevel(cut(FR, waist + notch), .0011, 3)
gd = prism('guard', rounded([(-.0440, .0010), (-.0500, -.0315), (-.0960, -.0330), (-.1015, -.0250), (-.1015, .0010)], [.001, .010, .009, .006, .001]), .0052); gd = bevel(cut(gd, [prism('i', rounded([(-.0510, .0040), (-.0545, -.0282), (-.0940, -.0292), (-.0972, -.0240), (-.0972, .0040)], [.001, .009, .007, .005, .001]), .02)]), .0009, 2)
trig = bevel(prism('trigger', rounded([(-.0600, .0010), (-.0625, -.0100), (-.0705, -.0230), (-.0735, -.0225), (-.0672, -.0095), (-.0668, .0010)], [.001, .012, .001, .001, .012, .001], 6), .0034), .0007, 2)
bits = [bevel(prism('stop', rounded([(-.026, .0112), (-.026, .0150), (-.054, .0150), (-.058, .0128), (-.054, .0112)], .0008), .0012, .0142), .0004, 1), bevel(prism('lever', rounded([(-.066, .0098), (-.066, .0132), (-.077, .0132), (-.077, .0098)], .0008), .0011, .0140), .0004, 1), bevel(cyl('rel', .0128, .0152, .0036, -.0125, -.0445, 18, axis='x'), .0005, 1, 40)] + [cyl('pin', -.01345, .01345, .0014, z, y, 14, axis='x') for y, z in ((-.0350, .0088), (-.0640, .0052), (.0070, .0070))]
# --- rail light
LT = [bevel(prism('lt', rounded([(-.0960, -.0006), (-.0960, -.0195), (-.1060, -.0235), (-.1380, -.0235), (-.1380, -.0006)], [.001, .004, .005, .001, .001]), .0112), .0018, 3), bevel(cyl('bez', -.1300, -.1520, .0128, -.0128, seg=32), .0012, 2, 40), bevel(box('sw', (0, -.0945, -.0100), (.0085, .0026, .0060)), .0012, 2)] + [box('fin', (0, -.1335 - i * .0042, -.0128), (.0136, .0008, .0004)) for i in range(0)]
ring = bevel(cut(cyl('ring', -.1515, -.1545, .0128, -.0128, seg=32), [cyl('h', -.1500, -.1600, .0104, -.0128, seg=28)]), .0004, 1, 40); lens = cyl('lens', -.1520, -.1526, .0105, -.0128, seg=28)
# --- magazine
mg = [bevel(box('mbody', (0, -.0085, -.0560), (.0092, .0135, .0490), 18), .0015, 2), bevel(prism('mbase', rounded([(-.0205, -.1045), (-.0230, -.1125), (.0360, -.1125), (.0385, -.1045)], .0025), .0136), .0012, 2)] + [bevel(cyl('rd', -.028, -.004, .0048, -.0035, 0, 16, .0030), .0006, 1, 40)]

GROUP = {'slide': [SL, rear, front, extr, plate, *dots], 'frame': [FR, gd, *bits, hood, tubeo, rod, *LT, ring], 'trigger': [trig], 'mag': mg, 'lens': [lens]}
LOOK = {**{o.name: 'steel' for o in (SL, rear, front, extr)}, plate.name: 'poly', **{o.name: 'dot' for o in dots}, **{o.name: 'poly' for o in (FR, gd, trig)}, **{o.name: 'steel' for o in bits}, hood.name: 'bright', tubeo.name: 'bright', rod.name: 'bright', **{o.name: 'anod' for o in (*LT, ring)}, mg[0].name: 'steel', mg[1].name: 'poly', mg[2].name: 'brass', lens.name: 'lens'}
#        colour, roughness, worn colour, worn roughness, how much the edges wear, fine relief
KIND = dict(steel=((.030, .031, .034), .36, (.33, .32, .31), .30, .75, .10), poly=((.026, .026, .027), .56, (.050, .050, .050), .42, .5, .45), dot=((.72, .74, .66), .5, (.6, .6, .55), .5, 0, 0), bright=((.30, .295, .285), .27, (.45, .44, .42), .22, .5, .05), anod=((.024, .024, .026), .40, (.34, .34, .34), .34, .6, .10), brass=((.55, .38, .16), .28, (.6, .45, .2), .25, .3, 0), lens=((.35, .36, .38), .06, (.35, .36, .38), .06, 0, 0))
mats = {}
for k, (c, r, wc, wr, wk, fn) in KIND.items():          # colour, roughness and relief leave through one emission socket each, so a plain EMIT bake can fetch them
    m = bpy.data.materials.new(k); n = m.node_tree if m.node_tree else (setattr(m, 'use_nodes', True) or m.node_tree); n.nodes.clear(); N, K = n.nodes.new, n.links.new
    geo = N('ShaderNodeNewGeometry'); bv = N('ShaderNodeBevel'); bv.samples = 8; bv.inputs['Radius'].default_value = .0011; dt = N('ShaderNodeVectorMath'); dt.operation = 'DOT_PRODUCT'; K(bv.outputs[0], dt.inputs[0]); K(geo.outputs['Normal'], dt.inputs[1]); tc = N('ShaderNodeTexCoord'); ns = N('ShaderNodeTexNoise'); ns.inputs['Scale'].default_value = 190; ns.inputs['Detail'].default_value = 7; ns.inputs['Roughness'].default_value = .68; K(tc.outputs['Object'], ns.inputs['Vector'])
    def mth(op, a, b=None, cl=False): q = N('ShaderNodeMath'); q.operation = op; q.use_clamp = cl; [K(v, q.inputs[i]) if hasattr(v, 'links') or not isinstance(v, (int, float)) else setattr(q.inputs[i], 'default_value', v) for i, v in enumerate((a, b)) if v is not None]; return q.outputs[0]
    edge = mth('SUBTRACT', 1., dt.outputs['Value']); worn = mth('MULTIPLY', mth('MULTIPLY_ADD', edge, 9., True) if False else mth('MULTIPLY', edge, 12.), mth('MULTIPLY', mth('SUBTRACT', ns.outputs[0], .40), 5., True), True); worn = mth('MULTIPLY', worn, wk, True)
    big = N('ShaderNodeTexNoise'); big.inputs['Scale'].default_value = 46; big.inputs['Detail'].default_value = 5; K(tc.outputs['Object'], big.inputs['Vector']); ao = N('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = .006; ao.samples = 8
    mx = N('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs['A'].default_value = (*c, 1); mx.inputs['B'].default_value = (*wc, 1); K(worn, mx.inputs['Factor']); sh = N('ShaderNodeMix'); sh.data_type = 'RGBA'; sh.blend_type = 'MULTIPLY'; sh.inputs['Factor'].default_value = 1; K(mx.outputs['Result'], sh.inputs['A']); gy = N('ShaderNodeCombineColor'); v = mth('MULTIPLY', mth('ADD', mth('MULTIPLY', ao.outputs['AO'], .55), .45), mth('ADD', mth('MULTIPLY', big.outputs[0], .5), .75)); [K(v, s) for s in gy.inputs[:3]]; K(gy.outputs[0], sh.inputs['B'])
    rg = mth('ADD', mth('ADD', mth('MULTIPLY', worn, wr - r), r), mth('MULTIPLY', mth('SUBTRACT', big.outputs[0], .5), .42)); hN = N('ShaderNodeBump'); hN.inputs['Strength'].default_value = min(1, fn * 2); hN.inputs['Distance'].default_value = .0004; K(bv.outputs[0], hN.inputs['Normal'])
    if k == 'poly': vo = N('ShaderNodeTexVoronoi'); vo.inputs['Scale'].default_value = 820; K(tc.outputs['Object'], vo.inputs['Vector']); sx = N('ShaderNodeSeparateXYZ'); K(tc.outputs['Object'], sx.inputs[0]); low = mth('MULTIPLY', mth('SUBTRACT', -.012, sx.outputs['Z']), 300., True); K(mth('ADD', mth('MULTIPLY', mth('MULTIPLY', vo.outputs['Distance'], low), 2.2), mth('MULTIPLY', ns.outputs[0], .25)), hN.inputs['Height'])
    else: K(ns.outputs[0], hN.inputs['Height'])
    df = N('ShaderNodeBsdfDiffuse'); K(hN.outputs[0], df.inputs['Normal']); e1, e2 = N('ShaderNodeEmission'), N('ShaderNodeEmission'); K(sh.outputs['Result'], e1.inputs[0]); gg = N('ShaderNodeCombineColor'); [K(rg, s) for s in gg.inputs[:3]]; K(gg.outputs[0], e2.inputs[0]); out = N('ShaderNodeOutputMaterial'); im = N('ShaderNodeTexImage'); im.name = 'target'; mats[k] = (m, dict(c=e1, r=e2, n=df), out)
objs = []
for g, L in GROUP.items():
    for o in L: o['g'] = g; o.data.materials.clear(); o.data.materials.append(mats[LOOK[o.name]][0])
allo = [o for L in GROUP.values() for o in L]; bpy.ops.object.select_all(action='DESELECT')
for o in allo: a = o.data.attributes.new('part', 'INT', 'FACE'); a.data.foreach_set('value', [list(GROUP).index(o['g'])] * len(o.data.polygons)); o.select_set(True); [setattr(p, 'use_smooth', True) for p in o.data.polygons]
bpy.context.view_layer.objects.active = allo[0]; bpy.ops.object.join(); G = bpy.context.object; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); t = G.modifiers.new('t', 'TRIANGULATE'); bake(G); G.data.set_sharp_from_angle(angle=math.radians(38))
while G.data.uv_layers: G.data.uv_layers.remove(G.data.uv_layers[0])
G.data.uv_layers.new(name='uv'); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(50), island_margin=.004, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.render.bake.margin = 6; sc.cycles.use_denoising = False
def run(kind, spp, typ):
    im = bpy.data.images.new(kind, SIZE, SIZE, float_buffer=True); im.colorspace_settings.name = 'Non-Color'
    for m, src, out in mats.values(): n = m.node_tree; [n.links.remove(l) for l in list(out.inputs[0].links)]; n.links.new(src[kind].outputs[0], out.inputs[0]); n.nodes['target'].image = im; n.nodes.active = n.nodes['target']
    sc.cycles.samples = spp; bpy.ops.object.bake(type=typ); a = np.empty(SIZE * SIZE * 4, 'f4'); im.pixels.foreach_get(a); return a.reshape(SIZE, SIZE, 4)[::-1, :, :3]
c, r, n = run('c', 24, 'EMIT'), run('r', 24, 'EMIT'), run('n', 24, 'NORMAL')
Image.fromarray((np.clip(c, 0, 1) ** (1 / 2.2) * 255 + .5).astype('u1')).save(f'{OUT}/p_gun_c.jpg', quality=92, subsampling=0); Image.fromarray((np.clip(np.dstack([n[..., :2], r[..., :1]]), 0, 1) * 255 + .5).astype('u1')).save(f'{OUT}/p_gun_n.jpg', quality=92, subsampling=0)
me = G.data; L = len(me.loops); vi = np.empty(L, 'i4'); me.loops.foreach_get('vertex_index', vi); P = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3)[vi]; N = np.empty(L * 3, 'f4'); me.corner_normals.foreach_get('vector', N); N = N.reshape(-1, 3); UV = np.empty(L * 2, 'f4'); me.uv_layers[0].data.foreach_get('uv', UV); UV = UV.reshape(-1, 2); part = np.empty(len(me.polygons), 'i4'); me.attributes['part'].data.foreach_get('value', part); part = np.repeat(part, 3); arr = {}
for i, g in enumerate(GROUP):
    s = part == i; q = np.concatenate([np.round(P[s] * 1e5), np.round(N[s] * 100), np.round(UV[s] * 1e4)], 1).astype('i4'); _, f, inv = np.unique(q, axis=0, return_index=True, return_inverse=True); p, nn, uv = P[s][f], N[s][f], UV[s][f]
    arr |= {f'{g}.p': np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1).astype('f4'), f'{g}.n': np.round(np.stack([nn[:, 0], nn[:, 2], -nn[:, 1]], 1) * 127).astype('i1'), f'{g}.uv': uv.astype('f4'), f'{g}.i': inv.ravel().astype('u2')}; print(g, len(f), 'verts', s.sum() // 3, 'tris')
pack.write(f'{OUT}/gun.json', dict(parts=list(GROUP), muzzle=[0, .031, .1715], port=[-.012, .040, .076], light=[0, -.0128, .155], sight=[0, .0462, 0], magAxis=[0, -math.cos(math.radians(18)), -math.sin(math.radians(18))]), arr)
if len(sys.argv) > 1: bpy.ops.wm.save_as_mainfile(filepath=sys.argv[1])
