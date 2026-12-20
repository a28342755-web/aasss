// Usage: node test/account.mjs     (WS_URL overrides ws://127.0.0.1:8787/ws)
// Accounts: characters follow an id+password to any browser; wrong passwords, taken ids, lockout and logout;
// a browser's characters from before accounts move into the account it signs up.
import assert from 'node:assert/strict';

const url = process.env.WS_URL || 'ws://127.0.0.1:8787/ws';
const rnd = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, '0')).join('');

async function browser() {
  const ws = new WebSocket(url), got = [];
  ws.onmessage = (e) => got.push(JSON.parse(e.data));
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error('cannot connect to ' + url)); });
  const send = (m) => ws.send(JSON.stringify(m));
  async function next(t, ms = 5000) { // the next message of type t not read yet
    const end = Date.now() + ms;
    for (;;) {
      const i = got.findIndex((m) => m.t === t);
      if (i >= 0) return got.splice(i, 1)[0];
      assert.ok(Date.now() < end, `timed out waiting for ${t}; got: ${got.map((m) => m.t)}`);
      await new Promise((r) => setTimeout(r, 25));
    }
  }
  return { ws, send, next, got };
}
const names = (list) => list.map((c) => c.name).sort().join(',');

const id = 't' + rnd(4), pw = 'pw-' + rnd(4), oldKey = rnd(16);
// a browser that played here before accounts: its character belongs to its random key
const a = await browser();
a.send({ op: 'hello', key: oldKey }); await a.next('chars');
a.send({ op: 'create', name: '옛캐릭' }); const w0 = await a.next('welcome');
assert.equal(w0.char.owner, undefined, 'owner keys never reach the page');
// it signs up: the old character comes along, and a new one is made under the account
a.send({ op: 'login', id, pw, create: true, old: oldKey });
const r1 = await a.next('account');
assert.ok(r1.ok && r1.id === id && /^[0-9a-f]{64}$/.test(r1.token), 'signed up: ' + JSON.stringify(r1));
assert.equal(names((await a.next('chars')).list), '옛캐릭', 'pre-account character moved in');
a.send({ op: 'create', name: '새캐릭' }); await a.next('welcome');
a.ws.close();
// another browser, id + password
const b = await browser();
b.send({ op: 'login', id: id.toUpperCase(), pw, old: rnd(16) });
const r2 = await b.next('account');
assert.ok(r2.ok && r2.id === id, 'logged in (id is case-insensitive)');
assert.equal(names((await b.next('chars')).list), '새캐릭,옛캐릭', 'same characters in another browser');
// a third browser with the remembered token
const c = await browser();
c.send({ op: 'resume', token: r1.token });
assert.ok((await c.next('account')).ok, 'resumed by token');
assert.equal(names((await c.next('chars')).list), '새캐릭,옛캐릭', 'same characters by token');
// the old browser key no longer owns anything; account keys can't be claimed by hello
const d = await browser();
d.send({ op: 'hello', key: oldKey });
assert.equal((await d.next('chars')).list.length, 0, 'old key emptied');
d.send({ op: 'hello', key: 'acct:' + rnd(16) });
await new Promise((r) => setTimeout(r, 300));
assert.equal(d.got.filter((m) => m.t === 'chars').length, 0, 'hello with an account key is ignored');
// mistakes
d.send({ op: 'login', id, pw: 'wrong-pw' });
assert.equal((await d.next('account')).why, '비밀번호가 맞지 않아요');
d.send({ op: 'login', id, pw: 'whatever', create: true });
assert.equal((await d.next('account')).why, '이미 있는 아이디예요');
d.send({ op: 'login', id: 'n' + rnd(4), pw });
assert.match((await d.next('account')).why, /없는 아이디/);
d.send({ op: 'login', id: 'a<b>', pw });
assert.match((await d.next('account')).why, /3~16자/);
d.send({ op: 'login', id, pw: 'wrong-again' });
assert.equal((await d.next('account')).why, '비밀번호가 맞지 않아요');
d.send({ op: 'login', id, pw }); // the 6th try, even with the right password
assert.match((await d.next('account')).why, /시도가 너무 많아요/, '5 tries per connection');
// logout ends the remembered token
c.send({ op: 'logout' }); await c.next('account');
const e = await browser();
e.send({ op: 'resume', token: r1.token });
const r3 = await e.next('account');
assert.ok(!r3.ok && r3.drop, 'token gone after logout');
// lockout: 10 wrong passwords in a row (over several connections), then even the right one waits
let wrong = 2; // two above
while (wrong < 10) { const f = await browser(); for (let i = 0; i < 5 && wrong < 10; i++, wrong++) { f.send({ op: 'login', id, pw: 'nope' + i }); await f.next('account'); } f.ws.close(); }
const g = await browser();
g.send({ op: 'login', id, pw });
assert.match((await g.next('account')).why, /잠겼어요/, 'locked after 10 wrong passwords');
for (const s of [b, c, d, e, g]) s.ws.close();
console.log('ALL ACCOUNT OK', id);
