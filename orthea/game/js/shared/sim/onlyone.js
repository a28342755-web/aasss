// The 16 only-one artifacts' unique gimmicks (VI-3, XVII §5.3, XVI §6). Passive effects run inside every hit;
// active effects run from the '온리원 기믹' action. Sealed (unappraised) artifacts show no gimmick.
var O = globalThis.O || (globalThis.O = {});

O.onlyone = (function () {
  var C = function () { return O.combat; };
  function on(av) { return av && av.st && av.st.oo && !av.st.ooSealed ? av.st.oo : null; }

  // called by combat.hitMonster before damage is finalised; may change hit fields / multiply damage
  function passive(inst, av, m, hit, ctx) {
    var id = on(av); if (!id) return;
    var now = inst.time, clock = inst.clock || {};
    switch (id) {
      case 'ceres_scythe': if (m.cls.body === 'plant' || m.cls.element === 'poison') { ctx.pen += 0.3; hit.statuses = (hit.statuses || []).concat([{ key: '출혈', dur: 4 }]); } break;
      case 'goliath_hammer': m.debuffs.push({ key: 'R', v: -0.3, until: now + 3 }); break; // 방어력 공식 일시 파괴
      case 'solarium_sundial':
        if (clock.eclipse && clock.eclipse.active) { ctx.mult *= 1.2; ctx.attrs.fire = 1; ctx.attrs.dark = 1; ctx.label = '월식 위상'; }
        else if (clock.phase === 'day' || clock.phase === 'dawn') { ctx.attrs.fire = 1; if (m.eco === 'undead' || m.eco === 'night') ctx.mult *= 1.3; }
        else ctx.attrs.dark = 1;
        break;
      case 'wreck_anchor': if ((m.cls.flying || m.boss) && Math.random() < 0.2) { m.grounded = now + 3; m.stunUntil = Math.max(m.stunUntil || 0, now + (m.grade >= 3 ? 0.5 : 2)); }
        if (inst.map.water || inst.sub.theme === 'coast') ctx.mult *= 1.25; break;
      case 'golden_abacus': if (inst.hooks.payOr && inst.hooks.payOr(av, 1)) ctx.trueBonus += av.st.A * 0.15; break;
      case 'red_hwatu': {
        var r = Math.random();
        if (r < 0.02) { ctx.mult *= 10; ctx.ignore = 1; inst.emit({ t: 'fx', k: 'hwatu', x: m.x, y: m.y - m.h, txt: Math.random() < 0.5 ? '광땡!' : '38광땡!' }); }
        else if (r < 0.07) { if (inst.hooks.loseOrPct) inst.hooks.loseOrPct(av, 0.05); inst.emit({ t: 'fx', k: 'hwatu', x: m.x, y: m.y - m.h, txt: '꽝… 오르 5% 증발' }); }
        break;
      }
      case 'prism_fork': if (m.eco === 'heavy' || m.cls.element === 'crystal') ctx.ignore = 1; break;
      case 'pixel_cutter': if (m.grade >= 5) ctx.trueBonus += Math.min(m.maxHp * 0.002, av.st.A * 3);
        if (m.windup && m.windup.kind !== 'wipe') { m.windup = null; inst.emit({ t: 'fx', k: 'mark', x: m.x, y: m.y - m.h - 0.4, txt: '판정 왜곡' }); } break;
      case 'aeolus_vane': if (!av.onGround) hit.forceCrit = true; break;
      case 'seraphim_baton':
        if ((av.batonCd || 0) < now) { av.batonCd = now + 3; inst.alliesNear(av, 30).forEach(function (a) { a.status = {}; for (var k in a.cds) a.cds[k] = Math.max(now, a.cds[k] - 1); }); }
        break;
      case 'morpheus_net': if (Math.random() < 0.15) C().applyStatus(inst, m, '수면', 3, av);
        if (m.boss && m.status['수면'] && !m.memoryStolen && inst.hooks.collect) { m.memoryStolen = true; inst.hooks.collect(av, 'col_memory_crystal', 1, '기억의 결정을 강탈했다'); } break;
      case 'abyss_gauge': if (av.envFx && (av.envFx.hpDrain > 0 || av.envFx.physAtk < 0 || av.envFx.endDrain > 0)) ctx.mult *= 1.15; ctx.pen += 0.15; break;
      case 'atlantis_key': if (/오토마톤|골렘|자동인형|봇/.test(m.name) && Math.random() < 0.25) { m.stunUntil = now + 2; inst.emit({ t: 'fx', k: 'hwatu', x: m.x, y: m.y - m.h, txt: '오작동!' }); } break;
    }
  }
  // combo-related catalysts (XVI §6)
  function comboBonus(inst, av, c) {
    var id = on(av), b = { syn: 0, mult: 1 };
    if (id === 'iris_brush') b.syn += 0.20;
    if (id === 'abyss_gauge' && (c.id === 'shatter' || c.id === 'crash') && av.envFx && (av.envFx.hpDrain > 0 || av.envFx.physAtk < 0)) b.mult *= 1.3;
    return b;
  }
  // active gimmick ('온리원 기믹' action), 60 s cooldown. returns message
  function power(inst, av, api) {
    var id = on(av); if (!id) return '봉인 해제된 온리원 아티팩트를 들고 있지 않다.';
    var now = inst.time;
    if ((av.ooCd || 0) > now) return '기믹 재사용 대기 ' + Math.ceil(av.ooCd - now) + '초';
    av.ooCd = now + 60;
    var near = function (r) { return inst.monsters.filter(function (m) { return !m.dead && Math.abs(m.x - av.x) <= r && Math.abs(m.y - av.y) <= r; }); };
    var msg = '';
    switch (id) {
      case 'goliath_hammer': api.repairParty(av); msg = '대장간 없이 아군 무기 내구도를 긴급 복구했다.'; break;
      case 'iris_brush': {
        var el = ['빙결', '화상', '감전', '부식'][Math.floor(Math.random() * 4)];
        inst.zones.push({ id: 'z' + (inst.seq++), owner: av.id, x: av.x + av.facing * 3, y: av.y, r: 4, until: now + 10, next: now, S: 0.3, hit: { S: 0.3, text: el + ' 장판', statuses: [{ key: el, dur: 4 }], skill: null }, buffs: [], el: el === '화상' ? '화염' : el === '빙결' ? '빙결' : el === '감전' ? '번개' : '독' });
        msg = '허공에 「' + el + '」 원소 장판을 그렸다.'; break;
      }
      case 'metatron_quill': {
        var boss = near(14).filter(function (m) { return m.boss; })[0];
        if (boss) { boss.shield = 0; boss.invulnUntil = 0; boss.debuffs.push({ key: 'R', v: -0.2, until: now + 15 }); }
        var copy = api.copySkill(av);
        msg = (boss ? '보스의 무적·광폭화 조건을 기록해 무효화했다. ' : '') + (copy ? '「' + copy + '」을(를) 60초간 필사했다.' : ''); break;
      }
      case 'siren_conch': {
        var r = inst.map.water ? 12 : 6, n = 0;
        near(r).forEach(function (m) { if (m.grade <= 3 && !m.boss) { m.charmedUntil = now + 10; m.threat = {}; m.target = null; n++; } });
        msg = n + '마리를 매혹해 아군으로 싸우게 했다.'; break;
      }
      case 'morpheus_net': near(4).forEach(function (m) { C().applyStatus(inst, m, '수면', 4, av); }); msg = '꿈잡이 그물을 던졌다.'; break;
      case 'atlantis_key': { var gm = near(8).filter(function (m) { return /오토마톤|골렘|자동인형|봇/.test(m.name); })[0]; if (gm) { gm.charmedUntil = now + 20; gm.threat = {}; msg = gm.name + '을(를) 해킹해 아군으로 만들었다.'; } else msg = '해킹할 고대 기계가 없다.'; api.openChests(av); break; }
      case 'wreck_anchor': { var t = near(10).sort(function (a, b) { return b.grade - a.grade; })[0]; if (t) { t.grounded = now + 5; t.stunUntil = now + (t.grade >= 3 ? 1.5 : 5); msg = t.name + '을(를) 사슬로 지면에 고정했다.'; } else { av.ooCd = now; msg = '닻 사슬을 던질 대상이 없다.'; } break; }
      case 'prism_fork': near(10).forEach(function (m) { if (m.eco === 'heavy' || m.cls.element === 'crystal') m.debuffs.push({ key: 'R', v: -1, until: now + 8 }); }); api.reveal(av); msg = '공명파로 숨겨진 것을 투시하고 수정·갑각 방어를 붕괴시켰다.'; break;
      case 'seraphim_baton': inst.alliesNear(av, 30).forEach(function (a) { for (var k in a.cds) a.cds[k] = now; a.status = {}; }); msg = '8인 파티원의 스킬 쿨다운을 동기화하고 상태이상을 정화했다.'; break;
      case 'golden_abacus': msg = api.forecast(av); break;
      case 'pixel_cutter': api.blink(av, av.facing * 6); msg = '지형 충돌 판정을 무시하고 통과했다.'; break;
      case 'aeolus_vane': api.updraft(av); msg = '상승 기류를 일으켰다.'; break;
      case 'solarium_sundial': near(6).forEach(function (m) { C().hitMonster(inst, av, m, { S: 2.5, text: '태양 심판 화염 신성', skill: null }); }); msg = '해시계의 심판광이 쏟아졌다.'; break;
      case 'ceres_scythe': near(5).forEach(function (m) { C().hitMonster(inst, av, m, { S: 1.8, text: '수확 낫 베기', statuses: [{ key: '출혈', dur: 5 }] }); }); msg = '대지의 수확 낫질!'; break;
      case 'abyss_gauge': near(4).forEach(function (m) { C().hitMonster(inst, av, m, { S: 3.0, text: '수압 폭발 충격', ignoreR: 0.4 }); }); msg = '수압 폭발!'; break;
      case 'red_hwatu': av.ooCd = now; msg = '화투는 평타와 스킬에서 족보로 발동한다.'; break;
    }
    inst.emit({ t: 'fx', k: 'power', x: av.x, y: av.y, p: id });
    return msg;
  }
  // charmed monsters fight for the player (siren conch / atlantis key)
  function charmedTick(inst, m) {
    var now = inst.time;
    if (!(m.charmedUntil > now)) return false;
    if ((m.charmAtk || 0) < now) {
      m.charmAtk = now + 1.5;
      var tgt = inst.monsters.filter(function (o) { return !o.dead && o !== m && !(o.charmedUntil > now) && Math.abs(o.x - m.x) < 4; })[0];
      if (tgt) { var d = m.atk * 2; tgt.hp -= d; inst.emit({ t: 'dmg', id: tgt.id, v: Math.round(d), x: tgt.x, y: tgt.y - tgt.h, by: 'charm' }); if (tgt.hp <= 0) { var owner = null; for (var k in inst.avatars) { owner = inst.avatars[k]; break; } inst.killMonster(tgt, owner); } }
    }
    return true;
  }
  return { passive: passive, comboBonus: comboBonus, power: power, charmedTick: charmedTick, on: on };
})();
