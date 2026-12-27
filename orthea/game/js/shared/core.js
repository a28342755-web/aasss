// Orthea shared core: namespace + small utilities used by client, server and Node.
var O = globalThis.O || (globalThis.O = {});
O.DATA = O.DATA || {};
// the files that draw the monsters (src: client/bake.js) and the people (people: client/rig.js) run through here and leave their source text behind, so that a Web Worker can run the very same code
O.part = function (as, make, of) { O.part[of || 'src'] += as + '(' + make + ')();\n'; return make(); };
O.part.src = O.part.people = '';

O.util = (function () {
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  // deterministic PRNG (mulberry32) so client and server generate identical maps
  function rng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function pick(r, arr) { return arr[Math.floor(r() * arr.length) % arr.length]; }
  function rint(r, a, b) { return a + Math.floor(r() * (b - a + 1)); }
  function fmt(n) { return Math.round(n).toLocaleString('en-US'); }
  function round1(n) { return Math.round(n * 10) / 10; }
  function clone(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
  var _id = 1;
  function uid(p) { return (p || 'e') + (_id++).toString(36) + Math.floor(Math.random() * 1e6).toString(36); }
  function dist(ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); }
  function byId(arr) { var m = {}; arr.forEach(function (x) { m[x.id] = x; }); return m; }
  // parse "15~30" / "3 ~ 8" / "12" -> [a,b]
  function range(s) {
    var m = String(s).replace(/,/g, '').match(/(\d+(?:\.\d+)?)\s*(?:~|-|–)\s*(\d+(?:\.\d+)?)/);
    if (m) return [parseFloat(m[1]), parseFloat(m[2])];
    var n = parseFloat(String(s).replace(/,/g, ''));
    return [n, n];
  }
  return { clamp: clamp, lerp: lerp, rng: rng, hash: hash, pick: pick, rint: rint, fmt: fmt, round1: round1,
    clone: clone, uid: uid, dist: dist, byId: byId, range: range };
})();

if (typeof module !== 'undefined') module.exports = O;
