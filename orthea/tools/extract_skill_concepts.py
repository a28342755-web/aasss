#!/usr/bin/env python3
"""Extract XI skill concept texts (v2.61) in document order.

usage: python3 -I extract_skill_concepts.py <raw-v2.61.txt> <out.json>
Item formats: '액티브 1 - 이름: 설명' (combat & first special families) and '[액티브 1] 이름 (분류): 설명'.
v2.64 errata: Sage of Orthea's missing [패시브 2] '아페이론의 관측자' is printed after Chaos Waker -> moved back.
"""
import json, re, sys

lines = open(sys.argv[1], encoding='utf-8').read().split('\n')
s = next(i for i, l in enumerate(lines) if l.startswith('XI. 직업별 스킬 상세 명세서'))
e = next(i for i, l in enumerate(lines) if l.startswith('XIV. 게임 내 시간'))
body = [l.replace('​', '').strip() for l in lines[s:e]]
body = [re.sub(r'^[-●○]\s*', '', l) for l in body]

item_re = re.compile(r'^(?:\[(액티브|패시브) (\d)\]\s*(.+?)(?:\s*\(([^()]*)\))?:\s+(.*)|(액티브|패시브) (\d) - (.+?):\s+(.*))$')
header_re = re.compile(r'^(?:\d+\.\s+([^:\[]+)|\d+\)\s+([^:(]+?)\s*\([A-Za-z\' ]+\)|([가-힣 ]+?) \((?:\d차|1차|2차|3차)[^)]*\))\s*$')
items, cur = [], None
headers = []
for l in body:
    if not l:
        continue
    m = item_re.match(l)
    if m:
        if m.group(1):
            kind, num, name, cat, desc = m.group(1), m.group(2), m.group(3), m.group(4) or '', m.group(5)
        else:
            kind, num, name, cat, desc = m.group(6), m.group(7), m.group(8), '', m.group(9)
        cur = {'slot': ('a' if kind == '액티브' else 'p') + num, 'name': name.strip(), 'cat': cat.strip(), 'desc': desc.strip(),
               'header': headers[-1] if headers else ''}
        items.append(cur)
        continue
    h = header_re.match(l)
    if h and len(l) < 60:
        headers.append((h.group(1) or h.group(2) or h.group(3)).strip())
        cur = None
        continue
    if cur is not None and not re.match(r'^\d+\)\s', l) and not l.startswith(('1. 전투 직업군', '2. 특수 직업군')):
        joiner = '' if re.search(r'[가-힣]$', cur['desc']) and re.match(r'^[가-힣]', l) and False else ' '
        cur['desc'] = (cur['desc'] + joiner + l).strip()

# errata: move '아페이론의 관측자' (last item) to Sage of Orthea
obs = [i for i, it in enumerate(items) if it['name'] == '아페이론의 관측자']
if obs:
    it = items.pop(obs[-1])
    sage_p1 = max(i for i, x in enumerate(items) if x['header'].startswith('세이지 오브 오르테아') and x['slot'] == 'p1')
    items.insert(sage_p1 + 1, it)
    it['header'] = '세이지 오브 오르테아'
seq = [it['slot'] for it in items]
bad = [i for i in range(0, len(seq), 5) if seq[i:i + 5] != ['a1', 'a2', 'a3', 'p1', 'p2']]
json.dump(items, open(sys.argv[2], 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('items', len(items), 'bad groups', len(bad), [(b, items[b]['header'], seq[b:b + 5]) for b in bad[:8]])
