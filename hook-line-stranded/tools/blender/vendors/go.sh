#!/bin/bash
# rebuild (ids/flags) then shoot them: go.sh "<b.sh args>" "<view query>" W H
cd "$(dirname "$0")/../../.."; S=${TMPDIR:-/tmp}/vend; mkdir -p "$S"; rm -f "$S/done"
bash tools/blender/vendors/b.sh $1 > "$S/b.log" 2>&1
node tools/shot.mjs --url "tools/vendors-view.html?$2" --w $3 --h $4 --out docs/shots/vendors-wip.png --wait 300 > "$S/s.log" 2>&1; touch "$S/done"
