// What a skill does lasts as long as its text says: every one of them is cast in the real world, beside a party member and two monsters that cannot move, and what is really there is timed until it is over.
const assert = require('assert'), O = require('../load'), real = Date.now; let shift = 0; Date.now = () => real() + shift;
let seed = 7; Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
while (O.time.now().phase !== 'day') O.time.offset += 60000; const noon = O.time.now(); O.time.now = () => noon; // always the same hour: at night fear and blindness last longer
const w = new O.World({ offline: false, persist: { load: () => null, save() {} } }), FIELD = 'r1_1', X = 67, map = O.mapgen.build(FIELD), skill = id => O.DATA.skills.find(s => s.id === id);
const [A, B] = ['쓰는이', '곁의이'].map(name => { const sid = w.connect(() => {}); w.handle(sid, { op: 'hello', key: 'key-' + name }); w.handle(sid, { op: 'create', name, look: {} }); const c = w.state.chars[w.sessions[sid].charId];
  c.level = 300; c.stats.VIT = c.stats.STR = c.stats.INT = 300; c.or = 1e7; w.refresh(c); w.changeMap(c, FIELD, 'left'); return c; });
A.party = B.party = A.id; w.tick(0.05); const I = w.instances[FIELD], av = c => w.avatarOf(c); I.hooks.refuse = null;
function scene(id, grade) { // the two of them as new, the caster in the job of the skill
  A.job = id.split('.')[0]; A.buffs = []; B.buffs = []; w.refresh(A); const a = av(A), b = av(B); [a, b].forEach(x => Object.assign(x, { x: X - (x === b), y: map.surfAt(X) - 0.01, vx: 0, vy: 0, facing: 1, party: A.id, buffs: [], status: {}, passives: [], periodic: [], shield: 0, shieldUntil: 0, stealthUntil: 0,
    undyingUntil: 0, invulnUntil: 0, briefUntil: 0, rhythm: null, mimic: false, dead: false, cds: {}, castUntil: 0, pendingCast: null, upkeep: null, rage: 999, ki: 999, stackCount: 0, dodgeUntil: 0, atkReadyAt: 0, mp: 1e6, end: 1e6, hp: x.st.maxHP * (x === a ? 0.5 : 0.05) }));
  [I.zones, I.projectiles, I.timers, I.monsters, I.drops].forEach(l => { l.length = 0; }); I.summons = I.summons.filter(x => x.partner);
  return [a, b].concat([1.6, 3].map(d => { const m = O.sim.spawnMonster(I, { x: X + d, y: map.surfAt(X + d), species: I.sub.monsters[0], grade: grade || 2 }, { minion: true }); Object.assign(m, { hp: 1e12, maxHp: 1e12, postureMax: 1e12, aggressive: false, ccDur: 1, ccRes: 0, atk: 0, cls: Object.assign({}, m.cls, { stationary: true }) }); return m; }));
}
const cast = (id, fx) => O.sim.act(I, A.id, { type: 'skill', id, startX: av(A).x - (fx.dash || 0) }), r2 = v => Math.round(v * 100) / 100;
function time(id, grade) { // {what is there: for how many seconds}, and how often it strikes and heals
  const [a, b, m] = scene(id, grade), fx = O.skillparse.get(skill(id)), on = {}, struck = {}, healed = {}, t0 = I.time, emit = I.emit; let n = 0, more = true;
  I.emit = e => { if (e.t === 'dmg' && e.id === m.id && !e.dot) struck[r2(I.time)] = 1; if (e.t === 'heal' && e.id === B.id) healed[r2(I.time)] = 1; emit(e); };
  const see = (k, left) => { on[k] = left > 45 ? Math.max(on[k] || 0, left) : (on[k] || 0) + 0.05; if (left < 45) more = true; }, sums = (who, l, now) => { const s = {}; l.forEach(x => { if (!x.until || x.until > now) { const e = s[x.key] || (s[x.key] = [0, 0]); e[0] = x.key === 'slow' ? Math.max(e[0], x.v) : e[0] + x.v; e[1] = Math.max(e[1], (x.until || Infinity) - now); } }); for (const k in s) see(who + k + ' ' + r2(s[k][0]), s[k][1]); };
  assert(cast(id, fx).ok, id + ' can be used');
  while (more && n++ < 1000) {
    a.passives = []; b.passives = []; a.periodic = []; a.combatUntil = b.combatUntil = 0; w.tick(0.05); const now = I.time; more = n < 70 || I.timers.length > 0;
    [['me ', a], ['ally ', b]].forEach(([q, x]) => { sums(q, x.buffs, now); ['shield', 'stealth', 'brief', 'undying', 'invuln'].forEach(k => { if (x[k + 'Until'] > now) see(q + k + (k === 'shield' ? ' ' + Math.round(x.shield / x.st.maxHP * 100) : ''), x[k + 'Until'] - now); }); if (x.rhythm && x.rhythm.until > now) see(q + 'rhythm', 1); });
    sums('foe ', m.debuffs, now); for (const k in m.status) see('foe ' + k, 1); I.zones.forEach(z => see('zone', z.until - now)); I.summons.forEach(s => { if (!s.partner) see('pet', s.until - now); });
    if (n === 40) A.buffs.forEach(x => { on['sheet ' + x.key + ' ' + x.v] = Math.round((x.until - Date.now()) / 1000); });
  }
  I.emit = emit; on.blows = Object.keys(struck).length; on.heals = Object.keys(healed).length; return on;
}

// ---- read off the texts by hand. me, ally, foe: who has it and how much of it; sheet: what the character carries; blows, heals: how many times
const TEXT = `
bard.a1: ally moveSpd 15=12, ally mpRegen 25=12        | playwright.a3: ally crit 10=12, foe weaken -0.15=12       | painter.a2: ally evade 18=10, foe acc -0.25=10
dancer.a1: ally atkSpd 15=10, ally crit 12=10          | survivalist.a1: me envRes 50=20, me endRegen 30=20       | pathfinder.a2: ally moveSpd 40=15
gardener.a2: ally envRes 40=15, heals=15               | guide.a3: ally moveSpd 25=15, heals=15                   | constable.a1: me moveSpd 20=20
soul_bounder.a1: ally dmgTaken -10=20                  | nomad_archive.a1: me Rpct 18=12                          | nomad_archive.a3: ally moveSpd 22=12, foe 둔화=0
echo_locator.a1: foe 약점 스캔=12                      | echo_locator.a2: foe R -0.2=6                            | scout.a3: ally moveSpd 25=12
armorer.a3: me dmgTaken -12=15                         | shadow_puppeteer.a1: pet=30                              | asura.a3: me atkSpd 25=10
plague_lord.a1: foe 역병=8, foe R -0.2=8, blows=8      | plague_lord.a2: foe slow 0.3=7, foe 부식=7, blows=7      | sage.a1: foe slow 0.4=5, blows=5
exorcist.a2: foe slow 0.35=6, blows=6                  | elementalist.a1: foe 화상=8                              | sickler.a1: foe 출혈=6, foe 맹독=6
sickler.a2: foe slow 0.5=4                             | wizard.a2: foe slow 0.4=3, foe 빙결=2                    | monk.a3: foe evade -0.25=3
fencing_master.a1: foe weaken -0.2=3.5                 | jeweler.a3: foe 실명=2.5, foe acc -0.35=2.5              | beast_master.a3: me atkSpd 30=10, me moveSpd 20=10, foe weaken -0.15=6
automaton_master.a2: pet=8                             | illusion_trickster.a3: foe acc -0.3=8, foe taken 0.15=6  | alchemist.a2: foe R -0.15=5, foe 빙결=1.8
oracle.a1: ally evade 25=8                             | grappler.a2: foe 기절=1.8, foe slow 0.35=5, foe weaken -0.2=5 | mimic.a2: foe 속박=1.8, foe 출혈=5
ring_master.a1: foe 기절=3.5, foe taken 0.12=3.5       | ring_master.a2: foe 속박=2.5                             | manhunter.a3: foe 시야 차단=5, foe 침묵=3
inquisitor.a2: foe 침묵=3.5, foe 속박=3.5              | blade_dancer.a3: me evade 40=2.5                         | phalanx.a2: me dmgTaken -45=3
bound_archer.a2: me evade 35=1.5                       | tempest_blade.a3: me evade 45=2.2                        | counter_puncher.a2: me aggro 200=2.5
phalanx.a1: blows=4                                    | storm_archer.a3: zone=4, blows=8                         | purifier.a3: blows=8
dimension_rift.a2: blows=5                             | sky_spear.a2: foe slow 0.4=3, zone=3                     | sky_spear.a3: foe 기절=1.8
alchemy_hunter.a1: foe R -0.2=6                        | alchemy_hunter.a2: foe 기절=1.8                          | alchemy_hunter.a3: ally evade 25=6, heals=6
phantom.a3: me stealth=3, me dmgDealt 20=3, pet=8      | bard.a3: ally rhythm=10                                  | music_master.a1: ally cd -18=10, ally rhythm=10
librarian.a2: foe 침묵=3                               | librarian.a3: ally brief=12                              | gardener.a3: foe 수면=2, foe 둔화=0
memory_eater.a3: foe 공포=2.5, foe R -0.15=3           | dancer.a2: foe 매혹=2.5, foe 혼란=2.5, me aggro -35=5    | nightmare.a2: foe 수면=3, foe weaken -0.2=0
hunter.a1: foe 속박=2.5, foe 출혈=4                    | trapper.a1: foe 빙결=2                                   | glitch_artist.a3: foe 에어본=1.5
warlord.a1: foe 공포=2.5, foe weaken -0.2=0            | warlord.a2: ally dmgDealt 18=8                           | warlord.a3: foe 공포=2
chronomancer.a1: foe 시간 정지=3.5, foe slow 0.6=0     | archmage.a1: foe 화상=5, zone=5                          | archmage.a2: foe 빙결=2.5
firefighter.a1: zone=12                                | firefighter.a3: ally dmgTaken -50=3                      | purifier.a1: foe 화상=5
fossil_researcher.a3: foe 출혈=5, foe R -0.15=5        | siege_architect.a1: pet=8                                | chaos_waker.a1: zone=120, foe weaken 0.25=49
master_architect.a2: me shield 130=20                  | sculptor.a1: me shield 100=12                            | squire.a2: foe R -0.15=3
guardian.a2: foe slow 0.3=4                            | holy_knight.a2: ally Rpct 15=8, heals=8                  | holy_knight.a3: foe weaken -0.15=5
templar.a1: ally Rpct 20=6, heals=6                    | priest.a1: heals=6                                       | saint.a1: heals=10
nature_guardian.a1: heals=10, pet=20                   | dreamwalker.a3: heals=12                                 | warlock.a2: foe 저주=8, foe weaken -0.18=8, blows=8
inspector.a2: foe R -0.2=6, foe weaken -0.15=6         | counselor.a3: foe weaken -0.18=4                         | overlord.a3: foe 기절=2.5, foe taken 0.15=6
striker.a3: foe taken 0.1=3                            | desperate_charger.a2: me crit 20=2                       | scout.a1: foe evade -0.3=10, foe critTaken 0.1=10
bulwark.a2: ally Rpct 15=10                            | crusader.a1: ally dmgDealt 20=12                         | strategist.a1: ally dmgDealt 10=8, ally Rpct 12=8
bandit_king.a3: ally dmgDealt 12=15                    | sharpener.a1: me dmgDealt 8=600                          | runic_decipherer.a2: ally statusRes 20=300
tycoon.a3: sheet craftGreat 1.5=1800                   | playwright.a2: sheet exp 8=900                           | mayor.a1: sheet exp 10=1800
archmage.a3: sheet skillS 25=10, sheet cast -35=10     | warlock.a3: sheet skillS 22=6                            | muskrat.a2: sheet sell 8=20
farmer.a1: sheet rare 12=30                            | squire.a3: me aggro 300=5                                | spellblade.a3: zone=4`;
const wrong = [], check = (id, on, list) => list.split(', ').forEach(q => { const [k, v] = q.trim().split('='), got = on[k] || 0; if (Math.abs(got - v) > (k === 'blows' || k === 'heals' ? 0 : 0.35 + v * 0.01)) wrong.push(`${id} ${k}: ${v} written, ${r2(got)} real`); });
const lines = {}; TEXT.split(/[|\n]/).forEach(l => { const [id, list] = l.trim().split(/: (.*)/); if (list) lines[id] = list; });

// ---- all of them: nothing stays longer than the longest time its text names, or than is usual when it names none. The beasts of menagerie.a1 go on biting, a companion's stay is 25 s
const ids = O.DATA.skills.map(s => s.id).filter(id => O.skillparse.get(skill(id)).active);
ids.forEach(id => {
  const s = skill(id), on = time(id); let most = 0; ((s.cast || '').replace(/(시전|경직|무적)\s*[\d.]+\s*초/g, '') + ' ' + s.detail).replace(/(\d[\d,]*(?:\.\d+)?)\s*(초|분)(?!당)/g, (q, v, u) => { most = Math.max(most, v.replace(/,/g, '') * (u === '분' ? 60 : 1)); });
  for (const k in on) { const most1 = Math.max(most, /^sheet/.test(k) ? (most ? 0 : 600) : k === 'pet' ? 25 : /^foe/.test(k) ? 5 : 10); if (!/^(blows|heals)$/.test(k) && id !== 'menagerie.a1' && on[k] < Infinity && on[k] > most1 * 1.02 + 0.35) wrong.push(`${id} ${k}: ${most1} at most, ${r2(on[k])} real`); }
  if (lines[id]) check(id, on, lines[id]);
});
assert.strictEqual(Object.keys(lines).length, 111); assert.deepStrictEqual(wrong, []); console.log('  ' + ids.length + ' skills timed, ' + Object.keys(lines).length + ' against their texts');

// ---- what the text gives to bosses only, instead of a hold
for (const [id, list] of [['chronomancer.a1', 'foe slow 0.6=4'], ['warlord.a1', 'foe weaken -0.2=6, foe 공포=0'], ['nightmare.a2', 'foe weaken -0.2=4, foe 수면=0'], ['memory_eater.a3', 'foe 공포=0'], ['gardener.a3', 'foe 수면=0']]) check(id, time(id, 3), list);
assert.deepStrictEqual(wrong, []);

// ---- and in between: a place lets go of those who leave it, blows stop with the one who sends them, a short hold never cuts a longer one, an ill that is renewed goes on working at its own pace
const run = s => { for (let i = 0; i < Math.round(s * 20); i++) w.tick(0.05); }, sum = (x, key) => O.combat.modSum(x, key, I.time), use = (id, grade) => { const all = scene(id, grade); assert(cast(id, O.skillparse.get(skill(id))).ok); return all; };
let [a, b, m] = use('bulwark.a2'); run(2); assert.deepStrictEqual([sum(a, 'Rpct'), sum(b, 'Rpct')], [15, 15], 'once, not once for the skill and once for the place'); b.x += 20; run(1.3); assert.deepStrictEqual([sum(a, 'Rpct'), sum(b, 'Rpct')], [15, 0]);
[a, b, m] = use('sage.a1'); run(1.5); assert(m.debuffs.some(d => d.key === 'slow' && d.until > I.time)); m.x += 20; run(1.3); assert(!m.debuffs.some(d => d.until > I.time) && !m.status['둔화'], 'free again outside');
[a, b, m] = use('storm_archer.a3'); run(1.2); a.dead = true; const hp = m.hp; run(2); assert.strictEqual(m.hp, hp); a.dead = false;
[a, b, m] = scene('monk.a3'); O.combat.applyStatus(I, m, '기절', 3, a); O.combat.applyStatus(I, m, '기절', 1, a); assert(Math.abs(m.status['기절'].until - I.time - 3) < 0.01);
let bled = 0; const emit = I.emit; I.emit = e => { if (e.t === 'dmg' && e.dot) bled++; emit(e); }; for (let i = 0; i < 20; i++) { O.combat.applyStatus(I, m, '출혈', 6, a, { dot: 0.2 }); run(0.2); } I.emit = emit; assert(bled >= 3, 'bled ' + bled + ' times in 4 s');

// ---- what the character carries counts on the sheet until its time is over, and no longer; what is on the avatar goes along through a portal
scene('archmage.a3'); assert.strictEqual(av(A).st.skillS, 0); cast('archmage.a3', {}); run(1.1); assert.strictEqual(av(A).st.skillS, 25); cast('archmage.a3', {}); assert.strictEqual(A.buffs.length, 2, 'used again it is renewed, not doubled');
shift += 10e3; run(1.1); assert.deepStrictEqual([A.buffs.length, av(A).st.skillS], [0, 0]);
use('bard.a1'); run(2); w.changeMap(B, 'r1_2', 'left'); const left = av(B).buffs.find(x => x.key === 'moveSpd').until - w.instances[B.sub].time; assert(Math.abs(left - 10.35) < 0.1, 'what is left of the twelve seconds, not ' + left); w.changeMap(B, FIELD, 'left');

// ---- passives that come after certain skills (5, 4 and 8 s, looked at a second after the button): from the end of their cast, only after these, and for those near when it is a performance
const after = (id, key) => { const [x, y] = scene(id); w.refresh(A); cast(id, O.skillparse.get(skill(id))); run(1); const of = z => z.buffs.filter(q => /p\d$/.test(q.src) && q.key === key && q.until > I.time).map(q => q.v + ' ' + Math.round(q.until - I.time)); return [of(av(A)), of(y)]; };
assert.deepStrictEqual([after('sword_saint.a1', 'crit'), after('sword_saint.a3', 'crit')], [[['15 4'], []], [[], []]]); assert.deepStrictEqual(after('weapon_master.a2', 'atkSpd'), [['15 3'], []]); assert.deepStrictEqual(after('master_prima_donna.a3', 'moveSpd'), [['20 7'], ['20 7']]);

// ---- 안식의 가호: from a hotelier or a night at the inn, it holds for a real day and for one death
const day = c => Math.abs(c.innBuffUntil - Date.now() - 86400e3) < 5000; use('hotelier.a2'); run(1); assert(day(A) && day(B)); A.innBuffUntil = 0; O.handlers.rest.call(w, A, {}); assert(day(A));
const die = () => { A.or = 1000; O.handlers._death.call(w, A, I, null); return A.or; }; assert.deepStrictEqual([die(), die()], [50, 0]);
console.log('skill times OK'); process.exit(0);
