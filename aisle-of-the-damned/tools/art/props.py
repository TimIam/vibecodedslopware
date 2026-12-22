"""The set dressing of Aisle of the Damned, second edition: every prop of the scatter atlas (assets/blockout/env_props.glb),
the dungeon kit (dun_*) and the loot (loot_*).

  "C:\\Program Files\\Blender Foundation\\Blender 5.1\\blender.exe" --background --factory-startup --python aisle-of-the-damned/tools/art/props.py
  options after `--`:  --only name,name   build just these (the rest of the atlas is kept from the file)    --stats   print every row

Hard-surface pieces come from tools/art/sculta/props/*.sculta (needs `sculta` on the PATH), the rest from propkit.py.
Trees, plants and rocks are still the first edition's (envprops.py) until NATURE's own file replaces them.
"""
import os, sys, time, json, struct, importlib
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
opt = lambda k, d=None: ARGS[ARGS.index('--' + k) + 1] if '--' + k in ARGS else d
ONLY = set(opt('only').split(',')) if opt('only') else None
OUT = opt('out') or os.path.join(os.path.dirname(os.path.dirname(HERE)), 'assets', 'blockout')
import propkit as K

ATLAS, KIT = {}, {}


# what players stand next to: the rounder budget (twice the guide's); everything else is scattered by the hundred
NEAR = set('barrel barrels crate crates sacks campfire lamp_post lamp_post_fae lamp_post_shadow lamp_post_moss lamp_post_brass lamp_post_tusk signpost cart stall_a stall_b stall_c stall_moss stall_brass stall_tusk stall_fae '
           'well bench gate_arch dun_entrance boiler workbench freezer_chest shrine crypt cow sheep ox snail cook_pot drum_fire snowman mine_frame '
           'dun_door dun_torch dun_pillar dun_stairs loot_chest loot_crate d_brazier d_shelf d_pallet'.split())


def prop(name, **kw):
    return lambda fn: ATLAS.__setitem__(name, (fn, kw)) or fn


def kit(name, **kw):
    return lambda fn: KIT.__setitem__(name, (fn, kw)) or fn


def build(name, table):
    fn, kw = table[name]; t0 = time.time(); p = K.Prop(name); p.near = name in NEAR
    for k, v in kw.items(): setattr(p, k, v)
    fn(p); prims = K.finish(p)
    zs = [q[2] for x in p.p for q in x.v]; xs = [q[0] for x in p.p for q in x.v]; ys = [q[1] for x in p.p for q in x.v]
    print(f'PROP {name:16s} {K.tris(prims):5d} tris {sum(len(q["pos"]) for q in prims.values()):5d} verts  mats {len(prims)} {",".join(sorted(prims))}  x {min(xs):.2f}..{max(xs):.2f} y {min(ys):.2f}..{max(ys):.2f} z {min(zs):.2f}..{max(zs):.2f}  {time.time() - t0:.1f}s', flush=True)
    return prims


def nature():
    """The first edition's trees, plants and rocks, as they were."""
    argv = sys.argv; sys.argv = [argv[0], '--', '--only', '__none__']
    try:
        import environment as E
    finally:
        sys.argv = argv
    out = {}
    for name, fn in E.NATURE.items():
        m = E.Model(name); fn(m); out[name] = K.from_model(m)
    return out


def main():
    mods = [m for m in ('props_town', 'props_race', 'props_land', 'props_life', 'props_dungeon') if os.path.exists(os.path.join(HERE, m + '.py'))]
    for m in mods: importlib.import_module(m).register(prop, kit)
    for name in KIT:
        if ONLY and name not in ONLY: continue
        n = K.write_glb(os.path.join(OUT, name + '.glb'), [(name, build(name, KIT))], first=('srf_stone_block', 'srf_stone_smooth', 'srf_timber'))
        print('PROP wrote', name, n)
    want = [n for n in ATLAS if not ONLY or n in ONLY]
    if ONLY and not want: return
    # finished rows are cached between runs (temp folder), so that one prop can be rebuilt without the others
    import pickle, tempfile
    cf = os.path.join(tempfile.gettempdir(), 'aotd_props_cache.pkl'); cache = {}
    if ONLY and os.path.exists(cf): cache = pickle.load(open(cf, 'rb'))
    if not cache.get('__nature__'): cache['__nature__'] = nature()
    for n in want: cache[n] = build(n, ATLAS)
    pickle.dump(cache, open(cf, 'wb'))
    items = list(cache['__nature__'].items()) + [(n, cache[n]) for n in ATLAS if n in cache]
    size = K.write_glb(os.path.join(OUT, 'env_props.glb'), items)
    print('PROP atlas', len(items), 'props', sum(K.tris(p) for _, p in items), 'tris', size, 'bytes')


main()
