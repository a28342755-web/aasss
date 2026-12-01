#!/usr/bin/env python3
"""Merge job tree (v2.61 IV), skill concepts (v2.61 XI) and balancing specs (v2.62 XV) into game data.

usage: python3 -I build_jobs_skills.py <raw-v2.61.txt> <specs.json> <concepts.json> <out_dir>
writes jobs.js and skills.js
"""
import json, re, sys

raw = open(sys.argv[1], encoding='utf-8').read().replace('​', '')
specs = json.load(open(sys.argv[2], encoding='utf-8'))
concepts = json.load(open(sys.argv[3], encoding='utf-8'))
out_dir = sys.argv[4]

FAMILIES = [
    # id, korean, english, kind, mp group, primary behavior tag (v2.63 XVII T01~T12)
    ('knight', '기사 계열', 'Knight', 'combat', 'physical', 'T01'),
    ('warrior', '전사 계열', 'Warrior', 'combat', 'physical', 'T02'),
    ('lancer', '창병 계열', 'Lancer', 'combat', 'physical', 'T03'),
    ('archer', '궁수 계열', 'Archer', 'combat', 'physical', 'T04'),
    ('rogue', '도적 계열', 'Rogue', 'combat', 'physical', 'T05'),
    ('mage', '마법사 계열', 'Mage', 'combat', 'magic', 'T06'),
    ('summoner', '소환사 계열', 'Summoner', 'combat', 'summon', 'T07'),
    ('cleric', '성직자 계열', 'Cleric', 'combat', 'magic', 'T08'),
    ('martial', '격투가 계열', 'Martial Artist', 'combat', 'physical', 'T09'),
    ('huntsman', '사냥꾼 계열', 'Huntsman', 'combat', 'physical', 'T10'),
    ('swordsman', '검객 계열', 'Swordsman', 'combat', 'physical', 'T11'),
    ('tactician', '전술가 계열', 'Tactician', 'combat', 'summon', 'T12'),
    ('farm', '농업·자연 계열', 'Agriculture & Nature', 'special', 'life', None),
    ('craft', '제작·공예 계열', 'Crafting', 'special', 'life', None),
    ('econ', '경제·상업 계열', 'Economy & Commerce', 'special', 'life', None),
    ('academic', '학문·연구 계열', 'Academic & Research', 'special', 'magic', None),
    ('art', '예술·문화 계열', 'Art & Culture', 'special', 'magic', None),
    ('social', '사회·생활 계열', 'Social & Life', 'special', 'life', None),
    ('unique', '독특한 특수 계열', 'Unique', 'special', 'magic', None),
]
SPECIAL_ENG = {
    '파머': 'Farmer', '셰퍼드': 'Shepherd', '가드너': 'Gardener', '포레스터': 'Forester', '에코 로드': 'Eco Lord',
    '블랙스미스': 'Blacksmith', '아머러': 'Armorer', '알케미스트': 'Alchemist', '주얼러': 'Jeweler', '태너': 'Tanner',
    '우드워커': 'Woodworker', '셰프': 'Chef', '토이스미스': 'Toysmith', '마스터 아키텍트': 'Master Architect',
    '레전더리 크래프트맨': 'Legendary Craftsman', '뱅커': 'Banker', '트레이더': 'Trader', '옥셔니어': 'Auctioneer',
    '파이낸시어': 'Financier', '브로커': 'Broker', '앱레이저': 'Appraiser', '샤프너': 'Sharpener', '머스크랫': 'Muskrat',
    '호텔리어': 'Hotelier', '타이쿤': 'Tycoon', '지오그래퍼': 'Geographer', '루어 로지션': 'Lore Logician',
    '링귀스트': 'Linguist', '바드': 'Bard', '너스': 'Nurse'}
ROLE_FALLBACK = {'레전더리 크래프트맨': 'Grade 4~5 필드 보스·궁극 레이드 부산물로 신화 병기를 제련하고, 온리원 아티팩트의 공명 개방과 장인의 혼 각인을 수행하는 제작 계열의 정점.'}
UNLOCK_FALLBACK = {'댄서': '민첩성(AGI) 30.0 이상 + 마을 축제·광장 무도 이벤트 참여 및 제스처 연계 30회'}
# special job tiers & promotion parents (v2.63 XVII §4 trees)
SPECIAL_TIER = {
    '에코 로드': (2, ['파머', '셰퍼드', '가드너', '포레스터']), '레전더리 크래프트맨': (3, 'craft*'),
    '파이낸시어': (2, ['뱅커']), '앱레이저': (2, ['스콜라']), '샤프너': (2, ['블랙스미스']), '타이쿤': (2, ['호텔리어', '파이낸시어']),
    '카토그래퍼': (2, ['지오그래퍼']), '세이지 오브 오르테아': (3, 'academic*'), '극작가': (2, ['바드', '아르키비스트']),
    '뮤직 마스터': (2, ['바드']), '패션 디자이너': (2, ['아티산', '태너']), '마스터 프리마돈나': (3, 'art*'),
    '너스': (2, ['클레릭', '알케미스트']), '시장': (3, ['행정관', '치안관']), '소울 바운더': (2, ['엑소시스트', '워록']),
}

# ---- English names + one-line descriptions from IV (combat) ----
iv = raw[raw.index('IV. 직업(Class) 및 스킬(Skill) 시스템'):raw.index('행동 기반 3지 선다')]
iv_flat = re.sub(r'\s*\n\s*', ' ', iv)
eng, desc = {}, {}
for m in re.finditer(r'(?:1차: |3차 - |- |^)?([가-힣][가-힣 ]*?) \(([A-Za-z\' ]+)\)\s*(?:—|:)\s*(.*?)(?=(?:\s-\s|\s\d차|\s[가-힣][가-힣 ]{0,15} \([A-Za-z\' ]+\)\s*(?:—|:)|\s\d+\)\s|$))', iv_flat):
    k = m.group(1).strip()
    k = re.sub(r'^(2차 분기|1차|3차)\s*', '', k)
    eng.setdefault(k, m.group(2).strip())
    desc.setdefault(k, m.group(3).strip(' -'))
# special job unlock + role text (IV §2)
sp = raw[raw.index('2. 특수 직업 (7계열, 65개)'):raw.index('3. 성장형 진화 및 계승 규칙')]
sp_flat = re.sub(r'\s*\n\s*', ' ', sp)
unlock, role = {}, {}
for m in re.finditer(r'\d+\.\s+([가-힣][가-힣 ]+?):\s*-?\s*해금 조건:\s*(.*?)(?:-\s*실질적 역할 및 상호작용 메커니즘:\s*(.*?))?(?=\s-?\s*\d+\.\s+[가-힣][가-힣 ]+?:\s*-?\s*해금 조건|\s[가-힣·]+ \(\d+개\):|$)', sp_flat):
    unlock[m.group(1).strip()] = m.group(2).strip(' -')
    if m.group(3):
        role[m.group(1).strip()] = m.group(3).strip(' -')
# one-line job descriptions printed in XI for special families 4~7
xi = raw[raw.index('2. 특수 직업군 스킬 컨셉'):raw.index('XIV. 게임 내 시간')]
for m in re.finditer(r'\d+\) ([가-힣][가-힣 ]+?) \(([A-Za-z\' ]+)\)\s*\n+(.+?)\n\[액티브 1\]', xi, re.S):
    eng.setdefault(m.group(1).strip(), m.group(2).strip())
    desc.setdefault(m.group(1).strip(), re.sub(r'\s*\n\s*', ' ', m.group(3)).strip())

def slug(s):
    return re.sub(r'[^a-z0-9]+', '_', s.lower()).strip('_')

jobs, fam_of_heading = [], []
fam_idx = -1
prev_family = None
for j in specs['jobs']:
    if j['family'] != prev_family:
        fam_idx += 1
        prev_family = j['family']
    fam = FAMILIES[fam_idx]
    h = j['heading']
    m = re.match(r'^\d+\.\s+(.+?)(?:\s*\((\d)차\s*·\s*(.*)\))?$', h)
    name = m.group(1).strip()
    tier = int(m.group(2)) if m.group(2) else None
    note = (m.group(3) or '').strip()
    parent, route = None, None
    if fam[3] == 'combat':
        if tier == 2:
            parent = None  # resolved below to family 1st job
        if tier == 3:
            mm = re.match(r'(.+?) 직계 ([AB])', note)
            parent, route = mm.group(1).strip(), mm.group(2)
    e = eng.get(name) or SPECIAL_ENG.get(name) or name
    jobs.append({'id': slug(e), 'name': name, 'eng': e, 'family': fam[0], 'kind': fam[3], 'tier': tier,
                 'note': note, 'parentName': parent, 'route': route, 'desc': desc.get(name, ''),
                 'unlockText': unlock.get(name, '') or UNLOCK_FALLBACK.get(name, ''), 'role': role.get(name, '') or ROLE_FALLBACK.get(name, '')})

# resolve combat parents/children + special tiers
by_name = {j['name']: j for j in jobs}
for j in jobs:
    if j['kind'] == 'combat':
        first = next(x for x in jobs if x['family'] == j['family'] and x['tier'] == 1)
        if j['tier'] == 2:
            j['parent'] = first['id']
        elif j['tier'] == 3:
            j['parent'] = by_name[j['parentName']]['id']
        else:
            j['parent'] = None
    else:
        t = SPECIAL_TIER.get(j['name'])
        if t:
            j['tier'] = t[0]
            if isinstance(t[1], list):
                j['prereq'] = [by_name[n]['id'] for n in t[1]]
            else:
                j['prereq'] = [x['id'] for x in jobs if x['family'] == j['family'] and x['name'] != j['name']
                               and x['name'] not in SPECIAL_TIER]
        else:
            j['tier'] = 1
            j['prereq'] = []
    del j['parentName']
for j in jobs:
    j['children'] = [x['id'] for x in jobs if x.get('parent') == j['id']]
ids = [j['id'] for j in jobs]
print("EMPTY", [j["name"] for j in jobs if not j["id"]]); print("DUP", [i for i in ids if ids.count(i) > 1 and i])

# ---- skills ----
PRIMER_CANON = ['빙결', '혹한', '화상', '침수', '습기', '감전', '부식', '산성', '출혈', '맹독', '에어본', '공중', '속박', '골절',
                '기절', '수면', '공포', '시야 차단', '실명', '저주', '역병', '암흑', '불안정 룬 각인', '약점 스캔', '공허 잠식', '시간 정지']
COMBO_CANON = ['산쇄', '열폭풍', '과전류', '용해 폭발', '혈독 붕괴', '추락 분쇄', '급소 파열', '악몽 처형', '사각 일섬', '성화 정화',
               '룬 공명', '균열 반전']

def canon(tag, table):
    t = re.sub(r'\(.*?\)|\s|END|Primer:|Detonator:', '', tag)
    for c in table:
        if re.sub(r'\s', '', c) == t or t.startswith(re.sub(r'\s', '', c)):
            return c
    return None

def tags_from(spec_name):
    primer = re.findall(r'Primer:\s*([^\]/]+?)(?=\s*/\s*Detonator|\s*\]|$)', spec_name)
    primer += [x for part in re.findall(r'Primer:\s*([^\]]+?)(?=\s*/\s*Detonator|\s*\]|$)', spec_name) for x in part.split('/')]
    deto = re.findall(r'Detonator:\s*([^\]]+?)(?=\s*\]|$)', spec_name)
    ps, ds = [], []
    for x in primer:
        c = canon(x, PRIMER_CANON)
        if c and c not in ps:
            ps.append(c)
    for x in (t for d in deto for t in d.split('/')):
        c = canon(x, COMBO_CANON)
        if c and c not in ds:
            ds.append(c)
        elif canon(x, PRIMER_CANON) and canon(x, PRIMER_CANON) not in ps:
            ps.append(canon(x, PRIMER_CANON))
    meta = {}
    if '벽 충돌' in spec_name:
        meta['wall'] = True
    return ps, ds

skills = []
fix_599 = {'resource': '-', 'cooldown': '-', 'cast': '-',
           'detail': '가짜 진형·어그로 역전·기만 스킬 발동 시 트릭스터 본인의 어그로 100% 초기화 및 MP 15 회복'}
mismatch = []
norm = lambda x: re.sub(r'[\s()（）]', '', x)
for ji, job in enumerate(jobs):
    rows = [(i, r) for i, r in enumerate(specs['rows']) if r['job'] == ji]
    cons = concepts[ji * 5:ji * 5 + 5]
    used = set()
    for i, r in rows:
        if i == 599:  # an intro paragraph of the special-job chapter landed in this table row
            r = dict(r, **fix_599, name='패시브 2: 미끼의 미학')
        mslot = re.match(r'^(액티브|패시브)\s*(\d)', r['name'])
        slot = ('a' if mslot.group(1) == '액티브' else 'p') + mslot.group(2)
        nm = re.sub(r'^(액티브|패시브)\s*\d\s*:\s*', '', r['name'])
        nm_clean = re.sub(r'\s*\[.*$', '', nm).strip()
        cand = [c for k, c in enumerate(cons) if k not in used and norm(c['name']) == norm(nm_clean)]
        if not cand:  # fall back to same slot
            cand = [c for k, c in enumerate(cons) if k not in used and c['slot'] == slot]
            mismatch.append((i, job['name'], nm_clean, cand[0]['name'] if cand else None))
        c = cand[0]
        used.add(cons.index(c))
        primer, deto = tags_from(r['name'])
        skills.append({'id': job['id'] + '.' + slot, 'job': job['id'], 'slot': slot, 'name': c['name'],
                       'cat': c['cat'], 'desc': c['desc'], 'resource': r['resource'], 'cooldown': r['cooldown'],
                       'cast': r['cast'], 'detail': r['detail'], 'primer': primer, 'detonator': deto})

def write(name, var, data, src):
    with open(out_dir + '/' + name, 'w', encoding='utf-8') as f:
        f.write('// GENERATED by orthea/tools/build_jobs_skills.py from %s.\n' % src)
        f.write('var O = globalThis.O || (globalThis.O = {}); O.DATA = O.DATA || {};\n')
        f.write('O.DATA.%s = ' % var)
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
        f.write(';\n')

write('jobs.js', 'jobs', {'families': [{'id': a, 'name': b, 'eng': c, 'kind': d, 'mp': e, 'tag': f}
                                       for a, b, c, d, e, f in FAMILIES], 'jobs': jobs},
      'plan v2.61 §IV/§XI + v2.62 §XV headings + v2.63 §XVII trees')
write('skills.js', 'skills', skills, 'plan v2.61 §XI (concepts) + v2.62 §XV (balancing)')
print('jobs', len(jobs), 'skills', len(skills), 'name mismatches', len(mismatch))
for m in mismatch[:40]:
    print('  ', m)
print('no eng:', [j['name'] for j in jobs if j['eng'] == j['name']])
print('no desc:', [j['name'] for j in jobs if not j['desc'] and not j['role']][:40])
print('special without unlock:', [j['name'] for j in jobs if j['kind'] == 'special' and not j['unlockText']])
