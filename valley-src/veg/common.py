# shared helpers for the vegetation bake: mesh arrays out of Blender, least-squares cards, crown ambient visibility
import bpy,os,numpy as np
PH=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../ph')
def openblend(a):
    d=os.path.join(PH,'src',a);f=[x for x in os.listdir(d) if x.endswith('.blend')][0];bpy.ops.wm.open_mainfile(filepath=os.path.abspath(os.path.join(d,f)))
def arrays(m):
    m.calc_loop_triangles()
    V=np.empty(len(m.vertices)*3,np.float32);m.vertices.foreach_get('co',V);V=V.reshape(-1,3)
    L=np.empty(len(m.loops),np.int32);m.loops.foreach_get('vertex_index',L)
    q=[x for x in m.attributes if x.name in('UVMap','UV_map_01') and x.data_type in('FLOAT2','FLOAT_VECTOR')][0]
    k=2 if q.data_type=='FLOAT2' else 3;U=np.empty(len(q.data)*k,np.float32);q.data.foreach_get('vector',U);U=U.reshape(-1,k)[:,:2]
    if q.domain=='POINT':U=U[L]
    T=np.empty(len(m.loop_triangles)*3,np.int32);m.loop_triangles.foreach_get('loops',T);T=T.reshape(-1,3)
    M=np.empty(len(m.loop_triangles),np.int32);m.loop_triangles.foreach_get('material_index',M)
    return V,L,U,T,M,[x.name if x else '' for x in m.materials]
def comps(tv):
    p=np.arange(tv.max()+1)
    def f(x):
        while p[x]!=x:p[x]=p[p[x]];x=p[x]
        return x
    for a,b,c in tv:
        a=f(a);p[f(b)]=a;p[f(c)]=a
    r={}
    for i,t in enumerate(tv):r.setdefault(f(t[0]),[]).append(i)
    return list(r.values())
def dirs(n):
    i=np.arange(n)+.5;z=1-2*i/n;a=np.pi*(1+5**.5)*i;s=np.sqrt(1-z*z);return np.stack([s*np.cos(a),s*np.sin(a),z],1)
def ambient(P,C,A,r,k=.5,nd=48):
    # sky-weighted visibility at P through a cloud of leaf area A at C (gaussian blobs of radius r)
    D=dirs(nd);w=np.clip(D[:,2]*.5+.6,0,None);out=np.zeros(len(P))
    for d,wi in zip(D,w):
        for s in range(0,len(P),400):
            q=C[None]-P[s:s+400,None];t=q@d;pp=(q*q).sum(2)-t*t
            od=(A[None]*np.exp(-pp/(2*r*r))/(2*np.pi*r*r)*(1/(1+np.exp(-t/(r*.4))))).sum(1);out[s:s+400]+=wi*np.exp(-k*od)
    return out/w.sum()
