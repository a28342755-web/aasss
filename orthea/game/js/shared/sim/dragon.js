// The dragon tamer and the partner 에테르온 (plan "유일 직업"): one job, a dragon that grows in three stages. A stage is a prefix of the skill
// ids (dragon_tamer, dragon_tamer2, dragon_tamer3) and is kept in ch.dragon = { stage, best, died }; the partner itself is a summon that never leaves.
var O = globalThis.O || (globalThis.O = {});

O.dragon = (function () {
  var T = O.DATA.T, JOB = 'dragon_tamer', PRE = [null, 'dragon_tamer', 'dragon_tamer2', 'dragon_tamer3'];
  // need: level and job proficiency of the first growth; back: the same once this stage was reached in an earlier life (90 % of the proficiency is
  // kept). S, range, el: its own blow between the skills (not in the plan). hover: how high over the ground it keeps itself, metres.
  var STAGE = [null,
    { name: '에테르온 해츨링', S: 0.5, range: 5, el: '화염', hover: 1.3 },
    { name: '에테르온 드레이크', need: [100, 40], back: [30, 36], S: 0.65, range: 6, el: '번개', hover: 0.9 },
    { name: '에인션트 천상룡', need: [300, 70], back: [100, 63], S: 0.8, range: 8, el: '신성', hover: 0.7 }];
  // what the dragon does while a skill goes on, and for how many seconds after the cast; 1: a breath or a dive, which its passives strengthen
  var ACT = { 'dragon_tamer.a1': ['breath', 0.5, 1], 'dragon_tamer.a2': ['lift', 2], 'dragon_tamer.a3': ['guard', 4], 'dragon_tamer2.a1': ['ride', 0.6, 1], 'dragon_tamer2.a2': ['breath', 0.8, 1], 'dragon_tamer2.a3': ['guard', 1.2],
    'dragon_tamer3.a1': ['ride', 0.9, 1], 'dragon_tamer3.a2': ['ride', 8], 'dragon_tamer3.a3': ['breath', 3.2, 1] };
  var FOES = { m277: 1, m367: 1 }; // 절대공허 아페이론 and the corrupted 오르페우스의 천상룡

  function stage(ch) { return ch.job === JOB ? ch.dragon && ch.dragon.stage || 1 : 0; }
  function kit(ch, job) { job = job || ch.job; return job === JOB ? PRE[ch.dragon && ch.dragon.stage || 1] : job; } // the prefix of the skills a character has, or would have in that job
  function kits(ch) { return ch.job === JOB ? PRE.slice(1, Math.max(stage(ch), ch.dragon && ch.dragon.best || 1) + 1) : [ch.job]; } // passives stay for good, also when the dragon starts over
  function terms(ch, n) { return STAGE[n] && (ch.dragon && ch.dragon.best >= n ? STAGE[n].back : STAGE[n].need); }
  function next(ch) { // the stage it grows to now, or 0
    var n = stage(ch) + 1, q = n > 1 && terms(ch, n);
    return q && ch.level >= q[0] && O.prog.profLevel(ch, 'job:' + JOB) >= q[1] ? n : 0;
  }
  // actives of earlier stages that are good enough to go on being used (70 %), the best first; two of them can be kept
  function keepable(ch) {
    var out = [], p = ch.skillProf || {};
    PRE.slice(1, stage(ch)).forEach(function (k) { ['.a1', '.a2', '.a3'].forEach(function (s) { if ((p[k + s] || 0) >= T.inheritMin) out.push(k + s); }); });
    return out.sort(function (a, b) { return p[b] - p[a]; });
  }
  function grow(ch, n) { ch.dragon = { stage: n, best: Math.max(n, ch.dragon && ch.dragon.best || 1), died: 0 }; ch.inherited = keepable(ch).slice(0, T.inheritMax); ch.evoLv = ch.level; }
  function hatch(ch, died) { ch.dragon = { stage: 1, best: ch.dragon && ch.dragon.best || 1, died: died ? 1 : 0 }; if (ch.job === JOB) ch.inherited = []; }

  // its egg: about one day in twenty it lies somewhere in the five sea regions, until someone touches it or the day is over
  var NESTS = O.DATA.world.subregions.filter(function (s) { return s.realm === 'thalassia' && s.kind !== 'safe' && s.kind !== 'raid' && s.kind !== 'prison'; }).map(function (s) { return s.id; });
  function nest(day) { var h = O.util.hash('egg' + day) >>> 0; return h % 1000 < 50 ? NESTS[Math.floor(h / 1000) % NESTS.length] : null; } // the map it lies in on that day (a day is 90 minutes)

  // ---------- in the fight ----------
  function has(av, id) { return (av.passives || []).some(function (p) { return p.id === id; }); }
  function hurt(av) { if (has(av, 'dragon_tamer2.p2')) av.ire = Math.min(3, (av.ire || 0) + 1); } // 성장하는 역린
  function begin(inst, av, skill, cast) { // a skill of the dragon starts; a breath or a dive takes the stacks
    var a = ACT[skill.id]; if (!a) return;
    av.partnerDo = { how: a[0], until: inst.time + cast + a[1] };
    if (a[2]) { av.ireNow = av.ire || 0; av.ire = 0; }
  }
  // every blow of the dragon goes through here (from combat.hitMonster)
  function passive(av, m, hit, ctx) {
    if (av.job !== JOB) return;
    var own = hit.partner, sk = ACT[hit.skill] && ACT[hit.skill][2];
    if (!own && !sk) return;
    if (sk) ctx.mult *= 1.10 * (1 + 0.08 * (av.ireNow || 0)); // the tamer's best of STR, INT and WIL carries it: +10 %
    if (own && av.dragon === 1 && av.dragonDied && has(av, 'dragon_tamer.p2')) ctx.mult *= 1.3;
    if (has(av, 'dragon_tamer3.p2')) ctx.pen += 0.3;
    if (hit.skill === 'dragon_tamer3.a3' && FOES[m.species]) ctx.mult *= 1.25;
  }
  // what a skill does beyond its numbers (from instance.execSkill)
  function done(inst, av, skill, send) {
    var now = inst.time;
    if (skill.id === 'dragon_tamer.a2') { av.fallImmuneUntil = now + 2.6; send({ t: 'power', p: 'lift', dur: 2 }); }
    if (skill.id === 'dragon_tamer3.a2') { av.airUntil = now + 8; av.fallImmuneUntil = now + 9; send({ t: 'power', p: 'sky', dur: 8 }); }
    if (skill.id === 'dragon_tamer2.a1') inst.monsters.forEach(function (m) { if (!m.dead && m.cls.flying && Math.abs(m.x - av.x) < 9 && Math.abs(m.y - av.y) < 6) m.grounded = now + 3; });
  }
  // the partner stands by its tamer: there while the tamer lives, at the size of its stage
  function attend(inst) {
    var id, av, s, mine = {};
    inst.summons = inst.summons.filter(function (o) { if (!o.partner) return true; av = inst.avatars[o.owner]; if (!av || av.dead || av.dragon !== o.partner || mine[o.owner]) return false; mine[o.owner] = 1; return true; });
    for (id in inst.avatars) {
      av = inst.avatars[id]; s = STAGE[av.dragon || 0]; if (!s || av.dead || mine[id]) continue;
      inst.summons.push({ id: 's' + (inst.seq++), owner: id, kind: 'pet', partner: av.dragon, name: s.name, x: av.x - av.facing * 1.4, y: av.y - s.hover, w: 0.8, h: 1, vx: 0, vy: 0, until: Infinity, atkCd: inst.time + 1,
        S: s.S, range: s.range, element: s.el, text: s.name, statuses: [] });
    }
  }
  // where it wants to be: with its tamer while a skill goes on (the client draws just where), at its prey, or behind their shoulder
  function place(inst, s, av, prey) {
    var g = STAGE[s.partner], todo = av.partnerDo && av.partnerDo.until > inst.time;
    s.busy = todo;
    if (todo) return { x: av.x + (av.partnerDo.how === 'breath' || av.partnerDo.how === 'guard' ? av.facing * 1.1 : 0), y: av.y - 0.3, k: 15 };
    if (prey) return { x: prey.x - (prey.x > s.x ? 1 : -1) * (prey.w / 2 + g.range * 0.5), y: Math.min(prey.y, av.y + 3) - g.hover, k: 4 };
    return { x: av.x - av.facing * (0.8 + s.partner * 0.7), y: av.y - g.hover, k: 5 };
  }
  return { JOB: JOB, STAGE: STAGE, PRE: PRE, ACT: ACT, stage: stage, kit: kit, kits: kits, terms: terms, next: next, keepable: keepable, grow: grow, hatch: hatch, nest: nest,
    hurt: hurt, begin: begin, passive: passive, done: done, attend: attend, place: place };
})();
