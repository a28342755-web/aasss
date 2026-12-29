"""Puts the hands on the pistol by contact instead of by eye: joint angles are searched until the pads touch the real surface, what flesh is
left inside is pressed flat, and the magazine change is a path on which every frame is kept out of the gun. Run after characters.py; writes into people.json.
    OUT=<folder with people.json> python grips.py          (torch, scipy)"""
import base64, json, os, sys
import numpy as np, torch
from scipy.interpolate import PchipInterpolator as Pchip, make_interp_spline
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

    # --- the change itself, 30 pictures a second: the pistol comes back and turns its well to the left hand, which drops to the belt, brings the new magazine, drives it home with the palm and goes round the grip again
    N, SEAT = 64, 1.24; t = np.arange(N) / 30; inv = np.linalg.inv; m4 = lambda q: fit.at(np.linalg.svd(q[0])[0] @ np.linalg.svd(q[0])[2], np.asarray(q[1], float)); half = lambda a, b, k: a * (1 - k) + b * k; ease = lambda a, b: (lambda x: x * x * (3 - 2 * x))(np.clip((t - a) / (b - a), 0, 1))
    relax = np.zeros((15, 3)); relax[3:, 0] = [14, 22, 12, 18, 28, 14, 22, 32, 16, 26, 34, 18]; relax[0], relax[1], relax[2] = (-4, 6, -6), (-14, 0, 0), (-16, 0, 0); relax *= D
    def smooth(keys, at=t):                                               # the path of least jerk through given places at given times, which is how arms move
        k, v = np.array([x[0] for x in keys], float), np.array([x[1:] for x in keys], float); still = [(1, np.zeros(v.shape[1])), (2, np.zeros(v.shape[1]))]; return make_interp_spline(k, v, 5, bc_type=(still, still))(at)
    def even(q): q = np.array(q); return q * np.cumprod(np.r_[1, np.where((q[1:] * q[:-1]).sum(1) < 0, -1, 1)])[:, None]                                     # quaternions without a change of sign on the way
    def track(keys): q = even(Ro.from_matrix(np.stack([m[:3, :3] for _, m in keys])).as_quat()); x = smooth([(s, *m[:3, 3], *r) for (s, m), r in zip(keys, q)]); return [fit.at(Ro.from_quat(k[3:]).as_matrix(), k[:3]) for k in x]
    def mix(a, b, k): return fit.at(Slerp([0, 1], Ro.from_matrix(np.stack([a[:3, :3], b[:3, :3]])))(k).as_matrix(), half(a[:3, 3], b[:3, 3], k))
    # seconds; metres left, up, ahead; degrees muzzle up, muzzle left, top of the pistol to the right: all measured from how it is held
    PISTOL = [(0, 0, 0, 0, 0, 0, 0), (.20, -.002, .026, -.020, 7, 4, 10), (.40, -.007, .077, -.070, 21, 15, 41), (.66, -.013, .074, -.078, 23.5, 18.5, 52), (.94, -.009, .083, -.084, 26.5, 24, 62), (1.10, -.007, .080, -.085, 26, 24, 61), (SEAT, -.012, .088, -.080, 28, 22.5, 60), (1.38, -.008, .079, -.083, 24, 21, 56), (1.56, -.002, .047, -.046, 12, 11, 31), (1.80, -.001, .003, .006, -1.2, 0, 1), (1.94, 0, -.001, .002, -.5, -.2, -.6), (2.1, 0, 0, 0, 0, 0, 0)]
    # the chest, and the camera on it, looks down and goes along with the shoulder that reaches for the belt: degrees up, left, over to the left; metres up
    BODY = [(0, 0, 0, 0, 0), (.28, -2.4, 1.2, 1.2, -.004), (.56, -4.8, 3, 2.9, -.013), (.94, -5.2, 1.4, .8, -.007), (1.26, -3.8, 0, -.6, -.002), (1.6, -1.2, -.5, -.5, 0), (1.9, .3, 0, 0, 0), (2.1, 0, 0, 0, 0)]
    def seen(x): return fit.at((Ro.from_euler('Y', x[4] * D) * Ro.from_euler('X', -x[3] * D) * Ro.from_euler('Z', (x[5] + 7) * D)).as_matrix(), x[:3] + [-.052, -.112, .365])          # gun space as the camera has it before it (left, up, ahead); the numbers are those of Player.pose()
    now = lambda s: seen(smooth(PISTOL, np.array([s]))[0]); G = [seen(x) for x in smooth(PISTOL)]; S4, H4, P4 = m4(sup), m4(held), m4(home); well = lambda d: fit.at(np.eye(3), -UP * d)
    # the magazine waits in a pouch on the left hip with its top down and its front ahead
    down, ahead = np.array([.10, -1, .18]), np.array([-.15, .1, 1]); down /= np.linalg.norm(down); ahead -= down * (ahead @ down); ahead /= np.linalg.norm(ahead); B = np.stack([np.cross(down, ahead), down, ahead], 1) @ np.stack([np.cross(UP, FWD), UP, FWD], 1).T; grab = fit.at(B, [.165, -.44, .10] + B @ UP * .1125) @ H4
    by = lambda m, *d: fit.at(m[:3, :3], m[:3, 3] + d); off = lambda m, left, up, front, roll=0: fit.at(Ro.from_euler('Z', roll * D).as_matrix() @ m[:3, :3], m[:3, 3] + [left, 0, 0] + UP * up + FWD * front)
    way = [(0, now(0) @ S4), (.05, now(.05) @ off(S4, .004, 0, .008)), (.13, now(.13) @ off(S4, .034, -.014, .013, -6)), (.30, mix(by(now(.17) @ S4, .10, -.13, -.09), by(grab, 0, .05, .02), .42)), (.50, by(grab, 0, .004, 0)), (.55, grab), (.72, mix(by(grab, 0, .05, .02), now(.88) @ well(.15) @ H4, .45)), (.90, now(.90) @ well(.125) @ H4), (.98, now(.98) @ well(.104) @ H4), (1.08, now(1.08) @ well(.083) @ H4), (SEAT, now(SEAT) @ P4), (1.31, now(1.31) @ P4),
           (1.42, now(1.42) @ off(mix(P4, S4, .22), .036, -.018, 0)), (1.55, now(1.55) @ off(mix(P4, S4, .68), .044, 0, .012)), (1.68, now(1.68) @ off(S4, .020, -.002, .016)), (1.82, now(1.82) @ S4), (2.1, now(2.1) @ S4)]
    far, close, w = track(way), track([(s, inv(now(s)) @ m) for s, m in way]), ease(.05, .18) * (1 - ease(.82, .96)); hand = [mix(close[i], inv(G[i]) @ far[i], w[i]) for i in range(N)]          # at the pistol the hand moves with the pistol, at the belt with the body
    fingers = [(0, sup[2]), (.01, sup[2]), (.12, half(sup[2], relax, .85)), (.26, half(relax, op, .3)), (.46, half(relax, op, .3)), (.58, held[2]), (1.06, held[2]), (1.21, op), (1.33, op), (1.48, half(op, relax, .6)), (1.70, half(relax, sup[2], .12)), (1.88, sup[2]), (2.1, sup[2])]
    ang = gaussian_filter1d(Pchip([k for k, _ in fingers], np.stack([a for _, a in fingers]).reshape(-1, 45))(t).reshape(N, 15, 3), 1., axis=0, mode='nearest'); gap = Pchip([0, .50, .86, .98, 1.08, 1.18, SEAT, 2.1], [.16, .16, .135, .104, .083, .032, 0, 0])(t); under = np.interp(t, [1.06, 1.21], [0, 1])
    for i in np.where((t >= .90) & (t <= 1.30))[0]: k = min(1, (t[i] - .90) / .06); hand[i] = mix(hand[i], well(gap[i]) @ mix(H4, P4, under[i]), k); ang[i] = half(ang[i], half(held[2], op, min(1, under[i] * 1.4)), k)                                     # here the magazine is aimed and the hand hangs on it, the palm going under the base as it slides in
    # every picture at once: out of the gun, the other hand and the magazine, close to the plan and never jerking away from it
    other = lambda p: (lambda d: torch.where(d < -.011, 1., d))(RIGHT(p))                       # deeper than that is not flesh but the open end of the other sleeve
    def around(i): up = f32(UP * gap[i]); f = [WHOLE, other] if t[i] < .20 or t[i] > SEAT - .02 else [FRAME, other] + [lambda p: MAG(p + up)] * int(t[i] >= .90); return lambda p: torch.stack([k(p) for k in f]).min(0).values
    F = [around(i) for i in range(N)]; R0, P0, A0 = f32([m[:3, :3] for m in hand]), f32([m[:3, 3] for m in hand]), f32(ang); near_ = [i for i in range(N) if depth(L, F[i], (R0[i], P0[i], A0[i]))[0] > -8]; dp, dr, da = (torch.zeros(N, *k, requires_grad=True) for k in ((3,), (3,), (15, 3))); opt = torch.optim.Adam([dict(params=[dp], lr=.0008), dict(params=[dr], lr=.006), dict(params=[da], lr=.012)]); sch = torch.optim.lr_scheduler.CosineAnnealingLR(opt, 150, eta_min=1e-5); bend = lambda x: ((x[2:] - 2 * x[1:-1] + x[:-2]) ** 2).sum(); ends = torch.ones(N); ends[[0, -1]] = 0
    for k in range(150):
        opt.zero_grad(); loss = 2e4 * (dp ** 2).sum() + 30 * (dr ** 2).sum() + 5 * (da ** 2).sum() + 6e5 * bend(dp) + 400 * bend(dr) + 40 * bend(da)
        for i in near_: a = A0[i] + da[i] * ends[i]; d = F[i](L.pose(spin(dr[i] * ends[i]) @ R0[i], P0[i] + dp[i] * ends[i], a)[0]); loss = loss + 3000 * (torch.relu(.0003 - .8 * L.give - d) * 1e3).pow(2).mean() + 400 * (torch.relu(LIM[..., 0] - a) ** 2 + torch.relu(a - LIM[..., 1]) ** 2).sum()
        loss.backward(); opt.step(); sch.step()
    with torch.no_grad(): path = [m4(((spin(dr[i] * ends[i]) @ R0[i]).double().numpy(), (P0[i] + dp[i] * ends[i]).numpy())) for i in range(N)]; ang = (A0 + da * ends[:, None, None]).numpy()
    worst = [depth(L, F[i], (path[i][:3, :3], path[i][:3, 3], ang[i]), 1.)[0] for i in range(N)]; speed = np.linalg.norm(np.diff([(g @ m)[:3, 3] for g, m in zip(G, path)], axis=0), axis=1) * 30; print(f'magazine change: {max(worst)} mm at the deepest, hand up to {speed.max():.2f} m/s')
    q7 = lambda ms: np.c_[[m[:3, 3] for m in ms], even(Ro.from_matrix(np.stack([m[:3, :3] for m in ms])).as_quat())]; turns = np.stack([L.quats(a) for a in ang]); turns = np.stack([even(turns[:, k]) for k in range(15)], 1)
    A |= {k: np.asarray(v, 'f4') for k, v in {'grip.R': q7([m4(trig)]), 'grip.L': q7([S4]), 'hand.trigger': R.quats(trig[2]), 'hand.beside': R.quats(rest[2]), 'hand.catch': R.quats(drop[2]), 'hand.support': L.quats(sup[2]), 'hand.relaxed': L.quats(relax),
        'swap.gun': smooth(PISTOL), 'swap.body': smooth(BODY), 'swap.at': q7(path), 'swap.fingers': turns, 'swap.mag': q7([inv(path[i]) @ well(gap[i]) if t[i] >= .90 else inv(H4) for i in range(N)]), 'swap.shut': 1 - ease(.03, .16) * (1 - ease(1.5, 1.82))}.items()}
    pack.write(OUT + '/people.json', meta, {k: v.reshape(-1) for k, v in A.items()})
    if 'DEBUG' in os.environ: np.savez(os.environ['DEBUG'], **{f'{n}{i}': np.asarray(q[i]) for n, q in dict(trig=trig, rest=rest, drop=drop, sup=sup, held=held, home=home).items() for i in range(3)}, path=np.stack(path), ang=ang, gap=gap)
    assert depth(R, WHOLE, trig)[0] < .6 and depth(L, both, sup)[0] < .8 and max(worst) < 3, 'a hand is still inside the gun'; assert speed.max() < 2, 'nobody moves a hand that fast'
if __name__ == '__main__': main()
