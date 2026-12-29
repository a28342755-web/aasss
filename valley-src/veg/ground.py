# ground.py: the forest floor (Poly Haven forest_leaves_04) and the wild turf (forrest_ground_01), both CC0, as the game's
# ground photos: large stains evened out so they repeat unseen; the normal map green-up with the roughness in blue
import numpy as np,os
from PIL import Image
from scipy import ndimage as nd
os.makedirs('out/tex',exist_ok=True)
for src,dst,qc,qn in(('forest_leaves_04','leaf',82,84),('forrest_ground_01','turf',74,76)):
    o=lambda m,mode:np.asarray(Image.open(f'../ph/rk/{src}_{m}_1k.jpg').convert(mode)).astype(np.float32)/255
    l=o('diff','RGB')**2.2;b=np.stack([nd.gaussian_filter(l[...,i],150,mode='wrap') for i in range(3)],-1);l=l*(b.mean((0,1))/b)**.85
    k=.34/np.percentile(l.max(2),97);l=np.clip(l*k,0,1);print(dst,'mean lin',l.reshape(-1,3).mean(0).round(4))
    Image.fromarray((l**(1/2.2)*255+.5).astype('u1')).save(f'out/tex/{dst}.jpg',quality=qc,optimize=True)
    n=o('nor_dx','RGB').copy();n[...,1]=1-n[...,1];n[...,2]=o('rough','L');print(dst,'rough',n[...,2].mean().round(3),n[...,2].std().round(3))
    Image.fromarray((n*255+.5).astype('u1')).save(f'out/tex/{dst}_n.jpg',quality=qn,subsampling=0,optimize=True)
    for f in(dst,dst+'_n'):print(f,os.path.getsize(f'out/tex/{f}.jpg')//1024,'KB')
