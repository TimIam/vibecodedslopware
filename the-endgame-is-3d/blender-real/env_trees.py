# The Endgame is 3D, real look: the Clearing's trees and bushes (pines, oaks, shrubs, rockB's sapling).
#
# Wood is real geometry (a trunk with root flare that forks into limbs and branches). Foliage is leaf cards on the
# atlas of env_tex.py: every card is built with BOTH faces (the card materials are single-sided), and both faces carry
# the same shading normal, bent away from the crown's middle, so a crown shades as one soft volume from every side.
# Vertex colours carry the depth: dark inside and under the crown, sunlit outside and on top, each cluster its own tint.

import bmesh
import math
import random
from mathutils import Vector, Matrix

from env_util import (TAU, UP, lerp, clamp, smoothstep, fbm, n3, new_obj, join, tube, bez, ico, merge, paint, ao,
                      ensure_color, fit, tri_count, bounds)
import env_tex


# ------------------------------------------------------------------------------------------------ foliage builder

class Foliage:
    """Collects cards (and a little solid leaf geometry) with their UVs, colours and shading normals."""

    def __init__(self):
        self.bm = bmesh.new()
        self.col = self.bm.loops.layers.float_color.new('Color')
        self.uv = self.bm.loops.layers.uv.new('UVMap')
        self.nl = self.bm.verts.layers.float_vector.new('nrm')
        self.cards = 0

    def poly(self, pts, uvs, nrms, cols, mi=0, double=True):
        """A face (3 or 4 corners) and its back, each with its own verts but the same normals."""
        n = len(pts)
        for rev in ((False, True) if double else (False,)):
            vs = [self.bm.verts.new(p) for p in pts]
            for v, nn in zip(vs, nrms):
                v[self.nl] = nn
            order = list(range(n))
            if rev:
                order.reverse()
            f = self.bm.faces.new([vs[i] for i in order])
            f.material_index = mi
            f.smooth = True
            for loop, i in zip(f.loops, order):
                loop[self.uv].uv = uvs[i]
                c = cols[i]
                loop[self.col] = (c[0], c[1], c[2], 1.0)

    def card(self, at, normal, spin, size, tile, nrm_fn, col_fn, mi=0, flip=False, cup=0.0, aspect=1.0, pivot=0.5):
        """A square card centred on `at`, facing `normal`, turned by `spin` about it. cup > 0 folds it along its
        middle like a shallow roof (two quads), so it is never quite edge-on. pivot: where along its height (the
        tile's v) `at` sits: 0 = the card grows out of `at` from its stalk end."""
        n = Vector(normal).normalized()
        u = n.orthogonal().normalized()
        w = n.cross(u)
        cs, sn = math.cos(spin), math.sin(spin)
        ax, ay = (u * cs + w * sn), (w * cs - u * sn)          # the tile's u and v axes
        hx, hy = size * aspect * 0.5, size
        at = Vector(at) - ay * hy * pivot
        cols = (0.0, 0.5, 1.0) if cup else (0.0, 1.0)
        rows = (0.0, 1.0)
        grid = []
        for vv in rows:
            row = []
            for uu in cols:
                p = at + ax * (uu - 0.5) * 2 * hx + ay * vv * hy
                if cup:
                    p -= n * abs(uu - 0.5) * 2 * cup * size
                row.append((p, env_tex.tile_uv(tile, uu, vv, flip)))
            grid.append(row)
        for i in range(len(cols) - 1):
            q = [grid[0][i], grid[0][i + 1], grid[1][i + 1], grid[1][i]]
            pts = [a[0] for a in q]
            self.poly(pts, [a[1] for a in q], [nrm_fn(p) for p in pts], [col_fn(p) for p in pts], mi)
        self.cards += 1

    def solid(self, tmp, mi, nrm_fn, col_fn):
        """Closed leaf-coloured geometry from another bmesh (a crown's dark heart, a sapling's leaves)."""
        vmap = {}
        for v in tmp.verts:
            nv = self.bm.verts.new(v.co)
            nv[self.nl] = nrm_fn(v.co)
            vmap[v] = nv
        for f in tmp.faces:
            nf = self.bm.faces.new([vmap[v] for v in f.verts])
            nf.material_index = mi
            nf.smooth = True
            for loop in nf.loops:
                c = col_fn(loop.vert.co)
                loop[self.col] = (c[0], c[1], c[2], 1.0)
                loop[self.uv].uv = (0.0, 0.0)
        tmp.free()

    def obj(self, name, mats):
        return new_obj(name, self.bm, mats)


def apply_nrm(ob):
    """Writes the foliage's stored shading normals as the mesh's custom normals (the wood keeps its own)."""
    me = ob.data
    at = me.attributes.get('nrm')
    if at is None:
        return
    vn = [Vector(d.vector) for d in at.data]
    cn = [Vector(c.vector) for c in me.corner_normals]
    out = []
    for li, loop in enumerate(me.loops):
        n = vn[loop.vertex_index]
        out.append(n.normalized() if n.length > 0.1 else cn[li])
    me.normals_split_custom_set(out)
    me.attributes.remove(me.attributes.get('nrm'))


_DIRS = None


def sky_dirs():
    """Fixed directions over the upper hemisphere, more of them toward the zenith."""
    global _DIRS
    if _DIRS is None:
        rng = random.Random(5)
        _DIRS = []
        while len(_DIRS) < 18:
            v = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(0.0, 1)))
            if 0.1 < v.length <= 1:
                v.z += 0.25
                _DIRS.append(v.normalized())
    return _DIRS


def sky_vis(p, puffs, shrink=0.78):
    """How much sky a point sees past the crown's puffs [(centre, radius)], 0..1."""
    hit = 0
    dirs = sky_dirs()
    near = []
    for c, r in puffs:
        rr = r * shrink
        d2 = (c - p).length_squared
        if d2 < rr * rr * 0.64:      # well inside this one: it does not shade itself
            continue
        near.append((c - p, rr * rr))
    for d in dirs:
        for cp, r2 in near:
            b = cp.dot(d)
            if b > 0 and cp.length_squared - b * b < r2:
                hit += 1
                break
    return 1.0 - hit / len(dirs)


# ------------------------------------------------------------------------------------------------ bark

def bark_paint(seed, shade_from=None, shade_to=None, tint=(1.0, 1.0, 1.0), moss=0.5):
    """Streaked bark: darker and damp at the foot, a little moss on one side of the roots, in the crown's shade
    higher up (between shade_from and shade_to)."""
    def fn(co, n, mn, poly):
        streak = fbm(Vector((co.x * 1.6, co.y * 1.6, co.z * 0.22)), 3, seed)
        fine = n3(Vector((co.x * 4.0, co.y * 4.0, co.z * 0.6)), seed + 3)
        l = 0.9 + 0.2 * streak + 0.08 * fine
        l *= lerp(0.84, 1.0, smoothstep(0.0, 2.2, co.z))
        if shade_from is not None:
            l *= lerp(1.0, 0.9, smoothstep(shade_from, shade_to, co.z))
        c = [l * tint[0], l * tint[1], l * tint[2]]
        m = moss * smoothstep(2.6, 0.3, co.z) * smoothstep(-0.1, 0.5, n.y * 0.6 + fbm(co * 0.7, 2, seed + 9))
        if m > 0:
            c = [lerp(c[0], c[0] * 0.72, m), lerp(c[1], c[1] * 1.05, m), lerp(c[2], c[2] * 0.55, m)]
        return c
    return fn


def trunk(bm, spine, radii, segs, seed, roots=5, flare=(0.6, 0.3, 0.08), cap_top=True):
    """A trunk along spine: the lowest rings swell into root buttresses, the bark is a little uneven all the way."""
    ph = seed * 1.7

    def shape(i, a):
        k = flare[i] if i < len(flare) else 0.0
        lobe = max(0.0, math.cos(roots * (a - ph) + 0.6 * math.sin(2 * a + ph))) ** 1.4
        knot = 0.1 * n3(Vector((math.cos(a) * 1.3, math.sin(a) * 1.3, i * 0.9)), seed) + 0.035 * math.sin(a * 7 + i * 1.3 + ph)
        return 1.0 + k * lobe + knot
    return tube(bm, spine, radii, segs=segs, mi=0, cap_top=cap_top, shape=shape, twist0=Vector((1, 0, 0)))


# ------------------------------------------------------------------------------------------------ oaks

def _spread(rng, n, gen, score_r):
    """Best-candidate sampling: n points from gen(), each the one of 24 tries furthest from those already picked."""
    pts = []
    for _ in range(n):
        best, bd = None, -1
        for _ in range(24):
            c = gen()
            if c is None:
                continue
            d = min(((c[0] - p[0]).length / (score_r(c) + score_r(p)) for p in pts), default=9.0)
            if d > bd:
                best, bd = c, d
        if best:
            pts.append(best)
    return pts


def oak(M, name, S):
    """A broad old oak. S: H (height), R (crown radius x, y), fork (share of H where the trunk forks), cz (crown
    centre, share of H), rz (crown half-height), rb (trunk radius), limbs, puffs, cards, lean, gap, low (a side limb
    under the crown), seed, box (the toon twin's size x, y and top z)."""
    rng = random.Random(S['seed'])
    H, (Rx, Ry) = S['H'], S['R']
    rb = S['rb']
    lean = Vector((S['lean'][0], S['lean'][1], 0))
    F = Vector((lean.x, lean.y, H * S['fork']))
    C = Vector((lean.x * 1.6, lean.y * 1.6, H * S['cz']))
    Rz = S['rz']
    rp0 = 0.35 * (Rx + Ry) / 2 * S.get('puff', 1.0)

    # ---- where the leaf masses sit: spread over the crown's shell, none in the gap, a few small ones on top
    gap_a, gap_w = S.get('gap', (0.0, 0.0))

    def gen():
        a = rng.uniform(0, TAU)
        z = rng.uniform(-0.5, 0.9)
        if gap_w and abs((a - gap_a + math.pi) % TAU - math.pi) < gap_w and z < 0.55:
            return None
        h = math.sqrt(max(0.0, 1 - z * z))
        rho = rng.uniform(0.6, 0.88) * (1 + 0.14 * math.sin(3 * a + S['seed']) + 0.08 * math.sin(5 * a + 1.3 * S['seed']))
        p = C + Vector((math.cos(a) * h * Rx * rho, math.sin(a) * h * Ry * rho, z * Rz * rho * (1.0 if z > 0 else 0.6)))
        r = rp0 * rng.uniform(0.78, 1.18) * (1.0 - 0.22 * max(0.0, z))
        return (p, r)
    puffs = _spread(rng, S['puffs'], gen, lambda c: c[1])
    # the top of the crown, seen from the game camera, is closed by a few more over the middle
    for k in range(S.get('tops', 4)):
        a = rng.uniform(0, TAU)
        d = math.sqrt(rng.random()) * 0.42
        puffs.append((C + Vector((math.cos(a) * d * Rx, math.sin(a) * d * Ry, Rz * rng.uniform(0.5, 0.78))), rp0 * rng.uniform(0.8, 1.0)))
    low = S.get('low')
    low_puffs = []
    if low:
        la, lz, ll = low
        base = Vector((math.cos(la) * ll, math.sin(la) * ll, H * lz))
        for k in range(3):
            low_puffs.append((base + Vector((rng.uniform(-1.6, 1.6), rng.uniform(-1.6, 1.6), rng.uniform(-0.3, 1.3))) * (0.6 + k * 0.35),
                              rp0 * rng.uniform(0.62, 0.8)))
    all_puffs = puffs + low_puffs

    # ---- wood: the trunk, then a limb toward each group of puffs, then a branch into every puff
    wood = bmesh.new()
    T = C + Vector((0, 0, Rz * 0.25))
    zs = [-0.45, 0.3, 1.1, 2.2, F.z * 0.62, F.z * 0.85, F.z]
    spine = [Vector((lean.x * smoothstep(0, F.z, z) + 0.3 * math.sin(z * 0.5 + S['seed']), lean.y * smoothstep(0, F.z, z) + 0.2 * math.sin(z * 0.37 + 2 * S['seed']), z))
             for z in zs]
    spine[-1] = F.copy()
    lead = [F + (T - F) * k + Vector((math.sin(k * 5 + S['seed']) * 0.35, math.cos(k * 4 + S['seed']) * 0.35, 0)) * k for k in (0.3, 0.62, 1.0)]
    rf = rb * 0.84
    trunk(wood, spine + lead, [rb * 1.55, rb * 1.24, rb * 1.06, rb * 0.97, rb * 0.92, rb * 0.88, rf, rf * 0.72, rf * 0.5, rf * 0.26], 12,
          S['seed'], roots=S.get('roots', 5), flare=(0.85, 0.5, 0.2, 0.06), cap_top=True)
    lp = [F] + lead

    def wig(k):
        return Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-0.5, 0.8))) * k

    def branch(a, b, r0, r1, segs, n=2, rise=0.16):
        d = (b - a)
        mid = a + d * 0.5 + UP * d.length * rise + wig(d.length * 0.09)
        pts = bez(a, mid, b, n)
        tube(wood, pts, [lerp(r0, r1, (i / n) ** 0.8) for i in range(n + 1)], segs=segs, mi=0, cap_top=True)
        return pts

    side = [p for p in puffs if (p[0] - F).normalized().z < 0.8]
    top = [p for p in puffs if p not in side]
    ng = S['limbs']
    ph = rng.uniform(0, TAU)
    cents = [Vector((math.cos(ph + k / ng * TAU), math.sin(ph + k / ng * TAU))) for k in range(ng)]
    groups = [[] for _ in range(ng)]
    for _ in range(6):
        groups = [[] for _ in range(ng)]
        for p in side:
            d = Vector(((p[0] - F).x, (p[0] - F).y)).normalized()
            groups[max(range(ng), key=lambda k: cents[k].dot(d))].append(p)
        for k in range(ng):
            if groups[k]:
                s = sum((Vector(((p[0] - F).x, (p[0] - F).y)).normalized() for p in groups[k]), Vector((0, 0)))
                if s.length > 1e-6:
                    cents[k] = s.normalized()
    for g in groups:
        if not g:
            continue
        G = sum((p[0] for p in g), Vector()) / len(g)
        E = F + (G - F) * 0.56
        E.z = lerp(F.z, G.z, 0.5)
        pts = branch(F - UP * rf * rng.uniform(0.6, 2.2), E, rf * 0.7, rf * 0.4, 7, n=4, rise=0.1)
        for p, r in g:
            # leave the limb where it is nearest, but never right at the fork
            i = min(range(2, len(pts)), key=lambda i: (pts[i] - p).length)
            k = i / (len(pts) - 1)
            r0 = lerp(rf * 0.66, rf * 0.4, k) * 0.62
            branch(pts[i], p, r0, 0.1, 4)
    # (the leader: the trunk itself goes on into the top of the crown)
    for p, r in top:
        i = min(range(1, len(lp)), key=lambda i: (lp[i] - p).length)
        branch(lp[i], p, rf * 0.3, 0.1, 4)
    if low:
        E = low_puffs[0][0] * 0.55 + Vector((0, 0, H * low[1] * 0.4))
        a0 = Vector((lean.x * 0.5, lean.y * 0.5, H * low[1] * 0.82))
        pts = branch(a0, E, rb * 0.42, rb * 0.24, 7, n=4, rise=0.2)
        for p, r in low_puffs:
            branch(pts[-1] if (pts[-1] - p).length < (pts[-2] - p).length else pts[-2], p, rb * 0.2, 0.09, 4)

    wob = new_obj(name + '_wood', wood, [M['bark']], recalc=True)
    crown_lo = min(p[0].z - p[1] for p in puffs)
    paint(wob, bark_paint(S['seed'], crown_lo - 1.5, crown_lo + 3.5, tint=(0.97, 0.96, 0.93)))
    ao([wob], strength=0.3, dist=4.0, samples=14)

    # ---- leaves: cards on every puff's outer side, a dark heart inside it
    fol = Foliage()
    tints = {}
    n_cards = S['cards']
    for pi, (c, r) in enumerate(all_puffs):
        hue = rng.uniform(-1, 1)
        val = rng.uniform(0.9, 1.06)
        tint = (val * (1 + 0.07 * hue), val * (1 + 0.02 * hue), val * (1 - 0.1 * hue))
        outw = (c - C)
        outw.z += Rz * 0.35
        outw = outw.normalized() if outw.length > 1e-3 else UP.copy()

        def nrm(p, c=c):
            a = (p - C)
            a.z *= 1.15
            return (a.normalized() * 0.55 + (p - c).normalized() * 0.4 + UP * 0.3).normalized()

        def col(p, c=c, tint=tint):
            v = sky_vis(p, all_puffs)
            hgt = clamp((p.z - (C.z - Rz * 0.6)) / (Rz * 1.6))
            l = lerp(0.5, 1.0, v ** 0.85) * (0.86 + 0.14 * hgt)
            sun = smoothstep(0.55, 1.0, v) * 0.06
            return (l * tint[0] * (1 + sun), l * tint[1], l * tint[2] * (1 - sun))

        made = 0
        tries = 0
        while made < n_cards and tries < n_cards * 6:
            tries += 1
            d = Vector((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0, 1))).normalized()
            if d.dot(outw) < -0.25:
                continue
            p = c + d * r * rng.uniform(0.5, 1.0)
            n = (d + Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-0.6, 1))) * 0.45 + UP * 0.2).normalized()
            fol.card(p, n, rng.uniform(0, TAU), r * rng.uniform(1.0, 1.35), 'OAK_A' if rng.random() < 0.55 else 'OAK_B',
                     nrm, col, mi=1, flip=rng.random() < 0.5)
            made += 1
        heart = bmesh.new()
        ico(heart, 1, r * 0.5, at=c, scale=(1, 1, 0.85))
        fol.solid(heart, 0, nrm, lambda p, tint=tint: (0.4 * tint[0], 0.42 * tint[1], 0.36 * tint[2]))
    fob = fol.obj(name + '_leaves', [M['leaf'], M['leaf_card']])
    ob = join([wob, fob], name)
    apply_nrm(ob)
    bx = S['box']
    fit(ob, size=(bx[0], bx[1]), zmin=-0.3, zmax=bx[2])
    return ob


# ------------------------------------------------------------------------------------------------ pines

def pine(M, name, S):
    """A spruce-like conifer: a tapering trunk, whorls of drooping boughs. Each bough is the PINE tile folded along
    its stem like a shallow roof (two fins), with a third fin hanging under the long lower ones, so there is
    something to see from above, from the side and from below. S: H, R (longest bough), first (share of H where the
    boughs start), gap (spacing of the whorls low down), droop, rb, lean, seed, box."""
    rng = random.Random(S['seed'])
    H, R, rb = S['H'], S['R'], S['rb']
    z1 = H * S['first']
    lean = S.get('lean', (0, 0))
    bend = S.get('bend', 0.0)

    def axis(z):
        t = clamp(z / H)
        return Vector((lean[0] * t + bend * math.sin(t * 3.1) * t, lean[1] * t + bend * 0.6 * math.sin(t * 2.3 + 1) * t, z))

    def rad(z):
        return lerp(rb, 0.07, clamp(z / H) ** 0.85)

    wood = bmesh.new()
    zs = [-0.45, 0.3, 1.2] + [lerp(2.6, H * 0.97, i / 7) for i in range(8)]
    trunk(wood, [axis(z) for z in zs], [rb * 1.55, rb * 1.25, rb * 1.06] + [rad(z) for z in zs[3:]], 10, S['seed'],
          roots=S.get('roots', 5), flare=(0.7, 0.36, 0.1), cap_top=True)
    # dead stubs and bare snags under the green
    for k in range(S.get('stubs', 3)):
        z = rng.uniform(z1 * 0.35, z1 * 0.95)
        a = rng.uniform(0, TAU)
        o = Vector((math.cos(a), math.sin(a), 0))
        L = rng.uniform(0.9, 2.2)
        p0 = axis(z) + o * rad(z) * 0.5
        tube(wood, [p0, p0 + o * L * 0.5 + UP * L * 0.05, p0 + o * L + UP * rng.uniform(-0.3, 0.1) * L], [0.16, 0.11, 0.05], segs=4, mi=0)
    wob = new_obj(name + '_wood', wood, [M['bark']], recalc=True)
    paint(wob, bark_paint(S['seed'], z1 - 1.0, z1 + 4.0, tint=(1.0, 0.9, 0.8), moss=0.35))
    ao([wob], strength=0.3, dist=3.0, samples=12)

    fol = Foliage()
    W = S.get('wide', 0.8)          # a bough's width as a share of its length

    def bough(P0, az, L, elev, droop, upturn, fins, segs, tone, s_base=0.0, sprays=0):
        o = Vector((math.cos(az), math.sin(az), 0))
        sds = [0.0, 0.3, 0.62, 1.0] if segs == 3 else [0.0, 0.5, 1.0]

        def pos(s):
            return P0 + o * (L * s) + UP * (L * (math.tan(elev) * s - droop * s * s + upturn * s ** 3))
        flip = rng.random() < 0.5
        roll = rng.uniform(0.42, 0.7)
        bank = rng.uniform(-0.22, 0.22)
        secs = []
        for s in sds:
            t = (pos(min(1.0, s + 0.02)) - pos(max(0.0, s - 0.02))).normalized()
            sd = t.cross(UP).normalized()
            upv = sd.cross(t).normalized()
            sd, upv = sd * math.cos(bank) + upv * math.sin(bank), upv * math.cos(bank) - sd * math.sin(bank)
            secs.append((pos(s), sd, upv, s))
        w = L * W * 0.5

        def nrm_for(sgn):
            def nrm(p):
                return (UP * 0.8 + o * 0.42 + secs[0][1] * sgn * 0.22).normalized()
            return nrm

        def col_for(dark):
            def col(p):
                s = s_base + (1 - s_base) * clamp((p - P0).dot(o) / L)
                l = lerp(0.54, 1.0, s ** 0.75) * tone * dark
                l *= 0.8 + 0.2 * clamp(p.z / H)
                tip = smoothstep(0.55, 1.0, s)
                return (l * (1 + 0.06 * tip), l * (1 + 0.03 * tip), l * (1 - 0.1 * tip))
            return col
        for (c0, sd0, up0, s0), (c1, sd1, up1, s1) in zip(secs, secs[1:]):
            for sgn in (1, -1):
                e0 = c0 + (sd0 * sgn * math.cos(roll) - up0 * math.sin(roll)) * w
                e1 = c1 + (sd1 * sgn * math.cos(roll) - up1 * math.sin(roll)) * w
                u_edge = 1.0 if sgn > 0 else 0.0
                pts = [c0, e0, e1, c1]
                uvs = [env_tex.tile_uv('PINE', 0.5, s0, flip), env_tex.tile_uv('PINE', u_edge, s0, flip),
                       env_tex.tile_uv('PINE', u_edge, s1, flip), env_tex.tile_uv('PINE', 0.5, s1, flip)]
                n_ = nrm_for(sgn)
                c_ = col_for(1.0)
                fol.poly(pts, uvs, [n_(p) for p in pts], [c_(p) for p in pts], 0)
            if fins == 3:
                h = w * 0.9
                e0, e1 = c0 - up0 * h - o * h * 0.2, c1 - up1 * h - o * h * 0.2
                pts = [c0, e0, e1, c1]
                uvs = [env_tex.tile_uv('PINE', 0.5, s0, flip), env_tex.tile_uv('PINE', 0.97, s0, flip),
                       env_tex.tile_uv('PINE', 0.97, s1, flip), env_tex.tile_uv('PINE', 0.5, s1, flip)]
                n_ = nrm_for(0)
                c_ = col_for(0.72)
                fol.poly(pts, uvs, [n_(p) for p in pts], [c_(p) for p in pts], 0)
        fol.cards += 1
        # side sprays off a long bough: they break its outline into a hand of fronds
        for k in range(sprays):
            sgn = 1 if k % 2 == 0 else -1
            sk = rng.uniform(0.3, 0.5)
            bough(pos(sk), az + sgn * rng.uniform(0.55, 0.9), L * rng.uniform(0.48, 0.62), elev * 0.5 - droop * sk, droop * 0.7,
                  upturn * 0.5, 2, 2, tone * rng.uniform(0.9, 1.05), s_base=0.25 + sk * 0.4)

    # whorls from the first bough to the tip: long and drooping low down, short and reaching up near the top
    z = z1
    while z < H * 0.95:
        t = (z - z1) / (H - z1)
        prof = (1 - t) ** S.get('taper', 0.8) * (0.55 + 0.45 * min(1.0, t * S.get('skirt', 6.0) + 0.35))
        Lw = max(0.8, R * prof)
        nb = max(4, round(lerp(S.get('per', 7), 4.4, t) + rng.uniform(-0.6, 0.6)))
        a0 = rng.uniform(0, TAU)
        for k in range(nb):
            if rng.random() < S.get('miss', 0.06):
                continue
            az = a0 + (k + rng.uniform(-0.3, 0.3)) / nb * TAU
            L = Lw * rng.uniform(0.7, 1.12)
            elev = lerp(math.radians(S.get('elev0', 6)), math.radians(58), t ** 1.6) + rng.uniform(-0.14, 0.14)
            droop = lerp(S['droop'], 0.05, t) * rng.uniform(0.75, 1.25)
            zz = z + rng.uniform(-0.5, 0.5)
            o = Vector((math.cos(az), math.sin(az), 0))
            bough(axis(zz) + o * rad(zz) * 0.4, az, L, elev, droop, droop * 0.5, 3 if L > 2.2 else 2, 3 if L > 5.0 else 2,
                  rng.uniform(0.78, 1.04), sprays=2 if L > S.get('spray', 4.8) else 0)
        z += lerp(S['gap'], S['gap'] * 0.5, t) * rng.uniform(0.9, 1.1)
    # the leader: two narrow upright fins crossed on the tip
    tipz = H * 0.87
    for k in range(2):
        a = k / 2 * math.pi + 0.3
        o = Vector((math.cos(a), math.sin(a), 0))
        base, top = axis(tipz), axis(H) + UP * 0.2
        w = (H - tipz) * 0.2
        pts = [base - o * w, base + o * w, top + o * w, top - o * w]
        uvs = [env_tex.tile_uv('PINE', 0.0, 0.0), env_tex.tile_uv('PINE', 1.0, 0.0), env_tex.tile_uv('PINE', 1.0, 1.0),
               env_tex.tile_uv('PINE', 0.0, 1.0)]
        ax_ = axis(H * 0.93)
        fol.poly(pts, uvs, [(UP * 0.8 + (p - ax_).normalized() * 0.5).normalized() for p in pts], [(0.95, 0.97, 0.86)] * 4, 0)
    fob = fol.obj(name + '_needles', [M['leaf_card_pine']])
    ob = join([wob, fob], name)
    apply_nrm(ob)
    bx = S['box']
    fit(ob, size=(bx[0], bx[1]), zmin=-0.3, zmax=bx[2])
    return ob


# ------------------------------------------------------------------------------------------------ bushes

def flower_head(fol, at, r, petals, mi_petal, mi_center, tilt, rng, cup=0.25, shade=1.0):
    """A small open flower: kite petals round a raised centre. Real normals (the petal materials are double-sided)."""
    up = Vector(tilt).normalized()
    u = up.orthogonal().normalized()
    w = up.cross(u)
    at = Vector(at)
    a0 = rng.uniform(0, TAU)
    sp = TAU / petals
    cen = at + up * r * 0.12
    for k in range(petals):
        a = a0 + k * sp
        d = u * math.cos(a) + w * math.sin(a)
        s = u * -math.sin(a) + w * math.cos(a)
        tip = at + d * r + up * r * cup
        mid = at + d * r * 0.58
        pts = [cen, mid - s * r * 0.3 + up * r * cup * 0.4, tip, mid + s * r * 0.3 + up * r * cup * 0.4]
        ns = [(up + d * 0.35).normalized()] * 4
        l = shade * rng.uniform(0.9, 1.0)
        cols = [(l * 0.8, l * 0.8, l * 0.78), (l, l, l), (l, l, l), (l, l, l)]
        fol.poly(pts, [(0, 0)] * 4, ns, cols, mi_petal, double=False)
    # the centre: a low four-sided boss
    top = at + up * r * 0.3
    ring = [at + (u * math.cos(a0 + k * TAU / 4) + w * math.sin(a0 + k * TAU / 4)) * r * 0.26 + up * r * 0.14 for k in range(4)]
    for k in range(4):
        pts = [ring[k], ring[(k + 1) % 4], top]
        fol.poly(pts, [(0, 0)] * 3, [(up + (p - at).normalized() * 0.5).normalized() for p in pts], [(shade, shade, shade)] * 3,
                 mi_center, double=False)


def bush(M, name, S):
    """A leafy shrub: a fan of twigs from the root, small-leaf cards over one or two domes. S: lobes [(x, y, rx, ry,
    h)], cards, seed, box (x, y, top z), blossoms (a petal material's key, or None)."""
    rng = random.Random(S['seed'])
    wood = bmesh.new()
    fol = Foliage()
    lobes = S['lobes']
    for li, (lx, ly, rx, ry, h) in enumerate(lobes):
        base = Vector((lx * 0.35, ly * 0.35, -0.2))
        cen = Vector((lx, ly, h * 0.28))
        nt = S.get('twigs', 6)
        for k in range(nt):
            a = k / nt * TAU + rng.uniform(-0.3, 0.3)
            rr = rng.uniform(0.45, 0.8)
            tipp = Vector((lx + math.cos(a) * rx * rr, ly + math.sin(a) * ry * rr, h * rng.uniform(0.4, 0.62)))
            b0 = base + Vector((math.cos(a) * 0.12, math.sin(a) * 0.12, 0))
            mid = b0 + (tipp - b0) * 0.45 + Vector((0, 0, h * 0.12))
            tube(wood, bez(b0, mid, tipp, 3), [0.075, 0.06, 0.04, 0.02], segs=3, mi=0, cap_top=False)

        def nrm(p, cen=cen):
            return ((p - cen).normalized() * 0.75 + UP * 0.45).normalized()

        hue = rng.uniform(-0.6, 0.6)

        def col(p, h=h, cen=cen, rx=rx, hue=hue):
            hh = clamp(p.z / h)
            out = clamp(((p - cen) * Vector((1 / rx, 1 / rx, 1.2 / h))).length)
            l = lerp(0.6, 1.0, hh ** 0.8) * (0.82 + 0.18 * out) * (0.94 + 0.1 * n3(p * 1.4, S['seed']))
            return (l * (1 + 0.06 * hue), l * (1 + 0.02 * hue), l * (1 - 0.08 * hue))

        for i in range(S['cards']):
            a = rng.uniform(0, TAU)
            el = math.asin(rng.uniform(0.02, 1.0))
            d = Vector((math.cos(a) * math.cos(el), math.sin(a) * math.cos(el), math.sin(el)))
            rr = rng.uniform(0.62, 0.96)
            p = Vector((lx + d.x * rx * rr, ly + d.y * ry * rr, h * 0.12 + d.z * h * 0.74 * rr))
            n = (d + Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-0.2, 1.0))) * 0.4).normalized()
            # the leaves' stalk end points down and in, their tips up and out
            fol.card(p, n, rng.uniform(-0.5, 0.5) + _stalk_down(n), min(rx, ry) * rng.uniform(0.95, 1.3), 'BUSH', nrm, col,
                     mi=0, flip=rng.random() < 0.5, cup=0.14)
        if S.get('blossoms'):
            for i in range(S.get('nblossom', 12)):
                a = rng.uniform(0, TAU)
                el = math.asin(rng.uniform(0.25, 1.0))
                d = Vector((math.cos(a) * math.cos(el), math.sin(a) * math.cos(el), math.sin(el)))
                p = Vector((lx + d.x * rx * 0.86, ly + d.y * ry * 0.86, h * 0.14 + d.z * h * 0.7))
                flower_head(fol, p, 0.2, 5, 1, 2, d + UP * 0.6, rng)
    wob = new_obj(name + '_wood', wood, [M['bark']], recalc=True)
    paint(wob, lambda co, n, mn, poly: (lerp(0.6, 0.95, clamp(co.z / 1.2)),) * 3)
    mats = [M['leaf_card_bush']]
    if S.get('blossoms'):
        mats += [M[S['blossoms']], M['flower_center']]
    fob = fol.obj(name + '_leaves', mats)
    ob = join([fob, wob], name)
    apply_nrm(ob)
    bx = S['box']
    fit(ob, size=(bx[0], bx[1]), zmin=-0.2, zmax=bx[2], center=True)
    return ob


def _stalk_down(n):
    """The spin that turns a card facing n so the tile's v axis (stalk to tip) points as far up as it can."""
    u = n.orthogonal().normalized()
    w = n.cross(u)
    # v axis = w cos(s) - u sin(s); maximise its z
    return math.atan2(-u.z, w.z)


# ------------------------------------------------------------------------------------------------ a sapling (rockB)

def sapling(wood, fol, base, top, seed, mi_wood=0, mi_leaf=0):
    """A crooked young tree growing out of a crack: a thin stem into wood (bmesh), a tuft of real little leaves into
    fol (solid two-sided leaves of material index mi_leaf)."""
    rng = random.Random(seed)
    base, top = Vector(base), Vector(top)
    mid = base + (top - base) * 0.5 + Vector((0.5, -0.3, 0.2))
    pts = bez(base, mid, top, 5)
    tube(wood, pts, [0.15, 0.13, 0.11, 0.09, 0.07, 0.045], segs=5, mi=mi_wood)
    tips = [top]
    for k in range(3):
        i = 3 + (k % 2)
        a = rng.uniform(0, TAU)
        e = pts[i] + Vector((math.cos(a) * 0.9, math.sin(a) * 0.9, 0.7 + 0.2 * k))
        tube(wood, bez(pts[i], pts[i] + (e - pts[i]) * 0.5 + UP * 0.15, e, 2), [0.05, 0.04, 0.025], segs=3, mi=mi_wood, cap_top=False)
        tips.append(e)
    cen = top - UP * 0.3
    for t in tips:
        for k in range(5):
            d = Vector((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0.5, 1))).normalized()
            p0 = t + d * 0.12
            L = rng.uniform(0.6, 0.85)
            s = d.cross(UP)
            s = s.normalized() if s.length > 1e-3 else Vector((1, 0, 0))
            tip = p0 + d * L - UP * 0.12
            m = p0 + d * L * 0.45
            pts4 = [p0, m - s * L * 0.26, tip, m + s * L * 0.26]
            nn = [((p - cen).normalized() * 0.6 + UP * 0.6).normalized() for p in pts4]
            l = rng.uniform(0.78, 1.0)
            fol.poly(pts4, [(0, 0)] * 4, nn, [(l * 0.8, l * 0.82, l * 0.7), (l, l, l * 0.92), (l, l * 1.0, l * 0.85), (l, l, l * 0.92)], mi_leaf)
