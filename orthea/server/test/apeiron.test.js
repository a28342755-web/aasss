// The last boss (plan v2.6): its numbers, when it appears, the barrier and what breaks it, void stacks, the void floor, the closing field, the reward.
const O = require('../load.js'), assert = require('assert');
const A = O.apeiron, w = new O.World({ offline: true }), inbox = [], sid = w.connect(m => inbox.push(m));
w.handle(sid, { op: 'hello' }); w.handle(sid, { op: 'create', name: '원정대장' });
const ch = Object.values(w.state.chars)[0];
const step = n => { for (let i = 0; i < n; i++) w.tick(1 / 30); };
const near = (a, b, e, why) => assert(Math.abs(a - b) <= e, why + ': ' + a + ' (expected ' + b + ')');

// it waits until every other Grade 5 lair has been cleared
w.changeMap(ch, A.LAIR); step(120);
const inst = w.instances[A.LAIR], av = inst.avatars[ch.id];
const boss = () => inst.monsters.find(m => m.species === A.ID && !m.dead);
assert(!boss(), 'nobody has earned it yet'); assert.strictEqual(A.missing(ch).length, 5);
assert(inbox.some(m => /구덩이는 고요하다/.test(m.text || '')), 'the pit says who is still alive');
Object.keys(A.RAIDS).forEach(id => { ch.flags['g5:' + id] = 1; });
step(120);
const m = boss(); assert(m, 'it rises');

// numbers of the plan
assert.deepStrictEqual([m.maxHp, m.R, m.atk, m.strongMul, m.wipeMul, m.postureMax, m.groggyDur, m.ccRes], [42000000, 310, 6200, 3.3, 5.5, 3600, 4.5, 0.9]);
near(100 / (100 + m.R), 0.244, 0.001, 'share of a blow that gets through');
assert.strictEqual(A.threshold(inst, m, '화상', 1), 950); assert(!m.stationary, 'it walks');

// phase 1: the environment changes every 45 s, at the second level
const strong = () => { av.dead = false; av.hp = av.st.maxHP = 1e9; av.invulnUntil = 0; av.y = inst.map.base; };
const hit = d => O.combat.dealRaw(inst, av, m, d, {});
strong(); av.x = m.x - 8; m.target = av.id; m.threat[av.id] = 1; hit(1); step(2);
assert.strictEqual(inst.vo.phase, 1); const first = inst.vo.env; assert(first);
assert(inst.envList.some(e => e.type === first && e.level === 2)); inst.vo.at -= 45; step(1);
assert(inst.vo.env && inst.vo.env !== first, 'the next environment');
inst.vo.envOff = true; step(1); assert(!inst.vo.env, 'a guardian power clears it for the phase'); inst.vo.envOff = false;

// phase 2: void stacks, three of them hurt more and heal less; a cleanse takes them off
hit(m.hp - 0.6 * m.maxHp); step(1); assert.strictEqual(inst.vo.phase, 2);
for (let i = 0; i < 3; i++) { strong(); inst.vo.stackAt = 0; m.windup = null; step(1); }
assert.strictEqual(inst.vo.stacks[av.id].n, 3); step(1);
assert.strictEqual(O.combat.modSum(av, 'dmgTaken', inst.time), 30); assert.strictEqual(O.combat.modSum(av, 'healRecv', inst.time), -50);
A.cleanse(inst, av, false); assert.strictEqual(inst.vo.stacks[av.id].n, 2); A.cleanse(inst, av, true); assert(!inst.vo.stacks[av.id]);

// 50 %: the barrier goes up even if one blow would have gone far past the mark, and nothing gets through
hit(m.hp - 1); near(m.hp, 0.5 * m.maxHp, 1, 'stopped at the mark'); assert(inst.vo.barrier);
hit(1e7); near(m.hp, 0.5 * m.maxHp, 1, 'invincible');
// a void combo breaks it and leaves it reeling
O.combat.applyStatus(inst, m, '공허 잠식', 5, av); assert(m.primer['공허 잠식'], 'takes at once while the barrier stands');
O.combat.tryCombo(inst, av, m, {}, 'chaos_waker.a2', ['균열 반전']);
assert(!inst.vo.barrier); assert(m.groggyUntil > inst.time + 4, 'groggy 4.5 s');
// 30 %: left alone, ten seconds later it sings the wipe and the barrier goes with it
m.groggyUntil = 0; hit(m.hp - 1); near(m.hp, 0.3 * m.maxHp, 1, 'second mark'); assert(inst.vo.barrier);
let song = 0; const t0 = inst.time;
while (inst.vo.barrier && inst.time < t0 + 20) { strong(); inst.vo.faultAt = inst.time + 99; step(1); if (m.windup && m.windup.kind === 'wipe') song = song || inst.time - t0; }
near(song, 10, 0.2, 'the wipe begins'); near(inst.time - t0, 13, 0.3, 'and lands'); assert(av.hp < av.st.maxHP, 'it hurt');

// phase 3: the field closes in from both ends and the edge burns; blows come 20 % faster
hit(m.hp - 0.2 * m.maxHp); step(1); assert.strictEqual(inst.vo.phase, 3);
inst.vo.since -= 100; step(1); near(inst.vo.hi - inst.vo.lo, 24, 0.1, 'what is left of the field');
strong(); inst.vo.wipeAt = inst.vo.faultAt = inst.vo.gazeAt = inst.vo.addAt = inst.time + 99; m.windup = null; av.x = 3; inst.vo.burnAt = 0; const h0 = av.hp; step(1);
near(h0 - av.hp, 0.1 * av.st.maxHP, 0.01 * av.st.maxHP, 'the edge burns');

// the void floor: three footholds are safe, the ground is not
strong(); m.windup = null; m.atkCd = 0; av.x = 42; inst.vo.faultAt = 0; step(1);
const f = inst.vo.fault; assert(f && f.x.length === 3); assert.strictEqual(inst.map.get(Math.floor(f.x[1]), inst.map.base - A.TOP), O.mapgen.PLAT);
while (inst.time < f.at) { strong(); av.x = f.x[1]; step(1); }
strong(); av.x = f.x[1]; av.y = inst.map.base - A.TOP; av.vy = 0; inst.vo.burnAt = 0; const h1 = av.hp; step(3); assert.strictEqual(av.hp, h1, 'safe on a foothold');
av.x = f.x[1] + 4; av.y = inst.map.base; av.vy = 0; inst.vo.burnAt = 0; step(3); near((h1 - av.hp) / av.st.maxHP, 0.45, 0.02, 'the ground is death');
assert(A.refuge(inst, av) != null); while (inst.vo.fault) { strong(); step(1); }
assert(!inst.map.extra, 'the footholds go away');

// death: reward, title, and it rises again only by the same rule
strong(); av.x = m.x - 3; let exp = 0; const add = w.addExp; w.addExp = function (c, n) { exp += n; return add.apply(this, arguments); }; m.dmgBy = { [av.id]: 1e6 }; inst.vo.wipeAt = inst.time + 99; hit(m.hp + 1); step(2);
assert(m.dead); near(exp, 135e6, 14e6, 'EXP'); assert(!inst.vo && !inst.map.extra); assert(ch.flags['g5:' + A.LAIR]);
assert.strictEqual(ch.titles[0], '절대공허를 잠재운 자');
const or = inst.drops.filter(d => d.or).reduce((s, d) => s + d.or, 0); assert(or >= 3500 && or <= 5000, 'Or ' + or);
assert(inst.drops.some(d => d.item === 'mat_voidshard_5' && d.owner === ch.id));

// skills of the plan that answer it
const fx = id => O.skillparse.get(O.DATA.skills.find(s => s.id === id));
assert.strictEqual(fx('oracle.a2').invuln, 2.5); assert(fx('music_master.a2').party);
near(fx('bulwark.a1').mods.find(x => x.key === 'link').v, 25, 0, 'link');
console.log('apeiron ok');
