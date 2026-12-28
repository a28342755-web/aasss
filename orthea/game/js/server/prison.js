// Crime and punishment (prison system plan): who is taken alive and why, the sentence and the fine, what is kept from a prisoner, the days inside,
// the people there, and what follows someone out. How warders watch and how one breaks out is in server/breakout.js.
var O = globalThis.O || (globalThis.O = {});

O.prison = (function () {
  var T = O.DATA.T, W = O.DATA.world, U = O.util, C = O.content, R = T.prison, AT = O.DATA.prisons, MIN = 60000;
  var subById = U.byId(W.subregions), regById = U.byId(W.regions), npcById = U.byId(W.npcs);
  var OF = {}; Object.keys(AT).forEach(function (id) { OF[AT[id].realm] = id; }); // realm -> the prison of the power that rules it
  var HUNTERS = { constable: 1, bounty_hunter: 1, manhunter: 1 };
  var KIT = /^jail_/; // things that exist only inside
  var GOODS = { key: ['jail_key', '마스터키'], cloak: ['jail_cloak', '은신 망토'], bribe: [null, '교도관 매수 3분'] };

  function of(sub) { return OF[subById[sub].realm]; }
  var inside = O.prog.walled;
  function span(sec) { sec = Math.max(0, Math.round(sec)); var m = Math.floor(sec / 60), s = sec % 60; return (m ? m + '분' : '') + (m && s ? ' ' : '') + (s || !m ? s + '초' : ''); }
  function or(n) { return U.fmt(Math.round(n)) + ' 오르'; }
  function tell(world, ch, text, kind) { world.toast(ch.id, text, kind || 'info'); }
  function each(world, f) { for (var k in world.sessions) { var c = world.state.chars[world.sessions[k].charId]; if (c) f(c); } } // everyone who is playing just now

  // ---------------- the law ----------------
  function crime(ch) { return ch.crime && ch.crime.at > Date.now() - R.again.ms ? ch.crime : null; }
  function note(ch, grade, why) { var c = crime(ch); if (!c || c.grade <= grade) ch.crime = { grade: grade, why: why, at: Date.now() }; } // what they answer for once they are caught
  function wanted(ch) { return O.rep.stageOf(O.rep.guilt(ch)) <= -3 || !!(ch.jail && ch.jail.out); }
  function branded(ch) { return (ch.brand || 0) > Date.now(); }
  function vip(ch) { return !!(ch.record && ch.record.escapes); } // who broke out once is trusted below ground
  function ruleOf(world, at) { return (world.state.prisonRule || {})[at] || { fine: 1, bail: true }; } // a mayor's ordinance
  function sentence(world, ch, at, least) {
    var v = O.rep.guilt(ch), G = R.grades, g = Math.max(least || 1, ch.fugitive ? 3 : 1), k = 0;
    [2, 3].forEach(function (i) { var b = G[i].band; if (i >= g && v <= b[0]) { g = i; k = Math.min(1, (b[0] - v) / (b[0] - b[1])); } });
    var n = ((ch.record || {}).times || []).filter(function (t) { return t > Date.now() - R.again.ms; }).length, mul = Math.pow(R.again.mul, n);
    var base = Math.round(U.lerp(G[g].fine[0], G[g].fine[1], k) * ruleOf(world, at).fine);
    return { grade: g, left: G[g].min * 60 * mul, base: base, fine: Math.round(base * mul), again: n };
  }
  function collect(ch, sum) { // the purse, then the account; what is still open is worked off (seconds)
    var a = Math.min(Math.floor(ch.or), sum), b = Math.min(Math.floor(ch.bank || 0), sum - a);
    ch.or -= a; ch.bank = (ch.bank || 0) - b;
    return { paid: a + b, sec: Math.ceil((sum - a - b) / R.block.or) * R.block.min * 60 };
  }

  // ---------------- what is kept from a prisoner ----------------
  function put(ch, it) { // back into the bag, onto a like stack if there is one. A full bag is no reason to lose one's own things
    var d = C.items[it.id], like = d && d.stack && ch.inv.filter(function (o) { return o.id === it.id && (o.grade || 0) === (it.grade || 0) && C.alike(o, it); })[0];
    if (like) like.n += it.n; else ch.inv.push(it);
  }
  function hot(it) { return !!it.hot || !!(C.items[it.id] || {}).illegal && !it.clean; }
  function launder(world, ch) { // 밀수품 세탁: nobody can tell any more where these came from
    var l = ch.inv, n = l.filter(hot).length; ch.inv = [];
    l.forEach(function (it) { if (hot(it)) it.clean = 1; delete it.hot; put(ch, it); });
    tell(world, ch, n ? '훔친 물건과 밀수품 ' + n + '묶음의 흔적을 지웠다. 검문에 걸리지 않는다.' : '지울 흔적이 없다.', n ? 'good' : 'info'); world.pushChar(ch);
  }
  function impound(world, ch, at) { // stolen and smuggled goods are destroyed; a one-of-a-kind goes into the governor's own safe
    var old = ch.impound, K = ch.impound = { at: at, inv: old ? old.inv : [], equip: {}, vault: old ? old.vault : [] }, bad = 0, s;
    if (old) for (s in old.equip) K.inv.push(old.equip[s]);
    function take(it, slot) {
      if (KIT.test(it.id)) return;
      if (it.onlyOne) { K.vault.push(it); world.broadcast({ t: 'msg', text: '[암시장 소문] 온리원 「' + C.items[it.id].name + '」이(가) ' + AT[at].name + ' 소장 금고에 들어갔다.', kind: 'rumor' }); }
      else if (hot(it)) bad += it.n;
      else if (slot) K.equip[slot] = it; else K.inv.push(it);
    }
    ch.inv.forEach(function (it) { take(it); }); ch.inv = [];
    for (s in ch.equip) if (s !== 'fashion') { if (ch.equip[s]) take(ch.equip[s], s); delete ch.equip[s]; }
    ch.haul = null;
    return bad;
  }
  function giveBack(world, ch, what) { // what: 'goods', 'vault' or both
    var K = ch.impound, n = 0, s; if (!K) return 0;
    if (what !== 'vault') {
      K.inv.forEach(function (it) { put(ch, it); n++; }); K.inv = [];
      for (s in K.equip) { if (ch.equip[s]) put(ch, K.equip[s]); else ch.equip[s] = K.equip[s]; n++; } K.equip = {};
    }
    if (what !== 'goods') { K.vault.forEach(function (it) { if (ch.equip.oo) put(ch, it); else ch.equip.oo = it; n++; }); K.vault = []; }
    if (!K.inv.length && !K.vault.length && !Object.keys(K.equip).length) ch.impound = null;
    world.refresh(ch);
    return n;
  }
  function kitless(ch) { ch.inv = ch.inv.filter(function (it) { return !KIT.test(it.id); }); }

  // ---------------- caught ----------------
  function bind(inst, av, key, sec) { av.status[key] = inst.time + sec; inst.emit({ t: 'pstatus', id: av.id, k: key, until: av.status[key], dur: sec }); }
  // the blow of a guard or a warder that would leave less than a tenth of a life (combat.js, subdued)
  function subdue(world, inst, av, m) {
    var ch = world.state.chars[av.id]; if (!ch || av.companion) return false;
    if (!av.taken) seize(world, inst, ch, av, { at: m.warder && !m.guard ? inst.id : null });
    return true;
  }
  function seize(world, inst, ch, av, o) { // struck down and bound; two seconds later they are on their way
    av.taken = true; av.hp = Math.max(1, av.hp); av.invulnUntil = inst.time + 6; av.pendingCast = null; av.toil = null;
    bind(inst, av, '기절', 4);
    inst.emit({ t: 'fx', k: 'mark', x: av.x, y: av.y - 2.4, txt: '체포!' });
    inst.monsters.forEach(function (m) { if (m.hunt === ch.id) m.hunt = null; });
    (world.captures = world.captures || []).push({ id: ch.id, left: 2, o: o });
    tell(world, ch, '더 버틸 힘이 없다. 손발이 묶였다.', 'bad');
  }
  function jail(world, ch, o) {
    var J = ch.jail, now = Date.now(), by = o.by && world.state.chars[o.by], here = subById[ch.sub], at, s, c, due;
    if (J && !J.out) return punish(world, ch, R.dig.addMin, '교도관에게 덤볐다');
    ch.record = ch.record || { times: [], escapes: 0 };
    if (J) { // caught on the way out
      at = J.at; J.out = 0; J.run = null; J.armed = J.unbound = 0; J.grade = 3; J.solo = now + R.recapture.soloMin * MIN; J.why = '탈옥';
      due = Math.round(J.fine * (R.recapture.fine - 1)); J.fine += due; s = collect(ch, due); J.left += R.recapture.min * 60 + s.sec; J.owed = (J.owed || 0) + due - s.paid;
      impound(world, ch, at); kitless(ch);
      lock(world, ch, 'solo');
      tell(world, ch, '탈옥에 실패했다. 흉악범으로 다뤄져 형이 ' + R.recapture.min + '분 늘고 벌금이 1.5배가 됐다. 한 시간 동안 독방에 갇힌다.', 'bad');
      world.log(ch, AT[at].name + '에서 탈옥하다 붙잡혔다.');
    } else {
      at = o.at || of(ch.sub); due = impound(world, ch, at);
      if (due) note(ch, 2, '장물 소지');
      c = crime(ch); s = sentence(world, ch, at, Math.max(o.grade || 1, c ? c.grade : 1));
      var paid = collect(ch, s.fine);
      ch.jail = { at: at, grade: s.grade, left: s.left + paid.sec, fine: s.fine, base: s.base, owed: s.fine - paid.paid, why: ch.fugitive ? '탈옥' : c ? c.why : o.why || '적대 평판', out: 0, work: 0, strokes: 0 };
      ch.record.times = ch.record.times.filter(function (t) { return t > now - R.again.ms; }).concat(now);
      lock(world, ch, 'cell');
      tell(world, ch, R.grades[s.grade].name + ' 판결. ' + AT[at].name + '에서 ' + span(ch.jail.left) + ' 동안 갇힌다. 접속해 있는 동안에만 시간이 간다.', 'bad');
      tell(world, ch, '벌금 ' + or(s.fine) + (s.again ? ' (하루 안에 다시 잡혀 ' + Math.pow(R.again.mul, s.again).toFixed(1) + '배)' : '') + (paid.sec ? '. 모자란 ' + or(ch.jail.owed) + '는 형량 ' + span(paid.sec) + '으로 바뀌었다.' : '을 냈다.'), 'bad');
      if (due) tell(world, ch, '훔친 물건과 밀수품 ' + due + '개가 몰수됐다.', 'bad');
      world.log(ch, AT[at].name + '에 갇혔다. 죄명은 ' + ch.jail.why + ', 등급은 ' + R.grades[s.grade].name + '.');
    }
    if (by) O.civic.captured(world, by, ch.name, Math.max(T.econ.bounty, ch.bounty || 0), here.region);
    if (by) { ch.bounty = 0; world.broadcast({ t: 'msg', text: by.name + '이(가) ' + ch.name + '을(를) 붙잡아 ' + AT[at].name + '로 넘겼다.', kind: 'rumor' }); }
    ch.crime = null; world.pushChar(ch); world.save();
  }
  function lock(world, ch, where) { // behind bars, whether they are playing just now or not
    var at = ch.jail.at, p = O.mapgen.build(at).jail[where], inst = world.instances[at];
    ch.mimicUntil = 0; if (inst && inst.gaol) delete inst.gaol.foes[ch.id]; // nobody hunts whoever sits behind bars
    if (world.avatarOf(ch)) world.leaveMap(ch.id);
    ch.hp = 0; // the infirmary first: a new body starts with a full life
    go(world, ch, at, p);
  }
  function go(world, ch, sub, p) {
    if (world.avatarOf(ch)) world.leaveMap(ch.id);
    if (world.sessionOf(ch.id)) world.enterMap(ch, sub, { x: p.x, y: p.y - 0.01 }); else { ch.sub = sub; ch.x = p.x; ch.y = p.y - 0.01; }
  }
  function punish(world, ch, min, why) { // for what an ordinary prisoner did inside
    var J = ch.jail; J.left += min * 60; J.solo = Math.max(J.solo || 0, Date.now() + min * MIN);
    lock(world, ch, 'solo');
    tell(world, ch, why + '. 형이 ' + min + '분 늘고 그동안 독방에 갇힌다.', 'bad'); world.pushChar(ch);
  }

  // ---------------- hunting a wanted player ----------------
  // Players do not fight each other. Who snares a wanted one may strike them for a while, through a stand-in that only this hunter's blows reach (combat.js, m.quarry)
  var HOLD = { 'constable.a2': { r: 5, key: '속박' }, 'bounty_hunter.a2': { r: 9, key: '둔화' }, 'manhunter.a1': { r: 11, key: '속박' } };
  function snare(world, ch, inst, av, skill) {
    var h = HOLD[skill.id], sec = O.skillparse.get(skill).dur || 3, best = null, id, a, c, m;
    for (id in inst.avatars) {
      a = inst.avatars[id]; c = !a.companion && world.state.chars[id];
      if (!c || c === ch || a.dead || a.taken || a.mimic || !wanted(c) || c.party && c.party === ch.party || (a.x - av.x) * av.facing < -1 || Math.abs(a.x - av.x) > h.r || Math.abs(a.y - av.y) > 3) continue;
      if (!best || Math.abs(a.x - av.x) < Math.abs(best.x - av.x)) best = a;
    }
    if (!best) return;
    var tight = skill.id !== 'constable.a2' || best.hp <= best.st.maxHP * 0.4 || best.status['기절'] > inst.time; // 정의의 포박 closes only on the weakened or the dazed
    if (tight) { best.snareUntil = inst.time + sec; bind(inst, best, h.key, sec); }
    m = inst.monsters.filter(function (q) { return q.quarry === best.id; })[0];
    if (!m) { m = O.sim.spawnMonster(inst, { x: best.x, y: best.y, species: O.guards.KIND, grade: 1 }, { minion: true }); m.quarry = best.id; m.by = {}; m.name = best.name; m.aggressive = false; m.w = 0.8; m.h = 1.7; m.hp = m.maxHp = 1e9; }
    m.R = best.st.R; m.by[ch.id] = inst.time + 30; inst.hunted = 1;
    tell(world, ch, tight ? best.name + '을(를) 묶었다. 풀리기 전에 체력을 10% 아래로 떨어뜨리면 붙잡는다.' : '아직 힘이 남아 족쇄가 풀렸다. 30초 동안 공격이 통한다. 체력을 40% 아래로 떨어뜨리고 다시 묶자.', tight ? 'good' : 'info');
    world.toast(best.id, ch.name + '이(가) 당신을 붙잡으려 한다!', 'bad');
    held(world, inst, best, ch.id);
  }
  function struck(world, inst, av, m, dmg) { // a hunter's blow on the stand-in: never more than an eighth of a life, and it never kills
    var a = inst.avatars[m.quarry], cut; m.hp = m.maxHp; if (!a || a.dead || a.taken) return;
    cut = Math.min(dmg, Math.round(a.st.maxHP * 0.12)); a.hp = Math.max(1, a.hp - cut); a.combatUntil = inst.time + 5;
    inst.emit({ t: 'hurt', id: a.id, v: cut, x: a.x, y: a.y - 1.7 });
    held(world, inst, a, av.owner || av.id);
  }
  function held(world, inst, a, by) { if (a.snareUntil > inst.time && a.hp <= a.st.maxHP * R.subdued) capture(world, inst, a, by); }
  function capture(world, inst, a, by) { if (!a.taken) seize(world, inst, world.state.chars[a.id], a, { by: by }); }

  // ---------------- out again ----------------
  function clean(ch) { // the term is served: what stood at open hostility is raised to mere distrust, so that nobody is caught in a circle
    var r = O.rep.ensure(ch), k; ch.bounty = 0; ch.crime = null; ch.fugitive = 0; ch.manhunt = 0;
    for (k in r.fac) if (!O.rep.LAWLESS[k] && r.fac[k] <= -5001) r.fac[k] = -5000;
    for (k in r.npc) if (r.npc[k] <= -5001) r.npc[k] = -5000;
  }
  function free(world, ch, how) { // how: 'served', 'bail' or 'admin'
    var J = ch.jail, P = AT[J.at], map = O.mapgen.build(P.back), p = map.portals.filter(function (q) { return q.to === P.id; })[0] || O.mapgen.entryFor(map);
    kitless(ch); giveBack(world, ch); ch.jail = null; clean(ch); ch.searchedAt = Date.now();
    if (how !== 'admin') ch.brand = Date.now() + R.brand.min * MIN;
    go(world, ch, P.back, p);
    tell(world, ch, (how === 'served' ? '형기를 마쳤다. ' : how === 'bail' ? '보석금이 들어와 풀려났다. ' : '풀려났다. ') + '맡아 둔 물건을 모두 돌려받았다.', 'good');
    if (branded(ch)) tell(world, ch, '전과자 낙인이 찍혔다. 한 시간 동안 마을 물건값이 15% 비싸고 경비병이 더 멀리서 알아본다.', 'bad');
    world.log(ch, P.name + '에서 나왔다.'); world.checkDiscovery(ch); world.pushChar(ch); world.save();
  }
  function spare(world, ch, inst, av) { // nobody dies once they are bound, or of an accident in their own cell
    if (av.taken) { av.hp = 1; return true; }
    if (!ch.jail || ch.jail.out || ch.jail.at !== inst.id) return false;
    av.hp = av.st.maxHP * 0.5; O.breakout.move(world, inst, ch, av, inst.map.jail[ch.jail.solo > Date.now() ? 'solo' : 'cell']);
    tell(world, ch, '쓰러졌다가 감방에서 깨어났다.', 'info');
    return true;
  }

  // ---------------- what may be done ----------------
  var FREE = /^(pos|act|fall|hazard|fellOut|portal|interact|dlg|chat|party|hotbar|alloc|respawn|journalRead|use|equip|unequip|timewarp)$/;
  function allows(world, ch, op) { // why a request cannot be met just now ('' without a word); undefined: it can
    var av = world.avatarOf(ch), J = ch.jail;
    if (av && av.taken) return op === 'chat' ? undefined : op === 'pos' || op === 'act' ? '' : '손발이 묶여 있다.'; // the page reports its place many times a second
    if (/^(teleport|guardian|ooPower)$/.test(op) && (inside(ch) || J)) return '마력 억제 결계가 힘을 흩어 버린다.';
    if (op === 'teleport' && ch.haul) return '봉인된 밀수 화물은 순간이동으로 옮길 수 없다.';
    if (J && J.out !== 2 && !FREE.test(op)) return '갇혀 있는 동안에는 할 수 없다.';
  }

  // ---------------- labour ----------------
  function work(world, ch, inst, av, n) { // F at the workplace: start, stop, or the choice that is still open
    var J = ch.jail;
    if (!J || J.out) return tell(world, ch, J ? '지금 일할 때가 아니다.' : '갇힌 사람들이 ' + AT[inst.id].work + ' 노역을 하는 곳이다.');
    if (J.choice) return choose(world, ch);
    if (av.toil) { av.toil = null; return tell(world, ch, '일손을 멈췄다. 이번 몫은 ' + J.work + '/' + R.labor.strokes + '까지 했다.'); }
    av.toil = { k: 'work', x: n.x, y: n.y };
    tell(world, ch, AT[inst.id].work + '. ' + R.labor.strokes + '번을 채우면 형을 깎거나 토큰을 챙길 수 있다. 다시 누르면 멈춘다.');
  }
  function stroke(world, ch, inst, av) {
    var J = ch.jail, L = R.labor; if (inst.time < (av.toilAt || 0)) return;
    if (av.end < L.end) { av.toil = null; return tell(world, ch, '숨이 차서 더는 못 하겠다. 잠시 쉬자.', 'bad'); }
    av.toilAt = inst.time + L.gap; av.end -= L.end; av.combatUntil = inst.time + L.gap + 0.5; // work lets nobody catch their breath
    J.work++; J.strokes++; world.send(ch.id, { t: 'toil', k: 'work' });
    if (inst.id === 'r11_p' && !J.scrawl && !ch.flags.gaol_tunnel && J.strokes > 15 && Math.random() < 0.03) { J.scrawl = 1; tell(world, ch, '벽 한쪽이 떨어져 나가며 오래된 글자가 드러났다. 벽의 낙서를 살펴보자.', 'rare'); }
    if (J.work < L.strokes) return;
    J.work = 0; J.choice = 1; av.toil = null;
    if (Math.random() < L.tool) { var tool = inst.id === 'r11_p' ? 'jail_shard' : 'jail_spike'; world.give(ch, tool, 1); tell(world, ch, '일하다 ' + C.items[tool].name + '을(를) 주워 소매에 숨겼다.', 'rare'); }
    if (inst.id === 'r7_p' && Math.random() < 0.25) { world.give(ch, 'jail_food', 1); tell(world, ch, '짐 틈에서 떨어진 식량을 몰래 챙겼다.', 'good'); }
    choose(world, ch); world.pushChar(ch);
  }
  function choose(world, ch) {
    say(world, ch, warden(ch.jail.at), ['오늘 몫을 채웠다. 일한 값을 어떻게 받겠나?', '토큰은 밖에서는 쓸모없다. 안에서 누군가 탐낼지는 모르지만.'],
      [{ id: 'jail:cut', label: '형량 깎기 (1분에서 1분 30초)' }, { id: 'jail:token', label: '몰래 노역 토큰 챙기기' }], '작업 감독');
  }

  // ---------------- people ----------------
  function warden(at) { return npcById['n_' + at + '_chief']; }
  function inmates(world, at) { return Object.keys(world.state.chars).map(function (k) { return world.state.chars[k]; }).filter(function (c) { return c.jail && c.jail.at === at && !c.jail.out; }); }
  function bail(c) { return c.jail.base * R.bail; }
  function slip(c) { return Math.round(c.jail.base * R.smuggle); }
  function say(world, ch, npc, lines, opts, title) { world.send(ch.id, { t: 'dlg', npc: npc.id, name: npc.name, title: title || npc.title, lines: lines, opts: (opts || []).concat([{ id: 'bye', label: '물러난다' }]) }); }
  function nightAt(world) { // when the next night's delivery comes, as [day index, real minutes from now]
    var c = world.clock, d = c.dayIndex + (c.phase === 'night' ? 1 : 0), L = c.lens; return [d, Math.ceil((d - c.dayIndex) * 90 + L.dawn + L.day + L.dusk - c.minutesIntoDay)];
  }
  var FOLK = {
    chief: function (world, ch, npc) { // for visitors
      var at = npc.sub, l = inmates(world, at), rule = ruleOf(world, at), opts = [];
      l.slice(0, 6).forEach(function (c) {
        if (c.jail.grade < 3 && rule.bail) opts.push({ id: 'jail:bail:' + c.id, label: c.name + '의 보석금 내기 (' + or(bail(c)) + ')' });
        if (ch.job === 'counselor' && !c.jail.heard) opts.push({ id: 'jail:hear:' + c.id, label: c.name + '와(과) 면회 상담' });
      });
      say(world, ch, npc, ['면회객은 이 방까지다. 안쪽으로 한 발짝이라도 들이면 같은 신세가 된다.',
        l.length ? '지금 갇힌 사람은 ' + l.slice(0, 6).map(function (c) { return c.name + '(' + R.grades[c.jail.grade].name + ', ' + span(c.jail.left) + ')'; }).join(', ') + (l.length > 6 ? ' 외 ' + (l.length - 6) + '명' : '') + '이다.' : '지금은 갇힌 사람이 없다.',
        rule.bail ? '보석금은 기본 벌금의 두 배다. 흉악범은 돈으로 나가지 못한다.' : '시장의 조례로 이 감옥은 보석금을 받지 않는다.'], opts);
    },
    bent: function (world, ch, npc) { // takes tokens, at night
      if (!world.clock.isNight) return say(world, ch, npc, ['말 걸지 마라. 낮에는 보는 눈이 많다.', '…해가 지면 이야기가 달라지지.']);
      say(world, ch, npc, ['교대까지는 아직 멀었다. 토큰이 있으면 꺼내 봐라. 어디에 쓸지는 묻지 않겠다.', '지금 가진 토큰은 ' + world.countItem(ch, 'jail_token') + '개다.'],
        Object.keys(TRADE).map(function (k) { return { id: 'jail:buy:' + k, label: C.items[k].name + ' (토큰 ' + TRADE[k] + '개)' }; }));
    },
    fence: function (world, ch, npc) { // outside, for those who want to help
      var l = inmates(world, npc.sub).filter(function (c) { return !c.jail.parcel; });
      say(world, ch, npc, ['목소리를 낮춰라. 안에 있는 사람에게 전할 것이 있나?', '값은 기본 벌금의 1.2배다. 물건은 다음 밤에 들어간다. 지금부터 ' + nightAt(world)[1] + '분쯤 뒤다.'],
        l.slice(0, 6).map(function (c) { return { id: 'jail:slip:' + c.id, label: c.name + '에게 (' + or(slip(c)) + ')' }; }));
    },
    lost: function (world, ch, npc) { say(world, ch, npc, LOST[npc.sub](world, ch)); }
  };
  var TRADE = { jail_spike: 2, jail_smoke: 1, jail_plan: 2 };
  function talk(world, ch, npc) { ch.flags['talk:' + npc.name] = 1; FOLK[npc.jail](world, ch, npc); world.checkDiscovery(ch); }

  // the window in the custody, where a prisoner asks for something
  function counter(world, ch) {
    var J = ch.jail, w = warden(J.at), opts = [], rule = ruleOf(world, J.at);
    if (J.grade < 3 && rule.bail) opts.push({ id: 'jail:pay', label: '뱅커를 불러 내 계좌로 보석금 내기 (' + or(bail(ch)) + ')' });
    if (!J.parcel) opts.push({ id: 'jail:slip:' + ch.id, label: '브로커에게 몰래 편지 쓰기 (' + or(slip(ch)) + ', 계좌에서)' });
    say(world, ch, w, ['죄명은 ' + J.why + ', 등급은 ' + R.grades[J.grade].name + '이다. 남은 형량은 ' + span(J.left) + '이다.',
      (J.owed ? '내지 못한 벌금 ' + or(J.owed) + '은 형량으로 바뀌었다. ' : '') + '계좌에는 ' + or(ch.bank || 0) + '가 있다.' + (J.grade > 2 ? ' 흉악범은 보석이 안 된다.' : rule.bail ? '' : ' 시장의 조례로 보석금은 받지 않는다.')], opts, '면회 창구');
  }

  // ---------------- four who know something ----------------
  function title(world, ch, name) { if (ch.titles.indexOf(name) < 0) ch.titles.push(name); tell(world, ch, '칭호를 얻었다: ' + name, 'rare'); world.log(ch, '칭호: ' + name); }
  var LOST = {
    r7_p: function (world, ch) {
      if (ch.flags.gaol_wreck) return ['난파선은 찾았나? 해변 서쪽 끝이다. 모래가 삼키기 전에 가 봐라.'];
      if (!world.clock.isNight) return ['…여기 들어온 지 마흔 해다. 낮에는 할 말이 없다. 밤에 다시 와라.'];
      if (!world.countItem(ch, 'jail_food')) return ['밤이 길고 배가 고프군. 노역장 짐 틈에 먹을 것이 가끔 떨어진다.', '그걸 가져오면 나도 값나가는 이야기를 하나 해 주지.'];
      world.take(ch, 'jail_food', 1); ch.flags.gaol_wreck = 1; title(world, ch, '감옥의 생쥐'); world.pushChar(ch);
      return ['…살 것 같군. 잘 들어라.', '포르투스 해변 서쪽 끝에 뒤집힌 배가 있다. 그 밑이 우리가 쓰던 밀수 창고다. 이제 네 것이다.'];
    },
    r19_p: function (world, ch) {
      if (ch.flags.gaol_exile) return ['칼립소 은신처의 브로커에게 내 이름을 대라. 거기서는 네가 손님이다.'];
      if (!O.breakout.shift(world.clock)) return ['날개가 꺾이면 바람 소리만 남는다. 바람이 바뀌는 시간에 다시 와라. 노을이 질 때나 동이 틀 때다.'];
      ch.flags.gaol_exile = 1; world.repChange(ch, { fac: 'sky_exiles' }, 1000, '추방 천족의 전갈');
      return ['…이 시간에는 난간 너머로 기류가 솟는다. 나도 날개만 성했다면 뛰어내렸을 것이다.', '칼립소 은신처에 내 동족이 산다. 내 소식을 전해 주면 그들이 너를 믿을 것이다. 은신처 브로커가 일을 줄 것이다.'];
    },
    r22_p: function (world, ch) {
      if (ch.flags.gaol_chest) return ['…렐리아. 그래, 유적 동쪽 끝. 상자가 거기 있다. 이제는 내가 누구였는지도 안다.'];
      if (ch.job !== 'memory_eater' && ch.job !== 'linguist') return ['…그그르… 물… 이름… 없다…', '심해의 말이 뒤섞여 알아들을 수 없다. 메모리 이터나 링귀스트라면 뜻을 풀지도 모른다.'];
      ch.flags.gaol_chest = 1; ch.collect.col_memory_crystal = (ch.collect.col_memory_crystal || 0) + 2; world.checkDiscovery(ch); world.pushChar(ch);
      tell(world, ch, '기억의 결정을 2개 얻었다 (' + ch.collect.col_memory_crystal + '개).', 'rare');
      return ['뒤섞인 심해의 말 사이로 남은 기억이 이어진다. 결정 두 개가 손안에 맺힌다.', '렐리아 유적 동쪽 끝에 숨긴 상자가 있다. 여는 암호는 세 번 짧게, 한 번 길게.'];
    }
  };
  var CACHE = { r7_2: { flag: 'gaol_wreck', at: 0.06, name: '뒤집힌 난파선 아래 밀수 창고', or: 400, loot: [['mat_contraband', 4], ['mat_pearl_3', 3], ['trade_thalassia', 5]] },
    r22_4: { flag: 'gaol_chest', at: 0.94, name: '렐리아의 비밀 상자', or: 600, loot: [['mat_pearl_4', 3], ['mat_coral_4', 3], ['art_ring_3', 1]] } };
  function hide(world, ch, sub) { // the place an old prisoner spoke of can be seen by whoever was told
    var c = CACHE[sub.id], inst = world.instances[sub.id]; if (!c || !ch.flags[c.flag] || ch.flags[c.flag] === 2 || inst.extraNodes.some(function (n) { return n.type === 'gaolcache'; })) return;
    var x = Math.round(inst.map.w * c.at) + 0.5; inst.extraNodes.push({ id: sub.id + ':cache', type: 'gaolcache', x: x, y: inst.map.surfAt(x) });
  }
  function cache(world, ch, inst, n) {
    var c = CACHE[inst.id];
    if (ch.flags[c.flag] !== 1) return tell(world, ch, ch.flags[c.flag] ? '이미 비운 곳이다.' : '알아볼 수 없는 표식이 새겨져 있다.');
    ch.flags[c.flag] = 2; ch.or += c.or; c.loot.forEach(function (l) { world.give(ch, l[0], l[1]); });
    tell(world, ch, c.name + '을(를) 열었다. ' + or(c.or) + '와 ' + c.loot.map(function (l) { return C.items[l[0]].name + ' ' + l[1] + '개'; }).join(', ') + '를 얻었다.', 'rare');
    world.log(ch, c.name + '을(를) 찾아냈다.'); O.worldEvents.dropNode(world, inst, n); world.pushChar(ch);
  }
  function scrawl(world, ch) {
    if (!ch.flags.gaol_tunnel && !(ch.jail && ch.jail.scrawl)) return tell(world, ch, '누군가 바를 정 자를 빽빽하게 새겨 놓았다. 바위에 가려진 아래쪽은 읽을 수 없다.');
    if (!ch.flags.gaol_tunnel) { ch.flags.gaol_tunnel = 1; ch.phases.broker = Math.max(1, ch.phases.broker || 0); world.log(ch, '드워마르 노역장의 암호문을 풀었다.'); world.checkDiscovery(ch); world.pushChar(ch); }
    say(world, ch, warden('r11_p'), ['"정문 밖 막장, 벽을 세 번 두드려라. 길은 아르카디움으로 떨어진다."', '밑에 다른 글씨로 한 줄이 더 있다. "값을 아는 자는 브로커가 먼저 알아본다."'], [], '고대 도적의 암호문');
  }

  // ---------------- what an answer does ----------------
  function by(world, ch, npc, r) { var av = world.avatarOf(ch), p = av && O.mapgen.build(ch.sub).npcs.filter(function (n) { return n.id === npc.id; })[0]; return !!p && Math.abs(p.x - av.x) <= (r || 4) && Math.abs(p.y - av.y) <= 3; }
  function answer(world, ch, npc, m) {
    var a = String(m.opt).split(':'), J = ch.jail, c = a[2] && Object.prototype.hasOwnProperty.call(world.state.chars, a[2]) ? world.state.chars[a[2]] : null, sum;
    if (Object.prototype.hasOwnProperty.call(ACT, a[1])) return ACT[a[1]](world, ch, npc);
    if (J && !J.out && a[1] === 'pay' && J.grade < 3 && ruleOf(world, J.at).bail) {
      sum = bail(ch); if ((ch.bank || 0) < sum) return tell(world, ch, '계좌에 ' + or(sum) + '가 없다.', 'bad');
      ch.bank -= sum; return free(world, ch, 'bail');
    }
    if ((a[1] === 'cut' || a[1] === 'token') && J && J.choice) {
      J.choice = 0;
      if (a[1] === 'token') { world.give(ch, 'jail_token', 1); tell(world, ch, '노역 토큰을 숨겼다. 모두 ' + world.countItem(ch, 'jail_token') + '개다.', 'good'); }
      else { sum = Math.min(J.left, U.rint(Math.random, R.labor.cut[0], R.labor.cut[1])); J.left -= sum; tell(world, ch, '형이 ' + span(sum) + ' 줄었다. 남은 형량은 ' + span(J.left) + '이다.', 'good'); }
      return world.pushChar(ch);
    }
    if (a[1] === 'buy' && Object.prototype.hasOwnProperty.call(TRADE, a[2]) && npc.jail === 'bent' && world.clock.isNight && by(world, ch, npc)) {
      if (world.countItem(ch, 'jail_token') < TRADE[a[2]]) return tell(world, ch, '토큰이 모자란다.', 'bad');
      world.take(ch, 'jail_token', TRADE[a[2]]); world.give(ch, a[2], 1); tell(world, ch, C.items[a[2]].name + '을(를) 건네받았다.', 'good'); return world.pushChar(ch);
    }
    if (!c || !c.jail || c.jail.out) return;
    if (a[1] === 'bail' && npc.jail === 'chief' && c !== ch && c.jail.at === npc.sub && c.jail.grade < 3 && ruleOf(world, npc.sub).bail && by(world, ch, npc)) {
      if (ch.or < bail(c)) return tell(world, ch, '보석금 ' + or(bail(c)) + '가 모자란다.', 'bad');
      ch.or -= bail(c); tell(world, ch, c.name + '의 보석금을 냈다.', 'good'); tell(world, c, ch.name + '이(가) 보석금을 내 주었다.', 'rare'); world.pushChar(ch); return free(world, c, 'bail');
    }
    if (a[1] === 'hear' && npc.jail === 'chief' && ch.job === 'counselor' && c !== ch && c.jail.at === npc.sub && !c.jail.heard && by(world, ch, npc)) {
      c.jail.heard = 1; sum = c.jail.left * R.lawyer; c.jail.left -= sum; world.addCounter(ch, 'mediate', 1);
      tell(world, ch, c.name + '의 이야기를 들어 주었다. 형이 ' + span(sum) + ' 줄었다.', 'good'); tell(world, c, '카운슬러 ' + ch.name + '의 상담 덕에 형이 ' + span(sum) + ' 줄었다.', 'good'); return world.checkDiscovery(ch);
    }
    if (a[1] === 'slip' && !c.jail.parcel && (c === ch ? !J.solo || J.solo < Date.now() : npc.jail === 'fence' && c.jail.at === npc.sub && by(world, ch, npc))) {
      if (!Object.prototype.hasOwnProperty.call(GOODS, a[3])) return say(world, ch, npc, ['무엇을 들여보낼까?'], Object.keys(GOODS).map(function (k) { return { id: 'jail:slip:' + c.id + ':' + k, label: GOODS[k][1] }; }));
      var purse = c === ch ? 'bank' : 'or'; sum = slip(c); if ((ch[purse] || 0) < sum) return tell(world, ch, (c === ch ? '계좌에 ' : '') + or(sum) + '가 모자란다.', 'bad');
      ch[purse] -= sum; c.jail.parcel = { what: a[3], day: nightAt(world)[0] };
      tell(world, ch, GOODS[a[3]][1] + ' 값을 치렀다. 다음 밤에 들어간다. 약 ' + nightAt(world)[1] + '분 뒤다.', 'good');
      if (c !== ch) tell(world, c, '창살 사이로 쪽지가 떨어졌다. "다음 밤에 ' + GOODS[a[3]][1] + '."', 'rare');
      world.pushChar(ch);
    }
  }
  function deliver(world, ch) { // the night has come
    var J = ch.jail, p = J.parcel, c = world.clock; if (!p || J.solo > Date.now() || !(c.dayIndex > p.day || c.dayIndex === p.day && c.phase === 'night')) return;
    J.parcel = null;
    if (GOODS[p.what][0]) { world.give(ch, GOODS[p.what][0], 1); tell(world, ch, '벽 틈으로 ' + GOODS[p.what][1] + '이(가) 들어왔다.', 'rare'); world.pushChar(ch); }
    else { O.breakout.bribe(world, ch); tell(world, ch, '교도관 한 조가 자리를 비웠다. 3분 동안 돌아오지 않는다.', 'rare'); }
  }

  // ---------------- the black market and those who broke out ----------------
  var BLACK = W.npcs.filter(function (n) { return C.shopFor(n) === 'black' && /브로커/.test(n.name + n.title); });
  var CLERGY = /카운슬러|사제|신관/, SOOTHE = 200;
  function clueCost(ch) { return Math.round(500 * (1 - (vip(ch) ? R.vip.clue : 0))); }
  function ransom(ch) { // a third or so of what the things are worth; the governor's safe is out of a broker's reach
    var K = ch.impound, sum = 0, s; if (!K || ch.jail) return 0;
    K.inv.forEach(function (it) { sum += C.priceOf(it.id, it) * it.n; }); for (s in K.equip) sum += C.priceOf(K.equip[s].id, K.equip[s]);
    return sum ? Math.max(1, Math.round(sum * R.fence)) : 0;
  }
  function options(ch, npc) { // more to say to a broker, or to those who hear confessions
    var o = []; if (branded(ch) && CLERGY.test(npc.title + npc.name)) o.push({ id: 'jail:soothe', label: '낙인 상담 (' + or(SOOTHE) + ')' });
    if (BLACK.indexOf(npc) < 0) return o;
    o.push({ id: 'jail:clue', label: '온리원을 가진 자의 행방 사기 (' + or(clueCost(ch)) + ')' });
    if (ransom(ch)) o.push({ id: 'jail:ransom', label: '감옥에 뺏긴 물건 되찾기 (' + or(ransom(ch)) + ')' });
    if (ch.haul && ch.haul.to === npc.id) o.push({ id: 'jail:unload', label: '밀수 화물 넘기기' });
    else if (vip(ch) && !ch.haul) o.push({ id: 'jail:haul', label: '다른 대륙으로 밀수 화물 나르기 (' + or(R.vip.stake) + ')' });
    return o;
  }
  var ACT = {
    soothe: function (world, ch, npc) { // what a counselor does for nothing (civic.mediate), for those who meet none
      if (!branded(ch) || !CLERGY.test(npc.title + npc.name) || !by(world, ch, npc)) return;
      if (ch.eased === ch.brand) return tell(world, ch, '이미 이야기를 다 들어 주었다. 나머지는 시간이 지워 줄 것이다.');
      if (ch.or < SOOTHE) return tell(world, ch, or(SOOTHE) + '가 모자란다.', 'bad');
      ch.or -= SOOTHE; ch.eased = ch.brand = Math.round((ch.brand + Date.now()) / 2); tell(world, ch, '낙인이 남을 시간이 절반으로 줄었다.', 'good'); world.pushChar(ch);
    },
    clue: function (world, ch, npc) {
      if (BLACK.indexOf(npc) < 0 || !by(world, ch, npc)) return;
      var l = T.onlyOne.filter(function (o) { var h = world.state.registry.onlyOne[o.id].holder; return h && h !== ch.id && world.state.chars[h]; }), o = l[Math.floor(Math.random() * l.length)], c, v;
      if (!o) return tell(world, ch, '브로커가 고개를 젓는다. 지금은 아는 것이 없다고 한다.');
      if (ch.or < clueCost(ch)) return tell(world, ch, or(clueCost(ch)) + '가 모자란다.', 'bad');
      ch.or -= clueCost(ch); c = world.state.chars[world.state.registry.onlyOne[o.id].holder]; v = c.impound && c.impound.vault.some(function (it) { return it.onlyOne === o.id; });
      say(world, ch, npc, ['「' + o.name + '」 말인가. ' + (v ? AT[c.impound.at].name + '의 소장 금고에 있다. 주인은 ' + c.name + '이다.' : c.name + '이(가) 가지고 있다. 지금은 ' + subById[c.sub].name + '에 있다.')]); world.pushChar(ch);
    },
    ransom: function (world, ch, npc) {
      var sum = ransom(ch); if (!sum || BLACK.indexOf(npc) < 0 || !by(world, ch, npc)) return;
      if (ch.or < sum) return tell(world, ch, or(sum) + '가 모자란다.', 'bad');
      ch.or -= sum; giveBack(world, ch, 'goods'); tell(world, ch, '브로커가 뒷문으로 빼낸 물건을 돌려주었다.', 'rare'); world.pushChar(ch);
    },
    haul: function (world, ch, npc) {
      if (BLACK.indexOf(npc) < 0 || !vip(ch) || ch.haul || !by(world, ch, npc)) return;
      var l = BLACK.filter(function (n) { return subById[n.sub].realm !== subById[npc.sub].realm; }), to = l[Math.floor(Math.random() * l.length)];
      if (ch.or < R.vip.stake) return tell(world, ch, or(R.vip.stake) + '가 모자란다.', 'bad');
      if (!world.give(ch, 'haul_crate', 1)) return tell(world, ch, '가방이 가득 찼다.', 'bad');
      ch.or -= R.vip.stake; ch.haul = { to: to.id, cost: R.vip.stake, mul: U.lerp(R.vip.haul[0], R.vip.haul[1], Math.random()) };
      say(world, ch, npc, ['화물은 ' + subById[to.sub].name + '의 ' + to.name + '에게 넘겨라. 값은 두 배 반에서 세 배를 쳐 줄 것이다.', '냄새를 맡은 치안관과 바운티 헌터가 따라붙을 것이다. 붙잡히면 화물은 없어진다.']); world.pushChar(ch);
    },
    unload: function (world, ch, npc) {
      if (!ch.haul || ch.haul.to !== npc.id || !by(world, ch, npc)) return;
      var cost = ch.haul.cost, pay = Math.round(cost * ch.haul.mul), has = world.countItem(ch, 'haul_crate'); ch.haul = null;
      if (!has) return tell(world, ch, '화물이 없다. 거래는 없던 일이 됐다.', 'bad');
      world.take(ch, 'haul_crate', 1); ch.or += pay; world.addCounter(ch, 'trade_profit', pay - cost); tell(world, ch, '밀수 화물을 넘기고 ' + or(pay) + '를 받았다.', 'rare'); world.checkDiscovery(ch); world.pushChar(ch);
    }
  };
  function clue(world, ch, text) { // where a wanted person is, for all who hunt for a living
    world.broadcast({ t: 'msg', text: '[수배 단서] ' + text + ' ' + ch.name + '이(가) ' + regById[subById[ch.sub].region].name + '에 있다.', kind: 'rumor' }, function (s) { var c = world.state.chars[s.charId]; return !!c && c !== ch && !!HUNTERS[c.job]; });
  }

  // ---------------- a search at the town gate ----------------
  function search(world, ch, sub, inst, av) {
    if (sub.kind !== 'safe' || av.mimic || ch.jail || O.rep.stageOf(O.rep.fac(ch, regById[sub.region].faction)) !== -2 || (ch.searchedAt || 0) > Date.now() - 10 * MIN || Math.random() > 0.35 * (branded(ch) ? 1 + R.brand.sight : 1)) return;
    ch.searchedAt = Date.now(); av.search = { until: inst.time + 6, x: av.x };
    tell(world, ch, '경비병: "검문이다. 5초 동안 그 자리에 서 있어라." 3m 넘게 움직이면 불응으로 본다.', 'bad');
  }
  function searching(world, ch, inst, av) {
    var ran = Math.abs(av.x - av.search.x) > 3; if (!ran && inst.time < av.search.until) return; av.search = null;
    if (!ran && !ch.inv.some(hot)) return tell(world, ch, '경비병이 짐을 뒤지고는 길을 비켰다.', 'good');
    note(ch, ran ? 1 : 2, ran ? '검문 불응' : '밀수품 적발');
    tell(world, ch, (ran ? '검문에 응하지 않았다.' : '짐에서 훔친 물건이나 밀수품이 나왔다.') + ' 경비병이 달려온다!', 'bad'); O.worldEvents.callGuards(world, ch);
  }

  // ---------------- time ----------------
  function onEnter(world, ch, sub) {
    var inst = world.instances[sub.id], av = world.avatarOf(ch);
    O.breakout.onEnter(world, ch, sub, inst, av); hide(world, ch, sub); search(world, ch, sub, inst, av);
    if (sub.kind === 'prison' && !ch.jail) tell(world, ch, '마당과 면회실까지는 누구나 들어갈 수 있다. 그 너머에서 눈에 띄면 붙잡힌다.');
  }
  function tick(world, dt) {
    world.captures = (world.captures || []).filter(function (p) {
      p.left -= dt; if (p.left > 0) return true;
      var ch = world.state.chars[p.id]; if (ch) jail(world, ch, p.o); return false;
    });
    each(world, function (ch) { var av = world.avatarOf(ch); if (av && av.search) searching(world, ch, world.instances[ch.sub], av); });
    world.gaolAcc = (world.gaolAcc || 0) + dt; if (world.gaolAcc < 1) return;
    var sec = world.gaolAcc, now = Date.now(), k, inst; world.gaolAcc = 0;
    each(world, function (ch) {
      var J = ch.jail, av = world.avatarOf(ch);
      if (ch.brand && ch.brand <= now) { ch.brand = 0; tell(world, ch, '전과자 낙인이 옅어졌다.', 'good'); world.pushChar(ch); }
      if (ch.manhunt > now || ch.haul) { ch.hintAt = ch.hintAt || now; if (now >= ch.hintAt) { ch.hintAt = now + R.flight.hintEvery * 1000; clue(world, ch, ch.manhunt > now ? '탈옥수' : '밀수 화물을 나르는'); } }
      if (!J || !av || av.taken || av.dead) return;
      if (J.out === 2) return O.breakout.track(world, ch, sec);
      if (J.out) return;
      J.left -= sec; if (J.left <= 0) return free(world, ch, 'served');
      if (J.solo && J.solo <= now) { J.solo = 0; O.breakout.move(world, world.instances[ch.sub], ch, av, world.instances[ch.sub].map.jail.cell); tell(world, ch, '독방에서 나왔다.', 'good'); }
      deliver(world, ch);
    });
    for (k in world.instances) { // stand-ins nobody hunts any more
      inst = world.instances[k]; if (!inst.hunted) continue;
      inst.monsters = inst.monsters.filter(function (m) { return !m.quarry || inst.avatars[m.quarry] && !inst.avatars[m.quarry].dead && Object.keys(m.by).some(function (h) { return m.by[h] > inst.time; }); });
      inst.hunted = inst.monsters.some(function (m) { return m.quarry; });
    }
  }
  function bylaw(world, ch) { // of the prison of this land; may: this person is mayor of the town they stand in
    var at = of(ch.sub), r = ruleOf(world, at), M = world.state.mayors[subById[ch.sub].region];
    return { name: AT[at].name, fine: Math.round((r.fine - 1) * 100), bail: r.bail, may: !!M && M.id === ch.id && M.until > Date.now() };
  }
  function ordain(world, ch, m) {
    if (!bylaw(world, ch).may) return;
    var at = of(ch.sub), f = 1 + U.clamp(Math.round(+m.fine || 0), -R.mayor * 100, R.mayor * 100) / 100;
    world.state.prisonRule = world.state.prisonRule || {}; world.state.prisonRule[at] = { fine: f, bail: m.bail !== false && m.bail !== 0 };
    world.broadcast({ t: 'msg', text: '[조례] ' + ch.name + ' 시장이 ' + AT[at].name + '의 벌금을 기본의 ' + Math.round(f * 100) + '%로 정하고 보석을 ' + (world.state.prisonRule[at].bail ? '허용했다.' : '금지했다.'), kind: 'rumor' });
  }
  function mine(ch) { // what the page shows of it
    var J = ch.jail, now = Date.now(); if (!J) return undefined;
    return { at: J.at, grade: J.grade, left: Math.ceil(J.left), out: J.out || 0, solo: J.solo > now ? Math.ceil((J.solo - now) / 1000) : 0, work: J.work, slow: J.at === 'r22_p' && J.out && !J.unbound ? 1 : undefined, run: J.run ? Math.ceil(J.run.left) : undefined, m: J.run ? Math.round(J.run.m || 0) : undefined };
  }

  return { of: of, inside: inside, note: note, wanted: wanted, branded: branded, vip: vip, sentence: sentence, ruleOf: ruleOf, hot: hot, launder: launder, put: put, giveBack: giveBack, kitless: kitless, subdue: subdue, seize: seize, capture: capture, jail: jail, punish: punish, go: go,
    HOLD: HOLD, snare: snare, struck: struck, free: free, spare: spare, allows: allows, work: work, stroke: stroke, counter: counter, scrawl: scrawl, cache: cache, talk: talk, answer: answer, options: options, onEnter: onEnter, tick: tick, bylaw: bylaw, ordain: ordain, mine: mine, span: span };
})();
