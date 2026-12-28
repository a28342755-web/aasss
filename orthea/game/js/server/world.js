// WorldServer: authoritative state for characters, map instances and the shared world (registries, time events).
// Runs inside the browser (offline) or in Node (online). Messages: client {op,...} -> server; server {t,...} -> client.
var O = globalThis.O || (globalThis.O = {});

O.World = (function () {
  var T = O.DATA.T, W = O.DATA.world, U = O.util, C = O.content;
  var subById = U.byId(W.subregions), regById = U.byId(W.regions), npcById = U.byId(W.npcs), jobById = U.byId(O.DATA.jobs.jobs);
  var skillById = U.byId(O.DATA.skills);

  function profName(key) {
    if (T.profs[key]) return T.profs[key];
    if (key.indexOf('job:') === 0) { var j = jobById[key.slice(4)]; return (j ? j.name : '모험가') + ' 직업'; }
    return key;
  }
  function World(opts) {
    opts = opts || {};
    this.opts = opts;
    this.persist = opts.persist || null;
    var saved = this.persist && this.persist.load();
    this.state = saved || { chars: {}, registry: { onlyOne: {}, guardians: {} }, auction: [], pop: {}, grudge: {}, security: {}, raids: {}, mayors: {},
      events: {}, seq: 1, created: Date.now() };
    for (var id in this.state.chars) { var q = this.state.chars[id].equip; if (q.weapon && q.weapon.onlyOne) { q.oo = q.weapon; delete q.weapon; } } // in older saves an only-one took the weapon's place
    this.instances = {};
    this.sessions = {};
    this.sidSeq = 1;
    this.saveTimer = 0;
    this.clock = O.time.now();
    O.worldEvents.init(this);
  }
  var P = World.prototype;

  // ---------- sessions ----------
  // local = this page's own player (offline or the room host); remote sessions prove ownership with the key sent in hello
  P.connect = function (send, local) { var sid = 's' + (this.sidSeq++); this.sessions[sid] = { id: sid, send: send, charId: null, local: !!local, key: 'anon:' + sid }; return sid; };
  // the device hosting a world owns its unowned characters; on a server, a character from before keys is claimed by whoever joins it first
  P.charById = function (id) { return Object.prototype.hasOwnProperty.call(this.state.chars, id) ? this.state.chars[id] : null; }; // ids come from clients: never Object.prototype
  P.mine = function (s, ch) { return s.local ? !ch.owner : ch.owner === s.key || (!ch.owner && !this.opts.home); };
  P.disconnect = function (sid) {
    var s = this.sessions[sid]; if (!s) return;
    if (s.charId) this.leaveMap(s.charId, true);
    delete this.sessions[sid];
    this.save();
  };
  P.sessionOf = function (charId) { for (var k in this.sessions) if (this.sessions[k].charId === charId) return this.sessions[k]; return null; };
  P.send = function (charId, msg) { var s = this.sessionOf(charId); if (s) s.send(msg); };
  P.toast = function (charId, text, kind) { this.send(charId, { t: 'msg', text: text, kind: kind || 'info' }); };
  P.log = function (ch, text) { ch.journal = ch.journal || []; ch.journal.unshift({ t: Date.now(), text: text }); if (ch.journal.length > 80) ch.journal.length = 80; };
  P.broadcast = function (msg, filter) { for (var k in this.sessions) { var s = this.sessions[k]; if (s.charId && (!filter || filter(s))) s.send(msg); } };

  P.handle = function (sid, msg) {
    var s = this.sessions[sid]; if (!s || !msg || !msg.op) return;
    try {
      if (msg.op === 'hello') { if (!s.local && typeof msg.key === 'string' && msg.key.length >= 16) s.key = msg.key.slice(0, 64); return s.send({ t: 'chars', list: this.charList(s) }); }
      if (msg.op === 'create') return this.createChar(s, msg);
      if (msg.op === 'join') return this.join(s, msg.id);
      if (msg.op === 'deleteChar') { var dc = this.charById(msg.id); if (dc && this.mine(s, dc)) this.removeChar(dc); return s.send({ t: 'chars', list: this.charList(s) }); }
      var ch = s.charId && this.state.chars[s.charId];
      if (!ch) return;
      var op = String(msg.op), h = op.charAt(0) !== '_' && Object.prototype.hasOwnProperty.call(O.handlers, op) ? O.handlers[op] : null; // '_' helpers are internal (a client naming _reward would finish a quest)
      var no = h && O.prison.allows(this, ch, op); if (no !== undefined && h) { if (no) s.send({ t: 'msg', text: no, kind: 'bad' }); return; }
      if (h) h.call(this, ch, msg, s);
    } catch (e) {
      if (typeof console !== 'undefined') console.error('handler error', msg.op, e);
      s.send({ t: 'msg', text: '서버 오류: ' + (e && e.message), kind: 'error' });
    }
  };
  P.charList = function (s) { // look, jid and equip draw each character's figure
    var out = [];
    for (var id in this.state.chars) { var c = this.state.chars[id]; if (this.mine(s, c)) out.push({ id: id, name: c.name, level: c.level, job: c.job ? jobById[c.job].name : '모험가', sub: subById[c.sub].name, look: c.look, jid: c.job, equip: c.equip }); }
    return out;
  };

  // ---------- characters ----------
  P.newChar = function (name, look) {
    var id = 'c' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36);
    var stats = {}; T.stats.forEach(function (k) { stats[k] = T.statStart; });
    var ch = { id: id, name: (name || '모험가').slice(0, 12), look: look || { skin: 0, hair: 0, color: 0 }, created: Date.now(),
      level: 1, exp: 0, points: 0, stats: stats, statSpent: {}, hp: 350, mp: 50, end: 100, or: 10, bank: 0, loans: [],
      inv: [], invMax: 60, equip: {}, job: null, unlocked: {}, jobHistory: [], evoLv: 1, inherited: [], skillProf: {}, activesLost: false,
      phases: {}, profs: {}, as: {}, asTotal: 0, rep: { fac: {}, npc: {} }, counters: {}, flags: {}, collect: {}, visited: {}, codex: {},
      quests: { active: [], done: {} }, npcReq: {}, sub: 'r1_1', x: null, y: null, respawnSub: 'r1_2', house: null, buffs: [], resists: [],
      titles: [], guardianPower: null, innStreak: 0, deathCount: 0, freeReclass: false, lastReclass: 0, frozenProf: {}, companions: [], journal: [], hotbar: [] };
    this.give(ch, 'wpn_sword_1', 1);
    this.give(ch, 'con_potion_hp1', 5);
    this.give(ch, 'fas_novice', 1);
    ch.equip.weapon = ch.inv.shift();
    ch.equip.fashion = ch.inv.pop();
    this.log(ch, '오르테아에 첫발을 내디뎠다. 정해진 정답은 없다.');
    return ch;
  };
  P.createChar = function (s, msg) {
    var ch = this.newChar(msg.name, msg.look);
    if (!s.local) ch.owner = s.key;
    this.state.chars[ch.id] = ch;
    this.join(s, ch.id);
    this.save();
  };
  // gone for good: off its map, any session playing it detached, and its one-of-a-kind items back to their find spots (else they stay 'held' forever)
  P.removeChar = function (ch) {
    var self = this, s = this.sessionOf(ch.id);
    this.leaveMap(ch.id);
    if (s) s.charId = null;
    if (ch.party) O.party.leave(this, ch);
    [ch.equip.oo].concat(ch.inv, ch.impound ? ch.impound.vault : []).forEach(function (it) { if (it && it.onlyOne) O.worldEvents.releaseOnlyOne(self, it.onlyOne); });
    delete this.state.chars[ch.id];
    this.save();
  };
  P.join = function (s, id) {
    var ch = this.charById(id); if (!ch || !this.mine(s, ch)) return s.send({ t: 'msg', text: '캐릭터 없음', kind: 'error' });
    if (!s.local && !ch.owner) ch.owner = s.key;
    var other = this.sessionOf(id); if (other && other !== s) { this.leaveMap(id, true); other.charId = null; }
    s.charId = id;
    this.enterMap(ch, ch.sub, ch.x != null ? { x: ch.x, y: ch.y } : null);
    s.send({ t: 'welcome', char: this.charView(ch), offline: !!this.opts.offline, registry: this.registryView() });
  };
  // give an item (stacking by id+grade), returns false if inventory full
  P.give = function (ch, id, n, inst) {
    var d = C.items[id]; if (!d) return false;
    n = n || 1;
    if (d.stack) {
      var g = inst && inst.grade || d.grade || 0;
      var slot = ch.inv.find(function (it) { return it.id === id && (it.grade || 0) === g && C.alike(it, inst); });
      if (slot) { slot.n += n; return true; }
      if (ch.inv.length >= ch.invMax) return false;
      var it = { id: id, n: n, grade: g }; C.TAGS.forEach(function (k) { if (inst && inst[k]) it[k] = 1; });
      ch.inv.push(it); return true;
    }
    for (var i = 0; i < n; i++) {
      if (ch.inv.length >= ch.invMax) return false;
      var o = { id: id, n: 1, grade: d.grade };
      if (d.cat === 'wpn' || d.cat === 'shd') { o.wtype = d.wtype; o.maxDur = O.econ.maxDur(d.grade); o.dur = o.maxDur; }
      if (d.onlyOne) { o.onlyOne = d.onlyOne; o.sealed = true; }
      if (d.flat) o.flat = d.flat; if (d.hp) o.hp = d.hp; if (d.mods) o.mods = d.mods; if (d.envResist) o.envResist = d.envResist; if (d.social) o.social = d.social;
      if (inst) for (var k in inst) o[k] = inst[k];
      ch.inv.push(o);
    }
    return true;
  };
  P.countItem = function (ch, id, minGrade) {
    var n = 0;
    ch.inv.forEach(function (it) {
      if (id.indexOf('byp:') === 0) { var d = C.items[it.id]; if (d && d.byp && !d.rare && (it.grade || 0) >= +id.slice(4)) n += it.n; return; }
      if (id.indexOf('rare:') === 0) { var d2 = C.items[it.id]; if (d2 && d2.rare && (it.grade || 0) >= +id.slice(5)) n += it.n; return; }
      if (it.id === id && (!minGrade || (it.grade || 0) >= minGrade)) n += it.n;
    });
    return n;
  };
  P.take = function (ch, id, n) {
    var need = n, recycled = false;
    for (var i = ch.inv.length - 1; i >= 0 && need > 0; i--) {
      var it = ch.inv[i], d = C.items[it.id];
      var ok = id.indexOf('byp:') === 0 ? d && d.byp && !d.rare && (it.grade || 0) >= +id.slice(4) : id.indexOf('rare:') === 0 ? d && d.rare && (it.grade || 0) >= +id.slice(5) : it.id === id;
      if (!ok) continue;
      if (it.recycled) recycled = true;
      var k = Math.min(need, it.n); it.n -= k; need -= k;
      if (it.n <= 0) ch.inv.splice(i, 1);
    }
    return { ok: need <= 0, recycled: recycled };
  };
  P.charView = function (ch) {
    var st = O.derive.sheet(ch, this.sheetExtra(ch));
    var v = U.clone(ch);
    delete v.owner; // the owner key is what logs a session in (an account's never leaves the server); the page doesn't use it
    v.sheet = { A: Math.round(st.A), R: Math.round(st.R), maxHP: st.maxHP, maxMP: st.maxMP, maxEND: st.maxEND, crit: st.crit, critDmg: st.critDmg,
      evade: st.evade, acc: st.acc, atkSpd: st.atkSpd, moveSpd: st.moveSpd, airSpd: st.airSpd, fallRes: st.mods.fallRes || 0, wtype: st.wtype, range: st.range, ranged: st.ranged, hitTime: st.hitTime,
      statusRes: st.statusRes, E: st.E, resist: st.resist, life: st.life, endCostMul: st.endCostMul, mpCostMul: st.mpCostMul, castMul: (1 + (st.castMod || 0)) * (1 - Math.min(0.5, st.castSpd || 0)) };
    v.skillsActive = O.derive.activeSkills(ch);
    v.offer = O.prog.offers(ch);
    var self = this; v.secretOk = O.mapgen.build(ch.sub).portals.map(function (p) { return !p.secret || O.handlers._secretOk.call(self, ch, p); });
    return v;
  };
  P.sheetExtra = function (ch) {
    var mods = [];
    (ch.equip ? [ch.equip.art1, ch.equip.art2, ch.equip.art3] : []).forEach(function (a) { if (a && a.envResist) for (var k in a.envResist) mods.push({ key: 'env_' + k, v: 0 }); });
    return { mods: mods, resonance: ch.resonanceUntil > Date.now(), envStrength: ch.envStrength || 0 };
  };
  P.pushChar = function (ch) { var s = this.sessionOf(ch.id); if (s) { s.dirty = true; } };

  // ---------- maps & avatars ----------
  P.instanceFor = function (subId) {
    var inst = this.instances[subId];
    if (!inst) {
      inst = O.sim.createInstance(subId, O.serverHooks(this));
      inst.grudge = this.state.grudge[subById[subId].region] || (this.state.grudge[subById[subId].region] = {});
      this.instances[subId] = inst;
      O.worldEvents.onInstance(this, inst);
    }
    inst.idleSince = null;
    return inst;
  };
  P.buildAvatar = function (ch, prev) {
    var st = O.derive.sheet(ch, this.sheetExtra(ch));
    // armour of artifacts: environment resist
    (ch.equip ? [ch.equip.art1, ch.equip.art2, ch.equip.art3] : []).forEach(function (a) { if (a && a.envResist) for (var k in a.envResist) st.resist[k] = (st.resist[k] || 0) + a.envResist[k]; });
    var av = prev || {};
    var ratioHP = prev ? prev.hp / Math.max(1, prev.st.maxHP) : null;
    av.id = ch.id; av.name = ch.name; av.look = ch.look; av.job = ch.job; av.level = ch.level; av.st = st;
    av.dragon = O.dragon.stage(ch); av.dragonDied = !!(ch.dragon && ch.dragon.died);
    av.skills = O.derive.activeSkills(ch);
    av.passives = st.passives;
    av.periodic = st.passives.filter(function (p) { return p.fx.trigger === 'periodic' && p.fx.every; });
    av.hp = prev ? Math.min(st.maxHP, Math.max(1, Math.round(ratioHP * st.maxHP))) : Math.min(st.maxHP, ch.hp || st.maxHP);
    av.mp = Math.min(st.maxMP, prev ? prev.mp : ch.mp);
    av.end = Math.min(st.maxEND, prev ? prev.end : ch.end);
    av.party = ch.party || ch.id; // allies on this map: the same party, and one's own hired adventurers
    av.fashion = ch.equip.fashion && ch.equip.fashion.id;
    av.weaponId = ch.equip.weapon && ch.equip.weapon.wtype; av.weaponGrade = ch.equip.weapon ? ch.equip.weapon.grade : 0; av.oo = st.oo || undefined; // the client draws them
    av.title = ch.titles[0] || '';
    return av;
  };
  P.refresh = function (ch) {
    var inst = this.instances[ch.sub];
    var av = inst && inst.avatars[ch.id];
    if (av) this.buildAvatar(ch, av);
    this.pushChar(ch);
  };
  P.enterMap = function (ch, subId, pos, side) {
    var map = O.mapgen.build(subId);
    var p = pos || O.mapgen.entryFor(map, side);
    ch.sub = subId; ch.x = p.x; ch.y = p.y;
    var firstVisit = !ch.visited[subId];
    ch.visited[subId] = 1;
    var inst = this.instanceFor(subId);
    var av = this.buildAvatar(ch);
    av.x = ch.x; av.y = ch.y; av.facing = 1; av.dead = false;
    O.sim.addAvatar(inst, av);
    var veil = ((ch.mimicUntil || 0) - Date.now()) / 1000; if (veil > 0) av.mimic = av.stealthUntil = inst.time + veil; // 완벽 의태 holds from one place to the next
    var sub = subById[subId];
    if (sub.kind !== 'prison') (ch.companions || []).forEach(function (cp) { O.companions.place(this, inst, ch, cp); }, this);
    for (var rq in ch.npcReq) { var q = ch.npcReq[rq]; if (q.accepted && q.obj.visit === subId && !q.visited) { q.visited = true; this.toast(ch.id, '정찰 완료: ' + sub.name + '. 의뢰인에게 알리자.', 'good'); } }
    if (firstVisit && sub.kind !== 'prison') { this.addCounter(ch, 'pioneer', 1); this.lifeAction(ch, { base: 200, grade: Math.max(1, sub.grade || 1), sub: sub, prof: null }); this.log(ch, '새 지역 발견: ' + sub.name); }
    if (sub.kind === 'safe') { ch.respawnSub = subId; if (ch.flags.space_collapse && !ch.flags.glitch_return) { ch.flags.glitch_return = 1; this.toast(ch.id, '공간 붕괴에서 살아 돌아왔다…', 'rare'); } }
    O.worldEvents.onEnter(this, ch, sub);
    O.civic.onEnter(this, ch, sub);
    O.prison.onEnter(this, ch, sub); if (this.avatarOf(ch) !== av) return; // sent on at once
    this.send(ch.id, { t: 'map', sub: subId, x: av.x, y: av.y, snap: this.snapshot(inst, true), clock: this.clock });
    this.checkDiscovery(ch);
    this.pushChar(ch);
  };
  P.leaveMap = function (charId, keep) {
    var ch = this.state.chars[charId]; if (!ch) return;
    var inst = this.instances[ch.sub];
    if (inst && inst.avatars[charId]) {
      var av = inst.avatars[charId];
      ch.hp = av.hp; ch.mp = av.mp; ch.end = av.end; ch.x = av.x; ch.y = av.y;
      O.sim.removeAvatar(inst, charId);
    }
  };
  P.changeMap = function (ch, subId, side) {
    var from = this.instances[ch.sub], old = this.avatarOf(ch);
    this.leaveMap(ch.id); this.enterMap(ch, subId, null, side);
    if (old) O.sim.carry(old, this.avatarOf(ch), this.instances[ch.sub].time - from.time);
  };
  P.avatarOf = function (ch) { var inst = this.instances[ch.sub]; return inst && inst.avatars[ch.id]; };

  // snapshot of an instance for the client (online). Offline clients read the instance directly.
  P.snapshot = function (inst, full) {
    var mons = inst.monsters.filter(function (m) { return !m.quarry; }).map(function (m) {
      return { id: m.id, sp: m.species, n: m.name, g: m.grade, b: m.boss, x: +m.x.toFixed(2), y: +m.y.toFixed(2), w: m.w, h: m.h, f: m.facing, hp: Math.round(m.hp),
        mh: m.maxHp, d: m.dead, wu: m.windup ? m.windup.kind : 0, pr: Object.keys(m.primer), st: Object.keys(m.status), eco: m.eco, ng: m.night, wd: m.warder, hu: m.warder && m.hunt ? 1 : undefined, aw: m.away > inst.time ? 1 : undefined };
    });
    var avs = [];
    for (var id in inst.avatars) { var a = inst.avatars[id]; avs.push({ id: a.id, n: a.mimic ? '' : a.name, gd: a.guard, mi: a.mimic ? 1 : undefined, x: a.x, y: a.y, f: a.facing, hp: a.hp, mh: a.st.maxHP, look: a.look, job: a.job, fa: a.fashion, w: a.weaponId, wg: a.weaponGrade || undefined, oo: a.oo, d: a.dead, cp: !!a.companion, tl: a.title, ws: a.companion || a.mimic || !this.state.chars[a.id] ? 0 : O.civic.worstStage(this.state.chars[a.id]) }); }
    return { mons: mons, avs: avs, drops: inst.drops.map(function (d) { return { id: d.id, x: d.x, y: d.y, item: d.item, or: d.or }; }),
      proj: inst.projectiles.map(function (p) { return { x: p.x, y: p.y, vx: p.vx, vy: p.vy, tm: p.team, sk: p.hit && p.hit.skill, mg: p.hit && p.hit.text === '마력탄' ? 1 : undefined, sp: p.sp || undefined, big: p.big || undefined, ow: p.sp && p.traveled < 3 ? p.owner : undefined, tr: p.sp ? +p.traveled.toFixed(1) : undefined }; }), // sk, mg, sp ... tr: how the client draws it
      sums: inst.summons.map(function (s) { return { id: s.id, x: s.x, y: s.y, k: s.kind, n: s.name, o: s.owner }; }),
      zones: inst.zones.map(function (z) { return { x: z.x, y: z.y, r: z.r, el: z.el, sk: z.hit && z.hit.skill }; }), nodes: full ? O.worldEvents.nodeState(this, inst) : undefined, vo: O.apeiron.view(inst), ja: O.breakout.view(inst) };
  };

  // ---------- progression glue ----------
  P.addCounter = function (ch, key, n) { ch.counters[key] = (ch.counters[key] || 0) + (n || 1); };
  P.addExp = function (ch, amount, why, exact, part) { // exact: no life-skill EXP bonus (admin gifts give what was typed); part: percent of a party's kill
    if (amount <= 0 || !exact && O.prog.walled(ch)) return;
    if (!exact) amount = Math.round(amount * (1 + (O.derive.sheet(ch).life.exp || 0) / 100));
    var ups = O.prog.addExp(ch, amount);
    this.send(ch.id, { t: 'exp', v: amount, why: why, part: part });
    if (ups) {
      this.toast(ch.id, '레벨 업! Lv ' + ch.level + ' (스탯 포인트 +' + ups * T.pointsPerLevel + ')', 'level');
      this.log(ch, '레벨 ' + ch.level + '이(가) 되었다.');
      var av = this.avatarOf(ch);
      if (av) { this.buildAvatar(ch, av); av.hp = av.st.maxHP; av.mp = av.st.maxMP; }
      var off = O.prog.offers(ch);
      if (off && !ch.offerShown) { ch.offerShown = off.stage; this.send(ch.id, { t: 'offer', offer: off }); }
      this.checkDiscovery(ch);
    }
    this.pushChar(ch);
  };
  P.addProf = function (ch, key, base, grade, mult) {
    var st = O.derive.sheet(ch), cents = T.stats.map(function (s) { return Math.floor(ch.stats[s] * 100); });
    var up = O.prog.addProf(ch, key, base, grade, (mult || 1) * (1 + (st.life.prof || 0) / 100));
    if (up) { this.toast(ch.id, profName(key) + ' 숙련도 Lv ' + up, 'prof'); if (up % 5 === 0) this.checkDiscovery(ch); }
    // 단련: a new 0.1 rebuilds the combat sheet and is announced; a new 0.01 only updates the stat panel (pushes are throttled)
    var grew = T.stats.filter(function (s, i) { return Math.floor(ch.stats[s] * 10) > Math.floor(cents[i] / 10); });
    if (grew.length) {
      this.toast(ch.id, '단련: ' + grew.map(function (s) { return T.statNames[s] + ' ' + ch.stats[s].toFixed(1); }).join(', '), 'prof');
      this.refresh(ch); this.checkDiscovery(ch);
    } else if (T.stats.some(function (s, i) { return Math.floor(ch.stats[s] * 100) > cents[i]; })) this.pushChar(ch);
    return up;
  };
  // EXP_life wrapper (v2.63 XVI) + profession proficiency
  P.lifeAction = function (ch, o) {
    var sub = o.sub || subById[ch.sub];
    var profLv = o.prof ? O.prog.profLevel(ch, o.prof) : 0;
    var exp = O.econ.lifeExp({ base: o.base, grade: o.grade || 1, risk: O.econ.riskOf(sub, this.clock), qual: o.qual || 'success', profLv: profLv,
      level: ch.level, pro: o.pro, remote: o.remote });
    if (o.recycled) exp = 0;
    if (exp > 0) this.addExp(ch, exp, o.why || '생활');
    if (o.prof) this.addProf(ch, o.prof, o.profBase || T.profGain.lifeGather, o.grade || 1, o.qual === 'great' ? 2 : 1);
    if (o.prof && ch.job && jobById[ch.job].kind === 'special') this.addProf(ch, 'job:' + ch.job, 20, o.grade || 1);
    return exp;
  };
  P.repChange = function (ch, target, delta, why) {
    var st = O.derive.sheet(ch);
    if (delta > 0) delta = Math.round(delta * (1 + (st.life.rep || 0) / 100));
    var res = O.rep.change(ch, target, delta, { zeroSumMult: ch.job === 'linguist' ? 0.5 : 1 });
    var self = this;
    res.forEach(function (r) {
      var name = r.kind === 'fac' ? (W.factions.find(function (f) { return f.id === r.id; }) || {}).name : (npcById[r.id] || {}).name;
      if (r.delta) self.send(ch.id, { t: 'rep', name: name, delta: Math.round(r.delta), stage: r.to, why: why });
      if (r.to !== r.from) self.toast(ch.id, name + '의 평판이 「' + O.rep.stageInfo(r.to).name + '」(으)로 바뀌었다.', r.to > r.from ? 'good' : 'bad');
    });
    O.worldEvents.checkGuardian(this, ch);
    this.checkDiscovery(ch);
    this.pushChar(ch);
  };
  // special job discovery: phase transitions -> rumour / NPC mark / unlock choice
  P.checkDiscovery = function (ch) {
    var self = this, ctx = { clock: this.clock, popRank: function (c) { return O.worldEvents.popRank(self, c); } };
    Object.keys(O.DATA.unlocks).forEach(function (jid) {
      var before = ch.phases[jid] || 0;
      if (before >= 3 && ch.unlocked[jid]) return;
      var ph = O.prog.phaseOf(ch, jid, ctx);
      if (ph > before) {
        ch.phases[jid] = ph;
        var job = jobById[jid];
        if (ph === 1) { self.log(ch, '[소문] ' + O.DATA.rumors[job.family]); self.toast(ch.id, '새 소문을 일지에 적어 두었다.', 'rumor'); }
        if (ph === 2) { self.log(ch, '[시련] 어딘가에서 금빛 표식이 깜박인다… (' + job.name + '의 길)'); self.toast(ch.id, '숨겨진 시련이 열렸다!', 'rare'); }
        if (ph === 3) {
          ch.unlocked[jid] = 1;
          self.log(ch, '특수 직업 「' + job.name + '」을(를) 찾아냈다!');
          self.send(ch.id, { t: 'unlock', job: jid });
        }
      }
    });
  };

  // ---------- tick ----------
  P.tick = function (dt) {
    dt = Math.min(0.1, dt);
    this.clock = O.time.now();
    var self = this;
    for (var id in this.instances) {
      var inst = this.instances[id];
      var has = Object.keys(inst.avatars).some(function (k) { return !inst.avatars[k].companion; });
      if (!has) { inst.idleSince = inst.idleSince || Date.now(); if (Date.now() - inst.idleSince > 300000) delete this.instances[id]; continue; }
      O.companions.tick(this, inst, dt);
      O.sim.tick(inst, dt, this.clock);
      var evs = inst.drain();
      if (evs.length) for (var aid in inst.avatars) if (!inst.avatars[aid].companion) this.send(aid, { t: 'evt', list: evs });
      if (!this.opts.offline) { // online clients mirror the instance from ~12 Hz snapshots
        inst.snapTimer = (inst.snapTimer || 0) + dt;
        if (inst.snapTimer >= 0.08) {
          inst.snapTimer = 0;
          var snap = this.snapshot(inst, false);
          for (var pid in inst.avatars) { var pa = inst.avatars[pid]; if (!pa.companion) this.send(pid, { t: 'snap', snap: snap, me: { hp: pa.hp, mp: pa.mp, end: pa.end, shield: pa.shield, dead: pa.dead, rs: pa.rs, ms: O.sim.haste(pa, inst.time) || undefined, mi: pa.mimic ? 1 : undefined, jl: O.breakout.mine(this.state.chars[pid], pa, inst) } }); }
        }
      }
      O.worldEvents.instanceTick(this, inst, dt);
    }
    O.worldEvents.tick(this, dt);
    O.civic.tick(this, dt);
    O.party.tick(this, dt);
    O.prison.tick(this, dt);
    // push dirty character views (throttled)
    this.pushTimer = (this.pushTimer || 0) + dt;
    if (this.pushTimer > 0.25) {
      this.pushTimer = 0;
      for (var sid in this.sessions) {
        var s = this.sessions[sid];
        if (s.charId && s.dirty) { s.dirty = false; var ch = this.state.chars[s.charId]; if (ch) s.send({ t: 'char', char: this.charView(ch) }); }
      }
    }
    this.saveTimer += dt;
    if (this.saveTimer > 20) { this.saveTimer = 0; this.save(); }
  };
  P.save = function () {
    if (!this.persist) return;
    for (var sid in this.sessions) { var s = this.sessions[sid]; if (s.charId) { var ch = this.state.chars[s.charId]; var av = ch && this.avatarOf(ch); if (av) { ch.hp = av.hp; ch.mp = av.mp; ch.end = av.end; ch.x = av.x; ch.y = av.y; } } }
    this.persist.save(this.state);
  };
  P.registryView = function () {
    var r = this.state.registry, oo = {};
    T.onlyOne.forEach(function (o) { var e = r.onlyOne[o.id] || {}; oo[o.id] = { held: !!e.holder, respawnAt: e.respawnAt || 0 }; });
    var gd = {}; W.guardians.forEach(function (g) { gd[g.id] = r.guardians[g.id] ? 1 : 0; });
    return { onlyOne: oo, guardians: gd };
  };
  return World;
})();
