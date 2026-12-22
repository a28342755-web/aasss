// The pictures of the monsters, drawn ahead of time: the drawing code runs in a Web Worker from its own source text (shared/core.js
// O.part), so meeting a new kind never stops the game. get() gives the frame asked for or, until it is there, the nearest one that
// is (null: none yet). Where a worker is not to be had, it draws on the spot.
var O = globalThis.O || (globalThis.O = {});

O.bake = (function () {
  var w = null, sets = {}, queue = [], busy = 0, held = 0, tick = 0, MAX = 1.6e7; // pixels kept: ~64 MB, some thirty kinds
  // the little of a canvas that the drawing code uses, on plain memory: reading a real one back costs a worker twice the drawing
  function soft() {
    var W = 1, H = 1, D = new Uint8ClampedArray(4), g = { globalAlpha: 1, globalCompositeOperation: 'source-over', fillStyle: '#000000' };
    function dot(i, r, gr, b, a) {
      var u = D[i + 3] / 255, atop = g.globalCompositeOperation === 'source-atop', o = atop ? u : a + u * (1 - a), k = atop ? a : a / o; if (!o) return;
      D[i] += (r - D[i]) * k; D[i + 1] += (gr - D[i + 1]) * k; D[i + 2] += (b - D[i + 2]) * k; D[i + 3] = o * 255;
    }
    g.createImageData = function (w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; };
    g.getImageData = function () { return { width: W, height: H, data: new Uint8ClampedArray(D) }; }; // always the whole
    g.putImageData = function (d) { D.set(d.data); };
    g.fillRect = function (x, y, w, h) {
      var f = g.fillStyle, c = f.charAt(0) === '#' ? O.sprites.rgb(f) : f.match(/[\d.]+/g), a = (c[3] === undefined ? 1 : +c[3]) * g.globalAlpha, X, Y;
      for (Y = Math.max(0, y); Y < y + h && Y < H; Y++) for (X = Math.max(0, x); X < x + w && X < W; X++) dot((Y * W + X) * 4, +c[0], +c[1], +c[2], a);
    };
    g.drawImage = function (s, x, y) {
      var d = s.getContext('2d').getImageData().data, w = s.width, h = s.height, X, Y, i;
      for (Y = Math.max(0, -y); Y < h && Y + y < H; Y++) for (X = Math.max(0, -x); X < w && X + x < W; X++) if (d[(i = (Y * w + X) * 4) + 3]) dot(((Y + y) * W + X + x) * 4, d[i], d[i + 1], d[i + 2], d[i + 3] / 255 * g.globalAlpha);
    };
    return Object.defineProperties({ getContext: function () { return g; } }, {
      width: { get: function () { return W; }, set: function (v) { W = v; D = new Uint8ClampedArray(W * H * 4); } }, height: { get: function () { return H; }, set: function (v) { H = v; D = new Uint8ClampedArray(W * H * 4); } } });
  }
  function start() {
    w = false; if (typeof Worker === 'undefined') return;
    try {
      var src = 'var O={worker:1,util:{rng:' + O.util.rng + ',hash:' + O.util.hash + '}},document={createElement:' + soft + '};\n' + O.part.src +
        'onmessage=function(e){var q=e.data,c=O.creature.sprite(q.cls,q.px,q.anim,q.i,q.grade,q.night),d=c.getContext("2d").getImageData().data.buffer;postMessage({who:q.who,f:q.anim+q.i,low:c.low||0,w:c.width,h:c.height,px:d},[d]);};';
      var v = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
      v.onmessage = function (e) { got(e.data); }; v.onerror = function (e) { if (e.preventDefault) e.preventDefault(); w = false; v.terminate(); }; // blocked or broken: draw here from now on
      w = v;
    } catch (e) { w = false; }
  }
  function next() { while (w && busy < 2 && queue.length) { busy++; w.postMessage(queue.shift()); } } // two at a time, so that what is on screen can overtake what is only likely
  function got(m) {
    var s = sets[m.who], c, k, old; busy--;
    if (s) {
      c = O.sprites.canvas(m.w, m.h); c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(m.px), m.w, m.h), 0, 0); c.low = m.low; s.f[m.f] = c; s.n += c.width * c.height; held += c.width * c.height;
      while (held > MAX) { old = null; for (k in sets) if (k !== m.who && (!old || sets[k].t < sets[old].t)) old = k; if (!old) break; held -= sets[old].n; delete sets[old]; queue = queue.filter(function (q) { return q.who !== old; }); } // the kind not seen for longest goes
    }
    next();
  }
  function get(cls, px, anim, idx, grade, night, one) { // one: just this frame, not the whole set
    if (w === null) start(); if (!w) return O.creature.sprite(cls, px, anim, idx, grade, night);
    var NF = O.creature.NF, who = cls.name + Math.round(px) + (grade >= 4 ? 'g' : '') + (night ? 'n' : ''), s = sets[who] || (sets[who] = { f: {}, asked: {}, n: 0, last: null }), n = O.creature.count(cls, anim), i = idx % n, f = anim + i, k, j;
    function ask(a, i) { if (!s.asked[a + i]) { s.asked[a + i] = 1; queue.push({ who: who, cls: cls, px: px, anim: a, i: i, grade: grade, night: night }); } }
    if (one) ask(anim, i); else if (!s.all) { s.all = 1; for (k in NF) for (j = 0; j < O.creature.count(cls, k); j++) ask(k, j); }
    s.t = ++tick; if (s.f[f]) return (s.last = s.f[f]);
    for (k = 0; k < queue.length; k++) if (queue[k].who === who && queue[k].anim === anim && queue[k].i === i) { queue.unshift(queue.splice(k, 1)[0]); break; }
    next(); for (k = i - 1; k >= 0; k--) if (s.f[anim + k]) return s.f[anim + k];
    return s.last;
  }
  return { get: get, left: function () { return queue.length + busy; } }; // left: pictures still to come
})();
