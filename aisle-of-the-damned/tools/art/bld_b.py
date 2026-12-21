"""The second-edition buildings of the mosskin, the tusklings and the glimmerfae, Vane's warehouse, the cellar hatch
and the ferry dock (docs/ART-2.md). Writes assets/blockout/bld_*.glb.

  blender --background --factory-startup --python tools/art/bld_b.py [-- --only bld_house_mosskin,bld_store_* --out <dir> --fast]

--fast: a rough occlusion bake (for looking at shapes). Kit: bld_b_kit.py, shared pieces: bld_b_parts.py, one file per
people: bld_b_mosskin.py, bld_b_tuskling.py, bld_b_glimmerfae.py, bld_b_places.py. Hard-surface parts come from Sculta
(tools/art/sculta/houses-b/*.sculta), evaluated at build time.
"""
import fnmatch, os, sys, time
import bpy
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True
import bld_b_kit as K

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def arg(k, d=None):
    return ARGS[ARGS.index('--' + k) + 1] if '--' + k in ARGS else d


OUT = arg('out', os.path.join(HERE, '..', '..', 'assets', 'blockout'))
ONLY = [x for x in (arg('only', '') or '').split(',') if x]
FAST = '--fast' in ARGS
MODELS = {}


def model(name, dirt='#4a3f30'):
    def deco(fn):
        MODELS[name] = (fn, dirt)
        return fn
    return deco


for part in ('bld_b_mosskin', 'bld_b_tuskling', 'bld_b_glimmerfae', 'bld_b_places'):
    if os.path.exists(os.path.join(HERE, part + '.py')):
        __import__(part).register(model)

os.makedirs(OUT, exist_ok=True)
for name, (fn, dirt) in MODELS.items():
    if ONLY and not any(fnmatch.fnmatch(name, p) for p in ONLY):
        continue
    t0 = time.time()
    K.clear_scene()
    b = K.B(name, dirt)
    fn(b)
    ob = b.finish(rays=10 if FAST else 30)
    tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    mn = [min(v.co[i] for v in ob.data.vertices) for i in range(3)]
    mx = [max(v.co[i] for v in ob.data.vertices) for i in range(3)]
    f = os.path.join(OUT, name + '.glb')
    K.export_glb(f)
    print(f'BLD {name:28s} {tris:6d} tris {os.path.getsize(f) // 1024:5d} KB  w {mx[0] - mn[0]:.2f} d {mx[1] - mn[1]:.2f} h {mx[2]:.2f}  '
          f'x {mn[0]:.2f}..{mx[0]:.2f} y {mn[1]:.2f}..{mx[1]:.2f} z {mn[2]:.2f}  mats {" ".join(b.mats)}  {time.time() - t0:.0f} s', flush=True)
