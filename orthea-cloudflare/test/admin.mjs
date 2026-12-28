// Usage: ADMIN_KEY=<the server's key> node test/admin.mjs     (WS_URL overrides ws://127.0.0.1:8787/ws)
// Local server with a key: npx wrangler dev --var ADMIN_KEY:<key>
// Admin: the key unlocks a connection, which then gives or takes Or, levels, EXP, points, jobs and items, sets stats, reputation and
// proficiency (weapon, life, skill and job ones, one or a group at once), makes guardian agents, adds and removes bot party members and sets their spec sync, skill and potion timing, renames, titles, heals, moves, kicks and deletes characters, resets passwords, blocks accounts and sends notices;
// wrong keys, the per-connection try cap, bad input, full bags and one-per-server items are refused.
import assert from 'node:assert/strict';

const url = process.env.WS_URL || 'ws://127.0.0.1:8787/ws', key = process.env.ADMIN_KEY;
assert.ok(key && key.length >= 16, 'set ADMIN_KEY to the server\'s admin key');
const rnd = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, '0')).join('');

async function browser() {
  const ws = new WebSocket(url), got = [];
  ws.onmessage = (e) => got.push(JSON.parse(e.data));
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error('cannot connect to ' + url)); });
  const send = (m) => ws.send(JSON.stringify(m));
  async function next(t, ok = () => true, ms = 5000) { // the next unread message of type t that passes ok
    const end = Date.now() + ms;
    for (;;) {
      const i = got.findIndex((m) => m.t === t && ok(m));
      if (i >= 0) return got.splice(i, 1)[0];
      assert.ok(Date.now() < end, `timed out waiting for ${t}; got: ${got.map((m) => m.t)}`);
      await new Promise((r) => setTimeout(r, 25));
    }
  }
  return { ws, send, next };
}
const count = (ch, id) => ch.inv.filter((it) => it.id === id).reduce((s, it) => s + it.n, 0);

// a player with an account, online
const id = 't' + rnd(4), p = await browser();
const pw0 = 'pw-' + rnd(4);
p.send({ op: 'login', id, pw: pw0, create: true }); const tok = (await p.next('account')).token; await p.next('chars');
p.send({ op: 'create', name: '받는이' });
const w = await p.next('welcome'), cid = w.char.id, or0 = w.char.or;

// a stranger: no key, wrong keys, then the cap holds even for the right key
const x = await browser();
x.send({ op: 'admin', do: 'give', char: cid, item: 'or', n: 999 });
assert.equal((await x.next('admin')).why, '관리자 키가 맞지 않아요', 'give without the key is refused');
for (let i = 0; i < 4; i++) { x.send({ op: 'admin', key: 'wrong-key-' + rnd(8) }); assert.equal((await x.next('admin')).why, '관리자 키가 맞지 않아요'); }
x.send({ op: 'admin', key });
assert.match((await x.next('admin')).why, /시도가 너무 많아요/, '5 tries per connection');

// the admin (a pasted key may carry spaces)
const a = await browser();
a.send({ op: 'admin', key: ' ' + key + '\n' });
const r0 = await a.next('admin');
assert.ok(r0.ok, JSON.stringify(r0));
const row = r0.chars.find((c) => c.id === cid);
assert.deepEqual([row.name, row.acct, row.on], ['받는이', id, true], 'list shows the name, account and online mark');
const give = async (item, n, char = cid) => { a.send({ op: 'admin', do: 'give', char, item, n }); return a.next('admin'); };

let r = await give('or', 1500);
assert.ok(r.ok && /1,500 오르/.test(r.msg), JSON.stringify(r));
assert.match((await p.next('msg', (m) => /관리자 선물/.test(m.text))).text, /1,500 오르/, 'the player is told');
const c1 = (await p.next('char', (m) => m.char.or === or0 + 1500)).char;

// EXP and levels: exact amounts, through the game's own level-up (stat points), capped at the game's max level
await import('../src/sim.js'); // the game's rules; npm run build makes it
const { maxLevel, pointsPerLevel } = globalThis.O.DATA.T, toNext = globalThis.O.stats.expToNext;
const L = c1.level, grew = (pred) => p.next('char', (m) => pred(m.char)).then((m) => m.char);
r = await give('exp', 1);
assert.ok(r.ok && /경험치 1 지급$/.test(r.msg), JSON.stringify(r));
assert.equal((await p.next('exp', (m) => m.why === '관리자 선물')).v, 1, 'exact EXP, no bonus');
await grew((c) => c.exp === c1.exp + 1 && c.level === L);
r = await give('exp', toNext(L) - c1.exp - 1); // exactly one level
assert.ok(r.ok && r.msg.includes(`(Lv ${L} → ${L + 1})`), JSON.stringify(r));
await grew((c) => c.level === L + 1 && c.exp === 0 && c.points === c1.points + pointsPerLevel);
await give('exp', 5);
r = await give('level', 3);
assert.ok(r.ok && r.msg.includes(`레벨 +3 (Lv ${L + 1} → ${L + 4})`), JSON.stringify(r));
await grew((c) => c.level === L + 4 && c.exp === 5 && c.points === c1.points + 4 * pointsPerLevel); // progress kept
r = await give('level', 5000);
assert.ok(r.ok && r.msg.includes(`레벨 +${maxLevel - L - 4} (Lv ${L + 4} → ${maxLevel})`), JSON.stringify(r));
await grew((c) => c.level === maxLevel && c.exp === 0 && c.points === c1.points + (maxLevel - L) * pointsPerLevel);
assert.match((await give('level', 1)).why, /이미 최고 레벨\(999\)/, 'no level past the cap');
assert.match((await give('exp', 5)).why, /이미 최고 레벨/, 'no EXP at the cap');

// jobs: the game's own switch, any job from any job, without fee or cooldown; kept in the player's unlocked list
const special = globalThis.O.DATA.jobs.jobs.find((j) => j.kind === 'special' && j.tier === 3);
r = await give('job:squire', 999); // the amount is ignored
assert.ok(r.ok && r.msg.includes('직업 「스콰이어」'), JSON.stringify(r));
let cj = await grew((c) => c.job === 'squire');
assert.equal(cj.unlocked.squire, 1, 'unlocked, so the player can come back to it');
const orBefore = cj.or;
assert.ok((await give('job:' + special.id)).ok, 'a third-tier special job straight from a first-tier one');
await grew((c) => c.job === special.id);
assert.ok((await give('job:guardian')).ok, 'again right away: no cooldown');
cj = await grew((c) => c.job === 'guardian');
assert.equal(cj.or, orBefore, 'no fee');
assert.deepEqual(cj.jobHistory.slice(-2), ['squire', special.id], 'history kept');
assert.match((await give('job:guardian')).why, /이미 가디언/, 'same job refused');
for (const bad of ['job:nope', 'job:__proto__', 'job:']) assert.match((await give(bad)).why, /없는 직업/, bad);

r = await give('mat_hide', 250);
assert.ok(r.ok, JSON.stringify(r));
let ch = (await p.next('char', (m) => count(m.char, 'mat_hide') === 250)).char;
assert.equal(ch.inv.filter((it) => it.id === 'mat_hide').length, 1, 'a stack takes one slot');

const free = ch.invMax - ch.inv.length;
r = await give('tool_lute', free + 7); // one slot each: only what fits
assert.ok(r.ok && r.msg.includes('7개는 못 줌'), JSON.stringify(r));
ch = (await p.next('char', (m) => count(m.char, 'tool_lute') === free)).char;
assert.equal(ch.inv.length, ch.invMax, 'bag filled');
assert.match((await give('tool_chisel', 1)).why, /가방이 가득/, 'full bag refused');
assert.match((await give('mat_wool', 5)).why, /가방이 가득/, 'a new stack needs a slot too');

for (const [item, n, char, why] of [['or', 0, cid, /수량/], ['or', 1.5, cid, /수량/], ['or', 2e9, cid, /수량/],
  ['nope', 1, cid, /없는 아이템/], ['__proto__', 1, cid, /없는 아이템/], ['or', 1, 'nope', /캐릭터가 없어요/], ['or', 1, '__proto__', /캐릭터가 없어요/]]) {
  assert.match((await give(item, n, char)).why, why, `refused: ${item} ${n} ${char}`);
}

// a character that is offline: gets it on the next visit, in the bag and the journal
const qKey = rnd(16), q = await browser();
q.send({ op: 'hello', key: qKey }); await q.next('chars');
q.send({ op: 'create', name: '오프라인' });
const qw = await q.next('welcome'), qid = qw.char.id;
q.ws.close();
await new Promise((res) => setTimeout(res, 300));
a.send({ op: 'admin' });
assert.equal((await a.next('admin')).chars.find((c) => c.id === qid).on, false, 'shown offline');
assert.ok((await give('or', 77, qid)).ok);
assert.ok((await give('job:squire', 1, qid)).ok);
a.send({ op: 'admin', do: 'move', char: qid, sub: 'r2_6' });
assert.equal((await a.next('admin')).info.sub, 'r2_6', 'offline move');

// one per server: only while nobody holds it, and then it is registered as held
const oo = Object.keys(qw.registry.onlyOne).find((k) => !qw.registry.onlyOne[k].held);
if (oo) {
  assert.ok((await give('oo_' + oo, 3, qid)).ok, 'unheld one-per-server item given');
  assert.match((await give('oo_' + oo, 1, cid)).why, /하나뿐인 아이템.*오프라인/, 'second copy refused, holder named');
} else console.log('every one-per-server item is held on this server; skipped that part');

const q2 = await browser();
q2.send({ op: 'hello', key: qKey }); await q2.next('chars');
q2.send({ op: 'join', id: qid });
const bw = await q2.next('welcome'), back = bw.char;
assert.equal(back.or, qw.char.or + 77, 'offline Or kept');
assert.equal(back.job, 'squire', 'offline job kept');
assert.equal(back.sub, 'r2_6', 'offline move kept');
assert.ok(back.journal.some((j) => /관리자 지급: 77 오르/.test(j.text)), 'journal says so');
if (oo) {
  assert.equal(count(back, 'oo_' + oo), 1, 'exactly one copy');
  assert.equal(bw.registry.onlyOne[oo].held, true, 'registered as held');
}
// every reply carries the list and one character in full: the named one, else the first
const act = async (m, char = cid) => { a.send({ op: 'admin', char, ...m }); return a.next('admin'); };
r = await act({ do: 'info' });
assert.deepEqual([r.info.id, r.info.acct, r.info.on, r.info.ban], [cid, id, true, false], JSON.stringify(r.info));
assert.ok((await act({ do: 'info' }, 'nope')).info.id, 'an unknown character shows the first one');
assert.match((await act({ do: 'nope' })).why, /모르는 관리자 명령/);

// take: only what they have
r = await act({ do: 'take', item: 'or', n: 100 });
assert.ok(r.ok && r.msg.includes('100 오르 회수'), r.msg);
assert.match((await p.next('msg', (m) => /관리자가 가져감/.test(m.text))).text, /100 오르/, 'the player is told');
r = await act({ do: 'take', item: 'or', n: 1e9 });
assert.ok(r.ok && r.msg.includes('가진 만큼만') && r.info.or === 0, r.msg);
const pt = r.info.points, hide = r.info.bag.mat_hide;
assert.match((await act({ do: 'take', item: 'or', n: 1 })).why, /오르가 없어요/);
assert.equal((await act({ do: 'give', item: 'points', n: 5 })).info.points, pt + 5);
assert.equal((await act({ do: 'take', item: 'points', n: 7 })).info.points, pt - 2);
assert.equal((await act({ do: 'take', item: 'mat_hide', n: 50 })).info.bag.mat_hide, hide - 50);
r = await act({ do: 'take', item: 'mat_hide', n: 1e9 });
assert.ok(r.ok && !r.info.bag.mat_hide && r.msg.includes('가진 만큼만'), r.msg);
assert.match((await act({ do: 'take', item: 'mat_hide', n: 1 })).why, /가방에 몬스터 가죽이\(가\) 없어요/);
assert.match((await act({ do: 'take', item: 'exp', n: 1 })).why, /없는 아이템/, 'EXP is not taken');
r = await act({ do: 'take', item: 'level', n: 10 });
assert.ok(r.ok && r.msg.includes(`(Lv ${maxLevel} → ${maxLevel - 10})`) && r.info.level === maxLevel - 10, r.msg);
assert.equal((await act({ do: 'take', item: 'level', n: 5000 })).info.level, 1);
assert.match((await act({ do: 'take', item: 'level', n: 1 })).why, /이미 레벨 1/);

// stats, reputation and proficiency are set outright
r = await act({ do: 'stat', stat: 'STR', n: 500 });
assert.ok(r.ok && r.info.stats.STR === 500, r.msg);
await p.next('char', (m) => m.char.stats.STR === 500);
const rival = globalThis.O.DATA.world.factions.find((f) => f.id === 'union').rival, rv = r.info.rep[rival] || 0;
r = await act({ do: 'rep', fac: 'union', n: 6000 });
assert.ok(r.ok && r.info.rep.union === 6000 && (r.info.rep[rival] || 0) === rv, 'no zero-sum hit on the rival');
assert.equal((await act({ do: 'rep', fac: 'union', n: -20 })).info.rep.union, -20);
assert.equal((await act({ do: 'prof', prof: 'mining', n: 40 })).info.profs.mining, 40);
assert.equal((await act({ do: 'prof', prof: 'mining', n: 0 })).info.profs.mining, undefined);
for (const [m, why] of [[{ do: 'stat', stat: 'NOPE', n: 5 }, /없는 능력치/], [{ do: 'stat', stat: '__proto__', n: 5 }, /없는 능력치/], [{ do: 'stat', stat: 'STR', n: 0 }, /1~999/],
  [{ do: 'stat', stat: 'STR', n: 2.5 }, /1~999/], [{ do: 'rep', fac: 'nope', n: 1 }, /없는 세력/], [{ do: 'rep', fac: 'union', n: 10001 }, /-10,000~10,000/],
  [{ do: 'prof', prof: 'toString', n: 1 }, /없는 숙련도/], [{ do: 'prof', prof: 'sword', n: 101 }, /0~100/],
  [{ do: 'prof', prof: 'job:nope', n: 1 }, /없는 숙련도/], [{ do: 'prof', prof: 'job:squire', n: 101 }, /0~100/], [{ do: 'guardian', g: 'nope' }, /없는 수호신/]]) assert.match((await act(m)).why, why, JSON.stringify(m));
// a job's own proficiency (what the next job tier asks for)
r = await act({ do: 'prof', prof: 'job:squire', n: 30 });
assert.ok(r.ok && r.info.profs['job:squire'] === 30 && /직업 숙련도 Lv 30/.test(r.msg), r.msg);
assert.equal(globalThis.O.prog.profLevel((await p.next('char', (m) => m.char.profs['job:squire'] > 0)).char, 'job:squire'), 30, 'the player has it');
// every proficiency: weapon and combat, life and skill ones (70 lets a skill be kept on a job change) one at a time, or a whole group at once
const TT = globalThis.O.DATA.T, nProf = Object.keys(TT.profs).length, knight = globalThis.O.DATA.jobs.jobs.filter((j) => j.family === 'knight');
r = await act({ do: 'prof', prof: 'all:weapon', n: 100 });
assert.ok(r.ok && TT.profsCombat.every((k) => r.info.profs[k] === 100) && !r.info.profs.mining && r.msg.includes('무기·전투 숙련도 11개 Lv 100'), r.msg);
const sk = r.info.skills; // the job's (가디언) active skills
assert.deepEqual(sk, ['guardian.a1', 'guardian.a2', 'guardian.a3']);
r = await act({ do: 'prof', prof: 'skill:' + sk[0], n: 70 });
assert.ok(r.ok && r.info.skillProf[sk[0]] === 70 && / 스킬 숙련도 Lv 70$/.test(r.msg), r.msg);
assert.deepEqual(globalThis.O.prog.inheritable((await p.next('char', (m) => m.char.skillProf[sk[0]] === 70)).char), [sk[0]], 'the game lets the player keep it on a job change');
r = await act({ do: 'prof', prof: 'all:all', n: 100 });
assert.ok(r.ok && r.msg.includes('모든 숙련도 ' + (nProf + sk.length + knight.length) + '개'), r.msg);
assert.ok(Object.keys(TT.profs).every((k) => r.info.profs[k] === 100) && sk.every((x) => r.info.skillProf[x] === 100) && knight.every((j) => r.info.profs['job:' + j.id] === 100), JSON.stringify(r.info.profs));
r = await act({ do: 'prof', prof: 'all:life', n: 0 });
assert.ok(r.ok && !r.info.profs.mining && r.info.profs.sword === 100, 'only that group');
for (const [m, why] of [[{ do: 'prof', prof: 'all:nope', n: 1 }, /없는 숙련도/], [{ do: 'prof', prof: 'all:__proto__', n: 1 }, /없는 숙련도/],
  [{ do: 'prof', prof: 'skill:nope', n: 1 }, /없는 숙련도/], [{ do: 'prof', prof: 'all:weapon', n: 101 }, /0~100/]]) assert.match((await act(m)).why, why, JSON.stringify(m));
// a character with no job yet has no skill or job proficiency to set; the rest works
const z = await browser();
z.send({ op: 'login', id: 'z' + rnd(4), pw: 'pw-' + rnd(4), create: true }); await z.next('account'); await z.next('chars');
z.send({ op: 'create', name: '무직' }); const zid = (await z.next('welcome')).char.id;
for (const g of ['skill', 'job']) assert.match((await act({ do: 'prof', prof: 'all:' + g, n: 1 }, zid)).why, /직업이 없어서/, g);
assert.ok((await act({ do: 'prof', prof: 'all:all', n: 5 }, zid)).msg.includes('모든 숙련도 ' + nProf + '개'));
z.ws.close();

// a guardian deity's agent right away: the power and title, the deity's faction lifted to Exalted, one per server, '' takes it away
const deer = globalThis.O.DATA.world.guardians.find((g) => g.id === 'deer');
r = await act({ do: 'rep', fac: deer.faction, n: 100 });
r = await act({ do: 'guardian', g: 'deer' });
assert.ok(r.ok && r.info.guardian === 'deer' && r.info.titles[0] === deer.title && r.info.rep[deer.faction] === 9000 && r.info.gd.deer === r.info.name, JSON.stringify(r.info));
assert.equal((await p.next('char', (m) => m.char.guardianPower === 'life')).char.titles[0], deer.title, 'the player has the power (the G slot)');
assert.match((await act({ do: 'guardian', g: 'deer' })).why, /이미/);
r = await act({ do: 'guardian', g: 'deer' }, qid); // someone else takes it: the first one loses it
assert.ok(r.ok && r.info.guardian === 'deer' && r.msg.includes('자격을 잃음'), r.msg);
await p.next('msg', (m) => /수호신 대리인 「생명의 대리인」 해제/.test(m.text));
r = await act({ do: 'info' });
assert.ok(!r.info.guardian && !r.info.titles.includes(deer.title) && r.info.gd.deer === '오프라인', JSON.stringify(r.info));
r = await act({ do: 'guardian', g: 'fox' }, qid); // one power per character: the deer is free again
assert.ok(r.ok && r.info.guardian === 'fox' && r.info.gd.deer === '' && !r.info.titles.includes(deer.title), JSON.stringify(r.info));
assert.equal((await act({ do: 'guardian', g: '' }, qid)).info.guardian, '', 'taken away');
assert.match((await act({ do: 'guardian', g: '' }, qid)).why, /대리인이 아니에요/);
// the last boss appears to whoever has felled the other Grade 5 bosses
assert.equal((await act({ do: 'info' }, qid)).info.last, false);
r = await act({ do: 'raids' }, qid); assert.ok(r.ok && r.info.last, r.msg);
assert.match((await act({ do: 'raids' }, qid)).why, /이미/);

// bot party members: any combat job, free and anywhere, up to the inns' cap (a party of 6); they join the map at once; one or all can be taken out
const farmer = globalThis.O.DATA.jobs.jobs.find((j) => j.kind !== 'combat').id;
r = await act({ do: 'bot', job: 'squire', n: 2 });
assert.ok(r.ok && r.info.bots.length === 2 && r.info.bots.every((b) => b.job === 'squire' && !b.escort) && r.info.botMax === 5 && r.msg.includes('봇 동료 스콰이어 2명'), r.msg);
assert.ok(!(await p.next('char', (m) => m.char.companions.length === 2)).char.party, 'bots alone are no party of players');
const two = await p.next('snap', (m) => m.snap.avs.filter((x) => x.cp).length === 2); // both stand in the map
// the party's settings: the character's numbers on the bots (HP bars show it), skill timing, potion lines
const mh = (m) => { const me = m.snap.avs.find((x) => x.id === cid); return m.snap.avs.filter((x) => x.cp).map((x) => x.mh === me.mh); };
assert.ok(r.info.botCfg === null && two, 'no settings yet');
const vit0 = r.info.stats.VIT; await act({ do: 'stat', stat: 'VIT', n: 400 }); // a sturdier character, so its HP differs from the bots' own
await p.next('snap', (m) => { const s = mh(m); return s.length === 2 && s.every((same) => !same); }); // their own spec at first
r = await act({ do: 'botcfg', sync: '1', skill: 'often', hp: '50', mp: '30' });
assert.ok(r.ok && r.msg.includes('봇 설정 (스펙 캐릭터와 같게, 스킬 쿨마다 바로, 포션 HP 50% 아래 MP 30% 아래)'), r.msg);
assert.deepEqual(r.info.botCfg, { sync: 1, skill: 'often', hp: 50, mp: 30 });
await p.next('snap', (m) => { const s = mh(m); return s.length === 2 && s.every(Boolean); }); // synced in the live map
for (const [m, why] of [[{ skill: 'nope' }, /스킬 쓰는 때/], [{ skill: '__proto__' }, /스킬 쓰는 때/], [{ hp: '45' }, /포션 먹는 때/], [{ mp: 'x' }, /포션 먹는 때/], [{ hp: undefined }, /포션 먹는 때/]])
  assert.match((await act({ do: 'botcfg', sync: '1', skill: 'boss', hp: '70', mp: '0', ...m })).why, why, JSON.stringify(m));
r = await act({ do: 'botcfg', sync: '0', skill: 'some', hp: '0', mp: '0' });
assert.ok(r.ok && r.msg.includes('스펙 각자, 스킬 가끔 (기본), 포션 HP 안 먹음 MP 안 먹음') && r.info.botCfg.sync === 0, r.msg);
await p.next('snap', (m) => { const s = mh(m); return s.length === 2 && s.every((same) => !same); }); // their own again
assert.ok((await act({ do: 'stat', stat: 'VIT', n: vit0 })).ok, 'VIT back');
for (const [m, why] of [[{ do: 'bot', job: 'nope', n: 1 }, /전투 직업만/], [{ do: 'bot', job: farmer, n: 1 }, /전투 직업만/], [{ do: 'bot', job: '__proto__', n: 1 }, /전투 직업만/],
  [{ do: 'bot', job: 'squire', n: 4 }, /1~3명/], [{ do: 'bot', job: 'squire', n: 0 }, /1~3명/], [{ do: 'unbot', id: 'nope' }, /그 봇 동료가 없어요/]]) assert.match((await act(m)).why, why, JSON.stringify(m));
r = await act({ do: 'bot', job: 'ironwall', n: 3 }); // a third-tier job
assert.ok(r.ok && r.info.bots.length === 5, r.msg);
assert.match((await act({ do: 'bot', job: 'squire', n: 1 })).why, /가득/);
r = await act({ do: 'unbot', id: r.info.bots[0].id });
assert.ok(r.ok && r.info.bots.length === 4 && r.msg.endsWith(' 뺌'), r.msg);
r = await act({ do: 'unbot' });
assert.ok(r.ok && r.info.bots.length === 0 && r.msg.includes('봇 동료 4명 뺌'), r.msg);
await p.next('char', (m) => m.char.companions.length === 0);
assert.match((await act({ do: 'unbot' })).why, /봇 동료가 없어요/);
assert.equal((await act({ do: 'bot', job: 'squire', n: 1 }, qid)).info.bots.length, 1, 'an offline character gets one too (it joins on the next visit)');

// name, title, heal, move
r = await act({ do: 'rename', name: '  새이름12345678901 ' });
assert.equal(r.info.name, '새이름123456789', 'trimmed to the game\'s 12 characters');
assert.match((await act({ do: 'rename', name: '   ' })).why, /새 이름/);
assert.equal((await act({ do: 'title', text: '시험 칭호' })).info.titles[0], '시험 칭호');
assert.equal((await p.next('char', (m) => m.char.titles[0] === '시험 칭호')).char.name, '새이름123456789', 'the player sees both');
assert.ok(!(await act({ do: 'untitle', text: '시험 칭호' })).info.titles.includes('시험 칭호'));
assert.match((await act({ do: 'untitle', text: '없는 칭호' })).why, /칭호가 없어요/);
r = await act({ do: 'heal' });
assert.ok(r.ok && r.msg.includes('회복'), r.msg);
const to = r.info.sub === 'r1_4' ? 'r1_3' : 'r1_4';
assert.equal((await act({ do: 'move', sub: to })).info.sub, to);
await p.next('map', (m) => m.sub === to);
assert.match((await act({ do: 'move', sub: 'nope' })).why, /없는 장소/);

// prison: in and out by hand; sending a prisoner somewhere frees them first, with what was kept for them
assert.match((await act({ do: 'free' })).why, /갇혀 있지 않아요/); assert.match((await act({ do: 'jail', grade: 'constructor' })).why, /등급/);
const worn = r.info.bag; r = await act({ do: 'jail', grade: '2' });
assert.ok(r.ok && r.info.jail.at === 'r7_p' && r.info.jail.grade === 2 && r.info.jail.left > 1490 && r.info.sub === 'r7_p' && !Object.keys(r.info.bag).length, r.msg);
await p.next('map', (m) => m.sub === 'r7_p'); assert.match((await act({ do: 'jail', grade: 1 })).why, /이미 갇혀/);
r = await act({ do: 'free' }); assert.ok(r.ok && !r.info.jail && r.info.sub === 'r7_1', r.msg); assert.deepEqual(r.info.bag, worn, 'everything back');
await act({ do: 'jail', grade: 1 }); r = await act({ do: 'move', sub: to }); assert.ok(!r.info.jail && r.info.sub === to, 'moved: free'); assert.deepEqual(r.info.bag, worn);

// a notice reaches everyone playing
r = await act({ do: 'notice', text: '  서버 점검 예정  ' });
assert.ok(r.ok && /공지를 \d+명에게/.test(r.msg), r.msg);
assert.equal((await p.next('msg', (m) => m.text.startsWith('[공지]'))).text, '[공지] 서버 점검 예정');
assert.match((await act({ do: 'notice', text: ' ' })).why, /공지 내용/);

// accounts: a new password ends remembered logins; a block stops logins and sends the account off; unblocking lets it back
assert.match((await act({ do: 'pw', pw: 'x' })).why, /4~64자/);
assert.match((await act({ do: 'ban' }, qid)).why, /계정 없이 만든/, 'a browser-key character has no account');
r = await act({ do: 'pw', pw: 'new-pass-1' });
assert.ok(r.ok && r.msg.includes('비밀번호를 바꿨어요'), r.msg);
const l1 = await browser();
l1.send({ op: 'resume', token: tok });
assert.match((await l1.next('account')).why, /만료/, 'remembered logins end');
l1.send({ op: 'login', id, pw: pw0 });
assert.match((await l1.next('account')).why, /비밀번호가 맞지 않아요/, 'the old password is gone');
l1.send({ op: 'login', id, pw: 'new-pass-1' });
assert.ok((await l1.next('account')).ok, 'the new one works');
await l1.next('chars');
r = await act({ do: 'ban' });
assert.ok(r.ok && r.info.ban && r.chars.find((c) => c.id === cid).ban, r.msg);
await l1.next('msg', (m) => /계정을 막았어요/.test(m.text));
await p.next('msg', (m) => /계정을 막았어요/.test(m.text));
const l2 = await browser();
l2.send({ op: 'login', id, pw: 'new-pass-1' });
assert.equal((await l2.next('account')).why, '관리자가 막은 계정이에요');
assert.ok(!(await act({ do: 'unban' })).info.ban);
const me = await browser(); // an admin logged in as that same account cannot block it
me.send({ op: 'login', id, pw: 'new-pass-1' }); await me.next('account'); await me.next('chars');
me.send({ op: 'admin', key }); await me.next('admin');
me.send({ op: 'admin', do: 'ban', char: cid });
assert.match((await me.next('admin')).why, /내 계정은 막을 수 없어요/);
me.ws.close();
l2.send({ op: 'login', id, pw: 'new-pass-1' });
assert.ok((await l2.next('account')).ok, 'can log in again');
await l2.next('chars');

// kick: only someone online, and their socket closes
l2.send({ op: 'join', id: cid }); await l2.next('welcome');
r = await act({ do: 'kick' });
assert.ok(r.ok && !r.info.on, r.msg);
await l2.next('msg', (m) => /접속을 끊었어요/.test(m.text));
await new Promise((res) => (l2.ws.readyState === 3 ? res() : l2.ws.addEventListener('close', res)));
assert.match((await act({ do: 'kick' })).why, /접속해 있지 않아요/);

// delete: gone from the list (the player is sent off), and its one-of-a-kind item is free again
r = await act({ do: 'delete' }, qid);
assert.ok(r.ok && !r.chars.some((c) => c.id === qid) && r.info.id !== qid, r.msg);
await q2.next('msg', (m) => /캐릭터를 지웠어요/.test(m.text));
assert.match((await act({ do: 'heal' }, qid)).why, /캐릭터가 없어요/);
if (oo) {
  assert.ok((await give('oo_' + oo, 1, cid)).ok, 'free again after its holder was deleted');
  assert.ok((await act({ do: 'take', item: 'oo_' + oo, n: 1 })).ok);
  const v = await browser();
  v.send({ op: 'login', id, pw: 'new-pass-1' }); await v.next('account'); await v.next('chars');
  v.send({ op: 'join', id: cid });
  assert.equal((await v.next('welcome')).registry.onlyOne[oo].held, false, 'taken back from the bag: back to the world');
  v.ws.close();
}
for (const b of [p, x, a, q2, l1, l2]) b.ws.close();
console.log('admin ok');
