import math
from pathlib import Path
p=[]
def emit(s):p.append(s)
def tup(a):return '('+','.join(f'{v:.5f}' for v in a)+')'
def ell(x,y,z,sx,sy,sz):return f'sphere(1) | scale{tup((sx,sy,sz))} | move{tup((x,y,z))}'
def loft(name,rings,n=64):
    rr=[]
    for z,rx,front,back in rings:
        pts=[]
        for i in range(n):
            a=2*math.pi*i/n;c=math.cos(a);x=rx*math.sin(a);y=-front*c if c>=0 else -back*c
            pts.append(tup((x,y)))
        rr.append('('+str(z)+',['+','.join(pts)+'])')
    emit(name+' = loft(['+','.join(rr)+']) | smooth(angle=70)')
loft('socle',[(0,1.42,.85,.85),(.13,1.42,.85,.85),(.2,1.3,.76,.76),(.32,1.27,.74,.74),(.45,1.15,.68,.68)])
loft('coat',[(.38,1.12,.65,.65),(.7,1.65,.7,.69),(1.15,1.8,.66,.66),(1.5,1.7,.61,.63),(1.82,1.4,.55,.58),(2.1,.97,.47,.5),(2.35,.58,.41,.43),(2.58,.44,.36,.36)])
loft('neck',[(2.15,.47,.34,.39),(2.65,.42,.35,.43),(3.1,.45,.38,.44),(3.53,.58,.49,.5)])
loft('head',[(3.12,.28,.37,.28),(3.25,.44,.56,.4),(3.45,.59,.66,.51),(3.65,.65,.66,.56),(3.88,.68,.64,.6),(4.08,.7,.65,.65),(4.3,.77,.61,.7),(4.48,.85,.65,.74),(4.67,.86,.67,.77),(4.84,.83,.65,.8),(5.02,.84,.69,.81),(5.2,.88,.73,.82),(5.45,.89,.73,.79),(5.65,.83,.66,.72),(5.83,.68,.53,.59),(5.96,.4,.29,.36),(6.01,.03,.03,.03)])
# deep sockets, narrow hollows under prominent malar bones
for s in [-1,1]:
 emit(f'head = head | cut({ell(s*.38,-.64,4.86,.31,.19,.18)})')
 emit(f'head = head | cut({ell(s*.65,-.41,4.17,.21,.15,.29)})')
# long angular nose, descending bridge and broad drooping tip
loft('nose',[(4.25,.13,.93,-.50),(4.30,.21,1.05,-.51),(4.4,.17,1.12,-.53),(4.55,.13,1.00,-.55),(4.8,.115,.85,-.56),(5.02,.13,.73,-.55)])
for s in [-1,1]:
 emit(f'nose = nose | add({ell(s*.16,-.85,4.32,.125,.15,.105)}) | cut({ell(s*.15,-.95,4.275,.064,.075,.045)})')
# eyelids and half-shadowed eyes
for s in [-1,1]:
 emit(f'eye{int(s+1)} = {ell(s*.38,-.53,4.845,.20,.06,.07)} | smooth(angle=65)')
 pts=[(s*(.17+i*.07),-.66-.026*math.sin(math.pi*i/6),4.85+.075*math.sin(math.pi*i/6)) for i in range(7)]
 emit('lid'+str(int(s+1))+' = tube(['+','.join(map(tup,pts))+'],r=.028) | smooth(angle=70)')
 pts=[(s*(.14+i*.085),-.67+.08*i/6,5.035+.045*math.sin(math.pi*i/6)-.045*i/6) for i in range(7)]
 emit('brow'+str(int(s+1))+' = tube(['+','.join(map(tup,pts))+'],r=.035) | smooth(angle=70)')
# restrained mouth, projecting lips, no moustache
emit('muzzle = '+ell(0,-.616,4.025,.33,.065,.12)+' | smooth(angle=70)')
pts=[(-.32,-.656,4.005),(-.22,-.703,4.019),(-.1,-.721,4.026),(0,-.727,4.012),(.11,-.719,4.025),(.24,-.695,4.009),(.32,-.651,3.994)]
emit('muzzle = muzzle | cut(tube(['+','.join(map(tup,pts))+'],r=.016))')
emit('lower_lip = '+ell(.015,-.677,3.965,.245,.042,.043)+' | smooth(angle=70)')
# beard frames bare upper lip and long chin
loft('beard',[(3.12,.24,.48,.18),(3.22,.43,.69,.25),(3.38,.56,.75,.3),(3.56,.64,.71,.3),(3.76,.66,.64,.29),(3.9,.65,.55,.28)])
for s in [-1,1]:
 emit('beard = beard | add('+ell(s*.59,-.22,4.01,.16,.23,.53)+')')
# beard central upper edge slopes down beneath mouth
emit('beard = beard | cut('+ell(0,-.63,4.04,.46,.3,.27)+')')
for s in [-1,1]:
 for j in range(7):
  x=s*(.13+j*.066)
  pts=[(x*1.02,-.731+abs(x)*.12,3.29),(x*1.16,-.75+abs(x)*.12,3.47),(x*1.2,-.705+abs(x)*.12,3.63)]
  emit('beard = beard | cut(tube(['+','.join(map(tup,pts))+'],r=.012))')
emit('beard = beard | smooth(angle=65)')
# ears with concha, antihelix, attached lobes
for s in [-1,1]:
 nm='ear'+str(int(s+1));emit(nm+' = '+ell(s*.87,.035,4.57,.19,.135,.34)+' | cut('+ell(s*.928,-.07,4.6,.104,.1,.23)+') | smooth(angle=70)')
 emit('tragus'+str(int(s+1))+' = '+ell(s*.852,-.07,4.54,.073,.09,.12)+' | smooth(angle=70)')
# hair cap with irregular high forehead, swept lock
loft('hair',[(5.48,.88,.66,.81),(5.68,.87,.69,.82),(5.89,.76,.59,.73),(6.05,.58,.44,.55),(6.14,.32,.22,.31),(6.17,.02,.02,.02)])
for s in [-1,1]:
 emit('lock'+str(int(s+1))+' = '+ell(s*.815,.21,5.18,.085,.39,.48)+' | smooth(angle=70)')
# swept locks carved over the crown
for j in range(11):
 pts=[]
 for i in range(10):
  t=i/9;x=-.75+1.45*t;z=5.61+.48*math.sin(math.pi*t)+j*.008;y=-.53+j*.092+.1*math.sin(math.pi*t)
  pts.append((x,y,z))
 emit('hair = hair | cut(tube(['+','.join(map(tup,pts))+'],r=.018))')
# shirt front and lapels in broad tailored planes
emit('shirt = extrude2d([(-.49,2.26),(0,1.26),(.49,2.26)],z0=-.02,z1=.08) | rot(90,0,0) | move(0,-.59,0)')
# use sheets for dimensional lapels
for s in [-1,1]:
 rows=[[(s*.43,-.45,2.52),(s*.64,-.49,2.27),(s*.86,-.5,2.13)],[(s*.19,-.67,1.32),(s*.58,-.7,1.7),(s*1.08,-.59,1.86)]]
 emit('lapel'+str(int(s+1))+' = sheet(['+','.join('['+','.join(map(tup,r))+']' for r in rows)+'],t=.07) | smooth(angle=25)')
 emit('collar'+str(int(s+1))+' = '+ell(s*.25,-.43,2.42,.22,.07,.15)+' | rot(0,0,0) | smooth(angle=40)')
emit('tie = '+ell(0,-.605,2.26,.17,.085,.1)+' | smooth(angle=40)')
for s in [-1,1]:emit('bow'+str(int(s+1))+' = '+ell(s*.22,-.6,2.27,.2,.07,.12)+' | smooth(angle=35)')
emit('signature = text3d("GPT-6.1 Sol",height=.16,depth=.018) | rot(90,0,180) | align(x,center,0) | move(0,.752,.23)')
# merge anatomy into a continuous carving and soften the junctions
parts=['nose','muzzle','lower_lip','beard','brow0','brow2','lid0','lid2','ear0','ear2','tragus0','tragus2']
for part in parts:
 emit('head = head | add('+part+') | remesh(voxel_size=.04)')
 emit('del("'+part+'")')
emit('head = head | remesh(voxel_size=.042) | smooth(angle=75)')
# fine weathering furrows in forehead, nasolabial folds and the lower lids
for sgn in [-1,1]:
 pts=[(sgn*.23,-.72,5.12),(sgn*.25,-.735,5.24),(sgn*.28,-.725,5.35)]
 emit('head = head | cut(tube(['+','.join(map(tup,pts))+'],r=.012))')
 pts=[(sgn*.25,-.644,4.31),(sgn*.32,-.639,4.2),(sgn*.37,-.606,4.05),(sgn*.37,-.59,3.95)]
 emit('head = head | cut(tube(['+','.join(map(tup,pts))+'],r=.017))')
for zz in [5.3,5.39]:
 pts=[(-.48,-.61,zz),(-.27,-.705,zz+.015),(0,-.735,zz+.02),(.27,-.705,zz+.012),(.48,-.61,zz)]
 emit('head = head | cut(tube(['+','.join(map(tup,pts))+'],r=.009))')
# restore the precise incised features after the broad modelling
pts=[(-.31,-.64,4.005),(-.20,-.682,4.017),(0,-.699,4.008),(.20,-.682,4.01),(.32,-.64,3.995)]
emit('head = head | cut(tube(['+','.join(map(tup,pts))+'],r=.027))')
for sg in [-1,1]:
 emit('head = head | cut('+ell(sg*.38,-.655,4.86,.265,.155,.132)+')')
 pts=[(sg*.18,-.64,4.865),(sg*.28,-.64,4.92),(sg*.40,-.625,4.94),(sg*.53,-.62,4.9),(sg*.61,-.56,4.85)]
 emit('head = head | add(tube(['+','.join(map(tup,pts))+'],r=.021))')
 pts=[(sg*.69,-.42,4.39),(sg*.62,-.49,4.17),(sg*.53,-.54,3.94),(sg*.34,-.66,3.77)]
 emit('head = head | cut(tube(['+','.join(map(tup,pts))+'],r=.023))')
emit('head = head | smooth(angle=75)')
emit('coat = coat | subsurf(levels=2) | smooth(angle=75)')
emit('hair = hair | add(lock0) | add(lock2) | remesh(voxel_size=.0337)')
emit('del("lock0")');emit('del("lock2")')
emit('hair = hair | cut('+ell(.18,-.68,5.40,.68,.29,.27)+') | smooth(angle=75)')
for j in range(8):
 pts=[]
 for i in range(12):
  t=i/11;x=-.76+1.5*t;y=-.43+j*.13;z=5.70+.40*math.sin(math.pi*t)-.018*j
  pts.append((x,y,z))
 emit('hair = hair | cut(tube(['+','.join(map(tup,pts))+'],r=.024))')
for part in ['head','eye0','eye2','hair']:
 emit(part+' = '+part+' | move(0,0,-.28)')
for part in ['head','eye0','eye2','hair','coat','neck','shirt','socle','signature','lapel0','lapel2','collar0','collar2','tie','bow0','bow2']:
 emit(part+' = '+part+' | mat("marble",color=(.93,.925,.91),roughness=.65)')
Path('bust.sculta').write_text('\n'.join(p))
Path('statement.txt').write_text('I sought the exhausted patience of Lincoln: a tall, furrowed face, deep-set eyes and an unadorned mouth held above the weight of the beard. The broad coat and quiet socle lend his spare, uneven features the stillness of marble.')
