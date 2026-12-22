"""The packs of The Lost & Found (dun_lost_and_found): things nobody came back for.

  mon_umbrella       a polka-dot umbrella that hops on one yellow boot and bites with its ribs
  mon_suitcase       a suitcase mimic: zipper teeth, a necktie for a tongue, four odd shoes
  mon_dust_bunnies   five dust bunnies of dryer lint with button eyes
  mon_forgotten_coat an empty coat still on its hanger, with one mitten and one glove
  mon_sock_serpent   a snake of odd socks knotted together, with a sock-puppet head

Kit: monlib.py + monlib_a.py (@beast). Same contracts as the other mon_*.py files: 1 unit = 1 m, faces -Y, +X is its left.
"""
from monlib_a import *

rad = math.radians
BRASS_ = C('#e3ae3c'); STEEL_ = C('#a9b0ba'); TAG = C('#f4cf72'); STAMP = C('#b3261e'); INK_ = C('#2a2230'); STRING = C('#d9c39a'); IVORY = C('#f7eed2')


def bands(lst, eps=0.0004):
    """[(v start, colour), ...] -> rows for surf: a crisp stripe starts at every v."""
    out = []
    for i, (v, c) in enumerate(lst):
        if i:
            out.append((v - eps, lst[i - 1][1]))
        out.append((v, c))
    if out[-1][0] < 1:
        out.append((1.0, lst[-1][1]))
    return out


def fill(rows, step):
    """Add rows so none are further apart than step."""
    out = [rows[0]]
    for (v0, c0), (v1, c1) in zip(rows, rows[1:]):
        n = max(1, int(math.ceil((v1 - v0) / step - 0.01)))
        out += [(lerp(v0, v1, k / n), mix(c0, c1, k / n)) for k in range(1, n + 1)]
    return out


def surf(m, fn, nu, rows, bone=None, mat='cloth', w=None, closed=False, back=None, thick=0.012, thr=75, out=None, shade=None, tint=None):
    """A grid fn(u, v) -> point. rows = [(v, colour)]; shade(u, v, colour) -> colour. back = None: one side only, facing away
    from `out` (a point, or fn(p) -> point); back = a colour or a factor: a solid sheet whose other side is painted so."""
    if isinstance(rows, int):
        raise ValueError('rows is a list')
    cu = nu if closed else nu + 1; nr = len(rows); v, vc, vw, uvs = [], [], [], []
    for i in range(cu):
        for (q, c) in rows:
            u = i / nu; v.append(V(fn(u, q))); vc.append(tuple(shade(u, q, c)) if shade else tuple(c)); uvs.append((u, q))
            vw.append(w(u, q) if w else None)
    f = [(i * nr + j, ((i + 1) % cu) * nr + j, ((i + 1) % cu) * nr + j + 1, i * nr + j + 1) for i in range(nu) for j in range(nr - 1) if rows[j + 1][0] - rows[j][0] > 0.0006]
    if out is not None:
        s = 0.0
        for q in f:
            n = (v[q[2]] - v[q[0]]).cross(v[q[3]] - v[q[1]]); c = (v[q[0]] + v[q[2]]) / 2; s += n.dot(c - V(out(c) if callable(out) else out))
        if s < 0:
            f = [tuple(reversed(q)) for q in f]
    if back is None:
        return m.mesh(v, f, vc, bone, mat, thr, w=vw if w else None, tint=tint)
    nn = [Vector() for _ in v]
    for q in f:
        k = (v[q[2]] - v[q[0]]).cross(v[q[3]] - v[q[1]])
        for i in q:
            nn[i] += k
    nn = [x.normalized() if x.length > 1e-12 else Vector((0, 0, 1)) for x in nn]; n = len(v)
    bc = [tuple(back(*x)) for x in uvs] if callable(back) else [tuple(back)] * n if isinstance(back, tuple) else [dark(c, back) for c in vc]
    vv = [v[i] + nn[i] * thick * 0.5 for i in range(n)] + [v[i] - nn[i] * thick * 0.5 for i in range(n)]
    ff = f + [tuple(n + i for i in reversed(q)) for q in f]
    seen = {}; cut = {j + e for j in range(nr - 1) if rows[j + 1][0] - rows[j][0] <= 0.0006 for e in (0, 1)}      # stripes meet there: no rim
    for q in f:
        for a, b in zip(q, q[1:] + q[:1]):
            seen[(a, b)] = 1
    ff += [(b, a, n + a, n + b) for (a, b) in seen if (b, a) not in seen and not (a % nr == b % nr and a % nr in cut)]
    return m.mesh(vv, ff, vc + bc, bone, mat, thr, w=vw * 2 if w else None, tint=tint)


def curve(pts):
    """Catmull-Rom through pts: fn(0..1) -> point."""
    pts = [V(p) for p in pts]; N = len(pts) - 1

    def at(x):
        x = max(0.0, min(1.0, x)) * N; i = min(int(x), N - 1); t = x - i; a, b, c, d = pts[max(0, i - 1)], pts[i], pts[i + 1], pts[min(N, i + 2)]
        return 0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)
    return at


def track(xs, ys):
    """Smooth 1-D table."""
    def at(x):
        for i in range(len(xs) - 1):
            if x <= xs[i + 1]:
                return lerp(ys[i], ys[i + 1], smooth01((x - xs[i]) / (xs[i + 1] - xs[i])))
        return ys[-1]
    return at


def tubef(at, r, ref=(0, 0, 1)):
    """fn(u, v) for surf: a tube of radius r(v) round the curve at(v)."""
    def fn(u, v):
        p = at(v); t = (at(min(1, v + 0.01)) - at(max(0, v - 0.01))).normalized(); s = t.cross(V(ref)); s = s.normalized() if s.length > 1e-3 else t.orthogonal().normalized(); b = s.cross(t); a = math.tau * u
        return p + (s * math.cos(a) + b * math.sin(a)) * r(v)
    return fn


def disc(m, c, n, r, col, bone, mat='cloth', k=8, w=None, lift=0.004, up=(0, 0, 1), sx=1.0, dome=0.0):
    """A flat decal (dots, stickers, stamps)."""
    n = V(n).normalized(); u = V(up) - n * V(up).dot(n); u = u.normalized() if u.length > 1e-4 else n.orthogonal().normalized(); s = u.cross(n); c = V(c) + n * lift
    v = [c + n * dome] + [c + (s * math.cos(math.tau * i / k) * sx + u * math.sin(math.tau * i / k)) * r for i in range(k)]
    f = [(0, 1 + i, 1 + (i + 1) % k) for i in range(k)]
    if (v[1] - v[0]).cross(v[2] - v[0]).dot(n) < 0:
        f = [tuple(reversed(q)) for q in f]
    return m.mesh(v, f, col, bone, mat, 80, w=[w] * len(v) if w else None)


def poly(m, c, n, up, pts, col, bone, mat='cloth', lift=0.004, w=None):
    """A flat convex decal from 2-D points (x to the right as you face it, y up)."""
    n = V(n).normalized(); u = V(up) - n * V(up).dot(n); u.normalize(); s = u.cross(n); c = V(c) + n * lift
    v = [c + s * x + u * y for x, y in pts]; f = [tuple(range(len(v)))]
    if (v[1] - v[0]).cross(v[2] - v[0]).dot(n) < 0:
        f = [tuple(reversed(f[0]))]
    return m.mesh(v, f, col, bone, mat, 80, w=[w] * len(v) if w else None)


def claimtag(m, o, bone, s=1.0, d=(0, 0, -1), n=(0, -1, 0), col=TAG, string=0.07, mat='paper', glow=None):
    """A claim check on a string: hangs from o along d, its face along n."""
    o, d, n = V(o), V(d).normalized(), V(n).normalized(); n = (n - d * n.dot(d)).normalized(); x = d.cross(n)
    m.ctube([o, o + d * string * s], 0.006 * s, STRING, bone, n=3, sub=1, caps=False, mat=mat, tint=0.0)
    c = o + d * string * s; hw, L = 0.055 * s, 0.17 * s
    q = [c + x * a + d * b for a, b in ((-hw * 0.45, 0), (hw * 0.45, 0), (hw, hw * 0.6), (hw, L), (-hw, L), (-hw, hw * 0.6))]
    m.sheet(q, [(0, 1, 2, 3, 4, 5)], [light(col, 0.15)] * 3 + [col] * 2 + [light(col, 0.15)], bone, mat=mat, thick=0.012 * s, thr=20, tint=0.0)
    for sg in (1, -1):
        disc(m, c + d * hw * 0.55, n * sg, hw * 0.28, STAMP, bone, mat, 6, lift=0.0085 * s)
        poly(m, c + d * L * 0.52, n * sg, -d, [(-hw * 0.7, -0.013 * s), (hw * 0.7, -0.013 * s), (hw * 0.7, 0.013 * s), (-hw * 0.7, 0.013 * s)], INK_, bone, mat, 0.0085 * s)
        poly(m, c + d * L * 0.76, n * sg, -d, [(-hw * 0.7, -0.008 * s), (hw * 0.3, -0.008 * s), (hw * 0.3, 0.008 * s), (-hw * 0.7, 0.008 * s)], STAMP, bone, mat, 0.0085 * s)


def button(m, c, n, r, col, bone, holes=INK_, thread=None, mat='gloss', k=14, w=None, tmat='cloth'):
    """A coat button; thread = the colour of the cross sewn through it (tmat 'glow' lights it)."""
    c, n = V(c), V(n).normalized(); a = len(m.pieces)
    m.lathe([(r * 0.98, -0.1 * r), (r * 1.04, 0.12 * r), (r * 0.94, 0.3 * r), (r * 0.76, 0.3 * r), (r * 0.66, 0.16 * r), (0, 0.16 * r)] if k > 10 else [(r * 1.0, -0.1 * r), (r * 0.94, 0.28 * r), (r * 0.7, 0.28 * r), (r * 0.62, 0.16 * r), (0, 0.16 * r)], col, bone, base=c, axis=n, n=k, mat=mat, thr=45)
    u = Vector((0, 0, 1)) - n * n.z; u = u.normalized() if u.length > 1e-3 else Vector((0, 1, 0)); s = u.cross(n)
    for i in range(4):
        q = math.pi / 4 + i * math.pi / 2; k < 10 or disc(m, c + (s * math.cos(q) + u * math.sin(q)) * r * 0.32, n, r * 0.15, holes, bone, mat, 5, lift=0.18 * r)
    if thread:
        for sg in (1, -1):
            e = (s * sg + u).normalized(); m.ctube([c + n * r * 0.16 - e * r * 0.36, c + n * r * 0.34, c + n * r * 0.16 + e * r * 0.36], r * 0.085, thread, bone, n=4, sub=1, mat=tmat, tint=0.0)
    if w:
        for pc in m.pieces[a:]:
            pc['w'] = [w] * len(pc['v'])


# ------------------------------------------------------------------ mon_umbrella
# Left on a bus in the rain, and it has been waiting ever since with its mouth open. It folds like a real one: every
# rib is a bone, so it swims through the air like a jellyfish, blows inside out when hit, and shuts on your head.

@beast('mon_umbrella', tris=8800, size=1.6)
def mon_umbrella(m):
    BL = C('#2f6fd0'); BL2 = C('#2558ad'); CR = C('#fbeecb'); GUM = C('#c23a62'); GUMD = C('#4a1030'); YEL = C('#ffae08'); YELD = C('#d9660c'); RED_ = C('#d93a2c'); WOOD_ = C('#a5622c')
    m.ao = 0.5; HZ, R, H = 1.46, 0.78, 0.46; hub = V((0, 0, HZ))
    ang = lambda k: rad(-67.5 + 45 * k)
    m.bone('body', (0, 0, 0.1)); m.bone('boot', (0, 0, 0.1), 'body'); m.bone('pole', (0, 0, 0.34), 'body'); m.bone('hub', hub, 'pole'); m.bone('maw', hub + V((0, 0, -0.1)), 'hub'); m.bone('slide', hub + V((0, 0, -0.52)), 'pole')
    for k in range(8):
        a = ang(k); o = V((math.cos(a), math.sin(a), 0)); m.bone('r%d' % k, hub + o * 0.05, 'hub'); m.bone('q%d' % k, hub + o * R * 0.56 + V((0, 0, -H * 0.56 ** 1.9)), 'r%d' % k)
    m.bone('lidL', hub, 'r0'); m.bone('lidR', hub, 'r7'); m.bone('tag', hub + V((0, 0, 0.15)), 'hub'); m.bone('strap', hub + V((0.0, 0.7, -0.4)), 'q2')

    def dome(g, r):              # g = gores round from rib 0, r 0..1
        f = g % 1.0; sc = math.sin(math.pi * f); a = rad(-67.5 + 45 * g); rr = R * r * (1 - 0.13 * sc * r * r)
        return hub + V((math.cos(a) * rr, math.sin(a) * rr, -H * r ** 1.9 - 0.05 * R * sc * r))

    def wt(g, r):
        k = int(math.floor(g)) % 8; f = smooth01(g % 1.0); q = smooth01((r - 0.42) / 0.28); out = {}
        for i, x in ((k, 1 - f), ((k + 1) % 8, f)):
            out['r%d' % i] = out.get('r%d' % i, 0) + x * (1 - q); out['q%d' % i] = out.get('q%d' % i, 0) + x * q
        return {b: x for b, x in out.items() if x > 0.01}
    for k in range(8):
        c = BL if k % 2 else BL2; torn = k == 2; e = 0.8 if torn else 1.0
        rows = [(0.05, dark(c, 0.62)), (0.25, dark(c, 0.82)), (0.45, c), (0.64, c), (0.8, light(c, 0.08))] + ([(0.86, c), (0.93, dark(c, 0.55))] if torn else [(0.895, light(c, 0.1)), (0.9, CR), (1.0, dark(CR, 0.9))])

        def fn(u, r, k=k, torn=torn):
            if torn and r > 0.9:
                r += (0.05, -0.2, 0.06, -0.16, 0.05)[int(round(u * 4))]
            return dome(k + min(0.9999, max(0.0, u)), r) if u < 1 else dome(k + 1, r)
        surf(m, fn, 4, rows, 'hub', w=lambda u, r, k=k: wt(k + min(u, 0.9999), r) if u < 1 else wt(k + 1, r), back=lambda u, r: mix(C('#3a1c52'), C('#7a3a8c'), r), thick=0.014, out=hub + V((0, 0, -0.6)), shade=lambda u, r, c: mix(c, dark(c, 0.62), abs(u - 0.5) ** 2 * 2.2))
        if not torn:
            for (g, r, s) in ((0.5, 0.36, 0.05), (0.28, 0.66, 0.062), (0.74, 0.74, 0.056)):
                if k in (0, 7) and r < 0.7:
                    continue
                p = dome(k + g, r); n = (dome(k + g + 0.05, r) - p).cross(dome(k + g, r + 0.03) - p); n = -n if n.z < 0 else n; disc(m, p, n, s, CR, 'hub', w=wt(k + g, r), lift=0.015, k=9)
    # a patch sewn on by somebody who used to care
    p = dome(5.5, 0.52); n = (dome(5.55, 0.52) - p).cross(dome(5.5, 0.55) - p); n = -n if n.z < 0 else n
    for (s, c, l) in ((0.125, dark(RED_, 0.55), 0.016), (0.112, RED_, 0.021)):
        poly(m, p, n, (0.2, 0, 1), [(-s, -s), (s, -s * 0.9), (s * 0.95, s), (-s * 0.9, s * 0.95)], c, 'hub', lift=l, w=wt(5.5, 0.52))
    for x in (-0.05, 0.05):
        poly(m, p, n, (0.2, 0, 1), [(x - 0.013, -0.11), (x + 0.013, -0.11), (x + 0.013, 0.11), (x - 0.013, 0.11)], CR, 'hub', lift=0.025, w=wt(5.5, 0.52)); poly(m, p, n, (0.2, 0, 1), [(-0.11, x - 0.013), (0.11, x - 0.013), (0.11, x + 0.013), (-0.11, x + 0.013)], YEL, 'hub', lift=0.028, w=wt(5.5, 0.52))
    for k in range(8):           # seams on top, steel ribs and their struts below, and the ends grown into fangs
        rb, qb = 'r%d' % k, 'q%d' % k; a = ang(k); o = V((math.cos(a), math.sin(a), 0))
        m.ctube([dome(k, r) + V((0, 0, 0.008)) for r in (0.06, 0.35, 0.6, 0.98)], [0.017, 0.016, 0.015, 0.014], dark(BL2, 0.6), bones=[rb, rb, qb, qb], n=5, sub=2, caps=False, mat='cloth')
        m.ctube([dome(k, r) - V((0, 0, 0.028)) for r in (0.06, 0.35, 0.6, 0.97)], 0.013, STEEL_, bones=[rb, rb, qb, qb], n=4, sub=2, caps=False, mat='gloss', tint=0.0)
        s = m.ctube([V((0, 0, HZ - 0.5)) + o * 0.03, dome(k, 0.5) - V((0, 0, 0.03))], 0.01, dark(STEEL_, 0.7), rb, n=4, sub=1, caps=False, mat='gloss', tint=0.0); h = len(s['v']) // 2
        s['w'] = [{'slide': 1.0} if (v - V((0, 0, HZ - 0.5))).length < 0.12 else {rb: 0.6, qb: 0.4} for v in s['v']]
        big = 1.25 if k in (0, 7) else 1.0; e = dome(k, 1.0); m.ball(e, 0.036, BRASS_, qb, mat='gloss', sub=1); m.claw(e + o * 0.01, V((o.x * 0.25, o.y * 0.25, -1)), 0.23 * big, 0.036 * big, qb, col=IVORY, curve=0.4, n=7, up=o)
    # ---- the maw round the pole: gum, a ring of small teeth, a light in the throat
    mz = HZ - 0.17
    m.torus((0, 0, mz), 0.19, 0.055, GUM, 'maw', mat='gloss', n=18, m=7); m.lathe([(0.2, 0.0), (0.2, 0.09), (0, 0.1)], GUMD, 'maw', base=(0, 0, mz - 0.01), n=14, mat='gloss', thr=180)
    m.torus((0, 0, mz + 0.012), 0.125, 0.026, C('#ff4fb0'), 'maw', mat='glow', n=14, m=5)
    for i in range(11):
        a = math.tau * (i + 0.5) / 11; o = V((math.cos(a), math.sin(a), 0)); m.claw(o * 0.175 + V((0, 0, mz - 0.03)), -o * 0.45 + V((0, 0, -1)), 0.085 + 0.03 * (i % 2), 0.02, 'maw', col=IVORY, curve=0.1, n=5, up=o)
    # ---- pole, runner, handle, ferrule
    m.ctube([(0, 0, HZ + 0.03), (0, 0, 0.5)], 0.021, [light(STEEL_, 0.2), STEEL_], 'pole', n=8, sub=1, mat='gloss', tint=0.0); m.lathe([(0.03, -0.05), (0.045, -0.04), (0.045, 0.03), (0.03, 0.04)], INK_, 'slide', base=(0, 0, HZ - 0.52), n=10, mat='gloss')
    m.lathe([(0.0, 0.16), (0.03, 0.155), (0.036, 0.12), (0.03, 0.05), (0.05, 0.03), (0.055, 0.0), (0.04, -0.03)], WOOD_, 'pole', base=(0, 0, 0.42), n=10, mat='leather', thr=60); m.lathe([(0.034, 0), (0.036, 0.03), (0.024, 0.035)], BRASS_, 'pole', base=(0, 0, 0.56), n=10, mat='gloss')
    m.lathe([(0.12, -0.035), (0.075, 0.02), (0.045, 0.055), (0.04, 0.09), (0.0, 0.095)], dark(BL2, 0.7), 'hub', base=(0, 0, HZ + 0.01), n=12, mat='cloth', thr=60); m.claw((0, 0, HZ + 0.08), (0, 0, 1), 0.17, 0.03, 'hub', col=STEEL_, n=8, curve=0.0)
    # ---- one yellow boot
    m.ctube([(0, 0.03, 0.41), (0, 0.03, 0.26), (0, 0.0, 0.14), (0, -0.13, 0.115), (0, -0.28, 0.1)], [0.14, 0.125, 0.14, 0.15, 0.135], [YEL, YEL, dark(YEL, 0.9), YEL, light(YEL, 0.12)], 'boot', n=12, sub=3, squash=[(1, 1), (1, 1), (1, 1), (1.05, 0.85), (1.1, 0.72)], mat='gloss')
    m.torus((0, 0.03, 0.41), 0.128, 0.028, YELD, 'boot', mat='gloss', n=16, m=6); m.lathe([(0.115, 0), (0, 0.0)], C('#3a2410'), 'boot', base=(0, 0.03, 0.415), n=12, mat='gloss')
    m.lathe([(0, 0), (0.155, 0), (0.168, 0.02), (0.168, 0.045), (0.15, 0.055)], dark(RED_, 0.75), 'boot', base=(0, -0.13, 0.0), n=16, mat='gloss', scale=(1, 1.72, 1)); m.lathe([(0.134, 0.0), (0.142, 0.004), (0.142, 0.034), (0.137, 0.038)], RED_, 'boot', base=(0, 0.03, 0.32), n=14, mat='gloss')
    # ---- eyes on the two front ribs, lids of umbrella cloth
    for k, r_, nm, sx in ((0, 0.15, 'lidL', 1), (7, 0.12, 'lidR', -1)):
        c = dome(k, 0.6) + V((0, -0.03, 0.05)); m.torus(c + V((0, 0.02, -0.03)), r_ * 0.98, 0.026, dark(BL2, 0.5), 'r%d' % k, rot=(48, 0, 0), mat='cloth', n=14, m=5)
        m.orb(c, r_, (sx * 0.06, -1, 0.42), 'r%d' % k, iris='#ffd02a', white=C('#fff6dc'), pupil=0.4, iris_r=0.8, glow=True, lid=BL2, lid_open=36 if sx > 0 else 28, lid_tilt=16, lidbone=nm, n=14, lid_mat='cloth', low=-56)
    claimtag(m, (0, 0.03, HZ + 0.16), 'tag', 1.25, d=(0.1, 0.55, -0.55), n=(0, 0.6, 0.6), string=0.12)
    at = curve([dome(2, 0.95), dome(2, 1.0) + V((0, 0.05, -0.08)), dome(2, 1.0) + V((0.02, 0.07, -0.2)), dome(2, 1.0) + V((0.0, 0.03, -0.32))])
    surf(m, lambda u, v: at(v) + V(((u - 0.5) * 0.08, 0, 0)), 2, fill([(0, BL2), (1, BL)], 0.25), 'strap', back=0.7); m.ball(at(0.88) + V((0, 0.015, 0)), 0.02, BRASS_, 'strap', mat='gloss', sub=1)
    m.spring('tag', V((0.03, 0.2, HZ)), f=2.6, damp=0.16, limit=60); m.spring('strap', at(1), f=2.4, damp=0.2, limit=60)
    # ---------------------------------------------------------------- motion
    T_ = [V((-math.sin(ang(k)), math.cos(ang(k)), 0)) for k in range(8)]

    def fold(a, q=0.0, wob=0.0, t=0.0):   # + shuts it, - opens it past flat
        p = {}
        for k in range(8):
            w = wob * sn(t, k * 0.27); p['r%d' % k] = P(rot=spin(T_[k], a + w)); p['q%d' % k] = P(rot=spin(T_[k], q + w * 0.8))
        c = max(0.0, a) / 55; p['maw'] = P(s=(1 - 0.62 * c, 1 - 0.62 * c, 1)); p['slide'] = P(loc=(0, 0, -0.16 * c + 0.1 * max(0, -a) / 40)); return p
    blink = lambda t, *at_: merge(*[{'lidL': P(rot=(80 * bump(t, a - 0.035, a, a + 0.04), 0, 0)), 'lidR': P(rot=(80 * bump(t, a - 0.02, a + 0.015, a + 0.055), 0, 0))} for a in at_])
    sq = lambda k: P(s=(1 + 0.35 * k, 1 + 0.35 * k, 1 - k))
    m.airborne = {'attack', 'hit'}
    m.clip('idle', 2.4, lambda t: merge(fold(3 + 5 * sn(t * 2), 4 * sn(t * 2, -0.12), 2.0, t), {'pole': P(loc=(0, 0, -0.012 * sn(t * 2)), rot=(3 + 2 * sn(t, 0.2), 4 * sn(t), 6 * sn(t, 0.1))), 'hub': P(rot=(-10 + 3 * sn(t * 2, 0.1), -3 * sn(t), 10 * sn(t, 0.05))), 'boot': P(rot=(0, 0, -4 * sn(t)))}, blink(t, 0.2, 0.62, 0.7)), True)

    def move(t):          # hop: folds as it goes up, opens to come down
        air = math.sin(math.pi * max(0.0, min(1.0, (t - 0.18) / 0.62))); up = pulse(t, 0.14, 0.28, 0.42, 0.58); dn = pulse(t, 0.5, 0.68, 0.84, 0.98); land = bump(t, 0.8, 0.92, 1.0) + (1 - seg(t, 0.0, 0.16))
        return merge(fold(6 + 30 * up - 20 * dn, 12 * up - 16 * dn, 1.5, t), {'root': P(loc=(0, 0, 0.42 * air)), 'body': P(rot=(12 * up - 4 * dn, 0, 0)), 'boot': merge({'b': sq(0.16 * land)}, {'b': P(rot=(26 * up - 16 * dn, 0, 0))})['b'], 'pole': P(loc=(0, 0, -0.1 * land), rot=(8 + 8 * up, 5 * sn(t), 0)), 'hub': P(loc=(0, 0, -0.06 * land), rot=(-12 - 8 * dn, 0, 0))})
    m.clip('move', 0.62, move, True)

    def attack(t):        # rears back, throws its mouth open at you, jumps, and shuts
        w = pulse(t, 0.0, 0.2, 0.3, 0.42); g = pulse(t, 0.14, 0.32, 0.62, 0.9); k = snap(t, 0.42, 0.54) * (1 - seg(t, 0.7, 0.95)); j = math.sin(math.pi * max(0.0, min(1.0, (t - 0.3) / 0.36))); f = pulse(t, 0.3, 0.5, 0.68, 1.0)
        return merge(fold(3 - 24 * g * (1 - k) + 58 * k, -14 * g * (1 - k) + 24 * k), {'root': P(loc=(0, 0.1 * w - 0.55 * f, 0.26 * j)), 'boot': P(rot=(-20 * w + 30 * j, 0, 0)), 'pole': P(loc=(0, 0, -0.08 * w), rot=(-16 * w + 40 * f, 0, 0)), 'hub': P(rot=(-10 - 62 * g, 0, 0)), 'maw': P(s=1 + 0.3 * g * (1 - k)), 'lidL': P(rot=(-10 * w + 26 * k, 0, 0)), 'lidR': P(rot=(-10 * w + 26 * k, 0, 0))})
    m.clip('attack', 0.62, attack, False)

    def hit(t):           # blown inside out
        k = snap(t, 0.0, 0.18) * (1 - seg(t, 0.42, 0.95)); return merge(fold(3 - 66 * k, -26 * k, 8 * k, t * 3), {'root': P(loc=(0, 0.12 * k, 0.05 * k)), 'pole': P(rot=(-18 * k, 8 * k, 0)), 'hub': P(rot=(-10 - 8 * k, 0, 14 * k)), 'lidL': P(rot=(84 * k, 0, 0)), 'lidR': P(rot=(84 * k, 0, 0))})
    m.clip('hit', 0.36, hit, False)

    def death(t):         # inside out, a turn on the heel, shut, and flat on the floor; the boot stays standing
        inv = pulse(t, 0.0, 0.12, 0.3, 0.46); sh = seg(t, 0.34, 0.5); fl = seg(t, 0.5, 0.74) ** 1.6; b = bump(t, 0.73, 0.79, 0.87); tw = seg(t, 0.05, 0.5)
        return merge(fold(3 - 70 * inv + 52 * sh - 14 * seg(t, 0.78, 1.0), -24 * inv + 12 * sh), {'pole': P(loc=(0, 0.16 * fl, -0.21 * fl), rot=(-6 * inv - 88 * fl + 6 * b, 0, 200 * tw * (1 - 0.0))), 'hub': P(rot=(-10 * (1 - fl), 0, 0)), 'boot': P(rot=(0, 0, 24 * tw)), 'lidL': P(rot=(100 * sh, 0, 0)), 'lidR': P(rot=(62 * sh + 38 * seg(t, 0.8, 0.95), 0, 0))})
    m.clip('death', 1.2, death, False)


# ------------------------------------------------------------------ mon_suitcase
# Been round the carousel four hundred times. It has packed itself, it has opinions, and the zip still works.

def outline(w, d, r, seg_=3, sub=2):
    """Rounded rectangle, counter-clockwise from the front right corner, with the long sides cut."""
    pts = []; cor = ((-1, -1, 180), (1, -1, 270), (1, 1, 0), (-1, 1, 90))
    for i, (sx, sy, a0) in enumerate(cor):
        c = (sx * (w / 2 - r), sy * (d / 2 - r)); arc = [(c[0] + r * math.cos(rad(a0 + 90 * k / seg_)), c[1] + r * math.sin(rad(a0 + 90 * k / seg_))) for k in range(seg_ + 1)]
        pts += arc; sx2, sy2, a1 = cor[(i + 1) % 4]; e = (sx2 * (w / 2 - r) + r * math.cos(rad(a1)), sy2 * (d / 2 - r) + r * math.sin(rad(a1)))
        pts += [(lerp(arc[-1][0], e[0], k / sub), lerp(arc[-1][1], e[1], k / sub)) for k in range(1, sub)]
    return pts


def shell(m, w, d, r, rings, bone, mat, thr=50):
    """Rounded box from rings (inset, z, colour); closed at both ends."""
    v, vc, f = [], [], []
    for (ins, z, c) in rings:
        q = outline(w - 2 * ins, d - 2 * ins, max(0.012, r - ins)); v += [(x, y, z) for x, y in q]; vc += [c] * len(q)
    n = len(q)
    for i in range(len(rings) - 1):
        f += [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for k in range(n)]
    for i in (0, len(rings) - 1):
        v.append((0, 0, rings[i][1])); vc.append(rings[i][2]); f += [(len(v) - 1, i * n + k, i * n + (k + 1) % n) for k in range(n)]
    return m.mesh(v, f, vc, bone, mat, thr, fix=True)


def shoe(m, c, bone, col, sole, kind, sx):
    c = V(c)
    m.lathe([(0, 0), (0.078, 0), (0.084, 0.012), (0.084, 0.03), (0.07, 0.036)], sole, bone, base=c + V((0, -0.03, 0)), n=12, mat='leather', scale=(1, 1.62, 1), thr=50)
    m.ell(c + V((0, -0.075, 0.05)), (0.076, 0.092, 0.05), light(col, 0.1), bone, mat='leather', fuse=None); m.ell(c + V((0, 0.03, 0.072)), (0.07, 0.078, 0.066), col, bone, mat='leather', fuse=None)
    if kind == 'sneaker':
        m.ell(c + V((0, -0.135, 0.04)), (0.064, 0.046, 0.036), IVORY, bone, mat='leather', fuse=None, sub=2)
    if kind != 'plain':
        for k in range(3):
            m.box(c + V((0, -0.045 - 0.026 * k + 0.02, 0.108 - 0.012 * k)), (0.075, 0.013, 0.012), IVORY if kind == 'sneaker' else INK_, bone, rot=(-24, 0, 14 * (-1) ** k), mat='leather')
    else:
        m.box(c + V((0, -0.05, 0.1)), (0.1, 0.05, 0.016), dark(col, 0.6), bone, rot=(-25, 0, 0), bevel=0.004, mat='leather'); m.box(c + V((0, -0.052, 0.111)), (0.034, 0.028, 0.012), BRASS_, bone, rot=(-25, 0, 0), bevel=0.003, mat='gloss')


@beast('mon_suitcase', tris=8900, size=0.95)
def mon_suitcase(m):
    LE = C('#b0622c'); LED = C('#74381a'); LEL = C('#cf8440'); LIN = C('#5a2450'); TAPE_ = C('#2c2438'); CRE = C('#f6e8c8'); TIE = C('#d8262e'); TIE2 = C('#ffd85a'); SH1, SH2 = C('#f1f4fa'), C('#4a86d8'); SOCK = C('#f0b429'); TEAL = C('#1f9a8c')
    m.ao = 0.46; W, D, Z0, Z1, Z2 = 1.1, 0.78, 0.2, 0.46, 0.71; hy = D / 2
    m.bone('body', (0, 0, 0.2)); m.bone('lid', (0, hy - 0.02, Z1 + 0.015), 'body'); m.bone('lids', (0, 0, Z2), 'lid'); m.bone('pile', (0, 0, 0.36), 'body')
    TG = [(-0.1, 0.12, 0.47), (-0.1, -0.12, 0.535), (-0.1, -0.36, 0.545), (-0.1, -0.52, 0.45), (-0.09, -0.62, 0.3), (-0.08, -0.72, 0.16), (-0.08, -0.86, 0.1)]
    for i, p in enumerate((TG[0], TG[2], TG[3], TG[4], TG[5])):
        m.bone('tg%d' % i, p, 'tg%d' % (i - 1) if i else 'body')
    m.bone('sl1', (0.44, -0.3, 0.5), 'body'); m.bone('sl2', (0.6, -0.42, 0.32), 'sl1'); m.bone('pull', (-0.5, -hy - 0.03, 0.43), 'body'); m.bone('luggage', (W / 2 + 0.06, 0.02, 0.34), 'body')
    # ---- two leather halves with a lining, piping round every edge
    shell(m, W, D, 0.13, [(0.06, Z0, LED), (0.018, Z0 + 0.012, LED), (0.0, Z0 + 0.05, dark(LE, 0.85)), (0.0, Z0 + 0.14, LE), (0.0, Z1 - 0.045, light(LE, 0.05)), (-0.012, Z1 - 0.03, LED), (-0.012, Z1 - 0.008, LED), (0.02, Z1, LED), (0.055, Z1 - 0.012, LIN), (0.06, Z1 - 0.15, dark(LIN, 0.6))], 'body', 'leather')
    shell(m, W, D, 0.13, [(0.06, Z1 + 0.17, dark(LIN, 0.6)), (0.055, Z1 + 0.042, LIN), (0.02, Z1 + 0.03, LED), (-0.012, Z1 + 0.038, LED), (-0.012, Z1 + 0.06, LED), (0.0, Z1 + 0.075, LE), (0.0, Z2 - 0.055, light(LE, 0.06)), (0.012, Z2 - 0.018, LEL), (0.05, Z2, light(LE, 0.12)), (0.2, Z2 + 0.012, LE)], 'lid', 'leather')
    for sx in (1, -1):
        for sy in (1, -1):         # corner caps and their rivets
            for z, bn, zz in ((Z0 + 0.055, 'body', -1), (Z2 - 0.06, 'lid', 1)):
                c = V((sx * (W / 2 - 0.105), sy * (hy - 0.105), z)); m.ell(c, (0.125, 0.125, 0.085), LED, bn, mat='leather', fuse=None, sub=2)
                m.ball(c + V((sx * 0.055, sy * 0.055, zz * 0.066)), 0.017, BRASS_, bn, mat='gloss', sub=1)
        # belts over the lid and down the front, brass buckles
        x = sx * 0.33
        m.box((x, 0, Z2 + 0.014), (0.088, D - 0.04, 0.022), LED, 'lid', bevel=0.007, mat='leather'); m.box((x, -hy - 0.004, (Z1 + Z2) / 2 + 0.012), (0.088, 0.024, 0.18), LED, 'lid', bevel=0.007, mat='leather'); m.box((x, hy + 0.004, (Z1 + Z2) / 2 + 0.012), (0.088, 0.024, 0.18), LED, 'lid', bevel=0.007, mat='leather')
        for sy in (1, -1):
            m.box((x, sy * (hy + 0.004), 0.32), (0.088, 0.024, 0.2), LED, 'body', bevel=0.007, mat='leather')
        for (a, b, wd, hh) in ((0, 0.056, 0.13, 0.018), (0, -0.056, 0.13, 0.018), (0.056, 0, 0.018, 0.1), (-0.056, 0, 0.018, 0.1)):
            m.box((x + a, -hy - 0.026, 0.31 + b), (wd, 0.022, hh), BRASS_, 'body', bevel=0.004, mat='gloss')
        m.box((x, -hy - 0.03, 0.315), (0.012, 0.018, 0.09), light(BRASS_, 0.2), 'body', mat='gloss')
    # ---- zip: dark tape for lips, brass teeth, fangs at the corners of the front
    ol = [V((x, y, 0)) for x, y in outline(W, D, 0.13, 5, 6)]; ol = [p for p in ol if p.y < hy - 0.02]
    i0 = min(range(len(ol)), key=lambda i: (ol[i].x > 0, -ol[i].y)); ol = ol[i0:] + ol[:i0]
    for z, bn in ((Z1 + 0.002, 'body'), (Z1 + 0.028, 'lid')):
        m.ctube([p * 0.985 + V((0, 0, z)) for p in ol[::2] + [ol[-1]]], 0.026, TAPE_, bn, n=5, sub=1, mat='cloth', caps=True)
    L = [0.0]
    for a, b in zip(ol, ol[1:]):
        L.append(L[-1] + (b - a).length)
    def along(s):
        i = next((k for k in range(len(L) - 1) if L[k + 1] >= s), len(L) - 2); t = (s - L[i]) / (L[i + 1] - L[i]); d = (ol[i + 1] - ol[i]).normalized(); return ol[i].lerp(ol[i + 1], t), d
    N = 31
    for i in range(N):
        for up, bn, z, off in ((1, 'body', Z1 + 0.012, 0.0), (-1, 'lid', Z1 + 0.018, 0.5)):
            if i == N - 1 and off:
                continue
            p, d = along(L[-1] * (0.02 + 0.96 * (i + off) / (N - 1))); o = V((d.y, -d.x, 0)); fr = p.y < -hy + 0.1; big = fr and abs(abs(p.x) - 0.44) < 0.035
            h = 0.17 if big else 0.1 if fr else 0.07; b = 0.021 if not big else 0.032; q = p * 0.985 + o * 0.012 + V((0, 0, z)); c = light(BRASS_, 0.12) if up > 0 else BRASS_
            if p.y < -hy + 0.2 or i % 2:
                F = Matrix((d, o, Vector((0, 0, 1)))).transposed(); m.box(q + V((0, 0, up * 0.012)), (b * 1.7, 0.044, 0.03), dark(c, 0.8), bn, rot=F, mat='gloss')
            m.cone(q + V((0, 0, up * 0.02)), q + V((0, 0, up * h)) + o * 0.012, b * 1.12, b * 0.2, light(c, 0.15), bn, n=5, mat='gloss', cap=False)
    m.box((-0.5, -hy + 0.0, Z1 + 0.0), (0.1, 0.075, 0.07), BRASS_, 'body', rot=(0, 0, -30), bevel=0.014, mat='gloss')
    m.torus((-0.515, -hy - 0.045, 0.415), 0.034, 0.011, BRASS_, 'pull', rot=(90, 0, -20), mat='gloss', n=10, m=5); m.fin([(-0.49, -hy - 0.055, 0.39), (-0.54, -hy - 0.045, 0.39), (-0.555, -hy - 0.05, 0.25), (-0.52, -hy - 0.06, 0.225), (-0.485, -hy - 0.065, 0.25)], 0.016, light(BRASS_, 0.1), 'pull', mat='gloss')
    # ---- packed clothes, badly folded
    g = 'pile'; m.fuse_tris[g] = 900
    for c, r, col in (((0.27, 0.0, 0.42), (0.24, 0.24, 0.12), SH2), ((-0.3, 0.06, 0.42), (0.22, 0.24, 0.12), TEAL), ((0.0, 0.16, 0.45), (0.26, 0.16, 0.11), C('#e8803a')), ((0.12, -0.2, 0.43), (0.2, 0.12, 0.09), C('#f2dfe6')), ((-0.36, -0.17, 0.43), (0.12, 0.13, 0.08), C('#7a4ab0')), ((0.4, 0.14, 0.46), (0.1, 0.16, 0.08), SOCK)):
        m.ell(c, r, col, 'pile', rot=(8, 6, 20), fuse=g, mat='cloth')
    for k in range(3):               # rolled socks and a polka lump on top
        m.ell((0.12 + 0.1 * k, 0.07 - 0.05 * k, 0.54 - 0.012 * k), (0.06, 0.05, 0.05), (TIE, CRE, C('#6ac04a'))[k], 'pile', fuse=None, mat='cloth', sub=1)
    m.ell((-0.1, 0.14, 0.5), (0.11, 0.08, 0.07), C('#1c0816'), 'body', fuse=None, mat='cloth'); m.ell((-0.1, 0.1, 0.52), (0.075, 0.05, 0.045), C('#ff3f7a'), 'body', fuse=None, mat='glow', sub=2)
    # ---- the tongue: a necktie
    at = curve(TG); wd = track([0, 0.3, 0.86, 0.93, 1.0], [0.05, 0.075, 0.135, 0.12, 0.004]); cols = []
    for k in range(9):
        cols += [(k * 0.112, TIE), (k * 0.112 + 0.07, TIE2 if k % 2 else CRE)]
    def tie(u, v):
        vv = max(0.0, min(1.0, v + (u - 0.5) * 0.07 * (1 if v < 0.9 else 0))); p = at(vv); t = (at(min(1, vv + 0.02)) - at(max(0, vv - 0.02))).normalized(); n = V((1, 0, 0)).cross(t).normalized()
        return p + V(((u - 0.5) * 2 * wd(v), 0, 0)) - n * (0.028 * (1 - (2 * u - 1) ** 2) * (1 if v < 0.97 else 0))
    J = [0, 0.34, 0.5, 0.67, 0.84]
    def tw(u, v):
        for i in range(4, -1, -1):
            if v >= J[i] - 0.05 or i == 0:
                k = smooth01((v - J[i] + 0.05) / 0.1) if i else 1.0; return {'tg%d' % i: k, 'tg%d' % (i - 1): 1 - k} if i and k < 1 else {'tg%d' % i: 1.0}
    surf(m, tie, 4, fill(bands(cols), 0.08), 'tg0', w=tw, back=dark(TIE, 0.6), thick=0.022, shade=lambda u, v, c: mix(dark(c, 0.72), light(c, 0.05), math.sin(math.pi * u)), out=lambda p: p + V((0, 0.2, -0.3)))
    # ---- a shirt sleeve trying to leave
    sa = curve([(0.3, -0.12, 0.47), (0.46, -0.32, 0.54), (0.6, -0.42, 0.42), (0.64, -0.46, 0.25), (0.6, -0.55, 0.1)]); sr = track([0, 0.4, 0.8, 0.86, 1], [0.05, 0.075, 0.068, 0.05, 0.058])
    rows = []
    for k in range(9):
        rows += [(k * 0.093, SH1), (k * 0.093 + 0.05, SH2)]
    surf(m, tubef(sa, lambda v: sr(v) * (1 + 0.07 * math.sin(v * 40))), 9, fill(bands(rows + [(0.85, CRE)]), 0.12), 'sl1', closed=True, w=lambda u, v: {'body': 1.0} if v < 0.2 else {'sl1': 1 - smooth01((v - 0.42) / 0.15), 'sl2': smooth01((v - 0.42) / 0.15)}, out=lambda p: min((sa(i / 12) for i in range(13)), key=lambda q: (q - p).length)); button(m, sa(0.92) + V((0.052, -0.02, 0)), (1, -0.3, 0), 0.02, IVORY, 'sl2', k=8)
    # ---- eyes: a pair of frog's eyes on the front edge of the lid, latches for brows
    for sx, r_ in ((1, 0.135), (-1, 0.108)):
        c = V((sx * 0.155 - 0.0, -hy + 0.075, Z2 + 0.055 + (0.01 if sx > 0 else -0.01))); m.ell(c + V((0, 0.03, -0.035)), (r_ * 1.18, r_ * 1.12, r_ * 0.95), LED, 'lid', mat='leather', fuse=None, sub=2)
        m.orb(c, r_, (sx * 0.08, -1, 0.06), 'lid', iris='#ffcf2a', white=C('#fff3d2'), pupil=0.42, iris_r=0.82, glow=True, slit=0.45, lid=LE, lid_open=30 if sx > 0 else 42, lid_tilt=20, lidbone='lids', n=14, lid_mat='leather', low=-50)
    m.box((0, -hy - 0.008, Z2 - 0.09), (0.15, 0.03, 0.11), BRASS_, 'lid', bevel=0.012, mat='gloss'); m.lathe([(0.022, 0), (0, 0.001)], INK_, 'lid', base=(0, -hy - 0.0245, Z2 - 0.075), axis=(0, -1, 0), n=10, mat='gloss'); m.box((0, -hy - 0.024, Z2 - 0.107), (0.014, 0.006, 0.05), INK_, 'lid', mat='gloss')
    # ---- the lid as a career: stickers, and LOST in tape
    top = lambda x, y: V((x, y, Z2 + 0.0155 - 0.003))
    up = (0, 1, 0); n = (0, 0, 1)
    disc(m, top(0.13, 0.16), n, 0.105, IVORY, 'lid', 'paper', 16, up=up); disc(m, top(0.13, 0.16), n, 0.093, C('#2fa8d8'), 'lid', 'paper', 16, up=up, lift=0.007); disc(m, top(0.155, 0.185), n, 0.034, TIE2, 'lid', 'paper', 9, up=up, lift=0.01); poly(m, top(0.13, 0.11), n, up, [(-0.076, 0), (0.0, -0.043), (0.076, 0), (0.0, 0.03)], C('#3aa04a'), 'lid', 'paper', 0.012)
    poly(m, top(-0.13, 0.2), n, (0.25, 1, 0), [(-0.12, -0.06), (0.12, -0.06), (0.12, 0.06), (-0.12, 0.06)], TIE, 'lid', 'paper'); poly(m, top(-0.13, 0.2), n, (0.25, 1, 0), [(-0.12, -0.018), (0.12, -0.018), (0.12, 0.018), (-0.12, 0.018)], IVORY, 'lid', 'paper', 0.008)
    for sx in (1, -1):               # a heart on the end
        poly(m, (0.0, hy + 0.002, Z2 - 0.09), (0, 1, 0), (0, 0, 1), [(0, -0.07), (sx * 0.07, 0.01), (sx * 0.055, 0.045), (sx * 0.025, 0.05), (0, 0.025)], C('#ff6aa0'), 'lid', 'paper')
    poly(m, top(0, -0.04), n, up, [(-0.265, -0.085), (0.26, -0.09), (0.268, 0.088), (-0.26, 0.082)], TIE2, 'lid', 'paper', 0.005)
    ST = {'L': [(0, 0, 0, 2), (0, 0, 1, 0)], 'O': [(0, 0, 0, 2), (1, 0, 1, 2), (0, 0, 1, 0), (0, 2, 1, 2)], 'S': [(0, 0, 1, 0), (1, 0, 1, 1), (0, 1, 1, 1), (0, 1, 0, 2), (0, 2, 1, 2)], 'T': [(0.5, 0, 0.5, 2), (0, 2, 1, 2)]}
    for i, ch in enumerate('LOST'):
        for (x0, y0, x1, y1) in ST[ch]:
            X0, X1 = -0.215 + i * 0.118 + min(x0, x1) * 0.066, -0.215 + i * 0.118 + max(x0, x1) * 0.066; Y0, Y1 = -0.1 + min(y0, y1) * 0.056, -0.1 + max(y0, y1) * 0.056; e = 0.0125
            m.mesh([top(x, y) + V((0, 0, 0.009)) for x, y in ((X0 - e, Y0 - e), (X1 + e, Y0 - e), (X1 + e, Y1 + e), (X0 - e, Y1 + e))], [(0, 1, 2, 3)], INK_, 'lid', 'paper')
    # ---- handle on the end, with its airline tag
    m.ctube([(W / 2, -0.13, 0.34), (W / 2 + 0.07, -0.1, 0.35), (W / 2 + 0.085, 0.0, 0.35), (W / 2 + 0.07, 0.1, 0.35), (W / 2, 0.13, 0.34)], [0.022, 0.028, 0.032, 0.028, 0.022], [LED, LE, LE, LE, LED], 'body', n=7, sub=2, mat='leather')
    for sy in (1, -1):
        m.box((W / 2 + 0.008, sy * 0.13, 0.34), (0.03, 0.06, 0.07), BRASS_, 'body', bevel=0.007, mat='gloss')
    claimtag(m, (W / 2 + 0.1, 0.03, 0.34), 'luggage', 1.15, n=(1, 0, 0.2), string=0.05)
    # ---- four odd shoes
    KIT = (('legFL', 1, -0.24, C('#d8382c'), IVORY, 'sneaker'), ('legFR', -1, -0.24, C('#3a2a24'), C('#1c1418'), 'oxford'), ('legBL', 1, 0.24, C('#2f9a8a'), C('#5a3018'), 'plain'), ('legBR', -1, 0.24, C('#7a4ab0'), IVORY, 'sneaker'))
    for nm, sx, y, col, sole, kind in KIT:
        x = sx * 0.37; m.leg(nm, (x, y, 0.24), (x + sx * 0.04, y - 0.03, 0.165), (x + sx * 0.03, y - 0.01, 0.09)); c = (C('#4a5a86'), C('#8a8478'), C('#c9b088'), C('#54443c'))[KIT.index((nm, sx, y, col, sole, kind))]
        m.ctube([(x, y, 0.26), (x + sx * 0.04, y - 0.03, 0.165), (x + sx * 0.03, y - 0.01, 0.1)], [0.085, 0.082, 0.09], [dark(c, 0.8), c, light(c, 0.12)], bones=[nm, nm + '2', nm + '3'], n=9, sub=2, mat='cloth', ridge=lambda u: 1 + 0.06 * math.sin(u * 26)); shoe(m, (x + sx * 0.03, y - 0.02, 0.0), nm + '3', col, sole, kind, sx)
    # ---------------------------------------------------------------- motion
    for i, (a, f) in enumerate(((TG[3], 3.4), (TG[4], 3.0), (TG[5], 2.7), (TG[6], 2.4)), 1):
        m.spring('tg%d' % i, a, f=f, damp=0.24, limit=34)
    m.spring('sl1', (0.62, -0.44, 0.35), f=2.4, damp=0.25, limit=40); m.spring('sl2', (0.6, -0.55, 0.1), f=2.0, damp=0.2, limit=55); m.spring('pull', (-0.52, -hy - 0.06, 0.24), f=3.0, damp=0.12, limit=70); m.spring('luggage', (W / 2 + 0.1, 0.03, 0.12), f=2.4, damp=0.15, limit=60)
    lid = lambda a: {'lid': P(rot=(-a, 0, 0))}
    gulp = lambda k: {'tg0': P(loc=(0, 0.42 * k, -0.03 * k), s=(1, 1 - 0.25 * k, 1)), 'tg1': P(rot=(12 * k, 0, 0)), 'tg2': P(rot=(-20 * k, 0, 0)), 'pile': P(s=(1, 1, 1 - 0.35 * k))}

    def idle(t):            # chews, burps, looks innocent
        ch = pulse(t, 0.1, 0.16, 0.5, 0.56) * (0.5 + 0.5 * math.cos(t * math.tau * 8)); br = sn(t * 2); bu = bump(t, 0.68, 0.73, 0.82)
        return merge(lid(26 - 13 * ch + 3 * br + 16 * bu), {'body': P(loc=(0, 0, 0.008 * br - 0.012 * ch), rot=(0, 1.5 * sn(t), 3 * sn(t, 0.1))), 'pile': P(loc=(0.012 * sn(t * 4) * ch, 0, 0), s=(1, 1, 1 + 0.06 * br + 0.12 * bu)), 'tg1': P(rot=(-6 * bu, 0, 9 * sn(t))), 'tg3': P(rot=(0, 0, 10 * sn(t, 0.2))), 'sl1': P(rot=(0, 0, 8 * sn(t * 2)))}, lids(t, 0.06, 0.6, 0.64, deg=92))
    m.clip('idle', 2.6, idle, True)

    def move(t):            # trots, flapping its lid
        F, B_ = [('legFL', 0.0), ('legBR', 0.08)], [('legFR', 0.5), ('legBL', 0.58)]; a = 0.5 + 0.5 * sn(t * 2, 0.2)
        return merge(gait(t, F + B_, 0.46, 0.4, 0.1, arm=(0.1, 0.07)), lid(12 + 26 * a), {'body': P(loc=(0, 0, 0.04 + 0.035 * sn(t * 2, 0.0)), rot=(5 + 4 * sn(t * 2, 0.3), 5 * sn(t), 5 * sn(t, 0.25))), 'tg1': P(rot=(-22 - 12 * a, 0, 10 * sn(t))), 'tg2': P(rot=(-18, 0, 12 * sn(t, 0.1))), 'tg3': P(rot=(-10, 0, 14 * sn(t, 0.2)))})
    m.clip('move', 0.52, move, True)

    def attack(t):
        w = pulse(t, 0.0, 0.2, 0.28, 0.36); k = snap(t, 0.28, 0.4) * (1 - seg(t, 0.6, 1.0)); b2 = bump(t, 0.5, 0.56, 0.64)
        return merge(lid(26 + 62 * w - 25 * k + 20 * b2), {'body': P(loc=(0, 0.14 * w - 0.4 * k, 0.1 * w + 0.03 * k), rot=(-26 * w + 14 * k, 0, 0)), 'tg0': P(loc=(0, 0.05 * w - 0.02 * k, 0)), 'tg1': P(rot=(-46 * w - 10 * k, 0, 16 * w)), 'tg2': P(rot=(-44 * w + 14 * k, 0, 0)), 'tg3': P(rot=(-30 * w, 0, 0)), 'lids': P(rot=(-14 * w + 34 * k, 0, 0)), 'pile': P(s=(1, 1, 1 + 0.25 * w))},
                     {'#legFL': P(loc=(0, -0.3 * k, 0.2 * w), rot=(-20 * w, 0, 0)), '#legFR': P(loc=(0, -0.26 * k, 0.15 * w), rot=(-20 * w, 0, 0)), '#legBL': P(loc=(0, -0.12 * k, 0)), '#legBR': P(loc=(0, -0.12 * k, 0))})
    m.clip('attack', 0.62, attack, False)

    def hit(t):
        k = snap(t, 0.0, 0.16) * (1 - seg(t, 0.34, 1.0)); r = math.sin(t * 30) * (1 - t) * 0.5
        return merge(lid(26 - 24 * k + 8 * abs(r)), gulp(0.55 * k), {'body': P(loc=(0.03 * k, 0.1 * k, -0.03 * k), rot=(-10 * k, 8 * k + 3 * r, 8 * k)), 'lids': P(rot=(92 * k, 0, 0))})
    m.clip('hit', 0.36, hit, False)

    def death(t):           # bursts open like luggage always does, clothes up, lid flat back, eyes shut
        c = bump(t, 0.0, 0.12, 0.24); op = snap(t, 0.2, 0.36); dr = seg(t, 0.32, 0.5); b = bump(t, 0.5, 0.57, 0.68); up_ = bump(t, 0.2, 0.36, 0.62)
        p = merge(lid(26 - 24 * c + 128 * op - 10 * b), {'body': P(loc=(0, 0, 0.05 * up_ - 0.185 * dr + 0.02 * b), rot=(-3 * up_, 4 * c, 6 * dr)), 'pile': P(loc=(0, -0.03 * dr, 0.2 * up_ + 0.02 * dr), rot=(0, 0, 14 * dr), s=(1 + 0.1 * dr, 1 + 0.12 * dr, 1 + 0.45 * up_)), 'lids': P(rot=(98 * seg(t, 0.4, 0.6), 0, 0)), 'tg1': P(rot=(-60 * up_, 0, 20 * dr)), 'tg2': P(rot=(-50 * up_, 0, 0)), 'tg3': P(rot=(10 * dr, 0, 25 * dr)), 'sl1': P(rot=(-70 * up_, 0, 20 * dr))})
        for nm, sx, y, *_ in KIT:
            q = seg(t, 0.32, 0.52); p['#' + nm] = P(loc=(sx * 0.2 * q, (-0.1 if y < 0 else 0.1) * q, 0.02 * up_), rot=(0, 0, sx * 38 * q))
        return p
    m.clip('death', 1.15, death, False)


# ------------------------------------------------------------------ mon_dust_bunnies
# Everything that ever came out of a dryer filter, breeding under a shelf.

@beast('mon_dust_bunnies', tris=8900, size=0.75)
def mon_dust_bunnies(m):
    TONES = [C('#5f4f7c'), C('#44598c'), C('#8a5448'), C('#50704e'), C('#86456f')]; BT = [('#e23a2e', '#ffd23a'), ('#ffb81f', '#2f7ad8'), ('#3aa85a', '#ff6a9a'), ('#2f7ad8', '#f4efe0'), ('#f4efe0', '#e8702a')]
    m.ao = 0.55; m.noise = 0.16; m.coat_tris = 1350; m.wsmooth = 5
    LAY = [(0.0, -0.12, 1.0, 0), (0.5, 0.0, 0.62, 16), (-0.5, -0.04, 0.68, -14), (0.27, 0.46, 0.7, 10), (-0.26, 0.44, 0.56, -8)]; EY = []
    for i, (x, y, s, yaw) in enumerate(LAY):
        Q = Matrix.Rotation(rad(yaw), 3, 'Z'); O = V((x, y, 0)); at = lambda a, b, c: O + Q @ (V((a, b, c)) * s); D_ = lambda a, b, c: Q @ V((a, b, c)); t = TONES[i]; g = 'b%d' % i
        b, h, eL, eR, ft = ['%s%d' % (n, i) for n in ('b', 'h', 'eL', 'eR', 'ft')]
        m.bone(b, at(0, 0, 0.14)); m.bone(h, at(0, -0.12, 0.3), b); m.bone(eL, at(0.085, -0.08, 0.5), h); m.bone(eR, at(-0.085, -0.08, 0.5), h); tip = 't' if i < 2 else ''          # only the big ones have ears that flop on their own
        if tip:
            m.bone(eL + tip, at(0.13, -0.02, 0.72), eL); m.bone(eR + tip, at(-0.16, -0.03, 0.7), eR)
        m.bone(ft, at(0, 0, 0.03))
        m.fuse_tris[g] = int(640 * s) if i else 800; m.voxels[g] = 0.02 * s
        m.ell(at(0, 0.06, 0.2), (0.225 * s, 0.25 * s, 0.195 * s), t, b, rot=(0, 0, yaw), fuse=g, mat='fur'); m.ell(at(0, -0.12, 0.35), (0.2 * s, 0.185 * s, 0.18 * s), light(t, 0.12), h, rot=(0, 0, yaw), fuse=g, mat='fur')
        for sx in (1, -1):
            m.ell(at(sx * 0.1, -0.24, 0.27), (0.09 * s, 0.08 * s, 0.07 * s), light(t, 0.3), h, fuse=g, mat='fur'); m.ell(at(sx * 0.13, -0.12, 0.05), (0.075 * s, 0.135 * s, 0.052 * s), dark(t, 0.9), ft, fuse=g, mat='fur', rot=(0, 0, yaw + sx * 8)); m.ell(at(sx * 0.2, 0.12, 0.1), (0.09 * s, 0.15 * s, 0.1 * s), t, b, fuse=g, mat='fur')
        m.ball(at(0, 0.32, 0.24), 0.105 * s, light(t, 0.4), b, mat='fur', fuse=g)
        m.paint(at(0, 0, 0), (0.6 * s, 0.7 * s, 0.13 * s), dark(t, 0.45), 0.8); m.paint(at(0, 0.02, 0.45), (0.4 * s, 0.5 * s, 0.14 * s), light(t, 0.35), 0.6)
        # ears: long, ragged, one of them bent
        for sx, e, bend in ((1, eL, 0.02), (-1, eR, 0.13 if i % 2 == 0 else 0.03)):
            P_ = [at(sx * 0.08, -0.08, 0.46), at(sx * 0.105, -0.05, 0.6), at(sx * (0.13 + bend * 0.4), -0.02, 0.73), at(sx * (0.15 + bend * 1.2), -0.02 - bend * 0.6, 0.86 - bend * 0.7), at(sx * (0.16 + bend * 1.9), -0.05 - bend, 0.96 - bend * 1.6)]
            m.ctube(P_, [0.05 * s, 0.075 * s, 0.082 * s, 0.062 * s, 0.018 * s], [t, light(t, 0.1), light(t, 0.16), light(t, 0.2), light(t, 0.4)], bones=[e, e, e + tip, e + tip, e + tip], n=7, sub=1, squash=(1.0, 0.5), mat='fur')
            q = [p + D_(0, -1, 0) * 0.036 * s for p in P_]; m.ctube(q[1:4], [0.02 * s, 0.044 * s, 0.022 * s], C('#e87a9a'), bones=[e, e + tip, e + tip], n=5, sub=1, squash=(1.0, 0.35), mat='fur')
            for k in range(3 if i else 7):           # frayed edges
                j = 1 + (k % 4); a = P_[j]; sd = (1 if k % 2 else -1); m.shard(a, D_(sd * 0.7, 0.1, 0.6) , D_(0, -1, 0), 0.085 * s, 0.02 * s, prof='tuft', col=light(t, 0.2), bone=e + tip if j > 1 else e, mat='fur', closed=True)
        # button eyes, sewn on with something that glows
        for sx, r_, c in ((1, 0.094, BT[i][0]), (-1, 0.074, BT[i][1])):
            n = D_(sx * 0.42, -1, 0.3); button(m, at(sx * 0.097, -0.268, 0.415), n, r_ * s * 1.08, C(c), h, thread=C('#ffe27a') if C(c)[0] < 0.6 or C(c)[1] < 0.3 else C('#ff5ab8'), k=12 if i == 0 else 9, tmat='lamp')
        m.ball(at(0, -0.31, 0.31), 0.026 * s, C('#ff7a9a'), h, mat='fur', sub=1)
        for sx in (1, -1):           # buck teeth: two chips of somebody's crockery
            m.box(at(sx * 0.023, -0.3, 0.232), (0.04 * s, 0.022 * s, 0.08 * s), IVORY, h, rot=(8, 0, yaw + sx * 3), bevel=0.006 * s, mat='gloss')
            for k in (0, 1):
                a = at(sx * 0.07, -0.29, 0.3 - 0.02 * k); m.ctube([a, a + D_(sx * 0.14, -0.03, 0.03 - 0.05 * k) * s], 0.0055 * s, IVORY, h, n=3, sub=1, mat='fur')
        m.coat(lambda p, n, g=g, O=O, Q=Q, s=s: 0 if (Q.transposed() @ n).y < -0.55 and p.z > 0.2 * s and p.z < 0.47 * s or p.z < 0.045 * s else 1.0, lambda p, n, O=O: V((0.5 * (n.y) + 0.2, -0.5 * n.x + 0.45, -0.3 + 0.5 * noise.noise(p * 9))), L=0.1 * s, W=0.034 * s, gap=0.078 * s, group=g, prof='tuft', lift=0.42, curl=0.05, tone=(0.8, 1.05, 1.3), jit=0.18, bend=0.6, soft=0.82)
    # ---- what they have been eating
    at = lambda i, a, b, c: V((LAY[i][0], LAY[i][1], 0)) + Matrix.Rotation(rad(LAY[i][3]), 3, 'Z') @ (V((a, b, c)) * LAY[i][2])
    m.lathe([(0, -0.008), (0.062, -0.008), (0.062, 0.008), (0.05, 0.01), (0.048, 0.005), (0, 0.005)], BRASS_, 'b0', base=at(0, 0.215, 0.05, 0.27), axis=(1, -0.1, 0.45), n=12, mat='gloss', thr=40)
    m.ctube([at(0, -0.1, 0.1, 0.38), at(0, -0.2, 0.16, 0.5), at(0, -0.17, 0.05, 0.56), at(0, -0.26, 0.12, 0.62)], 0.009, C('#ff8a2a'), 'b0', n=4, sub=3, mat='fur'); m.ctube([at(0, 0.08, 0.16, 0.38), at(0, 0.02, 0.26, 0.5), at(0, 0.12, 0.3, 0.46), at(0, 0.1, 0.36, 0.56)], 0.009, C('#3ac0a0'), 'b0', n=4, sub=3, mat='fur')
    m.ctube([at(2, -0.24, 0.0, 0.2), at(2, -0.33, 0.0, 0.32), at(2, -0.27, 0.05, 0.36), at(2, -0.2, 0.03, 0.24), at(2, -0.29, -0.03, 0.18)], 0.01, STEEL_, 'b2', n=4, sub=3, mat='gloss')
    c = at(3, 0.12, 0.14, 0.42); m.box(c, (0.15, 0.022, 0.03), C('#e8302a'), 'b3', rot=(20, -30, 30), bevel=0.006, mat='gloss'); m.box(c + V((0, 0.01, 0.035)), (0.15, 0.02, 0.014), C('#c0c6d0'), 'b3', rot=(20, -30, 30), mat='gloss')
    claimtag(m, at(1, 0.05, 0.12, 0.42), 'b1', 0.7, d=(0.7, 0.5, -0.1), n=(0, 0, 1), string=0.04)
    # ---------------------------------------------------------------- motion
    for i, (x, y, s, yaw) in enumerate(LAY[:2]):
        for e, sx in (('eL%dt' % i, 1), ('eR%dt' % i, -1)):
            hd = m.bones[e][0]; m.spring(e, hd + V((sx * 0.05, -0.03, 0.22)) * s, f=3.4, damp=0.2, limit=48)
    m.airborne = {'attack', 'hit'}; SQ = lambda k: P(s=(1 + 0.6 * k, 1 + 0.6 * k, 1 - k)); PH = (0.0, 0.33, 0.7, 0.5, 0.15)

    def bunny(i, z=0.0, y=0.0, x=0.0, sq=0.0, pitch=0.0, head=0.0, ears=0.0, yaw=0.0, turn=0.0, roll=0.0, feet=None):
        s = LAY[i][2]; q = SQ(sq); f = z if feet is None else feet
        return {'b%d' % i: [x, y, z] + [pitch, roll, yaw] + q[6:9], 'h%d' % i: P(rot=(head, 0, turn)), 'eL%d' % i: P(rot=(ears, 0, 0)), 'eR%d' % i: P(rot=(ears, 0, 0)), 'ft%d' % i: P(loc=(x, y, f), rot=(pitch * 0.6, 0, yaw))}

    def idle(t):            # breathing, twitching, and one of them always checking the exits
        p = {}
        for i in range(5):
            h = bump(t, *[(PH[i] + d) for d in (0.0, 0.05, 0.1)]) ; tw = bump(t, PH[i] + 0.12, PH[i] + 0.15, PH[i] + 0.18)
            p.update(bunny(i, z=0.09 * h, sq=0.05 * sn(t * 3, PH[i]) - 0.06 * h, head=4 * sn(t * 3, PH[i] + 0.1), ears=-14 * tw + 4 * sn(t * 2, PH[i]), turn=22 * sn(t, PH[i]) * (1 if i % 2 else 0.6)))
        return p
    m.clip('idle', 2.4, idle, True)

    def move(t):
        p = {}
        for i in range(5):
            u = (t + PH[i]) % 1.0; a = math.sin(math.pi * min(1.0, u / 0.72)); l = bump(u, 0.7, 0.84, 1.0); s = LAY[i][2]
            p.update(bunny(i, z=(0.2 + 0.1 * s) * a, y=0.05 * math.cos(math.tau * u), sq=0.24 * l - 0.12 * a, pitch=-16 * math.cos(math.pi * min(1, u / 0.72)) * (1 if u < 0.72 else 0), head=8 * a, ears=-34 * a + 12 * l))
        return p
    m.clip('move', 0.46, move, True)

    def attack(t):          # all of them at once, more or less
        p = {}
        for i in range(5):
            o = (0.0, 0.06, 0.03, 0.11, 0.09)[i]; w = pulse(t, 0.0, 0.14 + o, 0.2 + o, 0.28 + o); j = max(0.0, min(1.0, (t - 0.22 - o) / 0.3)); a = math.sin(math.pi * j); f = seg(t, 0.22 + o, 0.5 + o) * (1 - seg(t, 0.68 + o, 1.0)); l = bump(t, 0.5 + o, 0.57 + o, 0.68 + o); x, y, s, _ = LAY[i]
            p.update(bunny(i, z=0.42 * a, y=0.07 * w - (0.45 + 0.3 * (y + 0.1)) * f, x=-0.32 * x * f, sq=0.3 * w - 0.16 * a + 0.24 * l, pitch=-22 * w + 34 * a, head=-26 * w - 18 * a + 24 * l, ears=26 * w - 60 * a, yaw=8 * a * (1 if i % 2 else -1)))
        return p
    m.clip('attack', 0.62, attack, False)

    def hit(t):
        p = {}
        for i in range(5):
            x, y, s, _ = LAY[i]; k = snap(t, 0.0, 0.2) * (1 - seg(t, 0.4, 1.0)); p.update(bunny(i, z=(0.16 + 0.05 * i % 0.1) * k, x=0.24 * x * k, y=0.1 * k + 0.12 * y * k, sq=-0.14 * k + 0.12 * bump(t, 0.5, 0.7, 0.95), pitch=-24 * k, ears=-50 * k, roll=(16 if x > 0 else -16) * k))
        return p
    m.clip('hit', 0.36, hit, False)

    def death(t):           # poof: lint mats on the floor, with ears
        p = {}
        for i in range(5):
            o = (0.0, 0.16, 0.08, 0.26, 0.2)[i]; j = bump(t, o, o + 0.1, o + 0.24); d = seg(t, o + 0.12, o + 0.3); b = bump(t, o + 0.28, o + 0.36, o + 0.46); x, y, s, _ = LAY[i]
            q = bunny(i, z=0.2 * j - 0.04 * s * d, x=0.18 * x * d, y=0.18 * y * d, sq=-0.2 * j + 0.72 * d - 0.12 * b, feet=0.2 * j); q['h%d' % i] = P(loc=(0, -0.08 * s * d, -0.12 * s * d), rot=(-20 * j + 14 * d, (18 if i % 2 else -18) * d, 0), s=(1, 1, 1 + 1.4 * d)); q['eL%d' % i] = P(rot=(-60 * j + 76 * d, 0, 28 * d)); q['eR%d' % i] = P(rot=(-60 * j + 66 * d, 0, -34 * d)); q['ft%d' % i] = P(loc=(0.18 * x * d, 0.18 * y * d - 0.08 * s * d, 0.2 * j), s=(1 + 0.3 * d, 1 + 0.2 * d, 1 - 0.4 * d)); p.update(q)
        return p
    m.clip('death', 1.2, death, False)


# ------------------------------------------------------------------ mon_forgotten_coat
# Still on the hanger. Whoever was in it checked it, lost the ticket, and then lost the rest.

@beast('mon_forgotten_coat', tris=8900, size=1.95)
def mon_forgotten_coat(m):
    CO = C('#c98a34'); COD = C('#8a5420'); COL = C('#e2ab58'); LIN = C('#6a2a6e'); LIN2 = C('#3a1448'); RED_ = C('#d2342e'); CRE = C('#f8ecd0'); VOID = C('#0e0814'); LEA = C('#7a4526'); WOOD_ = C('#c08448'); GLOW_ = '#ffc832'
    m.ao = 0.48; m.voxel = 0.013; NZ = 1.47
    m.bone('body', (0, 0, 0.82)); m.bone('chest', (0, 0, 1.08), 'body'); m.bone('head', (0, 0.0, 1.42), 'chest'); m.bone('eyes', (0, -0.05, 1.56), 'head'); m.bone('lids', (0, -0.05, 1.56), 'eyes'); m.bone('hook', (0, 0.03, 1.5), 'head')
    for sx, n in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + n, (sx * 0.3, 0, 1.36), 'chest'); m.bone('fore' + n, (sx * 0.45, -0.02, 1.08), 'arm' + n); m.bone('hand' + n, (sx * 0.47, -0.25, 0.9), 'fore' + n); m.bone('leg' + n, (sx * 0.15, 0, 0.72), 'body'); m.bone('hem' + n, (sx * 0.2, 0, 0.38), 'leg' + n); m.bone('flap' + n, (sx * 0.27, -0.08, 1.0), 'chest')
    ZT = track([0, 0.14, 0.32, 0.52, 0.62, 0.78, 0.92, 1.0], [0.05, 0.2, 0.44, 0.72, 0.84, 1.08, 1.36, NZ]); RX = track([0, 0.2, 0.4, 0.62, 0.78, 0.92, 1.0], [0.47, 0.41, 0.33, 0.235, 0.31, 0.32, 0.15]); RY = track([0, 0.2, 0.4, 0.62, 0.78, 0.92, 1.0], [0.36, 0.31, 0.25, 0.18, 0.205, 0.165, 0.13])

    def coat(u, v, off=0.0):
        a = rad(-90 + 9 + u * 344); z = ZT(v); sk = smooth01((0.6 - v) / 0.5); fo = 1 + sk * 0.1 * math.sin(a * 9 + 1.3 * math.sin(a * 2)) + 0.018 * math.sin(a * 5 + v * 30) * (v > 0.55); ed = max(0.0, 1 - min(u, 1 - u) / 0.09)
        x, y = math.cos(a) * (RX(v) + off) * fo, math.sin(a) * (RY(v) + off) * fo
        z += 0.2 * sk * (abs(math.sin(a)) ** 3) * (1 - v) ** 2; x += 0.035 * ed * (1 if u < 0.5 else -0.4) * (0.4 + sk) * -1 + (0.05 * ed * sk * (1 if u < 0.5 else -1)); y -= 0.02 * ed * (u < 0.5)
        return V((x, y, z))

    def cw(u, v):
        p = coat(u, v); L = smooth01(0.5 + p.x / 0.2); out = {}; dn = smooth01((0.84 - p.z) / 0.3); hm = smooth01((0.5 - p.z) / 0.25); up_ = smooth01((p.z - 0.86) / 0.2); fl = max(0.0, 1 - min(u, 1 - u) / 0.17) * smooth01((p.z - 0.3) / 0.25) * (1 - smooth01((p.z - 1.24) / 0.14))
        for n, k in (('L', L), ('R', 1 - L)):
            out['leg' + n] = dn * (1 - hm) * k * (1 - fl); out['hem' + n] = dn * hm * k * (1 - fl)
        out['flapL' if u < 0.5 else 'flapR'] = fl; out['chest'] = up_ * (1 - fl); out['body'] = (1 - dn) * (1 - up_) * (1 - fl)
        return {b: x for b, x in out.items() if x > 0.01}
    rows = [(0.0, dark(COD, 0.6)), (0.035, dark(COD, 0.75)), (0.04, dark(CO, 0.72)), (0.14, dark(CO, 0.86)), (0.24, CO), (0.34, CO), (0.44, CO), (0.54, dark(CO, 0.88)), (0.62, dark(CO, 0.7)), (0.7, CO), (0.8, light(CO, 0.06)), (0.88, COL), (0.94, COL), (1.0, CO)]
    lining = lambda u, v: mix(LIN2, LIN, smooth01(v * 1.4)) if int(u * 34) % 2 else mix(LIN2, C('#8a3a86'), smooth01(v * 1.4))
    surf(m, coat, 33, rows, 'body', w=cw, back=lining, thick=0.022, thr=80, out=lambda p: V((0, 0, p.z)), shade=lambda u, v, c: mix(c, dark(c, 0.6), (0.22 if round(u * 33) % 6 == 0 else 0.0) + 0.5 * smooth01((0.55 - v) / 0.3) * (0.5 - 0.5 * math.sin(rad(-81 + u * 344) * 9 + 1.3 * math.sin(rad(-81 + u * 344) * 2)))))
    # ---- shoulders, sleeves with turned-back cuffs, elbow patches
    for sx, n in ((1, 'L'), (-1, 'R')):
        A = [V(p) for p in ((sx * 0.2, 0.0, 1.41), (sx * 0.33, 0.005, 1.36), (sx * 0.41, 0.03, 1.22), (sx * 0.455, 0.02, 1.07), (sx * 0.47, -0.1, 0.98), (sx * 0.47, -0.21, 0.92))]; at = curve(A); r_ = track([0, 0.2, 0.45, 0.62, 0.86, 1.0], [0.1, 0.135, 0.118, 0.105, 0.11, 0.118]); ar, fo = 'arm' + n, 'fore' + n
        c0 = lambda p: min((at(i / 14) for i in range(15)), key=lambda q: (q - p).length)
        surf(m, tubef(at, lambda v, r_=r_: r_(v) * (1 + 0.05 * math.sin(v * 34) * (0.35 < v < 0.8)), (0, 1, 0)), 11, [(0, CO), (0.1, COL), (0.22, COL), (0.34, CO), (0.46, dark(CO, 0.9)), (0.54, CO), (0.62, dark(CO, 0.84)), (0.7, CO), (0.8, CO), (0.9, dark(CO, 0.8)), (1.0, dark(CO, 0.7))], ar, closed=True, back=LIN2, thick=0.016, out=c0,
             w=lambda u, v, ar=ar, fo=fo: {'chest': 1 - smooth01(v / 0.18), ar: smooth01(v / 0.18)} if v < 0.18 else {ar: 1 - smooth01((v - 0.5) / 0.2), fo: smooth01((v - 0.5) / 0.2)})
        d = (A[5] - A[4]).normalized(); cb = curve([A[5] - d * 0.085, A[5] - d * 0.03, A[5] + d * 0.02]); surf(m, tubef(cb, track([0, 0.5, 1], [0.128, 0.138, 0.142]), (0, 1, 0)), 11, [(0, COD), (0.15, COL), (0.85, COL), (1, COD)], fo, closed=True, back=LIN, thick=0.018, out=c0); button(m, A[5] - d * 0.03 + V((sx * 0.135, 0, 0.03)), (sx, 0, 0.2), 0.026, LEA, fo, k=9)
        m.ell(at(0.6) + V((sx * 0.03, 0.07, 0.0)), (0.07, 0.05, 0.085), LEA, fo, mat='leather', fuse=None); m.box((sx * 0.27, 0.0, 1.462), (0.17, 0.085, 0.022), COD, ar, rot=(0, sx * 20, 0), bevel=0.007, mat='cloth'); button(m, (sx * 0.22, 0.0, 1.49), (0, 0, 1), 0.024, LEA, ar, k=9)
        # hip pocket with a flap
        a = 0.17; p = coat(a if sx > 0 else 1 - a, 0.4, 0.012); no = V((p.x * 0.8, p.y, 0.05)).normalized(); F = Matrix((V((0, 0, 1)).cross(no).normalized(), no, V((0, 0, 1)))).transposed(); wt = cw(a if sx > 0 else 1 - a, 0.4)
        for (dz, h, c, th) in ((-0.075, 0.15, dark(CO, 0.8), 0.03), (0.012, 0.055, COL, 0.05)):
            q = m.box(p + V((0, 0, dz)) + no * 0.006, (0.19, th, h), c, 'body', rot=F, bevel=0.01, mat='cloth'); q['w'] = [wt] * len(q['v'])
        if sx < 0:                       # somebody else's glove, still waving out of the pocket
            for k in range(4):
                q = m.cap(p + no * 0.02 + F @ V((-0.045 + 0.03 * k, 0, 0.03)), p + no * 0.045 + F @ V((-0.075 + 0.05 * k, 0, 0.14 + 0.02 * (k in (1, 2)))), 0.018, 0.017, C('#4aa86a'), 'body', fuse=None, mat='cloth', n=6); q['w'] = [wt] * len(q['v'])
        else:
            q = m.box(p + no * 0.012 + F @ V((0.02, 0, 0.1)), (0.13, 0.03, 0.17), C('#e6e0d0'), 'body', rot=F @ Euler((0, rad(12), 0)).to_matrix(), bevel=0.004, mat='paper'); q['w'] = [wt] * len(q['v'])
    # ---- belt, tied by nobody, and the buttons
    surf(m, lambda u, v: coat(u, 0.6 + 0.055 * v, 0.022), 26, [(0, COD), (0.1, LEA), (0.9, LEA), (1, COD)], 'body', w=lambda u, v: cw(u, 0.63), back=0.6, thick=0.018, mat='leather', out=lambda p: V((0, 0, p.z)))
    bx = V((0.02, -0.225, 0.845))
    for (a, b, wd, hh) in ((0, 0.052, 0.125, 0.018), (0, -0.052, 0.125, 0.018), (0.054, 0, 0.018, 0.12), (-0.054, 0, 0.018, 0.12)):
        m.box(bx + V((a, 0, b)), (wd, 0.022, hh), BRASS_, 'body', bevel=0.005, mat='gloss')
    for k, v in enumerate((0.34, 0.47, 0.72, 0.82)):
        p = coat(0.035, v, 0.02); button(m, p, (0.05, -1, 0.08), 0.036, LEA, 'body', thread=CRE, k=9, w=cw(0.035, v))
    # ---- collar turned up round nothing at all; lapels
    NC = lambda u, v: (lambda a, hgt: V((math.cos(a) * (0.15 + 0.075 * v + 0.012 * math.sin(a * 3)), math.sin(a) * (0.13 + 0.07 * v) + 0.015 + 0.03 * v, NZ - 0.03 + hgt * v)))(rad(-90 + 24 + u * 312), 0.13 + 0.12 * math.sin(math.pi * u) ** 1.0)
    surf(m, NC, 20, [(0, dark(CO, 0.7)), (0.3, CO), (0.7, COL), (0.9, COL), (1.0, light(COL, 0.25))], 'head', back=lambda u, v: mix(VOID, LIN, smooth01((v - 0.45) / 0.5)), thick=0.026, out=lambda p: V((0, 0.015, p.z)))
    for sx, n in ((1, 'L'), (-1, 'R')):
        q = [V(p) for p in ((sx * 0.07, -0.16, NZ - 0.02), (sx * 0.17, -0.145, NZ - 0.0), (sx * 0.265, -0.2, NZ - 0.11), (sx * 0.2, -0.232, NZ - 0.17), (sx * 0.225, -0.24, NZ - 0.215), (sx * 0.05, -0.245, NZ - 0.5))]
        m.sheet(q, [(0, 1, 3), (1, 2, 3), (0, 3, 5), (3, 4, 5)] if sx < 0 else [(0, 3, 1), (1, 3, 2), (0, 5, 3), (3, 5, 4)], [COL, COL, light(COL, 0.2), CO, light(COL, 0.15), CO], 'chest', mat='cloth', thick=0.024, thr=40, w=[{'chest': 1.0}] * 5 + [{'chest': 0.6, 'flap' + n: 0.4}])
    # ---- the hanger, and the dark where a head should be
    m.ctube([(-0.25, 0.02, 1.4), (-0.12, 0.02, 1.47), (0, 0.02, 1.5), (0.12, 0.02, 1.47), (0.25, 0.02, 1.4)], 0.024, WOOD_, 'chest', n=7, sub=2, mat='leather')
    m.ctube([(0, 0.05, 1.49), (0, 0.05, 1.72), (0.0, 0.05, 1.79), (0.11, 0.05, 1.85), (0.125, 0.05, 1.98), (0.0, 0.05, 2.06), (-0.125, 0.05, 1.98), (-0.13, 0.05, 1.89)], [0.024, 0.024, 0.024, 0.026, 0.027, 0.027, 0.025, 0.018], [dark(BRASS_, 0.6), BRASS_, BRASS_, BRASS_, light(BRASS_, 0.1), light(BRASS_, 0.2), BRASS_, BRASS_], 'hook', n=7, sub=3, mat='gloss', tint=0.0); m.ball((-0.13, 0.05, 1.885), 0.034, BRASS_, 'hook', mat='gloss', sub=1)
    m.ell((0, 0.03, 1.47), (0.15, 0.13, 0.09), VOID, 'head', fuse=None, mat='cloth', sub=2)
    for sx, r_ in ((1, 0.082), (-1, 0.066)):
        c = V((sx * 0.082, -0.075, 1.575 + 0.008 * sx)); m.orb(c, r_, (sx * 0.05, -1, 0.42), 'eyes', iris=GLOW_, white=VOID, pupil=0.3, iris_r=1.05, glow='glow', lid=C('#241430'), lid_open=34 if sx > 0 else 20, lid_tilt=22, lidbone='lids', n=12, lid_mat='cloth', low=-60, shine=False, white_mat='cloth')
    # ---- a mitten and a glove, and the string that was supposed to keep them together
    MI = C('#d8342e'); GL = C('#8a5a34'); c = V((-0.475, -0.33, 0.86)); g = 'mit'; m.fuse_tris[g] = 420
    m.ell(c + V((0, -0.035, -0.03)), (0.092, 0.125, 0.075), MI, 'handR', rot=(30, 0, 0), fuse=g, mat='cloth'); m.cap(c + V((0.06, 0.02, 0.0)), c + V((0.125, -0.06, 0.03)), 0.042, 0.036, MI, 'handR', fuse=g, mat='cloth'); m.lathe([(0.07, 0), (0.088, 0.012), (0.08, 0.03), (0.09, 0.048), (0.08, 0.068), (0.06, 0.075)], CRE, 'handR', base=c + V((0, 0.065, 0.035)), axis=(0, 0.75, 0.35), n=12, mat='cloth', thr=80)
    for k in range(3):
        disc(m, c + V((-0.045 + 0.045 * k, -0.06 - 0.012 * (k == 1), 0.052)), (0, -0.2, 1), 0.019, CRE, 'handR', k=4, lift=0.006)
    c = V((0.475, -0.33, 0.86)); g = 'glo'; m.fuse_tris[g] = 760
    m.ell(c + V((0, 0.0, -0.01)), (0.078, 0.09, 0.05), GL, 'handL', rot=(25, 0, 0), fuse=g, mat='leather'); m.cap(c + V((-0.055, 0.02, 0)), c + V((-0.125, -0.055, 0.03)), 0.028, 0.024, GL, 'handL', fuse=g, mat='leather'); m.lathe([(0.055, 0), (0.07, 0.015), (0.066, 0.05), (0.085, 0.095)], dark(GL, 0.75), 'handL', base=c + V((0, 0.05, 0.025)), axis=(0, 0.75, 0.35), n=12, mat='leather', thr=80)
    for k in range(4):
        x = -0.056 + 0.0375 * k; L = 0.105 + 0.02 * (k in (1, 2)); p0 = c + V((x, -0.06, -0.02)); p1 = p0 + V((x * 0.5, -L * 0.8, 0.012)); p2 = p1 + V((x * 0.2, -L * 0.45, -0.05)); m.cap(p0, p1, 0.026, 0.024, GL, 'handL', fuse=g, mat='leather', n=8); m.cap(p1, p2, 0.024, 0.02, light(GL, 0.1), 'handL', fuse=g, mat='leather', n=8)
    # ---- scarf: one end over the front, the long one down the back
    S1 = [(-0.1, -0.2, 1.46), (-0.15, -0.265, 1.3), (-0.17, -0.285, 1.1), (-0.17, -0.3, 0.92)]; S2 = [(0.12, 0.17, 1.5), (0.17, 0.27, 1.32), (0.2, 0.33, 1.05), (0.24, 0.42, 0.78)]
    for tag, S_, hw in (('sf', S1, 0.062), ('sb', S2, 0.075)):
        at = curve(S_); m.bone(tag + '1', S_[0], 'chest'); m.bone(tag + '2', S_[1], tag + '1'); m.bone(tag + '3', S_[2], tag + '2'); st = []
        for k in range(7):
            st += [(k * 0.145, RED_), (k * 0.145 + 0.09, CRE)]
        side = V((1, 0, 0)); sg = -1 if tag == 'sf' else 1
        surf(m, lambda u, v: at(v) + side * (u - 0.5) * 2 * hw + V((0, sg * 0.02 * math.sin(u * math.pi), 0)), 4, fill(bands(st), 0.16), tag + '1', back=0.7, thick=0.026, out=lambda p, sg=sg: p - V((0, sg, 0)), w=lambda u, v, tag=tag: {tag + '1': 1 - smooth01((v - 0.25) / 0.2), tag + '2': smooth01((v - 0.25) / 0.2) * (1 - smooth01((v - 0.58) / 0.2)), tag + '3': smooth01((v - 0.58) / 0.2)}, shade=lambda u, v, c: mix(dark(c, 0.7), c, math.sin(math.pi * u) ** 0.5))
        for k in range(5):
            p = at(1.0) + side * (k / 4 - 0.5) * 1.8 * hw; m.shard(p + V((0, 0, 0.01)), (0.05 * (k - 2), sg * 0.1, -1), (0, sg, 0), 0.085, 0.013, prof='quill', col=RED_, bone=tag + '3', mat='cloth', closed=True)
        m.spring(tag + '2', S_[2], f=1.9, damp=0.3, limit=34); m.spring(tag + '3', S_[3], f=1.6, damp=0.25, limit=40)
    m.ctube([(0.2, 0.09, 1.5), (0.13, 0.19, 1.5), (0.0, 0.2, 1.49), (-0.14, 0.15, 1.49), (-0.21, 0.03, 1.47), (-0.17, -0.12, 1.45), (-0.09, -0.2, 1.44)], [0.045, 0.055, 0.055, 0.055, 0.052, 0.055, 0.05], [RED_, CRE, RED_, RED_, CRE, RED_, RED_], 'head', n=8, sub=2, mat='cloth', squash=(1, 0.75))
    # ---- claim checks: it has been claimed several times, by the wrong people
    for i, (p, d, n, s) in enumerate((((0.21, -0.245, 1.27), (0.1, -0.1, -1), (0.25, -1, 0.15), 1.15), ((0.3, 0.09, 1.3), (0.1, 0.35, -1), (0.35, 1, 0.3), 1.1), ((-0.36, 0.06, 1.38), (-0.35, 0.3, -1), (-0.7, 0.6, 0.4), 1.0))):
        m.bone('tag%d' % i, p, 'chest'); claimtag(m, p, 'tag%d' % i, s, d, n, string=0.05); m.spring('tag%d' % i, V(p) + V(d).normalized() * 0.2 * s, f=2.4, damp=0.14, limit=60)
    for k, (x, z) in enumerate(((-0.11, 1.18), (0.03, 1.1), (0.13, 1.21), (-0.04, 0.98))):       # and the ones it keeps inside: they glow when it opens
        m.mesh([(x + a, 0.165, z + b) for a, b in ((-0.04, -0.07), (0.04, -0.07), (0.04, 0.05), (0.0, 0.075), (-0.04, 0.05))], [(0, 1, 2, 3, 4)], C(GLOW_), 'chest', 'glow')
        for (dz, w_) in ((0.0, 0.05), (-0.03, 0.036)):
            m.mesh([(x + a, 0.162, z + b) for a, b in ((-w_ / 2, dz - 0.007), (w_ / 2, dz - 0.007), (w_ / 2, dz + 0.007), (-w_ / 2, dz + 0.007))], [(0, 1, 2, 3)], INK_, 'chest', 'paper')
    # ---------------------------------------------------------------- motion
    m.airborne = {'cast', 'death'}
    blink = lambda t, *a: lids(t, *a, deg=86)
    op = lambda k: {'flapL': P(loc=(0.05 * k, 0.0, 0), rot=(0, 0, 84 * k)), 'flapR': P(loc=(-0.05 * k, 0.0, 0), rot=(0, 0, -84 * k))}
    hem = lambda t, a: {'hemL': P(rot=(a * sn(t), 0, 0)), 'hemR': P(rot=(a * sn(t, 0.5), 0, 0))}

    def idle(t):              # sways as if there were a draught; looks for its owner; checks a wrist that is not there
        lk = pulse(t, 0.5, 0.58, 0.78, 0.86)
        return merge({'body': P(loc=(0.02 * sn(t), 0, 0.008 * sn(t * 2)), rot=(2 + 1.5 * sn(t * 2), 3 * sn(t), 5 * sn(t, 0.1))), 'chest': P(rot=(3 + 2 * sn(t * 2, 0.1), -2 * sn(t, 0.1), 5 * sn(t, 0.05)), s=(1 + 0.02 * sn(t * 2), 1 + 0.04 * sn(t * 2), 1)), 'head': P(rot=(3 * sn(t * 2, 0.2) + 8 * lk, 0, 22 * sn(t, 0.0) * (1 - lk) + 16 * lk)), 'eyes': P(loc=(0.012 * sn(t, 0.05), 0, 0.012 * sn(t * 2, 0.1))),
                      'armL': P(rot=(6 * sn(t, 0.2) - 32 * lk, -3 + 3 * sn(t * 2), 0)), 'foreL': P(rot=(5 * sn(t * 2, 0.1) - 40 * lk, 0, -26 * lk)), 'handL': P(rot=(8 * sn(t * 2, 0.2), 0, 0)), 'armR': P(rot=(-6 * sn(t, 0.25), 3 - 3 * sn(t * 2), 0)), 'foreR': P(rot=(-6 + 5 * sn(t * 2, 0.3), 0, 0)), 'handR': P(rot=(10 * sn(t * 2, 0.4), 0, 0)), 'hook': P(rot=(0, 5 * sn(t, 0.3), 0))}, hem(t, 4), blink(t, 0.12, 0.44, 0.9))
    m.clip('idle', 2.8, idle, True)

    def move(t):              # the hem does the walking
        s_ = sn(t); two = math.cos(2 * math.tau * t)
        p = {'body': P(loc=(0.05 * sn(t, 0.0), 0, 0.03 * two), rot=(13, 7 * s_, -9 * s_)), 'chest': P(rot=(4, -6 * s_, 14 * s_)), 'head': P(rot=(-12 + 3 * two, -2 * s_, -7 * s_)), 'hook': P(rot=(0, 9 * sn(t, -0.15), 0))}
        for n, ph, sx in (('L', 0.0, 1), ('R', 0.5, -1)):
            a = sn(t, ph); p['leg' + n] = P(loc=(0, 0, 0.07 * max(0.0, sn(t, ph + 0.27))), rot=(36 * -a, 0, 0)); p['hem' + n] = P(rot=(24 * sn(t, ph + 0.22) - 6, 0, 0)); p['arm' + n] = P(rot=(-14 + 30 * a, 0, 0)); p['fore' + n] = P(rot=(-24 + 16 * sn(t, ph - 0.12), 0, 0)); p['hand' + n] = P(rot=(24 * sn(t, ph - 0.2), 0, 0))
        return p
    m.clip('move', 0.74, move, True)

    def attack(t):            # both gloves up, both gloves down
        w = pulse(t, 0.0, 0.24, 0.32, 0.42); k = snap(t, 0.32, 0.46) * (1 - seg(t, 0.62, 1.0))
        return merge({'body': P(loc=(0, 0.06 * w - 0.2 * k, 0.05 * w), rot=(-12 * w + 24 * k, 0, 0)), 'chest': P(rot=(-10 * w + 14 * k, 0, 0)), 'head': P(rot=(-6 * w - 22 * k, 0, 0)), 'eyes': P(s=1 + 0.25 * w + 0.15 * k), 'lids': P(rot=(-14 * w + 14 * k, 0, 0)), 'hook': P(rot=(-20 * w + 30 * k, 0, 0)), 'legL': P(rot=(-22 * k + 10 * w, 0, 0)), 'legR': P(rot=(18 * k, 0, 0))},
                     {b + n: P(rot=(x, sx * y, sx * z)) for n, sx in (('L', 1), ('R', -1)) for b, x, y, z in (('arm', -118 * w - 58 * k, -16 * w, 0), ('fore', -28 * w - 16 * k, 0, -14 * k), ('hand', -36 * w + 44 * k, 0, 0))}, op(0.16 * k))
    m.clip('attack', 0.62, attack, False)

    def cast(t):              # opens up and shows you what it has got in there
        a = 1.0; fl = sn(t * 2)
        return merge(op(0.86 + 0.08 * fl), {'body': P(loc=(0, 0, 0.1 + 0.035 * sn(t)), rot=(-7, 2 * sn(t), 0)), 'chest': P(rot=(-6 + 2 * fl, 0, 0)), 'head': P(rot=(4, 0, 6 * sn(t))), 'eyes': P(loc=(0, 0, 0.02), s=1.22 + 0.08 * fl), 'lids': P(rot=(-12, 0, 0)), 'hook': P(rot=(0, 10 * sn(t * 2, 0.2), 0))},
                     {b + n: P(rot=(x, sx * y, sx * z)) for n, sx in (('L', 1), ('R', -1)) for b, x, y, z in (('arm', -34 + 4 * fl, -58 + 5 * fl, 30), ('fore', -52 + 6 * fl, 0, 26), ('hand', -20 + 14 * sn(t * 2, 0.2), 0, 0))}, hem(t * 2, 9))
    m.clip('cast', 1.0, cast, True)

    def hit(t):
        k = snap(t, 0.0, 0.18) * (1 - seg(t, 0.36, 1.0))
        return merge({'body': P(loc=(0, 0.12 * k, -0.03 * k), rot=(-16 * k, 5 * k, 12 * k)), 'chest': P(rot=(20 * k, 0, 8 * k), s=(1 + 0.1 * k, 1 - 0.24 * k, 1)), 'head': P(rot=(18 * k, 0, -14 * k)), 'eyes': P(loc=(0, 0.03 * k, -0.03 * k)), 'lids': P(rot=(90 * k, 0, 0)), 'hook': P(rot=(0, 26 * k, 0))}, {b + n: P(rot=(x * k, sx * y * k, 0)) for n, sx in (('L', 1), ('R', -1)) for b, x, y in (('arm', -34, -34), ('fore', -30, 0), ('hand', 30, 0))}, op(0.2 * k))
    m.clip('hit', 0.36, hit, False)

    def death(t):             # the last breath goes out of it, and it is laundry
        up_ = bump(t, 0.0, 0.14, 0.34); a = seg(t, 0.2, 0.62) ** 1.3; b = bump(t, 0.6, 0.68, 0.8); h = seg(t, 0.55, 0.86) ** 2
        p = {'body': P(loc=(0, 0.02 * a, 0.07 * up_ - 0.62 * a), rot=(-5 * up_ + 8 * a, 5 * a, 16 * a), s=(1 + 0.3 * a, 1 + 0.45 * a, 1 - 0.68 * a)), 'chest': P(loc=(0.03 * a, 0.05 * a, 0), rot=(-8 * up_ + 24 * a, 14 * a, 0)), 'head': P(rot=(-14 * up_ + 10 * a, 10 * a, 0)), 'eyes': P(loc=(0, 0, 0.2 * up_ - 0.1 * a), s=max(0.02, 1 + 0.3 * up_ - 1.2 * seg(t, 0.36, 0.6))), 'lids': P(rot=(80 * seg(t, 0.3, 0.42), 0, 0)), 'hook': P(rot=(0, 30 * sn(t * 3) * (1 - a) + 40 * a, 0), s=(1, 1, 1 + 0.6 * a))}
        for n, sx in (('L', 1), ('R', -1)):
            p['arm' + n] = P(rot=(-70 * up_ - 14 * a, sx * (-60 * up_ - 34 * a), 0)); p['fore' + n] = P(rot=(-20 * up_ + 20 * a, 0, sx * 26 * a)); p['hand' + n] = P(rot=(40 * up_ + 24 * a, 0, 0), s=(1, 1, 1 + 1.2 * a)); p['leg' + n] = P(loc=(sx * 0.05 * a, 0, 0), rot=(0, sx * -20 * a, 0)); p['hem' + n] = P(rot=(0, sx * -24 * a, 0))
        return merge(p, op(0.3 * a))
    m.clip('death', 1.2, death, False)


# ------------------------------------------------------------------ mon_sock_serpent
# One sock from every pair in the realm. They found each other.

@beast('mon_sock_serpent', tris=8900, size=1.5)
def mon_sock_serpent(m):
    CRE = C('#f8ecd2'); RED_ = C('#e0352c'); HEA = C('#70758c'); ORG = C('#ff8a1e'); HOOD = C('#3a2a78')
    SO = [  # stripe a, stripe b, heel and toe, stripes
        (C('#2f7ad8'), CRE, RED_, 4), (C('#ffc12a'), C('#f07a1c'), C('#7a3a9a'), 3), (C('#e84a86'), C('#ffd0dc'), C('#34b0a0'), 5), (C('#38a45a'), C('#d8f0a0'), C('#c23a2c'), 3), (C('#6a4ac0'), C('#f2b0e8'), ORG, 4), (C('#f4ead0'), C('#d03028'), C('#3a4a8a'), 5),
        (C('#1f9aa8'), C('#ffe06a'), C('#d84a80'), 3), (C('#e8622a'), CRE, C('#4a8a3a'), 4), (C('#3a4a9a'), C('#8ac0f0'), C('#ffc12a'), 3), (C('#b83a4a'), C('#f4c8a0'), C('#2f8a7a'), 4), (C('#ffd84a'), C('#4a4450'), RED_, 5), (C('#7ac04a'), CRE, C('#7a4ab0'), 3)]
    m.ao = 0.48
    NK = [V(p) for p in ((0.0, -0.02, 0.17), (0.02, 0.21, 0.4), (0.0, 0.21, 0.74), (0.0, 0.06, 1.03), (0.0, -0.08, 1.2))]
    TL = [V(p) for p in ((0.0, -0.02, 0.17), (0.31, 0.02, 0.155), (0.5, 0.32, 0.15), (0.26, 0.6, 0.145), (-0.16, 0.58, 0.14), (-0.5, 0.74, 0.125), (-0.44, 1.08, 0.11), (-0.08, 1.2, 0.092), (0.24, 1.3, 0.075))]
    RN, RT = [0.165, 0.165, 0.15, 0.135, 0.125], [0.165, 0.16, 0.155, 0.148, 0.14, 0.125, 0.108, 0.088, 0.066]
    m.bone('body', NK[0]); nk = ['body', 'n1', 'n2', 'n3', 'head']; tl = ['body'] + ['t%d' % i for i in range(1, 9)]
    for i in range(1, 5):
        m.bone(nk[i], NK[i], nk[i - 1])
    for i in range(1, 9):
        m.bone(tl[i], TL[i], tl[i - 1])
    big = lambda p: NK[4] + (V(p) - NK[4]) * 1.24            # the head is built small and grown about the neck
    m.bone('jaw', big((0, -0.08, 1.15)), 'head'); m.bone('lids', big((0, 0, 1.4)), 'head'); m.bone('tg1', big((0, -0.36, 1.165)), 'jaw'); m.bone('tg2', big((0, -0.58, 1.14)), 'tg1'); m.bone('bell', TL[8], 't8')

    def chain(pts, rr, bones, so, flip):
        at = curve(pts); N = len(pts) - 1
        for i in range(N):
            a, b, hc, ns = SO[so[i]]; v0, v1 = i / N, (i + 1) / N; r0, r1 = rr[i], rr[i + 1]
            st = [(0.0, hc), (0.17, a)]                                  # toe, stripes, heel patch by shade, ribbed cuff
            for k in range(ns):
                q = 0.17 + 0.6 * (k + 0.5) / ns; st += [(q, b), (q + 0.3 / ns, a)]
            st += [(0.82, b)]
            prof = track([0, 0.16, 0.5, 0.78, 0.86, 1.0], [0.62, 1.0, 1.08, 0.98, 0.82, 1.0]); fnv = lambda v, v0=v0, v1=v1: lerp(v0, v1, v)
            path = lambda v, v0=v0, v1=v1: at(lerp(v0, v1, v)); rad_ = lambda v, r0=r0, r1=r1, prof=prof: lerp(r0, r1, v) * prof(v) * (1 + (0.045 * math.sin(v * 130) if v > 0.82 else 0))
            bi, bj = bones[i], bones[i + 1]
            surf(m, tubef(path, rad_), 9, fill(bands(st), 0.16), bi, closed=True, w=lambda u, v, bi=bi, bj=bj: {bi: 1 - 0.5 * smooth01((v - 0.72) / 0.28), bj: 0.5 * smooth01((v - 0.72) / 0.28)} if v > 0.72 else {bi: 1.0}, out=lambda p, path=path: min((path(q / 8) for q in range(9)), key=lambda c: (c - p).length), shade=lambda u, v, c, hc=hc: mix(c, hc, smooth01((0.2 - math.hypot((((u + 0.25) % 1) - 0.5) * 0.9, (v - 0.62) * 0.7)) / 0.03)) if False else c)
            if i:                          # the knot: a fat overhand turn and two loose ends
                p = pts[i]; d = (at(v0 + 0.02) - at(v0 - 0.02)).normalized(); pa = SO[so[i - 1]]; s = d.cross(V((0, 0, 1))); s = s.normalized() if s.length > 0.2 else V((1, 0, 0)); u = s.cross(d); F = Matrix((s, u, d)).transposed()
                m.torus(p, r0 * 0.78, r0 * 0.36, pa[0], bi, rot=(F @ Euler((rad(16), 0, 0)).to_matrix()), mat='cloth', n=9, m=4)
                for sg, c in ((1, pa[2]), (-1, a)):
                    e = (s * sg * 0.9 + u * 0.55 + d * 0.25 * sg).normalized(); q0 = p + e * r0 * 0.8; m.ctube([q0, q0 + e * r0 * 0.75 + u * 0.01, q0 + e * r0 * 1.35 - u * r0 * 0.12, q0 + e * r0 * 1.62 - u * r0 * 0.3], [r0 * 0.24, r0 * 0.44, r0 * 0.4, r0 * 0.12], [dark(c, 0.8), c, light(c, 0.15), light(c, 0.25)], bi, n=5, sub=1, squash=(1, 0.55), mat='cloth')
    chain(NK, RN, nk, [0, 2, 1, 5], False); chain(TL, RT, tl, [3, 4, 7, 6, 9, 10, 8, 11], True)
    # belly knot where neck and tail meet
    m.torus(NK[0] + V((0.03, 0, 0.0)), 0.13, 0.062, SO[3][2], 'body', rot=(40, 70, 0), mat='cloth', n=14, m=7)
    # ---- a bell on the last one
    e = (TL[8] - TL[7]).normalized(); c = TL[8] + e * 0.08; m.torus(TL[8] + e * 0.015, 0.05, 0.026, RED_, 'bell', rot=(0, 90, 18), mat='cloth', n=10, m=5); m.ball(c + e * 0.02 + V((0, 0, 0.005)), 0.072, BRASS_, 'bell', mat='gloss', sub=2); m.torus(c + e * 0.02 + V((0, 0, 0.005)), 0.071, 0.01, dark(BRASS_, 0.6), 'bell', mat='gloss', n=14, m=4)
    # ---- the hood: the cuff of the head sock, turned back like a cobra's
    first = len(m.pieces)
    HD = lambda u, v: (lambda a: V((math.cos(a) * (0.13 + 0.24 * v ** 0.7) * (1.0 + 0.06 * math.sin(a * 12) * v), 0.03 + 0.14 * v * (1 - 0.3 * v) + 0.04 * math.sin(a), 1.13 + math.sin(a) * (0.13 + 0.17 * v ** 0.7) * (1.0 + 0.06 * math.sin(a * 12) * v) - 0.02 * v)))(math.tau * u)
    surf(m, HD, 22, fill(bands([(0, HEA), (0.24, HOOD), (0.44, C('#ffc12a')), (0.56, HOOD), (0.82, C('#ffc12a'))]), 0.2), 'head', closed=True, back=lambda u, v: mix(dark(HOOD, 0.6), HOOD, v), thick=0.026, out=(0, 3.0, 1.0))
    # ---- the head: a hand's worth of grey work sock
    g = 'head'; m.fuse_tris[g] = 1100; m.voxels[g] = 0.016; HL = light(HEA, 0.04)
    m.ell((0, -0.1, 1.24), (0.18, 0.19, 0.15), HEA, 'head', fuse=g, mat='cloth'); m.ell((0, -0.3, 1.245), (0.19, 0.26, 0.105), HL, 'head', rot=(4, 0, 0), fuse=g, mat='cloth'); m.ell((0, -0.47, 1.235), (0.165, 0.12, 0.09), dark(RED_, 0.85), 'head', fuse=g, mat='cloth')
    m.cap((0, 0.02, 1.16), (0, -0.12, 1.22), 0.125, 0.15, HEA, 'head', fuse=g, mat='cloth')
    g = 'jaw'; m.fuse_tris[g] = 480; m.voxels[g] = 0.016; m.ell((0, -0.27, 1.075), (0.165, 0.24, 0.058), HL, 'jaw', rot=(-6, 0, 0), fuse=g, mat='cloth'); m.ell((0, -0.43, 1.06), (0.14, 0.1, 0.055), CRE, 'jaw', fuse=g, mat='cloth'); m.ell((0, -0.08, 1.09), (0.13, 0.12, 0.075), HEA, 'jaw', fuse=g, mat='cloth')
    FELT = C('#c01830'); m.ell((0, -0.31, 1.178), (0.165, 0.245, 0.028), dark(FELT, 0.6), 'head', fuse=None, mat='cloth', sub=3); m.ell((0, -0.29, 1.117), (0.145, 0.21, 0.03), FELT, 'jaw', rot=(-6, 0, 0), fuse=None, mat='cloth', sub=3)
    m.ell((0, -0.1, 1.15), (0.1, 0.07, 0.05), C('#ff4a5a'), 'head', fuse=None, mat='lamp', sub=2)
    # stitches round the upper lip
    for k in range(13):
        a = rad(200 + 140 * k / 12); p = V((math.cos(a) * 0.187, -0.33 + math.sin(a) * 0.255, 1.205)); m.box(p, (0.014, 0.014, 0.05), CRE, 'head', rot=(12 * math.sin(a), 0, math.degrees(a) + 90), mat='cloth')
    # ---- one googly eye, one button
    c = V((0.115, -0.2, 1.385)); m.ell(c + V((0, 0.03, -0.045)), (0.12, 0.11, 0.08), HEA, 'head', fuse=None, mat='cloth'); m.orb(c, 0.128, (0.1, -1, 0.35), 'head', iris='#a8ff3a', white=C('#fffaf0'), pupil=0.5, iris_r=0.74, glow=True, lid=dark(HEA, 0.8), lid_open=48, lid_tilt=14, lidbone='lids', n=14, lid_mat='cloth', low=-62)
    button(m, V((-0.105, -0.275, 1.37)), (-0.2, -1, 0.62), 0.108, ORG, 'head', thread=C('#a8ff3a'), k=16, tmat='glow'); m.box((-0.105, -0.235, 1.488), (0.19, 0.05, 0.04), dark(HEA, 0.45), 'head', rot=(20, 20, 8), bevel=0.012, mat='cloth')
    # ---- wool down the back of its neck
    for k in range(11):
        v = k / 10; p = V((0, 0, 0)).lerp(V((0, 0, 0)), 0); p = curve([(0, -0.16, 1.385), (0, -0.05, 1.395), (0, 0.05, 1.34)])(v)
        for sx in (-1, 0, 1):
            m.shard(p + V((sx * 0.035, 0, -0.01)), (sx * 0.4 + 0.12 * math.sin(k * 3), 0.25 + 0.5 * v, 1.0 - 0.4 * v), (0, -1, 0.4), 0.17 - 0.035 * abs(sx) + 0.03 * math.sin(k * 5), 0.026, prof='lock', col=(dark(ORG, 0.6), ORG, light(ORG, 0.3)), bone='head', mat='cloth', closed=True, curl=0.35, bend=0.2 * sx)
    # ---- fangs: two clothes pegs
    PEG = C('#e2b070')
    for sx in (1, -1):
        o = V((sx * 0.118, -0.44, 1.2)); F = Euler((rad(-10), rad(sx * 7), 0)).to_matrix()
        for sy in (1, -1):
            m.box(o + F @ V((0, sy * 0.021, -0.1)), (0.044, 0.03, 0.24), PEG if sy < 0 else dark(PEG, 0.82), 'head', rot=(F @ Euler((rad(sy * 4.5), 0, 0)).to_matrix()), bevel=0.007, mat='leather', taper=None)
        m.torus(o + F @ V((0, 0, -0.075)), 0.026, 0.0085, STEEL_, 'head', rot=(0, 90, 0), mat='gloss', n=10, m=4); m.cone(o + F @ V((0, 0, -0.2)), o + F @ V((0, 0.0, -0.265)), 0.03, 0.004, PEG, 'head', n=5, mat='leather')
    # ---- a ribbon for a tongue
    ta = curve([(0, -0.2, 1.135), (0, -0.4, 1.16), (0, -0.56, 1.15), (0, -0.7, 1.08), (0, -0.8, 1.06)])
    for sx in (1, -1):
        surf(m, lambda u, v, sx=sx: ta(v) + V((sx * (u * (0.05 if v < 0.99 else 0.04)) + (sx * 0.085 * max(0, (v - 0.68) / 0.32) ** 1.2 if v > 0.68 else 0), 0, 0.012 * u)), 1, fill([(0, dark(FELT, 0.7)), (0.6, C('#ff4a6a')), (1, C('#ff7a8a'))], 0.12), 'tg1', back=0.75, thick=0.014, out=lambda p: p - V((0, 0, 1)), w=lambda u, v: {'tg1': 1 - smooth01((v - 0.45) / 0.2), 'tg2': smooth01((v - 0.45) / 0.2)})
    for pc in m.pieces[first:]:
        pc['v'] = [big(q) for q in pc['v']]
    claimtag(m, NK[2] + V((-0.17, -0.02, 0.02)), 'n2', 1.1, d=(-0.25, 0.1, -1), n=(-0.8, -0.7, 0), string=0.05)
    # ---------------------------------------------------------------- motion
    m.spring('tg1', big((0, -0.62, 1.12)), f=3.6, damp=0.2, limit=40); m.spring('tg2', big((0, -0.8, 1.06)), f=3.0, damp=0.18, limit=50); m.spring('bell', TL[8] + e * 0.15, f=3.4, damp=0.15, limit=45); m.pin = False

    def slither(t, amp, f=1, lag=0.13):
        return {tl[i]: P(rot=(0, 0, amp * (0.6 + 0.1 * i) * sn(t * f, -lag * i))) for i in range(1, 9)}

    def rear(a, b=0.0, y=0.0):      # a > 0 leans the neck back, b nods the head level
        return {'n1': P(rot=(-a * 0.4, 0, y * 0.3)), 'n2': P(rot=(-a * 0.35, 0, y * 0.3)), 'n3': P(rot=(-a * 0.25, 0, y * 0.4)), 'head': P(rot=(a * 0.9 + b, 0, 0))}
    flick = lambda t, *at_: merge(*[{'tg1': P(rot=(-22 * bump(t, a, a + 0.03, a + 0.07) + 16 * bump(t, a + 0.05, a + 0.08, a + 0.12), 0, 0), s=(1, 1 + 0.2 * bump(t, a, a + 0.05, a + 0.12), 1))} for a in at_])

    def idle(t):                    # weaves like a snake that has seen one on television; talks to itself like a puppet
        ch = pulse(t, 0.52, 0.56, 0.76, 0.8) * (0.5 - 0.5 * math.cos(t * math.tau * 14))
        return merge(slither(t, 5), rear(5 * sn(t * 2), 4 * sn(t * 2, 0.2)), {'n1': P(rot=(0, 7 * sn(t), 0)), 'n2': P(rot=(0, 5 * sn(t, -0.12), 7 * sn(t))), 'n3': P(rot=(0, -8 * sn(t, -0.15), 8 * sn(t, -0.05))), 'head': P(rot=(-7 * ch, -7 * sn(t, -0.05), 10 * sn(t, 0.1))), 'jaw': P(rot=(12 + 22 * ch, 0, 0)), 't8': P(rot=(0, 0, 16 * sn(t * 8) * pulse(t, 0.2, 0.25, 0.4, 0.45)))}, flick(t, 0.1, 0.36, 0.86), lids(t, 0.3, 0.47, 0.84, deg=90))
    m.clip('idle', 2.8, idle, True)
    m.clip('move', 0.8, lambda t: merge(slither(t, 24, 1, 0.16), rear(-10 + 3 * sn(t * 2), 2), {'body': P(loc=(0.05 * sn(t), 0, 0), rot=(0, 0, 9 * sn(t, 0.1))), 'n1': P(rot=(0, 8 * sn(t, 0.05), -6 * sn(t))), 'n2': P(rot=(0, 6 * sn(t), 0)), 'n3': P(rot=(0, -8 * sn(t, -0.05), 0)), 'head': P(rot=(3 * sn(t * 2), -6 * sn(t), -6 * sn(t, 0.05))), 'jaw': P(rot=(14 + 8 * sn(t * 2), 0, 0))}), True)

    def attack(t):                  # rears, gapes, and there is suddenly a sock on your head
        w = pulse(t, 0.0, 0.24, 0.32, 0.4); k = snap(t, 0.31, 0.43) * (1 - seg(t, 0.56, 1.0)); g_ = pulse(t, 0.08, 0.26, 0.4, 0.46)
        return merge(slither(t, 5, 1), {'body': P(loc=(0, 0.06 * w - 0.26 * k, 0)), 'n1': P(rot=(-16 * w + 30 * k, 0, 0)), 'n2': P(rot=(-20 * w + 28 * k, 0, 0)), 'n3': P(rot=(-12 * w + 14 * k, 0, 0)), 'head': P(rot=(14 * w - 62 * k * 0.9, 0, 0), s=1 + 0.08 * g_), 'jaw': P(rot=(12 + 50 * g_ - 8 * k, 0, 0)), 'lids': P(rot=(-12 * w + 30 * k, 0, 0)), 'tg1': P(rot=(-30 * w, 0, 0))})
    m.clip('attack', 0.62, attack, False)

    def cast(t):                    # spits lint: head up, cheeks going
        q = sn(t * 2); return merge(slither(t, 8), rear(20 + 4 * q, -8), {'head': P(rot=(0, 0, 5 * sn(t)), s=(1.06 + 0.05 * q, 1, 1.05 + 0.05 * q)), 'jaw': P(rot=(34 + 10 * q, 0, 0)), 'n2': P(rot=(0, 0, 0), s=(1 + 0.1 * sn(t * 2, -0.2),) * 2 + (1,)), 't7': P(rot=(-34, 0, 0)), 't8': P(rot=(-30, 0, 24 * sn(t * 5)))}, {'lids': P(rot=(-10, 0, 0))})
    m.clip('cast', 1.0, cast, True)

    def hit(t):
        k = snap(t, 0.0, 0.18) * (1 - seg(t, 0.36, 1.0)); return merge(slither(t * 0.5, 14 * k, 2), rear(38 * k, -30 * k, 26 * k), {'body': P(loc=(0, 0.06 * k, 0)), 'head': P(rot=(0, 20 * k, 0)), 'jaw': P(rot=(12 + 30 * k, 0, 0)), 'lids': P(rot=(92 * k, 0, 0))})
    m.clip('hit', 0.36, hit, False)

    def death(t):                   # nobody is in the sock any more
        up_ = bump(t, 0.0, 0.16, 0.34); a = seg(t, 0.24, 0.6) ** 1.4; b = bump(t, 0.58, 0.66, 0.78); fl = seg(t, 0.5, 0.95)
        p = merge(slither(t * (1 - t * 0.5), 16 * (1 - a), 2), {'n1': P(rot=(-12 * up_ + 48 * a, -30 * a, 0)), 'n2': P(rot=(-14 * up_ + 38 * a, -14 * a, 0)), 'n3': P(rot=(-10 * up_ + 16 * a, 0, -14 * a)), 'head': P(rot=(-20 * up_ - 42 * a + 6 * b, 22 * a, -10 * a), s=(1 + 0.06 * fl, 1, 1 - 0.18 * fl)), 'jaw': P(rot=(12 + 34 * up_ + 4 * a, 0, 0)), 'lids': P(rot=(98 * a, 0, 0)), 'tg1': P(rot=(20 * a, 0, 20 * a))})
        for i in range(0, 9):
            n = tl[i]; q = p.setdefault(n, P()); q[8] *= 1 - (0.16 if i == 0 else 0.0) * fl
        return p
    m.clip('death', 1.2, death, False)
