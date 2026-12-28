// DOM UI: HUD, menu tabs (character/skills/job/bag/journal/map/reputation/party/settings, admin for the site owner), NPC dialogue, service windows
// (request, special quest, shop, repair, house, inn, bank, altar, craft, auction, gamble, stage), job offer / unlock / death.
// Icons, frames and paper are pictures from assets/ui.js (tools/build_ui_art.js); figures are the game's own sprites.
var O = globalThis.O || (globalThis.O = {});

O.ui = (function () {
  var T = O.DATA.T, W = O.DATA.world, C = O.content, U = O.util, UA = O.UIART;
  var jobById = U.byId(O.DATA.jobs.jobs), skillById = U.byId(O.DATA.skills), subById = U.byId(W.subregions), regById = U.byId(W.regions);
  var npcById = U.byId(W.npcs), facById = U.byId(W.factions), famById = U.byId(O.DATA.jobs.families), realmById = U.byId(W.realms), gdById = U.byId(W.guardians);
  var G = null, $ = function (id) { return document.getElementById(id); };
  var panelOpen = false, curTab = 'char', selInv = null, shopCtx = null, lastHud = 0;
  // '검을(를)', '돌(으)로': keep the particle that fits the word before it (b: its last consonant, 8 is ㄹ)
  function josa(s) {
    return String(s).replace(/(\S)([」』》"')\]]*)(?:([을이은])\(([를가는])\)|와\(과\)|(\(으\)로))/g, function (m, c, q, a, z, ro) {
      var n = c.charCodeAt(0) - 44032, b = n >= 0 && n < 11172 ? n % 28 : { 0: 21, 1: 8, 3: 16, 6: 1, 7: 8, 8: 8 }[c] || 0;
      return c + q + (ro ? b && b !== 8 ? '으로' : '로' : a ? b ? a : z : b ? '과' : '와');
    });
  }
  function esc(s) { return josa(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fmt(n) { return U.fmt(n || 0); }
  function pct(v) { return (v * 100).toFixed(1) + '%'; }
  function B(cmd, label, arg, cls) { return '<button class="btn ' + (cls || '') + '" data-cmd="' + cmd + '"' + (arg !== undefined ? " data-arg='" + esc(JSON.stringify(arg)) + "'" : '') + '>' + label + '</button>'; }
  // ---------------- pictures: ic = menu icon, sk = skill icon, mi = 12 px glyph, ico = item, stand = a character's figure ----------------
  function art() { // the two big atlases go into rules of their own (a custom property that long would be read again for every icon), the small pictures into properties
    var A = UA.art, k, h = '', st = document.createElement('style');
    for (k in A) if (k !== 'icons' && k !== 'skills') h += '--u-' + k + ':url(' + A[k] + ')' + (k === 'cursor' ? ' 2 2' : '') + ';';
    st.textContent = ':root{' + h + '}.ic{background-image:url(' + A.icons + ')}.sk{background-image:url(' + A.skills + ')}';
    document.head.appendChild(st);
  }
  function cut(cls, n, cols, z) { return '<i class="' + cls + '" style="background-position:-' + n % cols * z + 'px -' + Math.floor(n / cols) * z + 'px"></i>'; }
  function ic(name, big) { return cut(big ? 'ic x2' : 'ic', UA.ui[name], 16, big ? 48 : 24); }
  function mi(name) { return cut('m', UA.ui['.' + name], 99, 12); }
  function sk(id, big) { var p = id.split('.'); return cut(big ? 'sk x2' : 'sk', UA.sk[p[0]] + ['a1', 'a2', 'a3', 'p1', 'p2'].indexOf(p[1]), UA.cols, big ? 48 : 24); }
  function mark(s) { return s.charAt(0) === '✦' ? ic('special') + ' ' + esc(s.slice(1)) : esc(s); } // the server marks special quests and hints with a star
  function coin(n) { return '<span class="pr">' + mi('coin') + fmt(n) + '</span>'; }
  var iconCache = {}, iconV = 0;
  function ico(id, big) { if (iconV !== O.sprites.iconV()) { iconCache = {}; iconV = O.sprites.iconV(); } if (!iconCache[id]) { var d = C.items[id]; iconCache[id] = d ? O.sprites.itemIcon(id).toDataURL() : ''; } return '<img class="ico' + (big ? ' x2' : '') + '" alt="" src="' + iconCache[id] + '">'; }
  function rarity(id) { // frame colour of a bag cell: grade 2 and up, rare drops, only-one relics
    var d = C.items[id] || {}, c = d.cat === 'oo' ? '#ffd36b' : d.rare ? T.gradeColors[4] : d.grade > 1 ? T.gradeColors[Math.min(5, d.grade)] : ''; return c ? ' style="--g:' + c + '"' : '';
  }
  function cell(id, n) { return '<div class="cell"' + rarity(id) + '>' + ico(id, 1) + (n > 1 ? '<b>' + n + '</b>' : '') + '</div>'; }
  function itemName(it) { var d = C.items[it.id] || { name: it.id }; return (it.great ? '걸작 ' : '') + d.name + (d.byp ? ' G' + (it.grade || 1) : '') + (it.sealed ? ' (봉인)' : '') + (it.recycled ? ' (재활용)' : '') + (it.hot ? ' (장물)' : ''); }
  var figs = {}, figN = 0;
  function fig(look, anim) { // a sprite frame as a picture; 'head' crops the 24 px around the face
    var k = anim + JSON.stringify(look), a = anim === 'head' ? 'idle' : anim, s, c, h;
    if (figs[k]) return figs[k];
    s = O.sprites.avatarSprite(look, a, 0, 1); h = anim === 'head' && O.rig.joints(look, a, 0).head; c = document.createElement('canvas'); c.width = h ? 24 : s.width; c.height = h ? 24 : s.height;
    c.getContext('2d').drawImage(s, h ? Math.round(11 - h[0]) : 0, h ? Math.round(11 - h[1]) : 0);
    if (++figN > 300) { figs = {}; figN = 1; }
    return (figs[k] = c.toDataURL());
  }
  function stand(look, z, anim) { // on a wooden floor, z CSS px to a sprite pixel
    var R = O.rig; return '<div class="stand"><img alt="" src="' + fig(look, anim || 'idle') + '" style="width:' + R.CW * z + 'px;margin-left:-' + R.FX * z + 'px;bottom:' + (22 - (R.CH - R.FY) * z) + 'px"></div>';
  }
  function lookOf(who, job, eq) { // eq: what is worn, when it is known
    var j = jobById[job], w = eq && eq.weapon; return O.sprites.lookFor(who || {}, j && j.family, eq && eq.fashion && eq.fashion.id, w ? w.wtype : null, eq && (eq.offhand ? eq.offhand.wtype : false), job, w && w.grade);
  }
  function idleOf(job) { return O.rig.idleAnim(job && jobById[job].family, job); }

  function init(game) {
    G = game; art();
    document.body.addEventListener('click', function (e) {
      var b = e.target.closest('[data-cmd]'); if (!b) return;
      var arg = b.getAttribute('data-arg'); O.audio.play('ui');
      cmd(b.getAttribute('data-cmd'), arg ? JSON.parse(arg) : undefined, b);
      if (document.activeElement && document.activeElement.tagName === 'INPUT') document.activeElement.blur(); // a tap leaves the field focused on some phones: the keyboard goes, and the window may be drawn again
    });
    // the menu is drawn again whenever the character changes. That must not take a button away between press and release, nor a field while it is typed in
    ['mousedown', 'touchstart'].forEach(function (t) { $('panel').addEventListener(t, function () { held = true; }, { passive: true }); });
    ['mouseup', 'touchend', 'touchcancel'].forEach(function (t) { window.addEventListener(t, function () { held = false; settle(); }, { passive: true }); });
    $('panel').addEventListener('focusout', settle);
    $('panel').addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.id === 'invname' && !e.isComposing) cmd('invite'); });
    document.addEventListener('keydown', function (e) { // the game's own keys are off while a window is open, so Esc is heard here (and goes no further, or it would open the menu again)
      if (e.key !== 'Escape' || !(panelOpen || $('modal').className) || /dead/.test($('modal').className)) return;
      e.stopPropagation(); e.preventDefault(); if ($('modal').className) closeModal(); else closePanel();
    });
    function admField(e) { // the admin forms remember what is typed, so a redraw (a reply, a section switch) keeps it
      var t = e.target, f = G.admin && G.admin.form, sel = t.tagName === 'SELECT';
      if (!f || !t.id || t.id.indexOf('adm') !== 0 || t.id === 'admkey' || (sel ? e.type !== 'change' : e.type !== 'input')) return;
      f[t.id] = t.value;
      if (t.id === 'admchar') { delete f.admname; delete f.admtitle; delete f.admpw; delete f.admreg; delete f.admgd; delete f.admjobp; delete f.admbsync; delete f.admbskill; delete f.admbhp; delete f.admbmp; G.send({ op: 'admin', do: 'info', char: t.value }); }
      else if (t.id === 'admq') $('admitem').innerHTML = admItemOpts(f); // in place: a redraw would close the phone keyboard
      else if (/^adm(cat|grp|fam|reg|bfam)$/.test(t.id)) { if (t.id === 'admcat') f.admgrp = '0'; renderPanel(); } // the list under it changes
    }
    document.body.addEventListener('input', admField);
    document.body.addEventListener('change', admField);
  }
  var held = false, stale = false; // a button or finger is down on the menu; a redraw was put off
  function busy() { var f = document.activeElement; return held || !!f && f.tagName === 'INPUT' && $('panel').contains(f); }
  function refresh() { if (!panelOpen || curTab === 'admin') return; if (busy()) stale = true; else renderPanel(); } // the admin form keeps what is typed while the character updates
  function settle() { setTimeout(function () { if (stale && !busy()) refresh(); }, 350); } // later than the click that follows a tap
  // ---------------- HUD ----------------
  function put(el, html) { if (el._h !== html) { el._h = html; el.innerHTML = html; } } // rebuilt only when it changed, so hover labels and bar movement survive
  function meter(el, v, max) {
    var w = Math.max(0, Math.min(100, v / Math.max(1, max) * 100)).toFixed(1) + '%', t = fmt(v) + ' / ' + fmt(max);
    if (el._w !== w) el.firstChild.style.width = el._w = w; if (el._t !== t) el.lastChild.textContent = el._t = t;
  }
  var CD = '<i class="cd"></i><i class="cdn"></i>';
  function cool(el, id) { // cooldown shade and seconds, and the glow while this skill would set off a combo
    var s = skillById[id], left = Math.max(0, (G.cds[id] || 0) - G.now()), t = left > 0 ? left < 10 ? left.toFixed(1) : String(Math.ceil(left)) : '', c = el.querySelector('.cd');
    el.classList.toggle('pulse', !!(G.canDetonate && G.canDetonate(s)));
    if (el._t !== t) { el._t = t; el.querySelector('.cdn').textContent = t; c.style.display = t ? 'block' : 'none'; c.style.height = Math.min(92, left / Math.max(0.1, O.skillparse.get(s).cd) * 92) + '%'; }
  }
  var EVENTS = [['eclipse', 'ecl', 'eclipse', '월식'], ['meteor', 'met', 'meteor', '유성우'], ['voidNight', 'void', 'void', '공허의 밤']], SEASON_IC = { spring: 'leaf', summer: 'sun', autumn: 'fall', winter: 'snow' };
  function hud(ch, av, clock, sub, envFx) {
    var now = performance.now(); if (now - lastHud < 100) return; lastHud = now;
    if (!ch || !av) return;
    var sh = ch.sheet, job = ch.job ? jobById[ch.job] : null, L = $('hud-left'), P = G.party ? G.party.list.filter(function (p) { return p.id !== ch.id; }) : [], i, h, el;
    put(L, '<div class="face" data-cmd="tab" data-arg=\'"char"\'><img alt="" src="' + fig(lookOf(ch.look, ch.job, ch.equip), 'head') + '"><b>' + ch.level + '</b></div>' +
      '<div class="me"><div class="nm"><b>' + esc(ch.name) + '</b><span class="job">' + (job ? job.name : '모험가') + '</span>' + (ch.points ? '<span class="pts" data-cmd="tab" data-arg=\'"char"\'>+' + ch.points + '</span>' : '') + '</div>' +
      '<div class="bar hp"><i></i><span></span></div><div class="bar mp"><i></i><span></span></div><div class="bar end"><i></i><span></span></div>' +
      '<div class="or">' + mi('coin') + fmt(ch.or) + (ch.bounty ? '<span class="bad">현상금 ' + fmt(ch.bounty) + '</span>' : '') + '</div></div><div class="xp"><i></i></div>' + (P.length ? '<div class="mates" data-cmd="tab" data-arg=\'"party"\'>' + P.map(function (p) { return '<div class="bar hp' + (p.off ? ' off' : '') + '"><i></i><span>' + esc(p.n) + '</span></div>'; }).join('') + '</div>' : ''));
    el = L.querySelectorAll('.mates i'); P.forEach(function (p, n) { var a = G.avatar(p.id); el[n].style.width = Math.max(0, Math.min(1, a ? a.hp / (a.mh || a.st.maxHP) : p.hp / p.mh)) * 100 + '%'; }); // on this map as it happens, elsewhere once a second
    meter(L.querySelector('.hp'), Math.round(av.hp), sh.maxHP); meter(L.querySelector('.mp'), Math.round(av.mp), sh.maxMP); meter(L.querySelector('.end'), Math.round(av.end), sh.maxEND);
    L.querySelector('.xp i').style.width = ch.exp / O.stats.expToNext(ch.level) * 100 + '%';
    h = EVENTS.map(function (e) { return clock[e[0]] && clock[e[0]].active ? '<div class="ev ' + e[1] + '">' + mi(e[2]) + e[3] + '</div>' : ''; }).join('') +
      (G.envList || []).map(function (p) { return '<div class="env">' + mi(p.type === 'cold' ? 'snow' : p.type === 'heat' ? 'heat' : 'dot') + p.name + ' ' + p.level + '단계</div>'; }).join('');
    put($('hud-right'), '<div class="loc"><b>' + esc(sub.name) + '</b><span>' + esc(regById[sub.region].name) + (sub.kind === 'safe' ? ', 안전지대' : sub.grade ? ', G' + sub.grade : '') + '</span></div>' +
      '<div class="clock">' + mi(clock.phase === 'night' ? 'moon' : 'sun') + esc(O.time.label(sub.realm, clock).replace(' · ', ' ')) + ' ' + mi(SEASON_IC[clock.season]) + esc(O.time.realmSeason(sub.realm, clock).replace(/ *\(.*/, '')) + '</div>' + h +
      (G.net && G.net.code ? '<div class="room" data-cmd="share">방 ' + G.net.code + ', ' + (G.net.status || (G.net.peers + 1) + '명') + ' <u>초대</u></div>' : ''));
    // skill bar: three skills, up to two inherited ones, and the sixth the metatron quill copies
    var skills = ch.skillsActive || [], bar = $('skillbar'), touch = document.body.classList.contains('touch');
    for (h = '', i = 0; i < Math.max(3, Math.min(6, skills.length)); i++) h += skills[i] ? '<div class="slot" data-id="' + skills[i] + '" data-cmd="skill" data-arg=\'"' + skills[i] + '"\' data-tip="' + esc(skillById[skills[i]].name) + '">' + sk(skills[i], 1) + CD + '<b>' + (i + 1) + '</b></div>' : '<div class="slot empty"><b>' + (i + 1) + '</b></div>';
    put(bar, h + '<div class="slot sys" data-cmd="potion" data-tip="포션 마시기">' + ic('potion', 1) + '<em>' + countPot(ch) + '</em><b>Q</b></div>' + (ch.guardianPower ? '<div class="slot sys" data-cmd="power" data-tip="수호신의 권능">' + ic('power', 1) + '<b>G</b></div>' : '') +
      '<div class="slot sys" data-cmd="tab" data-arg=\'"char"\' data-tip="메뉴">' + ic('menu', 1) + '<b>Esc</b></div>');
    Array.prototype.forEach.call(bar.querySelectorAll('[data-id]'), function (s) { cool(s, s.getAttribute('data-id')); });
    if (touch) { // the same on the touch buttons; what this character cannot use is not shown
      for (i = 0; i < 6; i++) { el = document.querySelector('#touch [data-a="s' + (i + 1) + '"]'); el.style.display = skills[i] ? '' : 'none'; put(el, skills[i] ? sk(skills[i], 1) + CD : ''); if (skills[i]) cool(el, skills[i]); }
      document.querySelector('#touch [data-a="potion"] em').textContent = countPot(ch);
      document.querySelector('#touch [data-a="power"]').style.display = ch.guardianPower ? '' : 'none';
      document.querySelector('#touch [data-a="oo"]').style.display = ch.equip.oo ? '' : 'none';
    }
    if ((curTab === 'char' || curTab === 'bag') && Math.random() < 0.1) refresh();
    plate();
  }
  // the last boss: its life across the top, a notch where each phase and each barrier begins, and what is going on now
  var PHASE = [0, ['창세의 이면', '네 대륙의 환경이 45초마다 번갈아 덮쳐 온다'], ['균형의 붕괴', '공허 잠식이 쌓이고, 체력 50%와 30%에서 무적 결계가 선다'], ['절대 무(無)의 강림', '전장 양 끝에서 공허가 밀려온다']];
  function boss(v, me) {
    var el = $('boss'), now;
    if (!v) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'boss'; el.innerHTML = '<div class="t"><b>절대공허 아페이론</b><span></span></div><div class="bar hp"><i></i><span></span></div><div class="now"></div>'; $('hud').appendChild(el); }
    now = v.b ? '<b>무적 결계</b> ' + Math.ceil(v.b) + '초, 균열 반전으로 깨뜨려라' : v.f ? v.f[0] > 0 ? '<b>공허의 단층</b> 공중 발판으로 올라가라' : '<b>공허의 단층</b> 바닥에 닿지 마라' : v.env ? '<b>영역 침식</b> ' + T.env[v.env].name + ' 2단계' : '';
    if (v.c[me]) now += (now ? ', ' : '') + '<b>공허 잠식 ' + v.c[me] + '</b>' + (v.c[me] > 2 && !v.b && !v.f ? ' 받는 피해 +30%, 회복 -50%' : '');
    put(el.querySelector('.t span'), v.p + '페이즈, ' + PHASE[v.p][0]); put(el.querySelector('.now'), now); el.classList.toggle('shut', !!v.b); meter(el.querySelector('.bar'), v.hp, v.mh);
  }
  // prison: what is left to serve, what the hands are at, the alarm and the chase; the floor plan hangs under the clock
  var planCv = null;
  function gaol(j, v, map, me, sounded) {
    var el = $('gaol'), hr = $('hud-right'), R = T.prison, span = O.prison.span, now = [], right, frac, text, G1, n;
    if (v) { if (!planCv) { planCv = document.createElement('canvas'); planCv.id = 'plan'; planCv.width = 208; planCv.height = 92; } if (planCv.parentNode !== hr) hr.appendChild(planCv); O.gaolfx.floor(planCv, map, me, v, sounded); } else if (planCv && planCv.parentNode) planCv.remove();
    if (!(j && (j.at || j.hunted || j.toil)) && !(v && v.al != null)) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'gaol'; el.innerHTML = '<div class="t"><b></b><span></span></div><div class="bar"><i></i><span></span></div><div class="now"></div><div class="two"><div class="bar end"><i></i><span></span></div><div class="bar hp"><i></i><span></span></div></div>'; $('hud').appendChild(el); }
    j = j || {}; G1 = R.grades[j.grade];
    right = !j.at ? '외부인' : j.run != null ? '긴급 수배' : j.out ? '탈옥 진행 중' : G1.name + (j.solo ? ', 독방' : '');
    if (j.run != null) { frac = j.run / R.flight.sec; text = '추격이 끝날 때까지 ' + span(j.run); now.push('감옥에서 <b>' + j.m + 'm</b> 떨어졌다. ' + R.flight.m + 'm를 넘기거나 은신처에 닿으면 자유다'); }
    else if (j.at) { frac = j.left / (G1.min * 60); text = (j.out ? '남겨 둔 형량 ' : '남은 형량 ') + span(j.left); }
    if (v && v.al != null) now.push('<b>적색 경보</b> ' + (v.al < R.alarmSec ? '교도소장이 나서기까지 ' + span(R.alarmSec - v.al) : '교도소장이 직접 쫓는다'));
    if (j.hunted) now.push('<b>발각</b> 교도관이 쫓아온다. 시야를 벗어나 숨어라');
    if (j.run == null && j.solo) now.push('독방에서 나가기까지 <b>' + span(j.solo) + '</b>');
    if (j.toil === 'work') now.push('노역 <b>' + j.work + ' / ' + R.labor.strokes + '</b>');
    if (j.slow) now.push('<b>수압 족쇄</b> 이동 ' + T.env.pressure.L2.move * 100 + '%, 체력이 계속 준다');
    put(el.querySelector('.t b'), esc(j.at ? O.DATA.prisons[j.at].name : map.sub.name)); put(el.querySelector('.t span'), right); put(el.querySelector('.now'), now.join('<br>'));
    n = el.querySelector('.bar'); n.style.display = text ? '' : 'none'; if (text) { n.firstChild.style.width = Math.max(0, Math.min(1, frac)) * 100 + '%'; put(n.lastChild, text); }
    n = el.querySelector('.two'); n.style.display = j.toil === 'dig' || j.noise ? '' : 'none';
    [['.end', '굴착', j.dig], ['.hp', '소음', j.noise]].forEach(function (a) { var b = n.querySelector(a[0]); b.firstChild.style.width = (a[2] || 0) + '%'; put(b.lastChild, a[1] + ' ' + (a[2] || 0) + '%'); });
    el.classList.toggle('red', !!(v && v.al != null || j.hunted));
  }
  function countPot(ch) { return ch.inv.filter(function (it) { return /con_potion_hp/.test(it.id); }).reduce(function (s, it) { return s + it.n; }, 0); }
  function toast(text, kind) {
    var el = document.createElement('div'); el.className = 'toast ' + (kind || 'info'); el.innerHTML = mark(String(text));
    $('toasts').appendChild(el); setTimeout(function () { el.classList.add('out'); }, 2600); setTimeout(function () { el.remove(); }, 3200);
    while ($('toasts').children.length > 6) $('toasts').firstChild.remove();
    log(text, kind);
  }
  function log(text, kind) { var l = $('log'); var d = document.createElement('div'); d.className = kind || ''; d.textContent = josa(text).replace(/^✦ /, ''); l.appendChild(d); while (l.children.length > 40) l.firstChild.remove(); l.scrollTop = l.scrollHeight; }

  // ---------------- panel (menu tabs) ----------------
  var TABS = [['char', '캐릭터'], ['skills', '스킬'], ['job', '직업'], ['bag', '가방'], ['journal', '일지'], ['map', '지도'], ['lore', '연대기'], ['rep', '평판'], ['party', '파티'], ['settings', '설정']], PAPER = { journal: 1, map: 1, lore: 1 };
  function openPanel(tab) { curTab = tab || curTab; panelOpen = true; $('panel').classList.add('open'); O.input.setEnabled(false); if (curTab === 'party' && others()) G.send({ op: 'party', do: 'who' }); renderPanel(); }
  function closePanel() { panelOpen = false; $('panel').classList.remove('open'); O.input.setEnabled(true); shopCtx = null; }
  function renderPanel() {
    var ch = G.char; if (!ch) return;
    stale = false;
    var typed = Array.prototype.filter.call($('panel').querySelectorAll('input[id]'), function (f) { return curTab !== 'admin' && f.value !== f.defaultValue; });
    var name = '', tabs = TABS.concat(G.account ? [['admin', '관리자']] : []).map(function (t) {
      if (t[0] === curTab) name = t[1]; return '<button class="tab' + (t[0] === curTab ? ' on' : '') + '" data-cmd="tab" data-arg=\'"' + t[0] + '"\' aria-label="' + t[1] + '">' + ic(t[0]) + '<span>' + t[1] + '</span></button>'; }).join('');
    var body = ({ char: tabChar, skills: tabSkills, job: tabJob, bag: tabBag, journal: tabJournal, map: tabMap, lore: tabLore, rep: tabRep, party: tabParty, settings: tabSettings, admin: tabAdmin }[curTab] || tabChar)(ch);
    var pb = $('panel').querySelector('.pbody'), keep = pb && pb.getAttribute('data-tab') === curTab ? pb.scrollTop : 0; // a redraw of the same tab stays where it was scrolled
    $('panel').innerHTML = '<div class="tabs">' + tabs + '</div><div class="phead"><h2>' + name + '</h2><span class="or">' + mi('coin') + fmt(ch.or) + '</span><button class="btn x" data-cmd="close" aria-label="닫기">' + mi('close') + '</button></div>' +
      '<div class="pbody' + (PAPER[curTab] ? ' paper' : '') + '" data-tab="' + curTab + '">' + body + '</div>';
    if (keep) $('panel').querySelector('.pbody').scrollTop = keep;
    typed.forEach(function (f) { if ($(f.id)) $(f.id).value = f.value; });
  }
  function mini(v) { return '<div class="mini"><i style="width:' + Math.max(0, Math.min(100, v)) + '%"></i></div>'; }
  function kv(rows) { return '<table class="kv">' + rows.map(function (r) { return '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td></tr>'; }).join('') + '</table>'; }
  function gauge(label, v, max, text) { return '<span>' + label + '</span><div class="bar"><i style="width:' + Math.min(100, v / Math.max(1, max) * 100) + '%"></i></div><b>' + (text || fmt(v) + ' / ' + fmt(max)) + '</b>'; } // three cells of a .meter grid
  function tabChar(ch) {
    var sh = ch.sheet, next = O.stats.expToNext(ch.level), h = '<div class="cols"><div><div class="hero">' + stand(lookOf(ch.look, ch.job, ch.equip), 2, idleOf(ch.job)) + '<div class="grow"><div class="ttl">' + esc(ch.name) + '</div>' +
      '<div><span class="gold">Lv ' + ch.level + '</span> ' + (ch.job ? jobById[ch.job].name : '모험가') + '</div>' + mini(ch.exp / next * 100) + '<div class="dim">다음 레벨까지 ' + fmt(next - ch.exp) + '</div></div></div>' +
      '<h3>능력치' + (ch.points ? ' <span class="left">' + ch.points + ' 남음</span>' : '') + '</h3>';
    T.stats.forEach(function (s) {
      var tr = (ch.statTrained && ch.statTrained[s]) || 0;
      h += '<div class="stat"><b>' + T.statNames[s] + '</b><span class="dim">' + T.statRoles[s] + '</span>' + (tr >= 0.005 ? '<span class="good">단련 +' + tr.toFixed(2) + '</span>' : '') + '<em>' + ch.stats[s].toFixed(2) + '</em><span class="eff">' + (sh.E[s] * T.statScale).toFixed(1) + '</span>' +
        (ch.points ? B('alloc', '+1', { stat: s, n: 1 }) + B('alloc', '+10', { stat: s, n: 10 }) : '') + '</div>';
    });
    h += '<p class="dim">포인트 하나에 ' + T.statPerPoint + '씩, ' + T.statCap + '까지 올릴 수 있다. 오른쪽 작은 숫자가 실제로 쓰이는 값이다. 높을수록 덜 반영된다: ' +
      T.diminish.map(function (b) { return Math.min(T.statCap, b[0] * T.statScale) + '까지 ' + Math.round(b[1] * 100) + '%'; }).join(', ') + '.</p><p class="dim">싸우고 일하면 그때 쓴 능력치가 조금씩 단련된다. 단련은 레벨마다 ' + T.statTrain.perLevel + '까지.</p></div><div><h3>전투</h3>' +
      kv([['공격력', fmt(sh.A)], ['방어력', fmt(sh.R) + ' (피해 ' + pct(O.stats.reduction(sh.R)) + ' 감소)'], ['최대 HP', fmt(sh.maxHP)], ['최대 MP', fmt(sh.maxMP)], ['최대 지구력', fmt(sh.maxEND)],
        ['치명타 확률', pct(sh.crit)], ['치명타 피해', pct(sh.critDmg)], ['회피율', pct(sh.evade)], ['명중 보정', pct(sh.acc)], ['공격 속도', '+' + pct(sh.atkSpd)], ['이동 속도', pct(sh.moveSpd)], ['상태이상 저항', pct(sh.statusRes)],
        ['무기', (T.weapons[sh.wtype] || { name: '맨손' }).name + ', 사거리 ' + sh.range + 'm']].concat(Object.keys(sh.resist).filter(function (k) { return sh.resist[k] > 0; }).map(function (k) { return [(T.env[k] ? T.env[k].name : '모든 환경') + ' 저항', Math.round(sh.resist[k] * 100) + '%']; })));
    h += '</div></div><h3>숙련도</h3><div class="profs">';
    Object.keys(ch.profs).sort().forEach(function (k) {
      var lv = O.prog.profLevel(ch, k); if (lv <= 0 && ch.profs[k] < 50) return;
      var name = T.profs[k] || (k.indexOf('job:') === 0 ? ((jobById[k.slice(4)] || { name: '모험가' }).name + ' 직업') : k);
      h += '<div class="prof"><span>' + esc(name) + '</span><b>' + lv + '</b>' + mini(O.prog.profProgress(ch, k) * 100) + '</div>';
    });
    return h + '</div><p class="dim">100까지 오르고, 쓰러지면 모두 10% 줄어든다.</p>';
  }
  function plain(t) { return esc(t).replace(/오르\(Or\)|\bOr\b/g, '오르').replace(/\bEND\b/g, '지구력').replace(/ [·\/] /g, ', '); } // the design tables' short names
  function skillText(s) { return plain(s.detail).replace(/^S = 0,? /, '').replace(/S ?= ?([\d.]+)/g, function (m, v) { return '위력 ' + Math.round(v * 100) + '%'; }); } // S is the damage coefficient
  function skillCard(id, ch) {
    var s = skillById[id]; if (!s) return '';
    var act = s.slot[0] === 'a', prof = (ch.skillProf && ch.skillProf[id]) || 0;
    return '<div class="skill">' + sk(id, 1) + '<div><div class="sh"><b>' + esc(s.name) + '</b>' + (s.cat ? '<span class="dim">' + esc(s.cat) + '</span>' : '') +
      (s.primer.length ? '<span class="tag">콤보 준비: ' + s.primer.join(', ') + '</span>' : '') + (s.detonator.length ? '<span class="tag dt">콤보 폭발: ' + s.detonator.join(', ') + '</span>' : '') +
      (act ? '<span class="cost"><span>' + plain(s.resource) + '</span><span>' + mi('time') + ' ' + esc(s.cooldown) + '</span></span>' : '') + '</div><div>' + plain(s.desc) + '</div><div class="fx">' + skillText(s) + '</div>' +
      (act ? '<div class="dim">' + plain(s.cast.replace(/ \/ -$/, '')) + '</div><div class="dim">' + mini(prof) + '숙련 ' + prof.toFixed(1) + '%</div>' : '') + '</div></div>';
  }
  function tabSkills(ch) {
    if (!ch.job) return '<p>아직 직업이 없다. 공격, 회피, 가드, 점프만으로 싸운다.</p><p class="dim">Lv 15가 되면 지금까지 싸운 방식에 어울리는 세 갈래 길이 열린다. 싸우지 않고 생활만으로 특수 직업에 닿을 수도 있다.</p>';
    var h = '<h3>액티브' + (ch.activesLost ? ' <small class="bad">쓰러져서 잃은 기술을 되찾는 중</small>' : '') + '</h3>';
    (ch.skillsActive || []).forEach(function (id) { h += skillCard(id, ch); });
    h += '<h3>패시브</h3>' + O.dragon.kits(ch).map(function (k) { return skillCard(k + '.p1', ch) + skillCard(k + '.p2', ch); }).join('');
    if (ch.inherited && ch.inherited.length) h += '<h3>물려받은 기술</h3><p>' + ch.inherited.map(function (i) { return sk(i) + ' ' + esc(skillById[i].name); }).join(' &nbsp; ') + '</p>';
    return h + '<p class="dim">숙련이 70%를 넘은 기술은 다음 직업으로 물려줄 수 있다.</p>';
  }
  function dragonPic(n) { // the partner as it looks now, on the same floor as its tamer
    var k = 'dragon' + n, p, c; if (!figs[k]) { p = O.antics.sprite(O.monsters.classify(O.dragon.STAGE[n].name), [0, 36, 62, 92][n], 'idle', 0); c = document.createElement('canvas'); c.width = p.w; c.height = p.h; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(p.px), p.w, p.h), 0, 0); figs[k] = [c.toDataURL(), p.w]; }
    return '<div class="stand" style="width:224px;height:' + (n > 2 ? 232 : 176) + 'px"><img alt="" src="' + figs[k][0] + '" style="width:' + figs[k][1] * 2 + 'px;margin-left:-' + figs[k][1] + 'px;bottom:24px"></div>';
  }
  function dragonCard(ch) { // its stage, what the next one asks for, and which of its earlier skills go on being used
    var D = O.dragon, n = D.stage(ch), t = D.terms(ch, n + 1), kept = ch.inherited || [], list = D.keepable(ch);
    return '<h3>에테르온</h3><div class="jobtop">' + dragonPic(n) + '<div class="grow"><h2>' + D.STAGE[n].name + '</h2>' + (t ? '<p>둘 다 채우면 다음 모습으로 자란다: ' + D.STAGE[n + 1].name + '</p><div class="meter">' + gauge('레벨', ch.level, t[0]) + gauge('드래곤 테이머 숙련', O.prog.profLevel(ch, 'job:' + ch.job), t[1]) + '</div>' : '<p>다 자랐다. 하늘과 바다에서 이보다 큰 용은 없다.</p>') +
      '<p class="dim">쓰러지면 Lv 1부터 다시 시작하고 에테르온도 새끼로 돌아간다. 직업과 패시브 기술은 남는다.</p></div></div>' +
      (list.length ? '<h3>계속 쓰는 예전 기술 <small>' + kept.length + ' / ' + T.inheritMax + '</small></h3><div class="row">' + list.map(function (id) { var on = kept.indexOf(id) >= 0; return B('dragonKeep', sk(id) + ' ' + esc(skillById[id].name), on ? kept.filter(function (k) { return k !== id; }) : kept.slice(1 - T.inheritMax).concat(id), on ? 'on' : ''); }).join('') + '</div>' : '');
  }
  function tabJob(ch) {
    var job = ch.job ? jobById[ch.job] : null, stage = job ? job.tier + 1 : 1, r = T.evolve[stage], any = false, top = 1;
    var h = '<div class="jobtop">' + stand(lookOf(ch.look, ch.job, ch.equip), 2, idleOf(ch.job)) + '<div class="grow"><h2>' + (job ? job.name : '모험가') + '</h2><p class="dim">' + (job ? famById[job.family].name + (job.kind === 'combat' ? ', ' + job.tier + '차 직업' : ', 특수 직업') : '아직 정해진 길이 없다') + '</p>' + (job ? '<p>' + esc(job.desc || job.role) + '</p>' : '') + '</div></div>';
    if (job && job.id === O.dragon.JOB) h += dragonCard(ch);
    if (ch.offer) h += '<div class="note hl">새로운 길이 열렸다. ' + B('showOffer', '갈 수 있는 길 보기', undefined, 'big') + '</div>';
    else if ((!job || job.kind === 'combat') && r) {
      h += '<h3>' + stage + '차 전직까지</h3><div class="meter">' + gauge('레벨', ch.level, r.lv) + gauge('쌓은 행동', O.prog.rawAsSince(ch, ch.evoLv || 1), r.as) + (r.jobProf ? gauge(job.name + ' 숙련', O.prog.profLevel(ch, 'job:' + ch.job), r.jobProf) : '') + '</div>' +
        '<p class="dim">' + (r.jobProf ? '' : '전투 숙련도 하나를 10까지 올려도 된다.') + (stage === 3 ? 'G3 이상 보스 다섯 번, 두 대륙의 신뢰, 주력 숙련 60 가운데 하나도 이뤄야 한다.' : '') + '</p>';
    }
    h += '<h3>걸어온 길</h3><div class="meter two">';
    Object.keys(T.tags).forEach(function (t) { top = Math.max(top, ch.as && ch.as[t] ? ch.as[t].base : 0); });
    Object.keys(T.tags).forEach(function (t) { var v = ch.as && ch.as[t] ? ch.as[t].base : 0; h += gauge(T.tags[t].name.replace(/·/g, ', '), v, top, fmt(v)); });
    h += '</div><p class="dim">많이 한 행동일수록 막대가 길다. 전직할 때 이 기록에 맞는 길이 나온다.</p><h3>거쳐 간 직업</h3>';
    var unl = Object.keys(ch.unlocked || {});
    h += unl.length ? '<p>' + unl.map(function (j) { return '<span class="chip' + (j === ch.job ? ' now' : '') + '">' + sk(j + '.a1') + ' ' + jobById[j].name + '</span>'; }).join('') + '</p>' : '<p class="dim">아직 없다.</p>';
    h += '<h3>소문과 시련</h3>';
    Object.keys(ch.phases || {}).forEach(function (j) {
      var ph = ch.phases[j]; if (!ph || ch.unlocked[j]) return; any = true;
      var u = O.DATA.unlocks[j], jb = jobById[j], pr = Math.round(O.prog.phaseProgress(ch, u.p3) * 100);
      h += '<div class="note' + (ph >= 2 ? ' hl' : '') + '">' + (ph === 1 ? '<span class="dim">소문</span> ' + O.DATA.rumors[jb.family] : '<b class="gold">' + jb.name + '의 시련</b><br>' + esc(jb.unlockText) + '<div class="meter">' + gauge('진행', pr, 100, pr + '%') + '</div>') + '</div>';
    });
    if (!any) h += '<p class="dim">들려오는 소문이 없다. 여러 일을 해 보면 하나씩 들린다.</p>';
    if (ch.freeReclass && ch.level < T.freeReclassBefore) h += '<p class="good">다시 태어난 지 얼마 되지 않아, Lv 10 전까지 안전지대 제단에서 한 번은 값을 치르지 않고 직업을 바꿀 수 있다.</p>';
    return h;
  }
  function tabBag(ch) {
    function eslot(s, label, cls) {
      var it = ch.equip[s];
      return '<div class="eslot' + (cls || '') + '">' + (it ? cell(it.id) : '<div class="cell">' + ic(s, 1) + '</div>') + '<div>' + (it ? esc(itemName(it)) + (it.maxDur ? ' <span class="dim">' + Math.round(it.dur / it.maxDur * 100) + '%</span>' : '') + '<br>' + B('unequip', '해제', { slot: s }, 'tiny') : '<span class="dim">' + label + '</span>') + '</div></div>';
    }
    var h = '<div class="cols"><div><div class="doll">' + eslot('weapon', '무기') + stand(lookOf(ch.look, ch.job, ch.equip), 3, idleOf(ch.job)) + eslot('art1', '장신구', ' r') + eslot('offhand', '방패') + eslot('art2', '장신구', ' r') + eslot('fashion', '옷') + eslot('art3', '장신구', ' r') + eslot('oo', '온리원. 무기와 함께 낀다.', ' wide') + '</div>', i;
    h += selInv != null && ch.inv[selInv] ? itemDetail(ch, selInv) : '<p class="dim">옷은 겉모습만 바꾼다. 몸을 지키는 것은 방패, 체력, 정신력, 방어 숙련도다.</p>';
    h += '</div><div>';
    // user-to-user post (우체부: 아이템·오르·서신 원격 배송); anyone can receive
    if ((ch.inbox || []).length) h += '<h3>우편 <small>' + ch.inbox.length + '통</small></h3>' + ch.inbox.map(function (p, n) {
      return '<div class="li">' + (p.item ? cell(p.item.id, p.item.n) : ic('mail')) + '<span>' + esc(p.from) + (p.text ? '<br><span class="dim">' + esc(p.text) + '</span>' : '') + '</span>' + (p.or ? coin(p.or) : '') + B('mail', '받기', { do: 'take', idx: n }) + '</div>';
    }).join('');
    h += '<h3>소지품 <small>' + ch.inv.length + ' / ' + ch.invMax + '</small></h3><div class="grid">';
    ch.inv.forEach(function (it, n) { h += '<button class="cell' + (n === selInv ? ' sel' : '') + (O.prison.hot(it) ? ' hot' : '') + '"' + rarity(it.id) + ' data-cmd="selInv" data-arg="' + n + '" aria-label="' + esc(itemName(it)) + '">' + ico(it.id, 1) + (it.n > 1 ? '<b>' + it.n + '</b>' : '') + '</button>'; });
    for (i = ch.inv.length; i < ch.invMax; i++) h += '<div class="cell no"></div>';
    h += '</div>';
    if (ch.job === 'postman') h += '<h3>편지 부치기</h3><div class="row"><input id="mailto" placeholder="받는 사람"><input id="mailor" type="number" min="0" placeholder="오르"></div><div class="row"><input id="mailtext" class="grow" maxlength="120" placeholder="편지 내용">' + B('mailSend', '보내기') + '</div><p class="dim">물건은 소지품에서 골라 부친다.</p>';
    var col = Object.keys(ch.collect || {});
    if (col.length) h += '<h3>수집품 <small>쓰러져도 남는다</small></h3><p>' + col.map(function (k) { return (C.items[k] ? C.items[k].name : { col_fossil: '화석', col_rune_tablet: '룬 석판', col_score: '고대 악보', col_apeiron_clue: '아페이론 단서', col_memory_crystal: '기억의 결정', col_shadow_relic: '그림자 유물' }[k] || k) + ' ' + ch.collect[k]; }).join(', ') + '</p>';
    return h + '</div></div>';
  }
  function itemDetail(ch, i) {
    var it = ch.inv[i], d = C.items[it.id] || {}, wt = d.wtype && T.weapons[d.wtype], oo = d.onlyOne && T.onlyOne.find(function (o) { return o.id === d.onlyOne; });
    var h = '<div class="item">' + cell(it.id, it.n) + '<div><div class="ttl">' + esc(itemName(it)) + '</div><div class="dim">' + (T.gradeShort[d.grade] || (d.cat === 'oo' ? '세상에 하나뿐인 물건' : '')) + '</div>' + (d.desc ? '<p' + (d.onlyOne ? ' class="gold"' : '') + '>' + esc(d.desc) + '</p>' : '') +
      (wt ? '<p>공격력 ' + (it.great ? wt.great : wt.atk)[d.grade - 1] + ', 내구도 ' + it.dur + '/' + it.maxDur + '<br>' + esc(wt.trait) + (d.grade >= 4 ? '<br>' + esc(wt.g4) : '') + '</p>' : '') +
      (oo ? '<p>' + (oo.atk ? '공격력 ' + oo.atk * (it.sealed ? T.onlyOneSealed : 1) + (it.sealed ? ', 봉인을 풀면 ' + oo.atk : '') + '<br>' : '') + '무기와 함께 낀다. 둘 가운데 높은 공격력으로 싸운다.</p>' : coin(C.priceOf(it.id, it))) + (O.prison.hot(it) ? '<p class="bad">경비병에게 붙잡히면 몰수된다.</p>' : '') + '</div><div class="row">';
    if (/wpn|shd|art|fas|oo/.test(d.cat)) { h += B('equip', '장착', { idx: i }); if (d.cat === 'wpn' && d.wtype === 'shield') h += B('equip', '주 무기로', { idx: i, main: true }); }
    if (d.use) h += B('use', '사용', { idx: i });
    if (d.cat === 'fas') h += B('modify', '염색', { idx: i });
    if (shopCtx) h += B('sell', '판매', { idx: i, n: it.n });
    if (G.atStation('auction')) h += B('auctionList', '경매 등록', { idx: i });
    if (G.char.house && G.atStation('house')) h += B('house', '창고에 넣기', { do: 'store', idx: i });
    if (ch.job === 'postman') h += B('mailbox', '우편함에 넣기', { do: 'store', idx: i }) + B('mailItem', '부치기', { idx: i, n: it.n });
    return h + B('discard', '버리기', { idx: i, n: it.n }, 'warn') + '</div></div>';
  }
  function tabJournal(ch) {
    var h = '<h3>맡은 의뢰</h3>', any = false;
    function quest(icon, title, sub, n) { any = true; h += '<div class="quest">' + ic(icon) + '<div class="grow"><b>' + esc(title) + '</b>' + (sub ? '<div class="dim">' + esc(sub) + '</div>' : '') + '</div>' + (n || '') + '</div>'; }
    Object.keys(ch.npcReq || {}).forEach(function (nid) {
      var q = ch.npcReq[nid], to = q.obj.talk && npcById[q.obj.talk]; if (!q.accepted) return;
      quest('request', q.title, (npcById[nid] ? npcById[nid].name + '의 부탁' : '') + (to ? '. ' + subById[to.sub].name + '의 ' + to.name + '에게' : ''), q.obj.kill ? '<b>' + (q.progress || 0) + ' / ' + q.obj.kill[1] + '</b>' : '');
    });
    (ch.quests.active || []).forEach(function (q) { quest('special', q.title, goal(q.obj)); });
    if (!any) h += '<p class="dim">맡은 일이 없다. 마을 사람들에게 말을 걸어 보자.</p>';
    h += '<h3>여행 기록</h3>';
    (ch.journal || []).slice(0, 40).forEach(function (j) { h += '<div class="jl">' + esc(String(j.text).replace(/^✦ /, '')) + '</div>'; });
    return h;
  }
  // what a special quest asks for, in words
  var DEEDS = { night_observe: '밤하늘을 #번 관측한다', cleanup: '더럽혀진 곳을 #번 정화한다', dream_trial: '꿈속의 시련을 이겨 낸다', dark_survive: '어둠 속에서 오래 버틴다', ancient_docs: '고대 문서를 #번 정리한다',
    public_req: '게시판의 의뢰를 #번 해낸다', trade_volume: '# 오르어치를 교역한다', soul_offering: '방황하는 영혼에게 공물을 바친다' };
  function goal(o) {
    var c = C.items;
    return o.gather ? c[o.gather[0]].name + ' ' + o.gather[1] + '개를 채집한다' : o.deliver ? c[o.deliver[0]].name + ' ' + o.deliver[1] + '개를 가져온다' : o.kill ? o.kill[0] + ' ' + o.kill[1] + '마리를 쓰러뜨린다' :
      o.craftGreat ? '걸작을 ' + o.craftGreat + '번 만든다' : o.counter ? (DEEDS[o.counter[0]] || '맡은 일을 한다').replace('#', fmt(o.counter[1])) : '';
  }
  // X. 세계관 상세 역사 및 국가·세력도 + 몬스터 도감 (condensed from the design document)
  var LORE = [
    ['창세의 시대', '네 창조주가 세계를 빚었다. 생명의 케레스는 지상 에르데온의 대지와 숲을, 지각과 시간의 크로노스는 빛이 닿지 않는 수직 지하 카타브라를, 폭풍의 아이올로스는 하늘의 부유섬 아에리온을, 심연의 오케아노스는 수압 아래 해저 탈라시아를 세웠다.'],
    ['신들의 안식과 고대 문명', '창조주들은 직접 개입하지 않기로 하고 「균형의 법칙」을 정한 뒤, 권능을 담은 네 수호신을 평범한 짐승의 모습으로 남기고 안식에 들었다. 방랑 사슴, 크리스탈 몰러 두더지, 구름여우, 펄 쉘 거북이 그들이다. 그 뒤로 지하의 드워마르, 해저의 아틀란티스, 천공의 아스트라이아가 번성했다.'],
    ['대붕괴', '드워마르는 금지된 7층 타르타로스를 뚫었고, 아틀란티스는 생태계를 조작했으며, 아스트라이아는 시공간 마법에 손댔다. 금기가 깨지자 최심부의 재앙이 깨어나 문명을 짓밟았고, 언데드와 타락한 고대 병기가 폐허를 점거했다.'],
    ['재앙의 잔재', '아에리온의 오르페우스의 천상룡, 탈라시아의 아틀란티스의 심장, 그리고 각 대륙 최심부의 재앙들이 수하를 거느리고 잠들어 있다. 망령 현자 모르페우스가 심연을 감시한다.']
  ];
  function tabLore(ch) {
    var h = LORE.map(function (l) { return '<h3>' + l[0] + '</h3><p class="read">' + l[1] + '</p>'; }).join(''), seen = Object.keys(ch.codex || {});
    h += '<h3>나라와 세력</h3>' + kv(W.factions.map(function (f) {
      var riv = facById[f.rival]; return [esc(f.name) + ' <span class="dim">' + esc((realmById[f.realm] || {}).name || '') + '</span>', riv ? '<span class="dim">' + esc(riv.name) + '와(과) 앙숙</span>' : ''];
    }));
    h += '<h3>수호신</h3>' + kv(W.guardians.map(function (g) { return [esc(g.name), '<span class="dim">' + esc(g.essence) + '</span>']; }));
    h += '<h3>몬스터 도감 <small>' + seen.length + ' / ' + W.monsters.length + '</small></h3>' + W.realms.map(function (r) {
      var list = W.monsters.filter(function (m) { return ch.codex && ch.codex[m.id] != null && W.subregions.some(function (s) { return s.realm === r.id && s.monsters.indexOf(m.id) >= 0; }); });
      return '<h4>' + ic(r.id) + ' ' + esc(r.name) + '</h4>' + (list.length ? '<div class="profs">' + list.map(function (m) { return '<div class="prof"><span>' + esc(m.name) + '</span><b>' + fmt(ch.codex[m.id]) + '</b></div>'; }).join('') + '</div>' : '<p class="dim">아직 만난 몬스터가 없다.</p>');
    }).join('');
    return h;
  }
  function tabMap(ch) {
    var adm = !!(G.admin && G.admin.chars), mage = ch.job && jobById[ch.job].family === 'mage', h = ''; // adm: the admin key was taken on this connection, so every place is one tap away
    W.realms.forEach(function (r) {
      h += '<h3>' + ic(r.id) + r.name + ' <small>' + esc(r.title) + '</small></h3>';
      W.regions.filter(function (g) { return g.realm === r.id; }).forEach(function (g) {
        h += '<div class="region"><div><b>' + esc(g.name) + '</b><small>' + g.subregions.filter(function (s) { return ch.visited[s]; }).length + ' / ' + g.subregions.length + '</small></div><div class="subs">';
        g.subregions.forEach(function (sid) {
          var s = subById[sid], here = sid === ch.sub, vis = ch.visited[sid], go = here ? '' : adm ? 'admGo' : mage && vis && s.kind === 'safe' ? 'teleport' : ''; // the whole place is the button (a finger-sized target)
          h += '<' + (go ? 'button' : 'div') + ' class="sub' + (here ? ' here' : '') + (vis ? ' vis' : '') + (go ? ' go" data-cmd="' + go + '" data-arg=\'' + esc(JSON.stringify({ to: sid })) + '\'' : '"') + (vis && s.monsterType ? ' title="' + esc(s.monsterType) + '"' : '') + '>' +
            (here ? mi('pin') : '') + ic(s.kind) + (vis || adm ? esc(s.name) + (s.grade ? ' <span class="dim">G' + s.grade + '</span>' : '') : '?') + '</' + (go ? 'button' : 'div') + '>';
        });
        h += '</div></div>';
      });
    });
    return h + '<p class="dim">' + (adm ? '관리자는 장소를 누르면 바로 옮겨 가요. 가 본 적 없는 곳과 다른 대륙, 던전, 보스 방도 돼요.' : mage ? '파란 안전지대를 누르면 MP 60을 써서 순간이동한다.' : '다른 대륙으로는 에르데온의 열기구, 승강기, 잠수선을 타고 간다. 뱃삯은 15~30 오르.') + '</p>';
  }
  function stage(v) { var st = O.rep.stageOf(v); return '<b class="st' + st + '">' + O.rep.stageInfo(st).name.split(' (')[0] + ' ' + fmt(v) + '</b>'; }
  function tabRep(ch) {
    var h = '<h3>세력</h3><div class="meter wide">';
    W.factions.forEach(function (f) { var v = O.rep.fac(ch, f.id), w = Math.min(50, Math.abs(v) / 200); h += '<span>' + esc(f.name) + '</span><div class="bar rp ' + (v < 0 ? 'neg' : '') + '"><i style="left:' + (v < 0 ? 50 - w : 50) + '%;width:' + w + '%"></i></div>' + stage(v); });
    h += '</div><p class="dim">한 세력과 가까워지면 앙숙인 세력과는 멀어진다.</p>';
    var known = Object.keys(ch.rep.npc || {}).filter(function (n) { return npcById[n]; });
    if (known.length) h += '<h3>사람들</h3>' + kv(known.map(function (n) { return ['<span class="gold">' + esc(npcById[n].name) + '</span> ' + esc(subById[npcById[n].sub].name), stage(ch.rep.npc[n])]; }));
    h += '<h3>대륙의 수호신</h3>';
    W.guardians.forEach(function (g) { h += '<div class="note' + (ch.guardianPower === g.power ? ' hl' : '') + '"><b class="gold">' + esc(g.name) + '</b> ' + (ch.guardianPower === g.power ? '내가 그 대리인이다' : G.registry && G.registry.guardians && G.registry.guardians[g.id] ? '<span class="dim">이미 다른 이가 대리인이 되었다</span>' : '<span class="dim">' + esc(g.title) + '를 기다린다</span>') + '<br>' + esc(g.powerDesc) + '</div>'; });
    h += '<h3>평판에 따라 달라지는 것</h3>';
    T.repStages.slice().reverse().forEach(function (s) { h += '<p><b class="st' + s.stage + '">' + s.name.split(' (')[0] + '</b> <span class="dim">' + fmt(s.min) + '부터</span> ' + esc(s.desc) + '</p>'; });
    return h;
  }
  // ---------------- party: other players and hired adventurers ----------------
  function others() { return !G.offline || !!G.net.code; } // there can be other players here
  function face(look, job, fa) { return '<div class="cell"><img class="ico x2" alt="" src="' + fig(lookOf(look, job, fa && { fashion: { id: fa } }), 'head') + '"></div>'; }
  function rank(p) { return 'Lv ' + p.lv + ' ' + esc(jobById[p.job] ? jobById[p.job].name : '모험가'); }
  function person(p, note, end) { return '<div class="li">' + face(p.look, p.job, p.fa) + '<span><b>' + esc(p.n) + '</b>' + (p.lead ? ' <span class="gold">대장</span>' : '') + '<br><span class="dim">' + rank(p) + (note ? ', ' + note : '') + '</span></span>' + (end || '') + '</div>'; }
  function tabParty(ch) {
    var P = G.party, h = '', mates = ch.companions || [], C = T.contrib, free = G.who && G.who.filter(function (p) { return !G.mates[p.id]; }), boss = P && P.list.some(function (p) { return p.lead && p.id === ch.id; });
    if (others()) {
      h += '<h3>파티' + (P ? ' <small>' + P.list.length + ' / ' + P.cap + '명</small>' : '') + '</h3>' + (P ? P.list.map(function (p) {
        return person(p, p.off ? '<span class="bad">접속 끊김</span>' : esc(subById[p.sub].name), (p.pt != null ? '<span class="part gold">기여 ' + p.pt + '%</span>' : '') + (boss && p.id !== ch.id ? B('party', '내보내기', { do: 'kick', id: p.id }) : ''));
      }).join('') + '<p class="dim">경험치, 오르, 물건 모두 ' + C.even * 100 + '%는 똑같이, ' + (100 - C.even * 100) + '%는 기여도대로 나눈다. 준 피해가 바탕이고, 앞에서 맞아 준 몫과 치유하고 지켜 준 몫이 더해진다.</p>' + B('party', '파티에서 나가기', { do: 'leave' }) :
        '<p class="dim">아직 혼자다. 함께할 사람을 부르자.</p>');
      h += '<h3>부르기</h3><div class="row"><input id="invname" maxlength="20" placeholder="이름" aria-label="초대할 사람의 이름">' + B('invite', '초대') + B('tab', '다시 찾기', 'party') + '</div>' + (!free ? '' : free.length ? free.map(function (p) {
        return person(p, p.here ? '같은 곳에 있다' : '', p.busy ? '<span class="part dim">다른 파티</span>' : B('invite', '초대', p.id));
      }).join('') : '<p class="dim">지금 접속한 다른 사람이 없다.</p>');
    }
    h += '<h3>고용한 동료 <small>' + mates.length + ' / ' + O.companions.CAP + '명</small></h3>';
    mates.forEach(function (c) { h += person({ look: { skin: U.hash(c.id) % 4, hair: U.hash(c.name) % 6 }, job: c.job, n: c.name, lv: c.level }, '', B('party', '떠나보내기', { do: 'dismiss', id: c.id })); });
    return h + (mates.length ? '' : '<p class="dim">여관에 가면 모험가를 고용할 수 있다.</p>');
  }
  // an invitation: a plate over everything that never stops the game. Y or a tap answers it, and it goes by itself
  var asks = [];
  function ask(m) { // null: none left (a new character came in)
    asks = m ? asks.filter(function (a) { return a.id !== m.id; }).concat(m) : [];
    if (m) { m.until = performance.now() + m.left * 1000; O.audio.play('rare'); }
    plate();
  }
  function plate() {
    var now = performance.now(), el = $('ask'), a; asks = asks.filter(function (x) { return x.until > now; }); a = asks[0];
    if (!a) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'ask'; el.setAttribute('role', 'alert'); document.body.appendChild(el); }
    put(el, '<div class="li">' + face(a.look, a.job, a.fa) + '<span><b>' + esc(a.from) + '</b> <span class="dim">' + rank(a) + '</span><br>' + (a.n > 1 ? a.n + '명이 함께하는 ' : '') + '파티에 초대했다.</span></div><div class="row">' + B('answer', '수락' + (document.body.classList.contains('touch') ? '' : ' <kbd>Y</kbd>'), true, 'big') + B('answer', '거절', false) + '</div>' + mini(100));
    el.querySelector('.mini i').style.width = (a.until - now) / a.left / 10 + '%';
  }
  function answer(yes) {
    var a = asks.shift(); if (!a) return;
    G.send({ op: 'party', do: yes ? 'accept' : 'decline', id: a.id });
    if (yes) asks = []; // joining ends the others too
    plate();
  }
  // ---------------- admin: the site owner's tools, one section at a time (the server checks the key; this only draws the forms) ----------------
  var ADM_SECS = [['item', '아이템'], ['grow', '돈·레벨'], ['job', '직업'], ['stat', '능력치'], ['prof', '숙련도'], ['char', '캐릭터'], ['party', '봇 파티'], ['acct', '계정'], ['notice', '공지']];
  var ADM_CATS = [['con', '소모품'], ['wpn', '무기'], ['shd', '방패'], ['art', '장신구'], ['fas', '패션'], ['tool', '도구'], ['trade', '교역품'], ['key', '증서'], ['book', '책'],
    ['oo', '온리원'], ['node', '채집 재료'], ['mob', '몬스터 재료'], ['mat', '기타 재료']];
  var ADM_KIND = { field: '사냥터', safe: '마을', dungeon: '던전', raid: '레이드', boss: '보스' };
  var admTree = null; // category -> [[group name, [item ids]]]: gathered materials by node, monster drops by the region the monster lives in
  function admItemTree() {
    if (admTree) return admTree;
    var mobReg = {}, nodeName = {}, idx = {};
    admTree = {};
    W.subregions.forEach(function (s) { (s.monsters || []).concat(s.raid || []).forEach(function (m) { if (!mobReg[m]) mobReg[m] = regById[s.region].name; }); });
    for (var id in C.items) {
      var d = C.items[id], cat = d.cat !== 'mat' ? d.cat : d.node ? 'node' : d.mob ? 'mob' : 'mat';
      var g = cat === 'node' ? (nodeName[d.node] = nodeName[d.node] || d.name + ' 계열') : cat === 'mob' ? mobReg[d.mob] || '기타' : '', k = cat + '|' + g;
      if (!idx[k]) { idx[k] = [g, []]; (admTree[cat] = admTree[cat] || []).push(idx[k]); }
      idx[k][1].push(id);
    }
    return admTree;
  }
  function opt(v, label, sel) { return '<option value="' + esc(v) + '"' + (v === sel ? ' selected' : '') + '>' + esc(label) + '</option>'; }
  function admSel(id, opts) { return '<select id="' + id + '">' + opts + '</select>'; }
  function admNum(id, f, lo, hi) { return '<input id="' + id + '" type="number" min="' + lo + '" max="' + hi + '"' + (lo < 0 ? '' : ' inputmode="numeric"') + ' value="' + esc(f[id] != null ? f[id] : 1) + '">'; } // minus sign: no numeric pad
  function admText(id, f, max, val, ph) { return '<input id="' + id + '" maxlength="' + max + '" autocomplete="off"' + (ph ? ' placeholder="' + ph + '"' : '') + ' value="' + esc(f[id] != null ? f[id] : val || '') + '">'; }
  function admBotCfg(i, f) { // the party's settings (server: companions.js): one for all of this character's bots
    var cfg = i.botCfg || { sync: 0, skill: 'some', hp: 0, mp: 0 }, CP = O.companions, pot = C.items;
    function cur(id, v) { return f[id] != null ? f[id] : String(v); }
    function line(id, v) { return admSel(id, CP.POT.map(function (p) { return opt(String(p), p ? p + '% 아래' : '안 먹음', cur(id, v)); }).join('')); }
    var modes = []; for (var k in CP.MODES) modes.push(opt(k, CP.MODES[k], cur('admbskill', cfg.skill)));
    return '<h3>봇 설정 <small>' + esc(i.name) + '의 봇 모두에게, 안내 중인 초보 모험가는 빼고</small></h3>' +
      admRow('스펙', admSel('admbsync', opt('0', '각자 스펙 (기본)', cur('admbsync', cfg.sync)) +
        opt('1', i.name + '의 스펙과 같게', cur('admbsync', cfg.sync))), '같게 하면 공격력, HP, 방어, 치명타, 속도를 맞춰요. 무기와 사거리, 직업 스킬은 봇 그대로예요.') +
      admRow('스킬 쓰는 때', admSel('admbskill', modes.join(''))) +
      admRow('포션 먹는 때',
        'HP ' + line('admbhp', cfg.hp) + ' MP ' + line('admbmp', cfg.mp) + B('adm', '정하기', { do: 'botcfg', sync: '#admbsync', skill: '#admbskill', hp: '#admbhp', mp: '#admbmp' }),
        '공짜라 가방 포션은 줄지 않아요. ' + CP.POT_CD + '초에 한 번 HP ' + pot.con_potion_hp1.use.healPct + '%, MP ' + pot.con_potion_mp1.use.mpPct + '%를 채워요.');
  }
  function admRow(label, inner, note) { return '<h4>' + label + '</h4><div class="row">' + inner + '</div>' + (note ? '<p class="dim">' + note + '</p>' : ''); }
  function admItemOpts(f) {
    var q = (f.admq || '').trim(), h = '', gs = admItemTree()[f.admcat || ADM_CATS[0][0]] || [], g = gs[+f.admgrp || 0] || gs[0];
    if (q) { for (var id in C.items) if (C.items[id].name.indexOf(q) >= 0) h += opt(id, C.items[id].name, f.admitem); } // a name search looks in every category
    else if (g) g[1].forEach(function (id) { h += opt(id, C.items[id].name, f.admitem); });
    return h || '<option value="">(없음)</option>';
  }
  var ADM_BODY = {
    item: function (i, f) {
      var tree = admItemTree(), cat = f.admcat || ADM_CATS[0][0], gs = tree[cat] || [], ids = Object.keys(i.bag);
      return admRow('종류', admSel('admcat', ADM_CATS.map(function (c) { return opt(c[0], c[1] + ' (' + (tree[c[0]] || []).reduce(function (n, g) { return n + g[1].length; }, 0) + ')', cat); }).join('')) +
        (gs.length > 1 ? admSel('admgrp', gs.map(function (g, k) { return opt(String(k), g[0] + ' (' + g[1].length + ')', String(f.admgrp || 0)); }).join('')) : '')) +
        admRow('아이템 <small>이름으로 찾으면 모든 종류에서 찾아요</small>', admText('admq', f, 20, '', '예: 포션') + admSel('admitem', admItemOpts(f))) +
        admRow('개수', admNum('admn_item', f, 1, 1e9) + B('adm', '주기', { do: 'give', item: '#admitem', n: '#admn_item' }) + B('adm', '빼앗기', { do: 'take', item: '#admitem', n: '#admn_item' })) +
        '<h3>' + esc(i.name) + '의 가방 <small>' + i.slots + ' / ' + i.invMax + '칸, 장착한 장비는 빼고</small></h3>' +
        (ids.length ? '<table class="stats">' + ids.map(function (id) {
          return '<tr><td>' + esc(C.items[id] ? C.items[id].name : id) + '</td><td>×' + i.bag[id].toLocaleString() + '</td><td>' + B('adm', '모두 빼앗기', { do: 'take', item: id, n: i.bag[id] }, 'tiny') + '</td></tr>';
        }).join('') + '</table>' : '<p class="dim">가방이 비었어요.</p>');
    },
    grow: function (i, f) {
      return admRow('오르 <small>지금 ' + i.or.toLocaleString() + '</small>', admNum('admn_or', f, 1, 1e9) + B('adm', '주기', { do: 'give', item: 'or', n: '#admn_or' }) + B('adm', '빼앗기', { do: 'take', item: 'or', n: '#admn_or' })) +
        admRow('레벨 <small>지금 ' + i.level + '</small>', admNum('admn_lv', f, 1, T.maxLevel) + B('adm', '올리기', { do: 'give', item: 'level', n: '#admn_lv' }) + B('adm', '내리기', { do: 'take', item: 'level', n: '#admn_lv' }), '올리면 스탯 포인트도 받아요. 내려도 능력치와 포인트는 그대로예요.') +
        admRow('경험치 <small>지금 ' + Math.floor(i.exp).toLocaleString() + ' / ' + i.next.toLocaleString() + '</small>', admNum('admn_exp', f, 1, 1e9) + B('adm', '주기', { do: 'give', item: 'exp', n: '#admn_exp' })) +
        admRow('스탯 포인트 <small>지금 ' + i.points + '</small>', admNum('admn_pt', f, 1, 1e9) + B('adm', '주기', { do: 'give', item: 'points', n: '#admn_pt' }) + B('adm', '빼앗기', { do: 'take', item: 'points', n: '#admn_pt' }));
    },
    job: function (i, f) {
      var fams = O.DATA.jobs.families, now = jobById[i.job], fam = f.admfam || (now ? now.family : fams[0].id);
      var jobs = O.DATA.jobs.jobs.filter(function (j) { return j.family === fam; }).sort(function (x, y) { return x.tier - y.tier; });
      return admRow('계열', admSel('admfam', fams.map(function (m) { return opt(m.id, m.name + (m.kind === 'combat' ? ' (전투)' : ' (특수)'), fam); }).join(''))) +
        admRow('직업 <small>지금 ' + (now ? esc(now.name) : '모험가') + '</small>', admSel('admjob', jobs.map(function (j) { return opt('job:' + j.id, j.tier + '차 ' + j.name, f.admjob); }).join('')) +
          B('adm', '이 직업으로 바꾸기', { do: 'give', item: '#admjob', n: 1 }), '수수료와 대기 시간 없이 바로 바뀌어요. 바꾼 직업은 그 플레이어의 직업 목록에도 남아요.') +
        admRow('직업 숙련도 <small>0~' + T.profMax + ' 레벨, 다음 차수로 전직할 때 필요해요</small>', admSel('admjobp', jobs.map(function (j) { return opt('job:' + j.id, j.tier + '차 ' + j.name + ' (지금 Lv ' + (i.profs['job:' + j.id] || 0) + ')', f.admjobp || 'job:' + i.job); }).join('')) +
          admNum('admn_jobp', f, 0, T.profMax) + B('adm', '정하기', { do: 'prof', prof: '#admjobp', n: '#admn_jobp' }));
    },
    stat: function (i, f) {
      return admRow('능력치 <small>1~' + T.statCap + '</small>', admSel('admstat', T.stats.map(function (s) { return opt(s, T.statNames[s] + ' (지금 ' + Math.round(i.stats[s] * 100) / 100 + ')', f.admstat); }).join('')) +
          admNum('admn_stat', f, 1, T.statCap) + B('adm', '정하기', { do: 'stat', stat: '#admstat', n: '#admn_stat' })) +
        admRow('세력 평판 <small>-10,000~10,000</small>', admSel('admfac', W.factions.map(function (x) { return opt(x.id, x.name + ' (지금 ' + Math.round(i.rep[x.id] || 0) + ')', f.admfac); }).join('')) +
          admNum('admn_rep', f, -10000, 10000) + B('adm', '정하기', { do: 'rep', fac: '#admfac', n: '#admn_rep' }));
    },
    prof: function (i, f) { // one proficiency (weapon and combat, life, skill), or a whole group at once
      var life = Object.keys(T.profs).filter(function (k) { return T.profsCombat.indexOf(k) < 0; }), now = jobById[i.job];
      var fjobs = now ? O.DATA.jobs.jobs.filter(function (j) { return j.family === now.family; }).length : 0;
      function one(k) { return opt(k, T.profs[k] + ' (지금 Lv ' + (i.profs[k] || 0) + ')', f.admprof); }
      function grp(label, inner) { return inner ? '<optgroup label="' + label + '">' + inner + '</optgroup>' : ''; }
      return admRow('숙련도 하나씩 <small>0~' + T.profMax + ' 레벨</small>', admSel('admprof', grp('무기·전투', T.profsCombat.map(one).join('')) + grp('생활', life.map(one).join('')) +
          grp('스킬 (70 이상이면 전직할 때 물려받을 수 있어요)', i.skills.map(function (id) { return opt('skill:' + id, skillById[id].name + ' (지금 Lv ' + Math.floor(i.skillProf[id] || 0) + ')', f.admprof); }).join(''))) +
          admNum('admn_prof', f, 0, T.profMax) + B('adm', '정하기', { do: 'prof', prof: '#admprof', n: '#admn_prof' })) +
        admRow('한꺼번에 정하기', admSel('admprofall', [['weapon', '무기·전투 전부 (' + T.profsCombat.length + '개)'], ['life', '생활 전부 (' + life.length + '개)'],
          ['skill', '스킬 전부 (' + i.skills.length + '개)'], ['job', (now ? famById[now.family].name : '지금 계열') + ' 직업 전부 (' + fjobs + '개)'], ['all', '위의 것 모두']].map(function (g) {
          return opt('all:' + g[0], g[1], f.admprofall); }).join('')) + admNum('admn_profall', f, 0, T.profMax) + B('adm', '정하기', { do: 'prof', prof: '#admprofall', n: '#admn_profall' }), '직업 숙련도는 직업 탭에서 하나씩도 정할 수 있어요.');
    },
    party: function (i, f) { // AI party members (the inns' hired adventurers): any combat job, free and anywhere
      var fams = O.DATA.jobs.families.filter(function (x) { return x.kind === 'combat'; }), fam = f.admbfam || fams[0].id;
      var jobs = O.DATA.jobs.jobs.filter(function (j) { return j.family === fam; }).sort(function (x, y) { return x.tier - y.tier; });
      var mine = i.bots.filter(function (b) { return !b.escort; }).length;
      return admRow('봇 동료 넣기 <small>지금 ' + i.bots.length + ' / ' + i.botMax + '명</small>',
          admSel('admbfam', fams.map(function (x) { return opt(x.id, x.name, fam); }).join('')) + admSel('admbjob', jobs.map(function (j) { return opt(j.id, j.tier + '차 ' + j.name, f.admbjob); }).join('')) +
          admNum('admn_bot', f, 1, i.botMax) + B('adm', '넣기', { do: 'bot', job: '#admbjob', n: '#admn_bot' }), esc('전투 직업만 돼요. 레벨은 ' + i.name + '을(를) 따라가요.')) +
        '<h3>' + esc(i.name) + '의 파티</h3>' + (i.bots.length ? i.bots.map(function (b) {
          return '<div class="li"><span>' + esc(b.name) + ' <span class="dim">' + esc(jobById[b.job].name) + '</span></span>' + (b.escort ? '<span class="dim">(안내 중인 초보 모험가)</span>' : B('adm', '빼기', { do: 'unbot', id: b.id }, 'tiny')) + '</div>';
        }).join('') + (mine > 1 ? B('adm', '모두 빼기', { do: 'unbot' }) : '') : '<p class="dim">봇 동료가 없어요.</p>') + admBotCfg(i, f);
    },
    char: function (i, f) {
      var here = subById[i.sub], reg = f.admreg || here.region;
      return admRow('이름 <small>12자까지</small>', admText('admname', f, 12, i.name) + B('adm', '바꾸기', { do: 'rename', name: '#admname' })) +
        admRow('칭호 <small>지금 ' + (i.titles.length ? esc(i.titles.join(', ')) : '없음') + '</small>', admText('admtitle', f, 16, '', '예: 전설의 용사') +
          B('adm', '주기', { do: 'title', text: '#admtitle' }) + B('adm', '지우기', { do: 'untitle', text: '#admtitle' }), '맨 앞 칭호가 머리 위에 보여요.') +
        admRow('수호신 대리인 <small>지금 ' + (i.guardian ? esc(gdById[i.guardian].title) : '없음') + '</small>',
          admSel('admgd', opt('', '없음 (대리인 그만두기)', f.admgd != null ? f.admgd : i.guardian) + W.guardians.map(function (g) {
            return opt(g.id, g.name + ', ' + g.title + (i.gd[g.id] ? ' (지금 ' + i.gd[g.id] + ')' : ''), f.admgd != null ? f.admgd : i.guardian);
          }).join('')) + B('adm', '정하기', { do: 'guardian', g: '#admgd' }), '조건 없이 바로 돼요. 서버에 한 명씩이라 맡고 있던 사람은 자격을 잃어요.') +
        admRow('보내기 <small>지금 ' + esc(here.name) + '</small>', admSel('admreg', W.regions.map(function (r) { return opt(r.id, realmById[r.realm].name + ', ' + r.name, reg); }).join('')) +
          admSel('admsub', regById[reg].subregions.map(function (id) { return opt(id, subById[id].name + ' (' + (ADM_KIND[subById[id].kind] || subById[id].kind) + ')', f.admsub); }).join('')) +
          B('adm', '보내기', { do: 'move', sub: '#admsub' }), '내 캐릭터는 지도 탭에서 장소를 눌러도 바로 가요.') +
        admRow('감옥 <small>지금 ' + (i.jail ? esc(O.DATA.prisons[i.jail.at].name) + ', ' + T.prison.grades[i.jail.grade].name + (i.jail.out ? ', 달아나는 중' : ', 남은 형량 ' + O.prison.span(i.jail.left)) : '갇혀 있지 않음') + '</small>',
          (i.jail && !i.jail.out ? '' : admSel('admgrade', [1, 2, 3].map(function (g) { return opt('' + g, T.prison.grades[g].name + ' (' + T.prison.grades[g].min + '분)', f.admgrade); }).join('')) + B('adm', '가두기', { do: 'jail', grade: '#admgrade' })) +
          (i.jail ? B('adm', '풀어 주기', { do: 'free' }) : ''), '지금 있는 대륙의 감옥에 가둬요. 갇힌 사람을 다른 곳으로 보내면 먼저 풀려나요.') +
        admRow('최종 보스 <small>지금 ' + (i.last ? '나타남' : '나타나지 않음') + '</small>', i.last ? '' : B('adm', '나타나게 하기', { do: 'raids' }), '다른 궁극 보스를 모두 쓰러뜨린 것으로 해요. 아페이론의 공허 구덩이로 가면 3초 뒤 절대공허 아페이론이 나와요.') +
        admRow('그 밖에', B('adm', i.dead ? '부활시키기' : 'HP·MP·지구력 채우기', { do: 'heal' }) + B('adm', '접속 끊기', { do: 'kick' }) +
          B('adm', '캐릭터 지우기', { do: 'delete', ask: i.name + ' 캐릭터를 정말 지울까요? 되돌릴 수 없어요.' }, 'warn'));
    },
    acct: function (i, f) {
      if (!i.acct) return '<p>' + esc(i.name + '은(는) 계정 없이 만든 캐릭터라 계정 기능을 쓸 수 없어요.') + '</p>';
      return '<p>계정 아이디: <b>' + esc(i.acct) + '</b>' + (i.ban ? ' <b class="bad">(막힘)</b>' : '') + '</p>' +
        admRow('새 비밀번호 <small>4~64자</small>', admText('admpw', f, 64, '', '새 비밀번호') + B('adm', '비밀번호 바꾸기', { do: 'pw', pw: '#admpw' }), '바꾸면 그 계정의 자동 로그인이 풀려요.') +
        admRow('막기', i.ban ? B('adm', '막기 풀기', { do: 'unban' }) : B('adm', '계정 막기', { do: 'ban', ask: i.acct + ' 계정을 막을까요? 로그인할 수 없게 되고, 지금 접속 중이면 끊겨요.' }, 'warn'));
    },
    notice: function (i, f) {
      return admRow('지금 접속한 모두에게 <small>200자까지</small>', admText('admnotice', f, 200, '', '예: 오늘 밤 10시에 점검해요') + B('adm', '보내기', { do: 'notice', text: '#admnotice' }), '화면 알림과 일지에 남아요.');
    }
  };
  function tabAdmin() {
    if (!G.account) return '<p>관리자 기능은 사이트 서버에 로그인했을 때만 써요.</p>';
    var a = G.admin || {}, f = a.form || {}, i = a.info, sec = f.admsec || 'item', note = a.why ? '<p class="bad">' + esc(a.why) + '</p>' : a.msg ? '<p class="good">' + esc(a.msg) + '</p>' : '';
    if (!a.chars) return '<p>관리자 키를 넣으면 누구에게나 아이템, 돈, 레벨, 직업을 줄 수 있고 이름과 위치, 계정도 바꿀 수 있어요. 모두에게 공지도 보내요.</p>' + note +
      '<div class="row"><input id="admkey" type="password" autocomplete="off" placeholder="관리자 키">' + B('admKey', '확인') + '</div>';
    var here = i && subById[i.sub], job = i && jobById[i.job];
    return note +
      admRow('캐릭터', admSel('admchar', a.chars.map(function (c) { return opt(c.id, (c.on ? '[접속] ' : '') + c.name + ' (Lv ' + c.level + (c.acct ? ', ' + c.acct : '') + (c.ban ? ', 막힘' : '') + ')', i && i.id); }).join('')) + B('admList', '새로고침')) +
      (i ? '<p>' + (i.on ? '<b class="good">접속 중</b>' : '접속 안 함') + (i.dead ? ', <b class="bad">쓰러짐</b>' : '') + ', Lv ' + i.level + ' ' + (job ? esc(job.name) : '모험가') + ', ' +
        i.or.toLocaleString() + ' 오르, ' + (here ? esc(here.name) : '') + ', ' + (i.acct ? '계정 ' + esc(i.acct) + (i.ban ? ' (막힘)' : '') : '계정 없음') + '</p>' : '<p class="dim">캐릭터가 아직 없어요.</p>') +
      '<div class="row">' + ADM_SECS.map(function (s) { return '<button class="btn' + (s[0] === sec ? ' on' : '') + '" data-cmd="admSec" data-arg=\'"' + s[0] + '"\'>' + s[1] + '</button>'; }).join('') + '</div>' +
      (i || sec === 'notice' ? ADM_BODY[sec](i, f) : '');
  }
  function tabSettings(ch) {
    function set(label, btns) { return '<div class="li"><span>' + label + '</span>' + btns + '</div>'; }
    var S = G.settings, q = O.render.quality();
    var h = '<h3>화면</h3>' + set('그래픽<br><small class="dim">움직임이 끊기면 가볍게를 고른다</small>', B('gfx', '화려하게', 'high', q === 'high' ? 'on' : '') + B('gfx', '가볍게', 'low', q === 'low' ? 'on' : '')) +
      set('파티원 이펙트<br><small class="dim">콤보 표식은 늘 또렷하게 보인다</small>', [10, 30, 50, 70, 100].map(function (v) { return B('partyFx', v + '%', v, S.partyFx === v ? 'on' : ''); }).join('')) +
      set('화면 흔들림', B('shakeToggle', S.shake !== false ? '켜짐' : '꺼짐', undefined, S.shake !== false ? 'on' : '')) + set('효과음', B('sound', O.audio.isOn() ? '켜짐' : '꺼짐', undefined, O.audio.isOn() ? 'on' : ''));
    if (!document.body.classList.contains('touch')) h += '<h3>조작</h3><div class="keys">' + [['←→ A D', '이동'], ['↑↓ W S', '사다리'], ['Space', '점프'], ['J Z', '공격'], ['K X', '회피'], ['L C', '가드'], ['1~5', '스킬'], ['F E', '말 걸기, 줍기'], ['Q', '포션'], ['G', '수호신의 권능'], ['H', '온리원 능력'], ['Y', '초대 수락'], ['Tab B', '가방'], ['M', '지도'], ['Esc', '메뉴']]
      .map(function (k) { return '<span><kbd>' + k[0] + '</kbd>' + k[1] + '</span>'; }).join('') + '</div>';
    if (G.offline && !G.net.code) h += '<h3>시간 건너뛰기 <small>혼자 할 때만</small></h3><div class="row">' + B('warp', '한 시간', 1) + B('warp', '여섯 시간', 6) + B('warp', '하루', 24) + B('warp', '한 계절', 24 * 16 * 30) + '</div><p class="dim">게임의 하루는 90분, 한 계절은 30일이다.</p>';
    h += '<h3>저장</h3><p class="dim">' + (G.net.code ? '방 ' + G.net.code + '의 방장. 월드는 이 기기에 저장된다.' : G.offline ? '혼자 하는 월드. 이 기기에 저장된다.' : '온라인. 서버에 저장된다.') + '</p><div class="row">' + B('save', '저장') + B('export', '파일로 내보내기') + B('import', '파일에서 가져오기') + B('title', '처음 화면으로') + '</div>';
    return h;
  }

  // ---------------- dialogue & service windows ----------------
  function modal(html, cls) {
    var m = $('modal'), dlg = cls === 'dialog'; m.className = 'open ' + (cls || ''); m.innerHTML = '<div class="mbox' + (dlg ? ' paper' : '') + '">' + html + '</div>'; O.input.setEnabled(false);
  }
  function win(icon, title, html, cls) { // a window with its leather title strap
    var old = $('modal').querySelector('.mbox'), same = old && old.getAttribute('data-win') === icon, top = same ? old.scrollTop : 0;
    modal('<div class="strap">' + ic(icon) + '<span>' + title + '</span><button class="btn x" data-cmd="closeModal" aria-label="닫기">' + mi('close') + '</button></div>' + html, cls);
    old = $('modal').querySelector('.mbox'); old.setAttribute('data-win', icon); old.scrollTop = top; // a list that refreshes (crafting, the auction) stays where it was scrolled
  }
  function closeModal() { $('modal').className = ''; $('modal').innerHTML = ''; if (!panelOpen) O.input.setEnabled(true); shopCtx = null; }
  var OPT_IC = { req: 'request', shop: 'shop', repair: 'repair', house: 'house', rep: 'rep', escort: 'party', appraise: 'special' };
  function dialog(m) {
    var npc = npcById[m.npc], face = npc && fig(O.sprites.npcLook(npc), 'head'); // the same sprite that stands in the scene
    modal('<div class="dlg">' + (face ? '<img class="portrait" src="' + face + '" alt="">' : '') + '<div class="who">' + esc(m.name) + '<small>' + esc(m.title || '') + '</small></div><div class="say">' +
      m.lines.map(function (l) { return '<p' + (l.charAt(0) === '✦' ? ' class="gold"' : '') + '>' + mark(l) + '</p>'; }).join('') + '</div><div class="opts">' + m.opts.map(function (o) {
        return '<button class="opt" data-cmd="' + (o.id === 'bye' ? 'closeModal' : 'dlg') + '"' + (o.id === 'bye' ? '' : " data-arg='" + esc(JSON.stringify({ npc: m.npc, opt: o.id })) + "'") + '>' + (OPT_IC[o.id] ? ic(OPT_IC[o.id]) + ' ' : '') + mark(o.label) + '</button>'; }).join('') + '</div></div>', 'dialog');
  }
  function service(m) {
    var f = SERV[m.kind]; if (f) f(m);
  }
  function foot() { return '<div class="foot">' + Array.prototype.join.call(arguments, '') + '</div>'; }
  function progress(st) { return st ? st.to ? st.toSub + '의 ' + st.to + '에게 전한다' : '지금 ' + fmt(st.have) + ' / ' + fmt(st.need) : ''; }
  var SERV = {
    request: function (m) {
      var npc = npcById[m.npc], q = m.q, h = m.done ? '<p class="good">의뢰를 끝냈다. 고맙다는 인사를 받았다.</p>' : '';
      if (!q) h += '<p class="dim">지금은 맡길 일이 없다.</p>';
      else h += '<h3>' + esc(q.title) + '</h3>' + (m.status ? '<p>' + esc(progress(m.status)) + '</p>' : '') + '<p><span class="dim">보상</span> ' + (q.reward.or ? coin(q.reward.or) + ', ' : '') + '평판 +' + q.reward.rep + ', 생활 경험치</p>' +
        foot(!q.accepted ? B('dlg', '맡는다', { npc: m.npc, opt: 'req', sub2: 'accept' }, 'big') : B('dlg', '다 했다', { npc: m.npc, opt: 'req', sub2: 'turnin' }, 'big') + B('dlg', '그만둔다', { npc: m.npc, opt: 'req', sub2: 'abandon' }, 'warn'));
      win('request', esc(npc.name) + '의 의뢰', h);
    },
    special: function (m) {
      var q = m.q, h = '<p class="read">' + esc(goal(q.obj)) + '.</p>';
      if (m.done) h += '<p class="good">이미 끝낸 일이다.</p>';
      else if (!m.active) h += m.can ? foot(B('dlg', '맡는다', { npc: m.npc, opt: 'sq:' + q.id, sub2: 'accept' }, 'big')) : '<p class="bad">아직 자격이 모자란다.</p>';
      else h += '<p>' + esc(progress(m.status)) + '</p>' + foot(B('dlg', '다 했다', { npc: m.npc, opt: 'sq:' + q.id, sub2: 'turnin' }, 'big'));
      win('special', esc(q.title), h);
    },
    shop: function (m) {
      shopCtx = m;
      var buy = m.npc === 'station_shop' ? 'buyStation' : 'buy', off = Math.round((m.mult || 1) * 100) - 100, h = '';
      m.items.forEach(function (it) { h += '<div class="li">' + cell(it.id) + '<span>' + esc(it.name) + '<br><small class="dim">' + esc((C.items[it.id] || {}).desc || '') + '</small></span>' + coin(it.price) + B(buy, '사기', { npc: m.npc, item: it.id, n: 1 }) + B(buy, '10개', { npc: m.npc, item: it.id, n: 10 }) + '</div>'; });
      win('shop', '상점' + (off ? ' <small>평판 때문에 ' + Math.abs(off) + '% ' + (off < 0 ? '싸다' : '비싸다') + '</small>' : ''), h + '<p class="dim">가방에서 물건을 고르면 제값의 ' + Math.round((m.sellMult || 0.5) * 100) + '%에 팔 수 있다.</p>' +
        foot(B('openBagForSell', '팔 물건 고르기'), npcById[m.npc] ? B('steal', '슬쩍 훔친다', { npc: m.npc }, 'warn') : ''));
    },
    repair: function () {
      var ch = G.char, h = '';
      ['weapon', 'offhand'].forEach(function (s) { var it = ch.equip[s]; if (it && it.maxDur) h += '<div class="li">' + cell(it.id) + '<span>' + esc(itemName(it)) + mini(it.dur / it.maxDur * 100) + '<small class="dim">내구도 ' + it.dur + ' / ' + it.maxDur + '</small></span>' + coin(O.econ.repairCost(it)) + B('repair', '고치기', { slot: s }) + '</div>'; });
      win('repair', '수리', (h || '<p class="dim">고칠 장비가 없다.</p>') + '<p class="dim">내구도가 20% 아래로 떨어지면 힘이 20% 줄고, 0이 되면 80% 줄어든다. 부서지지는 않는다.</p>');
    },
    house: function (m) {
      var d = m.data, h;
      if (d.owned) h = '<p>' + esc(subById[d.owned.sub].name) + '에 집이 있다. 다음 세금은 ' + new Date(d.owned.taxDue).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric' }) + '까지.</p>' + B('house', '세금 ' + d.tax + ' 오르 내기', { do: 'tax' }) + '<h3>창고 <small>쓰러져도 남는다</small></h3>' +
        ((d.owned.storage || []).map(function (it, i) { return '<div class="li">' + cell(it.id, it.n) + '<span>' + esc(itemName(it)) + '</span>' + B('house', '꺼내기', { do: 'take', idx: i }) + '</div>'; }).join('') || '<p class="dim">비어 있다.</p>');
      else h = '<p>' + esc(d.sub) + '에 집을 살 수 있다. ' + coin(d.price) + '</p><p class="dim">일주일마다 세금 ' + d.tax + ' 오르를 내야 하고, 밀리면 집을 빼앗긴다. 이 마을의 영웅에게는 10% 깎아 준다.</p>' + foot(B('house', '집 사기', { do: 'buy' }, 'big'));
      win('house', '집', h);
    },
    inn: function (m) {
      var h = '<p>하룻밤 ' + coin(m.price) + ' ' + B('rest', '묵어간다', undefined, 'big') + '</p><p class="dim">몸이 다 낫고, 쓰러졌을 때 이 여관에서 깨어난다.</p><h3>모험가 고용 <small>' + (20 + G.char.level * 2) + ' 오르</small></h3><div class="row">' + B('hire', '아무나') +
        O.DATA.jobs.families.filter(function (f) { return f.kind === 'combat'; }).map(function (f) { return B('hire', f.name.replace(' 계열', ''), f.id); }).join('') + '</div>';
      if (G.char.job === 'postman') h += '<h3>등기 우편함</h3>' + (G.char.mailbox || []).map(function (it, i) { return '<div class="li">' + cell(it.id, it.n) + '<span>' + esc(itemName(it)) + '</span>' + B('mailbox', '꺼내기', { do: 'take', idx: i }) + '</div>'; }).join('');
      win('inn', '여관', h);
    },
    bank: function () {
      var ch = G.char;
      win('bank', '은행', kv([['지갑', coin(ch.or)], ['맡긴 돈', coin(ch.bank)]]) + '<div class="row"><input id="bankamt" type="number" inputmode="numeric" value="100" min="0">' + B('bank', '맡기기', { do: 'deposit' }) + B('bank', '찾기', { do: 'withdraw' }) + B('bank', '다 맡기기', { do: 'deposit', all: true }) + '</div>' +
        '<p class="dim">맡긴 돈은 쓰러져도 잃지 않는다.</p><h3>공인 자격증 <small>뱅커가 되는 길</small></h3><p>맡긴 돈 1,000 오르와 마을의 신뢰가 있으면 살 수 있다. ' + coin(T.econ.certBanker) + ' ' + B('bank', '사기', { do: 'cert' }) + '</p>' +
        (ch.job === 'banker' || ch.job === 'financier' || ch.job === 'tycoon' ? '<h3>상단 원정대</h3><p>맡긴 돈을 투자하면 게임 속 하루 뒤에 5~10% 이자가 붙는다. ' + B('bank', '투자', { do: 'invest' }) + '</p>' : ''));
    },
    board: function (m) { // town board: public requests + mayoral election (시장 해금: 시민 투표 당선)
      var d = m.data, h = '<p>마을 사람들이 함께 붙여 둔 부탁이 있다. ' + B('boardReq', '의뢰 보기') + '</p><h3>시장</h3>';
      h += d.mayor ? '<p>지금 시장은 <b class="gold">' + esc(d.mayor) + '</b>.' + (d.festival ? ' <span class="good">축제가 한창이라 상점이 싸다.</span>' : '') + '</p>' + (d.canFestival ? B('elect', '한 시간 동안 축제 열기', 'festival') : '') : '<p class="dim">지금은 시장이 없다.</p>';
      if (d.election) h += '<h3>선거 <small>' + Math.ceil(d.election.endsIn / 60000) + '분 남음</small></h3><p>후보 <b class="gold">' + esc(d.election.name) + '</b>, 지금까지 ' + d.election.votes + '표</p>' +
        (d.election.mine ? '<p class="dim">표를 셀 때 마을 평판과 치안도 함께 본다.</p>' : d.election.voted ? '<p class="dim">이미 투표했다.</p>' : B('elect', '이 후보에게 투표', 'vote'));
      else h += d.canRun ? B('elect', '시장 선거에 나가기', 'run') : '<p class="dim">행정관이나 치안관 숙련 50을 쌓고 이 마을의 영웅이 되면 선거에 나갈 수 있다.</p>';
      if (d.prison) h += '<h3>' + esc(d.prison.name) + '</h3><p>벌금은 기본의 <b class="gold">' + (100 + d.prison.fine) + '%</b>, 보석금은 ' + (d.prison.bail ? '받는다' : '받지 않는다') + '.</p>' + (d.prison.may ? '<div class="row">' +
        admSel('jfine', [-20, -10, 0, 10, 20].map(function (v) { return opt('' + v, '벌금 ' + (100 + v) + '%', '' + d.prison.fine); }).join('')) + admSel('jbail', opt('1', '보석 허용') + opt('0', '보석 금지', d.prison.bail ? '1' : '0')) + B('bylaw', '조례로 정하기') + '</div>' : '');
      win('board', esc(d.region) + ' 게시판', h);
    },
    altar: function () {
      var ch = G.char, unl = Object.keys(ch.unlocked || {}).concat(ch.jobHistory || []).filter(function (v, i, a) { return a.indexOf(v) === i && v !== ch.job; });
      win('altar', '전향의 제단', '<p class="dim">한 번이라도 열었던 직업으로 바꿀 수 있다. 사흘에 한 번, 값은 레벨마다 10 오르. 두고 가는 기술의 숙련은 얼어붙고, 돌아오면 절반이 남는다.</p>' +
        (unl.length ? unl.map(function (j) { return '<div class="li"><div class="cell">' + sk(j + '.a1', 1) + '</div><span><b>' + esc(jobById[j].name) + '</b><br><small class="dim">' + esc(famById[jobById[j].family].name) + '</small></span>' + B('reclass', '이 직업으로', j) + '</div>'; }).join('') : '<p>아직 바꿀 수 있는 직업이 없다.</p>'));
    },
    craft: function (m) {
      var ch = G.char, st = ch.sheet, h = '';
      C.recipes.forEach(function (r) {
        if (m.station === 'forge' ? !r.weapon : r.weapon) return;
        var pro = r.job ? r.job.indexOf(ch.job) >= 0 : false;
        if (r.job && !pro && r.grade >= 3) return;
        var odds = O.econ.craftOdds(r.grade, O.prog.profLevel(ch, r.prof), st.E.DEX, 0, st.life.craftGreat);
        h += '<div class="li">' + cell(r.out[0]) + '<span><b>' + esc(r.name) + '</b> <small class="dim">' + T.profs[r.prof] + ', 지구력 ' + O.econ.craftEnd(r.grade, pro) + (r.job ? ', ' + r.job.map(function (j) { return jobById[j] ? jobById[j].name : j; }).join('·') + ' 전문' : '') + '</small><br>' +
          r.in.map(function (x) { var have = G.count(x[0]), d = C.items[x[0]]; return '<span class="mat ' + (have >= x[1] ? 'good' : 'bad') + '">' + (d ? ico(x[0]) : '') + esc(d ? d.name : x[0].replace('byp:', '부산물 G').replace('rare:', '희귀 부산물 G') + ' 이상') + ' ' + have + '/' + x[1] + '</span>'; }).join('') +
          '<br><small class="dim">성공 ' + pct(odds.succ) + ', 걸작 ' + pct(odds.great) + '</small></span>' + B('craft', '만들기', r.id) + '</div>';
      });
      win('craft', { forge: '대장간', workbench: '작업대', campfire: '모닥불', field: '현장 제작' }[m.station] || m.station, h + '<p class="dim">실패하면 재료의 70%를 잃는다. 걸작은 성능이 15% 높다. 재활용 재료로 만들면 경험치가 없다.</p>');
    },
    auction: function (m) {
      var ch = G.char, h = '';
      (m.list || []).forEach(function (a) { h += '<div class="li">' + cell(a.item.id, a.item.n) + '<span>' + esc(itemName(a.item)) + '<br><small class="dim">' + esc(a.sellerName) + '</small></span>' + coin(a.price) + (a.seller === ch.id ? B('auction', '거두기', { do: 'cancel', id: a.id }) : B('auction', '사기', { do: 'buy', id: a.id })) + '</div>'; });
      win('auction', '경매장 <small>수수료 ' + pct(m.fee || 0.05) + '</small>', (h || '<p class="dim">나와 있는 물건이 없다.</p>') + foot(B('openBagForSell', '내 물건 올리기')));
    },
    gamble: function () { win('gamble', '아르카디움 화투판', '<p>패를 돌려 족보가 좋으면 건 만큼 딴다. 지면 판돈은 사라진다.</p><div class="row"><input id="bet" type="number" inputmode="numeric" value="10" min="1"> 오르 ' + B('gamble', '패를 돌린다', undefined, 'big') + '</div>'); },
    stage: function () { win('stage', '무대', '<p>보는 사람이 있어야 실력도 는다.</p><div class="row">' + B('act', '류트를 켠다', 'perform') + B('act', '춤을 춘다', 'dance') + B('act', '희곡을 쓴다', 'play') + '</div>'); },
    rep: function () { openPanel('rep'); }
  };
  // a job's figure in this player's own skin and hair, with the weapon its line favours, and its five skills
  var FAM_WPN = { knight: 'sword', warrior: 'axe', lancer: 'spear', archer: 'bow', rogue: 'dagger', mage: 'staff', summoner: 'staff', cleric: 'book', huntsman: 'bow', swordsman: 'sword', tactician: 'book' };
  function jobFigure(j) { var w = FAM_WPN[jobById[j].family]; return stand(lookOf(G.char.look, j, { weapon: w && { wtype: w, grade: jobById[j].tier + 1 }, offhand: jobById[j].family === 'knight' && { wtype: 'shield' } }), 2, idleOf(j)); }
  function jobSkills(j) { return '<div class="sks">' + ['a1', 'a2', 'a3', 'p1', 'p2'].map(function (s) { return '<span data-tip="' + esc(skillById[j + '.' + s].name) + '">' + sk(j + '.' + s) + '</span>'; }).join('') + '</div>'; }
  function offer(off) {
    var ch = G.char, h = '<p class="dim">' + (off.stage === 1 ? '지금까지 싸워 온 방식에 어울리는 세 갈래 길이다.' : '이 가운데 하나를 고르면 그 길로 나아간다.') + '</p><div class="choices">', inh = O.prog.inheritable(ch);
    off.choices.forEach(function (j) {
      var jb = jobById[j];
      h += '<div class="choice' + (off.highlight === j ? ' hl' : '') + '">' + jobFigure(j) + '<div class="ttl">' + esc(jb.name) + '</div><p>' + esc(jb.desc) + '</p>' + jobSkills(j) + B('chooseJob', '이 길로 간다', j, 'big') + '</div>';
    });
    h += '</div>';
    if (off.stage > 1 && inh.length) h += '<h3>가져갈 기술 <small>두 개까지</small></h3><p>' + inh.map(function (id) { return '<label class="chip"><input type="checkbox" class="inh" value="' + id + '" checked>' + sk(id) + ' ' + esc(skillById[id].name) + '</label>'; }).join('') + '</p>';
    win('offer', off.stage + '차 전직', h + foot(B('closeModal', '나중에 고른다')), 'wide');
  }
  function unlock(jid) {
    var jb = jobById[jid];
    win('unlock', '특수 직업 발견', '<div class="jobtop">' + jobFigure(jid) + '<div class="grow"><h2>' + esc(jb.name) + '</h2><p>' + esc(jb.role || jb.desc) + '</p>' + jobSkills(jid) + '</div></div>' + foot(B('unlockNow', '지금 이 직업으로', jid, 'big'), B('closeModal', '기억만 해 둔다')));
  }
  function dead(m) {
    modal(ic('dead', 1) + '<h2>쓰러졌다</h2><p>' + esc(m.by) + '에게 당했다.</p>' + (m.protect ? '<p class="good">가호가 몸을 지켜 잃은 것이 없다.</p>' :
      '<p>레벨과 능력치가 처음으로 돌아가고, 가진 물건과 오르를 모두 잃었다. 숙련도는 10% 줄었다.</p><p class="dim">직업과 패시브, 은행에 맡긴 돈, 사람들의 기억은 남아 있다. 잃은 기술은 레벨을 올리면 차례로 돌아온다.</p>' +
      (m.lostOO && m.lostOO.length ? '<p class="gold">온리원 유물은 처음 발견된 곳으로 돌아갔다. 하루에서 사흘 뒤 다시 나타난다.</p>' : '')) + '<p>' + B('respawn', '다시 일어난다', undefined, 'big') + '</p>', 'dead');
  }

  // ---------------- command dispatcher ----------------
  function cmd(c, a, el) {
    var send = G.send;
    switch (c) {
      case 'tab': openPanel(a); break;
      case 'close': closePanel(); break;
      case 'closeModal': closeModal(); break;
      case 'alloc': send({ op: 'alloc', stat: a.stat, n: a.n }); break;
      case 'selInv': selInv = a; renderPanel(); break;
      case 'equip': send({ op: 'equip', idx: a.idx, main: a.main }); selInv = null; break;
      case 'unequip': send({ op: 'unequip', slot: a.slot }); break;
      case 'use': send({ op: 'use', idx: a.idx }); break;
      case 'discard': if (confirm('정말 버릴까요?')) { send({ op: 'discard', idx: a.idx, n: a.n }); selInv = null; } break;
      case 'modify': send({ op: 'modify', idx: a.idx }); break;
      case 'sell': send({ op: 'sell', idx: a.idx, n: a.n, npc: shopCtx && shopCtx.npc }); selInv = null; break;
      case 'skill': G.useSkill(a); break;
      case 'potion': G.quickPotion(); break;
      case 'power': send({ op: 'guardian' }); break;
      case 'dlg': send({ op: 'dlg', npc: a.npc, opt: a.opt, sub2: a.sub2 }); break;
      case 'buy': send({ op: 'buy', npc: a.npc, item: a.item, n: a.n }); break;
      case 'buyStation': send({ op: 'shopStation', item: a.item, n: a.n }); break;
      case 'steal': if (confirm('들키면 현상수배된다. 시도할까?')) send({ op: 'steal', npc: a.npc }); break;
      case 'repair': send({ op: 'repair', slot: a.slot }); closeModal(); break;
      case 'house': send({ op: 'house', do: a.do, idx: a.idx }); break;
      case 'rest': send({ op: 'rest' }); closeModal(); break;
      case 'hire': send({ op: 'party', do: 'hire', family: a }); break;
      case 'party': send({ op: 'party', do: a.do, id: a.id }); break;
      case 'invite': send(a ? { op: 'party', do: 'invite', id: a } : { op: 'party', do: 'invite', name: $('invname').value }); break;
      case 'answer': answer(a); break;
      case 'mailbox': send({ op: 'mailbox', do: a.do, idx: a.idx }); break;
      case 'mail': send({ op: 'mail', do: a.do, idx: a.idx }); break;
      case 'mailSend': send({ op: 'mail', do: 'send', to: $('mailto').value, or: +($('mailor').value || 0), text: $('mailtext').value }); break;
      case 'mailItem': send({ op: 'mail', do: 'send', to: ($('mailto') || {}).value, idx: a.idx, n: a.n }); break;
      case 'bank': var amt = a.all ? G.char.or : +($('bankamt') ? $('bankamt').value : 0); send({ op: 'bank', do: a.do, amount: a.do === 'invest' ? G.char.bank : amt }); setTimeout(function () { SERV.bank({}); }, 120); break;
      case 'reclass': send({ op: 'reclass', job: a }); closeModal(); break;
      case 'craft': send({ op: 'craft', recipe: a }); break;
      case 'auction': send({ op: 'auction', do: a.do, id: a.id }); break;
      case 'auctionList': var price = prompt('얼마부터 받을까? (오르)', String(Math.max(1, C.priceOf(G.char.inv[a.idx].id, G.char.inv[a.idx]) * 2))); if (price) send({ op: 'auction', do: 'list', idx: a.idx, price: +price }); break;
      case 'gamble': send({ op: 'activity', kind: 'gamble', bet: +$('bet').value }); break;
      case 'act': send({ op: 'activity', kind: a }); break;
      case 'chooseJob': var inh = Array.prototype.map.call(document.querySelectorAll('.inh:checked'), function (x) { return x.value; }); send({ op: 'chooseJob', job: a, inherit: inh }); closeModal(); break;
      case 'showOffer': if (G.char.offer) offer(G.char.offer); break;
      case 'dragonKeep': send({ op: 'dragonKeep', ids: a }); break;
      case 'unlockNow': send({ op: 'unlockChoice', job: a, now: true }); closeModal(); break;
      case 'respawn': send({ op: 'respawn' }); closeModal(); break;
      case 'teleport': send({ op: 'teleport', to: a.to }); closePanel(); break;
      case 'openBagForSell': $('modal').className = ''; openPanel('bag'); break;
      case 'sound': O.audio.setOn(!O.audio.isOn()); renderPanel(); break;
      case 'boardReq': send({ op: 'boardReq' }); break;
      case 'elect': send({ op: 'election', do: a }); break;
      case 'bylaw': send({ op: 'election', do: 'prison', fine: +$('jfine').value, bail: $('jbail').value === '1' }); break;
      case 'partyFx': G.settings.partyFx = a; G.saveSettings(); renderPanel(); break;
      case 'gfx': if (!O.render.setQuality(a) && a === 'high') toast('이 기기에서는 WebGL 후처리를 쓸 수 없어 저사양으로 표시합니다.', 'bad'); renderPanel(); break;
      case 'shakeToggle': G.settings.shake = G.settings.shake === false; O.render.shk.on = G.settings.shake; G.saveSettings(); renderPanel(); break;
      case 'save': send({ op: 'journalRead' }); if (G.net.world) G.net.world.save(); toast('저장했다.', 'good'); break;
      case 'export': G.exportSave(); break;
      case 'import': G.importSave(); break;
      case 'warp': send({ op: 'timewarp', hours: a }); break;
      case 'title': G.toTitle(); break;
      case 'share': G.shareRoom(); break;
      case 'admKey': send({ op: 'admin', key: $('admkey').value }); break;
      case 'admList': send({ op: 'admin', do: 'info', char: G.admin.form.admchar }); break;
      case 'admGo': G.admin.go = 1; send({ op: 'admin', do: 'move', char: G.char.id, sub: a.to }); closePanel(); break; // the admin's own trip from the map tab
      case 'admSec': G.admin.form.admsec = a; renderPanel(); break;
      case 'adm': // a is the message to send, with '#id' standing for that field's value
        if (a.ask && !confirm(a.ask)) break;
        var am = { op: 'admin', char: G.admin.form.admchar };
        for (var ak in a) if (ak !== 'ask') am[ak] = typeof a[ak] === 'string' && a[ak].charAt(0) === '#' ? $(a[ak].slice(1)).value : a[ak];
        send(am); break;
    }
  }
  return { init: init, hud: hud, boss: boss, gaol: gaol, PHASE: PHASE, toast: toast, log: log, openPanel: openPanel, closePanel: closePanel, renderPanel: renderPanel, dialog: dialog, service: service,
    offer: offer, unlock: unlock, dead: dead, modal: modal, closeModal: closeModal, isOpen: function () { return panelOpen || !!$('modal').className; }, cmd: cmd, ask: ask, answer: answer, esc: esc, ic: ic, stand: stand, look: lookOf, idle: idleOf,
    refresh: refresh };
})();
