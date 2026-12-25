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
    seam = [(i * nr + j, i * nr + j + 1) for i in range(cu) for j in range(nr - 1) if rows[j + 1][0] - rows[j][0] <= 0.0006]
    if back is None:
        pc = m.mesh(v, f, vc, bone, mat, thr, w=vw if w else None, tint=tint); pc['weld'] = seam; return pc
    nn = [Vector() for _ in v]
    for q in f:
        k = (v[q[2]] - v[q[0]]).cross(v[q[3]] - v[q[1]])
        for i in q:
            nn[i] += k
    for i in range(cu):                     # both sides of a crisp stripe move the same way, or light shows through the seam
        for j in range(nr - 1):
            if rows[j + 1][0] - rows[j][0] <= 0.0006:
                nn[i * nr + j] = nn[i * nr + j + 1] = nn[i * nr + j] + nn[i * nr + j + 1]
    nn = [x.normalized() if x.length > 1e-12 else Vector((0, 0, 1)) for x in nn]; n = len(v)
    bc = [tuple(back(*x)) for x in uvs] if callable(back) else [tuple(back)] * n if isinstance(back, tuple) else [dark(c, back) for c in vc]
    vv = [v[i] + nn[i] * thick * 0.5 for i in range(n)] + [v[i] - nn[i] * thick * 0.5 for i in range(n)]
    ff = f + [tuple(n + i for i in reversed(q)) for q in f]
    seen = {}; cut = {j + e for j in range(nr - 1) if rows[j + 1][0] - rows[j][0] <= 0.0006 for e in (0, 1)}      # stripes meet there: no rim
    for q in f:
        for a, b in zip(q, q[1:] + q[:1]):
            seen[(a, b)] = 1
    ff += [(b, a, n + a, n + b) for (a, b) in seen if (b, a) not in seen and not (a % nr == b % nr and a % nr in cut)]
    pc = m.mesh(vv, ff, vc + bc, bone, mat, thr, w=vw * 2 if w else None, tint=tint); pc['weld'] = seam + [(n + a, n + b) for a, b in seam]; return pc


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


def claimtag(m, o, bone, s=1.0, d=(0, 0, -1), n=(0, -1, 0), col=TAG, string=0.07, mat='paper', glow=None, sr=0.006):
    """A claim check on a string: hangs from o along d, its face along n."""
    o, d, n = V(o), V(d).normalized(), V(n).normalized(); n = (n - d * n.dot(d)).normalized(); x = d.cross(n)
    m.ctube([o, o + d * string * s], sr * s, STRING, bone, n=3, sub=1, caps=False, mat=mat, tint=0.0)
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


def fang(m, p, d, L, r, bone, curve_=0.35, n=6, up=(0, 0, 1)):
    """A curved tooth, dark amber at the gum and bone at the point, so it reads on a pale floor."""
    p, d, u = V(p), V(d).normalized(), V(up); u = (u - d * u.dot(d)).normalized()
    return m.ctube([p - d * (r * 0.5), p + d * (L * 0.3) - u * (L * curve_ * 0.06), p + d * (L * 0.62) - u * (L * curve_ * 0.34), p + d * L * 0.95 - u * (L * curve_)], [r, r * 0.92, r * 0.62, r * 0.05], [C('#4a2408'), C('#a8621a'), C('#ecd9a4'), C('#fff8e0')], bone, n=n, sub=1, mat='gloss', caps=False, tint=0.0)


def rumple(m, c, size, bone, col, turn=0.0, seed=0, k=(2.6, 1.1), nx=6, ny=6, pattern=None, mat='cloth'):
    """A garment dropped in a heap: a sheet lying over itself in sharp creases, dark down in the folds. pattern(x, y, col) -> col."""
    w, d, h = size; F = Matrix.Rotation(rad(turn), 3, 'Z'); c = V(c)
    def cr(u, v):
        a = u * k[0] + v * k[1] + 0.35 * math.sin(v * 4 + seed) + seed * 0.37; b = v * k[0] * 0.8 - u * k[1] + seed * 0.61; return 0.62 * abs((a % 1) * 2 - 1) + 0.38 * abs((b % 1) * 2 - 1)
    def fn(u, v):
        e = (1 - (2 * u - 1) ** 4) * (1 - (2 * v - 1) ** 4); o = 1 + 0.05 * math.sin(u * 11 + v * 7 + seed); return c + F @ V(((u - 0.5) * w * o, (v - 0.5) * d * o, h * (e ** 0.45) * (0.62 + 0.5 * cr(u, v))))
    def sh(u, v, q):
        q = pattern(u, v, q) if pattern else q; k_ = cr(u, v); return mix(dark(q, 0.3 + 0.22 * min(q)), light(q, 0.12), smooth01(k_ * 1.35)) if 0 < u < 1 and 0 < v < 1 else dark(q, 0.4)
    return surf(m, fn, nx, [(i / ny, col) for i in range(ny + 1)], bone, mat=mat, out=c - V((0, 0, 0.3)), shade=sh, thr=50)


# ------------------------------------------------------------------ mon_umbrella
# Left on a bus in the rain, and it has been waiting ever since with its mouth open. It folds like a real one: every
# rib is a bone, so it swims through the air like a jellyfish, blows inside out when hit, and shuts on your head.

@beast('mon_umbrella', tris=8900, size=1.6)
def mon_umbrella(m):
    BL = C('#2f6fd0'); BL2 = C('#2558ad'); CR = C('#fbeecb'); GUM = C('#d23f6c'); GUMD = C('#4a0d2a'); YEL = C('#ffae08'); YELD = C('#d9660c'); RED_ = C('#d93a2c'); WOOD_ = C('#a5622c')
    LINA, LINB, VEIN = C('#9250b4'), C('#3d1c58'), C('#22092e'); MUD = C('#33241a'); STAIN = C('#8a6436'); SOOT = C('#25304a'); RUST_ = C('#9c4518')
    m.ao = 0.5; HZ, R, H = 1.46, 0.78, 0.46; hub = V((0, 0, HZ)); ns = lambda a, b, c=0.0: noise.noise(Vector((a, b, c)))
    ang = lambda k: rad(-67.5 + 45 * k)
    m.bone('body', (0, 0, 0.1)); m.bone('boot', (0, 0, 0.1), 'body'); m.bone('pole', (0, 0, 0.34), 'body'); m.bone('neck', (0, 0, HZ - 0.56), 'pole'); m.bone('hub', hub, 'neck'); m.bone('maw', hub + V((0, 0, -0.08)), 'hub')

    def dome(g, r):              # g = gores round from rib 0, r 0..1; rib 1 got shut in a door once
        f = g % 1.0; sc = math.sin(math.pi * f); a = rad(-67.5 + 45 * g); rr = R * r * (1 - 0.13 * sc * r * r); bent = max(0.0, 1 - abs((g - 1 + 4) % 8 - 4) / 0.6) * smooth01((r - 0.58) / 0.42)
        return hub + V((math.cos(a) * rr - 0.05 * bent, math.sin(a) * rr + 0.05 * bent, -H * r ** 1.9 - 0.05 * R * sc * r + 0.15 * bent))
    for k in range(8):
        a = ang(k); o = V((math.cos(a), math.sin(a), 0)); m.bone('r%d' % k, hub + o * 0.05, 'hub'); m.bone('q%d' % k, hub + o * R * 0.56 + V((0, 0, -H * 0.56 ** 1.9)), 'r%d' % k)
    m.bone('slL', dome(0, 0.63), 'r0'); m.bone('slR', dome(7, 0.63), 'r7'); m.bone('lidL', hub, 'r0'); m.bone('lidR', hub, 'r7'); m.bone('tag', hub + V((0, 0.03, 0.12)), 'hub'); m.bone('strap', dome(2, 0.96), 'q2')

    def wt(g, r):
        k = int(math.floor(g)) % 8; f = smooth01(g % 1.0); q = smooth01((r - 0.42) / 0.28); out = {}
        for i, x in ((k, 1 - f), ((k + 1) % 8, f)):
            out['r%d' % i] = out.get('r%d' % i, 0) + x * (1 - q); out['q%d' % i] = out.get('q%d' % i, 0) + x * q
        return {b: x for b, x in out.items() if x > 0.01}

    def cloth(k, u, r, c):       # years of rain: bleached on top, soot in the seams, tide marks above the hem
        g = k + u; e = abs(u - 0.5) * 2; n = ns(g * 3.1, r * 1.6, 2); st = ns(g * 9, r * 1.1, 7)
        if r >= 0.9:             # the hem
            return mix(dark(c, 0.92), STAIN, min(0.85, max(0.05, 0.3 + 0.9 * n + 0.35 * e * e)))
        c = mix(c, C('#7f9fc4'), max(0.0, 0.9 * (1 - r / 0.62)) * (0.55 + 0.9 * max(0.0, n + 0.2)))
        c = mix(c, dark(c, 0.5), max(0.0, st) * 1.5 * smooth01(r / 0.4)); c = light(c, 0.22 * max(0.0, -st))
        return mix(mix(c, SOOT, 0.8 * e ** 4), mix(SOOT, STAIN, 0.3), 0.72 * smooth01((r - 0.6 - 0.22 * n) / 0.24))

    def lining(k, u, r):         # veins from the ribs to the lip, dark at the rim
        e = abs(u - 0.5) * 2; c = mix(LINB, LINA, smooth01((r - 0.3) / 0.35)); v = abs(((u * 2) % 1) - 0.5) * 2
        c = mix(c, VEIN, 0.8 * smooth01((v - 0.45 + 0.25 * ns(k * 3 + u * 2, r * 7, 1)) / 0.4)); c = mix(c, VEIN, 0.8 * e ** (2.2 + 5 * r)); c = mix(c, C('#8a6fa0'), 0.5 * smooth01((r - 0.74) / 0.2) * (0.6 + 1.2 * ns(k * 5 + u * 3, r * 4, 9)))
        return mix(mix(c, GUMD, 0.75 * smooth01((0.6 - r) / 0.2)), C('#1a0a26'), 0.45 * smooth01((r - 0.9) / 0.1))
    for k in range(8):
        c = BL if k % 2 else BL2; torn = k == 2; nick = {0: 1, 5: 2, 7: 3}.get(k)
        rows = [(0.05, dark(c, 0.62)), (0.2, dark(c, 0.86)), (0.34, c), (0.48, c), (0.62, c), (0.75, c)] + ([(0.86, c), (0.93, dark(c, 0.55))] if torn else [(0.895, light(c, 0.06)), (0.9, CR), (0.95, CR), (1.0, dark(CR, 0.8))])

        def fn(u, r, k=k, torn=torn, nick=nick):
            if torn and r > 0.9:
                r += (0.05, -0.12, -0.2, 0.06, -0.16)[int(round(u * 4))]
            elif nick and r > 0.94 and int(round(u * 4)) == nick:          # a notch worn right through the hem
                r -= 0.1 if r > 0.99 else 0.05
            return dome(k + min(0.9999, max(0.0, u)), r) if u < 1 else dome(k + 1, r)
        surf(m, fn, 4, rows, 'hub', w=lambda u, r, k=k: wt(k + min(u, 0.9999), r) if u < 1 else wt(k + 1, r), back=lambda u, r, k=k: lining(k, u, r), thick=0.014, out=hub + V((0, 0, -0.6)), shade=lambda u, r, c, k=k: cloth(k, u, r, c))
        if not torn:
            for j, (g, r, s) in enumerate(((0.5, 0.36, 0.05), (0.28, 0.66, 0.066), (0.74, 0.76, 0.05))):
                if k in (0, 7) and r < 0.7:
                    continue
                q = ns(k * 1.7, j * 2.3, 4); s *= 1 + 0.5 * q; r += 0.05 * ns(k * 2.9, j, 8); fade = 0.12 + 0.45 * abs(ns(k * 3.3, j * 1.9, 6)) * 2; p = dome(k + g, r); n = (dome(k + g + 0.05, r) - p).cross(dome(k + g, r + 0.03) - p); n = -n if n.z < 0 else n
                base = mix(CR, BL, min(0.6, fade)); disc(m, p, n, s, [light(base, 0.1)] + [mix(base, STAIN if math.sin(math.tau * i / 13) < -0.3 else BL, 0.42 if math.sin(math.tau * i / 13) < -0.3 else 0.12) for i in range(13)], 'hub', w=wt(k + g, r), lift=0.015, k=13)
    # a patch sewn on by somebody who used to care
    p = dome(5.5, 0.52); n = (dome(5.55, 0.52) - p).cross(dome(5.5, 0.55) - p); n = -n if n.z < 0 else n
    for (s, c, l) in ((0.125, dark(RED_, 0.55), 0.016), (0.112, dark(RED_, 0.85), 0.021)):
        poly(m, p, n, (0.2, 0, 1), [(-s, -s), (s, -s * 0.9), (s * 0.95, s), (-s * 0.9, s * 0.95)], c, 'hub', lift=l, w=wt(5.5, 0.52))
    for x in (-0.05, 0.05):
        poly(m, p, n, (0.2, 0, 1), [(x - 0.013, -0.11), (x + 0.013, -0.11), (x + 0.013, 0.11), (x - 0.013, 0.11)], dark(CR, 0.85), 'hub', lift=0.025, w=wt(5.5, 0.52)); poly(m, p, n, (0.2, 0, 1), [(-0.11, x - 0.013), (0.11, x - 0.013), (0.11, x + 0.013), (-0.11, x + 0.013)], YEL, 'hub', lift=0.028, w=wt(5.5, 0.52))
    # ---- the maw: one sheet of gum from the lining over a fat folded lip and down a throat with no bottom
    def maw(u, v):
        a = math.tau * u; s = math.sin(a); top = max(0.0, -s) ** 1.5; low = max(0.0, s) ** 6          # -Y is the upper lip once it tips back; the tongue lies in the dip at the bottom
        fo = (0.075 * math.sin(5 * a + 0.7) + 0.05 * math.sin(8 * a + 2)) * (1 if v < 0.62 else 0.45); fat = 1 + 0.5 * top - 0.25 * low
        r, z = MP(v); lip = smooth01(1 - abs(v - 0.42) / 0.3); r = r * (1 + fo * (0.4 + lip)) + 0.028 * low * lip; z = z - 0.075 * top * lip + 0.06 * low * lip - 0.02 * fo * 6 * lip
        r += 0.03 * (fat - 1) * (1 if 0.2 < v < 0.42 else -0.8 if 0.42 <= v < 0.6 else 0)
        x, y = math.cos(a) * r * 1.1, s * r * (0.94 if v > 0.1 else 1.0)
        if v < 0.01:
            g = ((math.degrees(a) + 67.5) / 45) % 8; return dome(g, 0.6) - V((0, 0, 0.004))
        return hub + V((x, y, z))
    PR = [(0.0, 0.46, -0.17), (0.12, 0.385, -0.205), (0.22, 0.315, -0.255), (0.32, 0.3, -0.315), (0.42, 0.262, -0.355), (0.52, 0.212, -0.33), (0.62, 0.18, -0.275), (0.74, 0.15, -0.2), (0.87, 0.115, -0.13), (1.0, 0.0, -0.075)]

    def MP(v):
        for (a, r0, z0), (b, r1, z1) in zip(PR, PR[1:]):
            if v <= b + 1e-6:
                t = (v - a) / (b - a); return lerp(r0, r1, t), lerp(z0, z1, t)
        return PR[-1][1:]
    cols = [LINB, C('#5a1540'), dark(GUM, 0.5), dark(GUM, 0.88), light(GUM, 0.2), GUM, C('#8a1638'), C('#4a0a20'), C('#c02458'), C('#ff5a92')]
    ROOT = [(0.25 + (i + 0.95 + 0.12 * math.sin(i * 5)) / 9.9) % 1.0 for i in range(9)]      # where the front teeth stand: the gum is drawn in and dark round each of them
    crease = lambda u, v: max(smooth01(1.25 - abs((u - t + 0.5) % 1 - 0.5) * 36) for t in ROOT) * smooth01(1 - abs(v - 0.47) / 0.16)
    mw = lambda u, v: {'maw': 1.0} if v > 0.2 else (lambda q: {**{b: x * (1 - q) for b, x in wt(((u * 360 + 67.5) / 45) % 8, 0.6).items()}, 'maw': q})(smooth01(v / 0.2))
    surf(m, maw, 36, [(PR[i][0], cols[i]) for i in range(10)], 'maw', mat='skin', w=mw, closed=True, thr=180, out=lambda p: V((p.x * 0.8, p.y * 0.8, HZ + 0.3)) if (p - hub).xy.length > 0.25 else V((p.x * 3, p.y * 3, HZ + 0.1)),
         shade=lambda u, v, c: mix(mix(c, dark(c, 0.3), 0.8 * crease(u, v)), dark(c, 0.35), 0.8 * smooth01(0.5 - 2.4 * (0.5 * math.sin(5 * math.tau * u + 0.7) + 0.33 * math.sin(8 * math.tau * u + 2)))) if 0.05 < v < 0.7 else c)
    for row, (n_, v_, L0, r0) in enumerate(((9, 0.45, 0.115, 0.034), (8, 0.6, 0.078, 0.025))):        # two rows, no two alike, a gap where the tongue lies
        for i in range(n_):
            u = (0.25 + (i + 0.95 + 0.12 * math.sin(i * 5 + row)) / (n_ + 0.9)) % 1.0; a = math.tau * u; top = max(0.0, -math.sin(a)); q = 0.72 + 0.62 * abs(math.sin(i * 2.4 + row * 1.3 + 0.6)) + 0.22 * top; o = V((math.cos(a), math.sin(a), 0)); p = maw(u, v_)
            t = fang(m, p + V((0, 0, 0.012)), -o * (0.42 + 0.2 * row) + V((0.1 * math.sin(i * 3.1), 0.1 * math.cos(i * 2.7), -1)), L0 * q, r0 * (0.8 + 0.3 * q), 'maw', 0.3, n=6, up=o)
    # ---- angry slits in the lining, on the backs of the eyes: this is the face you see last
    for k, sx, z in ((0, 1, 1.0), (7, -1, 0.94)):
        c = dome(k, 0.63) + V((0, 0, 0.0)); sb = 'slL' if k == 0 else 'slR'; w_ = {sb: 1.0}; a0 = len(m.pieces); ey = V((-0.018 * sx, 0, 0))
        nv = (dome(k + 0.05, 0.63) - c).cross(dome(k, 0.66) - c); nv = ((-nv if nv.z < 0 else nv).normalized() * 0.2 + V((0, 0, 1))).normalized(); xv = V((1, 0, 0)); xv = (xv - nv * xv.x).normalized(); yv = nv.cross(xv); OUT = lambda x, y, h: c + ey + xv * x + yv * y + nv * h
        md = m.lathe([(0.18, -0.035), (0.182, -0.06), (0.155, -0.1), (0.1, -0.13), (0.0, -0.145)], C('#1d0a2a'), 'r%d' % k, n=12, mat='cloth', thr=180, scale=(z, z * 0.92, 1)); md['v'] = [V((p.x, p.y, min(p.z, HZ - H * min(1.0, (p - hub).xy.length / R) ** 1.9 - 0.02))) for p in [OUT(p.x, p.y, p.z) for p in md['v']]]
        EZ = lambda x, y: OUT(x * z * 1.3, y * z * 1.3 - 0.015, -0.172 - 0.42 * y * z + 0.018 * (x / 0.13) ** 2)      # +y in the lining is down once it has reared up
        al = [(-0.125, 0.045), (-0.07, 0.012), (0.0, -0.022), (0.07, -0.056), (0.13, -0.088), (0.115, -0.01), (0.062, 0.046), (-0.01, 0.074), (-0.075, 0.072)]; al = [(x * sx, y) for x, y in al]

        def flat(pts, col, mat, dz=0.0):
            vs = [EZ(sum(x for x, _ in pts) / len(pts), sum(y for _, y in pts) / len(pts)) - nv * dz] + [EZ(x, y) - nv * dz for x, y in pts]; f = [(0, 1 + i, 1 + (i + 1) % len(pts)) for i in range(len(pts))]
            m.mesh(vs, [tuple(reversed(q)) for q in f] if (vs[1] - vs[0]).cross(vs[2] - vs[0]).z > 0 else f, col, 'r%d' % k, mat, 180)
        flat(al, C('#ffd02a'), 'lamp'); flat([((0.018 + 0.013 * math.cos(math.tau * i / 8)) * sx, 0.018 + 0.042 * math.sin(math.tau * i / 8)) for i in range(8)], C('#0c0a10'), 'gloss', 0.007)
        m.ctube([EZ(x * sx, y - (0.034 if sx < 0 else 0.004)) + nv * 0.012 for x, y in ((-0.15, 0.048), (-0.075, -0.004), (0.0, -0.042), (0.08, -0.084), (0.155, -0.125))], [0.01, 0.02, 0.024, 0.022, 0.008], [VEIN, LINB, C('#5a2c78'), LINB, VEIN], 'r%d' % k, n=6, sub=2, mat='cloth'); br = m.pieces[-1]; br['v'] = [V((p.x, p.y, min(p.z, HZ - H * min(1.0, (p - hub).xy.length / R) ** 1.9 - 0.05))) for p in br['v']]       # the brow, kept under the cloth
        for pc in m.pieces[a0:]:
            pc['w'] = [w_] * len(pc['v'])
    for k in range(8):           # seams on top, steel ribs below, sinews from the lip, and the ends grown into fangs
        rb, qb = 'r%d' % k, 'q%d' % k; a = ang(k); o = V((math.cos(a), math.sin(a), 0))
        m.ctube([dome(k, r) + V((0, 0, 0.008)) for r in (0.06, 0.35, 0.6, 0.98)], [0.017, 0.016, 0.015, 0.014], dark(BL2, 0.5), bones=[rb, rb, qb, qb], n=5, sub=2, caps=False, mat='cloth')
        m.ctube([dome(k, r) - V((0, 0, 0.026)) for r in (0.3, 0.6, 0.8, 0.98)], 0.016, [dark(STEEL_, 0.5), STEEL_, mix(STEEL_, RUST_, 0.7 if k % 3 else 0.1), STEEL_], bones=[rb, qb, qb, qb], n=5, sub=2, caps=False, mat='gloss', tint=0.0)
        s = m.ctube([maw(((k * 45 - 67.5) / 360) % 1, 0.2) + V((0, 0, 0.03)), dome(k, 0.52) - V((0, 0, 0.07)), dome(k, 0.7) - V((0, 0, 0.022))], [0.022, 0.012, 0.008], [dark(GUM, 0.55), C('#5a1540'), LINB], rb, n=5, sub=2, caps=False, mat='gloss', tint=0.0); h = len(s['v'])
        s['w'] = [{'maw': 1 - i / h, rb: 0.5 * i / h, qb: 0.5 * i / h} for i in range(h)]
        big = 1.25 if k in (0, 7) else 1.0; e = dome(k, 1.0); d = V((o.x * 0.25, o.y * 0.25, -1)) if k != 1 else V((0.75, -0.1, -0.7)); m.ball(e, 0.036, BRASS_ if k != 1 else RUST_, qb, mat='gloss', sub=1); fang(m, e + o * 0.01, d, 0.25 * big if k != 1 else 0.16, 0.045 * big, qb, 0.4, n=7, up=o)
    # ---- the shaft is its tongue: flesh as far as the runner, then rusty steel, then the handle, then the boot
    tg = m.ctube([(0, 0, HZ - d) for d in (0.1, 0.24, 0.36, 0.44, 0.52, 0.6, 0.66)], [0.05, 0.05, 0.046, 0.044, 0.042, 0.039, 0.036], [C('#1a0610'), C('#2c0a1a'), C('#3a1420'), dark(STEEL_, 0.35), dark(STEEL_, 0.5), dark(STEEL_, 0.6), dark(STEEL_, 0.7)], bones=['hub', 'hub', 'hub', 'neck', 'neck', 'pole', 'pole'], n=7, sub=2, mat='skin', caps=False, tint=0.0)
    # the tongue has nothing to do with the shaft: up over it out of the throat, across to one side and down over the lip
    tl_ = curve([hub + V(q) for q in ((0.0, 0.0, -0.1), (0.05, -0.05, -0.27), (0.095, -0.03, -0.43), (0.135, 0.08, -0.52), (0.17, 0.23, -0.53), (0.19, 0.37, -0.475))]); tw_ = track([0, 0.3, 0.6, 0.82, 0.94, 1.0], [0.045, 0.062, 0.08, 0.076, 0.05, 0.012])
    def tongue(u, v):
        p = tl_(v); t = (tl_(min(1, v + 0.03)) - tl_(max(0, v - 0.03))).normalized(); sd = V((1, 0.1, 0)); sd = (sd - t * sd.dot(t)).normalized(); up = sd.cross(t); up = up if up.z < 0 or up.y < 0 else -up; q = u * 2 - 1; return p + sd * q * tw_(v) * 1.08 + up * (0.03 * (1 - q * q) - 0.02 * max(0.0, 1 - abs(q) * 3) * smooth01(v * 3))
    surf(m, tongue, 6, [(k / 10, mix(C('#5a0a26'), C('#ee5a86'), smooth01(k / 6)) if k < 8 else C('#f2789c')) for k in range(11)], 'maw', mat='skin', back=C('#8a1a3c'), thick=0.036, out=lambda p: p + (V((0, 0.3, 0.6))), thr=180, shade=lambda u, v, c: mix(c, C('#5a0f2c'), 0.7) if abs(u - 0.5) < 0.05 and v < 0.9 else c)
    m.ctube([(0, 0, z) for z in (0.84, 0.76, 0.7, 0.64, 0.5, 0.2)], 0.033, [STEEL_, dark(STEEL_, 0.8), RUST_, C('#6a2c10'), STEEL_, dark(STEEL_, 0.6)], 'pole', n=9, sub=2, mat='gloss', tint=0.0); m.lathe([(0.03, -0.05), (0.056, -0.045), (0.062, -0.01), (0.056, 0.03), (0.036, 0.045)], INK_, 'pole', base=(0, 0, 0.82), n=11, mat='gloss'); m.lathe([(0.058, 0), (0.066, 0.004), (0.066, 0.02), (0.058, 0.024)], BRASS_, 'pole', base=(0, 0, 0.79), n=11, mat='gloss')
    m.lathe([(0.0, 0.16), (0.034, 0.155), (0.042, 0.12), (0.036, 0.05), (0.056, 0.03), (0.06, 0.0), (0.045, -0.03)], WOOD_, 'pole', base=(0, 0, 0.42), n=11, mat='leather', thr=60); m.lathe([(0.042, 0), (0.045, 0.03), (0.034, 0.035)], BRASS_, 'pole', base=(0, 0, 0.56), n=11, mat='gloss')
    m.lathe([(0.12, -0.035), (0.075, 0.02), (0.045, 0.055), (0.04, 0.09), (0.0, 0.095)], dark(BL2, 0.6), 'hub', base=(0, 0, HZ + 0.01), n=12, mat='cloth', thr=60); fr = m.claw((0, 0, HZ + 0.08), (0, 0, 1), 0.17, 0.034, 'hub', col=STEEL_, n=8, curve=0.0); fr['vc'] = [mix(c, RUST_, 0.7 * smooth01((HZ + 0.17 - p.z) / 0.08)) for p, c in zip(fr['v'], fr['vc'])]
    # ---- one yellow boot, walked home in by nobody: mud to the ankle, a crease where it bends, a cap rubbed pale at the toe
    b0 = len(m.pieces)
    m.ctube([(0, 0.035, 0.41), (0, 0.035, 0.3), (0, 0.025, 0.2), (0, -0.05, 0.135), (0, -0.17, 0.115), (0, -0.27, 0.1), (0, -0.345, 0.085)], [0.142, 0.13, 0.128, 0.145, 0.152, 0.142, 0.09], YEL, 'boot', n=16, sub=4, squash=[(1, 1), (1, 1), (1, 1), (1.0, 0.92), (1.05, 0.8), (1.06, 0.74), (1.1, 0.8)], mat='gloss', caps=False, ridge=lambda u: 1 - 0.05 * max(0.0, math.sin((u - 0.24) * 62)) * (0.24 < u < 0.44))
    m.torus((0, 0.035, 0.41), 0.13, 0.026, YELD, 'boot', mat='gloss', n=16, m=6)
    m.lathe([(0.138, 0.0), (0.147, 0.004), (0.147, 0.034), (0.14, 0.038)], RED_, 'boot', base=(0, 0.035, 0.32), n=16, mat='gloss')
    for sx in (1, -1):           # pull loops
        m.box((sx * 0.148, 0.035, 0.425), (0.014, 0.05, 0.09), YELD, 'boot', rot=(0, sx * 9, 0), bevel=0.005, mat='gloss')
    m.lathe([(0, 0), (0.148, 0), (0.158, 0.012), (0.158, 0.03), (0.15, 0.036), (0.156, 0.044), (0.148, 0.056), (0, 0.058)], dark(RED_, 0.7), 'boot', base=(0, -0.125, 0.0), n=20, mat='gloss', scale=(1, 1.72, 1), thr=40); m.box((0, 0.045, 0.028), (0.27, 0.16, 0.055), dark(RED_, 0.45), 'boot', bevel=0.012, mat='gloss')
    for k in range(5):           # tread
        for sx in (1, -1):
            m.box((sx * (0.15 - 0.0045 * (k - 1.5) ** 2 * 1.3), -0.03 - 0.068 * k, 0.018), (0.028, 0.036, 0.034), dark(RED_, 0.38), 'boot', rot=(0, 0, sx * (k - 1.5) * 7), mat='gloss')

    def muddy(p, c):
        n = ns(p.x * 9, p.y * 9, p.z * 9 + 3); n2 = ns(p.x * 34, p.y * 34, p.z * 20); top_ = 0.15 + 0.15 * ns(p.x * 7 + 4, p.y * 6, 1) + 0.03 * n2
        if c[1] > 0.12 and c[0] > 0.5:       # the rubber: burnt orange in the creases, pale where it rubs
            c = mix(c, YELD, max(0.0, 0.35 + 0.8 * n) * 0.8); c = mix(c, C('#fff0b0'), 0.55 * smooth01((-p.y - 0.27) / 0.08) * smooth01((p.z - 0.1) / 0.06)); c = mix(c, C('#7a3a10'), 0.7 * smooth01(1 - abs(abs(p.y) - 0.0) / 0.09) * smooth01(1 - abs(p.z - 0.235) / 0.06) * (0.5 + 0.5 * math.sin(p.z * 190)))
        c = mix(c, C('#6a4a20'), 0.6 * smooth01((n2 - 0.22) / 0.12))
        return mix(c, light(MUD, 0.12 * max(0.0, n + 0.3)), 0.92 * smooth01((top_ - p.z) / 0.035 + 0.5))
    for pc in m.pieces[b0:]:
        pc['vc'] = [muddy(p, c) for p, c in zip(pc['v'], pc['vc'])] if pc.get('vc') else [muddy(p, tuple(pc['col'])) for p in pc['v']]
    m.ball((0, -0.345, 0.085), (0.085, 0.03, 0.062), YEL, 'boot', mat='gloss', sub=2); m.lathe([(0.134, 0.004), (0.09, -0.012), (0, -0.05)], C('#1c1008'), 'boot', base=(0, 0.035, 0.412), n=14, mat='gloss')
    # ---- eyes on the two front ribs, lids of umbrella cloth
    for k, r_, nm, sx in ((0, 0.15, 'lidL', 1), (7, 0.12, 'lidR', -1)):
        c = dome(k, 0.6) + V((0, -0.03, 0.05)); m.torus(c + V((0, 0.02, -0.03)), r_ * 0.98, 0.026, dark(BL2, 0.42), 'r%d' % k, rot=(48, 0, 0), mat='cloth', n=14, m=5)
        m.orb(c, r_, (sx * 0.06, -1, 0.42), 'r%d' % k, iris='#ffd02a', white=C('#fff6dc'), pupil=0.4, iris_r=0.8, glow=True, lid=dark(BL2, 0.85), lid_open=36 if sx > 0 else 28, lid_tilt=16, lidbone=nm, n=14, lid_mat='cloth', low=-56)
    claimtag(m, (0, 0.035, HZ + 0.13), 'tag', 1.25, d=(0.1, 0.62, -0.42), n=(0, 0.5, 0.7), string=0.06, sr=0.009)
    at = curve([dome(2, 0.93), dome(2, 1.0) + V((0, 0.05, -0.08)), dome(2, 1.0) + V((0.02, 0.07, -0.2)), dome(2, 1.0) + V((0.0, 0.03, -0.32))])
    surf(m, lambda u, v: at(v) + V(((u - 0.5) * 0.08, 0, 0)), 2, fill([(0, dark(BL2, 0.7)), (0.7, BL2), (1, SOOT)], 0.25), 'strap', back=0.7); m.ball(at(0.88) + V((0, 0.015, 0)), 0.02, BRASS_, 'strap', mat='gloss', sub=1)
    m.spring('tag', V((0.03, 0.2, HZ)), f=2.6, damp=0.45, limit=16); m.spring('strap', at(1), f=2.4, damp=0.3, limit=32)
    # ---------------------------------------------------------------- motion
    T_ = [V((-math.sin(ang(k)), math.cos(ang(k)), 0)) for k in range(8)]

    FR = [max(0.0, -math.sin(ang(k))) ** 1.5 for k in range(8)]      # 1 = a rib at the front

    def fold(a, q=0.0, wob=0.0, t=0.0, claw=0.0):   # + shuts it, - opens it past flat; claw: the front ribs reach out and hook under, the rest stay open
        p = {}
        for k in range(8):
            w = wob * sn(t, k * 0.27); p['r%d' % k] = P(rot=spin(T_[k], a + w - claw * (10 * FR[k] - 4))); p['q%d' % k] = P(rot=spin(T_[k], q + w * 0.8 + claw * (8 + 40 * FR[k])))
        c = max(0.0, a) / 55; p['maw'] = P(s=(1 - 0.62 * c, 1 - 0.62 * c, 0.78 - 0.2 * c)); return p
    slits = lambda k: {'slL': P(s=max(0.02, k)), 'slR': P(s=max(0.02, k))}      # the second pair of eyes opens only when the first is out of sight
    blink = lambda t, *at_: merge(*[{'lidL': P(rot=(80 * bump(t, a - 0.035, a, a + 0.04), 0, 0)), 'lidR': P(rot=(80 * bump(t, a - 0.02, a + 0.015, a + 0.055), 0, 0))} for a in at_])
    sq = lambda k: P(s=(1 + 0.35 * k, 1 + 0.35 * k, 1 - k))
    m.airborne = {'attack', 'hit'}
    m.clip('idle', 2.4, lambda t: merge(fold(3 + 5 * sn(t * 2), 4 * sn(t * 2, -0.12), 2.0, t), {'pole': P(loc=(0, 0, -0.012 * sn(t * 2)), rot=(3 + 2 * sn(t, 0.2), 4 * sn(t), 6 * sn(t, 0.1))), 'neck': P(rot=(-3 + 2 * sn(t * 2, 0.05), 2 * sn(t, 0.1), 0)), 'hub': P(rot=(-7 + 3 * sn(t * 2, 0.1), -4 * sn(t), 10 * sn(t, 0.05))), 'boot': P(rot=(0, 0, -4 * sn(t)))}, blink(t, 0.2, 0.62, 0.7), slits(0)), True)

    def move(t):          # hop: folds as it goes up, opens to come down
        air = math.sin(math.pi * max(0.0, min(1.0, (t - 0.18) / 0.62))); up = pulse(t, 0.14, 0.28, 0.42, 0.58); dn = pulse(t, 0.5, 0.68, 0.84, 0.98); land = bump(t, 0.8, 0.92, 1.0) + (1 - seg(t, 0.0, 0.16))
        return merge(fold(4 + 13 * up - 20 * dn + 5 * land, 8 * up - 16 * dn + 6 * land, 1.5, t), slits(0), {'root': P(loc=(0, 0, 0.42 * air)), 'body': P(rot=(12 * up - 4 * dn, 0, 0)), 'boot': merge({'b': sq(0.16 * land)}, {'b': P(rot=(26 * up - 16 * dn, 0, 0))})['b'], 'pole': P(loc=(0, 0, -0.17 * land), rot=(8 + 10 * up + 7 * land, 5 * sn(t), 0)), 'neck': P(rot=(6 * up - 6 * dn, 0, 0)), 'hub': P(loc=(0, 0, -0.08 * land), rot=(-12 - 8 * dn + 6 * land, 0, 0))})
    m.clip('move', 0.62, move, True)

    def attack(t):        # coils, rears up all mouth with its tongue out, hangs there, then comes down on you half shut like a claw; holds; springs open
        w = pulse(t, 0.0, 0.14, 0.2, 0.3); o = snap(t, 0.16, 0.32) * (1 - seg(t, 0.5, 0.58)); k = seg(t, 0.5, 0.585) * (1 - seg(t, 0.72, 0.8)); b = bump(t, 0.73, 0.83, 1.0); j = math.sin(math.pi * max(0.0, min(1.0, (t - 0.18) / 0.4))); f = seg(t, 0.44, 0.58) * (1 - seg(t, 0.76, 1.0)); q = sn(t * 6) * o
        return merge(fold(3 + 9 * w - 21 * o - 13 * b, 6 * w - 12 * o - 10 * b, 1.6 * o, t * 3, k), slits(seg(t, 0.2, 0.27) * (1 - seg(t, 0.5, 0.56))),
                     {'root': P(loc=(0, 0.08 * w + 0.05 * o - 0.36 * f, 0.2 * j)), 'body': P(rot=(8 * f, 0, 0)), 'boot': P(rot=(-14 * w + 14 * j - 6 * f, 0, 0)), 'pole': P(loc=(0, 0, -0.1 * w + 0.22 * o + 0.1 * k), rot=(-8 * w + 2 * o + 26 * f, 0, 0)), 'neck': P(rot=(-8 * w - 46 * o + 6 * k, 2 * q, 0)), 'hub': P(rot=(-8 * (1 - o) - 50 * o - 14 * k + 8 * b, 3 * q, 0)), 'tag': P(rot=(10 * k, 0, 0)),
                      'maw': P(s=(1 + 0.3 * o + 0.03 * q, 1 + 0.3 * o - 0.03 * q, 1 + 0.42 * o)), 'lidL': P(rot=(-10 * w + 4 * k, 0, 0)), 'lidR': P(rot=(-10 * w + 8 * k, 0, 0))})
    m.clip('attack', 0.62, attack, False)

    def hit(t):           # blown inside out
        k = snap(t, 0.0, 0.18) * (1 - seg(t, 0.42, 0.95)); return merge(fold(3 - 66 * k, -26 * k, 8 * k, t * 3), slits(seg(k, 0.5, 0.8)), {'root': P(loc=(0, 0.12 * k, 0.05 * k)), 'pole': P(rot=(-18 * k, 8 * k, 0)), 'hub': P(rot=(-10 - 8 * k, 0, 14 * k)), 'lidL': P(rot=(84 * k, 0, 0)), 'lidR': P(rot=(84 * k, 0, 0))})
    m.clip('hit', 0.36, hit, False)

    def death(t):         # inside out, a turn on the heel, shut, and flat on the floor; the boot stays standing
        inv = pulse(t, 0.0, 0.12, 0.3, 0.46); sh = seg(t, 0.34, 0.5); fl = seg(t, 0.5, 0.74) ** 1.6; b = bump(t, 0.73, 0.79, 0.87); tw = seg(t, 0.05, 0.5)
        return merge(fold(3 - 70 * inv + 52 * sh - 22 * seg(t, 0.78, 1.0), -24 * inv + 12 * sh), slits(inv), {'pole': P(loc=(0, 0.16 * fl, -0.21 * fl), rot=(-6 * inv - 88 * fl + 6 * b, 0, 200 * tw * (1 - 0.0))), 'hub': P(rot=(-10 * (1 - fl), 0, 0)), 'boot': P(rot=(0, 0, 24 * tw)), 'lidL': P(rot=(100 * sh, 0, 0)), 'lidR': P(rot=(100 * sh - 74 * seg(t, 0.8, 0.88), 0, 0))})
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
    m.ell(c + V((0, -0.075, 0.05)), (0.076, 0.092, 0.05), light(col, 0.1), bone, mat='leather', fuse=None); m.ell(c + V((0, 0.03, 0.072)), (0.07, 0.078, 0.066), col, bone, mat='leather', fuse=None, sub=1)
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
    m.bone('body', (0, 0, 0.2)); m.bone('lid', (0, hy - 0.02, Z1 + 0.015), 'body'); m.bone('eyes', (0, -hy + 0.075, Z2 + 0.055), 'lid'); m.bone('lids', (0, 0, Z2), 'eyes'); m.bone('roof', (0, 0, Z1 + 0.15), 'lid'); m.bone('pile', (0, 0, 0.36), 'body')
    TG = [(-0.1, 0.12, 0.47), (-0.1, -0.12, 0.535), (-0.1, -0.36, 0.545), (-0.1, -0.52, 0.45), (-0.09, -0.62, 0.3), (-0.08, -0.72, 0.16), (-0.08, -0.86, 0.1)]
    for i, p in enumerate((TG[0], TG[2], TG[3], TG[4], TG[5])):
        m.bone('tg%d' % i, p, 'tg%d' % (i - 1) if i else 'body')
    m.bone('sl1', (0.44, -0.3, 0.5), 'body'); m.bone('sl2', (0.6, -0.42, 0.32), 'sl1'); m.bone('pull', (-0.5, -hy - 0.03, 0.43), 'body'); m.bone('luggage', (W / 2 + 0.06, 0.02, 0.34), 'body')
    # ---- two leather halves with a lining, piping round every edge
    shell(m, W, D, 0.13, [(0.06, Z0, LED), (0.018, Z0 + 0.012, LED), (0.0, Z0 + 0.05, dark(LE, 0.85)), (0.0, Z0 + 0.14, LE), (0.0, Z1 - 0.045, light(LE, 0.05)), (-0.012, Z1 - 0.03, LED), (-0.012, Z1 - 0.008, LED), (0.02, Z1, LED), (0.055, Z1 - 0.012, LIN), (0.06, Z1 - 0.15, dark(LIN, 0.6))], 'body', 'leather')
    shell(m, W, D, 0.13, [(0.06, Z1 + 0.17, dark(LIN, 0.6)), (0.055, Z1 + 0.042, LIN), (0.02, Z1 + 0.03, LED), (-0.012, Z1 + 0.038, LED), (-0.012, Z1 + 0.06, LED), (0.0, Z1 + 0.075, LE), (0.0, Z2 - 0.055, light(LE, 0.06)), (0.012, Z2 - 0.018, LEL), (0.05, Z2, light(LE, 0.12)), (0.2, Z2 + 0.012, LE)], 'lid', 'leather')
    for sx in (1, -1):
        for sy in (1, -1):         # corner caps and their rivets
            for z, bn, zz in ((Z0 + 0.055, 'body', -1), (Z2 - 0.028, 'lid', 1)):
                c = V((sx * (W / 2 - 0.105), sy * (hy - 0.105), z)); m.ell(c, (0.128, 0.128, 0.088 if zz < 0 else 0.056), LED, bn, mat='leather', fuse=None, sub=2 if sy < 0 else 1)
                m.ball(c + V((sx * 0.055, sy * 0.055, zz * (0.066 if zz < 0 else 0.04))), 0.017, BRASS_, bn, mat='gloss', sub=1)
        # belts over the lid and down the front, brass buckles
        x = sx * 0.33
        m.box((x, 0, Z2 + 0.014), (0.088, D - 0.04, 0.022), LED, 'lid', bevel=0.007, mat='leather'); m.box((x, -hy - 0.004, (Z1 + Z2) / 2 + 0.012), (0.088, 0.024, 0.18), LED, 'lid', bevel=0.007, mat='leather'); m.box((x, hy + 0.004, (Z1 + Z2) / 2 + 0.012), (0.088, 0.024, 0.18), LED, 'lid', bevel=0.007, mat='leather')
        for sy in (1, -1):
            m.box((x, sy * (hy + 0.004), 0.32), (0.088, 0.024, 0.2), LED, 'body', bevel=0.007, mat='leather')
        for (a, b, wd, hh) in ((0, 0.056, 0.13, 0.018), (0, -0.056, 0.13, 0.018), (0.056, 0, 0.018, 0.1), (-0.056, 0, 0.018, 0.1)):
            m.box((x + a, -hy - 0.026, 0.31 + b), (wd, 0.022, hh), BRASS_, 'body', mat='gloss')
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
    N = 28
    for i in range(N):
        for up, bn, z, off in ((1, 'body', Z1 + 0.012, 0.0), (-1, 'lid', Z1 + 0.018, 0.5)):
            if i == N - 1 and off:
                continue
            p, d = along(L[-1] * (0.02 + 0.96 * (i + off) / (N - 1))); o = V((d.y, -d.x, 0)); fr = p.y < -hy + 0.1; big = fr and abs(abs(p.x) - 0.44) < 0.035
            h = 0.17 if big else 0.1 if fr else 0.07; b = 0.021 if not big else 0.032; q = p * 0.985 + o * 0.012 + V((0, 0, z)); c = light(BRASS_, 0.12) if up > 0 else BRASS_
            if fr:
                F = Matrix((d, o, Vector((0, 0, 1)))).transposed(); m.box(q + V((0, 0, up * 0.012)), (b * 1.7, 0.044, 0.03), dark(c, 0.8), bn, rot=F, mat='gloss')
            m.cone(q + V((0, 0, up * (0.02 if fr else 0.0))), q + V((0, 0, up * h)) + o * 0.012, b * 1.12, b * 0.2, light(c, 0.15), bn, n=5 if fr else 4, mat='gloss', cap=False, thr=100)
    m.box((-0.5, -hy + 0.0, Z1 + 0.0), (0.1, 0.075, 0.07), BRASS_, 'body', rot=(0, 0, -30), bevel=0.014, mat='gloss')
    m.torus((-0.515, -hy - 0.045, 0.415), 0.034, 0.011, BRASS_, 'pull', rot=(90, 0, -20), mat='gloss', n=10, m=5); m.fin([(-0.49, -hy - 0.055, 0.39), (-0.54, -hy - 0.045, 0.39), (-0.555, -hy - 0.05, 0.25), (-0.52, -hy - 0.06, 0.225), (-0.485, -hy - 0.065, 0.25)], 0.016, light(BRASS_, 0.1), 'pull', mat='gloss')
    # ---- packed clothes, badly: a shirt, jeans, a jumper, somebody's braces, a rolled pair and one that got away; a throat between them
    DEN = C('#3b62a8'); JUM = C('#1f8f82'); SK, SK2 = C('#7a4ab8'), C('#ffb02a'); BRA = C('#e0452c')
    m.ell((0.0, 0.0, 0.365), (0.46, 0.31, 0.05), C('#180a18'), 'body', fuse=None, mat='cloth', sub=2)
    rumple(m, (0.25, -0.1, 0.385), (0.5, 0.42, 0.17), 'pile', C('#ffffff'), turn=-6, seed=1, k=(1.7, 0.6), nx=8, ny=6, pattern=lambda u, v, c: C('#1c4cb4') if int(u * 8 + 0.5) % 2 else c)
    rumple(m, (-0.36, -0.02, 0.385), (0.34, 0.56, 0.18), 'pile', DEN, turn=5, seed=4, k=(1.3, 1.6), nx=5, ny=8, pattern=lambda u, v, c: C('#a9c4ea') if v < 0.2 else C('#e8902a') if 0.2 < v < 0.3 else C('#d8a04a') if 0.55 < u < 0.65 else c)
    rumple(m, (0.12, 0.23, 0.4), (0.56, 0.24, 0.2), 'pile', JUM, turn=4, seed=7, k=(3.1, 0.5), nx=9, ny=5, pattern=lambda u, v, c: C('#f0d48a') if v > 0.75 or v < 0.25 else c)
    # the shirt's collar, stood up, with two buttons under it
    q0 = V((0.24, -0.09, 0.545)); cl = lambda u, v: q0 + V((math.cos(rad(-62 + 304 * u)) * (0.095 + 0.03 * v), math.sin(rad(-62 + 304 * u)) * (0.075 + 0.03 * v) - (0.055 * v if u in (0.0, 1.0) else 0.0), 0.075 * (1 - (2 * v - 1) ** 2) + 0.03 * (1 - v)))
    surf(m, lambda u, v: cl(1 - u, v), 8, [(0, C('#ffffff')), (0.5, C('#ffffff')), (1.0, SH2)], 'pile', back=dark(SH2, 0.4), thick=0.014, out=lambda p: V((q0.x, q0.y, p.z - 0.03)))
    m.ell(q0 + V((0, 0, 0.015)), (0.085, 0.068, 0.02), C('#1c2a50'), 'pile', fuse=None, mat='cloth', sub=1)
    for k in range(2):
        button(m, q0 + V((0.0, -0.115 - 0.075 * k, 0.02 - 0.012 * k)), (0, -0.35, 1), 0.026, TIE2, 'pile', k=8)
    # braces, with a brass clip
    ba = curve([(-0.2, 0.26, 0.5), (-0.3, 0.12, 0.62), (-0.24, -0.06, 0.6), (-0.3, -0.24, 0.585), (-0.26, -0.33, 0.52)])
    surf(m, lambda u, v: ba(v) + V(((u - 0.5) * 0.062, 0, 0.012 * math.sin(v * 17))), 2, [(k / 9, BRA if k % 2 else dark(BRA, 0.75)) for k in range(10)], 'pile', back=0.5, thick=0.014, out=lambda p: p - V((0, 0, 1)), shade=lambda u, v, c: TIE2 if u == 0.5 else c); m.box(ba(0.97), (0.075, 0.03, 0.05), BRASS_, 'pile', rot=(30, 0, 0), bevel=0.006, mat='gloss')
    # a rolled pair: cuff turned over, the roll showing at the end
    rp = curve([(0.4, 0.04, 0.55), (0.42, 0.12, 0.575), (0.42, 0.21, 0.565)]); surf(m, tubef(rp, lambda v: track([0, 0.1, 0.7, 0.74, 1], [0.062, 0.078, 0.076, 0.09, 0.075])(v)), 8, fill(bands([(0, SOCK), (0.3, TIE), (0.42, SOCK), (0.56, TIE), (0.68, CRE)]), 0.3), 'pile', closed=True, out=lambda p: min((rp(k / 6) for k in range(7)), key=lambda q: (q - p).length))
    for k, (r_, c) in enumerate(((0.06, SOCK), (0.042, dark(SOCK, 0.3)), (0.031, SOCK), (0.014, dark(SOCK, 0.3)))):
        disc(m, rp(0), rp(0) - rp(0.1), r_, c, 'pile', k=8, lift=0.004 + 0.004 * k)
    # one sock halfway over the lip, heel and all
    m.bone('sk1', (-0.44, -0.36, 0.5), 'body'); m.bone('sk2', (-0.445, -0.475, 0.32), 'sk1')
    so_ = curve([(-0.4, -0.12, 0.5), (-0.43, -0.32, 0.55), (-0.445, -0.455, 0.47), (-0.445, -0.475, 0.32), (-0.445, -0.485, 0.2), (-0.445, -0.57, 0.155), (-0.44, -0.67, 0.165)]); sr_ = track([0, 0.3, 0.55, 0.7, 0.82, 0.94, 1.0], [0.05, 0.054, 0.056, 0.066, 0.056, 0.05, 0.016])
    surf(m, tubef(so_, sr_), 8, fill(bands([(0, SK), (0.18, SK2), (0.25, SK), (0.33, SK2), (0.4, SK), (0.47, SK2), (0.54, SK), (0.62, SK2), (0.78, SK), (0.9, SK2)]), 0.12), 'sk1', closed=True, w=lambda u, v: {'body': 1.0} if v < 0.27 else {'sk1': 1 - smooth01((v - 0.42) / 0.14), 'sk2': smooth01((v - 0.42) / 0.14)}, out=lambda p: min((so_(k / 12) for k in range(13)), key=lambda q: (q - p).length))
    m.ell((-0.09, 0.2, 0.545), (0.2, 0.07, 0.15), C('#12040e'), 'body', fuse=None, mat='cloth', sub=2, rot=(-18, 0, 0))
    q = m.torus((-0.09, 0.035, 0.565), 0.165, 0.036, C('#7a1838'), 'body', rot=(72, 0, 0), mat='cloth', n=15, m=4); q['vc'] = [mix(C('#ff4a78'), C('#8a1434'), smooth01((math.hypot(p.x + 0.09, p.z - 0.565) - 0.125) / 0.085)) for p in q['v']]      # a gullet of felt, lit from inside
    for i, p in enumerate(q['v']):          # gathered like a stocking top: no two pleats alike
        g = math.atan2(p.z - 0.565, p.x + 0.09); pl = math.cos(5 * g + 0.6 * math.sin(2 * g)); k_ = 1 + 0.05 * pl + 0.09 * math.sin(3 * g + 1) + 0.05 * math.sin(2 * g + 4); q['v'][i] = V((-0.09 + (p.x + 0.09) * k_, p.y - 0.022 * pl, 0.565 + (p.z - 0.565) * k_)); q['vc'][i] = dark(q['vc'][i], lerp(0.5, 1.0, smooth01(pl + 0.5)))
    TH = V((-0.09, 0.012, 0.565)); TX = V((0, -1, 0.3)).normalized(); q = m.lathe([(0.152, 0.012), (0.126, -0.028), (0.092, -0.06), (0.05, -0.082), (0, -0.09)], C('#ff4a80'), 'body', base=TH, axis=TX, n=14, mat='fire', thr=180); tr_ = track([0, 0.028, 0.06, 0.095, 0.128, 0.155], [0, 1, 2, 3, 4, 5]); TC = [C('#ffb0c0'), C('#ff5a8c'), C('#d01c54'), C('#7c0e34'), C('#4e0a22'), C('#3a081a')]
    q['vc'] = [(lambda r: mix(TC[min(4, int(r))], TC[min(5, int(r) + 1)], r - int(r)))(tr_((p - TH - TX * (p - TH).dot(TX)).length)) for p in q['v']]; q['vc'] = [dark(c, 0.55) if 0.04 < (p - TH - TX * (p - TH).dot(TX)).length and int(round((math.atan2(p.z - TH.z, p.x - TH.x) / math.tau) * 14)) % 2 else c for c, p in zip(q['vc'], q['v'])]      # a real hole: a small hot coal at the bottom, felt walls that take its light and lose it
    # ---- the roof of its mouth: quilted silk buttoned into the lid, warm at the hinge where the throat lights it, and an elastic pocket gathered across it
    i6 = lambda u, v: int(round(u * 10)) % 2 + int(round(v * 6)) % 2          # 2 the middle of a puff, 1 its seam, 0 the button
    surf(m, lambda u, v: V(((u - 0.5) * (W - 0.15), lerp(hy - 0.08, -hy + 0.08, v), Z1 + (0.158, 0.146, 0.108)[i6(u, v)])), 10, [(k / 6, mix(C('#ff8aa8'), C('#c0203c'), smooth01(k / 4.2))) for k in range(7)], 'lid', out=lambda p: p + V((0, 0, 1)), shade=lambda u, v, c: (dark(c, 0.4), dark(c, 0.72), light(c, 0.12))[i6(u, v)], thr=80); m.pieces[-1]['bone'] = 'roof'
    surf(m, lambda u, v: V(((u - 0.5) * (W - 0.17), -hy + lerp(0.3, 0.15, v), Z1 + 0.098 + 0.016 * (int(round(u * 14)) % 2) - 0.012 * math.sin(math.pi * u))), 14, [(0, C('#ffd06a')), (0.5, C('#e8804a')), (1, C('#ffd06a'))], 'lid', out=lambda p: p + V((0, 0, 1)), shade=lambda u, v, c: dark(c, 0.55) if int(round(u * 14)) % 2 else c, thr=60); m.pieces[-1]['bone'] = 'roof'; m.ao_free = {'roof': 0.95}      # the lining is only dark while the lid is shut
    for pc in m.pieces:          # its light falls on the washing round it
        if pc['bone'] == 'pile' and pc['mat'] == 'cloth':
            pc['vc'] = [mix(c, C('#ff2a5c'), 0.95 * smooth01((1.0 - math.hypot((p.x + 0.09) / 0.33, (p.y - 0.0) / 0.34, (p.z - 0.52) / 0.3)) * 1.6)) for p, c in zip(pc['v'], pc.get('vc') or [pc['col']] * len(pc['v']))]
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
        a0 = len(m.pieces); m.orb(c, r_, (sx * 0.08, -1, 0.06), 'eyes', iris='#ffcf2a', white=C('#fff3d2'), pupil=0.42, iris_r=0.82, glow=True, slit=0.45, lid=LE, lid_open=30 if sx > 0 else 42, lid_tilt=20, lidbone='lids', n=16, lid_mat='leather', low=-50, hood=True)
        for pc in m.pieces[a0:]:         # the edge of the lid stands a centimetre in front of the eye; sunk into it, the facets chip the iris
            if pc['bone'] == 'lids':
                pc['v'] = [c + (p - c).normalized() * (r_ + 0.012) if (p - c).length < r_ else p for p in pc['v']]
        ed = V((sx * 0.08, -1, 0.06)).normalized(); es = ed.cross(V((0, 0, 1))).normalized(); eu = es.cross(ed); ring = [c + ed * (r_ * 1.004 * math.cos(q)) + (es * math.cos(math.tau * k / 16) + eu * math.sin(math.tau * k / 16)) * r_ * 1.004 * math.sin(q) for q in (0.74, 0.85) for k in range(16)]; f = [(k, (k + 1) % 16, 16 + (k + 1) % 16, 16 + k) for k in range(16)]
        m.mesh(ring, f if (ring[1] - ring[0]).cross(ring[17] - ring[0]).dot(ed) > 0 else [tuple(reversed(q)) for q in f], C('#8a3a08'), 'eyes', 'gloss', 180, tint=0.0)
    m.box((0, -hy - 0.008, Z2 - 0.09), (0.15, 0.03, 0.11), BRASS_, 'lid', bevel=0.012, mat='gloss'); m.lathe([(0.022, 0), (0, 0.001)], INK_, 'lid', base=(0, -hy - 0.0245, Z2 - 0.075), axis=(0, -1, 0), n=10, mat='gloss'); m.box((0, -hy - 0.024, Z2 - 0.107), (0.014, 0.006, 0.05), INK_, 'lid', mat='gloss')
    # ---- the lid as a career: stickers, and LOST in tape
    top = lambda x, y: V((x, y, Z2 + 0.0155 - 0.003))
    up = (0, 1, 0); n = (0, 0, 1)
    disc(m, top(0.13, 0.16), n, 0.105, [IVORY] + [mix(IVORY, C('#8a5a2c'), 0.8 * smooth01(math.cos(math.tau * i / 16 - 0.7) * 1.3)) for i in range(16)], 'lid', 'paper', 16, up=up); disc(m, top(0.13, 0.16), n, 0.093, [C('#2fa8d8')] + [mix(C('#2fa8d8'), C('#9a7a58'), 0.85 * smooth01(math.cos(math.tau * i / 16 - 0.7) * 1.3)) for i in range(16)], 'lid', 'paper', 16, up=up, lift=0.007); disc(m, top(0.155, 0.185), n, 0.034, TIE2, 'lid', 'paper', 9, up=up, lift=0.01); poly(m, top(0.13, 0.11), n, up, [(-0.076, 0), (0.0, -0.043), (0.076, 0), (0.0, 0.03)], C('#3aa04a'), 'lid', 'paper', 0.012)
    poly(m, top(-0.13, 0.2), n, (0.25, 1, 0), [(-0.12, -0.06), (0.12, -0.06), (0.12, 0.06), (-0.12, 0.06)], [TIE, dark(TIE, 0.75), C('#7a4a34'), TIE], 'lid', 'paper'); poly(m, top(-0.13, 0.2), n, (0.25, 1, 0), [(-0.12, -0.018), (0.12, -0.018), (0.12, 0.018), (-0.12, 0.018)], [IVORY, C('#b89a78'), C('#a08060'), IVORY], 'lid', 'paper', 0.008)
    for sx in (1, -1):               # a heart on the end
        poly(m, (0.0, hy + 0.002, Z2 - 0.09), (0, 1, 0), (0, 0, 1), [(0, -0.07), (sx * 0.07, 0.01), (sx * 0.055, 0.045), (sx * 0.025, 0.05), (0, 0.025)], C('#ff6aa0'), 'lid', 'paper')
    lab = [(-0.265, -0.085), (-0.1, -0.08), (0.12, -0.092), (0.24, -0.088), (0.262, -0.06), (0.268, 0.088), (0.1, 0.081), (-0.08, 0.088), (-0.26, 0.078)]; nl = len(lab)      # a paper label that has been through the hold: browned and rubbed at the edges, a corner gone
    m.mesh([top(x, -0.04 + y) + V((0, 0, 0.005)) for x, y in lab] + [top(x * 0.93, -0.04 + y * 0.8) + V((0, 0, 0.005)) for x, y in lab], [(i, (i + 1) % nl, nl + (i + 1) % nl, nl + i) for i in range(nl)] + [tuple(range(nl, 2 * nl))], [dark(C('#8a5a20'), 0.7 + 0.5 * ((i * 0.618) % 1)) for i in range(nl)] + [mix(TIE2, C('#b8802a'), 0.55 * ((i * 0.37) % 1)) for i in range(nl)], 'lid', 'paper', 80)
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
        m.ctube([(x, y, 0.26), (x + sx * 0.04, y - 0.03, 0.165), (x + sx * 0.03, y - 0.01, 0.1)], [0.085, 0.082, 0.09], [dark(c, 0.8), c, light(c, 0.12)], bones=[nm, nm + '2', nm + '3'], n=8, sub=2, mat='cloth', ridge=lambda u: 1 + 0.06 * math.sin(u * 26)); shoe(m, (x + sx * 0.03, y - 0.02, 0.0), nm + '3', col, sole, kind, sx)
    # ---------------------------------------------------------------- motion
    for i, (a, f) in enumerate(((TG[3], 3.4), (TG[4], 3.0), (TG[5], 2.7), (TG[6], 2.4)), 1):
        m.spring('tg%d' % i, a, f=f, damp=0.24, limit=34)
    m.spring('sl1', (0.62, -0.44, 0.35), f=2.4, damp=0.25, limit=40); m.spring('sl2', (0.6, -0.55, 0.1), f=2.0, damp=0.2, limit=55); m.spring('sk1', (-0.445, -0.475, 0.32), f=2.5, damp=0.28, limit=28); m.spring('sk2', (-0.445, -0.6, 0.16), f=2.1, damp=0.2, limit=45); m.spring('pull', (-0.52, -hy - 0.06, 0.24), f=3.0, damp=0.12, limit=70); m.spring('luggage', (W / 2 + 0.1, 0.03, 0.12), f=2.4, damp=0.15, limit=60)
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
        return merge(lid(26 + 62 * w - 14 * k + 14 * b2), {'body': P(loc=(0, 0.14 * w - 0.4 * k, 0.1 * w + 0.03 * k), rot=(-26 * w + 14 * k, 0, 0)), 'tg0': P(loc=(0, 0.05 * w - 0.02 * k, 0)), 'tg1': P(rot=(-46 * w - 10 * k, 0, 16 * w)), 'tg2': P(rot=(-44 * w + 14 * k, 0, 0)), 'tg3': P(rot=(-30 * w, 0, 0)), 'eyes': P(rot=(30 * w - 20 * k, 0, 0)), 'lids': P(rot=(-10 * w + 6 * k, 0, 0)), 'pile': P(s=(1, 1, 1 + 0.25 * w))},
                     {'#legFL': P(loc=(0, -0.3 * k, 0.2 * w), rot=(-20 * w, 0, 0)), '#legFR': P(loc=(0, -0.26 * k, 0.15 * w), rot=(-20 * w, 0, 0)), '#legBL': P(loc=(0, -0.12 * k, 0)), '#legBR': P(loc=(0, -0.12 * k, 0))})
    m.clip('attack', 0.62, attack, False)

    def hit(t):
        k = snap(t, 0.0, 0.16) * (1 - seg(t, 0.34, 1.0)); r = math.sin(t * 30) * (1 - t) * 0.5
        return merge(lid(26 - 24 * k + 8 * abs(r)), gulp(0.55 * k), {'body': P(loc=(0.03 * k, 0.1 * k, -0.03 * k), rot=(-10 * k, 8 * k + 3 * r, 8 * k)), 'lids': P(rot=(92 * k, 0, 0))})
    m.clip('hit', 0.36, hit, False)

    def death(t):           # bursts open like luggage always does, clothes up, lid flat back, eyes shut
        c = bump(t, 0.0, 0.12, 0.24); op = snap(t, 0.2, 0.36); dr = seg(t, 0.32, 0.5); b = bump(t, 0.5, 0.57, 0.68); up_ = bump(t, 0.2, 0.36, 0.62)
        p = merge(lid(26 - 24 * c + 128 * op - 10 * b), {'body': P(loc=(0, 0, 0.05 * up_ - 0.185 * dr + 0.02 * b), rot=(-3 * up_, 4 * c, 6 * dr)), 'pile': P(loc=(0, -0.03 * dr, 0.2 * up_ + 0.02 * dr), rot=(0, 0, 14 * dr), s=(1 + 0.1 * dr, 1 + 0.12 * dr, 1 + 0.45 * up_)), 'lids': P(rot=(98 * seg(t, 0.4, 0.6), 0, 0)), 'tg1': P(rot=(-60 * up_, 0, 20 * dr)), 'tg2': P(rot=(-50 * up_, 0, 0)), 'tg3': P(rot=(10 * dr, 0, 25 * dr)), 'sl1': P(rot=(-70 * up_, 0, 20 * dr)), 'sk1': P(rot=(-50 * up_, 0, -14 * dr))})
        for nm, sx, y, *_ in KIT:
            q = seg(t, 0.32, 0.52); p['#' + nm] = P(loc=(sx * 0.2 * q, (-0.1 if y < 0 else 0.1) * q, 0.02 * up_), rot=(0, 0, sx * 38 * q))
        return p
    m.clip('death', 1.15, death, False)


# ------------------------------------------------------------------ mon_dust_bunnies
# Everything that ever came out of a dryer filter, breeding under a shelf. One of them has been at it for years.

from monlib_a import SURF
SURF['lint'] = ('aotd_lint', 0.95, 0.0, False)       # js/boss-skins.js: matted fibres and a loose fringe


@beast('mon_dust_bunnies', tris=8900, size=0.95)
def mon_dust_bunnies(m):
    LINT = C('#d9cbe0'); MAW = C('#1c0820'); HOT = C('#ff4a9a'); PINK = C('#ee7fa6'); SHEET = C('#dff0ee'); BURN = C('#7a4320'); CHAR = C('#2c1610')
    TONES = [C('#74698a'), C('#2a5c9c'), C('#b24a26'), C('#3f7a3c')]; BT = [('#e8281e', '#ffc81f'), ('#ffb81f', '#f4efe0'), ('#36b0c8', '#ffe06a'), ('#f05a90', '#f4efe0')]
    m.ao = 0.6; m.noise = 0.05; m.hue_noise = 0.03; m.coat_tris = 0; m.wsmooth = 5
    LAY = [(0.0, 0.06, 1.3, 0), (0.76, -0.3, 0.66, 14), (-0.76, -0.12, 0.6, -12), (0.62, 0.68, 0.56, 8)]; NB = len(LAY)
    for i, (x, y, s, yaw) in enumerate(LAY):
        lead = i == 0; Q = Matrix.Rotation(rad(yaw), 3, 'Z'); O = V((x, y, 0)); at = lambda a, b, c: O + Q @ (V((a, b, c)) * s); D_ = lambda a, b, c: Q @ V((a, b, c)); t = TONES[i]; g = 'b%d' % i; pale = LINT if lead else light(t, 0.5)
        b, h, eL, eR, ft = ['%s%d' % (n, i) for n in ('b', 'h', 'eL', 'eR', 'ft')]
        m.bone(b, at(0, 0, 0.12)); m.bone(h, at(0, -0.06, 0.3), b); m.bone(eL, at(0.1, -0.03, 0.52), h); m.bone(eR, at(-0.1, -0.03, 0.52), h); m.bone(ft, at(0, 0, 0.03))
        if lead:
            m.bone('eL0t', at(0.2, 0.0, 0.76), eL); m.bone('eR0t', at(-0.22, 0.0, 0.74), eR); m.bone('maw', at(0, -0.3, 0.3), h)
        m.fuse_tris[g] = 1180 if lead else 430; m.voxels[g] = 0.02 * s
        # one fat ball of lint; the face is just where it is looking from
        m.ell(at(0, 0.05, 0.27), (0.3 * s, 0.3 * s, 0.25 * s), t, b, rot=(0, 0, yaw), fuse=g, mat='lint', sub=3); m.ell(at(0, -0.1, 0.38), (0.235 * s, 0.215 * s, 0.195 * s), t, h, rot=(0, 0, yaw), fuse=g, mat='lint', sub=3)
        m.ell(at(0, -0.17, 0.17), (0.2 * s, 0.14 * s, 0.13 * s), pale, b, rot=(0, 0, yaw), fuse=g, mat='lint')
        for sx in (1, -1):
            m.ell(at(sx * 0.115, -0.24, 0.285), (0.1 * s, 0.085 * s, 0.075 * s), pale, h, fuse=g, mat='lint'); m.ell(at(sx * 0.15, -0.17, 0.05), (0.09 * s, 0.15 * s, 0.055 * s), pale if lead else dark(t, 0.8), ft, fuse=g, mat='lint', rot=(0, 0, yaw + sx * 10)); m.ell(at(sx * 0.24, 0.12, 0.12), (0.1 * s, 0.16 * s, 0.12 * s), t, b, fuse=g, mat='lint')
        for k in range(15 if lead else 7):           # it was never one ball: wads of it, rolled together
            az, el = 2.39996 * k + i, -0.25 + 1.0 * ((k * 0.618) % 1); d = V((math.cos(el) * math.sin(az), math.cos(el) * math.cos(az), math.sin(el)))
            if d.y > -0.35:
                q_ = (0.085 + 0.035 * ((k * 0.37) % 1)) * s; m.ell(at(d.x * 0.255, 0.05 + d.y * 0.255, 0.27 + d.z * 0.215), (q_, q_, q_ * 0.85), light(t, 0.1 * (k % 3)), b, fuse=g, mat='lint')
        if not lead:
            m.ball(at(0, 0.36, 0.25), 0.12 * s, pale, b, mat='lint', fuse=g)
        m.paint(at(0, 0.1, 0), (0.6 * s, 0.6 * s, 0.12 * s), dark(t, 0.55), 0.6)
        # ears: one cupped, tapered sheet each, thick at the rim and pink inside; the off one flops over in a curve
        for sx, e in ((1, eL), (-1, eR)):
            flop = sx < 0; tp = e + 't' if lead else e; W = 0.098 * (1.0 if lead else 1.08)
            pts = [(0.085, -0.03, 0.5), (0.145, -0.02, 0.62), (0.215, 0.0, 0.76), (0.29, 0.005, 0.89), (0.36, -0.005, 1.01)] if not flop else [(0.085, -0.03, 0.5), (0.13, -0.018, 0.615), (0.195, -0.008, 0.715), (0.285, -0.016, 0.765), (0.375, -0.045, 0.735), (0.43, -0.08, 0.65), (0.445, -0.1, 0.56)]
            ax = curve([at(sx * a, b_, c_) for a, b_, c_ in pts]); wd = track([0, 0.3, 0.62, 0.86, 1.0], [0.5, 0.88, 1.0, 0.8, 0.3])

            def ear(u, v, ax=ax, wd=wd, W=W, s=s, D_=D_):
                p = ax(v); tt = (ax(min(1, v + 0.03)) - ax(max(0, v - 0.03))).normalized(); fr = D_(0, -1, 0.1); fr = (fr - tt * fr.dot(tt)).normalized(); sd = tt.cross(fr); f = (u - 0.5) * 2.5; w = W * s * wd(v)
                return p + sd * (math.sin(f) * w) + fr * ((1 - math.cos(f)) * w * 0.95)
            nu = 8 if lead else 5; nr = (13 if flop else 9) if lead else 7; rows = [(k / nr, light(t, 0.03 + 0.24 * k / nr)) for k in range(nr + 1)]
            pk = lambda u, v, t=t: mix(PINK, dark(PINK, 0.42), smooth01(1 - v * 2.4)) if 0.1 < u < 0.9 and v < 0.95 else light(t, 0.22)
            c0 = lambda p, ax=ax: min((ax(k / 8) for k in range(9)), key=lambda q: (q - p).length) + D_(0, -0.3, 0)
            surf(m, ear, nu, rows, e, mat='lint', back=pk, thick=0.034 * s, out=c0, thr=60, w=(lambda u, v, e=e, tp=tp: {e: 1 - smooth01((v - 0.28) / 0.36), tp: smooth01((v - 0.28) / 0.36)}) if lead else None)
            tpv = ear(0.5, 0.97); q_ = 0.03 * s; m.ell(tpv, (q_ * 1.25, q_, q_ * 1.1), light(t, 0.27), tp, mat='lint', fuse=None, sub=2 if lead else 1); m.ell(ax(0.0) + D_(0, 0.02, 0.0) * s, (0.085 * s, 0.07 * s, 0.05 * s), light(t, 0.04), h, mat='lint', fuse=g)      # rounded off at the tip, and rooted in a wad
        # button eyes under a scowl, buck teeth of somebody's crockery
        for sx, r_, c in ((1, 0.108, BT[i][0]), (-1, 0.086, BT[i][1])):
            n = D_(sx * 0.34, -1, 0.22); eb = h
            if lead and sx > 0:          # sewn on by one long thread; it comes out with it
                EB, EN = at(0.108, -0.288, 0.43), n.normalized(); m.bone('btn', EB, h); eb = 'btn'; tc = m.ctube([EB - EN * 0.03, EB - EN * 0.02, EB - EN * 0.01, EB], 0.009, C('#ffe27a'), h, n=4, sub=2, mat='cloth', caps=False); hh = len(tc['v']); tc['w'] = [{h: 1 - i / (hh - 1), 'btn': i / (hh - 1)} for i in range(hh)]; disc(m, EB - EN * 0.012, EN, 0.07 * s, MAW, h, k=9)
            button(m, at(sx * 0.108, -0.288, 0.43), n, r_ * s, C(c), eb, thread=INK_ if C(c)[1] > 0.3 else C('#ffe27a'), k=14 if lead else 9)
            zb = 0.0 if sx > 0 else -0.018; m.ctube([at(sx * bx_, by_, bz_ + zb) for bx_, by_, bz_ in ((0.204, -0.236, 0.49), (0.158, -0.3, 0.507), (0.088, -0.33, 0.496), (0.016, -0.342, 0.463))], [0.014 * s, 0.031 * s, 0.035 * s, 0.018 * s], [light(dark(t, 0.5), 0.05), dark(t, 0.42), dark(t, 0.38), dark(t, 0.36)], h, n=6, sub=2, mat='cloth', tint=None, squash=(0.6, 1.0))      # it lies along the button's rim and runs back into the forehead
        m.ell(at(0, -0.352 if lead else -0.325, 0.352 if lead else 0.345), (0.036 * s, 0.026 * s, 0.026 * s), HOT, h, mat='lint', fuse=None, sub=1)
        for sx in (1, -1):
            m.box(at(sx * 0.031, -0.352 if lead else -0.338, 0.262), (0.056 * s, 0.026 * s, 0.1 * s), IVORY, h, rot=(7, 0, yaw + sx * 3), bevel=0.008 * s, mat='gloss')
        if not lead:
            m.ell(at(0, -0.305, 0.262), (0.075 * s, 0.03 * s, 0.045 * s), MAW, h, mat='cloth', fuse=None, sub=1, rot=(0, 0, yaw))
    lp = lambda a, b, c: V((LAY[0][0], LAY[0][1], 0)) + V((a, b, c)) * LAY[0][2]
    # ---- the big one's mouth: a slit until it means it
    s = LAY[0][2]; GU = C('#a02a5c')
    def lip(u, v):              # out of the face, over a torn edge of lint, and down the throat: a real hole, black at the back
        a = math.tau * u; j = 0.9 + 0.12 * math.sin(3 * a + 0.7) + 0.08 * math.sin(7 * a + 2); r, y = ((0.168 * (0.94 + 0.06 * j), -0.29), (0.15 * j ** 0.6, -0.338), (0.124 * j ** 0.5, -0.352), (0.104, -0.338), (0.082, -0.322), (0.0, -0.318))[int(round(v * 5))]
        return lp(math.cos(a) * r * 1.05, y, 0.245 + math.sin(a) * r)
    surf(m, lip, 18, [(0, TONES[0]), (0.2, light(TONES[0], 0.14)), (0.4, mix(TONES[0], GU, 0.5))], 'maw', closed=True, mat='lint', out=lp(0, -0.27, 0.245), shade=lambda u, v, c: dark(c, 0.86 + 0.2 * math.sin(u * 43)), thr=180)
    surf(m, lip, 18, [(0.4, mix(TONES[0], GU, 0.75)), (0.6, dark(GU, 0.5)), (0.8, C('#1c0414')), (1.0, C('#050106'))], 'maw', closed=True, mat='cloth', out=lp(0, 3, 0.245), thr=180)
    def tong(u, v):             # one flat lobe, creased down the middle, lolling over the lip
        q = u * 2 - 1; w = (0.05 + 0.022 * math.sin(math.pi * min(1, v * 1.1))) * math.sqrt(max(0.0, 1 - max(0.0, (v - 0.55) / 0.45) ** 2.4)); return lp(q * w, -0.33 - 0.052 * math.sin(v * 2.2) - 0.016 * (1 - q * q) + 0.012 * max(0.0, 1 - abs(q) * 2.4) * (1 - v * 0.6), 0.268 - 0.13 * v ** 1.25)
    surf(m, tong, 6, [(0, C('#4a0820')), (0.25, C('#b01a50')), (0.5, C('#f03c84')), (0.75, C('#ff6aa2')), (0.92, C('#ff9cc0')), (1.0, C('#ff9cc0'))], 'maw', mat='gloss', out=lp(0, 0, 0.2), shade=lambda u, v, c: dark(c, 0.45) if abs(u - 0.5) < 0.05 and v < 0.85 else c, thr=180)
    for k in range(5):           # what it has instead of bottom teeth
        a = rad((206, 233, 262, 297, 331)[k]); L_ = (0.062, 0.04, 0.05, 0.034, 0.07)[k]; o = lp(math.cos(a) * 0.118, -0.35, 0.245 + math.sin(a) * 0.112); c = V((-math.cos(a) * 0.35, -0.3, 1)).normalized()      # odd teeth off a coat zip, set in the lower lip
        m.lathe([(0.021 * s, 0), (0.017 * s, L_ * 0.45 * s), (0.02 * s, L_ * 0.7 * s), (0.009 * s, L_ * s), (0, L_ * s)], BRASS_ if k % 2 else light(STEEL_, 0.35), 'maw', base=o - c * 0.012, axis=c, n=6, mat='gloss', thr=40)
    # ---- a scorched dryer sheet for a cape, with the iron still on it in spirit
    for k, (hd, par) in enumerate(((lp(0, 0.16, 0.5), 'b0'), (lp(0, 0.38, 0.32), 'cp0'))):
        m.bone('cp%d' % k, hd, par)
    cx = curve([lp(0, 0.06, 0.595), lp(0, 0.21, 0.55), lp(0, 0.365, 0.41), lp(0, 0.45, 0.24), lp(0, 0.56, 0.1)]); cwd = track([0, 0.3, 1.0], [0.15, 0.27, 0.36])

    def cape(u, v):
        q = (u - 0.5) * 2; jag = (0.045, -0.05, 0.03, -0.02, 0.05, -0.06, 0.02, -0.03, 0.04)[int(round(u * 8))] if v > 0.98 else 0.0; p = cx(min(1.0, max(0.0, v + jag))); n = V((0, 1, 0.5)).normalized()
        return p + V((q * cwd(v) * s, 0, 0)) - n * (q * q * 0.13 * s * (1 - 0.35 * v)) + n * 0.022 * math.sin(q * 7 + v * 5) * v

    def burnt(u, v, c):          # brown at the edges
        e = max(smooth01((v - 0.84) / 0.16), smooth01((abs(u - 0.5) - 0.42) / 0.08) * 0.5); return mix(c, CHAR if v > 0.99 else BURN, e)
    cpw = lambda u, v: {'b0': 1 - smooth01(v / 0.25), 'cp0': smooth01(v / 0.25) * (1 - smooth01((v - 0.45) / 0.3)), 'cp1': smooth01((v - 0.45) / 0.3)}
    # ... and the sole of an iron, point up, burnt right through the middle of it
    IR = [(0.0, 0.19), (0.1, 0.3), (0.19, 0.44), (0.235, 0.6), (0.235, 0.74), (0.12, 0.765), (0.0, 0.77)]; IR = IR + [(-a, b) for a, b in IR[-2:0:-1]]
    for k_, c1, c2, l in ((1.0, C('#b5743a'), C('#c98a4a'), 0.016), (0.8, C('#3a1a0e'), C('#6a3518'), 0.022)):
        vs, ws = [], []
        for q in (0.0, 0.55, 1.0):
            for a, b in (IR if q else [(0.0, 0.5)]):
                a, b = a * q * k_, 0.52 + (b - 0.52) * q * k_; e = cape(0.5 + a, b); nn = (cape(0.5 + a + 0.02, b) - e).cross(cape(0.5 + a, b + 0.02) - e).normalized(); vs.append(e + nn * l * (1 if nn.y > 0 else -1)); ws.append(cpw(0.5 + a, b))
        n = len(IR); fs_ = [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)] + [(1 + i, 1 + n + i, 1 + n + (i + 1) % n, 1 + (i + 1) % n) for i in range(n)]
        if (vs[fs_[0][1]] - vs[0]).cross(vs[fs_[0][2]] - vs[0]).y < 0:
            fs_ = [tuple(reversed(q)) for q in fs_]
        m.mesh(vs, fs_, [c2] * (n + 1) + [c1] * n, 'cp0', 'cloth', 180, w=ws)
    surf(m, cape, 8, [(k / 8, SHEET) for k in range(9)], 'cp0', mat='cloth', back=lambda u, v: dark(burnt(u, v, SHEET), 0.7), thick=0.018, out=lambda p: p - V((0, 1, 0.8)), shade=burnt, w=cpw)
    m.spring('cp0', lp(0, 0.38, 0.32), f=3.2, damp=0.4, limit=7); m.spring('cp1', lp(0, 0.54, 0.1), f=2.6, damp=0.3, limit=24)
    for sx in (1, -1):           # tied on under the chin
        m.ctube([cape(0.5 + sx * 0.49, 0.02), lp(sx * 0.27, -0.0, 0.46), lp(sx * 0.27, -0.12, 0.27), lp(sx * 0.17, -0.27, 0.15), lp(0, -0.325, 0.135)], [0.045, 0.036, 0.03, 0.028, 0.02], C('#a8dcd8'), 'b0', n=5, sub=2, mat='cloth', squash=(1, 0.6)); m.fin([lp(0, -0.33, 0.135), lp(sx * 0.1, -0.35, 0.175), lp(sx * 0.12, -0.35, 0.1)], 0.02, C('#a8dcd8'), 'b0', mat='cloth')
    # ---- loose threads lie along the lint and let go at the end; two keepsakes on the small ones
    def thread(i, col, bone, dirs, end):
        x, y, s_, yaw = LAY[i]; Q = Matrix.Rotation(rad(yaw), 3, 'Z'); pts = []
        for az, el in dirs:
            d = Q @ V((math.cos(rad(el)) * math.sin(rad(az)), -math.cos(rad(el)) * math.cos(rad(az)), math.sin(rad(el)))); pts.append(V((x, y, 0)) + Q @ V((0, 0.05 * s_, 0.27 * s_)) + V((d.x * 0.325, d.y * 0.325, d.z * 0.275)) * s_)
        m.ctube(pts + [pts[-1] + (Q @ V(end))], 0.011, col, bone, n=4, sub=3, mat='cloth', caps=False)
    thread(0, C('#ff8a2a'), 'b0', ((70, -12), (88, 8), (104, 2), (118, 20)), (0.05, 0.03, 0.04)); thread(0, C('#3ac0a0'), 'b0', ((-66, 14), (-84, -4), (-100, 10), (-116, 0)), (-0.05, 0.03, 0.03)); thread(3, C('#ffd24a'), 'b3', ((60, 10), (85, 28), (110, 14)), (0.03, 0.03, 0.02))
    a = lambda i, p: V((LAY[i][0], LAY[i][1], 0)) + Matrix.Rotation(rad(LAY[i][3]), 3, 'Z') @ (V(p) * LAY[i][2])
    claimtag(m, a(1, (0.1, 0.16, 0.5)), 'b1', 0.95, d=(0.55, 0.6, -0.2), n=(0, 0.2, 1), string=0.03)
    # what the lint has picked up on its way: a receipt, a price, a hair grip
    def on(az, el, h=0.0):
        d = V((math.cos(rad(el)) * math.sin(rad(az)), -math.cos(rad(el)) * math.cos(rad(az)), math.sin(rad(el)))); return V((0, 0.06, 0)) + V((0, 0.05, 0.27)) * 1.3 + V((d.x * (0.335 + h), d.y * (0.335 + h), d.z * (0.29 + h))) * 1.3, d.normalized()
    RC = lambda u, v: on(-78 + 24 * (u - 0.5) + 10 * v, 44 - 62 * v, 0.03 + 0.05 * abs(math.sin(v * 5.5)) * v)[0]
    surf(m, RC, 2, [(k / 6, C('#f6f1e4') if k < 6 else C('#cfc6b0')) for k in range(7)], 'b0', mat='paper', back=0.75, thick=0.01, out=V((0, 0.1, 0.35)))
    for k in range(5):
        v = 0.14 + 0.15 * k; q = [RC(a, b) + on(-78, 44 - 62 * v)[1] * 0.012 for a, b in ((0.14, v), (0.86 if k % 2 else 0.6, v), (0.86 if k % 2 else 0.6, v + 0.055), (0.14, v + 0.055))]; f = [(0, 1, 2, 3)] if (q[1] - q[0]).cross(q[2] - q[0]).dot(on(-78, 20)[1]) > 0 else [(3, 2, 1, 0)]; m.mesh(q, f, STAMP if k == 4 else INK_, 'b0', 'paper', 80)
    p, d = on(68, 26, 0.035); poly(m, p, d, (0.25, 0, 1), [(-0.085, -0.05), (0.085, -0.05), (0.085, 0.05), (-0.085, 0.05)], C('#ff8a1e'), 'b0', 'paper'); poly(m, p, d, (0.25, 0, 1), [(-0.07, -0.036), (0.07, -0.036), (0.07, 0.022), (-0.07, 0.022)], IVORY, 'b0', 'paper', 0.008)
    for x0, x1, y0, y1 in ((-0.045, -0.03, -0.028, 0.014), (-0.012, 0.012, 0.002, 0.014), (-0.012, 0.012, -0.028, -0.016), (0.03, 0.054, 0.002, 0.014), (0.03, 0.042, -0.028, 0.004)):
        poly(m, p, d, (0.25, 0, 1), [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], INK_, 'b0', 'paper', 0.012)
    HG = lp(-0.01, -0.12, 0.585); m.ctube([HG + V((-0.14, 0.03, -0.012)), HG + V((-0.05, 0.0, 0.016)), HG + V((0.06, -0.02, 0.012)), HG + V((0.11, -0.03, 0.002)), HG + V((0.115, -0.065, 0.0)), HG + V((0.05, -0.06, 0.012)), HG + V((-0.0, -0.05, 0.022)), HG + V((-0.06, -0.045, 0.01)), HG + V((-0.12, -0.02, -0.01))], 0.0085, C('#c8433a'), 'h0', n=5, sub=2, mat='gloss')
    # the rust one wears a striped sock on its good ear
    x, y, s_, yaw = LAY[2]; ax = curve([a(2, p) for p in ((0.16, -0.02, 0.64), (0.215, 0.0, 0.76), (0.29, 0.005, 0.89), (0.38, -0.005, 1.03), (0.5, -0.05, 1.07))]); RD = C('#d8262e')
    surf(m, tubef(ax, lambda v: s_ * (track([0, 0.1, 0.6, 0.85, 1], [0.105, 0.125, 0.115, 0.09, 0.02])(v))), 8, fill(bands([(0, IVORY), (0.16, RD), (0.32, IVORY), (0.46, RD), (0.6, IVORY), (0.74, RD)]), 0.2), 'eL2', closed=True, out=lambda p: min((ax(k / 8) for k in range(9)), key=lambda q: (q - p).length))
    # ---- lint thrown up by a landing: kept inside the big one until it is wanted
    PF = [(0.62, -0.5), (-0.6, -0.55), (0.75, 0.25), (-0.72, 0.3)]
    for k, (px, py) in enumerate(PF):
        c = lp(0, 0, 0.2); m.bone('pf%d' % k, c); m.ell(c, (0.15, 0.14, 0.1), mix(LINT, TONES[0], 0.25), 'pf%d' % k, mat='lint', fuse=None, sub=2 if k < 2 else 1)

    def puff(t, a, y=0.0):       # a = the moment it lands
        g = seg(t, a, a + 0.09); o = 1 - (1 - max(0.0, min(1.0, (t - a) / 0.34))) ** 2; e = 1 - seg(t, a + 0.16, a + 0.38)
        return {'pf%d' % k: P(loc=(px * o, y + py * o, 0.1 * math.sin(math.pi * o) - 0.16 * g), rot=(0, 0, 70 * o * (-1) ** k), s=max(0.02, g * e * (0.8 + 0.6 * o))) for k, (px, py) in enumerate(PF)}
    # ---------------------------------------------------------------- motion
    for e, sx in (('eL0t', 1), ('eR0t', -1)):
        hd = m.bones[e][0]; m.spring(e, hd + V((sx * 0.15, -0.02, 0.3)), f=3.2, damp=0.22, limit=40)
    m.airborne = {'attack', 'hit', 'move'}; SQ = lambda k: P(s=(1 + 0.55 * k, 1 + 0.55 * k, 1 - k)); PH = (0.0, 0.36, 0.72, 0.52)

    def bunny(i, z=0.0, y=0.0, x=0.0, sq=0.0, pitch=0.0, head=0.0, ears=0.0, yaw=0.0, turn=0.0, roll=0.0, feet=None, tall=1.0):
        q = SQ(sq); f = z if feet is None else feet
        return {'b%d' % i: [x, y, z, pitch, roll, yaw, q[6] / tall ** 0.4, q[7] / tall ** 0.4, q[8] * tall], 'h%d' % i: P(rot=(head, 0, turn)), 'eL%d' % i: P(rot=(ears, 0, 0)), 'eR%d' % i: P(rot=(ears, 0, 0)), 'ft%d' % i: P(loc=(x, y, f), rot=(pitch * 0.6, 0, yaw))}
    maw = lambda k, w=0.0: {'maw': P(loc=(0, -0.02 * k + 0.03 * (1 - k), -0.02 * (1 - k)), s=(0.66 + 0.5 * k + 0.1 * w, 1, 0.16 + 1.1 * k))}

    def idle(t):            # breathing, twitching, and one of them always checking the exits
        p = {}
        for i in range(NB):
            h = bump(t, *[(PH[i] + d) for d in (0.0, 0.05, 0.1)]) if i else 0.0; tw = bump(t, PH[i] + 0.12, PH[i] + 0.15, PH[i] + 0.18)
            p.update(bunny(i, z=0.11 * h, sq=0.045 * sn(t * (2 if i == 0 else 3), PH[i]) - 0.06 * h, head=4 * sn(t * 2, PH[i] + 0.1), ears=-14 * tw + 4 * sn(t * 2, PH[i]), turn=(22 if i else 8) * sn(t, PH[i])))
        return merge(p, maw(0.22 * pulse(t, 0.5, 0.54, 0.7, 0.76) * (0.6 + 0.4 * math.cos(t * math.tau * 10))), puff(0, 9))
    m.clip('idle', 2.4, idle, True)

    def move(t):
        p = {}
        for i in range(NB):
            n = 1 if i == 0 else 2; u = (t * n + PH[i]) % 1.0; a = math.sin(math.pi * min(1.0, u / 0.72)); l = bump(u, 0.7, 0.84, 1.0); s = LAY[i][2]
            p.update(bunny(i, z=(0.3 if i == 0 else 0.2) * a, y=0.05 * math.cos(math.tau * u), sq=0.24 * l - 0.12 * a, pitch=-15 * math.cos(math.pi * min(1, u / 0.72)) * (1 if u < 0.72 else 0), head=8 * a, ears=-30 * a + 12 * l))
        return merge(p, maw(0.16 * math.sin(math.pi * min(1.0, t / 0.72))), puff(0, 9))
    m.clip('move', 0.62, move, True)

    def attack(t):          # the big one goes up like a wave with a mouth in it, and comes down flat; the rest follow, one after another
        w = pulse(t, 0.0, 0.2, 0.36, 0.46); k = seg(t, 0.38, 0.5) * (1 - seg(t, 0.72, 1.0)); fl = bump(t, 0.47, 0.53, 0.76); j = bump(t, 0.24, 0.38, 0.5); op_ = pulse(t, 0.06, 0.2, 0.46, 0.56)
        p = bunny(0, z=0.3 * j, y=0.12 * w - 0.62 * k, sq=0.4 * fl, tall=1 + 0.42 * w, pitch=-16 * w + 16 * seg(t, 0.38, 0.47) * (1 - seg(t, 0.5, 0.56)), head=-12 * w + 10 * k, ears=20 * w - 46 * bump(t, 0.4, 0.48, 0.62) + 10 * fl, feet=0.3 * j)
        p = merge(p, maw(op_, w), puff(t, 0.5, -0.62))
        for i in range(1, NB):
            o = 0.1 * (i - 1); c = bump(t, o, 0.12 + o, 0.24 + o); q = max(0.0, min(1.0, (t - 0.2 - o) / 0.34)); a = math.sin(math.pi * q); f = seg(t, 0.2 + o, 0.5 + o) * (1 - seg(t, 0.74 + 0.4 * o, 1.0)); l = bump(t, 0.52 + o, 0.58 + o, 0.68 + o); x, y, *_ = LAY[i]
            p.update(bunny(i, z=0.62 * a, y=0.06 * c - (0.5 + 0.5 * max(0, y)) * f, x=-0.2 * x * f, sq=0.28 * c - 0.18 * a + 0.24 * l, pitch=-26 * c - 24 * math.cos(math.pi * q) * (1 if 0 < q < 1 else 0), head=-18 * a + 20 * l, ears=22 * c - 62 * a))
        return p
    m.clip('attack', 0.62, attack, False)

    def hit(t):
        p = {}; k = snap(t, 0.0, 0.2) * (1 - seg(t, 0.4, 1.0))
        for i in range(NB):
            x, y, s, _ = LAY[i]; p.update(bunny(i, z=(0.08 if i == 0 else 0.18 + 0.03 * i) * k, x=0.2 * x * k, y=0.12 * k + 0.12 * y * k, sq=(0.16 if i == 0 else -0.14) * k + 0.12 * bump(t, 0.5, 0.7, 0.95), pitch=(-14 if i == 0 else -26) * k, ears=-46 * k, roll=(16 if x > 0 else -16) * k * (i > 0)))
        return merge(p, maw(0.45 * k), puff(0, 9))
    m.clip('hit', 0.36, hit, False)

    def death(t):           # a hop, and over they go: the small ones on their backs with their feet up, the big one on its side under its cape, one eye out on its thread
        p = {}
        for i in range(NB):
            o = (0.16, 0.0, 0.08, 0.2)[i]; j = bump(t, o, o + 0.1, o + 0.24); d = seg(t, o + 0.1, o + 0.27); b = bump(t, o + 0.26, o + 0.33, o + 0.42); x, y, s, _ = LAY[i]
            if i == 0:
                p.update(bunny(0, z=0.26 * j + 0.2 * d + 0.03 * b, x=-0.12 * d, y=0.05 * d, roll=84 * d - 7 * b, pitch=-14 * j, head=-10 * j + 8 * d, turn=-10 * d, ears=-30 * j, sq=0.12 * b)); p['eL0'] = P(rot=(-30 * j + 12 * d, -18 * d, 0)); p['eR0'] = P(rot=(-30 * j - 6 * d, 34 * d, 0))
                a = rad(72 * d); hy_ = lp(0, 0.38, 0.32).y - 0.06; p['cp0'] = P(loc=(-math.sin(a) * (hy_ * 0.94 - 0.1), (math.cos(a) - 1) * hy_, 0), rot=(-15 * d, 0, 72 * d)); p['cp1'] = P(rot=(-52 * d, 0, 0))
            else:
                tw = sn(t * 9 + i) * (1 - seg(t, 0.75, 1.0)) * d; p.update(bunny(i, z=0.24 * j + 0.225 * s * d + 0.04 * b, x=(0.14 * x + (0.34 if i == 1 else 0)) * d, y=(0.14 * y - 0.05 * s - (0.1 if i == 1 else 0)) * d, pitch=-132 * d + 10 * b, roll=(14 if i % 2 else -12) * d, head=16 * d, ears=-40 * j + 44 * d, turn=(12 if i % 2 else -12) * d))
                p['ft%d' % i] = P(rot=(-20 * d + 14 * tw, 0, 0))
        p['ft0'] = P()
        m.ride(p, **{'ft%d' % i: 'b%d' % i for i in range(NB)})
        e = seg(t, 0.36, 0.56)      # the eye drops out, bounces once and lies looking at the ceiling
        if e > 0:
            W = m.world(p, ['h0'])['h0']; hd = m.bones['h0'][0]; T = V((0.34, -0.66, 0.05 + 0.14 * bump(t, 0.56, 0.62, 0.7))); T0 = W @ (EB - hd); Tq = T0.lerp(T, e) + V((0, 0, 0.1 * math.sin(math.pi * e))); lo = W.inverted() @ Tq - (EB - hd)
            Rw = m._rot3(W); r = (Rw.transposed() @ EN.rotation_difference(V((0.1, -0.25, 1)).normalized()).to_matrix()).to_euler('XYZ'); p['btn'] = P(loc=tuple(lo), rot=tuple(math.degrees(q) * e for q in r))
        return merge(p, maw(0.5 * bump(t, 0.1, 0.24, 0.4)), puff(t, 0.42))
    m.clip('death', 1.2, death, False)


# ------------------------------------------------------------------ mon_forgotten_coat
# Still on the hanger. Whoever was in it checked it, lost the ticket, and then lost the rest.

@beast('mon_forgotten_coat', tris=8900, size=1.95)
def mon_forgotten_coat(m):
    CO = C('#c98a3c'); COD = C('#7c4a1e'); COL = C('#e8bc72'); GRIME = C('#38241c'); LIN = C('#6a2a6e'); LIN2 = C('#2c0f38'); RED_ = C('#d2342e'); CRE = C('#f8ecd0'); VOID = C('#050208'); LEA = C('#5e3218'); WOOD_ = C('#c08448'); GLOW_ = '#ffc635'
    m.ao = 0.48; m.voxel = 0.015; NZ = 1.47
    m.bone('body', (0, 0, 0.82)); m.bone('chest', (0, 0, 1.08), 'body'); m.bone('head', (0, 0.0, 1.42), 'chest'); m.bone('eyes', (0, 0.0, 1.575), 'head'); m.bone('hook', (0, 0.03, 1.5), 'head')
    for sx, n in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + n, (sx * 0.28, 0, 1.35), 'chest'); m.bone('fore' + n, (sx * 0.45, -0.02, 1.06), 'arm' + n); m.bone('hand' + n, (sx * 0.47, -0.27, 0.9), 'fore' + n); m.bone('leg' + n, (sx * 0.15, 0, 0.72), 'body'); m.bone('hem' + n, (sx * 0.2, 0, 0.38), 'leg' + n)
        m.bone('flap' + n, (sx * 0.29, -0.03, 1.0), 'chest'); m.bone('sk' + n, (sx * 0.15, 0, 0.72), 'flap' + n); m.bone('skh' + n, (sx * 0.2, 0, 0.38), 'sk' + n)      # the front panels: hinged at the side seam, and their skirts walk with the legs
    ZT = track([0, 0.14, 0.32, 0.52, 0.62, 0.78, 0.92, 1.0], [0.05, 0.2, 0.44, 0.72, 0.84, 1.08, 1.33, NZ]); RX = track([0, 0.2, 0.4, 0.62, 0.78, 0.92, 1.0], [0.47, 0.41, 0.33, 0.235, 0.29, 0.29, 0.14]); RY = track([0, 0.2, 0.4, 0.62, 0.78, 0.92, 1.0], [0.36, 0.31, 0.25, 0.18, 0.2, 0.165, 0.13])

    def coat(u, v, off=0.0):
        a = rad(-90 + 7 + u * 348); z = ZT(v); sk = smooth01((0.6 - v) / 0.5); fo = 1 + sk * 0.1 * math.sin(a * 9 + 1.3 * math.sin(a * 2)) + 0.03 * math.sin(a * 5 + v * 30) * (v > 0.55); ed = max(0.0, 1 - min(u, 1 - u) / 0.09)
        x, y = math.cos(a) * (RX(v) + off) * fo, math.sin(a) * (RY(v) + off) * fo
        z += 0.05 * sk * (abs(math.sin(a)) ** 3) * (1 - v) ** 2 + 0.018 * sk * math.sin(a * 5 + 1) * (1 - v); x += -0.035 * ed * (1 if u < 0.5 else -0.4) * (0.4 + sk) + 0.05 * ed * sk * (1 if u < 0.5 else -1); y -= 0.022 * ed * (u < 0.5)
        return V((x, y, z))

    def cws(u, x, z):           # weights: back = chest/body/legs; the two front panels swing as one sheet from collar to hem
        L = smooth01(0.5 + x / 0.24); out = {}; dn = smooth01((0.84 - z) / 0.3); hm = smooth01((0.5 - z) / 0.25); up_ = smooth01((z - 0.86) / 0.2); e = min(u, 1 - u); fl = smooth01((0.265 - e) / 0.12) * (1 - smooth01((z - 1.33) / 0.12)); s = 'L' if u < 0.5 else 'R'
        for n, k in (('L', L), ('R', 1 - L)):
            out['leg' + n] = dn * (1 - hm) * k * (1 - fl); out['hem' + n] = dn * hm * k * (1 - fl)
        out['flap' + s] = fl * (1 - dn); out['sk' + s] = fl * dn * (1 - hm); out['skh' + s] = fl * dn * hm; out['chest'] = up_ * (1 - fl); out['body'] = (1 - dn) * (1 - up_) * (1 - fl)
        return {b: x for b, x in out.items() if x > 0.01}

    def cw(u, v):
        p = coat(u, v); return cws(u, p.x, p.z)
    uof = lambda x: 0.03 + max(0.0, abs(x) - 0.05) * 0.45 if x > 0 else 1 - (0.03 + max(0.0, abs(x) - 0.05) * 0.45)          # u of a point on the front, from its x
    rows = [(0.0, dark(GRIME, 0.7)), (0.05, GRIME), (0.12, mix(GRIME, COD, 0.55)), (0.2, COD), (0.29, mix(COD, CO, 0.6)), (0.38, CO), (0.46, CO), (0.54, dark(CO, 0.84)), (0.62, dark(CO, 0.62)), (0.7, dark(CO, 0.92)), (0.79, CO), (0.87, light(CO, 0.06)), (0.94, COL), (1.0, CO)]
    def lining(u, v):           # dark in the middle so the goods show, warm where the heap lights it from below
        c = mix(LIN2, LIN if int(u * 32 + 0.5) % 2 else C('#8a3a86'), smooth01(v * 1.5 - 0.1) * (0.35 if 0.3 < u < 0.7 and v > 0.5 else 1.0)); d = math.hypot((u - 0.5) / 0.2, (v - 0.33) / 0.25); c = mix(c, C('#e06a1c'), 0.92 * math.exp(-((u - 0.5) / 0.165) ** 2 - (max(0.0, abs(v - 0.79) - 0.07) / 0.07) ** 2)); return mix(mix(c, C('#a02a5a'), 0.8 * math.exp(-1.1 * d * d)), C('#ff9a30'), 0.8 * math.exp(-3.2 * d * d))      # every ticket lights the silk behind it

    def wool(u, v, c):
        a = rad(-83 + u * 348); fold = 0.5 - 0.5 * math.sin(a * 9 + 1.3 * math.sin(a * 2)); e = min(u, 1 - u); c = mix(c, dark(c, 0.42), 0.75 * smooth01((0.58 - v) / 0.3) * fold)
        c = mix(c, GRIME, 0.35 * smooth01((0.5 - v) / 0.4) * (0.5 + 0.8 * noise.noise(Vector((u * 14, v * 9, 3)))))                      # mud, unevenly
        d = math.hypot((u - 0.6) / 0.12, (v - 0.76) / 0.16) + 0.25 * noise.noise(Vector((u * 20, v * 12, 0)))                             # something was spilled down its back, and dried
        c = mix(c, dark(c, 0.38), 0.95) if 0.75 < d < 1.05 else dark(c, 0.72) if d < 0.75 else c
        c = dark(c, 1 - 0.5 * smooth01(1 - abs(e - 0.105) / 0.075) * smooth01((v - 0.7) / 0.12) * smooth01((0.985 - v) / 0.05))      # the lapels lie on it
        return light(c, 0.22) if e < 0.012 and v > 0.4 else c
    surf(m, coat, 32, rows, 'body', w=cw, back=lining, thick=0.022, thr=80, out=lambda p: V((0, 0, p.z)), shade=wool)
    # ---- shoulders that slid off the hanger, sleeves that sag into rings, turned-back cuffs with nothing in them
    for sx, n in ((1, 'L'), (-1, 'R')):
        A = [V(p) for p in ((sx * 0.17, 0.0, 1.42), (sx * 0.3, 0.005, 1.345), (sx * 0.4, 0.03, 1.19), (sx * 0.455, 0.03, 1.04), (sx * 0.475, -0.09, 0.965), (sx * 0.475, -0.2, 0.92))]; at = curve(A); r_ = track([0, 0.2, 0.42, 0.62, 0.86, 1.0], [0.075, 0.112, 0.105, 0.108, 0.108, 0.118]); ar, fo = 'arm' + n, 'fore' + n
        c0 = lambda p, at=at: min((at(i / 14) for i in range(15)), key=lambda q: (q - p).length)
        ring = lambda v: math.sin((v - 0.22) * 62) * (0.055 + 0.075 * smooth01(1 - abs(v - 0.58) / 0.2)) * (1 if 0.2 < v < 0.93 else 0)      # slack cloth rides up in rolls, deepest at the elbow
        sl = [(0, dark(CO, 0.8)), (0.1, COL), (0.2, COL)] + [(0.25 + 0.0507 * k / 2, mix(COL if k < 5 else CO, COD, k / 40)) for k in range(0, 27)] + [(0.95, COD), (1.0, dark(COD, 0.7))]
        surf(m, tubef(at, lambda v, r_=r_, ring=ring: r_(v) * (1 + ring(v)), (0, 1, 0)), 9, sl, ar, closed=True, out=c0, shade=lambda u, v, c, ring=ring: mix(c, dark(c, 0.45), min(1.0, max(0.0, -ring(v) * 9))) if ring(v) < 0 else mix(c, light(c, 0.16), ring(v) * 7),
             w=lambda u, v, ar=ar, fo=fo: {'chest': 1 - smooth01(v / 0.18), ar: smooth01(v / 0.18)} if v < 0.18 else {ar: 1 - smooth01((v - 0.5) / 0.2), fo: smooth01((v - 0.5) / 0.2)})
        d = (A[5] - A[4]).normalized(); cb = curve([A[5] - d * 0.085, A[5] - d * 0.03, A[5] + d * 0.02]); surf(m, tubef(cb, track([0, 0.5, 1], [0.125, 0.14, 0.146]), (0, 1, 0)), 11, [(0, GRIME), (0.2, COD), (0.8, CO), (1, COL)], fo, closed=True, back=LIN2, thick=0.02, out=c0); m.lathe([(0, -0.012), (0.126, 0), (0, 0.012)], VOID, fo, base=A[5] - d * 0.062, axis=d, n=11, mat='cloth')      # closed, so it is dark from either side
        button(m, A[5] - d * 0.03 + V((sx * 0.138, 0, 0.03)), (sx, 0, 0.2), 0.03, LEA, fo, k=8)
        q = at(0.6); poly(m, q + V((sx * 0.075, 0.095, 0.0)), (sx * 0.6, 0.8, 0.1), (0, 0, 1), [(0.075 * math.cos(math.tau * k / 9), 0.095 * math.sin(math.tau * k / 9)) for k in range(9)], LEA, fo, 'leather', 0.012)
        # hip pocket and flap, cut from the same sheet as the coat so they hang with it
        uu = (lambda u: u) if sx > 0 else (lambda u: 1 - u)
        for v0, v1, off, c in ((0.27, 0.4, 0.024, dark(CO, 0.74)), (0.375, 0.425, 0.038, COL)):
            surf(m, lambda u, v, uu=uu, v0=v0, v1=v1, off=off: coat(uu(0.12 + 0.1 * u), lerp(v0, v1, v), off), 3, [(0, dark(c, 0.6)), (0.25, c), (1, c)], 'body', out=lambda p: V((0, 0, p.z)), w=lambda u, v, uu=uu, v0=v0, v1=v1: cw(uu(0.12 + 0.1 * u), lerp(v0, v1, v)), shade=lambda u, v, c: dark(c, 0.62) if u in (0, 1) else c)
        wt = cw(uu(0.17), 0.42); p = coat(uu(0.17), 0.415, 0.03); no = V((p.x * 0.8, p.y, 0)).normalized(); sd = V((0, 0, 1)).cross(no)
        if sx < 0:                       # somebody else's glove, still waving out of the pocket
            for k in range(4):
                q = m.ctube([p + sd * (-0.045 + 0.03 * k), p + no * 0.03 + sd * (-0.07 + 0.047 * k) + V((0, 0, 0.13 + 0.025 * (k in (1, 2))))], [0.019, 0.017], C('#4aa86a'), 'body', n=5, sub=1, mat='cloth'); q['w'] = [wt] * len(q['v'])
        else:
            poly(m, p + no * 0.004 + V((0, 0, 0.05)), no, V((0, 0, 1)) + sd * 0.25, [(-0.06, -0.08), (0.06, -0.08), (0.06, 0.09), (-0.06, 0.09)], C('#f0eadc'), 'body', 'paper', 0.01, w=wt); poly(m, p + no * 0.004 + V((0, 0, 0.09)), no, V((0, 0, 1)) + sd * 0.25, [(-0.04, -0.012), (0.04, -0.012), (0.04, 0.012), (-0.04, 0.012)], INK_, 'body', 'paper', 0.014, w=wt)
    # ---- belt, tied by nobody: the buckle and the loose tongue belong to the left panel
    surf(m, lambda u, v: coat(u, 0.6 + 0.055 * v, 0.024), 24, [(0, COD), (0.12, LEA), (0.88, LEA), (1, COD)], 'body', w=lambda u, v: cw(u, 0.63), mat='leather', out=lambda p: V((0, 0, p.z)))
    bx = coat(0.03, 0.628, 0.04); wb = cw(0.03, 0.628)
    for (a, b, wd, hh) in ((0, 0.052, 0.125, 0.02), (0, -0.052, 0.125, 0.02), (0.054, 0, 0.02, 0.12), (-0.054, 0, 0.02, 0.12)):
        q = m.box(bx + V((a, -0.006, b)), (wd, 0.02, hh), BRASS_, 'body', bevel=0.005, mat='gloss'); q['w'] = [wb] * len(q['v'])
    surf(m, lambda u, v: bx + V((-0.045 - 0.05 * v + (u - 0.5) * 0.05, -0.012 - 0.02 * v, -0.02 - 0.24 * v)), 1, [(0, LEA), (0.85, LEA), (1, COL)], 'body', w=lambda u, v: wb, back=0.6, thick=0.014, mat='leather', out=lambda p: p + V((0, 1, 0)))
    for k, v in enumerate((0.3, 0.45, 0.74)):
        p = coat(0.045, v, 0.02); button(m, p, (0.05, -1, 0.05), 0.042, LEA, 'body', thread=CRE, k=9, w=cw(0.045, v))
    # ---- a popped collar round nothing at all: close at the throat, open like a V above it
    def NC(u, v):
        g = 27 + 28 * v ** 1.1; a = rad(-90 + g + u * (360 - 2 * g)); h = 0.2 + 0.08 * math.sin(math.pi * u); return V((math.cos(a) * (0.135 + 0.1 * v + 0.01 * math.sin(a * 3)), math.sin(a) * (0.125 + 0.085 * v) + 0.015 + 0.03 * v, NZ - 0.04 + h * v))
    surf(m, NC, 18, [(0, dark(CO, 0.55)), (0.3, dark(CO, 0.9)), (0.65, CO), (0.93, COL), (0.98, light(COL, 0.35)), (1.0, light(COL, 0.35))], 'head', back=lambda u, v: mix(mix(VOID, C('#25103c'), smooth01(v / 0.4)), LIN, smooth01((v - 0.35) / 0.6)), thick=0.028, out=lambda p: V((0, 0.015, p.z)))
    for sx, n in ((1, 'L'), (-1, 'R')):
        m.bone('lap' + n, (sx * 0.29, -0.03, 1.0), 'chest')      # moves as the panel does; opened wide, it is tucked away under the collar
        OE = [(0.0, 0.17, -0.15, 0.005), (0.2, 0.262, -0.2, -0.105), (0.225, 0.206, -0.222, -0.128), (0.4, 0.196, -0.24, -0.215), (0.6, 0.162, -0.25, -0.32), (0.82, 0.108, -0.252, -0.425), (1.0, 0.052, -0.248, -0.505)]

        def lapel(u, v, sx=sx):          # turned over, not folded flat: it swells off the chest and rolls under at the edge
            _, x1, y1, z1 = min(OE, key=lambda o: abs(o[0] - v)); x0, y0, z0 = 0.06 - 0.01 * v, lerp(-0.165, -0.248, v ** 0.6), -0.49 * v; e = (0, 0.42, 0.86, 1.0)[int(round(u * 3))]; b = (0, 0.03, 0.026, 0.0)[int(round(u * 3))] * (1 - 0.6 * v)
            return V((sx * lerp(x0, x1, e), lerp(y0, y1, e) - b - 0.012 * math.sin(v * 7), NZ + lerp(z0, z1, e)))
        surf(m, lapel, 3, [(o[0], COL) for o in OE], 'chest', back=0.35, thick=0.022, out=lambda p: p + V((0, 1, 0)), thr=70, w=lambda u, v, n=n: {'lap' + n: 1.0}, shade=lambda u, v, c: light(c, 0.35) if u > 0.6 and u < 0.9 else dark(c, 0.7) if u > 0.9 else mix(dark(c, 0.72), c, smooth01(u * 2.6)))
    # ---- the hanger, and the dark where a head should be: two slits a long way back in it
    m.ctube([(-0.24, 0.02, 1.395), (-0.12, 0.02, 1.46), (0, 0.02, 1.49), (0.12, 0.02, 1.46), (0.24, 0.02, 1.395)], 0.024, WOOD_, 'chest', n=6, sub=2, mat='leather')
    m.ctube([(0, 0.13, 1.5), (0, 0.14, 1.74), (0.0, 0.13, 1.81), (0.11, 0.12, 1.87), (0.125, 0.12, 2.0), (0.0, 0.12, 2.08), (-0.125, 0.12, 2.0), (-0.13, 0.12, 1.91)], [0.024, 0.024, 0.024, 0.026, 0.027, 0.027, 0.025, 0.018], [dark(BRASS_, 0.6), BRASS_, BRASS_, BRASS_, light(BRASS_, 0.1), light(BRASS_, 0.2), BRASS_, BRASS_], 'hook', n=6, sub=3, mat='gloss', tint=0.0); m.ball((-0.13, 0.12, 1.905), 0.034, BRASS_, 'hook', mat='gloss', sub=1)
    q = m.ell((0, 0.05, 1.52), (0.168, 0.115, 0.165), VOID, 'head', fuse=None, mat='cloth', sub=3)       # not flat black: violet where it curls round to meet the collar
    q['vc'] = [mix(VOID, C('#3a1a5c'), 0.95 * smooth01((math.hypot(p.x / 0.168, (p.z - 1.55) / 0.15) - 0.5) / 0.5)) for p in q['v']]
    for sx, k in ((1, 1.0), (-1, 0.82)):
        top = [(-0.056, -0.016), (-0.03, 0.002), (0.0, 0.017), (0.034, 0.034), (0.058, 0.05)]; bot = [(0.05, 0.012), (0.02, -0.016), (-0.018, -0.026)]
        v = [V((sx * (0.068 + x * k), -0.078 + 0.5 * (x + 0.02) ** 2 * 6 * (x > -0.02), 1.572 + z * k * 1.15)) for x, z in top + bot]; f = [tuple(range(len(v)))]
        if (v[2] - v[0]).cross(v[5] - v[0]).y > 0:
            f = [tuple(reversed(f[0]))]
        m.mesh(v, f, C(GLOW_), 'eyes', 'glow')
    # ---- a mitten and a glove, keeping their distance from the cuffs, and the string that was supposed to hold them together
    MI = C('#d8342e'); GL = C('#22808c'); c = V((-0.48, -0.44, 0.8)); g = 'mit'; m.fuse_tris[g] = 380
    m.ell(c + V((0, -0.035, -0.03)), (0.1, 0.135, 0.08), MI, 'handR', rot=(30, 0, 0), fuse=g, mat='cloth'); m.cap(c + V((0.065, 0.02, 0.0)), c + V((0.14, -0.06, 0.03)), 0.045, 0.04, MI, 'handR', fuse=g, mat='cloth'); m.lathe([(0, 0.0), (0.075, 0), (0.092, 0.012), (0.084, 0.03), (0.095, 0.048), (0.07, 0.07), (0, 0.045)], CRE, 'handR', base=c + V((0, 0.06, 0.03)), axis=(0, 0.75, 0.35), n=10, mat='cloth', thr=80)
    for k in range(3):
        disc(m, c + V((-0.045 + 0.045 * k, -0.06 - 0.012 * (k == 1), 0.055)), (0, -0.2, 1), 0.02, CRE, 'handR', k=4, lift=0.008)
    c = V((0.48, -0.44, 0.8)); g = 'glo'; m.fuse_tris[g] = 760
    m.ell(c + V((0, 0.0, -0.01)), (0.09, 0.1, 0.058), GL, 'handL', rot=(25, 0, 0), fuse=g, mat='cloth'); m.cap(c + V((-0.06, 0.02, 0)), c + V((-0.145, -0.06, 0.03)), 0.034, 0.03, GL, 'handL', fuse=g, mat='cloth'); m.lathe([(0, 0), (0.062, 0), (0.08, 0.015), (0.072, 0.035), (0.085, 0.055), (0.066, 0.075), (0, 0.05)], C('#f0b83a'), 'handL', base=c + V((0, 0.06, 0.025)), axis=(0, 0.75, 0.35), n=10, mat='cloth', thr=80)
    for k in range(4):
        x = -0.066 + 0.044 * k; L = 0.12 + 0.02 * (k in (1, 2)); p0 = c + V((x, -0.06, -0.02)); p1 = p0 + V((x * 0.5, -L * 0.8, 0.012)); p2 = p1 + V((x * 0.2, -L * 0.45, -0.05)); m.cap(p0, p1, 0.03, 0.028, GL, 'handL', fuse=g, mat='cloth', n=8); m.cap(p1, p2, 0.028, 0.025, C('#f0b83a') if k % 2 else GL, 'handL', fuse=g, mat='cloth', n=8)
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
        m.bone('tag%d' % i, p, 'chest' if i else 'flapL'); claimtag(m, p, 'tag%d' % i, s, d, n, string=0.05); m.spring('tag%d' % i, V(p) + V(d).normalized() * 0.2 * s, f=2.4, damp=0.14, limit=60)
    m.bone('tix', (0, 0.14, 1.24), 'chest')
    # and the ones it keeps inside: two rows pinned to the lining, and the rest in a heap a long way down
    for k, (x, z, tl, sz) in enumerate(((-0.2, 1.235, 12, 1.0), (0.005, 1.25, -5, 1.36), (0.2, 1.24, -14, 1.12), (-0.165, 1.0, -9, 1.3), (0.02, 0.985, 11, 0.95), (0.175, 1.02, 6, 1.16), (0.02, 0.6, 14, 1.0), (-0.085, 0.545, 47, 1.15), (0.115, 0.545, -38, 1.2), (-0.13, 0.45, 78, 0.95), (0.16, 0.45, -72, 1.0), (0.02, 0.47, -9, 1.4))):
        v_ = min((j / 40 for j in range(41)), key=lambda v: abs(ZT(v) - z)); u_ = min((0.3 + 0.4 * j / 40 for j in range(41)), key=lambda u: abs(coat(u, v_).x - x)); p = coat(u_, v_, -0.04); y = p.y - 0.012 - (0.013 * (k - 5) if k > 5 else 0.0); AMB = C('#a8480a'); wt = cw(u_, v_) if k > 5 else {'tix': 1.0}; q = rad(tl); R2 = lambda a, b, y=y, x=x, z=z, q=q, sz=sz, k=k: V((x + (a * math.cos(q) - b * math.sin(q)) * sz, y - (1.5 * min(0.0, b + 0.01) ** 2 + (1.6 if k % 2 else -1.4) * a * abs(a)) * sz, z + (a * math.sin(q) + b * math.cos(q)) * sz))
        def flat(pts, col, mat, dy=0.0):
            pc = m.mesh([R2(a, b) - V((0, dy, 0)) for a, b in pts], [tuple(range(len(pts)))], col, 'chest', mat, w=[wt] * len(pts))
            if (pc['v'][1] - pc['v'][0]).cross(pc['v'][2] - pc['v'][0]).y > 0:
                pc['f'] = [list(reversed(pc['f'][0]))]
        SH = ((-0.052, -0.085), (0.052, -0.085), (0.052, 0.045), (0.024, 0.08), (-0.024, 0.08), (-0.052, 0.045)); flat([(a * 1.16, b * 1.1 - 0.001) for a, b in SH], AMB, 'cloth', -0.007); pts = [(a * g, b * g - 0.004 * (g < 1)) for g in (1.0, 0.7) for a, b in SH] + [(0.0, -0.02)]; fs = [t for i in range(6) for t in ((i, (i + 1) % 6, 6 + (i + 1) % 6, 6 + i), (6 + i, 6 + (i + 1) % 6, 12))]; vs = [R2(a, b) - V((0, 0.007, 0)) for a, b in pts]; fs = fs if (vs[1] - vs[0]).cross(vs[12] - vs[0]).y < 0 else [tuple(reversed(t)) for t in fs]
        m.mesh(vs, fs, [C('#a83c08')] * 6 + [C('#ffa81e')] * 6 + [C('#ffe88a')], 'chest', 'fire', 180, w=[wt] * 13)      # brightest in the middle, burnt amber at the edge
        flat([(0.014 * math.cos(math.tau * i / 5), 0.05 + 0.014 * math.sin(math.tau * i / 5)) for i in range(5)], AMB, 'cloth', 0.012)
        if k < 6 or k == 11:
            flat(((-0.032, -0.03), (0.032, -0.03), (0.032, -0.008), (-0.032, -0.008)), INK_, 'cloth', 0.012)
        if k % 2:
            flat(((-0.032, -0.056), (0.012, -0.056), (0.012, -0.042), (-0.032, -0.042)), AMB, 'cloth', 0.012)
    # ---------------------------------------------------------------- motion
    m.airborne = {'cast', 'death'}
    blink = lambda t, *a: {'eyes': P(s=(1, 1, 1 - 0.94 * max([0.0] + [bump(t, x - 0.03, x, x + 0.03) for x in a])))}
    slit = lambda k: {'eyes': P(s=(1 + 0.12 * (k > 1) * (k - 1), 1, max(0.05, k)))}
    op = lambda k: {**{'lap' + n: (lambda g: P(loc=(sx * lerp(0.03 * k, -0.2, g), -0.03 * g, 0.42 * g), rot=(0, 0, sx * 100 * k * (1 - g)), s=1 - 0.98 * g))(smooth01((k - 0.35) / 0.4)) for n, sx in (('L', 1), ('R', -1))}, 'flapL': P(loc=(0.03 * k, 0.0, 0), rot=(0, 0, 100 * k)), 'flapR': P(loc=(-0.03 * k, 0.0, 0), rot=(0, 0, -100 * k))}
    front = lambda p: {**p, **{b + n: list(p[a + n]) for a, b in (('leg', 'sk'), ('hem', 'skh')) for n in 'LR' if a + n in p}}      # the front skirts do what the legs do
    hem = lambda t, a: {'hemL': P(rot=(a * sn(t), 0, 0)), 'hemR': P(rot=(a * sn(t, 0.5), 0, 0))}

    def idle(t):              # sways as if there were a draught; looks for its owner; checks a wrist that is not there
        lk = pulse(t, 0.5, 0.58, 0.78, 0.86)
        return merge({'body': P(loc=(0.02 * sn(t), 0, 0.008 * sn(t * 2)), rot=(2 + 1.5 * sn(t * 2), 3 * sn(t), 5 * sn(t, 0.1))), 'chest': P(rot=(3 + 2 * sn(t * 2, 0.1), -2 * sn(t, 0.1), 5 * sn(t, 0.05)), s=(1 + 0.02 * sn(t * 2), 1 + 0.04 * sn(t * 2), 1)), 'head': P(rot=(3 * sn(t * 2, 0.2) + 8 * lk, 0, 22 * sn(t, 0.0) * (1 - lk) + 16 * lk)), 'eyes': P(loc=(0.012 * sn(t, 0.05), 0, 0.012 * sn(t * 2, 0.1))),
                      'armL': P(rot=(6 * sn(t, 0.2) - 32 * lk, -3 + 3 * sn(t * 2), 0)), 'foreL': P(rot=(5 * sn(t * 2, 0.1) - 40 * lk, 0, -26 * lk)), 'handL': P(rot=(8 * sn(t * 2, 0.2), 0, 0)), 'armR': P(rot=(-6 * sn(t, 0.25), 3 - 3 * sn(t * 2), 0)), 'foreR': P(rot=(-6 + 5 * sn(t * 2, 0.3), 0, 0)), 'handR': P(rot=(10 * sn(t * 2, 0.4), 0, 0)), 'hook': P(rot=(0, 5 * sn(t, 0.3), 0))}, front(hem(t, 4)), blink(t, 0.12, 0.44, 0.9))
    m.clip('idle', 2.8, idle, True)

    def move(t):              # the hem does the walking
        s_ = sn(t); two = math.cos(2 * math.tau * t)
        p = {'body': P(loc=(0.05 * sn(t, 0.0), 0, 0.03 * two), rot=(13, 7 * s_, -9 * s_)), 'chest': P(rot=(4, -6 * s_, 14 * s_)), 'head': P(rot=(-12 + 3 * two, -2 * s_, -7 * s_)), 'hook': P(rot=(0, 9 * sn(t, -0.15), 0))}
        for n, ph, sx in (('L', 0.0, 1), ('R', 0.5, -1)):
            a = sn(t, ph); p['leg' + n] = P(loc=(0, 0, 0.07 * max(0.0, sn(t, ph + 0.27))), rot=(36 * -a, 0, 0)); p['hem' + n] = P(rot=(24 * sn(t, ph + 0.22) - 6, 0, 0)); p['arm' + n] = P(rot=(-14 + 30 * a, 0, 0)); p['fore' + n] = P(rot=(-24 + 16 * sn(t, ph - 0.12), 0, 0)); p['hand' + n] = P(rot=(24 * sn(t, ph - 0.2), 0, 0))
        return front(p)
    m.clip('move', 0.74, move, True)

    def attack(t):            # both gloves up, both gloves down
        w = pulse(t, 0.0, 0.24, 0.32, 0.42); k = snap(t, 0.32, 0.46) * (1 - seg(t, 0.62, 1.0))
        return merge({'body': P(loc=(0, 0.06 * w - 0.2 * k, 0.05 * w), rot=(-12 * w + 24 * k, 0, 0)), 'chest': P(rot=(-10 * w + 14 * k, 0, 0)), 'head': P(rot=(-6 * w - 22 * k, 0, 0)), 'eyes': P(s=(1 + 0.15 * w, 1, 1 + 0.7 * w)), 'tix': P(loc=(0, 0, -0.1 * k), s=max(0.02, 1 - 7 * k)), 'hook': P(rot=(-20 * w + 30 * k, 0, 0)), **front({'legL': P(rot=(-22 * k + 10 * w, 0, 0)), 'legR': P(rot=(18 * k, 0, 0))})},
                     {b + n: P(rot=(x, sx * y, sx * z)) for n, sx in (('L', 1), ('R', -1)) for b, x, y, z in (('arm', -118 * w - 58 * k, -16 * w, 0), ('fore', -28 * w - 16 * k, 0, -14 * k), ('hand', -36 * w + 44 * k, 0, 0))}, op(0.16 * k))
    m.clip('attack', 0.62, attack, False)

    def cast(t):              # opens up and shows you what it has got in there
        fl = sn(t * 2); sw = spin(V((0.45, 0.8, 0)), 118 + 4 * fl)      # the scarf goes over its shoulder, out of the way of the goods
        return merge(op(1.0 + 0.07 * fl), {'sf1': P(loc=(-0.03, 0.02, 0.03), rot=sw), 'body': P(loc=(0, 0, 0.1 + 0.035 * sn(t)), rot=(-7, 2 * sn(t), 0)), 'chest': P(rot=(-6 + 2 * fl, 0, 0)), 'head': P(rot=(4, 0, 6 * sn(t))), 'eyes': P(loc=(0, 0, 0.015), s=(1.12, 1, 1.7 + 0.2 * fl)), 'hook': P(rot=(0, 10 * sn(t * 2, 0.2), 0))},
                     {b + n: P(rot=(x, sx * y, sx * z)) for n, sx in (('L', 1), ('R', -1)) for b, x, y, z in (('arm', -34 + 4 * fl, -58 + 5 * fl, 30), ('fore', -52 + 6 * fl, 0, 26), ('hand', -20 + 14 * sn(t * 2, 0.2), 0, 0))}, front(hem(t * 2, 5)))
    m.clip('cast', 1.0, cast, True)

    def hit(t):
        k = snap(t, 0.0, 0.18) * (1 - seg(t, 0.36, 1.0))
        return merge({'body': P(loc=(0, 0.12 * k, -0.03 * k), rot=(-16 * k, 5 * k, 12 * k)), 'chest': P(rot=(20 * k, 0, 8 * k), s=(1 + 0.1 * k, 1 - 0.24 * k, 1)), 'head': P(rot=(18 * k, 0, -14 * k)), 'eyes': P(loc=(0, 0.0, -0.02 * k), s=(1, 1, 1 - 0.85 * k)), 'hook': P(rot=(0, 26 * k, 0))}, {b + n: P(rot=(x * k, sx * y * k, 0)) for n, sx in (('L', 1), ('R', -1)) for b, x, y in (('arm', -34, -34), ('fore', -30, 0), ('hand', 30, 0))}, op(0.2 * k))
    m.clip('hit', 0.36, hit, False)

    def death(t):             # one last breath, and it falls flat on its back like something laid out to be ironed
        up_ = bump(t, 0.0, 0.14, 0.32); a = seg(t, 0.2, 0.54) ** 1.5; b = bump(t, 0.53, 0.61, 0.72); fl = seg(t, 0.44, 0.7); w = sn(t * 3) * (1 - fl)      # once it is flat everything turns in its own plane, so nothing shears
        p = {'body': P(loc=(0, 0.02 * a, 0.08 * up_ - 0.7 * a + 0.05 * b), rot=(-6 * up_ - 90 * a + 7 * b, 0, 6 * a), s=(1 + 0.06 * fl, 1 - 0.55 * fl, 1)), 'chest': P(rot=(-8 * up_, 7 * fl + 2 * w, 0)), 'head': P(rot=(-14 * up_, 16 * fl, 0)), 'eyes': P(loc=(0, 0, 0.02 * up_), s=(max(0.02, 1 - seg(t, 0.56, 0.68)), 1, max(0.02, 1 + 0.9 * up_ - 1.0 * seg(t, 0.4, 0.62)))), 'hook': P(rot=(0, 26 * w + 34 * fl, 0))}
        for n, sx, out, bend in (('L', 1, 98, 34), ('R', -1, 38, -30)):
            p['arm' + n] = P(rot=(-70 * up_, sx * (-60 * up_ - out * a), 0)); p['fore' + n] = P(rot=(-20 * up_, sx * -bend * a, 0)); p['hand' + n] = P(rot=(40 * up_, sx * 14 * fl, 0)); p['leg' + n] = P(rot=(0, sx * -9 * a, 0)); p['hem' + n] = P(rot=(0, sx * -11 * a, 0))
        return front(p)
    m.clip('death', 1.2, death, False)


# ------------------------------------------------------------------ mon_sock_serpent
# One sock from every pair in the realm. They found each other.

@beast('mon_sock_serpent', tris=8900, size=1.5)
def mon_sock_serpent(m):
    CRE = C('#f8ecd2'); RED_ = C('#e0352c'); HEA = C('#70758c'); ORG = C('#ff8a1e'); HOOD = C('#3a2a78')
    SO = [  # stripe a, stripe b, heel and toe, stripes
        (C('#2f7ad8'), CRE, RED_, 4), (C('#ffc12a'), C('#f07a1c'), C('#7a3a9a'), 3), (C('#e84a86'), C('#ffd0dc'), C('#34b0a0'), 5), (C('#868c62'), C('#5e6446'), C('#a04a3c'), 0), (C('#7c7698'), C('#565070'), C('#c08a3c'), 0), (C('#f4ead0'), C('#d03028'), C('#3a4a8a'), 5),
        (C('#4c7072'), C('#93a08c'), C('#33484c'), 2), (C('#a08e6c'), C('#7a6848'), C('#6a4630'), 0), (C('#3a4a9a'), C('#8ac0f0'), C('#ffc12a'), 3), (C('#7a5242'), C('#5a3a30'), C('#94835e'), 0), (C('#57525f'), C('#9a8a58'), C('#38343f'), 2), (C('#7ac04a'), CRE, C('#7a4ab0'), 3)]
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
                q = 0.17 + 0.6 * (k + 0.5) / max(1, ns); st += [(q, b), (q + 0.3 / ns, a)]
            st += [(0.82, b)]
            prof = track([0, 0.16, 0.5, 0.78, 0.86, 1.0], [0.62, 1.0, 1.08, 0.98, 0.82, 1.0]); fnv = lambda v, v0=v0, v1=v1: lerp(v0, v1, v)
            path = lambda v, v0=v0, v1=v1: at(lerp(v0, v1, v)); rad_ = lambda v, r0=r0, r1=r1, prof=prof: lerp(r0, r1, v) * prof(v) * (1 + (0.045 * math.sin(v * 130) if v > 0.82 else 0))
            bi, bj = bones[i], bones[i + 1]; tube_ = tubef(path, rad_)

            def worn(u, v, c, ns=ns, hc=hc, tube_=tube_):      # a darned heel on the plain ones; soot below, floor dirt, dark where the knot pulls it in
                p = tube_(u, v); un = -math.sin(math.tau * u) if flip else 0.0; q = noise.noise(p * 9)
                c = mix(c, hc, smooth01((0.24 - math.hypot((((u + 0.25) % 1) - 0.5) * 0.85, (v - 0.55) * 0.75)) / 0.05)) if not ns else c
                c = mix(c, C('#2a2420'), min(0.8, 0.62 * smooth01((un + 0.35) / 1.0) + 0.4 * smooth01((0.24 - p.z) / 0.2) * (0.6 + q) + 0.25 * max(0.0, q) * (ns < 3))); return dark(c, 1 - 0.55 * max(smooth01((0.13 - v) / 0.13), smooth01((v - 0.88) / 0.12)))
            surf(m, tube_, (12 if i < 3 else 9) if flip else 11, fill(bands(st), 0.14 if not ns else 0.2), bi, closed=True, w=lambda u, v, bi=bi, bj=bj: {bi: 1 - 0.5 * smooth01((v - 0.72) / 0.28), bj: 0.5 * smooth01((v - 0.72) / 0.28)} if v > 0.72 else {bi: 1.0}, out=lambda p, path=path: min((path(q / 8) for q in range(9)), key=lambda c: (c - p).length), shade=worn)
            if i and (flip or i != 3):     # (the hood is gathered over the last one) the knot: two fat turns that cross over one another, and one end left out: a whole small sock
                p = pts[i]; d = (at(v0 + 0.02) - at(v0 - 0.02)).normalized(); pa = SO[so[i - 1]]; s = d.cross(V((0, 0, 1))); s = s.normalized() if s.length > 0.2 else V((1, 0, 0)); u = s.cross(d)
                for q, (c, c2) in enumerate(((pa[0], pa[1]), (hc, a))):
                    ph = 0.6 * i + math.pi * q; wrap = lambda x, ph=ph: (lambda g: p + (s * math.cos(g) + u * math.sin(g)) * r0 * 0.9 + d * r0 * 0.34 * math.sin(g + ph))(math.tau * x); nn = 8; vs, cs = [], []
                    for x in range(nn):
                        o = wrap(x / nn); e = (o - p).normalized(); lift_ = 1 + 0.12 * math.sin(math.tau * x / nn * 2 + ph)
                        for y in range(4):
                            g = math.tau * (y + 0.5) / 4; vs.append(o + (e * math.cos(g) + d * math.sin(g)) * r0 * 0.38 * lift_); cs.append(mix(c, c2, 0.0) if y in (0, 3) else dark(c, 0.72))
                    m.mesh(vs, [(x * 4 + y, ((x + 1) % nn) * 4 + y, ((x + 1) % nn) * 4 + (y + 1) % 4, x * 4 + (y + 1) % 4) for x in range(nn) for y in (0, 2, 3)], cs, bi, 'cloth', 180, fix=True)
                if i in ((2, 5) if flip else (1, 2)):
                    sg = 1 if i % 2 else -1; sock(p, (s * sg * 0.95 + V((0, 0.25 if flip else -0.1, 0))).normalized(), r0, bi, SO[so[i - 1]], 1 if flip else -1)

    def sock(p, e, r0, bn, cols, ty):      # the end of a sock that would not go into the knot: ribbed cuff, a leg that hangs, a turned heel, a flat round toe on the floor
        ca, cb_, ch, ns = cols; R = r0 * 1.05; q0 = p + e * r0 * 0.72; fl = max(R * 0.42, p.z - R * 2.3); f_ = V((e.x * 0.55, ty * 0.9, 0)).normalized()
        k0 = q0 + e * R * 0.95 + V((0, 0, R * 0.1)); h = V((k0.x + e.x * R * 0.55, k0.y + e.y * R * 0.55, max(fl, p.z - R * 1.5))); tp = curve([q0, k0, h, h + f_ * R * 0.95 + V((0, 0, (fl - h.z) * 0.7)), h + f_ * R * 1.95 + V((0, 0, fl - h.z))])
        tr = track([0, 0.07, 0.2, 0.42, 0.52, 0.66, 0.86, 1.0], [0.5, 0.42, 0.36, 0.44, 0.5, 0.42, 0.45, 0.42]); rr = lambda v: R * tr(v) * (1.0 if v < 0.84 else math.sqrt(max(0.0004, 1 - ((v - 0.84) / 0.16) ** 2)))
        def fn(u, v):
            q = tp(v); t = (tp(min(1, v + 0.02)) - tp(max(0, v - 0.02))).normalized(); s_ = t.cross(V((0, 0, 1))); s_ = s_.normalized() if s_.length > 0.15 else f_.cross(V((0, 0, 1))).normalized(); n = s_.cross(t); g = math.tau * u; ft = smooth01((v - 0.55) / 0.2)
            hl = 0.34 * R * max(0.0, 1 - abs(v - 0.5) / 0.14) * max(0.0, -f_.dot((s_ * math.cos(g) + n * math.sin(g))))
            return q + s_ * math.cos(g) * rr(v) * (1 + 0.2 * ft) + n * math.sin(g) * rr(v) * (1 - 0.26 * ft) - f_ * hl
        def sh(u, v, c):
            q = fn(u, v); heel = smooth01((-f_.dot((q - tp(v)).normalized()) - 0.05) / 0.3) * smooth01((0.17 - abs(v - 0.5)) / 0.05); c = mix(c, ch, heel); c = mix(c, C('#2a2420'), 0.55 * smooth01((0.16 - q.z) / 0.16) + 0.25 * max(0, noise.noise(q * 11))); return dark(c, 1 - 0.5 * smooth01((0.12 - v) / 0.12))
        st = [(0, cb_), (0.17, ca)] + ([(0.27, cb_), (0.36, ca)] if ns else [(0.29, dark(ca, 0.8)), (0.33, ca)]) + [(0.7, cb_), (0.76, ch)]
        surf(m, fn, 10, [z for z in fill(bands(st), 0.1) if z[0] < 0.87] + [(0.92, ch), (0.97, ch), (1.0, dark(ch, 0.92))], bn, closed=True, out=lambda q: min((tp(k / 12) for k in range(13)), key=lambda z: (z - q).length), shade=sh, thr=180)
    chain(NK, RN, nk, [0, 2, 1, 5], False); chain(TL, RT, tl, [3, 4, 7, 6, 9, 10, 8, 11], True)
    # belly knot where neck and tail meet
    m.torus(NK[0] + V((0.03, 0, 0.0)), 0.13, 0.066, SO[3][2], 'body', rot=(40, 70, 0), mat='cloth', n=10, m=5)
    # ---- a bell on the last one
    e = (TL[8] - TL[7]).normalized(); c = TL[8] + e * 0.08; m.torus(TL[8] + e * 0.015, 0.05, 0.026, RED_, 'bell', rot=(0, 90, 18), mat='cloth', n=10, m=5); m.ball(c + e * 0.02 + V((0, 0, 0.005)), 0.072, BRASS_, 'bell', mat='gloss', sub=2); m.torus(c + e * 0.02 + V((0, 0, 0.005)), 0.071, 0.01, dark(BRASS_, 0.6), 'bell', mat='gloss', n=14, m=4)
    # ---- the hood: the cuff of the head sock, turned back like a cobra's
    first = len(m.pieces); NV = 0.63; nat = curve(NK); nc = nat(NV); nd = (nat(NV + 0.02) - nat(NV - 0.02)).normalized(); nb_ = V((0, 1, 0)); nb_ = (nb_ - nd * nb_.dot(nd)).normalized()
    big_1 = lambda p: NK[4] + (V(p) - NK[4]) / 1.24
    def HD(u, v):                   # a cobra's: broad at the shoulders, swept forward, tucked in under the chin; six soft pleats, and the cuff has gone wavy with age
        a = math.tau * u; ca, sa = math.cos(a), math.sin(a); dn = smooth01(-sa); w = v * v * 0.01 * math.sin(2 * a + 0.6); fold = 0.014 * v * (1 - 0.35 * v) * math.cos(4 * a)
        x = ca * (0.12 + 0.28 * v ** 0.75 + w) * (1 - 0.34 * dn * v); z = sa * (0.12 + (0.18 + 0.045 * dn) * v ** 0.75 + w)
        return V((x, 0.05 + 0.13 * v * (1 - 0.3 * v) + 0.04 * sa - 0.15 * ca * ca * v ** 1.5 - 0.15 * dn * v + fold, 1.13 + z - 0.02 * v))
    def collar(u, r, up_=0.0):      # round the neck, where the hood is gathered in
        a = math.tau * u; return nc + (V((1, 0, 0)) * math.cos(a) + nb_ * math.sin(a)) * r + nd * up_
    VM = 2.2
    def hood(u, q):                 # inside, over a fat rolled rim, and down the back to the neck: one skin with nothing to look into
        v = q * VM
        if v <= 1.0:
            return HD(u, v)
        e0, e1 = HD(u, 1.0), HD(u, 0.86); o = (e0 - e1); o = o.normalized(); bk = V((0, 1, 0)); bk = (bk - o * bk.dot(o)).normalized()
        if v <= 1.2:
            g = math.pi * (v - 1.0) / 0.2; return e0 + o * 0.03 * math.sin(g) + bk * 0.026 * (1 - math.cos(g))
        t = (v - 1.2) / (VM - 1.2); p0 = e0 + bk * 0.052; a = math.tau * u; p3 = big_1(collar(u, 0.15)); p2 = big_1(collar(u, 0.21, 0.17)); p1 = p0 + bk * 0.13 - o * 0.05
        pl = 0.012 * math.cos(12 * math.pi * u) * math.sin(math.pi * t)
        k = 1 - t; return p0 * k ** 3 + p1 * 3 * k * k * t + p2 * 3 * k * t * t + p3 * t ** 3 + o * pl
    def hoodc(u, q, c):
        v = q * VM; pl = 0.5 + 0.5 * math.cos(12 * math.pi * u); lo = max(0.0, -math.sin(math.tau * u))
        if v < 0.9999:
            return dark(c, lerp(0.55, 1.0, smooth01(v * 1.6)) * lerp(1.0, 0.8, (1 - pl) * v))
        if c[0] > 0.4:
            return mix(dark(c, 0.9 + 0.12 * pl), C('#7a5018'), 0.4 * lo)
        t = max(0.0, (v - 1.2) / (VM - 1.2)); c = mix(mix(HOOD, C('#7a62cc'), 0.35 + 0.4 * pl), dark(HOOD, 0.42 + 0.3 * pl), smooth01((t - 0.12) / 0.85)); return mix(c, C('#241c1c'), 0.5 * lo)
    GO = C('#ffc12a'); hr = [(0, HEA), (0.24, HOOD), (0.44, GO), (0.56, HOOD), (0.8, GO), (1.199, HOOD)]
    surf(m, hood, 36, fill(bands([(v / VM, c) for v, c in hr]), 0.107), 'head', closed=True, out=lambda p: V((p.x * 0.72, 0.1 if p.y > 0.1 else 0.12, 1.13 + (p.z - 1.13) * 0.72)), shade=hoodc, thr=180,
         w=lambda u, q: (lambda t: {'head': 1 - 2 * t, 'n3': 2 * t} if t < 0.5 else {'n3': 2 - 2 * t, 'n2': 2 * t - 1})(max(0.0, min(1.0, (q * VM - 1.25) / (VM - 1.25)))))
    surf(m, lambda u, v: big_1(collar(u, 0.14 + 0.034 * math.sin(math.pi * v) + (0.006 if int(u * 20 + 0.5) % 2 else 0), 0.055 - 0.11 * v)), 20, [(0, GO), (0.33, GO), (0.67, GO), (1, GO)], 'n2', closed=True, out=big_1(nc), shade=lambda u, v, c: dark(c, 0.5 if int(u * 20 + 0.5) % 2 else 1.0), thr=180)      # a ribbed cuff over the join
    U0, U1, T0, T1 = 0.1, 0.215, 1.38, 1.72                                    # darned once, by somebody who minded: a woven patch on the shoulder, where one walks up behind it
    def hoff(u, v, k):
        p = hood(u, v / VM); n_ = (hood(u + 0.01, v / VM) - p).cross(hood(u, (v + 0.02) / VM) - p).normalized(); return p + n_ * (k if n_.y > 0 else -k)
    surf(m, lambda u, v: hoff(lerp(U0, U1, u), lerp(T0, T1, v), 0.012), 6, bands([(0, C('#1f9a8c')), (0.25, C('#e8dcb4')), (0.5, C('#1f9a8c')), (0.75, C('#e8dcb4'))]), 'head', out=(0.1, -3.0, 1.2), shade=lambda u, v, c: dark(c, 0.6 if int(u * 6 + 0.5) % 2 else 1.05), w=lambda u, v: {'head': 0.6, 'n3': 0.4})
    for k in range(10):                                                         # and its stitches
        sd, x = divmod(k, 5); x = (x + 0.5) / 5; hw = 0.008
        ps = [(lerp(U0, U1, x) + i * hw, (T0 if sd == 0 else T1) + j * 0.045) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; ps = [hoff(u, v, 0.02) for u, v in ps]
        n_ = (ps[1] - ps[0]).cross(ps[2] - ps[1]); m.mesh(ps, [(0, 1, 2, 3) if n_.y > 0 else (3, 2, 1, 0)], CRE, 'head', 'cloth', 180, w=[{'head': 0.6, 'n3': 0.4}] * 4)
    # ---- the head: a hand's worth of grey work sock
    HT = track([0, 0.03, 0.1, 0.24, 0.42, 0.56, 0.655, 0.69, 0.74, 0.86, 0.95, 1.0], [0.0, 0.075, 0.12, 0.155, 0.124, 0.09, 0.07, 0.068, 0.08, 0.078, 0.052, 0.0]); HB = track([0, 0.1, 0.3, 0.6, 0.9, 1.0], [0.0, 0.07, 0.085, 0.062, 0.05, 0.0])
    HW = track([0, 0.03, 0.1, 0.24, 0.42, 0.56, 0.655, 0.69, 0.74, 0.86, 0.95, 1.0], [0.0, 0.09, 0.14, 0.182, 0.192, 0.186, 0.172, 0.17, 0.18, 0.165, 0.11, 0.0]); SEAM, HEEL = 0.675, 0.25
    def hd(u, v):                   # heel, foot and toe cap, drawn on from the back; the seams lean as they do on a sock pulled over a hand
        a = math.tau * u; ca, sa = math.cos(a), math.sin(a); sl = (0.05 * sa * smooth01(v / 0.2) * smooth01((1 - v) / 0.3)) * (1.0 if v > 0.45 else -1.4)
        return V((HW(v) * math.copysign(abs(ca) ** 0.86, ca), 0.045 - 0.645 * v + sl, 1.24 - 0.01 * v + sa * (HT(v) if sa > 0 else HB(v)) + 0.006 * noise.noise(V((ca * 2, sa * 2, v * 7)))))
    OCH, WOR = C('#c2813a'), C('#a9adbd')
    def hdc(u, v, c):               # rubbed pale on the brow and the muzzle, darned toe, dirt along the lip
        p = hd(u, v); sa = math.sin(math.tau * u); q = noise.noise(p * 11); q2 = noise.noise(p * 23 + V((5, 1, 2)))
        if v < SEAM - 0.0002 and v > HEEL:
            c = mix(c, WOR, max(0.0, min(0.75, 0.9 * q + 0.5 * q2 + 0.25 * sa)) * smooth01((sa + 0.1) / 0.6)); c = dark(c, 1 - 0.5 * smooth01((v - SEAM + 0.05) / 0.05) - 0.35 * smooth01((HEEL + 0.04 - v) / 0.04))
        elif v <= HEEL:
            c = mix(c, C('#e8c07a'), max(0.0, min(0.6, 0.9 * q + 0.15))); c = dark(c, 1 - 0.35 * smooth01((v - HEEL + 0.05) / 0.05))
        else:
            c = dark(c, 1 - 0.28 * smooth01((SEAM + 0.05 - v) / 0.05)); c = mix(c, C('#ff8a70'), max(0.0, min(0.5, 0.8 * q + 0.35 * sa)))
        return mix(c, C('#2a2028'), 0.7 * smooth01((0.05 - sa) / 0.4))
    surf(m, hd, 20, [r for r in fill(bands([(0, OCH), (HEEL, HEA), (SEAM, RED_)]), 0.09)], 'head', closed=True, out=lambda p: V((0, max(-0.5, min(-0.05, p.y)), 1.24)), shade=hdc, thr=180)
    def hq(u, v, du, dv, k, ang=0.0, col=CRE):        # one stitch, laid flat on the wool
        ca, sa = math.cos(ang), math.sin(ang); ps = []
        for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            x, y = i * du, j * dv; p = hd(u + (x * ca - y * sa) / 6.0, v + (x * sa + y * ca) / 0.645 * 0.16); o = V((p.x, 0, p.z - 1.2)).normalized(); ps.append(p + o * k)
        m.mesh(ps, [(0, 1, 2, 3) if (ps[1] - ps[0]).cross(ps[2] - ps[1]).dot(ps[0] - V((0, ps[0].y, 1.2))) > 0 else (3, 2, 1, 0)], col, 'head', 'cloth', 180)
    for k in range(9):              # thick stitches across the toe seam and the heel seam, all by the same impatient hand
        u = 0.02 + 0.46 * (k + 0.15 * math.sin(k * 5)) / 8; hq(u, SEAM, 0.045, 0.16, 0.008, 0.3 * math.sin(k * 7)); hq(u, HEEL, 0.04, 0.13, 0.008, 0.25 * math.sin(k * 3 + 1), C('#e9b44a') if k % 4 else CRE)
    for k in range(6):              # a seam from the toe to the brow
        v = 0.36 + 0.29 * (k + 0.5) / 6; hq(0.25 + 0.006 * math.sin(k * 4), v, 0.17, 0.035, 0.007, 0.35 * math.sin(k * 2.7), dark(CRE, 0.92)); hq(0.25, v + 0.024, 0.02, 0.1, 0.004, 0.0, dark(HEA, 0.35))
    for k in range(8):              # the darn on the toe: mustard one way, teal over it the other
        hq(0.15 + 0.022 * k, 0.86 + 0.008 * math.sin(k * 2), 0.03, 0.22, 0.005, 0.0, C('#ffb040')) if k < 4 else hq(0.183, 0.822 + 0.026 * (k - 4), 0.26, 0.028, 0.008, 0.06, C('#2fb0a4'))
    for k in range(12):             # pilling
        u, v = (0.06 + 0.38 * ((k * 0.618) % 1)), 0.3 + 0.34 * ((k * 0.37 + 0.1) % 1); p = hd(u, v); o = V((p.x, 0, p.z - 1.2)).normalized(); m.cone(p - o * 0.004, p + o * 0.013, 0.013 + 0.005 * math.sin(k), 0.0, WOR, 'head', n=4, mat='cloth', cap=False, thr=180)
    JT = track([0, 0.12, 0.5, 0.85, 1.0], [0.0, 0.05, 0.03, 0.03, 0.0]); JB = track([0, 0.1, 0.3, 0.7, 0.9, 1.0], [0.0, 0.05, 0.075, 0.06, 0.045, 0.0]); JW = track([0, 0.08, 0.3, 0.6, 0.86, 0.95, 1.0], [0.0, 0.09, 0.15, 0.168, 0.14, 0.09, 0.0])
    jw = lambda u, v: V((JW(v) * math.cos(math.tau * u), 0.02 - 0.55 * v, 1.085 - 0.02 * v + 0.03 * smooth01((v - 0.7) / 0.3) + math.sin(math.tau * u) * (JT(v) if math.sin(math.tau * u) > 0 else JB(v))))
    surf(m, jw, 16, fill(bands([(0, HEA), (0.82, dark(RED_, 0.8))]), 0.125), 'jaw', closed=True, out=lambda p: V((0, max(-0.45, min(-0.05, p.y)), 1.075)), thr=180,
         shade=lambda u, v, c: (lambda p, d: mix(mix(c, WOR, max(0.0, min(0.5, noise.noise(p * 13)))), C('#2a2220'), min(0.85, 0.75 * d + 0.3 * max(0.0, noise.noise(p * 9)) * d)))(jw(u, v), smooth01((0.35 - math.sin(math.tau * u)) / 1.1)))
    FELT = C('#c01830'); m.ell((0, -0.31, 1.178), (0.165, 0.245, 0.028), dark(FELT, 0.6), 'head', fuse=None, mat='cloth', sub=2); m.ell((0, -0.29, 1.117), (0.145, 0.21, 0.03), FELT, 'jaw', rot=(-6, 0, 0), fuse=None, mat='cloth', sub=2)
    m.ell((0, -0.1, 1.15), (0.1, 0.07, 0.05), C('#ff4a5a'), 'head', fuse=None, mat='lamp', sub=1)
    for k in range(14):             # teeth: whatever was in the button box, sewn in by feel. One has come out
        if k == 9:
            continue
        r1, r2, r3 = math.sin(k * 4.1), math.sin(k * 7.7 + 1), math.sin(k * 2.3 + 2); a = rad(200 + 140 * (k + 0.22 * r2) / 13); L_ = 0.05 + 0.022 * r1; p = V((math.cos(a) * 0.18, -0.33 + math.sin(a) * 0.245, 1.212 - L_ / 2))
        m.box(p, (0.013 + 0.003 * r3, 0.012, L_), light(mix(CRE, C('#e0b86a'), 0.25 + 0.25 * r3), 0.3), 'head', rot=(10 * math.sin(a) + 8 * r3, 13 * r2, math.degrees(a) + 90), mat="gloss", taper=(1.9, 1.5))
    # ---- one googly eye, one button
    c = V((0.115, -0.2, 1.385)); q0 = len(m.pieces); m.ell(c + V((0, 0.045, -0.008)), (0.13, 0.118, 0.132), HEA, 'head', fuse=None, mat='cloth'); m.orb(c, 0.128, (0.1, -1, 0.35), 'head', iris='#a8ff3a', white=C('#fffaf0'), pupil=0.5, iris_r=0.74, glow=True, lid=dark(HEA, 0.8), lid_open=48, lid_tilt=14, lidbone='lids', n=14, lid_mat='cloth', low=-62)
    button(m, V((-0.105, -0.275, 1.37)), (-0.2, -1, 0.62), 0.108, ORG, 'head', thread=C('#a8ff3a'), k=16, tmat='glow')
    q1 = len(m.pieces); m.ell((-0.112, -0.135, 1.375), (0.126, 0.118, 0.122), OCH, 'head', fuse=None, mat='cloth')
    for pc, a, b in ((m.pieces[q0], HEA, WOR), (m.pieces[q1], OCH, C('#eccb86'))):      # rubbed bare on top, grubby below
        pc['vc'] = [mix(mix(a, b, max(0.0, min(0.8, 0.35 + 0.9 * noise.noise(q * 12)))), C('#2a2028'), 0.6 * smooth01((1.36 - q.z) / 0.08)) for q in pc['v']]
    for k in range(6):              # the heel is somebody else's: sewn on round the edge
        a = rad(-10 + 34 * k); p = V((-0.112 + 0.128 * math.cos(a) * 0.9, -0.105 + 0.03 * math.sin(k * 4), 1.375 + 0.124 * math.sin(a) * 0.93)); o = V((math.cos(a), 0, math.sin(a))); m.box(p + o * 0.012, (0.014, 0.055, 0.012), CRE, 'head', rot=(0, 90 - math.degrees(a), 14 * math.sin(k * 5)), mat='cloth')      # the button sits in the wool, under a cuff folded down hard towards the nose
    bw = curve([(-0.232, -0.17, 1.44), (-0.2, -0.235, 1.485), (-0.115, -0.29, 1.497), (-0.03, -0.35, 1.45), (0.002, -0.37, 1.4)])
    surf(m, lambda u, v: (lambda p, g, r: p + V((0.1 * math.cos(g) * r, -math.cos(g) * r, math.sin(g) * r * 1.25)))(bw(v), math.tau * u, lerp(0.016, 0.036, smooth01(v / 0.8)) * (1 if v < 0.95 else 0.5) * (1 if v > 0.02 else 0.4)), 8, fill([(0, HEA), (0.12, dark(HEA, 0.7)), (1, dark(HEA, 0.5))], 0.17), 'head', closed=True, out=lambda q: min((bw(k / 10) for k in range(11)), key=lambda z: (z - q).length), shade=lambda u, v, c: light(c, 0.16) if 0.1 < u < 0.4 and int(v * 6 + 0.5) % 2 else c, thr=180)
    m.ctube([V((-0.19, -0.13, 1.47)), V((-0.11, -0.2, 1.49)), V((-0.03, -0.26, 1.46))], [0.04, 0.062, 0.05], dark(HEA, 0.62), 'head', mat='cloth', n=7, sub=2)
    # ---- wool down the back of its neck
    for k in range(8):
        v = k / 7; p = V((0, 0, 0)).lerp(V((0, 0, 0)), 0); p = curve([(0, -0.16, 1.385), (0, -0.05, 1.395), (0, 0.05, 1.34)])(v)
        for sx in (-1, 0, 1):
            m.shard(p + V((sx * 0.035, 0, -0.01)), (sx * 0.4 + 0.12 * math.sin(k * 3), 0.25 + 0.5 * v, 1.0 - 0.4 * v), (0, -1, 0.4), 0.18 - 0.035 * abs(sx) + 0.03 * math.sin(k * 5), 0.034, prof='lock', col=(dark(ORG, 0.6), ORG, light(ORG, 0.3)), bone='head', mat='cloth', closed=True, curl=0.35, bend=0.2 * sx)
    # ---- fangs: two darning needles, still threaded
    for sx in (1, -1):
        o = V((sx * 0.112, -0.47, 1.185)); m.torus(o + V((0, 0, 0.005)), 0.036, 0.017, C('#ff5a78'), 'head', mat='cloth', n=9, m=4)
        m.ctube([o + V((0, 0, 0.02)), o + V((sx * 0.012, -0.045, -0.11)), o + V((sx * 0.012, -0.035, -0.24)), o + V((sx * 0.0, 0.035, -0.375))], [0.036, 0.038, 0.028, 0.002], [C('#c8b48a'), C('#fffaf0'), C('#fffaf0'), C('#ffffff')], 'head', n=8, sub=2, mat='gloss', caps=False, tint=0.0)
        disc(m, o + V((sx * 0.014, -0.0765, -0.055)), (0, -1, -0.1), 0.012, INK_, 'head', 'gloss', 6, lift=0.004, sx=0.6)
    m.ctube([V((0.126, -0.55, 1.13)), V((0.07, -0.57, 1.045)), V((-0.02, -0.575, 1.03)), V((-0.09, -0.565, 1.07)), V((-0.126, -0.55, 1.13))], 0.008, C('#1fb0d8'), 'head', n=4, sub=2, mat='cloth', caps=False)
    # ---- a ribbon for a tongue
    ta = curve([(0, -0.2, 1.135), (0, -0.4, 1.16), (0, -0.56, 1.15), (0, -0.7, 1.08), (0, -0.8, 1.06)])
    def tng(sx):                    # cupped down the middle, thin to a point at each tip
        def fn(u, v):
            k = max(0.0, (v - 0.62) / 0.38); hw = (0.034 + 0.024 * smooth01(v / 0.4)) * (1 if k <= 0 else (1 - k) ** 0.75 * 0.98 + 0.02); mid = 0.095 * k ** 1.15; x = mid + (u * hw if k <= 0 else (u - 0.5 * min(1.0, k * 3)) * hw * (1 + 0.35 * min(1.0, k * 3)))
            return ta(v) + V((sx * x, 0, 0.024 * abs(u) ** 1.5 * (1 - k) + 0.03 * k * k))
        return fn
    for sx in (1, -1):
        surf(m, tng(sx), 2, fill([(0, C('#4a0818')), (0.35, C('#c81c40')), (0.62, C('#ff4a6a')), (1, C('#ffb0b4'))], 0.135), 'tg1', back=0.7, thick=0.014, out=lambda p: p - V((0, 0, 1)), shade=lambda u, v, c: dark(c, 0.5) if u < 0.1 and v < 0.7 else c, thr=180, w=lambda u, v: {'tg1': 1 - smooth01((v - 0.45) / 0.2), 'tg2': smooth01((v - 0.45) / 0.2)})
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
