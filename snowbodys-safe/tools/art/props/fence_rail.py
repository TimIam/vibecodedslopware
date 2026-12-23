# One 2.4 m length of paddock fence, 1.15 m tall: put the next one 2.4 m along X and the rails meet end to end.
from kit import *
p = Prop('fence_rail', kind='repeat', seed=14)
r = p.rnd; wood = []
for x, a in ((-.78, -2.5), (.78, 1.8)):
    wood.append(p.box((.125, .125, 1.33), 'srf_wood', '#6f5644', at=(x, .055, .50), rot=(r.uniform(-2, 2), a, r.uniform(-6, 6)), bevel=.022, wonky=.008, wear=.5, dirt=.6, top='#8a705a'))
for z, h, tilt in ((.97, .15, .5), (.64, .145, -.7), (.31, .15, .4)):
    b = p.box((2.40, .042, h), 'srf_wood', mix('#7a6048', '#93795f', r.random()), at=(0, -.03, z), rot=(r.uniform(-2, 2), 0, 0), bevel=.012, wonky=.0, wear=.55, dirt=.5, vary=.16)
    p.tess(b, .7); k = r.random() * 9
    p.bend(b, lambda v, k=k, t=tilt: v + Vector((0, .010 * math.sin(v.x * 2.6 + k) * (1.2 - abs(v.x)), .017 * math.cos(v.x * math.pi / 2.4) * t)))
    wood.append(b)
    p.nails([(x + r.uniform(-.012, .012), -.052, z + dz) for x in (-.78, .78) for dz in (-.035, .035)], r=.013)
p.snow_cap(wood, depth=.07, overhang=.42, bridge=.3, tris=400)
p.snow_drift(wood[:2], height=.17, reach=.42, tris=170)
p.finish()
