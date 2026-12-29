# downloads single maps: python3 get1.py <asset> <map> <res> <fmt> ...
import json,sys,os,urllib.request
H={'User-Agent':'asset-fetch/1.0'};os.makedirs('maps',exist_ok=True)
for q in sys.argv[1:]:
    a,m,res,fmt=q.split('/');d=json.load(urllib.request.urlopen(urllib.request.Request(f'https://api.polyhaven.com/files/{a}',headers=H)))
    if m not in d: print(a,'has',[k for k in d]);continue
    x=d[m][res].get(fmt) or list(d[m][res].values())[0];p='maps/'+os.path.basename(x['url'])
    if not os.path.exists(p): open(p,'wb').write(urllib.request.urlopen(urllib.request.Request(x['url'],headers=H)).read())
    print(p,round(os.path.getsize(p)/1e6,2),'MB')
