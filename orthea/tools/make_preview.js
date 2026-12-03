#!/usr/bin/env node
// Bundle the game into ONE self-contained HTML file (scripts, styles, fonts and portrait packs inlined) so it can be
// opened and played from a preview pane or a double click, with no server and no other files.
// Usage: node orthea/tools/make_preview.js [output.html]   (default: orthea/build/orthea-preview.html)
const fs = require('fs'), path = require('path');
const GAME = path.join(__dirname, '..', 'game'), OUT = process.argv[2] || path.join(__dirname, '..', 'build', 'orthea-preview.html');
const read = f => fs.readFileSync(path.join(GAME, f), 'utf8');
const js = t => t.replace(/<\/script/gi, '<\\/script'); // an inline script must not end early
const font = u => 'url(data:font/woff2;base64,' + fs.readFileSync(path.join(GAME, 'css', u)).toString('base64') + ')';
const packs = fs.readdirSync(path.join(GAME, 'assets', 'pack')).filter(f => f.endsWith('.js')).sort();

let html = read('index.html');
html = html.replace(/<link rel="stylesheet" href="([^"]+)">/g, (_, f) => '<style>' + read(f).replace(/url\(([^)]+\.woff2)\)/g, (__, u) => font(u)) + '</style>');
html = html.replace(/<script src="([^"]+)"><\/script>/g, (_, f) => '<script>' + js(read(f)) + '</script>'
  + (f === 'assets/index.js' ? packs.map(p => '\n<script>' + js(read('assets/pack/' + p)) + '</script>').join('') : ''));
if (/(src|href)="(?!data:|#)[^"]+"/.test(html.replace(/<script>[\s\S]*?<\/script>|<style>[\s\S]*?<\/style>/g, ''))) throw new Error('a file reference is left outside the bundle');
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, html);
console.log(OUT + ' ' + (html.length / 1048576).toFixed(2) + ' MB, ' + packs.length + ' portrait packs');
