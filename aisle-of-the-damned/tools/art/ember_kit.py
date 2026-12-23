"""Fire, slag and smoke for the Ember Warehouse's packs (mon_ember.py, mon_ember_hound.py). Works on either creature kit.

Materials that are lit by their own paint, one draw call each whatever the colours: 'fire' (js/fire-mat.js; paint alpha
below 1 = how far up a tongue), 'lava', 'jet' and 'smoke' (js/ember-mat.js, which also makes 'twill' and 'hide'). Everything here paints from one heat scale: white in the
deepest part, yellow, orange, red, nearly black at the crust.
"""
import math, random
import monlib
from monlib import C, V, mix, dark, light, P
from mathutils import Vector, noise
from mathutils.bvhtree import BVHTree

monlib.MATS['twill'] = (0.88, 0.0); monlib.MATS['hide'] = (0.7, 0.0)               # work cloth with a weave of its own, thick smooth leather: js/ember-mat.js

WHITEHOT, YELLOW, ORANGE, REDHOT, DEEP, DEAD = C('#fff0b4'), C('#ffd04a'), C('#ff8a1c'), C('#ee430c'), C('#8e1505'), C('#1c0b08')
HEAT = [DEAD, DEEP, REDHOT, ORANGE, YELLOW, WHITEHOT]


def ramp(cols, u):
    u = max(0.0, min(0.9999, u)) * (len(cols) - 1); i = int(u); return mix(cols[i], cols[i + 1], u - i)


def heat(u):
    """0 cold crust .. 1 white heat."""
    return ramp(HEAT, u)


def s01(x, a=0.0, b=1.0):
    x = max(0.0, min(1.0, (x - a) / (b - a))); return x * x * (3 - 2 * x)


def raw(m, v, f, vc, bone, mat='fire', va=None, w=None, thr=180, tint=None):
    """A piece from bare vertices and faces (faces keep their winding), on either kit."""
    pc = dict(v=[V(x).copy() for x in v], f=[list(q) for q in f], col=vc[0], vc=[tuple(c) for c in vc], bone=bone, mat=mat, fuse=None, thr=thr, tint=m.tint if tint is None else tint)
    if va:
        pc['va'] = va
    if w:
        pc['w'] = w
    m.pieces.append(pc)
    return pc


def hot(pc, fn):
    """Paint ready pieces with fn(world point) -> colour."""
    for q in (pc if isinstance(pc, list) else [pc]):
        q['vc'] = [fn(v) for v in q['v']]
    return pc


def core(pc, c, r, top=0.95, low=0.35):
    """Paint a burning body from white in the middle to red at the rim."""
    c, r = V(c), V(r)
    return hot(pc, lambda v: heat(top - (top - low) * min(1.0, Vector(((v.x - c.x) / r.x, (v.y - c.y) / r.y, (v.z - c.z) / r.z)).length) ** 1.6))


def tongue(m, base, d, L, r, bone, side=(1, 0, 0), curl=0.22, n=5, st=5, flat=0.7, tip=None, cols=None, mat='fire', waist=0.62):
    """One tongue of fire: fat above the root, curling to a point that the shader eats away. tip = a bone for the point."""
    cols = cols or [WHITEHOT, YELLOW, ORANGE, REDHOT, DEEP]
    base, d = V(base), V(d).normalized(); side = V(side); side = side - d * side.dot(d); side = side.normalized() if side.length > 1e-5 else d.orthogonal().normalized(); up = d.cross(side)
    v, f, vc, va, w = [], [], [], [], []
    ctr = lambda u: base + d * (L * u) + side * (L * curl * (math.sin(u * 4.4) * 0.55 + u * u * 0.6))
    for i in range(st):
        u = i / st; rr = r * (waist + (1 - waist) * math.sin(min(1, u / 0.3) * math.pi / 2)) * (1 - s01(u, 0.2, 1.05) ** 0.8)
        for k in range(n):
            a = math.tau * k / n; v.append(ctr(u) + side * (rr * math.cos(a)) + up * (rr * flat * math.sin(a))); vc.append(ramp(cols, u * 0.92)); va.append(1 - 0.02 - 0.88 * u)
            q = s01(u, 0.2, 0.7) if tip else 0; w.append({bone: 1 - q, tip: q} if q > 0 else {bone: 1.0})
    v.append(ctr(1.0)); vc.append(cols[-1]); va.append(0.08); w.append({tip or bone: 1.0})
    for i in range(st - 1):
        for k in range(n):
            k2 = (k + 1) % n; f.append([i * n + k, i * n + k2, (i + 1) * n + k2, (i + 1) * n + k])
    f += [[(st - 1) * n + k, (st - 1) * n + (k + 1) % n, len(v) - 1] for k in range(n)]
    return raw(m, v, f, vc, bone, mat, va, w)


SMOKE = [C('#ffa030'), C('#f0540e'), C('#5a1a0d'), C('#2c2426'), C('#2a262c'), C('#3a3438'), C('#5c5352'), C('#9d9089'), C('#c2b6a8')]


def wisp(m, pts, r, bones, seed=1, up=(0, 0, 1), flat=(1.2, 0.7), n=8, st=11, root=0.0, end=1.0, lump=0.12, mat='smoke', soft=0.4):
    """One plume of smoke swept through pts: it swells a third of the way along, billows, and thins to a point. js/ember-mat.js
    does the rest from paint alpha = 1 - how far along (root .. end): fire in the first quarter, charcoal, ash, nothing.
    bones = one per point. root=0.35 starts it already burnt out."""
    rnd = random.Random(seed); pts = [V(p) for p in pts]; N = len(pts); up = V(up).normalized(); ph = rnd.uniform(0, 6)

    def at(u):
        x = min(N - 1 - 1e-6, max(0.0, u * (N - 1))); i = int(x); t = x - i; a, b, c, d = (pts[max(0, min(N - 1, i + k))] for k in (-1, 0, 1, 2))
        return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3), i, t
    rad_ = lambda u: r * (0.42 + 0.58 * s01(u, 0.0, 0.32)) * (0.25 + 0.75 * s01(u, -0.03, 0.09)) * (1 - 0.72 * s01(u, soft, 1.0)) * (1 + lump * math.sin(u * 15 + ph))
    v, vc, va, w, f, side = [], [], [], [], [], None
    for j in range(st + 1):
        u = j / st; p, i, t = at(u); tan = (at(min(1, u + 0.02))[0] - at(max(0, u - 0.02))[0]).normalized(); q = tan.cross(up) if side is None else side - tan * side.dot(tan); side = q.normalized(); nn = side.cross(tan); rr = rad_(u); bw = {}
        for b_, k in ((bones[i], 1 - t), (bones[min(N - 1, i + 1)], t)):
            bw[b_] = bw.get(b_, 0) + k
        for k in range(n if j < st else 1):
            a = math.tau * k / n + 0.35 * j; e = (side * (math.cos(a) * flat[0]) + nn * (math.sin(a) * flat[1])) * (rr * (1 + lump * 1.2 * math.sin(2 * a + ph + u * 7))) if j < st else tan * rr * 0.4
            g = root + (end - root) * u; v.append(p + e); vc.append(ramp(SMOKE, g)); va.append(1 - 0.02 - 0.97 * g); w.append(dict(bw))
    for j in range(st - 1):
        f += [[j * n + k, j * n + (k + 1) % n, (j + 1) * n + (k + 1) % n, (j + 1) * n + k] for k in range(n)]
    f += [[(st - 1) * n + k, (st - 1) * n + (k + 1) % n, len(v) - 1] for k in range(n)]
    q = f[0]
    if (v[q[1]] - v[q[0]]).cross(v[q[2]] - v[q[0]]).dot(v[q[0]] - pts[0]) < 0:
        f = [x[::-1] for x in f]
    return raw(m, v, f, vc, bones[0], mat, va, w)


class Skinned:
    """The crisp pieces made so far, to lay cracks and stains on."""

    def __init__(self, m, bones=None, skip=('fire', 'lava', 'jet', 'glow')):
        v, f, self.b, self.c = [], [], [], []
        for pc in m.pieces:
            if pc['fuse'] or pc['mat'] in skip or (bones and pc['bone'] not in bones):
                continue
            o = len(v); v += [tuple(x) for x in pc['v']]
            for q in pc['f']:
                f.append([i + o for i in q]); self.b.append(pc['bone']); self.c.append((pc.get('vc') or [pc['col']])[0])
        self.t = BVHTree.FromPolygons(v, f)

    def hit(self, p, d, far=2.0):
        loc, n, i, dist = self.t.ray_cast(V(p) - V(d) * 0.6, V(d), far)
        return (loc, n if n.dot(V(d)) < 0 else -n, self.b[i], self.c[i]) if loc is not None else None


def crack(m, sk, pts, d, w, bone=None, h0=1.0, h1=0.45, glow=None, step=0.035, jag=0.35, seed=1, lift=0.004, mat='fire', gmat='srfw_stone_smooth', halo=2.6, taper=True):
    """A split in the stone with fire at the bottom of it, draped over whatever sk holds: a white-hot line, red at its lips,
    and round it the light it throws on the stone (halo x as wide). pts: points in front of the surface, seen along d."""
    rnd = random.Random(seed); d = V(d).normalized(); pts = [V(p) for p in pts]; L = [0.0]
    for a, b in zip(pts, pts[1:]):
        L.append(L[-1] + (b - a).length)
    n = max(2, int(L[-1] / step)); P_ = []
    for i in range(n + 1):
        s = L[-1] * i / n; j = max(k for k in range(len(pts) - 1) if L[k] <= s + 1e-9); q = pts[j].lerp(pts[j + 1], (s - L[j]) / max(1e-9, L[j + 1] - L[j]))
        t = pts[j + 1] - pts[j]; sd = t.cross(d).normalized(); P_.append(q + sd * (rnd.uniform(-1, 1) * w * jag * (0 < i < n)))
    rows = []
    for i, p in enumerate(P_):
        t = (P_[min(i + 1, n)] - P_[max(i - 1, 0)]).normalized(); sd = t.cross(d).normalized(); k = (1 - (i / n) ** 1.5 * 0.92 if taper else 1.0) * rnd.uniform(0.75, 1.2)
        h = sk.hit(p, d)
        if h is None:
            if rows and len(rows[-1]) > 1:
                rows.append([])
            elif not rows:
                rows.append([])
            continue
        if not rows or (rows[-1] and abs((rows[-1][-1][0][0] - h[0]).dot(d)) > 0.05):          # it does not bridge a step
            rows.append([])
        rows[-1].append((h, sd, w * 0.5 * k, i / n))
    out = []
    for run in rows:
        if len(run) < 2:
            continue
        for lay in ((0, 1) if glow is not None else (1,)):
            v, vc, f, wt = [], [], [], []
            for (loc, nn, bn, col), sd, ww, u in run:
                hh = h0 + (h1 - h0) * u; e = nn * (lift * (1 + lay)); s_ = (sd - nn * sd.dot(nn)).normalized()
                ks = (-halo - 0.6, -1.2, 1.2, halo + 0.6) if lay == 0 else (-1.0, 0.0, 1.0)
                cs = (None, glow, glow, None) if lay == 0 else (heat(hh - 0.62), heat(hh), heat(hh - 0.62))
                for kk, cc in zip(ks, cs):
                    v.append(loc + e * (0.35 if cc is None else 1.0) + s_ * (ww * kk)); vc.append(col if cc is None else mix(cc, col, 0.35 * u) if lay == 0 else cc); wt.append({bone or bn: 1.0})
            m_ = len(v) // len(run)
            for i in range(len(run) - 1):
                for k in range(m_ - 1):
                    q = [i * m_ + k, i * m_ + k + 1, (i + 1) * m_ + k + 1, (i + 1) * m_ + k]
                    if (v[q[1]] - v[q[0]]).cross(v[q[3]] - v[q[0]]).dot(d) > 0:
                        q.reverse()
                    f.append(q)
            out.append(raw(m, v, f, vc, bone or run[0][0][2], gmat if lay == 0 else mat, w=wt, thr=180))
    return out


def pool(m, c, d, pts, bone, mat='lava', rim=None, lift=0.0):
    """A ragged puddle: outline pts (x across, z up) round c, facing -d; hot in the middle, crust at the shore."""
    c, d = V(c), V(d).normalized(); x = V((0, 0, 1)).cross(d).normalized() * -1; z = d.cross(x) * -1; z = z if z.z > 0 else -z
    n = len(pts); v, vc = [c - d * 0.03], [WHITEHOT]
    for k, h, o in ((0.45, 0.95, 0.028), (0.8, 0.62, 0.016), (1.0, 0.22, 0.0)):
        for a, b in pts:
            v.append(c + x * (a * k) + z * (b * k) - d * o); vc.append(heat(h))
    f = [[0, 1 + i, 1 + (i + 1) % n] for i in range(n)]
    for r in range(2):
        f += [[1 + r * n + i, 1 + (r + 1) * n + i, 1 + (r + 1) * n + (i + 1) % n, 1 + r * n + (i + 1) % n] for i in range(n)]
    if (v[f[0][1]] - v[0]).cross(v[f[0][2]] - v[0]).dot(d) > 0:
        f = [q[::-1] for q in f]
    return raw(m, v, f, vc, bone, mat)


def drip(m, p, L, r, bone, mat='lava', n=6):
    """It ran before it set: thin where it stretches, a bright bead at the end."""
    p = V(p); prof = [(0.0, r * 0.9, 0.95), (0.12, r * 0.85, 0.85), (0.45, r * 0.42, 0.45), (0.7, r * 0.5, 0.6), (0.86, r * 1.0, 1.0), (0.95, r * 0.72, 0.95)]
    v, vc, f = [], [], []
    for u, q, h in prof:
        for k in range(n):
            a = math.tau * k / n; v.append(p + Vector((q * math.cos(a), q * 0.8 * math.sin(a) - 0.02 * math.sin(u * 3), -L * u))); vc.append(heat(h))
    v.append(p + Vector((0, 0, -L))); vc.append(heat(0.85))
    for i in range(len(prof) - 1):
        f += [[(i + 1) * n + k, (i + 1) * n + (k + 1) % n, i * n + (k + 1) % n, i * n + k] for k in range(n)]
    i = (len(prof) - 1) * n; f += [[len(v) - 1, i + (k + 1) % n, i + k] for k in range(n)]
    return raw(m, v, f, vc, bone, mat)
