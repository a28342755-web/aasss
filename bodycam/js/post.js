// Everything between the scene and the screen behaves like a cheap chest camera: wide lens, rolling shutter, slow metering,
// noisy sensor, sharpening, and a real transform codec (8x8 DCT of the difference to the last decoded frame, quantised).
import * as THREE from '../vendor/three.min.js';
import { U, SHADOWS } from './shade.js';

const VERT = 'out vec2 uv0; void main(){ uv0=uv; gl_Position=vec4(position.xy,0.,1.); }';
const mat = (frag, uniforms, defines = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: `precision highp float; in vec2 uv0; layout(location=0) out highp vec4 o;\n${frag}`, uniforms, defines, depthTest: false, depthWrite: false });
const u = value => ({ value });
const LUM = 'float lum(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }';

const VOLUME = `${SHADOWS}
uniform sampler2D tDepth, tExpo; uniform mat4 uInv; uniform vec3 uCam, uSunDir, uSunCol, uHaze; uniform vec4 uFlash[2]; uniform vec3 uFlashCol;
void main(){
  vec4 q=uInv*vec4(uv0*2.-1.,texture(tDepth,uv0).r*2.-1.,1.); vec3 d=q.xyz/q.w-uCam; float L=length(d); d/=L;
  vec3 e0=(vec3(0,0,-16)+step(0.,d)*vec3(28,1,16)-uCam)/(d+1e-5); L=min(L,max(0.,min(e0.x,e0.z)));      // only the air indoors: bright haze past a window would bleed over its frame
  float j=fract(ign(gl_FragCoord.xy)+uSeed), s=L/float(STEPS), cs=dot(d,uSunDir), ph=.030+.16*pow(max(0.,cs),6.)+.032*cs*cs; vec3 a=vec3(0);
  for(int i=0;i<STEPS;i++){ vec3 p=uCam+d*(float(i)+j)*s;
    vec3 m=uSunMat[3].xyz; a+=uSunCol*ph*texture(tSun,clamp((uSunMat*vec4(p,1)).xyz,0.,1.));
    if(uSpotCol.x>0.){ vec3 l=p-uSpotPos; float e=dot(l,l); l*=inversesqrt(e); a+=uSpotCol*cone(l)/(e+.3)*.055*spotAt(p,j*6.28); }
    for(int k=0;k<2;k++) if(uFlash[k].w>0.){ vec3 l=uFlash[k].xyz-p; a+=uFlashCol*uFlash[k].w*.05/(dot(l,l)+.1); }
    a+=uHaze; }
  o=vec4(a*s*.055*texelFetch(tExpo,ivec2(0),0).r,1);
}`;

const LENS = `uniform sampler2D tHDR, tDepth, tVol; uniform mat4 uReproj; uniform vec2 uTan, uRoll; uniform float uK, uAspect, uShutter, uSeed;
void main(){
  vec2 p=(uv0*2.-1.)*vec2(uAspect,1.); p+=uRoll*(uv0.y-.5); float r=length(p); vec2 q=r>1e-4?p/r*tan(min(r*uK,1.45)):p*uK; vec2 s=q/uTan*.5+.5;
  vec4 c=uReproj*vec4(s*2.-1.,texture(tDepth,s).r*2.-1.,1.); vec2 v=(s-(c.xy/c.w*.5+.5))*uShutter; float me=texture(tHDR,s).a; v*=me; v*=min(1.,.07/max(length(v),1e-5));
  vec2 ca=(s-.5)*r*r*.0042; float f=length(ca)/max(length(ca)+length(v),1e-6);          // the lens parts the colours by this much and no more, however fast the picture moves
  float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uSeed)-.5; vec3 a=vec3(0), w=vec3(0);
  for(int i=0;i<TAPS;i++){ float t=(float(i)+.5+j*.9)/float(TAPS)-.5; vec4 h=texture(tHDR,s+(v+ca)*t); h.rgb/=max(1.-max(h.r,max(h.g,h.b)),.02);
    vec3 k=(.08+max(vec3(0),1.-abs(t-f*vec3(.33,0,-.33))*2.2*f))*mix(1.,h.a+.02,me); a+=h.rgb*k; w+=k; }
  vec2 z=1.3/vec2(textureSize(tVol,0)); vec3 fog=texture(tVol,s).rgb*2.; for(int i=0;i<4;i++){ vec2 d=vec2(i&1,i>>1)*2.-1.; fog+=texture(tVol,s+d*z).rgb+texture(tVol,s+vec2(i<2?d.x:0.,i<2?0.:d.x)*z*1.4).rgb*.5; }
  o=vec4(a/w+fog*.125,1);
}`;

// centre-weighted average metering with a slow, slightly asymmetric servo; yz track the colour cast for white balance
const METER = `uniform sampler2D tIn, tExpo; uniform float uDt, uKey, uCut; uniform vec2 uLim; ${LUM}
void main(){ vec3 s=vec3(0); float w=0.;
  for(int y=0;y<9;y++) for(int x=0;x<16;x++){ vec2 p=(vec2(x,y)+.5)/vec2(16,9); vec2 d=p-vec2(.5,.45); float k=.25+exp(-dot(d,d)*7.); s+=min(textureLod(tIn,p,4.).rgb,vec3(.75))*k; w+=k; }
  s/=w; vec4 e=texelFetch(tExpo,ivec2(0),0); float want=clamp(e.r*uKey/max(lum(s),1e-4),uLim.x,uLim.y), sp=want<e.r?3.6:1.5;
  float n=uCut>.5?want:e.r*exp2(clamp(log2(want/e.r),-4.,4.)*(1.-exp(-uDt*sp))); vec2 c=clamp(vec2(s.g/max(s.r,1e-4),s.g/max(s.b,1e-4)),.5,2.);
  o=vec4(n,mix(e.yz,c,uCut>.5?1.:1.-exp(-uDt*.7)),1); }`;

const DOWN = `uniform sampler2D tIn; uniform vec2 uPx; void main(){ vec3 a=texture(tIn,uv0).rgb*.25; for(int i=0;i<4;i++){ vec2 d=vec2(i&1,i>>1)*2.-1.; a+=texture(tIn,uv0+d*uPx).rgb*.125; a+=texture(tIn,uv0+vec2(i<2?d.x*2.:0.,i<2?0.:d.x*2.)*uPx).rgb*.0625; } o=vec4(a,1); }`;
const UP = `uniform sampler2D tIn, tAdd; uniform vec2 uPx; uniform float uW; void main(){ vec3 a=vec3(0); for(int y=-1;y<2;y++) for(int x=-1;x<2;x++) a+=texture(tIn,uv0+vec2(x,y)*uPx).rgb*float((2-abs(x))*(2-abs(y))); o=vec4(mix(texture(tAdd,uv0).rgb,a/16.,uW),1); }`;

const SENSOR = `uniform sampler2D tIn, tBloom, tWide, tExpo, tDirt, tOver; uniform vec2 uPx; uniform uint uFrame; uniform float uAspect, uIso, uHurt, uGlow; uniform vec4 uOverBox; ${LUM}
uvec3 pcg(uvec3 v){ v=v*1664525u+1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v^=v>>16u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; return v; }
vec3 rnd(ivec2 p, uint s){ return vec3(pcg(uvec3(uvec2(p),uFrame*8u+s)))/4294967295.; }
vec3 gauss(ivec2 p, uint s){ return rnd(p,s)+rnd(p,s+1u)+rnd(p,s+2u)-1.5; }
vec3 soft(vec2 f, uint s){ ivec2 i=ivec2(floor(f)); vec2 t=fract(f); t*=t*(3.-2.*t); return mix(mix(gauss(i,s),gauss(i+ivec2(1,0),s),t.x),mix(gauss(i+ivec2(0,1),s),gauss(i+1,s),t.x),t.y); }
void main(){
  vec4 e=texelFetch(tExpo,ivec2(0),0); vec3 c=texture(tIn,uv0).rgb, n=vec3(0); for(int i=0;i<4;i++) n+=texture(tIn,uv0+(vec2(i&1,i>>1)*2.-1.)*uPx).rgb;
  c=max(c+clamp(c-n*.25,-.12*c,.16*c)*.6,0.);                                        // in-camera sharpening halo
  vec3 b=texture(tBloom,uv0).rgb; vec4 d=texture(tDirt,uv0); c=mix(c,b,.10*uGlow)+b*d.r*.10*uGlow;
  c=mix(c,vec3(.30,.012,.006)*(b*.7+.02),clamp(uHurt*1.6-d.g*1.6,0.,.93));            // out-of-focus drops on the housing
  c*=clamp(pow((lum(texture(tWide,uv0).rgb)+.03)/.21,-.27),.62,1.7);               // local tone mapping, as every current camera chip does
  vec2 p=(uv0*2.-1.)*vec2(uAspect,1.); float r=dot(p,p)/(1.+uAspect*uAspect); c*=mix(1.,.58,smoothstep(.22,1.15,r))*(1.-.45*smoothstep(.88,1.02,r));
  c*=mix(vec3(1),vec3(e.y,1.,e.z),.72);
  float g=clamp(sqrt(e.r/uIso),.35,2.5); ivec2 x=ivec2(gl_FragCoord.xy); float l=lum(c);
  c+=(gauss(x,0u).x*.8+gauss(x,3u)*.3)*(sqrt(l*.0022)+.0026*g)*g*.62+soft(gl_FragCoord.xy/3.7,6u)*vec3(.9,.45,1.1)*(.0034*g*g+sqrt(l)*.0016*g)*.55;
  c=max(c-.0035,0.); vec3 y=1.099*pow(c,vec3(.45))-.099*step(.018,c)-(1.-step(.018,c))*(1.099*pow(c,vec3(.45))-4.5*c);
  y=mix(y,.56+.44*(1.-exp(-(y-.56)*1.25)),step(.56,y)); y=mix(y,y*y*(3.-2.*y),.24); float s=lum(y); y=mix(vec3(s),y,.74+.20*smoothstep(.04,.35,s)); y=y*.98+.010;
  vec2 q=(uv0-uOverBox.xy)/uOverBox.zw; if(all(greaterThan(q,vec2(0)))&&all(lessThan(q,vec2(1)))){ vec4 t=texture(tOver,q); y=mix(y,t.rgb,t.a); }
  o=vec4(clamp(y,0.,1.),1);
}`;

const YCC = 'const mat3 Y=mat3(.2126,-.1146,.5,.7152,-.3854,-.4542,.0722,.5,-.0458); const mat3 Z=mat3(1.,1.,1.,0.,-.1873,1.8556,1.5748,-.4681,0.);';
const RESID = `uniform sampler2D tIn, tPrev; ${YCC} void main(){ ivec2 p=ivec2(gl_FragCoord.xy); o=vec4(Y*texelFetch(tIn,p,0).rgb-texelFetch(tPrev,p,0).rgb,1); }`;
const DCT = `uniform sampler2D tIn, tPrev; uniform float uQ;
void main(){ ivec2 p=ivec2(gl_FragCoord.xy), D=ivec2(HOR,1-HOR); int k=(HOR==1?p.x:p.y)&7; ivec2 b=p-D*k; vec3 s=vec3(0);
  for(int n=0;n<8;n++){ int f=INV==1?n:k, x=INV==1?k:n; s+=texelFetch(tIn,b+D*n,0).xyz*cos(float((2*x+1)*f)*.19634954)*(f==0?.35355339:.5); }
  #if QUANT
    ivec2 f=p&7; vec3 q=uQ*(1.+.2*float(f.x+f.y))*vec3(1.,1.5,1.5); s=sign(s)*floor(abs(s)/q+.30)*q; if(f.x>3||f.y>3) s.yz=vec2(0);
  #endif
  #if ADD
    s+=texelFetch(tPrev,p,0).xyz;
  #endif
  o=vec4(s,1); }`;
const SHOW = `uniform sampler2D tIn; uniform vec2 uRes; uniform float uDead; ${YCC}
vec3 at(vec2 p){ return texture(tIn,p/uRes).xyz; }
void main(){ vec2 p=uv0*uRes; float n=fract(sin(floor(p.y/16.)*91.7+floor(uDead*40.))*437.5); if(uDead>0.&&n<uDead*.6) p.x=floor(p.x/16.)*16.+n*90.;
  vec3 c=at(p); vec2 f=mod(p,8.), e=vec2(f.x<1.?-1.:f.x>7.?1.:0., f.y<1.?-1.:f.y>7.?1.:0.);     // in-loop style deblocking
  if(e.x!=0.){ vec3 a=at(p+vec2(e.x*1.5,0)); c=mix(c,a,.42*step(abs(a.x-c.x),.07)); } if(e.y!=0.){ vec3 a=at(p+vec2(0,e.y*1.5)); c=mix(c,a,.42*step(abs(a.x-c.x),.07)); }
  o=vec4(Z*c*(1.-smoothstep(.8,1.,uDead)),1); }`;

function smudges() {                                   // red: grease and dust on the housing, green: threshold map for drops
  const c = document.createElement('canvas'); c.width = 512; c.height = 288; const g = c.getContext('2d'); let s = 7; const R = () => (s = s * 16807 % 2147483647) / 2147483647;
  g.fillStyle = '#0f0'; g.fillRect(0, 0, 512, 288); g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 90; i++) { const x = R() * 512, y = R() * 288, r = 4 + R() * R() * 90, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${40 + R() * 70},0,0,.35)`); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
  g.strokeStyle = 'rgba(90,0,0,.10)'; for (let i = 0; i < 26; i++) { g.lineWidth = .5 + R() * 2; g.beginPath(); const x = R() * 512, y = R() * 288, a = -.5 + R() * .5; g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 160 * R(), y + Math.sin(a) * 160 * R()); g.stroke(); }
  g.globalCompositeOperation = 'multiply';
  for (let i = 0; i < 26; i++) { const x = R() * 512, y = 40 + R() * 248, r = 5 + R() * R() * 26, q = g.createRadialGradient(x, y, r * .3, x, y, r), v = 60 + R() * 170 | 0; q.addColorStop(0, `rgb(255,${v},255)`); q.addColorStop(1, 'rgb(255,255,255)'); g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; return t;
}

export class BodyCam {
  constructor(renderer, { lite = false } = {}) {
    this.r = renderer; this.lite = lite; this.scale = 1; this.k = .50; this.frame = 0; this.cut = 3; this.prevVP = new THREE.Matrix4();
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.quad = new THREE.Mesh(g); this.quad.frustumCulled = false; this.stage = new THREE.Scene(); this.stage.add(this.quad); this.eye = new THREE.Camera();
    const expo = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
    this.expo = [expo(), expo()]; U.tExpo.value = this.expo[0].texture;
    this.over = document.createElement('canvas'); this.over.width = 512; this.over.height = 96; this.overTex = new THREE.CanvasTexture(this.over); this.overTex.colorSpace = THREE.NoColorSpace; this.stamp = '';
    const d = { STEPS: lite ? 10 : 20 }, t = { TAPS: lite ? 6 : 10 };
    this.m = {
      vol: mat(VOLUME, { ...U, tDepth: u(null), uInv: u(new THREE.Matrix4()), uHaze: u(new THREE.Vector3(.007, .008, .0095)) }, d),
      lens: mat(LENS, { tHDR: u(null), tDepth: u(null), tVol: u(null), uReproj: u(new THREE.Matrix4()), uTan: u(new THREE.Vector2()), uRoll: u(new THREE.Vector2()), uK: u(.5), uAspect: u(1), uShutter: u(.6), uSeed: u(0) }, t),
      meter: mat(METER, { tIn: u(null), tExpo: u(null), uDt: u(0), uKey: u(.235), uCut: u(1), uLim: u(new THREE.Vector2(.04, 15)) }),
      down: mat(DOWN, { tIn: u(null), uPx: u(new THREE.Vector2()) }), up: mat(UP, { tIn: u(null), tAdd: u(null), uPx: u(new THREE.Vector2()), uW: u(.6) }),
      sensor: mat(SENSOR, { tIn: u(null), tBloom: u(null), tWide: u(null), tExpo: u(null), tDirt: u(smudges()), tOver: u(this.overTex), uPx: u(new THREE.Vector2()), uFrame: u(0), uAspect: u(1), uIso: u(1.1), uHurt: u(0), uGlow: u(1), uOverBox: u(new THREE.Vector4()) }),
      resid: mat(RESID, { tIn: u(null), tPrev: u(null) }),
      fh: mat(DCT, { tIn: u(null), tPrev: u(null), uQ: u(.1) }, { HOR: 1, INV: 0, QUANT: 0, ADD: 0 }), fv: mat(DCT, { tIn: u(null), tPrev: u(null), uQ: u(.1) }, { HOR: 0, INV: 0, QUANT: 1, ADD: 0 }),
      iv: mat(DCT, { tIn: u(null), tPrev: u(null), uQ: u(.1) }, { HOR: 0, INV: 1, QUANT: 0, ADD: 0 }), ih: mat(DCT, { tIn: u(null), tPrev: u(null), uQ: u(.1) }, { HOR: 1, INV: 1, QUANT: 0, ADD: 1 }),
      show: mat(SHOW, { tIn: u(null), uRes: u(new THREE.Vector2()), uDead: u(0) }),
    };
  }
  async ready() { for (const m of Object.values(this.m)) { this.quad.material = m; await this.r.compileAsync(this.stage, this.eye); } }
  pass(m, target) { this.quad.material = m; this.r.setRenderTarget(target); this.r.render(this.stage, this.eye); }

  resize(cssW, cssH) {                                 // the recording is 1080p class whatever the screen is
    const a = Math.min(2.3, Math.max(1.25, cssW / cssH)), h = this.lite ? 544 : 1080, w = Math.round(h * a / 16) * 16;
    this.aspect = w / h; this.w = w; this.h = h;
    for (const t of this.targets ?? []) t.dispose();
    const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, ...o }), near = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
    this.lens = rt(w, h, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.vol = rt(w >> 2, h >> 2);
    this.blo = Array.from({ length: 6 }, (_, i) => rt(w >> i + 1, h >> i + 1)); this.blu = Array.from({ length: 5 }, (_, i) => rt(w >> i + 1, h >> i + 1));
    this.raw = rt(w, h, { type: THREE.UnsignedByteType, ...near }); this.c0 = rt(w, h, near); this.c1 = rt(w, h, near); this.dec = [rt(w, h), rt(w, h)];
    this.targets = [this.lens, this.vol, ...this.blo, ...this.blu, this.raw, this.c0, this.c1, ...this.dec]; this.cut = 3; this.setScale(this.scale);
  }
  setScale(s) {
    this.scale = s; this.hdr?.depthTexture.dispose(); this.hdr?.dispose(); const w = Math.round(this.w * s), h = Math.round(this.h * s);
    this.hdr = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: this.lite ? 2 : 4, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
  }
  /** Fit the pinhole camera so the bent image is covered to its corners. */
  fit(cam) {
    const r = Math.hypot(1, this.aspect), t = Math.tan(r * this.k) / r; cam.fov = Math.atan(t) * 114.59156; cam.aspect = this.aspect; cam.updateProjectionMatrix();
    this.m.lens.uniforms.uTan.value.set(t * this.aspect, t); return t;
  }
  label(lines) {                                       // burned into the picture before compression, like the real thing
    const s = lines.join('\n'); if (s === this.stamp) return; this.stamp = s; const g = this.over.getContext('2d'); g.clearRect(0, 0, 512, 96); g.font = '600 25px ui-monospace,"DejaVu Sans Mono",Menlo,Consolas,monospace'; g.textAlign = 'right';
    lines.forEach((l, i) => { g.fillStyle = 'rgba(0,0,0,.55)'; g.fillText(l, 509, 33 + i * 34); g.fillStyle = 'rgba(238,240,236,.93)'; g.fillText(l, 507, 31 + i * 34); }); this.overTex.needsUpdate = true;
  }
  render(scene, cam, dt, { spin = { x: 0, y: 0 }, hurt = 0, dead = 0, motion = 0 } = {}) {
    const { m, r } = this, seed = (this.frame * .61803) % 1; this.fit(cam); cam.updateMatrixWorld(); U.uCam.value.copy(cam.position); U.uSeed.value = seed;
    const vp = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), inv = vp.clone().invert(); if (this.cut) this.prevVP.copy(vp);
    r.setRenderTarget(this.hdr); r.clear(); r.render(scene, cam);
    m.vol.uniforms.tDepth.value = this.hdr.depthTexture; m.vol.uniforms.uInv.value.copy(inv); this.pass(m.vol, this.vol);
    let x = m.lens.uniforms; x.tHDR.value = this.hdr.texture; x.tDepth.value = this.hdr.depthTexture; x.tVol.value = this.vol.texture; x.uReproj.value.multiplyMatrices(this.prevVP, inv); x.uK.value = this.k; x.uAspect.value = this.aspect; x.uSeed.value = seed;
    x.uShutter.value = Math.min(1, .0165 / Math.max(dt, .004)); x.uRoll.value.set(-spin.y * .021 / this.k, -spin.x * .021 / this.k); this.pass(m.lens, this.lens); this.prevVP.copy(vp);
    x = m.meter.uniforms; x.tIn.value = this.lens.texture; x.tExpo.value = this.expo[0].texture; x.uDt.value = dt; x.uCut.value = this.cut ? 1 : 0; this.pass(m.meter, this.expo[1]); this.expo.reverse(); U.tExpo.value = this.expo[0].texture;
    let src = this.lens; this.blo.forEach(t => { m.down.uniforms.tIn.value = src.texture; m.down.uniforms.uPx.value.set(1 / src.width, 1 / src.height); this.pass(m.down, t); src = t; });
    for (let i = 4; i >= 0; i--) { m.up.uniforms.tIn.value = src.texture; m.up.uniforms.tAdd.value = this.blo[i].texture; m.up.uniforms.uPx.value.set(1 / src.width, 1 / src.height); m.up.uniforms.uW.value = i > 2 ? .62 : .72; this.pass(m.up, this.blu[i]); src = this.blu[i]; }
    x = m.sensor.uniforms; x.tIn.value = this.lens.texture; x.tBloom.value = this.blu[0].texture; x.tWide.value = this.blu[4].texture; x.tExpo.value = this.expo[0].texture; x.uPx.value.set(1.15 / this.w, 1.15 / this.h); x.uFrame.value = this.frame; x.uAspect.value = this.aspect; x.uHurt.value = hurt;
    const bw = 400 / this.w * this.h / 720, bh = 75 / 720; x.uOverBox.value.set(1 - bw - .018, 1 - bh - .022, bw, bh); this.pass(m.sensor, this.raw);
    m.resid.uniforms.tIn.value = this.raw.texture; m.resid.uniforms.tPrev.value = this.dec[0].texture; this.pass(m.resid, this.c0);
    this.q = (this.q ?? .03) + ((.022 + Math.min(.05, motion * .02)) - (this.q ?? .03)) * Math.min(1, dt * 7); m.fv.uniforms.uQ.value = this.cut ? .02 : this.q;
    for (const [k, a, b] of [['fh', 'c0', 'c1'], ['fv', 'c1', 'c0'], ['iv', 'c0', 'c1']]) { m[k].uniforms.tIn.value = this[a].texture; this.pass(m[k], this[b]); }
    m.ih.uniforms.tIn.value = this.c1.texture; m.ih.uniforms.tPrev.value = this.dec[0].texture; this.pass(m.ih, this.dec[1]); this.dec.reverse();
    m.show.uniforms.tIn.value = this.dec[0].texture; m.show.uniforms.uRes.value.set(this.w, this.h); m.show.uniforms.uDead.value = dead; this.pass(m.show, null);
    this.frame++; if (this.cut) this.cut--;
  }
}
