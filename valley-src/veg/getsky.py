import json,sys,urllib.request
H={'User-Agent':'asset-fetch/1.0'}
a,res=sys.argv[1:3]
d=json.load(urllib.request.urlopen(urllib.request.Request(f'https://api.polyhaven.com/files/{a}',headers=H)))
x=d['hdri'][res]['hdr'];print(a,res,x['size']>>20,'MB',flush=True)
open(f'{a}_{res}.hdr','wb').write(urllib.request.urlopen(urllib.request.Request(x['url'],headers=H)).read())
