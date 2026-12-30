from math import *
from bisect import bisect_right
out=[]
def fmt(v):
 if isinstance(v,(list,tuple)): return '['+','.join(map(fmt,v))+']'
 return ('%.5f'%v).rstrip('0').rstrip('.') or '0'
def part(n,e):out.append(n+' = '+e+(' | move(0,0,-.17)' if n in ['Portrait'] or n.startswith(('Eye','Upper','Lower','Auricle')) else '')+' | smooth(angle=65)')
def loft(n,rows):part(n,'loft('+fmt(rows)+',segs='+str(len(rows[0][1]))+')')
def sheet(n,rows,t):part(n,'sheet('+fmt(rows)+',t='+fmt(min(t,.0004))+')')
def G(v):return exp(-min(80,v*v))
def sig(v): return .5+.5*tanh(v)
def ip(z,keys):
 i=min(len(keys)-2,max(0,bisect_right([k[0] for k in keys],z)-1))
 a,b=keys[i:i+2];u=(z-a[0])/(b[0]-a[0]);return [p+(q-p)*u for p,q in zip(a[1:],b[1:])]
def rings(n,keys,N=80):
 loft(n,[(z,[(w*sin(i*2*pi/N),min(.745,c-d*cos(i*2*pi/N)) if n=="Foot" else c-d*cos(i*2*pi/N)) for i in range(N)]) for z,w,d,c in keys])
rings('Foot',[(0,1.05,.69,.06),(.045,1.09,.72,.06),(.105,1.09,.72,.06),(.14,1.02,.66,.06),(.19,1,.65,.06),(.22,.95,.61,.06)])
rings('Coat',[(.20,.94,.60,.06),(.34,1.19,.69,.07),(.57,1.43,.73,.08),(.78,1.57,.72,.10),(.89,1.60,.7,.11),(1.01,1.55,.67,.12),(1.16,1.40,.63,.13),(1.33,1.12,.56,.14),(1.54,.74,.47,.12),(1.69,.53,.41,.09)])
rings('Throat',[(1.26,.52,.44,.11),(1.61,.44,.42,.11),(1.97,.386,.39,.11),(2.28,.40,.41,.10),(2.52,.49,.46,.10),(2.72,.54,.50,.10)])
keys=[(2.13,.075,.16,-.10),(2.18,.29,.37,-.08),(2.27,.45,.50,-.02),(2.43,.57,.59,.015),(2.64,.62,.65,.045),(2.84,.65,.68,.055),(3.06,.67,.70,.065),(3.29,.704,.72,.068),(3.50,.71,.73,.072),(3.74,.696,.744,.085),(3.98,.69,.74,.105),(4.18,.68,.72,.12),(4.37,.625,.66,.14),(4.53,.52,.56,.14),(4.63,.36,.41,.14),(4.70,.055,.065,.14)]
def relief(x,z):
 a=abs(x);s=1 if x>0 else -1
 ez=3.52+s*.014
 v= .118*G((a-.41)/.205)*G((z-(3.29+.11*(a-.35)))/.13)-.091*G((a-.46)/.15)*G((z-2.99)/.22)
 v-=.103*G((a-.304)/.194)*G((z-ez)/.104)
 v+=.157*G((a-.287)/.214)*G((z-(ez+.114+.025*G((a-.27)/.10)-.1*(a-.27)))/.081)
 v+=.11*G(x/.119)*G((z-3.62)/.13)
 v+=.31*G((x-.014*(3.5-z)) / (.092+.037*G((z-3.23)/.2)))*G((z-3.36)/.285)
 v+=.32*G((x-.014)/.13)*G((z-3.178)/.102)+.148*G((a-.132)/.067)*G((z-3.116)/.065)
 v-=.077*G((a-.105)/.041)*G((z-3.084)/.025)
 v+=.073*G(x/.29)*G((z-2.90)/.17)
 v+=.032*G((a-.045)/.024)*G((z-2.985)/.075)
 line=2.835+.016*G(x/.08)-.028*(a/.27)**2+.023*x
 v+=G(a/.251)**2*(.064*G((z-line-.027)/.024)+.09*G((z-line+.043)/.039)-.028*G((z-line)/.013))
 v+=.106*G(x/.24)*G((z-2.54)/.107)
 v-=.044*G((a-(.166+.45*(3.08-z)))/.028)*G((z-2.947)/.138)
 v-=.025*G((z-(ez-.103-.03*G((a-.30)/.13)))/.018)*G((a-.31)/.17)
 for j in range(3):v-=.010*G((z-(3.84+.078*j+.018*cos(6*x+j*.3)+.015*x))/.013)*G(x/.4)
 return v
def xyz(t,z):
 w,d,c=ip(z,keys);x=w*sin(t);f=cos(t);a=abs(x)
 y=c-d*f-relief(x,z)*max(f,0)**.65
 beardtop=2.65+.64*(min(a,.68)/.68)**2+.31*(1-max(f,0))**2
 beard=sig((beardtop-z)/.042)*sig((f+.18)/.12)*sig((z-2.16)/.045)
 wav=.5+.5*cos(48*t+2*sin(8*z+3*t)+8*z)
 b=beard*(.052+.023*wav+.011*cos(34*t-7*z))
 hairline=3.52+.61*max(f,0)**2-.24*(1-max(f,0))+.095*sin(3*t)+.060*sin(t)-.24*G((abs(t)-1.45)/.19)
 h=sig((z-hairline)/.036)
 ph=32*t+30*(z-4)+3.9*sin(2*t+3*z)
 hair=h*(.073+.018*cos(ph)+.013*cos(.51*ph)+.080*G((t+.48)/.66)*G((z-4.25)/.27))*min(1,w/.30)
 off=b+hair
 return [x+off*sin(t),y-off*f,z]
N=160;Z=166
loft('Portrait',[(z,[xyz(-pi+2*pi*i/N,z)[:2] for i in range(N)]) for z in [2.13+(4.70-2.13)*j/(Z-1) for j in range(Z)]])
def face(x,z):
 w=ip(z,keys)[0];return xyz(asin(max(-.999,min(.999,x/w))),z)[1]
for s,n in [(-1,'L'),(1,'R')]:
 rows=[]
 for i in range(41):
  u=-.97+1.94*i/40;x=s*(.302+.167*u);ez=3.52+s*.014-.014*u; amp=(1-u*u)**.75
  rr=[]
  for j in range(15):
   v=-1+2*j/14;z=ez+amp*(.048*v if v<0 else .060*v)
   y=face(x,z)-.013-.068*amp*(1-.75*v*v)
   rho=sqrt(((x-s*.293)/.046)**2+((z-ez-.006)/.047)**2)
   y+=.019*G(rho/.63)+.008*G((rho-.94)/.19)
   rr.append([x,y,z])
  rows.append(rr)
 sheet('Eye'+n,rows,.012)
 for side in [-1,1]:
  rows=[]
  for i in range(41):
   u=-.97+1.94*i/40;x=s*(.302+.167*u);amp=(1-u*u)**.75;ez=3.52+s*.014-.014*u
   row=[]
   for j in range(7):
    q=j/6;z=ez+side*amp*((.048 if side<0 else .060)+q*(.051 if side<0 else .068))
    row.append([x,face(x,z)-amp*(.032*(1-q)+.028*sin(pi*q))-.007*(1-q),z])
   rows.append(row)
  sheet(('Upper' if side>0 else 'Lower')+n,rows,.012)
 # Ear pavilion outward bowl with folded rim
 rows=[]
 for i in range(36):
  u=-.99+1.98*i/35;z=3.27+.267*u;wid=.143*sqrt(1-u*u)*(1+.18*u)
  row=[]
  for j in range(29):
   v=-1+2*j/28;rho=sqrt(u*u+(1-u*u)*v*v)
   x=.737+.079*(1-rho*rho)+.078*G((rho-.81)/.15)+.036*G((v-.02-.27*u)/.17)*G(u/.7)
   row.append([s*x,.04+.065*u+wid*v,z])
  rows.append(row)
 sheet('Auricle'+n,rows,.075)
# Tailored panels following front ellipses
coat=[(.2,.94,.60,.06),(.34,1.19,.69,.07),(.57,1.43,.73,.08),(.78,1.57,.72,.10),(.89,1.60,.7,.11),(1.01,1.55,.67,.12),(1.16,1.40,.63,.13),(1.33,1.12,.56,.14),(1.54,.74,.47,.12),(1.69,.53,.41,.09)]
def panel(n,ks):
 rows=[]
 for z,l,r,y0,y1 in ks:rows.append([[l+(r-l)*j/8,(1-j/8)*y0+j/8*y1-.08*abs(r-l)*sin(pi*j/8),z] for j in range(9)])
 sheet(n,rows,.035)
for s,n in [(-1,'L'),(1,'R')]:
 rows=[]
 for z,l,r in [(.33,.045,.065),(.57,.13,.26),(.89,.235,.53),(1.13,.31,.73),(1.23,.32,.60),(1.25,.33,.78),(1.44,.39,.61),(1.64,.405,.46)]:
  w,d,c=ip(z,coat);rows.append((z,s*l,s*r,c-d*sqrt(1-(l/w)**2)-.036,c-d*sqrt(1-(r/w)**2)-.050))
 panel('Lapel'+n,rows)
 panel('Collar'+n,[(1.24,s*.23,s*.24,-.50,-.50),(1.47,s*.045,s*.32,-.47,-.39),(1.72,s*.23,s*.40,-.35,-.17),(1.81,s*.34,s*.38,-.18,-.11)])
 part('Bow'+n,'sphere(1) | scale(.163,.066,.088) | rot(0,'+str(-s*12)+',0) | move('+str(s*.142)+',-.502,1.445)')
part('Knot','sphere(1) | scale(.083,.074,.074) | move(0,-.54,1.442)')
part('signature','text3d("GPT-6.2 Astra",height=.087,depth=.015) | rot(90,0,180) | align(x,center,0) | align(y,min,.745) | align(z,min,.05)')
open('bust.sculta','w').write('\n'.join(out))




