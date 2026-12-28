// Loads the shared game code (classic scripts that attach to globalThis.O) into Node in dependency order.
const path = require('path');
const GAME = path.join(__dirname, '..', 'game', 'js');
const FILES = [
  'shared/core.js', 'shared/data/tables.js', 'shared/data/world.js', 'shared/data/prison.js', 'shared/data/jobs.js', 'shared/data/skills.js', 'shared/data/unlocks.js', 'shared/data/shapes.js',
  'shared/rules/stats.js', 'shared/rules/skillparse.js', 'shared/rules/time.js', 'shared/rules/reputation.js', 'shared/rules/regiontime.js', 'shared/rules/progression.js',
  'shared/rules/economy.js', 'shared/rules/derive.js', 'shared/sim/monsters.js', 'shared/sim/mapgen.js', 'shared/sim/physics.js',
  'shared/sim/combat.js', 'shared/sim/onlyone.js', 'shared/sim/apeiron.js', 'shared/sim/dragon.js', 'shared/sim/prison.js', 'shared/sim/instance.js', 'server/content.js', 'server/hooks.js', 'server/handlers.js', 'server/events.js',
  'server/companions.js', 'server/guards.js', 'server/party.js', 'server/civic.js', 'server/prison.js', 'server/breakout.js', 'server/world.js'
];
FILES.forEach(f => require(path.join(GAME, f)));
module.exports = globalThis.O;
module.exports.FILES = FILES;
