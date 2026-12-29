// What one armed man knows and what he makes of it. He has only what he saw, heard or was told; the body in suspects.js carries it out.
import { wrap } from './motion.js';

const { hypot, atan2, sin, cos, abs, min, max, exp, random } = Math, rnd = (a, b) => a + random() * (b - a), any = a => a[random() * a.length | 0], gap = (a, b) => hypot(a.x - b.x, a.z - b.z), way = (a, b) => atan2(b.x - a.x, b.z - a.z), NX = 112, NZ = 64;

export class Mind {
  constructor(who) {
    Object.assign(this, { who, game: who.game, space: who.game.space, nerve: random(), wit: rnd(.8, 1.25), fear: 0, mem: null, lost: 99, seenFor: 0, told: [], plan: 'stand', left: rnd(1, 6), peeks: 0, watch: null, glance: 0, next: rnd(1, 4), hidden: false, goal: null, hide: null, peek: null, blind: 0, queue: 0, tick: random() * .2 });
    this.odds = new Float32Array(NX * NZ);             // where he might be now, cell by cell
  }
  get calm() { return this.who.mode === 'calm'; }
  others() { return this.game.suspects.filter(s => s !== this.who && !s.dead); }
  /** How many of the rest are at something. */
  busy(...plans) { return this.others().filter(s => plans.includes(s.mind.plan)).length; }

  // --- what he learns
  /** Something puts the officer at a place, give or take `slack` metres. */
  learn(at, slack, vx = 0, vz = 0) {
    this.mem = { x: at.x, z: at.z, vx, vz, slack }; this.odds.fill(0); const { free } = this.space, r = Math.ceil(slack * 4) + 1, c = this.space.open(at.x, at.z), ci = c % NX, cj = c / NX | 0;
    for (let j = max(0, cj - r); j <= min(NZ - 1, cj + r); j++) for (let i = max(0, ci - r); i <= min(NX - 1, ci + r); i++) if (free[j * NX + i]) this.odds[j * NX + i] = exp(-((i - ci) ** 2 + (j - cj) ** 2) / (r * r * .5));
  }
  /** A noise: `kind` is step, shot, mag, friend, body or light. */
  hear(at, kind, reach) {
    const { who, space } = this, d = gap(at, who.p) * (space.look(at, who.p) ? 1 : 1.35); if (who.dead || d > reach || who.mode === 'fight' && this.lost < 1.2 && kind !== 'mag') return;
    if (kind === 'mag') { if (this.lost < 6 && this.nerve > .35 && who.rounds > 3 && who.hp > 50) { this.left = min(this.left, rnd(.15, .5)); this.rush = 2.2; this.game.call?.(who, 'rush'); } if (this.mem && this.lost < 2) return; }          // his gun is empty: now
    const slack = kind === 'shot' ? .5 + d * .09 : kind === 'friend' ? 5 : .8 + d * .12, off = slack * .5; if (this.mem && who.mode !== 'calm' && this.lost < 5 && kind === 'friend') return;
    this.learn({ x: at.x + rnd(-off, off), z: at.z + rnd(-off, off) }, slack);
    if (who.mode === 'calm' && (kind === 'step' || kind === 'light')) { if (this.plan !== 'listen') { if (random() < .6) this.game.call?.(who, 'listen'); this.plan = 'listen'; this.left = rnd(1.4, 3.2); who.path = []; this.doubt = rnd(.5, 1.2) / this.wit; } else this.doubt -= .35; }          // was that something?
    else if (who.mode === 'calm') { who.mode = 'alert'; this.left = rnd(.35, .9) + d * .015; this.plan = 'start'; who.path = []; }
    else if (this.plan === 'hold' && this.hide && this.lurk && d < 7) { Object.assign(this, { plan: 'cover', out: false, wait: rnd(.3, 1.3), left: rnd(5, 8), peeks: 0 }); }
    else if (this.plan !== 'cover' && this.plan !== 'hold') this.left = min(this.left, rnd(.4, 1.2));
  }
  /** Somebody calls out what he knows; it takes a moment to sink in. */
  tell(from, mem) { this.told.push({ in: rnd(.35, .95), mem: { ...mem }, from }); }
  /** Hit: that much he knows, and roughly from where. */
  struck() { const { who } = this; who.mode = 'fight'; this.learn(this.game.player.feet, 1); this.lost = min(this.lost, .5); this.close = true; this.left = rnd(.1, .7); this.plan = 'stand'; this.out = false; this.scare(.55); }
  /** A bullet went by, or hit. */
  scare(k) { this.fear = min(1.6, this.fear + k); if (this.fear > .5 + this.nerve * .7 && (this.plan === 'stand' || this.out)) { this.left = 0; this.out = false; } }

  // --- where to go
  go(at) { const { who, space } = this; who.path = at ? space.path(who.p.x, who.p.z, space.field(at.x, at.z)) : []; this.goal = at; }
  /** How far to turn the head towards the likeliest place in view that has not been looked at. */
  scan(yaw) { const { odds, space, who } = this, w = space.wall[0]; let best = .02, turn = 0; for (let i = -7; i < 8; i++) { const a = yaw + i * .18, dx = sin(a) * .2, dz = cos(a) * .2; let x = who.p.x, z = who.p.z + 16, sum = 0; for (let r = 1; r < 36; r++) { x += dx; z += dz; if (x < 0 || z < 0 || x >= 28 || z >= 16 || w[(z * 8 | 0) * NX * 2 + (x * 8 | 0)]) break; sum += odds[(z * 4 | 0) * NX + (x * 4 | 0)] / (3 + r); } if (sum > best) { best = sum; turn = i * .18; } } return turn; }
  /** The likeliest place for him to be, nearer ones first. */
  likely() { const { odds, space, who } = this; let best = -1, bs = 0; for (let k = 0; k < odds.length; k++) if (odds[k] > 0) { const s = odds[k] / (4 + hypot((k % NX + .5) * .25 - who.p.x, ((k / NX | 0) + .5) * .25 - 16 - who.p.z)); if (s > bs) { bs = s; best = k; } } return best < 0 ? this.mem : space.spot(best); }
  /** The corner he will come round, seen from somewhere: the first bend of the way there. */
  bend(at, far) { const w = this.space.path(at.x, at.z, far); return w.length ? w : null; }
  /** Some places within reach, on foot and mostly out of his sight. */
  near(reach, seen, n) { const { space, who } = this, D = space.field(who.p.x, who.p.z, reach, seen, 2.5), all = []; for (let k = 0; k < D.length; k++) if (D[k] < reach && !space.tight[k]) all.push(k); const out = []; for (let i = 0; i < n && all.length; i++) out.push(any(all)); return { D, out }; }
  crowd(at) { let c = 0; for (const o of this.others()) { const d = gap(o.mind.goal ?? o.p, at); if (d < 2) c += 2 - d; } return c; }

  /** A corner to fight from: nobody at `from` sees me there, one step aside we see each other. `side` asks for a place that opens another angle than a friend has; `axis`, where he comes from, for one off his line. */
  corner(reach, { from = this.mem, side = null, axis = null } = {}) {
    const { space, who } = this, seen = space.view(from), D = space.field(who.p.x, who.p.z, reach, seen, side ? 5 : 2); let best = null, bs = 1e9;
    for (let k = 0; k < D.length; k++) {
      if (D[k] >= reach || seen[k]) continue; const i = k % NX, j = k / NX | 0;
      for (const [a, b] of [[2, 0], [-2, 0], [0, 2], [0, -2], [3, 0], [-3, 0], [0, 3], [0, -3]]) { const u = i + a, v = j + b, n = v * NX + u; if (u < 1 || v < 1 || u >= NX - 1 || v >= NZ - 1 || !seen[n] || !space.free[n] || !space.free[(j + Math.sign(b)) * NX + i + Math.sign(a)]) continue;
        const h = space.spot(k), q = space.spot(n), l = gap(q, from); if (l < 2 || l > 18) continue; let s = D[k] * (axis ? .4 : 1) + abs(l - (axis ? 4.6 : 6.5)) * .25 + random() * 1.6; if (axis) s -= abs(sin(way(from, axis) - way(from, q))) * 1.8; if (s > bs) continue; if (side) { const t = abs(wrap(way(from, q) - way(from, side))); if (t < .9) continue; s -= t; } s += this.crowd(h) * 2.5; if (s < bs) { bs = s; best = { hide: h, peek: q, cost: D[k] }; } }
    }
    return best;
  }

  /** Something waist-high to duck behind, that I can shoot over. */
  nest(reach, from, axis = null) {
    const { space, who } = this, seen = space.view(from), hips = space.view(from, 0, Math.PI, 26, 2), D = space.field(who.p.x, who.p.z, reach, seen, 1); let best = null, bs = 7;
    for (let k = 0; k < D.length; k++) { if (D[k] >= reach || !seen[k] || hips[k]) continue; const c = space.spot(k), l = gap(c, from); if (l < 2.4) continue; let s = D[k] * .5 + abs(l - 5) * .25 - (axis ? abs(sin(way(from, axis) - way(from, c))) : 0) + random(); if (s >= bs) continue;
      s += this.crowd(c) * 2 + (space.look(c, { x: c.x + (from.x - c.x) * 1.1 / l, z: c.z + (from.z - c.z) * 1.1 / l }, 2) ? 2.5 : 0); if (s < bs) { bs = s; best = c; } }
    return best && { hide: best, peek: best, cost: 0, low: true };
  }
  /** Failing both: a wall at my back, off his line, where he has to come into view, and no window behind me. */
  wall(reach, from, axis) {
    const { space, who } = this, seen = space.view(from), D = space.field(who.p.x, who.p.z, reach); let best = null, bs = 1e9;
    for (let k = 0; k < D.length; k++) { if (D[k] >= reach || !seen[k] || !space.tight[k]) continue; const c = space.spot(k), l = gap(c, from); if (l < 2.2) continue; let s = D[k] * .3 - min(l, 8) * .4 - abs(sin(way(from, axis) - way(from, c))) * 2 + random(); if (s >= bs) continue; s += this.crowd(c) * 2 + (space.panes.some(b => gap(b, c) < 2.4 && abs(wrap(way(from, b) - way(from, c))) < .3) ? 1.6 : 0); if (s < bs) { bs = s; best = c; } }
    return best && { hide: best, peek: best, cost: 0 };
  }

  // --- plans. Each says where to go; `left` is how long until he thinks again.
  cover() { const r = this.who.lame ? 4 : 7.5, c = random() < .3 && this.nest(r, this.mem) || this.corner(r) || this.nest(r, this.mem); if (!c) return false; Object.assign(this, { plan: 'cover', hide: c.hide, peek: c.peek, peeks: 0, out: false, left: rnd(4, 7) }); this.go(c.hide); this.wait = rnd(.2, .9); return true; }
  flank() { const by = this.others().find(s => s.mode === 'fight' && s.mind.lost < 4); if (!by) return false; const c = this.corner(30, { side: by.p }); if (!c || c.cost > 26) return false; Object.assign(this, { plan: 'flank', hide: c.hide, peek: c.peek, peeks: 0, out: false, left: 14 }); const seen = this.space.view(this.mem); this.who.path = this.space.path(this.who.p.x, this.who.p.z, this.space.field(c.hide.x, c.hide.z, 1e8, seen, 5)); this.goal = c.hide; this.wait = rnd(.1, .5); this.game.call?.(this.who, 'flank'); return true; }
  /** Wait beside a corner with the gun on the place where he has to show himself, or out of sight until he can be heard. */
  hold(reach = 8) {
    const { space, who } = this, at = this.likely(), w = at && this.bend(who.p, space.field(at.x, at.z)); this.plan = 'hold'; this.left = rnd(6, 14) * (1.5 - this.nerve * .6); this.low = random() > .35 + this.nerve * .5; this.hide = null; if (!w) return true;
    const b = w[0], n = w[1] ?? at, t = min(1, 1.2 / max(.1, gap(b, n))), from = w[1] ? { x: b.x + (n.x - b.x) * t, z: b.z + (n.z - b.z) * t } : b, c = random() < .4 && this.nest(reach, from, n) || this.corner(reach, { from, axis: n }) || this.nest(reach, from, n) || this.wall(reach, from, n);          // seen from just outside the door
    if (!c) { who.path = []; return true; } this.hide = c.hide; this.peek = c.peek; this.low ||= !!c.low; this.lurk = random() < .55 - this.nerve * .4; this.go(this.lurk ? c.hide : c.peek); this.peeks = 0; return true;
  }
  /** Go and look, slowly, stopping before every corner. */
  search() { const at = this.likely(); if (!at) return false; this.plan = 'search'; this.left = rnd(3, 5); this.go(at); this.goal = at; return true; }
  /** Away from him and out of his sight, towards the others if there are any. */
  back() { const { space, who, mem } = this, seen = space.view(mem), { D, out } = this.near(13, seen, 40), far = space.field(mem.x, mem.z); let best = null, bs = 1e9; for (const k of out) { if (seen[k]) continue; const c = space.spot(k), s = D[k] * .6 - min(far[k], 14) * .8 + random(); if (s < bs) { bs = s; best = c; } } if (!best) return false; Object.assign(this, { plan: 'back', left: rnd(5, 9), low: random() < .6 }); this.go(best); return true; }
  /** Stay and shoot, with a step aside now and then. */
  stand() { const { who, space, mem } = this, t = way(who.p, mem), s = random() < .5 ? 1 : -1, q = d => ({ x: who.p.x + cos(t) * d * s - sin(t) * d * .35, z: who.p.z - sin(t) * d * s - cos(t) * d * .35 }); this.plan = 'stand'; this.left = rnd(.7, 1.6); const ok = [q(1.3), q(-1.3), q(.7), q(-.7)].filter(a => space.free[space.cell(a.x, a.z)] && space.walkable(who.p, a) && space.look(a, mem)), open = p => who.open(gap(p, mem), p, way(p, mem)), a = ok.find(open) ?? ok[0]; who.path = a && (random() < .75 || !open(who.p)) ? [a] : []; this.goal = a ?? null; return true; }
  /** Nothing the matter: stand about, stroll, look out of a window, face whoever is near. */
  idle() {
    const { who, space } = this, { p } = who; this.left = rnd(4, 11); this.plan = 'stand'; const D = space.field(p.x, p.z, 8), w = any(space.panes.map(b => ({ x: b.x + (b.x < 1 ? .8 : b.x > 27 ? -.8 : 0), z: b.z + (b.z > -1 ? -.8 : b.z < -15 ? .8 : 0), out: b })).filter(c => D[space.cell(c.x, c.z)] < 8).concat(null)), mate = this.others().find(s => s.mode === 'calm' && gap(s.p, p) < 4.5 && space.look(p, s.p)), r = random();
    if (r < .30 && w) { this.plan = 'stroll'; this.go(w); this.face = way(w, w.out); this.left = rnd(8, 18); } else if (r < .45 && mate) this.face = way(p, mate.p); else if (r < .85) { const all = []; for (let k = 0; k < D.length; k++) if (D[k] > 1.5 && D[k] < 7 && !space.tight[k]) all.push(k); if (all.length) { this.plan = 'stroll'; const c = space.spot(any(all)); this.go(c); this.face = this.wide(c); } } else this.face = this.wide(p);
  }
  /** The direction with the most room in it: nobody stares at a wall. */
  wide(at) { let best = 0, yaw = 0; for (let i = 0; i < 12; i++) { const a = rnd(-3.14, 3.14), d = this.space.ray(at.x, 1.4, at.z, sin(a), 0, cos(a), 12); if (d > best) { best = d; yaw = a; } } return yaw; }

  decide() {
    if (this.game.thinking === this.game.time) { this.left = .001; return; } this.game.thinking = this.game.time;          // one head at a time, so that no frame has to pay for seven
    const { who, mem } = this, vis = who.vis && this.lost < .4, d = mem ? gap(who.p, mem) : 9, hurt = who.hp < 55, bold = this.nerve - this.fear * .4 - (hurt ? .35 : 0) + (this.rush > 0 ? .5 : 0), hunters = this.busy('search', 'flank'), alone = !this.others().length;
    if (who.mode === 'calm') { if (this.plan === 'listen') { if (this.doubt <= 0) { who.mode = 'alert'; } else { this.mem = null; return this.idle(); } } else return this.idle(); }
    if (vis) {                                         // he is right there: shoot it out, or get behind something first
      const watched = abs(wrap(way(mem, who.p) - this.game.player.ay - Math.PI)) < .3, duck = who.rounds === 0 || d > 3 && random() < (watched ? .65 : .2) - bold * .3 + this.fear * .5; if (!duck) return this.stand();
      return hurt && random() < .6 ? this.back() || this.cover() || this.stand() : this.cover() || this.back() || this.stand();
    }
    if (this.lost < 1 && this.plan === 'stand') { this.left = .25; return; }          // he may show himself again
    if (this.rush > 0 && this.lost < 6 && bold > .5 && this.search()) return;
    if ((hurt || this.fear > .8) && this.plan !== 'back' && this.lost < 6 && this.back()) return;
    if (who.mode === 'fight' && this.lost < 7 && this.plan !== 'cover' && random() < .75 && this.cover()) return;
    if (who.mode !== 'calm' && hunters < 1 && bold > .3 && this.lost > 1.5 && this.lost < 9 && this.plan !== 'flank' && this.flank()) return;
    if (mem && hunters < 2 && (bold > .45 || alone || this.game.quiet > 22) && (this.close || this.game.quiet > 14 || alone) && this.search()) return;
    this.hold();
  }

  /** One moment of thinking. Returns how to carry the body: pace, stance, where to look, gun up or not. */
  think(dt, vis, d) {
    const { who, space, game } = this, pl = game.player; this.left -= dt; this.next -= dt; this.fear = max(0, this.fear - dt * .22); this.rush = max(0, (this.rush ?? 0) - dt);
    for (const t of this.told) if ((t.in -= dt) < 0 && !(this.lost < 1)) { const e = 1; this.learn({ x: t.mem.x + rnd(-e, e), z: t.mem.z + rnd(-e, e) }, 1.4); this.close = gap(who.p, t.mem) < 13; if (who.mode === 'calm') { who.mode = 'alert'; this.plan = 'start'; who.path = []; } this.left = min(this.left, rnd(.1, .5)); } this.told = this.told.filter(t => t.in >= 0);
    if (vis && who.see >= 1) {
      const fresh = this.lost > 3 || who.mode !== 'fight', waiting = this.plan === 'hold' && this.hide && gap(who.p, this.peek) < .6; this.learn(pl.feet, .4, pl.vel.x, pl.vel.z); this.lost = 0; this.asked = false; this.seenFor += dt; this.close = true;
      if (fresh) { this.seenFor = waiting ? .7 : 0; who.cool = (who.mode === 'calm' ? rnd(.5, .95) : waiting ? rnd(.1, .3) : rnd(.28, .6)) / this.wit; who.mode = 'fight'; game.shout?.(who, 'see'); }
      if (waiting) Object.assign(this, { plan: 'cover', out: true, wait: rnd(.8, 2), peeks: 0, left: rnd(5, 8) });          // he shows himself where I was waiting for him: shoot, then duck
      else if (fresh) { this.left = rnd(.5, 1.3); this.plan = 'stand'; who.path = []; }
      else if (this.plan === 'search' || this.plan === 'hold' || this.plan === 'back' && this.peeks++ > 40) { this.left = min(this.left, rnd(.3, .9)); if (this.plan === 'search') { this.plan = 'stand'; who.path = []; } }
    } else { this.lost += dt; if (who.mode === 'fight' && this.lost > 2.4 && !this.asked) { this.asked = true; if (random() < .5) game.call?.(who, 'lost'); } this.seenFor = max(0, this.seenFor - dt * .7); if (this.mem && this.lost < .6) { this.mem.x += this.mem.vx * dt; this.mem.z += this.mem.vz * dt; } }
    if (who.mode === 'fight' && this.lost > 14) who.mode = 'alert';
    if ((this.tick -= dt) < 0) { this.tick = .2; if (who.mode !== 'calm') { if (this.lost > .5) this.spread(); } else this.notice(); }
    if (this.left <= 0) this.decide(); return who.mode === 'calm' ? this.rest(dt) : this.act(dt, vis, d);
  }
  /** Nobody waits like a statue: eyes along the ways in, over the shoulder, a step to ease the legs. */
  fidget(yaw) { const { who, space } = this, r = random(), a = rnd(-3.14, 3.14), c = { x: who.p.x + sin(a) * .34, z: who.p.z + cos(a) * .34 }; this.next = rnd(1.2, 3.6); this.glance = r < .35 ? 0 : r < .8 ? this.scan(yaw) : rnd(.6, 1.15) * (r < .9 ? -1 : 1); if (random() < .4 && !who.low && space.free[space.cell(c.x, c.z)] && gap(c, this.goal ?? who.p) < .5) who.path = [c]; }
  /** Time passes: he may have moved on, but not to where I can see that he is not. */
  spread() {
    const { odds, space, who } = this, { free } = space, seen = space.view(who.p, who.gaze, 1.05, 15); let sum = 0; for (let n = 0; n < 3; n++) { const was = odds.slice(); for (let j = 1; j < NZ - 1; j++) for (let i = 1; i < NX - 1; i++) { const k = j * NX + i; if (!free[k]) continue; const o = was[k]; if (o < 1e-5 && was[k - 1] + was[k + 1] + was[k - NX] + was[k + NX] < 1e-5) continue; let v = o, g = 0; for (const m of [k - 1, k + 1, k - NX, k + NX]) if (free[m]) { v += was[m] * .2; g += .2; } odds[k] = v - o * g; } }
    for (let k = 0; k < odds.length; k++) { if (seen[k]) odds[k] = 0; sum += odds[k]; } if (sum < .02) { for (let k = 0; k < odds.length; k++) odds[k] = free[k] && !seen[k] ? .002 : 0; } else if (sum > 40 || sum < 1) { const g = 10 / sum; for (let k = 0; k < odds.length; k++) odds[k] *= g; }
  }
  /** Things that tell a calm man that something is wrong: somebody lying there, a beam of light. */
  notice() { const { who, game, space } = this, U = game.beam; for (const o of game.suspects) if (o.dead && !this.sorry && gap(o.p, who.p) < 11 && abs(wrap(way(who.p, o.p) - who.face)) < 1.1 && space.look(who.p, o.p)) { this.sorry = true; this.hear(o.p, 'body', 99); game.shout?.(who, 'body'); return; } if (game.player.light && U && gap(U, who.p) < 9 && abs(wrap(way(who.p, U) - who.face)) < 1.2 && space.look(who.p, U)) this.hear(U, 'light', 99); }
  rest(dt) {
    const { who, space } = this, moving = who.path.length > 0; if (this.plan === 'listen') { this.doubt -= dt * .12; return { speed: 0, look: this.mem ? way(who.p, this.mem) : who.face, up: 0, turn: this.left < 1.6 }; }
    if (this.next < 0) { this.next = rnd(1.8, 5); this.glance = random() < .45 ? 0 : rnd(-.8, .8); } return { speed: 1, look: this.face ?? who.face, glance: this.glance, up: 0, turn: !moving };
  }
  act(dt, vis, d) {
    const { who, space, mem } = this, { p } = who, path = who.path; let speed = 1.3, up = 1, crouch = false, look;
    // where to look: at him, at the corner he will come round, or into what has not been looked at yet
    if (this.lost > .5 && (this.when = (this.when ?? 0) - dt) < 0 && mem) { this.when = rnd(.5, .9); const at = this.likely(), w = this.bend(p, space.field(at.x, at.z)); this.watch = !w ? at : gap(p, w[0]) < 1.1 && w[1] ? w[1] : w[0]; }
    look = vis && who.see > .35 ? way(p, this.game.player.feet) : this.lost < .8 && mem ? way(p, mem) : this.watch ? way(p, this.watch) : who.face;
    if (this.plan === 'cover' || this.plan === 'flank') {
      speed = this.plan === 'flank' ? path.length > 1 ? 2.9 : 1.6 : vis && gap(p, this.hide) < 2.2 ? 1.6 : 2.9; const there = gap(p, this.hide) < .45, shown = gap(p, this.peek) < .3;
      if (this.plan === 'flank' && vis && !this.out) { this.left = min(this.left, .3); }
      if (!path.length && !there && !this.out && !shown) { if (this.stray = (this.stray ?? 0) + dt, this.stray > .7) { this.stray = 0; this.left = 0; } } else this.stray = 0;
      if (vis && there && !this.out && (this.caught = (this.caught ?? 0) + dt) > .5) this.caught = this.left = 0;          // he has come round to where I hide
      if (this.out) { speed = 1.5; this.wait -= dt; if (this.wait < 0 || who.rounds === 0) { this.out = false; who.path = [this.hide]; this.wait = rnd(.7, 2.4) + this.fear; this.peeks++; } else if (!vis && shown && this.lost > .5 && this.lost < 3.5 && who.rounds > 7 && !this.blind && random() < dt * .5) this.blind = rnd(1, 3.4) | 0; }
      else if (there && !path.length) { this.wait -= dt; crouch = this.hide === this.peek || this.wait > .8 && this.nerve < .35; if (who.rounds < 6 && !vis || !who.rounds) who.change?.(); if (this.wait < 0 && !(who.changing > 0)) { if (this.lost > 9 || this.peeks > 3 && random() < .6) this.left = 0; else { this.out = true; who.path = [this.peek]; this.wait = rnd(1.1, 2.6) * (.7 + this.nerve * .6); this.left = max(this.left, 3); } } }
      else if (path.length && speed > 2) look = null;
    } else if (this.plan === 'search') {
      speed = this.rush > 0 ? 2.6 : this.lost > 6 ? 1.05 : 1.45; const c = path[0], l = c ? gap(p, c) : 9;
      if (this.pause > 0) { this.pause -= dt; speed = 0; } else if (path.length > 1 && l < .9 && this.turned !== c) { this.turned = c; this.pause = this.rush > 0 ? 0 : rnd(.25, 1.1) * (1.4 - this.nerve * .7); }          // listens before going round
      if (!path.length && !vis) this.left = min(this.left, .15); if (vis) speed = 1; else if (this.next < 0) { this.next = rnd(.8, 1.7); this.glance = this.scan(look); }
    } else if (this.plan === 'hold' || this.plan === 'back') {
      speed = this.lost < 5 || this.plan === 'back' ? 2.9 : 1.5; if (path.length && speed > 2) look = null; if (!path.length) { crouch = !!this.low && !vis; if (who.rounds < 9 && this.lost > 1.5) who.change?.(); if (!vis && this.lost > 3) up = this.lost > 8 ? .3 : .55; if (this.next < 0) this.fidget(look ?? who.face); }
    } else if (this.plan === 'start') { speed = 0; up = .5; } else { speed = 1.2; if (who.rounds === 0) this.left = 0; if (vis && !path.length && !who.open(d)) { if ((this.queue += dt) > .35) { this.queue = 0; this.stand(); } } else this.queue = 0; }          // a friend in the way: step aside
    if (look === null && path[0]) look = way(p, path[0]); return { speed, look, up: this.who.changing > 0 ? .2 : up, crouch: crouch && d > 3, glance: !vis && (!path.length || this.plan === 'search') ? this.glance : 0, turn: true };
  }
}
