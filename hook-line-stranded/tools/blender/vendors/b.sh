#!/bin/bash
# build.sh: ./b.sh [flags] id id ...   two at a time, through the queue
cd "$(dirname "$0")/../../.."; fl=(); ids=(); for a in "$@"; do case $a in -*) fl+=("$a");; *) ids+=("$a");; esac; done
[ ${#ids[@]} = 0 ] && ids=(castaway mangrove frostfang lantern ember)
printf '%s\n' "${ids[@]}" | xargs -P 3 -I{} sh -c 'node tools/slot.mjs "C:/Program Files/Blender Foundation/Blender 5.1/blender.exe" --background --factory-startup --python tools/blender/vendors/build.py -- '"${fl[*]}"' {} 2>&1 | grep -v "^$\|Blender" | sed "s/^/{} /"'
