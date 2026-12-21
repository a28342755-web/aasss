#!/usr/bin/env node
// Build the item icon atlas, orthea/game/assets/items.js (24 px pixel art for every item), from game-icons.net
// silhouettes (CC BY 3.0, https://game-icons.net). Each silhouette is rasterised at 8x in Chromium and shaded into
// pixel art by tools/item_icons_shade.js; colours come from the game palette, and monster drops take their monster's colours.
// Usage:
//   npm i --no-save --prefix /tmp/gi @iconify-json/game-icons@1.2.4
//   node orthea/tools/build_item_icons.js /tmp/gi/node_modules/@iconify-json/game-icons/icons.json [--sheet preview.png] [--parts icon,icon]
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib'), { chromium } = require('playwright');
const GAME = path.join(__dirname, '..', 'game'), OUT = path.join(GAME, 'assets', 'items.js');
const args = process.argv.slice(2), SRC = args.find(a => a.endsWith('.json')), opt = k => { const i = args.indexOf(k); return i < 0 ? null : args[i + 1]; };
if (!SRC) { console.error('usage: node build_item_icons.js <game-icons icons.json> [--sheet out.png] [--parts a,b]'); process.exit(1); }

// ---- materials: five tones each (shadow, dark, base, light, highlight), all from the game palette ----
const M = {
  iron: ['#141a26', '#263042', '#425068', '#6f7e96', '#b0bccb'], steel: ['#263042', '#425068', '#6f7e96', '#b0bccb', '#f4f7fa'],
  mithril: ['#11505a', '#2aa8a8', '#6fe4dc', '#bff8ff', '#f4f7fa'], gold: ['#7d5442', '#c2662f', '#ffb24a', '#ffd36b', '#fff0a8'],
  bronze: ['#4a302a', '#7d5442', '#c2662f', '#ff8a3d', '#ffb24a'], crimson: ['#2e0b14', '#561424', '#8a1f2e', '#c4323a', '#ef5a45'],
  cosmic: ['#1e1030', '#36195a', '#7c41a8', '#b067d4', '#ff6fc8'], wood: ['#24181a', '#4a302a', '#7d5442', '#9a6c52', '#b98a68'],
  darkwood: ['#160f12', '#24181a', '#4a302a', '#624034', '#7d5442'], leather: ['#160f12', '#352322', '#624034', '#7d5442', '#9a6c52'],
  bone: ['#4a302a', '#9a6c52', '#d8ae88', '#f2cfa8', '#f4f7fa'], paper: ['#7d5442', '#b98a68', '#f2cfa8', '#fff0a8', '#f4f7fa'],
  cloth: ['#56657e', '#8d9bb0', '#d6dee7', '#f4f7fa', '#f4f7fa'], glass: ['#323e53', '#6f7e96', '#b0bccb', '#d6dee7', '#f4f7fa'],
  red: ['#2e0b14', '#8a1f2e', '#c4323a', '#ef5a45', '#ff8a3d'], blue: ['#0f1f4a', '#18357a', '#2654b0', '#3f80e0', '#7ab8ff'],
  green: ['#0b1f1a', '#1e4a32', '#3f804c', '#5c9e56', '#86bf68'], lime: ['#1e4a32', '#3f804c', '#5c9e56', '#86bf68', '#bfe08e'],
  amber: ['#4a302a', '#7d5442', '#c2662f', '#ffb24a', '#ffd36b'], orange: ['#561424', '#c2662f', '#ff8a3d', '#ffb24a', '#ffd36b'],
  yellow: ['#c2662f', '#ffb24a', '#ffd36b', '#fff0a8', '#f4f7fa'], teal: ['#0b2e36', '#11505a', '#17787e', '#2aa8a8', '#6fe4dc'],
  ice: ['#18357a', '#2aa8a8', '#6fe4dc', '#bff8ff', '#f4f7fa'], purple: ['#1e1030', '#36195a', '#552a80', '#7c41a8', '#b067d4'],
  pink: ['#36195a', '#7c41a8', '#b067d4', '#ff6fc8', '#f4f7fa'], dark: ['#06070d', '#0d1018', '#1c2433', '#323e53', '#56657e'],
  stone: ['#1c2433', '#323e53', '#56657e', '#8d9bb0', '#b0bccb'], sand: ['#4a302a', '#7d5442', '#b98a68', '#d8ae88', '#f2cfa8'],
  meat: ['#2e0b14', '#8a1f2e', '#c4323a', '#e0a982', '#f2cfa8'], straw: ['#7d5442', '#9a6c52', '#d8ae88', '#f2cfa8', '#fff0a8'],
  moss: ['#0b1f1a', '#143226', '#2c6440', '#3f804c', '#5c9e56'], sky: ['#18357a', '#3f80e0', '#7ab8ff', '#bff8ff', '#f4f7fa'],
  void: ['#06070d', '#1e1030', '#36195a', '#552a80', '#b067d4'], rose: ['#561424', '#8a1f2e', '#ef5a45', '#e0a982', '#f2cfa8'],
};
const G = [null, { A: M.iron, B: M.wood, C: M.bronze }, { A: M.steel, B: M.leather, C: M.bronze }, { A: M.mithril, B: M.darkwood, C: M.steel, D: M.blue },
  { A: M.gold, B: M.crimson, C: M.gold, D: M.red }, { A: M.cosmic, B: M.void, C: M.gold, D: M.pink }]; // weapon/armour tiers by grade
const tier = (g, o) => Object.assign({}, G[Math.max(1, Math.min(5, g || 1))], o || {});
const C = c => '@' + c; // a colour the page turns into a ramp (nearest palette colour as the base tone)

// ---- per-icon part order: the letter for each body, largest first (default ABC...). Learnt with --parts ----
const SLOTS = {};

// ---- monster drops: icon pools per drop kind, with name rules for the fitting variant ----
const KIND = {
  '가죽': { pool: ['animal-hide'], rules: [[/미믹/, 'mimic-chest']] },
  '깃털': { pool: ['feather', 'two-feathers', 'feathered-wing'], rules: [[/배트|박쥐/, 'bat-wing'], [/페가수스/, 'fluffy-wing'], [/버터플라이|페어리|스프라이트/, 'fairy-wings'], [/그리폰|하피 엘리트/, 'feathered-wing'], [/레이븐/, 'feather']] },
  '껍질': { pool: ['beetle-shell', 'armoured-shell', 'spiked-shell'], rules: [[/거미/, 'spiked-shell'], [/토드/, 'turtle-shell'], [/리치/, 'dripping-goo'], [/모스터|크롤러/, 'armoured-shell'], [/스콜피온/, 'beetle-shell']] },
  '마력핵': { pool: ['mineral-heart'], rules: [[/파괴신/, 'planet-core'], [/아페이론/, 'unstable-orb'], [/심장/, 'mineral-heart']] },
  '비늘': { pool: ['dorsal-scales', 'shoulder-scales', 'stegosaurus-scales'], rules: [[/크랩|쉘/, 'crab-claw'], [/샤크/, 'shark-fin'], [/파이크|피쉬|아귀|괴물/, 'fish-scales']] },
  '뼈': { pool: ['broken-bone', 'crossed-bones', 'pelvis-bone', 'jawbone'], rules: [[/미노타우로스/, 'bull-horns'], [/베히모스/, 'mighty-horn'], [/티폰/, 'fangs'], [/예티/, 'tooth']] },
  '수액': { pool: ['drop', 'droplets', 'dripping-honey'], rules: [[/엔트/, 'dripping-honey']] },
  '용린': { pool: ['dorsal-scales'], rules: [[/드레이크/, 'dorsal-scales'], [/레서/, 'stegosaurus-scales'], [/와이번/, 'shoulder-scales'], [/디멘션/, 'dragon-shield'], [/천상룡/, 'dragon-shield']] },
  '유골': { pool: ['death-skull', 'broken-skull', 'skull-crack', 'chewed-skull', 'dread-skull', 'fanged-skull'], rules: [[/미라 왕족/, 'crowned-skull'], [/샌드/, 'desert-skull'], [/사제/, 'skull-in-jar'], [/좀비/, 'chewed-skull']] },
  '전리품': { pool: ['swap-bag', 'knapsack', 'pouch-with-beads', 'locked-chest', 'two-coins', 'gold-bar'], rules: [[/친위대|파수꾼/, 'open-treasure-chest'], [/밀수꾼|블랙 마켓/, 'locked-chest'], [/도굴꾼|광산/, 'gold-nuggets'], [/용병|오크/, 'knapsack'], [/소매치기|도둑/, 'pouch-with-beads'], [/고블린|도적단/, 'swap-bag']] },
  '점액': { pool: ['slime', 'transparent-slime', 'dripping-goo'], rules: [[/젤리피시/, 'jellyfish'], [/루키|플랜트/, 'slime'], [/라바|스톤/, 'falling-blob']] },
  '정수': { pool: ['fizzing-flask', 'bottle-vapors', 'spiral-bottle', 'perfume-bottle', 'potion-ball', 'bottled-shadow'], rules: [[/임프|파이어 엘리멘탈/, ['fluffy-flame', 'flame']], [/레이스|팬텀|망령|유령|스펙터/, ['ghost', 'floating-ghost', 'spectre']], [/토네이도|스카이/, 'bottled-bolt'], [/아이스|빙/, 'snow-bottle'], [/천사|사제 영혼|신관/, 'heart-bottle'], [/정령/, 'spark-spirit']] },
  '촉수': { pool: ['curled-tentacle', 'suckered-tentacle', 'spiral-tentacle', 'ringed-tentacle', 'spiked-tentacle', 'kraken-tentacle'] },
  '핵': { pool: ['fire-gem', 'cut-diamond', 'emerald', 'saphir', 'stone-sphere', 'crystal-ball'], rules: [[/오토마톤|자동인형|봇/, ['cog', 'big-gear']], [/나이트|기사|언데드/, ['fire-gem', 'saphir']], [/그리폰/, 'dragon-orb'], [/아이스|글레이셜/, ['frozen-orb', 'crystal-ball']], [/파이어|포지|스미스/, ['planet-core', 'fire-gem', 'burning-embers']], [/크리스탈|프리즘|레인보우|결정/, ['cut-diamond', 'emerald', 'gems']], [/록키|툼|브로큰/, 'stone-sphere'], [/스톰|윈드|스카이|템페스트/, ['crystal-shine', 'whirlwind']]] },
};
// colours for monsters the creature rules leave on the plain default (people, trolls, ghosts of no element ...)
const NAMECOL = [[/트롤/, '#3f804c'], [/미스트/, '#8d9bb0'], [/키클롭스/, '#9a6c52'], [/미노타우로스/, '#4a302a'], [/티폰/, '#552a80'], [/하피 엘리트/, '#c4323a'], [/소닉/, '#3f80e0'],
  [/바다/, '#2aa8a8'], [/클리프/, '#7d5442'], [/하피/, '#9a6c52'], [/레이븐/, '#1c2433'], [/페어리/, '#ff6fc8'], [/고블린/, '#5c9e56'], [/오크/, '#3f804c'], [/친위대/, '#c4323a'], [/용병/, '#56657e'],
  [/밀수꾼|블랙 마켓/, '#352322'], [/파수꾼/, '#425068'], [/도굴꾼/, '#9a6c52'], [/파괴범/, '#2c6440'], [/도둑|도적|소매치기/, '#4a302a'], [/미라 왕족/, '#ffb24a'], [/좀비/, '#6b7a48'], [/교관/, '#8a1f2e'],
  [/이단자/, '#7c41a8'], [/고목/, '#7d5442'], [/스켈레톤/, '#d8ae88'], [/실피드/, '#bff8ff'], [/이리스/, '#ff6fc8'], [/아이올로스/, '#6fe4dc'], [/유령 시민/, '#5f8a86'], [/크라켄/, '#8a1f2e'],
  [/옥토퍼스/, '#c2662f'], [/스퀴드/, '#e0a982'], [/왕실 기사/, '#6fe4dc'], [/언데드/, '#8d9bb0'], [/파괴신/, '#ef5a45'], [/심장/, '#2aa8a8'], [/부시/, '#5c9e56'], [/스케어크로우/, '#ffb24a'],
  [/덩굴/, '#3f804c'], [/트리거/, '#86bf68'], [/엔트/, '#c2662f'], [/파이럿/, '#6fe4dc'], [/미믹/, '#7d5442'], [/고트/, '#d6dee7'], [/아귀/, '#263042'], [/심해 괴물/, '#7c41a8']];
const DEFCOL = '#b07a50';
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }
function monCol(m) { if (m.col !== DEFCOL) return m.col; const r = NAMECOL.find(q => q[0].test(m.name)); return r ? r[1] : m.col; }
function mix(a, b, k) { const p = parseInt(a.slice(1), 16), q = parseInt(b.slice(1), 16); return '#' + [16, 8, 0].map(s => Math.round(((p >> s) & 255) * (1 - k) + ((q >> s) & 255) * k).toString(16).padStart(2, '0')).join(''); }

function dropRecipe(def, m) {
  const kind = def.name.replace(/^희귀 /, '').split(' ').pop(), K = KIND[kind] || KIND['전리품'], col = monCol(m);
  const rule = (K.rules || []).find(q => q[0].test(m.name)), pick = rule ? [].concat(rule[1]) : K.pool, icon = pick[hash(m.id) % pick.length];
  const glow = m.eye && m.eye !== '#ef5a45' ? m.eye : col, r = { icon, slots: { A: C(col), B: C(m.acc && m.acc !== '#e0b48a' ? m.acc : mix(col, '#f4f7fa', 0.35)), C: M.gold } };
  switch (kind) {
    case '가죽': if (icon === 'mimic-chest') r.slots = { A: M.wood, B: M.gold, C: M.red }; else if (/타이거/.test(m.name)) r.pattern = 'stripes'; else if (/판테르|레오파드/.test(m.name)) r.pattern = 'spots'; break;
    case '뼈': case '유골': r.slots = { A: C(mix('#d8ae88', col, col === DEFCOL ? 0 : 0.3)), B: m.el === 'none' ? M.dark : C(glow), C: M.gold }; break;
    case '수액': case '점액': r.slots.A = C(col); r.slots.B = M.glass; r.shiny = 'AB'; break;
    case '정수': r.slots = { A: C(glow), B: M.glass, C: M.wood }; r.shiny = 'AB'; if (/ghost|flame|spirit/.test(icon)) r.slots.B = C(mix(glow, '#f4f7fa', 0.5)); break;
    case '핵': case '마력핵': r.slots = { A: C(glow === col ? mix(col, '#f4f7fa', 0.2) : glow), B: C(col), C: M.gold }; r.shiny = 'A'; if (icon === 'cog') r.slots = { A: C(col), B: M.bronze, C: M.gold }; break;
    case '전리품': r.slots = { A: icon === 'gold-bar' || icon === 'two-coins' || icon === 'gold-nuggets' ? M.gold : C(mix(col, '#624034', 0.5)), B: M.gold, C: C(col) }; r.shiny = /gold|coins/.test(icon) ? 'AB' : 'B'; break;
    case '비늘': case '용린': case '껍질': r.shiny = 'A'; break;
  }
  if (def.rare) { r.sparkle = '#ffd36b'; r.outline = '#b067d4'; } // rare drops: a glowing violet rim and a star
  return r;
}

// ---- everything else, by id ----
const NODE = { // gathering materials: five grades each
  herb: [['herbs-bundle', M.green], ['monstera-leaf', M.lime], ['ginkgo-leaf', M.amber], ['lotus-flower', M.pink], ['fire-flower', M.cosmic]],
  tree: [['log', M.wood], ['half-log', M.darkwood], ['wood-beam', M.rose], ['wood-pile', M.amber], ['tree-branch', M.lime]],
  ore: [['ore', M.bronze], ['ore', M.steel], ['ore', M.mithril], ['ore', M.purple], ['ore', M.gold]],
  stone: [['rock', M.stone], ['stone-block', M.cloth], ['stone-stack', M.sand], ['rune-stone', M.teal], ['stone-tablet', M.straw]],
  crystal: [['crystal-bars', M.sky], ['crystal-growth', M.cloth], ['crystal-cluster', M.purple], ['floating-crystal', M.teal], ['crystalize', M.cosmic]],
  fish: [['double-fish', M.sand], ['flatfish', M.steel], ['clownfish', M.orange], ['angler-fish', M.dark], ['porcupinefish', M.gold]],
  mushroom: [['mushroom', M.wood], ['spotted-mushroom', M.red], ['mushrooms-cluster', M.ice], ['mushroom-gills', M.purple], ['mushrooms', M.pink]],
  cactus: [['cactus-tap', M.green], ['spoted-flower', M.pink], ['sunflower', M.yellow], ['water-drop', M.ice], ['fireflake', M.gold]],
  cloud: [['fluffy-cloud', M.cloth], ['cotton-flower', M.cloth], ['rolled-cloth', M.sky], ['rolled-cloth', M.blue], ['rolled-cloth', M.mithril]],
  coral: [['coral', M.rose], ['coral', M.red], ['coral', M.ice], ['coral', M.purple], ['coral', M.gold]],
  ice: [['snowflake-2', M.sky], ['ice-cube', M.ice], ['ice-cubes', M.ice], ['crystal-growth', M.sky], ['frozen-orb', M.blue]],
  obsidian: [['rock', M.void], ['stone-pile', M.crimson], ['crystal-cluster', M.orange], ['burning-embers', M.orange], ['fluffy-flame', M.red]],
  pearl: [['oyster-pearl', M.cloth], ['oyster-pearl', M.dark], ['mineral-pearls', M.teal], ['kaleidoscope-pearls', M.yellow], ['crystal-ball', M.ice]],
  seaweed: [['high-grass', M.green], ['vine-leaf', M.moss], ['algae', M.purple], ['curling-vines', M.ice], ['leaf-swirl', M.void]],
  shell: [['twin-shell', M.sand], ['spiral-shell', M.rose], ['opening-shell', M.pink], ['nautilus-shell', M.amber], ['gold-shell', M.gold]],
  voidshard: [['crystal-bars', M.void], ['crystalize', M.purple], ['crystal-cluster', M.void], ['unstable-orb', M.cosmic], ['floating-crystal', M.pink]],
  windcrystal: [['crystal-shine', M.sky], ['whirlwind', M.ice], ['tornado', M.sky], ['concentration-orb', M.mithril], ['prism', M.ice]],
  bone: [['broken-bone', M.bone], ['jawbone', M.straw], ['crossed-bones', M.ice], ['pelvis-bone', M.stone], ['soul-vessel', M.mithril]],
};
const WPN = { // weapon icons by grade
  sword: ['broadsword', 'pointy-sword', 'piercing-sword', 'croc-sword', 'relic-blade'], axe: ['wood-axe', 'battered-axe', 'sharp-axe', 'battle-axe', 'magic-axe'],
  spear: ['spear-hook', 'barbed-spear', 'glaive', 'halberd', 'magic-trident'], bow: ['pocket-bow', 'bow-arrow', 'pocket-bow', 'crossbow', 'lightning-bow'],
  dagger: ['plain-dagger', 'bowie-knife', 'broad-dagger', 'curvy-knife', 'sacrificial-dagger'], staff: ['wizard-staff', 'crystal-wand', 'crescent-staff', 'skull-staff', 'lunar-wand'],
  book: ['book-cover', 'white-book', 'spell-book', 'evil-book', 'burning-book'], shield: ['round-shield', 'roman-shield', 'cross-shield', 'griffin-shield', 'dragon-shield'],
};
const BOOKCOL = [M.wood, M.cloth, M.purple, M.crimson, M.cosmic];
const ID = { // [icon, slots, extra]
  con_potion_hp1: ['round-potion', { A: M.red, B: M.glass, C: M.wood }], con_potion_hp2: ['standing-potion', { A: M.red, B: M.glass, C: M.wood }],
  con_potion_hp3: ['health-potion', { A: M.red, B: M.glass, C: M.wood }], con_potion_hp4: ['heart-bottle', { A: M.crimson, B: M.gold, C: M.gold }],
  con_potion_mp1: ['round-potion', { A: M.blue, B: M.glass, C: M.wood }], con_potion_mp2: ['potion-ball', { A: M.blue, B: M.glass, C: M.gold }],
  con_potion_end1: ['square-bottle', { A: M.amber, B: M.glass, C: M.wood }], con_potion_end2: ['water-flask', { A: M.lime, B: M.glass, C: M.gold }],
  con_meal: ['bowl-of-rice', { A: M.wood, B: M.cloth, C: M.green }], con_fish_grill: ['fish-cooked', { A: M.amber, B: M.wood, C: M.red }],
  con_stew: ['cooking-pot', { A: M.iron, B: M.amber, C: M.wood }], con_feast: ['chicken-leg', { A: M.amber, B: M.bone }],
  con_feast_royal: ['roast-chicken', { A: M.amber, B: M.gold, C: M.bone }], con_cold_dish: ['bowl-of-rice', { A: M.ice, B: M.cloth, C: M.sky }],
  con_warm_stew: ['bubbling-bowl', { A: M.orange, B: M.wood, C: M.red }], con_elixir_cold: ['snow-bottle', { A: M.ice, B: M.glass, C: M.wood }],
  con_elixir_heat: ['fire-bottle', { A: M.orange, B: M.glass, C: M.wood }], con_elixir_pressure: ['spiral-bottle', { A: M.blue, B: M.glass, C: M.gold }],
  con_antidote: ['pill', { A: M.lime, B: M.cloth }], con_cure_all: ['caduceus', { A: M.gold, B: M.green, C: M.gold }], con_bandage: ['bandage-roll', { A: M.cloth, B: M.paper }],
  con_torch: ['torch', { A: M.wood, B: M.orange, C: M.yellow }], con_flask_acid: ['round-bottom-flask', { A: M.lime, B: M.glass, C: M.wood }],
  con_flask_ice: ['fizzing-flask', { A: M.ice, B: M.glass, C: M.wood }], con_bomb: ['unlit-bomb', { A: M.dark, B: M.wood, C: M.orange }],
  con_net: ['fishing-net', { A: M.straw, B: M.wood }], con_campfire: ['campfire', { A: M.orange, B: M.wood, C: M.yellow }], con_seed: ['plant-seed', { A: M.amber, B: M.green }],
  con_dye: ['paint-bucket', { A: M.pink, B: M.steel, C: M.blue }], gadget_decoy: ['puppet', { A: M.wood, B: M.bronze }], gadget_bot: ['vintage-robot', { A: M.bronze, B: M.steel, C: M.ice }],
  art_necklace_1: ['heart-necklace', { A: M.bronze, B: M.red }], art_necklace_2: ['gem-necklace', { A: M.steel, B: M.blue }], art_necklace_3: ['pearl-necklace', { A: M.gold, B: M.cloth, C: M.red }],
  art_necklace_4: ['intricate-necklace', { A: M.gold, B: M.red, C: M.blue }], art_necklace_5: ['gem-pendant', { A: M.gold, B: M.pink }, { sparkle: '#ff6fc8' }],
  art_ring_1: ['ring', { A: M.bronze }], art_ring_2: ['diamond-ring', { A: M.steel, B: M.ice }], art_ring_3: ['big-diamond-ring', { A: M.gold, B: M.ice }],
  art_ring_4: ['fire-ring', { A: M.gold, B: M.red }], art_ring_5: ['power-ring', { A: M.cosmic, B: M.gold, C: M.pink }, { sparkle: '#ff6fc8' }],
  gear_fur: ['fur-shirt', { A: M.straw, B: M.leather }], gear_heat: ['cape', { A: M.ice, B: M.sky }], gear_diving: ['diving-helmet', { A: M.bronze, B: M.ice, C: M.steel }],
  gear_lantern: ['lantern', { A: M.iron, B: M.yellow, C: M.gold }], gear_glider: ['hang-glider', { A: M.sky, B: M.wood }],
  book_knowledge: ['book-pile', { A: M.crimson, B: M.paper, C: M.blue }], map_treasure: ['treasure-map', { A: M.paper, B: M.red }], script_play: ['drama-masks', { A: M.cloth, B: M.red }],
  art_painting: ['wood-frame', { A: M.gold, B: M.sky }], art_statue: ['stone-bust', { A: M.cloth, B: M.stone }],
  fas_novice: ['shirt', { A: M.green, B: M.leather }], fas_knight: ['chest-armor', { A: M.steel, B: M.blue }], fas_desert: ['robe', { A: M.sand, B: M.amber }],
  fas_snow: ['pirate-coat', { A: M.cloth, B: M.blue, C: M.gold }], fas_sky: ['large-dress', { A: M.cloth, B: M.sky }], fas_sea: ['dress', { A: M.teal, B: M.ice }],
  fas_noble: ['ample-dress', { A: M.crimson, B: M.gold }], fas_social: ['bow-tie', { A: M.dark, B: M.gold }],
  tool_lute: ['banjo', { A: M.wood, B: M.amber, C: M.bone }], tool_sketch: ['notebook', { A: M.leather, B: M.paper }], tool_chisel: ['chisel', { A: M.steel, B: M.wood }],
  tool_knife: ['bowie-knife', { A: M.steel, B: M.leather, C: M.bronze }],
  trade_erdeon: ['wooden-crate', { A: M.wood, B: M.iron }], trade_katabra: ['metal-bar', { A: M.steel }], trade_aerion: ['rolled-cloth', { A: M.sky, B: M.gold }],
  trade_thalassia: ['pearl-necklace', { A: M.gold, B: M.cloth, C: M.teal }],
  cert_banker: ['wax-seal', { A: M.red, B: M.gold }], license_trade: ['id-card', { A: M.paper, B: M.blue }], letter_union: ['envelope', { A: M.paper, B: M.red }],
  letter_chief: ['scroll-quill', { A: M.paper, B: M.wood }],
  mat_automaton_scrap: ['gears', { A: M.bronze, B: M.steel }], mat_hide: ['animal-hide', { A: M.wood }], mat_scale: ['dorsal-scales', { A: M.teal, B: M.green }, { shiny: 'A' }],
  mat_leather: ['rolled-cloth', { A: M.leather, B: M.bronze }], mat_plank: ['planks', { A: M.wood }], mat_wool: ['rolled-cloth', { A: M.cloth, B: M.straw }],
  mat_milk: ['jug', { A: M.cloth, B: M.sand }], mat_crop: ['wheat', { A: M.straw }], mat_crop_rare: ['corn', { A: M.yellow, B: M.lime }],
  mat_meteor: ['fragmented-meteor', { A: M.orange, B: M.void }], mat_dream: ['fluffy-cloud', { A: M.pink }], mat_contraband: ['locked-chest', { A: M.darkwood, B: M.iron, C: M.gold }],
  mentor_coin: ['crown-coin', { A: M.gold }], col_memory_crystal: ['crystal-ball', { A: M.pink, B: M.gold }, { sparkle: '#ff6fc8' }],
  oo_ceres_scythe: ['reaper-scythe', { A: M.gold, B: M.green }], oo_goliath_hammer: ['thor-hammer', { A: M.steel, B: M.bronze }], oo_solarium_sundial: ['sundial', { A: M.gold, B: M.orange }],
  oo_wreck_anchor: ['anchor', { A: M.teal }], oo_golden_abacus: ['abacus', { A: M.gold, B: M.wood }], oo_red_hwatu: ['card-random', { A: M.red, B: M.paper }],
  oo_prism_fork: ['prism', { A: M.ice, B: M.pink }], oo_pixel_cutter: ['box-cutter', { A: M.steel, B: M.pink }], oo_aeolus_vane: ['spear-feather', { A: M.mithril, B: M.sky }],
  oo_iris_brush: ['large-paint-brush', { A: M.pink, B: M.wood, C: M.gold }], oo_metatron_quill: ['quill', { A: M.cloth, B: M.gold }], oo_seraphim_baton: ['winged-scepter', { A: M.gold, B: M.cloth, C: M.sky }],
  oo_siren_conch: ['spiral-shell', { A: M.rose, B: M.pink }], oo_morpheus_net: ['dream-catcher', { A: M.purple, B: M.pink }], oo_abyss_gauge: ['speedometer', { A: M.bronze, B: M.teal }],
  oo_atlantis_key: ['skeleton-key', { A: M.gold, B: M.teal }],
};

function recipe(id, def, mons) {
  let r;
  if (def.mob && mons[def.mob]) r = dropRecipe(def, mons[def.mob]);
  else if (ID[id]) r = { icon: ID[id][0], slots: Object.assign({}, ID[id][1]), ...(ID[id][2] || {}) };
  else if (def.node && NODE[def.node]) { const n = NODE[def.node][Math.max(1, Math.min(5, def.grade || 1)) - 1]; r = { icon: n[0], slots: { A: n[1], B: n[1] === M.wood ? M.sand : M.stone, C: M.gold } };
    if (def.node === 'ore') r.slots = { A: M.stone, B: n[1], C: n[1] }; }
  else if (def.wtype && WPN[def.wtype]) { const g = Math.max(1, Math.min(5, def.grade || 1)); r = { icon: WPN[def.wtype][g - 1], slots: tier(g, def.wtype === 'book' ? { A: BOOKCOL[g - 1], B: M.paper } : def.wtype === 'staff' || def.wtype === 'bow' ? { A: [M.wood, M.darkwood, M.cloth, M.crimson, M.void][g - 1], B: tier(g).A } : null) }; }
  else r = { icon: 'swap-bag', slots: { A: M.leather, B: M.gold } };
  if (def.wtype || def.cat === 'art' || def.cat === 'oo') r.shiny = r.shiny || 'ABC';
  if ((def.grade || 0) >= 5 && !r.sparkle && def.cat !== 'mat') r.sparkle = '#ff6fc8';
  if (def.cat === 'oo') r.sparkle = '#ffd36b';
  return r;
}

// The atlas uses well under 256 colours, so an 8-bit indexed PNG is about a third of the browser's RGBA PNG.
function png8(w, h, px) {
  const pal = new Map(), raw = Buffer.alloc((w + 1) * h); // each row: filter byte 0, then one palette index per pixel
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4, k = px[o + 3] ? (px[o] << 24 | px[o + 1] << 16 | px[o + 2] << 8 | px[o + 3]) >>> 0 : 0;
    if (!pal.has(k)) pal.set(k, pal.size); raw[y * (w + 1) + 1 + x] = pal.get(k);
  }
  if (pal.size > 256) throw new Error('atlas has ' + pal.size + ' colours, more than a PNG palette holds');
  const keys = [...pal.keys()], chunk = (t, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(t, 4, 'latin1'); d.copy(b, 8);
    b.writeUInt32BE(zlib.crc32(b.subarray(4, 8 + d.length)), 8 + d.length); return b; };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 3; // 8 bits, palette colour
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('PLTE', Buffer.from(keys.flatMap(k => [k >>> 24, k >>> 16 & 255, k >>> 8 & 255]))),
    chunk('tRNS', Buffer.from(keys.map(k => k & 255))), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// ---- page side ----
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => { const f = path.join(GAME, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(GAME)) { s.writeHead(403); s.end(); return; }
  fs.readFile(f, (e, d) => { if (e) { s.writeHead(404); s.end(); return; } s.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); s.end(d); }); });
(async () => {
  const icons = JSON.parse(fs.readFileSync(SRC, 'utf8')).icons;
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch(), p = await b.newPage();
  await p.goto('http://127.0.0.1:' + srv.address().port + '/index.html'); await p.waitForFunction(() => window.O && O.creature && O.monsters && O.content);
  await p.addScriptTag({ path: path.join(__dirname, 'item_icons_shade.js') });
  const { items, mons } = await p.evaluate(() => {
    const mons = {}; O.DATA.world.monsters.forEach(m => { const sp = O.creature.spec(O.monsters.classify(m.name)); mons[m.id] = { id: m.id, name: m.name, el: sp.el, col: sp.col, acc: sp.acc, eye: sp.eye }; });
    const items = {}; Object.keys(O.content.items).forEach(id => { const d = O.content.items[id]; items[id] = { name: d.name, cat: d.cat, grade: d.grade, node: d.node, wtype: d.wtype, mob: d.mob, rare: d.rare }; });
    return { items, mons };
  });
  const ids = Object.keys(items).sort(), recs = {};
  ids.forEach(id => { recs[id] = recipe(id, items[id], mons); });
  const need = {}; Object.values(recs).forEach(r => { if (!icons[r.icon]) throw new Error('no icon ' + r.icon); need[r.icon] = [...icons[r.icon].body.matchAll(/ d="([^"]+)"/g)].map(m => m[1]); });
  const parts = opt('--parts');
  const res = await p.evaluate(({ ids, recs, need, SLOTS, parts }) => {
    const IS = ICONSHADE, N = IS.N, S = IS.S, A = {};
    const big = document.createElement('canvas'); big.width = big.height = 512; const bx = big.getContext('2d', { willReadFrequently: true });
    const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d', { willReadFrequently: true });
    function raster(d) { // fit the silhouette's box into the middle 22/24 of the cell, 8x supersampled
      bx.clearRect(0, 0, 512, 512); bx.fillStyle = '#fff'; d.forEach(q => bx.fill(new Path2D(q)));
      const P = bx.getImageData(0, 0, 512, 512).data; let x0 = 512, y0 = 512, x1 = -1, y1 = -1;
      for (let y = 0; y < 512; y++) for (let i = 0; i < 512; i++) if (P[(y * 512 + i) * 4 + 3] > 127) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      const bw = x1 - x0 + 1, bh = y1 - y0 + 1, s = S * 22 / 24 / Math.max(bw, bh);
      x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, S, S); x.setTransform(s, 0, 0, s, (S - bw * s) / 2 - x0 * s, (S - bh * s) / 2 - y0 * s); x.fillStyle = '#fff'; d.forEach(q => x.fill(new Path2D(q)));
      const D = x.getImageData(0, 0, S, S).data, a = new Uint8Array(S * S); for (let i = 0; i < S * S; i++) a[i] = D[i * 4 + 3]; return a;
    }
    const OPT = { 'ring': { open: 1 }, 'diamond-ring': { open: 1 }, 'big-diamond-ring': { open: 1 }, 'fire-ring': { open: 1 }, 'power-ring': { open: 1 }, 'pocket-bow': { open: 1 }, 'bow-arrow': { open: 1 },
      'crossbow': { open: 1 }, 'lightning-bow': { open: 1 }, 'heart-necklace': { open: 1 }, 'gem-necklace': { open: 1 }, 'pearl-necklace': { open: 1 }, 'intricate-necklace': { open: 1 }, 'gem-pendant': { open: 1 },
      'anchor': { open: 1 }, 'skeleton-key': { open: 1 }, 'crown-coin': {}, 'speedometer': { open: 1 }, 'dream-catcher': { open: 1 }, 'wood-frame': {}, 'abacus': { thin: 3 } };
    if (parts) return parts.split(',').map(n => { const An = IS.analyze(raster(need[n] || []), OPT[n] || {});
      return n + ': ' + An.parts.map((P, i) => P.kind === 'body' ? 'r' + P.rank + '(' + P.src[0] + ' a' + Math.round(P.area / 64) + ' @' + P.cx.toFixed(0) + ',' + P.cy.toFixed(0) + ')' : '').filter(Boolean).sort().join(' '); });
    Object.keys(need).forEach(n => { A[n] = IS.analyze(raster(need[n]), OPT[n] || {}); });
    const cols = 32, atlas = document.createElement('canvas'); atlas.width = cols * N; atlas.height = Math.ceil(ids.length / cols) * N;
    const ax = atlas.getContext('2d'), at = {};
    function ramp(v) { return typeof v === 'string' ? IS.rampFrom(v.slice(1)) : v; }
    ids.forEach((id, k) => {
      const r = recs[id], An = A[r.icon], order = SLOTS[r.icon] || 'ABCDEFG', mats = [], shiny = {};
      An.parts.forEach(P => { if (P.kind !== 'body') return; const L = order[Math.min(P.rank, order.length - 1)], m = r.slots[L] || r.slots[{ D: 'C', C: 'B', B: 'A' }[L]] || r.slots.B || r.slots.A;
        mats[P.rank] = ramp(m); if (r.shiny && r.shiny.indexOf(L) >= 0) shiny[P.rank] = true; });
      IS.render(An, { mats: mats.length ? mats : [ramp(r.slots.A)], shiny, pattern: r.pattern, sparkle: r.sparkle, outline: r.outline }, ax, (k % cols) * N, Math.floor(k / cols) * N);
      at[id] = k;
    });
    window.__atlas = atlas; return { px: Array.from(ax.getImageData(0, 0, atlas.width, atlas.height).data), w: atlas.width, h: atlas.height, at, cols };
  }, { ids, recs, need, SLOTS, parts });
  if (parts) { res.forEach(l => console.log(l)); await b.close(); srv.close(); return; }
  res.src = 'data:image/png;base64,' + png8(res.w, res.h, res.px).toString('base64'); delete res.px;
  const bad = await p.evaluate(src => new Promise(done => { const im = new Image(); im.onload = () => { // the indexed PNG must decode to the same pixels
    const a = window.__atlas, c = document.createElement('canvas'); c.width = a.width; c.height = a.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
    const P = g.getImageData(0, 0, c.width, c.height).data, Q = a.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0;
    for (let i = 0; i < P.length; i += 4) if (Q[i + 3] ? P[i] !== Q[i] || P[i + 1] !== Q[i + 1] || P[i + 2] !== Q[i + 2] || P[i + 3] !== Q[i + 3] : P[i + 3]) n++; done(n); }; im.src = src; }), res.src);
  if (bad) throw new Error('indexed PNG differs from the atlas at ' + bad + ' pixels');
  const js = '// generated by tools/build_item_icons.js from game-icons.net silhouettes (CC BY 3.0, by Lorc, Delapouite and contributors); do not edit\n'
    + 'var O = globalThis.O || (globalThis.O = {});\nO.ITEMART = { n: 24, cols: ' + res.cols + ', at: ' + JSON.stringify(res.at) + ',\n  src: \'' + res.src + '\' };\n';
  fs.writeFileSync(OUT, js); console.log(OUT, (js.length / 1024).toFixed(0) + ' KB,', ids.length, 'items,', Object.keys(need).length, 'icons');
  const sheet = opt('--sheet');
  if (sheet) { // a labelled 3x preview, every item with its id
    const url = await p.evaluate(({ src, at, cols, items }) => new Promise(done => { const im = new Image(); im.onload = () => {
      const ids = Object.keys(at), Z = 3, cw = 24 * Z + 6, ch = 24 * Z + 14, cc = 20, cv = document.createElement('canvas'); cv.width = cc * cw; cv.height = Math.ceil(ids.length / cc) * ch;
      const g = cv.getContext('2d'); g.fillStyle = '#2a2433'; g.fillRect(0, 0, cv.width, cv.height); g.imageSmoothingEnabled = false;
      ids.forEach((id, i) => { const k = at[id], X = (i % cc) * cw + 3, Y = Math.floor(i / cc) * ch + 2; g.fillStyle = i % 2 ? '#3a3346' : '#463e55'; g.fillRect(X - 2, Y - 1, 24 * Z + 4, 24 * Z + 2);
        g.drawImage(im, (k % cols) * 24, Math.floor(k / cols) * 24, 24, 24, X, Y, 24 * Z, 24 * Z); g.fillStyle = '#ddd'; g.font = '9px sans-serif'; g.fillText(items[id].name.slice(0, 8), X - 2, Y + 24 * Z + 10); });
      done(cv.toDataURL()); }; im.src = src; }), { src: res.src, at: res.at, cols: res.cols, items });
    fs.writeFileSync(sheet, Buffer.from(url.split(',')[1], 'base64')); console.log(sheet);
  }
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
