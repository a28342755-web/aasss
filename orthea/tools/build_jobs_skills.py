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

# The one job of the last-boss plan ("마지막 보스, 유일 직업"), which is in none of the documents above. Its partner grows in three
# stages; a stage is a prefix of the skill id (dragon_tamer, dragon_tamer2, dragon_tamer3), the job stays one (shared/sim/dragon.js).
jobs.append({"id": "dragon_tamer", "name": "드래곤 테이머", "eng": "Dragon Tamer", "family": "unique", "kind": "special", "tier": 1, "note": "", "route": None, "mp": "summon", "desc": "탈라시아 심해에 떨어진 마지막 순수한 용의 알을 깨운 자. 알에서 태어난 에테르온과 평생 함께 자라며, 새끼 용이 천상룡이 되는 날 함께 하늘을 난다.", "unlockText": "해저 탈라시아 5개 권역 어딘가에 극악의 확률로 나타나는 '에테르온의 알'에 닿은 자 (선택지 없이 즉시 전직)", "role": "에테르온을 길러 함께 싸우는 유일 스페셜 직업. 해츨링, 드레이크, 에인션트 천상룡으로 자랄수록 액티브 3종이 통째로 바뀌고, 모든 공격이 시전자의 공격력을 그대로 따른다. 사망하면 에테르온은 다시 해츨링부터 자란다.", "prereq": [], "children": []})
for r in [
    ("dragon_tamer.a1", "작은 숨결", "전투", "갓 태어난 에테르온이 작은 숨결을 뿜어 적 하나를 그을린다.", "MP 12", "5초", "시전 0.2초 / 경직 0.3초", "S = 1.45 (사거리 6m) · 작은 빛·불꽃 기류를 뿜어 단일 적 견제 및 화상 표식 부여", ["화상"], []),
    ("dragon_tamer.a2", "앙증맞은 날갯짓", "탐험", "에테르온이 작은 날개로 주인을 붙잡고 있는 힘껏 떠오른다.", "END 14", "9초", "즉시(체공) / -", "S = 0 · 2초간 유저를 들어 올려 점프 높이 +50% 확장 및 낙하 피해 완전 무효화", [], []),
    ("dragon_tamer.a3", "주인님 지켜줘!", "전투", "에테르온이 주인 앞으로 날아들어 온몸으로 감싼다.", "MP 16", "16초", "즉시 / -", "S = 0 · 4초간 에테르온이 유저 앞을 감싸 피격 피해 25% 경감 + 디버프 1종 해제", [], []),
    ("dragon_tamer.p1", "천상의 유대", "탐험", "죽음도 끊지 못하는 용과 주인의 인연.", "-", "-", "-", "(사망 후 유지) 낙하 피해 -50%, 비전투 HP·MP 자연 회복 +15%", [], []),
    ("dragon_tamer.p2", "꼬마 용의 잠재력", "성장", "다시 태어난 에테르온은 지난 삶에서 배운 것을 잊지 않는다.", "-", "-", "-", "사망 후 Lv 1 재기 시, 보존된 숙련도(90%)만큼 에테르온 기본 견제 피해 +30% 보정", [], []),
    ("dragon_tamer2.a1", "창공 급습", "전투", "하늘에서 비스듬히 내리꽂히며 앞을 가르는 급습.", "END 20 / MP 18", "9초", "시전 0.25초 / 경직 0.6초", "S = 2.65 · 전방 9m 직선 강하 돌진, 공중·비행 적 명중 시 지상 추락 유도", [], ["추락 분쇄"]),
    ("dragon_tamer2.a2", "쌍속성 브레스", "전투", "폭풍과 심연의 기운을 한 입에 섞어 뿜어낸다.", "MP 26", "13초", "시전 0.45초 / 경직 0.7초", "S = 3.10 (전방 10m×3m) · 탈라시아·아에리온 기운 혼합 부채꼴 브레스, 적 이동 속도 3초간 -30%", ["감전"], []),
    ("dragon_tamer2.a3", "용의 비늘 장막", "전투", "떨어져 나온 비늘이 주인을 둘러싸고 빛난다.", "MP 30", "22초", "즉시 / -", "S = 0 · 6초간 시전자 최대 HP 25% 상당 비늘 보호막 전개 + 환경 페널티 50% 완화", [], []),
    ("dragon_tamer2.p1", "심해와 창공의 날개", "탐험", "바다의 무게도 하늘의 바람도 이 날개를 막지 못한다.", "-", "-", "-", "탈라시아 심해 수압 및 아에리온 강풍 페널티 상시 50% 완화, 공중 이동 속도 +20%", [], []),
    ("dragon_tamer2.p2", "성장하는 역린", "전투", "주인이 다칠 때마다 역린이 붉게 달아오른다.", "-", "-", "-", "유저 피격 시 에테르온 분노 스택 축적(최대 3회): 다음 브레스·강습 계수 +8%/스택", [], []),
    ("dragon_tamer3.a1", "천상룡 강림 포격", "전투", "용의 등에 올라 구름 위에서 땅으로 곧장 떨어진다.", "END 28 / MP 32", "12초", "시전 0.35초(무적 0.4초) / 경직 0.9초", "S = 4.60 (반경 7m) · 탑승 후 수직 급강하 충격파, 보스 자세 게이지 대폭 삭감", [], ["산쇄"]),
    ("dragon_tamer3.a2", "에테르온의 날개", "탐험", "천상룡의 날개를 빌려 전장 위를 마음대로 난다.", "MP 35", "25초", "즉시 / -", "S = 0 · 8초간 2D 전장 자유 비행 활성화(모든 지면 즉사 장판 회피), 비행 중 치명타 확률 +20%", [], []),
    ("dragon_tamer3.a3", "창세의 정화 브레스", "전투", "세상을 처음 비춘 빛으로 더러워진 것을 태워 없앤다.", "MP 60", "45초", "시전 0.7초(지속 3초) / 경직 1.2초", "S = 6.80 (전방 15m×4.5m) · 오르페우스의 천상룡(오염체)·아페이론 대상 피해 +25%, 무적 결계 해제 및 공허 잠식 정화", [], ["균열 반전"]),
    ("dragon_tamer3.p1", "최강룡의 위엄", "탐험", "네 세계의 하늘과 땅이 천상룡에게 길을 비킨다.", "-", "-", "-", "4대 영역 환경 페널티 70% 완화, 공허 잠식 저항 +40%, 낙하 피해 완전 면역", [], []),
    ("dragon_tamer3.p2", "영혼의 동조", "전투", "두 영혼이 하나로 이어져 주인의 솜씨가 곧 용의 솜씨가 된다.", "-", "-", "-", "에테르온의 모든 공격이 대상 방어력(R) 30% 무시, 플레이어 무기 숙련도·치명타 확률·치명타 피해 100% 공유", [], [])]:
    skills.append({'id': r[0], 'job': 'dragon_tamer', 'slot': r[0].split('.')[1], 'name': r[1], 'cat': r[2], 'desc': r[3], 'resource': r[4], 'cooldown': r[5],
                   'cast': r[6], 'detail': r[7], 'primer': r[8], 'detonator': r[9]})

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
