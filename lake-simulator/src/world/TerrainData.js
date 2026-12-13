import { DETAIL, FAR, SHORE, SEED } from './config.js';
import { MOUNTAIN_GRID } from './terrainFunc.js';

const CACHE = 'lake-sim-terrain-v6';

// Runs generation across a pool of module workers.
function pool(n) {
  const workers = Array.from({ length: n }, () => new Worker(new URL('./terrain.worker.js', import.meta.url), { type: 'module' }));
  let next = 0, id = 0;
  const pending = new Map();
  for (const w of workers) w.onmessage = (e) => { pending.get(e.data.id)(e.data.data); pending.delete(e.data.id); };
  return {
    all(msg) { return Promise.all(workers.map((w) => new Promise((res) => { const k = ++id; pending.set(k, res); w.postMessage({ ...msg, id: k, seed: SEED }); }))); },
    run(msg, transfer = []) {
      const w = workers[next++ % n];
      return new Promise((res) => { const k = ++id; pending.set(k, res); w.postMessage({ ...msg, id: k, seed: SEED }, transfer); });
    },
    close() { workers.forEach((w) => w.terminate()); },
  };
}

async function genMap(p, { res, size }, onRows, task = 'rows') {
  const parts = 32, out = new Float32Array(res * res);
  let done = 0;
  await Promise.all(Array.from({ length: parts }, (_, k) => {
    const j0 = Math.floor(k * res / parts), j1 = Math.floor((k + 1) * res / parts);
    return p.run({ task, res, size, j0, j1 }).then((d) => { out.set(d, j0 * res); onRows(++done / parts); });
  }));
  return out;
}

async function cacheGet(store, key) {
  const r = store && await store.match(key);
  return r ? new Float32Array(await r.arrayBuffer()) : null;
}

export async function loadTerrainData(density, onProgress) {
  let store = null;
  try { store = await caches.open(CACHE); } catch { /* cache unavailable (file://, private mode) */ }
  const keys = ['detail', 'far', 'sdf', `trees-${density}`, `rocks-${density}`, `reeds-${density}`].map((k) => `/terrain/${SEED}/${k}`);
  const cached = await Promise.all(keys.map((k) => cacheGet(store, k)));
  if (cached.every(Boolean)) {
    onProgress(1, 'Terrain loaded from cache');
    const [detail, far, sdf, trees, rocks, reeds] = cached;
    return new TerrainData(detail, far, sdf, { trees, rocks, reeds });
  }
  const p = pool(Math.max(2, Math.min(8, (navigator.hardwareConcurrency || 4))));
  const base = await genMap(p, MOUNTAIN_GRID, (t) => onProgress(0.1 * t, 'Raising mountain ranges'), 'mtnrows');
  onProgress(0.12, 'Hydraulic erosion of the ranges');
  const mountains = await p.run({ task: 'erode', data: base, res: MOUNTAIN_GRID.res, size: MOUNTAIN_GRID.size, drops: 250000 }, [base.buffer]);
  await p.all({ task: 'init', mountains: { data: mountains, res: MOUNTAIN_GRID.res, size: MOUNTAIN_GRID.size } });
  let a = 0, b = 0;
  const report = () => onProgress(0.3 + 0.45 * (a * 0.8 + b * 0.2), 'Shaping the lake basin and shores');
  const [detail, far] = await Promise.all([
    genMap(p, DETAIL, (t) => { a = t; report(); }),
    genMap(p, FAR, (t) => { b = t; report(); }),
  ]);
  onProgress(0.8, 'Computing shoreline and placing forests');
  const [sdf, sc] = await Promise.all([
    p.run({ task: 'sdf', heights: detail, res: DETAIL.res, size: DETAIL.size, outRes: SHORE.res }),
    p.run({ task: 'scatter', heights: detail, res: DETAIL.res, size: DETAIL.size, density }),
  ]);
  p.close();
  if (store) {
    const vals = [detail, far, sdf, sc.trees, sc.rocks, sc.reeds];
    await Promise.all(keys.map((k, i) => store.put(k, new Response(vals[i].buffer.slice(0)))));
  }
  onProgress(0.85, 'Terrain ready');
  return new TerrainData(detail, far, sdf, sc);
}

export class TerrainData {
  constructor(detail, far, sdf, scatter) {
    this.detail = detail; this.far = far; this.sdf = sdf;
    this.trees = scatter.trees; this.rocks = scatter.rocks; this.reeds = scatter.reeds;
  }
  static sample(arr, res, size, x, z) {
    let fx = (x / size + 0.5) * (res - 1), fz = (z / size + 0.5) * (res - 1);
    fx = Math.min(res - 1.001, Math.max(0, fx)); fz = Math.min(res - 1.001, Math.max(0, fz));
    const i = fx | 0, j = fz | 0, tx = fx - i, tz = fz - j, o = j * res + i;
    return (arr[o] * (1 - tx) + arr[o + 1] * tx) * (1 - tz) + (arr[o + res] * (1 - tx) + arr[o + res + 1] * tx) * tz;
  }
  heightAt(x, z) {
    const lim = DETAIL.size / 2 - 64;
    if (Math.abs(x) < lim && Math.abs(z) < lim) return TerrainData.sample(this.detail, DETAIL.res, DETAIL.size, x, z);
    return TerrainData.sample(this.far, FAR.res, FAR.size, x, z);
  }
  shoreDistance(x, z) { return TerrainData.sample(this.sdf, SHORE.res, SHORE.size, x, z); }
}
