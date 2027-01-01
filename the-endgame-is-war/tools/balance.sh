#!/bin/sh
# many campaigns side by side: sh tools/balance.sh [gamesEach] [turns] (6 processes)
cd "$(dirname "$0")/.."; T=$(mktemp -d); for i in 1 2 3 4 5 6; do node tools/sim.mjs ${1:-6} ${2:-80} $((i * 100)) > "$T/$i" & done; wait
grep -h "games of" "$T"/*; for f in crown barrow fen green guild riders; do grep -h "^$f" "$T"/* | awk -v f=$f '{p+=$3;t+=$5;top+=$7;w+=$9;d+=$11;g+=$13;c+=$15} END {printf "%-7s places %.1f  at turn 20 %.1f  biggest %d  won %d  dead %d  gross %d  corrupt %.0f%%\n", f, p/NR, t/NR, top, w, d, g/NR, c/NR}'; done; grep -h "spear [0-9]" "$T"/1
