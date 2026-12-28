// Game content built from the plan: item catalogue (VII/XVII), recipes (life activities split general/expert),
// NPC services & shops, NPC requests and the special quests that the discovery-job conditions reference.
var O = globalThis.O || (globalThis.O = {});

O.content = (function () {
  var T = O.DATA.T, W = O.DATA.world, U = O.util;
  var items = {};
  function def(id, o) { o.id = id; items[id] = o; return o; }
  var G = [1, 2, 3, 4, 5];
  var MAT_NAMES = {
    herb: ['들풀 약초', '정예 약초', '희귀 약초', '전설 약초', '신화 약초'], tree: ['원목', '단단한 원목', '희귀 원목', '고목 심재', '세계수 가지'],
    ore: ['구리 광석', '철 광석', '미스릴 광석', '아다만 광석', '오리할콘 광석'], fish: ['민물고기', '은빛 생선', '희귀 어종', '심해어', '전설의 물고기'],
    crystal: ['수정 조각', '맑은 수정', '공명 수정', '영겁 수정', '시공 수정'], ice: ['빙결정', '단단한 빙결정', '만년빙', '동토 결정', '혹한의 정수'],
    cactus: ['선인장 수액', '사막 꽃잎', '태양초', '신기루 이슬', '솔라리움 정수'], mushroom: ['버섯', '독버섯', '발광 버섯', '심층 균사', '혼돈 포자'],
    obsidian: ['흑요석', '용암석', '마그마 결정', '불꽃 심핵', '인페르노 정수'], bone: ['낡은 뼈', '고대 뼈', '망령의 뼈', '데스나이트 골편', '불사의 정수'],
    coral: ['산호 조각', '붉은 산호', '발광 산호', '심해 산호', '오케아노스 산호'], pearl: ['진주', '흑진주', '심해 진주', '왕실 진주', '아틀란티스 진주'],
    seaweed: ['해초', '거대 켈프', '독성 해초', '발광 해초', '심연 해초'], cloud: ['구름 솜', '뭉게 솜', '천공 실크', '성좌 실크', '아이올로스 실크'],
    windcrystal: ['바람 결정', '돌풍 결정', '폭풍 결정', '태풍 심핵', '아이올로스 정수'], voidshard: ['공허 파편', '뒤틀린 파편', '균열 결정', '공허 심핵', '아페이론 파편'],
    shell: ['조개껍질', '소라 껍데기', '무지개 조개', '고대 패각', '전설의 패각'], stone: ['석재', '대리석', '고대 석재', '룬 석재', '신전 석재']
  };
  var MAT_PRICE = [0, 1, 3, 5, 12, 30];
  for (var t in MAT_NAMES) G.forEach(function (g) { def('mat_' + t + '_' + g, { name: MAT_NAMES[t][g - 1], cat: 'mat', grade: g, price: MAT_PRICE[g], stack: 1, node: t }); });
  def('mat_automaton_scrap', { name: '폭주한 자동인형 잔해', cat: 'mat', grade: 2, price: 4, stack: 1 });
  def('mat_hide', { name: '몬스터 가죽', cat: 'mat', grade: 1, price: 2, stack: 1 });
  def('mat_scale', { name: '몬스터 비늘', cat: 'mat', grade: 2, price: 5, stack: 1 });
  def('mat_leather', { name: '무두질한 가죽', cat: 'mat', grade: 2, price: 8, stack: 1 });
  def('mat_plank', { name: '목재 판자', cat: 'mat', grade: 1, price: 3, stack: 1 });
  def('mat_wool', { name: '최고급 양모', cat: 'mat', grade: 2, price: 6, stack: 1 });
  def('mat_milk', { name: '신선한 유제품', cat: 'mat', grade: 1, price: 2, stack: 1 });
  def('mat_crop', { name: '농작물', cat: 'mat', grade: 1, price: 1, stack: 1 });
  def('mat_crop_rare', { name: '최상급 작물', cat: 'mat', grade: 3, price: 6, stack: 1 });
  def('mat_meteor', { name: '운석 광맥 조각', cat: 'mat', grade: 5, price: 60, stack: 1 });
  def('mat_dream', { name: '몽환 자원', cat: 'mat', grade: 3, price: 20, stack: 1 });
  def('mat_contraband', { name: '고대 밀수품', cat: 'mat', grade: 3, price: 40, stack: 1, illegal: 1 });
  // monster by-products (per species, grade on instance)
  W.monsters.forEach(function (m) {
    var cls = O.monsters.classify(m.name);
    var part = { beast: '가죽', bird: '깃털', bug: '껍질', fish: '비늘', serpent: '비늘', boss_dragon: '용린', kraken: '촉수', titan: '거인의 뼈', golem: '핵',
      ghost: '정수', undead: '유골', plant: '수액', slime: '점액', humanoid: '전리품', core: '마력핵' }[cls.body] || '조각';
    def('mob_' + m.id, { name: m.name + ' ' + part, cat: 'mat', grade: 0, price: 0, stack: 1, mob: m.id, byp: 1 });
    def('rare_' + m.id, { name: '희귀 ' + m.name + ' ' + part, cat: 'mat', grade: 0, price: 0, stack: 1, mob: m.id, rare: 1, byp: 1 });
  });
  // consumables
  def('con_potion_hp1', { name: '초보자 포션', cat: 'con', grade: 1, price: 1, stack: 1, use: { healPct: 30 }, desc: '마시면 HP를 30% 되찾는다.' });
  def('con_potion_hp2', { name: '중급 회복 포션', cat: 'con', grade: 2, price: 4, stack: 1, use: { healPct: 50 } });
  def('con_potion_hp3', { name: '상급 회복 포션', cat: 'con', grade: 3, price: 12, stack: 1, use: { healPct: 70 } });
  def('con_potion_hp4', { name: '영웅의 비약', cat: 'con', grade: 4, price: 40, stack: 1, use: { healPct: 100 } });
  def('con_potion_mp1', { name: '마나 포션', cat: 'con', grade: 1, price: 2, stack: 1, use: { mpPct: 40 } });
  def('con_potion_mp2', { name: '상급 마나 포션', cat: 'con', grade: 3, price: 10, stack: 1, use: { mpPct: 80 } });
  def('con_potion_end1', { name: '지구력 강장제', cat: 'con', grade: 1, price: 2, stack: 1, use: { endFlat: 60 } });
  def('con_potion_end2', { name: '고급 강장제', cat: 'con', grade: 3, price: 9, stack: 1, use: { endFlat: 150 } });
  def('con_meal', { name: '여관 기본 식사', cat: 'con', grade: 1, price: 3, stack: 1, use: { healPct: 40, endFlat: 80, buff: [{ key: 'endRegen', v: 10, min: 10 }] } });
  def('con_fish_grill', { name: '구운 생선', cat: 'con', grade: 1, price: 2, stack: 1, use: { healPct: 25, buff: [{ key: 'endRegen', v: 15, min: 15 }] } });
  def('con_stew', { name: '정예 생선 스튜', cat: 'con', grade: 2, price: 6, stack: 1, use: { healPct: 35, buff: [{ key: 'endRegen', v: 25, min: 20 }, { key: 'hpMax', v: 5, min: 20 }] } });
  def('con_feast', { name: '셰프의 만찬', cat: 'con', grade: 3, price: 25, stack: 1, use: { healPct: 60, buff: [{ key: 'endRegen', v: 40, min: 30 }, { key: 'hpMax', v: 10, min: 30 }, { key: 'atk', v: 8, min: 30 }] }, desc: '든든한 한 상. 30분 동안 지구력이 빨리 차고 최대 HP와 공격력이 오른다.' });
  def('con_feast_royal', { name: '왕실 만찬', cat: 'con', grade: 5, price: 120, stack: 1, use: { healPct: 100, endFlat: 999, buff: [{ key: 'endRegen', v: 80, min: 60 }, { key: 'hpMax', v: 15, min: 60 }, { key: 'atk', v: 12, min: 60 }] } });
  def('con_cold_dish', { name: '냉각 요리', cat: 'con', grade: 2, price: 6, stack: 1, use: { resist: { type: 'heat', v: 0.4, min: 20 } } });
  def('con_warm_stew', { name: '방한 스튜', cat: 'con', grade: 2, price: 6, stack: 1, use: { resist: { type: 'cold', v: 0.4, min: 20 } } });
  def('con_elixir_cold', { name: '방한 영약', cat: 'con', grade: 2, price: 8, stack: 1, use: { resist: { type: 'cold', v: 0.6, min: 15 } } });
  def('con_elixir_heat', { name: '내열 영약', cat: 'con', grade: 2, price: 8, stack: 1, use: { resist: { type: 'heat', v: 0.6, min: 15 } } });
  def('con_elixir_pressure', { name: '수압 저항 영약', cat: 'con', grade: 3, price: 14, stack: 1, use: { resist: { type: 'pressure', v: 0.7, min: 15 } } });
  def('con_antidote', { name: '해독제', cat: 'con', grade: 1, price: 3, stack: 1, use: { cure: ['맹독'], resist: { type: 'poison', v: 0.45, min: 10 } } });
  def('con_cure_all', { name: '상태이상 해제 영약', cat: 'con', grade: 3, price: 15, stack: 1, use: { cure: 'all', immune: 6 } });
  def('con_bandage', { name: '붕대', cat: 'con', grade: 1, price: 1, stack: 1, use: { cure: ['출혈'], healPct: 10 } });
  def('con_torch', { name: '횃불', cat: 'con', grade: 1, price: 1, stack: 1, use: { resist: { type: 'dark', v: 0.5, min: 10 } } });
  def('con_flask_acid', { name: '산성 플라스크', cat: 'con', grade: 2, price: 6, stack: 1, use: { throwStatus: '부식', r: 3 } });
  def('con_flask_ice', { name: '빙결 플라스크', cat: 'con', grade: 2, price: 6, stack: 1, use: { throwStatus: '빙결', r: 3 } });
  def('con_bomb', { name: '속성 폭탄', cat: 'con', grade: 2, price: 7, stack: 1, use: { throwS: 2.0, throwStatus: '화상', r: 3.5 } });
  def('con_net', { name: '포획 그물', cat: 'con', grade: 2, price: 5, stack: 1, use: { capture: 1 } });
  def('con_campfire', { name: '야영 모닥불 키트', cat: 'con', grade: 1, price: 4, stack: 1, use: { resist: { type: 'cold', v: 0.5, min: 10 }, healPct: 20 } });
  def('con_seed', { name: '작물 씨앗', cat: 'con', grade: 1, price: 1, stack: 1 });
  def('con_dye', { name: '염료', cat: 'con', grade: 1, price: 2, stack: 1 });
  def('tool_lute', { name: '류트', cat: 'tool', grade: 1, price: 12, stack: 0, desc: '무대에서 켤 수 있는 악기.' });
  def('tool_sketch', { name: '스케치북', cat: 'tool', grade: 1, price: 5, stack: 0 });
  def('tool_chisel', { name: '조각칼', cat: 'tool', grade: 1, price: 6, stack: 0 });
  def('tool_knife', { name: '갈무리 칼', cat: 'tool', grade: 1, price: 4, stack: 0 });
  // trade specialties (inter-realm 170~230%)
  def('trade_erdeon', { name: '엘리시움 곡물 상자', cat: 'trade', grade: 2, price: 40, stack: 1, realm: 'erdeon' });
  def('trade_katabra', { name: '드워마르 강철 주괴', cat: 'trade', grade: 2, price: 55, stack: 1, realm: 'katabra' });
  def('trade_aerion', { name: '천공 비단 두루마리', cat: 'trade', grade: 2, price: 60, stack: 1, realm: 'aerion' });
  def('trade_thalassia', { name: '심해 진주 장신구', cat: 'trade', grade: 2, price: 70, stack: 1, realm: 'thalassia' });
  // keys / documents
  def('cert_banker', { name: '뱅커 공인 자격증', cat: 'key', grade: 2, price: T.econ.certBanker, stack: 0 });
  def('license_trade', { name: '마차/잠수정 면허', cat: 'key', grade: 2, price: T.econ.licenseTrade, stack: 0 });
  def('letter_union', { name: '상단 연합 추천서', cat: 'key', grade: 3, price: 0, stack: 0 });
  // the inside of a prison has things of its own (server/prison.js, breakout.js); outside they are gone
  def('jail_token', { name: '노역 토큰', cat: 'key', grade: 1, price: 0, stack: 1, desc: '밤이 되면 부패한 교도관이 쓸 만한 물건과 바꿔 준다.' });
  def('jail_spike', { name: '녹슨 쇠꼬챙이', cat: 'key', grade: 1, price: 0, stack: 1, desc: '해가 진 뒤 감방의 배수구 창살을 팔 수 있다. 창살 하나를 뜯으면 부러진다.' });
  def('jail_shard', { name: '곡괭이 파편', cat: 'key', grade: 1, price: 0, stack: 1, desc: '해가 진 뒤 감방의 배수구 창살을 팔 수 있다. 창살 하나를 뜯으면 부러진다.' });
  def('jail_food', { name: '숨긴 식량', cat: 'key', grade: 1, price: 0, stack: 1, desc: '일하다 몰래 챙긴 먹을거리. 배고픈 사람에게는 값진 물건이다.' });
  def('jail_plan', { name: '영치실 순찰 시간표', cat: 'key', grade: 2, price: 0, stack: 1, desc: '가지고 있으면 영치실 문을 열고 20초가 지나야 적색 경보가 울린다.' });
  def('jail_key', { name: '마스터키', cat: 'key', grade: 3, price: 0, stack: 1, desc: '감옥 안의 모든 문을 연다. 문 앞에서 쓴다.' });
  def('jail_cloak', { name: '은신 망토', cat: 'con', grade: 3, price: 0, stack: 1, use: { jail: 'cloak' }, desc: '20초 동안 교도관의 눈에 띄지 않는다.' });
  def('jail_smoke', { name: '연막탄', cat: 'con', grade: 2, price: 0, stack: 1, use: { jail: 'smoke' }, desc: '4m 안을 6초 동안 가려 추격을 끊는다. 감옥 안에서만 쓸 수 있다.' });
  def('haul_crate', { name: '봉인된 밀수 화물', cat: 'key', grade: 4, price: 0, stack: 0, illegal: 1, desc: '다른 대륙의 브로커에게 넘길 화물. 나르는 동안 위치가 추적자들에게 알려진다.' });
  def('letter_chief', { name: '촌장/행정관 추천서', cat: 'key', grade: 3, price: 0, stack: 0 });
  def('book_knowledge', { name: '지식 서적', cat: 'book', grade: 2, price: 15, stack: 1, use: { read: 1, buff: [{ key: 'rep', v: 10, min: 60 }, { key: 'exp', v: 5, min: 60 }] }, desc: '읽으면 한 시간 동안 평판을 10%, 경험치를 5% 더 얻는다.' });
  def('mentor_coin', { name: '멘토 주화', cat: 'mat', grade: 3, price: 60, stack: 1, desc: '초보자의 길동무가 되어 준 사람에게 주어지는 주화.' });
  def('col_memory_crystal', { name: '기억의 결정', cat: 'mat', grade: 5, price: 400, stack: 1, desc: '수면 중인 보스에게서 강탈한 기억. 약점 정보가 담겨 있다.' });
  def('map_treasure', { name: '커스텀 보물지도', cat: 'book', grade: 3, price: 40, stack: 1, use: { treasure: 1 } });
  def('script_play', { name: '연극 대본', cat: 'book', grade: 3, price: 30, stack: 1 });
  def('art_painting', { name: '도트 초상화', cat: 'book', grade: 2, price: 25, stack: 1 });
  def('art_statue', { name: '미니 석상', cat: 'book', grade: 2, price: 30, stack: 1 });
  def('gadget_decoy', { name: '태엽 미끼 인형', cat: 'con', grade: 2, price: 10, stack: 1, use: { decoy: 8 } });
  def('gadget_bot', { name: '자동 채집 보조 봇', cat: 'con', grade: 3, price: 25, stack: 1, use: { buff: [{ key: 'yield', v: 20, min: 30 }] } });
  // weapons/shields (instances carry grade, great, durability)
  Object.keys(T.weapons).forEach(function (w) {
    G.forEach(function (g) {
      var wt = T.weapons[w];
      def('wpn_' + w + '_' + g, { name: T.gradeShort[g] + ' ' + wt.name, cat: w === 'shield' ? 'shd' : 'wpn', wtype: w, grade: g,
        price: Math.round((T.weaponMarket[g][0] + T.weaponMarket[g][1]) / 2), stack: 0 });
    });
  });
  // artifacts (jeweler) & environment gear
  G.forEach(function (g) {
    def('art_necklace_' + g, { name: T.gradeShort[g] + ' 목걸이', cat: 'art', grade: g, price: [0, 15, 80, 400, 2500, 12000][g], stack: 0, flat: [0, 5, 15, 35, 60, 100][g], hp: [0, 20, 80, 300, 900, 2000][g] });
    def('art_ring_' + g, { name: T.gradeShort[g] + ' 반지', cat: 'art', grade: g, price: [0, 15, 80, 400, 2500, 12000][g], stack: 0, flat: [0, 3, 10, 25, 45, 80][g], mods: [{ key: 'crit', v: g }] });
  });
  def('gear_fur', { name: '방한구 (털 외투 장신)', cat: 'art', grade: 2, price: 30, stack: 0, envResist: { cold: 0.35 } });
  def('gear_heat', { name: '내열 장비 (냉각 망토)', cat: 'art', grade: 2, price: 35, stack: 0, envResist: { heat: 0.35 } });
  def('gear_diving', { name: '해저 잠수 장비', cat: 'art', grade: 3, price: 60, stack: 0, envResist: { pressure: 0.4 } });
  def('gear_lantern', { name: '발광 랜턴', cat: 'art', grade: 2, price: 25, stack: 0, envResist: { dark: 0.4 } });
  def('gear_glider', { name: '천공 활공 장비', cat: 'art', grade: 2, price: 40, stack: 0, envResist: { storm: 0.4 } });
  // fashion (defence 0 — cosmetic only; social bonus for designer brands)
  [['fas_novice', '견습 모험가 복장', 1], ['fas_knight', '견습 기사 외투', 1], ['fas_desert', '사막 로브', 2], ['fas_snow', '설원 코트', 2], ['fas_sky', '천족 예복', 3],
    ['fas_sea', '인어족 비늘옷', 3], ['fas_noble', '귀족 연회복', 3]].forEach(function (f) { def(f[0], { name: f[1], cat: 'fas', grade: f[2], price: 10 * f[2] * f[2], stack: 0 }); });
  def('fas_social', { name: '사교 예복', cat: 'fas', grade: 4, price: 600, stack: 0, social: 10, desc: '입고 있으면 평판을 10% 더 얻는다.' });
  // only-one artifacts
  T.onlyOne.forEach(function (o) { def('oo_' + o.id, { name: o.name, cat: 'oo', grade: 6, price: 0, stack: 0, onlyOne: o.id, desc: o.gimmick }); });

  // ---------------- recipes ----------------
  var recipes = [];
  function rec(id, o) { o.id = id; recipes.push(o); return o; }
  // cooking
  rec('cook_fish', { name: '구운 생선', prof: 'cooking', grade: 1, in: [['mat_fish_1', 2]], out: ['con_fish_grill', 1] });
  rec('cook_meal', { name: '들풀 수프 정식', prof: 'cooking', grade: 1, in: [['mat_herb_1', 1], ['mat_crop', 2]], out: ['con_meal', 1] });
  rec('cook_stew', { name: '정예 생선 스튜', prof: 'cooking', grade: 2, in: [['mat_fish_2', 2], ['mat_herb_1', 1]], out: ['con_stew', 1] });
  rec('cook_cold', { name: '냉각 요리', prof: 'cooking', grade: 2, in: [['mat_ice_1', 1], ['mat_fish_1', 1]], out: ['con_cold_dish', 1] });
  rec('cook_warm', { name: '방한 스튜', prof: 'cooking', grade: 2, in: [['mat_milk', 1], ['mat_mushroom_1', 1]], out: ['con_warm_stew', 1] });
  rec('cook_feast', { name: '셰프의 만찬', prof: 'cooking', grade: 3, in: [['mat_fish_3', 2], ['mat_crop_rare', 1], ['mat_herb_2', 1]], out: ['con_feast', 1], job: ['chef'] });
  rec('cook_royal', { name: '왕실 만찬', prof: 'cooking', grade: 5, in: [['mat_fish_5', 1], ['mat_crop_rare', 3], ['mat_herb_4', 2]], out: ['con_feast_royal', 1], job: ['chef'] });
  // alchemy
  rec('alch_hp1', { name: '초보자 포션', prof: 'alchemy', grade: 1, in: [['mat_herb_1', 2]], out: ['con_potion_hp1', 2] });
  rec('alch_mp1', { name: '마나 포션', prof: 'alchemy', grade: 1, in: [['mat_herb_1', 1], ['mat_mushroom_1', 1]], out: ['con_potion_mp1', 1] });
  rec('alch_end1', { name: '지구력 강장제', prof: 'alchemy', grade: 1, in: [['mat_herb_1', 1], ['mat_cactus_1', 1]], out: ['con_potion_end1', 1] });
  rec('alch_antidote', { name: '해독제', prof: 'alchemy', grade: 1, in: [['mat_herb_1', 1], ['mat_mushroom_1', 1]], out: ['con_antidote', 1] });
  rec('alch_hp2', { name: '중급 회복 포션', prof: 'alchemy', grade: 2, in: [['mat_herb_2', 2]], out: ['con_potion_hp2', 2] });
  rec('alch_cold', { name: '방한 영약', prof: 'alchemy', grade: 2, in: [['mat_herb_2', 1], ['mat_ice_1', 1]], out: ['con_elixir_cold', 1] });
  rec('alch_heat', { name: '내열 영약', prof: 'alchemy', grade: 2, in: [['mat_herb_2', 1], ['mat_obsidian_1', 1]], out: ['con_elixir_heat', 1] });
  rec('alch_acid', { name: '산성 플라스크', prof: 'alchemy', grade: 2, in: [['mat_mushroom_2', 1], ['mat_ore_1', 1]], out: ['con_flask_acid', 2], job: ['alchemist', 'alchemy_hunter'] });
  rec('alch_ice', { name: '빙결 플라스크', prof: 'alchemy', grade: 2, in: [['mat_ice_2', 1], ['mat_herb_1', 1]], out: ['con_flask_ice', 2], job: ['alchemist', 'alchemy_hunter'] });
  rec('alch_hp3', { name: '상급 회복 포션', prof: 'alchemy', grade: 3, in: [['mat_herb_3', 2], ['mat_crystal_2', 1]], out: ['con_potion_hp3', 2] });
  rec('alch_mp2', { name: '상급 마나 포션', prof: 'alchemy', grade: 3, in: [['mat_herb_3', 1], ['mat_crystal_2', 1]], out: ['con_potion_mp2', 1] });
  rec('alch_pressure', { name: '수압 저항 영약', prof: 'alchemy', grade: 3, in: [['mat_coral_2', 1], ['mat_herb_3', 1]], out: ['con_elixir_pressure', 1], job: ['alchemist'] });
  rec('alch_cure', { name: '상태이상 해제 영약', prof: 'alchemy', grade: 3, in: [['mat_herb_3', 2], ['mat_pearl_2', 1]], out: ['con_cure_all', 1], job: ['alchemist'] });
  rec('alch_hp4', { name: '영웅의 비약', prof: 'alchemy', grade: 4, in: [['mat_herb_4', 2], ['mat_crystal_4', 1]], out: ['con_potion_hp4', 1], job: ['alchemist'] });
  rec('alch_transmute', { name: '희귀 광석 합성 (연금 변환)', prof: 'alchemy', grade: 4, in: [['mat_ore_3', 4], ['mat_crystal_3', 1]], out: ['mat_ore_4', 1], job: ['alchemist'] });
  // tanning / wood / tailoring / tinkering / stone / architecture
  rec('tan_leather', { name: '무두질 가죽', prof: 'tanning', grade: 2, in: [['mat_hide', 3]], out: ['mat_leather', 1] });
  rec('wood_plank', { name: '목재 판자', prof: 'woodwork', grade: 1, in: [['mat_tree_1', 2]], out: ['mat_plank', 2] });
  rec('wood_lute', { name: '류트', prof: 'woodwork', grade: 1, in: [['mat_plank', 3]], out: ['tool_lute', 1] });
  rec('tailor_novice', { name: '견습 모험가 복장', prof: 'tailoring', grade: 1, in: [['mat_hide', 2], ['mat_plank', 1]], out: ['fas_novice', 1] });
  rec('tailor_snow', { name: '설원 코트', prof: 'tailoring', grade: 2, in: [['mat_wool', 3], ['mat_leather', 1]], out: ['fas_snow', 1] });
  rec('tailor_noble', { name: '귀족 연회복', prof: 'tailoring', grade: 3, in: [['mat_cloud_2', 3], ['mat_pearl_2', 1]], out: ['fas_noble', 1] });
  rec('tailor_social', { name: '사교 예복', prof: 'tailoring', grade: 4, in: [['mat_cloud_3', 3], ['mat_pearl_3', 2], ['mat_leather', 2]], out: ['fas_social', 1], job: ['fashion_designer'] });
  rec('tailor_fur', { name: '방한구', prof: 'tailoring', grade: 2, in: [['mat_wool', 2], ['mat_hide', 2]], out: ['gear_fur', 1] });
  rec('tinker_decoy', { name: '태엽 미끼 인형', prof: 'tinkering', grade: 2, in: [['mat_automaton_scrap', 2], ['mat_plank', 1]], out: ['gadget_decoy', 1], job: ['toysmith'] });
  rec('tinker_bot', { name: '자동 채집 보조 봇', prof: 'tinkering', grade: 3, in: [['mat_automaton_scrap', 4], ['mat_ore_2', 2]], out: ['gadget_bot', 1], job: ['toysmith'] });
  rec('stone_statue', { name: '미니 석상', prof: 'art', grade: 2, in: [['mat_stone_2', 3]], out: ['art_statue', 1], counter: 'stonework' });
  rec('arch_beam', { name: '건축 자재 (들보)', prof: 'architecture', grade: 2, in: [['mat_plank', 4], ['mat_ore_1', 2]], out: ['mat_plank', 1] });
  rec('jewel_cut', { name: '보석 세공 연습', prof: 'jewelcraft', grade: 1, in: [['mat_crystal_1', 2]], out: ['mat_crystal_1', 1] });
  rec('book_write', { name: '지식 서적 편찬', prof: 'research', grade: 2, in: [['mat_plank', 1]], out: ['book_knowledge', 1], job: ['archivist'] });
  rec('map_draw', { name: '커스텀 보물지도 제작', prof: 'research', grade: 3, in: [['mat_plank', 1]], out: ['map_treasure', 1], job: ['cartographer'] });
  // artifacts (jeweler exclusive)
  G.forEach(function (g) {
    rec('jewel_neck_' + g, { name: T.gradeShort[g] + ' 목걸이', prof: 'jewelcraft', grade: g, in: [['mat_crystal_' + g, 2], ['mat_pearl_' + g, 1]], out: ['art_necklace_' + g, 1], job: ['jeweler'] });
    rec('jewel_ring_' + g, { name: T.gradeShort[g] + ' 반지', prof: 'jewelcraft', grade: g, in: [['mat_crystal_' + g, 1], ['mat_ore_' + g, 2]], out: ['art_ring_' + g, 1], job: ['jeweler'] });
  });
  // weapons: forge only, blacksmith (8 types) / woodworker (bow, staff, book) / armorer (shield)
  Object.keys(T.weapons).forEach(function (w) {
    G.forEach(function (g) {
      var jobs = ['blacksmith', 'legendary_craftsman', 'sharpener'];
      if (w === 'bow' || w === 'staff' || w === 'book') jobs.push('woodworker');
      if (w === 'shield') jobs.push('armorer');
      var input = [[(w === 'bow' || w === 'staff' || w === 'book') ? 'mat_tree_' + g : 'mat_ore_' + g, 2 + g], ['byp:' + g, g >= 2 ? 2 : 1]];
      if (g >= 3) input.push(['rare:' + g, 1]);
      rec('forge_' + w + '_' + g, { name: T.gradeShort[g] + ' ' + T.weapons[w].name, prof: 'smithing', grade: g, in: input, out: ['wpn_' + w + '_' + g, 1], job: jobs,
        station: g >= 5 ? 'legend' : 'forge', weapon: true });
    });
  });

  // ---------------- shops ----------------
  var SHOPS = {
    general: ['con_potion_hp1', 'con_potion_mp1', 'con_potion_end1', 'con_bandage', 'con_torch', 'con_antidote', 'con_dye', 'con_seed', 'tool_lute', 'tool_sketch', 'tool_chisel', 'tool_knife', 'con_net', 'con_campfire', 'fas_novice'],
    smith: ['wpn_sword_1', 'wpn_axe_1', 'wpn_spear_1', 'wpn_bow_1', 'wpn_staff_1', 'wpn_dagger_1', 'wpn_book_1', 'wpn_shield_1', 'tool_knife'],
    cold: ['con_elixir_cold', 'con_warm_stew', 'gear_fur', 'fas_snow', 'con_campfire'], heat: ['con_elixir_heat', 'con_cold_dish', 'gear_heat', 'fas_desert'],
    sea: ['con_elixir_pressure', 'gear_diving', 'fas_sea', 'trade_thalassia'], food: ['con_meal', 'con_fish_grill', 'con_stew'],
    black: ['mat_contraband', 'con_cure_all', 'con_bomb', 'rare_m001', 'mat_ore_3', 'mat_crystal_3', 'con_flask_acid'],
    port: ['trade_erdeon', 'license_trade'], union: ['trade_katabra', 'mat_ore_2', 'mat_automaton_scrap'], sky: ['trade_aerion', 'gear_glider', 'fas_sky', 'gear_lantern'],
    desert: ['con_elixir_heat', 'trade_erdeon', 'mat_cactus_1'], dye: ['con_dye', 'fas_noble']
  };
  function shopFor(npc) {
    var s = npc.title + ' ' + npc.name + ' ' + npc.type;
    if (/암시장|밀수|도굴꾼 브로커|은신처 브로커/.test(s)) return 'black';
    if (/대장장이|장인 제자|대장장이 제자/.test(s)) return 'smith';
    if (/방한/.test(s)) return 'cold';
    if (/내열/.test(s)) return 'heat';
    if (/해저 장비|잠수정|네로|마린/.test(s)) return 'sea';
    if (/요식업자|루나/.test(s)) return 'food';
    if (/항구 관리소장|선박 대여/.test(s)) return 'port';
    if (/상인 조합장/.test(s)) return 'union';
    if (/천공 잡화점|천족 사제/.test(s)) return 'sky';
    if (/사막 유목민/.test(s)) return 'desert';
    if (/잡화점|순회상인|상인|메이|단$/.test(s)) return 'general';
    return null;
  }
  function roleOf(npc) {
    var s = npc.title + ' ' + npc.name + ' ' + npc.type;
    if (/촌장|행정관|관리소장|총리대신|시종장|최고 행정관|어부 왕/.test(s)) return 'chief';
    if (/경비|감시병|감시관|경비대장|치안|정찰|교관|용살자|기사단/.test(s)) return 'guard';
    if (/연구|학자|스콜라|발굴|고고학|현자|측정원|관측/.test(s)) return 'scholar';
    if (/채굴|광부|조합장|조합 대표/.test(s)) return 'miner';
    if (/어부|낚시꾼|조개|진주/.test(s)) return 'fisher';
    if (/농장주|농부|일꾼/.test(s)) return 'farmer';
    if (/목동|셰퍼드|조련/.test(s)) return 'herder';
    if (/사제|신관|대사제|정령술사|심판관/.test(s)) return 'priest';
    if (/안내|길잡이|요정/.test(s)) return 'guide';
    if (/상인|브로커|대여|잡화점|요식업자/.test(s)) return 'merchant';
    if (/채집|약초|포레스터|목재|해초|수목원/.test(s)) return 'gatherer';
    return 'resident';
  }

  // ---------------- special quests referenced by discovery conditions (v2.63 XVII §4) ----------------
  var SPECIAL_QUESTS = [
    { id: 'garden_arbor', npc: '수목원 관리인', title: '수목원의 희귀 식물 이식', obj: { gather: ['mat_herb_1', 10] }, reward: { rep: 300, or: 10 } },
    { id: 'garden_sea', npc: '로이드', title: '해저정원 해초 교배', obj: { gather: ['mat_seaweed_1', 10] }, reward: { rep: 300, or: 10 } },
    { id: 'forester_recommend', npc: '포레스터', title: '포레스터의 추천: 훼손 없는 채벌', obj: { deliver: ['mat_tree_2', 15] }, reward: { rep: 500 } },
    { id: 'forge_test', npc: '대장장이', title: '대장간 입문 시험', obj: { deliver: ['mat_ore_1', 10] }, reward: { rep: 200 } },
    { id: 'forge_test', npc: '전설의 대장장이 제자', title: '전설의 대장간 입문 시험', obj: { deliver: ['mat_ore_2', 8] }, reward: { rep: 200 } },
    { id: 'antidote', npc: '해독제 제조사', title: '베네눔 해독제 원료 수집', obj: { deliver: ['mat_mushroom_2', 8] }, reward: { rep: 300, or: 15 } },
    { id: 'mira', npc: '미라', title: '수정 채집가 미라의 의뢰', obj: { deliver: ['mat_crystal_2', 10] }, reward: { rep: 300, or: 15 } },
    { id: 'leather_shop', npc: '가죽 공방 장인', title: '에르데온 피혁·가죽 공방 납품', obj: { deliver: ['mat_hide', 15] }, reward: { rep: 300, or: 20 } },
    { id: 'luna_recipe', npc: '루나', title: '루나의 레시피 시험', obj: { deliver: ['con_stew', 1] }, reward: { rep: 300 } },
    { id: 'license', npc: '항구 관리소장', title: '마차/잠수정 면허 시험', obj: { deliver: ['trade_erdeon', 1] }, reward: { item: 'license_trade', rep: 200 } },
    { id: 'smuggler_hidden', npc: '밀수업자 상인', title: '[히든] 검문 돌파 밀수 운송', obj: { deliver: ['mat_contraband', 2] }, reward: { or: 120, rep: -800, repFac: 'dwarmar_gov' }, hidden: true },
    { id: 'exile_cargo', npc: '은신처 브로커', title: '[히든] 천공 망명자의 밀수 운송', obj: { deliver: ['mat_contraband', 3] }, reward: { or: 600, rep: 500, repFac: 'sky_exiles' }, flag: 'gaol_exile' }, // for whoever brings word from Arciel in the tower
    { id: 'observatory', npc: '메타트론', title: '대현자의 관측소: 성좌 기록', obj: { counter: ['night_observe', 10] }, reward: { rep: 500 } },
    { id: 'statue', npc: '고고학 스콜라', title: '고대 조각상 복원', obj: { deliver: ['mat_stone_2', 10] }, reward: { rep: 300 } },
    { id: 'cleanse_moras', npc: '실종자 수색대원', title: '모라스·카르케스 정화 활동', obj: { counter: ['cleanup', 20] }, reward: { rep: 300 } },
    { id: 'morpheus_dream', npc: '모르페우스', title: '꿈의 시련', obj: { counter: ['dream_trial', 1] }, reward: { rep: 500 }, need: [['inn', 10]] },
    { id: 'echo_research', npc: '음향 연구 스콜라', title: '에코 협곡 음파 표본', obj: { counter: ['dark_survive', 120] }, reward: { rep: 300 } },
    { id: 'library_eunos', npc: '베르트', title: '에우노스 서고 정리', obj: { counter: ['ancient_docs', 5] }, reward: { counter: 'library_quest', rep: 150 } },
    { id: 'library_dwarmar', npc: '지하 도시 행정관', title: '드워마르 서고 정리', obj: { counter: ['ancient_docs', 10] }, reward: { counter: 'library_quest', rep: 150 } },
    { id: 'library_astraia', npc: '아리엘', title: '아스트라이아 서고 정리', obj: { counter: ['ancient_docs', 15] }, reward: { counter: 'library_quest', rep: 150 } },
    { id: 'forge_ignar', npc: '전설의 대장장이 제자', title: '이그나르 전설 공방 인정', obj: { craftGreat: 3 }, reward: { counter: 'forge_recog', rep: 500 }, need: [['prof', 'smithing', 40]] },
    { id: 'forge_goliath', npc: '고대 무기 연구가', title: '골라이어스 전설 공방 인정', obj: { craftGreat: 3 }, reward: { counter: 'forge_recog', rep: 500 }, need: [['prof', 'smithing', 45]] },
    { id: 'forge_dwarmar', npc: '전설의 장인 제자', title: '드워마르 마스터포지 공방 인정', obj: { craftGreat: 3 }, reward: { counter: 'forge_recog', rep: 500 }, need: [['prof', 'smithing', 50]] },
    { id: 'cleanse_erdeon', npc: '대사제', title: '에르데온 생태 정화', obj: { kill: ['타락한 정령 가디언', 2] }, reward: { counter: 'cleanse_realms', rep: 800 } },
    { id: 'cleanse_katabra', npc: '고대 결정의 사제', title: '카타브라 지각 정화', obj: { kill: ['크리스탈 나이트', 2] }, reward: { counter: 'cleanse_realms', rep: 800 } },
    { id: 'cleanse_aerion', npc: '세라핌', title: '아에리온 성소 정화', obj: { kill: ['타락한 구름 정령', 2] }, reward: { counter: 'cleanse_realms', rep: 800 } },
    { id: 'cleanse_thalassia', npc: '오리온', title: '탈라시아 산호정원 정화', obj: { kill: ['유적 수호수', 2] }, reward: { counter: 'cleanse_realms', rep: 800 } },
    { id: 'chief_letter', npc: '베르트', title: '촌장의 추천서', obj: { counter: ['public_req', 50] }, reward: { item: 'letter_chief' }, need: [['rep', 'any', 2]] },
    { id: 'union_letter', npc: '상인 조합장', title: '상단 연합 추천서', obj: { counter: ['trade_volume', 50000] }, reward: { item: 'letter_union' } },
    { id: 'soul_contract', npc: '방황하는 영혼', title: '방황하는 영혼과의 계약', obj: { counter: ['soul_offering', 1] }, reward: { flag: 'soul_contract' }, need: [['job', ['exorcist', 'warlock']]] }
  ];

  // ---------------- NPC requests (generated, repeatable) ----------------
  function makeRequest(npc, sub, r) {
    var role = roleOf(npc);
    var g = sub.grade || 1;
    var monsters = sub.monsters.length ? sub.monsters : (O.mapgen.build(sub.id).sub.raid || []);
    var region = W.regions.find(function (x) { return x.id === sub.region; });
    var regionMons = [];
    region.subregions.forEach(function (sid) { var s = W.subregions.find(function (z) { return z.id === sid; }); s.monsters.forEach(function (m) { regionMons.push([m, s.grade || 1]); }); });
    var kinds = { chief: ['hunt', 'gather', 'deliver'], guard: ['hunt', 'hunt'], scholar: ['hunt', 'gather'], miner: ['gather'], fisher: ['gather'],
      farmer: ['farm', 'gather'], herder: ['guide'], priest: ['hunt'], guide: ['visit', 'deliver'], merchant: ['deliver', 'gather'], gatherer: ['gather'], resident: ['deliver', 'gather'] }[role];
    var kind = kinds[Math.floor(r() * kinds.length)];
    var depthG = Math.max(1, Math.min(5, sub.depth + (g >= 3 ? 1 : 0)));
    var q = { id: 'req_' + npc.id + '_' + Math.floor(r() * 1e6), npc: npc.id, npcName: npc.name, kind: kind, grade: depthG, public: role === 'chief' };
    if (kind === 'hunt' && regionMons.length) {
      var pick = regionMons[Math.floor(r() * regionMons.length)];
      var mdef = O.monsters.byId[pick[0]];
      var n = pick[1] >= 3 ? 1 : pick[1] === 2 ? 3 : 6;
      q.title = mdef.name + ' 토벌'; q.obj = { kill: [mdef.name, n] }; q.grade = pick[1];
    } else if (kind === 'gather' || kind === 'farm') {
      var nodeTypes = { miner: 'ore', fisher: 'fish', farmer: 'crop', gatherer: 'herb', scholar: 'herb' }[role] || ['herb', 'ore', 'fish', 'tree'][Math.floor(r() * 4)];
      var it = nodeTypes === 'crop' ? 'mat_crop' : 'mat_' + nodeTypes + '_' + Math.min(3, depthG);
      var cnt = 5 + Math.floor(r() * 6);
      q.title = items[it].name + ' 납품'; q.obj = { deliver: [it, cnt] };
      if (kind === 'farm') q.title = npc.name + '의 밭일 의뢰';
    } else if (kind === 'guide') {
      q.title = '가축 무리 유도'; q.obj = { counter: ['guide_livestock', 3] };
    } else if (kind === 'visit') {
      var dests = region.subregions.filter(function (sid) { return sid !== sub.id; });
      var dest = dests[Math.floor(r() * dests.length)] || region.subregions[0];
      q.title = W.subregions.find(function (s) { return s.id === dest; }).name + ' 정찰'; q.obj = { visit: dest };
    } else {
      var others = W.npcs.filter(function (n2) { return n2.id !== npc.id && !n2.jail; });
      var cross = r() < 0.25;
      var pool = others.filter(function (n2) { var s2 = W.subregions.find(function (s) { return s.id === n2.sub; }); return cross ? s2.realm !== sub.realm : s2.region === sub.region || s2.realm === sub.realm; });
      var to = pool[Math.floor(r() * pool.length)] || others[0];
      q.title = to.name + '에게 물품 배달'; q.obj = { talk: to.id }; q.parcel = true; q.cross = cross;
    }
    var or = Math.round([0, 3, 8, 20, 60, 150][q.grade] * (0.8 + r() * 0.4));
    q.reward = { or: or, rep: Math.round(T.repGain.publicRequest[0] + r() * (T.repGain.publicRequest[1] - T.repGain.publicRequest[0])), lifeBase: 120 };
    return q;
  }

  function priceOf(it, inst) {
    var d = items[it]; if (!d) return 0;
    if (d.byp) { var g = inst && inst.grade || 1; return (d.rare ? [0, 6, 20, 80, 300, 900] : [0, 1, 3, 8, 25, 80])[g]; }
    return d.price || 0;
  }
  // two piles of one thing go together unless something tells them apart: made from scrap, stolen, or its trail wiped
  var TAGS = ['recycled', 'hot', 'clean'];
  function alike(a, b) { return TAGS.every(function (k) { return !a[k] === !(b && b[k]); }); }
  return { items: items, TAGS: TAGS, alike: alike, recipes: recipes, SHOPS: SHOPS, shopFor: shopFor, roleOf: roleOf, SPECIAL_QUESTS: SPECIAL_QUESTS, makeRequest: makeRequest,
    priceOf: priceOf, MAT_NAMES: MAT_NAMES };
})();
