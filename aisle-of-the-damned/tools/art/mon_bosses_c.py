"""Machine bosses (see monsters.py): the Forklift Wyrm, the Doorbuster and the Liquidator.

Built at real size (they are not scaled in game). Hard-surface parts are crisp bevelled boxes, the wyrm's
neck, head and tail and the Liquidator's paws are fused skin. Metal is 'satin' with a metal-coloured paint,
because the game has no environment map.
"""
import math, random
from monlib import *
from monlib import _rotm, _align
from monlib_d import *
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
# The Forklift Wyrm: a night shift's worth of forklifts that nobody signed out, grown together into a dragon.
# The mast is its neck, fork tines are its tusks, exhaust stacks its horns, the overhead guard has split into
# wings hung with hi-vis tarpaulin, and it has dragged off the counterweight for a tail club. It still wears
# its hard hat. The board on its flank reads 0 DAYS SINCE LAST ACCIDENT.

@model('boss_forklift_wyrm', tris=27000, size=3.5)
def boss_forklift_wyrm(m):
    YEL = C('#f0a90c'); YEL2 = C('#c97f08'); BLK = C('#1d1c21'); IRON = C('#4a4d56'); STL = C('#a9b0b8'); CHROME = C('#cfd6dc')
    OX = C('#8e2f1c'); OX2 = C('#5a1c14'); BELLY = C('#c9743a'); RUB = C('#26252b'); TARP = C('#ff6a12'); TARP2 = C('#d9480c'); SILV = C('#e4e6df')
    ORG = C('#d8680c'); GLOW = C('#ff7a18'); WHT = C('#efe9da'); RED = C('#c8281e'); CHAR = C('#2a1512'); TOOTH_ = C('#d9d3c0')
    d_style(m, {'matte': 'srfw_scales'}, low=0.35)
    m.voxel = 0.05; m.fuse_share = 5200
    PW, FE, RB, SC, CV = 'srfw_paint_worn', 'srfw_iron', 'srfw_rubber', 'srfw_scales', 'srfw_canvas'

    NP = [(0, -0.45, 1.1), (0, -0.82, 1.72), (0, -0.68, 2.34), (0, -0.78, 2.92), (0, -1.22, 3.3)]
    NB = ['neck1', 'neck2', 'neck3', 'neck4']
    TP = [(0, 0.95, 1.05), (0, 1.7, 0.82), (0.12, 2.4, 0.56), (0.55, 3.02, 0.55), (0.95, 3.45, 0.95), (1.0, 3.62, 1.6), (0.82, 3.5, 2.2)]
    TR = [0.47, 0.45, 0.39, 0.33, 0.28, 0.24, 0.2]
    TB = ['tail1', 'tail2', 'tail3', 'tail4', 'tail5', 'tail6']
    H = Fr((0, -1.42, 3.28), (9, 0, 0))                                   # head: -y runs down the snout
    WH = (('wFL', 1, -0.55, 0.52, 0.46, 0.9), ('wFR', -1, -0.55, 0.52, 0.46, 0.9), ('wBL', 1, 0.95, 0.42, 0.38, 0.84), ('wBR', -1, 0.95, 0.42, 0.38, 0.84))

    # ---- bones
    m.bone('body', (0, 0.2, 0.6))
    for nm, sx, y, R, W, x in WH:
        m.bone(nm, (sx * x, y, R), 'root')
    for i, b in enumerate(NB):
        m.bone(b, NP[i], 'body' if i == 0 else NB[i - 1])
    m.bone('head', (0, -1.24, 3.26), 'neck4'); m.bone('jaw', H.p(0, 0.0, -0.2), 'head'); m.bone('hat', H.p(0, 0.02, 0.32), 'head')
    m.bone('eyes', H.p(0, -0.42, 0.14), 'head'); m.bone('fire', H.p(0, -0.35, -0.2), 'head')
    np_ = Path(NP, [0.4] * 5)
    for i in range(4):
        m.bone('g%d' % (i + 1), np_.pos(i + 0.5), NB[i])
    for i, b in enumerate(TB):
        m.bone(b, TP[i], 'body' if i == 0 else TB[i - 1])
    m.bone('club', TP[6], 'tail6')
    S_, E_ = V((0.6, 0.3, 1.78)), V((1.32, 0.62, 2.82))
    TIP = [V((2.95, 0.15, 3.95)), V((3.5, 0.75, 2.75)), V((2.75, 1.35, 1.5))]; TIE = V((0.66, 1.2, 1.32))
    fx = lambda v, s: Vector((v.x * s, v.y, v.z))
    for s, L in ((1, 'L'), (-1, 'R')):
        m.bone('wing' + L, fx(S_, s), 'body')
        for k in range(3):
            m.bone('f%d%s' % (k + 1, L), fx(E_, s), 'wing' + L)

    # ---- chassis: the oldest truck in the depot
    slope = lambda v: Vector((v.x * (1 - 0.1 * max(0, v.z / 0.3)), v.y, v.z - 0.10 * max(0.0, v.y) * (v.z > 0)))
    rbox(m, (0, 0.2, 0.5), (1.12, 2.3, 0.3), IRON, 'body', bevel=0.04, mat=FE)
    rbox(m, (0, 0.22, 0.86), (1.34, 1.9, 0.5), YEL, 'body', bevel=0.06, seg=0.45)
    rbox(m, (0, 0.88, 1.24), (1.24, 1.0, 0.5), ORG, 'body', bevel=0.07, seg=0.4, fn=slope)          # engine cover
    rbox(m, (0, -0.72, 1.0), (1.3, 0.5, 0.62), YEL, 'body', bevel=0.09, seg=0.4, fn=lambda v: Vector((v.x * (1 - 0.12 * max(0, v.z)), v.y + 0.12 * max(0, v.z), v.z)))
    haz(m, Fr((0, -0.985, 0.8)), 1.2, 0.2, 'body', YEL, BLK, bevel=0.015, th=0.05)                    # bumper
    haz(m, Fr((0, 1.375, 0.62), (0, 0, 180)), 1.2, 0.24, 'body', YEL, BLK, th=0.05)
    for sx in (1, -1):
        for y, r, w, x, a in ((-0.55, 0.62, 0.52, 0.9, 82), (0.95, 0.52, 0.44, 0.84, 78)):            # haunches: rolled steel arches
            shell(m, (sx * x, y, r - 0.1), X * sx, Z, r, w, YEL if y < 0 else ORG, 'body', a0=-a, a1=a, n=10, th=0.05, flare=0.05, rows=3, faces=lambda i_, j, y=y: (BLK if j % 2 else YEL) if i_ == 2 and y < 0 else None)
        rings(m, (sx * 0.44, -0.93, 1.12), (sx * 0.12, -1, 0.05), [(0.12, 0), (0.17, 0.05), (0.17, 0.13), (0.13, 0.14), (0, 0.09)], None, IRON, 'body', n=9, ew=0.025)
        m.ball((sx * 0.45, -1.02, 1.125), (0.115, 0.05, 0.115), GLOW, 'body', mat='glow', sub=1)     # running lamps
        F = Fr((sx * 0.7, 0.86, 1.36), (-34, 0, sx * 90))                                             # flank board
        plate(m, F, [(-0.52, -0.3), (0.52, -0.3), (0.52, 0.3), (-0.52, 0.3)], 0.04, WHT, 'body', 0.012, mat=RB)
        flat(m, F, [[(-0.49, 0.16), (0.49, 0.16), (0.49, 0.275), (-0.49, 0.275)]], C('#1f7a46'), 'body', RB, 0.046)
        txt(m, Fr(F.p(0, 0, 0.185), F.R), 'SAFETY', 0.07, WHT, 'body', mat=RB, lift=0.052, gap=0.5)
        txt(m, Fr(F.p(-0.3, 0, -0.24), F.R), '0', 0.34, RED, 'body', mat=RB, lift=0.048, th=0.075)
        for k, s in enumerate(('DAYS SINCE', 'LAST', 'ACCIDENT')):
            txt(m, Fr(F.p(0.16, 0, 0.03 - 0.125 * k), F.R), s, 0.085, BLK, 'body', mat=RB, lift=0.048, w=0.56, th=0.02)
        # wing posts: what is left of the overhead guard
        beam(m, (sx * 0.56, 0.3, 1.0), fx(S_, sx) + Vector((0, 0, 0.04)), 0.16, 0.16, YEL, 'body', bevel=0.03, mat=PW)
        beam(m, (sx * 0.5, 0.72, 1.3), fx(S_, sx), 0.09, 0.09, IRON, 'body', bevel=0.02)
        m.cyl((sx * 0.5, 0.1, 1.15), (sx * 0.62, 0.22, 1.66), 0.055, CHROME, 'body', n=8, mat=FE)     # wing ram
        m.cyl((sx * 0.47, 0.06, 1.0), (sx * 0.545, 0.15, 1.36), 0.085, IRON, 'body', n=8, mat=FE, bevel=0.02)
    for nm, sx, y, R, W, x in WH:
        sculta(m, 'wyrm_wheel', Fr((sx * x, y, R)), nm, {'': RUB, 'rim': YEL, 'nuts': STL}, mats={'': RB, 'rim': PW, 'nuts': FE}, scale=(W / 0.4, 2 * R, 2 * R), flip=sx < 0, ew=0.035)
    rnd = random.Random(7)                                                 # torn hood round the neck and the tail
    for i in range(9):
        a = math.tau * i / 9 + 0.2; ca, sa = math.cos(a), math.sin(a)
        L = 0.3 + 0.16 * rnd.random(); o = V((ca * 0.46, -0.42 + sa * 0.3, 1.26)); out = V((ca * 0.75, sa * 0.75, 0.75)).normalized()
        plate(m, Fr(o, basis(out, (-sa, ca, 0))), [(-0.17, -0.06), (0.17, -0.06), (0.1, L * 0.6), (0.02 + 0.08 * (rnd.random() - 0.5), L), (-0.11, L * 0.55)], 0.03, YEL if i % 3 else YEL2, 'body', 0.012, col2=IRON)
    for i in range(8):
        a = math.tau * i / 8 + 0.1; ca, sa = math.cos(a), math.sin(a); L = 0.3 + 0.18 * rnd.random()
        plate(m, Fr((ca * 0.5, 1.36, 1.02 + sa * 0.42), basis(V((ca * 0.7, 0.8, sa * 0.7)), (-sa, 0, ca))), [(-0.17, -0.06), (0.17, -0.06), (0.09, L * 0.6), (0, L), (-0.1, L * 0.5)], 0.03, YEL if i % 2 else IRON, 'body', 0.012, col2=IRON)

    # ---- neck: a mast that learned to bend
    for i in range(4):                                                     # hide between the rails
        m.cap(NP[i], NP[i + 1], 0.3 - 0.025 * i, 0.285 - 0.025 * i, OX, NB[i], n=12)
    for k in range(8):
        s = 0.27 + k * 0.5; i = min(3, int(s)); f = Fr(np_.pos(s), basis(np_.tan(s), X)); q = 1.0 - 0.018 * k
        sculta(m, 'wyrm_mast', f, NB[i], {'': IRON, 'rail': YEL2 if k % 2 else YEL, 'roller': STL}, mats={'': FE, 'rail': PW}, scale=(q * 1.06, 1.15, 0.72), ew=0.05)

    def dorsal(t):
        """Up side of a curve running along t: +y while it climbs, +z once it levels out."""
        u = basis(t, X).col[1]
        return Vector(u).normalized()
    for k in range(6):                                                     # back plates, striped every other one
        s = 0.42 + k * 0.62; i = min(3, int(s)); t = np_.tan(s); up = dorsal(t); r = 0.36 - 0.02 * k
        shell(m, np_.pos(s) + up * 0.03, -t, up, r, 0.42, YEL, NB[i], a0=-78, a1=78, n=8, th=0.04, flare=0.34, oval=1.12, faces=(lambda i_, j: BLK if j % 2 else YEL) if k % 2 == 0 else None)
        f = Fr(np_.pos(s) + up * (r + 0.1), basis(up * 0.8 - t * 0.6, t))
        plate(m, f, [(-0.13, -0.08), (0.12, -0.08), (0.03, 0.34 - 0.02 * k), (-0.05, 0.3)], 0.06, BLK, NB[i], 0.018, mat=FE)      # fork-lug spines
    for i in range(4):                                                     # throat: a furnace gauge that fills before it bites
        s = i + 0.5; f = Fr(np_.pos(s), basis(np_.tan(s), X)); y0 = -(0.29 - 0.025 * i)
        rbox(m, f.p(0, y0, 0), (0.42, 0.1, 0.36), IRON, NB[i], rot=f.R, bevel=0.03, mat=FE)
        rbox(m, f.p(0, y0 - 0.035, 0), (0.34, 0.05, 0.27), CHAR, NB[i], rot=f.R, bevel=0.01, mat=FE)
        for k in (-1, 0, 1):
            rbox(m, f.p(0, y0 - 0.075, 0.09 * k), (0.32, 0.035, 0.055), GLOW, 'g%d' % (i + 1), rot=f.R, bevel=0.008, mat='glow')
    for sx in (1, -1):                                                     # hydraulic lines
        hose(m, [np_.pos(s) + V((sx * (0.4 + 0.05 * math.sin(s * 5)), 0.17, 0)) for s in (0, 1, 2, 3, 3.9)], 0.04, RUB, bones=NB, n=6, sub=3)

    # ---- tail
    m.tube([V(TP[0]) - V((0, 0.35, 0.2))] + [V(p) for p in TP], [0.3] + TR, OX, bones=['body'] + TB, n=12)
    m.ell((0, 1.15, 0.95), (0.48, 0.45, 0.38), OX, 'body')
    tp = Path(TP, TR)
    for k, s in enumerate(tp.steps(0.42, 5.7, 0.43)):
        t = tp.tan(s); i = tp.seg(s); r = tp.rad(s); up = Z - t * t.z
        if up.length < 0.6:
            up = up + (Y - t * t.y) * 0.7
        up.normalize(); q = 1 - 0.05 * k
        shell(m, tp.pos(s), t, up, r * 1.06, 0.5 - 0.02 * k, YEL if k % 2 else YEL2, TB[i], a0=-86, a1=86, n=8, th=0.035, flare=0.26, faces=(lambda i_, j: BLK if j % 2 else YEL) if k % 3 == 1 else None)
        plate(m, Fr(tp.pos(s) + up * r * 1.2, basis(up * 0.75 + t * 0.65, t)), [(-0.12 * q, -0.08), (0.12 * q, -0.08), (0.05 * q, 0.3 * q), (-0.03 * q, 0.34 * q)], 0.06, BLK, TB[i], 0.018, mat=FE)
    m.paint((0, 1.6, 0.42), (0.4, 1.6, 0.25), BELLY, 0.8)
    t = tp.tan(5.98); cy = -t; cx = (X - cy * X.dot(cy)).normalized(); f = Fr(V(TP[6]) + t * 0.36, Matrix((cx, cy, cx.cross(cy))).transposed())
    sculta(m, 'wyrm_club', f, 'club', {'': IRON, 'pin': STL, 'eye': STL}, mat=FE, scale=(1.0, 0.95, 1.0), ew=0.05)
    for sx in (1, -1):
        haz(m, Fr(f.p(sx * 0.49, 0, -0.05), f.r((0, 0, sx * 90))), 0.66, 0.26, 'club', YEL, BLK, th=0.03)
    txt(m, Fr(f.p(0, -0.425, -0.12), f.R), '5 T', 0.24, YEL, 'club', lift=0.01, th=0.05)
    for a in range(4):
        q = rad(a * 90 + 45); o = f.p(0.36 * math.cos(q), -0.3, 0.3 * math.sin(q))
        m.cone(o, o + f.d(0.3 * math.cos(q), -0.32, 0.3 * math.sin(q)), 0.085, 0.0, STL, 'club', n=6, mat=FE)

    # ---- wings
    def panel(A0, A1, B0, B1, wa, wb, scal, sag, seed):
        """Tarpaulin between two spars: scalloped, sagging, with a reflective strip."""
        nu, nv = 9, 6; g = []
        for i in range(nu):
            u = i / (nu - 1); row = []
            for j in range(nv):
                v = j / (nv - 1); sc = 4 * v * (1 - v)
                uu = 0.07 + u * (0.9 - scal * sc - 0.05 * math.sin(j * 5.3 + seed))
                row.append(A0.lerp(A1, uu).lerp(B0.lerp(B1, uu), v) + Vector((0, 0, 0.03 * math.sin(i * 2.1 + j * 1.7 + seed) - sag * sc * (0.3 + 0.7 * u))))
            g.append(row)
        sheet(m, g, 0.025, TARP, mat=CV, hem=TARP2, colf=lambda i, j: SILV if i == 5 else (TARP2 if (i + j * 3 + seed) % 7 == 0 else TARP),
              w=lambda i, j: {wa: 1 - j / (nv - 1), wb: j / (nv - 1)} if 0 < j < nv - 1 else {wa if j == 0 else wb: 1.0})
    claw = [(-0.08, 0), (0.08, 0), (0.09, 0.22), (0.02, 0.5), (-0.2, 0.72), (-0.1, 0.45), (-0.09, 0.2)]     # a fork tip for a thumb claw
    for s, L in ((1, 'L'), (-1, 'R')):
        S1, E1 = fx(S_, s), fx(E_, s); T_ = [fx(p, s) for p in TIP]; W = 'wing' + L
        beam(m, S1, E1, 0.17, 0.13, YEL, W, side=Y, bevel=0.025, mat=PW, seg=0.3)
        beam(m, S1 + V((0, -0.11, 0)), S1.lerp(E1, 0.75) + V((0, -0.09, 0)), 0.07, 0.07, CHROME, W, side=Y, bevel=0.02)
        rings(m, S1 - X * 0.13, X, [(0.13, 0), (0.16, 0.03), (0.16, 0.23), (0.13, 0.26)], None, IRON, W, n=9, ew=0.045)
        rings(m, E1 - Y * 0.12, Y, [(0.1, 0), (0.13, 0.03), (0.13, 0.21), (0.1, 0.24)], None, IRON, W, n=9, ew=0.045)
        plate(m, Fr(E1 + V((0, -0.03, 0.04)), basis((s * 0.25, -0.35, 1), (0, 1, 0))), claw, 0.09, STL, W, 0.02, mat=FE)
        for k in range(3):
            bn = 'f%d%s' % (k + 1, L); d = T_[k] - E1
            beam(m, E1, E1 + d * 0.98, 0.11 - 0.012 * k, 0.09, YEL2 if k else YEL, bn, side=Z, bevel=0.018, mat=PW, w1=0.55, seg=0.22,
                 faces=lambda nm, c, D=d.length: BLK if c.z / D > 0.1 and int(c.z / 0.22 + 9) % 2 else None)
            beam(m, E1 + d * 0.97, E1 + d * 1.12, 0.055, 0.04, STL, bn, side=Z, w1=0.2, bevel=0.01)
        panel(E1, T_[0], E1, T_[1], 'f1' + L, 'f2' + L, 0.2, 0.16, 1)
        panel(E1, T_[1], E1, T_[2], 'f2' + L, 'f3' + L, 0.18, 0.16, 2)
        panel(E1, T_[2], S1 + V((0, 0.05, 0.05)), fx(TIE, s), 'f3' + L, W, 0.16, 0.1, 3)

    # ---- head
    taper = lambda v: Vector((v.x * (1 + 0.32 * v.y / 0.7 - 0.12 * v.z / 0.5), v.y, v.z * (1 + 0.28 * v.y / 0.7) - 0.02 * (v.y < 0)))
    rbox(m, H.p(0, -0.1, 0.04), (0.74, 0.72, 0.5), YEL, 'head', rot=H.R, bevel=0.08, seg=0.24, fn=taper)
    snout = lambda v: Vector((v.x * (1 + 0.38 * v.y / 0.8), v.y, v.z * (1 + 0.2 * v.y / 0.8) - 0.1 * (0.4 - v.y) ** 2))
    rbox(m, H.p(0, -0.78, 0.0), (0.56, 0.84, 0.3), YEL, 'head', rot=H.R, bevel=0.06, seg=0.2, fn=snout)
    rbox(m, H.p(0, -0.72, -0.14), (0.6, 0.86, 0.1), IRON, 'head', rot=H.R, bevel=0.03, mat=FE, fn=snout)     # gum line
    nose = [q for k in range(4) for z in (-0.3 + 0.17 * k,) for q in ([(0, z), (0.2 + 0.015 * k, z + 0.14), (0.2 + 0.015 * k, z + 0.22), (0, z + 0.08)], [(0, z), (-0.2 - 0.015 * k, z + 0.14), (-0.2 - 0.015 * k, z + 0.22), (0, z + 0.08)])]
    flat(m, Fr(H.p(0, -0.72, 0.155), H.r((-83, 0, 0))), nose, BLK, 'head', PW, 0.02)                         # chevrons down the nose
    for sx in (1, -1):
        rings(m, H.p(sx * 0.11, -1.17, 0.04), H.d(sx * 0.25, -1, 0.25), [(0.05, 0), (0.075, 0.02), (0.075, 0.07), (0.05, 0.075), (0.0, 0.03)], [None, None, None, CHAR, CHAR], IRON, 'head', n=8, ew=0.03)
        for k in range(5):                                                 # teeth: ground-down bolts
            y = -1.1 + 0.17 * k; x = sx * (0.2 + 0.035 * k)
            m.cone(H.p(x, y, -0.16), H.p(x * 1.02, y - 0.02, -0.33 + 0.02 * k), 0.05, 0.0, TOOTH_, 'head', n=5, mat=FE)
        e = H.p(sx * 0.29, -0.47, 0.19); d = H.d(sx * 0.42, -0.78, 0.5).normalized()
        rings(m, e - d * 0.06, d, [(0.15, 0), (0.185, 0.03), (0.185, 0.12), (0.14, 0.13), (0.0, 0.07)], [None, None, None, CHAR, CHAR], IRON, 'head', n=10, ew=0.035)
        m.ball(e + d * 0.05, 0.13, GLOW, 'eyes', mat='glow', sub=2)
        rbox(m, H.p(sx * 0.29, -0.4, 0.38), (0.5, 0.36, 0.1), YEL2, 'head', rot=H.r((14, -24 * sx, 16 * sx)), bevel=0.03, seg=0.125,
             faces=lambda nm, c: BLK if nm in ('+z', '-y') and int(c.x / 0.125 + 8) % 2 else None, fn=lambda v: Vector((v.x, v.y * (1 - 0.5 * v.x * sx), v.z)))      # brow
        for k, (a, L_) in enumerate(((22, 0.62), (-4, 0.72), (-30, 0.56))):                                    # cheek frill: guard bars bent back
            ff = Fr(H.p(sx * 0.36, 0.06, 0.06 - 0.12 * k), basis(H.d(sx * 0.72, 0.78, math.sin(rad(a))), H.d(0, 0.2, 1)))
            plate(m, ff, [(-0.1, -0.05), (0.1, -0.05), (0.075, L_ * 0.6), (0.0, L_), (-0.06, L_ * 0.55)], 0.05, YEL if k != 1 else YEL2, 'head', 0.016, col2=YEL2)
        hp = [H.p(sx * 0.27, 0.12, 0.2), H.p(sx * 0.42, 0.38, 0.5), H.p(sx * 0.52, 0.78, 0.72), H.p(sx * 0.46, 1.14, 1.06)]      # horns: exhaust stacks
        m.tube(hp, [0.105, 0.1, 0.09, 0.085], C('#8f979f'), 'head', fuse=None, mat=FE, n=9, sub=3)
        dl = (hp[3] - hp[2]).normalized()
        rings(m, hp[3] - dl * 0.03, dl, [(0.08, 0), (0.13, 0.12), (0.12, 0.13), (0.07, 0.03)], [None, None, CHAR, CHAR], IRON, 'head', n=9, ew=0.02, cap=False)
        for q, k in ((0.35, 0), (0.68, 1)):
            rings(m, hp[k].lerp(hp[k + 1], q), hp[k + 1] - hp[k], [(0.1, -0.04), (0.14, -0.03), (0.14, 0.03), (0.1, 0.04)], None, IRON, 'head', n=9, ew=0.03)
    # hard hat, still on
    hf = Fr(H.p(0.03, 0.14, 0.27), H.r((-14, 9, 0)))
    rings(m, hf.o, hf.d(0, 0, 1), [(0.0, 0.32), (0.13, 0.3), (0.24, 0.22), (0.3, 0.09), (0.315, 0.02), (0.38, 0.0), (0.38, -0.02), (0.3, -0.02)], None, WHT, 'hat', n=14, mat=RB, x=H.d(1, 0, 0), sq=1.12, ew=0.025, thr=60)
    m.tube([hf.p(0, 0.34 * math.cos(a), 0.32 * math.sin(a)) for a in (0.15, 0.6, 1.1, 1.57, 2.04, 2.54, 2.99)], 0.05, RED, 'hat', fuse=None, mat=RB, n=5, sub=2)
    plate(m, Fr(hf.p(0, -0.42, 0.0), hf.r((-80, 0, 0))), [(-0.2, 0.0), (0.2, 0.0), (0.25, 0.14), (-0.25, 0.14)], 0.02, WHT, 'hat', 0.008, mat=RB)
    # lower jaw: the fork carriage, with the tines for tusks
    jt = lambda v: Vector((v.x * (1 + 0.35 * v.y), v.y, v.z))
    rbox(m, H.p(0, -0.5, -0.36), (0.56, 0.98, 0.14), IRON, 'jaw', rot=H.R, bevel=0.035, mat=FE, fn=jt)
    rbox(m, H.p(0, -0.42, -0.29), (0.38, 0.84, 0.05), OX2, 'jaw', rot=H.R, bevel=0.02, mat=SC, fn=jt)
    R = Matrix((H.d(0, -1, 0), H.d(0, 0, 1).cross(H.d(0, -1, 0)), H.d(0, 0, 1))).transposed()              # side view: x forward, z up
    tine = [(-0.03, 0.32), (0.12, 0.32), (0.14, 0.03), (0.78, 0.03), (1.08, 0.22), (1.3, 0.62), (1.3, 0.22), (1.1, -0.06), (0.8, -0.18), (0.02, -0.18)]
    for sx in (1, -1):
        for k in range(4):
            m.cone(H.p(sx * (0.165 + 0.03 * k), -0.92 + 0.17 * k, -0.31), H.p(sx * (0.17 + 0.03 * k), -0.94 + 0.17 * k, -0.17), 0.045, 0.0, TOOTH_, 'jaw', n=5, mat=FE)
        o = H.p(sx * 0.5, -0.05, -0.34)
        plate(m, Fr(o + R @ V((0, 0.09, 0)), R), tine, 0.18, C('#c3c8cd'), 'jaw', 0.03)
        plate(m, Fr(o + R @ V((0, 0.1, 0)), R), [(0.44, -0.195), (0.64, -0.195), (0.64, 0.045), (0.44, 0.045)], 0.2, ORG, 'jaw', 0.01)
        rbox(m, H.p(sx * 0.37, -0.02, -0.3), (0.12, 0.26, 0.3), YEL2, 'jaw', rot=H.R, bevel=0.03)
    # furnace breath: folded away until it bites
    for ax, az, L_, r in ((0, -0.06, 2.0, 0.25), (0.24, 0.02, 1.55, 0.18), (-0.24, 0.02, 1.55, 0.18), (0.13, -0.24, 1.6, 0.17), (-0.13, -0.24, 1.6, 0.17), (0, 0.16, 1.3, 0.16)):
        m.lathe([(0, 0), (r * 0.6, L_ * 0.12), (r, L_ * 0.4), (r * 0.55, L_ * 0.72), (0, L_)], GLOW, 'fire', base=H.p(0, -0.35, -0.2), axis=H.d(ax, -1, az).normalized(), n=6, mat='glow')

    swell(m, ['head', 'jaw', 'hat', 'eyes', 'fire'], (0, -1.24, 3.2), 1.16)

    # ---- things that swing
    def hang(name, parent, top, links, tag=None, floor=0.05):
        pts = [V(top) + V((0, 0, -0.2 * k)) for k in range(links + 1)]; bs = []
        for k in range(links):
            b = '%s%d' % (name, k); m.bone(b, pts[k], parent if k == 0 else bs[-1]); bs.append(b)
        chain2(m, pts, 0.06, 0.02, STL, bones=bs, mat=FE, n=5)
        if tag:
            tag(pts[-1], bs[-1])
        dangle(m, bs, pts[-1] + V((0, 0, -0.1)), freq=1.5, damp=0.16, floor=floor)

    def load_plate(p, b):
        f = Fr(p); plate(m, f, [(-0.17, -0.3), (0.17, -0.3), (0.17, -0.05), (0.08, 0.02), (-0.08, 0.02), (-0.17, -0.05)], 0.03, WHT, b, 0.01)
        txt(m, Fr(f.p(0, 0, -0.17)), 'MAX', 0.08, RED, b, lift=0.036, th=0.02); txt(m, Fr(f.p(0, 0, -0.27)), 'LOAD', 0.07, BLK, b, lift=0.036, w=0.26, th=0.016)
    hang('chA', 'wingL', V(E_) + V((-0.12, -0.2, -0.05)), 2, load_plate); hang('chB', 'neck2', V(NP[2]) + V((-0.42, -0.05, -0.1)), 3); hang('chC', 'body', (0.66, 0.0, 1.2), 2)

    # ---- motion
    gs = ['g1', 'g2', 'g3', 'g4']

    def gauge(f):
        return {b: P(s=max(0.02, min(1.0, f(i)))) for i, b in enumerate(gs)}

    def neck(a, b=0, side=0, tw=0):
        """a: rear back (+) / reach (-), degrees a segment; b: curl of the top half; side: sway."""
        return {'neck1': P(rot=(-a * 0.7, tw, side * 0.5)), 'neck2': P(rot=(-a * 0.8, tw, side * 0.7)), 'neck3': P(rot=(-a * 0.5 + b, 0, side * 0.6)), 'neck4': P(rot=(b, 0, side * 0.4))}

    def tail(side=0, up=0, t=0.0, amp=0.0):
        return {b: P(rot=(up * (1 if i < 3 else 0.6), 0, side + amp * (0.5 + 0.18 * i) * math.sin(math.tau * (t - 0.13 * i)))) for i, b in enumerate(TB)}

    def wings(lift=0, fwd=0, fold=0, flex=0):
        """degrees: lift raises the arms, fwd swings them forward, fold closes the fan, flex opens it upward."""
        o = {}
        for s, L in ((1, 'L'), (-1, 'R')):
            o['wing' + L] = P(rot=(0, -s * lift, -s * fwd))
            for k in range(3):
                o['f%d%s' % (k + 1, L)] = P(rot=(0, -s * flex * (1 - 0.25 * k), s * fold * (1 - 0.42 * k)))
        return o
    off = {'fire': P(s=0.02)}

    def idle(t):
        return merge(off, {'body': P(loc=(0, 0, 0.012 * sn(t)), rot=(0.8 * sn(t, 0.1), 0, 0)), 'head': P(rot=(5 * sn(t, 0.55), 5 * sn(t, 0.3), 9 * sn(t, 0.2))), 'jaw': P(rot=(7 + 5 * sn(t, 0.6), 0, 0))},
                     neck(2.5 * sn(t, 0.05), -2.5 * sn(t, 0.2), 6 * sn(t)), tail(0, 1.2 * sn(t, 0.4), t, 5), wings(5 * sn(t, 0.85), 0, 6 + 3 * sn(t, 0.7), 6 * sn(t, 0.72)),
                     gauge(lambda i: 0.62 + 0.5 * sn(t, 0.25 - 0.16 * i) if i < 2 else 0.5 * max(0, sn(t, 0.25 - 0.16 * i))), {'club': P(rot=(4 * sn(t, 0.1), 0, 6 * sn(t, 0.9)))})
    m.clip('idle', 2.6, idle, True)

    def move(t):
        return merge(off, {w[0]: P(rot=(360 * t, 0, 0)) for w in WH},
                     {'body': P(loc=(0, 0, 0.018 * sn(2 * t)), rot=(1.2 * sn(2 * t, 0.2), 1.6 * sn(t), 0)), 'head': P(rot=(3 * sn(2 * t, 0.5), 0, -7 * sn(t, 0.1))), 'jaw': P(rot=(12 + 4 * sn(2 * t), 0, 0))},
                     neck(-6 + 2 * sn(2 * t, 0.3), 6, 5 * sn(t)), tail(0, -1, t, 11), wings(-6 + 5 * sn(2 * t), -10, 16, 5 * sn(2 * t, 0.8)), gauge(lambda i: 0.5 + 0.7 * sn(2 * t, -0.2 * i)))
    m.clip('move', 0.9, move, True)

    def enrage(t):
        """Standing still once the fight is lost to it: furnace full, breath leaking, wings up."""
        j = math.sin(math.tau * 9 * t); f = 0.5 + 0.1 * math.sin(math.tau * 5 * t) + 0.05 * j
        return merge({'fire': P(s=(f * 1.2, f, f * 1.2)), 'eyes': P(s=1.3 + 0.08 * j), 'body': P(loc=(0, 0, 0.012 * j), rot=(-2 + 1.5 * sn(t), 0.5 * j, 0)), 'head': P(rot=(-6 + 7 * sn(t, 0.55), 2 * j, 14 * sn(t, 0.2))), 'jaw': P(rot=(26 + 7 * sn(2 * t), 0, 0)),
                      'hat': P(loc=(0, 0, 0.015 + 0.015 * j), rot=(0, 5 * j, 0))},
                     neck(8 + 3 * sn(t, 0.05), 4 * sn(t, 0.2), 9 * sn(t)), tail(0, 3 + 2 * sn(t, 0.4), t, 12), wings(20 + 7 * sn(2 * t, 0.85), -6, -4, 14 + 8 * sn(2 * t, 0.72)), gauge(lambda i: 0.95 + 0.1 * j))
    m.clip('enrage', 1.6, enrage, True)

    def attack(t):
        w = seg(t, 0.0, 0.26) * (1 - seg(t, 0.28, 0.40)); k = seg(t, 0.28, 0.40) * (1 - seg(t, 0.52, 0.98)); snap = bump(t, 0.40, 0.45, 0.62)
        flame = seg(t, 0.30, 0.42) * (1 - seg(t, 0.55, 0.78)); fl = 0.85 + 0.3 * abs(math.sin(t * 61))
        return merge({'body': P(loc=(0, 0.14 * w - 0.16 * k, 0), rot=(-5 * w + 5 * k, 0, 0)), 'head': P(rot=(-16 * w - 26 * k, 0, 0)), 'jaw': P(rot=(34 * w + 42 * k - 24 * snap, 0, 0)),
                      'fire': P(s=(max(0.02, flame * fl), max(0.02, flame * (1.5 - 0.35 * fl)), max(0.02, flame * fl))),
                      'eyes': P(s=1 + 0.35 * (w + k)), 'hat': P(loc=(0, 0.06 * snap, 0.1 * bump(t, 0.38, 0.5, 0.7)), rot=(-16 * bump(t, 0.38, 0.5, 0.75), 0, 0))},
                     neck(24 * w - 21 * k, 12 * w + 2 * k), tail(-7 * w + 9 * k, 5 * w - 7 * k), wings(26 * w - 24 * k, -16 * w + 26 * k, -8 * w + 4 * k, 20 * w - 26 * k),
                     gauge(lambda i: 1.2 * seg(t, 0.03 + 0.06 * i, 0.12 + 0.06 * i) * (1 - seg(t, 0.5 + 0.06 * i, 0.8 + 0.05 * i))))
    m.clip('attack', 0.62, attack, False)

    def hit(t):
        k = bump(t, 0.0, 0.22, 1.0); j = math.sin(t * 40) * (1 - t) * k
        return merge(off, {'body': P(loc=(0, 0.07 * k, 0), rot=(-3 * k, 2.4 * j, 0)), 'head': P(rot=(-16 * k, 10 * j, 14 * k)), 'jaw': P(rot=(22 * k, 0, 0)), 'hat': P(loc=(0, 0, 0.12 * k), rot=(0, 20 * j, 0)), 'eyes': P(s=1 - 0.6 * k)},
                     neck(9 * k, -5 * k, 7 * k), tail(-6 * k, 3 * k), wings(-14 * k, 6 * k, 14 * k, -10 * k), gauge(lambda i: 0.02 + 0.5 * k))
    m.clip('hit', 0.36, hit, False)

    # death: the furnace runs away, one last roar, the mast drops like a bad load, two wheels leave the scene
    tg = lay(m, NB, NP[4], [(0, -0.45, 1.05), (0.16, -0.95, 0.72), (0.32, -1.5, 0.42), (0.3, -2.05, 0.4), (0.1, -2.52, 0.42)], 0.42, 0.66, 0.018)
    tg['head'] = ((0.02, -2.6, 0.42), (6, 26, -16), 0.47, 0.72); tg['hat'] = ((-1.15, -2.7, 0.03), (0, 0, 60), 0.62, 0.88, dict(arc=0.7, spin=(360, 0, 0), hop=0.12))
    tg['wFL'] = ((2.0, -1.35, 0.26), (0, 90, 40), 0.46, 0.84, dict(arc=0.35, hop=0.08)); tg['wBR'] = ((-1.75, 1.35, 0.22), (0, -90, -30), 0.5, 0.86, dict(arc=0.3, hop=0.07))
    tg.update(lay(m, TB, TP[6], [(0, 0.95, 0.95), (0.05, 1.7, 0.55), (0.3, 2.4, 0.42), (0.85, 2.95, 0.36), (1.45, 3.2, 0.34), (2.1, 3.3, 0.33), (2.7, 3.25, 0.36)], 0.42, 0.66, 0.02))
    tg['club'] = ((2.72, 3.25, 0.44), (72, 12, 78), 0.5, 0.74, dict(hop=0.1))

    def last(t):
        r = seg(t, 0.03, 0.26); q = 1 - seg(t, 0.36, 0.46); sh = math.sin(t * 95) * r * q; fl = bump(t, 0.1, 0.24, 0.42); c = seg(t, 0.44, 0.7)
        return merge({'body': P(loc=(0, 0, -0.17 * seg(t, 0.52, 0.62)), rot=(-7 * r * q + 3 * seg(t, 0.5, 0.62), 2 * sh - 5 * seg(t, 0.52, 0.64), 0)), 'jaw': P(rot=(52 * r - 30 * seg(t, 0.6, 0.72), 0, 0)), 'head': P(rot=(-34 * r, 5 * sh, 0)),
                      'fire': P(s=max(0.02, fl * (0.9 + 0.3 * abs(sh)))), 'eyes': P(s=max(0.03, 1 + 0.4 * r - 1.4 * seg(t, 0.68, 0.86) - 0.8 * bump(t, 0.6, 0.63, 0.67)))},
                     neck(17 * r, 8 * r, 3 * sh), gauge(lambda i: 1.2 * r * (1 - seg(t, 0.46 + 0.05 * i, 0.6 + 0.05 * i))),
                     wings(30 * r * (1 - c) - 38 * c, -12 * r * (1 - c) - 6 * c, -6 * r + 20 * c, 22 * r * (1 - c) - 24 * c))
    scatter2(m, tg, 2.3, last, hop=0.06)


# ------------------------------------------------------------------ boss_doorbuster
# The Doorbuster: he has been first in line since Thursday. At 5 AM the doors were still shut, so he wears them
# now (the left one says PULL). The battering ram is the anti-ram bollard from the car park, concrete and all;
# his boots are two shopping baskets; the cart on his back holds what he already grabbed, and he is not letting
# go of that TV. Ticket number 001.

@model('boss_doorbuster', tris=27500, size=4.1)
def boss_doorbuster(m):
    TEAL = C('#1d7480'); TEALD = C('#124c58'); JEAN = C('#3f4c66'); RED = C('#cf2a22'); REDD = C('#8c1a18'); CREAM = C('#ead9b4'); WHT = C('#f0ebdf')
    STL = C('#b4bbc2'); IRON = C('#565b66'); YEL = C('#f0b00e'); BLK = C('#1c1b20'); KRAFT = C('#b98a52'); KRAFT2 = C('#96693a'); CONC = C('#a7a197'); GLASS = C('#8fc4cc')
    PURP = C('#7a3f96'); GRN = C('#4c9a4a'); PINK = C('#e06a92'); FACE = C('#1e1417'); GLOW = C('#ff5a22')
    d_style(m, {'matte': 'srfw_cloth'}, low=0.3)
    m.voxel = 0.045; m.fuse_share = 4200
    CL, PW, FE, PA, RB = 'srfw_cloth', 'srfw_paint_worn', 'srfw_iron', 'srfw_paper', 'srfw_rubber'
    fx = lambda v, s: Vector((V(v).x * s, V(v).y, V(v).z))

    # ---- bones
    SH, EL, HA = V((1.02, -0.02, 2.42)), V((1.5, 0.12, 1.62)), V((1.12, -0.62, 1.3))
    SR, ER, HR = V((-1.02, -0.02, 2.42)), V((-1.52, 0.42, 1.72)), V((-1.2, -0.38, 1.2))
    m.bone('body', (0, 0.12, 1.05)); m.bone('chest', (0, 0.1, 1.5), 'body')
    m.bone('head', (0, -0.5, 2.72), 'chest'); m.bone('jaw', (0, -0.85, 2.72), 'head'); m.bone('eyes', (0, -1.12, 2.95), 'head')
    m.bone('armL', SH, 'chest'); m.bone('foreL', EL, 'armL'); m.bone('handL', HA, 'foreL'); m.bone('tv', (1.3, -0.45, 1.35), 'handL')
    m.bone('armR', SR, 'chest'); m.bone('foreR', ER, 'armR'); m.bone('handR', HR, 'foreR'); m.bone('ram', HR, 'handR')
    DF = Fr((0, -0.94, 1.36), (-7, 0, 0))                                  # breastplate: bottom centre, tipped to the camera
    m.bone('core', DF.p(0, 0.02, 0.5), 'chest'); m.bone('doorL', DF.p(0.32, -0.1, 0.5), 'chest'); m.bone('doorR', DF.p(-0.32, -0.1, 0.5), 'chest')
    m.bone('pack', (0, 0.85, 2.1), 'chest')
    for s, L in ((1, 'L'), (-1, 'R')):
        m.bone('leg' + L, (0.42 * s, 0.14, 1.1), 'body'); m.bone('shin' + L, (0.52 * s, -0.06, 0.66), 'leg' + L); m.bone('foot' + L, (0.54 * s, 0.1, 0.26), 'shin' + L)
        plant_ik(m, 'leg' + L, 'shin' + L, 'foot' + L)

    # ---- jeans and basket boots
    for s, L in ((1, 'L'), (-1, 'R')):
        m.cap((0.42 * s, 0.14, 1.05), (0.52 * s, -0.04, 0.68), 0.36, 0.31, JEAN, 'leg' + L); m.cap((0.52 * s, -0.04, 0.66), (0.54 * s, 0.1, 0.36), 0.3, 0.27, JEAN, 'shin' + L)
        b = 'foot' + L; o = V((0.56 * s, -0.12, 0))
        rbox(m, o + V((0, 0, 0.05)), (0.62, 0.98, 0.1), REDD, b, bevel=0.03, mat=RB)
        for (cx, cy, w, d, ry, rx) in ((0.32, 0, 0.05, 1.0, 5, 0), (-0.32, 0, 0.05, 1.0, -5, 0), (0, -0.5, 0.68, 0.05, 0, 5), (0, 0.5, 0.68, 0.05, 0, -5)):
            n = 5 if w < 0.1 else 3; ln = d if w < 0.1 else w
            for k in range(n + 1):                                         # upright ribs with slots between
                q = -ln / 2 + ln * k / n
                p = o + V((cx * 1.02, q * 0.97, 0.22) if w < 0.1 else (q * 0.97, cy * 1.02, 0.22))
                rbox(m, p, (0.05, 0.075, 0.3) if w < 0.1 else (0.075, 0.05, 0.3), RED, b, rot=(rx, ry, 0), bevel=0.01, mat=RB)
            rbox(m, o + V((cx * 1.06, cy * 1.06, 0.38)), (w + 0.03, d + 0.06, 0.09), RED, b, bevel=0.025, mat=RB)
            rbox(m, o + V((cx * 1.03, cy * 1.03, 0.22)), (w, d, 0.045), RED, b, bevel=0.01, mat=RB)
        m.tube([o + V((-0.36, 0.1, 0.38)), o + V((-0.4, -0.5, 0.34)), o + V((0, -0.68, 0.32)), o + V((0.4, -0.5, 0.34)), o + V((0.36, 0.1, 0.38))], 0.028, STL, b, fuse=None, mat=FE, n=5, sub=2)
        puff(m, (0.54 * s, 0.1, 0.34), (0.54 * s, 0.08, 0.5), 0.31, 0.3, 1, JEAN, 'shin' + L, n=12)

    # ---- parka
    puff(m, (0, 0.14, 0.92), (0, 0.12, 1.5), 0.86, 0.98, 2, TEAL, 'body', n=20, sq=0.82)
    puff(m, (0, 0.12, 1.46), (0, -0.02, 2.62), 1.0, 0.82, 4, TEAL, 'chest', n=20, sq=0.84, mid=1.06)
    puff(m, (0, -0.02, 2.56), (0, -0.16, 2.92), 0.78, 0.4, 1, TEAL, 'chest', n=16, sq=0.9)
    rings(m, (0, 0.14, 0.86), Z, [(0.8, 0), (0.88, 0.02), (0.88, 0.11), (0.82, 0.13)], None, TEALD, 'body', n=18, mat=CL, sq=0.82, thr=60)
    for s, L, S0, E0, H0 in ((1, 'L', SH, EL, HA), (-1, 'R', SR, ER, HR)):
        d1 = (E0 - S0).normalized(); d2 = (H0 - E0).normalized()
        puff(m, S0 - d1 * 0.34, E0 + d1 * 0.08, 0.36, 0.4, 3, TEAL, 'arm' + L, n=14, mid=0.56, fat=0.09)
        puff(m, E0 - d2 * 0.16, H0 - d2 * 0.16, 0.4, 0.34, 3, TEAL, 'fore' + L, n=14, mid=0.42, fat=0.09)
        rings(m, H0 - d2 * 0.2, d2, [(0.28, 0), (0.33, 0.02), (0.33, 0.1), (0.27, 0.12)], None, TEALD, 'fore' + L, n=12, mat=CL)
        m.ell(H0 + d2 * 0.04, (0.27, 0.27, 0.25), RED, 'hand' + L); m.cap(H0 + d2 * 0.02, H0 + d2 * 0.22, 0.25, 0.19, RED, 'hand' + L)
        m.cap(H0 + V((-0.1 * s, 0, 0.12)), H0 + V((-0.28 * s, -0.1, 0.24)), 0.1, 0.085, RED, 'hand' + L)
    # coupons in every pocket, a wristband from the overnight queue
    for s in (1, -1):
        pf = Fr((0.62 * s, -0.62, 1.02), (0, 0, 38 * s))
        rbox(m, pf.p(0, 0, 0), (0.4, 0.1, 0.34), TEALD, 'body', rot=pf.R, bevel=0.03, mat=CL)
        for k, (c_, h_) in enumerate(((YEL, 0.3), (WHT, 0.38), (PINK, 0.26))):
            rbox(m, pf.p(-0.1 + 0.1 * k, -0.015 * k, 0.12 + h_ / 2), (0.13, 0.015, h_), c_, 'body', rot=pf.r((6 * k, -12 + 13 * k, 0)), bevel=0.004, mat=PA)
    dw = (HR - ER).normalized(); rings(m, HR - dw * 0.34, dw, [(0.33, 0), (0.375, 0.01), (0.375, 0.09), (0.33, 0.1)], None, YEL, 'foreR', n=12, mat=PA)
    # ---- fur hood round the face
    HF = Fr((0, -0.76, 2.9), (-22, 0, 0))
    for k in range(13):
        a = rad(-32 + 244 * k / 12); q = HF.p(math.cos(a) * 0.55, 0.08, math.sin(a) * 0.5 - 0.02)
        m.ell(q, (0.17, 0.2, 0.17) if k % 2 else (0.2, 0.17, 0.19), CREAM if k % 3 else mix(CREAM, KRAFT, 0.3), 'head', fuse='b')

    # ---- head: beanie, a very dark face, two eyes and a roller shutter for a mouth
    m.ball(HF.o, (0.45, 0.42, 0.44), FACE, 'head', mat=CL, sub=2)
    hat = Fr(HF.p(0, 0.08, 0.2), HF.r((-12, 4, 0)))
    rings(m, hat.o, hat.d(0, 0, 1), [(0.47, -0.02), (0.53, 0.02), (0.54, 0.14), (0.48, 0.19), (0.47, 0.2)], None, WHT, 'head', n=16, mat=CL, thr=60)
    rings(m, hat.p(0, 0, 0.16), hat.d(0, 0, 1), [(0.48, 0), (0.5, 0.08), (0.46, 0.22), (0.35, 0.38), (0.18, 0.5), (0.0, 0.54)], [RED, WHT, RED, RED, RED], RED, 'head', n=16, mat=CL, thr=70)
    for k in range(16):                                                    # rib knit on the turned-up brim
        a = math.tau * k / 16; rbox(m, hat.p(0.53 * math.cos(a), 0.53 * math.sin(a), 0.08), (0.05, 0.09, 0.17), WHT if k % 2 else CREAM, 'head', rot=hat.R @ Matrix.Rotation(a, 3, 'Z'), bevel=0.018, mat=CL)
    m.bone('pom', hat.p(0, 0, 0.68), 'head')
    for k in range(9):
        a = k * 2.4; z = 1 - 2 * (k + 0.5) / 9; r = math.sqrt(1 - z * z)
        m.ball(hat.p(0.13 * r * math.cos(a), 0.13 * r * math.sin(a), 0.8 + 0.13 * z), 0.115, WHT if k % 2 else CREAM, 'pom', mat=CL, sub=1)
    dangle(m, ['pom'], hat.p(0, 0, 0.9), freq=3.0, damp=0.12, hang=0.0)
    for s in (1, -1):
        e = HF.p(0.2 * s, -0.4, 0.04)
        plate(m, Fr(e, basis(HF.d(0, 0.35, 1), HF.d(1, -0.3 * s, 0))), [(-0.17, 0.05 + 0.07 * s), (-0.12, -0.09), (0.12, -0.09), (0.17, 0.05 - 0.07 * s)], 0.1, GLOW, 'eyes', 0.015, mat='glow')
        rbox(m, HF.p(0.2 * s, -0.42, 0.15), (0.4, 0.13, 0.07), BLK, 'head', rot=HF.r((-15, 22 * -s, 10 * s)), bevel=0.02, mat=CL)
        # push-bar horns
        h = [HF.p(0.42 * s, 0.05, 0.16), HF.p(0.78 * s, 0.02, 0.2), HF.p(1.02 * s, -0.12, 0.42), HF.p(1.04 * s, -0.3, 0.74)]
        m.tube(h[:3], [0.06, 0.06, 0.06], STL, 'head', fuse=None, mat=FE, n=8, sub=3)
        m.tube(h[1:], [0.0601, 0.095, 0.1], RED, 'head', fuse=None, mat=RB, n=8, sub=3)
        rings(m, HF.p(0.44 * s, 0.05, 0.16), HF.d(s, 0, 0), [(0.1, 0), (0.12, 0.02), (0.12, 0.08), (0.09, 0.1)], None, IRON, 'head', n=8, ew=0.03)
    for k in range(4):
        rbox(m, HF.p(0, -0.4 + 0.04 * k, -0.14 - 0.08 * k), (0.42 - 0.04 * k, 0.07, 0.05), STL, 'jaw' if k > 1 else 'head', rot=HF.r((-18, 0, 0)), bevel=0.018, mat=FE)
    m.ball(HF.p(0, -0.24, -0.2), (0.17, 0.13, 0.13), GLOW, 'jaw', mat='glow', sub=1)

    # ---- the doors
    def D(x, z, w, h, col, bone, y=0.0, th=0.08, mat=PW, bevel=0.02, **k):
        return rbox(m, DF.p(x, -y - th / 2, z), (w, th, h), col, bone, rot=DF.R, bevel=bevel, mat=mat, **k)
    D(0, 0.5, 1.5, 1.06, IRON, 'chest', y=-0.16, th=0.16, mat=FE)
    plate(m, Fr(DF.p(0, 0.02, 0.5), DF.R), [(-0.62, -0.44), (0.62, -0.44), (0.62, 0.44), (-0.62, 0.44)], 0.03, FACE, 'chest', 0.01, mat=FE)
    for k in range(3):                                                     # the glow: what drives him
        rbox(m, DF.p(0, -0.03, 0.22 + 0.28 * k), (1.06, 0.05, 0.17), GLOW, 'core', rot=DF.R, bevel=0.02, mat='glow')
    for s in (1, -1):
        D(0.73 * s, 0.5, 0.15, 1.14, STL, 'chest', y=0.0, th=0.24, bevel=0.03)
    D(0, 1.1, 1.66, 0.24, STL, 'chest', th=0.32, bevel=0.04, seg=0.4); D(0, -0.06, 1.66, 0.13, STL, 'chest', th=0.26, bevel=0.03)
    D(0, 1.1, 1.5, 0.19, BLK, 'chest', y=0.3, th=0.04, mat=RB, bevel=0.01)
    txt(m, Fr(DF.p(0, -0.34, 1.035), DF.R), 'OPEN 5 AM', 0.13, GLOW, 'chest', mat='glow', lift=0.012, th=0.026, gap=0.4)
    for s, nm in ((1, 'doorL'), (-1, 'doorR')):
        x0 = 0.325 * s
        rbox(m, DF.p(x0, -0.11, 0.5), (0.56, 0.03, 0.86), GLASS, nm, rot=DF.R, bevel=0.01, mat=RB, seg=0.2, wear=0)
        for (x, z, w, h) in ((0, 0.93, 0.65, 0.1), (0, 0.06, 0.65, 0.12), (0.28, 0.5, 0.09, 0.96), (-0.28, 0.5, 0.09, 0.96)):
            rbox(m, DF.p(x0 + x, -0.12, z), (w, 0.08, h), STL, nm, rot=DF.R, bevel=0.015, mat=PW)
        gl = Fr(DF.p(x0, -0.125, 0.5), DF.R)
        flat(m, gl, [[(-0.2, -0.36), (-0.08, -0.36), (0.2, 0.3), (0.2, 0.4), (0.12, 0.4)], [(0.02, -0.36), (0.07, -0.36), (0.22, 0.02), (0.22, 0.14)]], C('#c4e4e6'), nm, RB, 0.006)
        cr = V((0.05 * s, -0.08)); arms = [(0.0, 0.2), (1.1, 0.24), (2.2, 0.17), (3.0, 0.23), (4.1, 0.2), (5.2, 0.24)]     # where a shoulder went in
        flat(m, gl, [[(cr.x + 0.012 * math.sin(a), cr.y - 0.012 * math.cos(a)), (cr.x + L_ * math.cos(a), cr.y + L_ * math.sin(a)), (cr.x - 0.012 * math.sin(a), cr.y + 0.012 * math.cos(a))] for a, L_ in arms], WHT, nm, RB, 0.012)
        rbox(m, DF.p(x0 - 0.2 * s, -0.19, 0.46), (0.045, 0.05, 0.34), BLK, nm, rot=DF.R, bevel=0.012, mat=RB)
        sg = Fr(DF.p(x0 + 0.03 * s, -0.15, 0.72), DF.r((0, 6 * s, 0)))
        plate(m, sg, [(-0.17, -0.075), (0.17, -0.075), (0.17, 0.085), (-0.17, 0.085)], 0.02, RED if s < 0 else GRN, nm, 0.006, mat=PA)
        txt(m, Fr(sg.p(0, 0, -0.04), sg.R), 'PULL' if s < 0 else 'SALE', 0.09, WHT, nm, mat=PA, lift=0.026, w=0.28, th=0.02)

    # ---- the ram: one car-park bollard, one lump of car park
    R0, R1 = V((-1.28, 0.95, 1.34)), V((-1.08, -1.62, 0.98)); ax = (R1 - R0).normalized(); RL = (R1 - R0).length
    bands = [(0.185, 0), (0.21, 0.04)] + [(0.21, 0.04 + (RL - 0.04) * (k + 1) / 7) for k in range(7)]
    rings(m, R0, ax, bands, [YEL] + [YEL if k % 2 == 0 else BLK for k in range(7)], YEL, 'ram', n=12, mat=PW)
    rnd = random.Random(5); lc = R1 + ax * 0.26
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0)
    for v in bm.verts:
        q = v.co.copy(); k = 1 + 0.16 * noise.noise(q * 1.7) + 0.06 * noise.noise(q * 4.3)
        mx = max(abs(q.x), abs(q.y), abs(q.z)); q = q * (0.55 + 0.45 / mx) * k; v.co = Vector((q.x * 0.42, q.y * 0.42, q.z * 0.36))
    B = basis(ax, (1, 0, 0.3)); bm.verts.index_update()
    push(m, [lc + B @ v.co for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces], CONC, 'ram', RB, thr=28); bm.free()
    for k in range(5):
        a = k * 1.3; o = lc + B @ V((0.24 * math.cos(a), 0.24 * math.sin(a), 0.28)); q = o + ax * (0.22 + 0.1 * rnd.random()) + V((rnd.uniform(-.08, .08), 0, rnd.uniform(-.08, .08)))
        m.cyl(o, q, 0.024, C('#8a4a2a'), 'ram', n=5, mat=FE)
    m.bone('hitfx', lc + ax * 0.45, 'ram')
    for k in range(14):                                                    # impact: sparks off the lump
        a = math.tau * k / 14; o = lc + ax * 0.3 + B @ V((0.36 * math.cos(a), 0.36 * math.sin(a), 0)); d = (B @ V((math.cos(a), math.sin(a), 0.55 if k % 2 else 0.2))).normalized()
        if (o + d * 0.7).z > 0.25:
            m.lathe([(0, 0), (0.06, 0.14), (0, 0.46 + 0.17 * (k % 3))], GLOW, 'hitfx', base=o, axis=d, n=4, mat='glow')

    # ---- the TV he will not let go of
    TF = Fr((1.36, -0.42, 1.24), (0, 6, -9))
    rbox(m, TF.o, (0.32, 1.45, 0.98), KRAFT, 'tv', rot=TF.R, bevel=0.025, seg=0.36, mat=PA)
    sc = Fr(TF.p(0.16, 0, 0), TF.r((0, 0, 90)))
    flat(m, sc, [([(-0.6, -0.26), (0.6, -0.26), (0.6, 0.38), (-0.6, 0.38)], BLK), ], BLK, 'tv', PA, 0.006)
    flat(m, sc, [([(-0.55, -0.21), (0.55, -0.21), (0.55, 0.33), (-0.55, 0.33)], C('#2f7fb0')), ([(-0.55, -0.21), (0.55, -0.21), (0.55, -0.02), (0.1, 0.1), (-0.2, -0.04), (-0.55, 0.06)], GRN), ([(0.2, 0.12), (0.34, 0.1), (0.38, 0.22), (0.27, 0.27), (0.18, 0.21)], YEL)], BLK, 'tv', PA, 0.012)
    txt(m, Fr(sc.p(-0.2, 0, -0.44), sc.R), 'BIG TV', 0.13, RED, 'tv', mat=PA, lift=0.01, th=0.03)
    st = Fr(TF.p(0.05, -0.76, 0.2), TF.r((-24, 0, 0))); burst(m, st, 0.24, 0.33, 11, YEL, 'tv', PA, 0.02)
    txt(m, Fr(st.p(0, -0.02, -0.07), st.R), '-75%', 0.15, RED, 'tv', mat=PA, lift=0.012, w=0.42, th=0.028)
    rbox(m, TF.p(0, 0, 0.495), (0.34, 0.12, 0.02), CREAM, 'tv', rot=TF.R, bevel=0.005, mat=PA)
    rbox(m, TF.p(0, -0.735, 0), (0.07, 0.015, 0.99), CREAM, 'tv', rot=TF.R, bevel=0.004, mat=PA)

    # ---- a cart for a rucksack
    K = Fr((0, 1.16, 2.0), (-14, 0, 0))
    lo, hi = (0.46, 0.34, -0.4), (0.62, 0.48, 0.42)
    cor = lambda z, sx, sy: K.p(sx * (lo[0] + (hi[0] - lo[0]) * z), sy * (lo[1] + (hi[1] - lo[1]) * z), lo[2] + (hi[2] - lo[2]) * z)
    for z, r in ((0, 0.022), (0.33, 0.016), (0.66, 0.016), (1, 0.03)):
        wire(m, [cor(z, 1, 1), cor(z, -1, 1), cor(z, -1, -1), cor(z, 1, -1), cor(z, 1, 1)], r, STL, 'pack')
    for k in range(7):
        q = -1 + 2 * k / 6
        wire(m, [cor(0, q, -1), cor(0, q, 1), cor(1, q, 1)], 0.014, STL, 'pack')
    for s in (1, -1):
        for k in range(1, 5):
            q = -1 + 2 * k / 5; wire(m, [cor(0, s, q), cor(1, s, q)], 0.014, STL, 'pack')
        wire(m, [cor(0, s, -0.6), K.p(0.42 * s, -0.2, -0.95), K.p(0.42 * s, 0.4, -0.95), cor(0, s, 0.9)], 0.03, IRON, 'pack', n=5)
        for y in (-0.15, 0.36):
            m.cyl(K.p(0.46 * s, y, -1.03), K.p(0.38 * s, y, -1.03), 0.085, BLK, 'pack', n=10, mat=RB, bevel=0.015)
        # shoulder straps: ratchet webbing
        m.tube([K.p(0.5 * s, -0.4, 0.3), (0.62 * s, 0.35, 2.75), (0.66 * s, -0.35, 2.62), (0.74 * s, -0.86, 2.2)], [0.055] * 4, YEL, 'chest', fuse=None, mat=CL, n=4, sub=3)
    sf = Fr(K.p(0, 0.47, 0.06), K.r((8, 0, 180)))
    plate(m, sf, [(-0.46, -0.24), (0.46, -0.24), (0.46, 0.26), (-0.46, 0.26)], 0.03, WHT, 'pack', 0.01, mat=PA)
    txt(m, Fr(sf.p(0, 0, 0.03), sf.R), 'FIRST', 0.17, RED, 'pack', mat=PA, lift=0.036, th=0.036); txt(m, Fr(sf.p(0, 0, -0.17), sf.R), 'IN LINE', 0.13, BLK, 'pack', mat=PA, lift=0.036, th=0.026)

    def gift(nm, c, size, rot, col, rib, bow=True, lid=True):
        f = Fr(c, rot); m.bone(nm, f.o, 'pack'); x, y, z = size
        rbox(m, f.o, size, col, nm, rot=f.R, bevel=0.02, mat=PA, seg=0.3)
        if lid:
            rbox(m, f.p(0, 0, z * 0.42), (x * 1.08, y * 1.08, z * 0.2), light(col, 0.18), nm, rot=f.R, bevel=0.02, mat=PA)
        if rib:
            rbox(m, f.p(0, 0, 0.012), (x * 0.18, y * 1.1, z * 1.07), rib, nm, rot=f.R, bevel=0.008, mat=CL); rbox(m, f.p(0, 0, 0.012), (x * 1.1, y * 0.18, z * 1.07), rib, nm, rot=f.R, bevel=0.008, mat=CL)
            if bow:
                for s in (1, -1):
                    m.torus(f.p(0.1 * s, 0, z * 0.56 + 0.06), 0.1, 0.036, rib, nm, rot=f.r((90, 35 * s, 0)), n=8, m=4, mat=CL)
        return f
    gift('loot1', K.p(-0.26, 0.05, 0.42), (0.62, 0.62, 0.62), K.r((4, -8, 14)), PURP, YEL)
    gift('loot2', K.p(0.32, 0.1, 0.36), (0.5, 0.6, 0.5), K.r((-6, 10, -10)), KRAFT, None, lid=False)
    f = Fr(K.p(0.32, 0.1, 0.36), K.r((-6, 10, -10))); txt(m, Fr(f.p(0, 0.3, -0.05), f.r((0, 0, 180))), 'TOYS', 0.13, BLK, 'loot2', mat=PA, lift=0.008, w=0.42, th=0.026)
    gift('loot3', K.p(0.2, -0.02, 0.84), (0.52, 0.5, 0.42), K.r((8, 14, 30)), GRN, RED)
    gift('loot4', K.p(-0.2, 0.02, 0.98), (0.4, 0.4, 0.4), K.r((-5, -12, -20)), PINK, WHT)
    m.cyl(K.p(-0.42, -0.2, 0.0), K.p(-0.78, -0.12, 1.3), 0.075, RED, 'pack', n=8, mat=PA); m.cyl(K.p(0.52, 0.2, 0.1), K.p(0.82, 0.3, 1.1), 0.07, C('#3a86b8'), 'pack', n=8, mat=PA)      # rolls of wrapping paper

    # ---- scarf, ticket, straps
    m.torus((0, -0.24, 2.52), 0.62, 0.14, RED, 'chest', rot=(-8, 0, 0), n=18, m=7, mat=CL)
    def cloth(nm, top, d, n, w, L, side, th=0.05, cols=(RED, WHT), parent='chest', **k):
        pts = [V(top) + V(d) * L * i / n for i in range(n + 1)]; bs = []
        for i in range(n):
            b = '%s%d' % (nm, i); m.bone(b, pts[i], parent if i == 0 else bs[-1]); bs.append(b)
        g = [[pts[i] + V(side) * w * (j - 1) * 0.5 for j in range(3)] for i in range(n + 1)]
        g = [r2 for i in range(n) for r2 in (g[i], [a.lerp(b, 0.5) for a, b in zip(g[i], g[i + 1])])] + [g[n]]
        sheet(m, g, th, cols[0], colf=lambda i, j: cols[(i // 2 + 1) % 2], hem=cols[0], w=lambda i, j: {bs[min(n - 1, i // 2)]: 1.0} if i % 2 else ({bs[i // 2]: 0.5, bs[i // 2 - 1]: 0.5} if 0 < i // 2 < n else {bs[0 if i == 0 else n - 1]: 1.0}))
        dangle(m, bs, pts[-1], **k)
        return pts, bs
    cloth('scA', (0.42, 0.28, 2.6), V((0.35, 0.75, -0.56)).normalized(), 5, 0.34, 1.9, V((0.86, -0.3, 0.1)), freq=0.8, damp=0.2, hang=0.55, floor=0.06, drive=lambda c, t: (1.2 * sn(t, 0.2), 3 + 2 * sn(2 * t), 1.5 * sn(2 * t, 0.3)))
    m.bone('tick', HF.p(0.98, -0.12, 0.3), 'head'); tf = Fr(HF.p(0.98, -0.14, 0.3))
    wire(m, [tf.o, tf.p(0, 0, -0.14)], 0.014, BLK, 'tick'); plate(m, tf, [(-0.15, -0.5), (0.15, -0.5), (0.15, -0.2), (0.07, -0.12), (-0.07, -0.12), (-0.15, -0.2)], 0.02, WHT, 'tick', 0.008, mat=PA)
    txt(m, Fr(tf.p(0, 0, -0.42)), '001', 0.17, RED, 'tick', mat=PA, lift=0.026, w=0.25, th=0.034)
    dangle(m, ['tick'], tf.p(0, 0, -0.45), freq=1.4, damp=0.12)

    # ---- motion
    def doors(o, j=0.0):
        return {'doorL': P(loc=(0.4 * o + j, 0, 0)), 'doorR': P(loc=(-0.4 * o - j, 0, 0)), 'core': P(s=(max(0.03, min(1, 0.12 + 1.1 * o)), 1, 1))}
    nofx = {'hitfx': P(s=0.02)}
    jost = lambda k: {'loot%d' % (i + 1): P(loc=(0, 0, abs(k) * 0.05 * (1 + i % 2)), rot=(3 * k * (1 if i % 2 else -1), 4 * k * (1 if i > 1 else -1), 0)) for i in range(4)}

    def idle(t):
        p = bump(t, 0.52, 0.6, 0.82)                                       # checks the time, tries the door again
        return merge(nofx, doors(0.1 + 0.1 * sn(t, 0.1) + 0.45 * p, 0.012 * math.sin(t * 120) * p), jost(0.4 * sn(2 * t)),
                     {'body': P(loc=(0.03 * sn(t), 0, 0.025 * sn(2 * t)), rot=(1.5 * sn(2 * t, 0.1), 1.5 * sn(t), 0)), 'chest': P(rot=(3 + 2 * sn(2 * t, 0.15), 1.5 * sn(t, 0.1), 4 * sn(t, 0.05)), s=1 + 0.008 * sn(2 * t)),
                      'head': P(rot=(-4 + 3 * sn(2 * t, 0.4), 3 * sn(t, 0.3), 16 * sn(t, 0.22))), 'jaw': P(rot=(3 + 5 * sn(2 * t, 0.6), 0, 0)),
                      'armR': P(rot=(3 * sn(2 * t, 0.2), 0, 0)), 'foreR': P(rot=(-3 * sn(2 * t, 0.3), 0, 3 * sn(t, 0.4))), 'armL': P(rot=(2 * sn(2 * t, 0.25), -2 * sn(t), 0))})
    m.clip('idle', 2.6, idle, True)


    def foot(ph):
        def mv(c, t):
            if c != 'move':
                return None
            u = (t + ph) % 1.0
            if u < 0.55:
                k = u / 0.55; return V((0, -0.46 + 0.92 * k, 0)), (0, 0, 0)
            k = (u - 0.55) / 0.45; return V((0, 0.46 - 0.92 * ease(k), 0.34 * math.sin(math.pi * k))), (18 * math.sin(math.pi * k) * (1 - 2 * k) * -1, 0, 0)
        return mv
    for k_, q in m.d['post']:
        q['move'] = foot(0.0 if q['a'] == 'legL' else 0.5)

    def move(t):
        b = sn(2 * t, 0.1)
        return merge(nofx, doors(0.14 + 0.12 * b), jost(1.2 * sn(2 * t, 0.3)),
                     {'body': P(loc=(0.07 * sn(t, 0.05), 0, 0.05 * b - 0.05), rot=(9, 3.5 * sn(t, 0.05), 5 * sn(t, 0.3))), 'chest': P(rot=(9 + 2 * b, -3 * sn(t, 0.05), -9 * sn(t, 0.3))), 'head': P(rot=(-12 - 3 * b, 0, 5 * sn(t, 0.3))),
                      'armR': P(rot=(-6 + 10 * sn(t, 0.3), 0, 0)), 'foreR': P(rot=(4 * sn(t, 0.35), 0, 0)), 'armL': P(rot=(6 * sn(t, 0.8), 0, 0)), 'jaw': P(rot=(12 + 6 * b, 0, 0))})
    m.clip('move', 0.78, move, True)

    def attack(t):
        w = seg(t, 0.0, 0.27) * (1 - seg(t, 0.28, 0.39)); k = seg(t, 0.28, 0.39) * (1 - seg(t, 0.56, 1.0)); im = bump(t, 0.36, 0.42, 0.62); sh = math.sin(t * 90) * bump(t, 0.39, 0.42, 0.6)
        return merge(doors(1.0 * seg(t, 0.24, 0.36) * (1 - seg(t, 0.66, 0.95)) + 0.1), jost(1.6 * im + 0.5 * w),
                     {'hitfx': P(s=(max(0.02, 1.15 * im),) * 3, rot=(0, 50 * t, 0)), 'body': P(loc=(-0.05 * w, 0.3 * w - 0.46 * k, -0.1 * w - 0.1 * k + 0.02 * sh), rot=(-7 * w + 15 * k, 0, -13 * w + 9 * k)),
                      'chest': P(rot=(-6 * w + 10 * k + 1.5 * sh, 0, -20 * w + 17 * k)), 'head': P(rot=(12 * w - 24 * k, 0, 26 * w - 20 * k)), 'jaw': P(rot=(12 * w + 24 * k, 0, 0)), 'eyes': P(s=1 + 0.12 * (w + k)),
                      'armR': P(loc=(0, 0.1 * w - 0.12 * k, 0), rot=(26 * w - 34 * k, 0, -4 * w)), 'foreR': P(rot=(6 * w - 8 * k, 0, 4 * k)), 'handR': P(rot=(-28 * w + 26 * k, 0, 12 * w - 14 * k)),
                      'armL': P(rot=(-8 * w + 10 * k, -10 * w, 0))})
    m.clip('attack', 0.62, attack, False)

    def hit(t):
        k = bump(t, 0.0, 0.24, 1.0); j = math.sin(t * 42) * (1 - t) * k
        return merge(nofx, doors(0.1 + 0.5 * k, 0.02 * j), jost(1.5 * k), {'body': P(loc=(0, 0.09 * k, 0), rot=(-6 * k, 0, 5 * k)), 'chest': P(rot=(-9 * k, 3 * j, 8 * k)), 'head': P(rot=(-12 * k, 8 * j, -10 * k)), 'jaw': P(rot=(20 * k, 0, 0)),
                                                                    'armR': P(rot=(8 * k, 0, 0)), 'armL': P(rot=(-6 * k, -6 * k, 0)), 'eyes': P(s=1 - 0.6 * k)})
    m.clip('hit', 0.36, hit, False)

    def enrage(t):
        j = math.sin(math.tau * 11 * t); b = sn(3 * t)
        return merge(nofx, doors(0.85 + 0.15 * b, 0.015 * j), jost(1.0 * b), {'body': P(loc=(0.012 * j, 0, -0.08 + 0.05 * b), rot=(8 + 3 * b, 0, 5 * sn(t))), 'chest': P(rot=(7 + 3 * b, 0, -8 * sn(t))), 'head': P(rot=(-16 + 5 * b, 1.5 * j, 5 * sn(t))),
                                                                       'jaw': P(rot=(20 + 6 * j, 0, 0)), 'eyes': P(s=1.12 + 0.05 * j), 'armR': P(rot=(8 + 9 * b, 0, 0)), 'handR': P(rot=(-6 - 6 * b, 0, 0)), 'armL': P(rot=(4 * b, -5, 0))})
    m.clip('enrage', 1.5, enrage, True)

    # death: legs go, the loot leaves without him, and he hits the floor still holding the TV
    tg = {'body': ((0.0, 0.35, 0.82), (76, 0, 5), 0.4, 0.62, dict(hop=0.07)), 'ram': ((-1.75, -0.7, 0.24), (4, 0, -28), 0.24, 0.5, dict(hop=0.05)),
          'loot1': ((-1.35, -2.3, 0.31), (0, 0, 40), 0.5, 0.78, dict(arc=0.75, spin=(360, 0, 0), hop=0.1)), 'loot2': ((1.95, -1.4, 0.26), (0, 0, -25), 0.5, 0.75, dict(arc=0.7, spin=(0, 360, 0), hop=0.08)),
          'loot3': ((0.75, -3.0, 0.22), (0, 0, 15), 0.48, 0.8, dict(arc=0.95, spin=(360, 0, 0), hop=0.12)), 'loot4': ((-0.35, -3.3, 0.21), (0, 0, 70), 0.5, 0.88, dict(arc=1.1, spin=(720, 0, 0), hop=0.16))}

    def last(t):
        r = seg(t, 0.02, 0.2); q = r * (1 - seg(t, 0.36, 0.5)); f = seg(t, 0.4, 0.62); d = seg(t, 0.64, 0.9); sh = math.sin(t * 70) * q
        return merge(nofx, doors(0.9 * r * (1 - 0.8 * seg(t, 0.2, 0.28) + 0.8 * seg(t, 0.3, 0.38)) * (1 - d)), {'core': P(s=(max(0.05, 1 - d), 1, max(0.05, 1 - d)))},
                     {'body': P(loc=(0, 0.1 * r, -0.28 * seg(t, 0.2, 0.36)), rot=(-8 * r, 3 * sh, 0)), 'chest': P(rot=(-12 * q + 4 * f, 3 * sh, 0)), 'head': P(rot=(-20 * r + 2 * f, 6 * sh, 22 * f)), 'jaw': P(rot=(30 * r - 14 * d, 0, 0)),
                      'eyes': P(s=max(0.03, 1 + 0.3 * r - 1.3 * d)), 'armR': P(rot=(-30 * r - 96 * f, 16 * f, 0)), 'foreR': P(rot=(-20 * f, 0, 0)), 'armL': P(rot=(-16 * f, 0, 0)),
                      'legL': P(rot=(18 * seg(t, 0.2, 0.36) * (1 - f) - 8 * f, 0, -6 * f)), 'legR': P(rot=(18 * seg(t, 0.2, 0.36) * (1 - f) - 14 * f, 0, 6 * f)), 'shinL': P(rot=(-30 * seg(t, 0.2, 0.36) * (1 - f) + 16 * f, 0, 0)), 'shinR': P(rot=(-30 * seg(t, 0.2, 0.36) * (1 - f) + 24 * f, 0, 0))})
    scatter2(m, tg, 2.2, last, hop=0.05)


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
