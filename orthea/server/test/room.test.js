// Rooms (game/js/client/net.js) against a fake PeerJS: the host's guards on friends' messages, and what a joiner is told.
const O = require('../load.js');
const assert = require('assert');
require('../../game/js/client/net.js');

function Em() { this.h = {}; }
Em.prototype.on = function (e, f) { (this.h[e] = this.h[e] || []).push(f); return this; };
Em.prototype.emit = function (e, a) { (this.h[e] || []).forEach(f => f(a)); };
class Conn extends Em { constructor() { super(); this.open = false; this.sent = []; } send(s) { this.sent.push(s); } close() { if (this.open) { this.open = false; this.emit('close'); } } } // PeerJS says close only once open
const peers = [];
globalThis.Peer = class extends Em { constructor(id) { super(); this.id = id; this.conns = []; peers.push(this); } connect() { const c = new Conn(); this.conns.push(c); return c; } destroy() { this.destroyed = true; } reconnect() {} };
const opened = (c) => { c.open = true; c.emit('open'); return c; };

// --- joiner: a room that is found but never opens a route must say so, not wait forever
let st = [];
new O.net.Room('ABCDE', s => st.push(s));
let p = peers.pop(); p.emit('open');
p.conns[0].emit('error', { type: 'negotiation-failed' });
assert.deepStrictEqual(st, ['error'], 'failed route reported');

st = [];
const room = new O.net.Room('ABCDE', s => st.push(s));
p = peers.pop(); p.emit('open');
room.send({ op: 'hello', key: room.key });
const rc = opened(p.conns[0]);
assert.strictEqual(JSON.parse(rc.sent[0]).op, 'hello', 'messages queued before open are sent on open');
rc.emit('error', {}); rc.close();
assert.deepStrictEqual(st, ['open', 'close'], 'after open, a drop reads as close, not error');
st = []; new O.net.Room('ZZZZZ', s => st.push(s)); peers.pop().emit('error', { type: 'peer-unavailable' });
assert.deepStrictEqual(st, ['missing'], 'wrong code');

// --- host: friends are untrusted, the same guards as orthea/server
const L = new O.net.Local(), hs = [];
L.host(s => hs.push(s));
const hp = peers.pop(); hp.emit('open');
assert.strictEqual(hp.id, 'orthea-' + L.code); assert(/^[A-Z2-9]{5}$/.test(L.code));
assert.strictEqual(L.world.opts.offline, false, 'a hosted world sends snapshots and has no time warp');
const seen = [], handle = L.world.handle;
L.world.handle = function (sid, m) { seen.push(m.op); return handle.call(this, sid, m); };
const f = new Conn(); hp.emit('connection', f); opened(f);
f.emit('data', JSON.stringify({ op: 'hello', key: 'k'.repeat(32) }));
assert(f.sent.some(s => JSON.parse(s).t === 'chars'), 'friend gets a character list');
[JSON.stringify({ op: 'timewarp', hours: 99 }), { op: 'noop' }, '{bad', JSON.stringify({ op: 7 }), JSON.stringify({ op: 'x', pad: 'a'.repeat(70000) })].forEach(d => f.emit('data', d));
assert.deepStrictEqual(seen, ['hello'], 'timewarp, non-text, bad JSON, bad op and oversize are all dropped');
for (let i = 0; i < 200; i++) f.emit('data', JSON.stringify({ op: 'noop' }));
assert.strictEqual(seen.length, 120 - 5, 'at most 120 messages a second, the 5 dropped ones included');
const more = [];
for (let i = 0; i < 6; i++) { const c = new Conn(); hp.emit('connection', c); more.push(opened(c)); }
assert.strictEqual(L.peers, 7);
const ninth = new Conn(); hp.emit('connection', ninth); opened(ninth);
assert.strictEqual(L.peers, 7, 'room holds 8 with the host');
assert(/가득/.test(JSON.parse(ninth.sent[0]).text), 'the ninth is told the room is full');
const sessions = Object.keys(L.world.sessions).length;
f.close();
assert.strictEqual(L.peers, 6); assert.strictEqual(Object.keys(L.world.sessions).length, sessions - 1, 'a friend who leaves frees their session');
assert.deepStrictEqual(hs.filter(s => s !== 'join'), ['open', 'leave']);
more.forEach(c => c.close()); L.close(); // clears the refill timers so Node can exit
console.log('ALL ROOM OK');
