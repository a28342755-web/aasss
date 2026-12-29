"""Turns generated motion (Kimodo, SOMA skeleton) into clips for the game's own skeleton: same directions of every bone, feet that stay where they are planted.
    OUT=<folder with people.json> python motion.py <folder of .npz>          writes motion.json"""
import base64, glob, json, os, re, sys
import numpy as np
from scipy.ndimage import gaussian_filter1d as smooth, maximum_filter1d
from scipy.spatial.transform import Rotation as Ro
import fit, pack

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.environ.get('OUT', HERE + '/../assets'); FPS = 30
SOMA = {'Hips': 0, 'Spine1': 1, 'Spine2': 2, 'Chest': 3, 'Neck1': 4, 'Head': 6, **{s + n: b + k for s, b in (('Left', 11), ('Right', 39)) for n, k in (('Shoulder', 0), ('Arm', 1), ('ForeArm', 2), ('Hand', 3), ('Index', 8), ('Middle', 13), ('Pinky', 23))}, **{s + n: b + k for s, b in (('Left', 67), ('Right', 72)) for k, n in enumerate(('Leg', 'Shin', 'Foot', 'Toe', 'ToeEnd'))}}
PAIRS = {'Pelvis': 'Hips', 'Spine': 'Spine1', 'Spine1': 'Spine2', 'Spine2': 'Chest', 'Neck': 'Neck1', 'Head': 'Head', **{f'{a} {b}': c + d for a, c in (('L', 'Left'), ('R', 'Right')) for b, d in (('Clavicle', 'Shoulder'), ('UpperArm', 'Arm'), ('Forearm', 'ForeArm'), ('Hand', 'Hand'), ('Thigh', 'Leg'), ('Calf', 'Shin'), ('Foot', 'Foot'), ('Toe0', 'Toe'))}}
B = [b for b in PAIRS]                                                    # the animated bones, in file order
# stretches played as one piece: name of the act, first and last picture in the clip
ACTS = dict(up_c=[('raise', 10, 62)], startle_l=[('startle_l', 10, 60)], startle_r=[('startle_r', 10, 60)], flinch=[('flinch', 10, 62)], die_run=[('die_run', 34, 103)])
# crouching: down from one picture to another, a slow sway of so many pictures round the last, and up the way it came
LOW = dict(cr_kneel_1=('kneel', 14, 44, 5), cr_kneel_2=('kneel', 14, 44, 4), cr_sit_1=('sit', 33, 52, 3)); SWAY = 160; SEARCHED = ('aim', 'ready', 'calm', 'run', 'limp', 'crouch')
UNIT = np.r_[[.10] * 2, [.13] * 2, [.19] * 2, [.20] * 2, [.28] * 2, [.26] * 2, [.18] * 6, [.9] * 6, [.45] * 3, [.9] * 3]          # how much of a difference counts as one: path and facing at a third, two thirds and one second, feet, their speed, hip speed, hands
# a pistol is held with the left foot in front: two-handed clips are generated right foot first and mirrored
STYLE = dict(aim='aim', rdy='ready', calm='calm', run='run', dash='run', limp='limp', cr='crouch', up='raise', startle='raise', flinch='hit', hit='hit', die='die'); MIRROR = {'aim', 'ready', 'run', 'crouch', 'limp', 'hit', 'raise', 'die'}; HANG = dict(calm=9, run=18)          # degrees between a hanging upper arm and the trunk

load = lambda p: (lambda d: (d['meta'], {k: np.frombuffer(base64.b64decode(b), t) for k, (t, b) in d['arrays'].items()}))(json.load(open(p)))
meta, A = load(OUT + '/people.json'); bones, par = meta['bones'], meta['parents']; ix = {b: i for i, b in enumerate(bones)}; YUP = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], float)
REST = [None] * len(bones); LQ, LT = A['rest.q'].reshape(-1, 4), A['rest.t'].reshape(-1, 3)
for i, p in enumerate(par): m = fit.at(Ro.from_quat(LQ[i]).as_matrix(), LT[i]); REST[i] = REST[p] @ m if p >= 0 else m
REST = {b: fit.at(YUP @ REST[i][:3, :3], YUP @ REST[i][:3, 3]) for b, i in ix.items()}; P0 = {b: m[:3, 3] for b, m in REST.items()}; UPB = {b: bones[par[ix[b]]] if par[ix[b]] >= 0 else None for b in B}
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
about = lambda a: Ro.from_rotvec(np.outer(a, [0, 1, 0])).as_matrix()
def frame(x, z): x = unit(x); y = unit(np.cross(z, x)); return np.stack([x, y, np.cross(x, y)], -1)
def heading(l, r): d = l - r; return np.arctan2(-d[..., 2], d[..., 0])                                                    # which way somebody faces, from two points left and right (forward is +Z)
def hinge(R, a, b, c):                                                   # the axis a joint really bends about, in the frame of its upper bone
    u, v = unit(b - a), unit(c - b); n = np.cross(u, v); s = np.linalg.norm(n, axis=1); k = s > .35; return unit((np.einsum('tji,tj->ti', R, n)[k]).sum(0))

files = sorted(f for f in glob.glob(sys.argv[1] + '/*.npz')); raw = {}
for f in files: d = np.load(f); raw[re.sub(r'\.npz$', '', os.path.basename(f))] = [d[k][0] for k in ('posed_joints', 'global_rot_mats', 'foot_contacts', 'smooth_root_pos')]
for n, (act, a, b, w) in LOW.items():
    t = np.r_[np.arange(a, b), b + w * np.sin(np.arange(SWAY) / SWAY * 2 * np.pi), np.arange(b, a - 1, -1)]; i = t.astype(int); u = (t - i)[:, None, None]; J, R, C, root = raw[n]; q = Ro.from_matrix(R.reshape(-1, 3, 3)); at = lambda k: (k[:, None] * R.shape[1] + np.arange(R.shape[1])).ravel(); turn = (q[at(i)].inv() * q[at(i + 1)]).as_rotvec() * np.repeat(u.ravel(), R.shape[1])[:, None]
    raw[n] = [J[i] * (1 - u) + J[i + 1] * u, (q[at(i)] * Ro.from_rotvec(turn)).as_matrix().reshape(len(t), -1, 3, 3), C[np.round(t).astype(int)], root[i]]; k = b - a; ACTS[n] = [(act, 0, k), ('rise', k + SWAY, 2 * k + SWAY)]
J0, R0 = raw[next(iter(raw))][:2]; off = lambda a, b: R0[0, SOMA[a]].T @ (J0[0, SOMA[b]] - J0[0, SOMA[a]])                 # bone vector in the T-pose
ALL = [np.concatenate(x) for x in zip(*[(v[0], v[1]) for v in raw.values()])]; ALIGN = {b: np.eye(3) for b in B}
for s, S in (('L', 'Left'), ('R', 'Right')):
    for up, lo, end, U, L, E in (('UpperArm', 'Forearm', 'Hand', 'Arm', 'ForeArm', 'Hand'), ('Thigh', 'Calf', 'Foot', 'Leg', 'Shin', 'Foot')):
        h = hinge(ALL[1][:, SOMA[S + U]], *(ALL[0][:, SOMA[S + k]] for k in (U, L, E))); z = -REST[f'{s} {lo}'][:3, 2]
        for b, c, x, y in ((up, lo, U, L), (lo, end, L, E)): ALIGN[f'{s} {b}'] = frame(off(S + x, S + y), h) @ frame(P0[f'{s} {c}'] - P0[f'{s} {b}'], z).T
    g = lambda a, i, m, p: frame(m - a, np.cross(p - i, m - a)); H = lambda n: P0[f'{s} {n}']; ALIGN[s + ' Hand'] = g(0, off(S + 'Hand', S + 'Index'), off(S + 'Hand', S + 'Middle'), off(S + 'Hand', S + 'Pinky')) @ g(H('Hand'), H('Finger1'), H('Finger2'), H('Finger4')).T
    a, b = off(S + 'Foot', S + 'Toe'), P0[s + ' Toe0'] - P0[s + ' Foot']; t = np.arctan2(a[0], a[2]) - np.arctan2(b[0], b[2]); ALIGN[s + ' Foot'] = ALIGN[s + ' Toe0'] = about(np.array([t]))[0]
n3 = lambda a, b: np.linalg.norm(P0[a] - P0[b]); THIGH, CALF = n3('L Thigh', 'L Calf'), n3('L Calf', 'L Foot'); K = (THIGH + CALF) / (np.linalg.norm(off('LeftLeg', 'LeftShin')) + np.linalg.norm(off('LeftShin', 'LeftFoot')))
FLOOR = np.quantile(np.concatenate([v[0][:, SOMA['LeftFoot'], 1][v[2][:, 0] & v[2][:, 1]] for v in raw.values()]), .5); ANKLE, TOE = P0['L Foot'][1], P0['L Toe0'][1]; print(f'{len(raw)} clips, people scaled by {K:.3f}, ankle of a planted foot {FLOOR * 100:.1f} cm -> {ANKLE * 100:.1f} cm')
GUN = [Ro.from_quat(A['grip.R'][3:]).as_matrix().T @ (np.array(p) - A['grip.R'][:3]) for p in ((0, .031, .1715), (0, -.013, .160), (0, .020, .090))]          # muzzle, light and slide of the pistol, seen from the right hand
MID = (P0['L Thigh'] + P0['R Thigh']) / 2 - P0['Pelvis']; LOCAL = {b: np.linalg.inv(REST[UPB[b]]) @ REST[b] for b in B if UPB[b]}; KNUCKLE = {s: REST[s + ' Hand'][:3, :3].T @ unit(P0[s + ' Finger2'] - P0[s + ' Hand']) for s in 'LR'}

def runs(c, gap=3, least=4):                                             # [start, end) of every stretch of contact, short gaps closed
    c = c.copy(); e = np.flatnonzero(np.diff(np.r_[0, c, 0])); [c.__setitem__(slice(b, a), True) for b, a in zip(e[1::2], e[2::2]) if a - b <= gap]; e = np.flatnonzero(np.diff(np.r_[0, c, 0])); return [(a, b) for a, b in zip(e[::2], e[1::2]) if b - a >= least]
def plant(p, spans, y):                                                  # how far a point has to move so that it stands still during its contacts
    o, t = np.zeros_like(p), []; T = len(p); w = np.zeros(T, bool)
    for a, b in spans: q = np.median(p[a:b], axis=0); q[1] = y; o[a:b] = q - p[a:b]; w[a:b] = True; t += [a, b - 1]
    if not t: return o, w
    i = np.arange(T); k = np.flatnonzero(w); return np.stack([np.interp(i, k, o[k, c]) for c in range(3)], 1), w
def reach(h, t, ahead):                                                  # knee between hip and ankle, on the side the thigh faces
    d = t - h; l = np.linalg.norm(d, axis=1, keepdims=True); u = d / l; l = np.minimum(l, (THIGH + CALF) * .9985); c = np.clip((THIGH ** 2 + l ** 2 - CALF ** 2) / (2 * THIGH * l), -1, 1); p = unit(ahead - u * (ahead * u).sum(1, keepdims=True)); return h + u * THIGH * c + p * THIGH * np.sqrt(1 - c ** 2)

def convert(name, kind, J, R, C):
    T = len(J); G = {b: R[:, SOMA[PAIRS[b]]] @ ALIGN[b] @ REST[b][:3, :3] for b in B}; q = {b: Ro.from_matrix(G[b]) for b in B}
    for b in B: v = q[b].as_quat(); [v.__setitem__(slice(i, None), -v[i:]) for i in range(1, T) if v[i] @ v[i - 1] < 0]; G[b] = Ro.from_quat(unit(smooth(v, .7, axis=0, mode='nearest'))).as_matrix()          # frame-to-frame tremble of the generator
    hips = (J[:, SOMA['LeftLeg']] + J[:, SOMA['RightLeg']]) / 2; hips = hips * K; hips[:, 1] += ANKLE - FLOOR * K; W = {'Pelvis': smooth(hips, .7, axis=0, mode='nearest') - np.einsum('tij,j->ti', G['Pelvis'] @ REST['Pelvis'][:3, :3].T, MID)}
    fk = lambda b: W[UPB[b]] + np.einsum('tij,j->ti', G[UPB[b]], LOCAL[b][:3, 3])
    for b in ('Spine', 'Spine1'): W[b] = fk(b)
    t = G['Spine2'] @ REST['Spine2'][:3, :3].T
    for s, g in (('L', 1), ('R', -1)):
        c = s + ' Clavicle'; w = G[c] @ unit(LOCAL[s + ' UpperArm'][:3, 3]); d = np.einsum('tji,tj->ti', t, w); up, fwd = -.28 + .38 * (np.arcsin(d[:, 1]) + .49), .7 * np.arctan2(d[:, 2], g * d[:, 0])          # the generator's shoulder joints travel 12 cm between hanging and pointing arms, a person's 5
        to = np.einsum('tij,tj->ti', t, np.stack([g * np.cos(up) * np.cos(fwd), np.sin(up), np.cos(up) * np.sin(fwd)], 1)); G[c] = np.stack([fit.turn(u, v) for u, v in zip(w, to)]) @ G[c]
        if kind in HANG:                                                 # free arms hang closer than the generator, which knows no jackets, lets them
            d = np.einsum('tji,tjk,k->ti', t, G[s + ' UpperArm'], unit(LOCAL[s + ' Forearm'][:3, 3])); out = np.arctan2(g * d[:, 0], -d[:, 1]); a = Ro.from_rotvec(t[:, :, 2] * (g * (np.radians(HANG[kind]) - out + .5 * (out - np.median(out))))[:, None]).as_matrix()
            for b in ('UpperArm', 'Forearm', 'Hand'): G[f'{s} {b}'] = a @ G[f'{s} {b}']
    # --- feet: heel and ball stay put while they carry weight, the legs follow
    foot = {}; narrow = np.full(T, 9.); hip = {s: W['Pelvis'] + np.einsum('tij,j->ti', G['Pelvis'], LOCAL[s + ' Thigh'][:3, 3]) if UPB[s + ' Thigh'] == 'Pelvis' else fk(s + ' Thigh') for s in 'LR'}; mid = (hip['L'] + hip['R']) / 2; face = about(smooth(np.unwrap(heading(hip['L'], hip['R'])), 4, mode='nearest'))
    for s, k in (('L', 0), ('R', 3)):
        for b in ('Thigh', 'Calf', 'Foot', 'Toe0'): W[f'{s} {b}'] = fk(f'{s} {b}')
        a, t = W[s + ' Foot'], W[s + ' Toe0']; near = lambda j, up: J[:, SOMA[{'L': 'Left', 'R': 'Right'}[s] + j], 1] < up; heel, ball = runs(C[:, k] & near('Foot', FLOOR + .035)), runs(C[:, k + 1])
        ot, wt = plant(t, ball, TOE); oa, wa = plant(a + 0, heel, ANKLE); free = ~wa; oa[free] = np.where(wt[free, None], ot[free], oa[free]); o = smooth(oa, 1.6, axis=0, mode='nearest'); a2 = a + o; ot = smooth(ot, 1.6, axis=0, mode='nearest'); t2 = t + np.where(wt[:, None], ot, o); a2[:, 1] = np.maximum(a2[:, 1], ANKLE - .012); t2[:, 1] = np.maximum(t2[:, 1], TOE - .006)
        if kind in ('aim', 'ready') and (spans := runs(C[:, k] | C[:, k + 1])):          # nobody stands with the feet a metre apart: far planted ones come in, and the hips go up as far as the legs allow
            at, move = [], []
            for i, j in spans: c = np.median(np.einsum('tji,tj->ti', face[i:j], (a2 - mid)[i:j]), 0); d = np.sign(c) * np.minimum(0, .65 * ([.24, 9, .20] - np.abs(c))); at += [i, j - 1]; move += [face[(i + j) // 2] @ d] * 2
            o = smooth(np.stack([np.interp(np.arange(T), at, np.array(move)[:, c]) for c in range(3)], 1), 1.6, axis=0, mode='nearest'); far = lambda p: ((p - hip[s])[:, [0, 2]] ** 2).sum(1); tall = hip[s][:, 1] - a2[:, 1]; narrow = np.minimum(narrow, np.sqrt(np.maximum(tall ** 2 + far(a2) - far(a2 + o), 0)) - tall); a2 += o; t2 += o
        turn = [fit.turn(u, v) for u, v in zip(t - a, t2 - a2)]; G[s + ' Foot'] = np.stack(turn) @ G[s + ' Foot']; foot[s] = (a2, wa, wt)
    need = np.max([np.linalg.norm(foot[s][0] - W[s + ' Thigh'], axis=1) - (THIGH + CALF) * .994 for s in 'LR'], axis=0); sink = smooth(maximum_filter1d(np.maximum(need, 0), 7), 2.5, mode='nearest')
    if not name.startswith('die'): W['Pelvis'][:, 1] += smooth(np.where(narrow < 9, np.clip(narrow, 0, .12), 0), 4, mode='nearest') - sink                                                              # a leg never has to be longer than it is
    for b in B[1:]:
        if not any(k in b for k in ('Thigh', 'Calf', 'Foot', 'Toe')): W[b] = fk(b)
    if kind in HANG:                                                     # and never inside the jacket: swung out until forearm and hand clear an oval round hips and waist
        x = unit((W['L Thigh'] - W['R Thigh']) * [1, 0, 1]); z = np.cross(x, [0, 1, 0])
        for s, g in (('L', 1), ('R', -1)):
            a, e, h = W[s + ' UpperArm'], W[s + ' Forearm'], W[s + ' Hand']; tip = h + np.einsum('tij,j->ti', G[s + ' Hand'], KNUCKLE[s]) * .085; push = np.zeros(T)
            for p, r in ((e, .050), ((e + h) / 2, .046), (h, .038), (tip, .030)):
                c = W['Pelvis'] + (W['Spine2'] - W['Pelvis']) * np.clip((p[:, 1] - W['Pelvis'][:, 1]) / (W['Spine2'][:, 1] - W['Pelvis'][:, 1]), 0, 1)[:, None]; d = p - c; X, Z = g * (d * x).sum(1), (d * z).sum(1); need = (.198 + r) * np.sqrt(np.clip(1 - (Z / (.150 + r)) ** 2, 0, 1)) - X; push = np.maximum(push, np.where(np.abs(Z) < .150 + r, need / np.maximum(a[:, 1] - p[:, 1], .15), 0))
            push = smooth(maximum_filter1d(push, 9), 3, mode='nearest'); q = Ro.from_rotvec(z * (g * push)[:, None]).as_matrix()
            for b in ('UpperArm', 'Forearm', 'Hand'): G[f'{s} {b}'] = q @ G[f'{s} {b}']; W[f'{s} {b}'] = fk(f'{s} {b}')
    for s in 'LR':
        h, a = fk(s + ' Thigh'), foot[s][0]; k = reach(h, a, G[s + ' Thigh'][..., 1] * np.sign(REST[s + ' Thigh'][2, 1])); a = k + unit(a - k) * CALF
        for b, c, p0, p1, q1 in ((' Thigh', ' Calf', h, k, k), (' Calf', ' Foot', k, a, a)): old = np.einsum('tij,j->ti', G[s + b], unit(LOCAL[s + c][:3, 3])); G[s + b] = np.stack([fit.turn(u, v) for u, v in zip(old, unit(p1 - p0))]) @ G[s + b]; W[s + b] = p0
        W[s + ' Foot'] = a; W[s + ' Toe0'] = fk(s + ' Toe0')
    if kind in MIRROR:                                                           # left and right change places
        M = np.diag([-1., 1, 1]); sw = lambda b: b.replace('L ', 'X ').replace('R ', 'L ').replace('X ', 'R '); fix = {b: REST[b][:3, :3].T @ M @ REST[sw(b)][:3, :3] for b in B}; G = {b: M @ G[sw(b)] @ fix[b].T for b in B}; W = {b: W[sw(b)] @ M for b in B}; foot = {s: (foot[o][0] @ M, foot[o][1], foot[o][2]) for s, o in ('LR', 'RL')}
    if kind in ('calm', 'run', 'raise'):                                         # and the pistol in the right hand stays out of the trouser leg
        x = unit((W['R Thigh'] - W['L Thigh']) * [1, 0, 1]); z = np.cross(x, [0, 1, 0]); a, h, p0, leg = W['R UpperArm'], W['R Hand'], W['R Thigh'], W['R Calf'] - W['R Thigh']; push = np.zeros(T)
        for g in GUN:
            p = h + np.einsum('tij,j->ti', G['R Hand'], g); u = np.clip(((p - p0) * leg).sum(1) / THIGH ** 2, -.2, 1.3); r = .125 - .022 * u; d = p - p0 - u[:, None] * leg; X, Z = (d * x).sum(1), (d * z).sum(1); push = np.maximum(push, np.where((np.abs(Z) < r) & (X > -r), (np.sqrt(np.clip(r ** 2 - Z ** 2, 0, None)) - X) / np.maximum(a[:, 1] - p[:, 1], .3), 0))
        push = smooth(maximum_filter1d(push, 9), 3, mode='nearest'); q = Ro.from_rotvec(z * push[:, None]).as_matrix()
        for b in ('UpperArm', 'Forearm', 'Hand'): G[f'R {b}'] = q @ G[f'R {b}']; W[f'R {b}'] = fk(f'R {b}')
    # --- the point on the floor that carries the body, and what it faces
    yaw = smooth(np.unwrap(heading(W['L Thigh'], W['R Thigh'])), 4, mode='nearest'); mid = (W['L Thigh'] + W['R Thigh']) / 2; ground = np.stack([smooth(mid[:, 0], 5, mode='nearest'), smooth(mid[:, 2], 5, mode='nearest')], 1); inv = about(-yaw); rel = lambda p: np.einsum('tij,tj->ti', inv, p - np.stack([ground[:, 0], np.zeros(T), ground[:, 1]], 1))
    L = np.stack([Ro.from_matrix(np.einsum('tji,tjk->tik', G[UPB[b]], G[b]) if UPB[b] else np.einsum('ji,tjk,tkl->til', YUP, inv, G[b])).as_quat() for b in B], 1); d = {b: rel(W[b]) for b in B}
    return dict(q=L, hip=d['Pelvis'] @ YUP, root=np.c_[ground, yaw], feet=np.stack([foot['L'][1], foot['L'][2], foot['R'][1], foot['R'][2]], 1), at=d, world=W)

def features(c):                                                         # what the search compares: where the body will go and face, feet, hips, hands
    T = len(c['q']); r = c['root']; i = np.arange(T); inv = about(-r[:, 2]); out = []
    for k in (10, 20, 30): j = np.minimum(i + k, T - 1); left = (i + k - j)[:, None] / FPS; v = (r[-1] - r[-4]) * FPS / 3; g = r[j] + v * left; d = np.einsum('tij,tj->ti', inv, np.stack([g[:, 0] - r[:, 0], np.zeros(T), g[:, 1] - r[:, 1]], 1)); a = g[:, 2] - r[:, 2]; out += [d[:, [0, 2]], np.stack([np.sin(a), np.cos(a)], 1)]
    vel = lambda p: np.einsum('tij,tj->ti', inv, np.gradient(p, axis=0) * FPS); w = c['world']; out += [c['at']['L Foot'], c['at']['R Foot'], vel(w['L Foot']), vel(w['R Foot']), vel(w['Pelvis']), (c['at']['L Hand'] + c['at']['R Hand']) / 2 - c['at']['Spine2']]; return np.concatenate(out, 1)

if __name__ == '__main__':
    clips, spans, acts, Q, H, RT, CT, X = [], [], {}, [], [], [], [], []; slide, tip, at = [], [], 0
    for name, (J, R, C, root) in raw.items():
        kind = STYLE[name.split('_')[0]]; c = convert(name, kind, J, R, C.astype(bool)); r = c['root']; r[:, :2] -= r[0, :2]; clips.append([name, kind, len(J)]); base = name.rsplit('_', 1)[0]; T = len(J)
        if kind in SEARCHED: a, b = (ACTS[name][0][2], ACTS[name][1][1]) if name in LOW else (0, T); spans.append([kind, at + a, at + min(b, T - 10)])
        w = c['world']; go = np.flatnonzero((np.linalg.norm(np.gradient(np.stack([w[k] for k in ('Head', 'L Hand', 'R Hand')], 1), axis=0), axis=2) * FPS > [.35, .6, .6]).any(1))
        for n, a, b in ACTS.get(name if name in LOW else base, [(base, 9, 67)] if kind == 'hit' else [(base, 6, 89)] if kind == 'die' else []):          # from the moment something moves, and not at all if nothing does
            if (go >= a).any(): acts.setdefault(re.sub('_[lr]$', lambda m: {'_l': '_r', '_r': '_l'}[m[0]], n) if kind in MIRROR else n, []).append([at + max(a, int(go[go >= a][0]) - 3), at + min(b, T - 2)])          # a mirrored left is a right
        at += T; Q.append(c['q']); H.append(c['hip']); RT.append(r); CT.append(c['feet']); X.append(features(c))
        for k, s in ((0, 'L Foot'), (1, 'L Toe0'), (2, 'R Foot'), (3, 'R Toe0')): p = c['world'][s]; f = c['feet'][:, k]; f = f[1:] & f[:-1]; slide.append(np.linalg.norm(np.diff(p[:, [0, 2]], axis=0), axis=1)[f] * 3000)
        if kind in ('aim', 'ready', 'crouch'): g = (c['at']['L Hand'] + c['at']['R Hand']) / 2 - (c['at']['L UpperArm'] + c['at']['R UpperArm']) / 2; tip.append((kind, np.degrees(np.arctan2(g[:, 0], g[:, 2])), np.degrees(np.arctan2(g[:, 1], np.hypot(g[:, 0], g[:, 2]))), np.linalg.norm(g, axis=1)))
    v = np.concatenate(slide); print(f'planted feet: median {np.median(v):.2f}, p90 {np.percentile(v, 90):.2f}, p99 {np.percentile(v, 99):.2f} cm/s')
    for k in ('aim', 'ready', 'crouch'): z = [np.concatenate([t[i] for t in tip if t[0] == k]) for i in (1, 2, 3)] if any(t[0] == k for t in tip) else None; print(f'  hands in front of the chest, {k}: to the left {np.mean(z[0]):.0f}±{np.std(z[0]):.0f}°, up {np.mean(z[1]):.0f}±{np.std(z[1]):.0f}°, {np.mean(z[2]):.2f} m') if z else None
    Q, H, RT, CT, X = map(np.concatenate, (Q, H, RT, CT, X)); lo, hi = X.min(0), X.max(0); print({k: sum(b - a for n, a, b in spans if n == k) for k in SEARCHED}, {k: len(v) for k, v in acts.items()})
    arrays = dict(q=(np.where(Q[..., 3:] < 0, -Q, Q) * 32767).round().astype('i2').reshape(-1), hip=(H * 8000).round().astype('i2').reshape(-1), root=RT.astype('f4').reshape(-1), feet=(CT * [1, 2, 4, 8]).sum(1).astype('u1'), x=((X - lo) / (hi - lo) * 65535).round().astype('u2').reshape(-1), lo=lo.astype('f4'), hi=hi.astype('f4'), scale=(1 / UNIT).astype('f4'))
    pack.write(OUT + '/motion.json', dict(bones=B, clips=clips, spans=spans, acts=acts, dims=X.shape[1], fps=FPS), arrays); print(len(Q), 'frames')
