#!/usr/bin/env python3
"""Generate painted / pixel art for Orthea with the free Pollinations.ai image API, then post-process it for the game.

  backgrounds: wide realm panoramas -> watermark cropped, made horizontally seamless, scaled to 540 px tall,
               reduced to a limited palette (pixel-art texture at the game's 24 px/m resolution)
  monsters:    side-view sprites on white -> background keyed out, trimmed, scaled, palette-reduced
  title:       key art for the title screen

  textures:    seamless ground fill per theme (4x4 tiles)

Usage: python3 orthea/tools/gen_art.py bg|title|tex|mon [names...]   (outputs into orthea/game/assets/)
Art comes from Pollinations.ai (free, no key). Re-running skips files that already exist.
"""
import base64, hashlib, io, json, os, sys, time, urllib.parse, urllib.request
from collections import deque
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'game', 'assets')
API = 'https://image.pollinations.ai/prompt/'
PACK = os.path.join(OUT, 'pack')
CACHE = os.environ.get('ORTHEA_GEN_CACHE', os.path.expanduser('~/.cache/orthea-gen'))  # raw downloads, so re-processing is free
BG_STYLE = (', wide panoramic 2D side-scrolling video game background, painterly detailed pixel art, atmospheric perspective,'
            ' layered depth, cinematic soft lighting, no characters, no text, no UI')

# realm scenes (day; night variants for open-sky themes). Orthea's own places, not any other game's.
BG = {
    'plains': ('rolling green meadows, distant blue mountains, scattered round trees, small medieval village far away, fluffy clouds, bright morning sky',
               'moonlit meadows under a starry night sky, distant mountains, warm village lights far away, fireflies'),
    'forest': ('ancient enchanted forest of giant mossy trees, sun rays through the canopy, floating spirit lights, ferns',
               'dark enchanted forest at night, glowing blue spirit lights, moonbeams through giant trees, mist'),
    'snow': ('frozen tundra with jagged snowy peaks, ice crystals, pale blue sky, distant frozen lake',
             'snowy mountains under green aurora borealis, starry night, frozen lake'),
    'desert': ('golden desert dunes with ancient ruined sandstone pillars, heat haze, blazing sun',
               'desert dunes under a starry night, silhouettes of ruined temples, cool blue moonlight'),
    'swamp': ('misty murky swamp, twisted dead trees, hanging moss, green fog over dark water',
              'poisonous swamp at night, glowing mushrooms, thick green fog, twisted trees'),
    'volcano': ('volcanic wasteland with rivers of lava, erupting volcano, ash clouds, red orange sky', None),
    'coast': ('sunny coastline with white cliffs, stone lighthouse, turquoise sea, sailing ships, seagulls',
              'moonlit coast with a lighthouse beam over a dark sea, starry sky'),
    'mountain': ('towering rocky mountain range with ancient dragon skeleton ridges, cliffs, eagles, clouds',
                 'rocky mountain range at night, starlit sky, crescent moon, distant campfires'),
    'cave': ('vast underground cavern with stalactites, glowing fungi, an underground river, cave mouth light', None),
    'crystal': ('huge underground cavern full of giant glowing amethyst crystal pillars, pink and violet light, rocky floor, sparkling', None),
    'dwarf': ('underground dwarven city carved into rock, glowing forges, lanterns, giant stone pillars, bridges', None),
    'necro': ('eerie underground catacombs with rows of stone arches and tombs, ghostly green flames in braziers, mist, no people', None),
    'abyss': ('dark abyssal chasm deep underground, glowing blue fissures, floating rocks, bottomless depth', None),
    'inferno': ('infernal underground realm, lava falls, magma lake, obsidian spires, red glow', None),
    'void': ('cosmic void realm of shattered space, purple nebula, floating broken fragments, stars', None),
    'sky': ('floating islands above a sea of clouds, waterfalls pouring off islands, bright blue sky, sunlight',
            'floating islands above the clouds under a starry night sky, aurora, moonlight'),
    'cloud': ('endless sea of soft clouds with distant cloud castles, pastel sky, sunlight',
              'sea of clouds at night, distant cloud castles with glowing windows, starry sky'),
    'wind': ('windswept floating cliffs with tall windmills, streaks of wind, blue sky, birds',
             'windswept floating cliffs with windmills at night, moonlit clouds'),
    'city': ('celestial city of white marble towers and golden domes floating above the clouds, sunlight',
             'celestial floating city at night, glowing windows, golden domes, starry sky'),
    'storm': ('stormy sky with lightning, dark rolling clouds, floating rocks, rain', None),
    'coral': ('colorful coral reef underwater, light rays from the surface, schools of fish, sea plants', None),
    'seacity': ('sunken ancient city on the deep ocean floor, domes and towers covered in coral, fish, glowing windows, deep blue water, light rays from above, no sky', None),
    'seaforest': ('underwater kelp forest, glowing bioluminescent plants, light rays, bubbles', None),
    'seamount': ('underwater mountain range with glowing hydrothermal vents, rocky peaks, deep blue', None),
    'deep': ('deep sea abyss in darkness, bioluminescent creatures, faint glowing particles', None),
}
SEED_BUMP = {'crystal': 50, 'necro': 50, 'seacity': 50}  # re-rolled scenes

# ground fill materials per theme (seamless, 4x4 tiles at 24 px/m)
TEX = {
    'plains': 'rich brown soil with small pebbles and thin roots', 'forest': 'dark loamy forest soil with roots and moss patches',
    'snow': 'packed snow over blue grey frozen rock', 'desert': 'layered golden sandstone with sand', 'swamp': 'dark wet mud with moss and puddles',
    'volcano': 'dark basalt rock with glowing orange lava cracks', 'coast': 'light sandstone with embedded shells and sand',
    'mountain': 'grey granite rock with cracks', 'cave': 'dark brown cave rock with cracks and pebbles', 'crystal': 'dark purple rock with small glowing violet crystals',
    'dwarf': 'carved dwarven stone bricks', 'necro': 'old grey crypt stone bricks with small bones', 'abyss': 'dark blue black rock with faint glowing blue fissures',
    'inferno': 'black obsidian rock with red magma veins', 'void': 'dark violet cosmic stone with tiny stars', 'sky': 'white marble stone with faint gold veins',
    'cloud': 'soft packed pale blue white cloud stone', 'wind': 'pale grey wind eroded stone', 'city': 'white marble paving stones with gold inlay',
    'storm': 'dark slate rock', 'coral': 'pink coral rock and sand', 'seacity': 'ancient underwater stone tiles with barnacles',
    'seaforest': 'dark green seabed rock with kelp roots', 'seamount': 'dark blue volcanic seabed rock', 'deep': 'black abyssal rock with faint glowing specks',
}

TITLE = ('epic fantasy key art: a vast world of four realms, grand green plains with a castle, floating islands with waterfalls '
         'in the sky above, glowing crystal caverns below the ground, an underwater city, sunrise, painterly detailed pixel art, '
         'cinematic, no text')


# Art ships as small scripts holding a PNG data URI (assets/pack/<kind>_<name>.js) listed in assets/index.js: the Android
# app runs from file:// where drawing a plain image file would taint the canvas (no getImageData, no WebGL upload).
def pack_path(key):
    return os.path.join(PACK, key.replace('/', '_') + '.js')


def save(key, im):
    os.makedirs(PACK, exist_ok=True)
    buf = io.BytesIO()
    im.save(buf, 'PNG', optimize=True)
    with open(pack_path(key), 'w', encoding='ascii') as f:
        f.write('var O = globalThis.O || (globalThis.O = {});\n(O.ARTDATA || (O.ARTDATA = {}))[%s] = \'data:image/png;base64,%s\';\n'
                % (json.dumps(key), base64.b64encode(buf.getvalue()).decode('ascii')))
    write_index()


def write_index():
    keys = sorted(f[:-3].replace('_', '/', 1) for f in os.listdir(PACK) if f.endswith('.js'))
    with open(os.path.join(OUT, 'index.js'), 'w', encoding='ascii') as f:
        f.write('// generated by tools/gen_art.py: art packs available in assets/pack/\nvar O = globalThis.O || (globalThis.O = {});\nO.ART = %s;\n'
                % json.dumps({k: 1 for k in keys}, separators=(',', ':')))


def fetch(prompt, w, h, seed, tries=6):
    url = API + urllib.parse.quote(prompt) + '?' + urllib.parse.urlencode({'width': w, 'height': h, 'nologo': 'true', 'seed': seed})
    cached = os.path.join(CACHE, hashlib.sha1(url.encode()).hexdigest() + '.img')
    if os.path.exists(cached):
        return Image.open(cached).convert('RGB')
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'orthea-asset-builder'}), timeout=240) as r:
                data = r.read()
            im = Image.open(io.BytesIO(data)).convert('RGB')
            os.makedirs(CACHE, exist_ok=True)
            with open(cached, 'wb') as f:
                f.write(data)
            return im
        except Exception as e:  # rate limits / transient failures: back off and retry
            print('  retry', i + 1, e, flush=True)
            time.sleep(6 * (i + 1))
    raise RuntimeError('generation failed: ' + prompt[:60])


def crop_mark(im, frac=0.075):
    return im.crop((0, 0, im.width, int(im.height * (1 - frac))))  # drops the bottom watermark strip


def seamless(im, frac=0.18):
    w, h = im.size
    o = int(w * frac)
    out = im.crop((0, 0, w - o, h))
    head, tail = im.crop((0, 0, o, h)), im.crop((w - o, 0, w, h))
    mask = Image.linear_gradient('L').rotate(-90).resize((o, h))  # 255 at the left edge (tail) -> 0 where the original head resumes
    out.paste(Image.composite(tail, head, mask), (0, 0))
    return out


def seamless2(im, frac=0.25):
    """Seamless in both axes: wrap-around cross-fade of the edges (horizontal pass, then vertical)."""
    im = seamless(im, frac)
    return seamless(im.rotate(90, expand=True), frac).rotate(-90, expand=True)


def pixelate(im, height, colors):
    w = round(im.width * height / im.height)
    im = im.resize((w, height), Image.LANCZOS)
    return im.quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)


def key_white(im, dark=False):
    """Flood-fill the plain background from the borders to transparency: light and unsaturated (and its soft shadow), or
    near-black for pale subjects drawn on black."""
    im = im.convert('RGBA')
    w, h = im.size
    px = im.load()

    def bg(c):
        r, g, b = c[:3]
        mx, mn = max(r, g, b), min(r, g, b)
        return mx < 60 and (mx - mn) < 30 if dark else mx > 150 and (mx - mn) < 40
    seen = bytearray(w * h)
    q = deque()
    for x in range(w):
        q.append((x, 0)); q.append((x, h - 1))
    for y in range(h):
        q.append((0, y)); q.append((w - 1, y))
    while q:
        x, y = q.popleft()
        i = y * w + x
        if seen[i]:
            continue
        seen[i] = 1
        if not bg(px[x, y]):
            continue
        px[x, y] = (0, 0, 0, 0)
        if x > 0: q.append((x - 1, y))
        if x < w - 1: q.append((x + 1, y))
        if y > 0: q.append((x, y - 1))
        if y < h - 1: q.append((x, y + 1))

    # enclosed holes of pure background colour (between legs, under arms): larger than a highlight, so not an eye glint
    def hole(c):
        r, g, b = c[:3]
        mx, mn = max(r, g, b), min(r, g, b)
        return c[3] and (mx < 22 if dark else mn > 228) and mx - mn < 22
    for y0 in range(h):
        for x0 in range(w):
            if seen[y0 * w + x0] == 2 or not hole(px[x0, y0]):
                continue
            comp, q2 = [], deque([(x0, y0)])
            seen[y0 * w + x0] = 2
            while q2:
                x, y = q2.popleft()
                comp.append((x, y))
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                    if 0 <= nx < w and 0 <= ny < h and seen[ny * w + nx] != 2 and hole(px[nx, ny]):
                        seen[ny * w + nx] = 2
                        q2.append((nx, ny))
            if len(comp) > w * h // 2500:
                for x, y in comp:
                    px[x, y] = (0, 0, 0, 0)
    return im


_seg = []


def cutout(im):
    """Subject mask from the u2net-family 'silueta' salient-object model (rembg's release, MIT) via onnxruntime; None when
    the model or runtime is missing (then the plain-background flood fill is used alone)."""
    model = os.path.join(CACHE, 'silueta.onnx')
    try:
        import numpy as np
        import onnxruntime as ort
    except ImportError:
        return None
    if not os.path.exists(model):
        return None
    if not _seg:
        _seg.append(ort.InferenceSession(model, providers=['CPUExecutionProvider']))
    sess = _seg[0]
    a = np.asarray(im.convert('RGB').resize((320, 320), Image.LANCZOS), dtype=np.float32)
    a = a / max(float(a.max()), 1e-6)
    a = (a - np.array([0.485, 0.456, 0.406], dtype=np.float32)) / np.array([0.229, 0.224, 0.225], dtype=np.float32)
    pred = sess.run(None, {sess.get_inputs()[0].name: a.transpose(2, 0, 1)[None].astype(np.float32)})[0][0, 0]
    pred = (pred - pred.min()) / max(float(pred.max() - pred.min()), 1e-6)
    return Image.fromarray((pred * 255).astype('uint8'), 'L').resize(im.size, Image.LANCZOS)


def sprite(im, height, colors=28, dark=False):
    im = crop_mark(im, 0.07)
    m = cutout(im)
    if m is not None:  # model matte, sharpened; the flood fill still clears plain background it left behind
        from PIL import ImageChops
        keyed = key_white(im, dark).split()[3]
        im = im.convert('RGBA')
        im.putalpha(ImageChops.darker(m.point(lambda v: 255 if v > 128 else 0), keyed))
    else:
        im = key_white(im, dark)
    bbox = im.getbbox()
    if not bbox:
        raise RuntimeError('empty sprite')
    im = im.crop(bbox)
    w = max(1, round(im.width * height / im.height))
    im = im.resize((w, height), Image.LANCZOS)
    a = im.split()[3].point(lambda v: 255 if v > 110 else 0)  # hard pixel edges
    rgb = im.convert('RGB').quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB')
    rgb.putalpha(a)
    return rgb


def do_bg(names):
    for name in names or BG:
        day, night = BG[name]
        for variant, scene in (('day', day), ('night', night)):
            key = 'bg/%s_%s' % (name, variant)
            if not scene or os.path.exists(pack_path(key)):
                continue
            print('bg', name, variant, flush=True)
            try:
                im = fetch(scene + BG_STYLE, 1792, 768, 1000 + len(name) * 7 + (0 if variant == 'day' else 1) + SEED_BUMP.get(name, 0))
                save(key, pixelate(seamless(crop_mark(im)), 540, 72))
            except Exception as e:
                print('  skip', name, variant, e, flush=True)


def do_title():
    os.makedirs(os.path.join(OUT, 'ui'), exist_ok=True)
    path = os.path.join(OUT, 'ui', 'title.png')
    if not os.path.exists(path):
        try:
            im = fetch(TITLE, 1792, 1008, 77)
            pixelate(crop_mark(im), 540, 96).save(path, optimize=True)
        except Exception as e:
            print('  skip title', e, flush=True)


def do_tex(names):
    for name in names or TEX:
        key = 'tex/' + name
        if os.path.exists(pack_path(key)):
            continue
        print('tex', name, flush=True)
        try:
            im = fetch('seamless tileable texture of ' + TEX[name] + ', flat front view, even lighting, 16-bit pixel art game tileset, no objects, no text',
                       512, 512, 2000 + len(name) * 11)
            im = crop_mark(im, 0.08)
            side = min(im.size)
            save(key, pixelate(seamless2(im.crop((0, 0, side, side))), 96, 24))
        except Exception as e:
            print('  skip', name, e, flush=True)


def do_mon(names):
    """names: entries of mon_prompts.json {id: [prompt, height_px]} (built by the client data, see build_mon_prompts)."""
    src = os.path.join(ROOT, 'tools', 'mon_prompts.json')
    table = json.load(open(src, encoding='utf-8'))
    for mid in names or table:
        prompt, height, dark = (table[mid] + [False])[:3]
        key = 'mon/' + mid
        if os.path.exists(pack_path(key)):
            continue
        print('mon', mid, prompt[:70], flush=True)
        try:
            im = fetch(prompt + ', side view facing right, full body, 16-bit pixel art game sprite, bold dark outline, centered, no ground, no shadow, plain '
                       + ('black' if dark else 'white') + ' background', 512, 512, 4000 + int(mid[1:]))
            save(key, sprite(im, height, dark=dark))
        except Exception as e:
            print('  skip', mid, e, flush=True)


def do_pack(names):
    """Move loose PNGs (assets/{bg,mon,tex}/*.png) into packs."""
    for kind in ('bg', 'mon', 'tex'):
        d = os.path.join(OUT, kind)
        for f in sorted(os.listdir(d)) if os.path.isdir(d) else []:
            if f.endswith('.png'):
                save(kind + '/' + f[:-4], Image.open(os.path.join(d, f)))
                os.remove(os.path.join(d, f))
        if os.path.isdir(d) and not os.listdir(d):
            os.rmdir(d)


if __name__ == '__main__':
    cmd, rest = sys.argv[1], sys.argv[2:]
    {'bg': do_bg, 'title': lambda r: do_title(), 'mon': do_mon, 'tex': do_tex, 'pack': do_pack}[cmd](rest)
