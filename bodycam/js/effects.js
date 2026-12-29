// What bullets leave behind: holes, cracked panes, blood, dust, smoke, spent brass.
import * as THREE from '../vendor/three.min.js';
import { U, SHADOWS, FIT, lit, setProbe } from './shade.js';

const V = THREE.Vector3, Q = THREE.Quaternion, rnd = (a, b) => a + Math.random() * (b - a), MARKS = 140, PUFFS = 260, CASES = 24, UP = new V(0, 1, 0);
const PLASTER = 0, METAL = 1, WOOD = 2, GLASS = 3, BLOOD = 4, SOFT = 5, SIZE = [.075, .034, .05, .26, .3, .02];
const kindOf = n => /steel|frame|alu|tbar|duct|pipe|rebar|lamp_tube|scan\dm|scan[25]/.test(n) ? METAL : /wood|laminate|plank|^door/.test(n) ? WOOD : /glass|mirror|shard/.test(n) ? GLASS : /seat|mattress|curtain|vinyl_black|rubber|cable|hose|paper|cardboard|scan[134]/.test(n) ? SOFT : PLASTER;

// marks multiply what is already on the screen (result = 2 x source x destination), so they are lit like the wall under them
const MARK = { vertexShader: 'in vec2 e; in vec4 k; out vec2 q; flat out vec4 m; void main(){ q=e; m=k; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
  fragmentShader: /* glsl */`precision highp float; in vec2 q; flat in vec4 m; uniform sampler2D tNoise; uniform float uTime; layout(location=0) out highp vec4 o;
  float h(float n){ return fract(sin(n*91.345+m.y*17.)*47453.5453); }
  float drops(float g, float s){ vec2 i=floor(q*g+s); float d=0.; for(int y=-1;y<2;y++) for(int x=-1;x<2;x++){ vec2 c=i+vec2(x,y); float a=h(dot(c,vec2(12.98,78.2))+s), b=h(dot(c,vec2(39.3,11.1))+s); vec2 p=(c+.25+.5*vec2(a,b)-s)/g, w=q-p; float l=length(p); vec2 u=p/max(l,.01); w=vec2(dot(w,u)*.55,dot(w,vec2(-u.y,u.x)));
    float r=a*a*b*(1.25-l)*.75/g; d=max(d,1.-smoothstep(r*.75,r+.006,length(w))); } return d; }
  void main(){ float r=length(q), a=atan(q.y,q.x); vec3 n=texture(tNoise,q*.23+m.y*vec2(1,3.7)).rgb, z=texture(tNoise,q*.95+m.y*vec2(5.1,2.3)).rgb, c=vec3(1); int t=int(m.x+.5);
    if(t==0){ float e=r*(1.+(n.r-.5)*1.5)+(z.g-.5)*.2, in0=1.-smoothstep(.34,.40,e), lip=smoothstep(.30,.38,e)*(1.-smoothstep(.39,.50,e));      // crumbled plaster
      c*=1.+.16*n.g*(1.-smoothstep(.35,1.,r)); c=mix(c,vec3(1.5,1.46,1.38)*(.62+.62*z.b)*(.55+.45*smoothstep(.08,.33,e)),in0); c*=1.-lip*(.22+.5*max(0.,q.y/max(r,.05)));
      for(int i=0;i<5;i++){ float s=h(float(i)+3.)*6.283, l=.45+.55*h(float(i)+9.), x=r*sin(a-s+(z.r-.5)*.5); if(cos(a-s)>0.) c*=1.-.5*(1.-smoothstep(.004,.016,abs(x)))*step(.36,r)*(1.-smoothstep(l*.6,l,r)); }
      c=mix(c,vec3(.05),1.-smoothstep(.09,.15,r+(z.r-.5)*.16)); }
    else if(t==1){ float s=q.y/max(r,.05); c*=1.-.4*exp(-pow(r-.6,2.)*22.)*s; c=mix(c,vec3(1.35,1.3,1.25)*(.8+.5*z.r),1.-smoothstep(.40,.46,r*(1.+(n.r-.5)*.9))); c=mix(c,vec3(1.9)*(.62-.45*s),1.-smoothstep(.31,.36,r)); c=mix(c,vec3(.02),1.-smoothstep(.22,.27,r)); }
    else if(t==2){ vec3 f=texture(tNoise,vec2(q.x*.07,q.y*.9)+m.y).rgb; float e=length(q*vec2(.5,1.))*(1.+(f.r-.5)*1.7); c=mix(c,vec3(1.75,1.5,1.2)*(.55+.8*f.g),1.-smoothstep(.24,.33,e)); c=mix(c,vec3(.04),1.-smoothstep(.12,.18,r+(z.r-.5)*.12)); }
    else if(t==3){ float g=0.; for(int i=0;i<17;i++){ float s=(float(i)+h(float(i)))*.3696, l=.25+.75*h(float(i)+31.), w=(n.r-.5)*.35*r; if(cos(a-s)>0.) g=max(g,(1.-smoothstep(.003,.015,abs(r*sin(a-s+w))))*(1.-smoothstep(l*.9,l,r))*(.5+.5*h(float(i)+5.))); }
      for(int i=0;i<3;i++){ float k=.13+.16*float(i)+.04*n.g, u=floor(a*2.7+float(i)); if(h(u+float(i)*7.)>.45) g=max(g,(1.-smoothstep(.002,.011,abs(r-k)))*.8); } g=max(g,(1.-smoothstep(.05,.13,r+(z.r-.5)*.07))*(.4+.8*z.b)); c*=mix(1.,h(floor(a*2.7))>.55?1.8:.22,clamp(g,0.,1.)); c=mix(c,vec3(.6),1.-smoothstep(.018,.026,r)); }
    else if(t==4){ float e=r*(1.+(n.r-.5)*1.7)+(z.r-.5)*.16, d=1.-smoothstep(.17,.20,e); d=max(d,drops(5.,1.7)); d=max(d,drops(11.,4.3)); d=max(d,drops(23.,8.1)*.8); float k=0., g=1.-exp(-(uTime-m.w)*.45);
      for(int i=0;i<4;i++){ float x=(h(float(i)+21.)-.5)*.27, l=(.15+.6*h(float(i)+13.))*g, w=.007+.006*h(float(i)+2.); k=max(k,(1.-smoothstep(w,w+.006,abs(q.x-x+(z.r-.5)*.012)))*step(q.y,.02)*(1.-smoothstep(l,l+.01,-q.y))); k=max(k,1.-smoothstep(w*1.5,w*1.5+.006,length(q-vec2(x,-l)))); }
      d=max(d,k*step(.05,m.z)); d*=1.-smoothstep(.9,1.,r); c=mix(c,mix(vec3(.62,.10,.07),vec3(.27,.018,.014),smoothstep(.3,.9,d*(.75+.5*z.g))),d); }
    else c=mix(c,vec3(.03),1.-smoothstep(.3,.6,r));
    o=vec4(clamp(mix(vec3(1),c,1.-smoothstep(.93,1.,max(abs(q.x),abs(q.y))))*.5,0.,1.),1); }` };
const PUFF = { vertexShader: /* glsl */`precision highp sampler2D; ${SHADOWS} uniform sampler2D tExpo; uniform vec3 uSunCol, uFlashCol; uniform vec4 uFlash[2]; in vec4 iP, iC, iK; in vec3 iE; out vec2 q; flat out vec4 c, k;
  void main(){ q=position.xy; float s=sin(iK.x), z=cos(iK.x); vec2 e=mat2(z,s,-s,z)*position.xy*iP.w; mat4 M=viewMatrix; vec3 p=iP.xyz, w=p+vec3(M[0][0],M[1][0],M[2][0])*e.x+vec3(M[0][1],M[1][1],M[2][1])*e.y;
    vec3 L=iE+uSunCol*sunAt(p,vec2(0),1.)*.22; vec3 l=p-uSpotPos; float d=dot(l,l); L+=uSpotCol*cone(l*inversesqrt(d))/(d+.05)*spotAt(p,1.)*.3; for(int i=0;i<2;i++){ vec3 f=p-uFlash[i].xyz; L+=uFlashCol*uFlash[i].w*.22/(dot(f,f)+.02); }
    c=vec4(iC.rgb*(iK.z>1.5?vec3(1):L)*texelFetch(tExpo,ivec2(0),0).r,iC.a); k=iK; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
  fragmentShader: /* glsl */`precision highp float; in vec2 q; flat in vec4 c, k; uniform sampler2D tNoise; layout(location=0) out highp vec4 o; ${FIT}
  void main(){ float r=dot(q,q); vec3 n=texture(tNoise,q*.17+k.y).rgb, m=texture(tNoise,q*.55+k.y*3.).rgb; float a;
    if(k.z<.5) a=smoothstep(0.,.85,(1.-r)*(.55+n.r*.9)-m.g*.35*k.w)*c.a; else if(k.z<1.5) a=step(max(abs(q.x)*(1.+k.y),abs(q.y)+abs(q.x)*.6),.8); else { float f=pow(max(0.,1.-r*(1.1+3.4*n.r*n.r+.8*m.g)),3.)*(.35+1.3*m.r)+exp(-r*55.)*2.; o=vec4(fit(c.rgb*f),0); return; }
    if(a<.004) discard; o=vec4(fit(c.rgb)*a,a); }` };
const over = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };

export class Effects {
  constructor({ P, scene, world, space, physics, player, noise }) {
    Object.assign(this, { P, scene, world, space, physics, player }); this.t = 0; this.n = 0; this.puffs = []; this.cases = []; this.pools = []; this.glare = 0; this.sh = Array.from({ length: 9 }, () => new V());
    const g = this.mg = new THREE.BufferGeometry(), A = (n, s) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(MARKS * 4 * s), s).setUsage(THREE.DynamicDrawUsage)); A('position', 3); A('e', 2); A('k', 4); const ix = []; for (let i = 0; i < MARKS * 4; i += 4) ix.push(i, i + 1, i + 2, i, i + 2, i + 3); g.setIndex(ix); this.time = { value: 0 };
    const marks = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, ...MARK, ...over, uniforms: { tNoise: { value: noise }, uTime: this.time }, side: THREE.DoubleSide, blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcColorFactor, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); marks.frustumCulled = false; marks.renderOrder = 2.5;
    const b = this.pg = new THREE.InstancedBufferGeometry(), I = (n, s) => b.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * s), s).setUsage(THREE.DynamicDrawUsage)); b.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); b.setIndex([0, 1, 2, 0, 2, 3]); I('iP', 4); I('iC', 4); I('iK', 4); I('iE', 3); b.instanceCount = 0;
    const puffs = new THREE.Mesh(b, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, ...PUFF, ...over, uniforms: { ...U, tNoise: { value: noise } }, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })); puffs.frustumCulled = false; puffs.renderOrder = 3; scene.add(marks, puffs);
    this.brass = lit('SH', { tint: [.80, .57, .27], metal: 1, rough: .32, extra: { uSH: { value: player.arms.sh } } }); player.arms.mats.push(this.brass); this.shell = new THREE.LatheGeometry([[.0001, -.0096], [.0046, -.0096], [.0049, -.009], [.0044, -.0085], [.0049, -.0078], [.0048, .0096], [.0042, .0096], [.0042, -.006], [.0001, -.006]].map(p => new THREE.Vector2(...p)), 10);
    this.poolMat = () => lit('SH', { decal: true, noise, extra: { uSH: { value: Array.from({ length: 9 }, () => new V()) } }, code: 'vec2 e=vUv*2.-1.; float g=uTint.x, w=length(e)*(1.+(texture(tNoise,vUv*.31+uTint.y).r-.5)*1.1)+(texture(tNoise,vUv*1.3+uTint.y).g-.5)*.07; A.a=smoothstep(g,g-.03,w); alb=mix(vec3(.17,.010,.007),vec3(.058,.004,.003),smoothstep(g,g-.10,w)); rough=.09; nx=vec2(0);' });     // tint.x is the size, tint.y the seed
  }
  mark(kind, p, n, size = SIZE[kind] * rnd(.8, 1.25), spin = kind === BLOOD || kind === WOOD ? 0 : rnd(0, 6.28)) {
    const t = Math.abs(n.y) > .9 ? new V(1, 0, 0) : new V().crossVectors(UP, n).normalize(), b = new V().crossVectors(n, t), c = Math.cos(spin), s = Math.sin(spin), g = this.mg.attributes, i = this.n++ % MARKS * 4;
    const u = t.clone().multiplyScalar(c).addScaledVector(b, s), v = b.multiplyScalar(c).addScaledVector(t, -s), at = (x, y, l) => new V().copy(p).addScaledVector(u, x * l).addScaledVector(v, y * l).addScaledVector(n, .003), Q4 = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    if (kind === BLOOD) while (size > .06 && Q4.some(([x, y]) => { const o = at(x, y, size * .8).addScaledVector(n, .1); return this.space.ray(o.x, o.y, o.z, -n.x, -n.y, -n.z, .2, this.space.boxes) >= .2; })) size *= .75;      // nothing may hang over an edge
    const seed = rnd(0, 10); Q4.forEach(([x, y], j) => { const w = at(x, y, size); g.position.setXYZ(i + j, w.x, w.y, w.z); g.e.setXY(i + j, x, y); g.k.setXYZW(i + j, kind, seed, Math.abs(n.y) > .7 ? 0 : 1, this.t); }); for (const k in g) g[k].needsUpdate = true;
  }
  /** kind 0 is a cloud, 1 a solid crumb, 2 burning gas */
  puff(kind, x, v, o) { if (this.puffs.length < PUFFS) this.puffs.push({ kind, x: x.clone(), v, age: 0, life: 1, size: .05, grow: .2, drag: 4, fall: 0, alpha: .4, col: [.5, .5, .5], e: this.E, rot: rnd(0, 6.28), spin: rnd(-.6, .6), seed: rnd(0, 9), ...o }); }
  ambient(p) { this.world.sampleSH(p.x, p.y, p.z, this.sh); this.E = this.sh[0].clone(); }
  spray(n, k) { return new V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(k).add(n); }

  impact(p, n, mat, d) {
    const kind = kindOf(mat), a = this.world.meta.avg?.[this.world.meta.matNames.indexOf(mat)] ?? [.4, .38, .35], pale = a.map(v => Math.min(.75, v * .6 + (kind === PLASTER ? .24 : .05))), out = n.clone().multiplyScalar(1.1).addScaledVector(d, -.25), at = p.clone().addScaledVector(n, .02); this.ambient(at.clone().addScaledVector(n, .1)); this.mark(kind, p, n);
    const N = kind === PLASTER ? 7 : kind === WOOD ? 4 : kind === METAL ? 2 : 3; for (let i = 0; i < N; i++) { const f = rnd(.3, 2.6); this.puff(0, at, this.spray(out, .55).multiplyScalar(f), { life: rnd(.8, 2.6), size: rnd(.012, .035), grow: rnd(.10, .26) * (kind === PLASTER ? 1.25 : .7), drag: rnd(3, 6), alpha: rnd(.25, .6) * (kind === METAL ? .5 : 1), col: pale, fall: .12 }); }
    for (let i = kind === METAL || kind === SOFT ? 2 : rnd(6, 12); i > 0; i--) this.puff(1, at, this.spray(out, .8).multiplyScalar(rnd(.8, 3.4)), { life: rnd(1.6, 3.5), size: rnd(.0015, .0065), grow: 0, drag: .4, alpha: 1, col: i % 3 ? pale : a, fall: 9.8, spin: rnd(-20, 20) }); return kind;
  }
  pane(p, n) { this.mark(GLASS, p, n); this.ambient(p); for (let i = 0; i < 9; i++) this.puff(1, p, this.spray(n, 1).multiplyScalar(rnd(.4, 1.8) * (i % 2 ? 1 : -1)), { life: rnd(1.2, 2.6), size: rnd(.0015, .005), grow: 0, drag: .3, alpha: 1, col: [.7, .8, .78], fall: 9.8, spin: rnd(-20, 20) }); }
  blood(p, d) {
    this.ambient(p); const back = d.clone().multiplyScalar(-.5); for (let i = 0; i < 5; i++) this.puff(0, p, this.spray(i < 2 ? back : d, .5).multiplyScalar(rnd(.4, 2)), { life: rnd(.18, .5), size: rnd(.012, .03), grow: rnd(.08, .22), drag: 5, alpha: rnd(.3, .6), col: [.24, .012, .010], fall: 1.5 });
    for (let i = 0; i < 9; i++) this.puff(1, p, this.spray(d, .7).multiplyScalar(rnd(.6, 3)), { life: rnd(.5, 1), size: rnd(.0012, .0038), grow: 0, drag: .5, alpha: 1, col: [.14, .006, .005], fall: 9.8 });
    const { hit } = this.space.bullet(p.clone().addScaledVector(d, .3), d, 2.6); if (hit && !['glass', 'mirror'].includes(hit.mat)) this.mark(BLOOD, p.clone().addScaledVector(d, .3 + hit.t), new V(...hit.n), rnd(.16, .34) * (1 - hit.t * .18));
  }
  /** Burning gas, smoke and the ejected case; `lamp` is the light that belongs to this muzzle. */
  shot(muzzle, d, gun, vel, lamp) {
    this.ambient(muzzle); for (const [at, r] of [[.022, .030], [.065, .052], [.125, .038]]) this.puff(2, muzzle.clone().addScaledVector(d, at), new V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)), { life: .024, size: r * rnd(.7, 1.5), grow: 0, col: [11, 5.4, 1.7], alpha: 1 }); if (lamp) { this.glare = 1; U.uFlash.value[1].set(muzzle.x + d.x * .08, muzzle.y + d.y * .08, muzzle.z + d.z * .08, 1); }
    for (let i = 0; i < 4; i++) this.puff(0, muzzle, d.clone().multiplyScalar(rnd(.6, 3.4)).add(new V(rnd(-.2, .2), rnd(0, .35), rnd(-.2, .2))).addScaledVector(vel, .5), { life: rnd(.5, 1.5), size: rnd(.012, .03), grow: rnd(.10, .24), drag: 5, alpha: rnd(.05, .15), col: [.62, .62, .64], fall: -.15 });
    const m = gun.g.matrixWorld, q = new Q().setFromRotationMatrix(m), o = new THREE.Mesh(this.shell, this.brass); this.scene.add(o); if (this.cases.length >= CASES) this.physics.lose(this.cases.shift());
    const k = this.physics.drop(o, [.0048, .0096, .0048], .006, new V(...this.P.gun.port).applyMatrix4(m), q.clone().multiply(new Q().setFromAxisAngle(new V(1, 0, 0), Math.PI / 2)), new V(-rnd(1.5, 2.6), rnd(1.3, 2.2), -rnd(.1, .9)).applyQuaternion(q).add(vel), new V(rnd(-30, 30), rnd(-30, 30), rnd(-30, 30))); k.brass = true; this.cases.push(k);
  }
  pool(s) { const m = this.poolMat(), o = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m), p = s.doll.parts[1].p; o.rotation.x = -Math.PI / 2; o.position.set(p.x, .005, p.z); o.scale.setScalar(rnd(1.1, 1.6)); o.renderOrder = 1.2; m.uniforms.uTint.value.set(0, rnd(0, 9), 0); this.world.sampleSH(p.x, .3, p.z, m.uniforms.uSH.value); setProbe(m, this.world.probes[this.world.zoneAt(p.x, p.z)]); this.scene.add(o); this.pools.push({ o, m, t: 0 }); }

  update(dt) {
    this.time.value = this.t += dt; if (this.glare) { this.glare = this.glare > .5 ? .32 : 0; if (this.lit) U.uFlash.value[1].w = this.glare; this.lit = true; } else this.lit = false;
    for (const k of this.pools) { k.t += dt; k.m.uniforms.uTint.value.x = .72 * (1 - Math.exp(-k.t / 9)); }
    const g = this.pg.attributes; let n = 0; this.puffs = this.puffs.filter(p => (p.age += dt) < p.life);
    for (const p of this.puffs) {
      const f = p.age / p.life; p.v.multiplyScalar(Math.exp(-p.drag * dt)); p.v.y -= p.fall * dt; p.x.addScaledVector(p.v, dt); p.rot += p.spin * dt; if (p.kind === 1 && p.x.y < .004) { p.x.y = .004; p.v.set(p.v.x * .4, -p.v.y * .25, p.v.z * .4); p.spin *= .3; }
      const a = p.kind === 0 ? p.alpha * Math.min(1, f * 14) * (1 - f) ** 1.6 : 1; g.iP.setXYZW(n, p.x.x, p.x.y, p.x.z, p.size + p.grow * (1 - Math.exp(-p.age * 3)) * (p.kind ? 0 : 1)); g.iC.setXYZW(n, ...p.col, a); g.iK.setXYZW(n, p.rot, p.seed, p.kind, .5 + f); g.iE.setXYZ(n, p.e.x, p.e.y, p.e.z); n++;
    }
    this.pg.instanceCount = n; for (const k in g) if (k !== 'position') g[k].needsUpdate = true;
  }
  clear() { this.puffs = []; this.cases = []; for (const { o, m } of this.pools) { o.removeFromParent(); o.geometry.dispose(); m.dispose(); } this.pools = []; this.mg.attributes.position.array.fill(0); this.mg.attributes.position.needsUpdate = true; }
}
