# The everyday spruce: a full, even cone, 7.4 m.
from trees import *
p = Prop('pine_a', seed=11)
conifer(p, 7.4, 1.95, 11, bare=.75, trunk=.17, per=(6, 3.5), teeth=(6, 2), st=(4, 2), droop=(.72, .8), colour='#1f5c3e', tight=.17)
p.finish()
