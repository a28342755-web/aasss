// Combat resolution: damage, crit, guard/just-guard/i-frames, CC resistance by grade, status build-up & primer marks,
// the 12 Status Combos (v2.63 XVI), aggro/threat (v2.64 §2). Pure functions over sim entities; events go to inst.emit().
var O = globalThis.O || (globalThis.O = {});

O.combat = (function () {
  var T = O.DATA.T, F = T.frames, AG = T.aggro, S = O.stats;
  var COMBOS = T.combos;
  var PRIMERS = {};
  COMBOS.forEach(function (c) { c.primer.forEach(function (p) { PRIMERS[p] = 1; }); });
  var CC = { '기절': 1, '빙결': 1, '수면': 1, '속박': 1, '공포': 1, '에어본': 1, '행동 불능': 1, '시간 정지': 1, '매혹': 1, '혼란': 1 };
  var DOT = { '출혈': 0.012, '맹독': 0.015, '화상': 0.014 }; // fallback % of max HP per second when no S given

  function modSum(ent, key, now) {
    var s = 0;
    (ent.buffs || []).forEach(function (b) { if (b.key === key && (!b.until || b.until > now)) s += b.v; });
    return s;
  }
  function detAttrs(text, extra) {
    var out = {};
    T.detKeywords.forEach(function (k) { if (k[1].test(text)) out[k[0]] = 1; });
    (extra || []).forEach(function (a) { out[a] = 1; });
    return out;
  }
  var COMBO_BY_NAME = {}; COMBOS.forEach(function (c) { COMBO_BY_NAME[c.name] = c; });

  // ---------- statuses on monsters ----------
  function applyStatus(inst, m, key, dur, src, opt) {
    opt = opt || {};
    var now = inst.time;
    if (m.dead) return false;
    dur += (inst.envCombo && inst.envCombo.durAdd && inst.envCombo.durAdd[key]) || 0;
    var g = m.grade;
    if (CC[key]) {
      if (g >= 4 && (key === '수면')) return false;                 // G4: sleep/instant-death immune
      if (Math.random() < (m.ccRes || 0)) { inst.emit({ t: 'fx', k: 'resist', x: m.x, y: m.y - m.h }); if (m.species === O.apeiron.ID && PRIMERS[key]) buildPrimer(inst, m, key, src, opt.build); return false; } // the last boss shrugs off the stop itself but keeps the mark
      dur *= (m.ccDur || 1);
      if (g >= 3) { // bosses: no full stop, only slow (XVI §4) – primer marks still activate
        m.debuffs.push({ key: 'slow', v: 0.4, until: now + dur });
      } else {
        m.status[key] = { until: Math.max(now + dur, m.status[key] ? m.status[key].until : 0), src: src && src.id }; // a short hold never cuts a longer one
        if (key === '에어본') { O.physics.knock(m, src && src.x < m.x ? 1 : -1, 0.5, opt.launch || 2); m.airborne = true; }
      }
    } else {
      var on = m.status[key]; // one that is renewed goes on working at its own pace
      m.status[key] = { until: now + dur, src: src && src.id, dot: opt.dot || 0, A: src && src.st ? src.st.A : 0, next: on && on.next > now ? on.next : now + F.dotTick };
      if (key === '둔화') m.debuffs.push({ key: 'slow', v: 0.3, until: now + dur });
      if (key === '부식' && !opt.ownR) m.debuffs.push({ key: 'R', v: -0.15, until: now + dur }); // ownR: the skill says itself how much armour goes
      if (key === '골절' && !opt.ownR) m.debuffs.push({ key: 'R', v: -0.10, until: now + dur });
      if (key === '저주' || key === '역병' || key === '암흑') m.debuffs.push({ key: 'taken', v: 0.10, until: now + dur });
      if (key === '약점 스캔') m.debuffs.push({ key: 'critTaken', v: 0.10, until: now + dur });
    }
    if (PRIMERS[key]) buildPrimer(inst, m, key, src, opt.build);
    return true;
  }
  // what a skill takes from a monster for a while: R, slow, weaken (its blows), acc (its aim), taken (what blows do to it). The same skill renews its own and does not add up,
  // unless max says how far it grows; dur: for those with no time of their own
  var SIDE = { Rpct: 'R', moveSpd: 'slow', atkSpd: 'slow', dmgDealt: 'weaken', atk: 'weaken', dmgTaken: 'taken' };
  function sap(inst, m, mods, dur, src) {
    var now = inst.time;
    mods.forEach(function (md) {
      if (md.boss && m.grade < 3) return;
      var key = SIDE[md.key] || md.key, id = src + ':' + md.key, v = md.v / 100, old = m.debuffs.filter(function (d) { return d.src === id && d.until > now; })[0];
      if (md.max && old) v = Math.max(md.max / 100, old.v + v);
      m.debuffs = m.debuffs.filter(function (d) { return d.src !== id; });
      m.debuffs.push({ key: key, v: key === 'slow' ? Math.abs(v) : v, until: now + (md.dur || dur), src: id });
    });
  }
  // by how much a monster's blows or its aim differ just now, as a share: the strongest loss and the strongest gain count
  function sway(m, key, now) {
    var lo = 0, hi = 0;
    (m.debuffs || []).forEach(function (d) { if (d.key === key && d.until > now) { lo = Math.min(lo, d.v); hi = Math.max(hi, d.v); } });
    return lo + hi;
  }
  // status build-up thresholds per grade (G1 instant 100, G2 150, G3 300, G4 500, G5 800) + resist stacking on re-trigger
  function buildPrimer(inst, m, key, src, amount) {
    var b = T.buildup[m.grade], now = inst.time;
    var env = inst.envCombo || {};
    var add = (amount || 100) * (1 + (env.buildMul && env.buildMul[key] || 0));
    var stacks = m.primerStacks[key] || 0;
    add *= 1 - Math.min(b.max, stacks) * b.resist;
    m.buildup[key] = (m.buildup[key] || 0) + add;
    if (m.buildup[key] >= O.apeiron.threshold(inst, m, key, b.th)) {
      m.buildup[key] = 0;
      var win = b.window + (env.windowAdd && env.windowAdd[key] || 0);
      m.primer[key] = { until: now + win, src: src && src.id };
      m.primerStacks[key] = stacks + 1;
      inst.emit({ t: 'primer', id: m.id, k: key, until: now + win, win: win });
    }
  }
  // check a hit for combo detonation
  function tryCombo(inst, av, m, attrs, isSkill, explicit) {
    var now = inst.time, done = null;
    COMBOS.forEach(function (c) {
      if (done) return;
      if ((m.comboIcd[c.id] || 0) > now) return;
      var have = c.primer.filter(function (p) { return m.primer[p] && m.primer[p].until > now; });
      if (!have.length || (c.needAll && have.length < c.primer.length && !(c.id === 'hemotoxin' && (m.status['출혈'] || m.status['맹독'])))) return;
      var match = (explicit && explicit.indexOf(c.name) >= 0) || c.det.some(function (d) { return attrs[d]; });
      if (!match) return;
      done = c;
    });
    if (!done) return 0;
    var c = done;
    var primerSrc = m.primer[c.primer.filter(function (p) { return m.primer[p]; })[0]].src;
    c.primer.forEach(function (p) { delete m.primer[p]; });
    m.comboIcd[c.id] = now + c.icd;
    // chain: different combos on the same monster within 10 s (+0.05 each, max +0.15)
    m.comboChain = (m.comboChain || []).filter(function (x) { return now - x.t < T.comboChainWindow && x.id !== c.id; });
    var chain = Math.min(T.comboChainMax, m.comboChain.length * T.comboChainStep);
    m.comboChain.push({ id: c.id, t: now });
    var syn = (primerSrc && primerSrc !== av.id ? T.comboSynergyParty : 0) + (av.st.comboSyn || 0);
    var A = av.st.A * (1 + (av.st.comboMult || 0) + (av.st.comboDmg || 0));
    var R = effR(inst, m);
    var ob = O.onlyone ? O.onlyone.comboBonus(inst, av, c) : { syn: 0, mult: 1 };
    syn += ob.syn;
    // environment integration (XVI §6) and support catalysts: scholar analysis R -12%, librarian briefing +12%, bard rhythm S 0.6 + refund
    var envS = (inst.envCombo && inst.envCombo.comboS && inst.envCombo.comboS[c.id]) || 0;
    if (m.analyzed && m.analyzed.until > now) { // scholar field analysis: combo on the analysed target breaks R a further 12%
      m.debuffs = m.debuffs.filter(function (d) { return d.src !== 'analysis'; });
      m.debuffs.push({ key: 'R', v: -0.12, until: now + 6, src: 'analysis' }); R = effR(inst, m);
    }
    var rh = av.rhythm && av.rhythm.until > now ? av.rhythm : null;
    var ph = rh ? (now - rh.t0) % rh.period : 0, onBeat = !!rh && (ph < 0.18 || ph > rh.period - 0.18);
    if (onBeat && rh.joint) syn += 0.15; // music master: joint strike on the conductor's beat
    var dmg = S.comboDamage(A, c.S * (1 + envS), syn, chain, R, c.ignore) * ob.mult * (av.briefUntil > now ? 1.12 : 1); // librarian tactical index +12%
    if (onBeat && rh.bard && (av.rhythmIcd || 0) <= now) { // bard chord: resonance S 0.6 + MP/END 8 (icd 2 s)
      av.rhythmIcd = now + 2; dmg += S.damage(A, 0.6, R);
      av.mp = Math.min(av.st.maxMP, av.mp + 8); av.end = Math.min(av.st.maxEND, av.end + 8);
      inst.emit({ t: 'fx', k: 'mark', x: m.x, y: m.y - m.h - 0.6, txt: '공명!' });
    }
    if (c.id === 'meltdown' && m.eco === 'heavy') dmg *= 1.5;
    if (c.id === 'purify' && (m.eco === 'undead' || m.eco === 'night')) dmg *= 1.4;
    if (c.id === 'hemotoxin') { // remaining DoT detonated as true damage
      ['출혈', '맹독'].forEach(function (k) { var st = m.status[k]; if (st) { dmg += (st.until - now) * (st.dot ? st.dot * st.A : m.maxHp * DOT[k]); delete m.status[k]; } });
      m.debuffs.push({ key: 'healCut', v: 0.5, until: now + 5 });
    }
    if (c.id === 'void') O.apeiron.lift(inst, m, true); // 균열 반전 breaks the last boss's barrier, and it reels
    dealRaw(inst, av, m, dmg, { combo: c, crit: c.id === 'rupture' || c.id === 'nightmare', primer: primerSrc });
    inst.emit({ t: 'combo', id: m.id, k: c.id, name: c.name, eng: c.eng, color: c.color, dmg: Math.round(dmg), x: m.x, y: m.y - m.h, by: av.id, hitstop: F.hitstop.combo });
    // aggro split primer 40% / detonator 60%
    addThreat(m, av.id, dmg * AG.detShare);
    if (primerSrc && primerSrc !== av.id) addThreat(m, primerSrc, dmg * AG.primerShare);
    // combo side-effects
    var near = function (r) { return inst.monsters.filter(function (o) { return !o.dead && o !== m && Math.abs(o.x - m.x) <= r && Math.abs(o.y - m.y) <= r; }); };
    if (c.id === 'shatter') near(3).forEach(function (o) { hitMonster(inst, av, o, { S: 0.6, text: '빙결 파편', noCombo: true }); });
    if (c.id === 'thermal') near(6).forEach(function (o) { applyStatus(inst, o, '화상', 4, av); if (o.grade < 3) O.physics.knock(o, o.x > m.x ? 1 : -1, 2.5); });
    if (c.id === 'overload') near(5).slice(0, 4).forEach(function (o) { hitMonster(inst, av, o, { S: c.S * 0.5, text: '연쇄 전격', noCombo: true }); o.stunUntil = now + 1.2; });
    if (c.id === 'meltdown') m.debuffs.push({ key: 'R', v: -0.25, until: now + 6 });
    if (c.id === 'crash') { near(4.5).forEach(function (o) { hitMonster(inst, av, o, { S: 0.8, text: '충격파', noCombo: true }); }); m.posture = Math.min(m.postureMax || 0, (m.posture || 0) + (m.postureMax || 0) * 0.35); m.grounded = now + 4; }
    if (c.id === 'rupture') m.partBreak = (m.partBreak || 0) + 1.5;
    if (c.id === 'nightmare' && m.dead) near(5).forEach(function (o) { applyStatus(inst, o, '공포', 2, av); });
    if (c.id === 'blindside') { av.end = Math.min(av.st.maxEND, av.end + 15); av.mp = Math.min(av.st.maxMP, av.mp + 15); }
    if (c.id === 'purify') inst.alliesNear(av, 5).forEach(function (a) { healAvatar(inst, a, a.st.maxHP * 0.06, av); });
    if (c.id === 'rune') inst.alliesNear(av, 30).forEach(function (a) { a.nextWeak = true; });
    if (c.id === 'void') { m.shield = 0; m.invulnUntil = 0; }
    inst.onCombo && inst.onCombo(av, m, c);
    return dmg;
  }

  function effR(inst, m) {
    var now = inst.time, r = m.R, mul = 1;
    m.debuffs.forEach(function (d) { if (d.key === 'R' && d.until > now) mul += d.v; });
    if (m.partBreak && m.eco === 'giant') mul -= Math.min(0.2, m.partBreak * 0.1);
    return Math.max(0, r * Math.max(0, mul));
  }
  function addThreat(m, id, v) { m.threat[id] = (m.threat[id] || 0) + v; }

  // ---------- player -> monster ----------
  // hit: {S, text, det:[...], explicit:[combo names], ignoreR, trueDmg, skill, statuses:[{key,dur,dot,boss}], sap:{mods,dur}, ownR, kb, launch, pierce, element, noCombo, posture}
  function hitMonster(inst, av, m, hit) {
    if (m.dead || (m.invulnUntil && m.invulnUntil > inst.time) || m.quarry && !(m.by[av.owner || av.id] > inst.time)) return 0; // a wanted player is hunted only by who snared them
    if (!hit.summon && inZone(inst, av, 'ward')) { inst.emit({ t: 'fx', k: 'mark', x: av.x, y: av.y - 1.9, txt: '전투 금지' }); return 0; }
    var now = inst.time, st = av.st;
    var A = st.A * (1 + modSum(av, 'atk', now) / 100 + modSum(av, 'dmgDealt', now) / 100);
    if (hit.passiveMul) A *= hit.passiveMul;
    var Sv = (hit.S || 0) * (hit.skill ? 1 + (st.skillS || 0) / 100 + modSum(av, 'skillS', now) / 100 : 1);
    var pen = Math.min(0.9, (st.pen || 0) / 100 + modSum(av, 'pen', now) / 100 + (hit.ignoreR || 0));
    var weak = m.eco;
    if (weak === 'heavy' && (st.wtype === 'axe' || /망치|타격|파괴|음파|부식/.test(hit.text || ''))) pen = Math.min(0.95, pen + 0.25);
    var ctx = { pen: 0, mult: 1, attrs: hit.attrs ? Object.assign({}, hit.attrs) : detAttrs(hit.text || ''), trueBonus: 0, ignore: 0 };
    if (O.onlyone) O.onlyone.passive(inst, av, m, hit, ctx);
    O.dragon.passive(av, m, hit, ctx);
    hit.attrs = ctx.attrs;
    pen = Math.min(0.95, pen + ctx.pen);
    var rtAv = O.regionTime.avatar(inst.sub, inst.clock, av.job); // 섀도우 블레이드·퍼펫티어: 밤·침묵기·발광기
    if (rtAv.dmg) A *= 1 + rtAv.dmg / 100;
    var envFx = av.envFx;
    if (envFx && envFx.physAtk && st.aType !== 'magic') A *= 1 + envFx.physAtk; // 심해 수압: 물리 공격력 -15% / -30%
    if (envFx && envFx.rangedAcc && (st.ranged || hit.ranged) && Math.random() < -envFx.rangedAcc) { inst.emit({ t: 'fx', k: 'miss', x: m.x, y: m.y - m.h }); return 0; } // 암흑 2단계 원거리 명중 -20%
    var R = hit.trueDmg || ctx.ignore ? 0 : effR(inst, m) * (1 - pen);
    var dmg = S.damage(A, Sv, R) * ctx.mult + ctx.trueBonus;
    if (weak === 'undead' && (/신성|성화|빛|정화/.test(hit.text || '') || hit.element === '신성')) dmg *= 1.25;
    if (weak === 'undead' && st.aType === 'magic') dmg *= 1 - (T.ecology.undead.magicReduce || 0);
    if (weak === 'flying' && (/추락|대공|작살|그물|창/.test(hit.text || '') || st.wtype === 'spear' || st.wtype === 'bow')) dmg *= 1.2;
    if (st.wtype === 'staff' && !hit.skill && st.aType === 'magic' && hit.melee) dmg *= 0.3;
    if (st.wtype === 'bow' && !hit.skill) { var d = Math.abs(av.x - m.x); if (d < 2) dmg *= 0.85; }
    if (st.wtype === 'spear' && hit.melee) { var d2 = Math.abs(av.x - m.x); if (d2 >= 3 && d2 <= 4.2) dmg *= 1.10 + (av.tipBonus || 0); }
    m.debuffs.forEach(function (x) { if (x.key === 'taken' && x.until > now) dmg *= 1 + x.v; });
    // crit: base 5% + LUK + weapon/dagger + passives; damage 150% + SEN
    var crit = st.crit + modSum(av, 'crit', now) / 100 + (hit.critBonus || 0) + rtAv.crit / 100;
    m.debuffs.forEach(function (x) { if (x.key === 'critTaken' && x.until > now) crit += x.v; });
    if (av.nextWeak) { crit += 0.2; av.nextWeak = false; }
    if (hit.back || (av.facing > 0 ? m.facing > 0 && av.x < m.x : m.facing < 0 && av.x > m.x)) { if (st.backCrit) crit = 1; hit.back = true; }
    var isCrit = hit.forceCrit || Math.random() < crit;
    if (isCrit) dmg *= st.critDmg + modSum(av, 'critDmg', now) / 100;
    dmg = Math.max(1, dmg * (0.95 + Math.random() * 0.1));
    dealRaw(inst, av, m, dmg, { crit: isCrit, skill: hit.skill, text: hit.text });
    // posture / stagger (STR + axe bonus), knockback for G1~2
    var staggerPow = (1 + (st.stagger || 0)) * (st.wtype === 'axe' ? 1.2 : 1) * (hit.posture || 1);
    if (m.postureMax && !O.apeiron.barred(inst, m)) {
      m.posture = (m.posture || 0) + Sv * 10 * staggerPow;
      if (m.posture >= m.postureMax && !(m.groggyUntil > now)) { m.posture = 0; m.groggyUntil = now + m.groggyDur; inst.emit({ t: 'fx', k: 'groggy', x: m.x, y: m.y - m.h, id: m.id }); }
    } else if (m.grade <= 1 && Sv > 0) { m.stunUntil = Math.max(m.stunUntil || 0, now + F.hitstun * staggerPow); }
    if (hit.kb && m.grade <= 2 && !m.dead) { O.physics.knock(m, av.x < m.x ? 1 : -1, hit.kb); m.kbBy = av.id; m.kbWall = hit.wallStun || 0; }
    if (hit.launch && m.grade <= 2 && !m.dead) applyStatus(inst, m, '에어본', 1.2, av, { launch: hit.launch });
    (hit.statuses || []).forEach(function (s) {
      if (s.boss && m.grade < 3) return;
      if (Math.random() <= (s.chance == null ? 1 : s.chance)) applyStatus(inst, m, s.key, s.dur || 3, av, { dot: s.dot, ownR: hit.ownR });
    });
    addThreat(m, av.id, dmg * (st.aggroMul || 1) * (1 + modSum(av, 'aggro', now) / 100));
    if (!m.target) m.target = av.id;
    if (!hit.noCombo && !m.dead) tryCombo(inst, av, m, hit.attrs || detAttrs(hit.text || ''), hit.skill, hit.explicit);
    if (O.apeiron.CUT[hit.skill]) O.apeiron.lift(inst, m, false); // after the combo, which does more
    if (hit.sap && !m.dead) sap(inst, m, hit.sap.mods, hit.sap.dur, av.id + hit.skill);
    inst.onPlayerHit && inst.onPlayerHit(av, m, hit, dmg, isCrit);
    return dmg;
  }
  // what a monster remembers for sharing out its reward (server/party.js): dmgBy, took and help, by avatar id
  function note(book, id, v) { if (book && v > 0) book[id] = (book[id] || 0) + v; }
  function strange(a, b) { return !!a && (a.owner || a.id) !== (b.owner || b.id); } // looking after oneself or one's own hired adventurers helps nobody else
  function helped(inst, src, a, v) { // something done for a, who is in the fight: split over the monsters fighting them
    if (!strange(src, a)) return;
    var ms = inst.monsters.filter(function (m) { return !m.dead && m.threat[a.id]; });
    ms.forEach(function (m) { note(m.help, src.id, v / ms.length); });
  }
  function dealRaw(inst, av, m, dmg, info) {
    if (m.shield > 0) { var ab = Math.min(m.shield, dmg); m.shield -= ab; dmg -= ab; }
    if (inst.vo && inst.vo.id === m.id) dmg = O.apeiron.take(inst, m, dmg);
    var got = Math.min(dmg, m.hp), two = info.primer && info.primer !== av.id; // no more than it had left; a combo is the work of both hands
    m.hp -= dmg;
    m.lastHitBy = av.id; m.lastCombat = inst.time;
    note(m.dmgBy, av.id, two ? got * AG.detShare : got); if (two) note(m.dmgBy, info.primer, got * AG.primerShare);
    if (av.st.lifesteal) healAvatar(inst, av, dmg * av.st.lifesteal, av, true);
    inst.emit({ t: 'dmg', id: m.id, v: Math.round(dmg), crit: !!info.crit, combo: info.combo && info.combo.id, x: m.x, y: m.y - m.h, by: av.id,
      hitstop: info.crit ? F.hitstop.strong : F.hitstop.normal });
    if (m.hp <= 0 && !m.dead) inst.killMonster(m, av);
  }

  // ---------- monster -> player ----------
  // atk: {mult, kind:'basic'|'strong'|'aoe'|'wipe'|'proj', kb, status}
  // a town's guards come for one person (m.guard), a prison's warders for a few (m.foes); everybody else, and what they hired or called up, is left out of it
  function foe(m, av) { var id = av.owner || av.id; return m.foes ? !!m.foes[id] : m.quarry ? m.by[id] > 0 : !m.guard || m.guard === id; }
  // guards, warders and hunters take their man alive: at a tenth of a life the fight is over (server/prison.js)
  function subdued(inst, m, a) { return (m.guard || m.warder) && a.hp <= a.st.maxHP * T.prison.subdued && inst.hooks.subdue && inst.hooks.subdue(inst, a, m); }
  // places with rules of their own (server/guards.js): calm: nobody inside is struck, lull: a monster inside lets go, hide: guards do not see in, ward: nobody inside strikes
  function inZone(inst, b, key) { return inst.zones.some(function (z) { return z[key] && Math.abs(b.x - z.x) <= z.r && Math.abs(b.y - z.y) <= z.r; }); }
  function hitPlayer(inst, m, av, atk) {
    var now = inst.time, st = av.st;
    if (av.dead || !foe(m, av)) return 0;
    if (m.grade < 4 && inZone(inst, av, 'calm')) return 0;
    if (av.dodgeUntil > now || av.invulnUntil > now || av.hitInvulnUntil > now) { inst.emit({ t: 'fx', k: 'dodge', x: av.x, y: av.y - 1.6, id: av.id }); inst.onDodge && inst.onDodge(av, m); return 0; }
    if (av.stealthUntil > now && atk.kind !== 'aoe' && atk.kind !== 'wipe') return 0;
    if (av.airUntil > now && atk.kind === 'aoe') return 0; // blows that go through the ground pass under a flyer
    // evasion (AGI) unless the attack is an unavoidable area pattern
    if (atk.kind !== 'wipe' && Math.random() < Math.min(0.6, st.evade + modSum(av, 'evade', now) / 100 - sway(m, 'acc', now))) { inst.emit({ t: 'fx', k: 'miss', x: av.x, y: av.y - 1.6, id: av.id }); return 0; }
    var Rp = st.R * (1 + modSum(av, 'Rpct', now) / 100);
    var dmg = S.damage(m.atkNow || m.atk, atk.mult || 1, Rp * (1 - (atk.pen || 0)));
    note(m.took, av.id, Math.min(dmg, st.maxHP)); // the whole blow, whether it is guarded, shielded or borne
    // guard: frontal 120°; just guard (pressed within 200 ms) blocks fully, refunds END 10, double defense proficiency
    var front = (m.x - av.x) * av.facing >= 0;
    var guarded = false, just = false;
    if (av.guarding && front && atk.kind !== 'wipe') {
      just = now - av.guardSince <= T.frames.justGuard.window;
      guarded = true;
      if (just) { dmg = 0; av.end = Math.min(st.maxEND, av.end + T.frames.justGuard.endRefund); }
      else { dmg *= (1 - 0.5 - (st.guardBonus || 0)); av.end = Math.max(0, av.end - T.frames.guard.extraEnd); if (av.end <= 0) { av.guarding = false; } }
      inst.onGuard && inst.onGuard(av, m, just);
    }
    dmg *= 1 + modSum(av, 'dmgTaken', now) / 100 + (st.dmgTaken || 0) / 100;
    if (/공허/.test(m.name)) dmg *= 1 - modSum(av, 'voidRes', now) / 100;
    if (m.raid && inst.fortUntil > now) dmg /= 1.3; // 야간 방어 시설: a wall 30 % stronger between them
    if (/aoe|wipe/.test(atk.kind) && inZone(inst, av, 'lull')) dmg *= 0.75; // 평화의 아리아: what the great ones feel of it
    dmg = link(inst, m, av, Math.max(0, dmg));
    if (av.shield > 0 && dmg > 0) { var ab = Math.min(av.shield, dmg); av.shield -= ab; dmg -= ab; if (strange(inst.avatars[av.shieldBy], av)) note(m.help, av.shieldBy, ab); }
    av.hp -= dmg;
    if (av.hp <= 0 && av.undyingUntil > now) av.hp = 1;
    av.combatUntil = now + 5;
    av.hitInvulnUntil = now + F.postHit;
    var anchor = O.onlyone && O.onlyone.on(av) === 'wreck_anchor' && (inst.map.water || inst.sub.theme === 'coast'); // 난파선 닻: 수중·해안 넉백 저항
    var kb = guarded ? 0 : (atk.kb || 0) * Math.max(0, 1 - ((st.kbRes || 0) + modSum(av, 'kbRes', now)) / 100) * (anchor ? 0.2 : 1);
    inst.emit({ t: 'hurt', id: av.id, v: Math.round(dmg), guard: guarded, just: just, x: av.x, y: av.y - 1.7, kb: kb, dir: av.x >= m.x ? 1 : -1,
      stun: guarded ? (just ? 0 : F.guard.stun) : F.hitstun });
    if (!guarded && atk.status) applyPlayerStatus(inst, av, atk.status.key, atk.status.dur);
    inst.onPlayerHurt && inst.onPlayerHurt(av, m, dmg, guarded, just);
    if (!subdued(inst, m, av) && av.hp <= 0) inst.killPlayer(av, m);
    return dmg;
  }
  // 결속의 성채: the part of a blow above half the target's life is a quarter smaller, and the linked party bears the rest in equal shares
  function link(inst, m, av, dmg) {
    var now = inst.time, v = modSum(av, 'link', now), over = dmg - av.st.maxHP / 2;
    if (!v || !dmg) return dmg;
    if (over > 0) dmg -= over * v / 100;
    var ring = inst.alliesNear(av, 10).filter(function (a) { return a !== av && modSum(a, 'link', now) && !(a.invulnUntil > now); }), part = dmg / (ring.length + 1);
    ring.forEach(function (a) {
      var d = part, ab = Math.min(a.shield || 0, d); note(m.took, a.id, d); a.shield -= ab; a.hp -= d - ab; a.combatUntil = now + 5;
      if (a.hp <= 0 && a.undyingUntil > now) a.hp = 1;
      inst.emit({ t: 'hurt', id: a.id, v: Math.round(part), guard: false, just: false, x: a.x, y: a.y - 1.7, kb: 0, dir: 1, stun: 0 });
      if (!subdued(inst, m, a) && a.hp <= 0) inst.killPlayer(a, m);
    });
    return part;
  }
  function applyPlayerStatus(inst, av, key, dur) {
    var res = Math.min(0.8, av.st.statusRes + modSum(av, 'statusRes', inst.time) / 100);
    if (av.immuneUntil > inst.time || Math.random() < res) return false;
    av.status[key] = inst.time + dur * (1 - res * 0.5);
    inst.emit({ t: 'pstatus', id: av.id, k: key, until: av.status[key], dur: av.status[key] - inst.time });
    return true;
  }
  function healAvatar(inst, a, v, src, silent) {
    if (a.dead || v <= 0) return 0;
    var eff = (src && src.st ? 1 + (src.st.healEff || 0) : 1) * (1 + ((a.st.healRecv || 0) + modSum(a, 'healRecv', inst.time)) / 100) * (a.envFx && a.envFx.heal ? 1 + a.envFx.heal : 1) * (inst.healMul || 1); // 독기 2단계 치유 -25%, 감옥 -30%
    var before = a.hp;
    a.hp = Math.min(a.st.maxHP, a.hp + v * eff);
    var real = a.hp - before;
    if (!silent && real > 0) inst.emit({ t: 'heal', id: a.id, v: Math.round(real), x: a.x, y: a.y - 1.8 });
    // effective heal threat 0.5 split across engaged monsters
    if (src && real > 0) inst.monsters.forEach(function (m) { if (!m.dead && m.threat[a.id]) addThreat(m, src.id, real * AG.heal / 2); });
    helped(inst, src, a, real);
    return real;
  }
  // target selection with switch thresholds (melee 110% within 4 m, ranged 130%)
  function pickTarget(inst, m) {
    var now = inst.time, w = m.guard && inst.avatars[m.guard];
    if (m.warder) return m.hunt && inst.avatars[m.hunt] && !inst.avatars[m.hunt].dead ? m.hunt : null; // whom they saw (server/prison.js)
    if (m.guard) return w && !w.dead && !(w.stealthUntil > now) && !(m.holdUntil > now && !m.lastCombat) && Math.abs(w.x - m.x) <= (m.sees || Infinity) && !inZone(inst, w, 'hide') ? w.id : null;
    if (m.tauntUntil > now && m.target && inst.avatars[m.target] && !inst.avatars[m.target].dead) return m.target;
    var cur = m.target && inst.avatars[m.target] && !inst.avatars[m.target].dead ? m.target : null;
    var curV = cur ? m.threat[cur] || 0 : 0, best = cur, bestV = curV;
    for (var id in m.threat) {
      var a = inst.avatars[id]; if (!a || a.dead || id === cur) continue;
      if (a.stealthUntil > now) continue;
      var v = m.threat[id], near = Math.abs(a.x - m.x) <= AG.meleeRange;
      if (v > bestV * (cur ? (near ? AG.meleeSwitch : AG.rangedSwitch) : 1)) { best = id; bestV = v; }
    }
    return best;
  }
  function taunt(inst, m, av, mult) {
    var now = inst.time, top = 0;
    for (var id in m.threat) top = Math.max(top, m.threat[id]);
    m.threat[av.id] = Math.max(m.threat[av.id] || 0, top * AG.tauntMult * (mult > 1.5 ? 1 : 1));
    m.tauntLog = (m.tauntLog || []).filter(function (t) { return now - t < AG.tauntWindow; });
    var fix = AG.tauntFix[Math.min(2, m.tauntLog.length)];
    m.tauntLog.push(now);
    m.target = av.id; m.tauntUntil = now + (m.grade >= 3 ? fix : 3);
  }
  return { hitMonster: hitMonster, dealRaw: dealRaw, hitPlayer: hitPlayer, applyStatus: applyStatus, applyPlayerStatus: applyPlayerStatus, healAvatar: healAvatar,
    note: note, helped: helped, foe: foe, inZone: inZone, pickTarget: pickTarget, taunt: taunt, addThreat: addThreat, tryCombo: tryCombo, detAttrs: detAttrs, effR: effR, modSum: modSum, sap: sap, sway: sway,
    PRIMERS: PRIMERS, CC: CC, DOT: DOT, COMBO_BY_NAME: COMBO_BY_NAME };
})();
