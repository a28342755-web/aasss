// Every item has a cell in the item atlas (assets/items.js); run tools/build_item_icons.js after adding items.
const O = require('../load.js'), assert = require('assert');
require('../../game/assets/items.js');
const A = globalThis.O.ITEMART, ids = Object.keys(O.content.items), missing = ids.filter(id => !(id in A.at));
assert.deepStrictEqual(missing, [], 'items without an icon');
const png = Buffer.from(A.src.split(',')[1], 'base64'), w = png.readUInt32BE(16), h = png.readUInt32BE(20);
assert.strictEqual(w, A.cols * A.n); assert.ok(Object.values(A.at).every(k => (Math.floor(k / A.cols) + 1) * A.n <= h), 'an index past the atlas');
console.log('icons OK (' + ids.length + ' items)');
