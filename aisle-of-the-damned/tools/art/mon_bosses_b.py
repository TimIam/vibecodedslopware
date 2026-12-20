"""Bosses, set B (see monsters.py): Osric the Lich of the Late Shift, Madam Claimtag of the Lost and Found and
the Loss Leader. Built at real size (3.5 to 3.9 m), 15-25k triangles each. The game camera sits at (+X, -Y, up),
so the loud props go on the front and on the model's left."""
import math, random
from monlib import *
from monlib import _rotm, _align
from mathutils import Vector, Matrix, Euler
from mon_folk import Fr, basis, band
from mon_things import blade

rad = math.radians


# ------------------------------------------------------------------ helpers

def crpath(pts, k=4):
    """Catmull-Rom samples through pts (k per span, last point included)."""
    pts = [V(p) for p in pts]
    out = []
    for i in range(len(pts) - 1):
        p0 = pts[max(0, i - 1)]; p1 = pts[i]; p2 = pts[i + 1]; p3 = pts[min(len(pts) - 1, i + 2)]
        for j in range(k):
            t = j / k
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t))
    out.append(pts[-1].copy())
    return out


def shade(col, rnd, k=0.1):
    f = 1 + rnd.uniform(-k, k)
    return tuple(min(1.0, x * f) for x in col)


def sheet(m, grid, th, col, bone, mat='matte', thr=50):
    """Thin solid through a grid of points (rows of equal length): brims, pages, cloth panels."""
    G = [[V(p) for p in row] for row in grid]
    R = len(G); Cn = len(G[0])
    bm = bmesh.new()
    top, bot = [], []
    for i in range(R):
        tr, br = [], []
        for j in range(Cn):
            du = G[min(i + 1, R - 1)][j] - G[max(i - 1, 0)][j]
            dv = G[i][min(j + 1, Cn - 1)] - G[i][max(j - 1, 0)]
            n = du.cross(dv)
            if n.length < 1e-9:
                n = Vector((0, 0, 1))
            n.normalize()
            tr.append(bm.verts.new(G[i][j] + n * th * 0.5)); br.append(bm.verts.new(G[i][j] - n * th * 0.5))
        top.append(tr); bot.append(br)
    for i in range(R - 1):
        for j in range(Cn - 1):
            bm.faces.new((top[i][j], top[i + 1][j], top[i + 1][j + 1], top[i][j + 1]))
            bm.faces.new((bot[i][j], bot[i][j + 1], bot[i + 1][j + 1], bot[i + 1][j]))
    for j in range(Cn - 1):
        bm.faces.new((top[0][j], top[0][j + 1], bot[0][j + 1], bot[0][j]))
        bm.faces.new((top[R - 1][j], bot[R - 1][j], bot[R - 1][j + 1], top[R - 1][j + 1]))
    for i in range(R - 1):
        bm.faces.new((top[i][0], bot[i][0], bot[i + 1][0], top[i + 1][0]))
        bm.faces.new((top[i][Cn - 1], top[i + 1][Cn - 1], bot[i + 1][Cn - 1], bot[i][Cn - 1]))
    return m._add(bm, col, bone, mat, None, thr)


def ribbon(m, pts, widths, th, cols, bone, up=(0, 0, 1), sub=3, stripe=2, mat='matte', fringe=0, fcol=None, thr=60, start=0):
    """Cloth strip through pts (scarves, receipts, straps). widths: full width per control point (or one number).
    cols: colours cycled every `stripe` samples, so the strip is striped across. bone: a name, or fn(u, p) -> name
    (u = 0..1 along the strip). up: rough face normal (vector or fn(p)). fringe: tassels on the far end.
    Returns the sampled centre line."""
    cp = [V(p) for p in pts]
    if not isinstance(widths, (list, tuple)):
        widths = [widths] * len(cp)
    S = crpath(cp, sub)
    N = len(S)
    Wd = []
    for i in range(N):
        u = i / (N - 1) * (len(cp) - 1)
        a = min(len(cp) - 2, int(u)); f = u - a
        Wd.append(widths[a] + (widths[a + 1] - widths[a]) * f)
    secs = []
    for i, p in enumerate(S):
        tan = (S[min(i + 1, N - 1)] - S[max(i - 1, 0)]).normalized()
        u_ = V(up(p)) if callable(up) else V(up)
        side = tan.cross(u_)
        if side.length < 1e-5:
            side = tan.orthogonal()
        side.normalize()
        n = side.cross(tan).normalized()
        w = Wd[i] * 0.5
        secs.append((p + side * w + n * th * 0.5, p + side * w - n * th * 0.5, p - side * w - n * th * 0.5, p - side * w + n * th * 0.5, side, tan))
    i = 0
    while i < N - 1:
        j = min(N - 1, i + stripe - ((i + start) % stripe) if stripe > 1 else i + 1)
        col = cols[((i + start) // stripe) % len(cols)]
        bm = bmesh.new()
        rings = [[bm.verts.new(q) for q in secs[k][:4]] for k in range(i, j + 1)]
        for a, b in zip(rings, rings[1:]):
            for k in range(4):
                bm.faces.new((a[k], a[(k + 1) % 4], b[(k + 1) % 4], b[k]))
        if i == 0:
            bm.faces.new(rings[0][::-1])
        if j == N - 1:
            bm.faces.new(rings[-1])
        b_ = bone(i / (N - 1), S[i]) if callable(bone) else bone
        m._add(bm, col, b_, mat, None, thr)
        i = j
    if fringe:
        p = S[-1]; side, tan = secs[-1][4], secs[-1][5]
        b_ = bone(1.0, p) if callable(bone) else bone
        for k in range(fringe):
            x = (k + 0.5) / fringe - 0.5
            q = p + side * x * Wd[-1]
            m.cone(q - tan * 0.01, q + tan * (0.09 + 0.03 * ((k * 7) % 3)) + side * x * 0.03, Wd[-1] / fringe * 0.42, 0.004, fcol or cols[0], b_, n=3)
    return S


def coil(m, pts, rc, rw, pitch, col, bones, mat='satin', seg=7):
    """Coiled cable round a path. bones: list of bone names, the coil is split evenly between them."""
    S = crpath(pts, 6)
    L = [0.0]
    for a, b in zip(S, S[1:]):
        L.append(L[-1] + (b - a).length)
    tot = L[-1]
    turns = max(1, int(tot / pitch))
    n = turns * seg
    out = []
    nrm = None
    for i in range(n + 1):
        d = tot * i / n
        k = max(0, min(len(S) - 2, next((j for j in range(len(L) - 1) if L[j + 1] >= d), len(S) - 2)))
        f = (d - L[k]) / max(1e-9, L[k + 1] - L[k])
        p = S[k].lerp(S[k + 1], f)
        tan = (S[k + 1] - S[k]).normalized()
        if nrm is None:
            nrm = tan.orthogonal().normalized()
        nrm = (nrm - tan * nrm.dot(tan)).normalized()
        bi = tan.cross(nrm)
        a = math.tau * i / seg
        r = rc * min(1.0, 0.35 + 3.0 * min(i, n - i) / n)
        out.append(p + (nrm * math.cos(a) + bi * math.sin(a)) * r)
    per = len(out) // len(bones)
    for bi_, b in enumerate(bones):
        a = bi_ * per; e = len(out) if bi_ == len(bones) - 1 else (bi_ + 1) * per + 1
        m.tube(out[a:e], rw, col, b, fuse=None, mat=mat, n=4, sub=1)
    return S


def flames(m, c, r, n, h, bone, col, col2=None, seed=1, lean=(0, 0, 0), w=0.07, up=(0, 0, 1)):
    """Ring of flame tongues round c (glow)."""
    rnd = random.Random(seed)
    c = V(c); Q = _align(up)
    for i in range(n):
        a = math.tau * (i + rnd.uniform(-0.25, 0.25)) / n
        o = Q @ Vector((math.cos(a), math.sin(a), 0))
        tg = Q @ Vector((-math.sin(a), math.cos(a), 0))
        hh = h * rnd.uniform(0.65, 1.15)
        ax = Q @ Vector((0, 0, 1))
        p0 = c + o * r
        p1 = c + o * r * 1.25 + ax * hh * 0.45 + tg * hh * 0.1
        p2 = c + o * r * 0.8 + ax * hh + tg * hh * 0.22 + V(lean) * hh
        blade(m, [p0 - ax * hh * 0.12, p1, p2], [w * 0.6, w, 0.0], w * 0.7, col, bone, side=tg, mat='glow', thr=60)
        if col2 is not None and i % 2 == 0:
            blade(m, [p0 + o * 0.02, p1 * 0.5 + p0 * 0.5 + o * 0.03, p1 + o * 0.035 + ax * hh * 0.1], [w * 0.35, w * 0.5, 0.0], w * 0.4, col2, bone, side=tg, mat='glow', thr=60)


def tag(m, c, R, w, h, col, bone, bcol=None, th=0.016, hole=None, bfrac=0.3, mat='matte'):
    """Price tag: a card with two clipped corners at its +z end, lying in the local x-z plane of R (local y is the
    face normal), with a coloured band across it (bcol)."""
    c = V(c); R = R if isinstance(R, Matrix) else _rotm(R)
    k = 0.3 * w
    out = [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2 - k), (w / 2 - k, h / 2), (-w / 2 + k, h / 2), (-w / 2, h / 2 - k)]
    bm = bmesh.new()
    a = [bm.verts.new((x, -th / 2, z)) for x, z in out]; b = [bm.verts.new((x, th / 2, z)) for x, z in out]
    bm.faces.new(a); bm.faces.new(b[::-1])
    for i in range(6):
        bm.faces.new((a[i], b[i], b[(i + 1) % 6], a[(i + 1) % 6]))
    M = Matrix.Translation(c) @ R.to_4x4()
    m._add(bm, col, bone, mat, None, 40, M)
    if bcol is not None:
        zb = -h / 2 + h * (0.12 + bfrac * 0.5)
        m.box(c + R @ Vector((0, 0, zb)), (w * 1.02, th * 1.7, h * bfrac), bcol, bone, rot=R)
    if hole is not None:
        m.box(c + R @ Vector((0, 0, h / 2 - k * 0.9)), (w * 0.2, th * 1.8, w * 0.2), hole, bone, rot=R)


# 3 x 5 pixel letters (rows top to bottom)
FONT = {
    'C': ('###', '#..', '#..', '#..', '###'), 'L': ('#..', '#..', '#..', '#..', '###'), 'A': ('###', '#.#', '###', '#.#', '#.#'),
    'I': ('###', '.#.', '.#.', '.#.', '###'), 'M': ('#...#', '##.##', '#.#.#', '#...#', '#...#'), 'S': ('###', '#..', '###', '..#', '###'),
    '5': ('###', '#..', '###', '..#', '###'), '0': ('###', '#.#', '#.#', '#.#', '###'), '-': ('...', '...', '###', '...', '...'),
    '%': ('#.#', '..#', '.#.', '#..', '#.#'), '!': ('#', '#', '#', '.', '#'), 'E': ('###', '#..', '##.', '#..', '###'),
    'D': ('##.', '#.#', '#.#', '#.#', '##.'), 'O': ('###', '#.#', '#.#', '#.#', '###'), 'P': ('###', '#.#', '###', '#..', '#..'),
    'N': ('#.#', '###', '###', '#.#', '#.#'), 'T': ('###', '.#.', '.#.', '.#.', '.#.'), 'U': ('#.#', '#.#', '#.#', '#.#', '###'),
}


def text(m, f, s, px, col, bone, depth=0.012, mat='matte', gap=1):
    """Blocky pixel text centred on frame f (x right as read, z up, the text faces local -y). px = pixel size."""
    W = sum(len(FONT[ch][0]) for ch in s) + gap * (len(s) - 1)
    x0 = -W * px / 2
    for ch in s:
        g = FONT[ch]; cw = len(g[0])
        for r, row in enumerate(g):
            c = 0
            while c < cw:
                if row[c] == '#':
                    e = c
                    while e + 1 < cw and row[e + 1] == '#':
                        e += 1
                    m.box(f.p(x0 + (c + e + 1) * px / 2, -depth / 2, (2 - r) * px), ((e - c + 1) * px * 1.02, depth, px * 1.02), col, bone, rot=f.r(), mat=mat)
                    c = e + 1
                else:
                    c += 1
        x0 += (cw + gap) * px


def bony_hand(m, f, bone, s=1.0, curl=0.3, col=BONE, spread=0.5, tip=None, L=(0.15, 0.12, 0.1)):
    """Skeleton hand in frame f: origin at the wrist, z along the fingers, -y is the palm side, +x toward the
    thumb. curl in radians per knuckle (about 0.9 closes a fist round a handle)."""
    m.box(f.p(0, 0, 0.1 * s), (0.2 * s, 0.07 * s, 0.19 * s), col, bone, rot=f.r(), bevel=0.025 * s)
    m.ball(f.p(0, 0, -0.01 * s), 0.055 * s, col, bone, sub=1)
    for i in range(4):
        k = (i - 1.5) / 1.5
        a0 = -k * spread * 0.4
        p = V((-k * 0.078 * s, 0, 0.19 * s)); ang = 0.0
        for j, L_ in enumerate(L):
            ang += curl * (0.6 if j == 0 else 1.15)
            d = V((math.sin(a0) * math.cos(ang), -math.sin(ang), math.cos(a0) * math.cos(ang)))
            q = p + d * L_ * s * (1 - 0.14 * abs(k))
            last = j == 2
            m.cone(f.p(*p), f.p(*q), 0.027 * s * (1 - 0.13 * j), 0.004 * s if last else 0.021 * s * (1 - 0.13 * j), tip if (last and tip) else col, bone, n=5)
            p = q
    p = V((0.1 * s, -0.01 * s, 0.05 * s)); ang = 0.0
    for j, L in enumerate((0.11, 0.09)):
        ang += curl * 0.7
        d = V((0.75 * math.cos(ang), -math.sin(ang) * 0.9, 0.6 * math.cos(ang))).normalized()
        q = p + d * L * s
        m.cone(f.p(*p), f.p(*q), 0.03 * s, 0.004 * s if j else 0.024 * s, tip if (j and tip) else col, bone, n=5)
        p = q


def grow(m, bones, pivot, k):
    """Scale everything bound to `bones` (pieces and pivots) about a point: a bigger head on a finished body."""
    pv = V(pivot)
    for pc in m.pieces:
        if pc['bone'] in bones:
            pc['v'] = [pv + (v - pv) * k for v in pc['v']]
    for b in bones:
        h, par = m.bones[b]
        m.bones[b] = (pv + (h - pv) * k, par)


def settle(m, targets):
    """Death helper: bones fly to final WORLD pivot positions and rotations (children ride their parents).
    targets: {bone: dict(pos=(x, y, z) | None, rot=(deg), t=(t0, t1), s=scale | None, hop=0.0, ref=(rest point, world point))}
    ref places a rest-pose point of the bone (say the centre of a skull) at a world point instead of the pivot.
    Returns fn(t) -> pose."""
    order = []

    def visit(b):
        if b in order:
            return
        par = m.bones[b][1]
        if par:
            visit(par)
        order.append(b)
    for b in m.bones:
        visit(b)
    fin, local = {}, {}
    for b in order:
        hd, par = m.bones[b]
        if par is None:
            fin[b] = (hd.copy(), Matrix.Identity(3)); continue
        pp, pr = fin[par]
        rest = hd - m.bones[par][0]
        if b in targets:
            tg = targets[b]
            wr = _rotm(tg.get('rot', (0, 0, 0)))
            if tg.get('ref'):
                rp, wp = tg['ref']
                pos = V(wp) - wr @ (V(rp) - hd)
            elif tg.get('pos') is not None:
                pos = V(tg['pos'])
            else:
                pos = pp + pr @ rest
            lr = pr.inverted() @ wr
            loc = pr.inverted() @ (pos - pp) - rest
            e = lr.to_euler('XYZ')
            local[b] = (loc, (math.degrees(e.x), math.degrees(e.y), math.degrees(e.z)))
            fin[b] = (pos, wr)
        else:
            fin[b] = (pp + pr @ rest, pr)

    def fn(t):
        p = {}
        for b, (loc, e) in local.items():
            tg = targets[b]
            t0, t1 = tg.get('t', (0.3, 0.7))
            a = seg(t, t0, t1)
            g = a * a if tg.get('grav', True) else a
            hop = tg.get('hop', 0.0) * bump(t, t1, t1 + 0.06, t1 + 0.16)
            sc = tg.get('s')
            if sc is None:
                s = 1
            else:
                sc = sc if isinstance(sc, (tuple, list)) else (sc, sc, sc)
                s = tuple(1 + (x - 1) * a for x in sc)
            p[b] = P(loc=(loc.x * a, loc.y * a, loc.z * g + hop), rot=(e[0] * a, e[1] * a, e[2] * a), s=s)
        return p
    return fn


# ------------------------------------------------------------------ boss_lich
# Osric, the Lich of the Late Shift: a towering skeletal night manager afloat in tattered violet robes over a shirt
# and tie. Horned skull with cold green eyes under a flipped-up manager's visor worn as a crown, till drawers for
# pauldrons, a lanyard with a huge ID badge, the PA microphone for a wand and a punch-clock phylactery on a chain.

@model('boss_lich', tris=22000, size=3.45)
def boss_lich(m):
    VI = C('#3d2568'); VI2 = C('#6a48a8'); VID = C('#1c1034'); BN = C('#efe5c6'); BN2 = C('#bcab80'); HORN = C('#6b5a48')
    SHIRT = C('#dcd7c8'); TIE = C('#16141e'); LAN = C('#f27a1a'); GLD = C('#e6b83c'); BRS = C('#c8963a'); TILL = C('#5b6472'); TILL2 = C('#8a93a2')
    G1 = C('#35ff7c'); G2 = C('#d6ffe6'); INK = C('#0b0a12'); PAPER = C('#f1ecdc'); BILL = C('#5fae6c'); VIS = C('#1f9a62')
    m.voxel = 0.03; m.noise = 0.1; m.fuse_share = 7500
    rnd = random.Random(11)

    m.bone('body', (0, 0.06, 1.45))
    m.bone('skirt', (0, 0.06, 1.42), 'body')
    m.bone('chest', (0, 0.04, 1.9), 'body')
    m.bone('head', (0, -0.08, 2.5), 'chest')
    Hc = V((0, -0.22, 2.84))
    m.bone('jaw', Hc + V((0, 0.06, -0.2)), 'head')

    # ---- robe: skirt, torso, mantle, hump (one fused skin)
    m.lathe([(0, 0), (0.56, 0), (0.62, 0.06), (0.58, 0.34), (0.48, 0.74), (0.4, 0.98), (0, 1.02)], VI, 'skirt', base=(0, 0.1, 0.54), fuse='a', n=18, scale=(1, 1.1, 1))
    m.ell((0, 0.06, 1.62), (0.42, 0.34, 0.3), VI, 'body')
    m.ell((0, 0.0, 2.04), (0.5, 0.36, 0.42), VI, 'chest')
    m.ell((0, 0.05, 2.3), (0.72, 0.36, 0.19), VI, 'chest')
    m.ell((0, 0.26, 2.2), (0.42, 0.28, 0.3), VI, 'chest')
    m.ell((0, -0.2, 2.02), (0.25, 0.2, 0.37), SHIRT, 'chest')                 # the shirt front shows in the opening
    hems = [('hemF', -90), ('hemFL', -30), ('hemBL', 30), ('hemB', 90), ('hemBR', 150), ('hemFR', 210)]
    for nm, a in hems:
        m.bone(nm, (0.56 * math.cos(rad(a)), 0.1 + 0.62 * math.sin(rad(a)), 0.74), 'skirt')

    def hem_bone(a):
        a = (a + 120) % 360
        return hems[int(a // 60) % 6][0]
    for i in range(13):
        a = -90 + i * 360 / 13 + rnd.uniform(-7, 7)
        ca, sa = math.cos(rad(a)), math.sin(rad(a))
        back = max(0.0, sa)
        r1 = 0.66 + 0.12 * rnd.random() + 0.2 * back
        z1 = (0.26, 0.38, 0.2, 0.32)[i % 4] + rnd.uniform(-0.02, 0.05) - 0.04 * back
        tw = rnd.uniform(-0.12, 0.12)
        m.cap((0.52 * ca, 0.1 + 0.57 * sa, 0.68), (r1 * ca - tw * sa, 0.1 + r1 * 1.1 * sa + tw * ca, z1), 0.16, 0.04, VI, hem_bone(a))
    for x, y1, z1, r in ((0.05, 1.3, 0.19, 0.14), (0.36, 1.12, 0.3, 0.11), (-0.34, 1.18, 0.25, 0.11)):          # long wisps trailing behind
        m.tube([(x * 0.8, 0.62, 0.72), (x, 0.84, 0.48), (x * 1.15, y1 - 0.2, z1 + 0.08), (x * 1.3, y1, z1 + 0.08)], [r, r * 0.8, r * 0.5, 0.03], VI, 'hemB')
    for i in range(9):                                                                                          # folds
        a = rad(-90 + 40 * i + 12)
        m.paint((0.56 * math.cos(a), 0.1 + 0.62 * math.sin(a), 0.95), (0.07, 0.07, 0.55), VID, 0.5)
    m.paint((0, 0.1, 0.2), (1.5, 1.8, 0.42), VID, 0.8)
    m.paint((0, 0.1, 2.46), (0.9, 0.5, 0.2), VI2, 0.55)
    m.paint((0, 0.5, 1.5), (0.6, 0.4, 0.9), VID, 0.45)
    # ---- arms: bell sleeves on bones, bare bone forearms
    ShL = V((0.6, 0.02, 2.3)); ElL = V((1.04, 0.06, 2.22)); WrL = V((1.2, -0.38, 2.5))
    ShR = V((-0.6, 0.02, 2.3)); ElR = V((-0.92, 0.0, 1.92)); WrR = V((-0.8, -0.5, 1.9))
    for nm, Sh, El, Wr in (('L', ShL, ElL, WrL), ('R', ShR, ElR, WrR)):
        ab = m.bone('arm' + nm, Sh, 'chest'); fb = m.bone('fore' + nm, El, ab)
        d2 = (Wr - El).normalized()
        m.cap(Sh, El, 0.2, 0.24, VI, ab)
        m.cap(El, El + d2 * 0.1, 0.24, 0.22, VI, fb)
        m.cap(El + V((0, 0.03, -0.05)), El + V((0.0, 0.12, -0.66)), 0.21, 0.05, VI, ab)        # the hanging point of the sleeve
        m.paint(El + V((0, 0.12, -0.66)), 0.3, VID, 0.7)
        m.lathe([(0.17, 0.0), (0.3, 0.2), (0.31, 0.24), (0.27, 0.24), (0.2, 0.1), (0.1, 0.06)], VI2, fb, base=El + d2 * 0.08, axis=d2, n=12, thr=50)     # bell cuff
        m.lathe([(0, 0.1), (0.25, 0.17)], INK, fb, base=El + d2 * 0.08, axis=d2, n=12)
        side = d2.cross(Vector((0, 0, 1))).normalized()
        for k in (1, -1):
            m.cone(El + d2 * 0.2 + side * k * 0.04, Wr + side * k * 0.03, 0.04, 0.032, BN, fb, n=6)
        m.ball(Wr, 0.065, BN2, fb, sub=1)
    # ---- shirt, tie, lapels, collar
    for sx in (1, -1):
        m.fin([(sx * 0.03, -0.36, 2.42), (sx * 0.3, -0.3, 2.4), (sx * 0.34, -0.37, 2.0), (sx * 0.2, -0.42, 1.66), (sx * 0.1, -0.42, 1.9)], 0.04, VI2, 'chest')
        m.fin([(sx * 0.02, -0.41, 2.44), (sx * 0.2, -0.36, 2.47), (sx * 0.13, -0.44, 2.3)], 0.03, SHIRT, 'chest')        # collar points
    m.bone('tie', (0, -0.42, 2.36), 'chest')
    m.box((0, -0.43, 2.36), (0.1, 0.06, 0.09), TIE, 'tie', bevel=0.02, taper=(0.7, 1))
    m.fin([(-0.04, -0.44, 2.33), (0.04, -0.44, 2.33), (0.085, -0.47, 1.86), (0.0, -0.47, 1.74), (-0.085, -0.47, 1.86)], 0.03, TIE, 'tie')
    m.box((0.0, -0.488, 2.05), (0.15, 0.02, 0.035), GLD, 'tie', mat='satin')                        # tie clip
    # tall ragged collar behind the skull
    for i, a in enumerate((18, 48, 78, 102, 132, 162)):
        ca, sa = math.cos(rad(a)), math.sin(rad(a))
        hgt = (0.46, 0.68, 0.8, 0.84, 0.66, 0.48)[i]
        b0 = V((0.4 * ca, 0.08 + 0.3 * sa, 2.34)); o = V((ca, sa * 0.8, 0)); t = V((-sa, ca, 0))
        m.fin([b0 - t * 0.14, b0 + t * 0.14, b0 + o * 0.17 + t * 0.1 + V((0, 0, hgt * 0.7)), b0 + o * 0.26 + V((0, 0, hgt)), b0 + o * 0.17 - t * 0.1 + V((0, 0, hgt * 0.62))],
              0.045, VI if i % 2 else dark(VI, 0.8), 'chest')
    # neck
    for k in range(4):
        m.box((0, -0.04 - 0.045 * k, 2.4 + 0.07 * k), (0.13, 0.12, 0.06), BN2 if k % 2 else BN, 'head' if k > 1 else 'chest', rot=(-25, 0, 0), bevel=0.02)
    # ---- skull
    m.ball(Hc + V((0, 0.05, 0.04)), (0.335, 0.375, 0.305), BN, 'head', sub=3)
    m.box(Hc + V((0, -0.2, -0.17)), (0.37, 0.3, 0.2), BN, 'head', bevel=0.06)                        # muzzle
    m.box(Hc + V((0, -0.27, 0.085)), (0.6, 0.16, 0.1), BN, 'head', rot=(14, 0, 0), bevel=0.04)      # brow ridge
    for sx in (1, -1):
        c = Hc + V((sx * 0.135, -0.3, -0.03))
        m.ball(c, (0.105, 0.07, 0.105), INK, 'head', sub=2, rot=(0, sx * 10, sx * 8))
        m.ball(c + V((0, -0.03, -0.01)), 0.068, G1, 'head', mat='glow', sub=2)
        m.ball(c + V((0, -0.08, -0.005)), 0.034, G2, 'head', mat='glow', sub=1)
        m.box(c + V((sx * 0.02, -0.055, 0.105)), (0.25, 0.1, 0.07), BN, 'head', rot=(10, sx * 24, 0), bevel=0.025)      # angry brow
        blade(m, [c + V((sx * 0.07, -0.05, 0.03)), c + V((sx * 0.16, -0.04, 0.16)), c + V((sx * 0.2, 0.0, 0.34))], [0.03, 0.04, 0.0], 0.03, G1, 'head', side=(0, 1, 0), mat='glow')
        m.box(Hc + V((sx * 0.235, -0.2, -0.14)), (0.13, 0.22, 0.1), BN2, 'head', rot=(0, 0, sx * -14), bevel=0.035)    # cheekbone
        m.box(Hc + V((sx * 0.3, -0.02, -0.06)), (0.08, 0.2, 0.2), BN2, 'head', bevel=0.03)                             # temple
    m.box(Hc + V((0, -0.352, -0.13)), (0.075, 0.03, 0.075), INK, 'head', rot=(0, 45, 0))
    m.box(Hc + V((0, -0.2, -0.3)), (0.3, 0.26, 0.1), INK, 'head')                                                       # mouth dark
    m.teeth(Hc + V((-0.165, -0.335, -0.265)), Hc + V((0.165, -0.335, -0.265)), 8, 0.07, 0.027, (0, 0, -1), bone='head', arc=0.03)
    for sx in (1, -1):
        m.cone(Hc + V((sx * 0.15, -0.33, -0.25)), Hc + V((sx * 0.155, -0.345, -0.39)), 0.034, 0.0, TOOTH, 'head', n=5, mat='gloss')   # fangs
    # jaw
    m.box(Hc + V((0, -0.24, -0.43)), (0.34, 0.2, 0.11), BN, 'jaw', bevel=0.04)
    m.box(Hc + V((0, -0.31, -0.47)), (0.18, 0.1, 0.1), BN, 'jaw', bevel=0.035)
    for sx in (1, -1):
        m.box(Hc + V((sx * 0.2, -0.08, -0.37)), (0.07, 0.32, 0.1), BN, 'jaw', rot=(-22, 0, 0), bevel=0.025)
        m.box(Hc + V((sx * 0.21, 0.05, -0.25)), (0.07, 0.11, 0.2), BN2, 'jaw', bevel=0.025)
    m.teeth(Hc + V((-0.14, -0.325, -0.385)), Hc + V((0.14, -0.325, -0.385)), 6, 0.06, 0.026, (0, 0, 1), bone='jaw', arc=0.02)
    # horns: the left one whole, the right one snapped
    for sx in (1, -1):
        b0 = Hc + V((sx * 0.27, 0.06, 0.13))
        pts = [b0, b0 + V((sx * 0.28, 0.09, 0.03)), b0 + V((sx * 0.55, 0.12, 0.17)), b0 + V((sx * 0.68, 0.04, 0.39)), b0 + V((sx * 0.62, -0.1, 0.6))]
        rr = [0.13, 0.12, 0.095, 0.06, 0.012]
        if sx < 0:
            pts = pts[:3]; rr = [0.13, 0.12, 0.09]
        m.tube(pts, rr, HORN, 'head', fuse=None, n=8, sub=3)
        S = crpath(pts, 4)
        for k in range(1, len(S) - 1, 2):
            tn = (S[k + 1] - S[k - 1]).normalized()
            f = k / (len(S) - 1)
            r = 0.13 * (1 - f) + (0.09 if sx < 0 else 0.012) * f
            m.torus(S[k], r * 1.02, 0.02, light(HORN, 0.25), 'head', rot=_align(tn), n=10, m=4)
        m.torus(b0 + V((sx * 0.03, 0.01, 0.0)), 0.135, 0.035, BN2, 'head', rot=_align(pts[1] - pts[0]), n=10, m=5)
        if sx < 0:
            e = pts[-1]; d = (pts[-1] - pts[-2]).normalized()
            for k in range(4):
                o = d.orthogonal().normalized() * 0.045
                o = Matrix.Rotation(k * 1.6, 3, d) @ o
                m.cone(e + o - d * 0.02, e + o * 1.2 + d * (0.07 + 0.03 * (k % 2)), 0.04, 0.0, light(HORN, 0.2), 'head', n=4)
    tag(m, Hc + V((0.92, 0.14, 0.2)), _rotm((0, 12, -20)), 0.15, 0.22, C('#f6d21e'), 'head', bcol=RED)
    m.cone(Hc + V((0.9, 0.16, 0.43)), Hc + V((0.92, 0.14, 0.3)), 0.008, 0.008, INK, 'head', n=3)
    # the visor: a brass band and a green brim flipped up like a crest
    vf = Fr(Hc + V((0, 0.05, 0.2)), (-10, 7, 0))
    m.lathe([(0.98, 0), (1.03, 0.012), (1.03, 0.085), (0.98, 0.1)], GLD, 'head', base=vf.p(0, 0, -0.04), axis=vf.d(0, 0, 1), n=18, mat='satin', scale=(0.305, 0.345, 1), thr=40)
    inner, outer = [], []
    for k in range(9):
        a = rad(-68 + 17 * k)
        e = 1 - abs(k - 4) / 4.6
        o = V((math.sin(a), -math.cos(a), 0))
        p = V((0.315 * math.sin(a), -0.355 * math.cos(a), 0.02))
        bend = 0.1 * max(0, k - 5)
        q = p + o * (0.05 + 0.14 * e) + V((0, 0, 0.1 + 0.26 * e ** 0.7 - bend))
        inner.append(vf.p(*p)); outer.append(vf.p(*q))
    sheet(m, [inner, outer], 0.028, VIS, 'head', mat='gloss')
    for k in range(1, 8):
        m.cone(outer[k] - V((0, 0, 0.02)), outer[k] + (outer[k] - inner[k]).normalized() * (0.07 + 0.05 * (k % 2)), 0.026, 0.0, GLD, 'head', n=4, mat='satin')
    m.tube(outer, 0.02, GLD, 'head', fuse=None, n=4, sub=1, mat='satin')
    m.ball(vf.p(0, -0.365, 0.02), 0.05, G1, 'head', mat='glow', sub=1)
    # ---- pauldrons: two till drawers, coins and notes still in them
    padF = {}
    for sx in (1, -1):
        pb = m.bone('pad' + ('L' if sx > 0 else 'R'), (sx * 0.5, 0.06, 2.42), 'chest')
        f = Fr((sx * 0.7, 0.07, 2.64), (24, sx * 26, sx * -8)); padF[sx] = f
        W, D, Hh = 0.6, 0.5, 0.17
        m.box(f.p(0, 0, 0), (W, D, Hh), TILL, pb, rot=f.r(), bevel=0.025, mat='satin')
        m.box(f.p(0, 0, Hh / 2 - 0.004), (W - 0.07, D - 0.07, 0.02), dark(TILL, 0.35), pb, rot=f.r())
        m.box(f.p(0, -D / 2 - 0.02, 0), (W + 0.06, 0.05, Hh + 0.05), TILL2, pb, rot=f.r(), bevel=0.02, mat='satin')
        m.box(f.p(0, -D / 2 - 0.05, 0.0), (0.2, 0.03, 0.045), GLD, pb, rot=f.r(), bevel=0.012, mat='satin')
        m.box(f.p(0, 0.02, Hh / 2 + 0.012), (W - 0.06, 0.025, 0.05), TILL2, pb, rot=f.r())
        for k in range(1, 4):
            m.box(f.p(-W / 2 + k * W / 4, 0.0, Hh / 2 + 0.01), (0.022, D - 0.07, 0.045), TILL2, pb, rot=f.r())
        for k in range(4):
            x = -W / 2 + (k + 0.5) * W / 4
            n = 2 + (k * 3 + (1 if sx > 0 else 0)) % 4
            for j in range(n):
                m.cyl(f.p(x + 0.012 * ((j * 5) % 3 - 1), -0.12 + 0.01 * (j % 2), Hh / 2 + 0.008 + 0.022 * j), f.p(x + 0.012 * ((j * 5) % 3 - 1), -0.12 + 0.01 * (j % 2), Hh / 2 + 0.026 + 0.022 * j),
                      0.05, GLD if (k + j) % 3 else light(TILL2, 0.4), pb, n=8, mat='satin')
            m.box(f.p(x, 0.14, Hh / 2 + 0.02), (0.11, 0.2, 0.03), BILL if k % 2 == 0 else light(BILL, 0.35), pb, rot=f.r((0, 0, 6 * (k - 1.5))), bevel=0.006)
        for k in range(3):       # bone studs along the outer rim
            m.cone(f.p(sx * (W / 2 - 0.02), -0.16 + 0.16 * k, 0.0), f.p(sx * (W / 2 + 0.2), -0.18 + 0.18 * k, 0.07), 0.055, 0.0, BN, pb, n=5)
    # receipt roll on the left drawer, paying out down the back
    m.bone('rcpt', (0.78, 0.4, 2.7), 'padL'); m.bone('rcpt2', (0.8, 0.66, 1.8), 'rcpt')
    m.cyl((0.56, 0.36, 2.76), (0.92, 0.34, 2.6), 0.1, PAPER, 'padL', n=10)
    ribbon(m, [(0.76, 0.44, 2.7), (0.86, 0.56, 2.5), (0.84, 0.62, 2.05), (0.74, 0.7, 1.6), (0.8, 0.8, 1.15), (0.7, 0.9, 0.8), (0.82, 1.0, 0.55)], 0.15, 0.014,
           [PAPER, PAPER, PAPER, PAPER, C('#aaa69c')], lambda u, p: 'rcpt' if u < 0.45 else 'rcpt2', up=(0.5, 0.85, 0.1), sub=4, stripe=1)
    # ---- lanyard and the badge
    m.bone('badge', (0.15, -0.45, 2.02), 'chest')
    for sx in (1, -1):
        m.tube([(sx * 0.2, -0.05, 2.5), (sx * 0.2, -0.3, 2.42), (0.15 + sx * 0.06, -0.42, 2.2), (0.15, -0.455, 2.02)], 0.022, LAN, 'chest', fuse=None, n=4, sub=3)
    bf = Fr((0.16, -0.5, 1.8), (-14, 0, -7))
    m.box((0.15, -0.465, 2.01), (0.07, 0.035, 0.07), TILL2, 'badge', bevel=0.012, mat='satin')
    m.box(bf.p(0, 0, 0), (0.31, 0.03, 0.4), PAPER, 'badge', rot=bf.r(), bevel=0.02, mat='satin')
    m.box(bf.p(0, -0.017, 0.15), (0.29, 0.012, 0.085), LAN, 'badge', rot=bf.r())
    m.box(bf.p(-0.065, -0.017, 0.015), (0.13, 0.012, 0.15), C('#3f4a66'), 'badge', rot=bf.r())
    m.ball(bf.p(-0.065, -0.022, 0.03), (0.04, 0.012, 0.045), BN, 'badge', sub=1, rot=bf.r())
    for k in range(3):
        m.box(bf.p(0.075, -0.017, 0.07 - 0.045 * k), (0.11 - 0.02 * (k % 2), 0.012, 0.02), C('#55565c'), 'badge', rot=bf.r())
    for k in range(9):
        m.box(bf.p(-0.12 + 0.03 * k, -0.017, -0.13), (0.008 + 0.01 * ((k * 5) % 3 == 0), 0.012, 0.085), INK, 'badge', rot=bf.r())
    # ---- belt, buckle, the ring of keys on the left hip
    band(m, (0, 0.06, 1.5), (0, 0, 1), 0.44, 0.38, 0.09, C('#241a2c'), 'body', n=16)
    m.box((0, -0.33, 1.5), (0.17, 0.05, 0.14), GLD, 'body', bevel=0.02, mat='satin')
    m.bone('tab', (0, -0.36, 1.46), 'skirt')
    TY = lambda z: -0.36 - 0.25 * (1.46 - z)
    sheet(m, [[(-0.19, TY(1.47), 1.47), (0.19, TY(1.47), 1.47)], [(-0.21, TY(1.1), 1.1), (0.21, TY(1.1), 1.1)], [(-0.22, TY(0.72), 0.72), (0.22, TY(0.72), 0.72)]], 0.03, VI2, 'tab')
    m.fin([(-0.22, TY(0.72), 0.73), (0.22, TY(0.72), 0.73), (0.2, TY(0.55), 0.55), (0.1, TY(0.62), 0.62), (0.02, TY(0.4), 0.4), (-0.08, TY(0.6), 0.6), (-0.19, TY(0.5), 0.5)], 0.03, VI2, 'tab')
    for sx in (1, -1):
        m.box((sx * 0.2, TY(1.1) - 0.012, 1.1), (0.035, 0.03, 0.76), GLD, 'tab', rot=(-14, 0, sx * -1.5), mat='satin')
    tf = Fr((0, TY(1.08) - 0.022, 1.08), (-14, 0, 0))
    m.box(tf.p(0, 0, 0), (0.27, 0.014, 0.3), PAPER, 'tab', rot=tf.r(), bevel=0.006)               # a price sticker for a crest
    for k in range(10):
        m.box(tf.p(-0.105 + 0.0235 * k, -0.009, 0.03), (0.007 + 0.009 * ((k * 5) % 3 == 0), 0.008, 0.16), INK, 'tab', rot=tf.r())
    m.box(tf.p(0, -0.009, -0.1), (0.22, 0.008, 0.05), RED, 'tab', rot=tf.r())
    kb = m.bone('keys', (0.4, -0.2, 1.47), 'body')
    m.torus((0.42, -0.24, 1.36), 0.11, 0.018, TILL2, kb, rot=(90, 0, 35), mat='satin', n=12, m=4)
    for k in range(5):
        a = rad(-50 + 25 * k)
        o = V((0.43 + 0.05 * math.sin(a) * 2, -0.27 - 0.02 * k, 1.27))
        d = V((math.sin(a) * 0.6, -0.15, -1)).normalized()
        R = basis(d, (1, 0.6, 0))
        kc = GLD if k % 2 == 0 else TILL2
        m.torus(o, 0.045, 0.016, kc, kb, rot=R @ Matrix.Rotation(rad(90), 3, 'X'), mat='satin', n=8, m=4)
        m.box(o + d * 0.17, (0.026, 0.02, 0.26), kc, kb, rot=R, mat='satin')
        m.box(o + d * 0.26 + R @ Vector((0.035, 0, 0)), (0.05, 0.018, 0.07), kc, kb, rot=R, mat='satin')
    # ---- left hand: the PA microphone, held up like a wand
    d2 = (WrL - ElL).normalized()
    hf = hfL = Fr(WrL, basis(d2, (0.15, 0.1, -1)))            # local x = the mic axis pointing down, palm toward the body
    bony_hand(m, hf, 'foreL', s=1.55, curl=1.0, col=BN, L=(0.1, 0.11, 0.09), spread=0.2)
    mo = hf.p(0, -0.115, 0.3); up = -hf.d(1, 0, 0)
    m.cyl(mo - up * 0.26, mo + up * 0.3, 0.07, C('#2a2c34'), 'foreL', n=8, mat='satin', bevel=0.012)
    m.cyl(mo + up * 0.28, mo + up * 0.36, 0.09, GLD, 'foreL', n=10, mat='satin', bevel=0.012)
    m.cone(mo + up * 0.34, mo + up * 0.43, 0.08, 0.115, C('#2a2c34'), 'foreL', n=10, mat='satin')
    mh = mo + up * 0.53
    m.bone('fireL', mh, 'foreL')
    m.ball(mh, 0.125, G1, 'fireL', mat='glow', sub=2)
    for k in range(3):
        m.torus(mh, 0.135, 0.017, TILL2, 'fireL', rot=_align(up) @ _rotm((90, 0, 60 * k)), mat='satin', n=12, m=4)
    m.torus(mh, 0.137, 0.02, TILL2, 'fireL', rot=_align(up), mat='satin', n=12, m=4)
    flames(m, mh + up * 0.04, 0.1, 7, 0.5, 'fireL', G1, G2, seed=3, up=up, w=0.075)
    m.box(mo + up * 0.2 + hf.d(0, 0, 1) * 0.07, (0.09, 0.03, 0.05), RED, 'foreL', rot=hf.r(), bevel=0.01)      # talk switch
    cb0 = mo - up * 0.27
    m.bone('cable1', cb0, 'foreL'); m.bone('cable2', cb0 + V((0.06, 0.1, -0.6)), 'cable1')
    m.cone(cb0 + up * 0.02, cb0 - up * 0.07, 0.04, 0.025, INK, 'foreL', n=6)
    cs = coil(m, [cb0 - up * 0.05, cb0 + V((0.03, 0.05, -0.3)), cb0 + V((0.08, 0.12, -0.62)), cb0 + V((0.04, 0.2, -0.95)), cb0 + V((-0.06, 0.24, -1.2))], 0.05, 0.016, 0.062,
              C('#22222a'), ['cable1', 'cable2'])
    pe = cs[-1]
    m.cyl(pe, pe + V((-0.03, 0.02, -0.12)), 0.035, TILL2, 'cable2', n=6, mat='satin')
    m.cone(pe + V((-0.03, 0.02, -0.12)), pe + V((-0.05, 0.03, -0.24)), 0.016, 0.01, GLD, 'cable2', n=5, mat='satin')
    # ---- right hand: the punch clock on its chain
    d2 = (WrR - ElR).normalized()
    hf = hfR = Fr(WrR, basis(d2, (0.2, 0, 1)))
    bony_hand(m, hf, 'foreR', s=1.5, curl=0.95, col=BN, L=(0.1, 0.11, 0.09), spread=0.2)
    ck0 = hf.p(0, -0.11, 0.28)
    m.bone('clock', ck0, 'foreR')
    m.chain([ck0, ck0 + V((0, 0, -0.26))], link=0.055, r=0.02, col=TILL2, bone='clock')
    cf = Fr(ck0 + V((0, 0, -0.58)), (-12, 0, 16))
    CW, CD, CH = 0.46, 0.3, 0.56
    m.box(cf.p(0, 0, 0), (CW, CD, CH), BRS, 'clock', rot=cf.r(), bevel=0.04, mat='satin')
    m.box(cf.p(0, 0, CH / 2 + 0.01), (CW * 0.8, CD * 0.8, 0.06), dark(BRS, 0.6), 'clock', rot=cf.r(), bevel=0.02, mat='satin')
    m.torus(cf.p(0, 0, CH / 2 + 0.06), 0.05, 0.018, TILL2, 'clock', rot=cf.r((90, 0, 0)), mat='satin', n=8, m=4)
    m.cyl(cf.p(0, -CD / 2 - 0.005, 0.09), cf.p(0, -CD / 2 - 0.03, 0.09), 0.17, dark(BRS, 0.5), 'clock', n=14, mat='satin')
    m.cyl(cf.p(0, -CD / 2 - 0.03, 0.09), cf.p(0, -CD / 2 - 0.04, 0.09), 0.145, G1, 'clock', n=14, mat='glow')
    m.box(cf.p(0.0, -CD / 2 - 0.046, 0.14), (0.022, 0.012, 0.12), INK, 'clock', rot=cf.r())
    m.box(cf.p(0.04, -CD / 2 - 0.046, 0.075), (0.022, 0.012, 0.1), INK, 'clock', rot=cf.r((0, 62, 0)))
    for k in range(12):
        a = math.tau * k / 12
        m.box(cf.p(0.12 * math.sin(a), -CD / 2 - 0.046, 0.09 + 0.12 * math.cos(a)), (0.016, 0.01, 0.03 if k % 3 else 0.045), INK, 'clock', rot=cf.r((0, math.degrees(a), 0)))
    m.box(cf.p(0, -CD / 2 - 0.012, -0.17), (0.3, 0.03, 0.05), INK, 'clock', rot=cf.r())                 # the card slot, lit from inside
    m.box(cf.p(0, -CD / 2 - 0.02, -0.17), (0.26, 0.03, 0.022), G1, 'clock', rot=cf.r(), mat='glow')
    m.box(cf.p(0.07, -0.02, CH / 2 + 0.13), (0.2, 0.02, 0.26), C('#e8cf96'), 'clock', rot=cf.r((0, 8, 0)), bevel=0.008)        # time card
    m.box(cf.p(0.07, -0.032, CH / 2 + 0.19), (0.15, 0.01, 0.03), RED, 'clock', rot=cf.r((0, 8, 0)))
    m.bone('fireR', cf.p(0, 0, -CH / 2), 'clock')
    flames(m, cf.p(0, 0, -CH / 2 + 0.1), 0.25, 8, 0.5, 'fireR', G1, G2, seed=8, w=0.07)

    # ---- animation
    animate(m, 'hover', body='body', head='head', attack='cast', death='poof', hover=0.12)
    sw = lambda t, a, ph=0.0: a * sn(t, ph)

    def cloth(t, a=1.0, f=1, back=0.0):
        p = {}
        for i, (nm, ang) in enumerate(hems):
            ca, sa = math.cos(rad(ang)), math.sin(rad(ang))
            w = a * 7 * sn(t * f, i * 0.17)
            p[nm] = P(rot=(w * sa + back, -w * ca, a * 3 * sn(t * f, i * 0.3)))
        p['rcpt'] = P(rot=(sw(t * f, 5 * a, 0.2) + back * 0.6, sw(t * f, 4 * a), 0)); p['rcpt2'] = P(rot=(sw(t * f, 9 * a, 0.05) + back * 0.6, sw(t * f, 7 * a, -0.15), 0))
        p['cable1'] = P(rot=(sw(t * f, 6 * a, 0.3) + back * 0.7, sw(t * f, 5 * a, 0.1), 0)); p['cable2'] = P(rot=(sw(t * f, 10 * a, 0.12) + back * 0.6, sw(t * f, 8 * a, -0.1), 0))
        p['clock'] = P(rot=(sw(t * f, 5 * a, 0.4) + back * 0.5, sw(t * f, 4 * a, 0.15), sw(t * f, 6 * a, 0.2)))
        p['badge'] = P(rot=(sw(t * f, 5 * a, 0.35) + back * 0.4, sw(t * f, 6 * a, 0.1), 0)); p['tie'] = P(rot=(sw(t * f, 3 * a, 0.5) + back * 0.3, sw(t * f, 3 * a), 0))
        p['keys'] = P(rot=(sw(t * f * 2, 6 * a, 0.2) + back * 0.5, sw(t * f, 8 * a), 0))
        p['tab'] = P(rot=(sw(t * f, 4 * a, 0.45) + back * 0.5, sw(t * f, 2 * a, 0.2), 0))
        p['fireL'] = P(s=(1 + 0.08 * sn(t * 3 * f), 1 + 0.08 * sn(t * 3 * f, 0.3), 1 + 0.16 * sn(t * 4 * f, 0.1)), rot=(0, 0, 25 * sn(t * f)))
        p['fireR'] = P(s=(1 + 0.08 * sn(t * 3 * f, 0.5), 1 + 0.08 * sn(t * 3 * f, 0.1), 1 + 0.18 * sn(t * 4 * f, 0.6)), rot=(0, 0, -20 * sn(t * f)))
        return p
    m.layer('idle', lambda t: merge(cloth(t), {
        'jaw': P(rot=(5 + 5 * sn(t * 2), 0, 0)), 'chest': P(rot=(sw(t, 2), 0, sw(t, 1.5, 0.25))), 'padL': P(rot=(0, sw(t, 2.5, 0.1), 0)), 'padR': P(rot=(0, -sw(t, 2.5, 0.1), 0)),
        'armL': P(rot=(sw(t, 3, 0.2), sw(t, 3), 0)), 'foreL': P(rot=(sw(t, 5, 0.35), 0, sw(t, 4, 0.1))), 'armR': P(rot=(sw(t, 3, 0.6), 0, 0)), 'foreR': P(rot=(sw(t, 4, 0.75), 0, 0)),
        'skirt': P(rot=(sw(t, 1.5, 0.4), 0, 0), s=(1 + 0.02 * sn(t, 0.3), 1 + 0.02 * sn(t, 0.3), 1))}))
    m.layer('move', lambda t: merge(cloth(t, 1.5, 1, back=14), {
        'jaw': P(rot=(8, 0, 0)), 'chest': P(rot=(2 + sw(t, 2), 0, sw(t, 2.5, 0.25))), 'head': P(rot=(-10, 0, 0)), 'skirt': P(rot=(10, 0, sw(t, 2))),
        'armL': P(rot=(-6 + sw(t, 4), 0, 0)), 'foreL': P(rot=(sw(t, 5, 0.3), 0, 0)), 'armR': P(rot=(-10 + sw(t, 4, 0.5), 0, 0)), 'foreR': P(rot=(-10, 0, 0))}))

    def attack(t):                                     # winds the mic back over the shoulder, then thrusts it out with a shriek
        w = bump(t, 0.0, 0.3, 0.46); k = bump(t, 0.34, 0.53, 1.0); fl = bump(t, 0.3, 0.55, 0.95)
        p = cloth(t, 2.2, 2, back=6 * k - 6 * w)
        return merge(p, {
            'body': P(loc=(0, 0.2 * w - 0.55 * k, 0.26 * w + 0.04 * k), rot=(-12 * w + 8 * k, 0, 10 * w - 4 * k)),
            'chest': P(rot=(-12 * w + 10 * k, 0, 16 * w - 8 * k)), 'head': P(rot=(-16 * w - 26 * k, 0, -10 * w + 10 * k)),
            'jaw': P(rot=(10 * w + 38 * k, 0, 0)),
            'armL': P(rot=(-38 * w + 58 * k, 14 * w - 10 * k, 20 * w - 26 * k)), 'foreL': P(rot=(-30 * w + 26 * k, 0, 0)),
            'armR': P(rot=(18 * w - 30 * k, -10 * k, 0)), 'foreR': P(rot=(10 * w - 20 * k, 0, 0)),
            'fireL': P(s=1 + 0.2 * w + 0.5 * fl), 'fireR': P(s=1 + 0.4 * fl),
            'padL': P(rot=(0, 8 * k, 0)), 'padR': P(rot=(0, -8 * k, 0)), 'skirt': P(rot=(8 * w - 16 * k, 0, 0))})
    m.clip('attack', 0.62, attack, False)
    m.layer('hit', lambda t: merge(cloth(t, 2.0, 2, back=-12 * bump(t, 0, 0.3, 1)), {
        'jaw': P(rot=(28 * bump(t, 0, 0.3, 1), 0, 0)), 'chest': P(rot=(-10 * bump(t, 0, 0.25, 1), 0, 8 * bump(t, 0, 0.25, 1))),
        'armL': P(rot=(-18 * bump(t, 0, 0.3, 1), 12 * bump(t, 0, 0.3, 1), 0)), 'armR': P(rot=(-22 * bump(t, 0, 0.3, 1), -14 * bump(t, 0, 0.3, 1), 0)),
        'fireL': P(s=1 - 0.4 * bump(t, 0, 0.3, 1)), 'fireR': P(s=1 - 0.4 * bump(t, 0, 0.3, 1))}))

    # death: a last shriek, the fires gutter out, the robe empties onto the floor and the skull rolls off the heap
    fall = settle(m, {
        'body': dict(pos=(0, 0.15, 0.5), rot=(0, 0, 0), t=(0.34, 0.62)),
        'chest': dict(pos=(0, -0.05, 0.52), rot=(72, 0, 8), t=(0.34, 0.66)),
        'head': dict(ref=(Hc, (0.4, -1.3, 0.56)), rot=(-22, 8, 28), t=(0.36, 0.78), hop=0.12),
        'armL': dict(rot=(76, 24, 8), t=(0.36, 0.7)), 'armR': dict(rot=(76, -24, 8), t=(0.36, 0.7)),
        'foreL': dict(ref=(WrL, (1.2, -0.7, 0.22)), rot=basis((-0.8, -0.6, -0.36), (-0.6, 0.8, 0)) @ hfL.R.inverted(), t=(0.4, 0.76), hop=0.05),
        'cable1': dict(rot=(86, 0, 50), t=(0.4, 0.8)), 'cable2': dict(rot=(88, 0, 80), t=(0.4, 0.82)),
        'foreR': dict(ref=(WrR, (-0.8, -0.62, 0.22)), rot=basis((0.6, -0.8, -0.36), (-0.8, -0.6, 0)) @ hfR.R.inverted(), t=(0.4, 0.74)),
        'clock': dict(ref=(cf.p(0, 0, 0), (-1.25, -1.1, 0.18)), rot=_rotm((0, 0, 25)) @ _rotm((-90, 0, 0)) @ cf.R.inverted(), t=(0.36, 0.7), hop=0.08),
        'padL': dict(ref=((0.7, 0.07, 2.64), (1.2, 0.25, 0.17)), rot=_rotm((0, 0, 35)) @ padF[1].R.inverted(), t=(0.38, 0.72), hop=0.06),
        'padR': dict(ref=((-0.7, 0.07, 2.64), (-1.05, 0.5, 0.17)), rot=_rotm((0, 0, -25)) @ padF[-1].R.inverted(), t=(0.38, 0.74), hop=0.06),
        'rcpt': dict(rot=(75, 0, -45), t=(0.3, 0.58)), 'rcpt2': dict(rot=(76, 0, -60), t=(0.3, 0.6)),
        'badge': dict(ref=(bf.p(0, 0, 0), (-0.25, -0.95, 0.05)), rot=_rotm((0, 0, -20)) @ _rotm((-90, 0, 0)) @ bf.R.inverted(), t=(0.38, 0.74), hop=0.04),
    })

    def death(t):
        sh = bump(t, 0.0, 0.16, 0.36); a = seg(t, 0.34, 0.66); out = seg(t, 0.25, 0.6)
        p = merge(fall(t), cloth(t, 2.5 * (1 - a), 3))
        fs = max(0.001, (1 + 0.9 * sh) * (1 - out))
        p['fireL'] = P(s=fs); p['fireR'] = P(s=fs)
        return merge(p, {
            'body': P(loc=(0, 0, 0.22 * sh), rot=(-10 * sh, 0, 0)), 'chest': P(rot=(-14 * sh, 0, 0)), 'head': P(rot=(-26 * sh, 0, 0)),
            'jaw': P(rot=(44 * sh + 26 * a, 0, 0)), 'armL': P(rot=(-20 * sh, 20 * sh, 0)), 'armR': P(rot=(-30 * sh, -24 * sh, 0)),
            'skirt': P(s=(1 + 0.3 * a, 1 + 0.3 * a, 1 - 0.8 * a)),
            **{nm: P(rot=(55 * a * math.sin(rad(ang)), -55 * a * math.cos(rad(ang)), 0)) for nm, ang in hems},
            })
    m.clip('death', 1.9, death, False)


# ------------------------------------------------------------------ boss_lost_and_found
# Madam Claimtag: a tall ghost of a clerk rising behind her floating claim desk. Pale mask of a face, glowing
# pince-nez, a towering bun with pencils through it, a cloak made of dozens of lost scarves, claim tags on strings
# everywhere. The desk is part of her: bell, ledger, CLAIMS sign, banker's lamp and a drawer spilling lost gloves.

SCARVES = [('#c9a03c', '#ece0c0'), ('#a8483c', '#e6ccaa'), ('#c47a8a', '#f2dfd8'), ('#3c4a78', '#b4bed8'), ('#3f7a52', '#dcd4a8'), ('#8a6aa8', '#dccce4'),
           ('#d0743a', '#40394a'), ('#6a9ac0', '#f0eee4'), ('#7a2e42', '#d6a848'), ('#8a8a92', '#c84a3c'), ('#2f6f78', '#e6c060'), ('#b85a7a', '#5a3a6a')]


def claim_tag(m, p, bone, L=0.16, s=1.0, d=(0, 0, -1), n=(0, -1, 0), col=None, yaw=0.0):
    """Manila claim tag on a string hanging from p (the tag faces n)."""
    col = col or C('#e3c688')
    p, d = V(p), V(d).normalized()
    q = p + d * L
    m.cone(p, q, 0.007, 0.007, C('#4a3a30'), bone, n=3)
    R = Matrix.Rotation(rad(yaw), 3, d) @ basis(V(n), V(n).cross(-d)) @ Matrix.Rotation(rad(90), 3, 'X')     # the clipped end points back up the string
    c = q + d * 0.12 * s
    tag(m, c, R, 0.14 * s, 0.24 * s, col, bone, bcol=None, th=0.014)
    m.box(c - d * 0.075 * s - (R @ Vector((0, 1, 0))) * 0.002, (0.04 * s, 0.02, 0.04 * s), C('#a8483c'), bone, rot=R)
    for k in range(2):
        m.box(c + d * (0.02 + 0.045 * k) * s, (0.09 * s, 0.018, 0.012 * s), C('#6a5a48'), bone, rot=R)


@model('boss_lost_and_found', tris=22000, size=3.9)
def boss_lost_and_found(m):
    TEAL = C('#7db8ac'); TEALL = C('#bfe8da'); DRS = C('#2c5a62'); DRS2 = C('#1b3a42'); PALE = C('#f0f3e6'); HAIR = C('#3a3350')
    WD = C('#8e5b2e'); WD2 = C('#5c3819'); WDL = C('#bd8644'); BRS = C('#d6a63e'); CREAM = C('#ece2c8'); LENS = C('#ffe49a'); MAN = C('#e3c688')
    INK = C('#16141c'); WISP = C('#74ffd2'); BAIZE = C('#2f5a48')
    m.voxel = 0.026; m.noise = 0.08; m.fuse_share = 5200
    rnd = random.Random(5)

    # ---- skeleton
    m.bone('body', (0, 0.55, 1.5))
    m.bone('torso', (0, 0.55, 1.5), 'body')
    m.bone('chest', (0, 0.45, 2.1), 'body')
    m.bone('bust', (0, 0.4, 2.3), 'chest')
    Hc = V((0, 0.06, 3.0))
    m.bone('head', (0, 0.26, 2.8), 'bust')
    m.bone('desk', (0, -0.45, 0.95))

    # ---- her body: a long thin ghost in a high-necked dress, tapering to a wisp behind the desk
    m.tube([(0.34, 0.86, 0.4), (0.16, 0.84, 0.72), (0.02, 0.7, 1.2), (0, 0.56, 1.72), (0, 0.44, 2.2), (0, 0.34, 2.6)], [0.035, 0.11, 0.2, 0.2, 0.235, 0.2], DRS,
           bones=['torso', 'torso', 'torso', 'bust', 'bust'])
    m.ell((0, 0.36, 2.44), (0.33, 0.22, 0.27), DRS, 'bust')
    m.ell((0, 0.33, 2.67), (0.47, 0.18, 0.14), DRS, 'bust')
    m.cap((0, 0.3, 2.72), (0, 0.13, 2.86), 0.08, 0.07, TEAL, 'head')
    m.ell(Hc, (0.235, 0.25, 0.29), TEAL, 'head')
    m.paint((0.3, 0.86, 0.45), (0.3, 0.3, 0.45), TEALL, 0.9)
    m.paint((0.1, 0.8, 0.95), (0.3, 0.3, 0.4), TEAL, 0.6)
    m.paint((0, 0.3, 2.3), (0.1, 0.3, 0.5), DRS2, 0.5)
    # arms
    ShL = V((0.43, 0.32, 2.67)); ElL = V((0.92, 0.1, 2.5)); WrL = V((1.12, -0.36, 2.9))
    ShR = V((-0.43, 0.32, 2.67)); ElR = V((-0.84, 0.06, 2.36)); WrR = V((-0.52, -0.4, 2.02))
    for nm, Sh, El, Wr in (('L', ShL, ElL, WrL), ('R', ShR, ElR, WrR)):
        ab = m.bone('arm' + nm, Sh, 'bust'); fb = m.bone('fore' + nm, El, ab)
        d2 = (Wr - El).normalized()
        m.ell(Sh, (0.16, 0.15, 0.15), DRS, ab)
        m.cap(Sh, El, 0.1, 0.075, DRS, ab)
        m.cap(El, Wr - d2 * 0.04, 0.075, 0.06, DRS, fb)
        m.lathe([(0.055, 0), (0.1, 0.0), (0.125, 0.07), (0.09, 0.075), (0.05, 0.03)], CREAM, fb, base=Wr - d2 * 0.1, axis=d2, n=10, thr=50)       # lace cuff
    hfL = Fr(WrL, basis((0.12, -0.35, 1), (1, 0.2, 0)))
    bony_hand(m, hfL, 'foreL', s=1.75, curl=0.18, col=light(TEAL, 0.35), spread=1.2, L=(0.17, 0.15, 0.14), tip=PALE)
    d2 = (WrR - ElR).normalized()
    hfR = Fr(WrR, basis(d2, (-0.3, 0.2, 1)))
    bony_hand(m, hfR, 'foreR', s=1.6, curl=0.85, col=light(TEAL, 0.35), spread=0.3, L=(0.11, 0.12, 0.1), tip=PALE)
    # the CLAIMED stamp in her right fist
    so = hfR.p(0, -0.15, 0.31)
    m.cyl(so + V((0, 0, 0.16)), so + V((0, 0, -0.14)), 0.05, WD2, 'foreR', n=8, bevel=0.01)
    m.ball(so + V((0, 0, 0.2)), 0.085, WD, 'foreR', sub=1)
    m.box(so + V((0, 0, -0.2)), (0.3, 0.2, 0.13), WD, 'foreR', bevel=0.025)
    m.box(so + V((0, 0, -0.28)), (0.27, 0.17, 0.04), C('#b8242a'), 'foreR', bevel=0.008)
    # dress details: lace collar, jabot, brooch, buttons
    m.lathe([(0.1, 0.0), (0.2, -0.02), (0.22, 0.03), (0.12, 0.08), (0.08, 0.07)], CREAM, 'bust', base=(0, 0.29, 2.74), axis=(0, -0.45, 1), n=14, thr=50)
    m.ball((0, 0.13, 2.56), (0.07, 0.035, 0.085), BRS, 'bust', sub=1, mat='satin')                   # cameo brooch
    m.ball((0, 0.105, 2.56), (0.045, 0.02, 0.06), PALE, 'bust', sub=1, mat='satin')
    for k in range(3):
        m.ball((0, 0.19 + 0.035 * k, 2.36 - 0.17 * k), 0.032, BRS, 'bust', sub=1, mat='satin')
    # ---- head: mask, pince-nez, bun
    mf = Fr(Hc + V((0, -0.2, -0.02)), (-8, 0, 0))
    m.ball(mf.p(0, 0, 0), (0.185, 0.085, 0.265), PALE, 'head', sub=2, rot=mf.r(), mat='satin')
    m.ball(mf.p(0, -0.01, -0.2), (0.1, 0.07, 0.11), PALE, 'head', sub=1, rot=mf.r(), mat='satin')                # narrow chin
    m.cone(mf.p(0, -0.08, 0.06), mf.p(0, -0.135, -0.07), 0.022, 0.034, PALE, 'head', n=5, mat='satin')
    m.ball(mf.p(0, -0.125, -0.075), 0.034, PALE, 'head', sub=1, mat='satin')
    for sx in (1, -1):
        c = mf.p(sx * 0.082, -0.095, 0.045); d = mf.d(0, -1, 0)
        m.cyl(c + d * 0.004, c + d * 0.02, 0.066, LENS, 'head', n=12, mat='glow')
        m.torus(c + d * 0.012, 0.07, 0.014, BRS, 'head', rot=mf.r((90, 0, 0)), mat='satin', n=12, m=4)
        m.box(mf.p(sx * 0.09, -0.075, 0.15), (0.13, 0.02, 0.024), HAIR, 'head', rot=mf.r((0, sx * 16, 0)))      # stern brows
        m.box(mf.p(sx * 0.045, -0.075, -0.168), (0.05, 0.02, 0.016), INK, 'head', rot=mf.r((0, sx * 20, 0)))    # down-turned mouth
    m.box(mf.p(0, -0.078, -0.16), (0.05, 0.02, 0.018), INK, 'head', rot=mf.r())
    m.tube([mf.p(-0.02, -0.11, 0.06), mf.p(0, -0.125, 0.085), mf.p(0.02, -0.11, 0.06)], 0.01, BRS, 'head', fuse=None, n=4, sub=2, mat='satin')
    m.tube([mf.p(0.15, -0.09, 0.03), mf.p(0.22, -0.02, -0.12), mf.p(0.24, 0.06, -0.3), Hc + V((0.2, 0.2, -0.32))], 0.007, BRS, 'head', fuse=None, n=3, sub=3, mat='satin')
    m.ell(Hc + V((0, 0.07, 0.06)), (0.26, 0.26, 0.275), HAIR, 'head', fuse='h')
    m.ell(Hc + V((0, 0.1, 0.36)), (0.235, 0.235, 0.2), HAIR, 'head', fuse='h')
    m.ell(Hc + V((0, 0.12, 0.53)), (0.18, 0.18, 0.15), HAIR, 'head', fuse='h')
    m.torus(Hc + V((0, 0.11, 0.45)), 0.185, 0.03, C('#a8483c'), 'head', n=12, m=4)                               # ribbon round the bun
    for sx, col in ((1, C('#f0c030')), (-1, C('#f0c030'))):                                                     # pencils
        a = Hc + V((sx * 0.38, 0.0, 0.58)); b = Hc + V((-sx * 0.3, 0.2, 0.36))
        dd = (b - a).normalized()
        m.cyl(a, b, 0.022, col, 'head', n=6)
        m.cone(b, b + dd * 0.07, 0.022, 0.0, C('#e8caa0'), 'head', n=6)
        m.cyl(a - dd * 0.05, a, 0.024, C('#e88a9a'), 'head', n=6)
    claim_tag(m, Hc + V((0.36, 0.0, 0.56)), 'head', L=0.1, s=0.8, n=(0.3, -1, 0))
    grow(m, ['head'], (0, 0.2, 2.8), 1.28)
    m.paint((0, 0.0, 3.75), (0.5, 0.3, 0.5), light(HAIR, 0.22), 0.6)

    # ---- the cloak of lost scarves
    Cc = V((0, 0.32, 2.76))
    NS = 6; A0, A1 = -30.0, 210.0
    secs = []
    for i in range(NS):
        ph = rad(A0 + (A1 - A0) * (i + 0.5) / NS)
        o = V((math.cos(ph), math.sin(ph), 0))
        m.bone('c%d' % i, Cc + o * 0.48 + V((0, 0, -0.02)), 'chest')
        m.bone('c%db' % i, Cc + V((o.x * 1.03, o.y * 1.1, -1.02)), 'c%d' % i)
        secs.append((ph, o))

    def scarf(phd, ln=1.0, out=1.0, w=0.25, lay=0.0, pal=0, pat=(0, 0, 1), stripe=2, wob=0.0):
        ph = rad(phd)
        o = V((math.cos(ph), math.sin(ph) * 1.08, 0)); t = V((-math.sin(ph), math.cos(ph), 0))
        i = max(0, min(NS - 1, int((phd - A0) / (A1 - A0) * NS)))
        prof = [(0.17, 0.1), (0.54 + lay, 0.03 + lay * 0.5), (0.86 + lay, -0.44), (1.04 + lay, -1.1), (1.18 + lay * 0.5, -1.7), (1.36, -2.06)]
        pts = []
        for k, (r, z) in enumerate(prof):
            f = k / 5
            rr = r if k < 2 else 0.54 + (r - 0.54) * out
            zz = z if k < 2 else 0.03 + (z - 0.03) * ln
            pts.append(Cc + o * rr + V((0, 0, zz)) + t * wob * math.sin(f * 4.2 + phd) * f)
        cols = [C(SCARVES[pal % len(SCARVES)][0]), C(SCARVES[pal % len(SCARVES)][1])]
        cols = [shade(cols[j], rnd, 0.06) for j in pat]
        ribbon(m, pts, [w * 0.45, w * 0.7, w * 0.95, w, w, w * 0.9], 0.036, cols, lambda u, p, i=i: ('c%d' % i) if u < 0.52 else ('c%db' % i),
               up=lambda p, o=o: o * 0.75 + V((0, 0, 0.66)), sub=3, stripe=stripe, fringe=4, fcol=cols[0], start=int(phd) % 3)
    n1 = 24
    for k in range(n1):                                   # the long outer layer
        phd = A0 + 3 + (A1 - A0 - 6) * k / (n1 - 1) + rnd.uniform(-2.5, 2.5)
        scarf(phd, ln=rnd.uniform(0.86, 1.06), out=rnd.uniform(0.9, 1.08), w=rnd.uniform(0.24, 0.32), pal=(k * 5) % 12,
              pat=((0, 0, 1), (0, 1), (0, 0, 0, 1), (0, 1, 0, 0), (0, 0, 1, 1), (0, 1))[k % 6], stripe=(2, 2, 1, 1, 1, 3)[k % 6], wob=rnd.uniform(-0.12, 0.12))
    n2 = 14
    for k in range(n2):                                   # a shorter layer over the shoulders
        phd = A0 + 8 + (A1 - A0 - 16) * k / (n2 - 1) + rnd.uniform(-3, 3)
        scarf(phd, ln=rnd.uniform(0.5, 0.7), out=rnd.uniform(0.78, 0.9), w=rnd.uniform(0.26, 0.34), lay=0.06, pal=(k * 7 + 3) % 12,
              pat=((0, 1), (0, 0, 1), (1, 0, 0), (0, 0, 0, 1))[k % 4], stripe=(2, 2, 2, 1)[k % 4], wob=rnd.uniform(-0.1, 0.1))
    m.torus(Cc + V((0, -0.04, 0.05)), 0.21, 0.1, C('#c9a03c'), 'bust', rot=(-22, 0, 0), n=14, m=6)            # the scarf wound round her neck
    m.torus(Cc + V((0, -0.02, 0.17)), 0.17, 0.085, C('#a8483c'), 'bust', rot=(-22, 6, 0), n=14, m=6)
    ribbon(m, [Cc + V((0.14, -0.2, 0.1)), Cc + V((0.2, -0.3, -0.15)), Cc + V((0.17, -0.33, -0.5)), Cc + V((0.2, -0.36, -0.8))], [0.12, 0.17, 0.18, 0.17], 0.034,
           [C('#c9a03c'), C('#c9a03c'), C('#ece0c0')], 'bust', up=(0.2, -1, 0.2), stripe=1, fringe=4)

    # ---- the claim desk
    DY, DW, DD = -0.45, 2.3, 0.86
    yf = DY - DD / 2
    m.box((0, DY, 0.56), (DW + 0.07, DD + 0.07, 0.12), WD2, 'desk', bevel=0.025)
    m.box((0, DY, 0.96), (DW, DD, 0.76), WD, 'desk', bevel=0.02)
    m.box((0, DY, 1.39), (DW + 0.18, DD + 0.16, 0.1), WDL, 'desk', bevel=0.03)
    for x in (-1.11, -0.38, 0.38, 1.11):
        m.box((x, yf - 0.012, 0.96), (0.085, 0.045, 0.74), dark(WD, 0.72), 'desk', bevel=0.012)
    for z in (0.63, 1.31):
        m.box((0, yf - 0.012, z), (DW, 0.045, 0.06), dark(WD, 0.72), 'desk', bevel=0.012)
    for sx in (1, -1):                                    # end panels
        m.box((sx * (DW / 2 + 0.008), DY, 0.96), (0.03, DD - 0.2, 0.52), dark(WD, 0.8), 'desk', bevel=0.01)
    for (x, z) in ((-0.745, 1.13), (-0.745, 0.8), (0.745, 0.8)):          # closed drawers
        m.box((x, yf - 0.02, z), (0.6, 0.04, 0.28), light(WD, 0.14), 'desk', bevel=0.014)
        m.ball((x, yf - 0.06, z), 0.04, BRS, 'desk', sub=1, mat='satin')
    m.box((0, yf - 0.014, 0.97), (0.62, 0.03, 0.6), BAIZE, 'desk', bevel=0.01)            # notice board with pinned tags
    for k, (x, z, a) in enumerate(((-0.17, 1.08, 12), (0.14, 1.1, -9), (-0.06, 0.84, -16), (0.19, 0.8, 8))):
        R = _rotm((0, a, 0))
        tag(m, (x, yf - 0.04, z), R, 0.15, 0.22, MAN if k % 2 == 0 else light(MAN, 0.35), 'desk', th=0.014)
        m.ball((x, yf - 0.055, z + 0.07), 0.022, C('#c8281e'), 'desk', sub=1)
        m.box((x, yf - 0.05, z - 0.03), (0.09, 0.012, 0.014), C('#6a5a48'), 'desk', rot=R)
    # the open drawer, spilling lost gloves and one shoe
    m.bone('drawer', (0.745, yf, 1.13), 'desk')
    dy = yf - 0.16
    m.box((0.745, dy, 1.13), (0.6, 0.56, 0.26), WD, 'drawer', bevel=0.012)
    m.box((0.745, dy, 1.262), (0.52, 0.48, 0.012), dark(WD2, 0.5), 'drawer')
    m.box((0.745, dy - 0.29, 1.13), (0.64, 0.04, 0.3), light(WD, 0.14), 'drawer', bevel=0.014)
    m.ball((0.745, dy - 0.33, 1.13), 0.04, BRS, 'drawer', sub=1, mat='satin')
    RD = C('#c8382e'); YL = C('#e8b830')
    m.ball((0.6, dy - 0.02, 1.31), (0.12, 0.16, 0.07), RD, 'drawer', sub=2, rot=(0, 0, 25))                    # red mitten
    m.ball((0.5, dy - 0.1, 1.3), (0.05, 0.08, 0.045), RD, 'drawer', sub=1, rot=(0, 0, -30))
    m.box((0.66, dy + 0.12, 1.31), (0.17, 0.07, 0.07), CREAM, 'drawer', rot=(0, 0, 25), bevel=0.02)
    gf = Fr((0.9, dy - 0.3, 1.24), (-4, 0, -8))                                                                  # yellow glove hanging over the front
    m.box(gf.p(0, -0.035, 0.02), (0.17, 0.05, 0.2), YL, 'drawer', rot=gf.r(), bevel=0.02)
    for k in range(4):
        m.cone(gf.p(-0.06 + 0.04 * k, -0.035, -0.07), gf.p(-0.07 + 0.047 * k, -0.04, -0.23 + 0.02 * abs(k - 1.5)), 0.022, 0.014, YL, 'drawer', n=5)
    m.cone(gf.p(0.085, -0.035, 0.0), gf.p(0.15, -0.04, -0.09), 0.024, 0.014, YL, 'drawer', n=5)
    m.box(gf.p(0, 0.02, 0.13), (0.17, 0.12, 0.05), light(YL, 0.3), 'drawer', rot=gf.r(), bevel=0.015)
    sf = Fr((0.84, dy + 0.02, 1.3), (0, -14, 32))                                                                # the single shoe
    m.box(sf.p(0, 0, 0.0), (0.16, 0.4, 0.05), CREAM, 'drawer', rot=sf.r(), bevel=0.02)
    m.ball(sf.p(0, -0.06, 0.07), (0.08, 0.14, 0.07), C('#3f6fb0'), 'drawer', sub=1, rot=sf.r())
    m.ball(sf.p(0, 0.1, 0.1), (0.08, 0.1, 0.1), C('#3f6fb0'), 'drawer', sub=1, rot=sf.r())
    m.ball(sf.p(0, -0.16, 0.05), (0.075, 0.06, 0.05), CREAM, 'drawer', sub=1, rot=sf.r())
    m.cyl(sf.p(0, 0.1, 0.16), sf.p(0, 0.1, 0.2), 0.07, INK, 'drawer', n=8)
    ribbon(m, [(1.0, dy - 0.1, 1.3), (1.07, dy - 0.12, 1.28), (1.1, dy - 0.13, 1.1), (1.08, dy - 0.12, 0.92)], 0.13, 0.03, [C('#8a6aa8'), CREAM], 'drawer',
           up=(1, 0, 0.3), stripe=1, sub=3)                                                                      # a striped sock over the side
    # on the desk: CLAIMS sign, bell, ledger, quill, lamp
    sg = Fr((0.2, yf + 0.14, 1.44), (-24, 0, 0))
    m.box(sg.p(0, 0.02, 0.15), (1.02, 0.05, 0.3), DRS2, 'desk', rot=sg.r(), bevel=0.012)
    m.box(sg.p(0, 0.02, 0.15), (1.08, 0.035, 0.36), BRS, 'desk', rot=sg.r(), bevel=0.012, mat='satin')
    m.box(sg.p(0, 0.006, 0.15), (1.0, 0.03, 0.28), DRS2, 'desk', rot=sg.r())
    text(m, Fr(sg.p(0, -0.012, 0.15), sg.R), 'CLAIMS', 0.036, BRS, 'desk', depth=0.014, mat='satin')
    m.fin([sg.p(-0.5, 0.04, 0.3), sg.p(0.5, 0.04, 0.3), (0.7, yf + 0.36, 1.44), (-0.3, yf + 0.36, 1.44)], 0.03, WD2, 'desk')
    m.bone('bell', (-0.88, yf + 0.2, 1.44), 'desk')
    bx, by = -0.88, yf + 0.2
    m.cyl((bx, by, 1.44), (bx, by, 1.47), 0.15, INK, 'bell', n=12, bevel=0.01)
    m.lathe([(0.135, 0), (0.13, 0.04), (0.095, 0.09), (0.04, 0.115), (0, 0.118)], BRS, 'bell', base=(bx, by, 1.47), n=14, mat='satin', thr=70)
    m.cyl((bx, by, 1.585), (bx, by, 1.63), 0.022, BRS, 'bell', n=6, mat='satin')
    m.ball((bx, by, 1.635), 0.03, BRS, 'bell', sub=1, mat='satin')
    lf = Fr((-0.42, yf + 0.33, 1.445), (0, 0, 6))                                                               # ledger, open
    m.box(lf.p(0, 0, 0.012), (0.8, 0.52, 0.03), C('#6c2630'), 'desk', rot=lf.r(), bevel=0.01)
    for sx in (1, -1):
        m.box(lf.p(sx * 0.19, 0, 0.045), (0.37, 0.47, 0.05), CREAM, 'desk', rot=lf.r((0, sx * 5, 0)), bevel=0.012)
        for k in range(5):
            m.box(lf.p(sx * 0.19, 0.15 - 0.075 * k, 0.073 - 0.0 * k), (0.27 - 0.05 * ((k + (sx > 0)) % 2), 0.014, 0.006), C('#5a5660'), 'desk', rot=lf.r((0, sx * 5, 0)))
    m.box(lf.p(-0.2, -0.12, 0.076), (0.2, 0.09, 0.006), C('#b8242a'), 'desk', rot=lf.r((0, -5, 14)))            # CLAIMED
    ribbon(m, [lf.p(0.0, 0.1, 0.075), lf.p(0.01, -0.2, 0.07), lf.p(0.02, -0.29, 0.02), lf.p(0.03, -0.3, -0.16)], 0.035, 0.012, [C('#b8242a')], 'desk', up=(0, -0.3, 1), stripe=4)
    m.cyl((-1.02, yf + 0.52, 1.44), (-1.02, yf + 0.52, 1.52), 0.055, INK, 'desk', n=8, bevel=0.01)             # inkwell + quill
    blade(m, [(-1.02, yf + 0.52, 1.5), (-1.08, yf + 0.56, 1.72), (-1.2, yf + 0.62, 1.98)], [0.012, 0.06, 0.0], 0.012, light(CREAM, 0.4), 'desk', side=(0.5, 0.8, 0.2))
    lx, ly = 0.9, yf + 0.5                                                                                       # banker's lamp
    m.cyl((lx, ly, 1.44), (lx, ly, 1.47), 0.12, BRS, 'desk', n=10, mat='satin', bevel=0.01)
    m.tube([(lx, ly, 1.46), (lx, ly + 0.02, 1.66), (lx, ly - 0.06, 1.78)], 0.02, BRS, 'desk', fuse=None, n=5, sub=3, mat='satin')
    m.lathe([(0.1, -0.2), (0.1, 0.2)], C('#2f8a5a'), 'desk', base=(lx, ly - 0.1, 1.79), axis=(1, 0, 0), n=10, mat='gloss', scale=(1, 0.85, 1))
    m.lathe([(0, -0.2), (0.1, -0.2), (0.1, 0.2), (0, 0.2)], C('#2f8a5a'), 'desk', base=(lx, ly - 0.1, 1.79), axis=(1, 0, 0), n=10, mat='gloss', scale=(1, 0.85, 1))
    m.box((lx, ly - 0.1, 1.735), (0.36, 0.14, 0.03), LENS, 'desk', mat='glow')
    # claim tags on strings along the front edge, and ghost-light holding the desk up
    m.bone('tagsD1', (-0.4, yf - 0.07, 1.36), 'desk'); m.bone('tagsD2', (0.1, yf - 0.07, 1.36), 'desk')
    for k, x in enumerate((-1.05, -0.78, -0.5, -0.2, 0.1, 0.34)):
        claim_tag(m, (x, yf - 0.075, 1.35), 'tagsD1' if k % 2 == 0 else 'tagsD2', L=0.06 + 0.08 * ((k * 3) % 3), s=1.0 + 0.15 * (k % 2), yaw=(-12, 8, 20, -6, 14, -18)[k],
                  col=MAN if k % 3 else light(MAN, 0.4))
    m.bone('glow', (0, DY, 0.56), 'desk')
    for k in range(16):                                   # a fringe of ghost-light under the plinth
        a = math.tau * k / 16
        x = 1.08 * math.cos(a); y = DY + 0.36 * math.sin(a)
        hh = 0.16 + 0.06 * ((k * 5) % 3)
        blade(m, [(x, y, 0.56), (x * 0.96 + 0.03 * math.sin(k), y + 0.02, 0.5 - hh * 0.5), (x * 0.9, y + 0.05, 0.5 - hh)], [0.11, 0.09, 0.0], 0.07, WISP, 'glow',
              side=(-math.sin(a), math.cos(a) * 0.4, 0), mat='glow', thr=60)
    flames(m, (0, DY, 0.52), 0.3, 7, 0.25, 'glow', WISP, None, seed=24, up=(0, 0, -1), w=0.1)
    ribbon(m, [(-0.9, DY - 0.1, 1.45), (-1.2, DY - 0.12, 1.46), (-1.27, DY - 0.14, 1.2), (-1.25, DY - 0.16, 0.85), (-1.3, DY - 0.15, 0.62)], 0.22, 0.034,
           [C('#3f7a52'), C('#3f7a52'), C('#dcd4a8')], 'desk', up=(-1, 0, 0.4), stripe=1, fringe=4)             # a scarf left over the end of the desk
    # claim tags hanging from her arms
    m.bone('tagsL', ElL.lerp(WrL, 0.5), 'foreL'); m.bone('tagsR', ElR.lerp(WrR, 0.5), 'foreR')
    for k, f in enumerate((0.2, 0.5, 0.8)):
        claim_tag(m, ElL.lerp(WrL, f) + V((0, 0, -0.06)), 'tagsL', L=0.1 + 0.07 * (k % 2), s=1.1, n=(0.3, -1, 0), yaw=(10, -14, 6)[k])
        claim_tag(m, ElR.lerp(WrR, f * 0.8) + V((0, 0, -0.06)), 'tagsR', L=0.08 + 0.06 * ((k + 1) % 2), s=1.0, n=(-0.3, -1, 0), yaw=(-8, 12, -16)[k])
    claim_tag(m, hfL.p(0.0, -0.04, 0.5), 'tagsL', L=0.2, s=1.35, n=(0.2, -1, 0.1), yaw=8, col=light(MAN, 0.4))

    # ---- animation
    animate(m, 'hover', body='body', head='head', attack='slam', death='poof', hover=0.12)
    sw = lambda t, a, ph=0.0: a * sn(t, ph)

    def cloak(t, amp=1.0, f=1, flare=0.0, back=0.0):
        p = {}
        for i, (ph, o) in enumerate(secs):
            w = amp * 5 * sn(t * f, i * 0.16) + flare
            w2 = amp * 8 * sn(t * f, i * 0.16 - 0.2) + flare * 0.8
            p['c%d' % i] = P(rot=(w * o.y + back, -w * o.x, amp * 2 * sn(t * f, i * 0.3)))
            p['c%db' % i] = P(rot=(w2 * o.y + back * 0.8, -w2 * o.x, 0))
        return p

    def charms(t, a=1.0, f=1, back=0.0):
        return {'tagsD1': P(rot=(sw(t * f, 8 * a, 0.1) + back, sw(t * f, 5 * a, 0.3), 0)), 'tagsD2': P(rot=(sw(t * f, 10 * a, 0.45) + back, sw(t * f, 5 * a, 0.7), 0)),
                'tagsL': P(rot=(sw(t * f, 9 * a, 0.2) + back, sw(t * f, 7 * a, 0.5), 0)), 'tagsR': P(rot=(sw(t * f, 8 * a, 0.6) + back, sw(t * f, 6 * a, 0.9), 0))}
    m.layer('idle', lambda t: merge(cloak(t), charms(t), {
        'desk': P(loc=(0, 0, 0.05 * sn(t, 0.45)), rot=(sw(t, 1.5, 0.2), sw(t, 1.2, 0.6), 0)), 'chest': P(rot=(sw(t, 2.5, 0.1), 0, sw(t, 2, 0.35))),
        'glow': P(s=(1, 1, 1 + 0.25 * sn(t * 3, 0.2))),
        'head': P(rot=(sw(t, 3, 0.3), sw(t, 3, 0.55), 0)), 'armL': P(rot=(sw(t, 4, 0.2), sw(t, 3), 0)), 'foreL': P(rot=(sw(t, 6, 0.3), 0, sw(t, 5, 0.1))),
        'armR': P(rot=(sw(t, 3, 0.5), 0, 0)), 'foreR': P(rot=(-6 + 6 * sn(t * 2, 0.1), 0, 0)), 'torso': P(rot=(sw(t, 4, 0.4), 0, sw(t, 5, 0.15)))}))
    m.layer('move', lambda t: merge(cloak(t, 1.5, 1, back=7), charms(t, 1.5, 1, back=14), {
        'desk': P(loc=(0, 0, 0.05 * sn(t, 0.45)), rot=(3 + sw(t, 1.5, 0.2), sw(t, 2, 0.6), 0)), 'chest': P(rot=(-4 + sw(t, 2), 0, sw(t, 2.5, 0.35))),
        'head': P(rot=(-8, sw(t, 3, 0.5), 0)), 'armL': P(rot=(-8 + sw(t, 4, 0.2), 0, 0)), 'torso': P(rot=(8 + sw(t, 5, 0.4), 0, sw(t, 6, 0.15)))}))

    def attack(t):                                         # the stamp goes up, she looms, and it comes down on the ledger
        w = bump(t, 0.0, 0.3, 0.46); k = bump(t, 0.36, 0.52, 1.0); hitk = bump(t, 0.5, 0.56, 0.8); h2 = bump(t, 0.5, 0.62, 1.0)
        return merge(cloak(t, 1.5, 2, flare=-20 * w + 12 * k, back=-10 * k), charms(t, 2.5, 3, back=-14 * hitk), {
            'body': P(loc=(0, 0.1 * w - 0.22 * k, 0.26 * w - 0.12 * k)),
            'chest': P(rot=(-14 * w + 15 * k, 0, -10 * w + 8 * k)), 'head': P(rot=(-12 * w - 22 * k, 0, 8 * w - 6 * k)),
            'armR': P(rot=(-62 * w + 28 * k, -22 * w, 0)), 'foreR': P(rot=(-50 * w + 24 * k, 0, 0)),
            'armL': P(rot=(-20 * w + 16 * k, 20 * w, 0)), 'foreL': P(rot=(-16 * w + 20 * k, 0, 0)),
            'desk': P(loc=(0, 0, 0.05 * w - 0.14 * hitk), rot=(-2 * w + 6 * hitk, -3 * hitk, 0)),
            'bell': P(loc=(0, 0, 0.14 * h2), rot=(0, 20 * h2, 0)), 'drawer': P(loc=(0, 0.1 * w - 0.2 * h2, 0)),
            'torso': P(rot=(10 * w - 16 * k, 0, 0))})
    m.clip('attack', 0.62, attack, False)
    m.layer('hit', lambda t: merge(cloak(t, 2, 2, flare=-10 * bump(t, 0, 0.3, 1)), charms(t, 2.5, 2, back=-10 * bump(t, 0, 0.3, 1)), {
        'desk': P(rot=(-4 * bump(t, 0, 0.3, 1), 3 * bump(t, 0, 0.3, 1), 0), loc=(0, 0.06 * bump(t, 0, 0.3, 1), 0)),
        'chest': P(rot=(-12 * bump(t, 0, 0.25, 1), 0, 8 * bump(t, 0, 0.25, 1))), 'armL': P(rot=(-20 * bump(t, 0, 0.3, 1), 14 * bump(t, 0, 0.3, 1), 0)),
        'armR': P(rot=(-24 * bump(t, 0, 0.3, 1), -10 * bump(t, 0, 0.3, 1), 0)), 'bell': P(loc=(0, 0, 0.05 * bump(t, 0, 0.3, 0.8)))}))

    # death: a last wail, she is drawn down into her own ledger, the scarves drop in a heap and the desk hits the floor
    def death(t):
        sh = bump(t, 0.0, 0.16, 0.36); a = seg(t, 0.3, 0.66); dk = seg(t, 0.5, 0.68); thud = bump(t, 0.68, 0.74, 0.86)
        p = merge(cloak(t, 2.5 * (1 - seg(t, 0.3, 0.7)), 3, flare=-24 * sh), charms(t, 2.5 * (1 - dk), 3))
        sc = max(0.001, 1 - a)
        p = merge(p, {
            'body': P(loc=(0, 0, 0.2 * sh)), 'chest': P(rot=(-16 * sh, 0, 0)), 'head': P(rot=(-24 * sh, 0, 0)),
            'armL': P(rot=(-30 * sh, 24 * sh, 0)), 'armR': P(rot=(-50 * sh, -30 * sh, 0)),
            'bust': P(loc=(-0.4 * a, -0.65 * a, -0.85 * a * a), rot=(40 * a, 0, 300 * a * a), s=sc),
            'torso': P(loc=(-0.2 * a, -0.6 * a, -0.1 * a), rot=(0, 0, 200 * a * a), s=sc),
            'desk': P(loc=(0, 0, 0.06 * sh - 0.49 * dk * dk + 0.05 * thud), rot=(1.5 * dk - 2 * thud, -1.2 * dk, 4 * dk)),
            'bell': P(loc=(0, 0, 0.16 * thud), rot=(0, 18 * thud, 0)), 'drawer': P(loc=(0, -0.12 * dk - 0.05 * thud, 0)),
            'glow': P(s=max(0.001, (1 + 0.6 * sh) * (1 - seg(t, 0.3, 0.52))))})
        for i, (ph, o) in enumerate(secs):
            d0 = 0.34 + 0.035 * ((i * 3) % NS)
            g = seg(t, d0, d0 + 0.34)
            pz = m.bones['c%d' % i][0].z
            p = merge(p, {'c%d' % i: P(loc=(o.x * 0.2 * g, o.y * 0.2 * g - 0.1 * g, -(pz - 0.06 - 0.012 * i) * g * g), rot=(0, 0, (10 if i % 2 else -12) * g),
                                       s=(1 + 0.12 * g, 1 + 0.12 * g, 1 - 0.965 * g))})
        return p
    m.clip('death', 1.9, death, False)


# ------------------------------------------------------------------ boss_loss_leader
# The Loss Leader: a spirit with no body of its own, only hundreds of price tags and sale stickers streaming
# round a red-hot core. A hood of tags with burning eyes and a jagged grin, clawed arms, starburst sale signs for
# shoulders, a tail of tags instead of legs, loose tags and a till receipt in orbit. The streams sit on bones
# that pivot on the core, so it can flicker, fold into the core and burst out again.

def starburst(m, c, R, r0, r1, n, th, col, bone, mat='matte'):
    """Flat star sign: n points, outer radius r0, inner r1, in the local x-z plane of R (local y is the normal)."""
    c = V(c)
    pts = []
    for i in range(n * 2):
        a = math.pi * i / n
        r = r0 if i % 2 == 0 else r1
        pts.append(c + R @ Vector((r * math.cos(a), 0, r * math.sin(a))))
    return m.fin(pts, th, col, bone, mat=mat)


@model('boss_loss_leader', tris=23000, size=3.5)
def boss_loss_leader(m):
    YL = C('#f7d31c'); RD = C('#d9261c'); WH = C('#f5f0e2'); OR = C('#f28a1a'); DK = C('#3a0a10'); DK2 = C('#160407')
    GL = C('#ff3414'); GL2 = C('#ffc23a'); PAPER = C('#f1ecdc')
    m.voxel = 0.03; m.noise = 0.12; m.fuse_share = 3000; m.ao = 0.5
    rnd = random.Random(23)
    CORE = V((0, -0.06, 2.25))
    m.bone('body', (0, 0.04, 2.0))
    m.bone('core', CORE, 'body')
    m.bone('husk', CORE + V((0, 0.1, 0)), 'body')
    Hd = V((0, -0.14, 2.86))
    m.bone('hood', (0, 0.0, 2.72), 'body')
    m.bone('tip', Hd + V((0, 0.2, 0.4)), 'hood')
    NS = 6
    for j in range(NS):
        m.bone('s%d' % j, CORE + V((0, 0.1, 0)), 'body')
    m.bone('tail1', (0, 0.06, 1.4), 'body'); m.bone('tail2', (0.14, 0.09, 0.95), 'tail1'); m.bone('tail3', (0.37, 0.2, 0.6), 'tail2')

    def pick(dom=None, band=0.3, z=2.5):
        r = rnd.random()
        if dom is not None and r < 0.9:
            col = dom
        else:
            col = (YL, WH, WH, RD, OR)[rnd.randrange(5)]
        bc = None
        if rnd.random() < band:
            bc = WH if col is RD else (RD if col is not OR else WH)
        k = 0.42 + 0.58 * max(0.0, min(1.0, (z - 0.5) / 2.0)) ** 0.8       # darker toward the tail, so the body has some form
        col = tuple(x * k for x in shade(col, rnd, 0.07))
        return col, (tuple(x * k for x in bc) if bc else None)

    def tag_at(p, n, t, w, h, bone, dom=None, lift=14, twist=5, band=0.3, th=0.024, zs=None):
        n = V(n).normalized(); t = V(t)
        t = (t - n * t.dot(n)).normalized()
        x = n.cross(t)
        R = Matrix((x, n, t)).transposed()
        R = R @ Matrix.Rotation(rad(-lift), 3, 'X') @ Matrix.Rotation(rad(rnd.uniform(-twist, twist)), 3, 'Y')
        col, bc = pick(dom, band, V(p).z if zs is None else zs)
        c = V(p) + n * (math.sin(rad(lift)) * h * 0.35 + 0.015) + t * h * 0.1
        tag(m, c, R, w, h, col, bone, bcol=bc, th=th, bfrac=rnd.choice((0.24, 0.3, 0.36)))

    # ---- the spine and the shell the tags ride on
    def A(z):
        if z >= 1.4:
            return V((0, 0.04, z))
        k = (1.4 - z) / 1.1
        return V((0.62 * k ** 1.6, 0.04 + 0.3 * k * k, z))
    TAB = [(0.3, 0.05), (0.6, 0.17), (1.0, 0.31), (1.4, 0.41), (1.75, 0.44), (2.1, 0.64), (2.4, 0.8), (2.6, 0.8), (2.78, 0.56)]

    def RAD(z):
        for (z0, r0), (z1, r1) in zip(TAB, TAB[1:]):
            if z0 <= z <= z1:
                return r0 + (r1 - r0) * (z - z0) / (z1 - z0)
        return TAB[0][1] if z < TAB[0][0] else TAB[-1][1]

    def shell(z, a):
        k = max(0.0, min(1.0, (z - 1.7) / 0.6))
        ex, ey = 1 + 0.24 * k, (1 - 0.2 * k) if math.sin(a) < 0 else (1 + 0.12 * k)     # round 3: a fuller back (it was 0.8 deep all round: a slab from the side); the front keeps the hollow and the face clear
        r = RAD(z)
        p = A(z) + V((ex * r * math.cos(a), ey * r * math.sin(a), 0))
        n = V((math.cos(a) / ex, math.sin(a) / ey, -(RAD(z + 0.05) - RAD(z - 0.05)) / 0.1 * 0.6)).normalized()
        return p, n

    # ---- dark body under the tags (what shows in the gaps), and the core
    m.tube([A(0.3) + V((0, 0, 0)), A(0.75), A(1.4), V((0, 0.04, 2.0)), V((0, 0.04, 2.45)), V((0, 0.0, 2.72))], [0.03, 0.15, 0.33, 0.42, 0.56, 0.3], DK,
           bones=['tail3', 'tail2', 'tail1', 'husk', 'husk'])
    m.ell((0, 0.14, 2.5), (0.86, 0.58, 0.3), DK, 'husk')
    m.cap((0, 0.0, 2.7), Hd + V((0, 0.04, -0.1)), 0.2, 0.26, DK, 'hood')
    m.paint(CORE + V((0, -0.3, 0)), (0.6, 0.4, 0.6), C('#a81812'), 0.85)
    m.ball(CORE + V((0, -0.22, 0)), (0.3, 0.2, 0.36), GL, 'core', mat='glow', sub=2)
    m.ball(CORE + V((0, -0.4, 0.0)), (0.11, 0.05, 0.15), GL2, 'core', mat='glow', sub=2)
    for k in range(6):                                    # cracks of light running out from the core
        a = math.tau * k / 6 + 0.4
        o = V((math.cos(a) * 0.9, 0, math.sin(a)))
        blade(m, [CORE + V((0, -0.36, 0)) + o * 0.2, CORE + V((0, -0.37, 0)) + o * 0.4 + V((0.04 * math.sin(k * 2.0), 0, 0)), CORE + V((0, -0.3, 0)) + o * 0.62], [0.045, 0.035, 0.0], 0.03, GL, 'core', side=(-o.z, 0, o.x), mat='glow')
    for k in range(5):                                    # embers down the tail spine
        z = 1.75 - 0.3 * k
        p, n = shell(z, rad(-90 + 25 * math.sin(k * 2.1)))
        m.ball(A(z) + (p - A(z)) * 0.72, 0.085 - 0.012 * k, GL, 'tail1' if z > 0.95 else 'tail2', mat='glow', sub=1)

    # ---- the tag streams: seven helices from the hips to the shoulders
    for j in range(NS):
        a0 = math.tau * j / NS + 0.3
        dom = (YL, RD, YL, RD, YL, RD)[j]
        N = 17
        for i in range(N):
            s = (i + 0.5) / N
            z = 1.3 + 1.42 * s
            a = a0 + rad(200) * s
            p0, n0 = shell(z, a)
            p1, _ = shell(z + 0.03, a + rad(200) * 0.03 / 1.42)
            t = (p1 - p0).normalized()
            sz = 1.0 + 0.6 * s
            wd = 0.092 * sz
            for ri, off in enumerate((-wd, wd)):
                aa = a + off / max(0.2, RAD(z)) + (0.5 * rad(200) / N if ri % 2 else 0)
                zz = z + (0.04 if ri % 2 else 0)
                df = (aa + math.pi / 2 + math.pi) % math.tau - math.pi
                if 1.84 < zz < 2.62 and abs(df) < rad(38):
                    continue                                 # the hollow in the chest where the core shows
                p, n = shell(zz, aa)
                k = sz * rnd.uniform(0.94, 1.1)
                tag_at(p, n, t, 0.165 * k, 0.32 * k, 's%d' % j, dom, lift=rnd.uniform(8, 14))
    # ---- flyaways (round 3): a looser outer swirl of bigger tags riding the same streams, on a circle wider than
    # the body is deep. They fill the front and back quarters that the shoulders and signs leave empty, so the
    # spirit is a whirl of tags from every side rather than a flat front and a flat back. Gaps are left for the
    # chest hollow and face (front), the SALE sign (back) and the arms (sides, high up).
    for j in range(NS):
        a0 = math.tau * j / NS + 0.3 + rad(34)
        dom = (RD, YL, WH, RD, YL, WH)[j]
        for i in range(8):
            s = (i + 0.5) / 8
            z = 1.12 + 1.34 * s + rnd.uniform(-0.04, 0.04)
            a = a0 + rad(200) * s + rnd.uniform(-0.1, 0.1)
            ca, sa = math.cos(a), math.sin(a)
            if z > 1.7 and sa < -0.6:
                continue                                     # the core and the face
            if z > 1.9 and sa > 0.72:
                continue                                     # the SALE sign
            if z > 1.95 and abs(ca) > 0.86:
                continue                                     # the arms
            ro = 0.72 + 0.56 * s + rnd.uniform(0.0, 0.12)
            p = A(z) + V((ro * ca, ro * sa, 0))
            n = V((ca, sa, 0.25))
            t = V((-sa, ca, 0.45))
            k = (1.25 + 0.35 * s) * rnd.uniform(0.92, 1.12)
            tag_at(p, n, t, 0.17 * k, 0.31 * k, 's%d' % j, dom, lift=rnd.uniform(16, 34), twist=28, band=0.7, th=0.026, zs=z + 0.5)
    for j in range(NS):                                   # lines of light spiralling up between the streams
        a0 = math.tau * (j + 0.5) / NS + 0.3
        pts = []
        for i in range(15):
            s = i / 14
            z = 1.25 + 1.4 * s
            p, n = shell(z, a0 + rad(200) * s)
            pts.append(A(z) + (p - A(z)) * 0.84)
        m.tube(pts, [0.02] + [0.032] * 13 + [0.02], GL, 'husk', fuse=None, mat='glow', n=3, sub=2)
    # ---- the tail: rings of tags pointing down to a point above the floor
    levels = 9
    for i in range(levels):
        z = 1.3 - 0.1 * i - 0.002 * i * i
        cnt = max(3, int(round(8 - 0.5 * i)))
        bone = 'tail1' if z > 0.95 else 'tail2' if z > 0.6 else 'tail3'
        d = (A(z - 0.05) - A(z + 0.05)).normalized()
        for k in range(cnt):
            a = math.tau * (k + 0.5 * (i % 2)) / cnt + 0.2 * i
            p, n = shell(z, a)
            sz = 1.0 - 0.035 * i
            tag_at(p, n, d, 0.16 * sz, 0.28 * sz, bone, (RD, YL)[i % 2], lift=rnd.uniform(6, 18))
    tp = A(0.3)
    tag(m, tp + V((0.02, 0.06, -0.06)), basis((0.2, -0.5, 0.85), (1, 0, 0)) @ Matrix.Rotation(rad(180), 3, 'X'), 0.2, 0.36, YL, 'tail3', bcol=RD, th=0.02)

    # ---- arms: tags shingled down to the claws
    # (round 3: both arms reach well forward of the chest, so the side view has claws in front, not a flat plane)
    ShL = V((0.84, -0.04, 2.56)); ElL = V((1.26, -0.4, 2.42)); WrL = V((1.3, -0.98, 2.8))
    ShR = V((-0.84, -0.04, 2.56)); ElR = V((-1.2, -0.46, 2.06)); WrR = V((-0.98, -1.08, 1.74))
    for nm, sx, Sh, El, Wr in (('L', 1, ShL, ElL, WrL), ('R', -1, ShR, ElR, WrR)):
        ab = m.bone('arm' + nm, Sh, 'body'); fb = m.bone('fore' + nm, El, ab)
        d2 = (Wr - El).normalized()
        hb = m.bone('hand' + nm, Wr, fb)
        m.cap(Sh, El, 0.2, 0.16, DK, ab); m.cap(El, Wr, 0.16, 0.13, DK, fb)
        m.ball(El, 0.1, GL, fb, mat='glow', sub=1)
        for (a_, b_, bn, r0, r1, cnt) in ((Sh, El, ab, 0.3, 0.26, 5), (El, Wr, fb, 0.25, 0.3, 6)):
            ax = (b_ - a_).normalized(); L = (b_ - a_).length
            e1 = ax.orthogonal().normalized(); e2 = ax.cross(e1)
            for i in range(cnt):
                f = (i + 0.3) / cnt
                r = r0 + (r1 - r0) * f
                for k in range(5):
                    a = math.tau * (k + 0.5 * (i % 2)) / 5
                    n = e1 * math.cos(a) + e2 * math.sin(a)
                    sz = 0.95 + 0.35 * f * (1 if bn == fb else 0) + rnd.uniform(-0.05, 0.1)
                    tag_at(a_ + ax * L * f + n * r * 0.55, n, ax, 0.17 * sz, 0.3 * sz, bn, RD if bn == ab else (WH if i >= cnt - 2 else YL), lift=rnd.uniform(12, 18), zs=2.6)
        # hand: a fist of big tags and four long claws like torn pennants
        side = d2.cross(Vector((0, 0, 1))).normalized() * sx
        up = side.cross(d2).normalized() * sx
        m.ball(Wr + d2 * 0.08, 0.14, DK, hb, sub=1)
        for k in range(4):
            u = (k - 1.5) / 1.5
            dd = (d2 + side * u * 0.5 + up * (0.12 - 0.1 * u * u) * (1 if sx > 0 else -0.6)).normalized()
            b0 = Wr + d2 * 0.1 + side * u * 0.1
            cc = (YL, WH, YL, WH)[k]
            blade(m, [b0, b0 + dd * 0.36 + up * 0.05, b0 + dd * (0.76 + 0.08 * (1 - abs(u)))], [0.07, 0.06, 0.0], 0.045, cc, hb, side=side)
            blade(m, [b0 + dd * 0.5 + up * 0.035, b0 + dd * (0.77 + 0.08 * (1 - abs(u)))], [0.048, 0.0], 0.05, RD, hb, side=side)
        dd = (d2 * 0.4 - side * 0.9 * (1 if sx > 0 else 1) + up * 0.1).normalized()
        blade(m, [Wr + d2 * 0.05, Wr + d2 * 0.05 + dd * 0.2, Wr + d2 * 0.1 + dd * 0.4], [0.055, 0.045, 0.0], 0.035, YL, hb, side=d2)
    # ---- shoulder signs: big sale starbursts
    for sx, col, col2, word in ((1, YL, RD, '-50%'), (-1, RD, YL, '%')):
        pb = m.bone('pad' + ('L' if sx > 0 else 'R'), (sx * 0.8, 0.02, 2.62), 'body')
        n = V((sx * 0.5, -0.45, 0.74)).normalized()
        c = V((sx * 1.04, 0.04, 2.76))
        upv = (V((0, 0, 1)) - n * n.z).normalized()
        y = -n; x = y.cross(upv)
        R = Matrix((x, y, upv)).transposed() @ Matrix.Rotation(rad(sx * 14), 3, 'Y')
        starburst(m, c, R, 0.52, 0.4, 12, 0.045, col, pb)
        starburst(m, c + n * 0.03, R @ Matrix.Rotation(rad(15), 3, 'Y'), 0.4, 0.33, 12, 0.03, light(col, 0.25) if col is YL else dark(col, 0.82), pb)
        fr = Fr(c + n * 0.05, R)
        text(m, fr, word, 0.052 if len(word) > 1 else 0.085, col2, pb, depth=0.02)
    # ---- the back: one huge SALE starburst between the shoulders, tipped up toward the camera, so from behind and
    # from the side there is a plain front and back to it (the face and claws one way, the sign the other)
    bb = m.bone('padB', (0, 0.5, 2.4), 'body')
    n = V((0, 0.62, 0.78)).normalized()
    c = V((0, 1.1, 2.56))                                 # (round 3: moved back with the fuller back)
    upv = (V((0, 0, 1)) - n * n.z).normalized()
    y = -n; x = y.cross(upv)
    R = Matrix((x, y, upv)).transposed()
    starburst(m, c - n * 0.03, R @ Matrix.Rotation(rad(11), 3, 'Y'), 0.86, 0.68, 14, 0.05, RD, bb)
    starburst(m, c, R, 0.76, 0.6, 14, 0.05, WH, bb)
    text(m, Fr(c + n * 0.03, R), 'SALE', 0.068, RD, bb, depth=0.03)
    m.box(c + n * 0.03 + upv * -0.27, (0.86, 0.03, 0.05), YL, bb, rot=R)
    for k in range(5):                                    # the stalk of tags that holds it to the spine
        tag_at(V((0, 0.5 + 0.1 * k, 2.3 + 0.06 * k)), (0, 0.5, 0.86), (0, 1, 0.3), 0.3, 0.44, bb, RD, lift=6, band=0.0, zs=2.6)
    # ---- the hood: a cowl of tags round a hollow with two eyes and a grin in it (white paper with a red hem: the
    # head reads as a head against the red and yellow body from any side)
    f = V((0, -0.88, 0.48)).normalized()
    e1 = V((1, 0, 0)); e2 = f.cross(e1).normalized()          # e2 points up-ish
    HR = V((0.54, 0.58, 0.56))
    hcen = Hd + f * -0.02
    m.ball(hcen, (0.45, 0.47, 0.47), DK2, 'hood', sub=2)
    for th_, cnt in ((20, 5), (42, 9), (64, 12), (86, 14), (106, 15)):
        th = rad(th_)
        for k in range(cnt):
            ph = math.tau * (k + 0.5 * ((th_ // 21) % 2)) / cnt
            ring = e1 * math.cos(ph) + e2 * math.sin(ph)
            u = -f * math.cos(th) + ring * math.sin(th)
            t = f * math.sin(th) + ring * math.cos(th)
            if u.z < -0.8:
                continue
            p = Hd + V((u.x * HR.x, u.y * HR.y, u.z * HR.z))
            sz = 1.15 + (0.2 if th_ > 100 else 0.0) + rnd.uniform(-0.06, 0.1)
            tag_at(p, u, t, 0.2 * sz, 0.34 * sz, 'hood', WH if th_ < 100 else RD, lift=rnd.uniform(4, 12) if th_ < 100 else rnd.uniform(-4, 6), band=0.22)
    tipc = [Hd + V((0, 0.22, 0.44)), Hd + V((0.05, 0.48, 0.5)), Hd + V((0.12, 0.72, 0.4)), Hd + V((0.18, 0.86, 0.2))]
    TS = crpath(tipc, 3)
    for i in range(len(TS) - 1):
        d = (TS[i + 1] - TS[i]).normalized()
        sz = 1.3 - 0.09 * i
        for k in range(3 if i < 6 else 2):
            a = math.tau * k / 3 + i * 0.7
            o = d.orthogonal().normalized(); o = Matrix.Rotation(a, 3, d) @ o
            tag_at(TS[i] + o * 0.1 * sz, o, d, 0.17 * sz, 0.3 * sz, 'tip' if i > 1 else 'hood', YL if i < 5 else RD, lift=rnd.uniform(8, 20))
    fc = hcen + f * 0.44
    for sx in (1, -1):
        ec = fc + e1 * sx * 0.19 + e2 * 0.1 - f * 0.03
        Re = Matrix((e1, f, e2)).transposed() @ Matrix.Rotation(rad(sx * -26), 3, 'Y')
        m.ball(ec, (0.16, 0.05, 0.085), GL, 'hood', mat='glow', sub=2, rot=Re)
        m.ball(ec + f * 0.03 - e1 * sx * 0.03 - e2 * 0.01, (0.06, 0.035, 0.04), GL2, 'hood', mat='glow', sub=1, rot=Re)
        blade(m, [ec + e1 * sx * 0.12 + e2 * 0.05, ec + e1 * sx * 0.24 + e2 * 0.16 - f * 0.02, ec + e1 * sx * 0.27 + e2 * 0.36 - f * 0.06], [0.04, 0.04, 0.0], 0.03, GL, 'hood', side=f, mat='glow')
    gz = [(-0.33, -0.05), (-0.27, -0.17), (-0.2, -0.1), (-0.13, -0.23), (-0.06, -0.14), (0.0, -0.26), (0.06, -0.14), (0.13, -0.23), (0.2, -0.1), (0.27, -0.17), (0.33, -0.05)]
    G = lambda x, z, d=0.0: fc + e1 * x + e2 * z + f * (d - 0.02 - 1.0 * x * x - 0.5 * z * z)
    for i in range(len(gz) - 1):                              # the jagged grin: a zigzag band of light
        (x0, z0), (x1, z1) = gz[i], gz[i + 1]
        m.fin([G(x0, z0 + 0.045), G(x1, z1 + 0.045), G(x1, z1 - 0.04), G(x0, z0 - 0.04)], 0.03, GL if i % 2 else GL2, 'hood', mat='glow')

    # ---- loose tags and a till receipt in orbit (they lie flat, so they can settle on the floor when it dies)
    orbs = []
    for i, (z, r, cnt, tilt) in enumerate(((0.66, 1.0, 9, 5), (1.25, 1.34, 8, -7), (0.44, 1.5, 8, 3))):
        ob = m.bone('orb%d' % (i + 1), (0, 0.06, z), 'body')
        orbs.append((ob, z))
        Rt = _rotm((tilt, tilt * 0.6, 0))
        for k in range(cnt):
            a = math.tau * k / cnt + i + rnd.uniform(-0.15, 0.15)
            rr = r * rnd.uniform(0.82, 1.12)
            p = V((0, 0.06, z)) + Rt @ V((rr * math.cos(a), rr * math.sin(a), rnd.uniform(-0.16, 0.2) * (1 if i < 2 else 0.4)))
            n = (V((rnd.uniform(-0.3, 0.3), rnd.uniform(-0.3, 0.3), 1))).normalized()
            tg = V((-math.sin(a), math.cos(a), 0))
            sz = rnd.uniform(0.9, 1.4)
            tag_at(p, n, tg, 0.17 * sz, 0.29 * sz, ob, None, lift=0, twist=40, band=1.0, th=0.02, zs=2.2)
    rp = []
    for k in range(16):
        a = 2.2 + k * 0.5
        rp.append(V((0.1, 0.12, 0.4 + 0.085 * k + 0.05 * math.sin(k * 1.3))) + V((math.cos(a), math.sin(a), 0)) * (0.6 + 0.04 * k + 0.08 * math.sin(k * 0.9)))
    ribbon(m, rp, [0.07] + [0.12] * 14 + [0.06], 0.014, [PAPER, PAPER, PAPER, C('#a9a59b')], 'orb1', up=(0, 0, 1), sub=3, stripe=1)

    # ---- animation
    animate(m, 'hover', body='body', attack='cast', death='poof', hover=0.1)
    sw = lambda t, a, ph=0.0: a * sn(t, ph)

    def spin(t, turns=1.0):
        return {'orb1': P(rot=(0, 0, 360 * turns * t)), 'orb2': P(rot=(0, 0, -360 * turns * t)), 'orb3': P(rot=(0, 0, 360 * turns * t))}

    def flick(t, amp=1.0, f=1, k=0.0, tw=0.0):
        """Streams breathing out of phase, each one winking in toward the core now and then. k adds a common scale."""
        p = {}
        for j in range(NS):
            ph = j / NS
            wink = max(0.0, sn(t * 2 * f, ph * 3.0)) ** 8
            s = max(0.03, (1 + 0.07 * amp * sn(t * f, ph) - 0.55 * amp * wink) * (1 + k))
            p['s%d' % j] = P(rot=(0, 0, amp * 7 * sn(t * f, ph + 0.2) + tw * (1 if j % 2 else -0.6)), s=(s, s, max(0.03, 1 + (s - 1) * 0.5)))
        return p

    def limbs(t, a=1.0, f=1):
        return {'tail1': P(rot=(sw(t * f, 6 * a, 0.1), sw(t * f, 7 * a, 0.3), 0)), 'tail2': P(rot=(sw(t * f, 9 * a, -0.05), sw(t * f, 10 * a, 0.15), 0), loc=(0, 0, 0.07)),
                'tail3': P(rot=(sw(t * f, 8 * a, -0.2), sw(t * f, 9 * a, 0.0), 0), loc=(0, 0, 0.05)),
                'armL': P(rot=(sw(t * f, 4 * a, 0.2), sw(t * f, 4 * a), 0)), 'foreL': P(rot=(sw(t * f, 7 * a, 0.35), 0, sw(t * f, 5 * a, 0.1))), 'handL': P(rot=(sw(t * f * 2, 8 * a, 0.2), 0, 0)),
                'armR': P(rot=(sw(t * f, 4 * a, 0.6), -sw(t * f, 4 * a, 0.4), 0)), 'foreR': P(rot=(sw(t * f, 6 * a, 0.8), 0, 0)), 'handR': P(rot=(sw(t * f * 2, 8 * a, 0.7), 0, 0)),
                'padL': P(rot=(sw(t * f, 4 * a, 0.3), sw(t * f, 3 * a), 0)), 'padR': P(rot=(sw(t * f, 4 * a, 0.8), -sw(t * f, 3 * a, 0.5), 0)),
                'padB': P(rot=(sw(t * f, 5 * a, 0.55), sw(t * f, 3 * a, 0.2), 0)),
                'hood': P(rot=(sw(t * f, 3 * a, 0.15), sw(t * f, 3 * a, 0.4), sw(t * f, 6 * a, 0.05))), 'tip': P(rot=(sw(t * f, 9 * a, 0.3), 0, sw(t * f, 12 * a, 0.1))),
                'core': P(s=1 + 0.1 * sn(t * 2 * f))}
    m.layer('idle', lambda t: merge(spin(t), flick(t), limbs(t)))
    m.layer('move', lambda t: merge(spin(t), flick(t, 1.2, 1, tw=10), limbs(t, 1.4), {
        'tail1': P(rot=(16, 0, 0)), 'tail2': P(rot=(14, 0, 0)), 'tail3': P(rot=(12, 0, 0)), 'hood': P(rot=(-10, 0, 0)),
        'armL': P(rot=(-10, 0, 0)), 'armR': P(rot=(-14, 0, 0)), 'tip': P(rot=(18, 0, 0))}))

    def attack(t):                                         # folds into the core, then bursts out through the target
        c = bump(t, 0.0, 0.3, 0.44); k = bump(t, 0.36, 0.52, 1.0); b = bump(t, 0.38, 0.5, 0.8)
        sc = 1 - 0.8 * c + 0.3 * b
        p = merge(spin(t, 1.0), limbs(t, 1.0, 1))
        for j in range(NS):
            p = merge(p, {'s%d' % j: P(rot=(0, 0, 120 * c * (1 if j % 2 else -1) - 30 * k), s=(sc, sc, 1 - 0.7 * c + 0.12 * b))})
        return merge(p, {
            'body': P(loc=(0, 0.16 * c - 0.6 * k, -0.3 * c + 0.12 * k), rot=(-8 * c + 16 * k, 0, 0), s=1 - 0.12 * c + 0.06 * b),
            'core': P(s=1 + 0.5 * c + 0.4 * b), 'husk': P(s=1 - 0.6 * c + 0.1 * b),
            'hood': P(loc=(0, 0, -0.3 * c + 0.06 * k), rot=(14 * c - 22 * k, 0, 0), s=1 - 0.3 * c + 0.12 * b),
            'armL': P(rot=(-20 * c + 62 * k, 30 * c - 16 * k, -30 * k), s=1 - 0.45 * c + 0.1 * b), 'foreL': P(rot=(-30 * c + 30 * k, 0, 0)), 'handL': P(rot=(30 * c - 26 * k, 0, 0)),
            'armR': P(rot=(20 * c - 50 * k, -30 * c + 20 * k, 20 * k), s=1 - 0.45 * c + 0.1 * b), 'foreR': P(rot=(30 * c - 46 * k, 0, 0)), 'handR': P(rot=(30 * c - 26 * k, 0, 0)),
            'padL': P(s=1 - 0.4 * c + 0.2 * b, rot=(0, 20 * b, 0)), 'padR': P(s=1 - 0.4 * c + 0.2 * b, rot=(0, -20 * b, 0)),
            'padB': P(s=1 - 0.5 * c + 0.15 * b, rot=(-24 * b, 0, 0)),
            'tail1': P(rot=(-20 * c + 30 * k, 0, 0), s=1 - 0.35 * c), 'tail2': P(rot=(-20 * c + 24 * k, 0, 0)), 'tail3': P(rot=(-20 * c + 20 * k, 0, 0)),
            'orb1': P(s=1 - 0.6 * c + 0.3 * b), 'orb2': P(s=1 - 0.6 * c + 0.3 * b), 'orb3': P(s=1 - 0.6 * c + 0.3 * b)})
    m.clip('attack', 0.62, attack, False)
    m.layer('hit', lambda t: merge(spin(t, 0.25), flick(t, 0.0, 1, k=0.22 * bump(t, 0, 0.25, 1), tw=14 * bump(t, 0, 0.3, 1)), limbs(t, 1.5, 1), {
        'core': P(s=1 - 0.3 * bump(t, 0, 0.3, 1)), 'hood': P(rot=(-18 * bump(t, 0, 0.3, 1), 0, 10 * bump(t, 0, 0.3, 1))),
        'armL': P(rot=(-20 * bump(t, 0, 0.3, 1), 16 * bump(t, 0, 0.3, 1), 0)), 'armR': P(rot=(-20 * bump(t, 0, 0.3, 1), -16 * bump(t, 0, 0.3, 1), 0))}))

    # death: it stutters, the core flares, every stream is dragged into the core and it winks out. The two signs
    # clatter down and the loose tags and the receipt drift to the floor.
    pads = settle(m, {
        'padL': dict(ref=((1.04, 0.04, 2.76), (1.15, -0.45, 0.06)), rot=_rotm((0, 0, 30)) @ basis((0.5, -0.45, 0.74), (1, 0, 0)).inverted(), t=(0.42, 0.72), hop=0.1),
        'padR': dict(ref=((-1.04, 0.04, 2.76), (-1.05, 0.2, 0.06)), rot=_rotm((0, 0, -40)) @ basis((-0.5, -0.45, 0.74), (1, 0, 0)).inverted(), t=(0.46, 0.78), hop=0.1),
    })

    def death(t):
        st = bump(t, 0.0, 0.2, 0.42); a = seg(t, 0.34, 0.62); out = seg(t, 0.6, 0.74); fl = bump(t, 0.3, 0.58, 0.74)
        jit = st * sn(t * 14)
        p = merge(spin(t, 1.5 * (1 - seg(t, 0.4, 0.9)) + 0.4), limbs(t, 2.0 * (1 - a), 3), pads(t))
        g = max(0.001, 1 - a)
        for j in range(NS):
            d0 = 0.3 + 0.03 * ((j * 3) % NS)
            gj = max(0.001, 1 - seg(t, d0, d0 + 0.26))
            wob = 1 + 0.3 * st * sn(t * 9, j / NS)
            p = merge(p, {'s%d' % j: P(rot=(0, 0, 200 * (1 - gj) * (1 if j % 2 else -1)), s=gj * wob)})
        for b in ('armL', 'armR', 'hood', 'tail1', 'padB'):
            p = merge(p, {b: P(s=g)})
        cs = max(0.001, (1 + 0.25 * st + 0.6 * fl) * (1 - out))
        p = merge(p, {'core': P(s=cs), 'husk': P(s=g), 'body': P(loc=(0.05 * jit, 0, 0.12 * st), rot=(-8 * st, 0, 6 * jit)),
                      'hood': P(rot=(-26 * st, 0, 0), loc=(0, 0, -0.5 * a)), 'armL': P(rot=(-30 * st, 30 * st, 0)), 'armR': P(rot=(-40 * st, -30 * st, 0))})
        for i, (ob, z) in enumerate(orbs):                     # counter the hover so they land on the floor and stay
            d0 = 0.4 + 0.08 * i
            g2 = seg(t, d0, d0 + 0.38)
            p = merge(p, {ob: P(loc=(0, 0, -(z - 0.05 - 0.02 * i) * g2 * g2 - 0.12 * st * (1 - g2)), s=(1 + 0.25 * g2, 1 + 0.25 * g2, 1 - 0.9 * g2))})
        return p
    m.clip('death', 1.9, death, False)
