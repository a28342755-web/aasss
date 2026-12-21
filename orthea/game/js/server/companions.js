// Offline party members: AI adventurers hired at inns so party (6) / raid (8) rules, EXP sharing and status-combo
// synergy are playable without other humans. Online, real players form parties the same way (party id on avatars).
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
    return { st: O.derive.sheet(pseudo), skills: O.derive.activeSkills(pseudo) };
  }
  var CAP = 5, seq = 0; // members besides the player: a party of 6
  function add(world, ch, job) { // a new member of this job; it joins ch's map now when ch is in one, else when ch next enters a map
    var cp = { id: ch.id + ':cp' + Date.now().toString(36) + (seq++).toString(36), name: NAMES[Math.floor(Math.random() * NAMES.length)], family: job.family, job: job.id, level: ch.level };
    ch.companions = ch.companions || []; ch.companions.push(cp); ch.party = ch.party || ch.id;
    var inst = world.instances[ch.sub]; if (inst && inst.avatars[ch.id]) place(world, inst, ch, cp);
    return cp;
  }
  function hire(world, ch, m) {
    var sub = O.DATA.world.subregions.find(function (s) { return s.id === ch.sub; });
    if (sub.kind !== 'safe') return world.toast(ch.id, '용병은 마을 여관에서만 고용할 수 있다.', 'bad');
    if ((ch.companions || []).length >= CAP) return world.toast(ch.id, '파티 정원(6인)이 가득 찼다. 레이드(8인)는 궁극 보스 지역에서 확장된다.', 'bad');
    var cost = 20 + ch.level * 2;
    if (ch.or < cost) return world.toast(ch.id, '고용비 ' + cost + ' Or 필요', 'bad');
    ch.or -= cost;
    var fams = J.families.filter(function (f) { return f.kind === 'combat'; });
    var fam = m.family ? fams.find(function (f) { return f.id === m.family; }) : fams[Math.floor(Math.random() * fams.length)];
    var tier = ch.level >= 300 ? 3 : ch.level >= 100 ? 2 : 1;
    var cands = J.jobs.filter(function (j) { return j.family === fam.id && j.tier === tier; });
    var job = cands[Math.floor(Math.random() * cands.length)];
    var cp = add(world, ch, job);
    world.toast(ch.id, cp.name + ' (' + job.name + ', Lv ' + cp.level + ') 고용! (−' + cost + ' Or)', 'good');
    world.refresh(ch);
  }
  function dismiss(world, ch, id) {
    var inst = world.instances[ch.sub];
    ch.companions = (ch.companions || []).filter(function (c) { if (c.id === id && inst) O.sim.removeAvatar(inst, c.id); return c.id !== id; });
    if (!ch.companions.length && ch.party === ch.id) ch.party = null;
    world.refresh(ch);
  }
  function place(world, inst, ch, cp) {
    cp.level = Math.max(1, Math.min(ch.level, 999));
    var s = sheetFor(cp);
    var av = { id: cp.id, name: cp.name, companion: true, owner: ch.id, job: cp.job, look: { skin: U.hash(cp.id) % 4, hair: U.hash(cp.name) % 6, color: U.hash(cp.job) % 8 },
      x: (ch.x || inst.map.entry.x) - 1.5, y: (ch.y || inst.map.entry.y), facing: 1, vx: 0, vy: 0, st: s.st, hp: s.st.maxHP, mp: s.st.maxMP, end: s.st.maxEND,
      skills: s.skills, passives: s.st.passives, party: ch.party || ch.id, w: 0.65, h: 1.65, level: cp.level, slot: Math.max(0, (ch.companions || []).indexOf(cp)) };
    O.sim.addAvatar(inst, av);
  }
  function died(world, inst, av) {
    var ch = world.state.chars[av.owner];
    if (ch && ch.escort && ch.escort.cp === av.id) return O.civic.escortFailed(world, ch);
    if (ch) world.toast(ch.id, av.name + '이(가) 쓰러졌다. 30초 후 복귀한다.', 'bad');
    inst.later(30, function () { if (inst.avatars[av.id]) { av.dead = false; av.hp = av.st.maxHP * 0.5; var o = inst.avatars[av.owner]; if (o) { av.x = o.x - 1; av.y = o.y; } } });
  }
  function tick(world, inst, dt) {
    for (var id in inst.avatars) {
      var av = inst.avatars[id];
      if (!av.companion || av.dead) continue;
      var owner = inst.avatars[av.owner]; if (!owner) continue;
      var tgt = null, best = 14;
      inst.monsters.forEach(function (m) { if (!m.dead && Math.abs(m.y - av.y) < 4) { var d = Math.abs(m.x - av.x); if (d < best) { best = d; tgt = m; } } });
      var input = { move: av.st.moveSpd * 0.95 };
      var range = av.st.ranged ? Math.min(9, av.st.range) : Math.max(1.4, av.st.range * 0.8);
      if (tgt && Math.abs(owner.x - av.x) < 18) {
        var dx = tgt.x - av.x; av.facing = dx >= 0 ? 1 : -1;
        if (Math.abs(dx) > range) { input.right = dx > 0; input.left = dx < 0; }
        if (tgt.y < av.y - 2 && av.onGround && Math.random() < 0.03) input.jump = true;
        if (Math.abs(dx) <= range + 0.3) {
          if (Math.random() < 0.025 && av.skills.length) { var sk = av.skills[Math.floor(Math.random() * av.skills.length)]; O.sim.act(inst, av.id, { type: 'skill', id: sk }); }
          else O.sim.act(inst, av.id, { type: 'attack' });
        }
        av.combatUntil = inst.time + 3;
      } else {
        var fx = owner.x - av.x - owner.facing * (1.6 + (av.slot || 0) * 0.9); // each member keeps its own spot behind the owner, so a party does not stack into one
        if (Math.abs(fx) > 1.2) { input.right = fx > 0; input.left = fx < 0; }
        if (owner.y < av.y - 1.5 && av.onGround && Math.random() < 0.05) input.jump = true;
        if (Math.abs(owner.x - av.x) > 25 || Math.abs(owner.y - av.y) > 12) { av.x = owner.x - owner.facing; av.y = owner.y; av.vx = av.vy = 0; }
      }
      if (O.physics.overlapLadder(inst.map, av) && owner.y < av.y - 2) input.up = true;
      var ev = O.physics.step(av, inst.map, dt, input, inst.time);
      if (ev.fellOut) { av.x = owner.x; av.y = owner.y; av.vx = av.vy = 0; }
      // healers keep the party alive
      if (/cleric|priest|saint|oracle|paladin/.test(av.job) && owner.hp < owner.st.maxHP * 0.5 && Math.random() < 0.02) O.combat.healAvatar(inst, owner, owner.st.maxHP * 0.15, av);
    }
  }
  return { CAP: CAP, add: add, hire: hire, dismiss: dismiss, place: place, died: died, tick: tick };
})();
