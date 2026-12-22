#!/usr/bin/env node
// Packs the monsters' pictures and their joints into game/js/client/bestiary.js, and takes them out again to be edited.
//
//   node orthea/tools/bestiary.js unpack <folder> [numbers…]   every species as NNN.png (the picture, four pixels to one of its own), NNN.map.png
//                                                              (which part each of its own pixels belongs to, one colour per part) and NNN.json (its joints)
//   node orthea/tools/bestiary.js pack <folder>                puts what is in the folder back into bestiary.js; species that are not in it stay as they are
//   node orthea/tools/bestiary.js check                        takes everything out and packs it again: the file has to come out the same
//
// NNN.json: plan = how the body is built and so how it moves (client/antics.js), parts = [letter, flags, letter of the part it hangs on, joints, thickness at each joint]
// in the picture's own pixels, looking to the left, bits = [middle, size] of the loose pieces. In NNN.map.png colour 1 is the body, colour k + 2 part k, then the loose pieces.
// Run orthea/tools/measure_monsters.js afterwards.
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const FILE = path.join(__dirname, '..', 'game', 'js', 'client', 'bestiary.js'), OPEN = '  var DATA = [\n', SHUT = '\n  ];\n';
globalThis.O = globalThis.O || {}; O.util = O.util || {}; O.part = O.part || ((as, make) => make());
const book = () => { (0, eval)(fs.readFileSync(FILE, 'utf8')); return O.bestiary; };

// the packing half of the coder whose reading half is in bestiary.js: both walk the picture in the same way, with walk()
function writer() {
  let low = 0, range = 0xffffffff, held = 0, n = 0; const out = [], P = new Float64Array(8192).fill(32768), N = new Uint8Array(8192).fill(2);
  function shift() { if (low < 0xff000000 || low > 0xffffffff) { const carry = low > 0xffffffff ? 1 : 0; for (let t = held; n; n--) { out.push((t + carry) & 255); t = 255; } held = Math.floor(low / 0x1000000) & 255; } n++; low = (low % 0x1000000) * 256; }
  n = 1;
  return {
    bit(c, b) { const cut = (range >>> 12) * (P[c] >>> 4); if (b) range = cut; else { low += cut; range -= cut; } P[c] += Math.trunc(((b ? 65500 : 36) - P[c]) / N[c]); if (N[c] < 50) N[c]++; while (range < 0x1000000) { range *= 256; shift(); } return b; },
    end() { for (let i = 0; i < 5; i++) shift(); while (out.length && !out[out.length - 1]) out.pop(); return Buffer.from(out.slice(1)).toString('base64').replace(/=+$/, ''); }
  };
}
function line(d, B) {
  const W = (d.w + 2) * 4, H = (d.h + 2) * 4, code = writer(), hex = d.pal.map(c => c.map(v => v.toString(16).padStart(2, '0')).join('')).join('');
  B.walk(d.M, W, H, B.near(d.pal), code.bit); B.walk(d.L, d.w + 2, d.h + 2, null, code.bit, B.full(d.M, d.w + 2, d.h + 2));
  return '    ' + JSON.stringify([d.i, d.name, d.plan, d.w, d.h, hex, d.parts, d.bits, code.end()]);
}
// list: species as open() gives them. Those already in the file keep their place
function pack(list, all) {
  const src = fs.readFileSync(FILE, 'utf8'), a = src.indexOf(OPEN) + OPEN.length, z = src.indexOf(SHUT, a - 1), B = book(), by = {};
  if (!all) B.list().forEach(n => { const d = B.data(n); by[d.i] = d; }); list.forEach(d => { by[d.i] = d; });
  fs.writeFileSync(FILE, src.slice(0, a) + Object.keys(by).map(Number).sort((p, q) => p - q).map(i => line(by[i], B)).join(',\n') + src.slice(z));
  return Object.keys(by).length;
}

// ---------------- PNG ----------------
const TABLE = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = b => { let c = 0xffffffff; for (const v of b) c = TABLE[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function save(file, w, h, px, pal) { // colour 0 is clear
  const rows = Buffer.alloc((w + 1) * h); for (let y = 0; y < h; y++) rows.set(px.subarray(y * w, y * w + w), y * (w + 1) + 1);
  const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t, 'latin1'), d]), n = Buffer.alloc(4), c = Buffer.alloc(4); n.writeUInt32BE(d.length); c.writeUInt32BE(crc(b)); return Buffer.concat([n, b, c]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 3;
  fs.writeFileSync(file, Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head), chunk('PLTE', Buffer.from([0, 0, 0].concat(...pal))), chunk('tRNS', Buffer.from([0])), chunk('IDAT', zlib.deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]));
}
function load(file) { // { w, h, px, pal }: 8 bits a channel, with a palette or in true colour, not interlaced
  const b = fs.readFileSync(file), dat = []; let w, h, kind, pal = [], clear = []; for (let p = 8; p < b.length;) { const n = b.readUInt32BE(p), t = b.toString('latin1', p + 4, p + 8), d = b.subarray(p + 8, p + 8 + n); p += n + 12; if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); kind = d[9]; if (d[8] !== 8 || d[12] || ![2, 3, 6].includes(kind)) throw new Error(file + ': save it as a plain 8-bit PNG'); } else if (t === 'PLTE') for (let i = 0; i < n; i += 3) pal.push([d[i], d[i + 1], d[i + 2]]); else if (t === 'tRNS') clear = [...d]; else if (t === 'IDAT') dat.push(d); }
  const k = { 2: 3, 3: 1, 6: 4 }[kind], raw = zlib.inflateSync(Buffer.concat(dat)), s = w * k, o = Buffer.alloc(s * h), out = new Uint8Array(w * h), use = [], seen = {};
  for (let y = 0; y < h; y++) for (let x = 0; x < s; x++) { const f = raw[y * (s + 1)], v = raw[y * (s + 1) + 1 + x], a = x >= k ? o[y * s + x - k] : 0, u = y ? o[y * s - s + x] : 0, c = x >= k && y ? o[y * s - s + x - k] : 0, q = a + u - c, A = Math.abs(q - a), U = Math.abs(q - u), C = Math.abs(q - c); o[y * s + x] = v + [0, a, u, (a + u) >> 1, A <= U && A <= C ? a : U <= C ? u : c][f]; }
  if (kind === 3 && clear[0] === 0) return { w, h, px: new Uint8Array(o), pal: pal.slice(1) };
  for (let i = 0; i < w * h; i++) { const c = kind === 3 ? pal[o[i]] : [o[i * k], o[i * k + 1], o[i * k + 2]], on = kind === 3 ? clear[o[i]] !== 0 : k === 3 || o[i * k + 3] > 127; if (on) out[i] = seen[c] = seen[c] || use.push(c); }
  return { w, h, px: out, pal: use };
}
const MAP = Array.from({ length: 60 }, (_, i) => [0, 8, 4].map(n => { const t = (n + i * 4.65) % 12; return Math.round(255 * (0.55 - 0.42 * Math.max(-1, Math.min(t - 3, 9 - t, 1)) + (i % 3 - 1) * 0.03)); })); // a colour for every part

function unpack(dir, ids) {
  const B = book(); fs.mkdirSync(dir, { recursive: true });
  return B.list().filter(n => !ids.length || ids.includes(B.data(n).i)).map(n => { const d = B.data(n), f = path.join(dir, String(d.i).padStart(3, '0')); save(f + '.png', (d.w + 2) * 4, (d.h + 2) * 4, d.M, d.pal); save(f + '.map.png', d.w + 2, d.h + 2, d.L, MAP); fs.writeFileSync(f + '.json', JSON.stringify({ i: d.i, name: d.name, plan: d.plan, parts: d.parts, bits: d.bits }) + '\n'); return n; }).length;
}
function read(dir) {
  return fs.readdirSync(dir).filter(f => /^\d+\.json$/.test(f)).map(f => {
    const d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')), g = path.join(dir, f.slice(0, -5)), a = load(g + '.png'), m = load(g + '.map.png'); if (a.w !== m.w * 4 || a.h !== m.h * 4) throw new Error(f + ': the picture has to be four times as large as its map');
    const L = m.pal.length === MAP.length ? m.px : m.px.map(v => v && MAP.findIndex(c => String(c) === String(m.pal[v - 1])) + 1); return Object.assign(d, { w: m.w - 2, h: m.h - 2, pal: a.pal, M: a.px, L });
  });
}
module.exports = { pack, unpack, read, book, FILE };

if (require.main === module) {
  const [cmd, dir, ...ids] = process.argv.slice(2);
  if (cmd === 'unpack' && dir) console.log(unpack(dir, ids.map(Number)), 'species in', dir);
  else if (cmd === 'pack' && dir) console.log(pack(read(dir)), 'species in bestiary.js');
  else if (cmd === 'check') {
    const was = fs.readFileSync(FILE, 'utf8'), tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'bestiary-')); let n;
    try { unpack(tmp, []); n = pack(read(tmp), true); const same = fs.readFileSync(FILE, 'utf8') === was; console.log(n, 'species', same ? 'come out the same' : 'DO NOT come out the same'); process.exitCode = same ? 0 : 1; } finally { fs.writeFileSync(FILE, was); fs.rmSync(tmp, { recursive: true }); }
  } else { console.log('usage: bestiary.js unpack <folder> [numbers…] | pack <folder> | check'); process.exitCode = 1; }
}
