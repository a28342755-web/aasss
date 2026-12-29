"""Puts the hands on the pistol by contact instead of by eye: joint angles are searched until the pads touch the real surface, what flesh is
left inside is pressed flat, and the magazine change is a path on which every frame is kept out of the gun. Run after characters.py; writes into people.json.
    OUT=<folder with people.json> python grips.py          (torch, scipy)"""
import base64, json, os, sys
import numpy as np, torch
from scipy.ndimage import gaussian_filter1d, label
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation as Ro, Slerp
import fit, pack

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.environ.get('OUT', HERE + '/../assets'); T, D = torch.tensor, np.pi / 180
def load(p): d = json.load(open(p)); return d['meta'], {k: np.frombuffer(base64.b64decode(b), t).copy() for k, (t, b) in d['arrays'].items()}
meta, A = load(OUT + '/people.json'); gm, ga = load(HERE + '/../assets/gun.json'); ix = {b: i for i, b in enumerate(meta['bones'])}
UP, FWD = np.array([0, .951057, .309017]), np.array([0, -.309017, .951057])                                              # along the magazine, and towards its front (gun space: x to the wearer's left, y up, z to the muzzle)

# --- distance to a surface on a grid: negative inside
def sample(V, F, step):
    a, b, c = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]; n = np.cross(b - a, c - a); area = np.linalg.norm(n, axis=1) / 2; k = np.maximum(1, np.ceil(area / step ** 2 * 2.2)).astype(int); i = np.repeat(np.arange(len(F)), k); r = np.random.default_rng(1).random((len(i), 2)); f = r.sum(1) > 1; r[f] = 1 - r[f]
    return a[i] + (b - a)[i] * r[:, :1] + (c - a)[i] * r[:, 1:], (n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-20))[i]
class Field:
    def __init__(s, V, F, h=.002, pad=.03, closed=True):
        lo = V.min(0) - pad; P, N = sample(V, F, h * .6); n = np.ceil((V.max(0) + pad - lo) / h).astype(int) + 1; X = np.stack(np.meshgrid(*[lo[k] + h * np.arange(n[k]) for k in range(3)], indexing='ij'), -1).reshape(-1, 3); d, i = cKDTree(P).query(X, k=4, workers=4)
        side = (((X[:, None] - P[i]) * N[i]).sum(-1).mean(1) >= 0).reshape(n); d = d[:, 0].reshape(n)
        if closed: far = d > h * .95; L, _ = label(far); side = np.where(far, L == L[0, 0, 0], side)                       # outside is whatever connects to the corner
        s.g = T(np.where(side, d, -d).astype('f4'))[None, None].permute(0, 1, 4, 3, 2); s.lo = T(lo, dtype=torch.float32); s.size = T((n - 1) * h, dtype=torch.float32)
    def __call__(s, p): u = (p - s.lo) / s.size * 2 - 1; out = torch.relu(u.abs() - 1).mul(s.size / 2).norm(dim=1); return torch.nn.functional.grid_sample(s.g, u[None, None, None], align_corners=True, padding_mode='border')[0, 0, 0, 0] + out
def gun(*parts): V, F, b = [], [], 0; [(V.append(ga[p + '.p'].reshape(-1, 3)), F.append(ga[p + '.i'].reshape(-1, 3).astype(int) + b), b := b + len(V[-1])) for p in parts]; return np.concatenate(V).astype(float), np.concatenate(F)

# --- one hand in the space of its own bone; angles: 15 joints x (bend about Z, spread about Y, twist about X)
def qmat(q): return Ro.from_quat(q).as_matrix()
LOCAL = [np.eye(4) for _ in ix]; W = [None] * len(ix)
for i, p in enumerate(meta['parents']): LOCAL[i] = fit.at(qmat(A['rest.q'].reshape(-1, 4)[i]), A['rest.t'].reshape(-1, 3)[i]); W[i] = W[p] @ LOCAL[i] if p >= 0 else LOCAL[i]
class Hand:
    def __init__(s, side, mesh, share):
        s.side, s.names = side, [f'{side} Hand'] + [f'{side} Finger{f}{i or ""}' for f in range(5) for i in range(3)]; ids = [ix[n] for n in s.names]; J = A[mesh + '.j'].reshape(-1, 4); w = A[mesh + '.w'].reshape(-1, 4) / 255.; X = np.stack([(w * (J == i)).sum(1) for i in ids], 1); keep = X.sum(1) > share
        F = A[mesh + '.i'].reshape(-1, 3).astype(int); s.id, inv = np.unique(F[keep[F].all(1)], return_inverse=True); s.F = inv.reshape(-1, 3); P = A[mesh + '.p'].reshape(-1, 3)[s.id].astype(float); H = np.linalg.inv(W[ids[0]]); s.v = (np.c_[P[:, 0], -P[:, 2], P[:, 1], np.ones(len(P))] @ H.T)[:, :3]; s.w = X[s.id] / X[s.id].sum(1, keepdims=True)
        s.rel = np.stack([H @ W[i] for i in ids]); s.L = T(np.stack([np.eye(4)] + [LOCAL[i] for i in ids[1:]]), dtype=torch.float32); s.I = T(np.linalg.inv(s.rel), dtype=torch.float32); s.tv = T(np.c_[s.v, np.ones(len(P))], dtype=torch.float32); s.tw = T(s.w, dtype=torch.float32); s.dom = s.w.argmax(1)
        n = np.einsum('vji,vj->vi', s.rel[s.dom][:, :3, :3], fit.normals(s.v, s.F))[:, 1]; s.pad = np.where((s.dom >= 1) & (s.dom <= 3), -n, n) > .45                                # a finger folds towards +Y of its bone, the thumb towards -Y
        s.give = T(np.array([.0035, .003, .001, 0] + [.002, 0, 0] * 4)[s.dom], dtype=torch.float32)                      # palm, ball of the thumb and finger roots are soft
        s.pads = [[T(np.where((s.dom == 1 + f * 3 + i) & s.pad)[0]) for i in range(3)] for f in range(5)]; s.palm = T(np.where((s.dom == 0) & s.pad)[0])
    def turns(s, a):
        c, q = torch.cos(a), torch.sin(a); z, o = torch.zeros_like(c[:, 0]), torch.ones_like(c[:, 0]); m = lambda *x: torch.stack(x, -1).reshape(-1, 3, 3)
        return m(c[:, 0], -q[:, 0], z, q[:, 0], c[:, 0], z, z, z, o) @ m(c[:, 1], z, q[:, 1], z, o, z, -q[:, 1], z, c[:, 1]) @ m(o, z, z, z, c[:, 2], -q[:, 2], z, q[:, 2], c[:, 2])
    def joints(s, a):
        A3 = s.turns(a); E = torch.cat([torch.cat([A3, torch.zeros(15, 3, 1)], 2), T([[[0, 0, 0, 1.]]]).expand(15, 1, 4)], 1); M = [torch.eye(4)]
        for k in range(1, 16): M.append(M[0 if k % 3 == 1 else k - 1] @ s.L[k] @ E[k - 1])
        return torch.stack(M)
    def pose(s, R, t, a): M = s.joints(a); return torch.einsum('vk,kij,vj->vi', s.tw, M @ s.I, s.tv)[:, :3] @ R.T + t, M
    def quats(s, a): return Ro.from_matrix(s.L[1:, :3, :3].double().numpy() @ s.turns(T(np.asarray(a), dtype=torch.float32)).double().numpy()).as_quat()
LIM = np.zeros((15, 3, 2))
for f in range(5):
    for i in range(3): LIM[f * 3 + i, 0] = [(-15, 95), (0, 108), (0, 68)][i] if f else [(-35, 35), (-55, 8), (-75, 14)][i]
    LIM[f * 3, 1:] = ((-13, 13), (-7, 7)) if f else ((-25, 55), (-50, 20))
LIM = T(LIM * D, dtype=torch.float32)
def near(d, idx, share=.15): return (torch.topk(d[idx], max(3, int(len(idx) * share)), largest=False).values.clamp(min=0) * 1e3).mean()       # mm between a pad and what it holds
def spin(w): th = w.norm() + 1e-9; k = w / th; o = T(0.); K = torch.stack([torch.stack([o, -k[2], k[1]]), torch.stack([k[2], o, -k[0]]), torch.stack([-k[1], k[0], o])]); return torch.eye(3) + torch.sin(th) * K + (1 - torch.cos(th)) * (K @ K)
f32 = lambda x: T(np.array(x), dtype=torch.float32)
def solve(h, field, start, want, iters=300, free=1., lr=.02, hard=25., soft=1.):
    R0, t, a = (f32(x).clone() for x in start); w = torch.zeros(3, requires_grad=True); t.requires_grad_(True); a.requires_grad_(True); opt = torch.optim.Adam([dict(params=[a], lr=lr), dict(params=[w], lr=lr * .35 * free), dict(params=[t], lr=.0022 * free)]); sch = torch.optim.lr_scheduler.CosineAnnealingLR(opt, iters, eta_min=lr * .03)
    for i in range(iters):
        opt.zero_grad(); R = spin(w) @ R0; v, M = h.pose(R, t, a); d = field(v); inside = torch.relu(.0004 - soft * h.give - d) * 1e3
        (hard * min(1, i / iters * 2 + .15) * 10 * (inside ** 2).mean() + want(v, M, R, t, a, d) + 400 * (torch.relu(LIM[..., 0] - a) ** 2 + torch.relu(a - LIM[..., 1]) ** 2).sum()).backward(); opt.step(); sch.step()
    with torch.no_grad(): return (spin(w) @ R0).numpy(), t.detach().numpy().copy(), a.detach().numpy().copy()
def depth(h, field, q, soft=0.):                                         # mm: the deepest point inside, and how many vertices are more than half a millimetre in
    with torch.no_grad(): d = field(h.pose(*map(f32, q))[0]) + soft * h.give
    return round(-d.min().item() * 1e3, 2), int((d < -.0005).sum())
curl = lambda a: 3 * (a[3:, 1:] ** 2).sum() + 2 * ((a[[5, 8, 11, 14], 0] - .62 * a[[4, 7, 10, 13], 0]) ** 2).sum() + .8 * sum((a[i, 0] - a[i + 3, 0]) ** 2 for i in (6, 7, 9, 10))
def thumb(M, R, t, a, mcp, ip, along, pad=(-.92, -.39, 0.)):               # knuckle and middle joint where they should be, the last bone along `along`, the pad on the gun and the nail to the outside
    j, G = M[:, :3, 3] @ R.T + t, R @ M[3, :3, :3]; return 4e4 * ((j[2] - T(mcp)) ** 2).sum() + 5e4 * ((j[3] - T(ip)) ** 2).sum() + 80 * (1 - (G[:, 0] * T(along)).sum()) + 14 * (1 + (G[:, 1] * T(pad)).sum()) + 3 * ((a[1:3, 0] + .05) ** 2).sum() + 4 * (a[1:3, 1:] ** 2).sum()

def main():
    global A; torch.set_num_threads(2); WHOLE, FRAME, MAG = Field(*gun(*gm['parts'])), Field(*gun(*[p for p in gm['parts'] if p != 'mag'])), Field(*gun('mag')); R, L = Hand('R', 'arms', .985), Hand('L', 'arms', .985); FRONT = lambda y: .048 - (-.020 - y) * .351; tip = R.pads[1][2]

    # --- shooting hand: three fingers round the front strap, thumb forward along the frame, first finger on the trigger or straight beside it
    def shooting(kind):
        def want(v, M, r, t, a, d):
            j = M[:, :3, 3] @ r.T + t; c = v[tip].mean(0); S = near(d, R.palm, .4) + .5 * near(d, R.pads[0][0], .2) + near(d, R.pads[0][1], .2) + near(d, R.pads[0][2], .2) + 9e4 * (torch.relu(j[[4, 7, 10, 13], 0] + .0205) ** 2).sum() + curl(a) + 3 * (a[3:6, 2] ** 2).sum()
            for f, y in ((2, -.0440), (3, -.0625), (4, -.0800)): q = j[3 * f + 2]; S = S + .5 * near(d, R.pads[f][0]) + .9 * near(d, R.pads[f][1]) + 1.2 * near(d, R.pads[f][2]) + (torch.relu(FRONT(q[1]) + .004 - q[2]) * 250) ** 2 + 2e4 * (q[1] - y) ** 2 + (torch.relu(.012 - v[R.pads[f][2]].mean(0)[0]) * 200) ** 2
            S = S + thumb(M, r, t, a, [.0235, -.008, -.004], [.0245, -.001, .027], [-.04, .06, .997]) + 4 * (torch.relu(.93 - r[2, 0]) * 20) ** 2 + (torch.relu(r[1, 0]) * 20) ** 2 + near(d, tip, .2)
            return S + (5e4 * ((c - T([.0005, -.0140, .0795])) ** 2).sum() + 1.5 * torch.relu(a[5, 0] - .75 * a[4, 0] - .1) ** 2 if kind == 'trigger' else 2e4 * ((c - T([-.0215, .003, .086])) ** 2).sum() + .6 * near(d, R.pads[1][1], .2) + 4 * (a[4:6, 0] ** 2).sum())
        return want
    a0 = np.zeros((15, 3)); a0[:3] = [[-6, 24, 0], [-13, 0, 0], [-12, 0, 0]]; a0[3] = [11, -14, 0]; a0[6:9, 0], a0[9:12, 0], a0[12:15, 0] = (33, 44, 19), (34, 27, 14), (28, 22, 13); r = np.array([[-.37, .90, .22], [.12, -.19, .97], [.92, .39, -.04]]); r = np.linalg.svd(r); r = r[0] @ r[2]
    q = (r, [-.0134, -.0562, -.076], a0 * D); q = solve(R, WHOLE, q, shooting('beside'), 400); q = solve(R, WHOLE, q, shooting('beside'), 300, lr=.006, hard=80); a1 = q[2].copy(); a1[3:6, 0] = np.array([16, 20, 23]) * D; a1[3, 1] = 0
    trig = solve(R, WHOLE, (q[0], q[1], a1), shooting('trigger'), 400, 0, hard=60); a2 = trig[2].copy(); a2[3:6] = q[2][3:6]; rest = solve(R, WHOLE, (trig[0], trig[1], a2), shooting('beside'), 150, 0, .004, 80); print('shooting hand: trigger', depth(R, WHOLE, trig), 'beside it', depth(R, WHOLE, rest))
    # the thumb drops onto the magazine catch
    def catch(v, M, r, t, a, d): c = v[R.pads[0][2]].mean(0); return 6e4 * ((c - T([.0165, -.0185, .046])) ** 2).sum() + 30 * ((a - f32(rest[2]))[3:] ** 2).sum() + 1.5 * ((a - f32(rest[2]))[:3] ** 2).sum()
    drop = solve(R, WHOLE, rest, catch, 200, 0, .01, 60)

    # --- press: move what is still inside to the surface, let the skin around it follow, and put that into the mesh itself
    def press(side, q, *fields):
        for mesh in ('arms', 'hands'):
            h = Hand(side, mesh, .30); f = lambda p: torch.stack([k(p) for k in fields]).min(0).values; Rq, t, a = map(f32, q); M = h.joints(a); v = h.pose(Rq, t, a)[0]; g = fit.weld(h.v); n = g.max() + 1; e = np.concatenate([h.F[:, [0, 1]], h.F[:, [1, 2]], h.F[:, [2, 0]]]); e = np.unique(np.sort(g[e], 1), axis=0); e = np.r_[e, e[:, ::-1]]; deg = np.bincount(e[:, 0], minlength=n)[:, None]; off = torch.zeros_like(v); share = sum((A[mesh + '.w'].reshape(-1, 4) / 255. * (A[mesh + '.j'].reshape(-1, 4) == ix[b])).sum(1) for b in h.names)[h.id]; soft = np.clip((share - .6) / .35, 0, 1)[:, None]; real = lambda d: torch.where(d < -.011, 1., d)                # deeper than that is not flesh but the open end of the other sleeve
            before = real(f(v)).min().item() * 1e3
            for k in range(24):
                p = (v + off).requires_grad_(True); d = f(p); N, = torch.autograd.grad(d.sum(), p); d = real(d.detach()); off = off + torch.relu(.0002 - d)[:, None] * torch.nn.functional.normalize(N, dim=1) * (1 if k > 18 else .8)
                X = np.zeros((n, 3)); np.add.at(X, g, off.numpy()); X /= np.bincount(g, minlength=n)[:, None]
                if k < 18: S = np.zeros_like(X); np.add.at(S, e[:, 0], X[e[:, 1]]); X = np.where(np.linalg.norm(X, axis=1, keepdims=True) > np.linalg.norm(S / deg, axis=1, keepdims=True), X, X * .5 + S / deg * .5)      # skin beside a pressed spot gives way too, the spot itself does not spring back
                off = f32(X[g] * soft); far = off.norm(dim=1, keepdim=True); off = off * torch.clamp(.0095 / (far + 1e-9), max=1)
            B = torch.einsum('vk,kij->vij', h.tw, (M @ h.I)[:, :3, :3]); o = torch.linalg.solve(B, (off @ Rq)[..., None])[..., 0].double().numpy() @ W[ix[side + ' Hand']][:3, :3].T; o[np.linalg.norm(o, axis=1) < 5e-5] = 0
            V = A[mesh + '.p'].reshape(-1, 3).astype(float); V[h.id] += np.stack([o[:, 0], o[:, 2], -o[:, 1]], 1); A[mesh + '.p'] = V.astype('f4').reshape(-1); A[mesh + '.n'] = (fit.normals(V, A[mesh + '.i'].reshape(-1, 3).astype(int)) * 127).round().astype('i1').reshape(-1); d = depth(Hand(side, mesh, .97), lambda p: real(f(p)), q); print(f'  {side} {mesh}: deepest {-before:.1f} mm, pressed to {d[0]} mm ({d[1]} vertices), largest move {np.linalg.norm(o, axis=1).max() * 1e3:.1f} mm')
    press('R', trig, WHOLE); R = Hand('R', 'arms', .985); h = Hand('R', 'arms', .30); RIGHT = Field(h.pose(*map(f32, trig))[0].double().numpy(), h.F, closed=False)

    # --- supporting hand: heel of the palm in the gap on the left, fingers over the other hand's, thumb in front of the other thumb
    both = lambda p: torch.minimum(WHOLE(p), RIGHT(p)); PIP = T([[.012, y, z] for y, z in ((-.050, .080), (-.069, .073), (-.088, .065), (-.104, .056))])
    def frame(x, y): x, y = np.array(x, float), np.array(y, float); x /= np.linalg.norm(x); y -= x * (x @ y); y /= np.linalg.norm(y); return np.stack([x, y, np.cross(x, y)], 1)
    c, s = np.cos(34 * D), np.sin(34 * D); X = frame((np.sin(8 * D) * c, -s, np.cos(8 * D) * c), (-1, 0, 0)); tX = f32(X)
    def support(k, away, guide):
        def want(v, M, r, t, a, d):
            j = M[:, :3, 3] @ r.T + t; q = j[[5, 8, 11, 14]] - PIP - T([away, 0., 0.]); S = 1.2 * near(d, L.palm, .3) + .5 * near(d, L.pads[0][0], .2) + .8 * near(d, L.pads[0][1], .2) + near(d, L.pads[0][2], .2) + guide * (2e4 * (q * q).sum() + 40 * ((r - tX) ** 2).sum()) + curl(a) + .8 * ((a[3, 0] - a[6, 0]) ** 2 + (a[4, 0] - a[7, 0]) ** 2)
            for f in (1, 2, 3, 4): S = S + k * (.6 * near(d, L.pads[f][0]) + near(d, L.pads[f][1]) + 1.2 * near(d, L.pads[f][2]) + (torch.relu(v[L.pads[f][2]].mean(0)[0] + .012) * 150) ** 2)
            return S + thumb(M, r, t, a, [.036 + away, -.019, .040], [.0255 + away, -.005, .070], [-.12, .08, .99])
        return want
    a0 = np.zeros((15, 3)); a0[3:, 0] = [25, 15, 5] * 4; a0[0] = [5, 30, -20]; a0 *= D; q = (X, PIP[1].numpy() - X @ L.joints(f32(a0))[8, :3, 3].numpy() + [.05, 0, 0], a0)
    for away in (.045, .02, 0.): q = solve(L, both, q, support(0., away, 1.), 150 if away else 300)
    q = solve(L, both, q, support(1., 0, .06), 400, lr=.012, hard=40); sup = solve(L, both, q, support(1., 0, .03), 300, lr=.004, hard=90); print('supporting hand', depth(L, both, sup)); press('L', sup, WHOLE, RIGHT); L = Hand('L', 'arms', .985)

    # --- magazine in the hand: base on the palm, first finger up its front edge, thumb and second finger on the sides
    def hold(v, M, r, t, a, d):
        j = M[:, :3, 3] @ r.T + t; F1 = r @ M[4:7, :3, 0].T; S = near(d, L.palm, .12) * 1.5 + sum(near(d, L.pads[1][i], .2) for i in range(3)) + 1.5 * near(d, L.pads[0][2], .2) + .5 * near(d, L.pads[0][1], .2) + near(d, L.pads[2][2], .2) + .4 * near(d, T(np.where(np.isin(L.dom, (11, 12)))[0]), .06)
        for f, side, u, z, k in ((0, 1, -.066, .020, 4e4), (2, -1, -.050, .016, 2e4)): S = S + k * ((v[L.pads[f][2]].mean(0) - f32([side * .0145, 0, 0] + UP * u + FWD * z)) ** 2).sum()
        return S + 25 * ((r - hX) ** 2).sum() + 40 * (j[4, 0] ** 2 + v[L.pads[1][2]].mean(0)[0] ** 2) * 1e3 + 6 * (3 - (T(UP).float() @ F1).sum()) + curl(a) + 1.2 * ((a[[6, 9, 12], 0] - T([.45, .75, .9])) ** 2).sum() + .5 * ((a[[7, 10, 13], 0] - T([.5, .8, .9])) ** 2).sum() + 1.5 * ((a[1:3, 0] + .25) ** 2).sum() + 3 * (a[1:3, 1:] ** 2).sum()
    c, s = np.cos(35 * D), np.sin(35 * D); hX = frame(c * UP + s * FWD, s * UP - c * FWD); a0 = np.zeros((15, 3)); a0[3:, 0] = [35, 5, 0, 25, 25, 15, 45, 45, 25, 50, 50, 30]; a0[0], a0[1], a0[2] = (0, 25, -20), (-15, 0, 0), (-15, 0, 0); a0 *= D; t0 = -.112 * UP + .069 * FWD - hX @ L.rel[4][:3, 3]; q = (hX, t0, a0); hX = f32(hX); q = solve(L, MAG, q, hold, 400); held = solve(L, MAG, q, hold, 250, lr=.006, hard=90); print('magazine in the hand', depth(L, MAG, held))
    # --- pushing it home: the palm under the base, fingers open and out of the way
    def push(v, M, r, t, a, d): return 2 * near(d, L.palm, .2) + 60 * ((r - pX) ** 2).sum() + 3e3 * (v[L.palm].mean(0) @ T(FWD).float() - .026) ** 2 + 3e3 * v[L.palm].mean(0)[0] ** 2 + 4 * ((a - f32(op)) ** 2).sum()
    pX = frame(FWD + .30 * UP + .45 * np.array([1, 0, 0]), UP); op = np.zeros((15, 3)); op[3:, 0] = [6, 14, 8, 8, 16, 8, 10, 18, 9, 12, 18, 10]; op[0], op[1], op[2] = (6, 10, -10), (-12, 0, 0), (-10, 0, 0); op *= D; t0 = -.128 * UP + .026 * FWD - pX @ L.v[L.palm.numpy()].mean(0); q = (pX, t0, op); pX = f32(pX); home = solve(L, both, q, push, 300, hard=60); print('pushing', depth(L, both, home))

    # --- the change as a path, 30 pictures a second: (time, hand, how far the magazine still is from its seat)
    out = lambda q, dx, a=None, turn=None: ((Ro.from_rotvec(np.array(turn) * D).as_matrix() if turn else np.eye(3)) @ q[0], np.asarray(q[1]) + dx, q[2] if a is None else a); half = lambda p, q, k: p[2] * (1 - k) + q[2] * k; N = 63; X1 = np.array([1., 0, 0])
    below = lambda q, d: (q[0], q[1] - UP * d, q[2]); mid = Slerp([0, 1], Ro.from_matrix(np.stack([held[0], home[0]]))); peel = lambda k, d: (mid(k).as_matrix(), held[1] * (1 - k) + home[1] * k - UP * d, half(held, (0, 0, op), min(1, k * 1.5)))
    keys = [(0., sup, 0), (.07, out(sup, X1 * .008 + FWD * .012, half(sup, (0, 0, op), .8)), 0), (.14, out(sup, X1 * .046 + FWD * .018, op), 0), (.26, out(sup, X1 * .06 - UP * .06, op, (0, 0, -25)), 0), (.40, out(home, X1 * .05 - UP * .14, op), 0), (.52, below(held, .22), .22), (.96, below(held, .125), .125), (1.03, below(held, .105), .105), (1.10, peel(.45, .062), .062), (1.16, peel(.9, .022), .022), (1.22, home, 0), (1.32, home, 0), (1.42, out(home, X1 * .085 - UP * .020 + FWD * .02, None, (0, 0, 12)), 0), (1.53, out(sup, X1 * .055 + FWD * .020, op), 0), (1.62, out(sup, X1 * .008 + FWD * .012, half(sup, (0, 0, op), .8)), 0), (1.70, sup, 0), (2.1, sup, 0)]
    kt = [k[0] for k in keys]; from scipy.interpolate import PchipInterpolator as Pc; t = np.arange(N) / 30; rot = Slerp(kt, Ro.from_matrix(np.stack([k[1][0] for k in keys])))(np.minimum(t, 2.1)).as_matrix(); pos = Pc(kt, np.stack([k[1][1] for k in keys]))(t); ang = Pc(kt, np.stack([k[1][2] for k in keys]).reshape(len(kt), -1))(t).reshape(N, 15, 3); gap = Pc(kt, [k[2] for k in keys])(t); H = Hand('L', 'hands', .985); H.give = H.give * 0
    path = []
    for i in range(N):                                                    # each picture on its own: stay close to the planned one, but outside the gun, the other hand and the magazine
        up = f32(UP * gap[i]); carried = .55 < t[i] < 1.215; f = (lambda p: torch.stack([FRAME(p), RIGHT(p), MAG(p + up)]).min(0).values) if carried else both if t[i] > 1.2 else (lambda p: torch.minimum(FRAME(p), RIGHT(p))) if t[i] > .16 else both; g = (f32(pos[i]), f32(ang[i])); stay = lambda v, M, r, tt, a, d: 1.2e5 * ((tt - g[0]) ** 2).sum() + 9 * ((a - g[1]) ** 2).sum()
        q = (rot[i], pos[i], ang[i]); path.append(solve(H, f, q, stay, 45, .6, .014, 120, 0) if depth(H, f, q)[0] > .3 else q)
    k = lambda x: gaussian_filter1d(np.stack(x), .8, axis=0, mode='nearest'); P, Q, Z = k([q[1] for q in path]), k([q[2] for q in path]), [q[0] for q in path]; worst = []
    for i in range(N): f = both if t[i] <= .16 or t[i] > 1.215 else (lambda p, up=f32(UP * gap[i]), c=.55 < t[i]: torch.stack([FRAME(p), RIGHT(p)] + ([MAG(p + up)] if c else [])).min(0).values); worst.append(depth(L, f, (Z[i], P[i], Q[i]), 1.))
    print('magazine change, deepest per picture (mm):', [w[0] for w in worst])
    rel = [np.linalg.inv(fit.at(Z[i], P[i])) @ fit.at(np.eye(3), -UP * gap[i]) for i in range(N)]; q7 = lambda m: np.r_[m[:3, 3], Ro.from_matrix(m[:3, :3]).as_quat()]; pack7 = lambda q: q7(fit.at(np.linalg.svd(q[0])[0] @ np.linalg.svd(q[0])[2], np.asarray(q[1], float)))
    relax = np.zeros((15, 3)); relax[3:, 0] = [14, 22, 12, 18, 28, 14, 22, 32, 16, 26, 34, 18]; relax[0], relax[1], relax[2] = (-4, 6, -6), (-14, 0, 0), (-16, 0, 0); relax *= D
    A |= {'grip.R': pack7(trig).astype('f4'), 'grip.L': pack7(sup).astype('f4'), 'hand.trigger': R.quats(trig[2]).astype('f4'), 'hand.beside': R.quats(rest[2]).astype('f4'), 'hand.catch': R.quats(drop[2]).astype('f4'), 'hand.support': L.quats(sup[2]).astype('f4'), 'hand.relaxed': L.quats(relax).astype('f4'), 'swap.at': np.stack([pack7((Z[i], P[i])) for i in range(N)]).astype('f4'), 'swap.fingers': np.stack([L.quats(Q[i]) for i in range(N)]).astype('f4'), 'swap.mag': np.stack([q7(m) for m in rel]).astype('f4')}
    pack.write(OUT + '/people.json', meta, {k: v.reshape(-1) for k, v in A.items()})
    if 'DEBUG' in os.environ: np.savez(os.environ['DEBUG'], **{f'{n}{i}': np.asarray(q[i]) for n, q in dict(trig=trig, rest=rest, drop=drop, sup=sup, held=held, home=home).items() for i in range(3)}, Z=np.stack(Z), P=P, Q=Q, gap=gap)
    assert depth(R, WHOLE, trig)[0] < .6 and depth(L, both, sup)[0] < .8, 'a hand is still inside the gun'
if __name__ == '__main__': main()
