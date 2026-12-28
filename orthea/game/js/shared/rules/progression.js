// Growth rules: EXP/levels (V), proficiency & skill inheritance (v2.64 2순위), death penalty (VI/XVII),
// behaviour telemetry + 3-choice evolution (IV / v2.63 XVII), special-job discovery phases (v2.63 XVII §2.2/§4).
var O = globalThis.O || (globalThis.O = {});

O.prog = (function () {
  var T = O.DATA.T, J = O.DATA.jobs, W = O.DATA.world;
  var jobById = O.util.byId(J.jobs), subById = O.util.byId(W.subregions), subByName = {}, npcByName = {};
  W.subregions.forEach(function (s) { subByName[s.name] = s; });
  W.npcs.forEach(function (n) { (npcByName[n.name] = npcByName[n.name] || []).push(n); });

  // ---------- EXP & levels ----------
  function addExp(ch, amount) {
    var ups = 0;
    ch.exp += Math.max(0, Math.round(amount));
    while (ch.level < T.maxLevel && ch.exp >= O.stats.expToNext(ch.level)) {
      ch.exp -= O.stats.expToNext(ch.level);
      ch.level++; ch.points += T.pointsPerLevel; ups++;
    }
    if (ch.level >= T.maxLevel) ch.exp = 0;
    return ups;
  }
  function allocStat(ch, stat, n) {
    // n comes straight from the client: only whole points count (NaN used to poison points/stats, a fraction bought a full step)
    // round, not floor: a trained (fractional) stat may spend a last point that only fills up to the cap, never wasting over half
    n = Math.floor(Math.min(Number(n), ch.points, Math.round((T.statCap - ch.stats[stat]) / T.statPerPoint)));
    if (!(n >= 1)) return 0; // also rejects NaN and a stat already at the cap
    ch.stats[stat] = Math.min(T.statCap, ch.stats[stat] + n * T.statPerPoint); // no rounding: it would erase trained fractions
    ch.points -= n;
    ch.statSpent = ch.statSpent || {};
    ch.statSpent[stat] = (ch.statSpent[stat] || 0) + n;
    return n;
  }

  // ---------- proficiency 0~100 (P_EXP(p) = 50 p^2 per level) ----------
  function cum(p) { return 50 * p * (p + 1) * (2 * p + 1) / 6; }
  function profLevel(ch, key) {
    var e = (ch.profs && ch.profs[key]) || 0, p = 0;
    while (p < T.profMax && cum(p + 1) <= e) p++;
    return p;
  }
  function profProgress(ch, key) {
    var p = profLevel(ch, key); if (p >= T.profMax) return 1;
    var e = (ch.profs[key] || 0) - cum(p); return e / (cum(p + 1) - cum(p));
  }
  function walled(ch) { var s = subById[ch.sub]; return !!s && s.kind === 'prison'; } // nobody grows behind those walls
  // ΔP = B_prof × M_grade × D_gap
  function addProf(ch, key, base, grade, mult) {
    if (walled(ch)) return 0;
    ch.profs = ch.profs || {};
    grade = Math.max(1, Math.min(5, grade || 1));
    var before = profLevel(ch, key);
    var gap = before > T.profGapCap[grade] ? T.profGapMult : 1;
    var d = base * T.profGrade[grade] * gap * (mult || 1);
    ch.profs[key] = Math.min(cum(T.profMax), (ch.profs[key] || 0) + d);
    train(ch, key, d);
    var after = profLevel(ch, key);
    return after > before ? after : 0;
  }
  // stat training (단련): the same gain d also nudges the stats this skill leans on, at most level × perLevel per stat
  function trainWeights(key) {
    if (T.weapons[key]) return T.weapons[key].main;
    var j = key.indexOf('job:') === 0 && jobById[key.slice(4)], fs = j && T.familyStats[j.family];
    if (fs) { var w = {}; w[fs[0]] = 0.6; w[fs[1]] = 0.4; return w; }
    return T.statTrain.map[key]; // special-job families have no entry: their work trains through its life proficiency
  }
  function train(ch, key, d) {
    var w = trainWeights(key); if (!w || !ch.stats) return;
    var lim = ch.level * T.statTrain.perLevel;
    ch.statTrained = ch.statTrained || {};
    for (var s in w) {
      var add = Math.min(d * T.statTrain.rate * w[s], T.statCap - ch.stats[s], lim - (ch.statTrained[s] || 0));
      if (add > 0) { ch.stats[s] += add; ch.statTrained[s] = (ch.statTrained[s] || 0) + add; }
    }
  }
  function addSkillProf(ch, skillId, mult) {
    ch.skillProf = ch.skillProf || {}; if (walled(ch)) return ch.skillProf[skillId] || 0;
    var v = Math.min(100, (ch.skillProf[skillId] || 0) + T.skillProfPerUse * (mult || 1));
    ch.skillProf[skillId] = Math.round(v * 100) / 100;
    return v;
  }

  // ---------- behaviour telemetry (AS) ----------
  function addAS(ch, tag, ev, now, targetKey) {
    var t = T.tags[tag]; if (!t || !t.ev[ev] || walled(ch)) return 0;
    ch.as = ch.as || {}; ch.asLog = ch.asLog || {};
    // anti-abuse: repeated defence/dodge on the same target max 5 per 10 s
    if (targetKey && (tag === 'T01' || ev === 'iframeDodge' || ev === 'parry' || ev === 'justGuard')) {
      var k = tag + ev + targetKey, log = (ch.asLog[k] || []).filter(function (x) { return now - x < 10000; });
      if (log.length >= 5) { ch.asLog[k] = log; return 0; }
      log.push(now); ch.asLog[k] = log;
    }
    var pts = t.ev[ev];
    var rec = ch.as[tag] || (ch.as[tag] = { base: 0, byLv: {} });
    rec.base += pts;
    rec.byLv[ch.level] = (rec.byLv[ch.level] || 0) + pts;
    ch.asTotal = (ch.asTotal || 0) + pts;
    return pts;
  }
  function tagScore(ch, tag, sinceLv) {
    var rec = ch.as && ch.as[tag]; if (!rec) return 0;
    sinceLv = sinceLv || 1;
    var span = Math.max(1, ch.level - sinceLv), recentFrom = ch.level - span * 0.3, base = 0, recent = 0;
    for (var lv in rec.byLv) {
      lv = +lv; if (lv < sinceLv) continue;
      base += rec.byLv[lv];
      if (lv >= recentFrom) recent += rec.byLv[lv];
    }
    return base + 0.3 * recent; // recent 30% of levels weighted 1.3x
  }
  function rawAsSince(ch, lv) {
    var s = 0; Object.keys(T.tags).forEach(function (t) { var r = ch.as && ch.as[t]; if (r) for (var l in r.byLv) if (+l >= lv) s += r.byLv[l]; });
    return s;
  }
  function familyFit(ch, fam, sinceLv) {
    var w = T.familyTags[fam], s = 0;
    for (var tag in w) s += w[tag] * tagScore(ch, tag, sinceLv);
    var profs = T.familyProf[fam], avg = 0;
    profs.forEach(function (p) { avg += profLevel(ch, p); }); avg /= profs.length;
    var spent = ch.statSpent || {}, tot = 0, core = 0;
    for (var k in spent) tot += spent[k];
    T.familyStats[fam].forEach(function (st) { core += spent[st] || 0; });
    var share = tot ? core / tot : 0;
    return s * (1 + avg / 50) * (share >= 0.5 ? 1.25 : share >= 0.3 ? 1.10 : 1);
  }
  function maxCombatProf(ch) {
    var m = 0; ['sword', 'axe', 'spear', 'bow', 'staff', 'dagger', 'book', 'shield', 'unarmed', 'defense'].forEach(function (k) { m = Math.max(m, profLevel(ch, k)); });
    return m;
  }
  // second-class tag profile inferred from the cross-route table (who leads into my children)
  var branchTags = (function () {
    var m = {};
    for (var second in T.crossC) T.crossC[second].forEach(function (pair) {
      var third = jobById[pair[1]]; if (!third) return;
      (m[third.parent] = m[third.parent] || {});
      pair[0].forEach(function (t) { m[third.parent][t] = (m[third.parent][t] || 0) + 1; });
    });
    return m;
  })();

  // ---------- 3-choice evolution ----------
  function evolveReady(ch) {
    var job = ch.job ? jobById[ch.job] : null;
    if (!job) {
      var r1 = T.evolve[1];
      return ch.level >= r1.lv && (rawAsSince(ch, 1) >= r1.as || maxCombatProf(ch) >= r1.profAlt) ? 1 : 0;
    }
    if (job.kind !== 'combat') return 0;
    if (job.tier === 1) {
      var r2 = T.evolve[2];
      return ch.level >= r2.lv && profLevel(ch, 'job:' + job.id) >= r2.jobProf && rawAsSince(ch, ch.evoLv || 1) >= r2.as ? 2 : 0;
    }
    if (job.tier === 2) {
      var r3 = T.evolve[3];
      var mile = (ch.counters && ch.counters.boss_g3 || 0) >= 5 || realmsAtStage(ch, 2) >= 2 || maxCombatProf(ch) >= 60;
      return ch.level >= r3.lv && profLevel(ch, 'job:' + job.id) >= r3.jobProf && rawAsSince(ch, ch.evoLv || 1) >= r3.as && mile ? 3 : 0;
    }
    return 0;
  }
  function realmsAtStage(ch, st) {
    var realms = {};
    W.factions.forEach(function (f) { if (O.rep.stageOf(O.rep.fac(ch, f.id)) >= st) realms[f.realm] = 1; });
    return Object.keys(realms).length;
  }
  function offers(ch) {
    var stage = evolveReady(ch); if (!stage) return null;
    var job = ch.job ? jobById[ch.job] : null;
    if (stage === 1) {
      var fams = J.families.filter(function (f) { return f.kind === 'combat'; }).map(function (f) {
        return { fam: f.id, score: familyFit(ch, f.id, 1) };
      }).sort(function (a, b) { return b.score - a.score; }).slice(0, 3);
      return { stage: 1, choices: fams.map(function (x) { return J.jobs.find(function (j) { return j.family === x.fam && j.tier === 1; }).id; }) };
    }
    if (stage === 2) {
      var since = ch.evoLv || 1;
      var branches = job.children.map(function (id) {
        var tags = branchTags[id] || {}, s = 0;
        for (var t in tags) s += tags[t] * tagScore(ch, t, since);
        return { id: id, score: s };
      }).sort(function (a, b) { return b.score - a.score; });
      // hybrid mutation: cross-family behaviour >= 35% and stats met -> replaces the lowest slot
      var total = rawAsSince(ch, since) || 1;
      T.hybrid.filter(function (h) { return h.from === job.id; }).forEach(function (h) {
        var share = (function () { var r = ch.as && ch.as[h.tag], s = 0; if (r) for (var l in r.byLv) if (+l >= since) s += r.byLv[l]; return s; })() / total;
        var ok = share >= T.hybridShare && Object.keys(h.need).every(function (st) { return ch.stats[st] >= h.need[st] * T.statScale; }); // need is in spec units
        if (h.prof) ok = ok && profLevel(ch, h.prof[0]) >= h.prof[1];
        if (h.rep) ok = ok && O.rep.anyStage(ch) >= h.rep;
        if (ok && !branches.some(function (b) { return b.hybrid; })) branches[branches.length - 1] = { id: h.to, hybrid: true };
      });
      return { stage: 2, choices: branches.map(function (b) { return b.id; }), highlight: branches[0].id };
    }
    // stage 3: direct A + direct B + cross C (highest behaviour correlation)
    var a = job.children.filter(function (id) { return jobById[id].route === 'A'; })[0];
    var b = job.children.filter(function (id) { return jobById[id].route === 'B'; })[0];
    var best = null, bs = -1;
    (T.crossC[job.id] || []).forEach(function (pair) {
      var s = 0; pair[0].forEach(function (t) { s += tagScore(ch, t, ch.evoLv || 1); });
      if (s > bs) { bs = s; best = pair[1]; }
    });
    return { stage: 3, choices: [a, b, best].filter(Boolean) };
  }

  // C-plan inheritance: up to 2 prior-stage actives with skill proficiency >= 70%
  function inheritable(ch) {
    if (!ch.job) return [];
    return ['a1', 'a2', 'a3'].map(function (s) { return O.dragon.kit(ch) + '.' + s; }).concat(ch.inherited || []).filter(function (id) {
      return (ch.skillProf && ch.skillProf[id] || 0) >= T.inheritMin;
    });
  }

  // ---------- death penalty ----------
  function applyDeath(ch, opt) {
    opt = opt || {};
    var lost = { level: ch.level, or: ch.or, items: (ch.inv || []).length };
    var keepProf = opt.keepProf || {};
    ch.level = 1; ch.exp = 0; ch.points = 0;
    T.stats.forEach(function (s) { ch.stats[s] = T.statStart; });
    ch.statSpent = {}; ch.statTrained = {};
    if (!opt.keepCash) ch.or = 0;
    if (!opt.keepItems) { ch.inv = []; ch.equip = {}; }
    // every proficiency loses round(10% of its level) (Nomad Archive: exempt; Sage passive: academic exempt)
    for (var k in (ch.profs || {})) {
      if (opt.noProfLoss || keepProf[k]) continue;
      var p = profLevel(ch, k), np = p - Math.round(p * 0.1);
      ch.profs[k] = cum(np);
    }
    for (var sk in (ch.skillProf || {})) ch.skillProf[sk] = Math.round(ch.skillProf[sk] * T.deathSkillProfKeep * 100) / 100;
    ch.activesLost = true; ch.recovered = {};
    ch.deathCount = (ch.deathCount || 0) + 1;
    ch.freeReclass = true;
    return lost;
  }
  // early recovery of actives after death (v2.63 XVII §5.2)
  function recoveredActives(ch) {
    if (!ch.job) return [];
    var job = jobById[ch.job];
    if (!ch.activesLost) return ['a1', 'a2', 'a3'];
    var tier = job.kind === 'combat' ? job.tier : job.tier;
    var steps = T.earlyRecovery[Math.max(1, Math.min(3, tier))], out = [], inh = 0;
    steps.forEach(function (st) { if (ch.level >= st[0]) { out.push(st[1]); if (st[2]) inh = st[2]; } });
    if (out.length === 3) ch.activesLost = false;
    ch.inheritSlots = inh;
    return out;
  }

  // ---------- special job discovery phases ----------
  function familyOf(id) { var j = jobById[id]; return j && j.family; }
  function holds(ch, ids) {
    if (typeof ids === 'string' && ids.slice(-1) === '*') {
      var fam = ids.slice(0, -1);
      return !!(ch.job && familyOf(ch.job) === fam) || Object.keys(ch.unlocked || {}).some(function (j) { return familyOf(j) === fam; });
    }
    ids = [].concat(ids);
    return ids.some(function (id) { return ch.job === id || (ch.unlocked && ch.unlocked[id]) || (ch.jobHistory && ch.jobHistory.indexOf(id) >= 0); });
  }
  function npcRep(ch, name) {
    var list = npcByName[name] || []; var best = -10000;
    list.forEach(function (n) { best = Math.max(best, O.rep.npc(ch, n.id)); });
    return list.length ? best : 0;
  }
  function meets(v, need) { return need <= 3 && need >= -3 ? O.rep.stageOf(v) >= need : v >= need; }
  function evalCond(ch, c, ctx) {
    var k = c[0], cnt = ch.counters || {}, fl = ch.flags || {};
    switch (k) {
      case 'lv': return ch.level >= c[1];
      case 'stat': return (ch.stats[c[1]] || 0) >= c[2] * T.statScale; // unlock data is in spec units (0~100)
      case 'prof': return [].concat(c[1]).some(function (p) { return profLevel(ch, p) >= c[2]; });
      case 'cnt': return (cnt[c[1]] || 0) >= c[2];
      case 'req': return c[1].reduce(function (s, n) { return s + (cnt['req:' + n] || 0); }, 0) >= c[2];
      case 'rep': {
        var t = c[1], need = c[2];
        if (t.indexOf('npc:') === 0) return meets(npcRep(ch, t.slice(4)), need);
        if (t.indexOf('fac:') === 0) return meets(O.rep.fac(ch, t.slice(4)), need);
        if (t === 'any' || t === 'town') {
          var best = -10000; for (var f in (O.rep.ensure(ch).fac)) best = Math.max(best, ch.rep.fac[f]);
          return meets(best, need);
        }
        return false;
      }
      case 'raceRep': return ['merfolk', 'skyfolk', 'dwarf', 'spirit'].filter(function (r) { return O.rep.stageOf(O.rep.raceBest(ch, r)) >= c[2]; }).length >= c[1];
      case 'academicRealms': {
        var realms = {};
        W.npcs.forEach(function (n) { if (/연구|학술|학자|스콜라|현자/.test(n.type + n.name + n.title) && O.rep.stageOf(O.rep.npc(ch, n.id)) >= c[2]) realms[subById[n.sub].realm] = 1; });
        return Object.keys(realms).length >= c[1];
      }
      case 'craftBasics': return ['smithing', 'alchemy', 'jewelcraft', 'tanning', 'woodwork', 'cooking', 'tinkering', 'tailoring'].filter(function (p) { return profLevel(ch, p) >= c[2]; }).length >= c[1];
      case 'flag': return !!fl[c[1]];
      case 'job': return holds(ch, c[1]);
      case 'jobProf': return [].concat(c[1]).some(function (j) { return profLevel(ch, 'job:' + j) >= c[2]; });
      case 'visit': { var s = subByName[c[1]]; return !!(s && ch.visited && ch.visited[s.id]); }
      case 'realms': { var rs = {}; for (var v in (ch.visited || {})) if (subById[v]) rs[subById[v].realm] = 1; return Object.keys(rs).length >= c[1]; }
      case 'regions': { var rg = {}; for (var v2 in (ch.visited || {})) rg[v2.split('_')[0]] = 1; return Object.keys(rg).length >= c[1]; }
      case 'allSubs': return W.subregions.every(function (s) { return s.kind === 'prison' || ch.visited && ch.visited[s.id]; });
      case 'allSafe': return W.subregions.filter(function (s) { return s.kind === 'safe'; }).every(function (s) { return ch.visited && ch.visited[s.id]; });
      case 'safePct': { var safe = W.subregions.filter(function (s) { return s.kind === 'safe'; }); return safe.filter(function (s) { return ch.visited && ch.visited[s.id]; }).length / safe.length >= c[1]; }
      case 'bank': return (ch.bank || 0) >= c[1];
      case 'or': return (ch.or || 0) >= c[1];
      case 'assets': return assets(ch) >= c[1];
      case 'tradeVol': return (cnt.trade_volume || 0) >= c[1];
      case 'item': return countItem(ch, c[1]) >= c[2];
      case 'any': return c[1].some(function (x) { return evalCond(ch, x, ctx); });
      case 'all': return c[1].every(function (x) { return evalCond(ch, x, ctx); });
      case 'repMin': return O.rep.minValue(ch) <= c[1];
      case 'noHouse': return !ch.house;
      case 'house': return !!ch.house;
      case 'inn': return (ch.innStreak || 0) >= c[1];
      case 'popRank': return ctx && ctx.popRank ? ctx.popRank(ch) <= c[1] : false;
      case 'time': return ctx && ctx.clock ? ctx.clock.phase === c[1] : false;
    }
    return false;
  }
  function countItem(ch, id) {
    var n = (ch.collect && ch.collect[id]) || 0;
    (ch.inv || []).forEach(function (it) { if (it.id === id) n += it.n || 1; });
    return n;
  }
  function assets(ch) { return (ch.or || 0) + (ch.bank || 0) + (ch.house ? T.econ.housePrice : 0) + (ch.counters && ch.counters.peak_assets_bonus || 0); }
  function phaseOf(ch, jobId, ctx) {
    var u = O.DATA.unlocks[jobId]; if (!u) return 0;
    if (ch.unlocked && ch.unlocked[jobId]) return 3;
    var all = function (list) { return list && list.every(function (c) { return evalCond(ch, c, ctx); }); };
    if (all(u.p3)) return 3;
    if (all(u.p2)) return 2;
    if (!u.hidden && all(u.p1)) return 1;
    return 0;
  }
  // progress 0..1 of a phase condition list (for the journal)
  function phaseProgress(ch, list, ctx) {
    if (!list || !list.length) return 0;
    return list.filter(function (c) { return evalCond(ch, c, ctx); }).length / list.length;
  }
  function mpGroupFor(ch) { return O.stats.mpGroup(ch.job ? jobById[ch.job] : null); }

  return { walled: walled, addExp: addExp, allocStat: allocStat, cum: cum, profLevel: profLevel, profProgress: profProgress, addProf: addProf,
    addSkillProf: addSkillProf, addAS: addAS, tagScore: tagScore, familyFit: familyFit, evolveReady: evolveReady, offers: offers,
    inheritable: inheritable, applyDeath: applyDeath, recoveredActives: recoveredActives, evalCond: evalCond, phaseOf: phaseOf,
    phaseProgress: phaseProgress, countItem: countItem, assets: assets, holds: holds, mpGroupFor: mpGroupFor, rawAsSince: rawAsSince,
    maxCombatProf: maxCombatProf, realmsAtStage: realmsAtStage, npcByName: npcByName, subByName: subByName, jobById: jobById };
})();
