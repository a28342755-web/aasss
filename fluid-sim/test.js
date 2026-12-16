// Headless physics check: `node fluid-sim/test.js [fp16]`
// Runs the cylinder at Re=100 and asserts the field stays finite and the wake sheds
// vortices at a Strouhal number near the measured ~0.164 for Re=100 (Williamson 1996).
const { chromium } = require('playwright');
const assert = require('assert');

(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('file://' + __dirname + '/index.html');
  await page.waitForFunction(() => window.fluid && fluid.W > 0);
  const r = await page.evaluate(fp16 => {
    fluid.pause(true);
    Object.assign(fluid.S, { preset: 'cyl', re: 100, res: 384, fp16 });
    fluid.reset();
    const { W, H } = fluid, D = H / 8, x = Math.round(W * .2 + 2 * D), y = Math.round(H / 2), every = 40;
    fluid.step(20000);
    const v = [];
    for (let i = 0; i < 300; i++) { fluid.step(every); v.push(fluid.probe(x, y)[2]); }
    const mean = v.reduce((a, b) => a + b) / v.length, ups = [];
    for (let i = 1; i < v.length; i++) if (v[i - 1] < mean && v[i] >= mean) ups.push(i);
    const period = (ups[ups.length - 1] - ups[0]) / (ups.length - 1) * every;
    return { W, H, St: D / (period * 0.1), amp: Math.max(...v) - Math.min(...v), finite: fluid.field().every(Number.isFinite) };
  }, process.argv[2] === 'fp16');
  console.log(r);
  assert.deepStrictEqual(errors, []);
  assert(r.finite, 'NaN/Inf in the flow field');
  assert(r.amp > 0.01, 'no vortex shedding');
  assert(r.St > 0.14 && r.St < 0.2, `Strouhal number ${r.St} out of range`);
  await browser.close();
  console.log('ok');
})().catch(e => { console.error(e); process.exit(1); });
