import math
from pathlib import Path
P=[]
def fmt(v):
 if isinstance(v,(list,tuple)): return '('+','.join(fmt(x) for x in v)+')'
 return str(round(v,5))
def part(name,expr): P.append(name+' = '+expr+' | smooth(angle=65)')
def loft(name,rings): part(name,'loft(['+','.join('('+fmt(z)+',['+','.join(fmt(p) for p in pts)+'])' for z,pts in rings)+'],t=0,segs=128)')
def ell(name,at,sc): part(name,'sphere(1) | scale'+fmt(sc)+' | move'+fmt(at))
def tube(name,pts,r): part(name,'tube(['+','.join(fmt(p) for p in pts)+'],r='+str(r)+')')
def interp(z,profile):
 for i in range(len(profile)-1):
  a,b=profile[i],profile[i+1]
  if a[0]<=z<=b[0]:
   t=(z-a[0])/(b[0]-a[0]);h=b[0]-a[0]
   prev=profile[max(0,i-1)];nxt=profile[min(len(profile)-1,i+2)]
   values=[]
   for j in range(1,len(a)):
    m0=(b[j]-prev[j])/(b[0]-prev[0]);m1=(nxt[j]-a[j])/(nxt[0]-a[0])
    values.append((2*t**3-3*t*t+1)*a[j]+(t**3-2*t*t+t)*h*m0+(-2*t**3+3*t*t)*b[j]+(t**3-t*t)*h*m1)
   return values
 return profile[-1][1:]
def g(x,z,cx,cz,sx,sz): return math.exp(-((x-cx)/sx)**2-((z-cz)/sz)**2)
# Low circular museum socle
part('foot','revolve([(0,0),(.83,0),(.88,.055),(.88,.16),(.80,.22),(.69,.23),(.67,.30),(.64,.34),(.63,.45),(.72,.51),(0,.51)],segs=96)')
# Tailored coat silhouette, broad shoulder cut, narrow neck
rings=[]
prof=[(.47,.61,.37,.09),(.65,.86,.46,.10),(1.05,1.27,.49,.12),(1.37,1.48,.43,.15),(1.62,1.43,.40,.17),(1.90,1.12,.37,.19),(2.12,.73,.34,.20),(2.35,.43,.32,.20),(2.57,.34,.29,.19)]
for j in range(65):
 z=.47+2.1*j/64;w,d,cy=interp(z,prof)
 rings.append((z,[(w*math.sin(a),cy-d*math.cos(a)) for a in [2*math.pi*i/96 for i in range(96)]]))
loft('coat',rings)
ell('neck',(0,.14,2.67),(.36,.34,.69))
# Shirt and folded lapels use thin sculpted relief sheets
part('shirt','loft([(1.43,[(-.20,-.375),(.20,-.375),(.19,-.25),(-.19,-.25)]),(2.25,[(-.30,-.23),(.30,-.23),(.26,.05),(-.26,.05)]),(2.63,[(-.29,-.16),(.29,-.16),(.23,.08),(-.23,.08)])],t=0)')
for s in [-1,1]:
 part('lapel'+str(s).replace('-','m'),'sheet([['+','.join(fmt((s*x,y,z)) for x,y,z in [(0.18,-.39,1.17),(.54,-.35,1.65),(.74,-.25,1.92)])+'],['+','.join(fmt((s*x,y,z)) for x,y,z in [(.20,-.48,1.28),(.34,-.46,1.84),(.44,-.34,2.26)])+'],['+','.join(fmt((s*x,y,z)) for x,y,z in [(.23,-.40,1.51),(.23,-.40,2.05),(.32,-.23,2.40)])+']],t=.06)')
 part('collar'+str(s).replace('-','m'),'sheet([['+','.join(fmt((s*x,y,z)) for x,y,z in [(.025,-.29,2.31),(.20,-.33,2.14),(.35,-.21,2.48)])+'],['+','.join(fmt((s*x,y,z)) for x,y,z in [(.04,-.21,2.54),(.22,-.24,2.49),(.32,-.13,2.65)])+']],t=.045)')
ell('tie_knot',(0,-.345,2.29),(.105,.075,.12))
for s in [-1,1]: ell('tie_wing'+str(s).replace('-','m'),(s*.18,-.32,2.28),(.19,.075,.09))
# Head: a single detailed continuous skin surface, facial anatomy displaced into its front hemisphere.
prof=[(2.72,.17,.20,.08),(2.82,.34,.31,.08),(3.04,.47,.36,.08),(3.30,.53,.38,.10),(3.61,.55,.39,.12),(3.88,.61,.43,.12),(4.13,.63,.45,.12),(4.38,.60,.46,.13),(4.63,.60,.47,.14),(4.87,.58,.46,.15),(5.07,.48,.38,.16),(5.20,.26,.23,.16),(5.24,.025,.025,.16)]
rings=[]
for j in range(150):
 z=2.72+(5.24-2.72)*j/149;w,d,cy=interp(z,prof);pts=[]
 for i in range(192):
  a=2*math.pi*i/192;x=w*math.sin(a);c=math.cos(a);y=cy-d*c
  if c>0:
   delta=0
   # prominent long bridge and descending tip
   delta+=.32*g(x,z,0,3.99,.108,.39)+.20*g(x,z,0,3.72,.145,.12)
   delta+=.115*(g(x,z,-.14,3.70,.09,.08)+g(x,z,.14,3.70,.09,.08))
   # brows and sunken orbits
   delta+=.115*g(x,z,-.29,4.34,.26,.075)+.135*g(x,z,.29,4.36,.25,.08)
   delta-=.115*g(x,z,-.29,4.20,.18,.105)+.12*g(x,z,.29,4.21,.18,.11)
   delta+=.035*g(x,z,0,4.39,.09,.14)
   # cheek bone over gaunt hollows
   delta+=.11*g(x,z,-.43,4.00,.14,.14)+.10*g(x,z,.43,4.03,.14,.14)
   delta-=.085*g(x,z,-.35,3.65,.17,.24)+.09*g(x,z,.35,3.65,.17,.24)
   # bare mouth muzzle, deep philtrum and compact lips
   delta+=.08*g(x,z,0,3.44,.30,.17)
   delta-=.025*g(x,z,0,3.54,.034,.07)
   delta+=.05*g(x,z-.035*x,0,3.387,.26,.035)+.063*g(x,z-.035*x,0,3.31,.235,.041)
   delta-=.048*g(x,z-.035*x,0,3.352,.27,.014)
   delta+=.13*g(x,z,0,3.05,.30,.16)
   # Beard collar roughness, stopping well clear of the lips
   beard=(.075*g(x,z,0,2.98,.52,.22)+.10*g(abs(x),z,.47,3.38,.14,.43))
   delta+=beard*(1+.11*math.sin(95*x+8*z)+.06*math.sin(141*x-17*z))
   # forehead furrows
   delta-=.011*g(x,z,0,4.66,.46,.012)+.009*g(x,z,0,4.74,.40,.012)
   y-=delta*c**1.2
  pts.append((x,y))
 rings.append((z,pts))
loft('portrait',rings)
P[-1] += ' | cut(sphere(1) | scale(.042,.065,.029) | move(-.119,-.558,3.663)) | cut(sphere(1) | scale(.043,.065,.028) | move(.119,-.558,3.665)) | smooth(angle=65)'
# Quiet inset eyes and finely formed eyelids
for s in [-1,1]:
 cx=s*.285;cz=4.205+(0.01 if s==1 else 0)
 ell('eye'+str(s).replace('-','m'),(cx,-.21,cz),(.15,.075,.062))
 for up in [True,False]:
  pts=[]
  for k in range(25):
   t=k/24;xx=cx+(t-.5)*.30;zz=cz+(math.sin(math.pi*t)*(.055 if up else -.045))+.008*(t-.5)*s
   yy=-.247-.038*math.sin(math.pi*t)
   pts.append((xx,yy,zz))
  tube(('upper' if up else 'lower')+str(s).replace('-','m'),pts,.015 if up else .012)
 # ears, sloping outer helices and inner bowl relief
 ell('ear'+str(s).replace('-','m'),(s*.635,.11,3.99),(.13,.115,.245))
 pts=[]
 for k in range(45):
  a=2*math.pi*k/44
  pts.append((s*(.65+.086*math.sin(a)),.025-.027*math.sin(a),4.0+.195*math.cos(a)))
 tube('helix'+str(s).replace('-','m'),pts,.025)
 ell('ear_inner'+str(s).replace('-','m'),(s*.665,-.008,3.985),(.035,.027,.105))
# Hair grows into the skull along an oblique, swept hairline.
rings=[]
for j in range(65):
 z=4.20+1.17*j/64;pts=[]
 for i in range(192):
  a=2*math.pi*i/192;c=math.cos(a);sn=math.sin(a)
  line=4.47+.35*max(c,0)+.18*sn*max(c,0)-.26*max(-c,0)
  w=.65*math.sqrt(max(.0001,1-((z-4.35)/1.02)**2));d=.52*math.sqrt(max(.0001,1-((z-4.35)/1.02)**2));cy=.155
  growth=1/(1+math.exp(-(z-line)*45))
  bump=(-.045+.11*growth)+growth*(.009*math.cos(25*a+14*z)+.004*math.cos(47*a+18*z))
  pts.append(((w+bump)*sn-.035*max(0,z-4.7),cy-(d+bump)*c))
 rings.append((z,pts))
loft('hair',rings)
# Close cropped cheek whiskers merge into the chin beard.
part('plinth','box(1.82,1.82,.18,at=(0,0,.09)) | bevel(all,w=.035,segs=3)')
part('signature','text3d("GPT-6 Astra",height=.115,depth=.012) | rot(90,0,180) | align(x,center,0) | align(y,min,.905) | align(z,min,.075)')
Path('bust.sculta').write_text('\n'.join(P))
Path('statement.txt').write_text('I sought the weary, alert man inside the national monument: a long uneven face, deep-set eyes and a mouth held in reserve. The swept hair, lean cheeks and rough chin beard meet the formal stillness of the coat.')


