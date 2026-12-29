# conifer twig atlas: 2x2 tiles (colour+alpha, alpha-bled) out of the scan's 2K maps, + the matching normal map
import numpy as np
from PIL import Image
from scipy import ndimage as nd
REG=[(.303,.646,.223,.604),(.631,.959,.168,.553),(.648,.939,.629,.963),(.186,.432,.686,.957)]
TILE=[(0,0),(1,0),(0,1),(1,1)]
D='../ph/maps/fir_sapling_medium_twigs_';c=np.asarray(Image.open(D+'diff_2k.png').convert('RGB')).astype(np.float32);a=np.asarray(Image.open(D+'alpha_2k.png').convert('L')).astype(np.float32);n=np.asarray(Image.open(D+'nor_gl_2k.png').convert('RGB')).astype(np.float32)
lab,k=nd.label(nd.binary_dilation(a>40,iterations=6));H=2048
def bleed(c,m):
    i=nd.distance_transform_edt(~m,return_distances=False,return_indices=True);return c[i[0],i[1]]
R=512;out=np.zeros((R*2,R*2,4),np.uint8);nor=np.zeros((R*2,R*2,3),np.uint8)
for r,(u0,u1,v0,v1) in enumerate(REG):
    x0,x1,y0,y1=int(u0*H),int(u1*H),int((1-v1)*H),int((1-v0)*H);sub=lab[y0:y1,x0:x1];cy=np.bincount(sub[sub>0]).argmax();m=(sub==cy);A=a[y0:y1,x0:x1]*m
    C=bleed(c[y0:y1,x0:x1],A>128);N=bleed(n[y0:y1,x0:x1],A>128)
    f=lambda x,mode:np.asarray(Image.fromarray(np.clip(x,0,255).astype(np.uint8)).resize((R,R),mode))
    tx,ty=TILE[r];Y=(1-ty)*R;X=tx*R
    out[Y:Y+R,X:X+R,:3]=f(C,Image.LANCZOS);out[Y:Y+R,X:X+R,3]=f(A,Image.LANCZOS);nor[Y:Y+R,X:X+R]=f(N,Image.LANCZOS)
Image.fromarray(out).save('twig.png');Image.fromarray(nor).save('twig_n.png')
m=out[...,3]>128;print('coverage',m.mean().round(3),'mean colour',out[m][:,:3].mean(0).round(),'linear',((out[m][:,:3]/255.)**2.2).mean(0).round(3))
