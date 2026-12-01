#!/usr/bin/env python3
"""Extract realms/regions/sub-regions/monsters/NPCs from the v2.61 plan (section II).

usage: python3 -I extract_world.py <raw-v2.61.txt> <out.json>
The raw text is produced by `pdftotext <v2.61.pdf> raw.txt` (no -layout).
Irregular blocks (Katabra 4-7F summary, Astraia/Caelum) are authored below from the same section's text.
"""
import json, re, sys

src, out = sys.argv[1], sys.argv[2]
lines = open(src, encoding='utf-8').read().split('\n')
start = next(i for i, l in enumerate(lines) if l.startswith('1. 에르데온 - 지상 세계'))
end = next(i for i, l in enumerate(lines) if l.startswith('진입 및 이동 방식'))
body = [l.replace('​', '').strip() for l in lines[start:end]]
body = [re.sub(r'^-\s*', '', l) for l in body if l.strip() and l.strip() not in ('-',)]

CIRC = '①②③④⑤⑥⑦⑧⑨⑩'
# v2.64 errata: typos + legacy names (newer info wins)
FIX = [('길이드', '길드'), ('트레저 이미닉', '트레저 미믹'), ('스톤 거인트', '스톤 자이언트'), ('타이임 슬라임', '타임 슬라임'),
       ("견습 농부 '론,", "견습 농부 '론',"), ('셰이크', '셰이크')]

def fix(s):
    for a, b in FIX:
        s = s.replace(a, b)
    return s

start_re = re.compile(r'^([%s] |\d{1,2}(~\d+)?\. |1215\.|이름:|외형 및|설정 및|플레이어 상호작용|\[특수 설정)' % CIRC)
entries = []
for l in body:
    is_start = bool(start_re.match(l)) or bool(re.match(r'^[^\s:]{1,20}( [^\s:]{1,20}){0,4}( \([^)]*\))?: \[', l)) \
        or bool(re.match(r'^(네크로스|아비스타|인페르노스|타르타로스|아스트라이아|카엘룸) \(', l))
    if is_start or not entries:
        entries.append(l)
    else:
        sep = '' if entries[-1].endswith(('(', '/')) else ' '
        entries[-1] += sep + l

realms, regions = [], []
cur_realm = cur_region = None
REALM_IDS = {'에르데온': 'erdeon', '카타브라': 'katabra', '아에리온': 'aerion', '탈라시아': 'thalassia'}

def parse_sub(name, rest):
    rest = fix(rest)
    parts = [p.strip() for p in re.split(r'\s\|\s', rest)]
    mon_part, npc_parts = parts[0], parts[1:]
    safe = '안전지대' in mon_part
    grade, mtype, monsters = None, '', []
    m = re.search(r'\[Grade (\d)(?:~(\d))? ([^\]]*?)\]\s*([^\]|]*)', mon_part)
    if m:
        grade = int(m.group(1)); mtype = m.group(3).strip()
        monsters = [x.strip(" '") for x in re.split(r',\s*', m.group(4).strip(' ]')) if x.strip(" ]'")]
    elif safe and '/' in mon_part:  # e.g. [안전지대 / 치안 방해꾼]
        mtype = mon_part.split('/', 1)[1].strip(' []')
    npcs, npc_types = [], []
    for p in npc_parts:
        mm = re.match(r'\[([^\]]*)\]\s*(.*)', p)
        if not mm:
            continue
        npc_types.append(mm.group(1).replace('NPC', '').strip())
        for n in re.split(r",\s*(?![^()]*\))", mm.group(2)):
            n = n.strip().rstrip('.')
            if n:
                npcs.append(n)
    return {'name': name, 'safe': safe, 'grade': grade, 'monsterType': mtype, 'monsters': monsters,
            'npcTypes': npc_types, 'npcs': npcs}

for e in entries:
    e = fix(e)
    m = re.match(r'^(\d)\. (에르데온|카타브라|아에리온|탈라시아) - (.*)', e)
    if m:
        cur_realm = {'id': REALM_IDS[m.group(2)], 'name': m.group(2), 'title': m.group(3).strip(), 'regions': []}
        realms.append(cur_realm); continue
    if e.startswith(('이름:', '외형 및', '설정 및', '플레이어 상호작용', '[특수 설정')):
        continue
    if e.startswith('1215.') or e.startswith('19~20.'):
        continue  # authored below
    # region header: "① 엘리시움 평원 (Elysium): desc" | "9. 테라노스 (지하 1층·석회암): desc" | "16. 아우렐리아 (천공 초원):"
    m = re.match(r'^(?:[%s]|\d{1,2}\.) ([^:\[]+?) \(([^)]*)\):\s*(.*)$' % CIRC, e)
    if m and '[Grade' not in e and '[안전지대' not in e:
        cur_region = {'name': m.group(1).strip(), 'sub': m.group(2).strip(), 'desc': m.group(3).strip(), 'subregions': []}
        cur_realm['regions'].append(cur_region); continue
    m = re.match(r'^(?:[%s] )?(.+?):\s*(\[.*)$' % CIRC, e)
    if m and cur_region is not None:
        cur_region['subregions'].append(parse_sub(m.group(1).strip(), m.group(2)))
        continue
    if e.startswith(('네크로스', '아비스타', '인페르노스', '타르타로스', '아스트라이아 (', '카엘룸 (')):
        continue
    # description continuation for realm (line right after realm header)
    if cur_realm is not None and not cur_realm['regions']:
        cur_realm['desc'] = (cur_realm.get('desc', '') + ' ' + e).strip()

def find_realm(rid):
    return next(r for r in realms if r['id'] == rid)

# --- Authored from the same section: Katabra 4F~7F summary block ---------------------------------
deep = [
    ('네크로스', '지하 4층·언데드/묘역', 'Grade 2 언데드/묘역 테마. 침묵이 깔린 거대 묘역.', 2, [
        ('침묵의 묘역', ['툼 가드', '무덤 지기 망령'], []),
        ('데스나이트 주둔지', ['데스나이트', '로열 가드 언데드'], []),
        ('이단심판관 야영지', ['다크 컬티스트', '배신자 용병'], ['방랑 이단심판관']),
        ('언데드(Tomb) 구역', ['샌드 스켈레톤', '신관 망령'], ['무덤 지기 망령'])]),
    ('아비스타', '지하 5층·심연 수역', 'Grade 3 심연 수역 테마. 빛 없는 지하 해구와 칠흑의 수로.', 3, [
        ('암흑 해구', ['블라인드 어비스 피쉬', '어비스 크롤러'], ['해구 탐험 선장']),
        ('루미너스 젤리 군락', ['루미너스 젤리피시', '발광 아귀'], []),
        ('버려진 심연 어선', ['고스트 파이럿', '수몰된 주민 망령'], ['심연 어부']),
        ('칠흑의 수로', ['다크 스토커', '슬러지 몬스터'], [])]),
    ('인페르노스', '지하 6층·용암/고온', 'Grade 3 용암/고온 테마. 끓어오르는 용암 늪과 불기둥.', 3, [
        ('끓어오르는 용암 늪', ['라바 슬라임', '살라만다'], ['내열 장비 상인']),
        ('마그마 로드 둥지', ['마그마 로드', '마그마 임프'], []),
        ('타오르는 흑요석 광맥', ['오닉스 골렘', '블랙 가고일'], []),
        ('불기둥 지대', ['파이어 엘리멘탈', '인페르노 베히모스'], ['화산 연구 학자'])]),
    ('타르타로스', '지하 7층·암흑 최심부/혼돈', 'Grade 5 암흑 최심부/혼돈 테마. 금기의 최심부.', 5, [
        ('뒤틀린 시공간의 틈새', ['디멘션 왜퍼', '다크 스토커'], ["공간 학자 '아르케'"]),
        ('파괴신의 제단', ['카타브라의 파괴신'], []),
        ('언더코어 혼돈 지역', ['미노타우로스 워리어', '크리스탈 나이트'], ['방황하는 영혼']),
        ('아페이론의 공허 구덩이', ['절대공허 아페이론'], [])]),
]
kat = find_realm('katabra')
for name, sub, desc, g, subs in deep:
    reg = {'name': name, 'sub': sub, 'desc': desc, 'subregions': []}
    for sn, mons, npcs in subs:
        gg = 5 if sn in ('파괴신의 제단', '아페이론의 공허 구덩이') else g
        reg['subregions'].append({'name': sn, 'safe': False, 'grade': gg, 'monsterType': desc.split('.')[0],
                                  'monsters': mons, 'npcTypes': [], 'npcs': npcs})
    kat['regions'].append(reg)

aer = find_realm('aerion')
aer['regions'].append({'name': '아스트라이아', 'sub': '천상의 도시', 'desc': '부유섬들을 통치하는 천족의 도시.', 'subregions': [
    {'name': '아스트라이아 수도', 'safe': True, 'grade': None, 'monsterType': '', 'monsters': [], 'npcTypes': ['행정/천족'],
     'npcs': ["천공 도시 최고 행정관 '아리엘'", '천공 잡화점 상인']},
    {'name': '시종장의 의회', 'safe': True, 'grade': None, 'monsterType': '', 'monsters': [], 'npcTypes': ['행정/천족'],
     'npcs': ["궁전 시종장 '헤르메스'"]},
    {'name': '천공의 수호탑', 'safe': False, 'grade': 3, 'monsterType': '정예 몬스터', 'monsters': ['궁전 친위대', '로열 가드 골렘'],
     'npcTypes': [], 'npcs': []},
    {'name': '대현자의 관측소', 'safe': True, 'grade': None, 'monsterType': '', 'monsters': [], 'npcTypes': ['현자'],
     'npcs': ["대현자 '메타트론'"]},
    {'name': '로열 가드 구역', 'safe': False, 'grade': 3, 'monsterType': '정예 몬스터', 'monsters': ['로열 가드 골렘', '궁전 친위대'],
     'npcTypes': [], 'npcs': []}]})
aer['regions'].append({'name': '카엘룸', 'sub': '폭풍의 경계', 'desc': '천공의 끝. 타락한 천상룡이 둥지를 튼 폭풍의 경계.', 'subregions': [
    {'name': '스트라토스 폭풍해역', 'safe': False, 'grade': 4, 'monsterType': '신화 필드 보스', 'monsters': ['스카이 크라켄'],
     'npcTypes': ['현자/항해'], 'npcs': ["천상계 대현자 '메타트론'"]},
    {'name': '거대폭풍 마엘스트롬', 'safe': False, 'grade': 4, 'monsterType': '신화 필드 보스', 'monsters': ["폭풍의 거신 '티폰'"],
     'npcTypes': [], 'npcs': []},
    {'name': '공허의 부속', 'safe': False, 'grade': 4, 'monsterType': '공허 필드 보스', 'monsters': ['디멘션 드래곤'],
     'npcTypes': [], 'npcs': []},
    {'name': '천공의 끝 (타락한 천상룡 둥지)', 'safe': False, 'grade': 5, 'monsterType': '궁극 레이드 보스',
     'monsters': ['오르페우스의 천상룡'], 'npcTypes': [], 'npcs': []}]})

json.dump(realms, open(out, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
n_reg = sum(len(r['regions']) for r in realms)
n_sub = sum(len(g['subregions']) for r in realms for g in r['regions'])
print('realms', len(realms), 'regions', n_reg, 'subregions', n_sub)
for r in realms:
    print(r['id'], [(g['name'], len(g['subregions'])) for g in r['regions']])
