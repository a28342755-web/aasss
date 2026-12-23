// Parties of real players: inviting, joining, leaving, and the shares of what they earn together.
const assert = require('assert'), O = require('../load');
const T = O.DATA.T, C = O.combat, w = new O.World({ offline: false, persist: { load: () => null, save() {} } });
const now = Date.now; let skip = 0; Date.now = () => now() + skip; // to let invitations and absences run out
function player(name) {
  const box = [], sid = w.connect(m => box.push(m)); w.handle(sid, { op: 'hello', key: 'key-' + name }); w.handle(sid, { op: 'create', name: name, look: {} });
  const ch = w.state.chars[w.sessions[sid].charId];
  return { ch, sid, box, op: m => w.handle(sid, m), party: m => w.handle(sid, Object.assign({ op: 'party' }, m)), av: () => w.avatarOf(ch), last: t => box.filter(m => m.t === t).pop(), says: re => box.some(m => m.t === 'msg' && re.test(m.text)) };
}
const second = () => O.party.tick(w, 1), hire = p => O.companions.add(w, p.ch, O.DATA.jobs.jobs.find(j => j.kind === 'combat')), A = player('알파'), B = player('베타 용사'), D = player('델타');

// ---- the name may be typed without its spaces; the answer has to be to a real invitation
A.party({ do: 'accept' }); A.party({ do: 'accept', id: B.ch.id }); A.party({ do: 'accept', party: B.ch.id }); assert(!A.ch.party && !B.ch.party, 'nobody walks into a party uninvited');
A.party({ do: 'invite', name: '' }); A.party({ do: 'invite', name: '없는사람' }); A.party({ do: 'invite', name: '알파' }); assert(A.says(/이름을 적자/) && A.says(/접속한 사람이 없다/) && A.says(/자기 자신/));
A.party({ do: 'invite', name: ' 베타용사 ' }); assert.deepStrictEqual([B.last('invite').from, B.last('invite').id, B.last('invite').left], ['알파', A.ch.id, 60]); assert(A.says(/초대를 보냈다/));
D.party({ do: 'accept', id: A.ch.id }); assert(!D.ch.party, 'the invitation was for someone else');
B.party({ do: 'accept', id: A.ch.id }); assert.deepStrictEqual([A.ch.party, B.ch.party], [A.ch.id, A.ch.id]); assert(A.says(/베타 용사이\(가\) 파티에 들어왔다/) && B.says(/알파의 파티에 들어갔다/));
assert.deepStrictEqual([A.av().party, B.av().party, D.av().party], [A.ch.id, A.ch.id, D.ch.id], 'allies on the map');
second(); assert.deepStrictEqual(A.last('party').list.map(p => [p.n, !!p.lead]), [['알파', true], ['베타 용사', false]]); assert.deepStrictEqual(A.last('party'), B.last('party')); assert(!D.last('party'));
let n = A.box.length; second(); second(); assert.strictEqual(A.box.length, n, 'nothing new, nothing sent');

// ---- refused, unanswered, already in one; hired adventurers do not make or break a party
A.party({ do: 'invite', id: D.ch.id }); D.party({ do: 'decline', id: A.ch.id }); assert(!D.ch.party && A.says(/거절했다/)); n = D.box.length; A.party({ do: 'invite', id: D.ch.id }); assert.strictEqual(D.box.length, n, 'not again at once');
skip += 11000; A.party({ do: 'invite', id: D.ch.id }); skip += 61000; D.party({ do: 'accept', id: A.ch.id }); assert(!D.ch.party && D.says(/이미 지나갔다/)); second(); assert(A.says(/대답하지 않았다/));
B.party({ do: 'invite', id: D.ch.id }); D.party({ do: 'accept' }); assert.strictEqual(D.ch.party, A.ch.id, 'any member may ask, and it is the same party');
hire(B); second(); assert.strictEqual(B.ch.companions.length, 1); O.companions.dismiss(w, B.ch, B.ch.companions[0].id); assert.strictEqual(B.ch.party, A.ch.id);
const E = player('엡실론'); hire(E); assert(!E.ch.party); D.party({ do: 'invite', id: E.ch.id }); E.party({ do: 'accept', id: D.ch.id }); assert.strictEqual(E.ch.party, A.ch.id); D.party({ do: 'invite', id: E.ch.id }); assert(D.says(/이미 같은 파티/));

// ---- six seats, eight for a raid; only the leader sends people away, and the one longest in it follows as leader
const more = ['제타', '에타', '세타'].map(player); more.slice(0, 2).forEach(p => { A.party({ do: 'invite', id: p.ch.id }); p.party({ do: 'accept', id: A.ch.id }); }); assert.strictEqual(O.party.members(w, A.ch.id).length, 6);
A.party({ do: 'invite', id: more[2].ch.id }); assert(!more[2].last('invite') && A.says(/가득 찼다/));
const raid = O.DATA.world.subregions.find(s => s.kind === 'raid').id, home = A.ch.sub; A.ch.sub = raid; A.party({ do: 'invite', id: more[2].ch.id }); assert(more[2].last('invite')); A.ch.sub = home;
B.party({ do: 'kick', id: D.ch.id }); assert.strictEqual(D.ch.party, A.ch.id); A.party({ do: 'kick', id: '__proto__' }); A.party({ do: 'kick', id: more[1].ch.id }); assert(!more[1].ch.party && more[1].av().party === more[1].ch.id);
A.party({ do: 'leave' }); assert(!A.ch.party); assert.deepStrictEqual([B, D, E, more[0]].map(p => p.ch.party), Array(4).fill(B.ch.id)); second(); assert.strictEqual(A.last('party').list, null, 'the one who left sees no party'); assert(D.last('party').list[0].lead && D.last('party').list[0].id === B.ch.id);
w.disconnect(D.sid); second(); assert(B.last('party').list.find(p => p.id === D.ch.id).off); skip += 500000; second(); assert.strictEqual(D.ch.party, B.ch.id, 'the seat is kept for a while'); skip += 200000; second(); assert(!D.ch.party);
w.removeChar(B.ch); assert.deepStrictEqual([E.ch.party, more[0].ch.party], [E.ch.id, E.ch.id]); more[0].party({ do: 'leave' }); assert(!E.ch.party, 'one person is no party'); assert(E.says(/흩어졌다/));
E.ch.party = E.ch.id; second(); assert(!E.ch.party, 'saves from before, when hiring someone made a party'); while (E.ch.companions.length) O.companions.dismiss(w, E.ch, E.ch.companions[0].id);

// ---- what each one did: damage that counted, blows taken, help given
A.party({ do: 'invite', id: E.ch.id }); E.party({ do: 'accept' }); w.changeMap(A.ch, 'r1_1'); w.changeMap(E.ch, 'r1_1'); [A, E].forEach(p => { p.ch.level = 60; w.refresh(p.ch); p.av().hp = p.av().st.maxHP; });
const inst = w.instances.r1_1, a = A.av(), e = E.av(), both = [a, e], near = (x, y) => assert(Math.abs(x - y) < 0.005, x + ' is not ' + y);
const mob = (hp, g) => { const s = inst.map.spawns[0], m = O.sim.spawnMonster(inst, s, {}); m.hp = m.maxHp = hp; m.shield = 0; if (g) m.grade = g; return m; }, share = m => O.party.shares(inst, m, both);
inst.monsters.length = 0; let m = mob(1000); C.dealRaw(inst, a, m, 300, {}); C.dealRaw(inst, e, m, 100, {}); near(share(m)[0], 0.75);
m = mob(1000); C.dealRaw(inst, a, m, 500, {}); C.dealRaw(inst, e, m, 499, {}); inst.killMonster = () => {}; C.dealRaw(inst, e, m, 1e9, {}); near(share(m)[1], 0.5); // the last blow counts for what was left
m = mob(1000); C.dealRaw(inst, a, m, 500, { primer: e.id }); near(share(m)[0], T.aggro.detShare); near(share(m)[1], T.aggro.primerShare);
m = mob(1000); C.dealRaw(inst, a, m, 500, {}); near(share(m)[1], 0); m.atkNow = m.atk = 1e6; a.guarding = true; a.invulnUntil = a.dodgeUntil = a.hitInvulnUntil = 0; a.undyingUntil = Infinity; C.hitPlayer(inst, m, a, { mult: 1, kind: 'wipe' }); near(m.took[a.id], a.st.maxHP);
a.hp = 1; m.threat[a.id] = 1; const healed = C.healAvatar(inst, a, 1e9, e), life = a.st.maxHP + e.st.maxHP, h = T.contrib.help * healed / life, t = T.contrib.took * a.st.maxHP / life; near(m.help[e.id], healed); near(share(m)[1], h / (1 + h + t)); assert(share(m)[1] > 0.08);
a.hp = 1; C.healAvatar(inst, a, 1e9, a); near(m.help[a.id] || 0, 0); // looking after oneself is no help to the others
a.shield = 50; a.shieldBy = e.id; a.hitInvulnUntil = 0; const was = m.help[e.id]; C.hitPlayer(inst, m, a, { mult: 1, kind: 'wipe' }); near(m.help[e.id] - was, 50); a.undyingUntil = 0;
E.ch.job = O.DATA.jobs.jobs.find(j => j.kind === 'special').id; e.job = E.ch.job; m = mob(1000); C.dealRaw(inst, a, m, 500, {}); near(share(m)[1] / share(m)[0], T.supportShare); E.ch.job = e.job = null;
near(O.party.cuts([1, 0])[1], T.contrib.even / 2); near(O.party.cuts([0.5, 0.5])[0], 0.5);
for (let i = 0; i < 200; i++) assert.strictEqual(O.party.whole(17, [0.2, 0.5, 0.3]).reduce((x, y) => x + y), 17); let got = 0; for (let i = 0; i < 20000; i++) got += O.party.whole(1, [0.15, 0.85])[0]; assert(Math.abs(got / 20000 - 0.15) < 0.015);

// ---- what they get for it. 70:30 of the damage makes 64:36 of the reward, and the two together what two are worth
const hooks = O.serverHooks(w), kill = (x, y) => { inst.drops.length = 0; const m = mob(1000, 5); m.dmgBy[a.id] = x; m.dmgBy[e.id] = y; const f = [A, E].map(p => p.box.length), r = Math.random; return { loot: hooks.onKill(inst, m, a), exp: [A, E].map((p, i) => p.box.slice(f[i]).find(q => q.t === 'exp')) }; };
[A, E].forEach(p => { p.ch.level = 60; p.ch.profs = {}; }); let k = kill(700, 300); assert.deepStrictEqual(k.exp.map(x => x.part), [70, 30]); near(k.exp[0].v / k.exp[1].v, 0.64 / 0.36);
const solo = O.econ.combatExp(5, inst.sub.depth, false, 1, 0, 60); near((k.exp[0].v + k.exp[1].v) / solo, 2 * T.partyShare[2]); assert(A.says(/기여도: 알파 70%, 엡실론 30%/)); assert(A.ch.partyPts > E.ch.partyPts);
const money = k.loot.find(l => l.or); assert.strictEqual(money.cut[a.id] + money.cut[e.id], money.or); near(money.cut[a.id] / money.or, 0.64); assert(k.loot.filter(l => l.item).every(l => l.win === a.id || l.win === e.id));
const or = [A.ch.or, E.ch.or]; hooks.onPickup(inst, e, Object.assign({ party: a.party }, money)); assert.deepStrictEqual([A.ch.or - or[0], E.ch.or - or[1]], [money.cut[a.id], money.cut[e.id]], 'either may pick it up');
const count = (c, id) => c.inv.filter(i => i.id === id).reduce((s, i) => s + i.n, 0), thing = { item: Object.keys(O.content.items).find(k => /^con_potion_hp/.test(k)), n: 1, party: a.party, win: E.ch.id }; const had = [count(A.ch, thing.item), count(E.ch, thing.item)];
hooks.onPickup(inst, a, thing); assert.deepStrictEqual([count(A.ch, thing.item), count(E.ch, thing.item)], [had[0], had[1] + 1], 'it goes to the one it was drawn for'); assert.strictEqual(A.last('loot').who, '엡실론');
const z = more[1]; w.changeMap(z.ch, 'r1_1'); hooks.onPickup(inst, z.av(), thing); assert.strictEqual(count(E.ch, thing.item), had[1] + 1); const zo = z.ch.or; hooks.onPickup(inst, z.av(), Object.assign({ party: a.party }, money)); assert.strictEqual(z.ch.or - zo, money.or, 'someone else who comes later has it all');

// ---- alone with hired adventurers everything is as before; what they do is their owner's
hire(z); hire(z); const zi = w.instances.r1_1; assert.strictEqual(Object.values(zi.avatars).filter(v => v.owner === z.ch.id).length, 2); z.ch.level = 60; z.ch.profs = {};
m = mob(1000, 5); m.dmgBy[Object.values(zi.avatars).find(v => v.owner === z.ch.id).id] = 1000; n = z.box.length; hooks.onKill(zi, m, Object.values(zi.avatars).find(v => v.owner === z.ch.id)); const x = z.box.slice(n).find(q => q.t === 'exp'); assert.strictEqual(x.v, O.econ.combatExp(5, zi.sub.depth, false, 3, 0, 60)); assert(x.part == null);
console.log('party.test OK'); process.exit(0);
