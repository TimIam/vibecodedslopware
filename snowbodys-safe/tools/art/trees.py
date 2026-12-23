"""Snow-laden conifers. Every bough is a drooping hand of needles (a saw-toothed fan) with its own pillow of snow.
Used by props/pine_*.py; call conifer(Prop, ...) for more shapes."""
from kit import *

UP = Vector((0, 0, 1))


class _Bag:
    """Vertices of one material collected from many boughs."""
    def __init__(self): self.v, self.f, self.n, self.t = [], [], [], []
    def add(self, V, F, N, T):
        k = len(self.v); self.v += V; self.f += [tuple(i + k for i in f) for f in F]; self.n += N; self.t += T


def _normals(V, F):
    N = [Vector((0, 0, 0)) for _ in V]
    for f in F:
        n = (V[f[1]] - V[f[0]]).cross(V[f[2]] - V[f[0]])
        if len(f) == 4:
            n += (V[f[2]] - V[f[0]]).cross(V[f[3]] - V[f[0]])
        for i in f:
            N[i] += n
    return [n.normalized() if n.length > 1e-12 else UP.copy() for n in N]


def _rings(m, n, tip=True):
    """Faces of n rings of m vertices, top to bottom, with one apex vertex first."""
    F = [(0, 1 + k, 1 + (k + 1) % m) for k in range(m)] if tip else []
    o = 1 if tip else 0
    return F + [(o + j * m + k, o + (j + 1) * m + k, o + (j + 1) * m + (k + 1) % m, o + j * m + (k + 1) % m) for j in range(n - 1) for k in range(m)]


def bough(rnd, needles, snow, base, az, L, W, droop, thick, teeth=5, st=5, lift=.12, curl=.14, light=1.0, roll=0.0, dark=0.0, shoulder=True):
    """base: where it leaves the trunk; az: heading; L, W: length and half width; droop: how far the snow bends it."""
    out = Vector((math.cos(az), math.sin(az), 0)); side = Vector((-math.sin(az), math.cos(az), 0)); sd = rnd.random() * 99
    side = (side + UP * roll).normalized()
    bendy = rnd.uniform(-.12, .12)

    def mid(s):
        return base + out * (L * s * (1 - .10 * droop * s)) + side * (bendy * L * s * s) + UP * (L * (lift * s - droop * s * s * (1 - .28 * s) + curl * s ** 6))

    def half(s):                    # broad past the middle, blunt near the trunk, a soft point at the tip
        return W * (.30 + .95 * math.sin(math.pi * min(1, s * .86 + .06)) ** .9) * (1 if s < .7 else math.sqrt(max(0, 1 - ((s - .7) / .32) ** 2)) * .92 + .08)

    # --- needles: centre line, then a saw-toothed edge on each side
    V, T, F = [], [], []
    nc = teeth + 1; m = teeth * 2
    for i in range(nc + 1):
        s = i / nc
        V.append(mid(s) + UP * (.012 * L)); k = (.30 + .55 * s) * (1 - dark); T.append((k, k, k))
    for sg in (1, -1):
        e0 = len(V)
        for i in range(m + 1):
            s = .04 + .90 * i / m; w = half(s); c = mid(s)
            if i % 2:                                   # a sprig tip: longer, swept forward, hanging
                j = 1 + rnd.uniform(-.16, .20); q = c + side * sg * w * 1.14 * j + out * (L * .12 * j) - UP * (w * (.55 + .30 * rnd.random()) + .02 * L)
                k = (.70 + .34 * s) * light * rnd.uniform(.88, 1.14)
            else:                                       # the notch between two sprigs
                q = c + side * sg * w * .84 - UP * (w * .30); k = .50 + .30 * s
            k *= 1 - dark; V.append(q); T.append((k * .94, k, k * .98 + .02 * s))
        for i in range(m):                              # stitch the edge to the centre line
            a, b = e0 + i, e0 + i + 1; ca, cb = round(i / m * nc), round((i + 1) / m * nc)
            F.append((ca, a, b) if sg < 0 else (ca, b, a))
            if ca != cb:
                F.append((ca, b, cb) if sg < 0 else (ca, cb, b))
    N = _normals(V, F)
    needles.add(V, F, [(n * .55 + UP * .35 + (v - base).normalized() * .5).normalized() for n, v in zip(N, V)], T)
    if not thick:
        return
    # --- snow: a lumpy pillow lying along the top, leaving the sprig tips bare
    V, T, F = [], [], []
    prof = [(-1, -.10), (-.62, .70), (0, 1), (.62, .70), (1, -.10)] if shoulder else [(-1, -.10), (0, 1), (1, -.10)]
    k = len(prof); cool = np.array([.88, .94, 1.0])
    for i in range(st + 1):
        s = .05 + .90 * i / st
        w = half(s) * (.66 + .26 * noise.noise(Vector((s * 4.1, sd, 0)))) * (.45 if i == st else .8 if i == 0 else 1)
        h = thick * (1 + .25 * (-1) ** i * (1 if shoulder else 0)) * (.72 + .62 * math.sin(math.pi * min(1, .15 + s * .8))) * (1 + .38 * noise.noise(Vector((s * 3.4, sd, 5)))) * (.42 if i == st else .75 if i == 0 else 1)
        c = mid(s) + (out * L * .035 - UP * thick * .3 if i == st else Vector((0, 0, 0)))
        sh = .50 + .5 * float(sm(0, .45, s))
        for x, z in prof:
            V.append(c + side * x * w - UP * (abs(x) ** 1.6 * w * .30) + UP * (h * z + .012 * L))
            a = np.array([.56, .70, .93]) if z < 0 else np.array([.90, .95, 1.0]) if z < 1 else np.ones(3)
            T.append(tuple(a * sh * (cool + (1 - cool) * sh) * (1 - dark * .5)))
    for i in range(st):
        for j in range(k - 1):
            a = i * k + j; F.append((a, a + k, a + k + 1, a + 1))
    F += [(st * k + j + 1, st * k + j, st * k + k // 2) for j in range(k - 1) if k // 2 not in (j, j + 1)] + [(st * k + k - 1, st * k + k // 2, st * k)]   # the nose
    heart = mid(.42) - UP * (thick * .9 + W * .25)                   # shade it as one soft lump, so the few triangles do not show
    round_ = lambda v: Vector(((v - heart).dot(out) / (L * .55), (v - heart).dot(side) / (W * .8), max(.12, (v - heart).z / (thick * 1.6 + W * .35))))
    N2 = [(out * q.x + side * q.y + UP * q.z * 1.15).normalized() for q in map(round_, V)]
    snow.add(V, F, [(n * .42 + q * .58 + UP * .08).normalized() for n, q in zip(_normals(V, F), N2)], T)


def conifer(p, height, radius, tiers, bare=.55, trunk=.16, droop=(.75, .5), snow=(.17, .09), per=(6, 3), teeth=(5, 3), st=(5, 3), taper=1.0, width=.40,
            axis=None, colour='#2f6a4c', core=.42, base_drift=.55, top=.6, gap=.12, tight=.16, jitter=.1, crown=1.0, belly=0.0):
    """height, radius (of the lowest boughs) in metres; pairs are (bottom, top) values; axis(z) -> (x, y) bends the trunk."""
    r = p.rnd; needles, white = _Bag(), _Bag(); ax = axis or (lambda z: (0, 0))
    at = lambda z: Vector((*ax(z), z))
    # trunk: a little flare at the ground, bends with the axis
    zs = [-.12, .10, .45, bare + .5, height * .5, height * .86]
    p.tube([at(z) for z in zs], [trunk * 1.75, trunk * 1.28, trunk, trunk * .88, trunk * .55, .03], 'srf_bark', '#6d5444', seg=9, caps=False, dirt=.25, wear=0, bottom='#4f3d33', ao=0)
    # the dark inside of the tree: never seen as a shape, but it stops the sky showing through
    C, F = [], []; rows, sg = 5, 7
    for i in range(rows, -1, -1):
        t = i / rows; z = bare * .95 + (height * .93 - bare) * t; rr = core * radius * ((1 - t) ** taper) * (1 if i else .55) * (1 - .35 * t) + .015
        for k in range(sg):
            a = 2 * math.pi * (k + .5 * (i % 2)) / sg; C.append(at(z) + Vector((math.cos(a) * rr, math.sin(a) * rr, 0)))
    F = _rings(sg, rows + 1, tip=False) + [(rows * sg, rows * sg + k + 1, rows * sg + k)[::1] for k in range(1, sg - 1)]
    needles.add(C, F, [((v - at(v.z)).normalized() * .9 + UP * .2).normalized() for v in C], [(.17, .19, .22)] * len(C))
    phase = r.random() * 6
    # tiers sit closer together where the boughs are shorter, so the crown is as full as the skirt
    wide = lambda f: radius * (((1 - f) ** taper) * (1 - tight) + tight) * (1 + belly * math.sin(math.pi * min(1, f * 1.6)))
    fs = [0.0]
    for _ in range(4):
        fs = fs[:1]; acc = 0
        for i in range(tiers - 1):
            acc += wide(min(1, i / tiers)) + gap * radius; fs.append(acc)
        fs = [q / acc for q in fs]
    for i in range(tiers):
        t = i / max(1, tiers - 1); f = fs[i]; z = bare + .28 + (height - top * .55 - bare - .28) * f; R = wide(f)
        n = max(2, round(per[0] + (per[1] - per[0]) * t)); q = lambda a: a[0] + (a[1] - a[0]) * t
        phase += 2.39996
        for k in range(n):
            a = phase + 2 * math.pi * (k + r.uniform(-jitter, jitter) * 1.4) / n; L = R * r.uniform(1 - jitter * 1.5, 1 + jitter)
            zz = z + r.uniform(-.5, .5) * jitter * height / tiers * (1.8 - 1.2 * t)
            b = at(zz) + Vector((math.cos(a), math.sin(a), 0)) * trunk * .3
            bough(r, needles, white, b, a, L, L * width * (1.05 if n > 5 else 1.2 if n > 4 else 1.4), q(droop) * r.uniform(.88, 1.14), q(snow) * r.uniform(.75, 1.3), teeth=round(q(teeth)), st=round(q(st)),
                  light=r.uniform(.9, 1.12) * (1 + .22 * t), roll=r.uniform(-.10, .10), dark=.14 * (1 - t), shoulder=L > .75 or t < .5)
    # crown: a leader with snow clinging to it
    tip = at(height); d = (at(height) - at(height - .4)).normalized(); s1 = d.orthogonal().normalized(); s2 = d.cross(s1); m = 6
    V = [tip + d * .10]
    for j, (dz, rr) in enumerate(((top * .42, .085), (top * .95, .17))):
        for k in range(m):
            w = rr * crown * (1.25 if k % 2 else .75); a = 2 * math.pi * k / m + j * .5
            V.append(at(height - dz) + (s1 * math.cos(a) + s2 * math.sin(a)) * w - d * (.09 * crown if k % 2 else 0))
    needles.add(V, _rings(m, 2), _normals(V, _rings(m, 2)), [(1.05, 1.1, 1.08)] * len(V))
    V = [tip + d * (.12 + .03 * crown)]; w0 = snow[1] * .72 * crown + .015
    for j, (dz, rr) in enumerate(((.02, .55), (top * .30, 1.05), (top * .52, .75))):
        for k in range(m):
            a = 2 * math.pi * k / m + .3 + j * .2; w = w0 * rr * r.uniform(.85, 1.2); V.append(at(height - dz) + (s1 * math.cos(a) + s2 * math.sin(a)) * w)
    white.add(V, _rings(m, 3), _normals(V, _rings(m, 3)), [(1, 1, 1)] * (1 + m) + [(.95, .98, 1)] * m + [(.62, .76, .95)] * m)
    p.mesh(needles.v, needles.f, 'srfw_needle', colour, normals=needles.n, tint=needles.t, vary=.16, wear=0, dirt=0, ao=0, smooth=180)
    p.mesh(white.v, white.f, SNOW, SNOW_TOP, normals=white.n, tint=white.t, snow=True, ao=0)
    if base_drift:                                                             # snow banked round the trunk
        V = [Vector((*ax(0), .30))]; m = 11; lump = lambda a, k, s: 1 + k * noise.noise(Vector((math.cos(a) * 1.3, math.sin(a) * 1.3, p.seed + s)))
        for j, (rr, z) in enumerate(((trunk * 1.2, .27), (base_drift * .62, .13), (base_drift * 1.25, -.05))):
            for k in range(m):
                a = 2 * math.pi * k / m; w = rr * (lump(a, .22, 0) if j else 1); V.append(Vector((math.cos(a) * w, math.sin(a) * w, z * lump(a, .5, 4) if z > 0 else z)))
        p.mesh(V, _rings(m, 3), SNOW, SNOW_TOP, normals=[(n * .7 + UP * .4).normalized() for n in _normals(V, _rings(m, 3))],
               tint=[(.62, .74, .93)] * (1 + m) + [(.84, .91, 1)] * m + [(1, 1, 1)] * m, snow=True, ao=0)
