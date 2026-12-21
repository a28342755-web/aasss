// Procedural 2D dot (pixel) art: characters, 15 monster body types × element palettes, NPC races, tiles, backgrounds,
// item & node icons. Everything is drawn at native resolution into cached offscreen canvases with an outline pass.
var O = globalThis.O || (globalThis.O = {});

O.sprites = (function () {
  var cache = {};
  function canvas(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  function rgb(hex) { var n = parseInt(hex.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function hex(r, g, b) { return '#' + [r, g, b].map(function (v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? '0' : '') + v.toString(16); }).join(''); }
  // hue-shifted ramp: lights drift toward warm cream, shadows toward cool violet (richer than plain tint/darken)
  function shade(c, a) { var p = rgb(c); return a >= 0 ? hex(p[0] + (255 - p[0]) * a, p[1] + (246 - p[1]) * a, p[2] + (214 - p[2]) * a) : hex(p[0] + (28 - p[0]) * -a, p[1] + (16 - p[1]) * -a, p[2] + (48 - p[2]) * -a); }
  var SC = 1.5, PX = 24; // world art is authored in 16 px/m units and re-rasterised at 1.5x (24 px/m) — crisp, not upscaled
  function R(ctx, x, y, w, h, c) { ctx.fillStyle = c; if (ctx.__sc) ctx.fillRect(x, y, w, h); else ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
  // canvas context proxy that scales every coordinate by s and snaps rectangles to whole pixels
  function sctx(real, s) {
    var X = { __sc: s, __real: real };
    ['fillStyle', 'strokeStyle', 'globalAlpha', 'globalCompositeOperation', 'imageSmoothingEnabled'].forEach(function (k) { Object.defineProperty(X, k, { get: function () { return real[k]; }, set: function (v) { real[k] = v; } }); });
    Object.defineProperty(X, 'lineWidth', { get: function () { return real.lineWidth / s; }, set: function (v) { real.lineWidth = v * s; } });
    X.fillRect = function (x, y, w, h) { var x0 = Math.round(x * s), y0 = Math.round(y * s); real.fillRect(x0, y0, Math.max(1, Math.round((x + w) * s) - x0), Math.max(1, Math.round((y + h) * s) - y0)); };
    X.clearRect = function (x, y, w, h) { real.clearRect(Math.round(x * s), Math.round(y * s), Math.round(w * s), Math.round(h * s)); };
    X.beginPath = function () { real.beginPath(); }; X.closePath = function () { real.closePath(); }; X.fill = function () { real.fill(); }; X.stroke = function () { real.stroke(); };
    X.moveTo = function (x, y) { real.moveTo(x * s, y * s); }; X.lineTo = function (x, y) { real.lineTo(x * s, y * s); };
    X.ellipse = function (x, y, rx, ry, rot, a0, a1) { real.ellipse(x * s, y * s, rx * s, ry * s, rot, a0, a1); };
    X.arc = function (x, y, r, a0, a1) { real.arc(x * s, y * s, r * s, a0, a1); };
    X.drawImage = function (img, a, b, c2, d) { if (arguments.length === 3) real.drawImage(img, a * s, b * s, img.width * s, img.height * s); else real.drawImage(img, a * s, b * s, c2 * s, d * s); };
    X.createLinearGradient = function (a, b, c2, d) { return real.createLinearGradient(a * s, b * s, c2 * s, d * s); };
    X.createRadialGradient = function (a, b, r0, c2, d, r1) { return real.createRadialGradient(a * s, b * s, r0 * s, c2 * s, d * s, r1 * s); };
    return X;
  }
  // light from the upper left: lit top edges, shaded bottom edges — gives sprites volume before the outline pass
  function rimLight(c) {
    var x = c.getContext('2d'), w = c.width, h = c.height, d = x.getImageData(0, 0, w, h), s = d.data, o = new Uint8ClampedArray(s);
    function a(xx, yy) { return xx < 0 || yy < 0 || xx >= w || yy >= h ? 0 : s[(yy * w + xx) * 4 + 3]; }
    for (var y = 0; y < h; y++) for (var xx = 0; xx < w; xx++) {
      var i = (y * w + xx) * 4; if (!s[i + 3]) continue;
      var lit = !a(xx, y - 1) || !a(xx - 1, y - 1), shd = !a(xx, y + 1) || !a(xx + 1, y + 1);
      if (lit && !shd) { o[i] = s[i] + (255 - s[i]) * 0.2; o[i + 1] = s[i + 1] + (255 - s[i + 1]) * 0.2; o[i + 2] = s[i + 2] + (255 - s[i + 2]) * 0.22; }
      else if (shd && !lit) { o[i] = s[i] * 0.78; o[i + 1] = s[i + 1] * 0.78; o[i + 2] = s[i + 2] * 0.84; }
    }
    d.data.set(o); x.putImageData(d, 0, 0);
    return c;
  }
  function E(ctx, cx, cy, rx, ry, c) { // filled ellipse, pixel stepped
    if (ctx.__sc) { var s = ctx.__sc, re = ctx.__real, RX = rx * s, RY = Math.max(0.5, ry * s), CX = cx * s, CY = cy * s; re.fillStyle = c; for (var yy = -Math.round(RY); yy <= Math.round(RY); yy++) { var ww = Math.round(RX * Math.sqrt(Math.max(0, 1 - (yy * yy) / (RY * RY + 0.01)))); re.fillRect(Math.round(CX - ww), Math.round(CY + yy), ww * 2 + 1, 1); } return; }
    ctx.fillStyle = c;
    for (var y = -ry; y <= ry; y++) { var w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry + 0.01)))); ctx.fillRect(Math.round(cx - w), Math.round(cy + y), w * 2 + 1, 1); }
  }
  function outline(c, col) {
    var ctx = c.getContext('2d'), w = c.width, h = c.height;
    var d = ctx.getImageData(0, 0, w, h), s = d.data, o = new Uint8ClampedArray(s);
    var oc = col ? rgb(col) : null;
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var i = (y * w + x) * 4; if (s[i + 3] > 0) continue;
      var j = x > 0 && s[i - 1] > 0 ? i - 4 : x < w - 1 && s[i + 7] > 0 ? i + 4 : y > 0 && s[i - w * 4 + 3] > 0 ? i - w * 4 : y < h - 1 && s[i + w * 4 + 3] > 0 ? i + w * 4 : -1;
      if (j < 0) continue;
      if (oc) { o[i] = oc[0]; o[i + 1] = oc[1]; o[i + 2] = oc[2]; }
      else { o[i] = s[j] * 0.28 + 10; o[i + 1] = s[j + 1] * 0.24 + 6; o[i + 2] = s[j + 2] * 0.3 + 22; } // selective outline: deep, cool version of the edge colour
      o[i + 3] = 255;
    }
    d.data.set(o); ctx.putImageData(d, 0, 0);
    return c;
  }
  // single-colour silhouette of a sprite (hit flash, telegraph glow), cached per source canvas
  var silCache = new WeakMap();
  function silhouette(src, col) {
    var m = silCache.get(src); if (!m) silCache.set(src, m = {});
    if (m[col]) return m[col];
    var c = canvas(src.width, src.height), x = c.getContext('2d');
    x.drawImage(src, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, c.width, c.height);
    return (m[col] = c);
  }
  // scene light on a sprite: the outline pixels facing the key light (upper left) in the scene's light colour, cached per source.
  // dir -1 = the sprite will be drawn mirrored, so its lit edge is taken from the other side and still lands upper left on screen
  var rimCache = new WeakMap();
  function sceneRim(src, col, dir) {
    var m = rimCache.get(src), k = col + dir; if (!m) rimCache.set(src, m = {});
    if (m[k]) return m[k];
    var c = canvas(src.width, src.height), x = c.getContext('2d');
    x.drawImage(src, 0, 0); x.globalCompositeOperation = 'destination-out'; x.drawImage(src, dir, 1); // keep pixels whose light-side neighbour is empty
    x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, c.width, c.height);
    return (m[k] = c);
  }
  function flip(src) { var c = canvas(src.width, src.height), x = c.getContext('2d'); x.translate(src.width, 0); x.scale(-1, 1); x.drawImage(src, 0, 0); return c; }

  // ---------------- humanoids (players, NPCs, humanoid monsters) — drawn by the skeletal rig (client/rig.js) ----------------
  var SKIN = ['#f2c9a0', '#e0a878', '#b97a52', '#7d4f33'], HAIR = ['#2b1d16', '#6b3d1e', '#c9a050', '#d8d8d8', '#a33a2a', '#3a4fa0'];
  var CLOTH = ['#3f6fb5', '#b54a3f', '#3f9b5a', '#8a5ab5', '#c8a040', '#4a4a5a', '#d07a30', '#2f8f9f'];
  var FAM_COLOR = { knight: '#8a9bb5', warrior: '#a8483a', lancer: '#4a7ab0', archer: '#4f8a3f', rogue: '#3a3a4a', mage: '#5a3fa0', summoner: '#3f8a8a', cleric: '#e8e0c0',
    martial: '#c87a2a', huntsman: '#6a5a3a', swordsman: '#2f4f7f', tactician: '#7f6f2f', farm: '#7aa04a', craft: '#8a6a4a', econ: '#c8a040', academic: '#4a5aa0',
    art: '#c84a8a', social: '#4a8ac8', unique: '#6a2a6a' };
  var FASHION = { fas_novice: '#7a8a5a', fas_knight: '#8a9bb5', fas_desert: '#d8b878', fas_snow: '#e8eef8', fas_sky: '#f8f4e8', fas_sea: '#3fa0a0', fas_noble: '#8a2a5a', fas_social: '#c8a040' };
  // family silhouettes: helmets, hoods, hats, robes, capes, shields — so jobs read at a glance
  var FAM_LOOK = {
    knight: { helm: '#a8b4c8', cape: 1, shield: 1, armor: '#c8d0e0', plume: '#c03838' }, warrior: { band: '#c03030', gauntlet: '#8a6a4a', armor: '#9a8a7a' },
    lancer: { helm: '#c0c8d8', armor: '#a8b8d0', scarf: '#3a6ab0' }, archer: { band: '#5a8a3a', long: 1, scarf: '#6a9a3a' },
    rogue: { hood: '#2a2a34', scarf: '#a02838' }, mage: { hat: 1, robe: 1 }, summoner: { hood: 1, robe: 1, orb: '#90ffb0' }, cleric: { robe: 1, cape: 1, halo: 1, orb: '#fff4b0' },
    martial: { band: '#d03030', gauntlet: '#e0c080' }, huntsman: { hood: '#5a4a2a', cape: 1 }, swordsman: { long: 1, band: '#20304a', scarf: '#c84040', coat: 1 }, tactician: { cape: 1, trim: '#e8c050', hat: 1, coat: 1 },
    farm: { hat: '#d8c070' }, craft: { band: '#6a4a2a', gauntlet: '#5a4a3a' }, econ: { trim: '#e8c050', cape: 1, coat: 1 }, academic: { robe: 1, trim: '#e8e0c0' },
    art: { band: '#ff70b0', long: 1 }, social: { cape: 1, trim: '#ffffff' }, unique: { hood: '#3a1a4a', robe: 1, orb: '#ff60f0' } };
  // ---- per-job looks (all 185 jobs): headgear, torso style, gear, colours, element aura. Tokens: flag | key=value; colour
  // names come from the shared palette. A job with a spec ignores its family's default gear.
  var NAMED = { steel: '#8d9bb0', silver: '#b0bccb', white: '#f4f7fa', ivory: '#d6dee7', gold: '#ffd36b', amber: '#ffb24a', bronze: '#c2662f', iron: '#56657e',
    black: '#141a26', char: '#263042', navy: '#18357a', blue: '#2654b0', sky: '#3f80e0', ice: '#7ab8ff', teal: '#17787e', cyan: '#2aa8a8', green: '#3f804c',
    moss: '#2c6440', lime: '#86bf68', olive: '#1e4a32', brown: '#7d5442', leather: '#624034', tan: '#b98a68', sand: '#d8ae88', red: '#c4323a', crimson: '#8a1f2e',
    wine: '#561424', orange: '#ff8a3d', purple: '#552a80', violet: '#7c41a8', lilac: '#b067d4', pink: '#ff6fc8', plum: '#36195a', bone: '#d8ae88', fur: '#9a6c52' };
  var JOB_SPEC = {
    squire: 'torso=leather c=steel c2=char helm=iron shield shieldCol=brown pauld=1 boots',
    guardian: 'torso=plate metal=steel helm=steel helmType=great shield shieldCol=navy emblem=gold pauld=2 greave cape=navy',
    ironwall: 'torso=plate metal=iron helm=iron helmType=great shield shieldCol=iron pauld=2 greave fur=fur boots',
    bulwark: 'torso=plate metal=char helm=char helmType=great crest=red shield shieldCol=char emblem=red pauld=2 greave',
    holy_knight: 'torso=plate metal=silver helm=silver plume=gold tabard=white emblem=gold shield shieldCol=white cape=white aura=holy',
    templar: 'torso=plate metal=silver tabard=white emblem=red helm=silver helmType=great shield shieldCol=white cape=crimson',
    justice: 'torso=plate metal=gold helm=gold plume=blue tabard=navy emblem=gold cape=navy halo aura=holy',
    vanguard: 'torso=plate metal=steel helm=steel plume=red pauld=2 greave scarf=red banner trim=red',
    desperate_charger: 'torso=plate metal=char helm=char helmType=horned pauld=2 greave scarf=crimson aura=blood glowEye=red',
    shield_master: 'torso=leather helm=iron shield shieldCol=bronze bracer=brown boots',
    warrior: 'torso=leather band=red bracer=brown pauld=1 boots hs=0',
    berserker: 'bare fur=fur helm=iron helmType=horned wraps aura=blood c2=brown boots',
    warlord: 'torso=plate metal=char helm=char helmType=horned pauld=2 cape=crimson fur=fur greave',
    rage_blood: 'bare mohawk band=crimson wraps aura=blood c2=wine glowEye=red',
    gladiator: 'bare helm=bronze crest=red pauld=1 pauldCol=bronze bracer=bronze c2=tan sash=red',
    master_arena: 'bare helm=gold crest=red pauld=2 pauldCol=gold bracer=gold sash=crimson cape=crimson',
    blade_dancer: 'torso=vest c=crimson shirt=sand sash=gold hs=3 ponytail bracer=gold scarf=red',
    slayer: 'torso=leather leather=char xstrap fur=char mask=char glowEye=red boots',
    destroyer: 'torso=plate metal=iron pauld=2 helm=iron helmType=great greave aura=fire',
    overlord: 'torso=plate metal=black pauld=2 pauldCol=gold crown=gold cape=crimson fur=fur greave aura=dark',
    lanceman: 'torso=leather helm=iron boots scarf=blue',
    pikeman: 'torso=plate metal=steel helm=steel pauld=1 boots',
    phalanx: 'torso=plate metal=bronze helm=bronze helmType=great crest=red shield shieldCol=bronze greave',
    guard_spear: 'torso=plate metal=steel helm=steel tabard=blue emblem=gold pauld=1',
    lancer: 'torso=plate metal=sky helm=sky plume=white scarf=blue pauld=1',
    charger: 'torso=plate metal=steel helm=steel helmType=great plume=red pauld=2 greave scarf=red',
    tempest_lancer: 'torso=leather c=teal helm=teal scarf=ice aura=wind',
    dragoon: 'torso=plate metal=navy helm=navy helmType=dragon pauld=2 greave cape=blue',
    high_dragoon: 'torso=plate metal=char helm=char helmType=dragon pauld=2 pauldCol=gold greave cape=crimson aura=fire',
    sky_spear: 'torso=plate metal=silver helm=silver plume=sky scarf=sky aura=wind',
    archer: 'torso=leather hood=green quiver strap boots',
    hunter: 'torso=leather hat=brown hatType=brim feather=red quiver strap pouch',
    trapper: 'torso=leather fur=fur hood=brown pouch xstrap boots',
    beast_master: 'torso=leather fur=fur horns=bone hs=0 bracer=brown quiver',
    ranger: 'torso=leather hood=moss cape=moss quiver strap bracer=brown',
    scout: 'torso=vest c=olive band=green quiver pouch hs=1 boots',
    bound_archer: 'torso=leather c=sand circlet=gold quiver scarf=gold',
    sharpshooter: 'torso=coat c=char hat=char hatType=tricorne quiver eyepatch',
    sniper: 'torso=leather leather=char hood=char mask=char goggles quiver',
    storm_archer: 'torso=leather c=navy hood=navy quiver aura=bolt scarf=sky',
    rogue: 'hood=char mask=char strap pouch boots',
    assassin: 'hood=black mask=black xstrap scarf=crimson glowEye=red boots',
    phantom: 'hood=ivory mask=ivory c=silver aura=spirit',
    sickler: 'torso=leather hood=moss mask=char xstrap boots',
    thief: 'torso=vest c=brown band=char pouch pack hs=1',
    bandit_king: 'torso=coat c=crimson hat=char hatType=tricorne feather=red eyepatch pouch sash=gold',
    phantom_thief: 'torso=coat c=char hat=char hatType=top mask=white scarf=red cape=char',
    shadow_blade: 'hood=black mask=black aura=shadow glowEye=lilac',
    nightmare: 'hood=plum mask=plum horns=char aura=dark glowEye=pink',
    abyss_stalker: 'hood=navy mask=navy aura=void glowEye=cyan xstrap',
    mage: 'hat=purple hatType=wizard robe orb=sky',
    wizard: 'hat=navy hatType=wizard robe trim=gold beard orb=ice',
    archmage: 'hat=wine hatType=wizard robe trim=gold cape=wine beard orb=gold aura=arcane',
    elementalist: 'robe c=teal hat=teal hatType=wizard orb=orange aura=fire',
    warlock: 'hood=plum robe c=plum horns=char orb=lilac aura=dark glowEye=lilac',
    soul_taker: 'hood=black robe c=black orb=cyan aura=spirit glowEye=cyan',
    plague_lord: 'hood=olive robe c=olive mask=bone orb=lime aura=poison',
    sage: 'robe c=ivory trim=gold circlet=gold gem=sky beard orb=sky',
    chronomancer: 'robe c=navy hat=navy hatType=wizard trim=gold glasses orb=gold aura=time',
    dimension_rift: 'hood=plum robe c=black trim=pink orb=pink aura=void glowEye=pink',
    summoner: 'hood=teal robe orb=lime',
    elemental_summoner: 'hood=cyan robe c=cyan orb=ice aura=spirit',
    spirit_king_s_master: 'robe c=ivory crown=gold cape=cyan orb=cyan aura=spirit',
    nature_guardian: 'robe c=moss hood=moss hoodEars orb=lime aura=nature',
    necromancer: 'hood=black robe c=char orb=lime glowEye=lime aura=poison',
    lich_lord: 'robe c=plum crown=bone orb=lime glowEye=lime aura=dark cape=black bald',
    bone_architect: 'robe c=char hood=bone orb=bone mask=bone',
    beast_tamer: 'torso=leather fur=fur hat=brown hatType=brim pouch orb=amber',
    alpha_predator: 'bare fur=fur horns=bone mohawk wraps aura=blood',
    menagerie: 'torso=coat c=green hat=green hatType=top feather=orange orb=amber',
    cleric: 'robe c=white trim=gold halo orb=gold',
    priest: 'robe c=white trim=gold hat=white hatType=mitre orb=gold',
    saint: 'robe c=white trim=gold halo cape=gold aura=holy orb=gold',
    oracle: 'robe c=ivory veil=ice circlet=gold gem=sky aura=arcane',
    paladin: 'torso=plate metal=silver tabard=white emblem=gold helm=silver plume=gold halo shield shieldCol=white',
    crusader: 'torso=plate metal=steel tabard=white emblem=red helm=steel helmType=great cape=red shield shieldCol=white',
    divine_knight: 'torso=plate metal=gold pauld=2 helm=gold plume=white halo cape=white aura=holy',
    exorcist: 'torso=coat c=black collar=white trim=gold hat=black hatType=brim aura=holy',
    inquisitor: 'torso=coat c=crimson collar=char hat=crimson hatType=brim sash=gold',
    purifier: 'robe c=white veil=ivory mask=white aura=fire orb=orange',
    fighter: 'torso=gi c=white band=red bandTail wraps sash=char',
    monk: 'torso=gi c=orange bald wraps sash=wine',
    grand_master: 'torso=gi c=white beard bald wraps sash=gold aura=gold',
    asura: 'bare c2=crimson mohawk band=gold wraps aura=fire glowEye=orange',
    grappler: 'bare mask=red c2=navy wraps',
    titan_breaker: 'bare fur=fur c2=char gauntlet=iron hs=0',
    ring_master: 'bare c2=red sash=gold band=gold bandTail wraps',
    striker: 'torso=vest c=blue shirt=white band=blue wraps',
    counter_puncher: 'torso=vest c=char wraps gauntlet=red band=char',
    blaze_kicker: 'torso=gi c=red band=orange bandTail wraps aura=fire boots',
    tracker: 'hood=brown cape=brown quiver strap pouch',
    monster_slayer: 'torso=leather fur=fur hood=char xstrap sheath pouch',
    dragon_slayer: 'torso=plate metal=crimson pauld=2 helm=crimson helmType=horned cape=crimson sheath',
    behemoth_hunter: 'torso=leather fur=fur horns=bone pack strap boots',
    survivalist: 'torso=vest c=olive band=olive pack pouch boots',
    pathfinder: 'hood=green cape=green pack strap',
    alchemy_hunter: 'torso=coat c=teal goggles tank=#86bf68 pouch',
    bounty_hunter: 'torso=coat c=brown hat=brown hatType=brim mask=char sash=red',
    manhunter: 'hood=char mask=red xstrap pouch',
    death_dealer: 'hood=black cape=black mask=bone glowEye=red aura=shadow',
    swordsman: 'torso=coat c=navy ponytail sheath',
    blade_master: 'torso=gi c=char band=red bandTail ponytail sheath',
    sword_saint: 'torso=gi c=white ponytail sheath aura=wind sash=gold',
    weapon_master: 'torso=leather xstrap sheath pack hs=0',
    duelist: 'torso=coat c=crimson hat=crimson hatType=beret feather=white collar=white',
    tempest_blade: 'torso=coat c=teal ponytail scarf=ice aura=wind',
    fencing_master: 'torso=vest c=white shirt=white collar=white hat=navy hatType=beret feather=blue',
    spellblade: 'torso=coat c=purple trim=gold circlet=gold aura=arcane',
    arcane_slasher: 'torso=coat c=navy trim=sky mask=char aura=arcane glowEye=sky',
    void_cutter: 'torso=coat c=black trim=pink ponytail aura=void glowEye=pink',
    strategist: 'torso=coat c=navy hat=navy hatType=tricorne trim=gold glasses',
    commander: 'torso=coat c=crimson hat=char hatType=tricorne trim=gold cape=crimson pauld=1 pauldCol=gold',
    grand_marshal: 'torso=coat c=white hat=white hatType=tricorne feather=gold trim=gold cape=navy pauld=2 pauldCol=gold',
    vanguard_captain: 'torso=plate metal=steel hat=navy hatType=helmet banner trim=gold',
    engineer: 'torso=coat c=brown goggles pouch apron=tan',
    siege_architect: 'torso=coat c=char goggles scroll pack',
    automaton_master: 'torso=coat c=bronze goggles gauntlet=bronze tank=#ffb24a',
    inspector: 'torso=coat c=brown hat=brown hatType=brim glasses',
    weakness_exploiter: 'torso=coat c=char eyepatch glasses aura=arcane',
    illusion_trickster: 'torso=coat c=purple hat=purple hatType=top mask=white aura=void',
    farmer: 'hat=sand hatType=brim c=green c2=blue strap',
    shepherd: 'hood=tan c=tan cape=tan',
    gardener: 'hat=sand hatType=brim apron=green',
    forester: 'torso=vest c=moss hat=brown hatType=cap pack',
    eco_lord: 'robe c=moss circlet=lime gem=lime aura=nature',
    blacksmith: 'bare apron=brown goggles gauntlet=char beard',
    armorer: 'torso=plate metal=iron apron=leather gauntlet=char',
    alchemist: 'torso=coat c=teal goggles tank=#86bf68 pouch',
    jeweler: 'torso=vest c=wine glasses circlet=gold gem=pink',
    tanner: 'torso=leather apron=tan bracer=brown band=brown',
    woodworker: 'torso=vest c=tan apron=brown band=green pouch',
    chef: 'torso=coat c=white shirt=white hat=white hatType=toque apron=white',
    toysmith: 'torso=vest c=red goggles pack hs=1',
    master_architect: 'torso=coat c=navy hat=navy hatType=cap scroll glasses',
    legendary_craftsman: 'torso=leather apron=gold goggles gauntlet=gold aura=gold beard',
    banker: 'torso=coat c=char shirt=white collar=white hat=char hatType=top glasses',
    trader: 'torso=coat c=amber hat=brown hatType=cap pack pouch',
    auctioneer: 'torso=coat c=wine collar=gold hat=wine hatType=top',
    financier: 'torso=coat c=navy collar=white glasses pouch',
    broker: 'torso=coat c=brown hat=char hatType=brim pouch',
    appraiser: 'torso=vest c=green glasses circlet=gold',
    sharpener: 'torso=leather apron=char pouch band=char',
    muskrat: 'torso=vest c=tan hat=brown hatType=cap pack pouch',
    hotelier: 'torso=coat c=crimson trim=gold collar=white hat=crimson hatType=cap',
    tycoon: 'torso=coat c=gold trim=white hat=char hatType=top cape=crimson aura=gold',
    scholar: 'robe c=navy trim=ivory glasses',
    archivist: 'robe c=brown scroll glasses',
    runic_decipherer: 'robe c=teal circlet=sky gem=sky aura=arcane',
    astronomer: 'robe c=navy hat=navy hatType=wizard trim=gold glasses',
    geographer: 'torso=coat c=tan hat=brown hatType=brim pack scroll',
    cartographer: 'torso=coat c=green scroll pouch glasses',
    lore_logician: 'robe c=plum trim=gold glasses',
    fossil_researcher: 'torso=coat c=sand hat=sand hatType=brim goggles pack',
    linguist: 'robe c=wine scarf=gold glasses',
    sage_of_orthea: 'robe c=white trim=gold beard circlet=gold aura=arcane cape=gold',
    bard: 'torso=vest c=green hat=green hatType=beret feather=red lute',
    painter: 'hat=wine hatType=beret apron=ivory',
    sculptor: 'torso=vest c=sand apron=char band=char',
    dancer: 'torso=vest c=pink sash=gold hs=3 skirt',
    jongleur: 'torso=vest c=red hat=amber hatType=cap scarf=amber',
    playwright: 'torso=coat c=plum collar=white hat=plum hatType=beret scroll',
    artisan: 'torso=vest c=teal apron=tan glasses',
    music_master: 'torso=coat c=navy collar=white lute trim=gold',
    fashion_designer: 'torso=coat c=pink collar=white hat=char hatType=beret glasses',
    master_prima_donna: 'robe c=wine trim=gold crown=gold skirt hs=3',
    administrator: 'torso=coat c=navy trim=gold collar=white',
    constable: 'torso=coat c=navy hat=navy hatType=cap trim=gold',
    nurse: 'torso=coat c=white hat=white hatType=cap trim=red apron=white',
    firefighter: 'torso=coat c=red hat=amber hatType=helmet strap boots',
    postman: 'torso=coat c=blue hat=blue hatType=cap pack',
    cleaner: 'torso=vest c=teal apron=ivory band=teal',
    librarian: 'robe c=brown glasses scroll',
    guide: 'torso=vest c=green hat=green hatType=cap scarf=amber pack',
    counselor: 'torso=coat c=lilac collar=white glasses',
    mayor: 'torso=coat c=crimson trim=gold hat=char hatType=top sash=gold',
    mimic: 'torso=leather c=brown horns=gold glowEye=amber mask=char aura=gold',
    dreamwalker: 'robe c=navy hood=navy aura=spirit glowEye=ice',
    glitch_artist: 'torso=coat c=black trim=cyan goggles aura=void',
    shadow_puppeteer: 'hood=black robe c=black aura=shadow glowEye=lilac',
    gambler: 'torso=vest c=crimson shirt=white hat=char hatType=top',
    memory_eater: 'hood=plum robe c=plum mask=bone aura=dark glowEye=pink',
    echo_locator: 'hood=teal goggles aura=wind',
    soul_bounder: 'robe c=ivory hood=ivory aura=spirit glowEye=cyan',
    nomad_archive: 'torso=coat c=sand hood=tan pack scroll',
    chaos_waker: 'robe c=black trim=red horns=crimson aura=fire glowEye=red'
  };
  var jobLooks = {};
  function jobLook(id) {
    if (!JOB_SPEC[id]) return null;
    if (jobLooks[id]) return jobLooks[id];
    var o = {};
    JOB_SPEC[id].split(' ').forEach(function (t) {
      var e = t.indexOf('='), k = e < 0 ? t : t.slice(0, e), v = e < 0 ? 1 : t.slice(e + 1);
      if (typeof v === 'string') v = NAMED[v] || (/^\d+$/.test(v) ? +v : v);
      o[k] = v;
    });
    if (o.c) { o.cloth = o.c; delete o.c; }
    if (o.c2) { o.cloth2 = o.c2; delete o.c2; }
    return (jobLooks[id] = o);
  }
  var REALM_NAME = { sylvania: /실바니아/, glacion: /글라키온/, arakar: /아라카르/, thalassia: /탈라시아/, aerion: /아에리온/, katabra: /카타브라/, erdeon: /에르데온/ };
  var REALM_THEME = { glacion: /빙결|서리|설원|빙하|혹한|겨울/, arakar: /사막|모래|유적/, thalassia: /바다|해적|심해|파도|해양|항해|선장/, aerion: /하늘|천공|폭풍|구름|비행|천둥/,
    sylvania: /숲|정령|자연|드루이드|덩굴|야생/, katabra: /지하|광산|드워프|그림자|심연|공허|암흑/ };
  var REGION = { sylvania: { cape: '#2c6440', sash: '#5c9e56', trim: '#d8c070' }, glacion: { cape: '#5a7a9a', fur: '#e8eef4', trim: '#cfe8f4' },
    arakar: { cape: '#c2662f', sash: '#d8b878', trim: '#ffd36b', scarf: '#e8d8b0' }, thalassia: { cape: '#2a6f8a', sash: '#2aa8a8', trim: '#ff9ab8' },
    aerion: { cape: '#e8f0ff', trim: '#ffd36b', scarf: '#9fd8ff' }, katabra: { cape: '#2a2238', sash: '#5a3a7a', trim: '#ffb24a' } };
  var realmCache = {};
  function realmOf(id) {
    if (!id || id in realmCache) return realmCache[id] || null;
    var j = O.prog.jobById[id], t = j ? (j.unlockText || '') + ' ' + (j.role || '') + ' ' + j.name + ' ' + (j.desc || '') : '', r = null, k, i, subs = O.DATA.world.subregions;
    for (k in REALM_NAME) if (!r && REALM_NAME[k].test(t)) r = k;
    for (i = 0; i < subs.length && !r; i++) if (subs[i].name && subs[i].name.length > 1 && t.indexOf(subs[i].name) >= 0) r = subs[i].realm;
    for (k in REALM_THEME) if (!r && REALM_THEME[k].test(t)) r = k;
    if (!r && j && j.parent) r = realmOf(j.parent);
    return (realmCache[id] = r);
  }
  function lookFor(look, family, fashion, weapon, offhand, job) {
    var J = jobLook(job), cloth = fashion && FASHION[fashion] ? FASHION[fashion] : (J && J.cloth) || FAM_COLOR[family] || CLOTH[(look && look.color) || 0];
    var o = { skin: SKIN[(look && look.skin) || 0], hair: HAIR[(look && look.hair) || 0], cloth: cloth, weapon: weapon || null, hs: ((look && look.hair) || 0) % 4 }, F = J || FAM_LOOK[family] || {};
    for (var k in F) if (k !== 'cloth') o[k] = F[k] === 1 ? (k === 'hood' || k === 'hat' || k === 'cape' || k === 'coat' ? shade(cloth, k === 'coat' ? -0.12 : -0.28) : 1) : F[k];
    if (F === FAM_LOOK[family] && family === 'farm') o.hatType = 'brim';
    if (F === FAM_LOOK[family] && family === 'tactician') o.hatType = 'tricorne';
    if (offhand === 'shield') o.shield = 1; else if (offhand === false) delete o.shield;
    if (o.shield) o.shieldCol = shade(cloth, -0.1);
    var A = !fashion && REGION[realmOf(job)]; // regional accents on top of the job's own colours, never replacing them
    if (A) { if (typeof o.cape === 'string') o.cape = mix(o.cape, A.cape, 0.45); if (A.sash && !o.sash) o.sash = A.sash; if (!o.trim) o.trim = A.trim; if (A.fur && !o.fur) o.fur = A.fur; if (A.scarf && !o.scarf && !o.cape) o.scarf = A.scarf; }
    return o;
  }
  function npcLook(npc) {
    var h = O.util.hash(npc.id) >>> 0, role = (npc.title + npc.name + npc.type); // unsigned: palette indices must not go negative
    var cloth = /사제|신관|대사제/.test(role) ? '#e8e0c0' : /경비|감시|교관|기사/.test(role) ? '#6a7a95' : /상인|잡화|브로커/.test(role) ? '#c88a3a' : /연구|학자|스콜라|현자/.test(role) ? '#4a5aa0'
      : /촌장|행정관|총리|시종장/.test(role) ? '#8a3a5a' : /광부|채굴|대장장이|장인/.test(role) ? '#7a5a3a' : CLOTH[h % CLOTH.length];
    var o = { skin: SKIN[h % 4], hair: HAIR[(h >>> 3) % 6], hs: (h >>> 5) % 4, cloth: cloth, race: npc.race, beard: /촌장|광부|대장장이/.test(role) && h % 2 === 0, long: h % 3 === 0,
      weapon: /경비|감시|교관/.test(role) ? 'spear' : /연구|학자|현자|사서/.test(role) ? 'book' : null };
    if (/브로커|밀수|도굴꾼/.test(role)) o.hood = '#3a3040';
    if (/경비|기사/.test(role)) o.helm = '#9aa8c0';
    if (/사제|신관/.test(role)) { o.robe = 1; o.halo = /대사제/.test(role); }
    if (/현자|연구|학자|마법/.test(role)) { o.robe = 1; o.hat = shade(cloth, -0.3); }
    if (/촌장|행정관|총리|귀족|왕/.test(role)) { o.cape = shade(cloth, -0.3); o.trim = '#e8c050'; }
    if (/농부|목장|정원/.test(role)) { o.hat = '#d8ae88'; o.hatType = 'brim'; }
    if (/대장장이|장인|광부/.test(role)) o.apron = '#624034';
    if (/경비|감시/.test(role)) o.torso = 'plate';
    if (npc.race === 'spirit') o.spirit = 1;
    return o;
  }
  var flipCache = {}, flipN = 0;
  // rig frame for a look/animation, mirrored for left-facing entities
  function avatarSprite(look, anim, idx, face) {
    var c = O.rig.frame(look, anim, idx);
    if (face > 0) return c;
    var k = anim + idx + '|' + JSON.stringify(look);
    if (!flipCache[k]) { if (++flipN > 1200) { flipCache = {}; flipN = 1; } flipCache[k] = flip(c); }
    return flipCache[k];
  }

  // ---------------- monsters ----------------
  function monster(cls, w, h, grade, frame, night) {
    var key = 'mon:' + cls.body + cls.seed + ':' + w + 'x' + h + ':' + frame + (night ? 'n' : '');
    if (cache[key]) return cache[key];
    var pal = cls.palette, base = night ? shade(pal[0], -0.35) : pal[0], light = pal[1], dark = pal[2];
    var hi = shade(base, 0.3), lo = shade(base, -0.3);
    var W = Math.max(8, Math.round(w * 16)), Hh = Math.max(8, Math.round(h * 16));
    var c = canvas((W + 4) * SC, (Hh + 4) * SC), x = sctx(c.getContext('2d'), SC);
    var r = O.util.rng(cls.seed), cx = (W + 4) / 2, by = Hh + 2;
    var ph = (frame % 4) / 4 * Math.PI * 2, sn = Math.sin(ph), cs = Math.cos(ph), bob = Math.round(sn);
    function eye(ex, ey, big) { R(x, ex, ey, big ? 2 : 1, big ? 2 : 2, '#101010'); R(x, ex, ey, 1, 1, '#ffffff'); }
    switch (cls.body) {
      case 'slime': { // squash & stretch
        var sy = 1 + 0.13 * sn, sx = 1 - 0.1 * sn, ry = Hh * 0.36 * sy, rx = W * 0.45 * sx, cy0 = by - ry;
        E(x, cx, cy0, rx, ry, lo); E(x, cx, cy0 - 1, rx - 1, ry - 1, base);
        E(x, cx - rx * 0.35, cy0 - ry * 0.45, rx * 0.25, ry * 0.18, hi); R(x, cx - rx * 0.45, cy0 - ry * 0.6, 2, 1, '#ffffff');
        eye(cx - rx * 0.25, cy0 - ry * 0.1, true); eye(cx + rx * 0.2, cy0 - ry * 0.1, true);
        if (sn < -0.3) R(x, cx - 1, cy0 + ry * 0.3, 3, 1, lo); break;
      }
      case 'beast': { // quadruped gait: diagonal leg pairs alternate, head bobs, tail wags
        var bodyY = by - Hh * 0.48 + bob * 0.5, bl = W * 0.36, bh = Hh * 0.2;
        var legX = [cx - bl * 0.75, cx + bl * 0.65], legTop = bodyY + bh * 0.5;
        [[legX[0] + 2, sn, lo], [legX[1] + 2, -sn, lo]].forEach(function (L) { R(x, L[0] - L[1] * 2, legTop, 2, by - legTop - Math.max(0, L[1]) * 2, L[2]); }); // far legs
        R(x, cx - bl - W * 0.12, bodyY - bh * 0.3 + Math.round(sn * 1.5), W * 0.14, 2, dark); // tail
        E(x, cx, bodyY, bl, bh, base); E(x, cx, bodyY - bh * 0.45, bl * 0.8, bh * 0.35, hi); E(x, cx, bodyY + bh * 0.55, bl * 0.75, bh * 0.25, lo);
        [[legX[0], -sn], [legX[1], sn]].forEach(function (L) { var lift = Math.max(0, L[1]) * 2; R(x, L[0] + L[1] * 2, legTop, 3, by - legTop - lift, dark); R(x, L[0] + L[1] * 2, by - 1 - lift, 4, 1, shade(dark, -0.3)); });
        var hx = cx + bl * 0.95, hy = bodyY - bh * 0.6 + Math.round(cs);
        E(x, hx, hy, W * 0.15, Hh * 0.15, base); E(x, hx + W * 0.1, hy + 2, W * 0.08, Hh * 0.07, light);
        R(x, hx - 2, hy - Hh * 0.16 - 2, 2, 3, dark); if (r() < 0.6) { R(x, hx - 4, hy - Hh * 0.18, 2, 4, light); R(x, hx + 1, hy - Hh * 0.2, 2, 4, light); }
        eye(hx + 2, hy - 1, false); break;
      }
      case 'bug': { // tripod gait, antennae twitch
        var by2 = by - Hh * 0.38 + bob * 0.5;
        for (var i = 0; i < 6; i++) { var lx = cx - W * 0.28 + (i % 3) * W * 0.28, ph2 = (i % 2 ? sn : -sn) * 2, far = i >= 3; R(x, lx + ph2, by2, 2, by - by2 - (ph2 > 0 ? 1 : 0), far ? lo : dark); }
        E(x, cx - W * 0.22, by2, W * 0.2, Hh * 0.17, lo); E(x, cx + W * 0.05, by2 - 1, W * 0.22, Hh * 0.2, base); E(x, cx + W * 0.05, by2 - Hh * 0.12, W * 0.16, Hh * 0.07, hi);
        E(x, cx + W * 0.3, by2 - 1, W * 0.1, Hh * 0.12, base); eye(cx + W * 0.33, by2 - 2, false);
        R(x, cx + W * 0.32, by2 - Hh * 0.3 + bob, 1, Hh * 0.16, dark); R(x, cx + W * 0.36 + cs, by2 - Hh * 0.34, 1, Hh * 0.16, dark); break;
      }
      case 'bird': { // 4-phase wing flap, body bobs against it
        var byb = by - Hh * 0.5 - sn * 2, wy = -sn * Hh * 0.32;
        x.fillStyle = lo; x.beginPath(); x.moveTo(cx - W * 0.02, byb - 1); x.lineTo(cx - W * 0.36, byb + wy * 0.8 - 2); x.lineTo(cx + W * 0.04, byb + 2); x.fill(); // far wing
        R(x, cx - W * 0.34, byb, W * 0.14, 2, dark); // tail
        E(x, cx, byb, W * 0.22, Hh * 0.18, base); E(x, cx + W * 0.02, byb - Hh * 0.08, W * 0.15, Hh * 0.07, hi); E(x, cx + W * 0.02, byb + Hh * 0.1, W * 0.14, Hh * 0.06, light);
        E(x, cx + W * 0.2, byb - Hh * 0.12, W * 0.1, Hh * 0.1, base); R(x, cx + W * 0.29, byb - Hh * 0.12, 3, 1, '#f0c040'); eye(cx + W * 0.22, byb - Hh * 0.16, false);
        x.fillStyle = light; x.beginPath(); x.moveTo(cx - W * 0.05, byb - 2); x.lineTo(cx - W * 0.46, byb + wy - 3); x.lineTo(cx - W * 0.3, byb + wy + 1); x.lineTo(cx + W * 0.06, byb + 2); x.fill(); // near wing
        break;
      }
      case 'fish': { // body undulation + tail sweep
        var byf = by - Hh * 0.45 + bob * 0.5;
        x.fillStyle = dark; x.beginPath(); x.moveTo(cx - W * 0.3, byf); x.lineTo(cx - W * 0.48, byf - Hh * 0.18 + sn * 3); x.lineTo(cx - W * 0.48, byf + Hh * 0.18 + sn * 3); x.fill();
        E(x, cx, byf, W * 0.36, Hh * 0.22, base); E(x, cx, byf - Hh * 0.1, W * 0.28, Hh * 0.07, hi); E(x, cx, byf + Hh * 0.12, W * 0.26, Hh * 0.06, light);
        R(x, cx - W * 0.05, byf - Hh * 0.3 + Math.round(cs), W * 0.18, 2, dark); for (var st2 = 0; st2 < 3; st2++) R(x, cx - W * 0.15 + st2 * W * 0.1, byf - 2, 1, 4, lo);
        eye(cx + W * 0.22, byf - 2, true); break;
      }
      case 'plant': { // stem sways, head snaps
        var top = cx + sn * 2;
        x.fillStyle = '#2f6a2a'; for (var t2 = 0; t2 <= 10; t2++) { var tt = t2 / 10; x.fillRect(Math.round(cx + (top - cx) * tt * tt - 1), Math.round(by - Hh * 0.62 * tt), 3, 2); }
        for (var k = 0; k < 3; k++) E(x, cx + (k - 1) * W * 0.25 + sn * k * 0.6, by - Hh * (0.3 + k * 0.12), W * 0.16, Hh * 0.07, k % 2 ? '#6ab04a' : '#4a8a3a');
        E(x, top, by - Hh * 0.75 - Math.max(0, cs), W * 0.26, Hh * 0.2, base); E(x, top - 2, by - Hh * 0.82, W * 0.12, Hh * 0.07, hi);
        R(x, top - W * 0.14, by - Hh * 0.68, W * 0.28, 1 + (cs > 0 ? 1 : 0), '#2a0a0a'); eye(top - 3, by - Hh * 0.8, false); eye(top + 2, by - Hh * 0.8, false); break;
      }
      case 'ghost': { // floats, wisps ripple
        var gy = by - Hh * 0.55 - Math.round(sn * 2);
        x.globalAlpha = 0.85; E(x, cx, gy, W * 0.32, Hh * 0.36, base); E(x, cx - W * 0.1, gy - Hh * 0.18, W * 0.14, Hh * 0.1, hi);
        for (var t3 = 0; t3 < 4; t3++) E(x, cx - W * 0.24 + t3 * W * 0.16, gy + Hh * 0.34 + Math.round(Math.sin(ph + t3 * 1.4) * 1.5), W * 0.08, Hh * 0.08, base);
        x.globalAlpha = 1; R(x, cx - W * 0.12, gy - 2, 2, 3, '#ffffff'); R(x, cx + W * 0.06, gy - 2, 2, 3, '#ffffff'); R(x, cx - W * 0.04, gy + 3, 3, 1 + (sn > 0 ? 1 : 0), '#202040'); break;
      }
      case 'golem': case 'titan': { // heavy stomp: weight shifts, arms swing, legs lift in turn
        var gw = W * 0.7, sh2 = Math.round(sn);
        R(x, cx - gw * 0.35, by - Hh * 0.3 - Math.max(0, sn) * 2, gw * 0.25, Hh * 0.3, lo); R(x, cx + gw * 0.1, by - Hh * 0.3 - Math.max(0, -sn) * 2, gw * 0.25, Hh * 0.3, dark);
        R(x, cx - gw / 2 + sh2, by - Hh * 0.75, gw, Hh * 0.47, base); R(x, cx - gw / 2 + sh2, by - Hh * 0.75, gw, 3, hi); R(x, cx - gw / 2 + sh2, by - Hh * 0.32, gw, 2, lo);
        R(x, cx - gw * 0.1 + sh2, by - Hh * 0.6, 1, Hh * 0.2, lo); R(x, cx + gw * 0.15 + sh2, by - Hh * 0.55, Hh * 0.12, 1, lo); // cracks
        R(x, cx - gw * 0.3 + sh2, by - Hh * 0.95, gw * 0.6, Hh * 0.22, cls.body === 'titan' ? '#c89a70' : base); R(x, cx - gw * 0.3 + sh2, by - Hh * 0.95, gw * 0.6, 2, hi);
        R(x, cx - gw * 0.15 + sh2, by - Hh * 0.88, 2, 2, '#ffd040'); R(x, cx + gw * 0.08 + sh2, by - Hh * 0.88, 2, 2, '#ffd040');
        R(x, cx - gw / 2 - W * 0.12 + sh2, by - Hh * 0.72 + Math.round(sn * 2), W * 0.12, Hh * 0.4, dark); R(x, cx + gw / 2 + sh2, by - Hh * 0.72 - Math.round(sn * 2), W * 0.12, Hh * 0.4, lo); break;
      }
      case 'serpent': { // travelling sine wave
        for (var s2 = 0; s2 < 7; s2++) { var sxp = cx - W * 0.42 + s2 * W * 0.13, syp = by - Hh * 0.25 - Math.sin(s2 * 1.1 - ph) * Hh * 0.12; E(x, sxp, syp, W * 0.1, Hh * 0.12, s2 % 2 ? base : light); R(x, sxp - 1, syp - Hh * 0.08, 2, 1, hi); }
        var hy2 = by - Hh * 0.45 - Math.sin(7 * 1.1 - ph) * Hh * 0.06;
        E(x, cx + W * 0.42, hy2, W * 0.12, Hh * 0.14, base); R(x, cx + W * 0.46, hy2 - 2, 2, 2, '#ff3030'); if (sn > 0) R(x, cx + W * 0.53, hy2 + 1, 3, 1, '#ff6080');
        if (/히드라|다두사/.test(cls.name || '')) { E(x, cx + W * 0.3, by - Hh * 0.7 + bob, W * 0.1, Hh * 0.12, base); E(x, cx + W * 0.15, by - Hh * 0.62 - bob, W * 0.1, Hh * 0.12, base); } break;
      }
      case 'boss_dragon': { // big wing beat, tail sway, breathing
        var wy2 = -sn * Hh * 0.25;
        x.fillStyle = lo; x.beginPath(); x.moveTo(cx - W * 0.02, by - Hh * 0.52); x.lineTo(cx - W * 0.22, by - Hh * 0.92 + wy2); x.lineTo(cx + W * 0.12, by - Hh * 0.56); x.fill();
        R(x, cx - W * 0.48, by - Hh * 0.38 + Math.round(sn * 2), W * 0.18, 3, base); // tail
        R(x, cx - W * 0.2, by - Hh * 0.22, 4, Hh * 0.22, lo); R(x, cx + W * 0.15, by - Hh * 0.22, 4, Hh * 0.22, dark);
        E(x, cx, by - Hh * 0.4 - bob * 0.5, W * 0.32, Hh * 0.2, base); E(x, cx, by - Hh * 0.47, W * 0.25, Hh * 0.07, hi); E(x, cx, by - Hh * 0.33, W * 0.24, Hh * 0.06, light);
        E(x, cx + W * 0.32, by - Hh * 0.65 - bob, W * 0.13, Hh * 0.12, base); R(x, cx + W * 0.4, by - Hh * 0.68 - bob, 3, 2, '#ffd040');
        x.fillStyle = dark; x.beginPath(); x.moveTo(cx - W * 0.05, by - Hh * 0.5); x.lineTo(cx - W * 0.32, by - Hh * 0.98 + wy2); x.lineTo(cx - W * 0.1, by - Hh * 0.85 + wy2); x.lineTo(cx + W * 0.15, by - Hh * 0.55); x.fill(); break;
      }
      case 'kraken': { // tentacles wave out of phase
        for (var q = 0; q < 6; q++) { var txp = cx - W * 0.35 + q * W * 0.14, wav = Math.sin(ph + q * 1.1); x.fillStyle = q % 2 ? base : dark; for (var tq = 0; tq < 8; tq++) x.fillRect(Math.round(txp + Math.sin(ph + q + tq * 0.5) * 2 * (tq / 8)), Math.round(by - Hh * 0.38 + tq * Hh * 0.045 + wav), 3, 2); }
        E(x, cx, by - Hh * 0.6 - bob, W * 0.3, Hh * 0.3, base); E(x, cx - W * 0.08, by - Hh * 0.72 - bob, W * 0.14, Hh * 0.1, hi);
        R(x, cx - W * 0.1, by - Hh * 0.62 - bob, 3, 3, '#ffff60'); R(x, cx + W * 0.06, by - Hh * 0.62 - bob, 3, 3, '#ffff60'); break;
      }
      case 'core': { // pulsing orb, orbiting ring
        var pr = W * 0.28 + sn;
        E(x, cx, by - Hh * 0.5, pr, pr * Hh / W, base); E(x, cx - W * 0.06, by - Hh * 0.56, W * 0.1, Hh * 0.1, light); R(x, cx - W * 0.08, by - Hh * 0.6, 2, 1, '#ffffff');
        x.strokeStyle = light; x.lineWidth = 1; x.beginPath(); x.ellipse(cx, by - Hh * 0.5, W * 0.45, Hh * 0.12, ph * 0.5, 0, Math.PI * 2); x.stroke(); break;
      }
      default: { // humanoid / undead: rig walk cycle scaled to the monster's size
        var hl = { skin: cls.body === 'undead' ? '#d8d0c0' : '#c89a70', hair: dark, cloth: base, cloth2: dark, weapon: r() < 0.5 ? 'sword' : 'axe' };
        if (cls.body !== 'undead' && r() < 0.4) hl.hood = dark; if (cls.body === 'undead') hl.boot = '#5a5050';
        var hs = O.rig.frame(hl, 'walk', frame * 3), RG = O.rig, sc = Hh * SC / 44, re = x.__real;
        re.imageSmoothingEnabled = false;
        re.drawImage(hs, 0, 0, RG.CW, RG.CH, Math.round(cx * SC - RG.FX * sc), Math.round(by * SC - RG.FY * sc), Math.round(RG.CW * sc), Math.round(RG.CH * sc));
        return (cache[key] = snap(c));
      }
    }
    if (grade >= 4) { var re2 = x.__real; re2.globalCompositeOperation = 'source-atop'; re2.fillStyle = 'rgba(255,220,120,0.18)'; re2.fillRect(0, 0, c.width, c.height); re2.globalCompositeOperation = 'source-over'; } // tint the body only
    return (cache[key] = snap(outline(rimLight(c))));
  }

  // ---------------- tiles & backgrounds ----------------
  var THEME = {
    plains: { top: '#3f804c', fill: '#4a302a', plat: '#7d5442', sky: ['#7ec8f0', '#d8f0ff'], far: '#8fb0c8', mid: '#5a9a5a', acc: '#e8e070' },
    forest: { top: '#2c6440', fill: '#352322', plat: '#624034', sky: ['#6ab0d0', '#c8e8d0'], far: '#5a8a6a', mid: '#2f6a3a', acc: '#a0e080' },
    snow: { top: '#d6dee7', fill: '#425068', plat: '#8d9bb0', sky: ['#a8c8e8', '#f0f8ff'], far: '#c8d8f0', mid: '#e8f0ff', acc: '#ffffff' },
    desert: { top: '#b98a68', fill: '#624034', plat: '#9a6c52', sky: ['#f0c880', '#fff0c8'], far: '#e0b070', mid: '#c89a58', acc: '#fff0a0' },
    swamp: { top: '#2c6440', fill: '#24181a', plat: '#4a302a', sky: ['#7a8a6a', '#b8c0a0'], far: '#5a6a4a', mid: '#3a4a2a', acc: '#a0c060' },
    volcano: { top: '#5a3a30', fill: '#3a2a26', plat: '#6a4a3a', sky: ['#7a3a2a', '#d8803a'], far: '#5a2a20', mid: '#3a1a18', acc: '#ff8030' },
    coast: { top: '#b98a68', fill: '#624034', plat: '#7d5442', sky: ['#6ac0f0', '#d8f4ff'], far: '#4a90c8', mid: '#3a80b8', acc: '#ffffff' },
    mountain: { top: '#56657e', fill: '#323e53', plat: '#56657e', sky: ['#7aa8d8', '#e0ecf8'], far: '#8a9ab0', mid: '#6a7a8a', acc: '#f0f0f0' },
    cave: { top: '#6a6058', fill: '#3a342e', plat: '#5a5048', sky: ['#1a1614', '#2a2420'], far: '#2a2420', mid: '#3a322a', acc: '#8a7a60' },
    crystal: { top: '#8a6ab0', fill: '#3a2a4a', plat: '#7a5aa0', sky: ['#1a1428', '#3a2a50'], far: '#4a3a70', mid: '#6a4aa0', acc: '#e0a0ff' },
    dwarf: { top: '#8a7a6a', fill: '#4a4038', plat: '#9a8060', sky: ['#2a2018', '#4a3a28'], far: '#4a3a2a', mid: '#6a5038', acc: '#ffc060' },
    necro: { top: '#5a5a5a', fill: '#2a2a2e', plat: '#4a4a50', sky: ['#14141a', '#2a2a38'], far: '#2a2a38', mid: '#3a3a48', acc: '#a0ffb0' },
    abyss: { top: '#2a4a6a', fill: '#141e2a', plat: '#2a3a50', sky: ['#05080e', '#101a28'], far: '#0a1420', mid: '#14243a', acc: '#60e0ff' },
    inferno: { top: '#6a2a1a', fill: '#2a1410', plat: '#5a2a1a', sky: ['#2a0a06', '#6a1a0a'], far: '#4a1208', mid: '#6a1a0a', acc: '#ffa030' },
    void: { top: '#3a1a4a', fill: '#14081a', plat: '#4a2a5a', sky: ['#05020a', '#1a0a28'], far: '#2a0a3a', mid: '#3a1a50', acc: '#ff40f0' },
    sky: { top: '#b0bccb', fill: '#56657e', plat: '#d6dee7', sky: ['#5ab0f0', '#e0f4ff'], far: '#ffffff', mid: '#e8f4ff', acc: '#ffe080' },
    cloud: { top: '#b0bccb', fill: '#56657e', plat: '#d6dee7', sky: ['#9ac0e8', '#f0e8ff'], far: '#f0f0ff', mid: '#c8e0f0', acc: '#ffc0e0' },
    wind: { top: '#8d9bb0', fill: '#425068', plat: '#b0bccb', sky: ['#6aa0d0', '#d0e8f8'], far: '#a0b8d0', mid: '#8aa0b8', acc: '#ffffff' },
    city: { top: '#d6dee7', fill: '#6f7e96', plat: '#d6dee7', sky: ['#7ab8f0', '#fff0e0'], far: '#f8f0e0', mid: '#e0d0b8', acc: '#ffd860' },
    storm: { top: '#7a7a8a', fill: '#4a4a5a', plat: '#8a8a9a', sky: ['#2a2a3a', '#5a5a70'], far: '#3a3a4a', mid: '#4a4a5a', acc: '#e0e0ff' },
    coral: { top: '#e8a8a0', fill: '#3a6a8a', plat: '#e07a7a', sky: ['#2a80b8', '#60c0e0'], far: '#2a7ab0', mid: '#1a6aa0', acc: '#ffd0a0' },
    seacity: { top: '#c8d8e0', fill: '#3a5a7a', plat: '#d8e0e8', sky: ['#1a6aa0', '#4aa0d0'], far: '#1a5a90', mid: '#2a6aa0', acc: '#ffe0a0' },
    seaforest: { top: '#3a8a6a', fill: '#1a3a4a', plat: '#2a7a5a', sky: ['#0a4a6a', '#2a8aa0'], far: '#0a3a5a', mid: '#1a5a5a', acc: '#80ffd0' },
    seamount: { top: '#4a5a6a', fill: '#1a2a3a', plat: '#5a6a7a', sky: ['#082a44', '#1a4a6a'], far: '#0a2a40', mid: '#14344a', acc: '#ff8040' },
    deep: { top: '#1a2a3a', fill: '#05101a', plat: '#2a3a4a', sky: ['#020408', '#081420'], far: '#040a12', mid: '#08141e', acc: '#40c0ff' }
  };
  function mix(a, b, t) { var A = rgb(a), B = rgb(b); return hex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t); }
  function rgba(c, a) { var p = rgb(c); return 'rgba(' + p[0] + ',' + p[1] + ',' + p[2] + ',' + a + ')'; }
  // 24 px ladder and lava tiles (the ground itself is painted per pixel by client/terrain.js)
  function tile(theme, kind, v) {
    v = v || 0;
    var key = 'tile:' + theme + kind + v; if (cache[key]) return cache[key];
    var P = THEME[theme] || THEME.plains, T2 = PX, c = canvas(T2, T2), x = c.getContext('2d'), r = O.util.rng(O.util.hash(key)), i;
    if (kind === 'ladder') {
      R(x, 7, 0, 3, T2, '#9a7038'); R(x, 14, 0, 3, T2, '#9a7038'); R(x, 7, 0, 1, T2, '#d0a868'); R(x, 14, 0, 1, T2, '#d0a868'); R(x, 9, 0, 1, T2, '#6a4a20'); R(x, 16, 0, 1, T2, '#6a4a20');
      for (var k = 0; k < 4; k++) { R(x, 7, k * 6 + 2, 10, 2, '#8a6a3a'); R(x, 7, k * 6 + 2, 10, 1, '#b08a50'); R(x, 7, k * 6 + 4, 10, 1, '#4a3018'); }
    } else if (kind === 'hazard') {
      R(x, 0, 0, T2, T2, '#d8461a');
      for (i = 0; i < 9; i++) R(x, Math.floor(r() * 21), Math.floor(r() * 21), 3 + Math.floor(r() * 3), 2, r() < 0.5 ? '#ffd040' : '#ff8a2a');
      for (i = 0; i < 4; i++) { var kx = Math.floor(r() * 18), ky = Math.floor(r() * 18); R(x, kx, ky, 5, 3, '#6a2410'); R(x, kx + 1, ky, 3, 1, '#8a3418'); }
      R(x, 0, 0, T2, 1, '#fff0a0'); R(x, 0, 1, T2, 1, '#ffc050');
    }
    return (cache[key] = snap(c));
  }
  // small props standing on top surfaces
  var DECOR = { plains: ['grass', 'tallgrass', 'flower', 'flower', 'rock', 'bush'], forest: ['grass', 'fern', 'mushroom', 'flower', 'rock', 'bush', 'tallgrass'], snow: ['snowtuft', 'rock', 'snowtuft'],
    desert: ['cactus', 'rock', 'bone', 'drygrass'], swamp: ['reed', 'reed', 'mushroom', 'tallgrass', 'bush'], volcano: ['rock', 'ember', 'rock'], coast: ['shell', 'tallgrass', 'rock', 'bush'],
    mountain: ['rock', 'grass', 'flower', 'tallgrass'], cave: ['rock', 'mushroom', 'stalag'], crystal: ['crystal', 'crystal', 'rock'], dwarf: ['rock', 'lantern', 'stalag'],
    necro: ['bone', 'rock', 'tomb'], abyss: ['crystal', 'rock'], inferno: ['ember', 'rock'], void: ['crystal', 'rock'], sky: ['cloudtuft', 'flower'], cloud: ['cloudtuft', 'flower'],
    wind: ['grass', 'rock'], city: ['flower', 'lamp'], storm: ['rock'], coral: ['coral', 'kelp', 'shell'], seacity: ['coral', 'shell'], seaforest: ['kelp', 'kelp', 'coral'],
    seamount: ['rock', 'coral'], deep: ['kelp', 'crystal'] };
  var FLOWER = ['#ff6a8a', '#ffd84a', '#ffffff', '#8ac8ff', '#c88aff'];
  // props standing on top surfaces, drawn at full resolution on a 24x24 canvas, bottom-aligned (baseline y = 23)
  function decor(theme, kind, v) {
    var key = 'dec:' + theme + kind + v; if (cache[key]) return cache[key];
    var P = THEME[theme] || THEME.plains, c = canvas(24, 24), x = c.getContext('2d'), r = O.util.rng(O.util.hash(key)), b = 23, i, k, y;
    var T1 = shade(P.top, -0.16), T2 = P.top, T3 = shade(P.top, 0.2), T4 = shade(P.top, 0.4), RK = [shade(P.fill, -0.4), shade(P.fill, 0.06), shade(P.fill, 0.26), shade(P.fill, 0.46)];
    function blob(cx, cy, rx, ry, cols) { for (y = -ry; y <= ry; y++) { var w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry + 0.25)))); R(x, cx - w, cy + y, w * 2 + 1, 1, y < -ry * 0.35 ? cols[2] : y < ry * 0.4 ? cols[1] : cols[0]); } R(x, cx - Math.round(rx * 0.5), cy - ry + 1, Math.max(1, Math.round(rx * 0.5)), 1, cols[3] || cols[2]); }
    var thin = /grass|fern|flower|reed|kelp/.test(kind);
    switch (kind) {
      case 'grass': case 'drygrass': case 'tallgrass': { // blades of three tones leaning at the tips
        var gc = kind === 'drygrass' ? ['#8a6a38', '#b08a50', '#dcbc78'] : [T1, T2, T3], n = kind === 'tallgrass' ? 9 : 6, hm = kind === 'tallgrass' ? 14 : 8;
        for (i = 0; i < n; i++) { var gx = 3 + Math.floor(i * 18 / n + r() * 2), gh = 3 + Math.floor(r() * (hm - 2)), ln = r() < 0.5 ? -1 : 1;
          for (k = 0; k < gh; k++) R(x, gx + (k > gh * 0.6 ? ln : 0), b - k, 1, 1, gc[k > gh - 2 ? 2 : k > gh / 2 ? 1 : 0]); }
        if (kind === 'tallgrass' && v % 2) { R(x, 12, b - 15, 1, 3, '#e8d890'); R(x, 7, b - 12, 1, 2, '#e8d890'); } // seed heads
        break; }
      case 'fern': for (i = 0; i < 2; i++) { var fx = 8 + i * 7, fh = 9 + Math.floor(r() * 4);
        for (k = 0; k < fh; k++) { var sx = fx + Math.round(Math.sin(k * 0.25) * 1); R(x, sx, b - k, 1, 1, T1);
          if (k > 1 && k % 2 === 0) { var fl = Math.max(1, Math.round((fh - k) * 0.5)); R(x, sx - fl, b - k - 1, fl, 1, k % 4 ? T2 : T3); R(x, sx + 1, b - k, fl, 1, k % 4 ? T3 : T2); } } }
        break;
      case 'flower': { var fc = FLOWER[v % FLOWER.length], fd = shade(fc, -0.28);
        R(x, 11, b - 7, 1, 8, T1); R(x, 9, b - 3, 2, 1, T2); R(x, 12, b - 5, 2, 1, T3);
        R(x, 10, b - 10, 3, 3, fc); R(x, 11, b - 11, 1, 5, fc); R(x, 9, b - 9, 5, 1, fc); R(x, 10, b - 8, 1, 1, fd); R(x, 12, b - 8, 1, 1, fd); R(x, 11, b - 9, 1, 1, '#fff2a0');
        if (v % 2) { R(x, 15, b - 5, 1, 6, T1); R(x, 14, b - 7, 3, 2, fc); R(x, 15, b - 8, 1, 1, fc); R(x, 15, b - 7, 1, 1, '#fff2a0'); }
        if (v % 3 === 0) { R(x, 6, b - 4, 1, 5, T1); R(x, 5, b - 6, 3, 2, FLOWER[(v + 2) % FLOWER.length]); }
        break; }
      case 'bush': blob(12, b - 5, 9, 5, [shade(P.top, -0.32), T1, T2, T3]); blob(8, b - 8, 5, 3, [T1, T2, T3, T4]); blob(15, b - 9, 5, 3, [T1, T2, T3, T4]);
        for (i = 0; i < 9; i++) R(x, 5 + Math.floor(r() * 14), b - 11 + Math.floor(r() * 9), 1, 1, r() < 0.5 ? T4 : shade(P.top, -0.3));
        if (v % 2 && /plains|forest|coast/.test(theme)) for (i = 0; i < 4; i++) R(x, 6 + Math.floor(r() * 12), b - 10 + Math.floor(r() * 7), 1, 1, v % 4 === 1 ? '#e84a5a' : '#f0e0ff');
        break;
      case 'rock': { var rw = 6 + (v % 3), rh = 4 + (v % 2);
        for (y = 0; y <= rh; y++) { var ww = Math.round(rw * Math.sqrt(1 - Math.pow((rh - y) / (rh + 1), 2))); R(x, 12 - ww, b - y, ww * 2, 1, y < 2 ? RK[0] : RK[1]); }
        R(x, 13 - rw + 1, b - rh + 1, rw, 1, RK[3]); R(x, 12 - rw + 1, b - rh + 2, rw - 1, 1, RK[2]); R(x, 13, b - rh + 2, 1, 2, RK[0]); R(x, 14, b - rh + 4, 1, 1, RK[0]);
        if (v % 2) { R(x, 18, b - 1, 3, 2, RK[1]); R(x, 18, b - 2, 2, 1, RK[2]); }
        if (/forest|swamp|plains|seaforest/.test(theme)) { R(x, 9, b - rh, 4, 1, T2); R(x, 10, b - rh - 1, 2, 1, T3); }
        break; }
      case 'mushroom': { var cap = v % 2 ? ['#9a2a26', '#d84a3a', '#f06a54'] : ['#8a6a3a', '#c8a060', '#e8c888'];
        R(x, 11, b - 5, 3, 6, '#e8e0d0'); R(x, 11, b - 5, 1, 6, '#ffffff'); R(x, 13, b - 5, 1, 6, '#b8b0a0'); R(x, 10, b - 3, 5, 1, '#d0c8b8');
        blob(12, b - 7, 6, 3, [cap[0], cap[1], cap[2]]); R(x, 7, b - 5, 11, 1, '#5a4030');
        R(x, 9, b - 9, 2, 1, '#ffffff'); R(x, 14, b - 8, 1, 1, '#ffffff'); R(x, 12, b - 10, 1, 1, '#ffffff');
        if (v % 3 === 0) { R(x, 17, b - 2, 2, 3, '#e8e0d0'); R(x, 16, b - 4, 4, 2, cap[1]); R(x, 16, b - 4, 1, 1, cap[2]); }
        break; }
      case 'snowtuft': blob(12, b - 3, 8, 3, ['#9fbcd8', '#d8e8f6', '#ffffff', '#ffffff']); R(x, 6, b - 8, 1, 4, '#5a4a3a'); R(x, 16, b - 7, 1, 3, '#5a4a3a'); R(x, 5, b - 9, 3, 1, '#ffffff'); R(x, 15, b - 8, 3, 1, '#ffffff'); break;
      case 'cactus': { var C0 = '#2f6a34', C1 = '#4a9a4a', C2 = '#6ac06a';
        R(x, 10, b - 15, 5, 16, C1); R(x, 10, b - 15, 1, 16, C2); R(x, 14, b - 15, 1, 16, C0); R(x, 12, b - 15, 1, 16, C0); R(x, 11, b - 16, 3, 1, C1);
        R(x, 5, b - 10, 3, 5, C1); R(x, 5, b - 6, 5, 2, C1); R(x, 5, b - 10, 1, 4, C2); R(x, 17, b - 12, 3, 6, C1); R(x, 15, b - 7, 5, 2, C1); R(x, 19, b - 12, 1, 6, C0);
        for (i = 0; i < 8; i++) R(x, 9 + (i % 2) * 7, b - 14 + i * 2, 1, 1, '#e8e8c0');
        if (v % 2) { R(x, 11, b - 18, 3, 2, '#ff7aa8'); R(x, 12, b - 19, 1, 1, '#ffd0e0'); }
        break; }
      case 'bone': R(x, 6, b - 1, 11, 2, '#e8e0d0'); R(x, 4, b - 2, 3, 3, '#e8e0d0'); R(x, 16, b - 2, 3, 3, '#e8e0d0'); R(x, 6, b - 1, 11, 1, '#b8b0a0');
        if (v % 2) { R(x, 9, b - 7, 6, 5, '#e8e0d0'); R(x, 10, b - 3, 4, 1, '#e8e0d0'); R(x, 10, b - 6, 1, 2, '#2a2420'); R(x, 13, b - 6, 1, 2, '#2a2420'); R(x, 11, b - 3, 2, 1, '#b8b0a0'); } break;
      case 'reed': for (k = 0; k < 4; k++) { var rx = 6 + k * 4, rh2 = 11 + Math.floor(r() * 5); R(x, rx, b - rh2, 1, rh2 + 1, k % 2 ? '#6a8a3a' : '#7a9a4a'); R(x, rx, b - rh2 - 3, 1, 4, '#7a4a24'); R(x, rx, b - rh2 - 3, 1, 1, '#a06a3a'); R(x, rx + 1, b - rh2 + 3, 2, 1, '#8aaa4a'); } break;
      case 'ember': blob(12, b - 2, 6, 3, ['#241814', '#3a2a26', '#4a3a34', '#5a4a40']); R(x, 9, b - 3, 2, 1, '#ffb040'); R(x, 13, b - 2, 3, 1, '#ff6020'); R(x, 11, b - 4, 1, 1, '#ffd890'); break;
      case 'shell': for (k = 0; k < 4; k++) R(x, 9 + k, b - 3 + (k % 2), 1, 3 - (k % 2), k % 2 ? '#e8b0a8' : '#f8d8d0'); R(x, 8, b, 6, 1, '#c88880'); R(x, 13, b - 2, 2, 2, '#ffe8e0'); break;
      case 'stalag': { var SG = [shade(P.fill, -0.2), shade(P.fill, 0.15), shade(P.fill, 0.35)];
        for (y = 0; y < 12; y++) { var hw = Math.max(0, Math.round((12 - y) * 0.4)); R(x, 11 - hw, b - y, hw * 2 + 2, 1, SG[1]); R(x, 11 - hw, b - y, 1, 1, SG[2]); R(x, 12 + hw, b - y, 1, 1, SG[0]); if (y % 4 === 1) R(x, 11 - hw, b - y, hw * 2 + 2, 1, SG[0]); }
        if (v % 2) for (y = 0; y < 6; y++) R(x, 17, b - y, 2, 1, y > 3 ? SG[2] : SG[1]);
        break; }
      case 'crystal': { var A1 = P.acc, A0 = shade(P.acc, -0.32), A2 = shade(P.acc, 0.35);
        [[11, 12 + v % 3], [7, 7], [15, 9]].forEach(function (s, j) { for (y = 0; y < s[1]; y++) { var cw = Math.max(1, Math.round(2.5 * (1 - y / (s[1] + 1)))); R(x, s[0] - cw, b - y, cw, 1, j ? A0 : A1); R(x, s[0], b - y, cw, 1, j ? shade(A0, -0.2) : A0); } R(x, s[0] - 1, b - s[1] + 1, 1, 2, A2); });
        R(x, 10, b - 9 - v % 3, 1, 1, '#ffffff'); break; }
      case 'lantern': R(x, 11, b - 16, 2, 17, '#4a3a2a'); R(x, 11, b - 16, 1, 17, '#6a5a4a'); R(x, 8, b - 17, 8, 2, '#3a2a1a'); R(x, 9, b - 15, 6, 6, '#ffd060'); R(x, 9, b - 15, 6, 1, '#2a1a10'); R(x, 9, b - 10, 6, 1, '#2a1a10'); R(x, 10, b - 14, 2, 3, '#fff6c0'); R(x, 9, b - 15, 1, 6, '#2a1a10'); R(x, 14, b - 15, 1, 6, '#2a1a10'); break;
      case 'tomb': { var G0 = '#5a5a62', G1 = '#8a8a92', G2 = '#a8a8b2';
        R(x, 7, b - 10, 10, 11, G1); R(x, 8, b - 12, 8, 2, G1); R(x, 9, b - 13, 6, 1, G1); R(x, 7, b - 10, 1, 11, G2); R(x, 16, b - 10, 1, 11, G0); R(x, 8, b - 12, 1, 2, G2);
        R(x, 11, b - 10, 2, 6, G0); R(x, 9, b - 8, 6, 2, G0); R(x, 14, b - 3, 1, 3, G0); R(x, 15, b - 1, 1, 1, G0);
        if (/necro|swamp/.test(theme)) { R(x, 7, b - 2, 3, 2, '#4a6a3a'); R(x, 14, b - 11, 2, 1, '#4a6a3a'); } break; }
      case 'cloudtuft': blob(12, b - 3, 8, 3, ['#c8d4e6', '#e8eef6', '#ffffff', '#ffffff']); blob(8, b - 5, 4, 3, ['#d8e0ee', '#f0f4fa', '#ffffff', '#ffffff']); blob(15, b - 6, 4, 3, ['#d8e0ee', '#f0f4fa', '#ffffff', '#ffffff']); break;
      case 'lamp': R(x, 11, b - 19, 2, 20, '#4a4a5a'); R(x, 11, b - 19, 1, 20, '#6a6a7a'); R(x, 9, b, 6, 1, '#3a3a4a'); R(x, 8, b - 21, 8, 1, '#3a3a4a'); R(x, 9, b - 23, 6, 2, '#fff0a0'); R(x, 10, b - 23, 2, 1, '#ffffff'); R(x, 9, b - 20, 6, 1, '#5a5a6a'); break;
      case 'coral': { var CO = ['#c84a5a', '#ff7a8a', '#ffb0b0'];
        R(x, 11, b - 9, 2, 10, CO[1]); R(x, 7, b - 6, 2, 5, CO[1]); R(x, 8, b - 2, 4, 2, CO[1]); R(x, 15, b - 8, 2, 6, CO[1]); R(x, 12, b - 3, 4, 2, CO[1]);
        R(x, 11, b - 9, 1, 3, CO[2]); R(x, 7, b - 6, 1, 2, CO[2]); R(x, 15, b - 8, 1, 2, CO[2]); R(x, 12, b - 8, 1, 8, CO[0]); R(x, 16, b - 7, 1, 5, CO[0]); break; }
      case 'kelp': for (k = 0; k < 2; k++) for (y = 0; y < 15 - k * 4; y++) { var kx = 9 + k * 6 + Math.round(Math.sin(y * 0.5 + v + k) * 1.5); R(x, kx, b - y, 2, 1, y % 3 ? '#3a8a4a' : '#5aaa5a'); if (y % 4 === 2) R(x, kx + 2, b - y, 2, 1, '#4a9a50'); } break;
    }
    return (cache[key] = snap(thin ? c : outline(c, rgba(shade(P.fill, -0.6), 0.9))));
  }

  // ---- cinematic parallax: per realm four silhouette layers (far -> near) as hard-edged masks. The renderer tints each
  // between the sky haze and the realm's dark tone (atmospheric perspective); mask alpha 254 marks a lit top edge (rim
  // light). Emissive lights (windows, lanterns, crystals, lava, spirit lights) are listed per layer and drawn additive
  // after the ambient tint, so they stay bright at night. Every layer tiles every LW px.
  var LW = 960, LH = 270, pxCur = null;
  var SCENE = { plains: 'hills', forest: 'woods', swamp: 'woods', snow: 'peaks', mountain: 'peaks', desert: 'dunes', volcano: 'fire', inferno: 'fire',
    coast: 'coast', cave: 'cave', crystal: 'cave', dwarf: 'cave', necro: 'cave', abyss: 'cave', void: 'cave', sky: 'sky', cloud: 'sky', wind: 'sky',
    city: 'sky', storm: 'sky', coral: 'sea', seacity: 'sea', seaforest: 'sea', seamount: 'sea', deep: 'sea' };
  function parallax(theme) {
    if (pxCur && pxCur.theme === theme) return pxCur.layers;
    var r = O.util.rng(O.util.hash('px:' + theme)), fam = SCENE[theme] || 'hills';
    var layers = [0, 1, 2, 3].map(function (i) {
      var c = canvas(LW, LH), g = c.getContext('2d'), L = [];
      g.fillStyle = '#fff'; g.strokeStyle = '#fff';
      var rim = DRAW[fam](g, i, r, L, theme) || 1;
      return { cls: edges(c, rim), lights: L, par: [0.05, 0.12, 0.24, 0.42][i], v: [0.12, 0.22, 0.36, 0.55][i], t: [0.3, 0.5, 0.7, 0.88][i], k: '' };
    });
    pxCur = { theme: theme, layers: layers };
    return layers;
  }
  // per-pixel classes of a finished layer: canvas shapes are white (hard alpha, a rim on their top `rim` px, a lit band under
  // it) or grey (in shadow: a castle against a sunlit range); pixels range() painted stay black and keep the class it stored
  var BODY = 1, RIM = 2, BAND = 3, SH = 4, SH2 = 5, LT = 6, LT2 = 7, SNL = 8, SNS = 9, CREST = 10, SNC = 11, LAVA = 12;
  function edges(c, rim) {
    var p = c.getContext('2d').getImageData(0, 0, LW, LH).data, m = c.cls || new Uint8Array(LW * LH), i, x, y, k, run;
    for (i = 0; i < m.length; i++) m[i] = p[i * 4 + 3] <= 110 ? 0 : p[i * 4] >= 160 ? BODY : p[i * 4] >= 64 ? SH : m[i] || BODY;
    for (x = 0; x < LW; x++) for (run = 0, y = 0; y < LH; y++) {
      i = y * LW + x; if (m[i] !== BODY) { run = 0; continue; }
      for (k = 1; k <= rim && k <= y; k++) if (!m[i - k * LW]) { m[i] = RIM; run = 0; break; }
      if (m[i] === BODY && ++run <= 2) m[i] = BAND;
    }
    return m;
  }
  // the layer coloured from its body (already hazed for its depth) and its lit-edge colour (sun or moon tinted); re-made only
  // when those change (time of day moves slowly). Rock contrast grows with nearness (L.t).
  function tintLayer(L, body, rim) {
    var key = body + rim; if (L.k === key) return L.tc;
    var c = L.tc || (L.tc = canvas(LW, LH)), g = c.getContext('2d'), d = g.createImageData(LW, LH), p = d.data, m = L.cls, B = rgb(body), R = rgb(rim);
    var sh = mixRGB(B, [B[0] * 0.66, B[1] * 0.7, B[2] * 0.84], 0.45 + 0.6 * L.t), sn = mixRGB(mixRGB(B, [236, 240, 248], 0.74), R, 0.25), sns = mixRGB(B, [150, 168, 205], 0.45);
    var pal = [null, B, R, mixRGB(B, R, 0.45), sh, mixRGB(sh, B, 0.5), mixRGB(B, R, 0.62), mixRGB(B, R, 0.3), sn, sns, mixRGB(R, [255, 250, 235], 0.5), mixRGB(sn, [255, 255, 255], 0.6), [255, 128, 48]];
    for (var i = 0, j = 0; i < m.length; i++, j += 4) if (m[i]) { var q = pal[m[i]]; p[j] = q[0]; p[j + 1] = q[1]; p[j + 2] = q[2]; p[j + 3] = 255; }
    g.putImageData(d, 0, 0); L.k = key;
    return c;
  }
  function mixRGB(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function hs(i) { var n = Math.imul(i | 0, 374761393) ^ 0x5bd1e995; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }
  function n1(x) { var i = Math.floor(x), f = x - i, a = hs(i); f = f * f * (3 - 2 * f); return a + (hs(i + 1) - a) * f; } // smooth 1D value noise
  // one flank of a peak: px below the summit at 0..512 px out, a fall (straight, or steep-then-flaring for pw < 1) plus midpoint
  // displacement (fractal shoulders and notches); never above a gentle line from the summit, so the summit stays the top
  function flank(s, rough, r, pw) {
    var a = new Float32Array(513), w, i, m;
    for (w = 512; w > 1; w >>= 1) for (i = 0; i < 512; i += w) { m = i + w / 2; a[m] = (a[i] + a[i + w]) / 2 + (r() - 0.5) * w * rough * (w > 32 ? 1 : 0.6); }
    for (m = 1; m <= 512; m++) a[m] = Math.max(m * 0.3, a[m] + 512 * s * Math.pow(m / 512, pw));
    return a;
  }
  // a mountain range painted per pixel (black on the mask, classes in c.cls): n big peaks with lower foothills in the cols,
  // the lower ones in front, each with a sunlit face (the sun and moon sit right of centre) and a shadow face. The face comes from
  // the peak's own skyline slope, sampled along a skewed arete with a window that widens with depth, so crest bumps cast small
  // wedges near the top and only the big masses carry down. Gullies fan out from the summit; a snow cap (o.snow: share of amp)
  // has a ragged, dithered edge that varies per peak and runs down the gullies; o.lava sends thin glowing rivulets down some
  // peaks; o.crater flattens the big peaks' tops into crater rims (px below the summit). Returns the skyline per column.
  function range(g, base, amp, n, r, o) {
    o = o || {};
    var c = g.canvas, cls = c.cls || (c.cls = new Uint8Array(LW * LH)), d = g.getImageData(0, 0, LW, LH), p = d.data, top = new Float32Array(LW).fill(LH);
    var pk = [], H = new Float32Array(LW), snowY = base - amp * (1 - (o.snow || 0)), k, x, y;
    for (k = 0; k < n * 2; k++) {
      var major = k < n, s0 = major ? 0.55 : 0.45, s1 = major ? 0.5 : 0.3, cone = o.crater && major; // a volcano: concave flanks, fine radial ravines
      pk.push({ x: Math.round((major ? k + 0.2 + 0.6 * r() : k - n + 1 + (r() - 0.5) * 0.5) / n * LW), m: major, h: amp * (cone ? 0.9 + 0.1 * r() : major ? 0.62 + 0.38 * r() : 0.28 + 0.22 * r()), gf: cone ? 16 : 8,
        fl: [flank(s0 + s1 * r(), 0.34, r, cone ? 0.72 : 1), flank(s0 + s1 * r(), 0.34, r, cone ? 0.72 : 1)], sk: (r() - 0.5) * 0.7, so: (r() - 0.5) * amp * 0.16, lv: r() < 0.6 ? (r() - 0.5) * 0.9 : null, seed: Math.floor(r() * 9999) });
    }
    pk.sort(function (a, b) { return a.h - b.h; }); // nearest (lowest) first: a pixel belongs to the first peak that covers it
    var wob = new Float32Array(LH), lvx = new Float32Array(LH), own = new Uint8Array(LW * LH);
    pk.forEach(function (P) {
      var sy = base - P.h;
      for (x = 0; x < LW; x++) { var dx = x - P.x; dx -= Math.round(dx / LW) * LW; H[x] = sy + (dx < 0 ? P.fl[0][-dx] : P.fl[1][dx]); if (o.crater && P.m) H[x] = Math.max(H[x], sy + o.crater); if (H[x] < top[x]) top[x] = H[x]; }
      for (y = 0; y < LH; y++) { wob[y] = 0.5 * n1((y - sy) / 9 + P.seed) + 0.8 * n1((y - sy) / 31 + P.seed) + P.seed; lvx[y] = P.lv * (y - sy) + 6 * (n1((y - sy) / 13 + P.seed) - 0.5); }
      for (x = 0; x < LW; x++) {
        var sc = snowY + P.so + (n1(x / 37 + P.seed) - 0.5) * amp * 0.12 + (n1(x * 0.17 + P.seed) - 0.5) * 5; // this column's snow line: per peak, ragged
        for (y = Math.max(0, Math.ceil(H[x])); y < LH; y++) {
          var i = y * LW + x; if (own[i]) continue; own[i] = 1;
          var e = y - H[x], dy = y - sy, xs = x - P.sk * e, w = 1 + e * 0.45, q;
          var lit = H[((Math.round(xs + w) % LW) + LW) % LW] > H[((Math.round(xs - w) % LW) + LW) % LW];
          var du = x - P.x - P.sk * dy; du -= Math.round(du / LW) * LW;
          var u = du / (dy + 10), gu = 0.62 * n1(u * P.gf + wob[y]) + 0.38 * n1(u * P.gf * 2.6 + wob[y] * 1.3); // gullies: wavy rays from the summit, two sizes
          if (e < 1) { lit = H[(x + 1) % LW] > H[(x + LW - 1) % LW]; q = lit ? CREST : SH; }
          else q = lit ? (gu > 0.6 ? LT2 : LT) : (gu > 0.64 ? SH2 : SH);
          if (o.lava && P.lv !== null && e > 2 && Math.abs(du - lvx[y]) < 0.8 + dy * 0.008) q = LAVA;
          var sl = sc + (gu > 0.5 ? (gu - 0.5) * amp * 0.5 : 0); // the snow reaches lower in the gullies
          if (o.snow && (y < sl - 1 || (y < sl + 1 && (x + y) & 1))) q = q === CREST ? SNC : lit && gu <= 0.68 ? SNL : SNS;
          cls[i] = q; p[i * 4] = p[i * 4 + 1] = p[i * 4 + 2] = 0; p[i * 4 + 3] = 255;
        }
      }
    });
    g.putImageData(d, 0, 0);
    return top;
  }
  // shape kit (white on the mask); wrap() repeats a shape across the tiling seam
  function wrap(x, w, f) { f(x); if (x - w < 0) f(x + LW); if (x + w > LW) f(x - LW); }
  function poly(g, pts) { g.beginPath(); g.moveTo(pts[0], pts[1]); for (var k = 2; k < pts.length; k += 2) g.lineTo(pts[k], pts[k + 1]); g.closePath(); g.fill(); }
  function ell(g, x, y, rx, ry) { g.beginPath(); g.ellipse(x, y, Math.max(1, rx), Math.max(1, ry), 0, 0, 6.2832); g.fill(); }
  function ridge(g, base, amp, r, k1, k2, jag) { // seamless skyline of whole-period sines; returns its height function
    var a = r() * 6.28, b = r() * 6.28, at = function (x) { var t = x / LW * 6.2832; return base - amp * (0.55 + 0.3 * Math.sin(t * k1 + a) + 0.15 * Math.sin(t * k2 + b)); };
    g.beginPath(); g.moveTo(0, LH); for (var x = 0; x <= LW; x += 3) g.lineTo(x, at(x) - (jag && x && x < LW ? r() * jag : 0)); g.lineTo(LW, LH); g.closePath(); g.fill();
    return at;
  }
  function pine(g, x, y, h) { wrap(x, h * 0.35, function (X) { g.fillRect(Math.round(X - h * 0.03), y - h * 0.22, Math.max(1, Math.round(h * 0.06)), h * 0.22); for (var t = 0; t < 3; t++) { var w = h * (0.3 - t * 0.07), ty = y - h * (0.18 + t * 0.24); poly(g, [X - w, ty, X + w, ty, X, ty - h * 0.4]); } }); }
  function oak(g, x, y, h) { wrap(x, h * 0.5, function (X) { g.fillRect(Math.round(X - h * 0.04), y - h * 0.5, Math.max(2, Math.round(h * 0.08)), h * 0.5); [[0, 0.62, 0.3], [-0.24, 0.5, 0.21], [0.25, 0.5, 0.21], [0.05, 0.8, 0.2]].forEach(function (b) { ell(g, X + b[0] * h, y - b[1] * h, b[2] * h, b[2] * h * 0.82); }); }); }
  function dead(g, x, y, h, r) { var br = [[-0.5, 0.55], [0.45, 0.7], [-0.3, 0.85], [0.35, 0.4]]; wrap(x, h * 0.6, function (X) { g.lineWidth = Math.max(2, h * 0.07); g.beginPath(); g.moveTo(X, y); g.lineTo(X + h * 0.05, y - h); g.stroke(); g.lineWidth = Math.max(1, h * 0.03); br.forEach(function (b) { g.beginPath(); g.moveTo(X + h * 0.03, y - h * b[1]); g.lineTo(X + h * b[0] * 0.7, y - h * (b[1] + 0.18)); g.stroke(); }); }); }
  function tower(g, x, base, w, h, roof, r, L, col) {
    wrap(x, w, function (X) {
      g.fillRect(Math.round(X - w / 2), Math.round(base - h), Math.round(w), Math.round(h));
      if (roof === 'cone') poly(g, [X - w * 0.7, base - h, X + w * 0.7, base - h, X, base - h - w * 1.4]);
      else if (roof === 'dome') { ell(g, X, base - h, w * 0.6, w * 0.6); g.fillRect(Math.round(X - 1), Math.round(base - h - w * 1.3), 2, Math.round(w * 0.8)); }
      else for (var k = -w / 2; k < w / 2 - 1; k += 4) g.fillRect(Math.round(X + k), Math.round(base - h - 3), 2, 3);
    });
    for (var n = Math.floor(h / 14); n > 0; n--) if (r() < 0.55) L.push({ x: x - w / 2 + 2 + r() * (w - 4), y: base - h + 4 + r() * (h - 8), c: col || '#ffb860', s: 1, g: 5 });
  }
  function stalac(g, x, len, w, up) { wrap(x, w, function (X) { poly(g, up ? [X - w / 2, LH, X + w / 2, LH, X, LH - len] : [X - w / 2, 0, X + w / 2, 0, X, len]); }); }
  function kelp(g, x, base, h, w, ph) { wrap(x, 10, function (X) { for (var t = 0; t < h; t += 2) g.fillRect(Math.round(X + Math.sin(t * 0.07 + ph) * 4), Math.round(base - t), w, 2); }); }
  function island(g, x, y, w, r) { wrap(x, w, function (X) { ell(g, X, y, w / 2, w * 0.09); poly(g, [X - w / 2, y, X + w / 2, y, X + w * 0.08, y + w * 0.55, X - w * 0.12, y + w * 0.4]); for (var k = 0; k < 4; k++) g.fillRect(Math.round(X - w * 0.3 + k * w * 0.2), Math.round(y + w * 0.1), 1, Math.round(w * (0.2 + 0.25 * ((k * 7) % 3) / 2))); }); }
  function cloudBank(g, base, size, n, r) { for (var k = 0; k < n; k++) { var x = k / n * LW + r() * 20, s = size * (0.6 + r() * 0.6); wrap(x, s * 1.6, function (X) { ell(g, X, base, s * 1.5, s * 0.7); ell(g, X - s * 0.6, base - s * 0.35, s * 0.8, s * 0.6); ell(g, X + s * 0.5, base - s * 0.45, s * 0.7, s * 0.65); }); } g.fillRect(0, base, LW, LH - base); }
  var DRAW = {
    hills: function (g, i, r, L) {
      if (i === 0) { var sky = range(g, LH * 0.6, 120, 4, r, { snow: 0.3 }), cx0 = 30 + Math.floor(r() * (LW - 80)), at0 = Math.max.apply(null, Array.prototype.slice.call(sky, cx0 - 22, cx0 + 34)) + 3; g.fillStyle = '#606060'; [[-14, 12, 46, 'cone'], [0, 16, 64, 'cone'], [14, 12, 40, 'flat'], [26, 10, 30, 'cone']].forEach(function (t) { tower(g, cx0 + t[0], at0, t[1], t[2], t[3], r, L); }); return 1; }
      var at = ridge(g, LH * [0, 0.72, 0.82, 0.94][i], [0, 52, 34, 18][i], r, i + 1, i * 2 + 3, 0), n = [0, 16, 9, 5][i];
      for (var k = 0; k < n; k++) { var x = r() * LW; oak(g, x, at(x) + 2, [0, 22, 38, 78][i] * (0.7 + r() * 0.6)); }
      if (i === 2) { var hx = r() * LW, hy = at(hx); tower(g, hx, hy + 2, 18, 14, 'cone', r, L); L.push({ x: hx - 3, y: hy - 6, c: '#ffc070', s: 2, g: 9 }); }
      return 1;
    },
    woods: function (g, i, r, L, theme) {
      var swamp = theme === 'swamp';
      if (i === 0) { var at = ridge(g, LH * 0.7, 26, r, 2, 5, 2); for (var k = 0; k < 46; k++) { var x = r() * LW; if (swamp) dead(g, x, at(x) + 2, 22 + r() * 18, r); else pine(g, x, at(x) + 2, 26 + r() * 22); } return 1; }
      var n = [0, 10, 6, 3][i], w0 = [0, 10, 20, 46][i];
      for (k = 0; k < n; k++) { var tx = r() * LW, tw = w0 * (0.7 + r() * 0.6); wrap(tx, tw, function (X) { g.fillRect(Math.round(X - tw / 2), 0, Math.round(tw), LH); poly(g, [X - tw * 1.4, LH, X + tw * 1.4, LH, X + tw / 2, LH - tw * 1.5, X - tw / 2, LH - tw * 1.5]); }); if (!swamp) ell(g, tx, 6 + r() * 20, tw * 3, tw * 1.4); }
      for (k = 0; k < n * 2; k++) { var vx = r() * LW, vl = 30 + r() * 80; g.fillRect(Math.round(vx), 0, 1, Math.round(vl)); if (r() < 0.5) g.fillRect(Math.round(vx) - 1, Math.round(vl), 3, 3); }
      if (i === 3) for (k = 0; k < 7; k++) ell(g, r() * LW, LH - 4, 30 + r() * 40, 16 + r() * 10);
      if (i === 2) for (k = 0; k < 14; k++) L.push({ x: r() * LW, y: LH * (0.45 + r() * 0.5), c: swamp ? '#b8ff6a' : '#8affd8', s: 1, g: 7, f: 1 });
      return 1;
    },
    peaks: function (g, i, r, L, theme) {
      if (i < 2) { range(g, LH * [0.6, 0.74][i], [175, 115][i], [4, 6][i], r, { snow: theme === 'snow' ? [0.8, 0.6][i] : [0.45, 0.2][i] }); return 1; }
      var at = ridge(g, LH * [0, 0, 0.82, 0.94][i], [0, 0, 40, 20][i], r, i, i * 2 + 1, 0);
      for (var k = 0; k < (i === 2 ? 22 : 6); k++) { var x = r() * LW; pine(g, x, at(x) + 2, (i === 2 ? 30 : 70) * (0.7 + r() * 0.6)); }
      if (i === 2) for (k = 0; k < 3; k++) L.push({ x: r() * LW, y: LH * 0.8, c: '#ff9a40', s: 1, g: 8, f: 1 });
      return theme === 'snow' ? 2 : 1;
    },
    dunes: function (g, i, r, L) {
      if (i === 0) { range(g, LH * 0.76, 110, 5, r, { crater: 36 }); g.fillRect(0, LH * 0.72, LW, LH); return 1; } // flat-topped buttes on a plain
      var at = ridge(g, LH * [0, 0.76, 0.86, 0.95][i], [0, 30, 22, 14][i], r, i + 1, i + 3, 0);
      if (i === 1) { var tx = r() * LW, ty = at(tx); for (var c = 0; c < 6; c++) g.fillRect(Math.round(tx + c * 12), Math.round(ty - 40), 5, 42); g.fillRect(Math.round(tx - 4), Math.round(ty - 46), 76, 6); poly(g, [tx - 4, ty - 46, tx + 72, ty - 46, tx + 34, ty - 62]); for (c = 0; c < 2; c++) { var ox = r() * LW; wrap(ox, 6, function (X) { poly(g, [X - 5, at(ox) + 2, X + 5, at(ox) + 2, X, at(ox) - 50]); }); } L.push({ x: tx + 34, y: ty - 30, c: '#ffb050', s: 2, g: 10, f: 1 }); }
      if (i === 2) for (k = 0; k < 6; k++) { var px = r() * LW, ph = 14 + r() * 30; g.fillRect(Math.round(px), Math.round(at(px) - ph), 6, Math.round(ph + 4)); }
      if (i === 3) for (k = 0; k < 5; k++) { var cx2 = r() * LW, cy = at(cx2); g.fillRect(Math.round(cx2), Math.round(cy - 26), 5, 28); g.fillRect(Math.round(cx2 - 7), Math.round(cy - 18), 7, 3); g.fillRect(Math.round(cx2 - 7), Math.round(cy - 24), 3, 8); g.fillRect(Math.round(cx2 + 5), Math.round(cy - 14), 6, 3); g.fillRect(Math.round(cx2 + 8), Math.round(cy - 20), 3, 8); }
      return 1;
    },
    fire: function (g, i, r, L, theme) {
      var lava = theme === 'inferno' ? '#ff6a20' : '#ff7a30';
      if (i === 0) {
        if (theme === 'volcano') { var sky = range(g, LH, 230, 1, r, { crater: 26, lava: 1 }), top = Math.min.apply(null, sky), vx = 0, nv = 0; for (var x = 0; x < LW; x++) if (sky[x] < top + 1) { vx += x; nv++; } vx /= nv; for (var k = 0; k < 6; k++) L.push({ x: vx - 24 + r() * 50, y: top + 1, c: '#ffb040', s: 2, g: 14, f: 1 }); for (k = 0; k < 10; k++) L.push({ x: vx - 20 - k * 9 + r() * 6, y: top + 4 + k * 15, c: lava, s: 1, g: 6, f: 1 }); }
        else { range(g, LH * 0.62, 150, 4, r, { lava: 1 }); for (k = 0; k < 4; k++) { var fx = r() * LW; for (var y = 0; y < LH * 0.6; y += 6) L.push({ x: fx + Math.sin(y * 0.1) * 2, y: y, c: lava, s: 2, g: 6, f: 1 }); } }
        g.fillRect(0, LH * 0.85, LW, LH * 0.15); return 1;
      }
      if (i === 1) { range(g, LH * 0.8, 80, 6, r, { lava: 1 }); for (k = 0; k < 8; k++) L.push({ x: r() * LW, y: LH * 0.79, c: lava, s: 2, g: 9, f: 1 }); return 1; }
      var at = ridge(g, LH * [0, 0, 0.88, 0.96][i], [0, 0, 24, 14][i], r, i, i + 3, 3);
      for (k = 0; k < (i === 2 ? 10 : 4); k++) { var sx = r() * LW, sh = (i === 2 ? 50 : 90) * (0.6 + r() * 0.6), sw = sh * 0.18; wrap(sx, sw, function (X) { poly(g, [X - sw, at(sx) + 2, X + sw, at(sx) + 2, X + sw * 0.2, at(sx) - sh]); }); }
      return 1;
    },
    coast: function (g, i, r, L) {
      if (i === 0) { g.fillRect(0, LH * 0.8, LW, LH * 0.2); for (var k = 0; k < 3; k++) { var ix = r() * LW, iw = 50 + r() * 70; wrap(ix, iw, function (X) { ell(g, X, LH * 0.8, iw / 2, 10 + r() * 8); }); } return 1; }
      if (i === 1) { var at = ridge(g, LH * 0.7, 60, r, 1, 4, 4), lx = r() * LW, ly = at(lx); wrap(lx, 10, function (X) { poly(g, [X - 7, ly + 2, X + 7, ly + 2, X + 4, ly - 46, X - 4, ly - 46]); g.fillRect(Math.round(X - 6), Math.round(ly - 52), 12, 6); poly(g, [X - 6, ly - 52, X + 6, ly - 52, X, ly - 60]); }); L.push({ x: lx, y: ly - 49, c: '#fff0a0', s: 2, g: 22, f: 1 }); return 1; }
      var at2 = ridge(g, LH * [0, 0, 0.88, 0.96][i], [0, 0, 26, 14][i], r, i, i + 2, 3);
      if (i === 2) { var sx = r() * LW, sy = at2(sx) - 6; wrap(sx, 30, function (X) { poly(g, [X - 26, sy, X + 26, sy, X + 18, sy + 10, X - 18, sy + 10]); g.fillRect(Math.round(X - 1), Math.round(sy - 40), 2, 40); g.fillRect(Math.round(X + 12), Math.round(sy - 28), 2, 28); poly(g, [X + 2, sy - 38, X + 2, sy - 8, X + 20, sy - 10]); }); L.push({ x: sx - 10, y: sy - 4, c: '#ffc070', s: 1, g: 6, f: 1 }); }
      return 1;
    },
    cave: function (g, i, r, L, theme) {
      var col = { crystal: '#e0a0ff', dwarf: '#ffb050', necro: '#8affb0', abyss: '#60d8ff', void: '#ff50f0', cave: '#70ffd0' }[theme];
      var n = [26, 18, 12, 6][i];
      for (var k = 0; k < n; k++) { var w = [10, 16, 26, 44][i] * (0.6 + r() * 0.8); stalac(g, r() * LW, w * (2 + r() * 2.5), w, false); stalac(g, r() * LW, w * (1.2 + r() * 1.5), w * 1.2, true); }
      g.fillRect(0, 0, LW, [6, 8, 10, 12][i]); g.fillRect(0, LH - [8, 10, 12, 14][i], LW, 14);
      if (i === 1 || i === 2) for (k = 0; k < (i === 1 ? 6 : 3); k++) { var px = r() * LW, pw = (i === 1 ? 12 : 22) * (0.7 + r() * 0.6); wrap(px, pw, function (X) { g.fillRect(Math.round(X - pw / 2), 0, Math.round(pw), LH); }); }
      if (theme === 'dwarf' && i < 2) for (k = 0; k < (i ? 3 : 8); k++) { var dx = r() * LW; tower(g, dx, LH - 8, 24 + r() * 20, 30 + r() * 60, i ? 'flat' : 'cone', r, L, col); }
      if (theme === 'necro' && i === 2) for (k = 0; k < 8; k++) { var nx = r() * LW; wrap(nx, 12, function (X) { g.fillRect(Math.round(X - 8), LH - 30, 16, 20); poly(g, [X - 10, LH - 30, X + 10, LH - 30, X, LH - 42]); g.fillRect(Math.round(X + 14), LH - 34, 2, 22); g.fillRect(Math.round(X + 10), LH - 28, 10, 2); }); }
      if (theme === 'abyss' || theme === 'void') for (k = 0; k < [8, 6, 4, 2][i]; k++) { var fx = r() * LW, fy = LH * (0.25 + r() * 0.4), fw = [14, 24, 36, 60][i] * (0.6 + r() * 0.6); wrap(fx, fw, function (X) { poly(g, theme === 'void' ? [X - fw / 2, fy, X + fw / 2, fy - fw * 0.2, X + fw * 0.1, fy + fw * 0.6] : [X - fw / 2, fy, X + fw / 2, fy, X + fw * 0.2, fy + fw * 0.5, X - fw * 0.2, fy + fw * 0.45]); }); L.push({ x: fx, y: fy + fw * 0.15, c: col, s: 1, g: 8, f: 1 }); }
      if (theme === 'crystal' && i >= 1) for (k = 0; k < [0, 8, 6, 4][i]; k++) { var cx3 = r() * LW, ch = [0, 22, 34, 60][i] * (0.6 + r() * 0.8); wrap(cx3, ch * 0.4, function (X) { poly(g, [X - ch * 0.18, LH - 10, X + ch * 0.18, LH - 10, X + ch * 0.05, LH - 10 - ch]); poly(g, [X + ch * 0.1, LH - 10, X + ch * 0.4, LH - 10, X + ch * 0.35, LH - 10 - ch * 0.6]); }); L.push({ x: cx3, y: LH - 12 - ch * 0.5, c: r() < 0.5 ? '#e0a0ff' : '#ff80e0', s: 2, g: 12, f: 1 }); }
      if (i === 2 && (theme === 'cave' || theme === 'necro')) for (k = 0; k < 10; k++) L.push({ x: r() * LW, y: LH - 16 - r() * 30, c: col, s: 1, g: 7, f: 1 });
      return 1;
    },
    sky: function (g, i, r, L, theme) {
      if (i === 0) {
        cloudBank(g, LH * 0.78, 26, 12, r);
        if (theme === 'city') for (var k = 0; k < 14; k++) { var tx = k / 14 * LW + r() * 30; tower(g, tx, LH * 0.78, 10 + r() * 14, 30 + r() * 90, r() < 0.5 ? 'dome' : 'cone', r, L, '#ffd880'); }
        if (theme === 'cloud') for (k = 0; k < 3; k++) { var cx4 = r() * LW; [[-12, 10, 40], [0, 14, 60], [12, 10, 36]].forEach(function (t) { tower(g, cx4 + t[0], LH * 0.74, t[1], t[2], 'cone', r, L, '#ffc8e0'); }); }
        return 2;
      }
      if (i === 3) { cloudBank(g, LH * 0.92, 30, 10, r); return 2; }
      for (k = 0; k < (i === 1 ? 4 : 3); k++) {
        var ix = r() * LW, iy = LH * (0.35 + r() * 0.3), iw = (i === 1 ? 60 : 100) * (0.7 + r() * 0.5);
        island(g, ix, iy, iw, r);
        if (theme === 'wind') { wrap(ix, 10, function (X) { poly(g, [X - 5, iy, X + 5, iy, X + 3, iy - 26, X - 3, iy - 26]); g.save(); g.translate(X, iy - 24); for (var b = 0; b < 4; b++) { g.rotate(1.5708); g.fillRect(-1, 0, 3, 16); } g.restore(); }); }
        else if (theme === 'city' || i === 2) { tower(g, ix + iw * 0.1, iy - 2, 10, 20 + r() * 20, 'dome', r, L, '#ffd880'); }
        else oak(g, ix - iw * 0.15, iy - 2, 22);
        for (var w = 0; w < 6; w++) L.push({ x: ix + iw * 0.1, y: iy + 8 + w * 10, c: '#d8f4ff', s: 1, g: 3 }); // waterfall glints
      }
      return 1;
    },
    sea: function (g, i, r, L, theme) {
      var col = { coral: '#ff90b0', seacity: '#ffe0a0', seaforest: '#80ffd0', seamount: '#ff8040', deep: '#40c0ff' }[theme];
      var at = ridge(g, LH * [0.66, 0.8, 0.9, 0.97][i], [70, 40, 24, 12][i], r, i + 1, i + 4, 3);
      if (i === 0 && theme === 'seacity') for (var k = 0; k < 8; k++) { var dx = r() * LW; tower(g, dx, at(dx) + 2, 14 + r() * 16, 20 + r() * 50, 'dome', r, L, col); }
      if (i === 1 && theme === 'seamount') for (k = 0; k < 5; k++) { var vx = r() * LW; L.push({ x: vx, y: at(vx) - 2, c: col, s: 2, g: 12, f: 1 }); }
      var nk = { coral: [0, 8, 6, 3], seaforest: [0, 22, 14, 6], seacity: [0, 8, 6, 3], seamount: [0, 4, 4, 2], deep: [0, 3, 3, 2] }[theme][i];
      for (k = 0; k < nk; k++) { var kx = r() * LW; kelp(g, kx, at(kx) + 2, [0, 60, 100, 160][i] * (0.6 + r() * 0.6), [0, 2, 3, 5][i], r() * 6); }
      if (theme === 'coral' && i > 0) for (k = 0; k < [0, 8, 6, 3][i]; k++) { var fx = r() * LW, fh = [0, 18, 28, 50][i] * (0.6 + r() * 0.6); wrap(fx, fh, function (X) { var y0 = at(fx) + 2; g.lineWidth = Math.max(1, fh * 0.06); for (var b = -2; b <= 2; b++) { g.beginPath(); g.moveTo(X, y0); g.lineTo(X + b * fh * 0.25, y0 - fh * (0.7 + 0.1 * Math.abs(b))); g.stroke(); } }); }
      if (i === 2) for (k = 0; k < 10; k++) { var lx = r() * LW; L.push({ x: lx, y: theme === 'deep' ? LH * (0.3 + r() * 0.5) : at(lx) - 4 - r() * 12, c: col, s: 1, g: 7, f: 1 }); }
      return 1;
    }
  };
  // soft additive light sprite
  function glow(col, r) {
    var key = 'gl:' + col + r; if (cache[key]) return cache[key];
    var c = canvas(r * 2, r * 2), x = c.getContext('2d'), g = x.createRadialGradient(r, r, 0, r, r, r);
    g.addColorStop(0, rgba(col, 0.75)); g.addColorStop(0.35, rgba(col, 0.3)); g.addColorStop(1, rgba(col, 0));
    x.fillStyle = g; x.fillRect(0, 0, r * 2, r * 2);
    return (cache[key] = c);
  }
  function vignette(w, h) {
    var key = 'vig:' + w + 'x' + h; if (cache[key]) return cache[key];
    var c = canvas(w, h), x = c.getContext('2d'), g = x.createRadialGradient(w / 2, h * 0.55, h * 0.35, w / 2, h * 0.55, w * 0.62);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(8,4,16,0.38)'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    return (cache[key] = c);
  }
  // village buildings and props (32x32, bottom-centre anchored); campfire / forge / altar animate by frame
  function station(type, frame) {
    var key = 'st:' + type + (frame % 4); if (cache[key]) return cache[key];
    var c = canvas(36 * SC, 36 * SC), x = sctx(c.getContext('2d'), SC), b = 35, f = frame % 4;
    function house(wall, roof, sign) {
      R(x, 6, b - 18, 24, 18, wall); R(x, 6, b - 18, 24, 2, shade(wall, 0.2)); R(x, 6, b - 18, 1, 18, shade(wall, 0.15)); R(x, 29, b - 18, 1, 18, shade(wall, -0.3));
      for (var i = 0; i < 9; i++) R(x, 3 + i * 1.5, b - 19 - i, 30 - i * 3, 1, i === 0 ? shade(roof, -0.3) : i % 3 === 0 ? shade(roof, 0.15) : roof);
      R(x, 15, b - 10, 6, 10, '#5a3a22'); R(x, 16, b - 9, 4, 9, '#7a5030'); R(x, 19, b - 5, 1, 1, '#ffd060');
      R(x, 9, b - 14, 4, 4, '#ffd880'); R(x, 23, b - 14, 4, 4, '#ffd880'); R(x, 11, b - 14, 1, 4, '#8a6a4a'); R(x, 25, b - 14, 1, 4, '#8a6a4a');
      if (sign) { R(x, 27, b - 24, 8, 6, '#c8a060'); R(x, 28, b - 23, 6, 4, sign); }
    }
    switch (type) {
      case 'inn': house('#c8a070', '#a0402a', '#e04040'); break;
      case 'shop': house('#d8c8a0', '#3a6aa8', '#40a0ff'); for (var a = 0; a < 6; a++) R(x, 6 + a * 4, b - 18, 4, 3, a % 2 ? '#ffffff' : '#3a8ac8'); break;
      case 'bank': R(x, 5, b - 20, 26, 20, '#d8d0c0'); R(x, 4, b - 23, 28, 3, '#b8b0a0'); for (var cl = 0; cl < 4; cl++) R(x, 8 + cl * 6, b - 18, 2, 16, '#f0e8d8'); R(x, 15, b - 30, 6, 6, '#e8c050'); R(x, 17, b - 28, 2, 2, '#a07a20'); break;
      case 'board': R(x, 8, b - 18, 2, 18, '#6a4a2a'); R(x, 26, b - 18, 2, 18, '#6a4a2a'); R(x, 6, b - 22, 24, 12, '#8a6a4a'); R(x, 6, b - 22, 24, 1, '#a88a64'); R(x, 8, b - 20, 6, 5, '#f0e8d0'); R(x, 16, b - 19, 5, 6, '#e8dcc0'); R(x, 23, b - 20, 5, 4, '#f0e0c0'); break;
      case 'altar': R(x, 10, b - 8, 16, 8, '#8a8a9a'); R(x, 8, b - 10, 20, 3, '#a8a8b8'); var ay = b - 20 + Math.round(Math.sin(f * Math.PI / 2)); x.fillStyle = '#c080ff'; x.beginPath(); x.moveTo(18, ay - 6); x.lineTo(22, ay); x.lineTo(18, ay + 6); x.lineTo(14, ay); x.fill(); R(x, 17, ay - 3, 1, 4, '#ffffff'); break;
      case 'workbench': R(x, 6, b - 12, 24, 3, '#8a6a3a'); R(x, 6, b - 12, 24, 1, '#a88a5a'); R(x, 8, b - 9, 2, 9, '#6a4a2a'); R(x, 26, b - 9, 2, 9, '#6a4a2a'); R(x, 12, b - 15, 6, 3, '#9aa0b0'); R(x, 21, b - 16, 2, 4, '#7a5a3a'); break;
      case 'forge': R(x, 4, b - 22, 18, 22, '#6a5a50'); R(x, 4, b - 22, 18, 2, '#8a7a6a'); R(x, 14, b - 32, 6, 10, '#5a4a40'); R(x, 8, b - 12, 10, 8, '#2a1a10'); R(x, 9, b - 11 + (f % 2), 8, 7 - (f % 2), f % 2 ? '#ff7a20' : '#ffb040'); R(x, 24, b - 8, 10, 3, '#4a4a55'); R(x, 27, b - 5, 4, 5, '#3a3a45'); break;
      case 'auction': R(x, 6, b - 16, 24, 16, '#4aa070'); for (var t = 0; t < 7; t++) R(x, 4 + t * 2, b - 17 - t, 28 - t * 4, 1, t % 2 ? '#ffffff' : '#3a8a5a'); R(x, 15, b - 10, 6, 10, '#2a5a3a'); R(x, 27, b - 26, 2, 10, '#6a4a2a'); R(x, 25, b - 28, 6, 3, '#e8c050'); break;
      case 'house': house('#c8b090', '#7a4a5a', null); break;
      case 'campfire':
        R(x, 11, b - 3, 14, 3, '#5a3a20'); R(x, 13, b - 4, 10, 2, '#7a5030');
        var fl = [[0, 9, '#ff6020'], [1, 7, '#ffa040'], [2, 4, '#ffe080']];
        fl.forEach(function (q) { var hh = q[1] + ((f + q[0]) % 2) * 2; R(x, 18 - 3 + q[0], b - 3 - hh, 6 - q[0] * 2, hh, q[2]); });
        break;
    }
    return (cache[key] = snap(outline(rimLight(c), '#1a1020')));
  }
  // swirling portal oval (6 frames); kind: plain | gate | transport | secret
  function portal(kind, frame) {
    var key = 'pt:' + kind + (frame % 6); if (cache[key]) return cache[key];
    var c = canvas(20 * SC, 32 * SC), x = sctx(c.getContext('2d'), SC), col = { gate: '#a070ff', transport: '#ffd060', secret: '#60ffb0' }[kind] || '#60d8ff';
    for (var ring = 0; ring < 4; ring++) { x.globalAlpha = 0.25 + ring * 0.18; E(x, 10, 16, 8 - ring * 2, 14 - ring * 3, ring % 2 ? shade(col, 0.3) : col); }
    x.globalAlpha = 1;
    for (var i = 0; i < 6; i++) { var a = (i / 6 + frame / 6) * Math.PI * 2; R(x, 10 + Math.cos(a) * 6, 16 + Math.sin(a) * 11, 2, 1, '#ffffff'); }
    return (cache[key] = snap(c));
  }
  // ---------------- icons ----------------
  var POTION = { hp: '#e04040', mp: '#4060e0', end: '#e0b030' };
  // 24 px item art (assets/items.js, one atlas image): it decodes asynchronously, so the drawn icons below stand in until it has loaded
  var art = { im: null, ok: false, v: 0 };
  if (O.ITEMART && typeof Image !== 'undefined') { art.im = new Image(); art.im.onload = function () { art.ok = true; art.v++; }; art.im.src = O.ITEMART.src; }
  function itemIcon(id, def, world) {
    var key = 'icon:' + id + (world ? ':w' : ''); if (cache[key]) return cache[key];
    var A = O.ITEMART, k = A && A.at[id];
    if (k != null && art.ok) { var ac = canvas(A.n, A.n); ac.getContext('2d').drawImage(art.im, (k % A.cols) * A.n, Math.floor(k / A.cols) * A.n, A.n, A.n, 0, 0, A.n, A.n); return (cache[key] = ac); }
    var c = world ? canvas(14 * SC, 14 * SC) : canvas(14, 14), x = world ? sctx(c.getContext('2d'), SC) : c.getContext('2d'), d = def || {};
    var gcol = O.DATA.T.gradeColors[Math.min(5, d.grade || 1)] || '#fff';
    var cat = d.cat;
    if (cat === 'con' || cat === 'book' || cat === 'tool') {
      if (/potion/.test(id)) { var pc = /mp/.test(id) ? POTION.mp : /end/.test(id) ? POTION.end : POTION.hp; R(x, 5, 2, 4, 2, '#d8d8d8'); E(x, 7, 8, 4, 4, pc); R(x, 5, 6, 2, 2, '#ffffff'); }
      else if (/meal|stew|feast|fish_grill|dish/.test(id)) { E(x, 7, 9, 5, 3, '#c8c8c8'); E(x, 7, 8, 4, 2, '#d08040'); }
      else if (/elixir|antidote|cure|flask/.test(id)) { R(x, 5, 1, 4, 3, '#a0a0a0'); E(x, 7, 8, 4, 5, /cold|ice/.test(id) ? '#80e0ff' : /heat/.test(id) ? '#ff8040' : /pressure/.test(id) ? '#4080ff' : '#80e080'); }
      else if (cat === 'book') { R(x, 3, 2, 8, 10, '#7a3a2a'); R(x, 4, 3, 6, 8, '#e8dcc0'); }
      else if (/lute/.test(id)) { E(x, 6, 9, 3, 3, '#a0682a'); R(x, 7, 2, 1, 6, '#6a4a2a'); }
      else { R(x, 3, 3, 8, 8, '#a08a6a'); R(x, 4, 4, 6, 6, '#c8b08a'); }
    } else if (cat === 'wpn' || cat === 'shd' || cat === 'oo') {
      var w = d.wtype || (d.onlyOne ? 'sword' : 'sword');
      O.rig.weapon(x, d.onlyOne || w, w === 'bow' ? [5, 7] : [3, 11], w === 'bow' ? 90 : 135, {}, 1);
      if (cat === 'oo') { x.globalCompositeOperation = 'source-atop'; R(x, 0, 0, 14, 14, 'rgba(255,200,60,0.4)'); x.globalCompositeOperation = 'source-over'; }
    } else if (cat === 'art') { x.strokeStyle = '#e0c060'; x.beginPath(); x.arc(7, 6, 4, 0, Math.PI * 2); x.stroke(); R(x, 6, 10, 3, 3, /ring/.test(id) ? '#c060ff' : '#60c0ff'); }
    else if (cat === 'fas') { R(x, 3, 3, 8, 9, FASHION[id] || '#7a8a5a'); R(x, 1, 3, 2, 5, FASHION[id] || '#7a8a5a'); R(x, 11, 3, 2, 5, FASHION[id] || '#7a8a5a'); }
    else if (cat === 'trade') { R(x, 2, 4, 10, 8, '#a07a4a'); R(x, 2, 4, 10, 2, '#c8a070'); R(x, 6, 4, 2, 8, '#6a4a2a'); }
    else if (cat === 'key') { R(x, 3, 2, 8, 10, '#f0e8d0'); R(x, 4, 4, 6, 1, '#6a5a4a'); R(x, 4, 6, 6, 1, '#6a5a4a'); R(x, 8, 9, 3, 3, '#c03030'); }
    else { nodeShape(x, d.node || (d.byp ? 'byp' : 'mat'), d.grade || 1); }
    R(x, 0, 13, 14, 1, gcol);
    var drawn = snap(outline(c, '#120a14')); if (k == null || !art.im) cache[key] = drawn; return drawn;
  }
  function nodeShape(x, t, g) {
    switch (t) {
      case 'herb': case 'cactus': case 'seaweed': case 'mushroom': R(x, 6, 6, 1, 6, '#3f7a3a'); E(x, 5, 6, 3, 2, t === 'mushroom' ? '#c84a3a' : '#5fc04a'); E(x, 9, 8, 3, 2, '#4aa03a'); break;
      case 'tree': R(x, 3, 6, 8, 5, '#8a5a2a'); E(x, 3, 8, 2, 3, '#c8a070'); break;
      case 'ore': case 'obsidian': case 'stone': E(x, 7, 8, 5, 4, t === 'obsidian' ? '#2a2030' : '#7a7a80'); R(x, 5, 7, 2, 2, ['', '#c87a40', '#d8d8e0', '#80e0ff', '#c080ff', '#ffd040'][g] || '#c87a40'); break;
      case 'fish': case 'shell': case 'pearl': E(x, 7, 7, 5, 3, t === 'pearl' ? '#f0f0ff' : '#80b0d0'); R(x, 2, 6, 2, 3, '#6090b0'); break;
      case 'crystal': case 'ice': case 'windcrystal': case 'voidshard': x.fillStyle = t === 'voidshard' ? '#c040ff' : t === 'ice' ? '#c0f0ff' : '#d080ff'; x.beginPath(); x.moveTo(7, 1); x.lineTo(11, 7); x.lineTo(7, 13); x.lineTo(3, 7); x.fill(); break;
      case 'coral': R(x, 6, 4, 2, 8, '#ff7a7a'); R(x, 3, 6, 2, 5, '#ff9a8a'); R(x, 9, 5, 2, 6, '#ff8a7a'); break;
      case 'cloud': E(x, 7, 8, 5, 3, '#ffffff'); break;
      case 'bone': R(x, 3, 6, 8, 2, '#e8e0d0'); E(x, 3, 7, 2, 2, '#e8e0d0'); E(x, 11, 7, 2, 2, '#e8e0d0'); break;
      default: E(x, 7, 8, 4, 4, '#a08060'); R(x, 6, 6, 2, 2, '#e0c090');
    }
  }
  function nodeIcon(type) {
    var key = 'node:' + type; if (cache[key]) return cache[key];
    var c = canvas(16 * SC, 16 * SC), x = sctx(c.getContext('2d'), SC);
    var map = { fossil: 'bone', rune: 'stone', relic: 'stone', farmplot: 'herb', sapling: 'herb', scenic: 'crystal', docs: 'tree', score: 'bone', clue: 'voidshard', memory: 'crystal',
      shadow: 'voidshard', anomaly: 'voidshard', meteor: 'ore', gate: 'voidshard', debris: 'stone', fire: 'obsidian', acro: 'cloud', tradegoods: 'tree', gamble: 'crystal' };
    if (type === 'livestock' || type === 'livestock_wild') { var s = monster({ body: 'beast', seed: O.util.hash(type), palette: ['#e8e0d0', '#ffffff', '#8a7a6a'] }, 1.0, 0.9, 1, 0); x.drawImage(s, 0, 0, 16, 16); return (cache[key] = snap(c)); }
    if (type === 'injured') { R(x, 2, 11, 10, 3, '#8a6a4a'); E(x, 12, 11, 2, 2, '#f2c9a0'); R(x, 2, 14, 4, 1, '#3a2a22'); R(x, 6, 3, 4, 4, '#ff3030'); R(x, 7, 2, 2, 6, '#ff3030'); R(x, 5, 4, 6, 2, '#ff3030'); return (cache[key] = snap(outline(c))); }
    nodeShape(x, map[type] || type, 2);
    return (cache[key] = snap(outline(c)));
  }
  // ---- one shared palette for every sprite, tile and prop: cool navy shadows, muted earth and foliage, a few saturated
  // accents. Snapping everything to it keeps generated and procedural art in one consistent, moody pixel-art style.
  var PAL = ['#06070d', '#0d1018', '#141a26', '#1c2433', '#263042', '#323e53', '#425068', '#56657e', '#6f7e96', '#8d9bb0', '#b0bccb', '#d6dee7', '#f4f7fa',
    '#160f12', '#24181a', '#352322', '#4a302a', '#624034', '#7d5442', '#9a6c52', '#b98a68', '#d8ae88', '#f2cfa8', '#e0a982', '#b77a5c',
    '#2e0b14', '#561424', '#8a1f2e', '#c4323a', '#ef5a45', '#c2662f', '#ff8a3d', '#ffb24a', '#ffd36b', '#fff0a8',
    '#0b1f1a', '#143226', '#1e4a32', '#2c6440', '#3f804c', '#5c9e56', '#86bf68', '#bfe08e',
    '#0b2e36', '#11505a', '#17787e', '#2aa8a8', '#6fe4dc', '#bff8ff', '#0f1f4a', '#18357a', '#2654b0', '#3f80e0', '#7ab8ff',
    '#1e1030', '#36195a', '#552a80', '#7c41a8', '#b067d4', '#ff6fc8'].map(rgb), nearest = {};
  function snap(c) {
    var g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height), p = d.data;
    for (var i = 0; i < p.length; i += 4) {
      if (!p[i + 3]) continue;
      var k = p[i] << 16 | p[i + 1] << 8 | p[i + 2], q = nearest[k];
      if (q === undefined) {
        var bd = 1e9; q = 0;
        for (var j = 0; j < PAL.length; j++) { var C = PAL[j], m = (p[i] + C[0]) / 2, dr = p[i] - C[0], dg = p[i + 1] - C[1], db = p[i + 2] - C[2], dd = (2 + m / 256) * dr * dr + 4 * dg * dg + (2 + (255 - m) / 256) * db * db; if (dd < bd) { bd = dd; q = j; } }
        nearest[k] = q;
      }
      p[i] = PAL[q][0]; p[i + 1] = PAL[q][1]; p[i + 2] = PAL[q][2];
    }
    g.putImageData(d, 0, 0);
    return c;
  }

  // ---- generated art (tools/gen_art.py). Each image ships as a script holding a PNG data URI, listed in O.ART
  // (assets/index.js): a data URI never taints the canvas, also when the Android app runs from file://. Getters return null
  // until the image has loaded, or for good if it was never generated, and callers then keep the procedural art.
  var imgs = {};
  function img(key) {
    if (!(key in imgs)) {
      imgs[key] = null;
      if (typeof document === 'undefined' || !(O.ART && O.ART[key])) return null;
      var sc = document.createElement('script');
      function use() {
        var data = O.ARTDATA && O.ARTDATA[key], im = new Image();
        if (!data) { imgs[key] = false; return; }
        delete O.ARTDATA[key];
        im.onload = function () { imgs[key] = im; };
        im.onerror = function () { imgs[key] = false; };
        im.src = data;
      }
      if (O.ARTDATA && O.ARTDATA[key]) { use(); return null; } // already in the page (tools/make_preview.js bundles every pack)
      sc.onload = function () { use(); sc.remove(); };
      sc.onerror = function () { imgs[key] = false; };
      sc.src = 'assets/pack/' + key.replace('/', '_') + '.js';
      document.head.appendChild(sc);
    }
    return imgs[key] || null;
  }
  return { iconV: function () { return art.v; }, PX: PX, SC: SC, rimLight: rimLight, sctx: sctx, lookFor: lookFor, npcLook: npcLook, avatarSprite: avatarSprite, silhouette: silhouette, sceneRim: sceneRim, realmOf: realmOf, monster: monster, tile: tile, parallax: parallax, tintLayer: tintLayer, LW: LW, LH: LH, snap: snap, itemIcon: itemIcon,
    img: img,
    decor: decor, DECOR: DECOR, glow: glow, vignette: vignette, station: station, portal: portal, mix: mix, rgba: rgba,
    nodeIcon: nodeIcon, THEME: THEME, shade: shade, FAM_COLOR: FAM_COLOR, canvas: canvas, outline: outline, rgb: rgb };
})();
