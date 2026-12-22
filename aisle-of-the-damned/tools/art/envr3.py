"""Hand-over from environment.py to props.py. The set dressing (everything in env_props.glb), the dungeon kit (dun_*) and the
loot (loot_*) are built by props.py now. environment.py still calls register() last, so this keeps it from writing the first
edition of those files over them: it takes them off environment.py's lists and leaves the trees, plants and rocks where
props.py can find them (environment.NATURE).
"""
import os

OURS = ('dun_door', 'dun_floor', 'dun_pillar', 'dun_stairs', 'dun_torch', 'dun_wall', 'loot_chest', 'loot_crate')


def register(prop, E):
    import inspect
    E.NATURE = {n: f for n, f in E.PROPS.items() if os.path.basename(inspect.getsourcefile(f)) == 'envprops.py'}
    E.PROPS.clear()
    for n in OURS: E.MODELS.pop(n, None)
    write = E.export_glb

    def export_glb(path, *a, **k):
        if os.path.basename(path) == 'env_props.glb':
            print('ENV env_props.glb is built by tools/art/props.py: left alone'); return None
        return write(path, *a, **k)
    E.export_glb = export_glb
