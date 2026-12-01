// World clock (v2.61 XIV): 1 in-game day = 90 real minutes, seasons = 30 real days, no calendar dates.
var O = globalThis.O || (globalThis.O = {});

O.time = (function () {
  var T = O.DATA.T.time;
  var EPOCH = Date.UTC(2026, 0, 1, 0, 0, 0); // shared by every server so the sky matches across clients
  var DAY = T.dayMs, SEASON = T.seasonMs, REALDAY = 24 * 3600 * 1000;
  var api = { offset: 0 };

  // phase lengths (real minutes) by season: dawn/dusk fixed 7.5, day/night vary (summer 52.5/22.5, winter 37.5/37.5)
  function phaseLens(season) {
    var day = T.seasonDayMin[season];
    return { dawn: 7.5, day: day, dusk: 7.5, night: 90 - 15 - day };
  }
  var ORDER = ['dawn', 'day', 'dusk', 'night'];
  var HOURS = { dawn: [5, 2], day: [7, 12], dusk: [19, 2], night: [21, 8] }; // start hour, span

  // deterministic event schedule: sequence of [start, end] windows (real ms)
  function schedule(kind, minDays, maxDays, seed) {
    var r = O.util.rng(O.util.hash(kind) ^ seed), list = [], t = EPOCH + r() * minDays * REALDAY;
    while (t < EPOCH + 4000 * REALDAY) {
      list.push(t);
      t += (minDays + r() * (maxDays - minDays)) * REALDAY;
    }
    return list;
  }
  var cache = {};
  function eventWindow(kind, now) {
    var cfg = { eclipse: T.eclipseDays, meteor: T.meteorDays, void: [T.voidDays * 0.75, T.voidDays] }[kind];
    var list = cache[kind] || (cache[kind] = schedule(kind, cfg[0], cfg[1], 1337));
    // the event lasts for the night phase of the in-game day that contains the scheduled moment
    for (var i = 0; i < list.length; i++) {
      var dStart = Math.floor((list[i] - EPOCH) / DAY) * DAY + EPOCH;
      var info = clock(dStart + 1);
      var lens = phaseLens(info.season);
      var nightStart = dStart + (lens.dawn + lens.day + lens.dusk) * 60000;
      var nightEnd = nightStart + lens.night * 60000;
      // phases start at dawn (05:00); in-game day boundary = dawn
      if (now < nightEnd) return { start: nightStart, end: nightEnd, active: now >= nightStart, inMs: Math.max(0, nightStart - now) };
    }
    return { active: false, inMs: Infinity };
  }

  function clock(ms) {
    var t = ms - EPOCH;
    var seasonIdx = Math.floor(t / SEASON);
    var season = T.seasons[((seasonIdx % 4) + 4) % 4];
    var seasonProg = (t - seasonIdx * SEASON) / SEASON;
    var dayIdx = Math.floor(t / DAY);
    var inDay = (t - dayIdx * DAY) / 60000; // real minutes since dawn
    var lens = phaseLens(season), acc = 0, phase = 'dawn', prog = 0;
    for (var i = 0; i < 4; i++) {
      var L = lens[ORDER[i]];
      if (inDay < acc + L || i === 3) { phase = ORDER[i]; prog = Math.min(1, (inDay - acc) / L); break; }
      acc += L;
    }
    var h = HOURS[phase][0] + HOURS[phase][1] * prog;
    var hour = Math.floor(h) % 24, minute = Math.floor((h % 1) * 60);
    return { ms: ms, dayIndex: dayIdx, minutesIntoDay: inDay, phase: phase, phaseProgress: prog, hour: hour, minute: minute,
      season: season, seasonIndex: ((seasonIdx % 4) + 4) % 4, seasonProgress: seasonProg, year: Math.floor(seasonIdx / 4) + 1,
      omen: seasonProg > 1 - T.omenDays / 30 ? T.seasons[(((seasonIdx + 1) % 4) + 4) % 4] : null,
      lens: lens };
  }

  api.now = function (ms) {
    ms = ms || (Date.now() + api.offset);
    var c = clock(ms);
    c.eclipse = eventWindow('eclipse', ms);
    c.meteor = eventWindow('meteor', ms);
    c.voidNight = eventWindow('void', ms);
    c.isNight = c.phase === 'night';
    c.isDark = c.phase === 'night' || c.phase === 'dusk' && c.phaseProgress > 0.5;
    // daylight 0..1 for rendering
    c.light = c.phase === 'day' ? 1 : c.phase === 'night' ? 0.18 : c.phase === 'dawn' ? 0.18 + 0.82 * c.phaseProgress : 1 - 0.82 * c.phaseProgress;
    return c;
  };
  api.realmPhase = function (realm, c) { return (T.realmPhase[realm] || T.realmPhase.erdeon)[c.phase]; };
  api.realmSeason = function (realm, c) { return T.realmSeason[realm] ? T.realmSeason[realm][c.season] : T.seasonNames[c.season]; };
  api.label = function (realm, c) {
    var p = api.realmPhase(realm, c);
    return (c.hour < 10 ? '0' : '') + c.hour + ':' + (c.minute < 10 ? '0' : '') + c.minute + ' · ' + p;
  };
  // NPC flavour line hinting the season / omen (XIV: no calendar, feel it through the world)
  api.seasonLine = function (c) {
    var lines = { spring: '꽃봉오리가 터지고 봄비가 내린다.', summer: '뜨거운 햇살 아래 스콜이 잦아졌다.', autumn: '선선한 순풍이 불고 수확이 한창이다.',
      winter: '강과 호수가 얼어붙고 긴 밤이 이어진다.' };
    var omen = { spring: '얼음이 녹기 시작했다…', summer: '햇볕이 점점 따가워진다…', autumn: '나뭇잎 끝이 붉게 물들기 시작했다…', winter: '첫눈이 흩날린다…' };
    return c.omen ? omen[c.omen] : lines[c.season];
  };
  api.EPOCH = EPOCH; api.DAY = DAY; api.REALDAY = REALDAY;
  return api;
})();
