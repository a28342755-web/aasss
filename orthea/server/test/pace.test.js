// What keeps the game quick to answer: an attack may come in a little early but nobody attacks more often for it, and the text that
// client/rig.js hands its worker draws every kind of person without the rest of the game.
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm'), O = require('../load');

// ---- attacks: 0.1 s early is still taken, and what was early is taken off the next one
const w = new O.World({ offline: false, persist: { load: () => null, save() {} } }), sid = w.connect(() => {});
w.handle(sid, { op: 'hello', key: 'key-pace' }); w.handle(sid, { op: 'create', name: '연타', look: {} });
const ch = w.state.chars[w.sessions[sid].charId], inst = w.instances[ch.sub], av = w.avatarOf(ch), hit = () => O.sim.act(inst, av.id, { type: 'attack' }).ok;
const at = t => { inst.time = t; }, t0 = inst.time + 10;
at(t0); assert(hit()); const each = av.atkReadyAt - t0; assert(each > 0.2);
at(t0 + each - 0.11); assert(!hit(), 'too early'); at(t0 + each - 0.09); assert(hit(), 'early enough'); assert(Math.abs(av.atkReadyAt - (t0 + 2 * each)) < 1e-9);
let n = 0; const from = av.atkReadyAt; for (let t = from - 0.1; t < from + 20 * each - 0.1; t += 0.007) { at(t); if (hit()) n++; } assert.strictEqual(n, 20, 'hammering the key gives no more than one blow to a turn');

// ---- the worker's text alone, on a canvas that takes everything and draws nothing
['sprites', 'rig', 'motion', 'clay', 'figure'].forEach(f => vm.runInThisContext(fs.readFileSync(path.join(__dirname, '../../game/js/client', f + '.js'), 'utf8'), { filename: f + '.js' }));
const blank = (a, b, c, d) => { const W = c || a, H = d || b; return { width: W, height: H, data: new Uint8ClampedArray(W * H * 4) }; }, ink = new Proxy({}, { get: (o, k) => k in o ? o[k] : /ImageData$/.test(k) && k !== 'putImageData' ? blank : () => ({ width: 1, addColorStop() {} }), set: (o, k, v) => { o[k] = v; return true; } });
const alone = vm.createContext({ document: { createElement: () => ({ width: 1, height: 1, getContext: () => ink }) } }); vm.runInContext('var O = {};\n' + O.part.people, alone, { filename: 'worker text' });
let drawn = 0; const W = [null, 'sword', 'staff', 'bow', 'axe', 'spear', 'dagger', 'book', 'shield'];
O.DATA.jobs.jobs.forEach((j, i) => { const look = O.sprites.lookFor({ skin: i % 4, hair: i % 6, color: i % 8 }, j.family, null, W[i % 9], i % 5 ? null : 'shield', j.id, 1 + i % 5), skill = O.DATA.skills.find(s => s.job === j.id && s.slot[0] === 'a');
  [O.rig.idleAnim(j.family, j.id), O.rig.attackAnim(W[i % 9], j.family, i, 3), 'run', 'dead'].concat(skill ? O.motion.anims(skill.id, W[i % 9]) + ':r' : []).forEach(a => { const F = O.rig.ANIM[a].frames, k = (i * 5) % F.length;
    assert(alone.O.rig.draw(JSON.parse(JSON.stringify(look)), JSON.parse(JSON.stringify(F[k])), k, F.length).width, j.id + ' ' + a); drawn++; }); });
console.log('pace OK (' + n + ' blows, ' + drawn + ' people)');
