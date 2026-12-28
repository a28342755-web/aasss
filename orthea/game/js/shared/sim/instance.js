// Map instance simulation: monsters (AI, boss patterns, respawn, leash), avatars (combat state reported by clients),
// basic attacks and the generic skill executor driven by O.skillparse, projectiles, zones, summons, traps, drops.
var O = globalThis.O || (globalThis.O = {});

O.sim = (function () {
  var T = O.DATA.T, F = T.frames, C = O.combat, P = O.physics, U = O.util;
  var MON = O.monsters, SP = O.skillparse;
  var skillById = U.byId(O.DATA.skills);

  function createInstance(subId, hooks) {
    var map = O.mapgen.build(subId);
    var inst = {
      id: subId, map: map, sub: map.sub, time: 0, hooks: hooks || {}, events: [], avatars: {}, monsters: [], projectiles: [], zones: [],
      summons: [], drops: [], timers: [], clock: null, envCombo: {}, raid: null, seq: 1
    };
    inst.emit = function (e) { inst.events.push(e); };
    inst.drain = function () { var e = inst.events; inst.events = []; return e; };
    inst.alliesNear = function (av, r) {
      var out = [];
      for (var id in inst.avatars) { var a = inst.avatars[id]; if (!a.dead && (a === av || (av.party && a.party === av.party)) && Math.abs(a.x - av.x) <= r && Math.abs(a.y - av.y) <= r + 2) out.push(a); }
      return out;
    };
    inst.later = function (dt, fn) { inst.timers.push({ at: inst.time + dt, fn: fn }); };
    inst.onPlayerHit = function (av, m, hit, dmg, crit) { proc(inst, av, crit ? 'crit' : 'hit', { m: m, dmg: dmg }); hooks.onPlayerHit && hooks.onPlayerHit(inst, av, m, hit, dmg, crit); };
    inst.onPlayerHurt = function (av, m, dmg, guarded, just) { proc(inst, av, 'hurt', { m: m }); hooks.onPlayerHurt && hooks.onPlayerHurt(inst, av, m, dmg, guarded, just); };
    inst.onGuard = function (av, m, just) { proc(inst, av, just ? 'justGuard' : 'guard', { m: m }); hooks.onGuard && hooks.onGuard(inst, av, m, just); };
    inst.onDodge = function (av, m) { proc(inst, av, 'dodge', { m: m }); hooks.onDodge && hooks.onDodge(inst, av, m); };
    inst.onCombo = function (av, m, c) { proc(inst, av, 'combo', { m: m }); hooks.onCombo && hooks.onCombo(inst, av, m, c); };
    inst.killMonster = function (m, av) { killMonster(inst, m, av); };
    inst.killPlayer = function (av, m) { if (av.dead || hooks.spare && hooks.spare(inst, av)) return; av.dead = true; av.hp = 0; inst.emit({ t: 'died', id: av.id }); hooks.onDeath && hooks.onDeath(inst, av, m); };
    map.spawns.forEach(function (s) { if (s.species !== O.apeiron.ID) spawnMonster(inst, s); }); // the last boss waits for its condition (worldEvents.lair)
    return inst;
  }

  // ---------------- monsters ----------------
  function spawnMonster(inst, s, opt) {
    opt = opt || {};
    var def = MON.byId[s.species]; if (!def) return null;
    var cls = MON.classify(def.name);
    var grade = s.grade || inst.sub.grade || 1;
    var night = opt.night || cls.eco === 'night';
    var eco = night ? 'night' : cls.eco;
    var st = MON.statsFor(grade, inst.sub.depth, eco, inst.sub, def.name);
    var sz = MON.size(grade, cls);
    var m = {
      kind: 'mon', id: 'm' + (inst.seq++), species: def.id, name: def.name, title: def.title, grade: grade, eco: eco, cls: cls, boss: !!s.boss || grade >= 3,
      x: s.x, y: s.y - 0.01, w: sz.w, h: sz.h, pw: sz.pw, ph: sz.ph, vx: 0, vy: 0, facing: -1, spawnX: s.x, spawnY: s.y, spawn: s,
      hp: st.hp, maxHp: st.hp, R: st.R, atk: st.atk, strongMul: st.strong, wipeMul: st.wipe, postureMax: st.posture, posture: 0,
      groggyDur: st.groggy, ccRes: st.cc, ccDur: st.ccDur, shield: 0,
      state: 'idle', target: null, threat: {}, dmgBy: {}, took: {}, help: {}, lastCombat: 0, atkCd: 0, windup: null, status: {}, buildup: {}, primer: {},
      primerStacks: {}, comboIcd: {}, debuffs: [], night: night, raid: !!opt.raid, minion: !!opt.minion,
      aggressive: grade >= 2 || opt.raid || false, sight: grade >= 3 ? 12 : 8, patrolDir: 1, nextPattern: 0, lastSummon: 0, lastWipe: 0
    };
    inst.monsters.push(m);
    return m;
  }
  function killMonster(inst, m, av) {
    m.dead = true; m.hp = 0;
    if (inst.vo && inst.vo.id === m.id) O.apeiron.end(inst);
    var g = T.monsterGrades[m.grade];
    var rr = g.respawn;
    m.respawnAt = m.minion || m.raid ? Infinity : inst.time + (rr[0] + Math.random() * (rr[1] - rr[0])) * (inst.respawnMul || 1);
    inst.emit({ t: 'kill', id: m.id, x: m.x, y: m.y, by: av && av.id });
    var loot = inst.hooks.onKill ? inst.hooks.onKill(inst, m, av) : null;
    (loot || []).forEach(function (l, i) {
      inst.drops.push({ id: 'd' + (inst.seq++), x: m.x + (i - loot.length / 2) * 0.5, y: m.y - 0.01, vy: -4, item: l.item, n: l.n || 1, or: l.or || 0,
        owner: l.owner || (av && (av.owner || av.id)), party: l.owner ? null : av && av.party, cut: l.cut, win: l.win, until: inst.time + 120, ownUntil: inst.time + 10, inst: l.inst });
    });
    proc(inst, av, 'kill', { m: m });
  }
  function respawn(inst, m) {
    var def = m.spawn;
    var i = inst.monsters.indexOf(m);
    inst.monsters.splice(i, 1);
    if (m.species === O.apeiron.ID) return; // comes back the way it first came
    spawnMonster(inst, def, { night: inst.clock && inst.clock.isNight && def.grade === 2 && Math.random() < 0.3 });
  }
  function monsterTick(inst, m, dt) {
    var now = inst.time;
    if (m.dead) { if (now >= m.respawnAt) respawn(inst, m); return; }
    // statuses: DoT ticks & expiry
    for (var k in m.status) {
      var s = m.status[k];
      if (s.until <= now) { delete m.status[k]; continue; }
      if ((C.DOT[k] != null || s.dot) && now >= s.next) {
        s.next = now + F.dotTick;
        var src = inst.avatars[s.src];
        var d = s.dot && s.A ? s.A * s.dot * F.dotTick : m.maxHp * (C.DOT[k] || 0) * F.dotTick * (m.grade >= 3 ? 0.05 : 1);
        if (inst.vo && inst.vo.id === m.id) d = O.apeiron.take(inst, m, d);
        C.note(m.dmgBy, s.src, Math.min(d, m.hp)); m.hp -= d;
        inst.emit({ t: 'dmg', id: m.id, v: Math.round(d), dot: k, x: m.x, y: m.y - m.h });
        if (m.hp <= 0 && src) { killMonster(inst, m, src); return; }
      }
    }
    for (var pk in m.primer) if (m.primer[pk].until <= now) delete m.primer[pk];
    m.debuffs = m.debuffs.filter(function (d) { return d.until > now; });
    var slow = 0; m.debuffs.forEach(function (d) { if (d.key === 'slow') slow = Math.max(slow, d.v); });
    var cc = false;
    for (var ck in m.status) if (C.CC[ck]) cc = true;
    if ((m.stunUntil || 0) > now || (m.groggyUntil || 0) > now) cc = true;
    var rt = O.regionTime.monster(inst.sub, inst.clock, m);
    m.atkNow = m.atk * (m.raidBuff || 1) * rt.atk * Math.max(0, 1 + C.sway(m, 'weaken', now));
    if (m.quarry) { var q = inst.avatars[m.quarry]; if (q) { m.x = q.x; m.y = q.y; m.facing = q.facing; } return; } // a wanted player, for the one who hunts them (server/prison.js)
    var input = { move: (m.warder ? O.gaol.pace(m) : m.cls.flying ? 0.75 : 0.55 + m.grade * 0.05) * (1 - slow), gravMul: 1 };
    var fly = (m.cls.flying || inst.map.water) && !(m.grounded > now);
    if (cc) { input.lock = true; m.windup = null; }
    if (O.onlyone && O.onlyone.charmedTick(inst, m)) { m.target = null; P.step(m, inst.map, dt, { lock: true }, now); return; }
    var last = m.species === O.apeiron.ID;
    if (last && O.apeiron.tick(inst, m, dt, cc)) return;
    var lull = m.grade < 4 && C.inZone(inst, m, 'lull'); if (lull) m.windup = null;
    var t = cc || lull ? null : C.pickTarget(inst, m);
    // acquire (pre-emptive aggression: G2+, night beasts, species grudge)
    if (!t && !cc && !lull && !m.guard && !m.warder && (m.aggressive || rt.aggressive || (m.cls.beast && inst.clock && (inst.clock.phase === 'night' || inst.clock.phase === 'dusk')) || (inst.grudge && inst.grudge[m.species] > 30))) {
      var sight = m.sight + rt.sight + (inst.clock && inst.clock.phase === 'dusk' ? 2 : 0) + Math.min(6, (inst.grudge && inst.grudge[m.species] || 0) / 20);
      for (var id in inst.avatars) {
        var a = inst.avatars[id];
        if (a.dead || a.stealthUntil > now || a.safeAura) continue;
        if (Math.abs(a.x - m.x) < sight && Math.abs(a.y - m.y) < 5) { m.threat[id] = (m.threat[id] || 0) + 1; t = id; break; }
      }
    }
    m.target = t;
    // leash: 25 m from spawn or 10 s without combat -> reset, go home (guards follow all over the town, raiders have come to stay)
    if (t && !last && !m.guard && !m.warder && !m.raid && (Math.abs(m.x - m.spawnX) > T.aggro.leashDist || (m.lastCombat && now - m.lastCombat > T.aggro.leashIdle && m.threat[t] > 1))) {
      m.threat = {}; m.target = null; t = null; m.returning = true; m.hp = m.maxHp; m.dmgBy = {}; m.took = {}; m.help = {};
    }
    if (m.returning && Math.abs(m.x - m.spawnX) < 1) m.returning = false;
    if (t) {
      var av = inst.avatars[t], dx = av.x - m.x, dy = (av.y - av.h / 2) - (m.y - m.h / 2);
      if (!m.windup) m.facing = dx >= 0 ? 1 : -1;
      var reach = m.w / 2 + (m.boss ? 1.6 : 1.0);
      var rangedReach = m.warder ? [0, 0, 10, 8][m.warder] : m.cls.ranged ? 8 : 0;
      if (m.windup) {
        input.lock = true;
        if (now >= m.windup.at) { executeMonsterAttack(inst, m, m.windup); m.windup = null; m.atkCd = now + monsterCd(m) / (last && inst.vo.phase === 3 ? 1.2 : 1); }
      } else if (now >= m.atkCd && (Math.abs(dx) <= reach && Math.abs(dy) < m.h + 1 || (rangedReach && Math.abs(dx) <= rangedReach && Math.abs(dy) < 5))) {
        m.windup = choosePattern(inst, m, Math.abs(dx) <= reach);
        inst.emit({ t: 'tele', id: m.id, k: m.windup.kind, dur: m.windup.at - now, r: m.windup.r || 0 });
      } else if (!m.cls.stationary) {
        if (fly) { input.fly = true; m.vx = U.clamp(dx, -1, 1) * 3.2 * input.move; input.up = dy < -0.5; input.down = dy > 0.5; input.right = dx > 0.6; input.left = dx < -0.6; }
        else { input.right = dx > reach * 0.7; input.left = dx < -reach * 0.7; if (dy < -2 && m.onGround && Math.random() < 0.02) input.jump = true; }
      }
    } else if (!m.cls.stationary) {
      var home = m.spawnX;
      if (m.returning) { input.right = m.x < home; input.left = m.x > home; input.move *= 1.4; }
      else if (m.warder) O.gaol.walk(inst, m, input);
      else {
        if (Math.random() < 0.004) m.patrolDir *= -1;
        if (m.x > home + 6) m.patrolDir = -1; if (m.x < home - 6) m.patrolDir = 1;
        if (Math.random() < 0.6) { input.right = m.patrolDir > 0; input.left = m.patrolDir < 0; input.move *= 0.5; }
      }
      if (fly) { input.fly = true; var bob = Math.sin(now * 1.5 + m.spawnX) * 0.6 - U.clamp(8.5 - m.h, 0, 2); input.up = m.y > m.spawnY + bob; input.down = m.y < m.spawnY - 1 + bob; } // two to three metres up, the tallest close to the ground so that their heads stay in view
    }
    var ev = P.step(m, inst.map, dt, input, now);
    if (ev.splat && m.kbBy) { // wall splat: extra S 0.4 + 500 ms stun (skill wall-stun value overrides)
      var by = inst.avatars[m.kbBy];
      if (by) C.hitMonster(inst, by, m, { S: F.wallSplatS, text: '벽 충돌', noCombo: true });
      m.stunUntil = now + (m.kbWall || F.wallSplatStun); m.kbBy = null;
      inst.emit({ t: 'fx', k: 'splat', x: m.x, y: m.y - m.h / 2 });
    }
    if (ev.fellOut) { m.x = m.spawnX; m.y = m.spawnY - 0.01; m.vx = m.vy = 0; }
    if (m.airborne && m.onGround) m.airborne = false;
  }
  function monsterCd(m) { return [0, 1.6, 1.4, 1.2, 1.0, 0.9][m.grade] * (0.8 + Math.random() * 0.4); }
  function choosePattern(inst, m, inMelee) {
    if (m.warder) return O.gaol.choose(inst, m, inMelee);
    var now = inst.time, g = m.grade, last = m.species === O.apeiron.ID, q = last && inst.vo.phase === 3 ? 1.2 : 1; // q: the last phase strikes 20 % faster
    if (g >= 5 && !last && now - m.lastWipe > 55) { m.lastWipe = now; return { kind: 'wipe', at: now + 3.0, mult: m.wipeMul }; }
    if (g >= 4 && !last && now - m.lastSummon > 40) { m.lastSummon = now; return { kind: 'summon', at: now + 1.2 }; }
    if (m.boss) {
      var seq = ['basic', 'basic', 'strong', 'aoe', 'basic', m.cls.ranged || g >= 3 ? 'volley' : 'strong'];
      var k = seq[m.nextPattern++ % seq.length];
      if (k === 'basic' && !inMelee) k = 'volley';
      return { kind: k, at: now + (k === 'basic' ? 0.55 : k === 'strong' ? 1.0 : 1.2) / q, mult: k === 'strong' ? m.strongMul : k === 'aoe' ? m.strongMul * 0.8 : k === 'volley' ? 0.7 : 1, r: k === 'aoe' ? 4 + g : 0 };
    }
    if (!inMelee) return { kind: 'proj', at: now + 0.6, mult: 1 };
    var strong = Math.random() < 0.25;
    return { kind: strong ? 'strong' : 'basic', at: now + (strong ? 0.9 : 0.45 + g * 0.05), mult: strong ? m.strongMul : 1 };
  }
  function executeMonsterAttack(inst, m, w) {
    if (m.warder && O.gaol.run(inst, m, w)) return;
    var hitList = [];
    var range = m.w / 2 + (m.boss ? 1.8 : 1.2) * (w.kind === 'strong' ? 1.3 : 1);
    if (w.kind === 'basic' || w.kind === 'strong') {
      for (var id in inst.avatars) {
        var a = inst.avatars[id]; if (a.dead) continue;
        var dx = (a.x - m.x) * m.facing;
        if (dx >= -0.4 && dx <= range && Math.abs((a.y - 0.8) - (m.y - m.h / 2)) < m.h / 2 + 1.2) hitList.push(a);
      }
      hitList.forEach(function (a) { C.hitPlayer(inst, m, a, { mult: w.mult, kind: w.kind, kb: w.kind === 'strong' ? 3 : m.grade >= 2 ? 1.5 : 0.8, status: w.status || monsterStatus(m), pen: w.pen }); });
    } else if (w.kind === 'aoe') {
      for (var id2 in inst.avatars) { var a2 = inst.avatars[id2]; if (!a2.dead && Math.abs(a2.x - m.x) <= w.r && Math.abs(a2.y - m.y) <= 3) C.hitPlayer(inst, m, a2, { mult: w.mult, kind: 'aoe', kb: 3 }); }
      inst.emit({ t: 'fx', k: 'slam', x: m.x, y: m.y, r: w.r, sp: m.species });
    } else if (w.kind === 'wipe') {
      for (var id3 in inst.avatars) { var a3 = inst.avatars[id3]; if (!a3.dead) C.hitPlayer(inst, m, a3, { mult: w.mult, kind: 'wipe', kb: 4 }); }
      inst.emit({ t: 'fx', k: 'wipe', x: m.x, y: m.y, sp: m.species });
    } else if (w.kind === 'proj' || w.kind === 'volley') {
      var tgt = inst.avatars[m.target];
      var n = w.kind === 'volley' ? 3 + Math.min(2, m.grade - 2) : 1;
      var x0 = m.x + m.facing * Math.min(m.w * 0.4, tgt ? Math.abs(tgt.x - m.x) / 2 : 9), y0 = m.y - m.h * 0.6; // out of its mouth or hands, never past its prey
      for (var i = 0; i < n; i++) {
        var ang = tgt ? Math.atan2((tgt.y - 0.9) - y0, tgt.x - x0) : (m.facing > 0 ? 0 : Math.PI);
        ang += (i - (n - 1) / 2) * 0.18;
        inst.projectiles.push({ id: 'p' + (inst.seq++), team: 'm', owner: m.id, x: x0, y: y0, vx: Math.cos(ang) * 9, vy: Math.sin(ang) * 9,
          range: 14, traveled: 0, mult: w.mult, elem: m.cls.element, r: 0.35, sp: m.species, big: m.boss ? 1 : 0 }); // sp, big: how the client draws it
      }
    } else if (w.kind === 'summon') {
      var pool = inst.sub.monsters.length ? inst.sub.monsters : [m.species];
      for (var j = 0; j < 2; j++) {
        var mm = spawnMonster(inst, { x: m.x + (j ? 2 : -2), y: m.y, species: pool[Math.floor(Math.random() * pool.length)], grade: Math.max(1, m.grade - 2) }, { minion: true });
        if (mm) { mm.aggressive = true; mm.boss = false; }
      }
      inst.emit({ t: 'fx', k: 'summon', x: m.x, y: m.y, sp: m.species });
    }
  }
  function monsterStatus(m) {
    var e = m.cls.element;
    if (Math.random() > 0.15) return null;
    return { fire: { key: '화상', dur: 3 }, ice: { key: '빙결', dur: 1.2 }, poison: { key: '맹독', dur: 5 }, dark: { key: '공포', dur: 1.5 } }[e] || null;
  }

  // ---------------- avatars ----------------
  function addAvatar(inst, av) {
    av.kind = 'player'; av.w = av.w || F.hurtbox[0]; av.h = av.h || F.hurtbox[1];
    av.buffs = av.buffs || []; av.status = av.status || {}; av.cds = av.cds || {}; av.stacks = av.stacks || {};
    av.dodgeUntil = 0; av.dodgeCdUntil = 0; av.invulnUntil = 0; av.hitInvulnUntil = 0; av.undyingUntil = 0; av.stealthUntil = 0;
    av.castUntil = 0; av.atkReadyAt = 0; av.shield = av.shield || 0; av.dead = !!av.dead; av.procCd = {};
    inst.avatars[av.id] = av;
    return av;
  }
  function removeAvatar(inst, id) {
    delete inst.avatars[id];
    for (var k in inst.avatars) if (inst.avatars[k].owner === id) removeAvatar(inst, k); // whoever is with this one goes too
    inst.monsters = inst.monsters.filter(function (m) { delete m.threat[id]; if (m.target === id) m.target = null; return m.guard !== id; }); // the guards who came for this one leave too
    inst.summons = inst.summons.filter(function (s) { return s.owner !== id; });
  }
  // what someone has for a while goes along into the next map, whose clock reads differently
  function carry(a, b, gap) {
    b.buffs = a.buffs.map(function (x) { return x.until ? Object.assign({}, x, { until: x.until + gap }) : x; });
    ['shieldUntil', 'undyingUntil', 'stealthUntil', 'briefUntil'].forEach(function (k) { if (a[k]) b[k] = a[k] + gap; });
    b.shield = a.shield; b.shieldBy = a.shieldBy;
    if (a.rhythm) b.rhythm = Object.assign({}, a.rhythm, { t0: a.rhythm.t0 + gap, until: a.rhythm.until + gap });
  }
  // how much faster boosts make someone just now, as a share: the strongest counts, they do not add up
  function haste(av, now) { return av.buffs.reduce(function (v, b) { return b.key === 'moveSpd' && b.v / 100 > v && !(b.until <= now) ? b.v / 100 : v; }, 0); }
  function avatarTick(inst, av, dt, envFx) {
    var now = inst.time, st = av.st;
    if (av.dead) return;
    av.buffs = av.buffs.filter(function (b) { return !b.until || b.until > now; });
    for (var k in av.status) if (av.status[k] <= now) delete av.status[k];
    var inCombat = av.combatUntil > now;
    var resting = av.resting;
    // regeneration (v2.64): HP 0.2%/1.5%/5% per s, END 4~8.2/10~20.5, MP 2/6 × (1+WIL·0.02)
    var calm = inCombat ? 1 : 1 + (st.mods.calmRegen || 0) / 100; // 천상의 유대
    var hpR = (resting ? 0.05 : inCombat ? 0.002 : 0.015) * st.maxHP * calm;
    var endR = (inCombat ? st.endRegenIn : st.endRegenOut) * (1 + (envFx ? envFx.endRegen : 0)) * (1 + C.modSum(av, 'endRegen', now) / 100);
    var mpR = (inCombat ? st.mpRegenIn : st.mpRegenOut) * calm * (1 + (C.modSum(av, 'mpRegen', now) + O.regionTime.avatar(inst.sub, inst.clock, av.job).mpRegen) / 100);
    av.hp = Math.min(st.maxHP, av.hp + hpR * dt);
    av.end = Math.min(st.maxEND, av.end + endR * dt);
    av.mp = Math.min(st.maxMP, av.mp + mpR * dt);
    if (envFx) {
      av.end = Math.max(0, av.end - envFx.endDrain * dt);
      if (envFx.hpDrain > 0 && !av.envImmune) { av.hp -= st.maxHP * envFx.hpDrain * dt; if (av.hp <= 0) { av.hp = 0; inst.killPlayer(av, null); return; } }
    }
    // conditional passives (low HP / standing still / airborne) refresh as short buffs
    (av.passives || []).forEach(function (p) { condPassive(inst, av, p, dt); });
    if (av.upkeep) { // sustained skills draining END/MP per second
      var u = av.upkeep;
      if (now >= u.until || (u.end && av.end < u.end * dt) || (u.mp && av.mp < u.mp * dt)) { av.upkeep = null; }
      else { av.end -= (u.end || 0) * dt; av.mp -= (u.mp || 0) * dt; }
    }
    if (av.pendingCast && now >= av.pendingCast.at) { var pc = av.pendingCast; av.pendingCast = null; execSkill(inst, av, pc.skill, pc.fx, pc.opt); }
    (av.periodic || []).forEach(function (p) { if (now >= (p.next || 0)) { p.next = now + p.fx.every; proc(inst, av, 'periodic', { only: p }); } });
  }
  function condPassive(inst, av, p, dt) {
    var fx = p.fx, now = inst.time;
    if (!fx.cond || !fx.cond.length) return;
    var on = true, scale = 1;
    fx.cond.forEach(function (c) {
      if (c === 'lowHp') scale = Math.min(1, (1 - av.hp / av.st.maxHP) / 0.7);
      else if (c.indexOf('hpBelow:') === 0) on = on && av.hp / av.st.maxHP * 100 <= +c.split(':')[1];
      else if (c === 'still') { av.stillFor = Math.abs(av.vx || 0) < 0.1 ? (av.stillFor || 0) + dt : 0; on = on && av.stillFor >= 1; scale = Math.min(scale, av.stillFor / 4); }
      else if (c === 'shield') on = on && av.st.hasShield;
      else if (c === 'air') on = on && !av.onGround;
      else if (c === 'dark') on = on && inst.clock && (inst.clock.isNight || inst.map.cave);
      else if (c === 'stack' || c === 'onEvent' || c === 'vsBoss' || c === 'vsEvil' || c === 'back') on = on && false; // handled by procs/hits
    });
    av.buffs = av.buffs.filter(function (b) { return b.src !== p.id || b.stack; });
    if (!on) return;
    fx.mods.forEach(function (md) {
      if (md.v == null) return;
      var v = md.v * scale; if (fx.stackMax && Math.abs(v) > fx.stackMax) v = Math.sign(v) * fx.stackMax;
      av.buffs.push({ key: md.key, v: v, until: now + 0.3, src: p.id });
    });
  }
  // passive triggers: procS damage, restores, statuses, stacking modifiers
  function proc(inst, av, trig, ctx) {
    if (!av || !av.passives) return;
    var now = inst.time;
    av.passives.forEach(function (p) {
      var fx = p.fx;
      if (ctx && ctx.only && ctx.only !== p) return;
      if (fx.trigger !== trig) {
        // stacking-on-hit passives (e.g. "명중시마다 공격 속도 +3% (최대 +24%)")
        if (trig === 'hit' && fx.cond && fx.cond.indexOf('stack') >= 0) stack(av, p, now);
        return;
      }
      if (fx.after && !(ctx && ctx.skill && fx.after.test(ctx.skill.name))) return; // only after skills of that name, from the end of their cast
      if (fx.icd && (av.procCd[p.id] || 0) > now) return;
      if (fx.chance && Math.random() > fx.chance) return;
      av.procCd[p.id] = now + (fx.icd || 0.5);
      if (fx.procS && ctx && ctx.m && !ctx.m.dead && trig !== 'kill') C.hitMonster(inst, av, ctx.m, { S: fx.procS, text: p.text, noCombo: false, proc: true });
      else if (fx.procS && (trig === 'kill' || trig === 'periodic' || trig === 'guard' || trig === 'justGuard' || trig === 'hurt')) {
        var r = fx.radius || 3.5;
        inst.monsters.forEach(function (m) { if (!m.dead && Math.abs(m.x - av.x) <= r && Math.abs(m.y - av.y) <= r) C.hitMonster(inst, av, m, { S: fx.procS, text: p.text, proc: true }); });
      }
      if (fx.mpRestore) av.mp = Math.min(av.st.maxMP, av.mp + fx.mpRestore);
      if (fx.endRestore) av.end = Math.min(av.st.maxEND, av.end + fx.endRestore);
      if (fx.healPct) C.healAvatar(inst, av, av.st.maxHP * fx.healPct / 100, av);
      if (fx.statuses && ctx && ctx.m) fx.statuses.forEach(function (s) { C.applyStatus(inst, ctx.m, s.key, s.dur, av); });
      (fx.after && fx.party ? inst.alliesNear(av, fx.radius) : [av]).forEach(function (a) {
        if (fx.after) a.buffs = a.buffs.filter(function (b) { return b.src !== p.id; });
        fx.mods.forEach(function (md) { if (md.v != null && md.dur) a.buffs.push({ key: md.key, v: md.v, until: now + (fx.after ? ctx.cast : 0) + md.dur, src: p.id }); });
      });
      if (fx.cond && fx.cond.indexOf('stack') >= 0) stack(av, p, now);
    });
  }
  function stack(av, p, now) {
    var fx = p.fx; if (!fx.mods.length) return;
    av.stacks[p.id] = Math.min(20, (av.stacks[p.id] || 0) + 1);
    av.buffs = av.buffs.filter(function (b) { return b.src !== p.id; });
    fx.mods.forEach(function (md) {
      if (md.v == null) return;
      var v = md.v * av.stacks[p.id]; if (fx.stackMax) v = Math.sign(v) * Math.min(Math.abs(v), fx.stackMax);
      av.buffs.push({ key: md.key, v: v, until: now + (md.dur || 3), src: p.id, stack: true });
    });
  }

  // ---------------- actions ----------------
  function act(inst, id, a) {
    var av = inst.avatars[id]; if (!av || av.dead) return { ok: false };
    var now = inst.time;
    var stunned = av.status['기절'] || av.status['빙결'] || av.status['수면'] || av.status['공포'];
    if (stunned && a.type !== 'guardOff') return { ok: false, why: '행동 불가' };
    // v2.64: dodge / guard / skills chain out of a basic attack only after its cancel point (60 ms slack for network timing)
    if ((a.type === 'dodge' || a.type === 'guardOn' || a.type === 'skill') && now < (av.cancelOkAt || 0) - 0.06) return { ok: false, why: '' };
    if (a.type === 'dodge') {
      var d = F.dodge;
      if (now < (av.dodgeCdUntil || 0) - 0.06 || av.end < d.end * (av.st.endCostMul || 1)) return { ok: false, why: av.end < d.end ? 'END 부족' : '' };
      av.end -= d.end * (av.st.endCostMul || 1);
      av.dodgeUntil = now + d.startup + d.iframe + (av.st.iframe || 0);
      av.dodgeCdUntil = now + d.cd;
      inst.emit({ t: 'dodge', id: av.id });
      return { ok: true };
    }
    if (a.type === 'guardOn') { if (!av.guarding) { av.guarding = true; av.guardSince = now; } return { ok: true }; }
    if (a.type === 'guardOff') { av.guarding = false; return { ok: true }; }
    if (a.type === 'attack') return basicAttack(inst, av, a);
    if (a.type === 'skill') return useSkill(inst, av, a);
    return { ok: false };
  }
  function basicAttack(inst, av, a) {
    var now = inst.time, st = av.st;
    if (now < av.atkReadyAt - 0.1 || now < av.castUntil) return { ok: false }; // 0.1 s slack for network timing, taken off the next one: nobody attacks more often
    var ht = st.hitTime * (1 - Math.min(0.5, st.atkSpd + C.modSum(av, 'atkSpd', now) / 100)) * (1 - (av.envFx ? av.envFx.atkSpd || 0 : 0)); // 혹한: 공속 -10/-22%
    av.atkReadyAt = Math.max(now, av.atkReadyAt || 0) + ht * (st.cancelAt ? 0.75 : 0.9);
    // windup 25% / active 20% / recovery 55%: cancel at half the recovery, 30% for sword, dagger and the blade master's breathing
    var sp = F.attackSplit, cf = st.cancelAt || ((av.passives || []).some(function (p) { return p.id === 'blade_master.p1'; }) ? 0.3 : F.cancelAt);
    av.cancelOkAt = now + ht * (sp[0] + sp[1] + sp[2] * cf);
    var startup = ht * sp[0];
    var dir = av.facing;
    inst.later(startup, function () {
      if (av.dead) return;
      if (st.ranged) {
        inst.projectiles.push({ id: 'p' + (inst.seq++), team: 'p', owner: av.id, x: av.x + dir * 0.4, y: av.y - 1.0, vx: dir * 16, vy: 0, range: st.range, traveled: 0,
          hit: { S: 1.0, text: st.wtype === 'staff' || st.wtype === 'book' ? '마력탄' : '화살', attrs: st.aType === 'magic' ? { element: 1 } : { pierce: 1 } }, r: 0.3, pierce: 0 });
      } else {
        meleeBox(inst, av, av.x, dir, st.range, 2.2, { S: 1.0, text: st.wtype || '맨손', melee: true, attrs: C.detAttrs(st.attackText || '') }, 1);
      }
    });
    inst.emit({ t: 'swing', id: av.id, dur: ht, w: st.wtype, cf: cf });
    return { ok: true, dur: ht };
  }
  function meleeBox(inst, av, x0, dir, range, height, hit, maxTargets) {
    var n = 0, hits = [];
    inst.monsters.forEach(function (m) {
      if (m.dead) return;
      var dx = (m.x - x0) * dir;
      if (dx >= -m.w / 2 - 0.3 && dx <= range + m.w / 2 && Math.abs((m.y - m.h / 2) - (av.y - 0.9)) < height / 2 + m.h / 2) hits.push({ m: m, d: Math.abs(dx) });
    });
    hits.sort(function (a, b) { return a.d - b.d; });
    hits.slice(0, maxTargets || 99).forEach(function (h) { C.hitMonster(inst, av, h.m, hit); n++; });
    return n;
  }
  function useSkill(inst, av, a) {
    var skill = skillById[a.id]; if (!skill) return { ok: false };
    if ((av.skills || []).indexOf(skill.id) < 0) return { ok: false, why: '미습득 스킬' };
    var fx = SP.get(skill), now = inst.time, st = av.st;
    if (!fx.active) return { ok: false };
    if ((av.cds[skill.id] || 0) > now) return { ok: false, why: '쿨다운' };
    if (now < av.castUntil) return { ok: false };
    var no = inst.hooks.refuse && inst.hooks.refuse(inst, av, skill); if (no) return { ok: false, why: no, refused: true }; // nothing is spent on what cannot be done here
    var endC = Math.round(fx.cost.END * (st.endCostMul || 1) * (1 + C.modSum(av, 'endCost', now) / 100));
    var mpC = Math.round(fx.cost.MP * (st.mpCostMul || 1) * (1 + C.modSum(av, 'mpCost', now) / 100));
    if (av.end < endC) return { ok: false, why: 'END 부족' };
    if (av.mp < mpC) return { ok: false, why: 'MP 부족' };
    if (fx.cost.HPpct && av.hp <= av.st.maxHP * fx.cost.HPpct / 100) return { ok: false, why: 'HP 부족' };
    if (fx.cost.rage && (av.rage || 0) < fx.cost.rage) return { ok: false, why: '분노 부족' };
    if (fx.cost.ki && (av.ki || 0) < fx.cost.ki) return { ok: false, why: '내공 부족' };
    if (fx.cost.Or && inst.hooks.payOr && !inst.hooks.payOr(av, fx.cost.Or)) return { ok: false, why: '오르 부족' };
    av.end -= endC; av.mp -= mpC;
    if (fx.cost.HPpct) av.hp -= av.st.maxHP * fx.cost.HPpct / 100;
    if (fx.cost.rage) av.rage -= fx.cost.rage;
    if (fx.cost.ki) av.ki -= fx.cost.ki;
    var cd = fx.cd * (1 + (st.cdMod || 0)) * (1 + C.modSum(av, 'cd', now) / 100);
    av.cds[skill.id] = now + Math.max(0.3, cd);
    if (fx.cost.upkeep) av.upkeep = { until: now + (fx.dur || fx.channel || 6), end: fx.cost.END ? fx.cost.upkeep : 0, mp: fx.cost.MP && !fx.cost.END ? fx.cost.upkeep : 0 };
    var cast = fx.cast * (1 + (st.castMod || 0)) * (1 - Math.min(0.5, st.castSpd || 0)) * Math.max(0.3, 1 + C.modSum(av, 'cast', now) / 100);
    av.castUntil = now + cast + (fx.recovery || 0) * 0.5;
    var opt = { startX: a.startX != null ? a.startX : av.x, aim: a.aim };
    // lands on the motion's strike key (0.15 into the visual recovery, as motion.js plays it), never after castUntil (a next skill would replace it)
    if (cast > 0.05) av.pendingCast = { skill: skill, fx: fx, opt: opt, at: Math.min(av.castUntil, now + cast + 0.15 * Math.max(0.3, fx.recovery || 0.35)) }; else execSkill(inst, av, skill, fx, opt);
    if (fx.invuln) av.invulnUntil = now + fx.invuln;
    O.dragon.begin(inst, av, skill, cast);
    inst.emit({ t: 'cast', id: av.id, skill: skill.id, dur: cast, name: skill.name });
    inst.hooks.onCast && inst.hooks.onCast(inst, av, skill, fx);
    proc(inst, av, 'cast', { skill: skill, cast: cast });
    return { ok: true, cast: cast, cd: cd, dash: fx.dash || 0, back: !!fx.back, teleport: !!fx.teleport };
  }

  // generic executor over the parsed effect spec
  function execSkill(inst, av, skill, fx, opt) {
    var now = inst.time, st = av.st, dir = av.facing;
    var text = skill.name + ' ' + skill.desc + ' ' + skill.detail;
    var attrs = C.detAttrs(text);
    var S = fx.S;
    if (fx.scaling) S = Math.min(fx.Smax || S * 2, S + (av.stackCount || 0) * fx.scaling.per);
    var hits = Math.max(1, Math.min(12, fx.hits || 1));
    var perS = fx.drip ? fx.perSec : fx.perHit || S / hits;
    var statuses = fx.statuses.map(function (s) { return { key: s.key, dur: s.dur, dot: s.dot, chance: fx.chance, boss: s.boss }; });
    var hit = { S: perS, text: text, attrs: attrs, explicit: skill.detonator, ignoreR: fx.ignoreR, trueDmg: fx.trueDmg, skill: skill.id, statuses: statuses,
      kb: fx.kb, launch: fx.launch, wallStun: fx.wallStun, element: fx.element, posture: fx.posture || (/자세|그로기|경직/.test(skill.detail) ? 1.5 : 1), critBonus: /확정\s*치명/.test(skill.detail) ? 1 : 0 };
    var range = fx.range || (st.ranged && !fx.radius ? st.range : Math.max(st.range, 2.5));
    var radius = fx.radius ? fx.radius * (1 + (st.aoe || 0) / 100) : 0;
    var enemyDebuffs = [], selfBuffs = [];
    fx.mods.forEach(function (md) {
      if (md.v == null) return;
      var isEnemyStat = md.foe || md.v < 0 && ['Rpct', 'evade', 'atkSpd', 'moveSpd', 'acc', 'dmgDealt', 'atk'].indexOf(md.key) >= 0 && !/아군|파티원|자신|본인|시전자/.test(skill.detail.slice(Math.max(0, md.at - 12), md.at));
      (isEnemyStat ? enemyDebuffs : selfBuffs).push(md);
    });
    var cat = CATALYST[skill.id];
    if (cat) { enemyDebuffs = []; selfBuffs = []; cat(inst, av, fx); } // numbers live in the combo hook, not as plain buffs
    if (enemyDebuffs.length) hit.sap = { mods: enemyDebuffs, dur: fx.dur || 5 };
    hit.ownR = enemyDebuffs.some(function (d) { return d.key === 'Rpct' && !d.boss; });
    var targetsHit = 0, spot = fx.beat && radius && !fx.dash && { x: av.x, y: av.y }; // blows that keep falling on one place
    function here() { return inst.avatars[av.id] === av && !av.dead; }
    function strike(h) {
      if (!here() || S <= 0 && !statuses.length && !enemyDebuffs.length && !fx.taunt) return;
      if (fx.projectile) {
        var n = /발|화살|연사|산탄|부채꼴|투척/.test(skill.detail) ? hits : 1;
        var spread = fx.cone ? 0.6 : 0.12;
        for (var i = 0; i < n; i++) {
          var ang = (dir > 0 ? 0 : Math.PI) + (n > 1 ? (i - (n - 1) / 2) * spread / Math.max(1, n - 1) * 2 : 0) * (dir > 0 ? 1 : -1);
          inst.projectiles.push({ id: 'p' + (inst.seq++), team: 'p', owner: av.id, x: av.x + dir * 0.5, y: av.y - 1.0, vx: Math.cos(ang) * 18, vy: Math.sin(ang) * 18,
            range: range, traveled: 0, hit: Object.assign({}, h, { S: n > 1 ? h.S : h.S * (n === 1 && hits > 1 ? 1 : 1) }), r: radius && !fx.pierce ? 0.4 : 0.35,
            pierce: fx.pierce ? 3 + (st.pierceN || 0) : (st.pierceN || 0), explode: radius, multi: n === 1 ? hits : 1 });
        }
        return;
      }
      var by = spot || av, cx = radius && fx.range ? by.x + dir * Math.min(range, radius + 2) : by.x;
      if (radius) {
        inst.monsters.forEach(function (m) { if (!m.dead && Math.abs(m.x - cx) <= radius + m.w / 2 && Math.abs((m.y - m.h / 2) - (by.y - 0.9)) <= radius + m.h / 2) land(m, h); });
        inst.emit({ t: 'fx', k: 'aoe', x: cx, y: by.y, r: radius, el: fx.element, id: av.id, sk: skill.id });
      } else {
        var x0 = opt.startX != null && fx.dash ? Math.min(opt.startX, av.x) : av.x;
        var span = fx.dash ? Math.abs(av.x - (opt.startX != null ? opt.startX : av.x)) + 1.5 : range;
        var start = fx.dash ? (dir > 0 ? x0 : Math.max(opt.startX || av.x, av.x)) : av.x;
        inst.monsters.forEach(function (m) {
          if (m.dead) return;
          var dx = (m.x - start) * dir;
          if (dx >= -m.w / 2 - 0.4 && dx <= span + m.w / 2 && Math.abs((m.y - m.h / 2) - (av.y - 0.9)) < (fx.tall || 1.6) + m.h / 2) land(m, h);
        });
        inst.emit({ t: 'fx', k: 'slash', x: av.x, y: av.y, dir: dir, r: span, el: fx.element, id: av.id, sk: skill.id });
      }
    }
    function land(m, h) {
      C.hitMonster(inst, av, m, h); targetsHit++;
      if (S <= 0) C.note(m.help, av.id, st.maxHP * T.contrib.act); // a skill that only weakens is support
      if (fx.taunt) C.taunt(inst, m, av, fx.taunt);
      if (fx.pull) { m.x += ((spot || av).x + (spot ? 0 : dir * 1.2) - m.x) * 0.6; }
      if (fx.guardBreak && !hit.ownR) m.debuffs.push({ key: 'R', v: -0.15, until: now + 3 });
      if (fx.drip) for (var k = 1; k < fx.dur; k++) inst.later(k, function () { if (here() && !m.dead) C.hitMonster(inst, av, m, { S: perS, text: text, attrs: attrs, skill: skill.id, noCombo: true, proc: true }); }); // a curse goes on working
    }
    // what a place does to those inside ends when they leave it
    function inside(len) { return Object.assign({}, hit, { statuses: statuses.map(function (x) { return Object.assign({}, x, { dur: Math.min(x.dur, len) }); }), sap: hit.sap && { mods: enemyDebuffs, dur: len } }); }
    var struck = !fx.trap && !(fx.zone && (fx.drip || S <= 0)); // a place whose S is the sum of its seconds has no blow of its own
    if (struck) {
      var blow = fx.beat && fx.zone ? inside(fx.beat + 0.2) : hit, light = fx.holdAt ? Object.assign({}, blow, { statuses: [] }) : blow;
      if (hits > 1 && !fx.projectile) for (var k = 0; k < hits; k++) inst.later(k * (fx.beat || 0.09), strike.bind(null, k === fx.holdAt ? blow : light));
      else strike(hit);
    }
    // taunt without damage (e.g. 전선 도발: radius 6 m)
    if (fx.taunt && S === 0) {
      var tr = radius || 6;
      inst.monsters.forEach(function (m) { if (!m.dead && Math.abs(m.x - av.x) <= tr && Math.abs(m.y - av.y) <= tr) C.taunt(inst, m, av, fx.taunt); });
    }
    var allies = fx.party ? inst.alliesNear(av, radius || 10) : [av];
    var dur = fx.dur || 8;
    if (!fx.zone || !fx.party) selfBuffs.forEach(function (md) { allies.forEach(function (a) { a.buffs.push({ key: md.key, v: md.v, until: now + (md.dur || dur), src: skill.id }); }); });
    if (fx.healPct) allies.forEach(function (a) { C.healAvatar(inst, a, a.st.maxHP * fx.healPct / 100, av); });
    if (fx.hot && !fx.zone) for (var t = 0; t < fx.dur; t += fx.hot.every) inst.later(t, function () { if (here()) inst.alliesNear(av, fx.hot.r || radius || 10).forEach(function (a) { mend(inst, av, a, fx.hot); }); });
    if (fx.healS) allies.forEach(function (a) { C.healAvatar(inst, a, st.A * fx.healS * (1 + (st.healEff || 0)), av); });
    if (fx.shieldPct || fx.shieldPctMP) allies.forEach(function (a) { a.shield = Math.max(a.shield, fx.shieldPctMP ? st.maxMP * fx.shieldPctMP / 100 : a.st.maxHP * fx.shieldPct / 100); a.shieldUntil = now + dur; a.shieldBy = av.id; });
    else if (S <= 0 && fx.party && !fx.healPct && !fx.healS && !fx.hot) allies.forEach(function (a) { C.helped(inst, av, a, st.maxHP * T.contrib.act / Math.max(1, allies.length - 1)); }); // healing and shields count by what they save
    if (fx.invuln && fx.party) allies.forEach(function (a) { a.invulnUntil = Math.max(a.invulnUntil, now + fx.invuln); });
    if (fx.undying) allies.forEach(function (a) { a.undyingUntil = now + fx.undying; });
    if (fx.mpRestore && S === 0) allies.forEach(function (a) { a.mp = Math.min(a.st.maxMP, a.mp + fx.mpRestore); });
    if (fx.endRestore && S === 0) allies.forEach(function (a) { a.end = Math.min(a.st.maxEND, a.end + fx.endRestore); });
    if (fx.cleanse === 1) relieve(inst, av);
    else if (fx.cleanse) allies.forEach(function (a) { a.status = {}; a.buffs = a.buffs.filter(function (b) { return b.v >= 0 || LESS[b.key]; }); O.apeiron.cleanse(inst, a, skill.id === 'dragon_tamer3.a3'); });
    if (fx.lifesteal) av.buffs.push({ key: 'lifesteal', v: fx.lifesteal, until: now + dur, src: skill.id });
    if (fx.stealth) { av.stealthUntil = now + fx.stealth; inst.monsters.forEach(function (m) { if (m.target === av.id) { m.target = null; delete m.threat[av.id]; } }); }
    if (fx.aggroDrop) inst.monsters.forEach(function (m) { if (m.threat[av.id]) m.threat[av.id] *= 0.0; });
    if (fx.revive && inst.hooks.revive) inst.hooks.revive(inst, av, fx);
    if (fx.summon) {
      inst.summons.push({ id: 's' + (inst.seq++), owner: av.id, kind: fx.deploy && !/동행|파트너|정령|맹수|소환수|망령/.test(skill.detail) ? 'turret' : 'pet', name: skill.name,
        x: av.x + dir * 1.2, y: av.y, w: 0.8, h: 1.0, vx: 0, vy: 0, until: now + (fx.dur && fx.dur > 4 ? fx.dur : 25), atkCd: 0,
        S: fx.procS || Math.max(0.5, S > 0 ? S / 3 : 0.6), range: fx.range || 6, element: fx.element, text: text, statuses: S > 0 ? [] : statuses }); // the skill's own blow gave its ills already: a companion does not renew them for as long as it stays
    }
    if (fx.trap) {
      inst.summons.push({ id: 's' + (inst.seq++), owner: av.id, kind: 'trap', name: skill.name, x: av.x + dir * 1.5, y: av.y, w: 1.2, h: 0.5, vx: 0, vy: 0,
        until: now + Math.max(15, fx.dur || 20), S: Math.max(S, 0.8), r: radius || 2.5, statuses: statuses, text: text, hit: hit });
    }
    if (fx.zone) {
      var x0 = opt.startX != null ? opt.startX : av.x, trail = fx.dash && fx.perSec; // left burning along the way of a rush
      var zx = trail ? (x0 + av.x) / 2 : fx.range && radius ? av.x + dir * Math.min(fx.range, radius + 2) : av.x, zr = trail ? Math.abs(av.x - x0) / 2 + 1.5 : radius || 4;
      inst.zones.push({ id: 'z' + (inst.seq++), owner: av.id, x: zx, y: av.y, r: zr, until: now + fx.dur, next: now, S: fx.perSec || 0,
        hit: Object.assign(inside(1.2), { kb: 0, launch: 0 }), weak: !struck, buffs: fx.party ? selfBuffs : [], hot: fx.hot, el: fx.element, name: skill.name });
      if (S > 0) inst.emit({ t: 'fx', k: 'zone', x: zx, y: av.y, r: zr, dur: fx.dur, el: fx.element, id: av.id, sk: skill.id });
    }
    if (fx.utility && inst.hooks.onUtility) inst.hooks.onUtility(inst, av, skill, fx);
    if (inst.hooks.onSkillDone) inst.hooks.onSkillDone(inst, av, skill, fx, targetsHit);
  }

  // one step of a healing that goes on for a while; own: a share of the healer's life
  function mend(inst, av, a, hot) { C.healAvatar(inst, a, (hot.own ? av : a).st.maxHP * hot.pct / 100, av); if (hot.mp) a.mp = Math.min(a.st.maxMP, a.mp + hot.mp); }
  function relieve(inst, a) { // one ill only: a status, else a weakening, else one void mark
    var k = Object.keys(a.status)[0], b = a.buffs.filter(function (x) { return x.v < 0 && !LESS[x.key]; })[0];
    if (k) delete a.status[k]; else if (b) a.buffs.splice(a.buffs.indexOf(b), 1); else O.apeiron.cleanse(inst, a, false);
  }

  // ---------------- entities tick ----------------
  function projTick(inst, p, dt) {
    var step = Math.sqrt(p.vx * p.vx + p.vy * p.vy) * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.traveled += step;
    var ghost = p.ghost || (p.team === 'p' && O.onlyone && O.onlyone.on(inst.avatars[p.owner]) === 'pixel_cutter'); // 픽셀 커터: 지형 충돌 무시
    function burst() { if (p.sp) inst.emit({ t: 'fx', k: 'pop', x: p.x, y: p.y, sp: p.sp }); return true; } // a monster's shot breaks where it strikes
    if (p.traveled > p.range) return true;
    if (O.mapgen && inst.map.get(Math.floor(p.x), Math.floor(p.y)) === O.mapgen.SOLID && !ghost) return burst();
    if (p.team === 'p') {
      var av = inst.avatars[p.owner]; if (!av) return true;
      p.hitSet = p.hitSet || {};
      for (var i = 0; i < inst.monsters.length; i++) {
        var m = inst.monsters[i];
        if (m.dead || p.hitSet[m.id]) continue;
        if (Math.abs(m.x - p.x) <= m.w / 2 + p.r && p.y <= m.y + p.r && p.y >= m.y - m.h - p.r) {
          p.hitSet[m.id] = 1;
          if (p.explode) {
            inst.monsters.forEach(function (o) { if (!o.dead && Math.abs(o.x - p.x) <= p.explode && Math.abs((o.y - o.h / 2) - p.y) <= p.explode) C.hitMonster(inst, av, o, p.hit); });
            inst.emit({ t: 'fx', k: 'aoe', x: p.x, y: p.y + 0.5, r: p.explode, el: p.hit.element, id: p.owner, sk: p.hit.skill });
            return true;
          }
          for (var k = 0; k < (p.multi || 1); k++) C.hitMonster(inst, av, m, p.hit);
          if (p.pierce-- <= 0) return true;
        }
      }
    } else {
      for (var id in inst.avatars) {
        var a = inst.avatars[id];
        if (a.dead) continue;
        if (Math.abs(a.x - p.x) <= a.w / 2 + p.r && p.y <= a.y && p.y >= a.y - a.h) {
          if (O.onlyone && O.onlyone.on(a) === 'aeolus_vane') { // 풍향계 창: 투사체를 바람으로 반사
            p.team = 'p'; p.sp = 0; p.owner = a.id; p.vx = -p.vx; p.vy = -p.vy; p.traveled = 0; p.range = 14; p.r = 0.4; p.pierce = 0;
            p.hit = { S: 1.0 * (p.mult || 1), text: '바람 반사 풍압', attrs: { wind: 1 }, skill: null };
            inst.emit({ t: 'fx', k: 'mark', x: a.x, y: a.y - 2, txt: '반사!' });
            return false;
          }
          var mon = inst.monsters.find(function (mm) { return mm.id === p.owner; }) || { atk: 50, atkNow: 50, x: p.x, grade: 1, cls: {} };
          if (!C.foe(mon, a)) continue; // flies past whoever it is not meant for
          C.hitPlayer(inst, mon, a, { mult: p.mult || 1, kind: 'proj', kb: 1, status: p.status });
          return burst();
        }
      }
    }
    return false;
  }
  function summonTick(inst, s, dt) {
    var now = inst.time, av = inst.avatars[s.owner];
    if (!av || now > s.until) return true;
    if (s.kind === 'trap') {
      for (var i = 0; i < inst.monsters.length; i++) {
        var m = inst.monsters[i];
        if (!m.dead && C.foe(m, av) && Math.abs(m.x - s.x) <= s.r && Math.abs(m.y - s.y) <= 2) {
          inst.monsters.forEach(function (o) { if (!o.dead && Math.abs(o.x - s.x) <= s.r && Math.abs(o.y - s.y) <= 2.5) C.hitMonster(inst, av, o, Object.assign({}, s.hit, { S: s.S })); });
          inst.emit({ t: 'fx', k: 'trap', x: s.x, y: s.y, r: s.r });
          inst.hooks.onTrap && inst.hooks.onTrap(inst, av);
          return true;
        }
      }
      return false;
    }
    // pets follow; turrets stay
    var tgt = null, best = 99;
    inst.monsters.forEach(function (m) { if (!m.dead && C.foe(m, av)) { var d = Math.abs(m.x - s.x) + Math.abs(m.y - s.y) * 0.5; if (d < best && d < s.range + 4) { best = d; tgt = m; } } });
    if (s.partner) { // 에테르온 flies: it goes straight to its place, and lets prey go that is far from its tamer
      var at = O.dragon.place(inst, s, av, best < 10 && Math.abs(tgt.x - av.x) < 13 && Math.abs(tgt.y - av.y) < 7 ? tgt : null), q = Math.min(1, dt * at.k);
      s.x += (at.x - s.x) * q; s.y += (at.y - s.y) * q;
    } else if (s.kind === 'pet') {
      var goal = tgt && best < 12 ? tgt.x - Math.sign(tgt.x - s.x) * 1 : av.x - av.facing * 1.4;
      s.x += U.clamp(goal - s.x, -6 * dt, 6 * dt);
      s.y += ((tgt && best < 12 ? tgt.y : av.y) - s.y) * Math.min(1, dt * 4);
    }
    if (tgt && best <= s.range && now >= s.atkCd && !s.busy) {
      s.atkCd = now + 1.4;
      C.hitMonster(inst, av, tgt, { S: s.S, text: s.text, attrs: C.detAttrs(s.text), statuses: s.statuses.slice(0, 1), summon: true, partner: s.partner });
      C.addThreat(tgt, av.id, -Math.min(tgt.threat[av.id] || 0, (tgt.threat[av.id] || 0) * T.aggro.summonShare * 0.1));
      inst.emit({ t: 'fx', k: 'pet', id: s.id, x: s.x, y: s.y, tx: tgt.x, ty: tgt.y - tgt.h / 2, el: s.element });
    }
    return false;
  }
  function zoneTick(inst, z) {
    var now = inst.time, av = inst.avatars[z.owner];
    if (!av && !z.stay || now > z.until) return true; // stay: it does not need its owner
    if (now >= z.next && !(z.next >= z.until - 0.01)) { // once a second: as many times as it has seconds
      z.next += 1;
      if (z.S > 0 || z.weak && z.hit.sap) inst.monsters.forEach(function (m) {
        if (m.dead || Math.abs(m.x - z.x) > z.r || Math.abs(m.y - z.y) > z.r) return;
        if (z.S > 0) C.hitMonster(inst, av, m, Object.assign({}, z.hit, { S: z.S })); else C.sap(inst, m, z.hit.sap.mods, z.hit.sap.dur, z.id);
      });
      if (z.buffs.length || z.hot) inst.alliesNear(av, 40).forEach(function (a) {
        if (Math.abs(a.x - z.x) > z.r) return;
        a.buffs = a.buffs.filter(function (b) { return b.src !== z.id; }); // the last second's give way, they do not add up
        z.buffs.forEach(function (md) { a.buffs.push({ key: md.key, v: md.v, until: now + 1.2, src: z.id }); });
        if (z.hot) mend(inst, av, a, z.hot);
      });
    }
    return false;
  }

  // XVI §6 world/environment x status-combo matrix (read by combat.buildPrimer / applyStatus / tryCombo)
  function envCombo(inst) {
    var c = inst.clock || {}, sub = inst.sub, out = { buildMul: {}, windowAdd: {}, durAdd: {}, comboS: {} };
    var dark = (inst.envList || []).some(function (e) { return e.type === 'dark'; });
    // Thalassia / Moras swamp / spring rain: wet -> overload & shatter primers build +30%
    if (sub.realm === 'thalassia' || sub.region === 'r5' || O.env.raining(sub, c)) ['침수', '습기', '빙결', '혹한'].forEach(function (k) { out.buildMul[k] = 0.30; });
    if (sub.region === 'r3' || c.season === 'winter') out.windowAdd['빙결'] = 2.0;                       // Glacion / winter
    if (sub.region === 'r6' || sub.region === 'r4' || c.season === 'summer') { out.buildMul['화상'] = 0.25; out.comboS.thermal = 0.15; out.comboS.meltdown = 0.15; }
    if ((sub.realm === 'katabra' && dark) || c.phase === 'night') ['공포', '시야 차단'].forEach(function (k) { out.windowAdd[k] = 1.5; out.durAdd[k] = 1.5; });
    return out;
  }
  // support catalysts whose numbers only apply to status-combo hits (XVI §6): flags read by combat.tryCombo
  function rhythm(inst, av, r, period, dur, kind) {
    var now = inst.time, ids = [];
    inst.alliesNear(av, r).forEach(function (a) {
      var prev = a.rhythm && a.rhythm.until > now ? a.rhythm : {};
      a.rhythm = { t0: now, period: period, until: now + dur, bard: prev.bard, joint: prev.joint }; a.rhythm[kind] = true; ids.push(a.id);
    });
    inst.emit({ t: 'rhythm', ids: ids, period: period, dur: dur });
  }
  var LESS = { dmgTaken: 1, cd: 1, cast: 1, endCost: 1, mpCost: 1 }; // buffs that help by being negative: a cleanse keeps them
  var CATALYST = {
    // 공허 잠식 해독: every stack goes, and blows of the void are 30 % lighter for 8 s
    'sage_of_orthea.a1': function (inst, av) { inst.alliesNear(av, 12).forEach(function (a) { O.apeiron.cleanse(inst, a, true); a.buffs.push({ key: 'voidRes', v: 30, until: inst.time + 8, src: 'sage_of_orthea.a1' }); }); },
    'scholar.a1': function (inst, av, fx) {
      var now = inst.time, best = null;
      inst.monsters.forEach(function (m) { var dx = (m.x - av.x) * av.facing; if (!m.dead && dx > -1 && dx <= (fx.range || 13) && Math.abs(m.y - av.y) < 6 && (!best || dx < (best.x - av.x) * av.facing)) best = m; });
      if (!best) return;
      best.analyzed = { until: now + (fx.dur || 12), by: av.id };
      inst.emit({ t: 'fx', k: 'mark', x: best.x, y: best.y - best.h, txt: '약점: ' + ((T.ecology[best.eco] || {}).weak || best.eco) });
    },
    'librarian.a3': function (inst, av, fx) { var now = inst.time; inst.alliesNear(av, 10).forEach(function (a) { a.briefUntil = now + fx.dur; }); },
    'bard.a3': function (inst, av, fx) { rhythm(inst, av, 10, 1.2, fx.dur, 'bard'); },
    // cooldown recovery speed +22% -> cooldown x1/1.22 (-18%)
    'music_master.a1': function (inst, av, fx) { var now = inst.time; inst.alliesNear(av, 14).forEach(function (a) { a.buffs.push({ key: 'cd', v: -18, until: now + fx.dur, src: 'music_master.a1' }); }); rhythm(inst, av, 14, 1.0, fx.dur, 'joint'); }
  };

  function tick(inst, dt, clock) {
    inst.time += dt;
    inst.clock = clock || inst.clock;
    var now = inst.time;
    // timers
    var due = inst.timers.filter(function (t) { return t.at <= now; });
    inst.timers = inst.timers.filter(function (t) { return t.at > now; });
    due.forEach(function (t) { t.fn(); });
    var envList = inst.clock ? O.env.active(inst.sub, inst.clock) : [];
    if (inst.vo && inst.vo.env) envList = envList.concat(O.apeiron.envEntry(inst.vo.env));
    inst.envList = envList;
    inst.envCombo = envCombo(inst);
    for (var id in inst.avatars) {
      var av = inst.avatars[id];
      var relief = C.modSum(av, 'envRes', now) / 100, rs = relief ? Object.assign({}, av.st.resist, { all: (av.st.resist.all || 0) + relief }) : av.st.resist; // from skills such as 개척자의 선도
      var envFx = envList.length ? O.env.effects(envList, rs) : null;
      av.rs = relief ? rs : undefined; // an online client works its own effects out from these
      av.envFx = envFx;
      avatarTick(inst, av, dt, envFx);
      if (av.shieldUntil && now > av.shieldUntil) { av.shield = 0; av.shieldUntil = 0; }
    }
    for (var i = inst.monsters.length - 1; i >= 0; i--) { var m = inst.monsters[i]; if (m) monsterTick(inst, m, dt); }
    inst.projectiles = inst.projectiles.filter(function (p) { return !projTick(inst, p, dt); });
    O.dragon.attend(inst);
    inst.summons = inst.summons.filter(function (s) { return !summonTick(inst, s, dt); });
    inst.zones = inst.zones.filter(function (z) { return !zoneTick(inst, z); });
    // drops fall & expire; auto-pickup on touch (the killer and their party come first for 10 s)
    inst.drops = inst.drops.filter(function (d) {
      if (d.vy != null) { d.vy += 20 * dt; var gy = inst.map.surfBelow(d.x, d.y - 0.05); d.y += d.vy * dt; if (d.y >= gy && d.vy > 0) { d.y = gy - 0.01; d.vy = null; } }
      if (now > d.until) return false;
      for (var aid in inst.avatars) {
        var a = inst.avatars[aid];
        if (a.dead || (d.owner && d.owner !== aid && !(d.party && d.party === a.party) && now < d.ownUntil)) continue;
        if (Math.abs(a.x - d.x) < 0.9 && Math.abs(a.y - d.y) < 1.6) { if (inst.hooks.onPickup && inst.hooks.onPickup(inst, a, d) !== false) return false; }
      }
      return true;
    });
    // remove dead minions/raiders
    inst.monsters = inst.monsters.filter(function (m) { return !(m.dead && m.respawnAt === Infinity && now - (m.deadAt || (m.deadAt = now)) > 2); });
  }

  return { createInstance: createInstance, tick: tick, act: act, addAvatar: addAvatar, removeAvatar: removeAvatar, spawnMonster: spawnMonster,
    execSkill: execSkill, proc: proc, haste: haste, carry: carry };
})();
