// Town guards: they come together with their warning, hunt the wanted one and nobody else, and go when it is settled.
const assert = require('assert'), O = require('../load');
const W = O.DATA.world, regions = O.util.byId(W.regions), towns = W.subregions.filter(s => s.kind === 'safe'), HOME = 'r1_2', w = new O.World({ offline: false, persist: { load: () => null, save() {} } });
function player(name) {
  const box = [], sid = w.connect(m => box.push(m)); w.handle(sid, { op: 'hello', key: 'key-' + name }); w.handle(sid, { op: 'create', name: name, look: {} });
  const ch = w.state.chars[w.sessions[sid].charId];
  return { ch, box, op: m => w.handle(sid, m), av: () => w.avatarOf(ch), says: re => box.filter(m => m.t === 'msg' && re.test(m.text)).length, hurt: id => box.some(m => m.t === 'evt' && m.list.some(e => e.t === 'hurt' && e.id === (id || ch.id))) };
}
const A = player('수배자'), B = player('행인'), facOf = id => regions[W.subregions.find(s => s.id === id).region].faction, rep = (v, id) => { O.rep.ensure(A.ch).fac[facOf(id || HOME)] = v; };
const guards = id => w.instances[id || HOME].monsters.filter(m => m.guard && !m.dead), WARN = /경비병이 당신을 노린다/;
const run = (s, keep) => { for (let i = 0; i < s * 20; i++) { if (keep) { A.av().st.maxHP = 1e6; Object.assign(A.av(), { hp: 1e6, undyingUntil: Infinity }); } w.tick(0.05); } }; // keep: A stands it all, and is not taken either
const mayor = W.npcs.find(n => n.sub === HOME), talk = () => O.handlers._talk.call(w, A.ch, mayor), kill = () => guards().forEach(m => w.instances[HOME].killMonster(m, A.av()));

// ---- every town, from both sides: text and guards together, on its ground, in view; they strike the wanted one, never the passer-by or the passer-by's hired hand
O.companions.add(w, B.ch, O.DATA.jobs.jobs.find(j => j.id === 'warlord' || j.kind === 'combat')); const hand = B.ch.companions[0].id;
towns.forEach(t => ['left', 'right'].forEach(side => {
  rep(-5000, t.id); w.changeMap(A.ch, t.id, side); w.changeMap(B.ch, t.id, side); run(1); assert.strictEqual(guards(t.id).length + A.says(WARN), 0, t.name + ': distrusted, not wanted');
  rep(-5001, t.id); w.changeMap(A.ch, t.id, side); run(0.05); const g = guards(t.id), map = w.instances[t.id].map;
  assert.deepStrictEqual([g.length, A.says(WARN)], [2, 1], t.name); g.forEach(m => assert(m.name === '경비병' && m.x > 1 && m.x < map.w - 1 && Math.abs(m.x - A.av().x) < 12 && Math.abs(m.y - map.surfAt(m.x)) < 0.5, t.name));
  run(8, true); assert(A.hurt(), t.name + ': they strike'); assert(!B.hurt() && !B.hurt(hand) && g.every(m => !m.dmgBy[hand] && m.target === A.ch.id), t.name + ': nobody else is in it'); assert.strictEqual(guards(t.id).length, 2);
  A.box.length = B.box.length = 0;
}));

// ---- they follow all over the town and do not heal on the way; one group at a time; nothing to be earned by them
rep(-10000); A.ch.rep.npc[mayor.id] = -10000; w.changeMap(A.ch, HOME, 'left'); A.op({ op: 'pos', s: 'r1_1', x: 167, y: 34 }); run(0.1); let g = guards(); assert(g.every(m => m.x < 20), 'a word still on its way from the place just left does not lead them astray'); g.forEach(m => { m.hp = 5000; m.lastCombat = w.instances[HOME].time; }); A.av().x = 70; run(20, true); assert(g.every(m => Math.abs(m.x - 70) < 4 && m.hp <= 5000), 'no shaking them off');
talk(); talk(); assert.strictEqual(guards().length, 2); const exp = [A.ch.exp, A.ch.level, A.ch.or]; kill(); assert.deepStrictEqual([A.ch.exp, A.ch.level, A.ch.or, w.instances[HOME].drops.length], exp.concat(0)); run(5); assert.strictEqual(guards().length, 0, 'beaten is beaten');
talk(); assert.strictEqual(guards().length, 2, 'till somebody calls for them'); assert(!g.includes(guards()[0]));

// ---- they leave with the one they came for, and meet that one again next time; whoever has just got up again is let go
w.changeMap(A.ch, 'r1_1'); assert.strictEqual(guards().length, 0, 'the passer-by keeps an empty street'); w.changeMap(A.ch, HOME, 'left'); run(0.1); assert.strictEqual(guards().length, 2);
A.av().hp = 0; w.instances[HOME].killPlayer(A.av(), guards()[0]); run(1); A.box.length = 0; A.op({ op: 'respawn' }); run(30); assert.deepStrictEqual([A.ch.sub, guards().length, A.says(WARN), A.says(/마을을 떠나자/), A.av().dead], [HOME, 0, 0, 1, false]);
talk(); assert.strictEqual(guards().length, 2); w.changeMap(A.ch, 'r1_1'); w.changeMap(A.ch, HOME, 'left'); run(0.1); assert.strictEqual(guards().length, 2);

// ---- falling this low while in town brings them, and making up for it sends them away: also for somebody caught stealing, whatever the reputation
rep(0); run(0.1); assert.strictEqual(guards().length, 0); A.box.length = 0; O.rep.change(A.ch, { fac: facOf(HOME) }, -9000); run(0.1); assert.deepStrictEqual([guards().length, A.says(WARN)], [2, 1]);
rep(0); run(0.1); O.handlers._crime.call(w, A.ch, 'crime'); run(1); assert.strictEqual(guards().length, 2); A.ch.or = 100000; O.handlers._atone.call(w, A.ch); run(1); assert.deepStrictEqual([guards().length, A.ch.bounty], [0, 0]);
console.log('guards tests OK');
