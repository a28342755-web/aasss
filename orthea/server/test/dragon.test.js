// The dragon tamer: the egg changes the job without asking, the dragon grows and starts over after a death, its skills and passives do what the plan says.
const assert = require('assert'), O = require('../load');
const JOB = 'dragon_tamer', T = O.DATA.T, box = [];
const w = new O.World({ offline: true, home: true }), sid = w.connect(m => box.push(m), true);
const op = m => w.handle(sid, m), run = (inst, s) => { for (let i = 0; i < s * 20; i++) O.sim.tick(inst, 0.05, w.clock); };
op({ op: 'create', name: '테이머', look: {} });
const ch = w.state.chars[w.sessions[sid].charId], prof = p => { ch.profs['job:' + JOB] = 50 * p * (p + 1) * (2 * p + 1) / 6; };
const inst = () => w.instances[ch.sub], av = () => w.avatarOf(ch), pet = () => inst().summons.filter(s => s.partner);
const step = () => O.worldEvents.instanceTick(w, inst(), 0.1);

// about one day in twenty has an egg, always in the sea and never in a town
let days = 0; const maps = {};
for (let d = 0; d < 20000; d++) { const n = O.dragon.nest(d); if (n) { days++; maps[n] = 1; } }
assert(days > 800 && days < 1200, days + ' eggs in 20000 days'); assert(Object.keys(maps).length > 24 && Object.keys(maps).every(k => /^r2[1-5]_/.test(k) && !/safe|raid/.test(O.mapgen.build(k).sub.kind)));

// walking into the egg is enough; there is only one
let day = Math.floor((Date.now() + O.time.offset) / T.time.dayMs); while (!O.dragon.nest(day)) { day++; O.time.offset += T.time.dayMs; }
w.changeMap(ch, O.dragon.nest(day)); step();
const egg = inst().extraNodes.find(n => n.type === 'egg'); assert(egg, 'the egg lies in its map');
av().x = egg.x + 3; av().y = egg.y; step(); assert.strictEqual(ch.job, null);
av().x = egg.x; step(); assert.strictEqual(ch.job, JOB); assert(!inst().extraNodes.some(n => n.type === 'egg')); step(); assert(!inst().egg);
assert(!box.some(m => m.t === 'offer'), 'no choice is offered');
run(inst(), 0.5); assert.deepStrictEqual(pet().map(s => s.name), ['에테르온 해츨링']);
assert.deepStrictEqual(av().skills, ['dragon_tamer.a1', 'dragon_tamer.a2', 'dragon_tamer.a3']);
assert.strictEqual(av().st.maxMP, O.stats.maxMP(ch.level, av().st.E, 'summon')); assert.strictEqual(T.mpGrowth.summon, 12);

// growth: level and proficiency together; the best two of the earlier actives stay, the player can choose others
ch.level = 100; prof(39); step(); assert.strictEqual(ch.dragon.stage, 1);
ch.skillProf = { 'dragon_tamer.a1': 71, 'dragon_tamer.a2': 90, 'dragon_tamer.a3': 80 };
prof(40); step(); assert.strictEqual(ch.dragon.stage, 2); assert.deepStrictEqual(ch.inherited, ['dragon_tamer.a2', 'dragon_tamer.a3']);
op({ op: 'dragonKeep', ids: ['dragon_tamer.a1', 'dragon_tamer.a1', 'knight.a1', 'dragon_tamer.a3', 'dragon_tamer.a2'] }); assert.deepStrictEqual(ch.inherited, ['dragon_tamer.a1', 'dragon_tamer.a3']);
assert.deepStrictEqual(av().skills, ['dragon_tamer2.a1', 'dragon_tamer2.a2', 'dragon_tamer2.a3', 'dragon_tamer.a1', 'dragon_tamer.a3']);
assert.strictEqual(av().st.resist.pressure, 0.5); assert.strictEqual(av().st.airSpd, 0.2);
run(inst(), 0.5); assert.deepStrictEqual(pet().map(s => s.name), ['에테르온 드레이크']);
ch.level = 300; prof(70); step(); assert.strictEqual(ch.dragon.stage, 3); assert.strictEqual(av().st.resist.all, 0.7); assert.strictEqual(av().st.resist.pressure, 0);

// no fall hurts it any more, and the environment 70 % less
const hp = av().hp; op({ op: 'fall', dist: 40 }); assert.strictEqual(av().hp, hp);

// blows: a stack of anger is +8 %, the last stage goes through 30 % of the armour, the purifying breath hits its two foes 25 % harder
const mon = sp => { const m = O.sim.spawnMonster(inst(), { x: av().x + 3, y: av().y, species: sp, grade: 4 }); m.eco = 'normal'; m.hp = m.maxHp = 1e12; m.R = 200; m.ccRes = 1; return m; };
const rnd = Math.random; Math.random = () => 0.999;
const blow = (m, hit) => O.combat.hitMonster(inst(), av(), m, Object.assign({ S: 1, text: '', attrs: {}, noCombo: true }, hit));
const same = (a, b, t) => assert(Math.abs(a / b - 1) < 0.005, t + ': ' + a / b);
av().ire = 0; // something may have struck the tamer before
const any = mon('m001'), own = blow(any, {}), arm = R => 1000 / (1000 + 10 * R);
same(blow(any, { partner: 3, summon: true }) / own, arm(140) / arm(200), 'partner goes through 30 %');
const breath = m => { O.dragon.begin(inst(), av(), { id: 'dragon_tamer3.a3' }, 0); return blow(m, { skill: 'dragon_tamer3.a3' }); };
same(breath(any) / own, 1.1 * arm(140) / arm(200), 'a breath carries +10 %');
av().ire = 0; for (let i = 0; i < 5; i++) O.dragon.hurt(av()); assert.strictEqual(av().ire, 3);
same(breath(any) / own, 1.1 * 1.24 * arm(140) / arm(200), 'three stacks'); same(breath(any) / own, 1.1 * arm(140) / arm(200), 'they are spent');
same(breath(mon('m367')) / breath(mon('m001')), 1.25, 'the corrupted dragon'); Math.random = rnd;

// flying: over whatever goes through the ground
ch.skillProf = {}; av().mp = av().st.maxMP; av().cds = {}; box.length = 0; inst().monsters.length = 0;
assert(O.sim.act(inst(), ch.id, { type: 'skill', id: 'dragon_tamer3.a2' }).ok); run(inst(), 0.3);
assert(box.some(m => m.t === 'power' && m.p === 'sky' && m.dur === 8)); assert(pet()[0].busy);
const foe = mon('m001'); assert.strictEqual(O.combat.hitPlayer(inst(), foe, av(), { mult: 1, kind: 'aoe' }), 0); inst().monsters.length = 0;

// prey its tamer has left behind is let go
mon('m001'); av().partnerDo = null; run(inst(), 1); av().x += av().x < 100 ? 40 : -40; run(inst(), 2); assert(Math.abs(pet()[0].x - av().x) < 5, 'it comes back'); inst().monsters.length = 0;

// a death: level 1 and a hatchling again, its strike 30 % stronger, the passives stay; it grows back at 30 and 100
ch.level = 300; O.handlers._death.call(w, ch, inst(), null); w.refresh(ch); assert.strictEqual(ch.job, JOB); assert.strictEqual(ch.level, 1);
assert.deepStrictEqual(ch.dragon, { stage: 1, best: 3, died: 1 }); assert.deepStrictEqual(ch.inherited, []); assert.strictEqual(O.derive.passiveSkills(ch).length, 6);
assert.strictEqual(O.prog.profLevel(ch, 'job:' + JOB), 63); ch.level = 29; step(); assert.strictEqual(ch.dragon.stage, 1); ch.level = 30; step(); assert.strictEqual(ch.dragon.stage, 2);
ch.level = 99; step(); assert.strictEqual(ch.dragon.stage, 2); ch.level = 100; step(); assert.strictEqual(ch.dragon.stage, 3);
console.log('dragon ok: ' + days + ' eggs in 20000 days');
