#!/usr/bin/env node
// Build the interface art, orthea/game/assets/ui.js: one 24 px icon for each of the 925 skills (tools/skill_icons.txt says which
// silhouette; the colours are the skill's own effect colours), the menu and button icons, window frames, paper, cursor and logo.
// Silhouettes: game-icons.net (CC BY 3.0), shaded into pixel art by tools/item_icons_shade.js; everything else is drawn here.
// Usage: node orthea/tools/build_ui_art.js <game-icons icons.json> [--sheet preview.png]     (see build_item_icons.js for the json)
const fs = require('fs'), path = require('path'), { chromium } = require('playwright'), { M, png8, srv, GAME } = require('./build_item_icons.js');
const args = process.argv.slice(2), SRC = args.find(a => a.endsWith('.json')), sheet = args[args.indexOf('--sheet') + 1];
if (!SRC) { console.error('usage: node build_ui_art.js <game-icons icons.json> [--sheet out.png]'); process.exit(1); }

// ---- menu, button and window icons: name -> [silhouette, material of each part from the largest down] ----
const UI = {
  char: ['visored-helm', 'steel', 'gold', 'red'], skills: ['rule-book', 'blue', 'gold', 'paper'], job: ['laurel-crown', 'gold', 'amber'], bag: ['knapsack', 'leather', 'bronze', 'gold'],
  journal: ['quill-ink', 'paper', 'dark', 'blue'], map: ['treasure-map', 'paper', 'red', 'wood'], lore: ['scroll-unfurled', 'paper', 'wood'], rep: ['scales', 'gold', 'bronze', 'steel'],
  party: ['three-friends', 'teal', 'orange', 'blue'], settings: ['cog', 'steel', 'iron'], admin: ['key', 'gold', 'amber'],
  attack: ['broadsword', 'steel', 'gold', 'leather'], jump: ['feathered-wing', 'cloth', 'sky'], dodge: ['sprint', 'sky', 'ice'], guard: ['checked-shield', 'blue', 'steel', 'gold'], interact: ['talk', 'sand', 'paper'],
  potion: ['health-potion', 'red', 'glass', 'wood'], power: ['sunbeams', 'yellow', 'gold'], oo: ['fire-gem', 'gold', 'pink', 'cosmic'], menu: ['open-book', 'paper', 'leather'],
  coin: ['two-coins', 'gold', 'amber'], shop: ['shop', 'red', 'wood', 'paper'], repair: ['anvil-impact', 'iron', 'orange', 'steel'], house: ['house', 'red', 'wood', 'amber'], inn: ['bed', 'blue', 'wood', 'cloth'],
  bank: ['strongbox', 'iron', 'gold', 'steel'], board: ['wooden-sign', 'wood', 'wood'], altar: ['crystal-shrine', 'stone', 'ice', 'teal'], craft: ['claw-hammer', 'steel', 'wood'], auction: ['banging-gavel', 'wood', 'gold'],
  gamble: ['card-joker', 'paper', 'red', 'dark'], stage: ['lyre', 'gold', 'amber'], request: ['scroll-quill', 'paper', 'cloth', 'red'], special: ['star-formation', 'yellow', 'gold'], offer: ['direction-signs', 'wood', 'sand', 'sand'],
  unlock: ['padlock-open', 'gold', 'steel'], dead: ['tombstone', 'stone', 'dark'], mail: ['envelope', 'paper', 'red'], codex: ['paw-print', 'leather', 'sand'], collect: ['amphora', 'orange', 'dark'], world: ['world', 'teal', 'green'],
  weapon: ['broadsword', 'iron', 'iron', 'iron'], offhand: ['round-shield', 'iron', 'iron', 'iron'], art1: ['ring', 'iron', 'iron'], art2: ['gem-pendant', 'iron', 'iron'], art3: ['ring', 'iron', 'iron'], fashion: ['clothes', 'iron', 'iron'],
  erdeon: ['oak', 'green', 'wood'], katabra: ['crystal-cluster', 'purple', 'cosmic'], aerion: ['fluffy-cloud', 'cloth', 'sky'], thalassia: ['big-wave', 'teal', 'ice'],
  safe: ['hut', 'red', 'sand', 'wood'], field: ['grass', 'green', 'lime'], dungeon: ['dungeon-gate', 'stone', 'dark', 'iron'], raid: ['crossed-swords', 'steel', 'gold'], boss: ['daemon-skull', 'bone', 'red', 'dark'],
};
const skills = {}; // skill id -> silhouette
fs.readFileSync(path.join(__dirname, 'skill_icons.txt'), 'utf8').split('\n').forEach(l => { const m = /^(\w+): (.+)$/.exec(l); if (m) m[2].trim().split(' ').forEach((n, i) => { skills[m[1] + '.' + ['a1', 'a2', 'a3', 'p1', 'p2'][i]] = n; }); });

function few(a) { // a PNG palette holds 256 colours: rarer ones become the nearest of the 255 commonest
  const px = a.px, n = new Map(); for (let i = 0; i < px.length; i += 4) { const k = px.slice(i, i + 4).join(); n.set(k, (n.get(k) || 0) + 1); }
  if (n.size <= 255) return a;
  const keys = [...n.keys()].sort((x, y) => n.get(y) - n.get(x)), keep = keys.slice(0, 255).map(k => k.split(',').map(Number)), to = {};
  keys.slice(255).forEach(k => { const c = k.split(',').map(Number); let bd = 1e9; keep.forEach(q => { const d = (c[3] !== q[3]) * 1e6 + 2 * (c[0] - q[0]) ** 2 + 4 * (c[1] - q[1]) ** 2 + 3 * (c[2] - q[2]) ** 2; if (d < bd) { bd = d; to[k] = q; } }); });
  for (let i = 0; i < px.length; i += 4) { const q = to[px.slice(i, i + 4).join()]; if (q) for (let j = 0; j < 4; j++) px[i + j] = q[j]; }
  return a;
}

(async () => {
  const icons = JSON.parse(fs.readFileSync(SRC, 'utf8')).icons, need = {};
  Object.values(skills).concat(Object.values(UI).map(r => r[0])).forEach(n => { if (!icons[n]) throw new Error('no icon ' + n); need[n] = [...icons[n].body.matchAll(/ d="([^"]+)"/g)].map(m => m[1]); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch(), p = await b.newPage();
  await p.goto('http://127.0.0.1:' + srv.address().port + '/index.html'); await p.waitForFunction(() => window.O && O.skillfx && O.content);
  await p.addScriptTag({ path: path.join(__dirname, 'item_icons_shade.js') }); await p.addScriptTag({ path: path.join(__dirname, 'ui_art_draw.js') });
  const all = await p.evaluate(() => O.DATA.skills.map(s => s.id)), miss = all.filter(id => !skills[id]); if (miss.length) throw new Error('no silhouette for ' + miss.join(' '));
  all.forEach((id, i) => { if (id.endsWith('.a1') && ['a2', 'a3', 'p1', 'p2'].some((s, j) => all[i + 1 + j] !== id.slice(0, -2) + s)) throw new Error('skills of one job must be listed a1 a2 a3 p1 p2: ' + id); }); // the page stores only where a1 is
  const res = await p.evaluate(a => UIART.paint(a), { UI, skills, need, M, ids: all });
  const uri = a => 'data:image/png;base64,' + png8(a.w, a.h, a.px).toString('base64'), art = {};
  Object.keys(res.art).forEach(k => { art[k] = uri(few(res.art[k])); });
  const js = '// generated by tools/build_ui_art.js; icon silhouettes from game-icons.net (CC BY 3.0, by Lorc, Delapouite and contributors); do not edit\n'
    + 'var O = globalThis.O || (globalThis.O = {});\nO.UIART = { cols: ' + res.cols + ',\n  ui: ' + JSON.stringify(res.ui) + ',\n  sk: ' + JSON.stringify(res.sk) + ',\n  art: ' + JSON.stringify(art, null, 1) + ' };\n';
  const OUT = path.join(GAME, 'assets', 'ui.js'); fs.writeFileSync(OUT, js);
  console.log(OUT, (js.length / 1024).toFixed(0) + ' KB,', all.length, 'skill icons,', Object.keys(UI).length, 'interface icons;', Object.keys(art).map(k => k + ' ' + (art[k].length / 1024).toFixed(1) + 'K').join(', '));
  if (args.includes('--sheet')) { // every skill at 2x by job, then the interface art at 3x
    const url = await p.evaluate(a => UIART.sheet(a), art); Object.keys(url).forEach(k => fs.writeFileSync(sheet.replace('.png', '_' + k + '.png'), Buffer.from(url[k].split(',')[1], 'base64')));
  }
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
