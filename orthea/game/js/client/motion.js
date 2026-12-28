// Skill motion composer: every active skill gets its own 9-phase animation built from its parsed spec and the user's
// weapon. Phases 1-4 (preparation, cast start, body motion, energy forming) play over the sim's cast time; 5-9 (release,
// effect, follow-through, recoil, return) over the skill's recovery, so the release lands when the sim executes the skill.
// Special jobs' non-combat skills use work motions (tilling, forging, trading, mapping, playing, rescuing ...).
var O = globalThis.O || (globalThis.O = {});

O.motion = (function () {
  var R = O.rig, keys = R.keys, ANIM = R.ANIM, byId = null, ARCH = {}, JOB = {};
  var EL = [[/화염|불꽃|불길|화상|용암|태양|작열|폭염/, '#ff8a3d'], [/빙결|얼음|서리|냉기|혹한|눈보라/, '#8fe8ff'], [/번개|전격|감전|뇌전|낙뢰/, '#fff060'],
    [/신성|성스|축복|심판|성광|빛의/, '#fff4b0'], [/암흑|어둠|저주|그림자|흑마/, '#a060ff'], [/맹독|독침|독성|부식|산성|독을/, '#90ff60'], [/바람|폭풍|돌풍|기류|회오리/, '#d0ffff'],
    [/대지|바위|지진|암석|흙/, '#c09060'], [/공허|차원|시공|균열/, '#ff40f0'], [/물|해류|파도|수압|조류/, '#4aa8ff'], [/출혈|피의|혈/, '#e83a3a'], [/자연|덩굴|숲|꽃|생명/, '#7ccf5a']];
  // special jobs: the work their skill describes (first match wins; trade last, as "make it and sell it" is about the making), else a default per utility kind
  var WORK = [[/경작|밭을|토양|비옥|퇴비/, 'till'], [/파종|씨앗|모종|이식|교배|살포/, 'sow'], [/수확|낫(?!싱)|가위질|채집|약초|벌목|베어 내/, 'harvest'], [/단조|망치|대장|모루|용광로|세공/, 'hammer'],
    [/제련|녹여|연금|조합|양조|요리|끓(?!어오)|영약|플라스크|약품/, 'stir'], [/수리|정비|보수(?!를)|보강|코팅/, 'repair'], [/감정|검수|평가|시세|분석|관찰|진단|예측/, 'inspect'],
    [/운송|배송|수송|배달|운반|짐을/, 'carry'], [/지도|측량|지형|항로|별자리|천체/, 'map'],
    [/탐지|탐색|추적|수색|정찰|감지|청음|반향/, 'survey'], [/발굴|유물|화석|채굴|곡괭이|굴착/, 'dig'], [/연주|악기|선율|노래|곡을|합창|공연|피리|북을/, 'play'],
    [/그림|붓|채색|드로잉|스케치|도안/, 'paint'], [/조각|끌로|석상|조형/, 'sculpt'], [/춤|무용|스텝/, 'dance'], [/구조[하한대]|긴급 구조|구출|부축|들어 올/, 'rescue'],
    [/안내|인도|신호|호각|선도|지휘/, 'guide'], [/치료|붕대|응급|간호|처치/, 'tend'], [/기록|필사|문서|서류|집필|편찬|장부/, 'write'], [/연설|선언|홍보|설교|외쳐|선포/, 'orate'], [/거래|흥정|판매|구매|경매|계약|대출|투자|오르(?![며게고는다])|환전|중개/, 'trade']];
  var WORK_KIND = { gather: 'harvest', craft: 'hammer', econ: 'trade', research: 'inspect', social: 'guide', art: 'play' };
  var SWING = { slash: 'arc', stab: 'line', smash: 'arc', thrust: 'line', shoot: 'arrow', bolt: 'burst', tome: 'circle', shove: 'fistB', punch: 'fist' };
  var ST = { aF: 40, eF: 30, aB: 10, eB: 30, hF: 10, kF: -8, hB: -10, kB: -6 }, KN = { dy: 6, hF: 70, kF: -110, hB: -20, kB: -100, lean: 16 }; // stance; kneel

  function mix() { var o = {}, i, k; for (i = 0; i < arguments.length; i++) for (k in arguments[i]) o[k] = arguments[i][k]; return o; }
  function pk(f, i, o) { var p = mix(f[Math.min(i, f.length - 1)], o); p.smear = null; return p; } // a pose sampled from a baked attack
  // the archetypes a skill fits, best first, then related ones to fall back on when the job's other skills took them
  function classify(s, fx, job, base) {
    var t = s.name + ' ' + (s.desc || ''), melee = R.KIND[base] === 'melee', out = [], m, i,
      work = job.kind === 'special' || /gather|craft|econ|research|social|art/.test(fx.utilKind || '');
    function add(a) { if (a === 'shot' && /^(slash|smash|thrust|shove)$/.test(base)) a = 'power'; if (out.indexOf(a) < 0) out.push(a); } // A.shot draws power for these
    if (work) {
      for (i = 0; i < WORK.length; i++) if (WORK[i][0].test(t)) add(WORK[i][1]);
      if (!fx.S && !out.length) add(WORK_KIND[fx.utilKind] || 'inspect');
    }
    if (!work || fx.S) {
      if (fx.teleport) add('blink');
      if ((fx.dash || /돌진|돌격|질주|파고들/.test(t)) && !fx.projectile) add('dash');
      if (melee && /연타|난타|연격|난무|연속 찌르|연속 베/.test(t)) add('flurry');
      if (fx.launch || /올려 베|올려 치|어퍼|띄워/.test(t)) add('uppercut');
      if (/도약|뛰어올라|점프|낙하하|공중으로|솟구쳐/.test(t)) add('leap');
      if (fx.summon || /소환/.test(t)) add('summon');
      if (fx.trap || fx.deploy || fx.zone || /덫|설치|장판|함정|토템|포탑|결계를/.test(t)) add('place');
      if (fx.healS || fx.healPct || fx.hot || fx.revive || fx.cleanse || /치유|회복시|부활|정화/.test(t)) add('heal');
      if (fx.taunt || /도발|포효|함성|위협/.test(t)) add('roar');
      if (fx.stealth || /은신|연막|모습을 감/.test(t)) add('vanish');
      if (fx.pull || /끌어당|갈고리|사슬로/.test(t)) add('hook');
      if (fx.projectile) add(fx.hits > 1 || /연사|난사|속사|부채꼴|화살비|일제|연발/.test(t) ? 'barrage' : 'shot');
      m = (fx.mods || []).some(function (d) { return d.key === 'dmgTaken' && d.v < 0; });
      if (m || fx.shieldPct || fx.shieldPctMP || fx.invuln || fx.undying || /보호막|방벽|막아|흘려|패링|방어 태세|버티/.test(t)) add('ward');
      if (fx.radius) add(melee && base !== 'punch' ? (/지면|땅|대지|충격파|내리찍|내려찍|지진/.test(t) ? 'slam' : 'whirl') : melee ? 'slam' : 'nova');
      if (!fx.S) add('rally');
      else { if (melee && /후리기|쓸어|휩쓸|회전/.test(t)) add('whirl'); add(melee ? (fx.range > 2.5 || fx.cone || /광역|넓게|전방/.test(t) ? 'sweep' : 'power') : 'shot'); }
    }
    ALT[out[0]].forEach(add);
    return out;
  }
  var ALT = { power: ['sweep', 'dash'], sweep: ['whirl', 'power'], whirl: ['sweep', 'slam'], slam: ['leap', 'uppercut'], dash: ['power', 'leap'], uppercut: ['leap', 'power'],
    leap: ['slam', 'dash'], flurry: ['power', 'dash'], shot: ['barrage', 'leap'], barrage: ['shot', 'nova'], nova: ['shot', 'rally'], summon: ['rally', 'nova'], place: ['shot', 'nova'],
    heal: ['ward', 'rally'], ward: ['rally', 'heal'], roar: ['rally', 'slam'], vanish: ['blink', 'dash'], hook: ['dash', 'shot'], rally: ['ward', 'nova'], blink: ['vanish', 'dash'],
    till: ['sow', 'dig'], dig: ['harvest', 'carry'], sow: ['till', 'tend'], harvest: ['carry', 'sow'], hammer: ['repair', 'sculpt'], stir: ['inspect', 'carry'], repair: ['hammer', 'inspect'],
    inspect: ['write', 'survey'], trade: ['write', 'orate'], carry: ['trade', 'harvest'], map: ['survey', 'write'], survey: ['map', 'inspect'], play: ['dance', 'orate'],
    paint: ['sculpt', 'inspect'], sculpt: ['hammer', 'paint'], dance: ['play', 'orate'], rescue: ['tend', 'carry'], guide: ['orate', 'survey'], tend: ['rescue', 'stir'],
    write: ['orate', 'inspect'], orate: ['guide', 'write'] };
  // a job's three actives never share a motion: in slot order, each takes its best archetype the earlier slots left free
  var DRAGON = { 'dragon_tamer.a2': 'rally', 'dragon_tamer.a3': 'ward', 'dragon_tamer2.a3': 'ward', 'dragon_tamer3.a1': 'slam', 'dragon_tamer3.a2': 'rally', 'dragon_tamer3.a3': 'shot' }; // the tamer only gives the sign: what the words describe, the dragon does
  function archOf(s, base) {
    var n = /^(.*)\.a([123])$/.exec(s.id || ''), p = n && n[1], k = p + ':' + base, J; // p: the job, or one stage of the dragon's
    function c(x) { return classify(x, O.skillparse.get(x), O.prog.jobById[x.job] || {}, base); }
    if (DRAGON[s.id]) return DRAGON[s.id];
    if (!n || !byId[p + '.a1'] || !byId[p + '.a2'] || !byId[p + '.a3']) return c(s)[0];
    if (!JOB[k]) { J = JOB[k] = []; [1, 2, 3].forEach(function (a) { var l = c(byId[p + '.a' + a]); J.push(l.filter(function (x) { return J.indexOf(x) < 0; })[0] || l[0]); }); }
    return JOB[k][n[2] - 1];
  }

  // archetypes: c = 4 cast keys (t 0, .35, .7, 1), r = 4 release keys (t .15 strike, .35, .6, 1) or rk = a full release key list
  var A = {
    power: function (v) { var f = v.P; return { c: [v.st, pk(f, 1), pk(f, 3, { glow: 1 }), pk(f, 3, { glow: v.g, lean: f[3].lean * 1.3, dy: (f[3].dy || 0) - 1 })],
      r: [pk(f, 5, { glow: v.g, slide: (f[5].slide || 0) + v.kb }), pk(f, 7, { slide: (f[7].slide || 0) + v.kb }), pk(f, 9), v.st] }; },
    sweep: function (v) { var f = v.Q; return { c: [v.st, pk(f, 1), pk(f, 3, { glow: 1, lean: f[3].lean * 1.2 }), pk(f, 3, { glow: v.g, lean: f[3].lean * 1.4, slide: -2 })],
      r: [pk(f, 5, { glow: v.g, slide: 6 + v.kb, lean: f[5].lean * 1.3 }), pk(f, 7, { slide: 7 + v.kb }), pk(f, 9, { slide: 4 }), v.st] }; },
    whirl: function (v) { var lo = { lean: -8, aF: 60, eF: 20, w: 20, aB: -30, eB: 20, hF: 20, kF: -20, hB: -20, kB: -14, dy: 1 };
      return { c: [v.st, lo, mix(lo, { w: -10, glow: 1, dy: 2 }), mix(lo, { w: -16, glow: v.g, dy: 2, lean: -10 })],
        r: [{ lean: 14, aF: 110, eF: 4, w: 340, aB: 100, eB: 10, hF: 30, kF: -26, hB: -30, kB: -14, glow: v.g }, { lean: 16, aF: 80, eF: 0, w: 740, aB: 96, eB: 10, hF: 30, kF: -26, hB: -30, kB: -14 },
          { lean: 8, aF: 50, eF: 20, w: 770, aB: 40, eB: 24, hF: 18, kF: -16, hB: -16, kB: -12 }, mix(v.st, { w: 780 })], sw: 'arc' }; },
    slam: function (v) { var up = { aF: 180, aB: 170, w: 200, eF: 4, eB: 10, lean: -10, dy: -1, hF: 14, hB: -14 };
      return { c: [v.st, up, mix(up, { aF: 186, aB: 176, w: 206, lean: -14, tilt: -6, dy: -5, hF: 40, kF: -70, hB: 10, kB: -60, glow: 1 }), mix(up, { aF: 188, aB: 178, w: 208, lean: -16, tilt: -6, dy: -8, hF: 44, kF: -80, hB: 14, kB: -70, glow: v.g })],
        r: [{ lean: 30, tilt: 6, aF: 50, eF: 0, w: 40, aB: 46, eB: 8, hF: 40, kF: -60, hB: -34, kB: -58, dy: 4, glow: v.g }, { lean: 28, aF: 46, eF: 0, w: 34, aB: 42, eB: 8, hF: 40, kF: -62, hB: -34, kB: -60, dy: 4 },
          { lean: 12, aF: 40, eF: 18, w: 50, aB: 34, eB: 22, hF: 20, kF: -26, hB: -20, kB: -22, dy: 1 }, v.st], sw: v.base === 'punch' ? 'fist' : 'arc' }; },
    dash: function (v) { var sh = v.sh ? { aB: 96, eB: 0, shieldUp: 1 } : { aB: -30, eB: 40 }, rush = mix({ lean: 34, aF: 96, eF: 4, w: 92, hF: 62, kF: -10, hB: -48, kB: 0, slide: 6, glow: 1 }, sh);
      return { c: [v.st, { lean: 22, aF: 50, eF: 40, w: 80, aB: 20, eB: 60, hF: 30, kF: -50, hB: -20, kB: -40, dy: 3, slide: -2 }, rush, mix(rush, { lean: 36, slide: 8, glow: v.g })],
        r: [mix({ lean: 30, aF: 110, eF: 0, w: 60, hF: 50, kF: -20, hB: -40, kB: -6, slide: 10 + v.kb, glow: v.g }, sh), mix({ lean: 24, aF: 90, eF: 6, w: 30, hF: 46, kF: -22, hB: -38, kB: -8, slide: 10 + v.kb }, sh),
          { lean: 12, aF: 50, eF: 24, w: 70, aB: -10, eB: 24, hF: 24, kF: -18, hB: -20, kB: -12, slide: 6 }, v.st], sw: v.sh ? 'fistB' : v.base === 'thrust' || v.base === 'stab' ? 'line' : v.base === 'punch' ? 'fist' : 'arc' }; },
    uppercut: function (v) { var lo = { lean: 20, aF: 10, eF: 60, w: -20, aB: 30, eB: 60, hF: 34, kF: -56, hB: -18, kB: -44, dy: 4 };
      return { c: [v.st, lo, mix(lo, { glow: 1, dy: 5 }), mix(lo, { glow: v.g, dy: 5, lean: 24 })],
        r: [{ lean: -12, tilt: -8, aF: 172, eF: 6, w: 170, aB: 30, eB: 40, hF: 22, kF: -6, hB: -28, kB: -2, dy: -5, glow: v.g }, { lean: -10, aF: 176, eF: 6, w: 180, aB: 30, eB: 40, hF: 30, kF: -40, kB: -40, dy: -6 },
          { lean: 6, aF: 60, eF: 24, w: 80, aB: 20, eB: 30, hF: 20, kF: -30, hB: -16, kB: -24, dy: 1 }, v.st], sw: v.base === 'punch' ? 'fist' : 'arc' }; },
    leap: function (v) { var air = { lean: -8, aF: 170, eF: 10, w: 190, aB: 150, eB: 20, hF: 56, kF: -96, hB: 20, kB: -86, dy: -10, glow: 1 };
      return { c: [v.st, { lean: 20, hF: 44, kF: -80, hB: -24, kB: -70, aF: 40, eF: 40, w: 90, aB: 10, eB: 40, dy: 5 }, air, mix(air, { dy: -13, glow: v.g })],
        r: [{ lean: 30, aF: 60, eF: 0, w: 46, aB: 56, eB: 10, hF: 42, kF: -60, hB: -34, kB: -58, dy: 3, slide: 4, glow: v.g }, { lean: 28, aF: 56, eF: 0, w: 40, aB: 52, eB: 10, hF: 42, kF: -62, hB: -34, kB: -60, dy: 4, slide: 4 },
          { lean: 12, aF: 50, eF: 22, w: 64, aB: 20, eB: 24, hF: 20, kF: -18, hB: -18, kB: -12, dy: 1, slide: 2 }, v.st], sw: SWING[v.base] }; },
    shot: function (v) {
      if (v.base === 'shoot') { var dr = { aF: 90, eF: 0, aB: 86, eB: 154, bow: 1, lean: -6, tilt: -3, hF: 16, kF: -10, hB: -16, kB: -8 }; // a long charged draw: aim, tension, release, recoil
        return { c: [v.st, { aF: 88, eF: 0, aB: 60, eB: 120, bow: 0.5, lean: -2, hF: 14, hB: -14 }, mix(dr, { glow: 1 }), mix(dr, { aF: 92, aB: 88, eB: 158, lean: -8, tilt: -4, glow: v.g, slide: -1 })],
          r: [{ aF: 92, eF: 0, aB: 40, eB: 30, lean: -12, tilt: -4, hF: 14, hB: -16, slide: -3 - v.kb, glow: v.g }, { aF: 98, eF: 6, aB: 22, eB: 30, lean: -8, hF: 12, hB: -12, slide: -3 }, { aF: 84, eF: 6, aB: 16, eB: 30, lean: -2, slide: -1 }, v.st], sw: 'arrow' }; }
      if (v.base === 'bolt' || v.base === 'tome' || v.base === 'punch') { var bk = v.base === 'tome', hi = bk ? { aF: 84, eF: 54, w: 104, open: 1, aB: 140, eB: 20 } : v.base === 'punch' ? { aF: 20, eF: 110, aB: 20, eB: 110, hF: 20, kF: -30, hB: -20, kB: -26, dy: 2 } : { aF: 140, eF: 4, w: 178, aB: 130, eB: 10, dy: -1 };
        var go = bk ? { aF: 86, eF: 50, w: 100, open: 1, aB: 94, eB: 0 } : v.base === 'punch' ? { aF: 92, eF: 0, aB: 90, eB: 0, hF: 30, kF: -20, hB: -26, kB: -8 } : { aF: 96, eF: 0, w: 96, aB: 70, eB: 10, hF: 20, kF: -8, hB: -20 };
        return { c: [v.st, mix(hi, { glow: 1, lean: -2 }), mix(hi, { glow: 2, lean: -6 }), mix(hi, { glow: 3, lean: -9 })],
          r: [mix(go, { glow: 3, lean: 12, slide: 1 + v.kb * 0.5 }), mix(go, { glow: 2, lean: 10, slide: 1 }), mix(v.st, { glow: 0, lean: 3 }), v.st], sw: SWING[v.base] }; }
      if (v.base === 'stab') return { c: [v.st, { lean: -6, aF: 200, eF: 30, w: 220, aB: 40, eB: 40, hF: 16, kF: -14, hB: -20, kB: -10 }, { lean: -8, aF: 204, eF: 26, w: 224, aB: 40, eB: 40, hF: 16, kF: -14, hB: -20, kB: -10, glow: 1 }, { lean: -10, aF: 206, eF: 24, w: 226, aB: 44, eB: 40, hF: 18, kF: -16, hB: -22, kB: -12, glow: v.g }],
        r: [{ lean: 20, aF: 80, eF: 0, w: 80, aB: -20, eB: 40, hF: 34, kF: -16, hB: -28, kB: -6, slide: 2, glow: v.g }, { lean: 18, aF: 70, eF: 10, w: 70, aB: -16, eB: 40, hF: 32, kF: -16, hB: -26, slide: 2 }, { lean: 10, aF: 50, eF: 50, w: 96, slide: 1 }, v.st], sw: 'line' };
      return A.power(v);
    },
    barrage: function (v) {
      if (v.base === 'shoot') { var dw = { aF: 90, eF: 0, aB: 86, eB: 152, bow: 1, lean: -4 }, rl = { aF: 90, eF: 0, aB: 44, eB: 40, bow: 0, lean: -6, slide: -1 };
        return { c: [v.st, mix(dw, { bow: 0.5 }), mix(dw, { glow: 1 }), mix(dw, { glow: v.g, lean: -6 })], rk: [[0, mix(dw, { glow: v.g })], [0.12, rl, 'arrow'], [0.24, dw], [0.36, rl, 'arrow'], [0.48, dw], [0.6, mix(rl, { slide: -2 }), 'arrow'], [1, v.st]] }; }
      var pull = { aF: 60, eF: 60, w: 130, aB: 40, eB: 60, lean: -4, glow: 2 }, push = { aF: 96, eF: 0, w: 96, aB: 30, eB: 50, lean: 10, glow: 3, slide: 1 }, sw = v.base === 'stab' ? 'line' : 'burst';
      return { c: [v.st, pull, mix(pull, { glow: 3 }), mix(pull, { glow: 3, lean: -6 })], rk: [[0, pull], [0.12, push, sw], [0.24, pull], [0.36, mix(push, { aF: 100, aB: 96, eB: 0 }), sw], [0.48, pull], [0.6, push, sw], [1, v.st]] };
    },
    flurry: function (v) { var a = v.A, b = v.B, sa = SWING[v.base], sb = v.base === 'punch' ? 'fistB' : sa; // three alternating blows
      return { c: [v.st, pk(a, 1), pk(a, 3, { glow: 1 }), pk(a, 3, { glow: v.g })], rk: [[0, a[3]], [0.12, pk(a, 5, { glow: v.g }), sa], [0.24, pk(b, 3)], [0.36, pk(b, 5, { glow: v.g }), sb], [0.48, pk(a, 3)], [0.6, pk(a, 5, { glow: v.g, slide: 3 + v.kb }), sa], [0.8, pk(a, 9)], [1, v.st]] }; },
    nova: function (v) { return { c: [v.st, { aF: 30, eF: 100, aB: 30, eB: 100, lean: 6, glow: 1, dy: 1 }, { aF: 110, eF: 30, aB: 100, eB: 30, glow: 2, lean: -2 }, { aF: 172, eF: 4, aB: 164, eB: 4, glow: 3, lean: -8, tilt: -8, dy: -2 }],
      r: [{ aF: 120, eF: 0, aB: 112, eB: 0, glow: 3, lean: 6, hF: 20, kF: -16, hB: -20, kB: -12, dy: 1 }, { aF: 110, eF: 6, aB: 100, eB: 6, glow: 2, lean: 5 }, { aF: 50, eF: 30, aB: 40, eB: 30, lean: 1 }, v.st], sw: 'burst' }; },
    summon: function (v) { return { c: [v.st, { aF: 40, eF: 20, w: 60, aB: 30, eB: 30, lean: 12, glow: 1, hF: 16, kF: -24, hB: -14, kB: -18 }, { aF: 60, eF: 10, w: 70, aB: 60, eB: 10, lean: 16, glow: 2, hF: 18, kF: -26, hB: -14, kB: -20 }, { aF: 174, eF: -4, w: 182, aB: 164, eB: 0, glow: 3, lean: -8, dy: -1 }],
      r: [{ aF: 110, eF: 0, w: 110, aB: 104, eB: 0, glow: 3, lean: 12, hF: 20, hB: -20 }, { aF: 106, eF: 2, w: 108, aB: 100, eB: 2, glow: 2, lean: 11 }, { aF: 54, eF: 20, w: 150, aB: 30, eB: 20, lean: 2 }, v.st], sw: 'burst' }; },
    place: function (v) { var lo = { lean: 34, hF: 70, kF: -112, hB: -22, kB: -104, aF: 20, eF: 4, aB: 10, eB: 30, dy: 6 };
      return { c: [v.st, { lean: 22, hF: 60, kF: -100, hB: -20, kB: -90, aF: 40, eF: 30, aB: 20, eB: 40, dy: 5 }, mix(lo, { glow: 1 }), mix(lo, { glow: v.g })],
        r: [mix(lo, { aF: 30, glow: v.g }), { lean: 24, hF: 60, kF: -90, hB: -20, kB: -80, aF: 50, eF: 30, aB: 20, eB: 30, dy: 4 }, { lean: 6, hF: 14, kF: -12, hB: -12, kB: -8, aF: 30, eF: 30, aB: 10, eB: 30, slide: -2 }, v.st], sw: 'burst' }; },
    heal: function (v) { return { c: [v.st, { aF: 62, eF: 122, aB: 62, eB: 124, lean: 6, tilt: 8, glow: 1 }, { aF: 110, eF: 40, aB: 104, eB: 40, tilt: 2, glow: 2 }, { aF: 150, eF: 10, aB: 142, eB: 10, lean: -6, tilt: -8, glow: 3, dy: -1 }],
      r: [{ aF: 124, eF: 0, aB: 116, eB: 0, lean: -2, glow: 3 }, { aF: 120, eF: 4, aB: 112, eB: 4, lean: -2, glow: 2 }, { aF: 50, eF: 30, aB: 40, eB: 30, lean: 1 }, v.st], sw: 'burst' }; },
    ward: function (v) { var g = { lean: -4, aF: 75, eF: 70, w: 170, aB: 70, eB: 40, shieldUp: 1, hF: 18, kF: -25, hB: -18, kB: -25 };
      return { c: [v.st, { lean: 2, aF: 50, eF: 50, w: 120, aB: 40, eB: 50, shieldUp: 1, hF: 12, kF: -14, hB: -12, kB: -12 }, mix(g, { glow: 1 }), mix(g, { lean: -6, aF: 78, eF: 66, aB: 74, eB: 36, kF: -32, kB: -30, glow: v.g, dy: 1 })],
        r: [mix(g, { lean: 4, aF: 92, eF: 30, w: 150, aB: 92, eB: 10, glow: v.g, slide: 1 }), mix(g, { glow: 1 }), { lean: 2, aF: 50, eF: 40, w: 110, aB: 40, eB: 40, hF: 12, kF: -12, hB: -12, kB: -10 }, v.st], sw: 'burst' }; },
    roar: function (v) { return { c: [v.st, { lean: -10, tilt: -8, aF: 30, eF: 60, aB: 30, eB: 60, hF: 14, hB: -14 }, { lean: -6, tilt: -10, aF: 120, eF: 10, aB: 120, eB: 10, hF: 20, kF: -20, hB: -20, kB: -16 }, { lean: -14, tilt: -16, aF: 130, eF: 6, aB: 130, eB: 6, hF: 24, kF: -26, hB: -22, kB: -20, glow: v.g }],
      r: [{ lean: 12, tilt: 6, aF: 100, eF: 30, aB: 100, eB: 30, hF: 30, kF: -30, hB: -24, kB: -20, dy: 1, glow: v.g, slide: 1 }, { lean: 10, tilt: 4, aF: 96, eF: 30, aB: 96, eB: 30, hF: 28, kF: -28, hB: -22, kB: -18, dy: 1 }, { lean: 2, aF: 40, eF: 30, aB: 20, eB: 30 }, v.st], sw: 'burst' }; },
    vanish: function (v) { var lo = { lean: 26, aF: 60, eF: 90, aB: 40, eB: 90, hF: 50, kF: -90, hB: -14, kB: -80, dy: 6 };
      return { c: [v.st, { lean: 16, hF: 34, kF: -56, hB: -20, kB: -46, aF: 60, eF: 60, aB: 30, eB: 60, dy: 3 }, { lean: 20, aF: 150, eF: 30, aB: 110, eB: 40, hF: 40, kF: -70, hB: -16, kB: -60, dy: 4, glow: 1 }, mix(lo, { glow: v.g })],
        r: [mix(lo, { aF: 100, eF: 20, glow: v.g }), lo, { lean: 10, hF: 20, kF: -24, hB: -16, kB: -20, aF: 40, eF: 50, aB: 20, eB: 50, dy: 1 }, v.st], sw: 'burst' }; },
    hook: function (v) { return { c: [v.st, { lean: -6, aF: 190, eF: 20, w: 210, aB: 30, eB: 40, hF: 14, hB: -18 }, { lean: -10, aF: 200, eF: 20, w: 220, aB: 30, eB: 40, hF: 14, hB: -18, glow: 1 }, { lean: -12, aF: 204, eF: 18, w: 224, aB: 34, eB: 40, hF: 16, hB: -20, glow: v.g }],
      r: [{ lean: 20, aF: 90, eF: 0, w: 90, aB: -10, eB: 40, hF: 30, kF: -14, hB: -26, slide: 2, glow: v.g }, { lean: -14, aF: 40, eF: 90, w: 110, aB: -20, eB: 60, hF: 10, kF: -20, hB: -30, kB: -20, slide: -2 }, { aF: 40, eF: 40, w: 80, slide: -1 }, v.st], sw: 'line' }; },
    rally: function (v) { var up = { aF: 170, eF: 6, w: 176, aB: 120, eB: 20, lean: -6, tilt: -6, dy: -1 };
      return { c: [v.st, { aF: 120, eF: 20, w: 150, aB: 40, eB: 40, lean: -2 }, mix(up, { glow: 1 }), mix(up, { aF: 178, aB: 130, eB: 16, lean: -8, tilt: -8, glow: v.g })],
        r: [{ aF: 150, eF: 0, w: 160, aB: 140, eB: 0, glow: v.g, lean: -4, dy: -2 }, { aF: 146, eF: 2, w: 158, aB: 130, eB: 6, glow: 2, lean: -4, dy: -1 }, { aF: 60, eF: 24, w: 100, aB: 30, eB: 30, lean: 1 }, v.st], sw: 'burst' }; },
    blink: function (v) { var lo = { lean: 18, aF: 20, eF: 80, aB: 10, eB: 80, hF: 40, kF: -70, hB: -16, kB: -60, dy: 5, glow: 3 };
      return { c: [v.st, { lean: 14, aF: 30, eF: 60, aB: 20, eB: 60, hF: 30, kF: -50, hB: -20, kB: -40, dy: 3, glow: 2 }, lo, lo],
        r: [{ lean: -4, aF: 120, eF: 10, aB: 110, eB: 10, hF: 10, kF: -4, hB: -10, kB: -4, dy: -2, glow: 3 }, { lean: 2, aF: 60, eF: 30, aB: 40, eB: 30, dy: -1, glow: 1 }, { lean: 4, hF: 12, kF: -12, hB: -12, kB: -8, aF: 30, eF: 30, aB: 10, eB: 30 }, v.st], sw: 'burst' }; },
    // ---- work motions (special jobs) ----
    till: function (v) { var top = { aF: 180, eF: 4, w: 200, aB: 170, eB: 10, lean: -10, tilt: -4, hF: 14, hB: -16 };
      return { c: [v.st, { aF: 120, eF: 20, w: 160, aB: 110, eB: 30, lean: -4 }, top, mix(top, { glow: v.g ? 1 : 0 })],
        r: [{ aF: 50, eF: 0, w: 20, aB: 44, eB: 8, lean: 30, hF: 36, kF: -40, hB: -30, kB: -36, dy: 2 }, { aF: 40, eF: 10, w: 0, aB: 36, eB: 12, lean: 22, hF: 30, kF: -30, hB: -26, kB: -28, dy: 1, slide: -1 }, { aF: 90, eF: 20, w: 120, aB: 80, eB: 30, lean: 4 }, v.st], sw: 'arc' }; },
    dig: function (v) { var top = { aF: 190, eF: 4, w: 210, aB: 180, eB: 10, lean: -6, hF: 30, kF: -40, hB: -20, kB: -30, dy: 2 };
      return { c: [v.st, mix(KN, { aF: 100, eF: 30, w: 140, aB: 90, eB: 30 }), top, top],
        rk: [[0, top], [0.14, { aF: 50, eF: 0, w: 30, aB: 46, eB: 8, lean: 34, hF: 40, kF: -60, hB: -26, kB: -50, dy: 4 }, 'arc'], [0.34, top], [0.48, { aF: 50, eF: 0, w: 30, aB: 46, eB: 8, lean: 34, hF: 40, kF: -60, hB: -26, kB: -50, dy: 4 }, 'arc'], [0.75, mix(KN, { aF: 60, eF: 30, w: 80 })], [1, v.st]] }; },
    sow: function (v) { var toss = { aF: 130, eF: 0, aB: -20, eB: 60, lean: 6 };
      return { c: [v.st, { lean: 8, aB: -20, eB: 70, aF: 30, eF: 40 }, { lean: 4, aF: 60, eF: 20, aB: -24, eB: 60, glow: 1 }, { aF: 70, eF: 10, aB: -24, eB: 60, lean: 2, glow: 1 }],
        rk: [[0, { aF: 70, eF: 10, aB: -24, eB: 60, lean: 2 }], [0.15, mix(toss, { slide: 1 }), 'burst'], [0.35, { aF: 40, eF: 40, aB: -20, eB: 70, lean: 8, slide: 2 }], [0.5, mix(toss, { slide: 3 }), 'burst'], [0.75, { aF: 40, eF: 30, lean: 4, slide: 3 }], [1, v.st]] }; },
    harvest: function (v) { var back = { aF: 150, eF: 20, w: 260, aB: 120, eB: 30, lean: -10, hF: 24, kF: -30, hB: -18, kB: -24, dy: 2 };
      return { c: [v.st, { aF: 120, eF: 20, w: 240, aB: 100, eB: 30, lean: -6, dy: 1 }, back, mix(back, { glow: v.g ? 1 : 0 })],
        r: [{ aF: 60, eF: 0, w: 20, aB: 50, eB: 10, lean: 24, hF: 34, kF: -46, hB: -28, kB: -40, dy: 3, slide: 2, glow: v.g }, { aF: 40, eF: 10, w: -10, aB: 40, eB: 10, lean: 22, hF: 34, kF: -46, hB: -28, kB: -40, dy: 3, slide: 2 },
          { aF: 30, eF: 80, w: 60, aB: 70, eB: 110, lean: 10, dy: 1 }, v.st], sw: 'arc' }; },
    hammer: function (v) { var top = { aF: 184, eF: 6, w: 204, aB: 70, eB: 70, lean: -6, tilt: -4 }, hit = { aF: 70, eF: 0, w: 60, aB: 70, eB: 70, lean: 20, dy: 1 };
      return { c: [v.st, { aF: 120, eF: 30, w: 150, aB: 60, eB: 60, lean: 6 }, top, top],
        rk: [[0, top], [0.12, hit, 'arc'], [0.3, { aF: 120, eF: 20, w: 150, aB: 70, eB: 70, lean: 6 }], [0.42, top], [0.54, mix(hit, { glow: v.g || 1 }), 'arc'], [0.75, { aF: 90, eF: 20, w: 110, aB: 60, eB: 60, lean: 6 }], [1, v.st]] }; },
    stir: function (v) { var a = { lean: 14, aF: 70, eF: 60, aB: 60, eB: 60, tilt: 8 }, b = { lean: 16, aF: 90, eF: 30, aB: 80, eB: 40, tilt: 8 };
      return { c: [v.st, a, mix(b, { glow: 1 }), mix(a, { glow: 2 })], rk: [[0, mix(a, { glow: 2 })], [0.2, mix(b, { glow: 2 })], [0.4, mix(a, { glow: 2 })], [0.6, mix(b, { glow: 3 }), 'burst'], [1, v.st]] }; },
    repair: function (v) { var up = mix(KN, { aF: 100, eF: 20, w: 130, aB: 50, eB: 60 }), tap = mix(KN, { aF: 60, eF: 20, w: 70, aB: 50, eB: 60, lean: 22 });
      return { c: [v.st, mix(KN, { aF: 60, eF: 30, w: 80, aB: 50, eB: 60 }), up, up], rk: [[0, up], [0.15, tap, 'arc'], [0.3, up], [0.45, tap, 'arc'], [0.6, up], [0.75, tap, 'arc'], [1, v.st]] }; },
    inspect: function (v) { var eye = { aF: 150, eF: 156, aB: 20, eB: 60, lean: 12, tilt: 8 };
      return { c: [v.st, { aF: 120, eF: 140, aB: 10, eB: 30, lean: 4 }, eye, mix(eye, { glow: 1 })], r: [mix(eye, { lean: 14, tilt: 10, glow: 2 }), mix(eye, { aF: 146, eF: 150, lean: 10, tilt: 4, glow: 1 }), { aF: 60, eF: 40, lean: 2 }, v.st], sw: 'burst' }; },
    trade: function (v) { return { c: [v.st, { aB: -10, eB: 90, aF: 30, eF: 30, lean: 4, tilt: 6 }, { aF: 90, eF: 20, aB: 10, eB: 40, lean: 8 }, { aF: 96, eF: 10, aB: 10, eB: 40, lean: 10, glow: 1 }],
      r: [{ aF: 96, eF: 4, aB: 10, eB: 40, lean: 12, glow: 1 }, { aF: 80, eF: 20, aB: 10, eB: 40, lean: 14, tilt: 6 }, { aF: 40, eF: 30, lean: 4 }, v.st], sw: 'burst' }; },
    carry: function (v) { var held = { lean: 4, aF: 170, eF: 160, aB: 130, eB: 130 };
      return { c: [v.st, { dy: 4, lean: 20, aF: 60, eF: 90, aB: 60, eB: 90, hF: 30, kF: -50, hB: -20, kB: -40 }, { dy: 2, lean: 6, aF: 150, eF: 150, aB: 120, eB: 120 }, held],
        rk: [[0, held], [0.25, mix(held, { hF: 20, kF: -20, hB: -20 })], [0.5, mix(held, { hF: -20, hB: 20, kB: -20 })], [0.75, mix(held, { hF: 20, kF: -20, hB: -20 })], [1, v.st]] }; },
    map: function (v) { var hold = { aF: 80, eF: 60, aB: 84, eB: 60, tilt: 14, lean: 6 };
      return { c: [v.st, { aF: 70, eF: 70, aB: 70, eB: 70, tilt: 8, lean: 4 }, hold, hold], r: [{ aF: 100, eF: 0, aB: 80, eB: 60, tilt: 4, lean: 6, glow: 1 }, { aF: 96, eF: 4, aB: 80, eB: 60, tilt: 2, lean: 4 }, { aF: 60, eF: 40, aB: 40, eB: 40 }, v.st], sw: 'burst' }; },
    survey: function (v) { var brow = { aF: 160, eF: 150, aB: 10, eB: 30, lean: 8, tilt: -4 };
      return { c: [v.st, brow, mix(brow, { lean: 10, tilt: -8 }), mix(brow, { lean: 10, tilt: -8, glow: 1 })], r: [{ aF: 100, eF: 0, aB: 10, eB: 30, lean: 8, tilt: -2, glow: 1 }, { aF: 96, eF: 4, lean: 6 }, { aF: 50, eF: 30, lean: 2 }, v.st], sw: 'burst' }; },
    play: function (v) { var a = { aF: 60, eF: 100, aB: 70, eB: 100, lean: 4, glow: 2 }, b = { aF: 60, eF: 100, aB: 92, eB: 80, lean: -2 };
      return { c: [v.st, { aF: 60, eF: 100, aB: 80, eB: 90, lean: 2, tilt: 4 }, mix(b, { glow: 1 }), b],
        rk: [[0, b], [0.15, a, 'burst'], [0.3, b], [0.45, a, 'burst'], [0.6, b], [0.75, { aF: 120, eF: 30, aB: 110, eB: 30, glow: 3, lean: -6 }, 'burst'], [1, v.st]] }; },
    paint: function (v) { return { c: [v.st, { aF: 120, eF: 20, w: 150, aB: 30, eB: 40 }, { aF: 140, eF: 20, w: 170, aB: 30, eB: 40, glow: 1 }, { aF: 140, eF: 20, w: 170, aB: 30, eB: 40, glow: 1 }],
      rk: [[0, { aF: 140, eF: 20, w: 170, aB: 30, eB: 40 }], [0.2, { aF: 80, eF: 0, w: 60, lean: 10, glow: 2 }, 'arc'], [0.4, { aF: 140, eF: 20, w: 170, lean: 2 }], [0.6, { aF: 90, eF: 0, w: 70, lean: 12, glow: 3 }, 'arc'], [1, v.st]] }; },
    sculpt: function (v) { var up = { aB: 90, eB: 40, aF: 150, eF: 30, lean: 8 }, tap = { aB: 90, eB: 40, aF: 96, eF: 20, lean: 12 };
      return { c: [v.st, up, mix(up, { aF: 160, eF: 20 }), up], rk: [[0, up], [0.15, tap, 'fist'], [0.3, up], [0.45, tap, 'fist'], [0.7, { aF: 60, eF: 30, aB: 40, eB: 40, lean: -4, tilt: 4 }], [1, v.st]] }; },
    dance: function (v) { var a = { aF: 140, eF: 20, aB: 60, eB: 30, lean: 8, tilt: -6, hF: 30, kF: -40, hB: -10 }, b = { aF: 60, eF: 30, aB: 140, eB: 20, lean: -6, tilt: 6, hF: -10, hB: 30, kB: -40, dy: -1 };
      return { c: [v.st, a, b, a], rk: [[0, a], [0.2, b], [0.4, mix(a, { dy: -2 })], [0.6, mix(b, { glow: 2 }), 'burst'], [0.8, a], [1, v.st]] }; },
    rescue: function (v) { var reach = mix(KN, { lean: 30, aF: 40, eF: 20, aB: 40, eB: 20 });
      return { c: [v.st, reach, reach, mix(reach, { glow: v.g ? 1 : 0 })], r: [{ lean: -6, aF: 120, eF: 60, aB: 110, eB: 60, hF: 14, hB: -14 }, { lean: -4, aF: 116, eF: 60, aB: 106, eB: 60, hF: 12, hB: -12 }, { lean: 2, aF: 50, eF: 40, aB: 40, eB: 40 }, v.st] }; },
    guide: function (v) { var up = { aF: 170, eF: 10, aB: 10, eB: 30, lean: -2 }, pt = { aF: 100, eF: 0, aB: 10, eB: 30, lean: 6 };
      return { c: [v.st, up, mix(up, { aF: 176, lean: -4, tilt: -4 }), up], rk: [[0, up], [0.15, pt, 'burst'], [0.35, { aF: 150, eF: 10, aB: 10, eB: 30 }], [0.55, pt, 'burst'], [1, v.st]] }; },
    tend: function (v) { var k = mix(KN, { aF: 60, eF: 60, aB: 60, eB: 60, lean: 20 });
      return { c: [v.st, k, mix(k, { aF: 80, aB: 50 }), k], rk: [[0, k], [0.25, mix(k, { aF: 80, aB: 50 })], [0.5, mix(k, { aF: 50, aB: 80, glow: 1 })], [0.75, mix(k, { aF: 80, aB: 50, glow: 2 }), 'burst'], [1, v.st]] }; },
    write: function (v) { var a = { aF: 70, eF: 70, w: 104, open: 1, aB: 80, eB: 50, tilt: 10, lean: 6 };
      return { c: [v.st, mix(a, { aB: 60, eB: 60 }), mix(a, { glow: 1 }), a], rk: [[0, a], [0.2, mix(a, { aB: 84, eB: 46 })], [0.4, mix(a, { aB: 78, eB: 52 })], [0.6, mix(a, { aB: 86, eB: 44, glow: 2 }), 'circle'], [1, v.st]] }; },
    orate: function (v) { return { c: [v.st, { lean: -6, tilt: -6, aF: 60, eF: 40 }, { aF: 150, eF: 20, lean: -4, tilt: -8 }, { aF: 156, eF: 16, lean: -6, tilt: -8, glow: 1 }],
      r: [{ aF: 120, eF: 0, lean: 8, tilt: 2, glow: v.g || 1 }, { aF: 60, eF: 20, aB: 40, eB: 30, lean: 6 }, { aF: 40, eF: 30, lean: 2 }, v.st], sw: 'burst' }; },
    fish: function (v) { var back = { aF: 176, eF: 6, w: 236, aB: 164, eB: 14, lean: -12, tilt: -4, hF: 12, hB: -16 }, wait = { aF: 92, eF: 14, w: 84, aB: 84, eB: 22, lean: 6 }; // cast, wait for a bite, strike
      return { c: [v.st, { aF: 110, eF: 20, w: 150, aB: 100, eB: 30, lean: -4 }, back, back],
        rk: [[0, back], [0.12, { aF: 104, eF: 0, w: 96, aB: 96, eB: 8, lean: 16, hF: 22, kF: -18, hB: -20, kB: -12, slide: 1 }, 'arc'], [0.3, wait], [0.5, mix(wait, { aF: 86, w: 76, lean: 8 })], [0.62, wait],
          [0.78, { aF: 140, eF: 30, w: 150, aB: 130, eB: 44, lean: -16, tilt: -6, hF: 8, kF: -12, hB: -22, kB: -16, glow: 1 }], [1, v.st]] }; }
  };

  // per-skill identity: deterministic offsets from the skill id so no two skills move alike, scaled by the spec
  var JIT = { lean: 3, tilt: 3, aF: 7, eF: 6, aB: 7, eB: 6, hF: 5, kF: 5, hB: 5, kB: 5 };
  function jit(p, h, n) { var o = mix(p), k, r = h; for (k in JIT) if (typeof o[k] === 'number') { r = (r * 1103515245 + 12345 + n) >>> 0; o[k] += ((r >>> 8) % 1000 / 500 - 1) * JIT[k]; } return o; }
  function anims(id, weapon) {
    var base = R.base(weapon), key = 'sk:' + id + ':' + base;
    if (ANIM[key + ':r']) return key;
    if (!byId) byId = O.util.byId(O.DATA.skills);
    var s = byId[id] || { name: '', job: '' }, fx = O.skillparse.get(s), t = s.name + ' ' + (s.desc || ''), h = O.util.hash(id) >>> 0, i, gc = null;
    for (i = 0; i < EL.length; i++) if (EL[i][0].test(t)) { gc = EL[i][1]; break; }
    var v = vOf(base, h); v.kb = Math.min(4, (fx.kb || 0) * 1.5); v.g = (fx.cost && fx.cost.MP > 25) || fx.radius > 4 ? 3 : 2; v.sh = /방패|가드/.test(t);
    ARCH[id] = archOf(s, base);
    return compose(key, ARCH[id], v, h, gc, 1 + Math.min(1, fx.cast || 0) * 0.4); // longer casts wind up deeper
  }
  function compose(key, arch, v, h, gc, deep) {
    var d = A[arch](v), sw = d.sw || SWING[v.base];
    function prep(p, n) { var o = n && h ? jit(p, h, n) : mix(p); o.gc = gc; if (n && o.lean != null) o.lean *= deep; return o; }
    var c = d.c.map(prep);
    ANIM[key + ':c'] = { fps: 12, loop: false, frames: keys(10, [[0, c[0]], [0.35, c[1]], [0.7, c[2]], [1, c[3]]]) };
    var rk = d.rk ? d.rk.map(function (k, n) { return [k[0], prep(k[1], n === d.rk.length - 1 ? 0 : n + 5), k[2]]; })
      : [[0, c[3]], [0.15, prep(d.r[0], 5), sw], [0.35, prep(d.r[1], 6)], [0.6, prep(d.r[2], 7)], [1, prep(d.r[3], 0)]];
    rk[0] = [0, c[3]]; // the release starts exactly where the cast left off
    ANIM[key + ':r'] = { fps: 12, loop: false, frames: keys(12, rk) };
    return key;
  }
  function vOf(base, h) { var ch = R.CHAIN[base], fr = function (n) { return ANIM['atk_' + ch[n % 3]].frames; };
    return { base: base, st: R.STANCE[base] || ST, A: fr(0), B: fr(1), F: fr(2), P: fr(h), Q: fr(h >>> 3), kb: 0, g: 2, sh: false }; }
  // life actions: gathering nodes and crafting play the same work motions, without a skill behind them
  var NODE = { farmplot: 'till', sapling: 'sow', herb: 'harvest', tree: 'harvest', livestock: 'tend', livestock_wild: 'tend', injured: 'rescue', ore: 'dig', crystal: 'dig', obsidian: 'dig',
    meteor: 'dig', stone: 'dig', debris: 'dig', voidshard: 'dig', fossil: 'dig', relic: 'dig', bone: 'dig', rune: 'inspect', clue: 'inspect', memory: 'inspect', shadow: 'inspect', anomaly: 'inspect',
    gate: 'inspect', scenic: 'paint', acro: 'survey', cloud: 'survey', docs: 'write', score: 'write', tradegoods: 'carry', gamble: 'trade', blackstall: 'trade', fire: 'stir', fish: 'fish', ice: 'dig', scrap: 'dig',
    windcrystal: 'dig', mushroom: 'tend', shell: 'tend', pearl: 'tend', cactus: 'harvest', coral: 'harvest', seaweed: 'harvest', stage: 'play', telescope: 'inspect',
    gaolwork: 'carry', gaollock: 'inspect', gaolbars: 'dig', gaoldrain: 'dig', gaolhole: 'survey', gaolhatch: 'survey', gaolwindow: 'trade', gaollever: 'repair', gaolkeys: 'harvest', gaollocker: 'inspect', gaolvault: 'inspect', gaolwall: 'inspect',
    gaolboat: 'survey', gaolscrawl: 'inspect', gaolsecret: 'inspect', gaolballoon: 'guide', gaolrail: 'survey', gaolshackle: 'repair', gaoltide: 'survey', gaolcache: 'dig' };
  function work(arch, weapon) { var base = R.base(weapon), key = 'wk:' + arch + ':' + base; return ANIM[key + ':r'] ? key : compose(key, arch, vOf(base, 0), 0, null, 1); }
  return { anims: anims, work: work, forNode: function (type) { return NODE[type] || 'harvest'; }, arch: function (id) { return ARCH[id]; }, NODE: NODE };
})();
