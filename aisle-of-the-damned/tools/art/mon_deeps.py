"""The mushroom people of the Fungal Deeps (see monsters.py): deep sporeling, spore hulk, glowbat, morel stalker.
They live in the dark, so each kind has a light of its own colour: mint, lime, amber-red, gold. Kit: monlib_b.py.

Their lights are one material, 'glowv_*': js/models.js multiplies its emission by the vertex paint, so a light has a hot
core and a deep rim, and one draw call does all of a model's lights. Paint those pieces with lit(colour, 0..1)."""
import math, random
from monlib_b import *
from monlib_b import _hash, _align, _frame
import mon_cellar as _cellar        # its packing: paint and turns in 16 bits, and _GLOW, the light inside a skin (js/mon-glow.js)

CAPM, GILLM, SKINM = 'srfw_mushroom_cap', 'srfw_mushroom_gill', 'srfw_skin'
LIT = 'glowv'; monlib.GLOW_PEAK[LIT] = 1.5; monlib.GLOW_BASE[LIT] = 1.0
ONE = (1.0, 1.0, 1.0)


# ------------------------------------------------------------------ kit
def lit(col, k=1.0):
    """The paint of a light: col with its hue pushed out (the tone map washes brights), its brightest channel at k. 1 blooms, 0.5 is a lamp, 0.1 an ember."""
    l = 0.2126 * col[0] + 0.7152 * col[1] + 0.0722 * col[2]; c = [max(0.0, l + (x - l) * 1.35) for x in col]; pk = max(max(c), 1e-4)
    return tuple(x * k / pk for x in c)


def inner(m, fns):
    """{material: fn(points (n, 3)) -> 0..1}: where that skin is lit from inside. The light takes the hue of the paint there."""
    _cellar.EXTRA[m.name] = {}; _cellar.WITHIN[m.name] = fns


def seam(m, pts, nrm, wid, cols, bone, mat=LIT, up=0.007, sink=0.012, w=None):
    """A ridge laid along a skin: a crack with light in it, a root, a strand. wid(k) = half its width, cols(k) -> (edge, middle), k 0..1."""
    v, cs, n = [], [], len(pts)
    for i in range(n):
        k = i / (n - 1); t = (V(pts[min(n - 1, i + 1)]) - V(pts[max(0, i - 1)])).normalized(); u = V(nrm[i]); s = t.cross(u).normalized() * wid(k); e, c = cols(k)
        v += [V(pts[i]) - s - u * sink, V(pts[i]) + u * up, V(pts[i]) + s - u * sink]; cs += [e, c, e]
    N_ = [V(x) for x in nrm]; P_ = [V(p) for p in pts]
    near = lambda c: N_[min(range(n), key=lambda i: (P_[i] - c).length)]
    return raw(m, v, [[j * 3 + a, j * 3 + a + 1, j * 3 + a + 4, j * 3 + a + 3] for j in range(n - 1) for a in (0, 1)], cs, bone, mat, out=near, w=[w] * len(v) if w else None, aok=0.3)


def raw(m, verts, faces, cols, bone=None, mat=SKINM, out=None, w=None, thr=180, tint=None, aok=1.0, vn=None):
    """A piece from bare vertices and faces, one-sided. out: a point inside it, or fn(centre) -> which way is outside."""
    v = [V(p) for p in verts]; F = []
    for f in faces:
        c = sum((v[i] for i in f), Vector((0, 0, 0))) / len(f); n = Vector((0, 0, 0))
        for a, b_ in zip(f[1:], f[2:]):
            n += (v[a] - v[f[0]]).cross(v[b_] - v[f[0]])
        if n.length < 1e-10:
            continue
        d = out(c) if callable(out) else c - V(out) if out is not None else n
        F.append(list(f) if n.dot(V(d)) >= 0 else list(f)[::-1])
    pc = dict(v=v, f=F, col=ONE if mat == LIT else cols[0], bone=bone or 'root', mat=mat, fuse=None, thr=thr, tint=0.0 if mat == LIT else tint if tint is not None else m.tint, aok=aok, vc=[tuple(c) for c in cols])
    if w: pc['w'] = w
    if vn: pc['vn'] = vn
    m.pieces.append(pc); return pc


def grid(nu, nv, closed=False, skip=()):
    """Faces of a (nu + 1) x (nv + 1) grid (nu x (nv + 1) when closed), v running fastest."""
    R_ = nv + 1; k = nu if closed else nu + 1
    return [[i * R_ + j, (i + 1) % k * R_ + j, (i + 1) % k * R_ + j + 1, i * R_ + j + 1] for i in range(nu) for j in range(nv) if (i, j) not in skip]


def turned(m, prof, cols, bone, base, axis, n=10, mat=LIT, scale=(1, 1, 1), wob=None, thr=180, aok=1.0, rot=None):
    """A lathe with a colour per ring (cols: one colour or fn(k) each). wob(i, k) -> (radius factor, height added)."""
    F = rot if rot is not None else _align(V(axis)); base = V(base); v, c, st = [], [], []
    for i, (r, z) in enumerate(prof):
        st.append(len(v)); cc = cols[min(i, len(cols) - 1)]
        for k in range(1 if r <= 1e-6 else n):
            a = math.tau * k / n; f, dz = wob(i, k) if wob and r > 1e-6 else (1.0, 0.0)
            v.append(base + F @ V((r * f * math.cos(a) * scale[0], r * f * math.sin(a) * scale[1], (z + dz) * scale[2]))); c.append(cc(k) if callable(cc) else cc)
    fs = []
    for i in range(len(prof) - 1):
        a, b_ = st[i], st[i + 1]; la, lb = prof[i][0] <= 1e-6, prof[i + 1][0] <= 1e-6
        for k in range(n):
            q = (k + 1) % n
            if la and lb: break
            fs.append([a, b_ + q, b_ + k] if la else [a + k, a + q, b_] if lb else [a + k, a + q, b_ + q, b_ + k])
    # profiles run from the outside in, axis up: counter-clockwise from above is outside
    pc = raw(m, v, fs, c, bone, mat, out=None, thr=thr, aok=aok); return pc


def spot(m, p, n, r, col, bone, core=None, h=0.42, k=10, mat=LIT, rim=None, peak=0.95):
    """A raised spot. As a light it has a pale hot core and a deep rim; as skin (rim given) a dirty lower edge."""
    if mat == LIT:
        core = core or light(col, 0.55); cs = [lit(col, 0.12), lit(col, 0.5), lit(core, peak)]
    else:
        cs = [rim or dark(col, 0.55), col, light(col, 0.25)]
    return turned(m, [(r * 1.04, -0.012), (r * 0.74, r * h * 0.72), (0, r * h * 1.1)], cs, bone, p, n, k, mat)


def bulb(m, p, r, col, bone, core=None, n=7):
    """A hanging light: fat end down, hottest in its belly."""
    return turned(m, [(0, -r), (r * 0.72, -r * 0.7), (r, 0), (r * 0.45, r * 0.8), (0, r * 1.5)], [lit(col, 0.45), lit(core or light(col, 0.5), 0.95), lit(col, 0.7), lit(col, 0.3), lit(col, 0.12)], bone, V(p), (0, 0, 1), n)


def eye(m, c, d, rx, ry, col, bone, lidbone, lid, roll=0.0, top=0.45, bot=0.6, slant=0.0, pupil=(0.3, 0.3), look=(0, 0), depth=0.8, n=12, core=None, glint=0.0, lidk=1.13, seg_=8):
    """A lit eye deep between two lids. d looks, roll turns it; top / bot = how far the lids stand open (0 shut, 1 wide), slant tilts the
    upper one (+ = angry on the +X side when mirrored by roll). The cut of each lid moves with `bone`, its root with `lidbone`: squash the
    eye bone in z and the lids really close."""
    c, d = V(c), V(d).normalized(); up = Matrix.Rotation(rad(roll), 3, d) @ V((0, 0, 1)); F = _frame(d, up); dp = depth * min(rx, ry) if depth < 2 else depth
    core = core or light(col, 0.6); v, cs, fs = [], [], []; A = (100, 74, 50, 26, 0); K = (0.05, 0.3, 0.62, 0.9, 1.0)
    turned(m, [(math.sin(rad(a)), math.cos(rad(a)) * dp / rx) for a in A], [lit(mix(col, core, max(0, (k - 0.5) * 1.6)), k) for k in K], bone, c, d, n, LIT, scale=(rx, ry, rx), rot=F)
    if pupil:
        x, y = look; z = math.sqrt(max(0.05, 1 - x * x - y * y)); q = c + F @ V((rx * x, ry * y, dp * z * 0.985)); nn = (F @ V((x / rx, y / ry, z / dp))).normalized()
        turned(m, [(1.0, 0), (0.86, 0.14), (0, 0.2)], [(0.004, 0.002, 0.006)], bone, q, nn, max(14, n) if n > 13 else 8 if min(rx, ry) < 0.06 else 15, LIT, scale=(pupil[0] * rx, pupil[1] * ry, min(rx, ry) * 0.6), rot=_frame(nn, F @ V((0, 1, 0))))
    if glint:
        x, y = look[0] - 0.24, look[1] + 0.32; z = math.sqrt(max(0.05, 1 - x * x - y * y)); q = c + F @ V((rx * x, ry * y, dp * z))
        turned(m, [(1.0, 0), (0, 0.4)], [ONE], bone, q + d * 0.004, d, 6, LIT, scale=(glint * rx, glint * rx, glint * rx))
    for sg, cut, sl in ((1, top, slant), (-1, bot, 0)):                                               # the lids: shells a little bigger than the ball
        if cut is None: continue
        v, cs, w = [], [], []
        for i in range(seg_ + 1):
            ph = math.pi * i / seg_; X, Y = math.cos(ph), math.sin(ph); y1 = min(Y, max(-0.3, cut + sl * X)) * sg; Y *= sg
            for q, (t, kk, dd) in enumerate(((0, 1.04, 1.0), (0.45, 1.0, 1.0), (1, 1.0, 1.12), (1, 0.86, 0.55))):
                y = Y + (y1 - Y) * t; x = X * (1.0 if t == 0 else 0.99); z = math.sqrt(max(0.0, 1 - min(1, x * x + y * y))) if t else -0.25
                v.append(c + F @ V((rx * lidk * kk * x, ry * lidk * kk * y, dp * lidk * z * (1 if q < 3 else 0.9)))); cs.append(dark(lid, dd) if dd <= 1 else light(lid, 0.12)); w.append({lidbone: 1.0} if q == 0 else {lidbone: 0.5, bone: 0.5} if q == 1 else {bone: 1.0})
        raw(m, v, grid(seg_, 3), cs, None, SKINM, out=c - d * dp * 0.4, w=w, aok=0.35)


def horn(m, pts, r0, col, tip, bone, n=5, mat=SKINM, w=None):
    """A claw or a thorn: a bent cone that darkens or lightens to its tip."""
    P_ = [V(p) for p in pts]; v, cs = [], []
    for i, p in enumerate(P_[:-1]):
        t = i / (len(P_) - 1); F = _align(P_[i + 1] - P_[max(0, i - 1)])
        for k in range(n):
            a = math.tau * k / n; v.append(p + F @ V((math.cos(a), math.sin(a), 0)) * r0 * (1 - t) ** 0.8); cs.append(mix(col, tip, t))
    v.append(P_[-1]); cs.append(tip); L = len(P_) - 1; fs = []
    for i in range(L):
        for k in range(n):
            q = (k + 1) % n; fs.append([i * n + k, i * n + q, (i + 1) * n + q, (i + 1) * n + k] if i < L - 1 else [i * n + k, i * n + q, L * n])
    ax = lambda c: c - min((P_[i].lerp(P_[i + 1], 0.5) for i in range(L)), key=lambda q: (q - c).length)
    return raw(m, v, fs, cs, bone, mat, out=ax, w=[w] * len(v) if w else None)


def hand(m, bone, off, rot=(0, 0, 0)):
    """An '@' target for legs() used on an arm: the wrist moves by off and turns by rot about itself, not about the floor."""
    c = m.bones[bone][0]; ball, heel = m.sole; piv = V((0, -ball if rot[0] > 0 else heel, -c.z)); Rf = Euler([rad(a) for a in rot], 'XYZ').to_matrix()
    o = V(off) - (piv - Rf @ piv); return P((o.x, o.y, o.z), rot)


def grin(m, pts, n, L, r, bone, col=C('#efe6cc'), up=False, jag=0.35, seed=1, mat=SKINM):
    """Peg teeth along a mouth line, stained at the gum."""
    rnd = random.Random(seed); P_ = [V(p) for p in pts]; F_ = []
    for i in range(len(P_) - 1):
        for j in range(8):
            F_.append(P_[i].lerp(P_[i + 1], j / 8))
    F_.append(P_[-1])
    for i in range(n):
        p = F_[int((i + 0.5) / n * (len(F_) - 1))]; k = 1 + rnd.uniform(-jag, jag); d = V((rnd.uniform(-0.14, 0.14), 0, 1 if up else -1))
        horn(m, [p - d * r * 0.5, p + d * L * k * 0.62, p + d * L * k], r, mix(col, C('#6a4a2a'), 0.55), light(col, 0.2), bone, 5, mat)


def pulse_(t, a, b_, c, d):
    """0 -> 1 over a..b, held to c, back by d."""
    return seg(t, a, b_) * (1 - seg(t, c, d))


def cells(Q, seed=1):
    """Distance to the nearest and second nearest point of a jittered grid (n, 3): how far to a cell's wall."""
    i = np.floor(Q); d1 = np.full(len(Q), 9.0); d2 = np.full(len(Q), 9.0)
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for dz in (-1, 0, 1):
                j = i + (dx, dy, dz); c = j + 0.5 + 0.33 * np.stack([_hash(j[:, 0], j[:, 1], j[:, 2], seed + k) for k in range(3)], 1)
                d = np.linalg.norm(Q - c, axis=1); near = d < d1
                d2 = np.where(near, d1, np.minimum(d2, d)); d1 = np.where(near, d, d1)
    return d1, d2


def n1(p, f, seed=0):
    """vnoise at one point."""
    return float(vnoise(np.array([tuple(p)]), f, seed)[0])


def s_cords(a, b_, n, amp, reach=0.12, seed=0):
    """Fibres along a limb a -> b: n cords round it, wandering a little."""
    a, b_ = np.array(V(a)), np.array(V(b_)); ab = b_ - a; L = np.linalg.norm(ab); ab = ab / L; u = np.cross(ab, (0.3, 0.2, 1.0)); u /= np.linalg.norm(u); w = np.cross(ab, u)

    def fn(P_, N_):
        q = P_ - a; t = q @ ab; r = q - np.outer(t, ab); d = np.linalg.norm(r, axis=1); an = np.arctan2(r @ w, r @ u)
        return amp * (1 - 2 * np.abs(np.sin(an * n / 2 + 2.2 * vnoise(P_, 5, seed) + seed)) ** 1.4) * (d < reach) * sstep(t, -0.02, 0.05) * (1 - sstep(t, L - 0.05, L + 0.02))
    return fn


def tones(P_, C_, col, k):
    """C_ moved toward col by k (n,)."""
    return C_ + (np.array(col) - C_) * np.clip(k, 0, 1)[:, None]


SHELF = [C('#d8c8a4'), C('#4a2414'), C('#8e3a16'), C('#d8661c'), C('#a8481a'), C('#f0a03a'), C('#fff0cc')]


def shelf(m, p, out, R_, D, bone, seed=1, th=0.07, cup=0.1, nu=16, arc=112, cols=None, tilt=0.24, w=None, fat=0.0):
    """A bracket fungus: rooted 4 cm deep in a collar of mycelium, ringed like a tree, with a fat rolled lip and pale pores below. fat: how much thicker the root is."""
    p, out = V(p), V(out).normalized(); out = (out - V((0, 0, tilt))).normalized(); up = V((0, 0, 1)); up = (up - out * up.dot(out)).normalized(); side = out.cross(up); ph = seed * 1.7
    cols = cols or SHELF; PORE = C('#f4e4bc'); PORED = C('#c8a878'); v, cs = [], []
    # (how far out, height over the mid surface in th, colour)
    rows = [(0.0, 0.62, cols[0]), (0.2, 0.6, cols[1]), (0.42, 0.52, cols[2]), (0.62, 0.5, cols[3]), (0.75, 0.42, cols[4]), (0.9, 0.42, cols[5]), (1.0, 0.0, cols[6]), (0.92, -0.42, PORE), (0.1, -0.7, PORED)]
    if nu < 14: rows = [rows[i] for i in (0, 1, 3, 4, 5, 6, 7, 8)]
    for i in range(nu + 1):
        a = rad(-arc + 2 * arc * i / nu); wob = 1 + 0.05 * math.sin(a * 3 + ph) + 0.03 * math.sin(a * 7 + ph * 2)
        for r, h, c in rows:
            q = r * (1 + (wob - 1) * r); x, y = math.sin(a) * R_ * q, math.cos(a) * D * q
            z = cup * D * r * r * (0.4 + 0.6 * math.cos(a * 0.8)) + 0.05 * R_ * math.sin(a * 4 + ph) * r ** 3 + h * th * (1.15 - 0.3 * r) * (1 + fat * (1 - r) * (1.0 if h < 0 else 0.45))
            v.append(p + side * x + out * (y - 0.045) + up * z); cs.append(dark(c, 0.9 + 0.2 * abs(math.sin(i * 2.4 + seed + r * 9))))
    return raw(m, v, grid(nu, len(rows) - 1), cs, bone, CAPM, out=None, aok=0.25, w=[w] * len(v) if w else None)


def bracket(m, p, out, R_, D, bone, seed=1, th=0.07, cup=0.1, nu=18, tilt=0.38, small=False):
    """A bracket fungus with no cut edge: a kidney all the way round, its back third inside the wood. Growth bands from the root out,
    a fat wavy lip, pale pores below. p = where it leaves the wood, R_ = half its width, D = how far it stands out."""
    p, out = V(p), V(out).normalized(); out = (out - V((0, 0, tilt))).normalized(); up = V((0, 0, 1)); up = (up - out * up.dot(out)).normalized(); side = out.cross(up); ph = seed * 1.7
    rows = [(0.0, 0.75, C('#4a2a1c')), (0.3, 0.62, C('#3c1a12')), (0.46, 0.44, C('#8e3514')), (0.58, 0.52, C('#df6a1c')), (0.68, 0.36, C('#7c2a12')), (0.8, 0.46, C('#ee8a2c')), (0.91, 0.4, C('#f2c27a')), (1.0, 0.04, C('#fff0cc')), (0.92, -0.4, C('#ffa04a')), (0.8, -0.5, C('#ffdc94')), (0.4, -0.75, C('#f0b468')), (0.0, -1.1, C('#8a4a28'))]      # below: an orange hem, warm cream, a pore in every other sector
    if small: rows = [rows[i] for i in (0, 2, 3, 4, 5, 7, 9, 11)]
    v, cs, k = [], [], len(rows)
    for i in range(nu):
        a = math.tau * i / nu; ca, sa = math.cos(a), math.sin(a); wob = 1 + 0.07 * math.sin(a * 3 + ph) + 0.04 * math.sin(a * 5 + ph * 2)
        for r, h, c in rows:
            q = r * (1 + (wob - 1) * r); x = sa * R_ * q * (1 + 0.12 * max(0, ca)); kb = float(sstep(np.array(ca), -0.8, 0.8)); y = D * q * ((0.45 + 0.42 * kb) * ca + 0.2 * sa * sa) + D * 0.3 * r
            z = cup * D * r * r * (0.4 + 0.6 * ca) + 0.075 * R_ * math.sin(a * 3 + ph) * r ** 3 + h * th * (1.25 - 0.45 * r)
            v.append(p + side * x + out * (y - 0.05) + up * z); cs.append(dark(c, 0.84 + 0.26 * abs(math.sin(i * 2.4 + seed + r * 5)) if h > -0.45 else 1.08 if i % 2 else 0.74))
    skip = {(i, j) for i in range(nu) for j in range(k - 1) if math.cos(math.tau * (i + 0.5) / nu) < -0.6}      # what is deep in the wood is not made
    return raw(m, v, grid(nu, k - 1, True, skip), cs, bone, CAPM, out=None, aok=0.25)


def tiny(m, p, d, s, bone, cap, stem=C('#e8dcc0'), glow=False, w=None):
    """A small mushroom growing on something bigger."""
    F = _align(V(d)); p = V(p); q = p + F @ V((0, 0, 0.12 * s)); ax = F @ V((0, 0, 1)); k = len(m.pieces)
    turned(m, [(0.034 * s, -0.02), (0.022 * s, 0.125 * s)], [dark(stem, 0.6), stem], bone, p, ax, 6, SKINM)
    prof = [(0.02, -0.008), (0.082, -0.026), (0.092, 0.002), (0.062, 0.05), (0, 0.072)]
    turned(m, [(r * s, z * s) for r, z in prof], [lit(cap, 0.7), lit(cap, 0.35), lit(cap, 0.3), lit(cap, 0.6), lit(light(cap, 0.5), 0.95)] if glow else [dark(stem, 0.5), dark(cap, 0.5), dark(cap, 0.8), cap, light(cap, 0.2)], bone, q, ax, 9, LIT if glow else CAPM)
    if w:
        for pc in m.pieces[k:]: pc['w'] = [w] * len(pc['v'])


def tufts(m, group, n, L, r, flow, region, root, tip, lift=0.35, curl=0.6, droop=(0, 0, -1), spacing=0.07, seed=1, hump=0.55, soft=0.7, mat='srfw_fur', at=None):
    """A coat of few, fat, curved locks: a raised spine, widest a third of the way out, dark where they root and light at the
    tip. root / tip: a colour or fn(point). at: a list of points to root them near instead of strewing them."""
    def run(skins):
        sk = skins[group]; rnd = random.Random(seed); got = []; v, f, W_, vc, nr = [], [], [], [], []
        if at is None: order = list(range(len(sk.V))); rnd.shuffle(order)
        else: order = [min(range(len(sk.V)), key=lambda i, q=V(q): (Vector(sk.V[i]) - q).length) for q in at]
        for vi in order:
            if len(got) >= n: break
            p = Vector(sk.V[vi]); nn = Vector(sk.N[vi])
            if at is None and (rnd.random() > region(p, nn) or any((q - p).length < spacing for q in got)): continue
            got.append(p); d = V(flow(p, nn)); d = d - nn * d.dot(nn); d = d.normalized() if d.length > 1e-4 else nn.orthogonal()
            d = (d + Vector([rnd.uniform(-0.16, 0.16) for _ in range(3)])).normalized(); d = (d * (1 - lift) + nn * lift).normalized(); k = rnd.uniform(0.8, 1.25); LL, rr = L * k, r * rnd.uniform(0.85, 1.2)
            q = p - nn * r * 0.45; o = len(v); cr, ct = (c(p) if callable(c) else c for c in (root, tip)); wt = sk.wd(sk.W[vi]); sh = rnd.uniform(0.9, 1.1)
            for i, (t, w) in enumerate(((0.0, 0.78), (0.36, 1.0), (0.72, 0.62), (1.0, 0.0))):
                side = d.cross(nn).normalized() if d.cross(nn).length > 1e-4 else d.orthogonal(); up_ = side.cross(d).normalized(); c = tuple(x * sh for x in mix(cr, ct, t ** 0.8))
                if i < 3:
                    for e, h in ((side, 0), (up_, 1), (-side, 0)):
                        v.append(q + e * rr * w * (hump if h else 1)); vc.append(c if h else dark(c, 0.8)); nr.append((nn * soft + (e * 0.8 + up_ * 0.35) * (1 - soft)).normalized())
                else: v.append(q); vc.append(c); nr.append((nn * soft + up_ * (1 - soft)).normalized())
                d = (d + V(droop) * curl * 0.4).normalized(); q = q + d * LL * (0.36, 0.36, 0.28, 0)[i]
            W_ += [wt] * 10
            for a in (0, 1): f += [[o + a, o + a + 1, o + a + 4, o + a + 3], [o + 3 + a, o + 4 + a, o + 7 + a, o + 6 + a], [o + 6 + a, o + 7 + a, o + 9]]
        for fc in f:
            a, b_, c_ = v[fc[0]], v[fc[1]], v[fc[2]]
            if (b_ - a).cross(c_ - a).dot(nr[fc[0]] + nr[fc[1]]) < 0: fc.reverse()
        if v: pc = dict(v=v, f=f, col=(0.5, 0.5, 0.5), bone='root', mat=mat, fuse=None, thr=180, tint=m.tint, aok=0.45, w=W_, vc=vc, vn=nr); m.pieces.append(pc); m.late.append(pc)
    m.later(run)


# ------------------------------------------------------------------ mon_deep_glowbat
# Two halves of one toadstool that learned to flap: a bat's outline, fingers and thumb claw, in fly-agaric red. The lamp
# inside leaks out between the gills underneath, and it flares when the thing screams or folds up to strike.

@model('mon_deep_glowbat', tris=8600, size=0.9)
def mon_deep_glowbat(m):
    b(m)
    WINE = C('#4a0a2a'); CRIM = C('#b01c3c'); HOT = C('#e8622a'); SPOT = C('#fff2da'); FUZZ = C('#7c6596'); LILAC = C('#c9b8de'); FROST = C('#eee4f6'); PALE = C('#bba8cc'); IVORY = C('#f6ecd0'); APR = C('#ffb468'); ROOT_ = C('#1c0a20'); BOUNCE = C('#c8683a'); AMB = C('#ff8a2a'); EYE = C('#ff7a1c'); INK = C('#170a16'); CLAW = C('#e8d8b8'); SHADE = C('#46335c')
    m.alias = {GILLM: SKINM}; FM = 'srfw_fur'; O_ = V((0, 0, 1.38)); K = 1.24; B = lambda x, y, z: O_ + (V((x, y, z)) - O_) * K
    # the head is a third bigger than the body asks for: from high up the face has to win against the wings
    HK = 1.3; HC = B(0, -0.1, 1.45); H = lambda x, y, z: HC + (B(x, y, z) - HC) * HK + V((0, -0.05, 0.035)); hr = lambda *r: tuple(q * HK for q in r)
    m.bone('body', B(0, 0, 1.34)); m.bone('head', B(0, -0.1, 1.42), 'body'); m.bone('jaw', H(0, -0.17, 1.36), 'head'); m.bone('eyes', H(0, -0.2, 1.475), 'head'); m.bone('earL', H(0.09, -0.06, 1.55), 'head'); m.bone('earR', H(-0.09, -0.06, 1.55), 'head')
    m.bone('tail', B(0, 0.14, 1.26), 'body'); m.bone('tail2', B(0, 0.24, 1.14), 'tail'); m.bone('feet', B(0, 0.05, 1.2), 'body')
    g = m.group('fuzz', voxel=0.0135, tris=1500, smooth=3)
    m.ell(B(0, 0.05, 1.31), (0.18, 0.235, 0.18), FUZZ, 'body', fuse=g, mat=FM, sub=3); m.ell(H(0, -0.1, 1.45), hr(0.205, 0.18, 0.175), LILAC, 'head', fuse=g, mat=FM, sub=3); m.ell(H(0, -0.215, 1.405), hr(0.105, 0.085, 0.062), FROST, 'head', fuse=g, mat=FM); m.ell(H(0, -0.185, 1.34), hr(0.09, 0.085, 0.042), PALE, 'jaw', fuse=g, mat=FM)
    for sx in (1, -1): m.ell(H(sx * 0.085, -0.19, 1.545), hr(0.07, 0.05, 0.026), mix(LILAC, FROST, 0.35), 'head', rot=(0, sx * -24, 0), fuse=g, mat=FM)      # brows
    m.tube([B(0, 0.18, 1.27), B(0, 0.26, 1.2), B(0, 0.32, 1.1)], [0.085, 0.06, 0.02], FUZZ, fuse=g, mat=FM, n=8, bones=['tail', 'tail', 'tail2'])
    m.paint(B(0, -0.08, 1.23), (0.16, 0.18, 0.15), PALE, 0.8, group=g); m.paint(H(0, -0.265, 1.372), hr(0.11, 0.07, 0.02), INK, 1, 0.6, group=g)
    m.sculpt(g, s_groove([H(-0.075, -0.225, 1.372), H(-0.04, -0.28, 1.366), H(0.04, -0.28, 1.366), H(0.075, -0.225, 1.372)], 0.026, 0.06)); m.paint(H(0, -0.24, 1.368), hr(0.12, 0.11, 0.036), INK, 1, 0.8, group=g); m.paint(H(0, -0.2, 1.366), hr(0.07, 0.07, 0.03), C('#c02a10'), 1, 0.4, group=g)      # a mouth to open: black and deep
    for sx in (1, -1): m.paint(B(sx * 0.15, 0.1, 1.27), (0.1, 0.22, 0.12), BOUNCE, 0.55, 0.3, group=g)      # what the wings throw back on the flanks
    m.paint(H(0, -0.29, 1.432), hr(0.04, 0.05, 0.024), INK, 0.9, 0.6, group=g)                                                                    # nose leaf
    for sx in (1, -1):
        m.sculpt(g, s_bulge(H(sx * 0.082, -0.235, 1.475), 0.085, -0.04)); m.paint(H(sx * 0.082, -0.235, 1.472), 0.11, INK, 0.95, 0.7, group=g)
    # the coat: few, fat locks, each with a body of its own: a mane swept back from the brow, cheeks flung out, a bib, a mantle over the wing roots
    mane = lambda p, a=HC: p.z > a.z + 0.13 and p.y > a.y - 0.13
    tufts(m, 'fuzz', 17, 0.2, 0.062, lambda p, n: V((0.7 * n.x, 1.0, 0.25)), lambda p, n: float(mane(p)), dark(LILAC, 0.55), mix(LILAC, FROST, 0.6), lift=0.34, curl=0.65, spacing=0.078, seed=11)
    tufts(m, 'fuzz', 18, 0.22, 0.062, lambda p, n: V((1.0 * n.x, 0.55, -0.35)), lambda p, n: float(HC.y - 0.12 < p.y < HC.y + 0.16 and HC.z - 0.17 < p.z < HC.z + 0.16 and abs(p.x) > 0.15), SHADE, FROST, lift=0.4, curl=0.35, spacing=0.08, seed=8)
    tufts(m, 'fuzz', 15, 0.2, 0.06, lambda p, n: V((0.25 * n.x, 0.1, -1.0)), lambda p, n: float(p.y < 0.06 and 1.02 < p.z < HC.z - 0.17 and n.y < 0.2), SHADE, FROST, lift=0.32, curl=0.35, droop=(0, -0.5, -0.8), spacing=0.082, seed=5)
    tufts(m, 'fuzz', 24, 0.24, 0.07, lambda p, n: V((0.9 * n.x, 0.8, 0.05)), lambda p, n: float(0.02 < p.y < 0.42 and p.z > 1.3 and n.z > 0.1), SHADE, LILAC, lift=0.4, curl=0.35, spacing=0.078, seed=15)
    tufts(m, 'fuzz', 20, 0.17, 0.06, lambda p, n: V((0.3 * n.x, 0.8, -0.7)), lambda p, n: float(p.y > 0.0 and p.z <= 1.32), dark(SHADE, 0.8), FUZZ, lift=0.28, curl=0.4, spacing=0.08, seed=3)
    for sx, e in ((1, 'earL'), (-1, 'earR')):
        # narrow, slanting, furious
        eye(m, H(sx * 0.083, -0.2, 1.48), (sx * 0.32, -1, 0.42), 0.122, 0.094, EYE, 'eyes', 'head', C('#6a527e'), roll=sx * 20, top=0.24, bot=0.6, pupil=(0.12, 0.64), look=(-sx * 0.12, -0.04), core=C('#fff0a0'), n=16, glint=0.12)
        horn(m, [H(sx * 0.047, -0.27, 1.392), H(sx * 0.05, -0.298, 1.335), H(sx * 0.036, -0.28, 1.262)], 0.036, C('#d8bc8a'), IVORY, 'head', 7)
        horn(m, [H(sx * 0.02, -0.25, 1.35), H(sx * 0.018, -0.262, 1.385)], 0.014, C('#c8a880'), SPOT, 'jaw', 4)
        # ears: a chanterelle cut open. A curved cup, ribs that fork on their way out, a wavy rolled lip nicked twice;
        # nearly black down in the root, apricot only where the lamp of the wings gets to it
        o = H(sx * 0.095, -0.02, 1.505); F = _frame(V((sx * 0.62, 0.05, 0.78)), V((sx * 0.34, 1, 0.1))); HE = 0.46; NC = 14; RV = (0.0, 0.14, 0.3, 0.46, 0.62, 0.77, 0.9, 1.0)
        def ear(u, v_, back=0.0, sx=sx, o=o, F=F):
            w = float(np.interp(v_, (0, 0.2, 0.42, 0.62, 0.8, 0.92, 1.0), (0.055, 0.105, 0.124, 0.104, 0.062, 0.026, 0.002))) * 1.18; e_ = abs(u) ** 6
            w *= 1 - e_ * (0.34 * math.exp(-((v_ - 0.56) / 0.07) ** 2) * (u > 0) + 0.26 * math.exp(-((v_ - 0.36) / 0.06) ** 2) * (u < 0)) + 0.07 * e_ * math.sin(v_ * 21 + sx)
            return o + F @ V((sx * (w * u + 0.07 * v_ * v_), 0.085 * (1 - u * u) * (1 - 0.6 * v_) - 0.02 * v_ * v_ + back - 0.02 * e_, HE * v_ - 0.03))
        v, cs = [], []
        for i in range(NC + 1):
            for t in RV:
                q4, q2 = 0.5 + 0.5 * math.cos(math.tau * (i - 2) / 4), 0.5 + 0.5 * math.cos(math.tau * (i - 1) / 2); k = float(sstep(np.array(t), 0.36, 0.6)); h = (q4 * (1 - k) + q2 * k) * min(1, t * 5)
                v.append(ear(2 * i / NC - 1, t, -0.017 * h * (1 - 0.5 * t))); c = mix(ROOT_, C('#8a2450'), min(1, t / 0.5)); c = mix(c, C('#f0788c'), max(0, min(1, (t - 0.25) / 0.3))); c = mix(c, C('#ffd0c0'), max(0, (t - 0.6) / 0.3) if t < 0.9 else 1.0); cs.append(dark(c, 0.3 + 0.95 * h))
        raw(m, v, grid(NC, len(RV) - 1), cs, e, SKINM, out=lambda c, F=F: F @ V((0, -1, 0)), aok=0.5)
        BV = (0.0, 0.2, 0.45, 0.72, 1.0)      # the back is a padded cushion of short lilac fur, not the other side of a card
        v = [ear(i / 4 - 1, t, 0.052 * max(0.0, 1 - (i / 4 - 1) ** 2) ** 0.5 * (1 - 0.75 * t)) for i in range(9) for t in BV]; raw(m, v, grid(8, 4), [mix(mix(SHADE, LILAC, min(1, t * 1.3)), C('#d88a72'), 0.55 * abs(i / 4 - 1) ** 3) for i in range(9) for t in BV], e, FM, out=lambda c, F=F: F @ V((0, 1, 0)), aok=0.4)
        LIP = [(-1, t) for t in (0.04, 0.2, 0.31, 0.37, 0.46, 0.62, 0.78, 0.92)] + [(0, 1.0)] + [(1, t) for t in (0.92, 0.78, 0.66, 0.56, 0.47, 0.3, 0.14, 0.02)]; LP = [ear(*q) for q in LIP]; v, cs = [], []
        for i, p in enumerate(LP):
            d = (LP[min(len(LP) - 1, i + 1)] - LP[max(0, i - 1)]).normalized(); G_ = _frame(d, F @ V((0, 1, 0))); r = 0.0105 * (1 - 0.5 * LIP[i][1] ** 4) * (1 + 0.25 * math.sin(i * 2.2)) * (0.6 if i in (0, 16) else 1)
            for k in range(5):
                a = math.tau * k / 5; v.append(p + G_ @ V((r * math.cos(a), r * math.sin(a), 0))); cs.append(mix(C('#a05878'), C('#ffdcd0'), min(1, LIP[i][1] * 1.3) * (0.75 + 0.25 * math.sin(a))))
        raw(m, v, [[i * 5 + k, i * 5 + (k + 1) % 5, i * 5 + 5 + (k + 1) % 5, i * 5 + 5 + k] for i in range(len(LP) - 1) for k in range(5)], cs, e, SKINM, out=lambda c, LP=LP: c - min(((a_ + b_) / 2 for a_, b_ in zip(LP, LP[1:])), key=lambda q: (q - c).length), aok=0.3)
    tufts(m, 'fuzz', 8, 0.15, 0.05, lambda p, n: V((0.6 * n.x, 0.8, 0.5)), None, SHADE, mix(LILAC, FROST, 0.4), lift=0.4, curl=0.7, seed=12, at=[H(sx * x, y, 1.6) for sx in (1, -1) for x, y in ((0.05, -0.06), (0.1, -0.1), (0.15, -0.07), (0.12, 0.02))])      # fur round their roots
    # ---- wings
    # half a toadstool each: domed, the rim rolled down, and past the rim the ends of the gills, alight
    A0, A1 = rad(-46), rad(80); FR = [0.56, 0.92, 0.88, 0.75, 0.5]; NU = 28; S = V((0.09, 0.03, 1.4))
    def rim_(u):                                                                                      # claw, long finger, then shallow scallops between three more
        q = min(3.9999, max(0, u * 4)); i = int(q); k = q - i; r = FR[i] + (FR[i + 1] - FR[i]) * k; s = math.sin(math.pi * k)
        return r + (0.08 * s if i == 0 else -0.105 * r * s ** 0.9)
    fing = lambda u: math.exp(-((u * 4 - round(u * 4)) / 0.1) ** 2)
    def place(sx, u, v, dz=0.0):
        a = A0 + (A1 - A0) * u; R0 = 0.66 * (1 - 0.25 * (u - 0.4) ** 2); r = v * ((1 - v ** 1.5) * R0 + v ** 1.5 * rim_(u)) * 0.92
        z = 0.235 * math.sin(min(1.0, v / 0.66) * math.pi / 2) - 0.2 * max(0.0, (v - 0.56) / 0.44) ** 2 - 0.1 * (u * 2 - 1) ** 2 * v - 0.13 * max(0.0, (u - 0.74) / 0.26) ** 2 * min(1, v * 1.4) + 0.012 * fing(u) * min(1, v * 5) * (1 - 0.5 * v)
        return V((sx * (S.x + r * math.cos(a)), S.y + r * math.sin(a), S.z + z + dz))
    for sx, s_ in ((1, 'L'), (-1, 'R')):
        w1 = m.bone('wing%s1' % s_, (sx * 0.1, 0.03, 1.4), 'body'); w2 = m.bone('wing%s2' % s_, (sx * 0.44, 0.04, 1.49), w1); f1 = m.bone('flare%s1' % s_, (sx * 0.1, 0.03, 1.4), w1); f2 = m.bone('flare%s2' % s_, (sx * 0.44, 0.04, 1.49), w2)
        def wt(p, a=w1, b_=w2):
            k = float(sstep(abs(p.x), 0.32, 0.6)); return {a: 1 - k, b_: k} if 0 < k < 1 else {b_ if k else a: 1.0}
        pt = lambda u, v, dz=0.0, sx=sx: place(sx, u, v, dz)
        # one sheet from the shoulder over the rolled rim and back under it
        ROW = [(0.03, 0), (0.2, 0), (0.37, 0), (0.54, 0), (0.68, 0), (0.79, 0.002), (0.885, 0.012), (0.955, 0.018), (1.0, 0.0), (1.004, -0.03), (0.96, -0.054)]; v, cs = [], []
        BAND = (0.03, 0.2, 0.37, 0.54, 0.68, 0.79, 0.885, 0.955, 1.0); BC = [C('#ff9a30'), C('#c83a24'), C('#7a1030'), WINE, C('#8e1638'), CRIM, C('#5e0c2c'), C('#e0524a'), C('#ffcf9c')]      # rings like a cap's: ember at the root, wine, crimson, wine again, a pale lip
        COLS = [(0.03, -0.052), (0.004, -0.03)] + [(i / NU, 0.0) for i in range(NU + 1)] + [(0.996, -0.03), (0.97, -0.052)]      # and its two cut edges are rolled under as well
        for i, (u, ez) in enumerate(COLS):
            for j, (vv, dz) in enumerate(ROW):
                p = pt(u, vv, min(dz, ez) if ez else dz); v.append(p); st = n1((u * 34, vv * 1.6, 0), 1.0, 3); br = n1(p, 6.0, 11)
                c = BC[min(j, 8)] if j < 9 else mix(HOT, C('#ffc46a'), 0.6)
                if 1 < j < 7: c = mix(c, light(CRIM, 0.08) if st > 0 else WINE, abs(st) * 0.4); c = mix(c, C('#36061e'), 0.55 * fing(u) + 0.4 * float(sstep(np.array(br), 0.2, 0.6)))
                if ez: c = mix(c, C('#7a1a30'), 0.6)
                cs.append(dark(c, 1.0 if i % 2 else 0.86))
        raw(m, v, grid(len(COLS) - 1, len(ROW) - 1), cs, None, CAPM, out=lambda c, sx=sx: c - (V((c.x * 0.93, 0.03 + (c.y - 0.03) * 0.93, c.z - 0.035))), w=[wt(p) for p in v], aok=0.35)
        # the gills outreach the cap: a lit fringe seen from above, one tooth a gill
        NF = 64; v, cs = [], []
        for i in range(NF + 1):
            u = 0.02 + 0.96 * i / NF; tooth = i % 2; o = 0.05 + 0.012 * math.sin(i * 1.7)
            for vv, dz, c in ((0.95, -0.052, lit(C('#ffc45c'), 0.95) if tooth else lit(C('#d8401a'), 0.3)), (1.0 + (o if tooth else 0.022), -0.075 if tooth else -0.06, lit(C('#ff7a24'), 0.55) if tooth else lit(C('#7a1a14'), 0.08))): v.append(pt(u, vv, dz)); cs.append(c)
        for s in (1, -1): raw(m, [p + V((0, 0, 0.002 * s)) for p in v], grid(NF, 1), cs, None, LIT, out=lambda c, s=s: V((0, 0, s)), w=[wt(p) for p in v])
        def through(P_):        # light through the membrane: at the root and along the thin edge, none along the bones
            q = np.hypot(np.abs(P_[:, 0]) - S.x, P_[:, 1] - S.y); a_ = np.clip((np.arctan2(P_[:, 1] - S.y, np.abs(P_[:, 0]) - S.x) - A0) / (A1 - A0), 0, 1)
            V_ = np.array([max((k / 24 for k in range(25) if (k / 24) * ((1 - (k / 24) ** 1.5) * 0.66 * (1 - 0.25 * (u - 0.4) ** 2) + (k / 24) ** 1.5 * rim_(u)) * 0.92 <= r + 0.012), default=0) for u, r in zip(a_, q)])
            f_ = np.array([fing(u) for u in a_]); gill = 0.5 - 0.5 * np.cos(math.pi * a_ * 28); return ((1 - 0.8 * f_) * (0.55 + 0.45 * gill) * (0.78 * np.exp(-(np.maximum(0, V_ - 0.12) / 0.26) ** 2) + 0.14) + 0.42 * sstep(V_, 0.9, 1.0)) * sstep(a_, 0.0, 0.08) * (np.abs(P_[:, 0]) > 0.12)      # the gills stand as faint rays in it
        inner(m, {CAPM: through, SKINM: lambda P_: 0.45 * sstep(P_[:, 2], 1.8, 2.1) * (np.abs(P_[:, 0]) < 0.42) * (P_[:, 1] < 0.12),
                  FM: lambda P_: 0.2 * sstep(P_[:, 2], 1.45, 1.75) * (np.abs(P_[:, 0]) < 0.6) + 0.42 * np.exp(-(((P_ - np.array(tuple(H(0, -0.2, 1.366)))) / np.array((0.07, 0.065, 0.032))) ** 2).sum(1))})      # the pale mane drinks the light; a red throat, seen when it opens
        # the lamp, and a hotter one that slides out from under it (flare bones)
        LAMP = [(0.1, 1.0), (0.32, 0.86), (0.55, 0.66), (0.78, 0.48), (0.968, 0.3)]
        for dz, a, b_, k0, warm in ((-0.046, w1, w2, 0.8, 0.0), (-0.032, f1, f2, 1.0, 0.45)):
            v, cs, NL = [], [], NU if not warm else 14
            for i in range(NL + 1):
                for vv, k in LAMP:
                    v.append(pt(i / NL, vv, dz)); cs.append(lit(mix(mix(C('#ff5a1a'), C('#ffc860'), min(1, k * 1.15) ** 1.2), ONE, warm * k), k0 * (0.35 + 0.65 * k)))
            raw(m, v, grid(NL, len(LAMP) - 1), cs, None, LIT, out=lambda c: V((0, 0, -1)), w=[wt(p, a, b_) for p in v])
        # gills: wedges from the lamp down, hot where they root, scorched along the free edge
        G = 24
        for i in range(G):
            u = (i + 0.5) / G; du = 0.0042; v, cs, L = [], [], (0.1, 0.32, 0.56, 0.8, 0.975)
            for j, vv in enumerate(L):
                dp = 0.078 * math.sin(math.pi * min(1, 0.16 + 0.8 * vv)) ** 0.6 + 0.004; ww = du * (1.6 - vv * 0.6) / max(0.35, vv)
                hot = lit(mix(C('#ff6a1c'), C('#ffc45c'), 1 - vv), 0.5 * (1.1 - 0.6 * vv)); v += [pt(u - ww, vv, -0.045), pt(u, vv, -0.045 - dp), pt(u + ww, vv, -0.045)]; cs += [hot, lit(C('#8a2a14'), 0.035), hot]
            fs = [[j * 3 + a, j * 3 + a + 1, j * 3 + a + 4, j * 3 + a + 3] for j in range(len(L) - 1) for a in (0, 1)]
            mid = [pt(u, vv, -0.045) for vv in L]; raw(m, v, fs, cs, None, LIT, out=lambda c, mid=mid: c - min((a_.lerp(b_, 0.5) for a_, b_ in zip(mid, mid[1:])), key=lambda q: (q - c).length), w=[wt(p) for p in v], thr=40)
        # the thumb claw, finger tips, spots thick at the shoulder and thin at the rim
        for u, L, r in ((0.0, 0.2, 0.03), (0.25, 0.12, 0.018), (0.5, 0.1, 0.016)):
            p = pt(u, 0.96, -0.012); d = (pt(u, 1.0) - pt(u, 0.85)); d.z *= 0.4; d.normalize()
            horn(m, [p, p + d * L * 0.55 + V((0, -0.02 if u == 0 else 0, 0.012)), p + d * L + V((sx * 0.06 if u == 0 else 0, 0, -0.035))], r, C('#7a4a3a'), CLAW, w2, 5, SKINM, w=wt(p))
        for u, vv, r in ((0.36, 0.5, 0.088), (0.6, 0.42, 0.074), (0.24, 0.36, 0.058), (0.5, 0.68, 0.054), (0.46, 0.34, 0.034), (0.3, 0.68, 0.032), (0.72, 0.6, 0.036), (0.16, 0.6, 0.026), (0.42, 0.76, 0.024), (0.62, 0.64, 0.024), (0.8, 0.4, 0.028), (0.52, 0.5, 0.022)):
            p = pt(u, vv, 0.002); n = (pt(u + 0.03, vv) - pt(u - 0.03, vv)).cross(pt(u, vv + 0.03) - pt(u, vv - 0.03)); n = n if n.z > 0 else -n; big_ = r > 0.05
            pc = turned(m, [(r * 1.06, -0.016), (r, r * 0.22), (r * 0.7, r * 0.5), (r * 0.3, r * 0.6), (0, r * 0.56)] if big_ else [(r, -0.01), (r * 0.8, r * 0.5), (0, r * 0.8)], [C('#8a3a44'), C('#d8b49c'), SPOT, light(SPOT, 0.4), C('#e8cfae')] if big_ else [C('#8a3a44'), SPOT, light(SPOT, 0.3)], w1, p, n, 11 if big_ else 7, CAPM, wob=lambda i, k, u=u, r=r: (1 + 0.16 * math.sin(k * 1.9 + u * 40) * (i < 3), r * 0.1 * math.sin(k * 2.6 + u * 30)), aok=0.4); pc['w'] = [wt(p)] * len(pc['v'])
    # ---- feet with claws, little caps on the rump, sparks on threads
    for sx in (1, -1):
        a = B(sx * 0.06, 0.04, 1.2); e_ = B(sx * 0.07, -0.0, 1.11); m.tube([a, a.lerp(e_, 0.5) + V((0, 0.02, 0)), e_], [0.034, 0.026, 0.024], dark(FUZZ, 0.6), 'feet', fuse=None, mat=SKINM, n=6, sub=1)
        for k in (-1, 0, 1):
            horn(m, [e_, e_ + V((k * 0.028, -0.035, -0.012)), e_ + V((k * 0.036, -0.045, -0.06))], 0.017, dark(FUZZ, 0.6), CLAW, 'feet', 5)
    for p, d, s in (((0.05, 0.27, 1.37), (0.5, 0.7, 0.8), 0.62), ((-0.045, 0.29, 1.34), (-0.6, 0.8, 0.6), 0.5), ((0.0, 0.24, 1.42), (-0.1, 0.4, 1), 0.72)):
        tiny(m, p, d, s, 'body', CRIM)
    for i, (x, L) in enumerate(((-0.055, 0.2), (0.0, 0.29), (0.06, 0.23))):
        a, e_ = B(x, 0.24, 1.16), B(x * 1.9, 0.31, 1.2 - L); mid = a.lerp(e_, 0.5) + V((0, 0.03, 0))
        m.tube([a, mid], [0.013, 0.009], PALE, 'tail', fuse=None, mat=SKINM, n=4, sub=1); m.tube([mid, e_], [0.009, 0.006], PALE, 'tail2', fuse=None, mat=SKINM, n=4, sub=1); bulb(m, e_ - V((0, 0, 0.025)), 0.032, AMB, 'tail2')

    fl = lambda k: {'flare%s%d' % (s_, i): T(0, 0, -0.024 * max(0.0, min(1.0, k))) for s_ in 'LR' for i in (1, 2)}
    def flap(t, n, amp=40, base=4, sweep=8, ph=0.0):
        a, c = sn(t * n, ph), sn(t * n, ph - 0.16); out = {}
        for s_, sx in (('L', 1), ('R', -1)):
            up = max(0.0, a) ** 1.5; out['wing%s1' % s_] = P(rot=(-44 * up * amp / 40, -sx * (base + amp * a + 10 * up * amp / 40), -sx * sweep * sn(t * n, ph + 0.25))); out['wing%s2' % s_] = P(rot=(0, -sx * (amp * 0.55 * c - 5), 0))
        out['body'] = P(loc=(0, 0, -0.05 * a * amp / 40)); out['tail'] = R(10 * sn(t * n, ph - 0.3), 0, 0); out['tail2'] = R(16 * sn(t * n, ph - 0.45), 0, 0)
        return out
    bl = lambda t, a: {'eyes': P(s=(1, 1, 1 - 0.95 * bump(t, a, a + 0.03, a + 0.06)))}
    m.clip('idle', 2.4, lambda t: merge(flap(t, 5, 34), bl(t, 0.4), {'body': P((0.05 * sn(t), 0.03 * sn(t * 2), 0.04 * sn(t, 0.2)), (2, 5 * sn(t), 0)), 'head': R(-10 + 8 * pulse_(t, 0.1, 0.16, 0.34, 0.42), 18 * pulse_(t, 0.5, 0.56, 0.74, 0.82), 22 * pulse_(t, 0.1, 0.16, 0.34, 0.42)), 'earL': R(16 * bump(t, 0.3, 0.34, 0.4), 0, 0), 'earR': R(16 * bump(t, 0.6, 0.64, 0.7), 0, 0)}), True)
    m.clip('move', 0.5, lambda t: merge(flap(t, 2, 44, 2, 14), {'body': P((0, 0, 0.02), (20, 0, 3 * sn(t))), 'head': R(-26, 0, 0), 'tail': R(34, 0, 0), 'earL': R(-24, 0, 0), 'earR': R(-24, 0, 0)}), True)

    def attack(t):          # claps shut like a book, the lamp blazing inside, and comes out of it teeth first
        w = pulse_(t, 0.0, 0.18, 0.22, 0.32); k = seg(t, 0.24, 0.38) * (1 - seg(t, 0.55, 1.0)); fo = bump(t, 0.05, 0.26, 0.38); sh = pulse_(t, 0.36, 0.4, 0.55, 0.7)
        return merge(flap(t, 3, 34 * (1 - fo), 4 + 38 * fo - 30 * k), fl(pulse_(t, 0.04, 0.1, 0.5, 0.62)), {'body': P((0, 0.14 * w - 0.36 * k, 0.17 * w - 0.28 * k), (-26 * w + 30 * k, 0, 8 * sn(t * 7) * sh)), 'head': R(-16 * w - 10 * k, 0, 12 * sn(t * 7, 0.1) * sh), 'jaw': R(48 * bump(t, 0.1, 0.27, 0.38) + 10 * sh, 0, 0), 'earL': R(40 * fo - 34 * k, -30 * fo, 0), 'earR': R(40 * fo - 34 * k, 30 * fo, 0)})
    m.clip('attack', 0.62, attack, False)
    m.clip('cast', 0.6, lambda t: merge(flap(t, 3, 16, 20), fl(1.0 if (t * 6) % 1 < 0.7 else 0.0), {'body': R(-20, 0, 0), 'head': R(-10, 0, 5 * sn(t * 6)), 'jaw': R(46 + 5 * sn(t * 6), 0, 0), 'earL': R(26, -18, 5 * sn(t * 6)), 'earR': R(26, 18, -5 * sn(t * 6))}), True)

    def hit(t):
        k = seg(t, 0.0, 0.16) * (1 - seg(t, 0.35, 1.0))
        return merge(flap(t, 2, 24, 24 * k), {'body': P((0.04 * k, 0.16 * k, 0.05 * k), (-24 * k, 26 * k, 16 * k)), 'head': R(-14 * k, 0, 18 * k), 'jaw': R(34 * k, 0, 0), 'earL': R(30 * k, -24 * k, 0), 'earR': R(30 * k, 24 * k, 0), 'eyes': P(s=(1, 1, 1 - 0.8 * k))})
    m.clip('hit', 0.36, hit, False)

    def death(t):           # spins down like a dropped plate and lands gills up, wings spread
        f = 0 if t < 0.06 else min(1.0, ((t - 0.06) / 0.4) ** 2); la = seg(t, 0.42, 0.56); bo = bump(t, 0.46, 0.54, 0.64); tw = bump(t, 0.74, 0.78, 0.84) + bump(t, 0.86, 0.9, 0.95)
        p = {'body': P((0, 0.02, -1.16 * f + 0.09 * bo), (-10 * f, 172 * seg(t, 0.04, 0.46), 0)), 'root': P(rot=(0, 0, 345 * seg(t, 0.02, 0.5))), 'head': R(52 * la, 26 * la, 34 * la), 'jaw': R(30 * la, 0, 0), 'eyes': P(s=(1, 1, 1 - 0.72 * la)), 'tail': R(-30 * la, 0, 0), 'feet': R(-30 * la, 0, 0)}
        for s_, sx in (('L', 1), ('R', -1)):
            p['wing%s1' % s_] = R(0, -sx * (34 * f * (1 - la) + 2 * la - 10 * tw), 0); p['wing%s2' % s_] = R(0, -sx * (24 * f * (1 - la) - 6 * la - 8 * tw), 0)
        return p
    m.clip('death', 1.2, death, False)


# ------------------------------------------------------------------ mon_spore_hulk
# An ape made of what grows on dead trees: a bark hide webbed with mycelium, bracket fungus for armour, enoki for tusks,
# root knuckles. On its back a ripe puffball, warty and stretched to splitting, that breathes; do not be near when it stops.

@model('mon_spore_hulk', tris=8950, size=2.1)
def mon_spore_hulk(m):
    b(m)
    MYC = C('#947262'); DEEP = C('#2e2028'); PALE = C('#e2d6be'); WOOD = C('#c8945e'); MOSS = C('#64863c'); PUFF = C('#ecc48a'); VSH = C('#6e5a72'); COOL = C('#7c8cae'); WORN = C('#e2ac72'); OCH = C('#c08a44'); BRU = C('#5c3a24'); GL = C('#b4f030'); INK = C('#140d12'); WET = C('#3a2a2e'); UMB = C('#4e3834')
    m.dirt = (C('#3a2e28'), 0.3, 0.35); m.alias = {GILLM: SKINM}
    m.bone('body', (0, 0.42, 0.86)); m.bone('chest', (0, 0.18, 1.12), 'body'); m.bone('head', (0, -0.42, 1.42), 'chest'); m.bone('jaw', (0, -0.52, 1.28), 'head'); m.bone('puff', (0, 0.26, 1.5), 'chest'); m.bone('eyes', (0, -0.72, 1.455), 'head')
    O = V((0.02, 0.33, 1.86)); m.bone('lamp', O, 'puff'); m.bone('star', (0, 0.3, 1.46), 'chest'); m.bone('pulse', O, 'chest'); m.bone('shelfL', (0.3, 0, 1.66), 'chest'); m.bone('shelfR', (-0.3, 0, 1.66), 'chest')      # lamp: the light in the vents and cracks. It sinks and rises under the skin
    m.sole = (0.16, 0.12); BM = 'srfw_bark'
    for sx, nm in ((1, 'L'), (-1, 'R')):
        s_ = lambda x, y, z: V((sx * x, y, z))
        m.bone('arm' + nm, s_(0.54, -0.12, 1.48), 'chest'); m.bone('fore' + nm, s_(0.86, 0.1, 0.92), 'arm' + nm); m.bone('fist' + nm, s_(0.74, -0.34, 0.36), 'fore' + nm)
        m.bone('leg' + nm, s_(0.27, 0.5, 0.8), 'body'); m.bone('shin' + nm, s_(0.4, 0.22, 0.47), 'leg' + nm); m.bone('foot' + nm, s_(0.38, 0.5, 0.14), 'shin' + nm)
    g = m.group('hide', voxel=0.026, tris=2450, smooth=3, cavity=0.45)
    m.ell((0, 0.02, 1.32), (0.5, 0.42, 0.4), MYC, 'chest', fuse=g, mat=BM, sub=3); m.ell((0, 0.4, 0.98), (0.34, 0.32, 0.3), MYC, 'body', fuse=g, mat=BM)
    m.ell((0, -0.24, 1.16), (0.36, 0.25, 0.26), MYC, 'chest', fuse=g, mat=BM)
    m.ell((0, -0.58, 1.44), (0.28, 0.26, 0.24), MYC, 'head', fuse=g, mat=BM); m.ell((0, -0.72, 1.36), (0.2, 0.15, 0.13), MYC, 'head', fuse=g, mat=BM); m.cap((0, -0.2, 1.4), (0, -0.5, 1.42), 0.27, 0.22, MYC, 'head', fuse=g, mat=BM)
    m.cap((-0.17, -0.74, 1.585), (0.17, -0.74, 1.585), 0.075, 0.075, MYC, 'head', fuse=g, mat=BM)                                             # brow
    m.ell((0, -0.68, 1.2), (0.275, 0.21, 0.105), MYC, 'jaw', fuse=g, mat=BM)
    for sx, nm in ((1, 'L'), (-1, 'R')):
        s_ = lambda x, y, z: V((sx * x, y, z))
        m.tube([s_(0.42, -0.08, 1.5), s_(0.64, -0.06, 1.36), s_(0.8, 0.05, 1.12), s_(0.86, 0.1, 0.92)], [0.25, 0.26, 0.2, 0.165], MYC, fuse=g, mat=BM, n=10, bones=['chest', 'arm' + nm, 'arm' + nm, 'arm' + nm])
        m.tube([s_(0.86, 0.1, 0.92), s_(0.86, -0.06, 0.72), s_(0.8, -0.24, 0.5), s_(0.745, -0.33, 0.35)], [0.17, 0.235, 0.215, 0.15], MYC, 'fore' + nm, fuse=g, mat=BM, n=10)
        m.tube([s_(0.22, 0.48, 0.86), s_(0.34, 0.34, 0.64), s_(0.4, 0.22, 0.46)], [0.24, 0.215, 0.16], MYC, 'leg' + nm, fuse=g, mat=BM, n=9)
        m.tube([s_(0.4, 0.22, 0.46), s_(0.4, 0.38, 0.28), s_(0.38, 0.5, 0.15)], [0.16, 0.14, 0.115], MYC, 'shin' + nm, fuse=g, mat=BM, n=9)
        m.ell(s_(0.93, 0.13, 0.93), (0.15, 0.17, 0.16), MYC, 'fore' + nm, fuse=g, mat=BM); m.ell(s_(0.47, 0.15, 0.48), (0.14, 0.14, 0.135), MYC, 'shin' + nm, fuse=g, mat=BM)                # burls at elbow and knee
        m.ell(s_(0.45, -0.13, 1.7), (0.2, 0.27, 0.085), MYC, 'chest', fuse=g, mat=BM, rot=(0, sx * 18, 0)); m.ell(s_(0.66, -0.15, 1.475), (0.15, 0.2, 0.07), MYC, 'arm' + nm, fuse=g, mat=BM, rot=(0, sx * 25, 0))      # the wood swells round the root of a bracket
        # a knuckle fist: three root fingers rolled under, a thumb laid across
        h = m.group('fist' + nm, voxel=0.016, tris=470, smooth=2, cavity=0.7)
        m.ell(s_(0.73, -0.4, 0.27), (0.2, 0.185, 0.17), MYC, 'fist' + nm, fuse=h, mat=BM); m.cap(s_(0.77, -0.28, 0.44), s_(0.74, -0.36, 0.3), 0.145, 0.17, MYC, 'fist' + nm, fuse=h, mat=BM)
        for k in (-1, 0, 1):
            x = 0.73 + 0.145 * k; f = 0.03 * abs(k)
            m.tube([s_(x, -0.42, 0.33), s_(x, -0.605 + f, 0.31), s_(x + 0.01 * k, -0.68 + f, 0.17), s_(x + 0.01 * k, -0.58 + f, 0.078), s_(x, -0.45, 0.085)], [0.075, 0.083, 0.08, 0.075, 0.055], MYC, 'fist' + nm, fuse=h, mat=BM, n=8)
        m.tube([s_(0.56, -0.34, 0.3), s_(0.5, -0.47, 0.24), s_(0.56, -0.6, 0.17), s_(0.66, -0.66, 0.15)], [0.075, 0.075, 0.066, 0.04], MYC, 'fist' + nm, fuse=h, mat=BM, n=8)
        # feet: roots for toes
        h = m.group('foot' + nm, voxel=0.017, tris=300, smooth=2, cavity=0.7); m.ell(s_(0.385, 0.44, 0.12), (0.145, 0.19, 0.115), MYC, 'foot' + nm, fuse=h, mat=BM); m.cap(s_(0.385, 0.48, 0.2), s_(0.385, 0.45, 0.12), 0.12, 0.13, MYC, 'foot' + nm, fuse=h, mat=BM)
        for ax, L in ((-0.5, 0.3), (0.05, 0.37), (0.6, 0.31)):
            o = s_(0.385, 0.36, 0.1); d = V((sx * math.sin(ax), -math.cos(ax), 0)); m.tube([o, o + d * L * 0.5 + V((0, 0, 0.012)), o + d * L + V((0, 0, -0.055))], [0.085, 0.072, 0.03], MYC, 'foot' + nm, fuse=h, mat=BM, n=7)
        for h in ('fist' + nm, 'foot' + nm):
            m.sculpt(h, s_bark(0.012, across=9, along=2.0, axis=(0, 0.6, 0.8), seed=4, plates=0.3))
            m.pattern(h, lambda P_, C_, h_=h.startswith('fist'): tones(P_, tones(P_, C_, UMB, 0.75 * (1 - sstep(P_[:, 2], 0.08, 0.36))), mix(WOOD, WORN, 0.6), (0.95 * np.exp(-(((P_ - np.array((np.sign(P_[0, 0]) * 0.73, -0.66, 0.27))) / np.array((0.3, 0.13, 0.13))) ** 2).sum(1)) * (0.8 + 0.5 * fbm(P_, 9, 2, 8)) if h_ else 0.6 * sstep(fbm(P_, 5, 2, 8), 0.1, 0.5) * sstep(-P_[:, 1], -0.2, 0.7))))      # knuckles rubbed bare and warm: that is what it hits with
    N_of = {}
    def keepN(P_, N_): N_of['n'] = N_.copy(); return np.zeros(len(P_))
    m.sculpt(g, keepN); big = lambda P_: sstep(np.abs(P_[:, 0]), 0.36, 0.5) * sstep(P_[:, 2], 0.9, 1.05)                                    # upper arms: few, wide ropes
    BURL = [np.array(c) for sx in (1, -1) for c in ((sx * 0.95, 0.15, 0.93), (sx * 0.5, 0.1, 0.48))]
    burl = lambda P_: np.min([np.linalg.norm(P_ - c, axis=1) for c in BURL], axis=0)
    ax_ = lambda P_: np.abs(P_[:, 0]); fore = lambda P_: sstep(ax_(P_), 0.52, 0.62) * (1 - sstep(P_[:, 2], 0.78, 0.92)) * (P_[:, 1] < 0.3) * sstep(burl(P_), 0.15, 0.22)
    chest_ = lambda P_: np.clip(np.exp(-(((np.stack([ax_(P_), P_[:, 1], P_[:, 2]], 1) - np.array((0.1, -0.42, 1.1))) / np.array((0.36, 0.26, 0.26))) ** 2).sum(1) * 0.9) * 1.6 + np.exp(-(((np.stack([ax_(P_), P_[:, 1], P_[:, 2]], 1) - np.array((0.2, 0.3, 0.66))) / np.array((0.13, 0.26, 0.24))) ** 2).sum(1)) * 1.4, 0, 1) * (P_[:, 2] < 1.33)
    inner_ = lambda P_: sstep(-N_of['n'][:, 0] * np.sign(P_[:, 0]) + 0.35 * vnoise(P_, 5, 6), 0.1, 0.5) * sstep(ax_(P_), 0.42, 0.52) * sstep(P_[:, 2], 0.45, 0.6) * (P_[:, 1] < 0.35)      # the insides of the arms, where nothing rubs
    KNOT = [(np.array(c), r) for c, r in (((0.84, -0.36, 0.7), 0.12), ((-0.62, -0.3, 1.3), 0.14), ((0.34, 0.64, 0.72), 0.13), ((-0.13, -0.44, 1.0), 0.12))]
    knot = lambda P_: np.min([np.linalg.norm(P_ - c, axis=1) / r for c, r in KNOT], axis=0)
    felt = lambda P_: np.maximum(chest_(P_), inner_(P_)); bare = lambda P_: (1 - felt(P_)) * sstep(knot(P_), 0.9, 1.3)
    hind = lambda P_: (P_[:, 1] > 0.05) * (P_[:, 2] < 0.95) * (ax_(P_) < 0.62)
    head_ = lambda P_: (P_[:, 1] < -0.45) * (P_[:, 2] > 1.05); rest_ = lambda P_: (1 - big(P_)) * (1 - fore(P_)) * bare(P_) * sstep(burl(P_), 0.14, 0.22)
    # five kinds of wood: smooth broad plates on the upper arms, fine straight grain on the forearms, ringed burls, soft pale felt on the chest, old furrowed bark for the rest
    m.sculpt(g, s_bark(0.017, across=3.6, along=1.5, axis=(0.25, 0.5, 1), seed=8, plates=0.9), lambda P_: rest_(P_) * (1 - 0.7 * head_(P_)))
    for sx in (1, -1): m.sculpt(g, s_cords((sx * 0.87, 0.05, 0.86), (sx * 0.76, -0.31, 0.38), 7, 0.009, 0.3, 3 + sx), lambda P_: fore(P_) * bare(P_))
    m.sculpt(g, lambda P_, N_: 0.013 * np.sin(burl(P_) * 105 + 2.2 * vnoise(P_, 6, 3)) * (1 - sstep(burl(P_), 0.15, 0.2)))
    m.sculpt(g, lambda P_, N_: (lambda k: (0.012 * np.sin(k * 8 + 1.5 * vnoise(P_, 6, 3)) + 0.045 * np.exp(-((k - 0.95) / 0.2) ** 2) - 0.07 * np.exp(-(k / 0.45) ** 2)) * (1 - sstep(k, 1.0, 1.35)))(knot(P_)))      # knots: a rolled lip, rings, a hole
    m.sculpt(g, s_lumps(7, 0.012, 4), felt); m.sculpt(g, s_lumps(2.4, 0.03))
    plate = lambda P_: (lambda d: d[1] - d[0])(cells(P_ * np.array((4.2, 4.2, 2.3)), 21))
    m.sculpt(g, lambda P_, N_: (-0.022 * (1 - sstep(plate(P_), 0.02, 0.16)) * (1 + 0.7 * big(P_)) + 0.016 * big(P_) * sstep(plate(P_), 0.1, 0.5)) * bare(P_) * (1 - fore(P_)))
    def hide(P_, C_):
        up_ = N_of['n'][:, 2]; w = fbm(P_, 2.0, 3, 5); C_ = C_ * (1.12 + 0.35 * w)[:, None]
        C_ = tones(P_, C_, C('#8f6a4a'), 0.6 * sstep(vnoise(P_, 1.7, 9), 0.05, 0.5))                                                             # plates of two woods
        C_ = tones(P_, C_, WOOD, 0.9 * sstep(vnoise(P_ * np.array((1, 1, 0.55)), 3.4, 33), 0.3, 0.55) * big(P_))                                  # where the bark has come off: a few big bare places on the arms
        C_ = tones(P_, C_, UMB, 0.8 * (1 - sstep(P_[:, 2], 0.7, 1.0)) * (np.abs(P_[:, 0]) > 0.5)); C_ = tones(P_, C_, DEEP, 0.7 * np.exp(-((P_[:, 2] - 0.92) / 0.2) ** 2) * (np.abs(P_[:, 0]) < 0.6))
        web = 1 - sstep((lambda d: d[1] - d[0])(cells(P_ * 7.5 + 0.5 * np.stack([vnoise(P_, 4, 2)] * 3, 1), 3)), 0.03, 0.15); q = np.abs(P_[:, 0])
        spots_ = np.exp(-(((np.stack([q, P_[:, 1], P_[:, 2]], 1) - np.array((0.44, -0.2, 1.22))) / np.array((0.24, 0.3, 0.24))) ** 2).sum(1)) + 1.2 * np.exp(-(((P_ - np.array((0, -0.42, 1.06))) / np.array((0.34, 0.24, 0.2))) ** 2).sum(1)) + 0.8 * np.exp(-(((np.stack([q, P_[:, 1], P_[:, 2]], 1) - np.array((0.82, -0.12, 0.86))) / 0.17) ** 2).sum(1))
        C_ = tones(P_, C_, PALE, np.clip(spots_ * 1.25, 0, 1) * (0.5 + 0.5 * web))
        C_ = tones(P_, C_, PALE, 0.8 * np.exp(-(((P_ - np.array((0, -0.82, 1.27))) / np.array((0.27, 0.2, 0.1))) ** 2).sum(1)) * (0.45 + 0.55 * web))                    # a bleached muzzle: it frames the teeth
        d_ = burl(P_); C_ = tones(P_, C_, mix(WOOD, BRU, 0.35), 0.85 * (1 - sstep(d_, 0.12, 0.2))); C_ = tones(P_, C_, UMB, 0.75 * (0.5 + 0.5 * np.sin(d_ * 105 + 2.2 * vnoise(P_, 6, 3) + 3.1)) * (1 - sstep(d_, 0.14, 0.2)))
        C_ = tones(P_, C_, C('#a07c5c'), 0.7 * fore(P_)); C_ = tones(P_, C_, mix(C('#d8c4a8'), PALE, 0.4), 0.92 * felt(P_) * (0.72 + 0.28 * web)); k_ = knot(P_); C_ = tones(P_, C_, mix(WOOD, WORN, 0.4), 0.95 * (1 - sstep(k_, 1.0, 1.3))); C_ = tones(P_, C_, BRU, 0.8 * (0.5 - 0.5 * np.sin(k_ * 8 + 1.5 * vnoise(P_, 6, 3))) * (1 - sstep(k_, 0.9, 1.1))); C_ = tones(P_, C_, INK, 0.95 * np.exp(-(k_ / 0.42) ** 2)); C_ = tones(P_, C_, C('#a5805e'), 0.6 * hind(P_))
        C_ = tones(P_, C_, COOL, 0.6 * hind(P_) * sstep(np.maximum(N_of['n'][:, 1], N_of['n'][:, 0] * np.sign(P_[:, 0])), 0.45, 0.95))                                  # the legs a step lighter, a cold edge behind
        C_ = tones(P_, C_, MOSS, 0.85 * np.exp(-(((np.stack([ax_(P_), P_[:, 1], P_[:, 2]], 1) - np.array((0.42, -0.13, 1.73))) / np.array((0.17, 0.24, 0.1))) ** 2).sum(1)) * (0.6 + vnoise(P_, 7, 4)))
        C_ = tones(P_, C_, MOSS, 0.85 * sstep(up_ + 0.45 * vnoise(P_, 5, 13), 0.45, 0.85) * sstep(P_[:, 2], 0.6, 0.9))
        return tones(P_, C_, WET, 0.6 * (1 - sstep(P_[:, 2], 0.12, 0.42))) * 1.22
    m.pattern(g, hide)
    for sx in (1, -1):
        m.sculpt(g, s_bulge((sx * 0.118, -0.85, 1.462), (0.125, 0.1, 0.08), -0.06)); m.paint((sx * 0.118, -0.82, 1.46), (0.165, 0.15, 0.125), INK, 1, 0.7, group=g); m.paint((sx * 0.12, -0.84, 1.37), (0.1, 0.09, 0.035), GL, 0.4, 0.3, group=g)
        eye(m, (sx * 0.118, -0.808, 1.468), (sx * 0.16, -1, 0.14), 0.09, 0.056, GL, 'eyes', 'head', dark(MYC, 0.45), roll=sx * 17, top=0.4, bot=0.7, pupil=(0.15, 0.55), look=(-sx * 0.1, 0), core=C('#fbffb0'), seg_=6, n=12)
        m.paint((sx * 0.045, -0.87, 1.375), 0.032, INK, 1, 0.6, group=g)
    MO = [(-0.21, -0.72, 1.275), (-0.1, -0.86, 1.272), (0, -0.89, 1.268), (0.1, -0.86, 1.272), (0.21, -0.72, 1.275)]
    m.sculpt(g, s_groove(MO, 0.035, 0.07))
    for a, b_ in zip(MO, MO[1:]):
        for j in range(3):
            m.paint(V(a).lerp(V(b_), j / 3) + V((0, 0.03, 0)), 0.07, INK, 1, 0.6, group=g)
    grin(m, [(-0.13, -0.83, 1.235), (0, -0.87, 1.23), (0.13, -0.83, 1.235)], 5, 0.062, 0.03, 'jaw', up=True, seed=4, col=C('#e6d8ae'))
    for sx, L in ((1, 0.25), (-1, 0.2)):                                                              # two enoki for tusks, one shorter
        p = V((sx * 0.18, -0.79, 1.22)); d = V((sx * 0.62, -0.35, 1)).normalized()
        m.tube([p, p + d * L * 0.5 + V((sx * 0.035, -0.03, 0)), p + d * L], [0.04, 0.031, 0.026], PUFF, 'jaw', fuse=None, mat=SKINM, n=6, sub=1)
        turned(m, [(0.02, -0.014), (0.068, -0.016), (0.062, 0.028), (0, 0.066)], [C('#8a5a24'), C('#c8781c'), C('#f0a030'), C('#ffd070')], 'jaw', p + d * L, d, 9, CAPM)
    # ---- brackets, in stacks that shrink down the limb: thick at the root, tipped out so that their tops show from the side
    bracket(m, (0, -0.49, 1.665), (0, -1, 0.42), 0.27, 0.2, 'head', 3, th=0.05, nu=13, small=True)
    for sx, nm in ((1, 'L'), (-1, 'R')):
        s_ = lambda x, y, z: V((sx * x, y, z)); e = 0 if sx > 0 else 7
        bracket(m, s_(0.43, -0.12, 1.72), s_(1, -0.3, 0.2), 0.42, 0.42, 'shelf' + nm, 1 + e, th=0.09, nu=28)
        bracket(m, s_(0.63, -0.14, 1.5), s_(1, -0.35, 0.0), 0.36, 0.33, 'arm' + nm, 2 + e, th=0.075, nu=15, small=True)
        bracket(m, s_(0.88, -0.03, 1.27), s_(1, -0.05, -0.05), 0.24, 0.23, 'arm' + nm, 3 + e, th=0.06, nu=12, small=True)
        m.bone('stack' + nm, s_(0.98, 0.0, 0.76), 'fore' + nm)          # they fold along the arm when it goes up
        bracket(m, s_(1.0, 0.0, 0.8), s_(1, 0.25, 0.1), 0.24, 0.23, 'stack' + nm, 4 + e, th=0.06, nu=12, small=True)
        bracket(m, s_(1.05, -0.12, 0.62), s_(1, 0.0, 0.05), 0.17, 0.17, 'stack' + nm, 5 + e, th=0.05, nu=9, small=True)
    # ---- the puffball
    # Lopsided, sagging to the right and the rear, with younger ones budding at its foot, sitting in the peeled star of its own
    # outer skin. The torn vents are real holes with the light at the bottom, and cracks of light run between them.
    h = m.group('puff', voxel=0.023, tris=1350, smooth=3, cavity=0.35); Oa = np.array(O)
    for c, r in (((0.03, -0.04, 0.06), (0.47, 0.45, 0.44)), ((-0.13, 0.13, -0.12), (0.47, 0.45, 0.37)), ((0.2, 0.12, -0.02), (0.36, 0.36, 0.36))): m.ell(O + V(c), r, PUFF, 'puff', fuse=h, mat=SKINM, sub=3)
    BUD = [((0.5, 0.46, 1.56), 0.18), ((-0.42, 0.76, 1.6), 0.2), ((-0.62, 0.42, 1.74), 0.115)]
    for c, r in BUD: m.ell(c, (r, r, r * 0.92), PUFF, 'puff', fuse=h, mat=SKINM, sub=2)
    VENT = [(V(d).normalized(), r) for d, r in (((0.1, -0.6, 0.8), 0.165), ((-0.72, 0.0, 0.62), 0.1), ((0.85, 0.12, 0.6), 0.115), ((0.12, 0.72, 0.75), 0.135), ((-0.62, -0.78, 0.2), 0.07), ((0.66, -0.75, 0.22), 0.08), ((-0.3, 1.0, 0.05), 0.09))]
    def arc(P_, i):
        """Distance along the ball from vent i."""
        q = P_ - Oa; l = np.linalg.norm(q, axis=1); return np.linalg.norm(q / np.maximum(l, 1e-6)[:, None] - np.array(VENT[i][0]), axis=1) * np.maximum(l, 0.3)
    DEP = lambda r: 0.45 * r
    m.sculpt(h, s_folds((0.0, 0.36, 0), 9, 0.026, 2.15, 1.5, seed=6)); m.sculpt(h, s_lumps(3.0, 0.045, seed=3))
    m.sculpt(h, lambda P_, N_: sum(-DEP(r) * np.exp(-(arc(P_, i) / (0.72 * r)) ** 4) + 0.2 * r * np.exp(-((arc(P_, i) - 1.2 * r) / (0.42 * r)) ** 2) for i, (d, r) in enumerate(VENT)))
    def near_vent(P_, k): return sum(np.exp(-(arc(P_, i) / (k * r)) ** 2) for i, (d, r) in enumerate(VENT))
    def belly(P_): return 1 - sstep(P_[:, 2] + 0.1 * fbm(P_, 3.2, 2, 4), 1.5, 1.86)
    def ripe(P_, C_):
        f = fbm(P_, 3.2, 3, 4); z = P_[:, 2]
        C_ = tones(P_, C_, C('#b8864a'), 0.85 * (1 - sstep(z + 0.2 * f, 1.68, 2.05))); C_ = tones(P_, C_, VSH, 0.8 * belly(P_)); C_ = tones(P_, C_, C('#94602f'), 0.8 * sstep(f, 0.18, 0.45))
        C_ = tones(P_, C_, C('#8f6a78'), 0.35 * sstep(vnoise(P_, 7, 9), 0.3, 0.7)); C_ = tones(P_, C_, C('#b4cc3a'), 0.85 * np.clip(near_vent(P_, 1.45), 0, 1))
        for i, (d, r) in enumerate(VENT): C_ = tones(P_, C_, C('#5a4a10'), 0.8 * np.exp(-(arc(P_, i) / (0.8 * r)) ** 4))
        C_ = tones(P_, C_, MOSS, 0.85 * sstep(vnoise(P_, 6, 13) + 1.3 * (1.62 - z) / 0.2, 0.35, 0.9) * (P_[:, 1] > 0.1)); web = 1 - sstep((lambda d: d[1] - d[0])(cells(P_ * np.array((5.5, 5.5, 3.2)) + 0.4 * np.stack([vnoise(P_, 4, 2)] * 3, 1), 7)), 0.04, 0.2)      # mycelium climbing out of the back
        C_ = tones(P_, C_, C('#fbf4e0'), 0.9 * web * (1 - sstep(z + 0.12 * f, 1.7, 1.9)) * sstep(P_[:, 1], 0.1, 0.3)); return tones(P_, C_, BRU, 0.8 * (1 - sstep(z + 0.05 * f, 1.44, 1.54)))
    m.pattern(h, ripe)
    def ember(P_):
        on = (np.linalg.norm(P_ - Oa, axis=1) < 0.86) * sstep(P_[:, 2], 1.46, 1.56) * (P_[:, 1] > -0.32 - 0.6 * (P_[:, 2] - 1.7))
        return np.clip(0.6 * np.clip(near_vent(P_, 1.5), 0, 1) ** 1.3 + 0.12, 0, 0.7) * on
    inner(m, {SKINM: ember})

    def dress(skins):
        sk = skins['puff']; at = lambda d: sk.cast(O + V(d).normalized() * 1.3, -V(d), 1.3)[:2]; rnd = random.Random(12)
        for j, (d, r) in enumerate(VENT):                                                             # a ragged collar standing round each hole, and the light down in it
            q, _ = at(d); p = q + d * DEP(r) * 0.95; big_ = r > 0.15; n = 18 if big_ else 13
            tear = lambda k, j=j: math.sin(k * 2.6 + j * 1.3) + 0.5 * math.sin(k * 1.1 + j)
            turned(m, [(r * 1.42, -0.015), (r * 1.12, r * 0.2), (r * 0.96, r * 0.42), (r * 0.72, -0.01), (r * 0.6, -DEP(r))], [lambda k: C('#c0a870'), lambda k: mix(C('#cdb478'), C('#7a4a28'), 0.6 if k % 4 == 0 else 0.15), lambda k: mix(C('#e2d49a'), C('#6a3c1c'), 0.15 + 0.4 * (k % 2)), C('#241a0c'), C('#100e06')], 'puff', p, d, n, SKINM,
                   wob=lambda i, k, r=r: (1 + 0.1 * math.sin(k * 1.9 + j), r * 0.3 * tear(k) if i == 2 else 0.0), aok=0.2, thr=70)
            turned(m, [(r * 0.8, r * 0.02), (r * 0.5, r * 0.05), (0, r * 0.2)], [lit(GL, 0.2), lit(GL, 0.85), lit(C('#f4ff9a'), 1.0)], 'lamp', q + d * (0.012 + 0.1 * r), d, 11 if big_ else 8)
        def crack(ds, w0, k0):
            pts, ns = zip(*(at(d) for d in ds)); seam(m, pts, ns, lambda k: w0 * (0.35 + 0.65 * math.sin(math.pi * min(1, 0.12 + k * 0.88)) ** 0.7) * (0.8 + 0.35 * math.sin(k * 23 + w0 * 900)) if k < 0.999 else 0.002, lambda k: (lit(GL, 0.05), lit(mix(GL, C('#f4ff9a'), 0.4), k0 * (1 - 0.6 * k if w0 < 0.014 else 1))), 'lamp', up=0.006, sink=0.01)
        for a, b_, sg in ((0, 1, 1), (0, 2, -1), (1, 3, 1), (2, 3, 1), (0, 5, 1), (1, 6, -1), (0, 4, -1)):
            (da, ra), (db, rb) = VENT[a], VENT[b_]; L = (da - db).length; k0, k1 = 1.25 * ra / 0.5 / L, 1 - 1.2 * rb / 0.5 / L; side = da.cross(db).normalized(); ds = []
            for i in range(9):
                k = k0 + (k1 - k0) * i / 8; ds.append((da.lerp(db, k) + side * (sg * 0.13 * math.sin(math.pi * i / 8) + 0.07 * (0 < i < 8) * math.sin(i * 1.45 + a * 2 + b_) * rnd.uniform(0.5, 1.1))).normalized())
            crack(ds, 0.021, 0.8)
            for i0, s2 in ((3, 1), (5, -1)) if a == 0 or b_ == 3 else ((4, 1),):
                d = ds[i0]; go = (side * s2 + (ds[i0 + 1] - ds[i0 - 1]) * 1.2).normalized(); br = [d]
                for i in range(4):
                    go = (go + V([rnd.uniform(-0.38, 0.38) for _ in range(3)])).normalized(); d = (d + go * 0.095).normalized(); br.append(d)
                crack(br, 0.013, 0.65)
        # warts in families, a big one in the middle, and bare skin between them
        for c, n, s0 in (((-0.35, -0.35, 1), 6, 0.072), ((0.55, 0.62, 0.62), 5, 0.06), ((-0.5, 0.75, 0.55), 5, 0.05), ((0.3, -1, 0.05), 4, 0.034), ((1, -0.35, 0.05), 3, 0.034)):
            c = V(c).normalized(); u = c.orthogonal().normalized(); v = c.cross(u)
            for i in range(n):
                a = i * 2.4 + rnd.uniform(-0.3, 0.3); rr = 0.0 if not i else 0.12 + 0.085 * i ** 0.6; d = (c + (u * math.cos(a) + v * math.sin(a)) * rr).normalized()
                if any((d - w_).length < 1.5 * r / 0.5 for w_, r in VENT): continue
                p, nn = at(d); s = s0 * (1.0 if not i else rnd.uniform(0.4, 0.68))
                ph = c.x * 9 + i * 2.1; w_ = lambda i_, k, ph=ph: (1 + 0.16 * math.sin(k * 1.7 + ph) + 0.1 * math.sin(k * 3.1 + ph), 0.0)
                turned(m, [(s * 1.35, -0.008), (s * 0.92, s * 0.24), (s * 0.62, s * 0.5), (0, s * 0.42)] if s > 0.028 else [(s * 1.35, -0.006), (s * 0.7, s * 0.42), (0, s * 0.5)], [C('#a88454'), C('#9a7044'), C('#7c5434'), C('#5c3a28')] if s > 0.028 else [C('#a88454'), C('#8a603c'), C('#6e4830')], 'puff', p, nn, 9 if s > 0.045 else 7 if s > 0.028 else 5, SKINM, aok=0.35, wob=w_)      # scabs: an uneven raised crust, sunk in the middle, its edge running into the skin

    m.later(dress)
    # the outer skin, split into a star and curled back
    for i, a in enumerate((-22, 8, 36, 63, 90, 117, 146, 172, 203)):
        L = (0.2, 0.32, 0.38, 0.3, 0.42, 0.33, 0.4, 0.32, 0.2)[i]; ca, sa = math.cos(rad(a)), math.sin(rad(a)); u = V((ca, sa, 0)); t = V((-sa, ca, 0)); B0 = V((-0.04, 0.38, -0.035)) + u * 0.37; v, cs = [], []
        ST = ((-0.02, 1.43, 0.13, 0.07), (0.09, 1.545, 0.15, 0.075), (0.1 + 0.42 * L, 1.605, 0.135, 0.062), (0.1 + 0.78 * L, 1.575, 0.095, 0.05), (0.1 + 1.0 * L, 1.485, 0.05, 0.036), (0.1 + 0.98 * L, 1.42 - 0.03 * (i % 2), 0.012, 0.014))      # a fleshy ray: thick at the root, rolling under at its tip
        for j, (o, z, w, th) in enumerate(ST):
            q0, q1 = ST[max(0, j - 1)], ST[min(5, j + 1)]; dn = (u * (q1[1] - q0[1]) - V((0, 0, q1[0] - q0[0]))).normalized(); k_ = j / 5; sw = t * (0.05 * math.sin(i * 2.7) * k_ * k_)      # dn: into the flesh
            for x, d_, c in ((-1, 0.35, 0), (0, 0.0, 1), (1, 0.35, 0), (0.72, 1.0, 2), (0, 1.15, 2), (-0.72, 1.0, 2)):
                v.append(B0 + u * o + sw + t * (w * x * (1 + 0.1 * math.sin(i * 3 + j * 2))) + V((0, 0, z)) + dn * th * d_)
                cs.append((mix(C('#e8b878'), C('#9a4a2a'), k_), mix(C('#fff0c4'), C('#d07a3c'), k_ ** 1.3), mix(C('#7a4a30'), C('#b0683c'), k_))[c])
        ax_c = [sum((v[j * 6 + k] for k in range(6)), Vector((0, 0, 0))) / 6 for j in range(6)]
        raw(m, v, [[j * 6 + k, j * 6 + (k + 1) % 6, j * 6 + 6 + (k + 1) % 6, j * 6 + 6 + k] for j in range(5) for k in range(6)], cs, 'star', SKINM, out=lambda c, A=ax_c: c - min((a_.lerp(b_, 0.5) for a_, b_ in zip(A, A[1:])), key=lambda q: (q - c).length), aok=0.4)
    # and what it lies on: a cushion of moss and white threads, so there is no dark gap under the rays
    turned(m, [(0.24, 1.1), (0.4, 1.24), (0.5, 1.39), (0.48, 1.5), (0.3, 1.54)], [dark(MOSS, 0.7), lambda k: mix(MOSS, PALE, 0.55 if k % 3 == 0 else 0.05), lambda k: light(MOSS, 0.25) if k % 2 else mix(MOSS, PALE, 0.5), lambda k: MOSS, MOSS], 'chest', (-0.04, 0.33, 0), (0, 0, 1), 22, SKINM, wob=lambda i, k: (1 + 0.13 * math.sin(k * 2.3 + i), 0.04 * math.sin(k * 3.9 + i * 2)), aok=0.4)
    for p, d, s in (((0.3, 0.62, 1.22), (0.6, 0.9, 0.4), 1.25), ((0.2, 0.7, 1.08), (0.4, 1, 0.3), 0.8), ((-0.36, 0.55, 1.3), (-0.7, 0.8, 0.4), 1.1)):
        tiny(m, p, d, s, 'chest', C('#b8431c') if s > 0.9 else GL, glow=s <= 0.9)

    # ---------------------------------------------------------------- motion: four limbs on IK ('%L', '%R' = fists)
    def ape(p):
        fist = {'@' + k[1]: v for k, v in p.items() if k[0] == '%'}
        return legs(m, {**legs(m, {k: v for k, v in p.items() if k[0] != '%'}), **fist}, up='arm', lo='fore', ft='fist')
    def pump(k, sq=0.0, lamp=None):
        """The ball at swell k (0 at rest, 1 full): out more than up; sq flattens it. Its light rises to the skin with it, the star opens, the shoulders lift."""
        l = k if lamp is None else lamp
        return {'pulse': P(s=max(0.05, min(1.6, 0.4 + 1.15 * l))), 'puff': P(s=(1 + 0.135 * k + 0.1 * sq, 1 + 0.135 * k + 0.1 * sq, 1 + 0.1 * k - 0.16 * sq)), 'lamp': P(s=0.995 + 0.02 * l), 'star': P(s=(1 + 0.1 * k + 0.08 * sq, 1 + 0.1 * k + 0.08 * sq, 1 - 0.1 * k)), 'shelfL': R(0, -9 * k - 3 * sq, 0), 'shelfR': R(0, 9 * k + 3 * sq, 0)}
    def heart(t):           # a slow breath in, two quick squeezes, a rest
        a = seg(t, 0.0, 0.44) * (1 - seg(t, 0.47, 0.54)) + 0.72 * bump(t, 0.56, 0.62, 0.72); return pump(1.35 * a, 0.8 * bump(t, 0.47, 0.54, 0.6) + 0.55 * bump(t, 0.64, 0.7, 0.8), a + 0.5 * bump(t, 0.42, 0.5, 0.58))
    m.clip('idle', 2.6, lambda t: ape(merge({'body': T(0.02 * sn(t), 0, -0.02 + 0.018 * sn(t), 0, 0, 0), 'chest': R(2.5 * sn(t, 0.1), 2 * sn(t), 0), 'head': R(4 * sn(t, 0.2), 0, 16 * (pulse_(t, 0.1, 0.18, 0.36, 0.46) - pulse_(t, 0.56, 0.64, 0.8, 0.9))), 'jaw': R(5 + 5 * sn(t, 0.3), 0, 0), 'eyes': P(s=(1, 1, 1 - 0.94 * bump(t, 0.47, 0.5, 0.53)))}, heart(t))), True)

    def move(t):            # a gallop: both fists plant and haul, the body swings through, both feet land behind them
        a, h = math.cos(math.tau * (t - 0.19)), math.cos(math.tau * (t - 0.65)); z = math.cos(2 * math.tau * (t - 0.44))
        p = {'body': T(0, 0.05 * a, -0.09 + 0.075 * z, 5 + 9 * a, 0, 3 * a), 'chest': R(-7 * a + 3, 0, -5 * a), 'head': R(-9 - 5 * a, 0, 2 * a), 'jaw': R(10 + 9 * a, 0, 0)}
        for k, ph in (('@L', 0.5), ('@R', 0.57)):
            p[k] = merge({'f': feet_at(t + ph, 1.1, 0.2, 0.37, 8, 34)}, {'f': T(0, -0.12, 0)})['f']
        for k, ph in (('%L', 0.0), ('%R', 0.07)):
            p[k] = merge({'f': feet_at(t + ph, 1.12, 0.34, 0.37, 0, 40)}, {'f': T(0, -0.02, 0)})['f']
        return ape(merge(p, {'puff': P((0, 0, 0), (-7 * math.sin(math.tau * (t - 0.19)), 0, 0), (1.02 - 0.06 * z, 1.02 - 0.06 * z, 1 + 0.1 * z)), 'lamp': P(s=1.0 - 0.012 * z), 'shelfL': R(0, 5 * z, 0), 'shelfR': R(0, -5 * z, 0)}))
    m.clip('move', 0.68, move, True)
    # both fists up over the puffball, and down
    UP_ = {'body': T(0, 0.08, 0.06, -12, 0, 0), 'chest': R(-14, 0, 0), 'head': R(2, 0, 0), 'jaw': R(34, 0, 0), **pump(2.3, 0, 2.0), 'puff': P((0, -0.12, 0.2), (0, 0, 0), (1.34, 1.34, 1.32)), 'star': P((0, 0, 0.1), (0, 0, 0), (1.3, 1.3, 1.0)), 'stackL': R(0, -62, 0), 'stackR': R(0, 62, 0), '%L': hand(m, 'fistL', (0.2, 0.06, 1.72), (-150, 0, 0)), '%R': hand(m, 'fistR', (-0.2, 0.06, 1.72), (-150, 0, 0))}      # the light rises over the head between the fists: that is the warning
    DN_ = {'body': T(0, -0.16, -0.14, 20, 0, 0), 'chest': R(20, 0, 0), 'head': R(-22, 0, 0), 'jaw': R(10, 0, 0), **pump(0.1, 1.3, 1.2), '%L': hand(m, 'fistL', (-0.36, -0.62, 0.0), (14, 0, 0)), '%R': hand(m, 'fistR', (0.36, -0.62, 0.0), (14, 0, 0))}
    m.clip('attack', 0.74, lambda t: ape(seq(t, [(0, {}), (0.36, UP_, 'o'), (0.5, DN_, 'I'), (0.66, {**DN_, **pump(0.35, -0.5, 0.2), 'body': T(0, -0.14, -0.1, 16, 0, 0)}, 'o'), (1, {})])), False)
    # spore cloud: hunches, and the ball blows
    m.clip('cast', 1.0, lambda t: ape(merge({'body': T(0, 0, -0.1 + 0.01 * sn(t * 8), 12, 0, 0), 'chest': R(16, 1.5 * sn(t * 8, 0.2), 0), 'head': R(-24, 0, 6 * sn(t * 4)), 'jaw': R(26, 0, 0)}, pump(1.15 + 0.6 * sn(t * 2), 0.6 * max(0, -sn(t * 2)), 1.5 + 0.7 * sn(t * 2, 0.08)))), True)
    m.clip('hit', 0.38, lambda t: ape(seq(t, [(0, {}), (0.25, {'body': T(0.03, 0.09, -0.03, -8, 5, 0), 'chest': R(-10, 7, 10), 'head': R(-16, 0, 20), 'jaw': R(24, 0, 0), 'eyes': P(s=(1, 1, 0.3)), **pump(0.4, 1.1, 1.4)}, 'o'), (0.6, pump(-0.3, -0.4, 0.2)), (1, {})])), False)
    # death: the ball swells to bursting, goes, and there is nothing left to hold the rest up
    BIG = {'pulse': P(s=1.6), 'body': T(0, 0.05, 0.05, -10, 0, 0), 'chest': R(-14, 0, 0), 'head': R(10, 0, 0), 'jaw': R(36, 0, 0), 'puff': P(s=1.42), 'lamp': P(s=1.03), 'star': P(s=(1.25, 1.25, 0.8)), 'shelfL': R(0, -16, 0), 'shelfR': R(0, 16, 0)}
    FLAT = {'pulse': P(s=0.05), 'body': T(0.0, -0.15, -0.56, 12, 0, 6), 'chest': R(10, 5, 0), 'head': R(8, 12, 24), 'jaw': R(16, 0, 0), 'eyes': P(s=(1, 1, 0.05)), 'puff': P((0, 0.05, -0.06), (0, 0, 0), (1.12, 1.12, 0.22)), 'lamp': P(s=0.9), 'star': P(s=(1.3, 1.3, 0.8)), 'shelfL': R(0, 10, 0), 'shelfR': R(0, -10, 0), '%L': hand(m, 'fistL', (0.42, -0.45, -0.12), (60, 0, -30)), '%R': hand(m, 'fistR', (-0.46, -0.25, -0.12), (60, 0, 30)), '@L': T(0.12, 0.25, 0.0, 40), '@R': T(-0.16, 0.2, 0, 40)}
    m.clip('death', 1.2, lambda t: ape(seq(t, [(0, {}), (0.2, BIG, 'o'), (0.25, {**BIG, 'puff': P(s=(1.5, 1.5, 0.6)), 'body': T(0, 0, -0.05, 8, 0, 0)}, 'i'), (0.55, FLAT, 'I'), (0.64, {**FLAT, 'body': T(0, -0.15, -0.53, 10, 0, 6), 'chest': R(6, 5, 0)}, 'o'), (0.74, FLAT, 'I'), (1, FLAT)])), False)


# ------------------------------------------------------------------ mon_morel_stalker
# The most expensive thing in the produce aisle, and it knows how to wait. Folded up it is a tall morel in its torn volva.
# Unfolded it is a mantis with a head full of holes, and there is something looking out of the holes.

@model('mon_morel_stalker', tris=8950, size=2.4)
def mon_morel_stalker(m):
    b(m)
    RIB = C('#c08e60'); PIT = C('#2a1a1a'); STEM = C('#f6ead0'); SHADE = C('#c8ab8a'); COOL = C('#bccbf2'); VIO = C('#9a86a4'); RUST = C('#94482a'); VEIL = C('#ecd9b4'); EARTH = C('#5e4634'); HORN = C('#3a2838'); BLADE = C('#c09a6e'); EDGE = C('#ffe0a0'); GL = C('#ffae1e'); INK = C('#160e10'); BRU = C('#8a4e30')
    m.dirt = (C('#3e2f22'), 0.45, 0.6); m.alias = {'srfw_paper': SKINM, 'srfw_cloth': SKINM, GILLM: SKINM}; m.sole = (0.16, 0.08); HM = 'srfw_chitin'; m.floor = ('lurk',)                                              # in the lurk its hem is under the ground on purpose
    m.bone('body', (0, 0.04, 1.0)); m.bone('chest', (0, 0.05, 1.28), 'body'); m.bone('head', (0, 0.0, 1.66), 'chest'); m.bone('teeth', (0, -0.16, 1.84), 'head'); m.bone('skirt', (0, 0.04, 1.14), 'body'); m.bone('thread', (0, 0.045, 0.9), 'skirt'); m.bone('tag', (0.12, -0.13, 1.5), 'chest'); m.bone('ember', (0, 0.01, 2.0), 'head'); m.bone('clod', (0, 0.04, 0.0), 'root')
    for sx, nm in ((1, 'L'), (-1, 'R')):
        s_ = lambda x, y, z: V((sx * x, y, z))
        m.bone('leg' + nm, s_(0.1, 0.04, 0.98), 'body'); m.bone('shin' + nm, s_(0.33, -0.13, 0.66), 'leg' + nm); m.bone('foot' + nm, s_(0.27, 0.04, 0.12), 'shin' + nm)
        m.bone('arm' + nm, s_(0.15, 0.02, 1.52), 'chest'); m.bone('fore' + nm, s_(0.46, 0.06, 1.72), 'arm' + nm); m.bone('blade' + nm, s_(0.56, -0.4, 1.62), 'fore' + nm)
    g = m.group('stem', voxel=0.0135, tris=2700, smooth=2, cavity=0.75); SM = SKINM
    m.tube([(0, 0.05, 0.92), (0, 0.06, 1.1), (0, 0.05, 1.3), (0, 0.03, 1.5), (0, 0.0, 1.72), (0, 0.0, 1.86)], [0.13, 0.12, 0.125, 0.135, 0.09, 0.09], STEM, fuse=g, mat=SM, n=12, bones=['body', 'body', 'chest', 'chest', 'chest', 'chest'])
    for sx, nm in ((1, 'L'), (-1, 'R')):
        s_ = lambda x, y, z: V((sx * x, y, z))
        m.tube([s_(0.07, 0.04, 1.02), s_(0.21, -0.05, 0.88), s_(0.33, -0.13, 0.67)], [0.09, 0.062, 0.052], STEM, 'leg' + nm, fuse=g, mat=SM, n=8); m.tube([s_(0.33, -0.13, 0.66), s_(0.31, -0.06, 0.4), s_(0.27, 0.04, 0.1)], [0.066, 0.054, 0.058], STEM, 'shin' + nm, fuse=g, mat=SM, n=8)
        m.cap(s_(0.33, -0.12, 0.66), s_(0.38, -0.22, 0.76), 0.045, 0.012, STEM, 'shin' + nm, fuse=g, mat=SM); m.cap(s_(0.47, 0.07, 1.73), s_(0.56, 0.2, 1.86), 0.045, 0.012, STEM, 'fore' + nm, fuse=g, mat=SM)          # thorns at knee and elbow
        for ax, ay in ((-0.09, -0.2), (0.1, -0.23), (0.2, 0.0), (0.0, 0.17)):                         # roots for toes
            o = s_(0.27, 0.04, 0.1); m.tube([o, o + V((sx * ax * 0.55, ay * 0.55, -0.03)), o + V((sx * ax, ay, -0.082))], [0.05, 0.034, 0.012], STEM, 'foot' + nm, fuse=g, mat=SM, n=6, sub=1)
        m.tube([s_(0.09, 0.03, 1.5), s_(0.26, 0.09, 1.56), s_(0.46, 0.06, 1.72)], [0.086, 0.064, 0.058], STEM, 'arm' + nm, fuse=g, mat=SM, n=8); m.ell(s_(0.47, 0.07, 1.73), 0.064, STEM, 'fore' + nm, fuse=g, mat=SM)
        m.tube([s_(0.46, 0.06, 1.72), s_(0.53, -0.16, 1.74), s_(0.555, -0.32, 1.67), s_(0.56, -0.4, 1.62)], [0.06, 0.074, 0.064, 0.076], STEM, 'fore' + nm, fuse=g, mat=SM, n=8)
        m.ell(s_(0.56, -0.405, 1.622), (0.076, 0.088, 0.092), STEM, 'fore' + nm, fuse=g, mat=SM)                                        # the wrist: a swollen knuckle the scythe grows out of
        for q0, q1, q2, r_ in ((s_(0.06, 0.0, 1.66), s_(0.2, 0.035, 1.62), s_(0.38, 0.06, 1.7), 0.026), (s_(0.1, 0.07, 1.4), s_(0.2, 0.1, 1.5), s_(0.34, 0.1, 1.61), 0.022)):      # tendons that carry the arm
            m.tube([q0, q1, q2], [r_, r_ * 0.9, r_ * 0.7], STEM, fuse=g, mat=SM, n=6, bones=['chest', 'arm' + nm, 'arm' + nm])
        m.tube([s_(0.38, 0.04, 1.71), s_(0.47, 0.0, 1.785), s_(0.52, -0.14, 1.79)], [0.018, 0.026, 0.016], STEM, 'fore' + nm, fuse=g, mat=SM, n=6)      # and one over the elbow
    N_of = {}
    def keepN(P_, N_): N_of['n'] = N_.copy(); return np.zeros(len(P_))
    m.sculpt(g, keepN); m.sculpt(g, s_folds((0, 0.04, 0), 11, 0.014, 0.0, 0.3)); m.sculpt(g, s_lumps(5, 0.012)); m.sculpt(g, s_wrinkle((0, 0.03, 1.32), (0, 0, 1), 0.06, 0.01, 0.16))
    SEG = [(V((sx * p[0], p[1], p[2])), V((sx * q[0], q[1], q[2])), n) for sx in (1, -1) for p, q, n in (((0.1, 0.04, 1.51), (0.46, 0.06, 1.72), 6), ((0.46, 0.06, 1.72), (0.56, -0.36, 1.64), 6), ((0.1, 0.03, 0.98), (0.33, -0.13, 0.67), 6), ((0.33, -0.13, 0.66), (0.27, 0.04, 0.12), 5))]
    for i, (p, q, n) in enumerate(SEG): m.sculpt(g, s_cords(p, q, n, 0.0085, 0.1, i))
    WR = [np.array((sx * 0.56, -0.405, 1.62)) for sx in (1, -1)]; wrist = lambda P_: np.minimum(np.linalg.norm(P_ - WR[0], axis=1), np.linalg.norm(P_ - WR[1], axis=1))
    def flesh(P_, C_):
        a = np.arctan2(P_[:, 1] - 0.04, P_[:, 0]); C_ = C_ * (0.8 + 0.26 * np.abs(np.sin(a * 5.5 + 1.2 * vnoise(P_, 3, 4))))[:, None]
        C_ = tones(P_, C_, SHADE, 0.75 * (1 - sstep(P_[:, 2], 0.95, 1.62))); C_ = tones(P_, C_, BRU, 0.4 * sstep(vnoise(P_, 6, 17), 0.42, 0.66))
        C_ = tones(P_, C_, EARTH, 0.85 * (1 - sstep(P_[:, 2] + 0.1 * vnoise(P_, 6, 2), 0.03, 0.22)))
        limb = (np.abs(P_[:, 0]) > 0.17) * ((P_[:, 2] > 1.45) | (P_[:, 2] < 0.95)); C_ = tones(P_, C_, dark(STEM, 0.5), 0.7 * limb * np.clip(sum(-s_cords(p, q, n, 1.0, 0.1, i)(P_, None) for i, (p, q, n) in enumerate(SEG)), 0, 1)); C_ = tones(P_, C_, VIO, 0.4 * sstep(vnoise(P_, 7, 41), 0.3, 0.6)); C_ = tones(P_, C_, COOL, 0.6 * limb * sstep(N_of['n'][:, 0] * np.sign(P_[:, 0]) + 0.35 * N_of['n'][:, 2], 0.35, 0.85))      # a cool edge down the outside of arms and shins
        C_ = tones(P_, C_, SHADE, 0.7 * np.exp(-((P_[:, 2] - 1.72) / 0.08) ** 2) * (np.abs(P_[:, 0]) < 0.2)); d = wrist(P_) + 0.035 * vnoise(P_, 14, 5)
        return tones(P_, tones(P_, C_, RUST, 0.9 * (1 - sstep(d, 0.1, 0.24))), HORN, 0.9 * (1 - sstep(d, 0.05, 0.13)))      # flesh, rust, chitin: one skin turning into the other
    m.pattern(g, flesh)
    for sx in (1, -1):
        m.paint((sx * 0.35, -0.14, 0.68), 0.17, BRU, 0.75, group=g); m.paint((sx * 0.47, 0.07, 1.73), 0.13, BRU, 0.75, group=g); m.paint((sx * 0.5, 0.12, 1.79), 0.09, RUST, 0.8, group=g)
    # ---- the head: a honeycomb steeple, leaning
    g = m.group('morel', voxel=0.0145, tris=3300, smooth=1, cavity=0.6); HZ = 1.72
    m.lathe([(0, 0.03), (0.13, 0.0), (0.225, 0.02), (0.27, 0.12), (0.275, 0.25), (0.245, 0.42), (0.19, 0.58), (0.115, 0.72), (0.045, 0.8), (0, 0.81)], RIB, 'head', base=(0, 0.0, HZ), axis=(0.03, 0.05, 1), n=26, fuse=g, mat=CAPM, thr=180)
    def comb(P_, raw_=False):
        a = np.arctan2(P_[:, 1], P_[:, 0]); z = P_[:, 2] - HZ; K = 9
        q = np.stack([np.cos(a) * K / math.tau * 1.05, np.sin(a) * K / math.tau * 1.05, z * 5.6 + 0.12 * np.sin(a * 3)], 1) + 40
        d1, d2 = cells(q, 12); return (d2 - d1) if raw_ else sstep(d2 - d1, 0.1, 0.42)                # 0 on a rib, 1 in a pit
    EY = [(-0.105, 1.99, 0.062, 0.85, 0.3), (0.092, 2.03, 0.097, 1.0, 0.2), (-0.05, 2.175, 0.048, 0.65, 0.55), (0.222, 2.15, 0.024, 1.0, 0.0), (0.16, 2.205, 0.03, 0.9, 0.0), (0.105, 2.262, 0.021, 0.9, 0.0)]      # one that stares, two that squint, and three beads in its corner
    face = lambda P_: np.clip(np.exp(-(((P_ - np.array((0, -0.25, 1.84))) / np.array((0.19, 0.2, 0.075))) ** 2).sum(1) * 1.4), 0, 1)
    m.sculpt(g, lambda P_, N_: (0.026 - 0.075 * comb(P_)) * (1 - 0.85 * face(P_)) * sstep(P_[:, 2], HZ + 0.02, HZ + 0.1))
    # something burns low in there. Every pit has its own coal at the bottom: hot in the middle, red up the walls, black under the
    # lip. A few are nearly out, the ones round the face burn best. In the lurk the coals draw back into the head ('ember')
    PZ = [(0.02, 0.2), (0.12, 0.268), (0.25, 0.273), (0.42, 0.243), (0.58, 0.188), (0.72, 0.113), (0.8, 0.045)]; AX = _align(V((0.03, 0.05, 1)))
    def hp(a, z, off=0.0):
        r = float(np.interp(z, [q[0] for q in PZ], [q[1] for q in PZ])) + off; return V((0, 0, HZ)) + AX @ V((r * math.cos(a), r * math.sin(a), z))
    GR = [(math.tau * i / 90, 0.07 + 0.62 * j / 34) for i in range(90) for j in range(35)]; GP = np.array([tuple(hp(a, z)) for a, z in GR]); GD = comb(GP, True); PITS = []
    for i in np.argsort(-GD):
        p = V(GP[i])
        if GD[i] < 0.46 or len(PITS) > 40: break
        if all((p - q[0]).length > 0.085 for q in PITS): PITS.append((p, GR[i], float(GD[i])))
    hot_ = []; rp = random.Random(9)
    for p, (a, z), d in PITS:
        f = 0.5 + 0.5 * math.cos(a + math.pi / 2); k = 0.5 + 0.5 * f - 0.35 * z; hot_.append(max(0.1, min(1.0, k * (0.22 if rp.random() < 0.22 else rp.uniform(0.7, 1.15)))))
    for i, (p, (a, z), d) in enumerate(PITS):          # the coals round the face burn low: eyes and teeth have the light there
        if z < 0.6 and -math.sin(a) > 0.35: hot_[i] *= 0.3
    PC, HK = np.array([tuple(q[0]) for q in PITS]), np.array(hot_)
    def coal(P_):
        d = np.linalg.norm(P_[:, None, :] - PC[None], axis=2); i = d.argmin(1); return HK[i] * (1 - sstep(d.min(1), 0.05, 0.12))
    def pits(P_, C_):
        k = comb(P_) * (1 - 0.8 * face(P_)); h = coal(P_); C_ = C_ + (np.array(C('#46180e')) - C_) * (np.clip(k * 1.5, 0, 1) * 0.94)[:, None]
        C_ = tones(P_, C_, C('#c8641c'), 0.5 * h * np.exp(-((k - 0.22) / 0.16) ** 2)); return tones(P_, C_, C('#e0641a'), 0.85 * h * sstep(k, 0.72, 1.0))      # their light on the inner edges of the ribs, and down in the cup
    m.pattern(g, pits)
    inner(m, {SKINM: lambda P_: (0.36 + 0.22 * np.exp(-((P_[:, 2] - 1.72) / 0.14) ** 2) * (np.abs(P_[:, 0]) < 0.2)) * (0.55 + 0.45 * sstep(P_[:, 2], 1.12, 1.3)) * (P_[:, 2] < 1.9) * sstep(wrist(P_), 0.12, 0.26),      # pale flesh that never sees the sun: it shines a little, more under the head
              CAPM: lambda P_: (P_[:, 2] > HZ) * (1 - 0.9 * face(P_)) * coal(P_) * (0.16 * sstep(comb(P_), 0.05, 0.4) + 0.42 * sstep(comb(P_), 0.6, 1.0))})
    def coals(skins):
        sk = skins['morel']
        for (p, (a, z), d), k in zip(PITS, hot_):
            if any((p - V((x, -math.sqrt(max(0.001, hr(z_) ** 2 - x * x)), z_))).length < 0.055 + r_ * 1.3 for x, z_, r_, *_ in EY) or float(face(np.array([tuple(p)]))[0]) > 0.3 or z < 0.09: continue
            n = AX @ V((math.cos(a), math.sin(a), 0.12)); u = n.cross(V((0, 0, 1))).normalized(); w = n.cross(u); R_ = 0.036 + 0.03 * (d - 0.46); v, cs = [], []
            for rr, up_, c in ((1.0, 0.004, lit(C('#ff3a0a'), 0.05 * k)), (0.56, 0.007, lit(C('#ff5a10'), 0.42 * k)), (0.0, 0.008, lit(C('#ffb83c'), 0.95 * k))):
                for j in range(8 if rr else 1):
                    b_ = math.tau * j / 8; q = p + (u * math.cos(b_) + w * math.sin(b_) * 1.15) * R_ * rr * (1 + 0.16 * math.sin(j * 2.3 + a * 7)); h, nn = sk.cast(q + n * 0.12, -n, 0.4)[:2]; v.append((h if h is not None else q) + n * up_); cs.append(c)
            raw(m, v, [f for j in range(8) for f in ([j, (j + 1) % 8, 8 + (j + 1) % 8, 8 + j], [8 + j, 8 + (j + 1) % 8, 16])], cs, 'ember', LIT, out=lambda c, n=n: n)
    m.later(coals)
    m.paint((0, 0.02, 2.55), (0.3, 0.3, 0.3), C('#8a4a2c'), 0.55, group=g); m.paint((0, 0, 1.74), (0.34, 0.34, 0.09), SHADE, 0.6, group=g)
    hr = lambda z: 0.29 * math.sqrt(max(0.05, 1 - ((z - 1.93) / 0.66) ** 2))
    for i, (x, z, r, sq, pu) in enumerate(EY):          # every hole has a different tenant: a goat's bar, a fat round one, a slit, and three pinpricks
        y = -math.sqrt(max(0.001, hr(z) ** 2 - x * x)); p = V((x, y, z)); n = V((x, y, 0.06)).normalized(); bn = m.bone('eye%d' % i, p, 'head')
        m.sculpt(g, s_bulge(p, r * 1.7, -0.05)); m.paint(p, r * 2.5, C('#8a4410'), 0.8, 0.5, group=g); m.paint(p, r * 1.75, INK, 1, 0.75, group=g)
        eye(m, p - n * r * 0.4, n, r, r * sq, GL, bn, 'head', C('#4a2c22'), roll=(x * 160), top=(0.62, 0.5, 0.7, 0.9, 0.9, 0.9)[i], bot=(0.7, 0.8, 0.75, 0.9, 0.9, 0.9)[i], pupil=((0.62, 0.22), (0.24, 0.24), (0.16, 0.7), None, None, None)[i], look=((0.1, 0.0), (-0.15, -0.1), (0, 0), 0, 0, 0)[i], core=C('#fff0a0'), n=16 if i < 2 else 12, seg_=8 if i < 2 else 6, glint=(0.12, 0.11, 0)[i]) if i < 3 else spot(m, p - n * r * 0.55, n, r, GL, bn, core=C('#fff0a0'), h=0.75, k=7, peak=0.8)
    MO = [(-0.18, -0.19, 1.87), (-0.09, -0.27, 1.825), (0.01, -0.29, 1.83), (0.1, -0.26, 1.82), (0.18, -0.19, 1.875)]
    m.sculpt(g, s_groove(MO, 0.032, 0.085))
    for a, b_ in zip(MO, MO[1:]):
        for j in range(3):
            m.paint(V(a).lerp(V(b_), j / 3) + V((0, 0.03, 0)), 0.062, INK, 1, 0.62, group=g)
    grin(m, [(-0.15, -0.215, 1.868), (-0.08, -0.262, 1.85), (0.01, -0.28, 1.852), (0.09, -0.258, 1.848), (0.15, -0.215, 1.87)], 9, 0.062, 0.013, 'teeth', seed=8, col=C('#f4e6bc')); grin(m, [(-0.13, -0.225, 1.812), (0.01, -0.272, 1.79), (0.13, -0.222, 1.812)], 7, 0.052, 0.0125, 'teeth', up=True, seed=5, col=C('#f4e6bc'))
    # ---- the volva: the torn bag it hatched from, holed, longest at the back, earth on the hem
    # Nine tatters of four strips each, no two as long; the holes are eaten round, their edges wet and dark; the hem rolls outward.
    NT, NU = 9, 36; rnd = random.Random(4); SK = V((0, 0.045, 1.17)); VR = (0.0, 0.2, 0.38, 0.54, 0.69, 0.84, 1.0); TL = [0.56, 0.38, 0.48, 0.34, 0.58, 0.4, 0.52, 0.35, 0.46]; LEN = []
    for t_ in range(NT):
        a_, b_ = TL[t_], TL[t_ - 1]; LEN += [min(a_, b_) * rnd.uniform(0.6, 0.76), a_ * rnd.uniform(0.76, 0.88), a_, a_ * rnd.uniform(0.7, 0.92)]
    EAT = [(4.0, 0.52, 1.35, 0.17), (12.5, 0.44, 1.0, 0.13), (17.5, 0.64, 1.5, 0.12), (22.5, 0.4, 1.5, 0.17), (28.0, 0.62, 1.2, 0.15), (32.5, 0.42, 1.0, 0.12)]      # strip, how far down, half its width in strips, half its height
    def eaten(i, v):
        """Nearest hole: how far out of it (1 = on its edge), and the way from its middle."""
        return min(((math.hypot(((i - c + NU / 2) % NU - NU / 2) / ra, (v - y) / rb), ((i - c + NU / 2) % NU - NU / 2) / ra, (v - y) / rb, c, y, ra, rb) for c, y, ra, rb in EAT), key=lambda q: q[0])
    def bagp(i, v, off):
        a = math.tau * i / NU; j = int(math.floor(i)) % NU; ln = LEN[j] + (LEN[(j + 1) % NU] - LEN[j]) * (i - math.floor(i)); q = v ** 0.75
        rr = 0.118 + 0.17 * q * (1 + 0.15 * math.sin(a * 9 + 0.6) * v + 0.08 * math.sin(a * 5 + 1)) + 0.045 * max(0, v - 0.7) * 3.3 * (0.4 + ln) + off
        return SK + V((rr * math.cos(a), rr * math.sin(a), 0.02 - ln * v ** 1.1))
    v, cs, W_ = [], [], len(VR) + 1; WETR = C('#2e1a1a'); allf = grid(NU, W_ - 1, True)
    open_ = {(i, j) for i in range(NU) for j in range(W_ - 2) if eaten(i + 0.5, (VR[j] + VR[j + 1]) / 2)[0] < 1.0}
    lip = {(i, j) for i in range(NU) for j in range(W_ - 1) if 0 < sum(q in open_ for q in ((i, j), ((i - 1) % NU, j), (i, j - 1), ((i - 1) % NU, j - 1))) < 4}
    for i in range(NU):
        for j, y in enumerate(VR + (0.985,)):
            e, dx, dy, c, y0, ra, rb = eaten(i, y); ii, yy, off = i, y, (0.0, 0.0, 0.002, 0.004, 0.007, 0.013, 0.021, -0.008)[j]
            if (i, j) in lip:
                e = max(e, 1e-3); ii, yy = c + dx / e * ra, y0 + dy / e * rb; off += 0.012; e = 1.0
            v.append(bagp(ii % NU, max(0, min(1, yy)), off)); st = 0.5 + 0.5 * math.sin(i * 2.4) * math.cos(i * 0.9 + 2 * y)
            col_ = mix(light(VEIL, 0.05), dark(VEIL, 0.62), 0.1 + 0.5 * y); col_ = mix(col_, C('#a07a58'), 0.6 * st * min(1, y * 2.5)); col_ = dark(col_, (1.0, 0.8, 0.94, 0.66)[(i * 7 + 1) % 4]); col_ = mix(col_, VIO, 0.6 * max(0.0, n1((math.cos(math.tau * i / NU) * 2, math.sin(math.tau * i / NU) * 2, y * 2), 1.4, 6)))
            col_ = mix(col_, WETR, 0.9 * math.exp(-((e - 1) / 0.3) ** 2) if e >= 1 else 0.9); col_ = mix(col_, dark(EARTH, 0.7), 0.95 * float(sstep(np.array(y + 0.06 * math.sin(i * 2.9)), 0.8, 1.0)))
            cs.append(dark(EARTH, 0.35) if j == 7 else col_)
    hub = lambda c: c - V((0, 0.045, c.z - 0.02)); fs = [f for f in allf if (f[0] // W_, f[0] % W_) not in open_]
    raw(m, v, [f for f in fs if f[0] % W_ < 6], cs, 'skirt', SKINM, out=hub, aok=0.5); raw(m, v, [f for f in fs if f[0] % W_ == 6], cs, 'skirt', SKINM, out=lambda c: V((0, 0, -1)), aok=0.5)
    IN = (0.0, 0.42, 0.74, 0.985); raw(m, [bagp(i, y, -0.016 + 0.01 * (y > 0.9)) for i in range(NU) for y in IN], grid(NU, 3, True), [dark(mix(C('#5a4038'), C('#2a1c1e'), y), 0.9 if i % 2 else 0.6) for i in range(NU) for y in IN], 'skirt', SKINM, out=lambda c: -hub(c), aok=0.5)
    raw(m, [bagp(i, y, -0.02) for i in range(0, NU, 2) for y in (0.05, 0.42, 0.8)], grid(NU // 2, 2, True), [C('#2a1a1c') if y > 0.1 else C('#3a2624') for i in range(0, NU, 2) for y in (0.05, 0.42, 0.8)], 'skirt', SKINM, out=hub, aok=0.5)      # the dark one sees through the holes
    # what you would see looking up it: gills, not nothing
    turned(m, [(0.03, 0.03), (0.215, 0.0)], [lambda k: dark(SHADE, 0.7 if k % 2 else 0.35), lambda k: dark(VEIL, 0.8 if k % 2 else 0.35)], 'skirt', (0, 0.045, 0.99), (0, 0, 1), 28, SKINM, aok=0.3)
    for i in (2, 6, 10, 18, 22, 26, 34):
        p = bagp(i, 1.0, 0.0); horn(m, [p + V((0, 0, 0.03)), p + V((0.006, 0.0, -0.05)), p + V((-0.004, 0.006, -0.1 - 0.03 * (i % 3)))], 0.009, dark(VEIL, 0.6), dark(VEIL, 0.8), 'thread', 3)
    # the clod it stands in while it waits: earth over the hem, roots feeling outward. Gone as soon as it moves
    turned(m, [(0.45, -0.03), (0.37, 0.035), (0.27, 0.1), (0.13, 0.15), (0, 0.16)], [dark(EARTH, 0.5), dark(EARTH, 0.8), EARTH, dark(EARTH, 0.7), dark(EARTH, 0.6)], 'clod', (0, 0.04, 0), (0, 0, 1), 15, SKINM, wob=lambda i, k: (1 + 0.16 * math.sin(k * 2.3 + i) + 0.07 * math.sin(k * 5.1), 0.02 * math.sin(k * 3.7 + i * 2) * (i > 0)), aok=0.4)
    for i, a in enumerate((20, 80, 128, 195, 250, 312)):
        u = V((math.cos(rad(a)), math.sin(rad(a)), 0)); t = V((-u.y, u.x, 0)) * (0.05 if i % 2 else -0.06); o = V((0, 0.04, 0))
        horn(m, [o + u * 0.26 + V((0, 0, 0.07)), o + u * 0.4 + t * 0.5 + V((0, 0, 0.045)), o + u * 0.52 + t + V((0, 0, 0.02)), o + u * (0.6 + 0.05 * (i % 3)) + t * 0.6 + V((0, 0, -0.02))], 0.036, dark(VEIL, 0.55), dark(VEIL, 0.8), 'clod', 5)
    # ---- scythes: chitin grown out of the wrist, notched, honed pale on the inside
    for sx, nm in ((1, 'L'), (-1, 'R')):
        W = V((sx * 0.56, -0.4, 1.62)); K = [W + V((0, 0.02, 0.012)), W + V((sx * 0.03, -0.2, 0.02)), W + V((sx * 0.02, -0.44, -0.12)), W + V((-sx * 0.02, -0.6, -0.42)), W + V((-sx * 0.05, -0.6, -0.8))]
        def cr(t, K=K):
            t = min(0.9999, max(0, t)) * 4; i = int(t); k = t - i; q = lambda j: K[max(0, min(4, j))]; a, b_, c, d = q(i - 1), q(i), q(i + 1), q(i + 2)
            return 0.5 * ((2 * b_) + (c - a) * k + (2 * a - 5 * b_ + 4 * c - d) * k * k + (3 * b_ - a - 3 * c + d) * k ** 3)
        def inn(t):
            d = (cr(t + 0.02) - cr(t - 0.02)).normalized(); return V((1, 0, 0)).cross(d).normalized() * -1
        wd = lambda t: (0.05 + 0.155 * math.sin(math.pi * min(1, t * 1.05 + 0.12)) ** 0.8) * (1 - t ** 5) + 0.002
        N_ = 13
        def bl(u, v, sx=sx):
            nk = 0.02 * (int(round(v * N_)) % 2) * (u > 0.8) * (v < 0.7)
            return cr(v) + inn(v) * (wd(v) * (u - 0.35) * 1.3 + nk) + V((sx * 0.012 * math.sin(u * 3.1), 0, 0))
        def blc(u, v):
            c = mix(HORN, BLADE, 0.25 + 0.6 * v); c = mix(RUST, c, min(1.0, 0.25 + v / 0.28)); c = dark(c, 1.0 + 0.22 * math.sin(v * 38)); return mix(c, EDGE, max(0, (u - 0.55) / 0.45) ** 1.5 * 0.95)
        m.sheet(bl, 4, N_, lambda u, v: 0.08 * (1 - u) ** 0.7 * (1 - 0.72 * v) + 0.004, HORN, 'blade' + nm, mat=HM, thr=35, vc=blc, back=1.0)
        # its root: chitin in thick rings, rust where it leaves the flesh, and five torn fingers of the wrist holding on to it
        ax = (cr(0.16) - cr(0.0)).normalized(); F = _frame(ax, inn(0.08)); turned(m, [(0.05, -0.03), (0.08, 0.035), (0.064, 0.06), (0.076, 0.088), (0.058, 0.112), (0.067, 0.138), (0.04, 0.175)], [RUST, mix(RUST, HORN, 0.4), dark(HORN, 0.6), mix(HORN, BLADE, 0.35), dark(HORN, 0.6), mix(HORN, BLADE, 0.5), dark(HORN, 0.8)], 'blade' + nm, W, ax, 9, HM, scale=(0.72, 1.12, 1), rot=F, aok=0.6)
        for i, (th, L_) in enumerate(((80, 0.2), (150, 0.145), (215, 0.185), (292, 0.13), (12, 0.165))):
            u = V((math.cos(rad(th)) * 0.72, math.sin(rad(th)) * 1.12, 0)); tw_ = V((-u.y, u.x, 0)) * (0.16 if i % 2 else -0.2)
            horn(m, [W + F @ (u * 0.062 + V((0, 0, -0.035))), W + F @ (u * 0.092 + V((0, 0, L_ * 0.3))), W + F @ ((u + tw_ * 0.6) * 0.085 + V((0, 0, L_ * 0.66))), W + F @ ((u + tw_) * 0.064 + V((0, 0, L_)))], 0.031, mix(STEM, RUST, 0.45), mix(RUST, HORN, 0.45), 'blade' + nm, 5)
        v_, c_ = [], []                                                                               # the edge itself, lit: brightest at the belly of the curve
        for j in range(N_ + 1):
            t = 0.16 + 0.84 * j / N_; p = bl(1.0, t); k = math.sin(math.pi * min(1, t * 0.95 + 0.05)); w_ = wd(t) * 0.4; d = inn(t); q = p - d * w_; o = V((0.026 * (1 - 0.7 * t) + 0.003, 0, 0)); v_ += [q + o, p + d * 0.014, q - o]; c_ += [lit(C('#ff7a1a'), 0.05 + 0.06 * k), lit(C('#ffeeb0'), 0.4 + 0.6 * k), lit(C('#ff7a1a'), 0.05 + 0.06 * k)]      # a broad band of it, so an arm is one bright sickle from any side
        raw(m, v_, [[j * 3 + a, j * 3 + a + 1, j * 3 + a + 4, j * 3 + a + 3] for j in range(N_) for a in (0, 1)], c_, 'blade' + nm, LIT, out=lambda c, W=W: V((c.x - bl(1.0, 0.5).x if False else 0, 0, 0)) or V((0, 0, 0)), thr=60)
        k_ = len(m.pieces) - 1; F_ = m.pieces[k_]['f']; Vv = m.pieces[k_]['v']
        for fi, f in enumerate(F_):                                                                   # the two sides of the edge face apart
            n = (Vv[f[1]] - Vv[f[0]]).cross(Vv[f[2]] - Vv[f[0]]); want = 1 if (min(f) % 3) == 0 else -1
            if n.x * want < 0: F_[fi] = f[::-1]
    tagcard(m, (0.11, -0.13, 1.52), 'tag', d=(0.05, -0.12, -1), side=(1, 0.3, 0), s=1.5, col=C('#f6eac0'), ink=C('#c8342c'), string=0.05)
    for p, d, s in (((0.1, 0.1, 1.42), (0.7, 0.6, 0.6), 0.75), ((-0.11, 0.08, 1.3), (-0.9, 0.3, 0.5), 0.6)):
        tiny(m, p, d, s, 'chest', RIB)

    # ---------------------------------------------------------------- motion
    eyes = lambda k, pop=1.0: {'eye%d' % i: P(s=(pop, pop, max(0.04, (k[i % len(k)] if isinstance(k, (list, tuple)) else k) * pop))) for i in range(6)}
    # lurk: everything that is not mushroom is drawn up inside the bag, the holes shut, the bag on the ground. A morel, honestly.
    # Legs, arms and scythes shrink into the stem behind the bag: at 0.2 s of unfolding nobody sees where they come from.
    TUCK = {**{x + s_: P(s=k_) for x, k_ in (('leg', 0.3), ('arm', 0.04)) for s_ in 'LR'}, 'tag': P((-0.12, 0.16, 0), (0, 0, 0), 0.1), 'teeth': P((0, 0.12, 0), (0, 0, 0), 0.1)}

    def lurk(t):
        w = pulse_(t, 0.6, 0.64, 0.74, 0.78)                                                         # once in a while it peeks over its shoulder
        return merge({k: list(v) for k, v in TUCK.items()}, {'ember': P(s=(0.8 + 0.2 * w, 0.8 + 0.2 * w, 0.9)), 'body': P((0, 0, -0.79), (0, 0, 0), (1 + 0.012 * sn(t), 1 + 0.012 * sn(t), 1)), 'chest': T(0, 0, -0.06), 'head': P((0, 0, -0.1), (1.2 * sn(t, 0.1), 1.6 * sn(t * 2, 0.3), 172 - 62 * w)), 'skirt': P((0, 0, 0.02), (0, 0, 40), (1.22, 1.22, 1.0)), 'thread': P((0, 0, 0.05), (0, 0, 0), (1, 1, 0.1)),
                      'armL': P((-0.1, 0.02, -0.12), (0, 60, 0)), 'armR': P((0.1, 0.02, -0.12), (0, -60, 0)), 'foreL': R(70, 60, 0), 'foreR': R(70, -60, 0), 'legL': P((-0.06, 0, 0.1)), 'legR': P((0.06, 0, 0.1))}, {'eye%d' % i: P((0, 0.07 * (1 - w), 0), (0, 0, 0), (0.05 + 0.95 * w, 0.05 + 0.95 * w, 0.04 + (0.7 if i < 3 else 0.9) * w)) for i in range(6)})
    m.clip('lurk', 4.0, lurk, True)
    tw = lambda t, a: bump(t, a, a + 0.03, a + 0.09)
    m.clip('idle', 2.6, lambda t: legs(m, merge(eyes([1 - 0.95 * tw(t, a) for a in (0.55, 0.57, 0.3, 0.75, 0.15, 0.6)]), {'body': T(0.03 * sn(t), 0, -0.07 + 0.015 * sn(t * 2), 6, 0, 0), 'chest': R(6 + 2 * sn(t * 2, 0.1), 3 * sn(t, 0.1), 0), 'head': R(-8 + 3 * sn(t * 2, 0.2), 16 * pulse_(t, 0.2, 0.23, 0.5, 0.54) - 12 * pulse_(t, 0.7, 0.73, 0.9, 0.94), 0),
                                           'armL': R(0, 5 * sn(t), 6 * sn(t)), 'armR': R(0, -5 * sn(t, 0.2), -6 * sn(t, 0.2)), 'foreL': R(-8 * sn(t, 0.1), 0, 0), 'foreR': R(-8 * sn(t, 0.35), 0, 0), 'bladeL': R(20 * tw(t, 0.3) + 5 * sn(t), 0, 0), 'bladeR': R(20 * tw(t, 0.62) + 5 * sn(t, 0.4), 0, 0), 'tag': R(7 * sn(t * 2, 0.2), 0, 0), 'skirt': R(2 * sn(t * 2), 2 * sn(t), 0)})), True)
    # a lope: long low strides with both feet off the ground between them
    gait(m, dur=0.66, step=1.18, lift=0.26, stance=0.4, bob=-0.05, crouch=0.17, sway=0.03, lean=24, roll=4, yaw=12, arm=14, fore=8, bend=0, head=0.9, heel=14, toe=38, narrow=0.05,
         extra=lambda t: {'skirt': R(-16 + 10 * sn(t * 2, 0.2), 6 * sn(t), 0), 'tag': R(20 * sn(t * 2), 0, 0), 'head': R(0, 7 * sn(t * 2, 0.1), 0), 'bladeL': R(-14 + 10 * sn(t, 0.2), 0, 0), 'bladeR': R(-14 + 10 * sn(t, 0.7), 0, 0)})
    # opens both arms like a gate, and shuts it
    OPEN = {**eyes(1, 1.12), 'body': T(0, 0.12, 0.0, -10, 0, 0), 'chest': R(-16, 0, 0), 'head': R(8, 14, 0), 'armL': R(-20, -34, -30), 'armR': R(-20, 34, 30), 'foreL': R(-48, 0, -34), 'foreR': R(-48, 0, 34), 'bladeL': R(-52, 0, 0), 'bladeR': R(-52, 0, 0)}
    m.clip('cast', 0.8, lambda t: legs(m, merge({q: list(v) for q, v in OPEN.items()}, {'head': R(0, 8 * sn(t * 2), 0), 'bladeL': R(9 * sn(t * 4), 0, 0), 'bladeR': R(9 * sn(t * 4, 0.5), 0, 0), 'skirt': R(3 * sn(t * 4), 0, 0)})), True)      # a cleave on its way: arms wide, blades ringing
    SHUT = {**eyes(1, 1.18), 'body': T(0, -0.3, -0.2, 26, 0, 0), 'chest': R(24, 0, 0), 'head': R(-20, 0, 0), 'armL': R(20, 8, 16), 'armR': R(20, -8, -16), 'foreL': R(26, 0, 40), 'foreR': R(26, 0, -40), 'bladeL': R(24, 0, 0), 'bladeR': R(24, 0, 0), 'skirt': R(-26, 0, 0), '@L': T(0, -0.34, 0), '@R': T(0, 0.2, 0, 26)}
    # the shears: both arms swing out round the head, not across it, the right one a beat late, and the head ducks in under them
    AWAY = {'armL': R(4, -14, 30), 'armR': R(4, 14, -30), 'foreL': R(-14, 0, 58), 'foreR': R(-14, 0, -58), 'bladeL': R(-30, 0, 0), 'bladeR': R(-30, 0, 0)}
    side_ = lambda p, s: {k: v for k, v in p.items() if k in ('arm' + s, 'fore' + s, 'blade' + s)}
    WIDE = {**OPEN, 'armL': R(-14, -26, -6), 'armR': R(-14, 26, 6), 'foreL': R(-46, 0, 26), 'foreR': R(-46, 0, -26)}      # up and apart, a pair of horns with the head between them
    trunk = lambda p: {k: v for k, v in p.items() if k[:3] not in ('arm', 'for', 'bla')}
    def attack(t):
        p = seq(t, [(0, {}), (0.3, trunk(OPEN), 'o'), (0.4, {**trunk(SHUT), 'body': T(0, -0.16, -0.12, 14, 0, 0), 'head': R(16, 0, 0)}, 'I'), (0.48, trunk(SHUT), 'o'), (0.64, {**trunk(SHUT), 'body': T(0, -0.27, -0.17, 20, 0, 0)}, 'o'), (1, {})])
        for s, late in (('L', 0.0), ('R', 0.05)):
            p = {**p, **side_(seq(t, [(0, {}), (0.28 + late * 0.6, side_(WIDE, s), 'o'), (0.38 + late, side_(AWAY, s), 'I'), (0.47 + late, side_(SHUT, s), 'o'), (0.64 + late, side_(SHUT, s), 'o'), (1, {})]), s)}
        return legs(m, p)
    m.clip('attack', 0.6, attack, False)
    def reel():          # both arms flung out wide and back: nothing in front of the face, and the face winces
        p = {**eyes([0.12, 0.3, 0.1]), 'body': T(0.03, 0.14, -0.06, -12, 6, 0), 'chest': R(-10, 4, 6), 'head': R(-4, -14, 16), 'teeth': T(0, 0, -0.012), 'skirt': R(16, 0, 0), 'tag': R(40, 0, 0)}
        p = legs(m, {**p, '@L': hand(m, 'bladeL', (0.2, 0.42, -0.06), (-14, 0, 74)), '@pole': P((0.3, 0.8, -0.4))}, ('L',), up='arm', lo='fore', ft='blade')
        return legs(m, {**p, '@R': hand(m, 'bladeR', (-0.18, 0.36, -0.24), (-20, 0, -66)), '@pole': P((-0.3, 0.8, -0.4))}, ('R',), up='arm', lo='fore', ft='blade')
    REEL = reel()
    m.clip('hit', 0.36, lambda t: legs(m, seq(t, [(0, {}), (0.25, REEL, 'o'), (0.6, {'head': R(6, 10, -4)}), (1, {})])), False)
    # death: cut down like a mushroom. The knees go, it falls on its back all of a piece, the head bounces once at the end of its
    # neck; the scythes slap down flat to either side and the legs fold over one way: a cross with a morel on it
    KN = {**eyes(1, 1.15), 'body': T(0, 0, -0.3, -6, 0, 0), 'chest': R(-14, 0, 0), 'head': R(-16, 14, 0), 'armL': R(-24, -30, -30), 'armR': R(-24, 30, 30)}

    def slack(up_=0.0):
        p = {**eyes(0.04), 'body': P((0, 0.12, -0.85), (-80, 0, 5)), 'chest': R(4, 0, 4), 'head': R(-6 + 16 * up_, 14, 10), 'skirt': P((0, 0, 0), (0, 0, 0), (1.12, 0.5, 1.0)), 'thread': P(s=(1, 1, 0.3)), 'tag': P((-0.06, 0.03, 0.0), (4, 0, 14)), 'teeth': T(0, 0, 0)}
        p = legs(m, {**p, '@L': hand(m, 'footL', (0.32, -0.34, -0.03), (-20, 0, 62)), '@pole': P((1, 0.1, 0.1))}, ('L',)); p = legs(m, {**p, '@R': hand(m, 'footR', (0.36, -0.62, -0.03), (-20, 0, 70)), '@pole': P((1, 0.0, 0.25))}, ('R',))
        p = legs(m, {**p, '@L': hand(m, 'bladeL', (0.1, 1.02, -1.56), (0, -90, 30)), '@pole': P((0.2, 1, 0.3))}, ('L',), up='arm', lo='fore', ft='blade')
        return legs(m, {**p, '@R': hand(m, 'bladeR', (-0.1, 0.94, -1.56), (0, 90, -24)), '@pole': P((-0.2, 1, 0.3))}, ('R',), up='arm', lo='fore', ft='blade')
    LIE, LIFT = slack(), slack(1.0)

    def death(t):
        a = legs(m, seq(t, [(0, {}), (0.2, KN, 'o')])); return seq(t, [(0.2, a), (0.52, LIE, 'I'), (0.62, LIFT, 'o'), (0.72, LIE, 'I'), (1, LIE)]) if t > 0.2 else a
    m.clip('death', 1.3, death, False)
    for k, (d_, fn_, lp_) in list(m.clips.items()):
        if k != 'lurk': m.clips[k] = (d_, lambda t, fn_=fn_: {**fn_(t), 'clod': P(s=0.02)}, lp_)


# ------------------------------------------------------------------ mon_deep_sporeling
# The hat is three sizes too big and it knows. Under it: two big wet eyes, more grin than face, and a row of little gill
# lights on threads that swing when it waddles. Still wearing the tag from the Returns desk.

@model('mon_deep_sporeling', tris=8800, size=1.2)
def mon_deep_sporeling(m):
    b(m)
    CAPC = C('#9038b4'); HI = C('#dc6ad0'); RIM = C('#54186c'); LIP = C('#dcb0ee'); STEM = C('#dccfe0'); LILAC = C('#7d62b0'); BASE = C('#8a6248'); GL = C('#3dffbe'); GLC = C('#e8ffd8'); INK = C('#1b1030'); MINT = C('#7fe8c8')
    m.dirt = (C('#4a3830'), 0.16, 0.6); m.alias = {'srfw_paper': SKINM, GILLM: SKINM}
    m.bone('body', (0, 0.02, 0.24)); m.bone('cap', (0, 0.06, 0.66), 'body'); m.bone('tip', (0, 0.2, 1.1), 'cap'); m.bone('eyes', (0, -0.06, 0.525), 'body'); m.bone('jaw', (0, -0.1, 0.36), 'body')
    m.bone('tag', (0.17, -0.2, 0.33), 'body')
    stumps(m, (0.14, 0.02, 0.24), (0.16, -0.03, 0.155), (0.165, 0.01, 0.075), 0.1, 0.08)
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + nm, (sx * 0.25, -0.02, 0.44), 'body'); m.bone('fore' + nm, (sx * 0.4, 0.005, 0.365), 'arm' + nm)
    # ---- a pear of a body
    g = m.group('stem', voxel=0.0125, tris=3300, smooth=4, cavity=0.5)
    m.lathe([(0, 0.14), (0.2, 0.15), (0.3, 0.24), (0.31, 0.34), (0.27, 0.46), (0.235, 0.58), (0.2, 0.72), (0.17, 0.86), (0, 0.9)], STEM, 'body', n=20, fuse=g, mat=SKINM, thr=180)
    m.ell((0, -0.2, 0.335), (0.19, 0.1, 0.075), STEM, 'jaw', fuse=g, mat=SKINM)                      # the under lip
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.ell((sx * 0.17, -0.18, 0.43), (0.07, 0.06, 0.055), STEM, 'body', fuse=g, mat=SKINM)        # cheeks
        m.tube([(sx * 0.2, 0, 0.47), (sx * 0.32, 0.02, 0.43), (sx * 0.4, 0.005, 0.365)], [0.06, 0.044, 0.05], STEM, fuse=g, mat=SKINM, n=8, bones=['body', 'arm' + nm, 'arm' + nm])      # a real elbow, a thin wrist
        m.tube([(sx * 0.4, 0.005, 0.365), (sx * 0.415, -0.075, 0.34), (sx * 0.405, -0.135, 0.335), (sx * 0.4, -0.18, 0.335)], [0.05, 0.05, 0.039, 0.053], STEM, 'fore' + nm, fuse=g, mat=SKINM, n=8)
        for k in (-1, 0, 1):                                                                          # three stubs, spread
            m.cap((sx * 0.4 + k * 0.03, -0.19, 0.335), (sx * 0.405 + k * 0.078, -0.285 + 0.024 * abs(k), 0.312), 0.029, 0.023, STEM, 'fore' + nm, fuse=g, mat=SKINM)
        m.tube([(sx * 0.14, 0.02, 0.25), (sx * 0.16, -0.02, 0.16), (sx * 0.165, 0.0, 0.08)], [0.09, 0.08, 0.075], STEM, fuse=g, mat=SKINM, n=8, bones=['leg' + nm, 'shin' + nm, 'foot' + nm])
        m.ell((sx * 0.18, -0.06, 0.06), (0.112, 0.138, 0.062), STEM, 'foot' + nm, rot=(0, 0, sx * 16), fuse=g, mat=SKINM)
        for k in (-1, 0, 1):
            m.ell((sx * 0.19 + k * 0.066, -0.185 + 0.022 * abs(k), 0.046), (0.041, 0.054, 0.043), STEM, 'foot' + nm, fuse=g, mat=SKINM)
    MO = [(-0.2, -0.19, 0.425), (-0.12, -0.27, 0.375), (0, -0.3, 0.362), (0.12, -0.27, 0.375), (0.2, -0.19, 0.425)]
    m.sculpt(g, s_groove(MO, 0.022, 0.055)); m.sculpt(g, s_wrinkle((0, 0.1, 0.24), (0, 0, 1), 0.05, 0.008, 0.2)); m.sculpt(g, s_folds((0, 0.02, 0), 26, 0.005, 0.0, 0.2, wob=1.4))
    for sx in (1, -1): m.sculpt(g, lambda P_, N_, sx=sx: 0.0065 * np.sin((P_[:, 1] + 0.12) * 210) * np.exp(-(((P_ - np.array((sx * 0.408, -0.125, 0.337))) / np.array((0.07, 0.032, 0.07))) ** 2).sum(1)) - 0.012 * np.exp(-(((P_ - np.array((sx * 0.37, -0.03, 0.385))) / np.array((0.03, 0.016, 0.05))) ** 2).sum(1)))      # folds at the wrist, a crease in the elbow
    def fibres(P_, C_):                                                                               # a stem: long fibres, lilac under the hat, earth at the foot, and the gills' light on its brow
        a = np.arctan2(P_[:, 1] - 0.02, P_[:, 0]); z = P_[:, 2]; mid = np.abs(P_[:, 0]) < 0.33
        f = vnoise(np.stack([np.cos(a) * 9, np.sin(a) * 9, z * 2.2], 1), 1.0, 5); C_ = C_ * (1 + 0.24 * f)[:, None]; C_ = tones(P_, C_, LILAC, 0.6 * sstep(f, 0.25, 0.7))
        toe = sstep(-P_[:, 1], 0.09, 0.2) * (z < 0.13); C_ = tones(P_, C_, BASE, 0.85 * (1 - sstep(z + 0.08 * vnoise(P_, 8, 3), 0.12, 0.32)) * (1 - 0.95 * toe)); C_ = tones(P_, C_, C('#fff0e2'), 0.8 * toe); C_ = tones(P_, C_, LILAC, 0.85 * sstep(z, 0.55, 0.72) * mid)
        C_ = tones(P_, C_, MINT, 0.62 * sstep(z, 0.4, 0.62) * sstep(-P_[:, 1], 0.02, 0.2) * mid); return tones(P_, C_, C('#a8805c'), 0.55 * sstep(vnoise(P_, 11, 23), 0.45, 0.7))
    m.pattern(g, fibres)
    # the hat lights the face like a lamp: collar, brow and cheeks, less and less down the belly. Paler flesh shines a little all over
    inner(m, {SKINM: lambda P_: np.clip(0.15 + 0.55 * np.exp(-((P_[:, 2] - 0.6) / 0.17) ** 2) * (0.45 + 0.55 * sstep(-P_[:, 1], -0.1, 0.15)), 0, 0.72) * np.maximum(sstep(P_[:, 2], 0.0, 0.3), sstep(-P_[:, 1], 0.09, 0.2)), CAPM: lambda P_: 0.3 * sstep(P_[:, 2], 0.6, 1.0)})
    for sx in (1, -1):
        m.sculpt(g, s_bulge((sx * 0.1, -0.245, 0.525), 0.08, -0.045)); m.paint((sx * 0.1, -0.23, 0.522), (0.11, 0.1, 0.105), C('#3a2060'), 0.9, 0.55, group=g)
        m.paint((sx * 0.19, -0.2, 0.43), 0.075, C('#e27fb8'), 0.65, group=g); m.paint((sx * 0.4, -0.29, 0.31), (0.16, 0.1, 0.09), C('#5c3222'), 0.95, 0.5, group=g); m.paint((sx * 0.408, -0.128, 0.337), (0.06, 0.02, 0.06), LILAC, 0.6, group=g)
    for a, b_ in zip(MO, MO[1:]):
        for j in range(3):
            m.paint(V(a).lerp(V(b_), j / 3) + V((0, 0.02, 0)), 0.042, INK, 1.0, 0.6, group=g)
    grin(m, [(-0.165, -0.22, 0.42), (-0.1, -0.268, 0.4), (0, -0.29, 0.392), (0.1, -0.268, 0.4), (0.165, -0.22, 0.42)], 8, 0.036, 0.018, 'body', seed=3)
    grin(m, [(-0.13, -0.25, 0.362), (0, -0.292, 0.342), (0.13, -0.25, 0.362)], 5, 0.032, 0.017, 'jaw', up=True, seed=6)
    for sx, r in ((1, 0.08), (-1, 0.066)):                                                            # big, round, wet, and not the same size
        eye(m, (sx * 0.102, -0.205, 0.525), (sx * 0.2, -1, 0.1), r, r * 1.04, GL, 'eyes', 'body', C('#9a80b8'), roll=-sx * 14, top=0.6, bot=0.74, pupil=(0.4, 0.44), look=(-sx * 0.12, -0.02), core=C('#c8ffe8'), glint=0.2, n=16)
    # a torn ring where the veil let go
    NR = 24; ring = lambda i, j: V(((0.215 + 0.075 * j / 2 * (1 + 0.25 * math.sin(i * 2.1))) * math.cos(math.tau * i / NR), 0.02 + (0.215 + 0.075 * j / 2 * (1 + 0.25 * math.sin(i * 2.1))) * math.sin(math.tau * i / NR), 0.655 - 0.03 * j / 2 - (0.01 + 0.05 * abs(math.sin(i * 1.7))) * (j / 2) ** 2))
    for up_, k in ((1, 1.0), (-1, 0.6)):
        raw(m, [ring(i, j) for i in range(NR) for j in range(3)], grid(NR, 2, True), [dark(mix(LILAC, C('#c4a8dc'), j / 2), k * (1.0 if i % 2 else 0.72)) for i in range(NR) for j in range(3)], 'body', SKINM, out=lambda c, u=up_: V((0, 0, u)), aok=0.4)
    # ---- the hat: a drooping bell with a bent tip
    CT = Euler((rad(-31), rad(6), 0)).to_matrix(); O = V((0, 0.1, 0.775)); cq = lambda p: O + CT @ V(p); A = CT @ V((0, 0, 1))
    g = m.group('cap', voxel=0.0165, tris=3000, smooth=3)
    PR = [(0.0, 0.05), (0.2, 0.03), (0.36, -0.05), (0.455, -0.15), (0.505, -0.185), (0.53, -0.13), (0.505, 0.0), (0.425, 0.14), (0.3, 0.26), (0.18, 0.35), (0.1, 0.44), (0, 0.47)]
    m.lathe(PR, CAPC, 'cap', base=O, axis=A, n=30, fuse=g, mat=CAPM, thr=180)
    m.tube([cq((0, 0.0, 0.3)), cq((0, 0.03, 0.44)), cq((0.03, 0.13, 0.55)), cq((0.06, 0.24, 0.53))], [0.17, 0.105, 0.062, 0.04], CAPC, fuse=g, mat=CAPM, n=9, bones=['cap', 'tip', 'tip', 'tip'])
    Oi, Ci = np.array(O), np.array(CT.transposed())
    def rim(P_, N_):                                                                                  # pleats: the hem hangs in soft folds
        q = (P_ - Oi) @ Ci.T; a = np.arctan2(q[:, 1], q[:, 0]); k = sstep(np.hypot(q[:, 0], q[:, 1]), 0.27, 0.5)
        return np.outer((0.032 * np.sin(a * 5 + 0.8) + 0.016 * np.sin(a * 11)) * k, np.array(A))
    NOT = ((1.85, 0.24, 0.27), (3.75, 0.1, 0.11), (0.35, 0.08, 0.08))                                          # where the hem is torn: a deep notch behind, two nicks
    def tear(P_, N_):
        q = (P_ - Oi) @ Ci.T; a = np.arctan2(q[:, 1], q[:, 0]); r_ = np.hypot(q[:, 0], q[:, 1]); d = np.zeros((len(P_), 3)); u = np.stack([np.cos(a), np.sin(a), 0 * a], 1)
        for a0, w, h in NOT:
            k = np.clip(1 - np.abs((a - a0 + math.pi) % math.tau - math.pi) / w, 0, 1) ** 0.8 * sstep(r_, 0.5 - h, 0.5); d += u * (-h * 1.15 * k)[:, None] + np.outer(0.05 * k, (0, 0, 1.0))
        return d @ Ci
    m.sculpt(g, rim); m.sculpt(g, tear); m.sculpt(g, s_lumps(3.4, 0.02, seed=9)); m.sculpt(g, s_ridge(8, 0.006, seed=2))
    # two families, a great one in each, small ones drifting off; the rest of the felt is bare
    SP = [(rr, a, s) for rr, a, s in ((0.3, 5.1, 0.092), (0.41, 4.62, 0.05), (0.42, 5.5, 0.056), (0.19, 4.3, 0.036), (0.45, 5.02, 0.028), (0.33, 5.95, 0.03), (0.46, 4.2, 0.022), (0.47, 5.85, 0.022),
                                      (0.29, 1.35, 0.1), (0.42, 0.9, 0.054), (0.2, 2.2, 0.044), (0.43, 1.5, 0.036), (0.4, 0.45, 0.026), (0.37, 2.35, 0.028), (0.46, 1.15, 0.022), (0.4, 3.15, 0.04), (0.46, 3.4, 0.022), (0.31, 3.0, 0.02))]
    sps = []
    for rr, a, s in SP:
        sps.append((cq((rr * math.cos(a), rr * math.sin(a), 0.36 * (1 - (rr / 0.52) ** 1.7))), (CT @ V((math.cos(a) * rr * 1.7, math.sin(a) * rr * 1.7, 0.55))).normalized(), s))
    def felt(P_, C_):
        q = (P_ - Oi) @ Ci.T; a = np.arctan2(q[:, 1], q[:, 0]); r_ = np.hypot(q[:, 0], q[:, 1])
        C_ = C_ * (1 + 0.3 * vnoise(np.stack([np.cos(a) * 11, np.sin(a) * 11, r_ * 2], 1), 1.0, 4))[:, None]; C_ = tones(P_, C_, C('#661a70'), 0.7 * sstep(vnoise(P_, 5, 8), 0.15, 0.55)); C_ = tones(P_, C_, C('#c04cb0'), 0.45 * sstep(vnoise(P_, 3.2, 19), 0.2, 0.6))
        for p, n, s in sps:                                                                           # each light stains the felt round it
            C_ = tones(P_, C_, C('#38b8c0'), 0.75 * np.exp(-(np.linalg.norm(P_ - np.array(p), axis=1) / (s * 1.75)) ** 2.5))
        edge_ = np.min([np.maximum(0, np.abs((a - a0 + math.pi) % math.tau - math.pi) / w - 1) * w * 3 + np.maximum(0, (0.5 - h) - r_) * 4 for a0, w, h in NOT], axis=0)      # a paler lip round the hem and in the tears
        k = np.maximum(sstep(r_, 0.44, 0.5) * sstep(-q[:, 2], 0.09, 0.17), 0.8 * np.exp(-(edge_ / 0.085) ** 2) * sstep(r_, 0.26, 0.36)) * (q[:, 2] < 0.06); return tones(P_, C_, LIP, 0.8 * k)
    m.paint(cq((0, 0, -0.17)), (0.66, 0.66, 0.15), RIM, 0.85, group=g); m.paint(cq((0, 0, 0.36)), (0.34, 0.34, 0.24), HI, 0.7, group=g); m.paint(cq((0.05, 0.22, 0.54)), 0.14, light(HI, 0.45), 0.8, group=g)
    m.paint(O + A * -0.05, (0.34, 0.34, 0.1), INK, 0.9, group=g); m.pattern(g, felt)
    for p, n, s in sps:
        m.stud('cap', p, n, lambda q, nn, s=s: spot(m, q, nn, s, GL, 'cap', core=GLC, h=0.4, k=11 if s > 0.035 else 7, peak=0.85))
    # gills over a lit hollow: brightest at the stem, dying toward the hem
    turned(m, [(0.44, -0.15), (0.33, -0.06), (0.19, 0.0)][::-1], [lit(GLC, 1.0), lit(GL, 0.8), lit(GL, 0.3)], 'cap', O - A * 0.02, A, 24)
    G = 30
    for i in range(G):
        a = math.tau * i / G; u = V((math.cos(a), math.sin(a), 0)); t = V((-math.sin(a), math.cos(a), 0)) * 0.009; v, cs = [], []
        for rr, z, d in ((0.19, 0.0, 0.07), (0.32, -0.06, 0.075), (0.445, -0.16, 0.022)):
            k = (0.445 - rr) / 0.255; v += [cq(u * rr + V((0, 0, z)) - t), cq(u * (rr - 0.012) + V((0, 0, z - d))), cq(u * rr + V((0, 0, z)) + t)]; cs += [lit(GL, 0.16 + 0.55 * k), mix(C('#050310'), lit(GL, 0.2), 0.3 + 0.6 * k), lit(GL, 0.16 + 0.55 * k)]
        raw(m, v, [[j * 3 + q, j * 3 + q + 1, j * 3 + q + 4, j * 3 + q + 3] for j in range(2) for q in (0, 1)], cs, 'cap', LIT, out=lambda c, a=a: (CT @ V((-math.sin(a), math.cos(a), 0))) * (1 if (c - O).dot(CT @ V((-math.sin(a), math.cos(a), 0))) > 0 else -1), thr=40)
    # through the tear behind one looks at the gills from above: they are alight
    v, cs = [], []; NB = 14
    for i in range(NB + 1):
        a = 1.85 + 0.36 * (2 * i / NB - 1)
        for rr, z, k in ((0.17, 0.03, 1.0), (0.31, -0.035, 0.8), (0.455, -0.145, 0.4)): v.append(cq((rr * math.cos(a), rr * math.sin(a), z + 0.02 * (i % 2)))); cs.append(lit(mix(GL, GLC, k * 0.6), k) if i % 2 else lit(GL, 0.1 * k))
    raw(m, v, grid(NB, 2), cs, 'cap', LIT, out=lambda c: A, thr=60)
    # little lights on threads all round the hem
    for i, (a, L, r) in enumerate(((4.05, 0.14, 0.034), (5.35, 0.18, 0.04), (5.95, 0.11, 0.03), (0.75, 0.17, 0.036), (1.7, 0.12, 0.03), (2.5, 0.18, 0.038), (3.35, 0.12, 0.032))):
        bn = m.bone('dr%d' % i, cq((0.5 * math.cos(a), 0.5 * math.sin(a), -0.17)), 'cap'); p = m.bones[bn][0]
        bow = V((math.sin(a * 3 + i), math.cos(a * 2 + i), 0)) * 0.016; m.tube([p + V((0, 0, 0.02)), p - V((0, 0, L * 0.33)) + bow, p - V((0, 0, L * 0.7)) - bow * 0.4, p - V((0, 0, L + 0.008))], [0.0115, 0.009, 0.0075, 0.0085], mix(LILAC, STEM, 0.3), bn, fuse=None, mat=SKINM, n=4, sub=1)
        turned(m, [(0, -r), (r * 0.6, -r * 0.8), (r * 0.98, -r * 0.18), (r * 0.8, r * 0.45), (r * 0.26, r * 1.15)], [lit(GLC, 0.75), lit(GLC, 1.0), lit(GL, 0.8), lit(GL, 0.35), lit(GL, 0.1)], bn, p - V((0, 0, L + r)), (0, 0, 1), 9)      # a drop: round below, hot in the belly
    # ---- the tag nobody came back for
    tagcard(m, (0.2, -0.265, 0.33), 'tag', d=(0.08, -0.12, -1), side=(1, 0.42, 0), s=1.15, col=C('#f2e2b4'), ink=C('#c8342c'), string=0.05)
    m.bone('tag2', cq((0.12, 0.49, -0.17)), 'cap'); tagcard(m, cq((0.12, 0.49, -0.15)), 'tag2', d=(0.05, 0.1, -1), side=(-1, 0.15, 0), s=1.05, col=C('#f2e2b4'), ink=C('#c8342c'), string=0.05)      # and one it has not found yet
    DRA = (4.05, 5.35, 5.95, 0.75, 1.7, 2.5, 3.35)
    fling = lambda k: {**{'dr%d' % i: R(68 * k * math.sin(a), -68 * k * math.cos(a), 0) for i, a in enumerate(DRA)}, 'tag2': R(60 * k, 0, 0)}      # every drop straight out from the hem

    def lights(t, k=1.0, f=2):
        return {**{'dr%d' % i: R(9 * k * sn(t * f, i * 0.23), 9 * k * sn(t * f, i * 0.31 + 0.2), 0) for i in range(7)}, 'tag': R(6 * k * sn(t * f, 0.1), 8 * k * sn(t * f, 0.4), 0), 'tag2': R(7 * k * sn(t * f, 0.3), 9 * k * sn(t * f, 0.05), 0)}
    blink = lambda t, a: P(s=(1, 1, 1 - 0.94 * bump(t, a, a + 0.025, a + 0.055)))
    m.clip('idle', 2.8, lambda t: legs(m, merge({'body': P((0.012 * sn(t), 0, -0.012 + 0.012 * sn(t * 2)), (0, 3.5 * sn(t), 5 * sn(t, 0.2)), (1 + 0.015 * sn(t * 2, 0.5), 1 + 0.015 * sn(t * 2, 0.5), 1)), 'cap': T(0, 0, 0.012 * sn(t * 2, 0.12), 3 * sn(t * 2, 0.2) - 4 - 10 * pulse_(t, 0.56, 0.6, 0.72, 0.78), 5 * sn(t, 0.1), 0),
                                                 'tip': R(5 * sn(t * 2, 0.35), 9 * sn(t, 0.3), 0), 'eyes': P(s=(1, 1, blink(t, 0.3)[8] * blink(t, 0.56)[8])), 'jaw': R(5 * sn(t * 2, 0.6), 0, 0), 'armL': R(6 * sn(t, 0.1), 7 * sn(t * 2), 0), 'armR': R(-6 * sn(t, 0.1), -7 * sn(t * 2), 0)}, lights(t))), True)
    # a scurry: the hips throw the whole short leg forward (half of every stride is in the hip), and it hops between feet
    SP_, ST = 0.44, 0.31
    def scurry(t):
        hp = {}
        for s_, ph in (('L', t), ('R', t + 0.5)):
            h = 0.52 * feet_at(ph, SP_, 0.1, ST)[1]; hp['leg' + s_] = P((0, h, 0)); hp['@' + s_] = P((0, -h, 0))
        w = math.cos(math.tau * (t - ST / 2))                                                        # +1 while it stands on its left foot
        lag = math.cos(math.tau * (t - ST / 2 - 0.17))
        for i in range(7): hp['dr%d' % i] = R(0, 24 * lag, 0)
        return merge(hp, {'body': P((0.02 * w, 0, 0)), 'cap': T(0, 0, 0.035 * sn(t * 2, 0.3), 6 * sn(t * 2, 0.3) - 26, 17 * lag - 8 * w, 0), 'tip': R(-14 + 20 * sn(t * 2, 0.02), 34 * math.cos(math.tau * (t - ST / 2 - 0.3)), 0), 'armL': R(24, -34 - 14 * sn(t * 2), 0), 'armR': R(24, 34 + 14 * sn(t * 2), 0)}, lights(t, 2.6))
    gait(m, dur=0.36, step=SP_, lift=0.215, stance=ST, bob=-0.035, crouch=-0.012, sway=0.03, lean=3, roll=13, yaw=12, arm=24, fore=10, bend=6, heel=10, toe=30, extra=scurry)
    # throws its whole hat at you, face first, mouth open
    WIND = {'body': T(0, 0.1, -0.07, -24, 0, 0), 'cap': T(0, 0, -0.05, -22, 0, 0), 'tip': R(18, 0, 0), 'jaw': R(16, 0, 0), 'armL': R(30, -60, 0), 'armR': R(30, 60, 0)}
    HIT = {'body': T(0, -0.3, -0.03, 18, 0, 0), 'cap': T(0, 0.03, 0.06, -44, 0, 0), 'tip': R(-34, 0, 0), 'jaw': R(26, 0, 0), 'eyes': P(s=1.1), 'armL': R(70, -20, 0), 'armR': R(70, 20, 0), '@L': T(0, -0.08, 0), '@R': T(0, 0.06, 0, 22)}
    SPLAT = {**HIT, 'body': T(0, -0.33, -0.07, 20, 0, 0), 'cap': P((0, 0.03, -0.02), (-52, 0, 0), (1.2, 1.2, 0.72)), 'tip': R(34, 0, 0)}      # the blow itself: the hat squashed flat behind the face, everything on it flying
    m.clip('attack', 0.6, lambda t: legs(m, merge(seq(t, [(0, {}), (0.3, WIND, 'o'), (0.43, HIT, 'I'), (0.52, SPLAT, 'o'), (0.68, {**HIT, 'body': T(0, -0.24, -0.05, 14, 0, 0), 'cap': T(0, 0.02, 0.05, -30, 0, 0), 'tip': R(-10, 0, 0)}, 'o'), (1, {})]), fling(pulse_(t, 0.4, 0.5, 0.58, 0.8)), lights(t, 2 * bump(t, 0.5, 0.75, 1.05)))), False)
    # spore puff: puffs up, shakes its hat, the lights blaze
    CH = {'body': P((0, 0, 0.0), (-8, 0, 0), (1.1, 1.1, 1.04)), 'cap': T(0, 0, 0.03, -14, 0, 0), 'jaw': R(8, 0, 0), 'armL': R(-30, -80, 0), 'armR': R(-30, 80, 0)}
    m.clip('cast', 0.9, lambda t: legs(m, merge({k: list(v) for k, v in CH.items()}, {'cap': R(0, 9 * sn(t * 4), 10 * sn(t * 4, 0.25)), 'tip': R(0, 16 * sn(t * 4, 0.1), 0)}, lights(t, 3, 4))), True)
    m.clip('hit', 0.36, lambda t: legs(m, merge(seq(t, [(0, {}), (0.25, {'body': T(0, 0.07, -0.05, -18, 9, 0), 'cap': T(0, 0, 0.12, -16, 12, 16), 'tip': R(-20, 20, 0), 'jaw': R(20, 0, 0), 'eyes': P(s=(1.05, 1.05, 0.35)), 'armL': R(-50, -50, 0), 'armR': R(-50, 50, 0)}, 'o'), (0.6, {'cap': T(0, 0, -0.03, 8, 0, 0)}), (1, {})]), lights(t, 4 * bump(t, 0, 0.3, 1)))), False)
    # death: sits down hard, and the hat comes down over everything like a candle snuffer
    SIT = {'body': T(0, 0, -0.14), 'legL': R(-70, -20, 0), 'legR': R(-70, 20, 0)}; SQ = 0.45; cs = (1 / 1.1, 1 / 1.1, 1 / SQ)
    END = {**SIT, 'body': P((0, 0, -0.12), (0, 0, 0), (1.1, 1.1, SQ)), 'cap': P((0.02, -0.03, -0.56), (18, -10, 20), cs), 'tip': R(-40, 30, 0), 'eyes': P(s=(1, 1, 0.05)), 'armL': R(-10, 42, 0), 'armR': R(-10, -42, 0)}
    out_ = lambda t: {'dr%d' % i: P((0, 0, 0), (0, 0, 0), max(0.02, 1 - seg(t, 0.55 + i * 0.05, 0.62 + i * 0.05))) for i in range(7)}
    m.clip('death', 1.2, lambda t: merge(seq(t, [(0, {}), (0.12, {'body': T(0, 0.02, 0.04, -10, 0, 0), 'cap': T(0, 0, 0.16, -16, 0, 0), 'eyes': P(s=1.12), 'jaw': R(24, 0, 0), 'armL': R(-100, -30, 0), 'armR': R(-100, 30, 0)}, 'o'),
                                                 (0.36, {**SIT, 'cap': T(0, 0, 0.2, -10, 0, 8), 'eyes': P(s=1.1), 'armL': R(-90, -30, 0), 'armR': R(-90, 30, 0)}, 'I'), (0.58, END, 'I'), (0.68, {**END, 'cap': P((0.02, -0.03, -0.47), (26, -4, 20), cs)}, 'o'), (0.78, END, 'I'), (1, END)]), out_(t)), False)


