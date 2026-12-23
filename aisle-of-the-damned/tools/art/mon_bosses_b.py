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
@boss('boss_lich', tris=27000, size=4.8)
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
    m.disp('sk', carve); m.voxel.update({'sk': 0.024, 'a': 0.045, 'sl': 0.022, 'jw': 0.022}); m.share['sk'] = 1950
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
    m.shade(a_, cloth); m.disp('a', lambda p, n: 0.020 * math.sin(math.atan2(p.x, -(p.y - 0.1)) * 17 + 2 * nz(p, 1.4)) + 0.02 * nz(p, 3.5, 2)); m.share['a'] = 2700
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
    for i in range(len(S_) * 3 - 6):
        x = i / 3; j = min(len(S_) - 2, int(x)); c = S_[j].lerp(S_[j + 1], min(1, x - j)); a = i * math.tau / 5; pts.append(c + V((0.0, math.cos(a), math.sin(a))) * 0.075)
    m.skin(m._tube(pts, [0.022] * len(pts), INK, 'staff', None, 'paint_worn', 3, 1, 180), chain([(cp[0], 'staff'), (cp[1], 'staff'), (cp[3], 'chair')]))
    # the horn on the back of the chair
    hq = V((-0.86, 0.62, 3.42)); hd_ = V((-0.45, -0.75, 0.35)).normalized(); m.lathe([(0.05, 0), (0.09, 0.16), (0.16, 0.34), (0.30, 0.50), (0.40, 0.56), (0.36, 0.56), (0.14, 0.33), (0, 0.20)], GOLDC, 'chair', base=hq, axis=hd_, n=14, thr=60, mat='paint_worn'); m.rope([hq + hd_ * 0.05, hq + V((0.18, 0.18, -0.12)), V((-0.5, 0.92, 3.2))], 0.05, DARKM, w='chair', mat='paint_worn', n=6, sub=2)
    # bunny slippers
    for sx, nm in ((1, 'L'), (-1, 'R')):
        b = 'slip' + nm; c = m.bones[b][0] + V((0, -0.14, -0.10)); g = 'sl'
        m.rope([V((sx * 0.35, -1.02, 1.35)), c + V((0, 0.10, 0.12))], [0.06, 0.055], BN, w='body', mat='bone', n=6, sub=1)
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
    m.clip('idle', 3.2, idle, True); m.clip('move', 1.4, move, True); m.clip('attack', 0.62, attack, False); m.clip('hit', 0.36, hit, False)
    m.clip('death', 2.0, death, False); m.clip('cast', 1.6, cast, True); m.clip('rage', 1.2, rage, True)


# ------------------------------------------------------------------ boss_lost_and_found
def _hard(pc, colf, tone=None):
    """One flat colour a face, so a stripe ends where it ends. colf(u, v) for a sheet, colf(middle of the face) for anything else;
    tone(point) -> a factor that still runs smoothly over it."""
    out = []
    for i, f in enumerate(pc['f']):
        c = colf(*pc['fuv'][i]) if pc.get('fuv') else colf(sum((pc['v'][q] for q in f), V((0, 0, 0))) / len(f)); out.append([tuple(min(1.0, x * (tone(pc['v'][q]) if tone else 1.0)) for x in c) for q in f])
    pc['lc'] = out; return pc


def _faded(c, k=1.0):                                                               # years in a box: less colour, less light
    g = sum(c) / 3; return tuple((x + (g - x) * 0.30 * k) * (1 - 0.30 * k) for x in c)


@boss('boss_lost_and_found', tris=27000, size=5.0)
def boss_lost_and_found(m):
    """Madam Claimtag. Everything anybody ever lost in the market went into one box, and nobody came for any of it, so the box got hungry
    and the clerk stopped going home. The word FOUND on the sign has been struck out. The box walks on four odd shoes, its tongue is a
    scarf, its teeth are what was in the pockets; she wears the rest."""
    BOXC = C('#ffb52e'); BOXD = C('#b5641c'); TRIM = C('#7e2f2c'); GOLDC = C('#f5c542'); PLUSH = C('#a3243c'); PLUSHD = C('#3a0c1e'); FACE = C('#e9efe0'); FACED = C('#a7bcae'); ROUGE = C('#e88a86'); LIPS = C('#d21f3c'); SHADOW = C('#2fa79c'); HAIR = C('#ff94b8'); HAIRD = C('#a8326c'); CREAM = C('#fbf0d4'); INK = C('#33182c')
    RED_ = C('#e0382f'); TEAL = C('#1f9c94'); MUST = C('#f2b72e'); PINK = C('#ff8fa6'); ORNG = C('#f0792b'); BLUE = C('#3a6fc4'); LEA = C('#a8602c'); LEAD = C('#5e2f1c'); CHROME = C('#ccd2cf'); RUB = C('#ffd62b'); CARD = C('#c93a55'); MANILA = C('#f0cd85'); GLOW = C('#43ffbe')
    RED2, TEAL2, MUST2, PINK2, ORNG2, BLUE2, CREAM2, LEA2, CARD2, MAN2 = (_faded(c, 1.35) for c in (RED_, TEAL, MUST, PINK, ORNG, BLUE, CREAM, LEA, CARD, MANILA))       # everything that is not her face or the sign
    m.dirt = C('#4a3040'); m.dirt_h = 0.30; m.hue = 0.06; m.edge = 0.4; m.ao = 0.46; m.cool = (0.78, 0.70, 0.88); m.voxel = {'a': 0.042, 'fc': 0.022, 'hr': 0.034, 'gl': 0.026, 'mt': 0.030, 'sh': 0.030}
    HG = V((0, 0.92, 0.82)); HD = V((0, -0.10, 3.36)); S = Blob(HD, V((0.45, 0.46, 0.59)), (-30, 0, 0))
    # ---- skeleton
    m.bone('box', (0, 0, 0.5)); m.bone('lid', HG, 'box'); m.bone('body', (0, 0.22, 1.45), 'lid'); m.bone('chest', (0, 0.22, 2.02), 'body'); m.bone('neck', (0, 0.18, 2.68), 'chest'); m.bone('head', (0, 0.10, 2.98), 'neck'); m.bone('hair', (0, 0.10, 3.74), 'head'); m.bone('hair2', (0, 0.26, 4.25), 'hair')
    m.bone('mouth', S.at(0, -40, 0.0)[0], 'head')
    for g in range(5):
        m.bone('rf%d' % g, (0.05 * (g - 2), 0.28 - 0.02 * abs(g - 2), 2.70), 'chest')
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.bone('eye' + nm, S.at(sx * 27, 8, -0.05)[0], 'head'); m.bone('lid' + nm, S.at(sx * 27, 20)[0], 'head')
    SHD = {'UL': V((0.42, 0.20, 2.52)), 'UR': V((-0.42, 0.20, 2.52)), 'LL': V((0.40, 0.10, 2.10)), 'LR': V((-0.40, 0.10, 2.10))}
    ELB = {'UL': V((1.16, 0.42, 2.66)), 'UR': V((-1.16, 0.26, 2.66)), 'LL': V((1.18, -0.20, 1.92)), 'LR': V((-1.20, -0.16, 1.94))}
    WRI = {'UL': V((1.66, 0.34, 3.10)), 'UR': V((-1.52, -0.42, 3.20)), 'LL': V((1.42, -1.04, 2.12)), 'LR': V((-1.34, -1.02, 2.16))}
    for k in SHD:
        m.bone('arm' + k, SHD[k], 'chest'); m.bone('fore' + k, ELB[k], 'arm' + k); m.bone('hand' + k, WRI[k], 'fore' + k)
    m.bone('brol', WRI['UL'] + V((0.02, -0.12, 0.16)), 'handUL'); m.bone('tkt', WRI['UR'] + V((-0.02, -0.30, 0.10)), 'handUR'); m.bone('keys', WRI['LR'] + V((0.0, -0.32, -0.06)), 'handLR')
    m.bone('t1', (0.12, -0.80, 0.86), 'box'); m.bone('t2', (0.14, -1.18, 0.72), 't1'); m.bone('t3', (0.18, -1.32, 0.22), 't2'); m.bone('t4', (-0.06, -2.34, 0.08), 't3')
    FT = {'FL': V((1.12, -0.88, 0.22)), 'FR': V((-1.12, -0.88, 0.22)), 'BL': V((1.00, 0.84, 0.22)), 'BR': V((-1.00, 0.84, 0.22))}
    for k, p in FT.items():
        m.bone('foot' + k, p, 'box')
    m.bone('glo', (0, -0.05, 0.50), 'box'); m.bone('orb', (0, 0, 1.6), 'box'); m.bone('puff', (0, -1.15, 0.05)); m.bone('cl0', (1.50, 0.2, 1.70), 'lid'); m.bone('cl1', (0, 1.05, 1.70), 'lid'); m.bone('cl2', (-1.50, 0.2, 1.70), 'lid')

    # ---- the box
    B_ = {'wood': (BOXC, 'paint_worn'), 'trim': (C('#c8303c'), 'paint_worn'), 'rim': (C('#ffd069'), 'paint_worn'), 'brass': (GOLDC, 'paint_worn')}
    LIT = C('#2bbd95'); DEEP = C('#04211f'); LG = lambda a: tuple(x * 0.70 * a for x in GLOW)                              # LG: glow paint, a = how solid (mon_bosses_lost.ghostly); over 1 = white hot
    def bounce(f, k=0.7):                                                                                     # the light in the box on whatever looks into it
        return lambda p: mix(f(p), LIT, k * smooth(0.86, 0.70, max(abs(p.x) / 1.32, (abs(p.y) + 0.10) / 0.80)) * smooth(1.45, 0.80, p.z))
    for q in m._each([m.part('claim_low', B_, 'box', thr=35, sub=0.6), m.part('claim_up', B_, 'lid', thr=35, sub=0.6)]):
        m.shade(q, (lambda f_: lambda p: tuple(x * (0.22 + 0.78 * smooth(0.14, 0.60, p.z)) for x in f_(p)))(bounce(lambda p, c=q['col']: c)))          # dark toward the floor: it is heavy
    m.slab((0, 0, 0.36), (2.64, 1.54, 0.08), PLUSHD, 'box', bevel=0, sub=0, mat='cloth'); m.shade(m.slab((0, 0, 0.15), (1.74, 1.16, 0.20), C('#120812'), 'box', bevel=0, sub=0, mat='cloth'), lambda p: C('#120812'))          # its belly hangs between the shoes, so there is no daylight under it
    for z, b, c in ((0.60, 'box', PLUSH), (0.98, 'lid', PLUSH)):                    # quilted gums, front and sides
        m.sheet(lambda u, v, z=z: V(((u * 2 - 1) * 1.29, -0.755 - 0.05 * abs(math.sin(u * math.pi * 7)), z + (v - 0.5) * 0.44)), 14, 2, 0.05, lambda u, v, c=c: mix(c, PLUSHD, 0.45 * (1 - abs(math.sin(u * math.pi * 7)))), mat='cloth', bone=b)
    # what is in there: a dark bowl, a ring of light on its sides, a small hot heart, and the last things that went in, black against it
    def bowl(rr, dz, n, colr, bone, mat, rim=1.0):
        vs = [V((rim * 1.27 * r * math.cos(math.tau * k / n), rim * 0.72 * r * math.sin(math.tau * k / n), 0.50 + 0.29 * r ** 2.4 + dz)) for r in rr[1:] for k in range(n)] + [V((0, 0, 0.50 + dz))]; c = len(vs) - 1
        fs = [(c, k, (k + 1) % n) for k in range(n)] + [(j * n + k, (j + 1) * n + k, (j + 1) * n + (k + 1) % n, j * n + (k + 1) % n) for j in range(len(rr) - 2) for k in range(n)]
        m.pieces.append(dict(v=vs, f=fs, col=GLOW if mat == 'glow' else DEEP, bone=bone, mat=mat, fuse=None, thr=180, tint=0.0, vc=[colr(r) for r in rr[1:] for _ in range(n)] + [colr(0)]))
    bowl((0, 0.25, 0.50, 0.75, 1.0), 0.0, 18, lambda r: mix(C('#0f6f60'), DEEP, smooth(0.15, 0.85, r)), 'box', 'cloth')
    bowl((0, 0.13, 0.24, 0.42, 0.62, 0.86), 0.025, 18, lambda r: LG(1.42 if r < 0.1 else 0.85 if r < 0.2 else 0.30 if r < 0.3 else 0.11 if r < 0.5 else 0.03 if r < 0.7 else 0.0), 'glo', 'glow')
    def shade_of(pts, x, y, s, rz, ry):                                                                              # a flat black thing standing up in the light
        R = _rotm((78, ry, rz)); m.shade(m.fin([V((x, y, 0.68)) + R @ V((a * s * 1.3, b * s * 1.3, 0)) for a, b in pts], 0.035, DEEP, 'box', mat='cloth'), lambda p: DEEP)
    shade_of(((-.30, -.5), (.30, -.5), (.36, .1), (.62, .34), (.52, .46), (.24, .28), (.26, .78), (.12, .80), (.08, .38), (.02, .90), (-.12, .90), (-.12, .38), (-.20, .80), (-.34, .74), (-.32, .1)), -0.52, -0.30, 0.26, 8, -14)                  # a glove
    shade_of(((-.09, -.6), (.09, -.6), (.09, .30), (.30, .46), (.32, .78), (.12, .98), (-.12, .98), (-.32, .78), (-.30, .46), (-.09, .30), (-.09, -.12), (-.34, -.12), (-.34, -.28), (-.09, -.28)), -0.86, -0.10, 0.26, -10, 16)                       # a key
    shade_of(((-.70, -.34), (.60, -.34), (.78, -.10), (.60, .10), (.12, .22), (-.02, .70), (-.62, .74), (-.62, .1)), 0.62, -0.30, 0.26, -8, -12)                                                                                          # a shoe
    shade_of(((-.32, -.6), (.32, -.6), (.32, .40), (.14, .70), (-.14, .70), (-.32, .40)), 0.98, -0.06, 0.28, 14, 20)                                                                                                                 # a tag
    shade_of(((-.05, -.8), (.05, -.8), (.05, .62), (.16, .80), (.34, .80), (.42, .62), (.52, .64), (.44, .90), (.14, .94), (-.05, .72)), 0.36, 0.30, 0.36, 0, 10)                                                                        # an umbrella's handle
    # sign: LOST & FOUND, corrected
    SM = _rotm((80, 0, 0)); sc_ = V((0, -1.045, 1.26)); m.slab(sc_, (2.12, 0.50, 0.07), TRIM, 'lid', rot=SM, bevel=0.03, sub=0, mat='paint_worn'); m.slab(sc_ + SM @ V((0, 0, 0.03)), (2.00, 0.40, 0.04), CREAM, 'lid', rot=SM, bevel=0, sub=0, mat='paper')
    m.text('LOST & FOUND', sc_ + SM @ V((0.02, -0.005, 0.055)), SM, 0.182, INK, 'lid', mat='paper', font_w=2.4)
    sb = [sc_ + SM @ V(q) for q in ((0.12, -0.07, 0.075), (0.40, 0.035, 0.08), (0.60, -0.035, 0.08), (0.88, 0.08, 0.075))]; m.rope(sb, [0.022, 0.042, 0.036, 0.016], RED_, w='lid', mat='paper', n=4, sub=3)
    # teeth: whatever was in the pockets
    def tooth(kind, p, up, bone):
        n0 = len(m.pieces); tooth_(kind, p, up, bone)
        for q in m.pieces[n0:]:                                                                          # lit from inside the box
            m.shade(q, lambda v, c=q['col']: mix(c, LIT, 0.75 * smooth(-0.015, 0.04, v.y - p.y if abs(p.x) < 1.35 else (abs(p.x) - abs(v.x)))))

    def tooth_(kind, p, up, bone):
        u = 1 if up else -1; q = lambda x, z, y=0.0: p + V((x, y, z * u))
        if kind == 'key':
            m.cyl(q(0, -0.05), q(0, 0.27), 0.030, GOLDC, bone, n=5, mat='paint_worn'); m.box(q(0.065, 0.21), (0.12, 0.04, 0.05), GOLDC, bone, mat='paint_worn'); m.box(q(0.055, 0.12), (0.09, 0.04, 0.05), GOLDC, bone, mat='paint_worn')
        elif kind == 'pencil':
            m.cyl(q(0, -0.05), q(0, 0.18), 0.045, RED_, bone, n=6, mat='paint_worn'); m.cone(q(0, 0.18), q(0, 0.32), 0.045, 0.004, CREAM, bone, n=6, mat='paint_worn')
        elif kind == 'fork':
            m.box(q(0, 0.05), (0.13, 0.035, 0.18), CHROME, bone, mat='paint_worn')
            for x in (-0.048, 0, 0.048):
                m.cone(q(x, 0.12), q(x, 0.32), 0.022, 0.008, CHROME, bone, n=4, mat='paint_worn')
        elif kind == 'comb':
            m.box(q(0, 0.03), (0.24, 0.04, 0.10), TEAL, bone, mat='paint_worn')
            for i in range(5):
                m.box(q(-0.10 + 0.05 * i, 0.15), (0.024, 0.034, 0.18), TEAL, bone, mat='paint_worn')
        else:                                                                            # a good old-fashioned tooth
            m.cone(q(0, -0.05), q(0.02, 0.30), 0.075, 0.010, CREAM, bone, n=6, mat='paint_worn', thr=180)
    for i, k in enumerate(('fang', 'key', 'fork', 'fang', 'comb', 'pencil', 'fang', 'key', 'fork', 'fang')):
        tooth(k, V((-1.22 + 2.44 * i / 9, -0.90, 0.82)), False, 'lid')
    for i, k in enumerate(('pencil', 'fang', 'comb', 'fang', None, None, 'key', 'fang', 'fork', 'fang')):
        if k:
            tooth(k, V((-1.10 + 2.44 * i / 9, -0.84, 0.80)), True, 'box')
    for sx in (1, -1):
        for y, k in ((-0.50, 'fang'), (-0.10, 'key')):
            tooth(k, V((sx * 1.40, y, 0.82)), False, 'lid')
    # the tongue is a scarf somebody's grandmother made
    tp = crpath([V(q) for q in ((0.10, -0.10, 0.66), (0.12, -0.62, 0.80), (0.13, -0.98, 0.90), (0.15, -1.20, 0.72), (0.17, -1.30, 0.34), (0.20, -1.42, 0.07), (0.16, -1.80, 0.09), (0.02, -2.18, 0.05), (-0.10, -2.42, 0.12))], 4)
    def tong(u, v):
        x = v * (len(tp) - 1); i = min(len(tp) - 2, int(x)); q = tp[i].lerp(tp[i + 1], x - i); T_ = (tp[min(len(tp) - 1, i + 2)] - tp[max(0, i - 1)]).normalized(); N_ = V((1, 0, 0)).cross(T_).normalized(); N_ = N_ if N_.z - N_.y > 0 else -N_
        k = 2 * u - 1; wd = 0.33 * (1 - 0.26 * smooth(0.15, 1.0, v)) + 0.030 * math.sin(v * 9 + 1); X_ = V((1, 0, 0)) + V((0, 0, 0.10 * math.sin(v * 13)))
        return q + X_ * (k * wd * (1 - 0.08 * k * k)) + N_ * (0.085 * k * k * smooth(0.10, 0.35, v) + 0.012 * math.sin(k * 7 + v * 5) + 0.014 * math.sin(v * 31) * abs(k))                 # cupped like a tongue, the edges curl up and never run quite straight
    TW = chain([(tp[0], 'box'), (m.bones['t1'][0], 't1'), (m.bones['t2'][0], 't2'), (m.bones['t3'][0], 't3'), (tp[-4], 't3'), (tp[-1], 't4')])
    m.skin(_hard(m.sheet(tong, 6, 24, 0.05, CREAM, mat='cloth', bone='t1'), lambda u, v: mix((RED_, CREAM, PINK, MUST)[int(v * 17) % 4], PLUSHD, 0.42 * (1 - abs(2 * u - 1)) ** 2 * (v < 0.97))), TW)
    for i in range(11):                                                                                   # the fringe: thin yarn that hangs, no two ends alike, and it comes along late
        k = (i + 0.5) / 11; b = V(tong(k, 1.0)); L = 0.15 + 0.07 * abs(math.sin(i * 2.1)); sw = 0.035 * math.sin(i * 2.4) + 0.03 * (k - 0.5); pts = [b + V((0, 0.03, 0)), b + V((sw * 0.5, -L * 0.45, -0.010)), b + V((sw * 0.8, -L * 0.80, -0.050)), b + V((sw * 0.6, -L * 0.92, -0.115))]
        m.skin(m.tube(pts, [0.020, 0.023, 0.021, 0.013], (CREAM, PINK, C('#e9d8ae'), MUST)[i % 4 if i % 3 else 0], 't4', fuse=None, mat='cloth', n=3, sub=1), lambda p, b=b, L=L: {'t3': max(0.0, 0.6 - (b - p).length / L), 't4': 1 - max(0.0, 0.6 - (b - p).length / L)})
    # four odd shoes
    def shoe(k, p, col, sole, kind):
        b = 'foot' + k; d = V((0.10 if p.x > 0 else -0.10, -1, 0)).normalized(); s = [m.ell(p + d * 0.16 + V((0, 0, -0.06)), (0.20, 0.30, 0.13), col, b, fuse='sh', mat='leather'), m.ell(p + V((0, 0.06, 0.0)), (0.17, 0.18, 0.17), col, b, fuse='sh', mat='leather')]
        if kind == 'boot':
            s.append(m.cap(p + V((0, 0.06, 0)), p + V((0, 0.06, 0.18)), 0.17, 0.17, col, b, fuse='sh', mat='leather'))
        m.shade(s, lambda q: mix(col, sole, 0.35 * smooth(0, 0.6, nz(q, 4)))); e_ = V((-d.y, d.x, 0)); m.fin([p + d * (0.13 + 0.36 * math.cos(a)) + e_ * ((0.215 if math.cos(a) > 0 else 0.185) * math.sin(a)) + V((0, 0, -0.18)) for a in [math.tau * i / 14 for i in range(14)]], 0.08, sole, b, mat='leather')
        if kind == 'heel':
            m.box(p + V((0, 0.16, -0.10)), (0.12, 0.10, 0.22), sole, b, mat='leather')
        for i in range(3 if kind != 'heel' else 0):
            m.box(p + d * (0.06 + 0.09 * i) + V((0, 0, 0.10 - 0.035 * i)), (0.20, 0.03, 0.03), CREAM, b, mat='cloth')
        if kind == 'heel':
            m.ball(p + d * 0.32 + V((0, 0, 0.08)), (0.09, 0.05, 0.06), GOLDC, b, mat='paint_worn', sub=1)
    shoe('FL', FT['FL'], RED_, INK, 'heel'); shoe('FR', FT['FR'], LEA, LEAD, 'boot'); shoe('BL', FT['BL'], BLUE, CREAM, 'sneaker'); shoe('BR', FT['BR'], TEAL, CREAM, 'sneaker')
    m.share['sh'] = 860

    # ---- what would not fit
    lost = lambda x, y, z: V((x, y, z)); n_lost = len(m.pieces)
    m.lathe([(0, 0.27)] + [(0.27 * math.sin(math.pi * q / 7), 0.27 * math.cos(math.pi * q / 7)) for q in range(1, 7)] + [(0, -0.27)], RED2, 'lid', base=lost(0.98, -0.52, 1.78), axis=(0.3, -0.2, 1), n=11, thr=180, mat='leather'); m.torus(lost(0.98, -0.52, 1.78), 0.265, 0.022, CREAM2, 'lid', rot=(60, 20, 0), mat='leather', n=12, m=3); m.torus(lost(0.98, -0.52, 1.78), 0.265, 0.022, CREAM2, 'lid', rot=(-20, 50, 0), mat='leather', n=12, m=3)
    b0 = lost(-0.92, -0.50, 1.70); BB = [m.tube([b0 + V((0.02, 0.06, 0.52)), b0 + V((0, 0.02, 0.22)), b0], [0.15, 0.15, 0.17], LEA2, 'lid', fuse='sh', mat='leather'), m.ell(b0 + V((-0.02, -0.20, 0.05)), (0.15, 0.27, 0.13), LEA2, 'lid', fuse='sh', mat='leather')]; m.shade(BB, lambda p: mix(LEA2, LEAD, 0.4 * smooth(0, 0.6, nz(p, 4))))
    m.torus(b0 + V((0.02, 0.06, 0.52)), 0.135, 0.035, LEAD, 'lid', mat='leather', n=10, m=4); m.slab(b0 + V((-0.02, -0.16, -0.08)), (0.30, 0.58, 0.06), LEAD, 'lid', bevel=0.01, sub=0, mat='leather')
    for i, (x, y, r, c, c2) in enumerate(((0.40, -0.50, 0.25, TEAL2, BLUE2), (-0.24, -0.52, 0.23, RED2, ORNG2), (1.02, 0.12, 0.30, MUST2, TEAL2), (-1.02, 0.15, 0.30, BLUE2, CREAM2), (-0.60, 0.55, 0.32, PINK2, CREAM2), (0.6, 0.55, 0.32, RED2, MUST2), (0, 0.6, 0.30, TEAL2, CREAM2))):      # jumpers, rolled up; the ones behind her lie in the dark
        ax = V((1, 0.35 * math.sin(i * 2.4), 0.45 * math.sin(i * 1.7))).normalized(); L = r * 1.25; dk = 0.62 * smooth(-0.35, 0.35, y); a_, b_ = mix(c, PLUSHD, dk), mix(c2, PLUSHD, dk); q0 = V((x, y, 1.70))
        prof = [(0, L), (r * 0.42, L * 0.98), (r * 0.74, L * 0.80)] + [(r * (0.90 if j % 2 else 0.80), L * (0.56 - 1.12 * j / 6)) for j in range(7)] + [(r * 0.74, -L * 0.80), (r * 0.42, -L * 0.98), (0, -L)]
        _hard(m.lathe(prof, a_, 'lid', base=q0, axis=tuple(ax), n=8, thr=180, mat='cloth'), lambda p, a_=a_, b_=b_, q0=q0, ax=ax, L=L: b_ if int((((p - q0).dot(ax) / L) + 1) * 5.36) % 3 == 1 else a_)
    for q in m.pieces[n_lost:]:                                                                      # it all lies in the dark of the box, one murmur of colour under her, and sinks into black where it goes in
        dusk = lambda c, p: mix(tuple((x + (sum(c) / 3 - x) * 0.42) * 0.66 for x in c), PLUSHD, 0.78 * smooth(1.86, 1.52, p.z))
        if q.get('lc'):
            q['lc'] = [[dusk(c, q['v'][i]) for c, i in zip(cs, f_)] for cs, f_ in zip(q['lc'], q['f'])]
        else:
            m.shade(q, lambda p, f_=q.get('cf'), c=q['col']: dusk(f_(p) if f_ else c, p))

    # ---- claim tags on strings
    def tagx(p, L, bone, s=1.0, n=(0, -1, 0.25), col=MANILA, word=None):
        p = V(p); n = V(n).normalized(); q = p + V((0, 0, -L)); m.cone(p, q, 0.012, 0.012, CREAM, bone, n=3, mat='cloth'); X = V((0, 0, 1)).cross(n).normalized() * -1; Y = n.cross(X); Y = Y if Y.z > 0 else -Y; X = Y.cross(n); M = Matrix((X, Y, n)).transposed(); c = q - Y * 0.20 * s
        w, h, k = 0.15 * s, 0.22 * s, 0.08 * s; m.fin([c + M @ V((x, y, 0)) for x, y in ((-w, -h), (w, -h), (w, h - k), (w - k, h), (-w + k, h), (-w, h - k))], 0.02 * max(1, s * 0.7), col, bone, mat='paper'); m.slab(c + M @ V((0, h - 0.045 * s, 0.012 * s)), (0.07 * s, 0.07 * s, 0.012), RED_, bone, rot=M, bevel=0, sub=0, mat='paper')
        if word:
            m.text(word, c + M @ V((0, -0.05 * s, 0.022)), M, 0.076 * s * min(1.0, 4.1 / len(word)), INK, bone, mat='paper', font_w=2.6)
        else:
            for i in range(2):
                m.slab(c + M @ V((0, 0.03 * s - 0.08 * i * s, 0.014)), (0.18 * s, 0.022 * s, 0.01), INK, bone, rot=M, bevel=0, sub=0, mat='paper')
    for x, L, b, c in ((-1.46, 0.10, 'lid', MAN2), (1.46, 0.16, 'lid', PINK2), (-0.84, 0.06, 'box', CREAM2), (0.86, 0.04, 'box', MAN2)):
        tagx((x, -1.06, 1.60 if b == 'lid' else 0.76), L, b, 1.0, col=c)

    # ---- a hundred hands, she says, and will count them for you: claim tags cut into hands
    def hand(p, u, n, s, col, bone, curl=0.35, flip=1, string=None, plain=False, pose='open', num=None):
        p = V(p); u = V(u).normalized(); n = V(n); n = (n - u * n.dot(u)).normalized(); x = u.cross(n) * flip; q = lambda a, b_: p + (x * a + u * b_ + n * (curl * max(0.0, b_ - 0.45) ** 2)) * s
        vs = [q(*o) for o in ((-.26, -.30), (.26, -.30), (.50, -.04), (.56, .50), (-.56, .50), (-.50, -.04))]; fs = [(0, 1, 2, 5), (5, 2, 3, 4)]
        for i, L in enumerate({'open': (0.58, 0.76, 0.80, 0.62), 'point': (0.20, 0.22, 0.24, 0.98), 'two': (0.20, 0.22, 0.88, 0.78), 'fist': (0.22, 0.25, 0.25, 0.22), 'grab': (0.62, 0.80, 0.84, 0.66)}[pose]):
            a = -0.55 + 0.283 * i; sp = (i - 1.5) * 0.13; k = len(vs); vs += [q(a, .50), q(a + .25, .50), q(a + .25 + sp, .50 + L * 0.8), q(a + .125 + sp * 1.1, .50 + L), q(a + sp, .50 + L * 0.8)]; fs.append(tuple(range(k, k + 5)))
        k = len(vs); vs += [q(.50, -.02), q(.98, .30), q(.96, .46), q(.86, .48), q(.54, .30)]; fs.append(tuple(range(k, k + 5)))
        k = len(vs); vs += [q(-.12, -.10) + n * .02 * s, q(0, -.22) + n * .02 * s, q(.12, -.10) + n * .02 * s, q(0, .02) + n * .02 * s, q(-.30, .22) + n * .02 * s, q(.30, .22) + n * .02 * s, q(.30, .30) + n * .02 * s, q(-.30, .30) + n * .02 * s]; ink = [(k, k + 1, k + 2, k + 3), (k + 4, k + 5, k + 6, k + 7)]
        if plain:
            vs = vs[:k + 4]; ink = ink[:1]
        if num:                                                                                        # a tag first and a hand second: a hole with a red ring, and a number, printed on both sides
            vs = vs[:k]; ink = []; wide = flip * (1 if u.z >= 0 else -1)
            for sd_ in (1, -1):
                lift_ = lambda o_: n * (o_ if sd_ > 0 else -0.012 / s - o_) * s
                for r_, o_ in ((0.17, 0.02), (0.095, 0.035)):
                    b_ = len(vs); vs += [q(r_ * math.cos(math.tau * h / 6), -.08 + r_ * math.sin(math.tau * h / 6)) + lift_(o_) for h in range(6)]; ink.append((tuple(range(b_, b_ + 6)), sd_ * flip))
                for d_, ch in enumerate(num):
                    for sg in {'0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'gfabcd'}[ch]:
                        x0, y0, x1, y1 = {'a': (0, .32, .19, .38), 'g': (0, .16, .19, .22), 'd': (0, 0, .19, .06), 'f': (0, .19, .055, .38), 'b': (.135, .19, .19, .38), 'e': (0, 0, .055, .19), 'c': (.135, 0, .19, .19)}[sg]; b_ = len(vs); X_ = lambda a_: (-0.24 + 0.26 * d_ + a_) * wide * sd_
                        vs += [q(X_(x), 0.14 + y) + lift_(0.025) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]; ink.append(((b_, b_ + 1, b_ + 2, b_ + 3), 1))
            w0 = lambda f_: (vs[f_[1]] - vs[f_[0]]).cross(vs[f_[2]] - vs[f_[0]]).dot(n); ink = [(f_ if w0(f_) * (1 if (vs[f_[0]] - p).dot(n) > -0.004 * s and i_ < len(ink) / 2 else -1) > 0 else f_[::-1]) for i_, (f_, _) in enumerate(ink)]
        if (vs[1] - vs[0]).cross(vs[2] - vs[0]).dot(n) < 0:
            fs = [f_[::-1] for f_ in fs]; ink = ink if num else [f_[::-1] for f_ in ink]
        N = len(vs); nh = (N - k) // 2; vc = [mix(col, C('#a9743c'), 0.35) if i < 3 else col for i in range(k)] + (([RED_] * 6 + [INK] * (nh - 6)) * 2 if num else [RED_] * 4 + [INK] * 4)[:len(vs) - k]; back = [v - n * 0.012 for v in vs[:k]]
        m.pieces.append(dict(v=vs + back, f=fs + ink + [tuple(N + i for i in f_[::-1]) for f_ in fs], col=col, bone=bone, mat='paper', fuse=None, thr=60, tint=0.0, vc=vc + [mix(col, INK, 0.10 if num else 0.25)] * k))
        if string is not None:
            m.cone(V(string), q(0, -.10) + n * 0.02, 0.020 if num else 0.012, 0.020 if num else 0.012, CREAM, bone, n=3, mat='cloth')
        return q, n, x, u
    HC_ = tuple(_faded(c, 1.5) for c in (MANILA, CREAM, PINK, MANILA, C('#e9b45c'), CREAM))
    # eight big ones spread behind her with the dark between them, each about its own business, and the number on both sides
    for i, (ad, r0, ps, nm, tl) in enumerate(((-119, 1.36, 'fist', '13', 'stamp'), (-90, 1.62, 'open', '47', 0), (-60, 1.42, 'point', '08', 0), (-30, 1.66, 'open', '99', 0), (30, 1.60, 'two', '26', 0), (60, 1.46, 'grab', '71', 'pen'), (90, 1.66, 'open', '52', 0), (119, 1.36, 'point', '35', 0))):
        a = rad(ad); s_ = 0.62; d = V((math.sin(a), 0.14 + 0.08 * math.cos(a), math.cos(a) * 1.02)); u = d + V((0.14 * math.sin(i * 2.3), 0, 0.05)); p_ = V((0, 0.50 + 0.05 * (i % 2), 2.92)) + d * r0; bn = 'rf%d' % max(0, min(4, int(round(ad / 42)) + 2)); col = (C('#fff3da'), C('#ffcb74'), C('#ffa9b6'))[(0, 1, 2, 0, 1, 0, 2, 1)[i]]
        q, n_, x_, u_ = hand(p_, u, (0.10 * math.sin(i * 1.9), -1, 0.30), s_, col, bn, curl={'grab': 1.05, 'fist': 0.9}.get(ps, 0.30), flip=1 if i % 2 else -1, string=V((0, 0.50, 2.86)) + d * 0.22, plain=True, pose=ps, num=nm)
        if tl == 'pen':
            c_ = q(0.05, 0.62) + n_ * 0.10 * s_; e_ = (x_ * 0.75 + u_ * 0.65).normalized(); m.cyl(c_ - e_ * 0.24, c_ + e_ * 0.26, 0.030, BLUE, bn, n=5, mat='paint_worn'); m.cone(c_ - e_ * 0.24, c_ - e_ * 0.33, 0.030, 0.004, INK, bn, n=5, mat='paint_worn')
        elif tl == 'stamp':
            c_ = q(0.0, 0.66) + n_ * 0.12 * s_; m.cyl(c_ - x_ * 0.13, c_ + x_ * 0.13, 0.045, LEA, bn, n=6, mat='paint_worn'); m.cyl(c_ + x_ * 0.13, c_ + x_ * 0.20, 0.10, RED_, bn, n=7, mat='paint_worn')
    for i, (sx, y, L) in enumerate(((1, -0.72, 0.16), (1, -0.10, 0.34), (1, 0.52, 0.18), (-1, -0.70, 0.30), (-1, -0.05, 0.14), (-1, 0.55, 0.30))):      # the rest hang off the rim, open
        hand((sx * 1.50, y, 1.52 - L), (sx * 0.12, 0, -1), (sx, -0.25, 0.1), 0.27, HC_[(i * 5 + 1) % 6], 'lid', curl=0.4, flip=(-1) ** i, string=(sx * 1.47, y, 1.62))

    # a collar like a stage villain's stands up behind her head: velvet, and as good as black, so the face is the lightest thing there is
    CN, CV = 16, 4; vs, vc = [], []; hem_ = []
    for o in (0, 1):
        for j in range(CV + 1):
            for i in range(CN + 1):
                a = rad(-112 + 224 * i / CN); v = j / CV; r = 0.40 + (0.66 + 0.16 * math.cos(a)) * v + (0.085 if i % 2 else -0.075) * smooth(0.0, 0.5, v) * v ** 0.4; pk_ = 0.10 * (1 - abs((i % 4) / 2 - 1)) * (j == CV); up_ = (0.62 + 0.42 * max(0.0, math.cos(a))) * (v ** 0.9 + pk_); vs.append(V((math.sin(a) * r, 0.20 + math.cos(a) * r * 0.62 + (0.03 if o else 0), 2.58 + up_)))
                vc.append(C('#d9a53c') if v > 0.99 and o else mix(C('#4a1030'), C('#d8406c'), 0.88 * (i % 2) + 0.12 * v) if o else mix(C('#1a0812'), C('#7a2042'), 0.9 * (v > 0.99)))
    g = [(j * (CN + 1) + i, j * (CN + 1) + i + 1, (j + 1) * (CN + 1) + i + 1, (j + 1) * (CN + 1) + i) for j in range(CV) for i in range(CN)]; q0 = g[CN * 2 + CN // 2]
    g = g if (vs[q0[1]] - vs[q0[0]]).cross(vs[q0[3]] - vs[q0[0]]).y < 0 else [f_[::-1] for f_ in g]; no = len(vs) // 2
    m.pieces.append(dict(v=vs, f=g + [tuple(no + x for x in f_[::-1]) for f_ in g], col=PLUSHD, bone='chest', mat='cloth', fuse=None, thr=24, tint=0.0, vc=vc))                      # box pleats, pressed: eight of them, sharp
    m.rope([vs[no + CV * (CN + 1) + i] + V((0, 0.0, 0.01)) for i in range(CN + 1)], 0.040, GOLDC, w='chest', mat='cloth', n=4, sub=1)
    for i in range(CN):                                                                                             # and a row of tacking stitches a hand below the hem that nobody ever pulled out
        a_, b_ = (vs[no + (CV - 1) * (CN + 1) + i + e_].lerp(vs[no + CV * (CN + 1) + i + e_], 0.35) for e_ in (0, 1)); o_ = V((a_.x, a_.y - 0.2, 0)).normalized() * 0.018; m.cone(a_.lerp(b_, 0.22) + o_, a_.lerp(b_, 0.78) + o_, 0.015, 0.015, CREAM, 'chest', n=3, mat='cloth')
    tagx((0.10, 0.20 + 0.92 * 0.62 + 0.10, 3.36), 0.05, 'chest', 1.75, n=(0.05, 1, 0.10), col=C('#fff3da'), word='STAFF')

    # ---- the cloak: nine lost scarves, the longest at the back
    PAL = ((RED_, CREAM), (MUST, TEAL), (ORNG, CREAM), (TEAL, PINK), (MUST, RED_), (BLUE, CREAM), (PINK, MUST), (CREAM, ORNG), (TEAL, MUST))
    NU_, NV_ = 8, 16; SCARF = []
    for i in range(9):
        a0 = -108 + 27 * i; ln = (0.80, 0.68, 1.0, 0.80, 0.90, 1.0, 0.84, 0.64, 0.90)[i]; pa, pb = (mix(c, _faded(c), 0.55) for c in PAL[i]); tie = {3: 1, 5: -1}.get(i, 0)
        def scarf(u, v, o=0.0, a0=a0, ln=ln, i=i, tie=tie):
            a = rad(a0 + (u - 0.5) * (28 + 6 * v) + tie * (27 * smooth(0.05, 0.50, v) + 22 * smooth(0.52, 1.0, v))); sx, cy = math.sin(a), math.cos(a); k = 1 / max(abs(sx) / 1.68, abs(cy) / 1.14, 0.62); v_ = v * ln; h = 1 - (2 * u - 1) ** 2
            p0 = V((0.40 * sx, 0.18 + 0.30 * cy, 2.74)); p1 = V((0.80 * sx, 0.20 + 0.52 * cy, 2.42)); p2 = V((k * sx, k * cy, 1.80)); p3 = V((k * sx * 1.07, k * cy * 1.08, 0.72)); w = [(1 - v_) ** 3, 3 * v_ * (1 - v_) ** 2, 3 * v_ * v_ * (1 - v_), v_ ** 3]
            sag = (0.060, 0.085, 0.072)[i % 3] * math.sin(v * (15, 11, 18)[i % 3] + i * 1.7 - 1.5 * h) * smooth(0.02, 0.25, v)                                              # two or three folds that hang, lowest in the middle
            return p0 * w[0] + p1 * w[1] + p2 * w[2] + p3 * w[3] + V((sx, cy, 0.3)) * (0.05 * math.sin(u * math.pi) + sag + (0.07 if tie > 0 else 0.15 if tie else 0.03 * (i % 2)) + o)
        if i == 6:                                                                                                       # this one has turned over near the end and shows its other side
            flat_ = scarf

            def scarf(u, v, o=0.0, F_=flat_, ot=V((math.sin(rad(a0)), math.cos(rad(a0)), 0.0))):
                w_ = math.pi * smooth(0.55, 0.84, v); c = F_(0.5, v); e = F_(u, v) - c; return c + e * math.cos(w_) + ot * ((2 * u - 1) * 0.17 * math.sin(w_) + 0.11 * math.sin(w_) + 0.05 * smooth(0, 1, w_) + o * math.cos(w_))
        SCARF.append(scarf); b_ = 'cl%d' % (0 if a0 > 40 else 2 if a0 < -40 else 1); CWT = chain([((0, 0, 2.74), 'chest'), ((0, 0, 2.3), 'chest'), ((0, 0, 1.70), b_), ((0, 0, 0.7), b_)]); wz = lambda p, W=CWT: W(V((0, 0, p.z)))
        def rel(x, y):                                                                                                 # how it was knitted: ribs, moss stitch, or one fat cable up the middle
            if x in (0, NU_):
                return -0.045
            if x in (1, NU_ - 1):
                return 0.034                                                                                       # and the edge rolls over
            return (0.026 if x % 2 else -0.012) if i % 3 == 0 else (0.024 if (x + y) % 2 else -0.010) if i % 3 == 1 else (0.050 * abs(math.sin(math.pi * (y / 4 + (x - 3) * 0.25))) if 3 <= x <= 5 else -0.012)
        vs = [V(scarf(x / NU_, y / NV_, rel(x, y))) for y in range(NV_ + 1) for x in range(NU_ + 1)]; tn = [0.66 + 0.50 * smooth(-0.03, 0.03, rel(x, y)) for y in range(NV_ + 1) for x in range(NU_ + 1)]; fs, cc = [], []
        for y in range(NV_):
            for x in range(NU_):
                f_ = (y * (NU_ + 1) + x, y * (NU_ + 1) + x + 1, (y + 1) * (NU_ + 1) + x + 1, (y + 1) * (NU_ + 1) + x); c = (pb if y % 5 > 2 else pa, pb if y % 4 == 1 or y % 8 == 3 else pa, pb if y % 6 > 2 else pa)[i % 3]; fs.append(f_); cc.append([tuple(min(1, z * tn[q]) for z in c) for q in f_])
        out_ = V((math.sin(rad(a0)), math.cos(rad(a0)), 0)); k0 = len(vs)
        if (vs[fs[NU_ * 9 + 3][1]] - vs[fs[NU_ * 9 + 3][0]]).cross(vs[fs[NU_ * 9 + 3][3]] - vs[fs[NU_ * 9 + 3][0]]).dot(out_) < 0:
            fs = [f_[::-1] for f_ in fs]; cc = [c[::-1] for c in cc]
        NL, ML = (16, 4) if i == 6 else (8, 1); vs += [V(scarf(x / ML, y / NL, -0.045)) for y in range(NL + 1) for x in range(ML + 1)]; g_ = [(k0 + y * (ML + 1) + x, k0 + y * (ML + 1) + x + 1, k0 + (y + 1) * (ML + 1) + x + 1, k0 + (y + 1) * (ML + 1) + x) for y in range(NL) for x in range(ML)]                        # the lining, plain
        if (vs[g_[4][1]] - vs[g_[4][0]]).cross(vs[g_[4][3]] - vs[g_[4][0]]).dot(out_) > 0:
            g_ = [f_[::-1] for f_ in g_]
        dk = mix(pa, CREAM, 0.45) if i == 6 else mix(pa, PLUSHD, 0.55); m.pieces.append(dict(v=vs, f=fs + g_, col=pa, bone='chest', mat='cloth', fuse=None, thr=180, tint=0.0, vc=[pa] * k0 + [dk] * (len(vs) - k0), lc=cc + [[tuple(z * (0.80, 1.0)[(q // ML) % 2] for z in dk)] * 4 for q in range(len(g_))])); m.skin(m.pieces[-1], wz)
        for q in range(6):                                                                                                # the fringe: yarn in two tufts, no two ends alike
            u_ = (0.10, 0.20, 0.32, 0.62, 0.75, 0.88)[q]; b = V(scarf(u_, 0.985)); L = 0.17 + 0.13 * abs(math.sin(q * 2.3 + i)); sd = V((out_.y, -out_.x, 0)) * (0.06 * math.sin(q * 3.1 + i * 1.3)); pts = [b, b + V((0, 0, -L * 0.5)) + sd + out_ * 0.02, b + V((0, 0, -L)) + sd * 0.5 + out_ * (0.05 * math.sin(q + i))]
            m.skin(m.tube(pts, [0.026, 0.022, 0.012], (pb, pa)[q % 3 == 1], 'chest', fuse=None, mat='cloth', n=3, sub=1), wz)
        if i in (1, 2, 4, 7):                                                                                               # and somebody has pinned a claim to them
            n0 = len(m.pieces); tagx(V(scarf(0.5, (0, 0.40, 0.44, 0, 0.80, 0, 0, 0.36)[i], 0.19)), 0.07, 'chest', 1.5, n=tuple(out_ + V((0.12 * math.sin(i), 0, 0.16))), col=(MANILA, CREAM, PINK)[i % 3]); tw_ = wz(V(scarf(0.5, (0, 0.40, 0.44, 0, 0.80, 0, 0, 0.36)[i]))); [m.skin(z, lambda p, tw_=tw_: tw_) for z in m.pieces[n0:]]
    kn = (V(SCARF[3](0.5, 0.50)) + V(SCARF[5](0.5, 0.50))) * 0.5; kw = lambda p: {'chest': 0.35, 'cl1': 0.65}; ka, kb = (mix(PAL[q][0], _faded(PAL[q][0]), 0.55) for q in (3, 5))              # two of them are tied together, or she would have lost those as well
    for dg, bulge, wd, c, c2 in ((40, 0.27, 0.19, C('#1fa39a'), C('#ff9db4')), (-36, 0.37, 0.165, C('#f2b72e'), C('#d8402f'))):                               # two bands, one over the other, pulled tight: ribs along them, a crease up the middle, the ends tucked in
        KU, KV = 6, 10; vs, fs, cc = [], [], []; e1, e2 = V((math.cos(rad(dg)), 0, math.sin(rad(dg)))), V((-math.sin(rad(dg)), 0, math.cos(rad(dg)))); tn = []
        for y in range(KV + 1):
            for x in range(KU + 1):
                s_, k_ = 2 * y / KV - 1, 2 * x / KU - 1; rib = (0.012 if x % 2 else -0.010); vs.append(kn + e1 * (0.34 * math.sin(s_ * 1.45)) + e2 * (k_ * wd * (0.80 + 0.30 * s_ * s_)) + V((0, 1, 0)) * (bulge * math.cos(s_ * 1.45) + rib - 0.055 * math.exp(-((k_ - 0.12 * math.sin(3 * s_)) / 0.22) ** 2) - 0.055 * k_ * k_)); tn.append((1.10 if x % 2 else 0.78) * (0.55 + 0.45 * smooth(1.0, 0.6, abs(s_))) * (0.62 if x == KU // 2 else 1))
        for y in range(KV):
            for x in range(KU):
                f_ = (y * (KU + 1) + x, y * (KU + 1) + x + 1, (y + 1) * (KU + 1) + x + 1, (y + 1) * (KU + 1) + x); fs.append(f_); cc.append([tuple(min(1, z * tn[q]) for z in (c2 if y % 4 == 1 else c)) for q in f_])
        if (vs[fs[33][1]] - vs[fs[33][0]]).cross(vs[fs[33][3]] - vs[fs[33][0]]).y < 0:
            fs = [f_[::-1] for f_ in fs]; cc = [q[::-1] for q in cc]
        m.pieces.append(dict(v=vs, f=fs, col=c, bone='chest', mat='cloth', fuse=None, thr=180, tint=0.0, vc=[c] * len(vs), lc=cc)); m.skin(m.pieces[-1], kw)

    # ---- the clerk: a long pale woman in a cardigan
    cd = [m.ell((0, 0.22, 1.72), (0.42, 0.32, 0.42), CARD, 'body', mat='cloth'), m.ell((0, 0.20, 2.22), (0.40, 0.29, 0.44), CARD, 'chest', mat='cloth'), m.ell((0, 0.20, 2.54), (0.46, 0.24, 0.20), CARD, 'chest', mat='cloth')]
    for sx in (1, -1):                                                                                                # puffed shoulders, the fashion the year she was hired
        cd += [m.ell((sx * 0.52, 0.18, 2.58), (0.25, 0.23, 0.23), CARD, 'chest', mat='cloth', rot=(0, sx * 24, 0)), m.ell((sx * 0.40, 0.16, 2.10), (0.15, 0.20, 0.42), CARD, 'chest', mat='cloth')]
    for k in ('LL', 'LR'):
        m.tube([SHD[k], SHD[k].lerp(ELB[k], 0.5) + V((0, 0, 0.03)), ELB[k], ELB[k].lerp(WRI[k], 0.5), ELB[k].lerp(WRI[k], 0.92)], [0.17, 0.125, 0.12, 0.115, 0.15], CARD2, bones=['arm' + k, 'arm' + k, 'fore' + k, 'fore' + k], mat='cloth')
    for k, ca_, cb_ in (('UL', C('#2c6f78'), C('#4c98a0')), ('UR', C('#7c2636'), C('#a3414a'))):                                              # knitted ones, round after round, each round one colour
        sp_ = crpath([SHD[k], SHD[k].lerp(ELB[k], 0.5) + V((0, 0, 0.03)), ELB[k], ELB[k].lerp(WRI[k], 0.5), ELB[k].lerp(WRI[k], 0.92)], 4); nr = len(sp_); vs, lc_, fs = [], [], []; N8 = 8
        for j, c in enumerate(sp_):
            tg_ = (sp_[min(nr - 1, j + 1)] - sp_[max(0, j - 1)]).normalized(); X = tg_.cross(V((0, 1, 0.2))).normalized(); Y = tg_.cross(X); r = (0.175 - 0.05 * smooth(0, 0.35, j / nr) + 0.05 * smooth(0.85, 1, j / nr)) * (1.07 if j % 2 else 0.95); vs += [c + X * r * math.cos(math.tau * q / N8) + Y * r * math.sin(math.tau * q / N8) for q in range(N8)]
        for j in range(nr - 1):
            for q in range(N8):
                fs.append((j * N8 + q, j * N8 + (q + 1) % N8, (j + 1) * N8 + (q + 1) % N8, (j + 1) * N8 + q)); lc_.append([tuple(z * (1.08 if (j + d) % 2 else 0.80) for z in (cb_ if j % 5 > 2 else ca_)) for d in (0, 0, 1, 1)])
        if (vs[fs[0][1]] - vs[fs[0][0]]).cross(vs[fs[0][3]] - vs[fs[0][0]]).dot(vs[0] - sp_[0]) < 0:
            fs = [f_[::-1] for f_ in fs]; lc_ = [c[::-1] for c in lc_]
        m.pieces.append(dict(v=vs, f=fs, col=ca_, bone='arm' + k, mat='cloth', fuse=None, thr=180, tint=0.0, vc=[ca_] * len(vs), lc=lc_)); m.skin(m.pieces[-1], chain([(SHD[k], 'arm' + k), (SHD[k].lerp(ELB[k], 0.75), 'arm' + k), (ELB[k].lerp(WRI[k], 0.25), 'fore' + k), (WRI[k], 'fore' + k)]))
    m.shade(cd, lambda p: mix(mix(CARD, C('#7a1838'), 0.35 * smooth(0, 0.6, nz(p, 3)) + 0.40 * smooth(0.2, 1.0, math.sin(math.atan2(p.x, 0.25 - p.y) * 9)) * smooth(2.36, 2.60, p.z)), PLUSHD, 0.85 * smooth(2.10, 1.72, p.z)))
    m.disp('a', lambda p, n: 0.012 * math.sin(p.x * 46) * math.sin(p.z * 40) + 0.012 * nz(p, 5)); m.share['a'] = 1410
    m.fin([V((-0.20, -0.075, 2.66)), V((0.20, -0.075, 2.66)), V((0.10, -0.135, 2.30)), V((0, -0.145, 2.10)), V((-0.10, -0.135, 2.30))], 0.05, CREAM, 'chest', mat='cloth')
    for i in range(3):
        m.ball((0, -0.15 + 0.01 * i, 2.02 - 0.15 * i), 0.042, GOLDC, 'chest' if i == 0 else 'body', mat='paint_worn', sub=1)
    m.ball((0, -0.12, 2.62), (0.10, 0.05, 0.075), TEAL, 'chest', mat='paint_worn', sub=2); m.torus((0, -0.115, 2.62), 0.10, 0.02, GOLDC, 'chest', rot=(90, 0, 0), mat='paint_worn', n=12, m=4)      # brooch
    # neck and face
    skin = lambda p: mix(mix(mix(FACE, FACED, 0.25 * smooth(0.1, 0.6, nz(p, 3))), C('#7fe3cb'), 0.62 * smooth(-0.02, -0.52, p.z - HD.z)), ROUGE, 0.75 * max(1 - smooth(0.02, 0.17, (p - S.at(sx * 48, -14)[0]).length) for sx in (1, -1)))
    fc = [m.tube([(0, 0.18, 2.56), (0, 0.16, 2.80), (0, 0.06, 3.06)], [0.15, 0.115, 0.14], FACE, bones=['neck', 'neck'], fuse='fc', mat='skin'), m.ell(HD, S.r, FACE, 'head', rot=S.rot, sub=3, fuse='fc', mat='skin')]
    fc += [m.ell(S.at(0, -66, -0.06)[0], (0.15, 0.13, 0.11), FACE, 'head', fuse='fc', mat='skin'), m.tube([S.at(0, 14, 0.0)[0], S.at(0, -4, 0.12)[0], S.at(0, -14, 0.17)[0]], [0.05, 0.065, 0.085], FACE, 'head', fuse='fc', mat='skin')]
    for sx in (1, -1):
        fc += [m.ell(S.at(sx * 50, -12, -0.03)[0], (0.12, 0.11, 0.10), FACE, 'head', fuse='fc', mat='skin'), m.ell(S.at(sx * 88, -4, 0.0)[0], (0.06, 0.09, 0.13), FACE, 'head', fuse='fc', mat='skin')]
    m.shade(fc, skin); m.share['fc'] = 1500
    m.disp('fc', lambda p, n: -0.10 * max(1 - smooth(0.06, 0.18, (p - S.at(sx * 27, 8)[0]).length) for sx in (1, -1)) - 0.03 * (1 - smooth(0.02, 0.09, (p - S.at(0, -40)[0]).length)))
    mo, mn = S.at(0, -40, 0.02); MB = basis(mn, V((1, 0, 0)))
    m.ball(mo - mn * 0.03, (0.085, 0.05, 0.06), INK, 'mouth', mat='skin', sub=1)
    for sgn in (1, -1):                                                                # a mouth like a drawstring purse
        m.rope([mo + V((sx * 0.125, 0.03 * abs(sx), 0.0)) + V((0, 0, sgn * (0.055 if abs(sx) < 1 else 0.012 if sx else 0))) for sx in (-1, -0.45, 0, 0.45, 1)], [0.012, 0.045, 0.036, 0.045, 0.012], LIPS, w='mouth', mat='skin', n=5, sub=2)
    bm_ = S.at(20, -45, 0.03)[0]; m.ball(bm_, 0.020, INK, 'head', mat='skin', sub=1)
    for sx, nm in ((1, 'L'), (-1, 'R')):
        p, n = S.at(sx * 27, 8, -0.02); m.shade(m.ball(p, (0.115, 0.08, 0.115), GLOW, 'eye' + nm, mat='glow', sub=2), lambda q, p=p: LG(0.02 + 1.10 * smooth(0.055, -0.095, q.z - p.z)))     # dark under the lid, bright at the bottom
        m.ball(p, (0.108, 0.073, 0.108), DEEP, 'eye' + nm, mat='skin', sub=1)
        gz = V((-sx * 0.14, -1, -0.34)).normalized(); ex = V((1, 0, 0)); ex = (ex - gz * ex.dot(gz)).normalized(); ey = gz.cross(ex); ey = ey if ey.z > 0 else -ey; pc_ = p + V((gz.x * 0.115, gz.y * 0.08, gz.z * 0.115)); m.bone('pup' + nm, pc_, 'eye' + nm)      # what she does with it is look down on you
        E_ = lambda r, a, o: (lambda d_: p + V((d_.x * 0.115, d_.y * 0.08, d_.z * 0.115)) * o)((gz + ex * r * math.cos(a) + ey * r * math.sin(a) * 1.18).normalized()); K_ = 11
        def ring_(rs, cs, o):
            vs = [E_(r, math.tau * k / K_, o) for r in rs for k in range(K_)]; fs = [(j * K_ + k, j * K_ + (k + 1) % K_, (j + 1) * K_ + (k + 1) % K_, (j + 1) * K_ + k) for j in range(len(rs) - 1) for k in range(K_)]
            fs = fs if (vs[1] - vs[0]).cross(vs[K_ + 1] - vs[0]).dot(gz) > 0 else [f_[::-1] for f_ in fs]; m.pieces.append(dict(v=vs, f=fs, col=cs[0], bone='pup' + nm, mat='skin', fuse=None, thr=180, tint=0.0, vc=[c for c in cs for _ in range(K_)], aok=0.0))
        ring_((0.38, 0.50, 0.70, 0.78), (C('#c9ff9a'), C('#5fd08a'), C('#137a68'), C('#04201f')), 1.05); ring_((0.002, 0.24, 0.42), (C('#05060a'),) * 3, 1.075); hl = [E_(0.26, 2.1, 1.0) + gz * 0.022 + (ex * math.cos(math.tau * k / 6) + ey * math.sin(math.tau * k / 6)) * 0.017 for k in range(6)]; hf = [(0, 1, 2, 3), (0, 3, 4, 5)]; hf = hf if (hl[1] - hl[0]).cross(hl[2] - hl[0]).dot(gz) > 0 else [f_[::-1] for f_ in hf]; m.pieces.append(dict(v=hl, f=hf, col=GLOW, bone='pup' + nm, mat='glow', fuse=None, thr=180, tint=0.0, vc=[LG(1.42)] * 6))
        m.shade(m.lathe([(0.150, 0.02), (0.140, 0.075), (0.09, 0.125), (0, 0.145)], SHADOW, 'lid' + nm, base=S.at(sx * 27, 9, -0.02)[0], axis=(sx * -0.10, -0.10, 1), n=12, thr=180, mat='skin'), lambda p: SHADOW)
        gp = S.at(sx * 27, 7, 0.13)[0]; gn = (n + V((0, -0.6, 0))).normalized(); X = V((1, 0, 0)); X = (X - gn * X.dot(gn)).normalized(); Y = gn.cross(X); Y = Y if Y.z > 0 else -Y          # cat-eye spectacles
        rim = [gp + X * (sx * x) + Y * y for x, y in ((-0.15, 0.02), (-0.10, 0.12), (0.06, 0.16), (0.26, 0.24), (0.19, 0.04), (0.12, -0.11), (-0.02, -0.15), (-0.12, -0.10), (-0.15, 0.02))]; m.rope(rim, [0.024, 0.03, 0.036, 0.040, 0.034, 0.024, 0.022, 0.022, 0.024], RED_, w='head', mat='paint_worn', n=5, sub=2)
        gl_ = [(gp + X * (sx * 0.02 + r_ * math.cos(rad(a_))) + Y * (0.005 + r_ * math.sin(rad(a_))) + gn * 0.012) for a_, w_ in ((104, 0.0), (120, 0.011), (138, 0.014), (156, 0.010), (172, 0.0)) for r_ in (0.104 - w_, 0.104 + w_)]; gf = [(2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2) for k in range(4)]; gf = gf if (gl_[3] - gl_[2]).cross(gl_[5] - gl_[2]).dot(gn) > 0 else [f_[::-1] for f_ in gf]      # one curved glint on the glass
        m.pieces.append(dict(v=gl_, f=gf, col=GLOW, bone='head', mat='glow', fuse=None, thr=180, tint=0.0, vc=[LG(1.42)] * 10))
        m.ball(gp + X * (sx * 0.23) + Y * 0.20 + gn * 0.03, 0.026, GOLDC, 'head', mat='paint_worn', sub=1); m.rope([gp + X * (sx * 0.22) + Y * 0.14, S.at(sx * 86, 6, 0.04)[0]], 0.018, RED_, w='head', mat='paint_worn', n=4, sub=1)
        m.rope([S.at(sx * 9, 32, 0.05)[0], S.at(sx * 28, 46, 0.06)[0], S.at(sx * 50, 31, 0.05)[0]], [0.018, 0.022, 0.008], HAIRD, w='head', mat='skin', n=4, sub=2)     # pencilled eyebrows
        # her earrings are tickets; the spectacle chain
        e = S.at(sx * 90, -14, 0.05)[0]; tagx(e, 0.08, 'head', 0.95, n=(sx * 0.25, -1, 0.2), col=(MANILA, PINK)[sx < 0])
        for i in range(5):
            u = (i + 0.5) / 5; q = S.at(sx * 86, 2, 0.05)[0].lerp(V((sx * 0.30, 0.05, 2.72)), u) + V((sx * 0.20 * math.sin(math.pi * u), 0, -0.06 * math.sin(math.pi * u))); m.skin(m.ball(q, 0.028, GOLDC, 'head', mat='paint_worn', sub=1), chain([(S.at(0, 2)[0], 'head'), ((0, 0, 2.72), 'chest')]))
    m.rope([S.at(-9, 9, 0.16)[0], S.at(0, 12, 0.17)[0], S.at(9, 9, 0.16)[0]], 0.022, RED_, w='head', mat='paint_worn', n=4, sub=1)

    # ---- the beehive, and what lives in it
    HC = lambda u: V((0, 0.12 + 0.30 * u * u, 3.62 + 1.18 * u)); HR = lambda u: 0.47 + 0.16 * math.sin(math.pi * min(1, u * 1.15 + 0.05)) - 0.42 * smooth(0.62, 1.0, u)
    hw = chain([((0, 0, 3.5), 'head'), ((0, 0, 3.8), 'hair'), ((0, 0, 4.3), 'hair2'), ((0, 0, 4.9), 'hair2')])
    hs = [m.skin(m.ell(HC(u), (HR(u) * 0.74, HR(u) * 0.74, 0.24), HAIR, 'hair', fuse='hr', mat='cloth'), hw) or 0 for u in (0.04, 0.22, 0.40, 0.58, 0.74, 0.88)]
    m.ell((0, 0.24, 3.36), (0.45, 0.36, 0.46), HAIR, 'head', fuse='hr', mat='cloth')
    sp = [HC(i / 44) + V((math.cos(i * math.tau / 11), math.sin(i * math.tau / 11), 0)) * HR(i / 44) * 0.88 for i in range(45)]
    m.skin(m.tube(sp, [0.140 - 0.0014 * i for i in range(45)], HAIR, 'hair', fuse='hr', mat='cloth', n=7, sub=1), hw)
    for sx in (1, -1):
        m.tube([S.at(sx * 30, 62, 0.02)[0], S.at(sx * 74, 34, 0.05)[0], S.at(sx * 96, 2, 0.05)[0], S.at(sx * 100, -20, 0.07)[0]], [0.10, 0.11, 0.09, 0.05], HAIR, 'head', fuse='hr', mat='cloth')
    def hcol(p):
        s = 0.5 + 0.5 * math.sin(math.atan2(p.x, -(p.y - 0.2)) * 9 + p.z * 26); c = mix(HAIR, HAIRD, 0.35 * (1 - s)); g_ = abs((((p.z - 3.62) / 1.18) * 4 - math.atan2(p.y - 0.12 - 0.30 * max(0, (p.z - 3.62) / 1.18) ** 2, p.x) / math.tau + 0.5) % 1 - 0.5) * 2; c = mix(c, HAIRD, 0.85 * smooth(0.45, 0.95, g_)) if p.z > 3.55 else c; a = math.atan2(p.x - 0.0, -(p.y - 0.2)); return mix(c, CREAM, 0.9 * (1 - smooth(0.10, 0.22, abs(a - 0.55 - 0.9 * (p.z - 3.9)))) if p.z > 3.6 else 0)
    m.shade([q for q in m.pieces if q.get('fuse') == 'hr'], hcol); m.disp('hr', lambda p, n: 0.012 * math.sin(math.atan2(p.x, -(p.y - 0.2)) * 9 + p.z * 26)); m.share['hr'] = 1360
    at = lambda deg, u, o=0.0: HC(u) + V((math.sin(rad(deg)), -math.cos(rad(deg)), 0)) * (HR(u) + 0.10 + o)
    hb = lambda u: 'hair' if u < 0.45 else 'hair2'
    d = at(-24, 0.60); m.ball(d + V((0, 0, 0.0)), (0.15, 0.18, 0.11), RUB, 'hair2', mat='paint_worn', sub=2); m.ball(d + V((0, -0.10, 0.14)), 0.095, RUB, 'hair2', mat='paint_worn', sub=2); m.cone(d + V((0, -0.17, 0.13)), d + V((0, -0.27, 0.11)), 0.045, 0.02, ORNG, 'hair2', n=6, mat='paint_worn')      # bath duck
    for sx in (1, -1):
        m.ball(d + V((sx * 0.05, -0.17, 0.17)), 0.018, INK, 'hair2', mat='paint_worn', sub=1)
    a, b = at(74, 0.34, -0.30), at(74, 0.34, 0.42) + V((0, 0, 0.30)); m.cyl(a, b, 0.032, TEAL, 'hair', n=6, mat='paint_worn'); m.box(b + V((0.0, 0, 0.05)), (0.06, 0.05, 0.10), CREAM, 'hair', mat='paint_worn')           # toothbrush
    a, b = at(-84, 0.42, -0.30), at(-84, 0.42, 0.34) + V((0, 0, 0.28)); m.cyl(a, b, 0.035, MUST, 'hair', n=6, mat='paint_worn'); m.cone(b, b + (b - a).normalized() * 0.13, 0.035, 0.004, CREAM, 'hair', n=6, mat='paint_worn')      # pencil
    for i in range(6):                                                                   # comb
        m.box(at(38, 0.28, 0.02) + V((-0.10 + 0.045 * i, 0.012 * i, -0.02)), (0.026, 0.05, 0.20), BLUE2, 'hair', mat='paint_worn')
    m.box(at(38, 0.28, 0.02) + V((0.01, 0.03, 0.10)), (0.30, 0.06, 0.07), BLUE2, 'hair', rot=(0, 0, 15), mat='paint_worn')
    dq = at(6, 0.20, 0.03)                                                                  # somebody's teeth
    for z, s_ in ((0.045, 1), (-0.035, -1)):
        m.rope([dq + V((-0.12, 0.09, z)), dq + V((-0.08, -0.02, z)), dq + V((0, -0.06, z)), dq + V((0.08, -0.02, z)), dq + V((0.12, 0.09, z))], 0.036, PINK, w='hair', mat='skin', n=5, sub=1)
        for i in range(5):
            x = -0.08 + 0.04 * i; m.box(dq + V((x, -0.065 + 5 * x * x, z - s_ * 0.035)), (0.034, 0.03, 0.045), CREAM, 'hair', mat='paint_worn')

    # ---- gloves: no two match
    def glove(k, d, up, col, s=1.0, curl=(20, 30), fat=0.045, g='gl', mat='cloth', n=4, spread=0.14, cuff=None):
        w = WRI[k]; b = 'hand' + k; d = V(d).normalized(); up = V(up); sd = d.cross(up).normalized(); up = sd.cross(d).normalized(); R = Matrix((sd, d, up)).transposed(); th = 1 if k in ('UL', 'LL') else -1; out = [m.ell(w + d * 0.12 * s, (0.13 * s, 0.17 * s, 0.075 * s), col, b, rot=R, fuse=g, mat=mat), m.cap(w - d * 0.12 * s, w + d * 0.05 * s, 0.10 * s, 0.10 * s, col, b, fuse=g, mat=mat)]
        for j in range(n + 1):
            t_ = j == n; x = ((j - (n - 1) / 2) * 0.075 if not t_ else -0.11 * th) * s; p = w + d * ((0.22 if not t_ else 0.08) * s) + sd * x; dr = (d + sd * ((j - (n - 1) / 2) * spread if not t_ else -1.0 * th)).normalized(); a_ = 0; pts = [p]
            for q in range(2):
                a_ += curl[q]; p = p + (dr * math.cos(rad(a_)) - up * math.sin(rad(a_))) * (0.15, 0.13)[q] * s; pts.append(p)
            out.append(m.tube(pts, [fat * s, fat * s, fat * 0.85 * s], col, b, fuse=g, mat=mat, n=6, sub=2))
        m.shade(out, lambda p: mix(col, INK, 0.22 * smooth(0, 0.6, nz(p, 5)))); m.torus(w - d * 0.13 * s, 0.115 * s, 0.035 * s, cuff or col, b, rot=_align(d), mat=mat, n=10, m=5); return R
    glove('UL', (0.10, -0.55, 0.85), (0.75, -0.2, -0.2), _faded(C('#8a3fa8'), 0.8), 1.25, (62, 80), cuff=CREAM)                     # evening glove round the umbrella
    glove('UR', (-0.10, -1.0, 0.25), (-0.2, 0.25, 1), _faded(RED_), 1.35, (34, 40), fat=0.07, n=2, cuff=CREAM)                     # mitten
    glove('LR', (0.0, -1.0, -0.05), (0, 0.05, 1), _faded(RUB, 0.75), 1.30, (40, 62), g='gl', mat='leather', cuff=_faded(RUB, 0.75))                                   # washing-up glove
    m.share['gl'] = 1100
    w = WRI['LL']; mt = [m.ell(w + V((0.02, -0.24, 0.04)), (0.34, 0.34, 0.13), LEA, 'handLL', rot=(-18, 0, 0), fuse='mt', mat='leather')]              # baseball mitt: give
    for i in range(5):
        a = rad(-74 + 37 * i + (0 if i else -14)); e = w + V((0.02 + 0.46 * math.sin(a), -0.24 - 0.46 * math.cos(a), 0.20)); mt.append(m.tube([w + V((0.02 + 0.22 * math.sin(a), -0.24 - 0.22 * math.cos(a), 0.05)), w + V((0.02 + 0.38 * math.sin(a), -0.24 - 0.38 * math.cos(a), 0.09)), e + V((0, 0, 0.06))], [0.10, 0.10, 0.085], LEA, 'handLL', fuse='mt', mat='leather'))
    m.shade(mt, lambda p: mix(LEA, LEAD, 0.5 * smooth(0, 0.6, nz(p, 4)))); m.disp('mt', lambda p, n: -0.09 * (1 - smooth(0.10, 0.30, (p - w - V((0.02, -0.26, 0.16))).length))); m.share['mt'] = 700
    m.torus(w + V((0, 0.03, 0)), 0.16, 0.05, LEAD, 'handLL', rot=(90, 0, 0), mat='leather', n=10, m=5); m.ball(w + V((0.02, -0.27, 0.17)), 0.12, CREAM, 'handLL', mat='leather', sub=2); m.torus(w + V((0.02, -0.27, 0.17)), 0.118, 0.012, RED_, 'handLL', rot=(30, 20, 0), mat='leather', n=12, m=3)
    # MINE
    tk = m.bones['tkt'][0]; tagx(tk, 0.12, 'tkt', 2.15, n=(0.12, -1, 0.45), word='MINE')
    # everyone's keys
    kr = m.bones['keys'][0]; m.torus(kr + V((0, 0, -0.14)), 0.17, 0.026, GOLDC, 'keys', rot=(90, 0, 12), mat='paint_worn', n=14, m=5)
    for i, (dg, c, s) in enumerate(((-34, GOLDC, 1.0), (-8, CHROME, 1.25), (18, GOLDC, 1.1), (40, CHROME, 0.9))):
        o = kr + V((0.17 * math.sin(rad(dg)), -0.02 + 0.03 * (i % 2), -0.14 - 0.17 * math.cos(rad(dg)))); dn = V((math.sin(rad(dg * 0.7)), -0.03, -math.cos(rad(dg * 0.7)))); m.torus(o + dn * 0.08 * s, 0.075 * s, 0.024 * s, c, 'keys', rot=(90, 0, 0), mat='paint_worn', n=9, m=4); m.cyl(o + dn * 0.15 * s, o + dn * 0.46 * s, 0.024 * s, c, 'keys', n=5, mat='paint_worn'); sd = V((-dn.z, 0, dn.x)); m.box(o + dn * 0.42 * s + sd * 0.055 * s, (0.11 * s, 0.035, 0.09 * s), c, 'keys', rot=(0, dg * 0.7, 0), mat='paint_worn')

    # ---- the umbrella: two ribs gone
    u0 = m.bones['brol'][0]; ud = V((0.40, 0.46, 1)).normalized(); UB = basis(ud, V((1, 0, 0))); top = u0 + ud * 1.18; m.cyl(u0 - ud * 0.42, top + ud * 0.20, 0.032, CHROME, 'brol', n=6, mat='paint_worn'); m.cone(top + ud * 0.16, top + ud * 0.34, 0.04, 0.008, GOLDC, 'brol', n=6, mat='paint_worn')
    m.rope([u0 - ud * 0.40, u0 - ud * 0.58, u0 - ud * 0.70 + V((0.09, 0, 0)), u0 - ud * 0.62 + V((0.20, 0, 0)), u0 - ud * 0.50 + V((0.21, 0, 0))], 0.045, LEA, w='brol', mat='leather', n=6, sub=2)
    RU = 1.02
    def can(a, r):
        k = 1 - 0.09 * abs(math.sin(a * 4)) * r; return top + UB @ V((RU * r * k * math.cos(a), RU * r * k * math.sin(a), 0.10 - 0.50 * r ** 2.2 + 0.05 * abs(math.sin(a * 4)) * r))
    for i in range(8):
        if i == 5:
            continue                                                                              # the hole
        torn = i == 2; _hard(m.sheet(lambda u, v, i=i, torn=torn: can((i + u) * math.tau / 8, 0.04 + 0.96 * (v / 0.8 * 0.93 if v < 0.81 else 1.0) * (1 - (0.42 * abs(math.sin(u * 7)) if torn else 0))), 4, 5, 0.026, CREAM, mat='cloth', bone='brol'), lambda u, v, i=i: (TEAL2 if i % 2 else CREAM2) if v < 0.8 else RED2)
    for i in range(8):
        a = i * math.tau / 8; bent = i == 5; m.rope([can(a, 0.05) - UB @ V((0, 0, 0.02)), can(a, 0.55) - UB @ V((0, 0, 0.03)), can(a, 1.0) - UB @ V((0, 0, 0.02)), can(a, 1.0) + UB @ V((0.12 * math.cos(a), 0.12 * math.sin(a), 0.22 if bent else -0.05))], 0.013, CHROME, w='brol', mat='paint_worn', n=3, sub=1)
    for i, a in enumerate((3.9, 5.5)):
        tagx(can(a, 1.0), 0.10 + 0.05 * i, 'brol', 0.9, col=(PINK, MANILA)[i])

    # ---- magic: things going round and round, and the chomp
    ob = m.bones['orb'][0]
    for i in range(6):
        a = math.tau * i / 6; c = ob + V((2.05 * math.cos(a), 1.85 * math.sin(a), 0.35 * math.sin(a * 2))); tg = V((-math.sin(a), math.cos(a), 0)); m.shade(m.lathe([(0, 0.10), (0.075, 0.02), (0.055, -0.22), (0.028, -0.60), (0, -1.05)], GLOW, 'orb', base=c - tg * 0.20, axis=tg, n=6, thr=180, mat='glow'), lambda p, c=c - tg * 0.20: LG(1.25 * max(0.0, 1 - (p - c).length / 1.0) ** 3))
        if i % 3 == 0:
            m.ball(c + tg * 0.12, (0.13, 0.13, 0.17), (RED_, BLUE)[i // 3], 'orb', mat='cloth', sub=1); m.cap(c + tg * 0.12, c + tg * 0.12 + V((0, 0, 0.26)), 0.08, 0.09, (RED_, BLUE)[i // 3], 'orb', fuse=None, mat='cloth')
        elif i % 3 == 1:
            m.torus(c + tg * 0.12 + V((0, 0, 0.1)), 0.09, 0.028, GOLDC, 'orb', rot=(70, 0, 40 * i), mat='paint_worn', n=10, m=4); m.cyl(c + tg * 0.12, c + tg * 0.12 + V((0, 0, -0.36)), 0.028, GOLDC, 'orb', n=5, mat='paint_worn')
        else:
            tagx(c + tg * 0.12 + V((0, 0, 0.3)), 0.05, 'orb', 1.3, col=PINK)
    pf = m.bones['puff'][0]
    for i in range(9):                                                                                              # the bite, in the air: curved cuts, thin at both ends, the edge that leads is the bright one
        a = math.pi + math.pi * (i + 0.5) / 9; sd = 1 if i > 4 else -1; o = V((math.cos(a) * 1.70, math.sin(a) * 0.95, 0)); on = V((math.cos(a), math.sin(a) * 0.8, 0)).normalized(); tn = V((-on.y, on.x, 0)) * sd; L = (0.95, 0.66)[i % 2] * (1.15 if i == 4 else 1); vs, vc = [], []; ns = 4
        for j in range(ns + 1):
            s_ = j / ns; c = pf + o + on * (0.80 * L * math.sin(s_ * 1.9)) + V((0, 0, L * (0.04 + 0.62 * s_))) + tn * (0.24 * L * math.sin(math.pi * s_)); wd = 0.22 * L * math.sin(math.pi * s_) ** 0.9 * (1.15 - 0.4 * s_)
            for e_, al in ((-1.0, 0.0), (0.25, 0.20), (0.78, 1.42), (1.0, 0.7)):
                vs.append(c + tn * (wd * e_) + on * (0.03 * e_)); vc.append(LG(al * (0.10 + 0.90 * math.sin(math.pi * s_) ** 1.5)))
        fs = [(j * 4 + k, j * 4 + k + 1, j * 4 + k + 5, j * 4 + k + 4) for j in range(ns) for k in range(3)]; N = len(vs)
        m.pieces.append(dict(v=vs + [v + on * 0.004 for v in vs], f=fs + [tuple(N + q for q in f_[::-1]) for f_ in fs], col=GLOW, bone='puff', mat='glow', fuse=None, thr=180, tint=0.0, vc=vc * 2))

    # ---- animation
    TINY = 0.001; off = {'orb': P(s=TINY), 'puff': P(s=TINY)}
    def cloak(s, ph=0.0, f=1.0):
        return {'cl0': P(rot=(0, -s * (1 + sn(ph)) * 0.5, 0)), 'cl1': P(rot=(s * (1 + sn(ph, 0.3)) * 0.5, 0, 0)), 'cl2': P(rot=(0, s * (1 + sn(ph, 0.6)) * 0.5, 0))}

    def ruff(t, amp=3.0, open_=0.0, f=1, lean=0.0, wrap=0.0):                                                  # the hands on her collar open and close like a fan
        return {'rf%d' % g: P(rot=(lean + 0.6 * amp * sn(t * f, 0.13 * g), 0.5 * (g - 2) * open_ + amp * sn(t * f, 0.17 * g), -0.5 * (g - 2) * wrap)) for g in range(5)}            # a ripple that runs from one side to the other
    def twirl(deg):                                                                        # the umbrella round its own stick
        e = Matrix.Rotation(rad(deg), 3, ud).to_euler('XYZ'); return P(rot=(math.degrees(e.x), math.degrees(e.y), math.degrees(e.z)))

    def idle(t):                                                                       # the box breathes and licks its lips; she waits for your ticket
        br = sn(t); sw = sn(t, 0.15); look = seg(t, 0.30, 0.42) * (1 - seg(t, 0.66, 0.80)); gulp = bump(t, 0.80, 0.86, 0.95)
        return merge({'box': P(loc=(0, 0, 0.02 * abs(sw)), rot=(0, 1.0 * sw, 0)), 'lid': P(rot=(-14 - 3 * br + 11 * gulp, 0, 0)), 'body': P(rot=(8 + 2 * br, 2 * sw, 0)), 'chest': P(rot=(3 + 1.5 * sn(t, 0.1), 2.5 * sw, 5 * look), s=(1 + 0.02 * br, 1 + 0.02 * br, 1)), 'neck': P(rot=(3 * sn(t, 0.2), 4 * look, 10 * look)), 'head': P(rot=(-3 + 2 * sn(t, 0.3), 7 * look + 2 * sw, 14 * look)), 'hair': P(rot=(1.5 * sn(t, 0.35), -3 * sn(t, 0.25), 0)), 'hair2': P(rot=(2 * sn(t, 0.45), -4 * sn(t, 0.35), 0)),
                      'lidL': P(rot=(-12 + 3 * sn(t, 0.2) - 10 * look, 0, 0)), 'lidR': P(rot=(-9 + 3 * sn(t, 0.2) + 14 * look, 0, 0)), 'mouth': P(s=(1 + 0.10 * br, 1, 1 + 0.10 * br)), 't4': P(rot=(7 * sn(t, 0.05), 0, 16 * sn(t, 0.08))), 'pupL': P(loc=(0.016 * look, 0, 0.004 * look)), 'pupR': P(loc=(0.016 * look, 0, 0.004 * look)),
                      'armUL': P(rot=(2 * br, -3 * sw, 0)), 'foreUL': P(rot=(0, 2 * sw, 0)), 'brol': twirl(24 * sn(t, 0.1)), 'armUR': P(rot=(3 * sn(t, 0.4), 3 * br, 0)), 'handUR': P(rot=(4 * sn(t, 0.3), 0, 5 * sn(t, 0.1))), 'tkt': P(rot=(7 * sn(t * 2, 0.1), 8 * sn(t, 0.3), 0)),
                      'armLL': P(rot=(3 * sn(t, 0.3), -2 * br, 0)), 'foreLL': P(rot=(-5 * bump(t, 0.44, 0.52, 0.60) - 5 * bump(t, 0.56, 0.64, 0.72) + 2 * br, 0, 0)), 'armLR': P(rot=(2 * sn(t, 0.55), 2 * br, 0)), 'handLR': P(rot=(4 * sn(t, 0.5), 0, 0)), 'keys': P(rot=(9 * sn(t * 2, 0.2), 6 * sn(t * 2, 0.45), 0)),
                      't1': P(rot=(3 * sn(t, 0.1) - 8 * gulp, 0, 0)), 't2': P(rot=(2 * sn(t, 0.2), 0, 5 * sw)), 't3': P(rot=(0, 0, 9 * sn(t, 0.25))), 'glo': P(loc=(0, -0.10, 0.02), s=1.0 + 0.12 * br)}, ruff(t, 6.0), cloak(5, t), off)

    HOP = 14                                                                             # frames from one landing to the next
    def move(t):
        """Four shoes, none of which were ever introduced: the box hops. Two hops a turn, one side of it down a frame before the
        other, then the other way about. A shoe is on the floor for three frames (0.1 s) and the floor goes by under it."""
        F_ = t * 2 * HOP; f = F_ % HOP; tw = lambda x: math.cos(math.tau * (t - x)); air = lambda x: max(0.0, min(1.0, (((F_ - x) % HOP) - 4) / (HOP - 4)))
        hgt = lambda x: 4 * air(x) * (1 - air(x)); vel = lambda x: (1 - 2 * air(x)) if air(x) > 0 else -math.cos(math.pi * ((F_ - x) % HOP) / 4); dip = math.sin(math.pi * min(1, f / 4)); clack = bump(f / HOP, -0.06, 0.09, 0.40); gape = seg(air(0), 0.35, 1.0) + (1 - seg(f, 0, 1.6) if f < 4 else 0)
        ld = -13 - 13 * min(1, gape) * (1 - clack) + 10 * clack
        p = {'box': P(loc=(0, 0, 0.075 + 0.20 * hgt(0) - 0.035 * dip), rot=(3.5 * vel(0) * (hgt(0) > 0), 7 * tw(0.02), 2.5 * tw(0.2))), 'lid': P(rot=(ld, 0, 0)), 'body': P(rot=(9 - 0.75 * (ld + 13) + 3 * vel(2), -5 * tw(0.07), 0)), 'chest': P(rot=(4 + 3 * vel(2.5), -4 * tw(0.10), 0)), 'neck': P(rot=(-2 * vel(2.5), 0, 0)), 'head': P(rot=(-8 - 3 * vel(3), 5 * tw(0.12), 0)), 'mouth': P(s=(1, 1, 1 + 0.9 * clack)), 'hair': P(rot=(5 * vel(3), 7 * tw(0.14), 0)), 'hair2': P(rot=(7 * vel(4), 9 * tw(0.18), 0)),
             'brol': P(rot=(-11 * vel(2.5), 9 * tw(0.13), 0)), 'tkt': P(rot=(-20 * vel(2.5), 9 * tw(0.13), 0)), 'keys': P(rot=(-22 * vel(3), 12 * tw(0.14), 0)), 'armUL': P(rot=(-3 * vel(1.5), 5 * vel(1.5), 0)), 'armUR': P(rot=(5 * vel(1.5), -5 * vel(1.5), 0)), 'armLL': P(rot=(7 * vel(1.5), 6 * vel(1.5), 0)), 'armLR': P(rot=(7 * vel(2), -6 * vel(2), 0)),
             't1': P(rot=(-8 + 9 * vel(2), 0, 0)), 't2': P(rot=(-10 + 15 * vel(2.7), 0, 7 * tw(0.10))), 't3': P(rot=(-6 + 20 * vel(3.4), 0, 14 * tw(0.16))), 't4': P(rot=(-6 + 16 * vel(4.4), 0, 20 * tw(0.24))), 'glo': P(s=0.92 + 0.10 * hgt(1))}
        goals = {}
        for k in FT:
            on = (0, HOP + 1, 2 * HOP) if k[1] == 'L' else (1 - HOP, 1, HOP, 2 * HOP + 1)                                # the frames this shoe comes down on
            a_ = max(x for x in on if x <= F_ + 1e-6 and x < 2 * HOP) if F_ < 2 * HOP - 1e-6 else on[-1] if k[1] == 'L' else HOP; q = F_ - a_; nx = min([x for x in on if x > a_] or [a_ + HOP + 1]) - a_
            half = 4.4 * 0.1 / 2
            if q <= 3:
                goals[k] = (0, -half + 4.4 * q / 30, 0, 0)
            else:
                u = min(1.0, (q - 3) / (nx - 3)); pt = 16 * math.sin(math.tau * u) * (1 - 0.4 * u); goals[k] = (0, half - 2 * half * ease(u) + 0.10 * math.sin(math.pi * u) * (1 - u), 0.21 * 4 * u * (1 - u) + (0.52 if pt > 0 else -0.24) * math.sin(rad(pt)), pt)
        p.update(follow_feet(p, goals))
        rf = lambda x: vel(x); return merge(p, {'rf%d' % g: P(rot=(-9 * rf(2.4 + 0.5 * g), 0.5 * (g - 2) * (6 - 7 * rf(2.4 + 0.5 * g)), 0)) for g in range(5)}, cloak(12, t * 2), off)

    def attack(t):                                                                        # she rears, the box gapes; then both of them come down on you
        w = seg(t, 0.0, 0.26) * (1 - seg(t, 0.32, 0.43)); k = seg(t, 0.32, 0.43) * (1 - seg(t, 0.62, 1.0)); j = bump(t, 0.42, 0.47, 0.66); lk = bump(t, 0.52, 0.66, 0.92); sn_ = seg(t, 0.36, 0.44) * (1 - seg(t, 0.60, 0.92)); tg = seg(t, 0.0, 0.20) * (1 - seg(t, 0.44, 0.58))                                              # the tongue goes out of the side, so you can read the sign and see the teeth
        p = {'box': P(loc=(0, 0.16 * w - 0.55 * k, 0.05 * w), rot=(-7 * w + 9 * k - 3 * j, 0, 0)), 'lid': P(rot=(-14 - 22 * w + 16 * k - 6 * lk, 0, 0)), 'body': P(rot=(8 + 3 * w + 4 * k, 0, 6 * w)), 'chest': P(rot=(3 - 6 * w + 13 * k, 0, 8 * w - 6 * k)), 'neck': P(rot=(-8 * w - 10 * k, 0, 0)), 'head': P(rot=(-3 + 12 * w - 43 * k, 0, 0)), 'mouth': P(s=(1 + 0.2 * w + 0.4 * k, 1, 1 + 0.8 * w + 2.4 * k)), 'hair': P(rot=(-6 * w + 14 * j, 0, 0)), 'hair2': P(rot=(-9 * w + 20 * j, 0, 0)), 'lidL': P(rot=(-26 * (w + k), 0, 0)), 'lidR': P(rot=(-26 * (w + k), 0, 0)), 'eyeL': P(s=1 + 0.45 * (w + k)), 'eyeR': P(s=1 + 0.45 * (w + k)),
             'armUL': P(rot=(4 * w - 16 * k, 10 * w + 12 * k, 0)), 'foreUL': P(rot=(-8 * w - 34 * k, 10 * k, 0)), 'brol': P(rot=(-12 * w - 22 * k, 6 * w + 14 * k, 0)), 'armUR': P(rot=(-4 * w + 14 * k, 20 * w + 8 * k, 0)), 'foreUR': P(rot=(-6 * w + 40 * k, 12 * w, 0)), 'tkt': P(rot=(-24 * w + 60 * j, 0, 0)), 'armLL': P(rot=(-8 * w + 8 * k, -26 * w + 8 * k, 14 * w)), 'foreLL': P(rot=(-34 * w + 30 * k, 0, 34 * w)), 'handLL': P(rot=(-20 * w + 40 * k, 0, 0)), 'armLR': P(rot=(-8 * w + 8 * k, 22 * w - 8 * k, -14 * w)), 'foreLR': P(rot=(-34 * w + 30 * k, 0, -34 * w)), 'keys': P(rot=(-40 * w + 70 * j, 0, 0)),
             't1': P(rot=(-6 * tg - 12 * lk, -40 * tg - 10 * lk, 10 * tg)), 't2': P(loc=(0, -0.10 * lk, 0), rot=(-14 * tg - 18 * lk, -26 * tg, 16 * tg)), 't3': P(rot=(-20 * tg - 16 * lk, -8 * tg, 22 * tg + 20 * sn(t * 4) * lk)), 't4': P(rot=(-26 * bump(t, 0.06, 0.18, 0.30) + 40 * bump(t, 0.24, 0.35, 0.44) - 40 * bump(t, 0.42, 0.50, 0.66), 0, -34 * bump(t, 0.05, 0.18, 0.34) + 40 * bump(t, 0.38, 0.48, 0.66))), 'pupL': P(s=1 - 0.52 * (w + k)), 'pupR': P(s=1 - 0.52 * (w + k)), 'glo': P(loc=(0, -0.15 * w, 0.10 * w), s=0.85 + 0.55 * w), 'orb': P(s=TINY), 'puff': P(loc=(0, -0.5, 0), s=max(TINY, 1.15 * bump(t, 0.41, 0.50, 0.72)))}
        for f in FT:
            p['foot' + f] = P(loc=(0, 0, 0))
        return merge(p, ruff(t, 0, 22 * w - 20 * sn_, lean=-16 * w - 4 * sn_, wrap=-10 * w + 34 * sn_), follow_feet(p), cloak(16 * w + 26 * j, 0.25))

    def follow_feet(p, goals={}):                                                                   # shoes stay flat on the floor under a tipping box
        bp, br = world_of(m, p, 'box'); inv = br.inverted(); e = inv.to_euler('XYZ'); out = {}
        for f, q in FT.items():
            g_ = goals.get(f, (0, p['box'][1], 0, 0)); goal = q + V(g_[:3]); lo = inv @ (goal - bp) - (q - m.bones['box'][0]); e = (inv @ _rotm((g_[3], 0, 0))).to_euler('XYZ'); out['foot' + f] = P(loc=tuple(lo), rot=(math.degrees(e.x), math.degrees(e.y), math.degrees(e.z)))
        return out

    def hit(t):
        k = bump(t, 0.0, 0.22, 1.0); r = sn(t * 3) * (1 - t)
        p = {'box': P(loc=(0, 0.12 * k, 0), rot=(-5 * k, 3 * r, 0)), 'lid': P(rot=(-14 + 12 * k, 0, 0)), 'body': P(rot=(8 - 14 * k, 0, 0)), 'chest': P(rot=(3 - 10 * k, 5 * r, 0)), 'neck': P(rot=(-8 * k, 0, 0)), 'head': P(rot=(-10 * k, 8 * r, 0)), 'hair': P(rot=(12 * k, 8 * r, 0)), 'hair2': P(rot=(16 * k, 12 * r, 0)), 'mouth': P(s=(1, 1, 1 + 1.2 * k)), 'lidL': P(rot=(-26 * k, 0, 0)), 'lidR': P(rot=(-26 * k, 0, 0)), 'armUL': P(rot=(12 * k, 10 * k, 0)), 'brol': P(rot=(-22 * k, 12 * r, 0)), 'armUR': P(rot=(-16 * k, 12 * k, 0)), 'tkt': P(rot=(-34 * k, 0, 20 * r)), 'armLL': P(rot=(-26 * k, -14 * k, 0)), 'armLR': P(rot=(-26 * k, 14 * k, 0)), 'keys': P(rot=(-36 * k, 20 * r, 0)), 't2': P(rot=(-12 * k, 0, 10 * r)), 't3': P(rot=(-10 * k, 0, 16 * r)), 't4': P(rot=(20 * k, 0, 24 * r)), 'pupL': P(s=1 - 0.4 * k), 'pupR': P(s=1 - 0.4 * k), 'glo': P(s=0.8 - 0.3 * k)}
        return merge(p, ruff(t, 0, 24 * k), follow_feet(p), cloak(16 * k, 0.25), off)

    def cast(t):
        """Lost property: the box opens as far as it goes and the room starts to circle it."""
        sh = sn(t * 5); q = sn(t)
        return merge({'box': P(rot=(-2, 1.2 * sn(t * 2), 0)), 'lid': P(rot=(-33 + 2.5 * sh, 0, 0)), 'body': P(rot=(15, 0, 0)), 'chest': P(rot=(10, 2 * q, 0)), 'neck': P(rot=(2, 0, 0)), 'head': P(rot=(4 + 1.5 * sh, 6 * q, 0)), 'mouth': P(s=(1.25, 1, 2.4 + 0.5 * sh)), 'lidL': P(rot=(-30, 0, 0)), 'lidR': P(rot=(-30, 0, 0)), 'eyeL': P(s=1.4 + 0.08 * sh), 'eyeR': P(s=1.4 + 0.08 * sh), 'hair': P(rot=(2 * sh, 5 * q, 0)), 'hair2': P(rot=(3 * sh, 7 * q, 0)), 'armUL': P(rot=(4, 14, 0)), 'brol': twirl(360 * t), 'armUR': P(rot=(-10 + 4 * q, 14, 0)), 'tkt': P(rot=(-30 + 10 * sh, 0, 0)), 'armLL': P(rot=(-8, -20 + 7 * sn(t * 2), 16)), 'foreLL': P(rot=(-30, 0, 34)), 'armLR': P(rot=(-8, 16 + 7 * sn(t * 2, 0.5), -16)), 'foreLR': P(rot=(-30, 0, -34)), 'keys': P(rot=(-24 + 12 * sh, 0, 0)),
                      't1': P(rot=(-16 + 4 * sn(t * 2), 0, 0)), 't2': P(rot=(-26 + 8 * sn(t * 2, 0.2), 0, 8 * q)), 't3': P(rot=(-14 + 10 * sn(t * 2, 0.4), 0, 18 * sn(t * 2, 0.1))), 't4': P(rot=(26 + 16 * sn(t * 2, 0.55), 0, 24 * sn(t * 2, -0.1))), 'pupL': P(s=0.62), 'pupR': P(s=0.62), 'glo': P(loc=(0, -0.12, 0.08), s=1.35 + 0.08 * sh), 'orb': P(loc=(0, 0, 0.12 * sn(t * 2)), rot=(0, 0, 360 * t)), 'puff': P(s=TINY)}, ruff(t, 9, 26, 4, lean=-8), cloak(24, t * 2))

    def rage(t):                                                                              # it has not been fed today
        sh = sn(t * 5); c = abs(sn(t * 2))
        return merge(idle(t), {'lid': P(rot=(-14 * c, 0, 0)), 'chest': P(rot=(4, 1.2 * sh, 0)), 'mouth': P(s=(1.1, 1, 1.9)), 'lidL': P(rot=(-26, 0, 0)), 'lidR': P(rot=(-26, 0, 0)), 'eyeL': P(s=1.4), 'eyeR': P(s=1.4), 'pupL': P(s=0.50), 'pupR': P(s=0.50), 't4': P(rot=(14 * sh, 0, 10 * sn(t * 2))), 'glo': P(s=1.35), 'hair2': P(rot=(3 * sh, 0, 0)), 'armLL': P(rot=(-20, 0, 0)), 'armLR': P(rot=(-20, 0, 0)), 'keys': P(rot=(16 * sh, 0, 0))}, ruff(t, 8, 14, 5), cloak(10, t * 2))

    # death: nobody ever claimed her either. The box takes her back down, arms last, burps, and shuts; one glove stays out over the edge
    # and the umbrella comes down on its own and settles on the lid.
    def death(t):
        up = seg(t, 0.0, 0.14); g = seg(t, 0.16, 0.44); g = g * g; op = seg(t, 0.02, 0.16) * (1 - seg(t, 0.44, 0.50)); burp = bump(t, 0.56, 0.62, 0.70); j = bump(t, 0.49, 0.53, 0.60); fl_ = up * (1 - g); sh = sn(t * 14); sag = seg(t, 0.52, 0.72)
        p = {'box': P(loc=(0, 0, -0.17 * sag - 0.03 * j), rot=(2 * j, 3 * sh * op + 4 * sag, 0)), 'lid': P(rot=(-14 - 18 * op + 14 * seg(t, 0.44, 0.50) - 13 * burp, 0, 0)), 'body': P(loc=(0, 0, -1.55 * g), rot=(6 * fl_ * sh, 0, 0), s=(1 - 0.35 * g, 1 - 0.35 * g, 1 - 0.45 * g)), 'chest': P(rot=(-10 * fl_, 8 * fl_ * sh, 0), s=(1 - 0.35 * g, 1 - 0.35 * g, 1 - 0.55 * g)), 'neck': P(rot=(-8 * fl_, 0, 0)), 'head': P(rot=(-6 * fl_, 8 * fl_ * sh, 0), s=1 - 0.25 * g), 'hair': P(rot=(0, 10 * fl_ * sh, 0), s=(1, 1, 1 - 0.80 * g)), 'hair2': P(s=1 - 0.72 * g), 'mouth': P(s=(1.2, 1, 1 + 2.0 * fl_)), 'lidL': P(rot=(-28 * up, 0, 0)), 'lidR': P(rot=(-28 * up, 0, 0)), 'eyeL': P(s=max(TINY, 1.4 - 1.4 * g)), 'eyeR': P(s=max(TINY, 1.4 - 1.4 * g)),
             'armLL': P(rot=(-8 * up, -30 * up + 14 * sh * fl_, 16 * up), s=1 - 0.6 * g), 'foreLL': P(rot=(-44 * up, 0, 30 * up)), 'armLR': P(rot=(-8 * up, 26 * up + 14 * sh * fl_, -16 * up), s=1 - 0.6 * g), 'foreLR': P(rot=(-44 * up, 0, -30 * up)), 'armUL': P(rot=(-10 * up, 30 * up, 0), s=1 - 0.6 * g), 'keys': P(rot=(40 * sh * fl_, 0, 0)), 't1': P(loc=(0, 0.10 * sag, 0), rot=(-26 * op, 0, 0)), 't2': P(rot=(-24 * op, 0, 6 * sag)), 't3': P(rot=(-8 * op, 0, 14 * sag)), 'glo': P(s=max(TINY, 0.85 + 0.6 * op - 1.5 * seg(t, 0.44, 0.56))), 'orb': P(s=TINY), 'puff': P(s=max(TINY, 0.7 * bump(t, 0.49, 0.54, 0.66)))}
        c = 1 - 0.0 * g; p.update({'cl0': P(rot=(0, -10 * fl_, 0)), 'cl1': P(rot=(10 * fl_, 0, 0)), 'cl2': P(rot=(0, 10 * fl_, 0))})
        for b_ in ('rf0', 'rf1', 'rf2', 'rf3', 'rf4'):
            p[b_] = P(s=1 - 0.55 * g)
        for f, (sx, sy) in (('FL', (1, -1)), ('FR', (-1, -1)), ('BL', (1, 1)), ('BR', (-1, 1))):
            p['foot' + f] = P(loc=(sx * 0.22 * sag, sy * 0.16 * sag, 0.17 * sag), rot=(0, 0, sx * -38 * sag))
        def place(bone, holder_pose, wp, wr, a, s=1.0):                                        # carry a bone from where its parent has it to a world place
            par = m.bones[bone][1]; pp, pr = world_of(m, holder_pose, par); rest = m.bones[bone][0] - m.bones[par][0]; bp = pp + pr @ rest; own = holder_pose.get(bone); g_ = bp.lerp(V(wp), a); q0 = pr.normalized().to_quaternion(); q = q0.slerp(_rotm(wr).to_quaternion(), a); lo = pr.inverted() @ (g_ - bp); e = (q0.inverted() @ q).to_euler('XYZ'); ln = [max(0.1, pr.col[i].length) for i in range(3)]
            return P(loc=tuple(lo), rot=(math.degrees(e.x), math.degrees(e.y), math.degrees(e.z)), s=tuple(1 + (s / x - 1) * max(a, 0.0) if a < 1 else s / x for x in ln))
        # the mitten: hooked over the front of the box, ticket still in it
        a = seg(t, 0.20, 0.44); p['foreUR'] = place('foreUR', p, (-0.92, -0.86, 1.66), (100, 0, 6), a); p['tkt'] = P(s=1 - 0.25 * a, rot=(-100 * a + 26 * sh * (1 - a) + 12 * sn(t * 4) * a * (1 - seg(t, 0.6, 0.95)), 0, 0))
        # the umbrella: let go, drifts
        fa = seg(t, 0.18, 0.36); dr = seg(t, 0.36, 0.94); y = 3.9 - 1.55 * dr * dr - 0.35 * dr; p['brol'] = place('brol', p, (0.55 * (1 - dr) + 0.30 * sn(dr * 1.4) * (1 - dr) + 0.10, 0.10, y - 0.92), (10 * (1 - dr), 24 * sn(dr * 1.4) * (1 - dr) + 14 * dr, 60 * dr), fa)
        return p

    m.clip('idle', 3.2, idle, True); m.clip('move', 2 * HOP / 30, move, True); m.clip('attack', 0.62, attack, False); m.clip('hit', 0.36, hit, False)
    m.clip('death', 2.0, death, False); m.clip('cast', 1.6, cast, True); m.clip('rage', 1.2, rage, True)

    def post(path):
        from monlib_b import _pack
        from mon_bosses_lost import ghostly, check
        _pack(path); ghostly(path, 'glow_', 0.70 * max(GLOW) * 0.14, GLOW, hot=(0.80, 1.0, 0.92))
        check(m, [], {'foot' + k: [q + V((0, y, -0.22)) for y in (-0.46, 0.0, 0.20)] for k, q in FT.items()}, 4.4)
    m.post = post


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
