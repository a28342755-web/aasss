// Headless physics check: `node fluid-sim/test3d.js` (about 15 minutes on the software GPU)
// A cylinder spanning a thin slab is a 2D cylinder. At Re=100 and D=18 cells its wake must shed
// vortices at a Strouhal number near the measured ~0.164 (Williamson 1996). Coarser grids read low:
// at D=10 the boundary layer is about one cell thick and both this solver and the 2D page give ~0.12.
// The same slab turned from z to y must give the same flow (catches axis mix-ups in the D3Q19
// streaming). Then each 3D scene runs briefly at high Re and must stay finite.
const { chromium } = require('playwright');
const assert = require('assert');
// SwiftShader Vulkan: the flag set that also lets headless Chromium present a WebGPU canvas
const ARGS = ['--enable-unsafe-webgpu', '--ignore-gpu-blocklist', '--enable-features=Vulkan,VulkanFromANGLE,DefaultANGLEVulkan', '--use-angle=vulkan', '--use-vulkan=swiftshader', '--enable-unsafe-swiftshader'];

(async () => {
  const browser = await chromium.launch({ args: ARGS });
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text()); });
  await page.addInitScript(() => localStorage.setItem('fluid-sim-3d', '{"res":64}'));
  await page.goto('file://' + __dirname + '/3d.html');
  await page.waitForFunction(() => window.fluid3d && fluid3d.dims);
  // Cylinder of D cells in a slab along z (or y); runs `steps`, then samples [streamwise, transverse]
  // velocity at (x, transverse) points every `every` steps, `n` times.
  const slab = (z, D, steps, pts, every, n) => page.evaluate(async ([z, D, steps, pts, every, n]) => {
    fluid3d.pause(true);
    fluid3d.S.re = 100;
    const H = 8 * D, W = Math.ceil(2.4 * H / 32) * 32, T = 3, cx = W * .2, cc = H / 2 + 1, r2 = D * D / 4;
    await fluid3d.start(z
      ? { dims: [W, H, T], L: D, box: [cx - D, cc - D, 0, cx + D, cc + D, T], inside: (x, y) => (x - cx) ** 2 + (y - cc) ** 2 < r2 }
      : { dims: [W, T, H], L: D, box: [cx - D, 0, cc - D, cx + D, T, cc + D], inside: (x, y, w) => (x - cx) ** 2 + (w - cc) ** 2 < r2 });
    await fluid3d.step(steps);
    const at = async ([x, y]) => { const v = await fluid3d.probe(Math.round(cx + x * D), ...(z ? [Math.round(H / 2 + y * D), 1] : [1, Math.round(H / 2 + y * D)])); return [v[0], v[z ? 1 : 2]]; };
    const out = [];
    for (let i = 0; i < n; i++) { if (i) await fluid3d.step(every); for (const p of pts) out.push(await at(p)); }
    return { out, ...(await fluid3d.field()) };
  }, [z, D, steps, pts, every, n]);

  // Shedding: transverse velocity 2D behind the cylinder, after 80 D/U to settle, over 40 D/U.
  const D = 18, every = Math.round(2.5 * D), shed = await slab(true, D, 800 * D, [[2, 0]], every, 160);
  const v = shed.out.map(u => u[1]), mean = v.reduce((a, b) => a + b) / v.length, ups = [];
  for (let i = 1; i < v.length; i++) if (v[i - 1] < mean && v[i] >= mean) ups.push(i);
  const St = D / ((ups[ups.length - 1] - ups[0]) / (ups.length - 1) * every * 0.1), amp = Math.max(...v) - Math.min(...v);
  console.log({ St, amp, finite: shed.finite });
  assert(shed.finite, 'NaN/Inf in the flow field');
  assert(amp > 0.01, 'no vortex shedding');
  assert(St > 0.14 && St < 0.2, `Strouhal number ${St} out of range`);

  // Axis symmetry: a line across the wake after 30 D/U, slab along z vs along y (D=10). A mix-up of axes
  // changes the flow by O(U) = 0.1; rounding in the different summation order reaches ~5e-4.
  const line = Array.from({ length: 9 }, (_, i) => [2, (i - 4) / 4]);
  const [a, b] = [await slab(true, 10, 3000, line, 0, 1), await slab(false, 10, 3000, line, 0, 1)];
  const diff = Math.max(...a.out.flatMap((u, i) => u.map((s, k) => Math.abs(s - b.out[i][k]))));
  console.log({ diff });
  assert(diff < 2e-3, `slab along z and y disagree by ${diff}`);

  for (const preset of ['sphere', 'wing', 'cube']) {
    const r = await page.evaluate(async p => { fluid3d.S.preset = p; fluid3d.S.re = 20000; await fluid3d.start(); await fluid3d.step(100); return fluid3d.field(); }, preset);
    console.log(preset, r);
    assert(r.finite && r.umax < 0.3, `${preset}: unstable`);
  }
  assert.deepStrictEqual(errors, []);
  await browser.close();
  console.log('ok');
})().catch(e => { console.error(e); process.exit(1); });
