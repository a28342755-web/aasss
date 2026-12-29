#!/bin/sh
# builds vtcore.cpp to WebAssembly (clang 18+ with wasm-ld, no C library) and writes it into the page's VTC_WASM line
set -e
cd "$(dirname "$0")"
clang++ --target=wasm32 -O3 -ffp-contract=off -nostdlib -fno-exceptions -fno-rtti -Wl,--no-entry -Wl,--export-dynamic -Wl,--strip-all -o vtcore.wasm vtcore.cpp
python3 - <<'PY'
import base64,re
w=open('vtcore.wasm','rb').read();b=base64.b64encode(w).decode()
p='../계곡 트레일 4×4 - 하이퍼카 서킷.html'
s=open(p,encoding='utf-8').read()
s,n=re.subn(r"const VTC_WASM='[A-Za-z0-9+/=]*';",lambda m:"const VTC_WASM='"+b+"';",s)
assert n==1,'VTC_WASM line not found'
open(p,'w',encoding='utf-8').write(s)
print('vtcore.wasm',len(w),'bytes into the page')
PY
rm vtcore.wasm
