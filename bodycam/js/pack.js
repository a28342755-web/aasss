// Reader for the data files written by tools/pack.py: JSON with base64 arrays.
const TYPES = { f4: Float32Array, u4: Uint32Array, u2: Uint16Array, i2: Int16Array, u1: Uint8Array, i1: Int8Array };

export async function loadPack(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  const { meta, arrays } = await r.json(), a = {};
  for (const k in arrays) { const [t, text] = arrays[k], s = atob(text), b = new Uint8Array(s.length); for (let i = 0; i < b.length; i++) b[i] = s.charCodeAt(i); a[k] = new TYPES[t](b.buffer); }
  return { meta, a };
}
