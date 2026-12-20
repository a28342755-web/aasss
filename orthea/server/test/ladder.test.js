// Ropes connect end to end: climbing up stands you on the plank the rope hangs from,
// down from that plank climbs back down, and a rope that ends on a lower plank stops you on it.
const O = require('../load.js');
const assert = require('assert');
const MG = O.mapgen, F = O.DATA.T.frames;
const map = MG.build('r1_1');
const rung = (x, y) => map.get(x, y) === MG.LADDER || (map.get(x, y) === MG.PLAT && map.get(x, y + 1) === MG.LADDER);
let t = 0;
function run(b, input, secs) { for (let i = 0; i < secs * 60; i++) { O.physics.step(b, map, 1 / 60, input, t); t += 1 / 60; } }
function body(x, y) { return { x, y, w: F.hurtbox[0], h: F.hurtbox[1], vx: 0, vy: 0, facing: 1, onGround: true, kbTime: 0, dashTime: 0, stunUntil: 0, fallStartY: null }; }
// where a rope (with any ropes chained under or over it through planks) really starts and ends
function bottom(x, y) { let e = y + 1; while (rung(x, e)) e++; return e; }
function top(x, y) { for (;;) { let u = y - 1; if (map.get(x, u) !== MG.LADDER) return y; while (map.get(x, u) === MG.LADDER) u--; if (!rung(x, u)) return y; y = u; } }
let n = 0;
for (let y = 0; y < map.h - 1; y++) for (let x = 0; x < map.w; x++) {
  if (!(map.get(x, y) === MG.PLAT && map.get(x, y + 1) === MG.LADDER)) continue;
  const lo = bottom(x, y), hi = top(x, y), secs = (lo - hi) / 3.5 + 1;
  const b = body(x + 0.5, lo);
  run(b, { up: true }, secs);
  assert(!b.onLadder && b.onGround && b.y === hi, `rope at ${x},${y}: climbed up onto its plank at row ${hi}, got y ${b.y.toFixed(3)} ladder ${b.onLadder}`);
  run(b, {}, 0.5);
  assert(b.y === hi && b.onGround, `rope at ${x},${y}: stays on the plank`);
  run(b, { down: true }, secs);
  assert(b.y === lo && b.onGround, `rope at ${x},${y}: climbed down to row ${lo}, got y ${b.y.toFixed(3)}`);
  n++;
}
assert(n > 20, 'map has ropes: ' + n);
// down+jump on a plank away from any rope still drops through it
const pl = map.platforms.find(p => [-1, 0, 1].every(k => map.get(p[0] + 1 + k, p[2]) === MG.PLAT && map.get(p[0] + 1 + k, p[2] + 1) === MG.AIR && map.get(p[0] + 1 + k, p[2] - 1) === MG.AIR));
const d = body(pl[0] + 1.5, pl[2]);
run(d, {}, 0.1); // settle so the body knows it stands on a plank
run(d, { down: true, jump: true }, 0.1);
assert(d.y > pl[2] + 0.1, 'drop through plank');
console.log('ALL LADDER OK', n, 'ropes');
