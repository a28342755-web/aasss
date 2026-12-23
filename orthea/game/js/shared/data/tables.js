// Orthea rule tables authored from the plans (v2.61 V~VII, XIV; v2.63 XVI~XVII; v2.64). Newer doc wins on conflict.
var O = globalThis.O || (globalThis.O = {}); O.DATA = O.DATA || {};

O.DATA.T = {
  // ---------------- V. growth & stats ----------------
  stats: ['STR', 'AGI', 'DEX', 'VIT', 'END', 'INT', 'WIL', 'SEN', 'LUK'],
  statNames: { STR: '근력', AGI: '민첩성', DEX: '손재주', VIT: '체력', END: '지구력', INT: '지능', WIL: '정신력', SEN: '감각', LUK: '행운' },
  statRoles: { STR: '물리 화력·경직', AGI: '회피·이속·공속', DEX: '명중·차징·연계', VIT: 'HP·물리 방어', END: '자원·피로 저항',
    INT: '마법 화력·MP', WIL: '저항·치유·MP', SEN: '시야·탐지·약점', LUK: '치명확률·드랍' },
  // raw stats run 1~999 like levels; every effect reads them on the spec's 0~100 scale (raw / statScale), so 999 = E_stat 70
  statStart: 1.0, statCap: 999.0, statPerPoint: 1.0, statScale: 10, pointsPerLevel: 4, maxLevel: 999,
  // effective-stat brackets in spec units: [upper bound, efficiency]
  diminish: [[20, 1.0], [40, 0.85], [60, 0.70], [80, 0.55], [100, 0.40]],
  mpGrowth: { physical: 5, life: 7, magic: 10, summon: 12, none: 5 },
  baseCrit: 0.05, baseCritDmg: 1.5,

  // ---------------- XVII weapons ----------------
  gradeNames: ['', '일반 (Common)', '정예 (Uncommon)', '희귀 (Rare)', '전설 (Legendary)', '신화 (Mythic)'],
  gradeShort: ['', '일반', '정예', '희귀', '전설', '신화'],
  gradeColors: ['#fff', '#d8d8d8', '#6fd36f', '#5aa9ff', '#c77dff', '#ffb347'],
  weapons: {
    axe:    { name: '도끼', type: 'phys', mult: 1.25, atk: [125, 275, 525, 900, 1400], great: [144, 316, 604, 1035, 1610],
      main: { STR: 0.8, VIT: 0.2 }, range: 2.6, hitTime: 1.11, staggerBonus: 0.20,
      trait: '기본 경직 +20%, 갑각·구조물 추가 파괴', g4: '강공격 적중 시 대상 방어력(R) 일시 감소' },
    staff:  { name: '지팡이', type: 'magic', mult: 1.15, atk: [115, 255, 485, 830, 1290], great: [132, 293, 558, 955, 1484],
      main: { INT: 0.75, WIL: 0.25 }, range: 11.0, hitTime: 1.05, projectile: true,
      trait: '마법 스킬 계수 효율 최상 (물리 타격 시 30%)', g4: '광역 마법 영창 시 마나 소모 일부 반환' },
    spear:  { name: '창', type: 'phys', mult: 1.10, atk: [110, 240, 460, 790, 1230], great: [127, 276, 529, 909, 1415],
      main: { STR: 0.65, AGI: 0.35 }, range: 4.0, hitTime: 0.95, tipBonus: 0.10,
      trait: '끝거리(3.0~4.0m) 명중 시 피해 +10%', g4: '돌진·도약 공격 시 방어력 관통 보너스' },
    bow:    { name: '활', type: 'phys', mult: 1.05, atk: [105, 230, 440, 755, 1175], great: [121, 265, 506, 868, 1351],
      main: { DEX: 0.7, SEN: 0.3 }, range: 12.0, hitTime: 1.00, projectile: true,
      trait: '6m 이상 원거리 치명 보정, 2m 미만 피해 -15%', g4: '풀차징·장거리 사격 시 관통 대상 수 증가' },
    sword:  { name: '검', type: 'phys', mult: 1.00, atk: [100, 220, 420, 720, 1120], great: [115, 253, 483, 828, 1288],
      main: { STR: 0.6, DEX: 0.4 }, range: 2.5, hitTime: 0.80, cancelAt: 0.3,
      trait: '패링·캔슬 후딜레이 최소화, 올라운더 표준', g4: '연속 3타 적중 시 짧은 공격 속도 가속' },
    book:   { name: '마법서', type: 'magic', mult: 0.95, atk: [95, 210, 400, 685, 1065], great: [109, 242, 460, 788, 1225],
      main: { INT: 0.6, WIL: 0.4 }, range: 10.0, hitTime: 0.83, projectile: true, castMod: -0.10, cdMod: -0.05, supportMod: 0.10,
      trait: '시전 시간 -10%, 쿨다운 -5%, 치유·소환 효율 +10%', g4: '버프·소환·디버프 스킬 지속 시간 연장' },
    dagger: { name: '단검', type: 'phys', mult: 0.75, atk: [75, 165, 315, 540, 840], great: [86, 190, 362, 621, 966],
      main: { AGI: 0.6, DEX: 0.4 }, range: 1.6, hitTime: 0.57, critBonus: 0.08, cancelAt: 0.3,
      trait: '치명타 확률 +8%, 배후 공격·상태이상 누적 유리', g4: '치명타 적중 시 출혈/독 지속 시간 갱신' },
    shield: { name: '방패', type: 'phys', mult: 0.60, atk: [60, 130, 250, 430, 670], great: [69, 150, 288, 495, 771],
      main: { VIT: 0.6, STR: 0.4 }, range: 1.8, hitTime: 1.00,
      trait: '정면 가드 효율 대폭 증가, 등급별 방어력(R) 부여', g4: '정밀 가드 성공 시 주변 충격 반동·기절 유발' }
  },
  weaponMarket: [[0, 0], [5, 20], [50, 100], [300, 800], [2000, 5000], [10000, 20000]],
  shieldR: [0, 10, 25, 50, 85, 130],
  shieldGuard: [0, 0.05, 0.08, 0.12, 0.16, 0.20],
  shieldMasterMult: 0.95,
  unarmed: { base: 85, k: 0.08, pow: 2.02, caps: [[99, 220], [299, 420], [599, 720], [999, 960]] },
  craftMult: { great: 0.15, sharpen: 0.08, soul: 0.10 },
  bFlatBase: 10,
  onlyOneBase: 920, onlyOneSealed: 0.5, onlyOneResonance: 1288,

  // ---------------- VI. only-one artifacts (16) ----------------
  onlyOne: [
    { id: 'ceres_scythe', name: '케레스의 수확 낫', realm: 'erdeon', origin: '실바니아 고대 성소', form: '낫', atk: 920,
      jobs: ['farmer', 'eco_lord', 'sickler'], gimmick: '몬스터 처치 시 일정 확률로 해당 지역의 희귀 약초·작물 추가 드랍. 식생/독성 몬스터에게 방어 관통 및 출혈 중첩.' },
    { id: 'goliath_hammer', name: '골라이어스의 모루 망치', realm: 'erdeon', origin: '골라이어스 대장간', form: '망치', atk: 920,
      jobs: ['blacksmith', 'legendary_craftsman', 'destroyer'], gimmick: '타격 시 적의 방어력 공식을 일시 파괴하고, 필드에서 대장간 없이도 아군 무기 내구도를 1회 긴급 복구 가능.' },
    { id: 'solarium_sundial', name: '솔라리움의 해시계 지팡이', realm: 'erdeon', origin: '솔라리움 태양제단', form: '해시계', atk: 920,
      jobs: ['astronomer', 'wizard', 'purifier'], gimmick: '인게임 시간(낮/밤/월식)에 따라 속성이 화염(낮)↔암흑(밤)으로 자동 전환. 낮 시간대 언데드·공허 적에게 추가 심판 피해.' },
    { id: 'wreck_anchor', name: '마의 난파선 닻', realm: 'erdeon', origin: '마의 소용돌이 해역', form: '거대 닻', atk: 920,
      jobs: ['dragoon', 'dragon_slayer', 'mimic'], gimmick: '투척 시 사슬로 비행·거대 보스를 지면에 강제 고정(이동 불가). 수중 및 해안 지형에서 공격력·넉백 저항 대폭 상승.' },
    { id: 'golden_abacus', name: '드워마르의 황금 주판(계산기)', realm: 'katabra', origin: '드워마르 수도', form: '계산기', atk: 400,
      jobs: ['banker', 'tycoon', 'auctioneer'], gimmick: '소지 오르(Or)에 비례해 공격력 증가. 타격 시 1 Or를 소모해 방어력 무시 고정 피해 추가. 거래/경매 시 시세 변동 예측.' },
    { id: 'red_hwatu', name: '아르카디움의 붉은 화투', realm: 'katabra', origin: '아르카디움 지하시장', form: '화투', atk: 750,
      jobs: ['gambler'], gamblerOnly: true, gimmick: '평타와 스킬이 족보(광땡, 38광땡 등) 확률 판정으로 발동. 행운(LUK) 수확체감 무시. 잭팟 시 즉사급 피해, 꽝 시 소지 오르 5% 증발.' },
    { id: 'prism_fork', name: '영겁의 프리즘 튜닝포크', realm: 'katabra', origin: '영겁의 결정동굴', form: '소리굽쇠', atk: 920,
      jobs: ['echo_locator', 'music_master'], gimmick: '타격 시 수정·갑각류 방어력 즉시 붕괴. 공명파를 쏘아 벽 너머 숨겨진 방과 은신한 적의 위치를 파티 전체에 투시.' },
    { id: 'pixel_cutter', name: '아페이론의 픽셀 커터', realm: 'katabra', origin: '뒤틀린 시공간의 틈새', form: '깨진 도트 검', atk: 920,
      jobs: ['glitch_artist', 'chaos_waker'], gimmick: '2D 횡스크롤의 지형 충돌 판정 무시(벽 통과 공격). 타격 시 적의 공격 판정 프레임을 왜곡해 무효화하고 Grade 5 보스에게 고정 피해.' },
    { id: 'aeolus_vane', name: '아이올로스의 풍향계 창', realm: 'aerion', origin: '창조주 아이올로스의 신전', form: '풍향계', atk: 920,
      jobs: ['sky_spear', 'bound_archer', 'storm_archer'], gimmick: '공중 체공 중 모든 공격이 확정 치명타로 판정. 투사체를 바람으로 반사하며, 천공 지역 추락 시 자동으로 상승 기류 생성.' },
    { id: 'iris_brush', name: '이리스의 무지개 붓', realm: 'aerion', origin: '루미에 무지개 계곡', form: '거대 붓', atk: 920,
      jobs: ['painter', 'artisan', 'elementalist'], gimmick: '허공에 붓을 휘둘러 화·수·풍·지 속성 중 원하는 원소 장판을 즉석 드로잉. 상태이상 연계(Status Combo) 배율 극대화.' },
    { id: 'metatron_quill', name: '메타트론의 천칭 깃펜', realm: 'aerion', origin: '대현자의 관측소', form: '깃펜', atk: 920,
      jobs: ['archivist', 'lore_logician', 'sage_of_orthea'], gimmick: '보스의 무적 기믹이나 광폭화 조건을 기록(스캔)해 1회 강제 무효화. 전투 중 타 직업의 액티브 스킬 1종을 임시 필사해 사용.' },
    { id: 'seraphim_baton', name: '세라핌의 평화 지휘봉', realm: 'aerion', origin: '님페아 성소', form: '지휘봉', atk: 50,
      jobs: ['master_prima_donna', 'bard', 'saint', 'oracle'], gimmick: '공격력은 0에 가까우나, 휘두를 때마다 8인 레이드 파티원의 스킬 쿨다운 동기화 및 상태이상 정화.' },
    { id: 'siren_conch', name: '세이렌의 소라 나팔', realm: 'thalassia', origin: '환영술사의 노래굴', form: '소라 나팔', atk: 920,
      jobs: ['dancer', 'bard', 'beast_tamer'], gimmick: '불면 범위 내 GRADE 1~3 몬스터를 매혹해 아군으로 싸우게 함. 수중에서 음파 사거리가 2배로 확장.' },
    { id: 'morpheus_net', name: '모르페우스의 꿈잡이 그물', realm: 'thalassia', origin: '망각의 도시 망령촌', form: '포충망(그물)', atk: 920,
      jobs: ['dreamwalker', 'memory_eater', 'manhunter'], gimmick: '적을 수면 상태에 빠뜨리고, 수면 중인 보스에게서 약점 정보나 \'기억의 결정\'을 강탈. 영혼체 상태에서도 장비 효과 유지.' },
    { id: 'abyss_gauge', name: '아비스의 심해 압력계', realm: 'thalassia', origin: '심해 용광로 이그니스', form: '압력계 건틀릿', atk: 0, unarmed: true,
      jobs: ['titan_breaker', 'grand_master', 'firefighter'], gimmick: '현재 위치한 지역의 환경 페널티(수압, 고온, 혹한)가 강할수록 맨손 공격력이 비례 증폭. 타격 시 수압 폭발로 방어 관통.' },
    { id: 'atlantis_key', name: '아틀란티스의 태엽 열쇠', realm: 'thalassia', origin: '고대 해양제국 렐리아 유적', form: '거대 태엽', atk: 920,
      jobs: ['automaton_master', 'siege_architect', 'toysmith'], gimmick: '고대 오토마톤·골렘 계열 몬스터를 타격 시 일시 정지(오작동)시키거나 아군으로 해킹. 던전의 모든 잠긴 상자·비밀 문 즉시 개방.' }
  ],
  onlyOneRespawnHours: [24, 72],

  // ---------------- v2.64 durability ----------------
  durability: { max: [0, 100, 160, 240, 340, 480], repair: [[0, 0], [1, 2], [3, 5], [6, 9], [10, 12], [13, 15]],
    weaponHits: [0, 10, 12, 15, 18, 20], shieldGuards: [0, 8, 10, 12, 15, 18] },

  // ---------------- v2.64 crafting ----------------
  craft: {
    req: [0, 0, 20, 40, 65, 85], base: [0, 0.90, 0.80, 0.65, 0.50, 0.35], great: 0.03, maxSucc: 0.98, maxGreat: 0.15,
    end: [0, 10, 22, 40, 65, 95], endPro: [0, 8, 18, 32, 52, 75],
    returnRate: 0.30, returnBlacksmith: 0.40, returnLegend: 0.45
  },

  // ---------------- v2.63 monster master table (depth 2, standard type) ----------------
  monsterGrades: [null,
    { name: '일반 (Normal)', party: '솔로', ttk: '4~7초', hp: 1150, hpRange: [750, 1700], R: 12, atk: 90, strong: 1.25, posture: 0,
      groggy: 0, cc: 0, ccDur: 1.0, or: [0, 1], exp: 2500, rare: [0.02, 0.05], respawn: [15, 30] },
    { name: '정예 (Elite) / 특수', party: '솔로 ~ 2인', ttk: '20~35초', hp: 13500, hpRange: [9000, 20000], R: 40, atk: 340, strong: 1.6,
      posture: 100, groggy: 1.5, cc: 0.15, ccDur: 0.8, or: [3, 8], exp: 180000, rare: [0.12, 0.20], respawn: [180, 300] },
    { name: '중간 보스 (Mid-Boss)', party: '4~6인 (숙련 솔로)', ttk: '2~3.5분', hp: 280000, hpRange: [170000, 430000], R: 90, atk: 1050,
      strong: 2.1, posture: 400, groggy: 2.5, cc: 0.40, ccDur: 0.5, or: [20, 50], exp: 3200000, rare: [0.40, 0.60], respawn: [1200, 1800] },
    { name: '필드 보스 (Field Boss)', party: '6인 파티 ~ 다수', ttk: '5~9분', hp: 4000000, hpRange: [2800000, 5800000], R: 170, atk: 2650,
      strong: 2.6, posture: 1200, groggy: 3.5, cc: 0.70, ccDur: 0.3, immune: ['즉사', '수면'], or: [200, 500], exp: 22000000,
      rare: [1, 1], respawn: [7200, 14400] },
    { name: '궁극 레이드 보스 (Ultimate Boss)', party: '8인 레이드', ttk: '12~17분', hp: 28500000, hpRange: [23000000, 40000000], R: 280,
      atk: 5600, strong: 3.2, wipe: 5.2, posture: 3000, groggy: 4.5, cc: 0.85, ccDur: 0.15, immobileImmune: true, or: [1500, 3000],
      exp: 95000000, rare: [1, 1], respawn: [43200, 86400] }
  ],
  // ecology types (v2.63 §7)
  ecology: {
    standard: { name: '표준 / 야수·인간형', hp: 1.00, R: 1.00, atk: 1.00, weak: '출혈·덫·속박 정상 적용', jobs: '검·활·단검, 헌터, 비스트 마스터, 바운티 헌터' },
    heavy:    { name: '중갑 / 골렘 / 갑각류', hp: 1.20, R: 1.50, atk: 1.10, weak: '타격·파괴·부식·음파 공명에 취약 (방어 관통 효율 극대화)', jobs: '도끼·망치, 슬레이어·데스트로이어, 플라그 로드, 에코 로케이터' },
    flying:   { name: '기동 / 비행 / 암살형', hp: 0.80, R: 0.80, atk: 1.15, weak: '추락·대공 작살·그물 속박 +20%', jobs: '창·활, 드라군·스카이 스피어, 드래곤 슬레이어, 스카우트' },
    undead:   { name: '언데드 / 정령 / 마법형', hp: 0.90, R: 0.90, atk: 1.20, magicReduce: 0.10, weak: '신성 속성 피해 +25%, 침묵·정화 시전 차단 취약', jobs: '지팡이·마법서, 홀리 나이트·저스티스, 엑소시스트·인퀴지터·퓨리파이어' },
    giant:    { name: '거대 괴수 / 신화종', hp: 1.25, R: 1.15, atk: 1.15, weak: '부위 파괴 누적 시 영구 R -20% 및 희귀 부산물 추가 드랍', jobs: '몬스터 슬레이어·베히모스 헌터, 하이 드라군, 타이탄 브레이커' },
    night:    { name: '야간 특수 / 공허 변이', hp: 1.30, R: 1.20, atk: 1.25, weak: '일반 드랍률 2.0x, 희귀 부산물 확률 대폭 상승', jobs: '세이지 오브 오르테아(공허 해독), 보이드 커터, 카오스 웨이커' }
  },
  depth: [null, { name: '1단계 (입문·외곽)', hp: 0.8, R: 0.8, atk: 0.8, exp: 0.6, env: '없음 ~ 미약' },
    { name: '2단계 (표준·중층)', hp: 1.0, R: 1.0, atk: 1.0, exp: 1.0, env: '보통' },
    { name: '3단계 (심층·극지)', hp: 1.35, R: 1.25, atk: 1.35, exp: 2.2, env: '강함' }],
  nightTypeExp: 1.8,
  // status build-up (v2.63 XVI §4)
  buildup: [null, { mode: '즉시 발동', th: 100, resist: 0, max: 0, window: 6.0 },
    { mode: '즉시 또는 2타 누적', th: 150, resist: 0.10, max: 3, window: 6.0 },
    { mode: '게이지 누적 발동', th: 300, resist: 0.15, max: 4, window: 5.5 },
    { mode: '게이지 누적 발동', th: 500, resist: 0.20, max: 5, window: 5.0 },
    { mode: '게이지 누적 발동', th: 800, resist: 0.25, max: 5, window: 5.0 }],

  // ---------------- v2.64 EXP / proficiency ----------------
  partyShare: { 1: 1.0, 2: 0.65, 3: 0.52, 4: 0.40, 5: 0.36, 6: 0.32, 7: 0.30, 8: 0.28 },
  supportShare: 0.70,
  contrib: { even: 0.3, took: 0.25, help: 0.25, act: 0.05 }, // party rewards: the part everyone gets alike; what taking blows and helping can add to a share of the damage; one support skill counts as healing this much of a life bar
  profMax: 100,
  profGain: { weaponHit: 5, weaponSkill: 15, defHit: 8, defGuard: 18, defParry: 35, jobCast: 20, jobKill: 30, lifeGather: 15, lifeCraft: 40 },
  profGrade: [0, 1.0, 2.5, 5.0, 9.0, 15.0],
  profGapCap: [0, 25, 50, 75, 90, 101], profGapMult: 0.2,
  skillProfPerUse: 0.2, inheritMin: 70, inheritMax: 2, deathSkillProfKeep: 0.9,
  // stat training (단련): every proficiency gain d adds d × rate × weight to the stats that skill leans on, at most level × perLevel per stat
  // (weapons use their main/sub weights, combat jobs their family stats; a G1 sword hit = +0.0006 STR, a G1 craft = +0.008)
  statTrain: { rate: 0.0002, perLevel: 0.3, map: {
    unarmed: { STR: 0.6, AGI: 0.4 }, magic: { INT: 0.7, WIL: 0.3 }, defense: { VIT: 0.5, AGI: 0.25, WIL: 0.25 },
    harvest: { END: 0.6, SEN: 0.4 }, farming: { END: 0.6, VIT: 0.4 }, herbalism: { SEN: 0.6, DEX: 0.4 }, mining: { STR: 0.6, END: 0.4 },
    logging: { STR: 0.6, END: 0.4 }, fishing: { SEN: 0.5, WIL: 0.3, LUK: 0.2 }, skinning: { DEX: 0.6, STR: 0.4 }, smithing: { STR: 0.5, DEX: 0.5 },
    alchemy: { INT: 0.6, DEX: 0.4 }, jewelcraft: { DEX: 0.6, SEN: 0.4 }, tanning: { DEX: 0.5, END: 0.5 }, woodwork: { DEX: 0.6, STR: 0.4 },
    cooking: { DEX: 0.5, SEN: 0.5 }, tinkering: { DEX: 0.5, INT: 0.5 }, architecture: { STR: 0.5, INT: 0.5 }, tailoring: { DEX: 0.7, SEN: 0.3 },
    research: { INT: 0.6, SEN: 0.2, LUK: 0.2 }, performance: { DEX: 0.5, WIL: 0.5 }, art: { SEN: 0.5, DEX: 0.5 }, firstaid: { WIL: 0.6, INT: 0.4 },
    husbandry: { WIL: 0.5, VIT: 0.5 } } },
  // life EXP (v2.63 XVI)
  lifeTier: [0, 1.0, 4.5, 20.0, 90.0, 400.0],
  lifeRisk: { safe: 1.0, g1: 1.2, g2: 1.6, harsh: 2.5, deepest: 4.0 },
  lifeQual: { fail: 0.25, success: 1.0, great: 2.5 },
  // D_dim rows: [maxLevel, G1..G5]
  dDim: [[50, 1, 1, 1, 1, 1], [100, 0.5, 1, 1, 1, 1], [250, 0.1, 0.5, 1, 1, 1], [500, 0.01, 0.1, 0.5, 1, 1], [999, 0, 0.01, 0.1, 0.5, 1]],
  tradeK: { trader: 180, auctioneer: 250, banker: 220, financier: 220, tycoon: 160, hotelier: 160, appraiser: 200, sharpener: 200, muskrat: 190, broker: 190 },

  // ---------------- v2.64 environment penalties ----------------
  env: {
    cold:      { name: '혹한', L1: { move: -0.10, atkSpd: -0.10, endDrain: 1.5 }, L2: { move: -0.22, atkSpd: -0.22, endDrain: 3.5, hpDrain: 0.005 },
      counter: '방한구, 알케미스트 방한 영약, 야영 모닥불' },
    heat:      { name: '폭염 / 고온', L1: { endRegen: -0.30, endDrain: 2.0 }, L2: { endRegen: -0.60, hpDrain: 0.012, hpDrainLava: 0.03 },
      counter: '내열 장비·영약, 소방관(60% 경감), 셰프 냉각 요리' },
    poison:    { name: '독기', L1: { hpDrain: 0.008, vision: 10 }, L2: { hpDrain: 0.018, heal: -0.25, vision: 7 },
      counter: '해독제, 알케미스트(45% 경감), 클리너·에코 로드 정화' },
    pressure:  { name: '심해 수압', L1: { physAtk: -0.15, move: -0.20, jump: -0.20 }, L2: { physAtk: -0.30, move: -0.35, hpDrain: 0.015 },
      counter: '수압 저항 영약, 펄 쉘 거북 권능, 어비스 스토커' },
    dark:      { name: '암흑 시야', L1: { vision: 12 }, L2: { vision: 6, rangedAcc: -0.20 },
      counter: '횃불/발광 소모품, 에코 로케이터(100% 무시), 스카우트' },
    storm:     { name: '강풍 / 추락', L1: { gust: 2, fall: 0 }, L2: { gust: 3, fall: 0.5 },
      counter: '조니어·드라군 패시브, 패스파인더 집라인' }
  },

  // ---------------- v2.64 action frame data (ms / m) ----------------
  frames: {
    dodge: { startup: 0.03, iframe: 0.25, recovery: 0.12, end: 12, cd: 1.2, dist: 3.0 },
    guard: { startup: 0.05, arc: 120, stun: 0.20, extraEnd: 4 },
    justGuard: { window: 0.20, endRefund: 10, profMult: 2 },
    postHit: 0.40, dotTick: 0.5,
    jumpHeight: 2.4, moveSpeed: 5.5, gravity: 24.0, jumpStart: 0.03, landing: 0.06,
    fallSafe: 6.0, fallPerM: 0.05, fallStun: 0.35,
    attackSplit: [0.25, 0.20, 0.55], cancelAt: 0.5,
    hitstop: { normal: 0.03, strong: 0.05, combo: 0.075 },
    hitbox: [0.8, 1.8], hurtbox: [0.65, 1.65],
    hitstun: 0.25, kbSpeed: 10.0, kbExtra: 0.10, wallSplatS: 0.4, wallSplatStun: 0.5
  },
  // ---------------- v2.64 aggro ----------------
  aggro: { dmg: 1.0, heal: 0.5, util: 0.3, utilSkill: 150, tank: 1.5, taunt: [2.2, 3.0], summonShare: 0.4,
    meleeRange: 4, meleeSwitch: 1.10, rangedSwitch: 1.30, tauntMult: 1.10, tauntFix: [3, 1.5, 0.5], tauntWindow: 15,
    leashDist: 25, leashIdle: 10, primerShare: 0.4, detShare: 0.6 },

  // ---------------- v2.63 XVI status combos (12) ----------------
  combos: [
    { id: 'shatter', name: '산쇄', eng: 'Shatter', primer: ['빙결', '혹한'], det: ['heavy', 'earth', 'explosion', 'shock'], S: 1.60, ignore: 0.40, icd: 8,
      color: '#7fe9ff', effect: '빙결을 산산조각 내며 단일 폭딜 + 반경 3m 빙결 파편 피해(S = 0.6).' },
    { id: 'thermal', name: '열폭풍', eng: 'Thermal Blast', primer: ['화상'], det: ['wind'], S: 1.30, ignore: 0.15, icd: 8,
      color: '#ff9a3c', effect: '화염을 반경 6m로 광역 확산 + 잔여 화상 피해 일괄 기폭 + 주변 적 2.5m 넉백.' },
    { id: 'overload', name: '과전류', eng: 'Overload', primer: ['침수', '습기'], det: ['lightning'], S: 1.40, ignore: 0.20, icd: 8,
      color: '#ffe95a', effect: '반경 5m 내 최대 4명에게 연쇄 전격 전이 + 1.2초 강제 경직(영창·시전 차단).' },
    { id: 'meltdown', name: '용해 폭발', eng: 'Meltdown', primer: ['부식', '산성'], det: ['fire'], S: 1.45, ignore: 0.30, icd: 10,
      color: '#b6ff4a', effect: '6초간 대상 방어력(R) 추가 -25% + 갑각·석재·골렘형 대상 피해 1.5배.' },
    { id: 'hemotoxin', name: '혈독 붕괴', eng: 'Hemotoxin Burst', primer: ['출혈', '맹독'], needAll: true, det: ['slash', 'poison'], S: 1.80, ignore: 0.50, icd: 10,
      color: '#8a2be2', effect: '누적된 출혈·맹독의 잔여 DoT를 방어 무시 고정 피해로 즉시 폭발 + 치유 감소(-50%) 5초 연장.' },
    { id: 'crash', name: '추락 분쇄', eng: 'Crash Impact', primer: ['에어본', '공중'], det: ['drop', 'grab', 'antiair'], S: 1.65, ignore: 0.25, icd: 8,
      color: '#d0a070', effect: '지면 충돌 충격파(반경 4.5m) + 보스 자세 게이지 대폭 삭감 + 비행 적 4초간 지상 추락 고정.' },
    { id: 'rupture', name: '급소 파열', eng: 'Rupture', primer: ['속박', '골절', '기절'], det: ['pierce'], S: 1.55, ignore: 0.35, icd: 8,
      color: '#ff5a5a', effect: '해당 타격 확정 치명타 판정 + 거대 몬스터 부위 파괴 누적치 150% 증폭.' },
    { id: 'nightmare', name: '악몽 처형', eng: 'Nightmare Execute', primer: ['수면', '공포'], det: ['backstab', 'dark'], S: 1.75, ignore: 0.35, icd: 10,
      color: '#5a3d8a', effect: '대상을 깨우며 확정 치명타 폭딜 + 처치 시 반경 5m 적에게 공포 2초 전염.' },
    { id: 'blindside', name: '사각 일섬', eng: 'Blindside Slash', primer: ['시야 차단', '실명'], det: ['iaido', 'counter'], S: 1.50, ignore: 0.30, icd: 8,
      color: '#c0c0ff', effect: '대상의 회피·가드 판정 100% 무시 + 기폭자 END/MP 15 즉시 반환.' },
    { id: 'purify', name: '성화 정화', eng: 'Purifying Nova', primer: ['저주', '역병', '암흑'], det: ['holy'], S: 1.55, ignore: 0.25, icd: 8,
      color: '#fff1a8', effect: '적의 암흑·저주 스택을 태워 언데드·악·공허 대상 1.4배 광역 신성 폭딜 + 반경 5m 아군 HP 6% 회복.' },
    { id: 'rune', name: '룬 공명', eng: 'Rune Resonance', primer: ['불안정 룬 각인', '약점 스캔'], det: ['element', 'magicblade', 'air'], S: 1.35, ignore: 0.20, icd: 10,
      color: '#7f9cff', effect: '반경 5m 마력 공명 폭발 + 파티원 전원의 다음 1회 공격을 약점 판정(치명타 확률 +20%)으로 전환.' },
    { id: 'void', name: '균열 반전', eng: 'Void Inversion', primer: ['공허 잠식', '시간 정지'], det: ['spacecut', 'reverse', 'logic'], S: 2.00, ignore: 1.00, icd: 15,
      color: '#ff3cf0', effect: 'Grade 4~5 보스의 무적·보호막 1종 강제 해제 + 방어력 공식 완전 무시 순수 고정 피해.' }
  ],
  comboSynergyParty: 0.25, comboChainStep: 0.05, comboChainMax: 0.15, comboChainWindow: 10,
  // keyword -> detonator attribute (v2.63 XVI: '대응하는 속성·물리 판정')
  detKeywords: [
    ['heavy', /내려찍|강타|중량|찍기|파괴격|분쇄|충격|해머|망치|도끼|대검|모루/], ['earth', /대지|지면|지진|암석|바위|쐐기/],
    ['explosion', /폭발|폭탄|폭파/], ['shock', /충격파|진동/], ['wind', /바람|풍압|기류|회오리|돌풍|폭풍|선풍/],
    ['lightning', /번개|전격|뇌전|낙뢰|전류|감전/], ['fire', /화염|불꽃|불길|화상|용암|성화|태양|열기/],
    ['slash', /베기|참격|절단|연참|일섬|칼날/], ['poison', /독|맹독|독폭/], ['drop', /강하|낙하|수직/],
    ['grab', /잡기|메치|던지기|내동댕이/], ['antiair', /대공|작살|갈고리/], ['pierce', /관통|찌르기|저격|돌진|창/],
    ['backstab', /배후|기습|암살/], ['dark', /암흑|그림자|어둠|심연/], ['iaido', /발도|일섬/], ['counter', /카운터|반격|패링/],
    ['holy', /신성|성스러|정화|퇴마|빛의|성광|심판/], ['element', /원소|빙결|화염|번개|속성/], ['magicblade', /마검|검파|검기/],
    ['air', /공중|체공|에어/], ['spacecut', /공간|차원|균열|절단/], ['reverse', /역류|역전|반전/], ['logic', /논리|모순/]
  ],

  // ---------------- III. reputation ----------------
  repStages: [
    { stage: -3, name: '적대 (Hostile)', min: -10000, max: -5001, price: null, desc: '경비병 발견 즉시 공격, 상점 이용 불가(현상수배), 암시장 및 도적 브로커만 이용 가능' },
    { stage: -2, name: '불신 (Distrusted)', min: -5000, max: -2001, price: 0.50, desc: '일반 NPC 대사 거부, 상점 물품 구매가 +50% 할증' },
    { stage: -1, name: '냉랭 (Cold)', min: -2000, max: -500, price: 0.15, desc: '경계하는 태도, 상점 물품 구매가 +15% 할증, 기본 의뢰 외 추가 협력 거부' },
    { stage: 0, name: '중립 (Neutral)', min: -499, max: 999, price: 0, desc: '기본 시작 상태. 표준 거래 및 기본 서브 퀘스트 수주 가능' },
    { stage: 1, name: '우호 (Friendly)', min: 1000, max: 4999, price: -0.10, desc: '상점 품목 10% 할인, 숨겨진 서브 퀘스트 해금' },
    { stage: 2, name: '신뢰 (Trusted)', min: 5000, max: 8999, price: -0.10, desc: '지역 특산 제작법(레시피) 공유, 비밀 통로 및 안전지대 숏컷 이용 가능' },
    { stage: 3, name: '영웅/혈맹 (Exalted)', min: 9000, max: 10000, price: -0.10, desc: '명예 칭호 부여, 전용 하우징 구역 할인, 대륙별 수호신 몬스터와의 공명 자격 획득' }
  ],
  repGain: { publicRequest: [50, 200], defense: [100, 500], ruins: [300, 1000], crime: -2000, smuggling: -1500, vandal: -150, safeKill: -10000 },

  // ---------------- XIV. time ----------------
  time: {
    dayMs: 90 * 60 * 1000, seasonMs: 30 * 24 * 3600 * 1000,
    // [start hour, end hour] per phase (standard); summer/winter day lengths 52.5 / 37.5 real minutes
    phases: { dawn: [5, 7], day: [7, 19], dusk: [19, 21], night: [21, 29] },
    seasonDayMin: { spring: 45, summer: 52.5, autumn: 45, winter: 37.5 },
    seasons: ['spring', 'summer', 'autumn', 'winter'],
    seasonNames: { spring: '봄 (생명의 계절)', summer: '여름 (태양과 폭풍의 계절)', autumn: '가을 (수확과 교역의 계절)', winter: '겨울 (혹한과 침묵의 계절)' },
    phaseNames: { dawn: '새벽', day: '낮', dusk: '황혼', night: '밤' },
    realmPhase: {
      erdeon: { dawn: '새벽', day: '낮', dusk: '황혼', night: '밤' },
      katabra: { dawn: '각성기', day: '발광기', dusk: '감쇠기', night: '침묵기' },
      aerion: { dawn: '노을 기류기', day: '순풍기', dusk: '노을 기류기', night: '성좌기' },
      thalassia: { dawn: '조류 전환기', day: '투과기', dusk: '조류 전환기', night: '발광기' }
    },
    realmSeason: {
      katabra: { spring: '지각 안정기', summer: '지각 활성기', autumn: '지각 안정기', winter: '지각 활성기' },
      thalassia: { spring: '난류기', summer: '난류기', autumn: '한류기', winter: '한류기' }
    },
    omenDays: 3,
    eclipseDays: [10, 14], meteorDays: [14, 21], voidDays: 30, raidDays: [5, 7]
  },

  // ---------------- VII. economy ----------------
  econ: { potion: 1, inn: [2, 3], transport: [15, 30], g2Materials: [50, 100], bounty: 500, houseTax: 300, houseTaxDays: 7,
    housePrice: 10000, tradeReturn: [1.7, 2.3], auctionFee: [0.03, 0.07], certBanker: 200, licenseTrade: 300, reclassFeePerLv: 10,
    reclassCooldownH: 72, oreSell: [2, 5] },

  // ---------------- XVII job tree milestones ----------------
  evolve: { 1: { lv: 15, as: 1000, profAlt: 10 }, 2: { lv: 100, jobProf: 40, as: 10000 }, 3: { lv: 300, jobProf: 70, as: 35000 } },
  earlyRecovery: { 1: [[5, 'a1'], [10, 'a2'], [15, 'a3']], 2: [[15, 'a1', 1], [30, 'a2'], [50, 'a3']], 3: [[15, 'a1', 1], [50, 'a2', 2], [100, 'a3']] },
  freeReclassBefore: 10,
  // behavior tags T01~T12 and AS per trigger
  tags: {
    T01: { name: '방어·어그로', ev: { guard: 3, justGuard: 5, cover: 6, aggroHold: 4 } },
    T02: { name: '근접 파괴·인내', ev: { heavyHit: 4, armorCounter: 5, lowHpKill: 6, knockback: 2 } },
    T03: { name: '장병기·공중 돌파', ev: { tipHit: 4, dashHit: 4, airHit: 5, stopCharge: 6 } },
    T04: { name: '원거리 정밀 사격', ev: { rangedHit: 3, snipe: 6, movingShot: 3, kiteShot: 4 } },
    T05: { name: '은신·기습·약탈', ev: { backCrit: 5, stealthOpen: 6, iframeDodge: 4, disarm: 5 } },
    T06: { name: '원소·시공간 마법', ev: { spellHit: 3, combo: 6, blinkDodge: 5, dotKeep: 3 } },
    T07: { name: '소환·교감·사령', ev: { summonHit: 3, commune: 4, soul: 5, multiCommand: 4 } },
    T08: { name: '치유·정화·신성', ev: { heal: 4, cleanse: 5, holyHit: 4, firstAid: 5 } },
    T09: { name: '맨손·잡기·카운터', ev: { fistCombo: 3, grab: 6, counter: 6, endCycle: 2 } },
    T10: { name: '도구·추적·생존', ev: { trap: 5, toolHit: 3, partBreak: 5, envSurvive: 6 } },
    T11: { name: '정밀 검술·패링', ev: { swordHit: 3, parry: 6, flawlessElite: 8, iaido: 4 } },
    T12: { name: '지휘·설치·분석', ev: { scan: 5, deploy: 5, partyBuff: 4 } }
  },
  // family weights: primary 1.5 / secondary 1.0 (IV 'three paths' groupings)
  familyTags: {
    knight: { T01: 1.5, T08: 1.0, T02: 1.0 }, warrior: { T02: 1.5, T01: 1.0, T11: 1.0, T09: 1.0 },
    lancer: { T03: 1.5, T05: 1.0, T10: 1.0 }, archer: { T04: 1.5, T10: 1.0, T05: 1.0 },
    rogue: { T05: 1.5, T04: 1.0, T03: 1.0, T10: 1.0 }, mage: { T06: 1.5, T07: 1.0, T12: 1.0 },
    summoner: { T07: 1.5, T06: 1.0, T12: 1.0 }, cleric: { T08: 1.5, T01: 1.0, T06: 1.0 },
    martial: { T09: 1.5, T02: 1.0, T11: 1.0 }, huntsman: { T10: 1.5, T04: 1.0, T05: 1.0, T03: 1.0 },
    swordsman: { T11: 1.5, T02: 1.0, T09: 1.0 }, tactician: { T12: 1.5, T06: 1.0, T07: 1.0 }
  },
  familyStats: { knight: ['VIT', 'WIL'], warrior: ['STR', 'VIT'], lancer: ['STR', 'AGI'], archer: ['DEX', 'SEN'], rogue: ['AGI', 'DEX'],
    mage: ['INT', 'WIL'], summoner: ['INT', 'WIL'], cleric: ['WIL', 'INT'], martial: ['STR', 'AGI'], huntsman: ['DEX', 'SEN'],
    swordsman: ['STR', 'DEX'], tactician: ['INT', 'SEN'] },
  familyProf: { knight: ['shield', 'defense'], warrior: ['axe', 'sword'], lancer: ['spear'], archer: ['bow'], rogue: ['dagger'],
    mage: ['staff', 'book'], summoner: ['book', 'staff'], cleric: ['staff', 'book'], martial: ['unarmed'], huntsman: ['bow', 'dagger'],
    swordsman: ['sword'], tactician: ['book', 'spear'] },
  // v2.63 XVII §3.2 hybrid 2nd-class matrix
  hybrid: [
    { from: 'squire', tag: 'T08', need: { WIL: 20 }, to: 'paladin' },
    { from: 'warrior', tag: 'T09', need: { STR: 20, END: 18 }, to: 'grappler' },
    { from: 'lanceman', tag: 'T10', need: { SEN: 18, DEX: 18 }, to: 'monster_slayer' },
    { from: 'archer', tag: 'T10', need: { END: 18, SEN: 20 }, to: 'survivalist' },
    { from: 'rogue', tag: 'T10', need: { SEN: 20 }, rep: 1, to: 'bounty_hunter' },
    { from: 'rogue', tag: 'T11', need: { AGI: 20, DEX: 20 }, to: 'duelist' },
    { from: 'mage', tag: 'T11', need: { STR: 18, INT: 20 }, to: 'spellblade' },
    { from: 'mage', tag: 'T07', need: { INT: 20, WIL: 18 }, to: 'elemental_summoner' },
    { from: 'summoner', tag: 'T12', need: { INT: 18, DEX: 18 }, to: 'engineer' },
    { from: 'cleric', tag: 'T01', need: { VIT: 20 }, prof: ['defense', 25], to: 'holy_knight' },
    { from: 'fighter', tag: 'T02', need: { STR: 20, VIT: 20 }, to: 'berserker' },
    { from: 'tracker', tag: 'T12', need: { INT: 18, SEN: 20 }, to: 'inspector' },
    { from: 'swordsman', tag: 'T05', need: { AGI: 20, INT: 15 }, to: 'shadow_blade' },
    { from: 'strategist', tag: 'T06', need: { INT: 20, WIL: 18 }, to: 'sage' }
  ],
  hybridShare: 0.35,
  // v2.63 XVII §3.3 cross route C candidates for each 2nd class: [[tags...] -> 3rd]
  crossC: {
    guardian: [[['T08'], 'templar'], [['T02'], 'shield_master']], holy_knight: [[['T01'], 'bulwark'], [['T02'], 'desperate_charger']],
    vanguard: [[['T01'], 'ironwall'], [['T08'], 'justice']], berserker: [[['T02'], 'destroyer'], [['T03', 'T11'], 'blade_dancer']],
    gladiator: [[['T02'], 'rage_blood'], [['T12'], 'overlord']], slayer: [[['T12', 'T01'], 'warlord'], [['T11'], 'master_arena']],
    pikeman: [[['T03'], 'charger'], [['T04'], 'sky_spear']], lancer: [[['T01'], 'phalanx'], [['T03'], 'high_dragoon']],
    dragoon: [[['T11', 'T01'], 'guard_spear'], [['T02'], 'tempest_lancer']], hunter: [[['T12'], 'scout'], [['T04'], 'sniper']],
    ranger: [[['T10'], 'trapper'], [['T06'], 'storm_archer']], sharpshooter: [[['T07'], 'beast_master'], [['T03'], 'bound_archer']],
    assassin: [[['T06'], 'abyss_stalker'], [['T10'], 'phantom_thief']], thief: [[['T05'], 'phantom'], [['T06'], 'nightmare']],
    shadow_blade: [[['T10'], 'sickler'], [['T12'], 'bandit_king']], wizard: [[['T12'], 'dimension_rift'], [['T07'], 'plague_lord']],
    warlock: [[['T06'], 'elementalist'], [['T12'], 'chronomancer']], sage: [[['T06'], 'archmage'], [['T07'], 'soul_taker']],
    elemental_summoner: [[['T07'], 'menagerie'], [['T12'], 'bone_architect']], necromancer: [[['T06'], 'spirit_king_s_master'], [['T09', 'T02'], 'alpha_predator']],
    beast_tamer: [[['T08'], 'nature_guardian'], [['T07'], 'lich_lord']], priest: [[['T11', 'T01'], 'divine_knight'], [['T06'], 'purifier']],
    paladin: [[['T08'], 'saint'], [['T12'], 'inquisitor']], exorcist: [[['T12'], 'oracle'], [['T01', 'T03'], 'crusader']],
    monk: [[['T09'], 'titan_breaker'], [['T11'], 'counter_puncher']], grappler: [[['T02'], 'grand_master'], [['T03'], 'blaze_kicker']],
    striker: [[['T11'], 'asura'], [['T01'], 'ring_master']], monster_slayer: [[['T10'], 'pathfinder'], [['T05'], 'death_dealer']],
    survivalist: [[['T03'], 'dragon_slayer'], [['T05'], 'manhunter']], bounty_hunter: [[['T02'], 'behemoth_hunter'], [['T06'], 'alchemy_hunter']],
    blade_master: [[['T05'], 'fencing_master'], [['T06'], 'void_cutter']], duelist: [[['T02'], 'weapon_master'], [['T06'], 'arcane_slasher']],
    spellblade: [[['T11'], 'sword_saint'], [['T05'], 'tempest_blade']], commander: [[['T06'], 'weakness_exploiter'], [['T01'], 'siege_architect']],
    engineer: [[['T03'], 'vanguard_captain'], [['T05'], 'illusion_trickster']], inspector: [[['T12'], 'grand_marshal'], [['T07'], 'automaton_master']]
  },
  // proficiency list (0~100 each)
  profs: {
    sword: '검술', axe: '도끼술', spear: '창술', bow: '궁술', staff: '지팡이술', dagger: '단검술', book: '마법서술', shield: '방패술',
    unarmed: '격투', defense: '방어', magic: '마법 운용',
    harvest: '수확', farming: '경작', herbalism: '약초 채집', mining: '채광', logging: '벌목', fishing: '낚시', skinning: '갈무리',
    smithing: '대장간 제작', alchemy: '약초 조합', jewelcraft: '보석 세공', tanning: '가죽 가공', woodwork: '목공', cooking: '요리',
    tinkering: '태엽 공작', architecture: '건축', tailoring: '재단·염색', research: '분석·발굴', performance: '연주', art: '예술',
    firstaid: '응급 처치', husbandry: '사육·유도'
  },
  profsCombat: ['sword', 'axe', 'spear', 'bow', 'staff', 'dagger', 'book', 'shield', 'unarmed', 'defense', 'magic'] // the weapon and combat ones above; the rest are life skills
};
