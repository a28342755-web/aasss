// Every monster's joints, in every picture of every motion: arms bend the way arms do, legs stay in their hips, nothing but the dying sinks into the ground, and at rest the parts put together are the picture itself.
// Takes half a minute; node rig.test.js 0/3, 1/3, 2/3 does it in three parts side by side.
const O = require('../load.js'), assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
['bestiary', 'puppet', 'antics'].forEach(f => vm.runInThisContext(fs.readFileSync(path.join(__dirname, '../../game/js/client', f + '.js'), 'utf8'), { filename: f + '.js' }));
const A = O.antics, P = O.puppet, turn = (p, q) => Math.atan2(p[0] * q[1] - p[1] * q[0], p[0] * q[0] + p[1] * q[1]) * 180 / Math.PI, wrap = a => a - Math.round(a / 360) * 360, deg = v => v * 180 / Math.PI, bad = [], [k, n] = (process.argv[2] || '0/1').split('/').map(Number), all = O.bestiary.list().filter((name, i) => i % n === k); let poses = 0;
all.forEach(name => {
  const R = O.bestiary.rig(name), d = O.bestiary.data(name), cls = O.monsters.classify(name), W = (d.w + 2) * 4, H = (d.h + 2) * 4, C = new Uint8Array(W * H), say = (...a) => bad.push([name, ...a].join(' '));
  R.layers.slice().sort((a, b) => a.z - b.z).forEach(a => { if (a.none || a.twin) return; a.S.forEach((c, q) => { if (c) C[(Math.floor(q / a.tw) + a.y0 * 4) * W + q % a.tw + a.x0 * 4] = c & 63; }); });
  let off = 0; for (let q = 0; q < C.length; q++) if (C[q] !== d.M[q - q % W + W - 1 - q % W]) off++; if (off) say('at rest', off, 'points are not those of the picture');
  const arms = /crab|scorp/.test(R.plan) ? [] : R.line.filter(a => /[AD]/.test(a.k) && a.m > 1);
  R.line.forEach(a => { const k = a.m - 1, l = (p, q) => Math.hypot(a.J[p][0] - a.J[q][0], a.J[p][1] - a.J[q][1]); if (/[abcd]/.test(a.k) && P.foot(a) && k > 1 && l(1, k) < l(0, 1) * 0.6 && Math.abs(turn([a.J[1][0] - a.J[0][0], a.J[1][1] - a.J[0][1]], [a.J[k][0] - a.J[1][0], a.J[k][1] - a.J[1][1]])) < 30) say(a.k + a.n, 'has its knee at the ankle'); });
  Object.keys(A.NF).forEach(an => { for (let f = 0; f < A.NF[an]; f++) {
    const G = A.at(R, cls, an, f).G, T = G.T; poses++;
    R.line.forEach(a => { if (a !== R.T && T[a.n]) T[a.n].forEach(b => { if (![b.a, b.x, b.y].every(isFinite)) say(an, f, a.k + a.n, 'is nowhere'); }); });
    arms.forEach(a => { const rest = turn(a.dir[0], a.dir[1]), up = wrap(deg(Math.atan2(a.dir[0][1], a.dir[0][0]) + T[a.n][1].a)), bend = wrap(deg(T[a.n][2].a - T[a.n][1].a) + rest); if (bend > 20 && bend > rest + 12 && up > -50 && up < 125) say(an, f, a.k + a.n, 'elbow bent backwards by', Math.round(bend)); });
    R.line.forEach(a => { if (a.plumb && G.off && G.off[a.n]) say(an, f, a.k + a.n, 'is let go of, and it is a shield or a lantern'); });
    if (!G.free && an !== 'die') R.line.forEach(a => { const t = T[a.n], q = /[abcd]/.test(a.k) && a.m > 1 && t && t.hip && Math.hypot(t[1].x - t[0].x, t[1].y - t[0].y); if (q > 4) say(an, f, a.k + a.n, 'has slid', q.toFixed(1), 'out of the hip'); });
    if (!G.free && an !== 'die') R.line.forEach(a => { if (a === R.T || a === R.T.still || G.off && G.off[a.n]) return; const deep = P.depth(R, G, a); if (deep > 2.5) say(an, f, a.k + a.n, 'is', deep.toFixed(1), 'deep in the ground'); });
    R.line.forEach(a => { const w = f === 4 && /[XY]/.test(a.k) && a.host.k !== 'X' && R.aim && R.aim[an + 'w' + a.n]; if (w && w.W && Math.abs(deg(w.W[1] - w.W[0])) > 180) say(an, a.k + a.n, 'goes the long way round in the hand'); });
  } });
});
assert.deepStrictEqual(bad, [], bad.length + ' faults');
console.log('rig OK (' + all.length + ' monsters, ' + poses + ' poses)');
