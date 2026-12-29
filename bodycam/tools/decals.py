"""Printed, painted and stained things on the walls, in one atlas with alpha. RECT gives metres and atlas coordinates; python decals.py <fonts dir> draws it."""
import math, os, sys
import numpy as np

SIZE = 2048
_L = [  # name, metres wide, metres high, pixels per metre
    ('graf1', 2.3, 1.0, 330), ('graf2', 1.7, 1.15, 330), ('graf3', 1.3, .95, 330), ('dir', 1.9, .34, 480), ('or', 1.5, .30, 560), ('drip1', .55, 1.7, 330), ('drip2', .42, 1.35, 330), ('splat', 1.0, 1.0, 330), ('soot', 1.3, 1.3, 250), ('cross', .95, .95, 330),
    ('notice', .30, .42, 1100), ('wash', .30, .42, 1000), ('calendar', .26, .38, 1000), ('f3', .55, .55, 420), ('exit', .50, .20, 760), ('hydrant', .42, .13, 760), ('r301', .30, .11, 900), ('r302', .30, .11, 900), ('r303', .30, .11, 900), ('r304', .30, .11, 900), ('r305', .30, .11, 900), ('wc', .30, .11, 900), ('stop', .62, .20, 620)]
def _pack():
    out, x, y, row = {}, 4, 4, 0
    for n, w, h, k in sorted(_L, key=lambda q: -q[2] * q[3]):
        a, b = round(w * k), round(h * k)
        if x + a + 4 > SIZE: x, y, row = 4, y + row + 8, 0
        out[n] = (w, h, x, y, a, b); x += a + 8; row = max(row, b)
    assert y + row + 4 <= SIZE, 'atlas overflow'; return out
RECT = _pack()

def draw(fonts, out):
    from PIL import Image, ImageDraw, ImageFont, ImageFilter
    from materials import noise, step
    f = lambda s, n='NanumGothic-ExtraBold': ImageFont.truetype(f'{fonts}/{n}.ttf', s); r = np.random.default_rng(5); atlas = Image.new('RGBA', (SIZE, SIZE), (128, 124, 116, 0)); nz = noise(1024, 2, None, 1.4, 301); nf = noise(1024, 30, None, .6, 302)
    def put(n, im, wear=.5, a=None):                       # printed matter: yellowing, scuffs, torn specks
        w, h = im.size; q = np.asarray(im.convert('RGBA'), 'f4') / 255; u, v = r.integers(0, 1024 - min(w, 1000)), r.integers(0, 1024 - min(h, 1000)); k, j = nz[v:v + h, u:u + w], nf[v:v + h, u:u + w]; k = np.resize(k, (h, w)); j = np.resize(j, (h, w))
        q[..., :3] *= 1 - wear * (.10 + .10 * step(-.5, 2, k))[..., None] * np.array([.6, .9, 1.5]); q[..., :3] = q[..., :3] * (1 - (st := step(1.0, 2.2, k + .5 * j) * wear * .7)[..., None]) + np.array([.34, .29, .22]) * st[..., None]; q[..., 3] *= 1 - step(2.3, 2.5, k + .7 * j) * (wear > .2)
        x, y = RECT[n][2:4]; atlas.paste(Image.fromarray((np.clip(q, 0, 1) * 255).astype('u1'), 'RGBA'), (x, y))
    def new(n, c): im = Image.new('RGBA', RECT[n][4:], c); return im, ImageDraw.Draw(im), *im.size
    for n, no, ko, en in (('r301', '301', '원무과', 'Administration'), ('r302', '302', '진료실', 'Consulting Room'), ('r303', '303', '병  실', 'Ward'), ('r304', '304', '병  실', 'Ward'), ('r305', '305', '사무실', 'Office'), ('wc', '', '화장실', 'Toilet')):
        im, d, w, h = new(n, (226, 226, 218, 255)); d.rectangle([0, 0, int(w * .30), h], fill=(28, 78, 112, 255)); d.text((w * .15, h * .5), no or 'WC', font=f(30, 'NanumGothic-Bold'), fill=(240, 240, 236), anchor='mm'); d.text((w * .64, h * .38), ko, font=f(36), fill=(36, 44, 50), anchor='mm'); d.text((w * .64, h * .78), en, font=f(15, 'NanumGothic-Regular'), fill=(60, 66, 70), anchor='mm'); put(n, im, .7)
    im, d, w, h = new('dir', (30, 84, 110, 255)); d.text((w * .25, h * .40), '←  수술실   304 병실', font=f(44), fill=(238, 238, 234), anchor='mm'); d.text((w * .25, h * .78), 'Operating Room   Ward', font=f(20, 'NanumGothic-Regular'), fill=(214, 220, 222), anchor='mm'); d.text((w * .74, h * .40), '진료실   303 병실  →', font=f(44), fill=(238, 238, 234), anchor='mm'); d.text((w * .74, h * .78), 'Consulting Room   Ward', font=f(20, 'NanumGothic-Regular'), fill=(214, 220, 222), anchor='mm'); d.line([w / 2, 18, w / 2, h - 18], fill=(150, 180, 190), width=2); put('dir', im, .6)
    im, d, w, h = new('or', (232, 232, 224, 255)); d.text((w * .32, h * .52), '수 술 실', font=f(88), fill=(20, 92, 70), anchor='mm'); d.text((w * .76, h * .52), 'OPERATING ROOM', font=f(34, 'NanumGothic-Bold'), fill=(40, 52, 50), anchor='mm'); put('or', im, .8)
    im, d, w, h = new('stop', (190, 34, 28, 255)); d.text((w / 2, h * .36), '관계자외 출입금지', font=f(40), fill=(242, 240, 234), anchor='mm'); d.text((w / 2, h * .74), 'AUTHORIZED PERSONNEL ONLY', font=f(18, 'NanumGothic-Bold'), fill=(242, 232, 226), anchor='mm'); put('stop', im, .7)
    im, d, w, h = new('exit', (12, 112, 66, 255)); d.rectangle([w * .04, h * .1, w * .33, h * .9], fill=(226, 236, 226, 255)); g = (12, 112, 66, 255); d.ellipse([w * .20, h * .17, w * .245, h * .29], fill=g)
    for a in (((.215, .31), (.18, .55)), ((.215, .33), (.28, .42)), ((.21, .34), (.14, .40)), ((.18, .55), (.235, .66)), ((.235, .66), (.215, .84)), ((.18, .55), (.15, .72)), ((.15, .72), (.085, .74))): d.line([(a[0][0] * w, a[0][1] * h), (a[1][0] * w, a[1][1] * h)], fill=g, width=11)
    d.text((w * .66, h * .40), '비 상 구', font=f(56), fill=(236, 242, 234), anchor='mm'); d.text((w * .66, h * .78), 'EXIT', font=f(30, 'NanumGothic-Bold'), fill=(226, 236, 226), anchor='mm'); put('exit', im, .5)
    im, d, w, h = new('hydrant', (0, 0, 0, 0)); d.text((w / 2, h * .5), '소 화 전', font=f(74), fill=(238, 234, 226, 255), anchor='mm'); put('hydrant', im, .6)
    im, d, w, h = new('f3', (0, 0, 0, 0)); d.text((w / 2, h / 2), '3', font=f(230), fill=(38, 78, 66, 235), anchor='mm'); d.text((w * .84, h * .84), '층', font=f(44), fill=(38, 78, 66, 235), anchor='mm'); put('f3', im, .8)
    im, d, w, h = new('notice', (236, 234, 224, 255)); d.rectangle([12, 12, w - 12, h - 12], outline=(40, 40, 44), width=3); d.text((w / 2, 62), '공    고', font=f(46), fill=(30, 30, 34), anchor='mm')
    for i, t in enumerate(('본 병원은 경영상의 사유로', '모든 진료를 종료하였습니다.', '', '의무기록 사본이 필요하신 분은', '관할 보건소로 문의하시기 바랍니다.', '', '무단 출입 시 관련 법령에 따라', '처벌받을 수 있습니다.')): d.text((28, 118 + i * 30), t, font=f(18, 'NanumGothic-Bold'), fill=(40, 40, 44), anchor='lm')
    d.text((w / 2, h - 52), '병   원   장', font=f(24), fill=(30, 30, 34), anchor='mm'); d.ellipse([w - 88, h - 82, w - 30, h - 24], outline=(190, 40, 34), width=4); d.text((w - 59, h - 53), '병원\n장인', font=f(14), fill=(190, 40, 34), anchor='mm', align='center'); put('notice', im, 1)
    im, d, w, h = new('wash', (222, 232, 232, 255)); d.rectangle([0, 0, w, 84], fill=(34, 104, 128)); d.text((w / 2, 42), '올바른 손 씻기', font=f(32), fill=(240, 244, 242), anchor='mm')
    for i, t in enumerate(('손바닥을 마주 문지릅니다', '손등과 손바닥을 문지릅니다', '깍지를 끼고 문지릅니다', '손톱 밑을 문지릅니다', '흐르는 물에 30초 헹굽니다')): d.ellipse([22, 112 + i * 56, 54, 144 + i * 56], fill=(34, 104, 128)); d.text((38, 128 + i * 56), str(i + 1), font=f(19), fill=(240, 244, 242), anchor='mm'); d.text((66, 128 + i * 56), t, font=f(16, 'NanumGothic-Bold'), fill=(44, 60, 66), anchor='lm')
    put('wash', im, 1)
    im, d, w, h = new('calendar', (238, 236, 228, 255)); d.rectangle([0, 0, w, 96], fill=(150, 44, 40)); d.text((w / 2, 46), '3', font=f(64), fill=(242, 238, 230), anchor='mm')
    for i in range(31): c = (i + 3) % 7; d.text((26 + c * 35, 136 + (i + 3) // 7 * 42), str(i + 1), font=f(19, 'NanumGothic-Bold'), fill=(176, 44, 38) if c == 0 else (52, 54, 60), anchor='mm')
    d.text((w / 2, h - 18), '의약품 도매', font=f(14), fill=(70, 70, 76), anchor='mm'); put('calendar', im, 1)
    def spray(n, items, col):                               # soft overspray, dense core, drips
        w, h = RECT[n][4:]; core = Image.new('L', (w, h)); d = ImageDraw.Draw(core)
        for it in items:
            if isinstance(it[0], str): d.text(it[1], it[0], font=f(it[2], 'NanumPenScript-Regular'), fill=255, anchor='mm', stroke_width=it[3], stroke_fill=255)
            else: d.line([(x * w, y * h) for x, y in it[0]], fill=255, width=it[1], joint='curve')
        c = np.asarray(core, 'f4') / 255; ys, xs = np.where(c > .9)
        for _ in range(int(len(ys) / 1500) + 2): i = r.integers(len(ys)); L = int(10 + r.random() ** 2 * h * .30); d.line([(int(xs[i]), int(ys[i])), (int(xs[i]) + int(r.integers(-1, 2)), min(h, int(ys[i]) + L))], fill=235, width=int(r.integers(2, 4)))
        b = np.asarray(core.filter(ImageFilter.GaussianBlur(1.6)), 'f4') / 255; o = np.asarray(core.filter(ImageFilter.GaussianBlur(9)), 'f4') / 255; k = np.resize(nf[:h, :w], (h, w)); a = np.clip(step(.25, .75, b) * (.90 + .05 * k) + o * step(-.2, 1.4, k + o) * .5, 0, 1); im = np.dstack([np.broadcast_to(np.array(col) / 255 * 1., (h, w, 3)) * (1 + .05 * k[..., None]), a]); atlas.paste(Image.fromarray((np.clip(im, 0, 1) * 255).astype('u1'), 'RGBA'), RECT[n][2:4])
    w, h = RECT['graf1'][4:]; spray('graf1', [('돌아가', (w * .42, h * .42), 260, 5), ([(.10, .84), (.35, .80), (.62, .86), (.9, .78)], 9)], (24, 24, 28)); w, h = RECT['graf2'][4:]; spray('graf2', [('여긴', (w * .36, h * .28), 170, 4), ('아무도 없다', (w * .5, h * .66), 150, 4)], (150, 26, 22))
    w, h = RECT['graf3'][4:]; spray('graf3', [('다녀감', (w * .5, h * .36), int(h * .54), 3), ('2023. 8. 6', (w * .56, h * .76), int(h * .27), 2)], (28, 52, 118)); spray('cross', [([(.14, .12), (.86, .88)], 17), ([(.88, .10), (.12, .90)], 17)], (168, 28, 22))
    y, x = np.mgrid[:1024, :1024]
    for n, k in (('drip1', 1), ('drip2', 2)):               # dirty water runs down from the top edge
        w, h = RECT[n][4:]; s = noise(1024, 1, 200, 1.1, 310 + k, .06, 1)[:h, :w] + .5 * noise(1024, 2, 30, 2, 320 + k)[:h, :w]; v = np.arange(h)[:, None] / h; u = np.arange(w)[None] / w; a = step(-.2, 1.9, s + .9 - 2.0 * v) * step(0, .16, u) * step(1, .84, u) * (1 - v) ** .6; atlas.paste(Image.fromarray((np.dstack([np.broadcast_to([.26, .20, .13], (h, w, 3)), a * .72]) * 255).astype('u1'), 'RGBA'), RECT[n][2:4])
    w, h = RECT['splat'][4:]; v, u = np.mgrid[:h, :w] / h - .5; a = step(.5, .12, np.hypot(u, v) + noise(1024, 1, 60, 1.9, 331)[:h, :w] * .07); a = a * (.45 + .55 * step(-.8, .9, noise(1024, 6, None, 1.2, 332)[:h, :w])); atlas.paste(Image.fromarray((np.dstack([np.broadcast_to([.22, .18, .12], (h, w, 3)), a * .66]) * 255).astype('u1'), 'RGBA'), RECT['splat'][2:4])
    w, h = RECT['soot'][4:]; v, u = np.mgrid[:h, :w] / h - .5; a = step(.52, .0, np.hypot(u * 1.25, v + .06) + noise(1024, 1, 40, 2.2, 333)[:h, :w] * .05) ** 1.4; atlas.paste(Image.fromarray((np.dstack([np.broadcast_to([.045, .042, .04], (h, w, 3)), a * .92]) * 255).astype('u1'), 'RGBA'), RECT['soot'][2:4])
    atlas.save(out, 'WEBP', quality=90, method=4)

if __name__ == '__main__': draw(sys.argv[1], os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'tex', 'decals.webp'))
