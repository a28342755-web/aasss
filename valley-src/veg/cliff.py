# the cliff scan (marble_cliff_06, Poly Haven, CC0) into the rock slot:
# rock_n.jpg its normal in red and green and, in blue, its brightness over the mean, /2.6
import numpy as np,os,sys
from PIL import Image
from scipy import ndimage as nd
S='../ph/rk/marble_cliff_06_';N=1024;O='out/tex';os.makedirs(O,exist_ok=True)
ld=lambda f:np.asarray(Image.open(S+f+'_2k.jpg').convert('RGB')).astype(np.float32)/255
half=lambda a:(a[::2,::2]+a[1::2,::2]+a[::2,1::2]+a[1::2,1::2])/4
d=half(ld('diff')**2.2);ao=half(ld('ao'))[...,:1];n=half(ld('nor_gl')*2-1)
# large stains evened out by half, so the tile repeats without showing it
b=np.stack([nd.gaussian_filter(d[...,i],N/9,mode='wrap') for i in range(3)],-1);d=d*(d.mean((0,1))/b)**.6*ao**.7
m=d.mean((0,1));print('mean linear',m.round(4));l=(d@np.array([.3,.59,.11]))/(m@np.array([.3,.59,.11]));print('pattern pct',np.percentile(l,[1,10,50,90,99]).round(2))
n=n/np.linalg.norm(n,axis=2,keepdims=True);print('normal rms',n[...,:2].std((0,1)).round(3))
# (its hue follows its brightness closely: per channel l^.91, l^1.05, l^1.3; no colour file, the terrain is at its 16 textures)
Image.fromarray((np.clip(np.dstack([n[...,0]*.5+.5,n[...,1]*.5+.5,l/2.6]),0,1)*255+.5).astype(np.uint8)).save(O+'/rock_n.jpg',quality=84,subsampling=0,optimize=True)
for f in('rock_n',):print(f,os.path.getsize(f'{O}/{f}.jpg')//1024,'KB')
