# the baked files as the page's base64 script wrappers
import base64,os
for k in('veg','tex'):
  S='out/%s/'%k;D='../../valley-assets/%s/'%k;os.makedirs(D,exist_ok=True)
  for f in sorted(os.listdir(S)):
    b=base64.b64encode(open(S+f,'rb').read()).decode()
    open(D+f+'.js','w').write("(d=>{const e=document.createElement('script');e.type='application/octet-stream';e.dataset.vtAsset='%s/%s';e.textContent=d;document.body.appendChild(e);})(\"%s\");"%(k,f,b));print(f,len(b)>>10,'KB')
