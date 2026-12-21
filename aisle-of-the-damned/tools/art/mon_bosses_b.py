"""Bosses, set B (see monsters.py): Osric the Lich of the Late Shift, Madam Claimtag of the Lost and Found and
the Loss Leader. Built at real size (3.5 to 3.9 m), 15-25k triangles each. The game camera sits at (+X, -Y, up),
so the loud props go on the front and on the model's left."""
import math, random
from monlib import *
from monlib import _rotm, _align
from mathutils import Vector, Matrix, Euler
from mon_folk import Fr, basis, band
from mon_things import blade
from monlib_c import boss, chain, smooth, nz, world_of, follow
from mon_bosses_a import Blob, lift, plus, shroomlet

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
@boss('boss_lich', tris=27500, size=4.8)
def boss_lich(m):
    """Osric, last clerk of the First Market, ten thousand years into the late shift and still wearing the TRAINEE badge. He works from a
    swivel chair with the filing system grown onto it like wings, in bunny slippers, and the clock behind his head has stopped at one
    minute to five. When he dies it strikes."""
    BN = C('#f2e4bc'); BNL = C('#fff6da'); BND = C('#8a6a48'); SOCK = C('#1c1012'); ROBE = C('#1f7a52'); ROBED = C('#0f4434'); ROBEL = C('#46a86c'); GOLDC = C('#f2b838'); BRASSD = C('#9a5a1e'); LEATH = C('#8c2f2a'); LEATHD = C('#54181e')
    PAPER = C('#f8efd2'); PAPERD = C('#d9bd84'); RED_ = C('#d8322e'); INK = C('#3a2030'); CAB = C('#c9723a'); CABD = C('#7e3c22'); DARKM = C('#33262c'); CHROME = C('#c9ccc8'); PINK = C('#ff8fae'); PINKD = C('#d8567e'); GLOW = C('#8dff4a'); VIS = C('#35c26a')
    m.dirt = C('#4a3a4a'); m.dirt_h = 0.35; m.hue = 0.06; m.edge = 0.4; m.ao = 0.46; m.cool = (0.78, 0.70, 0.88)
    K0 = V((0, 0.12, 0)); SEAT = 1.10
    SK = V((0, -0.38, 3.02)); SR = V((0.64, 0.66, 0.64)); S = Blob(SK, SR, (-27, 0, 0))
    CC = V((0, 0.98, 4.02)); CT = 30
    # ---- skeleton
    m.bone('star', K0); m.bone('chair', K0 + V((0, 0, 0.62)), 'star')
    m.bone('body', K0 + V((0, 0.02, SEAT + 0.15)), 'chair'); m.bone('chest', (0, 0.12, 1.78), 'body'); m.bone('head', (0, -0.02, 2.50), 'chest'); m.bone('jaw', S.at(0, -12, -0.35)[0], 'head')
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.bone('eye' + nm, S.at(sx * 25, 6, -0.10)[0], 'head'); m.bone('lid' + nm, S.at(sx * 25, 18)[0], 'head')
    SH = {1: V((0.58, 0.05, 2.28)), -1: V((-0.58, 0.05, 2.28))}; EL = {1: V((1.12, -0.42, 1.86)), -1: V((-1.16, -0.26, 1.84))}; WR = {1: V((1.02, -1.16, 2.14)), -1: V((-1.34, -1.00, 1.80))}
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + nm, SH[sx], 'chest'); m.bone('fore' + nm, EL[sx], 'arm' + nm); m.bone('hand' + nm, WR[sx], 'fore' + nm)
        m.bone('wing' + nm, (sx * 0.62, 0.92, 2.2), 'chair'); m.bone('slip' + nm, (sx * 0.34, -1.24, 0.72), 'chair')
    m.bone('clock', CC, 'chair'); CM = _rotm((90 - CT, 0, 0)); m.bone('mhand', CC + CM @ V((0, 0, 0.14)), 'clock')
    m.bone('robe1', (0, -1.05, 1.42), 'body'); m.bone('robe2', (0, -1.30, 0.80), 'robe1'); m.bone('rc1', (0, -1.32, 1.10), 'body'); m.bone('rc2', (0, -1.50, 0.45), 'rc1')
    m.bone('tie', (0, -0.36, 2.10), 'chest'); m.bone('flame', WR[1] + V((0, -0.16, 0.20)), 'handL'); m.bone('bolt', (0.95, -1.5, 2.1), 'chair'); m.bone('ring1', (-0.95, -1.15, 3.05), 'chair'); m.bone('ring2', (-0.95, -1.15, 3.05), 'chair')
    m.bone('pa', (0, 0.1, 2.0), 'chair'); m.bone('pb', (0, 0.1, 2.0), 'chair')

    # ---- the chair
    B_ = {'brass': (GOLDC, 'paint_worn'), 'dark': (DARKM, 'paint_worn'), 'wood': (LEATH, 'leather')}
    m.part('lich_chair', B_, 'star', at=K0, thr=35); m.part('lich_seat', B_, 'chair', at=K0 + V((0, 0, 0.02)), thr=35)
    def tuft(p, n_):
        return -0.045 * max(0, math.cos((p.x) * math.pi / 0.36) * math.cos((p.z - 2.0) * math.pi / 0.40)) ** 4 if p.y > 0.4 and p.z > 1.35 else 0.0
    seat = [m.ell(K0 + V((0, -0.06, SEAT + 0.02)), (0.76, 0.70, 0.19), LEATH, 'chair', fuse='ch', mat='leather')]
    for i in range(6):                                                       # a tombstone of a back
        z = 1.35 + 0.42 * i; w = (0.52, 0.60, 0.66, 0.66, 0.56, 0.34)[i]; seat.append(m.ell((0, 0.80 + 0.055 * i, z), (w, 0.17, 0.32), LEATH, 'chair', fuse='ch', mat='leather'))
    m.shade(seat, lambda p: mix(LEATH if p.y < 0.92 else C('#c2524a'), LEATHD, 0.7 * smooth(0.0, 0.6, nz(p, 1.7, 6)) + (0.2 if p.y < 0.92 else 0))); m.disp('ch', tuft)
    edge = [V((x, 0.76 + 0.055 * (z - 1.35) / 0.42, z)) for x, z in ((-0.56, 1.2), (-0.70, 1.8), (-0.76, 2.4), (-0.70, 3.0), (-0.46, 3.55), (0, 3.80), (0.46, 3.55), (0.70, 3.0), (0.76, 2.4), (0.70, 1.8), (0.56, 1.2))]
    m.rope(edge, 0.075, BN, w='chair', mat='bone', n=6, sub=2)
    for i, p in enumerate(crpath(edge, 2)):                                       # a spine and finger bones for piping, brass nails between
        if i % 2:
            m.ball(p + V((0, -0.05, 0)), 0.095, BNL, 'chair', mat='bone', sub=1)
    for i in range(3):
        for sx in ((-0.36, 0, 0.36) if i % 2 else (-0.18, 0.18)):
            m.ball((sx, 0.655 + 0.055 * (i + 2.0), 2.0 + 0.40 * (i + 0.5)), 0.05, GOLDC, 'chair', mat='paint_worn', sub=1)
    st = K0 + V((0.46, -0.70, SEAT + 0.06)); m.shade(m.ell(st, (0.16, 0.10, 0.09), PAPER, 'chair', fuse='st', mat='cloth'), lambda p: PAPER); m.share['st'] = 90; m.disp('st', lambda p, n: 0.03 * nz(p, 14)); m.voxel = {'st': 0.02}      # stuffing

    # on the back, where only the people he has turned away from can read it
    PM = _rotm((90 - 8, 0, 180)); pq = V((0, 1.115, 2.25)); m.slab(pq, (1.02, 1.12, 0.07), GOLDC, 'chair', rot=PM, bevel=0.03, sub=0, mat='paint_worn'); m.slab(pq + PM @ V((0, 0, 0.03)), (0.90, 1.00, 0.04), PAPER, 'chair', rot=PM, bevel=0.0, sub=0, mat='paper')
    m.text('EMPLOYEE', pq + PM @ V((0, 0.36, 0.052)), PM, 0.13, INK, 'chair', mat='paper', font_w=2); m.text('OF THE AGE', pq + PM @ V((0, 0.20, 0.052)), PM, 0.105, INK, 'chair', mat='paper', font_w=2)
    ph = pq + PM @ V((0, -0.17, 0.05)); m.slab(ph + PM @ V((0, 0, -0.005)), (0.62, 0.56, 0.012), C('#4f9a78'), 'chair', rot=PM, bevel=0, sub=0, mat='paper'); m.ball(ph + V((0, 0.01, 0.03)), (0.19, 0.04, 0.17), BNL, 'chair', sub=2, mat='bone'); m.ball(ph + V((0, 0.01, -0.13)), (0.11, 0.04, 0.09), BNL, 'chair', sub=1, mat='bone')
    for sx in (1, -1):
        m.ball(ph + V((sx * 0.07, 0.04, 0.0)), (0.048, 0.025, 0.05), INK, 'chair', sub=1, mat='paper')

    # ---- the filing system
    LAB = (('A-D', 'E-H', 'SOULS', 'LATE', 'I-M'), ('N-R', 'S-Z', 'DEBTS', 'VOID', 'MISC'))
    DW = []
    for sx, nm in ((1, 'L'), (-1, 'R')):
        for i, (th, rr, s) in enumerate(((-8, 1.22, 0.92), (24, 1.34, 0.98), (55, 1.50, 0.92), (6, 2.14, 0.76), (38, 2.28, 0.80))):
            a = rad(th); c = V((sx * (0.10 + rr * math.cos(a)), 0.96 + (0.10 if i > 2 else 0), 2.10 + rr * math.sin(a))); R = _rotm((0, -sx * th, sx * (5 + 7 * (i > 2)))); d = 'd%s%d' % (nm, i)
            m.bone(d, c, 'wing' + nm); m.bone('s' + d, c + V((0, -0.1, -0.10 * s)), d); DW.append((d, R @ V((0, -1, 0)), i, sx))
            col = mix(CAB, C('#e0a040'), 0.35 * (i % 2)) if i < 3 else mix(CAB, CABD, 0.25)
            m.part('lich_cabinet', {'enamel': (mix(CABD, col, 0.55), 'paint_worn', 'wing' + nm), 'front': (col, 'paint_worn', d), 'dark': (DARKM, 'paint_worn', d), 'brass': (GOLDC, 'paint_worn', d)}, d, at=c, rot=R, s=s, thr=35, sub=0.5)
            lp = c + R @ V((0, -0.465, 0.10)) * s; m.box(lp, (0.36 * s, 0.012, 0.125 * s), PAPER, d, rot=R, mat='paper'); m.text(LAB[(1 - sx) // 2][i], lp + R @ V((0, -0.012, 0)), R @ _rotm((90, 0, 0)), 0.10 * s, INK, d, mat='paper', font_w=2)
            for k in range(3):                                                  # folders, and what is kept in them
                q = c + R @ V((0.04 * (k - 1), -0.24 + 0.20 * k, 0.02 + 0.03 * (k % 2))) * s; m.box(q, (0.70 * s, 0.03, 0.34 * s), (PAPERD, PAPER, C('#8fc0a0'))[k], d, rot=R @ _rotm((8, 0, 0)), mat='paper'); m.box(q + R @ V((0.2 * (k - 1), 0, 0.18)) * s, (0.18 * s, 0.03, 0.06 * s), (RED_, GOLDC, VIS)[k], d, rot=R @ _rotm((8, 0, 0)), mat='paper')
            for k in range(3):
                q = c + R @ V((-0.24 + 0.24 * k, -0.14 + 0.05 * (k % 2), -0.02)) * s; m.lathe([(0, -0.10), (0.075, -0.04), (0.085, 0.03), (0.045, 0.13), (0, 0.24 + 0.05 * (k % 2))], GLOW, 's' + d, base=q, axis=R @ V((0.1 * (k - 1), 0, 1)), n=6, thr=180, mat='glow')
        m.rope([V((sx * 0.5, 0.98, 1.75)), V((sx * 1.0, 1.24, 2.1)), V((sx * 1.6, 1.36, 2.75)), V((sx * 1.9, 1.30, 3.3))], [0.09, 0.08, 0.07, 0.04], BND, w='wing' + nm, mat='bone', n=6, sub=2)      # the wing bone behind it all
        m.rope([V((sx * 0.5, 0.98, 1.95)), V((sx * 1.2, 1.26, 2.0)), V((sx * 2.2, 1.34, 2.25))], [0.08, 0.07, 0.04], BND, w='wing' + nm, mat='bone', n=6, sub=2)

    # ---- the time clock: one minute to five
    onc = lambda x, y, z=0.0: CC + CM @ V((x, y, z))
    m.lathe([(0, -0.16), (0.66, -0.16), (0.76, -0.08), (0.78, 0.06), (0.72, 0.13), (0.63, 0.12), (0.62, 0.05), (0, 0.05)], GOLDC, 'clock', base=CC, axis=CM @ V((0, 0, 1)), n=26, thr=40, mat='paint_worn')
    m.lathe([(0.625, 0.055), (0.60, 0.075), (0, 0.075)], PAPER, 'clock', base=CC, axis=CM @ V((0, 0, 1)), n=24, thr=40, mat='paper')
    for k in range(12):
        a = math.tau * k / 12; m.box(onc(0.50 * math.sin(a), 0.50 * math.cos(a), 0.08), (0.035 if k % 3 else 0.065, 0.13 if k % 3 else 0.17, 0.02), INK, 'clock', rot=CM @ _rotm((0, 0, -math.degrees(a))), mat='paper')
    a5 = -360 * (4 + 59 / 60) / 12; H_ = CM @ _rotm((0, 0, a5)); m.fin([CC + H_ @ V(q) for q in ((-0.045, -0.08, 0.10), (0.045, -0.08, 0.10), (0.055, 0.20, 0.10), (0, 0.33, 0.10), (-0.055, 0.20, 0.10))], 0.03, INK, 'clock', mat='paper')
    M_ = CM @ _rotm((0, 0, -360 * 59 / 60)); m.fin([CC + M_ @ V(q) for q in ((-0.032, -0.10, 0.14), (0.032, -0.10, 0.14), (0.042, 0.34, 0.14), (0, 0.52, 0.14), (-0.042, 0.34, 0.14))], 0.03, RED_, 'mhand', mat='paper'); m.cyl(onc(0, 0, 0.08), onc(0, 0, 0.18), 0.05, GOLDC, 'mhand', n=8, mat='paint_worn')
    for sx in (1, -1):                                                         # its two bells, and the skulls that hold them
        b = onc(sx * 0.46, 0.80, -0.02); m.lathe([(0.0, 0.0), (0.21, 0.0), (0.20, 0.09), (0.12, 0.19), (0, 0.22)], GOLDC, 'clock', base=b, axis=CM @ V((sx * 0.5, 1, 0)), n=11, thr=60, mat='paint_worn')
    m.rope([onc(0, 0.76, 0), onc(0, 0.98, 0.0)], [0.035, 0.03], DARKM, w='clock', mat='paint_worn', n=5, sub=1); m.ball(onc(0, 1.0, 0), 0.075, DARKM, 'clock', mat='paint_worn', sub=1)
    m.rope([V((0, 0.98, 3.2)), V((0, 1.08, 3.6)), CC - CM @ V((0, 0, 0.12))], [0.09, 0.075, 0.09], GOLDC, w='chair', mat='paint_worn', n=7, sub=2)
    m.slab(onc(0, -0.88, 0.02), (0.74, 0.17, 0.05), RED_, 'clock', rot=CM, bevel=0.015, sub=0, mat='paper'); m.text('LATE SHIFT', onc(0, -0.88, 0.055), CM, 0.095, PAPER, 'clock', mat='paper', font_w=2)

    # ---- the clerk
    skin = lambda p: mix(BN, BND, 0.6 * smooth(0.15, 0.6, nz(p, 2.6, 8)) + 0.15 * smooth(0.0, -0.4, (p.z - SK.z)))
    sk = [m.ell(SK, SR, BN, 'head', rot=S.rot, sub=3, fuse='sk', mat='bone'), m.ell(S.at(0, -20, -0.10)[0], (0.34, 0.26, 0.24), BN, 'head', fuse='sk', mat='bone')]
    for sx in (1, -1):
        sk += [m.tube([S.at(sx * 6, 22, 0.0)[0], S.at(sx * 26, 27, 0.05)[0], S.at(sx * 50, 14, 0.03)[0]], [0.09, 0.10, 0.08], BN, 'head', fuse='sk', mat='bone'), m.ell(S.at(sx * 42, -14, 0.0)[0], (0.17, 0.15, 0.12), BN, 'head', fuse='sk', mat='bone'), m.cap(S.at(sx * 46, -14, 0.0)[0], S.at(sx * 80, -4, 0.0)[0], 0.09, 0.06, BN, 'head', fuse='sk', mat='bone')]
    m.shade(sk, skin); noseP = S.at(0, -4, 0.02)[0]
    def carve(p, n):
        d = 0.008 * nz(p, 8, 3)
        for sx in (1, -1):
            q = p - S.at(sx * 25, 6)[0]; d -= 0.24 * (1 - smooth(0.13, 0.28, math.sqrt(q.x ** 2 * 0.9 + q.z ** 2 * 1.2 + q.y ** 2 * 0.3)))
            q = p - S.at(sx * 72, 18)[0]; d -= 0.05 * (1 - smooth(0.05, 0.25, q.length))
        q = p - noseP; d -= 0.12 * (1 - smooth(0.03, 0.11, math.sqrt((q.x * (1.3 + 3 * max(0, q.z + 0.05))) ** 2 + (q.z * 0.8) ** 2 + (q.y * 0.4) ** 2)))
        return d
    m.disp('sk', carve); m.voxel.update({'sk': 0.024, 'a': 0.045, 'sl': 0.022, 'jw': 0.022}); m.share['sk'] = 2300
    for sx in (1, -1):
        m.paint(S.at(sx * 25, 6, -0.08)[0], (0.28, 0.33, 0.26), (SOCK, 'sk'), 1.0, hard=0.66)
    m.paint(noseP, (0.09, 0.14, 0.12), (SOCK, 'sk'), 1.0, hard=0.6)
    jw = [m.tube([S.at(sx * az, -40 + 0.006 * az * az, 0.06)[0] for sx, az in ((-1, 66), (-1, 44), (-1, 20), (1, 0), (1, 20), (1, 44), (1, 66))], [0.05, 0.075, 0.10, 0.12, 0.10, 0.075, 0.05], BN, 'jaw', fuse='jw', mat='bone')]
    m.shade(jw, skin); m.share['jw'] = 420
    for i in range(10):
        az = -31 + 62 * i / 9; p, n = S.at(az, -28, 0.10); M = basis(n, V((1, 0, 0))); m.box(p, (0.062, 0.12, 0.05), BNL, 'head', rot=M, bevel=0.014, mat='bone')
        if i not in (3, 8):
            p, n = S.at(az * 0.95, -37, 0.15); m.box(p, (0.058, 0.10, 0.05), BNL if i != 6 else GOLDC, 'jaw', rot=basis(n, V((1, 0, 0))), bevel=0.014, mat='bone')
    for sx, nm in ((1, 'L'), (-1, 'R')):
        p, n = S.at(sx * 25, 5, -0.13); m.ball(p, (0.155, 0.12, 0.155), GLOW, 'eye' + nm, mat='glow', sub=2)
        m.lathe([(0.235, 0.115), (0.21, 0.165), (0.14, 0.215), (0, 0.24)], BN, 'lid' + nm, base=S.at(sx * 25, 6, -0.10)[0], axis=(n * -0.02 + V((sx * -0.32, -0.12, 1))), n=12, thr=180, mat='bone')              # lids: he has seen every customer there is
        m.rope([S.at(sx * 13, -7, 0.02)[0], S.at(sx * 27, -13, 0.035)[0], S.at(sx * 40, -5, 0.02)[0]], [0.008, 0.026, 0.008], BND, w='head', mat='bone', n=4, sub=2)      # bags
        m.rope([S.at(sx * 9, 26, 0.09)[0], S.at(sx * 26, 33, 0.13)[0], S.at(sx * 47, 20, 0.10)[0]], [0.02, 0.045, 0.012], PAPER, w='head', mat='cloth', n=5, sub=2)
    # eyeshade, pushed up; a pencil through where the ear was
    m.torus(S.c + S.R @ V((0, 0, 0.31)), 0.60, 0.06, INK, 'head', rot=S.rot, mat='leather', n=20, m=5)
    def visor(u, v):
        a = rad(-80 + 160 * u); r = 0.62 + 0.22 * v * math.cos(a) ** 0.5 if math.cos(a) > 0 else 0.62; return S.c + S.R @ V((r * math.sin(a), -r * math.cos(a) * 1.02, 0.33 + 0.50 * v * math.cos(a) - 0.05 * math.sin(a) ** 2 * v))
    m.sheet(visor, 14, 3, 0.03, lambda u, v: VIS if v < 0.9 else GOLDC, mat='paint_worn', bone='head')
    p0 = S.at(-84, 10, 0.06)[0]; m.cyl(p0 + V((0, 0.30, 0.10)), p0 + V((0, -0.34, -0.06)), 0.032, GOLDC, 'head', n=6, mat='paint_worn'); m.cone(p0 + V((0, -0.34, -0.06)), p0 + V((0, -0.46, -0.09)), 0.032, 0.004, INK, 'head', n=6, mat='paint_worn'); m.cyl(p0 + V((0, 0.30, 0.10)), p0 + V((0, 0.37, 0.117)), 0.036, PINK, 'head', n=6, mat='paint_worn')
    for i in range(9):                                                          # what hair he has left
        az = 100 + 160 * i / 8; p, n = S.at(az, 4, -0.03); L = 0.55 + 0.2 * (i % 3); m.rope([p, p + n * 0.10 + V((0, 0, -L * 0.45)), p + n * 0.07 + V((0.04 * (i % 2), 0, -L))], [0.05, 0.045, 0.008], PAPER, w=chain([(p, 'head'), (p + V((0, 0, -0.7)), 'chest')]), mat='cloth', n=4, sub=2)
    # neck, ribs, tie
    for i in range(4):
        p = V((0, 0.06 - 0.055 * i, 2.36 + 0.115 * i)); m.lathe([(0.07, -0.04), (0.105, -0.01), (0.105, 0.03), (0.07, 0.055)], BN, 'chest' if i < 2 else 'head', base=p, axis=(0, -0.45, 1), n=8, thr=60, mat='bone')
    for i in range(4):
        z = 2.22 - 0.145 * i; m.shade(m.rope([V((0.34 * math.sin(rad(a)), 0.02 - 0.36 * math.cos(rad(a)), z - 0.05 * math.cos(rad(a)))) for a in (-80, -50, -18, 0, 18, 50, 80)], [0.035, 0.045, 0.045, 0.05, 0.045, 0.045, 0.035], BN, w='chest', mat='bone', n=6, sub=1), skin)
    m.rope([V((0, -0.345, 2.24)), V((0, -0.35, 1.70))], [0.06, 0.045], BNL, w='chest', mat='bone', n=6, sub=1)
    m.shade(m.ell((0, 0.10, 1.98), (0.32, 0.28, 0.42), SOCK, 'chest', fuse='in', mat='cloth'), lambda p: SOCK); m.share['in'] = 160
    T0 = V((0.02, -0.42, 2.17)); m.slab(T0, (0.17, 0.10, 0.13), RED_, 'tie', rot=(0, 10, 0), bevel=0.03, sub=0, mat='cloth'); m.fin([T0 + V(q) for q in ((-0.06, -0.02, -0.05), (0.07, -0.02, -0.05), (0.14, -0.08, -0.48), (0.05, -0.10, -0.62), (-0.07, -0.08, -0.50))], 0.045, RED_, 'tie', mat='cloth')
    for z in (0.18, 0.36):
        m.fin([T0 + V(q) for q in ((-0.063 - z * 0.03, -0.055 - z * 0.12, -0.05 - z), (0.075 + z * 0.14, -0.055 - z * 0.12, 0.02 - z), (0.082 + z * 0.14, -0.06 - z * 0.12, -0.05 - z), (-0.066 - z * 0.03, -0.06 - z * 0.12, -0.12 - z))], 0.03, GOLDC, 'tie', mat='cloth')
    # the gown: mantle and sleeves (one skin), collar, skirt over the knees
    def cloth(p):
        f = 0.5 + 0.5 * math.sin(math.atan2(p.x, -(p.y - 0.1)) * 17 + 2 * nz(p, 1.4)); return mix(mix(ROBED, ROBE, 0.35 + 0.65 * f), ROBEL, 0.5 * smooth(0.1, 0.6, nz(p, 1.5, 7)))
    a_ = [m.ell((0, 0.20, 2.02), (0.60, 0.36, 0.52), ROBE, 'chest', mat='cloth'), m.ell((0, 0.10, 1.48), (0.62, 0.42, 0.40), ROBE, 'body', mat='cloth')]
    for sx, nm in ((1, 'L'), (-1, 'R')):
        a_ += [m.ell(SH[sx] + V((sx * -0.02, 0, 0.02)), (0.33, 0.31, 0.28), ROBE, 'arm' + nm, mat='cloth'), m.cap((sx * 0.30, -0.24, 2.36), (sx * 0.36, -0.30, 1.62), 0.13, 0.17, ROBE, 'chest', mat='cloth'),
               m.tube([SH[sx], SH[sx].lerp(EL[sx], 0.55), EL[sx], EL[sx].lerp(WR[sx], 0.45), EL[sx].lerp(WR[sx], 0.80)], [0.24, 0.25, 0.28, 0.32, 0.38], ROBE, bones=['arm' + nm, 'arm' + nm, 'fore' + nm, 'fore' + nm], mat='cloth'),
               m.cap(EL[sx].lerp(WR[sx], 0.55) + V((0, 0.02, -0.10)), EL[sx].lerp(WR[sx], 0.72) + V((sx * 0.02, 0.05, -0.52)), 0.26, 0.10, ROBE, 'fore' + nm, mat='cloth')]
    for sx in (1, -1):
        a_ += [m.tube([(sx * 0.26, 0.0, 1.42), (sx * 0.34, -0.55, 1.50), (sx * 0.35, -1.02, 1.42)], [0.27, 0.26, 0.22], ROBE, 'body', mat='cloth')]
    m.shade(a_, cloth); m.disp('a', lambda p, n: 0.020 * math.sin(math.atan2(p.x, -(p.y - 0.1)) * 17 + 2 * nz(p, 1.4)) + 0.02 * nz(p, 3.5, 2)); m.share['a'] = 3200
    for sx, nm in ((1, 'L'), (-1, 'R')):                                          # gold cuffs, black inside
        q = EL[sx].lerp(WR[sx], 0.86); ax = (WR[sx] - EL[sx]).normalized(); m.lathe([(0.28, -0.02), (0.41, -0.05), (0.44, 0.03), (0.40, 0.09), (0.30, 0.04), (0.10, -0.06), (0, -0.06)], GOLDC, 'fore' + nm, base=q, axis=ax, n=14, thr=60, mat='cloth')
        m.lathe([(0.30, 0.055), (0.12, 0.0), (0, 0.0)], SOCK, 'fore' + nm, base=q, axis=ax, n=12, thr=60, mat='cloth')
        m.torus(SH[sx].lerp(EL[sx], 0.62), 0.27, 0.045, RED_, 'arm' + nm, rot=_align(EL[sx] - SH[sx]), mat='cloth', n=12, m=5)      # sleeve garters
    def collar(u, v):
        a = rad(52 + 256 * u); r = 0.42 + 0.44 * v; h = 0.95 * max(0.0, -math.cos(a)) ** 0.7 + 0.12; return V((r * math.sin(a) * 1.12, 0.14 - r * math.cos(a), 2.28 + h * v + 0.05 * math.sin(u * math.pi * 14) * v))
    m.sheet(collar, 28, 4, 0.05, lambda u, v: GOLDC if v > 0.9 else mix(ROBED, ROBEL, 0.5 + 0.5 * math.sin(u * math.pi * 14)), mat='cloth', bone='chest')
    RW = chain([((0, -0.3, 1.7), 'body'), (m.bones['robe1'][0], 'robe1'), (m.bones['robe2'][0], 'robe2'), ((0, -1.4, 0.3), 'robe2')])
    prof = [(0.05, 1.72), (-0.45, 1.80), (-0.95, 1.70), (-1.26, 1.44), (-1.30, 1.00), (-1.34, 0.52)]
    def skirt(u, v):
        x = v * 5; i = min(4, int(x)); f = x - i; y = prof[i][0] + (prof[i + 1][0] - prof[i][0]) * f; z = prof[i][1] + (prof[i + 1][1] - prof[i][1]) * f; s = u * 2 - 1; w = 0.58 + 0.34 * v
        return V((s * w, y + 0.05 * math.sin(u * 21) * v + 0.34 * s ** 4 * v, z - (0.42 * abs(s) ** 5) * (1 - v) + 0.045 * math.sin(u * 21 + 1) + (0.09 * math.sin(u * 47) if v > 0.95 else 0)))
    m.skin(m.sheet(skirt, 26, 12, 0.05, lambda u, v: GOLDC if (v > 0.93 or abs(u * 2 - 1) > 0.95) else mix(mix(ROBED, ROBE, 0.6 + 0.4 * math.sin(u * 21 + 1)), ROBEL, 0.25), mat='cloth', bone='body'), RW)
    # the day's receipts: a tongue of paper out of his lap, across the floor
    CW = chain([((0, -0.6, 1.8), 'body'), (m.bones['rc1'][0], 'rc1'), (m.bones['rc2'][0], 'rc2'), ((0, -2.6, 0.05), 'rc2')])
    rp = [V(q) for q in ((0.30, -0.44, 1.84), (0.26, -0.95, 1.82), (0.12, -1.34, 1.50), (-0.02, -1.42, 0.95), (0.03, -1.52, 0.38), (0.10, -1.80, 0.07), (0.02, -2.20, 0.11), (-0.14, -2.55, 0.05), (-0.20, -2.80, 0.18), (-0.18, -2.70, 0.30))]; rs = crpath(rp, 3)
    def rec(u, v):
        x = v * (len(rs) - 1); i = min(len(rs) - 2, int(x)); f = x - i; p = rs[i].lerp(rs[i + 1], f); return p + V(((u - 0.5) * 0.50, 0, 0.02 * math.sin(v * 40)))
    m.skin(m.sheet(rec, 2, 27, 0.022, lambda u, v: mix(PAPER, PAPERD, 0.25 + 0.25 * math.sin(v * 31)), mat='paper', bone='rc1'), CW)
    for k in range(17):
        v = 0.10 + 0.045 * k; p = V(rec(0.5, v)); t_ = (V(rec(0.5, v + 0.01)) - p).normalized(); n = t_.cross(V((-1, 0, 0))).normalized(); n = n if n.y < 0 or n.z > 0 else -n; w = (0.34, 0.22, 0.38, 0.28)[k % 4]
        m.skin(m.box(p + n * 0.022 + V((-0.19 + w / 2, 0, 0)), (w, 0.045, 0.014), INK if k % 5 != 4 else RED_, 'rc1', rot=basis(n, V((1, 0, 0))), mat='paper'), CW)
    # HELLO MY NAME IS: still a trainee
    bp = V((-0.40, -0.74, 1.88)); BM = _rotm((56, 0, -8)); m.slab(bp, (0.68, 0.46, 0.035), PAPER, 'chest', rot=BM, bevel=0.012, sub=0, mat='paper'); m.slab(bp + BM @ V((0, 0.135, 0.012)), (0.68, 0.19, 0.03), RED_, 'chest', rot=BM, bevel=0.0, sub=0, mat='paper')
    m.text('OSRIC', bp + BM @ V((0, 0.135, 0.032)), BM, 0.125, PAPER, 'chest', mat='paper', font_w=2); m.text('TRAINEE', bp + BM @ V((0, -0.08, 0.022)), BM, 0.13, INK, 'chest', mat='paper', font_w=2.4)

    # ---- hands
    def hand(w, d, up, bone, curl, s=1.0):
        """Skeleton hand: wrist at w, fingers along d, back of the hand toward up."""
        d = V(d).normalized(); up = V(up); sd = d.cross(up).normalized(); up = sd.cross(d).normalized(); m.slab(w + d * 0.12 * s, (0.24 * s, 0.24 * s, 0.09 * s), BN, bone, rot=Matrix((sd, d, up)).transposed(), bevel=0.03 * s, sub=0, mat='bone')
        for j in range(5):
            th = j == 4; x = (-0.10 + 0.068 * j) * s if not th else 0.12 * s; p = w + d * ((0.24 if not th else 0.10) * s) + sd * x; a = 0.0; dr = (d + sd * ((j - 1.5) * 0.10 if not th else 0.9)).normalized()
            for q in range(3 if not th else 2):
                a += curl; e = p + (dr * math.cos(rad(a)) - up * math.sin(rad(a))) * (0.17, 0.14, 0.11)[q] * s; m.cone(p, e, 0.036 * s, 0.024 * s, BN, bone, n=5, mat='bone'); m.ball(p, 0.043 * s, BNL, bone, mat='bone', sub=1); p = e
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.rope([EL[sx].lerp(WR[sx], 0.6), WR[sx]], [0.07, 0.06], BN, w='fore' + nm, mat='bone', n=6, sub=1)
    hand(WR[1], (0.0, -0.75, 0.45), (0, 0.45, 0.75), 'handL', -16, 1.25)                # palm up, holding the fire he files with
    FB = WR[1] + V((0.0, -0.34, 0.44))
    for k, (r, h, dx, dy) in enumerate(((0.17, 0.62, 0, 0), (0.10, 0.42, 0.13, -0.05), (0.10, 0.36, -0.13, 0.03), (0.08, 0.30, 0.02, -0.14))):
        m.lathe([(0, -0.10), (r * 0.8, -0.04), (r, 0.06), (r * 0.62, h * 0.5), (r * 0.2, h * 0.82), (0, h)], GLOW, 'flame', base=FB + V((dx, dy, 0)), axis=(dx * 0.7, dy * 0.7, 1), n=7, thr=180, mat='glow')
    # the public address system: a long brass stand, the microphone, the curly lead
    sd = V((-0.10, -0.05, 1)).normalized(); s0 = WR[-1] + V((-0.02, -0.24, -0.02)); foot = s0 - sd * 1.50; topp = s0 + sd * 0.78
    hand(WR[-1], (0.10, -1, 0.0), (-1, 0, 0.0), 'handR', 34, 1.2)
    m.bone('staff', s0, 'handR'); m.cyl(foot, topp, 0.045, GOLDC, 'staff', n=8, mat='paint_worn'); m.lathe([(0, 0), (0.27, 0), (0.28, 0.05), (0.14, 0.10), (0.06, 0.18)], GOLDC, 'staff', base=foot, axis=sd, n=12, thr=50, mat='paint_worn')
    for q in (-0.62, 0.35):
        m.lathe([(0.045, -0.05), (0.085, -0.03), (0.085, 0.03), (0.045, 0.05)], DARKM, 'staff', base=s0 + sd * q, axis=sd, n=8, thr=60, mat='paint_worn')
    mq = topp + V((0.22, -0.16, 0.16)); m.rope([topp - sd * 0.03, topp + V((0.02, 0, 0.16)), topp + V((0.15, -0.09, 0.20)), mq], 0.04, CHROME, w='staff', mat='paint_worn', n=6, sub=3)
    MM = basis(V((0.45, -0.30, 0.75)).normalized(), V((1, 0, 0))); m.part('lich_mic', {'brass': (GOLDC, 'paint_worn'), 'dark': (DARKM, 'paint_worn'), 'chrome': (CHROME, 'paint_worn')}, 'staff', at=mq - MM @ V((0, 0, 0.06)), rot=MM, s=1.12, thr=40)
    cp = [foot + sd * 0.35, foot + V((-0.45, 0.35, 0.30)), V((-1.30, 0.55, 0.75)), V((-0.72, 0.72, 1.05))]; S_ = crpath(cp, 8); pts = []
    for i in range(len(S_) * 3):
        x = i / 3; j = min(len(S_) - 2, int(x)); c = S_[j].lerp(S_[j + 1], min(1, x - j)); a = i * math.tau / 5; pts.append(c + V((0.0, math.cos(a), math.sin(a))) * 0.075)
    m.skin(m._tube(pts, [0.022] * len(pts), INK, 'staff', None, 'paint_worn', 3, 1, 180), chain([(cp[0], 'staff'), (cp[1], 'staff'), (cp[3], 'chair')]))
    # the horn on the back of the chair
    hq = V((-0.86, 0.62, 3.42)); hd_ = V((-0.45, -0.75, 0.35)).normalized(); m.lathe([(0.05, 0), (0.09, 0.16), (0.16, 0.34), (0.30, 0.50), (0.40, 0.56), (0.36, 0.56), (0.14, 0.33), (0, 0.20)], GOLDC, 'chair', base=hq, axis=hd_, n=14, thr=60, mat='paint_worn'); m.rope([hq + hd_ * 0.05, hq + V((0.18, 0.18, -0.12)), V((-0.5, 0.92, 3.2))], 0.05, DARKM, w='chair', mat='paint_worn', n=6, sub=2)
    # bunny slippers
    for sx, nm in ((1, 'L'), (-1, 'R')):
        b = 'slip' + nm; c = m.bones[b][0] + V((0, -0.14, -0.10)); g = 'sl'
        m.rope([V((sx * 0.35, -1.02, 1.35)), c + V((0, 0.10, 0.12))], [0.06, 0.055], BN, w=b, mat='bone', n=6, sub=1)
        ps = [m.ell(c, (0.20, 0.36, 0.17), PINK, b, fuse=g, mat='cloth'), m.ell(c + V((0, -0.22, 0.08)), (0.20, 0.20, 0.17), PINK, b, fuse=g, mat='cloth'), m.torus(c + V((0, 0.14, 0.13)), 0.15, 0.07, PINK, b, mat='cloth', fuse=g, n=10, m=6)]
        for e in (1, -1):
            ps.append(m.tube([c + V((e * 0.08, -0.16, 0.18)), c + V((e * 0.15, -0.08, 0.40)), c + V((e * (0.26 if e == sx else 0.17), -0.14, 0.58 if e != sx else 0.42))], [0.055, 0.075, 0.04], PINK, b, fuse=g, mat='cloth'))
            m.ball(c + V((e * 0.085, -0.395, 0.14)), 0.03, INK, b, mat='cloth', sub=1)
        m.shade(ps, lambda p: mix(PINK, PINKD, 0.5 * smooth(0.0, 0.6, nz(p, 5)))); m.ball(c + V((0, -0.43, 0.08)), (0.035, 0.03, 0.028), PINKD, b, mat='cloth', sub=1); m.box(c + V((0, -0.41, 0.015)), (0.06, 0.03, 0.05), BNL, b, mat='bone')
    m.disp('sl', lambda p, n: 0.012 * nz(p, 16, 4)); m.share['sl'] = 1050
    # soul bolt, the rings of the announcement, loose files
    bo = m.bones['bolt'][0]; m.lathe([(0, 0.35), (0.17, 0.12), (0.22, -0.08), (0.17, -0.35), (0.09, -0.8), (0, -1.3)], GLOW, 'bolt', base=bo, axis=(0, -1, -0.12), n=9, thr=180, mat='glow')
    for k in range(5):
        a = k * 2.4; m.lathe([(0, 0.18), (0.06, 0.0), (0, -0.45)], GLOW, 'bolt', base=bo + V((0.30 * math.cos(a), 0.15 * k - 0.1, 0.30 * math.sin(a))), axis=(0, -1, -0.12), n=5, thr=180, mat='glow')
    RM = basis(V((0.30, -0.80, 0.45)), V((1, 0, 0)))
    for nm in ('ring1', 'ring2'):
        m.torus(m.bones[nm][0], 0.36, 0.028, GLOW, nm, rot=RM, mat='glow', n=18, m=4)
    for nm, o in (('pa', 0.0), ('pb', 1.6)):
        for i in range(3):
            a = o + math.tau * i / 3; c = V((1.75 * math.sin(a), 0.1 - 1.55 * math.cos(a), 1.25 + 0.55 * i + 0.2 * o)); R = _rotm((60 + 20 * i, 25 * math.sin(a * 3), math.degrees(a))); m.sheet(lambda u, v, c=c, R=R: c + R @ V(((u - 0.5) * 0.30, (v - 0.5) * 0.40, 0.05 * math.sin(u * 3 + v * 2))), 2, 2, 0.018, PAPER, mat='paper', bone=nm)
            for q in range(3):
                m.box(c + R @ V((-0.02, 0.09 - 0.08 * q, 0.055)), (0.18, 0.025, 0.012), INK, nm, rot=R, mat='paper')

    # ---- animation
    TINY = 0.001
    def draw(fn):                                                               # fn(i, side) -> metres each drawer is pulled out
        p = {}
        for d, ax, i, sx in DW:
            x = fn(i, sx); p[d] = P(loc=(ax.x * x, ax.y * x, ax.z * x))
        return p
    def files(t, s=1.0, z=0.0, spin=1.0):
        return {'pa': P(loc=(0, 0, 0.10 * sn(t) + z), rot=(0, 0, 120 * spin * t), s=s), 'pb': P(loc=(0, 0, 0.10 * sn(t, 0.5) + z), rot=(0, 0, 120 * spin * t), s=s)}
    fl = lambda t, s: P(s=(s * (1 + 0.06 * sn(t * 6)), s * (1 + 0.06 * sn(t * 6, 0.3)), s * (1 + 0.16 * sn(t * 7, 0.1))))
    off = {'bolt': P(s=TINY), 'ring1': P(s=TINY), 'ring2': P(s=TINY)}

    def idle(t):                                                                # he sighs; a drawer creeps open; he looks at it until it shuts
        br = sn(t); o = seg(t, 0.22, 0.50) * (1 - seg(t, 0.66, 0.70)); lk = seg(t, 0.36, 0.48) * (1 - seg(t, 0.74, 0.86)); shut = bump(t, 0.68, 0.71, 0.80); tick = bump(t % 0.25 * 4, 0.0, 0.10, 0.3)
        p = {'chair': P(rot=(0, 0, 4 * sn(t, 0.1))), 'body': P(rot=(1.0 * br, 0, 0)), 'chest': P(rot=(1 + 2.5 * sn(t, 0.05), 1.5 * sn(t, 0.3), 5 * lk), s=(1 + 0.012 * br, 1 + 0.02 * br, 1)), 'head': P(rot=(1 + 4 * sn(t, 0.08) - 5 * lk, 7 * lk, 24 * lk)), 'jaw': P(rot=(4 + 5 * max(0, sn(t, 0.0)), 0, 0)),
             'lidL': P(rot=(-13 + 4 * sn(t, 0.2) - 12 * lk, 0, 0)), 'lidR': P(rot=(-9 + 4 * sn(t, 0.2) - 12 * lk, 0, 0)), 'clock': P(rot=(0, 0.8 * tick, 0)), 'mhand': P(rot=(0, 5 * tick * 0.5, 0)), 'tie': P(rot=(2 * sn(t, 0.2), 3 * sn(t, 0.4), 0)),
             'armL': P(rot=(2 * sn(t, 0.2), -2 * br, 0)), 'foreL': P(rot=(4 * sn(t, 0.3), 0, 0)), 'handL': P(rot=(5 * sn(t, 0.4), 4 * sn(t, 0.1), 0)), 'flame': fl(t, 1.0), 'armR': P(rot=(1.5 * sn(t, 0.6), 1.5 * br, 0)), 'handR': P(rot=(2 * sn(t, 0.5), 0, 0)),
             'wingL': P(rot=(0, -1.5 * sn(t, 0.1) + 2 * shut, 1.5 * sn(t, 0.2))), 'wingR': P(rot=(0, 1.5 * sn(t, 0.1), -1.5 * sn(t, 0.2))), 'slipL': P(rot=(10 * sn(t * 2, 0.1), 0, 3 * br)), 'slipR': P(rot=(8 * sn(t * 2, 0.6), 0, 0)), 'robe1': P(rot=(2 * sn(t, 0.3), 0, 0)), 'robe2': P(rot=(4 * sn(t, 0.2), 0, 0)), 'rc1': P(rot=(1.5 * sn(t, 0.4), 0, 0))}
        return merge(p, draw(lambda i, sx: 0.40 * o if (i, sx) == (1, 1) else 0.03 * max(0, sn(t, i * 0.21 + sx * 0.1))), files(t), off)

    def move(t):                                                                 # he does not get up: two kicks and a coast
        k = bump(t, 0.02, 0.14, 0.42) + bump(t, 0.52, 0.64, 0.92)
        p = {'star': P(rot=(0, 0, 14 * sn(t, 0.2))), 'chair': P(loc=(0, 0, 0.015 * abs(sn(t * 4))), rot=(5 + 3 * sn(t * 2, 0.2), 3 * sn(t), -10 * sn(t, 0.15))), 'chest': P(rot=(7 - 9 * k, 4 * sn(t, 0.2), 0)), 'head': P(rot=(-3 + 7 * k, 0, 6 * sn(t, 0.1))), 'jaw': P(rot=(4, 0, 0)), 'clock': P(rot=(3 * sn(t * 2, 0.3), 3 * sn(t, 0.1), 0)), 'tie': P(rot=(12 * sn(t * 2, 0.4), 0, 0)),
             'slipL': P(loc=(0, -0.10 * k, -0.05 * k), rot=(-26 * k + 6, 0, 0)), 'slipR': P(loc=(0, 0.16 * k, -0.03 * k), rot=(24 * k, 0, 0)), 'armR': P(rot=(-10 + 22 * k, 0, 0)), 'armL': P(rot=(-6 * sn(t * 2, 0.2), -4, 0)), 'flame': fl(t, 1.0), 'robe1': P(rot=(8 * sn(t * 2, 0.4), 0, 0)), 'robe2': P(rot=(14 * sn(t * 2, 0.3), 0, 0)), 'rc1': P(rot=(9 + 6 * sn(t * 2, 0.35), 0, 0)), 'rc2': P(rot=(8 * sn(t * 2, 0.2), 0, 6 * sn(t))),
             'wingL': P(rot=(0, 3 * sn(t * 2, 0.1), 5 + 3 * sn(t, 0.2))), 'wingR': P(rot=(0, -3 * sn(t * 2, 0.1), -5 - 3 * sn(t, 0.7)))}
        return merge(p, draw(lambda i, sx: 0.09 * max(0, sn(t * 2, i * 0.27 + sx * 0.2))), files(t), off)

    def attack(t):                                                               # every drawer at once, and the file goes out
        w = seg(t, 0.0, 0.25) * (1 - seg(t, 0.31, 0.42)); k = seg(t, 0.31, 0.42) * (1 - seg(t, 0.62, 1.0)); j = bump(t, 0.40, 0.46, 0.66); f = seg(t, 0.03, 0.26) * (1 - seg(t, 0.62, 0.95)); fly = seg(t, 0.38, 0.62)
        p = {'chair': P(loc=(0, 0.14 * w - 0.06 * k, 0), rot=(-11 * w + 9 * k, 0, 26 * w - 20 * k)), 'chest': P(rot=(-12 * w + 16 * k, 0, 12 * w - 14 * k)), 'head': P(rot=(4 * w - 9 * k, 0, -22 * w + 16 * k)), 'jaw': P(rot=(8 * w + 34 * k, 0, 0)), 'lidL': P(rot=(-26 * f, 0, 0)), 'lidR': P(rot=(-26 * f, 0, 0)), 'eyeL': P(s=1 + 0.5 * f), 'eyeR': P(s=1 + 0.5 * f),
             'armL': P(rot=(44 * w - 52 * k, -34 * w + 6 * k, 0)), 'foreL': P(rot=(-60 * w + 26 * k, 0, 0)), 'handL': P(rot=(-24 * w + 62 * k, 0, 0)), 'flame': P(s=1 + 1.0 * w - 0.75 * k), 'armR': P(rot=(12 * w - 18 * k, 10 * w, 0)), 'handR': P(rot=(-12 * w + 16 * k, 0, 0)), 'tie': P(rot=(24 * w - 46 * j, 0, 0)), 'clock': P(rot=(-8 * w + 10 * j, 0, 0)), 'mhand': P(rot=(0, 14 * sn(t * 6) * f, 0)),
             'wingL': P(rot=(0, -12 * w + 8 * j, 16 * w - 12 * k)), 'wingR': P(rot=(0, 12 * w - 8 * j, -16 * w + 12 * k)), 'slipL': P(rot=(-30 * w + 30 * j, 0, 0)), 'slipR': P(rot=(-24 * w + 34 * j, 0, 0)), 'robe1': P(rot=(-6 * w + 14 * j, 0, 0)), 'robe2': P(rot=(-10 * w + 22 * j, 0, 0)), 'rc1': P(rot=(16 * j, 0, 0)),
             'bolt': P(loc=(-0.45 * fly, 0.35 - 1.75 * fly, 0.12 - 0.55 * fly), s=max(TINY, 1.35 * bump(t, 0.34, 0.45, 0.72))), 'ring1': P(s=TINY), 'ring2': P(s=TINY)}
        return merge(p, draw(lambda i, sx: 0.46 * f * (1 - 0.10 * (i % 3)) + 0.05 * j), {'pa': P(loc=(0, -0.5 * j, 0.25 * j), rot=(0, 0, 90 * f), s=1 + 0.5 * j), 'pb': P(loc=(0, -0.3 * j, 0.4 * j), rot=(0, 0, -90 * f), s=1 + 0.5 * j)})

    def hit(t):
        k = bump(t, 0.0, 0.22, 1.0); r = sn(t * 3) * (1 - t)
        p = {'chair': P(loc=(0, 0.14 * k, 0), rot=(-9 * k, 0, 16 * r)), 'chest': P(rot=(-12 * k, 0, 0)), 'head': P(rot=(-14 * k, 10 * k, 8 * r)), 'jaw': P(rot=(26 * k, 6 * k, 0)), 'lidL': P(rot=(-20 * k, 0, 0)), 'lidR': P(rot=(-20 * k, 0, 0)), 'eyeL': P(s=1 - 0.4 * k), 'eyeR': P(s=1 - 0.4 * k), 'flame': P(s=1 - 0.5 * k), 'armL': P(rot=(-24 * k, -18 * k, 0)), 'armR': P(rot=(-10 * k, 8 * k, 0)), 'tie': P(rot=(-34 * k, 0, 0)),
             'clock': P(rot=(7 * r, 8 * r, 0)), 'wingL': P(rot=(0, 6 * r, 8 * k)), 'wingR': P(rot=(0, -6 * r, -8 * k)), 'slipL': P(rot=(-34 * k, 0, 0)), 'slipR': P(rot=(-26 * k, 0, 0)), 'robe2': P(rot=(-12 * k, 0, 0)), 'rc1': P(rot=(10 * k, 0, 0))}
        return merge(p, draw(lambda i, sx: 0.16 * k * (1 if (i + sx) % 2 else 0.4)), files(0, 1 + 0.2 * k, 0.1 * k), off)

    def cast(t):
        """The closing announcement: he leans into the microphone and the horn does the rest."""
        sh = sn(t * 5); q = sn(t); u1 = t * 2 % 1.0; u2 = (t * 2 + 0.5) % 1.0
        ring = lambda u: P(loc=(0.45 * u, -1.5 * u, 0.55 * u), s=max(TINY, (0.6 + 2.6 * u) * smooth(0, 0.12, u) * (1 - smooth(0.7, 1.0, u))))
        p = {'chair': P(rot=(3, 0, 3 * q)), 'chest': P(rot=(9 + q, 0, -14)), 'head': P(rot=(3 + 2 * sh, 0, -14)), 'jaw': P(rot=(18 + 13 * sn(t * 6), 0, 0)), 'lidL': P(rot=(-14, 0, 0)), 'lidR': P(rot=(-6, 0, 0)), 'eyeL': P(s=1.3 + 0.08 * sh), 'eyeR': P(s=1.3 + 0.08 * sh), 'armR': P(rot=(-12, -14, 0)), 'foreR': P(rot=(-14 + 2 * q, 0, 10)), 'handR': P(rot=(10, 6, 0)), 'armL': P(rot=(-30 + 6 * sn(t * 2), -30, 0)), 'foreL': P(rot=(-22 + 8 * sn(t * 2, 0.2), 0, 0)), 'flame': fl(t, 1.5),
             'clock': P(rot=(0, 2 * sn(t * 10), 0)), 'mhand': P(rot=(0, 6 * sn(t * 10), 0)), 'wingL': P(rot=(0, -4 + 2 * sh, 6)), 'wingR': P(rot=(0, 4 - 2 * sh, -6)), 'slipL': P(rot=(16 * sn(t * 4), 0, 0)), 'slipR': P(rot=(-16 * sn(t * 4), 0, 0)), 'ring1': ring(u1), 'ring2': ring(u2), 'bolt': P(s=TINY)}
        return merge(p, draw(lambda i, sx: 0.20 + 0.14 * sn(t * 2, i * 0.2 + sx * 0.25)), files(t, 1.15, 0.25))

    def rage(t):                                                                  # overtime
        sh = sn(t * 5)
        return merge(idle(t), {'chest': P(rot=(4, 1.3 * sh, 0)), 'head': P(rot=(-7, 0, 1.5 * sh)), 'jaw': P(rot=(13 + 4 * sh, 0, 0)), 'lidL': P(rot=(-28, 0, 0)), 'lidR': P(rot=(-20, 0, 0)), 'eyeL': P(s=1.45), 'eyeR': P(s=1.45), 'flame': P(s=1.4), 'clock': P(rot=(0, 2.5 * sh, 0)), 'mhand': P(rot=(0, 8 * sn(t * 6), 0))}, draw(lambda i, sx: 0.22 + 0.10 * sn(t * 3, i * 0.23 + sx * 0.3)))

    # death: the minute hand moves. Five o'clock. Every soul on file is let out, he breathes out for the first time since the First Market,
    # and there is nobody in the gown any more: the skull settles in his own lap and the chair turns slowly to a stop.
    def death(t):
        ding = seg(t, 0.03, 0.08); ring_ = sn(t * 16) * seg(t, 0.06, 0.10) * (1 - seg(t, 0.20, 0.34)); look = seg(t, 0.08, 0.18) * (1 - seg(t, 0.34, 0.46)); op = seg(t, 0.12, 0.24); a = seg(t, 0.40, 0.66); j = bump(t, 0.62, 0.67, 0.78); roll = 1 - (1 - seg(t, 0.35, 1.0)) ** 2; out = seg(t, 0.30, 0.56)
        z = 1 - 0.62 * a - 0.05 * j
        p = {'star': P(loc=(0, 0.35 * roll, 0)), 'chair': P(rot=(-4 * look + 3 * j, 0, -42 * roll)), 'clock': P(rot=(3 * ring_, 6 * ring_, 0)), 'mhand': P(rot=_mh(6 * ding + 3 * bump(t, 0.06, 0.09, 0.13))), 'body': P(rot=(4 * a, 0, 0), s=(1 + 0.05 * a, 1 + 0.02 * a, 1 - 0.18 * a)), 'chest': P(loc=(0, 0.04 * a, -0.10 * a), rot=(-10 * look + 10 * a, 5 * a, 0), s=(1 - 0.12 * a, 1 - 0.10 * a, z)),
             'jaw': P(rot=(30 * look + 4 * a, 0, 0)), 'lidL': P(rot=(-26 * look + 26 * a, 0, 0)), 'lidR': P(rot=(-26 * look + 26 * a, 0, 0)), 'eyeL': P(s=max(TINY, 1 + 0.5 * look - out)), 'eyeR': P(s=max(TINY, 1 + 0.5 * look - out)), 'flame': P(loc=(0, 0, 1.2 * out), s=max(TINY, 1 + 0.6 * look - seg(t, 0.30, 0.55))), 'tie': P(rot=(-20 * look + 10 * a, 16 * a, 0)),
             'armL': P(rot=(-40 * look + 30 * a, 16 * a, 0)), 'foreL': P(rot=(-20 * look + 40 * a, 0, 0)), 'handL': P(rot=(30 * a, 0, 0)), 'armR': P(rot=(-10 * look + 6 * a, 4 * a, 0)), 'foreR': P(rot=(20 * a, 0, 0)), 'wingL': P(rot=(0, 9 * a + 4 * j, 0)), 'wingR': P(rot=(0, -9 * a - 4 * j, 0)),
             'slipL': P(loc=(0.10 * a, -0.12 * a, -0.50 * a), rot=(-8 * look + 12 * a, 0, 14 * a)), 'slipR': P(loc=(-0.06 * a, 0.10 * a, -0.50 * a), rot=(-8 * look, 55 * a, -10 * a)), 'robe1': P(loc=(0, 0.05 * a, -0.08 * a), rot=(5 * a, 0, 0)), 'robe2': P(rot=(4 * a + 8 * j, 0, 0)), 'rc1': P(rot=(6 * j, 0, 0)), 'bolt': P(s=TINY), 'ring1': P(s=TINY), 'ring2': P(s=TINY)}
        # the skull: its own size however flat the gown goes, ending in the lap, looking up
        k = seg(t, 0.42, 0.66); pp, pr = world_of(m, p, 'chest'); hp = pp + pr @ (m.bones['head'][0] - m.bones['chest'][0]); cw, cr_ = world_of(m, p, 'chair'); lap = cw + cr_ @ (V((0.04, -0.60, 1.72)) - m.bones['chair'][0]); wq = _rotm((-14 * look, 0, 0)).to_quaternion().slerp((cr_.normalized() @ _rotm((-6, 14, 12))).to_quaternion(), k)
        base = pr.normalized().to_quaternion(); q0 = base.slerp(wq, k) if k > 0 else base @ _rotm((-14 * look, 0, 0)).to_quaternion(); goal = hp.lerp(lap, k) + V((0, 0, 0.10 * bump(t, 0.66, 0.71, 0.77))); lr = (base.inverted() @ q0).to_euler('XYZ'); lo = pr.inverted() @ (goal - hp)
        p['head'] = P(loc=tuple(lo), rot=(math.degrees(lr.x), math.degrees(lr.y), math.degrees(lr.z)), s=tuple(1 / max(0.2, pr.col[i].length) for i in range(3)))
        up = seg(t, 0.16, 0.95)
        for d, ax, i, sx in DW:                                                    # the souls clock out, drawer by drawer
            g = seg(t, 0.14 + 0.03 * i, 0.44 + 0.04 * i); p['s' + d] = P(loc=(0.25 * sn(g * 1.3, i * 0.2) * g, 0, 2.3 * g * g), s=(max(TINY, 1 - g ** 3), max(TINY, 1 - g ** 3), max(TINY, (1 + 1.4 * bump(g, 0, 0.4, 1)) * (1 - g ** 3))))
        return merge(p, draw(lambda i, sx: (0.44 - 0.06 * (i % 3)) * op), {'pa': P(loc=(0, 0, 1.3 * seg(t, 0.12, 0.45) - 2.35 * seg(t, 0.45, 1.0)), rot=(0, 0, 160 * up), s=1.2), 'pb': P(loc=(0, 0, 1.6 * seg(t, 0.12, 0.45) - 2.75 * seg(t, 0.45, 1.0)), rot=(0, 0, -130 * up), s=1.2)})

    def _mh(deg):                                                               # turn the minute hand clockwise on the tilted dial
        e = (CM @ _rotm((0, 0, -deg)) @ CM.inverted()).to_euler('XYZ'); return (math.degrees(e.x), math.degrees(e.y), math.degrees(e.z))

    m.airborne = set()
    m.clip('idle', 3.2, idle, True); m.clip('move', 1.5, move, True); m.clip('attack', 0.62, attack, False); m.clip('hit', 0.36, hit, False)
    m.clip('death', 2.0, death, False); m.clip('cast', 1.6, cast, True); m.clip('rage', 1.2, rage, True)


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
