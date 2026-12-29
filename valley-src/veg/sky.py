# sky photo -> game panorama. sky.py <hdr> <out.jpg> <W> <H> <quality>
# u: azimuth from the sun (the sun at u=.5), mirrored: the clouds lie on the side the drive starts toward; v (from the horizon up): elevation = 90(.45v+.55v^2);
# the photo's sun is brought to the game's 21.7 degrees by a smooth remap of the elevation. Radiance is scaled so the sky's
# light on level ground is the game's hemisphere light (0.46), kept as (L/3)^(1/2.2)
import sys,numpy as np,bpy,os
from PIL import Image
src,out,W,H,q=sys.argv[1],sys.argv[2],*map(int,sys.argv[3:6])
im=bpy.data.images.load(os.path.abspath(src));w,h=im.size;a=np.empty(w*h*4,np.float32);im.pixels.foreach_get(a);a=a.reshape(h,w,4)[h//2:,:,:3]   # (row 0: the horizon)
hh=h//2;lum=a@np.array([.2126,.7152,.0722],np.float32);sm=lum[:hh//1];k=np.unravel_index(np.argmax(sm),sm.shape);es=(k[0]+.5)/hh*90;us=(k[1]+.5)/w
print('size',w,h,'sun elevation %.1f azimuth u %.3f peak %.0f'%(es,us,lum[k]))
e=(np.arange(hh)+.5)/hh*np.pi/2;dw=np.sin(e)*np.cos(e)*(np.pi/2/hh)*(2*np.pi/w)   # cos-weighted solid angle
az=((np.arange(w)+.5)/w-us+.5)%1-.5
ang=np.arccos(np.clip(np.sin(e)[:,None]*np.sin(np.radians(es))+np.cos(e)[:,None]*np.cos(np.radians(es))*np.cos(az*2*np.pi)[None],-1,1))
sky=np.where((ang<np.radians(4))[...,None],0,a);Es=(sky*dw[:,None,None]).sum((0,1));Esun=((a-sky)*(dw/np.sin(e))[:,None,None]).sum((0,1))
print('sky irradiance',Es,'sun normal irradiance',Esun,'ratio',Esun/Es)
L=np.array([.2126,.7152,.0722]);g=.46*np.pi/(Es@L);print('scale',g,'mean radiance',(Es*g/np.pi).round(3))
eg=np.radians(90*(.45*((np.arange(H)+.5)/H)+.55*((np.arange(H)+.5)/H)**2));G=21.7
b=(G-es)/(90*G-G*G);A=1-90*b;ep=np.degrees(eg);ep=A*ep+b*ep**2;print('remap slope at horizon %.2f'%A)
import scipy.ndimage as nd
yy=ep/90*hh-.5;xx=((us-(np.arange(W)+.5)/W+.5)%1)*w-.5
sc=w/W
if sc>1.2:a=np.stack([nd.gaussian_filter(a[...,i],(.35*sc*.6,.35*sc),mode=('nearest','wrap')) for i in range(3)],-1)
o=np.stack([nd.map_coordinates(a[...,i],np.meshgrid(yy,xx,indexing='ij'),order=1,mode='grid-wrap' if 0 else 'nearest') for i in range(3)],-1)*g
np.save(out.replace('.jpg','.npy'),o[::4,::4].astype(np.float32))
for d in(0,45,90,135,-90):print('horizon at',d,'deg from the sun',o[:12,int((.5+d/360)%1*W)-8:int((.5+d/360)%1*W)+8].mean((0,1)).round(3),'10deg up',o[int(H*.2),int((.5+d/360)%1*W-1)].round(3))
v=np.clip(o/3,0,1)**(1/2.2);r=np.random.default_rng(1);v=v*255+r.random(v.shape)-.5
Image.fromarray(np.clip(v[::-1]+.5,0,255).astype(np.uint8)).save(out,quality=q,subsampling=1,optimize=True);print(out,os.path.getsize(out)//1024,'KB')
