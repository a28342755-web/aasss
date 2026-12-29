"""Container shared with js/pack.js: JSON holding metadata and little-endian arrays as base64, because the page's host serves no other binary data."""
import base64, json
import numpy as np

def write(path, meta, arrays):
    data = json.dumps({'meta': meta, 'arrays': {k: [a.dtype.str[1:], base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()] for k, a in arrays.items()}}, separators=(',', ':'))      # f4 u4 u2 i2 u1 i1
    open(path, 'w').write(data)
    print(f'{path}: {len(data)/1e6:.2f} MB')
