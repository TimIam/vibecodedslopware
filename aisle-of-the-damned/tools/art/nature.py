"""The outdoors: trees, ground cover, rocks and ice, the gathering nodes and the Two Rocks.

  "C:\\Program Files\\Blender Foundation\\Blender 5.1\\blender.exe" --background --factory-startup --python aisle-of-the-damned/tools/art/nature.py
  options after `--`:  --only name,name   rebuild just these and keep the rest (parts are cached in the temp folder)

Writes assets/blockout/env_nature.glb (one object per prop, instanced by js/scenery-scatter.js, which lets it replace
the same names in env_props.glb) and node_herb, node_ore, rock_a, rock_b as single models. Kit: natkit.py.
Leaf cards take their picture from the sheet js/scenery-foliage.js paints; nothing here is a texture file.
"""
import bpy, math, os, pickle, sys, tempfile
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import importlib, natkit
importlib.reload(natkit)
from natkit import *

OUT = os.path.join(os.path.dirname(os.path.dirname(HERE)), 'assets', 'blockout')
ARGV = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
ONLY = set(ARGV[ARGV.index('--only') + 1].split(',')) if '--only' in ARGV else None
ATLAS, SINGLE = {}, {}


def prop(name):
    return lambda fn: ATLAS.__setitem__(name, fn) or fn


def model(name):
    return lambda fn: SINGLE.__setitem__(name, fn) or fn


SNOW = ('#7f9cc2', '#dfe8f3')             # snow in shade and in light: never paper white, the sun does that


# ---------------------------------------------------------------- trunks
def bark(m, base, h, moss='#6f8a3c', mossy=0.0, foot='#3a2c22', lit=1.22):
    """Dark and damp at the foot, warm where the light lands, a cool side, moss on one side low down."""
    def paint(p, n, t, c):
        k = 0.62 + 0.4 * smooth(0.0, 0.42 * h, p.z) + 0.14 * n.z
        k *= 0.94 + 0.16 * n3((p.x * 3, p.y * 3, p.z * 0.8), 1.4, m.seed)
        q = mix(c, foot, 0.55 * (1 - smooth(0.0, 0.2 * h, p.z)))
        q = mix(q, mul(c, (lit, lit * 0.96, lit * 0.86)), 0.5 * max(0.0, n.z * 0.7 + 0.3))
        if mossy:
            s = (0.5 + 0.5 * (n.x * 0.8 + n.y * 0.6)) * (1 - smooth(0.12 * h, 0.55 * h, p.z)) + 0.7 * max(0.0, n.z) + 0.35 * n3(p, 2.6, m.seed + 4)
            q = mix(q, moss, mossy * smooth(0.45, 0.75, s))
        return mul(q, k)
    return paint


def trunk(m, h, r, color, lean=(0.0, 0.0), n=6, seg=8, wander=0.07, roots=5, root_len=0.9, mossy=0.0, taper=0.6, lobe=0.42, paint=None, mat='srf_bark'):
    """A trunk with a fluted foot and roots that run into the ground. Returns its points."""
    p, d, pts = Vector((0, 0, -0.12)), Vector((lean[0], lean[1], 1)).normalized(), [Vector((0, 0, -0.12))]
    for i in range(n):
        d = (d + Vector((m.rnd.uniform(-1, 1), m.rnd.uniform(-1, 1), 0.4)) * wander + UP * 0.04).normalized()
        p = p + d * ((h + 0.12) / n); pts.append(p.copy())
    pt = paint or bark(m, color, h, mossy=mossy)
    m.tube(pts, lambda t: r * (taper + (1 - taper) * (1 - t)) * (1 + 0.85 * max(0.0, 1 - t * 5.5) ** 1.5), color, seg=seg, lobes=roots, lobe=lobe, paint=pt, solid=True, mat=mat)
    a0 = m.rnd.random() * TAU
    for k in range(roots):
        a = a0 + TAU * k / roots + m.rnd.uniform(-0.25, 0.25); L = r * m.rnd.uniform(1.5, 2.5) * root_len; dx, dy = math.cos(a), math.sin(a); s = m.rnd.uniform(-0.5, 0.5)
        m.tube([(dx * r * 0.6, dy * r * 0.6, r * 1.25), (dx * (r + L * 0.3), dy * (r + L * 0.3), r * 0.4), (dx * (r + L * 0.7) - dy * s * L * 0.3, dy * (r + L * 0.7) + dx * s * L * 0.3, r * 0.04), (dx * (r + L) - dy * s * L * 0.6, dy * (r + L) + dx * s * L * 0.6, -r * 0.3)],
               (r * 0.55, r * 0.22), color, seg=5, cap=False, paint=pt, mat=mat)
    return pts, pt


def limb(m, pts, t, a, elev, length, r, color, paint, n=4, seg=5, up=0.3, wander=0.16, forks=0, droop=0.0, mat='srf_bark'):
    """A limb out of a trunk at t (0..1 of its points). Returns [tip, ...] (the forks' tips too)."""
    f = t * (len(pts) - 1); i = min(len(pts) - 2, int(f)); p = pts[i].lerp(pts[i + 1], f - i)
    e = math.radians(elev); d = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)))
    way = m.path(p, d, length, n=n, up=up, wander=wander, droop=droop)
    m.tube(way, (r, r * 0.38), color, seg=seg, paint=paint, mat=mat)
    tips = [way[-1]]
    for k in range(forks):
        q = way[max(1, len(way) - 2 - k)]; b = a + (1 if k % 2 else -1) * m.rnd.uniform(0.6, 1.1)
        w2 = m.path(q, (math.cos(b) * 0.8, math.sin(b) * 0.8, 0.55), length * m.rnd.uniform(0.45, 0.62), n=3, up=up, wander=wander, droop=droop)
        m.tube(w2, (r * 0.5, r * 0.18), color, seg=4, paint=paint); tips.append(w2[-1])
    return tips


# ---------------------------------------------------------------- broadleaf trees
# One species, one leaf: a crown uses one cell of the sheet and one family of colour. The habit of each is set down by
# hand (where the limbs go, which clump sits on which limb), after photographs of the real thing; only the detail is random.
def bough(m, p, q, r, color, paint, bow=(0, 0, 0), tip=0.36, n=4, seg=5, wob=0.07, mat='srf_bark'):
    """A limb from p to q, bent through bow at its middle, with a crook or two. Returns its points."""
    p, q = Vector(p), Vector(q); mid = (p + q) / 2 + Vector(bow) * 2; L = (q - p).length; way = []
    for i in range(n + 1):
        t = i / n; w = p * (1 - t) ** 2 + mid * (2 * t * (1 - t)) + q * t * t
        if 0 < i < n:
            w = w + Vector((m.rnd.uniform(-1, 1), m.rnd.uniform(-1, 1), m.rnd.uniform(-0.7, 0.7))) * wob * L
        way.append(w)
    m.tube(way, (r, r * tip), color, seg=seg, paint=paint, mat=mat, cap=False)
    return way


def along(pts, t):
    f = max(0.0, min(0.9999, t)) * (len(pts) - 1); i = int(f)
    return pts[i].lerp(pts[i + 1], f - i)


@prop('tree_oak')
def _(m):
    # a field oak: a stout trunk, limbs from head height that run out level and crook upward, a crown wider than it is
    # tall, made of separate billows with sky and wood showing between them
    c = '#75593f'; pts, pt = trunk(m, 2.7, 0.36, c, lean=(0.05, 0.03), wander=0.09, mossy=0.5, taper=0.62, n=5, root_len=0.8)
    clumps = [((2.05, 0.5, 3.15), (1.0, 0.95, 0.68)), ((0.85, 1.95, 3.35), (0.98, 0.92, 0.66)), ((-1.35, 1.55, 3.1), (1.0, 0.95, 0.68)), ((-2.05, -0.45, 3.5), (0.95, 0.95, 0.68)), ((-0.75, -1.95, 3.15), (1.02, 0.92, 0.66)), ((1.35, -1.5, 3.45), (0.98, 0.95, 0.68)),
              ((0.95, 0.35, 4.55), (1.1, 1.05, 0.78)), ((-0.7, 0.75, 4.6), (1.05, 1.0, 0.76)), ((-0.25, -0.85, 4.65), (1.08, 1.0, 0.78)), ((0.05, 0.05, 5.2), (0.95, 0.9, 0.66))]
    for k, t in enumerate((0.62, 0.78, 0.66, 0.86, 0.6, 0.8)):
        e = Vector(clumps[k][0]); s = along(pts, t); w = bough(m, s, e - UP * 0.25, 0.155, c, pt, bow=(0, 0, -0.16), wob=0.06)
        bough(m, w[2], e.lerp(Vector(clumps[6 + k % 3][0]), 0.55), 0.075, c, pt, n=2, seg=4)
    for k in (6, 7, 8):
        bough(m, along(pts, 0.97), Vector(clumps[k][0]) - UP * 0.2, 0.15, c, pt, n=3, wob=0.05)
    m.crown(clumps, 'oak', '#23471f', '#4d8234', '#a4c257', size=1.0, density=1.08, core=0.58, below=-0.8, stray=0.12, tilt=0.55, heart=0.85)


@prop('tree_oak_b')
def _(m):
    # the veteran: a squat bole, great arms that leave it low and level, the crown broken into islands, and a dead antler
    # or two at the top where it has begun to go back
    c = '#69503b'; pts, pt = trunk(m, 3.0, 0.56, c, lean=(-0.07, 0.04), wander=0.09, roots=6, seg=9, mossy=0.8, lobe=0.5, n=4, taper=0.6)
    clumps = [((3.0, 0.7, 3.9), (1.2, 1.15, 0.78)), ((0.9, 2.75, 4.1), (1.2, 1.15, 0.78)), ((-2.35, 1.9, 3.8), (1.2, 1.15, 0.78)), ((-2.95, -1.05, 4.2), (1.2, 1.1, 0.8)), ((-0.5, -2.85, 3.85), (1.25, 1.15, 0.78)), ((2.1, -2.05, 4.15), (1.2, 1.15, 0.8)),
              ((1.5, 0.75, 5.5), (1.35, 1.3, 0.92)), ((-1.05, 1.2, 5.6), (1.35, 1.3, 0.92)), ((-0.25, -1.3, 5.55), (1.4, 1.3, 0.95)), ((0.1, 0.1, 6.45), (1.2, 1.15, 0.8))]
    for k, t in enumerate((0.55, 0.72, 0.6, 0.78, 0.52, 0.7)):
        e = Vector(clumps[k][0]); s = along(pts, t); w = bough(m, s, e - UP * 0.3, 0.25, c, pt, bow=(0, 0, -0.26), wob=0.06)
        bough(m, w[3], e.lerp(Vector(clumps[6 + k % 3][0]), 0.6), 0.1, c, pt, n=2, seg=4)
    for k in (6, 7, 8):
        bough(m, along(pts, 0.95), Vector(clumps[k][0]) - UP * 0.25, 0.23, c, pt, n=3, wob=0.05)
    for a, L in ((0.5, 1.0), (2.7, 0.8)):                                        # the stag's head
        o = Vector((math.cos(a), math.sin(a), 0)); b = Vector((0.1, 0.1, 6.55)) + o * 0.3
        w = bough(m, b, b + o * 0.55 * L + UP * 1.1 * L, 0.06, '#a89a86', None, bow=(0.05, 0.05, 0), n=3, seg=4, tip=0.25); bough(m, w[1], w[1] + o * 0.5 * L + UP * 0.35 * L, 0.035, '#a89a86', None, n=2, seg=3, tip=0.3)
    m.crown(clumps, 'oak', '#1d3f22', '#3f7533', '#8fb250', size=1.22, density=1.2, core=0.52, below=-0.8, stray=0.12, tilt=0.55, heart=0.85, sub=1)


@prop('tree_birch')
def _(m):
    # a silver birch: one slim white stem with black lozenges and a rough dark foot, steep limbs, a tall narrow crown you
    # can see through, and the ends of it hanging in tassels
    marks = [(0.62, 0.07, 1.0), (0.82, 0.04, 0.7), (1.02, 0.1, 0.8), (1.36, 0.04, 1.0), (1.5, 0.08, 0.6), (1.95, 0.05, 1.0), (2.14, 0.09, 0.8), (2.6, 0.05, 0.9), (3.1, 0.06, 0.8), (3.6, 0.05, 0.7)]

    def paint(p, n, t, c):
        k = 0.74 + 0.28 * smooth(0, 1.2, p.z) + 0.1 * n.z; q = mix(c, '#3e3732', 0.85 * (1 - smooth(0.05, 0.72, p.z + 0.35 * n3(p, 4, 2)))); q = mix(q, '#d8b48a', 0.25 * max(0, n3(p, 1.7, 7)))
        return mul(q, k)
    pts, pt = trunk(m, 5.3, 0.16, '#efeadf', lean=(0.05, 0.02), n=7, seg=7, wander=0.035, roots=4, root_len=0.9, paint=paint, taper=0.2, lobe=0.3, mat='srf_bark_birch')
    for z, w, span in marks:
        a0 = m.rnd.random() * TAU; c0 = along(pts, (z + 0.12) / 5.42); r = 0.16 * (1 - 0.8 * z / 5.4) + 0.012; arc = 2.4 * span; prev = None
        for k in range(4):
            a = a0 + arc * k / 3; n = Vector((math.cos(a), math.sin(a), 0)); hh = w * (0.3 if k in (0, 3) else 1) / 2
            cur = (m.vert('srf_bark_birch', c0 + n * r - UP * hh, n, '#2e2a28'), m.vert('srf_bark_birch', c0 + n * r + UP * hh, n, '#4a423c'))
            if prev:
                m.quad('srf_bark_birch', prev[0], cur[0], cur[1], prev[1])
            prev = cur
    clumps = [((0.95, 0.25, 3.05), (0.66, 0.62, 0.55)), ((-0.6, 0.8, 3.25), (0.66, 0.62, 0.55)), ((-0.25, -0.95, 3.0), (0.66, 0.6, 0.55)), ((0.95, -0.35, 4.0), (0.72, 0.68, 0.62)), ((-0.45, 0.35, 4.3), (0.74, 0.7, 0.66)), ((0.4, 0.5, 5.0), (0.66, 0.62, 0.66)), ((0.25, -0.2, 5.65), (0.5, 0.48, 0.62))]
    for k, t in enumerate((0.36, 0.42, 0.38, 0.52, 0.6)):
        bough(m, along(pts, t), Vector(clumps[k][0]) + UP * 0.1, 0.05, '#d6cdbd', paint, n=3, seg=4, wob=0.04, bow=(0, 0, -0.05), mat='srf_bark_birch')
    pal = ('#44692b', '#76a03c', '#b6c962')
    m.crown(clumps, 'round', *pal, size=0.86, density=1.5, core=0, below=-0.7, tilt=0.6, stray=0.2)
    for c, r in clumps[:6]:                                                       # tassels, off the outer side of every clump
        c, r = Vector(c), Vector(r); a0 = math.atan2(c.y, c.x)
        for k in range(5):
            a = a0 + (k - 2) * 0.62 + m.rnd.uniform(-0.2, 0.2); o = Vector((math.cos(a), math.sin(a), 0)); L = m.rnd.uniform(0.75, 1.15); p = c + Vector((o.x * r.x, o.y * r.y, 0)) * m.rnd.uniform(0.85, 1.05) - UP * (L * 0.42)
            tone = m.rnd.uniform(0.82, 1.05); m.card(p, o + Vector((m.rnd.uniform(-0.5, 0.5), m.rnd.uniform(-0.5, 0.5), 0.15)), UP, 0.5, L, 'round', lambda u, v, q=tone: mul(mix(pal[0], mix(pal[1], pal[2], 0.25), 0.35 + 0.65 * v), q * 0.86), norm=(o * 0.7 + UP * 0.5).normalized(), flip=k % 2 == 0)


@prop('tree_apple')
def _(m):
    # an old orchard tree: a short crooked trunk that leans, limbs that part at chest height like an open hand, a low round crown
    # kept thin in the middle, and the crop hanging in twos and threes from the lower outside
    c = '#6d5646'; pts, pt = trunk(m, 1.45, 0.24, c, lean=(0.16, 0.05), wander=0.16, mossy=0.5, roots=5, n=4, taper=0.72)
    clumps = [((1.5, 0.35, 2.5), (0.82, 0.78, 0.6)), ((0.45, 1.35, 2.65), (0.8, 0.76, 0.58)), ((-0.95, 0.95, 2.45), (0.8, 0.76, 0.58)), ((-1.05, -0.6, 2.6), (0.8, 0.78, 0.6)), ((0.0, -1.4, 2.45), (0.82, 0.76, 0.58)), ((1.2, -0.95, 2.7), (0.78, 0.74, 0.58)), ((0.25, 0.0, 3.4), (1.0, 0.95, 0.66))]
    for k, t in enumerate((0.8, 0.95, 0.86, 0.98, 0.82, 0.92)):
        e = Vector(clumps[k][0]); w = bough(m, along(pts, t), e - UP * 0.15, 0.115, c, pt, bow=(0, 0, -0.1), wob=0.1)
        if k % 2 == 0:
            bough(m, w[2], Vector(clumps[6][0]) + Vector((math.cos(k), math.sin(k), 0)) * 0.4 - UP * 0.15, 0.06, c, pt, n=3, seg=4, wob=0.09)
    m.crown(clumps, 'apple', '#33501f', '#64893a', '#b9c862', size=0.87, density=0.74, core=0.52, below=-0.75, stray=0.14, tilt=0.6, heart=0.9)
    n = 0
    for k, (cc, r) in enumerate(clumps):
        cc, r = Vector(cc), Vector(r); a0 = math.atan2(cc.y, cc.x - 0.2)
        for a, z in ((a0 - 0.35, -0.35), (a0 + 0.75, -0.05), (a0 - 1.0, 0.25)):
            a += m.rnd.uniform(-0.25, 0.25); q = math.sqrt(1 - z * z); p = cc + Vector((math.cos(a) * q * r.x, math.sin(a) * q * r.y, z * r.z)) * 1.02
            if any(j != k and ((p - Vector(o)).x / s[0]) ** 2 + ((p - Vector(o)).y / s[1]) ** 2 + ((p - Vector(o)).z / s[2]) ** 2 < 1.0 for j, (o, s) in enumerate(clumps)):
                continue
            for i in range(1 + (n % 3 == 0)):
                m.lump(p + Vector((0.1, -0.08, -0.07)) * i, 0.098, '#8e2a22', mat='env', top='#dd5a38' if n % 4 else '#e08a42', amp=0.03)
            n += 1


def fall(m, c, r, a, s0, w, drop, col, tone=1.0, out=1.0, flip=False, lie=0.0):
    """One tress of a weeping tree: up from s0 (0 the crest .. 1 the rim) over the dome (c, r), then straight down by drop."""
    o = Vector((math.cos(a), math.sin(a), 0)); sd = (Vector((-o.y, o.x, 0)) + o * lie).normalized(); rows = []
    way = [(s0, 0.0), (s0 + (0.86 - s0) * 0.55, 0.0), (0.86, 0.0), (0.93, 1.0)]; run = 0.0; pp = []
    for s, d in way:
        e = s * math.pi / 2; pp.append(c + Vector((o.x * r.x, o.y * r.y, 0)) * (math.sin(e) * out) + UP * (math.cos(e) * r.z * out - d * drop))
    L = [0.0]
    for i in range(1, 4):
        L.append(L[-1] + (pp[i] - pp[i - 1]).length)
    for i, p in enumerate(pp):
        t = L[i] / L[-1]; nn = (o * (0.3 + 0.55 * t) + UP * (0.95 - 0.6 * t)).normalized(); row = []
        for u in (0.0, 1.0):
            uu = 1 - u if flip else u
            row.append(m.vert('fol', p + sd * ((u - 0.5) * w * (0.42 + 0.58 * min(1.0, t * 2.2))), nn, mul(col(t), tone), (0.75 + 0.004 + uu * 0.242, 0.004 + t * 0.242)))
        rows.append(row)
    for i in range(3):
        m.quad('fol', rows[i + 1][0], rows[i + 1][1], rows[i][1], rows[i][0])


@prop('tree_willow')
def _(m):
    # a weeping willow: a short thick trunk that parts low into arching limbs; over every limb end a fountain of long thin
    # shoots, each fountain a tier of its own, the outermost almost to the ground, the trunk in the shade behind them
    c = '#5a4b3a'; pts, pt = trunk(m, 1.75, 0.38, c, lean=(0.1, 0.0), wander=0.08, mossy=0.6, roots=6, root_len=0.8, lobe=0.5, seg=8, n=4, taper=0.75)
    domes = [((0.05, 0.05, 4.2), (1.3, 1.25, 1.0), 2.3), ((1.3, 0.5, 3.4), (1.08, 1.02, 0.86), 2.4), ((-0.05, 1.4, 3.6), (1.05, 1.02, 0.86), 2.5), ((-1.35, 0.3, 3.35), (1.08, 1.02, 0.86), 2.3), ((-0.6, -1.25, 3.65), (1.08, 1.02, 0.86), 2.6), ((0.9, -1.05, 3.2), (1.02, 1.0, 0.8), 2.1)]
    for k, t in enumerate((0.98, 0.86, 0.94, 0.8, 0.9, 0.84)):
        e = Vector(domes[k][0]); bough(m, along(pts, t), e + UP * 0.25, 0.17 if k else 0.2, c, pt, bow=(0, 0, 0.12 if k else 0), wob=0.05, tip=0.3)
    D = [(Vector(a), Vector(b), d) for a, b, d in domes]; made = [m.core(a, Vector(b) * 0.36, '#3b5029', '#59763a', sub=1) for a, b, d in D]
    for q in made:
        m.paint_core(q)
    rnd = m.rnd; axis = Vector((0.0, 0.05, 0))

    def green(shade):
        return lambda t: mul(mix('#98ad58', '#6c8d40', smooth(0.0, 0.45, t)) if t < 0.5 else mix('#6c8d40', '#86a550', smooth(0.5, 1.0, t)), shade * (1.0 - 0.3 * math.sin(math.pi * min(1.0, t * 1.15)) ** 2))
    for k, (cc, r, drop) in enumerate(D):
        a0 = rnd.random() * TAU; tone = rnd.uniform(0.94, 1.05)
        # (tresses, start on the dome, how far out, length, light): the under-layer hangs longest and darkest, the crest is short and bright
        for n, s0, out, h, light in ((8, 0.3, 0.78, 1.05, 0.68), (12, 0.12, 1.0, 0.95, 0.88), (8, 0.02, 1.07, 0.45, 1.04)):
            for i in range(n):
                a = a0 + TAU * (i + 0.5 * (n % 2)) / n + rnd.uniform(-0.17, 0.17); o = Vector((math.cos(a), math.sin(a), 0)); rim = cc + Vector((o.x * r.x, o.y * r.y, 0)) * out - UP * 0.25
                if any(j != k and ((rim.x - q.x) / s.x) ** 2 + ((rim.y - q.y) / s.y) ** 2 < 0.52 and rim.z < q.z + 0.25 for j, (q, s, _) in enumerate(D)):
                    continue
                shade = 0.62 + 0.4 * m.open(rim + o * 0.1, o, 2.2, 12)
                fall(m, cc + Vector((rnd.uniform(-0.3, 0.3), rnd.uniform(-0.3, 0.3), rnd.uniform(-0.1, 0.06))), r * rnd.uniform(0.9, 1.1), a, s0 + rnd.uniform(0, 0.12), rnd.uniform(0.72, 0.98), drop * h * rnd.uniform(0.62, 1.1), green(light * shade), tone * rnd.uniform(0.92, 1.08), out * rnd.uniform(0.96, 1.05), rnd.random() < 0.5, rnd.uniform(-0.4, 0.4))


@prop('tree_thorn')
def _(m):
    # an umbrella thorn: a bare trunk that parts at a man's height into a fan of clean rising limbs, and one wide flat roof of fine leaf
    # on the ends of them, level underneath, a little domed on top, with a smaller shelf out to one side
    c = '#7d6248'; pts, pt = trunk(m, 1.35, 0.19, c, lean=(0.14, 0.05), wander=0.1, roots=4, taper=0.8, n=4)
    pads = [((0.2, 0.1, 3.62), (1.35, 1.25, 0.3)), ((1.7, 0.55, 3.42), (1.1, 1.05, 0.25)), ((0.45, 1.65, 3.45), (1.1, 1.0, 0.25)), ((-1.25, 1.05, 3.4), (1.1, 1.0, 0.25)), ((-1.35, -0.75, 3.46), (1.1, 1.0, 0.25)), ((0.15, -1.6, 3.4), (1.1, 1.0, 0.25)), ((2.3, -1.15, 2.92), (0.85, 0.75, 0.2))]
    for k, t in enumerate((0.99, 0.97, 0.9, 0.97, 0.88, 0.95, 0.84)):
        e = Vector(pads[k][0]); s = along(pts, t); w = bough(m, s, e - UP * 0.16, 0.12 if k else 0.1, c, pt, bow=(e.x * -0.06, e.y * -0.06, 0.04), wob=0.05, tip=0.3)
        o = Vector((-(e.y - s.y), e.x - s.x, 0)).normalized()
        for sg in (-1, 1):
            if k:
                bough(m, w[2], e + o * 0.6 * sg - UP * 0.12, 0.05, c, pt, n=2, seg=3, wob=0.05)
        for _ in range(2):
            b = along(w, m.rnd.uniform(0.3, 0.9)); q = m.rnd.random() * TAU; d = Vector((math.cos(q), math.sin(q), m.rnd.uniform(0.0, 0.8))).normalized(); m.tube([b, b + d * 0.2], (0.016, 0.002), '#eadfc4', seg=3, mat='env', cap=False)
    pal = ('#3c4a22', '#6f8038', '#b3b95c')
    m.crown(pads, 'thorn', *pal, size=0.72, density=1.0, core=0.78, below=-0.35, tilt=0.3, stray=0.08, flat=0.75, sub=1, heart=0.85)
    for k, (cc, r) in enumerate(pads[1:]):                                          # the edge of the roof, seen from the ground
        cc = Vector(cc); a0 = math.atan2(cc.y, cc.x)
        for i in range(5):
            a = a0 + (i - 2) * 0.5; o = Vector((math.cos(a), math.sin(a), 0)); p = cc + Vector((o.x * r[0], o.y * r[1], 0.02))
            m.card(p, (o + UP * 0.45).normalized(), UP, 0.9, 0.55, 'thorn', lambda u, v: mul(mix(pal[0], pal[1], 0.3 + 0.8 * v), 0.92), norm=(o * 0.5 + UP * 0.7).normalized(), flip=i % 2 == 0)


# ---------------------------------------------------------------- pines
def conifer_bough(m, p, o, L, w, zm, ze, roof, col, flip=False, cell='pine', mat='fol'):
    """A bough of a conifer from p outward along o: it leaves the trunk, sags (zm, ze: the height of its middle and its tip,
    in lengths) and carries its twigs like a roof, lower at the eaves (roof, in widths). col(u, v), v 0 at the trunk."""
    k = CELL[cell]; cx, cy, cw, e = (k % 4) / 4, (k // 4) / 4, 0.25, 0.0035; s = Vector((-o.y, o.x, 0)); rows = []
    for v, z in ((0.0, 0.0), (0.5, zm), (1.0, ze)):
        row = []
        for u in (0.0, 0.5, 1.0):
            x = 2 * u - 1; q = p + o * (L * v) + UP * (L * z - abs(x) * roof * w * (0.6 + 0.4 * v)) + s * (x * w * 0.5); uu = 1 - u if flip else u
            row.append(m.vert(mat, q, UP * 0.9 + o * (0.25 + 0.45 * v) + s * x * 0.45, col(abs(x), v), (cx + e + uu * (cw - 2 * e), cy + e + (1 - v) * (cw - 2 * e))))
        rows.append(row)
    for j in (0, 1):
        for i in (0, 1):
            m.quad(mat, rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i])


def snow_pad(m, p, o, L, w, zm, ze, roof):
    """Snow lying along a bough: a rounded cushion, deep in the middle and thin at the edge, needles showing all round it."""
    s = Vector((-o.y, o.x, 0)); r = m.rnd; at = lambda v: (4 * zm - ze) * v + (2 * ze - 4 * zm) * v * v; rows = []
    for v, k in ((0.2, 0.55), (0.5, 1.0), (0.78, 0.8)):
        b = p + o * (L * v) + UP * (L * at(v)); h = min(0.17, w * 0.18) * k * r.uniform(0.85, 1.15); deep = 0.07 + 0.05 * k * min(1.3, L); row = []
        for x in (-1.0, -0.6, 0.0, 0.6, 1.0):
            row.append(m.vert('srfw_snow', b + s * (x * h) + UP * (0.01 + deep * (1 - x * x) - 2 * roof * h * abs(x) * 0.8), UP * (1.05 - abs(x)) + s * x + o * (0.5 * (v - 0.5)), mix(SNOW[0], SNOW[1], 1.0 - 0.6 * x * x)))
        rows.append(row)
    tip = m.vert('srfw_snow', p + o * (L * 0.93) + UP * (L * at(0.93) + 0.02), UP * 0.6 + o, mix(SNOW[0], SNOW[1], 0.5))
    for i in (0, 1):
        for j in range(4):
            m.quad('srfw_snow', rows[i][j + 1], rows[i][j], rows[i + 1][j], rows[i + 1][j + 1])
    for j in range(4):
        m.tri('srfw_snow', rows[2][j + 1], rows[2][j], tip)


def pine(m, h, r, whorls, dark, mid, light, snow=False, c='#5e4434', shape=0.85, foot=0.13, hang=1.0):
    """A spruce grown in the open: boughs in whorls nearly to the ground, the low ones sagging with their tips turned up again,
    the top ones reaching for the sky, a bare leader over all. whorls: how many boughs in each, from the ground up."""
    rnd = m.rnd; rt = 0.024 * h + 0.03; b0 = bark(m, c, h * 0.5, mossy=0.0 if snow else 0.4); pt = lambda p, n, q, col: mix(b0(p, n, q, col), mix(dark, mid, 0.85), smooth(0.3 * h, 0.5 * h, p.z))       # up in the crown it is all twigs
    pts = [Vector((0, 0, -0.1)), Vector((0, 0, 0.16)), Vector((0.01, 0, 0.5)), Vector((0.02, 0.01, h * 0.4)), Vector((0.0, 0.0, h * 0.93))]
    m.tube(pts, lambda t: rt * (1 - 0.94 * t) * (1 + 0.9 * max(0.0, 1 - t * 11) ** 1.5), c, seg=8, lobes=4, lobe=0.3, paint=pt, solid=True)
    N = len(whorls); z0, z1 = h * foot, h * 0.93; ph = rnd.random() * TAU
    for i, n in enumerate(whorls):
        t = i / (N - 1); z = z0 + (z1 - z0) * t ** 0.94; R = r * (1 - t) ** shape + 0.2; ph += 2.39996 / 2
        for k in range(n):
            a = ph + TAU * k / n + rnd.uniform(-0.2, 0.2); o = Vector((math.cos(a), math.sin(a), 0)); L = R * rnd.uniform(0.8, 1.14); w = min(1.5, L * 0.78 + 0.18) * rnd.uniform(0.9, 1.1)
            rise = mixf(-0.2 * hang, 0.75, smooth(0.25, 1.0, t)) + rnd.uniform(-0.07, 0.07); zm = rise * 0.5 - 0.1 * hang * (1 - t); ze = rise + 0.1 * (1 - t); roof = 0.3 - 0.12 * t
            p = o * 0.04 + UP * (z + rnd.uniform(-0.07, 0.07) * (1 - t)); tone = rnd.uniform(0.86, 1.12) * (0.76 + 0.3 * t)
            green = lambda x, v, q=tone: mul(mix(mix(dark, mid, v / 0.55), light, max(0, v - 0.5) * 1.25 + 0.22 * x * v), q * (0.5 + 0.55 * v))
            conifer_bough(m, p, o, L, w, zm, ze, roof, (lambda x, v, f=green: mix(f(x, v), SNOW[1], 0.68 * (1 - 0.8 * x) * min(1.0, 0.4 + v))) if snow else green, flip=rnd.random() < 0.5)
            if snow and i and L > 0.45 and (k + i) % 3:
                snow_pad(m, p, o, L, w, zm, ze, roof)
        for k in range(4 if t < 0.8 else 0):                                    # twigs hanging in the shade inside: what hides the trunk
            a = ph + TAU * (k + 0.5) / 4; o = Vector((math.cos(a), math.sin(a), 0)); s = (z1 - z0) / N * (1.75 - 0.3 * t)
            m.card(o * (0.1 + 0.2 * R) + UP * (z + s * 0.32), (o + UP * 0.25).normalized(), -UP + o * 0.35, 0.26 + 0.5 * R, s * 1.15, 'pine', lambda u, v: mul(mix(dark, mid, v * 0.8 + 0.3 * t), 0.55 + 0.35 * v + 0.2 * t), base=True, norm=(o + UP * 0.6).normalized())
    for k in range(2):                                                          # the leader
        a = TAU * k / 4 + 0.4; o = Vector((math.cos(a), math.sin(a), 0))
        m.card((0, 0, h * 0.9), o, UP, 0.3, h * 0.13, 'pine', lambda u, v: mul(mix(mid, SNOW[1] if snow else light, v), 1.0), base=True, norm=(o + UP).normalized())


def mixf(a, b, t):
    return a + (b - a) * t


@prop('tree_pine')
def _(m): pine(m, 7.0, 1.75, (9, 9, 8, 8, 7, 7, 6, 5, 4, 3), '#18331f', '#376634', '#8cab54')


@prop('tree_pine_b')
def _(m): pine(m, 9.0, 1.4, (7, 7, 7, 6, 6, 6, 5, 5, 5, 4, 4, 3), '#14302b', '#2c5a4c', '#76a182', shape=0.72, foot=0.12, hang=1.25)       # a mountain spire


@prop('tree_pine_snow')
def _(m): pine(m, 7.0, 1.7, (8, 8, 8, 7, 7, 6, 5, 4, 3), '#1a3a34', '#36645a', '#7ea294', snow=True, c='#54453c', hang=1.5)


# ---------------------------------------------------------------- bare trees
def run_roots(m, r, n, L, c, pt):
    """Roots that leave a trunk of radius r like fins and slip under the grass."""
    a0 = m.rnd.random() * TAU
    for k in range(n):
        a = a0 + TAU * k / n + m.rnd.uniform(-0.3, 0.3); o = Vector((math.cos(a), math.sin(a), 0)); s = Vector((-o.y, o.x, 0)) * m.rnd.uniform(-0.45, 0.45); l = L * m.rnd.uniform(0.75, 1.2)
        m.tube([o * r * 0.45 + UP * r * 2.0, o * r * 1.15 + UP * r * 0.75, o * (r * 1.5 + l * 0.4) + s * l * 0.35 + UP * r * 0.14, o * (r * 1.5 + l) + s * l - UP * 0.07], lambda t: r * (0.52 - 0.44 * t), c, seg=5, cap=False, paint=pt)


def grow(m, p, d, L, r, c, pt, depth, ends, wander=0.2, up=0.25):
    """A limb that forks and forks again, each fork thinner by what the other one takes."""
    rnd = m.rnd; n = 4 if depth > 1 else 3; way = m.path(p, d, L, n=n, wander=wander, up=up)
    m.tube(way, (r, r * (0.62 if depth else 0.2)), c, seg=max(3, min(6, 3 + depth)), paint=pt, cap=depth == 0); e = (way[-1] - way[-2]).normalized()
    if not depth:
        ends.append((way[-1], e)); return
    side = e.cross(UP if abs(e.z) < 0.9 else Vector((1, 0, 0))).normalized(); turn = Quaternion(e, rnd.uniform(-0.7, 0.7)) @ side; s = 1 if rnd.random() < 0.5 else -1
    grow(m, way[-1] - e * r * 0.3, e + turn * s * rnd.uniform(0.3, 0.5), L * rnd.uniform(0.66, 0.82), r * 0.6, c, pt, depth - 1, ends, wander, up)
    grow(m, way[-1] - e * r * 0.3, e - turn * s * rnd.uniform(0.6, 0.95), L * rnd.uniform(0.5, 0.68), r * 0.5, c, pt, depth - 1, ends, wander, up)
    if depth > 1:                                                               # and a small one half way
        q = way[2]; b = Quaternion(e, rnd.uniform(1.0, 2.1)) @ side; grow(m, q, e * 0.5 + b, L * 0.5, r * 0.3, c, pt, 0, ends, wander, up)


@prop('tree_dead')
def _(m):
    # an old field oak years dead: short thick bole, limbs that fork and fork again, the bark gone and the wood silver
    c = '#8f8472'; pts, pt = trunk(m, 1.75, 0.3, c, lean=(0.1, 0.04), wander=0.1, n=4, seg=9, taper=0.72, roots=0, mossy=0.22); run_roots(m, 0.3, 5, 0.6, c, pt); top, ends = pts[-1], []
    for a, e, L, r, back, dp in ((0.3, 40, 1.3, 0.165, 0.1, 2), (2.5, 52, 1.2, 0.17, 0.02, 2), (4.4, 36, 1.15, 0.14, 0.3, 2), (1.2, 66, 1.25, 0.13, 0.0, 2)):
        el = math.radians(e); grow(m, top - UP * (back + 0.1), Vector((math.cos(a) * math.cos(el), math.sin(a) * math.cos(el), math.sin(el))), L, r, c, pt, dp, ends)
    m.tube([pts[2], pts[2] + Vector((-0.28, -0.3, 0.1)), pts[2] + Vector((-0.42, -0.46, 0.2))], (0.1, 0.06), c, seg=6, paint=pt)            # a limb the wind took
    m.lump(pts[3] + Vector((0.17, -0.13, -0.05)), (0.07, 0.09, 0.14), '#241c18', mat='env', amp=0.05)                                      # the hollow
    for p, d in ends:
        for k in range(2):
            n = (Vector((m.rnd.uniform(-1, 1), m.rnd.uniform(-1, 1), m.rnd.uniform(0.0, 0.6)))).normalized(); s = m.rnd.uniform(0.62, 0.95)
            m.card(p - d * 0.06, n, (d + UP * 0.05).normalized(), s * 0.8, s, 'twig', lambda u, v: mul(c, 0.72 + 0.12 * v), base=True, norm=(UP * 0.7 + d * 0.5).normalized(), flip=m.rnd.random() < 0.5)


@prop('tree_burnt')
def _(m):
    # what a forest fire leaves of a conifer: a black spar, its limbs burnt back to stubs, the top snapped, the heart still alight in the split
    def paint(p, n, t, c):
        k = 0.7 + 0.25 * smooth(0, 2.6, p.z) + 0.25 * max(0, n.z); q = mix('#211d1c', '#5c5651', smooth(0.12, 0.6, n3((p.x * 6, p.y * 6, p.z * 2.2), 1.2, 3)) * 0.6 + 0.35 * max(0, n.z))
        q = mix(q, '#8a4a2a', 0.45 * smooth(3.0, 3.7, p.z))                       # raw wood where it broke
        q = mix(q, '#8a3a1c', 0.6 * smooth(0.75, 1.0, math.cos(math.atan2(n.y, n.x) - 4.2)) * (1 - smooth(1.2, 2.4, p.z)))
        return mul(q, k * 1.15)
    H, R, c = 3.5, 0.28, '#3a3330'; pts, pt = trunk(m, H, R, c, lean=(0.08, 0.03), wander=0.05, n=7, seg=9, taper=0.46, paint=paint, roots=0); run_roots(m, R, 4, 0.5, c, paint); top = pts[-1]; rnd = m.rnd
    for k in range(6):                                                          # splinters
        a = TAU * k / 6 + 0.3; o = Vector((math.cos(a), math.sin(a), 0)); b = top + o * 0.085 - UP * 0.1; L = (0.62, 0.2, 0.36, 0.16, 0.48, 0.28)[k]
        m.tube([b, b + UP * L * 0.6 + o * 0.015, b + UP * L + o * 0.04], (0.06, 0.006), c, seg=4, paint=paint, cap=False)
    for k in range(15):
        a = k * 2.39996 + 0.5; t = 0.3 + 0.62 * k / 14; f = t * 7; i = min(6, int(f)); p = pts[i].lerp(pts[i + 1], f - i); L = (0.95, 0.4, 0.7, 0.28, 0.85, 0.5, 0.3)[k % 7] * (1.15 - 0.4 * t); o = Vector((math.cos(a), math.sin(a), 0))
        w = m.path(p, o + UP * 0.12, L, n=3, wander=0.16, droop=0.5); m.tube(w, (0.058 * (1.3 - 0.5 * t), 0.022), c, seg=4, paint=paint)
        if L > 0.6:
            m.tube(m.path(w[2], o + Vector((-o.y, o.x, 0)) * rnd.choice((-1, 1)) - UP * 0.1, L * 0.4, n=2, wander=0.2), (0.022, 0.008), c, seg=3, paint=paint, cap=False)
    d = Vector((math.cos(4.2), math.sin(4.2), 0)); s = Vector((-d.y, d.x, 0)); prev = None
    for i in range(9):
        t = i / 8; z = 0.14 + 1.75 * t; f = (z + 0.12) / (H + 0.12) * 7; j = min(6, int(f)); p = pts[j].lerp(pts[j + 1], f - j); r = R * (0.46 + 0.54 * (1 - f / 7)) * (1 + 0.85 * max(0, 1 - f / 7 * 5.5) ** 1.5) * 1.07
        w = (0.03, 0.05, 0.02, 0.003, 0.028, 0.036, 0.006, 0.02, 0.002)[i]; q = p + d * r + s * 0.05 * math.sin(i * 1.7)
        cur = (m.vert('glow_fire', q - s * w, d, '#ffffff'), m.vert('glow_fire', q + s * w, d, '#ffffff'))
        if prev and i not in (4, 7):                                             # it smoulders in three places, not in one stripe
            m.quad('glow_fire', prev[0], prev[1], cur[1], cur[0])
        prev = cur
    for a, r in ((1.0, 0.7), (3.2, 0.62)):
        m.tube([(math.cos(a) * r, math.sin(a) * r, 0.03), (math.cos(a) * (r + 0.55), math.sin(a) * (r + 0.55), 0.02)], (0.06, 0.03), '#2c2624', seg=5, paint=paint)


@prop('cactus')
def _(m):
    # a saguaro: one tall pleated column, arms from half way up that swing out and stand beside it, white flowers on the crowns in spring
    def column(way, r, seg, neck=1.0):
        P = [Vector(p) for p in way]; e = (P[-1] - P[-2]).normalized(); end = P[-1]
        P = P[:-1] + [end - e * r * k for k in (1.0, 0.5, 0.16)]; n = len(P); L = [0.0]; rows = []; ref = Vector((1, 0, 0))
        for i in range(1, n):
            L.append(L[-1] + (P[i] - P[i - 1]).length)
        for i, p in enumerate(P):
            d = (P[min(n - 1, i + 1)] - P[max(0, i - 1)]).normalized(); x = ref - d * ref.dot(d); x = x.normalized() if x.length > 0.1 else d.orthogonal().normalized(); y = d.cross(x); ref = x; dome = (0, 0.5, 0.84)[max(0, i - n + 3)]
            rr = r * mixf(neck, 1.0, smooth(0, 0.35, L[i] / L[-1])) * math.sqrt(1 - dome * dome); row = []
            for k in range(seg):
                a = TAU * k / seg; crest = k % 2; nn = x * math.cos(a) + y * math.sin(a); q = p + nn * rr * (1 if crest else 0.8)
                c = mul(mix('#3c6a48', '#a9c088', 0.92 if crest else 0.12), (0.7 + 0.34 * smooth(0, 1.4, q.z)) * (0.95 + 0.12 * nn.z)); c = mix(c, '#8d8060', 0.75 * (1 - smooth(0.05, 0.6, q.z + 0.12 * n3(q, 5, 2))))       # corky at the foot
                row.append(m.vert('env', q, nn * math.sqrt(1 - dome * dome) + d * dome, c))
            rows.append(row)
        for i in range(n - 1):
            for k in range(seg):
                m.quad('env', rows[i][k], rows[i][(k + 1) % seg], rows[i + 1][(k + 1) % seg], rows[i + 1][k])
        tip = m.vert('env', end, e, '#b8c896')
        for k in range(seg):
            m.tri('env', rows[-1][k], rows[-1][(k + 1) % seg], tip)
        return end
    crowns = [(column([(0, 0, -0.06), (0.0, 0, 0.75), (0.015, 0.01, 1.7), (0.0, 0.02, 2.95)], 0.25, 22, 0.86), 5)]
    for a, z, out, h, r, nf in ((0.15, 1.05, 0.56, 2.3, 0.16, 3), (3.5, 1.3, 0.5, 2.1, 0.145, 2), (2.0, 0.95, 0.5, 1.62, 0.13, 0)):
        o = Vector((math.cos(a), math.sin(a), 0)); crowns.append((column([o * 0.16 + UP * z, o * (out * 0.72) + UP * (z + 0.03), o * out + UP * (z + 0.24), o * (out + 0.01) + UP * h], r, 14, 0.78), nf))
    for (p, n) in crowns:
        for k in range(n):
            a = TAU * k / n + p.z; o = Vector((math.cos(a), math.sin(a), 0)); q = p + o * 0.085 - UP * 0.04; ax = (o * 0.6 + UP).normalized(); x = ax.orthogonal().normalized(); y = ax.cross(x); mid = m.vert('env_ds', q + ax * 0.035, ax, '#e8c860'); ring = []
            for j in range(6):
                b = TAU * j / 6; ring.append(m.vert('env_ds', q + ax * 0.06 + (x * math.cos(b) + y * math.sin(b)) * 0.048, ax, '#ece2c4'))
            for j in range(6):
                m.tri('env_ds', mid, ring[j], ring[(j + 1) % 6])


# ---------------------------------------------------------------- toadstool trees
def toadstool(m, h, r, cap, spots, stem=('#b8a98c', '#f0e8d2'), gill=('#8a6a5a', '#d8bca4'), lean=(0.05, 0.02), glow=None, dome=0.52, warts=13, ring=True, seg=22):
    """cap: (edge, body, crown). Lathed cap with a rolled lip, real gills, a skirt ring and raised warts."""
    pts, d = [], Vector((lean[0], lean[1], 1)).normalized(); p = Vector((0, 0, -0.1))
    for i in range(8):
        pts.append(p.copy()); d = (d + Vector((m.rnd.uniform(-1, 1), m.rnd.uniform(-1, 1), 1.2)) * 0.05).normalized(); p = p + d * ((h + 0.1) / 7)
    top = pts[-1]; rs = r * 0.125

    def skin(p, n, t, c):
        k = 0.62 + 0.42 * smooth(0, h * 0.5, p.z) - 0.3 * smooth(0.82, 1.0, t); q = mix(stem[0], stem[1], smooth(0.02, 0.4, t) * (0.8 + 0.5 * n3((p.x * 5, p.y * 5, p.z * 0.9), 1.3, 2)))
        q = mix(q, '#6a7a44', 0.55 * (1 - smooth(0.1, 0.7, p.z + 0.3 * n3(p, 3, 5)))); return mul(q, k)
    m.tube(pts, lambda t: rs * (1.0 + 1.25 * max(0, 1 - t * 2.6) ** 1.7 + 0.35 * smooth(0.8, 1, t)), stem[1], seg=11, mat='srfw_mushroom_cap', paint=skin, cap=False, solid=True)
    with m.at(top - UP * 0.05):
        lip = -r * 0.16
        prof = [(r * 0.955, lip - r * 0.02), (r * 1.0, lip + r * 0.035), (r * 0.985, lip + r * 0.12), (r * 0.9, r * dome * 0.42), (r * 0.74, r * dome * 0.66), (r * 0.52, r * dome * 0.86), (r * 0.28, r * dome * 0.97), (r * 0.02, r * dome)]
        under = [(rs * 1.25, 0.06), (r * 0.5, 0.03), (r * 0.86, lip * 0.55), (r * 0.955, lip - r * 0.02)]

        def top_paint(p, n, a, t):
            q = mix(cap[0], cap[1], smooth(0.0, 0.35, t)); q = mix(q, cap[2], smooth(0.35, 1.0, t) * 0.9); q = mix(q, cap[1], 0.4 * smooth(0.1, 0.5, n3((math.cos(a) * 3, math.sin(a) * 3, t * 2), 1.0, 8)))
            return mul(q, (0.72 + 0.34 * smooth(0.0, 0.5, t)) * (0.96 + 0.1 * math.sin(a * 13 + 2 * n3(p, 1, 1))))

        def under_paint(p, n, a, t):
            return mul(mix(gill[0], gill[1], smooth(0.1, 0.95, t)), 0.5 + 0.45 * t)
        m.lathe(under, seg, under_paint, 'srfw_mushroom_cap', wob=0.02, wave=r * 0.05)
        for k in range(seg * 2):                                               # the gills
            a = TAU * k / (seg * 2); o = Vector((math.cos(a), math.sin(a), 0)); s = Vector((-o.y, o.x, 0)); q = []
            for rr, z in ((rs * 1.3, 0.02), (r * 0.52, -0.02), (r * 0.9, lip * 0.72), (r * 0.86, lip * 0.55 + 0.05), (r * 0.5, 0.05), (rs * 1.3, 0.07)):
                low = z < 0.03 and rr < r * 0.89
                q.append(m.vert('glow_%s' % glow if glow and k % 4 == 0 else 'srfw_mushroom_cap', o * rr + UP * (z - (r * 0.055 if low else 0)), s, mul(gill[1] if low else gill[0], 1.0)))
            mt = 'glow_%s' % glow if glow and k % 4 == 0 else 'srfw_mushroom_cap'
            m.quad(mt, q[0], q[1], q[4], q[5]); m.quad(mt, q[1], q[2], q[3], q[4]); m.quad(mt, q[5], q[4], q[1], q[0]); m.quad(mt, q[4], q[3], q[2], q[1])
        m.lathe(prof, seg, top_paint, 'srfw_mushroom_cap', wob=0.05, wave=r * 0.06)
        for k in range(warts):                                                 # raised warts, big near the crown
            a = k * 2.39996 + m.seed; f = math.sqrt((k + 0.6) / warts) * 0.93; rr = r * f
            zz = [prof[i][1] + (prof[i + 1][1] - prof[i][1]) * (prof[i][0] - rr) / (prof[i][0] - prof[i + 1][0]) for i in range(1, 7) if prof[i + 1][0] <= rr <= prof[i][0]]
            z = zz[0] if zz else r * dome; slope = Vector((math.cos(a) * f * 0.9, math.sin(a) * f * 0.9, 1)).normalized(); s = r * m.rnd.uniform(0.07, 0.15) * (1.1 - 0.35 * f) * (0.62 if glow and k % 3 == 1 else 1)
            m.lump((math.cos(a) * rr, math.sin(a) * rr, z), (s, s * m.rnd.uniform(0.75, 1.0), s * 0.42), mul(spots, 0.86), mat='glow_%s' % glow if glow and k % 3 == 1 else 'srfw_mushroom_cap', top=spots, amp=0.14, rot=UP.rotation_difference(slope))
        if ring:
            m.lathe([(rs * 1.02, -r * 0.42), (rs * 1.9, -r * 0.55), (rs * 2.15, -r * 0.62)], 13, lambda p, n, a, t: mul(stem[1], 0.95 - 0.25 * t), 'srfw_mushroom_cap', wob=0.12)
            m.lathe([(rs * 2.15, -r * 0.62), (rs * 1.75, -r * 0.5), (rs * 1.0, -r * 0.36)], 13, lambda p, n, a, t: mul(stem[1], 0.8 + 0.2 * t), 'srfw_mushroom_cap', wob=0.12)
    return top


def baby(m, x, y, s, cap, spots, stem='#efe6d0', mat='srfw_mushroom_cap', seg=9, h=0.3, r=0.2):
    with m.at((x, y, 0), rot=(m.rnd.uniform(-10, 10), m.rnd.uniform(-10, 10), 0), s=s):
        m.tube([(0, 0, -0.03), (0.01, 0, h * 0.5), (0, 0, h)], (r * 0.3, r * 0.2), stem, seg=6, mat=mat, cap=False, paint=lambda p, n, t, c: mul(mix('#a8946c', c, smooth(0, 0.5, t)), 0.72 + 0.3 * t))
        with m.at((0, 0, h)):
            m.lathe([(r * 0.2, 0.0), (r * 0.95, -r * 0.16)], seg, lambda p, n, a, t: mul('#e0c8ac', 0.62 + 0.2 * t), mat, wob=0.03)
            m.lathe([(r * 0.95, -r * 0.16), (r, -r * 0.05), (r * 0.8, r * 0.36), (r * 0.42, r * 0.58), (0.003, r * 0.64)], seg, lambda p, n, a, t: mul(mix(cap[0], cap[1], t), 0.8 + 0.3 * t), mat, wob=0.04)
            for k in range(6 if spots else 0):
                a = k * 2.4 + x * 9; f = (0.2, 0.62, 0.7, 0.45, 0.78, 0.6)[k]; z = r * 0.64 * math.sqrt(max(0.0, 1 - f * f * 0.98)) + 0.004
                m.lump((math.cos(a) * r * f, math.sin(a) * r * f, z), (r * 0.13, r * 0.13, r * 0.05), spots, mat=mat, sub=1, amp=0.06, rot=UP.rotation_difference(Vector((math.cos(a) * f * 0.8, math.sin(a) * f * 0.8, 1)).normalized()))


@prop('tree_mush_red')
def _(m):
    toadstool(m, 4.1, 2.25, ('#8e2a22', '#c23c2a', '#ec7a48'), '#fbf1d6', gill=('#a08c74', '#f4e8d0'))
    for x, y, s in ((0.72, 0.4, 1.7), (-0.6, 0.6, 1.2), (0.5, -0.65, 1.0)):
        baby(m, x, y, s, ('#9a2e24', '#e06a40'), '#fbf1d6')


@prop('tree_mush_teal')
def _(m):
    toadstool(m, 5.1, 1.95, ('#174f5c', '#2c8a88', '#82dcc4'), '#d2fff0', stem=('#7f9a94', '#dcece2'), gill=('#3a7a7c', '#a4e6d8'), glow='cyan', dome=0.72, warts=11, lean=(0.12, 0.05))
    for x, y, s in ((0.6, -0.4, 1.4), (-0.55, -0.35, 1.0)):
        baby(m, x, y, s, ('#1f6a70', '#7fdcc8'), '#d2fff0', stem='#d0e4da')


@prop('tree_mush_purple')
def _(m):
    toadstool(m, 3.3, 1.65, ('#3f2a70', '#7550a8', '#c4a2ec'), '#f2e6ff', stem=('#8a7c9c', '#ece2f4'), gill=('#5a4482', '#c8aee6'), glow='violet', dome=0.44, warts=10, seg=20)
    with m.at((1.15, 0.45, 0), rot=(8, 12, 40), s=0.5):
        toadstool(m, 2.9, 1.5, ('#4a327c', '#8460b8', '#ceb0f0'), '#f2e6ff', stem=('#8a7c9c', '#ece2f4'), gill=('#5a4482', '#c8aee6'), warts=7, seg=14, ring=False)
    baby(m, -0.6, -0.5, 1.5, ('#4a327c', '#b894e4'), '#f2e6ff', stem='#e4d8ee')


# ---------------------------------------------------------------- crystal and glass
def shard(m, base, d, h, r, c0, c1, c2, seg=6, mat='srfw_crystal', skew=0.35, glow=None):
    """A gem prism: uneven faces, a chisel tip off centre, each face its own value so it reads as cut."""
    d = Vector(d).normalized(); x = d.orthogonal().normalized(); y = d.cross(x); b = Vector(base); ph = m.rnd.random() * TAU
    ang = [ph + TAU * (k + m.rnd.uniform(-0.22, 0.22)) / seg for k in range(seg)]; tip = b + d * h + (x * m.rnd.uniform(-1, 1) + y * m.rnd.uniform(-1, 1)) * r * skew
    ring = lambda q, t: [b + d * (h * (t + (0.07 * math.cos(a * 2 + ph) if t > 0.4 else 0))) + (x * math.cos(a) + y * math.sin(a)) * r * q for a in ang]
    R = [ring(0.78, -0.06), ring(1.0, 0.3), ring(0.86, 0.72)]; ts, vs = [], []
    for k in range(seg):
        k2 = (k + 1) % seg; n = (R[1][k2] - R[1][k]).cross(d).normalized(); n = n if n.dot(R[1][k] - b) > 0 else -n; f = m.rnd.uniform(0.72, 1.18) * (0.9 + 0.2 * n.z)
        for lo, hi, t0, t1 in ((R[0], R[1], 0.0, 0.35), (R[1], R[2], 0.35, 0.75)):
            cc = lambda t: mul(mix(mix(c0, c1, t / 0.6), c2, max(0, t - 0.55) * 1.4), f)
            ids = [m.vert(mat, lo[k], n, cc(t0)), m.vert(mat, lo[k2], n, cc(t0)), m.vert(mat, hi[k2], n, cc(t1)), m.vert(mat, hi[k], n, cc(t1))]; m.quad(mat, *ids)
        nt = (R[2][k2] - R[2][k]).cross(tip - R[2][k]).normalized(); g = m.rnd.uniform(0.9, 1.25)
        m.tri(mat, *[m.vert(mat, p, nt, mul(c, g)) for p, c in ((R[2][k], mix(c1, c2, 0.4)), (R[2][k2], mix(c1, c2, 0.4)), (tip, c2))])
    if glow:
        e = k = m.rnd.randrange(seg); w = 0.07 * r; p0, p1 = R[1][k], R[2][k]; s = (p1 - p0).cross(p0 - b).normalized() * w; o = (p0 - b - d * (p0 - b).dot(d)).normalized() * 0.012
        ids = [m.vert(glow, p0 - s + o, o, '#ffffff'), m.vert(glow, p0 + s + o, o, '#ffffff'), m.vert(glow, p1 + s * 0.6 + o, o, '#ffffff'), m.vert(glow, p1 - s * 0.6 + o, o, '#ffffff')]
        m.quad(glow, *ids); m.quad(glow, *ids[::-1])
    vs = R[0] + R[1] + R[2] + [tip]; n = seg
    for k in range(n):
        k2 = (k + 1) % n
        for j in (0, n):
            ts += [(j + k, j + k2, j + n + k2), (j + k, j + n + k2, j + n + k)]
        ts.append((2 * n + k, 2 * n + k2, 3 * n))
    m.solid(vs, ts)


def rubble(m, n, r0, r1, s0, s1, c0, c1, mat='srfw_stone_smooth'):
    for k in range(n):
        a = TAU * k / n + m.rnd.uniform(-0.3, 0.3); r, s = m.rnd.uniform(r0, r1), m.rnd.uniform(s0, s1)
        m.lump((math.cos(a) * r, math.sin(a) * r, s * 0.25), (s * 1.2, s, s * 0.7), c0, mat=mat, top=c1, amp=0.24, floor=-0.02, rot=Quaternion((0, 0, 1), a))


@prop('tree_crystal')
def _(m):
    c = ('#123c40', '#2f9a86', '#c8fff0')
    for b, d, h, r, g in (((0, 0, 0), (0.05, 0.02, 1), 3.5, 0.5, 'glow_cyan'), ((0.55, 0.15, 0), (0.42, 0.12, 1), 2.4, 0.36, None), ((-0.45, 0.35, 0), (-0.45, 0.35, 1), 2.1, 0.32, None), ((0.1, -0.55, 0), (0.05, -0.6, 1), 1.7, 0.3, 'glow_cyan'), ((-0.35, -0.3, 0), (-0.22, -0.25, 1), 2.8, 0.3, None),
                          ((0.75, -0.4, 0), (0.8, -0.5, 1), 1.1, 0.2, None), ((-0.85, -0.1, 0), (-0.9, -0.1, 1), 1.2, 0.22, None), ((0.35, 0.75, 0), (0.3, 0.8, 1), 1.3, 0.22, None)):
        shard(m, b, d, h, r, *c, glow=g)
    # crystals that grew on the big one like branches
    for z, a, h in ((1.5, 0.5, 0.75), (2.0, 2.9, 0.6), (1.75, 4.7, 0.7), (2.35, 1.6, 0.45)):
        shard(m, (math.cos(a) * 0.36, math.sin(a) * 0.36, z), (math.cos(a), math.sin(a), 0.75), h, 0.11, *c, seg=5)
    rubble(m, 9, 0.7, 1.15, 0.12, 0.26, '#26302f', '#5f726c')


@prop('glass_shards')
def _(m):
    # plate glass: flat, sharp panes standing in a frozen splash
    for k in range(8):
        a = TAU * k / 8 + m.rnd.uniform(-0.3, 0.3); r = m.rnd.uniform(0.08, 0.5); h = m.rnd.uniform(0.45, 1.35) * (1.15 - r); w = m.rnd.uniform(0.14, 0.26); o = Vector((math.cos(a), math.sin(a), 0)); s = Vector((-o.y, o.x, 0)); n = (o * 0.95 - UP * 0.25 + s * m.rnd.uniform(-0.6, 0.6)).normalized(); s = UP.cross(n).normalized(); up = (UP + o * 0.35).normalized(); b = o * r
        P = [b - s * w, b + s * w * 0.8, b + s * w * 1.05 + up * h * 0.5, b + s * w * 0.1 + up * h, b - s * w * 0.75 + up * h * 0.62]; t = 0.02
        for sg in (1, -1):
            ids = [m.vert('srfw_crystal', p + n * t * sg, n * sg, mul(c, m.rnd.uniform(0.9, 1.1))) for p, c in zip(P, ('#174a46', '#1d5a54', '#4fb8a0', '#dcfff4', '#66cdb4'))]
            for tr in ((0, 1, 2), (0, 2, 4), (4, 2, 3)):
                m.tri('srfw_crystal', *(tr if False else [ids[i] for i in (tr if sg > 0 else tr[::-1])]))
        for i in range(1, 5):
            q, e = P[i], P[(i + 1) % 5]; en = (e - q).cross(n).normalized(); m.quad('srfw_crystal', *[m.vert('srfw_crystal', v, en, '#e8fff8') for v in (q + n * t, q - n * t, e - n * t, e + n * t)])
    m.lump((0, 0, 0.0), (0.5, 0.44, 0.05), '#ffffff', mat='glow_green', amp=0.25, floor=-0.01)
    rubble(m, 6, 0.45, 0.8, 0.05, 0.1, '#1c3a36', '#7fd8c2', mat='srfw_crystal')


@prop('ice_spike')
def _(m):
    c = ('#2f6f9e', '#7cbcdc', '#e2f4fc')
    for b, d, h, r in (((0, 0, 0), (0.06, 0, 1), 2.7, 0.44), ((0.55, 0.12, 0), (0.4, 0.05, 1), 1.7, 0.32), ((-0.45, 0.3, 0), (-0.42, 0.22, 1), 1.45, 0.29), ((0.1, -0.5, 0), (0.05, -0.5, 1), 1.15, 0.25), ((-0.3, -0.35, 0), (-0.2, -0.2, 1), 1.9, 0.24), ((0.4, 0.55, 0), (0.35, 0.6, 1), 0.9, 0.2)):
        shard(m, b, d, h, r, *c, seg=6, mat='srfw_ice', skew=0.2)
    for x, y, r in ((0.1, -0.2, 0.95), (-0.5, 0.35, 0.6), (0.6, 0.35, 0.6)):
        m.lump((x, y, 0), (r, r * 0.85, 0.2), SNOW[0], mat='srfw_snow', top=SNOW[1], sub=2, amp=0.14, floor=-0.03, ao=True)


@prop('ice_chunk')
def _(m):
    c = ('#2f6f9e', '#78b8da', '#d8f0fa')
    me, ax = sculpt([((0, 0, 0.35), (1.0, 0.78, 0.62), 11), ((0.75, 0.32, 0.18), (0.55, 0.5, 0.42), 9), ((-0.7, -0.3, 0.1), (0.4, 0.4, 0.3), 8)], 41, 520, 0.05, rough=0.012, cracks=3)
    def paint(p, n, o, e):
        q = mix(c[0], c[1], smooth(-0.1, 0.55, p.z) * 0.6 + 0.4 * max(0, n.z)); q = mix(q, c[2], smooth(0.05, 0.35, e) * 0.85); q = mix(q, SNOW[1], 0.85 * smooth(0.8, 1.0, n.z + 0.25 * n3(p, 2.4, 3))); return mul(q, 0.55 + 0.5 * o)
    m.mesh(me, paint, 'srfw_ice', crease=24)
    for x, y, r in ((0.5, -0.5, 0.42), (-0.55, 0.45, 0.5)):
        m.lump((x, y, 0), (r, r * 0.8, 0.13), SNOW[0], mat='srfw_snow', top=SNOW[1], amp=0.12, floor=-0.03)


@prop('snow_drift')
def _(m):
    # a wind-carved drift: a long tail, a sharp crest, blue in the lee
    N, M = 13, 9; ids = []; P = {}
    for i in range(N):
        for j in range(M):
            u, v = i / (N - 1) * 2 - 1, j / (M - 1) * 2 - 1; k = max(0, 1 - (abs(u) ** 2.2 + abs(v) ** 2.2)); crest = 0.25 * math.sin(u * 2.2 + 0.4); side = v - crest
            z = 0.5 * k ** 0.6 * (math.exp(-(side / 0.55) ** 2) if side > 0 else math.exp(-(side / 0.26) ** 2)) + 0.03 * n3((u * 2, v * 2, 0), 1.7, 3) * k; P[i, j] = Vector((u * 1.7, v * 1.15, z - (0.05 if k <= 0.02 else 0)))
    for i in range(N):
        for j in range(M):
            a, b = P[min(N - 1, i + 1), j] - P[max(0, i - 1), j], P[i, min(M - 1, j + 1)] - P[i, max(0, j - 1)]; n = a.cross(b).normalized(); ids.append(m.vert('srfw_snow', P[i, j], n, mix(mix('#6f92bd', SNOW[1], smooth(0.35, 0.97, n.z + 0.35 * n.x) * 0.85 + 0.25 * smooth(0.12, 0.45, P[i, j].z)), SNOW[0], 0.35 * smooth(0.1, 0.0, P[i, j].z))))
    for i in range(N - 1):
        for j in range(M - 1):
            m.quad('srfw_snow', ids[i * M + j], ids[(i + 1) * M + j], ids[(i + 1) * M + j + 1], ids[i * M + j + 1])
    for a, r in ((0.5, 1.2), (2.4, 1.0), (4.6, 0.95)):
        m.lump((math.cos(a) * r, math.sin(a) * r * 0.7, 0.03), (0.13, 0.1, 0.09), SNOW[0], mat='srfw_snow', top=SNOW[1], amp=0.12)


@prop('salt_crystal')
def _(m):
    # cubes, stepped like the real thing, half sunk in a crust
    def cube(c, s, rot, step=True):
        with m.at(c, rot=rot):
            for off, k in (((0, 0, 0), 1.0),) + ((((0.34, 0.3, 0.34), 0.52), ((-0.42, 0.12, 0.2), 0.45)) if step else ()):
                h = s * k / 2; o = Vector(off) * s
                b = h * 0.12
                for ax in range(3):
                    for sg in (1, -1):
                        n = Vector([sg if q == ax else 0 for q in range(3)]); u = Vector([1 if q == (ax + 1) % 3 else 0 for q in range(3)]); v = n.cross(u); f = m.rnd.uniform(0.9, 1.04)
                        q = [o + n * h + u * (h - b) * a + v * (h - b) * w for a, w in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; cc = lambda p: mul(mix('#b07f72', '#eedcd0', smooth(-0.7, 0.75, (p - o).z / h * 0.6 + 0.35 * n.z)), f)
                        inner = m.vert('srfw_crystal', o + n * (h - b * 0.5), n, mul(mix('#a87a70', '#dcc0b2', 0.5 + 0.5 * n.z), f)); ids = [m.vert('srfw_crystal', p, n, cc(p)) for p in q]                    # hopper faces: a shallow dish
                        for i in range(4):
                            m.tri('srfw_crystal', ids[i], ids[(i + 1) % 4], inner)
                        for i in range(4):                                       # bevels
                            a, w = q[i], q[(i + 1) % 4]; out = ((a + w) / 2 - o - n * h).normalized(); bn = (n + out).normalized(); e0, e1 = a + out * b / 2 - n * b / 2, w + out * b / 2 - n * b / 2
                            m.quad('srfw_crystal', *[m.vert('srfw_crystal', p, bn, '#f6e8de') for p in (a, e0, e1, w)])
    cube((0, 0, 0.24), 0.56, (12, 8, 10)); cube((0.5, 0.18, 0.13), 0.34, (-8, 14, 40)); cube((-0.4, 0.3, 0.11), 0.3, (10, -12, -20), False); cube((0.1, -0.46, 0.09), 0.24, (6, 10, 60), False); cube((-0.45, -0.25, 0.06), 0.17, (0, 14, 30), False)
    m.lump((0, 0, -0.01), (0.85, 0.75, 0.07), '#cdbda6', mat='srfw_sand' if False else 'srfw_stone_smooth', top='#f4ecdc', sub=2, amp=0.2, floor=-0.03)


# ---------------------------------------------------------------- rock
STONE = dict(deep='#4c4a4c', mid='#8b877e', lit='#c0bbab', bed='#a49a86', warm='#a08a6c', lichen='#c8b86a', moss='#5f7a34', moss2='#8fa648')


def stone(m, ax, step, moss=0.0, col=STONE, h=1.0, lichen=0.25, seed=0, damp=True):
    """Beds of slightly different stone, dark in cracks, worn light on edges, damp at the foot, lichen and moss on top."""
    def paint(p, n, o, e):
        b = p.dot(ax) + 0.12 * n3(p, 0.9, seed); q0 = random.Random(math.floor(b / step) * 13 + seed).random()
        q = mix(col['mid'], col['bed'], q0 * 0.8); q = mix(q, col['warm'], 0.45 * smooth(0.05, 0.5, n3(p, 0.8, seed + 20))); q = mix(q, col['lit'], 0.5 * smooth(0.25, 0.95, n.z))
        q = mix(q, col['deep'], 0.75 * smooth(0.03, 0.22, -e)); q = mix(q, col['lit'], 0.85 * smooth(0.06, 0.3, e))
        if damp:
            q = mix(q, mul(col['deep'], (0.9, 0.95, 0.9)), 0.6 * (1 - smooth(0.0, 0.3 * h, p.z)))
        q = mix(q, col['lichen'], lichen * smooth(0.32, 0.5, n3(p, 2.7, seed + 31)) * smooth(0.0, 0.4, n.z))
        if moss:
            s = n.z * 0.9 + 0.5 * n3(p, 1.5, seed + 40) + 0.25 * n3(p, 5, seed + 41) + 0.1 * (0.5 - min(0.5, p.z / h))
            q = mix(q, mix(col['moss'], col['moss2'], 0.5 + n3(p, 3.3, 5) + 0.5 * e), smooth(1.02 - moss, 1.12 - moss, s))
        return mul(q, 0.4 + 0.64 * o)
    return paint


def boulder(m, chunks, seed, tris, voxel, moss=0.0, col=STONE, step=0.3, bed=0.03, cracks=2, h=1.0, mat='srfw_stone_smooth', lichen=0.25, crease=34, **k):
    me, ax = sculpt(chunks, seed, tris, voxel, bed=bed, step=step, cracks=cracks, **k); m.mesh(me, stone(m, ax, step, moss, col, h, lichen, seed), mat, crease=crease)


def weeds(m, spots, dark='#46702c', light='#a4c454', cell='grass', s=0.42):
    for x, y, k in spots:
        a0 = m.rnd.random() * 3
        for i in range(2):
            a = a0 + i * 1.7; n = Vector((math.cos(a), math.sin(a), 0.35)).normalized()
            m.card((x, y, -0.03), n, UP, s * k * 1.15, s * k, cell, lambda u, v: mul(mix(dark, light, v), 0.7 + 0.35 * v), base=True, norm=(UP + n * 0.3).normalized())


@prop('rock_s')
def _(m): boulder(m, [((0, 0, 0.2), (0.6, 0.48, 0.42), 9), ((0.33, 0.14, 0.08), (0.28, 0.26, 0.24), 7)], 3, 230, 0.035, moss=0.12, step=0.13, bed=0.012, cracks=0, h=0.5, rough=0.015)


@prop('rock_m')
def _(m):
    boulder(m, [((0, 0, 0.45), (1.05, 0.88, 0.8), 13), ((0.82, 0.3, 0.2), (0.5, 0.48, 0.42), 9), ((-0.75, -0.42, 0.12), (0.36, 0.34, 0.3), 8)], 8, 760, 0.05, moss=0.22, step=0.24, bed=0.035, h=1.2)


@prop('rock_l')
def _(m):
    boulder(m, [((0, 0, 0.85), (1.72, 1.42, 1.4), 15), ((0.35, 0.3, 1.7), (1.0, 0.85, 0.65), 11), ((1.35, 0.5, 0.35), (0.9, 0.85, 0.75), 11), ((-1.3, -0.45, 0.2), (0.62, 0.6, 0.55), 9), ((0.5, -1.25, 0.1), (0.5, 0.42, 0.4), 8)], 21, 1500, 0.075, moss=0.24, step=0.34, bed=0.07, cracks=3, h=2.4)


@prop('rock_mossy')
def _(m):
    boulder(m, [((0, 0, 0.5), (1.18, 0.98, 0.86), 12), ((0.75, -0.45, 0.18), (0.45, 0.42, 0.4), 8), ((-0.72, 0.42, 0.25), (0.5, 0.46, 0.46), 9)], 34, 720, 0.05, moss=0.72, step=0.26, bed=0.03, h=1.3, lichen=0.1, col={**STONE, 'mid': '#7c7a72', 'lit': '#a8a698'})
    for x, y, s in ((0.95, 0.35, 0.8), (-0.35, -1.0, 0.7)):
        for k in range(4):
            a = m.rnd.random() * TAU; o = Vector((math.cos(a), math.sin(a), 0)); m.card((x, y, 0.0), (UP - o * 0.5).normalized(), (o + UP * 0.8).normalized(), 0.3 * s, 0.72 * s, 'fern', lambda u, v: mul(mix('#2f5230', '#7f9f4c', v), 0.75 + 0.3 * v), base=True, seg=2, droop=0.2 * s, norm=(UP + o * 0.4).normalized())


@prop('rock_snow')
def _(m):
    boulder(m, [((0, 0, 0.45), (1.05, 0.9, 0.82), 13), ((0.8, 0.3, 0.2), (0.5, 0.46, 0.42), 9), ((-0.6, -0.5, 0.12), (0.4, 0.36, 0.3), 8)], 47, 620, 0.055, step=0.24, bed=0.035, h=1.2, lichen=0.0, col=dict(deep='#3d4654', mid='#76808e', lit='#b4c0cc', bed='#8a94a0', warm='#7c7a80', lichen='#ffffff', moss='#ffffff', moss2='#ffffff'))
    for c, r in (((0.02, 0.02, 1.1), (0.8, 0.68, 0.2)), ((0.8, 0.32, 0.55), (0.42, 0.38, 0.12)), ((0.5, -0.75, 0.0), (0.6, 0.35, 0.14)), ((-0.85, 0.4, 0.0), (0.5, 0.5, 0.18))):
        m.lump(c, r, SNOW[0], mat='srfw_snow', top=SNOW[1], sub=2, amp=0.13, floor=-0.03 if c[2] < 0.1 else None)


@prop('rock_spire')
def _(m):
    # a stack of red and cream beds, capped with harder stone: a till receipt a mile deep
    red = dict(deep='#5a2a20', mid='#b4623a', lit='#f0b078', bed='#e0a468', warm='#8e4430', lichen='#f4d8a0', moss='#8a8a3a', moss2='#a8a44a')
    boulder(m, [((-0.1, 0.05, 0.6), (1.72, 1.5, 0.95), 13), ((-0.45, 0.15, 1.9), (1.0, 1.1, 1.3), 13), ((-0.62, 0.2, 3.3), (0.72, 0.85, 1.3), 13), ((-0.4, 0.15, 4.62), (1.25, 0.85, 0.3), 12), ((-0.9, 0.3, 5.12), (0.5, 0.55, 0.34), 10), ((0.95, -0.15, 1.5), (0.72, 0.8, 1.35), 13), ((1.02, -0.2, 2.75), (0.85, 0.66, 0.24), 11), ((0.5, -1.35, 0.15), (0.7, 0.42, 0.42), 9)], 55, 1900, 0.085, step=0.36, bed=0.13, cracks=2, h=3.0, col=red, lichen=0.12, tilt=(0.07, 0.04), rough=0.04)


@prop('cliff')
def _(m):
    boulder(m, [((0, 0, 1.6), (4.9, 3.0, 3.6), 15), ((0.6, 0.3, 4.2), (3.2, 2.3, 2.0), 12), ((3.7, 0.8, 0.8), (2.6, 2.1, 2.4), 12), ((-3.8, 0.4, 0.6), (2.3, 1.9, 2.1), 12), ((1.6, -2.2, 0.2), (1.6, 1.2, 1.2), 10)], 66, 2350, 0.19, moss=0.2, step=0.85, bed=0.26, cracks=4, h=5.0, rough=0.09)


@prop('slag_heap')
def _(m):
    slag = dict(deep='#1a1614', mid='#3f3834', lit='#857a72', bed='#544840', warm='#5a3226', lichen='#a8683a', moss='#000000', moss2='#000000')
    boulder(m, [((0, 0, 0.3), (1.75, 1.45, 0.95), 7), ((0.2, 0.1, 0.85), (0.95, 0.9, 0.5), 8), ((1.25, 0.45, 0.15), (0.9, 0.75, 0.5), 8), ((-1.15, -0.5, 0.1), (0.8, 0.7, 0.45), 8)], 71, 900, 0.07, step=0.3, bed=0.02, cracks=3, h=1.3, col=slag, lichen=0.5, rough=0.09, crease=26)
    for x, y, z, a in ((0.35, -1.05, 0.62, 0.3), (-0.75, -0.75, 0.68, 1.4), (1.05, -0.35, 0.62, 2.2), (0.1, -0.35, 1.2, 0.9)):                    # still hot
        prev = None; s = Vector((math.cos(a), math.sin(a), 0)); n = Vector((x * 0.4, y * 0.5 - 0.3, 1)).normalized()
        for i in range(6):
            t = i / 5 - 0.5; q = Vector((x, y, z)) + s * t * 0.75 + s.cross(UP) * 0.08 * math.sin(i * 2.1) + UP * (0.06 - 0.35 * t * t); w = 0.05 * (1 - (2 * t) ** 2) + 0.008; sd = n.cross(s).normalized() * w
            cur = (m.vert('glow_fire', q - sd, n, '#ffffff'), m.vert('glow_fire', q + sd, n, '#ffffff'))
            if prev:
                m.quad('glow_fire', prev[0], cur[0], cur[1], prev[1])
            prev = cur
    rubble(m, 8, 1.5, 2.0, 0.09, 0.2, '#2a2422', '#6e625a')


@prop('pebbles')
def _(m):
    for k in range(9):
        a, r, s = m.rnd.uniform(0, TAU), m.rnd.uniform(0.05, 0.52), m.rnd.uniform(0.045, 0.14); c = m.rnd.choice(('#7d786e', '#968c7c', '#67646a', '#a89478'))
        m.lump((math.cos(a) * r, math.sin(a) * r, s * 0.3), (s * 1.25, s, s * 0.62), mul(c, 0.72), mat='srfw_stone_smooth', top=mul(c, 1.25), amp=0.16, rot=Quaternion((0, 0, 1), a * 3))


# ---------------------------------------------------------------- wood on the ground
def rings(m, c, d, r, n=9, seg=14):
    """A sawn end: rings, a crack, and the price per kilo in the middle ring."""
    d = Vector(d).normalized(); x = d.orthogonal().normalized(); y = d.cross(x); c = Vector(c); cols = ['#8a5f3a', '#d8b27a', '#b88850', '#e4c48e', '#c0935a', '#e8cc98', '#a87846']; last = None
    for j in range(7):
        q = 1 - j / 6.6; row = []
        for k in range(seg):
            a = TAU * k / seg; w = 1 + 0.07 * n3((math.cos(a), math.sin(a), 1), 1.5, m.seed); cc = mul(cols[j], 0.55 if k == 4 and j < 5 else m.rnd.uniform(0.95, 1.05)); row.append(m.vert('env', c + d * (0.012 * (j > 0)) + (x * math.cos(a) + y * math.sin(a)) * r * q * w, d, cc))
        if last:
            for k in range(seg):
                m.quad('env', last[k], last[(k + 1) % seg], row[(k + 1) % seg], row[k])
        last = row
    mid = m.vert('env', c + d * 0.012, d, '#7a5230')
    for k in range(seg):
        m.tri('env', last[k], last[(k + 1) % seg], mid)


@prop('stump')
def _(m):
    c = '#735440'; pt = bark(m, c, 1.6, mossy=0.9)
    m.tube([(0, 0, -0.08), (0, 0, 0.12), (0.005, 0, 0.32), (0.01, 0, 0.5)], lambda t: 0.37 * (1 + 0.5 * max(0, 1 - t * 2.2) ** 1.5), c, seg=14, lobes=5, lobe=0.3, paint=pt, cap=False, solid=True)
    rings(m, (0.01, 0, 0.5), (0.03, 0, 1), 0.375)
    for k in range(5):
        a = TAU * k / 5 + 0.3; o = Vector((math.cos(a), math.sin(a), 0)); s = Vector((-o.y, o.x, 0)) * m.rnd.uniform(-0.16, 0.16)
        m.tube([o * 0.3 + UP * 0.24, o * 0.52 + UP * 0.1 + s * 0.4, o * 0.8 - UP * 0.05 + s], (0.12, 0.03), c, seg=5, paint=pt, cap=False)
    for x, y, z, s in ((0.36, -0.2, 0.3, 0.13), (0.3, -0.28, 0.2, 0.1), (0.4, -0.06, 0.2, 0.09)):                                             # bracket fungus
        m.lump((x, y, z), (s, s, s * 0.32), '#b8763a', mat='srfw_mushroom_cap', top='#f0cc88', amp=0.08)
    weeds(m, ((-0.45, 0.25, 0.7), (0.2, 0.5, 0.6)))


@prop('log')
def _(m):
    c = '#6f5240'; pt = bark(m, c, 0.9, mossy=0.0)

    def paint(p, n, t, cc):
        q = pt(p, n, t, cc); q = mul(q, 0.55 + 0.6 * smooth(-0.6, 0.7, n.z)); s = n.z + 0.5 * n3(p, 1.6, 9); return mix(q, mix('#54702e', '#92aa48', 0.5 + n3(p, 4, 2)), smooth(0.72, 0.95, s) * smooth(-0.95, -0.4, p.x) * 0.95)
    m.tube([(-1.22, 0.02, 0.26), (-0.6, 0, 0.28), (0, 0.03, 0.28), (0.6, 0, 0.29), (1.22, -0.03, 0.27)], (0.29, 0.25), c, seg=12, paint=paint, cap=False, solid=True)
    rings(m, (-1.225, 0.02, 0.26), (-1, 0, 0), 0.29); rings(m, (1.225, -0.03, 0.27), (1, 0, 0), 0.25)
    m.tube([(-0.45, 0.12, 0.45), (-0.5, 0.3, 0.66), (-0.52, 0.36, 0.74)], (0.085, 0.06), c, seg=6, paint=pt); m.tube([(0.55, -0.16, 0.4), (0.62, -0.42, 0.5)], (0.06, 0.03), c, seg=5, paint=pt)
    for x, s in ((0.12, 0.7), (0.26, 0.5), (0.0, 0.42)):
        with m.at((x, 0.06 + s * 0.06, 0.53)):
            baby(m, 0, 0, s * 0.8, ('#a04a28', '#e89a58'), None)
    for x, y, a in ((0.75, 0.2, 1.2), (-0.85, -0.24, 4.3), (0.3, -0.3, 5.0)):
        for k in range(3):
            b = a + (k - 1) * 0.6; o = Vector((math.cos(b), math.sin(b), 0)); m.card((x, y, 0.02), (UP - o * 0.5).normalized(), (o + UP * 0.9).normalized(), 0.24, 0.55, 'fern', lambda u, v: mul(mix('#2f5230', '#7f9f4c', v), 0.75 + 0.3 * v), base=True, seg=2, droop=0.16, norm=(UP + o * 0.4).normalized())


@prop('mound')
def _(m):
    # a barrow: a turf dome with a kerb of stones and a dry-stone door, a red CLOSED bar across it
    N, R = 26, 8; rows = []

    def z_at(r):
        return 1.95 * (1 - r ** 2.3) ** 0.8 if r < 1 else 0.0
    for j in range(R + 1):
        r = j / R; row = []
        for k in range(N):
            a = TAU * k / N; w = 1 + 0.05 * n3((math.cos(a), math.sin(a), 0), 1.6, 3); x, y = math.cos(a) * r * 4.0 * w, math.sin(a) * r * 3.35 * w; e = 0.03; sl = (z_at(min(0.999, r + e)) - z_at(max(0, r - e))) / (2 * e * 3.6); n = Vector((-sl * math.cos(a), -sl * math.sin(a), 1)).normalized(); z = z_at(r) + 0.08 * n3((x, y, 0), 0.9, 4) - (0.12 if j == R else 0)
            g = n3((x, y, 0), 0.8, 9); c = mix('#4c7434', '#94ae50', 0.45 + 0.45 * n.z * n.z - 0.25 + 0.6 * g); c = mix(c, '#c8b45c', 0.35 * smooth(0.2, 0.6, n3((x, y, 1), 1.6, 12))); row.append(m.vert('srfw_moss', (x, y, z), n, mul(c, 0.68 + 0.36 * smooth(0, 1.0, z))))
        rows.append(row)
    for j in range(R):
        for k in range(N):
            m.quad('srfw_moss', rows[j][k], rows[j + 1][k], rows[j + 1][(k + 1) % N], rows[j][(k + 1) % N])
    pt = stone(m, Vector((0, 0, 1)), 0.4, moss=0.3, h=1.4)
    def slab(c, s, rot, seed):
        me, ax = sculpt([((0, 0, 0), (s[0], s[1], s[2]), 0)], seed, 90, max(s) / 9, bed=0.0, cracks=1, rough=0.02, floor=-9) if False else (None, None)
        with m.at(c, rot=rot):
            for ax in range(3):
                for sg in (1, -1):
                    n = Vector([sg if q == ax else 0 for q in range(3)]); u = Vector([1 if q == (ax + 1) % 3 else 0 for q in range(3)]); v = n.cross(u); S = Vector(s) / 2; b = 0.05
                    P = [Vector([n[i] * S[i] + u[i] * (S[i] - b) * a + v[i] * (S[i] - b) * w for i in range(3)]) for a, w in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; ids = [m.vert('srfw_stone_rubble', p, n, pt(p + Vector(c), n, 0.85, 0)) for p in P]; m.quad('srfw_stone_rubble', *ids)
                    for i in range(4):
                        a, w = P[i], P[(i + 1) % 4]; mid = (a + w) / 2 - Vector([n[q] * S[q] for q in range(3)]); out = Vector([(1 if mid[q] > 0 else -1) if abs(abs(mid[q]) - (S[q] - b)) < 1e-4 else 0 for q in range(3)]); bn = (n + out).normalized()
                        m.quad('srfw_stone_rubble', *[m.vert('srfw_stone_rubble', p, bn, pt(p + Vector(c), bn, 1.0, 0.3)) for p in (a, a + out * b / 2 - n * b / 2, w + out * b / 2 - n * b / 2, w)])
    for sx in (-1, 1):
        slab((sx * 0.85, -3.05, 0.42), (0.56, 0.62, 0.86), (0, 0, sx * 7), 1); slab((sx * 0.82, -3.02, 1.12), (0.5, 0.56, 0.6), (0, 0, -sx * 5), 2); slab((sx * 1.4, -2.9, 0.3), (0.55, 0.6, 0.62), (0, 0, sx * 20), 3)
    slab((0, -3.05, 1.62), (2.35, 0.72, 0.44), (0, 3, 1), 4)
    ids = [m.vert('env', p, (0, -1, 0), c) for p, c in (((-0.62, -2.98, -0.02), '#1c1620'), ((0.62, -2.98, -0.02), '#1c1620'), ((0.62, -2.98, 1.42), '#0b080d'), ((-0.62, -2.98, 1.42), '#0b080d'))]; m.quad('env', *ids)
    m.tube([(-0.8, -3.36, 0.8), (0.8, -3.38, 0.94)], (0.05, 0.05), '#b83a2c', seg=6, mat='env', paint=lambda p, n, t, c: mul('#efe3c4' if int((t * 6)) % 2 else '#b83a2c', 0.75 + 0.25 * n.z))
    for k in range(13):
        a = TAU * (k + 0.5) / 13
        if abs(((a - 1.5 * math.pi + math.pi) % TAU) - math.pi) < 0.42:
            continue
        s = m.rnd.uniform(0.28, 0.46); m.lump((math.cos(a) * 3.95, math.sin(a) * 3.32, 0.12), (s * 1.15, s * 0.9, s), '#5a5650', mat='srfw_stone_smooth', top='#a8a496', amp=0.24, rot=Quaternion((0, 0, 1), a))
    weeds(m, [(math.cos(a) * r * 3.9, math.sin(a) * r * 3.2, 0) for a, r in ()])
    for k in range(15):
        a = k * 2.4; r = 0.2 + 0.68 * ((k * 0.37) % 1); x, y = math.cos(a) * r * 3.9, math.sin(a) * r * 3.2; z = z_at(r); b = m.rnd.random() * 6
        for i in range(2):
            o = Vector((math.cos(b + i * 1.6), math.sin(b + i * 1.6), 0.3)).normalized(); m.card((x, y, z - 0.06), o, UP, 0.5, 0.36, 'grass', lambda u, v: mul(mix('#4c7434', '#a8bc58', v), 0.75 + 0.3 * v), base=True, norm=UP)


# ---------------------------------------------------------------- bushes
def bush(m, masses, cell, dark, mid, light, size, **k):
    m.crown(masses, cell, dark, mid, light, size=size, sub=1, **k)


@prop('bush')
def _(m): bush(m, [((0, 0, 0.42), (0.56, 0.52, 0.36)), ((0.52, 0.22, 0.32), (0.4, 0.38, 0.28)), ((-0.45, 0.28, 0.33), (0.4, 0.38, 0.28)), ((-0.1, -0.48, 0.3), (0.42, 0.36, 0.26))], 'round', '#204620', '#4c8436', '#a8cc5c', 0.5, density=0.9, below=-0.35, stray=0.16)


@prop('bush_flower')
def _(m):
    ms = [((0, 0, 0.4), (0.52, 0.5, 0.34)), ((0.48, -0.16, 0.3), (0.38, 0.36, 0.26)), ((-0.42, 0.24, 0.3), (0.38, 0.36, 0.26))]
    bush(m, ms, 'apple', '#24502c', '#4a8a3e', '#a4cc60', 0.46, density=0.85, below=-0.35, stray=0.1)
    for k in range(17):
        c, r = ms[k % 3]; a = k * 2.4; z = m.rnd.uniform(0.15, 0.98); q = math.sqrt(1 - z * z); d = Vector((math.cos(a) * q, math.sin(a) * q, z)); p = Vector([c[i] + d[i] * r[i] * 1.12 for i in range(3)]); s = m.rnd.uniform(0.15, 0.22); col = ('#e8aabf', '#e07a9e', '#e6d3bc')[k % 3]
        m.card(p + d * 0.03, (d + UP * 0.5).normalized(), Vector((math.cos(k), math.sin(k), 0.1)), s, s, 'petal', col, sub=(1, 0, 1, 2)[k % 4], norm=(d + UP).normalized())


@prop('bush_dry')
def _(m):
    # tumbleweed: a cage of pale twigs over dry grass, no leaves
    for k in range(26):
        a = TAU * k / 15 + m.rnd.uniform(-0.2, 0.2); o = Vector((math.cos(a), math.sin(a), 0)); L = m.rnd.uniform(0.5, 0.72) * (1 if k < 15 else 0.85); lean = m.rnd.uniform(0.35, 1.0) if k < 15 else m.rnd.uniform(0.0, 0.3); w = m.rnd.uniform(0.5, 0.7)
        m.card(o * 0.03 - UP * 0.04, (o * 0.8 - UP * 0.5 + Vector((-o.y, o.x, 0)) * m.rnd.uniform(-0.7, 0.7)).normalized(), (UP + o * lean).normalized(), w, L, 'twig', lambda u, v: mul(mix('#6a5238', '#d4b888', v), 0.8 + 0.35 * v), base=True, norm=(UP + o * 0.4).normalized(), flip=k % 2 == 0)
    for k in range(7):
        a = k * 2.4; o = Vector((math.cos(a), math.sin(a), 0)); m.card(o * m.rnd.uniform(0.05, 0.3) - UP * 0.03, (o + UP * 0.3).normalized(), UP, 0.42, 0.34, 'grass', lambda u, v: mul(mix('#7a6a3a', '#d6c27a', v), 0.8 + 0.3 * v), base=True, norm=(UP + o * 0.3).normalized())


@prop('hedge')
def _(m):
    # clipped, but not lately
    m.crown([((-0.62, 0, 0.5), (0.52, 0.36, 0.46)), ((0.0, 0.02, 0.52), (0.55, 0.38, 0.48)), ((0.62, 0, 0.5), (0.52, 0.36, 0.46))], 'round', '#1c4022', '#3d7434', '#93bc54', size=0.42, density=1.15, core=0.86, sub=1, below=-0.9, stray=0.06, tilt=0.35)


@prop('fern')
def _(m):
    for k in range(11):
        a = k * 2.39996; o = Vector((math.cos(a), math.sin(a), 0)); inner = k > 7; L = m.rnd.uniform(0.4, 0.5) if inner else m.rnd.uniform(0.62, 0.85); rise = 1.5 if inner else m.rnd.uniform(0.55, 0.95)
        m.card(o * 0.03, (UP - o * 0.55).normalized(), (o + UP * rise).normalized(), L * 0.46, L, 'fern', lambda u, v, q=m.rnd.uniform(0.88, 1.12): mul(mix('#2f5230', '#86a850', v), q * (0.62 + 0.45 * v)), base=True, seg=3, droop=L * (0.36 if not inner else 0.12), norm=(UP + o * 0.45).normalized(), flip=k % 2 == 0)
    m.tube([(0.02, 0, 0), (0.03, 0.01, 0.2), (0.08, 0.02, 0.27), (0.1, 0.02, 0.22)], (0.02, 0.012), '#a8c060', seg=4, mat='env', cap=True)                 # a fiddlehead


@prop('reeds')
def _(m):
    for k in range(6):
        a = TAU * k / 6 + 0.3; o = Vector((math.cos(a), math.sin(a), 0)); m.card(o * 0.1 - UP * 0.05, (o + UP * 0.1).normalized(), (UP + o * 0.12).normalized(), 0.62, m.rnd.uniform(0.8, 1.02), 'reed', lambda u, v, q=m.rnd.uniform(0.9, 1.1): mul(mix('#46602c', '#b4c468', v), q * (0.66 + 0.4 * v)), base=True, seg=2, droop=0.05, norm=(UP + o * 0.5).normalized(), flip=k % 2 == 0)
    for k in range(5):
        a, r, h = m.rnd.uniform(0, TAU), m.rnd.uniform(0.04, 0.24), m.rnd.uniform(0.82, 1.1); x, y = math.cos(a) * r, math.sin(a) * r; dx, dy = m.rnd.uniform(-0.08, 0.08), m.rnd.uniform(-0.08, 0.08)
        m.tube([(x, y, -0.03), (x + dx * 0.5, y + dy * 0.5, h * 0.6), (x + dx, y + dy, h)], (0.013, 0.009), '#8fa050', seg=3, mat='env', cap=False)
        m.tube([(x + dx * 0.78, y + dy * 0.78, h - 0.25), (x + dx * 0.8, y + dy * 0.8, h - 0.23), (x + dx * 0.95, y + dy * 0.95, h - 0.06), (x + dx, y + dy, h - 0.03)], lambda t: 0.034 if 0.08 < t < 0.95 else 0.014, '#6e4428', seg=6, mat='env', paint=lambda p, n, t, c: mul(mix('#54301c', '#a8703e', t), 0.85 + 0.25 * n.z))


@prop('grass')
def _(m):
    for k in range(4):
        a = TAU * k / 4 + 0.3; o = Vector((math.cos(a), math.sin(a), 0)); m.card(o * 0.04, (o + UP * 0.2).normalized(), (UP + o * 0.35).normalized(), 0.46, 0.4, 'grass', lambda u, v: mul(mix('#3f7230', '#b0d060', v), 0.66 + 0.4 * v), base=True, seg=2, droop=0.03, norm=(UP + o * 0.3).normalized())


@prop('grass_tall')
def _(m):
    # the steppe's seeding grass, in a wide clump: broad, not high (nothing may hide in it)
    for k in range(9):
        a = k * 2.39996; r = 0.06 + 0.05 * k; o = Vector((math.cos(a), math.sin(a), 0)); m.card(o * r * 0.8 - UP * 0.03, (o + UP * 0.15).normalized(), (UP + o * 0.4).normalized(), 0.62, m.rnd.uniform(0.5, 0.68), 'seed' if k % 3 else 'grass', lambda u, v, q=m.rnd.uniform(0.9, 1.1): mul(mix('#6e7636', '#cdb35c', v), q * (0.68 + 0.4 * v)), base=True, seg=2, droop=0.06, norm=(UP + o * 0.35).normalized(), flip=k % 2 == 0)


@prop('wheat')
def _(m):
    for k in range(9):
        a = k * 2.39996; r = 0.05 + 0.045 * k; o = Vector((math.cos(a), math.sin(a), 0)); m.card(o * r * 0.8 - UP * 0.03, (o + UP * 0.15).normalized(), (UP + o * 0.2).normalized(), 0.6, m.rnd.uniform(0.52, 0.64), 'wheat', lambda u, v, q=m.rnd.uniform(0.92, 1.1): mul(mix('#8a6428', '#dba83e', v), q * (0.66 + 0.42 * v)), base=True, seg=2, droop=0.03, norm=(UP + o * 0.3).normalized(), flip=k % 2 == 0)


@prop('flowers')
def _(m):
    # white petals take the colour the scatter gives them; leaves and stems stay green
    for k in range(4):
        a = TAU * k / 4 + 0.6; o = Vector((math.cos(a), math.sin(a), 0)); m.card(o * 0.07, (o + UP * 0.25).normalized(), (UP + o * 0.4).normalized(), 0.34, 0.28, 'sprig', lambda u, v: mul(mix('#356a2c', '#8cbc4a', v), 0.72 + 0.35 * v), mat='fol_petal', base=True, norm=(UP + o * 0.3).normalized())
    for k in range(8):
        a = k * 2.39996; r = 0.06 + 0.032 * k; h = m.rnd.uniform(0.2, 0.36); o = Vector((math.cos(a), math.sin(a), 0)); p = o * r + UP * h; s = m.rnd.uniform(0.11, 0.16); sd = Vector((-o.y, o.x, 0)) * 0.006
        ids = [m.vert('fol_petal', q, UP, '#4f8a38', uvm) for q, uvm in ((o * r * 0.5 - sd, MASS), (o * r * 0.5 + sd, MASS), (p + sd - UP * 0.01, MASS), (p - sd - UP * 0.01, MASS))]; m.quad('fol_petal', *ids)
        m.card(p, (UP + o * 0.35 + Vector((m.rnd.uniform(-0.2, 0.2), m.rnd.uniform(-0.2, 0.2), 0))).normalized(), o, s, s, 'petal', '#d6d2cc', mat='fol_petal', sub=(0, 2, 0, 1)[k % 4], norm=(UP + o * 0.2).normalized())


MASS = (0.625, 0.875)


@prop('mushrooms')
def _(m):
    for x, y, s in ((0, 0, 1.0), (0.24, 0.1, 0.72), (-0.17, 0.2, 0.56), (0.06, -0.24, 0.64), (-0.24, -0.08, 0.4)):
        baby(m, x, y, s, ('#8e2c22', '#e8683e'), '#fbf0d4' if s > 0.55 else None, seg=10 if s > 0.7 else 8, h=0.24, r=0.15)


@prop('glowshrooms')
def _(m):
    for x, y, s in ((0, 0, 1.0), (0.21, 0.12, 0.72), (-0.19, 0.16, 0.6), (0.07, -0.22, 0.52)):
        with m.at((x, y, 0), rot=(m.rnd.uniform(-12, 12), m.rnd.uniform(-12, 12), 0), s=s):
            m.tube([(0, 0, -0.03), (0.01, 0, 0.14), (0, 0, 0.27)], (0.032, 0.02), '#cfe6de', seg=5, mat='srfw_mushroom_cap', cap=False, paint=lambda p, n, t, c: mul(mix('#5a7a78', '#e4fff6', t), 0.8 + 0.2 * t))
            with m.at((0, 0, 0.27)):
                m.lathe([(0.02, 0.0), (0.13, -0.035)], 9, lambda p, n, a, t: '#ffffff', 'glow_cyan', wob=0.03)
                m.lathe([(0.13, -0.035), (0.14, -0.015), (0.105, 0.06), (0.05, 0.1), (0.002, 0.112)], 9, lambda p, n, a, t: mul(mix('#1f6a80', '#a8f8f0', t), 0.9 + 0.25 * t), 'srfw_mushroom_cap', wob=0.04)
                for k in range(4):
                    a = k * 1.7 + x * 20; m.lump((math.cos(a) * 0.075, math.sin(a) * 0.075, 0.082), (0.018, 0.018, 0.01), '#ffffff', mat='glow_cyan', sub=1, amp=0)


@prop('lilypad')
def _(m):
    for x, y, r, a0 in ((0, 0, 0.36, 0.4), (0.55, 0.26, 0.25, 2.5), (-0.32, 0.5, 0.21, 4.4), (0.3, -0.42, 0.17, 1.2)):
        rim, seg = [], 14; c = m.vert('env_ds', (x, y, 0.028), UP, '#a4c460')
        inner = []
        for k in range(seg + 1):
            a = a0 + 0.22 + (TAU - 0.44) * k / seg; w = 1 + 0.05 * math.sin(k * 2.7); f = 0.86 if k % 2 else 1.1; inner.append(m.vert('env_ds', (x + math.cos(a) * r * 0.55, y + math.sin(a) * r * 0.55, 0.03), UP, mul('#5a9444', f))); rim.append(m.vert('env_ds', (x + math.cos(a) * r * w, y + math.sin(a) * r * w, 0.05), (math.cos(a) * -0.3, math.sin(a) * -0.3, 1), mul('#8fae4c' if k % 2 else '#b0a04a', 0.95)))
        for k in range(seg):
            m.tri('env_ds', c, inner[k], inner[k + 1]); m.quad('env_ds', inner[k], rim[k], rim[k + 1], inner[k + 1])
    for ring, (n, r, z) in enumerate(((8, 0.15, 0.03), (6, 0.1, 0.075))):
        for k in range(n):
            a = TAU * k / n + ring * 0.4; o = Vector((math.cos(a), math.sin(a), 0)); s = Vector((-o.y, o.x, 0)) * 0.034; b = Vector((0.07, 0.03, 0.06))
            m.quad('env_ds', *[m.vert('env_ds', p, (UP + o * 0.2).normalized(), c) for p, c in ((b, '#e890b4'), (b + o * r * 0.55 + s + UP * z * 0.7, '#f8c0d6'), (b + o * r + UP * z * 1.6, '#fff0f6'), (b + o * r * 0.55 - s + UP * z * 0.7, '#f8c0d6'))])
    m.lump((0.07, 0.03, 0.1), 0.03, '#f0b83a', mat='env', top='#ffe27a')


@prop('bones')
def _(m):
    def bone(p, n, t, c): return mul(mix('#8e8064', '#f4ecd6', smooth(0.0, 0.3, p.z) * 0.6 + 0.4 * max(0, n.z)), 0.8 + 0.25 * max(0, n.z))
    m.tube([(-0.75, 0.36, 0.05), (-0.3, 0.38, 0.08), (0.2, 0.38, 0.08), (0.62, 0.34, 0.07)], (0.05, 0.06), '#e6dfc8', seg=6, mat='srfw_bone', paint=bone)
    for k in range(6):
        x = -0.62 + k * 0.23; h = 0.62 - abs(k - 2.5) * 0.06
        m.tube([(x, 0.38, 0.08), (x + 0.02, 0.24, h * 0.8), (x + 0.03, 0.0, h), (x + 0.02, -0.24, h * 0.72), (x, -0.36 if k != 3 else -0.28, 0.12 if k != 3 else 0.32)], (0.036, 0.016), '#e6dfc8', seg=5, mat='srfw_bone', paint=bone); m.lump((x, 0.38, 0.12), (0.05, 0.05, 0.06), '#c8bc9c', mat='srfw_bone', top='#f4ecd6')
    m.lump((0.92, 0.28, 0.17), (0.24, 0.17, 0.17), '#b0a282', mat='srfw_bone', top='#fbf4e0', sub=2, amp=0.08); m.lump((1.14, 0.24, 0.1), (0.17, 0.11, 0.09), '#a89a78', mat='srfw_bone', top='#f0e6cc', amp=0.06)
    for y in (0.17, 0.35):
        m.lump((1.03, y, 0.23), (0.045, 0.045, 0.05), '#2a2018', mat='srfw_bone', amp=0)
        m.tube([(0.86, y + (y - 0.27) * 0.7, 0.28), (0.8, y + (y - 0.27) * 2.6, 0.42), (0.95, y + (y - 0.27) * 3.4, 0.55)], (0.045, 0.006), '#d8c8a0', seg=6, mat='srfw_bone', paint=lambda p, n, t, c: mix('#8a7450', '#fff8e4', t))


@prop('shells')
def _(m):
    def scallop(x, y, s, a0, c0, c1):
        with m.at((x, y, 0.012), rot=(0, -14, a0), s=s):
            n = 13; hub = m.vert('env_ds', (-0.1, 0, 0.02), UP, c0); mid, rim = [], []
            for k in range(n):
                a = (k / (n - 1) - 0.5) * 2.5; f = 1 if k % 2 else 0.9; z = 0.0 if k % 2 else 0.014; o = Vector((math.cos(a), math.sin(a), 0)); mid.append(m.vert('env_ds', Vector((-0.1, 0, 0)) + o * 0.13 + UP * (0.055 + z), UP, mul(mix(c0, c1, 0.5), 1.05 if k % 2 == 0 else 0.82))); rim.append(m.vert('env_ds', Vector((-0.1, 0, 0)) + o * 0.24 * f + UP * (0.018 + z), (o + UP).normalized(), mul(c1, 1.05 if k % 2 == 0 else 0.84)))
            for k in range(n - 1):
                m.tri('env_ds', hub, mid[k], mid[k + 1]); m.quad('env_ds', mid[k], rim[k], rim[k + 1], mid[k + 1])
    scallop(0, 0, 1.0, 20, '#c8705a', '#ffe0cc'); scallop(-0.26, 0.3, 0.75, 140, '#b86a88', '#ffd8e4'); scallop(0.36, 0.2, 0.6, 250, '#c89850', '#fff0d0')
    pts, rad = [], []                                                           # a turret shell
    for k in range(7):
        t = k / 6; pts.append((0.12 + 0.24 * t, -0.28 - 0.06 * t, 0.055 * (1 - t) + 0.01))
    m.tube(pts, lambda t: 0.062 * (1 - t) + 0.006 + 0.012 * abs(math.sin(t * 15)), '#f6ead8', seg=8, mat='env', paint=lambda p, n, t, c: mul(mix('#fff4e0', '#d88a6a', 0.5 + 0.5 * math.sin(t * 40)), 0.78 + 0.25 * n.z))


# ---------------------------------------------------------------- coral
@prop('coral_a')
def _(m):
    # staghorn: forks of forks, pale at the tips
    pt = lambda p, n, t, c: mul(mix(mix('#8e2a48', '#e25a70', smooth(0.05, 0.45, p.z)), '#ffd8d0', smooth(0.5, 1.0, p.z)), 0.85 + 0.2 * n.z)

    def grow(p, d, L, r, k):
        w = m.path(p, d, L, n=2, wander=0.16, up=0.25); m.tube(w, (r, r * 0.72), '#d8506a', seg=6 if k else 5, mat='srfw_bone', paint=pt)
        if k:
            for i in range(2 if k > 1 else 2):
                a = m.rnd.random() * TAU; grow(w[-1], (Vector(d).normalized() + Vector((math.cos(a), math.sin(a), 0.4)) * 0.62).normalized(), L * m.rnd.uniform(0.6, 0.85), r * 0.72, k - 1)
    for k in range(6):
        a = TAU * k / 6 + 0.2; grow((math.cos(a) * 0.1, math.sin(a) * 0.1, 0.02), (math.cos(a) * 0.8, math.sin(a) * 0.8, 1), 0.36, 0.062, 2)
    m.lump((0, 0, 0.02), (0.36, 0.32, 0.1), '#8a7a66', mat='srfw_stone_smooth', top='#d8c8a4', amp=0.2, floor=-0.02)


@prop('coral_b')
def _(m):
    # tube sponges in a cluster: like a stack of cones at an ice cream counter
    for k in range(8):
        a = k * 2.39996; r = 0.07 + 0.035 * k; h = m.rnd.uniform(0.34, 0.72) * (1.1 - r); rr = m.rnd.uniform(0.075, 0.11); o = Vector((math.cos(a), math.sin(a), 0)); b = o * r; t = b + o * h * 0.3 + UP * h
        pt = lambda p, n, t, c, q=m.rnd.uniform(0.92, 1.08): mul(mix('#a84a24', '#ffc458', smooth(0.05, 0.6, p.z)), q * (0.82 + 0.2 * n.z))
        m.tube([b - UP * 0.03, b.lerp(t, 0.35), b.lerp(t, 0.7), t], (rr * 0.72, rr), '#e8903a', seg=8, mat='srfw_bone', paint=pt, cap=False); d = (t - b).normalized(); x = d.orthogonal().normalized(); y = d.cross(x); R = []
        for q, z, c in ((1.0, 0.0, '#ffe8a0'), (0.72, 0.012, '#fff2c4'), (0.5, -0.05, '#7a3418')):
            R.append([m.vert('srfw_bone', t + d * z + (x * math.cos(TAU * j / 8) + y * math.sin(TAU * j / 8)) * rr * q, d, c) for j in range(8)])
        for i in range(2):
            for j in range(8):
                m.quad('srfw_bone', R[i][j], R[i][(j + 1) % 8], R[i + 1][(j + 1) % 8], R[i + 1][j])
        e = m.vert('srfw_bone', t - d * 0.07, d, '#3a1810')
        for j in range(8):
            m.tri('srfw_bone', R[2][j], R[2][(j + 1) % 8], e)
    m.lump((0, 0, 0.0), (0.38, 0.34, 0.09), '#8a7a66', mat='srfw_stone_smooth', top='#d8c8a4', amp=0.2, floor=-0.02)


@prop('coral_c')
def _(m):
    # brain coral: a dome with a maze on it, and fans behind
    N, R = 40, 13
    def field(d):
        q = d * 4.3 + Vector((n3(d, 2.2, 3), n3(d, 2.2, 9), n3(d, 2.2, 15))) * 2.4; return math.sin(q.x) * math.cos(q.y) + math.sin(q.y) * math.cos(q.z) + math.sin(q.z) * math.cos(q.x)
    rows = []
    for j in range(R + 1):
        th = (j / R) * 1.72; row = []
        for k in range(N):
            a = TAU * k / N; d = Vector((math.sin(th) * math.cos(a), math.sin(th) * math.sin(a), math.cos(th))); f = max(-1, min(1, field(d) * 1.4)); p = Vector((d.x * 0.56, d.y * 0.52, d.z * 0.46 + 0.14)) * (1 + 0.07 * f); row.append(m.vert('srfw_bone', p, d, mul(mix('#3a2270', '#d9b8fa', smooth(-0.35, 0.45, f)), 0.68 + 0.36 * max(0, d.z))))
        rows.append(row)
    for j in range(R):
        for k in range(N):
            m.quad('srfw_bone', rows[j][k], rows[j + 1][k], rows[j + 1][(k + 1) % N], rows[j][(k + 1) % N])
    for a, h in ((0.7, 0.85), (2.3, 0.65)):                                      # sea fans
        o = Vector((math.cos(a), math.sin(a), 0)); m.card(o * 0.5 - UP * 0.04, (o * 0.6 + Vector((-o.y, o.x, 0)) * 0.7).normalized(), (UP + o * 0.3).normalized(), h * 1.05, h, 'twig', lambda u, v: mul(mix('#8a3a80', '#ff9ad0', v), 0.95 + 0.2 * v), base=True, norm=(UP + o).normalized()); m.card(o * 0.52 - UP * 0.04, (o * 0.6 + Vector((-o.y, o.x, 0)) * 0.7).normalized(), (UP + o * 0.3).normalized(), h * 0.95, h * 0.95, 'twig', lambda u, v: mul(mix('#8a3a80', '#ff9ad0', v), 0.85 + 0.2 * v), base=True, norm=(UP + o).normalized(), flip=True)
    for a, r, z in ((4.2, 0.46, 0.34), (5.1, 0.5, 0.22), (3.3, 0.44, 0.38)):
        m.lump((math.cos(a) * r, math.sin(a) * r, z), (0.06, 0.06, 0.05), '#ffffff', mat='glow_cyan', amp=0.05)


# ---------------------------------------------------------------- gathering nodes (single models: real leaves, no cards)
def blade_leaf(m, b, d, L, w, c0, c1, droop=0.35, fold=0.25, seg=4, mat='srfw_leaf'):
    """A real leaf: folded along its rib, arching over."""
    b, d = Vector(b), Vector(d).normalized(); s = d.cross(UP).normalized(); rows = []
    for i in range(seg + 1):
        t = i / seg; p = b + d * L * t - UP * (droop * L * t * t); q = w * math.sin(math.pi * (0.08 + 0.92 * t) ** 0.75) if i < seg else 0.0; tan = (d - UP * 2 * droop * t).normalized(); n = s.cross(tan).normalized(); c = mix(c0, c1, t)
        rows.append([m.vert(mat, p - s * q + n * q * fold, (n + s * fold * 1.4).normalized(), mul(c, 0.86)), m.vert(mat, p, n, mul(mix(c, '#f0ffb0', 0.3), 1.05)), m.vert(mat, p + s * q + n * q * fold, (n - s * fold * 1.4).normalized(), mul(c, 1.05))])
    for a, e in zip(rows, rows[1:]):
        for j in (0, 1):
            m.quad(mat, a[j], a[j + 1], e[j + 1], e[j])


@model('node_herb')
def _(m):
    # a kitchen herb gone feral: a rosette of broad leaves, tall flower spikes, and a plant label stuck in the soil
    m.lump((0, 0, -0.01), (0.46, 0.42, 0.1), '#4a3424', mat='srfw_moss', top='#8a6444', sub=2, amp=0.2, floor=-0.02)
    for k in range(11):
        a = k * 2.39996; o = Vector((math.cos(a), math.sin(a), 0)); inner = k > 6; blade_leaf(m, o * 0.05 + UP * 0.05, o + UP * (1.3 if inner else m.rnd.uniform(0.45, 0.75)), m.rnd.uniform(0.3, 0.36) if inner else m.rnd.uniform(0.42, 0.54), 0.075 if inner else 0.1, '#2c6a34', '#9ade62', droop=0.2 if inner else 0.42)
    for k in range(5):
        a = TAU * k / 5 + 0.5; o = Vector((math.cos(a), math.sin(a), 0)); h = m.rnd.uniform(0.5, 0.68) if k else 0.78; b = o * (0.09 if k else 0.0); top = b + o * 0.1 + UP * h
        m.tube([b, b.lerp(top, 0.5) + o * 0.01, top], (0.016, 0.009), '#6ab04a', seg=4, mat='env')
        for j in range(9):
            t = j / 8; q = b.lerp(top, 0.52 + 0.5 * t); c = TAU * j * 0.38; e = Vector((math.cos(c), math.sin(c), 0.35)); s = 0.052 * (1.15 - t * 0.7); m.lump(q + e * s * 0.7, (s, s, s * 0.9), '#b8469a' if j % 2 else '#d868b4', mat='env', top='#ffd4f0', amp=0.1)
        m.lump(top + UP * 0.02, 0.022, '#ffffff', mat='glow_warm', amp=0)
    with m.at((0.3, -0.26, 0), rot=(-14, 6, 18)):                                 # the label
        m.tube([(0, 0, -0.05), (0, 0, 0.24)], (0.012, 0.012), '#c8a878', seg=4, mat='env', cap=False)
        for sg in (1, -1):
            ids = [m.vert('env', (x, -0.012 * sg, z), (0, -sg, 0), '#fff6dc') for x, z in ((-0.09, 0.2), (0.09, 0.2), (0.09, 0.33), (-0.09, 0.33))]; m.quad('env', *(ids if sg > 0 else ids[::-1]))
        for z, w, c in ((0.295, 0.06, '#3f8a3a'), (0.26, 0.07, '#b8402f'), (0.23, 0.045, '#6a5a4a')):
            m.quad('env', *[m.vert('env', (x, -0.016, zz), (0, -1, 0), c) for x, zz in ((-w, z - 0.009), (w, z - 0.009), (w, z + 0.009), (-w, z + 0.009))])


@model('node_ore')
def _(m):
    boulder(m, [((0, 0, 0.26), (0.72, 0.55, 0.5), 11), ((0.3, 0.16, 0.62), (0.44, 0.38, 0.36), 9), ((-0.45, 0.12, 0.15), (0.32, 0.32, 0.3), 8)], 83, 560, 0.036, step=0.2, bed=0.02, cracks=3, h=0.8, lichen=0.0, rough=0.02, col={**STONE, 'mid': '#6c6670', 'bed': '#7c7280', 'lit': '#b4aeb8', 'deep': '#2e2a36', 'warm': '#6a5a5c'})
    # a seam of gold that comes out as crystals: chunky, and they catch the light
    for b, d, h, r in (((-0.34, -0.36, 0.3), (-0.5, -0.8, 0.8), 0.42, 0.09), ((-0.16, -0.42, 0.42), (-0.05, -0.8, 0.9), 0.34, 0.075), ((0.04, -0.38, 0.56), (0.2, -0.55, 1), 0.46, 0.1), ((0.26, -0.22, 0.86), (0.2, -0.3, 1), 0.36, 0.085), ((0.46, -0.2, 0.78), (0.8, -0.3, 0.8), 0.3, 0.07), ((0.5, -0.34, 0.3), (0.7, -0.8, 0.6), 0.32, 0.075), ((-0.02, 0.2, 0.72), (-0.4, 0.4, 1), 0.3, 0.08), ((-0.55, -0.14, 0.32), (-1, -0.2, 0.7), 0.26, 0.065)):
        shard(m, b, d, h, r, '#9a6418', '#f0b83a', '#fff4c0', seg=6, mat='srfw_crystal')
    for x, y, z, s in ((-0.24, -0.43, 0.28, 0.05), (0.18, -0.42, 0.5, 0.045), (0.36, -0.26, 0.7, 0.05), (0.62, -0.16, 0.36, 0.04), (-0.44, -0.28, 0.44, 0.04)):
        m.lump((x, y, z), s, '#c88a24', mat='srfw_gold', top='#ffe490', amp=0.2)
    m.lump((0.05, -0.62, 0.84), 0.016, '#ffffff', mat='glow_warm', amp=0); m.lump((-0.56, -0.68, 0.58), 0.014, '#ffffff', mat='glow_warm', amp=0)
    rubble(m, 6, 0.62, 0.82, 0.05, 0.1, '#4a4650', '#a89c7c')


# ---------------------------------------------------------------- the Two Rocks
def tufts(m, spots):
    for x, y, h in spots:
        for k in range(6):
            a = m.rnd.random() * TAU; o = Vector((math.cos(a), math.sin(a), 0)); blade_leaf(m, Vector((x, y, -0.02)) + o * 0.03, o * 0.45 + UP * 1.1, h * m.rnd.uniform(0.7, 1.1), 0.018, '#3f6e2c', '#b4d464', droop=0.3, seg=3, fold=0.1)


@model('rock_a')
def _(m):
    # Rock. One side is worn to a shine by ten thousand years of the same nose.
    me, ax = sculpt([((0, 0.05, 0.55), (0.98, 0.84, 0.86), 12), ((0.34, 0.28, 1.05), (0.6, 0.56, 0.5), 10), ((-0.58, 0.22, 0.25), (0.42, 0.42, 0.4), 8)], 101, 1500, 0.034, bed=0.026, step=0.22, cracks=2, rough=0.02); base = stone(m, ax, 0.22, moss=0.3, h=1.2, seed=0); C, R = Vector((0.04, -0.62, 0.74)), Vector((0.46, 0.3, 0.4))
    nose = lambda p: max(0.0, 1 - math.sqrt(sum(((p[i] - C[i]) / (R[i] * 1.25)) ** 2 for i in range(3))))
    for v in me.vertices:                                                       # polish: pull the worn side to one smooth dish
        k = smooth(0.0, 0.5, nose(v.co)); d = v.co - C; v.co = v.co.lerp(Vector((v.co.x, -0.66 + 0.55 * ((v.co.x - C.x) ** 2 + (v.co.z - C.z) ** 2), v.co.z)), 0.8 * k)
    m.mesh(me, lambda p, n, o, e: mix(base(p, n, o, e), mul(mix('#d8d0bc', '#fff8e6', smooth(0.5, 1.0, p.z)), 0.72 + 0.3 * o), smooth(0.05, 0.42, nose(p))), 'srfw_stone_smooth', crease=36)
    for x, y, s in ((0.95, -0.5, 0.15), (-0.9, -0.45, 0.19), (-1.0, 0.6, 0.13), (0.7, 0.9, 0.17), (0.35, -0.98, 0.08)):
        m.lump((x, y, s * 0.35), (s * 1.2, s, s * 0.75), '#5f5a56', mat='srfw_stone_smooth', top='#a8a294', amp=0.22)
    tufts(m, ((1.0, 0.1, 0.34), (-0.42, -0.9, 0.3), (-0.95, 0.1, 0.36), (0.2, 1.0, 0.36), (0.66, -0.74, 0.28)))
    for a in (0.5, 1.6, 2.5):
        baby(m, math.cos(a) * 1.02, math.sin(a) * 0.92, 0.42, ('#a87a3a', '#e8c070'), None)


@model('rock_b')
def _(m):
    # Other Rock. Slightly smaller, much mossier, and it has a sticker.
    boulder(m, [((0, 0, 0.5), (0.9, 0.76, 0.74), 12), ((-0.14, 0.06, 0.92), (0.55, 0.48, 0.4), 9), ((0.45, 0.3, 0.45), (0.45, 0.42, 0.42), 8)], 117, 1350, 0.032, moss=0.66, step=0.24, bed=0.02, h=1.1, lichen=0.15, rough=0.02)
    iron = lambda p, n, t, c: mul(mix('#2c2c32', '#8a8a94', 0.5 + 0.5 * n.z), 0.9)                 # the ring a chain can hold
    m.lump((0.8, 0, 0.56), (0.07, 0.12, 0.12), '#3b3d44', mat='srfw_iron', top='#7a7e88', amp=0.03); m.tube([(0.98 + 0.0, math.cos(TAU * k / 12) * 0.17, 0.52 + math.sin(TAU * k / 12) * 0.17) for k in range(13)], (0.032, 0.032), '#52555e', seg=6, mat='srfw_iron', paint=iron, cap=False)
    with m.at((-0.08, -0.72, 0.6), rot=(-14, 0, -6)):                                # OTHER, it says
        for q, (w, h, c) in enumerate(((0.17, 0.115, '#f0b83a'), (0.15, 0.095, '#fff6dc'))):
            m.quad('env', *[m.vert('env', (x, -0.05 - q * 0.004, z), (0, -1, 0), c) for x, z in ((-w, -h), (w, -h), (w, h), (-w, h))])
        for x, z, w, h in ((-0.09, 0.035, 0.03, 0.03), (-0.02, 0.035, 0.026, 0.03), (0.05, 0.035, 0.028, 0.03), (0.105, 0.035, 0.014, 0.03), (0.0, -0.035, 0.11, 0.009), (0.0, -0.06, 0.08, 0.007)):
            m.quad('env', *[m.vert('env', (x + a * w, -0.06, z + b * h), (0, -1, 0), '#a83a2c') for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
    tufts(m, ((0.2, -0.88, 0.3), (-0.82, 0.3, 0.34), (0.5, 0.78, 0.32), (-0.6, -0.62, 0.28)))


# ---------------------------------------------------------------- build
def build(name, fn):
    m = Prop(name); fn(m); return m


def main():
    cache = os.path.join(tempfile.gettempdir(), 'aotd_nature_parts'); os.makedirs(cache, exist_ok=True); done, rows = [], []
    for name, fn in ATLAS.items():
        f = os.path.join(cache, name + '.pk')
        if ONLY is None or name in ONLY or not os.path.exists(f):
            m = build(name, fn); prims = {k: {**q, 'p': [tuple(v) for v in q['p']], 'n': [tuple(v) for v in q['n']]} for k, q in m.prims.items()}
            pickle.dump(prims, open(f, 'wb'))
        else:
            m = Prop(name); m.prims = pickle.load(open(f, 'rb'))
        for q in m.prims.values():
            q['p'] = [Vector(v) for v in q['p']]; q['n'] = [Vector(v) for v in q['n']]
        done.append(m); rows.append((name, m.tris(), len([q for q in m.prims.values() if q['i']]), '+'.join(sorted(m.prims))))
    size = write_glb(os.path.join(OUT, 'env_nature.glb'), done)
    for name, fn in SINGLE.items():
        if ONLY is None or name in ONLY:
            m = build(name, fn); s = write_glb(os.path.join(OUT, name + '.glb'), [m]); rows.append((name, m.tris(), len(m.prims), '+'.join(sorted(m.prims)) + ' %d KB' % (s // 1024)))
    for r in rows:
        print('NATURE %-18s %5d tris %d mats  %s' % r)
    print('NATURE env_nature.glb %d KB, %d props' % (size // 1024, len(done)))


main()
