import numpy as np
from numpy import sin,cos,pi,exp,sqrt,abs,maximum,minimum
def interp(t,x,y):
    return np.interp(t,x,y)
def smooth(t):
    a=np.clip(t,0,1)
    return a*a*(3-2*a)
def g(t):
    return exp(-t*t)
def bell(t,w):
    return g(t/w)
def fmt(v):
    return ('%.3f'%v).rstrip('0').rstrip('.')
def pts(x,y):
    return '['+','.join('('+fmt(a)+','+fmt(b)+')' for a,b in zip(x,y))+']'
def loft(name,rows):
    print(name+' = loft(['+',\n'.join('('+fmt(z)+','+pts(x,y)+')' for z,x,y in rows)+']) | smooth(angle=90)')
def profile(z,table):
    a=np.array(table)
    return [interp(z,a[:,0],c) for c in a.T[1:]]
def head():
    t=np.linspace(-pi,pi,160,endpoint=False)
    C=cos(t)
    S=sin(t)
    rows=[]
    for z in np.r_[[-21,-20,-18,-16,-14],np.arange(-12,0,2),np.arange(0,165,1.25),np.arange(165,236,2),[236,238,240,242,244,245,246,247,248,249]]:
        w,front,back,shape=profile(z,[
            (-21,11,107,-93,1),(-20,18,110,-88,1),(-16,28,113,-75,1),(-10,37,115,-57,1),
            (0,50,115,-24,1),(8,59,113,15,.95),(18,65,112,52,.93),
            (28,69,109,78,.88),(39,70,108,90,.87),(54,69,108,97,.86),(67,67,106,103,.83),
            (85,69,104,107,.86),(105,75,102,112,.88),(123,69,101,117,.89),
            (141,67,103,119,.9),(165,67,102,118,.96),(189,69,95,116,1),
            (210,65,86,108,1),(225,56,69,96,1),(235,44,45,83,1),(242,32,26,63,1),
            (246,21,8,46,1),(249,8,-5,28,1)])
        x=w*S
        a=abs(x)
        side=np.sign(x)
        f=(front+back)/2
        d=(front-back)/2
        y=-d - f*np.sign(C)*abs(C)**shape
        # expression
        v=z+side*1.25+.6*sin(x*.06)
        u=a-32
        h=0*x
        def b(q,s,t,r):
            return bell(q,s)*bell(t,r)
        h+=8*b(a,24,z-23,12)-8*b(a,18,z-36,7)
        h+=3*b(a,25,z-46,10)+2*b(a,28,z-61,9)
        h-=10*b(a-34,20,z-71,23)
        h+=2*b(a-44,14,z-75,21)*sin(z*.25+a*.1)
        h-=4*b(a-48,12,z-62,20)
        h+=10*b(a-42,19,z-98,14)+3*b(a-49,14,z-105,12)
        h-=3*b(a-50,15,z-132,22)
        h+=4*b(a-9,10,z-136,17)
        h+=3*b(a-24,9,z-139,7)
        h-=6*b(u,24,v-122,14)
        h-=3*b(u,18,v-126,9)
        h+=2*b(u,20,v-109,5)
        h-=1.2*b(u,18,v-105,2.5)
        h+=1.6*b(u,26,v-112,4)
        h-=1.3*b(u,20,v-106+.015*u**2,1.5)
        h+=7*b(u+7,19,v-143+.013*(u+4)**2,7)
        h+=3*b(u+4,20,v-138+.012*(u+6)**2,4)
        h-=2*b(u+3,17,v-152+.010*(u+7)**2,3)
        h+=2*b(a-10,8,v-154,12)
        h-=1.4*b(a-6,2,v-153,9)
        for i in range(3):
            wavy=sin(x*.08+i)*1.0+.008*x*x
            h-=1.6*b(a,38,v-166-10*i+wavy,1.7)
            h+=1.05*b(a,38,v-163-10*i+wavy,2.5)
        # eyes
        eye=v-124+.026*u
        slope=(u/17)**2
        top=5.2-5.2*slope
        bot=-3.7+3.7*slope
        eyearea=smooth((18-abs(u))/6)
        h+=eyearea*(6.2-4.8*slope-.105*eye**2)*smooth((top+3-eye)/4)*smooth((eye-bot+3)/4)
        h+=eyearea*(7.*bell(eye-top-1.6,2.9)+4.5*bell(eye-bot+1.4,2.9))
        h-=eyearea*1.7*bell(eye-top+.6,1.3)
        h-=eyearea*1.1*bell(eye-bot-.5,1.3)
        h-=eyearea*2*bell(eye-top-5.4,1.8)
        h+=3*b(u,19,eye+8,3.9)
        h-=1.9*b(u,19,eye+12+.011*u**2,2.2)
        h+=2.5*b(u+15,7,eye,7)
        h-=1.2*b(u-11,10,eye+13+.01*u**2,1.5)
        for k in [-1,1]:
            h-=1.5*b(u-21,7,eye-3*k-(u-18)*.3*k,1.5)
        # brow hair
        h+=4.5*b(a-29,19,v-142+.017*(a-29)**2,3.7)
        h+=1.7*b(a-29,18,v-143+.017*(a-29)**2,3.7)*sin(a*1.31+.4*z)
        # nose
        width,length=profile(z,[(66,9,0),(70,9,7),(74,9,16),(78,12,23),(81,12,27),(86,11,27),(91,10,24),(99,8.6,21),(111,8,16),(122,8,10),(132,8.8,6),(142,11,2),(151,12,0)])
        h+=length*exp(-(a/width)**2)
        h+=5*b(a,9,z-82,6)
        h+=15*b(a-12,6.6,z-77,6.7)
        h+=5*b(a-13,5,z-81,4.8)
        h-=3*b(a-18,2.4,z-78,6)
        h-=6*b(a-8,5,z-72,2.5)
        h+=6*b(a,6,z-71,5)
        h+=2*b(a-5,2.3,z-62,9)
        h-=1.5*b(a,3,z-62,8)
        # nasolabial folds 
        fold=19+.65*(80-z)-.005*(80-z)**2
        h-=3.5*b(a-fold,2.8,z-64,19)
        h+=4.2*b(a-fold+3,4.6,z-64,19)
        h-=1.6*b(a-fold-3,5,z-66,16)
        h-=2*b(a-31-.18*(54-z),4,z-45,10)
        # lips
        q=z-51-1.6*bell(a-6,4)+.003*a**2+side*1.1
        mask=smooth((31-a)/8)
        h+=mask*(3.4*bell(q-4,3.5)+4.8*bell(q+4,4.1)-2.4*bell(q,1.65))
        h-=4*b(a-27,5,q,3.4)
        h-=2.1*b(a-29,3.5,q+3,5)
        # beard
        line=profile(abs(t),[(0,35),(.33,40),(.5,45),(.63,45),(.78,53),(1.02,73),(1.26,104),(1.45,126),(1.7,90),(2,38),(pi,-10)])[0]
        ridges=sin(40*t+ .06*z+1.9*sin(13*t+.04*z))
        beard=smooth((line-z+4+2.2*ridges)/10)
        beard*=smooth((z+21)/15)*smooth((2.4-abs(t))/.25)
        y-=h*smooth((C-.14)/.5)
        beard_d=beard*(3.8+2.1*bell(z-18,25)+1.7*ridges+.85*sin(87*t+ .03*z+.9*sin(47*t+ .045*z)))
        x+=S*beard_d*smooth((.65-C)/.4)*smooth((z+21)/28)
        y-=C*beard_d*(1+smooth((C-.35)/.3)*.5)
        # temples and swept crown
        T=abs(t)
        hairline=profile(T,[(0,192),(.3,185),(.55,190),(.8,195),(1,186),(1.2,163),(1.4,144),(1.75,149),(2.0,97),(2.4,56),(pi,50)])[0]
        lock=t+.33*sin(t*2)-.009*(z-170)+.045*sin(.08*z+7*t)
        crest=sin(lock*23+1.4*sin(lock*7))+ .48*sin(lock*57+.5*sin(t*20))
        cap=smooth((z-hairline+8+3*crest)/17)*smooth((249-z)/13)
        volume=cap*(10+2.8*crest+12*bell(t+.35,.6)*bell(z-212,23)+2.4*sin(15*t-.21*z))
        x+=S*volume
        y-=C*volume
        # auricles
        dy=(y-19-.12*(z-108))/20
        dz=(z-106)/34
        e=sqrt(dy**2+dz**2)
        lift=10*bell(e,.97)+10*bell(e-.78,.28)-9*bell(e-.52,.28)
        lift+=8*b(dy+.05,.25,dz-.17,.48)-7*b(dy+.24,.23,dz+.03,.29)
        lift+=6*b(dy+.53,.2,dz+.11,.24)+5*b(dy+.12,.45,dz+.72,.28)
        x+=side*lift*smooth((1.19-e)/.2)
        y-=.3*lift*smooth((1.19-e)/.2)
        rows.append((z,x,y))
    yy=np.array([r[2] for r in rows])
    xx=np.array([r[1] for r in rows])
    for k in range(2):
        xx=xx*.48+.13*(np.roll(xx,1,axis=0)+np.roll(xx,-1,axis=0)+np.roll(xx,1,axis=1)+np.roll(xx,-1,axis=1))
        xx[0]=rows[0][1]
        xx[-1]=rows[-1][1]
        yy=yy*.48+.13*(np.roll(yy,1,axis=0)+np.roll(yy,-1,axis=0)+np.roll(yy,1,axis=1)+np.roll(yy,-1,axis=1))
        yy[0]=rows[0][2]
        yy[-1]=rows[-1][2]
    rows=[(r[0],x,y) for r,x,y in zip(rows,xx,yy)]
    print('portrait = sheet(['+',\n'.join('['+','.join('('+fmt(a)+','+fmt(b)+','+fmt(z)+')' for a,b in zip(x,y))+']' for z,x,y in rows)+'],t=.7,closed=true) | smooth(angle=110)')
    loft('core',[(z,S*w*.66,C*d*.65+y) for z,w,d,y in [(-21,10,9,-100),(-16,25,14,-94),(4,44,39,-64),(20,55,60,-29),(37,63,85,-11),(55,65,91,-6),(100,68,102,3),(150,66,105,7),(180,64,103,8),(210,61,94,11),(230,45,67,17),(244,25,33,19),(249,8,11,17)]])
def eyes():
    for s in (-1,1):
        z=124-s*1.6
        suffix='L' if s==1 else 'R'
        print(f'eye{suffix} = sphere(1) | scale(17,11.9,7) | rot(0,0,{s*38}) | move({s*29},-83.5,{z}) | cut(sphere(3.6,at=({s*30},-96.3,{z+1.1}))) | smooth(angle=55)')
        for name,offset,r in [('upper',4.8,1.6),('lower',-3.9,1.3)]:
            u=np.linspace(-15,15,11)
            top=z+offset*(1-(u/15)**2)-.026*u
            depth=-92.75+.9*u+.019*u**2
            path=','.join('('+fmt(a)+','+fmt(b)+','+fmt(c)+')' for a,b,c in zip(s*(31+u),depth,top))
            print(f'{name}{suffix} = tube(nurbs([{path}],segs=18),r={r}) | smooth(angle=90)')
print('units("mm")')
head()
eyes()
def torso():
    a=np.arange(24)*2*pi/24
    def oval(name,points,sub=1):
        print(name+' = loft(['+',\n'.join('('+fmt(z)+','+pts(x+w*cos(a),y+d*sin(a))+')' for z,x,y,w,d in points)+f']) | subsurf(levels={sub}) | smooth(angle=75)')
    oval('neck',[(-113,0,6,64,66),(-75,0,7,57,67),(-52,0,10,50,59),(-18,0,15,49,56),(10,0,10,50,67),(34,0,13,54,71),(67,0,5,55,60),(88,0,4,38,50)])
    oval('coat',[(-187,0,6,81,58),(-183,0,6,90,65),(-177,0,4,120,75),(-149,0,4,165,98),(-119,0,5,180,100),(-96,0,7,175,96),(-73,0,9,135,85),(-55,0,10,86,70),(-47,0,12,58,60),(-40,0,13,50,53)],1)
    oval('shirt',[(-164,0,-58,19,32),(-140,0,-65,31,52),(-99,0,-52,45,64),(-76,0,-37,56,67),(-57,0,-16,61,55),(-37,0,7,59,58),(-34,0,6,51,53)])
    oval('stock',[(-71,0,2,64,65),(-68,0,2,64,65),(-38,0,6,57,60),(-35,0,6,57,60),(-33,0,6,54,58)])
    for s in [-1,1]:
        suffix='L' if s==1 else 'R'
        def side(name,rows):
            oval(name+suffix,[(z,s*x,y,w,d) for z,x,y,w,d in rows])
        side('lapel',[(-171,5,-79,8,15),(-146,24,-99,21,17),(-117,37,-102,27,17),(-91,53,-89,29,16),(-70,73,-64,31,16),(-68,73,-58,33,15),(-66,71,-55,30,15),(-60,56,-39,19,15),(-45,56,-23,19,15),(-39,53,-10,13,17)])
        side('collar',[(-76,33,-74,16,18),(-73,34,-72,19,18),(-54,41,-53,18,15),(-31,37,-41,14,14),(-29,37,-36,15,11)])
        side('bow',[(-79,42,-95,7,8),(-74,43,-95,14,11),(-65,31,-94,26,10),(-61,27,-92,23,10),(-54,31,-88,28,12),(-46,40,-83,16,13),(-43,42,-83,10,10)])
    oval('knot',[(-73,0,-97,8,8),(-69,0,-98,13,13),(-58,0,-94,11,13),(-50,0,-88,11,12),(-47,0,-87,7,10)])
    print('socle = revolve([(0,-260),(82,-260),(82,-249),(80,-247),(75,-247),(75,-243),(72,-241),(63,-239),(60,-235),(58,-230),(58,-211),(61,-207),(69,-204),(70,-201),(70,-197),(74,-197),(78,-193),(78,-187),(75,-185),(0,-185)],segs=96) | smooth(angle=43)')
    print('panel = box(98,26,12,at=(0,72,-254)) | bevel(vertical,2,segs=2)')
    print('crown = sphere(1) | scale(11,18,3.4) | move(0,11,247.3) | smooth(angle=90)')
    print('signature = text3d("GPT-6.2 Sol",height=9,depth=1.8) | rot(90,0,180) | align(x,center,0) | align(y,min,84.9) | align(z,center,-254)')
torso()
