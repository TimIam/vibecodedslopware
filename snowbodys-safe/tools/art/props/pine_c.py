# The youngster: squat and bushy, 3.7 m, its top bowed over by the snow.
from trees import *
p = Prop('pine_c', seed=5)
bow = lambda z: (.62 * max(0, (z - 1.7) / 2.0) ** 2.1, -.12 * max(0, (z - 1.7) / 2.0) ** 2)
conifer(p, 3.7, 1.35, 8, bare=.22, trunk=.10, per=(7, 4), droop=(.62, .95), snow=(.16, .10), teeth=(5, 2), st=(4, 2), taper=.85, width=.44, axis=bow, colour='#246b3f', top=.42, crown=1.15, belly=.12, base_drift=.7, tight=.27)
p.finish()
