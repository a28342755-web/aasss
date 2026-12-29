"""Lets the ward curtains hang with Blender's cloth solver: drape.py [numbers of curtains] -> curtains.npz (level.py reads it). About a minute each."""
import bpy, math, os, sys, numpy as np
import level
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'curtains.npz')

def drape(W, L, drop, n, loose, seed, frames=170):
    """A cloth L wide on hooks along W metres, n folds; `loose` hooks have come off."""
    r = np.random.default_rng(seed); nu, nv = n * 12, 40; u = np.linspace(0, 1, nu + 1); hang = r.normal(1, .2, n + 1).cumsum(); hang = (hang - hang[0]) / (hang[-1] - hang[0]); x = np.interp(u, np.linspace(0, 1, n + 1), hang) * W; y = np.sin(u * n * 2 * np.pi); lo, hi = 0, .3
    for _ in range(30): a = (lo + hi) / 2; lo, hi = (a, hi) if np.hypot(np.diff(x), np.diff(a * y)).sum() < L else (lo, a)          # folds as deep as the spare width makes them
    j = np.arange(nv + 1) / nv; P = np.stack([np.repeat(x[:, None], nv + 1, 1), a * y[:, None] + r.normal(0, .0015, (nu + 1, nv + 1)), np.repeat(-j[None] * drop, nu + 1, 0)], 2)
    me = bpy.data.meshes.new('drape'); me.from_pydata(P.reshape(-1, 3).tolist(), [], [(i * (nv + 1) + k, i * (nv + 1) + k + 1, (i + 1) * (nv + 1) + k + 1, (i + 1) * (nv + 1) + k) for i in range(nu) for k in range(nv)]); o = bpy.data.objects.new('drape', me); sc = bpy.context.scene; sc.collection.objects.link(o)
    g = o.vertex_groups.new(name='hooks'); g.add([i * 12 * (nv + 1) for i in range(n + 1) if i not in loose], 1, 'REPLACE'); c = o.modifiers.new('c', 'CLOTH'); q = c.settings; q.vertex_group_mass = 'hooks'; q.quality = 6; q.mass = .25; q.tension_stiffness = q.compression_stiffness = 15; q.shear_stiffness = 5; q.bending_stiffness = .5; q.air_damping = 6
    c.collision_settings.use_self_collision = True; c.collision_settings.self_distance_min = .006; c.point_cache.frame_end = frames
    for k in range(1, frames + 1): sc.frame_set(k)
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data; G = np.empty(len(e.vertices) * 3, 'f4'); e.vertices.foreach_get('co', G); bpy.data.objects.remove(o); return G.reshape(nu + 1, nv + 1, 3)

if __name__ == '__main__':
    have = dict(np.load(OUT)) if os.path.exists(OUT) else {}
    for i in map(int, sys.argv[1:] or range(len(level.CURTAINS))):
        x0, x1, y, part = level.CURTAINS[i]; W = (x1 - x0) * part; n = round(W / .115); seed = (0, 1, 2, 13, 4)[i]; t = int(np.random.default_rng(seed).integers(2, n - 2)); G = drape(W, n * .21, 1.92, n, range(t, t + (1, 0, 2, 1, 2)[i]), seed)
        assert np.isfinite(G).all() and abs(G[..., 0]).max() < 4; have[f'c{i}'] = G[:, ::2].astype('f2'); print(i, 'width at the top', np.ptp(G[:, 0, 0]).round(2), 'at the bottom', np.ptp(G[:, -1, 0]).round(2), 'depth', np.ptp(G[..., 1]).round(2), flush=True)
    np.savez_compressed(OUT, **have)
