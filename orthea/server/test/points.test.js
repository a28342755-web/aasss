// Stat points, stat training (단련) and skill proficiency, end to end through the real world handlers and hooks.
const O = require('../load.js');
const assert = require('assert');
const T = O.DATA.T;
const w = new O.World({ offline: true });
const inbox = []; const sid = w.connect(m => inbox.push(m));
w.handle(sid, { op: 'hello' }); w.handle(sid, { op: 'create', name: '점수' });
const ch = Object.values(w.state.chars)[0], sess = w.sessionOf(ch.id);
const alloc = (stat, n) => w.handle(sid, { op: 'alloc', stat, n });
const num = (x) => Math.round(x * 1e6) / 1e6;

// ---- stat points: +4 per level, also across a multi-level jump ----
ch.level = 1; ch.exp = 0; ch.points = 0;
assert.strictEqual(O.prog.addExp(ch, O.stats.expToNext(1) + O.stats.expToNext(2) + O.stats.expToNext(3)), 3);
assert.deepStrictEqual([ch.level, ch.points], [4, 3 * T.pointsPerLevel]);

// ---- alloc: +1.0 per point, over-asking is clamped to the points left, the sheet and the client view follow ----
const hp0 = O.derive.sheet(ch).maxHP; sess.dirty = false;
alloc('VIT', 1); assert.strictEqual(ch.stats.VIT, 2, 'one point = +1.0');
alloc('VIT', 50);
assert.deepStrictEqual([ch.stats.VIT, ch.points, ch.statSpent.VIT], [13, 0, 12]);
assert.ok(sess.dirty, 'client is told to refresh');
const view = w.charView(ch);
assert.deepStrictEqual([view.points, view.stats.VIT], [0, 13]);
assert.ok(view.sheet.maxHP > hp0, 'allocated VIT raises max HP');
alloc('VIT', 1); assert.strictEqual(ch.stats.VIT, 13, 'no points left, nothing happens');
alloc('HP', 1); alloc('__proto__', 1); assert.strictEqual(ch.points, 0, 'not a stat');

// ---- malformed client input changes nothing (NaN used to poison points, a fraction bought a full step) ----
ch.points = 20; ch.stats.STR = 1; ch.statSpent = {};
['abc', 0.5, -3, {}, []].forEach(bad => alloc('STR', bad));
assert.deepStrictEqual([ch.points, ch.stats.STR, ch.statSpent.STR], [20, 1, undefined]);
assert.strictEqual(O.prog.allocStat(ch, 'STR', NaN), 0);
alloc('STR', 2.9); assert.deepStrictEqual([ch.points, ch.stats.STR], [18, 3], 'fractions round down to whole points');

// ---- the 999 cap, also for a trained (fractional) stat ----
ch.points = 50; ch.stats.DEX = T.statCap - 0.5; alloc('DEX', 10);
assert.deepStrictEqual([ch.stats.DEX, ch.points], [T.statCap, 49], 'the last point fills up to the cap');
alloc('DEX', 10); assert.deepStrictEqual([ch.stats.DEX, ch.points], [T.statCap, 49], 'at the cap nothing is spent');
ch.stats.DEX = T.statCap - 0.4; alloc('DEX', 1); assert.deepStrictEqual([ch.stats.DEX, ch.points], [T.statCap - 0.4, 49], 'no point is spent for under half a step');
// raw 1~999 is read on the spec's 0~100 scale: 999 = E_stat 70, an unlock asking for LUK 50 needs raw 500
assert.strictEqual(T.statCap, 999); assert.strictEqual(Math.round(O.stats.eff(T.statCap)), 70);
ch.stats.LUK = 499; assert.strictEqual(O.prog.evalCond(ch, ['stat', 'LUK', 50]), false);
ch.stats.LUK = 500; assert.strictEqual(O.prog.evalCond(ch, ['stat', 'LUK', 50]), true);

// ---- 단련: every proficiency gain nudges the stats behind it (combat and life) ----
w.changeMap(ch, 'r1_2'); // a safe town, where reclass is allowed later
const inst = w.instances[ch.sub], av = inst.avatars[ch.id], mob = { id: 'm1', name: '허수아비', grade: 1, boss: false };
const R = T.statTrain.rate, gain = (d, wt) => num(d * R * wt);
ch.level = 30; ch.profs = {}; ch.statTrained = {}; T.stats.forEach(s => { ch.stats[s] = 10; });
let s0 = Object.assign({}, ch.stats);
inst.hooks.onPlayerHit(inst, av, mob, {}, 10, false); // starter sword, basic hit: d = 5, sword weights STR .6 / DEX .4
assert.deepStrictEqual([num(ch.stats.STR - s0.STR), num(ch.stats.DEX - s0.DEX), ch.stats.VIT], [gain(5, 0.6), gain(5, 0.4), 10]);
s0 = Object.assign({}, ch.stats);
w.lifeAction(ch, { base: 10, grade: 1, prof: 'mining' }); // gathering: d = 15, mining STR .6 / END .4
assert.deepStrictEqual([num(ch.stats.STR - s0.STR), num(ch.stats.END - s0.END)], [gain(15, 0.6), gain(15, 0.4)]);
s0 = Object.assign({}, ch.stats);
inst.hooks.onDodge(inst, av, mob); // defence: d = 18, VIT .5 / AGI .25 / WIL .25
assert.deepStrictEqual([num(ch.stats.AGI - s0.AGI), num(ch.stats.VIT - s0.VIT)], [gain(18, 0.25), gain(18, 0.5)]);
ch.job = 'warrior'; s0 = Object.assign({}, ch.stats);
w.addProf(ch, 'job:warrior', T.profGain.jobCast, 1); // combat job: its family stats STR .6 / VIT .4
assert.deepStrictEqual([num(ch.stats.STR - s0.STR), num(ch.stats.VIT - s0.VIT)], [gain(20, 0.6), gain(20, 0.4)]);
assert.ok(num(ch.statTrained.STR) === num(ch.stats.STR - 10), 'trained part is tracked separately');
// limits: at most level x perLevel per stat, never above the cap
ch.level = 1; ch.statTrained = { STR: T.statTrain.perLevel }; s0 = Object.assign({}, ch.stats);
inst.hooks.onPlayerHit(inst, av, mob, {}, 10, false);
assert.ok(ch.stats.STR === s0.STR && ch.stats.DEX > s0.DEX, 'Lv1 trains at most 0.3 per stat');
ch.level = 30; ch.stats.STR = T.statCap; inst.hooks.onPlayerHit(inst, av, mob, {}, 10, false); assert.strictEqual(ch.stats.STR, T.statCap);
// crossing a 0.1 step is announced and the combat sheet picks it up
ch.stats.STR = 10.0999; ch.statTrained = {}; inbox.length = 0;
inst.hooks.onPlayerHit(inst, av, mob, {}, 10, false);
assert.ok(inbox.some(m => m.t === 'msg' && /단련: 근력 10\.1/.test(m.text)), 'crossing 0.1 is announced');
assert.ok(Math.abs(av.st.E.STR - O.stats.eff(ch.stats.STR)) < 1e-9, 'combat sheet rebuilt with the trained stat');
assert.ok(w.charView(ch).statTrained.STR > 0, 'client sees the trained part');

// ---- skill proficiency: +0.2 per cast, +0.2 per skill hit (x2 on bosses), nothing for basic attacks ----
ch.job = 'warrior'; ch.level = 30; ch.or = 100000; ch.unlocked.warrior = ch.unlocked.lanceman = 1; ch.skillProf = {}; ch.frozenProf = {};
const sk = O.DATA.skills.find(s => s.id === 'warrior.a1');
const prof = () => ch.skillProf['warrior.a1'] || 0;
let p = prof(); inst.hooks.onCast(inst, av, sk, O.skillparse.get(sk)); assert.strictEqual(num(prof() - p), 0.2);
p = prof(); inst.hooks.onPlayerHit(inst, av, mob, { skill: sk.id }, 10, false); assert.strictEqual(num(prof() - p), 0.2);
p = prof(); inst.hooks.onPlayerHit(inst, av, Object.assign({}, mob, { boss: true }), { skill: sk.id }, 10, false); assert.strictEqual(num(prof() - p), 0.4);
p = prof(); inst.hooks.onPlayerHit(inst, av, mob, {}, 10, false); assert.strictEqual(prof(), p);

// ---- cap 100, inheritance needs >= 70 ----
ch.skillProf['warrior.a1'] = 69.8; assert.deepStrictEqual(O.prog.inheritable(ch), []);
O.prog.addSkillProf(ch, 'warrior.a1'); assert.deepStrictEqual(O.prog.inheritable(ch), ['warrior.a1']);
ch.skillProf['warrior.a1'] = 99.9; O.prog.addSkillProf(ch, 'warrior.a1', 2); assert.strictEqual(prof(), 100);

// ---- a paid reclass freezes the old job's proficiency (fee Lv x10); coming back restores 50% ----
ch.skillProf = { 'warrior.a1': 40, 'warrior.a2': 10 }; ch.lastReclass = 0; ch.freeReclass = false;
const or0 = ch.or; w.handle(sid, { op: 'reclass', job: 'lanceman' });
assert.deepStrictEqual([ch.job, ch.skillProf['warrior.a1'], ch.frozenProf['warrior.a1'], or0 - ch.or], ['lanceman', 0, 40, 30 * T.econ.reclassFeePerLv]);
ch.lastReclass = 0; w.handle(sid, { op: 'reclass', job: 'warrior' });
assert.deepStrictEqual([ch.job, ch.skillProf['warrior.a1'], ch.skillProf['warrior.a2'], ch.frozenProf['warrior.a1']], ['warrior', 20, 5, undefined]);

// ---- death: level, points, stats and training reset, skill proficiency keeps 90% ----
ch.skillProf = { 'warrior.a1': 100, 'warrior.a2': 33.33 }; ch.points = 7; ch.stats.VIT = 50;
O.prog.applyDeath(ch);
assert.deepStrictEqual([ch.skillProf['warrior.a1'], ch.skillProf['warrior.a2'], ch.points, ch.stats.VIT, ch.level], [90, 30, 0, T.statStart, 1]);
assert.deepStrictEqual(ch.statTrained, {});
console.log('ALL POINTS OK');
