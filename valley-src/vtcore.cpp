// vtcore: the valley's sunlight baked in C++, built to WebAssembly and embedded in the page (valley-src/build.sh).
// No C library: the page puts its typed arrays into this module's memory (alloc), calls a function and reads the
// result back.
typedef unsigned int u32;
typedef int i32;

extern "C" {
extern unsigned char __heap_base;
static u32 top_;

__attribute__((export_name("alloc"))) u32 alloc(u32 n){
  if(!top_)top_=(u32)(unsigned long)&__heap_base;
  const u32 p=(top_+15u)&~15u,end=p+n,have=(u32)__builtin_wasm_memory_size(0)*65536u;
  if(end>have&&__builtin_wasm_memory_grow(0,(end-have+65535u)/65536u)==(unsigned long)-1)return 0;
  top_=end;return p;}
__attribute__((export_name("reset"))) void reset(){top_=0;}

static inline double mn(double a,double b){return a<b?a:b;}
static inline double mx(double a,double b){return a>b?a:b;}

// ---- the ground's height anywhere on the map: the 1 m valley grid, the 4 m grid round it, the 8 m grid out to the
// rim (the page's terrainH, the same triangles)
struct Grid{const float* H;i32 nv,seg;double x0,cell;};
static Grid GV,GO,GF;
static double HALF_,OHM_,EDGE_;
static inline double gridH(const Grid& g,double x,double z){
  double gx=(x-g.x0)/g.cell,gz=(z-g.x0)/g.cell;const double top=g.seg-1e-4;
  gx=gx<0?0:gx>top?top:gx;gz=gz<0?0:gz>top?top:gz;
  const i32 ix=(i32)gx,iz=(i32)gz,i00=ix+iz*g.nv,i10=i00+1,i01=i00+g.nv,i11=i01+1;const double fx=gx-ix,fz=gz-iz;const float* H=g.H;
  if(fx+fz<1)return H[i00]+(H[i10]-H[i00])*fx+(H[i01]-H[i00])*fz;
  return H[i11]+(H[i01]-H[i11])*(1-fx)+(H[i10]-H[i11])*(1-fz);}
static inline double terrainH(double x,double z){
  if(x>=-HALF_&&x<=HALF_&&z>=-HALF_&&z<=HALF_)return gridH(GV,x,z);
  if(x>=-OHM_&&x<=OHM_&&z>=-OHM_&&z<=OHM_)return gridH(GO,x,z);
  return gridH(GF,x,z);}
static inline double cellAt(double x,double z){const double m=mx(x<0?-x:x,z<0?-z:z);return m<=HALF_?GV.cell:m<=OHM_?GO.cell:GF.cell;}

__attribute__((export_name("grids"))) void grids(const float* HT,i32 NV,double HALF,double CELL,const float* OHT,i32 ONV,double OHM,double OCELL,
    const float* FHT,i32 FNV,double FX0,double FCELL){
  GV={HT,NV,NV-1,-HALF,CELL};GO={OHT,ONV,ONV-1,-OHM,OCELL};GF={FHT,FNV,FNV-1,FX0,FCELL};HALF_=HALF;OHM_=OHM;EDGE_=-FX0;}

// ---- sunlight on the ground: for every vertex of one grid (x0, cell, nv; out: 0 in shadow .. 1 in full sun), the
// ground's horizon toward the sun against the sun's disc. Along lines that run toward the sun, one cell apart, the
// ground is sampled from the map's rim inward and kept as an upper convex hull; a point's horizon is the hull's tangent
// from it (a binary search: each sample goes onto the hull and comes off once, so a line costs about as much as its
// samples). Ground nearer than a few cells is left out: the slope's own shading (N.L) has that. sx,sz: toward the sun,
// level and of unit length; tn: the tangent of its elevation; rad: the disc's half-width (radians), widened to a
// cell's worth seen from the occluder, so the edge stays smooth between vertices. W: scratch, 4 x 32768 doubles
__attribute__((export_name("sunvis"))) i32 sunvis(float* out,i32 nv,double x0,double cell,double sx,double sz,double tn,double rad,float* L,double* W){
  const double c=cell,ext=(nv-1)*c,X1=x0+ext,D0=2.5*c,E=EDGE_,k2=1+tn*tn;
  double* HU=W;double* HH=W+32768;double* QU=W+65536;double* QH=W+98304;
  double umin=1e30,umax=-1e30,vmin=1e30,vmax=-1e30;
  for(i32 q=0;q<4;q++){const double x=(q&1)?X1:x0,z=(q&2)?X1:x0,u=x*sx+z*sz,v=-x*sz+z*sx;umin=mn(umin,u);umax=mx(umax,u);vmin=mn(vmin,v);vmax=mx(vmax,v);}
  const i32 nl=(i32)((vmax-vmin)/c)+2,ns=(i32)((umax-umin)/c)+2;
  for(i32 j=0;j<nl;j++){const double v=vmin+j*c;float* Lj=L+(long)j*ns;
    for(i32 k=0;k<ns;k++)Lj[k]=-1;
    // the stretch of this line inside the map's square (|x|,|z| <= E): x = u sx - v sz, z = u sz + v sx
    double ua=-1e30,ub=1e30;
    const double ax[2]={sx,sz},bx[2]={-v*sz,v*sx};
    for(i32 a=0;a<2;a++){if(ax[a]>1e-9||ax[a]<-1e-9){double t0=(-E-bx[a])/ax[a],t1=(E-bx[a])/ax[a];if(t0>t1){const double t=t0;t0=t1;t1=t;}ua=mx(ua,t0);ub=mn(ub,t1);}
      else if(bx[a]<-E||bx[a]>E){ua=1;ub=0;}}
    if(ua>ub)continue;
    i32 n=0,qh=0,qt=0;
    // a sample joins the hull once the line has moved D0 past it
    auto take=[&](double u){while(qh<qt&&QU[qh]>=u+D0){const double hu=QU[qh],hh=QH[qh];qh++;
        while(n>=2&&(HH[n-1]-hh)/(HU[n-1]-hu)<=(HH[n-2]-hh)/(HU[n-2]-hu))n--;HU[n]=hu;HH[n]=hh;n++;}};
    auto queue=[&](double u,double h){if(qt>=32768){i32 m=0;for(i32 q=qh;q<qt;q++){QU[m]=QU[q];QH[m]=QH[q];m++;}qh=0;qt=m;}QU[qt]=u;QH[qt]=h;qt++;};
    double u=ub;
    // from the rim to the grid's own stretch, a step of the coarsest grid there; then the grid's samples, one cell apart
    while(u>umax+1e-9){const double x=u*sx-v*sz,z=u*sz+v*sx;take(u);queue(u,terrainH(x,z));u-=mx(c,cellAt(x,z));}
    for(i32 k=0;k<ns;k++){const double uk=umax-k*c;if(uk>ub)continue;if(uk<ua)break;
      const double x=uk*sx-v*sz,z=uk*sz+v*sx,h=terrainH(x,z),hp=h+0.25;take(uk);
      double vis=1;
      if(n>=1){i32 lo=0,hi=n-1;   // the tangent: the nearest hull point whose farther neighbour is not above the line to it
        while(lo<hi){const i32 m=(lo+hi+1)>>1;if((HH[m]-hp)/(HU[m]-uk)>=(HH[m-1]-hp)/(HU[m-1]-uk))lo=m;else hi=m-1;}
        const double d=HU[lo]-uk,sh=(HH[lo]-hp)/d,r=mx(rad,0.5*c/d),t=mn(1,mx(0,0.5+0.5*(tn-sh)/k2/r));vis=t*t*(3-2*t);}
      Lj[k]=(float)vis;queue(uk,h);}
  }
  // back onto the grid's vertices, bilinear between the four nearest line samples
  for(i32 iz=0;iz<nv;iz++)for(i32 ix=0;ix<nv;ix++){const double x=x0+ix*c,z=x0+iz*c,u=x*sx+z*sz,v=-x*sz+z*sx;
    double fj=(v-vmin)/c,fk=(umax-u)/c;i32 j=(i32)fj,k=(i32)fk;if(j>nl-2)j=nl-2;if(k>ns-2)k=ns-2;if(j<0)j=0;if(k<0)k=0;fj-=j;fk-=k;
    const float* A=L+(long)j*ns+k;const float* B=A+ns;
    const double w[4]={(1-fj)*(1-fk),(1-fj)*fk,fj*(1-fk),fj*fk},s4[4]={A[0],A[1],B[0],B[1]};double sw=0,sv=0;
    for(i32 q=0;q<4;q++)if(s4[q]>=0){sw+=w[q];sv+=w[q]*s4[q];}
    out[ix+iz*nv]=(float)(sw>1e-6?sv/sw:1);}
  return nl*ns;}
}
