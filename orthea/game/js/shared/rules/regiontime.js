// XIV §3 / §5 / §6: the four realms share the 90-minute server clock but each reads it differently.
// Erdeon: night ruins & catacombs turn hostile, Sylvania's spirit lights reveal herbs and a fairy guide, autumn harvest.
// Katabra: glow (day) mining, awakening (dawn) fossil glints, silence (night) undead/chaos 4~7F + busy black market,
//          crust-active seasons (summer/winter) speed rare ore regrowth but bring rockfalls.
// Aerion: tailwind (day) eases jumps, sunset currents (dawn/dusk) favour painters, star season (night) boosts mage/cleric MP.
// Thalassia: daylight (day) pearls & relics, tide turn (dawn/dusk) relieves pressure, glow (night) coral + wider predators,
//            warm current (spring/summer) coral & kelp, cold current (autumn/winter) Ignis vents.
// Winter freezes rivers and lakes (Chrysos riverside, Crystallis ice lake, Kryos glacier): hidden zones open.
var O = globalThis.O || (globalThis.O = {});

O.regionTime = (function () {
  var jobById = O.util.byId(O.DATA.jobs.jobs);
  var NEW_FLOORS = { r12: 1, r13: 1, r14: 1, r15: 1 }; // 카타브라 4층 네크로스 ~ 7층
  var FROZEN = { r1_3: 1, r3_3: 1, r3_4: 1 };
  function undeadish(m) { return m.eco === 'undead' || m.eco === 'night' || m.cls.body === 'undead' || m.cls.body === 'ghost'; }
  function active(c) { return c.season === 'summer' || c.season === 'winter'; } // Katabra crust-active / Aerion & Thalassia read the same cycle

  // monster hostility & strength
  function monster(sub, c, m) {
    var o = { atk: 1, sight: 0, aggressive: false };
    if (!c || c.phase !== 'night') return o;
    if ((sub.id === 'r1_4' || sub.id === 'r1_6') && (undeadish(m) || m.cls.beast)) { o.aggressive = true; o.sight = 3; } // 아르녹스 숲·에테리움 유적
    if (sub.id === 'r4_6' && undeadish(m)) { o.aggressive = true; o.atk = 1.2; }                                     // 망각의 지하묘지
    if (NEW_FLOORS[sub.region] && (undeadish(m) || m.eco === 'night')) { o.aggressive = true; o.atk = 1.2; }        // 침묵기 4~7층
    if (sub.realm === 'thalassia') { o.sight = 6; if (sub.region === 'r25' || /세이렌|환각/.test(m.name)) o.aggressive = true; } // 발광기
    return o;
  }
  // per-avatar modifiers (percent values like skill mods)
  function avatar(sub, c, job) {
    var o = { jump: 0, mpRegen: 0, dmg: 0, crit: 0 };
    if (!c) return o;
    var fam = (jobById[job] || {}).family, caster = fam === 'mage' || fam === 'cleric'; // 마법사·성직자 계열
    if (sub.realm === 'aerion' && c.phase === 'day') o.jump = 15;                       // 순풍기: 부유섬 도약 수월
    if (sub.realm === 'aerion' && c.phase === 'night' && caster) o.mpRegen += 50;       // 성좌기
    if (c.meteor && c.meteor.active && (sub.realm === 'erdeon' || sub.realm === 'aerion') && caster) o.mpRegen += 30; // 유성우
    if ((job === 'shadow_blade' || job === 'shadow_puppeteer') && c.phase === 'night') { o.dmg = 15; o.crit = 5; } // 밤·침묵기·발광기
    return o;
  }
  // gathering yield multiplier and node regrowth multiplier
  function yieldMul(sub, c, type) {
    var k = 1; if (!c) return k;
    if (sub.realm === 'katabra') {
      if (c.phase === 'day' && /ore|crystal|obsidian/.test(type)) k *= 1.2;      // 발광기 채굴 최적기
      if (c.phase === 'dawn' && /crystal|fossil|bone/.test(type)) k *= 1.5;      // 각성기 결정·지층 반짝임
    }
    if (sub.realm === 'aerion' && (c.phase === 'dawn' || c.phase === 'dusk') && /scenic|windcrystal|cloud/.test(type)) k *= 1.5; // 노을 기류기
    if (sub.realm === 'thalassia') {
      if (c.phase === 'day' && /pearl|seaweed|relic/.test(type)) k *= 1.25;      // 투과기
      if ((c.season === 'spring' || c.season === 'summer') && /coral|seaweed/.test(type)) k *= 1.25; // 난류기
      if ((c.season === 'autumn' || c.season === 'winter') && sub.region === 'r24' && /ore|obsidian|crystal/.test(type)) k *= 1.3; // 한류기 열수 광물
    }
    return k;
  }
  function regrowMul(sub, c, type) { return c && sub.realm === 'katabra' && active(c) && /ore|crystal|obsidian/.test(type) ? 0.6 : 1; }
  // nodes that only exist at certain times
  function timedNodes(sub, c) {
    var out = [];
    if (!c) return out;
    if (sub.region === 'r2' && c.phase === 'night') out.push('spiritherb', 'spiritherb', 'fairy');                   // 실바니아 정령광
    if (sub.realm === 'thalassia' && c.phase === 'night' && (sub.region === 'r23' || sub.region === 'r25')) out.push('glowcoral', 'glowcoral');
    if (FROZEN[sub.id] && c.season === 'winter') out.push('frozen');                                                  // 결빙 히든 구역
    return out;
  }
  function blackMarket(sub, c) { return c && c.phase === 'night' && sub.realm === 'katabra' ? 0.85 : 1; } // 침묵기 밀거래 활발
  function rockfall(sub, c) { return !!(c && sub.realm === 'katabra' && active(c) && sub.kind !== 'safe' && sub.kind !== 'prison'); }
  function tideRelief(sub, c) { return !!(c && sub.realm === 'thalassia' && (c.phase === 'dawn' || c.phase === 'dusk')); } // 조류 전환기
  return { monster: monster, avatar: avatar, yieldMul: yieldMul, regrowMul: regrowMul, timedNodes: timedNodes, blackMarket: blackMarket, rockfall: rockfall, tideRelief: tideRelief };
})();
