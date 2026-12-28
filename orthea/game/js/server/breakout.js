// Breaking out of a prison (prison system plan, chapters 6 and 7): warders on their beats, being seen, the red alarm, doors, hatches and digging,
// what each trade can do in there, help from outside, the ways out of each prison, and the chase afterwards. The law itself is in server/prison.js.
var O = globalThis.O || (globalThis.O = {});

O.breakout = (function () {
  var T = O.DATA.T, W = O.DATA.world, U = O.util, R = T.prison, S = R.sight, AT = O.DATA.prisons, P = O.prison, MIN = 60000;
  var subById = U.byId(W.subregions);
  var HOME = { custody: 1, solo: 1, 'door:cell': 1 }, PUBLIC = { yard: 1, visit: 1 }; // where a prisoner belongs, and where anybody may be
  var HIDE = {}; Object.keys(AT).forEach(function (id) { HIDE[AT[id].hide] = 1; });

  function weak(clock) { return clock.phase !== 'day'; } // the barrier is thin at night and while the watch changes
  function shift(clock) { return clock.phase === 'dusk' || clock.phase === 'dawn'; }
  function working(world, ch) { return weak(world.clock) || !!(ch.jail && ch.jail.out); } // nobody is locked in half way by a sunrise
  function tell(world, ch, text, kind) { world.toast(ch.id, text, kind || 'info'); }
  function mark(inst, m, txt) { inst.emit({ t: 'fx', k: 'mark', x: m.x, y: m.y - m.h - 0.3, txt: txt }); }
  function people(world, inst) { var l = [], id, a, c; for (id in inst.avatars) { a = inst.avatars[id]; c = !a.companion && !a.dead && world.state.chars[id]; if (c) l.push([c, a]); } return l; }
  function armed(ch) { return !!ch.equip.weapon; }
  function tool(world, ch) { return ['jail_spike', 'jail_shard'].filter(function (k) { return world.countItem(ch, k) > 0; })[0]; }
  function on(m, now) { return m.warder && !m.guard && !m.dead && !(m.away > now); } // a warder of this house, on duty
  function hunted(inst, id) { return inst.monsters.some(function (m) { return on(m, inst.time) && m.hunt === id; }); }
  function move(world, inst, ch, av, p) { // somewhere else on this map; for a moment the page's older reports do not count (handlers.js, pos)
    av.x = p.x; av.y = p.y - 0.01; av.vx = av.vy = 0; av.heldUntil = inst.time + 1; av.toil = null;
    world.send(ch.id, { t: 'tp', x: av.x, y: av.y });
  }

  // ---------------- doors ----------------
  function begin(inst) { inst.healMul = 1 + R.heal; inst.gaol = { open: {}, foes: {}, crew: {}, dig: {}, squad: [], alarm: null, quiet: 0 }; O.gaol.doors(inst.map, {}); }
  function open(inst, name, sec) { var g = inst.gaol; g.open[name] = Math.max(g.open[name] || 0, inst.time + sec); O.gaol.doors(inst.map, g.open); }
  function inDoor(inst, D) { function hit(b) { var r = (b.pw || b.w) / 2 + 0.4; return !b.dead && b.x > D.x0 - r && b.x < D.x1 + 1 + r && b.y > D.y0 && b.y <= D.y1 + 2; } return inst.monsters.some(hit) || Object.keys(inst.avatars).some(function (k) { return hit(inst.avatars[k]); }); }
  function shut(inst) { // what stood open long enough closes, unless somebody is in it
    var g = inst.gaol, n, D, any = false;
    for (n in g.open) { if (g.open[n] > inst.time) continue; D = inst.map.jail.doors[n]; if (D && inDoor(inst, D)) g.open[n] = inst.time + 0.5; else { delete g.open[n]; if (g.dig[n]) g.dig[n] = 0; any = true; } }
    if (any) O.gaol.doors(inst.map, g.open);
  }

  // ---------------- warders ----------------
  function body(m, rank) { var w = R.warders[rank]; m.warder = rank; m.name = w.name; m.title = ''; m.hp = m.maxHp = w.hp; m.R = w.R; m.atk = w.atk; m.strongMul = w.strong; m.aggressive = false; m.pw = Math.min(m.pw || m.w, 1.9); m.ph = Math.min(m.ph || m.h, 4.6); return m; } // stooping, so that they get through their own doors
  function recruit(inst, rank, x, y) { var m = O.sim.spawnMonster(inst, { x: x, y: y, species: AT[inst.id].crew[rank - 1], grade: R.warders[rank].grade }, { minion: true }); body(m, rank).foes = inst.gaol.foes; return m; }
  function staff(world, inst, dt) { // every beat has its warder; who is struck down is replaced after a minute. Two more stand outside at night
    var g = inst.gaol, J = inst.map.jail, now = inst.time;
    J.posts.concat(J.night).forEach(function (b, i) {
      var m = g.crew[i], out = i >= J.posts.length && !world.clock.isNight, off;
      if (out) { if (m && !m.hunt) { inst.monsters = inst.monsters.filter(function (o) { return o !== m; }); delete g.crew[i]; } return; }
      if (m && m.dead) { m.goneAt = m.goneAt || now; if (now < m.goneAt + 60) return; m = null; }
      if (!m) { m = g.crew[i] = recruit(inst, 1, (b[0] + b[1]) / 2 + 0.5, b[2]); m.beat = [b[0] + 0.5, b[1] + 0.5]; m.patrolDir = i % 2 ? -1 : 1; }
      if (m.rallyUntil && m.rallyUntil < now) { m.raidBuff = 1; m.rallyUntil = 0; }
      off = !m.hunt && (m.x < m.beat[0] - 1 || m.x > m.beat[1] + 1 || Math.abs(m.y - b[2]) > (inst.map.water ? 6 : 1.5)); // a door fell shut behind them
      m.astray = off ? (m.astray || 0) + dt : 0; if (m.astray > 8) { m.x = (b[0] + b[1]) / 2 + 0.5; m.y = b[2] - 0.01; m.astray = 0; }
    });
  }
  function bribe(world, ch) { var inst = world.instances[ch.sub], g = inst && inst.gaol; if (g) [0, 1].forEach(function (i) { var m = g.crew[i]; if (m) { m.away = inst.time + R.bribeSec; m.hunt = null; } }); }

  // ---------------- being seen ----------------
  function suspect(inst, ch, av) { // what a warder makes of this person where they stand
    var J = ch.jail;
    if (av.taken) return null;
    if (J && J.at === inst.id) return J.out ? 'runner' : inst.gaol.foes[ch.id] ? 'rebel' : null;
    if (!PUBLIC[av.room]) return 'intruder';
    return P.wanted(ch) ? 'wanted' : inst.gaol.foes[ch.id] ? 'rebel' : null;
  }
  function hidden(inst, av) { var s = inst.gaol.smoke; return av.stealthUntil > inst.time && !(av.mimic > inst.time) || !!s && s.until > inst.time && Math.abs(av.x - s.x) < 4 && Math.abs(av.y - s.y) < 3; }
  function watch(world, inst, list, dt) {
    var g = inst.gaol, now = inst.time;
    list.forEach(function (p) {
      var ch = p[0], av = p[1], why = suspect(inst, ch, av), veil = av.mimic > now, still = Math.abs(av.vx || 0) < 0.8, keen = P.branded(ch) ? 1 + R.brand.sight : 1, seen = null, gone = hidden(inst, av);
      if (!why) { av.spot = 0; return; }
      if (!gone) inst.monsters.forEach(function (m) {
        if (seen || !on(m, now) || m.stunUntil > now) return;
        if (veil && still && Math.abs(av.x - m.x) + Math.abs(av.y - m.y) > 2) return; // a crate or a warder like any other, as long as it keeps still
        if (O.gaol.sees(inst.map, m, av, keen, !!m.hunt)) seen = m;
      });
      if (seen) {
        av.seenAt = now; av.spot = Math.min(1, (av.spot || 0) + dt / S.spot * (veil ? 0.3 : 1));
        if (av.spot >= 1 && !hunted(inst, ch.id)) raise(world, inst, seen, ch, av, why); else if (av.spot >= 1 && why !== 'wanted') accomplice(world, inst, ch, av);
      } else av.spot = Math.max(0, (av.spot || 0) - dt / 1.5);
      if (hunted(inst, ch.id) && (gone || g.alarm == null && now - (av.seenAt || 0) > S.lose)) {
        inst.monsters.forEach(function (m) { if (m.hunt === ch.id && !m.guard) { m.hunt = null; m.lookAt = av.x; m.lookUntil = now + 4; mark(inst, m, '?'); } });
        av.spot = 0; tell(world, ch, '교도관이 당신을 놓쳤다.', 'good');
      }
    });
  }
  function call(inst, id, x, y, r) { inst.monsters.forEach(function (o) { if (on(o, inst.time) && !o.hunt && Math.abs(o.x - x) < r && Math.abs(o.y - y) < Math.max(9, r / 2)) o.hunt = id; }); }
  function raise(world, inst, m, ch, av, why) { // found: a whistle, and everyone within earshot comes
    inst.gaol.foes[ch.id] = 1; av.seenAt = inst.time; mark(inst, m, '!'); call(inst, ch.id, m.x, m.y, 18); m.hunt = m.hunt || ch.id;
    inst.emit({ t: 'fx', k: 'whistle', x: m.x, y: m.y - m.h });
    tell(world, ch, why === 'wanted' ? '교도관이 수배범을 알아봤다!' : '호루라기가 울렸다. 교도관이 쫓아온다!', 'bad');
    if (why !== 'wanted') accomplice(world, inst, ch, av);
  }
  function accomplice(world, inst, ch, av) { // somebody from outside, seen at it
    if (ch.jail || av.marked) return; av.marked = 1;
    var f = AT[inst.id].faction; world.repChange(ch, { fac: f }, R.accomplice, '탈옥 방조'); O.rep.change(ch, { fac: f }, 0, { fixStage: -3 });
    P.note(ch, 2, '탈옥 방조'); ch.bounty = (ch.bounty || 0) + T.econ.bounty;
    tell(world, ch, '공범으로 지목됐다. 이제 당신도 수배범이다.', 'bad'); world.pushChar(ch);
  }
  function strikers(world, inst) { // whoever hits a warder and leaves them standing has been noticed
    var g = inst.gaol, now = inst.time;
    inst.monsters.forEach(function (m) {
      if (!m.warder || m.guard) return;
      for (var id in m.threat) {
        var av = inst.avatars[id], ch = world.state.chars[id]; if (!(m.threat[id] > 0) || !av || !ch || m.dead) continue;
        av.seenAt = now; if (!g.foes[id]) { g.foes[id] = 1; mark(inst, m, '!'); accomplice(world, inst, ch, av); }
        if (!m.hunt && on(m, now)) m.hunt = id; call(inst, id, m.x, m.y, 12);
      }
      m.threat = {};
    });
  }

  // ---------------- the red alarm ----------------
  function alarm(world, inst, text, ch) {
    var g = inst.gaol; if (g.alarm != null) return;
    g.alarm = inst.time; g.quiet = 0; g.squad = []; if (ch) g.foes[ch.id] = 1;
    people(world, inst).forEach(function (p) { tell(world, p[0], '전 구역 적색 경보! ' + text, 'bad'); });
  }
  function spotFor(inst, l, t) { // where reinforcements come from: this floor if there is one, never right on top of anybody
    var best = l[0], bs = 1e9; l.forEach(function (p) { var dx = Math.abs(p.x - t.x), s = Math.abs(p.y - t.y) * 4 + (dx < 6 ? 60 - dx : dx); if (s < bs) { bs = s; best = p; } }); return best;
  }
  function unbar(inst) { // the keys are theirs: during an alarm whoever hunts somebody opens the door between them
    ['cell', 'check', 'gate', 'store', 'vault'].forEach(function (n) {
      var D = inst.map.jail.doors[n];
      if (!inst.gaol.open[n] && inst.monsters.some(function (m) { var t = on(m, inst.time) && inst.avatars[m.hunt], d = m.w / 2 + 1.5; return t && m.x > D.x0 - d && m.x < D.x1 + 1 + d && Math.abs(m.y - D.y1 - 1) < 3 && Math.abs(t.y - m.y) < 4 && (m.x < D.x0) !== (t.x < D.x0); })) open(inst, n, 4);
    });
  }
  function alarmed(world, inst, list, dt) {
    var g = inst.gaol, J = inst.map.jail, now = inst.time; if (g.alarm == null) return;
    var out = list.filter(function (p) { var w = suspect(inst, p[0], p[1]); return w && (w !== 'wanted' || g.foes[p[0].id]); }), seen = out.filter(function (p) { return !hidden(inst, p[1]); });
    g.quiet = out.length ? 0 : g.quiet + dt; if (g.quiet > 30) return calm(world, inst);
    out.forEach(function (p) { g.foes[p[0].id] = 1; }); if (!seen.length) return;
    function nearest(m) { return seen.reduce(function (b, p) { return !b || Math.abs(p[1].x - m.x) + Math.abs(p[1].y - m.y) * 2 < Math.abs(b.x - m.x) + Math.abs(b.y - m.y) * 2 ? p[1] : b; }, null); }
    inst.monsters.forEach(function (m) { if (on(m, now) && (!m.hunt || !inst.avatars[m.hunt])) m.hunt = nearest(m).id; });
    function round(m, l) { // by the stairs, when their man stays on another floor
      var t = nearest(m), p; m.off = Math.abs(m.y - t.y) > 4 ? (m.off || 0) + dt : 0; if (m.off > 7) { p = spotFor(inst, l, t); m.x = p.x; m.y = p.y - 0.01; m.off = 0; m.windup = null; mark(inst, m, '!'); }
    }
    unbar(inst);
    if (now - g.alarm > 2) [0, 1].forEach(function (i) { // two of the riot squad
      var m = g.squad[i], p, t = seen[0][1], l = J.squads.filter(function (q) { var o = g.squad[1 - i]; return !o || o.dead || Math.abs(o.x - q.x) + Math.abs(o.y - q.y) > 3; });
      if (m && m.dead) { m.goneAt = m.goneAt || now; if (now < m.goneAt + 60) return; m = null; }
      if (!m) { p = spotFor(inst, l, t); m = g.squad[i] = recruit(inst, 2, p.x, p.y); m.beat = [p.x - 3, p.x + 3]; m.hunt = t.id; return mark(inst, m, '진압대'); }
      round(m, l);
    });
    if (g.boss && !g.boss.dead) round(g.boss, J.boss);
    if (!g.boss && now - g.alarm > R.alarmSec) governor(world, inst, spotFor(inst, J.boss, seen[0][1]), seen[0][0]);
  }
  function governor(world, inst, p, ch) {
    var g = inst.gaol; if (g.boss) return;
    g.boss = recruit(inst, 3, p.x, p.y); g.boss.beat = [p.x - 2, p.x + 2]; g.boss.hunt = ch.id; mark(inst, g.boss, '교도소장');
    people(world, inst).forEach(function (q) { tell(world, q[0], '교도소장이 직접 나섰다!', 'bad'); });
  }
  function calm(world, inst) {
    var g = inst.gaol, extra = g.squad.concat(g.boss || []);
    inst.monsters = inst.monsters.filter(function (m) { return extra.indexOf(m) < 0; }); inst.monsters.forEach(function (m) { if (m.warder && !m.guard) m.hunt = null; });
    g.alarm = null; g.squad = []; g.boss = null; g.quiet = 0; for (var id in g.foes) delete g.foes[id];
    people(world, inst).forEach(function (p) { p[1].marked = 0; tell(world, p[0], '경보가 풀렸다.', 'info'); });
  }

  // ---------------- where a prisoner may be ----------------
  function bounds(world, inst, ch, av, dt) {
    var J = ch.jail, g = inst.gaol, r = av.room, solo = J && J.solo > Date.now(); if (!J || J.at !== inst.id || av.taken) return;
    if (!J.out) {
      if (solo ? r === 'solo' : HOME[r] && r !== 'solo') return;
      if (solo || !(g.open.cell || g.open.breach || av.slip > inst.time)) return move(world, inst, ch, av, inst.map.jail[solo ? 'solo' : 'cell']);
      J.out = 1; J.choice = 0; J.back = 0; av.toil = null; tell(world, ch, '탈옥이 시작됐다. 교도관의 시야를 피해라.', 'rare'); world.pushChar(ch);
    } else if (J.out === 1) { // back in the cell before anyone noticed
      J.back = r === 'custody' && g.alarm == null && !hunted(inst, ch.id) && !(av.slip > inst.time) ? (J.back || 0) + dt : 0;
      if (J.back > 2) { J.out = 0; J.armed = 0; tell(world, ch, '들키지 않고 제자리로 돌아왔다. 형기가 다시 흐른다.', 'good'); world.pushChar(ch); }
    }
  }

  // ---------------- digging ----------------
  function dig(world, ch, av, inst, n) { // F at the grating: start or stop; once it is out, crawl through
    var g = inst.gaol, k = n.key;
    if (g.open[k]) return k === 'bars' ? tell(world, ch, '이미 뜯겨 나간 창살이다.') : crawl(world, ch, av, inst, k, 0);
    if (av.toil) { av.toil = null; return tell(world, ch, '손을 멈췄다. ' + Math.floor(g.dig[k] || 0) + '%까지 팠다.'); }
    if (ch.jail && !ch.jail.out && ch.jail.solo > Date.now()) return;
    if (!working(world, ch)) return tell(world, ch, '낮에는 결계가 창살을 붙들고 있다. 해가 진 뒤에 시도하자.', 'bad');
    if (!tool(world, ch) && !armed(ch)) return tell(world, ch, '맨손으로는 꿈쩍도 하지 않는다. 쇠꼬챙이나 곡괭이 파편이 있어야 한다.', 'bad');
    av.toil = { k: 'dig', x: n.x, y: n.y, key: k, next: 0 };
    tell(world, ch, '창살을 파기 시작했다. 소리가 새면 교도관이 온다. 다시 누르면 멈춘다.');
  }
  function digging(world, inst, ch, av, dt) {
    var g = inst.gaol, D = R.dig, t = av.toil, now = inst.time, k = t.key, used, w, far;
    if (av.end < 1) { av.toil = null; return tell(world, ch, '손에 힘이 빠졌다. 잠시 쉬자.', 'bad'); }
    av.end = Math.max(0, av.end - D.end * dt); av.combatUntil = now + 0.5; av.noise = Math.min(100, (av.noise || 0) + D.up * dt);
    g.dig[k] = Math.min(100, (g.dig[k] || 0) + D.perSec * dt);
    if (now >= t.next) { t.next = now + 0.8; world.send(ch.id, { t: 'toil', k: 'dig', p: Math.floor(g.dig[k]) }); }
    if (g.dig[k] >= 100) {
      av.toil = null; used = tool(world, ch); if (used) world.take(ch, used, 1); open(inst, k, 300); world.pushChar(ch);
      return tell(world, ch, '창살이 뜯겨 나갔다. 5분쯤 지나면 교도관이 다시 막을 것이다.', 'rare');
    }
    far = U.lerp(D.hear[0], D.hear[1], av.noise / 100);
    inst.monsters.forEach(function (m) { if (on(m, now) && Math.abs(m.x - av.x) + Math.abs(m.y - av.y) * 1.5 < far && (!w || Math.abs(m.x - av.x) < Math.abs(w.x - av.x))) w = m; });
    if (!w) return;
    if (!(av.heard > 0)) { mark(inst, w, '?'); tell(world, ch, '교도관이 소리를 들었다. 당장 멈춰라!', 'bad'); }
    w.lookAt = av.x; w.lookUntil = now + 5; av.heard = (av.heard || 0) + dt * 1.5; if (av.heard < 2.2) return;
    av.toil = null; av.heard = 0;
    if (ch.jail && !ch.jail.out) P.punish(world, ch, R.dig.addMin, '창살을 파다 들켰다'); else raise(world, inst, w, ch, av, ch.jail ? 'runner' : 'intruder');
  }
  function toil(world, inst, ch, av, dt) {
    var t = av.toil; av.heard = Math.max(0, (av.heard || 0) - dt * 0.5);
    if (t && (Math.abs(av.x - t.x) > 2 || Math.abs(av.y - t.y) > 2)) t = av.toil = null;
    if (!t || t.k !== 'dig') av.noise = Math.max(0, (av.noise || 0) - R.dig.down * dt);
    if (t && t.k === 'dig') digging(world, inst, ch, av, dt); else if (t) P.stroke(world, ch, inst, av);
  }

  // ---------------- things to use ----------------
  function crawl(world, ch, av, inst, name, up) { var h = inst.map.jail.hatches[name]; av.slip = inst.time + 3; move(world, inst, ch, av, h[up ? 0 : 1]); }
  function unlock(world, ch, inst, av, key, sec, how) {
    var g = inst.gaol, late = key === 'store' && world.countItem(ch, 'jail_plan') > 0; open(inst, key, sec); av.slip = inst.time + sec; tell(world, ch, how, 'good');
    if (key === 'store' && g.alarm == null) { if (late) { tell(world, ch, '시간표대로 순찰이 비는 틈이다. 20초 뒤면 들킨다.', 'info'); inst.later(20, function () { alarm(world, inst, '영치실이 털렸다.', ch); }); } else alarm(world, inst, '영치실 문이 열렸다.', ch); }
    if (key === 'vault') { alarm(world, inst, '소장 금고실이 뚫렸다.', ch); governor(world, inst, spotFor(inst, inst.map.jail.boss, av), ch); }
  }
  var DOOR = { cell: '감방 문', check: '검문소 문', gate: '정문', store: '영치실 문', vault: '소장 금고실 문' };
  var LABEL = { gaolwork: '노역장', gaolwindow: '면회 창구', gaollever: '개폐 레버', gaolkeys: '열쇠 걸이', gaollocker: '영치품 보관함', gaolvault: '소장 금고', gaolwall: '금이 간 외벽', gaolboat: '불 끈 나룻배', gaolscrawl: '벽의 낙서', gaolsecret: '막장 벽',
    gaolballoon: '묶어 둔 열기구', gaolrail: '부러진 난간', gaolshackle: '족쇄 해제대', gaoltide: '조류가 드나드는 틈', gaoldrain: '배수구 창살', gaolbars: '배수관 창살', gaolhatch: '맨홀', gaolcache: '표식이 새겨진 자리' };
  function label(n) { return n.type.indexOf('gaol') ? null : n.type === 'gaollock' ? DOOR[n.key] : /^old/.test(n.key || '') ? '노후 배수관' : LABEL[n.type]; }
  var NODE = {
    gaolwork: function (world, ch, av, inst, n) { P.work(world, ch, inst, av, n); },
    gaolwindow: function (world, ch) { if (ch.jail && !ch.jail.out) P.counter(world, ch); else tell(world, ch, '갇힌 사람이 행정관과 이야기하는 창구다.'); },
    gaolscrawl: function (world, ch) { P.scrawl(world, ch); },
    gaoldrain: dig, gaolbars: dig,
    gaolhatch: function (world, ch, av, inst, n) {
      var name = n.key.replace(/2$/, ''), up = name !== n.key;
      if (name === 'old' && !(av.echo > inst.time)) return;
      if ((name === 'drain' || name === 'old') && !inst.gaol.open[name]) return name === 'old' ? dig(world, ch, av, inst, { key: 'old', x: n.x, y: n.y }) : tell(world, ch, '창살로 막혀 있다.');
      crawl(world, ch, av, inst, name, up);
    },
    gaollock: function (world, ch, av, inst, n) {
      var k = n.key;
      if (inst.gaol.open[k]) return tell(world, ch, DOOR[k] + '이 열려 있다. ' + Math.ceil(inst.gaol.open[k] - inst.time) + '초 뒤에 닫힌다.');
      if (!working(world, ch)) return tell(world, ch, '낮에는 결계가 문을 봉하고 있다. 해가 진 뒤에 시도하자.', 'bad');
      if (world.countItem(ch, 'jail_key')) return unlock(world, ch, inst, av, k, 40, DOOR[k] + '을 마스터키로 열었다.');
      if (av.mimic > inst.time && (k === 'check' || k === 'gate')) return unlock(world, ch, inst, av, k, 20, '교도관인 줄 알고 문을 열어 주었다.');
      tell(world, ch, DOOR[k] + '이 잠겨 있다. 열쇠나 자물쇠를 푸는 솜씨가 필요하다.' + (k === 'check' || k === 'gate' ? ' 감시실의 레버로도 열린다.' : ''), 'bad');
    },
    gaollever: function (world, ch, av, inst) {
      if (!working(world, ch)) return tell(world, ch, '낮에는 결계가 쇠사슬을 붙들고 있다.', 'bad');
      open(inst, 'check', 150); open(inst, 'gate', 150); tell(world, ch, '쇠사슬 감기는 소리가 났다. 검문소와 정문이 2분 30초 동안 열린다.', 'good');
    },
    gaolkeys: function (world, ch) {
      if (world.countItem(ch, 'jail_key')) return tell(world, ch, '열쇠는 이미 챙겼다.');
      if (!world.give(ch, 'jail_key', 1)) return tell(world, ch, '가방이 가득 찼다.', 'bad');
      tell(world, ch, '마스터키를 챙겼다. 감옥 안의 모든 문이 열린다.', 'rare'); world.pushChar(ch);
    },
    gaollocker: function (world, ch, av, inst) {
      var K = ch.impound; if (!K || K.at !== inst.id || !(K.inv.length || Object.keys(K.equip).length)) return tell(world, ch, '당신의 이름이 적힌 칸은 비어 있다.');
      P.giveBack(world, ch, 'goods'); if (ch.jail) ch.jail.armed = 1; tell(world, ch, '빼앗긴 물건을 되찾았다. 이제 무기를 들고 싸울 수 있다.', 'rare');
    },
    gaolvault: function (world, ch, av, inst) {
      var K = ch.impound; if (!K || K.at !== inst.id || !K.vault.length) return tell(world, ch, '금고 안에 당신의 물건은 없다.');
      P.giveBack(world, ch, 'vault'); tell(world, ch, '소장 금고에서 온리원을 되찾았다!', 'rare');
    },
    gaolwall: function (world, ch) { tell(world, ch, '벽에 금이 가 있다. 밤에 바깥 교도관 둘을 쓰러뜨린 뒤 벽을 부수는 기술이나 폭탄을 쓰면 무너질 것 같다.'); },
    // the four ways only one prison has
    gaolboat: function (world, ch, av, inst) {
      if (!ch.jail || !ch.jail.out) return tell(world, ch, '사공이 고개를 젓는다. 태울 사람은 정해져 있다고 한다.');
      if (av.boat) return tell(world, ch, '사공이 밧줄을 풀고 있다.');
      av.boat = inst.time + 8; tell(world, ch, '사공이 밧줄을 푼다. 8초 동안 배 옆에서 버텨라.', 'bad');
    },
    gaolsecret: function (world, ch, av) {
      if (!ch.flags.gaol_tunnel) return tell(world, ch, '막다른 벽이다. 두드리면 빈 소리가 난다.');
      tell(world, ch, '벽을 세 번 두드리자 바위가 밀려났다.', 'rare'); leave(world, ch, 'r11_6');
    },
    gaolballoon: function (world, ch, av, inst) {
      var g = inst.gaol; if (ch.jail) return; if (g.net > inst.time) return tell(world, ch, '열기구가 탑 아래를 맴돌고 있다.');
      if (ch.or < 22) return tell(world, ch, '빌리는 값 22 오르가 모자란다.', 'bad');
      ch.or -= 22; g.net = inst.time + 300; tell(world, ch, '열기구를 띄웠다. 5분 동안 탑 아래에서 떨어지는 사람을 받는다.', 'good'); world.pushChar(ch);
    },
    gaolrail: function (world, ch, av, inst) { tell(world, ch, caught(world, inst) ? '저 아래에서 누군가 기다린다. 지금 뛰어내리면 받아 줄 것이다.' : shift(world.clock) ? '바람이 바뀌며 기류가 솟구친다. 지금 뛰어내리면 살 수 있다.' : '바람이 없다. 받아 줄 사람 없이 뛰어내리면 죽는다.', caught(world, inst) || shift(world.clock) ? 'good' : 'bad'); },
    gaolshackle: function (world, ch) {
      var J = ch.jail; if (!J || !J.out || J.unbound) return tell(world, ch, '수압 족쇄를 채우고 푸는 곳이다.');
      if (!world.countItem(ch, 'jail_key') && !tool(world, ch)) return tell(world, ch, '열쇠나 쇠꼬챙이가 있어야 족쇄를 풀 수 있다.', 'bad');
      J.unbound = 1; tell(world, ch, '수압 족쇄가 풀렸다. 몸이 가벼워졌다.', 'good'); world.pushChar(ch);
    },
    gaoltide: function (world, ch) {
      if (!ch.jail || !ch.jail.out) return tell(world, ch, '해류가 산호 협곡 쪽으로 빨려 든다.');
      if (!shift(world.clock)) return tell(world, ch, '물살이 거꾸로 흐른다. 조류가 바뀌는 새벽이나 황혼에만 탈 수 있다.', 'bad');
      tell(world, ch, '해류에 몸을 맡겼다. 산호 협곡까지 떠밀려 간다.', 'rare'); leave(world, ch, AT.r22_p.hide);
    }
  };
  function node(world, ch, av, inst, n) {
    if (n.type === 'gaolcache') return P.cache(world, ch, inst, n);
    if (av.taken || !NODE[n.type]) return;
    NODE[n.type](world, ch, av, inst, n);
  }
  function leave(world, ch, to) { world.changeMap(ch, to, null); }
  function gate(world, ch, inst, av, p) { // why a way out of this map cannot be taken just now
    if (av.snareUntil > inst.time) return '묶여 있어 지나갈 수 없다.';
    if (p.out === 'far' && ch.sub === 'r11_p' && !world.clock.isNight) return '수정 빛이 환해 갱도 끝이 훤히 보인다. 빛이 꺼지는 침묵기까지 기다려야 한다.';
  }

  // what each prison does to those who run
  function nature(world, inst, ch, av, dt) {
    var g = inst.gaol, J = ch.jail, cut = 0;
    if (av.boat) { if (Math.abs(av.x - boatAt(inst)) > 3) { av.boat = 0; tell(world, ch, '배에서 멀어졌다.', 'bad'); } else if (inst.time >= av.boat) { av.boat = 0; tell(world, ch, '나룻배가 소리 없이 항구를 벗어났다.', 'rare'); return leave(world, ch, AT.r7_p.hide); } }
    if (g.flood && av.room === 'pipe') { cut = 0.04; if (!av.wet) { av.wet = 1; tell(world, ch, '밀물이 하수구로 밀려든다! 숨이 막힌다.', 'bad'); } } else av.wet = 0;
    if (inst.id === 'r22_p' && J && J.out && !J.unbound) { cut += 0.015; if (!av.pressed) { av.pressed = 1; tell(world, ch, '수압 족쇄가 조여 온다. 체력이 줄고 몸이 무겁다. 감시실에 해제대가 있다.', 'bad'); } }
    if (cut) { av.combatUntil = Math.max(av.combatUntil || 0, inst.time + 1); av.hp -= av.st.maxHP * cut * dt; if (av.hp <= 0) inst.killPlayer(av, null); } // no rest while it lasts
  }
  function boatAt(inst) { return inst.map.nodes.filter(function (n) { return n.type === 'gaolboat'; })[0].x; }
  function caught(world, inst) { // somebody below who will break a fall: a balloon, a juggler, or a tamer whose dragon can carry
    return inst.gaol.net > inst.time || people(world, inst).some(function (p) { return p[1].dragon >= 2 && p[1].room === 'yard' && !p[0].jail; });
  }
  function fell(world, ch, inst, av) { // off the tower
    if (av.y < inst.map.h - 8) return;
    var safe = caught(world, inst), up = shift(world.clock);
    if (!safe && !up) return inst.killPlayer(av, null);
    if (ch.jail && !ch.jail.out) ch.jail.out = 1;
    tell(world, ch, safe ? '떨어지는 몸을 누군가 받아 냈다!' : '솟구치는 기류가 몸을 받아 올렸다!', 'rare');
    leave(world, ch, AT[inst.id][safe ? 'hide' : 'far']);
  }

  // ---------------- what a trade can do in there ----------------
  function lockBy(inst, av) { return inst.map.nodes.filter(function (n) { return n.type === 'gaollock' && !inst.gaol.open[n.key] && Math.abs(n.x - av.x) < 3 && Math.abs(n.y - av.y) < 3; })[0]; }
  function noise(inst, x, y) { inst.monsters.forEach(function (m) { if (on(m, inst.time) && Math.abs(m.x - x) < 26 && Math.abs(m.y - y) < 10) { m.lookAt = x; m.lookUntil = inst.time + 8; mark(inst, m, '?'); } }); inst.emit({ t: 'fx', k: 'whistle', x: x, y: y - 1 }); }
  var CRAFT = {
    'thief.a2': { no: function (inst, av) { return lockBy(inst, av) ? null : '가까이에 잠긴 문이 없다.'; }, act: function (world, ch, inst, av) {
      var n = lockBy(inst, av), e = O.stats.effStats(ch.stats); if (!n) return;
      if (Math.random() < U.clamp(0.35 + (e.DEX + e.LUK) * 0.003 - (n.key === 'vault' ? 0.2 : 0), 0.1, 0.95)) return unlock(world, ch, inst, av, n.key, 60, DOOR[n.key] + '의 자물쇠를 풀었다.');
      tell(world, ch, '자물쇠가 튕기며 경보음이 울렸다!', 'bad'); noise(inst, av.x, av.y);
    } },
    'phantom_thief.a3': { act: function (world, ch, inst, av) { // the wire takes them over the next closed door
      var J = inst.map.jail, k, D, best = null, d, f = av.facing;
      for (k in J.doors) { D = J.doors[k]; d = f > 0 ? D.x0 - av.x : av.x - D.x1 - 1; if (!DOOR[k] || inst.gaol.open[k] || Math.abs(D.y1 + 1 - av.y) > 3 || d < -1 || d > 12 || best && best.d < d) continue; best = { d: d, D: D }; }
      av.stealthUntil = Math.max(av.stealthUntil || 0, inst.time + 3);
      if (best) { av.slip = inst.time + 3; move(world, inst, ch, av, { x: f > 0 ? best.D.x1 + 2 : best.D.x0 - 1, y: best.D.y1 + 1 }); tell(world, ch, '갈고리 줄을 걸어 문 위 틈으로 넘어갔다.', 'good'); }
    } },
    'glitch_artist.a1': { act: function (world, ch, inst, av) { av.slip = inst.time + 2.5; world.send(ch.id, { t: 'power', p: 'ghost', sec: 1.5 }); tell(world, ch, '1.5초 동안 닫힌 문을 통과한다. 바깥벽은 지날 수 없다.', 'good'); } },
    'mimic.a1': { act: function () { } }, // the disguise itself is in guards.js
    'shadow_puppeteer.a1': { no: function (inst, av) { var n = goal(inst), dx = n.x - av.x, dy = n.y - av.y; return dx * dx + dy * dy > 900 ? '감시실까지 닿지 않는다. 30m 안으로 다가가야 한다.' : null; }, act: function (world, ch, inst, av) {
      inst.summons = inst.summons.filter(function (s) { return s.owner !== ch.id || s.kind === 'shade'; });
      inst.summons.push({ id: 's' + (inst.seq++), owner: ch.id, kind: 'shade', name: '그림자 분신', x: av.x, y: av.y, w: 0.6, h: 1.6, vx: 0, vy: 0, until: inst.time + 30, atkCd: Infinity, busy: true, range: 0, S: 0, to: goal(inst, world.countItem(ch, 'jail_key') ? 'gaollever' : 'gaolkeys') });
      tell(world, ch, '그림자 분신을 감시실로 보냈다. 교도관의 불빛에 닿으면 부서진다.', 'good');
    } },
    'echo_locator.a1': { act: function (world, ch, inst, av) {
      var J = inst.map.jail; av.echo = inst.time + 180;
      world.send(ch.id, { t: 'reveal', list: J.hatches.old.concat(J.hatches.end).map(function (p) { return { x: p.x, y: p.y, type: 'gaolhatch' }; }), pipes: 180 });
      tell(world, ch, '메아리가 순찰이 없는 노후 배수관을 그려 냈다. 3분 동안 지도에 보인다.', 'rare');
    } }
  };
  function goal(inst, type) { return inst.map.nodes.filter(function (n) { return n.type === (type || 'gaolkeys'); })[0]; }
  function shades(world, inst, dt) {
    inst.summons.forEach(function (s) {
      if (s.kind !== 'shade' || s.until < inst.time) return;
      var ch = world.state.chars[s.owner], av = inst.avatars[s.owner], dx = s.to.x - s.x, dy = s.to.y - s.y, d = Math.sqrt(dx * dx + dy * dy), k = Math.min(1, 7 * dt / Math.max(d, 0.01)), by; if (!av) return;
      s.x += dx * k; s.y += dy * k; s.facing = dx < 0 ? -1 : 1;
      by = inst.monsters.filter(function (m) { return on(m, inst.time) && O.gaol.sees(inst.map, m, { x: s.x, y: s.y, vx: 9 }, 1); })[0];
      if (by) { s.until = 0; av.status['기절'] = inst.time + 3; inst.emit({ t: 'pstatus', id: av.id, k: '기절', until: inst.time + 3, dur: 3 }); tell(world, ch, '분신이 불빛에 타 버렸다. 본체의 위치가 드러났다!', 'bad'); raise(world, inst, by, ch, av, ch.jail ? 'runner' : 'intruder'); }
      else if (d < 0.4) { s.until = 0; NODE[s.to.type](world, ch, av, inst, s.to); }
    });
  }
  function barred(ch, sub, skill) { // what the barrier forbids. The page asks too, for it moves the body by itself
    var J = ch.jail, here = sub.kind === 'prison';
    if ((here || J) && O.skillparse.get(skill).teleport && !P.HOLD[skill.id]) return '마력 억제 결계가 이동 마법을 막는다.'; // the hunters' skills only speak of it
    if (here && J && J.at === sub.id && !CRAFT[skill.id] && !J.armed) return J.solo > Date.now() && !J.out ? '독방에서는 아무 기술도 나오지 않는다.' : '마력 억제 결계 때문에 전투 기술이 나오지 않는다.';
  }
  function refuse(world, ch, inst, av, skill) { // why a skill does not come out here, if so
    var J = ch.jail, here = inst.sub.kind === 'prison', c = CRAFT[skill.id], no;
    if (av.taken) return '손발이 묶여 있다.';
    if (av.muteUntil > inst.time) return '마력 억제 투망에 걸려 기술이 나오지 않는다.';
    if ((no = barred(ch, inst.sub, skill))) return no;
    if (!here || J && J.at !== inst.id) return;
    if (J && !J.out && J.solo > Date.now()) return '독방에서는 아무 기술도 나오지 않는다.';
    if (c) return working(world, ch) ? c.no && c.no(inst, av) : '낮에는 결계가 두껍다. 밤이나 황혼, 새벽에만 쓸 수 있다.';
  }
  function done(world, ch, inst, av, skill) {
    if (P.HOLD[skill.id]) P.snare(world, ch, inst, av, skill);
    if (skill.id === 'broker.a2') P.launder(world, ch);
    if (inst.sub.kind !== 'prison') return;
    if (CRAFT[skill.id]) CRAFT[skill.id].act(world, ch, inst, av);
    if (skill.id === 'jongleur.a2') inst.gaol.net = Math.max(inst.gaol.net || 0, inst.time + 10);
    if (/^(master_architect\.a3|destroyer\.a2|alchemy_hunter\.a1)$/.test(skill.id)) blast(world, ch, inst, av);
  }
  function blast(world, ch, inst, av) { // the weak spot in the outer wall, from outside
    var n = inst.gaol && inst.map.nodes.filter(function (o) { return o.type === 'gaolwall'; })[0], g = inst.gaol, k = inst.map.jail && inst.map.jail.posts.length;
    if (!n || Math.abs(n.x - av.x) > 9 || Math.abs(n.y - av.y) > 4 || g.open.breach) return;
    if (!world.clock.isNight) return tell(world, ch, '낮에는 결계가 벽을 붙들고 있다. 밤이 되어야 무너진다.', 'bad');
    if ([k, k + 1].some(function (i) { return g.crew[i] && on(g.crew[i], inst.time); })) return tell(world, ch, '벽을 지키는 교도관이 아직 서 있다. 먼저 쓰러뜨려야 한다.', 'bad');
    open(inst, 'breach', R.breachSec); inst.emit({ t: 'fx', k: 'slam', x: n.x, y: n.y, r: 4 });
    people(world, inst).forEach(function (p) { tell(world, p[0], '외벽이 무너졌다! 60초 동안 빠져나갈 수 있다.', 'rare'); }); alarm(world, inst, '외벽이 뚫렸다.', ch);
  }
  function use(world, ch, inst, av, what) { // things for the escape; true: used up
    if (!inst.gaol) { tell(world, ch, '감옥 안에서만 쓸 수 있다.', 'bad'); return false; }
    if (what === 'cloak') { av.stealthUntil = inst.time + 20; tell(world, ch, '망토를 둘렀다. 20초 동안 교도관의 눈에 띄지 않는다.', 'good'); }
    if (what === 'smoke') { inst.gaol.smoke = { x: av.x, y: av.y, until: inst.time + 6 }; inst.emit({ t: 'fx', k: 'smoke', x: av.x, y: av.y }); tell(world, ch, '연막이 퍼졌다. 6초 동안 이 안은 보이지 않는다.', 'good'); }
    return true;
  }

  // ---------------- outside ----------------
  function onEnter(world, ch, sub, inst, av) {
    var J = ch.jail, r, i;
    if (sub.kind !== 'prison' && !J) P.kitless(ch);
    if (!J) return;
    if (sub.id === J.at) { if (J.out === 2) { J.out = 1; J.run = null; } return; }
    if (!J.out) { ch.jail = null; return; } // an administrator has moved them
    if (J.out === 1) { J.out = 2; J.run = { left: R.flight.sec, path: [], m: 0 }; tell(world, ch, '감옥을 벗어났다! 긴급 수배가 떨어졌다. 5분을 버티거나 300m 넘게 달아나거나 은신처에 닿으면 자유다.', 'bad'); }
    r = J.run; i = r.path.map(function (p) { return p.s; }).indexOf(sub.id);
    if (i >= 0) { r.path.length = i + 1; r.path[i].x = av.x; } else r.path.push({ s: sub.id, x0: av.x, x: av.x });
    if (HIDE[sub.id]) return escaped(world, ch);
    var x = av.x, y = av.y, at = J.at;
    inst.later(2.5, function () { // two come after them, through the same door
      if (!ch.jail || ch.jail.run !== r || ch.sub !== sub.id || inst.monsters.some(function (m) { return m.warder && m.guard === ch.id; })) return; // another flight, or here before and back again
      [0, 1].forEach(function (k) {
        var px = U.clamp(x + (k ? 1.5 : -1.5), 2, inst.map.w - 2), m = O.sim.spawnMonster(inst, { x: px, y: inst.map.water ? y : inst.map.surfBelow(px, y - 1), species: AT[at].crew[0], grade: 2 }, { minion: true });
        body(m, 1); m.name = '추격 교도관'; m.guard = m.hunt = ch.id; m.foes = {}; m.foes[ch.id] = 1; m.beat = [px - 4, px + 4];
      });
      tell(world, ch, '추격대가 따라붙었다!', 'bad');
    });
  }
  function track(world, ch, sec) {
    var r = ch.jail.run, av = world.avatarOf(ch); if (!r || !r.path.length) return;
    r.path[r.path.length - 1].x = av.x; r.left -= sec; r.m = (r.rode || 0) + r.path.reduce(function (s, p) { return s + Math.abs(p.x - p.x0); }, 0);
    if (r.left <= 0 || r.m > R.flight.m) escaped(world, ch);
  }
  function rode(ch) { if (ch.jail && ch.jail.run) ch.jail.run.rode = R.flight.m + 1; } // a balloon or a ferry leaves every pursuer behind
  function escaped(world, ch) {
    var J = ch.jail, A = AT[J.at], inst = world.instances[ch.sub];
    ch.jail = null; P.kitless(ch); O.rep.ensure(ch).fac[A.faction] = -10000; ch.bounty = Math.max(ch.bounty || 0, Math.min(R.flight.bountyMax, Math.max(T.econ.bounty, ch.bounty || 0) * R.flight.bounty));
    ch.record.escapes++; ch.fugitive = 1; ch.manhunt = Date.now() + R.flight.hintMin * MIN; ch.hintAt = 0;
    if (inst) inst.monsters = inst.monsters.filter(function (m) { return m.guard !== ch.id; });
    tell(world, ch, '탈옥에 성공했다! 남은 형량과 벌금은 없던 일이 됐다.', 'rare');
    tell(world, ch, '대신 이 땅의 평판이 바닥까지 떨어지고 현상금이 ' + U.fmt(ch.bounty) + ' 오르가 됐다. 30분 동안 추적자들에게 위치가 알려진다.', 'bad');
    if (ch.impound) tell(world, ch, '빼앗긴 물건은 감옥에 남았다. 브로커에게 값을 치르면 되찾을 수 있다.', 'info');
    world.broadcast({ t: 'msg', text: '[소문] ' + ch.name + '이(가) ' + A.name + '에서 탈옥했다.', kind: 'rumor' });
    world.addCounter(ch, 'jailbreak', 1); world.log(ch, A.name + '에서 탈옥했다.'); world.checkDiscovery(ch); world.pushChar(ch); world.save();
  }
  function died(world, ch, spared) { // on the run. What the prison still held goes the way of everything else they carried
    var J = ch.jail, f; if (!J) return; f = AT[J.at].faction;
    ch.jail = null; O.rep.change(ch, { fac: f }, 0, { fixStage: -3 }); ch.bounty = Math.max(T.econ.bounty, ch.bounty || 0); ch.fugitive = 1;
    if (ch.impound && !spared) { ch.impound.vault.forEach(function (it) { O.worldEvents.releaseOnlyOne(world, it.onlyOne); }); ch.impound = null; }
    world.log(ch, AT[J.at].name + '에서 달아나다 쓰러졌다. 수배는 풀리지 않았다.');
  }

  // ---------------- every step ----------------
  function tick(world, inst, dt) {
    var g = inst.gaol, list = people(world, inst), c = world.clock;
    g.flood = inst.id === 'r7_p' && c.phase === 'night' && c.phaseProgress > 0.5;
    shut(inst); staff(world, inst, dt);
    list.forEach(function (p) {
      var ch = p[0], av = p[1]; av.room = O.gaol.room(inst.map, av.x, av.y) || av.room;
      bounds(world, inst, ch, av, dt); if (av.toil || av.noise || av.heard) toil(world, inst, ch, av, dt); nature(world, inst, ch, av, dt);
    });
    list = people(world, inst); // some may have left by now
    strikers(world, inst); shades(world, inst, dt); watch(world, inst, list, dt); alarmed(world, inst, list, dt);
  }
  function view(inst) { // what the page needs of it, for everybody in the place
    var g = inst.gaol, now = inst.time; if (!g) return undefined;
    return { o: Object.keys(g.open), al: g.alarm != null ? Math.round(now - g.alarm) : undefined, fl: g.flood || undefined, sm: g.smoke && g.smoke.until > now ? [+g.smoke.x.toFixed(1), +g.smoke.y.toFixed(1)] : undefined };
  }
  function mine(ch, av, inst) { // and what only this person sees
    var j = P.mine(ch), g = inst.gaol; if (!j && !g) return undefined;
    j = j || {}; if (!g) return j;
    if (av.spot) j.spot = +av.spot.toFixed(2); if (av.noise) j.noise = Math.round(av.noise); if (av.toil && av.toil.k === 'dig') j.dig = Math.floor(g.dig[av.toil.key] || 0); if (av.toil) j.toil = av.toil.k; if (hunted(inst, ch.id)) j.hunted = 1;
    return j;
  }
  return { begin: begin, tick: tick, view: view, mine: mine, move: move, bribe: bribe, shift: shift, weak: weak, open: open, alarm: alarm, node: node, label: label, gate: gate, fell: fell, barred: barred, refuse: refuse, done: done, blast: blast, use: use, onEnter: onEnter, track: track, rode: rode, escaped: escaped, died: died, body: body };
})();
