# The snow ghost: a tall narrow spire with short, heavily loaded boughs, 9.6 m.
from trees import *
p = Prop('pine_b', seed=23)
conifer(p, 9.6, 1.2, 16, bare=.6, trunk=.17, per=(4, 4), droop=(1.0, 1.0), snow=(.21, .13), teeth=(4, 2), st=(4, 2), taper=.75, width=.52, colour='#175a48', core=.5, top=.7, jitter=.17, tight=.31)
p.finish()
