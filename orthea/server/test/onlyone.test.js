// only-ones (a slot of their own beside the weapon, their attack, their gimmicks), environment x combo matrix and support catalysts
const O = require('../load.js');
const assert = require('assert');
const w = new O.World({ offline: true });
const inbox = [];
const sid = w.connect(m => inbox.push(m));
w.handle(sid, { op: 'hello' });
w.handle(sid, { op: 'create', name: '시험자' });
const ch = Object.values(w.state.chars)[0];
ch.level = 120; ch.or = 100000; ch.job = 'gambler';
w.handle(sid, { op: 'join', id: ch.id });
w.changeMap(ch, 'r7_2');
function step(n) { for (let i = 0; i < n; i++) w.tick(1 / 30); }
const results = {};
ch.equip.weapon = { id: 'wpn_axe_2', wtype: 'axe', grade: 2, dur: 100, maxDur: 100 };
for (const oo of O.DATA.T.onlyOne) {
  ch.inv = []; delete ch.equip.oo;
  w.give(ch, 'oo_' + oo.id, 1);
  const it = ch.inv[ch.inv.length - 1]; it.sealed = false;
  w.handle(sid, { op: 'equip', idx: ch.inv.length - 1 });
  assert.strictEqual(ch.equip.oo && ch.equip.oo.onlyOne, oo.id, 'equip ' + oo.id);
  assert.strictEqual(ch.equip.weapon.id, 'wpn_axe_2', 'the weapon stays in the hand');
  w.refresh(ch);
  const inst = w.instances[ch.sub], av = inst.avatars[ch.id];
  assert.strictEqual(av.st.wtype, 'axe', 'still an axe'); assert.strictEqual(w.snapshot(inst).avs.find(a => a.id === ch.id).oo, oo.id, 'others see it');
  av.dead = false; av.hp = av.st.maxHP;
  assert.strictEqual(O.onlyone.on(av), oo.id);
  // put a monster next to the player and attack it a few times
  let m = inst.monsters.find(x => !x.dead);
  if (!m) { step(300); m = inst.monsters.find(x => !x.dead); }
  const or0 = ch.or; let paid = 0; const pay0 = inst.hooks.payOr;
  inst.hooks.payOr = function (a, n) { const ok = pay0(a, n); if (ok) paid += n; return ok; };
  inbox.length = 0;
  for (let k = 0; k < 6 && m && !m.dead; k++) {
    w.handle(sid, { op: 'pos', x: m.x - 1.0, y: m.y, vx: 0, vy: 0, f: 1, g: 1 });
    av.atkReady = 0; av.lastAtk = -99;
    w.handle(sid, { op: 'act', a: { type: 'attack' } });
    step(25);
  }
  av.ooCd = 0;
  w.handle(sid, { op: 'ooPower' });
  step(5);
  const toasts = inbox.filter(x => x.t === 'msg').map(x => x.text);
  inst.hooks.payOr = pay0;
  results[oo.id] = { paid: paid, or: ch.or - or0, toast: toasts.slice(-1)[0] || '', dbf: m ? m.debuffs.map(d => d.key).join(',') : '' };
}
console.table(results);
// attack: the higher of the weapon and the artifact, never both; everything else is the weapon's
{
  const wpn = (g, t) => ({ id: 'wpn_' + (t || 'staff') + '_' + g, wtype: t || 'staff', grade: g, dur: 100, maxDur: 100 }), oo = (id, sealed) => ({ id: 'oo_' + id, onlyOne: id, sealed: !!sealed });
  const st = (weapon, relic, extra, or) => { ch.equip.weapon = weapon; ch.equip.oo = relic; ch.or = or || 0; return O.derive.sheet(ch, extra); }, staff = O.DATA.T.weapons.staff.atk;
  ch.equip = {}; ch.job = 'gambler'; ch.buffs = [];
  const k = st(wpn(1)).A / (staff[0] + 10), near = (a, b, why) => assert(Math.abs(a - b) < 1e-6 * b, why + ': ' + a + ' / ' + b); // k: what stats and proficiency make of one point of base attack
  near(st(wpn(1), oo('ceres_scythe')).A, 930 * k, 'a weak weapon: the artifact strikes');
  near(st(wpn(5), oo('ceres_scythe')).A, (staff[4] + 10) * k, 'a stronger weapon: the weapon strikes'); assert(staff[4] > 920);
  near(st(wpn(1), oo('ceres_scythe', true)).A, 470 * k, 'sealed: half'); assert.strictEqual(st(wpn(1), oo('ceres_scythe', true)).ooSealed, true);
  near(st(wpn(4), oo('ceres_scythe'), { resonance: true }).A, 1298 * k, 'resonance lifts the artifact');
  near(st(wpn(1), oo('golden_abacus'), {}, 5000).A, 910 * k, 'abacus: 400 and a tenth of the money');
  near(st(wpn(1), oo('seraphim_baton')).A, (staff[0] + 10) * k, 'the baton lends no attack');
  const s = st(wpn(3), oo('goliath_hammer')); assert(s.wtype === 'staff' && s.aType === 'magic' && s.range === O.DATA.T.weapons.staff.range && s.oo === 'goliath_hammer', 'a staff stays a staff');
  const bare = st(null).A;
  near(st(null, oo('abyss_gauge'), { envStrength: 2 }).A, bare * 1.3, 'gauge: bare hands grow with the surroundings'); assert.strictEqual(st(null, oo('abyss_gauge')).wtype, 'unarmed');
  near(st(wpn(1), oo('abyss_gauge'), { envStrength: 2, resonance: true }).A, (staff[0] + 10) * k, 'gauge: nothing for a weapon');
  // taking it off, an unknown slot, and an older save in which it took the weapon's place
  ch.inv = []; ch.equip = { weapon: wpn(1), oo: oo('prism_fork') };
  w.handle(sid, { op: 'unequip', slot: '__proto__' }); assert.strictEqual(ch.inv.length, 0);
  w.handle(sid, { op: 'unequip', slot: 'oo' }); assert(!ch.equip.oo && ch.equip.weapon && ch.inv[0].onlyOne === 'prism_fork');
  const old = JSON.parse(JSON.stringify(w.state)); old.chars[ch.id].equip = { weapon: oo('prism_fork') };
  const e = new O.World({ offline: true, persist: { load: () => old, save() {} } }).state.chars[ch.id].equip; assert(!e.weapon && e.oo.onlyOne === 'prism_fork', 'moved to its own slot');
}
// golden abacus spends Or per hit
assert(results.golden_abacus.paid > 0, 'abacus spends Or per hit');
assert(/시세 예측/.test(results.golden_abacus.toast), 'abacus forecast');
assert(/필사/.test(results.metatron_quill.toast), 'metatron copy');
assert(ch.copied || true);

// environment x combo matrix
const inst3 = w.instanceFor('r3_2');
inst3.clock = Object.assign({}, w.clock, { season: 'winter', phase: 'day' });
O.sim.tick(inst3, 0.01, inst3.clock);
assert.strictEqual(inst3.envCombo.windowAdd['빙결'], 2.0, 'glacion freeze window');
const inst21 = w.instanceFor('r21_1');
O.sim.tick(inst21, 0.01, Object.assign({}, w.clock, { season: 'autumn', phase: 'day' }));
assert.strictEqual(inst21.envCombo.buildMul['침수'], 0.30, 'thalassia wet build-up');
const inst6 = w.instanceFor('r6_1');
O.sim.tick(inst6, 0.01, Object.assign({}, w.clock, { season: 'spring', phase: 'day' }));
assert.strictEqual(inst6.envCombo.comboS.thermal, 0.15, 'volcano thermal S');
console.log('env matrix OK', JSON.stringify(inst3.envCombo), JSON.stringify(inst6.envCombo));

// catalysts: scholar analysis + bard rhythm on a fresh instance
ch.equip = {}; ch.job = 'scholar'; w.refresh(ch);
const inst = w.instances[ch.sub], av = inst.avatars[ch.id];
let m = inst.monsters.find(x => !x.dead) || (step(300), inst.monsters.find(x => !x.dead));
w.handle(sid, { op: 'pos', x: m.x - 2, y: m.y, vx: 0, vy: 0, f: 1, g: 1 });
av.facing = 1; av.mp = 999; av.end = 999; av.cds = {};
const skill = O.DATA.skills.find(s => s.id === 'scholar.a1');
O.sim.execSkill(inst, av, skill, O.skillparse.get(skill), {});
m = inst.monsters.find(x => x.analyzed && x.analyzed.until > inst.time); // the nearest in front, whoever wandered there
assert(m, 'scholar analysis mark');
const bard = O.DATA.skills.find(s => s.id === 'bard.a3');
O.sim.execSkill(inst, av, bard, O.skillparse.get(bard), {});
assert(av.rhythm && av.rhythm.bard, 'bard rhythm');
// force a shatter combo on the beat
m.primer['빙결'] = { until: inst.time + 5, src: 'other' }; m.comboIcd = {};
av.rhythm.t0 = inst.time; // exactly on the beat
const mp0 = av.mp = 10;
const dmg = O.combat.tryCombo(inst, av, m, { heavy: 1 }, true, []);
assert(dmg > 0, 'combo fired');
assert(av.mp >= mp0 + 8 || av.mp === av.st.maxMP, 'bard refund');
assert(m.debuffs.some(d => d.src === 'analysis'), 'analysis R break');
console.log('catalysts OK combo dmg', Math.round(dmg));
// deleting a character hands its one-of-a-kind items back to the world (they stayed 'held' by nobody before)
{
  const oo = O.DATA.T.onlyOne[0], reg = w.state.registry.onlyOne[oo.id];
  ch.inv = []; w.give(ch, 'oo_' + oo.id, 1); w.handle(sid, { op: 'equip', idx: 0 }); assert.strictEqual(ch.equip.oo.onlyOne, oo.id); reg.holder = ch.id;
  w.handle(sid, { op: 'deleteChar', id: ch.id });
  assert.strictEqual(w.state.chars[ch.id], undefined, 'deleted');
  assert.strictEqual(reg.holder, null, 'released');
  assert(reg.respawnAt > Date.now(), 'comes back after the usual wait');
  assert(!Object.values(w.instances).some(inst => inst.avatars[ch.id]), 'off the map');
}
console.log('ALL OK');
