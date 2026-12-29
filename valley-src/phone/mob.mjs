// mob.mjs <in.glb> <out.glb> <offroad|revuelto|p1|brake>: the vehicle model for phones: fewer triangles (to about 2 mm of the
// original), the body's pieces joined by material, smaller textures, glass blended rather than transmitting
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS, KHRDracoMeshCompression } from '@gltf-transform/extensions'; import { dedup, prune } from '@gltf-transform/functions'; import draco3d from 'draco3dgltf'; import sharp from 'sharp'; import { simp } from './simp.mjs'; import fs from 'fs';
const [, , inp, outp, kind] = process.argv, io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.decoder': await draco3d.createDecoderModule(), 'draco3d.encoder': await draco3d.createEncoderModule() });
const d = await io.read(inp), R = d.getRoot(), buf = R.listBuffers()[0], MM = { offroad: 1.7, revuelto: 1, p1: 1, brake: 1 }[kind], WHEEL = /^(OW_|HCW_|P1W_)/;
await d.transform(dedup());
// glass: three draws a transmitting material by copying the whole frame first
for (const m of R.listMaterials()) { for (const x of m.listExtensions()) { const k = x.extensionName;
    if (k === 'KHR_materials_transmission') { m.setAlphaMode('BLEND').setBaseColorFactor(/window/i.test(m.getName()) ? [0.02, 0.022, 0.025, 0.34] : [0.85, 0.87, 0.9, 0.1]); m.setExtension(k, null); }
    else if (/sheen|anisotropy|specular|_ior/.test(k)) m.setExtension(k, null); } }
let T0 = 0, T1 = 0; const set = (p, r) => { const at = (a, t) => d.createAccessor().setBuffer(buf).setType(t).setArray(a); p.setIndices(at(r.verts < 65536 ? Uint16Array.from(r.idx) : r.idx, 'SCALAR')).setAttribute('POSITION', at(r.pos, 'VEC3')).setAttribute('NORMAL', at(r.nor, 'VEC3')); if (r.uv) p.setAttribute('TEXCOORD_0', at(r.uv, 'VEC2')); for (const s of p.listSemantics()) if (!['POSITION', 'NORMAL', 'TEXCOORD_0'].includes(s)) p.setAttribute(s, null); };
if (kind === 'revuelto' || kind === 'p1') { // the body: one mesh a material
  const by = new Map(), gone = []; const walk = n => { if (WHEEL.test(n.getName())) return; const m = n.getMesh(); if (m) { const W = n.getWorldMatrix(); for (const p of m.listPrimitives()) { const k = p.getMaterial(); if (!by.has(k)) by.set(k, []); by.get(k).push([p, W]); } gone.push(n); } n.listChildren().forEach(walk); };
  const sc = R.listScenes()[0]; sc.listChildren().forEach(walk); for (const n of gone) n.setMesh(null);
  for (const [mat, L] of by) { const uv = !!mat?.getBaseColorTexture() || !!mat?.getNormalTexture() || !!mat?.getMetallicRoughnessTexture() || !!mat?.getEmissiveTexture(), P = [], N = [], U = [], I = []; let o = 0; const e = [];
    for (const [p, W] of L) { const a = p.getAttribute('POSITION'), b = p.getAttribute('NORMAL'), c = p.getAttribute('TEXCOORD_0'), n = a.getCount(), ix = p.getIndices(), x3 = (v, w) => [0, 1, 2].map(k => W[k] * v[0] + W[k + 4] * v[1] + W[k + 8] * v[2] + W[k + 12] * w);
      // (normals by the inverse transpose: the cofactors)
      const cf = (r, c) => { const g = (i, j) => W[((j + 3) % 3) * 4 + (i + 3) % 3]; return g(r + 1, c + 1) * g(r + 2, c + 2) - g(r + 1, c + 2) * g(r + 2, c + 1); }, det = W[0] * cf(0, 0) + W[4] * cf(0, 1) + W[8] * cf(0, 2), xn = v => { const o = [0, 1, 2].map(k => (cf(k, 0) * v[0] + cf(k, 1) * v[1] + cf(k, 2) * v[2]) * Math.sign(det)), l = Math.hypot(...o) || 1; return o.map(q => q / l); };
      if (det < 0) throw new Error('mirrored node');
      for (let i = 0; i < n; i++) { P.push(...x3(a.getElement(i, e), 1)); N.push(...xn(b.getElement(i, e))); if (uv) U.push(...(c ? c.getElement(i, e).slice(0, 2) : [0, 0])); }
      if (ix) for (const v of ix.getArray()) I.push(v + o); else for (let i = 0; i < n; i++) I.push(i + o); o += n; }
    const at = (a, t) => d.createAccessor().setBuffer(buf).setType(t).setArray(a), q = d.createPrimitive().setMaterial(mat).setIndices(at(Uint32Array.from(I), 'SCALAR')).setAttribute('POSITION', at(Float32Array.from(P), 'VEC3')).setAttribute('NORMAL', at(Float32Array.from(N), 'VEC3')); if (uv) q.setAttribute('TEXCOORD_0', at(Float32Array.from(U), 'VEC2'));
    const nm = 'CAR_' + (mat?.getName() || 'plain').replace(/\W+/g, '_'); sc.addChild(d.createNode(nm).setMesh(d.createMesh(nm).addPrimitive(q))); } }
await d.transform(prune({ keepLeaves: false }));
for (const m of R.listMeshes()) for (const p of m.listPrimitives()) { const nm = m.listParents().filter(n => n.propertyType === 'Node').map(n => n.getName()).join(), r = simp(p, /STEER/.test(nm) ? 0.6 : /iant|paint/.test(nm) ? 0.4 : MM, /iant|paint/.test(nm) ? { wn: 0.08 } : kind === 'offroad' ? {} : { wn: 0.05 }); T0 += r.t0; T1 += r.t2; if (r.t0 > 3000) console.log('  ' + nm.slice(0, 40).padEnd(40), String(r.t0 | 0).padStart(7), '->', String(r.t2).padStart(6), 'tris', r.verts, 'verts'); set(p, r); }
// textures
for (const t of R.listTextures()) { const im = t.getImage(), nm = t.getName() || '', md = await sharp(im).metadata(); const big = kind === 'offroad' ? (/BODY_base/.test(nm) ? 2048 : /metal|rough/i.test(nm) && !/BODY/.test(nm) ? 512 : 1024) : 512, s = Math.min(1, big / Math.max(md.width, md.height));
  const b = await sharp(im).resize(Math.round(md.width * s), Math.round(md.height * s), { kernel: 'lanczos3' }).webp({ quality: /nrm|nor|bump/i.test(nm) ? 86 : 80 }).toBuffer(); t.setImage(new Uint8Array(b)).setMimeType('image/webp'); }
d.createExtension(ALL_EXTENSIONS.find(x => x.EXTENSION_NAME === 'EXT_texture_webp')).setRequired(true);
await d.transform(prune({ keepLeaves: true }));
d.createExtension(KHRDracoMeshCompression).setRequired(true).setEncoderOptions({ method: KHRDracoMeshCompression.EncoderMethod.EDGEBREAKER, encodeSpeed: 3, decodeSpeed: 5, quantizationBits: { POSITION: 14, NORMAL: 10, TEX_COORD: 12 } });
await io.write(outp, d); console.log(kind, 'triangles', T0 | 0, '->', T1, 'meshes', R.listMeshes().length, 'materials', R.listMaterials().length, 'file', fs.statSync(outp).size);
