#!/usr/bin/env python3
"""Turn extract_world.py output into game data (orthea/game/js/shared/data/world.js).

usage: python3 -I build_world.py <world.json> <out world.js>
Adds: ids, depth (v2.63 §8 mapping), environment penalties (v2.64 env table), visual theme, region links,
factions (v2.61 X.7), NPC faction/race, guardians (v2.61 II), inter-realm transports (v2.61 II / VII).
"""
import json, re, sys

realms = json.load(open(sys.argv[1], encoding='utf-8'))
out = sys.argv[2]

REGION_META = {
    # name: (num, depth, theme, env list [(type, base level)], english)
    '엘리시움 평원': (1, 1, 'plains', [], 'Elysium'),
    '실바니아 숲': (2, 1, 'forest', [], 'Sylvania'),
    '글라키온 설원': (3, 2, 'snow', [('cold', 1)], 'Glacion'),
    '아라카르 사막': (4, 2, 'desert', [('heat_day', 1)], 'Arakar'),
    '모라스 습지': (5, 2, 'swamp', [], 'Moras'),
    '이그나시아 화산': (6, 3, 'volcano', [('heat', 1)], 'Ignasia'),
    '마레노스 해안': (7, 2, 'coast', [], 'Marenos'),
    '드라코니아 산악': (8, 2, 'mountain', [], 'Draconia'),
    '테라노스': (9, 1, 'cave', [('dark_cycle', 1)], 'Teranos'),
    '크리스탈리아': (10, 2, 'crystal', [('dark_cycle', 1)], 'Crystallia'),
    '드워마르': (11, 2, 'dwarf', [('dark_cycle', 1)], 'Dwarmar'),
    '네크로스': (12, 3, 'necro', [('dark_cycle', 2)], 'Necros'),
    '아비스타': (13, 3, 'abyss', [('dark_cycle', 2)], 'Abysta'),
    '인페르노스': (14, 3, 'inferno', [('heat', 2), ('dark_cycle', 2)], 'Infernos'),
    '타르타로스': (15, 3, 'void', [('dark_cycle', 2)], 'Tartaros'),
    '아우렐리아': (16, 1, 'sky', [('storm_night', 1)], 'Aurelia'),
    '네펠리아': (17, 2, 'cloud', [('storm_night', 1)], 'Nephelia'),
    '아네모스': (18, 2, 'wind', [('storm_night', 1), ('cold_winter', 1)], 'Anemos'),
    '아스트라이아': (19, 2, 'city', [], 'Astraia'),
    '카엘룸': (20, 3, 'storm', [('storm', 2)], 'Caelum'),
    '코랄리아': (21, 1, 'coral', [], 'Coralia'),
    '넵투누스': (22, 2, 'seacity', [], 'Neptunus'),
    '옥타비아': (23, 2, 'seaforest', [], 'Octavia'),
    '펠라기온': (24, 3, 'seamount', [('pressure', 2)], 'Pelagion'),
    '압시도스': (25, 3, 'deep', [('pressure', 2), ('dark', 2)], 'Absidos'),
}
# sub-region overrides (v2.63 §8: Sylvania sanctuary depth 2; Draconia peak/forge depth 3; v2.64 env table)
SUB_DEPTH = {'실바니아 고대 성소': 2, '드라코스 봉우리': 3, '골라이어스 대장간': 3}
SUB_ENV = {
    '베네눔 안개 지대': [('poison_fog', 1)], '팔루스 늪지': [('poison_fog_night', 1)],
    '에테르 절벽': [('storm', 1)], '스트라토스 부유절벽': [('storm', 1)],
    '북풍의 칼날 산맥': [('cold', 1)], '피로스 용암강': [('heat_lava', 1)], '이그니스 심층동굴': [('heat_lava', 1)],
    '아테르 화산구': [('heat_lava', 1)], '끓어오르는 용암 늪': [('heat_lava', 2)], '불기둥 지대': [('heat_lava', 2)],
    '칼바람 산기슭': [('cold', 1)], '크리오스 빙하': [('cold', 1)],
}
REALM_INFO = {
    'erdeon': ('에르데온', '지상 세계 (중심 허브)', '인간계의 중심 대륙이자 다른 세 세계로 이동할 수 있는 유일한 연결점.'),
    'katabra': ('카타브라', '지하 세계 (수직형 거대 지하 대륙·7개 층)', '깊어질수록 빛이 사라지고 생태계와 물리적 환경 자체가 변한다.'),
    'aerion': ('아에리온', '천공 세계 (부유섬과 공중 문명·5개 지역)', '구름 위의 부유섬과 공중 문명, 밝고 신비로운 이면에 폭풍과 위험이 공존한다.'),
    'thalassia': ('탈라시아', '해저 세계 (수중 문명과 심해·5개 지역)', '수영·수압·시야 등 수중 물리 규칙이 적용되는 거대 해저 문명과 심연.'),
}
REGION_DESC_FALLBACK = {
    '아우렐리아': '햇살이 쏟아지는 천공의 초원. 천족 마을과 그리폰 둥지가 있다.',
    '네펠리아': '구름이 숲을 이룬 몽환의 지역. 무지개 계곡과 님페아 성소가 있다.',
    '아네모스': '세찬 기류가 몰아치는 바람의 산맥. 천마 비행장과 아이올로스의 신전이 있다.',
    '코랄리아': '얕은 바다의 산호 평원. 햇빛이 투과되어 비교적 안전하다.',
    '넵투누스': '해저 세계의 유일한 지배국. 해왕궁과 렐리아 유적이 있다.',
    '옥타비아': '거대한 해초와 발광 생물이 우거진 해저 숲.',
    '펠라기온': '수압이 강해지는 해저 산맥과 심해 용광로.',
    '압시도스': '빛이 닿지 않는 심해. 최심부에 폭주한 마력핵 아비스의 심장이 잠들어 있다.',
}
# region link graph (portal gates). Erdeon hub = Elysium; Katabra floors stack vertically.
LINKS = [(1, 2), (1, 7), (1, 4), (1, 5), (2, 3), (3, 8), (7, 8), (4, 6), (5, 6),
         (9, 10), (10, 11), (11, 12), (12, 13), (13, 14), (14, 15),
         (16, 17), (16, 18), (17, 19), (18, 19), (19, 20),
         (21, 22), (21, 23), (22, 24), (23, 24), (24, 25)]
# inter-realm transport facilities (only from Erdeon, fee 15~30 Or)
TRANSPORTS = [
    {'id': 'balloon', 'name': '열기구', 'from': '에우노스 마을', 'to': '아우라 마을', 'fee': 22, 'realm': 'aerion'},
    {'id': 'elevator', 'name': '지하 승강기', 'from': '아르고스 산악촌', 'to': '라피스 동굴촌', 'fee': 15, 'realm': 'katabra'},
    {'id': 'submarine', 'name': '잠수선', 'from': '포르투스 항구', 'to': '펠피노스 해저촌', 'fee': 30, 'realm': 'thalassia'},
]
FACTIONS = [
    # id, name, realm, attitude, hostileTo
    ('union', '엘리시움-마레노스 상업 연합', 'erdeon', '중립/우호', 'outlaw'),
    ('forest_order', '실바니아 숲 교단', 'erdeon', '우호', 'poachers'),
    ('poachers', '밀렵꾼 세력', 'erdeon', '적대', 'forest_order'),
    ('mountain_guild', '스노우리아-아르고스 산악 조합', 'erdeon', '중립', None),
    ('outlaw', '무법 및 이단 세력', 'erdeon', '적대/불신', 'union'),
    ('dwarmar_gov', '드워마르 임시 행정부', 'katabra', '우호', 'black_market'),
    ('black_market', '아르카디움 암시장', 'katabra', '적대 카르텔', 'dwarmar_gov'),
    ('crystal_order', '크리스탈리아 사제회 및 학술단', 'katabra', '중립', None),
    ('astraia_council', '아스트라이아 최고 의회', 'aerion', '우호/신뢰', 'sky_exiles'),
    ('nymphea_knights', '님페아 성소 및 공중 기사단', 'aerion', '우호', 'sky_exiles'),
    ('sky_exiles', '천공 망명자 연합', 'aerion', '적대', 'astraia_council'),
    ('neptunus_royal', '넵투누스 왕실', 'thalassia', '우호/영웅', 'black_market'),
    ('abyss_knights', '아비스 나이트 특수부대', 'thalassia', '수호 병력', None),
    ('sea_union', '해저 자치 연합', 'thalassia', '중립', None),
    ('apeiron', '절대공허 아페이론의 추종자', 'all', '절대 적대', None),
]
REGION_FACTION = {1: 'union', 2: 'forest_order', 3: 'mountain_guild', 4: 'union', 5: 'union', 6: 'mountain_guild',
                  7: 'union', 8: 'mountain_guild', 9: 'dwarmar_gov', 10: 'crystal_order', 11: 'dwarmar_gov',
                  12: 'crystal_order', 13: 'crystal_order', 14: 'crystal_order', 15: 'crystal_order',
                  16: 'astraia_council', 17: 'nymphea_knights', 18: 'astraia_council', 19: 'astraia_council',
                  20: 'astraia_council', 21: 'sea_union', 22: 'neptunus_royal', 23: 'sea_union', 24: 'sea_union',
                  25: 'sea_union'}
NPC_FACTION = {'암시장 브로커': 'black_market', '밀수업자 상인': 'black_market', '도굴꾼 브로커': 'black_market',
               '은신처 브로커': 'sky_exiles', '이단 심판관': 'outlaw', '방랑 이단심판관': 'outlaw',
               "해저 특수부대 교관 '샤크'": 'abyss_knights', "공중 기사단 조련장 '카일'": 'nymphea_knights',
               "성소의 대사제 '세라핌'": 'nymphea_knights', '밀렵꾼 및 감시관': 'forest_order',
               '대사제': 'forest_order', '정령술사 마스터': 'forest_order', '포레스터': 'forest_order',
               "촌장 '요르겐'": 'mountain_guild', '광산 조합장': 'mountain_guild', "해저촌 촌장 '어부 왕 노스'": 'sea_union',
               "진주 조개 채집 조합장 '티아'": 'sea_union', "대사제 '글라우코스'": 'sea_union',
               "해저 왕국 총리대신 '트리톤족 셉무스'": 'neptunus_royal', '바다의 혈족 아스포드': 'neptunus_royal',
               "고고학 연구 수석 '폴'": 'neptunus_royal', "수석 광부 '바르트'": 'crystal_order', '고대 결정의 사제': 'crystal_order',
               '시간 연구 학자': 'crystal_order', '지하 도시 행정관': 'dwarmar_gov', '상인 조합장': 'dwarmar_gov',
               '광산 조합 대표': 'dwarmar_gov', '성벽 경비대장': 'dwarmar_gov', '전설의 장인 제자': 'dwarmar_gov'}
GUARDIANS = [
    {'id': 'deer', 'realm': 'erdeon', 'name': '드리아스의 방랑 사슴', 'essence': "태고의 생명력 '케레스의 화신'",
     'look': '평범한 백색 사슴의 형상 (Grade 1 특수)', 'home': '실바니아 고대 성소', 'faction': 'forest_order',
     'title': '생명의 대리인', 'power': 'life',
     'powerDesc': '전투 중 혹은 파티 레이드 시 파티원 전원의 체력을 즉시 100% 회복시키고 10초간 모든 상태이상 면역(생명의 섭리 발현).',
     'devotion': '숲의 생태계 보호·우호적 행동(생태 정화, 묘목 복원, 밀렵꾼 처단)'},
    {'id': 'mole', 'realm': 'katabra', 'name': '크리스탈 몰러', 'essence': "심층의 지각 지배자 '크로노스의 감시자'",
     'look': '반짝이는 보석 두더지의 형상 (Grade 1 특수)', 'home': '아메티스 수정림', 'faction': 'dwarmar_gov',
     'title': '지각의 지배자', 'power': 'tectonic',
     'powerDesc': '지하 4층 이후 고난도 구역이나 레이드 보스전에서 지하 전체의 중력을 일시 역전시키거나 적의 방어력 공식을 무력화하는 [지각 붕괴(Tectonic Shift)] 충격파.',
     'devotion': '채광·대장장이 활동·지하 문명과의 교류(지각 안정)'},
    {'id': 'fox', 'realm': 'aerion', 'name': '클라우드 스프라이트 구름여우', 'essence': "천공의 폭풍 주심 '아이올로스의 분신'",
     'look': '구름 꼬리를 가진 소형 여우 정령 (Grade 1 특수)', 'home': '솔라리아 초원', 'faction': 'astraia_council',
     'title': '천공의 주심', 'power': 'sky',
     'powerDesc': '공중 전장·거대 비행형 보스 상대 시 아에리온 전역의 기류를 소환해 적의 비행 궤도를 강제로 추락시키고 [무한 비행 및 광속 이동] 부여.',
     'devotion': '천공의 기상 관측·낙하 위기 동료 구조 등 이타적 행동'},
    {'id': 'turtle', 'realm': 'thalassia', 'name': '펄 쉘 거북', 'essence': "심연의 수압 관장자 '오케아노스의 수호신'",
     'look': '등딱지에 진주와 산호를 인 고대 거북 (Grade 1 특수)', 'home': '오케아노스의 산호정원', 'faction': 'neptunus_royal',
     'title': '오케아노스의 가호', 'power': 'abyss',
     'powerDesc': '치명적 수압 페널티·최상위 심해 보스 조우 시 주변 수압을 완벽히 차단하고 적의 모든 해양 마법을 무효화하는 [심연의 결계(Abyssal Sanctuary)].',
     'devotion': '해저 생태계 정화·침몰 유적 비밀 규명 등 바다 질서 수호'},
]

def split_name(n):
    """'폭풍의 거신 '티폰'' -> ('티폰', '폭풍의 거신')"""
    n = n.replace('‘', "'").replace('’', "'").strip()
    m = re.match(r"^(.*?)'([^']+)'?\s*(\([^)]*\))?$", n)
    if m and m.group(2).strip():
        title = m.group(1).strip()
        core = m.group(2).strip()
        return core, title
    return n.strip(" '"), ''

def race_of(npc_name, npc_type, realm):
    if '정령' in npc_type or '요정' in npc_name:
        return 'spirit'
    if realm == 'thalassia':
        return 'merfolk'
    if realm == 'aerion':
        return 'skyfolk'
    if realm == 'katabra':
        return 'dwarf'
    return 'human'

# NPCs named elsewhere in the plan that mechanics need (IV 태너: 에르데온 피혁·가죽 공방 / 아르키비스트: 사서 NPC)
EXTRA_NPCS = {'에우노스 마을': [("에르데온 피혁·가죽 공방 '가죽 공방 장인'", '장인'), ("에우노스 서고 '사서'", '학술')]}
for realm in realms:
    for reg in realm['regions']:
        for s in reg['subregions']:
            for nm, tp in EXTRA_NPCS.get(s['name'], []):
                s['npcs'].append(nm); s.setdefault('typeOverride', {})[nm] = tp
regions_out, subs_out, mon_index, npcs_out = [], [], {}, []

def mon_id(name):
    if name not in mon_index:
        mon_index[name] = 'm%03d' % (len(mon_index) + 1)
    return mon_index[name]

for realm in realms:
    rid = realm['id']
    for reg in realm['regions']:
        num, depth, theme, env, eng = REGION_META[reg['name']]
        region_id = 'r%d' % num
        sub_ids = []
        for i, s in enumerate(reg['subregions'], 1):
            sid = '%s_%d' % (region_id, i)
            sub_ids.append(sid)
            grade = s['grade']
            monsters, raid = [], []
            for mn in s['monsters']:
                core, title = split_name(mn)
                entry = {'id': mon_id(core), 'name': core}
                if title:
                    entry['title'] = title
                (raid if s['safe'] else monsters).append(entry['id'])
                mon_index.setdefault('_meta_' + core, title)
            kind = 'safe' if s['safe'] else ('raid' if grade == 5 else 'boss' if grade == 4 else
                                              'dungeon' if grade == 3 else 'field')
            npc_ids = []
            for j, nn in enumerate(s['npcs']):
                core, title = split_name(nn)
                nid = 'n_%s_%d' % (sid, j + 1)
                ntype = s.get('typeOverride', {}).get(nn) or (s['npcTypes'][min(j, len(s['npcTypes']) - 1)] if s['npcTypes'] else '')
                npcs_out.append({'id': nid, 'name': core, 'title': title, 'type': ntype, 'sub': sid,
                                 'faction': NPC_FACTION.get(nn, REGION_FACTION[num]),
                                 'race': race_of(nn, ntype, rid)})
                npc_ids.append(nid)
            subs_out.append({'id': sid, 'name': s['name'], 'region': region_id, 'realm': rid, 'kind': kind,
                             'grade': grade, 'monsterType': s['monsterType'], 'monsters': monsters, 'raid': raid,
                             'npcs': npc_ids, 'depth': SUB_DEPTH.get(s['name'], depth), 'theme': theme,
                             'env': [list(e) for e in SUB_ENV.get(s['name'], env)]})
        regions_out.append({'id': region_id, 'num': num, 'name': reg['name'], 'eng': eng, 'sub': reg['sub'],
                            'desc': reg['desc'] or REGION_DESC_FALLBACK.get(reg['name'], ''), 'realm': rid,
                            'depth': depth, 'theme': theme, 'faction': REGION_FACTION[num], 'subregions': sub_ids})

mon_id('아페이론의 추종자')  # on no map's list: the last boss calls them to its side
monsters_out = [{'id': v, 'name': k, 'title': mon_index.get('_meta_' + k, '')}
                for k, v in mon_index.items() if not k.startswith('_meta_')]
sub_by_name = {s['name']: s['id'] for s in subs_out}
for t in TRANSPORTS:
    t['from'] = sub_by_name[t['from']]; t['to'] = sub_by_name[t['to']]
for g in GUARDIANS:
    g['home'] = sub_by_name[g['home']]

data = {
    'realms': [{'id': k, 'name': v[0], 'title': v[1], 'desc': v[2]} for k, v in REALM_INFO.items()],
    'regions': regions_out, 'subregions': subs_out, 'monsters': monsters_out, 'npcs': npcs_out,
    'links': [['r%d' % a, 'r%d' % b] for a, b in LINKS], 'transports': TRANSPORTS,
    'factions': [{'id': a, 'name': b, 'realm': c, 'attitude': d, 'rival': e} for a, b, c, d, e in FACTIONS],
    'guardians': GUARDIANS,
}
with open(out, 'w', encoding='utf-8') as f:
    f.write('// GENERATED by orthea/tools/build_world.py from plan v2.61 §II/§X (+v2.63 §8 depth, v2.64 env/errata).\n')
    f.write('var O = globalThis.O || (globalThis.O = {}); O.DATA = O.DATA || {};\n')
    f.write('O.DATA.world = ')
    json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    f.write(';\n')
print('regions', len(regions_out), 'subs', len(subs_out), 'monsters', len(monsters_out), 'npcs', len(npcs_out))
