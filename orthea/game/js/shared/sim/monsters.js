// Monster species classification (body/ecology/element from the plan's names) and final stats (v2.63 XVII §6~8).
var O = globalThis.O || (globalThis.O = {});

O.monsters = (function () {
  var T = O.DATA.T, W = O.DATA.world;
  var byId = O.util.byId(W.monsters);
  var cache = {};
  var BODY = [
    ['boss_dragon', /천상룡|디멘션 드래곤|레서 드래곤|드래곤|와이번|드레이크/], ['serpent', /히드라|다두사|파이톤|뱀장어|뱀|라미아|데스 웜|웜/],
    ['kraken', /크라켄|옥토퍼스|스퀴드|레비아탄/], ['titan', /티폰|거인|자이언트(?! 배트| 켈프| 트리거| 옥토퍼스| 스퀴드)|키클롭스|베히모스|미노타우로스|예티|트롤/],
    ['core', /아틀란티스의 심장|파괴신|절대공허|마력핵/], ['slime', /슬라임|젤리|슬러지/], ['golem', /골렘|오토마톤|자동인형|봇|가고일|수호자|가디언|가드(?! 스켈레톤)|나이트(?!메어)|기사/],
    ['ghost', /유령|망령|영혼|팬텀|레이스|스펙터|환영|화신|미라지|정령|스피릿|엘리멘탈|임프|실피드|세이렌|네레이드|수호천사|천사/],
    ['undead', /스켈레톤|좀비|미라|데스나이트|컬티스트|이단자|사제|교관/],
    ['bird', /호크|레이븐|배트|박쥐|하피|그리폰|페가수스|버터플라이|페어리|스프라이트|아쿠아 스피릿/],
    ['plant', /부시|덩굴|엔트|블룸|트리거|스포어|해초|아네모네|스케어크로우|식물/], ['bug', /스콜피온|거미|스파이더|크롤러|리치|토드|모스터/],
    ['fish', /크랩|샤크|피쉬|파이크|아귀|쉘|텀블러|괴물/], ['beast', /보어|울프|늑대|타이거|판테르|레오파드|하운드|혼드 불|고트|랫|쥐|리자드|살라만다|몰러|불|맹수/],
    ['humanoid', /도둑|도적단|고블린|오크|용병|밀수꾼|소매치기|파괴범|도굴꾼|고트맨|친위대|파수꾼|시민|추종자|트로글다이트|록 페이커|록 슬레이어|스토커/]
  ];
  var ECO = [
    ['night', /고블린 정찰병|공허|추종자|시공이 뒤틀린|디멘션 왜퍼/],
    ['giant', /히드라|드래곤|레비아탄|베히모스|크라켄|티폰|다두사|파이톤|와이번|드레이크|천상룡|심장|파괴신|거인|자이언트 옥토퍼스|자이언트 스퀴드|미노타우로스/],
    ['heavy', /골렘|크랩|오토마톤|봇|자동인형|가고일|텀블러|쉘|키클롭스|스톤|록키|바위 껍질|나이트|기사|가드(?! 스켈레톤)|수호자|가디언|오닉스/],
    ['flying', /하피|그리폰|레이스|스토커|배트|박쥐|호크|레이븐|페가수스|버터플라이|페어리|실피드|스프라이트/],
    ['undead', /스켈레톤|좀비|망령|영혼|유령|팬텀|스펙터|데스나이트|미라|리치|정령|세이렌|엘리멘탈|임프|화신|미라지|환영|스피릿|천사|사제|이단자|컬티스트/]
  ];
  var ELEM = [['fire', /파이어|마그마|라바|볼케이노|인페르노|화산|썬 파이어|살라만다|포지|스미스/], ['ice', /프로스트|아이스|스노우|글레이셜|빙결|블리자드|보레아스/],
    ['poison', /포이즌|맹독|독|블라이트|베네눔|역병|슬러지/], ['dark', /섀도우|다크|암흑|그림자|어비스|블라인드|공허|추종자|데스/], ['holy', /수호천사|썬 |라이트|천사|사제 영혼/],
    ['water', /아쿠아|워터|리버|샤크|크랩|세이렌|네레이드|코랄|켈프/], ['wind', /윈드|토네이도|스카이|에어|클라우드|템페스트|폭풍|스톰/], ['earth', /스톤|록|샌드|머드|데저트|바위|암석|테라/],
    ['crystal', /크리스탈|수정|프리즘|레인보우|루미너스|결정/]];
  var PALETTE = { fire: ['#ff6a2b', '#ffc04a', '#7a1d0a'], ice: ['#9be7ff', '#e8fbff', '#3a7bbf'], poison: ['#7bd44a', '#c6ff7a', '#3d5e1f'],
    dark: ['#5b3d8a', '#a37bd8', '#1e1430'], holy: ['#fff1a8', '#ffffff', '#c9a338'], water: ['#4aa8ff', '#a8dcff', '#1d4f8a'],
    wind: ['#c8f0ff', '#ffffff', '#6aa6c8'], earth: ['#a4825a', '#d8bf8f', '#5a4128'], crystal: ['#d68cff', '#f2d4ff', '#6a2c9a'],
    none: ['#b07a50', '#e0b48a', '#5a3a22'] };

  function classify(name) {
    if (cache[name]) return cache[name];
    var body = 'beast', eco = 'standard', elem = 'none';
    for (var i = 0; i < BODY.length; i++) if (BODY[i][1].test(name)) { body = BODY[i][0]; break; }
    for (var j = 0; j < ECO.length; j++) if (ECO[j][1].test(name)) { eco = ECO[j][0]; break; }
    for (var k = 0; k < ELEM.length; k++) if (ELEM[k][1].test(name)) { elem = ELEM[k][0]; break; }
    var flying = body === 'bird' || body === 'ghost' || /드래곤|와이번|드레이크|천상룡|크라켄|레이스/.test(name);
    var ranged = /메이지|사제|컬티스트|정령|엘리멘탈|임프|스포어|블룸|세이렌|가고일|궁수|이단자|아귀|스톤 슬라임|미라지|환영|레이스|교관|오토마톤|봇|추종자|절대공허/.test(name) || body === 'plant' && /블룸|스포어|아네모네/.test(name);
    var stationary = body === 'plant' && !/엔트|트리거|스케어크로우/.test(name) || body === 'core' && !/절대공허/.test(name);
    var beastlike = body === 'beast' || body === 'bird' || body === 'bug' || body === 'serpent';
    var c = { name: name, body: body, eco: eco, element: elem, flying: flying, ranged: ranged, stationary: stationary, beast: beastlike,
      palette: PALETTE[elem] || PALETTE.none, seed: O.util.hash(name) };
    cache[name] = c;
    return c;
  }

  // final stats: G1~3 = base × type × depth; G4~5 = fixed table values (no depth stacking)
  function statsFor(grade, depth, eco, sub, name) {
    if (/절대공허/.test(name)) return O.apeiron.STATS;
    var g = T.monsterGrades[grade], e = T.ecology[eco] || T.ecology.standard, d = T.depth[depth || 2];
    var hp, R, atk;
    if (grade >= 4) {
      var r = O.util.rng(O.util.hash(name || 'boss'));
      hp = Math.round(g.hpRange[0] + (g.hp - g.hpRange[0]) * (0.6 + r() * 0.8));
      R = g.R; atk = g.atk;
    } else {
      hp = Math.round(g.hp * e.hp * d.hp);
      R = Math.round(g.R * e.R * d.R);
      atk = Math.round(g.atk * e.atk * d.atk);
    }
    return { hp: hp, R: R, atk: atk, strong: g.strong, wipe: g.wipe || 0, posture: g.posture, groggy: g.groggy, cc: g.cc, ccDur: g.ccDur };
  }
  // How tall a man of each grade stands on screen (px; the players are 48), and how the kinds compare with him; the first line that fits counts.
  var TALL = [0, 46, 57, 98, 158, 212];
  var BULK = [
    [/랫|갱도 쥐|몰러|워터 크롤러|바위 껍질|프로스트 파이크/, 0.6], [/판테르|레오파드|어비스 크롤러|마운틴 샤크|리버 크랩|리치 토드/, 0.66], [/타이거|유충|살라만다|슬러지 리치|루미너스 스파이더|독사 뱀장어|레프리콘/, 0.74],
    [/플랜트 슬라임|^슬러지 몬스터|디멘션 왜퍼|절대공허/, 1.05], [/울프|늑대|하운드|보레아스|와일드 보어|갱도 박쥐|케이브 배트|에코 배트|코코넛|시저 웜|트랜블링|엉긴|머드 록키|프리즘 미라지|리프 샤크|스포어|슬라임|미믹/, 0.8],
    [/스콜피온|암벽 거미|마그마 벤트|서브마린|켈프 크롤러|아네모네|가시덩굴|호크|레이븐|스프라이트|페어리|버터플라이|데저트 웜|블러드|미라지 리자드|에어 스토커|어비스 피쉬|아귀|자이언트 배트|록 페이커|워터 스카이|고블린/, 0.88],
    [/용병|도굴꾼|도적단|시민|혼드 불|스토커 웜|데스 웜|젤리피시|스퀴드|옥토퍼스/, 0.94], [/티폰/, 1.3], [/딥 포레스트 트롤|오닉스|엔트$/, 1.36], [/드래곤|드레이크|와이번/, 1.3], [/트롤|예티|키클롭스|자이언트$|미노타우로스|마그마 로드|베히모스|그리폰/, 1.22],
    [/페가수스|골렘|오토마톤|가디언|수호자|록키 가드|레이크 가드|크라켄|천상룡|트리거|히드라|다두사|오크|데스나이트/, 1.15]
  ];
  // px = the height its picture is asked for; w, h = the body to hit, as big as the picture; pw, ph = what has to fit through the terrain
  function size(grade, cls) {
    var q = O.DATA.shapes[cls.name] || [1, 0.7], k = 1, i;
    for (i = 0; i < BULK.length; i++) if (BULK[i][0].test(cls.name)) { k = BULK[i][1]; break; }
    var H = Math.min((TALL[grade] || TALL[1]) * k, cls.flying ? 200 : 218) / q[0], // no taller than what fits on screen above the player's ground with its name on top, and with some air under those that fly
      w = Math.round(H * q[1] / 24 * 100) / 100;
    var s = ({ 1: 1.0, 2: 1.25, 3: 1.8, 4: 3.2, 5: 4.5 }[grade] || 1) * ({ slime: 0.8, bug: 0.85, bird: 0.85, fish: 0.9, golem: 1.25, serpent: 1.1, titan: 1.6, boss_dragon: 1.5, kraken: 1.5, core: 1.4 }[cls.body] || 1);
    return { px: H, w: w, h: Math.round(H * q[0] / 24 * 100) / 100, pw: Math.max(0.7, 0.8 * s, Math.min(w, 1.6)), ph: Math.max(0.7, 1.4 * s) };
  }
  return { classify: classify, statsFor: statsFor, size: size, byId: byId, PALETTE: PALETTE };
})();
