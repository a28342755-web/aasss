// Client game loop: title/character select, local player physics (client-authoritative movement), action input,
// server message handling, world mirror for online play, frame assembly for the renderer and HUD.
var O = globalThis.O || (globalThis.O = {});

O.game = (function () {
  var T = O.DATA.T, U = O.util, R = O.render, UI = O.ui, IN = O.input, SP = O.skillparse;
  var skillById = U.byId(O.DATA.skills), npcById = U.byId(O.DATA.world.npcs);
  var G = { net: null, char: null, sub: null, map: null, me: null, inst: null, mirror: null, nodes: [], reveal: null, cds: {}, registry: null, t: 0,
    offline: true, poses: {}, begun: [], buf: {}, pst: {}, avAnim: {}, avState: {}, envList: [], primers: {}, rhythm: null, gustAt: 0, envAt: 0, envLocal: null, rtJump: 0, settings: loadSettings(), hitstop: 0, lastTarget: null, flyUntil: 0, sendTimer: 0, hazardTimer: 0, lastFrame: 0, running: false };
  G.now = function () { return G.t; };
  G.send = function (m) { if (G.net) G.net.send(m); };
  G.count = function (id) {
    var ch = G.char, n = 0;
    ch.inv.forEach(function (it) {
      var d = O.content.items[it.id];
      if (id.indexOf('byp:') === 0) { if (d && d.byp && !d.rare && (it.grade || 0) >= +id.slice(4)) n += it.n; }
      else if (id.indexOf('rare:') === 0) { if (d && d.rare && (it.grade || 0) >= +id.slice(5)) n += it.n; }
      else if (it.id === id) n += it.n;
    });
    return n;
  };
  G.atStation = function (type) { if (!G.map || !G.me) return false; return G.map.stations.some(function (s) { return s.type === type && Math.abs(s.x - G.me.x) < 4 && Math.abs(s.y - G.me.y) < 3; }); };

  // ---------------- boot / title ----------------
  function boot() {
    R.init(document.getElementById('game'), document.getElementById('text'));
    IN.init(); UI.init(G);
    window.addEventListener('resize', R.resize);
    document.addEventListener('pointerdown', function () { O.audio.unlock(); }, { once: true });
    title();
    requestAnimationFrame(frame);
  }
  function title() {
    G.running = false;
    var site = O.siteServer, saved = session(); // site: this page's own server (Cloudflare build), where everyone meets and an account follows the player to any browser
    var url = '', code = '', q = !site && /[?&]room=([A-Za-z2-9]{5})/.exec(location.search); // an invite link joins straight away; rooms are only for builds without a server of their own
    try { url = localStorage.getItem('orthea.server') || ''; code = localStorage.getItem('orthea.lastRoom') || ''; } catch (e) { /* no storage */ }
    document.getElementById('title').className = 'open';
    document.getElementById('title').innerHTML = '<div class="tbox"><img class="logo" alt="오르테아" src="' + O.UIART.art.logo + '">' +
      (site ? '<div class="login"><div class="line"><input id="aid" maxlength="16" placeholder="아이디" autocomplete="username" value="' + (saved.id || '') + '"></div>' +
        '<div class="line"><input id="apw" type="password" maxlength="64" placeholder="' + (saved.token ? '비밀번호 (이어서 하려면 비워 두세요)' : '비밀번호') + '" autocomplete="current-password"><button class="btn" id="b-pw" aria-label="비밀번호 보기">보기</button></div>' +
        '<div class="line"><button class="btn big" id="b-login">로그인</button><button class="btn" id="b-signup">새 계정 만들기</button></div></div>' : '') +
      '<div class="menu"><button id="b-off">혼자 하기</button>' + (site ? '' : '<button id="b-host">방 만들기</button>') + '</div>' +
      (site ? '' : '<div class="login"><div class="line"><input id="code" maxlength="5" placeholder="친구의 방 코드" value="' + code + '"><button class="btn" id="b-join">방 참가</button></div>' +
        '<div class="line"><input id="srv" placeholder="ws://서버주소:8080" value="' + url + '"><button class="btn" id="b-on">서버 접속</button></div></div>') +
      '<p id="tmsg"></p><p class="hint">' + (site ? '로그인하면 모두 같은 세상에서 만나요.<br>어느 기기에서든 이어서 할 수 있어요.<br>혼자 하기는 이 기기에만 저장돼요.' : '방을 만들면 다섯 글자 코드로 친구를 부를 수 있어요.') + '</p></div>';
    document.getElementById('b-off').onclick = function () { connect(new O.net.Local()); };
    if (site) {
      document.getElementById('b-login').onclick = function () { login(false); };
      document.getElementById('b-signup').onclick = function () { login(true); };
      document.getElementById('apw').onkeydown = function (e) { if (e.key === 'Enter') login(false); };
      document.getElementById('b-pw').onclick = function () { // show the typed password so a phone typo can be checked before logging in
        var i = document.getElementById('apw'), show = i.type === 'password';
        i.type = show ? 'text' : 'password'; this.textContent = show ? '숨기기' : '보기'; this.setAttribute('aria-label', show ? '비밀번호 숨기기' : '비밀번호 보기');
      };
    } else {
      document.getElementById('b-host').onclick = function () { var net = new O.net.Local(); connect(net); net.host(roomState); };
      document.getElementById('b-join').onclick = function () { join(document.getElementById('code').value); };
      document.getElementById('b-on').onclick = function () {
        var u = document.getElementById('srv').value.trim(), net; if (!u) return;
        try { localStorage.setItem('orthea.server', u); } catch (e) { /* no storage */ }
        try { net = new O.net.Remote(u, function (s) { if (G.net === net && (s === 'close' || s === 'error')) note('서버 연결 ' + (s === 'close' ? '종료' : '오류'), 'bad'); }); } catch (e) { return note('주소 형식: ws://서버주소:8080', 'bad'); }
        connect(net);
      };
    }
    if (q && !title.invited) { title.invited = true; join(q[1]); }
    else if (site && saved.token && !title.resumed) { title.resumed = true; account({ op: 'resume', token: saved.token }); } // remembered login, once per page load so 뒤로 still reaches this screen
  }
  // ---- site accounts: the server checks the id and password, then lists that account's characters
  function session() { try { return JSON.parse(localStorage.getItem('orthea.session')) || {}; } catch (e) { return {}; } }
  function login(create) {
    var id = document.getElementById('aid').value.trim(), pw = document.getElementById('apw').value, s = session();
    if (!pw && !create && s.token && id === s.id) return account({ op: 'resume', token: s.token });
    if (!/^[0-9A-Za-z가-힣_]{3,16}$/.test(id)) return note('아이디는 한글·영문·숫자 3~16자예요', 'bad');
    if (pw.length < 4) return note('비밀번호는 4자 이상이에요', 'bad');
    account({ op: 'login', id: id, pw: pw, create: create });
  }
  function account(first) {
    var net;
    try { net = new O.net.Remote(O.siteServer, function (s) { if (G.net === net && (s === 'close' || s === 'error')) note('서버 연결 ' + (s === 'close' ? '종료' : '오류') + '. 다시 로그인해 주세요', 'bad'); }); } catch (e) { return note('서버 연결 오류', 'bad'); }
    first.old = net.key; // this browser's characters from before accounts move into the account
    note(first.create ? '계정 만드는 중…' : '로그인 중…');
    connect(net, first);
  }
  function onAccount(m) {
    try { if (m.ok) localStorage.setItem('orthea.session', JSON.stringify({ id: m.id, token: m.token })); else if (m.drop) localStorage.removeItem('orthea.session'); } catch (e) { /* no storage: log in each visit */ }
    G.account = m.ok ? m.id : null;
    if (m.why) note(m.why, 'bad');
  }
  // connection trouble shows where the player is looking: in the title box while it is open (the HUD is hidden then)
  function note(text, kind) {
    var el = document.getElementById('tmsg');
    if (el && document.getElementById('title').className === 'open') { el.textContent = text; el.className = kind || ''; } else UI.toast(text, kind);
  }
  function join(code) {
    code = code.trim().toUpperCase();
    if (!/^[A-Z2-9]{5}$/.test(code)) return note('방 코드는 영문·숫자 5글자예요', 'bad');
    try { localStorage.setItem('orthea.lastRoom', code); } catch (e) { /* no storage */ }
    note('방 ' + code + ' 찾는 중…');
    var net = new O.net.Room(code, function (s) {
      if (G.net !== net) return; // a room we already left
      if (s === 'missing') note(code + ' 방을 찾지 못했어요. 코드가 맞는지, 방장이 게임을 켜 두었는지 확인해 주세요.', 'bad');
      else if (s === 'close' || s === 'error') note(s === 'close' ? '방 연결이 끊겼어요. 방장이 나갔을 수 있어요.' : '방에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.', 'bad');
    });
    connect(net);
  }
  function roomState(s, why) { // the host's side; the HUD badge shows the code, head count and status
    if (s === 'join') UI.toast('친구가 들어왔다 (' + (G.net.peers + 1) + '명)', 'good');
    else if (s === 'leave') UI.toast('친구가 나갔다', 'info');
    else if (s === 'error') note('방을 열지 못했어요 (' + why + '). 인터넷 연결을 확인해 주세요. 혼자서는 계속할 수 있어요.', 'bad');
  }
  function connect(net, first) {
    if (G.net) G.net.close();
    G.net = net; G.offline = net.offline; G.account = null; G.admin = null;
    G.send(first || { op: 'hello', key: net.key });
    G.awaitChars = true;
  }
  function charSelect(list) {
    var P = O.sprites.PEOPLE, neu = { skin: 0, hair: 0, color: Math.floor(Math.random() * 8) }, el = document.getElementById('title'), h = '<div class="tbox wide">';
    function swatches(k, name) { return '<div class="line"><span>' + name + '</span>' + P[k].map(function (c, i) { return '<button class="sw' + (i ? '' : ' on') + '" data-k="' + k + '" data-i="' + i + '" style="--c:' + c + '" aria-label="' + name + ' ' + (i + 1) + '"></button>'; }).join('') + '</div>'; }
    function figure() { return UI.stand(UI.look(neu), 2); }
    if (G.net && G.net.code) h += '<p class="gold">방 코드는 <b>' + G.net.code + '</b>예요. 친구에게 알려 주면 바로 들어와요.</p>';
    if (list.length) h += '<div class="heroes">' + list.map(function (c) {
      return '<div class="pick">' + UI.stand(UI.look(c.look, c.jid, c.equip), 2, UI.idle(c.jid)) + '<div class="ttl">' + UI.esc(c.name) + '</div><div>Lv ' + c.level + ' ' + c.job + '</div><div class="dim">' + c.sub + '</div>' +
        '<button class="btn big" data-join="' + c.id + '">시작</button><button class="btn warn tiny del" data-del="' + c.id + '" aria-label="' + UI.esc(c.name) + ' 삭제">삭제</button></div>'; }).join('') + '</div>';
    h += '<div class="new"><div id="cfig">' + figure() + '</div><div><h3>새 모험가</h3><div class="line"><input id="cname" maxlength="12" placeholder="이름" aria-label="이름"></div>' + swatches('skin', '피부') + swatches('hair', '머리') +
      '<button class="btn big" id="b-new">만들기</button></div></div><p id="tmsg"></p><div class="foot"><button class="btn" id="b-back">처음 화면으로</button>' + (G.account ? '<button class="btn" id="b-logout">' + UI.esc(G.account) + ' 로그아웃</button>' : '') + '</div></div>';
    el.innerHTML = h; el.className = 'open';
    Array.prototype.forEach.call(el.querySelectorAll('[data-join]'), function (b) { b.onclick = function () { G.send({ op: 'join', id: b.getAttribute('data-join') }); }; });
    Array.prototype.forEach.call(el.querySelectorAll('[data-del]'), function (b) { b.onclick = function () { if (confirm('삭제할까요?')) G.send({ op: 'deleteChar', id: b.getAttribute('data-del') }); }; });
    Array.prototype.forEach.call(el.querySelectorAll('.sw'), function (b) {
      b.onclick = function () { b.parentNode.querySelector('.on').classList.remove('on'); b.classList.add('on'); neu[b.getAttribute('data-k')] = +b.getAttribute('data-i'); document.getElementById('cfig').innerHTML = figure(); };
    });
    document.getElementById('b-new').onclick = function () { G.send({ op: 'create', name: document.getElementById('cname').value.trim() || '모험가', look: neu }); };
    document.getElementById('b-back').onclick = G.toTitle; // also closes the room or connection
    if (G.account) document.getElementById('b-logout').onclick = function () { G.send({ op: 'logout' }); onAccount({ drop: true }); G.toTitle(); };
  }
  G.toTitle = function () { UI.closePanel(); UI.closeModal(); if (G.net) G.net.close(); G.net = null; G.char = null; title(); };
  // invite: a one-tap link where the game has a public https address, otherwise just the code
  G.shareRoom = function () {
    var code = G.net && G.net.code; if (!code) return;
    var link = location.protocol === 'https:' ? location.origin + location.pathname + '?room=' + code : '', text = '오르테아 같이 하자! 방 코드 ' + code + (link ? ' ' + link : '');
    function manual() { prompt('복사해서 친구에게 보내세요', text); }
    if (navigator.share) return navigator.share({ text: text }).catch(function () { /* share sheet closed */ });
    try { navigator.clipboard.writeText(text).then(function () { UI.toast('초대 문구를 복사했다: ' + text, 'good'); }, manual); } catch (e) { manual(); }
  };

  // ---------------- messages ----------------
  function handle(m) {
    switch (m.t) {
      case 'chars': if (G.awaitChars || !G.running) charSelect(m.list); break;
      case 'account': onAccount(m); break;
      case 'admin': var ad = G.admin || {}, af = ad.form || {}; if (m.info) af.admchar = m.info.id; // the server answers with this character (the first one at the start)
        G.admin = { chars: m.chars || ad.chars, info: m.chars ? m.info : ad.info, msg: m.msg, why: m.why, form: af };
        if (!ad.go) UI.openPanel('admin'); else if (m.why) UI.toast(m.why, 'bad'); break; // a map-tab trip: the move itself is the answer, only a refusal needs words
      case 'welcome': G.party = G.who = null; G.mates = {}; UI.ask(null); G.char = m.char; G.registry = m.registry; G.awaitChars = false; G.running = true; document.getElementById('title').className = ''; UI.toast(G.net.code ? G.net.code + ' 방을 열었다. 오른쪽 위를 눌러 친구를 부르자.' : G.offline ? '혼자 하는 월드에 들어왔다.' : '온라인 월드에 들어왔다.', 'good'); break;
      case 'char': var off = G.char && G.char.offer; G.char = m.char; if (!off && m.char.offer && !UI.isOpen()) UI.offer(m.char.offer); UI.refresh(); break;
      case 'map': enterMap(m); break;
      case 'nodes': G.nodes = m.list; break;
      case 'evt': m.list.forEach(onEvent); break;
      case 'snap': G.mirror = m.snap; if (m.snap.nodes) G.nodes = m.snap.nodes; if (m.me && G.me) { G.meStats = m.me; } break;
      case 'msg': if (O.pfx && m.kind === 'level') O.pfx.news('level'); if (!m.quiet) UI.toast(m.text, m.kind); break;
      case 'exp': if (G.me) R.text(G.me.x, G.me.y - 2.2, '+' + U.fmt(m.v) + ' EXP' + (m.part != null ? ', 기여 ' + m.part + '%' : ''), '#c0ffa0', 9, 1.2); break;
      case 'rep': UI.log((m.delta > 0 ? '+' : '') + m.delta + ' ' + m.name + ' 평판 (' + (m.why || '') + ')', m.delta > 0 ? 'good' : 'bad'); break;
      case 'loot': O.audio.play('coin'); UI.log(m.or ? '+' + m.or + ' 오르' : (m.who ? m.who + '의 몫: ' : '획득: ') + (O.content.items[m.item] || { name: m.item }).name + (m.n > 1 ? ' ×' + m.n : ''), 'info'); break;
      case 'dlg': UI.dialog(m); break;
      case 'ui': UI.service(m); break;
      case 'offer': UI.offer(m.offer); O.audio.play('rare'); break;
      case 'unlock': UI.unlock(m.job); if (O.pfx) O.pfx.news('unlock'); O.audio.play('rare'); break;
      case 'dead': UI.dead(m); break;
      case 'cast': G.cds[m.id] = G.t + (m.cd || 0); break;
      case 'craftres': G.poses.skill = { work: 'hammer', t0: G.t, cast: 0.15, rec: 0.75, until: G.t + 0.9 }; O.audio.play(m.res === 'great' ? 'rare' : m.res === 'fail' ? 'hurt' : 'coin'); if (document.getElementById('modal').className.indexOf('open') >= 0) setTimeout(function () { UI.service({ kind: 'craft', station: G.atStation('forge') ? 'forge' : 'workbench' }); }, 60); break;
      case 'tp': if (G.me) { G.me.x = m.x; G.me.y = m.y; G.me.vx = G.me.vy = 0; } break;
      case 'power': if (m.p === 'sky') { G.flyUntil = G.t + m.dur; G.softUntil = G.flyUntil + 1; } if (m.p === 'lift' && G.me) { G.liftUntil = G.t + m.dur; G.softUntil = G.liftUntil + 0.6; if (G.me.onGround) { G.me.vy = -O.physics.JUMP_V * 0.6; G.me.onGround = false; } } if (m.p === 'updraft' && G.me) { G.me.vy = -15; G.me.onGround = false; G.flyUntil = G.t + 1.2; } if (m.p === 'ghost') G.ghostUntil = G.t + m.sec; break;
      case 'reveal': G.reveal = m.list; if (m.pipes) G.pipesUntil = G.t + m.pipes; setTimeout(function () { G.reveal = null; }, 15000); break;
      case 'toil': G.poses.skill = { work: m.k === 'dig' ? 'dig' : O.DATA.prisons[G.sub].toil, t0: G.t, cast: 0.2, rec: 0.6, until: G.t + 0.8 }; O.audio.play('chip'); break;
      case 'invite': UI.ask(m); break;
      case 'party': G.party = m.list && m; G.mates = {}; (m.list || []).forEach(function (p) { G.mates[p.id] = 1; }); UI.refresh(); break;
      case 'who': G.who = m.list; UI.refresh(); break;
      case 'chat': UI.log('[' + (m.ch === 'world' ? '월드' : '맵') + '] ' + m.from + ': ' + m.text, 'chat'); break;
    }
  }
  function enterMap(m) {
    G.sub = m.sub; G.map = O.mapgen.build(m.sub); R.setMap(G.map);
    G.me = { x: m.x, y: m.y, w: T.frames.hurtbox[0], h: T.frames.hurtbox[1], vx: 0, vy: 0, facing: 1, onGround: false, kbTime: 0, dashTime: 0, stunUntil: 0, fallStartY: null };
    G.inst = G.net.instance(m.sub); G.mirror = m.snap; G.nodes = (m.snap && m.snap.nodes) || []; G.envAt = 0; G.envLocal = null; G.avState = {}; G.avAnim = {}; G.met = {}; G.begun = []; G.atkAt = G.castEnd = G.cancelOkAt = 0;
    if (!G.inst) { G.padAt = 0; O.apeiron.pads(G.map, null); if (G.map.jail) O.gaol.doors(G.map, m.snap && m.snap.ja && m.snap.ja.o); }
    G.ja = G.jl = null; G.ghostUntil = G.pipesUntil = 0; G.doorsAt = '';
    if (m.clock) G.clock = m.clock;
    if (G.cardSub !== G.map.sub.id) { G.cardSub = G.map.sub.id; areaCard(G.map.sub.name, O.DATA.world.regions.find(function (r) { return r.id === G.map.sub.region; }).name); }
  }
  function myAv() { return G.inst ? G.inst.avatars[G.char.id] : null; }
  // entering a new area: its name fades in large over the scene, with the region beneath an ornament line
  function areaCard(title, sub) {
    var el = document.getElementById('areacard');
    if (!el) { el = document.createElement('div'); el.id = 'areacard'; el.setAttribute('aria-live', 'polite'); el.innerHTML = '<div class="t"></div><div class="l"></div><div class="s"></div>'; document.body.insertBefore(el, document.getElementById('panel')); }
    el.querySelector('.t').textContent = title; el.querySelector('.s').textContent = sub;
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show'); // restart the fade
  }
  function loadSettings() { var s = { partyFx: 100, shake: true }; try { Object.assign(s, JSON.parse(localStorage.getItem('orthea.settings') || '{}')); } catch (e) { /* private mode: defaults */ } return s; }
  function saveSettings() { try { localStorage.setItem('orthea.settings', JSON.stringify(G.settings)); } catch (e) { /* not persisted */ } }
  // Online, the player's own swing or cast begins at the key press, not a round trip later when the server says so. Its word then only
  // corrects the length (confirmed); a move it refused never gets that word and simply ends.
  function begin(e) {
    if (G.inst || ['기절', '빙결', '수면', '공포'].some(function (k) { return G.pst[k] > G.t; })) return;
    e.id = G.char.id; e.own = 1; onEvent(e); G.begun.push({ k: e.skill || e.t, at: G.t });
  }
  function confirmed(e) {
    var k = e.skill || e.t, i = G.begun.findIndex(function (b) { return b.k === k; }), at = i < 0 ? 0 : G.begun[i].at, P = G.poses; if (i < 0) return false;
    G.begun.splice(0, i + 1);
    if (G.begun.length) return true; // the next one is already under way
    if (e.t === 'swing') { P.attack = P.attackAt + Math.max(0.2, e.dur); G.atkAt = at + atkHold(e); G.cancelOkAt = G.t + cutAt(e); }
    else if (P.skill && P.skill.skill === k) { P.skill.cast = e.dur; P.skill.until = P.skill.t0 + e.dur + P.skill.rec; P.cast = P.skill.t0 + Math.max(0.25, e.dur); G.castEnd = G.t + castHold(e); }
    return true;
  }
  // how long the server refuses the next move, as in shared/sim/instance.js: an attack after an attack, a dodge or skill after an attack, anything after a cast
  function atkHold(e) { return e.dur * ((T.weapons[e.w] || {}).cancelAt ? 0.75 : 0.9); }
  function cutAt(e) { return Math.max(0.2, e.dur || 0.5) * (0.45 + 0.55 * (e.cf || 0.5)); }
  function castHold(e) { return e.dur + (SP.get(skillById[e.skill]).recovery || 0) * 0.5; }
  function onEvent(e) {
    var meId = G.char && G.char.id;
    if (!e.own && e.id === meId && (e.t === 'swing' || e.t === 'cast') && confirmed(e)) return;
    if (O.pfx) O.pfx.event(e);
    switch (e.t) {
      case 'dmg': R.text(e.x + (Math.random() - 0.5) * 0.6, e.y, U.fmt(e.v), e.dot ? '#c080ff' : e.crit ? '#ffd040' : e.by === meId ? '#ffffff' : '#c8c8c8', e.crit ? 13 : 10);
        R.hit(e.id, e.crit);
        if (e.by === meId) { G.lastTarget = e.id; G.hitstop = Math.max(G.hitstop, e.hitstop || 0); O.audio.play(e.crit ? 'crit' : 'hit'); if (e.crit) { R.shake(1.5, 0.12); R.punch(0.025, 0.4, 0.08); }
          if (G.riposteHit && !e.dot) { G.riposteHit = false; R.ink(); } } break; // timing is rewarded: the riposte lands on an impact frame
      case 'heal': R.text(e.x, e.y, '+' + U.fmt(e.v), '#70ff90', 10); break;
      case 'hurt':
        if (e.id === meId && G.me) {
          R.text(e.x, e.y, e.just ? '완벽한 가드!' : e.guard ? '가드 ' + U.fmt(e.v) : '-' + U.fmt(e.v), e.just ? '#80d0ff' : e.guard ? '#a0c0ff' : '#ff5050', e.just ? 12 : 11);
          if (e.kb) O.physics.knock(G.me, e.dir, e.kb);
          if (e.just) G.counterUntil = G.t + 0.6; // the next swing becomes a riposte
          var front = e.dir === -G.me.facing; // knocked away from a foe it faces
          if (!e.guard) G.hitstop = Math.max(G.hitstop, e.kb ? 0.07 : 0.04); // the blow you take lands harder than the ones you deal
          G.poses.react = e.just ? { anim: 'guard_parry', t0: G.t, dur: 0.3 } : e.guard ? { anim: 'guard_hit', t0: G.t, dur: T.frames.guard.stun }
            : e.kb ? { anim: front ? 'knockback' : 'hurt_back', t0: G.t, dur: (G.me.kbTime || 0) + T.frames.kbExtra } : { anim: front ? 'hurt' : 'hurt_back', t0: G.t, dur: T.frames.hitstun };
          if (e.just) { R.burst(e.x + G.me.facing * 0.5, e.y + 0.6, '#bfe8ff', 10, 5, 0); R.ink(); }
          G.me.stunUntil = Math.max(G.me.stunUntil, G.t + (e.stun || 0));
          G.me.flashUntil = G.t + 0.4;
          R.shake(e.just ? 1 : e.guard ? 1.5 : 2.5, 0.18);
          O.audio.play(e.just || e.guard ? 'guard' : 'hurt');
        } else { R.text(e.x, e.y, '-' + U.fmt(e.v), '#ff8080', 9); R.hit(e.id); var sj = G.avState[e.id]; if (e.just && sj) sj.counterUntil = G.t + 0.6;
          var rd = e.just ? 0.3 : e.guard ? T.frames.guard.stun : e.kb ? 0.35 : T.frames.hitstun; G.avAnim[e.id] = { anim: e.just ? 'guard_parry' : e.guard ? 'guard_hit' : e.kb ? 'knockback' : 'hurt', t0: G.t, until: G.t + rd, dur: rd }; }
        break;
      case 'died': R.kill(e.id); break; // a guard: people lie where they fell
      case 'kill': { var km = findMon(e.id); R.kill(e.id); R.burst(e.x, e.y - 0.6, '#ffe0a0', 8, 5); if (km && (km.boss || km.b)) { R.shake(4, 0.35); R.punch(0.05, 0.8, 0.25); R.ink(); G.hitstop = Math.max(G.hitstop, 0.25); } O.audio.play('kill'); break; }
      case 'combo': R.text(e.x, e.y - 0.6, e.name + '! ' + e.eng.toUpperCase() + ' ' + U.fmt(e.dmg), e.color, 16, 1.6); R.ring(e.x, e.y + 0.4, 4, e.color); R.shake(3, 0.25); R.punch(0.04, 0.7, 0.15); if (e.by === meId) { G.hitstop = Math.max(G.hitstop, e.hitstop || 0.075); R.ink(); } O.audio.play('combo'); break;
      case 'primer': var mon = findMon(e.id); if (mon) R.text(mon.x, mon.y - mon.h - 0.4, e.k, R.PRIMER_COL[e.k] || '#fff', 9, 1); G.primers[e.id] = { k: e.k, t0: G.t, win: e.win || 6 }; break;
      case 'rhythm': if (e.ids.indexOf(meId) >= 0) { G.rhythm = { t0: G.t, period: e.period, until: G.t + e.dur }; UI.toast('고리가 닫히는 순간 콤보를 터뜨리면 공명한다!', 'good'); } break;
      case 'fx':
        R.fxAlpha = e.id && e.id !== meId && /^(aoe|zone|slash|power)$/.test(e.k) ? G.settings.partyFx / 100 : 1;
        if (e.k === 'wipe') { R.shake(5, 0.45); document.body.classList.add('flash'); setTimeout(function () { document.body.classList.remove('flash'); }, 200); }
        if (/^(aoe|zone|slash|slam|pop|wipe)$/.test(e.k) && O.skillfx.event(e, R.fxAlpha, weaponOf(e.id))) { if (e.k === 'slam') R.shake(3, 0.25); } // pixel-art skill effects
        else if (e.k === 'aoe' || e.k === 'zone') R.ring(e.x, e.y, e.r, R.EL_COL[e.el] || '#ffe0a0');
        else if (e.k === 'slash') R.slash(e.x, e.y, e.dir, Math.min(6, e.r || 2), R.EL_COL[e.el] || '#ffffff');
        else if (e.k === 'slam') { R.ring(e.x, e.y, e.r, '#ff6040'); R.dust(e.x, e.y, 10); R.shake(3, 0.25); }
        else if (e.k === 'wipe') R.ring(e.x, e.y, 12, '#ff2020');
        else if (e.k === 'pet') R.petHit(e);
        else if (e.k === 'hatch' || e.k === 'evolve') { O.skillfx.grow(e); R.shake(3, 0.4); R.ink(); if (e.id === meId) { areaCard(O.dragon.STAGE[e.n || 1].name, e.n ? '에테르온이 자랐다' : '유일 직업 드래곤 테이머'); O.audio.play('rare'); } }
        else if (e.k === 'resist') R.text(e.x, e.y, 'RESIST', '#c0c0c0', 9);
        else if (e.k === 'miss') R.text(e.x, e.y, 'MISS', '#e0e0e0', 9);
        else if (e.k === 'dodge') { if (e.id === meId) { R.text(e.x, e.y, '회피!', '#ffffff', 10); O.audio.play('dodge'); } }
        else if (e.k === 'groggy') { R.text(e.x, e.y, 'GROGGY!', '#ffb030', 13, 1.4); R.ink(); }
        else if (e.k === 'whistle') { R.ring(e.x, e.y, 5, '#ffe9a0'); O.audio.play('whistle'); }
        else if (e.k === 'splat') { R.text(e.x, e.y, '벽 충돌!', '#ffd0a0', 11); R.burst(e.x, e.y, '#e0c0a0', 10, 4); }
        else if (e.k === 'power') { R.ring(e.x, e.y, 10, '#ffe080'); R.ring(e.x, e.y, 6, '#ffffff'); }
        else if (e.k === 'vphase') { R.ring(e.x, e.y, 14, '#d644e2'); R.shake(4, 0.5); R.punch(0.04, 0.8, 0.2); if (e.n) { areaCard(UI.PHASE[e.n][0], UI.PHASE[e.n][1]); O.audio.play('kill'); } }
        else if (e.k === 'vbar') { R.ring(e.x, e.y, 9, '#ff70f0'); R.shake(3, 0.3); UI.toast('절대 무적 결계! 10초 안에 균열 반전 콤보로 깨뜨려라. 못 깨면 전멸기가 온다!', 'bad'); }
        else if (e.k === 'vbreak') { R.text(e.x, e.y, '결계 파괴!', '#ff70f0', 14, 1.6); R.burst(e.x, e.y, '#ff70f0', 26, 9); R.ring(e.x, e.y, 9, '#ffbcf8'); R.shake(4, 0.35); R.ink(); }
        else if (e.txt) R.text(e.x, e.y, e.txt, e.k === 'mark' ? '#ffe9a0' : '#ffd040', e.k === 'hwatu' ? 13 : 10, 1.6);
        else R.burst(e.x, e.y - 0.5, '#ffffff', 8, 3);
        R.fxAlpha = 1;
        break;
      case 'tele': R.tele(e.id, e.dur); if (e.k === 'wipe') UI.toast(e.p === 3 ? '창세 말소! 구르거나 막아라!' : '치명적인 공격이 온다! 구르거나 막아라!', 'bad'); else if (e.k === 'fault') UI.toast('바닥이 공허로 무너진다! 공중 발판으로 올라가라!', 'bad'); else if (e.k === 'gaze') UI.toast('아페이론이 노려본다. 곧 돌진해 온다!', 'bad'); break;
      case 'cast': { // the skill's own motion: cast phases over the sim's cast time, release + recovery after it
        var sc = { skill: e.skill, t0: G.t, cast: e.dur || 0, rec: recOf(e.skill) }; sc.until = G.t + sc.cast + sc.rec;
        if (e.id === meId) { G.poses.cast = G.t + Math.max(0.25, e.dur || 0.25); G.poses.skill = sc; G.castEnd = G.t + castHold(e) + 0.06; } else G.avAnim[e.id] = sc; // 0.06: the server counts in steps of 50 ms
        R.act(e.id, e.skill, e.dur || 0);
        var ca = e.id === meId ? G.me : avRaw(e.id); // charge-up, magic circle and release effects
        if (ca) O.skillfx.cast({ id: e.id, skill: e.skill, dur: e.dur || 0, weapon: weaponOf(e.id), mine: e.id === meId, al: e.id === meId ? 1 : G.settings.partyFx / 100, x: ca.x, y: ca.y, dir: ca.facing || ca.f || 1 });
        break;
      }
      case 'dodge': if (e.id !== meId) G.avAnim[e.id] = { anim: O.rig.dodgeAnim(famOf(e.id)), t0: G.t, until: G.t + 0.4, dur: 0.4 }; break;
      case 'swing': { // the whole weapon period: windup 25 %, strike 20 %, recovery 55 % (v2.64)
        var sd = Math.max(0.2, e.dur || 0.5);
        if (e.id === meId) { G.poses.attack = G.t + sd; G.poses.attackAt = G.t; G.atkN = (G.atkN || 0) + 1; G.cancelOkAt = G.t + cutAt(e); G.atkAt = G.t + atkHold(e); G.atkCounter = G.riposteHit = G.t < (G.counterUntil || 0); G.counterUntil = 0; }
        else { var so = G.avState[e.id] || (G.avState[e.id] = { px: 0, py: 0, walkT: 0, deadAt: 0, seed: (U.hash(e.id) % 100) / 37 }), oj = jobOf(e.id); so.n = (so.n || 0) + 1;
          G.avAnim[e.id] = { anim: O.rig.attackAnim(e.w, oj.family, so.n, oj.tier, G.t < (so.counterUntil || 0)), t0: G.t, until: G.t + sd, dur: sd }; so.counterUntil = 0; }
        break;
      }
      case 'pstatus': if (e.id === meId) { UI.toast(e.k + '에 걸렸다.', 'bad'); G.pst[e.k] = G.t + (e.dur || 1); } break;
    }
  }
  function findMon(id) { var list = G.inst ? G.inst.monsters : (G.mirror ? G.mirror.mons : []); return list.find(function (m) { return m.id === id; }); }

  // ---------------- actions ----------------
  G.useSkill = function (id) {
    if (!id || !G.me) return;
    var s = skillById[id], fx = SP.get(s);
    if ((G.cds[id] || 0) > G.t) return;
    var av = myAv() || G.meStats;
    if (av && (av.end < fx.cost.END * (G.char.sheet.endCostMul || 1) || av.mp < fx.cost.MP * (G.char.sheet.mpCostMul || 1))) { UI.toast(av.end < fx.cost.END ? '지구력이 모자라다.' : 'MP가 모자라다.', 'bad'); return; }
    var startX = G.me.x, why = O.breakout.barred(G.char, G.map.sub, s); if (why) return UI.toast(why, 'bad');
    // client owns movement: dashes / back-steps / blinks move the local body, server checks hits along the path
    if (fx.dash && !fx.projectile) {
      var dir = fx.back ? -G.me.facing : G.me.facing, dist = Math.min(12, fx.dash);
      if (fx.teleport) blink(dir * dist); else { G.me.dashTime = Math.min(0.35, dist / 18); G.me.dashVx = dir * dist / G.me.dashTime; }
    } else if (fx.teleport && !fx.S) blink(G.me.facing * 5);
    G.send({ op: 'act', a: { type: 'skill', id: id, startX: startX } });
    if (!fx.cost.rage && !fx.cost.ki && !fx.cost.Or && !fx.cost.HPpct) begin({ t: 'cast', skill: id, dur: fx.cast * (G.char.sheet.castMul || 1) }); // those it cannot check here
    G.cds[id] = G.t + fx.cd * 0.98;
  };
  function blink(dx) {
    var tx = G.me.x + dx, step = dx > 0 ? 0.25 : -0.25, x = G.me.x;
    while (Math.abs(tx - x) > 0.3) { var nx = x + step; if (G.map.get(Math.floor(nx), Math.floor(G.me.y - 0.5)) === O.mapgen.SOLID) break; x = nx; }
    if (O.pfx && O.pfx.on()) O.pfx.blink(G.me.x, x, G.me.y); else R.burst(x, G.me.y - 0.8, '#c0a0ff', 10, 3, 0);
    G.me.x = x;
  }
  G.quickPotion = function () {
    var idx = G.char.inv.findIndex(function (it) { return /con_potion_hp/.test(it.id); });
    if (idx < 0) return UI.toast('회복 포션이 없다.', 'bad');
    G.send({ op: 'use', idx: idx });
  };
  function around() { return G.map.jail ? O.gaolfx.nodes(G.nodes || [], G.ja, G.pipesUntil > G.t) : G.nodes || []; } // what there is to use and to see here
  function interact() {
    var me = G.me, best = null, bd = 2.6;
    G.map.portals.forEach(function (p, i) { if (p.secret && !(G.char.secretOk || [])[i]) return; var d = Math.abs(p.x - me.x) + Math.abs(p.y - me.y) * 0.5; if (d < bd) { bd = d; best = { k: 'portal', i: i }; } });
    G.map.npcs.forEach(function (n) { var d = Math.abs(n.x - me.x) + Math.abs(n.y - me.y) * 0.5; if (d < bd) { bd = d; best = { k: 'npc', id: n.id }; } });
    G.map.stations.forEach(function (s) { var d = Math.abs(s.x - me.x) + Math.abs(s.y - me.y) * 0.5; if (d < bd) { bd = d; best = { k: 'station', id: s.type }; } });
    around().forEach(function (n) { var d = Math.abs(n.x - me.x) + Math.abs(n.y - me.y) * 0.5; if (d < bd) { bd = d; best = { k: n.type === 'corpse' ? 'corpse' : 'node', id: n.id }; } });
    // online: wanted (Stage -3) players can be arrested, Stage -2 players offered mediation
    if (!G.offline && G.mirror) G.mirror.avs.forEach(function (a) {
      if (a.id === G.char.id || a.cp || !(a.ws <= -2)) return;
      var d = Math.abs(a.x - me.x) + Math.abs(a.y - me.y) * 0.5;
      if (d < bd) { bd = d; best = { k: 'player', id: a.id, name: a.n, op: a.ws <= -3 && G.char.job !== 'counselor' ? 'arrest' : 'mediate' }; }
    });
    return best;
  }
  function nearLabel() {
    var b = interact(); if (!b) return null;
    if (b.k === 'portal') return '[F] ' + G.map.portals[b.i].label;
    if (b.k === 'npc') return '[F] 대화: ' + npcById[b.id].name;
    if (b.k === 'player') return '[F] ' + (b.op === 'arrest' ? '포박 (현상수배범): ' : '속죄 중재: ') + b.name;
    if (b.k === 'station') return '[F] ' + ({ inn: '여관', shop: '잡화점', bank: '은행', board: '공공 의뢰', altar: '전향 의식', workbench: '작업대', forge: '대장간', auction: '경매장', house: '하우징', campfire: '야영 모닥불' }[b.id] || b.id);
    var n = G.nodes.find(function (x) { return x.id === b.id; });
    return n ? '[F] ' + (n.type === 'corpse' ? '갈무리' : n.label) : null;
  }
  function doInteract() {
    var b = interact(); if (!b) return;
    if (b.k === 'portal') G.send({ op: 'portal', idx: b.i });
    else if (b.k === 'player') G.send({ op: b.op, target: b.id });
    else { G.send({ op: 'interact', kind: b.k, id: b.id }); var nd = b.k === 'node' && (G.nodes || []).find(function (n) { return n.id === b.id; }); if (nd && nd.type !== 'gaolwork') G.poses.skill = { work: O.motion.forNode(nd.type), t0: G.t, cast: 0.2, rec: 0.6, until: G.t + 0.8 }; }
  }
  G.canDetonate = function (s) {
    var list = G.inst ? G.inst.monsters : (G.mirror ? G.mirror.mons : []);
    var me = G.me, mon = null, bd = 9;
    list.forEach(function (m) { if (m.dead || m.d) return; var d = Math.abs(m.x - me.x); if (d < bd) { bd = d; mon = m; } });
    if (!mon) return false;
    var prim = mon.primer ? Object.keys(mon.primer) : (mon.pr || []); if (!prim.length) return false;
    var attrs = O.combat.detAttrs(s.name + ' ' + s.desc + ' ' + s.detail);
    return T.combos.some(function (c) { return c.primer.some(function (p) { return prim.indexOf(p) >= 0; }) && (s.detonator.indexOf(c.name) >= 0 || c.det.some(function (d) { return attrs[d]; })); });
  };
  G.exportSave = function () {
    var data = localStorage.getItem(O.net.KEY) || '';
    var blob = new Blob([data], { type: 'application/json' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'orthea-save.json'; a.click();
  };
  G.importSave = function () {
    var i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json';
    i.onchange = function () { var f = i.files[0]; if (!f) return; var r = new FileReader(); r.onload = function () { try { JSON.parse(r.result); localStorage.setItem(O.net.KEY, r.result); UI.toast('기록을 가져왔다. 처음 화면으로 돌아간다.', 'good'); G.toTitle(); } catch (e) { UI.toast('오르테아 기록 파일이 아니다.', 'bad'); } }; r.readAsText(f); };
    i.click();
  };

  // ---------------- frame ----------------
  function frame(ts) {
    var dt = Math.min(0.05, (ts - (G.lastFrame || ts)) / 1000 || 0.016); G.lastFrame = ts;
    requestAnimationFrame(frame);
    if (!G.net) { R.title(ts / 1000); return; }
    G.net.poll().forEach(handle);
    if (!G.running || !G.map || !G.me) { G.net.tick(dt); R.title(ts / 1000); return; }
    G.t += dt;
    var simDt = dt;
    if (G.hitstop > 0) { G.hitstop -= dt; simDt = dt * 0.15; if (G.poses.attack > G.t) { var sw = G.poses.attack - G.poses.attackAt; G.poses.attackAt = Math.min(G.poses.attackAt + dt - simDt, G.t - sw * 0.27); G.poses.attack = G.poses.attackAt + sw; } } // the pose holds with the hit, at contact
    if (G.begun.length && G.t - G.begun[0].at > 1.5) delete G.cds[G.begun.shift().k]; // the server took no notice: that skill was not spent
    var p = IN.take(), st = IN.state, me = G.me, av = myAv();
    var sheet = G.char.sheet;
    var uiOpen = UI.isOpen();
    if (p.menu) { if (uiOpen) { UI.closeModal(); UI.closePanel(); } else UI.openPanel('char'); }
    if (!uiOpen) {
      if (p.bag) UI.openPanel('bag'); if (p.map) UI.openPanel('map'); if (p.char) UI.openPanel('char'); if (p.skills) UI.openPanel('skills');
      var dead = av ? av.dead : (G.meStats && G.meStats.dead);
      var stunned = me.stunUntil > G.t || (av && (av.status['기절'] || av.status['빙결'] || av.status['수면']));
      if (!dead && !stunned) {
        // what is pressed too early waits for its moment (0.25 s for an attack, 0.4 s for the rest) instead of being refused:
        // an attack for the end of the last one, dodge / skills for an attack's cancel point (v2.64), a skill for the end of a cast
        var skills = G.char.skillsActive || [];
        var clk = av ? G.inst.time : G.t, castEnd = (av ? av.castUntil : G.castEnd) || 0; // offline the sim here knows best (it stands still while a hit holds)
        if (p.attack) G.buf.attack = G.t + 0.25;
        if (G.buf.attack > G.t && !G.buf.skill && clk >= Math.max((av ? av.atkReadyAt : G.atkAt) || 0, castEnd)) {
          G.buf.attack = 0; G.send({ op: 'act', a: { type: 'attack' } });
          begin({ t: 'swing', dur: sheet.hitTime * (1 - Math.min(0.5, sheet.atkSpd || 0)), w: sheet.wtype, cf: (T.weapons[sheet.wtype] || {}).cancelAt });
        }
        if (p.dodge) G.buf.dodge = G.t + 0.4;
        ['s1', 's2', 's3', 's4', 's5', 's6'].forEach(function (k, i) { if (p[k] && skills[i]) G.buf.skill = { id: skills[i], until: G.t + 0.4 }; });
        if (clk >= ((av ? av.cancelOkAt : G.cancelOkAt) || 0)) {
          if (G.buf.dodge > G.t && G.t >= (G.dodgeCdUntil || 0)) { // the server refuses a dodge inside its cooldown without spending END, so the local dash must wait too (else it is free and endless)
            if ((av ? av.end : G.meStats ? G.meStats.end : 0) >= T.frames.dodge.end * (sheet.endCostMul || 1)) { G.dodgeCdUntil = G.t + T.frames.dodge.cd; me.dashTime = 0.26; me.dashVx = me.facing * T.frames.dodge.dist / 0.26; me.dodgeUntil = G.t + 0.28; if (me.onGround) R.dust(me.x, me.y, 6); }
            G.send({ op: 'act', a: { type: 'dodge' } });
          }
          G.buf.dodge = 0;
          if (G.buf.skill && clk >= castEnd) { if (G.buf.skill.until > G.t) G.useSkill(G.buf.skill.id); G.buf.skill = null; }
        }
        if (p.interact) doInteract();
        if (p.potion) G.quickPotion();
        if (p.power) G.send({ op: 'guardian' });
        if (p.oo) G.send({ op: 'ooPower' });
      }
      if (p.yes) UI.answer(true);
      if (p.chat) { var txt = prompt('채팅'); if (txt) G.send({ op: 'chat', text: txt, ch: txt.indexOf('/w ') === 0 ? 'world' : 'map' }); }
    }
    // local physics
    // offline the in-page instance computes envFx; online it is derived locally from the same shared rules (once a second)
    if (G.t > G.envAt) {
      G.envAt = G.t + 1; var ck = O.time.now();
      if (!G.inst) { var el = O.env.active(G.map.sub, ck); if (G.mirror && G.mirror.vo && G.mirror.vo.env) el = el.concat(O.apeiron.envEntry(G.mirror.vo.env)); G.envLocal = el.length ? O.env.effects(el, G.meStats && G.meStats.rs || sheet.resist || {}) : null; }
      G.rtJump = O.regionTime.avatar(G.map.sub, ck, G.char.job).jump / 100; // 아에리온 순풍기
    }
    var env = av && av.envFx ? av.envFx : G.envLocal;
    // storm gusts (XIV 강풍 L1 2 m / L2 3 m) shove the player every few seconds
    if (env && env.gust > 0 && G.t > G.gustAt && !me.onLadder) { G.gustAt = G.t + 4 + Math.random() * 3; O.physics.knock(me, Math.sin(G.t * 0.37) > 0 ? 1 : -1, env.gust, 0.4); R.text(me.x, me.y - 2.2, '강풍!', '#c0e0ff', 9); }
    var casting = (G.poses.cast || 0) > G.t, bound = (G.pst['속박'] || 0) > G.t || G.map.jail && (G.pst['기절'] || 0) > G.t, still = uiOpen || bound; // bound: hand and foot
    if (p.jump) G.buf.jump = G.t + 0.1; // a jump pressed just before touching down still counts
    var input = { left: st.left && !still, right: st.right && !still, up: st.up && !still, down: st.down && !still, jump: (G.buf.jump || 0) > G.t && !still, jumpHeld: st.jumpHeld && !bound,
      move: (sheet.moveSpd || 1) * (1 + (av ? O.sim.haste(av, G.inst.time) : G.meStats && G.meStats.ms || 0)) * (1 + (env ? env.move : 0)) * (me.onGround ? 1 : 1 + (sheet.airSpd || 0)), jumpMul: (1 + (env ? env.jump : 0) + (G.rtJump || 0)) * (G.liftUntil > G.t ? 1.2247 : 1), lock: me.stunUntil > G.t || casting || bound || (av && av.dead), fly: G.flyUntil > G.t };
    if (input.fly) input.move *= 2; if (G.jl && G.jl.slow) input.move *= 1 + T.env.pressure.L2.move; // the shackle of the deep-sea prison
    if (p.jump && me.onGround && !input.lock) { O.audio.play('jump'); R.dust(me.x, me.y, 4); }
    var laid = G.map.extra, inDoor = G.map.jail && O.gaol.within(G.map, me); // 충돌 판정 해제: closed doors let this one body through, the outer wall does not. Whoever stands in a door that shuts steps out of it either way
    if (inDoor || G.ghostUntil > G.t) O.gaol.doors(G.map, Object.keys(G.map.jail.doors).filter(function (n) { return n !== 'breach' || n === inDoor || O.gaolfx.isOpen(G.ja, n); }));
    var ev = O.physics.step(me, G.map, simDt, input, G.t); G.map.extra = laid;
    if (me.jumpAt || me.vy < -1 || me.onLadder) G.buf.jump = 0;
    if (ev.landed) { R.dust(me.x, me.y, ev.landed > 3 ? 10 : 4); if (ev.landed > T.frames.fallSafe) R.shake(2, 0.15); G.poses.land = G.t + 0.18; }
    if (ev.landed && ev.landed > T.frames.fallSafe) { G.send({ op: 'fall', dist: ev.landed }); if (!(sheet.fallRes <= -100 || G.softUntil > G.t)) G.poses.react = { anim: 'down', t0: G.t, dur: 0.7, lock: T.frames.fallStun }; } // crash, then get up
    if (ev.splat) G.poses.react = { anim: 'wallhit', t0: G.t, dur: 0.35 }; // knocked into a wall
    if (me.onGround && Math.abs(me.vx) > 3 && G.t > (G.dustAt || 0)) { G.dustAt = G.t + 0.22; R.dust(me.x - me.facing * 0.3, me.y, 1); } // footstep puffs
    if (ev.hazard && G.t > G.hazardTimer) { G.hazardTimer = G.t + 0.5; G.send({ op: 'hazard' }); }
    if (ev.fellOut) { G.send({ op: 'fellOut' }); if (G.jl && G.jl.at === G.sub) me.y = G.map.h; else { me.y = G.map.entry.y; me.x = G.map.entry.x; } me.vy = 0; } // off a prison tower: the server says whether somebody or the wind catches them
    var guarding = st.guard && !uiOpen;
    // report position (offline: every frame; online 15 Hz)
    G.sendTimer -= dt;
    if (G.offline || G.sendTimer <= 0) { G.sendTimer = 0.066; G.send({ op: 'pos', s: G.sub, x: me.x, y: me.y, vx: me.vx, vy: me.vy, f: me.facing, g: me.onGround, gd: guarding }); }
    G.net.tick(simDt);
    // animation state (skeletal rig): one-shots carry their start time and duration, loops their own clock
    var weaponId = G.char.equip.weapon && G.char.equip.weapon.wtype;
    if (me.onGround || G.map.water) G.airAt = 0; else if (!G.airAt) G.airAt = G.t;
    if (me.onGround && me.facing !== G.lastFace && Math.abs(G.lastVx || 0) > 3) { G.poses.skid = G.t + 0.13; R.dust(me.x + me.facing * 0.3, me.y, 5); } // sharp reversal at speed
    G.lastFace = me.facing; G.lastVx = me.vx;
    if (guarding && !G.guardWas) G.guardAt = G.t; G.guardWas = guarding;
    var rx = G.poses.react && G.t < G.poses.react.t0 + G.poses.react.dur ? G.poses.react : null, sk = G.poses.skill;
    var fam = G.char.job ? (O.prog.jobById[G.char.job] || {}).family : null, anim = O.rig.idleAnim(fam, G.char.job), animT = null, animDur = 0, isDead = av ? av.dead : (G.meStats && G.meStats.dead);
    if (isDead) { G.deadAt = G.deadAt || G.t; anim = 'dead'; animT = G.t - G.deadAt; } else G.deadAt = 0;
    if (!isDead) {
      if (me.dodgeUntil && G.t < me.dodgeUntil + 0.12) { anim = O.rig.dodgeAnim(fam); animT = G.t - (me.dodgeUntil - 0.28); animDur = 0.4; } // 30 ms + 250 ms + 120 ms recovery
      else if (rx && (rx.anim === 'down' || rx.anim === 'wallhit' || rx.anim === 'knockback') && !(G.t > rx.t0 + (rx.lock || rx.dur) && (Math.abs(me.vx) > 0.5 || p.attack))) { anim = rx.anim; animT = G.t - rx.t0; animDur = rx.dur; }
      else if ((G.pst['빙결'] || 0) > G.t) anim = 'frozen';
      else if ((G.pst['공포'] || 0) > G.t) anim = 'cower';
      else if ((G.pst['기절'] || 0) > G.t || (G.pst['수면'] || 0) > G.t) anim = 'dazed';
      else if (me.onLadder) { G.climbT = (G.climbT || 0) + (Math.abs(me.vy) > 0.1 || Math.abs(me.vx) > 0.1 ? dt : 0); anim = 'climb'; animT = G.climbT; }
      else if (sk && G.t < sk.until && !(G.t > sk.t0 + sk.cast + sk.rec * 0.5 && (Math.abs(me.vx) > 0.5 || !me.onGround) && !(me.dashTime > 0))) { var mk = sk.work ? O.motion.work(sk.work, weaponId) : O.motion.anims(sk.skill, weaponId);
        if (G.t < sk.t0 + sk.cast) { anim = mk + ':c'; animT = G.t - sk.t0; animDur = sk.cast; } else { anim = mk + ':r'; animT = G.t - sk.t0 - sk.cast; animDur = sk.rec; } }
      else if ((G.poses.attack || 0) > G.t && (G.t < G.cancelOkAt || !(guarding || Math.abs(me.vx) > 0.5 || !me.onGround))) { anim = O.rig.attackAnim(weaponId, fam, G.atkN || 0, (O.prog.jobById[G.char.job] || {}).tier, G.atkCounter); animT = G.t - (G.poses.attackAt || G.t); animDur = G.poses.attack - (G.poses.attackAt || G.t); }
      else if (rx && (rx.anim === 'guard_parry' || rx.anim === 'guard_hit' || rx.anim === 'hurt' || rx.anim === 'hurt_back')) { anim = rx.anim; animT = G.t - rx.t0; animDur = rx.dur; }
      else if (guarding && me.onGround) { if (G.t - G.guardAt < 0.05) { anim = 'guard_raise'; animT = G.t - G.guardAt; animDur = 0.05; } else anim = O.rig.guardAnim(weaponId, !!G.char.equip.offhand); }
      else if (me.jumpAt > G.t) anim = 'jump_prep';
      else if (!me.onGround && !G.map.water) { anim = 'air'; animT = airFrame(me.vy, G.t - G.airAt); animDur = 1; }
      else if ((G.poses.skid || 0) > G.t && me.onGround) anim = 'skid';
      else if (Math.abs(me.vx) > 0.5) { var sp = Math.abs(me.vx), run = sp >= 3.5; anim = run ? 'run' : 'walk'; G.walkT = (G.walkT || 0) + gaitStep(anim, sp * dt); animT = G.walkT; }
      else if ((G.poses.land || 0) > G.t) { anim = 'land'; animT = 0.18 - (G.poses.land - G.t); animDur = 0.18; }
    }
    var meDraw = { x: me.x, y: me.y, vx: me.vx, vy: me.vy, facing: me.facing, name: G.char.name, look: G.char.look, job: G.char.job, fashion: G.char.equip.fashion && G.char.equip.fashion.id,
      weaponId: weaponId, wg: weaponId && G.char.equip.weapon.grade, off: G.char.equip.offhand ? G.char.equip.offhand.wtype : false, oo: G.char.equip.oo && G.char.equip.oo.onlyOne, anim: anim, animT: animT, animDur: animDur, guarding: guarding,
      dashing: (me.dodgeUntil || 0) > G.t || me.dashTime > 0, flash: (me.flashUntil || 0) > G.t, shield: av ? av.shield : 0, dead: isDead, mi: (av ? av.mimic : G.meStats && G.meStats.mi) && !isDead };
    var kit = [weaponId, meDraw.wg, meDraw.off, meDraw.job, meDraw.fashion].concat(G.char.skillsActive || []).join(); // new kit: its poses and skills are made ready before the first blow, one a frame
    if (kit !== G.kit) { G.kit = kit; G.ahead = [0, 1, 2, 3].map(function (n) { return O.rig.attackAnim(weaponId, fam, n, (O.prog.jobById[G.char.job] || {}).tier); }).concat('run', 'air', 'land', O.rig.dodgeAnim(fam), G.char.skillsActive || [], 'hurt', 'hurt_back', 'walk', 'skid', 'jump_prep', O.rig.guardAnim(weaponId, !!meDraw.off), 'guard_hit', 'climb'); }
    if (G.ahead.length) R.ready(meDraw, G.ahead.shift());
    // frame state
    var clock = O.time.now();
    G.envList = G.inst ? (G.inst.envList || []) : O.env.active(G.map.sub, clock);
    var vo = G.inst ? O.apeiron.view(G.inst) : G.mirror && G.mirror.vo, pad = vo && vo.f ? vo.f[2] : 0; // the last boss's field
    if (!G.inst) { if (vo && vo.env) G.envList = G.envList.concat(O.apeiron.envEntry(vo.env)); if (pad !== G.padAt) { G.padAt = pad; O.apeiron.pads(G.map, pad ? vo.f.slice(2) : null); } }
    G.ja = G.inst ? O.breakout.view(G.inst) : G.mirror && G.mirror.ja; G.jl = G.inst ? av && O.breakout.mine(G.net.world.state.chars[G.char.id], av, G.inst) : G.meStats && G.meStats.jl; // prisons: the place, and what only this one knows
    if (!G.inst && G.ja && G.ja.o.join() !== G.doorsAt) { G.doorsAt = G.ja.o.join(); O.gaol.doors(G.map, G.ja.o); }
    var fs = { ja: G.map.jail && G.ja, jl: G.jl, now: G.inst ? G.inst.time : 0, vo: vo, meId: G.char.id, mates: G.mates, me: meDraw, time: G.t, clock: clock, daylight: clock.light, nodes: around(), reveal: G.reveal, primers: G.primers, rhythm: G.rhythm, secretOk: G.char.secretOk, vision: env && env.vision ? env.vision : 0,
      npcs: G.map.npcs.map(function (n) { return { x: n.x, y: n.y, def: npcById[n.id], mark: markFor(n.id) }; }), nearLabel: uiOpen ? null : nearLabel(), lights: [] };
    if (G.inst) {
      fs.monsters = G.inst.monsters; fs.drops = G.inst.drops; fs.projectiles = G.inst.projectiles; fs.summons = G.inst.summons; fs.zones = G.inst.zones;
      fs.avatars = Object.keys(G.inst.avatars).filter(function (k) { return k !== G.char.id; }).map(function (k) { var a = G.inst.avatars[k]; return animate({ id: k, x: a.x, y: a.y, facing: a.facing, name: a.name, look: a.look, job: a.job, fashion: a.fashion, companion: a.companion, dead: a.dead, weaponId: a.weaponId || (a.st && a.st.wtype), wg: a.weaponGrade, oo: a.oo, title: a.title, gd: a.guard, hp: a.hp, mh: a.st.maxHP }, dt); });
    } else if (G.mirror) {
      var mm = G.mirror;
      fs.monsters = O.pfx ? O.pfx.glide(mm.mons) : mm.mons; fs.drops = mm.drops; fs.projectiles = O.pfx ? O.pfx.fly(mm.proj) : mm.proj; fs.summons = O.pfx ? O.pfx.glide(mm.sums) : mm.sums; fs.zones = mm.zones;
      fs.avatars = (O.pfx ? O.pfx.glide(mm.avs) : mm.avs || []).filter(function (a) { return a.id !== G.char.id; }).map(function (a) { return animate(Object.assign({}, a, { facing: a.f, dead: a.d, weaponId: a.w }), dt); });
    }
    if (G.map.water) fs.lights.push({ x: me.x, y: me.y - 1, r: 4 });
    var bm = (fs.monsters || []).find(function (m) { return (m.boss || m.b) && !(m.dead || m.d) && !G.met[m.name || m.n] && Math.abs(m.x - me.x) < 10; });
    if (bm) { // first sight of each boss kind on this visit: comic-panel cut-in (a mid-boss map holds 3-4 of one kind); it replaces the area card
      G.met[bm.name || bm.n] = 1; R.cutin(bm); var ac = document.getElementById('areacard'); if (ac) ac.classList.remove('show');
    }
    R.draw(fs, O.pfx ? O.pfx.dt(dt) : dt);
    var avStats = av || (G.meStats ? { hp: G.meStats.hp, mp: G.meStats.mp, end: G.meStats.end } : { hp: sheet.maxHP, mp: sheet.maxMP, end: sheet.maxEND });
    UI.hud(G.char, avStats, clock, G.map.sub, env); UI.boss(vo, G.char.id); UI.gaol(G.jl, G.map.jail && G.ja, G.map, me, G.pipesUntil > G.t);
  }
  // job family of another avatar (stance and signature moves)
  function avRaw(id) { return G.inst ? G.inst.avatars[id] : (G.mirror && (G.mirror.avs || []).find(function (v) { return v.id === id; })); } // another avatar, offline sim or online snapshot
  G.avatar = avRaw;
  function weaponOf(id) { // the weapon an avatar's motions are composed for (the same key the frame uses)
    if (G.char && id === G.char.id) { var w = G.char.equip.weapon; return w ? w.wtype : null; }
    var a = id && avRaw(id); return a ? (a.weaponId || a.w || (a.st && a.st.wtype) || null) : null;
  }
  function jobOf(id, job) {
    if (!job) { var src = avRaw(id); job = src && src.job; }
    return (job && O.prog.jobById[job]) || {};
  }
  function famOf(id, job) { return jobOf(id, job).family || null; }
  // the gait advances by distance, not time: one cycle per measured stride, so feet stay planted instead of sliding
  function gaitStep(anim, dist) { var A = O.rig.ANIM[anim]; return dist * A.frames.length / A.fps / A.strideM; }
  function recOf(id) { var s = skillById[id]; return Math.max(0.3, (s && SP.get(s).recovery) || 0.35); } // visual recovery: the skill's stagger
  // airborne phase from the vertical speed (take-off 10.7 m/s up ... 22 m/s terminal): take-off, rise, slowing, apex, fall start, fall, brace
  function airFrame(vy, airT) { return ((vy < -7 ? (airT < 0.06 ? 0 : 1) : vy < -2.5 ? 2 : vy < 2.5 ? 3 : vy < 7 ? 4 : vy < 14 ? 5 : 6) + 0.5) / 7; }
  // other players / companions: animation from their motion between frames plus swing/cast events
  function animate(a, dt) {
    var s = G.avState[a.id] || (G.avState[a.id] = { px: a.x, py: a.y, walkT: 0, deadAt: 0, seed: (U.hash(a.id) % 100) / 37 });
    var vx = (a.x - s.px) / Math.max(dt, 0.001), vy = (a.y - s.py) / Math.max(dt, 0.001), ev = G.avAnim[a.id];
    s.px = a.x; s.py = a.y; a.seed = s.seed; a.animDur = 0;
    if (a.dead) { s.deadAt = s.deadAt || G.t; a.anim = 'dead'; a.animT = G.t - s.deadAt; return a; }
    s.deadAt = 0;
    var grounded = Math.abs(a.y - G.map.surfBelow(a.x, a.y - 0.05)) < 0.12;
    if (ev && ev.until > G.t && ev.skill) { var mk = O.motion.anims(ev.skill, a.weaponId || a.w), inCast = G.t < ev.t0 + ev.cast;
      a.anim = mk + (inCast ? ':c' : ':r'); a.animT = inCast ? G.t - ev.t0 : G.t - ev.t0 - ev.cast; a.animDur = inCast ? ev.cast : ev.rec; }
    else if (ev && ev.until > G.t) { a.anim = ev.anim; a.animT = G.t - ev.t0; a.animDur = ev.dur || 0; }
    else if (!grounded && !G.map.water) { a.anim = 'air'; a.animT = airFrame(vy, 1); a.animDur = 1; }
    else if (Math.abs(vx) > 0.6) { var sp = Math.abs(vx), run = sp >= 3.5; a.anim = run ? 'run' : 'walk'; s.walkT += gaitStep(a.anim, Math.min(12, sp) * dt); a.animT = s.walkT; }
    else a.anim = O.rig.idleAnim(famOf(a.id, a.job), a.job);
    return a;
  }
  var third = {}; // the third steps of the unlocks as text, to find an npc's name in
  function markFor(npcId) {
    var ch = G.char; if (!ch) return false;
    var n = npcById[npcId];
    for (var j in ch.phases) if (ch.phases[j] === 2 && !ch.unlocked[j] && (third[j] || (third[j] = JSON.stringify(O.DATA.unlocks[j].p3))).indexOf(n.name) >= 0) return true;
    return O.content.SPECIAL_QUESTS.some(function (q) { return q.npc === n.name && ch.flags['qstart:' + q.id] && !ch.quests.done[q.id]; });
  }
  G.saveSettings = saveSettings;
  R.shk.on = G.settings.shake !== false;
  return { boot: boot, G: G };
})();
window.addEventListener('load', function () { O.game.boot(); });
