const O = require('../load.js');
const assert = require('assert');
const w = new O.World({ offline: true });
const inbox = []; const sid = w.connect(m => inbox.push(m));
w.handle(sid, { op: 'hello' }); w.handle(sid, { op: 'create', name: '시험' });
const ch = Object.values(w.state.chars)[0];
const msgs = () => inbox.filter(m => m.t === 'msg').map(m => m.text);
function cast(id) { const inst = w.instances[ch.sub], av = inst.avatars[ch.id]; const s = O.DATA.skills.find(x => x.id === id); inst.hooks.onSkillDone(inst, av, s, O.skillparse.get(s), 0); }
w.changeMap(ch, 'r1_2');
// appraiser self-appraisal (no fee)
ch.job = 'appraiser'; w.give(ch, 'oo_prism_fork', 1); const or0 = ch.or; cast('appraiser.a1');
assert(ch.inv.find(i => i.onlyOne === 'prism_fork').sealed === false && ch.or === or0, 'self appraise free');
ch.equip.oo = ch.inv.splice(ch.inv.findIndex(i => i.onlyOne === 'prism_fork'), 1)[0]; ch.equip.oo.sealed = true; cast('appraiser.a1'); assert.strictEqual(ch.equip.oo.sealed, false, 'also while worn');
// broker hidden black market UI
ch.job = 'broker'; inbox.length = 0; cast('broker.a1');
assert(inbox.some(m => m.t === 'ui' && m.kind === 'shop'), 'broker stall');
// jongleur tips (max 3/day/town)
ch.job = 'jongleur'; const o1 = ch.or; for (let i = 0; i < 5; i++) cast('jongleur.a3');
assert(ch.or > o1 && ch.or - o1 <= 24, 'jongleur tips capped ' + (ch.or - o1));
cast('jongleur.a2'); assert(w.instances[ch.sub].avatars[ch.id].fallImmuneUntil > 0, 'catch');
// tycoon: house + tax from another player's purchase, collection
ch.job = 'tycoon'; ch.or = 20000; w.handle(sid, { op: 'house', do: 'buy' });
assert(ch.house, 'house bought');
const s2 = w.connect(() => {}); w.handle(s2, { op: 'hello' }); w.handle(s2, { op: 'create', name: '손님' });
const B = Object.values(w.state.chars).find(c => c.name === '손님'); w.changeMap(B, ch.house.sub); B.or = 5000;
const shopNpc = O.DATA.world.npcs.find(n => n.sub === ch.house.sub && O.content.shopFor(n));
if (shopNpc) { const it = O.content.SHOPS[O.content.shopFor(shopNpc)][0]; w.handle(s2, { op: 'buy', npc: shopNpc.id, item: it, n: 3 }); }
const before = ch.or; cast('tycoon.a2');
console.log('tycoon tax collected', ch.or - before, shopNpc ? '(shop ' + shopNpc.name + ')' : '(no shop in house sub)');
cast('tycoon.a3'); assert(Object.values(w.state.prosper || {}).some(t => t > Date.now()), 'prosper');
cast('tycoon.a1');
// cartographer pass + constable tracker + thief lockpick
ch.job = 'cartographer'; cast('cartographer.a2'); assert(ch.shortcutPass > Date.now(), 'shortcut pass');
ch.job = 'constable'; inbox.length = 0; cast('constable.a1'); assert(msgs().some(t => /수배범/.test(t)), 'tracker');
ch.job = 'thief'; cast('thief.a2'); assert(ch.lockpickUntil > Date.now(), 'lockpick');
// livestock crime in a safe village
const safeWithLivestock = O.DATA.world.subregions.find(s => O.mapgen.build(s.id).nodes.some(n => n.type === 'livestock'));
if (safeWithLivestock) {
  w.changeMap(ch, safeWithLivestock.id); const inst = w.instances[ch.sub], av = inst.avatars[ch.id];
  const lv = inst.map.nodes.find(n => n.type === 'livestock'); av.x = lv.x - 0.8; av.y = lv.y; av.facing = 1; av.atkReady = 0;
  w.handle(sid, { op: 'act', a: { type: 'attack' } });
  const fac = O.DATA.world.regions.find(r => r.id === safeWithLivestock.region).faction;
  assert.strictEqual(O.rep.stageOf(O.rep.fac(ch, fac)), -3, 'livestock crime fixes Stage -3');
  console.log('livestock crime OK at', safeWithLivestock.name);
} else console.log('no safe sub with livestock nodes');
// poacher kill -> eco_restore; beast slaughter -> captain down / broker up after 15
const forest = O.DATA.world.subregions.find(s => s.kind === 'field' && s.realm === 'erdeon' && /forest/.test(s.theme));
w.changeMap(ch, forest.id); const fi = w.instances[forest.id];
const pm = O.civic.spawnPoacher(w, fi); pm.dmgBy[ch.id] = 1; pm.hp = 1;
O.combat.hitMonster(fi, fi.avatars[ch.id], pm, { S: 9, text: '베기' });
assert((ch.counters.eco_restore || 0) >= 1, 'poacher -> eco_restore');
// postman remote delivery: item + Or + letter, recipient collects
ch.job = 'postman'; ch.or = 500; w.give(ch, 'mat_herb_1', 3);
const hi = ch.inv.findIndex(i => i.id === 'mat_herb_1');
w.handle(sid, { op: 'mail', do: 'send', to: '손님', idx: hi, n: 2, or: 120, text: '안부 편지' });
assert(B.inbox && B.inbox.length === 1 && B.inbox[0].or === 120 && B.inbox[0].item.n === 2, 'mail queued');
const bOr = B.or; w.handle(s2, { op: 'mail', do: 'take', idx: 0 });
assert(B.or === bOr + 120 && w.countItem(B, 'mat_herb_1') >= 2 && B.inbox.length === 0, 'mail collected');
ch.job = 'thief'; inbox.length = 0; w.handle(sid, { op: 'mail', do: 'send', to: '손님', text: 'x' });
assert(msgs().some(t => /우체부만/.test(t)), 'non-postman cannot send');
console.log('ALL SKILL HOOKS OK');
