# Bear Run

Bear Run, a 3D downhill game with something on your tail.

- Plain ES modules, no build (three.js 0.185.1 from jsDelivr; its glTF loader is vendored in `bear-run/vendor/`, pointed at that same build).
- The models, their textures, the mountain panorama and the snow surface are made in Blender by the scripts in `bear-run/blender/` (`pip install bpy pillow`, then `python make_trees.py` and the other `make_*.py`; everything is procedural) and committed in `bear-run/assets/` (about 3.5 MB).
- The rider is jointed and posed in code, and the bear and yeti are skinned to skeletons built at real proportions (`make_beasts.py`: bones first, then muscle, fat and coat), which the game drives with a planted-foot gait (`makeBeast`, `applyBeast` in `game.js`).
- Phones get a lighter frame (the `Q` table in `game.js`) and every device scales its render resolution to hold its frame rate.
- Four rides with their own physics in the `RIDES` table: skis, then a snowboard, a snowmobile and a bear, unlocked by the farthest distance reached in one run (2,000 / 5,000 / 10,000 m, saved in `localStorage`).
- The bear is chased by a yeti.
- Chase or top-down camera (C).
- Music is generated too: three looping tracks (lo-fi chill, alpine run, yeti chase) in the `TRACK_DEFS` table, cycled with Tab.
- A snowstorm closes in past 5,000 m.

Shared rules (committing, versions, deploying) are in the top-level `CLAUDE.md`.
