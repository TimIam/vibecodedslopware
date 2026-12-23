# The Frost family's answer to the bear: a sitting walrus who has seen your bear and is not impressed. Body radius .98 to 1.65 m, head .70 to 2.55.
from kit import *
exec(open(HERE + '/maple-court_2.py', encoding='utf8').read())
p = Prop('mc_inflatable_walrus', kind='hero', seed=21)
N, blue, deep, pale, cream = 'srf_puffer', '#7796b4', '#4a6684', '#9fb9cc', '#efe3c8'
K, K2 = 'team_knit', 'team2_knit'

# --- body: one fat pear of twelve panels, pushed in where the arms rest and where the feet stick out
def tuck(v):
    a = math.atan2(v.x, -v.y); r = math.hypot(v.x, v.y); f = math.exp(-(a / 1.0) ** 4)
    k = 1 - .15 * f * math.exp(-((v.z - .98) / .21) ** 2) - .16 * f * math.exp(-((v.z - .10) / .20) ** 2)
    k *= 1 - .05 * math.exp(-((v.z - 1.24) / .05) ** 2) * (1 - f)                     # a fold of nylon under the shoulders
    k -= .012 * math.sin(a * 9 + v.z * 14) * math.exp(-((v.z - .2) / .2) ** 2)        # sag wrinkles near the ground
    return Vector((v.x * k, v.y * k, v.z))
def lit(v):                       # the lamp inside: brightest low in the belly, cool
    g = math.exp(-((v.z - .52) / .34) ** 2) * (1 - .35 * abs(math.sin(math.atan2(v.x, v.y) * 6)))
    b = 1.0 if v.z < 1.25 and v.y < 0 and abs(v.x) < -v.y * 1.76 else 0.0                # the four front panels are pale nylon
    return np.array([1 + 1.5 * b + .9 * g, 1 + .95 * b + 1.3 * g, 1 + .55 * b + 1.5 * g])
body = skin(p, [(0, 0, z) for z in (.0, .03, .16, .40, .70, 1.0, 1.24, 1.43, 1.57, 1.68)], [.60, .80, .915, .955, .955, .94, .905, .815, .69, .50], N, blue,
            lobes=12, sub=4, rings=23, pinch=.055, cross=(.30, .78), shape=tuck, tone=lit, bottom=deep, dirt=.35, ao=.8)

# --- head
head = skin(p, [(0, .02 + .01 * i, z) for i, z in enumerate((1.50, 1.54, 1.66, 1.82, 2.00, 2.16, 2.28, 2.33))], [.36, .50, .62, .645, .575, .45, .28, .02], N, blue, lobes=10, sub=4, rings=15, pinch=.05,
            cross=(.62,), top='#8fa8bd', bottom=deep, dirt=0, ao=.8)
for s in (-1, 1):
    # whisker pads, tusks, bristles
    puff(p, (s * .185, -.475, 1.775), (.215, .20, .175), N, '#b4cadb', rot=(0, 0, s * 12), rings=9, lobes=6, sub=4, pinch=.05, dirt=0, bottom='#7f9bb3')
    skin(p, [(s * .17, -.56, 1.70), (s * .185, -.68, 1.60), (s * .205, -.80, 1.47), (s * .215, -.875, 1.33), (s * .215, -.885, 1.27)], [.085, .092, .080, .052, .004], N, cream, lobes=4, sub=4, rings=10, pinch=.07, dirt=0, top='#fbf4e2', bottom='#d9c39a')
    for i in range(6):
        a = [-62, -34, -8, 20, 46, 74][i]; L = [.20, .25, .28, .28, .25, .20][i]; o = Vector((s * (.20 + .075 * math.sin(math.radians(a + 20))), -.615 - .025 * math.cos(math.radians(a)), 1.735 + (.05 if i % 2 else -.015)))
        d = Vector((s * math.sin(math.radians(a + 22)) * 1.0, -.30 + .22 * abs(math.sin(math.radians(a))), -math.cos(math.radians(a)) * .75)).normalized()
        q = o + d * L; q2 = o + d * L * .55 + Vector((0, -.018, .02))
        for w in (q, q2):
            lim = .675 if w.z > 1.63 else .95; r = math.hypot(w.x, w.y)
            if r > lim: w.x *= lim / r; w.y *= lim / r
        p.tube([o, q2, q], [.034, .043, .008], N, '#fbf3df', seg=5, dirt=0, wear=0, caps=False, bottom='#e2d2ac', ao=.45, smooth=80)
    # eyes: big, half shut, looking down at you
    e = Vector((s * .205, -.505, 1.975)); p.blob(.088, N, '#f3f4ee', at=e, scale=(1, .62, 1), sub=2, amp=0, dirt=0, wear=0, vary=0)
    p.blob(.046, N, '#15181f', at=e + Vector((-s * .012, -.046, -.022)), scale=(1, .5, 1), sub=1, amp=0, dirt=0, wear=0, vary=0)
    p.blob(.011, N, '#ffffff', at=e + Vector((-s * .012 + .016, -.070, -.006)), sub=1, amp=0, dirt=0, wear=0, vary=0, ao=0)
    puff(p, e + Vector((0, .016, .052)), (.118, .085, .054), N, '#6f889f', rot=(-14, s * -7, 0), rings=7, lobes=4, sub=3, pinch=.03, dirt=0, bottom='#2c4560')
    puff(p, e + Vector((s * .012, -.008, -.080)), (.095, .055, .026), N, deep, rings=5, lobes=4, sub=3, pinch=.03, dirt=0)
    # one eyebrow is raised. That is the whole review.
    skin(p, [e + Vector((-s * .12, .005, .112)), e + Vector((0, .010 + (.03 if s > 0 else 0), .125 + (.055 if s > 0 else 0))), e + Vector((s * .13, .085, .120 + (.030 if s > 0 else -.012)))], [.026, .044, .014], N, '#2a3b50', lobes=4, sub=3, rings=7, pinch=.05, dirt=0)
puff(p, (0, -.625, 1.905), (.098, .062, .058), N, '#2a2f3b', rings=7, lobes=4, sub=4, pinch=.04, dirt=0, top='#4a5262')      # nose
puff(p, (0, -.50, 1.615), (.135, .10, .06), N, '#7c4a52', rings=7, lobes=4, sub=4, dirt=0)                                     # lip, pressed

# --- folded flippers: right one over left, elbows out
def arm(s, y0, c, top, tilt):
    path = [(s * .80, .02, 1.32), (s * .90, -.22, 1.10), (s * .74, -.54, .93), (s * .36, -y0, .95), (-s * .06, -y0 - .005, 1.02), (-s * .44, -y0 + .055, 1.10 + tilt), (-s * .64, -y0 + .20, 1.16 + tilt)]
    return skin(p, path, [(.10, .07), (.155, .095), (.145, .095), (.115, .085), (.115, .080), (.165, .060), (.07, .020)], N, c, lobes=6, sub=4, rings=15, pinch=.06, side=(0, 0, 1), dirt=0, top=top, bottom='#455f7a', ao=.9)
arms = [arm(-1, .80, '#54738f', '#6c8ba6', -.02), arm(1, .905, '#7f9db6', '#a3bccf', .02)]
for i in range(3):                # stitched fingers on the flipper that is on top
    p.tube([(-.40, -.905 + .01 * i, 1.03 + .075 * i), (-.47, -.880 + .01 * i, 1.045 + .078 * i), (-.55, -.83 + .01 * i, 1.065 + .08 * i)], .007, N, '#1f3348', seg=4, dirt=0, wear=0)
# --- hind flippers, soles to the enemy
for s in (-1, 1):
    skin(p, [(s * .30, -.58, .10), (s * .36, -.74, .16), (s * .43, -.80, .27), (s * .50, -.78, .36), (s * .53, -.75, .40)], [(.10, .08), (.165, .085), (.20, .070), (.165, .045), (.03, .01)], N, '#6d879e', lobes=6, sub=4, rings=10, pinch=.07, side=(s * .75, .1, -.4), dirt=.3, top='#8aa3b9', bottom=deep)
# --- the repair: a kitchen-curtain patch, big honest stitches, and tape
q0 = Vector((.62, -.70, 0)); d = Vector((-.74, .62, 0))
pat = decal(p, body, Vector((1.55, .35, .78)), (-1, -.20, 0), lambda u, v: ((u - .5) * .36 + .02 * v, (v - .5) * .32 - .03 * u), 6, 6, N, '#d9803f', lift=.014, edge=.006, dirt=.2, tone=lambda u, v: .62 if (int(u * 5.99) + int(v * 5.99)) % 2 else 1.12)
bv = _k._bvh([body])
for i in range(16):
    e, t = divmod(i, 4); t = (t + .5) / 4; u, v = [(t, 0), (1, t), (1 - t, 1), (0, 1 - t)][e]; ou = [(0, -1), (1, 0), (0, 1), (-1, 0)][e]; dd = Vector((-1, -.20, 0)).normalized(); r = dd.cross(Vector((0, 0, 1)))
    pp = []
    for k in (-.028, 0, .028):
        x, y = (u - .5) * .36 + .02 * v + ou[0] * k, (v - .5) * .32 - .03 * u + ou[1] * k; h, n, _a, _b = bv.ray_cast(Vector((1.55, .35, .78)) + r * x + Vector((0, 0, y)), dd); pp.append(h + (n if n.dot(dd) < 0 else -n) * (.016 if k == 0 else .006))
    p.tube(pp, .0065, N, '#f2ead6', seg=4, caps=False, dirt=0, wear=0)

# --- scarf: two fat wraps and a tail down the front
scarf = []
for z, r, ph, w in ((1.555, .67, .3, .092), (1.655, .60, 1.6, .082)):
    pts = [Vector((math.cos(t) * r * 1.02, math.sin(t) * r * .98 + .01, z + .030 * math.sin(t * 2 + ph) + (.03 if math.sin(t) > 0 else -.015))) for t in np.linspace(0, 2 * math.pi, 21)[:-1]]
    pts.append(pts[0]); scarf.append(p.tube(pts, [w * (1 + .10 * math.sin(i * 1.9)) for i in range(21)], K2, '#ffffff', seg=7, caps=False, smooth=80, dirt=0, wear=0, top='#ffffff', bottom='#b9c2cc'))
def tail(x, zt, L, w, lean):
    V, F = [], []; n = 8
    for i in range(n + 1):
        t = i / n; z = zt - L * t; X = x + lean * t; h, m, _a, _b = bv.ray_cast(Vector((X, -2, z)), Vector((0, 1, 0))); y = h.y - .055 - .02 * math.sin(math.pi * t) if h else -.8
        ww = w * (.8 + .2 * min(1, t * 3)); lay = .065
        V += [Vector((X - ww, y + .02, z)), Vector((X + ww, y + .02, z)), Vector((X + ww, y - lay, z)), Vector((X - ww, y - lay, z))]
    for i in range(n):
        for k in range(4): a, b = i * 4 + k, i * 4 + (k + 1) % 4; F.append((a, a + 4, b + 4, b))
    F += [(0, 1, 2, 3), tuple(n * 4 + k for k in (3, 2, 1, 0))]
    o = p.mesh(V, F, K2, '#ffffff', dirt=0, wear=0, smooth=50, ao=.45); p.bevel(o, .016); scarf.append(o)
    for k in range(5): xx = x + lean + (k - 2) * w * .42; p.tube([(xx, V[n * 4 + 2].y + .03, zt - L + .01), (xx + .01, V[n * 4 + 2].y + .02, zt - L - .075)], [.015, .010], K2, '#e8edf2', seg=4, dirt=0, wear=0)
tail(.47, 1.50, .30, .085, .05)
# --- bobble hat, one size too small
def ribs(v):
    a = math.atan2(v.y - .05, v.x); k = 1 + .030 * math.cos(a * 16); return Vector((v.x * k, (v.y - .05) * k + .05, v.z))
brim = p.lathe([(.40, .0), (.475, .012), (.50, .065), (.485, .125), (.36, .150)], K, '#ffffff', at=(0, .05, 2.085), rot=(6, 0, 0), seg=28, smooth=80, dirt=0, wear=0, bottom='#aab2bd'); p.bend(brim, ribs)
dome = p.lathe([(.462, -.03), (.452, .06), (.37, .145), (.24, .205), (.10, .225), (.001, .228)], K, '#e9edf2', at=(0, .06, 2.19), rot=(6, 0, 0), seg=28, smooth=80, dirt=0, wear=0); p.bend(dome, ribs)
bob = p.blob(.105, K2, '#ffffff', at=(.02, .045, 2.435), sub=2, amp=.16, freq=2.6, dirt=0, wear=0)
# --- lashings: short ropes, wooden pegs
for a in (38, 142, 215, 325):
    c, s = math.cos(math.radians(a)), math.sin(math.radians(a)); q = Vector((c * .955, s * .955, .42)); g = Vector((c * 1.19, s * 1.19, .09))
    if s < 0: q = Vector((c * .945, s * .945, .42))
    p.tube([q - Vector((c, s, 0)) * .02, q.lerp(g, .5) - Vector((0, 0, .03)), g], .011, N, '#d8c79c', seg=5, dirt=.2, wear=0, caps=False)
    p.box((.05, .015, .05), N, '#d8c79c', at=q, rot=(0, 0, a + 90), bevel=.006, dirt=0)
    p.tube([g + Vector((c * .035, s * .035, .06)), g - Vector((c * .06, s * .06, .16))], [.022, .014], N, '#8a5a34', seg=6, dirt=.2)

soft = [o for o in p.parts if o['mat'] == N and max(v.co.z for v in o.data.vertices) > .45]
squeeze(scarf + [o for o in soft if max(math.hypot(v.co.x, v.co.y) for v in o.data.vertices) < 1.12], .97, z1=1.62)
p.snow_cap([bob, dome], depth=.055, overhang=.15, angle=33, patchy=.05, zmin=2.28, tris=240, res=1.3)
p.snow_cap(arms, under=[body, head, brim, *scarf], depth=.055, overhang=.2, angle=50, zmin=.95, tris=420, res=1.3)      # in the crook of the folded arms; the quilting sheds the rest
p.snow_drift(body, height=.17, reach=.24, tris=300)
n = p.finish(); reach(p, [(.98, .3, 1.65), (.70, 1.65, 2.6), (1.28, -.2, .3)], 'walrus')
