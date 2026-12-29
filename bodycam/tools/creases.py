"""How closed in every point of clothes and hands is: rays cast from the finished meshes, the hands in the pose that holds the pistol. Last step after grips.py; adds <mesh>.o to people.json, for the hands as pairs: shade of the open hand, and what holding the pistol adds to it.
    OUT=<folder with people.json> python creases.py          (bpy)"""
import base64, json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import bpy  # it provides mathutils
import numpy as np
from mathutils.bvhtree import BVHTree
from scipy.sparse import coo_matrix
from scipy.spatial.transform import Rotation as Ro
import fit, pack

OUT = os.environ.get('OUT', HERE + '/../assets')
def load(p): d = json.load(open(p)); return d['meta'], {k: np.frombuffer(base64.b64decode(b), t).copy() for k, (t, b) in d['arrays'].items()}
meta, A = load(OUT + '/people.json'); gm, ga = load(HERE + '/../assets/gun.json'); ix = {b: i for i, b in enumerate(meta['bones'])}; Z = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], float)          # three.js Y-up to Blender Z-up, in which the bones are kept
LOCAL = [fit.at(Ro.from_quat(q).as_matrix(), t) for q, t in zip(A['rest.q'].reshape(-1, 4), A['rest.t'].reshape(-1, 3))]; REST = []
for m, p in zip(LOCAL, meta['parents']): REST.append(REST[p] @ m if p >= 0 else m)
LOOKS = [['hoodie', 'jeans', 'knit', 'face0', 'hands'], ['worn', 'cargo', 'boots', 'slit', 'face0', 'hands'], ['army', 'denim', 'boots', 'knit', 'face1', 'hands'], ['camo', 'vest', 'camopants', 'boots', 'slit', 'hood', 'face0', 'hands'], ['arms']]
def mesh(n): return A[n + '.p'].reshape(-1, 3).astype(float), A[n + '.i'].reshape(-1, 3).astype(int)
def tree(parts): V = np.concatenate([v for v, _ in parts]); at = np.cumsum([0] + [len(v) for v, _ in parts]); return BVHTree.FromPolygons(V.tolist(), np.concatenate([f + k for (_, f), k in zip(parts, at)]).tolist())
RAYS = 48; k = np.arange(RAYS) + .5; r, a = np.sqrt(k / RAYS), k * 2.399963; FAN = np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - r * r)], 1)
def closed_in(V, N, bvh, far, off):                                       # 0 open sky, 1 walled in; what is near counts more
    t = np.cross(N, np.where(np.abs(N[:, :1]) < .7, [[1., 0, 0]], [[0, 1., 0]])); t /= np.linalg.norm(t, axis=1, keepdims=True); D = FAN[None, :, :1] * t[:, None] + FAN[None, :, 1:2] * np.cross(N, t)[:, None] + FAN[None, :, 2:] * N[:, None]; o = np.zeros(len(V)); P = (V + N * off).tolist()
    for i, p in enumerate(P):
        for d in D[i].tolist(): h = bvh.ray_cast(p, d, far)[3]; o[i] += 0 if h is None else 1 - h / far
    return o / RAYS
def even(V, F, o, times=2):                                               # rays are few: average along the surface
    g = fit.weld(V); n = g.max() + 1; e = np.concatenate([g[F[:, [0, 1]]], g[F[:, [1, 2]]], g[F[:, [2, 0]]]]); M = coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (n, n)).tocsr(); M.data[:] = 1; deg = np.maximum(np.asarray(M.sum(1)).ravel(), 1); x = np.bincount(g, o, n) / np.bincount(g, minlength=n)
    for _ in range(times): x = .5 * x + .5 * (M @ x) / deg
    return x[g]

done = {}
for look in LOOKS:
    bvh = tree([mesh(n) for n in look])
    for n in look:
        if n not in done: V, F = mesh(n); done[n] = closed_in(V, fit.normals(V, F), bvh, *((.05, .002) if n == 'arms' else (.17, .004)))
grip = {n: done[n].copy() for n in ('arms', 'hands')}; held, b = [(ga[p + '.p'].reshape(-1, 3).astype(float), ga[p + '.i'].reshape(-1, 3).astype(int)) for p in gm['parts']], {}
for n in ('arms', 'hands'):                                               # in gun space, both hands where they hold it
    V, F = mesh(n); w = A[n + '.w'].reshape(-1, 4) / 255.; J = A[n + '.j'].reshape(-1, 4); b[n] = []
    for s, fingers in (('R', 'hand.trigger'), ('L', 'hand.support')):
        g = A['grip.' + s]; W = {ix[s + ' Hand']: fit.at(Ro.from_quat(g[3:]).as_matrix(), g[:3])}; Q = A[fingers].reshape(-1, 4)
        for f in range(5):
            for i in range(3): j = ix[f'{s} Finger{f}{i or ""}']; W[j] = W[meta['parents'][j]] @ fit.at(Ro.from_quat(Q[f * 3 + i]).as_matrix(), LOCAL[j][:3, 3])
        M = np.stack([W[i] @ np.linalg.inv(REST[i]) if i in W else np.zeros((4, 4)) for i in range(len(ix))]); share = (w * np.isin(J, list(W))).sum(1); keep = share > .9; X = np.einsum('vk,vkij,vj->vi', w, M[J][:, :, :3], np.c_[V @ Z.T, np.ones(len(V))]) / np.maximum(share, 1e-6)[:, None]; u, inv = np.unique(F[keep[F].all(1)], return_inverse=True); b[n].append((X[u], inv.reshape(-1, 3), u, share))
    bvh = tree(held + [x[:2] for x in b[n]])
    for X, f, u, share in b[n]: grip[n][u] = np.maximum(grip[n][u], closed_in(X, fit.normals(X, f), bvh, .045, .0008))
for n, o in done.items():
    V, F = mesh(n); o, h = (np.clip(even(V, F, x) * 1.25, 0, .92) for x in (o, grip.get(n, o))); A[n + '.o'] = ((np.stack([o, np.maximum(h - o, 0)], 1).ravel() if n in grip else o) * 255).round().astype('u1'); print(n.ljust(10), 'mean %.2f, darkest tenth %.2f' % (A[n + '.o'].mean() / 255, np.quantile(A[n + '.o'], .9) / 255))
assert max(np.abs(np.linalg.norm(x[0][x[1][:, 0]] - x[0][x[1][:, 1]], axis=1)).max() for v in b.values() for x in v) < .04, 'a hand was torn while posing it'
pack.write(OUT + '/people.json', meta, A)
