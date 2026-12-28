# downloads one Poly Haven asset (CC0): python3 -I get.py <asset> <format> <res>
import json,sys,os,urllib.request
a,fmt,res=sys.argv[1:4];H={'User-Agent':'asset-fetch/1.0'}
d=json.load(urllib.request.urlopen(urllib.request.Request(f'https://api.polyhaven.com/files/{a}',headers=H)))
x=d[fmt][res][fmt];root=os.path.join('src',a);os.makedirs(root,exist_ok=True)
jobs=[(os.path.basename(x['url']),x['url'],x['size'])]+[(k,v['url'],v['size']) for k,v in x.get('include',{}).items()]
from concurrent.futures import ThreadPoolExecutor
def g(j):
    p=os.path.join(root,j[0]);os.makedirs(os.path.dirname(p),exist_ok=True)
    if os.path.exists(p) and os.path.getsize(p)==j[2]: return
    with urllib.request.urlopen(urllib.request.Request(j[1],headers=H)) as r,open(p,'wb') as f:
        while True:
            b=r.read(1<<20)
            if not b: break
            f.write(b)
with ThreadPoolExecutor(6) as e: list(e.map(g,jobs))
print(a,'ok',round(sum(j[2] for j in jobs)/1e6,1),'MB')
