"""The fallen tree: one of NATURE's trees after a bad night. Built with their kit (natkit.py) so that bark, moss and roots match."""
import math, random
from mathutils import Vector, Quaternion
import natkit as N
from natkit import mix, mul, smooth, n3, UP, TAU

BARK, RAW, SOIL = '#6f5240', ('#a87c4c', '#ecc894'), ('#3a2a20', '#7c5c40')


def build(name):
    """-> {material: prims} in natkit's form. The butt lies at -X with its roots in the air, the snapped top at +X."""
    m = N.Prop(name); R = random.Random(11)
    axis = [(-1.78, 0.02, 0.60), (-1.2, 0.05, 0.53), (-0.55, 0.06, 0.47), (0.15, 0.0, 0.42), (0.85, -0.07, 0.37), (1.5, -0.12, 0.33), (2.12, -0.13, 0.30)]
    rad = lambda t: 0.29 + 0.13 * (1 - t) + 0.17 * max(0.0, 1 - t * 4.5) ** 1.4

    def bark(p, n, t, c):
        q = mul(mix(c, '#a08468', 0.45 * max(0.0, n.z) + 0.3 * n3((p.x * 0.8, p.y * 3, p.z * 3), 1.6, 4)), 0.5 + 0.62 * smooth(-0.7, 0.75, n.z))
        q = mix(q, '#33261e', 0.6 * (1 - smooth(0.0, 0.3, p.z)))                       # damp where it lies
        s = n.z + 0.55 * n3(p, 1.5, 9) + 0.18 * n.y                                    # moss down its back, in patches
        return mix(q, mix('#4e6a2c', '#94ac48', 0.5 + n3(p, 4, 2)), 0.95 * smooth(0.7, 0.95, s) * smooth(-1.75, -1.2, p.x) * (1 - 0.6 * smooth(1.5, 2.1, p.x)))
    m.tube(axis, rad, BARK, seg=16, lobes=5, lobe=0.2, paint=bark, cap=False, solid=True)

    def snapped(c, d, r, seg, long, spikes):
        """A broken end: pale heartwood torn into splinters, longest at one side."""
        c, d = Vector(c), Vector(d).normalized(); x = d.orthogonal().normalized(); y = d.cross(x); rim = []
        for k in range(seg):
            a = TAU * k / seg; o = x * math.cos(a) + y * math.sin(a); f = (1.0 if k % 2 else 0.12) * (0.55 + 0.45 * math.sin(a + 0.8)) * R.uniform(0.75, 1.1)
            rim.append((c + o * r * 0.99 - d * 0.02, c + o * r * 0.84 + d * long * max(0.06, f), o))
        hub = c - d * r * 0.25
        for k in range(seg):
            (a0, a1, o0), (b0, b1, o1) = rim[k], rim[(k + 1) % seg]
            for quad, sg, lo, hi in (((a0, b0, b1, a1), 1, '#7a5636', RAW[1]), ((a1, b1, hub, hub), -1, RAW[1], '#8a5f38')):
                nn = ((o0 + o1).normalized() * (0.9 if sg > 0 else -0.55) + d * (0.3 if sg > 0 else 0.8)).normalized()
                ids = [m.vert('env', v, nn, mul(lo if i < 2 else hi, 0.72 + 0.34 * max(0.0, nn.z * 0.5 + 0.5))) for i, v in enumerate(quad[:4 if sg > 0 else 3])]
                m.quad('env', *ids) if sg > 0 else m.tri('env', *ids)
        for k in range(spikes):
            a = R.random() * TAU; o = (x * math.cos(a) + y * math.sin(a)) * r * R.uniform(0.1, 0.55)
            m.tube([c + o - d * 0.05, c + o * 1.1 + d * long * R.uniform(0.6, 1.15)], (r * 0.17, 0.004), RAW[1], seg=4, mat='env', cap=False, paint=lambda p, n, t, q: mul(mix(RAW[0], RAW[1], t), 0.75 + 0.3 * n.z))
    snapped(axis[-1], Vector(axis[-1]) - Vector(axis[-2]), rad(1.0), 14, 0.3, 4)

    # what is left of the limbs: each one ends in a break, not in a point
    for a, b, c, r, tw in (((0.45, 0.16, 0.6), (0.62, 0.56, 0.92), (0.66, 0.98, 1.4), 0.135, 1), ((1.25, -0.24, 0.5), (1.5, -0.72, 0.62), (1.86, -1.08, 0.92), 0.115, 1),
                           ((-0.35, 0.08, 0.84), (-0.24, 0.12, 1.1), (-0.27, 0.2, 1.38), 0.1, 0), ((0.95, 0.12, 0.6), (1.16, 0.3, 0.8), (1.3, 0.52, 0.88), 0.075, 0)):
        a, b, c = Vector(a), Vector(b), Vector(c); m.tube([a, a.lerp(b, 0.5) + UP * 0.03, b, b.lerp(c, 0.55) + UP * 0.03, c], (r * 1.15, r * 0.62), BARK, seg=8, paint=bark, cap=False, solid=True)
        snapped(c, c - b, r * 0.62, 6, 0.16, 0)
        if tw:
            q = b.lerp(c, 0.3); d = (c - b).normalized(); s = d.cross(UP).normalized(); w = [q, q + d * 0.16 + s * 0.16 + UP * 0.05, q + d * 0.26 + s * 0.36 + UP * 0.2]
            m.tube(w, (r * 0.42, r * 0.1), BARK, seg=5, paint=bark)

    # the root plate, torn out with its soil: a clod, then roots that fork and snap
    hub = Vector((-1.86, 0.02, 0.62))

    def soil(p, n, a, t):
        return mul(mix(*SOIL, 0.5 + 0.9 * n3(p, 3.2, 7)), 0.55 + 0.5 * smooth(-0.8, 0.8, n.z))
    with m.at(hub, rot=(0, -90, 0)):
        prof = [(0.4, -0.2), (0.56, -0.05), (0.55, 0.1), (0.4, 0.24), (0.18, 0.31), (0.0, 0.3)]
        rows = []
        for j, (r, z) in enumerate(prof):
            row = []
            for k in range(15):
                a = TAU * k / 15; o = Vector((math.cos(a), math.sin(a), 0)); w = 1 + 0.5 * n3((o.x * 1.9, o.y * 1.9, z), 1.3, 21); q = o * r * w + UP * (z + 0.1 * n3((o.x * r * 3, o.y * r * 3, 0), 1.4, 5))
                nn = (o * (1.0 if j < 2 else 0.6 if j < 4 else 0.15) + UP * (-0.5 if j == 0 else 0.25 if j == 1 else 0.8)).normalized(); wn = m.stack[-1].to_3x3() @ nn
                row.append(m.vert('env', q, nn, soil(m.stack[-1] @ q, wn, a, 0)))
            if rows:
                for k in range(15): m.quad('env', rows[-1][k], rows[-1][(k + 1) % 15], row[(k + 1) % 15], row[k])
            rows.append(row)
    for k in range(11):
        a = TAU * k / 11 + R.uniform(-0.13, 0.13); o = Vector((0, math.cos(a), math.sin(a))); s = Vector((0, -math.sin(a), math.cos(a))) * R.uniform(-0.22, 0.22)
        L = (1.06, 0.8, 0.94)[k % 3] * R.uniform(0.94, 1.06); r = (0.165, 0.115, 0.14)[k % 3]; back = Vector((-1, 0, 0))
        if hub.z + o.z * L < 0.05: L = max(0.4, (hub.z - 0.03) / max(0.2, -o.z))          # the ones underneath are pressed flat
        w = [hub + Vector((0.42, 0, 0)) + o * 0.3, hub + Vector((0.1, 0, 0)) + o * 0.5, hub + o * L * 0.78 + s * 0.5 + back * 0.08, hub + o * L + s + back * R.uniform(0.1, 0.4)]
        cut = k % 3 != 1 and w[-1].z > 0.15; m.tube(w, (r * 1.25, r * (0.5 if cut else 0.12)), '#7a5c46', seg=6, paint=bark, cap=not cut)
        if cut: snapped(w[-1], w[-1] - w[-2], r * 0.5, 6, 0.12, 0)
        if k % 2 == 0:                                                                 # a thin one hanging off it
            q = w[1].lerp(w[2], 0.7); m.tube([q, q + back * 0.17 + s * 0.6, q + back * 0.22 + s - UP * R.uniform(0.18, 0.34)], (0.032, 0.006), '#8a6c52', seg=4, paint=bark, cap=False)
    for x, y, z, r in ((-2.06, 0.3, 0.86, 0.1), (-2.08, -0.26, 0.42, 0.12), (-2.1, -0.12, 0.98, 0.07)):        # stones it took along
        m.lump((x, y, z), (r * 0.8, r * 1.1, r), '#6e6a66', mat='env', top='#b4aea2', sub=2, amp=0.16)
    m.lump((-2.05, 0.05, -0.04), (0.3, 0.55, 0.13), '#33261c', mat='env', top='#5e4632', sub=2, amp=0.3)

    for x, y, z, sx, sy, sz in ((-1.02, 0.16, 0.86, 0.3, 0.19, 0.085), (-0.74, 0.0, 0.845, 0.2, 0.14, 0.06), (-0.62, 0.25, 0.78, 0.17, 0.12, 0.07), (-0.02, 0.06, 0.74, 0.24, 0.15, 0.07),
                                (0.22, -0.06, 0.725, 0.13, 0.1, 0.05), (0.74, 0.06, 0.645, 0.2, 0.13, 0.055), (-1.45, -0.02, 0.98, 0.17, 0.2, 0.075)):       # cushions grown out of the painted moss, never laid on top
        m.lump((x, y, z), (sx, sy, sz), '#46622a', top='#7f9a40', sub=2 if sx > 0.18 else 1, amp=0.26)
    for x, z, s in ((-0.22, 0.6, 0.17), (0.02, 0.5, 0.14), (-0.44, 0.47, 0.12), (0.2, 0.62, 0.1)):               # bracket fungus on the side players see
        m.lump((x, -0.36, z), (s, s, s * 0.3), '#8a4a22', mat='env', top='#d8a05c', sub=2 if s > 0.13 else 1, amp=0.08)
    with m.at((1.02, -0.4, 0.44), rot=(-16, 4, -6)):                                     # somebody has already marked it down
        for q, (w, h, c) in enumerate(((0.15, 0.1, '#f2c83c'), (0.11, 0.022, '#c23a2c'), (0.085, 0.012, '#4a3a30'))):
            z = (0, 0.03, -0.045)[q]; m.quad('env', *[m.vert('env', (x, -0.012 - 0.004 * q, z + v), (0, -1, 0.1), c) for x, v in ((-w, -h), (w, -h), (w, h), (-w, h))])
        for x, z, s in ((-0.15, 0, 1), (0.15, 0, -1)): m.quad('env', *[m.vert('env', (x, y, v), (-s, 0, 0), '#c89c28') for y, v in ((0.1, -0.1), (-0.012, -0.1), (-0.012, 0.1), (0.1, 0.1))][::s])
    return m
