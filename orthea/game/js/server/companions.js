// Hired party members: AI adventurers from the inns, so EXP sharing and status-combo synergy are playable without other humans.
// They follow their owner into whatever party of real players the owner joins (server/party.js) and take no seat there.
var O = globalThis.O || (globalThis.O = {});

O.companions = (function () {
  var T = O.DATA.T, J = O.DATA.jobs, U = O.util;
  var NAMES = ['레온', '미아', '카일', '세나', '도윤', '하린', '루카스', '엘리', '오스카', '유나', '테오', '아린', '브람', '시엘'];
  var FAM_WEAPON = { knight: 'sword', warrior: 'axe', lancer: 'spear', archer: 'bow', rogue: 'dagger', mage: 'staff', summoner: 'book', cleric: 'staff',
    martial: null, huntsman: 'bow', swordsman: 'sword', tactician: 'book' };

  function sheetFor(cp) {
    var stats = {}; T.stats.forEach(function (s) { stats[s] = 1; });
    var pts = (cp.level - 1) * T.pointsPerLevel, fs = T.familyStats[cp.family];
    stats[fs[0]] = Math.min(T.statCap, 1 + pts * 0.6 * T.statPerPoint); stats[fs[1]] = Math.min(T.statCap, 1 + pts * 0.25 * T.statPerPoint); stats.VIT = Math.min(T.statCap, 1 + pts * 0.15 * T.statPerPoint);
    var w = FAM_WEAPON[cp.family];
    var g = Math.max(1, Math.min(5, Math.ceil(cp.level / 200)));
    var profs = {}; profs[w || 'unarmed'] = O.prog.cum(Math.min(100, Math.floor(cp.level / 8)));
    var pseudo = { level: cp.level, stats: stats, equip: w ? { weapon: { wtype: w, grade: g, dur: 100, maxDur: 100 }, offhand: cp.family === 'knight' ? { wtype: 'shield', grade: g, dur: 100, maxDur: 100 } : null } : {},
      job: cp.job, profs: profs, buffs: [], resists: [], or: 0, inherited: [], activesLost: false, skillProf: {} };
    return { st: O.derive.sheet(pseudo), skills: O.derive.activeSkills(pseudo), w: w, g: g };
  }
  var CAP = 5, seq = 0; // besides their owner: six together
  // the admin's party settings (ch.botCfg): when skills go off, and the HP / MP line under which a bot drinks a free potion (0 = never)
  var MODES = { often: '쿨마다 바로', some: '가끔 (기본)', boss: '보스·강적에게만', off: '쓰지 않음' }, POT = [0, 30, 50, 70], POT_CD = 3;
  // the owner's numbers a synced bot takes; its weapon, range, job passives and skill costs stay its own
  var SYNC = ['A', 'R', 'maxHP', 'maxMP', 'maxEND', 'crit', 'critDmg', 'evade', 'acc', 'atkSpd', 'moveSpd', 'castSpd', 'statusRes', 'healEff', 'stagger', 'comboDmg', 'pen', 'skillS',
    'endRegenIn', 'endRegenOut', 'mpRegenIn', 'mpRegenOut', 'resist'];
  function add(world, ch, job) { // a new member of this job; it joins ch's map now when ch is in one, else when ch next enters a map
    var cp = { id: ch.id + ':cp' + Date.now().toString(36) + (seq++).toString(36), name: NAMES[Math.floor(Math.random() * NAMES.length)], family: job.family, job: job.id, level: ch.level };
    ch.companions = ch.companions || []; ch.companions.push(cp);
    var inst = world.instances[ch.sub]; if (inst && inst.avatars[ch.id]) place(world, inst, ch, cp);
    return cp;
  }
  function hire(world, ch, m) {
    var sub = O.DATA.world.subregions.find(function (s) { return s.id === ch.sub; });
    if (sub.kind !== 'safe') return world.toast(ch.id, '용병은 마을 여관에서만 고용할 수 있다.', 'bad');
    if ((ch.companions || []).length >= CAP) return world.toast(ch.id, '고용할 수 있는 동료는 다섯 명까지다.', 'bad');
    var cost = 20 + ch.level * 2;
    if (ch.or < cost) return world.toast(ch.id, '고용비 ' + cost + ' 오르가 모자라다.', 'bad');
    ch.or -= cost;
    var fams = J.families.filter(function (f) { return f.kind === 'combat'; });
    var fam = m.family ? fams.find(function (f) { return f.id === m.family; }) : fams[Math.floor(Math.random() * fams.length)];
    var tier = ch.level >= 300 ? 3 : ch.level >= 100 ? 2 : 1;
    var cands = J.jobs.filter(function (j) { return j.family === fam.id && j.tier === tier; });
    var job = cands[Math.floor(Math.random() * cands.length)];
    var cp = add(world, ch, job);
    world.toast(ch.id, cp.name + ' (' + job.name + ', Lv ' + cp.level + ') 고용! (−' + cost + ' 오르)', 'good');
    world.refresh(ch);
  }
  function dismiss(world, ch, id) {
    var inst = world.instances[ch.sub];
    ch.companions = (ch.companions || []).filter(function (c) { if (c.id === id && inst) O.sim.removeAvatar(inst, c.id); return c.id !== id; });
    world.refresh(ch);
  }
  function place(world, inst, ch, cp) {
    cp.level = Math.max(1, Math.min(ch.level, 999));
    var s = sheetFor(cp);
    var av = { id: cp.id, name: cp.name, companion: true, owner: ch.id, job: cp.job, look: { skin: U.hash(cp.id) % 4, hair: U.hash(cp.name) % 6, color: U.hash(cp.job) % 8 },
      x: (ch.x || inst.map.entry.x) - 1.5, y: (ch.y || inst.map.entry.y), facing: 1, vx: 0, vy: 0, st: s.st, own: s.st, synced: null, hp: s.st.maxHP, mp: s.st.maxMP, end: s.st.maxEND,
      weaponId: s.w, weaponGrade: s.g, skills: s.skills, passives: s.st.passives, party: ch.party || ch.id, w: 0.65, h: 1.65, level: cp.level, slot: Math.max(0, (ch.companions || []).indexOf(cp)) };
    O.sim.addAvatar(inst, av);
  }
  function died(world, inst, av) {
    if (av.guard) return O.guards.fell(inst, av);
    var ch = world.state.chars[av.owner];
    if (ch && ch.escort && ch.escort.cp === av.id) return O.civic.escortFailed(world, ch);
    if (ch) world.toast(ch.id, av.name + '이(가) 쓰러졌다. 30초 뒤에 돌아온다.', 'bad');
    inst.later(30, function () { if (inst.avatars[av.id]) { av.dead = false; av.hp = av.st.maxHP * 0.5; var o = inst.avatars[av.owner]; if (o) { av.x = o.x - 1; av.y = o.y; } } });
  }
  function sync(av, owner, on) { // the owner's numbers on the bot's own sheet; redone only when the owner's sheet changes (world.refresh builds a new one)
    var src = on ? owner.st : null; if (av.synced === src) return;
    var st = av.own; av.synced = src;
    if (src) { st = Object.assign({}, av.own); SYNC.forEach(function (k) { st[k] = src[k]; }); }
    av.hp = Math.min(st.maxHP, av.hp / Math.max(1, av.st.maxHP) * st.maxHP); av.mp = Math.min(st.maxMP, av.mp / Math.max(1, av.st.maxMP) * st.maxMP); av.end = Math.min(st.maxEND, av.end);
    av.st = st;
  }
  function skill(inst, av, mode, tgt) { // true when a skill went off
    var n = av.skills.length; if (!n || mode === 'off' || (mode === 'boss' && !tgt.boss)) return false;
    if (mode !== 'often' && mode !== 'boss') return Math.random() < 0.025 && O.sim.act(inst, av.id, { type: 'skill', id: av.skills[Math.floor(Math.random() * n)] }).ok; // 'some': the inns' old habit
    for (var i = 0, s = Math.floor(Math.random() * n); i < n; i++) if (O.sim.act(inst, av.id, { type: 'skill', id: av.skills[(s + i) % n] }).ok) return true; // the first ready one, from a random start
    return false;
  }
  function drink(inst, av, cfg) { // free potions (the owner's bag is untouched) as strong as the starter ones, each kind at most every POT_CD s
    var it = O.content.items;
    if (cfg.hp && av.hp < av.st.maxHP * cfg.hp / 100 && !(av.potHp > inst.time)) { av.potHp = inst.time + POT_CD; O.combat.healAvatar(inst, av, av.st.maxHP * it.con_potion_hp1.use.healPct / 100, null); }
    if (cfg.mp && av.mp < av.st.maxMP * cfg.mp / 100 && !(av.potMp > inst.time)) { av.potMp = inst.time + POT_CD; av.mp = Math.min(av.st.maxMP, av.mp + av.st.maxMP * it.con_potion_mp1.use.mpPct / 100); }
  }
  function tick(world, inst, dt) {
    for (var id in inst.avatars) {
      var av = inst.avatars[id];
      if (!av.companion) continue;
      var post = av.post, owner = post || inst.avatars[av.owner]; if (!owner) continue; // post: where a guard stands in a raid (guards.js)
      if (!av.guard) av.party = owner.party; if (av.dead) continue;
      var ch = world.state.chars[av.owner], cfg = ch && ch.botCfg && !av.guard && !(ch.escort && ch.escort.cp === av.id) ? ch.botCfg : {}; // the escorted newbie stays a newbie
      sync(av, owner, cfg.sync);
      var tgt = null, best = 14;
      inst.monsters.forEach(function (m) { if (!m.dead && O.combat.foe(m, av) && !(av.guard && m.guard) && !(post && Math.abs(m.x - post.x) > 10) && Math.abs(m.y - av.y) < 4) { var d = Math.abs(m.x - av.x); if (d < best) { best = d; tgt = m; } } });
      var input = { move: av.st.moveSpd * 0.95 * (1 + O.sim.haste(av, inst.time)) };
      var range = av.st.ranged ? Math.min(9, av.st.range) : Math.max(1.4, av.st.range * 0.8);
      var go = O.apeiron.refuge(inst, av);
      if (go != null) { // the last boss's void: onto the nearest foothold, or back inside the shrinking field
        input.right = go - av.x > 0.4; input.left = go - av.x < -0.4;
        if (inst.vo.fault && av.onGround && Math.abs(go - av.x) < 2.4 && av.y > inst.map.base - 1) input.jump = true;
      } else if (tgt && Math.abs(owner.x - av.x) < 18) {
        var dx = tgt.x - av.x; av.facing = dx >= 0 ? 1 : -1;
        if (Math.abs(dx) > range) { input.right = dx > 0; input.left = dx < 0; }
        if (tgt.y < av.y - 2 && av.onGround && Math.random() < 0.03) input.jump = true;
        if (Math.abs(dx) <= range + 0.3 && !skill(inst, av, cfg.skill, tgt)) O.sim.act(inst, av.id, { type: 'attack' });
        av.combatUntil = inst.time + 3;
      } else {
        var fx = owner.x - av.x - owner.facing * (1.6 + (av.slot || 0) * 0.9); // each member keeps its own spot behind the owner, so a party does not stack into one
        if (Math.abs(fx) > 1.2) { input.right = fx > 0; input.left = fx < 0; } else if (post) av.facing = post.side; // looks out
        if (owner.y < av.y - 1.5 && av.onGround && Math.random() < 0.05) input.jump = true;
        if (Math.abs(owner.x - av.x) > 25 || Math.abs(owner.y - av.y) > 12) { av.x = owner.x - owner.facing; av.y = owner.y; av.vx = av.vy = 0; }
      }
      if (O.physics.overlapLadder(inst.map, av) && owner.y < av.y - 2) input.up = true;
      var ev = O.physics.step(av, inst.map, dt, input, inst.time);
      if (ev.fellOut) { av.x = owner.x; av.y = owner.y; av.vx = av.vy = 0; }
      // healers keep the party alive
      if (/cleric|priest|saint|oracle|paladin/.test(av.job) && owner.hp < owner.st.maxHP * 0.5 && Math.random() < 0.02) O.combat.healAvatar(inst, owner, owner.st.maxHP * 0.15, av);
      drink(inst, av, cfg);
    }
  }
  return { CAP: CAP, MODES: MODES, POT: POT, POT_CD: POT_CD, add: add, hire: hire, dismiss: dismiss, place: place, sheet: sheetFor, died: died, tick: tick };
})();
