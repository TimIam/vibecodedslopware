"""The buildings of the Hearthfolk, the Brassborn and Brindlemarket, second art pass.

  blender --background --factory-startup --python aisle-of-the-damned/tools/art/bld_a.py -- [--only a,b] [--out dir] [--parts dir]

First `node tools/art/sculta/houses-a/build.mjs <dir>` turns the Sculta sources into parts (bld_a.mjs does both).
Each function is one GLB in assets/blockout: scale, origin, facing, footprint as docs/MODELS.md; the door is at
x = 0 on -Y, where js/city.js puts the door of every plot. Shapes and paint: bldkit.py.
"""
import sys, os, math, time
here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, here)
import bldkit as K
from bldkit import B, mix, mul, ns, sm, TAU
from mathutils import Vector

MODELS = {}


def model(name, **o):
    def d(f):
        MODELS[name] = (f, o)
        return f
    return d


import bld_a_hearth, bld_a_brass, bld_a_town
for mod in (bld_a_hearth, bld_a_brass, bld_a_town):
    mod.register(model)


def main():
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    opt = lambda k, d=None: a[a.index('--' + k) + 1] if '--' + k in a else d
    out = opt('out', os.path.join(here, '..', '..', 'assets', 'blockout'))
    only = opt('only')
    names = [n for n in MODELS if not only or n in only.split(',')]
    K.clear()
    K.load_parts(opt('parts', os.path.join(here, 'sculta', 'houses-a', 'out')))
    for n in names:
        t0 = time.time()
        f, o = MODELS[n]
        m = B(n, o.get('seed', 1))
        f(m)
        rm = o.get('remap', {})
        m.M = [rm.get(x, x) for x in m.M]
        t, bb, by = m.stats()
        ob = m.object(rays=int(opt('rays', 20)), dirt=o.get('dirt', 0.45))
        size = K.export(os.path.join(out, n + '.glb'), ob)
        print(f"BLD {n}: {t} tris, {size // 1024} KB, x {bb[0]:.2f}..{bb[1]:.2f} y {bb[2]:.2f}..{bb[3]:.2f} z {bb[4]:.2f}..{bb[5]:.2f}, {len(by)} mats {by} ({time.time() - t0:.1f} s)")
        if m.prof:
            print('BLD   ', dict(sorted(m.prof.items(), key=lambda q: -q[1])))
        K.clear()


main()
