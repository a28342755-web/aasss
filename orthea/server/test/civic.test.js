const O = require('../load.js');
const assert = require('assert');
const w = new O.World({ offline: true });
const inA = [], inB = [];
const sa = w.connect(m => inA.push(m)), sb = w.connect(m => inB.push(m));
w.handle(sa, { op: 'hello' }); w.handle(sa, { op: 'create', name: '경관' });
w.handle(sb, { op: 'hello' }); w.handle(sb, { op: 'create', name: '도둑' });
const [A, B] = Object.values(w.state.chars);
const step = (n) => { for (let i = 0; i < n; i++) w.tick(1 / 30); };
// --- wanted outlaw NPC
w.changeMap(A, 'r1_3');
const inst = w.instances['r1_3'];
const m = O.civic.spawnWanted(w, inst) || inst.monsters.find(x => x.wanted);
assert(m && m.wanted, 'wanted spawned');
const or0 = A.or, av = inst.avatars[A.id];
m.hp = 1; m.dmgBy[A.id] = 10;
O.combat.hitMonster(inst, av, m, { S: 5, text: '베기', skill: null });
step(2);
assert.strictEqual(A.counters.arrest, 1, 'arrest counter');
assert(A.or >= or0 + 500, 'bounty paid ' + (A.or - or0));
console.log('wanted NPC arrest OK, bounty', A.or - or0);
// --- escort
w.changeMap(A, 'r1_1');
const guide = O.DATA.world.npcs.find(n => n.name === '초보자 길드 안내원');
A.level = 80; w.refresh(A);
w.handle(sa, { op: 'dlg', npc: guide.id, opt: 'escort' });
assert(A.escort, 'escort started');
const to = A.escort.to;
w.changeMap(A, to);
assert.strictEqual(A.counters.escort, 1, 'escort counter');
assert(!A.escort && !(A.companions || []).some(c => c.escort), 'newbie dismissed');
console.log('escort OK →', to, 'coins', w.countItem(A, 'mentor_coin'));
// --- penitent mediation
A.stats.WIL = 60;
let pen = null;
for (let k = 0; k < 40 && !pen; k++) { delete w.instances['r1_2']; w.changeMap(A, 'r1_2'); pen = w.instances['r1_2'].extraNodes.find(n => n.type === 'penitent'); }
assert(pen, 'penitent node');
const ia = w.instances['r1_2'].avatars[A.id]; ia.x = pen.x; ia.y = pen.y;
const rnd0 = Math.random; Math.random = () => 0; w.handle(sa, { op: 'interact', kind: 'node', id: pen.id }); Math.random = rnd0; // mediation roll succeeds
assert.strictEqual(A.counters.mediate, 1, 'mediate counter');
console.log('mediation OK');
// --- online arrest of a Stage -3 player
w.changeMap(B, A.sub);
const fac = O.DATA.world.regions.find(r => r.id === 'r1').faction;
O.rep.ensure(B).fac[fac] = -6000; B.or = 900;
const ib = w.instances[A.sub].avatars[B.id]; ib.x = ia.x + 1; ib.y = ia.y;
w.handle(sa, { op: 'arrest', target: B.id }); assert(!(w.pendingArrests || []).length, 'too strong to be bound');
ib.hp = ib.st.maxHP * 0.1; w.handle(sa, { op: 'arrest', target: B.id });
const t0 = Date.now(); while (Date.now() - t0 < 3100) {} // wait out the 3 s window
step(2); assert(ib.taken, 'bound'); step(62); // and two seconds later they are on their way
assert.strictEqual(A.counters.arrest, 2, 'player arrest');
assert(B.jail && B.sub === 'r7_p', 'in prison'); O.prison.free(w, B, 'served');
assert.strictEqual(O.rep.stageOf(O.rep.fac(B, fac)), -2, 'wanted lifted to -2 boundary');
console.log('player arrest OK, B or', B.or);
// --- online mediation (B now at Stage -2)
w.changeMap(B, A.sub);
const ib2 = w.instances[A.sub].avatars[B.id]; ib2.x = ia.x + 1; ib2.y = ia.y;
w.handle(sa, { op: 'mediate', target: B.id });
assert.strictEqual(A.counters.mediate, 2, 'player mediation');
console.log('player mediation OK');
// --- election
A.profs = A.profs || {}; A.profs['job:administrator'] = O.prog.cum(55);
O.rep.ensure(A).fac[fac] = 9000;
w.handle(sa, { op: 'election', do: 'run' });
const E = w.state.elections.r1; assert(E && E.cand === A.id, 'candidate registered');
w.handle(sb, { op: 'election', do: 'vote' });
E.votes.x1 = 1; E.votes.x2 = 1; E.end = Date.now() - 1;
step(40);
assert(A.flags.elected, 'elected');
assert(O.prog.evalCond(A, ['flag', 'elected'], {}), 'flag cond');
console.log('election OK', w.state.mayors.r1);
console.log('ALL CIVIC OK');
