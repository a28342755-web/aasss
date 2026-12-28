// Sim -> world glue: kills (EXP v2.64 table, party share, loot & Or), proficiency/behaviour-tag accrual on every valid
// hit/guard/dodge, durability wear, death penalty with job/passive exemptions, pickups, Or-cost skills, utility skills.
var O = globalThis.O || (globalThis.O = {});

O.serverHooks = function (world) {
  var T = O.DATA.T, W = O.DATA.world, U = O.util, C = O.content;
  var subById = U.byId(W.subregions), jobById = U.byId(O.DATA.jobs.jobs), skillById = U.byId(O.DATA.skills);
  var LAST_TITLE = '절대공허를 잠재운 자';
  function chOf(av) { return av && !av.companion ? world.state.chars[av.id] : null; }
  var defLog = {};
  function defOk(ch, m) { // v2.64: repeated defence/dodge against the same target counts at most 5 times per 10 s
    var now = Date.now(), k = ch.id + ':' + (m && m.id || '-');
    var log = defLog[k] = (defLog[k] || []).filter(function (t) { return now - t < 10000; });
    if (log.length >= 5) return false;
    log.push(now); return true;
  }
  function grade(inst) { return Math.max(1, inst.sub.grade || 1); }

  function tagForHit(ch, av, m, hit) {
    var st = av.st, w = st.wtype, d = Math.abs(av.x - m.x);
    if (hit.summon) return ['T07', 'summonHit'];
    if (hit.proc) return null;
    if (w === 'unarmed') return ['T09', 'fistCombo'];
    if (st.aType === 'magic' && hit.skill) return ['T06', 'spellHit'];
    if (/신성|성화|정화|퇴마|빛/.test(hit.text || '') && (m.eco === 'undead' || m.eco === 'night')) return ['T08', 'holyHit'];
    if (w === 'bow' || (st.ranged && !hit.melee)) return d >= 12 ? ['T04', 'snipe'] : d >= 6 ? ['T04', 'rangedHit'] : ['T04', 'kiteShot'];
    if (hit.back && w === 'dagger') return ['T05', 'backCrit'];
    if (w === 'spear') return d >= 3 ? ['T03', 'tipHit'] : !av.onGround ? ['T03', 'airHit'] : ['T03', 'dashHit'];
    if (w === 'axe' || hit.kb) return ['T02', 'heavyHit'];
    if (w === 'sword') return ['T11', 'swordHit'];
    if (w === 'shield') return ['T01', 'aggroHold'];
    if (/덫|폭탄|투척/.test(hit.text || '')) return ['T10', 'toolHit'];
    return ['T02', 'heavyHit'];
  }

  return {
    onKill: function (inst, m, killer) {
      if (m.guard || m.warder || m.quarry) return []; // worth nothing: they come again every time they are called
      var g = m.grade, sub = inst.sub, clock = world.clock;
      var kch = killer ? world.state.chars[killer.companion ? killer.owner : killer.id] : null;
      if (kch && (m.wanted || m.poacher)) O.civic.onKill(world, kch, m, inst);
      if (kch) O.civic.onBeastKill(world, kch, m);
      // contributors: avatars that dealt damage, plus their party members in the same map. Players of one party share by contribution (server/party.js)
      var ids = Object.keys(m.dmgBy).filter(function (id) { return inst.avatars[id]; });
      var party = {}, group = function (a) { var w = a.guard && inst.avatars[a.owner] || a; return w.party || w.id; }; // what a guard does is whoever's called it
      ids.forEach(function (id) { var key = group(inst.avatars[id]); (party[key] = party[key] || []).push(id); });
      var loot = [], last = m.species === O.apeiron.ID, team = [], mine = null;
      Object.keys(party).forEach(function (key) {
        var members = [];
        for (var aid in inst.avatars) { var a = inst.avatars[aid]; if ((a.party || a.id) === key && !a.dead) members.push(a); }
        var men = members.filter(chOf); if (!men.length) return; // the guards at the walls
        var part = O.party.shares(inst, m, men), cut = O.party.cuts(part), many = men.length > 1; // hired adventurers make the party bigger, but what they did is their owner's
        if (many && killer && group(killer) === key) mine = { men: men, cut: cut };
        var said = many && g >= 3 && m.name + ' 기여도: ' + men.map(function (a, i) { return a.name + ' ' + Math.round(part[i] * 100) + '%'; }).join(', ');
        men.forEach(function (a, i) {
          var ch = chOf(a);
          var wkey = a.st.wtype === 'unarmed' ? 'unarmed' : a.st.wtype;
          var profLv = Math.max(O.prog.profLevel(ch, wkey), O.prog.maxCombatProf(ch));
          var support = !many && ch.job && jobById[ch.job].kind === 'special' && !m.dmgBy[a.id]; // among several players the shares see to it
          var exp = O.econ.combatExp(g, sub.depth, m.night || m.eco === 'night', members.length, profLv, ch.level, support);
          if (last) exp = Math.round(O.econ.combatExp(g, 2, false, members.length, profLv, ch.level, support) * 135 / 95); // 135M as the plan gives it, without the depth and night the common table adds
          team.push(a);
          world.addExp(ch, Math.round(exp * men.length * cut[i]), m.name + ' 처치', false, many ? Math.round(part[i] * 100) : null);
          if (many) { ch.partyPts = (ch.partyPts || 0) + part[i] * m.maxHp; if (said) world.toast(ch.id, said, 'info'); }
          world.addProf(ch, 'job:' + (ch.job || 'adventurer'), T.profGain.jobKill, g);
          world.addCounter(ch, 'kill:' + m.species, 1);
          ch.codex[m.species] = (ch.codex[m.species] || 0) + 1;
          if (g >= 3) world.addCounter(ch, 'boss_g3', 1);
          if (g >= 5 && m.boss && !m.minion && !ch.flags['g5:' + sub.id]) {
            ch.flags['g5:' + sub.id] = 1;
            if (!last && !O.apeiron.missing(ch).length) { world.log(ch, '궁극 보스를 모두 쓰러뜨렸다. 타르타로스 맨 밑, 아페이론의 공허 구덩이에서 무언가 눈을 뜬다.'); world.toast(ch.id, '타르타로스 맨 밑에서 공허가 눈을 뜬다…', 'rare'); }
          }
          if (m.raid) world.addCounter(ch, 'raid_kill', 1);
          O.handlers._questKill.call(world, ch, m);
          if (/타락|블라이트|섀도우 우드/.test(m.name) && sub.realm === 'erdeon') world.addCounter(ch, 'eco_restore', 1);
          if (m.name === '트레저 미믹' && (ch.counters.mimic_hit || 0) >= 3) { ch.flags.mimic_capture = 1; world.toast(ch.id, '트레저 미믹을 붙잡았다!', 'rare'); }
          if (a.hp < a.st.maxHP * 0.4) O.prog.addAS(ch, 'T02', 'lowHpKill', inst.time);
          world.checkDiscovery(ch);
        });
      });
      // species grudge (III-4): mass slaughter remembered by the pack leader
      inst.grudge[m.species] = (inst.grudge[m.species] || 0) + 1;
      // loot: Or (G1 0~1 suppressed), by-products, materials, rare drops; night/void drop rate x2
      var luck = killer && killer.st ? 1 + killer.st.drop + O.combat.modSum(killer, 'drop', inst.time) / 100 : 1;
      var dropMul = (m.night || (clock.voidNight && clock.voidNight.active) ? 2 : 1) * luck;
      var r = Math.random;
      var or = last ? 0 : O.econ.monsterOr(g, r);
      if (or > 0) loot.push({ item: null, or: or });
      if (last) { // 3,500~5,000 Or shared out, the finest void shards and a title of their own
        var pay = O.party.whole(3500 + Math.floor(r() * 1501), O.party.cuts(O.party.shares(inst, m, team)));
        team.forEach(function (a, i) {
          var ch = chOf(a);
          loot.push({ item: null, or: pay[i], owner: ch.id }, { item: 'mat_voidshard_5', n: 3, owner: ch.id });
          if (ch.titles.indexOf(LAST_TITLE) < 0) { ch.titles.unshift(LAST_TITLE); world.log(ch, '칭호: ' + LAST_TITLE); world.toast(ch.id, '칭호 「' + LAST_TITLE + '」을(를) 얻었다!', 'rare'); }
          world.log(ch, '절대공허 아페이론을 쓰러뜨렸다.'); world.refresh(ch);
        });
        world.broadcast({ t: 'msg', text: (team[0] ? team[0].name + (team.length > 1 ? ' 일행' : '') + '이(가) ' : '') + '절대공허 아페이론을 쓰러뜨렸다! 공허가 물러간다.', kind: 'rumor' });
      }
      if (r() < 0.55 * dropMul) loot.push({ item: 'mob_' + m.species, n: 1, inst: { grade: g } });
      var rr = T.monsterGrades[g].rare;
      if (r() < (rr[0] + r() * (rr[1] - rr[0])) * dropMul) loot.push({ item: 'rare_' + m.species, n: 1, inst: { grade: g } });
      if (m.cls.beast || m.cls.body === 'serpent' || m.cls.body === 'boss_dragon') loot.push({ item: '_corpse', n: 1 });
      if (/자동인형/.test(m.name) && r() < 0.6) loot.push({ item: 'mat_automaton_scrap', n: 1 });
      if (g === 1 && r() < 0.015) loot.push({ item: 'wpn_' + U.pick(r, Object.keys(T.weapons)) + '_1', n: 1 });
      if (g === 2 && r() < 0.02) loot.push({ item: 'wpn_' + U.pick(r, Object.keys(T.weapons)) + '_2', n: 1 });
      if (g >= 4) { loot.push({ item: 'rare_' + m.species, n: 1 + Math.floor(r() * 2), inst: { grade: g } }); }
      if (O.onlyone.on(killer) === 'ceres_scythe' && r() < 0.3) loot.push({ item: 'mat_herb_' + Math.min(5, sub.depth + 1), n: 1 });
      var out = [];
      loot.forEach(function (l) {
        if (l.item === '_corpse') { O.worldEvents.addCorpse(world, inst, m); return; }
        if (mine && !l.owner) { // whoever of the party picks it up: money goes out in parts, a thing to the one it is drawn for
          if (l.or) { l.cut = {}; O.party.whole(l.or, mine.cut).forEach(function (n, i) { l.cut[mine.men[i].id] = n; }); }
          else l.win = mine.men[O.party.draw(mine.cut)].id;
        }
        out.push(l);
      });
      return out;
    },
    onPlayerHit: function (inst, av, m, hit, dmg, crit) {
      if (m.quarry) return O.prison.struck(world, inst, av, m, dmg);
      var ch = chOf(av); if (!ch) return;
      var g = m.grade, st = av.st;
      var wkey = st.wtype === 'unarmed' ? 'unarmed' : st.wtype;
      if (!hit.proc && !hit.summon) world.addProf(ch, wkey, hit.skill ? T.profGain.weaponSkill : T.profGain.weaponHit, g);
      if (st.aType === 'magic' && hit.skill) world.addProf(ch, 'magic', T.profGain.weaponSkill, g);
      if (hit.skill) O.prog.addSkillProf(ch, hit.skill, m.boss ? 2 : 1);
      var tag = tagForHit(ch, av, m, hit);
      if (tag) O.prog.addAS(ch, tag[0], tag[1], inst.time, m.id);
      if (hit.kb) O.prog.addAS(ch, 'T02', 'knockback', inst.time, m.id);
      var w = ch.equip.weapon;
      if (w && !hit.proc && !hit.summon && O.econ.wear(w, 'hit')) { if (w.dur === Math.floor(w.maxDur * 0.2)) world.toast(ch.id, '무기가 곧 망가질 것 같다. 고쳐야 한다.', 'bad'); world.refresh(ch); }
      av.rage = Math.min(100, (av.rage || 0) + 2);
      av.ki = Math.min(100, (av.ki || 0) + 1);
    },
    onPlayerHurt: function (inst, av, m, dmg, guarded, just) {
      var ch = chOf(av); if (!ch) return;
      var g = m.grade || 1;
      if (dmg > 0) O.dragon.hurt(av);
      if (defOk(ch, m)) world.addProf(ch, 'defense', guarded ? (just ? T.profGain.defParry : T.profGain.defGuard) : T.profGain.defHit, g, just ? T.frames.justGuard.profMult : 1);
      if (m.name === '트레저 미믹' && av.hp > 0) { world.addCounter(ch, 'mimic_hit', 1); world.checkDiscovery(ch); }
      av.rage = Math.min(100, (av.rage || 0) + Math.round(dmg / Math.max(1, av.st.maxHP) * 200));
    },
    onGuard: function (inst, av, m, just) {
      var ch = chOf(av); if (!ch) return;
      O.prog.addAS(ch, 'T01', just ? 'justGuard' : 'guard', inst.time, m.id);
      if (just && av.st.wtype === 'sword') O.prog.addAS(ch, 'T11', 'parry', inst.time, m.id);
      if (just && av.st.wtype === 'unarmed') O.prog.addAS(ch, 'T09', 'counter', inst.time, m.id);
      var sh = ch.equip.offhand && ch.equip.offhand.wtype === 'shield' ? ch.equip.offhand : ch.equip.weapon && ch.equip.weapon.wtype === 'shield' ? ch.equip.weapon : null;
      if (sh && O.econ.wear(sh, 'guard')) world.refresh(ch);
    },
    onDodge: function (inst, av, m) {
      var ch = chOf(av); if (!ch || !m) return;
      if (defOk(ch, m)) world.addProf(ch, 'defense', T.profGain.defGuard, m.grade || 1);
      O.prog.addAS(ch, 'T05', 'iframeDodge', inst.time, m.id);
    },
    onCombo: function (inst, av, m, c) {
      var ch = chOf(av); if (!ch) return;
      O.prog.addAS(ch, 'T06', 'combo', inst.time);
      world.addCounter(ch, 'combo:' + c.id, 1);
    },
    onCast: function (inst, av, skill, fx) {
      var ch = chOf(av); if (!ch) return;
      world.addProf(ch, 'job:' + ch.job, T.profGain.jobCast, grade(inst));
      O.prog.addSkillProf(ch, skill.id, 1);
      if (fx.summon) O.prog.addAS(ch, 'T07', 'multiCommand', inst.time);
      if (fx.healPct || fx.healS || fx.hot) O.prog.addAS(ch, 'T08', 'heal', inst.time);
      if (fx.cleanse) O.prog.addAS(ch, 'T08', 'cleanse', inst.time);
      if (fx.deploy || fx.trap) O.prog.addAS(ch, fx.trap ? 'T10' : 'T12', fx.trap ? 'trap' : 'deploy', inst.time);
      if (/스캔|분석|약점|간파/.test(skill.detail)) O.prog.addAS(ch, 'T12', 'scan', inst.time);
      if (fx.party && !fx.S) O.prog.addAS(ch, 'T12', 'partyBuff', inst.time);
      if (fx.teleport && ch.job && jobById[ch.job].family === 'mage') O.prog.addAS(ch, 'T06', 'blinkDodge', inst.time);
      if (fx.stealth) O.prog.addAS(ch, 'T05', 'stealthOpen', inst.time);
      // AoE in a safe zone damages buildings / businesses (III vandalism)
      if (inst.sub.kind === 'safe' && fx.radius && fx.S > 0) O.handlers._vandal.call(world, ch, inst);
    },
    subdue: function (inst, av, m) { return O.prison.subdue(world, inst, av, m); }, // guards and warders take people alive
    spare: function (inst, av) { var ch = chOf(av); return !!ch && O.prison.spare(world, ch, inst, av); },
    onDeath: function (inst, av, m) {
      if (av.companion) { O.companions.died(world, inst, av); return; }
      var ch = chOf(av); if (!ch) return;
      O.handlers._death.call(world, ch, inst, m);
    },
    onPickup: function (inst, av, d) {
      var ch = chOf(av);
      if (!ch) return false;
      var ours = d.party && d.party === av.party, to = ours && world.charById(d.win) || ch; // someone else who comes later takes it all
      if (d.or) {
        var cut = ours && d.cut; if (!cut) { cut = {}; cut[ch.id] = d.or; }
        Object.keys(cut).forEach(function (id) { var c = world.charById(id); if (!c || !cut[id]) return; c.or += cut[id]; world.send(id, { t: 'loot', or: cut[id] }); world.pushChar(c); });
        return true;
      }
      var kept = world.give(to, d.item, d.n, d.inst);
      if (!kept && to !== ch) { to = ch; kept = world.give(ch, d.item, d.n, d.inst); } // no room in the winner's bag
      if (!kept) { if (!d.warned) { world.toast(ch.id, '가방이 가득 찼다.', 'bad'); d.warned = 1; } return false; }
      if (d.item === 'mat_automaton_scrap') { to.collect.mat_automaton_scrap = (to.collect.mat_automaton_scrap || 0) + 1; world.checkDiscovery(to); }
      world.send(to.id, { t: 'loot', item: d.item, n: d.n, grade: d.inst && d.inst.grade });
      if (to !== ch) world.send(ch.id, { t: 'loot', item: d.item, n: d.n, who: to.name });
      world.pushChar(to);
      return true;
    },
    payOr: function (av, n) { var ch = chOf(av); if (!ch || ch.or < n) return false; ch.or -= n; world.pushChar(ch); return true; },
    loseOrPct: function (av, pct) { var ch = chOf(av); if (!ch) return; ch.or -= Math.floor(ch.or * pct); world.pushChar(ch); },
    collect: function (av, item, n, msg) { var ch = chOf(av); if (!ch) return; world.give(ch, item, n); if (msg) world.toast(ch.id, msg, 'rare'); world.pushChar(ch); },
    onUtility: function (inst, av, skill, fx) {
      var ch = chOf(av); if (!ch) return;
      O.handlers._utility.call(world, ch, inst, av, skill, fx);
    },
    revive: function (inst, av, fx) {
      for (var id in inst.avatars) { var a = inst.avatars[id]; if (a.dead && a.companion && a.party === av.party) { a.dead = false; a.hp = a.st.maxHP * 0.4; inst.emit({ t: 'heal', id: a.id, v: Math.round(a.hp), x: a.x, y: a.y - 1.8 }); } }
    },
    onTrap: function (inst, av) { var ch = chOf(av); if (ch) O.prog.addAS(ch, 'T10', 'trap', inst.time); },
    // skills whose effect is on the world rather than in combat
    refuse: function (inst, av, skill) { // why this skill cannot be used here and now
      var ch = chOf(av), no = ch && (O.breakout.refuse(world, ch, inst, av, skill) || O.guards.refuse(world, ch, inst, av, skill)); if (no) world.toast(ch.id, no, 'bad');
      return no;
    },
    onSkillDone: function (inst, av, skill) {
      var ch = chOf(av); if (!ch) return;
      var now = Date.now();
      O.dragon.done(inst, av, skill, function (msg) { world.send(ch.id, msg); });
      if (skill.id === 'thief.a2') { // 함정·자물쇠 해체: +35% for 15 s, tries the nearest chest at once
        ch.lockpickUntil = now + 15000;
        var c = (inst.extraNodes || []).find(function (n) { return /chest/.test(n.type) && Math.abs(n.x - av.x) < 3; });
        if (c) O.worldEvents.openChest(world, ch, inst, c, av, O.derive.sheet(ch), null);
      }
      if (skill.id === 'appraiser.a1') O.handlers._appraise.call(world, ch, null, true); // 직접 감정: 수수료 없음
      O.guards.done(world, ch, inst, av, skill); O.breakout.done(world, ch, inst, av, skill);
      if (skill.id === 'jongleur.a3' && inst.sub.kind === 'safe') { // 거리 기예: 팁 1~8 Or, 마을당 인게임 하루 3회, 치안 불만도 완화
        var tk = 'tips:' + inst.sub.id + '@' + Math.floor(now / T.time.dayMs);
        if ((ch.flags[tk] || 0) < 3) { ch.flags[tk] = (ch.flags[tk] || 0) + 1; var tip = 1 + Math.floor(Math.random() * 8); ch.or += tip; world.toast(ch.id, '관중이 팁 ' + tip + ' 오르를 던졌다!', 'good'); }
        world.state.security[inst.sub.region] = Math.min(100, (world.state.security[inst.sub.region] || 50) + 2);
        world.addCounter(ch, 'popularity', 1); world.pushChar(ch);
      }
      if (skill.id === 'jongleur.a2') { // 공중 캐치: nearest ally (or self) is caught — fall damage nullified, move +20% for 3 s
        var tgt = inst.alliesNear(av, 9).filter(function (a) { return a !== av && !a.dead; }).sort(function (a, b) { return Math.abs(a.x - av.x) - Math.abs(b.x - av.x); })[0] || av;
        tgt.fallImmuneUntil = inst.time + 3; tgt.buffs.push({ key: 'moveSpd', v: 20, until: inst.time + 3, src: skill.id });
      }
      if (skill.id === 'tycoon.a1') world.send(ch.id, { t: 'ui', kind: 'house', data: O.handlers._houseInfo.call(world, ch) });
      if (skill.id === 'tycoon.a2') { world.state.tycoonTax = world.state.tycoonTax || {}; var due = world.state.tycoonTax[ch.id] || 0; world.state.tycoonTax[ch.id] = 0; ch.or += due; world.toast(ch.id, due ? '상업세 ' + due + ' 오르를 거두었다.' : '아직 거둘 상업세가 없다.', due ? 'good' : 'info'); world.pushChar(ch); }
      if (skill.id === 'tycoon.a3') { var hs = ch.house && O.mapgen.build(ch.house.sub || ch.sub).sub; (world.state.prosper = world.state.prosper || {})[(hs || inst.sub).region] = now + 1800000; world.toast(ch.id, '상업지구에 돈이 돈다! 30분 동안 걸작이 더 잘 나오고 사람도 더 모인다.', 'good'); }
      if (skill.id === 'cartographer.a2') inst.alliesNear(av, 20).forEach(function (a) { var c2 = chOf(a); if (c2) { c2.shortcutPass = now + 15000; world.toast(c2.id, '비밀 지름길이 15초 동안 열렸다!', 'good'); world.pushChar(c2); } });
      if (skill.id === 'constable.a1') { // 수배범 추적망: wanted outlaws in this region + wanted players online
        var reg = inst.sub.region, seen = [];
        for (var id in world.instances) { var o = world.instances[id]; if (o.sub.region === reg) o.monsters.forEach(function (m) { if (m.wanted && !m.dead) seen.push(m.name + ' (' + o.sub.name + ')'); }); }
        for (var k in world.state.chars) { var w = world.state.chars[k]; if (w !== ch && world.sessionOf(w.id) && O.civic.worstStage(w) <= -3 && !(world.avatarOf(w) || {}).mimic) seen.push(w.name + ' (' + O.mapgen.build(w.sub).sub.name + ')'); }
        world.toast(ch.id, seen.length ? '수배범이 있는 곳: ' + seen.join(', ') : '이 고장에는 수배범이 없다.', 'rumor');
      }
    }
  };
};
