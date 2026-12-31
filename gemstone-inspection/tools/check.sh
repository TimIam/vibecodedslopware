#!/bin/bash
# The Unreal project's own tests, on the stones the browser makes (same compiler as gem.wasm), side by side.   wsl -e bash gemstone-inspection/tools/check.sh
cd "$(dirname "$0")" && mkdir -p out/Saved/See out/Saved/Inst out/Saved/Looks && rm -f out/failed
for t in tests/stones tests/cuts tests/test_core tests/test_play tests/test_instruments tests/visibility tests/test_make test_bridge; do { rm -f out/$(basename $t); bash host.sh $t.cpp out/$(basename $t) || echo "build:$(basename $t)" >> out/failed; } & done; wait
if [ -e out/failed ]; then echo "FAILED: $(tr '\n' ' ' < out/failed)"; exit 1; fi      # never an old build of a test that no longer compiles
cd out && ./test_bridge > native.txt
K=(coloured_crystal clear_crystal sulphide_rosette graphite_flake feather pinpoints twinning_wisp ib_needles metal_flux black_specks growth_plane parallel_needles round_bubble silk_long silk_broken natural_crystal healed_fracture snowball discoid filled_fracture flat_bubble flux_veil flux_drops platinum octahedra_rows pore_layer growth_sectors octahedral_graining facet_doubling curved_striae angular_zoning glass_swirls grain_mosaic
   three_phase growth_tubes mica pyrite amphibole nail_head oil_residue metal_crumbs join_bubbles carbonic_cavity ink_spots blue_cracks chevron seed_plate colour_sheet colour_skin)
run() { local o; o=$(nice -n 12 "${@:2}" 2>&1) || echo "$1" >> failed; echo "$o" | grep -v "^ok" | tail -4 | sed "s/^/[$1] /"; }
run make ./test_make & run stones ./stones & run cuts ./cuts & run core ./test_core ${STONES:-40} & run play ./test_play ${CASES:-60} & run instruments ./test_instruments 2 &
P=${P:-6}; for ((i = 0; i < P; i++)); do a=""; for ((k = i; k < ${#K[@]}; k += P)); do a+=",${K[k]}"; done; run seen$i ./visibility 110 20 3 "${a#,}" & done; wait
if [ -e failed ]; then echo "FAILED: $(tr '\n' ' ' < failed)"; exit 1; fi; echo "all checks passed"
