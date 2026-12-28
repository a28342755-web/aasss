# writes the game's files: atlases as one JPG each (colour above, alpha below as grey), barks and rock, and the geometry
# (veg.bin: u32 JSON length, JSON {model:{part:[vertices,indices,scale xyz,offset xyz,uv scale xy,uv offset xy]}}, then per
# part: positions u16x3, normals i8x3, ao u8, uvs u16x2, indices u16, each part padded to 4 bytes)
import numpy as np,pickle,json,struct,os,io
from PIL import Image
O='out/veg';os.makedirs(O,exist_ok=True)
def atlas(src,dst,q,mean=None):
    # mean: the colour (linear) each of the four tiles is brought to, bottom left first. Clear texels take the mean of what
    # is drawn round them, level by level (push-pull), so no mipmap picks up a foreign colour
    a=np.asarray(Image.open(src).convert('RGBA')).astype(np.float64)/255;h,w=a.shape[:2];al=a[...,3];c=a[...,:3]**2.2
    if mean is not None:
        for t in range(4):
            y=slice(h//2,h) if t<2 else slice(0,h//2);x=slice(0,w//2) if t%2==0 else slice(w//2,w);m=al[y,x]>.4;k=np.array(mean[t%len(mean)])/(c[y,x][m].mean(0));c[y,x]=c[y,x]*k
        c=np.where(c>.7,.7+.3*np.tanh((c-.7)/.3),c)
    lv=[(c*al[...,None],al)]
    while min(lv[-1][1].shape)>8:
        p,g=lv[-1];p=(p[::2,::2]+p[1::2,::2]+p[::2,1::2]+p[1::2,1::2])/4;g=(g[::2,::2]+g[1::2,::2]+g[::2,1::2]+g[1::2,1::2])/4;lv.append((p,g))
    p,g=lv[-1];f=p/np.maximum(g,1e-4)[...,None];f=np.where(g[...,None]>1e-3,f,c[al>.4].mean(0))
    for p,g in lv[-2::-1]:
        up=np.repeat(np.repeat(f,2,0),2,1);k=np.clip(g*(1.0 if g.shape==al.shape else 4),0,1)[...,None];f=up*(1-k)+p/np.maximum(g,1e-4)[...,None]*k
    r=np.zeros((h*2,w,3),np.uint8);r[:h]=np.clip(f,0,1)**(1/2.2)*255;r[h:]=a[...,3:4]*255
    Image.fromarray(r).save(f'{O}/{dst}',quality=q,subsampling=0,optimize=True);print(dst,r.shape,os.path.getsize(f'{O}/{dst}')//1024,'KB')
def snowy(src,dst):
    # winter: snow lying along the shoots in clumps, filling between the needles
    from scipy import ndimage as nd
    a=np.asarray(Image.open(src).convert('RGBA')).astype(np.float32);al=a[...,3]/255;r=np.random.default_rng(3);d=nd.gaussian_filter(al,7);n=nd.gaussian_filter(r.random(al.shape),14)+.6*nd.gaussian_filter(r.random(al.shape),5);n=(n-n.mean())/n.std()
    k=np.clip((d-.16)*4,0,1)*np.clip(n*1.1+.75,0,1);l=a[...,:3].mean(2)/90;sn=np.array([214,221,232.])*np.clip(.86+.16*l,0,1.08)[...,None]
    a[...,:3]=a[...,:3]*(1-k[...,None])+np.clip(sn,0,255)*k[...,None];a[...,3]=np.maximum(al,np.clip(nd.gaussian_filter(al,2.2)*2.4-.35,0,1)*np.clip(k*1.6-.3,0,1))*255
    Image.fromarray(a.astype(np.uint8)).save(dst)
snowy('twig.png','twigw.png');atlas('twigw.png','twigw.jpg',80)
atlas('twig.png','twig.jpg',84,[(.058,.088,.04)]);atlas('leaf.png','leaf.jpg',82,[(.08,.125,.042),(.076,.12,.04),(.085,.128,.044),(.074,.116,.04)]);atlas('leafw.png','leafw.jpg',78)
atlas('grass.png','grass.jpg',82,[(.078,.1,.034),(.125,.122,.055),(.2,.163,.088),(.085,.1,.032)])
def flat(src,dst,n,q,mean=None):
    # large-scale stains evened out, so the bark repeats up a trunk without showing it
    a=np.asarray(Image.open(src).convert('RGB').resize((n,n),Image.LANCZOS)).astype(np.float32)/255;print(src.split('/')[-1],'mean lin',(a.reshape(-1,3)[a.reshape(-1,3).max(1)>.02]**2.2).mean(0).round(3))
    if mean is not None:
        from scipy import ndimage as nd
        l=a**2.2;b=np.stack([nd.gaussian_filter(l[...,i],n/7,mode='wrap') for i in range(3)],-1);l=l/b*np.array(mean);a=np.clip(l,0,1)**(1/2.2)
    Image.fromarray((np.clip(a,0,1)*255).astype(np.uint8)).save(f'{O}/{dst}',quality=q,optimize=True);print(dst,os.path.getsize(f'{O}/{dst}')//1024,'KB')
flat('../ph/maps/fir_sapling_medium_branches_diff_1k.png','barkc.jpg',512,84,(.105,.082,.062))
flat('../ph/src/tree_small_02/textures/tree_small_02_branch_diff_1k.png','barkb.jpg',512,84,(.17,.145,.115))
r='../ph/src/rock_moss_set_01/textures/';print([f for f in os.listdir(r)])
flat(r+'rock_moss_set_01_diff_1k.jpg','rock.jpg',1024,84)
# crowns drawn to the shape the kind grows to: a fir is a cone up to a thin leader (the scans, young or cut from a stand, end
# blunt), a broadleaf in a meadow is round and starts low (the scan's stem is long and bare). R: radius at the crown's foot, b:
# where it starts, w: how hollow the cone's side is; l: how much taller the leader stands
from scipy.interpolate import PchipInterpolator as PI
def spire(m,R,b,w,l):
    z=m['cards'][0][:,2];r=np.hypot(*m['cards'][0][:,:2].T);H=z.max();e=np.linspace(b*H,H,11);c=(e[:-1]+e[1:])/2;q=[np.percentile(r[(z>=e[i])&(z<=e[i+1])],90) for i in range(10)]
    E=PI(np.r_[-1,c,H+9],np.r_[q[0],q,q[-1]])
    def f(P):
        t=np.clip((P[:,2]/H-b)/(1-b),0,1);k=np.clip((R*np.clip(.62+t*4.5,0,1)*(1-t)**w+.05)/E(P[:,2]),.05,1.7)
        Q=P*np.c_[k,k,np.ones(len(P))];s=np.clip((P[:,2]/H-.72)/.28,0,1);Q[:,2]+=l*H*s*s;return Q
    return{p:(f(v[0]),*v[1:]) for p,v in m.items()}
def low(m,cut,wide):
    # the stem set deeper: everything below the cut (m) goes into the ground, the crown is spread and hangs lower at the rim
    out={}
    for p,(P,*v) in m.items():Q=P-np.array([0,0,cut]);k=1+(wide-1)*np.clip((P[:,2]-1.2)/1.2,0,1);Q=Q*np.c_[k,k,np.ones(len(P))];out[p]=(Q,*v)
    return out
M={};SC=dict(fa=(.96,1.2),fb=(1.02,1.3),fc=(.72,.72),fd=(.86,.9),ba=(1.6,1.85),bb=(1.45,1.65))   # (width, height)
for f in('fir.pkl','broad.pkl','rock.pkl'):M.update(pickle.load(open(f,'rb')))
for k,q in dict(fa=(2.75,.02,.8,.12),fb=(2.7,.02,.85,.1),fc=(3.1,.27,.72,.1),fd=(2.9,.24,.72,.1)).items():M[k]=spire(M[k],*q)
for k,q in dict(ba=(.75,1.12),bb=(.9,1.18)).items():M[k]=low(M[k],*q)
for k,m in M.items():   # (the crowns' inside: dark, not black)
    if 'cards' in m:P,N,U,I,A=m['cards'];m['cards']=(P,N,U,I,np.clip(A,0,1)**.6)
H={};B=b'';tot=0
for k,m in M.items():
    H[k]={}
    for p,(P,N,U,I,A) in m.items():
        sw,sh=SC.get(k,(1,1));P=P*np.array([sw,sw,sh]);N=N/np.array([sw,sw,sh]);N=N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-6)
        # Blender's z up -> three's y up
        P=np.stack([P[:,0],P[:,2],-P[:,1]],1);N=np.stack([N[:,0],N[:,2],-N[:,1]],1);o=P.min(0);s=np.maximum(P.max(0)-o,1e-6);uo=U.min(0);us=np.maximum(U.max(0)-uo,1e-6);n=len(P);assert n<65536
        b=np.round((P-o)/s*65535).astype('<u2').tobytes()+np.round((U-uo)/us*65535).astype('<u2').tobytes()+np.asarray(I).astype('<u2').tobytes()+np.round(np.clip(N,-1,1)*127).astype('i1').tobytes()+np.round(np.clip(A,0,1)*255).astype('u1').tobytes()
        b+=b'\0'*(-len(b)%4);H[k][p]=[n,len(I),*[round(float(x),5) for x in(*s,*o,*us,*uo)]];B+=b;tot+=len(I)//3
j=json.dumps(H,separators=(',',':')).encode();j+=b' '*(-(len(j)+4)%4);open(f'{O}/veg.bin','wb').write(struct.pack('<I',len(j))+j+B);print('veg.bin',os.path.getsize(f'{O}/veg.bin')//1024,'KB',tot,'tris',{k:list(v) for k,v in H.items()})
print('total',sum(os.path.getsize(f'{O}/{f}') for f in os.listdir(O))//1024,'KB')
