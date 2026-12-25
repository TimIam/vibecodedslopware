# UPTIME — Garage to Hyperscale

UPTIME: Garage to Hyperscale, a 3D data-center idle game (three.js, no build step).

- `DESIGN.md` is the spec.
- 3D assets are built in Blender by `build_assets.py` (`"C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background --factory-startup --python datacenter/build_assets.py` → `assets/*.glb`; `assets/preview.html` views them).
- `tools/econ_sim.js` is the economy simulator the numbers were tuned with; `tools/shot.mjs` takes headless screenshots with console capture (needs `npm install`); `tools/sim_test.mjs` runs with `node --test`.
- Read `DESIGN.md` section 14 (the module contract) before follow-up work, and keep ids the same as the mesh names in the GLB files.
- Checks: `node --test datacenter/tools/sim_test.mjs` and `node datacenter/tools/data_check.mjs`. Re-run the economy sim before changing any number.
- `datacenter/tools/shot.mjs` is the headless screenshot tool other games borrow.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.
