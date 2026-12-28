// Every place has a scene of its own, every theme its ground, every gathering point a picture (client/scenery.js needs no DOM).
const O = require('../load.js'), assert = require('assert');
require('../../game/js/client/scenery.js');
const K = globalThis.O.scenery, U = globalThis.O.util, subs = globalThis.O.DATA.world.subregions, hue = m => { const D = K.MAT[m]; return D && (D.e || D.n || D.c || D); };
assert.deepStrictEqual(subs.filter(s => !K.places().includes(s.id)).map(s => s.id), [], 'places without a scene');
assert.deepStrictEqual(subs.filter(s => !K.GROUND[s.theme]).map(s => s.theme), [], 'themes without a ground');
const kinds = new Set(['onlyone', 'injured', 'chest', 'runechest', 'penitent', 'meteor', 'gate', 'spiritherb', 'fairy', 'glowcoral', 'frozen', 'guardian_deer', 'guardian_mole', 'guardian_fox', 'guardian_turtle', 'egg', 'gaolcache']); // these come from events; a corpse is drawn by lib/pfx.js
subs.forEach(s => globalThis.O.mapgen.build(s.id).nodes.forEach(n => kinds.add(n.type)));
assert.deepStrictEqual([...kinds].filter(k => !(k in K.NODE)), [], 'gathering points without a picture');
const day = K.env('open', { phase: 'day', phaseProgress: 0.5, light: 1 });
['r4_3', 'r9_1', 'r16_5'].forEach(id => { // painted and coloured for real: every layer has a size and paint on it, everything that shines a known colour
  const s = K.paint(id), all = s.layers.concat(K.edges(s.climate, U.rng(1)));
  all.forEach((Y, i) => { assert.ok(Y.w > 0 && Y.h > 0, id + ' layer ' + i); assert.ok(K.colour(Y, day, new Uint32Array(Y.w * Y.h)).some(v => v), id + ' layer ' + i + ' is empty'); (Y.act || []).forEach(a => assert.ok(!a.m || /^#/.test(hue(a.m)), id + ' ' + a.m)); });
});
console.log('scenery OK (' + subs.length + ' places, ' + kinds.size + ' kinds of gathering point)');
