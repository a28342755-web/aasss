#!/usr/bin/env node
// Motion QA for every job and every active skill, in a real browser.
// Static pass (all jobs): the family's idle / dodge / guard, the movement and reaction motions, the attack chain for the job's
// tier, and the cast and release motion of each active skill all exist and draw non-empty frames; every weapon in every family
// gets a combo of tier + 1 different moves; skill motions are checked for exact duplicates and a job's three skills for a shared
// archetype; every gathering node type has its own work motion; the frame-data numbers match the spec.
// Live pass: the game is started and every active skill is used by the player; its own cast or release motion must appear on
// screen.
//
// Usage: node orthea/tools/verify_motions.js [--static] [i/n]   (needs Playwright with Chromium; i/n: that part of the skills, so that n can run at once)
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const GAME = path.join(__dirname, '..', 'game');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const f = path.join(GAME, decodeURIComponent(req.url.split('?')[0]));
  if (!f.startsWith(GAME)) { res.writeHead(403); res.end(); return; } // stay inside the game folder
  fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(d); });
});

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const url = 'http://127.0.0.1:' + server.address().port + '/index.html';
  const b = await chromium.launch(), p = await b.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(url); await p.waitForFunction(() => window.O && O.rig && O.motion);

  const S = await p.evaluate(() => {
    const W = { knight: 'sword', warrior: 'axe', lancer: 'spear', archer: 'bow', rogue: 'dagger', mage: 'staff', summoner: 'staff', cleric: 'book', martial: null, huntsman: 'bow',
      swordsman: 'sword', tactician: 'book', farm: 'ceres_scythe', craft: 'goliath_hammer', econ: 'golden_abacus', academic: 'book', art: 'iris_brush', social: 'seraphim_baton', unique: 'staff' };
    const WORK = ['till', 'dig', 'sow', 'harvest', 'hammer', 'stir', 'repair', 'inspect', 'trade', 'carry', 'map', 'survey', 'play', 'paint', 'sculpt', 'dance', 'rescue', 'guide', 'tend', 'write', 'orate', 'fish'];
    const BASE = ['walk', 'run', 'jump_prep', 'air', 'land', 'climb', 'skid', 'guard_raise', 'guard_hit', 'guard_parry', 'hurt', 'hurt_back', 'knockback', 'wallhit', 'down', 'frozen', 'cower', 'dazed', 'dead', 'atk_riposte'];
    const R = O.rig, sk = O.util.byId(O.DATA.skills), jobs = Object.values(O.prog.jobById), bad = [], sig = {}, arch = {}, kinds = {}, chainByTier = {}, uniq = {};
    let frames = 0, motions = 0, actives = 0, special = 0, specialWork = 0, sharedArch = 0, combos = 0;
    function check(look, name, who) {
      const A = R.ANIM[name]; if (!A) { bad.push(who + ': missing motion ' + name); return; }
      motions++;
      for (let i = 0; i < A.frames.length; i++) {
        const c = R.frame(look, name, i), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0;
        for (let k = 3; k < d.length; k += 4) if (d[k]) n++;
        if (n < 80) bad.push(who + ': empty frame ' + name + ' #' + i); frames++;
      }
    }
    jobs.forEach((jb, k) => {
      const wp = W[jb.family]; kinds[jb.kind] = (kinds[jb.kind] || 0) + 1;
      if (!(jb.family in W)) bad.push(jb.id + ': family without a weapon kit ' + jb.family);
      const look = O.sprites.lookFor({ skin: k % 4, hair: k % 6, color: k % 8 }, jb.family, null, wp, jb.family === 'knight' ? 'shield' : null, jb.id);
      const chain = new Set(); for (let n = 0; n < 4; n++) chain.add(R.attackAnim(wp, jb.family, n, jb.tier));
      (chainByTier[jb.tier] = chainByTier[jb.tier] || {})[chain.size] = (chainByTier[jb.tier][chain.size] || 0) + 1;
      if (chain.size !== jb.tier + 1) bad.push(jb.id + ': attack chain of ' + chain.size + ' moves at tier ' + jb.tier);
      const own = [R.idleAnim(jb.family, jb.id), R.dodgeAnim(jb.family), R.guardAnim(wp, !!look.shield)].concat([...chain]);
      own.concat(BASE).forEach(n => check(look, n, jb.id));
      Object.keys(sk).filter(id => sk[id].job === jb.id && /\.a1$/.test(id)).forEach(first => { const pre = first.slice(0, -3), ar = []; // one set of three, the dragon tamer's three
      ['a1', 'a2', 'a3'].forEach(slot => {
        const s = sk[pre + '.' + slot]; if (!s) { bad.push(pre + ': missing skill ' + slot); return; }
        actives++;
        if (!O.skillparse.get(s).active) bad.push(s.id + ': skill is not usable (not active)');
        const key = O.motion.anims(s.id, wp); check(look, key + ':c', s.id); check(look, key + ':r', s.id);
        const a = O.motion.arch(s.id); ar.push(a); arch[a] = (arch[a] || 0) + 1;
        const g = JSON.stringify(R.ANIM[key + ':c'].frames) + JSON.stringify(R.ANIM[key + ':r'].frames); (sig[g] = sig[g] || []).push(s.id);
        if (jb.kind === 'special') { special++; if (WORK.indexOf(a) >= 0) specialWork++; }
      });
      if (ar.length === 3 && new Set(ar).size < 3) { sharedArch++; bad.push(pre + ': skills share an archetype ' + ar.join(',')); }
      });
      uniq[own.join('|')] = 1; // the job's own motion set (idle, dodge, guard, attack chain)
    });
    // any weapon in any family: the combo has tier + 1 different moves, all drawn
    const weapons = [...new Set(Object.keys(O.DATA.T.weapons).concat(Object.values(W)))];
    Object.keys(W).forEach(f => weapons.forEach(w => [1, 2, 3].forEach(t => {
      const c = new Set(); for (let n = 0; n < 4; n++) c.add(R.attackAnim(w, f, n, t)); combos++;
      if (c.size !== t + 1) bad.push('chain ' + f + '+' + w + ' tier ' + t + ': ' + [...c].join(' ')); c.forEach(a => { if (!R.ANIM[a]) bad.push('chain ' + f + '+' + w + ': missing ' + a); });
    })));
    // every gathering node type of every area has a work motion of its own (not the fallback)
    const types = {}; O.DATA.world.subregions.forEach(s => { try { (O.mapgen.build(s.id).nodes || []).forEach(n => { types[n.type] = 1; }); } catch (e) { bad.push('map ' + s.id + ': ' + e.message); } });
    const nodeTypes = Object.keys(types), noWork = nodeTypes.filter(t => !O.motion.NODE[t]);
    noWork.forEach(t => bad.push('node ' + t + ': no work motion of its own'));
    nodeTypes.forEach(t => { const key = O.motion.work(O.motion.forNode(t), 'ceres_scythe'); if (!R.ANIM[key + ':c'] || !R.ANIM[key + ':r']) bad.push('node ' + t + ': missing work motion'); });
    // frame data against the spec
    const F = O.DATA.T.frames, Wt = O.DATA.T.weapons, spec = [['검 타격', Wt.sword && Wt.sword.hitTime, 0.8], ['도끼', Wt.axe && Wt.axe.hitTime, 1.11], ['창', Wt.spear && Wt.spear.hitTime, 0.95],
      ['활', Wt.bow && Wt.bow.hitTime, 1], ['지팡이', Wt.staff && Wt.staff.hitTime, 1.05], ['마도서', Wt.book && Wt.book.hitTime, 0.83], ['단검', Wt.dagger && Wt.dagger.hitTime, 0.57],
      ['방패', Wt.shield && Wt.shield.hitTime, 1], ['이동 m/s', F.moveSpeed, 5.5], ['점프 m', F.jumpHeight, 2.4], ['중력', F.gravity, 24], ['점프 준비 s', F.jumpStart, 0.03], ['착지 s', F.landing, 0.06],
      ['회피 시작', F.dodge.startup, 0.03], ['회피 무적', F.dodge.iframe, 0.25], ['회피 회복', F.dodge.recovery, 0.12], ['회피 END', F.dodge.end, 12], ['회피 쿨', F.dodge.cd, 1.2],
      ['가드 시작', F.guard.startup, 0.05], ['가드 각도', F.guard.arc, 120], ['퍼펙트 가드', F.justGuard.window, 0.2], ['경직', F.hitstun, 0.25], ['피격 무적', F.postHit, 0.4],
      ['넉백 m/s', F.kbSpeed, 10], ['공격 분할', F.attackSplit.join('/'), '0.25/0.2/0.55'], ['캔슬(후딜 비율)', F.cancelAt, 0.5], ['검 캔슬', Wt.sword && Wt.sword.cancelAt, 0.3], ['단검 캔슬', Wt.dagger && Wt.dagger.cancelAt, 0.3]];
    const off = spec.filter(x => x[1] !== x[2]).map(x => x[0] + ' ' + x[1] + ' (명세 ' + x[2] + ')');
    const dups = Object.values(sig).filter(v => v.length > 1);
    return { jobs: jobs.length, kinds, actives, motions, frames, special, specialWork, sharedArch, combos, ownSets: Object.keys(uniq).length, chainByTier, arch,
      distinctSkillMotions: Object.keys(sig).length, dups: dups.slice(0, 10), nodeTypes: nodeTypes.length, noWork, specOff: off, specN: spec.length, bad: bad.slice(0, 40), badN: bad.length };
  });
  console.log('직업 ' + S.jobs + ' (' + Object.entries(S.kinds).map(e => e.join(' ')).join(', ') + '), 액티브 스킬 ' + S.actives);
  console.log('모션 ' + S.motions + '개, 프레임 ' + S.frames + '장 렌더 · 직업별 고유 동작 묶음(대기·회피·가드·연계) ' + S.ownSets + '가지');
  console.log('티어별 연계 길이 ' + JSON.stringify(S.chainByTier) + ' · 계열×무기×티어 ' + S.combos + '조합 모두 티어+1개의 서로 다른 동작인지 검사');
  console.log('스킬 모션: 서로 다른 모션 ' + S.distinctSkillMotions + ' / ' + S.actives + ', 완전 중복 ' + S.dups.length + (S.dups.length ? ' ' + JSON.stringify(S.dups) : '') + ', 스킬끼리 원형이 겹치는 직업 ' + S.sharedArch);
  console.log('특수 직업 스킬 ' + S.special + '개 중 작업 동작 ' + S.specialWork);
  console.log('원형 분포 ' + Object.entries(S.arch).sort((a, b) => b[1] - a[1]).map(e => e.join(' ')).join(', '));
  console.log('채집 노드 종류 ' + S.nodeTypes + ', 전용 작업 동작 없음: ' + (S.noWork.length ? S.noWork.join(', ') : '없음'));
  console.log('수치 명세 ' + S.specN + '항목 중 불일치: ' + (S.specOff.length ? S.specOff.join(' / ') : '없음'));
  console.log(S.badN ? 'STATIC FAIL ' + S.badN + '\n' + S.bad.join('\n') : 'STATIC OK');

  let liveFail = 0;
  if (process.argv.indexOf('--static') < 0) {
    await p.goto(url); await p.evaluate(() => localStorage.clear()); await p.goto(url);
    await p.waitForSelector('#b-off'); await p.click('#b-off'); await p.waitForSelector('#cname'); await p.fill('#cname', '검증'); await p.click('#b-new');
    await p.waitForFunction(() => O.game.G.inst && O.game.G.me && O.game.G.char);
    await p.evaluate(() => { const G = O.game.G, d = O.render.draw; G.seen = []; O.render.draw = function (st) { if (st.me && G.seen.indexOf(st.me.anim) < 0) G.seen.push(st.me.anim); return d.apply(this, arguments); };
      G.toasts = []; const t = O.ui.toast; O.ui.toast = function (m) { G.toasts.push(m); return t.apply(this, arguments); }; G.home = { x: G.me.x, y: G.me.y };
      G.inst.hooks.refuse = null; }); // what can only be done in a town, or for somebody guilty, is shown here too
    const sets = await p.evaluate(() => O.DATA.skills.filter(s => /\.a1$/.test(s.id)).map(s => [s.job, s.id.slice(0, -3)])), fails = []; // one set of three to a job; the dragon tamer has one for each stage
    const [part, parts] = (process.argv.find(a => /^\d+\/\d+$/.test(a)) || '0/1').split('/').map(Number); sets.splice(0, sets.length, ...sets.filter((s, k) => k % parts === part));
    let used = 0;
    for (const [job, pre] of sets) {
      for (const slot of ['a1', 'a2', 'a3']) {
        const id = pre + '.' + slot;
        await p.evaluate(({ job, pre, id }) => { const G = O.game.G, av = G.inst.avatars[G.char.id], ch = G.net.world.state.chars[G.char.id], sk = [pre + '.a1', pre + '.a2', pre + '.a3'];
          G.char.job = ch.job = av.job = job; G.char.skillsActive = ch.skillsActive = sk; av.skills = sk;
          av.mp = av.end = 99999; av.hp = av.st.maxHP; av.rage = av.ki = 100; av.cds = {}; av.castUntil = 0; av.pendingCast = null; av.dead = false; ch.or = 1e7;
          G.cds = {}; G.poses.skill = null; G.poses.attack = 0; G.seen = []; G.toasts = []; G.me.x = G.home.x; G.me.y = G.home.y; G.me.vx = G.me.vy = 0; G.me.dashTime = 0;
          G.useSkill(id); }, { job, pre, id });
        const ok = await p.waitForFunction(id => O.game.G.seen.some(a => a && a.indexOf('sk:' + id + ':') === 0), id, { timeout: 2500 }).then(() => true, () => false);
        if (ok) used++; else fails.push(id + ' ' + (await p.evaluate(() => O.game.G.toasts.join(' / ') + ' | ' + O.game.G.seen.join(','))));
      }
    }
    liveFail = fails.length;
    console.log('실행 검사: 스킬 ' + used + ' / ' + sets.length * 3 + '개가 자기 모션으로 화면에 나옴' + (fails.length ? '\nLIVE FAIL\n' + fails.slice(0, 30).join('\n') : '\nLIVE OK'));
  }
  if (errs.length) console.log('PAGE ERRORS\n' + errs.slice(0, 10).join('\n'));
  await b.close(); server.close();
  if (S.badN || liveFail || errs.length) process.exit(1);
})();
