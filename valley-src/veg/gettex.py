# gettex.py <asset> <map> <res> <fmt>  -> ph/rk/<file>
import json,sys,urllib.request,os
H={'User-Agent':'asset-fetch/1.0'};a,m,r,f=sys.argv[1:5]
d=json.load(urllib.request.urlopen(urllib.request.Request(f'https://api.polyhaven.com/files/{a}',headers=H)))
if m=='?':print(a,list(d));sys.exit()
u=d[m][r][f]['url'];p='rk/'+os.path.basename(u);open(p,'wb').write(urllib.request.urlopen(urllib.request.Request(u,headers=H)).read());print(p,os.path.getsize(p)//1024,'KB')
