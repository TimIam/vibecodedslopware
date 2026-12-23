# 3.1 m, the lamp hangs over +X at (0.40, 2.17, 0): put a level's point light there.
from kit import *
p = Prop('lantern_post', kind='repeat', seed=8)
a = p.sculta()
p.paint([a['post'], a['foot']], top='#7d604a', wear=.55, dirt=.6, vary=.1)
iron = [o for o in a.values() if 'metal' in o['mat']]
p.paint(iron, wear=.8, dirt=.1)
# Capped one by one: together, the arm would shelter the lantern under it.
p.snow_cap([a['roof'], a['brim']], depth=.055, overhang=.4, angle=68, tris=130, res=1.3)
p.snow_cap(a['arm'], depth=.045, overhang=.4, tris=80)
p.snow_cap([a['post'], a['cap']], depth=.08, overhang=.35, angle=65, tris=70)
p.snow_cap(a['foot'], under=a['post'], depth=.06, tris=80)
p.snow_drift(a['foot'], height=.24, reach=.6, tris=110)
p.finish()
