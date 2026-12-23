#!/bin/sh
# Five standard views of Castaway Cay. Usage: sh hook-line-stranded/tools/castaway-shots.sh [prefix]
P=hook-line-stranded/docs/shots/${1:-castaway}
C='__hls.setMode("menu");__hls.mode="x";const c=(x,y,z,a,b,d)=>{__hls.camera.position.set(x,y,z);__hls.camera.lookAt(a,b,d)};'
node hook-line-stranded/tools/shot.mjs --url "?autostart&nosave&island=castaway" --out $P-spawn.png --fps --wait 900 --eval "const o={};let n=0;__hls.world.current.group.traverse(m=>{if(!m.geometry)return;const k=(m.geometry.index?m.geometry.index.count:m.geometry.attributes.position.count)/3*(m.isInstancedMesh?m.count:1);n+=k;o[m.name||m.type]=Math.round((o[m.name||m.type]||0)+k)});return [Math.round(n),o]" \
 --then "$C c(4.6,2.6,10.6, 8.4,1.8,16.2)" --out2 $P-vendor.png \
 --then "$C c(-3.2,2.6,14.6, -9,0.7,20.4)" --out2 $P-wreck.png \
 --then "$C c(-0.1,2.74,42.6, -6,0,60)" --out2 $P-dock.png \
 --then "$C c(0.2,2.7,40, 0,1.6,16)" --out2 $P-back.png \
 --then "$C c(-3.6,2.8,6.4, -7.8,1.2,8.6)" --out2 $P-camp.png \
 --then "__hls.mode='title';0" --out2 $P-title.png
