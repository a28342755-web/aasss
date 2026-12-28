# broadleaf: the scanned tree's leaves are grouped into clumps; four clumps are rendered into atlas tiles (leaves under a
# soft sky and a low sun, so each leaf keeps its own tone; and once more without the leaves, for winter), every clump
# becomes two crossed cards; trunk and limbs are re-lofted along the scan's own skeleton
import sys,pickle,time;sys.path.insert(0,'.')
from common import *
from fir import tube,join
import scipy.sparse as sp
from scipy.sparse.csgraph import dijkstra,connected_components
from scipy.cluster.vq import kmeans2
from PIL import Image
rng=np.random.default_rng(11);S=512;K=int(os.environ.get('K',150))
openblend('tree_small_02');V,L,U,T,M,mt=arrays(bpy.data.objects['tree_small_02_LOD1'].data);tv=L[T];tu=U[T]
IL=[i for i,x in enumerate(mt) if 'leaves' in x][0];IB=[i for i,x in enumerate(mt) if 'branches' in x][0];IT=[i for i,x in enumerate(mt) if 'trunk' in x][0]
cen=V[tv].mean(1);area=np.linalg.norm(np.cross(V[tv[:,1]]-V[tv[:,0]],V[tv[:,2]]-V[tv[:,0]]),axis=1)/2
# weld, connected parts (leaf pieces)
def parts(sel):
    t=tv[sel];key=np.round(V*4000).astype(np.int64);inv=np.unique(key,axis=0,return_inverse=True)[1].reshape(-1);w=inv[t];n=w.max()+1
    g=sp.coo_matrix((np.ones(len(w)*2),(np.r_[w[:,0],w[:,1]],np.r_[w[:,1],w[:,2]])),(n,n));_,lab=connected_components(g,False);return np.unique(lab[w[:,0]],return_inverse=True)[1].reshape(-1)
leaf=np.flatnonzero(M==IL);br=np.flatnonzero(M==IB)
print('leaf tris',len(leaf),'area',area[leaf].sum().round(2),'m2');s=rng.choice(leaf,min(len(leaf),24000),replace=False)
km,_=kmeans2(cen[s].astype(np.float64),K,minit='++',seed=3,iter=25);from scipy.spatial import cKDTree
kt=cKDTree(km);lab=kt.query(cen[leaf])[1]
CL=[]
for k in range(K):
    i=leaf[lab==k]
    if len(i)<60:continue
    p=cen[i];w=area[i];c=(p*w[:,None]).sum(0)/w.sum();q=(p-c)*np.sqrt(w/w.sum())[:,None];_,sv,vt=np.linalg.svd(q,full_matrices=False);CL.append((c,sv,vt,w.sum(),k))
R=np.array([2.0*np.sqrt((c[1][0]**2+c[1][1]**2)/2) for c in CL]);print('clumps',len(CL),'radius',np.percentile(R,[5,50,95]).round(2),'flatness',np.mean([c[1][2]/c[1][0] for c in CL]).round(2))
# ---- tiles
def tex_mat(n,img,alpha):
    m=bpy.data.materials.new(n);m.use_nodes=True;t=m.node_tree;t.nodes.clear();o=t.nodes.new('ShaderNodeOutputMaterial');i=t.nodes.new('ShaderNodeTexImage');i.image=bpy.data.images.load(os.path.abspath(img))
    d=t.nodes.new('ShaderNodeBsdfDiffuse');tr=t.nodes.new('ShaderNodeBsdfTranslucent');a=t.nodes.new('ShaderNodeMixShader');a.inputs[0].default_value=.25;t.links.new(i.outputs[0],d.inputs[0]);t.links.new(i.outputs[0],tr.inputs[0]);t.links.new(d.outputs[0],a.inputs[1]);t.links.new((tr if alpha else d).outputs[0],a.inputs[2]);z=a
    if alpha:
        ai=t.nodes.new('ShaderNodeTexImage');ai.image=bpy.data.images.load(os.path.abspath(alpha));ai.image.colorspace_settings.name='Non-Color';x=t.nodes.new('ShaderNodeBsdfTransparent');z=t.nodes.new('ShaderNodeMixShader');t.links.new(ai.outputs[0],z.inputs[0]);t.links.new(x.outputs[0],z.inputs[1]);t.links.new(a.outputs[0],z.inputs[2])
    t.links.new(z.outputs[0],o.inputs[0]);return m
ML=tex_mat('L',PH+'/maps/tree_small_02_leaves_diff_2k.png',PH+'/maps/tree_small_02_leaves_alpha_2k.png');MB=tex_mat('B',PH+'/src/tree_small_02/textures/tree_small_02_branch_diff_1k.png',None)
sc=bpy.data.scenes.new('b');bpy.context.window.scene=sc if bpy.context.window else sc
sc.render.engine='CYCLES';sc.cycles.samples=48;sc.cycles.use_denoising=False;sc.cycles.transparent_max_bounces=24;sc.render.film_transparent=True;sc.render.resolution_x=sc.render.resolution_y=S;sc.view_settings.view_transform='Standard';sc.render.image_settings.color_mode='RGBA';sc.render.filter_size=.9
w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(1,1,1,1);w.node_tree.nodes['Background'].inputs[1].default_value=.55
sl=bpy.data.lights.new('s','SUN');sl.energy=1.9;sl.angle=.35;so=bpy.data.objects.new('s',sl);so.rotation_euler=(.75,.25,0);sc.collection.objects.link(so)
cd=bpy.data.cameras.new('c');cd.type='ORTHO';co=bpy.data.objects.new('c',cd);co.location=(0,0,5);sc.collection.objects.link(co);sc.camera=co
pl=parts(leaf);nl=pl.max()+1;pc=np.stack([np.bincount(pl,cen[leaf][:,i],nl) for i in range(3)],1)/np.bincount(pl,minlength=nl)[:,None]
lo=np.full((nl,3),1e9);hi_=np.full((nl,3),-1e9);np.minimum.at(lo,pl,cen[leaf]);np.maximum.at(hi_,pl,cen[leaf]);ext=np.linalg.norm(hi_-lo,axis=1)
VV=V[tv[leaf]].reshape(-1,3);lp=np.repeat(pl,3);nn_=np.bincount(lp,minlength=nl);mu=np.stack([np.bincount(lp,VV[:,i],nl) for i in range(3)],1)/nn_[:,None];dv=VV-mu[lp]
cv=np.stack([np.bincount(lp,dv[:,i]*dv[:,j],nl) for i in range(3) for j in range(3)],1).reshape(-1,3,3)/nn_[:,None,None];ev=np.sqrt(np.clip(np.linalg.eigvalsh(cv),0,None));thin=ev[:,1]/(ev[:,2]+1e-9)<.13
print('strips',thin.sum(),'of',nl,'length',np.percentile(ext[thin],[10,50,90]).round(3))
pb=parts(br);nb=pb.max()+1;bc=np.stack([np.bincount(pb,cen[br][:,i],nb) for i in range(3)],1)/np.bincount(pb,minlength=nb)[:,None]
med=np.argsort(np.abs(R-np.percentile(R,60)));ch=[]
for j in med:
    if all(np.linalg.norm(CL[j][0]-CL[i][0])>1.2 for i in ch):ch.append(j)
    if len(ch)==4:break
def mesh(n,tri,c,F,m):
    P=(V[tv[tri]].reshape(-1,3)-c)@F.T;me=bpy.data.meshes.new(n);me.from_pydata(P.tolist(),[],np.arange(len(P)).reshape(-1,3).tolist());u=me.uv_layers.new(name='UVMap');u.data.foreach_set('uv',tu[tri].reshape(-1,2).astype(np.float32).ravel());me.materials.append(m);o=bpy.data.objects.new(n,me);sc.collection.objects.link(o);return o
HALF=float(np.percentile(R,60))*1.55;cd.ortho_scale=HALF*2;TL=[[],[]];t0=time.time()
for n,j in enumerate(ch):
    c,sv,vt,_,_=CL[j];F=vt.copy()
    if F[2]@(c-np.array([0,0,2.6]))<0:F[2]=-F[2]
    F[1]=np.cross(F[2],F[0])
    def pick(pc,k,hx,hz):q=(pc-c)@F.T;d=(q[:,0]**2+q[:,1]**2)/hx**2+(q[:,2]/hz)**2;return(d<k)&(rng.random(len(d))<np.exp(-1.7*np.clip(d/k-.3,0,None)))
    # (the clump's leaves, and more of the crown's behind them, so a tile is a full spray)
    ok=pick(pc,1.,HALF*.95,HALF*.62);lt=leaf[ok[pl]];okb=pick(bc,1.,HALF*.8,HALF*.6);bt=br[okb[pb]]
    okw=(((pc-c)@F.T)**2@np.array([1/HALF**2/.9,1/HALF**2/.9,1/HALF**2/.8])<1)&thin&(ext>.05);a=mesh('l',lt,c,F,ML);b=mesh('b',bt,c,F,MB);aw=mesh('w',leaf[okw[pl]],c,F,ML)
    for k in(0,1):
        a.hide_render=k==1;aw.hide_render=k==0;sc.render.filepath=os.path.abspath(f'tile{k}_{n}.png');bpy.ops.render.render(write_still=True,scene=sc.name);TL[k].append(np.asarray(Image.open(f'tile{k}_{n}.png').convert('RGBA')).astype(np.float32))
    for o_ in(a,b,aw):bpy.data.objects.remove(o_)
from scipy import ndimage as nd
for k,name in((0,'leaf'),(1,'leafw')):
    out=np.zeros((S*2,S*2,4),np.uint8)
    for n in range(4):
        t=TL[k][n];al=t[...,3]
        if k:lm=t[...,:3].mean(2,keepdims=True)/90;t=np.dstack([np.clip(lm*np.array([98,82,68.]),0,255),np.clip(nd.gaussian_filter(al,.8)*1.5,0,255)]);al=t[...,3]
        i=nd.distance_transform_edt(al<200,return_distances=False,return_indices=True);c=t[i[0],i[1],:3];tx,ty=n&1,n>>1;Y=(1-ty)*S;out[Y:Y+S,tx*S:tx*S+S,:3]=c;out[Y:Y+S,tx*S:tx*S+S,3]=al
        g=np.zeros((S,S),bool);g[2:-2,2:-2]=1;out[Y:Y+S,tx*S:tx*S+S,3]*=g
    m=out[...,3]>128
    if k==0:
        q=np.asarray(Image.open(PH+'/maps/tree_small_02_leaves_diff_2k.png').convert('RGB'))[:,:900]/255.;qa=np.asarray(Image.open(PH+'/maps/tree_small_02_leaves_alpha_2k.png').convert('L'))[:,:900]>200;ql=(q[qa]**2.2);ql=ql[ql.max(1)<.5];print('photo leaf',ql.mean(0).round(3));lin=(out[...,:3]/255.)**2.2;g=np.array([.078,.118,.030])/lin[m].mean(0);out[...,:3]=np.clip((lin*g)**(1/2.2)*255,0,255)
    Image.fromarray(out).save(name+'.png');print(name,'coverage',m.mean().round(3),'linear colour',((out[m][:,:3]/255.)**2.2).mean(0).round(3))
print('tiles',round(time.time()-t0,1),'s')
# ---- cards: two a clump, crossed
P=[];N=[];UV=[];I=[];CC=[];AA=[]
for c,sv,vt,ar,_ in CL:
    r=2.0*np.sqrt((sv[0]**2+sv[1]**2)/2)*1.6;n=vt[2]
    if n@(c-np.array([0,0,2.4]))<0:n=-n
    ax=vt[0];tn=int(rng.integers(4))
    for k,(tilt,sz) in enumerate(((.42,1.),(-.62,.86))):
        # tilt the clump's plane about its long axis, either way
        ct,st=np.cos(tilt),np.sin(tilt);m=n*ct+np.cross(ax,n)*st;b=np.cross(m,ax);ro=rng.uniform(0,2*np.pi);e1=(ax*np.cos(ro)+b*np.sin(ro))*r*sz;e2=(-ax*np.sin(ro)+b*np.cos(ro))*r*sz;cc=c+m*(r*.18*(1 if k else -1))
        t=(tn+k*2+k)%4;tx,ty=t&1,t>>1;fl=rng.random()<.5;b0=len(P)
        for x,y in((-1,-1),(1,-1),(1,1),(-1,1)):P.append(cc+e1*x+e2*y);N.append(m);UV.append(((tx+((-x if fl else x)+1)/2)/2,(ty+(y+1)/2)/2))
        I+=[b0,b0+1,b0+2,b0,b0+2,b0+3];CC.append(cc);AA.append(ar/2)
P=np.array(P);N=np.array(N);UV=np.array(UV);I=np.array(I);CC=np.array(CC);AA=np.array(AA)*1.3
# ---- skeleton of trunk and limbs: rings of equal distance along the wood from the ground
tt=tv[M==IT];key=np.round(V*3000).astype(np.int64);uq,inv=np.unique(key,axis=0,return_inverse=True);inv=inv.reshape(-1);w=inv[tt];X=uq/3000.;used=np.unique(w);rm=np.full(len(X),-1);rm[used]=np.arange(len(used));w=rm[w];X=X[used];n=len(X)
E=np.r_[w[:,[0,1]],w[:,[1,2]],w[:,[2,0]]];d=np.linalg.norm(X[E[:,0]]-X[E[:,1]],axis=1);G=sp.coo_matrix((d,(E[:,0],E[:,1])),(n,n)).tocsr();G=G.maximum(G.T)
src=np.argmin(X[:,2]);D=dijkstra(G,False,src);step=.3;bn=np.floor(D/step).astype(int);bn[~np.isfinite(D)]=-1
Eq=E[bn[E[:,0]]==bn[E[:,1]]];nc,lb=connected_components(sp.coo_matrix((np.ones(len(Eq)),(Eq[:,0],Eq[:,1])),(n,n)),False)
node={}
for l in np.unique(lb):
    q=np.flatnonzero(lb==l)
    if len(q)<5 or bn[q[0]]<0:continue
    p=X[q];c=p.mean(0);node[l]=dict(c=c,r=np.median(np.linalg.norm(p-c,axis=1)),b=bn[q[0]],n=len(q),ch=[],pa=None)
for a,b in E:
    la,lc=lb[a],lb[b]
    if la!=lc and la in node and lc in node:
        if node[la]['b']>node[lc]['b']:la,lc=lc,la
        if node[lc]['pa'] is None and node[lc]['b']==node[la]['b']+1:node[lc]['pa']=la;node[la]['ch'].append(lc)
# radius: distance of the ring's points from the axis (toward parent)
for l,q in node.items():
    pa=node.get(q['pa']);ax=(q['c']-pa['c']) if pa else np.array([0,0,1.]);ax=ax/(np.linalg.norm(ax)+1e-9);p=X[lb==l]-q['c'];q['r']=float(np.median(np.linalg.norm(p-np.outer(p@ax,ax),axis=1)))
def loft(ch,side,tile=1.):
    Pp=[];Nn=[];Uu=[];Ii=[];l=0;k=len(ch)
    for i,(c,r) in enumerate(ch):
        a=ch[min(i+1,k-1)][0]-ch[max(i-1,0)][0];a=a/(np.linalg.norm(a)+1e-9);u=np.cross(a,[0,1.,0.]);u/=np.linalg.norm(u)+1e-9;v=np.cross(a,u)
        if i:l+=np.linalg.norm(c-ch[i-1][0])
        for j in range(side+1):th=2*np.pi*j/side;nn=u*np.cos(th)+v*np.sin(th);Pp.append(c+nn*r);Nn.append(nn);Uu.append((j/side*max(1,round(2*np.pi*ch[0][1]/tile*1.5)),l/tile))
    for i in range(k-1):
        for j in range(side):b=i*(side+1)+j;Ii+=[b,b+1,b+side+2,b,b+side+2,b+side+1]
    return np.array(Pp),np.array(Nn),np.array(Uu),np.array(Ii)
W=[];roots=[l for l,q in node.items() if q['pa'] is None and q['b']<=1];print('skeleton nodes',len(node),'roots',len(roots))
def walk(l,start):
    ch=list(start)
    while True:
        q=node[l];r=q['r'];ch.append((q['c'],min(r,ch[-1][1]*1.02) if ch else r))
        if not q['ch']:break
        # (the thickest child carries on, the others start limbs of their own)
        kids=sorted(q['ch'],key=lambda k:-node[k]['r'])
        for k in kids[1:]:walk(k,[(q['c'],min(node[k]['r']*1.15,ch[-1][1]))])
        l=kids[0]
    if len(ch)>1:
        ch[-1]=(ch[-1][0],ch[-1][1]*.45);W.append(loft(ch,8 if ch[0][1]>.07 else 5))
for l in roots[:1]:walk(l,[])
nlimb=len(W);order=np.argsort([-np.ptp(cen[br][pb==k],axis=0).max() for k in range(nb)])
for k in order[:90]:
    p=V[np.unique(tv[br[pb==k]])];ln=np.linalg.norm(np.ptp(p,axis=0));q=p-p.mean(0);dd=np.linalg.svd(q,full_matrices=False)[2][0];h=q@dd;e=np.linspace(h.min(),h.max(),3);R3=[p[np.abs(h-x)<ln*.12].mean(0) for x in e]
    if np.linalg.norm(R3[0]-X,axis=None) and cKDTree(X).query(R3[0])[0]>cKDTree(X).query(R3[-1])[0]:R3=R3[::-1]
    r0=.004+.011*ln;W.append(loft([(R3[0],r0),(R3[1],r0*.65),(R3[2],r0*.2)],3))
W=join(W)
amb=ambient(P,CC,AA,.3,.55);hi=np.percentile(amb,97);amb=np.clip(amb/hi,.05,1);wa=np.clip(ambient(W[0],CC,AA,.3,.55)/hi,.1,1)
o=P-np.array([0,0,1.])*(P[:,2:3]*.55+1.3);o/=np.linalg.norm(o,axis=1,keepdims=True)+1e-9;sg=np.sign((N*(o+np.array([0,0,.5]))).sum(1,keepdims=True));sg[sg==0]=1;nn=o*.6+np.array([0,0,.25])+N*sg*.45;nn/=np.linalg.norm(nn,axis=1,keepdims=True)
print('cards tris',len(I)//3,'wood tris',len(W[3])//3,'limbs',nlimb,'ao',np.percentile(amb,[5,25,50,75]).round(2),'box',P.min(0).round(2),P.max(0).round(2))
ba=dict(cards=(P,nn,UV,I,amb),wood=(*W,wa))
# a taller, fuller one: the crown again, turned and raised, on the same stem
def turn(m,a,sc,dz,dim):
    c,s_=np.cos(a),np.sin(a);Rm=np.array([[c,-s_,0],[s_,c,0],[0,0,1.]]);return(m[0]@Rm.T*sc+np.array([0,0,dz]),m[1]@Rm.T,m[2],m[3],m[4]*dim)
def add(a,b):return(*(np.concatenate([a[i],b[i]]) for i in range(3)),np.r_[a[3],b[3]+len(a[0])],np.r_[a[4],b[4]])
up=(2.5,.88,1.45)
kp=(ba['wood'][0][ba['wood'][3].reshape(-1,3)][:,:,2]>2.0).all(1);w2=(*ba['wood'][:3],ba['wood'][3].reshape(-1,3)[kp].ravel(),ba['wood'][4])
bb=dict(cards=add((*ba['cards'][:4],ba['cards'][4]*.82),turn(ba['cards'],*up,1.)),wood=add(ba['wood'],turn(w2,2.5,.88,1.45,1.)))
pickle.dump(dict(ba=ba,bb=bb),open('broad.pkl','wb'))
