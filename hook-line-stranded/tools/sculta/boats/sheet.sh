#!/bin/bash
# sheet.sh <name> <view> <view> ...   several boat views in one picture, see tools/boat-view.html. Run in hook-line-stranded/
n=$1; shift; v=$(IFS='!'; echo "$*"); node tools/shot.mjs --w ${W:-1800} --h ${H:-1100} --wait 100 --url "tools/boat-view.html?${P:-}&v=$v" --out docs/shots/boats-$n.png --eval "${E:-0}" 2>&1 | grep -v "Sky:\|eval -> 0"
