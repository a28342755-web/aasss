// Turns each skill's balancing text (v2.62 XV) + concept text (v2.61 XI) into an executable effect spec.
// The original text is kept for tooltips; this parser only lifts the numbers/keywords the engine can act on.
var O = globalThis.O || (globalThis.O = {});

O.skillparse = (function () {
  var NUM = '([+-]?\\d+(?:\\.\\d+)?)';

  function num(s) { return s == null ? null : parseFloat(s); }
  function first(re, t) { var m = t.match(re); return m ? m : null; }

  // modifier keyword table: [key, regex for the stat phrase]
  var MODS = [
    ['critDmg', /치명타\s*피해|치명\s*피해/], ['crit', /치명타\s*확률|치명\s*확률|치명타율/], ['atkSpd', /공격\s*속도|공속/],
    ['moveSpd', /이동\s*속도|이속/], ['pen', /방어력?\s*(?:\(R\)\s*)?관통|관통력/], ['pierceN', /관통\s*대상\s*수/],
    ['iframe', /무적\s*프레임|회피\s*무적/], ['parryWin', /패링\s*유효\s*프레임/],
    ['envRes', /페널티\s*저항|환경\s*저항|열기\s*저항|추위\s*저항|독기\s*저항|수압\s*저항|역병\s*저항|교란\s*저항/],
    ['fearRes', /(?:공포|매혹|광기|환각|혼란)[·\s]*(?:(?:공포|매혹|광기|환각|혼란)[·\s]*)*저항/], ['skillS', /스킬\s*계수\s*\(S\)|스킬\s*계수|최종\s*계수\s*\(S\)|계수\s*\(S\)/],
    ['comboMult', /콤보\s*배율|연계\s*배율|\(Status Combo\)\s*피해|콤보\s*피해/], ['statusChance', /상태이상\s*발동\s*확률/],
    ['aoe', /광역\s*스킬\s*범위|스킬\s*범위|폭발\s*(?:범위|반경)|버프\s*반경|오라\s*반경|범위/], ['Rpct', /방어력\s*\(R\)|방어력|방어\s*효율|방어\s*판정/],
    ['evade', /회피율|회피\s*확률/], ['acc', /명중률|명중\s*보정|명중/], ['healRecv', /받는\s*(?:치유|회복)량?|회복\s*수신량|받는\s*치유\s*효율/],
    ['heal', /치유\s*효율|회복량|치유량|힐량/], ['statusRes', /상태이상\s*저항|상태\s*이상\s*저항|저항력/], ['kbRes', /넉백\s*저항/],
    ['staggerRes', /경직\s*저항|자세\s*유지력/], ['cd', /쿨다운|재사용\s*대기/], ['cast', /시전\s*시간|시전\s*속도|영창\s*시간/],
    ['endCost', /END\s*소모|지구력\s*소모/], ['mpCost', /MP\s*소모|마나\s*소모/], ['hpMax', /최대\s*HP|최대\s*체력/],
    ['mpMax', /최대\s*MP/], ['endMax', /최대\s*END/], ['endRegen', /END\s*(?:자연\s*)?회복(?:량|속도)?|지구력\s*(?:자연\s*)?회복/],
    ['mpRegen', /MP\s*(?:자연\s*)?회복(?:량|속도)?|마력\s*(?:자연\s*)?회복|마나\s*회복/], ['drop', /드랍률|드롭률|전리품.{0,6}확률/],
    ['exp', /경험치\s*(?:획득량)?/], ['prof', /숙련도\s*(?:획득량|획득|상승)?/], ['rep', /평판\s*(?:획득량|획득|상승|효율)?/],
    ['dur', /지속\s*시간/], ['range', /사거리/], ['envRes', /환경\s*페널티|환경\s*피해|지형\s*피해/],
    ['fallRes', /낙하\s*피해/], ['craftGreat', /대성공\s*확률|대성공률/], ['craftSucc', /제작\s*성공률|성공률/], ['matLoss', /손실률|재료\s*손실|소멸률/],
    ['yield', /획득량|수확량|채집량|생산량|수량/], ['rare', /최상급|희귀.{0,8}확률|고등급.{0,6}확률/], ['sell', /판매\s*(?:수익|가)|매각가|수익률|순이익/],
    ['buy', /구매가|할인/], ['fee', /수수료/], ['repair', /수리비|수리\s*비용/], ['travel', /교통비|이동\s*비용|운임/],
    ['summon', /소환수.{0,6}(?:공격력|피해)/], ['dmgTaken', /받는\s*피해|피격\s*피해|피해\s*경감|피해를?\s*경감/],
    ['dmgDealt', /주는\s*피해|추가\s*피해|피해량|최종\s*피해|공격력/], ['aggro', /어그로/]
  ];

  var STATUS = [
    ['빙결', /빙결/], ['혹한', /혹한/], ['화상', /화상/], ['침수', /침수|젖음|습기/], ['감전', /감전|마비(?!.*독)/], ['부식', /부식|산성/],
    ['출혈', /출혈/], ['맹독', /맹독|중독|독\s*스택|독침|독(?=\s*\d|\()/], ['에어본', /에어본|띄우|공중으로/], ['속박', /속박|구속|묶/],
    ['골절', /골절/], ['기절', /기절|행동\s*불능|스턴/], ['수면', /수면|잠재/], ['공포', /공포/], ['시야 차단', /시야\s*차단|연막/],
    ['실명', /실명/], ['저주', /저주/], ['역병', /역병|전염/], ['암흑', /암흑\s*(?:디버프|스택|낙인)/], ['불안정 룬 각인', /룬\s*각인|역전된\s*룬/],
    ['약점 스캔', /약점\s*(?:스캔|표식|분석)|스캔/], ['공허 잠식', /공허\s*(?:잠식|침식)/], ['시간 정지', /시간\s*정지|타임\s*스톱/],
    ['둔화', /둔화|이동\s*속도\s*[^+]{0,8}-\s*\d|감속/], ['침묵', /침묵|봉인|시전\s*방해|시전을?\s*방해/], ['매혹', /매혹/], ['혼란', /혼란/]
  ];

  // the lasting times a text names: {v: seconds, a, b: where it stands, span: it says "N초간", kept: "N초 유지", boss: only a boss's}.
  // Left out are 3초마다, 내부 쿨 5초, 2초 내, 3초 이상, 2 초과, 1.5초 단축, 0.5초 뒤, a stagger and an invulnerable step
  function times(t) {
    var out = [], r, before, after, re = /(\d[\d,]*(?:\.\d+)?)\s*(초|분)(?!당|과)(\s*(?:\([^)]*\))?\s*(?:간|동안|유지))?/g;
    while ((r = re.exec(t))) {
      before = t.slice(0, r.index); after = t.slice(re.lastIndex);
      if (/(?:쿨|쿨다운|경직|무적|최근|주기)\s*$/.test(before) || /^\s*(?:마다|이내|내(?![가-힣])|이상|단축|연장|확장|뒤|후(?!방|퇴)|전\s|(?:추가\s*|무방비\s*)?경직|선행|조기|쿨|내부|재진입|경과)/.test(after) || !r[3] && /^\s*무적/.test(after)) continue;
      out.push({ v: parseFloat(r[1].replace(/,/g, '')) * (r[2] === '분' ? 60 : 1), a: r.index, b: re.lastIndex, span: !!r[3], kept: /유지/.test(r[3]), boss: /보스는?\s*$/.test(before) });
    }
    return out;
  }
  // how long the thing said at t[a..b] lasts: the time in it, right behind it (기절 2초, -30%(3초)) or right before it (2초 기절); else, unless near, the last time before it in its clause, else how long the clause says it is kept.
  // What a boss gets instead, "2초 수면(보스 이동 속도 -25%)", lasts as long as what it replaces
  function timeOf(t, a, b, near) {
    var from = Math.max(0, t.lastIndexOf(' · ', a)), to = t.indexOf(' · ', b), p = t.lastIndexOf('(보스', a), inB = p >= from && t.slice(p, a).indexOf(')') < 0, best = null;
    var l = times(t).filter(function (o) { return !o.boss || inB && o.a > p || o.a >= a && o.b <= b; });
    function gap(o) { return o.a >= a && o.b <= b || o.a >= b && /^(?:\s*·\s*[가-힣]{2})?\s*(?:시\s*)?\(?\s*$/.test(t.slice(b, o.a)) || o.b <= a && o.a >= from && /^\s*(?:[가-힣]{1,3}\s*·?\s*)?$/.test(t.slice(o.b, a)); }
    var own = l.filter(gap)[0]; if (own) return own.v;
    if (near && !inB) return null;
    l.forEach(function (o) { if (o.b <= a && o.a >= from) best = o.v; });
    if (best == null) l.forEach(function (o) { if (o.kept && o.a >= b && (to < 0 || o.a < to) && best == null) best = o.v; });
    return best;
  }
  // a passive's time is mostly its condition (3초 내 연계할 때마다): the nearest one within 18 characters
  function durNear(t, idx) {
    var m = t.slice(idx, idx + 22).match(/(\d+(?:\.\d+)?)\s*초/) || t.slice(Math.max(0, idx - 18), idx).match(/(\d+(?:\.\d+)?)\s*초(?:간)?[^초]*$/);
    return m ? parseFloat(m[1]) : null;
  }

  function parseMods(t, timeOf) {
    var out = [];
    MODS.forEach(function (m) {
      var key = m[0], re = new RegExp('(?:' + m[1].source + ')\\s*(?:을|를|이|가)?\\s*(?:\\d+(?:\\.\\d+)?\\s*초간?\\s*)?(?:최대\\s*)?' + NUM + (key === 'iframe' || key === 'parryWin' ? '' : '(?![\\d.]|\\s*[초분])') + '\\s*(%p|%)?', 'g');
      var r;
      while ((r = re.exec(t))) {
        var v = parseFloat(r[1]);
        var pct = !!r[2];
        // "피해 40% 경감" / "X% 감소" phrasing -> negative
        var tail = t.slice(re.lastIndex, re.lastIndex + 6);
        if (/^\s*(즉시\s*)?(경감|감소|완화|단축|무효|상쇄)/.test(tail) && v > 0) v = -v;
        if (key === 'dmgTaken' && v > 0 && /경감/.test(r[0])) v = -v;
        out.push({ key: key, v: v, pct: pct || key === 'craftGreat', at: r.index, dur: timeOf(t, r.index, re.lastIndex) });
      }
      // "X% 무시"(armor ignore) handled separately; "피해 X% 경감" written before the keyword:
    });
    var r3, re3 = /(?:^|[\s·,(])피해\s*(?:최대\s*)?([+]\d+(?:\.\d+)?)\s*%/g;
    while ((r3 = re3.exec(t))) if (timeOf === durNear || !/받는\s$/.test(t.slice(0, r3.index + 1))) out.push({ key: 'dmgDealt', v: parseFloat(r3[1]), pct: true, at: r3.index, dur: timeOf(t, r3.index, re3.lastIndex) });
    var r4, re4 = /(?:페널티|저하|방해|피해|기믹)[^0-9%]{0,10}(\d+(?:\.\d+)?)\s*%\s*완화/g;
    while ((r4 = re4.exec(t))) out.push({ key: 'envRes', v: parseFloat(r4[1]), pct: true, at: r4.index, dur: timeOf(t, r4.index, re4.lastIndex) });
    var r2, re2 = /(\d+(?:\.\d+)?)\s*%\s*(?:피해\s*)?경감/g;
    while ((r2 = re2.exec(t))) {
      if (!out.some(function (o) { return o.key === 'dmgTaken' && Math.abs(o.at - r2.index) < 12; }))
        out.push({ key: 'dmgTaken', v: -parseFloat(r2[1]), pct: true, at: r2.index, dur: timeOf(t, r2.index, re2.lastIndex) });
    }
    // relief from the environment is always a plus, counts once, and is no relief from blows
    function near(o, i) { return out.some(function (p, j) { return p.key === 'envRes' && (i == null ? 1 : j < i) && Math.abs(p.at - o.at) < 12; }); }
    return out.filter(function (o, i) { if (o.key === 'envRes') { o.v = Math.abs(o.v); return !near(o, i); } return o.key !== 'dmgTaken' || !near(o); });
  }

  var HOLD = /^(?:기절|빙결|수면|속박|공포|에어본|시간 정지|매혹|혼란|침묵)$/; // who suffers it cannot act: never for longer than is said of itself
  var DOT = /^\s*(?:\d+\s*초)?\s*[,(]?\s*초당\s*S\s*=\s*(\d+(?:\.\d+)?)/; // what an ill does per second, said right behind it
  function parseStatuses(t, cc) { // cc: the seconds of such a hold in the cast column
    var out = [];
    STATUS.forEach(function (s) {
      var re = new RegExp(s[1].source, 'g'), hold = HOLD.test(s[0]), r, m, seen = false, boss = true, own = null, far = null, dot = null;
      while ((r = re.exec(t))) {
        if (/^[^,+(]{0,30}?(?:저항|면역|무시|정화|해제|소멸|해독)/.test(t.slice(re.lastIndex))) continue; // what it guards from or cures
        seen = true; boss = boss && /\(보스[^)]*$/.test(t.slice(0, r.index));
        own = own || timeOf(t, r.index, re.lastIndex, true); far = far || !hold && timeOf(t, r.index, re.lastIndex);
        if (dot == null && (m = t.slice(re.lastIndex).match(DOT))) dot = parseFloat(m[1]);
      }
      if (seen) out.push({ key: s[0], dur: own || far || hold && cc || 3, dot: dot, boss: boss }); // boss: only they suffer it
    });
    return out;
  }

  // texts the rules above misread; each entry says what the skill's own sentence says
  var FIX = {
    'oracle.a2': { invuln: 2.5, shieldPct: 0 },
    'bulwark.a1': { mods: [{ key: 'link', v: 25, pct: true }] },
    'music_master.a2': { party: true, radius: 14, dur: 1.5, mods: [{ key: 'dmgTaken', v: -45, pct: true }, { key: 'kbRes', v: 100, pct: true }] },
    'alchemist.a1': { party: true, radius: 10, dur: 600, mods: [{ key: 'envRes', v: 60, pct: true }] },
    'geographer.a2': { mods: [{ key: 'envRes', v: 40, pct: true }], statuses: [] },
    'firefighter.p1': { mods: [] }, 'alchemist.p2': { mods: [] }, // one kind of environment each: the sheet has those lines
    // 드래곤 테이머; what its passives do beyond a number is in shared/sim/dragon.js
    'dragon_tamer.a1': { projectile: true, mods: [] },
    'dragon_tamer.a2': { utility: false }, 'dragon_tamer3.a2': { utility: false },
    'dragon_tamer.a3': { cleanse: 1 }, // one ill
    'dragon_tamer.p1': { mods: [{ key: 'fallRes', v: -50, pct: true }, { key: 'calmRegen', v: 15, pct: true }] },
    'dragon_tamer.p2': { mods: [] },
    'dragon_tamer2.a1': { dash: 9, element: '바람' },
    'dragon_tamer2.a2': { element: '번개', statuses: [{ key: '감전', dur: 3, dot: null }], mods: [{ key: 'moveSpd', v: -30, pct: true, at: 0, dur: 3 }] },
    'dragon_tamer2.a3': { shieldPct: 25, mods: [{ key: 'envRes', v: 50, pct: true, dur: 6 }] },
    'dragon_tamer2.p1': { cond: [], mods: [{ key: 'airSpd', v: 20, pct: true }] },
    'dragon_tamer3.a1': { element: '신성', posture: 3 },
    'dragon_tamer3.a3': { zone: false, element: '신성', party: true, cleanse: true, hits: 10, perHit: 0.68, beat: 0.3, tall: 2.25, shieldPct: 0, statuses: [], mods: [] }, // three seconds of it
    'dragon_tamer3.p1': { cond: [], mods: [{ key: 'envRes', v: 70, pct: true }, { key: 'fallRes', v: -100, pct: true }] },
    'dragon_tamer3.p2': { mods: [] },
    // a share of one's speed, or a condition, not so much more of it
    'blade_dancer.a1': { mods: [{ key: 'moveSpd', v: 10, pct: true, dur: 1.5 }] },
    'phalanx.a2': { mods: [{ key: 'dmgTaken', v: -45, pct: true }] },
    'charger.a3': { mods: [] },
    // town guards; what these do beyond a number is in server/guards.js
    'administrator.a1': { summon: false },
    'administrator.a3': { radius: 12, statuses: [] },
    'broker.a3': { dash: 6 },
    'master_prima_donna.p1': { mods: [{ key: 'rep', v: 20, pct: true }] },
    'mayor.a2': { party: true, dur: 60 },
    'memory_eater.a2': { cost: { END: 0, MP: 45, HPpct: 0, Or: 200 } },
    'mimic.a1': { stealth: 60 },
    // said of this very blow, of a wall, of a clone or of a place it cleans, not of the caster for a while
    'holy_knight.a1': { mods: [] }, 'lanceman.a3': { mods: [] }, 'dragoon.a2': { mods: [] }, 'guard_spear.a3': { mods: [] }, 'counter_puncher.a3': { mods: [] }, 'fencing_master.a3': { mods: [] },
    'master_architect.a2': { mods: [], shieldPct: 130, utility: false }, 'sculptor.a1': { mods: [], shieldPct: 100, utility: false },
    'phantom.a3': { stealth: 3 }, 'echo_locator.a1': { zone: false, stealth: 0 }, 'shadow_puppeteer.a1': { zone: false }, 'purifier.a1': { zone: false },
    'asura.a2': { statuses: [{ key: '속박', dur: 1.2, dot: null }] },
    'menagerie.a1': { statuses: ['빙결', '출혈', '맹독', '기절'].map(function (k) { return { key: k, dur: 3, dot: null }; }) }, // the beasts' ills: 30 s is how long the beasts stay
    'survivalist.a1': { mods: [{ key: 'envRes', v: 50, pct: true }, { key: 'endRegen', v: 30, pct: true }] },
    'hotelier.a2': { mods: [] }, // eases death, not the weather (server/handlers.js)
    'counter_puncher.a2': { dur: 2.5 }, // the stance waits no longer
    'chronomancer.a1': { mods: [{ key: 'moveSpd', v: -60, pct: true, at: 0, dur: 4, boss: 1 }] },
    'plague_lord.a1': { statuses: [{ key: '역병', dur: 8, dot: null }, { key: '맹독', dur: 8, dot: null }] },
    'archmage.a2': { holdAt: 2 }, // the third of its blows freezes, once
    'plague_lord.a2': { mods: [{ key: 'moveSpd', v: -30, pct: true, at: 0 }, { key: 'Rpct', v: -5, pct: true, at: 0, max: -25 }] }, // -5 % for every second one stays in it
    'gardener.a2': { party: true }, 'saint.p2': { mods: [] },
    'chaos_waker.a1': { party: true, mods: [{ key: 'atk', v: 25, pct: true, foe: 1 }, { key: 'drop', v: 100, pct: true }] }, // the beasts hit harder, everyone there finds twice as much
    'saint.a1': { hot: { pct: 3, every: 1, r: 999 } }, // however far away
    'nature_guardian.a1': { mods: [], hot: { pct: 4, every: 2, own: true } }, // of the caster's life
    // passives that last a while after certain skills
    'assassin.p2': { mods: [{ key: 'moveSpd', v: 20, pct: true, dur: 2.5 }] },
    'sword_saint.p2': { trigger: 'cast', after: /간파|발도/, mods: [{ key: 'critDmg', v: 25, pct: true, dur: 5 }, { key: 'crit', v: 15, pct: true, dur: 5 }] },
    'weapon_master.p1': { trigger: 'cast', after: /병기/, mods: [{ key: 'atkSpd', v: 15, pct: true, dur: 4 }] },
    'master_prima_donna.p2': { trigger: 'cast', after: /아리아|앙코르|독무/, party: true, radius: 12, mods: [{ key: 'moveSpd', v: 20, pct: true, dur: 8 }, { key: 'statusRes', v: 30, pct: true, dur: 8 }] }
  };

  function parse(skill) {
    var d = (skill.detail || '').replace(/\s+/g, ' ');
    var c = skill.desc || '';
    var all = d + ' ' + c;
    var fx = { active: skill.slot[0] === 'a', S: 0, hits: 1, mods: [], statuses: [], tags: [] };
    if (fx.active) d = d.replace('방 어', '방어').replace('방어 력', '방어력').replace('보 스', '보스'); // words the source broke in two
    // resource cost
    var res = skill.resource || '';
    var mEnd = res.match(/END\s*(\d+)/), mMp = res.match(/MP\s*(\d+)/), mHp = res.match(/HP\s*(\d+)\s*%/), mOr = res.match(/(\d+)\s*Or/);
    fx.cost = { END: mEnd ? +mEnd[1] : 0, MP: mMp ? +mMp[1] : 0, HPpct: mHp ? +mHp[1] : 0, Or: mOr ? +mOr[1] : 0 };
    var mRage = res.match(/분노\s*(\d+)/), mKi = res.match(/내공\s*(\d+)/), mSoul = res.match(/영혼\s*조각\s*(\d+)/);
    if (mRage) fx.cost.rage = +mRage[1];
    if (mKi) fx.cost.ki = +mKi[1];
    if (mSoul) fx.cost.soul = +mSoul[1];
    var mUpkeep = res.match(/유지\s*(?:초당|중\s*소모)\s*(?:MP\s*)?\+?(\d+)/);
    if (mUpkeep) fx.cost.upkeep = +mUpkeep[1];
    if (/재료|원석|원목|가죽|식재료|약초|자재|파츠|퇴비|씨앗|묘목|기록지|가젯|만찬|보석/.test(res)) fx.cost.materials = res.split('/').slice(1).join('/').trim();
    // cooldown / cast
    var cd = (skill.cooldown || '').match(/(\d+(?:\.\d+)?)\s*초/);
    fx.cd = cd ? parseFloat(cd[1]) : 0;
    var charges = (skill.cooldown || '').match(/최대\s*(\d+)\s*회\s*충전/);
    if (charges) fx.charges = +charges[1];
    var perFight = (skill.cooldown || '').match(/전투당\s*(\d+)\s*회/);
    if (perFight) fx.perFight = +perFight[1];
    var cast = skill.cast || '';
    var mc = cast.match(/(?:시전|차징)\s*(\d+(?:\.\d+)?)/);
    fx.cast = mc ? parseFloat(mc[1]) : 0;
    var ms = cast.match(/경직\s*(\d+(?:\.\d+)?)/);
    fx.recovery = ms ? parseFloat(ms[1]) : 0;
    var mChan = cast.match(/(?:지속|유지)\s*(\d+(?:\.\d+)?)\s*초/);
    if (mChan) fx.channel = parseFloat(mChan[1]);
    var mInv = cast.match(/무적\s*(\d+(?:\.\d+)?)/);
    if (mInv) fx.invuln = parseFloat(mInv[1]);
    var mCC = cast.match(/(?:속박|구속|봉쇄|제한|기절|불능|마비|공포|빙결|수면|둔화|침묵|방해|매혹|혼란|시간정지|부유·\s*경직)\s*(\d+(?:\.\d+)?)\s*초/);
    if (mCC) fx.castCC = parseFloat(mCC[1]);
    if (/차징/.test(cast)) fx.charge = true;

    // coefficient
    var mS = d.match(/S\s*=\s*(\d+(?:\.\d+)?)/);
    fx.S = mS ? parseFloat(mS[1]) : 0;
    var mFormula = d.match(/S\s*=\s*(\d+(?:\.\d+)?)\s*\+\s*\(([^)]*?)×\s*(\d+(?:\.\d+)?)\)/);
    if (mFormula) fx.scaling = { per: parseFloat(mFormula[3]), what: mFormula[2].trim() };
    var mCap = d.match(/최대\s*S\s*=\s*(\d+(?:\.\d+)?)/);
    if (mCap) fx.Smax = parseFloat(mCap[1]);
    var mHits = d.match(/(\d+(?:\.\d+)?)\s*×\s*(\d+)\s*(?:타|발|회|연타|연속|중|번)/);
    if (mHits) { fx.hits = parseInt(mHits[2], 10); fx.perHit = parseFloat(mHits[1]); }
    else {
      var mH2 = d.match(/(\d+)\s*(?:연타|연속\s*타격|연격|발\s*합산|타\s*합산|회\s*타격|발)/);
      if (mH2) fx.hits = Math.min(12, parseInt(mH2[1], 10));
    }
    // 시전 0.5초(지속 4 초), 0.7 × 8회: a blow every half second. shortcut: a flurry of one's own body (지속 2.5초(10타)) stays quick, until its motion lasts as long
    if (fx.hits > 1 && /시전\s*[\d.]+\s*초\s*\((?:지속|유지)/.test(cast)) fx.beat = fx.channel / fx.hits;
    var mRange = d.match(/사거리\s*(\d+(?:\.\d+)?)\s*m/) || d.match(/(?:전방|직선|정면)\s*(\d+(?:\.\d+)?)\s*m/) || d.match(/(\d+(?:\.\d+)?)\s*m\s*(?:내|이내|앞)/);
    if (mRange) fx.range = parseFloat(mRange[1]);
    var mRad = d.match(/반경\s*(\d+(?:\.\d+)?)\s*m/) || d.match(/사방\s*(\d+(?:\.\d+)?)\s*m/);
    if (mRad) fx.radius = parseFloat(mRad[1]);
    var mDash = d.match(/(?:전진|돌진|도약|대시|이동|돌파|후퇴|백스텝|순간\s*이동|점멸)\s*(\d+(?:\.\d+)?)\s*m/) || d.match(/(\d+(?:\.\d+)?)\s*m\s*(?:전진|돌진|도약|후퇴|순간\s*이동|점멸|이동)/);
    if (mDash) fx.dash = parseFloat(mDash[1]);
    if (/후퇴|백스텝|뒤로/.test(d)) fx.back = true;
    if (/순간\s*이동|점멸|텔레포트|포탈|공간\s*도약/.test(all)) fx.teleport = true;
    var mKb = d.match(/넉백\s*(\d+(?:\.\d+)?)\s*m/) || d.match(/(\d+(?:\.\d+)?)\s*m\s*넉백/) || d.match(/밀어?\s*(?:내|냄)[^0-9]{0,6}(\d+(?:\.\d+)?)\s*m/);
    if (mKb) fx.kb = parseFloat(mKb[1]); else if (/넉백|밀쳐|밀어내|밀어냄/.test(d) && !/넉백\s*(?:면역|저항)/.test(d)) fx.kb = 2.5;
    var mAir = d.match(/에어본\s*(\d+(?:\.\d+)?)\s*m/);
    if (/에어본|띄우|공중으로\s*띄/.test(all) && fx.active) fx.launch = mAir ? parseFloat(mAir[1]) : 2;
    if (/흡입|끌어당|빨아들|견인|중앙으로/.test(d)) fx.pull = true;
    var mIgn = d.match(/방어력\s*\(?R?\)?\s*(\d+(?:\.\d+)?)\s*%\s*무시/) || d.match(/(\d+(?:\.\d+)?)\s*%\s*(?:방어\s*)?무시/);
    if (mIgn) fx.ignoreR = parseFloat(mIgn[1]) / 100;
    if (/방어력\s*공식\s*(?:을\s*)?(?:완전\s*)?(?:무시|무력화|붕괴)|고정\s*피해|순수\s*고정/.test(d)) fx.trueDmg = /고정\s*피해/.test(d) ? true : fx.trueDmg, fx.ignoreR = Math.max(fx.ignoreR || 0, /완전|순수/.test(d) ? 1 : 0.5);
    // main duration
    var mDur = times(d).filter(function (o) { return o.span && !o.boss; })[0];
    if (mDur || fx.channel) fx.dur = mDur ? mDur.v : fx.channel;
    // element
    var el = d.match(/\((화염|빙결|번개|뇌전|암흑|신성|대지|바람|물|독|공허|마력|빛|화염·물리|물리)[,·)\s]/);
    fx.element = el ? el[1].replace('·물리', '') : (/화염|불꽃/.test(d) ? '화염' : /빙결|냉기|서리/.test(d) ? '빙결' : /번개|전격|뇌전|낙뢰/.test(d) ? '번개'
      : /신성|성광|빛의/.test(d) ? '신성' : /암흑|그림자/.test(d) ? '암흑' : /공허|차원/.test(d) ? '공허' : null);
    if (/부채꼴|전방위|사방/.test(d)) fx.cone = true;
    if (/관통/.test(d)) fx.pierce = true;
    if (/투척|발사|사격|화살|투창|탄|검파|검기|파동|구체|볼트|광선|저격|연사|던져|날려|투사/.test(all) && (fx.range || 0) >= 5) fx.projectile = true;
    if (/공중\s*전용/.test(d)) fx.airOnly = true;
    // S per second of a place or a curse, not of an ill. drip: S is the sum of those seconds, else they come on top of the blow
    d.replace(/초당\s*(?:S\s*=\s*)?(\d+(?:\.\d+)?)(?![\d.]|\s*[%×])/g, function (w, v, i) { if (!fx.perSec && fx.active && fx.dur && !STATUS.some(function (s) { return new RegExp('(?:' + s[1].source + ')' + /\s*(?:\d+\s*초)?\s*[,(]?\s*$/.source).test(d.slice(0, i)); })) fx.perSec = +v; });
    if (fx.perSec) fx.drip = Math.abs(fx.perSec * fx.dur - fx.S) < 0.05;
    var mHot = fx.active && d.match(/초당\s*(?:최대\s*)?HP\s*(\d+(?:\.\d+)?)\s*%\s*(?:(?:지속\s*)?(?:회복|치유)|·\s*MP\s*(\d+))/);
    if (mHot) fx.hot = { pct: +mHot[1], every: 1, mp: +mHot[2] || 0 };
    if (/장판|영역|지대|구역|진법|꽃밭|결계|필드/.test(d) && fx.dur && (fx.radius || fx.range || fx.perSec)) fx.zone = true;
    if (/소환|불러내|강림|동행|일으켜|되살|골렘|정령왕|포탑|발리스타|자동인형|오토마톤|맹수|파트너|분신|망령\s*군단|소환수/.test(all) && fx.active) fx.summon = true;
    if (/덫|지뢰|함정\s*설치|올가미/.test(all) && fx.active) fx.trap = true;
    if (/설치|배치|건설|축조/.test(d) && fx.active) fx.deploy = true;
    // statuses & tags
    fx.statuses = fx.active ? parseStatuses(d, fx.castCC) : [];
    (skill.primer || []).forEach(function (p) { if (!fx.statuses.some(function (s) { return s.key === p; })) fx.statuses.push({ key: p, dur: HOLD.test(p) ? fx.castCC || 4 : fx.dur || 4, dot: null }); });
    var mStun = d.match(/(?:기절|행동\s*불능|스턴)\s*(\d+(?:\.\d+)?)\s*초/) || d.match(/(\d+(?:\.\d+)?)\s*초\s*(?:간\s*)?(?:기절|행동\s*불능)/);
    if (mStun) fx.stun = parseFloat(mStun[1]);
    if (/벽면?\s*충돌/.test(d)) fx.wallStun = fx.stun || 1.2;
    // allied effects
    fx.party = /아군|파티원|파티\s*전체|동료|8인|6인/.test(d);
    fx.mods = parseMods(d, fx.active ? timeOf : durNear);
    if (fx.active) fx.mods.forEach(function (m) {
      var p = d.lastIndexOf('(보스', m.at);
      if (m.key === 'dmgTaken' && m.v > 0 && /적|대상/.test(d)) m.foe = 1; // 받는 피해 +10%: what the enemy suffers
      if (p >= 0 && d.slice(p, m.at).indexOf(')') < 0) m.boss = 1; // 2초 수면(보스 이동 속도 -25%): only they suffer it
    });
    var mHeal = d.match(/(?:최대\s*)?HP\s*(\d+(?:\.\d+)?)\s*%\s*(?:즉시\s*)?(?:회복|치유)/) || d.match(/(\d+(?:\.\d+)?)\s*%\s*(?:즉시\s*)?(?:회복|치유)/);
    if (mHeal && /회복|치유/.test(d)) fx.healPct = parseFloat(mHeal[1]);
    var mHealS = d.match(/(?:회복|치유)[^S]{0,10}S\s*=\s*(\d+(?:\.\d+)?)/);
    if (mHealS) fx.healS = parseFloat(mHealS[1]);
    if (fx.hot) { fx.healPct = 0; fx.mods = fx.mods.filter(function (m) { return m.key !== 'hpMax'; }); }
    if (/전원의\s*체력을\s*즉시\s*100%|100%\s*회복/.test(d)) fx.healPct = 100;
    var mLs = d.match(/(?:가한|준)\s*피해의\s*(\d+(?:\.\d+)?)\s*%\s*(?:만큼\s*)?(?:HP\s*)?(?:회복|흡혈)/) || d.match(/흡혈\s*(\d+(?:\.\d+)?)\s*%/);
    if (mLs) fx.lifesteal = parseFloat(mLs[1]) / 100;
    var mMpR = d.match(/MP\s*(\d+)\s*(?:즉시\s*)?(?:회복|반환|흡수)/);
    if (mMpR && !(fx.hot && fx.hot.mp)) fx.mpRestore = +mMpR[1];
    var mEndR = d.match(/END\s*(\d+)\s*(?:즉시\s*)?(?:회복|반환)/);
    if (mEndR) fx.endRestore = +mEndR[1];
    var mShield = d.match(/(?:최대\s*HP|최대\s*체력)\s*(\d+(?:\.\d+)?)\s*%\s*(?:상당의?|의|만큼)?\s*(?:보호막|내구도|방벽|실드)/) || d.match(/보호막[^0-9]{0,10}(\d+(?:\.\d+)?)\s*%/);
    if (mShield) fx.shieldPct = parseFloat(mShield[1]);
    else if (/보호막|방벽|결계/.test(d)) fx.shieldPct = 20;
    var mInv2 = d.match(/무적\s*(\d+(?:\.\d+)?)\s*초|(\d+(?:\.\d+)?)\s*초간?\s*무적/);
    if (mInv2) fx.invuln = Math.max(fx.invuln || 0, parseFloat(mInv2[1] || mInv2[2]));
    if (/사망\s*유예|HP\s*1\s*유지|불굴|사망\s*방지/.test(d)) fx.undying = fx.dur || 5;
    if (/부활|소생/.test(d)) fx.revive = true;
    var mShMp = d.match(/최대\s*MP의?\s*(\d+(?:\.\d+)?)\s*%/);
    if (mShMp && /흡수|장막|보호막/.test(d)) fx.shieldPctMP = parseFloat(mShMp[1]);
    // secondary / proc coefficient: a later "(S = x" or "S = x" after the first one
    var sAll = d.match(/S\s*=\s*\d+(?:\.\d+)?/g) || [];
    if (sAll.length > 1 || (!fx.active && sAll.length)) fx.procS = parseFloat(sAll[sAll.length - 1].replace(/[^0-9.]/g, ''));
    var mChance = d.match(/(\d+(?:\.\d+)?)\s*%\s*확률/);
    if (mChance) fx.chance = parseFloat(mChance[1]) / 100;
    var mIcd = d.match(/내부\s*쿨\s*(\d+(?:\.\d+)?)\s*초/);
    if (mIcd) fx.icd = parseFloat(mIcd[1]);
    var mEvery = d.match(/(\d+(?:\.\d+)?)\s*초마다/);
    if (mEvery) fx.every = parseFloat(mEvery[1]);
    if (/정화|해제/.test(d) && /상태이상|디버프|약화|저주|해로운/.test(d)) fx.cleanse = true;
    var mTaunt = d.match(/어그로\s*(\d+)\s*%/);
    if (mTaunt || /도발/.test(all)) fx.taunt = mTaunt ? +mTaunt[1] / 100 : 2.2;
    if (/어그로\s*(?:100%\s*)?초기화|어그로\s*-\s*\d+/.test(d)) fx.aggroDrop = true;
    if (/은신|투명|잠행|그림자\s*속/.test(all) && fx.active) fx.stealth = fx.dur || 4;
    if (/가드\s*붕괴|가드\s*자세\s*붕괴|자세\s*붕괴/.test(d)) fx.guardBreak = true;
    // non-combat utility actions (crafting/economy/social/exploration)
    fx.utility = fx.active && fx.S === 0 && !fx.party && !fx.statuses.length && !fx.summon && !fx.shieldPct && !fx.healPct && !fx.mods.some(function (m) {
      return ['atk', 'atkSpd', 'moveSpd', 'crit', 'critDmg', 'Rpct', 'evade', 'dmgTaken', 'dmgDealt', 'pen'].indexOf(m.key) >= 0;
    });
    fx.utilKind = /제작|세공|단조|조리|조합|가공|재단|제련|건축|증축|시공|각인/.test(all) ? 'craft' : /예금|대출|입·?출금|원장|어음|지분|투자|경매|입찰|거래|시세|매각|매입|가판대|상점|숙박|임대|세수|세금|부동산/.test(all) ? 'econ'
      : /수확|경작|채취|채집|벌목|채광|낚시|방목|교배|이식|정화|퇴비|묘목/.test(all) ? 'gather' : /해독|판독|분석|감정|관측|예보|기록|편찬|서적|지도|탐사|투시|탐지|노출|발견/.test(all) ? 'research'
      : /연주|공연|춤|그림|조각|대본|무대|노래|저글링|곡예/.test(all) ? 'art' : /치료|응급|진료|배송|배달|우편|청소|진압|구조|안내|중재|상담|행정|치안|검거|포박/.test(all) ? 'social' : 'misc';
    // passive conditions
    if (!fx.active) {
      fx.cond = [];
      if (/잃은\s*(?:HP|체력)|체력이\s*낮을수록|HP가?\s*낮을수록/.test(all)) fx.cond.push('lowHp');
      var mHpBelow = all.match(/HP\s*(\d+)\s*%\s*(?:이하|미만)/);
      if (mHpBelow) fx.cond.push('hpBelow:' + mHpBelow[1]);
      if (/제자리|정지\s*(?:시|상태)|움직이지\s*않/.test(all)) fx.cond.push('still');
      if (/방패\s*(?:를\s*)?장착/.test(all)) fx.cond.push('shield');
      if (/공중|체공/.test(d)) fx.cond.push('air');
      if (/야간|밤|침묵기|어둠|암흑\s*(?:지대|환경)/.test(d)) fx.cond.push('dark');
      if (/언데드|악마|공허|악\s*속성/.test(d)) fx.cond.push('vsEvil');
      if (/보스/.test(d)) fx.cond.push('vsBoss');
      if (/배후/.test(d)) fx.cond.push('back');
      if (/(?:연속\s*)?(?:명중|적중|타격|처치|가드|회피|피격)\s*(?:시마다|할\s*때마다|마다)/.test(d) && /최대/.test(d)) fx.cond.push('stack');
      else if (/(?:명중|적중|처치|가드\s*성공|회피\s*성공|피격|패링\s*성공|정밀\s*가드).{0,6}(?:시|후|직후)/.test(d)) fx.cond.push('onEvent');
      var mStack = d.match(/최대\s*\+?(\d+(?:\.\d+)?)\s*%/);
      if (mStack) fx.stackMax = parseFloat(mStack[1]);
      // proc trigger
      fx.trigger = /치명타\s*적중|치명타\s*시/.test(d) ? 'crit' : /처치|사망\s*시|소멸할\s*때/.test(d) ? 'kill' : /정밀\s*가드|저스트\s*가드|패링\s*성공/.test(d) ? 'justGuard'
        : /가드\s*성공|가드에\s*성공|방어할\s*때/.test(d) ? 'guard' : /회피\s*성공|회피\s*시|구르기/.test(d) ? 'dodge' : /피격\s*시|피격될\s*때|피격\s*후|공격을\s*받을/.test(d) ? 'hurt'
        : /콤보|연계|기폭/.test(d) ? 'combo' : /시전\s*시|발동\s*시|사용\s*시|스킬\s*명중/.test(d) ? 'cast' : /명중|적중|타격\s*시|공격\s*시|타격할/.test(d) ? 'hit'
        : fx.every ? 'periodic' : null;
    }
    for (var fk in FIX[skill.id]) fx[fk] = FIX[skill.id][fk];
    return fx;
  }

  var cache = {};
  function get(skill) { return cache[skill.id] || (cache[skill.id] = parse(skill)); }
  return { parse: parse, get: get, MODS: MODS, STATUS: STATUS };
})();
