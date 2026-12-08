# The boss's look options, as plug-ins. boss.py imports every module in this folder and builds each entry of its
#
#     PARTS = { '<slot>_<index>_<name>': build_fn }
#
# into its own skinned mesh on the one shared armature of assets/boss.glb. The full contract (builder API, coordinates,
# attachment frames, size envelopes, a worked example) is docs/boss-rig.md; the short version:
#
#   * build_fn(B) adds geometry with B.add(verts, faces, material, weights, color) and the shape helpers on B.
#     Coordinates are DESIGN units: +X ahead, +Y the boss's left, +Z up; boss.py shrinks everything by 0.85 and blows
#     up whatever is weighted to the head bones by 1.18 about the top of the neck, as it does for the default look.
#   * a head build_fn returns {'mouth': (x, y, z)}: the mouth tip (where fire starts, where carried things sit).
#   * a limbs build_fn is build_fn(B, paw) and is called once per paw, for four, six and eight legs.
#   * optional module attributes: HIDES_LEGS = {'limbs_3_tentacles'} (limb styles that replace the whole leg).
#   * a module that fails to import, or a part that throws, is skipped with a traceback; the rest still builds.
#   * the same name in two modules: the later module (alphabetical) wins; boss.py's built-in placeholders lose to all.
#
# Names are fixed by LOOKS in the-endgame-is-me/js/world.js (index = the option's place in its list):

import importlib
import pkgutil
import traceback

SLOTS = {
    'head': ['snout', 'cyclops', 'croc', 'turtle', 'bird', 'booper'],
    'horns': ['bull', 'ram', 'antlers', 'none', 'short'],
    'neck': ['bare', 'mane', 'collar', 'long', 'frill'],
    'back': ['shag', 'plates', 'shell', 'mushrooms', 'batwings'],
    'tail': ['tuft', 'club', 'stinger', 'whip', 'fox', 'switch'],
    'limbs': ['claws', 'hooves', 'talons', 'tentacles'],
    'legs': ['four', 'six', 'eight', 'none'],
}
ORDER = ['head', 'horns', 'neck', 'back', 'tail', 'limbs', 'legs']
ALL_NAMES = ['%s_%d_%s' % (s, i, n) for s in ORDER for i, n in enumerate(SLOTS[s])]
LEG_SETS = [('F', 'B'), ('F', 'M', 'B'), ('F', 'N', 'O', 'B')]    # which leg pairs legs 0 / 1 / 2 show (3 = none)
LEG_SCALE = [1.0, 0.86, 0.72]                                      # how thick the legs and paws are drawn


def parse(name):
    """'horns_1_ram' -> ('horns', 1, 'ram'); raises ValueError on anything that is not a LOOKS option."""
    bits = name.split('_', 2)
    if len(bits) != 3 or bits[0] not in SLOTS or not bits[1].isdigit():
        raise ValueError('not <slot>_<index>_<name>: %r' % name)
    slot, i = bits[0], int(bits[1])
    if i >= len(SLOTS[slot]) or SLOTS[slot][i] != bits[2]:
        raise ValueError('%r is not an option; expected one of %s' % (name, [n for n in ALL_NAMES if n.startswith(slot)]))
    return slot, i, bits[2]


def load(log=print):
    """Imports every module here. Returns (parts, hides_legs): parts = {name: (build_fn, module name)}."""
    parts, hides = {}, set()
    for info in sorted(pkgutil.iter_modules(__path__), key=lambda m: m.name):
        try:
            mod = importlib.import_module(__name__ + '.' + info.name)
        except Exception:
            log('PLUGIN FAILED to import %s:\n%s' % (info.name, traceback.format_exc()))
            continue
        for name, fn in (getattr(mod, 'PARTS', None) or {}).items():
            try:
                parse(name)
            except ValueError as e:
                log('PLUGIN %s: skipped, %s' % (info.name, e))
                continue
            if name in parts:
                log('PLUGIN %s overrides %s from %s' % (info.name, name, parts[name][1]))
            parts[name] = (fn, info.name)
        hides |= set(getattr(mod, 'HIDES_LEGS', ()) or ())
    return parts, hides
