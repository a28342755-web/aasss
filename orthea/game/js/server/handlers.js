// Client operations. `this` is the World. Covers movement reports, actions, portals/transport, NPC dialogue,
// requests & special quests, shops (reputation pricing), crafting (instant fail/success/great), repair, bank,
// auction, housing, stats, equipment, consumables, job evolution/re-class/discovery, crimes, death, utilities.
var O = globalThis.O || (globalThis.O = {});

O.handlers = (function () {
  var T = O.DATA.T, W = O.DATA.world, U = O.util, C = O.content;
  var subById = U.byId(W.subregions), regById = U.byId(W.regions), npcById = U.byId(W.npcs), jobById = U.byId(O.DATA.jobs.jobs);
  var skillById = U.byId(O.DATA.skills), recById = U.byId(C.recipes), facById = U.byId(W.factions);
  var BLESSED = 86400000; // 안식의 가호 of an inn or a hotelier: for a real day the next death costs 5% less, once
  var H = {};
  function inv(ch, i) { return ch.inv[i]; }
  function near(av, x, y, r) { return av && Math.abs(av.x - x) <= (r || 3) && Math.abs(av.y - y) <= 3; }
  function npcStage(ch, npc) { return O.rep.stageOf(Math.max(O.rep.npc(ch, npc.id), O.rep.fac(ch, npc.faction))); }
  function outlawNpc(npc) { return npc.faction === 'black_market' || npc.faction === 'outlaw' || npc.faction === 'sky_exiles'; }
  function proJob(ch, jobs) { return ch.job && jobs.indexOf(ch.job) >= 0; }

  // ---------------- movement / action ----------------
  H.pos = function (ch, m) {
    var av = this.avatarOf(ch); if (!av || av.dead || m.s && m.s !== ch.sub) return; // s: where the page thinks it is. Its last words from the place just left do not count here
    if (av.heldUntil > this.instances[ch.sub].time && (Math.abs(m.x - av.x) > 3 || Math.abs(m.y - av.y) > 3)) return; // nor from the spot the server has just moved it away from
    var dx = Math.abs((m.x || 0) - av.x);
    if (dx < 6) this.addCounter(ch, 'travel_m', dx);
    av.x = m.x; av.y = m.y; av.vx = m.vx || 0; av.vy = m.vy || 0; av.facing = m.f || av.facing; av.onGround = !!m.g;
    if (m.gd !== undefined && !!m.gd !== av.guarding) O.sim.act(this.instances[ch.sub], ch.id, { type: m.gd ? 'guardOn' : 'guardOff' });
    av.resting = false;
    if (av.mimic && Math.abs(av.vx) > T.frames.moveSpeed * av.st.moveSpd * 1.1) O.guards.unveil(this, ch);
  };
  H.act = function (ch, m, s) {
    var inst = this.instances[ch.sub]; if (!inst) return;
    var r = O.sim.act(inst, ch.id, m.a);
    if (!r.ok && r.why) s.send({ t: 'msg', text: r.why, kind: 'bad', quiet: true });
    if (m.a.type === 'skill' && (r.ok || r.refused)) s.send({ t: 'cast', id: m.a.id, cd: r.cd || 0, cast: r.cast }); // refused: the page gives its cooldown back
    if (r.ok && /^(attack|skill|dodge)$/.test(m.a.type) && m.a.id !== 'mimic.a1') O.guards.unveil(this, ch);
    // III-3: killing livestock fixes the town at Stage -3 at once (domestic herds live in village farms/pastures, which count as town ground)
    if (r.ok && (m.a.type === 'attack' || m.a.type === 'skill') && inst.map.nodes.some(function (n) { return n.type === 'livestock'; })) {
      var av = inst.avatars[ch.id], now = Date.now(), reach = (av.st.range || 1.5) + 0.5;
      var lv = inst.map.nodes.find(function (n) { return n.type === 'livestock' && !(inst.nodeCd[n.id] > now) && (n.x - av.x) * av.facing >= -0.3 && Math.abs(n.x - av.x) <= reach && Math.abs(n.y - av.y) < 2; });
      if (lv && !O.guards.calm(this, ch)) {
        inst.nodeCd[lv.id] = now + 3600000; O.worldEvents.pushNodes(this, inst);
        this.addCounter(ch, 'livestock_kill', 1);
        H._crime.call(this, ch, 'crime', null);
        O.rep.change(ch, { fac: regById[inst.sub.region].faction }, 0, { fixStage: -3 });
        this.toast(ch.id, '마을의 가축을 해쳤다! 주민들이 이 일을 오래 기억할 것이다.', 'bad'); this.pushChar(ch);
      }
    }
  };
  H.fall = function (ch, m) {
    var av = this.avatarOf(ch); if (!av || av.dead) return;
    if ((av.fallImmuneUntil || 0) > this.instances[ch.sub].time) return; // 조니어 공중 캐치
    var env = av.envFx || {};
    var soft = 1 + ((av.st.mods.fallRes || 0) + O.combat.modSum(av, 'fallRes', this.instances[ch.sub].time)) / 100;
    var dmg = O.physics.fallDamage(m.dist, av.st.maxHP, (1 + (env.fall || 0)) * Math.max(0, soft));
    if (dmg > 0) { av.hp -= dmg; this.instances[ch.sub].emit({ t: 'hurt', id: av.id, v: dmg, x: av.x, y: av.y - 1.7, stun: T.frames.fallStun, fall: 1 }); if (av.hp <= 0) this.instances[ch.sub].killPlayer(av, null); }
  };
  H.hazard = function (ch) {
    var av = this.avatarOf(ch); if (!av || av.dead) return;
    var r = av.st.resist.heat || 0;
    var dmg = Math.round(av.st.maxHP * 0.04 * (1 - Math.min(0.9, r)));
    av.hp -= dmg; this.instances[ch.sub].emit({ t: 'hurt', id: av.id, v: dmg, x: av.x, y: av.y - 1.7, stun: 0.1 });
    if (av.hp <= 0) this.instances[ch.sub].killPlayer(av, null);
  };
  H.fellOut = function (ch) { // Aerion void: fall damage and back to the last island
    var av = this.avatarOf(ch); if (!av) return;
    if (ch.jail && ch.jail.at === ch.sub) return O.breakout.fell(this, ch, this.instances[ch.sub], av);
    if (O.onlyone.on(av) === 'aeolus_vane') { this.send(ch.id, { t: 'power', p: 'updraft' }); return this.toast(ch.id, '풍향계 창이 상승 기류를 일으켰다!', 'good'); }
    var dmg = Math.round(av.st.maxHP * 0.25 * (1 + ((av.envFx || {}).fall || 0)));
    av.hp -= dmg;
    var map = O.mapgen.build(ch.sub);
    this.send(ch.id, { t: 'tp', x: map.entry.x, y: map.entry.y });
    av.x = map.entry.x; av.y = map.entry.y;
    if (av.hp <= 0) this.instances[ch.sub].killPlayer(av, null);
  };
  H.portal = function (ch, m) {
    var av = this.avatarOf(ch); if (!av || av.dead) return;
    var map = O.mapgen.build(ch.sub), p = map.portals[m.idx];
    if (!p || !near(av, p.x, p.y, 2.5)) return;
    var no = O.breakout.gate(this, ch, this.instances[ch.sub], av, p); if (no) return this.toast(ch.id, no, 'bad');
    if (p.secret && !H._secretOk.call(this, ch, p)) return this.toast(ch.id, '비밀 통로가 막혀 있다. 이 고장의 신뢰를 얻거나, 보물지도나 카토그래퍼의 솜씨가 있어야 한다.', 'bad');
    if (p.transport) {
      var fee = p.fee;
      if (ch.job === 'postman') fee = Math.round(fee * 0.2);
      var st = O.derive.sheet(ch); fee = Math.round(fee * (1 + (st.life.travel || 0) / 100));
      if (ch.or < fee) return this.toast(ch.id, '운임 ' + fee + ' 오르가 모자라다.', 'bad');
      ch.or -= fee; O.breakout.rode(ch);
      this.toast(ch.id, p.label + ' 탑승 (−' + fee + ' 오르)', 'info');
    }
    var door = p.out === 'back' && O.mapgen.build(p.to).portals.filter(function (q) { return q.to === ch.sub; })[0]; // out of a prison one stands before its gate
    var side = door ? { gate: true, x: door.x, y: door.y - 0.01 } : p.side === 'gate' ? null : p.side;
    this.changeMap(ch, p.to, side);
  };
  // Stage 2 (신뢰) secret passages; a party member's custom treasure map opens the safe-zone shortcuts ("일부"),
  // cartographer a2 opens all for 15 s, the atlantis key opens this instance's secret doors for 60 s
  H._secretOk = function (ch, p) {
    var self = this, now = Date.now(), sub = subById[ch.sub], inst = this.instances[ch.sub];
    if (O.rep.stageOf(O.rep.fac(ch, regById[sub.region].faction)) >= 2) return true;
    if ((ch.shortcutPass || 0) > now || (inst && inst.secretOpenUntil > now)) return true;
    return !!p.back && Object.keys(this.state.chars).some(function (k) { var c = self.state.chars[k]; return (c === ch || (ch.party && c.party === ch.party && c.sub === ch.sub)) && self.countItem(c, 'map_treasure') > 0; });
  };
  H.respawn = function (ch) {
    var av = this.avatarOf(ch);
    if (av && !av.dead) return;
    this.leaveMap(ch.id);
    var st = O.derive.sheet(ch);
    ch.hp = st.maxHP; ch.mp = st.maxMP; ch.end = st.maxEND;
    this.enterMap(ch, ch.respawnSub || 'r1_2');
    if (O.rep.wantedIn(ch, regById[subById[ch.sub].region].faction)) { // or the guards would cut the same person down again and again
      this.avatarOf(ch).sought = true; this.toast(ch.id, '아직 현상수배 중이다. 경비병 눈에 띄기 전에 마을을 떠나자.', 'bad');
    }
  };
  H.teleport = function (ch, m) { // mage-family privilege (II: 순간이동은 마법사 계열 고유 특권)
    if (!ch.job || jobById[ch.job].family !== 'mage') return this.toast(ch.id, '순간이동은 마법사 계열만 쓸 수 있다.', 'bad');
    var dest = subById[m.to]; if (!dest || !ch.visited[m.to] || dest.kind !== 'safe') return this.toast(ch.id, '가 본 안전지대로만 갈 수 있다.', 'bad');
    var av = this.avatarOf(ch); if (!av || av.mp < 60) return this.toast(ch.id, 'MP가 60 있어야 한다.', 'bad');
    av.mp -= 60;
    this.changeMap(ch, m.to);
  };

  // ---------------- stats / items ----------------
  H.alloc = function (ch, m) { if (T.stats.indexOf(m.stat) < 0) return; var n = O.prog.allocStat(ch, m.stat, m.n || 1); if (n) { this.refresh(ch); this.checkDiscovery(ch); } };
  var SLOT_OF = { wpn: 'weapon', shd: 'offhand', art: 'art', fas: 'fashion', oo: 'oo' };
  H.equip = function (ch, m) {
    var it = inv(ch, m.idx); if (!it) return;
    var d = C.items[it.id]; var slot = SLOT_OF[d.cat]; if (!slot) return;
    if (d.onlyOne === 'red_hwatu' && ch.job !== 'gambler') return this.toast(ch.id, '붉은 화투는 갬블러만 쓸 수 있다.', 'bad');
    if (slot === 'art') slot = !ch.equip.art1 ? 'art1' : !ch.equip.art2 ? 'art2' : !ch.equip.art3 ? 'art3' : 'art1';
    if (slot === 'offhand' && m.main) slot = 'weapon';
    var old = ch.equip[slot];
    ch.equip[slot] = it; ch.inv.splice(m.idx, 1);
    if (old) ch.inv.push(old);
    if (d.cat === 'oo') { ch.flags['seen:' + d.onlyOne] = 1; }
    this.refresh(ch);
  };
  H.unequip = function (ch, m) {
    var it = Object.prototype.hasOwnProperty.call(ch.equip, m.slot) && ch.equip[m.slot]; if (!it) return;
    if (ch.inv.length >= ch.invMax) return this.toast(ch.id, '가방이 가득 찼다.', 'bad');
    ch.inv.push(it); delete ch.equip[m.slot]; this.refresh(ch);
  };
  H.discard = function (ch, m) { var it = inv(ch, m.idx); if (!it) return; if (it.onlyOne) return this.toast(ch.id, '온리원은 버릴 수 없다.', 'bad'); it.n -= m.n || it.n; if (it.n <= 0) ch.inv.splice(m.idx, 1); this.pushChar(ch); };
  H.hotbar = function (ch, m) { ch.hotbar = (m.slots || []).slice(0, 12); this.pushChar(ch); };
  H.use = function (ch, m) {
    var it = inv(ch, m.idx); if (!it) return;
    var d = C.items[it.id]; if (!d || !d.use) return;
    var u = d.use, av = this.avatarOf(ch); if (!av || av.dead) return;
    var inst = this.instances[ch.sub], now = Date.now();
    if (u.healPct) O.combat.healAvatar(inst, av, av.st.maxHP * u.healPct / 100, null);
    if (u.mpPct) av.mp = Math.min(av.st.maxMP, av.mp + av.st.maxMP * u.mpPct / 100);
    if (u.endFlat) av.end = Math.min(av.st.maxEND, av.end + u.endFlat);
    if (u.buff) u.buff.forEach(function (b) { ch.buffs.push({ key: b.key, v: b.v, until: now + b.min * 60000, src: it.id }); });
    if (u.resist) { ch.resists = ch.resists.filter(function (r) { return r.type !== u.resist.type || r.until < now; }); ch.resists.push({ type: u.resist.type, v: u.resist.v, until: now + u.resist.min * 60000 }); }
    if (u.cure) { if (u.cure === 'all') av.status = {}; else u.cure.forEach(function (k) { delete av.status[k]; }); }
    if (u.immune) av.immuneUntil = inst.time + u.immune;
    if (u.throwStatus || u.throwS) {
      inst.monsters.forEach(function (mm) {
        if (!mm.dead && Math.abs(mm.x - (av.x + av.facing * 2)) <= u.r && Math.abs(mm.y - av.y) <= 3) {
          if (u.throwS) O.combat.hitMonster(inst, av, mm, { S: u.throwS, text: '폭탄 투척 화염', proc: false });
          if (u.throwStatus) O.combat.applyStatus(inst, mm, u.throwStatus, 5, av);
        }
      });
      if (u.throwS) O.breakout.blast(this, ch, inst, av);
      inst.emit({ t: 'fx', k: 'aoe', x: av.x + av.facing * 2, y: av.y, r: u.r, el: u.throwStatus === '빙결' ? '빙결' : '화염' });
      O.prog.addAS(ch, 'T10', 'toolHit', inst.time);
    }
    if (u.jail && !O.breakout.use(this, ch, inst, av, u.jail)) return;
    if (u.capture) {
      var tgt = inst.monsters.filter(function (mm) { return !mm.dead && !mm.warder && !mm.quarry && mm.grade <= 2 && Math.abs(mm.x - av.x) < 3 && mm.hp < mm.maxHp * 0.3; })[0];
      if (!tgt) return this.toast(ch.id, '가까이 있는 1~2등급 몬스터의 체력이 30% 아래일 때만 던질 수 있다.', 'bad');
      tgt.hp = 0; inst.killMonster(tgt, av);
      if (tgt.name === '트레저 미믹') { ch.flags.mimic_capture = 1; }
      this.addCounter(ch, 'capture', 1);
      this.toast(ch.id, tgt.name + '을(를) 붙잡았다!', 'good');
    }
    if (u.decoy) inst.monsters.forEach(function (mm) { if (!mm.dead && Math.abs(mm.x - av.x) < 10) { mm.threat = {}; mm.target = null; mm.stunUntil = inst.time + 2; } });
    if (u.read) { this.addCounter(ch, 'books_read', 1); this.lifeAction(ch, { base: 60, grade: 2, prof: 'research' }); }
    if (u.treasure) { O.worldEvents.treasure(this, ch); }
    it.n -= 1; if (it.n <= 0) ch.inv.splice(m.idx, 1);
    this.refresh(ch); this.checkDiscovery(ch);
  };

  // ---------------- NPC dialogue ----------------
  H.interact = function (ch, m) {
    var av = this.avatarOf(ch); if (!av || av.dead) return;
    var map = O.mapgen.build(ch.sub);
    if (m.kind === 'npc') {
      var np = map.npcs.find(function (n) { return n.id === m.id; }); if (!np || !near(av, np.x, np.y, 3)) return;
      return H._talk.call(this, ch, npcById[m.id]);
    }
    if (m.kind === 'station') {
      var st = map.stations.find(function (x) { return x.type === m.id; }); if (!st || !near(av, st.x, st.y, 3)) return;
      return H._station.call(this, ch, st);
    }
    if (m.kind === 'node' || m.kind === 'corpse' || m.kind === 'event') return O.worldEvents.interactNode(this, ch, av, m);
  };
  H._talk = function (ch, npc) {
    if (npc.jail) return O.prison.talk(this, ch, npc);
    ch.flags['talk:' + npc.name] = 1;
    // parcel delivery: talking to the addressee completes the request of the original client
    for (var rid in ch.npcReq) {
      var pq = ch.npcReq[rid];
      if (pq.accepted && pq.obj.talk === npc.id) { H._reward.call(this, ch, npcById[rid], pq); delete ch.npcReq[rid]; this.toast(ch.id, npc.name + '에게 물건을 전했다.', 'good'); }
    }
    if (/순회|방랑|유목민/.test(npc.title + npc.name)) { ch.flags['met:' + npc.id] = 1; ch.counters.wanderer_met = Object.keys(ch.flags).filter(function (k) { return k.indexOf('met:') === 0; }).length; }
    var stage = npcStage(ch, npc);
    var lines = [], opts = [];
    var clock = this.clock, sub = subById[npc.sub], clergy = /카운슬러|사제|대사제|신관/.test(npc.title + npc.name); // these still listen to people others only distrust
    if (stage <= -2 && !outlawNpc(npc) && !(clergy && stage === -2)) {
      lines.push(stage <= -3 ? '현상수배범이다! 경비병! 경비병!' : '…당신과는 할 말이 없소.');
      if (stage <= -3) O.worldEvents.callGuards(this, ch);
      this.send(ch.id, { t: 'dlg', npc: npc.id, name: npc.name, title: npc.title, lines: lines, opts: [{ id: 'bye', label: '물러난다' }] });
      this.checkDiscovery(ch); return;
    }
    var greet = { '-1': '흠, 무슨 볼일이지?', '0': '어서 오시오, 모험가.', '1': '반갑소, 친구!', '2': '믿음직한 분이 오셨군요.', '3': '영웅이시여, 영광입니다!' }[String(Math.max(-1, stage))];
    lines.push(greet);
    lines.push(O.time.seasonLine(clock) + ' (' + O.time.label(sub.realm, clock) + ')');
    var rumor = O.worldEvents.rumorLine(this, ch, npc);
    if (rumor) lines.push(rumor);
    // phase-2 trial mark: NPC tied to a discovery condition
    var hint = O.worldEvents.trialHint(this, ch, npc);
    if (hint) lines.push('✦ ' + hint);
    opts.push({ id: 'req', label: '의뢰' });
    var sq = C.SPECIAL_QUESTS.filter(function (q) { return q.npc === npc.name && !(ch.quests.done[q.id] && q.id.indexOf('library') < 0 && q.id.indexOf('forge_') < 0) && !ch.quests.done[q.id + '@' + npc.id]; });
    sq.forEach(function (q) { if (q.flag ? ch.flags[q.flag] : !q.hidden || stage <= -2 || ch.phases.broker >= 1) opts.push({ id: 'sq:' + q.id, label: '✦ ' + q.title }); });
    if (C.shopFor(npc)) opts.push({ id: 'shop', label: '상점' });
    if (C.shopFor(npc) === 'smith') opts.push({ id: 'repair', label: '수리' });
    if (/촌장|행정관/.test(npc.title + npc.name)) opts.push({ id: 'house', label: '하우징 상담' });
    if (/안내원/.test(npc.name)) opts.push({ id: 'escort', label: '초보자 동행 안내 (멘토)' });
    if (clergy) opts.push({ id: 'atone', label: '속죄 (벌금 납부)' });
    if (npc.name === '모르페우스' && (ch.innStreak || 0) >= 7) opts.push({ id: 'dream', label: '꿈의 목소리에 답한다' });
    if (npc.name === '방황하는 영혼') opts.push({ id: 'soul', label: '영혼에게 공물을 바친다' });
    if (/앱레이저|고고학 연구 수석|고대 무기 연구가/.test(npc.title + npc.name)) opts.push({ id: 'appraise', label: '온리원·유물 감정 (봉인 해제)' });
    opts = opts.concat(O.prison.options(ch, npc));
    opts.push({ id: 'rep', label: '평판 확인' });
    opts.push({ id: 'bye', label: '작별' });
    this.send(ch.id, { t: 'dlg', npc: npc.id, name: npc.name, title: npc.title, lines: lines, opts: opts });
    this.checkDiscovery(ch);
  };
  H.dlg = function (ch, m) {
    var npc = npcById[m.npc]; if (!npc) return;
    var opt = m.opt;
    if (String(opt).indexOf('jail:') === 0) return O.prison.answer(this, ch, npc, m);
    if (opt === 'req') return H._request.call(this, ch, npc, m.sub2);
    if (opt && opt.indexOf('sq:') === 0) return H._special.call(this, ch, npc, opt.slice(3), m.sub2);
    if (opt === 'shop') return H._shopOpen.call(this, ch, npc);
    if (opt === 'repair') return this.send(ch.id, { t: 'ui', kind: 'repair', npc: npc.id });
    if (opt === 'house') return this.send(ch.id, { t: 'ui', kind: 'house', npc: npc.id, data: H._houseInfo.call(this, ch, npc) });
    if (opt === 'atone') return H._atone.call(this, ch, npc);
    if (opt === 'dream') { this.addCounter(ch, 'dream_trial', 1); this.toast(ch.id, '꿈의 시련을 통과했다… 모르페우스가 미소 짓는다.', 'rare'); return H._special.call(this, ch, npc, 'morpheus_dream', 'turnin'); }
    if (opt === 'soul') { if (ch.or < 50) return this.toast(ch.id, '바칠 공물 50 오르가 모자라다.', 'bad'); ch.or -= 50; this.addCounter(ch, 'soul_offering', 1); return H._special.call(this, ch, npc, 'soul_contract', 'turnin'); }
    if (opt === 'appraise') return H._appraise.call(this, ch, npc);
    if (opt === 'escort') return O.civic.startEscort(this, ch, npc);
    if (opt === 'rep') return this.send(ch.id, { t: 'ui', kind: 'rep' });
  };

  // generated, repeatable NPC requests
  H._request = function (ch, npc, sub2) {
    var q = ch.npcReq[npc.id];
    var sub = subById[npc.sub];
    if (!q) { q = C.makeRequest(npc, sub, U.rng(U.hash(npc.id + ch.id + (ch.counters['req:' + npc.name] || 0)))); ch.npcReq[npc.id] = q; }
    if (sub2 === 'accept') { q.accepted = true; q.progress = q.progress || 0; if (q.parcel) this.toast(ch.id, '배달할 물건을 받았다. 쓰러지면 잃어버린다.', 'info'); this.pushChar(ch); }
    if (sub2 === 'turnin') return H._turnin.call(this, ch, npc, q);
    if (sub2 === 'abandon') { delete ch.npcReq[npc.id]; this.pushChar(ch); }
    this.send(ch.id, { t: 'ui', kind: 'request', npc: npc.id, q: ch.npcReq[npc.id] || null, status: ch.npcReq[npc.id] ? H._reqStatus.call(this, ch, ch.npcReq[npc.id]) : null });
  };
  H._reqStatus = function (ch, q) {
    var o = q.obj;
    if (o.kill) return { have: q.progress || 0, need: o.kill[1] };
    if (o.deliver) return { have: this.countItem(ch, o.deliver[0]), need: o.deliver[1] };
    if (o.counter) return { have: Math.max(0, (ch.counters[o.counter[0]] || 0) - (q.base || 0)), need: o.counter[1] };
    if (o.visit) return { have: q.visited ? 1 : 0, need: 1 };
    if (o.talk) return { have: 0, need: 1, to: npcById[o.talk].name, toSub: subById[npcById[o.talk].sub].name };
    if (o.gather) return { have: this.countItem(ch, o.gather[0]), need: o.gather[1] };
    if (o.craftGreat) return { have: Math.max(0, (ch.counters.great_success || 0) - (q.base || 0)), need: o.craftGreat };
    return { have: 0, need: 1 };
  };
  H._turnin = function (ch, npc, q) {
    if (!q.accepted) return;
    var stt = H._reqStatus.call(this, ch, q);
    if (q.obj.talk) return this.toast(ch.id, stt.to + '(' + stt.toSub + ')에게 전해야 한다.', 'info');
    if (stt.have < stt.need) return this.toast(ch.id, '아직 다 하지 못했다. (' + stt.have + '/' + stt.need + ')', 'bad');
    if (q.obj.deliver) { var tk = this.take(ch, q.obj.deliver[0], q.obj.deliver[1]); if (tk.recycled) q.recycled = true; }
    if (q.obj.gather) this.take(ch, q.obj.gather[0], q.obj.gather[1]);
    H._reward.call(this, ch, npc, q);
    delete ch.npcReq[npc.id];
    this.send(ch.id, { t: 'ui', kind: 'request', npc: npc.id, q: null, done: true });
  };
  H._reward = function (ch, npc, q) {
    var r = q.reward || {};
    if (r.or) ch.or += r.or;
    this.addCounter(ch, 'req:' + npc.name, 1);
    this.addCounter(ch, 'req_total', 1);
    if (q.public || /촌장|행정관/.test(npc.title)) this.addCounter(ch, 'public_req', 1);
    if (q.parcel) { this.addCounter(ch, 'delivery', 1); if (q.cross) this.addCounter(ch, 'delivery_cross', 1); }
    if (q.kind === 'farm') this.addCounter(ch, 'farm_req', 1);
    if (r.rep) this.repChange(ch, { npc: npc.id }, r.rep, '의뢰 완수');
    var base = (q.parcel ? 200 : 120) * (q.cross ? 2 : 1);
    this.lifeAction(ch, { base: base, grade: q.grade || 1, why: '의뢰', recycled: q.recycled });
    this.toast(ch.id, '의뢰 완료: ' + q.title + (r.or ? ' (+' + r.or + ' 오르)' : ''), 'good');
    this.log(ch, '의뢰 완료: ' + npc.name + ': ' + q.title);
    this.checkDiscovery(ch);
    this.pushChar(ch);
  };
  H._questKill = function (ch, m) {
    for (var nid in ch.npcReq) { var q = ch.npcReq[nid]; if (q.accepted && q.obj.kill && q.obj.kill[0] === m.name) q.progress = (q.progress || 0) + 1; }
    (ch.quests.active || []).forEach(function (q) { if (q.obj.kill && q.obj.kill[0] === m.name) q.progress = (q.progress || 0) + 1; });
  };
  H._special = function (ch, npc, qid, sub2) {
    var q = C.SPECIAL_QUESTS.find(function (x) { return x.id === qid && x.npc === npc.name; }); if (!q) return;
    var key = q.id.indexOf('library') === 0 || q.id.indexOf('forge_') === 0 ? q.id : q.id;
    var act = ch.quests.active.find(function (a) { return a.id === key; });
    var need = (q.need || []).every(function (c) { return O.prog.evalCond(ch, c, {}); }) && (!q.flag || !!ch.flags[q.flag]);
    if (sub2 === 'accept' && !act) {
      if (!need) return this.toast(ch.id, '아직 자격이 부족하다.', 'bad');
      act = { id: key, npc: npc.id, title: q.title, obj: q.obj, progress: 0, base: q.obj.counter ? ch.counters[q.obj.counter[0]] || 0 : q.obj.craftGreat ? ch.counters.great_success || 0 : 0 };
      if (q.obj.counter && /library|chief_letter|union_letter|observatory|echo|cleanse_moras/.test(q.id)) act.base = 0;
      ch.quests.active.push(act); ch.flags['qstart:' + qid] = 1; this.checkDiscovery(ch); this.pushChar(ch);
    }
    if (sub2 === 'turnin' && act) {
      var stt = H._reqStatus.call(this, ch, act);
      if (q.obj.kill) stt = { have: act.progress || 0, need: q.obj.kill[1] };
      if (stt.have < stt.need) return this.toast(ch.id, '아직 다 하지 못했다. (' + stt.have + '/' + stt.need + ')', 'bad');
      if (q.obj.deliver) this.take(ch, q.obj.deliver[0], q.obj.deliver[1]);
      if (q.obj.gather) this.take(ch, q.obj.gather[0], q.obj.gather[1]);
      ch.quests.active = ch.quests.active.filter(function (a) { return a !== act; });
      ch.quests.done[qid] = 1; ch.quests.done[qid + '@' + npc.id] = 1;
      ch.flags['qdone:' + qid] = 1;
      var r = q.reward;
      if (r.or) ch.or += r.or;
      if (r.item) this.give(ch, r.item, 1);
      if (r.counter) this.addCounter(ch, r.counter, 1);
      if (r.flag) ch.flags[r.flag] = 1;
      if (r.rep) this.repChange(ch, r.repFac ? { fac: r.repFac } : { npc: npc.id }, r.rep, q.title);
      this.lifeAction(ch, { base: 600, grade: Math.max(2, subById[npc.sub].depth), why: q.title });
      this.toast(ch.id, '특수 의뢰 완료: ' + q.title, 'rare');
      this.log(ch, '특수 의뢰 완료: ' + q.title);
      this.checkDiscovery(ch);
    }
    var cur = ch.quests.active.find(function (a) { return a.id === key; });
    this.send(ch.id, { t: 'ui', kind: 'special', npc: npc.id, q: q, active: cur || null, status: cur ? H._reqStatus.call(this, ch, cur) : null, can: need, done: !!ch.quests.done[qid + '@' + npc.id] });
  };

  // ---------------- shops (III price modifiers) ----------------
  function shopMult(world, ch, npc) {
    var mult = outlawNpc(npc) ? 1 : O.rep.buyMult(ch, npc.id); if (mult == null) return null;
    var st = O.derive.sheet(ch), sub = subById[npc.sub];
    mult *= 1 + (st.life.buy || 0) / 100;
    if (C.shopFor(npc) === 'black') mult *= O.regionTime.blackMarket(sub, world.clock) * (O.prison.vip(ch) ? 1 - T.prison.vip.price : 1); // 침묵기 밀거래
    if (sub.kind === 'safe' && O.prison.branded(ch)) mult *= 1 + T.prison.brand.price;
    var fest = (world.state.festivals || {})[sub.region];
    if (fest && fest.until > Date.now()) mult *= world.clock.season === 'autumn' ? 0.8 : 0.9; // 시장 주최 축제 (가을 극대화)
    return mult;
  }
  function unitPrice(world, id, mult) {
    var p = C.priceOf(id), season = world.clock.season;
    if (season === 'summer' && /heat|cold_dish/.test(id)) p *= 1.3; // XIV seasonal demand
    if (season === 'winter' && /cold|fur|warm|campfire/.test(id)) p *= 1.3;
    return Math.max(1, Math.round(p * mult));
  }
  H._shopOpen = function (ch, npc) {
    var self = this, type = C.shopFor(npc), list = C.SHOPS[type] || [];
    var mult = shopMult(this, ch, npc);
    if (mult == null) return this.toast(ch.id, '현상수배범에게는 팔지 않는다!', 'bad');
    var st = O.derive.sheet(ch);
    var items = list.map(function (id) { var d = C.items[id]; return { id: id, name: d.name, price: unitPrice(self, id, mult), grade: d.grade }; });
    this.send(ch.id, { t: 'ui', kind: 'shop', npc: npc.id, items: items, mult: mult, sellMult: 0.5 * (1 + (st.life.sell || 0) / 100) });
  };
  H.buy = function (ch, m) {
    var npc = npcById[m.npc]; if (!npc) return;
    var list = C.SHOPS[C.shopFor(npc)] || []; if (list.indexOf(m.item) < 0) return;
    var mult = shopMult(this, ch, npc); if (mult == null) return;
    var n = Math.max(1, Math.min(99, m.n || 1));
    var price = unitPrice(this, m.item, mult) * n;
    if (ch.or < price) return this.toast(ch.id, '오르가 부족하다.', 'bad');
    H._commerceTax.call(this, ch, price);
    if (!this.give(ch, m.item, n)) return this.toast(ch.id, '가방이 가득 찼다.', 'bad');
    ch.or -= price;
    this.addCounter(ch, 'trade_volume', price);
    if (/잡화점|순회상인|메이|단/.test(npc.title + npc.name) && subById[npc.sub].realm === 'erdeon') this.addCounter(ch, 'trade_npc_erdeon', 1);
    if (m.item === 'con_dye') this.addCounter(ch, 'dye_buy', n);
    if (C.items[m.item].cat === 'trade') { this.addCounter(ch, 'trade_goods', 1); ch.tradeCost = (ch.tradeCost || {}); ch.tradeCost[m.item] = C.priceOf(m.item) * mult; }
    if (C.shopFor(npc) === 'black' && O.rep.fac(ch, 'dwarmar_gov') > 0 && subById[npc.sub].region !== 'r11') { /* not witnessed */ }
    if (C.shopFor(npc) === 'black' && Math.random() < 0.08 && this.clock.phase === 'day') H._crime.call(this, ch, 'smuggling', npc);
    this.toast(ch.id, C.items[m.item].name + ' ' + n + '개를 샀다. (−' + price + ' 오르)', 'info');
    this.checkDiscovery(ch);
    this.pushChar(ch);
  };
  H.sell = function (ch, m) {
    var it = inv(ch, m.idx); if (!it) return;
    var d = C.items[it.id]; if (d.onlyOne) return this.toast(ch.id, '온리원은 상점에 팔 수 없다. 암시장이나 경매장에서만 거래한다.', 'bad');
    var npc = m.npc && npcById[m.npc];
    var n = Math.max(1, Math.min(it.n, m.n || it.n));
    var st = O.derive.sheet(ch);
    var unit = Math.max(1, Math.round(C.priceOf(it.id, it) * 0.5 * (1 + (st.life.sell || 0) / 100) * (it.great ? 1.6 : 1)));
    if (d.illegal && O.prison.vip(ch) && npc && C.shopFor(npc) === 'black') unit = Math.round(unit * 1.3);
    // inter-realm trade goods: 170~230% of cost when sold in another realm
    var sub = subById[ch.sub];
    if (d.cat === 'trade') {
      if (d.realm === sub.realm) unit = Math.round(C.priceOf(it.id) * 0.9);
      else {
        var cost = (ch.tradeCost && ch.tradeCost[it.id]) || C.priceOf(it.id);
        var ret = O.econ.tradeRate(sub.realm, Math.floor(Date.now() / 3600000));
        if (this.clock.season === 'autumn') ret += 0.1; // XIV autumn trade high season
        unit = Math.round(cost * ret);
        var net = (unit - cost) * n;
        var bonus = ret >= 1.7 ? 1.5 : 1;
        if (ch.job && T.tradeK[ch.job]) this.addExp(ch, O.econ.tradeExp(ch.job, net, O.econ.riskOf(sub, this.clock) + 1, ch.level, 2, bonus), '대륙 간 무역');
        else this.lifeAction(ch, { base: 150, grade: 2, why: '무역' });
        this.addCounter(ch, 'trade_profit', net);
      }
    }
    if (d.cat === 'mat' && (d.node === 'ore' || d.node === 'coral') && (it.grade || d.grade) >= 4) unit = Math.max(unit, T.econ.oreSell[0] + Math.floor(Math.random() * 4));
    var total = unit * n;
    it.n -= n; if (it.n <= 0) ch.inv.splice(m.idx, 1);
    ch.or += total;
    this.addCounter(ch, 'trade_volume', total);
    this.toast(ch.id, d.name + ' ' + n + '개를 팔았다. (+' + total + ' 오르)', 'info');
    this.checkDiscovery(ch);
    this.pushChar(ch);
  };
  H.steal = function (ch, m) { // shoplifting: big reward, witness -> wanted (III)
    var npc = npcById[m.npc]; if (!npc || !C.shopFor(npc) || O.guards.calm(this, ch)) return;
    var e = O.stats.effStats(ch.stats);
    var night = this.clock.isNight;
    var chance = 0.25 + e.DEX * 0.006 + e.AGI * 0.004 + (night ? 0.2 : 0) + (ch.job === 'thief' || ch.job === 'phantom_thief' ? 0.2 : 0);
    if (Math.random() < chance) {
      var list = C.SHOPS[C.shopFor(npc)]; var id = list[Math.floor(Math.random() * list.length)];
      this.give(ch, id, 1, { hot: 1 }); this.toast(ch.id, C.items[id].name + '을(를) 슬쩍했다…', 'rare');
      O.prog.addAS(ch, 'T05', 'disarm', Date.now());
    } else H._crime.call(this, ch, 'theft', npc);
    this.pushChar(ch);
  };
  H._crime = function (ch, kind, npc) {
    var fac = npc ? npc.faction : subById[ch.sub] && regById[subById[ch.sub].region].faction;
    var delta = kind === 'smuggling' ? T.repGain.smuggling : T.repGain.crime;
    ch.bounty = (ch.bounty || 0) + T.econ.bounty;
    if (kind === 'theft') O.prison.note(ch, 1, '절도 미수'); else if (kind === 'smuggling') O.prison.note(ch, 2, '밀수 적발'); else O.prison.note(ch, 3, '가축 살해');
    this.repChange(ch, { fac: fac }, delta, kind === 'smuggling' ? '밀거래 적발' : '범죄 목격');
    if (npc) O.rep.change(ch, { npc: npc.id, noFaction: true }, delta);
    this.toast(ch.id, (kind === 'smuggling' ? '밀거래가 적발되었다!' : '목격자가 신고했다! 현상수배') + ' (현상금 ' + ch.bounty + ' 오르)', 'bad');
    this.log(ch, (kind === 'smuggling' ? '밀거래' : '도둑질') + '를 들켰다. 주민들의 기억에 남았다.');
    O.worldEvents.callGuards(this, ch);
  };
  H._vandal = function (ch, inst) {
    if (O.guards.calm(this, ch)) return;
    ch.vandal = (ch.vandal || 0) + 1;
    if (ch.vandal % 3 === 1) this.toast(ch.id, '촌장: "마을 안에서 광역 마법을 난사하지 마시오! 건물이 부서지오!"', 'bad');
    if (ch.vandal % 3) return;
    this.repChange(ch, { fac: regById[inst.sub.region].faction }, T.repGain.vandal, '건물 파손·영업 방해');
    O.prison.note(ch, 1, '민폐 행위'); this.toast(ch.id, '거듭된 소란에 주민이 경비병을 불렀다!', 'bad'); O.worldEvents.callGuards(this, ch);
  };
  H._atone = function (ch, npc) {
    if (!ch.bounty && !ch.crime && O.rep.minValue(ch) > -500) return this.toast(ch.id, '속죄할 죄가 없다.', 'info');
    var fine = Math.max(T.econ.bounty, ch.bounty || 0);
    if (ch.or < fine) return this.toast(ch.id, '벌금 ' + fine + ' 오르가 필요하다', 'bad');
    ch.or -= fine; ch.bounty = 0; ch.crime = null; O.worldEvents.dropGuards(this, ch);
    var worst = null, wv = 0; for (var f in ch.rep.fac) if (ch.rep.fac[f] < wv) { wv = ch.rep.fac[f]; worst = f; }
    if (worst) this.repChange(ch, { fac: worst }, Math.min(2500, -wv / 2) * (ch.job === 'counselor' ? 1.5 : 1), '속죄 중재');
    this.toast(ch.id, '벌금을 내고 속죄했다. 기억은 서서히 옅어질 것이다.', 'good');
  };

  // ---------------- stations ----------------
  H._station = function (ch, st) {
    var t = st.type;
    if (t === 'inn') return this.send(ch.id, { t: 'ui', kind: 'inn', price: T.econ.inn[0] + (subById[ch.sub].depth > 1 ? 1 : 0) });
    if (t === 'shop') return H._shopOpen.call(this, ch, { id: 'station_shop', name: '잡화점', title: '잡화점', type: '상인', faction: regById[subById[ch.sub].region].faction, sub: ch.sub });
    if (t === 'bank') return this.send(ch.id, { t: 'ui', kind: 'bank' });
    if (t === 'board') return H._board.call(this, ch);
    if (t === 'altar') return this.send(ch.id, { t: 'ui', kind: 'altar' });
    if (t === 'workbench' || t === 'forge' || t === 'campfire') return this.send(ch.id, { t: 'ui', kind: 'craft', station: t });
    if (t === 'auction') return this.send(ch.id, { t: 'ui', kind: 'auction', list: O.worldEvents.auctionList(this) });
    if (t === 'house') return this.send(ch.id, { t: 'ui', kind: 'house', data: H._houseInfo.call(this, ch) });
  };
  H.shopStation = function (ch, m) { // buying from the town general store station
    var fac = regById[subById[ch.sub].region].faction;
    var list = C.SHOPS.general; if (list.indexOf(m.item) < 0) return;
    var mult = O.rep.stageOf(O.rep.fac(ch, fac)) <= -3 ? null : 1 + (O.rep.stageInfo(O.rep.stageOf(O.rep.fac(ch, fac))).price || 0);
    if (mult == null) return this.toast(ch.id, '현상수배범에게는 팔지 않는다!', 'bad');
    if (O.prison.branded(ch)) mult *= 1 + T.prison.brand.price;
    var n = Math.max(1, m.n || 1), price = Math.max(1, Math.round(C.priceOf(m.item) * mult)) * n;
    if (ch.or < price) return this.toast(ch.id, '오르가 부족하다.', 'bad');
    if (!this.give(ch, m.item, n)) return;
    ch.or -= price; this.addCounter(ch, 'trade_volume', price);
    if (m.item === 'con_dye') this.addCounter(ch, 'dye_buy', n);
    this.pushChar(ch); this.checkDiscovery(ch);
  };
  H._board = function (ch) { this.send(ch.id, { t: 'ui', kind: 'board', data: O.civic.boardInfo(this, ch) }); };
  H.boardReq = function (ch) { // the town board posts the village's public requests
    var sub = subById[ch.sub];
    var chief = W.npcs.filter(function (n) { return n.sub === sub.id; })[0] || W.npcs.find(function (n) { return regById[subById[n.sub].region].id === sub.region; });
    if (chief) return H._request.call(this, ch, chief);
  };
  H.election = function (ch, m) { O.civic.election(this, ch, m); };
  H.arrest = function (ch, m) { O.civic.arrest(this, ch, m.target); };
  H.mediate = function (ch, m) { O.civic.mediate(this, ch, m.target); };
  H.rest = function (ch, m) { // inn: 2~3 Or, full rest, respawn point, consecutive stays (Dreamwalker), hotelier death mitigation
    var price = T.econ.inn[0] + (subById[ch.sub].depth > 1 ? 1 : 0);
    if (ch.or < price) return this.toast(ch.id, '숙박비 ' + price + ' 오르가 모자라다.', 'bad');
    ch.or -= price;
    var av = this.avatarOf(ch);
    if (av) { av.hp = av.st.maxHP; av.mp = av.st.maxMP; av.end = av.st.maxEND; av.status = {}; }
    ch.respawnSub = ch.sub;
    this.addCounter(ch, 'inn_use', 1);
    ch.innStreak = (ch.innStreak || 0) + 1;
    ch.innBuffUntil = Date.now() + BLESSED;
    if (ch.innStreak === 7) this.toast(ch.id, '꿈속에서 누군가의 목소리가 들린다… "심연에서 기다리마." 모르페우스였다.', 'rumor');
    if (ch.job === 'dreamwalker') { this.give(ch, 'mat_dream', 1 + Math.floor(Math.random() * 2)); this.lifeAction(ch, { base: 200, grade: 3, prof: 'research', remote: true, why: '몽환 자원 채집' }); }
    this.toast(ch.id, '푹 쉬었다. (연속 숙박 ' + ch.innStreak + '회)', 'good');
    this.checkDiscovery(ch); this.pushChar(ch);
  };

  // ---------------- crafting (v2.64 §1, VII §4) ----------------
  H.craft = function (ch, m) {
    var r = recById[m.recipe]; if (!r) return;
    var av = this.avatarOf(ch); if (!av) return;
    var map = O.mapgen.build(ch.sub);
    var station = map.stations.find(function (s) { return near(av, s.x, s.y, 4); });
    if (r.weapon) {
      if (!station || (station.type !== 'forge')) return this.toast(ch.id, '무기는 대장간에서만 만들 수 있다.', 'bad');
      if (r.station === 'legend' && !/이그나르|골라이어스|마스터포지/.test(subById[ch.sub].name) && !(/드워마르 수도/.test(subById[ch.sub].name))) return this.toast(ch.id, '신화 무기는 세 곳의 전설 공방에서만 벼릴 수 있다.', 'bad');
    } else if (!station && ch.job !== 'chef' && ch.job !== 'alchemist') return this.toast(ch.id, '작업대, 대장간, 모닥불 곁에서만 만들 수 있다.', 'bad');
    if (r.job && !proJob(ch, r.job)) return this.toast(ch.id, r.job.map(function (j) { return jobById[j] ? jobById[j].name : j; }).join(', ') + '만 만들 수 있다.', 'bad');
    var pro = !!(r.job && proJob(ch, r.job)) || (ch.job && jobById[ch.job].family === 'craft');
    var endCost = O.econ.craftEnd(r.grade, pro);
    if (av.end < endCost) return this.toast(ch.id, '지구력이 모자라 만들지 못했다. (지구력 ' + endCost + ' 필요)', 'bad');
    var self = this;
    var missing = r.in.filter(function (x) { return self.countItem(ch, x[0]) < x[1]; });
    if (missing.length) return this.toast(ch.id, '재료가 모자라다: ' + missing.map(function (x) { return (C.items[x[0]] || { name: x[0].replace('byp:', '부산물 G').replace('rare:', '희귀한 부산물 G') }).name + ' ' + x[1] + '개'; }).join(', '), 'bad');
    av.end -= endCost;
    var recycled = false;
    r.in.forEach(function (x) { if (self.take(ch, x[0], x[1]).recycled) recycled = true; });
    var st = O.derive.sheet(ch);
    var plv = O.prog.profLevel(ch, r.prof);
    var bJob = (ch.job === 'legendary_craftsman' ? 0.15 * (1 - O.DATA.T.craft.base[r.grade]) : 0) + st.life.craftSucc + (station && station.type === 'forge' && ch.job === 'blacksmith' ? 0.015 : 0);
    var reg = subById[ch.sub].region, nowMs = Date.now(), fest = (this.state.festivals || {})[reg];
    var bGreat = st.life.craftGreat + ((this.state.prosper || {})[reg] > nowMs ? 0.015 : 0) + (fest && fest.until > nowMs ? 0.01 : 0);
    var odds = O.econ.craftOdds(r.grade, plv, st.E.DEX, bJob, bGreat);
    H._commerceTax.call(this, ch, C.priceOf(r.out[0]) * r.out[1]);
    var res = O.econ.craftRoll(odds, Math.random);
    if (res === 'fail') {
      var ret = ch.job === 'legendary_craftsman' ? T.craft.returnLegend : (ch.job === 'blacksmith' || ch.job === 'artisan') ? T.craft.returnBlacksmith : T.craft.returnRate;
      r.in.forEach(function (x) { var back = Math.floor(x[1] * ret); if (back > 0 && x[0].indexOf(':') < 0) self.give(ch, x[0], back, { recycled: 1 }); });
      this.toast(ch.id, '만들다 실패했다… 재료를 ' + Math.round((1 - ret) * 100) + '% 잃었다.', 'bad');
    } else {
      var outInst = res === 'great' ? { great: true } : null;
      if (recycled) outInst = Object.assign(outInst || {}, { recycled: 1 });
      this.give(ch, r.out[0], r.out[1], outInst);
      if (res === 'great') { this.addCounter(ch, 'great_success', 1); if (r.weapon) this.addCounter(ch, 'weapon_great', 1); }
      if (r.out[0].indexOf('wpn_shield') === 0) this.addCounter(ch, 'craft_shield', 1);
      if (r.counter) this.addCounter(ch, r.counter, 1);
      this.toast(ch.id, C.items[r.out[0]].name + (res === 'great' ? ' 걸작이 나왔다! (성능 +15%)' : '을(를) 만들었다.'), res === 'great' ? 'rare' : 'good');
    }
    this.addCounter(ch, 'crafted', 1);
    // EXP_life: recycled materials give 0 (재가공 태그), fail 0.25x
    this.lifeAction(ch, { base: 60 + r.grade * 30, grade: r.grade, prof: r.prof, profBase: T.profGain.lifeCraft, qual: res === 'great' ? 'great' : res === 'fail' ? 'fail' : 'success',
      pro: pro, recycled: recycled, why: '제작' });
    O.prog.addAS(ch, 'T12', 'deploy', Date.now());
    this.checkDiscovery(ch);
    this.send(ch.id, { t: 'craftres', res: res, odds: odds });
    this.pushChar(ch);
  };
  H.repair = function (ch, m) {
    var it = m.slot ? ch.equip[m.slot] : inv(ch, m.idx); if (!it || !it.maxDur) return;
    var cost = O.econ.repairCost(it);
    var st = O.derive.sheet(ch); cost = Math.round(cost * (1 + (st.life.repair || 0) / 100));
    if (ch.or < cost) return this.toast(ch.id, '수리비 ' + cost + ' 오르가 모자라다.', 'bad');
    ch.or -= cost; it.dur = it.maxDur; it.wearCount = 0;
    if (ch.job === 'blacksmith' || ch.job === 'sharpener') this.lifeAction(ch, { base: 40, grade: it.grade, prof: 'smithing', why: '수리' });
    this.toast(ch.id, '말끔히 고쳤다. (−' + cost + ' 오르)', 'info');
    this.refresh(ch);
  };
  H.modify = function (ch, m) { // artisan / dye: cosmetic modification count
    var it = m.slot ? ch.equip[m.slot] : inv(ch, m.idx); if (!it || C.items[it.id].cat !== 'fas') return;
    if (this.countItem(ch, 'con_dye') < 1) return this.toast(ch.id, '염료가 필요하다.', 'bad');
    this.take(ch, 'con_dye', 1);
    it.dye = (m.color != null ? m.color : Math.floor(Math.random() * 8));
    this.addCounter(ch, 'modify', 1);
    this.lifeAction(ch, { base: 50, grade: it.grade || 1, prof: 'tailoring', why: '염색·개조' });
    this.refresh(ch); this.checkDiscovery(ch);
  };

  // ---------------- bank (VII: deposits are the only safe asset) ----------------
  H.bank = function (ch, m) {
    var a = Math.max(0, Math.floor(m.amount || 0));
    if (m.do === 'deposit') { a = Math.min(a, ch.or); ch.or -= a; ch.bank += a; }
    if (m.do === 'withdraw') { a = Math.min(a, ch.bank); ch.bank -= a; ch.or += a; }
    if (m.do === 'cert') {
      if (ch.bank < 1000 || O.rep.anyStage(ch) < 2) return this.toast(ch.id, '은행에 맡긴 돈 1,000 오르와 이 마을의 신뢰가 있어야 살 수 있다.', 'bad');
      if (ch.or < T.econ.certBanker) return this.toast(ch.id, '자격증 값 ' + T.econ.certBanker + ' 오르가 모자라다.', 'bad');
      ch.or -= T.econ.certBanker; this.give(ch, 'cert_banker', 1);
    }
    if (m.do === 'invest') { // banker / financier: lend to NPC caravans, repaid after one in-game day
      if (!proJob(ch, ['banker', 'financier', 'tycoon'])) return this.toast(ch.id, '뱅커와 파이낸시어만 할 수 있는 일이다.', 'bad');
      a = Math.min(a, ch.bank); if (a < 100) return;
      ch.bank -= a; ch.loans.push({ amount: a, due: Date.now() + T.time.dayMs, rate: 0.05 + Math.random() * 0.05 });
      this.toast(ch.id, a + ' 오르를 상단 원정대에 맡겼다. 하루가 지나면 돌아온다.', 'info');
    }
    this.addCounter(ch, 'bank_ops', 1);
    this.checkDiscovery(ch); this.pushChar(ch);
  };

  // ---------------- housing (VII: Stage 3 districts, weekly tax 300 Or) ----------------
  H._houseInfo = function (ch) {
    var sub = subById[ch.sub], fac = regById[sub.region].faction;
    var stage = O.rep.stageOf(O.rep.fac(ch, fac));
    return { owned: ch.house, stage: stage, price: Math.round(T.econ.housePrice * (stage >= 3 ? 0.9 : 1)), tax: T.econ.houseTax, sub: sub.name, can: stage >= 3 || true };
  };
  H.house = function (ch, m) {
    var sub = subById[ch.sub];
    if (m.do === 'buy') {
      if (ch.house) return this.toast(ch.id, '이미 집이 있다.', 'bad');
      if (sub.kind !== 'safe') return;
      var info = H._houseInfo.call(this, ch);
      if (ch.or + ch.bank < info.price) return this.toast(ch.id, '집값 ' + info.price + ' 오르가 모자라다.', 'bad');
      var pay = Math.min(ch.or, info.price); ch.or -= pay; ch.bank -= info.price - pay;
      ch.house = { sub: ch.sub, storage: [], taxDue: Date.now() + T.econ.houseTaxDays * 86400000, exalted: info.stage >= 3 };
      this.addCounter(ch, 'house_bought', 1);
      this.toast(ch.id, sub.name + '에 집을 샀다!', 'rare');
    }
    if (m.do === 'store' && ch.house) { var it = inv(ch, m.idx); if (!it || it.onlyOne) return; ch.house.storage.push(it); ch.inv.splice(m.idx, 1); }
    if (m.do === 'take' && ch.house) { var it2 = ch.house.storage[m.idx]; if (!it2 || ch.inv.length >= ch.invMax) return; ch.inv.push(it2); ch.house.storage.splice(m.idx, 1); }
    if (m.do === 'tax' && ch.house) {
      var tax = Math.round(T.econ.houseTax * (ch.job === 'tycoon' ? 0.82 : 1));
      if (ch.bank + ch.or < tax) return this.toast(ch.id, '세금 ' + tax + ' 오르가 모자라다.', 'bad');
      if (ch.bank >= tax) ch.bank -= tax; else { ch.or -= tax - ch.bank; ch.bank = 0; }
      ch.house.taxDue += T.econ.houseTaxDays * 86400000;
    }
    this.checkDiscovery(ch); this.pushChar(ch);
    this.send(ch.id, { t: 'ui', kind: 'house', data: H._houseInfo.call(this, ch) });
  };

  // ---------------- jobs: 3-choice evolution, inheritance, re-class, discovery ----------------
  H.chooseJob = function (ch, m) {
    var off = O.prog.offers(ch);
    if (!off || off.choices.indexOf(m.job) < 0) return this.toast(ch.id, '아직 그 길로 나아갈 수 없다.', 'bad');
    var prev = ch.job;
    var inh = (m.inherit || []).filter(function (id) { return O.prog.inheritable(ch).indexOf(id) >= 0; }).slice(0, T.inheritMax);
    if (prev) { ch.jobHistory.push(prev); ch.inherited = inh; }
    ch.job = m.job; ch.unlocked[m.job] = 1; ch.evoLv = ch.level; ch.offerShown = 0; ch.activesLost = false;
    this.log(ch, '전직: ' + jobById[m.job].name + (inh.length ? ' (물려받은 기술: ' + inh.map(function (i) { return skillById[i].name; }).join(', ') + ')' : ''));
    this.toast(ch.id, jobById[m.job].name + '(으)로 전직했다!', 'level');
    this.refresh(ch); this.checkDiscovery(ch);
  };
  H.unlockChoice = function (ch, m) { // [지금 전향하기] / [발견 이력에만 보관하기]
    if (!ch.unlocked[m.job]) return;
    if (m.now) H._switchJob.call(this, ch, m.job, 'discovery');
    else this.toast(ch.id, '기억해 두었다. 안전지대의 전향 제단에서 언제든 이 직업으로 바꿀 수 있다.', 'info');
  };
  H.reclass = function (ch, m) {
    if (!ch.unlocked[m.job] && ch.jobHistory.indexOf(m.job) < 0) return this.toast(ch.id, '아직 열지 못한 직업이다.', 'bad');
    var sub = subById[ch.sub];
    if (sub.kind !== 'safe') return this.toast(ch.id, '안전지대의 전향 제단에서만 바꿀 수 있다.', 'bad');
    H._switchJob.call(this, ch, m.job, 'reclass');
  };
  H._switchJob = function (ch, jid, how) {
    var job = jobById[jid], cur = ch.job ? jobById[ch.job] : null;
    var promotion = job.prereq && ch.job && job.prereq.indexOf(ch.job) >= 0;
    var free = how === 'admin' || how === 'egg' || promotion || ch.freeReclass && ch.level < T.freeReclassBefore || !ch.job; // admin: no fee, cooldown or frozen skills
    if (!free) {
      var wait = ch.lastReclass + T.econ.reclassCooldownH * 3600000 - Date.now();
      if (wait > 0) return this.toast(ch.id, Math.ceil(wait / 3600000) + '시간 뒤에 다시 바꿀 수 있다.', 'bad');
      var fee = ch.level * T.econ.reclassFeePerLv;
      if (ch.or < fee) return this.toast(ch.id, '제단에 바칠 ' + fee + ' 오르가 모자라다.', 'bad');
      ch.or -= fee; ch.lastReclass = Date.now();
      // previous job's active skill proficiency is frozen (returns at 50%)
      if (ch.job) ['a1', 'a2', 'a3'].forEach(function (s) { var id = O.dragon.kit(ch) + '.' + s; if (ch.skillProf[id]) { ch.frozenProf[id] = ch.skillProf[id]; ch.skillProf[id] = 0; } });
    }
    ['a1', 'a2', 'a3'].forEach(function (s) { var id = O.dragon.kit(ch, jid) + '.' + s; if (ch.frozenProf[id]) { ch.skillProf[id] = ch.frozenProf[id] * 0.5; delete ch.frozenProf[id]; } });
    var keep = [];
    if (promotion) { // direct promotion: 1 skill with >= 70% inherited
      keep = O.prog.inheritable(ch).slice(0, 1);
    } else if (job.kind === 'special' && job.prereq && job.prereq.length && cur && cur.kind === 'combat' && job.prereq.indexOf(cur.id) >= 0) keep = O.prog.inheritable(ch).slice(0, 1);
    if (ch.job) ch.jobHistory.push(ch.job);
    ch.job = jid; ch.inherited = keep; ch.freeReclass = false; ch.evoLv = ch.level;
    if (jid === O.dragon.JOB && !ch.dragon) O.dragon.hatch(ch);
    if (job.kind === 'combat' && job.tier === 1) ch.offerShown = 0;
    this.log(ch, ({ discovery: '전향: ', admin: '관리자 전향: ', egg: '에테르온의 알에 닿았다. 전향: ' }[how] || '재전향: ') + job.name);
    this.toast(ch.id, job.name + '(으)로 전향했다.', 'level');
    this.refresh(ch); this.checkDiscovery(ch);
  };

  H.dragonKeep = function (ch, m) { // which actives of the dragon's earlier stages stay usable
    var ok = O.dragon.keepable(ch);
    ch.inherited = (Array.isArray(m.ids) ? m.ids : []).filter(function (id, i, a) { return ok.indexOf(id) >= 0 && a.indexOf(id) === i; }).slice(0, T.inheritMax);
    this.refresh(ch);
  };

  // ---------------- death (VI / XVII §5.2 / v2.64) ----------------
  H._death = function (ch, inst, m) {
    var now = Date.now(), self = this;
    var protect = (ch.protectUntil || 0) > now || (inst.raid && inst.raid.active && ch.level < 30 && !ch.raidProtectUsed);
    var lostOO = [];
    if (protect) {
      if (inst.raid && inst.raid.active) ch.raidProtectUsed = true;
      ch.protectUntil = 0;
      this.toast(ch.id, '초보자의 가호가 지켜 주어 아무것도 잃지 않았다!', 'good');
      this.log(ch, '쓰러졌지만 가호 덕에 아무것도 잃지 않았다.');
    } else {
      [ch.equip.oo].concat(ch.inv).forEach(function (it) { if (it && it.onlyOne) lostOO.push(it.onlyOne); });
      var hotel = (ch.innBuffUntil || 0) > now;
      var keepProf = {};
      if (ch.job === 'sage_of_orthea') keepProf.research = 1;
      var mailbox = ch.job === 'postman' ? ch.mailbox : null;
      var keptOr = hotel ? Math.floor(ch.or * 0.05) : 0;
      var lost = O.prog.applyDeath(ch, { noProfLoss: ch.job === 'nomad_archive', keepProf: keepProf });
      ch.or = keptOr;
      if (ch.dragon) O.dragon.hatch(ch, true); // it starts over with its tamer
      if (mailbox) ch.mailbox = mailbox;
      ch.innStreak = 0; ch.innBuffUntil = 0;
      ch.npcReq = Object.keys(ch.npcReq).reduce(function (o, k) { if (!ch.npcReq[k].parcel) o[k] = ch.npcReq[k]; return o; }, {});
      lostOO.forEach(function (id) { O.worldEvents.releaseOnlyOne(self, id); });
      this.log(ch, '쓰러졌다. Lv ' + lost.level + '에서 1로 돌아가고, 가진 물건과 오르를 모두 잃고, 숙련도가 10% 줄었다.' + (lostOO.length ? ' 온리원 유물도 잃었다.' : ''));
    }
    ch.raidProtectUsed = ch.raidProtectUsed || false;
    O.breakout.died(this, ch, protect);
    this.send(ch.id, { t: 'dead', protect: protect, by: m ? m.name : '환경', lostOO: lostOO });
    this.pushChar(ch);
    this.save();
  };

  // ---------------- non-combat skill effects ----------------
  H._utility = function (ch, inst, av, skill, fx) {
    var now = Date.now(), self = this;
    if (!fx.party) { // the character carries these, for exactly as long as the skill says, and the avatar only what the sheet does not know; a second use renews them
      ch.buffs = ch.buffs.filter(function (b) { return b.src !== skill.id; }); av.buffs = av.buffs.filter(function (b) { return b.src !== skill.id || b.key === 'aggro'; });
      fx.mods.forEach(function (md) { if (md.v != null) ch.buffs.push({ key: md.key, v: md.v, until: now + (md.dur || fx.dur || 600) * 1000, src: skill.id }); });
    }
    var kind = fx.utilKind;
    var prof = { craft: 'smithing', gather: 'harvest', econ: null, research: 'research', art: 'performance', social: 'firstaid', misc: null }[kind];
    if (kind === 'research') { O.worldEvents.reveal(this, ch, inst); }
    if (kind === 'econ' && /입·?출금|예금|원장|계좌/.test(skill.detail)) this.send(ch.id, { t: 'ui', kind: 'bank' });
    if (kind === 'econ' && /경매|입찰/.test(skill.detail)) this.send(ch.id, { t: 'ui', kind: 'auction', list: O.worldEvents.auctionList(this) });
    if (kind === 'craft') this.send(ch.id, { t: 'ui', kind: 'craft', station: 'field' });
    if (kind === 'art' && /연주|공연|선율|노래/.test(skill.detail)) { this.addCounter(ch, 'perform', 1); }
    if (/내구도[^0-9]{0,6}(\d+)%\s*(?:즉시\s*)?복구/.test(skill.detail)) {
      var pct = +skill.detail.match(/내구도[^0-9]{0,6}(\d+)%/)[1] / 100;
      inst.alliesNear(av, 12).forEach(function (a) { var c = self.state.chars[a.id]; if (c && c.equip.weapon && c.equip.weapon.maxDur) { c.equip.weapon.dur = Math.min(c.equip.weapon.maxDur * 1.2, c.equip.weapon.dur + c.equip.weapon.maxDur * pct); self.refresh(c); } });
    }
    if (skill.id === 'guide.a1') { ch.protectGiveUntil = now + 1800000; inst.alliesNear(av, 10).forEach(function (a) { var c = self.state.chars[a.id]; if (c && c !== ch) c.protectUntil = now + 1800000; }); ch.protectUntil = ch.protectUntil || 0; }
    if (skill.id === 'hotelier.a2') inst.alliesNear(av, 10).forEach(function (a) { var c = self.state.chars[a.id]; if (c) c.innBuffUntil = now + BLESSED; });
    if (skill.id === 'sharpener.a1' || /한계\s*돌파/.test(skill.detail)) { var w = ch.equip.weapon; if (w && w.maxDur) { w.dur = Math.round(w.maxDur * 1.2); this.refresh(ch); } }
    if (/공명\s*개방/.test(skill.detail) || /공명 개방/.test(skill.name)) ch.resonanceUntil = now + (fx.dur || 20) * 1000;
    if (prof) this.lifeAction(ch, { base: 80, grade: Math.max(1, inst.sub.depth), prof: prof, pro: true, why: skill.name });
    this.addProf(ch, 'job:' + ch.job, T.profGain.jobCast, Math.max(1, inst.sub.grade || 1));
    this.refresh(ch); this.checkDiscovery(ch);
  };

  // ---------------- appraisal (VI: only-one sealed until appraised) ----------------
  // tycoon a2: system commerce tax (2%) on other players' crafting/trading in districts where a tycoon owns property
  H._commerceTax = function (ch, value) {
    var self = this, reg = subById[ch.sub].region;
    this.state.tycoonTax = this.state.tycoonTax || {};
    Object.keys(this.state.chars).forEach(function (k) {
      var t = self.state.chars[k];
      if (t === ch || t.job !== 'tycoon' || !t.house || subById[t.house.sub || 'r1_1'].region !== reg) return;
      self.state.tycoonTax[t.id] = (self.state.tycoonTax[t.id] || 0) + Math.max(1, Math.round(value * 0.02));
    });
  };
  H._appraise = function (ch, npc, self) {
    var it = [ch.equip.oo].concat(ch.inv).find(function (x) { return x && x.onlyOne && x.sealed; });
    if (!it) return this.toast(ch.id, '감정할 물건이 없다.', 'info');
    var fee = self ? 0 : 200; if (ch.or < fee) return this.toast(ch.id, '감정료 200 오르가 모자라다.', 'bad');
    ch.or -= fee; it.sealed = false;
    this.toast(ch.id, C.items['oo_' + it.onlyOne].name + '의 봉인이 풀렸다! 유물의 힘이 깨어났다.', 'rare');
    this.refresh(ch);
  };

  // ---------------- party: hired adventurers (server/companions.js) and other players (server/party.js) ----------------
  H.party = function (ch, m) {
    if (m.do === 'hire') return O.companions.hire(this, ch, m);
    if (m.do === 'dismiss') return O.companions.dismiss(this, ch, m.id);
    O.party.op(this, ch, m);
  };
  H.chat = function (ch, m) {
    var text = String(m.text || '').slice(0, 200); if (!text) return;
    var self = this, sub = ch.sub;
    this.broadcast({ t: 'chat', from: ch.name, text: text, ch: m.ch || 'map' }, function (s) { var c = self.state.chars[s.charId]; return m.ch === 'world' || (c && c.sub === sub); });
  };
  H.guardian = function (ch) { O.worldEvents.usePower(this, ch); };
  // only-one artifact active gimmick (VI-3 / XVII §5.3): rules in shared/sim/onlyone.js, world effects here
  H.ooPower = function (ch) {
    var self = this, av = this.avatarOf(ch), inst = this.instances[ch.sub]; if (!av || !inst || av.dead) return;
    var api = {
      repairParty: function (a) { inst.alliesNear(a, 12).forEach(function (x) { var c = self.state.chars[x.id], w = c && c.equip.weapon; if (w && w.maxDur && w.dur < w.maxDur) { w.dur = w.maxDur; self.refresh(c); } }); },
      copySkill: function (a) { // another job's active skill: from a nearby ally, else any combat job's
        var pool = [];
        inst.alliesNear(a, 30).forEach(function (x) { var c = self.state.chars[x.id]; if (c && c.job && c.job !== ch.job) pool = pool.concat(O.derive.activeSkills(c)); });
        if (!pool.length) pool = O.DATA.skills.filter(function (s) { var j = O.prog.jobById[s.job]; return /^a/.test(s.slot) && j && j.kind === 'combat' && s.job !== ch.job; }).map(function (s) { return s.id; });
        var id = pool[Math.floor(Math.random() * pool.length)];
        ch.copied = { id: id, until: Date.now() + 60000 }; self.refresh(ch);
        return O.DATA.skills.find(function (s) { return s.id === id; }).name;
      },
      openChests: function () { return O.worldEvents.openLocked(self, ch, inst, 'atlantis'); },
      reveal: function (a) { inst.alliesNear(a, 40).forEach(function (x) { var c = self.state.chars[x.id]; if (c) O.worldEvents.reveal(self, c, inst); }); inst.monsters.forEach(function (m) { m.stealthUntil = 0; }); },
      forecast: function () {
        var h = Math.floor(Date.now() / 3600000);
        return '[황금 주판 시세 예측] ' + O.DATA.world.realms.map(function (r) { return r.name + ' ' + [0, 1, 2].map(function (k) { return (O.econ.tradeRate(r.id, h + k) * 100).toFixed(0) + '%'; }).join('→'); }).join(' · ') + ' (지금→1시간 후→2시간 후 무역품 매입가)';
      },
      blink: function (a, dx) { a.x = Math.max(1, Math.min(inst.map.w - 2, a.x + dx)); self.send(ch.id, { t: 'tp', x: a.x, y: a.y }); },
      updraft: function () { self.send(ch.id, { t: 'power', p: 'updraft' }); }
    };
    var msg = O.onlyone.power(inst, av, api);
    if (msg) this.toast(ch.id, msg, 'good');
  };
  H.auction = function (ch, m) { O.worldEvents.auctionOp(this, ch, m); };
  H.activity = function (ch, m) { O.worldEvents.activity(this, ch, m); };
  H.timewarp = function (ch, m) { if (!this.opts.offline) return; O.time.offset += (m.hours || 1) * T.time.dayMs / 24; this.clock = O.time.now(); this.toast(ch.id, '시간이 흘렀다… ' + O.time.label(subById[ch.sub].realm, this.clock), 'info'); };
  H.journalRead = function (ch) { this.send(ch.id, { t: 'journal', list: ch.journal }); };
  // postman: deliver items / Or / letters to any character remotely; recipients collect from their bag's post list
  H.mail = function (ch, m) {
    ch.inbox = ch.inbox || [];
    if (m.do === 'take') {
      var p = ch.inbox[m.idx]; if (!p) return;
      if (p.item && !this.give(ch, p.item.id, p.item.n || 1, p.item)) return this.toast(ch.id, '가방이 가득 찼다.', 'bad');
      ch.or += p.or || 0; ch.inbox.splice(m.idx, 1); return this.pushChar(ch);
    }
    if (m.do !== 'send') return;
    if (ch.job !== 'postman') return this.toast(ch.id, '편지와 소포는 우체부만 부칠 수 있다.', 'bad');
    var self = this, name = String(m.to || '').trim();
    var t = Object.keys(this.state.chars).map(function (k) { return self.state.chars[k]; }).find(function (c) { return c.name === name; });
    if (!t || t === ch) return this.toast(ch.id, '받는 사람을 찾을 수 없다.', 'bad');
    t.inbox = t.inbox || [];
    if (t.inbox.length >= 30) return this.toast(ch.id, t.name + '의 우편함이 가득 찼다.', 'bad');
    var post = { from: ch.name, at: Date.now(), text: String(m.text || '').slice(0, 120) };
    if (m.idx != null) {
      var it = inv(ch, m.idx); if (!it || it.onlyOne) return this.toast(ch.id, '보낼 수 없는 물건이다.', 'bad');
      var n = Math.max(1, Math.min(it.n || 1, m.n || it.n || 1));
      post.item = Object.assign({}, it, { n: n });
      it.n = (it.n || 1) - n; if (!(it.n > 0)) ch.inv.splice(m.idx, 1);
    }
    var or = Math.max(0, Math.min(ch.or, Math.floor(+m.or || 0)));
    if (or) { ch.or -= or; post.or = or; }
    if (!post.item && !post.or && !post.text) return this.toast(ch.id, '보낼 내용이 없다.', 'bad');
    t.inbox.push(post);
    this.addCounter(ch, 'mail_sent', 1);
    this.lifeAction(ch, { base: 60, grade: 2, why: '원격 배송' });
    this.toast(ch.id, t.name + '에게 우편을 보냈다.', 'good'); this.toast(t.id, ch.name + '에게서 우편이 왔다. 가방에서 열어 보자.', 'good');
    this.pushChar(ch); this.pushChar(t);
  };
  H.mailbox = function (ch, m) { // postman's registered mailbox: safe from death
    if (ch.job !== 'postman') return this.toast(ch.id, '등기 우편함은 우체부만 쓸 수 있다.', 'bad');
    ch.mailbox = ch.mailbox || [];
    if (m.do === 'store') { var it = inv(ch, m.idx); if (!it || it.onlyOne) return; ch.mailbox.push(it); ch.inv.splice(m.idx, 1); }
    if (m.do === 'take') { var it2 = ch.mailbox[m.idx]; if (!it2) return; ch.inv.push(it2); ch.mailbox.splice(m.idx, 1); }
    this.pushChar(ch);
  };
  return H;
})();
