#!/bin/bash
# The original shader's pictures, on half of this PC's processor. Run in WSL.
cd "$(dirname "$0")" && mkdir -p out && rm -f out/pictures-*.bin && bash host.sh pictures.cpp out/pictures || exit 1
N=${N:-$(($(nproc) / 2))}; for ((i = 0; i < N; i++)); do nice -n 12 out/pictures $i $N > out/pictures-$i.bin & done; wait; ls out/*.bin | wc -l
