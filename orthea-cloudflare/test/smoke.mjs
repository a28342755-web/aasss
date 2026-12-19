// Usage: node test/smoke.mjs [create|list] [key]     (WS_URL overrides ws://127.0.0.1:8787/ws)
// create: a new character gets live world snapshots, and a second player shows up in the first one's snapshots.
// list: expects the character an earlier run saved under [key] (persistence check after a restart).
import assert from 'node:assert/strict';

const url = process.env.WS_URL || 'ws://127.0.0.1:8787/ws';
const mode = process.argv[2] || 'create';
const randomKey = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');

async function client(key) {
  const ws = new WebSocket(url), got = [];
  ws.onmessage = (e) => got.push(JSON.parse(e.data));
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error('cannot connect to ' + url)); });
  const send = (m) => ws.send(JSON.stringify(m));
  async function until(what, find, ms = 5000) {
    const end = Date.now() + ms;
    for (;;) {
      const hit = find(got);
      if (hit) return hit;
      assert.ok(Date.now() < end, `timed out waiting for ${what}; got: ${[...new Set(got.map((m) => m.t))]}`);
      await new Promise((r) => setTimeout(r, 25));
    }
  }
  send({ op: 'hello', key });
  const { list } = await until('chars', (g) => g.find((m) => m.t === 'chars'));
  return { ws, send, until, list, key };
}

const a = await client(process.argv[3] || randomKey());
if (mode === 'list') {
  assert.ok(a.list.length >= 1, 'the saved character should be listed');
  console.log('ok: saved character found:', a.list[0].name, '; key', a.key);
} else {
  assert.equal(a.list.length, 0, 'a new key starts with no characters');
  a.send({ op: 'create', name: '스모크A' });
  await a.until('welcome', (g) => g.find((m) => m.t === 'welcome'));
  await a.until('3 snapshots', (g) => g.filter((m) => m.t === 'snap').length >= 3);
  const b = await client(randomKey());
  b.send({ op: 'create', name: '스모크B' });
  await a.until('player B in A\'s snapshots', (g) => g.find((m) => m.t === 'snap' && m.snap.avs.some((v) => v.n === '스모크B')));
  console.log('ok: snapshots flow and two players share the map; key', a.key);
  b.ws.close();
}
a.ws.close();
