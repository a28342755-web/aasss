// The thirteen skills that speak of town guards do what they say: each one once with what it needs and once without; and a raid is held by guards that can be seen.
const assert = require('assert'), O = require('../load');
const W = O.DATA.world, regions = O.util.byId(W.regions), subs = O.util.byId(W.subregions), HOME = 'r1_2', FIELD = 'r1_1', w = new O.World({ offline: false, persist: { load: () => null, save() {} } });
function player(name) {
  const box = [], sid = w.connect(m => box.push(m)); w.handle(sid, { op: 'hello', key: 'key-' + name }); w.handle(sid, { op: 'create', name: name, look: {} });
  const ch = w.state.chars[w.sessions[sid].charId];
  return { ch, box, op: m => w.handle(sid, m), av: () => w.avatarOf(ch), says: re => box.filter(m => m.t === 'msg' && !m.quiet && re.test(m.text)).length, me: () => box.filter(m => m.t === 'snap').pop().me, saw: () => box.filter(m => m.t === 'snap').pop().snap };
}
const A = player('쓰는이'), B = player('곁의이'), facOf = id => regions[subs[id].region].faction, inst = p => w.instances[p.ch.sub], now = p => inst(p).time;
const run = (s, keep) => { for (let i = 0; i < Math.round(s * 20); i++) { (keep || []).forEach(p => { p.av().hp = p.av().st.maxHP; }); w.tick(0.05); } };
const rep = (p, v, id) => { O.rep.ensure(p.ch).fac[facOf(id || HOME)] = v; }, go = (p, id, x) => { w.changeMap(p.ch, id, 'left'); if (x) Object.assign(p.av(), { x, y: inst(p).map.surfAt(x) - 0.01, vx: 0, vy: 0 }); };
const learn = (p, id) => { p.ch.job = id.split('.')[0]; w.refresh(p.ch); };
function cast(p, id, wait) { // the skill as the page asks for it; what it cost and what the page was told
  learn(p, id); const av = p.av(); Object.assign(av, { mp: 9999, end: 9999, cds: {}, castUntil: 0, cancelOkAt: 0, atkReadyAt: 0 }); p.box.length = 0; const or = p.ch.or;
  p.op({ op: 'act', a: { type: 'skill', id } }); const told = p.box.filter(m => m.t === 'cast')[0] || {}, spent = [9999 - av.mp, 9999 - av.end, or - p.ch.or]; run(wait === undefined ? 1.2 : wait);
  return { spent, cd: told.cd, ready: !(av.cds[id] > now(p)) };
}
const free = r => assert.deepStrictEqual([r.spent, r.cd, r.ready], [[0, 0, 0], 0, true], 'refused: nothing is spent and the page has its cooldown back');
const ours = p => Object.values(inst(p).avatars).filter(a => a.guard), theirs = p => inst(p).monsters.filter(m => m.guard && !m.dead), foe = (p, dx, grade) => { const m = O.sim.spawnMonster(inst(p), { x: p.av().x + dx, y: inst(p).map.surfAt(p.av().x + dx), species: O.guards.KIND, grade: grade || 2 }, { minion: true }); m.hp = m.maxHp = 1e6; return m; };
const clear = p => { inst(p).monsters.length = 0; inst(p).zones.length = 0; O.guards.leave(inst(p), p.ch.id); }, buff = (av, src) => av.buffs.filter(b => b.src === src && b.until > now(A)).map(b => b.key + b.v).sort().join();
const phase = f => { const real = O.time.now; O.time.now = () => Object.assign(real.call(O.time), { phase: f, isNight: f === 'night' }); return () => { O.time.now = real; }; };
[A, B].forEach(p => { p.ch.level = 300; p.ch.stats.VIT = 300; p.ch.stats.STR = 100; p.ch.or = 1000; w.refresh(p.ch); });

// ---- 관할 구역 공무 명령: two guards who fight beside the caster for 20 s, and intruders made slower and weaker
go(A, FIELD, 60); go(B, FIELD, 64); clear(A); let m = foe(A, 5); cast(A, 'administrator.a3');
assert.strictEqual(ours(A).length, 2); assert.deepStrictEqual(m.debuffs.map(d => [d.key, d.v]).sort(), [['R', -0.15], ['slow', 0.25]]);
run(8, [A]); assert(ours(A).every(g => m.dmgBy[g.id] > 0), 'both strike'); assert(A.saw().avs.filter(a => a.gd === O.guards.KIND && a.n === '경비병').length === 2, 'the page is told what to draw');
m.hp = 1; run(3, [A]); assert.deepStrictEqual([m.dead, A.ch.counters['kill:' + m.species], B.ch.counters['kill:' + m.species]], [true, 1, undefined], 'what they kill is the caller\'s, not of somebody who only watches'); run(9, [A]); assert.strictEqual(ours(A).length, 0, 'twenty seconds are over');
cast(A, 'administrator.a3'); cast(A, 'administrator.a3'); assert.strictEqual(ours(A).length, 2, 'called again, they are not four'); inst(A).killPlayer(ours(A)[0], null); run(0.1); assert.strictEqual(ours(A).length, 1, 'they can fall');
go(A, HOME, 40); assert.strictEqual(Object.values(w.instances[FIELD].avatars).filter(a => a.guard).length, 0, 'they go with the one who called'); rep(A, -9000); run(0.1); cast(A, 'administrator.a3'); assert(!ours(A).length && A.says(/쫓기는 사람을 돕지 않는다/), 'none for the wanted'); rep(A, 0); run(0.1);

// ---- 호위 호출 신호탄: legs 18 % faster for 6 s, the party told where; guards only when somebody is after the caster
go(A, FIELD, 60); go(B, HOME); clear(A); A.ch.party = B.ch.party = A.ch.id; w.refresh(A.ch); B.box.length = 0; cast(A, 'trader.a3'); assert.strictEqual(A.me().ms, 0.18); assert.strictEqual(B.says(/쓰는이이\(가\) 호위를 부른다! 위치: 아그로스 평초원 60m 지점/), 1);
assert(!ours(A).length && A.says(/뒤쫓는 적이 없다/)); run(6); assert.strictEqual(A.me().ms, undefined); m = foe(A, 5); m.threat[A.ch.id] = 5; run(0.1); cast(A, 'trader.a3'); assert.strictEqual(ours(A).length, 2);
assert.deepStrictEqual(['blade_dancer.a1', 'phalanx.a2', 'charger.a3'].map(id => { A.av().buffs = []; cast(A, id, 1); return O.sim.haste(A.av(), now(A)); }), [0.1, 0, 0], 'a share of the speed, or a condition for it, is no boost'); A.ch.party = B.ch.party = null;

// ---- 경비 호루라기: guards are tougher near it, on either side, but not those who hunt the caster
go(A, HOME, 40); go(B, HOME, 44); clear(A); rep(B, -9000); run(0.1); assert.strictEqual(theirs(A).length, 2); theirs(A).forEach(g => { g.x = 45; }); cast(A, 'constable.a3'); assert(theirs(A).every(g => g.debuffs.some(d => d.key === 'R' && d.v === 0.18)));
theirs(A).forEach(g => { g.debuffs = []; g.x = 45; g.y = B.av().y; }); cast(B, 'constable.a3', 0.5); assert(theirs(A).every(g => !g.debuffs.some(d => d.v === 0.18))); rep(B, 0); run(0.1); go(A, FIELD, 60); clear(A); foe(A, 5); cast(A, 'administrator.a3'); ours(A).forEach(g => { g.x = A.av().x + 1; }); cast(A, 'constable.a3', 0.5); assert(ours(A).every(g => buff(g, 'constable.a3') === 'Rpct18'));

// ---- 위장 신분: they come, but know the face only from 9 m; 절대적 카리스마: they hold back for 4 s unless struck, and people think better of the singer
go(A, FIELD); learn(A, 'broker.p2'); rep(A, -9000); A.box.length = 0; go(A, HOME); run(4, [A]); assert.deepStrictEqual([theirs(A).length, A.says(/위장 신분 덕에/), A.says(/알아봤다/), theirs(A).filter(g => g.target).length], [2, 1, 0, 0]);
A.av().x = theirs(A)[0].x - 7; run(0.2, [A]); assert(theirs(A)[0].target === A.ch.id && A.says(/알아봤다/) === 1); A.av().x = 85; run(0.2, [A]); assert(!theirs(A).some(g => g.target) && A.says(/놓쳤다/) === 1);
go(A, FIELD); learn(A, 'master_prima_donna.p1'); go(A, HOME); run(3.8, [A]); assert(!theirs(A).some(g => g.target)); run(0.5, [A]); assert(theirs(A).every(g => g.target === A.ch.id)); go(A, FIELD); go(A, HOME); run(0.5, [A]); O.combat.hitMonster(inst(A), A.av(), theirs(A)[0], { S: 1, text: '' }); run(0.1, [A]); assert(theirs(A)[0].target);
const gain = id => { learn(A, id); rep(A, 0); w.repChange(A.ch, { fac: facOf(HOME) }, 100); return O.rep.fac(A.ch, facOf(HOME)); }; assert.deepStrictEqual([gain('warlord.p1'), gain('master_prima_donna.p1')], [100, 120]);

// ---- 완벽 의태: a chest without a name; unseen by monsters and guards, held from place to place, over by a blow, a dodge or too much speed
go(A, FIELD, 60); clear(A); cast(A, 'mimic.a1'); m = foe(A, 4); m.aggressive = true; run(2); const seen = () => w.snapshot(inst(A)).avs.filter(a => a.id === A.ch.id)[0]; assert(m.target === null && seen().mi && seen().n === '' && A.me().mi); rep(A, -9000); go(A, HOME); run(1); assert.deepStrictEqual([theirs(A).length, seen().mi], [0, 1], 'past the guards');
learn(B, 'constable.a1'); go(B, HOME, A.av().x + 1); O.civic.arrest(w, B.ch, A.ch.id); assert(B.says(/현상수배범이 아니다/)); cast(B, 'constable.a1'); assert(B.says(/수배범이/) && !B.says(/쓰는이/), 'not on the list'); A.av().atkReadyAt = 0; A.op({ op: 'act', a: { type: 'attack' } }); run(0.2, [A]); assert(!seen().mi && A.says(/정체가 드러났다/) && theirs(A).length === 2, 'and they come at once');
rep(A, 0); go(A, FIELD, 60); clear(A); cast(A, 'mimic.a1'); const pos = v => A.op({ op: 'pos', s: FIELD, x: A.av().x, y: A.av().y, vx: v, g: 1 }); pos(5.5 * A.av().st.moveSpd); assert(A.av().mimic); pos(5.5 * A.av().st.moveSpd * 1.2); assert(!A.av().mimic); cast(A, 'mimic.a1'); run(60); assert(A.says(/위장이 풀렸다/) && !A.av().mimic);

// ---- 은닉 암시장 개설 and 연막 거래 철수: a stall for outlaws that hides them, folded up by the smoke, gone after ten minutes
rep(A, 0); go(A, HOME, 40); clear(A); cast(A, 'broker.a1'); const stall = () => inst(A).extraNodes.filter(n => n.type === 'blackstall'), ui = p => p.box.filter(x => x.t === 'ui' && x.kind === 'shop').length, visit = p => { p.box.length = 0; p.op({ op: 'interact', kind: 'node', id: stall()[0].id }); };
assert(stall().length === 1 && ui(A) === 1); go(B, HOME, 41); B.av().safe = 0; visit(B); assert(!ui(B) && B.says(/고개를 젓는다/)); rep(B, -9000); visit(B); assert.strictEqual(ui(B), 1, 'an outlaw may buy'); run(1, [B]); assert(theirs(A).length === 2 && !theirs(A).some(g => g.target), 'guards do not see into it'); B.av().x = 46; run(0.2, [B]); assert(theirs(A).every(g => g.target === B.ch.id)); rep(B, 0); run(0.1);
cast(A, 'broker.a1'); assert.strictEqual(stall().length, 1, 'one at a time'); cast(A, 'broker.a3', 0.3); assert(!stall().length && !inst(A).zones.some(z => z.hide) && A.av().stealthUntil > now(A) && A.me().ms === 0.25 && O.skillparse.get(O.DATA.skills.find(s => s.id === 'broker.a3')).dash === 6);
cast(A, 'broker.a1'); stall()[0].until = Date.now() - 1; run(1.1); assert(!stall().length && !inst(A).zones.some(z => z.hide));

// ---- 범죄 목격담 삭제: a town forgets, for 200 Or, once a day
A.ch.party = B.ch.party = A.ch.id; w.refresh(A.ch); w.refresh(B.ch); const mayor = W.npcs.find(n => n.sub === HOME); go(A, FIELD); free(cast(A, 'memory_eater.a2')); go(A, HOME, 40); free(cast(A, 'memory_eater.a2')); assert(A.says(/지울 범죄 목격담이 없다/));
rep(B, -9000); B.ch.rep.npc[mayor.id] = -3000; B.ch.bounty = 700; go(B, HOME, 43); run(0.1, [B]); assert.strictEqual(theirs(A).length, 2); A.ch.or = 199; free(cast(A, 'memory_eater.a2')); assert(A.says(/오르가 모자라다/)); A.ch.or = 1000; assert.strictEqual(cast(A, 'memory_eater.a2').spent[2], 200);
assert.deepStrictEqual([B.ch.bounty, O.rep.stageOf(O.rep.fac(B.ch, facOf(HOME))), O.rep.stageOf(B.ch.rep.npc[mayor.id]), theirs(A).length], [0, -2, -1, 0]); free(cast(A, 'memory_eater.a2')); assert(A.says(/오늘 이미 먹었다/)); A.ch.party = B.ch.party = null; w.refresh(A.ch); w.refresh(B.ch); rep(B, 0); B.ch.rep.npc = {};

// ---- 평화의 아리아: for 12 s monsters below Grade 4 let everyone be and no crime is done; the great ones only strike more weakly; once in ten minutes at a place
go(A, FIELD, 60); go(B, FIELD, 62); clear(A); m = foe(A, 3); m.aggressive = true; run(2, [A, B]); assert(m.target); assert(cast(A, 'master_prima_donna.a1', 1).cd > 0); [A, B].forEach(p => { p.av().hp = 1; }); run(8); assert(!m.target && A.av().hp > 1 && !A.av().dead && !B.av().dead); assert.strictEqual(O.combat.hitPlayer(inst(A), m, B.av(), { mult: 1, kind: 'aoe' }), 0);
const boss = foe(A, 4, 4), blow = z => { const l = inst(A).zones; if (!z) inst(A).zones = []; let s = 0; for (let i = 0; i < 60; i++) { Object.assign(B.av(), { hp: 1e9, hitInvulnUntil: 0, dodgeUntil: 0, invulnUntil: 0 }); s += O.combat.hitPlayer(inst(A), boss, B.av(), { mult: 1, kind: 'aoe' }); } inst(A).zones = l; return s; }; const q = blow(1) / blow(0); assert(q > 0.6 && q < 0.9, 'about three quarters: ' + q);
A.box.length = 0; const goods = A.ch.inv.length; A.op({ op: 'steal', npc: W.npcs.find(n => n.sub === HOME && O.content.shopFor(n)).id }); assert(A.says(/나쁜 짓을 할 수 없다/) && !A.ch.bounty && A.ch.inv.length === goods); inst(A).monsters = [m]; run(5, [A, B]); assert(m.target, 'and after that all is as before'); free(cast(A, 'master_prima_donna.a1')); assert(A.says(/10분 뒤에/)); inst(A).ariaUntil = 0; assert(cast(A, 'master_prima_donna.a1').cd > 0);

// ---- 안전지대 경비 계약: by the houses of the town where a hotelier owns one nobody strikes and nobody is struck
go(A, HOME, 40); clear(A); const house = inst(A).map.stations.find(s => s.type === 'house').x; learn(B, 'hotelier.p2'); go(B, FIELD); run(1.5); assert(!inst(A).zones.length, 'not before one is bought'); B.ch.house = { sub: HOME, storage: [] }; run(1.5); assert.strictEqual(inst(A).zones.filter(z => z.ward).length, 1); Object.assign(A.av(), { x: house, y: inst(A).map.surfAt(house) - 0.01 }); learn(A, 'warlord.a1'); m = foe(A, 1); run(3); assert.strictEqual(A.av().hp, A.av().st.maxHP);
assert.strictEqual(O.combat.hitMonster(inst(A), A.av(), m, { S: 1, text: '' }), 0); A.av().x = 40; assert(O.combat.hitMonster(inst(A), A.av(), m, { S: 1, text: '' }) > 0); assert(O.combat.hitPlayer(inst(A), m, A.av(), { mult: 1, kind: 'basic' }) > 0); B.ch.house = null; run(3, [A]); assert(!inst(A).zones.length);

// ---- a raid, in a town of either strength: guards at both walls hold it by themselves; whoever struck a raider, or commanded, has a part in it
go(B, FIELD); const night = phase('night');
['r1_2', 'r3_5'].forEach(id => {
  learn(A, 'warlord.a1'); go(A, id, 48); clear(A); w.state.raids[id] = { next: 0, security: 100, warned: true }; run(0.5); const I = inst(A), R = I.raid, posts = () => ours(A).filter(g => g.post).map(g => g.post.x > 48 ? 1 : -1); assert.deepStrictEqual(posts().sort(), [-1, -1, 1, 1], id);
  A.box.length = 0; const hurt = () => ours(A).some(g => g.hp < g.st.maxHP); let some = false, waves = new Set(); for (let i = 0; i < 900 && I.raid; i++) { run(1); some = some || hurt(); waves.add(R.wave); if (i % 60 === 0) assert(I.monsters.filter(x => x.raid && !x.dead).every(x => x.x <= I.map.w * 0.28 + 0.1 || x.x >= I.map.w * 0.72 - 0.1), 'none gets in'); }
  assert(!I.raid && some && waves.size === 3, id + ': three waves fought and beaten: ' + waves.size); assert(A.saw() && !ours(A).length && w.state.raids[id].security === 100 && !A.says(/방어 보급품/), 'nothing for looking on');
  w.state.raids[id] = { next: 0, security: 100, warned: true }; run(1); const r = I.monsters.find(x => x.raid && !x.dead); inst(A).killMonster(r, A.av()); r.dmgBy[A.ch.id] = 1; run(0.1); assert.deepStrictEqual(Object.keys(I.raid.contributors).includes(A.ch.id), true, 'one blow is enough');
  if (id !== HOME) { I.monsters.forEach(x => { if (x.raid) x.dead = true; }); O.guards.leave(I); I.raid = null; w.state.raids[id].next = Infinity; w.state.raids[id].warned = false; return; }
  I.raid.contributors = {}; go(B, HOME, 50); B.av().hp = 1; I.time += 0; I.killPlayer(ours(A)[0], null); run(1); assert.strictEqual(posts().length, 3); run(15.5); assert.strictEqual(posts().length, 4, 'a post is filled again');
  // 방위 총동원령: two guards more, and everyone in the town stronger for a minute
  cast(A, 'mayor.a2', 1); assert.strictEqual(posts().length, 6); assert([A.av(), B.av()].concat(ours(A)).every(a => buff(a, 'mayor.a2') === 'Rpct15,dmgDealt15') && I.raid.contributors[A.ch.id] && B.says(/방위 총동원령/)); run(60); assert.strictEqual(posts().length, 4);
  // 야간 방어 시설 가동: turrets on the walls, and raiders whose blows are weaker for 120 s
  I.raid.contributors = {}; const raider = I.monsters.find(x => x.raid && !x.dead) || foe(A, 0), hit = () => { let s = 0; raider.raid = true; for (let i = 0; i < 80; i++) { Object.assign(B.av(), { hp: 1e9, hitInvulnUntil: 0, dodgeUntil: 0, invulnUntil: 0 }); s += O.combat.hitPlayer(I, raider, B.av(), { mult: 1, kind: 'basic' }); } return s; }, before = hit();
  cast(A, 'administrator.a1', 1); const k = hit() / before; assert(k > 0.62 && k < 0.92, 'a wall 30 % stronger: ' + k); const tower = I.summons.filter(s => s.name === '경비 포탑'); assert.deepStrictEqual(tower.map(s => Math.round(s.x)), [27, 69]); assert(I.raid.contributors[A.ch.id] && B.says(/\[경보\]/)); let shot = false; for (let i = 0; i < 60 && !shot; i++) { run(1); shot = Object.keys(I.monsters.reduce((o, x) => Object.assign(o, x.dmgBy), {})).includes(A.ch.id); } assert(shot, 'the turrets shoot'); run(120); assert(!I.summons.length);
  I.raid = null; O.guards.leave(I); I.monsters.length = 0; w.state.raids[id].next = Infinity; w.state.raids[id].warned = false; B.ch.hp = 100;
});
night(); go(A, HOME, 40); assert(!cast(A, 'mayor.a2').spent[2] && A.says(/습격이 없어/) && buff(A.av(), 'mayor.a2') === 'Rpct15,dmgDealt15' && !ours(A).length); go(A, FIELD); free(cast(A, 'administrator.a1')); assert(A.says(/마을에만 있다/));
W.regions.forEach(r => { const pool = r.subregions.filter(id => subs[id].kind === 'safe'); pool.forEach(id => assert(subs[id].raid.length < 40, 'the list of raiders does not grow from raid to raid')); });
console.log('guard skills tests OK');
