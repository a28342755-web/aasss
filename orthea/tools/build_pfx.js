#!/usr/bin/env node
// Bundle orthea/pixelfx/ (the O.pfx glue and its own effects) with the pixelfx library into the one script the page loads:
// orthea/game/js/lib/pfx.js. The library (MIT, https://github.com/patch-gg/pixelfx) is not kept in this repo; check out the
// commit named in orthea/README.md and pass its folder.   Usage: node orthea/tools/build_pfx.js <pixelfx checkout>
// shortcut: esbuild comes from orthea-cloudflare/node_modules (run npm ci there first), and the output targets ES2017, not
// ES5 like the rest of the client: when a game WebView older than that must run it, lower it with another tool.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), LIB = path.resolve(process.argv[2] || '.');
const OUT = path.join(ROOT, 'game', 'js', 'lib', 'pfx.js');
if (!fs.existsSync(path.join(LIB, 'src', 'core', 'index.js'))) { console.error('usage: node orthea/tools/build_pfx.js <folder of a pixelfx checkout>'); process.exit(1); }
const esbuild = require(require.resolve('esbuild', { paths: [path.join(ROOT, '..', 'orthea-cloudflare')] }));
esbuild.buildSync({
  entryPoints: [path.join(ROOT, 'pixelfx', 'pfx.js')], bundle: true, format: 'iife', target: 'es2017', minify: true,
  alias: { pixelfx: path.join(LIB, 'src') }, legalComments: 'none', outfile: OUT, logLevel: 'warning',
  banner: { js: '/*! pixelfx 0.3.1 (https://github.com/patch-gg/pixelfx) bundled with orthea/pixelfx/pfx.js; notices as shipped with it:\n\n' + fs.readFileSync(path.join(ROOT, 'pixelfx', 'LICENSE-pixelfx'), 'utf8').trim() + '\n*/\n(globalThis.O || (globalThis.O = {})).pfxMain = function () {' }, footer: { js: '};\nO.pfxMain();' }, // the license travels with every copy of the bundle
});
const src = fs.readFileSync(OUT, 'utf8');
if (!/MIT License/.test(src.slice(0, 2000))) throw new Error('the pixelfx license notice is missing from the bundle head');
// pixelfx/fast.js must draw what the library's own painter draws, to the last pixel: every effect, both ways, at ten moments a second
const probe = esbuild.buildSync({ write: false, bundle: true, platform: 'node', format: 'cjs', target: 'es2020', alias: { pixelfx: path.join(LIB, 'src') }, logLevel: 'warning', stdin: { resolveDir: path.join(ROOT, 'pixelfx'), contents: `
  import { ALL } from './pfx.js'; import { useLibrary } from './fast.js'; import { createFx, createFrame, clearFrame } from 'pixelfx/core/index.js';
  export const wrong = Object.keys(ALL).filter((k) => {
    const mod = ALL[k], [w, h] = mod.meta.size, [ox, oy] = mod.meta.origin, F = [0, 1].map(() => [createFrame(w, h, -ox, -oy), createFrame(w, h, -ox, -oy)]), fx = [0, 1].map(() => createFx(mod, { seed: 8, light: 0.6, x: 0, y: 0 }));
    for (let t = 0.05; t < mod.meta.duration; t += 0.1) {
      F.forEach((f, i) => { useLibrary(!i); f.forEach(clearFrame); fx[i].update(t - fx[i].t); fx[i].draw(f[0], 'back'); fx[i].draw(f[1], 'front'); });
      if (F[0].some((f, i) => ['color', 'light'].some((l) => Buffer.compare(Buffer.from(f[l].buffer), Buffer.from(F[1][i][l].buffer))))) return true;
    }
  });` } }).outputFiles[0].text, mod = { exports: {} };
new Function('module', 'exports', 'require', probe)(mod, mod.exports, require);
if (mod.exports.wrong.length) throw new Error('fast.js draws these differently from the library: ' + mod.exports.wrong.join(', '));
console.log(OUT + ' ' + (src.length / 1024).toFixed(0) + ' KB');
