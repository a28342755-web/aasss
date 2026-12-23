// Character -> combat stat sheet (used by the sim avatar and the stat window). Applies v2.64 derived coefficients,
// XVII attack formula, shield R/guard bonus, passives without conditions, food/elixir buffs and resistances.
var O = globalThis.O || (globalThis.O = {});

O.derive = (function () {
  var T = O.DATA.T, SP = O.skillparse;
  var skillById = O.util.byId(O.DATA.skills), jobById = O.util.byId(O.DATA.jobs.jobs);
  // only-one forms behave like a base weapon type
  var OO_TYPE = { ceres_scythe: 'axe', goliath_hammer: 'axe', solarium_sundial: 'staff', wreck_anchor: 'axe', golden_abacus: 'book', red_hwatu: 'dagger',
    prism_fork: 'staff', pixel_cutter: 'sword', aeolus_vane: 'spear', iris_brush: 'staff', metatron_quill: 'book', seraphim_baton: 'book',
    siren_conch: 'book', morpheus_net: 'spear', abyss_gauge: 'unarmed', atlantis_key: 'axe' };
  var RANGED = { bow: 1, staff: 1, book: 1 };

  function wtypeOf(item) { if (!item) return 'unarmed'; if (item.onlyOne) return OO_TYPE[item.onlyOne]; return item.wtype; }
  // passives currently active for the character (current job's p1/p2 are kept even after death)
  function passiveSkills(ch) {
    if (!ch.job) return [];
    return [].concat.apply([], O.dragon.kits(ch).map(function (k) { return [skillById[k + '.p1'], skillById[k + '.p2']]; })).filter(Boolean);
  }
  function activeSkills(ch) {
    if (!ch.job) return [];
    var rec = O.prog.recoveredActives(ch);
    var list = rec.map(function (s) { return O.dragon.kit(ch) + '.' + s; });
    var inh = (ch.inherited || []).slice(0, ch.activesLost ? ch.inheritSlots || 0 : 2);
    var copy = ch.copied && ch.copied.until > Date.now() ? [ch.copied.id] : []; // 메타트론의 깃펜: 60초 임시 필사
    return list.concat(inh, copy).filter(function (id, i, a) { return skillById[id] && a.indexOf(id) === i; });
  }

  function sheet(ch, extra) {
    extra = extra || {};
    var job = ch.job ? jobById[ch.job] : null;
    var E = O.stats.effStats(ch.stats, { rawLUK: ch.equip && ch.equip.weapon && ch.equip.weapon.onlyOne === 'red_hwatu' && ch.job === 'gambler' });
    var weapon = ch.equip && ch.equip.weapon || null;
    var off = ch.equip && ch.equip.offhand || null;
    var wtype = wtypeOf(weapon);
    var shieldItem = off && off.wtype === 'shield' ? off : (weapon && weapon.wtype === 'shield' ? weapon : null);
    var mods = {}, specials = {};
    function add(k, v) { mods[k] = (mods[k] || 0) + v; }
    // passive modifiers without conditions/triggers
    var passives = passiveSkills(ch).map(function (s) { return { id: s.id, fx: SP.get(s), text: s.name + ' ' + s.detail }; });
    passives.forEach(function (p) {
      var fx = p.fx;
      if ((fx.cond && fx.cond.length) || fx.trigger) return;
      fx.mods.forEach(function (m) { if (m.v != null && !m.dur) add(m.key, m.v); });
    });
    // consumable / guardian / party buffs carried on the character
    (ch.buffs || []).forEach(function (b) { if (!b.until || b.until > Date.now()) add(b.key, b.v); });
    (extra.mods || []).forEach(function (b) { add(b.key, b.v); });
    var L = ch.level;
    var group = O.stats.mpGroup(job);
    var Pdef = O.prog.profLevel(ch, 'defense');
    var Pw = O.prog.profLevel(ch, wtype === 'unarmed' ? 'unarmed' : wtype);
    var shieldR = 0, guardBonus = 0;
    if (shieldItem) {
      shieldR = T.shieldR[shieldItem.grade || 1] * O.stats.durMult(shieldItem);
      guardBonus = T.shieldGuard[shieldItem.grade || 1];
    }
    var art = ch.equip ? [ch.equip.art1, ch.equip.art2, ch.equip.art3].filter(Boolean) : [];
    var flat = 0, hpFlat = 0;
    art.forEach(function (a) { flat += a.flat || 0; hpFlat += a.hp || 0; (a.mods || []).forEach(function (m) { add(m.key, m.v); }); });
    var fashion = ch.equip && ch.equip.fashion; // cosmetic only (no defence), may carry social bonuses
    if (fashion && fashion.social) add('rep', fashion.social);
    var sharpened = weapon && weapon.dur > weapon.maxDur;
    var mBuff = 1 + (mods.dmgDealt || 0) / 100;
    var A = O.stats.attack({ weapon: weapon && weapon.onlyOne === 'abyss_gauge' ? null : weapon, E: E, profWeapon: Pw, flat: flat, buff: mBuff, or: ch.or,
      profUnarmed: O.prog.profLevel(ch, 'unarmed'), level: L, shieldMaster: ch.job === 'shield_master', sharpened: sharpened, resonance: extra.resonance });
    if (weapon && weapon.onlyOne === 'abyss_gauge') A *= 1 + Math.min(0.45, (extra.envStrength || 0) * 0.15); // +15% per active pressure/heat/cold level
    var wt = T.weapons[wtype] || { range: 1.4, hitTime: 0.65, type: 'phys' };
    var maxHP = Math.round(O.stats.maxHP(L, E, hpFlat) * (1 + (mods.hpMax || 0) / 100));
    var maxMP = Math.round(O.stats.maxMP(L, E, group) * (1 + (mods.mpMax || 0) / 100));
    var maxEND = Math.round(O.stats.maxEND(E) * (1 + (mods.endMax || 0) / 100));
    var R = O.stats.playerR(shieldR, E, Pdef) * (1 + (mods.Rpct || 0) / 100);
    var d = O.stats.derived(E);
    var resist = { cold: 0, heat: 0, poison: 0, pressure: 0, dark: 0, storm: 0, all: (mods.envRes || 0) / 100 };
    (ch.resists || []).forEach(function (r) { if (!r.until || r.until > Date.now()) resist[r.type] = (resist[r.type] || 0) + r.v; });
    if (ch.job === 'firefighter') resist.heat += 0.6;
    if (ch.job === 'alchemist') resist.poison += 0.45;
    if (ch.job === 'echo_locator') resist.dark = 1;
    if (ch.job === 'survivalist' || ch.job === 'pathfinder') { resist.heat += 0.5; resist.cold += 0.5; }
    if (ch.job === O.dragon.JOB && O.dragon.kits(ch).length === 2) { resist.pressure += 0.5; resist.storm += 0.5; } // its wings; the third stage's 70 % against everything takes their place
    if (ch.guardianPower === 'abyss') resist.pressure = 1;
    var st = {
      level: L, E: E, wtype: wtype, aType: weapon && weapon.onlyOne ? (RANGED[wtype] ? 'magic' : 'phys') : wt.type, range: wt.range, hitTime: wt.hitTime,
      ranged: !!RANGED[wtype], cancelAt: wt.cancelAt || 0, A: A, R: R, maxHP: maxHP, maxMP: maxMP, maxEND: maxEND,
      crit: T.baseCrit + d.crit + (wt.critBonus || 0) + (mods.crit || 0) / 100, critDmg: T.baseCritDmg + d.critDmg + (mods.critDmg || 0) / 100,
      evade: d.evade + (mods.evade || 0) / 100, acc: d.accuracy + (mods.acc || 0) / 100, atkSpd: d.atkSpd + (mods.atkSpd || 0) / 100,
      moveSpd: 1 + d.moveSpd + (mods.moveSpd || 0) / 100, airSpd: (mods.airSpd || 0) / 100, castSpd: d.castSpd, castMod: (wt.castMod || 0) + (mods.cast || 0) / 100,
      cdMod: (wt.cdMod || 0) + (mods.cd || 0) / 100, endCostMul: 1 + (mods.endCost || 0) / 100, mpCostMul: 1 + (mods.mpCost || 0) / 100,
      statusRes: d.statusResist + (mods.statusRes || 0) / 100, healEff: d.healEff + (mods.heal || 0) / 100 + (wt.supportMod || 0), healRecv: mods.healRecv || 0,
      stagger: d.stagger, comboDmg: d.comboDmg, comboMult: (mods.comboMult || 0) / 100, pen: mods.pen || 0, skillS: mods.skillS || 0, aoe: mods.aoe || 0,
      pierceN: mods.pierceN || 0, iframe: mods.iframe || 0, dmgTaken: mods.dmgTaken || 0, kbRes: mods.kbRes || 0, guardBonus: guardBonus,
      hasShield: !!shieldItem, aggroMul: (shieldItem && job && /knight|guardian|ironwall|bulwark|paladin|constable/.test(job.family + ' ' + job.id) ? T.aggro.tank : 1),
      endRegenIn: O.stats.endRegen(E, true), endRegenOut: O.stats.endRegen(E, false), mpRegenIn: O.stats.mpRegen(E, true), mpRegenOut: O.stats.mpRegen(E, false),
      resist: resist, lifesteal: 0, backCrit: ch.job === 'phantom', drop: d.drop + (mods.drop || 0) / 100, mods: mods,
      life: { yield: mods.yield || 0, rare: mods.rare || 0, craftSucc: (mods.craftSucc || 0) / 100, craftGreat: (mods.craftGreat || 0) / 100 + d.craftGreat,
        matLoss: mods.matLoss || 0, sell: mods.sell || 0, buy: mods.buy || 0, fee: mods.fee || 0, repair: mods.repair || 0, travel: mods.travel || 0,
        exp: mods.exp || 0, prof: mods.prof || 0, rep: mods.rep || 0 }
    };
    st.passives = passives;
    st.oo = weapon && weapon.onlyOne || null; st.ooSealed = !!(weapon && weapon.sealed);
    st.attackText = { sword: '베기', axe: '도끼 강타', spear: '찌르기', dagger: '베기', shield: '방패 강타', unarmed: '맨손 연타' }[wtype] || '';
    return st;
  }
  return { sheet: sheet, wtypeOf: wtypeOf, passiveSkills: passiveSkills, activeSkills: activeSkills };
})();
