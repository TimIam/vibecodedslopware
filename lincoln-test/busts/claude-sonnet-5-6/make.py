# Computes the numbers for bust.sculta (all geometry is built by Sculta from these).
import numpy as np, math

def pchip(xk, yk):
    xk=np.array(xk,float); yk=np.array(yk,float)
    h=np.diff(xk); d=np.diff(yk)/h
    m=np.zeros_like(yk); m[0]=d[0]; m[-1]=d[-1]
    for i in range(1,len(xk)-1):
        if d[i-1]*d[i]>0:
            w1=2*h[i]+h[i-1]; w2=h[i]+2*h[i-1]
            m[i]=(w1+w2)/(w1/d[i-1]+w2/d[i])
    def f(x):
        x=np.clip(x,xk[0],xk[-1])
        i=np.clip(np.searchsorted(xk,x,side='right')-1,0,len(xk)-2)
        t=(x-xk[i])/h[i]; t2=t*t; t3=t2*t
        return ((2*t3-3*t2+1)*yk[i]+(t3-2*t2+t)*h[i]*m[i]
                +(-2*t3+3*t2)*yk[i+1]+(t3-t2)*h[i]*m[i+1])
    return f

def ss(a,b,x):
    t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def G(x,z,cx,cz,rx,rz,p=2.0):
    return np.exp(-((np.abs(x-cx)/rx)**p+(np.abs(z-cz)/rz)**p))
def seg(x,z,pts):
    """distance to polyline, and position 0..1 along it"""
    d=np.full(x.shape,1e9); s=np.zeros(x.shape)
    n=len(pts)-1
    for i in range(n):
        ax,az=pts[i]; bx,bz=pts[i+1]
        vx,vz=bx-ax,bz-az
        t=np.clip(((x-ax)*vx+(z-az)*vz)/(vx*vx+vz*vz),0,1)
        dd=np.hypot(x-ax-t*vx,z-az-t*vz)
        u=dd<d; d=np.where(u,dd,d); s=np.where(u,(i+t)/n,s)
    return d,s
def groove(x,z,pts,w,depth,fade=0.18):
    d,s=seg(x,z,pts)
    return -depth*np.exp(-(d/w)**2)*ss(0,fade,s)*ss(1,1-fade,s)

# ---------------- base outline of head and neck: z, halfwidth, front, back
tab=[(-19.5,4.9,4.3,5.0),(-17.0,4.55,3.9,4.7),(-15.5,4.45,3.85,4.6),(-13.9,4.5,4.0,4.5),
 (-13.1,4.4,5.0,4.4),(-12.5,4.1,6.2,4.3),(-12.0,4.1,7.1,4.2),(-11.2,4.5,7.85,3.8),(-10,4.95,8.0,4.0),
 (-8.5,5.25,8.15,3.9),(-7,5.6,8.35,4.2),(-5,6.05,8.4,5.4),(-3,6.6,8.4,7.0),(-1,6.85,8.45,8.4),(0.5,6.85,8.65,8.9),
 (2,6.95,9.05,9.3),(4,7.1,8.95,9.4),(7,7.0,8.5,8.9),(9,6.4,7.6,7.9),(10.4,5.2,6.1,6.3),(11.2,3.8,4.4,4.6),(11.65,2.2,2.5,2.7),(11.85,0.5,0.6,0.6)]
zs_k=[t[0] for t in tab]
fW=pchip(zs_k,[t[1] for t in tab]); fF=pchip(zs_k,[t[2] for t in tab]); fB=pchip(zs_k,[t[3] for t in tab])

NT=168; NZ=138
u=np.linspace(-math.pi,math.pi,NT,endpoint=False)
th=u-0.5*np.sin(u)
# z samples: denser over the face
zk=np.array([-19.5,-13.5,-11,-8,-5,2,3,7,11,11.85]); dens=np.array([3.0,6,8,12,15,11,5.5,4.5,4.5,6])
zz=np.linspace(-19.5,11.85,4000); cd=np.cumsum(np.interp(zz,zk,dens)); cd=(cd-cd[0])/(cd[-1]-cd[0])
zs=np.interp(np.linspace(0,1,NZ),cd,zz)
T,Z=np.meshgrid(th,zs)
W=fW(Z); F=fF(Z); B=fB(Z)
s,c=np.sin(T),np.cos(T)
n=np.where(c>0,2.35,2.1)
X=W*np.sign(s)*np.abs(s)**(2/n)
D=np.where(c>0,F,B)*np.sign(c)*np.abs(c)**(2/n)   # depth toward front
Y=-D
front=ss(0.02,0.45,c)
x=X; z=Z

# ---------------- face features (positive = forward, toward -Y)
f=np.zeros_like(X)
# forehead bosses and the bar above the brows
f+=0.3*(G(x,z,-2.6,4.6,2.2,1.8)+G(x,z,2.6,4.7,2.2,1.8))
f+=0.25*G(x,z,0,2.6,3.0,0.9)
# brow ridge
for side,lift in ((-1,0.0),(1,0.22)):
    d,sp=seg(x,z,[(side*0.6,1.15+lift),(side*2.2,1.7+lift),(side*3.8,1.75+lift),(side*5.3,0.9+lift)])
    f+=0.95*np.exp(-(d/0.72)**2)*(1-0.35*ss(0.7,1,sp))
    # eyebrow hairs
    d2,sp2=seg(x,z,[(side*0.8,1.25+lift),(side*2.3,1.75+lift),(side*4.0,1.7+lift),(side*5.0,1.15+lift)])
    f+=np.exp(-(d2/0.33)**2)*(0.14+0.11*np.sin(17*(x*side*0.8+z*0.7)))*ss(0,.15,sp2)*ss(1,.8,sp2)
# glabella furrows
f+=groove(x,z,[(-0.42,0.9),(-0.55,2.0),(-0.75,3.0)],0.14,0.3)
f+=groove(x,z,[(0.45,0.9),(0.52,1.8),(0.6,2.6)],0.13,0.24)
# forehead lines
for z0,a,dp,hw in ((3.6,0.22,0.2,4.2),(4.75,0.3,0.24,4.6),(5.85,0.2,0.17,3.6)):
    zl=z0+a*np.cos(x*0.75)-a+0.08*np.sin(2.3*x+z0)
    f+=-dp*np.exp(-((z-zl)/0.15)**2)*ss(hw,hw-1.5,np.abs(x))
# temples
f-=0.35*(G(x,z,-5.8,2.3,1.2,1.8)+G(x,z,5.8,2.3,1.2,1.8))
# cheekbones, hollow cheeks
f+=0.85*G(x,z,-4.7,-1.9,1.5,1.0)+0.8*G(x,z,4.55,-1.75,1.45,1.0)
f-=1.0*G(x,z,-4.1,-4.9,1.35,1.8)+0.95*G(x,z,4.0,-4.8,1.3,1.8)
# muzzle, chin, jaw
f+=0.55*G(x,z,0,-6.4,2.6,1.7)
f+=1.0*G(x,z,0.05,-10.2,2.4,1.6)

# ---------------- eyes
eyes=((-3.0,-0.12),(2.95,0.1))
for cx,cz in eyes:
    side=np.sign(cx)
    f-=1.45*G(x,z,cx-side*0.15,cz+0.05,1.8,1.2,2.2)
for cx,cz in eyes:
    side=np.sign(cx)
    q=(x-cx)/1.38
    qc=np.clip(q,-1,1)
    zu=cz+0.50*(1-qc**2)**0.75 - 0.04*side*qc*0
    zl=cz-0.40*(1-qc**2)**0.85
    inx=ss(1.1,0.92,np.abs(q))
    ball=0.85*np.sqrt(np.clip(1-((x-cx)/1.95)**2-((z-cz)/1.5)**2,0,1))
    ball_in=ball-0.06
    ball_in-=0.14*np.exp(-((np.hypot(x-cx+side*0.05,z-cz-0.08)-0.45)/0.14)**2)
    ball_in-=0.22*G(x,z,cx-side*0.05,cz+0.14,0.17,0.17)
    up=ball+0.48*np.exp(-np.clip(z-zu,0,None)**2/0.35**2)
    lo=ball+0.32*np.exp(-np.clip(zl-z,0,None)**2/0.3**2)
    mid=ball_in
    e=np.where(z>zu,up,np.where(z<zl,lo,mid))
    # soften the lid edge slightly
    e=mid+(up-mid)*ss(zu-0.14,zu+0.14,z)+(lo-mid)*ss(zl+0.13,zl-0.13,z)
    m=ss(1.35,0.85,np.abs(q))*G(x,z,cx,cz,1.8,1.15,4)
    f+=e*m
    # upper lid crease, bags, crow's feet
    f+=groove(x,z,[(cx-1.4,cz+0.45),(cx-0.6,cz+0.9),(cx+0.6,cz+0.9),(cx+1.45,cz+0.4)],0.13,0.27)
    f+=0.22*np.exp(-(seg(x,z,[(cx-1.0,cz-0.75),(cx,cz-0.95),(cx+1.0,cz-0.75)])[0]/0.28)**2)
    f+=groove(x,z,[(cx-1.2,cz-0.8),(cx-0.3,cz-1.45),(cx+0.7,cz-1.4),(cx+1.45,cz-0.8)],0.18,0.14)
    for dz,ln in ((0.2,1.0),(-0.35,1.1),(-0.9,0.9)):
        f+=groove(x,z,[(cx+side*1.6,cz+dz*0.5),(cx+side*(1.6+ln),cz+dz*1.5)],0.1,0.14)

# ---------------- nose
pn=pchip([-5.25,-5.0,-4.65,-4.2,-3.6,-3.0,-2.0,-1.0,0.0,0.6,1.5],[0,0.35,1.9,2.75,2.75,2.25,1.65,1.2,0.62,0.45,0.0])
wn=pchip([-5.2,-4.2,-3.5,-2.3,-1.0,0.2,1.5],[0.9,0.95,0.95,0.72,0.66,0.7,0.8])
x0=0.14*np.sin((z+4.5)*0.9)
dx=x-x0
prof=np.where(z<=1.5,pn(z),0)*ss(-5.25,-5.0,z)
f+=prof*np.exp(-(np.abs(dx)/wn(z))**2.3)
f+=0.4*G(x,z,x0,-3.9,0.85,0.75)
for sx in (-1,1):
    f+=1.2*G(x,z,sx*1.2,-4.3,0.68,0.56,3.0)
    f+=groove(x,z,[(sx*0.95,-3.45),(sx*1.75,-3.8),(sx*2.0,-4.5),(sx*1.55,-5.0)],0.16,0.42,0.12)
    f-=0.55*G(x,z,sx*0.62,-4.95,0.36,0.2)
# ---------------- mouth
zm=-6.35-0.028*x**2+0.04*x
hw=ss(3.2,2.3,np.abs(x))
# upper lip with a bow
top=zm+0.55-0.11*np.exp(-(x/0.35)**2)+0.1*(np.exp(-((x-0.6)/0.4)**2)+np.exp(-((x+0.6)/0.4)**2))-0.04*x**2
f+=0.55*np.exp(-((z-(zm+0.28))/0.28)**2)*np.exp(-(x/2.3)**4)
f+=-0.14*np.exp(-((z-top-0.14)/0.11)**2)*np.exp(-(x/1.8)**4)
# lower lip, fuller
f+=0.85*np.exp(-((z-(zm-0.58))/0.42)**2)*np.exp(-(x/1.9)**4)
f+=-0.48*np.exp(-((z-zm)/0.15)**2)*hw
f+=-0.35*np.exp(-((z-(zm-1.3))/0.3)**2)*np.exp(-(x/1.7)**4)
for sx in (-1,1):
    f-=0.35*G(x,z,sx*3.0,-6.65,0.33,0.4)
    f+=0.25*G(x,z,sx*3.45,-6.9,0.5,0.7)
# philtrum
f+=-0.2*np.exp(-(x/0.24)**2)*ss(-5.9,-5.6,z)*ss(-4.9,-5.2,z)
f+=0.09*(np.exp(-((x-0.45)/0.18)**2)+np.exp(-((x+0.45)/0.18)**2))*ss(-5.9,-5.6,z)*ss(-4.9,-5.2,z)
# nasolabial folds and cheek furrows
for sx,dp in ((-1,0.42),(1,0.36)):
    path=[(sx*1.75,-3.8),(sx*2.7,-4.9),(sx*3.35,-6.1),(sx*3.65,-7.6)]
    f+=groove(x,z,path,0.3,dp,0.2)
    f+=0.22*np.exp(-(seg(x,z,[(sx*2.2,-3.9),(sx*3.2,-4.9),(sx*3.8,-6.0)])[0]/0.35)**2)
    f+=groove(x,z,[(sx*4.3,-2.8),(sx*4.7,-4.3),(sx*4.6,-6.0),(sx*4.2,-7.2)],0.28,0.38,0.25)
f+=groove(x,z,[(-5.3,-2.9),(-5.45,-4.6),(-5.1,-6.0)],0.2,0.18,0.3)
# the mole on his right cheek
f+=0.27*np.sqrt(np.clip(1-((x+3.0)/0.3)**2-((z+5.45)/0.3)**2,0,1))

# ---------------- Adam's apple, neck cords
neck=0.55*G(x,z,0,-15.0,0.8,0.85)+0.3*(G(x,z,-2.2,-15.5,0.6,2.5)+G(x,z,2.2,-15.5,0.6,2.5))
f+=neck
Y=Y-f*front

# ---------------- outward (radial) thickness: beard and hair
rng=np.random.RandomState(7)
def noise(a,b,k=6,seed=1):
    r=np.random.RandomState(seed); out=0
    for i in range(k):
        ang=r.rand()*2*math.pi; fr=0.7+r.rand()*0.9
        out=out+np.sin(fr*(a*math.cos(ang)+b*math.sin(ang))+r.rand()*6.28)
    return out/math.sqrt(k/2)
aT=np.abs(T); deg=np.degrees(aT); sg=np.sign(T)
# beard upper boundary as a function of angle from the front
bz=pchip([0,9,17,24,31,40,52,64,73,80,100],[-8.05,-8.1,-8.45,-8.5,-8.25,-7.6,-6.5,-4.6,-2.6,0.2,0.6])(deg)
lx=np.abs(x)
bz=np.where((deg<30), np.minimum(bz, -8.0-0.55*ss(1.6,3.0,lx)), bz)
curl=noise(T*13+0.8*np.sin(Z*1.7),Z*2.4,7,3)
edge=bz+0.22*noise(T*16,Z*0.5,5,5)
bm=(0.45+0.55*ss(edge-0.1,edge-0.9,Z))*ss(edge+0.45,edge-0.4,Z)*ss(106,84,deg)*ss(-14.0,-12.4,Z)
thick=pchip([-13.8,-12.3,-11,-9,-7,-4,-2,1],[0.5,1.15,1.35,0.95,0.75,0.6,0.4,0.2])(Z)
thick=thick*(1-0.3*ss(40,85,deg))
strand=0.5+0.5*np.sin(T*32+1.6*np.sin(Z*1.3+T*4)+0.8*noise(T*6,Z*1.0,5,9))
beard=bm*(thick+0.24*curl*0.7+0.24*(strand-0.6))
# hair
hz=pchip([0,14,27,40,52,64,74,80,86,93,102,112,130,155,180],
         [7.9,8.05,7.9,7.2,6.3,3.6,2.2,-1.0,-0.6,3.0,2.9,0.2,-4.0,-6.0,-6.3])(deg)
hz=hz+0.18*noise(T*11,Z*0.3,5,11)
hm=ss(hz-0.55,hz+0.55,Z)
side_burn=ss(70,74,deg)*ss(86,82,deg)
vol=pchip([-7,-3,0,3,6,8,10,11.9],[0.6,1.0,0.9,1.2,1.25,1.2,1.35,0.9])(Z)
vol=vol*(1-0.55*side_burn*ss(2.5,0,Z))
# part on his left, the big forelock swept across toward his right
part=0.0
T0=np.radians(34)
pmask=ss(6.8,8.0,Z)*ss(120,80,deg)
partg=np.exp(-((X-3.1-0.12*(Y+5))/0.28)**2)*ss(7.2,8.6,Z)*ss(5,1,Y)
wave=1.05*G(X,Z,-1.2,9.4,3.6,1.6)*ss(3,-3,Y)+0.55*G(X,Z,4.6,9.0,1.6,1.8)*ss(3,-3,Y)
wave+=0.7*G(X,Z,-6.2,5.5,1.6,2.4)+0.55*G(X,Z,6.3,5.0,1.5,2.2)
# strands: sweep sideways on top, fall downward at the sides and back
topw=ss(5.5,8.5,Z)*ss(110,70,deg)
s_top=np.sin((Z*0.95+0.22*(X+2)**2*0.35+0.5*noise(X*0.7,Z*0.7,5,13))*5.4)
s_side=np.sin(T*24+2.5*np.sin(Z*0.8+T*3)+1.2*noise(T*5,Z*0.8,5,17))
strands=topw*s_top+(1-topw)*s_side
hair=hm*(vol+wave+0.22*strands+0.18*noise(T*6,Z*0.9,6,19)-0.75*partg)
add=np.where(Z<-6.6,beard,np.maximum(beard,0)) 
add=np.where(hm>0.001, np.maximum(hair,beard), beard)
# push radially outward from the vertical axis
X2=X+s*add; Y2=Y-c*add
# lift the crown where hair sits
Z2=Z+ss(9,11.85,Z)*0.9+ss(8,11,Z)*0.55*G(X,Y,-1.5,-3,3.5,4)

def fm(v): return ('%.3f'%v).rstrip('0').rstrip('.')
def sheet(grid,t,closed=False):
    return 'sheet([%s], t=%s, closed=%s)'%(','.join('[%s]'%','.join('(%s,%s,%s)'%(fm(a),fm(b),fm(c_)) for a,b,c_ in row) for row in grid),fm(t),'true' if closed else 'false')

def surf(secs,cap_bottom=False,cap_top=False,t=0.01):
    rows=[[(px,py,zv) for px,py in pts] for zv,pts in secs]
    def shrink(row,k):
        cx=sum(p[0] for p in row)/len(row); cy=sum(p[1] for p in row)/len(row)
        return [(cx+(p[0]-cx)*k,cy+(p[1]-cy)*k,p[2]) for p in row]
    if cap_bottom: rows=[shrink(rows[0],0.03),shrink(rows[0],0.5)]+rows
    if cap_top: rows=rows+[shrink(rows[-1],0.5),shrink(rows[-1],0.03)]
    return rows
import subprocess,re
def passes(rows,closed,t=0.01):
    open('_probe.sculta','w').write('a = %s\n'%sheet(rows,t,closed))
    return subprocess.run('sculta eval _probe.sculta',shell=True,capture_output=True,text=True).stdout.startswith('OK')
def smooth_rows(rows):
    n=len(rows[0])
    return [[tuple(0.25*r[i-1][k]+0.5*r[i][k]+0.25*r[(i+1)%n][k] if k<2 else r[i][k] for k in range(3)) for i in range(n)] for r in rows]
def repair(name,rows,closed):
    rows=[[tuple(p) for p in r] for r in rows]; n=len(rows)
    for sweep_ in range(3):
        bad=0
        for a in range(n-1):
            for it in range(14):
                open('_probe.sculta','w').write('a = %s\n'%sheet(rows[a:a+2],0.001,closed))
                o=subprocess.run('sculta eval _probe.sculta',shell=True,capture_output=True,text=True)
                if o.stdout.startswith('OK'): break
                bad+=1
                m=re.search(r'near \(([-\d.]+), ([-\d.]+), ([-\d.]+)\)',o.stdout+o.stderr)
                if not m: break
                q=np.array([float(v) for v in m.groups()])
                for i in (a,a+1):
                    old=np.array(rows[i]); new=old.copy(); w=len(old)
                    near=np.linalg.norm(old-q,axis=1)<0.5+0.12*it
                    for j in np.nonzero(near)[0]:
                        new[j,:2]=0.25*old[j-1,:2]+0.5*old[j,:2]+0.25*old[(j+1)%w,:2]
                    rows[i]=[tuple(v) for v in new]
        print(name,'repair pass',sweep_,'fixes',bad)
        if not bad: break
    # then relax the few spots where neighbouring bands cross, so the surface can stay in one sheet
    for it in range(120):
        open('_probe.sculta','w').write('a = %s\n'%sheet(rows,0.001,closed))
        o=subprocess.run('sculta eval _probe.sculta',shell=True,capture_output=True,text=True)
        m=re.search(r'near \(([-\d.]+), ([-\d.]+), ([-\d.]+)\)',o.stdout+o.stderr)
        if o.stdout.startswith('OK') or not m: break
        q=np.array([float(v) for v in m.groups()])
        i0=int(np.argmin([min(np.linalg.norm(np.array(r)-q,axis=1)) for r in rows]))
        span=2+it//30
        for i in range(max(1,i0-span),min(n-1,i0+span+1)):
            old=np.array(rows[i]); new=old.copy(); w=len(old)
            for j in np.nonzero(np.linalg.norm(old-q,axis=1)<0.5+0.006*it)[0]:
                new[j,:2]=0.3*old[j,:2]+0.15*(old[j-1,:2]+old[(j+1)%w,:2])+0.2*(np.array(rows[i-1][j][:2])+np.array(rows[i+1][j][:2]))
            rows[i]=[tuple(v) for v in new]
    print(name,'whole-sheet relax steps',it,o.stdout[:2])
    return rows
def add_part(name,rows,angle,closed=True):
    rows=repair(name,rows,closed)
    a=0; k=0; n=len(rows)
    def emit(block,t):
        nonlocal k
        k+=1
        L_.append('%s%s = %s | smooth(angle=180)'%(name,'' if k==1 else '_%d'%k,sheet(block,t,closed)))
    while a<n-1:
        lo,hi=a+2,n
        if passes(rows[a:n],closed,0.001): lo=n
        elif passes(rows[a:a+2],closed,0.001):
            while hi-lo>1:
                m=(lo+hi)//2
                if passes(rows[a:m],closed,0.001): lo=m
                else: hi=m
        else:
            pair=rows[a:a+2]; done=False
            for attempt in range(6):
                for t,blk in ((0.001,pair),(0.001,pair[::-1]),(0.001,[r[::-1] for r in pair]),(0.01,pair)):
                    if passes(blk,closed,t): emit(blk,t); done=True; break
                if done: break
                pair=smooth_rows(pair)
            if not done: print('gave up',name,a,rows[a][0][2])
            a+=1
            continue
        emit(rows[a:lo],0.001)
        a=lo-1
    print(name,k,'sheets')
L_=[]
# head: sheet-free loft; crown lift is applied per section mean
secs=[]
zlist=Z2.mean(axis=1)
for i in range(NZ):
    secs.append((zlist[i],list(zip(X2[i],Y2[i]))))
add_part('head',surf(secs,cap_top=True),75)

# ---------------- ears
def ear(side):
    secs=[]
    for zv in np.linspace(-4.5,2.2,34):
        yf=float(pchip([-4.5,-3.9,-2.5,-0.5,1.0,2.2],[0.5,0.0,-0.1,-0.5,-0.3,0.9])(zv))
        yb=float(pchip([-4.5,-3.8,-2.5,-1,0.6,1.6,2.2],[1.2,1.7,2.0,2.8,3.3,2.9,1.6])(zv))
        yc=(yf+yb)/2; hw_=(yb-yf)/2
        outer=[]; inner=[]
        for k in range(30):
            a=k/29; yy=yf+a*(yb-yf)
            # flare outward toward the back
            base=6.6+1.15*ss(0,1,a)*ss(-4.8,-1.5,zv)+0.55
            rr=math.hypot((yy-1.35)/1.75,(zv+0.6)/2.75)
            rim=0.55*math.exp(-((rr-0.86)/0.14)**2)*float(ss(0.15,0.35,a)+ss(0.3,1.5,zv))
            rim=min(rim,0.55)
            anti=0.32*math.exp(-((rr-0.5)/0.11)**2)*float(ss(0.35,0.55,a))
            concha=-0.85*math.exp(-(((yy-0.85)/0.55)**2+((zv+1.1)/0.85)**2))
            tragus=0.55*math.exp(-(((yy-0.15)/0.3)**2+((zv+1.45)/0.45)**2))
            edge_=math.sin(math.pi*min(max(a,0.015),0.985))**0.3
            px=base+(rim+anti+concha+tragus)*1.0
            px=6.0+(px-6.0)*(0.55+0.45*edge_)
            outer.append((side*px,yy))
        for k in range(8):
            a=1-k/7; yy=yf+a*(yb-yf)
            inner.append((side*(5.35+0.35*a*float(ss(-4.8,-1,zv))),yy+(0.02 if k in(0,7) else 0)))
        inner=inner[1:-1]
        pts=outer+inner
        if side<0: pts=pts[::-1]
        secs.append((zv,pts))
    return surf(secs,True,True)
add_part('ear_right',ear(-1),70)
add_part('ear_left',ear(1),70)

# ---------------- coat: shoulders and chest, shirt, waistcoat, lapels
ct=[(-30.0,14.6,5.8,5.6),(-28.5,15.6,6.4,6.0),(-26,16.4,6.9,6.5),(-23,16.0,6.7,6.5),(-21.3,14.4,6.2,6.3),
    (-20,11.4,5.7,5.9),(-19,8.4,5.2,5.6),(-18,6.2,4.7,5.3),(-17,5.1,4.3,5.0)]
zc=[t[0] for t in ct]
cW=pchip(zc,[t[1] for t in ct]); cF=pchip(zc,[t[2] for t in ct]); cB=pchip(zc,[t[3] for t in ct])
NCT,NCZ=96,60
u2=np.linspace(-math.pi,math.pi,NCT,endpoint=False); t2=u2-0.6*np.sin(u2)
z2=np.linspace(-30,-17,NCZ)
T2,Zc=np.meshgrid(t2,z2)
s2,c2=np.sin(T2),np.cos(T2)
ex=np.where(c2>0,2.7,2.5)
Xc=cW(Zc)*np.sign(s2)*np.abs(s2)**(2/ex)
Yc=-np.where(c2>0,cF(Zc),cB(Zc))*np.sign(c2)*np.abs(c2)**(2/ex)
fr=ss(0.05,0.4,c2)
# V opening half-width of the coat
vw=np.interp(Zc,[-30,-27.5,-24,-20,-17.2],[0.15,0.35,2.2,3.7,4.3])
ax=np.abs(Xc)
inside=ss(vw+0.3,vw-0.3,ax)
lapw=np.interp(Zc,[-30,-27.5,-24,-22,-21.3,-20.9,-19,-17.2],[0.2,0.6,2.4,3.3,2.2,2.8,2.0,1.3])
lap=ss(vw-0.18,vw+0.2,ax)*ss(vw+lapw+0.2,vw+lapw-0.2,ax)
h=np.zeros_like(Xc)
h-=0.55*inside
h+=lap*0.15
# waistcoat V over the shirt
ww=np.interp(Zc,[-30,-25,-21,-17.2],[0.0,0.25,2.0,3.0])
vest=inside*ss(ww-0.28,ww+0.28,ax)
h+=0.3*vest
# shirt pleats and studs

for bz_ in (-19.8,-21.6,-23.4):
    h+=0.3*np.sqrt(np.clip(1-(Xc/0.33)**2-((Zc-bz_)/0.33)**2,0,1))
for bz_ in (-26.0,-28.2):
    h+=0.55*np.sqrt(np.clip(1-((Xc-0.55)/0.55)**2-((Zc-bz_)/0.55)**2,0,1))
# front closing seam and cloth folds
h-=0.2*np.exp(-((Xc-0.0)/0.12)**2)*ss(-27.4,-27.8,Zc)
folds=0.22*np.sin(Xc*0.9+Zc*0.55+1.4*np.sin(Zc*0.4))*ss(5,9,ax)+0.12*noise(Xc*0.7,Zc*0.7,6,23)*(1-inside)
# sleeve seams
h-=0.3*np.exp(-((ax-(11.8+0.06*(Zc+25)**2))/0.22)**2)*ss(-21.3,-22.3,Zc)
h=h*fr+folds*(1-0.6*lap)
nx=Xc/cW(Zc); ny=Yc/np.where(c2>0,cF(Zc),cB(Zc)); Ln=np.maximum(np.hypot(nx,ny),1e-6)
Xc2=Xc+nx/Ln*h*(1-fr); Yc2=np.where(fr>0.5,Yc-h,Yc+ny/Ln*h)
Yc2=Yc+(-h)*fr+ (ny/Ln*h)*(1-fr)
Yc2=Yc2*(1-0.3*ss(0.45,1.0,np.abs(Xc)/cW(Zc)))
add_part('coat',surf([(z2[i],list(zip(Xc2[i],Yc2[i]))) for i in range(NCZ)],cap_bottom=True),65)

# lapels: their own grids, so the edges run clean
def lapel(side):
    rows=[]
    zk_=[-27.6,-26,-24,-22,-21.5,-21.05,-20.6,-19.5,-18,-17.4]
    for zv in np.linspace(-27.6,-17.4,26):
        v=float(np.interp(zv,[-30,-27.5,-24,-20,-17.2],[0.15,0.35,2.2,3.7,4.3]))
        w_=float(np.interp(zv,[-27.6,-26,-24,-22,-21.5,-21.05,-20.6,-19.5,-18,-17.4],[0.25,1.5,2.7,3.5,3.4,2.2,3.0,2.5,1.6,1.0]))
        ring=[]
        us=[0,0.06,0.2,0.4,0.6,0.8,0.93,1.0]
        def surfy(xx,lift):
            r=min(abs(xx)/float(cW(zv)),0.96)
            return -(float(cF(zv))*(1-r**2.7)**(1/2.7)*(1-0.3*float(ss(0.45,1.0,r)))+lift)
        lift=[0.55,0.85,0.95,0.92,0.87,0.82,0.72,0.3]
        for uu,l in zip(us,lift):
            xx=side*(v-0.05+uu*w_); ring.append((xx,surfy(xx,l),float(zv)))
        for uu in us[::-1]:
            xx=side*(v+0.05+uu*(w_-0.1)); ring.append((xx,surfy(xx,-0.35),float(zv)))
        rows.append(ring if side>0 else ring[::-1])
    return rows
add_part('lapel_left',lapel(1),180)
add_part('lapel_right',lapel(-1),180)

# coat collar band behind the neck
def band(zb,zt,rxb,ryfb,rybb,flare,gap,nz=6,nt=90,cy=0.0,tip=0.0,spread=0.0):
    g=[]
    for j in range(nz):
        a=j/(nz-1); row=[]
        for i in range(nt):
            t=math.radians(gap+(360-2*gap)*i/(nt-1))
            ct_,st=math.cos(t),math.sin(t)
            k=1+flare*a
            zz_=zb+(zt-zb)*a
            # collar points dip and open at the front
            front_=max(0,ct_)**6
            zz_-=a*tip*front_
            row.append((rxb*k*st, cy-(ryfb if ct_>0 else rybb)*k*ct_, zz_))
        g.append(row)
    return g
L_.append('coat_collar = %s | smooth(angle=60)'%sheet(band(-19.0,-15.9,5.8,5.25,5.6,-0.05,48,cy=0.0),0.45))
L_.append('shirt_collar = %s | smooth(angle=60)'%sheet(band(-17.8,-13.9,5.0,4.6,5.0,0.04,11,cy=0.1,tip=0.55),0.28))

# bow tie: two soft, unequal wings and a knot
def wing(side,length,droop,half):
    secs_=[]
    NU,NV=18,20
    grid=[]
    for i in range(NU):
        a=i/(NU-1)
        cx_=side*(0.35+length*a)
        cz_=-17.0-droop*a*a
        hh=0.45+(half-0.45)*ss(0,0.9,a)
        hh*= 1 if a<0.93 else max(0.55,1-((a-0.93)/0.07)*0.45)
        cy_=-5.4+0.6*a*a
        ring=[]
        for j in range(NV):
            p=2*math.pi*j/NV
            zz_=cz_+hh*math.cos(p)
            yy_=cy_-0.42*math.sin(p)*(1-0.25*a)
            ring.append((cx_,yy_,zz_))
        grid.append(ring)
    return grid
def tube_loft(rows):
    def shrink(row,k):
        c=[sum(p[i] for p in row)/len(row) for i in range(3)]
        return [tuple(c[i]+(p[i]-c[i])*k for i in range(3)) for p in row]
    return [shrink(rows[0],0.05)]+rows+[shrink(rows[-1],0.6),shrink(rows[-1],0.05)]
add_part('tie_right',tube_loft(wing(-1,3.5,0.75,1.05)),55)
add_part('tie_left',tube_loft(wing(1,3.1,0.3,0.95)),55)
L_.append('tie_knot = sphere(1) | scale(0.75,0.6,0.72) | move(0,-5.45,-17.0) | smooth(angle=60)')

L_.append('socle = revolve([(0,-33.2),(8.6,-33.2),(8.6,-32.5),(7.4,-31.9),(6.2,-31.0),(6.6,-30.2),(7.6,-29.6),(7.6,-29.0),(0,-29.0)], segs=72) | scale(1,0.68,1) | smooth(angle=35)')
L_.append('plinth = box(19,13,4.4) | move(0,0,-35.4) | bevel("all",0.18) | smooth(angle=30)')
L_.append('plinth_foot = box(20.4,14.4,0.9) | move(0,0,-38.0) | bevel("all",0.12) | smooth(angle=30)')
L_.append('signature = text3d("Claude Sonnet 5.6", height=1.25, depth=0.35) | rot(90,0,180) | move(0,6.45,-35.4)')
open('bust.sculta','w').write('\n'.join(L_)+'\n')
import os; os.remove('_probe.sculta')
