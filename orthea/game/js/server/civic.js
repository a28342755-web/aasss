// Civic actions behind four special-job unlocks (v2.61 공공·서비스 특수):
//   치안관 arrest  — wanted outlaws (Stage -3 players online; NPC 현상수배범 elites in fields) are taken in for a bounty
//   안내원 escort  — lead an adventurer 50+ levels below you to another safe village (NPC newbie offline, party online)
//   카운슬러 mediate — broker atonement for someone at Stage -2 or lower (penitent outlaw NPC offline, player online)
//   시장 elected   — stand in the town board's citizen vote once administrator/constable prof 50 and town Stage 3
var O = globalThis.O || (globalThis.O = {});

O.civic = (function () {
  var W = O.DATA.world, U = O.util;
  var subById = U.byId(W.subregions), regById = U.byId(W.regions), npcById = U.byId(W.npcs);
  var OUTLAW_SPECIES = ['m073', 'm339', 'm389']; // 늪지 도적단, 고개 도적단, 암시장 밀수꾼
  var ALIAS = ['검은 이빨 바르크', '도주한 밀수꾼 렌', '독사 카일라', '붉은 망토 하스', '탈옥수 그림', '외눈 약탈자 도르크', '가면 강도 세릴'];
  var NEWBIE = ['피오', '니아', '단', '루루', '하나', '토비', '미르'];
  var CAPTAIN = W.npcs.find(function (n) { return n.name === '성벽 경비대장'; });
  var FORESTER = W.npcs.find(function (n) { return n.name === '포레스터'; });
  var BROKER = W.npcs.find(function (n) { return O.content.shopFor(n) === 'black'; });
  var ELECTION_MS = 20 * 60000, TERM_MS = 7 * 86400000;

  function chars(world) { return world.state.chars; }
  function worstStage(ch) { return ch.jail && ch.jail.out ? -3 : O.rep.stageOf(O.rep.guilt(ch)); } // with those who keep the law; whoever runs from a prison is wanted
  function near(a, b, r) { return a && b && Math.abs(a.x - b.x) <= r && Math.abs(a.y - b.y) <= r + 1; }
  function bountyShare(ch) { return ch.job === 'constable' ? 1.5 : ch.job === 'bounty_hunter' || ch.job === 'manhunter' ? 1.3 : 1; } // 포상금 / 생포 전문가

  // ---------------- wanted outlaws ----------------
  function spawnWanted(world, inst) {
    if (inst.sub.kind !== 'field' || inst.monsters.some(function (m) { return m.wanted && !m.dead; })) return null;
    var x = inst.map.w * (0.35 + Math.random() * 0.5);
    var m = O.sim.spawnMonster(inst, { species: U.pick(Math.random, OUTLAW_SPECIES), x: x, y: inst.map.surfAt(x), grade: Math.min(5, Math.max(2, (inst.sub.grade || 1) + 1)) }, { minion: true });
    if (!m) return null;
    m.name = '현상수배범 ' + U.pick(Math.random, ALIAS); m.title = ''; m.aggressive = true;
    m.hp = m.maxHp = Math.round(m.maxHp * 1.5);
    m.wanted = { bounty: 500 + 50 * (m.grade - 1) * (inst.sub.depth || 1) }; // 현상금 기본 500 Or 이상
    for (var id in inst.avatars) if (!inst.avatars[id].companion) world.toast(id, m.name + ' 출몰! 현상금 ' + m.wanted.bounty + ' 오르', 'rumor');
    return m;
  }
  // poachers stalk Erdeon's forests; stopping them is the protector side of the 밀렵꾼 vs 보호관 conflict (forester unlock)
  function spawnPoacher(world, inst) {
    if (inst.sub.kind !== 'field' || inst.sub.realm !== 'erdeon' || !/forest/.test(inst.sub.theme)) return null;
    var x = inst.map.w * (0.3 + Math.random() * 0.5);
    var m = O.sim.spawnMonster(inst, { species: 'm339', x: x, y: inst.map.surfAt(x), grade: Math.max(1, inst.sub.grade || 1) }, { minion: true });
    if (m) { m.name = '밀렵꾼 ' + U.pick(Math.random, ['덫잡이', '가죽 사냥꾼', '벌목 도적']); m.poacher = true; m.aggressive = true; }
    return m;
  }
  // wild-beast slaughter: the poacher side (constable trust falls, black-market broker warms up)
  function onBeastKill(world, ch, m) {
    if (!ch || !m.cls.beast || m.grade !== 1 || m.raid || m.poacher) return;
    var key = 'poach@' + Math.floor(Date.now() / O.DATA.T.time.dayMs);
    ch.flags[key] = (ch.flags[key] || 0) + 1;
    if (ch.flags[key] <= 15) return; // 무분별한 사냥: 하루 15마리 초과부터
    if (CAPTAIN) world.repChange(ch, { npc: CAPTAIN.id }, -20, '무분별한 밀렵');
    if (BROKER) world.repChange(ch, { npc: BROKER.id }, 20, '밀렵 가죽 거래');
    if (ch.flags[key] === 16) world.toast(ch.id, '야생 생물을 너무 많이 사냥했다… 치안관들이 눈살을 찌푸리고, 암시장 브로커가 관심을 보인다.', 'rumor');
  }
  function onKill(world, ch, m, inst) {
    if (m.poacher && ch) {
      world.addCounter(ch, 'eco_restore', 1); world.addCounter(ch, 'devote:deer', 1);
      if (FORESTER) world.repChange(ch, { npc: FORESTER.id }, 100, '밀렵꾼 처단');
      world.toast(ch.id, m.name + ' 처단. 숲이 안도한다.', 'good'); world.checkDiscovery(ch);
    }
    if (m.wanted && ch) captured(world, ch, m.name, m.wanted.bounty, inst.sub.region);
  }
  function captured(world, ch, name, bounty, reg) { // one of the wanted is off the streets
    var pay = Math.round(bounty * bountyShare(ch));
    ch.or += pay;
    world.addCounter(ch, 'arrest', 1);
    world.state.security[reg] = Math.min(100, (world.state.security[reg] || 50) + 5); // 마을 치안 → 물가 안정
    if (CAPTAIN) world.repChange(ch, { npc: CAPTAIN.id }, 250, '현상수배범 검거');
    world.repChange(ch, { fac: regById[reg].faction }, 60, '치안 기여');
    world.toast(ch.id, name + ' 검거! 현상금 ' + pay + ' 오르', 'rare');
    world.log(ch, name + '을(를) 검거하고 현상금 ' + pay + ' 오르를 받았다.');
    world.checkDiscovery(ch); world.pushChar(ch);
  }
  // online: take a Stage -3 player in, once they are nearly down (3 s to break free). What follows is in server/prison.js
  function arrest(world, ch, targetId) {
    var t = chars(world)[targetId], inst = world.instances[ch.sub];
    if (!t || t === ch || t.sub !== ch.sub || !inst) return;
    var a = inst.avatars[ch.id], b = inst.avatars[t.id]; if (!a || !b || a.dead) return;
    if (!near(a, b, 2.5)) return world.toast(ch.id, '포박하기엔 너무 멀다.', 'bad');
    if (worstStage(t) > -3 || b.mimic) return world.toast(ch.id, t.name + '은(는) 현상수배범이 아니다.', 'bad');
    if (b.taken) return;
    if (b.hp > b.st.maxHP * O.DATA.T.prison.subdued) return world.toast(ch.id, t.name + '은(는) 아직 힘이 남았다. 체력이 10% 아래로 떨어져야 묶을 수 있다.', 'bad');
    world.pendingArrests = world.pendingArrests || [];
    if (world.pendingArrests.some(function (p) { return p.target === t.id; })) return;
    world.pendingArrests.push({ by: ch.id, target: t.id, at: Date.now() + 3000 });
    world.toast(t.id, ch.name + '이(가) 포박을 시도한다! 3초 안에 벗어나라!', 'bad');
    world.toast(ch.id, '포박 중… 3초간 붙어 있어야 한다.', 'info');
  }
  function resolveArrests(world, now) {
    world.pendingArrests = (world.pendingArrests || []).filter(function (p) {
      if (p.at > now) return true;
      var c = chars(world)[p.by], t = chars(world)[p.target]; if (!c || !t) return false;
      var inst = world.instances[c.sub], a = inst && inst.avatars[c.id], b = inst && inst.avatars[t.id];
      if (t.sub !== c.sub || !near(a, b, 4)) { world.toast(c.id, t.name + '이(가) 포박을 벗어났다.', 'bad'); world.toast(t.id, '포박을 뿌리쳤다!', 'good'); return false; }
      if (!b.dead) O.prison.capture(world, inst, b, c.id);
      return false;
    });
  }

  // ---------------- newbie escort ----------------
  function startEscort(world, ch, npc) {
    if (ch.escort) return world.toast(ch.id, '이미 ' + ch.escort.name + '을(를) 안내하는 중이다. (목적지: ' + subById[ch.escort.to].name + ')', 'info');
    if ((ch.companions || []).length >= 5) return world.toast(ch.id, '함께 다니는 동료가 다섯 명이라 초보자를 데려갈 수 없다.', 'bad');
    var here = subById[ch.sub];
    var dests = W.subregions.filter(function (s) { return s.kind === 'safe' && s.id !== here.id && s.realm === here.realm; });
    var to = dests[U.hash(ch.id + (ch.counters.escort || 0)) % dests.length];
    var fams = O.DATA.jobs.families.filter(function (f) { return f.kind === 'combat'; }), fam = U.pick(Math.random, fams);
    var job = O.DATA.jobs.jobs.find(function (j) { return j.family === fam.id && j.tier === 1; });
    var name = '초보 모험가 ' + U.pick(Math.random, NEWBIE);
    var cp = { id: ch.id + ':nb' + Date.now().toString(36), name: name, family: fam.id, job: job.id, level: Math.max(1, Math.min(40, ch.level - 50)), escort: true };
    ch.companions = ch.companions || []; ch.companions.push(cp);
    ch.escort = { name: name, cp: cp.id, to: to.id, npc: npc.id };
    var inst = world.instances[ch.sub]; if (inst) O.companions.place(world, inst, ch, cp);
    world.toast(ch.id, name + '을(를) ' + to.name + '까지 데려다 주자. 도중에 쓰러지면 실패한다.', 'good');
    world.refresh(ch);
  }
  function escortFailed(world, ch) {
    if (!ch.escort) return;
    world.toast(ch.id, ch.escort.name + '이(가) 쓰러져 마을로 돌아갔다… 안내에 실패했다.', 'bad');
    ch.companions = (ch.companions || []).filter(function (c) { return c.id !== ch.escort.cp; });
    var inst = world.instances[ch.sub]; if (inst) O.sim.removeAvatar(inst, ch.escort.cp);
    ch.escort = null; world.refresh(ch);
  }
  function onEnter(world, ch, sub) {
    if (sub.kind !== 'safe') return;
    var now = Date.now();
    if (ch.escort && ch.escort.to === sub.id) {
      var e = ch.escort; ch.escort = null;
      ch.companions = (ch.companions || []).filter(function (c) { return c.id !== e.cp; });
      var inst = world.instances[sub.id]; if (inst) O.sim.removeAvatar(inst, e.cp);
      completeEscort(world, ch, e.name, e.npc);
    }
    // online: party leader arriving with a member 50+ levels lower (both in this village)
    if (ch.party === ch.id) {
      ch.escortSeen = ch.escortSeen || {};
      for (var id in chars(world)) {
        var o = chars(world)[id];
        if (o === ch || o.party !== ch.id || o.sub !== sub.id || o.level > ch.level - 50 || !world.sessionOf(o.id)) continue;
        if ((ch.escortSeen[o.id] || {})[sub.id] > now - 3600000) continue;
        ch.escortSeen[o.id] = ch.escortSeen[o.id] || {}; ch.escortSeen[o.id][sub.id] = now;
        completeEscort(world, ch, o.name, null);
      }
    }
  }
  function completeEscort(world, ch, name, npcId) {
    world.addCounter(ch, 'escort', 1);
    world.give(ch, 'mentor_coin', 1);
    var guide = npcId ? npcById[npcId] : W.npcs.find(function (n) { return n.name === '초보자 길드 안내원'; });
    if (guide) world.repChange(ch, { npc: guide.id }, 120, '초보자 동행');
    world.lifeAction(ch, { base: 180, grade: 2, why: '초보자 안내' });
    world.toast(ch.id, name + '을(를) 무사히 데려다 주었다! 멘토 주화 +1', 'rare');
    world.log(ch, name + '의 동행 안내를 완수했다.');
    world.refresh(ch); world.checkDiscovery(ch);
  }

  // ---------------- atonement mediation ----------------
  function penitentNode(inst) {
    if (inst.sub.kind !== 'safe' || Math.random() > 0.45) return;
    var x = inst.map.w * (0.25 + Math.random() * 0.5);
    inst.extraNodes.push({ id: inst.id + ':pen', type: 'penitent', x: x, y: inst.map.surfAt(x) });
  }
  function mediateNpc(world, ch, inst, n) {
    var wil = ch.stats.WIL || 0;
    if (wil < 20) return world.toast(ch.id, '마음을 열게 하려면 정신력이 20은 되어야 한다.', 'bad');
    var chance = Math.min(0.95, 0.45 + (wil - 20) * 0.02);
    if (Math.random() > chance) { inst.nodeCd[n.id] = Date.now() + 60000; return world.toast(ch.id, '대화가 엇나갔다… 잠시 후 다시 설득해 보자.', 'bad'); }
    inst.extraNodes = inst.extraNodes.filter(function (x) { return x !== n; });
    world.addCounter(ch, 'mediate', 1);
    world.repChange(ch, { fac: regById[inst.sub.region].faction }, 40, '속죄 중재');
    ch.or += 15;
    world.lifeAction(ch, { base: 150, grade: 2, why: '속죄 중재' });
    world.toast(ch.id, '무법자의 속죄를 중재했다. 그는 벌금을 내고 마을 봉사를 약속했다. (+15 오르)', 'good');
    O.worldEvents.pushNodes(world, inst); world.checkDiscovery(ch);
  }
  function mediate(world, ch, targetId) {
    var t = chars(world)[targetId], inst = world.instances[ch.sub];
    if (!t || t === ch || t.sub !== ch.sub || !inst) return;
    if (!near(inst.avatars[ch.id], inst.avatars[t.id], 3)) return world.toast(ch.id, '대화하기엔 너무 멀다.', 'bad');
    if ((ch.stats.WIL || 0) < 20) return world.toast(ch.id, '중재하려면 정신력이 20은 되어야 한다.', 'bad');
    var brand = ch.job === 'counselor' && O.prison.branded(t);
    if (worstStage(t) > -2 && !brand) return world.toast(ch.id, t.name + '은(는) 속죄가 필요한 상태가 아니다.', 'bad');
    ch.mediated = ch.mediated || {};
    if (ch.mediated[t.id] > Date.now() - 86400000) return world.toast(ch.id, '오늘은 이미 ' + t.name + '의 속죄를 중재했다.', 'bad');
    ch.mediated[t.id] = Date.now();
    var f = O.rep.ensure(t).fac, boost = ch.job === 'counselor' ? 600 : 300; // 카운슬러: 평판 회복 가속
    for (var k in f) if (O.rep.stageOf(f[k]) <= -2) f[k] += boost;
    var fee = Math.min(t.or, 20); t.or -= fee; ch.or += fee;
    world.addCounter(ch, 'mediate', 1);
    world.toast(ch.id, t.name + '의 속죄를 중재했다. (+' + fee + ' 오르)', 'good');
    world.toast(t.id, ch.name + '의 중재로 적대 평판이 누그러졌다. (+' + boost + ')', 'good');
    if (brand) { t.brand -= (t.brand - Date.now()) / 2; world.toast(t.id, '카운슬러의 상담으로 전과자 낙인이 남을 시간이 절반으로 줄었다.', 'good'); }
    world.pushChar(ch); world.pushChar(t); world.checkDiscovery(ch);
  }

  // ---------------- mayoral election ----------------
  function boardInfo(world, ch) {
    var reg = subById[ch.sub].region, e = (world.state.elections || {})[reg], mayor = world.state.mayors[reg];
    var townStage = O.rep.stageOf(O.rep.fac(ch, regById[reg].faction));
    var canRun = O.prog.evalCond(ch, ['jobProf', ['administrator', 'constable'], 50], { clock: world.clock }) && townStage >= 3 && !e;
    return { region: regById[reg].name, canRun: canRun, townStage: townStage,
      election: e ? { name: e.name, endsIn: Math.max(0, e.end - Date.now()), votes: Object.keys(e.votes).length, mine: e.cand === ch.id, voted: !!e.votes[ch.id] } : null,
      mayor: mayor && mayor.until > Date.now() ? mayor.name : null, prison: O.prison.bylaw(world, ch),
      festival: !!(world.state.festivals && world.state.festivals[reg] && world.state.festivals[reg].until > Date.now()),
      canFestival: !!(mayor && mayor.id === ch.id && mayor.until > Date.now() && !(world.state.festivals && world.state.festivals[reg] && world.state.festivals[reg].until > Date.now())) };
  }
  function election(world, ch, m) {
    var reg = subById[ch.sub].region;
    world.state.elections = world.state.elections || {};
    var E = world.state.elections, info = boardInfo(world, ch);
    if (m.do === 'run') {
      if (!info.canRun) return world.toast(ch.id, '출마하려면 행정관이나 치안관 숙련 50이 필요하고, 이 마을의 영웅으로 불려야 한다.', 'bad');
      E[reg] = { cand: ch.id, name: ch.name, start: Date.now(), end: Date.now() + ELECTION_MS, votes: {} };
      world.broadcast({ t: 'msg', text: '[' + regById[reg].name + '] ' + ch.name + '이(가) 시장 선거에 출마했다! 마을 게시판에서 투표할 수 있다.', kind: 'rumor' });
    }
    if (m.do === 'vote' && E[reg] && E[reg].cand !== ch.id) { E[reg].votes[ch.id] = 1; world.toast(ch.id, E[reg].name + '에게 투표했다.', 'good'); }
    if (m.do === 'festival' && info.canFestival) { // 계절 축제: 1시간 상점가 -10% (가을 -20%)
      world.state.festivals = world.state.festivals || {};
      world.state.festivals[reg] = { until: Date.now() + 3600000, by: ch.id };
      world.addCounter(ch, 'festival', 1); world.addCounter(ch, 'popularity', 5);
      world.broadcast({ t: 'msg', text: '[' + regById[reg].name + '] ' + ch.name + ' 시장이 지역 축제를 열었다! 한 시간 동안 물건값이 싸진다.' + (world.clock.season === 'autumn' ? ' 가을 축제라 더 많이 깎아 준다!' : ''), kind: 'rare' });
    }
    if (m.do === 'prison') O.prison.ordain(world, ch, m);
    world.send(ch.id, { t: 'ui', kind: 'board', data: boardInfo(world, ch) });
  }
  function resolveElections(world, now) {
    var E = world.state.elections || {};
    Object.keys(E).forEach(function (reg) {
      var e = E[reg]; if (e.end > now) return;
      delete E[reg];
      var ch = chars(world)[e.cand]; if (!ch) return;
      // citizens vote by the candidate's standing with the town; player votes add on top
      var townStage = O.rep.stageOf(O.rep.fac(ch, regById[reg].faction));
      var share = 0.30 + 0.08 * Math.max(0, townStage - 2) + Math.min(0.15, (world.state.security[reg] || 50) / 500) + Math.random() * 0.15 + Object.keys(e.votes).length * 0.05;
      if (share >= 0.5) {
        world.state.mayors[reg] = { id: ch.id, name: ch.name, until: now + TERM_MS };
        ch.flags.elected = 1; ch.title = regById[reg].name + ' 시장';
        world.broadcast({ t: 'msg', text: '[' + regById[reg].name + '] ' + ch.name + ' 시장 당선! (득표율 ' + Math.round(Math.min(0.99, share) * 100) + '%)', kind: 'rare' });
        world.checkDiscovery(ch); world.pushChar(ch);
      } else world.toast(ch.id, '시장 선거에서 졌다. (득표율 ' + Math.round(share * 100) + '%) 평판과 치안을 더 쌓자.', 'bad');
    });
  }

  // ---------------- lifecycle ----------------
  function onInstance(world, inst) {
    penitentNode(inst);
    if (Math.random() < 0.25) spawnWanted(world, inst);
    if (Math.random() < 0.3) spawnPoacher(world, inst);
  }
  var acc = 0;
  function tick(world, dt) {
    var now = Date.now();
    resolveArrests(world, now);
    acc += dt; if (acc < 1) return; acc = 0;
    resolveElections(world, now);
    // NPC foot traffic in a tycoon's district also pays commerce tax (offline there are no other players to tax)
    // shortcut: flat 2 Or per resident NPC every 10 min (+25% during capital investment); upgrade with a real NPC economy sim
    if (now >= (world.state.tycoonFlowAt || 0)) {
      world.state.tycoonFlowAt = now + 600000; world.state.tycoonTax = world.state.tycoonTax || {};
      for (var k in chars(world)) {
        var t = chars(world)[k]; if (t.job !== 'tycoon' || !t.house) continue;
        var hs = subById[t.house.sub], boost = (world.state.prosper || {})[hs.region] > now ? 1.25 : 1;
        world.state.tycoonTax[t.id] = (world.state.tycoonTax[t.id] || 0) + Math.round(2 * W.npcs.filter(function (n) { return n.sub === hs.id; }).length * boost);
      }
    }
    // outlaws keep turning up in occupied fields (≈ one per 10 min per field)
    for (var id in world.instances) { var inst = world.instances[id]; if (inst.sub.kind === 'field' && Object.keys(inst.avatars).length && Math.random() < 1 / 600) spawnWanted(world, inst); }
  }
  return { broker: function () { return BROKER; }, captured: captured, onKill: onKill, onBeastKill: onBeastKill, spawnPoacher: spawnPoacher, arrest: arrest, mediate: mediate, mediateNpc: mediateNpc, startEscort: startEscort, escortFailed: escortFailed, onEnter: onEnter,
    election: election, boardInfo: boardInfo, onInstance: onInstance, tick: tick, spawnWanted: spawnWanted, worstStage: worstStage };
})();
