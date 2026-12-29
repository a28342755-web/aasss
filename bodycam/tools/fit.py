"""Puts loose garments on the shared Rocketbox skeleton: pose the skeleton like the garment, borrow skin weights from a clothed avatar, undo the pose."""
import numpy as np
from scipy.sparse import coo_matrix
from scipy.spatial import cKDTree

def unit(v): return v / np.linalg.norm(v)
def turn(a, b):                                          # shortest rotation taking direction a to direction b
    a, b = unit(a), unit(b); v, c = np.cross(a, b), a @ b; K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + K + K @ K / (1 + c)
def at(R, p): M = np.eye(4); M[:3, :3] = R; M[:3, 3] = p; return M

class Skeleton:
    def __init__(self, bones, parent, bind): self.bones, self.parent, self.bind = list(bones), list(parent), np.asarray(bind, float); self.i = {n: k for k, n in enumerate(self.bones)}; self.p = self.bind[:, :3, 3]
    def stretch(self, joints):
        """World matrix per bone (bind space to garment space) that moves the named joints to `joints` {bone: position}; a limb between two of them turns and stretches along itself, everything else follows its parent."""
        D = np.tile(np.eye(4), (len(self.bones), 1, 1)); child = {self.parent[self.i[n]]: n for n in joints if self.parent[self.i[n]] >= 0 and self.bones[self.parent[self.i[n]]] in joints}
        for k, n in enumerate(self.bones):
            P = D[self.parent[k]] if self.parent[k] >= 0 else np.eye(4); here = np.asarray(joints[n], float) if n in joints else (P @ np.append(self.p[k], 1))[:3]
            if k in child: c = child[k]; a, b = self.p[self.i[c]] - self.p[k], np.asarray(joints[c], float) - here; u = unit(a); A = turn(a, b) @ (np.eye(3) + (np.linalg.norm(b) / np.linalg.norm(a) - 1) * np.outer(u, u))
            else: A = np.linalg.qr(P[:3, :3])[0]; A = A * np.sign(np.diag(A.T @ P[:3, :3])) if n in joints else P[:3, :3]      # the hand keeps the turn of the forearm, not its stretch
            D[k] = at(A, here - A @ self.p[k])
        return D

def skin(V, J, W, D): return np.einsum('vk,vkij,vj->vi', W, D[J][:, :, :3], np.c_[V, np.ones(len(V))])
def unskin(V, J, W, D): M = np.einsum('vk,vkij->vij', W, D[J]); return np.linalg.solve(M, np.c_[V, np.ones(len(V))][..., None])[:, :3, 0]
def weld(V, eps=1e-4): return np.unique((V / eps).round().astype('i8'), axis=0, return_inverse=True)[1].reshape(-1)
def islands(F):                                          # which piece of the texture every vertex belongs to: seams cut the mesh apart
    from scipy.sparse import coo_matrix, csgraph
    n = F.max() + 1; e = np.concatenate([F[:, :2], F[:, 1:]]); return csgraph.connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)), directed=False)[1]

def borrow(V, F, donor, n, smooth=12, near=6):
    """Skin weights for V from the nearest points of the donor (vertices, J, W), smoothed along the garment's own surface."""
    dv, dj, dw = donor; full = np.zeros((len(dv), n)); np.add.at(full, (np.arange(len(dv))[:, None], dj), dw); d, i = cKDTree(dv).query(V, k=near); w = 1 / (d + .004) ** 2; w /= w.sum(1, keepdims=True); X = np.einsum('vk,vkb->vb', w, full[i])
    g = weld(V); m = g.max() + 1; e = np.concatenate([g[F[:, [0, 1]]], g[F[:, [1, 2]]], g[F[:, [2, 0]]]]); A = coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (m, m)).tocsr(); A.data[:] = 1; deg = np.maximum(A.sum(1).A1 if hasattr(A.sum(1), 'A1') else np.asarray(A.sum(1)).ravel(), 1)
    Y = np.zeros((m, n)); c = np.bincount(g, minlength=m); np.add.at(Y, g, X); Y /= c[:, None]
    for _ in range(smooth): Y = .5 * Y + .5 * (A @ Y) / deg[:, None]
    return top4(Y[g])
def top4(X): J = np.argsort(-X, 1)[:, :4]; W = np.take_along_axis(X, J, 1); return J, W / W.sum(1, keepdims=True)

def normals(V, F, sharp=None):
    g = weld(V); n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); N = np.zeros((g.max() + 1, 3)); [np.add.at(N, g[F[:, k]], n) for k in range(3)]; N = N[g]; return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
