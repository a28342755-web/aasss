// Reputation (v2.61 III): -10,000 ~ +10,000, 7 stages, zero-sum rival rule, per-character memory.
var O = globalThis.O || (globalThis.O = {});

O.rep = (function () {
  var T = O.DATA.T, W = O.DATA.world;
  var facById = O.util.byId(W.factions), npcById = O.util.byId(W.npcs);

  function stageOf(v) {
    for (var i = 0; i < T.repStages.length; i++) {
      var s = T.repStages[i];
      if (v >= s.min && v <= s.max) return s.stage;
    }
    return v > 0 ? 3 : -3;
  }
  function stageInfo(st) { return T.repStages.find(function (s) { return s.stage === st; }); }
  function clamp(v) { return Math.max(-10000, Math.min(10000, v)); }
  function ensure(ch) { ch.rep = ch.rep || { fac: {}, npc: {} }; return ch.rep; }
  function fac(ch, id) { return ensure(ch).fac[id] || 0; }
  function npc(ch, id) { return ensure(ch).npc[id] || 0; }

  // apply a change; returns list of {target, delta, stageChange}
  function change(ch, target, delta, opt) {
    opt = opt || {};
    var r = ensure(ch), out = [];
    var mult = (opt.mult || 1);
    function bump(kind, id, d) {
      var book = kind === 'fac' ? r.fac : r.npc;
      var before = book[id] || 0, after = clamp(before + d);
      if (opt.fixStage === -3) after = Math.min(after, -5001);
      book[id] = after;
      out.push({ kind: kind, id: id, delta: after - before, from: stageOf(before), to: stageOf(after) });
    }
    if (target.npc) {
      bump('npc', target.npc, delta * mult);
      var n = npcById[target.npc];
      if (n && !target.noFaction) target = { fac: n.faction, fromNpc: true };
      else return out;
      delta = delta * 0.5;
    }
    if (target.fac) {
      bump('fac', target.fac, delta * mult);
      var f = facById[target.fac];
      // [제로섬 법칙] rival loses exactly half (Linguist halves this penalty)
      if (delta > 0 && f && f.rival && !opt.noZeroSum) bump('fac', f.rival, -delta * mult / 2 * (opt.zeroSumMult || 1));
    }
    return out;
  }

  // shop price multiplier for buying from an NPC (null = refuses)
  function buyMult(ch, npcId) {
    var n = npcById[npcId];
    var v = Math.min(npc(ch, npcId) || 0, n ? fac(ch, n.faction) : 0);
    var best = Math.max(npc(ch, npcId) || 0, n ? fac(ch, n.faction) : 0);
    var st = stageOf(v < -499 ? v : best);
    var info = stageInfo(st);
    if (info.price === null) return null;
    return 1 + info.price;
  }
  function wantedIn(ch, facId) { return stageOf(fac(ch, facId)) <= -3; }
  function anyStage(ch) { var r = ensure(ch), best = -3; for (var k in r.fac) best = Math.max(best, stageOf(r.fac[k])); return best; }
  var LAWLESS = { outlaw: 1, black_market: 1, poachers: 1, sky_exiles: 1, apeiron: 1 }; // what these think of someone is no crime
  function guilt(ch) { var r = ensure(ch), m = 0; for (var k in r.fac) if (!LAWLESS[k]) m = Math.min(m, r.fac[k]); return m; }
  function minValue(ch) { var r = ensure(ch), m = 0; for (var k in r.fac) m = Math.min(m, r.fac[k]); return m; }
  function raceBest(ch, race) {
    var best = -10000;
    W.npcs.forEach(function (n) { if (n.race === race && !n.jail) best = Math.max(best, npc(ch, n.id), fac(ch, n.faction)); });
    return best;
  }
  return { stageOf: stageOf, stageInfo: stageInfo, change: change, fac: fac, npc: npc, buyMult: buyMult, wantedIn: wantedIn,
    anyStage: anyStage, minValue: minValue, guilt: guilt, LAWLESS: LAWLESS, raceBest: raceBest, ensure: ensure };
})();

// Environment penalties (v2.64 §3) with season escalation and resist.
O.env = (function () {
  var E = O.DATA.T.env;
  // returns [{type, level, mult, fx}] active for a sub-region at time c
  function active(sub, c, opt) {
    opt = opt || {};
    var out = [];
    (sub.env || []).forEach(function (e) {
      var type = e[0], lvl = e[1], on = true, base = type;
      if (type === 'heat_day') { base = 'heat'; on = c.phase === 'day'; if (!on && c.phase === 'night') { base = 'cold'; on = true; } }
      if (type === 'heat_lava') { base = 'heat'; }
      if (type === 'poison_fog_night') { base = 'poison'; on = c.phase === 'night' || c.phase === 'dawn'; }
      if (type === 'poison_fog') { base = 'poison'; if (c.phase === 'night' || c.phase === 'dawn') lvl = Math.min(2, lvl + 1); }
      if (type === 'dark_cycle') { base = 'dark'; on = c.phase === 'night' || (c.phase === 'dusk' && c.phaseProgress > 0.5); }
      if (type === 'storm_night') { base = 'storm'; on = c.phase === 'night' || c.season === 'summer'; }
      if (type === 'cold_winter') { base = 'cold'; on = c.season === 'winter'; }
      if (base === 'pressure' && O.regionTime && O.regionTime.tideRelief(sub, c)) { lvl -= 1; on = lvl > 0; } // 조류 전환기 수압 완화
      if (!on) return;
      var mult = 1;
      // summer (heat/storm) and winter (cold) escalate L1->L2; L2 areas get x1.25 (v2.64)
      var seasonal = (c.season === 'summer' && (base === 'heat' || base === 'storm')) || (c.season === 'winter' && base === 'cold') ||
        (base === 'pressure' && sub.realm === 'thalassia' && (c.season === 'autumn' || c.season === 'winter'));
      if (seasonal) { if (lvl === 1) lvl = 2; else mult = 1.25; }
      // Glacion's winter cold spreads to adjacent regions handled by caller via sub.env
      out.push({ type: base, level: lvl, mult: mult, lava: type === 'heat_lava', fx: E[base]['L' + lvl], name: E[base].name });
    });
    // generic night darkness on surface fields
    if (!opt.noNightDark && c.phase === 'night' && sub.realm !== 'katabra' && sub.kind !== 'safe' && sub.kind !== 'prison' && !out.some(function (o) { return o.type === 'dark'; }))
      out.push({ type: 'dark', level: 1, mult: 1, fx: E.dark.L1, name: E.dark.name, night: true });
    return out;
  }
  // collapse to numeric effects after resistances {cold:0.35,...,all:0.2}
  function effects(list, resist) {
    resist = resist || {};
    var fx = { move: 0, atkSpd: 0, endDrain: 0, hpDrain: 0, endRegen: 0, vision: 0, heal: 0, physAtk: 0, jump: 0, rangedAcc: 0, gust: 0, fall: 0 };
    list.forEach(function (p) {
      var r = Math.min(1, (resist[p.type] || 0) + (resist.all || 0));
      var k = (1 - r) * p.mult;
      for (var key in p.fx) {
        var v = p.fx[key];
        if (key === 'vision') { var vis = r >= 1 ? 0 : v / Math.max(0.2, 1 - r * 0.8); fx.vision = fx.vision ? Math.min(fx.vision, vis) : vis; continue; }
        if (key === 'hpDrainLava') { if (p.lava) fx.hpDrain += v * k; continue; }
        if (key === 'gust') { fx.gust = Math.max(fx.gust, v * (1 - r)); continue; }
        fx[key] += v * k;
      }
    });
    return fx;
  }
  // Erdeon spring showers, derived from the world clock so the server's combo bonus and the renderer's rain agree
  function raining(sub, c) { return !!(c && c.season === 'spring' && sub.realm === 'erdeon' && !/desert|volcano|snow/.test(sub.theme) && Math.floor(c.ms / 2400000) % 3 === 0); } // 40 real minutes of every 2 hours
  return { active: active, effects: effects, raining: raining };
})();
