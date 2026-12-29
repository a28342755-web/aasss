"""Builds assets/people.json and its textures: loose garments, masks, boots and gloved hands put on one skeleton.
usage: python characters.py <Microsoft-Rocketbox checkout> <folder with the Sketchfab models as uid.glb>      (sources and licences: CREDITS.txt)"""
import glob, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import bpy, bmesh  # bpy first: it provides bmesh
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates
from scipy.spatial import cKDTree
import fit, pack

RB, GLB = sys.argv[1] + '/Assets/Avatars/', sys.argv[2]; OUT = os.environ.get('OUT', os.path.dirname(HERE) + '/assets') + '/'
DONOR = ('Professions/Police_Male_02', 'm158'); FACES = [('Adults/Male_Adult_07', 'm013'), ('Adults/Male_Adult_11', 'm001')]

def clear(): bpy.ops.wm.read_factory_settings(use_empty=True)
def avatar(rel): clear(); bpy.ops.import_scene.fbx(filepath=f'{RB}{rel}/Export/{rel.split("/")[1]}.fbx'); return next(o for o in bpy.data.objects if o.type == 'ARMATURE'), next(o for o in bpy.data.objects if o.type == 'MESH' and 'hipoly' in o.name)
def keep_bone(n): return n.removeprefix('Bip01 ').split(' ')[-1].rstrip('0123456789') in ('Pelvis', 'Spine', 'Neck', 'Head', 'Clavicle', 'UpperArm', 'Forearm', 'Hand', 'Finger', 'Thigh', 'Calf', 'Foot', 'Toe')   # no facial rig, no end nubs: their weights go to the head

def arrays_of(objs, mats=None, faces=None, subdiv=0, target=0, groups=None):
    """Triangles of some mesh objects, welded per uv: position, faces, uv and, with `groups` {vertex group: bone index}, dense weights."""
    P, UV, W, F, base = [], [], [], [], 0
    for o in objs:
        me = o.data
        if not me.uv_layers or mats and me.materials[0].name not in mats: continue
        bm = bmesh.new(); bm.from_mesh(me); names = [m.name for m in me.materials]; M = o.matrix_world
        if faces: bmesh.ops.delete(bm, geom=[f for f in bm.faces if not faces(names[f.material_index], M @ f.calc_center_median())], context='FACES')
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4 / M.to_scale().x); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS'); m2 = bpy.data.meshes.new('t'); bm.to_mesh(m2); t = bpy.data.objects.new('t', m2); bpy.context.scene.collection.objects.link(t)
        for g in o.vertex_groups: t.vertex_groups.new(name=g.name)
        if subdiv: s = t.modifiers.new('s', 'SUBSURF'); s.levels = s.render_levels = subdiv
        if target: s = t.modifiers.new('d', 'DECIMATE'); s.ratio = min(1, target / max(1, sum(len(p.vertices) - 2 for p in me.polygons))); s.use_collapse_triangulate = True
        ev = t.evaluated_get(bpy.context.evaluated_depsgraph_get()); e = ev.to_mesh(); e.calc_loop_triangles(); T = np.array([x.loops for x in e.loop_triangles]); vi = np.array([l.vertex_index for l in e.loops]); uv = np.array([u.uv for u in e.uv_layers[0].data]); co = np.array([M @ v.co for v in e.vertices])
        if M.determinant() < 0: T = T[:, ::-1]
        c = T.reshape(-1); key = np.c_[vi[c], (uv[c] * 32768).round()].astype('i8'); _, a, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); P.append(co[vi[c]][a]); UV.append(uv[c][a]); F.append(inv.reshape(-1, 3) + base)
        if groups: w = np.zeros((len(co), max(groups.values()) + 1)); gn = [g.name for g in o.vertex_groups]; [w.__setitem__((v.index, groups[gn[g.group]]), w[v.index, groups[gn[g.group]]] + g.weight) for v in e.vertices for g in v.groups if gn[g.group] in groups]; W.append(w[vi[c]][a])
        base += len(a); ev.to_mesh_clear(); bpy.data.objects.remove(t)
    return np.concatenate(P), np.concatenate(F), np.concatenate(UV), np.concatenate(W) if groups else None

def model(uid):                                         # a Sketchfab model: its mesh objects and its pictures by material and slot
    clear(); f = glob.glob(f'{GLB}/{uid}*.glb')[0]; bpy.ops.import_scene.gltf(filepath=f); bpy.context.view_layer.update(); pics = {}
    for m in bpy.data.materials:
        for n in m.node_tree.nodes if m.node_tree else ():
            if n.type != 'TEX_IMAGE' or not n.image: continue
            to = {(l.to_node.type, l.to_socket.name) for s in n.outputs for l in s.links}; k = 'n' if any(t == 'NORMAL_MAP' for t, _ in to) else 'c' if ('BSDF_PRINCIPLED', 'Base Color') in to else 'r' if any(t in ('SEPARATE_COLOR', 'SEPRGB') for t, _ in to) else None
            if k: w, h = n.image.size; a = np.empty(w * h * 4, 'f4'); n.image.pixels.foreach_get(a); pics[m.name, k] = a.reshape(h, w, 4)[::-1, :, :3].copy()
    return sorted((o for o in bpy.data.objects if o.type == 'MESH' and not o.name.startswith('Icosphere')), key=lambda o: o.name), pics

# --- skeleton: the avatars share one; its finger joints are moved to those of the gloves
arm, body = avatar(DONOR[0]); names = [b.name for b in arm.data.bones if keep_bone(b.name)]; bones = [n.removeprefix('Bip01 ') for n in names]; ix = {n: i for i, n in enumerate(bones)}; par = [ix.get((arm.data.bones[n].parent.name if arm.data.bones[n].parent else '').removeprefix('Bip01 '), -1) for n in names]
bind = np.array([np.array((arm.matrix_world @ arm.data.bones[n].matrix_local).normalized()) for n in names]); gmap = {g.name: ix.get(g.name.removeprefix('Bip01 '), ix['Head']) for g in body.vertex_groups}
p, f, _, w = arrays_of([body], faces=lambda m, c: m == 'm158_body', groups=gmap); w = np.pad(w, ((0, 0), (0, len(bones) - w.shape[1]))); donor = (p, *fit.top4(w)); sk = fit.Skeleton(bones, par, bind)

objs, pics = model('e3c42c05'); rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); jt = {b.name.rsplit('_', 1)[0]: np.array(rig.matrix_world @ b.head_local) * .01 for b in rig.data.bones}
FINGERS = dict(Finger0='thumb', Finger1='point', Finger2='middle', Finger3='ring', Finger4='pink'); glove = {}
for s in 'LR':
    W, k = jt[f'{s}_wrist'], (1 if s == 'R' else -1); side = jt[f'{s}_point1'] - jt[f'{s}_pink1']
    def hand_frame(o, mid, z): x = fit.unit(mid - o); z = fit.unit(z - x * (z @ x)) * k; return fit.at(np.stack([x, np.cross(z, x), z], 1), o)
    H = bind[ix[s + ' Hand']]; q = lambda n: bind[ix[f'{s} {n}']][:3, 3]; T = hand_frame(H[:3, 3], q('Finger2'), q('Finger1') - q('Finger4')) @ np.linalg.inv(hand_frame(W, jt[f'{s}_middle1'], side))       # glove space to bind space, rigid
    lateral, palm = T[:3, :3] @ (fit.unit(side) * k), hand_frame(H[:3, 3], q('Finger2'), q('Finger1') - q('Finger4'))[:3, 1]
    for fn, g in FINGERS.items():
        J = [T[:3, :3] @ jt[f'{s}_{g}{i}'] + T[:3, 3] for i in (1, 2, 3)]; o = np.concatenate([[J[1] - J[0], J[2] - J[1]], [J[2] - J[1]]])
        z = fit.unit(np.cross(J[1] - J[0], J[2] - J[1])) if fn != 'Finger0' else fit.unit(np.cross(J[1] - J[0], J[2] - J[1])); z = z if z @ (lateral if fn != 'Finger0' else np.cross(J[1] - J[0], palm)) > 0 else -z
        if fn != 'Finger0': z = fit.unit(.35 * z + .65 * lateral)
        for i in range(3): x = fit.unit(o[i]); zz = fit.unit(z - x * (z @ x)); bind[ix[f'{s} {fn}{i or ""}']] = fit.at(np.stack([x, np.cross(zz, x), zz], 1), J[i])
    glove[s] = np.linalg.inv(T)
sk = fit.Skeleton(bones, par, bind)

meshes, texs = {}, {}
def forearm(V, J, W, s):                                # along the bone (0 elbow, 1 wrist), across it, and which vertices belong to that arm
    a, b = (bind[ix[f'{s} {n}']][:3, 3] for n in ('Forearm', 'Hand')); u = b - a; t = (V - a) @ u / (u @ u); mine = np.array([n.startswith(s) and any(k in n for k in ('UpperArm', 'Forearm', 'Hand', 'Finger')) for n in bones]); return t, V - a - t[:, None] * u, (W * mine[J]).sum(1) > .5, a, u
def emit(name, V, F, uv, J, W): meshes[name] = dict(p=V, n=fit.normals(V, F), uv=uv, j=J, w=W, i=F)
# --- gloved hands with their sleeves: fine for the camera, plain for everyone else
D = sk.stretch({f'{s} {b}': jt[f'{s}_{g}'] for s in 'LR' for b, g in (('UpperArm', 'arm'), ('Forearm', 'elbow'), ('Hand', 'wrist'))})
for s in 'LR':
    for i, n in enumerate(bones):
        if n == s + ' Hand' or n.startswith(s + ' Finger'): D[i] = glove[s]
to = {'chest': 'Spine2', **{f'{s}_{a}': f'{s} {b}' for s in 'LR' for a, b in (('arm', 'UpperArm'), ('elbow', 'Forearm'), ('wrist', 'Hand'), ('palm', 'Hand'))}, **{f'{s}_{g}{i}': f'{s} {fn}{min(i, 3) - 1 or ""}' for s in 'LR' for fn, g in FINGERS.items() for i in (1, 2, 3, 4)}}
grp = {g.name: ix[to[g.name.rsplit('_', 1)[0]]] for o in objs for g in o.vertex_groups if g.name.rsplit('_', 1)[0] in to}
for name, sub in (('arms', 1), ('hands', 0)):
    V, F, uv, w = arrays_of(objs, subdiv=sub, groups=grp); w = np.pad(w, ((0, 0), (0, len(bones) - w.shape[1]))); J, W = fit.top4(w); V = fit.unskin(V * .01, J, W, D)
    if name == 'hands': hand = np.array(['Hand' in b or 'Finger' in b for b in bones]); keep = (w[:, hand].sum(1) / w.sum(1))[F].min(1) > .02; F = F[keep]; u, inv = np.unique(F, return_inverse=True); V, uv, J, W, F = V[u], uv[u], J[u], W[u], inv.reshape(-1, 3)
    if name == 'hands':                                 # what is left of the officer's sleeve goes inside the others' own and becomes the cuff of the glove
        k = fit.islands(F)
        for s in 'LR': t, e, on, *_ = forearm(V, J, W, s); cuff = on & np.isin(k, k[on & (t < .9)]); V = V - e * (np.clip((1.0 - t) / .06, 0, 1) * .3 * on)[:, None]; uv[cuff] = uv[on & ~cuff][cKDTree(V[on & ~cuff]).query(V[cuff])[1]]
    emit(name, V, F, uv, J, W)
# black cloth in the picture is darker than any real cloth: navy sleeves, dark grey gloves
g = meshes['arms']; parts = fit.islands(g['i']); sleeve = np.isin(parts, np.unique(parts[np.abs(g['p'][:, 0]) < .35])); im = Image.new('L', (1024, 1024)); d = ImageDraw.Draw(im); [d.polygon([(u * 1024, (1 - v) * 1024) for u, v in t], fill=255) for t in g['uv'][g['i'][sleeve[g['i']].all(1)]]]
c = pics['arms', 'c'].copy(); k = np.asarray(im.filter(ImageFilter.MaxFilter(9)).resize(c.shape[1::-1]), 'f4')[..., None] / 255; lin = c ** 2.2; L = lin.mean(-1, keepdims=True); skin = np.clip((c[..., :1] - c[..., 2:] - .06) / .06, 0, 1) * (1 - k); cloth = k * (.060 + 3 * L) * [.78, .93, 1.30] + (1 - k) * (.085 + 3 * L) * [1.03, 1, .95]
def handled(c, n, much=.5):                                    # folds and seams wear light on top and stay dark below
    s = n.shape[0] / 1024; bulge = lambda r: (lambda x: x / x.std())(np.gradient(gaussian_filter(n[..., 0], r * s), axis=1) - np.gradient(gaussian_filter(n[..., 1], r * s), axis=0)); return c * np.exp(much * np.tanh(.42 * bulge(5) + .34 * bulge(1.6)))[..., None]
cloth = handled(cloth, pics['arms', 'n']); s = c.shape[0] / 1024
# the fingers came painted, from white to rust: one even skin instead, with their creases, a blush where they were red, and nails
on, Y, red = skin[..., 0], L[..., 0], lin[..., 0] / (lin[..., 1] + 1e-3); even = lambda x, r: gaussian_filter(x * on, r * s) / (gaussian_filter(on, r * s) + 1e-3) + 1e-3; spots = np.random.default_rng(5).standard_normal(Y.shape)
nail = gaussian_filter((c.min(-1) > .74) * on, 1.2 * s); crease = np.clip(Y / even(Y, 13), .3, 1.5) ** .55; blush = np.clip(red / even(red, 45) - .97, 0, .4); mottled = 1 + .03 * sum((lambda x: x / x.std())(gaussian_filter(spots, r * s)) for r in (2, 7))
flesh = (np.array([.46, .318, .232]) * (1 - blush[..., None] * [.1, .6, .65]) * mottled[..., None] * (1 - nail[..., None]) + np.array([.57, .42, .345]) * nail[..., None]) * crease[..., None]
texs['arms'] = ((flesh * skin + cloth * (1 - skin)) ** (1 / 2.2), pics['arms', 'n'], pics['arms', 'r'][..., 1] * (1 - on) + on * (.54 - .22 * nail))

# --- garments: scale and shift into metres on the floor, then the wearer's joints on the left side
GARMENTS = dict(
    hoodie=dict(uid='4fc7bc06', mats=['M_Hoodie'], s=.0102, t=(0, -.054, -.012), j={'UpperArm': (.205, .028, 1.430), 'Forearm': (.335, .030, 1.178), 'Hand': (.452, .020, .975)}),
    worn=dict(uid='7abd8855', s=.645, t=(0, 0, 1.262), j={'UpperArm': (.200, .030, 1.428), 'Forearm': (.425, .020, 1.268), 'Hand': (.648, -.062, 1.118)}, target=9000),
    army=dict(uid='5645433a', s=.66, t=(0, -.016, 1.262), j={'UpperArm': (.205, .040, 1.428), 'Forearm': (.425, .028, 1.262), 'Hand': (.655, -.052, 1.135)}),
    camo=dict(uid='004c6833', mats=['.001'], s=1, t=(0, -.02, -.005), j={'UpperArm': (.200, .030, 1.418), 'Forearm': (.405, .058, 1.225), 'Hand': (.605, .050, 1.080)}),
    vest=dict(uid='004c6833', mats=['vest_g_low__0'], s=1, t=(0, -.02, -.005), j={}, rigid=.5),
    jeans=dict(uid='4fc7bc06', mats=['M_Jeans'], s=.0102, t=(0, -.055, 0), j={'Thigh': (.094, .0, .895), 'Calf': (.135, -.012, .490), 'Foot': (.156, -.010, .100)}),
    camopants=dict(uid='004c6833', mats=['material'], s=1, t=(0, -.02, 0), j={'Thigh': (.095, .0, .895), 'Calf': (.131, -.026, .497), 'Foot': (.165, .050, .102)}),
    cargo=dict(uid='e98b41c6', mats=['Material'], cx=-4, s=.184, t=(0, -.012, .010), j={'Thigh': (.092, .0, .895), 'Calf': (.152, -.018, .480), 'Foot': (.198, -.010, .070)}, target=8000),
    denim=dict(uid='e98b41c6', mats=['Trousers3'], cx=4, s=.178, t=(0, -.052, .012), j={'Thigh': (.094, .0, .895), 'Calf': (.137, -.014, .500), 'Foot': (.168, .062, .085)}, target=8000))
trousers = dict(jeans=('hoodie', 'army'), camopants=('camo',), cargo=('worn', 'hoodie'), denim=('army', 'worn'))         # and the jackets they are worn with
def cuffs(V, J, W, end=1.045):                          # sleeves long enough to meet the gloves and wide enough to go over them
    V = V.copy()
    for s in 'LR':
        t, e, on, a, u = forearm(V, J, W, s); f = fit.unit(np.cross(u, [0, 1, 0])); g = fit.unit(np.cross(u, f)); q = np.c_[e @ f, e @ g]; last = t[on].max(); k = np.linspace(.1, last - .04, 7); c, r = [], []
        for x in k: m = on & (np.abs(t - x) < .09); lo, hi = q[m].min(0), q[m].max(0); c.append((lo + hi) / 2); r.append(np.median(np.linalg.norm(q[m] - c[-1], axis=1)))
        c, r = gaussian_filter(np.array(c), (.8, 0), mode='nearest'), gaussian_filter(np.array(r), .8, mode='nearest'); mid = np.stack([np.interp(t, k, c[:, i]) for i in (0, 1)], 1); grow = np.interp(t, k, np.maximum(1, np.interp(k, [.1, .6, 1], [.054, .051, .047]) / r)); in_ = np.clip((t - .1) / .5, 0, 1)[:, None]
        q2 = (q - mid) * (1 + (grow - 1) * in_[:, 0])[:, None] + mid * (1 - .8 * in_); x = np.clip((t - .35) / (last - .35), 0, 1); t2 = t + (end - last) * x * x * (3 - 2 * x); V[on] = (a + t2[:, None] * u + q2[:, :1] * f + q2[:, 1:] * g)[on]
    return V
for name, g in GARMENTS.items():
    objs, pics = model(g['uid']); objs = [o for o in objs if not g.get('mats') or o.data.materials[0].name in g['mats']]; tri = sum(len(p.vertices) - 2 for o in objs for p in o.data.polygons)
    parts = [arrays_of([o], target=int(g['target'] * sum(len(p.vertices) - 2 for p in o.data.polygons) / tri) if g.get('target') and tri > g['target'] else 0) for o in objs]; n = np.cumsum([0] + [len(x[0]) for x in parts]); V = np.concatenate([x[0] for x in parts]); F = np.concatenate([x[1] + k for x, k in zip(parts, n)]); uv = np.concatenate([x[2] for x in parts])
    V[:, 0] -= g.get('cx', 0); V = V * g['s'] + np.array(g['t']); D = sk.stretch({f'{s} {b}': (x if s == 'L' else -x, y, z) for b, (x, y, z) in g['j'].items() for s in 'LR'}); J, W = fit.borrow(V, F, (fit.skin(*donor, D), *donor[1:]), len(bones), smooth=16)
    side = np.array([-1 if b.startswith('R ') else 1 if b.startswith('L ') else 0 for b in bones])                     # an arm or a leg never pulls on cloth of the other side
    if name in trousers: X = np.zeros((len(V), len(bones))); np.add.at(X, (np.arange(len(V))[:, None], J), W); X[(side[None] * V[:, :1]) < -.012] *= 0; X[:, [ix[b] for b in bones if any(t in b for t in ('Hand', 'Finger', 'Forearm', 'UpperArm', 'Clavicle'))]] = 0; X += 1e-9 * (np.arange(len(bones)) == 0); J, W = fit.top4(X)
    if g.get('rigid'): X = np.zeros((len(V), len(bones))); np.add.at(X, (np.arange(len(V))[:, None], J), W); X[:, [i for i, b in enumerate(bones) if b not in ('Spine', 'Spine1', 'Spine2', 'Pelvis')]] = 0; X += 1e-6 * (np.arange(len(bones)) == ix['Spine2']); J, W = fit.top4(X)
    V = fit.unskin(V, J, W, D)
    if 'Hand' in g['j']: V = cuffs(V, J, W)
    if name in trousers:                                # tucked in: nothing of them comes through the jackets
        N = fit.normals(V, F); V -= N * np.clip((V[:, 2:] - .93) / .04, 0, 1) * .016; r = np.hypot(V[:, 0], V[:, 1]); need = np.zeros(len(V))
        for o in trousers[name]:
            tree = BVHTree.FromPolygons(meshes[o]['p'].tolist(), meshes[o]['i'].tolist())
            for i in np.nonzero(V[:, 2] > .88)[0]: hit = tree.ray_cast(Vector((0, 0, V[i, 2])), Vector((V[i, 0], V[i, 1], 0)) / r[i])[3]; need[i] = max(need[i], r[i] - hit + .010 if hit else 0)
        c = cKDTree(V); d, i = c.query(V, k=60); V[:, :2] *= 1 - (np.maximum(0, need[i] * (1 - d / .05)).max(1) / r)[:, None]
    emit(name, V, F, uv, J, W); m = objs[0].data.materials[0].name; r = pics.get((m, 'r')); texs[name] = (pics[m, 'c'], pics[m, 'n'], r[..., 1] if r is not None else None); print(name, len(V), len(F), V.min(0).round(3), V.max(0).round(3))

# --- boots: one scanned right boot, mirrored for the other foot; toes turned out like the avatar's
objs, pics = model('bf94969c'); o = objs[0]; Mi = np.linalg.inv(np.array(o.matrix_world)); V, F, uv, _ = arrays_of([o]); V = (np.c_[V, np.ones(len(V))] @ Mi[:3].T - [-35, 39, -1.7]) * .00313; a = np.radians(-6.5); V = V @ np.array([[np.cos(a), -np.sin(a), 0], [np.sin(a), np.cos(a), 0], [0, 0, 1]]).T + [-.110, .099, 0]
V[:, :2] -= (V[:, :2] - [-.117, .034]) * np.clip((V[:, 2:] - .075) / .07, 0, 1) * .36                                 # the shaft goes up the trouser leg
X = np.zeros((len(V), len(bones))); toe = np.clip((-.075 - V[:, 1]) / .05, 0, 1) * np.clip((.09 - V[:, 2]) / .03, 0, 1); calf = np.clip((V[:, 2] - .11) / .06, 0, 1) * .6; X[:, ix['R Toe0']] = toe; X[:, ix['R Calf']] = calf; X[:, ix['R Foot']] = 1 - toe - calf; J, W = fit.top4(X)
swap = np.array([ix[b.replace('R ', 'L ')] for b in bones]); emit('boots', np.concatenate([V, V * [-1, 1, 1]]), np.concatenate([F, F[:, ::-1] + len(V)]), np.concatenate([uv, uv]), np.concatenate([J, swap[J]]), np.concatenate([W, W])); texs['boots'] = (pics['defaultMat1', 'c'], pics['defaultMat1', 'n'], pics['defaultMat1', 'r'][..., 1])

def pale(c): g = c.mean(2, keepdims=True); return g + (c - g) * .36          # between black cloth and through the camera, the photographs would come out orange
# --- heads: a photographed face shows through the eye openings, the rest of it shrinks away under the mask
EYES = np.array([[.0325, -.097, 1.686], [-.0325, -.097, 1.686]])
def rigid(V, *on): X = np.zeros((len(V), len(bones))); [X.__setitem__((slice(None), ix[b]), k) for b, k in on]; return fit.top4(X)
def skirt(V, F, uv):                                    # the neck goes on down into the collar
    g = fit.weld(V); G = g[F]; e = np.concatenate([G[:, [0, 1]], G[:, [1, 2]], G[:, [2, 0]]]); v = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); k = np.sort(e, 1); _, i, n = np.unique(k, axis=0, return_index=True, return_counts=True); v = v[i[n == 1]]; v = v[V[v][..., 2].max(1) < 1.566]; a = len(V); P = V[v].reshape(-1, 3) * [1.12, 1.12, 1] - [0, 0, .07]
    q = np.arange(len(v)) * 2 + a; return np.concatenate([V, P]), np.concatenate([F, np.stack([v[:, 1], v[:, 0], q], 1), np.stack([v[:, 1], q, q + 1], 1)]), np.concatenate([uv, uv[v].reshape(-1, 2)])
def headgear(V, F, uv): t = np.clip((1.60 - V[:, 2]) / .10, 0, 1); return V, F, uv, *rigid(V, ('Head', 1 - t), ('Neck', t))
for name, uid, mats, c, to, s in (('slit', '01ba582b', None, (0, -.088, .045), (0, -.112, 1.689), (.98, 1, .98)), ('knit', '5d27468e', None, (.0005, -.083, 1.670), (0, -.106, 1.687), (1.0, 1.06, 1.04)), ('hood', '004c6833', ['.003'], (0, 0, 1.60), (0, -.024, 1.60), (1.03, 1.04, 1.02))):
    objs, pics = model(uid); m = mats[0] if mats else objs[0].data.materials[0].name; V, F, uv, _ = arrays_of(objs, mats); V = (V - np.array(c)) * np.array(s) + np.array(to); V[:, 1] -= np.clip((1.55 - V[:, 2]) / .06, 0, 1.4) * np.clip(-V[:, 1] / .02, 0, 1) * (.032 if name == 'slit' else 0); emit(name, *headgear(V, F, uv)); r = pics.get((m, 'r')); texs[name] = (pics[m, 'c'], pics[m, 'n'], r[..., 1] if r is not None else None)
for k, (rel, key) in enumerate(FACES):
    a, o = avatar(rel); V, F, uv, _ = arrays_of([o], faces=lambda m, c: m == key + '_head'); q = V[:, None] - EYES[None]; q[..., 2] *= np.where(q[..., 2] < 0, 1.8, 1.15); q[..., 1] *= .8; d = np.linalg.norm(q, axis=2).min(1); hide = np.clip((d - .027) / .014, 0, 1) * np.clip((V[:, 2] - 1.555) / .03, 0, 1); V = V - fit.normals(V, F) * (hide * .016)[:, None]; V[:, :2] = (V[:, :2] - [0, .03]) * (1 - .25 * np.clip((1.585 - V[:, 2:]) / .03, 0, 1)) + [0, .03]
    F = F[(d[F].min(1) < .052) & (V[F][..., 1].min(1) < -.05) | (V[F][..., 2].min(1) < 1.575)]; u, inv = np.unique(F, return_inverse=True); emit(f'face{k}', *headgear(*skirt(V[u], inv.reshape(-1, 3), uv[u]))); im = lambda s: np.asarray(Image.open(f'{RB}{rel}/Textures/{key}_head_{s}.tga').convert('RGB').resize((512, 512), Image.LANCZOS), 'f4') / 255; texs[f'face{k}'] = (pale(im('color')), im('normal'), .78 - .5 * im('specular').mean(-1))

# --- pictures: printed names, badges and logos are painted out with cloth from the same garment
def clone(a, box, off):
    """Poisson clone: keeps the gradients of the source patch and the colours around the hole."""
    from scipy.sparse import coo_matrix, linalg
    x0, y0, x1, y1 = box; h, w = y1 - y0, x1 - x0; I = np.arange(h * w).reshape(h, w); hole = a[y0 - 1:y1 + 1, x0 - 1:x1 + 1]; src = a[y0 + off[1] - 1:y1 + off[1] + 1, x0 + off[0] - 1:x1 + off[0] + 1]
    r, c, v = [I.ravel()], [I.ravel()], [np.full(h * w, 4.)]; b = 4 * src[1:-1, 1:-1] - src[:-2, 1:-1] - src[2:, 1:-1] - src[1:-1, :-2] - src[1:-1, 2:]; b = b.copy()
    for p, q in ((I[1:], I[:-1]), (I[:-1], I[1:]), (I[:, 1:], I[:, :-1]), (I[:, :-1], I[:, 1:])): r.append(p.ravel()); c.append(q.ravel()); v.append(np.full(p.size, -1.))
    b[0] += hole[0, 1:-1]; b[-1] += hole[-1, 1:-1]; b[:, 0] += hole[1:-1, 0]; b[:, -1] += hole[1:-1, -1]; A = linalg.splu(coo_matrix((np.concatenate(v), (np.concatenate(r), np.concatenate(c)))).tocsc()); a[y0:y1, x0:x1] = np.stack([A.solve(b[..., k].ravel()).reshape(h, w) for k in range(3)], -1)
def laid(name, k=1024):
    """For every pixel of a garment's picture the point of the cloth under it and the two ways the picture runs there, right and up; and which pixels are cloth."""
    g, P, cross = meshes[name], np.full((k, k, 9), np.nan), lambda p, q: p[..., 0] * q[..., 1] - p[..., 1] * q[..., 0]
    for t in g['i']:
        a, b, c = g['uv'][t] * [k, -k] + [0, k]; lo, hi = np.maximum(np.floor(np.min([a, b, c], 0)).astype(int), 0), np.minimum(np.ceil(np.max([a, b, c], 0)).astype(int) + 1, k); y, x = np.mgrid[lo[1]:hi[1], lo[0]:hi[0]]; area = cross(b - a, c - a)
        if abs(area) < 1e-9 or not y.size: continue
        q = np.stack([x + .5, y + .5], -1); u, v = cross(q - a, c - a) / area, cross(b - a, q - a) / area; m = (u > -.02) & (v > -.02) & (u + v < 1.02); p = g['p'][t]; P[y[m], x[m]] = np.c_[np.stack([1 - u - v, u, v], -1)[m] @ p, np.tile((fit.unit(np.linalg.solve(np.stack([b - a, c - a]), p[1:] - p[0])) * [[1], [-1]]).ravel(), (m.sum(), 1))]
    on = ~np.isnan(P[..., 0]); return P[tuple(distance_transform_edt(~on, return_distances=False, return_indices=True))], on
def woodland(name, k=1024):
    """The net printed on these clothes gives way to the four colours of old army uniforms, painted in space so that the pattern runs on over every seam."""
    P = laid(name, k)[0][..., :3]; rng = np.random.default_rng(7)
    def blobs(cell): n = gaussian_filter(rng.normal(size=(64, 64, 64)), 1, mode='wrap'); return map_coordinates(n / n.std(), (P / cell * [1, 1, 1.7]).reshape(-1, 3).T, order=1, mode='grid-wrap').reshape(k, k)
    fine = .30 * blobs(.011) + .16 * blobs(.0045); out = np.full((k, k, 3), [.47, .45, .37])
    for tone, cell, least in (([.28, .30, .23], .030, -.55), ([.30, .26, .21], .026, .28), ([.13, .13, .12], .020, .95)): s = np.clip((blobs(cell) + fine - least) / .10 + .5, 0, 1)[..., None]; out = out * (1 - s) + np.array(tone) * s
    return out * (1 + .05 * blobs(.05) + .035 * blobs(.002))[..., None]
for n in ('camo', 'camopants', 'hood'): texs[n] = (woodland(n), *texs[n][1:])
# the plain blue trousers take the folds and the fading of the photographed jeans, each pixel from the nearest point of theirs
small = lambda a: np.stack([np.asarray(Image.fromarray(a[..., i].astype('f4')).resize((1024, 1024), Image.LANCZOS)) for i in range(3)], -1); (A, _), (B, on) = laid('denim'), laid('jeans'); near = np.argwhere(on)[cKDTree(B[on][:, :3]).query(A[..., :3].reshape(-1, 3))[1]]; take = lambda a: a[near[:, 0], near[:, 1]].reshape(1024, 1024, -1)
c, n = (small(a) for a in texs['jeans'][:2]); fold = take((n[..., :1] * 2 - 1) * B[..., 3:6] + (n[..., 1:2] * 2 - 1) * B[..., 6:]); fade = take(gaussian_filter(c.mean(-1), .7)[..., None]) ** 2.2; c, n = (small(a) for a in texs['denim'][:2])
n[..., :2] += .75 * np.stack([(fold * A[..., 3:6]).sum(-1), (fold * A[..., 6:]).sum(-1)], -1); g = c.mean(-1, keepdims=True); texs['denim'] = ((g + (c - g) * .45) * np.clip(fade / np.median(fade), .1, 5) ** .36, n, None)          # and not that blue
c, n = (small(a) for a in texs['cargo'][:2]); texs['cargo'] = (handled(c, n, .13), n, None)
c = texs['vest'][0]; texs['vest'] = (c * np.minimum(1, .25 / np.maximum(c.max(-1, keepdims=True), .01)), *texs['vest'][1:])          # white net and white patches on the vest sink into its dark cloth
HOLES = dict(hoodie=[((196, 222, 404, 434), (440, -143))], army=[((636, 402, 718, 458), (-576, -154)), ((712, 482, 780, 522), (-640, -220)), ((484, 874, 558, 952), (76, 0)), ((334, 490, 374, 511), (-250, -250))], worn=[((10, 326, 84, 372), (240, -206))], knit=[((60, 884, 138, 1000), (82, 0))])
SIZE = dict(arms=2048, slit=512, hood=512, face0=512, face1=512)
for name, (c, n, r) in texs.items():
    k = SIZE.get(name, 1024); n = n.copy(); fitted = lambda a: np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype('u1')).resize((k, k), Image.LANCZOS)); n[..., 2] = np.clip(r, .25, 1) if r is not None else .92
    for box, off in HOLES.get(name, ()): clone(c, box, off); clone(n, box, off)
    if name == 'army':                                  # left unpainted beside the zip, where a fold opens: the cloth around it runs on
        y, x = np.mgrid[:1024, :1024]; bare = gaussian_filter(((c.mean(-1) > .29) & (x > 553) & (x < 636) & (y > 256) & (y < 452)).astype(float), 1.5) > .15; grown = lambda a: gaussian_filter(a * ~bare, 13) / gaussian_filter((~bare).astype(float), 13); grain = c - np.stack([gaussian_filter(c[..., i], 13) for i in range(3)], -1)
        for i in range(3): c[..., i] = np.where(bare, grown(c[..., i]) + np.roll(grain[..., i], 440, 1), c[..., i])
        n[..., 2] = np.where(bare, grown(n[..., 2]), n[..., 2])
    for a, suf in ((c, 'c'), (n, 'n')): Image.fromarray(fitted(a)).save(f'{OUT}p_{name}_{suf}.jpg', quality=86, subsampling=0, optimize=True)

def whole(w): q = (w * 255).round().astype(int); q[np.arange(len(q)), q.argmax(1)] += 255 - q.sum(1); return q.astype('u1')                # weights that add up to less than one pull a vertex off the surface
def yup(a): return np.stack([a[..., 0], a[..., 2], -a[..., 1]], -1)                                                    # Blender Z-up to three.js Y-up
arrays, meta = {}, dict(bones=bones, parents=[int(p) for p in par], mesh={k: len(g['i']) for k, g in meshes.items()}); local = np.array([(np.linalg.inv(bind[q]) if q >= 0 else np.eye(4)) @ bind[i] for i, q in enumerate(par)])
arrays['rest.q'] = np.array([(lambda q: (q.x, q.y, q.z, q.w))(Matrix(m.tolist()).to_quaternion()) for m in local], 'f4'); arrays['rest.t'] = local[:, :3, 3].astype('f4')
for k, g in meshes.items(): arrays |= {f'{k}.p': yup(g['p']).astype('f4'), f'{k}.n': (yup(g['n']) * 127).round().astype('i1'), f'{k}.uv': g['uv'].astype('f4'), f'{k}.j': g['j'].astype('u1'), f'{k}.w': whole(g['w']), f'{k}.i': g['i'].reshape(-1).astype('u2')}
pack.write(OUT + 'people.json', meta, arrays); print(meta['mesh'], sum(meta['mesh'].values()))
