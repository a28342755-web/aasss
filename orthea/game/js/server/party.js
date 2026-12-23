// Parties of real players: invitations, joining and leaving, what each member sees of the others, and who earned what.
// ch.party is the leader's character id, null for someone alone. Hired adventurers belong to their owner and take no seat.
var O = globalThis.O || (globalThis.O = {});

O.party = (function () {
  var T = O.DATA.T, subById = O.util.byId(O.DATA.world.subregions), jobById = O.util.byId(O.DATA.jobs.jobs), has = Object.prototype.hasOwnProperty;
  var SEATS = 6, RAID = 8, ASK = 60000, AGAIN = 10000, GONE = 600000; // ms: how long an invitation waits, the pause after a refusal, how long someone who dropped out keeps the seat
  var FULL = '파티가 가득 찼다. 파티는 여섯 명, 레이드는 여덟 명까지다.';

  function seats(ch) { return subById[ch.sub].kind === 'raid' ? RAID : SEATS; }
  function members(world, pid) { // the leader first, then in the order they joined
    var cs = world.state.chars;
    return Object.keys(cs).map(function (k) { return cs[k]; }).filter(function (c) { return c.party === pid; })
      .sort(function (a, b) { return (b.id === pid) - (a.id === pid) || (a.partyAt || 0) - (b.partyAt || 0); });
  }
  function set(world, ch, pid) { ch.party = pid; if (!pid) ch.partyPts = 0; world.refresh(ch); }
  function say(world, list, text, kind) { list.forEach(function (c) { world.toast(c.id, text, kind || 'info'); }); }

  // ---------------- invitations: world.invites[to][from] = {until, no}; no: refused, kept a moment so it cannot be repeated at once ----------------
  function waiting(world, to, from) {
    var mine = world.invites && has.call(world.invites, to) && world.invites[to], a = mine && has.call(mine, from) && mine[from];
    return a && a.until > Date.now() ? a : null;
  }
  function plain(s) { return String(s == null ? '' : s).replace(/\s+/g, '').toLowerCase(); } // names are typed by hand: spaces and case do not matter
  function find(world, ch, m) { // who is meant: a tapped row sends the id, the field a name (this map first, should two share it)
    var list = [], n = plain(m.name), k, c;
    for (k in world.sessions) { c = world.state.chars[world.sessions[k].charId]; if (c && (m.id != null ? c.id === m.id : plain(c.name) === n)) list.push(c); }
    return list.sort(function (a, b) { return (b.sub === ch.sub) - (a.sub === ch.sub); })[0];
  }
  function invite(world, ch, m) {
    if (m.id == null && !plain(m.name)) return world.toast(ch.id, '초대할 사람의 이름을 적자.', 'bad');
    var t = find(world, ch, m), a = t && waiting(world, t.id, ch.id), n = ch.party ? members(world, ch.party).length : 1;
    var no = !t ? '그런 이름으로 접속한 사람이 없다.' : t === ch ? '자기 자신은 초대할 수 없다.' : t.party && t.party === ch.party ? t.name + '은(는) 이미 같은 파티다.' :
      t.party ? t.name + '은(는) 이미 다른 파티에 있다.' : n >= Math.max(seats(ch), seats(t)) ? FULL : a && a.no ? t.name + '이(가) 방금 거절했다. 조금 뒤에 다시 부르자.' : a ? t.name + '의 대답을 기다리는 중이다.' : '';
    if (no) return world.toast(ch.id, no, 'bad');
    world.invites = world.invites || {}; (world.invites[t.id] = world.invites[t.id] || {})[ch.id] = { until: Date.now() + ASK };
    world.send(t.id, { t: 'invite', id: ch.id, from: ch.name, lv: ch.level, job: ch.job, look: ch.look, fa: ch.equip.fashion && ch.equip.fashion.id, n: n, left: ASK / 1000 });
    world.toast(ch.id, t.name + '에게 초대를 보냈다.', 'good');
  }
  function answer(world, ch, m) { // the invitation being answered; without an id, the newest one still open
    var mine = world.invites && world.invites[ch.id] || {}, id = m.id != null ? String(m.id) : Object.keys(mine).filter(function (k) { return waiting(world, ch.id, k) && !mine[k].no; }).sort(function (a, b) { return mine[a].until - mine[b].until; }).pop();
    var a = id && waiting(world, ch.id, id); return a && !a.no ? world.charById(id) : null;
  }
  function accept(world, ch, m) {
    var a = answer(world, ch, m);
    if (!a) return world.toast(ch.id, '초대가 이미 지나갔다. 다시 불러 달라고 하자.', 'bad');
    delete world.invites[ch.id][a.id];
    if (!world.sessionOf(a.id)) return world.toast(ch.id, a.name + '이(가) 접속을 끊었다.', 'bad');
    if (ch.party) return world.toast(ch.id, ch.party === a.party ? '이미 같은 파티다.' : '이미 다른 파티에 있다. 먼저 그 파티에서 나와야 한다.', 'bad');
    var pid = a.party || a.id, list = a.party ? members(world, pid) : [a];
    if (list.length >= Math.max(seats(ch), seats(a))) { say(world, [ch, a], FULL, 'bad'); return; }
    if (!a.party) { a.partyAt = Date.now(); set(world, a, pid); }
    say(world, list, ch.name + '이(가) 파티에 들어왔다.', 'good');
    ch.partyAt = Date.now(); delete world.invites[ch.id]; set(world, ch, pid);
    world.toast(ch.id, a.name + '의 파티에 들어갔다.', 'good');
    list.concat(ch).forEach(function (c) { c.partyPts = 0; }); // the tally of contributions starts over, or whoever comes later would stay behind for good
    show(world, members(world, pid), pid);
  }
  function decline(world, ch, m) {
    var a = answer(world, ch, m); if (!a) return;
    world.invites[ch.id][a.id] = { until: Date.now() + AGAIN, no: true };
    world.toast(a.id, ch.name + '이(가) 초대를 거절했다.', 'info');
  }

  // ---------------- leaving ----------------
  function settle(world, pid) { // after someone went: one person is no party, and a party without its leader gets the one who has been in it longest
    var list = members(world, pid), lead = list[0];
    if (list.length === 1) { set(world, lead, null); world.toast(lead.id, '남은 사람이 없어 파티가 흩어졌다.', 'info'); }
    else if (lead && lead.id !== pid) {
      lead = list.filter(function (c) { return world.sessionOf(c.id); })[0] || lead;
      list.forEach(function (c) { set(world, c, lead.id); }); say(world, list, '이제 ' + lead.name + '이(가) 파티를 이끈다.');
    }
  }
  function leave(world, ch) { // also called when a character is deleted
    var pid = ch.party; if (!pid) return world.toast(ch.id, '들어가 있는 파티가 없다.', 'bad');
    set(world, ch, null); world.toast(ch.id, '파티에서 나왔다.', 'info');
    say(world, members(world, pid), ch.name + '이(가) 파티에서 나갔다.'); settle(world, pid);
  }
  function kick(world, ch, m) {
    var t = world.charById(m.id);
    if (!t || t === ch || ch.party !== ch.id || t.party !== ch.id) return world.toast(ch.id, '파티를 이끄는 사람만 내보낼 수 있다.', 'bad');
    set(world, t, null); world.toast(t.id, '파티에서 내보내졌다.', 'bad');
    say(world, members(world, ch.id), t.name + '을(를) 파티에서 내보냈다.'); settle(world, ch.id);
  }

  // ---------------- what players see ----------------
  function brief(c) { return { id: c.id, n: c.name, lv: c.level, job: c.job, look: c.look, fa: c.equip.fashion && c.equip.fashion.id }; }
  function show(world, list, pid) { // every member in the game gets the list when anything on it changed
    var sum = list.reduce(function (s, c) { return s + (c.partyPts || 0); }, 0);
    var msg = { t: 'party', cap: Math.max.apply(null, list.map(seats)), list: list.map(function (c) {
      var av = world.avatarOf(c), b = brief(c); b.sub = c.sub; b.hp = av ? Math.round(av.hp) : 0; b.mh = av ? av.st.maxHP : 1;
      if (!av) b.off = 1; if (c.id === pid) b.lead = 1; if (sum) b.pt = Math.round((c.partyPts || 0) / sum * 100); return b;
    }) }, txt = JSON.stringify(msg);
    list.forEach(function (c) { var s = world.sessionOf(c.id); if (s && s.party !== txt) { s.party = txt; s.send(msg); } });
  }
  function who(world, ch) { // whom to ask: people on this map first, then the closest levels
    var list = [], k, c;
    for (k in world.sessions) { c = world.state.chars[world.sessions[k].charId]; if (c && c !== ch && !(ch.party && c.party === ch.party)) list.push(c); }
    list.sort(function (a, b) { return (b.sub === ch.sub) - (a.sub === ch.sub) || Math.abs(a.level - ch.level) - Math.abs(b.level - ch.level); });
    world.send(ch.id, { t: 'who', list: list.slice(0, 30).map(function (c) { var b = brief(c); b.here = c.sub === ch.sub; b.busy = !!c.party; return b; }) });
  }

  // ---------------- once a second ----------------
  function tick(world, dt) {
    world.partyTimer = (world.partyTimer || 0) + dt; if (world.partyTimer < 1) return; world.partyTimer = 0;
    var now = Date.now(), seen = world.partySeen || (world.partySeen = {}), groups = {}, cs = world.state.chars, k, to, from, a, s, c;
    for (k in cs) if (cs[k].party) (groups[cs[k].party] = groups[cs[k].party] || []).push(cs[k]);
    for (k in groups) {
      var gone = groups[k].filter(function (c) { if (world.sessionOf(c.id) || !seen[c.id]) seen[c.id] = now; return now - seen[c.id] > GONE; }); // counted from the first look after a restart
      gone.forEach(function (c) { delete seen[c.id]; set(world, c, null); });
      if (gone.length) say(world, members(world, k), gone.map(function (c) { return c.name; }).join(', ') + '이(가) 오래 돌아오지 않아 파티에서 빠졌다.');
      settle(world, k);
    }
    for (k in groups) { a = groups[k].filter(function (c) { return c.party; })[0]; if (a) show(world, members(world, a.party), a.party); }
    for (k in world.sessions) { s = world.sessions[k]; c = cs[s.charId]; if (s.party && !(c && c.party)) { s.party = ''; s.send({ t: 'party', list: null }); } }
    for (to in world.invites) for (from in world.invites[to]) {
      a = world.invites[to][from]; if (a.until > now && world.sessionOf(to)) continue;
      delete world.invites[to][from]; if (!a.no && cs[to]) world.toast(from, cs[to].name + (a.until > now ? '이(가) 접속을 끊었다.' : '이(가) 초대에 대답하지 않았다.'), 'info');
    }
  }

  // ---------------- who earned what ----------------
  // A monster keeps three ledgers by avatar: dmgBy (damage that counted), took (blows it landed on them) and help (healing, shields and support
  // for others in the fight). A player's part is its share of the damage, and up to a quarter as much again each for taking blows and for
  // helping; those two fill up as the fight costs the party its own life, so a scratch earns nothing. A hired adventurer works for its owner.
  function shares(inst, m, players) { // players: avatars; fractions that add up to 1
    var ids = players.map(function (a) { return a.id; }), life = players.reduce(function (s, a) { return s + a.st.maxHP; }, 0), part = ids.map(function () { return 0; });
    function count(by, w) {
      var own = ids.map(function () { return 0; }), sum = 0, id, a, i;
      for (id in by) { a = inst.avatars[id]; i = a ? ids.indexOf(a.companion ? a.owner : id) : -1; if (i >= 0) { own[i] += by[id]; sum += by[id]; } }
      if (sum) own.forEach(function (v, j) { part[j] += v / sum * (w ? w * Math.min(1, sum / life) : 1); });
      return own;
    }
    var dealt = count(m.dmgBy), idle = players.map(function (a, i) { return !dealt[i] && a.job && jobById[a.job].kind === 'special'; }); // the life-skill jobs count for at least 70% of a fighter (T.supportShare)
    count(m.took, T.contrib.took); count(m.help, T.contrib.help);
    var fighters = part.filter(function (v, i) { return !idle[i]; }), low = fighters.length ? fighters.reduce(function (s, v) { return s + v; }, 0) / fighters.length * T.supportShare : 1;
    part = part.map(function (v, i) { return idle[i] ? Math.max(v, low) : v; });
    var all = part.reduce(function (s, v) { return s + v; }, 0);
    return part.map(function (v) { return all ? v / all : 1 / part.length; });
  }
  function cuts(part) { return part.map(function (v) { return T.contrib.even / part.length + (1 - T.contrib.even) * v; }); } // of a reward: some of it is everyone's, the rest goes by contribution
  function whole(total, cut) { // whole numbers that add up to total and are right on average: one random offset along the running sum
    var u = Math.random(), at = 0, all = cut.reduce(function (s, v) { return s + v; }, 0);
    return cut.map(function (v) { var a = Math.floor(at / all * total + u); at += v; return Math.floor(at / all * total + u) - a; });
  }
  function draw(cut) { return whole(1, cut).indexOf(1); } // one winner, by the same chances

  var OPS = { invite: invite, accept: accept, decline: decline, leave: leave, kick: kick, who: who };
  function op(world, ch, m) { if (has.call(OPS, m.do)) OPS[m.do](world, ch, m); }
  return { op: op, leave: leave, tick: tick, members: members, shares: shares, cuts: cuts, whole: whole, draw: draw };
})();
