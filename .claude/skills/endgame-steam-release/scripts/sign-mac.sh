#!/usr/bin/env bash
# Puts the new game archive into the live Mac app and signs it again, on a Mac reached over SSH.
#   bash sign-mac.sh <user@mac> <ci>/merge/mac-sign <signed-output.zip>
# Only the outer app is signed: the frameworks inside keep the signatures that are already live.
set -euo pipefail
host=$1 dir=$2 out=$3
tmp=$(ssh -o BatchMode=yes "$host" 'mktemp -d /tmp/endgame-sign.XXXXXX')
trap 'ssh -o BatchMode=yes "$host" "rm -rf $tmp"' EXIT
scp -q "$dir"/* "$host:$tmp/"
ssh -o BatchMode=yes "$host" "bash -s $tmp" <<'MAC'
set -euo pipefail
cd "$1"; A=TheEndgameIsMe.app; C=$A/Contents
ditto -x -k base-0.zip x
for z in base-[1-9]*.zip; do [ -e "$z" ] && unzip -qo "$z" -d x; done
cp app.asar "x/$C/Resources/app.asar"; cp Info.plist "x/$C/Info.plist"
cd x
codesign --force --sign - "$A"
codesign --verify --deep --strict --verbose=1 "$A"
echo "chips: $(lipo -archs "$C/MacOS/TheEndgameIsMe")"
# the signed program really starts, without opening a window
ELECTRON_RUN_AS_NODE=1 "$C/MacOS/TheEndgameIsMe" -e "
  const s = require('fs').statSync('$PWD/$C/Resources/app.asar/app/game/index.html');
  console.log('electron', process.versions.electron, process.arch, 'reads the game:', s.size > 0);"
zip -q -9 ../signed.zip "$C/_CodeSignature/CodeResources" "$C/MacOS/TheEndgameIsMe" "$C/Resources/app.asar" "$C/Info.plist"
MAC
scp -q "$host:$tmp/signed.zip" "$out"
ls -l "$out"
