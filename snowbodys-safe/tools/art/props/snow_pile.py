# What the plough left: a waist-high heap with slabs sticking out of it. 2.5 x 1.6 m, 1.0 m tall.
from kit import *
p = Prop('snow_pile', kind='repeat', seed=9)
r = p.rnd
L = [(-.55, .05, .18, .72, .60, .62), (.35, -.02, .22, .74, .62, .70), (.02, .10, .42, .55, .45, .52), (-1.0, -.10, .02, .42, .42, .30), (.98, .12, .02, .40, .42, .34), (.1, -.52, .02, .62, .34, .30), (-.2, .56, .02, .60, .32, .34)]
p.snow_lumps(L, blend=.16, rough=.055, tris=700)
for x, y, z, s, a in [(-.66, -.42, .42, .42, 20), (.46, -.46, .46, .50, -35), (.10, -.10, .90, .46, 60), (1.00, -.26, .22, .34, 10), (-1.02, .24, .24, .38, 75), (.56, .44, .46, .44, 130), (-.35, .48, .50, .36, 200), (-1.0, -.55, .05, .20, 40), (1.22, -.50, .05, .17, 0), (.15, -.92, .04, .15, 70)]:
    # a slab the blade broke off, packed hard, its edges already softening
    p.box((s, s * r.uniform(.65, .85), s * r.uniform(.42, .6)), SNOW, SNOW_TOP, at=(x, y, z), rot=(r.uniform(-26, 26), r.uniform(-26, 26), a), bevel=s * .15, segs=1, wonky=s * .10, snow=1, smooth=70)
p.finish()
