# For the hills: 150 triangles with the outline of pine_a. Use it beyond about 40 m.
import trees
from trees import *
p = Prop('pine_far', kind='repeat', seed=3)
r = p.rnd; g, w = trees._Bag(), trees._Bag(); n = 6
tiers = [(.30, 1.85, 1.75), (1.35, 1.60, 1.7), (2.40, 1.30, 1.6), (3.45, 1.0, 1.5), (4.45, .72, 1.45), (5.35, .46, 1.95)]          # height, radius, tall
for i, (z, R, tall) in enumerate(tiers):
    a0 = i * 1.13; F = [(0, 1 + k, 1 + (k + 1) % (2 * n)) for k in range(2 * n)]; V, W = [Vector((0, 0, z + tall))], [Vector((0, 0, z + tall + .05))]
    for k in range(n):                  # a zigzag skirt of needles, and the snow on it, short of the points
        a, b = (a0 + math.pi * (2 * k + j + r.uniform(-.22, .22)) / n for j in (0, 1)); q = R * r.uniform(.86, 1.12); dz = r.uniform(-.16, .12)
        at = lambda a, rr, zz: Vector((math.cos(a) * rr, math.sin(a) * rr, zz))
        V += [at(a, q, z + dz), at(b, R * .66, z + tall * .24)]; W += [at(a, q * .85, z + dz + tall * .14 + .07), at(b, R * .57, z + tall * .30 + .12)]
    g.add(V, F, [((v - Vector((0, 0, z))).normalized() + UP * .3).normalized() for v in V], [(.45, .45, .5)] + [(.9, .9, .9), (.42, .44, .48)] * n)
    w.add(W, F, [((v - Vector((0, 0, z - .4))).normalized() + UP * .5).normalized() for v in W], [(.72, .82, .98)] + [(1, 1, 1), (.70, .81, .97)] * n)
p.tube([(0, 0, -.1), (0, 0, 1.1)], [.24, .17], 'srf_bark', '#5a463a', seg=3, caps=False, ao=0)
p.mesh(g.v, g.f, 'srfw_needle', '#1f5c3e', normals=g.n, tint=g.t, wear=0, dirt=0, ao=0, smooth=180)
p.mesh(w.v, w.f, SNOW, SNOW_TOP, normals=w.n, tint=w.t, snow=True, ao=0)
p.finish(budget=150)
