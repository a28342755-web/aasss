"""The light of the day, shared by bake.py and outside.py: a low winter sun in the south-south-west and a plain sky turned to match it.
Units: the sky averages 1; the sun's irradiance over pi is 6."""
import math
import bpy
import numpy as np
from mathutils import Vector
from scipy import ndimage as nd

AZ, EL = math.radians(28), math.radians(17); SUN_DIR = np.array([-math.sin(AZ) * math.cos(EL), -math.cos(AZ) * math.cos(EL), math.sin(EL)]); LUM = np.array([.2126, .7152, .0722])
SUN = np.array([1., .79, .56]); SUN *= 6 / (SUN @ LUM)
tree = lambda x: x.node_tree if x.node_tree else (setattr(x, 'use_nodes', True) or x.node_tree)

def picture(path):
    """Upper half of the sky, zenith first, with its sun under SUN_DIR. Column 0 looks along +Y, a quarter further along -X... see `around`."""
    im = bpy.data.images.load(path); w, h = im.size; a = np.empty(w * h * 4, 'f4'); im.pixels.foreach_get(a); bpy.data.images.remove(im); a = a.reshape(h, w, 4)[::-1][:h // 2, :, :3]; h //= 2; l = nd.uniform_filter(a @ LUM, 9, mode=('nearest', 'wrap')); j, i = np.unravel_index(l.argmax(), l.shape)
    el = 90 - (np.arange(h) + .5) / h * 90; e0, e1 = 90 - (j + .5) / h * 90, math.degrees(EL); src = np.interp(el, [0, e1, 90], [0, e0, 90]); a = nd.map_coordinates(a, [((90 - src) / 90 * h - .5)[:, None, None] * np.ones((1, w, 3)), np.arange(w)[None, :, None] * np.ones((h, 1, 3)), np.arange(3)[None, None] * np.ones((h, w, 1))], order=1, mode='nearest')     # lifts the sun of the picture to ours
    a = np.roll(a, round(around(SUN_DIR) * w) - i, 1); l = a @ LUM; a *= np.minimum(1, 6 * np.median(l) / np.maximum(l, 1e-6))[..., None]; l = (a @ LUM)[..., None]; a = l * .25 + a * .75; ww = np.sin(np.radians(el)) * np.cos(np.radians(el)); return (a / ((a @ LUM).mean(1) @ ww / ww.sum())).astype('f4')
around = lambda d: (.5 - math.atan2(d[1], d[0]) / 2 / math.pi) % 1                                          # column of a direction, as Blender's environment texture lays it out

def light(sc, sky):
    """World and sun of a scene. Below the horizon the sky goes on in the colour of its lowest rows."""
    low = sky[-40:].mean((0, 1)); a = np.ones((sky.shape[0] * 2, sky.shape[1], 4), 'f4'); a[:len(sky), :, :3] = sky; a[len(sky):, :, :3] = low * .8; im = bpy.data.images.new('sky', a.shape[1], a.shape[0], float_buffer=True); im.colorspace_settings.name = 'Non-Color'; im.pixels.foreach_set(a[::-1].ravel()); im.update()
    w = bpy.data.worlds.new('sky'); sc.world = w; n = tree(w); e = n.nodes.new('ShaderNodeTexEnvironment'); e.image = im; b = n.nodes.get('Background') or n.nodes.new('ShaderNodeBackground'); n.links.new(e.outputs[0], b.inputs[0])
    s = bpy.data.lights.new('sun', 'SUN'); s.energy = float(SUN.max() * math.pi); s.color = SUN / SUN.max(); s.angle = .0093; o = bpy.data.objects.new('sun', s); o.rotation_euler = Vector(SUN_DIR).to_track_quat('Z', 'Y').to_euler(); sc.collection.objects.link(o); return o
