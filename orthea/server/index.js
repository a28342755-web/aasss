// Orthea online server: serves ../game over HTTP and runs the shared WorldServer behind a WebSocket (same protocol as offline).
// usage: npm install && node index.js [port]   then open http://host:port and choose "온라인 접속" with ws://host:port
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');
const O = require('./load.js');

const PORT = +(process.argv[2] || process.env.PORT || 8080);
const GAME = path.join(__dirname, '..', 'game');
const DATA = path.join(__dirname, 'data');
const SAVE = path.join(DATA, 'world.json');
fs.mkdirSync(DATA, { recursive: true });

const persist = {
  load() { try { return JSON.parse(fs.readFileSync(SAVE, 'utf8')); } catch (e) { return null; } },
  save(state) { const tmp = SAVE + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(state)); fs.renameSync(tmp, SAVE); } // atomic: no torn saves on crash
};
const world = new O.World({ offline: false, persist });

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent((req.url || '/').split('?')[0]);
  const file = path.normalize(path.join(GAME, url === '/' ? 'index.html' : url));
  if (!file.startsWith(GAME)) { res.writeHead(403); return res.end(); } // no path traversal outside game/
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(buf);
  });
});

const wss = new WebSocketServer({ server, maxPayload: 64 * 1024 });
wss.on('connection', ws => {
  const sid = world.connect(msg => { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); });
  let budget = 120; // simple flood guard: ~120 messages per second per client
  const refill = setInterval(() => { budget = 120; }, 1000);
  ws.on('message', data => {
    if (--budget < 0) return;
    let msg; try { msg = JSON.parse(data); } catch (e) { return; }
    if (!msg || typeof msg.op !== 'string') return;
    if (msg.op === 'timewarp') return; // dev-only (offline)
    world.handle(sid, msg);
  });
  ws.on('close', () => { clearInterval(refill); world.disconnect(sid); });
});

let last = Date.now();
setInterval(() => { const now = Date.now(); world.tick((now - last) / 1000); last = now; }, 1000 / 30);
process.on('SIGINT', () => { world.save(); process.exit(0); });
process.on('SIGTERM', () => { world.save(); process.exit(0); });
server.listen(PORT, () => console.log('Orthea server on http://localhost:' + PORT + '  (WebSocket ws://localhost:' + PORT + ')'));
