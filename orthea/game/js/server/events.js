// World systems: gathering/collectible nodes & life activities, corpses (갈무리), village night raids (XIV-4),
// celestial events (eclipse / meteor / void night), only-one registry & rumours (VI-2), guardians (II/III-4),
// auction house, popularity, guards for wanted players, loans & housing tax, rumours and trial hints.
var O = globalThis.O || (globalThis.O = {});

O.worldEvents = (function () {
  var T = O.DATA.T, W = O.DATA.world, U = O.util, C = O.content;
  var subById = U.byId(W.subregions), regById = U.byId(W.regions), npcById = U.byId(W.npcs), jobById = U.byId(O.DATA.jobs.jobs);
  var subByName = {}; W.subregions.forEach(function (s) { subByName[s.name] = s; });
  var NODE_PROF = { herb: 'herbalism', tree: 'logging', ore: 'mining', fish: 'fishing', crystal: 'mining', ice: 'mining', cactus: 'herbalism', mushroom: 'herbalism',
    obsidian: 'mining', scrap: 'mining', bone: 'research', coral: 'herbalism', pearl: 'fishing', seaweed: 'herbalism', cloud: 'herbalism', windcrystal: 'mining',
    voidshard: 'mining', shell: 'fishing', stone: 'mining' };
  var NODE_LABEL = { herb: '약초 채집', tree: '벌목', ore: '채광', fish: '낚시', crystal: '수정 채굴', ice: '빙결정 채굴', cactus: '수액 채취', mushroom: '버섯 채집',
    obsidian: '흑요석 채굴', scrap: '잔해 수집', bone: '유골 발굴', coral: '산호 채집', pearl: '진주 채취', seaweed: '해초 채집', cloud: '구름 솜 채집', windcrystal: '바람 결정 채굴',
    voidshard: '공허 파편 채굴', shell: '조개 채집', stone: '석재 가공', fossil: '화석 발굴', rune: '룬 석판 회수', relic: '고대 유적 조사', score: '고대 악보', clue: '아페이론 단서',
    memory: '기억의 결정', shadow: '그림자 이상 현상', anomaly: '공간 붕괴', scenic: '절경 스케치', docs: '서고 열람', stage: '무대 (연주·춤·공연)', telescope: '천체 관측',
    debris: '잔해 청소', spiritherb: '정령광 약초', fairy: '숲의 길잡이 요정', glowcoral: '발광 산호·심해 촉매', frozen: '결빙 히든 구역', chest: '잠긴 보물상자', runechest: '룬 결계 암호 상자', penitent: '속죄를 원하는 무법자 (중재)', fire: '화재 구조', acro: '곡예 이동', sapling: '묘목 복원', tradegoods: '무역품 거래', gamble: '도박판 (화투)', farmplot: '농경지',
    livestock: '가축 (사육·유도)', livestock_wild: '비선공 야수', injured: '부상자 응급 처치', onlyone: '정체불명의 유물', blackstall: '은닉 암시장', guardian: '수호신', gate: '숨겨진 차원문', meteor: '운석 광맥', egg: '에테르온의 알' };
  var FORBIDDEN = { '실바니아 고대 성소': 'erdeon', '아페이론의 공허 구덩이': 'katabra', '파괴신의 제단': 'katabra', '뒤틀린 시공간의 틈새': 'katabra', '천공의 끝 (타락한 천상룡 둥지)': 'aerion', '아비스의 심장 (폭주한 마력핵)': 'thalassia' };
  var NPC_STARS = ['광장의 음유시인 엘라', '떠돌이 곡예단장 피오', '천족 가수 세레나', '심해의 노래꾼 마리스', '드워프 북잡이 브론'];

  function dayKey() { return Math.floor((Date.now() + O.time.offset) / T.time.dayMs); }

  function init(world) {
    var r = world.state.registry;
    T.onlyOne.forEach(function (o) { if (!r.onlyOne[o.id]) r.onlyOne[o.id] = { holder: null, respawnAt: 0, origin: (subByName[o.origin] || {}).id }; });
    world.state.raids = world.state.raids || {};
    world.state.pop = world.state.pop || {};
    NPC_STARS.forEach(function (n, i) { if (world.state.pop[n] == null) world.state.pop[n] = 40 + i * 25; });
    W.subregions.filter(function (s) { return s.kind === 'safe'; }).forEach(function (s, i) {
      if (!world.state.raids[s.id]) world.state.raids[s.id] = { next: Date.now() + (T.time.raidDays[0] + (i % 3)) * 86400000 * (0.3 + Math.random() * 0.7), security: 100 };
    });
  }

  // ---------------- nodes ----------------
  function onInstance(world, inst) {
    inst.nodeCd = {};
    inst.corpses = [];
    inst.extraNodes = [];
    var reg = world.state.registry;
    T.onlyOne.forEach(function (o) {
      var e = reg.onlyOne[o.id];
      if (e.origin === inst.id && !e.holder && Date.now() >= (e.respawnAt || 0)) {
        var map = inst.map, x = map.w * 0.8;
        inst.extraNodes.push({ id: inst.id + ':oo', type: 'onlyone', oo: o.id, x: x, y: map.surfAt(x) });
      }
    });
    W.guardians.forEach(function (g) { if (g.home === inst.id) { var x = inst.map.w * 0.55; inst.extraNodes.push({ id: inst.id + ':gd', type: 'guardian', gd: g.id, x: x, y: inst.map.surfAt(x) }); } });
    if (inst.sub.kind === 'field' && Math.random() < 0.5) { var ix = inst.map.w * (0.2 + Math.random() * 0.6); inst.extraNodes.push({ id: inst.id + ':inj', type: 'injured', x: ix, y: inst.map.surfAt(ix) }); }
    O.civic.onInstance(world, inst);
    if (inst.sub.kind === 'prison') O.breakout.begin(inst);
    // locked chests: dungeons & bosses always, fields sometimes; ancient ruins carry rune-sealed cipher chests
    if (/dungeon|boss/.test(inst.sub.kind) || (inst.sub.kind === 'field' && Math.random() < 0.15)) {
      var cx = inst.map.w * (0.55 + Math.random() * 0.3), rune = /유적|고대|렐리아|아틀란|룬/.test(inst.sub.name);
      inst.extraNodes.push({ id: inst.id + ':chest', type: rune ? 'runechest' : 'chest', x: cx, y: inst.map.surfAt(cx) });
    }
  }
  function allNodes(inst) { return inst.map.nodes.concat(inst.extraNodes || [], inst.corpses || []); }
  function nodeState(world, inst) {
    var now = Date.now();
    return allNodes(inst).map(function (n) { return { id: n.id, type: n.type, x: n.x, y: n.y, label: O.breakout.label(n) || NODE_LABEL[n.type] || n.type, ready: !(inst.nodeCd[n.id] > now), oo: n.oo, gd: n.gd }; });
  }
  function pushNodes(world, inst) {
    var ns = nodeState(world, inst);
    for (var id in inst.avatars) if (!inst.avatars[id].companion) world.send(id, { t: 'nodes', list: ns });
  }
  // 에테르온의 알: lies in one sea map on some days. Touching it is enough: no choice is offered, and the same egg is gone for everyone else
  function eggTick(world, inst) {
    var day = dayKey(), reg = world.state.registry, n = inst.egg, id, av, ch;
    if (inst.eggDay !== day) {
      inst.eggDay = day; if (n) dropNode(world, inst, n); n = inst.egg = null;
      if (O.dragon.nest(day) !== inst.id || reg.egg === day) return;
      var x = inst.map.w * (0.15 + U.hash('egg@' + day) % 700 / 1000); inst.egg = n = { id: inst.id + ':egg', type: 'egg', x: x, y: inst.map.surfAt(x) };
      inst.extraNodes.push(n); pushNodes(world, inst);
    }
    if (n) for (id in inst.avatars) {
      av = inst.avatars[id]; ch = !av.companion && !av.dead && world.state.chars[id];
      if (ch && Math.abs(av.x - n.x) < 0.9 && Math.abs(av.y - n.y) < 1.5 && touchEgg(world, ch, inst, n)) return;
    }
  }
  function dropNode(world, inst, n) { inst.extraNodes = inst.extraNodes.filter(function (x) { return x !== n; }); pushNodes(world, inst); }
  function touchEgg(world, ch, inst, n) {
    if (ch.job === O.dragon.JOB) return false;
    world.state.registry.egg = dayKey(); inst.egg = null; dropNode(world, inst, n);
    ch.unlocked[O.dragon.JOB] = 1;
    O.handlers._switchJob.call(world, ch, O.dragon.JOB, 'egg');
    inst.emit({ t: 'fx', k: 'hatch', x: n.x, y: n.y, id: ch.id });
    world.toast(ch.id, '알이 깨지고 새끼 용이 눈을 떴다. 에테르온이 당신을 주인으로 택했다!', 'rare');
    world.broadcast({ t: 'msg', text: '탈라시아의 심해에서 ' + ch.name + '이(가) 에테르온의 알을 깨웠다!', kind: 'rumor' });
    return true;
  }
  function addCorpse(world, inst, m) {
    inst.corpses.push({ id: m.id + ':c', type: 'corpse', x: m.x, y: m.y, name: m.name, grade: m.grade, until: Date.now() + 9000, eco: m.eco });
    pushNodes(world, inst);
  }
  function grade(sub) { return Math.max(1, Math.min(5, (sub.depth || 1) + (sub.grade >= 3 ? 1 : 0))); }

  function interactNode(world, ch, av, m) {
    var inst = world.instances[ch.sub]; if (!inst) return;
    var n = allNodes(inst).find(function (x) { return x.id === m.id; });
    if (!n || Math.abs(av.x - n.x) > 2.5 || Math.abs(av.y - n.y) > 3) return;
    if (n.type.indexOf('gaol') === 0) return O.breakout.node(world, ch, av, inst, n);
    var now = Date.now(), sub = inst.sub, g = grade(sub);
    if (inst.nodeCd[n.id] > now && !/onlyone|guardian|stage|docs|telescope|gamble|tradegoods|farmplot|livestock/.test(n.type)) return world.toast(ch.id, '아직 다시 채집할 수 없다.', 'bad');
    var endCost = 6;
    function spend() { if (av.end < endCost) { world.toast(ch.id, '지구력이 부족하다.', 'bad'); return false; } av.end -= endCost; return true; }
    function cd(sec) { inst.nodeCd[n.id] = now + sec * 1000; pushNodes(world, inst); }
    var st = O.derive.sheet(ch);
    if (n.type === 'corpse') { // 갈무리
      if (!spend()) return;
      var hideId = n.grade >= 2 ? 'mat_scale' : 'mat_hide';
      world.give(ch, hideId, 1 + (ch.job === 'tanner' ? 1 : 0));
      world.addCounter(ch, 'skin', 1);
      world.lifeAction(ch, { base: 30, grade: n.grade, prof: 'skinning', why: '갈무리' });
      O.prog.addAS(ch, 'T10', 'partBreak', inst.time);
      inst.corpses = inst.corpses.filter(function (c) { return c !== n; });
      pushNodes(world, inst); world.checkDiscovery(ch); return;
    }
    if (NODE_PROF[n.type]) {
      if (!spend()) return;
      var prof = NODE_PROF[n.type];
      var qty = 1 + (Math.random() < (st.life.yield || 0) / 100 ? 1 : 0) + (world.clock.season === 'autumn' && /herb|tree/.test(n.type) ? (Math.random() < 0.3 ? 1 : 0) : 0);
      var yq = qty * O.regionTime.yieldMul(sub, world.clock, n.type); qty = Math.floor(yq) + (Math.random() < yq % 1 ? 1 : 0); // XIV 영역별 시간 보정 (확률 반올림)
      var gg = Math.min(5, g + (Math.random() < 0.08 + (st.life.rare || 0) / 100 ? 1 : 0));
      var item = n.type === 'scrap' ? 'mat_automaton_scrap' : 'mat_' + n.type + '_' + gg;
      world.give(ch, item, qty);
      if (n.type === 'scrap') { ch.collect.mat_automaton_scrap = (ch.collect.mat_automaton_scrap || 0) + qty; }
      if (n.type === 'stone') world.addCounter(ch, 'stonework', 1);
      world.addCounter(ch, 'gather:' + n.type, qty);
      if (sub.realm === 'katabra' && /ore|crystal|obsidian/.test(n.type)) world.addCounter(ch, 'devote:mole', 1);
      world.lifeAction(ch, { base: 40, grade: gg, prof: prof, pro: ch.job && /farmer|gardener|forester|jeweler/.test(ch.job), why: NODE_LABEL[n.type] });
      if (n.type === 'herb' || n.type === 'mushroom') world.addProf(ch, 'alchemy', 3, gg);
      world.send(ch.id, { t: 'loot', item: item, n: qty, grade: gg });
      cd(45 * O.regionTime.regrowMul(sub, world.clock, n.type));
      world.checkDiscovery(ch); return;
    }
    var flagDay = function (k) { var key = k + '@' + dayKey(); if (ch.flags[key]) return false; ch.flags[key] = 1; return true; };
    switch (n.type) {
      case 'egg': touchEgg(world, ch, inst, n); return;
      case 'fossil': if (!spend()) return; if (!flagDay(n.id)) return world.toast(ch.id, '오늘은 더 발굴할 화석이 없다.', 'info');
        ch.collect.col_fossil = (ch.collect.col_fossil || 0) + 1; world.lifeAction(ch, { base: 120, grade: g, prof: 'research', why: '화석 발굴' }); world.toast(ch.id, '화석을 발굴했다! (도감 ' + ch.collect.col_fossil + ')', 'good'); break;
      case 'rune': if (!spend()) return; if (!flagDay(n.id)) return world.toast(ch.id, '룬 석판은 하루에 하나만 챙길 수 있다.', 'info');
        ch.collect.col_rune_tablet = (ch.collect.col_rune_tablet || 0) + 1; world.lifeAction(ch, { base: 150, grade: g, prof: 'research', why: '룬 석판 회수' }); world.toast(ch.id, '낯선 룬 석판을 챙겼다. (모은 석판 ' + ch.collect.col_rune_tablet + ')', 'good'); break;
      case 'relic': if (!flagDay(n.id)) return world.toast(ch.id, '오늘 이 유적은 이미 조사했다.', 'info');
        world.addCounter(ch, 'schism_events', 1);
        if (sub.name === '고대 에테리움 유적') world.addCounter(ch, 'ruins_contrib', 1);
        if (sub.realm === 'thalassia') world.addCounter(ch, 'devote:turtle', 1);
        world.lifeAction(ch, { base: 300, grade: g, prof: 'research', why: '대붕괴 유적 사건 해결' });
        var scholar = W.npcs.find(function (x) { return x.sub === sub.id && /학술|연구|고고학/.test(x.type + x.title + x.name); }) || W.npcs.find(function (x) { return /고고학/.test(x.name + x.title); });
        if (scholar) world.repChange(ch, { npc: scholar.id }, 300 + Math.floor(Math.random() * 700), '유적 좌표 정보 제공');
        world.toast(ch.id, '대붕괴의 흔적을 읽어 냈다.', 'rare'); break;
      case 'score': if (world.countItem(ch, 'tool_lute') < 1) return world.toast(ch.id, '이 악보를 켜려면 류트가 필요하다.', 'bad');
        if (!flagDay(n.id)) return world.toast(ch.id, '이미 끝까지 켜 본 악보다.', 'info');
        ch.collect.col_score = (ch.collect.col_score || 0) + 1; world.lifeAction(ch, { base: 200, grade: g, prof: 'performance', why: '고대 악보 완주' }); break;
      case 'clue': if (!(world.clock.eclipse.active || FORBIDDEN[sub.name])) return world.toast(ch.id, '희미한 공허의 흔적… 월식 때만 읽을 수 있다.', 'info');
        if (!flagDay(n.id)) return; ch.collect.col_apeiron_clue = (ch.collect.col_apeiron_clue || 0) + 1; world.toast(ch.id, '절대공허 아페이론의 단서를 해독했다 (' + ch.collect.col_apeiron_clue + ')', 'rare');
        world.lifeAction(ch, { base: 600, grade: 5, prof: 'research', why: '아페이론 단서' }); break;
      case 'memory': if (!flagDay(n.id)) return; ch.collect.col_memory_crystal = (ch.collect.col_memory_crystal || 0) + 1; world.toast(ch.id, '기억의 결정을 흡수했다 (' + ch.collect.col_memory_crystal + ')', 'rare'); break;
      case 'shadow':
        if (!(world.clock.isNight || inst.map.cave)) return world.toast(ch.id, '그림자가 고요하다. 밤에 다시 오자.', 'info');
        ch.flags.shadow_anomaly = 1;
        if (!ch.collect.col_shadow_relic) { ch.collect.col_shadow_relic = 1; world.toast(ch.id, '그림자를 부리는 고대 유물을 손에 넣었다!', 'rare'); }
        else { ch.flags.shadow_awaken = 1; world.toast(ch.id, '어둠 속에서 유물이 깨어났다…', 'rare'); }
        break;
      case 'anomaly': ch.flags.space_collapse = 1; world.toast(ch.id, '공간이 무너진다! 몸이 일그러진다… 살아서 안전지대로 돌아가야 한다.', 'rare'); break;
      case 'scenic': if (world.countItem(ch, 'tool_sketch') < 1) return world.toast(ch.id, '스케치북이 필요하다.', 'bad');
        if (!flagDay(n.id)) return world.toast(ch.id, '오늘 이 절경은 이미 그렸다.', 'info');
        if (!spend()) return; world.addCounter(ch, 'sketch', 1); world.addCounter(ch, 'popularity', 1);
        if (world.clock.phase === 'dawn' || world.clock.phase === 'dusk') world.addCounter(ch, 'popularity', 1);
        world.lifeAction(ch, { base: 90, grade: g, prof: 'art', why: '절경 스케치' }); if (ch.job === 'painter') world.give(ch, 'art_painting', 1); break;
      case 'docs': if (!spend()) return; if ((ch.flags['docs@' + dayKey() + n.id] || 0) >= 5) return world.toast(ch.id, '오늘은 더 읽을 수 없다.', 'info');
        ch.flags['docs@' + dayKey() + n.id] = (ch.flags['docs@' + dayKey() + n.id] || 0) + 1;
        world.addCounter(ch, 'ancient_docs', 1); world.lifeAction(ch, { base: 50, grade: 2, prof: 'research', why: '고문서 열람' });
        if (ch.counters.ancient_docs % 10 === 0) world.addCounter(ch, 'books_read', 1);
        if (Math.random() < 0.15) { var sname = O.content.items.book_knowledge.name; world.give(ch, 'book_knowledge', 1); world.toast(ch.id, sname + '을(를) 빌렸다.', 'info'); }
        break;
      case 'telescope': if (!world.clock.isNight) return world.toast(ch.id, '별은 밤에만 볼 수 있다.', 'info');
        if (!flagDay(n.id + world.clock.phase + Math.floor(world.clock.minutesIntoDay / 10))) return world.toast(ch.id, '조금 뒤에 다시 보자.', 'info');
        world.addCounter(ch, 'night_observe', 1); world.addCounter(ch, 'devote:fox', 1);
        world.lifeAction(ch, { base: 100, grade: 2, prof: 'research', why: '천체 관측' });
        world.toast(ch.id, forecast(world), 'rumor'); break;
      case 'debris': if (!spend()) return; world.addCounter(ch, 'cleanup', 1); if (sub.realm === 'thalassia') world.addCounter(ch, 'devote:turtle', 1);
        world.lifeAction(ch, { base: 40, grade: g, why: '잔해 청소' }); if (Math.random() < 0.2) { var found = 1 + Math.floor(Math.random() * 5); ch.or += found; world.toast(ch.id, '잃어버렸던 ' + found + ' 오르를 되찾았다.', 'info'); } cd(30); break;
      case 'fire': if (!spend()) return; world.addCounter(ch, 'rescue', 1); world.addCounter(ch, 'devote:fox', sub.realm === 'aerion' ? 1 : 0);
        world.lifeAction(ch, { base: 120, grade: g, prof: 'firstaid', why: '재난 구조' }); world.toast(ch.id, '갇혀 있던 광부를 구했다!', 'good'); cd(120); break;
      case 'acro': var e = O.stats.effStats(ch.stats); if (e.DEX < 18) return world.toast(ch.id, '발을 헛디뎠다! 손재주가 더 필요하다.', 'bad');
        if (!spend()) return; if (!ch.flags['acro:' + n.id]) { ch.flags['acro:' + n.id] = 1; world.addCounter(ch, 'acrobat', 1); }
        world.lifeAction(ch, { base: 150, grade: g, why: '곡예 이동' }); world.toast(ch.id, '외줄을 무사히 건넜다!', 'good'); break;
      case 'sapling': if (!spend()) return; world.addCounter(ch, 'eco_restore', 1); world.addCounter(ch, 'devote:deer', 1);
        world.lifeAction(ch, { base: 80, grade: g, prof: 'logging', why: '묘목 복원' }); world.repChange(ch, { fac: 'forest_order' }, 60, '생태 보존'); cd(60); break;
      case 'injured': if (world.countItem(ch, 'con_bandage') < 1) return world.toast(ch.id, '붕대가 필요하다.', 'bad');
        world.take(ch, 'con_bandage', 1); world.addCounter(ch, 'firstaid', 1); O.prog.addAS(ch, 'T08', 'firstAid', inst.time);
        world.lifeAction(ch, { base: 100, grade: g, prof: 'firstaid', why: '응급 처치' });
        world.repChange(ch, { fac: regById[sub.region].faction }, 10 + Math.floor(Math.random() * 20), '부상자 치료');
        inst.extraNodes = inst.extraNodes.filter(function (x) { return x !== n; }); pushNodes(world, inst); break;
      case 'tradegoods': world.send(ch.id, { t: 'ui', kind: 'shop', npc: 'trade:' + sub.realm, items: [tradeItem(sub)].map(function (id) { return { id: id, name: C.items[id].name, price: C.priceOf(id), grade: 2 }; }), mult: 1, sellMult: 0.5, trade: true }); return;
      case 'gamble': return world.send(ch.id, { t: 'ui', kind: 'gamble' });
      case 'blackstall': return O.guards.shop(world, ch, n);
      case 'penitent': return O.civic.mediateNpc(world, ch, inst, n);
      case 'chest': case 'runechest': return openChest(world, ch, inst, n, av, st, null);
      case 'spiritherb': case 'glowcoral': { // night-only gathering (Sylvania spirit light / Thalassia glow period)
        if (!spend()) return;
        var kind = n.type === 'spiritherb' ? 'herb' : 'coral', g2 = Math.min(5, 4 + (Math.random() < 0.2 + (st.life.rare || 0) / 100 ? 1 : 0));
        world.give(ch, 'mat_' + kind + '_' + g2, 1);
        world.lifeAction(ch, { base: 90, grade: g2, prof: NODE_PROF[kind] || 'harvest', why: NODE_LABEL[n.type] });
        if (kind === 'herb') world.addProf(ch, 'alchemy', 4, g2);
        world.send(ch.id, { t: 'loot', item: 'mat_' + kind + '_' + g2, n: 1, grade: g2 });
        cd(120); world.checkDiscovery(ch); return;
      }
      case 'fairy': if (!flagDay(n.id)) return world.toast(ch.id, '요정은 오늘 이미 길을 알려 주었다.', 'info');
        reveal(world, ch, inst); ch.buffs.push({ key: 'moveSpd', v: 10, until: now + 600000, src: 'fairy' }); world.refresh(ch);
        O.prog.addAS(ch, 'T07', 'fairy', inst.time); world.addCounter(ch, 'pioneer', 1);
        world.toast(ch.id, '숲의 길잡이 요정이 숨겨진 길과 약초를 비춰 준다. (이동 속도 +10%, 10분)', 'rare'); break;
      case 'frozen': if (!flagDay(n.id)) return world.toast(ch.id, '오늘은 얼음 아래 더 볼 것이 없다.', 'info');
        if (!spend()) return;
        world.addCounter(ch, 'pioneer', 1); world.give(ch, 'mat_ice_4', 2); if (Math.random() < 0.3) world.give(ch, 'mat_ice_5', 1);
        if (Math.random() < 0.35) { ch.collect.col_fossil = (ch.collect.col_fossil || 0) + 1; world.toast(ch.id, '얼음 속에 갇힌 고대 화석을 발견했다! (도감 ' + ch.collect.col_fossil + ')', 'rare'); }
        world.lifeAction(ch, { base: 260, grade: 3, prof: 'research', why: '결빙 히든 구역 탐사' });
        world.toast(ch.id, '겨울에만 열리는 얼음 위의 숨은 땅을 둘러보았다.', 'good'); world.checkDiscovery(ch); break;
      case 'farmplot': return farm(world, ch, inst, n);
      case 'livestock': case 'livestock_wild': return livestock(world, ch, inst, n);
      case 'stage': return world.send(ch.id, { t: 'ui', kind: 'stage' });
      case 'onlyone': return claimOnlyOne(world, ch, inst, n);
      case 'guardian': return guardianTalk(world, ch, n);
      case 'gate': if (!flagDay(n.id)) return; ch.collect.col_apeiron_clue = (ch.collect.col_apeiron_clue || 0) + 1; world.addCounter(ch, 'pioneer', 1);
        world.give(ch, 'mat_voidshard_' + Math.min(5, g + 1), 2); world.toast(ch.id, '숨겨진 차원문 너머에서 아페이론의 단서를 얻었다!', 'rare'); break;
      case 'meteor': if (!spend()) return; world.give(ch, 'mat_meteor', 1); world.lifeAction(ch, { base: 400, grade: 5, prof: 'mining', why: '운석 광맥' });
        inst.extraNodes = inst.extraNodes.filter(function (x) { return x !== n; }); pushNodes(world, inst); break;
    }
    world.checkDiscovery(ch); world.pushChar(ch);
  }
  function tradeItem(sub) { return 'trade_' + sub.realm; }
  function farm(world, ch, inst, n) {
    ch.farm = ch.farm || {};
    var p = ch.farm[n.id], now = Date.now();
    if (!p) {
      if (world.countItem(ch, 'con_seed') < 1) return world.toast(ch.id, '작물 씨앗이 필요하다. 잡화점에서 판다.', 'bad');
      world.take(ch, 'con_seed', 1);
      var growMin = world.clock.season === 'spring' ? 2.4 : world.clock.season === 'winter' ? 4.5 : 3; // XIV: spring growth bonus
      if (ch.job === 'farmer') growMin *= 0.7;
      ch.farm[n.id] = { at: now, ready: now + growMin * 60000 };
      world.addProf(ch, 'farming', T.profGain.lifeGather, 1);
      world.toast(ch.id, '씨앗을 심었다. (약 ' + growMin.toFixed(1) + '분 후 수확)', 'info');
    } else if (now >= p.ready) {
      var rare = Math.random() < 0.06 + (ch.job === 'farmer' ? 0.1 : 0);
      var n2 = 2 + (world.clock.season === 'autumn' ? 1 : 0);
      world.give(ch, 'mat_crop', n2); if (rare) world.give(ch, 'mat_crop_rare', 1);
      world.addCounter(ch, 'harvest', 1);
      world.lifeAction(ch, { base: 60, grade: 1, prof: 'harvest', pro: ch.job === 'farmer', qual: rare ? 'great' : 'success', why: '수확' });
      var npc = W.npcs.find(function (x) { return x.sub === inst.id && /농장주|농부/.test(x.title); });
      delete ch.farm[n.id];
      world.toast(ch.id, '수확! 작물 ×' + n2 + (rare ? ' + 최상급 작물' : ''), 'good');
    } else world.toast(ch.id, '아직 자라는 중이다. (' + Math.ceil((p.ready - now) / 1000) + '초)', 'info');
    world.checkDiscovery(ch); world.pushChar(ch);
  }
  function livestock(world, ch, inst, n) {
    var av = world.avatarOf(ch), touched = 'touched:' + n.id + '@' + dayKey();
    if (!ch.flags[touched]) {
      for (var f in ch.flags) if (f.indexOf('touched:' + n.id + '@') === 0) delete ch.flags[f]; // yesterday's mark for this beast, so flags don't pile up per day
      ch.flags[touched] = 1;
      world.addCounter(ch, 'touch_beast', 1);
      world.addProf(ch, 'husbandry', T.profGain.lifeGather, 1);
      O.prog.addAS(ch, 'T07', 'commune', inst.time);
      world.toast(ch.id, '온순한 생물과 교감했다.', 'info');
    } else if (n.type === 'livestock_wild') return world.toast(ch.id, '오늘은 이미 교감했다. 내일 다시 오자.', 'info'); // wild beasts have no herd to guide, and rewarding every press made 교감 endless
    else {
      if (av.end < 8) return world.toast(ch.id, '지구력이 부족하다.', 'bad');
      av.end -= 8;
      world.addCounter(ch, 'guide_livestock', 1);
      world.lifeAction(ch, { base: 50, grade: 1, prof: 'husbandry', pro: ch.job === 'shepherd', why: '가축 유도' });
      if (Math.random() < (ch.job === 'shepherd' ? 0.6 : 0.25)) world.give(ch, Math.random() < 0.5 ? 'mat_wool' : 'mat_milk', 1);
      world.toast(ch.id, '가축 무리를 유도했다.', 'info');
    }
    world.checkDiscovery(ch); world.pushChar(ch);
  }

  // ---------------- activities (stage, gamble, misc) ----------------
  function activity(world, ch, m) {
    var av = world.avatarOf(ch); if (!av || av.dead) return;
    var sub = subById[ch.sub], inst = world.instances[ch.sub];
    var audience = Object.keys(inst.avatars).length - 1 + W.npcs.filter(function (n) { return n.sub === sub.id; }).length;
    if (m.kind === 'perform') {
      if (world.countItem(ch, 'tool_lute') < 1) return world.toast(ch.id, '류트가 필요하다.', 'bad');
      if (av.end < 10) return world.toast(ch.id, '지구력이 모자라다.', 'bad'); av.end -= 10;
      if (audience < 1) return world.toast(ch.id, '듣는 사람이 없다. 빈 광장에서는 실력이 늘지 않는다.', 'info');
      world.addCounter(ch, 'perform', 1); world.addCounter(ch, 'popularity', 1 + Math.floor(audience / 3));
      if (!ch.flags['tour:' + sub.realm] && sub.kind === 'safe') { ch.flags['tour:' + sub.realm] = 1; ch.counters.tour_realms = Object.keys(ch.flags).filter(function (k) { return k.indexOf('tour:') === 0; }).length; }
      world.lifeAction(ch, { base: 70, grade: Math.max(1, sub.depth), prof: 'performance', pro: ch.job === 'bard' || ch.job === 'music_master', why: '연주' });
      inst.alliesNear(av, 10).forEach(function (a) { a.buffs.push({ key: 'mpRegen', v: 30, until: inst.time + 60, src: 'perform' }); a.buffs.push({ key: 'moveSpd', v: 5, until: inst.time + 60, src: 'perform' }); });
      var npcs = W.npcs.filter(function (n) { return n.sub === sub.id && /요식업자|여관|루나/.test(n.title + n.name); });
      npcs.forEach(function (n) { world.repChange(ch, { npc: n.id }, 40, '연주 공연'); });
      var tips = sub.kind === 'safe' ? Math.min(10, Math.ceil(audience / 2)) : 0; // 관중 팁 (바드 주점의 인기인 +20%)
      if (ch.job === 'bard') tips = Math.round(tips * 1.2);
      ch.or += tips;
      world.toast(ch.id, '연주했다. 들은 사람 ' + audience + '명' + (tips ? ', 팁 +' + tips + ' 오르' : ''), 'good');
    } else if (m.kind === 'dance') {
      if (av.end < 10) return world.toast(ch.id, '지구력이 모자라다.', 'bad'); av.end -= 10;
      world.addCounter(ch, 'dance', 1); world.addCounter(ch, 'popularity', 1);
      world.lifeAction(ch, { base: 60, grade: 1, prof: 'art', pro: ch.job === 'dancer', why: '광장 무도' });
      world.toast(ch.id, '화려한 몸짓으로 춤을 추었다!', 'good');
    } else if (m.kind === 'play') {
      if (!ch.job || !/playwright|archivist|bard/.test(ch.job)) return world.toast(ch.id, '희곡은 아르키비스트, 바드, 극작가만 쓸 수 있다.', 'bad');
      if (av.end < 30) return world.toast(ch.id, '지구력이 모자라다.', 'bad'); av.end -= 30;
      world.addCounter(ch, 'plays', 1); world.give(ch, 'script_play', 1);
      world.lifeAction(ch, { base: 300, grade: 3, prof: 'art', pro: true, why: '희곡 집필' }); world.toast(ch.id, '마을에서 들은 옛일로 희곡을 썼다.', 'good');
    } else if (m.kind === 'gamble') {
      var bet = Math.max(1, Math.min(ch.or, Math.floor(m.bet || 1)));
      if (bet <= 0 || ch.or < bet) return world.toast(ch.id, '판돈이 없다.', 'bad');
      var luk = O.stats.eff(ch.stats.LUK);
      var p = 0.42 + luk * 0.002;
      world.addCounter(ch, 'gamble', 1);
      var hands = ['광땡', '38광땡', '장땡', '구땡', '알리', '독사', '세륙', '끗', '망통'];
      var hand = hands[Math.floor(Math.random() * hands.length)];
      if (Math.random() < p) { ch.or += bet; ch.gambleStreak = (ch.gambleStreak || 0) + 1; ch.counters.gamble_streak = Math.max(ch.counters.gamble_streak || 0, ch.gambleStreak); world.toast(ch.id, '[' + hand + '] 승리! +' + bet + ' 오르 (연승 ' + ch.gambleStreak + ')', 'good'); }
      else { ch.or -= bet; ch.gambleStreak = 0; world.toast(ch.id, '[' + hand + '] 꽝… −' + bet + ' 오르', 'bad'); }
      if (sub.name === '아르카디움 지하시장') ch.flags['seen:red_hwatu'] = 1;
    } else if (m.kind === 'tour') {
    }
    world.checkDiscovery(ch); world.pushChar(ch);
  }
  function forecast(world) {
    var c = world.clock, h = function (w) { return w.active ? '진행 중' : (w.inMs / 3600000).toFixed(1) + '시간 후'; };
    return '[천체 예보] 월식 ' + h(c.eclipse) + ' · 유성우 ' + h(c.meteor) + ' · 공허의 밤 ' + h(c.voidNight);
  }

  // ---------------- only-one registry (VI-2) ----------------
  function claimOnlyOne(world, ch, inst, n) {
    var e = world.state.registry.onlyOne[n.oo];
    if (e.holder) return;
    e.holder = ch.id; e.since = Date.now();
    world.give(ch, 'oo_' + n.oo, 1);
    world.addCounter(ch, 'pioneer', 1);
    inst.extraNodes = inst.extraNodes.filter(function (x) { return x !== n; });
    pushNodes(world, inst);
    var o = T.onlyOne.find(function (x) { return x.id === n.oo; });
    world.toast(ch.id, '세상에 하나뿐인 「' + o.name + '」을(를) 찾아냈다! 봉인되어 있어 앱레이저의 감정이 필요하다.', 'rare');
    world.log(ch, '온리원 발견: ' + o.name);
    world.broadcast({ t: 'msg', text: '어딘가에서 온리원 유물이 깨어났다는 소문이 돈다…', kind: 'rumor' });
    world.checkDiscovery(ch);
  }
  function releaseOnlyOne(world, id) {
    var e = world.state.registry.onlyOne[id]; if (!e) return;
    var h = T.onlyOneRespawnHours;
    e.holder = null; e.respawnAt = Date.now() + (h[0] + Math.random() * (h[1] - h[0])) * 3600000;
    var inst = world.instances[e.origin]; if (inst) inst.extraNodes = inst.extraNodes.filter(function (x) { return x.oo !== id; });
  }
  function rumorLine(world, ch, npc) {
    var r = Math.random();
    var tavern = /요식업자|브로커|상인|여관|루나|단/.test(npc.title + npc.name);
    if (tavern && r < 0.5) {
      var held = T.onlyOne.filter(function (o) { return world.state.registry.onlyOne[o.id].holder; });
      if (held.length) {
        var o = held[Math.floor(Math.random() * held.length)], hc = world.state.chars[world.state.registry.onlyOne[o.id].holder];
        if (hc) return '"「' + o.name + '」을(를) 든 자가 ' + regById[subById[hc.sub].region].name + ' 어딘가에서 목격됐다더군."';
      }
    }
    var raid = world.state.raids[npc.sub];
    if (raid && raid.warned) return '"오늘 밤 습격이 있다는 경보가 울렸소! 마을 중심부로 대피하시오."';
    if (world.clock.omen) return '"' + O.time.seasonLine(world.clock) + ' 계절이 바뀌려나 보오."';
    if (r < 0.3 && world.clock.eclipse.inMs < 6 * 3600000 && !world.clock.eclipse.active) return '"점성술사들이 곧 달이 붉게 가려진다고 하더군."';
    return null;
  }
  function trialHint(world, ch, npc) {
    for (var jid in ch.phases) {
      if (ch.phases[jid] !== 2 || ch.unlocked[jid]) continue;
      var u = O.DATA.unlocks[jid];
      var lists = JSON.stringify(u.p3);
      if (lists.indexOf(npc.name) >= 0 || C.SPECIAL_QUESTS.some(function (q) { return q.npc === npc.name && lists.indexOf(q.id) >= 0; })) return '[?] 이 사람에게서 「' + jobById[jid].name + '」의 길에 대한 실마리를 느낀다.';
    }
    return null;
  }

  // ---------------- guardians ----------------
  var GUARD_RULE = { deer: { fac: 'forest_order', devote: ['eco_restore', 'devote:deer'], need: 25 }, mole: { fac: 'dwarmar_gov', devote: ['devote:mole', 'gather:ore'], need: 60 },
    fox: { fac: 'astraia_council', devote: ['devote:fox', 'rescue'], need: 25 }, turtle: { fac: 'neptunus_royal', devote: ['devote:turtle', 'cleanup'], need: 30 } };
  function checkGuardian(world, ch) {
    var reg = world.state.registry.guardians;
    W.guardians.forEach(function (g) {
      var rule = GUARD_RULE[g.id];
      var stage = O.rep.stageOf(O.rep.fac(ch, rule.fac));
      if (reg[g.id] === ch.id && stage < 1) { // revoked forever
        delete reg[g.id]; ch.guardianPower = null; ch.titles = ch.titles.filter(function (t) { return t !== g.title; });
        world.toast(ch.id, g.name + '이(가) 대리인 자격을 거두었다. 권능이 사라졌다.', 'bad');
      }
    });
  }
  function guardianTalk(world, ch, n) {
    var g = W.guardians.find(function (x) { return x.id === n.gd; }), rule = GUARD_RULE[g.id];
    var reg = world.state.registry.guardians;
    var stage = O.rep.stageOf(O.rep.fac(ch, rule.fac));
    var devotion = rule.devote.reduce(function (s, k) { return s + (ch.counters[k] || 0); }, 0);
    var lines = [g.look, '본질: ' + g.essence];
    if (reg[g.id] === ch.id) lines.push('당신은 「' + g.title + '」이다. 권능: ' + g.powerDesc);
    else if (reg[g.id]) lines.push('수호신은 이미 다른 이를 대리인으로 택했다. (서버 유일무이)');
    else if (stage >= 3 && devotion >= rule.need && !ch.guardianPower) {
      reg[g.id] = ch.id; ch.guardianPower = g.power; ch.titles.unshift(g.title);
      lines.push('수호신이 당신과 공명한다… 「' + g.title + '」 자격을 얻었다!');
      world.log(ch, '수호신 대리인: ' + g.title);
      world.broadcast({ t: 'msg', text: g.name + '이(가) 대리인을 선택했다는 소문이 대륙에 퍼졌다.', kind: 'rumor' });
      world.refresh(ch);
    } else lines.push('공명 조건: ' + W.factions.find(function (f) { return f.id === rule.fac; }).name + ' 평판 Stage 3 (현재 ' + stage + ') · 헌신 행동 ' + devotion + '/' + rule.need + ' (' + g.devotion + ')');
    world.send(ch.id, { t: 'dlg', npc: 'guardian:' + g.id, name: g.name, title: '대륙의 수호신 (Grade 5 우호적 몬스터)', lines: lines, opts: [{ id: 'bye', label: '물러난다' }] });
  }
  function usePower(world, ch) {
    if (!ch.guardianPower) return world.toast(ch.id, '수호신의 대리인이 아니다.', 'bad');
    var inst = world.instances[ch.sub], av = world.avatarOf(ch); if (!inst || !av) return;
    if ((ch.powerCdUntil || 0) > Date.now()) return world.toast(ch.id, Math.ceil((ch.powerCdUntil - Date.now()) / 1000) + '초 뒤에 권능을 다시 쓸 수 있다.', 'bad');
    var sub = inst.sub, now = inst.time, ok = true, last = inst.vo && inst.vo.at; // against the last boss every one of the four answers, wherever its home is
    if (ch.guardianPower === 'life') {
      if (!(av.combatUntil > now)) return world.toast(ch.id, '싸우는 중이거나 레이드에서만 깨어나는 권능이다.', 'bad');
      inst.alliesNear(av, 30).forEach(function (a) { a.hp = a.st.maxHP; a.status = {}; a.immuneUntil = now + 10; });
      inst.emit({ t: 'fx', k: 'power', x: av.x, y: av.y, p: 'life' });
    } else if (ch.guardianPower === 'tectonic') {
      var floor = regById[sub.region].num;
      if (!(sub.realm === 'katabra' && floor >= 12 || sub.kind === 'raid') && !last) return world.toast(ch.id, '지하 4층 아래나 레이드 보스 앞에서만 깨어나는 권능이다.', 'bad');
      inst.monsters.forEach(function (m) { if (!m.dead) { m.debuffs.push({ key: 'R', v: -1, until: now + 10 }); if (m.grade <= 2) O.physics.knock(m, 0, 0.1, 3); } });
      inst.emit({ t: 'fx', k: 'power', x: av.x, y: av.y, p: 'tectonic' });
    } else if (ch.guardianPower === 'sky') {
      if (sub.realm !== 'aerion' && !last && !inst.monsters.some(function (m) { return m.cls.flying && m.boss; })) return world.toast(ch.id, '하늘 위 전장이나 날아다니는 거대한 보스 앞에서만 깨어나는 권능이다.', 'bad');
      inst.monsters.forEach(function (m) { if (!m.dead && m.cls.flying) m.grounded = now + 12; });
      world.send(ch.id, { t: 'power', p: 'sky', dur: 20 });
      inst.emit({ t: 'fx', k: 'power', x: av.x, y: av.y, p: 'sky' });
    } else if (ch.guardianPower === 'abyss') {
      if (sub.realm !== 'thalassia' && !last) return world.toast(ch.id, '탈라시아 바다 밑에서만 깨어나는 권능이다.', 'bad');
      inst.alliesNear(av, 40).forEach(function (a) { a.envImmune = true; a.st.resist.pressure = 1; });
      inst.monsters.forEach(function (m) { m.cls = Object.assign({}, m.cls, { ranged: false }); });
      setTimeoutSafe(function () { inst.alliesNear(av, 999).forEach(function (a) { a.envImmune = false; }); }, 30000);
      inst.emit({ t: 'fx', k: 'power', x: av.x, y: av.y, p: 'abyss' });
    }
    if (last) inst.vo.envOff = true; // the field is itself again until the next phase
    if (ok) { ch.powerCdUntil = Date.now() + 180000; world.toast(ch.id, '수호신의 권능이 깨어났다!', 'rare'); }
  }
  function setTimeoutSafe(fn, ms) { if (typeof setTimeout !== 'undefined') setTimeout(fn, ms); }

  // ---------------- raids, events, guards ----------------
  function callGuards(world, ch) { // two of them, for this one person
    var inst = world.instances[ch.sub]; if (!inst || inst.sub.kind !== 'safe') return;
    var av = world.avatarOf(ch); if (!av || inst.monsters.some(function (m) { return m.guard === ch.id && !m.dead; })) return;
    O.guards.leave(inst, ch.id);
    var dir = av.x < inst.map.w / 2 ? 1 : -1, veiled = O.guards.has(av, 'broker.p2'); // out of the town, in view: people arrive at its edges
    for (var i = 0; i < 2; i++) {
      var x = av.x + dir * ((veiled ? 15 : 9) + i * 2), m = O.sim.spawnMonster(inst, { x: x, y: inst.map.surfAt(x), species: O.guards.KIND, grade: 2 }, { minion: true });
      if (!m) continue;
      m.name = '경비병'; m.guard = ch.id; m.threat[ch.id] = 100;
      if (veiled) m.sees = 9 * (O.prison.branded(ch) ? 1 + T.prison.brand.sight : 1); // 위장 신분: 15 m, 40 % less
      if (O.guards.has(av, 'master_prima_donna.p1')) m.holdUntil = inst.time + 4; // 절대적 카리스마
    }
  }
  function dropGuards(world, ch) { var inst = world.instances[ch.sub]; if (inst) inst.monsters = inst.monsters.filter(function (m) { return m.guard !== ch.id; }); } // it is settled
  function onEnter(world, ch, sub) {
    if (FORBIDDEN[sub.name] && !ch.flags['forbidden:' + FORBIDDEN[sub.name]]) {
      ch.flags['forbidden:' + FORBIDDEN[sub.name]] = 1;
      ch.counters.forbidden = Object.keys(ch.flags).filter(function (k) { return k.indexOf('forbidden:') === 0; }).length;
      world.toast(ch.id, '금기 구역에 발을 들였다…', 'rare');
    }
    if ((sub.name === '카르케스 수몰촌' || sub.name === '나그람 폐허') && world.clock.isNight) ch.flags.shadow_anomaly = 1;
  }
  function instanceTick(world, inst, dt) {
    var now = Date.now();
    inst.corpses = (inst.corpses || []).filter(function (c) { return c.until > now; });
    var clock = world.clock, sub = inst.sub;
    var hot = /volcano|inferno/.test(sub.theme), dark = inst.map.cave && clock.isNight || sub.theme === 'deep';
    var voidOn = clock.voidNight.active && sub.kind !== 'safe' && sub.kind !== 'prison';
    for (var id in inst.avatars) {
      var av = inst.avatars[id]; if (av.companion || av.dead) continue;
      var ch = world.state.chars[id];
      var sought = sub.kind === 'safe' && !av.mimic && O.rep.wantedIn(ch, regById[sub.region].faction); // on coming in, or on falling this low while here
      if (sought && !av.sought) {
        world.toast(id, O.guards.has(av, 'broker.p2') ? '현상수배 중! 위장 신분 덕에 경비병이 아직 알아보지 못했다. ' + (O.prison.branded(ch) ? 12 : 9) + 'm 안으로 다가가면 들킨다.'
          : '현상수배 중! 경비병이 당신을 노린다.' + (O.guards.has(av, 'master_prima_donna.p1') ? ' 당신의 카리스마에 눌려 4초 동안 머뭇거린다.' : ''), 'bad');
        callGuards(world, ch);
      }
      if (!sought && av.sought) dropGuards(world, ch);
      av.sought = sought;
      if (ch.equip.oo && ch.equip.oo.onlyOne === 'abyss_gauge') { // abyss gauge scales with pressure / heat / cold strength
        var es = (inst.envList || []).reduce(function (s, e) { return s + (/pressure|heat|cold/.test(e.type) ? e.level * e.mult : 0); }, 0);
        if (es !== (ch.envStrength || 0)) { ch.envStrength = es; world.refresh(ch); }
      }
      var up = O.dragon.next(ch);
      if (up) {
        O.dragon.grow(ch, up); world.refresh(ch);
        world.log(ch, '에테르온이 자랐다: ' + O.dragon.STAGE[up].name); world.toast(ch.id, '에테르온이 자랐다! ' + O.dragon.STAGE[up].name, 'good');
        inst.emit({ t: 'fx', k: 'evolve', x: av.x, y: av.y, id: ch.id, n: up });
      }
      if (hot) world.addCounter(ch, 'heat_survive', dt);
      if (dark) world.addCounter(ch, 'dark_survive', dt);
      if (inst.envList && inst.envList.length) world.addCounter(ch, 'env_survive', dt);
      if (inst.envList && inst.envList.length && ((ch.counters.env_survive || 0) % 300) < dt) O.prog.addAS(ch, 'T10', 'envSurvive', inst.time);
      if (voidOn) { // void erosion (XIV-5): HP drain; chaos-waker trigger when survived 60 s
        av.hp -= av.st.maxHP * 0.003 * dt * (ch.job === 'chaos_waker' ? 0 : 1);
        world.addCounter(ch, 'void_time', dt);
        if (ch.counters.void_time >= 60 && !ch.flags.void_survive && ch.counters.forbidden >= 4) { ch.flags.void_survive = 1; world.toast(ch.id, '공허 침식을 견뎌냈다…', 'rare'); world.checkDiscovery(ch); }
        if (av.hp <= 0) inst.killPlayer(av, null);
      }
      if (ch.flags.space_collapse && !ch.flags.glitch_return && sub.kind === 'safe') { ch.flags.glitch_return = 1; world.checkDiscovery(ch); }
      if (ch.counters.heat_survive && Math.floor(ch.counters.heat_survive) % 60 === 0 && hot) world.checkDiscovery(ch);
    }
    eggTick(world, inst);
    // meteor shower: meteor veins in Erdeon & Aerion fields during the night
    if (clock.meteor.active && (sub.realm === 'erdeon' || sub.realm === 'aerion') && sub.kind === 'field' && !inst.meteorDone) {
      inst.meteorDone = true;
      for (var k = 0; k < 3; k++) { var x = inst.map.w * (0.2 + Math.random() * 0.6); inst.extraNodes.push({ id: inst.id + ':met' + k, type: 'meteor', x: x, y: inst.map.surfAt(x) }); }
      pushNodes(world, inst);
    }
    if (!clock.meteor.active) inst.meteorDone = false;
    // lunar eclipse: hidden dimension gates
    if (clock.eclipse.active && !inst.gateOpen && sub.kind === 'field' && O.util.hash(inst.id + Math.floor(clock.eclipse.start)) % 6 === 0) {
      inst.gateOpen = true; var gx = inst.map.w * 0.5; inst.extraNodes.push({ id: inst.id + ':gate', type: 'gate', x: gx, y: inst.map.surfAt(gx) }); pushNodes(world, inst);
    }
    if (!clock.eclipse.active && inst.gateOpen) { inst.gateOpen = false; inst.extraNodes = inst.extraNodes.filter(function (n) { return n.type !== 'gate'; }); pushNodes(world, inst); }
    // void night mutants
    if (voidOn && !inst.voidSpawned && sub.monsters.length && sub.id !== O.apeiron.LAIR) {
      inst.voidSpawned = true;
      for (var v = 0; v < 3; v++) { var vx = inst.map.w * (0.2 + Math.random() * 0.6); var mm = O.sim.spawnMonster(inst, { x: vx, y: inst.map.surfAt(vx), species: sub.monsters[v % sub.monsters.length], grade: Math.min(5, (sub.grade || 1) + 1) }, { night: true, minion: true }); if (mm) mm.aggressive = true; }
    }
    if (!voidOn) inst.voidSpawned = false;
    var want = O.regionTime.timedNodes(sub, clock), key = want.join(',');
    if (inst.timedKey !== key) {
      inst.timedKey = key;
      inst.extraNodes = inst.extraNodes.filter(function (n) { return !n.timed; });
      want.forEach(function (t, k) { var tx = inst.map.w * (0.3 + 0.17 * k); inst.extraNodes.push({ id: inst.id + ':t' + k + t, type: t, x: tx, y: inst.map.surfAt(tx), timed: true }); });
      pushNodes(world, inst);
    }
    if (O.regionTime.rockfall(sub, clock) && Math.random() < dt / 25) rockfall(world, inst);
    if (sub.id === O.apeiron.LAIR) lair(world, inst, dt);
    raidTick(world, inst, dt);
    O.guards.tick(world, inst);
    if (inst.gaol) O.breakout.tick(world, inst, dt);
  }
  // the last boss rises before someone who has felled the boss of every other Grade 5 lair
  function lair(world, inst, dt) {
    if (inst.monsters.some(function (m) { return m.species === O.apeiron.ID; })) { inst.lairT = 0; return; }
    if ((inst.lairT = (inst.lairT || 0) + dt) < 3) return;
    var ids = Object.keys(inst.avatars).filter(function (id) { return !inst.avatars[id].companion; });
    if (ids.some(function (id) { return !O.apeiron.missing(world.state.chars[id]).length; })) {
      var m = O.sim.spawnMonster(inst, inst.map.spawns[0]);
      inst.emit({ t: 'fx', k: 'vphase', n: 0, x: m.x, y: m.y });
      return ids.forEach(function (id) { world.toast(id, '공허가 눈을 떴다. 절대공허 아페이론이 모습을 드러낸다!', 'rare'); });
    }
    ids.forEach(function (id) {
      if (inst.avatars[id].lairTold) return; inst.avatars[id].lairTold = 1; // once a visit
      var left = '아직 살아 있는 궁극 보스가 있는 곳: ' + O.apeiron.missing(world.state.chars[id]).map(function (s) { return subById[s].name; }).join(', ');
      world.toast(id, '구덩이는 고요하다. ' + left, 'rumor'); world.log(world.state.chars[id], '아페이론의 공허 구덩이는 비어 있었다. ' + left);
    });
  }
  // 지각 활성기: rocks fall a second after the warning; step aside or take 8% max HP
  function rockfall(world, inst) {
    var ids = Object.keys(inst.avatars).filter(function (k) { return !inst.avatars[k].companion && !inst.avatars[k].dead; });
    if (!ids.length) return;
    var a0 = inst.avatars[U.pick(Math.random, ids)], x = a0.x + (Math.random() - 0.5) * 2;
    inst.emit({ t: 'fx', k: 'mark', x: x, y: a0.y - 3, txt: '낙석!' });
    inst.later(1.0, function () {
      for (var k in inst.avatars) {
        var a = inst.avatars[k]; if (a.dead || Math.abs(a.x - x) > 1.5 || a.dodgeUntil > inst.time || a.invulnUntil > inst.time) continue;
        var d = Math.round(a.st.maxHP * 0.08); a.hp -= d;
        inst.emit({ t: 'hurt', id: a.id, v: d, x: a.x, y: a.y - 1.7, kb: 0, dir: 1, stun: 0.3 });
        if (a.hp <= 0) inst.killPlayer(a, null);
      }
      inst.emit({ t: 'fx', k: 'slam', x: x, y: a0.y, r: 1.5 });
    });
  }
  // locked chests (thief a2 함정·자물쇠 해체, runic decipherer a1 암호 상자, atlantis key opens everything)
  function openChest(world, ch, inst, n, av, st, how) {
    var now = Date.now(), rune = n.type === 'runechest', key = how === 'atlantis' || O.onlyone.on(av) === 'atlantis_key';
    if (rune && !key && ch.job !== 'runic_decipherer') return world.toast(ch.id, '고대 룬 결계가 걸린 상자다. 루닉 디사이퍼러나 아틀란티스의 태엽 열쇠가 있어야 열린다.', 'bad');
    var g = grade(inst.sub), picking = (ch.lockpickUntil || 0) > now;
    if (!rune && !key) {
      var chance = [0, 0.7, 0.55, 0.4, 0.25, 0.1][g] + (/thief/.test(ch.job || '') ? 0.2 : 0) + (picking ? 0.35 : 0) + (st.E.DEX || 0) / 400;
      if (Math.random() > chance) {
        var d = Math.round(av.st.maxHP * 0.08); av.hp -= d; inst.nodeCd[n.id] = now + 60000;
        inst.emit({ t: 'hurt', id: av.id, v: d, x: av.x, y: av.y - 1.7, kb: 0, dir: 1, stun: 0.4 });
        if (av.hp <= 0) inst.killPlayer(av, null);
        return world.toast(ch.id, '자물쇠를 풀지 못했다. 함정이 발동했다!', 'bad');
      }
    }
    var or = Math.round((30 + Math.random() * 120) * g), mat = (inst.map.nodes.find(function (x) { return NODE_PROF[x.type] && x.type !== 'scrap'; }) || { type: 'ore' }).type;
    ch.or += or; world.give(ch, 'mat_' + mat + '_' + Math.min(5, g + 1), 1 + Math.floor(Math.random() * 2));
    if (Math.random() < 0.1) world.give(ch, 'art_ring_' + g, 1);
    if (picking) world.give(ch, 'mat_automaton_scrap', 1 + Math.floor(Math.random() * 2)); // 함정 부품 회수
    world.addCounter(ch, 'chest_open', 1);
    inst.extraNodes = inst.extraNodes.filter(function (x) { return x !== n; }); pushNodes(world, inst);
    world.toast(ch.id, (rune ? '룬 결계를 해제했다! ' : '보물상자를 열었다! ') + '+' + or + ' 오르', 'rare'); world.pushChar(ch);
    return true;
  }
  function openLocked(world, ch, inst) {
    var av = inst.avatars[ch.id], st = O.derive.sheet(ch), n = 0;
    allNodes(inst).filter(function (x) { return x.type === 'chest' || x.type === 'runechest'; }).forEach(function (x) { if (openChest(world, ch, inst, x, av, st, 'atlantis')) n++; });
    inst.secretOpenUntil = Date.now() + 60000; // 비밀 문 60초 개방
    world.pushChar(ch);
    return n;
  }
  function raidTick(world, inst, dt) {
    var sub = inst.sub; if (sub.kind !== 'safe') return;
    var rs = world.state.raids[sub.id]; if (!rs) return;
    var clock = world.clock, now = Date.now();
    var region = regById[sub.region];
    var grudge = 0; for (var k in inst.grudge) grudge += inst.grudge[k];
    var due = now >= rs.next || (grudge > 300 && now >= rs.next - 3 * 86400000) || (clock.eclipse.active && now >= rs.next - 2 * 86400000) || rs.security < 40;
    if (due && clock.phase === 'dusk' && !rs.warned) { rs.warned = true; world.broadcast({ t: 'msg', text: '[경보] ' + sub.name + '에 마을 경보종이 울린다! 오늘 밤 습격이 온다. 초보자는 마을 중심부로 대피하라.', kind: 'bad' }); }
    if (rs.warned && clock.phase === 'night' && !inst.raid) {
      var pool = sub.raid.slice();
      region.subregions.forEach(function (sid) { subById[sid].monsters.forEach(function (m) { if (subById[sid].grade <= 2) pool.push(m); }); });
      pool = pool.filter(function (id) { return !O.monsters.classify(O.monsters.byId[id].name).stationary; }); // whatever is rooted never gets to the wall
      inst.raid = { active: true, wave: 0, spawned: [], start: now, contributors: {}, hp: 1 };
      inst.raidPool = pool.length ? pool : [W.monsters[0].id];
      world.broadcast({ t: 'msg', text: '[습격] ' + sub.name + '에 야간 습격이 시작됐다!', kind: 'bad' });
    }
    if (inst.raid && inst.raid.active) {
      var R = inst.raid;
      var alive = inst.monsters.filter(function (m) { return m.raid && !m.dead; });
      if (!alive.length && R.wave < 3) {
        R.wave++;
        for (var i = 0; i < 6; i++) {
          var left = i % 2 === 0, x = left ? 4 + Math.random() * 3 : inst.map.w - 5 - Math.random() * 3;
          var m = O.sim.spawnMonster(inst, { x: x, y: inst.map.surfAt(x), species: inst.raidPool[i % inst.raidPool.length], grade: Math.min(2, Math.max(1, (sub.depth || 1))) }, { raid: true, night: true });
          if (m) { m.aggressive = true; m.raidLeft = left; R.hp = m.maxHp; }
        }
        O.guards.muster(inst);
        world.broadcast({ t: 'msg', text: sub.name + ' 습격 ' + R.wave + '파!', kind: 'bad' }, function (s) { var c = world.state.chars[s.charId]; return c && c.sub === sub.id; });
      }
      // raiders stop at the outer wall, where the guards stand; the centre is safe
      inst.monsters.forEach(function (m) {
        if (!m.raid) return;
        for (var did in m.dmgBy) R.contributors[(inst.avatars[did] || {}).owner || did] = 1; // also of one that fell at a single blow
        if (m.dead) return;
        var wallL = inst.map.w * 0.28, wallR = inst.map.w * 0.72;
        if (m.x > wallL && m.x < wallR) m.x = m.raidLeft ? wallL : wallR;
        if (!m.target) O.guards.lure(inst, m);
      });
      for (var aid in inst.avatars) { var a = inst.avatars[aid]; a.safeAura = a.x > inst.map.w * 0.3 && a.x < inst.map.w * 0.7; }
      if (R.wave >= 3 && !inst.monsters.some(function (m) { return m.raid && !m.dead; })) endRaid(world, inst, true);
      else if (clock.phase === 'dawn') endRaid(world, inst, false);
    }
  }
  function endRaid(world, inst, success) {
    var sub = inst.sub, rs = world.state.raids[sub.id], R = inst.raid;
    inst.raid = null; rs.warned = false; O.guards.leave(inst);
    rs.next = Date.now() + (T.time.raidDays[0] + Math.random() * (T.time.raidDays[1] - T.time.raidDays[0])) * 86400000;
    rs.security = success ? Math.min(100, rs.security + 30) : Math.max(0, rs.security - 30);
    for (var k in inst.grudge) inst.grudge[k] = Math.floor(inst.grudge[k] / 3);
    Object.keys(R.contributors).forEach(function (id) {
      var ch = world.state.chars[id]; if (!ch) return;
      if (success) {
        world.addCounter(ch, 'raid_defense', 1);
        world.repChange(ch, { fac: regById[sub.region].faction }, 100 + Math.floor(Math.random() * 400), '야간 습격 방어');
        world.give(ch, 'con_potion_hp2', 3); world.give(ch, 'con_meal', 2);
        world.toast(ch.id, '방어 성공! 방어 보급품을 받았다.', 'good');
      }
    });
    world.broadcast({ t: 'msg', text: sub.name + ' 야간 습격 ' + (success ? '방어 성공!' : '날이 밝아 습격대가 물러갔다.'), kind: success ? 'good' : 'info' });
    inst.monsters.forEach(function (m) { if (m.raid) { m.dead = true; m.respawnAt = Infinity; } });
  }

  // ---------------- global tick: loans, taxes, only-one respawn, market, popularity ----------------
  function tick(world, dt) {
    world.gTimer = (world.gTimer || 0) + dt;
    if (world.gTimer < 1) return;
    world.gTimer = 0;
    var now = Date.now(), reg = world.state.registry;
    for (var id in world.state.chars) {
      var ch = world.state.chars[id];
      var ran = (ch.buffs || []).length + (ch.resists || []).length, left = function (b) { return !b.until || b.until > now; }, tuned = ch.resonanceUntil && ch.resonanceUntil <= now;
      ch.buffs = (ch.buffs || []).filter(left); ch.resists = (ch.resists || []).filter(left); if (tuned) ch.resonanceUntil = 0;
      if ((tuned || ran > ch.buffs.length + ch.resists.length) && !(world.avatarOf(ch) || {}).dead) world.refresh(ch); // the sheet counts them in until it is made anew
      (ch.loans || []).slice().forEach(function (l) {
        if (now >= l.due) {
          var profit = Math.round(l.amount * l.rate); ch.bank += l.amount + profit; ch.loans.splice(ch.loans.indexOf(l), 1);
          if (ch.job && T.tradeK[ch.job]) world.addExp(ch, O.econ.tradeExp(ch.job, profit, 1.2, ch.level, 2), '투자 정산');
          world.toast(ch.id, '원정대가 돌아왔다. ' + profit + ' 오르를 벌어 은행에 넣었다.', 'good');
        }
      });
      if (ch.house && now > ch.house.taxDue) {
        var tax = Math.round(T.econ.houseTax * (ch.job === 'tycoon' ? 0.82 : 1));
        if (ch.bank >= tax) { ch.bank -= tax; ch.house.taxDue += T.econ.houseTaxDays * 86400000; world.toast(ch.id, '이번 주 집 세금 ' + tax + ' 오르가 은행에서 나갔다.', 'info'); }
        else { world.toast(ch.id, '세금을 내지 못해 집을 빼앗겼다!', 'bad'); world.log(ch, '세금을 내지 못해 집을 빼앗겼다.'); ch.house = null; }
      }
    }
    T.onlyOne.forEach(function (o) {
      var e = reg.onlyOne[o.id];
      if (e.holder && !world.state.chars[e.holder]) e.holder = null;
      if (!e.holder && e.respawnAt && now >= e.respawnAt) {
        e.respawnAt = 0;
        var inst = world.instances[e.origin];
        if (inst && !inst.extraNodes.some(function (n) { return n.oo === o.id; })) { var x = inst.map.w * 0.8; inst.extraNodes.push({ id: inst.id + ':oo', type: 'onlyone', oo: o.id, x: x, y: inst.map.surfAt(x) }); pushNodes(world, inst); }
      }
    });
    // NPC entertainers slowly gain popularity
    NPC_STARS.forEach(function (n) { world.state.pop[n] += Math.random() * 0.002; });
    marketTick(world, now);
  }
  function popRank(world, ch) {
    var mine = ch.counters.popularity || 0, rank = 1;
    for (var k in world.state.pop) if (world.state.pop[k] > mine) rank++;
    for (var id in world.state.chars) if (id !== ch.id && (world.state.chars[id].counters.popularity || 0) > mine) rank++;
    return rank;
  }

  // ---------------- auction house (5% ±2%) ----------------
  function auctionList(world) { return world.state.auction.slice(0, 80); }
  function auctionOp(world, ch, m) {
    var A = world.state.auction, now = Date.now();
    var fee = O.econ.auctionFee(world.state.marketStability == null ? 0.5 : world.state.marketStability);
    if (ch.job === 'auctioneer') fee *= 0.6;
    if (m.do === 'list') {
      var it = ch.inv[m.idx]; if (!it) return;
      var price = Math.max(1, Math.floor(m.price || 1));
      var n = Math.max(1, Math.min(it.n, m.n || it.n));
      var copy = U.clone(it); copy.n = n;
      it.n -= n; if (it.n <= 0) ch.inv.splice(m.idx, 1);
      A.unshift({ id: 'a' + (world.state.seq++), seller: ch.id, sellerName: ch.name, item: copy, price: price, until: now + 6 * 3600000, listed: now });
      world.toast(ch.id, C.items[copy.id].name + '을(를) 경매에 올렸다. (' + price + ' 오르)', 'info');
    }
    if (m.do === 'buy') {
      var lot = A.find(function (a) { return a.id === m.id; }); if (!lot) return;
      if (lot.seller === ch.id) return;
      if (ch.or < lot.price) return world.toast(ch.id, '오르가 모자라다.', 'bad');
      if (ch.inv.length >= ch.invMax) return world.toast(ch.id, '가방이 가득 찼다.', 'bad');
      ch.or -= lot.price; ch.inv.push(lot.item);
      A.splice(A.indexOf(lot), 1);
      settle(world, lot, ch.id, fee);
      world.addCounter(ch, 'trade_volume', lot.price);
    }
    if (m.do === 'cancel') {
      var mine = A.find(function (a) { return a.id === m.id && a.seller === ch.id; }); if (!mine) return;
      if (ch.inv.length >= ch.invMax) return; ch.inv.push(mine.item); A.splice(A.indexOf(mine), 1);
    }
    world.send(ch.id, { t: 'ui', kind: 'auction', list: auctionList(world), fee: fee });
    world.checkDiscovery(ch); world.pushChar(ch);
  }
  function settle(world, lot, buyerId, fee) {
    var seller = world.state.chars[lot.seller];
    var cut = Math.round(lot.price * fee);
    if (seller) {
      seller.bank += lot.price - cut; world.addCounter(seller, 'trade_volume', lot.price);
      world.toast(seller.id, C.items[lot.item.id].name + '이(가) 경매에서 팔렸다. 수수료 ' + cut + '을(를) 떼고 ' + (lot.price - cut) + ' 오르가 은행에 들어왔다.', 'good');
      if (seller.job === 'auctioneer' && buyerId !== seller.id) world.addExp(seller, O.econ.tradeExp('auctioneer', cut, 1, seller.level, 2), '경매 중개');
      world.checkDiscovery(seller);
    }
  }
  function marketTick(world, now) {
    var A = world.state.auction;
    world.mTimer = (world.mTimer || 0) + 1;
    if (world.mTimer % 30 !== 0) return;
    // NPC sellers restock
    if (A.filter(function (a) { return a.seller === 'npc'; }).length < 25) {
      var pool = Object.keys(C.items).filter(function (k) { var d = C.items[k]; return (d.cat === 'mat' && !d.byp && d.grade <= 4) || ((d.cat === 'wpn' || d.cat === 'shd') && d.grade <= 3) || d.cat === 'con' || (d.cat === 'art' && d.grade <= 3); });
      for (var i = 0; i < 4; i++) {
        var id = pool[Math.floor(Math.random() * pool.length)], d = C.items[id];
        var it = { id: id, n: d.stack ? 1 + Math.floor(Math.random() * 5) : 1, grade: d.grade };
        if (d.cat === 'wpn' || d.cat === 'shd') { it.wtype = d.wtype; it.maxDur = O.econ.maxDur(d.grade); it.dur = it.maxDur; it.great = Math.random() < 0.15; }
        A.push({ id: 'a' + (world.state.seq++), seller: 'npc', sellerName: U.pick(Math.random, ['상단 연합', '떠돌이 상인', '드워프 공방', '천족 상회', '심해 상점']), item: it,
          price: Math.max(1, Math.round(C.priceOf(id, it) * it.n * (1.1 + Math.random() * 0.6) * (it.great ? 1.8 : 1))), until: now + 8 * 3600000, listed: now });
      }
    }
    // NPC buyers take reasonably priced player listings
    A.slice().forEach(function (lot) {
      if (now > lot.until) { var s = world.state.chars[lot.seller]; if (s) { s.inv.length < s.invMax ? s.inv.push(lot.item) : null; world.toast(s.id, C.items[lot.item.id].name + '이(가) 경매에서 팔리지 않았다.', 'info'); } A.splice(A.indexOf(lot), 1); return; }
      if (lot.seller === 'npc' || now - lot.listed < 120000) return;
      var value = C.priceOf(lot.item.id, lot.item) * (lot.item.n || 1) * (lot.item.great ? 1.8 : 1) + (lot.item.onlyOne ? 20000 : 0);
      var ratio = lot.price / Math.max(1, value);
      if (Math.random() < Math.max(0, 0.25 - (ratio - 1) * 0.12)) { A.splice(A.indexOf(lot), 1); settle(world, lot, 'npc', O.econ.auctionFee(0.5)); }
    });
    world.state.marketStability = Math.max(0, Math.min(1, 0.5 + (A.length - 30) / 100));
  }

  // ---------------- misc ----------------
  function reveal(world, ch, inst) {
    var hidden = allNodes(inst).filter(function (n) { return /fossil|rune|relic|clue|memory|shadow|score|scenic|onlyone/.test(n.type); });
    world.send(ch.id, { t: 'reveal', list: hidden.map(function (n) { return { x: n.x, y: n.y, type: n.type }; }) });
    inst.monsters.forEach(function (m) { ch.codex[m.species] = ch.codex[m.species] || 0; });
  }
  function treasure(world, ch) {
    var or = 20 + Math.floor(Math.random() * 80);
    ch.or += or; world.give(ch, 'mat_crystal_' + (2 + Math.floor(Math.random() * 2)), 2);
    world.addCounter(ch, 'pioneer', 1);
    world.toast(ch.id, '보물지도의 비밀 장소를 찾았다! +' + or + ' 오르', 'rare');
  }
  return { init: init, onInstance: onInstance, nodeState: nodeState, interactNode: interactNode, addCorpse: addCorpse, activity: activity,
    releaseOnlyOne: releaseOnlyOne, rumorLine: rumorLine, trialHint: trialHint, checkGuardian: checkGuardian, usePower: usePower,
    callGuards: callGuards, dropGuards: dropGuards, dropNode: dropNode, onEnter: onEnter, instanceTick: instanceTick, tick: tick, popRank: popRank, auctionList: auctionList,
    auctionOp: auctionOp, reveal: reveal, openLocked: openLocked, openChest: openChest, treasure: treasure, NODE_LABEL: NODE_LABEL, pushNodes: pushNodes };
})();
