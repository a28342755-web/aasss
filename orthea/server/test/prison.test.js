// The prisons (prison system plan): who is taken alive, what it costs, the days inside, and the way out by the front door. Breaking out is in breakout.test.js.
const assert = require('assert'), O = require('../load.js'), { world } = require('./jailkit.js');
const T = O.DATA.T, R = T.prison, C = O.content, MIN = 60000, { w, player, run, phase, sit, near } = world();

// ---- the sentence: what they are caught for, or how low they stand; the fine grows within its band; again within a day costs half as much more each time
const A = player('갑'), B = player('을'), a = A.ch, b = B.ch, fac = 'union', stand = (c, v) => { O.rep.ensure(c).fac = { [fac]: v }; };
const law = (v, crime, extra) => { stand(a, v); a.crime = crime ? { grade: crime, at: Date.now() } : null; Object.assign(a, { record: null, fugitive: 0 }, extra); const s = O.prison.sentence(w, a, 'r7_p', crime || 1); return [s.grade, s.left / 60, s.fine]; };
assert.deepStrictEqual(law(-3000, 1), [1, 10, 300]);
assert.deepStrictEqual(law(-5001), [2, 25, 500]); assert.deepStrictEqual(law(-7500), [2, 25, 1000]);
assert.deepStrictEqual(law(-7501), [3, 50, 1500]); assert.deepStrictEqual(law(-10000), [3, 50, 3000]);
assert.deepStrictEqual(law(0, 2), [2, 25, 500]); assert.deepStrictEqual(law(-6000, 3), [3, 50, 1500]); assert.deepStrictEqual(law(0, 0, { fugitive: 1 }), [3, 50, 1500], 'whoever broke out before');
assert.deepStrictEqual(law(0, 1, { record: { times: [Date.now() - 1000] } }), [1, 15, 450]); assert.deepStrictEqual(law(0, 1, { record: { times: [Date.now() - 1000, Date.now() - 2000, Date.now() - 25 * 3600000] } }), [1, 22.5, 675]);
stand(a, 0); O.rep.ensure(a).fac.black_market = -9000; assert.strictEqual(O.civic.worstStage(a), 0, 'what outlaws think of someone is no crime'); Object.assign(a, { record: null, fugitive: 0, crime: null });

// ---- guards take alive: at a tenth of a life the blow ends in chains, not in death. A beast's blow kills as ever
const hitBy = (P, m, share) => { const av = P.av(); av.st.maxHP = 1e5; av.hp = av.st.maxHP * share; av.invulnUntil = av.hitInvulnUntil = av.st.evade = 0; O.combat.hitPlayer(w.instances[P.ch.sub], m, av, {}); };
w.changeMap(a, 'r1_2'); w.changeMap(b, 'r1_2'); Object.assign(a, { or: 1200, bank: 5000 });
w.give(a, 'mat_ore_2', 7); w.give(a, 'con_bandage', 3, { hot: 1 }); w.give(a, 'mat_contraband', 2); w.give(a, 'oo_' + T.onlyOne[0].id, 1); w.state.registry.onlyOne[T.onlyOne[0].id].holder = a.id;
O.handlers._crime.call(w, a, 'theft', O.DATA.world.npcs.find(n => n.sub === 'r1_2')); run(0.1);
const guard = w.instances.r1_2.monsters.find(m => m.guard === a.id); assert(guard); assert.strictEqual(a.crime.grade, 1);
hitBy(A, guard, 0.5); assert(!A.av().taken); hitBy(A, guard, 0.09); assert(A.av().taken && !A.av().dead && A.av().hp >= 1, 'bound, not dead');
A.box.length = B.box.length = 0; A.op({ op: 'pos', x: 1, y: 1 }); A.op({ op: 'buy', npc: 'x' }); assert(A.av().x !== 1 && A.says(/손발이 묶여/), 'nothing to be done in chains'); const weapon = a.equip.weapon, fashion = a.equip.fashion;
const lv = a.level; run(2.2); assert.deepStrictEqual([a.sub, a.level, A.av().dead, !!A.av().taken], ['r7_p', lv, false, false]); assert.strictEqual(O.gaol.room(w.instances.r7_p.map, A.av().x, A.av().y), 'custody'); assert.strictEqual(A.av().hp, A.av().st.maxHP);
assert.deepStrictEqual([a.jail.grade, a.jail.fine, a.or, a.bank], [2, 500, 700, 5000], 'stolen goods on them make it worse; the purse pays first');
assert(!a.inv.length && !a.equip.weapon && a.equip.fashion === fashion && a.impound.equip.weapon === weapon, 'kept for them'); assert.deepStrictEqual(a.impound.inv.map(i => i.id).filter(i => /ore|bandage|contra|oo_/.test(i)), ['mat_ore_2'], 'what was stolen or smuggled is gone');
assert.strictEqual(a.impound.vault[0].onlyOne, T.onlyOne[0].id); assert(B.says(/암시장 소문/), 'word of the only-one gets round');

// ---- a fine beyond the purse comes from the bank, and the rest is worked off: 3 minutes for each 100 Or
const Z = player('병'), z = Z.ch; stand(z, -10000); Object.assign(z, { or: 40, bank: 1000 }); O.prison.jail(w, z, {}); assert.deepStrictEqual([z.jail.grade, z.or, z.bank, z.jail.owed, z.jail.left], [3, 0, 0, 1960, 50 * 60 + 20 * 180]);

// ---- time passes only while they play
let left = a.jail.left; run(5); near(left - a.jail.left, 5, 1.1); w.disconnect(A.sid); left = a.jail.left; run(5); assert.strictEqual(a.jail.left, left); A.back(); assert.strictEqual(a.sub, 'r7_p');

// ---- inside: no growth, no trade, no magic of travel, no fighting skills; a barrier over healing. Talk, party and the look of things stay
const grown = JSON.stringify([a.exp, a.profs, a.as, a.skillProf]); w.addExp(a, 500, 'x'); w.addProf(a, 'sword', 500, 3); O.prog.addAS(a, 'T02', 'heavyHit', 1); O.prog.addSkillProf(a, 'warlord.a1', 5);
assert.strictEqual(JSON.stringify([a.exp, a.profs, a.as, a.skillProf]), grown); assert.strictEqual(w.instances.r7_p.healMul, 0.7);
A.box.length = 0; ['teleport', 'guardian', 'ooPower'].forEach(op => A.op({ op, to: 'r1_2' })); assert.strictEqual(A.says(/결계/), 3); ['sell', 'bank', 'craft', 'mail', 'auction', 'house'].forEach(op => A.op({ op })); assert.strictEqual(A.says(/갇혀 있는 동안/), 6); assert.strictEqual(a.sub, 'r7_p');
a.job = 'warlord'; w.refresh(a); A.av().mp = 9999; A.op({ op: 'act', a: { type: 'skill', id: 'warlord.a1' } }); assert(A.says(/전투 기술/)); a.job = null; w.refresh(a);
b.job = 'dimension_rift'; w.changeMap(b, 'r7_p'); B.av().mp = 9999; B.op({ op: 'act', a: { type: 'skill', id: 'dimension_rift.a1' } }); assert(B.says(/이동 마법/), 'nor for visitors'); b.job = null; w.refresh(b);

// ---- labour: stamina for strokes, and every twenty of them a choice
const inst = w.instances.r7_p, at = type => { const n = inst.map.nodes.find(q => q.type === type || q.key === type); return n; }, use = (P, n) => { Object.assign(P.av(), { x: n.x, y: n.y - 0.01, vx: 0 }); P.op({ op: 'interact', kind: 'node', id: n.id }); };
const rnd = Math.random; Math.random = () => 0.5; use(A, at('gaolwork')); let e0 = A.av().end; run(0.1); near(e0 - A.av().end, 15, 1); assert.strictEqual(a.jail.work, 1);
for (let i = 0; i < 1200 && !a.jail.choice; i++) { w.tick(0.05); if (!A.av().toil && !a.jail.choice) { A.av().end = 100; use(A, at('gaolwork')); } } assert(a.jail.choice && A.last('dlg').opts.length === 3); run(3); assert.strictEqual(a.jail.work, 0, 'no more strokes before the choice is made');
left = a.jail.left; const pick = o => A.op({ op: 'dlg', npc: 'n_r7_p_chief', opt: o }); pick('jail:cut'); assert(left - a.jail.left >= 60 && left - a.jail.left <= 91); pick('jail:cut'); assert(left - a.jail.left <= 91, 'once'); a.jail.choice = 1; pick('jail:token'); assert.strictEqual(w.countItem(a, 'jail_token'), 1);
Math.random = () => 0.05; a.jail.work = 19; use(A, at('gaolwork')); run(2); assert(w.countItem(a, 'jail_spike') && w.countItem(a, 'jail_food'), 'one round in ten hides a tool'); Math.random = rnd; a.jail.choice = 0; A.av().toil = null;

// ---- the corrupt warder deals in tokens, at night
const go = (P, role) => { const n = inst.map.npcs.find(q => q.id === 'n_r7_p_' + role); Object.assign(P.av(), { x: n.x, y: n.y - 0.01 }); return n.id; };
w.give(a, 'jail_token', 4); phase('day'); let id = go(A, 'bent'); A.op({ op: 'interact', kind: 'npc', id }); assert.strictEqual(A.last('dlg').opts.length, 1); A.op({ op: 'dlg', npc: id, opt: 'jail:buy:jail_smoke' }); assert(!w.countItem(a, 'jail_smoke'));
phase('night'); A.op({ op: 'interact', kind: 'npc', id }); assert.strictEqual(A.last('dlg').opts.length, 4); A.op({ op: 'dlg', npc: id, opt: 'jail:buy:jail_smoke' }); A.op({ op: 'dlg', npc: id, opt: 'jail:buy:jail_plan' }); A.op({ op: 'dlg', npc: id, opt: 'jail:buy:jail_spike' }); assert.deepStrictEqual(['jail_smoke', 'jail_plan', 'jail_spike', 'jail_token'].map(k => w.countItem(a, k)), [1, 1, 2, 0], 'one, two and two tokens');

// ---- Kratos: food at night, a title and the way to the wreck, which only who was told can open
id = go(A, 'lost'); phase('day'); A.op({ op: 'interact', kind: 'npc', id }); assert(!a.flags.gaol_wreck); phase('night'); A.op({ op: 'interact', kind: 'npc', id }); assert(a.flags.gaol_wreck === 1 && a.titles.includes('감옥의 생쥐') && !w.countItem(a, 'jail_food'));

// ---- a letter to a broker: 1.2 times the basic fine from the account, and the goods come with the next night
phase('day'); use(A, at('gaolwindow')); assert(A.last('dlg').lines[0].includes('중범죄')); let bank = a.bank; pick('jail:slip:' + a.id); assert.strictEqual(A.last('dlg').opts.length, 4); pick('jail:slip:' + a.id + ':cloak'); assert.strictEqual(bank - a.bank, Math.round(a.jail.base * 1.2)); pick('jail:slip:' + a.id + ':key'); assert.strictEqual(bank - a.bank, Math.round(a.jail.base * 1.2), 'one at a time');
run(2); assert(!w.countItem(a, 'jail_cloak')); phase('night'); run(1.2); assert.strictEqual(w.countItem(a, 'jail_cloak'), 1); a.jail.parcel = { what: 'bribe', day: 0 }; run(1.2); assert(inst.gaol.crew[0].away > inst.time + 170 && inst.gaol.crew[1].away && !inst.gaol.crew[2].away, 'one shift looks away');

// ---- visitors: bail is twice the basic fine and frees at once, except for the worst; a counselor shortens a term once
w.changeMap(b, 'r7_p'); b.or = 5000; id = go(B, 'chief'); B.op({ op: 'interact', kind: 'npc', id }); assert(B.last('dlg').lines[1].includes('갑') && B.last('dlg').opts.some(o => o.id === 'jail:bail:' + a.id) && !B.last('dlg').opts.some(o => o.id.includes(z.id)));
b.job = 'counselor'; left = a.jail.left; B.op({ op: 'dlg', npc: id, opt: 'jail:hear:' + a.id }); near(a.jail.left, left * 0.8, 1); B.op({ op: 'dlg', npc: id, opt: 'jail:hear:' + a.id }); near(a.jail.left, left * 0.8, 1); assert.strictEqual(b.counters.mediate, 1);
B.op({ op: 'dlg', npc: id, opt: 'jail:bail:' + z.id }); assert(z.jail && b.or === 5000); a.jail.base = 500; stand(a, -6000); a.bounty = 900; B.op({ op: 'dlg', npc: id, opt: 'jail:bail:' + a.id }); assert.strictEqual(b.or, 4000);
assert.deepStrictEqual([a.jail, a.impound, a.sub, a.bounty, O.rep.fac(a, fac)], [null, null, 'r7_1', 0, -5000]); assert(a.equip.weapon === weapon && a.equip.oo.onlyOne === T.onlyOne[0].id && w.countItem(a, 'mat_ore_2') === 7 && !a.inv.some(i => /^jail_/.test(i.id)), 'everything back, and nothing of the prison');
near(A.av().x, O.mapgen.build('r7_1').portals.find(p => p.to === 'r7_p').x, 0.1);

// ---- the brand: dearer shops in town for an hour, a counselor halves it (a priest does it for money), and a memory eater wipes it off
near(a.brand - Date.now(), 60 * MIN, 5000); stand(a, 0); w.changeMap(a, 'r1_2'); const price = P => { P.box.length = 0; O.handlers._shopOpen.call(w, P.ch, { id: 'station_shop', name: '잡화점', title: '잡화점', type: '상인', faction: fac, sub: 'r1_2' }); return P.last('ui').data ? 0 : P.last('ui').mult; };
near(price(A) / price(B), 1.15, 0.001); w.changeMap(b, 'r1_2'); Object.assign(B.av(), { x: A.av().x, y: A.av().y }); b.stats.WIL = 60; B.op({ op: 'mediate', target: a.id }); near(a.brand - Date.now(), 30 * MIN, 5000);
const priest = O.DATA.world.npcs.find(n => /사제|신관/.test(n.title + n.name) && O.mapgen.build(n.sub).npcs.some(q => q.id === n.id)); w.changeMap(a, priest.sub); const pn = O.mapgen.build(priest.sub).npcs.find(q => q.id === priest.id); Object.assign(A.av(), { x: pn.x, y: pn.y }); a.or = 1000; A.op({ op: 'dlg', npc: priest.id, opt: 'jail:soothe' }); A.op({ op: 'dlg', npc: priest.id, opt: 'jail:soothe' }); near(a.brand - Date.now(), 15 * MIN, 5000); assert.strictEqual(a.or, 800);
w.changeMap(a, 'r1_2'); b.job = 'memory_eater'; b.or = 1000; a.party = b.party = b.id; w.refresh(a); w.refresh(b); Object.assign(B.av(), { x: A.av().x, y: A.av().y, mp: 9999 }); B.op({ op: 'act', a: { type: 'skill', id: 'memory_eater.a2' } }); run(3); assert.strictEqual(a.brand, 0); b.job = a.party = b.party = null; w.refresh(b);

// ---- the term served: the same, by itself
stand(z, -10000); O.rep.ensure(z).npc.x1 = -8000; z.jail.left = 1; run(2.5); assert.deepStrictEqual([z.jail, z.sub, O.rep.fac(z, fac), O.rep.npc(z, 'x1')], [null, 'r7_1', -5000, -5000]); assert(z.brand && z.record.times.length === 1);

// ---- an accident in the cell is nobody's death; a blow against a warder means solitary
stand(z, -6000); O.prison.jail(w, z, {}); Z.av().hp = 0; z.or = 77; inst.killPlayer(Z.av(), null); assert(!Z.av().dead && z.or === 77 && z.jail); left = z.jail.left; O.prison.subdue(w, w.instances.r7_p, Z.av(), { warder: 1 }); run(2.2); near(z.jail.left, left + 600, 4); assert.strictEqual(O.gaol.room(inst.map, Z.av().x, Z.av().y), 'solo'); z.jail.solo = Date.now() - 1; run(1.2); assert.strictEqual(O.gaol.room(inst.map, Z.av().x, Z.av().y), 'custody');

// ---- the mayor's ordinance: the fine up or down by a fifth, bail or none
stand(b, 9000); w.changeMap(b, 'r7_1'); const law0 = () => O.prison.sentence(w, a, 'r7_p', 1).fine; Object.assign(a, { record: null, crime: null }); stand(a, 0); B.op({ op: 'election', do: 'prison', fine: 20, bail: false }); assert.strictEqual(law0(), 300); w.state.mayors.r7 = { id: b.id, name: b.name, until: Date.now() + MIN };
B.op({ op: 'election', do: 'prison', fine: 90, bail: false }); assert.strictEqual(law0(), 360); assert(!O.prison.ruleOf(w, 'r7_p').bail && O.prison.ruleOf(w, 'r11_p').bail); B.op({ op: 'election', do: 'prison', fine: -20, bail: true }); assert.strictEqual(law0(), 240); B.op({ op: 'election', do: 'prison', fine: 0, bail: true });

// ---- hunters: no fighting among players, but whoever is snared by one of the three skills can be struck by that hunter, and taken at a tenth of a life for the bounty
const field = 'r1_3'; stand(a, -6000); a.bounty = 700; [a, b, z].forEach(c => { c.jail = null; w.changeMap(c, field); }); b.job = 'bounty_hunter'; b.level = 300; b.stats.STR = b.stats.DEX = 400; w.refresh(b); const fi = w.instances[field]; fi.monsters = [];
[[A, 40], [B, 38.8], [Z, 41]].forEach(([P, x]) => Object.assign(P.av(), { x, y: fi.map.surfAt(x) - 0.01, facing: 1, onGround: true })); w.tick(0.05); B.op({ op: 'act', a: { type: 'attack' } }); run(1); assert.strictEqual(A.av().hp, A.av().st.maxHP, 'no blow lands on a player');
B.av().mp = 9999; B.op({ op: 'act', a: { type: 'skill', id: 'bounty_hunter.a2' } }); run(0.8); assert(A.av().snareUntil > fi.time && Z.av().hp === Z.av().st.maxHP && !Z.av().snareUntil, 'the wanted one, not the bystander'); assert(!w.snapshot(fi).mons.length, 'the stand-in is not to be seen'); const hp = A.av().hp;
b.or = 0; const sec0 = w.state.security.r1 || 50; for (let i = 0; i < 400 && !A.av().taken; i++) { if (i % 20 === 0) { B.av().facing = 1; A.av().snareUntil = fi.time + 2; B.op({ op: 'act', a: { type: 'attack' } }); } w.tick(0.05); } assert(A.av().taken && A.av().hp > 0 && A.av().hp <= A.av().st.maxHP * 0.1 && hp > A.av().hp); assert.strictEqual(Z.av().hp, Z.av().st.maxHP);
run(2.3); assert.deepStrictEqual([a.sub, a.jail.grade, a.bounty, b.or, b.counters.arrest, w.state.security.r1], ['r7_p', 2, 0, 910, 1, sec0 + 5]); assert(!fi.monsters.some(m => m.quarry) || (run(1.2), !fi.monsters.some(m => m.quarry)));

// ---- the search at the gate: stand still and be let through, run and be hunted, carry contraband and be taken in
const srch = (goods, runs) => { z.jail = null; z.inv = []; z.crime = null; z.searchedAt = 0; stand(z, -3000); if (goods) w.give(z, 'mat_contraband', 1); Math.random = () => 0.1; w.changeMap(z, 'r1_2'); Math.random = rnd; assert(Z.av().search); run(1); if (runs) Z.av().x += 5; run(runs ? 0.2 : 5.1); const g = w.instances.r1_2.monsters.some(m => m.guard === z.id); O.worldEvents.dropGuards(w, z); return [g, z.crime && z.crime.grade]; };
assert.deepStrictEqual(srch(false, false), [false, null]); assert.deepStrictEqual(srch(false, true), [true, 1]); assert.deepStrictEqual(srch(true, false), [true, 2]); w.give(z, 'con_bandage', 1, { hot: 1 }); O.prison.launder(w, z); assert(!z.inv.some(O.prison.hot), 'laundered goods pass');
sit(); console.log('prison tests OK');
