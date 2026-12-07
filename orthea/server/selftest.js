// Self-check of core formulas against the plan's own worked examples (v2.64 / v2.63). Run: node selftest.js
const O = require('./load.js');
const assert = require('assert');
const S = O.stats;
const E = (o) => Object.assign({ STR: 0, AGI: 0, DEX: 0, VIT: 0, END: 0, INT: 0, WIL: 0, SEN: 0, LUK: 0 }, o);
// effective stat brackets: 20 / 37 / 51 / 62 / 70, read on raw / 10 (raw stats run 1~999)
assert.deepStrictEqual([200, 400, 600, 800].map(S.eff), [20, 37, 51, 62]); assert.strictEqual(Math.round(S.eff(999)), 70);
// Max HP examples (523 / ~6,865 / 14,923 / 24,516)
assert.strictEqual(S.maxHP(10, E({ VIT: 10 })), 523);
assert.ok(Math.abs(S.maxHP(400, E({ VIT: 20 })) - 6865) <= 1);
assert.strictEqual(S.maxHP(999, E({ VIT: 10 })), 14923);
assert.strictEqual(S.maxHP(999, E({ VIT: 70 })), 24516);
// player defence R_p: tank 350
assert.strictEqual(S.playerR(130, E({ VIT: 70 }), 100), 350);
// attack A: Lv10 warrior ~150, Lv999 full-spec 4,532 (+-5)
assert.ok(Math.abs(S.attack({ weapon: { wtype: 'sword', grade: 1 }, E: E({ STR: 19, DEX: 19 }), profWeapon: 10 }) - 150) < 1);
assert.ok(Math.abs(S.attack({ weapon: { wtype: 'sword', grade: 5, great: true, soul: true }, sharpened: true, flat: 90, E: E({ STR: 70, DEX: 70 }), profWeapon: 100 }) - 4532) < 5);
// damage D = A*S*1000/(1000+10R): 150 x 1.55 vs R10 = 211
assert.strictEqual(Math.round(S.damage(150, 1.55, 10)), 211);
// EXP curve: Lv100 needs 416,869; cumulative to 999 ~ 9.53e9
assert.strictEqual(S.expToNext(100), 416869);
let cum = 0; for (let L = 1; L < 999; L++) cum += S.expToNext(L); assert.ok(Math.abs(cum / 1e9 - 9.53) < 0.02);
// proficiency cumulative 19,250 at 10Lv; death -10% rounded (80 -> 72)
assert.strictEqual(O.prog.cum(10), 19250);
const ch = { level: 5, exp: 0, points: 0, stats: { STR: 1, AGI: 1, DEX: 1, VIT: 1, END: 1, INT: 1, WIL: 1, SEN: 1, LUK: 1 }, profs: { sword: O.prog.cum(80) }, inv: [], equip: {} };
O.prog.applyDeath(ch); assert.strictEqual(O.prog.profLevel(ch, 'sword'), 72); assert.strictEqual(ch.level, 1);
// monster stats: G2 heavy (prism golem) HP 16,200 / R 60 / ATK 374
const st = O.monsters.statsFor(2, 2, 'heavy'); assert.deepStrictEqual([st.hp, st.R, st.atk], [16200, 60, 374]);
// combat EXP: G1 depth1 = 1,500 ; party of 4 = 40% each
assert.strictEqual(O.econ.combatExp(1, 1, false, 1, 0, 1), 1500);
assert.strictEqual(O.econ.combatExp(1, 2, false, 4, 0, 1), 1000);
// crafting caps: G1 base 90%, success never above 98%, great never above 15%
assert.strictEqual(O.econ.craftOdds(1, 0, 0).succ, 0.9);
assert.ok(O.econ.craftOdds(1, 100, 70, 0.5).succ <= 0.98 && O.econ.craftOdds(5, 100, 70, 0, 1).great <= 0.15);
// reputation stages
assert.deepStrictEqual([-6000, -3000, -1000, 0, 2000, 6000, 9500].map(O.rep.stageOf), [-3, -2, -1, 0, 1, 2, 3]);
// data completeness
assert.strictEqual(O.DATA.jobs.jobs.length, 185); assert.strictEqual(O.DATA.skills.length, 925);
assert.strictEqual(O.DATA.world.regions.length, 25); assert.strictEqual(O.DATA.T.onlyOne.length, 16); assert.strictEqual(O.DATA.T.combos.length, 12);
assert.strictEqual(Object.keys(O.DATA.unlocks).length, 65);
console.log('selftest OK');
