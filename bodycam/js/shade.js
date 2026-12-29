// The one lit material of the game. Static surfaces read path-traced light baked by Cycles, moving things read a probe grid;
// sun, flashlight and muzzle flashes are real time on top of it.
import * as THREE from '../vendor/three.min.js';

export const OCC = 16;                       // body spheres that darken their surroundings
const v3 = () => ({ value: new THREE.Vector3() }), m4 = () => ({ value: new THREE.Matrix4() }), tx = () => ({ value: null });

export const U = {                           // uniforms shared by every material
  uCam: v3(), tExpo: tx(), uSeed: { value: 0 },
  uSunDir: v3(), uSunCol: v3(), tSun: tx(), uSunMat: m4(), tSunDyn: tx(), uSunDynMat: m4(),
  uSpotPos: v3(), uSpotDir: v3(), uSpotCol: v3(), tSpot: tx(), uSpotMat: m4(), uBouncePos: v3(), uBounceCol: v3(),
  uFlash: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uFlashCol: v3(),
  uOcc: { value: Array.from({ length: OCC }, () => new THREE.Vector4()) },
  uLmRange: { value: new THREE.Vector2(14, 8) }, uGradScale: { value: 2 },
};

// antialiasing averages samples: compressed first, one glaring sample cannot drown the others; the lens pass undoes it
export const FIT = 'vec3 fit(vec3 c){ c=min(c,vec3(48)); return c/(1.+max(c.r,max(c.g,c.b))); }';
export const SHADOWS = /* glsl */`
precision highp sampler2DShadow;
uniform sampler2DShadow tSun, tSunDyn, tSpot;
uniform mat4 uSunMat, uSunDynMat, uSpotMat;
uniform vec3 uSpotPos, uSpotDir, uSpotCol;
uniform float uSeed;                                          // moves every frame, so sampling noise flickers like the sensor's
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
float pcf(sampler2DShadow t, vec3 q, vec2 r, vec2 g, float a, int n){       // rotated taps, their grain disappears in the sensor noise; g: how the surface recedes across the map
  if(any(lessThan(q,vec3(0)))||any(greaterThan(q,vec3(1)))) return 1.;
  float s=0.; for(int i=0;i<n;i++){ float f=a+float(i)*2.39996; vec2 o=vec2(cos(f),sin(f))*r*sqrt((float(i)+.5)/float(n)); s+=texture(t,vec3(q.xy+o,q.z+dot(o,g))); } return s/float(n); }
vec2 tilt(vec3 N){ mat3 m=transpose(mat3(uSunMat)); return vec2(dot(m[0],N)/dot(m[0],m[0]),dot(m[1],N)/dot(m[1],m[1]))*length(m[2])/max(-dot(m[2],N)/length(m[2]),.12); }
float sunAt(vec3 p, vec2 g, float a){                         // the sun is half a degree wide: edges soften with the distance to the window it came through
  if(p.y>2.44) return 0.;                                     // above the window heads the filter would only pick up light from over the roof
  vec3 q=(uSunMat*vec4(p,1)).xyz; vec2 r=clamp(min(-p.z*.0055,p.x*.0104),.004,.05)*vec2(.0294,.0625); float s=pcf(tSun,q,r,g,a,6); if(s>.004&&s<.996) s=max(0.,pcf(tSun,q,r,g,a,24)*1.2-.2);      // the fine filter only inside an edge; its faint tail would leak through thin panels
  q=(uSunDynMat*vec4(p,1)).xyz; r=vec2(.0016); float d=pcf(tSunDyn,q,r,vec2(0),a,5); if(d>.01&&d<.99) d=pcf(tSunDyn,q,r,vec2(0),a,20); return s*d; }
float cone(vec3 l){                                           // reflector flashlight: hot spot, spill, faint rings
  float c=acos(clamp(dot(l,uSpotDir),-1.,1.)); float hot=exp(-c*c*95.), spill=.13*smoothstep(.60,.42,c);
  return (hot+spill)*(1.+.06*sin(c*70.)*smoothstep(.02,.1,c)); }
float spotAt(vec3 p, float a){ vec4 q=uSpotMat*vec4(p,1); return q.w<=0.?0.:pcf(tSpot,q.xyz/q.w,vec2(.0022),vec2(0),a,5); }
`;

const VERT = /* glsl */`
#include <common>
#include <skinning_pars_vertex>
in vec2 uv1; in vec4 aCol;
uniform vec2 uGrip; uniform sampler2D tExpo; uniform highp sampler2D tTable;
out vec3 vW; centroid out vec3 vN; out vec2 vUv; centroid out vec2 vUv1; centroid out vec4 vC; flat out float vExpo;   // centroid: slivers must not extrapolate light
#ifdef TABLE
  flat out vec4 vM0, vM1, vM2;           // layer, repeats per metre, relief, roughness | tint, metal | layer below, flaking, wetting
#endif
void main(){
  vec3 transformed=position, objectNormal=normal;
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <skinning_vertex>
  #ifdef USE_INSTANCING
    mat4 M=modelMatrix*instanceMatrix;
  #else
    mat4 M=modelMatrix;
  #endif
  vec4 w=M*vec4(transformed,1.); vW=w.xyz;
  #ifdef WORLD
    vN=normal;                         // static geometry is only offset and scaled, its normals are already in world space
  #else
    vN=mat3(M)*objectNormal;
  #endif
  #ifdef WORLD
    vUv=uv*UVK;
  #else
    vUv=uv;
  #endif
  #ifdef TABLE
    int id=int(aCol.a*255.+.5); vM0=texelFetch(tTable,ivec2(0,id),0); vM1=texelFetch(tTable,ivec2(1,id),0); vM2=texelFetch(tTable,ivec2(2,id),0);
  #endif
  vUv1=uv1; vC=aCol;
  #ifdef SH
    vC.r+=aCol.g*(position.x>0.?uGrip.y:uGrip.x);          // a hand round the pistol is darker inside than an open one
  #endif
  vExpo=texelFetch(tExpo,ivec2(0),0).r;
  gl_Position=projectionMatrix*viewMatrix*w;
}`;

const FRAG = /* glsl */`
#include <common>
in vec3 vW; centroid in vec3 vN; in vec2 vUv; centroid in vec2 vUv1; centroid in vec4 vC; flat in float vExpo;
layout(location=0) out highp vec4 oCol;
${FIT}
uniform sampler2D tLM, tLG, tMask, tNoise;
#ifdef TABLE
  flat in vec4 vM0, vM1, vM2; uniform mediump sampler2DArray tA, tB;
#else
  uniform sampler2D tA, tB;
#endif
uniform samplerCube tEnv; uniform vec4 uEnvPos; uniform vec3 uEnvMin, uEnvMax;
uniform vec3 uCam, uTint, uSunDir, uSunCol, uBouncePos, uBounceCol, uFlashCol, uSH[9];
uniform vec4 uFlash[2], uOcc[${OCC}]; uniform int uOccN;
uniform vec2 uLmRange; uniform float uGradScale, uNorm, uMetal, uRough, uSpecK, uFade;
${SHADOWS}
mat3 basis(vec3 N, vec3 p, vec2 uv){
  vec3 a=dFdx(p), b=dFdy(p); vec2 c=dFdx(uv), d=dFdy(uv); vec3 bp=cross(b,N), ap=cross(N,a);
  vec3 T=bp*c.x+ap*d.x, B=bp*c.y+ap*d.y; return mat3(T,B,N*sqrt(max(max(dot(T,T),dot(B,B)),1e-20))); }
float lum(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }
vec3 sh(vec3 n){ return max(vec3(0), uSH[0]+uSH[1]*n.y+uSH[2]*n.z+uSH[3]*n.x+uSH[4]*n.x*n.y+uSH[5]*n.y*n.z+uSH[6]*(3.*n.z*n.z-1.)+uSH[7]*n.x*n.z+uSH[8]*(n.x*n.x-n.y*n.y)); }
vec3 diff, spec; vec3 F0; float a2, kg, NoV; vec3 gN, gV;
void light(vec3 L, vec3 c){                                   // Lambert + GGX; c is radiance over pi
  float nl=dot(gN,L); if(nl<=0.) return; vec3 H=normalize(L+gV); float nh=max(dot(gN,H),0.), vh=max(dot(gV,H),0.);
  float d=nh*nh*(a2-1.)+1., D=a2/(d*d), G=.25/((nl*(1.-kg)+kg)*(NoV*(1.-kg)+kg));
  diff+=c*nl; spec+=c*nl*D*G*(F0+(1.-F0)*pow(1.-vh,5.)); }
void main(){
  vec3 Ng=normalize(gl_FrontFacing?vN:-vN); gV=normalize(uCam-vW); float ao=1.;
  #ifdef TABLE
    vec3 q=vec3(vUv*vM0.y,vM0.x); vec4 A=texture(tA,q); vec3 B=texture(tB,q).xyz, alb=A.rgb*vM1.rgb; float rough=B.z*vM0.w, metal=vM1.a; vec2 nx=(B.xy*2.-1.)*vM0.z;
    vec3 n1=texture(tNoise,vUv*.73).rgb, n2=texture(tNoise,vUv*.083+.37).rgb; float det=n1.g*.62+n2.g*.38, flr=step(.5,Ng.y);
    alb*=.80+.40*n2.r;
    #ifdef LM                                                 // baked wear: grime, water, paint loss at one texel every 2 cm, sharpened by noise
      vec3 M=texture(tMask,vUv1).rgb; float pl=M.b*vM2.y+(det-.5)*.62, loss=smoothstep(.47,.495,pl), rim=smoothstep(.40,.47,pl)*(1.-loss);
      vec3 qu=vec3(vUv*.5,vM2.x); alb=mix(alb*(1.-rim*.22),texture(tA,qu).rgb*vec3(.86,.83,.78),loss); vec3 Bu=texture(tB,qu).xyz; nx=mix(nx,Bu.xy*2.-1.,loss); rough=mix(rough,Bu.z,loss);
      float dirt=clamp(M.r*(.35+1.3*det),0.,1.); alb=mix(alb,mix(alb*vec3(.40,.34,.25),vec3(.235,.21,.175),flr),dirt*mix(.62,.72,flr)); rough=mix(rough,.95,dirt*.75);
      float damp=smoothstep(.22,.62,M.g+(n1.r-.5)*.5)*vM2.z, pool=smoothstep(.70,.78,M.g+(n1.r-.5)*.22+(n2.b-.5)*.2)*flr*vM2.z; alb*=mix(vec3(1),vec3(.56,.52,.46),damp); rough=mix(rough,rough*.55,damp); rough=mix(rough,.045,pool); nx*=1.-pool*.96; alb*=1.-pool*.25;
    #else                                                     // dust settles on whatever faces up
      float dust=smoothstep(.55,.95,Ng.y)*(.20+.46*smoothstep(.25,.75,n2.g*.65+n1.g*.35)); alb=mix(alb,vec3(.25,.225,.19),dust); rough=mix(rough,.96,dust); metal*=1.-dust; nx*=1.-dust*.5;
    #endif
    rough=clamp(rough,.045,1.);
  #else
    vec4 A=texture(tA,vUv);
    #ifdef CUTOUT
      if(A.a<.5) discard;
    #endif
    vec3 B=texture(tB,vUv).xyz, alb=A.rgb*uTint; float rough=clamp(B.z*uRough,.06,1.), metal=uMetal; vec2 nx=(B.xy*2.-1.)*uNorm;
    CODE
  #endif
  gN=normalize(basis(Ng,vW,vUv)*vec3(nx,sqrt(max(.05,1.-dot(nx,nx)))));
  NoV=max(dot(gN,gV),.02);
  float jit=fract(ign(gl_FragCoord.xy)+uSeed)*6.2832;
  vec3 E;
  #if defined(LM)
    vec3 g=(texture(tLG,vUv1).rgb*2.-1.)*uGradScale;
    E=exp2(texture(tLM,vUv1).rgb*uLmRange.x-uLmRange.y)*max(.12,1.+dot(g,gN-Ng*dot(gN,Ng)));
  #elif defined(VX)
    E=exp2(vC.rgb*14.-10.)*(.7+.3*dot(gN,Ng));
  #else
    E=sh(gN); ao*=(1.-vC.r)*(gl_FrontFacing?1.:.45);          // creases, and the inside of a sleeve or a hood
  #endif
  for(int i=0;i<uOccN;i++){ vec3 d=uOcc[i].xyz-vW; float l=dot(d,d); ao*=1.-clamp(dot(Ng,d)*inversesqrt(l)*uOcc[i].w*uOcc[i].w/l,0.,.85); }
  F0=mix(vec3(.04*uSpecK),alb,metal); a2=rough*rough; kg=a2*.5; a2*=a2; diff=E*ao; spec=vec3(0);
  float bend=length(fwidth(Ng)), fine=1.-smoothstep(.5,1.5,bend), graze=1.;      // chamfers thinner than a pixel would glint as dashes
  #ifdef TABLE
    graze-=smoothstep(.1,.5,bend);                              // and so would the last pixel of a rail or cable at a grazing angle
  #endif
  float sv=dot(Ng,uSunDir); if(sv>0.) light(uSunDir,uSunCol*sunAt(vW+Ng*.012,tilt(Ng),jit)*min(sv*8.,1.)*fine);
  vec3 l=uSpotPos-vW; float d2=dot(l,l); l*=inversesqrt(d2);
  if(uSpotCol.x>0.){ float c=cone(-l); if(c>.001) light(l,uSpotCol*c/(d2+.05)*spotAt(vW+Ng*.02,jit));
    vec3 b=uBouncePos-vW; float e=dot(b,b); diff+=uBounceCol*(.35+.65*max(0.,dot(gN,b)*inversesqrt(e)))/(e+.35)*ao; }
  for(int i=0;i<2;i++) if(uFlash[i].w>0.){ vec3 f=uFlash[i].xyz-vW; float e=dot(f,f); light(f*inversesqrt(e),uFlashCol*uFlash[i].w/(e+.45)); diff+=uFlashCol*uFlash[i].w*.05/(e+4.); }
  vec3 R=reflect(-gV,gN), t=(mix(uEnvMin,uEnvMax,step(0.,R))-vW)/R; float k=min(t.x,min(t.y,t.z));
  vec3 Q=textureLod(tEnv,mix(R,vW+R*max(k,0.)-uEnvPos.xyz,step(.001,uEnvMax.x-uEnvMin.x)),sqrt(rough)*6.2).rgb;
  Q*=clamp(lum(diff)/max(uEnvPos.w,1e-4),.05,1.6)*.7+.3*ao;     // reflections fade where the baked light says it is dark
  vec4 r=rough*vec4(-1,-.0275,-.572,.022)+vec4(1,.0425,1.04,-.04); float a4=min(r.x*r.x,exp2(-9.28*NoV))*r.x+r.y;
  spec+=Q*(F0*(-1.04*a4+r.z)+(1.04*a4+r.w)*min(1.,uSpecK)*graze);
  vec3 c=alb*(1.-metal)*diff+spec;
  #ifdef DECAL
    oCol=vec4(fit(c*vExpo),A.a);
  #else
    oCol=vec4(fit(c*vExpo),uFade);
  #endif
}`;

const white = (() => { const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.needsUpdate = true; return t; })();
const flat = (() => { const t = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1); t.needsUpdate = true; return t; })();

/** kind: LM (lightmap), VX (light baked per vertex) or SH (probe grid). `table` picks the surface per vertex from texture arrays.
 *  `fade` is 1 for the world and 0 for things carried with the camera; `code` may edit alb, rough, metal, nx before lighting. */
export function lit(kind, { a = white, b = flat, table = null, noise = null, tint = [1, 1, 1], norm = 1, metal = 0, rough = 1, spec = 1, lm = null, lg = null, mask = null, code = '', fade = 1, cutout = false, decal = false, uvk = 0, side = THREE.FrontSide, extra = {} } = {}) {
  const defines = { [kind]: '' };
  if (uvk) { defines.WORLD = ''; defines.UVK = uvk; } if (table) defines.TABLE = ''; if (cutout) defines.CUTOUT = ''; if (decal) defines.DECAL = '';
  const m = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG.replace('CODE', code), defines, side,
    uniforms: {
      ...U, tA: { value: a }, tB: { value: b }, tTable: { value: table }, tNoise: { value: noise }, tLM: { value: lm }, tLG: { value: lg }, tMask: { value: mask },
      tEnv: tx(), uEnvPos: { value: new THREE.Vector4(0, 0, 0, 1) }, uEnvMin: v3(), uEnvMax: v3(),
      uTint: { value: new THREE.Vector3(...tint) }, uNorm: { value: norm }, uMetal: { value: metal }, uRough: { value: rough }, uSpecK: { value: spec },
      uFade: { value: fade }, uOccN: { value: 0 }, uSH: { value: Array.from({ length: 9 }, () => new THREE.Vector3()) }, uGrip: { value: new THREE.Vector2() }, ...extra,
    },
  });
  if (decal) Object.assign(m, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  return m;
}

/** Point a lit material at the reflection probe it should use. */
export function setProbe(m, p) {
  m.uniforms.tEnv.value = p.tex; m.uniforms.uEnvPos.value.set(...p.pos, p.avg); m.uniforms.uEnvMin.value.set(...p.min); m.uniforms.uEnvMax.value.set(...p.max);
}
