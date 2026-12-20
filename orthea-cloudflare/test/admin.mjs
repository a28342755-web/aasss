// Usage: ADMIN_KEY=<the server's key> node test/admin.mjs     (WS_URL overrides ws://127.0.0.1:8787/ws)
// Local server with a key: npx wrangler dev --var ADMIN_KEY:<key>
// Admin: the key unlocks a connection, which then gives Or, levels, EXP, a job or any item to any character, online or not;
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
p.send({ op: 'login', id, pw: 'pw-' + rnd(4), create: true }); await p.next('account'); await p.next('chars');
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
assert.ok(r.ok && /1,500 Or/.test(r.msg), JSON.stringify(r));
assert.match((await p.next('msg', (m) => /관리자 선물/.test(m.text))).text, /1,500 Or/, 'the player is told');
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
assert.ok(back.journal.some((j) => /관리자 지급: 77 Or/.test(j.text)), 'journal says so');
if (oo) {
  assert.equal(count(back, 'oo_' + oo), 1, 'exactly one copy');
  assert.equal(bw.registry.onlyOne[oo].held, true, 'registered as held');
}
for (const b of [p, x, a, q2]) b.ws.close();
console.log('admin ok');
