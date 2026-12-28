// Keyboard + touch controls (MapleStory-style direct control: move, jump, attack, dodge, guard, skills, interact).
var O = globalThis.O || (globalThis.O = {});

O.input = (function () {
  var st = { left: false, right: false, up: false, down: false, jumpHeld: false, guard: false };
  var pressed = {};
  var KEYS = {
    ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
    Space: 'jump', AltLeft: 'jump', KeyJ: 'attack', KeyZ: 'attack', ControlLeft: 'attack', KeyK: 'dodge', KeyX: 'dodge', ShiftLeft: 'dodge',
    KeyL: 'guard', KeyC: 'guard', Digit1: 's1', Digit2: 's2', Digit3: 's3', Digit4: 's4', Digit5: 's5', KeyU: 's1', KeyI: 's2', KeyO: 's3', KeyP: 's4',
    KeyF: 'interact', KeyE: 'interact', Escape: 'menu', KeyM: 'map', Tab: 'bag', KeyB: 'bag', KeyV: 'char', KeyN: 'skills', KeyG: 'power', KeyH: 'oo', KeyY: 'yes', Enter: 'chat',
    KeyQ: 'potion', KeyR: 's5', Digit6: 's6', KeyT: 's6'
  };
  var enabled = true;
  function down(a) {
    if (a === 'left' || a === 'right' || a === 'up' || a === 'down') st[a] = true;
    if (a === 'jump') { if (!st.jumpHeld) pressed.jump = true; st.jumpHeld = true; return; }
    if (a === 'guard') { if (!st.guard) pressed.guardOn = true; st.guard = true; return; }
    pressed[a] = true;
  }
  function up(a) {
    if (a === 'left' || a === 'right' || a === 'up' || a === 'down') st[a] = false;
    if (a === 'jump') st.jumpHeld = false;
    if (a === 'guard') { st.guard = false; pressed.guardOff = true; }
  }
  function init() {
    window.addEventListener('keydown', function (e) {
      if (!enabled || (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName))) return;
      var a = KEYS[e.code]; if (!a) return;
      if (e.repeat && a !== 'left' && a !== 'right' && a !== 'up' && a !== 'down') { e.preventDefault(); return; }
      down(a); e.preventDefault();
    });
    window.addEventListener('keyup', function (e) { var a = KEYS[e.code]; if (a) { up(a); e.preventDefault(); } });
    window.addEventListener('blur', function () { st.left = st.right = st.up = st.down = st.jumpHeld = false; if (st.guard) { st.guard = false; pressed.guardOff = true; } });
    buildTouch();
  }
  // ---- touch: virtual stick (left half) + button cluster (right) ----
  function buildTouch() {
    var touch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
    var root = document.getElementById('touch'); if (!root) return;
    if (!touch) { root.style.display = 'none'; return; }
    document.body.classList.add('touch');
    // fixed positions (right, bottom, size) so nothing overlaps on small landscape phones
    var L = [['attack', '공격', 14, 18, 72], ['jump', '점프', 92, 12, 60], ['dodge', '회피', 10, 96, 56], ['guard', '가드', 70, 94, 56], ['interact', '말 걸기, 줍기', 130, 78, 56], ['potion', '포션', 158, 14, 56],
      ['s1', '스킬 1', 14, 156, 56], ['s2', '스킬 2', 72, 154, 56], ['s3', '스킬 3', 130, 138, 56], ['s4', '스킬 4', 188, 124, 56], ['s5', '스킬 5', 246, 98, 56], ['s6', '스킬 6', 304, 68, 56]];
    root.innerHTML = '<div id="stick"><div id="knob"></div></div>' + L.map(function (b) { return btn(b[0], b[1], 'right:' + b[2] + 'px;bottom:' + b[3] + 'px;width:' + b[4] + 'px;height:' + b[4] + 'px'); }).join('') +
      '<div id="tmenu">' + btn('menu', '메뉴') + btn('bag', '가방') + btn('map', '지도') + btn('power', '수호신의 권능') + btn('oo', '온리원 능력') + '</div>';
    var stick = document.getElementById('stick'), knob = document.getElementById('knob'), sid = null, ox = 0, oy = 0;
    function setStick(dx, dy) {
      var m = Math.min(1, Math.hypot(dx, dy) / 40);
      var ang = Math.atan2(dy, dx);
      knob.style.transform = 'translate(' + Math.cos(ang) * m * 32 + 'px,' + Math.sin(ang) * m * 32 + 'px)';
      st.left = dx < -14; st.right = dx > 14; st.up = dy < -22; st.down = dy > 22;
    }
    stick.addEventListener('touchstart', function (e) { var t = e.changedTouches[0]; sid = t.identifier; var r = stick.getBoundingClientRect(); ox = r.left + r.width / 2; oy = r.top + r.height / 2; setStick(t.clientX - ox, t.clientY - oy); e.preventDefault(); }, { passive: false });
    stick.addEventListener('touchmove', function (e) { for (var i = 0; i < e.changedTouches.length; i++) { var t = e.changedTouches[i]; if (t.identifier === sid) setStick(t.clientX - ox, t.clientY - oy); } e.preventDefault(); }, { passive: false });
    var end = function (e) { for (var i = 0; i < e.changedTouches.length; i++) if (e.changedTouches[i].identifier === sid) { sid = null; knob.style.transform = ''; st.left = st.right = st.up = st.down = false; } };
    stick.addEventListener('touchend', end); stick.addEventListener('touchcancel', end);
    Array.prototype.forEach.call(root.querySelectorAll('[data-a]'), function (b) {
      var a = b.getAttribute('data-a');
      b.addEventListener('touchstart', function (e) { down(a); b.classList.add('on'); e.preventDefault(); }, { passive: false });
      b.addEventListener('touchend', function (e) { up(a); b.classList.remove('on'); e.preventDefault(); }, { passive: false });
      b.addEventListener('touchcancel', function () { up(a); b.classList.remove('on'); });
    });
  }
  function btn(a, label, place) { // the HUD draws the skills' own icons into s1..s6
    return '<button class="tb" data-a="' + a + '" aria-label="' + label + '"' + (place ? ' style="' + place + '"' : '') + '>' + (/^s\d/.test(a) ? '' : O.ui.ic(a, !!place)) + (a === 'potion' ? '<em></em>' : '') + '</button>';
  }
  function take() { var p = pressed; pressed = {}; return p; }
  function setEnabled(v) { enabled = v; if (!v) { st.left = st.right = st.up = st.down = st.jumpHeld = false; } }
  return { init: init, state: st, take: take, setEnabled: setEnabled, press: down, release: up };
})();

// Small WebAudio synth for SFX (no audio files needed).
O.audio = (function () {
  var ctx = null, on = true;
  function ensure() { if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { on = false; } } return ctx; }
  function unlock() { if (ensure()) ['sine', 'square', 'triangle', 'sawtooth'].forEach(function (k) { ctx.createOscillator().type = k; }); } // a browser works out the tables of a wave the first time, some 10 ms: at the first click, not at the first blow
  function tone(f, d, type, vol, slide) {
    if (!on || !ensure()) return;
    var t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'square'; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f * slide), t + d);
    g.gain.setValueAtTime(vol || 0.05, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + d);
  }
  var SFX = {
    hit: function () { tone(220, 0.06, 'square', 0.04, 0.5); }, crit: function () { tone(440, 0.1, 'square', 0.05, 0.4); tone(880, 0.08, 'triangle', 0.03); },
    jump: function () { tone(330, 0.08, 'triangle', 0.03, 1.6); }, coin: function () { tone(988, 0.05, 'square', 0.03); setTimeout(function () { tone(1318, 0.08, 'square', 0.03); }, 50); },
    level: function () { [523, 659, 784, 1046].forEach(function (f, i) { setTimeout(function () { tone(f, 0.12, 'triangle', 0.05); }, i * 90); }); },
    combo: function () { tone(160, 0.25, 'sawtooth', 0.06, 3); tone(660, 0.2, 'square', 0.04); }, hurt: function () { tone(140, 0.12, 'sawtooth', 0.05, 0.6); },
    ui: function () { tone(660, 0.04, 'triangle', 0.025); }, dodge: function () { tone(500, 0.06, 'triangle', 0.02, 0.5); }, guard: function () { tone(900, 0.05, 'square', 0.03); },
    kill: function () { tone(300, 0.1, 'triangle', 0.04, 0.3); }, chip: function () { tone(1300, 0.04, 'square', 0.02, 0.5); }, whistle: function () { tone(2300, 0.16, 'square', 0.03, 1.12); setTimeout(function () { tone(2500, 0.34, 'square', 0.03, 0.94); }, 190); }, rare: function () { [784, 988, 1175].forEach(function (f, i) { setTimeout(function () { tone(f, 0.1, 'triangle', 0.04); }, i * 70); }); }
  };
  return { play: function (n) { try { SFX[n] && SFX[n](); } catch (e) { /* audio blocked */ } }, setOn: function (v) { on = v; }, isOn: function () { return on; }, unlock: unlock };
})();
