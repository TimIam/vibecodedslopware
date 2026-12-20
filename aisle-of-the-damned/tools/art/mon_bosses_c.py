"""Machine bosses (see monsters.py): the Forklift Wyrm, the Doorbuster and the Liquidator.

Built at real size (they are not scaled in game). Hard-surface parts are crisp bevelled boxes, the wyrm's
neck, head and tail and the Liquidator's paws are fused skin. Metal is 'satin' with a metal-coloured paint,
because the game has no environment map.
"""
import math, random
from monlib import *
from monlib import _rotm, _align
from mon_folk import Fr, basis, override, price_tag
from mon_things import fall_apart, blade, orb, plant
from mon_beasts import repose

rad = math.radians
X = Vector((1, 0, 0)); Y = Vector((0, 1, 0)); Z = Vector((0, 0, 1))


# ------------------------------------------------------------------ helpers

def bar(m, a, b, w, col, bone, d=None, side=(0, 0, 1), mat='satin', bevel=0.0, ext=0.0):
    """Box-section bar from a to b: w across `side`, d the other way (default square)."""
    a, b = V(a), V(b)
    return m.box((a + b) / 2, (w, d or w, (b - a).length + ext), col, bone, rot=basis(b - a, side), bevel=bevel, mat=mat)


def gem(m, c, r, col, bone, axis=(0, 0, 1), flat=1.0, mat='glow', n=5, long=0.7):
    """Tiny faceted lozenge (10 triangles): ember between scales, rivets, studs."""
    return m.lathe([(0, -r * long), (r, 0), (0, r * long)], col, bone, base=V(c), axis=axis, n=n, mat=mat, scale=(1, flat, 1), thr=30)


FONT = {
    'A': [(0, 0, .5, 1.5), (.5, 1.5, 1, 0), (.22, .55, .78, .55)],
    'C': [(1, 1.5, 0, 1.5), (0, 1.5, 0, 0), (0, 0, 1, 0)],
    'D': [(0, 0, 0, 1.5), (0, 1.5, .65, 1.5), (.65, 1.5, 1, 1.1), (1, 1.1, 1, .4), (1, .4, .65, 0), (.65, 0, 0, 0)],
    'E': [(0, 0, 0, 1.5), (0, 1.5, 1, 1.5), (0, .75, .8, .75), (0, 0, 1, 0)],
    'L': [(0, 1.5, 0, 0), (0, 0, 1, 0)],
    'M': [(0, 0, 0, 1.5), (0, 1.5, .5, .7), (.5, .7, 1, 1.5), (1, 1.5, 1, 0)],
    'N': [(0, 0, 0, 1.5), (0, 1.5, 1, 0), (1, 0, 1, 1.5)],
    'O': [(0, 0, 0, 1.5), (0, 1.5, 1, 1.5), (1, 1.5, 1, 0), (1, 0, 0, 0)],
    'P': [(0, 0, 0, 1.5), (0, 1.5, 1, 1.5), (1, 1.5, 1, .75), (1, .75, 0, .75)],
    'S': [(1, 1.5, 0, 1.5), (0, 1.5, 0, .75), (0, .75, 1, .75), (1, .75, 1, 0), (1, 0, 0, 0)],
    'U': [(0, 1.5, 0, 0), (0, 0, 1, 0), (1, 0, 1, 1.5)],
    'V': [(0, 1.5, .5, 0), (.5, 0, 1, 1.5)],
    'X': [(0, 0, 1, 1.5), (0, 1.5, 1, 0)],
    '0': [(0, 0, 0, 1.5), (0, 1.5, 1, 1.5), (1, 1.5, 1, 0), (1, 0, 0, 0)],
    '1': [(.5, 0, .5, 1.5), (.2, 1.2, .5, 1.5)],
    '5': [(1, 1.5, 0, 1.5), (0, 1.5, 0, .8), (0, .8, 1, .8), (1, .8, 1, 0), (1, 0, 0, 0)],
    '9': [(1, 0, 1, 1.5), (1, 1.5, 0, 1.5), (0, 1.5, 0, .75), (0, .75, 1, .75)],
    '%': [(0, 0, 1, 1.5), (0, 1.5, .3, 1.2), (.7, .3, 1, 0)],
    '$': [(1, 1.3, 0, 1.3), (0, 1.3, 0, .75), (0, .75, 1, .75), (1, .75, 1, .2), (1, .2, 0, .2), (.5, 0, .5, 1.5)],
    '-': [(.1, .75, .9, .75)],
    'I': [(.5, 0, .5, 1.5)],
    'T': [(0, 1.5, 1, 1.5), (.5, 1.5, .5, 0)],
    'W': [(0, 1.5, .25, 0), (.25, 0, .5, .8), (.5, .8, .75, 0), (.75, 0, 1, 1.5)],
    'H': [(0, 0, 0, 1.5), (1, 0, 1, 1.5), (0, .75, 1, .75)],
    'R': [(0, 0, 0, 1.5), (0, 1.5, 1, 1.5), (1, 1.5, 1, .75), (1, .75, 0, .75), (.4, .75, 1, 0)],
}


def text(m, f, s, h, col, bone, th=None, dp=0.02, gap=0.28, mat='matte'):
    """Stroke letters centred in frame f: x = reading direction, z = up (baseline at 0), faces local -y."""
    u = h / 1.5
    th = th or h * 0.17
    adv = (1 + gap) * u
    x0 = -(len(s) * adv - gap * u) / 2
    nrm = f.d(0, 1, 0)
    for ch in s:
        for (ax, az, bx, bz) in FONT.get(ch, ()):
            a = f.p(x0 + ax * u, -dp / 2, az * u); b = f.p(x0 + bx * u, -dp / 2, bz * u)
            m.box((a + b) / 2, (dp, th, (b - a).length + th), col, bone, rot=basis(b - a, nrm), mat=mat)
        x0 += adv


def _clipx(poly, x0, x1):
    def cut(poly, k, sign):
        out = []
        for i in range(len(poly)):
            a, b = poly[i], poly[(i + 1) % len(poly)]
            ia = (a[0] - k) * sign >= 0; ib = (b[0] - k) * sign >= 0
            if ia:
                out.append(a)
            if ia != ib:
                t = (k - a[0]) / (b[0] - a[0]); out.append((k, a[1] + (b[1] - a[1]) * t))
        return out
    return cut(cut(poly, x0, 1), x1, -1)


def hazard(m, f, w, h, bone, sw=None, a=None, b=None, th=0.016, base=True, slant=1.0, mat='satin'):
    """Black and yellow hazard-striped panel centred in frame f: x across (w), z up (h), facing local -y."""
    a = a or C('#f5b70a'); b = b or C('#17171b')
    sw = sw or h * 0.55
    if base:
        m.box(f.p(0, 0, 0), (w, th, h), b, bone, rot=f.r(), mat=mat)
    x = -w / 2 - h * slant - sw * 0.5
    while x < w / 2:
        poly = _clipx([(x, -h / 2), (x + sw, -h / 2), (x + sw + h * slant, h / 2), (x + h * slant, h / 2)], -w / 2, w / 2)
        ar = abs(sum(poly[i][0] * poly[(i + 1) % len(poly)][1] - poly[(i + 1) % len(poly)][0] * poly[i][1] for i in range(len(poly)))) / 2 if len(poly) >= 3 else 0
        if ar > 1e-4:
            m.fin([f.p(px, -th * 0.8, pz) for px, pz in poly], th, a, bone, mat=mat)
        x += 2 * sw


def chain2(m, pts, link, r, col, bone=None, bones=None, mat='satin', n=6):
    """Low-poly chain along a polyline (36 triangles a link), in any material."""
    pts = [V(p) for p in pts]
    k = 0
    for i in range(len(pts) - 1):
        a, b = pts[i], pts[i + 1]
        cnt = max(1, int(round((b - a).length / (link * 1.6))))
        q = _align(b - a)
        for j in range(cnt):
            rot = q @ Matrix.Rotation(rad(90 * (k % 2)), 3, 'Z') @ Matrix.Rotation(rad(90), 3, 'X')
            m.torus(a.lerp(b, (j + 0.5) / cnt), link, r, col, bones[i] if bones else bone, rot=rot, mat=mat, n=n, m=3)
            k += 1


def _cr(p0, p1, p2, p3, t):
    return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t)


class Path:
    """The same Catmull-Rom centreline m.tube sweeps, so scales and plates can be laid on a fused body."""

    def __init__(self, pts, radii):
        self.p = [V(p).copy() for p in pts]; self.r = list(radii); self.n = len(self.p)

    def _g(self, arr, k):
        return arr[max(0, min(self.n - 1, k))]

    def _at(self, arr, s):
        s = max(0.0, min(self.n - 1 - 1e-6, s)); i = int(s); t = s - i
        return _cr(self._g(arr, i - 1), self._g(arr, i), self._g(arr, i + 1), self._g(arr, i + 2), t)

    def pos(self, s):
        return self._at(self.p, s)

    def rad(self, s):
        return max(0.01, self._at(self.r, s))

    def tan(self, s):
        return (self.pos(s + 0.02) - self.pos(s - 0.02)).normalized()

    def seg(self, s):
        return int(max(0, min(self.n - 2, s)))

    def steps(self, s0, s1, step):
        """Parameters about `step` metres apart along the curve."""
        out = [s0]; s = s0; acc = 0.0; prev = self.pos(s0)
        while s < s1:
            s += 0.01; q = self.pos(s); acc += (q - prev).length; prev = q
            if acc >= step:
                out.append(s); acc = 0.0
        return out


def aim(d0, d1, roll=0.0):
    """World rotation that turns rest direction d0 onto d1 (then rolls round d1)."""
    d0, d1 = V(d0).normalized(), V(d1).normalized()
    R = d0.rotation_difference(d1).to_matrix()
    return Matrix.Rotation(rad(roll), 3, d1) @ R if roll else R


def chain_targets(m, bones, end, pts, delay=0.0, step=0.03, roll=0.0):
    """fall_apart targets that lay a bone chain along a new polyline. bones: base first; end: rest position of
    the chain's tip; pts: where each pivot and then the tip finish (len(bones) + 1 points)."""
    rest = [m.bones[b][0] for b in bones] + [V(end)]
    out = {}
    for i, b in enumerate(bones):
        out[b] = (V(pts[i]), aim(rest[i + 1] - rest[i], V(pts[i + 1]) - V(pts[i]), roll), delay + step * i)
    return out


def scatter(m, targets, dur=1.8, extra=None, hop=0.03):
    """Death clip for big constructs, like mon_things.fall_apart (same targets: {bone: (world pivot position,
    world rotation, delay)}) but every listed bone travels in WORLD space: a straight line with gravity on z
    and the shortest turn. A part hanging off a toppling parent then cannot swing through the floor on the way."""
    order = []

    def visit(b):
        if b in order:
            return
        if m.bones[b][1]:
            visit(m.bones[b][1])
        order.append(b)
    for b in m.bones:
        visit(b)
    quat = {b: _rotm(rot).to_quaternion() for b, (pos, rot, d) in targets.items()}

    def fn(t):
        world = {}; p = {}
        for b in order:
            hd, par = m.bones[b]
            if par is None:
                world[b] = (hd.copy(), Matrix.Identity(3)); continue
            pp, pr = world[par]
            rest = hd - m.bones[par][0]
            if b in targets:
                pos, rot, d = targets[b]
                a = seg(t, 0.1 + d, 0.55 + d)
                h = bump(t, 0.56 + d, 0.64 + d, 0.76 + d) * hop * m.size
                wp = Vector((hd.x + (pos[0] - hd.x) * a, hd.y + (pos[1] - hd.y) * a, hd.z + (pos[2] - hd.z) * a * a + h))
                wr = Quaternion().slerp(quat[b], a).to_matrix()
                loc = pr.inverted() @ (wp - pp) - rest
                e = (pr.inverted() @ wr).to_euler('XYZ')
                p[b] = P(loc=(loc.x, loc.y, loc.z), rot=(math.degrees(e.x), math.degrees(e.y), math.degrees(e.z)))
                world[b] = (wp, wr)
            else:
                world[b] = (pp + pr @ rest, pr)
        return merge(p, extra(t)) if extra else p
    m.clip('death', dur, fn, False)


def wheel(m, c, R, W, bone, sx, lugs=10, nuts=5, tyre=None, hub=None, steel=None):
    """Chunky forklift tyre on axis X: cushion tyre with staggered tread lugs, dished hub, wheel nuts."""
    tyre = tyre or C('#1d1d22'); hub = hub or C('#f5b70a'); steel = steel or C('#aeb6be')
    c = V(c)
    prof = [(0, 0), (R * 0.6, 0), (R * 0.88, W * 0.03), (R * 0.97, W * 0.16), (R * 0.97, W * 0.84), (R * 0.88, W * 0.97), (R * 0.6, W), (0, W)]
    m.lathe(prof, tyre, bone, base=c - X * W / 2, axis=X, n=16, thr=40)
    for k in range(lugs):
        for half in (0, 1):
            th = math.tau * (k + 0.5 * half) / lugs
            p = c + V((sx * (half - 0.5) * W * 0.46 * -1, math.cos(th) * R * 0.985, math.sin(th) * R * 0.985))
            m.box(p, (W * 0.44, R * 0.26, R * 0.09), dark(tyre, 0.75) if half else tyre, bone, rot=(math.degrees(th) - 90, 0, 0))
    o = c + X * sx * W / 2
    m.cyl(o - X * sx * 0.03, o + X * sx * 0.035, R * 0.56, hub, bone, n=12, mat='satin', bevel=0.02)
    m.cyl(o, o + X * sx * 0.07, R * 0.2, steel, bone, n=8, mat='satin', bevel=0.012)
    for k in range(nuts):
        th = math.tau * (k + 0.5) / nuts
        p = o + V((sx * 0.03, math.cos(th) * R * 0.38, math.sin(th) * R * 0.38))
        m.cone(p, p + X * sx * 0.05, R * 0.075, R * 0.05, steel, bone, n=5, mat='satin')


# ------------------------------------------------------------------ boss_forklift_wyrm
# The Forklift Wyrm: a rust-red dragon-serpent grown through a battered safety-yellow warehouse forklift.
# The neck bursts out of the cab through the roll cage and hangs its horned head over the mast; the fork
# tines are its tusks; the tail has dragged the counterweight off the back for a club.

@model('boss_forklift_wyrm', tris=24000, size=3.5)
def boss_forklift_wyrm(m):
    YEL = C('#f5b70a'); YEL2 = C('#c8900a'); BLK = C('#17171b'); IRON = C('#3b3e46'); STL = C('#aeb6be'); CHROME = C('#dde3e8')
    RUST = C('#b8381e'); DEEP = C('#6c2016'); TAN = C('#e8b872'); CHAR = C('#2c2022'); HORN = C('#efe0b8'); EMB = C('#ff8a1e'); HOT = C('#ffd24a')
    CAGE = C('#25272c'); OCHRE = C('#e3a248')
    m.voxel = 0.05
    WH = (('wFL', 1, -0.6, 0.52, 0.42, 0.82, 10, 5), ('wFR', -1, -0.6, 0.52, 0.42, 0.82, 10, 5),
          ('wBL', 1, 0.88, 0.42, 0.36, 0.78, 12, 4), ('wBR', -1, 0.88, 0.42, 0.36, 0.78, 12, 4))
    NP = [(0, 0.6, 1.0), (0, -0.05, 1.3), (0, 0.08, 2.06), (0, -0.12, 2.7), (0, -0.72, 3.02), (0, -1.28, 2.9)]
    NR = [0.5, 0.52, 0.47, 0.43, 0.4, 0.4]
    NB = ['body', 'neck1', 'neck2', 'neck3', 'neck3']
    TP = [(0, 0.7, 1.15), (0, 1.45, 1.0), (0.1, 2.12, 0.58), (0.5, 2.78, 0.42), (0.8, 3.36, 0.37), (0.58, 3.95, 0.33), (0.0, 4.36, 0.3), (-0.3, 4.74, 0.3)]
    TR = [0.5, 0.47, 0.43, 0.39, 0.35, 0.31, 0.27, 0.24]
    TB = ['body', 'tail1', 'tail2', 'tail3', 'tail4', 'tail5', 'tail6']
    H = Fr((0, -1.28, 2.9), (24, 0, 0))
    PF = Fr((0.3, -1.475, 1.26), (0, -13, 0))               # the load plate, hanging by one bolt                      # head frame: -y is down the snout
    JP = H.p(0, -0.3, -0.3)

    m.bone('body', (0, 0.1, 0.62))
    for nm, sx, y, R, W, x, lg, nt in WH:
        m.bone(nm, (sx * x, y, R), 'body')
    m.bone('mast', (0, -1.12, 0.5), 'body'); m.bone('carriage', (0, -1.4, 0.6), 'mast'); m.bone('plate', PF.p(-0.34, 0, 0.22), 'carriage')
    m.bone('cage', (0, -0.1, 1.1), 'body'); m.bone('beacon', (0.6, 0.5, 2.34), 'cage'); m.bone('smoke', (-0.5, 1.2, 2.55), 'body')
    m.bone('neck1', NP[1], 'body'); m.bone('neck2', NP[2], 'neck1'); m.bone('neck3', NP[3], 'neck2')
    m.bone('head', (0, -1.18, 2.92), 'neck3'); m.bone('jaw', JP, 'head'); m.bone('eyes', H.p(0, -0.78, 0.2), 'head')
    m.bone('chain', (0.42, -0.42, 1.72), 'neck1')
    for i in range(6):
        m.bone('tail%d' % (i + 1), TP[i + 1], 'body' if i == 0 else 'tail%d' % i)

    # ---- forklift: chassis
    m.box((0, 0.1, 0.74), (1.34, 2.3, 0.6), YEL, 'body', bevel=0.07, mat='satin')
    m.box((0, 0.1, 0.4), (1.1, 2.0, 0.2), IRON, 'body', bevel=0.03, mat='satin')
    m.box((0, -0.88, 1.22), (1.32, 0.34, 0.56), YEL, 'body', bevel=0.06, mat='satin')                 # cowl
    m.box((0, 0.78, 1.24), (1.3, 0.96, 0.44), YEL, 'body', bevel=0.06, mat='satin')                   # engine cover
    m.box((0, 1.4, 0.86), (1.42, 0.42, 0.8), IRON, 'body', bevel=0.1, mat='satin')                    # what is left of the counterweight
    for sx in (1, -1):
        m.box((sx * 0.84, -0.6, 1.1), (0.5, 1.16, 0.1), YEL, 'body', bevel=0.03, mat='satin')         # front fender
        m.box((sx * 0.84, -1.16, 0.97), (0.5, 0.1, 0.34), YEL, 'body', rot=(-22, 0, 0), bevel=0.03, mat='satin')
        m.box((sx * 0.84, -0.04, 0.99), (0.5, 0.1, 0.3), YEL, 'body', rot=(25, 0, 0), bevel=0.03, mat='satin')
        m.box((sx * 0.8, 0.88, 0.9), (0.44, 0.98, 0.09), YEL, 'body', bevel=0.03, mat='satin')        # rear fender
        m.box((sx * 0.8, 1.36, 0.8), (0.44, 0.09, 0.26), YEL, 'body', rot=(22, 0, 0), bevel=0.03, mat='satin')
        m.box((sx * 0.62, -0.22, 1.0), (0.14, 0.84, 0.2), YEL2, 'body', bevel=0.03, mat='satin')      # cab sill
        hazard(m, Fr((sx * 0.66, 0.78, 1.2), (0, 0, sx * 90)), 0.86, 0.26, 'body', a=YEL, b=BLK)
        for k in range(3):                                                                            # hood vents
            m.box((sx * 0.655, 0.52 + 0.2 * k, 1.39), (0.03, 0.13, 0.05), BLK, 'body')
        m.box((sx * 0.84, -1.24, 1.02), (0.26, 0.08, 0.16), IRON, 'body', bevel=0.02, mat='satin')    # headlamp
        m.box((sx * 0.84, -1.285, 1.02), (0.2, 0.02, 0.11), C('#fff0b0'), 'body', mat='glow')
        m.box((sx * 0.56, 1.615, 1.1), (0.2, 0.03, 0.1), C('#ff3a20'), 'body', mat='glow')            # tail lamp
        m.cyl((sx * 0.52, -0.92, 1.02), (sx * 0.5, -1.14, 1.32), 0.06, CHROME, 'body', n=8, mat='satin')   # mast tilt ram
    hazard(m, Fr((0, 1.615, 0.62), (0, 0, 180)), 1.36, 0.24, 'body', a=YEL, b=BLK)
    for nm, sx, y, R, W, x, lg, nt in WH:
        wheel(m, (sx * x, y, R), R, W, nm, sx, lugs=lg, nuts=nt, hub=YEL, steel=STL)
    # torn steel round the two holes the wyrm made
    for i, (a, L, tw) in enumerate(((20, 0.34, 20), (70, 0.4, -15), (118, 0.3, 10), (165, 0.38, -20), (215, 0.3, 15), (262, 0.36, 0), (310, 0.4, 25), (350, 0.28, -10))):
        ca, sa = math.cos(rad(a)), math.sin(rad(a))                                                   # rear: round the tail
        b0 = V((ca * 0.52, 1.56, 1.0 + sa * 0.5))
        tip = b0 + V((ca * L * 0.8, L * 0.75, sa * L * 0.8))
        sd = V((-sa, 0, ca)) * 0.17
        m.fin([b0 - sd, b0 + sd, tip + V((0, 0.05, 0)) + sd * 0.1 * tw / 10], 0.035, IRON if i % 2 else YEL, 'body', mat='satin')
    for i, (a, L) in enumerate(((10, 0.3), (55, 0.36), (125, 0.34), (170, 0.3), (190, 0.3), (235, 0.36), (305, 0.34), (350, 0.3))):
        ca, sa = math.cos(rad(a)), math.sin(rad(a))                                                   # hood: round the hump
        b0 = V((ca * 0.5, 0.78 + sa * 0.44, 1.44))
        tip = b0 + V((ca * L * 0.6, sa * L * 0.6, L * 0.85))
        sd = V((-sa, ca, 0)) * 0.16
        m.fin([b0 - sd, b0 + sd, tip], 0.03, YEL if i % 2 else YEL2, 'body', mat='satin')
    # steering wheel knocked aside, exhaust stack
    m.cyl((-0.42, -0.86, 1.46), (-0.56, -0.62, 1.7), 0.035, IRON, 'body', n=6, mat='satin')
    m.torus((-0.57, -0.6, 1.72), 0.2, 0.035, BLK, 'body', rot=(55, -20, 0), n=12, m=5)
    m.cyl((-0.5, 1.05, 1.42), (-0.5, 1.05, 2.36), 0.075, IRON, 'body', n=8, mat='satin')
    m.cyl((-0.5, 1.05, 1.6), (-0.5, 1.05, 2.1), 0.105, C('#6a6f78'), 'body', n=8, mat='satin', bevel=0.02)
    m.cone((-0.5, 1.05, 2.34), (-0.5, 1.2, 2.52), 0.078, 0.092, IRON, 'body', n=8, mat='satin')
    for (dx, dy, dz, r) in ((0, 0.08, 0.1, 0.11), (0.06, 0.2, 0.24, 0.15), (-0.05, 0.3, 0.42, 0.12)):
        orb(m, (-0.5 + dx, 1.2 + dy, 2.52 + dz), r, C('#4b464e'), 'smoke')

    # ---- roll cage, split open by the neck
    fp = {s: (V((s * 0.6, -0.62, 1.02)), V((s * 0.74, -0.72, 2.26))) for s in (1, -1)}
    rp = {s: (V((s * 0.6, 0.42, 1.06)), V((s * 0.62, 0.5, 2.3))) for s in (1, -1)}
    for sx in (1, -1):
        bar(m, fp[sx][0], fp[sx][1], 0.1, CAGE, 'cage', bevel=0.02, ext=0.06)
        bar(m, rp[sx][0], rp[sx][1], 0.1, CAGE, 'cage', bevel=0.02, ext=0.06)
        bar(m, fp[sx][1], rp[sx][1], 0.1, CAGE, 'cage', bevel=0.02, ext=0.08)
        bar(m, fp[sx][1], (sx * 0.44, -0.84, 2.56), 0.08, CAGE, 'cage')                               # snapped front beam
        for k, (y, ex, ez) in enumerate(((-0.38, 0.47, 2.62), (-0.08, 0.5, 2.7), (0.22, 0.46, 2.58))):      # snapped roof slats
            bar(m, (sx * 0.7, y, 2.28), (sx * ex, y + 0.05 * (k - 1), ez), 0.06, CAGE, 'cage')
    bar(m, rp[1][1], rp[-1][1], 0.1, CAGE, 'cage', bevel=0.02)
    for z in (1.5, 1.9):
        bar(m, (0.61, 0.46, z), (-0.61, 0.46, z), 0.05, CAGE, 'cage')
    # beacon
    m.cyl((0.6, 0.5, 2.3), (0.6, 0.5, 2.4), 0.1, IRON, 'cage', n=10, mat='satin', bevel=0.015)
    m.cyl((0.6, 0.5, 2.4), (0.6, 0.5, 2.62), 0.125, C('#ffa51e'), 'beacon', n=10, mat='glow', bevel=0.03)
    m.cyl((0.6, 0.5, 2.62), (0.6, 0.5, 2.66), 0.13, IRON, 'beacon', n=10, mat='satin')

    # ---- mast
    for sx in (1, -1):
        m.box((sx * 0.5, -1.2, 1.25), (0.16, 0.2, 2.0), IRON, 'mast', bevel=0.03, mat='satin')
        m.box((sx * 0.37, -1.25, 1.28), (0.09, 0.13, 1.84), C('#6a6f78'), 'mast', bevel=0.02, mat='satin')
        chain2(m, [(sx * 0.2, -1.31, 2.1), (sx * 0.2, -1.33, 1.0)], 0.085, 0.022, STL, 'mast')
    m.box((0, -1.2, 0.42), (1.16, 0.18, 0.18), IRON, 'mast', bevel=0.03, mat='satin')
    m.box((0, -1.2, 1.62), (1.1, 0.12, 0.12), IRON, 'mast', bevel=0.02, mat='satin')
    m.box((0, -1.2, 2.2), (1.24, 0.22, 0.17), YEL, 'mast', bevel=0.03, mat='satin')
    hazard(m, Fr((0, -1.315, 2.2)), 1.18, 0.13, 'mast', a=YEL, b=BLK)
    m.cyl((0, -1.2, 0.3), (0, -1.2, 1.5), 0.1, IRON, 'mast', n=10, mat='satin', bevel=0.02)
    m.cyl((0, -1.2, 1.5), (0, -1.2, 2.14), 0.055, CHROME, 'mast', n=8, mat='satin')

    # ---- fork carriage: backrest, the two tines (its tusks), the torn load plate
    for z in (0.42, 0.98):
        m.box((0, -1.38, z), (1.6, 0.13, 0.19), IRON, 'carriage', bevel=0.035, mat='satin')
    for sx in (1, -1):
        m.box((sx * 0.72, -1.38, 0.7), (0.13, 0.12, 0.5), IRON, 'carriage', bevel=0.03, mat='satin')
        m.box((sx * 0.42, -1.48, 0.62), (0.26, 0.12, 0.84), STL, 'carriage', bevel=0.03, mat='satin')          # shank
        x = sx * 0.42
        m.fin([(x, -1.43, 0.2), (x, -1.43, 0.37), (x, -2.02, 0.335), (x, -2.38, 0.36), (x, -2.66, 0.52), (x, -2.52, 0.27), (x, -2.1, 0.2)], 0.26, STL, 'carriage', mat='satin')
        m.fin([(x, -2.34, 0.365), (x, -2.67, 0.535), (x, -2.5, 0.262)], 0.268, C('#ff5a12'), 'carriage', mat='glow')     # red-hot tips
        m.box((x, -1.75, 0.375), (0.18, 0.4, 0.02), C('#7d858e'), 'carriage', rot=(3, 0, 0), mat='satin')       # wear plate
    for k in range(5):
        bar(m, (-0.7 + 0.35 * k, -1.38, 1.05), (-0.7 + 0.35 * k, -1.38, 1.62), 0.07, YEL, 'carriage', bevel=0.015)
    m.box((0, -1.38, 1.64), (1.6, 0.11, 0.11), YEL, 'carriage', bevel=0.025, mat='satin')
    hazard(m, Fr((0, -1.45, 0.98)), 1.56, 0.15, 'carriage', a=YEL, b=BLK)
    m.fin([PF.p(-0.4, 0, 0.28), PF.p(0.4, 0, 0.28), PF.p(0.4, 0, -0.1), PF.p(0.28, 0, -0.16), PF.p(0.2, 0, -0.26), PF.p(0.05, 0, -0.2), PF.p(-0.4, 0, -0.28)], 0.025, C('#f1ead4'), 'plate')
    m.box(PF.p(0, -0.016, 0.235), (0.74, 0.012, 0.06), C('#c8281e'), 'plate', rot=PF.r())
    text(m, Fr(PF.p(0, -0.014, 0.04), PF.R), 'MAX', 0.13, BLK, 'plate', dp=0.014)
    text(m, Fr(PF.p(-0.08, -0.014, -0.17), PF.R), 'LOAD', 0.13, BLK, 'plate', dp=0.014)
    m.cyl(PF.p(-0.34, -0.03, 0.22), PF.p(-0.34, 0.03, 0.22), 0.03, STL, 'plate', n=6, mat='satin')

    # ---- the wyrm: one body running through the truck
    npath = Path(NP, NR); tpath = Path(TP, TR)
    m.tube(NP, NR, RUST, bones=NB, mat='satin', n=10)
    m.tube(TP, TR, RUST, bones=TB, mat='satin', n=10)
    m.ell((0, 0.75, 1.4), (0.52, 0.62, 0.36), RUST, 'body', mat='satin')                              # back hump through the hood
    # head
    m.ell(H.p(0, -0.3, 0.04), (0.47, 0.52, 0.38), RUST, 'head', rot=H.R)
    m.cap(H.p(0, -0.6, -0.02), H.p(0, -1.2, -0.1), 0.34, 0.27, RUST, 'head')
    m.ell(H.p(0, -1.3, -0.06), (0.28, 0.2, 0.2), RUST, 'head', rot=H.R)
    for sx in (1, -1):
        m.ell(H.p(sx * 0.2, -0.5, 0.31), (0.16, 0.27, 0.1), DEEP, 'head', rot=H.r((0, 0, sx * 14)))          # brow ridge
        m.ell(H.p(sx * 0.37, -0.3, -0.14), (0.17, 0.26, 0.2), RUST, 'head', rot=H.R)                           # cheek
        m.ell(H.p(sx * 0.13, -1.4, 0.08), (0.075, 0.09, 0.06), DEEP, 'head', rot=H.R)                          # nostril
    m.cap(H.p(0, -0.3, -0.4), H.p(0, -0.9, -0.47), 0.28, 0.24, TAN, 'jaw')
    m.cap(H.p(0, -0.9, -0.47), H.p(0, -1.3, -0.44), 0.24, 0.17, TAN, 'jaw')
    m.ell(H.p(0, -0.86, -0.17), (0.2, 0.48, 0.07), EMB, 'jaw', rot=H.R, fuse=None, sub=1, mat='glow')         # furnace
    m.ell(H.p(0, -0.9, -0.335), (0.21, 0.46, 0.06), EMB, 'head', rot=H.R, fuse=None, sub=1, mat='glow')
    m.ell(H.p(0, -0.5, -0.25), (0.2, 0.2, 0.15), HOT, 'jaw', rot=H.R, fuse=None, sub=1, mat='glow')
    for sx in (1, -1):
        m.teeth(H.p(sx * 0.3, -0.72, -0.27), H.p(sx * 0.2, -1.36, -0.27), 5, 0.17, 0.055, H.d(sx * 0.12, 0, -1), bone='head', jitter=0.3)
        m.cone(H.p(sx * 0.15, -1.42, -0.2), H.p(sx * 0.17, -1.46, -0.52), 0.07, 0, TOOTH, 'head', n=6, mat='gloss')   # fangs
        m.teeth(H.p(sx * 0.25, -0.78, -0.34), H.p(sx * 0.15, -1.36, -0.33), 4, 0.15, 0.05, H.d(sx * 0.1, 0, 1), bone='jaw', jitter=0.3)
        m.cone(H.p(sx * 0.2, -1.2, -0.56), H.p(sx * 0.26, -1.34, -0.76), 0.055, 0, HORN, 'jaw', n=5)                  # chin spikes
        m.cone(H.p(sx * 0.24, -0.9, -0.62), H.p(sx * 0.32, -0.98, -0.8), 0.05, 0, HORN, 'jaw', n=5)
        # eyes
        e = H.p(sx * 0.31, -0.84, 0.2); d = H.d(sx * 0.4, -0.55, 0.75).normalized()
        m.ball(e - d * 0.02, (0.15, 0.18, 0.12), EMB, 'eyes', mat='glow', sub=2, rot=H.r((0, sx * -28, 0)))
        m.ball(e + d * 0.05, 0.07, HOT, 'eyes', mat='glow', sub=1)
        m.box(e + d * 0.105, (0.04, 0.2, 0.05), CHAR, 'eyes', rot=basis(d, H.d(1, 0, 0)))                      # slit pupil
        bar(m, e + H.d(sx * 0.22, 0.3, 0.1), e + H.d(sx * -0.2, 0.1, 0.15), 0.1, dark(DEEP, 0.62), 'head', d=0.16, side=H.d(0, 0, 1), bevel=0.03, mat='matte')   # angry brow
        m.ell(H.p(sx * 0.13, -1.43, 0.085), (0.04, 0.05, 0.03), EMB, 'head', rot=H.R, fuse=None, sub=1, mat='glow')   # smouldering nostril
        # horns: a big swept pair, a lower pair, cheek spikes
        m.tube([H.p(sx * 0.3, -0.12, 0.28), H.p(sx * 0.54, 0.3, 0.42), H.p(sx * 0.68, 0.72, 0.4), H.p(sx * 0.6, 1.08, 0.5)], [0.14, 0.115, 0.075, 0.012], HORN, 'head',
               fuse=None, n=7, sub=3)
        m.tube([H.p(sx * 0.42, -0.05, -0.02), H.p(sx * 0.72, 0.28, 0.02), H.p(sx * 0.86, 0.62, 0.2)], [0.1, 0.075, 0.012], HORN, 'head', fuse=None, n=6, sub=3)
        m.cone(H.p(sx * 0.46, -0.42, -0.2), H.p(sx * 0.7, -0.3, -0.3), 0.07, 0, HORN, 'head', n=5)
        m.cone(H.p(sx * 0.42, -0.62, -0.16), H.p(sx * 0.6, -0.58, -0.3), 0.055, 0, HORN, 'head', n=5)
        # frill between the horns
        m.fin([H.p(sx * 0.42, 0.0, 0.3), H.p(sx * 0.6, 0.5, 0.42), H.p(sx * 0.66, 0.84, 0.42), H.p(sx * 0.84, 0.56, 0.2), H.p(sx * 0.66, 0.22, 0.02), H.p(sx * 0.45, 0.0, 0.0)],
              0.03, C('#e0661c'), 'head')
    m.tube([H.p(0, -1.18, 0.14), H.p(0, -1.28, 0.34), H.p(0, -1.2, 0.52)], [0.085, 0.06, 0.01], HORN, 'head', fuse=None, n=6, sub=2)   # nose horn
    repose(m, ('jaw',), JP, (20, 0, 0))                                                               # mouth hangs open on the furnace

    # scales, plates and embers laid along the body
    def dress(path, segb, s0, s1, neck, step=0.26):
        for j, s in enumerate(path.steps(s0, s1, step)):
            p = path.pos(s); tn = path.tan(s); r = path.rad(s); b = segb[path.seg(s)]
            side = X.copy() if neck else tn.cross(Z).normalized()
            dor = tn.cross(side) if neck else side.cross(tn)
            back = -tn if neck else tn
            h = (0.3 if neck else 0.26) * (0.75 + 0.5 * r)
            base = p + dor * r * 0.78
            blade(m, [base - back * 0.02, base + dor * h * 0.62 + back * h * 0.2, p + dor * (r + h) + back * h * 0.55], [0.15, 0.13, 0], 0.055, CHAR, b, side=back)
            if j % 2 == 0:
                for sg in (1, -1):
                    gem(m, p + back * step * 0.5 + dor * r * 0.9 + side * sg * r * 0.36, 0.05, EMB, b, axis=dor * 0.9 + side * sg * 0.4, flat=0.6)
            for sg in (1, -1):
                for q, phi in enumerate((38, 76, 114) if neck else (40, 82)):
                    a = rad(phi + (14 if j % 2 else -6))
                    rd = dor * math.cos(a) + side * sg * math.sin(a)
                    b0 = p + rd * r * 0.96
                    col = dark(RUST, 0.7) if (j + q) % 2 else mix(RUST, C('#f0702a'), 0.55)
                    blade(m, [b0 - back * 0.06, b0 + back * 0.08 + rd * 0.05, b0 + back * 0.25 + rd * 0.035], [0.075, 0.105, 0], 0.04, col, b, side=tn.cross(rd), mat='satin')
            if neck:                                                                                  # belly scutes
                m.box(p - dor * r * 0.9, (r * 1.25, 0.14, step * 1.0), OCHRE if j % 2 else dark(OCHRE, 0.84), b, rot=basis(tn, X) @ Matrix.Rotation(rad(-9), 3, 'X'), bevel=0.055)
                m.box(p + tn * step * 0.5 - dor * r * 0.88, (r * 1.0, 0.09, 0.07), EMB, b, rot=basis(tn, X), mat='glow')       # the furnace showing between them
            m.paint(p + dor * r * 0.7, r * 0.72, DEEP, 0.65)
            if neck:
                m.paint(p - dor * r * 0.8, r * 0.7, TAN, 0.8)
    dress(npath, NB, 1.25, 4.75, True)
    dress(tpath, TB, 1.1, 6.6, False, step=0.3)
    for k, (y, z, h) in enumerate(((0.42, 1.72, 0.26), (0.74, 1.78, 0.34), (1.06, 1.7, 0.28))):          # plates on the hump
        blade(m, [(0, y, z - 0.1), (0, y + 0.08, z + h * 0.6), (0, y + 0.2, z + h)], [0.16, 0.14, 0], 0.06, CHAR, 'body', side=Y)
        for sg in (1, -1):
            gem(m, (sg * 0.2, y + 0.16, z - 0.06), 0.055, EMB, 'body', axis=(sg * 0.5, 0, 1), flat=0.6)
    for sg in (1, -1):                                                                                # skull crest
        for k in range(3):
            blade(m, [H.p(sg * 0.12, -0.1 - 0.2 * k, 0.36), H.p(sg * 0.13, 0.02 - 0.2 * k, 0.52), H.p(sg * 0.14, 0.14 - 0.2 * k, 0.6)], [0.08, 0.07, 0], 0.04, CHAR, 'head', side=H.d(0, 1, 0))
    m.paint(H.p(0, -0.5, 0.36), (0.3, 0.75, 0.16), DEEP, 0.6)
    m.paint(H.p(0, -1.0, -0.36), (0.3, 0.6, 0.2), TAN, 0.5)

    # ---- tail club: the counterweight, dragged off and chained on
    cd = (V(TP[7]) - V(TP[6])).normalized()
    CF = Fr(V(TP[7]) + cd * 0.42 + V((0, 0, 0.12)), basis(Z, cd.cross(Z)))                            # local y runs back along the tail
    m.box(CF.p(0, 0, 0), (0.98, 0.8, 0.74), IRON, 'tail6', rot=CF.R, bevel=0.11, mat='satin')
    m.box(CF.p(0, 0.02, 0.2), (1.02, 0.62, 0.1), YEL, 'tail6', rot=CF.R, bevel=0.03, mat='satin')
    hazard(m, Fr(CF.p(0, 0.405, -0.08), CF.r((0, 0, 180))), 0.8, 0.3, 'tail6', a=YEL, b=BLK)
    for sx in (1, -1):
        hazard(m, Fr(CF.p(sx * 0.495, 0, -0.08), CF.r((0, 0, sx * 90))), 0.6, 0.3, 'tail6', a=YEL, b=BLK)
        m.cone(CF.p(sx * 0.3, 0.38, 0.1), CF.p(sx * 0.38, 0.62, 0.16), 0.07, 0, STL, 'tail6', n=5, mat='satin')
        m.cone(CF.p(sx * 0.46, 0.1, 0.34), CF.p(sx * 0.64, 0.16, 0.5), 0.07, 0, STL, 'tail6', n=5, mat='satin')
    m.torus(tpath.pos(6.55), 0.29, 0.045, STL, 'tail6', rot=_align(tpath.tan(6.55)), n=10, m=4, mat='satin')
    chain2(m, [tpath.pos(6.55) + V((0, 0, 0.33)), CF.p(0.1, -0.36, 0.4), CF.p(0.2, 0.1, 0.42), CF.p(0.52, 0.2, 0.1)], 0.07, 0.022, STL, 'tail6')
    # tow chain collar round the neck with a loose end and hook
    m.torus(npath.pos(1.55), npath.rad(1.55) + 0.03, 0.045, STL, 'neck1', rot=_align(npath.tan(1.55)), n=12, m=4, mat='satin')
    chain2(m, [(0.42, -0.42, 1.72), (0.56, -0.5, 1.4), (0.6, -0.56, 1.12)], 0.07, 0.022, STL, 'chain')
    m.torus((0.6, -0.57, 0.98), 0.09, 0.03, IRON, 'chain', rot=(90, 0, 20), n=8, m=4, arc=0.7, mat='satin')

    # ---- animation
    WR = [(nm, R) for nm, sx, y, R, W, x, lg, nt in WH]
    TL = ['tail%d' % (i + 1) for i in range(6)]

    def roll(dist):
        return {b: P(rot=(math.degrees(dist / R), 0, 0)) for b, R in WR}

    def snake(t, amp, f=1, ph=0.0, lag=0.17):
        return {b: P(rot=(0, 0, amp * (0.55 + 0.13 * i) * sn(t * f, ph - i * lag))) for i, b in enumerate(TL)}

    def engine(t, k=1.0):
        return {'body': P(loc=(0, 0, 0.007 * k * sn(t * 9)), rot=(0.3 * k * sn(t * 9, 0.25), 0.35 * k * sn(t * 9), 0)),
                'smoke': P(loc=(0, 0.04 * sn(t * 3), 0.05 * sn(t * 3, 0.2)), s=1 + 0.25 * sn(t * 3, 0.1)),
                'beacon': P(rot=(0, 0, 360 * t), s=(1 + 0.22 * max(0.0, sn(t * 4)), 1 + 0.22 * max(0.0, sn(t * 4)), 1))}

    def level(th):
        """Keep the tail flat on the floor while the truck pitches by th degrees."""
        return {'tail1': P(loc=(0, 0, -1.35 * math.sin(rad(th))), rot=(-th, 0, 0))}

    def idle(t):
        return merge(engine(t), snake(t, 6), {
            'neck1': P(rot=(3 * sn(t), 2.5 * sn(t, 0.3), 6 * sn(t, 0.1))), 'neck2': P(rot=(3 * sn(t, -0.15), -2 * sn(t, 0.3), 4 * sn(t, -0.1))),
            'neck3': P(rot=(-4 * sn(t, -0.3), 0, 3 * sn(t, -0.25))), 'head': P(rot=(4 * sn(t, -0.4), 0, -7 * sn(t, -0.2))),
            'jaw': P(rot=(5 * (0.5 + 0.5 * sn(t * 2)), 0, 0)), 'mast': P(rot=(1.5 * sn(t, 0.2), 0, 0)),
            'carriage': P(loc=(0, 0, 0.07 * (0.5 + 0.5 * sn(t, 0.5)))), 'plate': P(rot=(0, 7 * sn(t * 2), 0)),
            'chain': P(rot=(5 * sn(t * 2, 0.2), 7 * sn(t * 2), 0))})
    m.clip('idle', 2.6, idle, True)

    def move(t):
        return merge(engine(t, 1.6), snake(t, 15, 1, 0.1), {
            'body': P(loc=(0, 0, 0.025 * abs(sn(t))), rot=(1.2 * sn(t * 2), 0, 0)), **level(1.2 * sn(t * 2)),
            'wFL': P(rot=(360 * t, 0, 0)), 'wFR': P(rot=(360 * t, 0, 0)), 'wBL': P(rot=(450 * t, 0, 0)), 'wBR': P(rot=(450 * t, 0, 0)),
            'neck1': P(rot=(9 + 3 * sn(t * 2), 0, 5 * sn(t))), 'neck2': P(rot=(7 + 3 * sn(t * 2, -0.15), 0, 4 * sn(t, -0.15))),
            'neck3': P(rot=(-4, 0, 3 * sn(t, -0.3))), 'head': P(rot=(-8 + 3 * sn(t * 2, -0.3), 0, -8 * sn(t, -0.2))),
            'jaw': P(rot=(6 * (0.5 + 0.5 * sn(t * 2)), 0, 0)), 'mast': P(rot=(-3 + 1.5 * sn(t * 2), 0, 0)),
            'carriage': P(loc=(0, 0, 0.1 + 0.04 * sn(t * 2, 0.3))), 'plate': P(rot=(0, 16 * sn(t * 2), 0)),
            'chain': P(rot=(14 + 8 * sn(t * 2, 0.2), 10 * sn(t * 2), 0)), 'cage': P(rot=(0, 0.8 * sn(t * 4), 0))})
    m.clip('move', 0.9, move, True)

    def attack(t):
        w = bump(t, 0.0, 0.28, 0.45); k = bump(t, 0.3, 0.52, 1.0)
        dy = 0.22 * w - 0.75 * k
        return merge(engine(t, 2.0), roll(-dy), snake(t, 10, 2), {
            'body': P(loc=(0, dy, 0.05 * w + 0.07 * k + 0.007 * 2 * sn(t * 9)), rot=(-3 * w + 4.5 * k + 0.6 * sn(t * 9, 0.25), 0.7 * sn(t * 9), 0)),
            **level(-3 * w + 4.5 * k),
            'mast': P(rot=(-7 * w + 9 * k, 0, 0)), 'carriage': P(loc=(0, 0, -0.1 * w + 0.5 * k)),
            'neck1': P(rot=(-12 * w + 18 * k, 0, 0)), 'neck2': P(rot=(-12 * w + 10 * k, 0, 0)), 'neck3': P(rot=(-8 * w - 20 * k, 0, 0)),
            'head': P(rot=(-16 * w + 16 * k, 0, 0)),
            'jaw': P(rot=(30 * bump(t, 0.04, 0.34, 0.52) - 13 * bump(t, 0.47, 0.54, 0.8), 0, 0)),
            'plate': P(rot=(0, 30 * sn(t * 3) * k, 0)), 'chain': P(rot=(-30 * k + 20 * w, 0, 0)), 'eyes': P(s=1 + 0.35 * k)})
    m.clip('attack', 0.62, attack, False)

    def hit(t):
        k = bump(t, 0.0, 0.25, 1.0)
        return merge(roll(-0.14 * k), snake(t, 14 * k, 1, 0.25), {
            'body': P(loc=(0, 0.14 * k, 0.07 * k), rot=(-4 * k, 2 * sn(t * 4) * k, 2 * k)), **level(-4 * k),
            'neck1': P(rot=(-10 * k, 6 * k, 0)), 'neck2': P(rot=(-9 * k, -8 * k, 0)), 'neck3': P(rot=(-6 * k, 0, 8 * k)),
            'head': P(rot=(-14 * k, 0, 14 * k)), 'jaw': P(rot=(16 * k, 0, 0)), 'mast': P(rot=(-5 * k, 0, 0)),
            'carriage': P(loc=(0, 0, 0.14 * k)), 'plate': P(rot=(0, 35 * k, 0)), 'cage': P(rot=(0, 3 * sn(t * 4) * k, 0)),
            'chain': P(rot=(-25 * k, 15 * k, 0)), 'eyes': P(s=1 - 0.4 * k)})
    m.clip('hit', 0.36, hit, False)

    # death: one last roar, the cage is thrown off, a wheel goes, and the neck comes down beside the forks
    tg = {
        'body': ((0, 0.1, 0.52), (2.5, 4, 0), 0.0),
        'wFL': ((2.25, 0.3, 0.215), (0, -90, 25), 0.04), 'wFR': ((-0.82, -0.6, 0.55), (0, -9, 0), 0.0),
        'wBL': ((0.78, 0.88, 0.42), (0, 0, 0), 0.0), 'wBR': ((-0.78, 0.88, 0.42), (0, 0, 0), 0.0),
        'mast': ((0, -1.12, 0.44), (9, 0, 2), 0.05), 'carriage': ((0, -1.44, 0.42), (4, 0, 2), 0.1),
        'plate': ((-0.5, -2.3, 0.03), (-90, 0, 25), 0.16),
        'cage': ((-1.3, 0.25, 0.8), (0, -90, 14), 0.0),
        'tail1': (TP[1], (0, 0, 0), 0.0),
    }
    tg.update(chain_targets(m, ['neck1', 'neck2', 'neck3', 'head'], H.p(0, -1.4, -0.1),
                            [(0, -0.08, 1.14), (0.5, -0.5, 1.6), (1.05, -0.9, 1.4), (1.72, -1.42, 0.93), (2.7, -2.36, 0.78)], delay=0.06, step=0.035))

    def death_x(t):
        r = bump(t, 0.0, 0.09, 0.22)
        a = seg(t, 0.2, 0.6)
        return merge(snake(t, 16 * (1 - a), 2, 0.2), {
            'neck1': P(rot=(-14 * r, 0, 0)), 'neck2': P(rot=(-14 * r, 0, 0)), 'neck3': P(rot=(-10 * r, 0, 0)), 'head': P(rot=(-24 * r, 0, 0)),
            'jaw': P(rot=(32 * r - 18 * seg(t, 0.3, 0.6), 0, 0)), 'body': P(rot=(-3 * r, 0, 2 * sn(t * 6) * r), loc=(0, 0, 0.04 * r)), **level(-3 * r), 'carriage': P(loc=(0, 0, 0.5 * r)),
            'eyes': P(s=1 + 0.5 * r - 0.85 * seg(t, 0.55, 0.95)), 'beacon': P(s=1 - 0.6 * seg(t, 0.5, 0.9)),
            'smoke': P(s=1 + 1.2 * bump(t, 0.1, 0.5, 1.0), loc=(0, 0, 0.4 * seg(t, 0.1, 0.9))),
            'tail2': P(rot=(0, 0, 7 * a)), 'tail4': P(rot=(0, 0, -9 * a)), 'tail6': P(rot=(0, 0, 8 * a)),
            'chain': P(rot=(40 * a, 0, 0))})
    scatter(m, tg, dur=1.9, extra=death_x)


# ------------------------------------------------------------------ boss_doorbuster
# The Doorbuster: a battering-ram golem of shop doors and shopping carts. Its chest is a pair of automatic
# sliding doors that breathe open on a red glow, its head a security shutter box, its shoulders upturned
# carts, and under its left arm it carries a train of nested carts skewered on a storefront bollard.

def cart(m, f, bone, s=1.3, col=None, red=None, wheels=True, handle=True, nv=6, tw=0.05):
    """Wire shopping cart in frame f (x across, nose toward -y, z up; origin at the middle of the basket).
    About 0.6 s wide, 0.9 s long and 1.05 s tall with its wheels: bars of 12 triangles each, heavy at the rims,
    over thin grey panels that stand in for the fine mesh (so a cart has mass at game distance instead of
    reading as a few hairlines)."""
    col = col or C('#d3dae0'); red = red or C('#d42a26'); blk = C('#1c1d22'); mesh = C('#727d89')
    L, h = 0.9 * s, 0.5 * s; wb, wf = 0.30 * s, 0.24 * s
    t = tw * s

    def cp(u, v, w):        # u -1..1 across, v -1 (nose) .. 1 (back), w 0 (floor of the basket) .. 1 (rim)
        half = (wf + (wb - wf) * (v + 1) / 2) * (0.8 + 0.2 * w)
        return f.p(u * half, v * L / 2 * (0.84 + 0.16 * w) + (1 - w) * 0.03 * s, (w - 0.5) * h)

    def R(a, b, th=t):
        return bar(m, a, b, th, col, bone)
    for u in (-0.94, 0.94):                                                     # the mesh of the two long walls
        m.fin([cp(u, -0.97, 0.03), cp(u, 0.97, 0.03), cp(u, 0.97, 0.97), cp(u, -0.97, 0.97)], 0.012 * s, mesh, bone, mat='satin')
    for v in (-0.96, 0.96):                                                     # nose and tail
        m.fin([cp(-0.97, v, 0.03), cp(0.97, v, 0.03), cp(0.97, v, 0.97), cp(-0.97, v, 0.97)], 0.012 * s, mesh, bone, mat='satin')
    for w, th in ((1, t * 1.9), (0, t * 1.4)):
        R(cp(-1, -1, w), cp(1, -1, w), th); R(cp(-1, 1, w), cp(1, 1, w), th)
        for u in (-1, 1):
            R(cp(u, -1, w), cp(u, 1, w), th)
    for u in (-1, 1):
        for v in (-1, 1):
            R(cp(u, v, 0), cp(u, v, 1), t * 1.5)
        for k in range(1, nv):
            R(cp(u, -1 + 2 * k / nv, 0), cp(u, -1 + 2 * k / nv, 1))
        for w in (0.36, 0.7):
            R(cp(u, -1, w), cp(u, 1, w))
    for v in (-1, 1):
        for k in range(1, 4):
            R(cp(-1 + 2 * k / 4, v, 0), cp(-1 + 2 * k / 4, v, 1))
        for w in (0.36, 0.7):
            R(cp(-1, v, w), cp(1, v, w))
    for k in range(1, 4):
        R(cp(-1 + 2 * k / 4, -1, 0), cp(-1 + 2 * k / 4, 1, 0))
    m.box(f.p(0, 0.03 * s, -h / 2 + 0.012 * s), ((wf + wb) * 0.8, L * 0.84, 0.02 * s), C('#6f7882'), bone, rot=f.R, mat='satin')       # floor of the basket: gives it mass from above
    for u in (-1, 1):
        m.box(cp(u, -1, 1), (0.07 * s, 0.07 * s, 0.07 * s), red, bone, rot=f.R, bevel=0.012 * s, mat='satin')                    # corner bumpers
    if handle:
        a = cp(-1, 1, 1) + f.d(0, 0.1 * s, 0.09 * s); b = cp(1, 1, 1) + f.d(0, 0.1 * s, 0.09 * s)
        m.cyl(a - f.d(0.03 * s, 0, 0), b + f.d(0.03 * s, 0, 0), 0.036 * s, red, bone, n=8, mat='satin')
        R(cp(-1, 1, 1), a, t * 1.2); R(cp(1, 1, 1), b, t * 1.2)
        m.box(f.p(0, L / 2 * 0.86, 0.06 * s), (wb * 1.5, 0.03 * s, 0.22 * s), red, bone, rot=f.r((-12, 0, 0)), mat='satin')      # child seat flap
    if wheels:
        zc = -h / 2 - 0.3 * s
        for u in (-1, 1):
            R(cp(u, 1, 0), f.p(u * wb * 0.85, L / 2 * 0.8, zc), t * 1.3)
            R(f.p(u * wb * 0.85, L / 2 * 0.8, zc), f.p(u * wf * 0.8, -L / 2 * 0.75, zc), t * 1.6)
            R(cp(u, -0.5, 0), f.p(u * wf * 0.8, -L / 2 * 0.6, zc), t * 1.1)
            for v, half in ((0.8, wb * 0.85), (-0.75, wf * 0.8)):
                c = f.p(u * half, v * L / 2, zc - 0.07 * s)
                m.cyl(c - f.d(0.028 * s, 0, 0), c + f.d(0.028 * s, 0, 0), 0.065 * s, blk, bone, n=8)
        R(f.p(-wf * 0.8, -L / 2 * 0.75, zc), f.p(wf * 0.8, -L / 2 * 0.75, zc), t * 1.6)
        R(f.p(-wb * 0.85, L / 2 * 0.8, zc), f.p(wb * 0.85, L / 2 * 0.8, zc), t * 1.3)


def crush(m, i0, f, sq=(1, 1, 0.6), shear=(0.0, 0.0), amp=0.05, seed=1):
    """Mangle every piece added since index i0, in frame f: squash, shear and dent."""
    rnd = random.Random(seed); ph = [rnd.uniform(0, 6.28) for _ in range(6)]
    Ri = f.R.inverted()
    for pc in m.pieces[i0:]:
        out = []
        for v in pc['v']:
            q = Ri @ (v - f.o)
            q = Vector((q.x * sq[0] + shear[0] * q.z, q.y * sq[1] + shear[1] * q.z, q.z * sq[2]))
            q += Vector((math.sin(q.y * 5 + ph[0]) + math.sin(q.z * 7 + ph[1]), math.sin(q.x * 6 + ph[2]) + math.sin(q.z * 5 + ph[3]),
                         math.sin(q.x * 5 + ph[4]) + math.sin(q.y * 6 + ph[5]))) * amp
            out.append(f.o + f.R @ q)
        pc['v'] = out


@model('boss_doorbuster', tris=24000, size=4.1)
def boss_doorbuster(m):
    CHR = C('#c6cfd7'); ALU = C('#9aa5b0'); STEEL = C('#59616c'); DK = C('#24262c'); RED = C('#d42a26'); GLASS = C('#a2dcf6'); YEL = C('#f6c81e')
    BLK = C('#1c1d22'); PAPER = C('#f3efe2'); CONC = C('#a09c92'); GLOW = C('#ff3a1e'); HOT = C('#ffb060'); RUB = C('#343842')
    m.bone('body', (0, 0, 1.6))
    m.bone('chest', (0, 0, 1.86), 'body')
    m.bone('doorL', (0.56, -0.12, 2.5), 'chest'); m.bone('doorR', (-0.56, -0.12, 2.5), 'chest')
    FF = Fr((0, -0.2, 3.72), (-32, 0, 0))                   # the slanted face: x across, z up the slope, -y out
    SH = FF.d(0, 0, 1)                                      # the way the shutter rolls
    m.bone('head', (0, 0, 3.44), 'chest'); m.bone('shutter', FF.p(0, -0.07, 0.3), 'head')
    m.bone('sign', (-0.3, -0.34, 3.08), 'chest'); m.bone('tape', (0.95, -0.3, 3.2), 'chest')
    m.bone('cartL', (1.34, 0.0, 3.3), 'chest'); m.bone('cartR', (-1.34, 0.0, 3.3), 'chest')
    m.bone('armL', (1.2, 0, 3.02), 'chest'); m.bone('ramL', (1.34, 0.03, 2.05), 'armL')
    m.bone('armR', (-1.2, 0, 3.02), 'chest'); m.bone('foreR', (-1.34, 0.03, 2.05), 'armR')
    m.bone('legL', (0.58, 0, 1.5), 'body'); m.bone('legR', (-0.58, 0, 1.5), 'body')
    m.bone('mat', (0, -0.34, 1.52), 'body')

    # ---- legs: a narrow glass door for a shin, a wet-floor sign for a kneecap, a cart undercarriage for a foot
    for sx, leg in ((1, 'legL'), (-1, 'legR')):
        x = sx * 0.58
        m.box((x, -0.12, 0.27), (0.76, 1.06, 0.16), CHR, leg, bevel=0.04, mat='satin')
        m.box((x, -0.12, 0.335), (0.62, 0.9, 0.06), DK, leg)
        m.box((x, -0.68, 0.27), (0.82, 0.11, 0.22), RED, leg, bevel=0.03, mat='satin')
        for k in range(5):
            m.box((x - 0.26 + 0.13 * k, -0.2, 0.37), (0.03, 0.84, 0.03), CHR, leg, mat='satin')
        for ux in (-1, 1):
            for yy in (0.3, -0.5):
                c = V((x + ux * 0.32, yy, 0.1))
                m.cyl(c - X * 0.05, c + X * 0.05, 0.1, BLK, leg, n=10)
                m.cyl(c - X * 0.056, c + X * 0.056, 0.045, ALU, leg, n=6, mat='satin')
                m.box(c + V((0, 0.02, 0.1)), (0.15, 0.07, 0.12), STEEL, leg, mat='satin')
        m.box((x, 0.02, 0.44), (0.48, 0.4, 0.2), STEEL, leg, bevel=0.03, mat='satin')
        for ux in (-1, 1):
            m.box((x + ux * 0.3, 0.02, 0.84), (0.12, 0.46, 0.66), ALU, leg, bevel=0.025, mat='satin')
        m.box((x, 0.02, 0.55), (0.72, 0.46, 0.11), ALU, leg, bevel=0.02, mat='satin')
        m.box((x, 0.02, 1.14), (0.72, 0.48, 0.11), ALU, leg, bevel=0.02, mat='satin')
        m.box((x, 0.02, 0.84), (0.5, 0.38, 0.5), GLASS, leg, mat='gloss')
        m.cyl((x - 0.27, -0.245, 0.8), (x + 0.27, -0.245, 0.8), 0.034, CHR, leg, n=6, mat='satin')
        m.fin([(x - 0.28, -0.28, 0.98), (x + 0.28, -0.28, 0.98), (x + 0.17, -0.34, 1.46), (x - 0.17, -0.34, 1.46)], 0.05, YEL, leg, mat='satin')
        m.box((x, -0.352, 1.27), (0.065, 0.02, 0.21), BLK, leg, rot=(-7, 0, 0)); m.box((x, -0.334, 1.08), (0.065, 0.02, 0.06), BLK, leg, rot=(-7, 0, 0))
        m.box((x, 0.02, 1.35), (0.58, 0.42, 0.4), STEEL, leg, bevel=0.04, mat='satin')
        m.box((x, 0.02, 1.35), (0.62, 0.34, 0.09), CHR, leg, bevel=0.02, mat='satin')
    # ---- pelvis: a door operator box with the welcome mat for a loincloth
    m.box((0, 0, 1.63), (1.52, 0.62, 0.36), STEEL, 'body', bevel=0.06, mat='satin')
    hazard(m, Fr((0, -0.315, 1.67)), 1.44, 0.14, 'body', a=YEL, b=BLK)
    m.box((0, -0.37, 1.12), (0.86, 0.05, 0.8), RUB, 'mat', bevel=0.015)
    for z in (0.76, 1.48):
        m.box((0, -0.4, z), (0.78, 0.014, 0.04), YEL, 'mat')
    for sx in (1, -1):
        m.box((sx * 0.38, -0.4, 1.12), (0.04, 0.014, 0.74), YEL, 'mat')
    text(m, Fr((0, -0.397, 1.14)), 'WELCOME', 0.13, PAPER, 'mat', dp=0.014)
    text(m, Fr((0, -0.397, 0.9)), 'SALE', 0.13, YEL, 'mat', dp=0.014)

    # ---- chest: the doorway
    m.box((0, 0, 3.27), (2.36, 0.58, 0.34), ALU, 'chest', bevel=0.05, mat='satin')
    m.box((0, 0, 1.9), (2.36, 0.58, 0.13), ALU, 'chest', bevel=0.03, mat='satin')
    for sx in (1, -1):
        m.box((sx * 1.09, 0, 2.5), (0.18, 0.5, 1.2), ALU, 'chest', bevel=0.03, mat='satin')
        m.box((sx * 1.19, 0, 3.27), (0.06, 0.62, 0.38), STEEL, 'chest', bevel=0.015, mat='satin')
        m.box((sx * 0.5, 0.275, 2.5), (0.82, 0.03, 1.0), GLASS, 'chest', mat='gloss')                 # back panes
    m.box((0, 0.14, 2.5), (2.0, 0.06, 1.2), DK, 'chest')
    m.box((0, 0.22, 2.5), (2.04, 0.08, 1.22), ALU, 'chest', mat='satin')
    m.box((0, 0.105, 2.5), (0.5, 0.02, 1.16), C('#d41c10'), 'chest', mat='glow')                      # the glow in the doorway
    m.ball((0, 0.04, 2.56), 0.2, GLOW, 'chest', mat='glow', sub=2)
    m.ball((0, -0.03, 2.56), 0.11, HOT, 'chest', mat='glow', sub=1)
    hazard(m, Fr((0, -0.295, 3.14)), 2.1, 0.075, 'chest', a=YEL, b=BLK)
    m.box((0, -0.31, 3.3), (0.42, 0.1, 0.2), BLK, 'chest', bevel=0.03, mat='satin')                   # door sensor
    m.ball((0, -0.365, 3.3), 0.08, GLOW, 'chest', mat='glow', sub=1)
    m.box((0.62, -0.295, 3.31), (0.5, 0.014, 0.12), PAPER, 'chest')
    text(m, Fr((0.62, -0.3, 3.265)), 'PUSH', 0.085, RED, 'chest', dp=0.012)
    m.box((0, 0.3, 3.0), (0.5, 0.04, 0.17), C('#ff3a1e'), 'chest', mat='glow')                        # EXIT, on its back
    text(m, Fr((0, 0.325, 2.94), (0, 0, 180)), 'EXIT', 0.12, PAPER, 'chest', dp=0.012)

    def leaf(cx, bone):
        y = -0.12; zc = 2.5
        for ux in (-1, 1):
            m.box((cx + ux * 0.375, y, zc), (0.075, 0.08, 1.2), ALU, bone, bevel=0.015, mat='satin')
        m.box((cx, y, zc + 0.565), (0.82, 0.08, 0.075), ALU, bone, bevel=0.015, mat='satin')
        m.box((cx, y, zc - 0.53), (0.82, 0.08, 0.14), ALU, bone, bevel=0.015, mat='satin')
        m.box((cx, y, zc + 0.04), (0.7, 0.035, 1.0), GLASS, bone, mat='gloss')
        m.cyl((cx - 0.34, y - 0.1, zc - 0.14), (cx + 0.34, y - 0.1, zc - 0.14), 0.036, CHR, bone, n=8, mat='satin')
        for ux in (-1, 1):
            m.box((cx + ux * 0.3, y - 0.06, zc - 0.14), (0.05, 0.1, 0.07), STEEL, bone, mat='satin')
        m.box((cx, y - 0.045, zc - 0.53), (0.7, 0.012, 0.1), CHR, bone, mat='satin')
        m.box((cx - 0.12, y - 0.02, zc + 0.3), (0.26, 0.012, 0.025), light(GLASS, 0.6), bone, rot=(0, 40, 0), mat='gloss')       # glint
        m.box((cx - 0.02, y - 0.02, zc + 0.22), (0.16, 0.012, 0.02), light(GLASS, 0.6), bone, rot=(0, 40, 0), mat='gloss')
    leaf(0.56, 'doorL'); leaf(-0.56, 'doorR')
    m.cyl((0.6, -0.15, 2.84), (0.6, -0.17, 2.84), 0.17, YEL, 'doorL', n=12)                           # sale sticker
    text(m, Fr((0.6, -0.172, 2.79)), 'SALE', 0.08, RED, 'doorL', dp=0.01)
    for a, L in ((20, 0.3), (75, 0.22), (140, 0.34), (200, 0.2), (255, 0.3), (320, 0.24)):            # cracked pane
        c0 = V((-0.62, -0.142, 2.36)); d = V((math.cos(rad(a)), 0, math.sin(rad(a))))
        bar(m, c0 + d * 0.03, c0 + d * L, 0.014, PAPER, 'doorR', d=0.008, side=Y, mat='gloss')
    # hanging sign, askew
    SF = Fr((-0.42, -0.36, 2.86), (0, 11, 0))
    m.box(SF.p(0, 0, 0), (0.78, 0.03, 0.34), RED, 'sign', rot=SF.R, bevel=0.012, mat='satin')
    m.box(SF.p(0, -0.012, 0), (0.72, 0.012, 0.28), PAPER, 'sign', rot=SF.R)
    text(m, Fr(SF.p(0, -0.02, -0.065), SF.R), 'CLOSED', 0.13, RED, 'sign', dp=0.012)
    for ux in (-1, 1):
        bar(m, SF.p(ux * 0.3, 0, 0.17), (-0.42 + ux * 0.16, -0.31, 3.1), 0.014, STEEL, 'sign')
    # security gates on its back, alarm lamps lit
    for sx in (1, -1):
        GF = Fr((sx * 0.78, 0.5, 3.25), (-8, sx * 9, 0))
        m.box(GF.p(0, 0, 0), (0.1, 0.5, 1.56), C('#e6e8e4'), 'chest', rot=GF.R, bevel=0.04, mat='satin')
        m.box(GF.p(0, 0, -0.05), (0.115, 0.3, 1.1), STEEL, 'chest', rot=GF.R, mat='satin')
        m.box(GF.p(0, 0, 0.72), (0.13, 0.26, 0.1), GLOW, 'chest', rot=GF.R, mat='glow')
        m.box(GF.p(0, 0, -0.78), (0.2, 0.6, 0.1), STEEL, 'chest', rot=GF.R, bevel=0.02, mat='satin')

    for k in range(9):                                                                                # sale bunting strung between the gates
        u = (k + 0.5) / 9; xx = -0.8 + 1.6 * u; zz = 3.92 - 0.42 * math.sin(u * math.pi)
        m.fin([(xx - 0.085, 0.8, zz), (xx + 0.085, 0.8, zz), (xx, 0.82, zz - 0.24)], 0.014, (RED, YEL, PAPER)[k % 3], 'chest')
        if k:
            u0 = (k - 0.5) / 9
            bar(m, (-0.8 + 1.6 * u0, 0.8, 3.92 - 0.42 * math.sin(u0 * math.pi)), (xx, 0.8, zz), 0.014, BLK, 'chest')
    for k in range(3):                                                                                # a column of nested carts strapped to its back
        cart(m, Fr((0, 0.62, 2.36 + 0.34 * k), (90, 0, 0)), 'chest', s=1.15, nv=7)
    for z in (2.2, 2.9):
        m.box((0, 0.62, z), (0.8, 0.7, 0.06), BLK, 'chest', bevel=0.015)
    for sx in (1, -1):                                                                                # bird spikes on the header
        for k in range(5):
            for yy in (-0.16, 0.12):
                m.cone((sx * (0.76 + 0.075 * k), yy, 3.43), (sx * (0.76 + 0.075 * k) + sx * 0.03 * (k % 2), yy - 0.03, 3.66), 0.022, 0.004, CHR, 'chest', n=4, mat='satin')
    # ---- head: a security shutter box with a slanted visor; the eyes burn behind the grille
    m.box((0, 0.14, 3.6), (1.24, 0.62, 0.34), STEEL, 'head', bevel=0.04, mat='satin')
    m.box((0, 0.17, 3.93), (1.42, 0.62, 0.42), ALU, 'head', bevel=0.07, mat='satin')                  # roller housing
    m.cyl((-0.66, -0.1, 4.0), (0.66, -0.1, 4.0), 0.165, CHR, 'head', n=10, mat='satin')               # the rolled shutter
    for k in range(7):
        m.box((-0.54 + 0.18 * k, 0.17, 4.145), (0.03, 0.5, 0.02), STEEL, 'head', mat='satin')
    m.box(FF.p(0, 0.13, 0.0), (1.16, 0.2, 0.66), DK, 'head', rot=FF.R)
    m.box(FF.p(0, 0.04, -0.37), (1.42, 0.3, 0.13), STEEL, 'head', rot=FF.R, bevel=0.035, mat='satin')
    hazard(m, Fr(FF.p(0, -0.115, -0.37), FF.R), 1.34, 0.095, 'head', a=YEL, b=BLK)
    for sx in (1, -1):
        m.box((sx * 0.72, 0.14, 3.93), (0.08, 0.72, 0.5), STEEL, 'head', bevel=0.02, mat='satin')
        m.box(FF.p(sx * 0.64, 0.05, -0.02), (0.15, 0.34, 0.74), STEEL, 'head', rot=FF.R, bevel=0.03, mat='satin')
        m.box(FF.p(sx * 0.28, 0.02, 0.0), (0.42, 0.06, 0.24), GLOW, 'head', rot=FF.r((0, sx * -14, 0)), mat='glow', bevel=0.05)
        m.box(FF.p(sx * 0.25, -0.012, -0.01), (0.16, 0.04, 0.14), HOT, 'head', rot=FF.r((0, sx * -14, 0)), mat='glow')
        m.cone((sx * 0.76, 0.14, 3.98), (sx * 1.0, 0.14, 4.1), 0.09, 0.15, RED, 'head', n=8, mat='satin')        # alarm horns
        m.cyl((sx * 1.0, 0.14, 4.1), (sx * 1.02, 0.14, 4.11), 0.11, GLOW, 'head', n=8, mat='glow')
    m.box(FF.p(0, -0.1, -0.49), (0.19, 0.08, 0.17), C('#d8a53a'), 'head', rot=FF.R, bevel=0.02, mat='satin')   # padlock
    m.torus(FF.p(0, -0.1, -0.4), 0.06, 0.02, CHR, 'head', rot=FF.r((90, 0, 0)), n=8, m=4, mat='satin')
    m.box(FF.p(0, -0.07, 0.27), (1.14, 0.05, 0.11), CHR, 'shutter', rot=FF.R, bevel=0.012, mat='satin')
    for z in (0.12, -0.03, -0.18):
        m.box(FF.p(0, -0.07, z), (1.14, 0.03, 0.03), CHR, 'shutter', rot=FF.R, mat='satin')
    for k in range(6):
        m.box(FF.p(-0.5 + 0.2 * k, -0.07, -0.03), (0.026, 0.026, 0.5), CHR, 'shutter', rot=FF.R, mat='satin')
    m.box(FF.p(0, -0.07, -0.28), (1.16, 0.06, 0.05), STEEL, 'shutter', rot=FF.R, bevel=0.012, mat='satin')

    # ---- shoulders: upturned carts, wheels in the air
    for sx, cb in ((1, 'cartL'), (-1, 'cartR')):
        Rm = _rotm((10, sx * 14, 0)) @ _rotm((0, 180, 0))
        cf = Fr((sx * 1.34, 0.0, 3.3), Rm)
        cart(m, cf, cb, s=1.1, nv=7)
        cart(m, Fr(cf.p(0, 0.34, 0.035), Rm), cb, s=1.1, nv=7)
        price_tag(m, cf.p(sx * -0.3, -0.5, 0.2), cb, s=2.6, col=YEL)
    # ---- arms
    for sx, ab in ((1, 'armL'), (-1, 'armR')):
        sh = V((sx * 1.2, 0, 3.02)); el = V((sx * 1.34, 0.03, 2.05))
        m.cyl(sh, el, 0.17, STEEL, ab, n=10, mat='satin', bevel=0.03)
        orb(m, sh, 0.27, DK, ab, 'satin', n=10)
        orb(m, el, 0.23, DK, ab, 'satin', n=10)
        i0 = len(m.pieces)
        af = Fr((sh + el) / 2, basis(el - sh, X) @ Matrix.Rotation(rad(-90), 3, 'X'))
        cart(m, af, ab, s=0.98, wheels=False, nv=5)
        crush(m, i0, af, sq=(0.8, 0.95, 0.85), shear=(0.12 * sx, 0.1), amp=0.035, seed=3 + sx)
    # the ram: bollard, concrete footing for a head, three nested carts, a SALE banner
    RF = Fr((1.36, -0.35, 1.7), (6, 0, 0))
    m.cyl(RF.p(0, 0.85, 0), RF.p(0, -1.5, 0), 0.2, YEL, 'ramL', n=12, mat='satin', bevel=0.03)
    for y in (0.72, -0.42):
        m.cyl(RF.p(0, y - 0.07, 0), RF.p(0, y + 0.07, 0), 0.208, BLK, 'ramL', n=12, mat='satin')
    m.box(RF.p(0, -1.84, 0), (0.76, 0.72, 0.76), CONC, 'ramL', rot=RF.r((0, 14, 0)), bevel=0.09)
    m.box(RF.p(0, -1.5, 0), (0.5, 0.1, 0.5), STEEL, 'ramL', rot=RF.r((0, 14, 0)), bevel=0.03, mat='satin')
    for (ux, uz) in ((0.2, 0.2), (-0.22, 0.14), (0.16, -0.22), (-0.18, -0.2), (0, 0)):
        m.cone(RF.p(ux, -2.15, uz), RF.p(ux * 1.5, -2.42 - 0.1 * (ux == 0), uz * 1.5), 0.05, 0.02, C('#6a4a3a'), 'ramL', n=5)       # rebar
    for (ux, uy, uz, sz) in ((0.39, -1.7, 0.1, 0.2), (-0.1, -1.9, 0.39, 0.24), (0.39, -1.95, -0.15, 0.16)):
        m.box(RF.p(ux, uy, uz), (0.03 if abs(ux) > 0.3 else sz, 0.05, sz if abs(ux) > 0.3 else 0.03), dark(CONC, 0.55), 'ramL', rot=RF.r((0, 14, 30)))
    m.cyl(RF.p(0, -1.4, 0), RF.p(0, -0.56, 0), 0.24, RED, 'ramL', n=12, mat='satin')                  # banner wrapped round it
    TXT = RF.R @ Matrix(((0, 1, 0), (-0.7071, 0, -0.7071), (-0.7071, 0, 0.7071))).transposed()
    text(m, Fr(RF.p(0.262, -0.98, 0.07), TXT), 'SALE', 0.25, PAPER, 'ramL', dp=0.02)
    m.fin([RF.p(0.1, -1.36, -0.22), RF.p(0.14, -0.9, -0.22), RF.p(0.2, -0.86, -0.6), RF.p(0.1, -1.0, -0.74), RF.p(0.16, -1.18, -0.56), RF.p(0.08, -1.3, -0.7)], 0.02, RED, 'ramL', mat='satin')
    for k, y in enumerate((0.0, 0.37, 0.74)):
        cart(m, Fr(RF.p(0, y, 0.0), RF.R), 'ramL', s=1.1, nv=7)
    for y in (-0.3, 0.55):
        m.box(RF.p(0, y, 0), (0.74 - 0.1 * (y < 0), 0.07, 0.6), BLK, 'ramL', rot=RF.R, bevel=0.015)
    m.cyl((1.34, 0.03, 2.05), RF.p(0, 0.3, 0.2), 0.12, STEEL, 'ramL', n=8, mat='satin')
    price_tag(m, RF.p(0.33, -0.3, 0.2), 'ramL', s=2.6, col=YEL)
    # right arm: forearm of door closers, a cart held open for a fist
    el = V((-1.34, 0.03, 2.05)); wr = V((-1.42, -0.3, 1.42))
    m.cyl(el, wr, 0.15, STEEL, 'foreR', n=10, mat='satin', bevel=0.03)
    m.box(el.lerp(wr, 0.55), (0.36, 0.3, 0.5), ALU, 'foreR', rot=basis(wr - el, X), bevel=0.04, mat='satin')
    m.box(el.lerp(wr, 0.55) + V((-0.19, 0, 0)), (0.02, 0.2, 0.36), YEL, 'foreR', rot=basis(wr - el, X))
    cart(m, Fr((-1.42, -0.42, 1.02), (90, 0, 0)), 'foreR', s=1.15)
    # receipts snagged on the header
    for k, (x0, L, w) in enumerate(((0.95, 1.5, 0.13), (1.06, 1.05, 0.1))):
        pts = [(x0, -0.31, 3.2)]
        for j in range(1, 7):
            pts.append((x0 + 0.05 * math.sin(j * 1.7 + k), -0.33 - 0.035 * j + 0.03 * math.sin(j * 2.3), 3.2 - L * j / 6))
        for j in range(6):
            a, b = V(pts[j]), V(pts[j + 1])
            m.box((a + b) / 2, (w, 0.012, (b - a).length + 0.01), PAPER, 'tape', rot=basis(b - a, X))
            if j:
                m.box((a + b) / 2 + V((0, -0.008, 0)), (w * 0.6, 0.008, 0.02), C('#8a8a90'), 'tape', rot=basis(b - a, X))

    # ---- animation
    animate(m, 'biped', body='body', head='head', arms=[('armL', 1), ('armR', -1)], legs=[('legL', 0), ('legR', 0.5)], attack='slam', death='collapse',
            stride=14, lean=4, dur_move=1.1, bob=0.0)
    plant(m, 14, 1.5, 0.7, 0.42)
    step = lambda t, ph: 0.16 * max(0.0, -math.cos(math.tau * (t + ph))) ** 1.5
    m.layer('move', lambda t: {'legL': P(loc=(0, 0, step(t, 0))), 'legR': P(loc=(0, 0, step(t, 0.5))), 'chest': P(loc=(0, 0, 0.05 * abs(sn(t, 0.25))))})
    breathe = lambda t, a=0.1: {'doorL': P(loc=(a * (0.5 + 0.5 * sn(t)), 0, 0)), 'doorR': P(loc=(-a * (0.5 + 0.5 * sn(t)), 0, 0))}
    dangle = lambda t, a=1.0, f=1: {'sign': P(rot=(4 * a * sn(t * f, 0.2), 8 * a * sn(t * f), 0)), 'mat': P(rot=(3 * a * sn(t * f, 0.3), 0, 0)),
                                    'tape': P(rot=(6 * a * sn(t * f, 0.1), 5 * a * sn(t * f * 2), 0)),
                                    'cartL': P(rot=(1.5 * a * sn(t * f * 2), 0, 0)), 'cartR': P(rot=(1.5 * a * sn(t * f * 2, 0.3), 0, 0))}
    m.clip('idle', 2.6, lambda t: merge(breathe(t), dangle(t), {'chest': P(loc=(0, 0, 0.025 * sn(t)), rot=(1.5 * sn(t), 0, 2 * sn(t, 0.25))), 'head': P(rot=(2.5 * sn(t, 0.1), 0, 5 * sn(t, 0.4))),
                                                             'armL': P(rot=(2 * sn(t, 0.3), 1.5 * sn(t), 0)), 'armR': P(rot=(3 * sn(t, 0.5), -2 * sn(t), 0)), 'shutter': P(loc=tuple(SH * (0.02 * sn(t * 2) - 0.14 * bump(t, 0.8, 0.86, 0.92)))),
                                                             'ramL': P(rot=(2 * sn(t, 0.4), 0, 0)), 'foreR': P(rot=(4 * sn(t, 0.2), 0, 0))}), True)
    override(m, 'move', lambda t: {'armL': P(rot=(5 * sn(t), 0, 0)), 'armR': P(rot=(11 * sn(t, 0.5), 0, 0))})
    m.layer('move', lambda t: merge(breathe(t * 2, 0.06), dangle(t, 2.2, 2), {'chest': P(rot=(0, 3 * sn(t), -5 * sn(t))), 'body': P(rot=(0, 2.5 * sn(t), 0)),
                                                                             'ramL': P(rot=(3 * sn(t * 2), 0, 0)), 'foreR': P(rot=(-10 + 6 * sn(t, 0.5), 0, 0))}))

    def attack(t):
        w = bump(t, 0.0, 0.28, 0.45); k = bump(t, 0.3, 0.52, 1.0)
        lean = -4 * w + 9 * k
        return merge(dangle(t, 3 * k, 2), {
            'body': P(loc=(0, 0.14 * w - 0.5 * k, 0), rot=(lean, 0, 9 * w - 11 * k)),
            'legL': P(rot=(-lean, 0, 0)), 'legR': P(rot=(-lean, 0, 0)),
            'chest': P(rot=(-3 * w + 5 * k, 0, 13 * w - 17 * k)),
            'armL': P(rot=(10 * w - 24 * k, 0, 0)), 'ramL': P(loc=(0, 0.5 * w - 0.85 * k, 0.12 * k), rot=(-5 * w + 20 * k, 0, 0)),
            'armR': P(rot=(-22 * w + 34 * k, 0, 0)), 'foreR': P(rot=(-20 * w + 10 * k, 0, 0)),
            'head': P(rot=(-8 * w + 11 * k, 0, -10 * w + 14 * k)), 'shutter': P(loc=tuple(SH * (0.08 * w - 0.12 * k))),
            'doorL': P(loc=(0.3 * w - 0.14 * k, 0, 0)), 'doorR': P(loc=(-0.3 * w + 0.14 * k, 0, 0))})
    m.clip('attack', 0.62, attack, False)

    def hit(t):
        k = bump(t, 0.0, 0.25, 1.0)
        return merge(dangle(t, 3 * k, 1), {
            'chest': P(loc=(0, 0.1 * k, 0), rot=(-8 * k, 0, 5 * k)), 'head': P(rot=(-12 * k, 0, 9 * k)), 'body': P(rot=(0, 0, 3 * k)),
            'armL': P(rot=(-8 * k, 6 * k, 0)), 'armR': P(rot=(-22 * k, -14 * k, 0)), 'foreR': P(rot=(-18 * k, 0, 0)),
            'cartL': P(loc=(0, 0, 0.09 * k), rot=(0, 6 * k, 0)), 'cartR': P(loc=(0, 0, 0.09 * k), rot=(0, -6 * k, 0)),
            'doorL': P(loc=(0.28 * k, 0, 0)), 'doorR': P(loc=(-0.28 * k, 0, 0)), 'shutter': P(loc=tuple(SH * (-0.14 * bump(t, 0, 0.2, 0.9))))})
    m.clip('hit', 0.36, hit, False)
    flipL = _rotm((0, 0, 35)) @ (_rotm((10, 14, 0)) @ _rotm((0, 180, 0))).inverted()
    flipR = _rotm((0, 0, -150)) @ (_rotm((10, -14, 0)) @ _rotm((0, 180, 0))).inverted()
    scatter(m, {
        'body': ((0, 0.2, 0.22), (0, 0, 12), 0.08),
        'legL': ((1.95, -0.35, 0.42), (0, 90, 18), 0.1), 'legR': ((-1.95, 0.45, 0.42), (0, -90, -14), 0.14),
        'mat': ((0.1, -0.5, 0.05), (-90, 0, 8), 0.1),
        'chest': ((0, -0.55, 0.42), (90, 0, 4), 0.1),
        'doorL': ((1.25, -2.35, 0.14), (90, 0, 28), 0.0), 'doorR': ((-1.3, -2.0, 0.14), (90, 0, -22), 0.03),
        'sign': ((-0.9, -3.0, 0.03), (-90, 0, -30), 0.06), 'tape': ((0.3, -2.9, 0.03), (-90, 0, 50), 0.08),
        'head': ((0.45, -3.2, 0.51), (-90, 0, 20), 0.12),
        'cartL': ((2.5, -1.2, 0.77), flipL, 0.05), 'cartR': ((-2.5, -0.9, 0.77), flipR, 0.09),
        'armL': ((1.45, 0.95, 0.33), (90, 0, -30), 0.12), 'ramL': ((2.2, -1.7, 0.44), (0, 90, 24), 0.04),
        'armR': ((-1.3, 1.1, 0.33), (90, 0, 25), 0.16), 'foreR': ((-2.1, -2.4, 0.89), (90, 0, -35), 0.1),
    }, dur=1.7, extra=lambda t: {'shutter': P(loc=tuple(SH * (-0.24 * seg(t, 0.03, 0.12)))),
                                                'doorL': P(loc=(0.3 * bump(t, 0.0, 0.06, 0.14), 0, 0)), 'doorR': P(loc=(-0.3 * bump(t, 0.0, 0.06, 0.14), 0, 0))})


# ------------------------------------------------------------------ boss_liquidator
# The Liquidator: an ornate burgundy-and-gold cash register the size of a house, walking on four cast-iron
# paws. The display windows are its eyes, the keys its teeth, the cash drawer its jaw, and receipt tape
# lashes out of the printer and both flanks.

def ribbon(m, pts, wdirs, W, T, col, bone, mat='matte'):
    """Flat tape through pts; wdirs is the width direction at each point."""
    bm = bmesh.new(); rings = []
    for i, (p, w) in enumerate(zip(pts, wdirs)):
        tan = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        n = tan.cross(w).normalized()
        rings.append([bm.verts.new(p + w * W / 2 + n * T / 2), bm.verts.new(p - w * W / 2 + n * T / 2),
                      bm.verts.new(p - w * W / 2 - n * T / 2), bm.verts.new(p + w * W / 2 - n * T / 2)])
    for a, b in zip(rings, rings[1:]):
        for k in range(4):
            bm.faces.new((a[k], a[(k + 1) % 4], b[(k + 1) % 4], b[k]))
    bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    return m._add(bm, col, bone, mat, None, 40)


def tape_whip(m, name, ctrl, parent, W=0.42, T=0.03, nb=4, step=0.2, w0=(0, 1, 0), paper=None, red=None, ink=None):
    """Receipt-tape whip along a Catmull-Rom path through ctrl, on nb bones name1..nameN. The tape is skinned
    across the joints (each cross-section blends its bone with the neighbour it is nearer to, half and half at
    the joint itself), so it bends in a smooth curve instead of kinking where two bones meet. Red edge stripes
    and printed lines on both faces. Returns [(bone, pivot, direction to the next pivot, width axis)]."""
    def wts_at(b, u, last):
        """Weights for a cross-section u = 0..1 along bone b's stretch of tape."""
        me = '%s%d' % (name, b + 1)
        if u < 0.5 and b > 0:
            k = 0.5 * (1 - ease(u / 0.5)); return {me: 1 - k, '%s%d' % (name, b): k}
        if u > 0.5 and b < last:
            k = 0.5 * ease((u - 0.5) / 0.5); return {me: 1 - k, '%s%d' % (name, b + 2): k}
        return {me: 1.0}
    paper = paper or C('#f6f3ea'); red = red or C('#d42a26'); ink = ink or C('#6f6f78')
    path = Path(ctrl, [1] * len(ctrl))
    P_ = [path.pos(s) for s in path.steps(0, len(ctrl) - 1 - 1e-3, step)]
    w = V(w0).normalized(); Wd = []
    for i, p in enumerate(P_):
        tan = (P_[min(i + 1, len(P_) - 1)] - P_[max(i - 1, 0)]).normalized()
        w = (w - tan * w.dot(tan)).normalized(); Wd.append(w.copy())
    n = len(P_) - 1
    per = int(math.ceil(n / nb))
    last = int(math.ceil(n / per)) - 1
    info = []
    for b in range(nb):
        i0 = b * per; i1 = min(n, (b + 1) * per)
        if i0 >= n:
            break
        bone = '%s%d' % (name, b + 1)
        m.bone(bone, P_[i0], parent if b == 0 else '%s%d' % (name, b))
    for b in range(last + 1):
        i0 = b * per; i1 = min(n, (b + 1) * per)
        bone = '%s%d' % (name, b + 1)
        ps, ws = P_[i0:i1 + 1], Wd[i0:i1 + 1]
        ring_w = [wts_at(b, (i - i0) / max(1, i1 - i0), last) for i in range(i0, i1 + 1)]
        pc = ribbon(m, ps, ws, W, T, paper, bone)
        pc['w'] = [ring_w[k // 4] for k in range(len(pc['v']))]                   # ribbon(): four verts a ring, in order
        for sg in (1, -1):
            pc = ribbon(m, [p + w_ * sg * (W / 2 - 0.035) for p, w_ in zip(ps, ws)], ws, 0.05, T + 0.014, red, bone)
            pc['w'] = [ring_w[k // 4] for k in range(len(pc['v']))]
        for i in range(i0, i1):
            mid = (P_[i] + P_[i + 1]) / 2; tan = (P_[i + 1] - P_[i]).normalized()
            k = (i * 7) % 3
            pc = m.box(mid + Wd[i] * (0.03 * (k - 1)), (W * (0.5, 0.34, 0.44)[k], T + 0.012, step * 0.22), ink, bone, rot=basis(tan, Wd[i]))
            wm = wts_at(b, (i + 0.5 - i0) / max(1, i1 - i0), last)
            pc['w'] = [wm for _ in pc['v']]                                         # a printed line rides the paper under it
        info.append((bone, P_[i0].copy(), (P_[i1] - P_[i0]).normalized(), Wd[i0].copy(), (P_[i1] - P_[i0]).length))
    return info


def lay_tape(info, start, heading, bend=0.0, z=0.05, delay=0.0):
    """fall_apart targets that drop a tape whip flat on the floor from `start`, heading along `heading` (deg,
    0 = toward +X, 90 = +Y) and turning by `bend` degrees a bone."""
    out = {}
    q = V(start).copy()
    a = heading
    for i, (bone, p, d0, w0, L) in enumerate(info):
        q.z = z[i] if isinstance(z, (tuple, list)) else z
        d1 = Vector((math.cos(rad(a)), math.sin(rad(a)), 0))
        w0 = (w0 - d0 * w0.dot(d0)).normalized()
        M0 = Matrix((d0, w0, d0.cross(w0))).transposed()
        w1 = Z.cross(d1)
        if w1.dot(w0) < 0:
            w1 = -w1
        M1 = Matrix((d1, w1, d1.cross(w1))).transposed()
        out[bone] = (q.copy(), M1 @ M0.inverted(), delay + 0.03 * i)
        q = q + d1 * L; a += bend
    return out


def tape_pose(info, dirs):
    """Local Euler angles (deg) that point each bone of a tape whip along dirs (base first), tape lying level.
    The pieces stay joined, so a clip can blend toward the pose with rotations alone."""
    out = {}; prev = Matrix.Identity(3)
    for (bone, p, d0, w0, L), d1 in zip(info, dirs):
        d1 = V(d1).normalized()
        w0 = (w0 - d0 * w0.dot(d0)).normalized()
        M0 = Matrix((d0, w0, d0.cross(w0))).transposed()
        w1 = Z.cross(d1)
        w1 = w1.normalized() if w1.length > 0.2 else X.copy()
        if w1.dot(w0) < 0:
            w1 = -w1                                         # never flip the tape over
        M1 = Matrix((d1, w1, d1.cross(w1))).transposed()
        Rw = M1 @ M0.inverted()
        e = (prev.inverted() @ Rw).to_euler('XYZ')
        out[bone] = (math.degrees(e.x), math.degrees(e.y), math.degrees(e.z))
        prev = Rw
    return out


def scroll(m, f, bone, s, col, r=0.035, n=5, mat='satin'):
    """Gold S-scroll (two spirals) in frame f's XZ plane, about 2 s tall, lying on the surface (facing -y)."""
    low = []
    for k in range(12):
        u = k / 11
        a = math.pi / 2 - 2.5 * math.pi * (1 - u); rr = s * (0.1 + 0.4 * u)
        low.append((rr * math.cos(a), -0.5 * s + rr * math.sin(a)))
    pts = low + [(-x, -z) for x, z in reversed(low)][1:]
    radii = [r * (0.45 + 0.55 * math.sin(math.pi * i / (len(pts) - 1))) for i in range(len(pts))]
    return m.tube([f.p(x, -r * 0.5, z) for x, z in pts], radii, col, bone, fuse=None, n=n, sub=1, mat=mat)


@model('boss_liquidator', tris=24500, size=4.55)
def boss_liquidator(m):
    BURG = C('#7d1626'); BURG2 = C('#9e2233'); GOLD = C('#f2c440'); GOLDD = C('#b8862a'); IVORY = C('#f3ebd4'); REDK = C('#d02a22')
    IRON = C('#2c2e35'); INK = C('#140a0c'); PAPER = C('#f6f3ea'); AMB = C('#ffb020'); HOT = C('#ffe9a0'); RGLOW = C('#ff2a14'); WOOD = C('#5a3420')
    KF = Fr((0, -1.075, 2.2), (-43.7, 0, 0))                 # the key bank: x across, z up the slope, -y out
    FF = Fr((0, -0.63, 3.33), (-14, 0, 0))                   # the face
    m.bone('body', (0, 0, 1.1))
    LEGS = (('legFL', 1, -1), ('legFR', -1, -1), ('legBL', 1, 1), ('legBR', -1, 1))
    for nm, sx, sy in LEGS:
        m.bone(nm, (sx * 1.62, sy * 1.2, 0.72), 'body')
    m.bone('drawer', (0, -1.6, 1.2), 'body'); m.bone('coinsA', (0.9, -1.25, 1.0), 'drawer'); m.bone('coinsB', (-0.9, -1.25, 1.0), 'drawer')
    m.bone('crank', (-2.05, 0.6, 2.3), 'body'); m.bone('bell', (0, 0.75, 3.9), 'body')
    m.bone('eyeL', FF.p(0.88, -0.1, 0), 'body'); m.bone('eyeR', FF.p(-0.88, -0.1, 0), 'body')
    m.bone('flagA', (0, -0.15, 3.9), 'body'); m.bone('flagB', (0, -0.15, 3.9), 'body')
    m.bone('keysA', KF.p(0, 0, 0), 'body'); m.bone('keysB', KF.p(0, 0, 0), 'body')

    # ---- cabinet
    m.box((0, 0, 0.72), (4.3, 3.4, 0.3), BURG, 'body', bevel=0.07, mat='gloss')
    m.box((0, 0, 0.6), (4.36, 3.46, 0.09), GOLD, 'body', bevel=0.03, mat='satin')
    m.box((0, 0.04, 1.2), (4.1, 3.12, 0.72), BURG, 'body', bevel=0.08, mat='gloss')
    m.box((0, -1.5, 1.2), (3.5, 0.1, 0.58), INK, 'body')
    m.box((0, 0, 1.6), (4.34, 3.44, 0.12), GOLD, 'body', bevel=0.04, mat='satin')
    m.box((0, 0.52, 2.25), (4.0, 2.16, 1.2), BURG, 'body', bevel=0.08, mat='gloss')
    m.box(KF.p(0, 0.16, 0), (3.84, 0.3, 1.52), BURG2, 'body', rot=KF.R, bevel=0.04, mat='gloss')
    m.box((0, 0.2, 3.33), (3.7, 1.62, 1.0), BURG, 'body', bevel=0.1, mat='gloss')
    m.box((0, 0.2, 3.86), (3.86, 1.78, 0.11), GOLD, 'body', bevel=0.04, mat='satin')
    m.box((0, 0.2, 2.86), (3.86, 1.78, 0.1), GOLD, 'body', bevel=0.04, mat='satin')
    for sx in (1, -1):
        m.fin([(sx * 1.96, -1.62, 1.66), (sx * 1.96, -0.52, 2.8), (sx * 1.96, -0.52, 1.66)], 0.16, BURG, 'body', mat='gloss')         # cheeks of the key bank
        bar(m, (sx * 1.98, -1.66, 1.68), (sx * 1.98, -0.5, 2.86), 0.13, GOLD, 'body', bevel=0.03)
        for sy in (1, -1):                                                                            # corner columns
            m.cyl((sx * 2.02, sy * 1.56, 0.86), (sx * 2.02, sy * 1.56, 1.54), 0.11, GOLD, 'body', n=8, mat='satin', bevel=0.02)
        m.cyl((sx * 1.98, 1.56, 1.68), (sx * 1.98, 1.56, 2.82), 0.09, GOLD, 'body', n=8, mat='satin', bevel=0.02)
        # side panels: gold frame, scrollwork, the slot the tape comes out of
        SF = Fr((sx * 2.005, 0.55, 2.25), (0, 0, sx * 90))
        for (cx, cz, w_, h_) in ((0, 0.5, 1.9, 0.07), (0, -0.5, 1.9, 0.07), (0.95, 0, 0.07, 1.07), (-0.95, 0, 0.07, 1.07)):
            m.box(SF.p(cx, -0.02, cz), (w_, 0.06, h_), GOLD, 'body', rot=SF.R, bevel=0.02, mat='satin')
        scroll(m, Fr(SF.p(0.5 * sx, 0, 0), SF.R @ _rotm((0, 90, 0))), 'body', 0.4, GOLD)
        scroll(m, Fr(SF.p(-0.45 * sx, 0, 0), SF.R @ _rotm((0, 90, 0))), 'body', 0.34, GOLD)
        LF = Fr((sx * 2.055, 0.0, 1.2), (0, 0, sx * 90))
        m.box(LF.p(0, 0, 0), (2.6, 0.03, 0.46), BURG2, 'body', rot=LF.R, bevel=0.012, mat='gloss')
        scroll(m, Fr(LF.p(0.7, -0.02, 0), LF.R @ _rotm((0, 90, 0))), 'body', 0.26, GOLD, r=0.03)
        scroll(m, Fr(LF.p(-0.7, -0.02, 0), LF.R @ _rotm((0, -90, 0))), 'body', 0.26, GOLD, r=0.03)
        m.cyl(LF.p(0, -0.01, 0), LF.p(0, -0.06, 0), 0.17, GOLD, 'body', n=10, mat='satin', bevel=0.02)
        m.box((sx * 2.0, -0.32, 2.36), (0.1, 0.74, 0.3), GOLD, 'body', rot=(0, 0, sx * -8), bevel=0.03, mat='satin')                  # tape slot
        m.box((sx * 2.05, -0.32, 2.36), (0.04, 0.56, 0.07), INK, 'body', rot=(0, 0, sx * -8))
    # back: service door and vents
    m.box((0, 1.615, 2.25), (2.6, 0.04, 0.9), BURG2, 'body', bevel=0.012, mat='gloss')
    for k in range(5):
        m.box((0, 1.64, 1.95 + 0.15 * k), (1.8, 0.03, 0.06), INK, 'body')
    scroll(m, Fr((0, 1.02, 3.33), (0, 90, 180)), 'body', 0.5, GOLD, r=0.045)
    for sx in (1, -1):
        scroll(m, Fr((sx * 1.2, 1.02, 3.33), (0, 0, 180)), 'body', 0.3, GOLD)
    # ---- the face: two price windows for eyes, gold lids, a keyhole nose
    m.box(FF.p(0, 0.03, 0), (3.56, 0.14, 0.9), BURG2, 'body', rot=FF.R, bevel=0.04, mat='gloss')
    for z in (0.47, -0.47):
        m.box(FF.p(0, -0.03, z), (3.6, 0.1, 0.08), GOLD, 'body', rot=FF.R, bevel=0.025, mat='satin')
    for sx, eb in ((1, 'eyeL'), (-1, 'eyeR')):
        m.box(FF.p(sx * 0.88, -0.04, 0), (1.42, 0.08, 0.7), INK, 'body', rot=FF.R, bevel=0.03)
        m.box(FF.p(sx * 0.88, -0.09, 0), (1.24, 0.04, 0.52), AMB, eb, rot=FF.R, mat='glow', bevel=0.03)
        text(m, Fr(FF.p(sx * 0.88 - sx * 0.14, -0.1, -0.2), FF.R), '$', 0.4, C('#5e0c08'), eb, dp=0.03, th=0.085)
        m.fin([FF.p(sx * 0.1, -0.15, 0.43), FF.p(sx * 1.66, -0.15, 0.43), FF.p(sx * 1.66, -0.15, 0.27), FF.p(sx * 0.1, -0.15, -0.06)], 0.09, GOLD, 'body', mat='satin')    # angry lids
        for (cx, cz, w_, h_) in ((0, -0.36, 1.5, 0.07), (0.73, 0, 0.07, 0.74), (-0.73, 0, 0.07, 0.74)):
            m.box(FF.p(sx * 0.88 + cx, -0.1, cz), (w_, 0.08, h_), GOLD, 'body', rot=FF.R, bevel=0.02, mat='satin')
        scroll(m, Fr(FF.p(sx * 1.72, 0.02, 0), FF.R), 'body', 0.2, GOLD, r=0.028)
    m.cyl(FF.p(0, -0.04, -0.12), FF.p(0, -0.14, -0.12), 0.15, GOLD, 'body', n=10, mat='satin', bevel=0.025)
    m.cyl(FF.p(0, -0.14, -0.08), FF.p(0, -0.16, -0.08), 0.05, INK, 'body', n=6)
    m.box(FF.p(0, -0.15, -0.16), (0.045, 0.02, 0.12), INK, 'body', rot=FF.R)
    # pop-up price flags: a crown that drops to a scowl in the middle
    for k, (x, z, tx) in enumerate(((-1.5, 4.36, '5'), (-1.0, 4.26, '9'), (-0.5, 4.17, '%'), (0, 4.1, '0'), (0.5, 4.17, '$'), (1.0, 4.26, '9'), (1.5, 4.36, '5'))):
        fb = 'flagA' if k % 2 == 0 else 'flagB'
        m.box((x, -0.15, (3.9 + z) / 2 - 0.1), (0.05, 0.03, z - 3.9), GOLDD, fb, mat='satin')
        TF = Fr((x, -0.17, z), (-10, 0, (x * -6)))
        m.box(TF.p(0, 0, 0), (0.42, 0.035, 0.36), IVORY, fb, rot=TF.R, bevel=0.012)
        m.box(TF.p(0, 0, 0.15), (0.42, 0.04, 0.05), REDK, fb, rot=TF.R)
        text(m, Fr(TF.p(0, -0.02, -0.14), TF.R), tx, 0.22, REDK if k % 2 else INK, fb, dp=0.014, th=0.045)
    m.box((0, 0.2, 3.925), (3.56, 1.5, 0.06), BURG, 'body', bevel=0.02, mat='gloss')                 # roof
    m.box((0, -0.15, 3.94), (3.4, 0.16, 0.06), INK, 'body')
    arch = [(1.25 * math.cos(math.pi * k / 12), 0.2, 3.95 + 0.62 * math.sin(math.pi * k / 12)) for k in range(13)]
    m.fin(arch, 0.1, BURG2, 'body', mat='gloss')                                                     # arched crest behind the flags
    m.tube([(x * 1.02, y, 3.95 + (z - 3.95) * 1.04) for x, y, z in arch], 0.055, GOLD, 'body', fuse=None, n=6, sub=1, mat='satin')
    scroll(m, Fr((0, 0.14, 4.2), (0, 90, 0)), 'body', 0.3, GOLD, r=0.035)
    scroll(m, Fr((0, 0.26, 4.2), (0, 90, 180)), 'body', 0.3, GOLD, r=0.035)
    for sx in (1, -1):
        scroll(m, Fr((sx * 1.3, 0.55, 3.96), (90, 0, 90)), 'body', 0.26, GOLD, r=0.03)
    # ---- keys: three rows of them, like teeth, and a row of ivory pegs over the drawer
    for row, z in enumerate((-0.5, -0.06, 0.38)):
        kb = 'keysB' if row == 1 else 'keysA'
        for col in range(8):
            x = -1.54 + 0.44 * col + (0.1 if row == 1 else 0)
            if row == 2 and col >= 6:
                continue
            kc = REDK if (row, col) in ((0, 7), (1, 0), (2, 3)) else INK if (row, col) in ((0, 0), (2, 5)) else IVORY
            m.cyl(KF.p(x, 0.02, z), KF.p(x, -0.11, z), 0.055, GOLDD, kb, n=6, mat='satin')
            m.cyl(KF.p(x, -0.085, z), KF.p(x, -0.115, z), 0.195, GOLD, kb, n=10, mat='satin')
            m.cyl(KF.p(x, -0.1, z), KF.p(x, -0.18, z), 0.165, kc, kb, n=10, mat='gloss', bevel=0.03)
    for k in range(9):
        x = -1.52 + 0.38 * k
        m.cone((x, -1.7, 1.66), (x, -1.76, 1.3 - 0.05 * (k % 2)), 0.125, 0.05, IVORY, 'body', n=6, mat='gloss')
    # receipt printer on the top of the key bank
    m.box(KF.p(1.36, -0.06, 0.52), (0.92, 0.3, 0.4), GOLD, 'body', rot=KF.R, bevel=0.05, mat='satin')
    m.box(KF.p(1.36, -0.215, 0.52), (0.62, 0.02, 0.08), INK, 'body', rot=KF.R)
    for k in range(7):
        m.cone(KF.p(1.1 + 0.087 * k, -0.2, 0.44), KF.p(1.1 + 0.087 * k, -0.27, 0.44), 0.035, 0.0, IVORY, 'body', n=4)

    # ---- the cash drawer: its jaw. Tray of coins on a red glow, the Vane mark on the front
    DY = -0.32                                               # how far it hangs open at rest
    m.box((0, -1.83 + DY, 1.2), (3.6, 0.17, 0.68), BURG2, 'drawer', bevel=0.045, mat='gloss')
    for (cx, cz, w_, h_) in ((0, 0.29, 3.5, 0.07), (0, -0.29, 3.5, 0.07), (1.72, 0, 0.07, 0.65), (-1.72, 0, 0.07, 0.65)):
        m.box((cx, -1.925 + DY, 1.2 + cz), (w_, 0.06, h_), GOLD, 'drawer', bevel=0.02, mat='satin')
    LG = Fr((0, -1.93 + DY, 1.2))
    for a, b in (((-0.5, 0.06), (0, 0.27)), ((0, 0.27), (0.5, 0.06)), ((-0.3, 0.03), (0, -0.24)), ((0, -0.24), (0.3, 0.03))):       # the Vane mark: a roof over a V
        bar(m, LG.p(a[0], -0.03, a[1]), LG.p(b[0], -0.03, b[1]), 0.085, GOLD, 'drawer', d=0.07, side=Y, bevel=0.02, ext=0.06)
    for sx in (1, -1):
        scroll(m, Fr(LG.p(sx * 1.12, -0.005, 0), _rotm((0, 90 * sx, 0))), 'drawer', 0.2, GOLD, r=0.03)
        m.cyl(LG.p(sx * 0.72, -0.01, 0), LG.p(sx * 0.72, -0.1, 0), 0.085, GOLD, 'drawer', n=8, mat='satin', bevel=0.02)       # pulls
    m.box((0, -1.02 + DY, 0.92), (3.4, 1.6, 0.06), INK, 'drawer')
    for sx in (1, -1):
        m.box((sx * 1.7, -1.02 + DY, 1.14), (0.07, 1.6, 0.5), BURG, 'drawer', bevel=0.02, mat='gloss')
    m.box((0, -1.04 + DY, 0.965), (3.3, 1.5, 0.03), RGLOW, 'drawer', mat='glow')
    for k in range(4):
        m.box((-1.02 + 0.68 * k, -0.9 + DY, 1.08), (0.05, 1.3, 0.24), GOLDD, 'drawer', mat='satin')
    rnd = random.Random(11)
    for sx, cb in ((1, 'coinsA'), (-1, 'coinsB')):                                                    # coin stacks and loose coins
        for k in range(5):
            x = sx * (0.22 + 0.3 * k); h = 0.1 + 0.05 * ((k * 3) % 4)
            m.cyl((x, -1.6 + DY, 0.98), (x, -1.6 + DY, 0.98 + h), 0.13, GOLD, cb, n=8, mat='satin', bevel=0.015)
            m.cyl((x, -1.6 + DY, 0.98 + h), (x + 0.02, -1.59 + DY, 1.0 + h), 0.13, GOLDD, cb, n=8, mat='satin')
        for k in range(16):
            x = sx * rnd.uniform(0.12, 1.5); y = rnd.uniform(-1.42, -0.95) + DY; z = 1.0 + rnd.uniform(0, 0.05)
            m.cyl((x, y, z), (x + rnd.uniform(-0.01, 0.01), y + rnd.uniform(-0.01, 0.01), z + 0.035), 0.125, GOLD if k % 3 else GOLDD, cb, n=8, mat='satin')
    # ---- crank on its right, bell on top
    m.cyl((-2.02, 0.6, 2.3), (-2.3, 0.6, 2.3), 0.15, GOLD, 'body', n=10, mat='satin', bevel=0.03)
    m.cyl((-2.26, 0.6, 2.3), (-2.42, 0.6, 2.3), 0.11, GOLDD, 'crank', n=8, mat='satin')
    bar(m, (-2.38, 0.6, 2.3), (-2.38, 0.26, 2.98), 0.14, GOLD, 'crank', d=0.07, side=X, bevel=0.025, ext=0.12)
    m.cyl((-2.36, 0.26, 2.98), (-2.84, 0.26, 2.98), 0.1, WOOD, 'crank', n=8, mat='satin', bevel=0.03)
    m.cyl((-2.84, 0.26, 2.98), (-2.88, 0.26, 2.98), 0.115, GOLD, 'crank', n=8, mat='satin')
    m.cyl((0, 0.75, 3.9), (0, 0.75, 4.12), 0.07, GOLDD, 'body', n=6, mat='satin')
    m.lathe([(0, 0.62), (0.1, 0.6), (0.26, 0.5), (0.36, 0.34), (0.42, 0.14), (0.47, 0.0), (0.4, 0.0), (0, 0.06)], GOLD, 'bell', base=(0, 0.75, 3.95), n=12, mat='satin', thr=60)
    m.ball((0, 0.75, 4.6), 0.07, GOLD, 'bell', mat='satin', sub=1)
    m.cyl((0.5, 0.75, 3.92), (0.56, 0.75, 4.2), 0.03, GOLDD, 'bell', n=5, mat='satin')
    m.ball((0.53, 0.75, 4.22), 0.08, GOLDD, 'bell', mat='satin', sub=1)

    # ---- four cast-iron paws
    for nm, sx, sy in LEGS:
        x, y = sx * 1.62, sy * 1.2
        m.ell((x, y, 0.56), (0.46, 0.46, 0.34), IRON, nm, fuse='f', mat='satin')
        m.ell((x + sx * 0.06, y - 0.2, 0.26), (0.5, 0.56, 0.26), IRON, nm, fuse='f', mat='satin')
        for k in (-1, 0, 1):
            tx = x + sx * 0.06 + k * 0.3; ty = y - 0.68 - 0.06 * (k == 0)
            m.ell((tx, ty, 0.17), (0.17, 0.27, 0.17), IRON, nm, fuse='f', mat='satin')
            m.cone((tx, ty - 0.2, 0.2), (tx + k * 0.04, ty - 0.52, 0.03), 0.085, 0.0, GOLD, nm, n=6, mat='satin')
        m.torus((x, y, 0.62), 0.44, 0.06, GOLD, nm, n=12, m=5, mat='satin')

    # ---- receipt tape whips
    wL = tape_whip(m, 'whipL', [(2.06, -0.32, 2.36), (2.75, -0.5, 2.95), (3.45, -0.95, 2.95), (3.9, -1.65, 2.35), (3.92, -2.3, 1.65), (3.72, -2.62, 1.22), (3.45, -2.55, 1.06), (3.4, -2.34, 1.22), (3.56, -2.3, 1.36)],
                   'body', w0=(0, 1, 0.2))
    wR = tape_whip(m, 'whipR', [(-2.06, -0.32, 2.36), (-2.8, -0.4, 3.05), (-3.5, -0.75, 3.2), (-3.98, -1.3, 2.8), (-4.0, -1.95, 2.2), (-3.75, -2.35, 1.8), (-3.45, -2.3, 1.62), (-3.4, -2.08, 1.78), (-3.56, -2.02, 1.92)],
                   'body', w0=(0, 1, 0.2))
    tp = KF.p(1.36, -0.24, 0.52)
    wT = tape_whip(m, 'tongue', [tp, tp + V((0.05, -0.75, 0.35)), (1.5, -2.45, 2.7), (1.42, -3.15, 1.95), (1.25, -3.5, 1.2), (1.1, -3.62, 0.8), (0.95, -3.48, 0.62), (0.95, -3.3, 0.78)], 'body', W=0.5, w0=(1, 0, 0))

    # ---- animation
    QL = [('legFL', 0), ('legFR', 0.5), ('legBL', 0.5), ('legBR', 0)]
    animate(m, 'quad', body='body', legs=QL, attack='slam', death='collapse', stride=12, dur_move=1.2, bob=0.0)
    plant(m, 12, 0.72, 1.0, 0.5, legs=QL)
    KY = KF.d(0, 1, 0)                                         # the way a key goes down
    DR = lambda a: {'drawer': P(loc=(0, a, 0))}                # a < 0 opens

    mir = lambda ds: [(-x, y, z) for x, y, z in ds]
    lash = [(-0.1, -1, -0.25), (-0.16, -1, -0.36), (-0.1, -1, -0.3), (0.05, -1, -0.05)]              # thrown straight out at the target
    rear = [(0.6, 0.15, 0.8), (0.3, 0.5, 0.8), (-0.1, 0.7, 0.5), (-0.3, 0.4, -0.3)]                  # drawn up and back over its shoulders
    LASH = {**tape_pose(wL, lash), **tape_pose(wR, mir(lash)), **tape_pose(wT, [(-0.05, -1, 0.1), (-0.12, -1, -0.22), (-0.16, -1, -0.42), (-0.1, -1, -0.15)])}
    REAR = {**tape_pose(wL, rear), **tape_pose(wR, mir(rear)), **tape_pose(wT, [(0, -0.35, 1), (0, 0.15, 1), (0, 0.6, 0.6), (0, 0.7, -0.2)])}

    def stand(dy=0.0, dz=0.0, th=0.0):
        """Body shifted by (dy, dz) and pitched th degrees with all four paws left where they are."""
        p = {'body': P(loc=(0, dy, dz), rot=(th, 0, 0))}
        for nm, sx, sy in LEGS:
            p[nm] = P(loc=(0, -dy, -dz - sy * 1.2 * math.sin(rad(th))), rot=(-th, 0, 0))
        return p

    def whips(t, amp, f=1.0, w=0.0, k=0.0):
        """amp: idle sway. w: reared back and up (wind-up). k: lashed forward and in (strike)."""
        p = {}
        for sg, info in ((1, wL), (-1, wR)):
            for i, (b, *_r) in enumerate(info):
                ew, ek = REAR[b], LASH[b]
                p[b] = P(rot=(w * ew[0] + k * ek[0], w * ew[1] + k * ek[1] + sg * amp * 0.6 * sn(t * f, 0.2 - 0.17 * i), w * ew[2] + k * ek[2] + sg * amp * sn(t * f, -0.17 * i)))
        for i, (b, *_r) in enumerate(wT):
            ew, ek = REAR[b], LASH[b]
            p[b] = P(rot=(w * ew[0] + k * ek[0] + amp * 0.7 * sn(t * f, 0.4 - 0.17 * i), w * ew[1] + k * ek[1], w * ew[2] + k * ek[2] + amp * sn(t * f, 0.1 - 0.17 * i)))
        return p

    def keys(t, a=0.07, f=4):
        return {'keysA': P(loc=tuple(KY * a * max(0.0, sn(t * f)))), 'keysB': P(loc=tuple(KY * a * max(0.0, sn(t * f, 0.5))))}

    def blink(k):
        return {'eyeL': P(s=(1, 1, max(0.06, 1 - k))), 'eyeR': P(s=(1, 1, max(0.06, 1 - k)))}

    def idle(t):
        return merge(stand(0, 0.035 * sn(t), 0.7 * sn(t, 0.2)), whips(t, 7), keys(t, 0.06, 3), DR(0.12 * (0.5 + 0.5 * sn(t))), blink(bump(t, 0.72, 0.76, 0.8)), {
            'crank': P(rot=(360 * t, 0, 0)), 'bell': P(rot=(3 * sn(t * 2), 4 * sn(t), 0)),
            'flagA': P(loc=(0, 0, 0.05 * sn(t, 0.1))), 'flagB': P(loc=(0, 0, 0.05 * sn(t, 0.6)))})
    m.clip('idle', 2.8, idle, True)
    override(m, 'move', lambda t: {'body': P(loc=(0, 0, 0.05 * abs(sn(t))), rot=(0, 1.2 * sn(t), 0))})
    m.layer('move', lambda t: merge(whips(t, 13, 1, 0.15), keys(t, 0.06, 4), DR(0.14 * sn(t * 2)), {
        **{nm: P(loc=(0, 0, -0.05 * abs(sn(t)))) for nm, sx, sy in LEGS},
        'crank': P(rot=(360 * t, 0, 0)), 'bell': P(rot=(7 * sn(t * 2), 9 * sn(t), 0)),
        'flagA': P(loc=(0, 0, 0.08 * sn(t * 2, 0.1))), 'flagB': P(loc=(0, 0, 0.08 * sn(t * 2, 0.6)))}))

    def attack(t):
        w = bump(t, 0.0, 0.28, 0.45); k = bump(t, 0.3, 0.52, 1.0)
        return merge(stand(0.12 * w - 0.3 * k, 0.07 * w - 0.04 * k, -5 * w + 5 * k), whips(t, 3, 2, w, k), keys(t, 0.07, 5), DR(0.3 * w - 1.25 * k), {
            'eyeL': P(s=(1, 1, 1 - 0.5 * w + 0.35 * k)), 'eyeR': P(s=(1, 1, 1 - 0.5 * w + 0.35 * k)),
            'flagA': P(loc=(0, 0, -0.15 * w + 0.3 * k)), 'flagB': P(loc=(0, 0, -0.15 * w + 0.22 * k)),
            'crank': P(rot=(720 * seg(t, 0.05, 0.6), 0, 0)), 'bell': P(rot=(14 * sn(t * 5) * k, 10 * sn(t * 4) * k, 0)),
            'coinsA': P(loc=(0, 0, 0.14 * bump(t, 0.4, 0.55, 0.8))), 'coinsB': P(loc=(0, 0, 0.1 * bump(t, 0.42, 0.58, 0.82)))})
    m.clip('attack', 0.62, attack, False)

    def hit(t):
        k = bump(t, 0.0, 0.25, 1.0)
        return merge(stand(0.1 * k, 0, -3.5 * k), whips(t, 10 * k, 1, 0.3 * k), DR(-0.4 * k), blink(0.75 * k), {
            'bell': P(rot=(16 * sn(t * 3) * k, 12 * k, 0)), 'flagA': P(loc=(0, 0, -0.2 * k)), 'flagB': P(loc=(0, 0, -0.14 * k)),
            'keysA': P(loc=tuple(KY * 0.07 * k)), 'crank': P(rot=(-60 * k, 0, 0))})
    m.clip('hit', 0.36, hit, False)

    # death: the drawer flies out and dumps its coins, the paws splay, the tape drops, the bell rolls off
    tg = {
        'body': ((0, 0.15, 0.74), (-3, 2.5, 0), 0.1),
        'legFL': ((2.25, -1.55, 0.72), (0, 0, -38), 0.05), 'legFR': ((-2.25, -1.55, 0.72), (0, 0, 38), 0.07),
        'legBL': ((2.3, 1.5, 0.72), (0, 0, 205), 0.09), 'legBR': ((-2.3, 1.5, 0.72), (0, 0, -205), 0.06),
        'drawer': ((0.25, -3.0, 0.32), (0, 0, -9), 0.0),
        'coinsA': ((1.3, -4.4, 0.02), (0, 0, 20), 0.06), 'coinsB': ((-0.9, -4.7, 0.02), (0, 0, -30), 0.09),
        'bell': ((-1.4, 2.9, 0.47), (115, 0, 40), 0.12),
        'crank': ((-3.2, 1.2, -0.2), (0, 90, 30), 0.1),
        'flagA': ((0.3, -0.25, 3.3), (0, 0, 0), 0.12), 'flagB': ((-0.2, -0.2, 3.36), (0, 0, 0), 0.16),
    }
    tg.update(lay_tape(wL, (2.5, -0.9, 0), -35, -22, z=(0.06, 0.1, 0.14, 0.3), delay=0.05))
    tg.update(lay_tape(wR, (-2.5, -0.9, 0), 215, 24, z=(0.06, 0.2, 0.14, 0.4), delay=0.08))
    tg.update(lay_tape(wT, (1.9, -2.3, 0), -70, 20, z=(0.06, 0.1, 0.14, 0.3), delay=0.02))

    def death_x(t):
        r = bump(t, 0.0, 0.08, 0.2)
        return merge(keys(t, 0.07 * (1 - seg(t, 0.2, 0.6)), 8), {
            'eyeL': P(s=(1, 1, max(0.05, 1 + 0.3 * r - seg(t, 0.45, 0.8)))), 'eyeR': P(s=(1, 1, max(0.05, 1 + 0.3 * r - seg(t, 0.55, 0.95)))),
            'bell': P(rot=(20 * sn(t * 6) * r, 0, 0)), 'crank': P(rot=(540 * seg(t, 0, 0.3), 0, 0)),
            'coinsA': P(s=(1 + 0.35 * seg(t, 0.3, 0.7), 1 + 0.35 * seg(t, 0.3, 0.7), 1)), 'coinsB': P(s=(1 + 0.35 * seg(t, 0.3, 0.7), 1 + 0.35 * seg(t, 0.3, 0.7), 1))})
    scatter(m, tg, dur=1.9, extra=death_x)
