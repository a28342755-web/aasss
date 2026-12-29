"""Builds assets/people.json and its textures from Microsoft Rocketbox (MIT): four suspects, first-person arms, mocap clips, grip poses.
usage: python characters.py <Microsoft-Rocketbox checkout>"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh  # bpy first: it provides bmesh
import numpy as np
from mathutils import Matrix, Vector
from PIL import Image
import pack, rig

RB = sys.argv[-1] + '/Assets/'; OUT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + '/assets/'
MASK = ('Professions/Police_Male_02', 'm158')
SUSPECTS = [('Adults/Male_Adult_18', 'm023'), ('Adults/Male_Adult_07', 'm013'), ('Adults/Male_Adult_11', 'm001'), MASK]
CLIPS = dict(idle='static/m_idle_nervous_01', look='static/m_idle_look_around_01', crouch='static/m_crouch_idle', crouch_in='xy/m_crouch_in',
             crouch_out='xy/m_crouch_out', walk='xy/m_walk_fast_01', stalk='xy/m_walk_slow_01', run='xy/m_run_neutral_01', sprint='xy/m_run_fast_01', limp='xy/m_walk_bruised')
MAXFRAMES = 300

def load(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=path)
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    mesh = next((o for o in bpy.data.objects if o.type == 'MESH' and 'hipoly' in o.name), None)
    return arm, mesh

def keep_bone(n):  # drop the facial rig and end nubs, their weights go to the head
    n = n.removeprefix('Bip01 ')
    return n.split(' ')[-1].rstrip('0123456789') in ('Pelvis', 'Spine', 'Neck', 'Head', 'Clavicle', 'UpperArm', 'Forearm', 'Hand', 'Finger', 'Thigh', 'Calf', 'Foot', 'Toe')

def locals_of(arm, bones):  # local rotation and translation of every kept bone, in metres
    pb = arm.pose.bones; S = arm.matrix_world.to_scale().x; root = arm.matrix_world.to_quaternion().to_matrix().to_4x4()
    q, t = np.zeros((len(bones), 4), 'f4'), np.zeros((len(bones), 3), 'f4')
    for i, n in enumerate(bones):
        b = pb[n]; m = (pb[parent_of[n]].matrix.inverted() @ b.matrix) if parent_of[n] else root @ b.matrix
        r = m.to_quaternion(); q[i] = (r.x, r.y, r.z, r.w); t[i] = m.translation * S if parent_of[n] else (arm.matrix_world @ b.matrix).translation   # the armature object itself carries the pelvis
    return q, t

def geometry(arm, obj, keep, subdiv=0):
    """Welded, triangulated geometry of the faces `keep(face, material name, centre)` accepts: world position, normal, uv, 4 bone weights."""
    mats = [m.name for m in obj.data.materials]; bm = bmesh.new(); bm.from_mesh(obj.data)
    M = obj.matrix_world
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not keep(f, mats[f.material_index], M @ f.calc_center_median())], context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    me = bpy.data.meshes.new('t'); bm.to_mesh(me); tmp = bpy.data.objects.new('t', me); bpy.context.scene.collection.objects.link(tmp)
    for g in obj.vertex_groups: tmp.vertex_groups.new(name=g.name)
    if subdiv: m = tmp.modifiers.new('s', 'SUBSURF'); m.levels = m.render_levels = subdiv
    ev = tmp.evaluated_get(bpy.context.evaluated_depsgraph_get()); e = ev.to_mesh(); e.calc_loop_triangles()
    names = [g.name for g in obj.vertex_groups]; uv = e.uv_layers[0].data; N = M.to_3x3().inverted().transposed(); seen = {}; P, NN, UV, J, W, I = [], [], [], [], [], []
    for p in e.polygons: p.use_smooth = True
    for tri in e.loop_triangles:
        for li in tri.loops:
            v = e.loops[li].vertex_index; u = uv[li].uv; k = (v, round(u.x, 5), round(u.y, 5))
            if k not in seen:
                seen[k] = len(P); vv = e.vertices[v]; P.append(M @ vv.co); NN.append((N @ e.corner_normals[li].vector).normalized()); UV.append((u.x, u.y))
                w = {}
                for g in vv.groups:
                    n = names[g.group]; n = n if n in index else 'Bip01 Head'; w[index[n]] = w.get(index[n], 0) + g.weight
                w = sorted(w.items(), key=lambda a: -a[1])[:4]; s = sum(a[1] for a in w) or 1; w += [(0, 0)] * (4 - len(w))
                J.append([a[0] for a in w]); W.append([a[1] / s for a in w])
            I.append(seen[k])
    ev.to_mesh_clear(); bpy.data.objects.remove(tmp)
    return dict(p=np.array(P, 'f4'), n=np.array(NN, 'f4'), uv=np.array(UV, 'f4'), j=np.array(J, 'u1'), w=np.array(W, 'f4'), i=np.array(I, 'u4'))

def yup(a): return np.stack([a[..., 0], a[..., 2], -a[..., 1]], -1)  # Blender Z-up to three.js Y-up
def merge(parts):
    out, base = {k: [] for k in 'p n uv j w i'.split()}, 0
    for g in parts:
        for k in out: out[k].append(g[k] + base if k == 'i' else g[k])
        base += len(g['p'])
    return {k: np.concatenate(v) for k, v in out.items()}

arrays, meta = {}, {'clips': {}, 'poses': {}, 'mesh': {}}
def emit(name, g):
    arrays.update({f'{name}.p': yup(g['p']), f'{name}.n': (yup(g['n']) * 127).round().astype('i1'), f'{name}.uv': g['uv'], f'{name}.j': g['j'],
                   f'{name}.w': (g['w'] * 255).round().astype('u1'), f'{name}.i': g['i'].astype('u4' if len(g['p']) > 65535 else 'u2')})
    meta['mesh'][name] = len(g['i']) // 3

# --- skeleton, first-person arms and grip poses from the masked avatar
arm, mesh = load(f'{RB}Avatars/{MASK[0]}/Export/Police_Male_02.fbx')
bones = [b.name for b in arm.data.bones if keep_bone(b.name)]; index = {n: i for i, n in enumerate(bones)}
parent_of = {n: (arm.data.bones[n].parent.name if arm.data.bones[n].parent and arm.data.bones[n].parent.name in index else None) for n in bones}
rq, rt = locals_of(arm, bones)
meta['bones'] = [n.removeprefix('Bip01 ') for n in bones]; meta['parents'] = [index.get(parent_of[n], -1) for n in bones]
arrays['rest.q'], arrays['rest.t'] = rq, rt
is_arm = [any(t in g.name for t in ('UpperArm', 'Forearm', 'Hand', 'Finger')) for g in mesh.vertex_groups]
armv = {v.index for v in mesh.data.vertices if sum(g.weight for g in v.groups if is_arm[g.group]) > .45}
emit('arms', geometry(arm, mesh, lambda f, m, c: m == 'm158_body' and all(v.index in armv for v in f.verts), 1))
hood = geometry(arm, mesh, lambda f, m, c: m == 'm158_head' and c.z < 1.785 and c.y < .035)
mask = geometry(arm, mesh, lambda f, m, c: m == 'm158_head')
for name, web, pitch in (('aim', (-.015, -.47, 1.40), 0), ('ready', (-.03, -.36, 1.13), -48)):
    rig.two_hand_pose(arm, Vector(web), pitch); q, _ = locals_of(arm, bones); arrays[f'pose.{name}'] = q; meta['poses'][name] = web

# --- suspects: the photographed balaclava replaces every head
for k, (rel, key) in enumerate(SUSPECTS):
    a, o = load(f'{RB}Avatars/{rel}/Export/{rel.split("/")[1]}.fbx')
    body = geometry(a, o, lambda f, m, c: m == f'{key}_body')
    neck = geometry(a, o, lambda f, m, c: m == f'{key}_head' and c.z < 1.535) if key != 'm158' else None
    emit(f'body{k}', body); emit(f'head{k}', hood if key == 'm023' else mask)
    if neck and len(neck['i']): emit(f'neck{k}', neck)

# --- mocap clips, resampled to int16 quaternions plus the pelvis path
for name, f in CLIPS.items():
    d, b = f.split('/'); a, _ = load(f'{RB}Animations/all_animations_max_motextr_{d}/{b}.max.fbx')
    lo, hi = (int(x) for x in bpy.data.actions[0].frame_range); hi = min(hi, lo + MAXFRAMES - 1); Q, T = [], []
    for fr in range(lo, hi + 1):
        bpy.context.scene.frame_set(fr); q, t = locals_of(a, bones); Q.append(q); T.append(t[0])
    Q, T = np.array(Q), np.array(T)
    for i in range(1, len(Q)): Q[i][(Q[i] * Q[i - 1]).sum(-1) < 0] *= -1
    arrays[f'clip.{name}.q'] = (Q * 32767).round().astype('i2'); arrays[f'clip.{name}.t'] = T.astype('f4')
    meta['clips'][name] = len(Q)
pack.write(OUT + 'people.json', meta, arrays); print(meta['mesh'], meta['clips'])

# --- textures: colour as is; normal x, y with roughness (from the specular map) packed in blue
def tex(rel, key, part, name, size, grade=lambda a: a):
    im = lambda s: np.asarray(Image.open(f'{RB}Avatars/{rel}/Textures/{key}_{part}_{s}.tga').convert('RGB').resize((size, size), Image.LANCZOS), 'f4') / 255
    c, n, s = grade(im('color')), im('normal'), im('specular').mean(-1)
    n[..., 2] = np.clip(.93 - .55 * s, .3, 1)
    for a, suf in ((c, 'c'), (n, 'n')): Image.fromarray((np.clip(a, 0, 1) * 255).round().astype('u1')).save(f'{OUT}p_{name}_{suf}.jpg', quality=88, subsampling=0, optimize=True)
def dark_hoodie(a):  # charcoal instead of beige, picked by hue: folds are dyed too, skin (redder) and trousers (neutral) are not
    lum = a.mean(-1, keepdims=True); w = (a[..., :1] - a[..., 2:]) / np.maximum(lum, .02)
    m = np.clip((w - .06) / .03, 0, 1) * np.clip((.36 - w) / .06, 0, 1); return a * (1 - m) + lum * np.array([.36, .37, .40]) * m
def black_shirt(a):  # the shirt under the jacket; the hands sit in the bottom sixth of the sheet
    r = a[..., :1] - a[..., 2:]; m = np.clip((r - .07) / .06, 0, 1); m[int(len(a) * .82):] = 0; lum = a.mean(-1, keepdims=True)
    return a * (1 - m) + lum * np.array([.42, .42, .46]) * m
def no_badge(a):  # paint out every yellow service patch
    m = (a[..., 0] - a[..., 2] > .13)[..., None]; m[int(len(a) * .8):] = False
    from scipy.ndimage import binary_dilation, gaussian_filter
    m = gaussian_filter(binary_dilation(m[..., 0], iterations=max(2, len(a) // 110)).astype('f4'), 2)[..., None]
    return a * (1 - m) + np.array([.085, .085, .088]) * m
def dark_seam(a):  # white stitching of the balaclava dyed like the cloth; the eyeball sits in the top middle of the sheet
    n = len(a); lum = a.mean(-1); m = (lum > .15) & (a.max(-1) - a.min(-1) < .1); m[:n // 8, int(n * .41):int(n * .59)] = False
    return a * np.where(m, .125 / np.maximum(lum, .125), 1)[..., None]
for k, ((rel, key), g) in enumerate(zip(SUSPECTS, (dark_hoodie, black_shirt, lambda a: a, no_badge))):
    tex(rel, key, 'body', f'body{k}', 1024, g)
    if key != 'm158': tex(rel, key, 'head', f'neck{k}', 256)
tex(*MASK, 'head', 'mask', 512, dark_seam); tex(*MASK, 'body', 'arms', 2048)
