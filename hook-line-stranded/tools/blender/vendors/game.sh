#!/bin/bash
# each vendor in the real game: from the customer's spot, then with the shop open
cd "$(dirname "$0")/../../.."; W='const w=ms=>new Promise(r=>setTimeout(r,ms));'
for i in "$@"; do
 node tools/shot.mjs --w 1400 --h 860 --wait 900 --url "?autostart&nosave&island=$i&money=900" --out docs/shots/vendors-game-$i.png --fps \
  --eval "$W const c=__hls.world.current,v=c.vendor,p=c.interactables.find(q=>q.id==='vendor').pos; const f=[Math.sin(v.yaw),Math.cos(v.yaw)]; const d=2.0, x=v.x+f[0]*d, z=v.z+f[1]*d; __hls.player.teleport(x,z,v.yaw); await w(2500); return [x,z,v.yaw,p.x,p.z,__hls.errors.length];" \
  --then "$W __hls.events.emit('vendor:open'); await w(3000); return [__hls.mode, __hls.errors];" --out2 docs/shots/vendors-shop-$i.png
done
