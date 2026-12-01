#!/usr/bin/env python3
"""Extract the XV skill balancing tables (v2.62) -> JSON rows.

usage: python3 -I extract_skill_specs.py <v2.62.pdf> <out.json>
The PDF tables have no ruling lines, so rows/columns are rebuilt from word coordinates:
columns by x (name | resource | cooldown | cast/stagger | coefficient & key values), rows by the
'액티브 N:' / '패시브 N:' anchors in column 0, other cell blocks attached to the nearest anchor centre.
"""
import json, re, sys
import pdfplumber

pdf_path, out = sys.argv[1], sys.argv[2]
COLS = [0, 160, 250, 345, 440, 9999]

def col_of(x):
    for i in range(5):
        if COLS[i] <= x < COLS[i + 1]:
            return i
    return 4

def lines_of(words):
    """group words into lines by 'top' (tolerance 4px)"""
    words = sorted(words, key=lambda w: (w['col'], round(w['top']), w['x0']))
    lines = []
    for w in words:
        if lines and abs(lines[-1]['top'] - w['top']) < 2 and lines[-1]['col'] == w['col']:
            lines[-1]['words'].append(w)
            lines[-1]['bottom'] = max(lines[-1]['bottom'], w['bottom'])
        else:
            lines.append({'top': w['top'], 'bottom': w['bottom'], 'col': w['col'], 'words': [w]})
    for l in lines:
        l['words'].sort(key=lambda w: w['x0'])
        l['text'] = join_words(l['words'])
    return lines

def join_words(ws):
    s = ''
    prev = None
    for w in ws:
        if prev is not None and w['x0'] - prev['x1'] > 1.5:
            s += ' '
        s += w['text']
        prev = w
    return s

def blocks_of(lines, gap=15.2):
    blocks = []
    for l in sorted(lines, key=lambda l: l['top']):
        if blocks and l['top'] - blocks[-1]['bottom'] < gap:
            blocks[-1]['lines'].append(l)
            blocks[-1]['bottom'] = max(blocks[-1]['bottom'], l['bottom'])
        else:
            blocks.append({'top': l['top'], 'bottom': l['bottom'], 'lines': [l]})
    for b in blocks:
        b['center'] = (b['top'] + b['bottom']) / 2
        b['text'] = merge_lines([l['text'] for l in b['lines']])
    return blocks

def merge_lines(texts):
    """Korean text wraps mid-word in narrow cells; join without space when the break splits a word."""
    s = ''
    for t in texts:
        if not s:
            s = t
            continue
        a, b = s[-1], t[0]
        if re.match(r'[가-힣]', a) and re.match(r'[가-힣]', b):
            s += t  # mid-word wrap (cells are ~6 hangul wide)
        else:
            s += ' ' + t
    return s

rows, jobs = [], []
family = None
pending_heading = None
with pdfplumber.open(pdf_path) as pdf:
    for pi, page in enumerate(pdf.pages):
        words = page.extract_words(extra_attrs=['size'], return_chars=True)
        for w in words:  # use the text baseline: font ascent differs between Hangul and Latin glyphs
            w['top'] = page.height - w['chars'][0]['matrix'][5]
            w['bottom'] = w['top'] + 0.5
        head_words = [w for w in words if w['size'] > 15]
        body_words = [w for w in words if w['size'] <= 15]
        # headings (family 23pt / job 17pt), possibly wrapped over lines
        hl = []
        for w in sorted(head_words, key=lambda w: (round(w['top']), w['x0'])):
            if hl and abs(hl[-1]['top'] - w['top']) < 4:
                hl[-1]['ws'].append(w)
            else:
                hl.append({'top': w['top'], 'size': round(w['size']), 'ws': [w]})
        headings = []
        for h in hl:
            txt = join_words(sorted(h['ws'], key=lambda w: w['x0']))
            if headings and headings[-1]['size'] == h['size'] and h['top'] - headings[-1]['last'] < 40 \
                    and not re.match(r'^(\d+\.|\d+\))', txt):
                headings[-1]['text'] = merge_lines([headings[-1]['text'], txt])
                headings[-1]['last'] = h['top']
            else:
                headings.append({'top': h['top'], 'size': h['size'], 'text': txt, 'last': h['top']})
        for w in body_words:
            w['col'] = col_of(w['x0'])
        # drop table header words
        body_lines = [l for l in lines_of(body_words)
                      if not re.match(r'^(스킬명|자원|쿨다운|시전 ?/ ?경직|계수 ?\(S\) ?및 ?핵심 ?수|치|시전)$', l['text'])]
        # split the page into segments at job headings so rows never attach across jobs
        cuts = [h for h in headings if h['size'] in (16, 17, 18)]
        fam_heads = [h for h in headings if h['size'] >= 20]
        seg_bounds = sorted([h['top'] for h in cuts]) + [99999]
        segments = [(-1, seg_bounds[0])] + [(seg_bounds[i], seg_bounds[i + 1]) for i in range(len(seg_bounds) - 1)]
        for si, (y0, y1) in enumerate(segments):
            for fh in fam_heads:
                if y0 <= fh['top'] < y1:
                    family = fh['text']
            if si > 0:
                h = next(h for h in cuts if h['top'] == y0)
                jobs.append({'heading': h['text'], 'family': family, 'page': pi + 1})
            seg_lines = [l for l in body_lines if y0 < l['top'] < y1]
            by_col = {c: blocks_of([l for l in seg_lines if l['col'] == c]) for c in range(5)}
            anchors = [b for b in by_col[0] if re.match(r'^(액티브|패시브) ?\d', b['text'])]
            others = [(c, b) for c in range(5) for b in by_col[c] if not (c == 0 and b in anchors)]
            seg_rows = [{'job': len(jobs) - 1, 'page': pi + 1, 'cells': {0: [a['text']]}, 'center': a['center'],
                         'top': a['top'], 'bottom': a['bottom']} for a in anchors]
            first_anchor_top = anchors[0]['top'] if anchors else 99999
            for c, b in others:
                # continuation of a row split by the previous page break
                if (not anchors or b['bottom'] < first_anchor_top - 4) and si == 0 and rows and \
                        (not anchors or (b['center'] < first_anchor_top - 30 and c != 0 or b['bottom'] < first_anchor_top - 2)):
                    if c == 0 and not anchors:
                        rows[-1]['cells'].setdefault(0, []).append(b['text']); continue
                    if c == 0:
                        rows[-1]['cells'].setdefault(0, []).append(b['text']); continue
                    rows[-1]['cells'].setdefault(c, []).append(b['text']); continue
                if not seg_rows:
                    continue
                if c == 0:  # a name-cell fragment (wrapped [Primer/Detonator] tail) continues the anchor above it
                    above = [r for r in seg_rows if r['top'] <= b['top']]
                    (above[-1] if above else (rows[-1] if rows else seg_rows[0]))['cells'].setdefault(0, []).append(b['text'])
                    continue
                best = min(seg_rows, key=lambda r: abs(r['center'] - b['center']))
                best['cells'].setdefault(c, []).append(b['text'])
            rows.extend(seg_rows)

out_rows = []
for r in rows:
    cells = {c: merge_lines(v) if c == 0 else ' '.join(v) for c, v in r['cells'].items()}
    out_rows.append({'job': r['job'], 'page': r['page'], 'name': cells.get(0, ''), 'resource': cells.get(1, ''),
                     'cooldown': cells.get(2, ''), 'cast': cells.get(3, ''), 'detail': cells.get(4, '')})
json.dump({'jobs': jobs, 'rows': out_rows}, open(out, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('jobs', len(jobs), 'rows', len(out_rows))
