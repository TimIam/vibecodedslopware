# The escalation nobody admits to buying. 5.4 m of inflatable goose in a constable's woolly helmet, looking straight down the centre line.
# Backdrop: the sun is behind it, so the outline does the work. Off to its sides: generator (its right), parking meter and brick (its left).
from kit import *
exec(open(HERE + '/maple-court_2.py', encoding='utf8').read())
p = Prop('mc_goose_titan', kind='hero', seed=31)
N, G, K = 'srf_puffer', 'glow_ffd9a0', 'srfw_knit'
white, cool, orange, deep = '#f1eee6', '#b9c6d6', '#ee8a1f', '#c2600f'
def hard(ob, uv=.02):             # things that are not nylon: shrink their UVs until the cloth pattern is gone
    me = ob.data; l = me.uv_layers[0] if me.uv_layers else me.uv_layers.new(name='UVMap')
    q = np.zeros(len(me.loops) * 2, np.float32); l.data.foreach_get('uv', q); l.data.foreach_set('uv', q * uv); return ob
# --- body: a pear lying back on its tail, belly sagging in folds
def sag(v):
    a = math.atan2(v.x, -v.y); f = max(0, math.cos(a)); g = math.exp(-((v.z - .75) / .38) ** 2)
    k = 1 + .06 * g * f - .035 * math.exp(-((v.z - 1.15) / .07) ** 2) * (.4 + f) - .030 * math.exp(-((v.z - .62) / .06) ** 2) * (.4 + f)
    return Vector((v.x * k + .02 * math.sin(v.z * 5), v.y * k, v.z - .05 * g * f))
def lamp(v):
    g = math.exp(-((v.z - 1.1) / .9) ** 2) * (1 if v.y < .3 else .75); return np.array([1 + .12 * g, 1 - .02 * g, 1 - .22 * g])
body = skin(p, [(0, .10, .10), (0, .08, .20), (0, .02, .55), (0, -.02, 1.05), (0, .02, 1.60), (0, .06, 2.10), (0, -.04, 2.55), (.02, -.22, 2.90), (.05, -.38, 3.15)], [(.75, .70), (1.10, 1.05), (1.46, 1.42), (1.58, 1.55), (1.46, 1.46), (1.20, 1.22), (.92, .90), (.68, .64), (.56, .52)], N, white,
            lobes=12, sub=4, rings=14, pinch=.06, cross=(.36, .70), shape=sag, tone=lamp, seam=.62, dirt=.25, bottom=cool, ao=.7)
# --- neck: under-inflated, so it leans; two kinks
neck = skin(p, [(.03, -.32, 2.85), (.07, -.42, 3.15), (.15, -.46, 3.50), (.25, -.42, 3.85), (.31, -.40, 4.15), (.33, -.46, 4.42)], [(.60, .56), (.50, .47), (.405, .39), (.37, .37), (.385, .38), (.40, .38)], N, white, lobes=8, sub=3, rings=9, pinch=.07, cross=(.42, .70), tone=lamp, seam=.62, dirt=0, ao=.8)
H = Vector((.34, -.62, 4.58)); tilt = 7
head = puff(p, H, (.50, .47, .64), N, white, rot=(82, tilt, 4), rings=10, lobes=8, sub=4, pinch=.05, seam=.62, dirt=0, bottom='#cfd6de')
# --- beak: open a hand's width, mid-honk
bd = Vector((.05, -1, -.16)).normalized()
skin(p, [H + bd * .42 + Vector((0, 0, .06)), H + bd * .62 + Vector((0, 0, .07)), H + bd * .88 + Vector((0, 0, .02)), H + bd * 1.12 + Vector((0, 0, -.04)), H + bd * 1.24 + Vector((0, 0, -.09))], [(.32, .22), (.29, .19), (.24, .125), (.19, .085), (.04, .03)], N, orange, lobes=6, sub=3, rings=8, pinch=.05, seam=.6, dirt=0, bottom=deep)
bl = Vector((.05, -1, -.46)).normalized()
skin(p, [H + bl * .38 + Vector((0, 0, -.12)), H + bl * .62 + Vector((0, 0, -.13)), H + bl * .86 + Vector((0, 0, -.12)), H + bl * 1.02 + Vector((0, 0, -.10))], [(.25, .13), (.22, .09), (.17, .06), (.03, .02)], N, deep, lobes=4, sub=3, rings=7, pinch=.05, seam=.6, dirt=0)
skin(p, [H + Vector((.03, -.55, -.10)), H + Vector((.04, -.85, -.19)), H + Vector((.05, -1.02, -.27))], [(.15, .05), (.13, .04), (.03, .02)], N, '#c9414a', lobes=4, sub=2, rings=4, pinch=.03, dirt=0)   # tongue
for s in (-1, 1): p.blob(.030, N, '#7a3a08', at=H + bd * .80 + Vector((s * .10, -.02, .155)), scale=(.7, 1.5, .5), sub=1, amp=0, dirt=0, wear=0)
# --- the eye. The other one is only for show.
e = H + Vector((.27, -.39, .17)); p.blob(.25, N, '#fbf7ea', at=e, scale=(1, .85, 1.05), sub=2, amp=0, dirt=0, wear=0, vary=0, ao=.4)
p.lathe([(.245, -.02), (.280, .0), (.240, .040)], N, '#d9493a', at=e + Vector((.02, -.05, 0)), rot=(84, 0, 14), seg=18, smooth=80, dirt=0, wear=0)
p.blob(.070, N, '#0c0d10', at=e + Vector((-.02, -.195, -.01)), scale=(1, .5, 1), sub=2, amp=0, dirt=0, wear=0, vary=0, ao=0); p.blob(.018, N, '#ffffff', at=e + Vector((.005, -.232, .022)), sub=1, amp=0, dirt=0, wear=0, vary=0, ao=0)
e2 = H + Vector((-.29, -.32, .14)); p.blob(.125, N, '#fbf7ea', at=e2, scale=(1, .8, .9), sub=1, smooth=80, amp=0, dirt=0, wear=0, vary=0, ao=.4); p.blob(.050, N, '#0c0d10', at=e2 + Vector((.0, -.085, -.015)), scale=(1, .5, 1), sub=1, amp=0, smooth=80, dirt=0, wear=0, vary=0, ao=0)
puff(p, e2 + Vector((0, -.01, .075)), (.16, .13, .075), N, '#dcdcd6', rot=(-12, 14, 0), rings=7, lobes=4, sub=3, pinch=.04, dirt=0)
skin(p, [e + Vector((-.24, -.14, .16)), e + Vector((0, -.16, .27)), e + Vector((.24, -.04, .33))], [.035, .060, .02], N, '#2a2f38', lobes=4, sub=2, rings=6, pinch=.03, dirt=0)
skin(p, [e2 + Vector((.16, -.12, .10)), e2 + Vector((0, -.11, .20)), e2 + Vector((-.16, -.02, .18))], [.030, .050, .015], N, '#2a2f38', lobes=4, sub=2, rings=5, pinch=.03, dirt=0)
# --- helmet: knitted, tall, very official
M = Matrix.Translation(H + Vector((.02, .10, .37))) @ Euler((math.radians(-6), math.radians(tilt + 3), 0)).to_matrix().to_4x4()
def ribs(v): a = math.atan2(v.y, v.x); k = 1 + .025 * math.cos(a * 12); return Vector((v.x * k, v.y * k, v.z))
hel = p.lathe([(.44, .0), (.545, -.035), (.575, .02), (.50, .075), (.475, .11), (.485, .30), (.44, .44), (.33, .55), (.19, .60), (.001, .615)], K, '#27467c', seg=24, smooth=70, dirt=0, wear=0, bottom='#1b3158', top='#38619f'); p.bend(hel, ribs); hel.matrix_world = M; _k._bake(hel)
bandh = p.lathe([(.482, .10), (.505, .115), (.505, .165), (.482, .18)], K, '#e9ecf0', seg=24, smooth=60, dirt=0, wear=0); bandh.matrix_world = M; _k._bake(bandh)
knob = p.blob(.085, K, '#e9ecf0', at=(0, 0, .66), sub=1, smooth=80, amp=.12, freq=2, dirt=0, wear=0); knob.matrix_world = M; _k._bake(knob)
st = []
for i in range(16): a = math.pi * i / 8; rr = .135 if i % 2 == 0 else .085; st.append(Vector((math.sin(a) * rr, -.495 + .02 * (i % 2), .315 + math.cos(a) * rr)))
badge = p.mesh(st + [Vector((0, -.545, .315))], [((i + 1) % 16, 16, i) for i in range(16)], K, '#e2b13c', smooth=20, dirt=0, wear=0, ao=.3); badge.matrix_world = M; _k._bake(badge)
if badge.data.polygons[0].normal.y > 0: badge.data.flip_normals()
# --- whistle on a cord
bv = _k._bvh([body, neck]); cord = []
for t in np.linspace(0, 1, 13): a = math.radians(-140 + 280 * t); cord.append(Vector((.10 + math.sin(a) * .56, -.42 - math.cos(a) * .53, 3.02 - .34 * max(0, math.cos(a)) ** 2 + .16 * max(0, -math.cos(a)))))
p.tube(cord, .026, K, '#c23b2e', seg=5, caps=False, dirt=0, wear=0); w0 = Vector((.10, -1.02, 2.52)); p.tube([cord[6], w0 + Vector((0, 0, .12))], .024, K, '#c23b2e', seg=5, caps=False, dirt=0, wear=0)
hard(p.cyl(.13, .14, N, '#d9dee3', at=w0 + Vector((.05, -.03, 0)), rot=(0, 90, 0), seg=16, dirt=0, bottom='#8d97a2')); hard(p.box((.12, .22, .085), N, '#d9dee3', at=w0 + Vector((.05, -.14, .075)), bevel=.015, dirt=0))
# --- wings: half raised, elbows out. This is a threat.
for s in (-1, 1):
    k = 1.0 if s > 0 else .93
    skin(p, [(s * .95, .10, 2.28), (s * 1.42, .06, 2.62 * k), (s * 1.86, .10, 2.72 * k), (s * 2.16, .20, 2.42 * k), (s * 2.22, .30, 2.05)], [(.42, .20), (.46, .22), (.44, .20), (.30, .14), (.04, .03)], N, white, lobes=6, sub=3, rings=8, pinch=.08, side=(0, .15, 1), seam=.6, dirt=0, tone=lamp, ao=.8, bottom='#d5dce4')
    for i, (x, z, L) in enumerate(((2.08, 2.10, .72), (1.86, 1.98, .92), (1.62, 1.90, .98), (1.40, 1.86, .86))):      # feather fingers
        a = Vector((s * x, .22 + .03 * i, z * (1 if s > 0 else .97) + .12)); b = a + Vector((s * (.16 - .10 * i), .06, -L)); skin(p, [a, a.lerp(b, .5), a.lerp(b, .85), b], [(.17, .10), (.19, .115), (.13, .08), (.02, .02)], N, white, lobes=4, sub=2, rings=5, pinch=.05, seam=.6, dirt=0, tone=lamp, bottom=cool)
# --- tail, three stubborn cushions
for x, z, a in ((-.32, 1.75, -16), (.32, 1.75, 16), (0, 1.95, 0)): puff(p, (x, 1.52, z), (.30, .17, .62), N, white, rot=(-52, 0, -a), rings=6, lobes=4, sub=2, pinch=.05, seam=.6, dirt=0, bottom=cool)
# --- feet: flat orange paddles with three toes
for s in (-1, 1):
    o = Vector((s * .66, -1.12, .14))
    skin(p, [o + Vector((0, .30, .10)), o + Vector((0, 0, .06)), o + Vector((s * .05, -.35, .0))], [(.20, .16), (.30, .17), (.26, .12)], N, orange, lobes=4, sub=3, rings=5, pinch=.05, dirt=0, bottom=deep)
    for t in (-1, 0, 1): skin(p, [o + Vector((t * .16, -.15, .03)), o + Vector((t * .30 + s * .05, -.48, .0)), o + Vector((t * .38 + s * .07, -.72 + .08 * abs(t), -.02)), o + Vector((t * .40 + s * .07, -.80 + .08 * abs(t), -.02))], [(.14, .13), (.16, .13), (.12, .10), (.02, .02)], N, orange, lobes=4, sub=2, rings=5, pinch=.05, dirt=0, top='#f7a13a', bottom=deep)
# --- light leaking where the seams are tired: little warm windows of thin nylon
V, F = [], []; me = body.data
at = lambda i, j: me.vertices[i * 48 + j % 48]
for lobe, r0, r1, w in ((9, 3, 9, .50), (8, 2, 8, .42), (10, 4, 9, .42), (7, 3, 7, .36), (11, 3, 6, .36)):     # slits along the body's own seams, pointed at both ends
    b0 = len(V); j = lobe * 4; n = r1 - r0
    for i in range(n + 1):
        k = w * math.sin(math.pi * i / n) ** .7 + .01; c = at(r0 + i, j)
        for o in (at(r0 + i, j - 1), c, at(r0 + i, j + 1)): V.append(c.co.lerp(o.co, k) + c.normal * .022)
    F += [(b0 + i * 3 + q, b0 + i * 3 + q + 1, b0 + i * 3 + q + 4, b0 + i * 3 + q + 3) for i in range(n) for q in range(2)]
p.mesh(V, F, G, '#ffd9a0', smooth=80)
# --- lashed down: pegs, a brick, and somebody's parking meter
def rope(a, b, sagz=.10): a, b = Vector(a), Vector(b); hard(p.tube([a, a.lerp(b, .35) - Vector((0, 0, sagz * .9)), a.lerp(b, .7) - Vector((0, 0, sagz)), b], .024, N, '#c9a765', seg=5, caps=False, dirt=0, wear=0))
def peg(x, y): hard(p.tube([(x * 1.03, y * 1.03, .22), (x * .97, y * .97, -.12)], [.05, .035], N, '#8a5a34', seg=6, dirt=.2))
for x, y, q in ((-1.55, -1.45, (-1.18, -.92, 1.35)), (1.35, 1.75, (1.05, 1.05, 1.5)), (-1.40, 1.80, (-1.05, 1.05, 1.5))): peg(x, y); rope(q, (x, y, .14))
mx, my = 2.02, -1.10
hard(p.tube([(mx, my, -.1), (mx + .02, my, .7), (mx + .06, my, 1.22)], .045, N, '#7d858e', seg=8, dirt=.3)); hard(p.lathe([(.07, 0), (.13, .05), (.15, .16), (.15, .28), (.12, .37), (.04, .42), (.001, .425)], N, '#4a5a70', at=(mx + .07, my, 1.20), rot=(0, 4, 0), seg=12, smooth=60, dirt=0)); hard(p.box((.15, .02, .11), N, '#e8e2cc', at=(mx + .08, my - .145, 1.44), rot=(8, 4, 0), bevel=0, dirt=0)); hard(p.box((.12, .015, .04), N, '#c9302a', at=(mx + .08, my - .158, 1.42), rot=(8, 4, 0), bevel=0, dirt=0))
rope((1.32, -.72, 1.45), (mx + .03, my, .95), .16); rope((.62, -.72, 2.62), (mx + .05, my + .02, 1.12), .22)
hard(p.box((.40, .20, .13), N, '#a4482f', at=(1.32, -1.62, .10), rot=(0, 6, 24), bevel=.015, dirt=.2)); rope((1.02, -1.10, 1.10), (1.32, -1.60, .17), .08)
# --- generator and its hose
gx, gy = -1.98, -.55
hard(p.box((.62, .46, .40), N, '#c5382c', at=(gx, gy, .36), bevel=.03, dirt=.4)); hard(p.box((.40, .02, .22), N, '#24272c', at=(gx - .04, gy - .24, .38), bevel=0, dirt=0)); hard(p.cyl(.10, .10, N, '#dfe3e6', at=(gx - .22, gy, .60), seg=10, dirt=0)); hard(p.cyl(.055, .20, N, '#4a4e55', at=(gx + .20, gy + .12, .62), seg=8, dirt=0))
for s in (-1, 1): hard(p.tube([(gx - .34, gy + s * .25, .05), (gx - .34, gy + s * .25, .74), (gx + .34, gy + s * .25, .74), (gx + .34, gy + s * .25, .05)], .024, N, '#3a3e45', seg=5, dirt=0))
hose = [Vector(q) for q in spline([(gx + .28, gy - .05, .34), (gx + .50, gy - .22, .16), (gx + .62, gy - .05, .14), (gx + .66, gy + .22, .34), (-1.18, .02, .62)], 11)]; p.tube(hose, [.105 if i % 2 else .085 for i in range(11)], N, '#e7a63a', seg=6, caps=False, smooth=80, dirt=.2, wear=0)
# --- snow on its back, its head, its tail and its grudges
p.snow_cap([hel, knob], depth=.10, overhang=.2, angle=42, tris=130); parts = [o for o in p.parts if o['mat'] == N]
p.snow_cap([o for o in parts if o.name.startswith('mesh')], under=[hel], depth=.13, overhang=.25, angle=44, zmin=2.15, tris=350)
p.snow_cap([o for o in parts if o.name.split('.')[0] in ('box', 'lathe')][-6:], depth=.07, overhang=.25, tris=50)
p.snow_drift([body], height=.30, reach=.55, tris=130)
for o in p.snow: p.decimate(o, o['want'])      # before the resize: decimate looks its smooth normals up by position
for o in p.parts:
    for v in o.data.vertices: v.co *= .94
census(p); p.finish(budget=8000, off_centre=True); V = _k._tris(p.parts)[0]; print(V.min(0), V.max(0))
