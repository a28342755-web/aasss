// Stat points and skill proficiency, end to end through the real world handlers and hooks.
const O = require('../load.js');
const assert = require('assert');
const T = O.DATA.T;
const w = new O.World({ offline: true });
const sid = w.connect(() => {});
w.handle(sid, { op: 'hello' }); w.handle(sid, { op: 'create', name: '점수' });
const ch = Object.values(w.state.chars)[0], sess = w.sessionOf(ch.id);
const alloc = (stat, n) => w.handle(sid, { op: 'alloc', stat, n });
const num = (x) => Math.round(x * 100) / 100;

// ---- stat points: +4 per level, also across a multi-level jump ----
ch.level = 1; ch.exp = 0; ch.points = 0;
assert.strictEqual(O.prog.addExp(ch, O.stats.expToNext(1) + O.stats.expToNext(2) + O.stats.expToNext(3)), 3);
assert.deepStrictEqual([ch.level, ch.points], [4, 3 * T.pointsPerLevel]);

// ---- alloc: +0.1 per point, over-asking is clamped to the points left, the sheet and the client view follow ----
const hp0 = O.derive.sheet(ch).maxHP; sess.dirty = false;
alloc('VIT', 1); alloc('VIT', 50);
assert.deepStrictEqual([ch.stats.VIT, ch.points, ch.statSpent.VIT], [2.2, 0, 12]);
assert.ok(sess.dirty, 'client is told to refresh');
const view = w.charView(ch);
assert.deepStrictEqual([view.points, view.stats.VIT], [0, 2.2]);
assert.ok(view.sheet.maxHP > hp0, 'allocated VIT raises max HP');
alloc('VIT', 1); assert.strictEqual(ch.stats.VIT, 2.2, 'no points left, nothing happens');
alloc('HP', 1); alloc('__proto__', 1); assert.strictEqual(ch.points, 0, 'not a stat');

// ---- malformed client input changes nothing (NaN used to poison points, 0.5 point bought +0.1) ----
ch.points = 20; ch.stats.STR = 1; ch.statSpent = {};
['abc', 0.5, -3, {}, []].forEach(bad => alloc('STR', bad));
assert.deepStrictEqual([ch.points, ch.stats.STR, ch.statSpent.STR], [20, 1, undefined]);
assert.strictEqual(O.prog.allocStat(ch, 'STR', NaN), 0);
alloc('STR', 2.9); assert.deepStrictEqual([ch.points, ch.stats.STR], [18, 1.2], 'fractions round down to whole points');

// ---- the 100.0 cap ----
ch.points = 50; ch.stats.DEX = 99.5; alloc('DEX', 10);
assert.deepStrictEqual([ch.stats.DEX, ch.points], [100, 45]);
alloc('DEX', 10); assert.deepStrictEqual([ch.stats.DEX, ch.points], [100, 45], 'at the cap nothing is spent');

// ---- skill proficiency: +0.2 per cast, +0.2 per skill hit (x2 on bosses), nothing for basic attacks ----
w.changeMap(ch, 'r1_2'); // a safe town, where reclass is allowed
ch.job = 'warrior'; ch.level = 30; ch.or = 100000; ch.unlocked.warrior = ch.unlocked.lanceman = 1; ch.skillProf = {}; ch.frozenProf = {};
const inst = w.instances[ch.sub], av = inst.avatars[ch.id], sk = O.DATA.skills.find(s => s.id === 'warrior.a1');
const prof = () => ch.skillProf['warrior.a1'] || 0;
let p = prof(); inst.hooks.onCast(inst, av, sk, O.skillparse.get(sk)); assert.strictEqual(num(prof() - p), 0.2);
const mob = { id: 'm1', name: '허수아비', grade: 1, boss: false };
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

// ---- death: level, points and stats reset, skill proficiency keeps 90% ----
ch.skillProf = { 'warrior.a1': 100, 'warrior.a2': 33.33 }; ch.points = 7; ch.stats.VIT = 50;
O.prog.applyDeath(ch);
assert.deepStrictEqual([ch.skillProf['warrior.a1'], ch.skillProf['warrior.a2'], ch.points, ch.stats.VIT, ch.level], [90, 30, 0, T.statStart, 1]);
console.log('ALL POINTS OK');
