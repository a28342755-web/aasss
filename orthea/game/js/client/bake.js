// The pictures of the monsters, made ahead of time: the puppets (client/bestiary.js, puppet.js, antics.js) run in a Web Worker from their own
// source text (shared/core.js O.part), so meeting a new kind never stops the game. get() gives the frame asked for or, until it is there, the
// nearest one that is (null: none yet). Where a worker is not to be had, it draws on the spot.
var O = globalThis.O || (globalThis.O = {});

O.bake = (function () {
  var w = null, sets = {}, queue = [], busy = 0, held = 0, tick = 0, MAX = 2.4e7; // pixels kept: ~96 MB at most
  function draw(q) { var p = O.antics.sprite(q.cls, q.px, q.anim, q.i, q.night); return { who: q.who, f: q.anim + q.i, ox: p.ox, low: p.low, quake: p.quake, muz: p.muz, seat: p.seat, w: p.w, h: p.h, px: p.px.buffer }; }
  function start() {
    w = false; if (typeof Worker === 'undefined') return;
    try {
      var src = 'var O={};\n' + O.part.src + draw + '\nonmessage=function(e){var m=draw(e.data);Promise.resolve().then(function(){return createImageBitmap(new ImageData(new Uint8ClampedArray(m.px),m.w,m.h));}).then(function(b){m.px=b;postMessage(m,[b]);},function(){postMessage(m,[m.px]);});};', v = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
      v.onmessage = function (e) { busy--; got(e.data); next(); }; v.onerror = function (e) { if (e.preventDefault) e.preventDefault(); w = false; v.terminate(); }; // blocked or broken: draw here from now on
      w = v;
    } catch (e) { w = false; }
  }
  function next() { while (w && busy < 2 && queue.length) { busy++; w.postMessage(queue.shift()); } } // two at a time, so that what is on screen can overtake what is only likely
  function got(m) {
    var s = sets[m.who], c, k, old; if (!s) return;
    if (m.px.close) c = m.px; else { c = O.sprites.canvas(m.w, m.h); c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(m.px), m.w, m.h), 0, 0); }
    c.ox = m.ox; c.low = m.low; c.quake = m.quake; c.muz = m.muz; c.seat = m.seat; s.f[m.f] = c; s.n += m.w * m.h; held += m.w * m.h;
    while (held > MAX) { old = null; for (k in sets) if (k !== m.who && (!old || sets[k].t < sets[old].t)) old = k; if (!old) break; held -= sets[old].n; delete sets[old]; queue = queue.filter(function (q) { return q.who !== old; }); } // the kind not seen for longest goes
  }
  // what a kind is going to need, the likeliest first. Only bosses strike all round them, and only the great ones call for help
  function likely(cls, grade) { var Z = O.DATA.shapes[cls.name] || []; return ['idle', Z[2] && 'walk', 'atk', 'hurt', Z[3] && 'run', 'hard', 'die', (cls.ranged || grade >= 3) && 'cast', grade >= 3 && 'slam', grade >= 4 && 'roar']; }
  // a picture (from the worker an ImageBitmap, else a canvas); .ox: the column its body stands on, .low: the rows of it that are below the ground, .quake: set where the blow strikes the ground, .muz: where a shot leaves it, .seat: where a rider sits (px from the foot of that column). one: just this frame, not the whole set
  function get(cls, px, anim, idx, grade, night, one) {
    if (w === null) start();
    var NF = O.antics.NF, who = cls.name + Math.round(px) + (night ? 'n' : ''), s = sets[who] || (sets[who] = { f: {}, asked: {}, n: 0, last: null }), i = idx % NF[anim], f = anim + i, k;
    function ask(a, i) { if (!s.asked[a + i]) { s.asked[a + i] = 1; queue.push({ who: who, cls: cls, px: px, anim: a, i: i, night: night }); } }
    function all(a) { for (var j = 0; a && j < NF[a]; j++) ask(a, j); }
    s.t = ++tick; if (s.f[f]) return (s.last = s.f[f]);
    if (!w) { got(draw({ who: who, cls: cls, px: px, anim: anim, i: i, night: night })); return (s.last = s.f[f]); }
    if (one) ask(anim, i); else { all(anim); if (!s.all) { s.all = 1; likely(cls, grade).forEach(all); } }
    for (k = 0; k < queue.length; k++) if (queue[k].who === who && queue[k].anim === anim && queue[k].i === i) { queue.unshift(queue.splice(k, 1)[0]); break; }
    next(); for (k = i - 1; k >= 0; k--) if (s.f[anim + k]) return s.f[anim + k];
    return s.last;
  }
  return { get: get, left: function () { return queue.length + busy; } }; // left: pictures still to come
})();
