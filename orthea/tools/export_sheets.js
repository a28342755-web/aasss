#!/usr/bin/env node
// Export the game's character animation as sprite sheets: one transparent PNG strip per job and motion (uniform 96x80
// cells, feet on the same baseline, facing right) plus sheet.json per job with frame counts, anchor, durations and, for
// attacks and skills, the frames of the windup / active / cancel and cast / release phases. The sheets come from the same
// skeletal rig the game draws live, so they stay in sync with it.
//
// Usage: node orthea/tools/export_sheets.js [job ids...]   (default: all 186 jobs; output: orthea/build/sheets/<job>/)
// Needs Playwright with Chromium (npm i -D playwright && npx playwright install chromium).
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const GAME = path.join(__dirname, '..', 'game'), OUT = path.join(__dirname, '..', 'build', 'sheets');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json' };

const server = http.createServer((req, res) => {
  const f = path.join(GAME, decodeURIComponent(req.url.split('?')[0]));
  if (!f.startsWith(GAME)) { res.writeHead(403); res.end(); return; } // stay inside the game folder
  fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(d); });
});

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const b = await chromium.launch(), p = await b.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://127.0.0.1:' + server.address().port + '/index.html'); await p.waitForFunction(() => window.O && O.rig && O.motion);
  const jobs = process.argv.length > 2 ? process.argv.slice(2) : await p.evaluate(() => Object.keys(O.prog.jobById));
  let files = 0;
  for (const id of jobs) {
    const job = await p.evaluate(id => {
      const W = { knight: 'sword', warrior: 'axe', lancer: 'spear', archer: 'bow', rogue: 'dagger', mage: 'staff', summoner: 'staff', cleric: 'book', martial: null, huntsman: 'bow',
        swordsman: 'sword', tactician: 'book', farm: 'ceres_scythe', craft: 'goliath_hammer', econ: 'golden_abacus', academic: 'book', art: 'iris_brush', social: 'seraphim_baton', unique: 'staff' };
      const R = O.rig, jb = O.prog.jobById[id], wp = W[jb.family], T = O.DATA.T, base = R.base(wp), wt = T.weapons[wp] || {}, sk = O.util.byId(O.DATA.skills);
      const look = O.sprites.lookFor({ skin: 0, hair: 0, color: 0 }, jb.family, null, wp, jb.family === 'knight' ? 'shield' : null, id);
      const list = [[R.idleAnim(jb.family, jb.id)], ['idle'], ['walk'], ['run'], ['jump_prep'], ['air'], ['land'], ['climb'], [R.dodgeAnim(jb.family)], ['guard_raise'], [R.guardAnim(wp, !!look.shield)],
        ['guard_hit'], ['guard_parry'], ['hurt'], ['hurt_back'], ['knockback'], ['wallhit'], ['down'], ['frozen'], ['cower'], ['dazed'], ['dead']];
      const chain = []; for (let n = 0; n < 4; n++) chain.push(R.attackAnim(wp, jb.family, n, jb.tier));
      [...new Set(chain)].forEach(a => list.push([a, { dur: wt.hitTime || 0.6 }]));
      list.push(['atk_riposte', { dur: wt.hitTime || 0.6 }]);
      ['a1', 'a2', 'a3'].forEach(slot => { const s = sk[id + '.' + slot]; if (!s) return; const fx = O.skillparse.get(s), key = O.motion.anims(s.id, wp);
        list.push([key + ':c', { dur: fx.cast || 0, skill: s.id, name: s.name, phase: 'cast', motion: O.motion.arch(s.id) }]);
        list.push([key + ':r', { dur: Math.max(0.3, fx.recovery || 0.35), skill: s.id, name: s.name, phase: 'release', motion: O.motion.arch(s.id) }]); });
      const anims = {}, pngs = {};
      list.forEach(([name, meta]) => {
        const A = R.ANIM[name]; if (!A) return;
        const n = A.frames.length, c = document.createElement('canvas'), g = c.getContext('2d'); c.width = R.CW * n; c.height = R.CH;
        for (let i = 0; i < n; i++) g.drawImage(R.frame(look, name, i), i * R.CW, 0);
        const file = name.replace(/[:.]/g, '_') + '.png', a = { file: file, frames: n, loop: !!A.loop, fps: A.fps };
        if (meta) Object.assign(a, meta);
        if (A.cancel) { a.windupEnd = Math.ceil(0.25 * (n - 1)); a.active = [a.windupEnd, Math.floor(0.45 * (n - 1))]; a.cancel = Math.round(A.cancel * (n - 1)); } // frame i sits at t = i/(n-1)
        anims[name] = a; pngs[file] = c.toDataURL('image/png').split(',')[1];
      });
      return { meta: { job: id, name: jb.name, eng: jb.eng, family: jb.family, kind: jb.kind, tier: jb.tier, weapon: wp, realm: O.sprites.realmOf(id), cell: [R.CW, R.CH], anchor: [R.FX, R.FY], facing: 'right', anims: anims }, pngs: pngs };
    }, id);
    const dir = path.join(OUT, id); fs.mkdirSync(dir, { recursive: true });
    for (const f in job.pngs) { fs.writeFileSync(path.join(dir, f), Buffer.from(job.pngs[f], 'base64')); files++; }
    fs.writeFileSync(path.join(dir, 'sheet.json'), JSON.stringify(job.meta, null, 1));
    process.stdout.write('.');
  }
  console.log('\n' + jobs.length + ' jobs, ' + files + ' sheets -> ' + OUT + (errs.length ? '\nPAGE ERRORS:\n' + errs.slice(0, 5).join('\n') : ''));
  await b.close(); server.close();
  if (errs.length) process.exit(1);
})();
