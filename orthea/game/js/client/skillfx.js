// Skill VFX in pixel art: charge-ups, crescent slashes, element blasts, projectiles and living zones, drawn pixel by pixel into
// a 720x405 buffer (crisp edges, Bayer-dithered alpha) in two passes. back() is the ground layer (far halves of circles and
// rings, scorch, cracks, smoke, rocks) drawn before the light map, so it is lit with the world; front() is the emissive layer
// (slashes, flames, bolts, beams, orbs, sparks) drawn after it, so it stays bright at night and feeds the bloom.
// Every job signs its skills: an accent colour and a motif per combat line or special job, one of 16 closing shapes per
// skill (a job's three differ), and for an ultimate the family crest over the caster and (own) a name band.
// Own code; the look follows the structure of the Sprite Fusion pixel-art VFX recipes (MIT, Hugo Duprez): colour ramps from a
// white cutting edge to a dark back, outExpo heads with smoothstep tails, stacked flash / ring / flame / smoke / spark layers.
var O = globalThis.O || (globalThis.O = {});

O.skillfx = (function () {
  var R = null, S = null, PX = 24, W = 720, H = 405, cv = null, cg = null, img = null, B = null, off = false, low = false;
  var bx0 = 1e9, by0 = 1e9, bx1 = -1, by1 = -1, AL = 1, SA = 1, CH = 0, CY = 0, HD = 0, now = 0, ST = null, POS = {};
  var E = [], P = [], GL = [], LI = [], INFO = {}, JF = {}, REP = {}, PEND = {}, byId = null, DIM = { a: 0, n: 0, x: 360, y: 200 };
  var BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(function (v) { return (v + 0.5) / 16; });

  // ---------------- colour ramps: white edge (0) to dark back (last) ----------------
  var RH = {
    steel: ['#ffffff', '#eaf3ff', '#bdd3f2', '#86b4ea', '#5683cf', '#3a569f', '#232f62'],
    ki: ['#ffffff', '#fff6de', '#ffdca0', '#ffb35c', '#f0812e', '#b5511c', '#5e2810'],
    shadow: ['#ffffff', '#efe6ff', '#c8b6ee', '#9a84d6', '#6e56b4', '#46327e', '#221641'],
    jade: ['#ffffff', '#eafff4', '#b6f2d2', '#74d8ac', '#40ac84', '#2a7a5e', '#173f34'],
    arcane: ['#ffffff', '#eeeeff', '#c4c8ff', '#9198ff', '#6a64ec', '#4636b4', '#22186a'],
    fire: ['#ffffff', '#fff3b0', '#ffd65a', '#ff9a2e', '#f0561c', '#b02a16', '#5a1210'],
    ice: ['#ffffff', '#e8fcff', '#aef0ff', '#6cd2f8', '#3c9ce0', '#2a62aa', '#1a3470'],
    bolt: ['#ffffff', '#fffde2', '#fff27a', '#ffd23c', '#a88cff', '#6448d8', '#2c1e72'],
    holy: ['#ffffff', '#fffbe8', '#fff0aa', '#ffd86a', '#f2b03e', '#b87a26', '#5e3c14'],
    dark: ['#f6eeff', '#dcb8ff', '#ac7cff', '#7c4aea', '#5628b2', '#34167c', '#180a3c'],
    poison: ['#f8ffe2', '#dcff8e', '#acf052', '#70c83a', '#42992e', '#28661f', '#143614'],
    wind: ['#ffffff', '#f0fffb', '#cafff0', '#90efdc', '#5ec8b6', '#3a9286', '#22564f'],
    earth: ['#fff6e0', '#f2d8a6', '#d4ac6c', '#aa7e46', '#7e5832', '#583c24', '#2e2016'],
    void: ['#fff2ff', '#ffbcf8', '#ff70f0', '#d644e2', '#8e26ba', '#50157a', '#1e0838'],
    water: ['#ffffff', '#e2f8ff', '#a0deff', '#5cb6fa', '#2e88e2', '#1e5aaa', '#12326a'],
    blood: ['#fff2f2', '#ffb4b4', '#ff6464', '#e43636', '#aa1e2a', '#6c1022', '#360812'],
    nature: ['#fbffe8', '#dcffa6', '#ade96c', '#7cca52', '#4e9c3a', '#2e6c2a', '#183f1a'],
    flame: ['#ffffff', '#fff7c8', '#ffe27a', '#ffbe3c', '#ff8a26', '#f0561c', '#c0321a', '#7a1c14', '#421410'],
    smoke: ['#bdb4b8', '#958c94', '#6e6674', '#4c4658', '#2e2a3a'],
    hot: ['#ffffff', '#fff6b4', '#ffe274', '#ff9c36', '#ee5c22'],
    mon: ['#ffffff', '#ffd0d0', '#ff7a7a', '#e23a4a', '#a01c3a', '#5a0c26', '#2a0614'],
    gold: ['#ffffff', '#fff6c8', '#ffe070', '#f0b030', '#c07a18', '#7a4a10', '#3a2208'],
    wood: ['#f4e2bc', '#d8b884', '#a8804c', '#6e4e2c'],
    stone: ['#f2e8d8', '#cfc0a6', '#a8977c', '#827260', '#5e5244', '#3c342c', '#211c18'],
    crystal: ['#ffffff', '#fdeaff', '#f0c0ff', '#d68cff', '#a054d8', '#6a2c9a', '#34124e'],
    // job accents (see SIG)
    sakura: ['#ffffff', '#fff0f6', '#ffcce0', '#ff9cc4', '#ec6aa0', '#aa3c74', '#561c40'],
    amber: ['#ffffff', '#fff4d4', '#ffd88e', '#f8aa48', '#d47a24', '#8c4a14', '#44220a'],
    teal: ['#ffffff', '#e2fffb', '#a2f2ea', '#58d6cc', '#26a4a4', '#186a72', '#0c363e'],
    bone: ['#ffffff', '#f8f4e8', '#e2dac2', '#bfb092', '#8c7e66', '#5a4e42', '#2a2420'],
    brass: ['#ffffff', '#fff2d2', '#f4d28e', '#d4a452', '#a47230', '#68461e', '#32200c'],
    ruby: ['#ffffff', '#ffe4ec', '#ffa2bc', '#f65a84', '#c82a58', '#80143a', '#3e081c'],
    emerald: ['#ffffff', '#e2ffea', '#9aeeb4', '#46cc7c', '#1c9a56', '#0e6236', '#06301a'],
    ink: ['#fffdf2', '#f4ecd4', '#dacca4', '#ac9c7c', '#6e6254', '#3c3442', '#1a1422'],
    star: ['#ffffff', '#fffbe2', '#ffe9a0', '#c6c2ff', '#8a82f2', '#4a42b2', '#1e1a5c'],
    heart: ['#ffffff', '#ffecf0', '#ffc0ce', '#ff88a4', '#f2547c', '#b02a56', '#5a122e'],
    sky: ['#ffffff', '#ecf8ff', '#c0e4ff', '#84caff', '#48a4f0', '#2870c0', '#143a70'],
    glitch: ['#ffffff', '#dcffff', '#7af4ff', '#ff5cf2', '#b42cd8', '#3c1a7c', '#120a30']
  };
  function C(h) { var v = parseInt(h.slice(1), 16); return (255 << 24) | ((v & 255) << 16) | (v & 0xff00) | ((v >> 16) & 255); } // ABGR, little-endian
  var RU = {}, k0; for (k0 in RH) RU[k0] = RH[k0].map(C);
  var INK = C('#140c1c');
  // parsed element -> look; then the skill's own words (name first); then the job family
  var ELK = { '화염': 'fire', '빙결': 'ice', '번개': 'bolt', '뇌전': 'bolt', '신성': 'holy', '빛': 'holy', '암흑': 'dark', '독': 'poison', '바람': 'wind', '대지': 'earth', '공허': 'void', '물': 'water', '마력': 'arcane' };
  var TXT = [[/화염|불꽃|불길|화상|용암|태양|작열|폭염|불덩이|화구|업화|발화/, 'fire'], [/빙결|얼음|서리|냉기|혹한|눈보라|빙하|동결|빙창/, 'ice'], [/번개|전격|감전|뇌전|낙뢰|뇌격|전류|벼락/, 'bolt'],
    [/신성|성스|축복|심판|성광|빛의|성역|천상|광휘|성검/, 'holy'], [/암흑|어둠|저주|그림자|흑마|망령|사령|흑염/, 'dark'], [/맹독|독침|독성|부식|산성|독을|독무|역병|독안개/, 'poison'],
    [/바람|폭풍|돌풍|기류|회오리|질풍|선풍|태풍/, 'wind'], [/대지|바위|지진|암석|흙|지면을|땅을|낙석|암벽/, 'earth'], [/공허|차원|시공|균열|허공|심연/, 'void'],
    [/해류|파도|수압|조류|물줄기|물보라|물결|해일|수류|물방울/, 'water'], [/출혈|피의|혈|선혈|피를/, 'blood'], [/자연|덩굴|숲|꽃|나무|가시|새싹|뿌리|잎/, 'nature'], [/마력|비전|마나|룬|주문/, 'arcane']];
  var FAM = { knight: 'steel', swordsman: 'steel', lancer: 'steel', tactician: 'steel', warrior: 'ki', martial: 'ki', rogue: 'shadow', archer: 'jade', huntsman: 'jade', mage: 'arcane',
    summoner: 'arcane', academic: 'arcane', cleric: 'holy', unique: 'void', farm: 'nature', craft: 'ki', econ: 'gold', art: 'void', social: 'wind' };
  // slash presets (facing right, y down): tail angle, head angle, squash, tilt, radius scale, band scale, sweep s, trail s
  var PRE = { power: [-2.4, 0.95, 0.62, -0.35, 1, 0.42, 0.06, 0.24], sweep: [-2.7, 0.45, 0.34, -0.08, 1.35, 0.3, 0.07, 0.26], uppercut: [1.3, -1.9, 0.9, 0.25, 1, 0.4, 0.06, 0.24],
    leap: [-1.9, 1.25, 0.95, 0, 1.05, 0.46, 0.07, 0.24], flurry: [-2.2, 0.6, 0.55, 0, 0.75, 0.36, 0.045, 0.16] };
  var RUNE = [0x5ea4, 0x2bed, 0x7497, 0x5be1, 0x6b56, 0x3893, 0x7a5c, 0x4f92], NOTE = [0x6, 0x5, 0x4, 0x4, 0xc, 0xc]; // 3x5 glyph bits; a 4x6 quaver

  // ---------------- job signatures ----------------
  // each combat line (the tier-2 job heading it, or the base job) and each special job: 'accent-ramp motif'
  var SIG = {
    squire: 'gold sd', guardian: 'brass sd', holy_knight: 'holy fe', vanguard: 'blood bl',
    warrior: 'amber em', berserker: 'blood em', gladiator: 'gold st', slayer: 'dark ro',
    lanceman: 'sky ln', pikeman: 'brass bl', lancer: 'bolt ln', dragoon: 'sky fe',
    archer: 'jade fe', hunter: 'amber pw', ranger: 'nature lf', sharpshooter: 'sky tg',
    rogue: 'shadow xc', assassin: 'blood xc', thief: 'gold co', shadow_blade: 'void mn',
    mage: 'arcane ru', wizard: 'star st', warlock: 'poison sk', sage: 'teal ck',
    summoner: 'teal mo', elemental_summoner: 'wind wi', necromancer: 'bone sk', beast_tamer: 'amber cl',
    cleric: 'holy cr', priest: 'gold fe', paladin: 'sky cr', exorcist: 'fire pg',
    fighter: 'ki kr', monk: 'gold kr', grappler: 'stone ro', striker: 'fire em',
    tracker: 'amber lf', monster_slayer: 'blood cl', survivalist: 'nature lf', bounty_hunter: 'gold tg',
    swordsman: 'sky bl', blade_master: 'sakura pe', duelist: 'ruby xc', spellblade: 'void ru',
    strategist: 'brass tk', commander: 'gold tk', engineer: 'brass ge', inspector: 'teal tg',
    farmer: 'gold wh', shepherd: 'nature lf', gardener: 'sakura fw', forester: 'emerald lf', eco_lord: 'sakura fw',
    blacksmith: 'fire ge', armorer: 'steel sd', alchemist: 'poison bu', jeweler: 'ruby gm', tanner: 'amber lf', woodworker: 'earth lf', chef: 'fire bu',
    toysmith: 'heart cf', master_architect: 'brass tk', legendary_craftsman: 'gold ge',
    banker: 'gold co', trader: 'amber co', auctioneer: 'ruby gm', financier: 'emerald co', broker: 'teal co', appraiser: 'sky gm', sharpener: 'steel bl',
    muskrat: 'shadow co', hotelier: 'heart st', tycoon: 'gold gm',
    scholar: 'ink pg', archivist: 'ink pg', runic_decipherer: 'arcane ru', astronomer: 'star st', geographer: 'earth ro', cartographer: 'amber pg',
    lore_logician: 'teal ru', fossil_researcher: 'bone ro', linguist: 'sky ru', sage_of_orthea: 'star ru',
    bard: 'sakura no', painter: 'prism dr', sculptor: 'stone ro', dancer: 'heart pe', jongleur: 'gold cf', playwright: 'ink pg', artisan: 'brass gm',
    music_master: 'star no', fashion_designer: 'sakura cf', master_prima_donna: 'sakura no',
    administrator: 'sky pg', constable: 'steel st', nurse: 'heart cr', firefighter: 'water dr', postman: 'amber pg', cleaner: 'sky bu', librarian: 'ink pg',
    guide: 'nature st', counselor: 'heart ht', mayor: 'gold cf',
    mimic: 'gold pr', dreamwalker: 'sakura st', glitch_artist: 'glitch gl', shadow_puppeteer: 'shadow mn', gambler: 'ruby cd', memory_eater: 'void pg',
    echo_locator: 'teal kr', soul_bounder: 'bone wi', nomad_archive: 'amber pg', chaos_waker: 'void gl', dragon_tamer: 'sky fe'
  };
  // closing shapes per family; a job's three skills take three in a row from a point its id picks, so jobs and lines differ
  var FIN = { knight: 'cross wave halo sigil shards', warrior: 'wave claw comet pulse xcut', lancer: 'comet fan cross spiral wave', archer: 'rain fan target shards spiral',
    rogue: 'xcut spiral shards gate claw', mage: 'sigil spiral comet shards cross', summoner: 'gate sigil spiral halo pulse', cleric: 'halo cross rain sigil petals',
    martial: 'pulse wave fan cross comet', huntsman: 'claw target rain xcut fan', swordsman: 'xcut cross petals rain shards', tactician: 'target rain sigil fan gate',
    farm: 'petals rain spiral halo', craft: 'pulse shards fan sigil', econ: 'rain shards cross spiral', academic: 'glyphs sigil target spiral',
    art: 'petals spiral fan rain pulse', social: 'halo pulse fan rain petals', unique: 'shards gate spiral xcut glyphs' };
  var SUPF = /^(halo|sigil|petals|pulse|spiral|gate|glyphs|rain|cross)$/, SUPL = 'halo sigil petals pulse spiral gate glyphs rain cross'.split(' '), PRI = ['fire', 'holy', 'nature', 'water', 'void', 'sakura'];
  var RAIN = { archer: 'arrow', huntsman: 'arrow', tactician: 'arrow', swordsman: 'blade', knight: 'blade', lancer: 'blade', warrior: 'blade', cleric: 'lance', mage: 'lance', academic: 'lance', summoner: 'lance', martial: 'lance' };
  var WORK = /^(till|harvest|sow|carry|hammer|repair|inspect|stir|map|trade|write|orate|survey|dig|sculpt|play|tend|rescue|guide|fish|paint|dance)$/;
  // how a motif moves: f flutters down, g falls and bounces, r rises, s sprays out and stops; MOS: particle size
  var MOK = { fe: 'f', pe: 'f', pg: 'f', cd: 'f', lf: 'f', fw: 'f', cf: 'f', wh: 'g', co: 'g', gm: 'g', ge: 'g', ro: 'g', dr: 'g', sd: 'g', sk: 'r', wi: 'r', ht: 'r', no: 'r', ru: 'r', em: 'r', bu: 'r', cr: 'r' },
    MOP = { f: { g: 2.5, dg: 2.5 }, g: { g: 16, b: 0.4 }, r: { g: -2.5, dg: 2 }, s: { dg: 4 } }, MOS = { st: 3, kr: 2, bu: 2, ln: 3, mo: 2, wi: 2, cr: 2 };
  // motif sprites at 1x: a digit is a step on the accent ramp (darker with age), x ink, w white, y/Y gold, g/G leaf green
  var SPR = {
    fe: ['...01', '..012', '.0123', '.123.', '123..', '.x...', 'x....'], sd: ['11111', '13031', '10001', '13031', '.131.', '..1..'],
    xc: ['0...2', '.0.2.', '..0..', '.2.0.', '2...0'], mn: ['.012.', '012..', '01...', '01...', '012..', '.012.'], ck: ['.111.', '14041', '14001', '14441', '.111.'],
    sk: ['.001.', '00011', '0x1x1', '11111', '.1x1.'], pw: ['.1.1.', '1...1', '.111.', '11111', '.111.'], cl: ['0.0.0.', '0.0.0.', '.1.1.1', '.1.1.1', '.2.2.2'],
    tg: ['..202..', '.2...2.', '2.....2', '0..0..0', '2.....2', '.2...2.', '..202..'], pe: ['01.', '122', '.2.'], pg: ['0001', '0221', '0001', '0221', '1111'],
    tk: ['0001', '0112', '0112', '1222'], ge: ['1.1.1', '.222.', '12.21', '.222.', '1.1.1'], gm: ['.012.', '01123', '.123.', '..3..'], wh: ['.0.', '121', '.1.', '121', '.2.', '.3.'],
    fw: ['.1.1.', '11211', '.2y2.', '11211', '.1.1.'], ht: ['11.11', '10111', '11112', '.112.', '..2..'], cd: ['00001', '00301', '03331', '00301', '00001', '11111'],
    fi: ['1..222.', '.1122x2', '1..222.'],
    // family crests for an ultimate (drawn with an ink outline)
    '@knight': ['222202222', '222202222', '000000000', '222202222', '333303333', '.3330333.', '..33033..', '...303...', '....3....'],
    '@warrior': ['0...4...0', '01.444.10', '011444110', '012444210', '01.444.10', '0...4...0', '....4....', '....4....', '...444...'],
    '@lancer': ['....0....', '...010...', '..01210..', '..01210..', '...121...', '..yy4yy..', '....4....', '....4....', '....4....'],
    '@archer': ['...3.....', '..31.....', '.3.1.....', '3.21...1.', '322122200', '3.21...1.', '.3.1.....', '..31.....', '...3.....'],
    '@rogue': ['......0..', '..00.101.', '.01..101.', '01...101.', '01...101.', '01..33333', '.01...4..', '..00..4..', '......3..'],
    '@mage': ['......1..', '.....12..', '....122..', '....123..', '...1223..', '...1233..', '..yyyyyy.', '011223334'],
    '@summoner': ['...111...', '.1100011.', '1002y2001', '102yxy201', '1002y2001', '.1100011.', '...111...'],
    '@cleric': ['.y.102.y.', '...102...', '111101111', '000000000', '222202222', '...102...', '...102...', '...102...', '...102...'],
    '@martial': ['....3....', '...333...', '...323...', '..32123..', '.3211123.', '.3210123.', '.3210123.', '..32123..', '...333...'],
    '@huntsman': ['0..0..0..', '0..0..0..', '.0..0..0.', '.0..0..0.', '.1..1..1.', '..1..1..1', '..1..1..1', '..2..2..2'],
    '@swordsman': ['....0....', '...102...', '...102...', '...102...', '...102...', '.yyyyyyy.', '....4....', '....4....', '...yyy...'],
    '@tactician': ['.11.1.11.', '.1111111.', '..12221..', '..12221..', '..12221..', '..12221..', '.1122211.', '122233321'],
    '@farm': ['.gg...gg.', 'ggGg.gGgg', '.gGGgGGg.', '....G....', '....G....', '..YYYYY..'],
    '@craft': ['...1.1...', '.1111111.', '..12221..', '1122.2211', '.12...21.', '1122.2211', '..12221..', '.1111111.', '...1.1...'],
    '@econ': ['..01112..', '.0011222.', '001122233', '.1122233.', '..12233..', '...223...', '....3....'],
    '@academic': ['11.....11', '0011.1100', '0222x2220', '0000x0000', '0222x2220', '0000x0000', '1111x1111'],
    '@art': ['..111111.', '..1....1.', '..1....1.', '..1....1.', '001..001.', '011..011.'],
    '@social': ['.11...11.', '1011.1112', '111111112', '111111122', '.1111122.', '..11122..', '...122...', '....2....'],
    '@unique': ['....0....', '.0..1..0.', '..1.1.1..', '...121...', '011202110', '...121...', '..1.1.1..', '.0..1..0.', '....0....']
  }, SPP = {}, FIXC = null;

  // ---------------- small helpers ----------------
  function oExpo(t) { return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t); }
  function oCub(t) { t = Math.min(1, Math.max(0, t)); return 1 - (1 - t) * (1 - t) * (1 - t); }
  function oBack(t) { t = Math.min(1, Math.max(0, t)) - 1; return 1 + 2.7 * t * t * t + 1.7 * t * t; }
  function smooth(t) { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function rng(seed) { var s = (seed >>> 0) || 1; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function X(x) { return Math.round(x * PX - R.cam.x); }
  function Y(y) { return Math.round(y * PX - R.cam.y); }
  function gnd(x, y) { var g = R.ground ? R.ground(x, y - 0.3) : y; return g == null || !isFinite(g) || g > y + 3 || g < y - 3 ? y : g; }
  function wrap(a) { return a - 6.2832 * Math.floor((a + 3.1416) / 6.2832); }

  // ---------------- pixel buffer ----------------
  function init() {
    if (B) return true;
    R = O.render; S = O.sprites; PX = R.PX; W = R.VW; H = R.VH;
    cv = document.createElement('canvas'); cv.width = W; cv.height = H; cg = cv.getContext('2d');
    img = cg.createImageData(W, H); B = new Uint32Array(img.data.buffer);
    return true;
  }
  var QN = 2048, QS = new Float64Array(QN + 1), qi; for (qi = 0; qi <= QN; qi++) QS[qi] = Math.sin(qi / QN * Math.PI / 2); // a quarter turn of the sine; read backwards, the cosine
  function dirty(a, b, c, d) { if (a < bx0) bx0 = a; if (b < by0) by0 = b; if (c > bx1) bx1 = c; if (d > by1) by1 = d; }
  // one pixel; alpha below 1 becomes an ordered-dither pattern; CH keeps only the far (-1) or near (1) half around CY;
  // HD (thin lines, rings, stars): own alpha is a hard cut instead, as a dithered 1 px line reads as dotted noise
  function pp(x, y, c, a) {
    if (x < 0 || y < 0 || x >= W || y >= H || (CH && (y < CY ? -1 : 1) !== CH)) return;
    if (HD) { if (a < 0.4) return; a = AL; } else a *= AL;
    if (a < 1 && BAY[((y & 3) << 2) | (x & 3)] > a) return;
    B[y * W + x] = c;
  }
  function row(x0, x1, y, c, a) { // the pixels x0..x1 of one row, as pp would set them one by one
    if (y < 0 || y >= H || (CH && (y < CY ? -1 : 1) !== CH)) return;
    if (HD) { if (a < 0.4) return; a = AL; } else a *= AL;
    if (x0 < 0) x0 = 0; if (x1 >= W) x1 = W - 1;
    var o = y * W, b = (y & 3) << 2, x;
    if (a >= 1) for (x = x0; x <= x1; x++) B[o + x] = c;
    else for (x = x0; x <= x1; x++) if (BAY[b | (x & 3)] <= a) B[o + x] = c;
  }
  function flush(cx) {
    var ax = Math.max(0, Math.floor(bx0)), ay = Math.max(0, Math.floor(by0)), bx = Math.min(W - 1, Math.ceil(bx1)), by = Math.min(H - 1, Math.ceil(by1));
    if (bx >= ax && by >= ay) {
      var w = bx - ax + 1, h = by - ay + 1;
      cg.putImageData(img, 0, 0, ax, ay, w, h); cx.drawImage(cv, ax, ay, w, h, ax, ay, w, h);
      for (var y = ay; y <= by; y++) B.fill(0, y * W + ax, y * W + bx + 1);
    }
    bx0 = by0 = 1e9; bx1 = by1 = -1;
  }
  var GR = [6, 10, 16, 24, 36, 54, 80], LR = [48, 72, 100, 140, 190]; // cached glow / light sizes (S.glow caches per colour + radius)
  function q(r, list) { for (var i = 0; i < list.length - 1; i++) if (r <= list[i]) return list[i]; return list[list.length - 1]; }
  function glow(c, r, x, y, a) { if (a > 0.06 && (!low || r > 12)) GL.push(c, q(r, GR), x, y, Math.min(0.6, a * AL * 0.5)); } // soft: stacked glows + bloom wash out to white
  function lit(c, r, x, y, k) { if (k > 0.03) LI.push(c, q(r, LR), x, y, Math.min(1, k * AL)); }
  function flushGlow(cx) {
    cx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < GL.length; i += 5) { var r = GL[i + 1]; cx.globalAlpha = GL[i + 4]; cx.drawImage(S.glow(GL[i], r), Math.round(GL[i + 2] - r), Math.round(GL[i + 3] - r)); }
    cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over'; GL.length = 0;
  }

  // ---------------- primitives (screen px) ----------------
  function blk(x, y, s, c, a) { x = Math.round(x - (s - 1) / 2); y = Math.round(y - (s - 1) / 2); dirty(x, y, x + s, y + s); for (var j = 0, w = Math.ceil(s) - 1; j < s; j++) row(x, x + w, y + j, c, a); }
  function disc(x, y, r, c, a) {
    x = Math.round(x); y = Math.round(y);
    if (r < 0.75) { dirty(x, y, x, y); pp(x, y, c, a); return; }
    var ri = Math.ceil(r), rr = r * r + r * 0.6; dirty(x - ri, y - ri, x + ri, y + ri);
    for (var j = -ri; j <= ri; j++) { var i = rr - j * j; if (i >= 0) { i = Math.min(ri, Math.floor(Math.sqrt(i))); row(x - i, x + i, y + j, c, a); } }
  }
  function ell(x, y, rx, ry, c, a) { // filled ellipse
    x = Math.round(x); y = Math.round(y); ry = Math.max(1, ry); var iy = Math.ceil(ry); dirty(x - rx - 1, y - iy, x + rx + 1, y + iy);
    for (var j = -iy; j <= iy; j++) { var wi = Math.round(rx * Math.sqrt(Math.max(0, 1 - j * j / (ry * ry)))); row(x - wi, x + wi, y + j, c, a); }
  }
  function ring(x, y, rx, ry, th, c, a) { // ellipse outline, th px thick (radially)
    if (rx < 0.75 || a < 0.4) return; x = Math.round(x); y = Math.round(y); // thin: its own alpha is a hard cut, as in pp
    var n = Math.ceil(rx * 1.6) + 2, t = Math.max(1, Math.round(th)), kk = ry / rx, y0 = CH > 0 ? Math.max(0, CY) : 0, y1 = CH < 0 ? Math.min(H, CY) : H, b = B, w = W, al = AL, s, i, j, k, u, v, pu, pv, px, py;
    dirty(x - rx - 1, y - ry - 1, x + rx + 1, y + ry + 1);
    for (s = 0; s < t; s++) {
      var r0 = rx - s, r1 = r0 * kk; if (r0 < 0.5) break; pu = -1;
      for (i = 0; i <= n; i++) { // a quarter of it, and its three mirror images
        j = (i * QN / n + 0.5) | 0; u = (QS[QN - j] * r0 + 0.5) | 0; v = (QS[j] * r1 + 0.5) | 0; if (u === pu && v === pv) continue; pu = u; pv = v;
        for (k = -1; k < 2; k += 2) {
          py = y + k * v; if (py < y0 || py >= y1) continue;
          px = x - u; if (px >= 0 && px < w && (al >= 1 || BAY[((py & 3) << 2) | (px & 3)] <= al)) b[py * w + px] = c;
          px = x + u; if (px >= 0 && px < w && (al >= 1 || BAY[((py & 3) << 2) | (px & 3)] <= al)) b[py * w + px] = c;
        }
      }
    }
  }
  function tline(xa, ya, xb, yb, w, c, a) { // Bresenham with a w x w brush
    xa = Math.round(xa); ya = Math.round(ya); xb = Math.round(xb); yb = Math.round(yb);
    var o = (w - 1) >> 1, dx = Math.abs(xb - xa), dy = -Math.abs(yb - ya), sx = xa < xb ? 1 : -1, sy = ya < yb ? 1 : -1, er = dx + dy, n = 0, e2, i, j;
    dirty(Math.min(xa, xb) - o - 1, Math.min(ya, yb) - o - 1, Math.max(xa, xb) + w, Math.max(ya, yb) + w); HD = 1;
    for (;;) {
      if (w <= 1) pp(xa, ya, c, a); else for (j = 0; j < w; j++) for (i = 0; i < w; i++) pp(xa + i - o, ya + j - o, c, a);
      if ((xa === xb && ya === yb) || ++n > 3000) break;
      e2 = 2 * er; if (e2 >= dy) { er += dy; xa += sx; } if (e2 <= dx) { er += dx; ya += sy; }
    }
    HD = 0;
  }
  function line(xa, ya, xb, yb, c, a) { tline(xa, ya, xb, yb, 1, c, a); }
  function tri(ax, ay, bx, by, qx, qy, c, a) { // filled triangle (scanlines)
    var y0 = Math.max(0, Math.round(Math.min(ay, by, qy))), y1 = Math.min(H - 1, Math.round(Math.max(ay, by, qy))), y, xs, m, i;
    dirty(Math.min(ax, bx, qx) - 1, y0, Math.max(ax, bx, qx) + 1, y1);
    var E3 = [[ax, ay, bx, by], [bx, by, qx, qy], [qx, qy, ax, ay]];
    for (y = y0; y <= y1; y++) {
      xs = []; var yc = y + 0.5;
      for (i = 0; i < 3; i++) { var e = E3[i]; if ((e[1] <= yc && e[3] > yc) || (e[3] <= yc && e[1] > yc)) xs.push(e[0] + (yc - e[1]) / (e[3] - e[1]) * (e[2] - e[0])); }
      if (xs.length < 2) continue;
      m = Math.round(Math.min(xs[0], xs[1])); var mx = Math.round(Math.max(xs[0], xs[1]));
      row(m, mx, y, c, a);
    }
  }
  function star(x, y, r, c, a) { // 4-point twinkle, fading toward the tips
    x = Math.round(x); y = Math.round(y); r = Math.round(r); if (r < 1) { dirty(x, y, x, y); pp(x, y, c, a); return; }
    dirty(x - r, y - r, x + r, y + r); HD = 1;
    for (var i = -r; i <= r; i++) { var f = a * Math.min(1, 1.6 * (1 - Math.abs(i) / (r + 1))); pp(x + i, y, c, f); if (i) pp(x, y + i, c, f); }
    if (r > 3) { pp(x + 1, y + 1, c, a * 0.7); pp(x - 1, y - 1, c, a * 0.7); pp(x + 1, y - 1, c, a * 0.7); pp(x - 1, y + 1, c, a * 0.7); }
    HD = 0;
  }
  function glyph(bits, w, h, x, y, c, a) { x = Math.round(x); y = Math.round(y); dirty(x, y, x + w, y + h); for (var j = 0; j < h; j++) for (var i = 0; i < w; i++) if ((bits[j] >> (w - 1 - i)) & 1) pp(x + i, y + j, c, a); }
  function rune(id, x, y, c, a) { var b = RUNE[id % RUNE.length], rows = []; for (var j = 0; j < 5; j++) rows.push((b >> (12 - j * 3)) & 7); glyph(rows, 3, 5, x - 1, y - 2, c, a); }
  // a tapered band from A to B (half-widths wa, wb); colour by distance from the axis (white core), + sh, + td toward A
  function streak(xa, ya, xb, yb, wa, wb, ru, sh, td, a) {
    var dx = xb - xa, dy = yb - ya, L2 = dx * dx + dy * dy; if (L2 < 1) return;
    var m = Math.max(wa, wb) + 1, x0 = Math.max(0, Math.floor(Math.min(xa, xb) - m)), x1 = Math.min(W - 1, Math.ceil(Math.max(xa, xb) + m)),
      y0 = Math.max(0, Math.floor(Math.min(ya, yb) - m)), y1 = Math.min(H - 1, Math.ceil(Math.max(ya, yb) + m)), il = 1 / Math.sqrt(L2), n = ru.length - 1, x, y;
    if (x1 < x0 || y1 < y0) return;
    dirty(x0, y0, x1, y1);
    for (y = y0; y <= y1; y++) for (x = x0; x <= x1; x++) {
      var px = x + 0.5 - xa, py = y + 0.5 - ya, t = (px * dx + py * dy) / L2; if (t < 0 || t > 1) continue;
      var d = Math.abs(px * dy - py * dx) * il, w = wa + (wb - wa) * t + 0.35; if (d > w) continue;
      var i = Math.floor(d / w * 3 + sh + td * (1 - t)); pp(x, y, ru[i < 0 ? 0 : i > n ? n : i], a);
    }
  }
  // a crescent: outer edge radius Rr px around (x, y); the arc runs from angle A0 (tail) to A1 (head), pt..ph (0..1) of it is
  // shown; T is the band at its widest; sq squashes it, tl tilts it, dr mirrors it, sp spins it after the squash (whirls)
  function crescent(x, y, Rr, T, A0, A1, pt, ph, sq, tl, dr, sp, ru, sh, a) {
    if (ph - pt < 0.005 || Rr < 2) return;
    x = Math.round(x); y = Math.round(y); sp = wrap(sp || 0);
    var cs = Math.cos(tl), sn = Math.sin(tl), n = ru.length - 1, span = A1 - A0, R2 = Rr * Rr, rin = Math.max(0, Rr - T - 1), r2i = rin * rin;
    var ix = Math.ceil(Rr * Math.sqrt(cs * cs + sq * sq * sn * sn)) + 1, iy = Math.ceil(Rr * Math.sqrt(sn * sn + sq * sq * cs * cs)) + 1, i, j;
    dirty(x - ix, y - iy, x + ix, y + iy);
    for (j = -iy; j <= iy; j++) {
      var yy = y + j; if (yy < 0 || yy >= H) continue;
      for (i = -ix; i <= ix; i++) {
        var lx = i * dr, u = lx * cs + j * sn, v = (j * cs - lx * sn) / sq, r2 = u * u + v * v;
        if (r2 > R2 || r2 < r2i) continue;
        var an = Math.atan2(v, u) - sp; if (an < -3.1416) an += 6.2832; else if (an > 3.1416) an -= 6.2832;
        var qq = (an - A0) / span; if (qq < pt || qq > ph) continue;
        var f = (qq - pt) / (ph - pt), w = T * (f < 0.7 ? Math.pow(f / 0.7, 0.6) : Math.pow((1 - f) / 0.3, 0.5)), dd = Rr - Math.sqrt(r2);
        if (dd > w) continue;
        var k = Math.floor(dd / (w + 1) * 3.4 + (1 - f) * 2 + sh); if (dd < 1.5 && f > 0.2) k -= 2; // the white cutting edge
        pp(x + i, yy, ru[k < 0 ? 0 : k > n ? n : k], a * (f < 0.2 ? 0.35 + f * 3.25 : 1));
      }
    }
  }
  function arcPt(e, an, rad) { var u = Math.cos(an + (e.sp || 0)) * rad, w = Math.sin(an + (e.sp || 0)) * rad * e.sq, cs = Math.cos(e.tl), sn = Math.sin(e.tl); return [(u * cs - w * sn) * e.dir, u * sn + w * cs]; }
  function boltPts(xa, ya, xb, yb, depth, jag, r) { // midpoint displacement
    var p = [xa, ya, xb, yb], d, i;
    for (d = 0; d < depth; d++) {
      var qn = [p[0], p[1]];
      for (i = 2; i < p.length; i += 2) {
        var ax = p[i - 2], ay = p[i - 1], bx = p[i], by = p[i + 1], dx = bx - ax, dy = by - ay, L = Math.sqrt(dx * dx + dy * dy) || 1, o = (r() - 0.5) * jag * L;
        qn.push((ax + bx) / 2 - dy / L * o, (ay + by) / 2 + dx / L * o, bx, by);
      }
      p = qn;
    }
    return p;
  }
  function boltDraw(p, ru, a, th) { // outline, body, white core
    var i; for (i = 2; i < p.length; i += 2) tline(p[i - 2], p[i - 1], p[i], p[i + 1], th + 2, ru[5], a);
    for (i = 2; i < p.length; i += 2) tline(p[i - 2], p[i - 1], p[i], p[i + 1], th, ru[2], a);
    for (i = 2; i < p.length; i += 2) tline(p[i - 2], p[i - 1], p[i], p[i + 1], 1, ru[0], a);
  }
  function orb(x, y, r, ru, a) { disc(x, y, r + 1.3, ru[3], a * 0.55); disc(x, y, r, ru[2], a); disc(x - r * 0.22, y - r * 0.22, r * 0.62, ru[1], a); disc(x - r * 0.3, y - r * 0.3, Math.max(0.5, r * 0.3), ru[0], a); }
  // a ground magic circle (flat ellipse): two rings (the outer in the job's accent), rotating ticks, the job's star polygon
  // (n points: 3 triangle .. 8 octagram; none: a hexagram), glyph dots
  function circle(x, y, r, rot, ru, a, hot, n, ac) {
    var ry = r * 0.32, s = hot ? 1 : 0, q = ac || ru, i, an, c, sn;
    ring(x, y, r, ry, 2, q[Math.max(0, 1 - s)], a); ring(x, y, r * 0.8, ry * 0.8, 1, ru[2 - s], a);
    for (i = 0; i < 20; i++) { an = rot + i * 0.31416; c = Math.cos(an); sn = Math.sin(an); line(x + c * r * 0.82, y + sn * ry * 0.82, x + c * r * (i % 2 ? 0.92 : 0.98), y + sn * ry * (i % 2 ? 0.92 : 0.98), q[i % 2 ? 3 : 1], a); }
    var nv = n || 6, stp = nv >= 7 ? 3 : nv >= 5 ? 2 : 1;
    for (i = 0; i < nv; i++) { var a0 = -rot * 0.6 + i * 6.2832 / nv, a1 = a0 + stp * 6.2832 / nv; line(x + Math.cos(a0) * r * 0.78, y + Math.sin(a0) * ry * 0.78, x + Math.cos(a1) * r * 0.78, y + Math.sin(a1) * ry * 0.78, ru[2 - s], a * 0.85); }
    ring(x, y, r * 0.3, ry * 0.3, 1, ru[1], a * 0.8);
    for (i = 0; i < 6; i++) { an = -rot * 0.5 + i * 1.0472; blk(x + Math.cos(an) * r * 0.9, y + Math.sin(an) * ry * 0.9, 2, ru[0], a); }
  }

  // ---------------- particles (world metres, m/s) ----------------
  function part(k, x, y, vx, vy, l, s, ru, o) {
    if (P.length >= (low ? 350 : 800)) return null;
    var p = { k: k, x: x, y: y, vx: vx, vy: vy, g: 0, dg: 0, t: 0, l: l, s: s, r: ru, c0: 0, cs: ru ? ru.length - 1 : 0, a: SA, L: 1, dl: 0, ro: Math.random() * 6.28, vr: 0, b: 0 };
    if (o) for (var key in o) p[key] = o[key];
    P.push(p); return p;
  }
  function burst(k, x, y, n, v0, v1, l, s, ru, o) { // n particles flying out in all directions (o.up biases them upward)
    for (var i = 0; i < n; i++) { var an = Math.random() * 6.2832, v = rnd(v0, v1); part(k, x, y, Math.cos(an) * v, Math.sin(an) * v - (o && o.up || 0), l * rnd(0.7, 1.2), s, ru, o); }
  }
  function step(dt) {
    var out = [], i, p, gy;
    for (i = 0; i < P.length; i++) {
      p = P[i];
      if (p.dl > 0) { p.dl -= dt; out.push(p); continue; }
      p.t += dt; if (p.t >= p.l) continue;
      if (p.dg) { var f = Math.exp(-p.dg * dt); p.vx *= f; p.vy *= f; }
      p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.ro += p.vr * dt;
      if (p.b && p.vy > 0) {
        gy = R.ground(p.x, p.y - 0.05);
        if (p.y > gy) {
          if (p.k === 'dr') { SA = p.a; burst('mo', p.x, gy - 0.02, 2, 0.6, 1.4, 0.18, 1, p.r, { c0: 1, cs: 2, g: 8, up: 1 }); continue; } // a drop splashes
          p.y = gy; p.vy = -p.vy * p.b; p.vx *= 0.55; if (Math.abs(p.vy) < 0.9) { p.vy = 0; p.g = 0; p.vx *= 0.5; }
        }
      }
      out.push(p);
    }
    P = out;
  }
  function drawPart(p) {
    var u = p.t / p.l, x = X(p.x), y = Y(p.y), ru = p.r, n = ru ? ru.length - 1 : 0, ci = ru ? Math.min(n, Math.floor(p.c0 + u * (p.cs + 0.99))) : 0, c = ru ? ru[ci] : INK,
      fa = p.a * (u > 0.65 ? 1 - (u - 0.65) / 0.35 : 1), s = p.s, i, r;
    if (x < -20 || x > W + 20 || y < -20 || y > H + 20) return;
    switch (p.k) {
      case 'sp': line(x, y, x - p.vx * 0.03 * PX, y - p.vy * 0.03 * PX, c, fa); break; // spark: a streak along its motion
      case 'mo': blk(x, y, s, c, fa); break;
      case 'em': if (Math.random() < 0.85) blk(x, y, s, c, fa); break; // embers flicker
      case 'ln': line(x, y, x - p.vx * 0.012 * PX * s, y - p.vy * 0.012 * PX * s, c, fa); break; // speed / aura line
      case 'fl': // flame: stacked discs, a lit cap up-left
        r = s * (1 - u * 0.55); disc(x, y, r, c, fa); disc(x - r * 0.25, y - r * 0.3, r * 0.62, ru[Math.max(0, ci - 2)], fa);
        if (u < 0.3) disc(x - r * 0.3, y - r * 0.4, r * 0.28, ru[0], fa); break;
      case 'pu': // smoke / dust / gas puff: shadow, body, highlight
        r = s * (0.55 + u * 0.9); disc(x + 1, y + 1, r, ru[Math.min(n, ci + 1)], fa * 0.9); disc(x, y, r * 0.9, c, fa * 0.9); disc(x - r * 0.3, y - r * 0.35, r * 0.4, ru[Math.max(0, ci - 1)], fa * 0.8); break;
      case 'sh': { var cs = Math.cos(p.ro), sn = Math.sin(p.ro); line(x - cs * s, y - sn * s, x + cs * s, y + sn * s, ru[Math.min(n, 2 + Math.floor(u * 2))], fa); blk(x + cs * s, y + sn * s, 1, ru[0], fa); pp(Math.round(x - sn), Math.round(y + cs), ru[Math.min(n, 4)], fa); break; }
      case 'ro': blk(x, y, s, ru[3], fa); blk(x - (s >> 1), y - (s >> 1), 1, ru[1], fa); if (s > 2) blk(x + (s >> 1), y + (s >> 1), 1, ru[5], fa); break;
      case 'lf': { var fl2 = Math.sin(p.t * 12 + p.ro) > 0; pp(x, y, ru[2], fa); pp(x + (fl2 ? 1 : -1), y - 1, ru[4], fa); pp(x + (fl2 ? -1 : 1), y, ru[3], fa); dirty(x - 1, y - 1, x + 1, y); break; }
      case 'dr': line(x, y, x - p.vx * 0.02 * PX, y - p.vy * 0.02 * PX, ru[3], fa); blk(x, y, 1, ru[1], fa); break;
      case 'bu': ring(x, y, s, s, 1, ru[1], fa); pp(x - 1, y - 1, ru[0], fa); break;
      case 'cr': blk(x, y, 1, ru[0], fa); for (i = 1; i <= s; i++) { pp(x + i, y, ru[1], fa); pp(x - i, y, ru[1], fa); pp(x, y - i, ru[1], fa); pp(x, y + i + 1, ru[1], fa); } dirty(x - s, y - s, x + s, y + s + 1); break;
      case 'st': star(x, y, s * (1 - u * 0.7) * (0.7 + 0.3 * Math.sin(p.t * 30 + p.ro)), c, fa); break;
      case 'ru': rune(Math.floor(p.ro * 10), x, y, c, fa * (Math.random() < 0.9 ? 1 : 0.3)); break;
      case 'no': glyph(NOTE, 4, 6, x - 2, y - 3, c, fa); break;
      case 'co': { var cw = Math.round(Math.abs(Math.cos(p.t * 14 + p.ro)) * 2); for (i = -cw; i <= cw; i++) { pp(x + i, y - 1, ru[i < 0 ? 1 : 2], fa); pp(x + i, y, ru[3], fa); pp(x + i, y + 1, ru[4], fa); } dirty(x - 2, y - 1, x + 2, y + 1); break; }
      case 'px': blk(x, y, s, c, fa); break;
      case 'wi': r = s * (0.6 + u * 0.6); disc(x + Math.sin(p.t * 9 + p.ro) * 2, y, r, c, fa * 0.85); break;
      case 'kr': r = s * (1 + u * 3); ring(x, y, r, r * 0.7, 1, c, fa); break; // a ki ring
      case 'cf': { var cc = RU[PRI[Math.floor(Math.abs(p.ro) * 10) % 6]][Math.sin(p.t * 20 + p.ro) > 0 ? 1 : 3]; dirty(x - 1, y - 1, x + 1, y + 1); pp(x, y, cc, fa); if (Math.sin(p.t * 17 + p.ro * 3) > 0) pp(x + 1, y, cc, fa); else pp(x, y + 1, cc, fa); break; } // confetti
      case 'pr': { var pc = RU[PRI[Math.floor(p.t * 12 + Math.abs(p.ro) * 3) % 6]]; tri(x - 2, y + 1, x + 2, y + 1, x, y - 2, pc[1], fa); pp(x, y - 1, pc[0], fa); break; } // a prism shard
      case 'gl': if (Math.random() < 0.8) { var gw = 3 + Math.floor(Math.abs(p.ro) * 7) % 6; dirty(x - 1, y - 1, x + gw + 1, y + 1); for (i = 0; i < gw; i++) { pp(x + i, y, RU.glitch[2], fa); pp(x + i + 1, y + 1, RU.glitch[3], fa); } } break; // glitch bars
      case 'bl': { var bc = Math.cos(p.ro), bs = Math.sin(p.ro), bL = 2 + s * 2; tline(x - bc * bL, y - bs * bL, x + bc * bL, y + bs * bL, 1, ru[2], fa); pp(Math.round(x + bc * bL), Math.round(y + bs * bL), ru[0], fa); break; } // a blade sliver
      default: if (SPR[p.k]) sprite(p.k, x, y, ru, ci + 1, fa, p.vr ? Math.sin(p.ro) < 0 : p.vx < 0, 0); // a motif sprite, tumbling (a step darker: its hue reads)
    }
  }
  function drawParts(ly) { for (var i = 0; i < P.length; i++) { var p = P[i]; if (p.L === ly && !(p.dl > 0)) drawPart(p); } }
  // one particle of an element's flavour around (x, y) m; v scales its speed; rp: another ramp than the element's own
  function flavour(el, x, y, v, rp) {
    var ru = rp || RU[el] || RU.arcane, an = Math.random() * 6.2832, sp = v * rnd(0.3, 1), vx = Math.cos(an) * sp, vy = Math.sin(an) * sp;
    switch (el) {
      case 'fire': return Math.random() < 0.6 ? part('fl', x, y, vx, vy - 1.5, rnd(0.25, 0.5), rnd(2, 3.5), RU.flame, { g: -5, dg: 3, c0: 1, cs: 7 }) : part('em', x, y, vx, vy - 2, rnd(0.4, 0.8), 1, RU.flame, { g: -3, c0: 1, cs: 5 });
      case 'ice': return Math.random() < 0.5 ? part('sh', x, y, vx, vy, rnd(0.3, 0.55), 2, ru, { g: 9, vr: rnd(-12, 12) }) : part('st', x, y, vx * 0.3, vy * 0.3, rnd(0.25, 0.45), 2, ru, { c0: 0, cs: 2 });
      case 'bolt': return part('sp', x, y, vx * 2, vy * 2, rnd(0.1, 0.2), 1, ru, { dg: 6, c0: 0, cs: 3 });
      case 'holy': return Math.random() < 0.5 ? part('cr', x, y, vx * 0.3, -rnd(1, 2.5), rnd(0.4, 0.7), 2, ru, { c0: 0, cs: 2 }) : part('st', x, y, vx * 0.4, vy * 0.4 - 1, rnd(0.3, 0.5), 3, ru, { c0: 0, cs: 2 });
      case 'dark': return part('wi', x, y, vx * 0.4, -rnd(0.6, 1.6), rnd(0.4, 0.7), rnd(1.5, 2.5), ru, { c0: 2, cs: 4 });
      case 'poison': return Math.random() < 0.6 ? part('bu', x, y, vx * 0.3, -rnd(0.8, 1.8), rnd(0.35, 0.6), rnd(1, 2), ru, { c0: 1, cs: 3 }) : part('dr', x, y, vx * 0.4, vy * 0.3, rnd(0.4, 0.7), 1, ru, { g: 16, b: 1 });
      case 'wind': return part('ln', x, y, vx * 1.5, vy * 0.4, rnd(0.18, 0.3), 3, ru, { c0: 1, cs: 3 });
      case 'earth': return part('ro', x, y, vx, vy - 3, rnd(0.5, 0.9), Math.random() < 0.4 ? 3 : 2, ru, { g: 22, b: 0.35, L: 0 });
      case 'void': return part('mo', x, y, -vy, vx, rnd(0.25, 0.45), Math.random() < 0.3 ? 2 : 1, ru, { c0: 0, cs: 5, dg: 2 });
      case 'water': return part('dr', x, y, vx, vy - 3, rnd(0.4, 0.7), 1, ru, { g: 18, b: 1 });
      case 'blood': return part('dr', x, y, vx, vy - 2, rnd(0.4, 0.7), 1, ru, { g: 20, b: 1 });
      case 'nature': return part('lf', x, y, vx, vy - 1, rnd(0.5, 0.9), 1, ru, { g: 2, dg: 2 });
      case 'gold': return part('co', x, y, vx * 0.6, -rnd(3, 5), rnd(0.5, 0.8), 1, ru, { g: 16, b: 0.4 });
      default: return part(Math.random() < 0.3 ? 'st' : 'mo', x, y, vx, vy, rnd(0.25, 0.5), Math.random() < 0.3 ? 2 : 1, ru, { c0: 0, cs: 4, dg: 2 });
    }
  }

  // ---------------- job signature: accent, sprites, motif bursts ----------------
  function hsh(t) { var h = 7, i; for (i = 0; i < t.length; i++) h = ((h << 5) - h + t.charCodeAt(i)) | 0; return h >>> 0; }
  function acc(I, i) { return I.ac === 'prism' ? RU[PRI[(i == null ? Math.floor(Math.random() * 6) : i) % 6]] : RU[I.ac] || I.ru; } // prism: a rainbow, item by item
  function ach(I) { return I.ac === 'prism' ? RH.holy : RH[I.ac] || I.rh; }
  function aci(e, i) { return e.I.ac === 'prism' ? RU[PRI[i % 6]] : e.ac; }
  function parse(rows) {
    var h = rows.length, w = rows[0].length, d = [], i, j, ch;
    for (j = 0; j < h; j++) for (i = 0; i < w; i++) { ch = rows[j].charAt(i); d.push(ch === '.' ? -1 : ch === 'x' ? -2 : ch === 'w' ? -3 : ch === 'y' ? -4 : ch === 'Y' ? -5 : ch === 'g' ? -6 : ch === 'G' ? -7 : +ch); }
    return { w: w, h: h, d: d };
  }
  function sv(s, i, j, fx) { return i < 0 || j < 0 || i >= s.w || j >= s.h ? -1 : s.d[j * s.w + (fx ? s.w - 1 - i : i)]; }
  // a sprite centred on (x, y) px; sh darkens it along the ramp, fx mirrors it, ol draws an ink outline round it
  function sprite(k, x, y, ru, sh, a, fx, ol, sc) { // sc: whole-pixel scale (the crest draws at 2)
    var s = SPP[k] || (SPP[k] = parse(SPR[k])), n = ru.length - 1, o = ol ? 1 : 0, z = sc || 1, i, j, v;
    if (!FIXC) FIXC = [0, 0, INK, RU.steel[0], RU.gold[2], RU.gold[4], RU.nature[2], RU.nature[4]];
    x = Math.round(x - s.w * z / 2); y = Math.round(y - s.h * z / 2); dirty(x - z, y - z, x + (s.w + 1) * z, y + (s.h + 1) * z);
    function px(i, j, c) { for (var q = 0; q < z * z; q++) pp(x + i * z + q % z, y + j * z + Math.floor(q / z), c, a); }
    for (j = -o; j < s.h + o; j++) for (i = -o; i < s.w + o; i++) {
      v = sv(s, i, j, fx);
      if (v === -1) { if (o && (sv(s, i - 1, j, fx) !== -1 || sv(s, i + 1, j, fx) !== -1 || sv(s, i, j - 1, fx) !== -1 || sv(s, i, j + 1, fx) !== -1)) px(i, j, INK); continue; }
      px(i, j, v < 0 ? FIXC[-v] : ru[Math.max(0, Math.min(n, v + sh))]);
    }
  }
  function motif(I, x, y, n, v, o) { // n of the job's own motif particles flying out of (x, y) m at up to v m/s
    var k = I.mo || 'st', ph = MOP[MOK[k] || 's'], i, key;
    for (i = 0; i < n; i++) {
      var an = Math.random() * 6.2832, sp = v * rnd(0.35, 1), q = { c0: 0, cs: 2, dg: ph.dg || 0, g: ph.g || 0, b: ph.b || 0, vr: rnd(-9, 9) };
      if (o) for (key in o) q[key] = o[key];
      part(k, x, y, Math.cos(an) * sp, Math.sin(an) * sp - (q.g > 0 ? 3 : 0), rnd(0.55, 0.95), MOS[k] || 1, acc(I), q);
    }
  }

  // ---------------- per-skill look ----------------
  function info(id, weapon) {
    var key = id + '|' + (weapon === undefined ? '?' : weapon == null ? '' : weapon), I = INFO[key]; // '?': weapon unknown, no motion composed
    if (I) return I;
    if (!byId) byId = O.util.byId(O.DATA.skills);
    var s = byId[id] || { id: id, name: '', desc: '', job: '' }, fx = O.skillparse.get(s), job = O.prog.jobById[s.job] || {}, el = ELK[fx.element] || null, i, dr = O.dragon.ACT[id];
    if (weapon !== undefined) O.motion.anims(id, weapon); // composes the motion and records the skill's archetype
    if (!el) for (i = 0; i < TXT.length; i++) if (TXT[i][0].test(s.name)) { el = TXT[i][1]; break; }
    if (!el) for (i = 0; i < TXT.length; i++) if (TXT[i][0].test(s.desc || '')) { el = TXT[i][1]; break; }
    el = el || FAM[job.family] || 'arcane';
    var a3 = /\.a3$/.test(id), mp = (fx.cost && fx.cost.MP) || 0, tier = job.tier || 1, p = 1, arch = O.motion.arch(id) || (fx.projectile ? 'shot' : fx.radius ? 'nova' : 'power'), t = s.name + ' ' + (s.desc || '');
    if (a3 || fx.radius >= 6 || mp > 25) p++;
    if (mp >= 40 || fx.cast >= 1 || (tier >= 3 && a3)) p++;
    I = INFO[key] = { id: id, el: el, ru: RU[el], rh: RH[el], arch: arch, base: O.rig.base(weapon), p: p, sc: 1 + (tier - 1) * 0.15, work: job.kind === 'special', fx: fx,
      up: /^(nova|heal|summon|rally|ward)$/.test(arch), ps: el === 'earth' ? 'rock' : /투척|던져|투창|단검|표창|부메랑|비수/.test(t) ? 'blade' : /화살|사격|저격|연사|속사|난사|석궁|활시위|궁술|화살비/.test(t) || /archer|huntsman/.test(job.family) ? 'arrow' : 'orb' };
    I.circ = !I.work && (I.up || arch === 'place' || /^(bolt|tome)$/.test(I.base)); // casters and rituals draw a circle; fighters flare an aura
    if (dr) { I.dragon = dr[0]; I.last = dr[1]; I.sc = +(/\d(?=\.)/.exec(id) || 1); I.sc = 0.85 + 0.15 * I.sc; I.circ = I.dragon !== 'lift'; } // 에테르온 does it: its stage gives the size
    sig(I, s, job, weapon);
    return I;
  }
  // the job's signature: accent ramp + motif (its line's, or its own for special jobs), the family crest, and a closing shape
  // per skill (a1..a3 differ); fm says when it plays: rel at the release, hand at the hand, hit on the first hit, proj on landing
  function supOf(arch) { return /^(nova|heal|summon|rally|ward|roar|vanish|blink|place)$/.test(arch) || WORK.test(arch); }
  function finOf(L, sup, st, used) { // the slot's family shapes from its start, first one an earlier slot left free; then any support shape
    var l = sup ? L.filter(function (f) { return SUPF.test(f); }) : L, i, f;
    for (i = 0; i < l.length; i++) { f = l[(st + i) % l.length]; if (!used[f]) return f; }
    for (i = 0; i < SUPL.length; i++) { f = SUPL[(st + i) % SUPL.length]; if (!used[f]) return f; }
    return 'pulse';
  }
  var DFIN = { 'dragon_tamer.a2': 'spiral', 'dragon_tamer.a3': 'halo', 'dragon_tamer2.a1': 'comet', 'dragon_tamer2.a3': 'halo', 'dragon_tamer3.a1': 'pulse', 'dragon_tamer3.a2': 'petals' }; // the dragon's skills
  function sig(I, s, job, weapon) {
    var ln = job, g = 0, J = O.prog.jobById; while (ln && ln.tier > 2 && ln.parent && J[ln.parent] && g++ < 9) ln = J[ln.parent];
    var sg = (SIG[job.id] || (ln && SIG[ln.id]) || 'gold st').split(' '), fam = job.family || 'unique', h = hsh(job.id || s.id || ''), m = /\.a(\d)$/.exec(s.id || ''), ix = m ? +m[1] - 1 : 0;
    var sup = supOf(I.arch), L = (FIN[fam] || FIN.unique).split(' '), pre = m ? s.id.slice(0, -3) : job.id, k = pre + '|' + (weapon === undefined ? '?' : I.base), F = JF[k];
    if (!F && m && job.id) { // a job's three skills close differently: in slot order, each takes its first shape the earlier slots left free
      F = JF[k] = []; var used = {};
      [1, 2, 3].forEach(function (a) {
        var sid = pre + '.a' + a, x = byId[sid], ar = sid === s.id ? I.arch : null, f;
        if (!x) { F.push(null); return; }
        if (!ar) { if (weapon !== undefined) O.motion.anims(sid, weapon); var xf = O.skillparse.get(x); ar = O.motion.arch(sid) || (xf.projectile ? 'shot' : xf.radius ? 'nova' : 'power'); }
        f = finOf(L, supOf(ar), h + a - 1, used); used[f] = 1; F.push(f);
      });
    }
    I.ac = sg[0]; I.mo = sg[1]; I.fam = FIN[fam] ? fam : 'unique'; I.h = h; I.v = (h >>> 5) % 5; I.n = 3 + (h >>> 9) % 6; I.ult = ix === 2;
    I.fin = DFIN[s.id] || (F && F[ix]) || finOf(L, sup, h + ix, {}); I.name = s.name || ''; I.jobName = job.name || '';
    I.fm = sup ? 'rel' : I.fx.projectile ? (I.fx.radius ? 'proj' : 'hand') : 'hit';
  }
  // ---------------- monsters: the look each kind fights in ----------------
  // the element the rules give a species or, where they give none, what it is made of, by its name ('element ramp'); then what it throws, where the element does not say
  var OFEL = { fire: 'fire', ice: 'ice', poison: 'poison', dark: 'dark', holy: 'holy', water: 'water', wind: 'wind', earth: 'earth stone', crystal: 'ice crystal' }, FOE = {},
    MADE = [[/공허|아페이론|디멘션|시공|타임|타락한 정령/, 'void'], [/구름 정령/, 'bolt'], [/심장/, 'water teal'], [/파괴신|블러드/, 'blood'], [/레서 드래곤/, 'fire'], [/천상룡|미라지|아귀|페가수스|이리스|신관/, 'holy'], [/티폰|히드라|파이톤|라미아|리치|웜|늪지/, 'poison'],
      [/오토마톤|자동인형|봇|교관/, 'steel brass'], [/하피|그리폰|레이븐|실피드|아이올로스|와이번|배트|박쥐/, 'wind'], [/폭포|레비아탄|크라켄|옥토퍼스|스퀴드|잠수선|수몰|가라앉은|레이크/, 'water'],
      [/이단자|블랙 가|망령|팬텀|스펙터|유령|고스트|좀비|미라 |언데드|툼|데스|스켈레톤|미믹/, 'dark'], [/엔트|부시|덩굴|숲|트리거|고목|모스|플랜트|스케어크로우|우드|플로라|레프리콘|수호수|딥 포레스트/, 'nature'], [/도적|도둑|용병|친위대|파수꾼|도굴꾼|밀수꾼|소매치기|기사/, 'steel']],
    THROWS = [[/미노타우로스|오크/, 'axe'], [/방어 봇|파이럿|밀수꾼|파괴범/, 'ball'], [/크라켄|옥토퍼스|스퀴드/, 'ink'], [/거미|스파이더/, 'web'], [/망령|팬텀|환영|영혼|레이스|레비아탄|유령|고스트|스펙터/, 'wisp'], [/사제|컬티스트|이단자|교관|신관|정령 가디언|세이렌|네레이드|미라 /, 'rune'],
      [/하피|그리폰|레이븐|호크|페가수스/, 'feather'], [/기사|나이트|용병|도적|도둑|친위대|스켈레톤|파수꾼|스토커|도굴꾼|소매치기|정찰병|언데드|툼 가드/, 'knife'], [/뱀|다두사|스콜피온|토드|리치/, 'glob']],
    SHOT = { fire: 'fire', ice: 'shard', poison: 'glob', dark: 'orb', blood: 'orb', void: 'hole', holy: 'star', water: 'drop', wind: 'gust', bolt: 'bolt', earth: 'rock', nature: 'thorn', steel: 'ray' };
  function foe(sp) {
    var I = FOE[sp], n, c, l, i; if (I) return I;
    n = (O.monsters.byId[sp] || {}).name || ''; c = O.monsters.classify(n); l = OFEL[c.element];
    for (i = 0; !l && i < MADE.length; i++) if (MADE[i][0].test(n)) l = MADE[i][1];
    l = (l || 'earth stone').split(' '); I = FOE[sp] = { el: l[0], ru: RU[l[1] || l[0]], rh: RH[l[1] || l[0]], tint: !!l[1], tame: c.element === 'none', shot: SHOT[l[0]], arch: 'slam', base: 'smash', p: 2, sc: 1, fx: {} }; // tame: its plain blows show no element
    for (i = 0; i < THROWS.length; i++) if (THROWS[i][0].test(n)) { I.shot = THROWS[i][1]; break; }
    return I;
  }
  function plain(el) { var k = ELK[el] || 'steel'; return { el: k, ru: RU[k], rh: RH[k], arch: 'power', base: 'slash', p: 1, sc: 1, fx: {}, ps: 'orb' }; }

  // ---------------- effects ----------------
  function add(o) { if (o.t0 == null) o.t0 = now; if (o.al == null) o.al = SA; E.push(o); return o; }
  function who(e) { var o = e.mine ? ST.me : POS[e.id]; if (o) { e.x = o.x; e.y = o.y; e.dir = o.facing || e.dir || 1; } return o; }

  // charge-up while the skill is cast, then its release
  function fxCharge(e, a, ly) {
    who(e);
    var I = e.I, ru = I.ru, rh = I.rh, x = e.x, y = e.y, dir = e.dir, p = I.p, ch = a < e.cd, k = e.cd > 0 ? Math.min(1, a / e.cd) : 1;
    var hx = x + dir * 0.45, hy = y - (I.up ? 1.75 : 1.15), gx = X(x), gy = Y(gnd(x, y));
    if (e.circ && a < e.cd + 0.4) { // the magic circle at the feet: far half behind the caster, near half in front
      var fade = ch ? 1 : 1 - (a - e.cd) / 0.4, rr = (22 + 7 * p) * I.sc * oBack(a / 0.22) * (ch ? 1 : 1 + (a - e.cd) * 0.3);
      CH = ly ? 1 : -1; CY = gy; AL = e.al;
      circle(gx, gy, rr, a * (1.1 + 0.45 * p) * dir, ru, fade * 0.95, !ch, I.n, acc(I, 0));
      CH = 0;
      if (ly === 0) lit(rh[2], 70 + 24 * p, gx, gy - 8, 0.7 * fade); else glow(rh[2], rr * 0.9, gx, gy - 2, 0.35 * fade);
    }
    if (ly === 0 || I.dragon === 'breath') return;
    AL = e.al; SA = e.al;
    if (e.mine && p >= 3) { var af = a - e.cd, dm = ch ? (e.cd >= 0.25 ? 0.3 * oCub(k * 2) : 0) : af < 0.3 ? 0.26 * (1 - af / 0.3) : 0; if (dm > DIM.n) { DIM.n = dm; DIM.x = X(x); DIM.y = Y(y - 1); } }
    if (ch) {
      var hxs = X(hx), hys = Y(hy), r = (e.circ ? 1 + (1.6 + 0.6 * p) * oCub(k) : 0.8 + 0.8 * oCub(k)) + (Math.random() < 0.5 ? 0.5 : 0);
      orb(hxs, hys, r, ru, 1); glow(rh[3], r * 3 + 8, hxs, hys, 0.5);
      if (!e.circ) star(hxs, hys, 2 + (2 + p) * oCub(k) * (0.75 + 0.25 * Math.sin(a * 40)), ru[0], 1); // a fighter's weapon glint
      if (e.aura) aura(e, a, k, x, y, gx, gy);
      e.acc = (e.acc || 0) + ST.dt * (26 + 14 * p);
      for (; e.acc >= 1; e.acc--) { // energy converging on the hand
        var an = Math.random() * 6.2832, dd = rnd(0.9, 1.7) + p * 0.25, cs = Math.cos(an), sn = Math.sin(an);
        part(Math.random() < 0.25 ? 'st' : 'mo', hx + cs * dd, hy + sn * dd, -cs * dd / 0.3, -sn * dd / 0.3, 0.3, Math.random() < 0.3 ? 2 : 1, Math.random() < 0.35 ? acc(I) : ru, { c0: 3, cs: -3 });
      }
      if (I.el === 'bolt' && Math.random() < 0.6) { var rb = rng(Math.random() * 1e9); boltDraw(boltPts(hxs, hys, hxs + rnd(-14, 14), hys + rnd(-14, 14), 3, 0.7, rb), ru, 0.9, 1); }
      if (p >= 2 && Math.random() < ST.dt * (10 + 8 * p)) part('ln', x + rnd(-0.45, 0.45), y - rnd(0, 1.5), 0, -rnd(3, 5), 0.3, 3 + p, ru, { c0: 1, cs: 3 }); // rising aura
      if (p >= 2) glow(rh[4], 26 + 8 * p, gx, Y(y - 0.9), 0.2 + 0.1 * Math.sin(a * 18));
    }
    if (!e.rel && !ch) { e.rel = true; release(e, hx, hy, x, y, dir); }
  }
  // a fighter's power-up: a stomp of dust, element flames licking up the body (some behind it, some in front), a lit ground
  function aura(e, a, k, x, y, gx, gy) {
    var I = e.I, ru = I.ru, p = I.p, g = gnd(x, y);
    if (!e.st) { e.st = 1; SA = e.al; add({ f: fxGRing, x: x, y: g, d: 0.4, r: 30 + 8 * p, I: I, al: e.al }); burst('pu', x, g - 0.1, 4 + p, 1.2, 3, 0.45, 4, RU.smoke, { L: 0, dg: 3, c0: 1, cs: 3 }); }
    e.acc2 = (e.acc2 || 0) + ST.dt * (24 + 18 * p) * (0.35 + 0.65 * k);
    for (; e.acc2 >= 1; e.acc2--) {
      var sd = Math.random() < 0.5 ? -1 : 1, hh = Math.random();
      part('fl', x + sd * rnd(0.15, 0.4) * (1 - hh * 0.4), g - hh * 1.5, sd * rnd(0, 0.5), -rnd(2.5, 4.5) * (0.7 + 0.3 * k), rnd(0.2, 0.34), rnd(1.5, 2.2 + 0.5 * p), ru, { c0: 1, cs: 5, dg: 2, L: Math.random() < 0.4 ? 0 : 1 });
    }
    if (p >= 3 && Math.random() < ST.dt * 14) part('sp', x + rnd(-0.5, 0.5), g - rnd(0, 0.3), rnd(-1, 1), -rnd(6, 10), 0.25, 1, ru, { c0: 0, cs: 3, dg: 3 }); // sparks shooting up
    if (Math.random() < ST.dt * (4 + 3 * p)) motif(I, x + rnd(-0.5, 0.5), g - rnd(0.3, 1.6), 1, 1.5);
    lit(I.rh[3], 70 + 20 * p, gx, gy - 20, 0.5 * k);
  }
  function release(e, hx, hy, x, y, dir) {
    var I = e.I, ru = I.ru, p = I.p, ar = I.arch, gy = gnd(x, y), i, pk = e.id + '|' + I.id, pd = PEND[pk], wk = I.work || WORK.test(ar);
    SA = e.al;
    add({ f: fxFlash, x: hx, y: hy, d: 0.24, r: 5 + 3 * p, I: I, al: e.al });
    burst('sp', hx, hy, 4 + 2 * p, 4, 9, 0.2, 1, ru, { dg: 5, c0: 0, cs: 3 });
    motif(I, hx, hy, 4 + 2 * p, 3); // the job's own motif off the hand
    if (e.mine && p >= 3) { R.shake(2.5, 0.3); R.punch(0.03, 0.5, 0.18); } else if (e.mine && p >= 2) R.shake(1, 0.12);
    if (pd && (pd.m === 'rel' || pd.m === 'hand')) { delete PEND[pk]; if (pd.m === 'hand') finish(I, hx + dir * 0.8, hy, dir, e.al, e.mine, 0.7); else finish(I, x + dir * (wk ? 0.9 : 0.2), y - 1.1, dir, e.al, e.mine, 1); }
    if (wk) return workFx(I, hx, hy, x, gy, dir);
    if (O.pfx) O.pfx.cast(I, e.id, x, y, gy, dir, e.al); // pixelfx: a summon's portal, a vanish's smoke, a roar's shockwave
    switch (ar) {
      case 'heal':
        add({ f: fxPillar, x: x, y: gy, d: 0.8, w: 5 + 2 * p, h: 70 + 16 * p, I: I });
        add({ f: fxGRing, x: x, y: gy, d: 0.6, r: (40 + 10 * p) * I.sc, I: I });
        for (i = 0; i < 6 + 3 * p; i++) part(i % 2 ? 'cr' : 'st', x + rnd(-1, 1), gy - rnd(0, 1.2), 0, -rnd(1.5, 3.5), rnd(0.6, 1), 2, ru, { c0: 0, cs: 3, dl: i * 0.03 });
        break;
      case 'ward': add({ f: fxDome, x: x, y: y, d: 0.9, r: (24 + 4 * p) * I.sc, I: I }); break;
      case 'rally':
        add({ f: fxGRing, x: x, y: gy, d: 0.7, r: (60 + 14 * p) * I.sc, I: I });
        for (i = 0; i < 10 + 4 * p; i++) part(i % 3 ? 'mo' : 'st', x + rnd(-1.6, 1.6), gy - 0.1, 0, -rnd(2, 5), rnd(0.5, 0.9), i % 3 ? 2 : 3, ru, { c0: 0, cs: 4, dl: rnd(0, 0.2) });
        break;
      case 'roar':
        add({ f: fxRoar, x: x + dir * 0.2, y: y - 1.5, d: 0.5, I: I, dir: dir });
        burst('pu', x, gy - 0.1, 5, 1, 3, 0.5, 4, RU.smoke, { L: 0, dg: 3, c0: 1, cs: 3 });
        if (e.mine) R.shake(2, 0.25);
        break;
      case 'vanish':
        burst('pu', x, y - 0.8, 10 + 3 * p, 0.6, 2.4, 0.7, 5, RU.shadow, { c0: 3, cs: 3, dg: 2, up: 0.6 });
        burst('wi', x, y - 0.8, 6, 0.4, 1.4, 0.6, 2, RU.shadow, { c0: 2, cs: 4, up: 1 });
        break;
      case 'blink': {
        var d = I.fx.dash ? Math.min(12, I.fx.dash) : 5, sx0 = x - (I.fx.back ? -dir : dir) * d;
        if (!e.mine && O.pfx) O.pfx.blink(sx0, x, y, e.id); // my own jump is drawn by the game's blink()
        for (i = 0; i < 18 + 4 * p; i++) part('px', sx0 + rnd(-0.35, 0.35), y - rnd(0.1, 1.8), rnd(-1, 1), -rnd(1, 3), rnd(0.3, 0.6), Math.random() < 0.4 ? 2 : 1, ru, { c0: 1, cs: 4, dg: 1 });
        for (i = 0; i < 16; i++) { var an = Math.random() * 6.2832, dd = rnd(0.8, 1.4); part('mo', x + Math.cos(an) * dd, y - 0.9 + Math.sin(an) * dd, -Math.cos(an) * dd / 0.22, -Math.sin(an) * dd / 0.22, 0.22, 2, ru, { c0: 2, cs: -2 }); }
        add({ f: fxGRing, x: x, y: gy, d: 0.4, r: 34, I: I });
        break;
      }
      case 'summon': add({ f: fxSummon, x: x + dir * 1.2, y: gnd(x + dir * 1.2, y), d: 1, I: I }); break;
      case 'place': add({ f: fxStamp, x: x + dir * 1.5, y: gnd(x + dir * 1.5, y), d: 0.7, I: I }); break;
      case 'hook': add({ f: fxChain, x: hx, y: hy, dir: dir, d: 0.42, len: 5.5, I: I }); break;
      case 'dash':
        burst('pu', x, gy - 0.1, 4, 1, 2.5, 0.45, 4, RU.smoke, { L: 0, dg: 3, c0: 1, cs: 3 });
        for (i = 0; i < 8 + 3 * p; i++) part('ln', x - dir * rnd(0, 2), y - rnd(0.2, 1.7), dir * rnd(9, 16), 0, 0.22, 4, ru, { c0: 1, cs: 3, dl: i * 0.015 });
        break;
      case 'leap':
        burst('pu', x, gy - 0.1, 6, 1.5, 3.5, 0.5, 4, RU.smoke, { L: 0, dg: 3, c0: 1, cs: 3 });
        for (i = 0; i < 8; i++) part('ln', x + rnd(-0.5, 0.5), y - rnd(0, 1.2), 0, -rnd(8, 14), 0.2, 4, ru, { c0: 1, cs: 3 });
        break;
      case 'shot': case 'barrage':
        add({ f: fxMuzzle, x: hx + dir * 0.2, y: hy, dir: dir, d: 0.18, I: I });
        break;
      default: // weapon skills: a glint on the weapon, the strike itself comes with the hit events
        for (i = 0; i < 3 + p; i++) part('st', hx + rnd(-0.3, 0.3), hy + rnd(-0.4, 0.2), 0, 0, rnd(0.15, 0.3), 3 + p, ru, { c0: 0, cs: 2, dl: i * 0.03 });
    }
  }
  // special jobs (and work arches): a themed flourish that says what the work is, in the job's accent
  function gilt(I) { return { ru: RU.gold, rh: RH.gold, p: I.p, el: 'gold', sc: 1 }; }
  function workFx(I, hx, hy, x, gy, dir) {
    var ar = I.arch, ac = acc(I), fx0 = x + dir * 0.9, i;
    if (/^(till|dig|sow|harvest|tend)$/.test(ar)) { // the soil turns, sprouts push up and bloom; harvest also sweeps gold
      add({ f: fxGRing, x: fx0, y: gy, d: 0.5, r: 52, I: I });
      burst('ro', fx0, gy - 0.1, 10, 1.5, 4.5, 0.7, 2, RU.earth, { g: 20, b: 0.3, L: 0, up: 3 });
      add({ f: fxSprout, x: fx0, y: gy, d: 1.2, n: 5 + I.p, seed: Math.floor(Math.random() * 1e9), I: I });
      if (ar === 'harvest') { slashFx(x + dir * 0.4, gy - 0.7, dir, gilt(I), 'sweep', 1.5, 0, SA); for (i = 0; i < 6; i++) part('wh', fx0 + rnd(-0.6, 0.6), gy - 0.6, rnd(-2, 2), -rnd(3, 5), rnd(0.7, 1), 1, RU.gold, { g: 14, b: 0.3, vr: rnd(-8, 8) }); }
    } else if (/^(hammer|repair|sculpt)$/.test(ar)) { // a spark fountain, a hot ring, gears flying
      burst('sp', hx + dir * 0.3, hy + 0.3, 24, 4, 13, 0.45, 1, RU.hot, { g: 18, dg: 1, c0: 0, cs: 4, up: 5 });
      add({ f: fxFist, x: hx + dir * 0.3, y: hy + 0.3, dir: dir, d: 0.3, ru: RU.hot, rh: RH.hot, ac: ac, p: I.p });
      for (i = 0; i < 3; i++) part('ge', hx + dir * 0.3, hy, rnd(-2, 2), -rnd(3, 5), rnd(0.6, 0.9), 1, ac, { g: 12, vr: rnd(-8, 8), c0: 0, cs: 2 });
    } else if (ar === 'stir') { // a bubble column and a potion spiral
      for (i = 0; i < 14; i++) part('bu', hx + rnd(-0.2, 0.2), hy, rnd(-0.3, 0.3), -rnd(1.5, 3), rnd(0.6, 1), rnd(1, 2.5), ac, { c0: 1, cs: 3, dl: i * 0.03 });
      for (i = 0; i < 12; i++) { var an = i * 0.9; part('mo', hx + Math.cos(an) * 0.3, hy - i * 0.06, -Math.sin(an) * 2, -2.2, 0.6, 2, i % 2 ? ac : I.ru, { c0: 0, cs: 3, dl: i * 0.02 }); }
      burst('pu', hx, hy - 0.3, 5, 0.3, 0.9, 0.8, 3, RU.smoke, { c0: 0, cs: 2, up: 1 });
    } else if (ar === 'trade') { // a coin fountain, gem glints, a gold ring
      for (i = 0; i < 16; i++) part('co', hx, hy, rnd(-2.5, 2.5), -rnd(4, 8), rnd(0.7, 1), 1, RU.gold, { g: 18, b: 0.45, dl: i * 0.025 });
      for (i = 0; i < 5; i++) part('gm', hx + rnd(-0.6, 0.6), hy - rnd(0, 0.8), 0, -rnd(0.5, 1), rnd(0.6, 0.9), 1, ac, { c0: 0, cs: 2, dl: 0.1 + i * 0.05 });
      add({ f: fxGRing, x: x, y: gy, d: 0.55, r: 56, I: gilt(I) });
    } else if (/^(play|dance|orate|guide)$/.test(ar)) { // a ring of notes, sound waves, confetti
      for (i = 0; i < 10; i++) { var an2 = i * 0.628; part('no', hx + Math.cos(an2) * 0.4, hy + Math.sin(an2) * 0.4, Math.cos(an2) * 2.2, Math.sin(an2) * 2.2 - 1, rnd(0.8, 1.2), 1, i % 2 ? ac : I.ru, { dg: 1.5, c0: 1, cs: 2, dl: i * 0.03 }); }
      add({ f: fxWaves, x: hx, y: hy, dir: dir, d: 0.7, I: I, ac: ac });
      burst('cf', hx, hy - 0.4, 12, 2, 5, 0.9, 1, ac, { g: 6, dg: 2, up: 3 });
    } else if (ar === 'paint') { // a rainbow splash and a brush stroke
      for (i = 0; i < 18; i++) part('dr', hx, hy, dir * rnd(1, 5), -rnd(1, 5), rnd(0.5, 0.8), 1, RU[PRI[i % 6]], { g: 14, b: 1 });
      add({ f: fxBrush, x: hx, y: hy, dir: dir, d: 0.6 });
    } else if (ar === 'fish') { // a splash column, ripples, a fish leaping out
      burst('dr', x + dir * 2.5, gy - 0.1, 16, 1, 4, 0.7, 1, RU.water, { g: 16, b: 1, up: 4 });
      add({ f: fxGRing, x: x + dir * 2.5, y: gy, d: 0.6, r: 30, I: { ru: RU.water, rh: RH.water } });
      part('fi', x + dir * 2.5, gy - 0.2, -dir * rnd(1.5, 2.5), -rnd(6, 8), 0.9, 1, RU.sky, { g: 16, c0: 1, cs: 1 });
    } else if (/^(inspect|survey|map)$/.test(ar)) add({ f: fxScan, x: x + dir * 0.6, y: gy, dir: dir, d: 0.8, I: I, ac: ac }); // a scan over a grid, a reticle
    else if (ar === 'write') { // a line of glyphs floating up, loose pages
      for (i = 0; i < 7; i++) part('ru', hx + dir * (i * 0.25 - 0.4), hy - 0.2, 0, -rnd(1, 1.6), rnd(0.8, 1.1), 1, ac, { c0: 0, cs: 2, dl: i * 0.05 });
      for (i = 0; i < 4; i++) part('pg', hx, hy, rnd(-2, 2), -rnd(1, 3), rnd(0.8, 1.1), 1, RU.ink, { g: 2.5, dg: 2.5, vr: rnd(-8, 8), dl: i * 0.06 });
    } else if (/^(carry|rescue)$/.test(ar)) { // a stomp, strain lines, hearts (or crosses)
      impactLite(x, gy, I, SA);
      for (i = 0; i < 8; i++) part('ln', x + rnd(-0.5, 0.5), gy - rnd(0, 1.5), 0, -rnd(6, 10), 0.25, 4, ac, { c0: 1, cs: 3, dl: i * 0.02 });
      for (i = 0; i < 4; i++) part(ar === 'rescue' ? 'cr' : 'ht', x + rnd(-0.4, 0.4), gy - 1.6, rnd(-1, 1), -rnd(1, 2), rnd(0.7, 1), 2, ar === 'rescue' ? RU.holy : RU.heart, { c0: 0, cs: 2, dl: 0.1 + i * 0.06 });
    } else { for (i = 0; i < 6; i++) part('ru', hx + rnd(-0.5, 0.5), hy, 0, -rnd(0.8, 1.6), rnd(0.7, 1), 1, ac, { c0: 1, cs: 2, dl: i * 0.06 }); add({ f: fxGRing, x: x, y: gy, d: 0.5, r: 40, I: I }); }
    part('st', hx, hy, 0, 0, 0.3, 6, ac, { c0: 0, cs: 2 });
  }
  function fxFlash(e, a, ly) {
    if (ly !== 1) return;
    var k = a / e.d, x = X(e.x), y = Y(e.y), ru = e.I.ru, i; AL = e.al;
    if (k < 0.25) disc(x, y, e.r * (1 - k * 3) * 0.45, ru[0], 1);
    for (i = 0; i < 8; i++) { var an = i * 0.7854 + 0.39, r0 = e.r * (0.3 + 0.9 * oExpo(k)), r1 = r0 + e.r * (i % 2 ? 0.5 : 1.1) * (1 - k); tline(x + Math.cos(an) * r0, y + Math.sin(an) * r0, x + Math.cos(an) * r1, y + Math.sin(an) * r1, k < 0.35 && i % 2 === 0 ? 2 : 1, ru[i % 2 ? 2 : 0], 1 - k); }
    star(x, y, e.r * 1.6 * (1 - k), ru[0], 1); glow(e.I.rh[3], e.r * 2.5, x, y, 0.7 * (1 - k));
  }
  function fxGRing(e, a, ly) { // a flat ring racing out over the ground; far half behind the caster
    var k = a / e.d, x = X(e.x), gy = Y(e.y), r = e.r * oExpo(k * 1.4), ru = e.I.ru;
    AL = e.al; CH = ly ? 1 : -1; CY = gy;
    ring(x, gy, r, r * 0.26, Math.max(1, 3 * (1 - k)), ru[Math.min(5, 1 + Math.floor(k * 4))], 1 - smooth(k));
    if (k > 0.15) ring(x, gy, r * 0.7, r * 0.18, 1, ru[2], (1 - k) * 0.7);
    CH = 0;
    if (ly === 0) lit(e.I.rh[2], r + 20, x, gy - 6, 0.6 * (1 - k));
  }
  function fxPillar(e, a, ly) { // a column of light from the ground (or the sky)
    var k = a / e.d, x = X(e.x), gy = Y(e.y), top = e.sky ? -8 : gy - e.h, w = e.w * (k < 0.12 ? oExpo(k / 0.12) : 1 - smooth((k - 0.12) / 0.88)), ru = e.I.ru;
    if (ly === 0) { lit(e.I.rh[1], 100 + e.w * 4, x, gy - 30, 0.9 * (1 - k)); return; }
    AL = e.al;
    if (w >= 0.4) streak(x, gy, x, top, w * 1.15, w * 0.75, ru, 0.6 + k * 2, 0, 1);
    if (k < 0.5) for (var i = 0; i < 2; i++) blk(x + rnd(-w, w), rnd(top, gy), 1, ru[0], 1);
    glow(e.I.rh[1], e.w * 3.4, x, gy - 8, 1 - k); glow(e.I.rh[2], e.w * 2.6, x, (gy + Math.max(0, top)) / 2, 0.6 * (1 - k));
  }
  function fxDome(e, a, ly) { // a shield dome: rim, a diamond lattice rising from the ground, a shimmer band sweeping up
    var k = a / e.d, x = X(e.x), gy = Y(gnd(e.x, e.y)), r = e.r * (k < 0.15 ? oBack(k / 0.15) : 1), ry = r * 1.2, ru = e.I.ru, fade = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3, up = Math.min(1, k / 0.22);
    if (ly === 0) { lit(e.I.rh[2], r * 2.4, x, gy - r * 0.6, 0.7 * fade); return; }
    AL = e.al;
    var ri = Math.ceil(r), sh = gy - ry * ((a * 1.6) % 1), i, j;
    dirty(x - ri, gy - ry - 1, x + ri, gy);
    for (j = Math.floor(-ry); j <= 0; j++) {
      if (-j > ry * up * 1.05) continue;
      var yy = gy + j, wi = r * Math.sqrt(Math.max(0, 1 - j * j / (ry * ry)));
      for (i = Math.floor(-wi); i <= wi; i++) {
        var dd = Math.sqrt(i * i / (r * r) + j * j / (ry * ry)), xx = x + i;
        if (dd > 0.88) pp(xx, yy, ru[dd > 0.95 ? 1 : 2], fade);
        else if (((xx + yy + Math.round(a * 20)) & 7) === 0 || ((xx - yy) & 7) === 0) pp(xx, yy, ru[Math.abs(yy - sh) < 3 ? 0 : 3], fade * 0.7);
        else if (Math.abs(yy - sh) < 2) pp(xx, yy, ru[2], fade * 0.5);
      }
    }
    glow(e.I.rh[2], r * 1.2, x, gy - ry * 0.5, 0.35 * fade);
  }
  function fxRoar(e, a, ly) { // shock rings bursting out of the head, radial speed lines
    if (ly !== 1) return;
    var x = X(e.x), y = Y(e.y), ru = e.I.ru, i;
    AL = e.al;
    for (i = 0; i < 3; i++) { var k = (a - i * 0.08) / (e.d - 0.16); if (k < 0 || k > 1) continue; var r = 6 + 44 * oExpo(k); ring(x, y, r, r * 0.9, Math.max(1, 3 * (1 - k)), ru[1 + i + Math.floor(k * 3)], 1 - k); }
    var k2 = a / e.d;
    if (k2 < 0.6) for (i = 0; i < 12; i++) { var an = i * 0.5236 + 0.2, r0 = 18 + 50 * k2, r1 = r0 + 10 + (i % 3) * 5; line(x + Math.cos(an) * r0, y + Math.sin(an) * r0 * 0.8, x + Math.cos(an) * r1, y + Math.sin(an) * r1 * 0.8, ru[1], 1 - k2 / 0.6); }
    glow(e.I.rh[2], 40, x, y, 0.6 * (1 - k2));
  }
  function fxSummon(e, a, ly) { // a big ground circle, a beam rising out of it
    var k = a / e.d, x = X(e.x), gy = Y(e.y), ru = e.I.ru, fade = k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25, r = (34 + 6 * e.I.p) * oBack(k / 0.25);
    AL = e.al; CH = ly ? 1 : -1; CY = gy; circle(x, gy, r, a * 2.2, ru, fade, k > 0.3 && k < 0.4); CH = 0;
    if (ly === 0) { lit(e.I.rh[2], 120, x, gy - 20, 0.8 * fade); return; }
    if (k > 0.25 && k < 0.8) { var w = 6 * Math.sin((k - 0.25) / 0.55 * 3.1416); streak(x, gy, x, gy - 80, w, w * 0.4, ru, 0.5, 0, 1); }
    if (Math.random() < 0.6) part('mo', e.x + rnd(-1, 1), e.y - 0.1, 0, -rnd(2, 4), 0.5, 2, ru, { c0: 0, cs: 4 });
    glow(e.I.rh[2], 30, x, gy - 20, 0.5 * fade);
  }
  function fxStamp(e, a, ly) { // a trap / totem / zone placed: the circle slams down from bigger and fades
    var k = a / e.d, x = X(e.x), gy = Y(e.y), r = 26 * (1.5 - 0.5 * oExpo(k / 0.2)), fade = k < 0.5 ? 1 : 1 - (k - 0.5) / 0.5;
    AL = e.al; CH = ly ? 1 : -1; CY = gy; circle(x, gy, r, a * 3, e.I.ru, fade, k < 0.15); CH = 0;
    if (ly === 0) { lit(e.I.rh[2], 72, x, gy - 6, 0.6 * fade); if (!e.done) { e.done = 1; SA = e.al; burst('pu', e.x, e.y - 0.1, 4, 1, 2.5, 0.45, 3, RU.smoke, { L: 0, dg: 3, c0: 1, cs: 3 }); } }
  }
  function fxChain(e, a, ly) { // a chain shot forward and reeled back, a hook at its head
    if (ly !== 1) return;
    var k = a / e.d, ext = k < 0.3 ? oExpo(k / 0.3) : 1 - smooth((k - 0.3) / 0.7), x = X(e.x), y = Y(e.y), L = e.len * PX * ext, ru = RU.steel, i;
    AL = e.al;
    dirty(Math.min(x, x + e.dir * L) - 3, y - 4, Math.max(x, x + e.dir * L) + 3, y + 4);
    for (i = 0; i < L; i += 4) { var lx = Math.round(x + e.dir * i), ly = Math.round(y + Math.sin(i * 0.3) * (1 - ext) * 2);
      if ((i >> 2) & 1) { pp(lx - 1, ly, ru[2], 1); pp(lx + 1, ly, ru[3], 1); pp(lx, ly - 1, ru[1], 1); pp(lx, ly + 1, ru[5], 1); } // a link face-on (a ring)
      else { pp(lx - 2, ly, ru[3], 1); pp(lx - 1, ly, ru[1], 1); pp(lx, ly, ru[0], 1); pp(lx + 1, ly, ru[1], 1); pp(lx + 2, ly, ru[3], 1); } } // edge-on
    var hx = x + e.dir * L; tri(hx, y - 3, hx, y + 3, hx + e.dir * 5, y, ru[1], 1); pp(Math.round(hx + e.dir * 4), y, ru[0], 1);
    glow(e.I.rh[2], 10, hx, y, 0.6);
  }
  function fxMuzzle(e, a, ly) { // a cone of light where a shot leaves the hand
    if (ly !== 1) return;
    var k = a / e.d, x = X(e.x), y = Y(e.y), ru = e.I.ru, L = 10 + 16 * oExpo(k);
    AL = e.al;
    streak(x, y, x + e.dir * L, y, 4 * (1 - k), 0.5, ru, k * 2, 0, 1);
    ring(x, y, 4 + 10 * k, 6 + 14 * k, 1, ru[1 + Math.floor(k * 3)], 1 - k);
    glow(e.I.rh[2], 16, x, y, 1 - k);
  }
  // the crescent slash
  function fxSlash(e, a, ly) {
    if (ly !== 1) return;
    var ph, pt, hold = 0.05;
    if (a < e.sw) { ph = oExpo(a / e.sw); pt = 0; } else if (a < e.sw + hold) { ph = 1; pt = 0; } else { ph = 1; pt = smooth((a - e.sw - hold) / e.tr); }
    if (pt >= 0.98) return;
    var x = X(e.x), y = Y(e.y), T = e.T * (1 - pt * 0.55), sh = pt * 2.2, ru = e.ru;
    AL = e.al;
    if (!low) crescent(x, y, e.R * 0.82, T * 0.55, e.a0, e.a1, Math.max(0, pt - 0.04), ph * 0.9, e.sq, e.tl, e.dir, e.sp, e.ac || ru, 1 + sh, 0.55); // the echo, in the job's accent
    crescent(x, y, e.R, T, e.a0, e.a1, pt, ph, e.sq, e.tl, e.dir, e.sp, ru, sh, 1);
    if (a < e.sw + hold) { var hp = arcPt(e, e.a0 + (e.a1 - e.a0) * ph, e.R - 2); star(x + hp[0], y + hp[1], 4 + e.p, ru[0], 1); glow(e.rh[1], 14 + 5 * e.p, x + hp[0], y + hp[1], 0.8); }
    glow(e.rh[3], e.R * 1.1, x, y, 0.45 * (1 - pt));
  }
  function slashFx(x, y, dir, I, pre, R0, flip, al, spin) {
    var P8 = PRE[pre] || PRE.power, a0 = P8[0], a1 = P8[1], tl = P8[3];
    if (flip) { a0 = -a0; a1 = -a1; tl = -tl; }
    if (pre === 'flurry') { tl += rnd(-0.6, 0.6); if (Math.random() < 0.5) { var t = a0; a0 = a1; a1 = t; } }
    var Rp = R0 * PX * P8[4], e = add({ f: fxSlash, x: x, y: y, dir: dir, R: Rp, T: Rp * P8[5] * (0.9 + 0.08 * I.p), a0: a0, a1: a1, sq: P8[2], tl: tl, sp: spin || 0, sw: P8[6], tr: P8[7] + 0.03 * I.p, d: P8[6] + 0.05 + P8[7] + 0.03 * I.p,
      ru: I.ru, rh: I.rh, ac: acc(I), p: I.p, al: al });
    // sparks thrown off along the arc, tangent to the sweep
    var n = 5 + 3 * I.p, sg = a1 > a0 ? 1 : -1;
    for (var i = 0; i < n; i++) {
      var an = a0 + (a1 - a0) * rnd(0.35, 1), pt = arcPt(e, an, Rp), tg = arcPt(e, an + sg * 1.5708, 1), v = rnd(5, 11);
      part('sp', x + pt[0] / PX, y + pt[1] / PX, tg[0] * v, tg[1] * v, rnd(0.15, 0.3), 1, I.ru, { dg: 4, g: 6, c0: 0, cs: 3 });
    }
    if (I.el !== 'steel' && I.el !== 'jade' && I.el !== 'shadow') for (i = 0; i < 2 + I.p; i++) { var a2 = a0 + (a1 - a0) * Math.random(), q2 = arcPt(e, a2, Rp * 0.9); flavour(I.el, x + q2[0] / PX, y + q2[1] / PX, 2); }
    return e;
  }
  function fxSpin(e, a, ly) { // a whirl: two crescents spinning around the body, far halves behind it
    var k = a / e.d, x = X(e.x), y = Y(e.y), pt = smooth((k - 0.5) / 0.5), sp = a * 24 * e.dir;
    AL = e.al; CH = ly ? 1 : -1; CY = y;
    crescent(x, y, e.R, e.T * (1 - pt * 0.5), -2.6, 0, pt, 1, 0.36, 0, 1, sp, e.ru, pt * 2, 1);
    crescent(x, y, e.R, e.T * (1 - pt * 0.5), -2.6, 0, pt, 1, 0.36, 0, 1, sp + 3.1416, e.ru, pt * 2 + 1, 1);
    CH = 0;
    if (ly === 1) glow(e.rh[2], e.R, x, y, 0.5 * (1 - k)); else lit(e.rh[2], e.R * 2, x, y, 0.6 * (1 - k));
  }
  function fxThrust(e, a, ly) { // a piercing lance of light
    if (ly !== 1) return;
    var k = a / e.d, ext = oExpo(a / 0.06), fade = k < 0.4 ? 1 : 1 - (k - 0.4) / 0.6, x = X(e.x), y = Y(e.y), L = e.L * ext, w = e.w * fade, tip = x + e.dir * L, ru = e.ru;
    AL = e.al;
    streak(x, y, x + e.dir * L * 0.78, y, 0.6, w, ru, (1 - fade) * 2, 1.5, 1);
    streak(x + e.dir * L * 0.78, y, tip, y, w, 0.3, ru, (1 - fade) * 2, 0, 1);
    if (k < 0.5) { var rr = 3 + 12 * oExpo(k * 2); ring(tip, y, rr * 0.5, rr, 1, (e.ac || ru)[1 + Math.floor(k * 6)], 1 - k * 2); star(tip, y, 6 + e.p * 2, ru[0], 1 - k); }
    glow(e.rh[1], 18, tip, y, fade * 0.8);
  }
  function fxFist(e, a, ly) { // a martial impact: flash, a burst star, a ring, speed lines along the blow
    if (ly !== 1) return;
    var k = a / e.d, x = X(e.x), y = Y(e.y), ru = e.ru, i;
    AL = e.al;
    if (k < 0.2) disc(x, y, 8 + 2 * e.p, ru[0], 1);
    var r = 6 + (20 + 6 * e.p) * oExpo(k * 1.5); ring(x, y, r, r, Math.max(1, 3 - k * 3), (e.ac || ru)[1 + Math.floor(k * 4)], 1 - k);
    for (i = 0; i < 8; i++) { var an = i * 0.785 + 0.39, r0 = r * 0.5, r1 = r * (i % 2 ? 1.2 : 1.6); tline(x + Math.cos(an) * r0, y + Math.sin(an) * r0, x + Math.cos(an) * r1, y + Math.sin(an) * r1, k < 0.3 ? 2 : 1, ru[i % 2 ? 2 : 0], 1 - k); }
    for (i = 0; i < 4; i++) line(x - e.dir * (10 + i * 4), y - 8 + i * 5, x - e.dir * (26 + i * 6 + 20 * k), y - 8 + i * 5, ru[2], (1 - k) * 0.8);
    glow(e.rh[1], 24 + 6 * e.p, x, y, 1 - k);
  }
  function fxBeam(e, a, ly) { // a line spell: a beam from the hand to the end of its reach
    if (ly === 0) { lit(e.rh[2], 140, X(e.x + e.dir * e.L / 2), Y(e.y), 0.8 * (1 - a / e.d)); return; }
    var k = a / e.d, x = X(e.x), y = Y(e.y), w = e.w * (k < 0.15 ? oExpo(k / 0.15) : 1 - smooth((k - 0.15) / 0.85)) + (Math.random() < 0.5 ? 0.6 : 0), end = x + e.dir * e.L * PX * oExpo(a / 0.05), ru = e.ru;
    AL = e.al;
    if (w > 0.3) streak(x, y, end, y, w * 0.6, w, ru, k * 2.5, 0.5, 1);
    if (e.arrow) tri(end, y - 3, end, y + 3, end + e.dir * 6, y, ru[0], 1 - k);
    star(end, y, 5 + 2 * e.p, ru[0], 1 - k); star(x, y, 4, ru[0], 1 - k);
    glow(e.rh[1], 16 + 4 * e.p, end, y, 1 - k); glow(e.rh[2], 14, x, y, 1 - k);
  }
  function fxImpact(e, a, ly) { // a ground slam: cracks (lit), a flat shockwave, an air ring, a flash
    var k = a / e.d, x = X(e.x), gy = Y(e.y), ru = e.ru, i, j;
    AL = e.al;
    if (ly === 0) {
      var ck = Math.min(1, a / 0.08), cf = k < 0.55 ? 1 : 1 - (k - 0.55) / 0.45;
      for (i = 0; i < e.cr.length; i++) { var c = e.cr[i], m = Math.max(1, Math.round(c.length / 2 * ck)); for (j = 1; j < m; j++) { line(x + c[(j - 1) * 2], gy + c[(j - 1) * 2 + 1], x + c[j * 2], gy + c[j * 2 + 1], INK, cf); line(x + c[(j - 1) * 2], gy + c[(j - 1) * 2 + 1] + 1, x + c[j * 2], gy + c[j * 2 + 1] + 1, ru[4], cf * 0.6); } }
      CH = -1; CY = gy; var r0 = e.r * oExpo(k * 1.6); ring(x, gy, r0, r0 * 0.22, Math.max(1, 3 * (1 - k)), ru[1 + Math.floor(k * 4)], 1 - k); CH = 0;
      lit(e.rh[2], e.r + 40, x, gy - 10, 0.8 * (1 - k)); return;
    }
    CH = 1; CY = gy; var r1 = e.r * oExpo(k * 1.6); ring(x, gy, r1, r1 * 0.22, Math.max(1, 3 * (1 - k)), ru[1 + Math.floor(k * 4)], 1 - k); CH = 0;
    var ra = 4 + 28 * oExpo(k * 2); ring(x, gy - 6, ra, ra * 0.7, Math.max(1, 2 - k * 2), ru[2], 1 - k * 1.4);
    if (k < 0.12) ell(x, gy - 2, 14 + 4 * e.p, 4, ru[0], 1);
    glow(e.rh[1], 30 + 6 * e.p, x, gy - 6, 1 - k);
  }
  function impact(x, gy, I, rpx, al) { // spawns a ground slam
    var r = rng(Math.random() * 1e9), cr = [], i, j;
    for (i = 0; i < 4 + I.p; i++) { var dr = i % 2 ? 1 : -1, cx = 0, cy = 0, pts = [0, 0]; for (j = 0; j < 5; j++) { cx += dr * (4 + r() * 7); cy += (r() - 0.5) * 3; pts.push(Math.round(cx), Math.round(cy)); } cr.push(pts); }
    add({ f: fxImpact, x: x, y: gy, d: 0.6 + 0.1 * I.p, r: rpx, cr: cr, ru: I.ru, rh: I.rh, p: I.p, al: al });
    SA = al;
    for (i = 0; i < 6 + 3 * I.p; i++) part('ro', x + rnd(-0.4, 0.4), gy - 0.1, rnd(-5, 5), -rnd(4, 9), rnd(0.6, 1), Math.random() < 0.4 ? 3 : 2, RU.earth, { g: 24, b: 0.35, L: 0 });
    for (i = 0; i < 6; i++) { var s = i % 2 ? 1 : -1; part('pu', x + s * rnd(0.2, 0.8), gy - 0.15, s * rnd(2, 5), -rnd(0, 0.6), rnd(0.45, 0.7), rnd(3, 5), RU.smoke, { L: 0, dg: 3, c0: 0, cs: 3 }); }
    burst('sp', x, gy - 0.3, 6 + 2 * I.p, 4, 10, 0.25, 1, RU.hot, { g: 14, dg: 2, c0: 0, cs: 4, up: 3 });
  }

  function fxRun(e, a, ly) { // a boss's slam or its great blow (to): its element breaks out of the ground, further and further to both sides, as far as it can hurt
    if (ly) return;
    while (e.n < (e.to || 3) && a > 0.05 + e.n * 0.07) { e.n++; for (var i = -1; i <= 1; i += 2) { var x = e.x + i * e.r * e.n / 3.4; blast(x, gnd(x, e.y) - 0.6, 1.6, e.I, e.al, !!e.to); } }
  }
  // element blasts: a shared flash / air ring / ground ring, then the element's own show
  function fxBlast(e, a, ly) {
    var k = a / e.d, x = X(e.x), y = Y(e.y), gy = Y(e.gy), c = e.c, ru = e.ru, i, j;
    AL = e.al; SA = e.al;
    // the full area as a flat ring on the ground
    CH = ly ? 1 : -1; CY = gy; var rg = e.r * PX * oExpo(k * 1.5); ring(x, gy, rg, rg * 0.24, Math.max(1, 3 * (1 - k)), ru[2 + Math.floor(k * 4)], (1 - smooth(k)) * 0.9); CH = 0;
    if (ly === 0) {
      lit(e.rh[2], c * 3 + 40, x, y, 1 - smooth(k));
      if (e.el === 'fire' || e.el === 'dark' || e.el === 'void') { var sf = k < 0.5 ? 0.5 : 0.5 * (1 - (k - 0.5) / 0.5); ell(x, gy, c * 1.2, 3 + c * 0.12, INK, sf); } // scorch
      if (e.el === 'poison' && k > 0.1) ell(x, gy, c * 1.4 * oExpo(k * 3), 2 + c * 0.1, ru[5], 0.6 * (1 - smooth(k))); // puddle
      return;
    }
    if (k < 0.05) disc(x, y, c * 0.35, ru[0], 1);
    var ra = c * (0.6 + 1.4 * oExpo(k * 2.5)); if (k < 0.5) ring(x, y, ra, ra * 0.85, Math.max(1, 3 - k * 6), ru[2 + Math.floor(k * 6)], 1 - k * 2);
    glow(e.rh[3], c * 1.3, x, y, 0.7 * (1 - smooth(k * 1.5))); glow(e.rh[4], c * 2, x, y, 0.4 * (1 - smooth(k)));
    var r = rng(e.seed + Math.floor(a * 30)); // re-randomised 30 times a second: crackle and flicker
    switch (e.el) {
      case 'fire': puffs(e, a, x, y, c, RU.flame, 0.62, 4, 0.6); break;
      case 'poison': puffs(e, a, x, y + c * 0.3, c * 1.1, RU.poison, 0.9, 2, 0.15); break;
      case 'ice': iceSpikes(e, a, x, gy, ru, ru); if (k < 0.3) star(x, y, c * (1 - k / 0.3), ru[0], 1); break;
      case 'earth': iceSpikes(e, a, x, gy, ru, RU.stone); break;
      case 'nature': iceSpikes(e, a, x, gy, ru, RU.nature); break;
      case 'bolt': {
        var top = Math.max(-6, gy - 300), fl = [1, 0.55, 0.95, 0.4, 0.7, 0, 0.9, 0.5][Math.floor(a / 0.034)] || 0;
        if (fl > 0 && (e.p > 1 || a < 0.17)) { var bp = boltPts(x + (r() - 0.5) * 30, top, x, gy - 2, 6, 0.55, r); boltDraw(bp, ru, fl, 2 + (e.p > 2 ? 1 : 0));
          for (i = 0; i < 2; i++) { var fi2 = 4 + Math.floor(r() * (bp.length / 2 - 8)) * 2; boltDraw(boltPts(bp[fi2], bp[fi2 + 1], bp[fi2] + (r() - 0.5) * 60, bp[fi2 + 1] + 30 + r() * 30, 4, 0.6, r), ru, fl * 0.8, 1); } }
        if (a < 0.3) for (i = 0; i < 7; i++) { var an = i * 0.8976 + r(), L = c * (0.6 + r() * 0.7); boltDraw(boltPts(x, y, x + Math.cos(an) * L, y + Math.sin(an) * L * 0.8, 3, 0.7, r), ru, 1 - a / 0.3, 1); }
        if (a < 0.45) for (i = 0; i < 2 + e.p; i++) { var cx2 = x + (r() - 0.5) * Math.min(e.r * PX * 2, 160); boltDraw(boltPts(cx2, gy - 1, cx2 + (r() - 0.5) * 30, gy - 1 - r() * 6, 3, 0.8, r), ru, 0.8 * (1 - a / 0.45), 1); }
        break;
      }
      case 'holy': {
        var w = (8 + 3 * e.p) * (k < 0.1 ? oExpo(k / 0.1) : 1 - smooth((k - 0.1) / 0.6)); if (w > 0.4) streak(x, gy, x, -8, w * 1.2, w * 0.8, ru, k * 2, 0, 1);
        if (k < 0.7) for (i = 0; i < 10; i++) { var an2 = i * 0.628 + a * 1.5, r0 = c * 0.5, r1 = c * (i % 2 ? 1.4 : 2.1) * oExpo(k * 3); line(x + Math.cos(an2) * r0, y + Math.sin(an2) * r0, x + Math.cos(an2) * r1, y + Math.sin(an2) * r1, ru[i % 2 ? 2 : 1], 1 - k / 0.7); }
        break;
      }
      case 'dark': case 'void': {
        if (k < 0.18) { var ri = c * 2 * (1 - k / 0.18); ring(x, y, ri, ri * 0.85, 2, ru[2], 1); }
        else {
          var k2 = (k - 0.18) / 0.82, rs = c * (k2 < 0.25 ? oBack(k2 / 0.25) : 1 - smooth((k2 - 0.4) / 0.6)) * 0.9;
          if (rs > 1) { disc(x, y, rs + 2, ru[1], 1); disc(x, y, rs, e.el === 'void' ? ru[6] : INK, 1); ring(x, y, rs, rs, 1, ru[2], 1); }
          for (i = 0; i < 7; i++) { var an3 = i * 0.8976 + e.seed % 7, pts = [], L3 = c * (1 + 0.7 * ((i * 37) % 5) / 5) * smooth(k2 * 2.5) * (1 - smooth((k2 - 0.6) / 0.4));
            for (j = 0; j <= 6; j++) { var rr = rs + L3 * j / 6, wob = Math.sin(j * 1.3 + a * 14 + i) * 3; pts.push(x + Math.cos(an3) * rr - Math.sin(an3) * wob, y + Math.sin(an3) * rr * 0.8 + Math.cos(an3) * wob); }
            for (j = 2; j < pts.length; j += 2) tline(pts[j - 2], pts[j - 1], pts[j], pts[j + 1], j < 6 ? 2 : 1, ru[j < 6 ? 3 : 2], 1); }
          if (e.el === 'void' && k2 < 0.8) boltDraw(boltPts(x + 2, y - c * 1.6, x - 2, y + c * 0.8, 4, 0.5, rng(e.seed)), [ru[0], ru[0], ru[1], ru[2], ru[3], INK, INK], 1, 2);
        }
        break;
      }
      case 'wind': { // a whirlwind: solid arcs spinning up a funnel that widens to the top; front arcs bright and thick, back ones dark
        var fw = 1 - smooth((k - 0.55) / 0.45);
        if (fw > 0.05) for (i = 0; i < 7; i++) {
          var lv = i / 6, rx = c * (0.3 + lv * 1.1) * oExpo(k * 3), ry2 = Math.max(2, rx * 0.28), cyl = y + c * 0.7 - lv * c * 2, rot = a * (15 - lv * 5) + i * 1.3;
          for (j = 0; j < 2; j++) { var s0 = rot + j * 3.1416, px0 = null, py0 = 0;
            for (var t2 = 0; t2 <= 1.71; t2 += 0.19) { var an4 = s0 + t2, qx = x + Math.cos(an4) * rx, qy = cyl + Math.sin(an4) * ry2, fr = Math.sin(an4) > 0;
              if (px0 !== null) tline(px0, py0, qx, qy, fr && t2 < 1.2 ? 2 : 1, ru[fr ? 1 + (i % 2) : 3 + (i % 2)], fw);
              px0 = qx; py0 = qy; } }
        }
        break;
      }
      case 'water': {
        var hgt = c * 2.2 * Math.sin(Math.min(1, k * 2.2) * 3.1416); if (hgt > 1) streak(x, gy, x, gy - hgt, 5 + e.p, 2, ru, 0.5, 0, 1);
        for (i = 0; i < 3; i++) { var kr = (k - i * 0.12) / 0.6; if (kr > 0 && kr < 1) { var rw = c * (0.5 + 1.5 * kr); CH = 1; CY = gy; ring(x, gy, rw, rw * 0.22, 1, ru[1 + i], 1 - kr); CH = 0; } }
        break;
      }
      case 'arcane': default: {
        if (k < 0.6) for (i = 0; i < 8; i++) { var an5 = i * 0.7854 + a * 2, L5 = c * (i % 2 ? 1.1 : 1.9) * oExpo(k * 4) * (1 - k / 0.6); line(x, y, x + Math.cos(an5) * L5, y + Math.sin(an5) * L5, ru[i % 2 ? 2 : 0], 1); }
        if (e.el === 'ki' && k < 0.4) { var rk = c * 0.8 * (1 - k / 0.4); disc(x, y, rk, ru[3], 1); disc(x, y - rk * 0.2, rk * 0.6, ru[1], 1); }
      }
    }
  }
  // a cloud of overlapping puffs: each swells (speed sw), cools down the ramp over part pl of the blast and rises by rise x size;
  // outer puffs first, so the hot centre sits on top
  function puffs(e, a, x, y, c, ra, pl, sw, rise) {
    var rf = rng(e.seed), pf = [], n = ra.length - 1, i;
    for (i = 0; i < 9; i++) pf.push([rf() * 6.2832, i ? 0.3 + 0.7 * rf() : 0, 0.4 + 0.3 * rf(), rf() * 0.05]);
    pf.sort(function (u, v) { return v[1] - u[1]; });
    for (i = 0; i < pf.length; i++) {
      var f = pf[i], kk = (a - f[3]) / (e.d * pl); if (kk < 0 || kk > 1) continue;
      var gr = oExpo(kk * sw), px2 = x + Math.cos(f[0]) * f[1] * c * 0.75 * gr, py2 = y + Math.sin(f[0]) * f[1] * c * 0.55 * gr - c * rise * kk * kk,
        rad = c * f[2] * gr * (1 - 0.75 * smooth((kk - 0.45) / 0.55)), ci = Math.min(n - 1, Math.floor(1 + kk * (n - 1.5) + f[1] * 1.5));
      if (rad < 0.8) continue;
      disc(px2, py2, rad, ra[Math.min(n, ci + 1)], 1); disc(px2 - rad * 0.15, py2 - rad * 0.2, rad * 0.74, ra[ci], 1);
      if (ci < n - 2) disc(px2 - rad * 0.28, py2 - rad * 0.36, rad * 0.38, ra[Math.max(0, ci - 2)], 1);
    }
  }
  function iceSpikes(e, a, x, gy, ru, rr) { // spikes punch up from the ground, hold, then shatter
    var i;
    for (i = 0; i < e.sp.length; i++) {
      var s = e.sp[i], t = a - s.dl; if (t < 0) continue;
      var h = s.h * oBack(t / 0.1), x0 = x + s.x;
      if (a > e.d * 0.6) { if (!s.gone) { s.gone = 1; SA = e.al; for (var j = 0; j < 3; j++) part(e.el === 'earth' ? 'ro' : 'sh', e.x + s.x / PX, e.gy - s.h / PX * rnd(0.2, 0.8), rnd(-3, 3), -rnd(2, 6), rnd(0.4, 0.7), 2, rr, { g: 20, b: e.el === 'earth' ? 0.35 : 0, vr: rnd(-10, 10), L: e.el === 'earth' ? 0 : 1 }); } continue; }
      var tip = x0 + s.lean;
      if (e.el === 'earth') { // a rock pillar: two faces, a flat lit top, a crack
        var tw = s.w * 0.5, ty = gy - h, pk = ty - s.w * 0.6, pkx = tip + (s.x < 0 ? -tw * 0.4 : tw * 0.4); // a broken top: one corner juts up
        tri(x0 - s.w - 1, gy + 1, x0 + s.w + 1, gy + 1, tip, ty - 1, rr[6], 1); // dark rim
        tri(x0 - s.w, gy, x0, gy, tip, ty, rr[2], 1); tri(x0 - s.w, gy, tip - tw, ty, tip, ty, rr[2], 1);
        tri(x0, gy, x0 + s.w, gy, tip, ty, rr[4], 1); tri(x0 + s.w, gy, tip + tw, ty, tip, ty, rr[4], 1);
        tri(tip - tw, ty, tip + tw, ty, pkx, pk, rr[1], 1); line(tip - tw, ty, pkx, pk, rr[0], 1); line(x0 - s.w, gy, tip - tw, ty, rr[1], 1);
        line(tip - 1, ty + h * 0.3, tip + 1, ty + h * 0.55, rr[6], 1); line(tip + 1, ty + h * 0.55, tip, ty + h * 0.75, rr[6], 1); continue;
      }
      tri(x0 - s.w, gy, x0, gy, tip, gy - h, rr[1], 1); tri(x0, gy, x0 + s.w, gy, tip, gy - h, rr[3], 1);
      line(x0 - s.w, gy, tip, gy - h, rr[0], 1);
    }
  }
  function blast(x, y, r, I, al, big) { // spawns an element blast centred at (x, y) m with area radius r m
    var gy = gnd(x, y + 0.6), c = Math.round((14 + 8 * I.p) * I.sc * (big ? 1 : 0.55)), el = I.el, ru = I.ru, i, seed = Math.floor(Math.random() * 1e9);
    y = Math.min(y, gy - c / PX * 0.8); // the core sits on the ground, not in it
    var e = add({ f: fxBlast, x: x, y: y, gy: gy, r: r, c: c, el: el, ru: ru, rh: I.rh, p: I.p, d: el === 'bolt' ? 0.55 : el === 'wind' ? 0.75 : 0.65 + 0.1 * I.p, seed: seed, al: al, sp: [] });
    SA = al;
    if (el === 'ice' || el === 'earth' || el === 'nature') { // the spikes, spread over the shown core and staggered outward
      var n = el === 'earth' ? 3 + I.p : 4 + 2 * I.p, spr = Math.min(r * PX, c * 2.4);
      for (i = 0; i < n; i++) { var sx0 = (i / (n - 1) - 0.5) * 2 * spr + rnd(-4, 4), far = Math.abs(sx0) / (spr || 1);
        e.sp.push({ x: sx0, h: (el === 'nature' ? 16 : el === 'earth' ? 12 + 6 * I.p : 14 + 8 * I.p) * (1 - far * 0.55) * rnd(0.7, 1.25), w: el === 'nature' ? 2 : el === 'earth' ? 5 + I.p : 3 + (I.p > 1 ? 1 : 0), lean: sx0 * (el === 'earth' ? 0.12 : 0.25), dl: far * 0.12 }); }
    }
    var ctr = function (k, n2, v0, v1, l, s, rr, o) { burst(k, x, y, n2, v0, v1, l, s, rr, o); };
    switch (el) {
      case 'fire':
        ctr('fl', 10 + 6 * I.p, 2, 6, 0.5, 3 + I.p, RU.flame, { g: -6, dg: 4, c0: 1, cs: 7 });
        ctr('em', 8 + 5 * I.p, 3, 9, 0.7, 1, RU.flame, { g: -2, dg: 1.5, c0: 1, cs: 5 });
        for (i = 0; i < 4 + 2 * I.p; i++) part('pu', x + rnd(-0.6, 0.6), y + rnd(-0.4, 0.2), rnd(-0.6, 0.6), -rnd(0.5, 1.2), rnd(0.8, 1.3), rnd(4, 7), RU.smoke, { L: 0, dl: rnd(0.12, 0.25), c0: 1, cs: 3, dg: 1 });
        break;
      case 'ice': ctr('sh', 8 + 4 * I.p, 3, 8, 0.5, 2, ru, { g: 14, vr: 12 }); ctr('st', 5, 0.5, 2, 0.5, 2, ru, { c0: 0, cs: 2 }); break;
      case 'bolt': ctr('sp', 10 + 5 * I.p, 6, 14, 0.25, 1, ru, { dg: 4, g: 10, c0: 0, cs: 3, up: 2 }); break;
      case 'holy': for (i = 0; i < 8 + 3 * I.p; i++) part(i % 2 ? 'cr' : 'st', x + rnd(-1, 1), gy - rnd(0, 0.6), rnd(-0.5, 0.5), -rnd(2, 4), rnd(0.6, 1), i % 2 ? 2 : 3, ru, { c0: 0, cs: 3, dl: rnd(0, 0.2) }); break;
      case 'dark':
        for (i = 0; i < 14; i++) { var an = Math.random() * 6.2832, dd = rnd(1.2, 2.2); part('mo', x + Math.cos(an) * dd, y + Math.sin(an) * dd, -Math.cos(an) * dd / 0.18, -Math.sin(an) * dd / 0.18, 0.18, 2, ru, { c0: 2, cs: -2 }); }
        ctr('wi', 8 + 3 * I.p, 0.5, 2, 0.8, 2, ru, { c0: 2, cs: 4, up: 1, dl: 0.15 });
        break;
      case 'void': for (i = 0; i < 18; i++) { var an2 = Math.random() * 6.2832, d2 = rnd(1, 2.2); part('mo', x + Math.cos(an2) * d2, y + Math.sin(an2) * d2, -Math.sin(an2) * 6 - Math.cos(an2) * 4, Math.cos(an2) * 6 - Math.sin(an2) * 4, 0.4, Math.random() < 0.3 ? 2 : 1, ru, { c0: 0, cs: 5 }); } break;
      case 'poison':
        for (i = 0; i < 8 + 3 * I.p; i++) part('pu', x + rnd(-0.8, 0.8), y + rnd(-0.3, 0.4), rnd(-1.5, 1.5), -rnd(0.2, 0.8), rnd(0.8, 1.2), rnd(4, 7), RU.poison, { c0: 2, cs: 4, dg: 2 });
        ctr('bu', 8, 0.5, 2, 0.8, 2, ru, { c0: 1, cs: 3, up: 1.2 }); ctr('dr', 6, 2, 5, 0.6, 1, ru, { g: 16, b: 1, up: 3 });
        break;
      case 'wind': for (i = 0; i < 14; i++) { var a3 = Math.random() * 6.2832; part('lf', x + Math.cos(a3), y + rnd(-1, 0.6), -Math.sin(a3) * 6, -rnd(2, 5), rnd(0.5, 0.8), 1, RU.nature, { dg: 1 }); part('ln', x + rnd(-1, 1), y + rnd(-1, 0.6), (Math.random() < 0.5 ? -1 : 1) * rnd(8, 14), 0, 0.2, 4, ru, { c0: 1, cs: 3, dl: rnd(0, 0.3) }); } break;
      case 'earth':
        ctr('ro', 8 + 3 * I.p, 3, 8, 0.9, 3, ru, { g: 24, b: 0.35, L: 0, up: 4 });
        for (i = 0; i < 8; i++) { var s2 = i % 2 ? 1 : -1; part('pu', x + s2 * rnd(0.2, 1), gy - 0.2, s2 * rnd(2, 5), -rnd(0, 0.5), rnd(0.6, 0.9), rnd(4, 6), RU.earth, { L: 0, dg: 2.5, c0: 2, cs: 3 }); }
        break;
      case 'water': ctr('dr', 14 + 4 * I.p, 3, 7, 0.8, 1, ru, { g: 18, b: 1, up: 5 }); break;
      case 'blood': ctr('dr', 14 + 4 * I.p, 3, 8, 0.7, 1, ru, { g: 20, b: 1, up: 3 }); ctr('sp', 6, 4, 9, 0.2, 1, ru, { dg: 4, c0: 0, cs: 3 }); break;
      case 'nature': ctr('lf', 12 + 3 * I.p, 2, 6, 0.9, 1, ru, { g: 2, dg: 2, up: 2 }); break;
      case 'arcane': ctr('st', 6 + 2 * I.p, 1, 4, 0.5, 3, ru, { c0: 0, cs: 3 }); ctr('ru', 4 + I.p, 0.3, 1, 0.8, 1, ru, { c0: 1, cs: 2, up: 1.4 }); break;
      case 'ki': ctr('fl', 8 + 4 * I.p, 2, 6, 0.4, 3, RU.ki, { g: -5, dg: 4, c0: 1, cs: 5 }); ctr('sp', 8, 5, 12, 0.25, 1, RU.hot, { dg: 3, c0: 0, cs: 4 }); break;
      case 'shadow': ctr('wi', 10, 0.5, 2.5, 0.7, 2, ru, { c0: 2, cs: 4, up: 0.8 }); ctr('sp', 8, 5, 12, 0.25, 1, ru, { dg: 3, c0: 0, cs: 3 }); break;
      default: ctr('sp', 10 + 3 * I.p, 5, 12, 0.25, 1, ru, { dg: 3, c0: 0, cs: 3 }); ctr('mo', 6, 1, 4, 0.5, 2, ru, { c0: 0, cs: 4, dg: 2 });
    }
    if (big !== false) for (i = 0; i < 4; i++) { var sd = i % 2 ? 1 : -1; part('pu', x + sd * rnd(0.2, 0.6), gy - 0.15, sd * rnd(2, 4), -rnd(0, 0.5), rnd(0.4, 0.6), rnd(3, 5), RU.smoke, { L: 0, dg: 3, c0: 1, cs: 3 }); }
    return e;
  }

  // ---------------- signature finishers: each skill's own closing shape, in its job's accent ----------------
  var FD = { cross: 0.5, petals: 0.7, shards: 0.55, spiral: 0.65, sigil: 0.75, rain: 0.75, wave: 0.6, xcut: 0.5, claw: 0.5, halo: 0.85, comet: 0.8, gate: 0.9, fan: 0.5, target: 0.7, pulse: 0.65, glyphs: 0.75 };
  function finish(I, x, y, dir, al, mine, s) { // spawns it centred at (x, y) m; s scales it; an ultimate's is half again as big
    if (!I.fin) return;
    var u = I.ult, c = (16 + 7 * I.p) * I.sc * (s || 1) * (u ? 1.45 : 1);
    SA = al;
    add({ f: fxFin, fin: I.fin, x: x, y: y, gy: gnd(x, y + 1), dir: dir || 1, I: I, ac: acc(I), c: c, d: (FD[I.fin] || 0.6) * (u ? 1.25 : 1), al: al, seed: Math.floor(Math.random() * 1e9), hit: {} });
    motif(I, x, y, Math.round((6 + 2 * I.p) * (u ? 2 : 1) * (s || 1)), 3 + I.p);
    if (u) { burst('sp', x, y, 16, 5, 13, 0.3, 1, acc(I), { dg: 4, c0: 0, cs: 3 }); if (mine) { R.shake(3, 0.35); R.punch(0.035, 0.6, 0.2); } }
  }
  function rainItem(rk, hx, hy, ux, uy, ra, I, a) { // one falling arrow / blade / light lance / motif, its head at (hx, hy) px
    if (rk === 'arrow') { line(hx - ux * 14, hy - uy * 14, hx, hy, RU.wood[1], a); tri(hx - uy * 2, hy + ux * 2, hx + uy * 2, hy - ux * 2, hx + ux * 4, hy + uy * 4, ra[0], a);
      line(hx - ux * 14 - uy * 2, hy - uy * 14 + ux * 2, hx - ux * 11, hy - uy * 11, ra[2], a); line(hx - ux * 14 + uy * 2, hy - uy * 14 - ux * 2, hx - ux * 11, hy - uy * 11, ra[2], a); }
    else if (rk === 'blade') { streak(hx - ux * 18, hy - uy * 18, hx, hy, 2, 0.4, ra, 0, 0, a); line(hx - ux * 18 - uy * 4, hy - uy * 18 + ux * 4, hx - ux * 18 + uy * 4, hy - uy * 18 - ux * 4, RU.gold[3], a); line(hx - ux * 18, hy - uy * 18, hx - ux * 23, hy - uy * 23, RU.wood[2], a); }
    else if (rk === 'lance') { streak(hx - ux * 30, hy - uy * 30, hx, hy, 0.3, 2.4, ra, 0, 1.5, a); blk(hx, hy, 2, ra[0], a); }
    else { line(hx - ux * 12, hy - uy * 12, hx, hy, ra[2], a * 0.6); if (SPR[I.mo]) sprite(I.mo, hx, hy, ra, 0, a, false, 0); else blk(hx, hy, 2, ra[0], a); }
  }
  function fxFin(e, a, ly) {
    var k = Math.min(1, a / e.d), x = X(e.x), y = Y(e.y), gy = Y(e.gy), c = e.c, I = e.I, ac = e.ac, ah = ach(I), ru = I.ru, dir = e.dir, v = I.v || 0, r = rng(e.seed), i, j, an;
    AL = e.al; SA = e.al;
    if (ly === 0) { lit(ah[2], c * 2 + 40, x, y, 0.8 * (1 - k)); if (e.fin !== 'halo') return; }
    switch (e.fin) {
      case 'cross': { // a lens-flare plus with a thin X; a ring races out
        var cg1 = oExpo(Math.min(1, k / 0.1)), cfd = 1 - smooth((k - 0.2) / 0.8), cL = c * (0.9 + 1.5 * cg1), cw = (2.2 + 0.7 * I.p) * cfd * (I.ult ? 1.4 : 1);
        if (cw > 0.35) { streak(x - cL, y, x, y, 0.3, cw, ac, 0, 1.5, 1); streak(x + cL, y, x, y, 0.3, cw, ac, 0, 1.5, 1); streak(x, y - cL * 0.7, x, y, 0.3, cw * 0.8, ac, 0, 1.5, 1); streak(x, y + cL * 0.7, x, y, 0.3, cw * 0.8, ac, 0, 1.5, 1); }
        var cdl = cL * 0.36 * cfd; if (cdl > 2) { line(x - cdl, y - cdl, x + cdl, y + cdl, ac[1], 1); line(x - cdl, y + cdl, x + cdl, y - cdl, ac[1], 1); }
        if (k < 0.16) disc(x, y, c * 0.34 * (1 - k / 0.16), ac[0], 1);
        var crc = c * (0.3 + 1.2 * oExpo(k * 1.8)); ring(x, y, crc, crc, Math.max(1, 2.5 * (1 - k)), ru[1 + Math.floor(k * 4)], 1 - k);
        glow(ah[1], c * 1.2, x, y, cfd); break;
      }
      case 'petals': { // a flower blooms open and turns, then its petals fly off
        var np = 5 + v % 4, pop = oBack(Math.min(1, k / 0.28)), prt = e.seed % 7 + a * 1.6 * dir, pfd = 1 - smooth((k - 0.55) / 0.3);
        if (pfd > 0.02) for (i = 0; i < np; i++) {
          an = prt + i * 6.2832 / np; var pcs = Math.cos(an), psn = Math.sin(an), pL = c * 1.05 * pop, pw = (2.5 + 0.6 * I.p) * pop, pmx = x + pcs * pL * 0.55, pmy = y + psn * pL * 0.55, pa = aci(e, i);
          if (pL > 4) { streak(x + pcs * pL, y + psn * pL, pmx, pmy, 0.4, pw, pa, 1, 1, pfd); streak(x + pcs * 3, y + psn * 3, pmx, pmy, 0.6, pw, pa, 1, 0.5, pfd); }
        }
        if (k < 0.6) { disc(x, y, 3 + I.p * (1 - k), RU.gold[2], 1); disc(x - 1, y - 1, 1.5, RU.gold[0], 1); }
        if (k > 0.55 && !e.hit.p) { e.hit.p = 1; for (i = 0; i < np * 2; i++) { an = prt + i * 3.1416 / np; part('pe', e.x + Math.cos(an) * c / PX, e.y + Math.sin(an) * c / PX, Math.cos(an) * rnd(2, 5), Math.sin(an) * rnd(2, 5) - 1, rnd(0.6, 1), 1, aci(e, i), { g: 2.5, dg: 2.5, vr: rnd(-9, 9), c0: 0, cs: 2 }); } }
        glow(ah[2], c * 1.3, x, y, 0.6 * pfd); break;
      }
      case 'shards': { // crystal shards burst out of the point, turn, and shatter
        var ns = 6 + v, sd = c * (0.25 + 1.05 * oExpo(k * 2.2));
        if (k < 0.72) for (i = 0; i < ns; i++) {
          an = i * 6.2832 / ns + r() * 0.5 + a * 0.6; var sL = c * (0.45 + 0.35 * r()) * (1 - k * 0.4), hw = 1.6 + 0.5 * I.p, scs = Math.cos(an), ssn = Math.sin(an), sbx = x + scs * sd, sby = y + ssn * sd, stx = sbx + scs * sL, sty = sby + ssn * sL, sa = aci(e, i);
          tri(sbx - ssn * hw, sby + scs * hw, stx, sty, sbx, sby, sa[1], 1); tri(sbx + ssn * hw, sby - scs * hw, stx, sty, sbx, sby, sa[3], 1);
          tri(sbx - ssn * hw, sby + scs * hw, sbx + ssn * hw, sby - scs * hw, sbx - scs * sL * 0.3, sby - ssn * sL * 0.3, sa[4], 1); line(sbx - ssn * hw, sby + scs * hw, stx, sty, sa[0], 1);
        } else if (!e.hit.s) { e.hit.s = 1; for (i = 0; i < ns * 2; i++) { an = Math.random() * 6.2832; part('sh', e.x + Math.cos(an) * sd / PX, e.y + Math.sin(an) * sd / PX, Math.cos(an) * rnd(2, 6), Math.sin(an) * rnd(2, 6), rnd(0.35, 0.6), 2, aci(e, i), { g: 10, vr: rnd(-14, 14) }); } }
        if (k < 0.12) disc(x, y, c * 0.3, ac[0], 1);
        glow(ah[2], c * 1.2, x, y, 0.7 * (1 - k)); break;
      }
      case 'spiral': { // galaxy arms wind in, then collapse into a flash
        var na = 2 + v % 3, sq2 = 1 - oCub(Math.min(1, k / 0.75)), spn = a * 9 * dir;
        if (k < 0.78) for (j = 0; j < na; j++) { var sa2 = aci(e, j); for (i = 0; i <= 18; i++) { var t3 = i / 18, rr3 = c * (0.15 + 1.5 * t3) * (0.25 + 0.75 * sq2), an3 = spn + j * 6.2832 / na + t3 * 3.6 * dir; blk(x + Math.cos(an3) * rr3, y + Math.sin(an3) * rr3 * 0.85, t3 < 0.45 ? 2 : 1, sa2[Math.min(5, Math.floor(t3 * 5))], 1 - t3 * 0.3); } }
        if (k > 0.7) { var kf = (k - 0.7) / 0.3, rf = c * (0.4 + 1.3 * oExpo(kf * 2)); disc(x, y, c * 0.45 * (1 - kf), ac[0], 1); ring(x, y, rf, rf * 0.9, Math.max(1, 3 * (1 - kf)), ac[1 + Math.floor(kf * 4)], 1 - kf); star(x, y, c * 0.8 * (1 - kf), ac[0], 1); if (!e.hit.f) { e.hit.f = 1; motif(I, e.x, e.y, 6, 4); } }
        else disc(x, y, 2 + I.p, ac[1], 1);
        glow(ah[2], c * 1.3, x, y, 0.6 * (k > 0.7 ? 1 - (k - 0.7) / 0.3 : 0.6 + k * 0.5)); break;
      }
      case 'sigil': { // an upright magic circle: rings, the job's star, turning runes; it blazes and swells away
        var gs = oBack(Math.min(1, k / 0.2)), ex = k > 0.7 ? (k - 0.7) / 0.3 : 0, R2 = c * 1.1 * gs * (1 + ex * 0.6), sfa = 1 - ex, srt = a * 1.4 * dir, nv = 5 + v % 4, stp = nv >= 7 ? 3 : 2;
        if (R2 > 2) {
          ring(x, y, R2, R2, 2, ac[ex > 0 ? 0 : 1], sfa); ring(x, y, R2 * 0.84, R2 * 0.84, 1, ru[2], sfa); ring(x, y, R2 * 0.34, R2 * 0.34, 1, ac[2], sfa);
          for (i = 0; i < nv; i++) { var sa0 = srt + i * 6.2832 / nv, sa1 = srt + (i + stp) * 6.2832 / nv; line(x + Math.cos(sa0) * R2 * 0.8, y + Math.sin(sa0) * R2 * 0.8, x + Math.cos(sa1) * R2 * 0.8, y + Math.sin(sa1) * R2 * 0.8, ru[1], sfa); }
          for (i = 0; i < 8; i++) { an = -srt * 0.7 + i * 0.7854; rune(i + e.seed % 5, x + Math.cos(an) * R2 * 0.92, y + Math.sin(an) * R2 * 0.92, ac[0], sfa); }
        }
        if (ex > 0 && ex < 0.3) disc(x, y, R2 * 0.3 * (1 - ex / 0.3), ac[0], 1);
        glow(ah[2], R2 * 1.1, x, y, 0.5 * sfa); break;
      }
      case 'rain': { // arrows / blades / light lances / the motif rain down over the spot and stick in the ground
        var nr = Math.round((7 + 2 * I.p) * (I.ult ? 1.5 : 1) * (low ? 0.6 : 1)), rk = RAIN[I.fam] || 'mo', sw = c * 1.7, fall = 0.16, sl2 = dir * 22;
        for (i = 0; i < nr; i++) {
          var xi = x + (r() * 2 - 1) * sw, t0 = r() * 0.3 * e.d / 0.75, top = gy - 110 - r() * 50, ra = aci(e, i), tl3 = a - t0;
          if (tl3 < 0) continue;
          var ux3 = sl2, uy3 = gy - top, l3 = Math.sqrt(ux3 * ux3 + uy3 * uy3); ux3 /= l3; uy3 /= l3;
          if (tl3 < fall) { var q3 = tl3 / fall; rainItem(rk, xi - sl2 * (1 - q3), top + (gy - top) * q3, ux3, uy3, ra, I, 1); continue; }
          var q4 = (tl3 - fall) / 0.22;
          if (rk === 'arrow' || rk === 'blade') rainItem(rk, xi, gy + 3, ux3, uy3, ra, I, Math.max(0, 1 - smooth((k - 0.7) / 0.3))); // stuck in the ground
          if (q4 < 1) { var rq = 3 + 12 * oExpo(q4); ring(xi, gy, rq, rq * 0.3, 1, ra[1], 1 - q4); star(xi, gy - 2, 6 * (1 - q4), ra[0], 1); }
          if (!e.hit[i]) { e.hit[i] = 1; burst('sp', (xi + R.cam.x) / PX, e.gy - 0.05, 3, 2, 6, 0.2, 1, ra, { dg: 3, c0: 0, cs: 3, up: 2 }); }
        }
        glow(ah[2], c * 1.5, x, gy - 20, 0.4 * (1 - k)); break;
      }
      case 'wave': { // a crescent of force runs along the ground, kicking up rocks and dust
        var wtr = oCub(Math.min(1, k / 0.7)), xw = x + dir * c * 2.6 * wtr, hgt = c * (1.25 - 0.35 * wtr) * (1 - smooth((k - 0.6) / 0.4));
        if (hgt > 2) for (j = 2; j >= 0; j--) { var hj = hgt * (1 - j * 0.22); if (hj >= 2) crescent(xw - dir * (j * 9 + hj * 0.9), gy, hj, hj * 0.38, -1.95, 0.05, 0, 1, 1, 0, dir, 0, j ? ru : aci(e, 0), j * 1.3, 1 - j * 0.25); }
        if (hgt > 2 && Math.random() < 0.6) { var wx = (xw + R.cam.x) / PX; part('ro', wx, e.gy - 0.1, dir * rnd(1, 4), -rnd(3, 7), rnd(0.4, 0.7), 2, RU.earth, { g: 22, b: 0.3, L: 0 }); part('pu', wx - dir * 0.3, e.gy - 0.1, -dir * rnd(0.5, 1.5), -rnd(0.2, 0.8), 0.5, 3, RU.smoke, { L: 0, dg: 3, c0: 1, cs: 3 }); }
        glow(ah[2], hgt + 10, xw, gy - hgt * 0.5, 0.6 * (1 - k)); break;
      }
      case 'xcut': { // two cuts cross and flash, then each splits in two that slide apart
        var xs = c * 1.05, xw2 = (2.4 + 0.6 * I.p) * (I.ult ? 1.3 : 1), xsp = k > 0.32 ? (k - 0.32) / 0.68 : 0, xfo = 1 - smooth(xsp), xoff = xsp * c * 0.5;
        for (j = 0; j < 2; j++) {
          var ej = Math.min(1, Math.max(0, (a - j * 0.07) / 0.07)); if (ej <= 0) continue;
          var sg2 = j ? -1 : 1, xax = x - xs * dir, xay = y - xs * sg2, xbx = x + xs * dir, xby = y + xs * sg2, xmx = xax + (xbx - xax) * ej, xmy = xay + (xby - xay) * ej;
          var xdx = xbx - xax, xdy = xby - xay, xl = Math.sqrt(xdx * xdx + xdy * xdy), xnx = -xdy / xl, xny = xdx / xl;
          if (!xsp) { var xcx = (xax + xmx) / 2, xcy = (xay + xmy) / 2; streak(xax, xay, xcx, xcy, 0.3, xw2, ac, 0, 0, 1); streak(xmx, xmy, xcx, xcy, 0.3, xw2, ac, 0, 0, 1); }
          else if (xfo > 0.05) for (var s3 = -1; s3 <= 1; s3 += 2) { var xox = xnx * xoff * s3, xoy = xny * xoff * s3, xcx2 = x + xox, xcy2 = y + xoy; streak(xax + xox, xay + xoy, xcx2, xcy2, 0.3, xw2 * 0.7 * xfo + 0.3, ac, xsp * 2, 0, 1); streak(xbx + xox, xby + xoy, xcx2, xcy2, 0.3, xw2 * 0.7 * xfo + 0.3, ac, xsp * 2, 0, 1); }
        }
        if (a > 0.12 && a < 0.24) { disc(x, y, c * 0.3, ac[0], 1); star(x, y, c * 0.9, ac[0], 1); }
        if (a > 0.12 && !e.hit.x) { e.hit.x = 1; burst('sp', e.x, e.y, 10 + 2 * I.p, 5, 12, 0.25, 1, ac, { dg: 4, c0: 0, cs: 3 }); }
        glow(ah[1], c * 1.2, x, y, 0.7 * xfo); break;
      }
      case 'claw': { // three ragged gashes rake down across the spot, one after another
        var gp = 6 + I.p * 1.5, cL2 = c * 1.15, cw2 = (1.8 + 0.5 * I.p) * (I.ult ? 1.3 : 1), cfo = 1 - smooth((k - 0.45) / 0.55);
        for (j = 0; j < 3; j++) {
          var ej4 = Math.min(1, Math.max(0, (a - j * 0.035) / 0.08)); if (ej4 <= 0 || cfo < 0.03) continue;
          var o4 = (j - 1) * gp, ax4 = x - dir * cL2 * 0.55 + o4, ay4 = y - cL2 * 0.8, bx4 = x + dir * cL2 * 0.55 + o4, by4 = y + cL2 * 0.8, mx4 = (ax4 + bx4) / 2 - dir * 5, my4 = (ay4 + by4) / 2 + 2, cc4 = aci(e, j), ww4 = cw2 * cfo;
          if (ej4 < 0.5) { var qq = ej4 * 2; streak(ax4, ay4, ax4 + (mx4 - ax4) * qq, ay4 + (my4 - ay4) * qq, 0.3, ww4 * qq + 0.3, cc4, 0, 0, 1); }
          else { var q2 = (ej4 - 0.5) * 2; streak(ax4, ay4, mx4, my4, 0.3, ww4, cc4, 0, 0, 1); streak(mx4 + (bx4 - mx4) * q2, my4 + (by4 - my4) * q2, mx4, my4, 0.3, ww4, cc4, 0, 0, 1); }
          if (ej4 >= 1 && !e.hit[j]) { e.hit[j] = 1; burst('sp', (mx4 + R.cam.x) / PX, (my4 + R.cam.y) / PX, 5, 3, 8, 0.2, 1, cc4, { dg: 4, c0: 0, cs: 3 }); }
        }
        glow(ah[2], c, x, y, 0.6 * cfo); break;
      }
      case 'halo': { // flat rings stack up and rise round the spot (far halves behind it), a faint column of light between them
        var nh = 3 + (I.ult ? 1 : 0), hfo = 1 - smooth((k - 0.6) / 0.4);
        CH = ly ? 1 : -1;
        for (j = 0; j < nh; j++) { var kj = Math.min(1, Math.max(0, (a - j * 0.07) / 0.35)); if (kj <= 0) continue; var hy5 = gy - (j + 0.4) * c * 0.42 * oCub(kj), rx5 = c * (1.05 - j * 0.14) * oBack(Math.min(1, kj * 2)); CY = hy5; ring(x, hy5, rx5, rx5 * 0.26, j ? 1 : 2, aci(e, j)[1 + j % 2], hfo); }
        CH = 0;
        if (ly === 0) break;
        var wc = (3 + I.p) * hfo * Math.min(1, k * 5); if (wc > 0.4) streak(x, gy, x, gy - c * 1.9, wc, wc * 0.4, ac, 1.2, 0, 0.55);
        if (Math.random() < 0.5) motif(I, e.x + rnd(-0.6, 0.6), e.gy - rnd(0, 1), 1, 1, { g: -3 });
        glow(ah[2], c, x, gy - c * 0.8, 0.5 * hfo); break;
      }
      case 'comet': { // a comet streaks in from the sky behind and bursts on the spot
        var ctt = 0.28, sx5 = x - dir * c * 3.4, sy5 = y - c * 3.6;
        if (a < ctt) { var q5 = a / ctt; q5 *= q5; var hx5 = sx5 + (x - sx5) * q5, hy5 = sy5 + (y - sy5) * q5, tln = Math.min(1, q5 + 0.25);
          streak(hx5 - (x - sx5) * 0.35 * tln, hy5 - (y - sy5) * 0.35 * tln, hx5, hy5, 0.3, 4 + I.p, ac, 0.5, 2, 1); orb(hx5, hy5, 3 + I.p * 0.7, ac, 1); glow(ah[1], 18, hx5, hy5, 0.9);
          if (Math.random() < 0.7) motif(I, (hx5 + R.cam.x) / PX, (hy5 + R.cam.y) / PX, 1, 1); }
        else { var kc = (a - ctt) / (e.d - ctt), rcm = c * (0.4 + 1.4 * oExpo(kc * 1.6));
          if (!e.hit.c) { e.hit.c = 1; burst('sp', e.x, e.y, 14 + 3 * I.p, 5, 13, 0.3, 1, ac, { dg: 3, c0: 0, cs: 3 }); burst('ro', e.x, e.gy - 0.1, 6, 2, 6, 0.6, 2, RU.earth, { g: 22, b: 0.3, L: 0, up: 4 }); }
          if (kc < 0.18) disc(x, y, c * 0.5 * (1 - kc / 0.18), ac[0], 1);
          ring(x, y, rcm, rcm * 0.9, Math.max(1, 3 * (1 - kc)), ac[1 + Math.floor(kc * 4)], 1 - kc); star(x, y, c * 1.1 * (1 - kc), ac[0], 1); glow(ah[1], c * 1.4, x, y, 1 - kc); }
        break;
      }
      case 'gate': { // an upright portal tears open on the spot, swirls, spits the motif, and snaps shut
        var gop = k < 0.75 ? oBack(Math.min(1, k / 0.18)) : 1 - smooth((k - 0.75) / 0.25), gry = c * 1.25 * gop, grx = c * 0.5 * (k < 0.75 ? oExpo(Math.min(1, Math.max(0, (k - 0.06) / 0.2))) : 1 - smooth((k - 0.75) / 0.15));
        if (grx >= 1 && gry >= 2) { ell(x, y, Math.round(grx + 2), gry + 2, ac[3], 1); ell(x, y, Math.round(grx), gry, I.el === 'holy' ? ac[1] : INK, 1);
          for (i = 0; i < 10; i++) { var t6 = (i / 10 + a * 1.2) % 1, rr6 = 1 - t6, an6 = i * 2.4 + a * 7 * dir + t6 * 4; blk(x + Math.cos(an6) * grx * rr6 * 0.9, y + Math.sin(an6) * gry * rr6 * 0.9, rr6 > 0.6 ? 2 : 1, ac[Math.floor(t6 * 4)], 1); }
          ring(x, y, grx, gry, 2, ac[1], 1); ring(x, y, grx + 3, gry + 3, 1, ru[2], 0.8); }
        if (k > 0.15 && k < 0.75 && Math.random() < 0.5) motif(I, e.x, e.y + rnd(-0.6, 0.6) * c / PX, 1, 3);
        glow(ah[2], c * 1.1, x, y, 0.6 * gop); break;
      }
      case 'fan': { // rays fan out forward one after another
        var nf = 5 + v % 3, fox = x - dir * c * 0.5;
        for (i = 0; i < nf; i++) { var ti = a - i * 0.025; if (ti <= 0) continue; var fki = ti / (e.d - i * 0.025), an7 = (i / (nf - 1) - 0.5) * 1.3, fcs = Math.cos(an7) * dir, fsn = Math.sin(an7), fL = c * 2.3 * oExpo(ti / 0.12), fw = (1.6 + 0.4 * I.p) * (1 - smooth(fki)), ftx = fox + fcs * fL, fty = y + fsn * fL, fmx = fox + fcs * fL * 0.62, fmy = y + fsn * fL * 0.62, fr = i % 2 ? ru : aci(e, i);
          if (fw > 0.3 && fL > 3) { streak(fox, y, fmx, fmy, 0.4, fw, fr, 0, 0, 1); streak(ftx, fty, fmx, fmy, 0.3, fw, fr, 0, 0.5, 1); star(ftx, fty, 3 + I.p * (1 - fki), fr[0], 1); } }
        if (k < 0.2) disc(fox, y, 4 * (1 - k / 0.2) + 1, ac[0], 1);
        glow(ah[2], c * 1.4, x + dir * c * 0.6, y, 0.6 * (1 - k)); break;
      }
      case 'target': { // a reticle closes in and locks on, then the spot flashes
        var lt = 0.22, q7 = Math.min(1, a / lt), R7 = c * (2 - 1.3 * oCub(q7)), rt7 = (1 - oCub(q7)) * 2.2 * dir, tfo = a < lt ? 1 : 1 - smooth((a - lt) / (e.d - lt) * 1.6), col7 = a >= lt && a < lt + 0.06 ? ac[0] : ac[2];
        if (tfo > 0.02) { ring(x, y, R7, R7, 1, col7, tfo);
          for (i = 0; i < 4; i++) { an = rt7 + i * 1.5708; tline(x + Math.cos(an) * R7 * 1.3, y + Math.sin(an) * R7 * 1.3, x + Math.cos(an) * R7 * 0.62, y + Math.sin(an) * R7 * 0.62, 1, col7, tfo);
            var txx = i % 2 ? 1 : -1, tyy = i < 2 ? -1 : 1, px8 = x + txx * R7 * 1.1, py8 = y + tyy * R7 * 1.1; line(px8, py8, px8 - txx * 6, py8, ac[1], tfo); line(px8, py8, px8, py8 - tyy * 6, ac[1], tfo); }
          blk(x, y, 1, ac[0], tfo); }
        if (a >= lt) { var kt = (a - lt) / (e.d - lt), Lt = c * 1.6 * (1 - kt), wt = 2 * (1 - kt) + 0.4;
          if (!e.hit.t) { e.hit.t = 1; burst('sp', e.x, e.y, 10 + 2 * I.p, 5, 12, 0.25, 1, ac, { dg: 4, c0: 0, cs: 3 }); }
          if (kt < 0.2) disc(x, y, c * 0.45 * (1 - kt / 0.2), ac[0], 1);
          if (Lt > 2) { streak(x - Lt, y, x, y, 0.3, wt, ac, 0, 1.5, 1); streak(x + Lt, y, x, y, 0.3, wt, ac, 0, 1.5, 1); streak(x, y - Lt, x, y, 0.3, wt, ac, 0, 1.5, 1); streak(x, y + Lt, x, y, 0.3, wt, ac, 0, 1.5, 1); }
          glow(ah[1], c * 1.2, x, y, 1 - kt); }
        break;
      }
      case 'pulse': { // rings pulse out of the spot, the motif riding each ring
        var hasS = !!SPR[I.mo], nm = 6 + v % 3;
        for (j = 0; j < 3; j++) { var kp = (a - j * 0.09) / (e.d * 0.75); if (kp <= 0 || kp >= 1) continue; var rp = c * (0.3 + 1.5 * oExpo(kp * 1.5)), cp = aci(e, j);
          ring(x, y, rp, rp * 0.92, Math.max(1, 2.5 * (1 - kp)), cp[1 + j], 1 - kp);
          for (i = 0; i < nm; i++) { an = i * 6.2832 / nm + a * 1.5 * (j % 2 ? -1 : 1) * dir; var mxp = x + Math.cos(an) * rp, myp = y + Math.sin(an) * rp * 0.92; if (hasS) sprite(I.mo, mxp, myp, cp, Math.floor(kp * 2), 1 - kp, false, 0); else blk(mxp, myp, 2, cp[0], 1 - kp); } }
        if (k < 0.15) disc(x, y, c * 0.35 * (1 - k / 0.15), ac[0], 1);
        glow(ah[2], c * 1.3, x, y, 0.6 * (1 - k)); break;
      }
      case 'glyphs': { // runes (or pages, or notes) orbit in, converge and flare
        var gcv = Math.min(1, k / 0.6), rg = c * 1.6 * (1 - oCub(gcv)) + 3, gk = I.mo === 'pg' || I.mo === 'no' ? I.mo : 'ru';
        if (k < 0.6) for (i = 0; i < 8; i++) { an = i * 0.7854 + a * 5 * dir * (0.5 + gcv); var ggx = x + Math.cos(an) * rg, ggy = y + Math.sin(an) * rg * 0.8, cg2 = aci(e, i);
          if (gk === 'pg') sprite('pg', ggx, ggy, cg2, 0, 1, false, 0); else if (gk === 'no') glyph(NOTE, 4, 6, ggx - 2, ggy - 3, cg2[1], 1); else { rune(i + e.seed % 8, ggx, ggy + 1, cg2[5], 1); rune(i + e.seed % 8, ggx, ggy, cg2[0], 1); } }
        else { var kg = (k - 0.6) / 0.4, rgl = c * (0.3 + 1.3 * oExpo(kg * 2));
          if (!e.hit.g) { e.hit.g = 1; for (i = 0; i < 10; i++) { an = i * 0.628; part(gk, e.x, e.y, Math.cos(an) * 4, Math.sin(an) * 4, 0.6, 1, aci(e, i), { dg: 3, c0: 0, cs: 2, vr: rnd(-6, 6) }); } }
          if (kg < 0.25) disc(x, y, c * 0.4 * (1 - kg / 0.25), ac[0], 1);
          ring(x, y, rgl, rgl * 0.9, 2, ac[1 + Math.floor(kg * 4)], 1 - kg); star(x, y, c * (1 - kg), ac[0], 1); }
        glow(ah[2], c * 1.2, x, y, 0.6 * (1 - k * 0.6)); break;
      }
    }
  }
  // an ultimate: the family crest in an upright ring above the caster while it charges, then it bursts into the motif
  function fxEmblem(e, a, ly) {
    if (ly !== 1) return;
    who(e);
    var I = e.I, ac = acc(I, 0), EY = 4.1, x = X(e.x), y = Y(e.y - EY), bt = e.cd + 0.3, fo = a < bt ? 1 : Math.max(0, 1 - (a - bt) / (e.d - bt)), R0 = (13 + I.p) * oBack(Math.min(1, a / 0.16)) * (a > bt ? 1 + (a - bt) * 3 : 1), i; // EY m: clear of the name tag
    AL = e.al;
    if (a < bt) { disc(x, y, Math.max(1, R0 - 2), ac[6], 1); sprite('@' + I.fam, x, y, ac, 0, Math.min(1, a / 0.2), false, 1, 2); }
    else if (!e.boom) { e.boom = 1; SA = e.al; motif(I, e.x, e.y - EY, 12, 4); burst('sp', e.x, e.y - EY, 12, 4, 10, 0.3, 1, ac, { dg: 4, c0: 0, cs: 3 }); }
    ring(x, y, R0, R0, a < bt ? 2 : 1, ac[1], fo); ring(x, y, R0 + 3, R0 + 3, 1, ac[3], fo * 0.8);
    for (i = 0; i < 4; i++) { var an = a * 2.4 + i * 1.5708; blk(x + Math.cos(an) * (R0 + 3), y + Math.sin(an) * (R0 + 3), 2, ac[0], fo); }
    if (a >= bt && a < bt + 0.08) disc(x, y, R0 * 0.8, ac[0], 1);
    glow(ach(I)[2], R0 * 1.6, x, y, 0.6 * fo);
  }
  function fxSprout(e, a, ly) { // sprouts push up out of the turned soil, unfurl and bloom
    if (ly !== 1) return;
    var k = a / e.d, x = X(e.x), gy = Y(e.y), r = rng(e.seed), fo = 1 - smooth((k - 0.75) / 0.25), ac = acc(e.I, 0), i;
    AL = e.al; dirty(x - e.n * 4 - 8, gy - 22, x + e.n * 4 + 8, gy + 1);
    for (i = 0; i < e.n; i++) {
      var sx = x + Math.round((i - (e.n - 1) / 2) * 7 + (r() - 0.5) * 4), dl = r() * 0.25, h = Math.round((6 + r() * 7) * oBack(Math.min(1, Math.max(0, (a - dl) / 0.3)))), lean = i % 2 ? 1 : -1;
      if (h < 1) continue;
      line(sx, gy, sx + (h > 4 ? lean : 0), gy - h, RU.nature[3], fo);
      if (h > 3) { pp(sx - 1, gy - h + 2, RU.nature[2], fo); pp(sx + 1, gy - h + 3, RU.nature[2], fo); pp(sx - 2, gy - h + 1, RU.nature[1], fo); pp(sx + 2, gy - h + 2, RU.nature[1], fo); }
      if (a > dl + 0.35) { blk(sx + lean, gy - h - 1, a > dl + 0.45 ? 3 : 1, ac[2], fo); pp(sx + lean, gy - h - 1, RU.gold[1], fo); }
    }
  }
  function fxWaves(e, a, ly) { // sound waves rolling out to both sides
    if (ly !== 1) return;
    var x = X(e.x), y = Y(e.y), i, s;
    AL = e.al;
    for (i = 0; i < 3; i++) { var k = (a - i * 0.12) / 0.45; if (k <= 0 || k >= 1) continue; var r = 6 + 34 * oExpo(k); for (s = -1; s <= 1; s += 2) crescent(x, y, r, 2, -0.7, 0.7, 0, 1, 1, 0, s, 0, e.ac, k * 2, 1 - k); }
  }
  function fxBrush(e, a, ly) { // a sweeping brush stroke in three colours
    if (ly !== 1) return;
    var k = a / e.d, x = X(e.x), y = Y(e.y), ext = oExpo(Math.min(1, k / 0.25)), fo = 1 - smooth((k - 0.4) / 0.6), cols = ['fire', 'holy', 'water'], i;
    AL = e.al;
    if (fo > 0.05) for (i = 0; i < 3; i++) streak(x, y - 4 + i * 4, x + e.dir * 70 * ext, y - 12 + i * 6, 1, 2.6, RU[cols[i]], 1, 0, fo);
  }
  function fxScan(e, a, ly) { // a survey: a scan line sweeps the ground ahead over a dot grid, then a reticle settles on a find
    if (ly !== 1) return;
    var k = a / e.d, x = X(e.x), gy = Y(e.y), dir = e.dir, W2 = 96, H2 = 44, sx = x + dir * W2 * oCub(Math.min(1, k / 0.7)), fo = 1 - smooth((k - 0.7) / 0.3), ac = e.ac, i, j;
    AL = e.al; dirty(Math.min(x, x + dir * W2) - 2, gy - H2 - 2, Math.max(x, x + dir * W2) + 2, gy + 1);
    for (j = 0; j < 5; j++) for (i = 0; i <= 8; i++) { var gx = x + dir * i * 12; if ((sx - gx) * dir >= 0) pp(gx, gy - 2 - j * 9, ac[(i + j) % 3 === 0 ? 0 : 2], fo); }
    tline(sx, gy, sx, gy - H2, 2, ac[1], fo); tline(sx - dir * 2, gy, sx - dir * 2, gy - H2, 1, ac[3], fo * 0.7);
    if (k > 0.35 && k < 0.9) { var mx = x + dir * W2 * 0.6, my = gy - 20, rr = 10 * (1.6 - 0.6 * oCub((k - 0.35) / 0.2)); ring(mx, my, rr, rr, 1, ac[0], fo);
      line(mx - rr - 3, my, mx - rr + 3, my, ac[0], fo); line(mx + rr - 3, my, mx + rr + 3, my, ac[0], fo); line(mx, my - rr - 3, mx, my - rr + 3, ac[0], fo); line(mx, my + rr - 3, mx, my + rr + 3, ac[0], fo); }
    glow(ach(e.I)[2], 30, sx, gy - H2 / 2, 0.5 * fo);
  }

  // ---------------- living zones and projectiles ----------------
  function zoneDraw(z, ly) {
    var sk = z.sk || (z.hit && z.hit.skill), I = sk ? info(sk) : plain(z.el), ru = I.ru, x = X(z.x), gw = gnd(z.x, z.y), gy = Y(gw), rx = Math.max(8, z.r * PX), ry = Math.max(4, rx * 0.22), i;
    if (x + rx < -10 || x - rx > W + 10) return;
    AL = 1; SA = 1; CH = ly ? 1 : -1; CY = gy;
    var ix = Math.ceil(rx), iy = Math.ceil(ry), ph = Math.round(now * 12); dirty(x - ix, gy - iy, x + ix, gy + iy);
    var g = z.r > 10 ? 8 : 4; // one that fills the whole view, and for minutes, is only hinted at
    for (var j = -iy + (iy - gy & g / 2 - 1); j <= iy; j += g / 2) { var wi = Math.round(rx * Math.sqrt(Math.max(0, 1 - j * j / (ry * ry)))); for (i = -wi + (-(x - wi + gy + j + ph) & g - 1); i <= wi; i += g) pp(x + i, gy + j, ru[4], 0.8); } // every other row, every fourth pixel
    ring(x, gy, rx, ry, 2, acc(I, 0)[1], 0.9); ring(x, gy, rx * 0.86, ry * 0.86, 1, ru[3], 0.7);
    for (i = 0; i < 16; i++) { var an = now * 0.8 + i * 0.3927, c = Math.cos(an), sn = Math.sin(an); line(x + c * rx * 0.88, gy + sn * ry * 0.88, x + c * rx * 0.96, gy + sn * ry * 0.96, ru[0], 0.8); }
    CH = 0;
    if (ly !== 1) return;
    glow(I.rh[2], Math.min(80, rx * 0.5), x, gy - 6, 0.35);
    if (Math.random() < ST.dt * (8 + z.r * 4)) { var px = z.x + rnd(-z.r, z.r) * 0.9; flavour(I.el, px, gw - rnd(0, 0.4), 1.2); }
    if (I.el === 'bolt' && Math.random() < 0.3) { var bx = x + rnd(-rx, rx) * 0.8; boltDraw(boltPts(bx, gy - 1, bx + rnd(-20, 20), gy - rnd(4, 14), 3, 0.8, rng(Math.random() * 1e9)), ru, 0.8, 1); }
  }
  // what a monster throws, twenty kinds. (x, y): px, (ux, uy): the way it flies. The small helpers work in its own frame: u along the flight, v across it; UP is the side of the light
  function foeShot(I, p, x, y, ux, uy) {
    var ru = I.ru, s = p.big ? 6.5 : 4.5, T = now * 20 + p.vy % 3, UP = ux >= 0 ? -1 : 1, i, j, a, w, q0, q1, cs, sn, dull = /rock|axe|ball|ink|knife|web|feather|thorn/.test(I.shot);
    function at(u, v) { return [x + ux * u - uy * v, y + uy * u + ux * v]; }
    function sp(u, v) { return [x + cs * u - sn * v, y + sn * u + cs * v]; } // the frame of what spins
    function d(u, v, r, c) { var h = at(u, v); disc(h[0], h[1], r > 1.1 && r < 1.75 ? (r < 1.4 ? 1 : 1.8) : r, c, 1); } // a disc of 3 px would be a square
    function t3(h, k, m, c) { tri(h[0], h[1], k[0], k[1], m[0], m[1], c, 1); }
    function l2(h, k, th, c, al) { tline(h[0], h[1], k[0], k[1], th, c, al == null ? 1 : al); }
    function tail(n, r, c, al) { var h = at(-n, 0); streak(h[0], h[1], x, y, 0.4, r, c || ru, 1.2, 2.2, al || 1); }
    function spin(v) { a = T * v * -UP; cs = Math.cos(a); sn = Math.sin(a); }
    switch (I.shot) {
      case 'fire': // a ball of fire, its flames torn back
        for (i = 5; i > 0; i--) d(-i * s * 0.72, Math.sin(T * 0.9 - i * 1.3) * s * (0.12 + i * 0.07), s * (1.05 - i * 0.16), RU.flame[2 + i]);
        d(0, 0, s + 1, RU.flame[5]); d(0, 0, s, RU.flame[4]); d(s * 0.2, 0, s * 0.72, RU.flame[2]); d(s * 0.35, 0, s * 0.38, RU.flame[0]); break;
      case 'shard': // ice or crystal: a lit face, a dark one, two splinters behind
        for (i = 0; i < 2; i++) { j = i ? 1 : -1; t3(at(-s * 1.9 - 1, 0), at(0, j * (s * 0.85 + 1)), at(s * 2.1 + 2, 0), ru[5]); t3(at(-s * 2.7, j * s * 1.2), at(-s * 1.7, j * s * 0.75), at(-s * 0.7, j * s * 1.1), ru[2]); }
        t3(at(-s * 1.9, 0), at(0, UP * s * 0.85), at(s * 2.1, 0), ru[1]); t3(at(-s * 1.9, 0), at(0, -UP * s * 0.85), at(s * 2.1, 0), ru[3]); t3(at(-s * 1.9, 0), at(0, UP * s * 0.85), at(0, 0), ru[2]); l2(at(-s * 0.6, 0), at(s * 1.9, 0), 1, ru[0]); break;
      case 'drop':
        tail(s * 3.8, s); for (i = 1; i < 4; i++) d(-s * (1.7 + i * 1.1), Math.sin(T * 0.5 + i * 2) * s * 0.8, 1.6 - i * 0.35, ru[1 + i]);
        d(0, 0, s + 1, ru[5]); d(0, 0, s, ru[3]); d(s * 0.1, UP * s * 0.15, s * 0.74, ru[2]); d(s * 0.2, UP * s * 0.42, s * 0.28, ru[0]); l2(at(-s * 0.5, -UP * s * 0.6), at(s * 0.45, -UP * s * 0.7), 1, ru[1]); break;
      case 'glob': // it wobbles and drips
        for (i = 4; i > 0; i--) d(-i * s * 0.9, Math.sin(T * 0.4 + i * 1.7) * s * 0.35, s * (0.62 - 0.11 * i), ru[i > 2 ? 4 : 3]);
        w = s * (0.14 + 0.12 * Math.sin(T * 0.6)); for (i = 0; i < 2; i++) { d(-w, 0, s * 0.92 + 1 - i, ru[5 - 2 * i]); d(w, 0, s * 0.92 + 1 - i, ru[5 - 2 * i]); } disc(x - s * 0.2, y - s * 0.25, s * 0.55, ru[2], 1);
        ring(x + s * 0.4, y + s * 0.25, 1.7, 1.7, 1, ru[1], 1); disc(x - s * 0.4, y - s * 0.45, 1, ru[0], 1); break;
      case 'orb': // darkness with three wisps after it
        for (j = 0; j < 3; j++) for (i = 7; i > 0; i--) d(-i * s * 0.55, Math.sin(T * 0.5 - i * 0.75 + j * 2.1) * s * (0.2 + i * 0.09), Math.max(0.7, s * 0.34 * (1 - i / 8)), ru[Math.min(5, 2 + (i >> 1))]);
        d(0, 0, s + 1.4, ru[2]); d(0, 0, s, INK); ring(x, y, s * 0.74, s * 0.74, 1, ru[4], 1); d(s * 0.25, UP * s * 0.2, s * 0.32, ru[1]); d(s * 0.3, UP * s * 0.25, 0.8, ru[0]); break;
      case 'hole': // nothing at all, and light bending round it
        tail(s * 3.4, s * 0.8); for (i = 0; i < 4; i++) { a = T * 0.35 + i * 1.5708; blk(x + Math.cos(a) * (s + 4), y + Math.sin(a) * (s + 4) * 0.8, 2, ru[1 + i % 2], 1); }
        disc(x, y, s + 1.3, ru[1], 1); disc(x, y, s, INK, 1); ring(x, y, s * 2, s * 0.6, 1, ru[2], 1); ring(x, y, s * 1.6, s * 0.4, 1, ru[0], 1); break;
      case 'star':
        tail(s * 3.6, s * 0.7); spin(0.22); for (i = 0; i < 8; i++) { w = i % 2 ? 1.15 : 2.1; a = i * 0.7854; t3(sp(Math.cos(a + 1.3) * s * 0.45, Math.sin(a + 1.3) * s * 0.45), sp(Math.cos(a - 1.3) * s * 0.45, Math.sin(a - 1.3) * s * 0.45), sp(Math.cos(a) * s * w, Math.sin(a) * s * w), ru[i % 2 ? 3 : 2]); }
        disc(x, y, s * 0.6, ru[1], 1); disc(x, y, s * 0.3, ru[0], 1); break;
      case 'gust': // blades of wind, one behind another
        for (j = 2; j >= 0; j--) { w = s * (2.1 - j * 0.4); q0 = null; for (a = -1.15; a < 1.2; a += 0.23) { q1 = at(-j * s * 1.4 + Math.cos(a) * w - w * 0.55, Math.sin(a) * w * 1.1); if (q0) { if (Math.abs(a) < 0.8) l2(q0, q1, 3, ru[3 + j]); l2(q0, q1, 1, ru[j]); } q0 = q1; } } break;
      case 'bolt':
        q0 = at(-s * 4.2, 0); q1 = at(s * 1.2, 0); boltDraw(boltPts(q0[0], q0[1], q1[0], q1[1], 3, 0.55, rng(Math.random() * 1e9)), ru, 1, p.big ? 2 : 1);
        q0 = at(rnd(-3, 0) * s, rnd(-2.4, 2.4) * s); boltDraw(boltPts(x, y, q0[0], q0[1], 2, 0.8, rng(Math.random() * 1e9)), ru, 0.8, 1); d(s * 0.6, 0, s * 0.6, ru[1]); star(q1[0], q1[1], s * 1.5, ru[0], 1); break;
      case 'rock': // tumbling, each face lit by the way it looks
        for (i = 1; i < 4; i++) { q0 = at(-s * (1.2 + i * 0.9), Math.sin(T * 0.3 + i * 2) * s * 0.7); blk(q0[0], q0[1], i > 1 ? 1 : 2, ru[3], 1); }
        spin(0.24); w = [1.2, 0.92, 1.14, 0.88, 1.18, 0.98, 1.08]; for (j = 0; j < 2; j++) for (i = 0; i < 7; i++) { var a0 = i * 0.8976, a1 = a0 + 0.8976, r0 = s * w[i] + (j ? 0 : 1.4), r1 = s * w[(i + 1) % 7] + (j ? 0 : 1.4), lx = a0 + 0.45 + a, li = -Math.cos(lx) * 0.5 - Math.sin(lx) * 0.85;
          t3([x, y], sp(Math.cos(a0) * r0, Math.sin(a0) * r0), sp(Math.cos(a1) * r1, Math.sin(a1) * r1), j ? ru[li > 0.35 ? 1 : li > -0.3 ? 3 : 4] : ru[6]); }
        l2(sp(-s * 0.3, -s * 0.5), sp(s * 0.2, s * 0.2), 1, ru[5]); l2(sp(s * 0.2, s * 0.2), sp(0, s * 0.7), 1, ru[5]); break;
      case 'thorn': // a splinter of living wood, two leaves on it
        w = 1 + 0.4 * Math.sin(T * 0.7); t3(at(-s * 1.3, 0), at(-s * 2.5, s * w), at(-s * 2.8, s * 0.2), ru[4]); t3(at(-s * 1.3, 0), at(-s * 2.5, -s * w), at(-s * 2.8, -s * 0.2), ru[2]);
        t3(at(-s * 1.8, -s * 0.55), at(-s * 1.8, s * 0.55), at(s * 2.6, 0), RU.wood[3]); t3(at(-s * 1.6, UP * s * 0.35), at(-s * 1.6, 0), at(s * 2.2, 0), RU.wood[1]); t3(at(-s * 1.6, -UP * s * 0.35), at(-s * 1.6, 0), at(s * 2.2, 0), RU.wood[2]); l2(at(s * 0.8, 0), at(s * 2.4, 0), 1, ru[1]); break;
      case 'ray': // a slug of light from a machine
        q0 = at(-s * 4, 0); q1 = at(s * 1.6, 0); streak(q0[0], q0[1], q1[0], q1[1], 0.6, s * 0.6, ru, 0, 2, 1); for (i = 0; i < 3; i++) { w = s * (0.95 - i * 0.2); l2(at(-i * s * 1.2, -w), at(-i * s * 1.2, w), 1, ru[1 + i]); } star(q1[0], q1[1], s * 1.4, ru[0], 1); break;
      case 'axe':
        tail(s * 3.6, s * 0.8, RU.steel, 0.5); spin(0.5); l2(sp(-s * 1.7, 0), sp(s * 1.5, 0), 3, INK); l2(sp(-s * 1.7, 0), sp(s * 1.5, 0), 1, RU.wood[2]);
        for (i = 0; i < 2; i++) { j = i ? 1 : -1; t3(sp(s * 0.1, 0), sp(s * 0.1 - 1, j * (s * 1.5 + 1)), sp(s * 2 + 1, j * (s * 1.35 + 1)), INK); t3(sp(s * 0.1, 0), sp(s * 2 + 1, j * (s * 1.35 + 1)), sp(s * 1.3, 0), INK); t3(sp(s * 0.4, 0), sp(s * 0.3, j * s * 1.35), sp(s * 1.8, j * s * 1.2), RU.steel[i ? 1 : 2]); t3(sp(s * 0.4, 0), sp(s * 1.8, j * s * 1.2), sp(s * 1.1, 0), RU.steel[i ? 2 : 3]); l2(sp(s * 0.3, j * s * 1.4), sp(s * 1.8, j * s * 1.25), 1, RU.steel[0]); } break;
      case 'ball': // iron, with a burning fuse
        if (Math.random() < ST.dt * 30) part('pu', p.x - ux * 0.25, p.y - uy * 0.25, rnd(-0.4, 0.4), -rnd(0.3, 0.9), rnd(0.4, 0.7), rnd(2, 3.5), RU.smoke, { L: 0, c0: 1, cs: 3, dg: 1 });
        d(0, 0, s + 1, INK); d(0, 0, s, RU.ink[5]); disc(x - s * 0.2, y - s * 0.25, s * 0.66, RU.steel[6], 1); disc(x - s * 0.3, y - s * 0.35, s * 0.36, RU.steel[5], 1); disc(x - s * 0.4, y - s * 0.45, 0.9, RU.steel[1], 1); q0 = at(-s * 1.1, UP * s * 0.8); l2([x, y - s * 0.8], q0, 1, RU.wood[1]); star(q0[0], q0[1], 2 + Math.random() * 3, RU.flame[Math.random() < 0.5 ? 1 : 3], 1); break;
      case 'ink':
        for (i = 5; i > 0; i--) d(-i * s * 0.8, Math.sin(T * 0.4 + i * 1.4) * s * 0.5, s * (0.72 - 0.11 * i), i % 2 ? INK : ru[6]);
        d(0, 0, s + 1, ru[5]); d(0, 0, s, INK); d(s * 0.1, UP * s * 0.3, s * 0.45, ru[6]); d(s * 0.2, UP * s * 0.45, s * 0.14 + 0.5, ru[1]); break;
      case 'web':
        for (i = 0; i < 3; i++) { q0 = at(0, (i - 1) * s * 0.6); for (j = 1; j < 6; j++) { q1 = at(-j * s * 0.8, (i - 1) * s * 0.6 * (1 - j * 0.12) + Math.sin(T * 0.5 + j + i * 2) * s * 0.2); l2(q0, q1, 1, RU.bone[1 + (j >> 1)]); q0 = q1; } }
        spin(0.2); disc(x, y, s + 1, RU.bone[4], 1); disc(x, y, s, RU.bone[1], 1); for (i = 0; i < 4; i++) { a = i * 0.7854; l2(sp(-Math.cos(a) * s, -Math.sin(a) * s), sp(Math.cos(a) * s, Math.sin(a) * s), 1, RU.bone[3]); } ring(x, y, s * 0.55, s * 0.55, 1, RU.bone[3], 1); break;
      case 'wisp': // a small lost face
        for (i = 5; i > 0; i--) d(-i * s * 0.72, Math.sin(T * 0.45 - i * 0.9) * s * 0.11 * i, s * (1 - i * 0.15), ru[Math.min(5, 1 + i)]);
        d(0, 0, s + 1.3, ru[3]); d(0, 0, s, ru[1]); w = -UP * s * 0.22; blk(x + w - s * 0.36, y - s * 0.12, 2, INK, 1); blk(x + w + s * 0.36, y - s * 0.12, 2, INK, 1); ell(x + w, y + s * 0.5, 1, 1 + (Math.sin(T * 0.5) > 0 ? 1 : 0), INK, 1); break;
      case 'feather':
        a = Math.sin(T * 0.35) * 0.18 + Math.atan2(uy, ux); cs = Math.cos(a); sn = Math.sin(a); t3(sp(-s * 1.9 - 1, 0), sp(-s * 0.7, -s * 0.8 - 1), sp(s * 2.2 + 1, 0), ru[5]); t3(sp(-s * 1.9 - 1, 0), sp(-s * 0.7, s * 0.8 + 1), sp(s * 2.2 + 1, 0), ru[5]);
        t3(sp(-s * 1.9, 0), sp(-s * 0.7, UP * s * 0.75), sp(s * 2.1, 0), ru[0]); t3(sp(-s * 1.9, 0), sp(-s * 0.7, -UP * s * 0.75), sp(s * 2.1, 0), ru[2]); l2(sp(-s * 2.9, 0), sp(s * 1.6, 0), 1, ru[4]); for (i = 0; i < 2; i++) l2(sp(-s * (0.9 - i), 0), sp(-s * (1.4 - i), UP * s * 0.6), 1, ru[3]); break;
      case 'knife': // it spins, and its edge leaves two arcs
        spin(0.75); for (j = 0; j < 2; j++) { q0 = null; for (i = 0; i < 8; i++) { a = j * 3.1416 - i * 0.2 * -UP; q1 = sp(Math.cos(a) * s * 1.9, Math.sin(a) * s * 1.9); if (q0) l2(q0, q1, i < 4 ? 2 : 1, ru[1 + (i >> 1)]); q0 = q1; } }
        t3(sp(-s * 0.3, -s * 0.5 - 1), sp(-s * 0.3, s * 0.5 + 1), sp(s * 2.1 + 1, 0), INK); t3(sp(-s * 0.2, -s * 0.45), sp(-s * 0.2, 0), sp(s * 2, 0), ru[0]); t3(sp(-s * 0.2, s * 0.45), sp(-s * 0.2, 0), sp(s * 2, 0), ru[3]); l2(sp(-s * 0.4, -s * 0.8), sp(-s * 0.4, s * 0.8), 2, RU.gold[3]); l2(sp(-s * 0.5, 0), sp(-s * 1.5, 0), 2, RU.wood[3]); break;
      default: // 'rune': a word of power in its circle
        tail(s * 3.8, s * 0.8); disc(x, y, s + 1, ru[5], 1); ring(x, y, s + 2.5, s + 2.5, 1, ru[1], 1); rune(Math.floor(now * 5), x, y, ru[0], 1); for (i = 0; i < 4; i++) { a = T * 0.18 + i * 1.5708; blk(x + Math.cos(a) * (s + 5), y + Math.sin(a) * (s + 5), 2, ru[2], 1); }
    }
    glow(RH.mon[2], 16, x, y, 0.5); if (!dull) glow(I.rh[2], s * 5, x, y, 0.8); // a breath of red marks it for a foe's
    if (Math.random() < ST.dt * (dull ? 5 : 22)) flavour(I.el, p.x - ux * 0.3, p.y - uy * 0.3, 0.8, ru);
  }
  // its shot breaks: what it was made of flies about
  function shotPop(I, x, y, al) { SA = al; add({ f: fxFlash, x: x, y: y, d: 0.2, r: 9, I: I, al: al }); for (var i = 0; i < 8; i++) flavour(I.el, x, y, 4.5, I.ru); if (I.shot === 'rock' || I.shot === 'ball') burst('ro', x, y, 5, 2, 5, 0.6, 2, RU.stone, { g: 22, b: 0.35, L: 0, up: 2 }); }
  // its own blow lands: what it is made of flies off it, and one that strikes the ground breaks it
  function blow(m, f, hard) {
    if (!init()) return;
    var I = foe(m.species || m.sp), big = m.boss || m.b, x = m.x + f.face * (m.w / 2 + 0.2), i, n = (I.tame ? 0 : 3) + (hard ? 3 : 0) + (big ? 2 : 0);
    SA = 1; for (i = 0; i < n; i++) flavour(I.el, x + rnd(-0.4, 0.3), m.y - m.h * rnd(0.1, 0.75), hard ? 5 : 3, I.ru);
    if (f.spr && f.spr.quake && (hard || big)) impactLite(x, gnd(x, m.y), I, 1);
  }
  function projDraw(p) {
    var sk = p.sk || (p.hit && p.hit.skill), pk;
    if (sk) for (pk in PEND) { var pd = PEND[pk]; if (pd.m === 'proj' && pd.I.id === sk && (!p.owner || pd.id === p.owner)) { pd.lx = p.x; pd.ly = p.y; pd.ls = now; pd.dir = p.vx < 0 ? -1 : 1; } } // where it was last: a wall hit closes there (online snapshots carry no owner)
    if (sk && info(sk).dragon) return; // the flame out of its partner's mouth is this shot
    var x = X(p.x), y = Y(p.y); if (x < -40 || x > W + 40 || y < -40 || y > H + 40) return;
    var mon = p.team === 'm' || p.tm === 'm', sp = Math.sqrt(p.vx * p.vx + p.vy * p.vy) || 1, ux = p.vx / sp, uy = p.vy / sp, i;
    AL = 1; SA = 1;
    if (mon) { // out of the mouth or the hand in its picture, and from there onto its way
      var far = p.traveled == null ? p.tr : p.traveled, mz = far < 2.4 && R.muzzle(p.owner || p.ow);
      if (mz) { var on = smooth(far / 2.4); x = X(mz[0] + (p.x - mz[0]) * on); y = Y(mz[1] + (p.y - mz[1]) * on); }
      return foeShot(foe(p.sp), p, x, y, ux, uy);
    }
    var I = sk ? info(sk) : null, mg = p.mg || (p.hit && p.hit.text === '마력탄'), style = I ? I.ps : mg ? 'orb' : 'arrow', ru = I ? I.ru : mg ? RU.arcane : RU.jade, rh = I ? I.rh : mg ? RH.arcane : RH.jade, pw = I ? I.p : 0;
    if (I && Math.random() < ST.dt * 12) motif(I, p.x - ux * 0.4, p.y - uy * 0.4, 1, 0.8);
    if (style === 'arrow') {
      var tl = I ? 22 + 6 * pw : 10;
      if (I || !mg) streak(x - ux * tl, y - uy * tl, x - ux * 4, y - uy * 4, 0.3, I ? 2 : 0.8, ru, I ? 0.5 : 2.5, 2, I ? 1 : 0.6);
      line(x - ux * 9, y - uy * 9, x + ux * 2, y + uy * 2, RU.wood[1], 1); // shaft
      tri(x + ux * 2 - uy * 2.2, y + uy * 2 + ux * 2.2, x + ux * 2 + uy * 2.2, y + uy * 2 - ux * 2.2, x + ux * 6, y + uy * 6, I ? ru[0] : C('#e6eef4'), 1); // head
      line(x - ux * 9 - uy * 2, y - uy * 9 + ux * 2, x - ux * 7, y - uy * 7, I ? ru[2] : C('#ffffff'), 1); line(x - ux * 9 + uy * 2, y - uy * 9 - ux * 2, x - ux * 7, y - uy * 7, I ? ru[2] : C('#ffffff'), 1); // fletching
      if (I) { glow(rh[2], 12 + 3 * pw, x + ux * 4, y + uy * 4, 0.8); if (Math.random() < 0.5) flavour(I.el, p.x - ux * 0.3, p.y - uy * 0.3, 0.8); }
      return;
    }
    if (style === 'blade') { // a spinning thrown blade
      var ro = now * 26, r0 = 4 + pw; streak(x - ux * 16, y - uy * 16, x, y, 0.3, 2, ru, 1, 1.5, 0.8);
      for (i = 0; i < 4; i++) { var an = ro + i * 1.5708; tline(x, y, x + Math.cos(an) * r0, y + Math.sin(an) * r0, i % 2 ? 1 : 2, ru[i % 2 ? 2 : 0], 1); }
      blk(x, y, 2, ru[3], 1); glow(rh[2], 12, x, y, 0.7); return;
    }
    var rr = I ? 2.5 + pw * 0.9 : 2, el = I ? I.el : 'arcane', tl2 = 14 + 6 * pw;
    streak(x - ux * tl2, y - uy * tl2, x, y, 0.4, rr + 0.5, ru, 0.8, 2.2, 1); // the trail
    if (style === 'rock') { disc(x, y, rr + 1, ru[4], 1); disc(x - 1, y - 1, rr, ru[2], 1); pp(x - 1, y - 2, ru[0], 1); dirty(x - 2, y - 2, x, y); }
    else if (el === 'ice') { tri(x - uy * rr, y + ux * rr, x + uy * rr, y - ux * rr, x + ux * (rr * 2.4), y + uy * (rr * 2.4), ru[1], 1); tri(x - uy * rr, y + ux * rr, x + uy * rr, y - ux * rr, x - ux * rr, y - uy * rr, ru[3], 1); }
    else orb(x, y, rr, ru, 1);
    if (el === 'void' || el === 'arcane') ring(x, y, rr + 3, rr + 3, 1, ru[2], 0.6 + 0.4 * Math.sin(now * 20));
    if (el === 'bolt' && Math.random() < 0.7) boltDraw(boltPts(x, y, x + rnd(-10, 10), y + rnd(-10, 10), 2, 0.8, rng(Math.random() * 1e9)), ru, 0.9, 1);
    glow(rh[2], rr * 5 + 6, x, y, 0.9);
    if (Math.random() < 0.7) flavour(el, p.x - ux * 0.2, p.y - uy * 0.2, 0.8);
  }

  // ---------------- events from the game ----------------
  function cast(o) { // {id, skill, dur, weapon, mine, al}: a skill begins (its cast time may be 0)
    if (!init()) return false;
    var I = info(o.skill, o.weapon || null);
    if (!(o.al > 0)) return true;
    SA = o.al;
    var big = o.dur > 0.15 || I.p >= 2, cd = Math.max(0, o.dur || 0);
    add({ f: fxCharge, id: o.id, mine: !!o.mine, I: I, cd: cd, d: cd + 0.45, x: o.x || 0, y: o.y || 0, dir: o.dir || 1, circ: I.circ && big, aura: !I.circ && !I.work && big, al: o.al });
    if (I.dragon === 'breath') add({ f: fxBreath, id: o.id, mine: !!o.mine, I: I, cd: cd, d: cd + I.last, x: o.x || 0, y: o.y || 0, dir: o.dir || 1, al: o.al });
    else PEND[o.id + '|' + o.skill] = { t: now + cd, I: I, al: o.al, mine: !!o.mine, id: o.id, m: I.fm };
    if (I.ult) {
      add({ f: fxEmblem, id: o.id, mine: !!o.mine, I: I, cd: cd, d: cd + 0.65, x: o.x || 0, y: o.y || 0, dir: o.dir || 1, al: o.al });
      if (o.mine && R.skillcut) R.skillcut({ name: I.name, job: I.jobName, acc: ach(I)[2] });
    }
    return true;
  }
  function event(e, al, weapon) { // an 'fx' event from the sim (slash / aoe / zone / slam); weapon: the caster's, for its motion archetype
    if (!init() || !(al > 0)) return !!B;
    var I = e.sk ? info(e.sk, weapon || null) : plain(e.el), rk = e.id + '|' + e.sk + '|' + e.k, rep = REP[rk], again = rep && now - rep.t < 0.3;
    REP[rk] = { t: now, n: again ? rep.n + 1 : 0 };
    var n = REP[rk].n, y = e.y, dir = e.dir || 1, pk = e.id + '|' + e.sk, pd = e.sk && PEND[pk];
    SA = al; if (I.dragon === 'breath') return true; // fxBreath is on its way
    if (pd && (pd.m === 'hit' || pd.m === 'proj') && (e.k === 'slash' || e.k === 'aoe')) {
      delete PEND[pk];
      if (e.k === 'aoe') finish(I, e.x, Math.min(gnd(e.x, y) - 1, y - 0.6), dir, al, pd.mine, 1); else finish(I, e.x + dir * Math.min(2.2, (e.r || 2) * 0.6), y - 1, dir, al, pd.mine, 1);
    }
    if (e.k === 'pop') { shotPop(foe(e.sp), e.x, y, al); return true; }
    if (e.k === 'slam') { // falling rock, or a boss striking all round it: the ground breaks and its element comes up
      var sg = gnd(e.x, y), F = e.sp ? foe(e.sp) : null; impact(e.x, sg, F || plain('대지'), Math.min((e.r || 2) * PX, 200), al);
      if (F) { if (!(O.pfx && O.pfx.blast(F, e.x, sg, e.r, al))) blast(e.x, sg - 0.6, e.r, F, al, true); add({ f: fxRun, x: e.x, y: sg, r: e.r, I: F, al: al, d: 0.4, n: 0 }); }
      return true;
    }
    if (e.k === 'wipe') { var wg = gnd(e.x, y), WI = foe(e.sp); impact(e.x, wg, WI, 200, al); blast(e.x, wg - 0.6, 5, WI, al, true); add({ f: fxRun, x: e.x, y: wg, r: 8, to: 8, I: WI, al: al, d: 0.8, n: 0 }); return true; } // to both edges of the view
    if (e.k === 'zone') { add({ f: fxStamp, x: e.x, y: gnd(e.x, y), d: 0.6, I: I, al: al }); add({ f: fxGRing, x: e.x, y: gnd(e.x, y), d: 0.6, r: (e.r || 4) * PX, I: I, al: al }); return true; }
    if (e.k === 'aoe') {
      var gy = gnd(e.x, y), ar = I.arch;
      if (again) { add({ f: fxGRing, x: e.x, y: gy, d: 0.35, r: Math.min(e.r * PX, 120), I: I, al: al }); for (var i = 0; i < 4; i++) flavour(I.el, e.x + rnd(-1, 1), y - rnd(0.3, 1.3), 3); return true; }
      if (/^(heal|ward|rally|roar|vanish|blink|hook|place|dash)$/.test(ar)) { add({ f: fxGRing, x: e.x, y: gy, d: 0.5, r: Math.min(e.r * PX, 160), I: I, al: al }); for (var j2 = 0; j2 < 5; j2++) flavour(I.el, e.x + rnd(-1, 1) * Math.min(e.r, 4), gy - rnd(0.1, 1), 2); return true; }
      if (ar === 'whirl') { var Rw = Math.min(3.2, Math.max(1.4, e.r * 0.5)) * PX * I.sc; if (!(O.pfx && O.pfx.slash(I, { x: e.x, y: y, dir: dir, r: e.r, id: e.id }, n, al))) add({ f: fxSpin, x: e.x, y: y - 0.9, R: Rw, T: Rw * 0.3, d: 0.42, dir: dir, ru: I.ru, rh: I.rh, al: al }); impactLite(e.x, gy, I, al); return true; }
      if (ar === 'slam' || ar === 'leap' || (ar === 'power' && /^(smash|punch)$/.test(I.base))) { impact(e.x, gy, I, Math.min(e.r * PX, 200), al); if (!(O.pfx && O.pfx.blast(I, e.x, gy, e.r, al))) blast(e.x, gy - 0.6, e.r, I, al, false); return true; }
      if (!(O.pfx && O.pfx.blast(I, e.x, gy, e.r, al))) blast(e.x, Math.min(gy - 0.6, y - 0.4), e.r, I, al, true); // pixelfx draws the elements it has an effect for
      return true;
    }
    if (e.k !== 'slash') return false;
    var span = e.r || 2, b = I.base, ar2 = I.arch, cy = y - 1.0;
    if (O.pfx && !/^(shoot|bolt|tome)$/.test(b) && !/^(dash|blink|hook)$/.test(ar2) && O.pfx.slash(I, e, n, al)) return true; // a melee swing: pixelfx, in the skill's element
    if (ar2 === 'dash' || ar2 === 'blink') { add({ f: fxThrust, x: e.x - dir * Math.min(span, 8), y: cy, dir: dir, L: Math.min(span, 8) * PX + 16, w: 3 + I.p, d: 0.3, ru: I.ru, rh: I.rh, ac: acc(I), p: I.p, al: al }); slashFx(e.x + dir * 0.5, y - 0.95, dir, I, 'power', 1.3 * I.sc, n % 2, al); return true; }
    if (ar2 === 'hook') { add({ f: fxChain, x: e.x + dir * 0.4, y: cy, dir: dir, d: 0.4, len: Math.min(span, 6), I: I, al: al }); return true; }
    if (b === 'stab' || b === 'thrust') { add({ f: fxThrust, x: e.x + dir * 0.3, y: cy - (n % 2 ? 0.25 : 0) + (n % 3 === 2 ? 0.3 : 0), dir: dir, L: Math.min(span, 4.5) * PX, w: 2.5 + I.p, d: 0.24, ru: I.ru, rh: I.rh, ac: acc(I), p: I.p, al: al }); return true; }
    if (b === 'punch' || b === 'shove') { add({ f: fxFist, x: e.x + dir * (0.9 + (n % 2) * 0.3), y: cy + (n % 2 ? -0.3 : 0), dir: dir, d: 0.28, ru: I.ru, rh: I.rh, ac: acc(I), p: I.p, al: al }); burst('sp', e.x + dir, cy, 6, 4, 10, 0.2, 1, I.ru, { dg: 4, c0: 0, cs: 3 }); return true; }
    if (b === 'shoot' || b === 'bolt' || b === 'tome') { add({ f: fxBeam, x: e.x + dir * 0.5, y: y - 1.15, dir: dir, L: Math.min(span, 9), w: b === 'shoot' ? 2 : 3 + I.p, arrow: b === 'shoot', d: 0.34, ru: I.ru, rh: I.rh, p: I.p, al: al }); for (var k = 0; k < 4 + 2 * I.p; k++) flavour(I.el, e.x + dir * rnd(0.5, Math.min(span, 9)), y - 1.15, 2); return true; }
    var pre = ar2 === 'flurry' ? 'flurry' : ar2 === 'sweep' || ar2 === 'whirl' ? 'sweep' : ar2 === 'uppercut' ? 'uppercut' : ar2 === 'leap' || ar2 === 'slam' ? 'leap' : 'power';
    var R0 = Math.min(2.6, Math.max(1.1, span * 0.55)) * I.sc * (n && pre !== 'flurry' ? rnd(0.85, 1) : 1);
    slashFx(e.x + dir * 0.5, y - 0.95, dir, I, pre, R0, n % 2 === 1 && pre !== 'uppercut', al);
    if (b === 'smash' && !n) impactLite(e.x + dir * 1.4, gnd(e.x + dir * 1.4, y), I, al);
    return true;
  }
  function impactLite(x, gy, I, al) { SA = al; add({ f: fxGRing, x: x, y: gy, d: 0.4, r: 40, I: I, al: al }); burst('pu', x, gy - 0.1, 4, 1.5, 3, 0.45, 4, RU.smoke, { L: 0, dg: 3, c0: 1, cs: 3 }); burst('ro', x, gy - 0.1, 4, 2, 5, 0.6, 2, RU.earth, { g: 22, b: 0.3, L: 0, up: 4 }); }

  // ---------------- 에테르온 ----------------
  // a breath out of the dragon's mouth for as long as its skill lasts: puffs that swell as they fly, the dark ones behind the bright. By stage: a puff
  // of fire; two winds twined, the sea's and the storm's; a shaft of light. L: how far, m; h: half its height there, px; r: a puff's size there
  var BREATH = [{ L: 6, h: 11, r: 8, el: ['fire'] }, { L: 10, h: 36, r: 15, el: ['water', 'bolt'] }, { L: 15, h: 54, r: 20, el: ['holy'], beam: 1 }];
  function puffAt(x, y, dir, u, L, w, r, ru, pass, g) { // g: the ground, along which it rolls on
    x += dir * L * u * (1.25 - 0.25 * u); r *= u > 0.78 ? (1 - u) / 0.22 : 1; y = Math.min(y + w, g - r * 0.6); if (r < 0.7) return;
    if (!pass) disc(x, y, r + 1.6, ru[5], 1); else if (pass === 1) disc(x, y, r, ru[u < 0.25 ? 2 : u < 0.62 ? 3 : 4], 1);
    else if (pass === 2) disc(x - dir * r * 0.15, y - r * 0.2, r * 0.66, ru[u < 0.3 ? 1 : u < 0.65 ? 2 : 3], 1); else if (u < 0.72) disc(x - dir * r * 0.2, y - r * 0.25, r * 0.36, ru[u < 0.42 ? 0 : 1], 1);
  }
  // the ancient dragon's: layers of light with a rippling edge, two strands wound about them, rings running out, and where it strikes the ground it splashes
  function shaft(x, y, dir, L, dn, h, g, t, en, front) {
    var ru = RU.holy, w = L * oCub(t / 0.16), N = 26, i, k, b, q, r0, r1, u, a, xx, yy;
    function half(q, f, k) { var z = q > 0.84 ? (q - 0.84) / 0.16 : 0; return Math.max(1, h * f * en * Math.sqrt(1 - z * z * 0.97) * (0.1 + 0.9 * Math.pow(q, 0.8)) * (1 + (0.05 + 0.09 * q) * Math.sin(q * 30 - t * 46 + k * 2.1))); }
    function ax(q) { return y + dn * q * w / L; }
    if (!front) for (k = 0; k < 5; k++) { b = [[1.08, 4, 0.5], [0.9, 3, 1], [0.7, 2, 1], [0.48, 1, 1], [0.26, 0, 1]][k];
      for (i = 0; i < N; i++) { q = i / N; u = (i + 1) / N; r0 = half(q, b[0], k); r1 = half(u, b[0], k); xx = x + dir * w * q; yy = x + dir * w * u; // xx, yy: its two ends
        tri(xx, ax(q) - r0, yy, ax(u) - r1, xx, Math.min(g, ax(q) + r0), ru[b[1]], b[2]); tri(yy, ax(u) - r1, xx, Math.min(g, ax(q) + r0), yy, Math.min(g, ax(u) + r1), ru[b[1]], b[2]); } }
    for (i = 0; i < 7; i++) { q = (i / 7 + t * 2.4) % 1; r0 = half(q, 1.12, 0); a = Math.cos(q * 40) > 0; if (q < 0.96 && !front) ring(x + dir * w * q, Math.min(ax(q), g - r0), 2 + r0 * 0.28, r0, 1 + q * 1.6, ru[a ? 1 : 2], 0.9 * (1 - q) * en); }
    for (k = 0; k < 2; k++) for (i = 1; i < 44; i++) { q = i / 44; a = q * 15 - t * 24 + k * 3.1416; if ((Math.cos(a) > 0) !== !!front) continue; yy = Math.min(g - 1, ax(q) + Math.sin(a) * half(q, 0.95, 0)); disc(x + dir * w * q, yy, (0.8 + 2.4 * q) * en, (k ? RU.gold : ru)[front ? 1 : 3], 1); if (front && i % 9 === Math.floor(t * 30) % 9) star(x + dir * w * q, yy, 5 + 5 * q, ru[0], 1); }
    if (front && t > 0.12) { xx = x + dir * w; for (i = 0; i < 9; i++) { u = (i / 9 + t * 5.3) % 1; a = i * 2.4; r0 = h * (0.34 - 0.24 * u) * en; disc(xx + dir * Math.cos(a) * h * 0.9 * u, Math.min(g - r0 * 0.5, ax(1) + Math.sin(a) * h * (0.25 + 0.6 * u)), r0, ru[u < 0.3 ? 0 : u < 0.6 ? 1 : 2], 0.9); } }
  }
  function fxBreath(e, a, ly) {
    var n = +(/\d(?=\.)/.exec(e.I.id) || 1), B0 = BREATH[n - 1], m = R.muzzle(e.id), o = e.mine ? ST.me : POS[e.id], t = a - e.cd, T = e.d - e.cd, two = B0.el.length > 1, fl = 0.2 + B0.L * 0.018, ga = two ? 0.013 : 0.02, dir, x, y, g, dn, L, j, u, q, w, pass, en, i, an;
    if (!m || !o) return;
    dir = o.facing || o.f || e.dir; x = X(m[0]) + dir * 2; y = Y(m[1]); g = Y(gnd(o.x, o.y)); AL = e.al; SA = e.al; L = B0.L * PX - (n > 1 ? Math.max(0, (m[0] - o.x) * dir) * PX : 0);
    dn = Math.max(0, g - 19 - y); // from its mouth down to where those on the ground stand
    if (t < 0) { // drawing breath
      if (!ly) return; u = 1 + t / e.cd; orb(x, y, 1 + (1 + 1.3 * n) * oCub(u), RU[B0.el[0]], 1); glow(RH[B0.el[0]][3], 14 + 10 * u * n, x, y, 0.5);
      for (e.acc = (e.acc || 0) + ST.dt * (30 + 25 * n); e.acc >= 1; e.acc--) { an = Math.random() * 6.2832; q = rnd(0.7, 1.2) + 0.25 * n; part(Math.random() < 0.3 ? 'st' : 'mo', m[0] + Math.cos(an) * q, m[1] + Math.sin(an) * q, -Math.cos(an) * q / 0.28, -Math.sin(an) * q / 0.28, 0.28, 2, RU[B0.el[Math.floor(Math.random() * B0.el.length)]], { c0: 2, cs: -2 }); }
      return;
    }
    en = Math.min(1, t / 0.1) * Math.min(1, Math.max(0, (T - 0.15 - t) / 0.15)); // how open its mouth is
    if (!ly) { for (i = 1; i < 4; i++) lit(RH[B0.el[0]][2], 60 + B0.h * 1.6, x + dir * L * i / 4, y + dn * i / 4, 0.8 * en); return; }
    if (B0.beam && en > 0) shaft(x, y, dir, L, dn, B0.h, g, t, en, 0);
    for (pass = 0; pass < 4; pass++) for (j = Math.floor(t / ga); j >= 0 && (u = (t - j * ga) / fl) < 1; j--) {
      if (j * ga > T - 0.3 || B0.beam && (pass === 0 || j % 3)) continue;
      q = Math.sin(j * 12.99) * 43758.55; q = (q - Math.floor(q)) * 2 - 1;
      w = two ? Math.sin(u * 7 - t * 13 + (j % 2) * 3.1416) * B0.h * 0.55 * u + q * 5 * u : q * B0.h * 0.72 * u;
      puffAt(x, y, dir, u, L, w + dn * u, (2 + u * B0.r) * (0.85 + 0.25 * Math.abs(q)) * (B0.beam ? 0.7 : 1), RU[B0.el[j % B0.el.length]], pass, g);
    }
    if (B0.beam && en > 0) shaft(x, y, dir, L, dn, B0.h, g, t, en, 1);
    if (two && en > 0 && Math.random() < 0.75) boltDraw(boltPts(x, y, x + dir * L * (u = rnd(0.5, 0.95)), Math.min(g - 2, y + dn * u + rnd(-1, 1) * B0.h * 0.7), 4, 0.5, rng(Math.random() * 1e9)), RU.bolt, 0.95, 1);
    for (i = 1; i < 5; i++) glow(RH[B0.el[i % B0.el.length]][2], 12 + B0.h * i / 4, x + dir * L * i / 4.4, y + dn * i / 4.4, 0.4 * en);
    glow(RH[B0.el[0]][1], 22, x, y, 0.7 * en);
    for (e.acc = (e.acc || 0) + ST.dt * (n > 1 ? 60 : 30) * en; e.acc >= 1; e.acc--) { u = Math.random(); part(B0.beam ? (Math.random() < 0.4 ? 'fe' : 'st') : Math.random() < 0.5 ? 'sp' : 'mo', m[0] + dir * u * L / PX, m[1] + (dn * u + rnd(-1, 1) * B0.h * u) / PX, dir * rnd(4, 12), rnd(-2.5, 1.5), rnd(0.25, 0.5), 2, RU[B0.el[Math.floor(Math.random() * B0.el.length)]], { c0: 0, cs: 3, dg: 2 }); }
    if (n > 1 && en > 0) for (e.du = (e.du || 0) + ST.dt * 26; e.du >= 1; e.du--) part('mo', m[0] + dir * L * rnd(0.6, 1) / PX, gnd(o.x, o.y), dir * rnd(1, 6), -rnd(1, 4), rnd(0.3, 0.6), 3, RU.stone, { c0: 1, cs: 3, dg: 2, g: 6 }); // dust off the ground
  }
  function spit(e) { // its blow between the skills
    if (init()) add({ f: fxSpit, id: e.id, tx: e.tx, ty: e.ty, x: e.x, y: e.y, I: plain(e.el), d: 0.42, al: 1 });
  }
  function fxSpit(e, a, ly) {
    var m = R.muzzle(e.id), ru = e.I.ru, pass, j, u, x, y, dx, dy; if (m && !e.m) e.m = m; m = e.m || [e.x, e.y - 0.6]; x = X(m[0]); y = Y(m[1]); dx = X(e.tx) - x; dy = Y(e.ty) - y; AL = e.al; SA = e.al;
    if (!ly) return lit(e.I.rh[2], 70, x + dx * Math.min(1, a / 0.2), y + dy * Math.min(1, a / 0.2), 0.8);
    for (pass = 0; pass < 4; pass++) for (j = 0; j < 9; j++) { u = a / 0.2 - j * 0.09; if (u > 0 && u < 1) disc(x + dx * u + (pass > 1 ? dx > 0 ? -1 : 1 : 0), y + dy * u + Math.sin(j * 2.4 + a * 30) * 3 * u, (4.6 - j * 0.35) * [1.35, 1, 0.66, 0.34][pass] * (0.7 + u * 0.6), ru[[5, 3, 1, 0][pass]], 1); }
    glow(e.I.rh[2], 20, x + dx * Math.min(1, a / 0.2), y + dy * Math.min(1, a / 0.2), 0.6);
    if (a > 0.2 && !e.hit) { e.hit = 1; add({ f: fxFlash, x: e.tx, y: e.ty, d: 0.2, r: 9, I: e.I, al: e.al }); burst('sp', e.tx, e.ty, 8, 4, 10, 0.24, 1, ru, { dg: 4, c0: 0, cs: 3 }); burst('mo', e.tx, e.ty, 6, 2, 6, 0.35, 2, ru, { dg: 3, c0: 1, cs: 3 }); }
  }
  function grow(e) { // out of the egg (no n), or into its next stage
    if (!init()) return; var g = gnd(e.x, e.y), n = e.n || 1, I = { ru: RU.gold, rh: RH.gold, p: 3, el: 'gold', sc: 1 }, i; SA = 1;
    add({ f: fxPillar, x: e.x, y: g, d: 1.5, w: 12 + 7 * n, h: 190 + 40 * n, I: I }); for (i = 0; i < 2 + n; i++) add({ f: fxGRing, x: e.x, y: g, d: 0.8, r: 60 + 45 * i, I: I, t0: now + i * 0.13 });
    if (!e.n) { burst('px', e.x, g - 0.8, 22, 3, 8, 0.9, 3, RU.holy, { g: 18, b: 0.35, up: 3 }); burst('px', e.x, g - 0.8, 10, 3, 7, 0.9, 2, RU.gold, { g: 18, b: 0.35, up: 3 }); } // shell
    for (i = 0; i < 26 + 14 * n; i++) part(i % 3 ? 'st' : 'fe', e.x + rnd(-1.4, 1.4), g - rnd(0, 0.6), rnd(-0.6, 0.6), -rnd(2, 7), rnd(0.8, 1.6), i % 3 ? 3 : 2, i % 2 ? RU.gold : RU.holy, { c0: 0, cs: 3, dl: rnd(0, 0.6), dg: 1 });
  }

  // ---------------- the two passes ----------------
  function layer(ly) { for (var i = 0; i < E.length; i++) { var e = E[i], a = now - e.t0; if (a >= 0) e.f(e, a, ly); } AL = 1; CH = 0; }
  function back(cx, st) { // before the light map: update, then the ground layer
    if (!init()) return false;
    ST = st; now = st.time; low = R.quality() === 'low'; LI.length = 0; POS = {};
    (st.avatars || []).forEach(function (a) { POS[a.id] = a; });
    for (var pk in PEND) { // no hit came (a miss, a pure buff): play it in front of the caster; a projectile that never landed shows none
      var pd = PEND[pk];
      if (pd.m === 'proj' && pd.ls != null && now - pd.ls > 0.08) { delete PEND[pk]; finish(pd.I, pd.lx, pd.ly, pd.dir, pd.al, pd.mine, 1); continue; } // it vanished without a blast (a wall)
      if (now <= pd.t + (pd.m === 'proj' ? 3 : 0.6)) continue;
      delete PEND[pk]; var o2 = pd.m === 'proj' ? null : pd.mine ? st.me : POS[pd.id];
      if (o2) finish(pd.I, o2.x + (o2.facing || 1) * (pd.m === 'rel' ? 0.2 : 1.4), o2.y - 1.1, o2.facing || 1, pd.al, pd.mine, 1);
    }
    E = E.filter(function (e) { return now - e.t0 < e.d; });
    step(Math.min(0.05, st.dt || 0.016));
    (st.zones || []).forEach(function (z) { zoneDraw(z, 0); });
    layer(0); drawParts(0); flush(cx);
    return true;
  }
  function front(cx, st) { // after the light map: the ultimate's dim, then the emissive layer and its glows
    if (!B || ST !== st) return false;
    if (DIM.a > 0.01) { cx.fillStyle = 'rgba(8,4,22,' + DIM.a.toFixed(3) + ')'; cx.fillRect(0, 0, W, H); }
    DIM.n = 0;
    (st.zones || []).forEach(function (z) { zoneDraw(z, 1); });
    layer(1);
    (st.projectiles || []).forEach(projDraw);
    drawParts(1);
    flush(cx); flushGlow(cx);
    DIM.a += (DIM.n - DIM.a) * 0.5;
    return true;
  }
  function lights(L) { for (var i = 0; i < LI.length; i += 5) L(LI[i], LI[i + 1], LI[i + 2], LI[i + 3], LI[i + 4]); LI.length = 0; }
  function clear() { E = []; P = []; GL.length = 0; LI.length = 0; REP = {}; PEND = {}; DIM.a = DIM.n = 0; }
  // cosmetic code must never break the game: on an error it logs once and switches itself off (render falls back)
  function guard(f) { return function (a, b, c) { if (off) return false; try { return f(a, b, c); } catch (err) { off = true; CH = 0; AL = 1; HD = 0; if (window.console) console.error('skillfx off:', err); return false; } }; }
  return { cast: guard(cast), event: guard(event), spit: guard(spit), grow: guard(grow), back: guard(back), front: guard(front), lights: guard(lights), blow: guard(blow), foe: foe, clear: clear, info: info, ramps: function () { return RH; }, on: function () { return !off; },
    stats: function () { var f = [], i; for (i = 0; i < E.length; i++) if (E[i].fin) f.push(E[i].fin); else if (E[i].f === fxEmblem) f.push('@'); return { fx: E.length, parts: P.length, fin: f }; } };
})();
