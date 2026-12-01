// Transports: offline (the World runs in this page, saved to localStorage) and online (WebSocket to orthea/server).
var O = globalThis.O || (globalThis.O = {});

O.net = (function () {
  var KEY = 'orthea.world.v1';
  function storage() {
    return {
      load: function () { try { var s = localStorage.getItem(KEY); return s ? JSON.parse(s) : null; } catch (e) { return null; } },
      save: function (state) { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* quota or private mode: play continues */ } }
    };
  }
  function Local() {
    var self = this;
    this.offline = true;
    this.inbox = [];
    this.world = new O.World({ offline: true, persist: storage() });
    this.sid = this.world.connect(function (m) { self.inbox.push(m); });
  }
  Local.prototype.send = function (m) { this.world.handle(this.sid, m); };
  Local.prototype.tick = function (dt) { this.world.tick(dt); };
  Local.prototype.poll = function () { var b = this.inbox; this.inbox = []; return b; };
  Local.prototype.instance = function (sub) { return this.world.instances[sub]; };
  Local.prototype.close = function () { this.world.save(); };

  function Remote(url, onState) {
    var self = this;
    this.offline = false;
    this.inbox = [];
    this.ready = false;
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
  return { Local: Local, Remote: Remote, KEY: KEY };
})();
