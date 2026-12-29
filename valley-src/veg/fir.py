# conifers: every twig of the scanned tree becomes one card in its fitted plane (its photo from the scan's own atlas);
# trunk and branches are re-lofted as tubes through the scan's own
import sys,pickle;sys.path.insert(0,'.')
from common import *
REG=[(.303,.646,.223,.604),(.631,.959,.168,.553),(.648,.939,.629,.963),(.186,.432,.686,.957)]
TILE=[(0,0),(1,0),(0,1),(1,1)]
def cards(V,L,U,T,M,mt,keep,grow,rng,fold,copies=()):
    k=[i for i,x in enumerate(mt) if 'twig' in x][0];s=M==k;tl=T[s];tv=L[tl];out=[]
    for c in comps(tv):
        if len(c)<4:continue
        uv=U[tl[c]].reshape(-1,2);p=V[tv[c]].reshape(-1,3);cu=uv.mean(0);r=[i for i,(a,b,d,e) in enumerate(REG) if a<=cu[0]<=b and d<=cu[1]<=e]
        if not r:continue
        a,b,d,e=REG[r[0]];S_=(uv[:,0]-(a+b)/2)/((b-a)/2);t=(uv[:,1]-d)/(e-d)
        B=np.stack([np.ones_like(S_),S_,t,t*t,np.abs(S_)],1);R=np.diag([0,0,0,.6,.35])*len(S_)**.5
        X=np.linalg.lstsq(np.vstack([B,R]),np.vstack([p,np.zeros((5,3))]),rcond=None)[0]
        ev=lambda s_,t_:np.array([1,s_,t_,t_*t_,abs(s_)])@X
        out.append((r[0],np.array([[ev(s_,t_) for s_ in(-1,0,1)] for t_ in(0,1)])))
    if keep<1:out=[out[j] for j in rng.permutation(len(out))[:int(len(out)*keep)]]
    base=list(out)
    for ang,dz,sc,kp in copies:
        ca,sa=np.cos(ang),np.sin(ang);RM=np.array([[ca,-sa,0],[sa,ca,0],[0,0,1.]])
        for j in rng.permutation(len(base))[:int(len(base)*kp)]:
            r,Q=base[j];q=Q@RM.T;q=q*np.array([sc,sc,1])+np.array([0,0,dz]);out.append((r,q))
    P=[];N=[];UV=[];I=[];C=[];AR=[]
    for r,Q in out:
        o=Q[0,1].copy();Q=o+(Q-o)*grow;tx,ty=TILE[r];b=len(P);cols=(0,1,2) if fold else(0,2)
        n=np.cross(Q[0,2]-Q[0,0],Q[1,1]-Q[0,1]);n/=np.linalg.norm(n)+1e-9;AR.append(np.linalg.norm(np.cross(Q[0,2]-Q[0,0],Q[1,1]-Q[0,1])));C.append(Q.mean((0,1)))
        for i in(0,1):
            for j in cols:P.append(Q[i,j]);N.append(n);UV.append(((tx+j/2)/2,(ty+i)/2))
        w=len(cols)
        for j in range(w-1):I+=[b+j,b+j+1,b+w+j+1,b+j,b+w+j+1,b+w+j]
    return np.array(P),np.array(N),np.array(UV),np.array(I),np.array(C),np.array(AR)*.45
def tube(p,seg,side,tile):
    q=p-p.mean(0);d=np.linalg.svd(q,full_matrices=False)[2][0];h=q@d;e=np.linspace(h.min(),h.max(),seg+1);wd=(e[1]-e[0])*.5;R=[]
    for x in e:
        s=np.abs(h-x)<=wd*1.01
        if s.sum()<3:s=np.argsort(np.abs(h-x))[:4]
        g=p[s];c=g.mean(0);c=c+d*(x-(c-p.mean(0))@d);v=g-c;v=v-np.outer(v@d,d);R.append([c,np.sqrt((v*v).sum(1)).mean()])
    if side<6:
        if np.hypot(*R[0][0][:2])>np.hypot(*R[-1][0][:2]):R=R[::-1]
        l=e[-1]-e[0];r0=.007+.0085*l
        for k,q in enumerate(R):q[1]=r0*(1-.8*k/seg)
    else:
        if R[0][0][2]>R[-1][0][2]:R=R[::-1]
        for k in range(1,-1,-1):R[k][1]=min(R[k][1],R[k+1][1]*(1.5 if k==0 else 1.12))
        R[-1][1]*=.3
    P=[];N=[];UV=[];I=[];l=0
    for k,(c,r) in enumerate(R):
        a=R[min(k+1,seg)][0]-R[max(k-1,0)][0];a=a/np.linalg.norm(a);u=np.cross(a,[0,0,1.]) if abs(a[2])<.9 else np.cross(a,[1.,0,0]);u/=np.linalg.norm(u);w=np.cross(a,u)
        if k:l+=np.linalg.norm(c-R[k-1][0])
        for j in range(side+1):
            t=2*np.pi*j/side;n=u*np.cos(t)+w*np.sin(t);P.append(c+n*r);N.append(n);UV.append((j/side*max(1,round(2*np.pi*R[0][1]/tile)),l/tile))
    for k in range(seg):
        for j in range(side):b=k*(side+1)+j;I+=[b,b+1,b+side+2,b,b+side+2,b+side+1]
    return np.array(P),np.array(N),np.array(UV),np.array(I)
def join(L):
    P=[];N=[];U=[];I=[];b=0
    for p,n,u,i in L:P.append(p);N.append(n);U.append(u);I.append(np.array(i)+b);b+=len(p)
    return np.concatenate(P),np.concatenate(N),np.concatenate(U),np.concatenate(I)
def tubes(V,L,U,T,M,mt,nm,top,rng,trunk):
    k=[i for i,x in enumerate(mt) if x.endswith(nm)][0];s=M==k;tv=L[T[s]];key=np.round(V*2000).astype(np.int64);inv=np.unique(key,axis=0,return_inverse=True)[1].reshape(-1)
    R=[]
    for c in comps(inv[tv]):p=V[np.unique(tv[c])];R.append((np.linalg.norm(p.max(0)-p.min(0)),p))
    R.sort(key=lambda x:-x[0]);out=[]
    for i,(l,p) in enumerate(R[:top]):out.append(tube(p,9,8,1.) if trunk and i==0 else tube(p,3 if l>1.2 else 2,3,1.))
    return out
def finish(name,c,w,z0):
    P,N,UV,I,C,A=c;amb=ambient(P,C,A,.35,.6);amb=amb/np.percentile(amb,97)
    out=P-np.array([0,0,1.])*(P[:,2:3]*.75+z0);out/=np.linalg.norm(out,axis=1,keepdims=True)+1e-9;s=np.sign((N*(out+np.array([0,0,.8]))).sum(1,keepdims=True));s[s==0]=1
    n=out*.55+np.array([0,0,.4])+N*s*.35;n/=np.linalg.norm(n,axis=1,keepdims=True)
    wa=ambient(w[0],C,A,.35,.6);wa=np.clip(wa/np.percentile(amb,97),.12,1)
    print(name,'cards tris',len(I)//3,'wood tris',len(w[3])//3,'ao',np.percentile(amb,[1,25,50,75]).round(2),'top',P[:,2].max().round(2),'low',P[:,2].min().round(2),'rad',np.hypot(P[:,0],P[:,1]).max().round(2))
    return dict(cards=(P,n,UV,I,np.clip(amb,.06,1)),wood=(w[0],w[1],w[2],w[3],wa))
if __name__=='__main__':
    rng=np.random.default_rng(5);OUT={}
    openblend('fir_sapling_medium')
    for v,n in {'fa':'fir_sapling_medium_a_LOD2','fb':'fir_sapling_medium_b_LOD2'}.items():
        A=arrays(bpy.data.objects[n].data);OUT[v]=finish(v,cards(*A,1,1.1,rng,False,[(2.2,.18,.92,1),(4.3,-.2,1.02,1),(1.1,-.35,.8,1),(3.3,.12,.72,1),(5.4,-.08,.86,1)]),join(tubes(*A,'_branches',80,rng,True)+tubes(*A,'dead',14,rng,False)),1.)
    openblend('fir_tree_01')
    for v,(n,tr) in {'fc':('fir_tree_01_a_LOD2','trunk_a'),'fd':('fir_tree_01_b_LOD2','trunk_b')}.items():
        A=arrays(bpy.data.objects[n].data);OUT[v]=finish(v,cards(*A,.7 if v=='fc' else 1,1.25,rng,False,[] if v=='fc' else [(2.4,.25,.95,.5)]),join(tubes(*A,tr,1,rng,True)+tubes(*A,'_bark',90,rng,False)+tubes(*A,'dead_branches',26,rng,False)),4.)
    pickle.dump(OUT,open('fir.pkl','wb'))
