// Economy & life rules: crafting odds (v2.64), durability/repair, life EXP (v2.63 XVI), trade EXP, combat EXP, gold sinks (VII).
var O = globalThis.O || (globalThis.O = {});

O.econ = (function () {
  var T = O.DATA.T;

  // craft success/great (v2.64 §1): succ = min(98%, base + max(0,P-Preq)*0.4% + E_DEX*0.15% + B_job); great = min(15%, 3% + E_DEX*0.02% + B_great)
  function craftOdds(grade, profLv, eDEX, bJob, bGreat) {
    var c = T.craft;
    var succ = Math.min(c.maxSucc, c.base[grade] + Math.max(0, profLv - c.req[grade]) * 0.004 + eDEX * 0.0015 + (bJob || 0));
    var great = Math.min(c.maxGreat, c.great + eDEX * 0.0002 + (bGreat || 0));
    return { succ: Math.max(0, succ), great: great };
  }
  function craftRoll(odds, r) {
    var x = r();
    if (x >= odds.succ) return 'fail';
    return r() < odds.great ? 'great' : 'success';
  }
  function craftEnd(grade, pro) { return (pro ? T.craft.endPro : T.craft.end)[grade]; }

  // durability (v2.64 §2)
  function maxDur(grade) { return T.durability.max[grade] || 100; }
  function repairCost(item) {
    if (!item || item.onlyOne || !item.maxDur) return 0;
    var rg = T.durability.repair[item.grade || 1];
    var missing = Math.max(0, item.maxDur - Math.min(item.dur, item.maxDur)) / item.maxDur;
    return missing > 0 ? Math.max(rg[0], Math.round(rg[1] * missing)) : 0; // "100% 수리 기준 비용" scaled by missing durability
  }
  function wear(item, kind) {
    if (!item || item.onlyOne || !item.maxDur) return false;
    item.wearCount = (item.wearCount || 0) + 1;
    var need = (kind === 'guard' ? T.durability.shieldGuards : T.durability.weaponHits)[item.grade || 1];
    if (item.wearCount >= need) { item.wearCount = 0; if (item.dur > 0) { item.dur = Math.max(0, item.dur - 1); return true; } }
    return false;
  }

  // D_dim (v2.63 XVI §1②)
  function dDim(level, grade) {
    for (var i = 0; i < T.dDim.length; i++) if (level <= T.dDim[i][0]) return T.dDim[i][grade];
    return 0;
  }
  // M_prof re-growth after death: 1 + max(0, (prof*10 - L)/200), max 3.0
  function mProf(profLv, level) { return Math.min(3, 1 + Math.max(0, (profLv * 10 - level) / 200)); }
  function riskOf(sub, clock) {
    if (!sub || sub.kind === 'safe') return T.lifeRisk.safe;
    if (sub.depth >= 3 && (sub.grade >= 5 || (clock && clock.voidNight && clock.voidNight.active))) return T.lifeRisk.deepest;
    if (sub.depth >= 3 || (sub.env && sub.env.length && sub.grade >= 3)) return T.lifeRisk.harsh;
    if ((sub.grade || 1) >= 2 || (clock && clock.isNight)) return T.lifeRisk.g2;
    return T.lifeRisk.g1;
  }
  // EXP_life = B_act × M_tier × M_risk × M_qual × M_prof × D_dim
  function lifeExp(o) {
    var g = Math.max(1, Math.min(5, o.grade || 1));
    return Math.round(o.base * (o.pro ? 2.5 : 1) * T.lifeTier[g] * (o.risk || 1) * (T.lifeQual[o.qual || 'success']) *
      mProf(o.profLv || 0, o.level) * dDim(o.level, g) * (o.remote ? 0.6 : 1));
  }
  // EXP_trade = k_job × sqrt(ΔOr_net) × M_risk × D_dim
  function tradeExp(job, net, risk, level, grade, bonus) {
    var k = T.tradeK[job] || 0; if (!k || net <= 0) return 0;
    return Math.round(k * Math.sqrt(net) * (risk || 1) * dDim(level, grade || 2) * (bonus || 1));
  }
  // EXP_combat = B_mob × M_depth × M_type × M_party × M_prof
  function combatExp(grade, depth, night, partySize, profLv, level, support) {
    var mg = T.monsterGrades[grade];
    var share = T.partyShare[Math.max(1, Math.min(8, partySize || 1))];
    return Math.round(mg.exp * T.depth[depth || 2].exp * (night ? T.nightTypeExp : 1) * share * (support ? T.supportShare : 1) * mProf(profLv || 0, level));
  }
  function monsterOr(grade, r) { var o = T.monsterGrades[grade].or; return Math.floor(o[0] + r() * (o[1] - o[0] + 1)); }
  function auctionFee(stability) { var f = T.econ.auctionFee; return f[0] + (f[1] - f[0]) * (stability == null ? 0.5 : stability); }
  // inter-realm trade return (VIII: 170~230%), fixed per realm and real hour so the golden abacus can forecast it
  function tradeRate(realm, hour) { var r = T.econ.tradeReturn; return r[0] + (O.util.hash(realm + ':' + hour) % 1000) / 1000 * (r[1] - r[0]); }
  return { tradeRate: tradeRate, craftOdds: craftOdds, craftRoll: craftRoll, craftEnd: craftEnd, maxDur: maxDur, repairCost: repairCost, wear: wear,
    dDim: dDim, mProf: mProf, riskOf: riskOf, lifeExp: lifeExp, tradeExp: tradeExp, combatExp: combatExp, monsterOr: monsterOr,
    auctionFee: auctionFee };
})();
