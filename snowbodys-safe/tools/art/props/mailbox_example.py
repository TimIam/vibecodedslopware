from kit import *
p = Prop('mailbox_example', kind='repeat', seed=4)
a = p.sculta()
p.paint([a['post'], a['arm'], a['brace']], wear=.5, dirt=.6)
p.paint([a['tin'], a['door']], top='#46708f', wear=.6)
p.snow_cap(depth=.09)
p.snow_drift([a['post']], height=.2, reach=.5)
p.finish()
