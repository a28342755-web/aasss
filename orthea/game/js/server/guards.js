// The town's guards on the people's side, and what the skills that speak of guards do. Those who come for a wanted person are
// monsters (events.js, callGuards); these fight beside people and are moved like hired adventurers (companions.js).
var O = globalThis.O || (globalThis.O = {});

O.guards = (function () {
  var T = O.DATA.T, W = O.DATA.world, regById = O.util.byId(W.regions), seq = 0;
  var KIND = (W.monsters.filter(function (m) { return /친위대/.test(m.name); })[0] || W.monsters[0]).id; // people in armour: '가드' would pick a skeleton

  function each(inst, f) { for (var id in inst.avatars) f(inst.avatars[id], id); }
  function tell(world, inst, text, kind) { each(inst, function (a, id) { if (!a.companion) world.toast(id, text, kind); }); }
  function has(av, id) { return (av.passives || []).some(function (p) { return p.id === id; }); }
  function close(a, b, r) { return Math.abs(a.x - b.x) <= r && Math.abs(a.y - b.y) <= r; }
  function faction(inst) { return regById[inst.sub.region].faction; }

  // ---------------- guards who help ----------------
  // o: x, y; until (inst.time); A; reach (of each another, so that they do not stand in one another); and either owner and slot (called by someone) or post (stands at the wall in a raid)
  function add(inst, o) {
    var k = O.monsters.statsFor(2, inst.sub.depth, 'plain', inst.sub, '경비병'), st = O.companions.sheet({ level: 1, family: 'knight', job: null }).st;
    st.A = o.A || k.atk; st.R = k.R; st.maxHP = k.hp * (o.post ? 2 : 1); st.hitTime = 1.9; st.range = o.reach;
    O.sim.addAvatar(inst, { id: 'guard' + (++seq), name: '경비병', companion: true, guard: KIND, owner: o.owner, slot: o.slot, post: o.post, until: o.until, job: null, look: {}, skills: [], passives: [],
      party: 'guards', // of their own: nobody's share of a kill gets smaller through them
      x: o.x, y: o.y, facing: 1, vx: 0, vy: 0, w: 0.9, h: 2.2, st: st, own: st, synced: null, hp: st.maxHP, mp: st.maxMP, end: st.maxEND, weaponId: 'sword', weaponGrade: 1, level: 1 });
  }
  function leave(inst, id) { each(inst, function (a, k) { if (a.guard && (id ? a.owner === id : a.post)) O.sim.removeAvatar(inst, k); }); } // those this person called; without one, those at the walls
  function call(world, ch, inst, av) { // two, for twenty seconds, in front of whoever called
    if (O.rep.wantedIn(ch, faction(inst)) || inst.monsters.some(function (m) { return m.guard === ch.id && !m.dead; })) return world.toast(ch.id, '경비병은 쫓기는 사람을 돕지 않는다.', 'bad');
    leave(inst, ch.id);
    [3.5, 4.5].forEach(function (n, i) { add(inst, { owner: ch.id, slot: -n, reach: 2 + i * 1.2, x: Math.max(1, Math.min(inst.map.w - 1, av.x - av.facing * (1 + i))), y: av.y - 0.01, until: inst.time + 20 }); });
    world.toast(ch.id, '경비병 두 명이 20초 동안 함께 싸운다.', 'good');
  }
  function stand(inst, side, off, until) { // side: -1 the left wall, 1 the right; off: m outside it. As strong as the raiders are tough, so that two at each wall need about two minutes for a wave
    var x = inst.map.w * (0.5 + side * 0.22) + side * off, old = null;
    each(inst, function (a) { if (a.post && a.post.side === side && a.post.off === off) old = a; });
    if (old) { old.hp = old.st.maxHP; old.until = until; return; }
    add(inst, { x: x - side * 3, y: inst.map.surfAt(x - side * 3) - 0.01, A: inst.raid.hp * 0.025, reach: { 1.5: 3.2, 2.8: 2, 4.1: 2.6 }[off], until: until, post: { side: side, off: off, x: x, y: inst.map.surfAt(x), facing: 0 } });
  }
  function muster(inst) { [-1, 1].forEach(function (side) { stand(inst, side, 1.5); stand(inst, side, 2.8); }); } // for every wave, rested
  function lure(inst, m) { // a raider with nobody to fight goes for the nearest of them
    var g = null; each(inst, function (a) { if (a.post && !a.dead && (!g || Math.abs(a.x - m.x) < Math.abs(g.x - m.x))) g = a; });
    if (g) m.threat[g.id] = m.threat[g.id] || 1;
  }
  function fell(inst, av) { // the post is filled again after 15 s, as long as the raid lasts
    var p = av.post, raid = inst.raid; O.sim.removeAvatar(inst, av.id);
    if (p) inst.later(15, function () { if (raid && inst.raid === raid && !(av.until <= inst.time)) stand(inst, p.side, p.off, av.until); });
  }

  // ---------------- 은닉 암시장: a stall for outlaws, and a place guards do not see into ----------------
  function stall(world, ch, inst, av) {
    fold(world, inst, ch.id);
    var y = inst.map.surfBelow(av.x, av.y - 0.1), n = { id: inst.id + ':stall:' + ch.id, type: 'blackstall', by: ch.id, x: av.x, y: y, until: Date.now() + 600000 };
    inst.extraNodes.push(n); O.worldEvents.pushNodes(world, inst);
    inst.zones.push({ id: n.id, owner: ch.id, stay: 1, x: n.x, y: y, r: 3, until: Infinity, next: 0, S: 0, buffs: [], el: '암흑', name: '은닉 암시장', hide: 1 });
    each(inst, function (a, id) { var c = !a.companion && world.state.chars[id]; if (c && close(a, av, 10) && (c === ch || outlaw(c))) shop(world, c, n); });
  }
  function fold(world, inst, by) { // the stall of this person; without one, those whose time is up
    inst.extraNodes.filter(function (n) { return n.type === 'blackstall' && (by ? n.by === by : n.until < Date.now()); }).forEach(function (n) {
      inst.zones = inst.zones.filter(function (z) { return z.id !== n.id; }); O.worldEvents.dropNode(world, inst, n);
    });
  }
  function outlaw(ch) { return ch.bounty > 0 || O.civic.worstStage(ch) <= -3; }
  function shop(world, ch, n) {
    if (n.by !== ch.id && !outlaw(ch)) return world.toast(ch.id, '주인이 고개를 젓는다. 현상수배범과 무법자만 거래할 수 있다.', 'info');
    O.handlers._shopOpen.call(world, ch, O.civic.broker());
  }

  // ---------------- 범죄 목격담 삭제 ----------------
  function day() { return Math.floor((Date.now() + O.time.offset) / T.time.dayMs); }
  function grudges(ch, sub) { // [book, id] of everyone in this town who thinks ill of this person, the town's faction first
    var r = O.rep.ensure(ch), l = [[r.fac, regById[sub.region].faction]];
    W.npcs.forEach(function (n) { if (n.sub === sub.id) l.push([r.npc, n.id]); });
    return l.filter(function (g) { return O.rep.stageOf(g[0][g[1]] || 0) < 0; });
  }
  function client(world, ch, inst, av) { // whose deeds are to be forgotten: a guilty party member within 6 m, else the caster
    var l = inst.alliesNear(av, 6).filter(function (a) { var c = !a.companion && world.state.chars[a.id]; return c && (c.bounty > 0 || c.crime || O.prison.branded(c) || grudges(c, inst.sub).length); });
    return (l.filter(function (a) { return a !== av; })[0] || l[0] || {}).id;
  }
  function forget(world, ch, c, sub) {
    ch.flags['memory:' + sub.id] = day();
    c.bounty = 0; c.crime = null; c.brand = 0; grudges(c, sub).forEach(function (g) { g[0][g[1]] = O.rep.stageInfo(O.rep.stageOf(g[0][g[1]]) + 1).min; });
    O.worldEvents.dropGuards(world, c);
    if (c !== ch) world.toast(ch.id, c.name + '의 죄를 ' + sub.name + ' 사람들의 기억에서 지웠다.', 'good');
    world.toast(c.id, sub.name + ' 사람들이 당신의 죄를 잊었다. 현상금이 사라지고 적대가 한 단계 풀렸다.', 'good');
    world.log(c, sub.name + ' 사람들이 범죄를 잊었다.'); world.checkDiscovery(c); world.pushChar(ch); world.pushChar(c);
  }

  // ---------------- 완벽 의태 ----------------
  function unveil(world, ch, over) { // struck, dodged or too quick; over: the minute has passed
    var av = world.avatarOf(ch); if (!av || !av.mimic) return;
    if (av.stealthUntil === av.mimic) av.stealthUntil = 0;
    av.mimic = ch.mimicUntil = 0; world.toast(ch.id, over ? '위장이 풀렸다.' : '정체가 드러났다!', over ? 'info' : 'bad');
  }

  // ---------------- skills ----------------
  function calm(world, ch) { // no crime is done where peace holds
    var av = world.avatarOf(ch), on = !!av && O.combat.inZone(world.instances[ch.sub], av, 'calm');
    if (on) world.toast(ch.id, '여기서는 나쁜 짓을 할 수 없다.', 'bad');
    return on;
  }
  function refuse(world, ch, inst, av, skill) { // why it cannot be done here and now, if so: then nothing is spent on it
    var sub = inst.sub;
    if (skill.id === 'administrator.a1' && sub.kind !== 'safe') return '방어 시설은 마을에만 있다.';
    if (skill.id === 'master_prima_donna.a1' && inst.ariaUntil > Date.now()) return '이곳에는 아직 아리아의 여운이 남아 있다. ' + Math.ceil((inst.ariaUntil - Date.now()) / 60000) + '분 뒤에 다시 부를 수 있다.';
    if (skill.id === 'memory_eater.a2') {
      if (sub.kind !== 'safe') return '마을 사람들의 기억만 먹을 수 있다.';
      if (ch.flags['memory:' + sub.id] === day()) return '이 마을의 기억은 오늘 이미 먹었다.';
      if (!(av.client = client(world, ch, inst, av))) return '이 마을에는 지울 범죄 목격담이 없다.';
      if (ch.or < O.skillparse.get(skill).cost.Or) return '대가로 치를 오르가 모자라다.';
    }
  }
  var DONE = {
    // 호위 호출 신호탄
    'trader.a3': function (world, ch, inst, av) {
      if (ch.party) O.party.members(world, ch.party).forEach(function (c) { if (c !== ch) world.toast(c.id, ch.name + '이(가) 호위를 부른다! 위치: ' + inst.sub.name + ' ' + Math.round(av.x) + 'm 지점', 'bad'); });
      if (inst.raid || inst.monsters.some(function (m) { return !m.dead && !m.guard && (m.target === ch.id || m.threat[ch.id] > 0); })) call(world, ch, inst, av);
      else world.toast(ch.id, '뒤쫓는 적이 없다. 경비병은 습격을 받을 때만 달려온다.', 'info');
    },
    'administrator.a3': call, // 관할 구역 공무 명령: the weakening of intruders is in its numbers
    // 경비 호루라기: the party's part is in its numbers; guards are of no party
    'constable.a3': function (world, ch, inst, av) {
      each(inst, function (a) { if (a.guard && close(a, av, 9)) a.buffs.push({ key: 'Rpct', v: 18, until: inst.time + 8, src: 'constable.a3' }); });
      inst.monsters.forEach(function (m) { if (m.guard && m.guard !== ch.id && close(m, av, 9)) m.debuffs.push({ key: 'R', v: 0.18, until: inst.time + 8 }); });
    },
    // 방위 총동원령: half as many guards again, and the caster's order reaches everybody in the town, not the party alone
    'mayor.a2': function (world, ch, inst) {
      var until = inst.time + 60, src = 'mayor.a2';
      if (!inst.raid) return world.toast(ch.id, '습격이 없어 경비병은 제자리를 지킨다. 지휘 오라는 일행에게만 걸렸다.', 'info');
      stand(inst, -1, 4.1, until); stand(inst, 1, 4.1, until);
      each(inst, function (a) { if (!a.buffs.some(function (b) { return b.src === src; })) a.buffs.push({ key: 'Rpct', v: 15, until: until, src: src }, { key: 'dmgDealt', v: 15, until: until, src: src }); });
      inst.raid.contributors[ch.id] = 1;
      tell(world, inst, '방위 총동원령! 60초 동안 경비병이 두 명 늘고, 모두의 공격력과 방어력이 15% 오른다.', 'good');
    },
    // 야간 방어 시설 가동: a turret on each wall; a raider's blow is weaker for the wall in between (combat.js)
    'administrator.a1': function (world, ch, inst) {
      [0.28, 0.72].forEach(function (k) {
        var x = inst.map.w * k;
        inst.summons.push({ id: 's' + (inst.seq++), owner: ch.id, kind: 'turret', name: '경비 포탑', x: x, y: inst.map.surfAt(x), w: 0.8, h: 1, vx: 0, vy: 0, until: inst.time + 120, atkCd: 0, S: 1, range: 14, element: null, text: '화살 포탑', statuses: [] });
      });
      inst.fortUntil = inst.time + 120; if (inst.raid) inst.raid.contributors[ch.id] = 1;
      tell(world, inst, '[경보] 120초 동안 마을의 방어 시설이 돌아간다. 양쪽 성벽에 포탑이 서고, 습격대에게 받는 피해가 줄어든다.', 'good');
    },
    // 평화의 아리아
    'master_prima_donna.a1': function (world, ch, inst, av) {
      inst.ariaUntil = Date.now() + 600000;
      inst.zones.push({ id: 'z' + (inst.seq++), owner: ch.id, stay: 1, x: av.x, y: av.y, r: 12, until: inst.time + 12, next: 0, S: 0, buffs: [], hit: { skill: 'master_prima_donna.a1' }, name: '평화의 아리아', calm: 1, lull: 1 });
    },
    'broker.a1': stall,
    'broker.a3': function (world, ch, inst) { fold(world, inst, ch.id); },
    'memory_eater.a2': function (world, ch, inst, av) { forget(world, ch, world.charById(av.client) || ch, inst.sub); },
    'mimic.a1': function (world, ch, inst, av) {
      av.mimic = av.stealthUntil; ch.mimicUntil = Date.now() + (av.mimic - inst.time) * 1000;
      world.toast(ch.id, '보물상자로 위장했다. 공격이나 회피를 하거나 너무 빨리 움직이면 들킨다.', 'good');
    }
  };
  function done(world, ch, inst, av, skill) { if (DONE[skill.id]) DONE[skill.id](world, ch, inst, av); }

  function tick(world, inst) {
    var now = inst.time, sub = inst.sub;
    each(inst, function (av, id) {
      if (av.guard && av.until <= now) return O.sim.removeAvatar(inst, id);
      if (av.companion) return;
      if (av.mimic && (av.dead || av.mimic <= now)) unveil(world, world.state.chars[id], true);
      if (av.sought && has(av, 'broker.p2')) { // 위장 신분: told when they know this person, and when they no longer do
        var seen = inst.monsters.some(function (m) { return m.guard === id && !m.dead && m.target === id; });
        if (seen !== !!av.seen) { av.seen = seen; world.toast(id, seen ? '경비병이 당신을 알아봤다!' : '경비병이 당신을 놓쳤다.', seen ? 'bad' : 'good'); }
      }
    });
    if (now < (inst.guardsAt || 0)) return;
    inst.guardsAt = now + 1; fold(world, inst);
    // 안전지대 경비 계약: around the houses of a town where a hotelier owns one, nobody strikes and nobody is struck
    var home = inst.map.stations.filter(function (s) { return s.type === 'house'; })[0], cs = world.state.chars;
    if (!home || !Object.keys(cs).some(function (k) { return cs[k].job === 'hotelier' && cs[k].house && cs[k].house.sub === sub.id; })) return;
    var z = inst.zones.filter(function (o) { return o.ward; })[0];
    if (!z) inst.zones.push(z = { id: inst.id + ':ward', stay: 1, x: home.x, y: inst.map.surfAt(home.x), r: 4, next: 0, S: 0, buffs: [], el: '신성', name: '치안 결계', calm: 1, ward: 1 });
    z.until = now + 2;
  }
  return { KIND: KIND, has: has, leave: leave, muster: muster, lure: lure, fell: fell, shop: shop, unveil: unveil, calm: calm, refuse: refuse, done: done, tick: tick };
})();
