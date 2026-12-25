# The planted island in the turning circle, now a snow cake with a street sign for a candle. Round, radius 1.5, .95 high; sign solid to 1.85.
from kit import *
exec(open(HERE + '/maple-court_2.py', encoding='utf8').read())
p = Prop('mc_island_sign', seed=9)
W, G = 'srf_wood', 'srf_paint'
a = p.sculta(); p.tess([a['field']], .5)
p.paint([a['postl'], a['postr'], a['rail1'], a['rail2']], wear=.6, dirt=0, vary=.12, bottom='#4a3324'); p.paint(a['field'], wear=.2, dirt=0); p.paint(a['small'], wear=.5, dirt=0, vary=.1)
p.nails([(x, s * .090, z) for x in (-.765, .765) for z in (1.24, 1.715) for s in (-1,)], r=.018, mat=G, color='#6a6d72'); p.nails([(x, .090, z) for x in (-.765, .765) for z in (1.24, 1.715)], r=.018, normal=(0, 1, 0), mat=G, color='#6a6d72')
gold = '#e6ad3c'
for s in (0, 180):
    f = -1 if s == 0 else 1
    text(p, 'MAPLE COURT', 1.10, G, gold, at=(.105 * -f, f * .048, 1.475), rot=(90, 0, s), depth=.030, bold=.018, height=.20, vary=.05, top='#f7d06a', bottom='#b9791f')
    text(p, 'DRIVE SLOWLY', .84, G, '#7c2218', at=(.02, f * .033, 1.085), rot=(90, 1.6 * f, s), depth=0, bold=.012, height=.080, vary=.15,
         shape=lambda v: Vector((v.x, v.y + .010 * math.sin(v.x * 17) + .006 * math.sin(v.x * 41), v.z)))
    # a maple leaf, cut by hand
    L = [(0, -.50), (.03, -.18), (.30, -.24), (.24, -.12), (.50, .10), (.38, .13), (.42, .28), (.22, .20), (.24, .40), (.12, .32), (0, .55)]
    P = L + [(-x, y) for x, y in L[-2:0:-1]]; n = len(P); k = .235
    V = [Vector((x * k, y * k, .026)) for x, y in P] + [Vector((x * k * 1.06, y * k * 1.06, 0)) for x, y in P] + [Vector((0, 0, .040))]
    F = [(i, (i + 1) % n, 2 * n) for i in range(n)] + [(i + n, (i + 1) % n + n, (i + 1) % n, i) for i in range(n)]
    q = p.mesh(V, F, G, '#d2542a', smooth=25, dirt=0, wear=0, top='#e8782f'); p.place(q, (-.585 * -f, f * .046, 1.475), (90, 0, s)); p.place(q)
# --- kerbstones: a ring of rough granite, no two alike
k = 0; ang = 0
while ang < 352:
    w = min(p.rnd.uniform(21, 29), 360 - ang); w = 360 - ang if 360 - ang - w < 14 else w; c = math.radians(ang + w / 2); L = 2 * 1.36 * math.sin(math.radians(w / 2)) - .025
    h = p.rnd.uniform(.30, .36); p.box((L, .22, h), 'srfw_stone', ['#8d9096', '#a19d97', '#7c8088', '#98a0a8'][k % 4], at=(math.sin(c) * 1.365, -math.cos(c) * 1.365, h / 2 - .10), rot=(p.rnd.uniform(-3, 3), 0, math.degrees(c)), bevel=.030, wonky=.012, dirt=.35, wear=.5, vary=.12); ang += w; k += 1
# --- the cake
def top(x, y):
    r = math.hypot(x, y); a = math.atan2(y, x); R = 1.405 + .035 * nz((math.cos(a) * 1.4, math.sin(a) * 1.4, 0), 1.6, 5)
    if r > R: return None
    e = min(1, (R - r) / .17); z = .74 + .195 * math.sqrt(1 - (1 - e) ** 2) + .012 * nz((x, y, 1), 2, 5)
    z += .035 * math.exp(-(max(0, abs(x) - .8) ** 2 + y * y) / .04)          # banked against the boards
    return z - .10 * math.exp(-((x - .72) ** 2 + (y + 1.30) ** 2) / .030)     # one bite where a wheel met it
heap(p, -1.45, 1.45, -1.45, 1.45, top, h=.034, tris=720)
# --- what is left of the shrub
for x, y, L, t in ((-.95, -.45, .34, .5), (-.82, -.62, .26, -.3), (-1.02, -.66, .22, .9), (.55, .72, .32, .4), (.70, .62, .24, 1.6), (.42, .80, .2, -.8)):
    b = Vector((x, y, .86)); q = b + Vector((math.cos(t * 3) * .10, math.sin(t * 3) * .10, L)); p.tube([b, b.lerp(q, .5) + Vector((.02, 0, .01)), q], [.014, .010, .004], W, '#6a4330', seg=4, caps=False, dirt=0, wear=0)
    p.tube([b.lerp(q, .5), b.lerp(q, .6) + Vector((math.sin(t * 5) * .11, math.cos(t * 5) * .09, .10))], [.008, .003], W, '#6a4330', seg=3, caps=False, dirt=0, wear=0)
p.snow_cap([a['rail1'], a['postl'], a['postr']], depth=.088, overhang=.32, tris=200)
p.snow_cap(a['rail2'], under=[], depth=.028, overhang=.1, tris=70)
census(p); p.finish(); reach(p, [(1.5, 0, .95), (.86, 1.1, 2)], 'island')
