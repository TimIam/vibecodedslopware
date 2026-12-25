"""Finished monster and boss models for Aisle of the Damned (replaces the mon_* and boss_* blockouts).

  "C:\\Program Files\\Blender Foundation\\Blender 5.1\\blender.exe" --background --factory-startup \
      --python aisle-of-the-damned/tools/art/monsters.py -- [name ...]

No names = every model. Each model is one skinned GLB in assets/blockout/ with the clips
idle, move, attack, hit, death (js/models.js plays them). The kit is tools/art/monlib.py; the model
definitions live in the mon_*.py files next to this one. Contact sheet: tools/art/monsheet.py.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import monlib
import mon_critters      # noqa: F401  small beasts, bugs, birds, blobs
for _mod in ('mon_folk', 'mon_beasts', 'mon_things', 'mon_freezer', 'mon_bosses_a', 'mon_bosses_b', 'mon_bosses_c', 'mon_bosses_d', 'mon_deeps', 'mon_deeps_bosses', 'mon_pantry', 'mon_lostfound', 'mon_closing', 'mon_cellar', 'mon_bosses_cellar', 'mon_bone_pantry', 'mon_bosses_ember', 'mon_bosses_freezer', 'mon_bosses_e', 'mon_bosses_f'):
    try:
        __import__(_mod)
    except ModuleNotFoundError as e:
        if e.name != _mod:
            raise
import mon_ember          # noqa: E402,F401  the Ember Warehouse's packs
import mon_ember_hound    # noqa: E402,F401

import mon_stock          # noqa: E402,F401  the farm's cow and sheep
import mon_bosses_lost     # noqa: F401  the Lost & Found's own: The Odd Sock, The Heap of Unclaimed Things
import mon_water          # noqa: E402,F401  what lives in the rivers and lakes

if __name__ == "__main__":
    monlib.run()
