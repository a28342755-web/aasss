"""Props and stones from Poly Haven (CC0): thins the meshes into scans.npz and packs their maps into texture layers.
python scans.py <folder with one folder per model> <folder with the surface photos>"""
import json, os, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__)); NPZ = os.path.join(HERE, 'scans.npz'); SPAN = 4      # texture coordinates run 0..SPAN "metres" across a layer
SHEETS = [['lambert1'], ['korean_public_payphone_01'], ['korean_fire_extinguisher_01_body', 'korean_fire_extinguisher_01_paper', 'trashbag', 'cardboard_box_01'],
          ['television_02', 'plastic_monobloc_chair_01', 'metal_stool_02', 'vintage_crutches_01'], ['wall_clock', 'medical_box', 'security_camera_01', 'power_box_01'], ['moon_rock_01', 'moon_rock_04', 'moon_rock_05', 'moon_rock_06']]
# lambert1 is the wheelchair's only material
SLOT = {m: (i + 1, k % 2, k // 2, 1 if len(s) == 1 else 2) for i, s in enumerate(SHEETS) for k, m in enumerate(s)}      # material: layer, column, row, slots per side
TRIS = dict(wheelchair_01=12000, korean_public_payphone_01=7000, korean_fire_extinguisher_01=4500, trashbag=2600, cardboard_box_01=2200, television_02=2300, plastic_monobloc_chair_01=3300, metal_stool_02=3000, vintage_crutches_01=2600,
            wall_clock=1700, medical_box=2200, security_camera_01=3200, power_box_01=4200, moon_rock_01=300, moon_rock_04=300, moon_rock_05=300, moon_rock_06=300)
STONES = [m for m in SHEETS[5]]

def maps(folder, name):                                                # material: (colour, OpenGL normal, occlusion-roughness-metal)
    g = json.load(open(f'{folder}/{name}/{name}.gltf')); pic = lambda t: np.asarray(__import__('PIL.Image').Image.open(f"{folder}/{name}/{g['images'][g['textures'][t['index']]['source']]['uri']}").convert('RGB'), 'f4') / 255
    return {m['name']: (pic(m['pbrMetallicRoughness']['baseColorTexture']), pic(m['normalTexture']), pic(m['pbrMetallicRoughness']['metallicRoughnessTexture'])) for m in g['materials'] if m['name'] in SLOT}

def meshes(folder, name, tris, tex):
    import bpy
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    bpy.ops.import_scene.gltf(filepath=f'{folder}/{name}/{name}.gltf'); obs = [o for o in bpy.data.objects if o.type == 'MESH']; full = sum(len(o.data.polygons) for o in obs); out = {}
    for o in obs:
        if full > tris: d = o.modifiers.new('d', 'DECIMATE'); d.ratio = tris / full; d.use_collapse_triangulate = True
        me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); me.transform(o.matrix_world); me.attributes.remove(me.attributes['custom_normal']) if 'custom_normal' in me.attributes else None
        me.shade_smooth(); me.set_sharp_from_angle(angle=.9); me.calc_loop_triangles(); n = len(me.loops); L = np.zeros(n, int); me.loops.foreach_get('vertex_index', L); P = np.zeros(len(me.vertices) * 3); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3)[L]
        N = np.zeros(n * 3); me.corner_normals.foreach_get('vector', N); N = N.reshape(-1, 3); UV = np.zeros(n * 2); me.uv_layers[0].data.foreach_get('uv', UV); UV = UV.reshape(-1, 2); F = np.zeros(len(me.loop_triangles) * 3, int); me.loop_triangles.foreach_get('loops', F); F = F.reshape(-1, 3); M = np.zeros(len(F), int); me.loop_triangles.foreach_get('material_index', M)
        for i, mat in enumerate(m.name.split('.')[0] for m in o.data.materials):
            f = F[M == i]
            if mat not in SLOT or not len(f): continue
            uv = UV[f] - np.floor(UV[f].mean(1, keepdims=True)); arm = tex[mat][2]; h, w = arm.shape[:2]; c = np.concatenate([uv, uv.mean(1, keepdims=True)], 1).clip(0, .999); metal = arm[((1 - c[..., 1]) * h).astype(int).clip(0, h - 1), (c[..., 0] * w).astype(int), 2].mean(1) > .5
            sheet, a, b, k = SLOT[mat]; uv = (uv.clip(0, 1) + [a, b]) / k * SPAN
            for q in (0, 1):
                if (metal == q).any(): out.setdefault(f'scan{sheet}' + 'm' * q, []).append(np.concatenate([P[f], N[f], uv], 2)[metal == q].reshape(-1, 8))
    return {m: np.unique(np.round(np.concatenate(v), 5), axis=0, return_inverse=True) for m, v in out.items()}

if __name__ == '__main__':
    from PIL import Image
    folder, photos = sys.argv[1:3]; tex, arr = {}, {}
    for n, t in TRIS.items():
        tex |= maps(folder, n)
        for suffix, budget in (('', t), ('s', 80)) if n in STONES else (('', t),):
            for m, (V, ix) in meshes(folder, n, budget, tex).items():
                if n in STONES: V[:, :3] -= (V[:, :3].max(0) + V[:, :3].min(0)) / 2; V[:, :3] /= np.abs(V[:, :3]).max()                # stones are placed by size
                arr[f'{n}{suffix}/{m}/v'] = V.astype('f4'); arr[f'{n}{suffix}/{m}/f'] = ix.reshape(-1, 3).astype('u2'); print(n + suffix, m, len(V), 'vertices', len(ix) // 3, 'triangles', V[:, :3].min(0).round(2), V[:, :3].max(0).round(2))
    from materials import OUT
    half = lambda a: a.reshape(a.shape[0] // 2, 2, a.shape[1] // 2, 2, 3).mean((1, 3))
    def write(name, col, nor, rough): Image.fromarray((col.clip(0, 1) * 255 + .5).astype('u1')).save(f'{OUT}/{name}_c.jpg', quality=88, subsampling=0); Image.fromarray((np.dstack([nor[..., :2], rough]).clip(0, 1) * 255 + .5).astype('u1')).save(f'{OUT}/{name}_n.jpg', quality=86, subsampling=0)
    for i, s in enumerate(SHEETS):
        C, N, R = np.zeros((1024, 1024, 3), 'f4') + .4, np.zeros((1024, 1024, 3), 'f4') + .5, np.zeros((1024, 1024), 'f4') + .7
        for m in s:
            c, n, arm = tex[m]; _, a, b, k = SLOT[m]
            if k == 2: c, n, arm = half(c), half(n), half(arm)
            r = np.s_[(k - 1 - b) * 1024 // k:(k - b) * 1024 // k, a * 1024 // k:(a + 1) * 1024 // k]; C[r], N[r], R[r] = c * (.35 + .65 * arm[..., :1]), n, arm[..., 1]
        write(f'scan{i + 1}', C, N, R)
    p = lambda k: Image.open(f'{photos}/rubble_{k}.jpg'); write('debris', np.asarray(p('Diffuse').convert('RGB'), 'f4') / 255, np.asarray(p('nor_gl').convert('RGB'), 'f4') / 255, np.asarray(p('Rough').convert('L'), 'f4') / 255)
    h = np.asarray(p('Displacement').convert('F')); h = (h - h.min()) / (h.max() - h.min()); arr['debris'] = (h.reshape(128, 8, 128, 8).mean((1, 3)) * 255).astype('u1'); np.savez_compressed(NPZ, **arr); print(os.path.getsize(NPZ) >> 10, 'KB')
