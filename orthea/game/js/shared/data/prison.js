// The four prisons (prison system plan): their numbers, their places in the world and the people in them.
// They are places like any other, but on no road between places: nobody walks through one, so region chains, tours and nests leave them out.
var O = globalThis.O || (globalThis.O = {});

(function () {
  var W = O.DATA.world;
  O.DATA.T.prison = {
    // basic sentence in real minutes, and the fine at the light and at the heavy end of the reputation band it goes with
    grades: { 1: { name: '경범죄', min: 10, fine: [300, 300] }, 2: { name: '중범죄', min: 25, fine: [500, 1000], band: [-5001, -7500] },
      3: { name: '흉악범', min: 50, fine: [1500, 3000], band: [-7501, -10000] } },
    subdued: 0.1, again: { ms: 86400000, mul: 1.5 }, // taken alive at a tenth of one's life; each time within a real day weighs half as much again
    block: { or: 100, min: 3 }, // what cannot be paid is worked off
    labor: { strokes: 20, gap: 1.6, end: 15, cut: [60, 90], tool: 0.1 },
    dig: { perSec: 4, end: 8, up: 18, down: 25, hear: [3, 14], addMin: 10 },
    bail: 2, smuggle: 1.2, lawyer: 0.2,
    recapture: { min: 25, fine: 1.5, soloMin: 60 },
    flight: { sec: 300, m: 300, bounty: 2, bountyMax: 5000, hintMin: 30, hintEvery: 60 }, // bountyMax: twice as much each time would soon be worth more than anything for sale
    brand: { min: 60, price: 0.15, sight: 0.3 },
    heal: -0.3, fence: 0.3, vip: { price: 0.15, clue: 0.3, stake: 500, haul: [2.5, 3] },
    accomplice: -2000, mayor: 0.2, bribeSec: 180, breachSec: 60, alarmSec: 180,
    // rank -> body. The strong blow is the plan's own second number
    warders: { 1: { name: '순찰 교도관', grade: 2, hp: 25000, R: 60, atk: 550, strong: 880 / 550 }, 2: { name: '정예 진압대원', grade: 3, hp: 350000, R: 110, atk: 1350, strong: 2835 / 1350 },
      3: { name: '교도소장', grade: 4, hp: 4500000, R: 180, atk: 2800, strong: 7280 / 2800 } },
    sight: { range: 8, half: 30, near: 1.5, spot: 0.55, lose: 6 }
  };
  // back: where people come out of it. far: where the way out behind it leads. hide: a hideout one of its own ways goes straight to
  var AT = {
    r7_p: { name: '포르투스 지하 구치소', region: 'r7', realm: 'erdeon', theme: 'gaol', depth: 2, back: 'r7_1', far: 'r7_4', hide: 'r7_5', work: '부두 화물 나르기', toil: 'carry', crew: ['m357', 'm161', 'm359'],
      note: '포르투스 항구 지하 암반에 지은 석조 감옥', by: '엘리시움-마레노스 연합' },
    r11_p: { name: '드워마르 심층 노역장', region: 'r11', realm: 'katabra', theme: 'gaolmine', depth: 2, back: 'r11_1', far: 'r11_3', hide: 'r11_6', work: '무너진 갱도의 암석 캐기', toil: 'dig', crew: ['m249', 'm187', 'm185'],
      note: '드워마르 수도 외곽의 막힌 갱도 감옥', by: '드워마르 임시 행정부' },
    r19_p: { name: '아스트라이아 구름 유배탑', region: 'r19', realm: 'aerion', theme: 'gaolsky', depth: 2, back: 'r19_1', far: 'r19_5', hide: 'r17_3', work: '부유석의 마력 먼지 닦기', toil: 'stir', crew: ['m357', 'm387', 'm359'],
      note: '부유섬 맨 바깥 하늘에 홀로 선 철창 탑', by: '아스트라이아 최고 의회' },
    r22_p: { name: '넵투누스 심해 수압 감옥', region: 'r22', realm: 'thalassia', theme: 'gaolsea', depth: 2, back: 'r22_1', far: 'r22_4', hide: 'r21_4', work: '따개비와 오염 해초 긁어내기', toil: 'sculpt', crew: ['m385', 'm385', 'm385'],
      note: '해저 왕국 외곽 해구의 수압 격리실', by: '넵투누스 왕실' }
  };
  // role -> who does it in each prison: [name, title]. Their words are in server/prison.js
  var FOLK = {
    r7_p: { chief: ['로데릭', '구치소 행정관'], bent: ['가스파르', '야간 교도관'], fence: ['두건 쓴 사내', '뒷거래꾼'], lost: ['크라토스', '무기수 노인'] },
    r11_p: { chief: ['발그림', '노역장 행정관'], bent: ['토르빈', '갱도 교도관'], fence: ['그을린 손 모그', '뒷거래꾼'] },
    r19_p: { chief: ['세라피나', '유배탑 행정관'], bent: ['이리온', '난간 교도관'], fence: ['바람잡이 제피', '뒷거래꾼'], lost: ['아르시엘', '날개 꺾인 추방 천족'] },
    r22_p: { chief: ['네리사', '수압 감옥 행정관'], bent: ['모루스', '수문 교도관'], fence: ['진흙손 오르카', '뒷거래꾼'], lost: ['이름 잊은 죄수', '기억을 잃은 심해 죄수'] }
  };
  var RACE = { erdeon: 'human', katabra: 'dwarf', aerion: 'skyfolk', thalassia: 'merfolk' };
  Object.keys(AT).forEach(function (id) {
    var p = AT[id], reg = W.regions.filter(function (r) { return r.id === p.region; })[0], npcs = [];
    p.id = id; p.faction = reg.faction;
    Object.keys(FOLK[id]).forEach(function (role) {
      var nid = 'n_' + id + '_' + role, f = FOLK[id][role];
      W.npcs.push({ id: nid, name: f[0], title: f[1], type: '감옥', sub: id, faction: role === 'fence' ? 'black_market' : reg.faction, race: RACE[p.realm], jail: role });
      npcs.push(nid);
    });
    W.subregions.push({ id: id, name: p.name, region: p.region, realm: p.realm, kind: 'prison', grade: null, monsterType: '', monsters: [], raid: [], npcs: npcs, depth: p.depth, theme: p.theme, env: [] });
  });
  O.DATA.prisons = AT;
})();
