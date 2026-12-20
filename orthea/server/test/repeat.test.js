// Mashing a button can't farm it: dodges are paid and spaced by their cooldown,
// and a wild beast's 교감 rewards once per day.
const O = require('../load.js');
const assert = require('assert');
const w = new O.World({ offline: true });
const inbox = []; const sid = w.connect(m => inbox.push(m));
w.handle(sid, { op: 'hello' }); w.handle(sid, { op: 'create', name: '교감러' });
const ch = Object.values(w.state.chars)[0];
const step = (n) => { for (let i = 0; i < n; i++) w.tick(1 / 30); };
step(3);
const inst = w.instances[ch.sub], av = inst.avatars[ch.id], D = O.DATA.T.frames.dodge;
// --- dodge pressed every tick for 3 s
av.end = 1e6; let ok = 0;
for (let i = 0; i < 90; i++) {
  const e0 = av.end, r = O.sim.act(inst, ch.id, { type: 'dodge' });
  if (r.ok) { ok++; assert(Math.abs(e0 - av.end - D.end * (av.st.endCostMul || 1)) < 1e-9, 'each dodge pays END'); }
  else assert.strictEqual(av.end, e0, 'a refused dodge is free');
  step(1);
}
assert.strictEqual(ok, Math.ceil(3 / D.cd), 'dodges in 3 s of mashing');
console.log('dodge cooldown OK', ok);
// --- wild 교감
const node = inst.map.nodes.find(n => n.type === 'livestock_wild');
assert(node, 'start map has a wild beast');
const touch = () => { av.x = node.x; av.y = node.y; w.handle(sid, { op: 'interact', kind: 'node', id: node.id }); };
const c0 = ch.counters.touch_beast || 0;
touch();
assert.strictEqual(ch.counters.touch_beast, c0 + 1, 'first 교감 today rewards');
for (let i = 0; i < 20; i++) touch();
assert.strictEqual(ch.counters.touch_beast, c0 + 1, 'mashing 교감 gives nothing more today');
O.time.offset += O.DATA.T.time.dayMs; // next day
touch();
assert.strictEqual(ch.counters.touch_beast, c0 + 2, 'a new day allows one more');
assert.strictEqual(Object.keys(ch.flags).filter(f => f.indexOf('touched:' + node.id + '@') === 0).length, 1, "yesterday's mark is pruned");
console.log('ALL REPEAT OK');
