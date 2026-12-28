// What the two prison tests share: a world with several players, and a clock that can be put forward.
const O = require('../load.js'), assert = require('assert');
exports.world = function () {
  const w = new O.World({ offline: false, persist: { load: () => null, save() {} } });
  function player(name) {
    const box = [], P = { box, says: re => box.filter(m => m.t === 'msg' && re.test(m.text)).length, last: t => box.filter(m => m.t === t).pop() };
    P.back = () => { P.sid = w.connect(m => box.push(m)); w.handle(P.sid, { op: 'hello', key: 'key-of-this-player-' + name }); if (P.ch) w.handle(P.sid, { op: 'join', id: P.ch.id }); };
    P.back(); w.handle(P.sid, { op: 'create', name, look: {} }); P.ch = w.state.chars[w.sessions[P.sid].charId]; P.op = m => w.handle(P.sid, m); P.av = () => w.avatarOf(P.ch);
    return P;
  }
  const run = s => { for (let i = 0; i < Math.round(s * 20); i++) w.tick(0.05); };
  const phase = (p, far) => { for (let i = 0; i < 400; i++) { const c = O.time.now(); if (c.phase === p && (far == null || c.phaseProgress >= far)) { w.clock = c; return c; } O.time.offset += 30000; } assert.fail(p); };
  return { w, player, run, phase, sit: () => { O.time.offset = 0; }, near: (x, y, d) => assert(Math.abs(x - y) <= d, x + ' is not within ' + d + ' of ' + y) };
};
