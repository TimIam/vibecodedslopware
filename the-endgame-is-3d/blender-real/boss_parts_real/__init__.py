# Helpers of blender-real/boss.py (the real-look boss). Not plug-ins: boss.py imports these by name.
#
#   sdf.py     signed-distance sculpting in numpy (ellipsoids, round cones, smooth unions and cuts) + surface nets
#   body.py    the beast's anatomy as SDF primitives -> one fused, decimated surface (torso, legs, paws, upper head)
#   coat.py    hanks of hair (the big modelled locks), the default coat's layout, the fur shell parameters
#   head.py    eyes and lids, ears, the lower jaw, teeth, the nose leather
#   parts.py   the default look's plug-in parts: bull horns, tufted tail, claws
#   finish.py  real materials, vertex colours, ambient occlusion, the README, previews
#
# The other look options (round 2): each defines PARTS = {'<slot>_<index>_<name>': build_fn} like a module of
# blender/boss_parts/, and boss.py puts them in place of the toon parts of the same name (REAL_MODULES there):
#
#   kit.py     what they share: sculpting with a disk cache (also from the body's own field), tubes, mesh splitting,
#              eyes, scutes, colours
#   heads.py   cyclops, croc, turtle, bird, Booper       horns.py   ram, antlers, short
#   necks.py   mane, collar, Long neck, frill            backs.py   plates, shell, mushrooms, bat wings
#   tails.py   club, stinger, whip, fox, switch          limbs.py   hooves, talons, tentacles
#   legs.py    six, eight, none (the slug's foot)
