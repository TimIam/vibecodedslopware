import math
from pathlib import Path

P = Path(__file__).with_name('bust.sculta')
L = []
def fmt(v): return f'{v:.4f}'
def pts(seq): return '[' + ','.join('(' + ','.join(fmt(v) for v in p) + ')' for p in seq) + ']'
def add(name, s):
    omitted=('earrim_','earbowl_','hairlock_','sidelock_','crown_groove_','beard_strand_',
             'temple_','jawbeard_','lapel_','collar_','ala_','lower_','brow_','sideburn_')
    if name.startswith(omitted) or name in ('beard_bulk','beard_point','chin_curtain','mouth_shadow','philtrum','upper_lip','lower_lip'):
        return
    L.append(f'{name} = {s}')
def gauss(x, mu, sig): return math.exp(-((x-mu)/sig)**2)

# Vertical cross-sections, with broad, slowly changing masses rather than an ideal oval.
profile = [
    (2.62,.08,.13,-.01),(2.78,.42,.37,-.01),(3.08,.57,.45,0),(3.30,.62,.45,0),
    (3.60,.66,.47,0),(3.88,.73,.50,.01),(4.16,.78,.53,.025),
    (4.42,.78,.53,.035),(4.65,.76,.52,.045),(4.94,.72,.51,.055),
    (5.12,.70,.52,.07),(5.30,.68,.52,.08),(5.49,.56,.44,.08),
    (5.65,.31,.29,.08),(5.70,.03,.04,.08)]
def interp(z):
    for i in range(len(profile)-1):
        a,b=profile[i],profile[i+1]
        if a[0]<=z<=b[0]:
            t=(z-a[0])/(b[0]-a[0]);return tuple(a[j]*(1-t)+b[j]*t for j in range(1,4))
    return profile[-1][1:]

rings=[]
for i in range(124):
    z=2.62+(5.70-2.62)*i/123
    w,d,cy=interp(z)
    ring=[]
    for j in range(128):
        th=2*math.pi*j/128
        x=w*math.sin(th)
        y=cy-d*math.cos(th)
        front=max(0,math.cos(th))**3
        ax=abs(x)
        relief=0
        relief+=.095*gauss(ax,.38,.18)*gauss(z,4.53,.12) # brow
        relief-=.072*gauss(ax,.34,.18)*gauss(z,4.37,.13) # orbital hollows
        relief+=.067*gauss(ax,.34,.115)*gauss(z,4.37,.059) # eye under lids
        relief+=.030*gauss(ax,.34,.17)*gauss(z,4.438-.10*(ax-.34)**2,.027)
        relief+=.019*gauss(ax,.34,.16)*gauss(z,4.305,.025)
        relief+=.087*gauss(ax,.48,.25)*gauss(z,3.96,.22) # cheekbone
        relief-=.085*gauss(ax,.42,.19)*gauss(z,3.69,.17) # gaunt cheek
        relief-=.038*gauss(ax,.30+.16*(3.85-z),.055)*gauss(z,3.64,.35) # fold
        relief+=.025*gauss(ax,.08,.15)*gauss(z,4.57,.19) # glabella
        relief-=.015*gauss(z,4.88,.025)*gauss(ax,.33,.40) # forehead furrow
        relief-=.011*gauss(z,5.01,.025)*gauss(ax,.30,.38)
        relief+=.022*gauss(ax,.15,.20)*gauss(z,3.44,.10) # chin
        relief+=.052*gauss(ax,.11,.15)*gauss(z,3.758,.031)
        relief+=.048*gauss(ax,.10,.15)*gauss(z,3.678,.040)
        relief-=.028*gauss(ax,.08,.16)*gauss(z,3.719,.016)
        beard_top=3.56+.50*(ax/.75)**2
        beard_mask=1/(1+math.exp(max(-30,min(30,(z-beard_top)/.045))))
        relief+=beard_mask*(.155+.035*math.sin(19*x+2*z)+.015*math.sin(39*x-3*z))
        y-=front*relief
        x+=.013*gauss(z,3.8,.7)*math.sin(th*2)
        ring.append((x,y,z))
    rings.append((z,ring))
add('face','loft(['+','.join('('+fmt(z)+','+pts([(x,y) for x,y,_ in r])+')' for z,r in rings)+']) | smooth(angle=50)')

# Long narrow bridge opening into a slightly asymmetric bulb, with separate alae.
nose_sections=[(3.94,.09,-.72,.09),(3.99,.17,-.78,.16),(4.05,.16,-.77,.17),(4.15,.105,-.72,.13),(4.29,.085,-.65,.10),(4.48,.083,-.57,.08),(4.65,.11,-.50,.05),(4.72,.12,-.44,.02)]
nr=[]
for z,w,cy,d in nose_sections:
    nr.append((z,[(w*math.sin(2*math.pi*j/32),cy-d*math.cos(2*math.pi*j/32),z) for j in range(32)]))
add('nose','loft(['+','.join('('+fmt(z)+','+pts([(x,y) for x,y,_ in r])+')' for z,r in nr)+']) | smooth(angle=55)')
for side in (-1,1):
    tag='l' if side<0 else 'r'
    add('ala_'+tag,f'sphere(1) | scale(.115,.102,.074) | move({fmt(side*.135)},-.802,3.975) | smooth(angle=50)')
    # The ears have a rim, a recessed bowl, and a distinctive lower lobe.
    add('ear_'+tag,f'sphere(1) | scale(.110,.083,.200) | rot(0,0,{fmt(side*12)}) | move({fmt(side*.782)},.018,4.12) | smooth(angle=50)')
    for k,(x,y,z,r) in enumerate([(side*.80,-.111,4.35,.038),(side*.91,-.105,4.23,.042),(side*.92,-.103,4.07,.039),(side*.84,-.112,3.91,.035)]):
        add(f'earrim_{tag}_{k}',f'sphere(1) | scale({fmt(r)},.035,.07) | move({fmt(x)},{fmt(y)},{fmt(z)}) | smooth(angle=50)')
    add('earbowl_'+tag,f'sphere(1) | scale(.075,.027,.12) | move({fmt(side*.837)},-.134,4.15) | smooth(angle=50)')

# Inset eyeballs and strongly modeled upper and lower lids.
for side in (-1,1):
    tag='l' if side<0 else 'r'
    add('eye_'+tag,f'sphere(1) | scale(.140,.043,.064) | move({fmt(side*.340)},-.455,4.375) | smooth(angle=50)')
    for lid,coords,rad in [
        ('upper',[(.185,-.603,4.382),(.255,-.638,4.425),(.350,-.649,4.439),(.442,-.624,4.417),(.495,-.585,4.383)],.026),
        ('lower',[(.190,-.587,4.365),(.275,-.628,4.332),(.360,-.632,4.327),(.445,-.604,4.350),(.490,-.573,4.382)],.018),
        ('brow',[(.163,-.604,4.537),(.260,-.650,4.566),(.373,-.646,4.562),(.477,-.598,4.535),(.553,-.530,4.496)],.037)]:
        add(lid+'_'+tag,f'tube({pts([(side*x,y+.115,z+(0.012 if side<0 else 0)) for x,y,z in coords])},r={fmt(rad*.65)}) | smooth(angle=55)')
    add('pupil_'+tag,f'sphere(1) | scale(.025,.013,.026) | move({fmt(side*.343)},-.497,4.376) | smooth(angle=50)')

# Thin, clean-shaven lips below a pronounced philtrum.
add('philtrum','tube([(0,-.650,3.942),(0,-.658,3.852)],r=.018) | smooth(angle=50)')
add('mouth_shadow','tube([(-.235,-.648,3.728),(-.13,-.685,3.719),(0,-.700,3.726),(.13,-.687,3.709),(.238,-.641,3.723)],r=.012) | smooth(angle=50)')
add('upper_lip','tube([(-.195,-.645,3.751),(-.09,-.678,3.768),(0,-.687,3.756),(.09,-.677,3.760),(.19,-.645,3.750)],r=.025) | smooth(angle=50)')
add('lower_lip','tube([(-.17,-.646,3.695),(-.08,-.684,3.678),(.02,-.692,3.681),(.13,-.668,3.694),(.19,-.641,3.709)],r=.034) | smooth(angle=50)')

# Hair: a large swept crown, receding temples, and tapered directional locks.
cap=[]
for z,w,d,cy in [(5.18,.64,.49,.06),(5.27,.71,.52,.06),(5.40,.73,.53,.07),(5.53,.66,.51,.09),(5.64,.51,.42,.10),(5.72,.30,.27,.10),(5.77,.04,.04,.10)]:
    cap.append((z,[(w*math.sin(2*math.pi*j/64),cy-d*math.cos(2*math.pi*j/64)-.008*math.cos(17*2*math.pi*j/64),z) for j in range(64)]))
add('hair_mass','loft(['+','.join('('+fmt(z)+','+pts([(x,y) for x,y,_ in r])+')' for z,r in cap)+']) | smooth(angle=50)')
for k in range(13):
    u=(k-6)/6
    x0=.57*u
    z0=5.09+.19*gauss(x0,0,.31)+.018*math.sin(8*x0)+.025
    path=[]
    for t in (0,.11,.20):
        z=min(5.53,z0+t)
        x=x0+.045*t/.2
        w,d,cy=interp(z)
        y=cy-d*math.sqrt(max(.05,1-(x/w)**2))-.045
        path.append((x,y,z))
    add(f'crown_groove_{k}',f'tube({pts(path)},r=.009) | smooth(angle=50)')
for k in range(19):
    u=(k-9)/9
    x0=u*.62
    coords=[(x0*.7,.03,5.88),(x0*.93,-.27,5.75),(x0,-.47,5.56),(x0+.08,-.53,5.35)]
    add(f'hairlock_{k}',f'tube({pts(coords)},r={fmt(.022+.012*(1-abs(u)))}) | smooth(angle=50)')
for side in (-1,1):
    tag='l' if side<0 else 'r'
    add('temple_'+tag,f'sphere(1) | scale(.16,.115,.36) | rot(0,{fmt(side*12)},0) | move({fmt(side*.65)},-.28,5.15) | smooth(angle=50)')
    for k in range(7):
        x=side*(.60+.025*k)
        add(f'sidelock_{tag}_{k}',f'tube({pts([(x*.91,-.24,5.57),(x,-.40,5.34),(x,-.42,5.12)])},r=.019) | smooth(angle=50)')

# Beard is a chin curtain, with bare upper lip and descending sideburns.
add('beard_bulk','sphere(1) | scale(.55,.18,.32) | move(0,-.49,3.13) | smooth(angle=55)')
add('chin_curtain','tube([(-.60,-.32,3.44),(-.53,-.39,3.12),(-.36,-.42,2.86),(0,-.48,2.75),(.36,-.42,2.86),(.53,-.39,3.12),(.60,-.32,3.44)],r=.055) | smooth(angle=55)')
add('beard_point','sphere(1) | scale(.38,.29,.37) | move(.025,-.39,2.94) | smooth(angle=55)')
for side in (-1,1):
    tag='l' if side<0 else 'r'
    add('sideburn_'+tag,f'sphere(1) | scale(.085,.065,.27) | rot(0,{fmt(side*12)},0) | move({fmt(side*.65)},-.235,3.69) | smooth(angle=50)')
    add('jawbeard_'+tag,f'sphere(1) | scale(.34,.27,.24) | move({fmt(side*.42)},-.35,3.29) | smooth(angle=50)')
for k in range(25):
    u=(k-12)/12
    x=.44*u
    z=3.30+.09*abs(u)
    y=-.595+.13*abs(u)
    coords=[(x,y,z),(x+.01*u,y-.015,z-.10),(x+.02*u,y+.015,z-.22)]
    add(f'beard_strand_{k}',f'tube({pts(coords)},r=.006) | smooth(angle=50)')

# Neck and formal black-coat silhouette, translated into marble masses.
add('neck','cyl(.36,.54,segs=48) | scale(1,.82,1) | move(0,.01,2.72) | smooth(angle=50)')
shoulder=[]
for z,w,d,cy in [(1.22,1.10,.54,.11),(1.40,1.22,.57,.09),(1.74,1.34,.60,.07),(2.04,1.39,.62,.06),(2.28,1.34,.60,.06),(2.51,1.17,.54,.07),(2.70,.73,.42,.06),(2.83,.44,.34,.05)]:
    shoulder.append((z,[(w*math.sin(2*math.pi*j/48),cy-d*math.cos(2*math.pi*j/48),z) for j in range(48)]))
add('coat','loft(['+','.join('('+fmt(z)+','+pts([(x,y) for x,y,_ in r])+')' for z,r in shoulder)+']) | smooth(angle=45)')
def panel(name,coords,y,depth=.045):
    # Extrude a vertical XZ contour toward the viewer.
    add(name,f'extrude2d({pts(coords)},{fmt(0)},{fmt(depth)}) | rot(90,0,0) | move(0,{fmt(y)},0) | smooth(angle=30)')
panel('shirt', [(-.25,2.67),(-.37,2.43),(0,1.99),(.37,2.43),(.25,2.67)],-.56,.027)
panel('lapel_left',[(-.34,2.69),(-.61,2.49),(-.39,2.32),(-.76,1.81),(-.28,1.98),(-.07,2.34)],-.55,.030)
panel('lapel_right',[(.34,2.69),(.61,2.49),(.39,2.32),(.76,1.81),(.28,1.98),(.07,2.34)],-.55,.030)
panel('collar_left',[(-.31,2.67),(-.52,2.53),(-.18,2.39),(-.05,2.50)],-.61,.028)
panel('collar_right',[(.31,2.67),(.52,2.53),(.18,2.39),(.05,2.50)],-.61,.028)
panel('bow_left',[(-.065,2.48),(-.30,2.57),(-.27,2.40),(-.06,2.46)],-.64,.040)
panel('bow_right',[(.065,2.48),(.30,2.57),(.27,2.40),(.06,2.46)],-.64,.040)
add('bow_knot','sphere(1) | scale(.067,.045,.071) | move(0,-.704,2.47) | smooth(angle=40)')

# Restrained round socle with an inset waist.
add('base_lower','cyl(1.05,.17,segs=96) | move(0,.06,.085) | smooth(angle=50)')
add('base_waist','cyl(.92,.84,segs=96) | move(0,.06,.65) | smooth(angle=50)')
add('base_upper','cyl(1.06,.17,segs=96) | move(0,.06,1.15) | smooth(angle=50)')
add('base_rim_lower','torus(1.00,.035) | move(0,.06,.21) | smooth(angle=50)')
add('base_rim_upper','torus(1.00,.035) | move(0,.06,1.08) | smooth(angle=50)')
add('signature','text3d("GPT-6 Sol",height=.13,depth=.022) | rot(90,0,180) | align(x,center,0) | move(0,.986,.58) | smooth(angle=45)')

P.write_text('\n'.join(L)+'\n',encoding='utf-8')
print(f'Wrote {P.name}: {len(L)} parts, {P.stat().st_size} bytes')
