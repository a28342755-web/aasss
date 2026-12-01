const O = require('../load.js');
const assert = require('assert');
const w = new O.World({ offline: true });
const inbox = []; const sid = w.connect(m => inbox.push(m));
w.handle(sid, { op: 'hello' }); w.handle(sid, { op: 'create', name: '탐험가' });
const ch = Object.values(w.state.chars)[0];
const step = (n) => { for (let i = 0; i < n; i++) w.tick(1 / 30); };
function setTime(pred) { // shift the world clock until pred(clock) holds
  for (let off = 0; off < 200 * 86400000; off += 5 * 60000) { const c = O.time.now(Date.now() + off); if (pred(c)) { O.time.offset = off; w.clock = O.time.now(); return c; } }
  throw new Error('no time');
}
const msgs = () => inbox.filter(m => m.t === 'msg').map(m => m.text);
// --- Sylvania night spirit herbs + fairy
setTime(c => c.phase === 'night' && c.season === 'spring');
w.changeMap(ch, 'r2_2'); step(3);
let inst = w.instances['r2_2'];
const types = inst.extraNodes.map(n => n.type);
assert(types.filter(t => t === 'spiritherb').length === 2 && types.includes('fairy'), 'sylvania night nodes ' + types);
const fairy = inst.extraNodes.find(n => n.type === 'fairy'); const av = inst.avatars[ch.id]; av.x = fairy.x; av.y = fairy.y;
w.handle(sid, { op: 'interact', kind: 'node', id: fairy.id });
assert(ch.buffs.some(b => b.src === 'fairy'), 'fairy buff');
console.log('sylvania night OK');
// day: nodes vanish
setTime(c => c.phase === 'day'); step(3);
assert(!inst.extraNodes.some(n => n.timed), 'timed nodes removed by day');
// --- winter frozen hidden zone
setTime(c => c.season === 'winter' && c.phase === 'day');
w.changeMap(ch, 'r3_4'); step(3); inst = w.instances['r3_4'];
const fz = inst.extraNodes.find(n => n.type === 'frozen'); assert(fz, 'frozen node in winter');
const a2 = inst.avatars[ch.id]; a2.x = fz.x; a2.y = fz.y; a2.end = 999;
const p0 = ch.counters.pioneer || 0;
w.handle(sid, { op: 'interact', kind: 'node', id: fz.id });
assert((ch.counters.pioneer || 0) === p0 + 1, 'frozen explore');
console.log('winter frozen zone OK');
// --- Katabra crust-active rockfall
const rnd = Math.random; let calls = 0;
w.changeMap(ch, 'r9_2'); inst = w.instances['r9_2']; step(2);
assert(O.regionTime.rockfall(inst.sub, w.clock), 'winter = crust active');
Math.random = () => 0.0001; inst.emitted = [];
const emit0 = inst.emit; const seen = []; inst.emit = (e) => { seen.push(e); emit0.call(inst, e); };
w.tick(1 / 30); Math.random = rnd;
assert(seen.some(e => e.txt === '⚠ 낙석!'), 'rockfall warning');
console.log('rockfall OK');
// --- black market night discount (Katabra silence)
const bm = O.DATA.world.npcs.find(n => O.content.shopFor(n) === 'black' && O.DATA.world.subregions.find(s => s.id === n.sub).realm === 'katabra');
w.changeMap(ch, bm.sub);
setTime(c => c.phase === 'day'); inbox.length = 0; w.handle(sid, { op: 'dlg', npc: bm.id, opt: 'shop' });
const dayP = inbox.find(m => m.t === 'ui' && m.kind === 'shop').items[0].price;
setTime(c => c.phase === 'night'); inbox.length = 0; w.handle(sid, { op: 'dlg', npc: bm.id, opt: 'shop' });
const nightP = inbox.find(m => m.t === 'ui' && m.kind === 'shop').items[0].price;
assert(nightP < dayP, 'black market night discount ' + dayP + ' -> ' + nightP);
console.log('black market', dayP, '->', nightP);
// --- Thalassia tide relief
const deep = O.DATA.world.subregions.find(s => s.realm === 'thalassia' && (s.env || []).some(e => e[0] === 'pressure'));
const cDay = setTime(c => c.phase === 'day' && c.season === 'spring'); const lDay = O.env.active(deep, cDay).filter(e => e.type === 'pressure').map(e => e.level)[0] || 0;
const cDawn = setTime(c => c.phase === 'dawn' && c.season === 'spring'); const lDawn = O.env.active(deep, cDawn).filter(e => e.type === 'pressure').map(e => e.level)[0] || 0;
assert(lDawn === lDay - 1, 'tide relief ' + lDay + '->' + lDawn);
console.log('tide relief OK', deep.name, lDay, '->', lDawn);
// --- chests: thief in a dungeon, rune chest for runic decipherer, atlantis opens all
const dsub = O.DATA.world.subregions.find(s => s.kind === 'dungeon' && !/유적|고대|렐리아|아틀란|룬/.test(s.name));
delete w.instances[dsub.id]; w.changeMap(ch, dsub.id); inst = w.instances[dsub.id];
let chest = inst.extraNodes.find(n => n.type === 'chest'); assert(chest, 'dungeon chest');
ch.job = 'thief'; ch.lockpickUntil = Date.now() + 15000; w.refresh(ch);
const a3 = inst.avatars[ch.id]; a3.x = chest.x; a3.y = chest.y; a3.hp = a3.st.maxHP;
Math.random = () => 0.01; w.handle(sid, { op: 'interact', kind: 'node', id: chest.id }); Math.random = rnd;
assert(!inst.extraNodes.includes(chest) && ch.counters.chest_open === 1, 'thief opened chest');
const rsub = O.DATA.world.subregions.find(s => /dungeon|boss/.test(s.kind) && /유적|고대|렐리아|아틀란|룬/.test(s.name));
delete w.instances[rsub.id]; w.changeMap(ch, rsub.id); inst = w.instances[rsub.id];
chest = inst.extraNodes.find(n => n.type === 'runechest'); assert(chest, 'rune chest');
const a4 = inst.avatars[ch.id]; a4.x = chest.x; a4.y = chest.y;
inbox.length = 0; w.handle(sid, { op: 'interact', kind: 'node', id: chest.id });
assert(inst.extraNodes.includes(chest) && msgs().some(t => /룬 결계/.test(t)), 'rune chest locked for thief');
const n = O.worldEvents.openLocked(w, ch, inst);
assert(n === 1 && inst.secretOpenUntil > Date.now(), 'atlantis opened rune chest + secret doors');
console.log('chests OK');
// --- secret passages
const hubMap = O.mapgen.build('r1_2');
const anySecret = O.DATA.world.subregions.map(s => O.mapgen.build(s.id)).filter(m => m.portals.some(p => p.secret));
assert(anySecret.length > 10, 'secret portals exist: ' + anySecret.length);
const m2 = anySecret.find(m => m.portals.some(p => p.secret && p.back));
w.changeMap(ch, m2.id); inst = w.instances[m2.id];
const pi = m2.portals.findIndex(p => p.secret && p.back), sp = m2.portals[pi];
const a5 = inst.avatars[ch.id]; a5.x = sp.x; a5.y = sp.y; a5.dead = false;
ch.shortcutPass = 0; inst.secretOpenUntil = 0;
const fac = O.DATA.world.regions.find(r => r.id === m2.sub.region).faction; O.rep.ensure(ch).fac[fac] = 0;
inbox.length = 0; w.handle(sid, { op: 'portal', idx: pi });
assert.strictEqual(ch.sub, m2.id, 'blocked at stage 0');
w.give(ch, 'map_treasure', 1);
w.handle(sid, { op: 'portal', idx: pi });
assert.strictEqual(ch.sub, sp.to, 'treasure map opens the safe-zone shortcut');
console.log('secret passage OK', m2.sub.name, '->', O.mapgen.build(sp.to).sub.name);
// --- shadow blade night bonus & Aerion star season MP
setTime(c => c.phase === 'night');
assert.strictEqual(O.regionTime.avatar({ realm: 'erdeon' }, w.clock, 'shadow_blade').dmg, 15);
assert.strictEqual(O.regionTime.avatar({ realm: 'aerion' }, w.clock, 'archmage').mpRegen >= 0, true);
console.log('ALL REGION OK');
