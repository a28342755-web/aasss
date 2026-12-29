#!/bin/sh
# the phones' light vehicle models: writes valley-assets/<model>-m.glb.js out of <model>.glb.js (Node 20+, npm)
set -e
cd "$(dirname "$0")"
npm i --no-save --no-package-lock @gltf-transform/core@4.2.1 @gltf-transform/extensions@4.2.1 @gltf-transform/functions@4.2.1 draco3dgltf@1.5.7 meshoptimizer@1.3.0 sharp@0.34.3
for m in offroad revuelto p1 brake-ccb; do
  # (the wrappers: the model as base64 text between the file's only two double quotes)
  node -e 'const fs=require("fs"),m=process.argv[1];fs.writeFileSync(m+".glb",fs.readFileSync(`../../valley-assets/${m}.glb.js`,"utf8").split("\"")[1],"base64")' $m
  node mob.mjs $m.glb $m-m.glb ${m%-ccb}
  node -e 'const fs=require("fs"),m=process.argv[1],A="../../valley-assets/"+m,p=fs.readFileSync(A+".glb.js","utf8").split("\"");p[0]=p[0].replace(m,m+"-m");p[1]=fs.readFileSync(m+"-m.glb","base64");fs.writeFileSync(A+"-m.glb.js",p.join("\""))' $m
  rm $m.glb $m-m.glb
done
