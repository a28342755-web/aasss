// Stat & combat formulas (v2.61 V/VI, v2.63 XVII §4, v2.64 §1~3).
var O = globalThis.O || (globalThis.O = {});

O.stats = (function () {
  var T = O.DATA.T;

  // E_stat: diminishing brackets 1~20 100%, ~40 85%, ~60 70%, ~80 55%, ~100 40% -> max 70.0, read on raw / statScale (raw 200 = 20)
  function eff(v) {
    v = Math.max(0, Math.min(T.statCap, v || 0)) / T.statScale;
    var e = 0, prev = 0;
    for (var i = 0; i < T.diminish.length; i++) {
      var hi = T.diminish[i][0], k = T.diminish[i][1];
      if (v <= prev) break;
      e += (Math.min(v, hi) - prev) * k;
      prev = hi;
    }
    return e;
  }
  // gamblers' hwatu ignores LUK diminishing (VI only-one)
  function effStats(base, opt) {
    var out = {};
    T.stats.forEach(function (s) {
      out[s] = (opt && opt.rawLUK && s === 'LUK') ? Math.min(100, (base[s] || 0) / T.statScale) : eff(base[s]);
    });
    return out;
  }

  function mpGroup(job) {
    if (!job) return 'physical';
    if (job.mp) return job.mp;
    var fam = O.DATA.jobs.families.find(function (f) { return f.id === job.family; });
    return fam ? fam.mp : 'physical';
  }

  // v2.64 ②~④ resource formulas
  function maxHP(L, E, bonus) { return Math.round((350 + 13 * (L - 1)) * (1 + E.VIT / 100 * 1.2) + (bonus || 0)); }
  function playerR(shieldR, E, Pdef) { return shieldR + E.VIT * 1.5 + E.WIL * 0.5 + Pdef * 1.15; }
  function maxEND(E, bonus) { return Math.round(100 + E.END * 1.5 + (bonus || 0)); }
  function maxMP(L, E, group, bonus) { return Math.round(50 + T.mpGrowth[group] * (L - 1) + E.INT * 4 + E.WIL * 2 + (bonus || 0)); }
  function hpRegen(inCombat, resting) { return resting ? 0.05 : inCombat ? 0.002 : 0.015; } // fraction of max per second
  function endRegen(E, inCombat) { return (inCombat ? 4.0 : 10.0) * (1 + E.END * 0.015); }
  function mpRegen(E, inCombat) { return (inCombat ? 2.0 : 6.0) * (1 + E.WIL * 0.02); }

  // v2.64 §3 derived coefficients (per effective point)
  function derived(E) {
    return {
      stagger: E.STR * 0.003, evade: E.AGI * 0.0035, moveSpd: E.AGI * 0.003, atkSpd: E.AGI * 0.003,
      accuracy: E.DEX * 0.004, castSpd: E.DEX * 0.0025, craftGreat: E.DEX * 0.0002,
      hpPct: E.VIT * 0.012, endRegenPct: E.END * 0.015, envFatigue: -E.END * 0.003,
      comboDmg: E.INT * 0.002, statusResist: E.WIL * 0.004, healEff: E.WIL * 0.003, mpRegenPct: E.WIL * 0.02,
      critDmg: E.SEN * 0.004, detect: E.SEN * 0.005, crit: E.LUK * 0.0045, drop: E.LUK * 0.0035
    };
  }

  // unarmed auto-converted attack with level soft caps (XVII §5.2)
  function unarmedAtk(P, L) {
    var u = T.unarmed, w = u.base + u.k * Math.pow(Math.max(0, P), u.pow), cap = 960;
    for (var i = 0; i < u.caps.length; i++) if (L <= u.caps[i][0]) { cap = u.caps[i][1]; break; }
    return Math.min(w, cap);
  }

  // weapon base attack W_base for an item instance
  function weaponBase(item, ctx) {
    if (!item) return unarmedAtk(ctx.profUnarmed || 0, ctx.level || 1);
    var wt = T.weapons[item.wtype];
    var base = wt.atk[item.grade - 1];
    if (item.wtype === 'shield' && ctx.shieldMaster) base = base / 0.60 * T.shieldMasterMult;
    return base;
  }

  // an only-one artifact's own attack (it is worn beside the weapon; the abyss gauge has none, it lifts bare hands: derive.js)
  function onlyOneBase(item, ctx) {
    var oo = O.DATA.T.onlyOne.find(function (x) { return x.id === item.onlyOne; }), w = oo.atk;
    if (oo.id === 'golden_abacus') w += Math.min(800, (ctx.or || 0) / 10);
    if (item.sealed) w *= T.onlyOneSealed;
    if (ctx.resonance && !oo.unarmed && oo.id !== 'seraphim_baton') w = Math.max(w, T.onlyOneResonance);
    return w;
  }

  // E_stat weighted by weapon main/sub ratio
  function weaponStat(E, item) {
    var main = item && item.wtype ? T.weapons[item.wtype].main : { STR: 0.6, AGI: 0.4 };
    var s = 0;
    for (var k in main) s += (E[k] || 0) * main[k];
    return s;
  }

  // durability band multiplier (v2.64 §2)
  function durMult(item) {
    if (!item || !item.maxDur) return 1;
    var p = item.dur / item.maxDur;
    if (p > 1.0) return 1.08;
    if (p > 0.20) return 1;
    if (p > 0) return 0.8;
    return 0.2;
  }

  // XVII §4: A = (W_base*M_craft + B_flat) * (1 + E/100*1.5 + P/100*0.8) * M_buff
  // with an only-one on, W_base is the higher of the weapon's and the artifact's: never both
  function attack(ctx) {
    var item = ctx.weapon;
    var mc = 1 + (item && item.great ? T.craftMult.great : 0) + (ctx.sharpened ? T.craftMult.sharpen : 0) + (item && item.soul ? T.craftMult.soul : 0);
    var Bf = T.bFlatBase + (ctx.flat || 0);
    var Es = weaponStat(ctx.E, item);
    var P = ctx.profWeapon || 0;
    var k = (1 + Es / 100 * 1.5 + P / 100 * 0.8) * (ctx.buff || 1);
    var A = (weaponBase(item, ctx) * mc + Bf) * k * durMult(item);
    return ctx.oo ? Math.max(A, (onlyOneBase(ctx.oo, ctx) + Bf) * k) : A;
  }

  // VI: D = A * S * 1000/(1000 + 10R)
  function damage(A, S, R) { return A * S * (1000 / (1000 + 10 * Math.max(0, R))); }
  function reduction(R) { return 1 - 1000 / (1000 + 10 * Math.max(0, R)); }

  // XVI combo: D = A_det * S_combo * (1 + syn + chain) * 1000/(1000 + 10R(1-ignore))
  function comboDamage(A, S, syn, chain, R, ignore) {
    return A * S * (1 + syn + chain) * (1000 / (1000 + 10 * Math.max(0, R) * (1 - ignore)));
  }

  function expToNext(L) { return Math.round(100 * Math.pow(L, 1.81)); }
  function profExpToNext(p) { return 50 * Math.pow(p + 1, 2); } // EXP to go p -> p+1

  return { eff: eff, effStats: effStats, mpGroup: mpGroup, maxHP: maxHP, playerR: playerR, maxEND: maxEND, maxMP: maxMP,
    hpRegen: hpRegen, endRegen: endRegen, mpRegen: mpRegen, derived: derived, unarmedAtk: unarmedAtk, weaponBase: weaponBase,
    weaponStat: weaponStat, durMult: durMult, attack: attack, damage: damage, reduction: reduction, comboDamage: comboDamage,
    expToNext: expToNext, profExpToNext: profExpToNext };
})();
