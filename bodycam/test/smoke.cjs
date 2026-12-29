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
      for (const q of game.suspects) { q.p.set(1, 0, -15); q.mind.nerve = 0; } p.feet.set(8.2, 0, -7.9); p.ay = p.cy = p.by = -Math.PI / 2; run(30); const x = p.feet.x; run(60, { z: 1 }); out.walked = p.feet.x - x;
      run(1, { fire: true }); out.rounds = p.rounds; run(20); run(1, { reload: true }); const L = p.arms.bone('L Hand'), at = () => L.getWorldPosition(p.dir.clone()); out.jump = 0; for (let i = 0, a = at(); i < 150; i++) { run(1); const b = at(); out.jump = Math.max(out.jump, b.distanceTo(a)); a = b; } out.reloaded = p.rounds;
      const home = p.feet.clone(); p.feet.set(14.2, 0, -5.75); p.ay = p.cy = p.by = 0; run(30); p.rounds = 3; run(1, { reload: true }); run(50); out.room = p.near; out.low = p.low; run(110); p.feet.copy(home); p.ay = p.cy = p.by = -Math.PI / 2; run(20);          // a pillar right in front of him
      s.p.set(p.feet.x + 3, 0, p.feet.z); run(2); for (let i = 0; i < 6 && !s.dead; i++) { const c = s.rig.bone('Spine2').getWorldPosition(p.dir.clone()), m = p.muzzle.clone(); p.on.shot(m, c.sub(m).normalize()); run(3); } out.down = s.dead; out.hits = game.hits; run(120); out.fell = s.doll.parts[0].p.y; p.hp = 100;
      const a = game.suspects[1], P = a.rig.P, hands = ['R Hand', 'L Hand'].map(n => a.rig.bone(n)), last = []; a.p.set(14, 0, -3.2); a.face = 0; a.up = a.two = a.off = 1; a.mover.place(0, ['aim']); out.wrist = out.slip = 0;          // somebody aiming turns on the spot
      for (let i = 0; i < 400; i++) { const yaw = Math.floor(i / 130) * 1.3; a.mover.step(1 / 60, { x: 0, z: 0, yaw, kinds: ['aim'] }); a.face += (yaw - a.face) * .12; a.show(1 / 60); hands.forEach((h, k) => { if (last[k]) out.wrist = Math.max(out.wrist, h.quaternion.angleTo(last[k])); last[k] = h.quaternion.clone(); }); out.slip = Math.max(out.slip, a.gun.g.worldToLocal(hands[1].getWorldPosition(p.dir.clone())).distanceTo(P.hand.L.p)); }
      for (const q of game.suspects) if (!q.dead) q.die({ part: 1, zone: 1 }, p.dir.clone(), q.eye.clone()); run(200); game.manual = false; return out;
    });
    assert(r.walked > 1, 'walks'); assert.equal(r.rounds, 14); assert.equal(r.reloaded, 15); assert(r.jump < .04, 'the hand never jumps while the magazine is changed'); assert(r.room > .45 && r.low < .1, 'there is room for a reload in front of a pillar'); assert(r.down && r.hits > 0, 'a suspect falls to aimed shots'); assert(r.fell < .5, 'the body reaches the floor'); assert(r.wrist < .25, 'no wrist turns over'); assert(r.slip < .02, 'the left hand stays on the pistol');
    await done(); assert.equal(await text('#verdict'), '3층을 확보했다'); await page.click('#again');
    assert.deepEqual(await page.evaluate(() => [game.mode, game.suspects.filter(s => !s.dead).length, game.player.hp, game.player.rounds]), ['play', 7, 100, 15]);
    const m = await page.evaluate(() => {              // they know only what they saw or heard, take cover and change an empty magazine
      game.manual = true; const p = game.player, all = game.suspects, out = {}, off = s => Math.hypot(s.mind.mem.x - p.feet.x, s.mind.mem.z - p.feet.z); run(60); out.calm = all.filter(s => s.mode === 'calm').length; run(1, { fire: true }); run(150); const know = all.filter(s => s.mode !== 'calm' && s.mind.mem); out.warned = know.length; out.guess = Math.max(...know.map(off)); out.exact = know.filter(s => off(s) < .02).length;
      run(480); out.exposed = all.filter(s => !s.vis && game.space.sees(p.eye, s.eye)).length; const s = all.find(s => s.mind.plan === 'hold' && !s.path.length) ?? all[0]; s.rounds = 0; s.mind.lost = 5; run(330); out.reloaded = s.rounds; game.manual = false;
      out.voices = ['see', 'body', 'lost', 'flank', 'reload', 'rush', 'hurt', 'listen'].flatMap(w => ['A', 'B', 'C'].map(v => game.sound.play(w + v, { gain: .01 }))).filter(Boolean).length; return out;
    });
    assert.deepEqual([m.calm, m.warned, m.exact, m.reloaded, m.voices], [7, 7, 0, 15, 24], JSON.stringify(m)); assert(m.guess < 12 && m.exposed < 3, JSON.stringify(m));
    const [back, front] = await page.evaluate(async () => {        // his own body keeps light from behind off his arms, and leaves light from ahead alone
      const { inFront } = await import('./js/people.js'), { Vector3 } = await import('./vendor/three.min.js'); return [.6, -.6].map(z => { const sh = Array.from({ length: 9 }, (_, i) => new Vector3().setScalar(i ? i === 2 ? z : 0 : 1)); inFront(sh, 0); const n = Math.sign(z); return sh[0].x + sh[2].x * n + sh[6].x * 2; });
    });
    assert(back < .7 && front > 1.3, `arms lit from behind ${back}, from ahead ${front}`);
    const [gave, rests] = await page.evaluate(async () => {          // somebody walks through a curtain
      const { U } = await import('./js/shade.js'), { world } = game, [x0, x1, z] = world.meta.curtains[0], c = U.uCloth.value[0]; let most = 0; for (let t = 0; t < 6; t += 1 / 60) { world.brush(1 / 60, [{ x: (x0 + x1) / 2, z: z - 1 + t * 1.4 }], () => {}); most = Math.max(most, Math.abs(c.z)); } return [most, Math.abs(c.z)]; });
    assert(gave > .4 && gave <= .5 && rests < .02, `curtain pushed ${gave}, hangs off by ${rests}`);
    const [quiet, shot] = await page.evaluate(async () => {          // the empty building stays far below a shot
      const real = window.AudioContext; let c; window.AudioContext = function () { c = new OfflineAudioContext(2, 144000, 48000); Object.defineProperty(c, 'state', { value: 'running' }); c.resume = async () => {}; return c; };
      const s = await (await import('/js/sound.js')).loadSound(); s.start(); window.AudioContext = real; s.play('shot', { gain: 3.2, wet: .8, delay: 1.5 }); const x = (await c.startRendering()).getChannelData(0); return [[24000, 67200], [72000, 76800]].map(([a, b]) => 10 * Math.log10(x.slice(a, b).reduce((q, v) => q + v * v, 0) / (b - a)));
    });
    assert(quiet < -35 && shot > -14, `quiet ${quiet} dB, shot ${shot} dB`);
    await page.evaluate(() => { game.manual = true; run(5); const p = game.player, V = p.dir.constructor, o = new V(p.feet.x, 1.4, p.feet.z + 1); for (let i = 0; i < 20 && !p.dead; i++) game.enemyShot(game.suspects[0], o, new V(p.eye.x, p.eye.y - .3, p.eye.z).sub(o).normalize(), 2); run(230); game.manual = false; return p.dead; }).then(dead => assert(dead, 'four or five hits kill the player'));
    await done(); assert.equal(await text('#verdict'), '총에 맞아 쓰러졌다'); assert.deepEqual(errors, []); console.log('ok', r, m, { quiet, shot });
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
