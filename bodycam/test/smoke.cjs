// Plays the real page in Chromium: walk, shoot, reload, win, restart, lose.   node test/smoke.cjs
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert'), { chromium } = require('playwright');
const root = path.join(__dirname, '..'), types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };
const server = http.createServer((q, a) => { const f = path.join(root, path.normalize(decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'))); fs.readFile(f, (e, d) => { a.writeHead(e ? 404 : 200, { 'content-type': types[path.extname(f)] ?? 'text/plain' }); a.end(e ? '' : d); }); });
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  try {
    const page = await browser.newPage({ viewport: { width: 640, height: 360 } }), errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => m.type() === 'error' && errors.push(m.text())); page.on('response', r => r.status() >= 400 && errors.push(r.status() + ' ' + r.url()));
    await page.goto(`http://127.0.0.1:${server.address().port}/?lite`); await page.click('#start', { timeout: 60000 }); const done = () => page.waitForFunction(() => game.mode === 'end', null, { timeout: 20000 }), text = id => page.textContent(id);
    await page.evaluate(() => { game.manual = true; window.run = (n, i) => { for (let k = 0; k < n; k++) game.tick(1 / 60, { x: 0, z: 0, yaw: 0, pitch: 0, lean: 0, ...i }); }; });      // the test owns the clock: drawing without a GPU is slow
    const r = await page.evaluate(() => {
      const p = game.player, out = {}, s = game.suspects[0];
      for (const q of game.suspects) { q.p.set(1, 0, -15); q.nerve = 0; } p.feet.set(8.2, 0, -7.9); p.ay = p.cy = p.by = -Math.PI / 2; run(30); const x = p.feet.x; run(60, { z: 1 }); out.walked = p.feet.x - x;
      run(1, { fire: true }); out.rounds = p.rounds; run(20); run(1, { reload: true }); run(150); out.reloaded = p.rounds;
      s.p.set(p.feet.x + 3, 0, p.feet.z); run(2); for (let i = 0; i < 6 && !s.dead; i++) { const c = s.rig.bone('Spine2').getWorldPosition(p.dir.clone()), m = p.muzzle.clone(); p.on.shot(m, c.sub(m).normalize()); run(3); } out.down = s.dead; out.hits = game.hits; run(120); out.fell = s.doll.parts[0].p.y; p.hp = 100;
      for (const q of game.suspects) if (!q.dead) q.die({ part: 1, zone: 1 }, p.dir.clone(), q.eye.clone()); run(200); game.manual = false; return out;
    });
    assert(r.walked > 1, 'walks'); assert.equal(r.rounds, 14); assert.equal(r.reloaded, 15); assert(r.down && r.hits > 0, 'a suspect falls to aimed shots'); assert(r.fell < .5, 'the body reaches the floor');
    await done(); assert.equal(await text('#verdict'), '3층을 확보했다'); await page.click('#again');
    assert.deepEqual(await page.evaluate(() => [game.mode, game.suspects.filter(s => !s.dead).length, game.player.hp, game.player.rounds]), ['play', 7, 100, 15]);
    await page.evaluate(() => { game.manual = true; run(5); const p = game.player, V = p.dir.constructor, o = new V(p.feet.x, 1.4, p.feet.z + 1); for (let i = 0; i < 20 && !p.dead; i++) game.enemyShot(game.suspects[0], o, new V(p.eye.x, p.eye.y - .3, p.eye.z).sub(o).normalize(), 2); run(230); game.manual = false; return p.dead; }).then(dead => assert(dead, 'four or five hits kill the player'));
    await done(); assert.equal(await text('#verdict'), '총에 맞아 쓰러졌다'); assert.deepEqual(errors, []); console.log('ok', r);
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
