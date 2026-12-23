# A round-shouldered little hatchback that slid down the drive and lives there now. 1.76 x 1.70 x 4.0 with its snow, front +Z.
from kit import *
exec(open(HERE + '/maple-court_2.py', encoding='utf8').read())
p = Prop('mc_hatchback', seed=13)
Pt, Pl, Gl = 'srf_paint', 'srf_plastic', 'srfw_glass_frost'
must, dark = '#d99a1e', '#a86a12'
a = p.sculta()
# --- body: half sections joined front to back (y, half width, deck height, how far the nose rolls under)
ST = [(-1.955, .66, .76, .10), (-1.93, .745, .815, .05), (-1.83, .81, .865, .02), (-1.55, .855, .90, 0), (-1.20, .872, .925, 0), (-.80, .875, .945, 0), (-.1, .875, .955, 0), (.7, .875, .955, 0), (1.25, .872, .95, 0), (1.62, .85, .93, 0), (1.84, .79, .90, .02), (1.915, .72, .86, .06)]
SEC = [(.95, .0, 0), (.965, .22, 0), (1.0, .46, 0), (.995, .62, 0), (.955, -.10, 1), (.86, -.025, 1), (.70, .0, 1), (0, .022, 1)]
V, F = [], []; m = len(SEC) * 2 - 1
for y, w, zt, roll in ST:
    half = [(f * w, (zt + z) if d else z + (roll if z < .3 else 0)) for f, z, d in SEC]; V += [Vector((x, y, z)) for x, z in half] + [Vector((-x, y, z)) for x, z in half[-2::-1]]
for i in range(len(ST) - 1):
    for j in range(m - 1): F.append((i * m + j, (i + 1) * m + j, (i + 1) * m + j + 1, i * m + j + 1))
F += [tuple(range(m)), tuple((len(ST) - 1) * m + j for j in range(m))[::-1]]
body = p.mesh(V, F, Pt, must, smooth=50, wear=.2, dirt=.5, vary=.04, top='#e5ad35', bottom='#b87716')
# --- greenhouse: a bevelled wedge
bm = bmesh.new(); lo = [(-.80, -.80), (.80, -.80), (.80, 1.80), (-.80, 1.80)]; hi = [(-.62, -.16), (.62, -.16), (.62, 1.46), (-.62, 1.46)]
v = [bm.verts.new((x, y, .90)) for x, y in lo] + [bm.verts.new((x, y, 1.57)) for x, y in hi]
bm.faces.new(v[4:]); [bm.faces.new((v[i], v[(i + 1) % 4], v[4 + (i + 1) % 4], v[4 + i])) for i in range(4)]
bmesh.ops.bevel(bm, geom=[e for e in bm.edges if max(q.co.z for q in e.verts) > 1], offset=.085, segments=2, affect='EDGES', profile=.6)
cab = p._add(_k._obj('cab', bm), Pt, must, smooth=60, wear=.2, dirt=0, vary=.04, top='#e5ad35', bottom='#cf9019')
def pane(o, d, shape, nu, nv, holes=()):
    """Black rubber round it, frost on it, darker towards the middle where the glass was warm."""
    xy = lambda g: (lambda u, v: tuple(g * c for c in shape(u, v)))
    def rim(u, v): x, y = shape(u, v); l = math.hypot(x, y) or 1; return x + x / l * .034, y + y / l * .030
    decal(p, cab, o, d, rim, 4, 2, Pl, '#15161a', lift=.013, edge=.013, dirt=0, vary=0)
    def tone(u, v):
        e = min(u, 1 - u, v * 1.4, (1 - v) * 1.0) * 2.4; return .50 + .55 * (1 - sm(0, .8, e)) + .10 * nz((u * 5, v * 4, 1), 1, 3)
    return decal(p, cab, o, d, shape, nu, nv, Gl, '#8fb0c4', lift=.022, edge=.019, dirt=0, vary=0, tone=tone)
trap = lambda wb, wt, h, sk0=0, sk1=0: (lambda u, v: ((u - .5) * (wb + (wt - wb) * v) + sk0 + (sk1 - sk0) * v, (v - .5) * h))
ws = pane((0, -2.4, 1.245), (0, 1, 0), trap(1.29, 1.02, .42), 6, 3)
pane((0, 3.4, 1.27), (0, -1, 0), trap(1.32, 1.08, .40), 5, 3)
for s in (-1, 1):                 # u runs to the right as seen from outside
    f = -1 if s > 0 else 1        # sign of 'towards the front' in that view
    pane((s * 2, .17, 1.245), (-s, 0, 0), trap(1.00, .70, .36, f * .02, f * -.14), 4, 2); pane((s * 2, 1.08, 1.245), (-s, 0, 0), trap(.62, .46, .36, f * .02, f * .06), 3, 2)
    # door lines, handle, side strip
    n = lambda y, z: (lambda h: Vector((h[0].x + s * .003, y, z)))(BVH.ray_cast(Vector((s * 2, y, z)), Vector((-s, 0, 0))))
    BVH = _k._bvh([body])
    for y in (-.50, .66): p.tube([n(y + dy, z) for dy, z in ((0, .84), (0, .60), (.02, .30))], .007, Pl, '#3a2a10', seg=3, caps=False, dirt=0, wear=0, ao=0)
    p.box((.030, .15, .030), Pl, '#17181b', at=n(.50, .78) + Vector((s * .012, 0, 0)), bevel=0, dirt=0)
    p.box((.030, 1.62, .060), Pl, '#26272a', at=(s * .876, 0, .50), bevel=0, dirt=.3)
    # wheel arch: a dark hollow and a black lip
    for y in (-1.20, 1.22):
        decal(p, body, (s * 2, y, .27), (-s, 0, 0), disc(.385, .385), 12, 1, Pl, '#0b0b0d', lift=.004, edge=.002, wrap=True, dirt=0, vary=0)
        p.tube([n(y + math.cos(t) * .40, .27 + math.sin(t) * .40) + Vector((s * .004, 0, 0)) for t in np.linspace(.05, math.pi - .05, 8)], .032, Pl, '#26272a', seg=3, caps=False, dirt=.2, wear=0)
# --- bumpers: scuffed grey, wrapped round the corners; the front one cracked on its left
def bumper(y, s, cut=None):
    P = [(-.86, 1.62), (-.855, 1.80), (-.78, 1.93), (-.62, 1.985), (0, 2.00), (.62, 1.985), (.78, 1.93), (.855, 1.80), (.86, 1.62)]; V, F = [], []
    if cut: P = P[cut:]
    pr = [(-.03, .27), (.03, .27), (.045, .31), (.045, .43), (.02, .475), (-.05, .475)]; n = len(P); k = len(pr)
    for i, (x, d) in enumerate(P):
        t = Vector((P[min(i + 1, n - 1)][0] - P[max(i - 1, 0)][0], P[min(i + 1, n - 1)][1] - P[max(i - 1, 0)][1])).normalized(); o = Vector((-t.y, t.x))
        for a_, z in pr: V.append(Vector((x + o.x * (a_ - .045), s * (d + o.y * (a_ - .045)), z)))
    for i in range(n - 1):
        for j in range(k): F.append((i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j))
    F += [tuple(range(k))[::-1], tuple((n - 1) * k + j for j in range(k))]
    F = F if s > 0 else [f[::-1] for f in F]
    return p.mesh(V, F, Pl, '#5a5d62', smooth=40, wear=.7, dirt=.5, vary=.12, top='#7b7f84')
bumper(0, 1); fb = bumper(0, -1, 2)
q = p.box((.055, .40, .20), Pl, '#3b3d41', at=(-.875, -1.76, .315), rot=(16, -10, 10), bevel=.014, wear=.7, dirt=.5)                                                    # the corner that came off
p.tube([(-.80, -1.915, .40), (-.83, -1.89, .34), (-.85, -1.90, .30)], .006, Pt, '#c33a22', seg=4, caps=False, dirt=0, wear=0)                                            # and the wire that holds it
# --- lamps
for s in (-1, 1):
    p.lathe([(.128, -.02), (.140, .02), (.126, .045), (.112, .032)], Pl, '#1c1d20', at=(s * .565, -1.925, .685), rot=(90, 0, s * 6), seg=12, smooth=40, dirt=0)
    p.lathe([(.114, .030), (.080, .060), (.001, .070)], Gl, '#cfe0e6', at=(s * .565, -1.925, .685), rot=(90, 0, s * 6), seg=12, smooth=80, dirt=0, wear=0, vary=0)
    p.box((.12, .02, .05), Pt, '#d9731f', at=(s * .60, -1.985, .50), rot=(0, 0, s * 10), bevel=0, dirt=0)
text(p, 'BRR 1', .34, Pl, '#22304e', at=(0, -2.0105, .36), depth=0, bold=.02, height=.075)
# --- windscreen: wipers frozen where they stopped, two tiny peepholes, and the scraper, abandoned
B = _k._bvh([ws, cab]); hit = lambda x, z, l: (lambda h: h[0] + (h[1] if h[1].y < 0 else -h[1]) * l)(B.ray_cast(Vector((x, -2, z)), Vector((0, 1, 0))))
for x, z, r_ in ((.285, 1.265, .068), (.43, 1.275, .060)): decal(p, ws, (x, -2, z), (0, 1, 0), disc(r_, r_ * .85, 10), 9, 1, Pl, '#0d1418', lift=.006, edge=.005, wrap=True, dirt=0, vary=0)
for x in (-.50, .10): p.tube([hit(x, 1.045, .02), hit(x + .20, 1.09, .024), hit(x + .42, 1.14, .02)], [.011, .008, .006], Pl, '#101114', seg=4, dirt=0, wear=0)
h0, h1 = hit(-.16, 1.20, .035), hit(-.36, 1.33, .03); p.tube([h0, h1], [.018, .015], Pl, '#d23b2a', seg=6, dirt=0, wear=0); dv = (h1 - h0).normalized(); p.box((.13, .014, .055), Pl, '#e6e2d4', at=h1 + dv * .03, rot=(-44, 57, 0), bevel=0, dirt=0)
# --- snow
hard = [o for o in p.parts]
p.snow_cap([cab], depth=.125, overhang=.34, angle=32, tris=200, smooth=1.6)
p.snow_cap([body], under=[cab], depth=.105, overhang=.25, angle=40, zmin=.80, tris=260, smooth=1.5)
p.snow_cap([o for o in p.parts if o.name.startswith('lathe') and o['mat'] == Pl], depth=.05, overhang=.3, angle=60, tris=60, res=1.4)
p.snow_cap([a['mir1'], a['mir2']], depth=.05, overhang=.2, tris=40)
p.snow_drift([body, fb], height=.21, reach=.26, tris=260)
census(p); p.finish(); V = _k._tris(p.parts)[0]; print(V.min(0), V.max(0), 'over z .3:', V[V[:, 2] > .3].min(0), V[V[:, 2] > .3].max(0))
