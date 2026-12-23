# The maple the street is named after. Old, broad, nearly bare; the last leaves burn in the low sun. 7 x 8.5 x 7, used four times.
from kit import *
exec(open(HERE + '/maple-court_2.py', encoding='utf8').read())
p = Prop('mc_maple_tree', kind='hero', seed=27); r = p.rnd
B, W = 'srf_bark', 'srf_wood'
bark, twig = '#7b6a5c', '#5e4a40'
# --- trunk: fluted, flared at the foot, a slow lean
def flute(v):
    a = math.atan2(v.y, v.x); k = 1 + (.10 * math.cos(a * 5 + v.z * .5) + .05 * math.cos(a * 3 - v.z)) * (1.25 - min(1, v.z / 3.2) * .6); return Vector((v.x * k, v.y * k, v.z))
trunk = p.tube([(0, 0, -.12), (.0, .0, .18), (.02, .01, .7), (.06, .02, 1.5), (.10, .0, 2.3), (.12, -.02, 3.0), (.10, -.02, 3.55)], [.60, .47, .37, .335, .325, .36, .30], B, bark, seg=13, smooth=50, top='#8a786a', bottom='#5a4a40', dirt=.3, vary=.12)
p.bend(trunk, flute)
SV, SF, SN = [], [], []
def snowline(pts, rr, thick, m=4):     # snow lying along the top of a limb
    b = len(SV); n = len(pts)
    for i, (q, w) in enumerate(zip(pts, rr)):
        t = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized(); s = t.cross(Vector((0, 0, 1))); fl = min(1, s.length * 1.35)
        s = s.normalized() if s.length > .01 else Vector((1, 0, 0)); u = s.cross(t).normalized(); h = thick * (.25 + .75 * fl) * (.75 + .5 * r.random()) * (.25 if i in (0, n - 1) else 1); w2 = w * .95 + .012 * fl
        for x, y in (((-w2, w * .30), (-w2 * .62, w * .72 + h * .85), (w2 * .62, w * .72 + h * .85), (w2, w * .30)) if m == 4 else ((-w2, w * .35), (0, w * .8 + h), (w2, w * .35))): SV.append(q + s * x + u * y); SN.append((s * x * .9 + u * (abs(y) + .02)).normalized())
    for i in range(n - 1):
        for k in range(m - 1): SF.append((b + i * m + k, b + i * m + k + 1, b + (i + 1) * m + k + 1, b + (i + 1) * m + k))
TV, TF, tips = [], [], []
def grow(o, d, L, w0, level):
    n = [6, 4, 3][level]; pts, d, o = [o.copy()], d.normalized(), o.copy(); up = [.13, .13, .14][level]
    for i in range(n - 1):
        d = (d + Vector((r.uniform(-.20, .20), r.uniform(-.20, .20), r.uniform(-.14, .12) + up * (.2 if i < 2 else 1)))).normalized(); o = o + d * (L / (n - 1)); pts.append(o.copy())
    rr = [w0 * (1 - (.86 if level < 2 else .75) * (i / (n - 1)) ** .9) for i in range(n)]
    p.tube(pts, rr, B, bark if level < 2 else twig, seg=[7, 4, 3][level], caps=False, smooth=70, dirt=0, wear=0, vary=.1, ao=.8)
    if level < 2: snowline(pts, rr, [.095, .070][level], [4, 3][level])
    if level < 2:
        k = [4, 3][level]
        for i in range(k):
            f = .34 + .62 * i / (k - 1) if level == 0 else .40 + .58 * i / (k - 1); j = min(n - 2, int(f * (n - 1))); q = pts[j].lerp(pts[j + 1], f * (n - 1) - j); t = (pts[j + 1] - pts[j]).normalized()
            a = r.uniform(0, 6.283); s = t.orthogonal().normalized(); s = (s * math.cos(a) + t.cross(s) * math.sin(a)); s.z = abs(s.z) * .6 - .05
            grow(q, t * .75 + s * r.uniform(.65, .95), L * r.uniform(.46, .60) * (1.1 - .3 * f), w0 * (1 - .60 * f) * .66, level + 1)
    else: tips.append((pts[-1], d)); tips.append((pts[1], (pts[2] - pts[0]).normalized()))
limbs = [(12, 2.95, .42, 3.6, .21), (84, 3.20, .62, 3.4, .19), (158, 3.05, .40, 3.6, .21), (232, 3.30, .70, 3.4, .19), (304, 3.10, .46, 3.6, .20), (50, 3.55, 2.0, 3.6, .18)]
for az, z, rise, L, w in limbs:
    a = math.radians(az); grow(Vector((.11 + math.cos(a) * .12, -.02 + math.sin(a) * .12, z)), Vector((math.cos(a), math.sin(a), rise)), L, w, 0)
# --- keep it inside its plot, and nothing low
for ob in p.parts[1:]:
    for v in ob.data.vertices: v.co.z = max(v.co.z, 3.24 + .1 * (v.co.z - 3.24)) if math.hypot(v.co.x, v.co.y) > .55 else v.co.z
for ob in p.parts[1:]:            # seven metres across
    for v in ob.data.vertices: v.co.x *= .90; v.co.y *= .90
for t_ in [t for t, _d in tips] + SV: t_.x *= .90; t_.y *= .90
# --- outer haze: forked slivers, two-sided
def sliver(o, d, L, w):
    s = d.cross(Vector((r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-1, 1)))).normalized(); b = len(TV); e = o + d * L + Vector((0, 0, L * .12)); m = o + d * L * .5
    TV.extend([o - s * w, m - s * w * .6 + Vector((0, 0, L * .03)), e, m + s * w * .9]); TF.append((b, b + 1, b + 2, b + 3))
for q, d in tips:
    for _ in range(3 if r.random() < .4 else 2): sliver(q - d * .05, (d + Vector((r.uniform(-.75, .75), r.uniform(-.75, .75), r.uniform(-.25, .7)))).normalized(), r.uniform(.45, .95), .015)
p.mesh(TV, TF, 'srfw_leaf', twig, smooth=80, dirt=0, wear=0, vary=.1, ao=0)       # leaf is the one two-sided material here
# --- the last leaves
V, F, T = [], [], []
for q, d in r.sample(tips, 46):
    c = q + d * r.uniform(-.1, .3) + Vector((r.uniform(-.2, .2), r.uniform(-.2, .2), r.uniform(-.25, .05))); s = r.uniform(.12, .19); M = Euler((r.uniform(-.9, .9), r.uniform(-.9, .9), r.uniform(0, 6.28))).to_matrix(); b = len(V)
    P = [(0, 1), (.30, .42), (.95, .46), (.60, -.02), (.66, -.46), (0, -.62), (-.66, -.46), (-.60, -.02), (-.95, .46), (-.30, .42)]
    V += [c + M @ Vector((x * s, -abs(x) * s * .35, y * s)) for x, y in P]; F += [(b, b + 9, b + 1), (b + 1, b + 3, b + 2), (b + 3, b + 5, b + 4), (b + 5, b + 7, b + 6), (b + 7, b + 9, b + 8), (b + 9, b + 7, b + 5, b + 3, b + 1)]
    g = r.choice([(2.4, .50, .10), (2.6, .80, .12), (2.0, .20, .08), (2.6, 1.2, .22)]); T += [g] * 10
p.mesh(V, F, 'srfw_leaf', '#d9d0c0', tint=T, smooth=60, dirt=0, wear=0, vary=0, ao=.2)
# --- tyre swing from the lowest limb, going nowhere
bv = _k._bvh([o for o in p.parts[1:] if o['mat'] == B and p.tri_count([o]) > 50])
best = None
for x in np.linspace(1.2, 2.2, 21):
    for y in np.linspace(-.9, .9, 25):
        h, _n, _i, _d = bv.ray_cast(Vector((x, y, 0)), Vector((0, 0, 1)))
        if h and h.z < 4.6 and (best is None or h.z < best.z): best = h
sx, sy, sz = best; p.tube([(sx, sy, sz + .06), (sx + .015, sy, 2.4), (sx, sy, 1.28)], .020, W, '#b39a6c', seg=5, caps=False, dirt=0, wear=0); p.tube([(sx - .07, sy, sz + .02), (sx, sy + .09, sz + .10), (sx + .07, sy, sz + .02)], .024, W, '#b39a6c', seg=4, caps=False, dirt=0, wear=0)
tyre = p.lathe([(.18, -.09), (.29, -.115), (.35, -.07), (.36, .07), (.29, .115), (.18, .09), (.17, 0), (.18, -.09)], W, '#1d1e21', at=(sx, sy, .95), rot=(90, 0, 24), seg=11, smooth=60, dirt=0, wear=0, vary=.05)
p.snow_cap(tyre, depth=.07, overhang=.2, angle=50, tris=50)
# --- birdhouse. Occupied.
hx, hy, hz = .10, -.44, 2.35
p.box((.24, .22, .28), W, '#b5482f', at=(hx, hy, hz), bevel=0, dirt=0, wear=0); p.mesh([(hx - .12, hy - .11, hz + .14), (hx + .12, hy - .11, hz + .14), (hx, hy - .11, hz + .27)], [(0, 1, 2)], W, '#b5482f', dirt=0, wear=0)
for s in (-1, 1): p.box((.21, .30, .025), W, '#e6dcc4', at=(hx + s * .085, hy - .01, hz + .215), rot=(0, s * 48, 0), bevel=0, dirt=0, wear=0)
p.cyl(.042, .012, W, '#17120f', at=(hx, hy - .113, hz + .04), rot=(90, 0, 0), seg=10, bevel=0, dirt=0); p.tube([(hx, hy - .10, hz - .06), (hx, hy - .19, hz - .06)], .010, W, '#8a6a44', seg=4, dirt=0, wear=0)
for s in (-1, 1): p.nails([(hx + s * .015, hy - .120, hz + .045)], r=.007, normal=(0, -1, 0), mat=W, color='#f4e6a0')
# --- snow
p.mesh(SV, SF, SNOW, SNOW_TOP, normals=SN, snow=True)
house = [o for o in p.parts if o['mat'] == W and o.name.startswith('box')]; p.snow_cap(house, depth=.055, overhang=.3, angle=65, tris=44)
p.snow_lumps([(.10, -.02, 3.62, .34, .30, .13), (.30, .10, 3.52, .22, .2, .10)], tris=60, floor=3.3, rough=.01)
p.snow_drift(trunk, height=.42, reach=.8, tris=95)
census(p); p.finish(budget=4000, off_centre=True, dirt_height=.5); V = _k._tris(p.parts)[0]; print(V.min(0), V.max(0))
