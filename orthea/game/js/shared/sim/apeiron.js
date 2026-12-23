// The last boss (plan v2.6, final boss sheet): 절대공허 아페이론 in the void pit at the bottom of Tartaros. Its own numbers, three phases and patterns.
// Everything that changes during the fight is one plain object on the map instance (inst.vo); view() is the picture of it that clients draw.
var O = globalThis.O || (globalThis.O = {});

O.apeiron = (function () {
  var U = O.util, C = O.combat, E = O.DATA.T.env;
  var ID = 'm277', ADD = 'm449', LAIR = 'r15_4', TOP = 2; // TOP: how high the footholds hang, tiles
  var STATS = { hp: 42000000, R: 310, atk: 6200, strong: 3.3, wipe: 5.5, posture: 3600, groggy: 4.5, cc: 0.9, ccDur: 0.15 };
  // the other Grade 5 lairs. A species that lives in no other place lets kills from before this record count too
  var RAIDS = { r15_1: 0, r15_2: 'm275', r15_3: 0, r20_4: 'm367', r25_7: 'm447' };
  var CUT = { 'void_cutter.a1': 1, 'lore_logician.a1': 1, 'dragon_tamer3.a3': 1 }; // skills whose own text cuts an invincible barrier
  var ENVS = ['cold', 'heat', 'pressure', 'storm'];

  function living(inst) { var o = []; for (var k in inst.avatars) if (!inst.avatars[k].dead) o.push(inst.avatars[k]); return o; }
  // footholds are tiles laid over the map; the map object is shared by everyone in the lair
  function pads(map, xs) {
    var e = null;
    if (xs && xs.length) { e = {}; xs.forEach(function (x) { for (var k = -1; k < 2; k++) e[(map.base - TOP) * map.w + Math.floor(x) + k] = O.mapgen.PLAT; }); }
    map.extra = e;
  }
  function fresh(inst, m) {
    var o = ENVS.slice(), i, j, t;
    for (i = 3; i > 0; i--) { j = Math.floor(Math.random() * (i + 1)); t = o[i]; o[i] = o[j]; o[j] = t; }
    pads(inst.map, null);
    return (inst.vo = { id: m.id, phase: 1, at: 0, since: 0, order: o, env: null, envOff: false, stacks: {}, gates: [0.5, 0.3], barrier: 0, fault: null, rush: null,
      lo: 1, hi: inst.map.w - 1, burnAt: 0, empty: 0 });
  }
  function end(inst) { // it fell, or starts over: its footholds and followers go with it
    pads(inst.map, null); inst.vo = null;
    inst.monsters.forEach(function (o) { if (o.minion && !o.dead) { o.dead = true; o.hp = 0; o.respawnAt = Infinity; inst.emit({ t: 'kill', id: o.id, x: o.x, y: o.y }); } });
  }
  function reset(inst, m) {
    m.hp = m.maxHp; m.posture = 0; m.threat = {}; m.dmgBy = {}; m.took = {}; m.help = {}; m.target = null; m.windup = null; m.lastCombat = 0; m.status = {}; m.debuffs = []; m.primer = {}; m.primerStacks = {}; m.buildup = {};
    m.x = m.spawnX; end(inst); fresh(inst, m);
  }
  function mark(inst, a, txt, id) { inst.emit({ t: 'fx', k: 'mark', x: a.x, y: a.y - (a.st ? 2.4 : a.h * 0.7), txt: txt, id: id }); }
  function hold(a, key, v, until, src) { a.buffs = a.buffs.filter(function (b) { return b.src !== src || b.key !== key; }); a.buffs.push({ key: key, v: v, until: until, src: src }); }
  function cast(inst, m, kind, t, mult) { m.vx = 0; m.windup = { kind: kind, at: inst.time + t, mult: mult, vo: 1 }; inst.emit({ t: 'tele', id: m.id, k: kind, dur: t, r: 0, p: inst.vo.phase }); }
  function burn(inst, m, a, part) { // the void itself: neither armour nor a guard helps, only being untouchable does
    var now = inst.time, d = a.st.maxHP * part, ab;
    if (a.dead || a.invulnUntil > now) return;
    if (a.shield > 0) { ab = Math.min(a.shield, d); a.shield -= ab; d -= ab; }
    a.hp -= d; a.combatUntil = now + 5;
    if (a.hp <= 0 && a.undyingUntil > now) a.hp = 1;
    inst.emit({ t: 'hurt', id: a.id, v: Math.round(d), guard: false, just: false, x: a.x, y: a.y - 1.7, kb: 0, dir: 1, stun: 0 });
    if (a.hp <= 0) inst.killPlayer(a, m);
  }
  function safe(inst, v, a) { // on one of the three footholds, or in the air
    var top = inst.map.base - TOP;
    if (Math.abs(a.y - top) < 0.3 && v.fault.x.some(function (x) { return Math.abs(a.x - x) < 1.9; })) return true;
    return a.airUntil > inst.time || !a.onLadder && inst.map.surfBelow(a.x, a.y - 0.3) - a.y > 0.25;
  }
  function corrupt(inst, v, a) {
    var has = function (id) { return (a.passives || []).some(function (p) { return p.id === id; }); };
    if (has('chaos_waker.p1') || (has('void_cutter.p2') || has('dragon_tamer3.p1')) && Math.random() < 0.4) return;
    var s = v.stacks[a.id] || (v.stacks[a.id] = { n: 0 });
    s.n = Math.min(3, s.n + 1); s.until = inst.time + 30;
    mark(inst, a, '공허 잠식 ' + s.n, a.id);
  }
  function strike(inst, m, w) {
    var v = inst.vo, now = inst.time;
    if (w.kind === 'wipe') {
      v.barrier = 0; // the barrier goes with the blow it was gathering
      living(inst).forEach(function (a) { C.hitPlayer(inst, m, a, { mult: w.mult, kind: 'wipe', kb: 4 }); });
      inst.emit({ t: 'fx', k: 'wipe', x: m.x, y: m.y, sp: m.species });
    } else if (w.kind === 'summon') {
      [-3, 3].forEach(function (d) { var a = O.sim.spawnMonster(inst, { x: U.clamp(m.x + d, v.lo + 1, v.hi - 1), y: m.y, species: ADD, grade: 3 }, { minion: true }); if (a) { a.aggressive = true; a.boss = false; } });
      inst.emit({ t: 'fx', k: 'summon', x: m.x, y: m.y, sp: m.species });
    } else if (w.kind === 'gaze') { // brands whoever holds it, then goes for the second on its list
      var ids = Object.keys(m.threat).filter(function (id) { return inst.avatars[id] && !inst.avatars[id].dead; }).sort(function (a, b) { return m.threat[b] - m.threat[a]; });
      var tank = ids.indexOf(m.target) >= 0 ? m.target : ids[0]; if (!tank) return;
      var prey = ids.filter(function (id) { return id !== tank; })[0] || tank;
      hold(inst.avatars[tank], 'Rpct', -40, now + 5, 'void_brand'); mark(inst, inst.avatars[tank], '공허 낙인: 방어력 -40%', tank);
      m.target = prey; m.tauntUntil = now + 2; v.rush = { id: prey, until: now + 1.4 };
    }
  }
  function slam(inst, m) {
    var r = m.w / 2 + 2.4;
    living(inst).forEach(function (a) { if (Math.abs(a.x - m.x) <= r && Math.abs(a.y - m.y) < 4) C.hitPlayer(inst, m, a, { mult: m.strongMul, kind: 'strong', kb: 3 }); });
    inst.emit({ t: 'fx', k: 'slam', x: m.x, y: m.y, r: r, sp: m.species });
  }
  // From the monster tick. true: this frame it stands or moves by its own rule; false: the common monster rules go on.
  function tick(inst, m, dt, cc) {
    var now = inst.time, v = inst.vo && inst.vo.id === m.id ? inst.vo : fresh(inst, m), all = living(inst), k, a;
    if (!v.at) {
      if (!m.target && !m.lastCombat) return false;
      v.at = v.since = now; v.faultAt = now + 18; v.gazeAt = now + 9; v.addAt = now + 30; inst.emit({ t: 'fx', k: 'vphase', x: m.x, y: m.y, n: 1 });
    }
    if (all.length) v.empty = 0; else if ((v.empty += dt) > 8) { reset(inst, m); return true; } // nobody left standing: it heals and waits where it stood
    k = m.hp <= m.maxHp * 0.25 ? 3 : m.hp <= m.maxHp * 0.65 ? 2 : 1;
    if (k > v.phase) { v.phase = k; v.since = now; v.envOff = false; v.stackAt = now + 6; v.wipeAt = now + 15; inst.emit({ t: 'fx', k: 'vphase', x: m.x, y: m.y, n: k }); }
    k = v.phase === 1 && !v.envOff ? v.order[Math.floor((now - v.at) / 45) % 4] : null;
    if (k !== v.env) { v.env = k; if (k) mark(inst, m, '영역 침식: ' + E[k].name); }
    if (v.phase === 2 && !v.barrier && now >= v.stackAt) { v.stackAt = now + 12; all.forEach(function (o) { corrupt(inst, v, o); }); }
    for (k in v.stacks) {
      a = inst.avatars[k];
      if (!a || a.dead || v.stacks[k].until <= now) delete v.stacks[k];
      else if (v.stacks[k].n > 2) { hold(a, 'dmgTaken', 30, now + 0.3, 'void'); hold(a, 'healRecv', -50, now + 0.3, 'void'); }
    }
    k = v.phase === 3 ? Math.min(1, (now - v.since) / 100) : 0; // both ends of the field are eaten away until 24 m are left
    v.lo = 1 + (inst.map.w / 2 - 13) * k; v.hi = inst.map.w - v.lo;
    if (v.fault && (now > v.fault.until + 0.6 || v.fault.at > now && !m.windup)) { v.fault = null; pads(inst.map, null); } // over, or broken off by a groggy
    if (now >= v.burnAt) {
      v.burnAt = now + 0.5;
      all.forEach(function (o) {
        if (o.x < v.lo || o.x > v.hi) burn(inst, m, o, 0.1);
        if (v.fault && now >= v.fault.at && now <= v.fault.until && !safe(inst, v, o)) burn(inst, m, o, 0.45);
      });
    }
    m.x = U.clamp(m.x, v.lo + m.w / 2, v.hi - m.w / 2);
    if (cc) { v.rush = null; return false; }
    if (m.windup) {
      if (!m.windup.vo) return false;
      if (now >= m.windup.at) { k = m.windup; m.windup = null; m.atkCd = now + 1; strike(inst, m, k); }
      return true;
    }
    if (v.rush) {
      a = inst.avatars[v.rush.id];
      if (a && !a.dead) m.facing = a.x >= m.x ? 1 : -1;
      if (a && !a.dead && now < v.rush.until && Math.abs(a.x - m.x) > m.w / 2 + 0.6) { m.x += m.facing * 14 * dt; return true; }
      v.rush = null; m.atkCd = now + 1.2; slam(inst, m); return true;
    }
    if (v.barrier) { m.vx = 0; if (now >= v.barrier) cast(inst, m, 'wipe', 3, m.wipeMul); return true; }
    if (v.fault) { m.atkCd = Math.max(m.atkCd, v.fault.until); return false; }
    if (!all.length) return false;
    if (v.phase === 3 && now >= v.wipeAt) { v.wipeAt = now + 40; cast(inst, m, 'wipe', 3, m.wipeMul); return true; }
    if (now >= v.faultAt) {
      k = 0; all.forEach(function (o) { k += o.x / all.length; });
      k = Math.floor(U.clamp(k, v.lo + 11, v.hi - 11)) + 0.5;
      v.faultAt = now + 35; v.fault = { at: now + 2.6, until: now + 5.6, x: [k - 8, k, k + 8] };
      pads(inst.map, v.fault.x); cast(inst, m, 'fault', 2.6); return true;
    }
    if (now >= v.gazeAt) { v.gazeAt = now + 24; cast(inst, m, 'gaze', 1); return true; }
    if (now >= v.addAt) { v.addAt = now + 40; if (inst.monsters.filter(function (o) { return o.minion && !o.dead; }).length < 4) { cast(inst, m, 'summon', 1.2); return true; } }
    return false;
  }
  // every loss of its HP passes here: nothing gets through the barrier, and one blow cannot jump over the 50 % and 30 % marks where it goes up
  function take(inst, m, dmg) {
    var v = inst.vo;
    if (v.barrier) return 0;
    if (v.gates.length && m.hp - dmg <= v.gates[0] * m.maxHp) {
      dmg = Math.max(0, m.hp - v.gates[0] * m.maxHp); v.gates.shift();
      v.barrier = inst.time + 10; v.rush = null; m.windup = null;
      inst.emit({ t: 'fx', k: 'vbar', x: m.x, y: m.y });
    }
    return dmg;
  }
  function barred(inst, m) { return !!(inst.vo && inst.vo.id === m.id && inst.vo.barrier); }
  function lift(inst, m, stun) {
    if (!barred(inst, m)) return;
    inst.vo.barrier = 0; m.windup = null;
    if (stun) { m.posture = 0; m.groggyUntil = inst.time + m.groggyDur; inst.emit({ t: 'fx', k: 'groggy', x: m.x, y: m.y - m.h, id: m.id }); }
    inst.emit({ t: 'fx', k: 'vbreak', x: m.x, y: m.y - m.h / 2 });
  }
  // while the barrier stands a void or time mark takes at once: ten seconds are too short to build one up
  function threshold(inst, m, key, th) { return m.species !== ID ? th : barred(inst, m) && (key === '공허 잠식' || key === '시간 정지') ? 1 : 950; }
  function refuge(inst, a) { // where a bot has to go now, or null
    var v = inst.vo; if (!v || !v.at) return null;
    if (v.fault) return v.fault.x.slice().sort(function (x, y) { return Math.abs(x - a.x) - Math.abs(y - a.x); })[0];
    return a.x < v.lo + 2 || a.x > v.hi - 2 ? inst.map.w / 2 : null;
  }
  function cleanse(inst, a, all) { var s = inst.vo && inst.vo.stacks[a.id]; if (s && (all || --s.n < 1)) delete inst.vo.stacks[a.id]; }
  // the lairs whose boss this character has not felled yet; at none left the last one shows itself
  function missing(ch) { return Object.keys(RAIDS).filter(function (id) { return !ch.flags['g5:' + id] && !(RAIDS[id] && ch.counters['kill:' + RAIDS[id]]); }); }
  function envEntry(type) { return { type: type, level: 2, mult: 1, fx: E[type].L2, name: E[type].name }; } // the same shape O.env.active gives
  function view(inst) {
    var v = inst.vo, now = inst.time, c = {}, k, m = v && v.at && inst.monsters.find(function (o) { return o.id === v.id; });
    if (!m || m.dead) return undefined;
    for (k in v.stacks) c[k] = v.stacks[k].n;
    return { id: v.id, p: v.phase, hp: Math.round(m.hp), mh: m.maxHp, env: v.env || 0, b: v.barrier ? Math.max(0.1, +(v.barrier - now).toFixed(1)) : 0,
      f: v.fault ? [+(v.fault.at - now).toFixed(2), +(v.fault.until - now).toFixed(2)].concat(v.fault.x) : 0, lo: +v.lo.toFixed(1), hi: +v.hi.toFixed(1), c: c };
  }
  return { ID: ID, ADD: ADD, LAIR: LAIR, TOP: TOP, STATS: STATS, RAIDS: RAIDS, CUT: CUT, pads: pads, end: end, tick: tick, take: take, barred: barred, lift: lift, threshold: threshold,
    refuge: refuge, cleanse: cleanse, missing: missing, envEntry: envEntry, view: view };
})();
