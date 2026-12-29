"""Mesh primitives in metres, Z up. Every flat edge gets a small chamfer whose normals blend, which is what makes edges catch light."""
import math
from contextlib import contextmanager
import numpy as np

rng = np.random.default_rng(41)
parts = []      # (kind, material, points, normals, uvs, triangles, chart, or 'even' for one light value)   kind: LM lightmapped, VX lit per vertex, DC decal, GL glass, EM light
charts = []     # planar lightmap rectangles: origin, u axis, v axis, width, height, normal
colliders = []  # [centre xyz, half xyz, yaw, material]
stack = [np.eye(4)]

def rot(yaw=0, pitch=0, roll=0):  # degrees: yaw about Z, pitch about X, roll about Y
    a, b, c = (math.radians(v) for v in (yaw, pitch, roll)); ca, sa, cb, sb, cc, sc = math.cos(a), math.sin(a), math.cos(b), math.sin(b), math.cos(c), math.sin(c)
    return np.array([[ca, -sa, 0], [sa, ca, 0], [0, 0, 1]]) @ np.array([[1, 0, 0], [0, cb, -sb], [0, sb, cb]]) @ np.array([[cc, 0, sc], [0, 1, 0], [-sc, 0, cc]])

@contextmanager
def at(x=0, y=0, z=0, yaw=0, pitch=0, roll=0):
    m = np.eye(4); m[:3, :3] = rot(yaw, pitch, roll); m[:3, 3] = x, y, z; stack.append(stack[-1] @ m)
    try: yield
    finally: stack.pop()

def add(mat, P, N, UV, F, kind='VX', chart=None):
    M = stack[-1]; P = np.asarray(P, float) @ M[:3, :3].T + M[:3, 3]; N = np.asarray(N, float) @ M[:3, :3].T
    parts.append((kind, mat, P, N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9), np.asarray(UV, float), np.asarray(F, int).reshape(-1, 3), chart))

def solid(c, h, mat='concrete'):
    M = stack[-1]; w = M[:3, :3] @ np.asarray(c, float) + M[:3, 3]
    colliders.append([*np.round(w, 3).tolist(), *np.round(h, 3).tolist(), round(math.atan2(M[1, 0], M[0, 0]), 4), mat])

def grid(nu, nv, base=0, flip=False):
    i = np.arange(nu)[:, None] * (nv + 1) + np.arange(nv)[None] + base; a, b, c, d = i, i + nv + 1, i + nv + 2, i + 1
    q = np.stack([a, b, c, a, c, d], -1).reshape(-1, 3); return q[:, ::-1] if flip else q

def box(mat, c, h, bevel=.004, cell=.22, kind='VX', hit=None, grain=None, skip=(), uv0=None):
    """Chamfered box centred at c with half sizes h. grain: axis whose direction becomes texture V. skip: faces like '-z' never seen."""
    c, h = np.asarray(c, float), np.asarray(h, float); b = min(bevel, h.min() * .45) if bevel > .001 else 0; inner = h - b       # a thinner chamfer is never seen
    n = np.maximum(1, np.ceil(2 * inner / cell).astype(int)); P, N, T, F = [], [], [], []; count = 0; o = rng.random(2) * 3 if uv0 is None else np.asarray(uv0)
    g = [np.linspace(-inner[k], inner[k], n[k] + 1) for k in range(3)]
    def uv(p, a):
        u, v = (a + 1) % 3, (a + 2) % 3
        if a == 0 and grain is None: u, v = 1, 2
        elif a == 1 and grain is None: u, v = 0, 2
        elif grain is not None and grain == u: u, v = v, u
        return np.stack([p[:, u] + c[u], p[:, v] + c[v]], 1) + o
    def push(p, nn, a, f):
        nonlocal count
        P.append(p + c); N.append(nn); T.append(uv(p, a)); F.append(np.asarray(f) + count); count += len(p)
    for a in range(3):
        u, v = (a + 1) % 3, (a + 2) % 3
        for s in (-1, 1):
            if ('-' if s < 0 else '+') + 'xyz'[a] in skip: continue
            U, V = np.meshgrid(g[u], g[v], indexing='ij'); p = np.zeros((U.size, 3)); p[:, a] = s * h[a]; p[:, u] = U.ravel(); p[:, v] = V.ravel()
            nn = np.zeros_like(p); nn[:, a] = s; push(p, nn, a, grid(n[u], n[v], 0, s < 0))
    for e in range(3 if b else 0):
        a, q = (e + 1) % 3, (e + 2) % 3
        for sa in (-1, 1):
            for sq in (-1, 1):
                m = len(g[e]); p = np.zeros((2 * m, 3)); nn = np.zeros((2 * m, 3)); p[:m, e] = p[m:, e] = g[e]
                p[:m, a] = sa * h[a]; p[:m, q] = sq * inner[q]; nn[:m, a] = sa; p[m:, a] = sa * inner[a]; p[m:, q] = sq * h[q]; nn[m:, q] = sq
                i = np.arange(m - 1); f = np.stack([i, i + m, i + 1, i + 1, i + m, i + m + 1], -1).reshape(-1, 3); push(p, nn, a, f if sa * sq > 0 else f[:, ::-1])
    for s in np.ndindex(2, 2, 2) if b else ():
        s = np.array(s) * 2 - 1; p = np.tile(s * inner, (3, 1)); nn = np.diag(s).astype(float)
        for k in range(3): p[k, k] = s[k] * h[k]
        push(p, nn, 2, [[0, 1, 2]] if s.prod() > 0 else [[0, 2, 1]])
    add(mat, np.concatenate(P), np.concatenate(N), np.concatenate(T), np.concatenate(F), kind)
    if hit: solid(c, h, hit)

def tube(mat, path, r, seg=8, closed=False, caps=True, bend=0):
    """Round bar along a polyline; bend > 0 rounds the inner corners with that radius."""
    p = [np.asarray(q, float) for q in path]
    if bend:
        out = [p[0]]
        for a, b, c in zip(p, p[1:], p[2:]):
            d0, d1 = a - b, c - b; k = min(bend, np.linalg.norm(d0) * .49, np.linalg.norm(d1) * .49); s, e = b + d0 / np.linalg.norm(d0) * k, b + d1 / np.linalg.norm(d1) * k
            out += [(1 - t) ** 2 * s + 2 * t * (1 - t) * b + t * t * e for t in np.linspace(0, 1, 5)]
        p = out + [p[-1]]
    p = np.array(p); m = len(p); d = (np.roll(p, -1, 0) - np.roll(p, 1, 0)) if closed else np.gradient(p, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True)
    x = np.cross(d[0], [0, 0, 1] if abs(d[0][2]) < .9 else [1, 0, 0]); X = []
    for t in d: x = x - t * x.dot(t); x /= np.linalg.norm(x); X.append(x)
    X = np.array(X); Y = np.cross(d, X); a = np.linspace(0, 2 * math.pi, seg + 1); C = X[:, None] * np.cos(a)[None, :, None] + Y[:, None] * np.sin(a)[None, :, None]
    R = np.broadcast_to(np.asarray(r, float), (m,)); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
    P = (p[:, None] + C * R[:, None, None]); UV = np.stack([np.broadcast_to(a / (2 * math.pi) * (2 * math.pi * R.max()), (m, seg + 1)), np.broadcast_to(L[:, None], (m, seg + 1))], -1)
    if closed: P = np.concatenate([P, P[:1]]); C = np.concatenate([C, C[:1]]); UV = np.concatenate([UV, UV[:1] + [0, L[-1]]]); m += 1
    add(mat, P.reshape(-1, 3), C.reshape(-1, 3), UV.reshape(-1, 2), grid(m - 1, seg, 0, True))
    if caps and not closed:
        for k, s in ((0, -1), (m - 1, 1)):
            f = np.stack([np.zeros(seg - 1, int), np.arange(1, seg), np.arange(2, seg + 1)], 1); f = f[:-1] if len(f) > 1 else f
            add(mat, P[k], np.tile(d[k] * s, (seg + 1, 1)), P[k][:, :2], f if s > 0 else f[:, ::-1])

def bar(mat, a, b, r, seg=8): tube(mat, [a, b], r, seg)

def sheet(mat, fn, nu, nv, size, kind='VX', two_sided=True, thick=0):
    """Surface from fn(u, v) -> point with smooth normals; cloth, paper, seat shells."""
    U, V = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1), indexing='ij'); P = np.array([fn(a, b) for a, b in zip(U.ravel(), V.ravel())], float)
    G = P.reshape(nu + 1, nv + 1, 3); n = np.cross(np.gradient(G, axis=0), np.gradient(G, axis=1)).reshape(-1, 3); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9); uv = np.stack([U.ravel() * size[0], V.ravel() * size[1]], 1)
    add(mat, P, n, uv, grid(nu, nv), kind)
    if two_sided: add(mat, P - n * (thick or .0012), -n, uv, grid(nu, nv, 0, True), kind)

def wall(mats, a, b, z0, z1, holes=(), split=None, flip=False, uoff=0.0, cell=2.0):
    """One face of a wall from a to b (seen with a on the left), as a watertight grid around the holes [(u0, u1, z0, z1)].
    mats: (lower, upper) divided at height `split`."""
    a, b = np.asarray(a, float), np.asarray(b, float); L = np.linalg.norm(b - a); d = (b - a) / L; n = np.array([d[1], -d[0], 0.])
    us = sorted({0, L, *(u for h in holes for u in h[:2])}); zs = sorted({z0, z1, *([split] if split else []), *(z for h in holes for z in h[2:])})
    us = [x for i, x in enumerate(us) if 0 <= x <= L]; fine = [us[0]]
    for x in us[1:]: k = max(1, math.ceil((x - fine[-1]) / cell)); fine += list(np.linspace(fine[-1], x, k + 1)[1:])
    us, zs = np.array(fine), np.array([z for z in zs if z0 <= z <= z1]); nu, nz = len(us), len(zs)
    U, Z = np.meshgrid(us, zs, indexing='ij'); P = np.stack([a[0] + d[0] * U, a[1] + d[1] * U, Z], -1).reshape(-1, 3); UV = np.stack([U + uoff, Z], -1).reshape(-1, 2); F = {m: [] for m in mats}
    for i in range(nu - 1):
        for j in range(nz - 1):
            u, z = (us[i] + us[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2
            if any(h[0] < u < h[1] and h[2] < z < h[3] for h in holes): continue
            q = i * nz + j; F[mats[0] if split and z < split else mats[-1]] += [[q, q + nz, q + nz + 1], [q, q + nz + 1, q + 1]]
    charts.append((np.array([*a, z0]), np.array([*d, 0]), np.array([0, 0, 1.]), L, z1 - z0, n))
    for m, f in F.items():
        if f: add(m, P, np.tile(n, (len(P), 1)), UV, f, 'LM', len(charts) - 1)
    return n

def slab(mat, x0, x1, y0, y1, z, up=True, cell=1.5, keep=None):
    nx, ny = max(1, math.ceil((x1 - x0) / cell)), max(1, math.ceil((y1 - y0) / cell)); X, Y = np.meshgrid(np.linspace(x0, x1, nx + 1), np.linspace(y0, y1, ny + 1), indexing='ij')
    P = np.stack([X, Y, np.full_like(X, z)], -1).reshape(-1, 3); add(mat, P, np.tile([0, 0, 1. if up else -1.], (len(P), 1)), P[:, :2], grid(nx, ny, 0, not up), 'LM', len(charts))
    charts.append((np.array([x0, y0, z]), np.array([1., 0, 0]), np.array([0, 1., 0]), x1 - x0, y1 - y0, np.array([0, 0, 1. if up else -1.])))

def chunk(mat, c, size, seed, kind='VX'):
    """A broken lump: a randomly squashed and clipped icosahedron."""
    r = np.random.default_rng(seed); t = (1 + 5 ** .5) / 2
    V = np.array([[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]]) / 1.9
    F = np.array([[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]])
    V = V * (1 + (r.random((12, 1)) - .5) * .7)
    for _ in range(3): n = r.normal(size=3); n /= np.linalg.norm(n); k = V @ n - .55; V = V - n * np.maximum(k, 0)[:, None]
    V = V @ rot(*(r.random(3) * 360)).T * size; V[:, 2] = np.maximum(V[:, 2], -size[2] * .45) if np.ndim(size) else V[:, 2]
    P = V[F].reshape(-1, 3); n = np.repeat(np.cross(P[1::3] - P[::3], P[2::3] - P[::3]), 3, 0); add(mat, P + c, n, P[:, :2] + P[:, 2:] * .7 + r.random(2), np.arange(len(P)), kind)
