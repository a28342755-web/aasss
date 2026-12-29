// The hospital floor: geometry chunks per room, texture arrays, sun and flashlight shadow maps, reflection and light probes.
import * as THREE from '../vendor/three.min.js';
import { loadPack } from './pack.js';
import { U, lit, setProbe, SHADOWS, FIT } from './shade.js';

const T = 'assets/tex/', wait = () => new Promise(r => setTimeout(r));
const pixels = async (url, size) => {
  const r = await fetch(url); if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  const b = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), c = new OffscreenCanvas(size, size), g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(b, 0, 0, size, size); b.close(); return g.getImageData(0, 0, size, size).data;
};
export async function layers(names, suffix, size, srgb, aniso, tick) {           // one texture array for many surfaces
  const data = new Uint8Array(names.length * size * size * 4);
  await Promise.all(names.map(async (n, i) => { const p = await pixels(`${T}${n}_${suffix}.jpg`, size), row = size * 4; for (let y = 0; y < size; y++) data.set(p.subarray((size - 1 - y) * row, (size - y) * row), (i * size + y) * row); tick(); }));
  const t = new THREE.DataArrayTexture(data, size, size, names.length); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; t.onUpdate = () => { t.image.data = null; t.onUpdate = null; }; return t;
}
const single = async (url, { srgb = false, mip = true, repeat = false, half = false } = {}) => {
  const t = await new THREE.TextureLoader().loadAsync(url); if (half) { const c = Object.assign(document.createElement('canvas'), { width: t.image.width >> 1, height: t.image.height >> 1 }); c.getContext('2d').drawImage(t.image, 0, 0, c.width, c.height); t.image = c; }          // phones have little memory for pictures
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.generateMipmaps = mip; if (!mip) t.minFilter = THREE.LinearFilter; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
};

export const SKY = { GAIN: 2.2 };
const skyMat = tex => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.BackSide, depthWrite: false, uniforms: { tSky: { value: tex }, tExpo: U.tExpo, uSunDir: U.uSunDir, uSunCol: U.uSunCol },
  vertexShader: 'out vec3 d; void main(){ d=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
  fragmentShader: `precision highp float; in vec3 d; uniform sampler2D tSky, tExpo; uniform vec3 uSunDir, uSunCol; layout(location=0) out highp vec4 o; ${FIT}
  void main(){ vec3 n=normalize(d); vec2 q=vec2(.5-atan(-n.z,n.x)/6.2831853,max(asin(clamp(n.y,-1.,1.))/1.5707963,.004)); float c=dot(n,uSunDir);
    vec3 s=textureGrad(tSky,q,vec2(.0003,0),vec2(0,.001)).rgb*${SKY.GAIN}+uSunCol*(.10*pow(max(c,0.),24.)+.9*pow(max(c,0.),400.)+60.*smoothstep(.99975,.9999,c)); s*=mix(1.,.16,smoothstep(0.,-.05,n.y)); o=vec4(fit(s*texelFetch(tExpo,ivec2(0),0).r),1); }` });

// The neighbourhood: pictures on simple shapes (tools/outside.py), drawn before the building with depth of their own, which is wiped afterwards.
const FAR = 'vec4 far(vec3 p){ vec4 q=projectionMatrix*viewMatrix*vec4(p,1.); q.z=q.w*1.0025-3.0; return q; }', OVER = { depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
async function outside(renderer, lite, tick) {
  const [{ meta, a }, walls, cut] = await Promise.all([loadPack('assets/outside.json'), single(T + 'outside.jpg', { srgb: true, half: lite }), single(T + 'outside_cut.webp', { srgb: true, half: lite })]), g = new THREE.Group(), an = Math.min(lite ? 2 : 8, renderer.capabilities.getMaxAnisotropy()), uTime = { value: 0 }; tick();
  const add = (k, order, extra, uniforms, vertexShader, fragmentShader, attrs) => { const b = new THREE.BufferGeometry(); for (const [n, key, size, norm] of attrs) b.setAttribute(n, new THREE.BufferAttribute(a[`${k}.${key}`], size, norm)); b.setIndex(new THREE.BufferAttribute(a[k + '.i'], 1)); const m = new THREE.Mesh(b, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { tExpo: U.tExpo, ...uniforms }, vertexShader: FAR + vertexShader, fragmentShader: `precision highp float; uniform sampler2D tExpo; layout(location=0) out highp vec4 o; ${FIT} ${fragmentShader}`, ...extra })); m.frustumCulled = false; m.renderOrder = order; g.add(m); return m; };
  for (const [k, t, order, extra, out] of [['s', walls, -3, {}, 'vec4(fit(c.rgb*G),1)'], ['c', cut, -2, OVER, 'vec4(fit(c.rgb*G)*c.a,c.a)']]) { t.anisotropy = an; add(k, order, extra, { tMap: { value: t }, uTime }, `${k === 'c' ? 'in float s;' : 'const float s=0.;'} out vec2 q; uniform float uTime; void main(){ q=uv; vec3 p=position; float g=uTime*.9+p.x*.13; p.xz+=s*vec2(.0045,.0025)*(sin(g)+.6*sin(g*2.7+p.z)); gl_Position=far(p); }`, `in vec2 q; uniform sampler2D tMap; void main(){ vec4 c=texture(tMap,q); float G=${meta.gain.toFixed(1)}*texelFetch(tExpo,ivec2(0),0).r; o=${out}; }`, [['position', 'p', 3], ['uv', 't', 2, true], ...k === 'c' ? [['s', 's', 1]] : []]); }
  const size = new THREE.Vector2(), wire = add('w', -1, OVER, { uSize: { value: size } }, `in vec3 along, tone; in float r; out vec3 c; out vec2 s; uniform vec2 uSize;
    void main(){ vec4 p=far(position), e=far(position+along*.1); vec2 d=normalize((e.xy/e.w-p.xy/p.w)*uSize+1e-6); float px=abs(r)*projectionMatrix[1][1]*uSize.y*.5/p.w, w=max(px,.5)+.6; p.xy+=vec2(-d.y,d.x)*sign(r)*w*2./uSize*p.w; c=tone; s=vec2(sign(r)*w,px); gl_Position=p; }`,
    'in vec3 c; in vec2 s; void main(){ float k=clamp(s.y+.5-abs(s.x),0.,1.)*min(1.,s.y*2.); o=vec4(fit(c*texelFetch(tExpo,ivec2(0),0).r)*k,k); }', [['position', 'p', 3], ['along', 'd', 3], ['tone', 'c', 3], ['r', 'r', 1]]);
  wire.onBeforeRender = r => { const t = r.getRenderTarget(); t ? size.set(t.width, t.height) : r.getDrawingBufferSize(size); }; wire.onAfterRender = r => { r.state.buffers.depth.setMask(true); r.clearDepth(); };
  return { g, uTime, windows: meta.windows.map(w => new THREE.Box3(new THREE.Vector3(w[0], w[1], w[2]), new THREE.Vector3(w[3], w[4], w[5]))) };
}
const glassMat = (noise, sky) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  uniforms: { ...U, tNoise: { value: noise }, tEnv: { value: null } },
  vertexShader: 'out vec3 w, n; out vec2 q; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; n=normal; q=uv*.001; gl_Position=projectionMatrix*viewMatrix*p; }',
  fragmentShader: `precision highp float; in vec3 w, n; in vec2 q; layout(location=0) out highp vec4 o; uniform sampler2D tNoise, tExpo; uniform samplerCube tEnv; uniform vec3 uCam, uSunDir, uSunCol; ${SHADOWS} ${FIT}
  void main(){ vec3 V=normalize(uCam-w), N=normalize(n); N=dot(N,V)<0.?-N:N; vec3 a=texture(tNoise,q*.7).rgb, f=texture(tNoise,q*3.3).rgb, m=texture(tNoise,q*.21+.2).rgb; float run=texture(tNoise,vec2(q.x*1.9,q.y*.035+m.b*.03)).g;
    float dirt=clamp(.05+.24*smoothstep(.35,.85,m.r)+.13*smoothstep(.45,.8,a.r)+.20*smoothstep(.56,.82,run)*smoothstep(.35,.75,m.g)+.07*smoothstep(.5,.85,f.g)+.55*smoothstep(1.10,.90,w.y+.10*a.g)+.35*smoothstep(2.28,2.42,w.y+.08*a.r),0.,.85), F=.04+.96*pow(1.-max(dot(N,V),0.),5.), c=max(dot(-V,uSunDir),0.);
    vec3 s=textureLod(tEnv,-V,3.5).rgb*.5+textureLod(tEnv,N,5.).rgb*.5; s+=uSunCol*min(1.,dot(s,vec3(3.)))*(.012+.10*pow(c,8.)+.5*pow(c,90.)); vec3 l=uSpotPos-w; float d=dot(l,l); s+=uSpotCol*cone(-l*inversesqrt(d))/(d+.05)*.25;
    o=vec4(fit((s*dirt*.55+textureLod(tEnv,reflect(-V,N),1.5).rgb*F)*texelFetch(tExpo,ivec2(0),0).r),(1.-dirt*.75)*(1.-F)); }` });

export async function loadWorld(renderer, scene, { lite, onProgress }) {
  const { meta, a } = await loadPack('assets/world.json'); let done = 0; const total = 2 * (meta.big.length + meta.small.length) + 9, tick = () => onProgress(++done / total); tick();
  const an = Math.min(lite ? 4 : 8, renderer.capabilities.getMaxAnisotropy()), S = lite ? 512 : 1024, s = lite ? 256 : 512, get = async p => { const t = await p; tick(); return t; };
  const [bigA, bigB, smA, smB, lm, lg, mask, noise, peel, decals, sky, town] = await Promise.all([layers(meta.big, 'c', S, true, an, tick), layers(meta.big, 'n', S, false, an, tick), layers(meta.small, 'c', s, true, an, tick), layers(meta.small, 'n', s, false, an, tick),
    get(single(T + 'lm.jpg', { mip: false })), get(single(T + 'lg.jpg', { mip: false })), get(single(T + 'wear.jpg', { mip: false })), get(single(T + 'noise.png', { repeat: true })), get(single(T + 'peel.webp', { repeat: true, half: lite })), get(single(T + 'decals.webp', { srgb: true })), get(single(T + 'sky.jpg', { srgb: true })), outside(renderer, lite, tick)]);
  decals.anisotropy = peel.anisotropy = an; decals.premultiplyAlpha = false; const nM = meta.mats.length, tb = new Float32Array(nM * 16); meta.mats.forEach((m, i) => tb.set(m, i * 16)); const table = new THREE.DataTexture(tb, 4, nM, THREE.RGBAFormat, THREE.FloatType); table.needsUpdate = true;

  U.uEnvLod.value = lite ? 5.2 : 7.2; U.uSunDir.value.set(...meta.sunDir); U.uSunCol.value.set(...meta.sun);
  const lo = new THREE.Vector3(...meta.lo), size = new THREE.Vector3(...meta.hi).sub(lo), zones = Object.values(meta.zones), solid = new THREE.Group(), seeThrough = new THREE.Group(), mats = [], perZone = {};
  const make = { LM: () => lit('LM', { a: bigA, b: bigB, table, noise, peel, lm, lg, mask, uvk: .001 }), VB: () => lit('VX', { a: bigA, b: bigB, table, noise, peel, uvk: .001 }), VX: () => lit('VX', { a: smA, b: smB, table, noise, peel, uvk: .001 }), DC: () => lit('VX', { a: decals, rough: .6, decal: true, uvk: 1 / 4096 }),
    SC: () => new THREE.MeshBasicMaterial({ color: 0, side: THREE.DoubleSide }), GL: () => glassMat(noise), EM: () => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { tExpo: U.tExpo, c: { value: new THREE.Vector3(...meta.lamp) } }, vertexShader: 'void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `precision highp float; uniform sampler2D tExpo; uniform vec3 c; layout(location=0) out highp vec4 o; ${FIT} void main(){ o=vec4(fit(c*texelFetch(tExpo,ivec2(0),0).r),1); }` }) };
  for (const c of meta.chunks) {
    const g = new THREE.BufferGeometry(), n = c.name; g.setAttribute('position', new THREE.BufferAttribute(a[n + '.p'], 3, true)); g.setAttribute('normal', new THREE.BufferAttribute(a[n + '.n'], 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(a[n + '.uv'], 2));
    if (a[n + '.uv1']) g.setAttribute('uv1', new THREE.BufferAttribute(a[n + '.uv1'], 2, true)); if (a[n + '.c']) g.setAttribute('aCol', new THREE.BufferAttribute(a[n + '.c'], 4, true)); g.setIndex(new THREE.BufferAttribute(a[n + '.i'], 1));
    const m = perZone[c.kind + c.zone] ??= make[c.kind](), o = new THREE.Mesh(g, m); if (c.kind === 'VX') m.defines.CLOTH = meta.matNames.indexOf('curtain'); m.userData.zone = c.zone; mats.push(m); o.position.copy(lo); o.scale.copy(size); o.updateMatrixWorld(); o.matrixAutoUpdate = false; g.computeBoundingBox(); const b = g.boundingBox; g.boundingSphere = new THREE.Sphere(b.getCenter(new THREE.Vector3()), b.getSize(new THREE.Vector3()).multiply(size).length() / 2 / Math.max(size.x, size.y, size.z)); o.userData.box = b.clone().applyMatrix4(o.matrixWorld); (c.kind === 'GL' || c.kind === 'DC' || c.kind === 'EM' ? seeThrough : solid).add(o); if (c.kind === 'GL') { o.renderOrder = 2; o.userData.glass = true; } if (c.kind === 'DC') o.renderOrder = 1;
  }
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), skyMat(sky)); dome.frustumCulled = false; dome.renderOrder = -4; town.g.add(dome); scene.add(town.g, solid, seeThrough); sky.wrapS = THREE.RepeatWrapping;

  const frustum = new THREE.Frustum(), both = new THREE.Matrix4();
  const nearFirst = cam => { for (const o of solid.children) o.renderOrder = o.userData.box.distanceToPoint(cam.position); cam.updateMatrixWorld(); frustum.setFromProjectionMatrix(both.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); town.g.visible = town.windows.some(w => frustum.intersectsBox(w)); };          // so that walls hide the rooms behind them before those are shaded, and nothing outside is drawn while no window is in view

  // --- curtains: pushed along by whoever walks into one, slipping off him when it can give no more, then swinging out
  const hung = meta.curtains.map(([a, b, z], i) => ({ a, b, z, v: 0, u: U.uCloth.value[i].set(0, z, 0, 0) }));
  const brush = (dt, people, rustle) => { dt = Math.min(dt, .05); for (const c of hung) { const { u } = c, was = u.z; c.v -= (25 * was + 1.6 * c.v) * dt; u.z += c.v * dt;
    for (const p of people) { const gap = c.z + u.z - p.z, side = Math.sign(gap); if (p.x < c.a - .1 || p.x > c.b + .1 || Math.abs(gap) > .3) continue; if (Math.abs(u.z) < .02) rustle(p); u.x = p.x; u.z = p.z + side * .3 - c.z; c.v = THREE.MathUtils.clamp((u.z - was) / dt, -2, 2); if (Math.abs(u.z) > .5) { u.z -= side * .6; c.v = 0; } } } };

  // --- light probes: 9 coefficients at every metre, read by everything that moves
  const [nx, ny, nh] = meta.probeGrid.n, hs = meta.probeGrid.y, sh = a['probe.sh'], pz = a['probe.zone'], buf = new Float32Array(27);
  const zoneAt = (x, z) => { let b = 0, e = 1e9; zones.forEach((q, i) => { const d = Math.max(q[0] - x, 0, x - q[1]) + Math.max(q[2] - z, 0, z - q[3]); if (d < e) { e = d; b = i; } }); return b; };
  const open = [new Set([0]), new Set([1]), new Set([2, 8, 9, 10]), new Set([3]), new Set([4]), new Set([5]), new Set([6]), new Set([7]), new Set([8, 9]), new Set([8, 9, 10, 2]), new Set([9, 10])];
  function sampleSH(x, y, z, out) {
    buf.fill(0); let sum = 0; const fx = x - .5, fz = -z - .5, i0 = Math.floor(fx), j0 = Math.floor(fz), k0 = y > hs[1] ? 1 : 0, tk = Math.min(1, Math.max(0, (y - hs[k0]) / (hs[k0 + 1] - hs[k0]))), zn = open[zoneAt(x, z)];
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) for (let k = 0; k < 2; k++) {
      const I = i0 + i, J = j0 + j; if (I < 0 || J < 0 || I >= nx || J >= ny) continue; const p = (I * ny + J) * nh + k0 + k; let w = (i ? fx - i0 : 1 - fx + i0) * (j ? fz - j0 : 1 - fz + j0) * (k ? tk : 1 - tk) + 1e-4; if (!zn.has(pz[p])) w *= 1e-3; if (sh[p * 27 + 1] < 2) w *= .02; sum += w; for (let c = 0; c < 27; c++) buf[c] += sh[p * 27 + c] * w; }
    for (let c = 0; c < 9; c++) out[c].set(buf[c * 3], buf[c * 3 + 1], buf[c * 3 + 2]).divideScalar(sum * 2048);
  }

  // --- sun shadow of the building, drawn once
  const depthOnly = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2 });
  const shadow = n => { const t = new THREE.WebGLRenderTarget(n, n, { depthTexture: new THREE.DepthTexture(n, n, THREE.UnsignedIntType) }); t.depthTexture.compareFunction = THREE.LessEqualCompare; t.depthTexture.minFilter = t.depthTexture.magFilter = THREE.LinearFilter; return t; };
  const bias = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
  function drawShadow(target, cam, group, u, clear = true) {
    cam.updateMatrixWorld(); u.value.multiplyMatrices(bias, cam.projectionMatrix).multiply(cam.matrixWorldInverse); const o = scene.overrideMaterial; scene.overrideMaterial = depthOnly; const hide = scene.children.filter(c => !group.includes(c) && c.visible); hide.forEach(c => c.visible = false);
    renderer.setRenderTarget(target); if (clear) renderer.clear(); renderer.render(scene, cam); hide.forEach(c => c.visible = true); scene.overrideMaterial = o;
  }
  const sunCam = (cx, cy, cz, r, near, far) => { const c = new THREE.OrthographicCamera(-r, r, r, -r, near, far), d = U.uSunDir.value; c.position.set(cx, cy, cz).addScaledVector(d, far * .5); c.lookAt(cx, cy, cz); return c; };
  const sunMap = shadow(lite ? 2048 : 4096), sc = sunCam(14, 1.5, -8, 17, 1, 60); Object.assign(sc, { top: 8, bottom: -8 }); sc.updateProjectionMatrix(); drawShadow(sunMap, sc, [solid], U.uSunMat); U.tSun.value = sunMap.depthTexture;
  const dynMap = shadow(1024), dc = sunCam(0, 0, 0, 7, .5, 40), spotMap = shadow(lite ? 512 : 1024), spot = new THREE.PerspectiveCamera(74, 1, .12, 30); U.tSunDyn.value = dynMap.depthTexture; U.tSpot.value = spotMap.depthTexture;
  function shadows(focus, movers, torch, own) {          // every frame: moving bodies in the sun, everything in the flashlight; `own` only darkens the sun
    const d = U.uSunDir.value; dc.position.set(focus.x, 1, focus.z).addScaledVector(d, 20); dc.lookAt(focus.x, 1, focus.z); if (own) own.visible = true; drawShadow(dynMap, dc, own ? [...movers, own] : movers, U.uSunDynMat); if (own) own.visible = false;
    if (torch) { spot.position.copy(U.uSpotPos.value); spot.lookAt(spot.position.x + U.uSpotDir.value.x, spot.position.y + U.uSpotDir.value.y, spot.position.z + U.uSpotDir.value.z); drawShadow(spotMap, spot, [solid, ...movers], U.uSpotMat); }
  }

  U.uSpotDir.value.set(0, 0, -1); shadows(new THREE.Vector3(), [], true);          // shadow samplers must have real textures behind them before the first draw

  // --- reflections: one parallax-corrected cube per room, captured from the finished lighting
  const one = new THREE.DataTexture(new Float32Array([1, 1, 1, 1]), 1, 1, THREE.RGBAFormat, THREE.FloatType); one.needsUpdate = true; const keep = U.tExpo.value; U.tExpo.value = one; const probes = [];
  const black = new THREE.CubeTexture(Array.from({ length: 6 }, () => { const c = document.createElement('canvas'); c.width = c.height = 1; c.getContext('2d').fillRect(0, 0, 1, 1); return c; })); black.needsUpdate = true;
  zones.forEach((z, i) => { let s = 0, n = 0; for (let p = 0; p < pz.length; p++) if (pz[p] === i) { s += sh[p * 27] * .2126 + sh[p * 27 + 1] * .7152 + sh[p * 27 + 2] * .0722; n++; }
    probes.push({ tex: black, pos: [(z[0] + z[1]) / 2, 1.45, (z[2] + z[3]) / 2], min: [z[0], 0, z[2]], max: [z[1], 2.62, z[3]], avg: Math.max(1e-3, s / n / 2048) }); });
  const corridor = { min: [0, 0, -9.2], max: [28, 2.62, -6.6] }; [8, 9, 10].forEach(i => Object.assign(probes[i], corridor));
  for (const m of mats) if (m.uniforms?.uEnvPos) setProbe(m, probes[m.userData.zone]); else if (m.uniforms?.tEnv) m.uniforms.tEnv.value = black;
  const caught = []; U.uSpotCol.value.set(0, 0, 0); await renderer.compileAsync(scene, new THREE.PerspectiveCamera());
  for (const p of probes) { const rt = new THREE.WebGLCubeRenderTarget(lite ? 64 : 256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), c = new THREE.CubeCamera(.05, 60, rt); c.position.set(...p.pos); U.uCam.value.copy(c.position); scene.add(c); c.update(renderer, scene); scene.remove(c); caught.push(rt.texture); await wait(); }
  probes.forEach((p, i) => p.tex = caught[i]); for (const m of mats) if (m.uniforms?.uEnvPos) setProbe(m, probes[m.userData.zone]); else if (m.uniforms?.tEnv) m.uniforms.tEnv.value = probes[m.userData.zone].tex;
  U.tExpo.value = keep; renderer.setRenderTarget(null); return { meta, noise, mats, nearFirst, solid, seeThrough, probes, zoneAt, sampleSH, shadows, zones, brush, wind: town.uTime };
}
