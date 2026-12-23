# A sentry: saucepan helmet, one twig arm cocked back with a snowball. The scarf takes the team colour. 1.95 m.
from kit import *
p = Prop('snowman', seed=6)
p.snow_lumps([(0, 0, .40, .50, .48, .45), (.02, 0, 1.03, .36, .35, .33), (.0, -.02, 1.50, .245, .24, .235), (0, 0, -.02, .74, .70, .14)], blend=.045, rough=.02, tris=950)
W, coal, twig = 'srf_wood', '#26231f', '#5b4030'
face = lambda a, z, R=.238: Vector((math.sin(math.radians(a)) * R, -.02 - math.cos(math.radians(a)) * R, z))
for a, z, s in [(-21, 1.555, .030), (20, 1.56, .037), (-26, 1.425, .017), (-15, 1.402, .017), (-3, 1.396, .017), (10, 1.408, .017), (21, 1.436, .017)]:
    p.blob(s, W, coal, at=face(a, z, .232), sub=1, amp=.25, smooth=20, wear=0, dirt=0)
for x, z, s in [(.02, 1.13, .034), (.03, .97, .036), (.03, .68, .04), (.02, .46, .04)]:                      # buttons
    p.blob(s, W, coal, at=(x, -(.345 if z > .8 else .455 if z > .6 else .475), z), sub=1, amp=.25, smooth=20, wear=0, dirt=0)
p.tube([face(-34, 1.63, .235), face(-22, 1.605, .25), face(-10, 1.585, .245)], [.007, .013, .008], W, twig, seg=5)       # a scowl
p.tube([face(9, 1.595, .245), face(21, 1.628, .25), face(33, 1.64, .235)], [.008, .013, .006], W, twig, seg=5)
n0 = face(-1, 1.49, .21)
p.tube([n0, n0 + Vector((.004, -.09, .008)), n0 + Vector((-.006, -.18, .002)), n0 + Vector((-.012, -.27, -.022))], [.036, .031, .020, .005], W, '#e2701c', seg=8, dirt=0, wear=0, top='#f08a2c')
def arm(pts, rr, twigs):
    p.tube(pts, rr, W, twig, seg=6, wear=0, dirt=0, bottom='#453024')
    for a, b in twigs:
        p.tube([a, (Vector(a) + Vector(b)) / 2 + Vector((0, .012, .012)), b], [.011, .009, .004], W, twig, seg=5, dirt=0, wear=0)
# throwing arm (his right, at -X): up and back, ball in the fork
h = Vector((-.70, .20, 1.66))
arm([(-.26, .02, 1.12), (-.50, .10, 1.17), (-.62, .16, 1.38), h], [.024, .021, .018, .013], [(h, h + Vector((-.10, -.05, .10))), (h, h + Vector((.09, -.03, .11))), (h, h + Vector((-.01, .10, .09))), ((-.52, .11, 1.20), (-.63, .05, 1.17))])
p.blob(.085, SNOW, '#f4f8ff', at=h + Vector((-.005, .0, .135)), sub=2, amp=.05, wear=0, dirt=0)
# pointing arm: at you
g = Vector((.80, -.46, 1.34))
arm([(.28, -.05, 1.10), (.56, -.22, 1.12), g], [.024, .019, .013], [(g, g + Vector((.05, -.17, .035))), (g, g + Vector((.12, -.05, .06))), ((.60, -.25, 1.15), (.66, -.20, 1.27))])
# scarf: a fat knitted ring and two tails
ring = [Vector((math.cos(t) * .250 + .004, math.sin(t) * .250 - .012, 1.302 + .022 * math.sin(t * 2 + .6) - .02 * math.sin(-t))) for t in np.linspace(-1.2, 2 * math.pi - .85, 16)]
p.tube(ring, [.066 + .007 * math.sin(i * 2.1) for i in range(16)], 'team_knit', '#ffffff', seg=8, caps=False, dirt=0, wear=0, smooth=80)
def tail(x, L, w, seed, dz=0):
    V, F = [], []; n = 6
    for i in range(n + 1):
        t = i / n; z = 1.30 + dz - L * t; y = -(.315 + .10 * math.sin(math.pi * min(1, t * 1.25)) + .02 * math.sin(t * 7 + seed)); X = x + .05 * math.sin(t * 3 + seed)
        ww = w * (.72 + .28 * min(1, t * 2.5)); V += [Vector((X - ww, y, z)), Vector((X + ww, y + .008, z)), Vector((X + ww, y - .034, z)), Vector((X - ww, y - .042, z))]
    for i in range(n):
        for k in range(4):
            a, b = i * 4 + k, i * 4 + (k + 1) % 4; F.append((a, a + 4, b + 4, b))
    F += [(0, 1, 2, 3), tuple(n * 4 + k for k in (3, 2, 1, 0))]
    bm = p.mesh(V, F, 'team_knit', '#ffffff', dirt=0, wear=0, smooth=50); p.bevel(bm, .010); return bm
tail(-.075, .46, .062, 0); tail(.055, .34, .060, 2, -.01)
# saucepan
hat = [p.lathe([(.001, .02), (.200, .02), (.212, .0), (.226, .012), (.222, .03), (.214, .165), (.200, .186), (.001, .190)], 'srf_metal', '#8f9aa6', at=(.0, -.012, 1.638), rot=(-6, 9, 0), seg=18, vary=.05, dirt=0, bottom='#5d6670'),
       p.tube([(.20, .03, 1.735), (.30, .045, 1.745), (.46, .07, 1.735), (.50, .076, 1.728)], [.016, .017, .021, .015], 'srf_metal', '#3c4046', seg=6, dirt=0),
       p.blob(.016, 'srf_metal', '#c4ccd4', at=(.222, .034, 1.737), sub=1, amp=0, dirt=0)]
p.snow_cap(hat, depth=.055, overhang=.3, tris=260, res=1.4)
p.finish()
