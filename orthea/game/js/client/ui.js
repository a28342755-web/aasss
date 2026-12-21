// DOM UI: HUD, menu tabs (character/skills/job/bag/journal/map/reputation/party/settings, admin for the site owner), NPC dialogue, service windows
// (request, special quest, shop, repair, house, inn, bank, altar, craft, auction, gamble, stage), job offer / unlock / death.
var O = globalThis.O || (globalThis.O = {});

O.ui = (function () {
  var T = O.DATA.T, W = O.DATA.world, C = O.content, U = O.util;
  var jobById = U.byId(O.DATA.jobs.jobs), skillById = U.byId(O.DATA.skills), subById = U.byId(W.subregions), regById = U.byId(W.regions);
  var npcById = U.byId(W.npcs), facById = U.byId(W.factions), famById = U.byId(O.DATA.jobs.families), realmById = U.byId(W.realms), gdById = U.byId(W.guardians);
  var G = null, $ = function (id) { return document.getElementById(id); };
  var panelOpen = false, curTab = 'char', modalStack = [], selInv = null, shopCtx = null, lastHud = 0;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fmt(n) { return U.fmt(n || 0); }
  function pct(v) { return (v * 100).toFixed(1) + '%'; }
  function bar(v, max, cls) { return '<div class="bar ' + (cls || '') + '"><i style="width:' + Math.max(0, Math.min(100, v / Math.max(1, max) * 100)) + '%"></i><span>' + fmt(v) + ' / ' + fmt(max) + '</span></div>'; }
  function B(cmd, label, arg, cls) { return '<button class="btn ' + (cls || '') + '" data-cmd="' + cmd + '"' + (arg !== undefined ? " data-arg='" + esc(JSON.stringify(arg)) + "'" : '') + '>' + label + '</button>'; }
  var iconCache = {}, iconV = 0;
  function ico(id) { if (iconV !== O.sprites.iconV()) { iconCache = {}; iconV = O.sprites.iconV(); } if (!iconCache[id]) { var d = C.items[id]; iconCache[id] = d ? O.sprites.itemIcon(id).toDataURL() : ''; } return '<img class="ico" src="' + iconCache[id] + '">'; }
  function rarity(id) { // frame colour of a bag cell: grade 2 and up, rare drops, only-one relics
    var d = C.items[id] || {}, c = d.cat === 'oo' ? '#ffd36b' : d.rare ? T.gradeColors[4] : d.grade > 1 ? T.gradeColors[Math.min(5, d.grade)] : ''; return c ? ' style="--g:' + c + '"' : '';
  }
  function itemName(it) { var d = C.items[it.id] || { name: it.id }; return (it.great ? '★' : '') + d.name + (d.byp ? ' [G' + (it.grade || 1) + ']' : '') + (it.sealed ? ' (봉인)' : '') + (it.recycled ? ' ♻' : ''); }

  function init(game) {
    G = game;
    document.body.addEventListener('click', function (e) {
      var b = e.target.closest('[data-cmd]'); if (!b) return;
      var arg = b.getAttribute('data-arg'); O.audio.play('ui');
      cmd(b.getAttribute('data-cmd'), arg ? JSON.parse(arg) : undefined, b);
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
  // ---------------- HUD ----------------
  function hud(ch, av, clock, sub, envFx) {
    var now = performance.now(); if (now - lastHud < 100) return; lastHud = now;
    if (!ch || !av) return;
    var sh = ch.sheet, job = ch.job ? jobById[ch.job] : null;
    var need = O.stats.expToNext(ch.level);
    $('hud-left').innerHTML = '<div class="nm">' + esc(ch.name) + ' <b>Lv ' + ch.level + '</b> <span class="job">' + (job ? job.name : '모험가') + '</span>' +
      (ch.points ? ' <span class="pts" data-cmd="tab" data-arg=\'"char"\'>+' + ch.points + '</span>' : '') + '</div>' +
      bar(Math.round(av.hp), sh.maxHP, 'hp') + bar(Math.round(av.mp), sh.maxMP, 'mp') + bar(Math.round(av.end), sh.maxEND, 'end') +
      '<div class="xp"><i style="width:' + (ch.exp / need * 100) + '%"></i></div><div class="or">💰 ' + fmt(ch.or) + ' Or' + (ch.bounty ? ' <span class="bad">현상금 ' + ch.bounty + '</span>' : '') + '</div>';
    var ev = [];
    if (clock.eclipse && clock.eclipse.active) ev.push('<span class="ev ecl">월식</span>');
    if (clock.meteor && clock.meteor.active) ev.push('<span class="ev met">유성우</span>');
    if (clock.voidNight && clock.voidNight.active) ev.push('<span class="ev void">공허의 밤</span>');
    var env = (G.envList || []).map(function (p) { return '<span class="env">' + p.name + ' ' + p.level + '단계</span>'; }).join('');
    $('hud-right').innerHTML = '<div class="clock">' + esc(O.time.label(sub.realm, clock)) + ' · ' + esc(O.time.realmSeason(sub.realm, clock)) + '</div>' +
      '<div class="loc">' + esc(regById[sub.region].name) + ' › ' + esc(sub.name) + ' <small>' + T.depth[sub.depth].name.split(' ')[0] + (sub.grade ? ' · G' + sub.grade : '') + (sub.kind === 'safe' ? ' · 안전지대' : '') + '</small></div>' +
      '<div>' + ev.join('') + env + '</div>' +
      (G.net && G.net.code ? '<div class="room" data-cmd="share">방 ' + G.net.code + ' · ' + (G.net.status || (G.net.peers + 1) + '명') + ' · <u>공유</u></div>' : '');
    // skill bar
    var skills = ch.skillsActive || [];
    var html = '';
    for (var i = 0; i < Math.max(5, Math.min(6, skills.length)); i++) { // 6th slot = metatron quill copy
      var id = skills[i];
      if (!id) { html += '<div class="slot empty">' + (i + 1) + '</div>'; continue; }
      var s = skillById[id], fx = O.skillparse.get(s);
      var cdLeft = Math.max(0, (G.cds[id] || 0) - G.now());
      var pulse = G.canDetonate && G.canDetonate(s) ? ' pulse' : '';
      html += '<div class="slot' + pulse + '" data-cmd="skill" data-arg=\'"' + id + '"\' title="' + esc(s.name) + '"><b>' + (i + 1) + '</b><span>' + esc(s.name) + '</span>' +
        (cdLeft > 0 ? '<i class="cd" style="height:' + Math.min(100, cdLeft / Math.max(0.1, fx.cd) * 100) + '%">' + cdLeft.toFixed(1) + '</i>' : '') + '</div>';
    }
    if (document.body.classList.contains('touch')) { // label touch skill buttons with names + cooldowns
      for (var t = 0; t < 6; t++) {
        var tb = document.querySelector('#touch [data-a="s' + (t + 1) + '"]'); if (!tb) continue;
        var sid = skills[t], sk = sid && skillById[sid];
        var left = sid ? Math.max(0, (G.cds[sid] || 0) - G.now()) : 0;
        var lab = sk ? sk.name.replace(/\s/g, '').slice(0, 4) : String(t + 1);
        var htm = lab + (left > 0 ? '<i>' + left.toFixed(1) + '</i>' : '');
        if (tb.innerHTML !== htm) tb.innerHTML = htm;
        tb.classList.toggle('pulse', !!(sk && G.canDetonate && G.canDetonate(sk)));
      }
    }
    $('skillbar').innerHTML = html + '<div class="slot sys" data-cmd="potion"><b>Q</b><span>포션 ' + countPot(ch) + '</span></div>' +
      (ch.guardianPower ? '<div class="slot sys gold" data-cmd="power"><b>G</b><span>권능</span></div>' : '') + '<div class="slot sys" data-cmd="tab" data-arg=\'"char"\'><b>Esc</b><span>메뉴</span></div>';
    if (panelOpen && (curTab === 'char' || curTab === 'bag') && Math.random() < 0.1) renderPanel();
  }
  function countPot(ch) { return ch.inv.filter(function (it) { return /con_potion_hp/.test(it.id); }).reduce(function (s, it) { return s + it.n; }, 0); }
  function toast(text, kind) {
    var el = document.createElement('div'); el.className = 'toast ' + (kind || 'info'); el.textContent = text;
    $('toasts').appendChild(el); setTimeout(function () { el.classList.add('out'); }, 2600); setTimeout(function () { el.remove(); }, 3200);
    while ($('toasts').children.length > 6) $('toasts').firstChild.remove();
    log(text, kind);
  }
  function log(text, kind) { var l = $('log'); var d = document.createElement('div'); d.className = kind || ''; d.textContent = text; l.appendChild(d); while (l.children.length > 40) l.firstChild.remove(); l.scrollTop = l.scrollHeight; }

  // ---------------- panel (menu tabs) ----------------
  var TABS = [['char', '캐릭터'], ['skills', '스킬'], ['job', '직업'], ['bag', '가방'], ['journal', '일지'], ['map', '지도'], ['lore', '연대기'], ['rep', '평판'], ['party', '파티'], ['settings', '설정']];
  function openPanel(tab) { curTab = tab || curTab; panelOpen = true; $('panel').classList.add('open'); O.input.setEnabled(false); renderPanel(); }
  function closePanel() { panelOpen = false; $('panel').classList.remove('open'); O.input.setEnabled(true); shopCtx = null; }
  function renderPanel() {
    var ch = G.char; if (!ch) return;
    var tabs = TABS.concat(G.account ? [['admin', '관리자']] : []).map(function (t) { return '<button class="tab' + (t[0] === curTab ? ' on' : '') + '" data-cmd="tab" data-arg=\'"' + t[0] + '"\'>' + t[1] + '</button>'; }).join('');
    var body = ({ char: tabChar, skills: tabSkills, job: tabJob, bag: tabBag, journal: tabJournal, map: tabMap, lore: tabLore, rep: tabRep, party: tabParty, settings: tabSettings, admin: tabAdmin }[curTab] || tabChar)(ch);
    var pb = $('panel').querySelector('.pbody'), keep = pb && pb.getAttribute('data-tab') === curTab ? pb.scrollTop : 0; // a redraw of the same tab stays where it was scrolled
    $('panel').innerHTML = '<div class="phead">' + tabs + B('close', '✕', undefined, 'x') + '</div><div class="pbody" data-tab="' + curTab + '">' + body + '</div>';
    if (keep) $('panel').querySelector('.pbody').scrollTop = keep;
  }
  function tabChar(ch) {
    var sh = ch.sheet, h = '<div class="cols"><div><h3>기본 능력치 <small>(시작 ' + T.statStart.toFixed(1) + ' · 상한 ' + T.statCap.toFixed(1) + ' · 포인트당 +' + T.statPerPoint.toFixed(1) + ' · 남은 포인트 ' + ch.points + ')</small></h3><table class="stats">';
    T.stats.forEach(function (s) {
      h += '<tr><td><b>' + T.statNames[s] + '</b> <small>' + s + '</small><br><small class="dim">' + T.statRoles[s] + '</small></td><td>' + ch.stats[s].toFixed(2) + (ch.statTrained && ch.statTrained[s] >= 0.005 ? '<br><small class="dim">단련 +' + ch.statTrained[s].toFixed(2) + '</small>' : '') + '</td><td class="dim">유효 ' + (sh.E[s] * T.statScale).toFixed(1) + '</td><td>' +
        (ch.points ? B('alloc', '+1', { stat: s, n: 1 }) + B('alloc', '+10', { stat: s, n: 10 }) : '') + '</td></tr>';
    });
    h += '</table><p class="dim small">구간별 수확체감: ' + T.diminish.map(function (b, i) { return (i ? '~' : '1~') + Math.min(T.statCap, b[0] * T.statScale) + ' ' + Math.round(b[1] * 100) + '%'; }).join(' · ') +
      ' (유효 최대 ' + (O.stats.eff(T.statCap) * T.statScale).toFixed(1) + ')<br>전투·생활로 숙련도가 오르면 관련 능력치도 단련으로 조금씩 오른다 (능력치마다 레벨×' + T.statTrain.perLevel + '까지)</p></div><div><h3>전투 수치</h3><table class="kv">';
    [['최종 공격력 (A)', fmt(sh.A)], ['방어력 (R)', fmt(sh.R) + ' (경감 ' + pct(O.stats.reduction(sh.R)) + ')'], ['최대 HP', fmt(sh.maxHP)], ['최대 MP', fmt(sh.maxMP)], ['최대 END', fmt(sh.maxEND)],
      ['치명타 확률', pct(sh.crit)], ['치명타 피해', pct(sh.critDmg)], ['회피율', pct(sh.evade)], ['명중 보정', pct(sh.acc)], ['공격 속도', '+' + pct(sh.atkSpd)], ['이동 속도', pct(sh.moveSpd)],
      ['상태이상 저항', pct(sh.statusRes)], ['무기', (T.weapons[sh.wtype] || { name: '맨손' }).name + ' (사거리 ' + sh.range + 'm)'], ['경험치', fmt(ch.exp) + ' / ' + fmt(O.stats.expToNext(ch.level))]
    ].forEach(function (r) { h += '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td></tr>'; });
    h += '</table><h3>환경 저항</h3><p class="small">' + Object.keys(sh.resist).filter(function (k) { return sh.resist[k] > 0; }).map(function (k) { return (T.env[k] ? T.env[k].name : '전체') + ' ' + Math.round(sh.resist[k] * 100) + '%'; }).join(' · ') + '</p></div></div>';
    h += '<h3>숙련도 <small>(0~100Lv · 사망 시 10% 감소)</small></h3><div class="profs">';
    Object.keys(ch.profs).sort().forEach(function (k) {
      var lv = O.prog.profLevel(ch, k); if (lv <= 0 && ch.profs[k] < 50) return;
      var name = T.profs[k] || (k.indexOf('job:') === 0 ? ((jobById[k.slice(4)] || { name: '모험가' }).name + ' 직업') : k);
      h += '<div class="prof"><span>' + esc(name) + '</span><b>' + lv + '</b><div class="mini"><i style="width:' + O.prog.profProgress(ch, k) * 100 + '%"></i></div></div>';
    });
    return h + '</div>';
  }
  function fxSummary(s) {
    var f = O.skillparse.get(s), out = [];
    if (f.S) out.push('계수 S ' + f.S + (f.hits > 1 ? ' (' + f.hits + '타)' : ''));
    if (f.range) out.push('사거리 ' + f.range + 'm'); if (f.radius) out.push('반경 ' + f.radius + 'm'); if (f.dash) out.push('이동 ' + f.dash + 'm');
    if (f.statuses.length) out.push('상태: ' + f.statuses.map(function (x) { return x.key + (x.dur ? ' ' + x.dur + '초' : ''); }).join(', '));
    f.mods.forEach(function (m) { if (m.v != null) out.push(m.key + ' ' + (m.v > 0 ? '+' : '') + m.v + (m.pct ? '%' : '')); });
    if (f.healPct) out.push('회복 ' + f.healPct + '%'); if (f.shieldPct) out.push('보호막 ' + f.shieldPct + '%'); if (f.invuln) out.push('무적 ' + f.invuln + '초');
    if (f.summon) out.push('소환'); if (f.trap) out.push('덫'); if (f.zone) out.push('장판'); if (f.taunt) out.push('도발');
    if (f.trigger) out.push('발동: ' + f.trigger); if (f.procS) out.push('추가타 S ' + f.procS);
    if (f.utility) out.push('생활 효과(' + f.utilKind + ')');
    return out.join(' · ');
  }
  function skillCard(id, ch, extra) {
    var s = skillById[id]; if (!s) return '';
    var prof = (ch.skillProf && ch.skillProf[id]) || 0;
    return '<div class="card skill"><div class="sh"><b>' + esc(s.name) + '</b> <small>' + (s.slot[0] === 'a' ? '액티브 ' : '패시브 ') + s.slot[1] + (s.cat ? ' · ' + esc(s.cat) : '') + '</small>' +
      (s.primer.length ? ' <span class="tag pr">Primer: ' + s.primer.join('/') + '</span>' : '') + (s.detonator.length ? ' <span class="tag dt">Detonator: ' + s.detonator.join('/') + '</span>' : '') + '</div>' +
      (s.slot[0] === 'a' ? '<div class="small dim">자원 ' + esc(s.resource) + ' · 쿨다운 ' + esc(s.cooldown) + ' · ' + esc(s.cast) + '</div>' : '') +
      '<div class="small">' + esc(s.detail) + '</div><div class="small dim">' + esc(s.desc) + '</div><div class="small fx">⚙ ' + esc(fxSummary(s)) + '</div>' +
      (s.slot[0] === 'a' ? '<div class="mini"><i style="width:' + prof + '%"></i></div><small>스킬 숙련도 ' + prof.toFixed(1) + '% (70% 이상 시 진화 계승 가능)</small>' : '') + (extra || '') + '</div>';
  }
  function tabSkills(ch) {
    if (!ch.job) return '<p>아직 직업이 없다. 모험가는 기본 공격·회피·가드·점프만 사용한다.</p><p class="dim">전투 행동이 쌓이면 Lv 15에 행동 로그를 분석해 3개 계열이 제시된다. 전투 없이 생활만으로 특수 직업에 직행할 수도 있다.</p>';
    var h = '<h3>' + jobById[ch.job].name + ' — 액티브 ' + (ch.activesLost ? '(사망 후 조기 복구 중)' : '') + '</h3>';
    (ch.skillsActive || []).forEach(function (id) { h += skillCard(id, ch); });
    h += '<h3>패시브</h3>';
    ['p1', 'p2'].forEach(function (s) { h += skillCard(ch.job + '.' + s, ch); });
    if (ch.inherited && ch.inherited.length) h += '<p class="dim">계승 스킬: ' + ch.inherited.map(function (i) { return skillById[i].name; }).join(', ') + '</p>';
    return h + '<p class="dim small">※ 전체 스킬 도감은 제공되지 않는다 (기획 원칙).</p>';
  }
  function tabJob(ch) {
    var job = ch.job ? jobById[ch.job] : null, h = '';
    h += '<h3>현재 직업: ' + (job ? job.name + ' <small>(' + famById[job.family].name + (job.kind === 'combat' ? ' · ' + job.tier + '차' : ' · Tier ' + job.tier) + ')</small>' : '모험가') + '</h3>';
    if (job) h += '<p class="small">' + esc(job.desc || job.role) + '</p>';
    var off = ch.offer;
    if (off) h += '<div class="card hl"><b>진화 가능!</b> ' + B('showOffer', '전직 후보 보기') + '</div>';
    else if (!job || job.kind === 'combat') {
      var stage = !job ? 1 : job.tier + 1;
      if (stage <= 3) {
        var r = T.evolve[stage];
        h += '<div class="card"><b>' + stage + '차 진화 조건</b><br><small>Lv ' + ch.level + ' / ' + r.lv + ' · 행동 점수(AS) ' + fmt(O.prog.rawAsSince(ch, ch.evoLv || 1)) + ' / ' + fmt(r.as) +
          (r.jobProf ? ' · 직업 숙련도 ' + O.prog.profLevel(ch, 'job:' + ch.job) + ' / ' + r.jobProf : ' (또는 전투 숙련도 10Lv)') + (stage === 3 ? ' · 마일스톤(G3↑ 보스 5회 / 2개 대륙 신뢰 / 주력 숙련 60)' : '') + '</small></div>';
      }
    }
    h += '<h3>행동 로그 (12대 태그)</h3><div class="profs">';
    Object.keys(T.tags).forEach(function (t) { var v = ch.as && ch.as[t] ? ch.as[t].base : 0; h += '<div class="prof"><span>' + t + ' ' + T.tags[t].name + '</span><b>' + fmt(v) + '</b></div>'; });
    h += '</div><h3>발견 이력</h3>';
    var unl = Object.keys(ch.unlocked || {});
    h += unl.length ? unl.map(function (j) { return '<span class="chip">' + jobById[j].name + (j === ch.job ? ' ✔' : '') + '</span>'; }).join('') : '<p class="dim">아직 없음</p>';
    h += '<h3>소문과 시련</h3>';
    var any = false;
    Object.keys(ch.phases || {}).forEach(function (j) {
      var ph = ch.phases[j]; if (!ph || ch.unlocked[j]) return; any = true;
      var u = O.DATA.unlocks[j], jb = jobById[j];
      h += '<div class="card"><b>' + (ph === 1 ? '[소문] ' + O.DATA.rumors[jb.family] : '[시련 활성화] ' + jb.name + '의 길') + '</b>' +
        (ph >= 2 ? '<div class="small">해금 진행도 ' + Math.round(O.prog.phaseProgress(ch, u.p3) * 100) + '% — ' + esc(jb.unlockText) + '</div>' : '') + '</div>';
    });
    if (!any) h += '<p class="dim">전체 직업 도감은 제공되지 않는다. 행동이 쌓이면 소문이 일지에 기록된다.</p>';
    if (ch.freeReclass && ch.level < T.freeReclassBefore) h += '<p class="good">환생 직후 무료 재전향 1회 가능 (Lv 10 전, 안전지대 제단)</p>';
    return h;
  }
  function tabBag(ch) {
    var h = '<div class="cols"><div><h3>장비</h3><div class="equip">';
    [['weapon', '주 무기'], ['offhand', '보조 (방패)'], ['art1', '아티팩트 1'], ['art2', '아티팩트 2'], ['art3', '아티팩트 3'], ['fashion', '코디 (외형)']].forEach(function (s) {
      var it = ch.equip[s[0]];
      h += '<div class="eslot">' + (it ? ico(it.id) + ' ' + esc(itemName(it)) + (it.maxDur ? ' <small>' + Math.round(it.dur / it.maxDur * 100) + '%</small>' : '') + ' ' + B('unequip', '해제', { slot: s[0] }) : '<span class="dim">' + s[1] + '</span>') + '</div>';
    });
    h += '</div><p class="dim small">일반 방어구는 외형 전용(방어력 0). 방어는 방패·VIT·WIL·방어 숙련도로 결정된다.</p>';
    if (selInv != null && ch.inv[selInv]) h += itemDetail(ch, selInv);
    h += '</div><div><h3>가방 ' + ch.inv.length + '/' + ch.invMax + '</h3><div class="grid">';
    ch.inv.forEach(function (it, i) { h += '<div class="cell' + (i === selInv ? ' sel' : '') + '"' + rarity(it.id) + ' data-cmd="selInv" data-arg="' + i + '">' + ico(it.id) + (it.n > 1 ? '<b>' + it.n + '</b>' : '') + '</div>'; });
    // user-to-user post (우체부: 아이템·오르·서신 원격 배송); anyone can receive
    if ((ch.inbox || []).length) h += '</div><h3>우편 ' + ch.inbox.length + '</h3><div>' + ch.inbox.map(function (p, i) {
      return '<div class="li"><b>' + esc(p.from) + '</b> <small>' + (p.item ? esc(itemName(p.item)) + (p.item.n > 1 ? '×' + p.item.n : '') + ' ' : '') + (p.or ? p.or + ' Or ' : '') + (p.text ? '「' + esc(p.text) + '」' : '') + '</small>' + B('mail', '받기', { do: 'take', idx: i }) + '</div>';
    }).join('');
    if (ch.job === 'postman') h += '</div><h3>원격 배송</h3><div class="row"><input id="mailto" placeholder="받는 사람 이름"><input id="mailor" type="number" min="0" placeholder="오르"><input id="mailtext" maxlength="120" placeholder="서신"></div><div class="row">' + B('mailSend', '오르·서신 보내기') + '</div><p class="small dim">아이템은 선택 후 「원격 배송」.</p>';
    h += '</div><h3>도감 기록 (사망해도 유지)</h3><p class="small">' + Object.keys(ch.collect || {}).map(function (k) { return (C.items[k] ? C.items[k].name : { col_fossil: '화석', col_rune_tablet: '룬 석판', col_score: '고대 악보', col_apeiron_clue: '아페이론 단서', col_memory_crystal: '기억의 결정', col_shadow_relic: '그림자 유물' }[k] || k) + ' ' + ch.collect[k]; }).join(' · ') + '</p></div></div>';
    return h;
  }
  function itemDetail(ch, i) {
    var it = ch.inv[i], d = C.items[it.id] || {};
    var h = '<div class="card"><b>' + ico(it.id) + ' ' + esc(itemName(it)) + '</b> <small>' + (T.gradeShort[d.grade] || (d.cat === 'oo' ? '온리원' : '')) + '</small>';
    if (d.desc) h += '<div class="small">' + esc(d.desc) + '</div>';
    if (d.wtype) { var wt = T.weapons[d.wtype]; h += '<div class="small">실공격력 ' + (it.great ? wt.great : wt.atk)[d.grade - 1] + ' · ' + esc(wt.trait) + (d.grade >= 4 ? ' · G4: ' + esc(wt.g4) : '') + '<br>내구도 ' + it.dur + '/' + it.maxDur + '</div>'; }
    if (d.onlyOne) h += '<div class="small gold">' + esc(d.desc) + '</div>';
    h += '<div class="small dim">기준가 ' + C.priceOf(it.id, it) + ' Or</div><div class="row">';
    if (/wpn|shd|art|fas|oo/.test(d.cat)) { h += B('equip', '장착', { idx: i }); if (d.cat === 'wpn' && d.wtype === 'shield') h += B('equip', '주무기로', { idx: i, main: true }); }
    if (d.use) h += B('use', '사용', { idx: i });
    if (d.cat === 'fas') h += B('modify', '염색·개조', { idx: i });
    if (shopCtx) h += B('sell', '판매', { idx: i, n: it.n });
    if (G.atStation('auction')) h += B('auctionList', '경매 등록', { idx: i });
    if (G.char.house && G.atStation('house')) h += B('house', '창고 보관', { do: 'store', idx: i });
    if (ch.job === 'postman') h += B('mailbox', '등기 우편함', { do: 'store', idx: i }) + B('mailItem', '원격 배송', { idx: i, n: it.n });
    h += B('discard', '버리기', { idx: i, n: it.n }, 'warn') + '</div></div>';
    return h;
  }
  function tabJournal(ch) {
    var h = '<h3>진행 중인 의뢰</h3>';
    var any = false;
    Object.keys(ch.npcReq || {}).forEach(function (nid) { var q = ch.npcReq[nid]; if (!q.accepted) return; any = true; h += '<div class="card small"><b>' + esc(q.title) + '</b> — ' + esc(npcById[nid] ? npcById[nid].name : '') + (q.obj.talk ? ' → ' + esc(npcById[q.obj.talk].name) + ' (' + esc(subById[npcById[q.obj.talk].sub].name) + ')' : '') + (q.obj.kill ? ' ' + (q.progress || 0) + '/' + q.obj.kill[1] : '') + '</div>'; });
    (ch.quests.active || []).forEach(function (q) { any = true; h += '<div class="card small hl"><b>✦ ' + esc(q.title) + '</b></div>'; });
    if (!any) h += '<p class="dim">없음</p>';
    h += '<h3>몬스터 도감</h3><div class="profs">';
    Object.keys(ch.codex || {}).forEach(function (mid) { var m = O.monsters.byId[mid]; if (m) h += '<div class="prof"><span>' + esc(m.name) + '</span><b>' + ch.codex[mid] + '</b></div>'; });
    h += '</div><h3>탐험 일지</h3>';
    (ch.journal || []).slice(0, 40).forEach(function (j) { h += '<div class="small jl">' + esc(j.text) + '</div>'; });
    return h;
  }
  // X. 세계관 상세 역사 및 국가·세력도 + 몬스터 도감 (condensed from the design document)
  var LORE = [
    ['창세의 시대', '네 창조주가 세계를 빚었다. 생명의 케레스는 지상 에르데온의 대지와 숲을, 지각과 시간의 크로노스는 빛이 닿지 않는 수직 지하 카타브라를, 폭풍의 아이올로스는 하늘의 부유섬 아에리온을, 심연의 오케아노스는 수압 아래 해저 탈라시아를 세웠다.'],
    ['신들의 안식과 고대 문명', '창조주들은 직접 개입하지 않기로 하고 「균형의 법칙」을 정한 뒤, 권능을 담은 네 수호신(방랑 사슴·크리스탈 몰러 두더지·구름여우·펄 쉘 거북)을 Grade 1 생물로 위장시켜 남기고 안식에 들었다. 지하의 드워마르, 해저의 아틀란티스, 천공의 아스트라이아가 번성했다.'],
    ['대붕괴 (The Great Schism)', '드워마르는 금지된 7층 타르타로스를 뚫었고, 아틀란티스는 생태계를 조작했으며, 아스트라이아는 시공간 마법에 손댔다. 금기가 깨지자 최심부의 재앙이 깨어나 문명을 짓밟았고, 언데드와 타락한 고대 병기가 폐허를 점거했다.'],
    ['재앙의 잔재와 궁극 레이드', '아에리온의 오르페우스의 천상룡, 탈라시아의 아틀란티스의 심장, 그리고 각 대륙 최심부의 재앙들이 수하를 거느리고 잠들어 있다. 망령 현자 모르페우스가 심연을 감시한다.']
  ];
  function tabLore(ch) {
    var h = LORE.map(function (l) { return '<h3>' + esc(l[0]) + '</h3><p class="small">' + esc(l[1]) + '</p>'; }).join('');
    h += '<h3>국가·세력도</h3>' + W.factions.map(function (f) {
      var v = O.rep.fac(ch, f.id), st = O.rep.stageOf(v), riv = W.factions.find(function (x) { return x.id === f.rival; });
      return '<div class="li"><b>' + esc(f.name) + '</b> <small>' + esc((W.realms.find(function (r) { return r.id === f.realm; }) || {}).name || '') + ' · ' + esc(f.attitude || '') +
        (riv ? ' · 적대: ' + esc(riv.name) : '') + '</small> <span class="tag">Stage ' + st + ' (' + v + ')</span></div>';
    }).join('');
    h += '<h3>수호신</h3>' + W.guardians.map(function (g) { return '<div class="li"><b>' + esc(g.name) + '</b> <small>' + esc(g.essence) + ' · ' + esc(g.title) + '</small></div>'; }).join('');
    var seen = Object.keys(ch.codex || {});
    h += '<h3>몬스터 도감 (' + seen.length + ' / ' + W.monsters.length + ')</h3><div class="small">' + W.realms.map(function (r) {
      var list = W.monsters.filter(function (m) { return ch.codex && ch.codex[m.id] != null && W.subregions.some(function (s) { return s.realm === r.id && s.monsters.indexOf(m.id) >= 0; }); });
      return '<p><b>' + esc(r.name) + '</b> ' + (list.length ? list.map(function (m) { return esc(m.name) + (ch.codex[m.id] ? '×' + ch.codex[m.id] : ''); }).join(', ') : '<span class="dim">미발견</span>') + '</p>';
    }).join('') + '</div>';
    return h;
  }
  function tabMap(ch) {
    var adm = !!(G.admin && G.admin.chars), h = '<div class="realms">'; // adm: the admin key was taken on this connection, so every place is one tap away
    W.realms.forEach(function (r) {
      h += '<div class="realm"><h3>' + r.name + ' <small>' + esc(r.title) + '</small></h3><p class="small dim">' + esc(r.desc) + '</p>';
      W.regions.filter(function (g) { return g.realm === r.id; }).forEach(function (g) {
        var vis = g.subregions.filter(function (s) { return ch.visited[s]; }).length;
        h += '<div class="region"><b>' + g.num + '. ' + esc(g.name) + '</b> <small>' + esc(g.sub) + ' · ' + T.depth[g.depth].name.split(' ')[0] + ' · ' + vis + '/' + g.subregions.length + '</small><div class="subs">';
        g.subregions.forEach(function (sid) {
          var s = subById[sid], here = sid === ch.sub;
          var label = ch.visited[sid] || adm ? esc(s.name) : '???', go = adm && !here; // go: the whole place is the admin's button (a finger-sized target)
          h += '<span class="sub ' + s.kind + (here ? ' here' : '') + (ch.visited[sid] ? ' vis' : '') + (go ? ' go" data-cmd="admGo" data-arg=\'' + esc(JSON.stringify({ to: sid })) + '\'' : '"') + ' title="' + (ch.visited[sid] ? esc(s.monsterType) : '') + '">' +
            (go ? '⚡ ' : '') + label + (s.grade ? '<i>G' + s.grade + '</i>' : '') +
            (!adm && ch.visited[sid] && s.kind === 'safe' && ch.job && jobById[ch.job].family === 'mage' && !here ? B('teleport', '⚡', { to: sid }, 'tiny') : '') + '</span>';
        });
        h += '</div></div>';
      });
      h += '</div>';
    });
    h += '</div>' + (adm ? '<p class="small good">관리자: ⚡ 장소를 누르면 그곳으로 바로 가요. 가 본 적 없는 곳, 다른 대륙, 던전·보스 방도 돼요.</p>' : '') +
      '<p class="small dim">대륙 간 이동은 에르데온의 교통 시설(열기구·승강기·잠수선, 15~30 Or)로만 가능하다. 순간이동은 마법사 계열의 고유 특권.</p>';
    return h;
  }
  function tabRep(ch) {
    var h = '<h3>세력 평판 <small>(-10,000 ~ +10,000 · 7단계 · 제로섬 법칙)</small></h3><table class="kv">';
    W.factions.forEach(function (f) {
      var v = O.rep.fac(ch, f.id), st = O.rep.stageOf(v);
      h += '<tr><td>' + esc(f.name) + ' <small class="dim">' + esc(f.attitude) + '</small></td><td class="st' + st + '">' + fmt(v) + ' · ' + O.rep.stageInfo(st).name + '</td></tr>';
    });
    h += '</table><h3>NPC</h3><table class="kv">';
    Object.keys(ch.rep.npc || {}).forEach(function (nid) { var v = ch.rep.npc[nid]; if (!npcById[nid]) return; h += '<tr><td>' + esc(npcById[nid].name) + ' <small class="dim">' + esc(subById[npcById[nid].sub].name) + '</small></td><td class="st' + O.rep.stageOf(v) + '">' + fmt(v) + '</td></tr>'; });
    h += '</table><h3>대륙의 수호신</h3>';
    W.guardians.forEach(function (g) { h += '<div class="card small"><b>' + esc(g.name) + '</b> — ' + esc(g.title) + (ch.guardianPower === g.power ? ' <span class="gold">(당신이 대리인)</span>' : G.registry && G.registry.guardians && G.registry.guardians[g.id] ? ' <span class="dim">(선점됨)</span>' : '') + '<br>' + esc(g.powerDesc) + '</div>'; });
    T.repStages.slice().reverse().forEach(function (s) { h += '<div class="small"><b class="st' + s.stage + '">Stage ' + s.stage + ' ' + s.name + '</b> ' + s.min + '~' + s.max + ': ' + esc(s.desc) + '</div>'; });
    return h;
  }
  function tabParty(ch) {
    var h = '<h3>파티 (6인) / 레이드 (8인)</h3>';
    (ch.companions || []).forEach(function (c) { h += '<div class="card small">' + esc(c.name) + ' — ' + esc(jobById[c.job].name) + ' Lv ' + c.level + ' ' + B('party', '해고', { do: 'dismiss', id: c.id }) + '</div>'; });
    if (!(ch.companions || []).length) h += '<p class="dim">동료가 없다. 마을 여관에서 모험가를 고용할 수 있다 (오프라인 파티).</p>';
    if (!G.offline || G.net.code) h += '<div class="row"><input id="invname" placeholder="플레이어 이름">' + B('invite', '초대') + B('party', '파티 탈퇴', { do: 'leave' }) + '</div>';
    return h;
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
    return '<h4>봇 설정 (' + esc(i.name) + '의 봇 모두 · 안내 중인 초보 모험가는 빼고)</h4>' +
      admRow('스펙 (같게 하면 공격력·HP·방어·치명타·속도를 맞춰요 · 무기·사거리·직업 스킬은 봇 그대로)', admSel('admbsync', opt('0', '각자 스펙 (기본)', cur('admbsync', cfg.sync)) +
        opt('1', i.name + '의 스펙과 같게', cur('admbsync', cfg.sync)))) +
      admRow('스킬 쓰는 때', admSel('admbskill', modes.join(''))) +
      admRow('포션 먹는 때 (공짜라 가방 포션은 안 줄어요 · HP ' + pot.con_potion_hp1.use.healPct + '%, MP ' + pot.con_potion_mp1.use.mpPct + '% 채워요 · ' + CP.POT_CD + '초에 한 번)',
        'HP ' + line('admbhp', cfg.hp) + ' MP ' + line('admbmp', cfg.mp) + B('adm', '정하기', { do: 'botcfg', sync: '#admbsync', skill: '#admbskill', hp: '#admbhp', mp: '#admbmp' }));
  }
  function admRow(label, inner) { return '<p class="small">' + label + '</p><div class="row">' + inner + '</div>'; }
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
        admRow('아이템 <span class="dim">(이름으로 찾으면 모든 종류에서 찾아요)</span>', admText('admq', f, 20, '', '예: 포션') + admSel('admitem', admItemOpts(f))) +
        admRow('개수', admNum('admn_item', f, 1, 1e9) + B('adm', '주기', { do: 'give', item: '#admitem', n: '#admn_item' }) + B('adm', '빼앗기', { do: 'take', item: '#admitem', n: '#admn_item' })) +
        '<h4>' + esc(i.name) + '의 가방 <small>' + i.slots + '/' + i.invMax + '칸 · 장착한 장비는 빠져요</small></h4>' +
        (ids.length ? '<table class="stats">' + ids.map(function (id) {
          return '<tr><td>' + esc(C.items[id] ? C.items[id].name : id) + '</td><td>×' + i.bag[id].toLocaleString() + '</td><td>' + B('adm', '모두 빼앗기', { do: 'take', item: id, n: i.bag[id] }, 'tiny') + '</td></tr>';
        }).join('') + '</table>' : '<p class="small dim">가방이 비었어요.</p>');
    },
    grow: function (i, f) {
      return admRow('Or (지금 ' + i.or.toLocaleString() + ')', admNum('admn_or', f, 1, 1e9) + B('adm', '주기', { do: 'give', item: 'or', n: '#admn_or' }) + B('adm', '빼앗기', { do: 'take', item: 'or', n: '#admn_or' })) +
        admRow('레벨 (지금 ' + i.level + ' · 올리면 스탯 포인트도 받고, 내리면 능력치·포인트는 그대로예요)', admNum('admn_lv', f, 1, T.maxLevel) + B('adm', '올리기', { do: 'give', item: 'level', n: '#admn_lv' }) + B('adm', '내리기', { do: 'take', item: 'level', n: '#admn_lv' })) +
        admRow('경험치 (지금 ' + Math.floor(i.exp).toLocaleString() + ' / ' + i.next.toLocaleString() + ')', admNum('admn_exp', f, 1, 1e9) + B('adm', '주기', { do: 'give', item: 'exp', n: '#admn_exp' })) +
        admRow('스탯 포인트 (지금 ' + i.points + ')', admNum('admn_pt', f, 1, 1e9) + B('adm', '주기', { do: 'give', item: 'points', n: '#admn_pt' }) + B('adm', '빼앗기', { do: 'take', item: 'points', n: '#admn_pt' }));
    },
    job: function (i, f) {
      var fams = O.DATA.jobs.families, now = jobById[i.job], fam = f.admfam || (now ? now.family : fams[0].id);
      var jobs = O.DATA.jobs.jobs.filter(function (j) { return j.family === fam; }).sort(function (x, y) { return x.tier - y.tier; });
      return admRow('계열', admSel('admfam', fams.map(function (m) { return opt(m.id, m.name + (m.kind === 'combat' ? ' · 전투' : ' · 특수'), fam); }).join(''))) +
        admRow('직업 (지금 ' + (now ? esc(now.name) : '모험가') + ')', admSel('admjob', jobs.map(function (j) { return opt('job:' + j.id, j.tier + '차 · ' + j.name, f.admjob); }).join('')) +
          B('adm', '이 직업으로 바꾸기', { do: 'give', item: '#admjob', n: 1 })) +
        '<p class="small dim">수수료·대기 시간 없이 바로 바뀌어요. 바꾼 직업은 그 플레이어의 직업 목록에도 남아요.</p>' +
        admRow('직업 숙련도 (0~' + T.profMax + ' 레벨로 정하기 · 다음 차수로 전직할 때 필요해요)', admSel('admjobp', jobs.map(function (j) { return opt('job:' + j.id, j.tier + '차 · ' + j.name + ' · 지금 Lv ' + (i.profs['job:' + j.id] || 0), f.admjobp || 'job:' + i.job); }).join('')) +
          admNum('admn_jobp', f, 0, T.profMax) + B('adm', '정하기', { do: 'prof', prof: '#admjobp', n: '#admn_jobp' }));
    },
    stat: function (i, f) {
      return admRow('능력치 (1~' + T.statCap + '로 정하기)', admSel('admstat', T.stats.map(function (s) { return opt(s, T.statNames[s] + ' · 지금 ' + Math.round(i.stats[s] * 100) / 100, f.admstat); }).join('')) +
          admNum('admn_stat', f, 1, T.statCap) + B('adm', '정하기', { do: 'stat', stat: '#admstat', n: '#admn_stat' })) +
        admRow('세력 평판 (-10,000~10,000로 정하기)', admSel('admfac', W.factions.map(function (x) { return opt(x.id, x.name + ' · 지금 ' + Math.round(i.rep[x.id] || 0), f.admfac); }).join('')) +
          admNum('admn_rep', f, -10000, 10000) + B('adm', '정하기', { do: 'rep', fac: '#admfac', n: '#admn_rep' }));
    },
    prof: function (i, f) { // one proficiency (weapon and combat, life, skill), or a whole group at once
      var life = Object.keys(T.profs).filter(function (k) { return T.profsCombat.indexOf(k) < 0; }), now = jobById[i.job];
      var fjobs = now ? O.DATA.jobs.jobs.filter(function (j) { return j.family === now.family; }).length : 0;
      function one(k) { return opt(k, T.profs[k] + ' · 지금 Lv ' + (i.profs[k] || 0), f.admprof); }
      function grp(label, inner) { return inner ? '<optgroup label="' + label + '">' + inner + '</optgroup>' : ''; }
      return admRow('숙련도 하나씩 (0~' + T.profMax + ' 레벨로 정하기)', admSel('admprof', grp('무기·전투', T.profsCombat.map(one).join('')) + grp('생활', life.map(one).join('')) +
          grp('스킬 (70 이상이면 전직할 때 물려받을 수 있어요)', i.skills.map(function (id) { return opt('skill:' + id, skillById[id].name + ' · 지금 Lv ' + Math.floor(i.skillProf[id] || 0), f.admprof); }).join(''))) +
          admNum('admn_prof', f, 0, T.profMax) + B('adm', '정하기', { do: 'prof', prof: '#admprof', n: '#admn_prof' })) +
        admRow('한꺼번에 정하기', admSel('admprofall', [['weapon', '무기·전투 전부 (' + T.profsCombat.length + '개)'], ['life', '생활 전부 (' + life.length + '개)'],
          ['skill', '스킬 전부 (' + i.skills.length + '개)'], ['job', (now ? famById[now.family].name : '지금 계열') + ' 직업 전부 (' + fjobs + '개)'], ['all', '위의 것 모두']].map(function (g) {
          return opt('all:' + g[0], g[1], f.admprofall); }).join('')) + admNum('admn_profall', f, 0, T.profMax) + B('adm', '정하기', { do: 'prof', prof: '#admprofall', n: '#admn_profall' })) +
        '<p class="small dim">직업 숙련도는 직업 탭에서 하나씩도 정할 수 있어요.</p>';
    },
    party: function (i, f) { // AI party members (the inns' hired adventurers): any combat job, free and anywhere
      var fams = O.DATA.jobs.families.filter(function (x) { return x.kind === 'combat'; }), fam = f.admbfam || fams[0].id;
      var jobs = O.DATA.jobs.jobs.filter(function (j) { return j.family === fam; }).sort(function (x, y) { return x.tier - y.tier; });
      var mine = i.bots.filter(function (b) { return !b.escort; }).length;
      return admRow('봇 동료 넣기 (전투 직업 · 레벨은 ' + esc(i.name) + '을(를) 따라가요 · 지금 ' + i.bots.length + '/' + i.botMax + '명)',
          admSel('admbfam', fams.map(function (x) { return opt(x.id, x.name, fam); }).join('')) + admSel('admbjob', jobs.map(function (j) { return opt(j.id, j.tier + '차 · ' + j.name, f.admbjob); }).join('')) +
          admNum('admn_bot', f, 1, i.botMax) + B('adm', '넣기', { do: 'bot', job: '#admbjob', n: '#admn_bot' })) +
        '<h4>' + esc(i.name) + '의 파티</h4>' + (i.bots.length ? i.bots.map(function (b) {
          return '<div class="card small">' + esc(b.name) + ' — ' + esc(jobById[b.job].name) + ' ' + (b.escort ? '<span class="dim">(안내 중인 초보 모험가)</span>' : B('adm', '빼기', { do: 'unbot', id: b.id }, 'tiny')) + '</div>';
        }).join('') + (mine > 1 ? B('adm', '모두 빼기', { do: 'unbot' }) : '') : '<p class="small dim">봇 동료가 없어요.</p>') + admBotCfg(i, f);
    },
    char: function (i, f) {
      var here = subById[i.sub], reg = f.admreg || here.region;
      return admRow('이름 (12자까지)', admText('admname', f, 12, i.name) + B('adm', '바꾸기', { do: 'rename', name: '#admname' })) +
        admRow('칭호 (맨 앞 칭호가 머리 위에 보여요 · 지금: ' + (i.titles.length ? esc(i.titles.join(', ')) : '없음') + ')', admText('admtitle', f, 16, '', '예: 전설의 용사') +
          B('adm', '주기', { do: 'title', text: '#admtitle' }) + B('adm', '지우기', { do: 'untitle', text: '#admtitle' })) +
        admRow('수호신 대리인 (조건 없이 바로 · 서버에 한 명씩이라 맡고 있던 사람은 자격을 잃어요 · 지금: ' + (i.guardian ? esc(gdById[i.guardian].title) : '없음') + ')',
          admSel('admgd', opt('', '없음 (대리인 그만두기)', f.admgd != null ? f.admgd : i.guardian) + W.guardians.map(function (g) {
            return opt(g.id, g.name + ' · ' + g.title + (i.gd[g.id] ? ' · 지금 ' + i.gd[g.id] : ''), f.admgd != null ? f.admgd : i.guardian);
          }).join('')) + B('adm', '정하기', { do: 'guardian', g: '#admgd' })) +
        admRow('보내기 (지금' + esc(here.name) + ' · 내 캐릭터는 지도 탭의 ⚡로도 바로 가요)', admSel('admreg', W.regions.map(function (r) { return opt(r.id, realmById[r.realm].name + ' · ' + r.name, reg); }).join('')) +
          admSel('admsub', regById[reg].subregions.map(function (id) { return opt(id, subById[id].name + ' · ' + (ADM_KIND[subById[id].kind] || subById[id].kind), f.admsub); }).join('')) +
          B('adm', '보내기', { do: 'move', sub: '#admsub' })) +
        admRow('그 밖에', B('adm', i.dead ? '부활시키기' : 'HP·MP·지구력 채우기', { do: 'heal' }) + B('adm', '접속 끊기', { do: 'kick' }) +
          B('adm', '캐릭터 지우기', { do: 'delete', ask: i.name + ' 캐릭터를 정말 지울까요? 되돌릴 수 없어요.' }, 'warn'));
    },
    acct: function (i, f) {
      if (!i.acct) return '<p class="small">' + esc(i.name) + '은(는) 계정 없이 만든 캐릭터라 계정 기능을 쓸 수 없어요.</p>';
      return '<p class="small">계정 아이디: <b>' + esc(i.acct) + '</b>' + (i.ban ? ' <b class="bad">(막힘)</b>' : '') + '</p>' +
        admRow('새 비밀번호 (4~64자 · 바꾸면 그 계정의 자동 로그인이 풀려요)', admText('admpw', f, 64, '', '새 비밀번호') + B('adm', '비밀번호 바꾸기', { do: 'pw', pw: '#admpw' })) +
        admRow('막기', i.ban ? B('adm', '막기 풀기', { do: 'unban' }) : B('adm', '계정 막기', { do: 'ban', ask: i.acct + ' 계정을 막을까요? 로그인할 수 없게 되고, 지금 접속 중이면 끊겨요.' }, 'warn'));
    },
    notice: function (i, f) {
      return admRow('지금 접속한 모두에게 (200자까지 · 화면 알림과 일지에 남아요)', admText('admnotice', f, 200, '', '예: 오늘 밤 10시에 점검해요') + B('adm', '보내기', { do: 'notice', text: '#admnotice' }));
    }
  };
  function tabAdmin() {
    if (!G.account) return '<p class="small">관리자 기능은 사이트 서버에 로그인했을 때만 써요.</p>';
    var a = G.admin || {}, f = a.form || {}, i = a.info, sec = f.admsec || 'item', note = a.why ? '<p class="small bad">' + esc(a.why) + '</p>' : a.msg ? '<p class="small good">' + esc(a.msg) + '</p>' : '';
    if (!a.chars) return '<h3>관리자</h3><p class="small">관리자 키를 넣으면 아무 캐릭터의 아이템·돈·레벨·직업·능력치·이름·위치·계정을 바꾸고 공지를 보낼 수 있어요.</p>' + note +
      '<div class="row"><input id="admkey" type="password" autocomplete="off" placeholder="관리자 키">' + B('admKey', '확인') + '</div>';
    var here = i && subById[i.sub], job = i && jobById[i.job];
    return '<h3>관리자</h3>' + note +
      admRow('캐릭터 (● 접속 중)', admSel('admchar', a.chars.map(function (c) { return opt(c.id, (c.on ? '● ' : '') + c.name + ' · Lv' + c.level + (c.acct ? ' · ' + c.acct : '') + (c.ban ? ' · 막힘' : ''), i && i.id); }).join('')) + B('admList', '새로고침')) +
      (i ? '<p class="small">' + (i.on ? '<b class="good">접속 중</b>' : '접속 안 함') + (i.dead ? ' · <b class="bad">쓰러짐</b>' : '') + ' · Lv ' + i.level + ' · ' + (job ? esc(job.name) : '모험가') + ' · ' +
        i.or.toLocaleString() + ' Or · ' + (here ? esc(here.name) : '') + ' · ' + (i.acct ? '계정 ' + esc(i.acct) + (i.ban ? ' (막힘)' : '') : '계정 없음') + '</p>' : '<p class="small dim">캐릭터가 아직 없어요.</p>') +
      '<div class="row">' + ADM_SECS.map(function (s) { return '<button class="tab' + (s[0] === sec ? ' on' : '') + '" data-cmd="admSec" data-arg=\'"' + s[0] + '"\'>' + s[1] + '</button>'; }).join('') + '</div>' +
      (i || sec === 'notice' ? ADM_BODY[sec](i, f) : '');
  }
  function tabSettings(ch) {
    var h = '<h3>조작</h3><p class="small">이동 ←→↑↓/WASD · 점프 Space · 공격 J/Z · 회피 K/X · 가드 L/C(누르기) · 스킬 1~5 · 상호작용 F/E · 포션 Q · 권능 G · 온리원 기믹 H · 메뉴 Esc · 가방 Tab · 지도 M</p>';
    h += '<h3>파티원 이펙트 투명도</h3><div class="row">' + [10, 30, 50, 70, 100].map(function (v) { return B('partyFx', v + '%', v, G.settings.partyFx === v ? 'on' : ''); }).join('') +
      '</div><p class="small dim">Primer 표식과 콤보 기폭 연출은 투명도와 관계없이 항상 최상위로 보인다.</p>' +
      '<div class="row">' + B('shakeToggle', G.settings.shake !== false ? '화면 흔들림 끄기' : '화면 흔들림 켜기') + '</div>' +
      '<h3>그래픽 품질</h3><div class="row">' + B('gfx', '고품질 (블룸·색보정)', 'high', O.render.quality() === 'high' ? 'on' : '') + B('gfx', '저사양', 'low', O.render.quality() === 'low' ? 'on' : '') + '</div>' +
      '<p class="small dim">기기가 버벅이면 저사양을 고르세요. 고품질은 WebGL 후처리를 씁니다.</p>';
    h += '<div class="row">' + B('sound', O.audio.isOn() ? '효과음 끄기' : '효과음 켜기') + B('save', '저장') + B('export', '세이브 내보내기') + B('import', '세이브 가져오기') + '</div>';
    if (G.offline && !G.net.code) h += '<h3>시간 (오프라인 테스트)</h3><div class="row">' + B('warp', '+1시간', 1) + B('warp', '+6시간', 6) + B('warp', '+1일', 24) + B('warp', '+1계절', 24 * 16 * 30) + '</div><p class="small dim">인게임 1일 = 현실 90분, 1계절 = 현실 30일. 월식·유성우·공허의 밤·마을 습격 확인용.</p>';
    h += '<h3>모드</h3><p class="small">' + (G.net.code ? '방장 — 방 ' + G.net.code + ' (월드는 이 기기에 저장)' : G.offline ? '오프라인 (이 기기에 저장)' : '온라인 접속 중') + '</p>' + B('title', '타이틀로');
    return h;
  }

  // ---------------- dialogue & service windows ----------------
  function modal(html, cls) {
    var m = $('modal'); m.className = 'open ' + (cls || ''); m.innerHTML = '<div class="mbox">' + html + '</div>'; O.input.setEnabled(false);
  }
  function closeModal() { $('modal').className = ''; $('modal').innerHTML = ''; if (!panelOpen) O.input.setEnabled(true); shopCtx = null; }
  function dialog(m) {
    var face = O.sprites.img('npc/' + m.npc); // generated portrait, when there is one
    var h = '<div class="dlg">' + (face ? '<img class="portrait" src="' + face.src + '" alt="">' : '') + '<div class="who"><b>' + esc(m.name) + '</b> <small>' + esc(m.title || '') + '</small></div>';
    m.lines.forEach(function (l) { h += '<p>' + esc(l) + '</p>'; });
    h += '<div class="opts">' + m.opts.map(function (o) { return o.id === 'bye' ? B('closeModal', o.label) : B('dlg', o.label, { npc: m.npc, opt: o.id }); }).join('') + '</div></div>';
    modal(h, 'dialog');
  }
  function service(m) {
    var f = SERV[m.kind]; if (f) f(m);
  }
  var SERV = {
    request: function (m) {
      var npc = npcById[m.npc], q = m.q, h = '<h3>' + esc(npc.name) + '의 의뢰</h3>';
      if (m.done) h += '<p class="good">의뢰를 완수했다!</p>';
      if (!q) h += '<p class="dim">지금은 맡길 일이 없다.</p>';
      else {
        h += '<div class="card"><b>' + esc(q.title) + '</b><div class="small">보상: ' + (q.reward.or ? q.reward.or + ' Or · ' : '') + '평판 +' + q.reward.rep + ' · 생활 경험치</div>';
        if (m.status) h += '<div class="small">진행: ' + (m.status.to ? m.status.to + '(' + m.status.toSub + ')에게 전달' : m.status.have + ' / ' + m.status.need) + '</div>';
        h += '</div><div class="row">' + (!q.accepted ? B('dlg', '수락', { npc: m.npc, opt: 'req', sub2: 'accept' }) : B('dlg', '완료 보고', { npc: m.npc, opt: 'req', sub2: 'turnin' }) + B('dlg', '포기', { npc: m.npc, opt: 'req', sub2: 'abandon' }, 'warn')) + '</div>';
      }
      modal(h + B('closeModal', '닫기'));
    },
    special: function (m) {
      var q = m.q, h = '<h3>✦ ' + esc(q.title) + '</h3><div class="small">' + esc(JSON.stringify(q.obj).replace(/[{}"\[\]]/g, ' ')) + '</div>';
      if (m.done) h += '<p class="good">완료한 의뢰다.</p>';
      else if (!m.active) h += m.can ? B('dlg', '수락', { npc: m.npc, opt: 'sq:' + q.id, sub2: 'accept' }) : '<p class="bad">아직 자격이 부족하다.</p>';
      else h += '<div class="small">진행: ' + (m.status ? m.status.have + ' / ' + m.status.need : '') + '</div>' + B('dlg', '완료 보고', { npc: m.npc, opt: 'sq:' + q.id, sub2: 'turnin' });
      modal(h + B('closeModal', '닫기'));
    },
    shop: function (m) {
      shopCtx = m;
      var h = '<h3>상점 <small>' + (m.mult ? '(평판 가격 배율 ×' + m.mult.toFixed(2) + ')' : '') + '</small></h3><div class="list">';
      m.items.forEach(function (it) { h += '<div class="li">' + ico(it.id) + ' <span>' + esc(it.name) + '</span><b>' + it.price + ' Or</b>' + B(m.npc === 'station_shop' ? 'buyStation' : 'buy', '구매', { npc: m.npc, item: it.id, n: 1 }) + B(m.npc === 'station_shop' ? 'buyStation' : 'buy', '×10', { npc: m.npc, item: it.id, n: 10 }) + '</div>'; });
      h += '</div><p class="small dim">판매: 가방(Tab)에서 아이템 선택 → 판매 · 판매가 기준가의 ' + Math.round((m.sellMult || 0.5) * 100) + '%</p>';
      if (npcById[m.npc]) h += B('steal', '훔치기 (범죄)', { npc: m.npc }, 'warn');
      h += B('openBagForSell', '가방 열기') + B('closeModal', '닫기');
      modal(h);
    },
    repair: function (m) {
      var ch = G.char, h = '<h3>수리 (Gold Sink)</h3>';
      ['weapon', 'offhand'].forEach(function (s) { var it = ch.equip[s]; if (it && it.maxDur) h += '<div class="li">' + esc(itemName(it)) + ' ' + it.dur + '/' + it.maxDur + ' <b>' + O.econ.repairCost(it) + ' Or</b>' + B('repair', '수리', { slot: s }) + '</div>'; });
      modal(h + '<p class="small dim">내구도 21~100% 정상 · 1~20% 공격력/방패 R −20% · 0% −80% (파괴되지 않음) · 샤프너 한계 돌파 101~120% +8%</p>' + B('closeModal', '닫기'));
    },
    house: function (m) {
      var d = m.data, ch = G.char, h = '<h3>하우징</h3>';
      if (d.owned) { h += '<p>보유 주택: ' + esc(subById[d.owned.sub].name) + ' · 다음 보유세 ' + new Date(d.owned.taxDue).toLocaleString() + '</p>' + B('house', '보유세 납부 (' + d.tax + ' Or)', { do: 'tax' }) + '<h4>창고 (사망 시에도 보존)</h4>'; (d.owned.storage || []).forEach(function (it, i) { h += '<div class="li">' + ico(it.id) + ' ' + esc(itemName(it)) + B('house', '꺼내기', { do: 'take', idx: i }) + '</div>'; }); }
      else h += '<p>' + esc(d.sub) + ' 주택 가격 ' + fmt(d.price) + ' Or (Stage 3 영웅 할인 10%) · 주간 보유세 ' + d.tax + ' Or · 미납 시 압수</p>' + B('house', '매입', { do: 'buy' });
      modal(h + B('closeModal', '닫기'));
    },
    inn: function (m) {
      var h = '<h3>여관</h3><p>숙박 ' + m.price + ' Or — 완전 회복, 부활 지점 지정, 연속 숙박 기록, 호텔리어 숙박 패키지(사망 페널티 5% 완화)</p>' + B('rest', '숙박하기') +
        '<h4>모험가 고용 (오프라인 파티)</h4><p class="small">고용비 ' + (20 + G.char.level * 2) + ' Or</p><div class="row">' + B('hire', '무작위 고용') +
        O.DATA.jobs.families.filter(function (f) { return f.kind === 'combat'; }).map(function (f) { return B('hire', f.name.replace(' 계열', ''), f.id, 'tiny'); }).join('') + '</div>';
      if (G.char.job === 'postman') h += '<h4>특수 등기 우편함</h4>' + (G.char.mailbox || []).map(function (it, i) { return '<div class="li">' + esc(itemName(it)) + B('mailbox', '꺼내기', { do: 'take', idx: i }) + '</div>'; }).join('');
      modal(h + B('closeModal', '닫기'));
    },
    bank: function (m) {
      var ch = G.char;
      modal('<h3>은행 — 사망 손실률 0% 안전 예금</h3><p>소지금 ' + fmt(ch.or) + ' Or · 예금 ' + fmt(ch.bank) + ' Or</p><div class="row"><input id="bankamt" type="number" value="100" min="0">' +
        B('bank', '입금', { do: 'deposit' }) + B('bank', '출금', { do: 'withdraw' }) + B('bank', '전액 입금', { do: 'deposit', all: true }) + '</div>' +
        '<p class="small">뱅커 공인 자격증: 은행 자산 1,000 Or + 평판 Stage 2 · ' + T.econ.certBanker + ' Or ' + B('bank', '구매', { do: 'cert' }) + '</p>' +
        ((ch.job === 'banker' || ch.job === 'financier' || ch.job === 'tycoon') ? '<p>' + B('bank', '상단 원정대 투자', { do: 'invest' }) + ' (인게임 1일 후 5~10% 이자 정산)</p>' : '') + B('closeModal', '닫기'));
    },
    board: function (m) { // town board: public requests + mayoral election (시장 해금: 시민 투표 당선)
      var d = m.data, h = '<h3>' + esc(d.region) + ' 마을 게시판</h3><div class="row">' + B('boardReq', '공공 의뢰 보기') + '</div><h3>시장 선거</h3>';
      if (d.mayor) h += '<p>현 시장: <b>' + esc(d.mayor) + '</b>' + (d.festival ? ' · <span class="good">축제 진행 중 (상점가 할인)</span>' : '') + '</p>' + (d.canFestival ? B('elect', '지역 축제 개최 (1시간)', 'festival') : '');
      if (d.election) h += '<p>후보 <b>' + esc(d.election.name) + '</b> · 남은 시간 ' + Math.ceil(d.election.endsIn / 60000) + '분 · 유저 득표 ' + d.election.votes + '</p>' +
        (d.election.mine ? '<p class="small dim">개표 시 마을 평판·치안과 유저 표가 득표율에 반영된다.</p>' : d.election.voted ? '<p class="dim">투표 완료</p>' : B('elect', '투표하기', 'vote'));
      else h += d.canRun ? B('elect', '시장 선거 출마 (시민 투표 20분)', 'run') : '<p class="small dim">출마 자격: 행정관/치안관 숙련 50 + 이 마을 평판 Stage 3 (현재 Stage ' + d.townStage + ')</p>';
      modal(h + B('closeModal', '닫기'));
    },
    altar: function (m) {
      var ch = G.char, unl = Object.keys(ch.unlocked || {}).concat(ch.jobHistory || []).filter(function (v, i, a) { return a.indexOf(v) === i && v !== ch.job; });
      var h = '<h3>안전지대 전향 의식</h3><p class="small">자유 재전향: 현실 72시간 쿨다운 + 수수료 (Lv × 10 Or). 직계 승급·사망 환생 직후 1회는 무료. 직전 직업 액티브 숙련도는 동결(복귀 시 50%).</p>';
      h += unl.length ? unl.map(function (j) { return '<div class="li">' + esc(jobById[j].name) + ' <small>' + esc(famById[jobById[j].family].name) + '</small>' + B('reclass', '전향', j) + '</div>'; }).join('') : '<p class="dim">전향할 수 있는 해금 직업이 없다.</p>';
      modal(h + B('closeModal', '닫기'));
    },
    craft: function (m) {
      var ch = G.char, st = ch.sheet, h = '<h3>제작 — ' + ({ forge: '대장간 (무기 전용)', workbench: '작업대', campfire: '야영 모닥불', field: '현장 제작' }[m.station] || m.station) + '</h3><div class="list">';
      C.recipes.forEach(function (r) {
        if (m.station === 'forge' ? !r.weapon : r.weapon) return;
        var pro = r.job ? r.job.indexOf(ch.job) >= 0 : false;
        if (r.job && !pro && r.grade >= 3) return;
        var odds = O.econ.craftOdds(r.grade, O.prog.profLevel(ch, r.prof), st.E.DEX, 0, st.life.craftGreat);
        var mats = r.in.map(function (x) { var have = G.count(x[0]); var nm = C.items[x[0]] ? C.items[x[0]].name : x[0].replace('byp:', '부산물 G').replace('rare:', '희귀 부산물 G') + '+'; return '<span class="' + (have >= x[1] ? 'good' : 'bad') + '">' + esc(nm) + ' ' + have + '/' + x[1] + '</span>'; }).join(' ');
        h += '<div class="li">' + ico(r.out[0]) + ' <span><b>' + esc(r.name) + '</b> <small>G' + r.grade + ' · ' + T.profs[r.prof] + ' · END ' + O.econ.craftEnd(r.grade, pro) + (r.job ? ' · 전문(' + r.job.map(function (j) { return jobById[j] ? jobById[j].name : j; }).join('/') + ')' : '') +
          '<br>성공 ' + pct(odds.succ) + ' · 대성공 ' + pct(odds.great) + '</small><br><small>' + mats + '</small></span>' + B('craft', '제작', r.id) + '</div>';
      });
      modal(h + '</div><p class="small dim">대기 시간 없는 즉시 제작 [실패/성공/대성공]. 실패 시 재료 70% 소멸·30% 반환. 대성공 = 같은 아이템 성능치 +15%. 재가공 재료(♻)는 경험치 0.</p>' + B('closeModal', '닫기'));
    },
    auction: function (m) {
      var ch = G.char, h = '<h3>통합 경매장 <small>수수료 ' + pct(m.fee || 0.05) + ' (5% ±2% 유동)</small></h3><div class="list">';
      (m.list || []).forEach(function (a) { h += '<div class="li">' + ico(a.item.id) + ' <span>' + esc(itemName(a.item)) + (a.item.n > 1 ? ' ×' + a.item.n : '') + ' <small class="dim">' + esc(a.sellerName) + '</small></span><b>' + fmt(a.price) + ' Or</b>' + (a.seller === ch.id ? B('auction', '취소', { do: 'cancel', id: a.id }) : B('auction', '구매', { do: 'buy', id: a.id })) + '</div>'; });
      modal(h + '</div><p class="small dim">등록: 가방에서 아이템 선택 → 경매 등록</p>' + B('openBagForSell', '가방 열기') + B('closeModal', '닫기'));
    },
    gamble: function () { modal('<h3>아르카디움 도박판 (화투)</h3><p class="small">소지 오르를 걸고 족보 판정. 꽝이면 판돈 증발 (Gold Sink).</p><div class="row"><input id="bet" type="number" value="10" min="1">' + B('gamble', '패를 돌린다') + '</div>' + B('closeModal', '닫기')); },
    stage: function () { modal('<h3>무대 · 광장</h3><div class="row">' + B('act', '♪ 연주 (류트)', 'perform') + B('act', '💃 춤', 'dance') + B('act', '✍ 희곡 집필', 'play') + '</div><p class="small dim">빈 광장 연주는 경험치 0. 관객(플레이어·NPC)이 있어야 한다.</p>' + B('closeModal', '닫기')); },
    rep: function () { openPanel('rep'); }
  };
  function offer(off) {
    var ch = G.char, h = '<h3>' + off.stage + '차 ' + (off.stage === 1 ? '전직 — 행동 로그 분석 결과 3개 계열' : off.stage === 2 ? '진화 — 플레이 스타일 분기' : '진화 — 극의(極意) 도달') + '</h3><div class="choices">';
    off.choices.forEach(function (j) {
      var jb = jobById[j];
      h += '<div class="card choice' + (off.highlight === j ? ' hl' : '') + '"><b>' + esc(jb.name) + '</b> <small>' + esc(famById[jb.family].name) + (jb.route ? ' · 직계 ' + jb.route : '') + '</small><p class="small">' + esc(jb.desc) + '</p>' +
        ['a1', 'a2', 'a3', 'p1', 'p2'].map(function (s) { var sk = skillById[j + '.' + s]; return '<div class="small">• ' + esc(sk.name) + '</div>'; }).join('') + B('chooseJob', '이 길을 선택', j) + '</div>';
    });
    h += '</div>';
    var inh = O.prog.inheritable(ch);
    if (off.stage > 1 && inh.length) h += '<p class="small">계승 가능 스킬 (최대 2종, 숙련도 70%↑): ' + inh.map(function (id) { return '<label><input type="checkbox" class="inh" value="' + id + '" checked> ' + esc(skillById[id].name) + '</label>'; }).join(' ') + '</p>';
    modal(h + B('closeModal', '보류 (전직 보류)'), 'wide');
  }
  function unlock(jid) {
    var jb = jobById[jid];
    modal('<h3>✦ 특수 직업 해금: ' + esc(jb.name) + '</h3><p>' + esc(jb.role || jb.desc) + '</p><div class="row">' + B('unlockNow', '지금 전향하기', jid) + B('closeModal', '발견 이력에만 보관하기') + '</div>');
  }
  function dead(m) {
    modal('<h3 class="bad">사망</h3><p>' + esc(m.by) + '에게 쓰러졌다.</p>' + (m.protect ? '<p class="good">보호 가호가 페널티를 막아냈다.</p>' :
      '<p class="small">레벨 1 초기화 · 모든 기본 스탯 1.0 · 액티브 상실(조기 복구 레벨에서 순차 복구) · 인벤토리·장착 장비·휴대 오르 전액 소멸 · 모든 숙련도 10% 감소<br>직업·패시브·발견 이력·은행 예금·평판(기억)은 유지된다.</p>' +
      (m.lostOO && m.lostOO.length ? '<p class="gold">온리원 아티팩트가 소멸해 최초 발견 장소로 돌아갔다 (24~72시간 후 재생성).</p>' : '')) + B('respawn', '부활 (마지막 안전지대)'), 'dead');
  }

  // ---------------- command dispatcher ----------------
  function cmd(c, a, el) {
    var send = G.send;
    switch (c) {
      case 'tab': if (!panelOpen) openPanel(a); else { curTab = a; renderPanel(); } break;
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
      case 'invite': send({ op: 'party', do: 'invite', name: $('invname').value }); break;
      case 'mailbox': send({ op: 'mailbox', do: a.do, idx: a.idx }); break;
      case 'mail': send({ op: 'mail', do: a.do, idx: a.idx }); break;
      case 'mailSend': send({ op: 'mail', do: 'send', to: $('mailto').value, or: +($('mailor').value || 0), text: $('mailtext').value }); break;
      case 'mailItem': send({ op: 'mail', do: 'send', to: ($('mailto') || {}).value, idx: a.idx, n: a.n }); break;
      case 'bank': var amt = a.all ? G.char.or : +($('bankamt') ? $('bankamt').value : 0); send({ op: 'bank', do: a.do, amount: a.do === 'invest' ? G.char.bank : amt }); setTimeout(function () { SERV.bank({}); }, 120); break;
      case 'reclass': send({ op: 'reclass', job: a }); closeModal(); break;
      case 'craft': send({ op: 'craft', recipe: a }); break;
      case 'auction': send({ op: 'auction', do: a.do, id: a.id }); break;
      case 'auctionList': var price = prompt('경매 시작가 (Or)', String(Math.max(1, C.priceOf(G.char.inv[a.idx].id, G.char.inv[a.idx]) * 2))); if (price) send({ op: 'auction', do: 'list', idx: a.idx, price: +price }); break;
      case 'gamble': send({ op: 'activity', kind: 'gamble', bet: +$('bet').value }); break;
      case 'act': send({ op: 'activity', kind: a }); break;
      case 'chooseJob': var inh = Array.prototype.map.call(document.querySelectorAll('.inh:checked'), function (x) { return x.value; }); send({ op: 'chooseJob', job: a, inherit: inh }); closeModal(); break;
      case 'showOffer': if (G.char.offer) offer(G.char.offer); break;
      case 'unlockNow': send({ op: 'unlockChoice', job: a, now: true }); closeModal(); break;
      case 'respawn': send({ op: 'respawn' }); closeModal(); break;
      case 'teleport': send({ op: 'teleport', to: a }); closePanel(); break;
      case 'openBagForSell': $('modal').className = ''; openPanel('bag'); break;
      case 'sound': O.audio.setOn(!O.audio.isOn()); renderPanel(); break;
      case 'boardReq': send({ op: 'boardReq' }); break;
      case 'elect': send({ op: 'election', do: a }); break;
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
  return { init: init, hud: hud, toast: toast, log: log, openPanel: openPanel, closePanel: closePanel, renderPanel: renderPanel, dialog: dialog, service: service,
    offer: offer, unlock: unlock, dead: dead, modal: modal, closeModal: closeModal, isOpen: function () { return panelOpen || !!$('modal').className; }, cmd: cmd,
    refresh: function () { if (panelOpen && curTab !== 'admin') renderPanel(); } }; // the admin form keeps what is typed while the character updates
})();
