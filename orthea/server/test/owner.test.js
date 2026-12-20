// Character ownership: each player sees, joins and deletes only their own characters (server and hosted rooms).
const O = require('../load.js');
const assert = require('assert');
const names = (box) => box.filter(m => m.t === 'chars').pop().list.map(c => c.name).sort().join(',');
const KA = 'a'.repeat(32), KB = 'b'.repeat(32);

// --- server world: keys keep players apart; a character from before keys goes to whoever joins it first
const w = new O.World({ offline: false });
w.state.chars.cold = Object.assign(w.newChar('옛날'), { id: 'cold' });
const ia = [], ib = [];
const a = w.connect(m => ia.push(m)), b = w.connect(m => ib.push(m));
w.handle(a, { op: 'hello', key: KA }); w.handle(b, { op: 'hello', key: KB });
assert.strictEqual(names(ia), '옛날'); assert.strictEqual(names(ib), '옛날');
w.handle(a, { op: 'join', id: '__proto__' });
assert.strictEqual(({}).owner, undefined, 'no prototype pollution');
w.handle(a, { op: 'join', id: 'cold' });
assert.strictEqual(w.state.chars.cold.owner, KA, 'claimed by the first joiner');
w.handle(b, { op: 'create', name: '비' });
w.handle(b, { op: 'deleteChar', id: 'cold' }); w.handle(b, { op: 'join', id: 'cold' });
assert(w.state.chars.cold, 'B cannot delete A\'s character');
assert.strictEqual(w.sessions[b].charId !== 'cold', true, 'B cannot join A\'s character');
w.handle(b, { op: 'hello', key: KB }); assert.strictEqual(names(ib), '비');
w.handle(a, { op: 'hello', key: KA }); assert.strictEqual(names(ia), '옛날');
const anon = w.connect(() => {}); w.handle(anon, { op: 'hello' });
assert.strictEqual(w.charList(w.sessions[anon]).length, 0, 'a keyless client sees nobody\'s characters');
// internal helpers ('_' names) and inherited names are not messages: _reward would count a finished quest on every call
const counters = () => JSON.stringify(w.state.chars.cold.counters);
const c0 = counters();
w.handle(a, { op: '_reward', name: 'x', title: '촌장' }); w.handle(a, { op: '_questKill', name: 'x' }); w.handle(a, { op: 'constructor' }); w.handle(a, { op: '__proto__' });
assert.strictEqual(counters(), c0, 'internal helpers are not ops');

// --- hosted room: the host (local) keeps its own; a friend sees only theirs
const h = new O.World({ offline: true, home: true });
const hi = [], fi = [];
const hs = h.connect(m => hi.push(m), true), fs = h.connect(m => fi.push(m));
h.handle(hs, { op: 'hello' }); h.handle(hs, { op: 'create', name: '방장' });
h.handle(fs, { op: 'hello', key: 'f'.repeat(32) }); assert.strictEqual(names(fi), '');
h.handle(fs, { op: 'create', name: '친구' });
h.handle(hs, { op: 'hello' }); assert.strictEqual(names(hi), '방장');
const host = Object.values(h.state.chars).find(c => c.name === '방장');
h.handle(fs, { op: 'deleteChar', id: host.id }); h.handle(fs, { op: 'join', id: host.id });
assert(h.state.chars[host.id] && h.sessions[hs].charId === host.id, 'friend cannot take the host\'s character');
console.log('ALL OWNER OK');
