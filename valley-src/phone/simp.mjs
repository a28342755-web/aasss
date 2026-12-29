// simp.mjs: reduces a primitive: zero-area triangles out, equal vertices joined, then meshoptimizer's attribute-aware simplifier
import { MeshoptSimplifier as S } from 'meshoptimizer'; await S.ready; S.useExperimentalFeatures = true;
export function simp(p, mm, { wn = 0.03, wu = 0.4, flags = ['Prune', 'Permissive'], min = 0 } = {}) {
  const P0 = p.getAttribute('POSITION'), N0 = p.getAttribute('NORMAL'), U0 = p.getAttribute('TEXCOORD_0'), n0 = P0.getCount(), I0 = p.getIndices() ? p.getIndices().getArray() : Uint32Array.from({ length: n0 }, (_, i) => i), e = [];
  // vertices alike (0.1 mm, 1/8192 of the texture, ~3 degrees) become one
  const id = new Map(), map = new Int32Array(n0), pid = new Map(), pos = new Int32Array(n0), keep = [];
  for (let i = 0; i < n0; i++) { const a = P0.getElement(i, e).map(v => Math.round(v * 1e4)).join(); let q = pid.get(a); if (q === undefined) pid.set(a, q = pid.size); pos[i] = q;
    const k = q + '|' + (U0 ? U0.getElement(i, e).map(v => Math.round(v * 8192)).join() : '') + '|' + N0.getElement(i, e).map(v => Math.round(v * 20)).join(); let j = id.get(k); if (j === undefined) { id.set(k, j = keep.length); keep.push(i); } map[i] = j; }
  const n = keep.length, P = new Float32Array(n * 3), A = new Float32Array(n * 5), I = [];
  for (let j = 0; j < n; j++) { P.set(P0.getElement(keep[j], e).slice(0, 3), j * 3); A.set(N0.getElement(keep[j], e).slice(0, 3), j * 5); if (U0) { U0.getElement(keep[j], e); A[j * 5 + 3] = e[0]; A[j * 5 + 4] = e[1]; } }
  for (let t = 0; t < I0.length; t += 3) { const a = I0[t], b = I0[t + 1], c = I0[t + 2]; if (pos[a] === pos[b] || pos[b] === pos[c] || pos[a] === pos[c]) continue; I.push(map[a], map[b], map[c]); }
  const J0 = Uint32Array.from(I), sc = S.getScale(P, 3); let J = J0, er = 0;
  if (mm > 0) [J, er] = S.simplifyWithAttributes(J0, P, 3, A, 5, [wn, wn, wn, wu, wu], null, min * 3, mm / 1000 / sc, flags);
  // only the vertices still used
  const use = new Int32Array(n).fill(-1), out = []; const K = new Uint32Array(J.length); for (let i = 0; i < J.length; i++) { let q = use[J[i]]; if (q < 0) { q = use[J[i]] = out.length; out.push(J[i]); } K[i] = q; }
  const m = out.length, op = new Float32Array(m * 3), on = new Float32Array(m * 3), ou = U0 ? new Float32Array(m * 2) : null;
  out.forEach((j, i) => { op.set(P.subarray(j * 3, j * 3 + 3), i * 3); on.set(A.subarray(j * 5, j * 5 + 3), i * 3); if (ou) { ou[i * 2] = A[j * 5 + 3]; ou[i * 2 + 1] = A[j * 5 + 4]; } });
  return { t0: I0.length / 3, t1: J0.length / 3, t2: K.length / 3, verts: m, err: er * sc * 1000, idx: K, pos: op, nor: on, uv: ou };
}
