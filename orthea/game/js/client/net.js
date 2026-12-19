// Transports: offline (the World runs in this page, saved to localStorage), online (WebSocket to orthea/server),
// and rooms: a player's page hosts its World and friends join by code over WebRTC (signalling via the free PeerJS cloud).
var O = globalThis.O || (globalThis.O = {});

O.net = (function () {
  var KEY = 'orthea.world.v1', PREFIX = 'orthea-', CODE = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I to misread
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function put(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* quota or private mode: lasts this visit only */ } }
  function storage() {
    return {
      load: function () { try { var s = get(KEY); return s ? JSON.parse(s) : null; } catch (e) { return null; } },
      save: function (state) { put(KEY, JSON.stringify(state)); }
    };
  }
  function rand(n, chars) { var b = new Uint8Array(n), s = ''; crypto.getRandomValues(b); for (var i = 0; i < n; i++) s += chars ? chars[b[i] % chars.length] : (b[i] + 256).toString(16).slice(1); return s; }
  // A random key per server or room proves which characters are yours; a different one per place, so no host can reuse it elsewhere.
  function ownerKey(dest) {
    var all = {}; try { all = JSON.parse(get('orthea.keys')) || {}; } catch (e) { /* first visit */ }
    if (!all[dest]) { all[dest] = rand(16); put('orthea.keys', JSON.stringify(all)); }
    return all[dest];
  }

  // a player whose app was killed never says goodbye: drop the link once it has been gone for 8 s
  function dropWhenLost(conn) { var t = null; conn.on('iceStateChanged', function (st) { clearTimeout(t); if (st === 'disconnected') t = setTimeout(function () { conn.close(); }, 8000); }); }

  function Local() {
    var self = this;
    this.offline = true;
    this.inbox = [];
    this.world = new O.World({ offline: true, persist: storage(), home: true });
    this.sid = this.world.connect(function (m) { self.inbox.push(m); }, true);
  }
  Local.prototype.send = function (m) { this.world.handle(this.sid, m); };
  Local.prototype.tick = function (dt) { this.world.tick(dt); };
  Local.prototype.poll = function () { var b = this.inbox; this.inbox = []; return b; };
  Local.prototype.instance = function (sub) { return this.world.instances[sub]; };
  Local.prototype.close = function () { this.closed = true; if (this.peer) this.peer.destroy(); this.world.save(); };
  // Opens this page's world to friends. The code stays the same on this device, so friends' keys and invite links keep working.
  // shortcut: the world only runs while this page is on screen (it ticks with the frame loop), upgrade to orthea/server for an always-on world.
  Local.prototype.host = function (onState) {
    var self = this, w = this.world, code = get('orthea.room');
    if (!/^[A-Z2-9]{5}$/.test(code || '')) { code = rand(5, CODE); put('orthea.room', code); }
    w.opts.offline = false; // a shared world: friends get snapshots and nobody warps time
    this.code = code; this.peers = 0; this.status = '여는 중';
    (function open() {
      var peer = self.peer = new Peer(PREFIX + code);
      peer.on('open', function () { self.status = ''; onState('open'); });
      peer.on('disconnected', function () { if (!self.closed && !peer.destroyed) peer.reconnect(); }); // friends already in stay; this lets new ones find us again
      peer.on('error', function (e) {
        if (e.type === 'unavailable-id' && !self.closed) { peer.destroy(); self.status = '여는 중'; setTimeout(open, 5000); return; } // the cloud keeps our last visit's id for up to a minute
        self.status = '연결 실패'; onState('error', e.type);
      });
      peer.on('connection', function (conn) {
        var sid = null, budget = 120, refill = null;
        dropWhenLost(conn);
        conn.on('open', function () {
          if (self.peers >= 7) { conn.send(JSON.stringify({ t: 'msg', text: '방이 가득 찼다 (최대 8명)', kind: 'bad' })); setTimeout(function () { conn.close(); }, 500); return; }
          sid = w.connect(function (m) { if (conn.open) conn.send(JSON.stringify(m)); });
          refill = setInterval(function () { budget = 120; }, 1000);
          self.peers++; onState('join');
        });
        conn.on('data', function (d) { // friends are untrusted: the same guards as orthea/server
          if (sid === null || --budget < 0 || typeof d !== 'string' || d.length > 65536) return;
          var m; try { m = JSON.parse(d); } catch (e) { return; }
          if (m && typeof m.op === 'string' && m.op !== 'timewarp') w.handle(sid, m);
        });
        conn.on('close', function () { clearInterval(refill); if (sid !== null) { w.disconnect(sid); sid = null; self.peers--; onState('leave'); } });
      });
    })();
  };

  function Remote(url, onState) {
    var self = this;
    this.offline = false;
    this.inbox = [];
    this.ready = false;
    this.key = ownerKey(url);
    this.ws = new WebSocket(url);
    this.ws.onopen = function () { self.ready = true; (self.queue || []).forEach(function (m) { self.ws.send(JSON.stringify(m)); }); self.queue = []; onState && onState('open'); };
    this.ws.onmessage = function (e) { try { self.inbox.push(JSON.parse(e.data)); } catch (err) { /* ignore malformed */ } };
    this.ws.onclose = function () { self.ready = false; onState && onState('close'); };
    this.ws.onerror = function () { onState && onState('error'); };
    this.queue = [];
  }
  Remote.prototype.send = function (m) { if (this.ready) this.ws.send(JSON.stringify(m)); else this.queue.push(m); };
  Remote.prototype.tick = function () {};
  Remote.prototype.poll = function () { var b = this.inbox; this.inbox = []; return b; };
  Remote.prototype.instance = function () { return null; };
  Remote.prototype.close = function () { try { this.ws.close(); } catch (e) { /* already closed */ } };

  // Joins a friend's room by code. To the game it is a Remote: the same messages, sent as JSON text.
  function Room(code, onState) {
    var self = this, peer = new Peer();
    this.offline = false;
    this.inbox = [];
    this.queue = [];
    this.ready = false;
    this.key = ownerKey('room:' + code);
    this.ws = { send: function (s) { self.conn.send(s); }, close: function () { peer.destroy(); } }; // what Remote's send and close drive
    peer.on('open', function () {
      var c = self.conn = peer.connect(PREFIX + code, { reliable: true });
      dropWhenLost(c);
      c.on('open', function () { self.ready = true; self.queue.forEach(function (m) { c.send(JSON.stringify(m)); }); self.queue = []; onState('open'); });
      c.on('data', function (d) { if (typeof d !== 'string') return; try { self.inbox.push(JSON.parse(d)); } catch (e) { /* ignore malformed */ } });
      c.on('close', function () { self.ready = false; onState('close'); });
      c.on('error', function () { if (!self.ready) onState('error'); }); // found the room but no direct or relayed route opened
    });
    peer.on('error', function (e) { onState(e.type === 'peer-unavailable' ? 'missing' : 'error'); });
  }
  Room.prototype = Object.create(Remote.prototype);
  return { Local: Local, Remote: Remote, Room: Room, KEY: KEY };
})();
