# The coat of the real-look boss.
#
# Two layers. The engine grows shell fur on every mesh whose material is `fur` / `fur_spot` (docs/SPEC-REAL.md, "Fur
# (shells)"): each vertex carries (u, v) = (length as a share of fur_len, how much it hangs). On top of that the big
# shapes are modelled: HANKS, thick tapering locks of several twisted strands (a lobed, turning cross-section), laid
# in layers like the toon coat's locks and kept in the same LOCKS table, so the other back and neck options can
# re-lay them with B.shag() exactly as before.
#
# install(T) swaps the toon script's clump / lock_col / moss_saddle / LOCKS for these (T = the toon script's
# namespace).

import math
import random
import numpy as np
from mathutils import Vector, Quaternion

FUR_LEN = 1.45          # world (GLB) units: the longest shell fur (u = 1)
SOFT = 0.32             # how far a hank's normals lean towards the coat under it


def smooth01(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    return a + (b - a) * t


# ------------------------------------------------------------------------------------------------ noise

def _hash3(ix, iy, iz, seed=0):
    h = (ix * 374761393 + iy * 668265263 + iz * 2147483647 + seed * 974711) & 0xffffffff
    h = (h ^ (h >> 13)) * 1274126177 & 0xffffffff
    return ((h ^ (h >> 16)) & 0xffff) / 65535.0


def noise3(p, scale=1.0, seed=0):
    """Value noise, 0..1, at point p (any 3-sequence)."""
    x, y, z = p[0] * scale, p[1] * scale, p[2] * scale
    ix, iy, iz = math.floor(x), math.floor(y), math.floor(z)
    fx, fy, fz = x - ix, y - iy, z - iz
    fx, fy, fz = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy), fz * fz * (3 - 2 * fz)
    v = 0.0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (fx if dx else 1 - fx) * (fy if dy else 1 - fy) * (fz if dz else 1 - fz)
                v += w * _hash3(ix + dx, iy + dy, iz + dz, seed)
    return v


def fbm(p, scale=1.0, seed=0):
    return (noise3(p, scale, seed) * 0.6 + noise3(p, scale * 2.3, seed + 5) * 0.4)


# ------------------------------------------------------------------------------------------------ colour

def tint(c):
    """A coat shade (1 = the light, sun-bleached tips) as an (r, g, b) multiplier of the fur colour: dark fur is
    warmer and deeper, light fur is straw."""
    c = max(0.0, c)
    return (min(1.0, c), min(1.0, c * lerp(0.9, 1.02, min(1.0, c))), min(1.0, c * lerp(0.8, 1.06, min(1.0, c))))


MID = 0.9       # the coat's middle shade (1 = the sun-bleached ends)


def install(T):
    G = T.__dict__
    V = T.V
    GRAV, BACK = T.GRAV, T.BACK

    def lock_col(t, shade, root_k=1.0):
        """Colour along a hank (t 0 root .. 1 tip): shaded root, mid coat, sun-bleached end; times its own shade."""
        r = smooth01(0.0, 0.4, t)
        tip = smooth01(0.35, 0.95, t)
        c = lerp(lerp(MID, 0.66, root_k), MID, r)
        c = lerp(c, 1.0, tip * 0.9)
        return tint(c * shade)

    def clump(root, dirn, length, width, droop, wts, shade=1.0, curl=0.35, nrm=None, thick=0.5, sides=5, big=False,
              twist=0.0, root_k=1.0, coat=0.0, mat_name='fur', long=False, strands=None, wave=None, fur=None):
        """A hank of hair: one to three slender strands that leave the coat together, wind loosely round each other
        and taper to points of their own, bending towards `droop` as they go. Same call as the toon clump (so every
        part that calls B.clump gets hanks): dirn its way along, nrm the surface it lies on, thick how round the
        bundle is (1 = round), coat = how much the end rides the `coat` bone. strands: 1..3 (default by width:
        under 1.25 one, under 1.9 two, else three). 45 triangles a strand."""
        root, dirn, droop = Vector(root), Vector(dirn).normalized(), Vector(droop)
        nrm = (Vector(nrm) if nrm is not None else V(0, 0, 1)).normalized()
        side = dirn.cross(nrm)
        if side.length < 1e-3:
            side = dirn.cross(V(1, 0, 0))
        side.normalize()
        up = side.cross(dirn).normalized()
        if twist:
            q = Quaternion(dirn, math.radians(twist))
            side, up = q @ side, q @ up
        n = strands or (1 if width < 1.25 else 2 if width < 1.9 else 3)
        NS = 5
        TS = (0.0, 0.18, 0.42, 0.68, 0.9)
        thick = max(thick, 0.75)
        rr = random.Random(int((root.x * 131.7 + root.y * 71.3 + root.z * 37.1 + length * 11.0) * 1000) & 0xffffff)
        wv = (0.045 if wave is None else wave) * length
        ph = rr.uniform(0, 6.28)
        turn = rr.uniform(1.6, 2.8) * (1 if rr.random() < 0.5 else -1)      # how far the strands wind round the hank
        rs = width * (0.5 if n == 1 else 0.37 if n == 2 else 0.32)          # a strand's radius at its thickest
        off = width * (0.0 if n == 1 else 0.19 if n == 2 else 0.23)         # how far the strands stand from the middle
        furry = mat_name in T.FURRED

        def centre(t):
            return (root + dirn * length * t + droop * (t * t) * length * curl
                    + side * math.sin(ph + t * 6.9) * wv * t - nrm * (0.03 * length * t * t))

        def prof(t):
            return (0.78 + 0.22 * math.sin(min(1.0, t / 0.18) * math.pi / 2)) * (1 - t) ** 0.62

        for j in range(n):
            aj = ph + 2 * math.pi * j / n
            lj = 1.0 if j == 0 else rr.uniform(0.76, 0.94)                  # each strand ends at its own length
            kj = rr.uniform(0.95, 1.05)
            pts, outs = [], []
            for t in TS + (1.0,):
                a = aj + turn * t
                o = (side * math.cos(a) + up * math.sin(a) * thick)
                pts.append(centre(t * lj) + o * off * (1 - 0.6 * t))
                outs.append(o.normalized())
            vs, fs, tt, nn = [], [], [], []
            for i, t in enumerate(TS):
                p = pts[i]
                d = (pts[i + 1] - pts[max(i - 1, 0)]).normalized()
                sd = (side - d * side.dot(d)).normalized()
                ud = d.cross(sd).normalized() * (1 if up.dot(d.cross(sd)) >= 0 else -1)
                r = rs * prof(t)
                for k in range(NS):
                    a = 2 * math.pi * k / NS
                    en = sd * math.cos(a) + ud * math.sin(a)
                    vs.append(p + en * r)
                    tt.append(t * lj)
                    nn.append((en + outs[i] * (0.35 if n > 1 else 0.0) + nrm * SOFT).normalized())
            vs.append(pts[-1])
            tt.append(lj)
            nn.append(((pts[-1] - pts[-2]).normalized() * 0.7 + nrm * 0.5).normalized())
            nr = len(TS)
            for i in range(nr - 1):
                a, b = i * NS, (i + 1) * NS
                for k in range(NS):
                    fs.append((a + k, a + (k + 1) % NS, b + (k + 1) % NS, b + k))
            tipi = len(vs) - 1
            a = (nr - 1) * NS
            for k in range(NS):
                fs.append((a + k, a + (k + 1) % NS, tipi))
            w = wts
            if coat:
                w = []
                for t in tt:
                    c = coat * smooth01(0.15, 0.95, t)
                    wd = {k: x * (1 - c) for k, x in wts.items()}
                    wd['coat'] = wd.get('coat', 0) + c
                    w.append(wd)
            if furry:
                col = lambda i, co, tt=tt, kj=kj: lock_col(tt[i], shade * kj, root_k)            # noqa: E731
            else:
                col = lambda i, co, tt=tt, kj=kj: (lambda k: (k, k, k))(shade * kj * lerp(0.72, 1.0, tt[i]))   # noqa: E731
            fu = fur if fur is not None else (lambda i, co, tt=tt: (lerp(0.4, 0.14, tt[i]), 0.8))
            T.add_part(vs, fs, mat_name, w, col, normals=nn, long=long, fur=fu)

    G['lock_col'] = lock_col
    G['clump'] = clump

    # ------------------------------------------------------------------------------------------ the default coat
    # kind -> the layer's hanks (clump kwargs + 'at' the point on the body + 'angle' round it), as in the toon script

    LOCKS = {'flank': [], 'back': [], 'shoulder': [], 'ruff': []}
    MOSS_C, MOSS_R = T.MOSS_C, T.MOSS_R
    rnd = random.Random(23)

    def lay(x, a_deg, kind, **over):
        h = T.surface(x, a_deg)
        if not h:
            return
        p, n = h
        if math.hypot(p.x - MOSS_C.x, p.y - MOSS_C.y) < MOSS_R + 0.7 and p.z > 11:
            return
        hang = T.clamp(abs(a_deg) / 100)
        sy = 1 if p.y >= 0 else -1
        out = V(0, sy, 0)
        if kind == 'ruff':        # the mane round the front of the shoulders: back, out, and down on the sides
            want = BACK * 0.5 + GRAV * (0.3 + 1.0 * hang) + out * 0.15 * hang
            lift, L, W, th = 0.32, rnd.uniform(4.8, 6.2), rnd.uniform(2.0, 2.5), 0.8
            shade, root_k, curl = rnd.uniform(0.92, 1.04), 0.9, 0.42
            droop = (n * -0.15 + GRAV * (0.5 + 0.5 * hang) + BACK * 0.2).normalized()
        elif kind == 'shoulder':  # the shag over the hump and the shoulders
            want = BACK * (1.0 - 0.5 * hang) + GRAV * (0.25 + 1.1 * hang)
            lift, L, W, th = 0.26, rnd.uniform(4.0, 5.2), rnd.uniform(1.9, 2.3), 0.8
            shade, root_k, curl = rnd.uniform(0.95, 1.06), 0.85, 0.45
            droop = (n * -0.12 + GRAV * (0.3 + 0.5 * hang) + BACK * 0.15).normalized()
        elif kind == 'back':      # along the spine, lying back
            want = BACK * (1.0 - 0.5 * hang) + GRAV * (0.1 + 1.1 * hang)
            lift, L, W, th = 0.24, rnd.uniform(3.8, 5.0), rnd.uniform(1.5, 1.85), 0.8
            shade, root_k, curl = rnd.uniform(0.97, 1.08), 0.9, 0.5
            droop = (n * -0.1 + GRAV * (0.25 + 0.5 * hang) + BACK * 0.25).normalized()
        else:                     # flank: the long skirt, hanging
            want = BACK * 0.2 + GRAV * 1.2
            lift, L, W, th = 0.12, rnd.uniform(4.6, 6.4), rnd.uniform(1.5, 1.85), 0.8
            shade, root_k, curl = rnd.uniform(0.86, 0.98), 1.0, 0.25
            droop = (n * -0.3 + GRAV * 0.8).normalized()
        d = (T.tangent(n, want) + n * lift).normalized()
        d = (Quaternion(n, math.radians(rnd.uniform(-16, 16))) @ d).normalized()
        drop_ = -(d.z + droop.z * curl)
        if drop_ > 0.05:
            L = min(L, max(2.6, (p.z - 1.9) / drop_))          # the skirt clears the ground and the paws
        kw = dict(
            at=p.copy(), angle=a_deg, root=p - n * 0.5 - d * 0.25, dirn=d, length=L, width=W, droop=droop,
            wts=T.norm_w(T.torso_w(p), 3), shade=shade, curl=curl, nrm=n, thick=th, sides=6, big=kind == 'ruff',
            twist=rnd.uniform(-20, 20), root_k=root_k,
            coat={'flank': 0.85, 'back': 0.7, 'shoulder': 0.5, 'ruff': 0.3}[kind])
        kw.update(over)
        LOCKS[kind].append(kw)

    def row(kind, xs, a, jx=0.35, ja=5.0, **over):
        for x in xs:
            for s in (1, -1):
                lay(x + rnd.uniform(-jx, jx), (a + rnd.uniform(-ja, ja)) * s, kind, **over)

    def span(x0, x1, n, off=0.0):
        return [x0 + (x1 - x0) * (i + off) / max(1, n - 1 + off) for i in range(n)]

    # the skirt: staggered rows low on the flanks, and a fringe under the belly's edge
    row('flank', span(-9.8, 5.0, 8), 66)
    row('flank', span(-9.2, 4.4, 7, 0.5), 84)
    row('flank', span(-8.6, 3.6, 6, 0.25), 102)
    row('flank', span(-7.4, 2.4, 4, 0.6), 120, length=3.8)
    # the back: down the spine and either side of it
    for x in span(-10.6, 3.6, 7):
        lay(x + rnd.uniform(-0.3, 0.3), rnd.uniform(-7, 7), 'back')
    row('back', span(-10.0, 2.8, 6, 0.5), 34)
    # shoulders and hump
    row('shoulder', span(0.6, 5.2, 3), 20)
    row('shoulder', span(1.0, 5.6, 3, 0.5), 46)
    row('shoulder', span(2.6, 5.6, 2), 76)
    # the mane: two rings round the front of the shoulders
    for ring, (x, n_, sp) in enumerate([(6.3, 11, 124), (7.4, 10, 110)]):
        for k in range(n_):
            a = -sp + 2 * sp * (k + 0.5 * (ring % 2)) / (n_ - 1 + 0.5 * (ring % 2))
            lay(x + rnd.uniform(-0.3, 0.3), a + rnd.uniform(-5, 5), 'ruff')
    G['LOCKS'] = LOCKS
    print('real locks', {k: len(v) for k, v in LOCKS.items()})

    def shag(kind, keep=None, cheap=False):
        n = 0
        for k in LOCKS[kind]:
            if keep and not keep(k):
                continue
            kw = {a: b for a, b in k.items() if a not in ('at', 'angle')}
            if cheap:
                kw.update(strands=max(1, (1 if kw['width'] < 1.25 else 2 if kw['width'] < 1.9 else 3) - 1))
            clump(**kw)
            n += 1
        return n
    G['shag'] = shag

    def moss_saddle():
        """The bald mossy patch on the back with its sprout (the rider's weak spot sits here): cushions of moss
        that follow the hide, a few lichen-pale ones, and a two-leaf seedling."""
        r_ = random.Random(7)
        MOSS_TOP = T.MOSS_TOP
        pads = [(0, 0, 2.2, 0.42), (1.5, -1.1, 1.35, 0.5), (-1.5, 1.0, 1.3, 0.5), (-1.2, -1.4, 1.05, 0.55),
                (1.1, 1.3, 1.0, 0.55), (-2.3, -0.2, 0.8, 0.6), (2.3, 0.3, 0.75, 0.6), (0.2, 2.0, 0.7, 0.6),
                (0.1, -2.1, 0.7, 0.6)]
        for (dx, dy, r, fl) in pads:
            hh = T.cast((MOSS_C.x + dx, MOSS_C.y + dy, 40), (0, 0, -1))
            p, n = hh[0], hh[1]
            rot = n.to_track_quat('Z', 'Y').to_matrix()
            vs, fs = T.uv_sphere((0, 0, 0), (r, r * r_.uniform(0.8, 1.0), r * fl), 10, 5)
            # lumpy
            vs = [q * (1 + 0.16 * (noise3(q + p, 1.7, 3) - 0.5)) for q in vs]
            vs = [rot @ q + p - n * 0.1 for q in vs]
            k0 = r_.uniform(0.72, 1.0)
            T.add_part(vs, fs, 'moss', T.norm_w(T.torso_w(p)),
                       lambda i, co, k0=k0, p=p: tuple(k0 * lerp(0.62, 1.0, smooth01(-0.2, 0.9, (co - p).z)) * c
                                                        for c in (1.0, 1.0, 0.92 + 0.08 * noise3(co, 2.0))))
        base = MOSS_TOP + V(0, 0, 0.75)
        stem = T.catmull([base, base + V(0.12, 0.02, 1.1), base + V(-0.08, 0.1, 2.1)], 3)
        v, f, ts = T.sweep(stem, lambda t: lerp(0.17, 0.1, t), 6, cap_tip=False)
        SW = T.norm_w(T.torso_w(MOSS_TOP))
        T.add_part(v, f, 'leaf', SW, 0.72)
        top = stem[-1]
        for sy in (1, -1):
            # a leaf: a pointed oval blade, cupped along its midrib, on a short stalk
            L, Wd = 2.3, 1.05
            ax = V(0.25, sy, 0.42).normalized()
            sd = ax.cross(V(0, 0, 1)).normalized()
            upv = sd.cross(ax).normalized()
            rows, vs, front, back = 7, [], [], []
            for i in range(rows + 1):
                t = i / rows
                w = Wd * math.sin(math.pi * t ** 0.8) ** 0.85 * (1 if 0 < i < rows else 0)
                c = top + ax * L * t + upv * (0.5 * t - 0.55 * t * t) * L
                for k, s in enumerate((-1, -0.5, 0, 0.5, 1)):
                    vs.append(c + sd * w * s + upv * 0.3 * w * abs(s) ** 1.6)
            for i in range(rows):
                for k in range(4):
                    a, b = i * 5 + k, (i + 1) * 5 + k
                    front.append((a, a + 1, b + 1, b))
                    back.append((b, b + 1, a + 1, a))
            cols = lambda i, co: tuple(lerp(0.7, 1.0, (i // 5) / rows) * c for c in (1.0, 1.0, 0.9))   # noqa: E731
            # (each side has its own vertices, so each keeps its own normals)
            T.add_part(vs, front, 'leaf', SW, cols, fix_winding=False)
            T.add_part(vs, back, 'leaf', SW, cols, fix_winding=False)
    G['moss_saddle'] = moss_saddle


def fur_uv_body(p, n, x_head=None):
    """Shell fur on the bare body at design point p with normal n: (u, v). Long on the back, the hump, the neck
    and the flanks; shorter down the legs; almost none on the face, the paws and the lips."""
    x, y, z = p
    u = 1.0
    # legs: shorter towards the paws
    u *= lerp(0.16, 1.0, smooth01(1.2, 6.5, z))
    # the head: short on the cranium, bare on the muzzle
    u *= lerp(1.0, 0.5, smooth01(9.4, 11.0, x))
    u *= lerp(1.0, 0.2, smooth01(11.6, 13.2, x))
    u *= lerp(1.0, 0.3, smooth01(15.6, 17.2, x))
    # under the belly a little shorter (the skirt hangs there)
    u *= lerp(0.75, 1.0, smooth01(-0.9, 0.2, n[2]))
    v = lerp(0.25, 1.0, smooth01(0.75, -0.35, n[2]))
    return (u, v)
