#!/bin/sh
# every company against the six basics, equal money, run side by side (about a minute)
cd "$(dirname "$0")/.."; T=$(mktemp -d); C=spear,sword,pike,archer,lightcav,knight
for g in spear,sword,pike,levy archer,crossbow,gunner lightcav,horsearcher,knight halberd,guard,risen,graveguard mino,longbow,hounds,wild hawks,lancer,pavise,freelance cannon,catapult,trebuchet,bombard; do node tools/fight.mjs duel $C $g > "$T/$g" & done; wait; cat "$T"/* | grep -v score | sort -u
