"""The packs of the Freezer Aisle (see monsters.py): freezer frostling, freezer yeti, icebound cultist, glacial skitterer.

Materials of their own, dressed by js/mon-ice.js: mat='deep' (thick ice, opaque: a dark heart, bright where it turns away),
'clear' (ice you can see into; it needs something worth seeing inside), 'run' (light that travels outward through a limb),
'flick' (a freezer lamp on its way out) and 'lit' (paint that keeps some light of its own: what is behind ice).
The rule down there: the cave is dark, blue and violet, so a body is pale ice (cyan, never the floor's own blue), dark only at its
roots and in its hollows, white at tips and top edges, and each monster owns one colour that the cave does not have (amber eyes, a red price tag, a wine red robe, a ham)."""
import math, random
from monlib_b import *
from monlib import _rotm, _align
from monlib_b import _eul
from mon_things import crystal, blade, fall_apart

monlib.MATS['clear'] = (0.12, 0.0); monlib.MATS['deep'] = (0.2, 0.0); monlib.MATS['lit'] = (0.6, 0.0); monlib.MATS['rime'] = (0.95, 0.0)
GLOW_PEAK['run'] = 1.5; GLOW_BASE['run'] = 0.3; GLOW_PEAK['flick'] = 1.5; GLOW_BASE['flick'] = 0.3

ICE = C('#8edcf0'); PALE = C('#d6f3fb'); MIDB = C('#4299c6'); DEEP = C('#17477a'); INKB = C('#081a36'); FROST = C('#f6fcff')
COLD = C('#6fe4ff'); IC = 'srfw_ice'; SN = 'srfw_snow'


def grad(m, pc, a, b_, *stops):
    """Paint a piece along the line a -> b_: stops are (0..1, colour). m.lamp = (point, reach, colour) shines on it."""
    a, ax = V(a), V(b_) - V(a); L2 = max(ax.dot(ax), 1e-9); out = []; lamp = getattr(m, 'lamp', None)
    for v in pc['v']:
        k = (v - a).dot(ax) / L2; c = stops[0][1]
        for (k0, c0), (k1, c1) in zip(stops, stops[1:]):
            if k >= k0:
                c = mix(c0, c1, max(0.0, min(1.0, (k - k0) / max(1e-6, k1 - k0))))
        if lamp:
            c = mix(c, lamp[2], 0.85 * math.exp(-((v - lamp[0]).length / lamp[1]) ** 2))
        out.append(c)
    pc['vc'] = out
    return pc


def knap(pc, a, axis, seed, j=0.16):
    """No two facets alike: every ring point in or out a little, so that no two of its faces catch the light alike."""
    rnd = random.Random(seed); a, u = V(a), V(axis).normalized()
    for i, v in enumerate(pc['v']):
        c = a + u * (v - a).dot(u); pc['v'][i] = c + (v - c) * rnd.uniform(1 - j, 1 + j)
    return pc


def shard(m, p0, p1, r, bone, root=DEEP, mid=MIDB, tip=FROST, n=6, mat='deep', w=0.3, back=0.15, tw=0.0, seed=0):
    """A crystal that grew where it stands: its root runs on behind p0 into its neighbours, dark there and white at the tip."""
    p0, p1 = V(p0), V(p1); L = (p1 - p0).length
    pc = m.lathe([(0, -back * L), (r * 0.7, 0), (r, L * w), (r * 0.6, L * (w + (1 - w) * 0.5)), (0, L)], mid, bone, base=p0, axis=p1 - p0, n=n, mat=mat, thr=12, rot=(0, 0, tw))
    return grad(m, knap(pc, p0, p1 - p0, seed + int(tw)), p0, p1, (0.0, root), (w + 0.05, mid), (w + (1 - w) * 0.5, mix(mid, tip, 0.45)), (1.0, tip))


def ishard(m, p0, p1, r, bone, seed=0, w=0.3, back=0.25, n=6, tw=0.0):
    """The same crystal, but one looks into it: a skin of clear ice, blue at the root and a window toward the tip, round a dark heart."""
    p0, p1 = V(p0), V(p1); d = p1 - p0
    shard(m, p0 - d * 0.05, p0 + d * 0.6, r * 0.6, bone, INKB, DEEP, MIDB, n=4, seed=seed + 3, w=0.25, back=back, tw=tw)
    return shard(m, p0, p1, r, bone, C('#3f8fd0'), C('#8ecbee'), FROST, n=n, mat='clear', seed=seed, w=w, back=back, tw=tw)


def limb(m, a, b_, r0, r1, bone, c0=DEEP, c1=MIDB, over=0.16, sides=2, seed=0, n=6, tip=FROST, out=(0, 0, 1)):
    """One bone of an arm or leg: a long shard that runs past both joints, and splinters lying along it."""
    a, b_ = V(a), V(b_); L = (b_ - a).length; u = (b_ - a) / L; rnd = random.Random(seed)
    pc = m.lathe([(0, -over * L), (r0 * 0.85, -0.03 * L), (r0 * 1.12, L * 0.22), ((r0 + r1) * 0.5, L * 0.58), (r1 * 1.08, L * 0.92), (0, L * (1 + over))], c1, bone, base=a, axis=u, n=n, mat='deep', thr=12, rot=(0, 0, seed * 23))
    grad(m, knap(pc, a, u, seed), a, b_, (0.0, c0), (0.55, c1), (1.0, mix(c1, ICE, 0.5)), (1 + over, PALE))
    o0 = V(out) - u * V(out).dot(u); o0 = o0.normalized() if o0.length > 1e-3 else u.orthogonal().normalized()
    for j in range(sides):
        o = Matrix.Rotation(rad((-1) ** j * (18 + 50 * (j // 2)) + rnd.uniform(-14, 14)), 3, u) @ o0; r = (r0 + (r1 - r0) * j / max(1, sides)) * rnd.uniform(0.5, 0.68)
        p = a.lerp(b_, 0.06 + 0.3 * j) + o * r0 * 0.62; q = a.lerp(b_, min(1.05, 0.66 + 0.3 * j)) + o * (max(r0, r1) * 1.55); shard(m, p, q, r, bone, c1, ICE, tip, n=5, seed=seed + j * 7, tw=j * 40)
    return pc


def facet(m):
    """Thick ice is flat-shaded by its material (js/mon-ice.js), so its pieces can share their corners: a quarter of the vertices."""
    for pc in m.pieces:
        if not pc['fuse'] and m.alias.get(pc['mat'], pc['mat']) in ('deep', 'clear'):
            pc['thr'] = 180


def rod(m, a, b_, r0, r1, col, bone, n=5, mat='clear', belly=1.25, tw=0.0, low=None):
    """A faceted shard for a limb: fattest a third of the way along, cut off at both ends."""
    a, b_ = V(a), V(b_); L = (b_ - a).length
    pc = m.lathe([(0, 0), (r0 * 0.72, 0), (max(r0, r1) * belly, L * 0.32), (r1, L * 0.86), (r1 * 0.5, L), (0, L)], col, bone, base=a, axis=b_ - a, n=n, mat=mat, thr=20, rot=(0, 0, tw))
    if low is not None:
        ax = (b_ - a) / max(L, 1e-6); pc['vc'] = [mix(col, low, max(0, min(1, (v - a).dot(ax) / L))) for v in pc['v']]
    return pc


def icicle(m, p, L, r, bone, col=None, mat='clear', d=(0, 0, -1), n=5):
    p, d = V(p), V(d).normalized()
    return m.lathe([(0, -r * 0.4), (r, 0), (r * 0.62, L * 0.38), (r * 0.26, L * 0.75), (0, L)], col or PALE, bone, base=p, axis=d, n=n, mat=mat, thr=40)


def plate(m, p0, p1, w, thick, out, bone, root=DEEP, mid=MIDB, tip=FROST, bow=0.12, seed=0, belly=0.38, under=0.45, blunt=0.0):
    """One of the few BIG pieces a body is read by: a broad slab with a ridge down its outer side, bowed over what it covers.
    out = the way its ridge faces; its underside is dark, so a plate always parts from what lies behind it."""
    p0, p1 = V(p0), V(p1); d = p1 - p0; L = d.length; u = d / L; o = V(out) - u * V(out).dot(u); o.normalize(); s = u.cross(o); rnd = random.Random(seed); vs, cs, rings = [], [], []
    prof = ((0.0, 0.42, 0.5), (0.16, 0.86, 0.9), (belly, 1.0, 1.0), (0.72, 0.62, 0.72), (1.0, blunt, blunt))
    bm = bmesh.new()
    for k, wk, tk in prof:
        c = p0 + d * k + o * bow * L * math.sin(math.pi * min(1, k)) ; base = mix(root, mid, min(1, k / belly)) if k < belly else mix(mid, tip, (k - belly) / (1 - belly)); j = lambda a=0.1: rnd.uniform(1 - a, 1 + a)
        if wk < 1e-6:
            rings.append([bm.verts.new(c)]); cs.append(tip); continue
        W_, T_ = w * wk, thick * tk
        q = [(s * W_ * j(), -0.05, 1.12), (s * W_ * 0.42 * j() + o * T_ * 0.85 * j(), 0, 1.0), (s * -W_ * 0.12 + o * T_ * 1.1 * j(), 0, 1.18), (s * -W_ * 0.62 * j() + o * T_ * 0.66 * j(), 0, 0.86), (s * -W_ * j(), 0, 1.05), (o * -T_ * 0.35, 0, under)]
        ring = []
        for v, sh, f in q:
            ring.append(bm.verts.new(c + v + u * rnd.uniform(-0.035, 0.035) * L)); cs.append(tuple(min(1.0, x * f) for x in base))
        rings.append(ring)
    n = 6
    for a, b2 in zip(rings, rings[1:]):
        for i in range(n):
            i2 = (i + 1) % n
            bm.faces.new((a[i], a[i2], b2[0]) if len(b2) == 1 else (a[i], a[i2], b2[i2], b2[i]))
    bm.faces.new(rings[0][::-1])
    if len(rings[-1]) > 1:
        bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); pc = m._add(bm, mid, bone, 'deep', None, 12); lamp = getattr(m, 'lamp', None)
    if lamp:
        cs = [mix(c, lamp[2], 0.85 * math.exp(-((v - lamp[0]).length / lamp[1]) ** 2)) for c, v in zip(cs, pc['v'])]
    pc['vc'] = cs
    return pc


def deepen(m, spots, col=None, bones=None):
    """Depth by paint: whatever ice lies inside one of the spots (point, radii, strength) goes to ink. Called last."""
    col = col or C('#050f26')
    for pc in m.pieces:
        if pc['fuse'] or m.alias.get(pc['mat'], pc['mat']) not in ('deep', 'clear') or (bones and pc['bone'] not in bones):
            continue
        vc = pc.get('vc') or [pc['col']] * len(pc['v']); out = []
        for v, c in zip(pc['v'], vc):
            k = 0.0
            for p, rr, s in spots:
                q = v - V(p); rr = V(rr) if not isinstance(rr, (int, float)) else V((rr, rr, rr)); k = max(k, s * math.exp(-((q.x / rr.x) ** 2 + (q.y / rr.y) ** 2 + (q.z / rr.z) ** 2)))
            out.append(mix(c, col, k))
        pc['vc'] = out


def turnto(a, b_):
    """Euler degrees that take direction a to direction b_, and the matrix."""
    M_ = V(a).rotation_difference(V(b_)).to_matrix()
    return _eul(M_), M_


# ------------------------------------------------------------------ mon_freezer_frostling
# What grows in a chest freezer nobody defrosts: one jagged, hunched mass of crystal that got up, with the freezer's own light
# bulb still burning behind its ribs (on its way out: it blinks), freezer frost for hair and a red REDUCED tag on one ear.

@model('mon_freezer_frostling', tris=8900, size=1.35)
def mon_freezer_frostling(m):
    """Read by a few big plates (skull, shoulders, chest, forearms, back crest, thighs); the trunk behind them is ink, the arms are pale,
    so that every limb parts from the body by value alone. Small shards only where something bends."""
    b(m); m.cavity = 0.45; m.dirt = (DEEP, 0.0, 0.0); m.cool = 0.04; m.alias = {'srfw_paper': 'lit', 'srfw_iron': 'deep', 'srfw_crystal': 'deep', IC: 'deep', SN: 'rime'}
    TAGC = C('#e8241c'); WHT = C('#e8fbff'); Z = V((0, 0, 1)); NAVY = C('#0f3058'); RIM = C('#d2f2ff')
    r = skeleton(m, H=1.3, hip=0.385, hunch=20, y0=0.08, sh_w=0.235, sh_drop=0.02, hip_w=0.125, stance=1.5, knee=0.11, neck=0.045, head_r=0.21, head_fwd=0.1, ua=0.25, fa=0.29, hand=0.1,
                 armL=dict(spread=50, swing=16, elbow=52, twist=14), armR=dict(spread=54, swing=6, elbow=64, twist=18), ankle=0.07, ball=0.1, heel=0.05, turn=18)
    Q, Hc, S, Pc = r.Q, r.Hc, r.S, r.Pc
    m.bone('jaw', Hc + V((0, -0.02, -0.08)), 'head'); m.bone('hair', Hc + V((0, 0.05, 0.12)), 'head')
    m.bone('tail1', Pc + V((0, 0.09, 0)), 'body'); m.bone('tail2', Pc + V((0, 0.27, 0.03)), 'tail1')
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.bone('ear' + nm, Hc + V((sx * 0.19, 0.03, 0.03)), 'head')
    # ---- the lamp: a cut gem deep in a bowl of ice; white only at its heart, cyan round that, blue at the rim
    bc = Q(0.53, -0.085); m.bone('core', bc, 'chest'); m.lamp = (bc + V((0, -0.05, 0)), 0.27, C('#8ff0ff')); la = V((0, -0.95, 0.3)).normalized(); rnd = random.Random(5)
    def flick(pc, fn):
        pc['vc'] = [fn(v) for v in pc['v']]; return pc
    def ramp(stops, d):
        for (d0, c0), (d1, c1) in zip(stops, stops[1:]):
            if d <= d1:
                return mix(c0, c1, max(0.0, (d - d0) / (d1 - d0)))
        return stops[-1][1]
    GEM = ((0.0, (1.5, 1.5, 1.5)), (0.027, C('#f0feff')), (0.05, C('#6fe0ff')), (0.072, C('#2a9cf0')), (0.092, C('#0a48ac')))
    gem = m.lathe([(0, -0.05), (0.055, -0.035), (0.092, 0.0), (0.072, 0.024), (0.05, 0.038), (0.027, 0.045), (0, 0.047)], WHT, 'core', base=bc, axis=la, n=9, mat='flick', thr=12, scale=(0.9, 1.25, 1))
    flick(gem, lambda v: tuple(x * rnd.uniform(0.72, 1.15) for x in ramp(GEM, (v - bc - la * (v - bc).dot(la)).length / 1.08)))
    bw = bc + V((0, 0.085, 0.0)); GLOWS = ((0.0, C('#a8f0ff')), (0.08, C('#4cc0f4')), (0.12, C('#1f86d8')), (0.16, C('#0a3474')), (0.21, C('#020c20')))
    flick(m.lathe([(0, 0), (0.055, 0.004), (0.105, 0.02), (0.155, 0.055), (0.20, 0.10), (0.205, 0.09), (0.12, -0.005), (0, -0.015)], WHT, 'chest', base=bw, axis=(0, -0.97, 0.22), n=11, mat='flick', thr=180, scale=(1, 1.3, 1)), lambda v: ramp(GLOWS, (v - bw).length))
    pc = m.chunk(Q(0.6, 0.13), (0.4, 0.19, 0.5), INKB, 'chest', rot=(20, 0, 0), cuts=[((0.12, 0.05, 0), (0.75, 0.65, 0.1)), ((-0.12, 0.05, 0), (-0.75, 0.65, 0.1)), ((0.14, 0, -0.1), (0.85, 0.1, -0.5)), ((-0.14, 0, -0.1), (-0.85, 0.1, -0.5)), ((0, 0.06, 0.16), (0, 0.7, 0.7))], n=5, seed=3, bevel=0.0, mat='deep'); grad(m, pc, Q(0, 0.1), Q(1.1, 0.1), (0, INKB), (0.7, INKB), (1, DEEP))
    # ---- a neck: shards from the collar up into the skull and from the skull down into the collar, so that no pose shows through
    for i, (x, y) in enumerate(((0.06, -0.045), (-0.06, -0.03), (0.0, 0.085))):
        shard(m, Q(0.9, y + 0.05, x * 1.7), Hc + V((x * 0.5, y * 0.6 + 0.03, 0.0)), 0.1, 'chest', INKB, DEEP, MIDB, seed=90 + i, w=0.45, tw=i * 40)
    for i, (x, y) in enumerate(((0.075, -0.03), (-0.075, -0.02), (0.0, 0.08))):
        shard(m, Hc + V((x, y * 0.7 + 0.02, -0.03)), Q(0.9, y * 0.8 + 0.05, x * 0.9), 0.095, 'head', DEEP, INKB, DEEP, seed=94 + i, w=0.4, tw=i * 50, back=0.05)
    # ---- trunk. In front two chest plates over the ribs, lit from below; ribs; the flank itself is nearly black
    for sx in (1, -1):
        shard(m, Q(-0.02, 0.04, sx * 0.08), Q(1.0, 0.08, sx * 0.24), 0.125, 'chest', INKB, NAVY, MIDB, seed=10 + sx, w=0.55, back=0.05)
        plate(m, Q(0.93, -0.12, sx * -0.015), Q(0.9, 0.0, sx * 0.31), 0.085, 0.05, (sx * 0.25, -0.8, 0.5), 'chest', C('#5fb4dc'), C('#3f96c8'), NAVY, bow=0.12, seed=14 + sx, belly=0.45)
        for i, (k, w) in enumerate(((0.74, 0.215), (0.53, 0.225), (0.33, 0.18))):      # the ribs: ice hoops that do not quite meet, the lamp behind them
            pts = [Q(k + 0.06, 0.08, sx * w * 0.85), Q(k, -0.06, sx * w), Q(k - 0.06, -0.195, sx * w * 0.74), Q(k - 0.12 + 0.02 * i, -0.235, sx * w * (0.24 if sx > 0 else 0.3))]
            pc = blade(m, pts, [0.038, 0.05, 0.038, 0.0], 0.034, MIDB, 'chest', side=(0, 0.35, 1), mat='deep', thr=12); grad(m, pc, pts[0], pts[3], (0, INKB), (0.4, DEEP), (0.62, MIDB), (1, PALE))
    lo = m.lamp; m.lamp = None                                                   # two splinters lie right across the lamp, dark against it
    shard(m, Q(0.8, -0.215, 0.17), Q(0.34, -0.235, 0.015), 0.036, 'chest', MIDB, C('#2a78b4'), ICE, n=5, seed=3, w=0.35); shard(m, Q(0.24, -0.19, -0.15), Q(0.47, -0.245, -0.012), 0.032, 'chest', MIDB, C('#2a78b4'), ICE, n=5, seed=5, w=0.4)
    m.lamp = lo
    # pelvis: three shards that point down past each other, and one plate for a belly
    for i, (x, y, k, ex, ey, L_, rr) in enumerate(((0.09, 0.0, 0.2, 0.05, 0.0, 0.25, 0.1), (-0.09, 0.0, 0.2, -0.05, 0.0, 0.27, 0.1), (0.0, 0.11, 0.24, 0.0, 0.06, 0.27, 0.115))):
        p = Q(k, y, x); shard(m, p, p + V((ex, ey, -L_)), rr, 'body', INKB, NAVY, MIDB, seed=20 + i, tw=i * 27, back=0.35)
    plate(m, Q(0.27, -0.1), Q(-0.05, -0.15) - Z * 0.13, 0.09, 0.05, (0, -1, 0.1), 'body', MIDB, MIDB, PALE, bow=0.06, seed=21)
    # ---- the back: four crest plates, small to great to small, one line from the nape to the tail, over two broad shoulder blades
    for sx in (1, -1):
        plate(m, Q(1.04, 0.17, sx * 0.1), Q(0.2, 0.2, sx * 0.13), 0.135, 0.07, (sx * 0.6, 0.8, 0.2), 'chest', C('#5fb0d4'), C('#2a72a6'), NAVY, bow=0.12, seed=12 + sx, belly=0.35)
        plate(m, Q(0.42, 0.14, sx * 0.09), Q(-0.12, 0.17, sx * 0.1), 0.095, 0.05, (sx * 0.5, 0.85, 0.0), 'body', DEEP, C('#1d5c92'), INKB, bow=0.1, seed=17 + sx, belly=0.35)
        # the lamp leaks out through cracks in the flank: a cold glow in profile too
        for k0, k1, r_ in ((0.66, 0.60, 0.128), (0.44, 0.5, 0.125), (0.27, 0.22, 0.105)):
            pts = [Q(k0 + (k1 - k0) * i / 3 + (0.035 if i % 2 else 0.0), 0.05 + r_ * math.sin(rad(a_)), sx * (0.08 + 0.16 * k0 + r_ * math.cos(rad(a_)))) for i, a_ in enumerate((62, 24, -16, -58))]
            flick(blade(m, pts, [0.0, 0.017, 0.024, 0.009], 0.016, WHT, 'chest', side=(0, 0.2, 1), mat='flick', thr=60), lambda v, z0=pts[2]: ramp(((0.0, C('#b8f4ff')), (0.07, C('#3cb4f0')), (0.16, C('#0a48ac')), (0.3, C('#04204c'))), (v - z0).length))
    for i, (k, L_, rr, th) in enumerate(((0.98, 0.42, 0.095, 0.065), (0.72, 0.6, 0.135, 0.085), (0.42, 0.52, 0.125, 0.08), (0.12, 0.36, 0.1, 0.06))):
        p = Q(k, 0.13); d = V((0.03 * (-1) ** i, 0.8, 0.8 - 0.14 * i)).normalized(); plate(m, p - d * 0.05, p + d * L_, rr, th, (0.0, 0.7, -0.7), 'chest' if k > 0.4 else 'body', INKB, C('#2a72a6'), C('#bfe6f4'), bow=-0.14, seed=30 + i, belly=0.3, under=0.7)
    # ---- the head: a wedge, far too big, all grin
    m.lamp = (bc + V((0, -0.05, 0.14)), 0.15, COLD)
    hd = m.chunk(Hc + V((0, 0.02, 0.035)), (0.47, 0.4, 0.33), ICE, 'head', cuts=[((0, -0.145, 0.02), (0, -0.9, 0.44)), ((0.17, 0, -0.04), (0.82, -0.1, -0.56)), ((-0.17, 0, -0.04), (-0.82, -0.1, -0.56)), ((0, 0.1, 0.12), (0, 0.6, 0.8)), ((0, 0.13, -0.05), (0, 0.75, -0.66)), ((0.17, 0.13, 0), (0.7, 0.7, 0)), ((-0.17, 0.13, 0), (-0.7, 0.7, 0))], n=5, seed=8, low=DEEP, bevel=0.013, depth=(0.05, 0.12), mat='deep', edge=1.6)
    for i, v in enumerate(hd['v']):                                              # the face is pale, the back of the skull dark: the hair grows out of that
        k = max(0.0, min(1.0, (v.y - Hc.y + 0.06) / 0.12)); hd['vc'][i] = mix(hd['vc'][i], NAVY, 0.92 * k)
    fo = Hc + V((0, -0.128, 0.05)); fu = V((0, 0.44, 0.9)).normalized(); fn = V((0, -0.9, 0.44)).normalized()
    on = lambda x, z, h=0.0: fo + V((x, 0, 0)) + fu * z + fn * h
    jw = m.chunk(Hc + V((0, -0.095, -0.12)), (0.31, 0.2, 0.066), MIDB, 'jaw', rot=(6, 0, 0), cuts=[((0.1, -0.06, 0), (0.66, -0.75, 0)), ((-0.1, -0.06, 0), (-0.66, -0.75, 0))], n=3, seed=5, low=DEEP, bevel=0.01, mat='deep', edge=1.6)
    grad(m, jw, Hc + V((0, 0, -0.16)), Hc + V((0, 0, -0.08)), (0, C('#3fb6ea')), (1, ICE))      # lit from below
    m.fin([on(x, z, -0.004) for x, z in ((-0.17, -0.025), (-0.12, -0.085), (0, -0.115), (0.12, -0.085), (0.17, -0.025), (0.1, -0.05), (0, -0.062), (-0.1, -0.05))], 0.03, INKB, 'head', mat='deep', thr=40)      # the grin
    m.bx(Hc + V((0, -0.085, -0.085)), (0.26, 0.17, 0.02), INKB, 'jaw', mat='deep', bevel=0.0)
    for x, L_ in ((-0.135, 0.035), (-0.085, 0.055), (-0.03, 0.04), (0.028, 0.06), (0.085, 0.04), (0.132, 0.05)):
        icicle(m, on(x, -0.045 - 0.02 * (1 - (x / 0.15) ** 2), 0.012), L_, 0.0185, 'head', FROST, mat='deep', d=-fu - fn * -0.1, n=4)
    for x, L_ in ((-0.1, 0.05), (-0.05, 0.036), (0.0, 0.052), (0.05, 0.034), (0.1, 0.055)):
        icicle(m, Hc + V((x, -0.185 + 0.35 * abs(x), -0.092)), L_, 0.017, 'jaw', FROST, mat='deep', d=(0, -0.12, 1), n=4)
    for sx, nm in ((1, 'L'), (-1, 'R')):
        s = 1.0 if sx > 0 else 0.82                                                                         # one eye always a little narrower
        eye = ((0.026, 0.018), (0.075, 0.002), (0.156, 0.03), (0.18, 0.09 * s + 0.01), (0.11, 0.096 * s), (0.042, 0.05))
        m.fin([on(sx * x, z, 0.004) for x, z in eye][::sx], 0.016, INKB, 'head', mat='deep', thr=50)
        flick(m.fin([on(sx * (0.1 + (x - 0.1) * 0.72), 0.048 + (z - 0.048) * 0.7, 0.016) for x, z in eye][::sx], 0.018, WHT, 'head', mat='flick', thr=50), lambda v, e_=on(sx * 0.1, 0.045): mix(C('#c8fbff'), C('#2fb4f4'), min(1, (v - e_).length / 0.07)))
        shard(m, on(sx * 0.0, 0.05, 0.02), on(sx * 0.25, 0.165 if sx > 0 else 0.14, 0.02), 0.05, 'head', ICE, PALE, FROST, n=5, seed=20 + sx, w=0.4, back=0.1)
        plate(m, Hc + V((sx * 0.15, -0.1, -0.075)), Hc + V((sx * 0.29, 0.13, 0.02)), 0.06, 0.04, (sx, -0.3, 0.1), 'head', MIDB, ICE, FROST, seed=24 + sx)      # cheek
        # ears like a bat's, if a bat were a bag of cubes
        e0 = Hc + V((sx * 0.17, 0.02, 0.03)); e1 = Hc + V((sx * 0.5, 0.12, 0.2 if sx > 0 else 0.15))
        pc = blade(m, [e0, e0.lerp(e1, 0.35) + V((0, 0, 0.035)), e0.lerp(e1, 0.7) + V((0, 0, 0.02)), e1], [0.05, 0.105, 0.06, 0.0], 0.055, ICE, 'ear' + nm, side=(0.0, -0.35, 1), mat='deep', thr=12); grad(m, pc, e0, e1, (0, NAVY), (0.4, MIDB), (1, FROST))
    icicle(m, on(0, 0.03, 0.0), 0.19, 0.036, 'head', PALE, mat='clear', d=(0.06, -0.75, -0.55), n=5); icicle(m, on(0, 0.03, 0.0), 0.13, 0.02, 'head', MIDB, mat='deep', d=(0.06, -0.75, -0.55), n=4)
    m.lamp = lo
    # ---- arms: pale, against the ink of the trunk. A shoulder plate, a forearm plate that runs on past the elbow, a hand
    for sx, nm in ((1, 'L'), (-1, 'R')):
        sh, el, wr, d2 = r.sh[sx], r.el[sx], r.wr[sx], r.d2[sx]; d1 = r.d1[sx]; out = V((sx * 0.75, 0.35, 0.55))
        limb(m, sh, el, 0.068, 0.066, 'arm' + nm, INKB, NAVY, over=0.3, sides=0, seed=40 + sx, out=out); m.lamp = (el.lerp(wr, 0.55) + V((-sx * 0.1, -0.02, 0.0)), 0.13, C('#3aa8ec')); limb(m, el, wr, 0.074, 0.098, 'fore' + nm, INKB, DEEP, over=0.3, sides=0, seed=44 + sx, out=out, n=7)
        plate(m, sh + V((-sx * 0.09, 0.0, 0.075)), sh.lerp(el, 0.8) + out * 0.18, 0.156, 0.078, V((sx * 0.45, 0.1, 0.9)), 'arm' + nm, C('#2f80b0'), C('#5cb0d6'), C('#17477a'), bow=0.19, seed=42 + sx, belly=0.45)
        m.lamp = lo; o_ = V((sx * 0.55, 0.45, 0.7)); o_ = (o_ - d2 * o_.dot(d2)).normalized(); plate(m, wr + d2 * 0.02 + o_ * 0.05, el - d2 * 0.19 + o_ * 0.1, 0.126, 0.072, o_, 'fore' + nm, C('#c4e8f4'), C('#4fa4cc'), C('#1d5c92'), bow=0.13, seed=46 + sx, belly=0.42)
        # the hand: a wedge that widens out of the wrist, a knuckle shard for every finger, and the claw grows out of the knuckle
        F = Fr(wr + d2 * 0.05, frame_zy(d2, (0, -1, 0.2)).to_4x4()); pc = m.lathe([(0, -0.2), (0.07, -0.13), (0.092, -0.03), (0.105, 0.055), (0.07, 0.11), (0, 0.13)], MIDB, 'fore' + nm, base=F.o, axis=d2, n=7, mat='deep', thr=12, scale=(1, 1, 1)); knap(pc, F.o, d2, 50 + sx, 0.2)
        for i, v in enumerate(pc['v']):
            q_ = F.R.transposed() @ (v - F.o); pc['v'][i] = F.p(q_.x * (1.0 + 1.6 * max(0, q_.z + 0.1)), q_.y * 0.72, q_.z)
        grad(m, pc, F.p(0, 0, -0.15), F.p(0, 0, 0.13), (0, DEEP), (0.6, MIDB), (1, ICE))
        for i, (x, y) in enumerate(((-0.085, 0.01), (0.0, 0.03), (0.085, 0.01), (sx * -0.10, -0.045))):
            k = 0.2 if i == 3 else 0.29; kz = 0.0 if i == 3 else 0.075; pts = [F.p(x * 1.05, y, kz - 0.03), F.p(x * 1.35, y + 0.055, kz + 0.07), F.p(x * 1.55, y + 0.05, kz + k * 0.55), F.p(x * 1.5, y - 0.005, kz + k)]
            shard(m, F.p(x * 0.75, y * 0.6, kz - 0.09), F.p(x * 1.4, y + 0.075, kz + 0.1), 0.048, 'fore' + nm, DEEP, MIDB, PALE, n=5, seed=54 + i, w=0.6, back=0.25)
            grad(m, blade(m, pts, [0.03, 0.037, 0.026, 0.0], 0.036, FROST, 'fore' + nm, side=F.d(1, 0, 0), mat='deep', thr=30), pts[0], pts[3], (0, MIDB), (0.35, ICE), (0.6, PALE), (0.8, FROST))
        # ---- legs: one thigh plate, one shin plate, a foot
        hj, kn, an = r.hj[sx], r.kn[sx], r.an[sx]; D = Matrix.Rotation(rad(sx * r.turn), 3, 'Z'); q = lambda x, y, z, An=an, D=D: V((An.x, An.y, 0)) + D @ V((x, y, z))
        limb(m, hj, kn, 0.1, 0.08, 'leg' + nm, INKB, INKB, over=0.32, sides=0, seed=60 + sx); limb(m, kn, an, 0.08, 0.07, 'shin' + nm, INKB, DEEP, over=0.22, sides=0, seed=64 + sx)
        plate(m, hj + V((sx * 0.04, 0.03, 0.13)), kn + V((sx * 0.075, -0.05, -0.03)), 0.115, 0.055, (sx * 0.75, -0.6, 0.25), 'leg' + nm, C('#2a72a6'), C('#3a8cbc'), C('#17477a'), bow=0.12, seed=62 + sx, belly=0.4, blunt=0.3)
        plate(m, an + V((sx * 0.01, -0.035, 0.0)), kn + V((sx * 0.02, -0.11, 0.1)), 0.075, 0.045, (sx * 0.4, -1, 0.2), 'shin' + nm, C('#9ad4ea'), MIDB, DEEP, bow=0.06, seed=66 + sx, belly=0.55)
        for x, y, h2, rr in ((0.0, 0.08, 0.055, 0.066), (-0.04, -0.02, 0.07, 0.056), (0.045, -0.01, 0.07, 0.056)):      # heel and instep: three wedges lying over each other
            shard(m, q(x, y, h2), q(x * 1.7, y - 0.17, 0.04), rr, 'foot' + nm, DEEP, MIDB, ICE, n=6, seed=80 + sx + int(x * 100), back=0.25, w=0.35)
        for x in (-0.062, 0.0, 0.062):
            pts = [q(x * 1.1, -0.07, 0.055), q(x * 1.6, -0.18, 0.064), q(x * 1.9, -0.285, 0.004)]; grad(m, blade(m, pts, [0.034, 0.032, 0.0], 0.034, FROST, 'foot' + nm, side=D @ V((1, 0, 0)), mat='deep', thr=30), pts[0], pts[2], (0, MIDB), (0.4, PALE), (0.75, FROST))
    # ---- the crest runs on into the tail
    t0, t1, t2, t3 = Pc + V((0, 0.06, 0.02)), Pc + V((0, 0.27, 0.03)), Pc + V((0.02, 0.42, 0.14)), Pc + V((0.05, 0.54, 0.4))
    limb(m, t0, t1, 0.085, 0.062, 'tail1', INKB, DEEP, over=0.3, sides=0, seed=70); plate(m, t0.lerp(t1, 0.45) + Z * 0.02, t1 + V((0, 0.08, 0.2)), 0.06, 0.045, (0, 0.8, -0.5), 'tail1', DEEP, MIDB, FROST, seed=71, bow=-0.1, under=0.7)
    shard(m, t1, t3, 0.07, 'tail2', DEEP, MIDB, FROST, seed=72, back=0.3)
    # ---- frost for hair: locks as long as a hand, in rows that lie over each other from the brow over the crown down to the nape, navy at the root
    m.lamp = None; FR0 = C('#0c2747'); g = m.group('frost', voxel=0.02, tris=200, smooth=3); m.ell(Hc + V((0, 0.07, 0.13)), (0.16, 0.14, 0.07), FR0, 'hair', fuse=g, mat=SN); m.ell(Hc + V((0, 0.13, 0.0)), (0.155, 0.075, 0.15), FR0, 'hair', fuse=g, mat=SN)
    # it grew in the draught of the lid: six clumps with bare ice between them, all blown over to one side. In each one or two long bent spikes, a few tufts, a fringe
    rnd = random.Random(11); WIND_ = V((0.34, 0.1, 0.0))
    def lock(p, d, LL, w_, c0, c1, curve):
        sd = V((1, 0, 0)) if abs(d.x) < 0.8 else V((0, 0, 1)); sd = (Matrix.Rotation(rad(rnd.uniform(-50, 50)), 3, d) @ (sd - d * sd.dot(d))).normalized(); q = lambda k: p + d * LL * k + curve * LL * k * k
        pts = [p - d * 0.05, q(0.3), q(0.68), q(1.0)]; pc = blade(m, pts, [w_ * 0.8, w_, w_ * 0.6, 0.0], w_ * 0.6, FROST, 'hair', side=sd, mat=SN, thr=40); grad(m, pc, pts[0], pts[3], (0.08, c0), (0.34, c1), (0.62, C('#cdeefa')), (1.0, C('#f4fdff')))
    for i, (c_, d_, big, sp, root_) in enumerate((((-0.105, -0.085, 0.165), (-0.25, -0.1, 1), 0.30, 0.035, '#1f6f9c'), ((0.075, -0.09, 0.175), (0.3, -0.1, 1), 0.38, 0.042, '#0f3560'), ((-0.02, 0.05, 0.205), (-0.12, 0.6, 1), 0.52, 0.05, '#17507e'),
            ((0.145, 0.09, 0.115), (0.75, 0.7, 0.5), 0.40, 0.05, '#2a86b0'), ((-0.15, 0.1, 0.09), (-0.7, 0.8, 0.45), 0.34, 0.05, '#0f3560'), ((0.05, 0.19, 0.05), (0.4, 0.75, -0.55), 0.48, 0.055, '#1f6f9c'), ((-0.06, 0.185, -0.075), (-0.15, 0.9, -0.55), 0.30, 0.055, '#0c2a50'), ((-0.03, 0.17, 0.12), (-0.2, 0.7, -0.35), 0.42, 0.06, '#17507e'), ((0.09, 0.17, -0.06), (0.35, 0.9, -0.5), 0.26, 0.05, '#1f6f9c'))):
        d_ = V(d_).normalized(); c0 = C(root_); c1 = mix(c0, C('#9ad8ee'), 0.6); sd_ = d_.orthogonal().normalized(); up_ = d_.cross(sd_)
        for kind, n_, L0, L1, w_ in (('spike', 2 if i in (2, 5) else 1, 1.0, 0.8, 0.034), ('tuft', 4, 0.62, 0.42, 0.04), ('fringe', 5, 0.36, 0.2, 0.018)):
            for j in range(n_):
                a_ = rnd.uniform(0, math.tau) if kind == 'spike' else math.tau * (j + rnd.uniform(-0.2, 0.2)) / n_; o_ = (sd_ * math.cos(a_) + up_ * math.sin(a_)) * sp * (0.15 if kind == 'spike' else 0.8 if kind == 'tuft' else 1.5)
                lock(Hc + V(c_) + o_ - d_ * 0.015, (d_ + o_ / sp * (0.32 if kind != 'fringe' else 0.6) + WIND_ * 0.3).normalized(), big * rnd.uniform(L1, L0), w_ * rnd.uniform(0.85, 1.15), c0, c1, WIND_ * (1.1 if kind == 'spike' else 0.7) + V((0, 0, -0.12)))
    # the same frost where it settles: the ridge of the brow, the shoulders, the backs of the arms
    g = m.group('dust', voxel=0.016, tris=420, smooth=2)
    m.ell(Hc + V((0, -0.1, 0.165)), (0.15, 0.035, 0.022), FROST, 'head', rot=(-26, 0, 0), fuse=g, mat=SN)
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.ell(r.sh[sx] + V((sx * 0.02, 0.01, 0.135)), (0.085, 0.06, 0.02), FROST, 'arm' + nm, rot=(0, sx * 24, 0), fuse=g, mat=SN)
    m.sculpt(g, s_lumps(16, 0.028)); m.scatter('dust', 46, 0.115, 0.011, lambda p, n: V((p.x, 0.5, 0.6)), region=lambda p, n: 0.0 if n.z < 0.0 else 1.0, lift=0.6, bend=0.1, seed=5, spacing=0.034, tip=(0.9, 0.98, 1.0), root=1.0, mat=SN, vary=0.5, soft=0.5, col=C('#cdeefa'))
    tagcard(m, Hc + V((0.4, 0.05, 0.12)), 'earL', d=(0.1, -0.1, -1), side=(1, -0.3, 0), s=1.45, col=TAGC, ink=C('#fff0b0'), string=0.05)
    # ---- depth: ink in the armpits, the waist, between the legs, under the jaw at the sides
    deepen(m, [(r.sh[sx] + V((-sx * 0.02, 0.0, -0.13)), (0.09, 0.14, 0.1), 0.85) for sx in (1, -1)] + [(Q(0.12, 0.06, sx * 0.15), (0.09, 0.14, 0.09), 0.75) for sx in (1, -1)] + [(V((0, 0.06, 0.3)), (0.1, 0.2, 0.17), 0.85), (Q(1.0, 0.12), (0.16, 0.1, 0.09), 0.7)], bones={'chest', 'body', 'armL', 'armR', 'legL', 'legR', 'shinL', 'shinR'})
    facet(m)

    def glow(t):              # it hums, dips, catches again
        k = 1 + 0.10 * sn(t * 3) + 0.05 * sn(t * 7, 0.3) - 0.45 * bump(t, 0.43, 0.45, 0.47) - 0.35 * bump(t, 0.48, 0.5, 0.53)
        return {'core': P(s=k)}
    hang = lambda t, k=1.0: {'tail1': R(6 * sn(t, 0.2) * k, 0, 14 * sn(t, 0.1) * k), 'tail2': R(8 * sn(t, 0.35) * k, 0, 18 * sn(t, -0.05) * k)}
    def idle(t):              # shivers, sniffs, and every so often a whole-body rattle
        ra = bump(t, 0.62, 0.68, 0.8); q = sn(t * 16) * ra
        return legs(m, merge({'body': T(0.02 * sn(t), 0, -0.03 + 0.012 * sn(t * 2), -3, 2 * sn(t), 5 * q), 'chest': R(-4 + 3 * sn(t * 2, 0.1), 0, 4 * sn(t, 0.2) - 6 * q), 'head': R(-4 - 6 * bump(t, 0.2, 0.3, 0.45), 9 * sn(t, 0.3), 13 * sn(t, 0.1) + 8 * q), 'jaw': R(5 * sn(t * 2) + 9 * abs(sn(t * 8)) * ra, 0, 0),
            'hair': R(5 * q, 4 * sn(t * 2, 0.2), 0), 'earL': R(0, -9 * sn(t, 0.4) + 14 * bump(t, 0.32, 0.36, 0.44), 0), 'earR': R(0, 9 * sn(t, 0.3) - 14 * bump(t, 0.5, 0.54, 0.6), 0),
            'armL': R(5 * sn(t * 2, 0.2), 5 * sn(t), 0), 'armR': R(5 * sn(t * 2, 0.35), -5 * sn(t), 0), 'foreL': R(-8 + 8 * sn(t * 2, 0.4), 0, 0), 'foreR': R(-8 + 8 * sn(t * 2, 0.55), 0, 0)}, glow(t), hang(t)))
    m.clip('idle', 2.8, idle, True)
    # short quick steps its legs can really reach: the foot that stands goes straight back at one speed and at one height
    gait(m, dur=0.367, step=0.47, lift=0.13, stance=0.5, heel=0, toe=0, bob=0.03, crouch=0.1, sway=0.015, lean=12, roll=5, yaw=10, arm=34, fore=24, bend=22, head=1.1, extra=lambda t: merge(glow(t), hang(t, 1.3), {'jaw': R(10 + 6 * sn(t * 2), 0, 0), 'earL': R(0, 14 + 8 * sn(t * 2), 0), 'earR': R(0, -14 - 8 * sn(t * 2), 0), 'hair': R(-6 + 6 * sn(t * 2, 0.3), 0, 0)}))
    WIND = {'body': T(0, 0.1, -0.05, -14, 0, 14), 'chest': R(-20, 0, 16), 'head': R(12, 0, -20), 'jaw': R(24, 0, 0), 'armR': R(-150, 20, 0), 'foreR': R(-40, 0, 0), 'armL': R(-60, -10, 0), 'foreL': R(-30, 0, 0), 'core': P(s=1.4), 'earL': R(0, 22, 0), 'earR': R(0, -22, 0), 'hair': R(-10, 0, 0), '@L': T(0, 0, 0), '@R': T(0, 0.06, 0), 'tail1': R(-20, 0, 0)}
    # the slam comes out of the arms and the knees; the chest stays up, so that the lamp blazes over it
    HIT = {'body': T(0, -0.24, -0.13, 9, 0, -14), 'chest': R(-12, 0, -16), 'head': R(-14, 0, 18), 'jaw': R(13, 0, 0), 'armR': R(-26, -22, 0), 'foreR': R(14, 0, 0), 'armL': R(42, -24, 0), 'foreL': R(-20, 0, 0), 'core': P(s=1.6), 'earL': R(0, -18, 0), 'earR': R(0, 18, 0), 'hair': R(18, 0, 0), '@L': T(0, 0, 0), '@R': T(0, -0.3, 0), 'tail1': R(26, 0, 0), 'tail2': R(20, 0, 0)}
    m.clip('attack', 0.6, lambda t: legs(m, seq(t, [(0, {}), (0.3, WIND, 'o'), (0.44, HIT, 'I'), (0.58, {**HIT, 'core': P(s=0.8)}, 'o'), (1, {})])), False)
    m.clip('hit', 0.36, lambda t: legs(m, merge(seq(t, [(0, {}), (0.22, {'body': T(0, 0.13, -0.04, -16, 0, 14), 'chest': R(-14, 0, 12), 'head': R(-22, 14, 10), 'jaw': R(30, 0, 0), 'armL': R(-30, -34, 0), 'armR': R(-30, 34, 0), 'earL': R(0, 30, 0), 'earR': R(0, -30, 0), 'hair': R(14, 0, 0), 'tail1': R(24, 0, 0)}, 'o'), (1, {})]), {'core': P(s=1 + 0.6 * abs(sn(t * 3)) * (1 - t))})), False)
    # death: the bulb pops, and it all comes apart like an ice tray hit on a counter
    fall_apart(m, {'body': ((0, 0.05, 0.09), (14, 8, 30), 0.0), 'chest': ((0.08, 0.16, 0.16), (72, 12, 40), 0.03), 'core': ((0.06, -0.55, 0.07), (80, 0, 0), 0.02), 'head': ((-0.26, -0.36, 0.17), (22, -38, 24), 0.08), 'jaw': ((-0.02, -0.72, 0.05), (0, 0, 70), 0.1),
        'armL': ((0.6, -0.2, 0.08), (0, 40, 10), 0.06), 'foreL': ((0.72, -0.46, 0.08), (40, 0, 40), 0.1), 'armR': ((-0.62, 0.1, 0.08), (0, -40, 0), 0.05), 'foreR': ((-0.8, -0.3, 0.08), (40, 0, -40), 0.09), 'legL': ((0.25, 0.3, 0.07), (70, 0, 30), 0.03), 'legR': ((-0.3, 0.42, 0.07), (70, 0, -20), 0.05),
        'tail1': ((0.1, 0.7, 0.06), (-10, 0, 40), 0.06), 'tail2': ((0.34, 0.85, 0.06), (-40, 0, -30), 0.1)}, dur=1.15, wobble='chest', extra=lambda t: {'core': P(s=max(0.05, 1 + 1.6 * bump(t, 0, 0.06, 0.16) - 0.95 * seg(t, 0.4, 0.8)))})


# ------------------------------------------------------------------ mon_freezer_yeti
# He went in for a ham and never came out. Fur frozen into icicles, a face with freezer burn, and the ham, which is now a club.

@model('mon_freezer_yeti', tris=9000, size=2.5)
def mon_freezer_yeti(m):
    b(m)
    FUR = C('#dfe8ee'); FURD = C('#5f7a94'); FACE = C('#5c93c0'); FACED = C('#1c3b60'); BURN = C('#e4edf0'); TUSK = C('#f3e8c4'); NAIL = C('#2c3644'); NOSE = C('#24405e')
    HAM = C('#e0586a'); RIND = C('#d0604e'); FAT = C('#f6dcc6'); BN = C('#f4ead0'); FU = 'srfw_fur'; HI = 'srfw_hide'
    m.alias = {'srfw_bone': HI, 'srfw_paper': HI, 'srfw_wax': HI, IC: 'deep', 'srfw_skin': HI}; m.cavity = 0.4; m.floor_tol = 0.07; m.floor = {'move'}       # fur may brush the floor: lifting the shin for its sake made the planted foot float
    r = skeleton(m, H=2.45, hip=0.34, hunch=32, y0=0.24, sh_w=0.64, sh_drop=0.02, hip_w=0.3, stance=1.45, knee=0.17, neck=-0.26, head_r=0.3, head_fwd=0.32, ua=0.46, fa=0.46, hand=0.2,
                 armR=dict(spread=34, swing=24, elbow=66, twist=-8), armL=dict(spread=26, swing=14, elbow=36, twist=8), turn=16, ball=0.2, heel=0.1)
    Q, Hc, S, Pc = r.Q, r.Hc, r.S, r.Pc
    m.bone('jaw', Hc + V((0, -0.06, -0.1)), 'head'); m.bone('mane', Q(0.95, 0.1), 'chest'); m.bone('brow', Hc + V((0, -0.28, 0.14)), 'head')
    g = m.group('fur', voxel=0.03, tris=1230, smooth=3)
    m.ell(Q(0.78, 0.04), (0.56, 0.4, 0.42), FUR, 'chest', rot=(30, 0, 0), fuse=g, mat=FU); m.ell(Q(0.42, -0.02), (0.45, 0.41, 0.38), FUR, 'body', fuse=g, mat=FU); m.ell(Pc + V((0, -0.14, 0.13)), (0.39, 0.33, 0.25), FUR, 'body', fuse=g, mat=FU); m.ell(Pc + V((0, 0.06, 0.12)), (0.36, 0.28, 0.21), FUR, 'body', fuse=g, mat=FU)      # all shoulder: a barrel that runs down to narrow hips, and two legs one can count
    m.ell(Q(1.02, 0.14), (0.54, 0.34, 0.3), FUR, 'chest', fuse=g, mat=FU)
    m.ell(Hc + V((0, 0.05, 0.05)), (0.3, 0.27, 0.27), FUR, 'head', fuse=g, mat=FU); m.ell(Hc + V((0, -0.05, -0.15)), (0.29, 0.21, 0.18), FUR, 'jaw', fuse=g, mat=FU)
    for sx in (1, -1):
        nm = r.side(sx); sh, el, wr = r.sh[sx], r.el[sx], r.wr[sx]
        m.ell(sh + V((sx * 0.02, 0, 0.03)), (0.33, 0.31, 0.31), FUR, 'arm' + nm, fuse=g, mat=FU); m.tube([sh, sh.lerp(el, 0.5), el], [0.22, 0.2, 0.18], FUR, 'arm' + nm, fuse=g, mat=FU, n=10); m.tube([el, el.lerp(wr, 0.55), wr], [0.19, 0.245, 0.19], FUR, 'fore' + nm, fuse=g, mat=FU, n=10)
        hj, kn, an = r.hj[sx], r.kn[sx], r.an[sx]
        m.tube([hj + V((0, 0, 0.05)), hj.lerp(kn, 0.6), kn], [0.22, 0.215, 0.165], FUR, 'leg' + nm, fuse=g, mat=FU, n=10); m.tube([kn, kn.lerp(an, 0.45), an + V((0, 0.02, 0.24))], [0.16, 0.165, 0.13], FUR, 'shin' + nm, fuse=g, mat=FU, n=10)
        m.ell(an + V((0, 0.04, 0.15)), (0.15, 0.16, 0.12), FUR, 'foot' + nm, fuse=g, mat=FU)          # the cuff belongs to the foot: a shin that leans would push it into the floor
        m.ell(Hc + V((sx * 0.25, 0.02, -0.06)), (0.1, 0.15, 0.18), FUR, 'head', fuse=g, mat=FU)
    m.sculpt(g, s_bark(0.035, across=6, along=2.0, axis=(0, 0, 1), seed=5, plates=0.2)); m.sculpt(g, s_lumps(3, 0.025))
    # the coat is lit by where it grows: blue-violet dusk in the armpits, under the belly and between the legs, snow on the crown, the shoulders and the tops of the forearms
    DUSK, SHADE, SNOW = C('#2c2f6e'), C('#7f9cc4'), C('#f4fbff')
    LOW = [(r.sh[s_] + V((-s_ * 0.16, -0.06, -0.36)), (0.2, 0.3, 0.26), 1.0) for s_ in (1, -1)] + [(Pc + V((0, -0.25, -0.2)), (0.5, 0.45, 0.3), 0.95), (V((0, 0, 0.42)), (0.19, 0.6, 0.5), 1.3), (Hc + V((0, -0.16, -0.32)), (0.34, 0.25, 0.2), 0.9)] + [(r.el[s_].lerp(r.wr[s_], 0.6) + V((-s_ * 0.05, 0, -0.24)), (0.24, 0.24, 0.16), 0.85) for s_ in (1, -1)]
    TOP = [(r.sh[s_] + V((s_ * 0.05, 0, 0.26)), (0.36, 0.4, 0.3), 1.0) for s_ in (1, -1)] + [(Hc + V((0, 0.08, 0.32)), (0.34, 0.34, 0.24), 1.0), (Q(1.02, 0.38), (0.5, 0.36, 0.3), 0.8)] + [(r.el[s_].lerp(r.wr[s_], 0.4) + V((s_ * 0.05, 0, 0.22)), (0.26, 0.26, 0.17), 0.95) for s_ in (1, -1)] + [(r.kn[s_] + V((s_ * 0.05, -0.2, 0.08)), (0.16, 0.16, 0.2), 0.45) for s_ in (1, -1)]
    def coat(P_, C_):
        f = lambda L_: np.max([s_ * np.exp(-(((P_ - np.array(c)) / np.array(rr)) ** 2).sum(1)) for c, rr, s_ in L_], axis=0)
        k = np.clip((P_[:, 2] - 0.35) / 1.5, 0, 1)[:, None]; C_ = np.array(C('#5c78ac')) * (1 - k) + np.array(C('#c3d8ea')) * k; C_ = C_ * (1 + 0.12 * vnoise(P_, 6, 3))[:, None]
        lo = np.clip(f(LOW) * 1.25, 0, 0.95)[:, None]; hi = np.clip(f(TOP) * 1.2, 0, 1)[:, None]; C_ = C_ * (1 - lo) + np.array(DUSK) * lo; return C_ * (1 - hi) + np.array(SNOW) * hi
    m.pattern(g, coat)
    def flow(p, n):
        if p.z > Hc.z - 0.22 and (p - Hc).length < 0.46:
            return V((p.x * 1.8, 0.75, -0.45)) if p.y > Hc.y - 0.1 else V((p.x * 2.5, 0.1, -1))
        return V((p.x * 0.3, 0.12, -1))
    fr = lambda p, n: 0.0 if (n.y < -0.35 and (p - (Hc + V((0, -0.22, 0)))).length < 0.25) else 1.0
    shorn = lambda p, n: 0.0 if p.z < (0.44 if n.y < 0.2 else 0.3) or (p.z < Pc.z + 0.05 and ((n.x * p.x < -0.02 and abs(p.x) < 0.3) or abs(p.x) < 0.13)) else fr(p, n)          # off the front of the shins: he has feet; and off the insides of the thighs: there is dark between them
    m.scatter('fur', 235, 0.235, 0.066, flow, region=shorn, lift=0.28, bend=0.5, seed=8, spacing=0.118, tip=1.22, root=0.6, soft=0.5, mat=FU, vary=0.3)
    # and the long ones: off the shoulders, the forearms and the back, and across the belt line, so that nothing shows where one ball of him meets the next
    fore = lambda p: min((p - r.el[s_].lerp(r.wr[s_], u)).length for s_ in (1, -1) for u in (0.15, 0.5, 0.8)); shd = lambda p: min((p - r.sh[s_]).length for s_ in (1, -1))
    def long(p, n):
        if p.z < 1.12 or abs(n.z) > 0.45 or fr(p, n) == 0 or (p - Hc).length < 0.42 or min((p - r.wr[s_]).length for s_ in (1, -1)) < 0.26: return 0.0      # where down is straight out of the skin a lock knows no way to lie; and none over the hands
        return 0.9 if fore(p) < 0.31 else 0.9 if shd(p) < 0.36 else 0.9 if n.y > 0.35 else 0.75 if p.z < 1.55 else 0.15
    def frozen(name, n, L, rr, region, seed, spacing, every=1, lift=0.2):
        """Long locks whose ends have frozen: each runs out into a finger of clear ice."""
        m.scatter(name, n, L, rr, flow, region=region, lift=lift, bend=0.8, seed=seed, spacing=spacing, tip=1.3, root=0.5, soft=0.5, mat=FU, vary=0.32)
        def run(skins):
            src = m.late[-1]; bv, bf, W_, vc, vn = [], [], [], [], []
            for i in range(0, len(src['v']) // 7, every):
                q = [V(x) for x in src['v'][i * 7:i * 7 + 7]]; c = (q[3] + q[5]) / 2; e = q[6]; d = e - c
                if d.length < 1e-4: continue
                u = d.normalized(); s_ = (q[3] - q[5]).normalized(); t_ = u.cross(s_).normalized(); o = len(bv); a = c + d * 0.42; k = rr * 0.5
                ring = [a + s_ * k, a + t_ * k, a - s_ * k, a - t_ * k]; tip_ = e + u * L * 0.3; tip_.z = max(tip_.z, 0.02)
                bv.extend(ring + [a - u * k * 1.6, tip_]); vc.extend([ICE] * 4 + [MIDB, FROST]); vn.extend([s_, t_, -s_, -t_, -u, u]); W_.extend([src['w'][i * 7]] * 6)
                for j in range(4):
                    bf.append([o + j, o + (j + 1) % 4, o + 5])
            if bv: 
                for f_ in bf:
                    p0, p1, p2 = (bv[x] for x in f_)
                    if (p1 - p0).cross(p2 - p0).dot(vn[f_[0]] + vn[f_[1]]) < 0: f_.reverse()
                pc = dict(v=bv, f=bf, col=ICE, bone='root', mat='clear', fuse=None, thr=180, tint=m.tint, aok=0.3, w=W_, vc=vc, vn=vn); m.pieces.append(pc); m.late.append(pc)
        m.later(run)
    frozen('fur', 78, 0.5, 0.085, long, 21, 0.17, every=2)
    # ---- the fur's ends have frozen: icicles under the arms, the belly, the chin
    rnd = random.Random(12)
    def fringe(c, d, n, L, bone, spread, rr=0.032):
        for i in range(n):
            u = (i + 0.5) / n * 2 - 1; p = V(c) + V(d) * u; icicle(m, p + V((0, 0, 0.03)), L * rnd.uniform(0.6, 1.15) * (1 - 0.35 * u * u), rr * rnd.uniform(0.8, 1.2), bone, PALE if i % 3 else ICE, d=(u * spread, rnd.uniform(-0.1, 0.1), -1))
    for sx in (1, -1):
        nm = r.side(sx); el, wr = r.el[sx], r.wr[sx]; ax = (wr - el) * 0.42
        fringe(el.lerp(wr, 0.45) + V((sx * 0.03, 0.05, -0.18)), ax, 6, 0.34, 'fore' + nm, 0.15, 0.034)
        fringe(r.sh[sx].lerp(el, 0.6) + V((sx * 0.06, 0.02, -0.17)), (r.sh[sx] - el) * 0.25, 3, 0.24, 'arm' + nm, 0.1)
    fringe(Q(0.04, -0.37), (0.33, 0, 0), 6, 0.26, 'body', 0.12, 0.036)
    # a beard: frozen breath and frozen fur, so that the jaw grows out of the coat
    for i in range(17):
        u = (i + 0.5) / 17 * 2 - 1; k = i % 3; p = Hc + V((u * 0.33, -0.36 + 0.26 * abs(u) ** 1.7 + 0.045 * k, -0.225 + 0.17 * abs(u) ** 2 - 0.02 * k))
        shard(m, p, p + V((u * 0.10, -0.03 + 0.05 * k, -(0.38 - 0.16 * abs(u)) * rnd.uniform(0.75, 1.1))), 0.046, 'jaw', FURD if k else MIDB, PALE if k else ICE, FROST, n=5, mat=SN if k == 1 else 'deep', seed=i, w=0.2, back=0.2)
    # the mane: a collar of ice standing off the shoulders
    for i in range(11):
        a = rad(-38 + 256 * i / 10); bk = max(0.0, math.sin(a)); big = 1.3 if i in (4, 6) else 1.0; o = V((math.cos(a) * 0.56, 0.02 + math.sin(a) * 0.36, 0.0)); cd = (V((o.x / 0.56 * 0.78, o.y / 0.38 * (0.7 - 0.95 * bk), 0.72 + 0.36 * bk))).normalized()      # over the back they stand up, a fan from every side; the two on the shoulder blades are the longest
        p = Q(1.0, 0.12) + o * 0.72 + V((0, 0, 0.08 + 0.05 * math.sin(a)))
        L_ = (0.46 + 0.16 * ((i * 7) % 3) / 2) * (0.74 + 0.72 * bk) * big; crystal(m, p, p + cd * L_, 0.074 + 0.018 * (big - 1) / 0.3, PALE if i % 2 else ICE, 'mane', mat='clear', n=5, tw=i * 31)
        if i % 2 == 0:
            crystal(m, p, p + cd * L_ * 0.6, 0.032, MIDB, 'mane', mat=SN, n=4)
    # ---- face: a fifth bigger than life, planes instead of pillows, and a brow like a shelf
    FOOT = C('#27497a'); g = m.group('face', voxel=0.018, tris=2500, smooth=2); X = lambda x, y, z: Hc + V((x * 1.2, y * 1.12 - 0.01, z * 1.18))
    m.ell(X(0, -0.15, 0.03), (0.275, 0.17, 0.24), FACE, 'head', fuse=g, mat=HI)
    for sx in (1, -1):
        m.tube([X(sx * 0.005, -0.325, 0.12), X(sx * 0.1, -0.318, 0.175), X(sx * 0.205, -0.245, 0.21)], [0.06, 0.07, 0.05], FACE, 'brow', fuse=g, mat=HI, n=8)
        m.ell(X(sx * 0.145, -0.27, -0.035), (0.1, 0.075, 0.06), FACE, 'head', rot=(0, sx * 24, sx * 24), fuse=g, mat=HI)            # cheekbone
        m.cap(X(sx * 0.06, -0.33, -0.03), X(sx * 0.15, -0.3, -0.115), 0.05, 0.034, FACE, 'head', fuse=g, mat=HI)                  # the fold from the nose down
    m.ell(X(0, -0.17, 0.17), (0.26, 0.2, 0.13), FACE, 'head', fuse=g, mat=HI)
    m.cap(X(0, -0.31, 0.1), X(0, -0.385, 0.0), 0.045, 0.062, FACE, 'head', fuse=g, mat=HI); m.ell(X(0, -0.405, -0.005), (0.1, 0.055, 0.05), NOSE, 'head', fuse=g, mat=HI, sub=2)
    m.ell(X(0, -0.225, -0.19), (0.225, 0.155, 0.07), FACE, 'jaw', fuse=g, mat=HI)
    for sx in (1, -1):
        nm = r.side(sx); an = r.an[sx]; D = Matrix.Rotation(rad(sx * r.turn), 3, 'Z'); q = lambda x, y, z, An=an, D=D: V((An.x, An.y, 0)) + D @ V((x, y, z))
        m.ell(q(0, -0.08, 0.095), (0.175, 0.25, 0.10), FOOT, 'foot' + nm, rot=(0, 0, sx * r.turn), fuse=g, mat=HI); m.ell(q(0, 0.0, 0.17), (0.125, 0.14, 0.12), FOOT, 'foot' + nm, fuse=g, mat=HI)
        for i in range(3):
            x = -0.125 + 0.125 * i; y = -0.33 + 0.045 * abs(i - 1); m.ell(q(x, y, 0.075), (0.072, 0.115, 0.072), FOOT, 'foot' + nm, fuse=g, mat=HI, sub=2); m.cone(q(x * 1.04, y - 0.075, 0.09), q(x * 1.14, y - 0.225, 0.018), 0.043, 0.004, C('#8f9aa8'), 'foot' + nm, n=5, mat=HI)
    m.sculpt(g, s_planes(7.5, 0.011, seed=4)); m.sculpt(g, s_wrinkle(X(0, -0.32, 0.16), (0, 0.3, 1), 0.05, 0.010, 0.16)); m.sculpt(g, s_ridge(11, 0.007, seed=6))
    for sx in (1, -1):
        m.sculpt(g, s_groove([X(sx * 0.05, -0.32, 0.045), X(sx * 0.15, -0.29, 0.06)], 0.05, 0.035)); m.paint(X(sx * 0.1, -0.3, 0.05), (0.085, 0.09, 0.045), INKB, 0.9, group=g)      # the eyes sit in holes
    m.paint(X(0, -0.33, -0.115), (0.24, 0.13, 0.045), INKB, 1.0, hard=0.7, group=g); m.ell(X(0, -0.2, -0.115), (0.2, 0.14, 0.05), INKB, 'jaw', fuse=None, mat=HI, sub=2)            # the mouth
    def burn(P_, C_):                      # freezer burn: dry white maps on whatever sticks out, cracked like old paint
        q = P_ - np.array(Hc); f = sum(np.exp(-(((q - np.array(c)) / np.array(rr)) ** 2).sum(1) * 0.95) for c, rr in (((0.03, -0.45, 0.03), (0.1, 0.1, 0.06)), ((-0.15, -0.38, 0.19), (0.13, 0.12, 0.05)), ((0.2, -0.32, 0.2), (0.07, 0.12, 0.05)), ((0.2, -0.3, -0.05), (0.09, 0.12, 0.05)), ((-0.21, -0.28, -0.07), (0.06, 0.12, 0.06)), ((0.08, -0.38, -0.21), (0.15, 0.12, 0.035)), ((-0.14, -0.36, -0.22), (0.06, 0.12, 0.04))))
        F_ = (f + 0.34 * vnoise(P_, 24, 5) - 0.4) * 5; k = np.clip(F_ * 3, 0, 1); rim = np.exp(-((F_ + 0.05) / 0.42) ** 2); line = np.clip(1 - np.abs(vnoise(P_, 21, 9)) * 8, 0, 1) * k
        C_ = C_ + (np.array(BURN) - C_) * (0.95 * k)[:, None]; C_ = C_ + (np.array(C('#a03a5c')) - C_) * (0.95 * rim)[:, None]; return C_ + (np.array(C('#9a4a5e')) - C_) * (0.8 * line)[:, None]      # dry and pale, chapped red where it ends and where it cracked
    m.pattern(g, burn)
    # the coat grows over the edge of the face: brow, temples, cheeks, jaw
    def edge(p, n):
        q = p - Hc; x = abs(q.x)
        return 0.0 if n.y > 0.5 or p.z < 0.6 else 1.0 if q.z > 0.27 or (x > 0.25 and q.z > -0.05) or (x > 0.2 and q.z <= -0.05) else 0.0
    m.scatter('face', 46, 0.17, 0.05, lambda p, n: V(((p.x - Hc.x) * 3.2, -0.12, 0.35 if p.z > Hc.z + 0.2 else -0.9)), region=edge, lift=0.35, bend=0.5, seed=14, spacing=0.062, tip=1.2, root=0.7, soft=0.5, mat=FU, vary=0.3, col=mix(FUR, FURD, 0.25))
    for sx in (1, -1):
        ec = X(sx * 0.095, -0.292, 0.046); eyeball(m, ec, 0.062, (sx * 0.1, -1, 0.22), 'head', glow='#ffb42a', lid=FACED, lid_ang=sx * 30, lid_drop=0.34, lidmat=HI, bag=0.1); dn = V((sx * 0.1, -1, 0.22)).normalized(); uz = (V((0, 0, 1)) - dn * dn.z).normalized(); ux = uz.cross(dn)
        m.lathe([(0.0635, 0.008), (0.0585, 0.0265), (0.0495, 0.0425), (0.047, 0.040)], C('#7a2c06'), 'head', base=ec, axis=dn, n=14, mat=HI, thr=180)                       # the iris is dark at its rim
        m.lathe([(0.0, 0.0), (0.027, 0.0), (0.022, 0.007), (0, 0.009)], C('#05060a'), 'head', base=ec + dn * 0.0585 + uz * 0.002, axis=dn, n=12, mat=HI, thr=180); m.ball(ec + dn * 0.062 + uz * 0.011 + ux * 0.013, 0.0095, C('#ffffff'), 'head', mat=SN, sub=1)      # a round pupil, wet
        pts = (X(sx * 0.145, -0.33, -0.17), X(sx * 0.245, -0.375, -0.03)); m.cone(pts[0], pts[1], 0.05, 0.006, TUSK, 'jaw', n=7, mat=SN)
        for x, L_ in ((0.09, 0.062), (0.04, 0.052)):
            m.cone(X(sx * x, -0.345, -0.155), X(sx * x, -0.352, -0.155) + V((0, 0, L_)), 0.024, 0.004, TUSK, 'jaw', n=4, mat=SN)
            m.cone(X(sx * x * 0.9, -0.345, -0.065), X(sx * x * 0.9, -0.352, -0.07) - V((0, 0, L_ * 0.9)), 0.021, 0.004, TUSK, 'head', n=4, mat=SN)
        icicle(m, X(sx * 0.036, -0.42, -0.02), 0.09 if sx > 0 else 0.14, 0.022, 'head', C('#a8e4d0'))                  # nose: not talking about it
    m.tube([X(0, -0.12, -0.15), X(0.01, -0.27, -0.135), X(0.03, -0.35, -0.155)], [0.05, 0.075, 0.045], C('#b0506e'), 'jaw', fuse=None, mat=SN, n=6)          # a tongue: one sees it when he roars, and when he is done
    # ---- hands
    g = m.group('hands', voxel=0.02, tris=540, smooth=3)
    cL = r.wr[1] + r.d2[1] * 0.12; F = Fr(cL, frame_zy(r.d2[1], (0, -1, 0.3)).to_4x4()); m.ell(cL, (0.148, 0.112, 0.145), FACED, 'foreL', rot=F.R, fuse=g, mat=HI)
    for i, x in enumerate((-0.122, 0.0, 0.122)):
        m.tube([F.p(x * 0.8, 0.02, 0.06), F.p(x * 1.35, 0.06, 0.18), F.p(x * 1.3, 0.14, 0.24)], [0.062, 0.057, 0.042], FACED, 'foreL', fuse=g, mat=HI, n=7, sub=2); m.cone(F.p(x * 1.3, 0.14, 0.245), F.p(x * 1.2, 0.23, 0.28), 0.032, 0.004, NAIL, 'foreL', n=5, mat=HI)
    grip = V((-0.36, 0.12, 0.93)).normalized(); hc = r.wr[-1] + r.d2[-1] * 0.11
    fist(m, hc, grip, r.d2[-1], 0.163, FACED, 'foreR', group='hands', mat=HI, thumb=-1)
    # ---- the ham
    H_ = Fr(hc, frame_zy(grip, (0, -1, 0.2)).to_4x4())
    m.lathe([(0, -0.2), (0.05, -0.19), (0.062, -0.13), (0.04, -0.06), (0.036, 0.14), (0, 0.15)], BN, 'foreR', base=hc, axis=grip, n=8, mat=HI, thr=60)
    for s_ in (1, -1):
        m.ball(H_.p(s_ * 0.045, 0, -0.2), 0.056, BN, 'foreR', mat=HI, sub=1)
    # built ring by ring, so that every border on it is an edge: the shank in its rind, the step where the rind was cut back, then fat scored in
    # real diamonds (every other point of the net lies in the cut), and a sawn face: rind, fat, meat with its seams, the bone
    NH = 18; bm = bmesh.new(); cs, rings = [], []; rnd = random.Random(31)
    GLAZE, SEAR, MEAT, CUTC = C('#e9a878'), C('#8e2f2c'), C('#d8485e'), C('#7a2622')
    def put_(r_, z, col, wob=1.0):
        ring = []
        for i in range(NH):
            a = math.tau * i / NH; k, dz, c = col(i, a); rr = r_ * k * (1 + 0.05 * wob * math.sin(3 * a + 1) + 0.03 * wob * math.sin(2 * a + z * 9)); ring.append(bm.verts.new(H_.p(math.cos(a) * rr * 1.12, math.sin(a) * rr * 0.92, z + dz))); cs.append(c)
        rings.append(ring)
    flat_ = lambda c, j=0.0: (lambda i, a: (1 + rnd.uniform(-j, j), 0.0, c if not callable(c) else c(a)))
    for r_, z, c in ((0.074, 0.115, SEAR), (0.118, 0.25, C('#b9503f')), (0.168, 0.35, C('#c25c45')), (0.212, 0.425, C('#a03c33'))):
        put_(r_, z, flat_(c, 0.03))
    tooth_ = lambda i, a: (1.045, 0.022 * (i % 3 == 0) - 0.014 * (i % 4 == 1), C('#e8b48c')); put_(0.212, 0.43, tooth_); put_(0.206, 0.445, flat_(FAT))      # the rind ends in a ragged edge that stands off the fat
    ZR = [(0.222, 0.46), (0.25, 0.52), (0.274, 0.58), (0.291, 0.64), (0.297, 0.70), (0.294, 0.76), (0.28, 0.82), (0.262, 0.868)]; sc0 = len(rings)
    for j, (r_, z) in enumerate(ZR):
        def dia(i, a, j=j):
            hi = (i + j) % 2 == 0; fat = math.cos(a - 1.9) > -0.35; e_ = j in (0, len(ZR) - 1); n_ = 0.5 + 0.5 * math.sin(i * 2.1 + j * 3.7)
            if not hi and not e_: return 0.952, 0.0, CUTC if fat else C('#4e1a1c')
            return (1.028 if hi and not e_ else 1.0), 0.0, mix(FAT, GLAZE, 0.25 + 0.75 * n_) if fat else mix(C('#c8503f'), SEAR, 0.7 * n_)
        put_(r_, z, dia)
    seam_ = lambda a: mix(MEAT, C('#a02a40'), 0.9 if abs(math.sin(a * 1.5 + 0.6)) < 0.35 else 0.0)
    for r_, z, c in ((0.258, 0.892, C('#c25c45')), (0.247, 0.898, C('#c25c45')), (0.2465, 0.8985, FAT), (0.205, 0.905, C('#fbe8d6')), (0.2045, 0.9055, C('#b8324a')), (0.105, 0.914, lambda a: light(seam_(a), 0.18)), (0.075, 0.905, C('#8e2338')), (0.0745, 0.9055, BN), (0.066, 0.935, C('#fffaf0')), (0.04, 0.935, BN), (0.0395, 0.934, C('#7a2030')), (0.012, 0.918, C('#a83848'))):
        put_(r_, z, flat_(c), 0.9 if r_ > 0.15 else 0.4)
    for j, (A_, B_) in enumerate(zip(rings, rings[1:])):
        for i in range(NH):
            i2 = (i + 1) % NH; q = (A_[i], A_[i2], B_[i2], B_[i])
            if sc0 <= j < sc0 + len(ZR) - 1:                                     # split along the cut, never across it
                for t_ in (((0, 1, 3), (1, 2, 3)) if (i + j - sc0) % 2 == 0 else ((0, 1, 2), (0, 2, 3))): bm.faces.new([q[x] for x in t_])
            else: bm.faces.new(q)
    bm.faces.new(rings[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); hm = m._add(bm, FAT, 'foreR', HI, None, 24); hm['vc'] = cs
    ho = lambda a, z, h=0.012: (lambda r_: H_.p(math.cos(a) * r_ * 1.12, math.sin(a) * r_ * 0.92, z))((np.interp(z, [x[1] for x in ZR], [x[0] for x in ZR]) * 1.028 + h) * (1 + 0.05 * math.sin(3 * a + 1) + 0.03 * math.sin(2 * a + z * 9)))
    for z0 in (0.53, 0.77):                                                     # butcher's string, twice round and knotted
        m.tube([ho(math.tau * i / 14, z0 + 0.012 * math.sin(i * 1.7)) for i in range(15)], [0.0115] * 15, C('#f2e6c8'), 'foreR', fuse=None, mat=SN, n=3, sub=1)
    for a in (0.7, 3.8):
        m.tube([ho(a, z) for z in (0.47, 0.56, 0.67, 0.78, 0.862)], [0.0115] * 5, C('#f2e6c8'), 'foreR', fuse=None, mat=SN, n=3, sub=1)
    m.ball(ho(0.7, 0.53, 0.018), 0.026, C('#f2e6c8'), 'foreR', mat=SN, sub=1)
    g3 = m.group('rime', voxel=0.022, tris=330, smooth=4)
    m.ell(H_.p(0.03, 0.17, 0.72), (0.16, 0.08, 0.2), FROST, 'foreR', rot=H_.R, fuse=g3, mat=SN); m.ell(H_.p(-0.2, 0.0, 0.6), (0.08, 0.13, 0.15), FROST, 'foreR', rot=H_.R, fuse=g3, mat=SN); m.sculpt(g3, s_lumps(9, 0.03))
    for x, y, z, L_ in ((-0.3, 0.02, 0.62, 0.2), (-0.29, -0.08, 0.72, 0.26), (0.3, 0.04, 0.66, 0.18), (0.29, -0.06, 0.55, 0.24), (0.05, -0.27, 0.6, 0.2), (-0.12, -0.25, 0.72, 0.24)):
        k = L_ * 5; shard(m, H_.p(x * 0.92, y, z), H_.p(x * 0.92, y, z) + V((0, 0, -L_ * 1.7)), 0.05, 'foreR', PALE, ICE if k > 1.1 else PALE, FROST, n=5, mat='deep' if k > 1.1 else 'clear', seed=int(k * 50), w=0.15, back=0.12)
    tagcard(m, H_.p(0.06, 0.05, 0.17), 'foreR', d=(0.1, -0.35, -1), side=(1, 0, 0), s=1.7, string=0.05, mat=HI)

    facet(m)
    br = lambda t: {'mane': R(2.5 * sn(t * 2, 0.15), 0, 0)}
    m.clip('idle', 2.8, lambda t: legs(m, merge({'body': T(0.03 * sn(t), 0, -0.02 + 0.018 * sn(t * 2), 0, 1.8 * sn(t), 0), 'chest': R(3.5 * sn(t * 2, 0.08), 0, 3 * sn(t, 0.2)), 'head': R(-15 - 3 * sn(t * 2, 0.1) + 6 * bump(t, 0.5, 0.58, 0.72), 5 * sn(t, 0.2), 7 * sn(t, 0.1) - 9 * bump(t, 0.5, 0.58, 0.74)), 'jaw': R(5 + 5 * sn(t * 2, 0.15) + 14 * bump(t, 0.55, 0.62, 0.7), 0, 0), 'brow': T(0, 0, 0.012 * bump(t, 0.5, 0.56, 0.74)),
        'armL': R(4 * sn(t * 2, 0.25), 0, 4 * sn(t)), 'armR': R(3 * sn(t * 2, 0.3), 3 * sn(t), 0), 'foreR': R(-3 * sn(t * 2, 0.4), 0, 0)}, br(t))), True)
    gait(m, dur=0.633, step=1.36, lift=0.19, stance=0.5, bob=0.075, crouch=0.09, sway=0.11, lean=7, roll=8, yaw=11, arm=30, fore=14, bend=8, armk=(1, 0.35), head=0.9, heel=0, toe=0, extra=lambda t: merge(br(t), {
        # every step lands: the hips drop into it, the belly and the mane after. The foot only turns while it is in the air
        'body': T(0, 0, -0.055 * (bump(t % 0.5, 0.0, 0.06, 0.2))), 'chest': R(4 * bump(t % 0.5, 0.02, 0.1, 0.28), 0, 0), '@L': R(24 * bump(t % 1, 0.52, 0.66, 0.84) - 7 * bump(t % 1, 0.7, 0.82, 0.94), 0, 0), '@R': R(24 * bump((t + 0.5) % 1, 0.52, 0.66, 0.84) - 7 * bump((t + 0.5) % 1, 0.7, 0.82, 0.94), 0, 0),'jaw': R(8 + 5 * sn(t * 2, 0.3), 0, 0), 'head': R(4 * sn(t * 2, 0.4), 0, 0)}))
    WIND = {'body': T(0, 0.14, 0.02, -20, 0, 12), 'chest': R(-22, 0, 18), 'head': R(8, 0, -22), 'jaw': R(28, 0, 0), 'armR': R(-128, 14, 0), 'foreR': R(-14, 0, 0), 'armL': R(-50, -26, 0), 'foreL': R(-24, 0, 0), '@L': T(0, 0, 0), '@R': T(0, 0.1, 0)}
    HIT = {'body': T(0, -0.24, -0.2, 26, 0, -12), 'chest': R(24, 0, -14), 'head': R(-38, 0, 16), 'jaw': R(22, 0, 0), 'armR': R(-6, -8, 0), 'foreR': R(58, 0, 0), 'armL': R(30, -24, 0), 'foreL': R(-12, 0, 0), '@L': T(0.03, 0, 0), '@R': T(-0.03, -0.3, 0), 'mane': R(8, 0, 0)}
    m.clip('attack', 0.66, lambda t: legs(m, seq(t, [(0, {}), (0.32, WIND, 'o'), (0.46, HIT, 'I'), (0.52, {**HIT, 'body': T(0, -0.24, -0.15, 22, 0, -12)}, 'o'), (0.62, HIT, 's'), (1, {})])), False)
    m.clip('hit', 0.36, lambda t: legs(m, seq(t, [(0, {}), (0.25, {'body': T(0, 0.12, -0.03, -10, -4, 12), 'chest': R(-10, 0, 10), 'head': R(-14, 12, 14), 'jaw': R(26, 0, 0), 'armL': R(-18, -16, 0), 'armR': R(-14, 12, 0), 'mane': R(-10, 0, 0)}, 'o'), (1, {})])), False)
    z = Pc.z; SIT = {'body': T(0, 0.12, -(z - 0.33), -10, 0, 0), 'chest': R(-4, 0, 0), 'head': R(6, 0, 0), 'legL': R(-74, -20, 0), 'shinL': R(12, 0, 0), 'legR': R(-74, 20, 0), 'shinR': R(12, 0, 0), 'armL': R(-6, -10, 0), 'armR': R(20, 10, 0), 'foreR': R(20, 0, 0), 'jaw': R(4, 0, 0)}
    END = {**SIT, 'body': T(0.3, 0.16, -(z - 0.42), -8, 82, 0), 'chest': R(6, 8, 0), 'head': R(-12, 6, -16), 'jaw': R(34, 0, 0), 'armL': R(-95, 10, 0), 'armR': R(-26, 0, 74), 'foreR': R(100, 0, 0), 'legL': R(-50, -8, 0), 'legR': R(-60, -10, 0), 'shinR': R(40, 0, 0), 'shinL': R(20, 0, 0)}
    # death: sits down, looks at the ham, and goes over
    m.clip('death', 1.4, lambda t: seq(t, [(0, {}), (0.1, {'body': T(0, -0.02, 0.03, -10, 0, 0), 'armL': R(-60, -40, 0), 'jaw': R(30, 0, 0), 'head': R(-16, 0, 0)}, 'o'), (0.34, SIT, 'I'), (0.4, {**SIT, 'body': T(0, 0.12, -(z - 0.39), -12, 0, 0), 'head': R(-8, 0, 0)}, 'o'), (0.46, SIT, 'I'), (0.62, {**SIT, 'body': T(-0.02, 0.12, -(z - 0.33), -10, -6, 0), 'head': R(4, 0, -34), 'brow': T(0, 0, 0.02)}), (0.86, END, 'I'), (0.91, {**END, 'body': T(0.3, 0.16, -(z - 0.45), -8, 76, 0)}, 'o'), (1, END, 'I')]), False)


# ------------------------------------------------------------------ mon_icebound_cultist
# "Held for later." A shopper in the Cold Chain's robe, dug out of a chest freezer with the ice still on: one lump from over the head
# down to the left hip, the shoulder and the arm in it, that palm flat on the inside. The face is in there, awake. The free hand swings
# the shopping for a censer, the left slipper is frozen in, and the receipt has been printing all the while.

def slab(m, c, size, cuts, bone, paint, seed=1, mat='clear', chip=(0.008, 0.05), step=0.15, twice=2, front=None):
    """A lump of ice hacked out of a bigger one: a box cut by planes (point, normal; from c), every edge of it then knocked off
    two or three times at different depths and angles, so no edge is a strip. Fine enough to be painted: paint(p, n, edge) -> colour."""
    rnd = random.Random(seed); bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0); bmesh.ops.scale(bm, vec=V(size), verts=bm.verts)

    def cut(p, d):
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=p, plane_no=d, clear_outer=True)
        pts = [v.co.copy() for v in bm.verts]; bm.clear()
        for q in pts:
            bm.verts.new(q)
        res = bmesh.ops.convex_hull(bm, input=bm.verts[:]); junk = [g for g in set(res['geom_interior']) | set(res['geom_unused']) if isinstance(g, bmesh.types.BMVert) and g.is_valid]
        if junk:
            bmesh.ops.delete(bm, geom=junk, context='VERTS')
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=0.004); bmesh.ops.dissolve_limit(bm, angle_limit=0.03, verts=bm.verts[:], edges=bm.edges[:])
    for p, d in cuts:
        cut(V(p), V(d).normalized())
    bm.normal_update(); todo = []
    for e in bm.edges:
        if len(e.link_faces) == 2 and e.calc_face_angle(0) > 0.35:
            a, b2 = e.verts[0].co.copy(), e.verts[1].co.copy(); L = (b2 - a).length; n = (e.link_faces[0].normal + e.link_faces[1].normal).normalized()
            for k in range(twice if L > 0.25 else 1):
                f = rnd.uniform(0.15, 0.85); u = (b2 - a) / max(L, 1e-6); d = rnd.uniform(*chip) * (1.0 if k == 0 else 0.6)
                todo.append((a.lerp(b2, f) - n * d, (n + u * rnd.uniform(-0.09, 0.09) / max(0.12, L * 0.5) + (e.link_faces[0].normal - e.link_faces[1].normal) * rnd.uniform(-0.28, 0.28)).normalized()))
    for p, d in todo:
        cut(p, d)
    for ax in range(3):                                                      # a net over the big faces, for the paint
        k = int(size[ax] / step); d = Vector((0, 0, 0)); d[ax] = 1
        for i in range(1, k + 1):
            q = Vector((0, 0, 0)); q[ax] = -size[ax] / 2 + size[ax] * i / (k + 1); bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=q, plane_no=d)
    if front:                                                                # and a finer one where the paint has more to say
        bm.normal_update()
        for ax in (0, 2):
            k = int(size[ax] / front); d = Vector((0, 0, 0)); d[ax] = 1
            for i in range(1, k + 1):
                fs = [f_ for f_ in bm.faces if f_.normal.y < -0.4 or (f_.normal.z > 0.5 and ax == 0 and f_.calc_center_median().y < 0)]
                q = Vector((0, 0, 0)); q[ax] = -size[ax] / 2 + size[ax] * i / (k + 1); bmesh.ops.bisect_plane(bm, geom=list({v for f_ in fs for v in f_.verts}) + list({e for f_ in fs for e in f_.edges}) + fs, plane_co=q, plane_no=d)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=0.02); bmesh.ops.dissolve_degenerate(bm, dist=0.002, edges=bm.edges[:]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bm.normal_update()
    vn = [v.normal.copy() for v in bm.verts]; ed = [max([e.calc_face_angle(0) for e in v.link_edges if len(e.link_faces) == 2] or [0]) for v in bm.verts]
    pc = m._add(bm, ICE, bone, mat, None, 180, m._M(V(c), None)); pc['vn'] = vn; pc['vc'] = [paint(p, n, e) for p, n, e in zip(pc['v'], vn, ed)]
    return pc


@model('mon_icebound_cultist', tris=9000, size=1.95)
def mon_icebound_cultist(m):
    b(m)
    ROBE = C('#a8325f'); ROBED = C('#3d1232'); TRIM = C('#e8b84a'); SKINC = C('#f6cdb2'); HANDC = C('#d99a80'); LIP = C('#6470b4'); HAIR = C('#5a3a26'); BASK = C('#d8301f'); SLIP = C('#f08ab0'); PAPERC = C('#f6efdc'); PEAC = C('#4fb83c'); BOXC = C('#f08a1c'); INK = C('#5a5a68')
    CL = 'srfw_cloth'; SK = 'lit'; RM = 'rime'; m.alias = {'srfw_paper': SK, 'srfw_iron': SK, IC: 'deep', 'srfw_crystal': 'deep', 'srfw_wax': SK, 'gloss': SK, 'srfw_skin': SK, 'srfw_canvas': CL, 'srfw_fur': RM, SN: RM}
    r = skeleton(m, H=1.86, hip=0.44, hunch=9, y0=0.03, sh_w=0.2, sh_drop=0.03, hip_w=0.11, stance=1.3, knee=0.06, neck=0.06, head_r=0.2, head_fwd=0.05, ua=0.29, fa=0.27, hand=0.1,
                 armR=dict(spread=34, swing=30, elbow=58, twist=6), armL=dict(spread=24, swing=28, elbow=108, twist=18), turn=10)
    Q, S, Pc = r.Q, r.S, r.Pc; K = 1.16; Hc = r.Hc + V((0, 0.0, 0.035)); h_ = lambda x, y, z: Hc + V((x, y, z)) * K; k_ = lambda *a: tuple(x * K for x in a)
    m.bone('block', Q(0.8), 'chest'); m.bone('eyes', h_(0, -0.17, 0.03), 'head'); m.bone('rec', (0.1, 0.62, 0.02))
    # ---- robe: a body under heavy cloth, and cloth that hangs in folds one can put a hand in
    g = m.group('robe', voxel=0.02, tris=880, smooth=3)
    m.ell(Q(0.8), (0.215, 0.155, 0.2), ROBE, 'chest', fuse=g, mat=CL); m.ell(Q(0.42), (0.18, 0.145, 0.2), ROBE, 'body', fuse=g, mat=CL); m.ell(Pc, (0.19, 0.16, 0.14), ROBE, 'body', fuse=g, mat=CL)
    for sx in (1, -1):
        sleeve(m, g, r, sx, ROBE, rr=(0.1, 0.092, 0.078), fore=0.75 if sx > 0 else 0.7, mat=CL, wr=0.02)
    m.sculpt(g, s_folds(Pc, 9, 0.016, 1.35, 0.7, seed=4))
    HEM = 0.82; vs = (0.0, 0.16, 0.36, 0.56, 0.74, 0.87, 0.9, 1.0); rnd = random.Random(9); NF = 7; ragged = [rnd.uniform(0, 1) for _ in range(NF * 2)]
    fphase = lambda u: 0.55 * math.sin(math.tau * u * 2 + 1.0) + 0.35 * math.sin(math.tau * u * 3 + 0.4)
    def fold(u):                              # broad round ridges with narrow hollows between them
        s = math.sin(math.tau * u * NF + fphase(u)); return 1.0 - 1.9 * (1 - (0.5 + 0.5 * s)) ** 2.2
    def robe(u, v):
        v = vs[int(round(v * (len(vs) - 1)))]; a = math.tau * u; f = fold(u); e = v ** 0.85; q = 0.075 * min(1, v * 1.25) * f; i = u * NF * 2; r1 = ragged[int(i) % len(ragged)]; r2 = ragged[(int(i) + 1) % len(ragged)]; rg = r1 + (r2 - r1) * (i % 1)
        x, y = (0.185 + 0.13 * e + q) * math.cos(a), (0.16 + 0.15 * e + q) * math.sin(a); tw = 0.10 * v * v; x, y = x - tw * y, y + tw * x
        return Pc + V((x, y + 0.05 * v * v, 0.1 - HEM * v * (1 - (0.02 + 0.2 * rg) * v ** 3)))
    def robec(u, v):
        v = vs[int(round(v * (len(vs) - 1)))]; f = 0.5 + 0.5 * fold(u); c = mix(ROBED, light(ROBE, 0.1), min(1, 0.06 + 0.94 * f * (1 - 0.35 * v)))
        fr = max(0.0, min(1.0, (v - 0.62) * 2.6)) * max(0.0, math.cos(math.tau * u - 0.35)) ** 1.5
        return mix(mix(TRIM, dark(TRIM, 0.35), 1 - f) if v > 0.88 else c, C('#bfe6f6'), min(1, fr * 1.2))        # the frozen side is white with it
    def robew(u, v):
        v = vs[int(round(v * (len(vs) - 1)))]; c = 0.5 + 0.5 * math.cos(math.tau * u); return {k: x for k, x in (('body', 1 - 0.74 * v), ('legL', 0.74 * v * c), ('legR', 0.74 * v * (1 - c))) if x > 0.01}
    m.sheet(robe, 28, len(vs) - 1, lambda u, v: 0.012 + 0.03 * v ** 5, ROBE, 'body', mat=CL, closed=True, flip=True, back=0.25, thr=100, vc=robec, wfn=robew)
    m.belt('robe', Q(0.05, 0, 0, 0.09), (0, 0, 1), 0.05, TRIM, mat=CL, th=0.022, wob=0.01)
    for x, L_ in ((-0.09, 0.36), (-0.04, 0.27)):                               # the cord's ends
        m.tube([Pc + V((x, -0.17, 0.09)), Pc + V((x - 0.02, -0.235, -0.04)), Pc + V((x - 0.03, -0.27, 0.09 - L_))], [0.013, 0.013, 0.02], TRIM, 'body', fuse=None, mat=CL, n=5, sub=1)
    # ---- slippers, and the one that is frozen in
    g = m.group('slip', voxel=0.016, tris=320, smooth=4)
    for sx in (1, -1):
        nm = r.side(sx); an = r.an[sx]; D = Matrix.Rotation(rad(sx * r.turn), 3, 'Z'); q = lambda x, y, z, An=an, D=D: V((An.x, An.y, 0)) + D @ V((x, y, z))
        m.ell(q(0, -0.17, 0.068), (0.09, 0.19, 0.068), SLIP, 'foot' + nm, rot=(0, 0, sx * r.turn), fuse=g, mat=RM); m.cap(an, an + V((0, 0, 0.16)), 0.05, 0.053, SKINC, 'shin' + nm, fuse=g, mat=RM)
        for x in (-0.04, 0.04):
            m.tube([q(x, -0.27, 0.1), q(x * 1.3, -0.25, 0.18), q(x * 2.0, -0.2, 0.23 if x * sx > 0 else 0.17)], [0.024, 0.029, 0.013], SLIP, 'foot' + nm, fuse=g, mat=RM, n=6)
            m.ball(q(x * 0.9, -0.34, 0.095), 0.014, BLACK, 'foot' + nm, mat=SK, sub=1)
    an = r.an[1]; F0 = V((an.x + 0.035, an.y - 0.14, 0.125))
    slab(m, F0, (0.34, 0.56, 0.25), [((0, -0.1, 0.1), (0, -0.6, 0.8)), ((0.1, 0, 0.08), (0.7, 0, 0.7)), ((-0.12, 0, 0.09), (-0.6, 0.1, 0.8))], 'footL', lambda p, n, e: mix(PALE, MIDB, max(0, min(1, 1.1 - p.z / 0.2))) if e < 0.4 else mix(ICE, FROST, 0.6), seed=5, chip=(0.006, 0.03), step=0.14, twice=1)
    for i, (a, L_, rr, k) in enumerate(((-52, 0.24, 0.05, 0), (-28, 0.40, 0.066, 1), (-6, 0.30, 0.058, 0), (14, 0.5, 0.074, 1), (36, 0.34, 0.06, 0), (58, 0.24, 0.05, 1))):      # it has climbed the hem
        c, s = math.cos(rad(a)), math.sin(rad(a)); p = V((c * 0.39 + 0.02, s * 0.37 + 0.06, 0.02)); pc = shard(m, p, V((c * 0.31, s * 0.29 + 0.05, L_)), rr, 'legL', MIDB, ICE, FROST, n=5, seed=30 + i, w=0.25, back=0.03); pc['w'] = [{'legL': 0.7 * c, 'body': 1 - 0.7 * c} for _ in pc['v']]
    # ---- the head, in there: a sixth bigger than life, tipped up to look at you, warm against all that blue
    f = m.group('face', voxel=0.0125, tris=1450, smooth=2); m.aok = 0.3           # no shade from the ice that is all round it
    m.ell(h_(0, 0.0, 0.03), k_(0.155, 0.165, 0.195), SKINC, 'head', fuse=f, mat=SK); m.ell(h_(0, -0.055, -0.115), k_(0.115, 0.115, 0.095), SKINC, 'head', fuse=f, mat=SK); m.cap(S, Hc, 0.075, 0.08, SKINC, 'head', fuse=f, mat=SK)
    m.cap(h_(0, -0.158, 0.06), h_(0, -0.2, -0.02), 0.026, 0.036, SKINC, 'head', fuse=f, mat=SK); m.ell(h_(0, -0.212, -0.032), k_(0.036, 0.034, 0.029), SKINC, 'head', fuse=f, mat=SK)      # a nose with a bridge, a tip and wings
    m.ell(h_(0, -0.125, -0.187), k_(0.05, 0.038, 0.034), SKINC, 'head', fuse=f, mat=SK)                                   # chin
    NIGHT = C('#a87a80'); BLUSH = C('#e86a58')
    for sx in (1, -1):
        m.ell(h_(sx * 0.16, 0.01, 0.0), k_(0.022, 0.04, 0.055), SKINC, 'head', fuse=f, mat=SK); m.sculpt(f, s_groove([h_(sx * 0.065, -0.17, 0.04)], 0.055, 0.032))
        m.ell(h_(sx * 0.034, -0.186, -0.034), k_(0.018, 0.024, 0.018), SKINC, 'head', fuse=f, mat=SK)                       # the wing of the nose, and the hole in it
        m.ell(h_(sx * 0.094, -0.128, -0.048), k_(0.05, 0.045, 0.036), SKINC, 'head', rot=(0, sx * 18, sx * 22), fuse=f, mat=SK)      # cheekbone
        m.cap(h_(sx * 0.02, -0.166, 0.118), h_(sx * 0.115, -0.128, 0.118), 0.024, 0.02, SKINC, 'head', fuse=f, mat=SK)          # the brow, hauled up as far as it goes
        m.cap(h_(sx * 0.07, -0.12, -0.10), h_(sx * 0.055, -0.115, -0.165), 0.03, 0.026, SKINC, 'head', fuse=f, mat=SK)            # and the cheek that hangs from it
        m.sculpt(f, s_groove([h_(sx * 0.047, -0.178, -0.052), h_(sx * 0.078, -0.155, -0.1), h_(sx * 0.074, -0.14, -0.14)], 0.013, 0.010)); m.sculpt(f, s_groove([h_(sx * 0.03, -0.168, -0.004), h_(sx * 0.066, -0.17, -0.022), h_(sx * 0.115, -0.14, 0.0)], 0.012, 0.007))
        ec = h_(sx * 0.066, -0.142, 0.045); er = 0.06; ed = V((sx * 0.05, -1, 0.05)).normalized()
        pc = m.lathe([(er * math.sin(rad(a)), er * math.cos(rad(a))) for a in (112, 80, 45, 0)], C('#fbf6ea'), 'head', base=ec, axis=ed, n=11, mat=SK, thr=180)
        pc['vc'] = [mix(C('#fffaf0'), C('#8f86a8'), max(0.0, min(0.75, ((v - ec).z / er - 0.25) * 1.3)) + 0.5 * max(0.0, min(1, (math.degrees((v - ec).angle(ed)) - 55) / 40)) ** 2) for v in pc['v']]      # in the shade of its lid, bloodshot blue where it goes into the head
        m.lathe([(0, 0.0), (0.029, 0.0), (0.026, 0.005), (0, 0.009)], C('#6fae8a'), 'eyes', base=h_(sx * 0.062, -0.1845, 0.046), axis=ed, n=12, mat=SK, thr=60)
        m.lathe([(0, 0.0), (0.017, 0.0), (0.013, 0.006), (0, 0.009)], C('#0a0a12'), 'eyes', base=h_(sx * 0.062, -0.191, 0.046), axis=ed, n=9, mat=SK, thr=60); m.ball(h_(sx * 0.062 + 0.011, -0.199, 0.058), 0.0062, (1, 1, 1), 'eyes', mat=SK, sub=1)
        for z0_, tl, rr, col in ((1, 24, 0.0145, C('#e2a68e')), (-1, -20, 0.0125, C('#dba48c'))):                            # two lids with an edge one can see: a rim round the ball, and the skin over it
            pts = [ec + Matrix.Rotation(rad(a), 3, ed) @ (V((1, 0, 0)) * er * 1.02) + ed * er * (0.12 + 0.36 * abs(math.sin(rad(a)))) for a in ((8, 45, 90, 135, 172) if z0_ > 0 else (-172, -135, -90, -45, -8))]; m.tube(pts, [0.008, rr, rr * 1.15, rr, 0.008], col, 'head', fuse=None, mat=SK, n=4, sub=1)
        for i, a in enumerate((58, 90, 122)):                                                                   # lashes, each with its own icicle
            o = Matrix.Rotation(rad(-a), 3, ed) @ V((1, 0, 0)); o = V((o.x, o.y, abs(o.z))); p = ec + o * er * 1.1 + ed * er * 0.5; m.cone(p, p + (o + ed * 0.7).normalized() * (0.03 + 0.008 * (i % 2)), 0.006, 0.0, FROST, 'head', n=4, mat=RM)
        m.tube([h_(sx * 0.022, -0.178, 0.158), h_(sx * 0.066, -0.176, 0.165), h_(sx * 0.122, -0.138, 0.128)], [0.012, 0.021, 0.009], HAIR, 'head', fuse=None, mat=SK, n=5)
        for i in range(4):                                                                                          # frost on the brows
            p = h_(sx * (0.03 + 0.022 * i), -0.182 + 0.0022 * i * i, 0.166 + 0.004 * (i % 2) - 0.0022 * i * i); m.cone(p, p + V((sx * 0.012, -0.012, 0.03)), 0.013, 0.0, FROST, 'head', n=4, mat=RM)
        m.paint(h_(sx * 0.075, -0.17, -0.012), k_(0.045, 0.05, 0.016), NIGHT, 0.6, group=f); m.paint(h_(sx * 0.095, -0.165, -0.062), k_(0.045, 0.05, 0.034), BLUSH, 0.65, group=f); m.paint(h_(sx * 0.16, 0.0, -0.01), k_(0.03, 0.05, 0.055), C('#5a86cc'), 0.9, group=f)      # tired, chapped, and the ears gone blue
        m.paint(h_(sx * 0.015, -0.235, -0.052), k_(0.011, 0.018, 0.011), C('#5a2030'), 0.95, group=f)
    m.paint(h_(0, -0.225, -0.028), k_(0.04, 0.045, 0.036), C('#e2483f'), 0.8, group=f); m.paint(h_(0, -0.25, -0.036), k_(0.018, 0.022, 0.018), C('#8fa8e0'), 0.8, group=f)      # bitten at the tip
    def chill(P_, C_):                      # warm in the middle, blue where the cold gets at it: the ears, the jaw, the temples
        q = (P_ - np.array(h_(0, -0.17, -0.015))) / np.array(k_(0.15, 0.16, 0.2)); d = np.sqrt((q ** 2).sum(1)); k = np.clip((d - 0.86) / 0.5 + 0.12 * vnoise(P_, 26, 4), 0, 0.8); s = C_.max(1) > 0.16      # not the hair, not the mouth
        blot = np.clip(vnoise(P_, 34, 9) * 1.6 - 0.35, 0, 1) * 0.35; C_ = C_ + (np.array(C('#ffb48e')) - C_) * (0.45 * np.clip(1 - d * 1.5, 0, 1) * s)[:, None]
        C_ = C_ + (np.array(C('#d8685c')) - C_) * (blot * (1 - k) * s)[:, None]; return C_ + (np.array(C('#5f8fd0')) - C_) * (k * 0.85 * s)[:, None]
    m.pattern(f, chill)
    m.sculpt(f, s_groove([h_(0, -0.175, -0.115)], 0.05, 0.06)); m.paint(h_(0, -0.16, -0.115), k_(0.055, 0.07, 0.058), C('#12060e'), 1.0, hard=0.8, group=f)
    # a mouth with lips: the upper one bowed, the lower one fuller, thin in the corners; teeth, a tongue
    lipc = lambda pcs, z_: [q.__setitem__('vc', [mix(LIP, C('#a88cc4'), max(0, min(1, 0.5 - ((v - h_(0, 0, z_)).z) * s_ / 0.02))) for v in q['v']]) for q in (pcs if isinstance(pcs, list) else [pcs])]
    s_ = 1; lipc(m.tube([h_(x, y, z) for x, y, z in ((-0.05, -0.142, -0.118), (-0.035, -0.165, -0.078), (-0.012, -0.176, -0.066), (0.0, -0.176, -0.071), (0.012, -0.176, -0.066), (0.035, -0.165, -0.078), (0.05, -0.142, -0.118))], [0.006, 0.0135, 0.0165, 0.014, 0.0165, 0.0135, 0.006], LIP, 'head', fuse=None, mat=SK, n=7, sub=1), -0.07)
    s_ = -1; lipc(m.tube([h_(x, y, z) for x, y, z in ((-0.05, -0.142, -0.116), (-0.036, -0.156, -0.15), (0.0, -0.166, -0.164), (0.036, -0.156, -0.15), (0.05, -0.142, -0.116))], [0.006, 0.015, 0.0195, 0.015, 0.006], LIP, 'head', fuse=None, mat=SK, n=7, sub=1), -0.16)
    for x in (-0.017, 0.017):
        m.bx(h_(x, -0.157, -0.087), (0.034, 0.02, 0.025 if x < 0 else 0.028), C('#f4f0dc'), 'head', rot=(0, x * 160, 0), mat=SK, bevel=0.004)
    m.ell(h_(0, -0.135, -0.146), k_(0.03, 0.03, 0.013), C('#c8485c'), 'head', fuse=None, mat=SK, sub=1)
    m.paint(h_(0, 0.03, 0.225), k_(0.2, 0.2, 0.075), HAIR, 1.0, hard=0.85, group=f); m.paint(h_(0, 0.13, 0.08), k_(0.2, 0.13, 0.16), HAIR, 1.0, hard=0.8, group=f)
    for x, L_, t_ in ((-0.085, 0.075, -0.5), (-0.045, 0.1, -0.25), (0.0, 0.07, 0.15), (0.04, 0.11, 0.35), (0.085, 0.07, 0.6)):      # a fringe, frozen as it hung
        p = h_(x, -0.118 + abs(x) * 0.35, 0.21); q = p + V((t_ * L_ * 0.7, -0.03, -L_)); m.tube([p + V((0, 0.05, 0.02)), p, q], [0.03, 0.03, 0.004], HAIR, 'head', fuse=None, mat=SK, n=5)
    # the hood is up, near black inside: what the face shows against
    def cowl(u, v):
        a = math.pi * (1.16 * u - 0.08); e = rad(-52 + 132 * v); k = math.cos(e) * (1.0 + 0.10 * (1 - v))
        p = h_(0.265 * math.cos(a) * k, 0.03 + 0.25 * math.sin(a) * k + 0.06 * max(0, math.sin(e)) * math.sin(a), 0.0 + 0.3 * math.sin(e) + 0.03 * math.sin(math.pi * u))
        if p.x < 0: p.x = max(p.x, -0.25); p.z = max(p.z, Hc.z - 0.16 - 0.78 * (p.x + 0.36) + 0.19)      # on her right the ice ends high up: the hood stays inside it
        return p
    m.sheet(cowl, 11, 5, 0.024, ROBED, 'head', mat=CL, thr=180, back=0.12, vc=lambda u, v: TRIM if u < 0.05 or u > 0.95 else mix(ROBED, ROBE, 0.3 + 0.6 * v))
    m.sheet(lambda u, v: Hc + V(((0.27 if u < 0.5 else 0.2) * math.cos(math.pi * (1.16 * u - 0.08)) * (0.8 + 0.3 * v), 0.0 + 0.2 * math.sin(math.pi * u) * (0.5 + 0.5 * v) + 0.02, -0.2 - 0.1 * v)), 14, 2, 0.022, ROBE, 'chest', mat=CL, thr=180, back=0.3, vc=lambda u, v: mix(ROBED, ROBE, v))        # and its collar
    # the left hand, flat on the inside of the ice
    pal = V((0.31, -0.405, Hc.z - 0.2)); g = m.group('hand', voxel=0.011, tris=340, smooth=2); w0 = r.wr[1]
    m.tube([w0 - r.d2[1] * 0.05, w0.lerp(pal, 0.6), pal + V((0, 0.02, -0.03))], [0.045, 0.036, 0.04], SKINC, 'block', fuse=g, mat=SK, n=8); m.ell(pal, (0.056, 0.022, 0.06), SKINC, 'block', fuse=g, mat=SK)
    for a, L_ in ((-30, 0.09), (-10, 0.112), (9, 0.115), (28, 0.095)):
        d = V((math.sin(rad(a)), 0, math.cos(rad(a)))); m.cap(pal + d * 0.05, pal + d * (0.05 + L_), 0.0165, 0.0145, SKINC, 'block', fuse=g, mat=SK, n=7)
    m.cap(pal + V((-0.035, 0, -0.01)), pal + V((-0.11, 0, 0.045)), 0.018, 0.015, SKINC, 'block', fuse=g, mat=SK, n=7); m.paint(pal + V((0, -0.03, 0)), (0.055, 0.03, 0.05), C('#e0808c'), 0.6, group=g)
    m.aok = 1.0
    # ---- the ice. It runs from over the head down to the left hip: the right shoulder is the only thing it let go of
    X0, X1, Y0, Y1, Z1 = -0.43, 0.53, -0.45, 0.40, Hc.z + 0.53; zb = lambda x: Hc.z - 0.16 - 0.78 * (x + 0.36); Z0 = zb(X1); BC = V(((X0 + X1) / 2, (Y0 + Y1) / 2, (Z0 + Z1) / 2)); at = lambda x, y, z: V((x, y, z)) - BC
    def paint(p, n, e):
        w = oval(p, n)
        w = max(w, 0.55 * math.exp(-(((p.x - 0.31) / 0.12) ** 2 + ((p.z - pal.z - 0.04) / 0.16) ** 2) ** 2) * max(0, min(1, (-n.y - 0.3) * 3)))
        w = max(w, 0.9 * max(0, min(1, (n.z - 0.2) * 3)) * math.exp(-((p.x / 0.25) ** 2 + ((p.y + 0.42) / 0.24) ** 2) ** 2))                      # and its lid is clear in front, for whoever looks down at them
        lo = max(0.0, min(1.0, (Hc.z + 0.32 - p.z) / 0.95)); nz = 0.5 + 0.5 * math.sin(p.x * 9 + p.z * 13 + 2 * math.sin(p.y * 11)); c = mix(ICE, MIDB, min(1, 0.5 + lo * 1.0 + 0.3 * nz)); c = mix(c, DEEP, max(0, lo - 0.55) * 1.3)
        if e > 0.3 and nz > 0.42 and w < 0.4:
            c = mix(c, FROST, 0.75)
        bk = max(0.0, min(1.0, (n.y - 0.1) * 1.6)); c = mix(mix(c, ICE, 0.35), C('#dff6ff'), min(1, w * 1.05)); return mix(c, mix(C('#1c5c8c'), C('#5aa6cc'), 0.35 * nz), 0.85 * bk) if hind(p, n) < 0.05 else mix(C('#246a98'), C('#a9bcc4'), min(1, hind(p, n) * 1.3))      # deep blue behind
    def hind(p, n):                        # and one behind, out of which the hood shows, dim
        return math.exp(-(((p.x + 0.02) / 0.17) ** 2 + ((p.z - Hc.z - 0.10) / 0.3) ** 2) ** 2) * max(0, min(1, (n.y - 0.3) * 3))
    def oval(p, n):                        # the window: they have been rubbing it from the inside. As big as the face, and milk all round it
        return math.exp(-(((p.x + 0.045) / 0.275) ** 2 + ((p.z - Hc.z - 0.045) / 0.345) ** 2) ** 2.2) * max(0, min(1, (-n.y - 0.35) * 3.5))
    def milk(p, n):
        w = max(oval(p, n), 0.5 * math.exp(-(((p.x - 0.31) / 0.10) ** 2 + ((p.z - pal.z - 0.04) / 0.14) ** 2) ** 2) * max(0, min(1, (-n.y - 0.3) * 3)), 0.95 * max(0, min(1, (n.z - 0.2) * 3)) * math.exp(-((p.x / 0.22) ** 2 + ((p.y + 0.42) / 0.22) ** 2) ** 2))
        w = max(w, 0.8 * hind(p, n), 0.35 * max(0.0, min(1.0, (n.y - 0.2) * 2)))
        return 1 - 0.5 * (1 - w) * (0.9 + 0.1 * math.sin(p.x * 13 + p.z * 17))
    blk = slab(m, BC, (X1 - X0, Y1 - Y0, Z1 - Z0), [(at(X1, Y0 + 0.13, 0.42 + Hc.z), (0.85, -0.55, 0.3)), (at(X1 - 0.03, Y0 + 0.01, Hc.z - 0.35), (0.45, -0.9, -0.2)), (at(X0, Y0 + 0.07, Hc.z + 0.3), (-0.6, -0.75, 0.28)), (at(X0 + 0.05, Y0 - 0.005, Hc.z), (-0.35, -0.95, -0.12)), (at(-0.1, Y0 + 0.07, Z1), (-0.2, -0.65, 0.7)), (at(0.3, Y0 + 0.03, Z1 - 0.02), (0.25, -0.6, 0.7)), (at(X0, 0, zb(X0)), (-0.80, 0.0, -1.0)), (at(X1, 0, Hc.z + 0.34), (0.85, 0.08, 0.6)), (at(0, Y1, Hc.z + 0.28), (0.1, 0.72, 0.7)), (at(X0, 0, Hc.z + 0.36), (-0.75, 0.0, 0.66)), (at(X1, Y0 + 0.14, 0), (0.75, -0.66, 0.0)), (at(X0, Y1 - 0.12, 0), (-0.7, 0.7, 0.05)), (at(X1, Y1 - 0.12, 0), (0.7, 0.7, -0.1)), (at(X0, Y0 + 0.08, 0), (-0.66, -0.75, 0.0))], 'block', paint, seed=21, step=0.24, front=0.112, chip=(0.012, 0.07), twice=3); print('SLAB', sum(len(f) - 2 for f in blk['f']), 'all', sum(sum(len(f) - 2 for f in q['f']) for q in m.pieces if not q['fuse']))
    blk['va'] = [milk(p, n) for p, n in zip(blk['v'], blk['vn'])]
    # its back is not one face but four, slabs of old ice hacked off at different depths and slants; over them one sees the hood in there
    def back_(c0, c1, c2, z0, z1):
        return lambda p, n, e: mix(mix(mix(c0, c1, max(0.0, min(1.0, (p.z - Hc.z - z0) / (z1 - z0)))), c2, 0.55 if e > 0.35 and math.sin(p.x * 31 + p.z * 23) > -0.2 else 0.0), c0, 0.35 * (n.x < -0.2))
    for c_, sz_, cu_, cols_, sd in (
            ((0.34, 0.36, -0.30), (0.40, 0.22, 1.02), (((0, 0.075, 0), (0.42, 1, 0.12)), ((0, 0, 0.42), (0.3, 0.5, 1)), ((-0.12, 0.05, 0.4), (-0.8, 0.5, 0.6)), ((-0.05, 0, -0.42), (-0.55, 0.15, -1)), ((-0.18, 0.06, 0), (-1, 0.6, 0.05)), ((0.17, 0.02, 0), (1, 0.8, 0.0))), ('#0f3d66', '#2f82b2', '#9ccfe0'), 61),
            ((0.03, 0.40, -0.22), (0.40, 0.24, 0.52), (((0, 0.08, 0), (-0.25, 1, 0.45)), ((0, 0, 0.2), (-0.35, 0.5, 1)), ((0, 0.02, -0.17), (-0.75, 0.3, -1)), ((-0.17, 0, 0), (-1, 0.5, 0.2)), ((0.15, 0.06, 0), (0.9, 1, 0))), ('#1a5a88', '#4a9cc4', '#b4dce8'), 62),
            ((-0.24, 0.33, 0.07), (0.32, 0.2, 0.70), (((0, 0.05, 0), (-0.45, 1, -0.12)), ((0, 0, 0.26), (-0.5, 0.4, 1)), ((0, 0, -0.24), (-0.7, 0.2, -1)), ((0.12, 0.05, 0), (1, 0.7, -0.3)), ((-0.13, 0.03, 0.1), (-1, 0.6, 0.2))), ('#0d3558', '#236f9e', '#8cc4da'), 63)):
        slab(m, V(c_) + V((0, 0, Hc.z)), sz_, cu_, 'block', back_(*(C(x) for x in cols_), c_[2] - sz_[2] * 0.45, c_[2] + sz_[2] * 0.45), seed=sd, mat='deep', chip=(0.01, 0.045), step=0.6, twice=2)
    # its foot is where it broke off: teeth all along the slope, that bite into the robe
    for i in range(16):
        j = i % 8; fr = i < 8; x = -0.30 + 0.107 * j + rnd.uniform(-0.02, 0.02); y = Y0 + 0.075 if fr else Y1 - 0.10; big = (i * 7) % 3; L_ = (0.12, 0.21, 0.36)[big] * rnd.uniform(0.85, 1.15); rr = (0.085, 0.105, 0.125)[big]
        top = V((x, y + (0.1 if x > 0.42 and fr else 0), zb(x) + 0.05)); d = V((-0.12 + x * 0.1, -y * 0.2, -1)).normalized()
        pc = m.lathe([(0, -0.16), (rr, -0.01), (rr * 0.55, L_ * 0.42), (rr * 0.28, L_ * 0.75), (0, L_)], ICE, 'block', base=top, axis=d, n=5, mat='deep', thr=12, rot=(0, 0, i * 37)); grad(m, knap(pc, top, d, i + 50, 0.24), top, top + d * L_, (-0.3, C('#a6cad4')), (0.25, C('#86c0d6')), (0.65, C('#4a9cc8')), (1, C("#2a78b0")))      # the block's own colour where they leave it, blue at their ends
    for p0, p1, rr in (((0.40, 0.12, 0.1), (0.68, 0.18, 0.40), 0.085), ((0.42, 0.2, -0.2), (0.70, 0.34, -0.02), 0.07), ((0.22, 0.22, 0.34), (0.50, 0.44, 0.52), 0.09)):      # what broke when it was pried out
        o = V((0, 0, Hc.z)); shard(m, o + V(p0), o + V(p1), rr, 'block', MIDB, ICE, FROST, seed=int(p0[0] * 100) + 90, back=0.2)
    g = m.group('cap', voxel=0.028, tris=280, smooth=4)                          # and the snow on it lies in a drift, over the back edge
    m.ell((0.06, 0.06, Z1 - 0.015), (0.27, 0.2, 0.055), FROST, 'block', fuse=g, mat=RM); m.ell((0.2, 0.17, Z1 - 0.05), (0.2, 0.15, 0.09), FROST, 'block', fuse=g, mat=RM); m.ell((-0.08, 0.2, Z1 - 0.06), (0.14, 0.12, 0.07), FROST, 'block', fuse=g, mat=RM)
    m.sculpt(g, s_lumps(7, 0.035))
    # shelf label, frozen on
    F = Fr((0.2, Y0 - 0.012, Hc.z - 0.44), (0, 9, 0)); m.bx(F.o, (0.3, 0.014, 0.13), PAPERC, 'block', rot=F.R, mat=SK, bevel=0.003); m.bx(F.p(0, -0.009, 0.038), (0.29, 0.006, 0.046), BASK, 'block', rot=F.R, mat=SK, bevel=0.0); x = -0.13
    for w_ in (0.012, 0.024, 0.008, 0.016, 0.03, 0.008, 0.02, 0.012, 0.026):
        m.bx(F.p(x + w_ / 2, -0.009, -0.022), (w_, 0.006, 0.055), INKB, 'block', rot=F.R, mat=SK, bevel=0.0); x += w_ + 0.013
    # ---- the receipt: out of the back of the ice, down the robe and away over the floor
    P_ = [V(p) for p in ((0.06, 0.40, 1.30), (0.09, 0.47, 1.02), (0.08, 0.50, 0.72), (0.12, 0.53, 0.42), (0.10, 0.56, 0.16), (0.06, 0.68, 0.03), (0.02, 0.85, 0.05), (0.08, 1.02, 0.022), (0.18, 1.16, 0.06), (0.24, 1.22, 0.15), (0.22, 1.15, 0.20))]; NV = 0
    # the till's roll, row by row: how high (parts) and what is printed: . nothing, H the shop's name, I a thing bought, i one without a price, R a rule, T the total
    ROLL = [(0.5, '.'), (0.5, '.'), (0.4, '.'), (0.42, 'H'), (0.22, '.'), (0.08, 'R'), (0.2, '.')] + [x for k in range(6) for x in ((0.15, 'i' if k == 3 else 'I'), (0.19, '.'))] + [(0.08, 'R'), (0.14, '.'), (0.36, 'T'), (0.5, '.')] + [x for k in range(11) for x in ((0.2, 'R' if k == 5 else 'i' if k % 4 == 2 else 'I'), (0.32, '.'))] + [(0.5, '.')]
    NV = len(ROLL); CUM = [sum(h for h, _ in ROLL[:i]) / sum(h for h, _ in ROLL) for i in range(NV + 1)]; thin = lambda v: CUM[int(round(v * NV))]
    US = (0.0, 0.09, 0.28, 0.38, 0.91, 1.0)                                    # margin, price, gap, what it was, margin
    def rec(u, v):
        iu = int(round(u * 5)); u = US[iu]; e_ = v > 0.999
        v = thin(v); k = min(len(P_) - 1.001, v * (len(P_) - 1)); i = int(k); k -= i; p = [P_[max(0, min(len(P_) - 1, i + j))] for j in (-1, 0, 1, 2)]; p = 0.5 * ((2 * p[1]) + (p[2] - p[0]) * k + (2 * p[0] - 5 * p[1] + 4 * p[2] - p[3]) * k * k + (3 * p[1] - p[0] - 3 * p[2] + p[3]) * k ** 3)
        a = 0.35 * math.sin(v * 7); fl = max(0.0, min(1.0, (v - 0.4) / 0.12)); q = p + V((math.cos(a), math.sin(a) * 0.4, 0.0)) * (u - 0.5) * 0.22 + V((0, 0.012 * math.sin(v * 40), 0))
        q = q + V((0, 1 - fl, fl)) * 0.042 * ((2 * u - 1) ** 2) * (0.6 + 0.4 * math.sin(v * 11))      # it was on a roll: its edges still want to curl
        return q + V((-0.02, -0.05, 0.03)) * (0.7 if iu % 2 else -0.2) if e_ else q                  # torn off
    def recw(u, v):
        v = thin(v); a, c = max(0.0, 1 - v / 0.42), max(0.0, min(1.0, (v - 0.3) / 0.25)); return {k: x for k, x in (('block', a), ('body', max(0.0, 1 - a - c)), ('rec', c)) if x > 0.01}
    pc = m.sheet(rec, 5, NV, 0.008, PAPERC, 'block', mat=SK, thr=180, back=0.75, wfn=recw)
    rnd = random.Random(12)                                                    # printed by the face, so the ink has edges: the shop's name, what was bought, a rule, the total, and on it goes
    for j, (_, what) in enumerate(ROLL):
        for i in {'.': (), 'H': (1, 2, 3), 'I': (1, 3), 'i': (3,), 'R': (1, 2, 3), 'T': (1, 3)}[what]:
            o = i * (2 * NV + 2) + 2 * j; pc['fk'][o] = pc['fk'][o + 1] = 0.1 if what in 'HT' else 0.3 if what == 'R' else rnd.uniform(0.24, 0.4)
    # ---- the free hand and its censer: this week's shopping, still frozen
    wr, el, d2 = r.wr[-1], r.el[-1], r.d2[-1]; e1 = d2.cross(V((0, 0, 1))).normalized(); e2 = e1.cross(d2).normalized(); cb = el.lerp(wr, 0.28); CLn = (wr - cb).length - 0.01
    def cuff(u, v):
        a = math.tau * u; rr = 0.082 + 0.062 * v ** 1.4 + 0.010 * v * math.sin(a * 5 + 1); return cb + d2 * CLn * v * (1 - 0.08 * math.sin(a * 2)) + (e1 * math.cos(a) + e2 * math.sin(a)) * rr + V((0, 0, -0.05 * v * v * (1.0 - math.sin(a))))
    m.sheet(cuff, 15, 4, 0.018, ROBE, 'foreR', mat=CL, closed=True, back=0.08, flip=False, thr=100, vc=lambda u, v: TRIM if v > 0.9 else mix(ROBE, ROBED, 0.5 + 0.45 * math.sin(math.tau * u * 5 + 1 + math.pi)))
    # a fist one can count: palm, four fingers shut round both handles, the thumb over them, frostbite on every knuckle
    h = wr + d2 * 0.085; gx = V((1, 0.1, 0)).normalized(); go = (d2 - gx * d2.dot(gx)).normalized(); gw = gx.cross(go); FS = 0.088; BITE = C('#5a6cc8')
    def finger(pts, rad_, n=6):
        pc = m.tube(pts, rad_, HANDC, 'foreR', fuse=None, mat=SK, n=n, sub=1); kn = pts[1] if len(pts) > 3 else pts[-1]
        for q in (pc if isinstance(pc, list) else [pc]):
            q['vc'] = [mix(HANDC, BITE, 0.85 * math.exp(-((v - kn).length / 0.03) ** 2) + 0.35 * math.exp(-((v - pts[-1]).length / 0.025) ** 2)) for v in q['v']]
    m.tube([wr - d2 * 0.1, wr, h - go * 0.02, h + go * 0.018], [0.04, 0.041, 0.058, 0.03], HANDC, 'foreR', fuse=None, mat=SK, n=8, sub=1)
    for i in range(4):
        o = h + gx * (i - 1.5) * 0.036; rr = (0.0165, 0.019, 0.019, 0.0165)[i]
        finger([o + (go * math.cos(rad(a)) + gw * math.sin(rad(a))) * k_f for a, k_f in ((-95, 0.05), (-38, 0.068), (32, 0.066), (100, 0.052), (165, 0.03))], [rr, rr * 1.12, rr * 1.05, rr, rr * 0.7])
    finger([h + gx * 0.062 - go * 0.045 - gw * 0.02, h + gx * 0.088 + go * 0.02 + gw * 0.03, h + gx * 0.045 + go * 0.072 + gw * 0.058, h - gx * 0.012 + go * 0.078 + gw * 0.056], [0.022, 0.023, 0.02, 0.013])
    top = h.copy(); m.bone('bask', top, 'foreR'); bx0 = V((top.x, top.y, top.z - 0.45)); B3 = lambda x, y, z: bx0 + V((x, y, z))
    for sy in (1, -1):                                                         # two wire handles, both in the fist
        m.tube([B3(-0.145, sy * 0.095, 0.12), B3(-0.13, sy * 0.05, 0.3), top + V((-0.085, sy * 0.012, -0.012)), top + V((0.085, sy * 0.012, -0.012)), B3(0.13, sy * 0.05, 0.3), B3(0.145, sy * 0.095, 0.12)], [0.0085] * 6, TRIM, 'bask', fuse=None, mat=SK, n=4, sub=1)
    m.tube([top + V((-0.07, 0, -0.012)), top + V((0.07, 0, -0.012))], [0.024, 0.024], BASK, 'bask', fuse=None, mat=SK, n=6, sub=1)
    for z_, k, t in ((-0.09, 0.8, 0.022), (-0.015, 0.89, 0.02), (0.055, 0.98, 0.02), (0.122, 1.08, 0.036)):
        for s_ in (1, -1):
            m.bx(B3(0, s_ * 0.094 * k, z_), (0.30 * k, 0.015, t), BASK, 'bask', mat=SK, bevel=0.0); m.bx(B3(s_ * 0.142 * k, 0, z_), (0.015, 0.19 * k, t), BASK, 'bask', mat=SK, bevel=0.0)
    for x_ in (-0.115, -0.04, 0.04, 0.115):
        for s_ in (1, -1):
            m.bx(B3(x_, s_ * 0.086, 0.01), (0.014, 0.01, 0.21), dark(BASK, 0.75), 'bask', rot=(s_ * -7, 0, 0), mat=SK, bevel=0.0)
    m.bx(B3(0, 0, -0.1), (0.24, 0.15, 0.014), dark(BASK, 0.45), 'bask', mat=SK, bevel=0.0)
    gp = m.group('peas', voxel=0.0125, tris=190, smooth=2); pr = V((-0.35, 0.1, 1)).normalized(); pb = B3(-0.055, 0.005, 0.07); m.ell(pb, (0.075, 0.056, 0.115), PEAC, 'bask', rot=(0, -20, 0), fuse=gp, mat=SK); m.ell(pb + pr * 0.11, (0.072, 0.02, 0.035), PEAC, 'bask', rot=(0, -20, 0), fuse=gp, mat=SK); m.sculpt(gp, s_lumps(30, 0.012, octv=1))      # peas
    m.paint(pb + V((0, -0.06, 0.02)), (0.055, 0.035, 0.035), C('#fff7d8'), 1.0, hard=0.8, group=gp); m.paint(pb + pr * 0.13, (0.1, 0.05, 0.03), FROST, 0.9, group=gp)
    R4 = (8, 13, 8); FB = Fr(B3(0.07, -0.02, 0.08), R4); m.bx(FB.o, (0.115, 0.05, 0.23), BOXC, 'bask', rot=R4, mat=SK, bevel=0.004); m.bx(FB.p(0, 0, 0.075), (0.118, 0.053, 0.03), C('#2352b8'), 'bask', rot=R4, mat=SK, bevel=0.0)      # fish fingers
    for s_ in (1, -1):
        m.fin([FB.p(x, s_ * 0.0265, z) for x, z in ((-0.045, 0.02), (-0.015, 0.038), (0.022, 0.022), (0.046, 0.042), (0.046, -0.002), (0.022, 0.016), (-0.015, 0.0))][::-s_], 0.006, FROST, 'bask', mat=SK, thr=60)
    LL = Fr(B3(0.0, 0.055, 0.12), (-12, -8, 20)); pc = m.bx(LL.p(0, 0, 0.09), (0.07, 0.034, 0.17), C('#ff4a78'), 'bask', rot=LL.R, mat=SK, bevel=0.014, seg=3); pc['vc'] = [(C('#ff4a5a') if (LL.R.transposed() @ (v - LL.o)).z > 0.12 else C('#ffb42a') if (LL.R.transposed() @ (v - LL.o)).z > 0.06 else C('#4fc8e8')) for v in pc['v']]      # a lolly
    gr = m.group('frostb', voxel=0.018, tris=60, smooth=3); m.ell(B3(0.09, -0.02, 0.2), (0.05, 0.035, 0.016), FROST, 'bask', fuse=gr, mat=RM)

    facet(m)
    look = lambda t: {'head': R(-15, 0, 0), 'eyes': T(0.016 * (bump(t, 0.08, 0.12, 0.3) - bump(t, 0.36, 0.4, 0.62)), 0, 0.011 * bump(t, 0.68, 0.72, 0.9))}
    sw = lambda t, k=1.0, f=1: {'bask': R(12 * k * sn(t * f), 7 * k * sn(t * f, 0.25), 0)}
    m.clip('idle', 3.0, lambda t: legs(m, merge({'body': T(0.012 * sn(t), 0, 0.008 * sn(t * 2), 0, 1.6 * sn(t), 2 * sn(t, 0.2)), 'chest': R(1.5 * sn(t * 2, 0.1), 2 * sn(t, 0.1), 2 * sn(t, 0.3)), 'armR': R(-7 * sn(t, 0.7), 0, 0), 'foreR': R(-5 * sn(t, 0.6), 0, 0)}, look(t), sw(t))), True)
    gait(m, dur=0.6, step=0.86, lift=0.08, stance=0.5, bob=0.025, crouch=0.03, sway=0.05, lean=6, roll=7, yaw=6, arm=10, fore=4, bend=2, armk=(0, 1), head=0.0, heel=0, toe=14, extra=lambda t: merge(sw(t, 1.8), look(t), {'rec': R(0, 0, 9 * sn(t, 0.2))}))
    # the block is heavier than they are: it tips back, then it is what does the hitting. The arm goes round at chest height, clear of the face
    WIND = {'body': T(-0.04, 0.17, -0.02, -21, -8, -15), 'chest': R(-10, -4, -13), 'head': R(14, 0, 22), 'armR': R(34, 58, -30), 'foreR': R(34, 0, 0), 'bask': R(18, 50, 0), 'eyes': T(0.013, 0, 0.0), '@L': T(0, 0, 0), '@R': T(0, 0.12, 0)}
    HIT = {'body': T(0.05, -0.30, -0.05, 21, 9, 2), 'chest': R(8, 3, 2), 'head': R(-30, 0, -4), 'armR': R(-74, 10, 14), 'foreR': R(46, 0, 0), 'bask': R(-52, 20, 0), 'eyes': T(-0.013, 0, -0.004), '@L': T(0, -0.30, 0), '@R': T(-0.03, 0.10, 0.17), 'rec': R(34, 0, -12)}
    OVER = {**HIT, 'body': T(0.10, -0.36, -0.09, 25, 15, 8), 'chest': R(8, 4, 5), 'head': R(-34, 0, -12), 'armR': R(-56, 8, 44), 'bask': R(-24, -48, 0), '@R': T(-0.03, 0.02, 0.21), 'rec': R(-14, 0, 14), 'eyes': T(0.0, 0, 0.013)}
    m.clip('attack', 0.72, lambda t: legs(m, seq(t, [(0, {}), (0.32, WIND, 'o'), (0.47, HIT, 'I'), (0.6, OVER, 'o'), (0.72, {**OVER, 'body': T(0.10, -0.33, -0.09, 21, 10, 8), 'bask': R(-6, 22, 0)}), (0.86, {'body': T(0.02, -0.08, -0.03, 5, 3, 6), 'armR': R(-20, 4, 12), 'bask': R(14, -14, 0), 'rec': R(8, 0, -6)}), (1, {})])), False)
    # the blessing: basket up, round and round
    m.clip('cast', 1.2, lambda t: legs(m, {'body': T(0, 0, 0.012 * sn(t * 2), -7, 3 * sn(t), 0), 'chest': R(-6, 0, 3 * sn(t)), 'head': R(-10, 0, 0), 'armR': R(-84 + 6 * sn(t), 0, -52), 'foreR': R(-4, 0, 0), 'bask': R(90 + 26 * sn(t), 28 * sn(t, 0.25), 0), 'eyes': T(0.012 * sn(t), 0, 0.012)}), True)
    m.clip('hit', 0.36, lambda t: legs(m, seq(t, [(0, {}), (0.24, {'body': T(0, 0.12, 0, -12, 5, 8), 'chest': R(-8, 6, 8), 'armR': R(-30, 30, 0), 'bask': R(34, 20, 0), 'eyes': T(0, 0, 0.014)}, 'o'), (1, {})])), False)
    # death: top-heavy, so it is timber; the block lands, skids, and the eyes look round once more
    z = Pc.z; END = {'body': T(0.05, 0.42, -(z - 0.30), -86, 0, 8), 'chest': R(2, 0, 0), 'legL': R(4, -6, 0), 'legR': R(10, 8, 0), 'shinL': R(6, 0, 0), 'shinR': R(4, 0, 0), 'armR': R(46, 34, 0), 'foreR': R(52, 0, 0), 'bask': R(20, 0, 40)}
    m.clip('death', 1.4, lambda t: merge(seq(t, [(0, {}), (0.14, {'body': T(0, -0.03, 0, 8, 4, 0), 'armR': R(-40, 30, 0), 'bask': R(30, 0, 0)}, 'o'), (0.26, {'body': T(0, 0.02, 0, -10, 0, 0), 'armR': R(-90, 40, 0)}), (0.5, END, 'I'), (0.56, {**END, 'body': T(0.05, 0.44, -(z - 0.35), -82, 0, 8)}, 'o'), (0.62, END, 'I'), (0.8, {**END, 'body': T(0.06, 0.52, -(z - 0.30), -86, 0, 12)}, 'o'), (1, {**END, 'body': T(0.06, 0.52, -(z - 0.30), -86, 0, 12)})]), {'eyes': T(0.014 * bump(t, 0.7, 0.75, 0.83) - 0.014 * bump(t, 0.83, 0.88, 0.96), 0, 0)}), False)


# ------------------------------------------------------------------ mon_glacial_skitterer
# Looks like a stalactite. Is not. A spider crab grown out of old ice, a pulse of light running down each leg, amber eyes, and
# what it caught last frozen in its tail: a red mitten, fish fingers. 'wait' hangs it from the roof, legs folded down along the
# tail so that the whole of it is one long taper; 'drop' lets go.

@model('mon_glacial_skitterer', tris=8900, size=1.3)
def mon_glacial_skitterer(m):
    b(m); m.cavity = 0.4; m.dirt = (DEEP, 0, 0); m.cool = 0.04; m.sole = (0.0, 0.0); m.alias = {'srfw_crystal': 'deep', IC: 'deep'}; m.airborne = {'wait', 'drop'}
    AMB = C('#ffa21e')
    BZ = 0.68; m.bone('body', (0, 0, BZ)); m.bone('abd', (0, 0.28, BZ + 0.05), 'body'); m.bone('head', (0, -0.34, BZ + 0.05), 'body'); m.bone('plug', (0, 0, 0.2))
    Z = V((0, 0, 1))
    # ---- one carapace, a wedge that climbs from the head to the spike of the tail: a dark core, and over it plates that lie over each other
    # like the tiles of a roof, near black under the edge of the one before, bright along their own. Darker than the legs, always
    # three values and no more: the carapace deep navy-teal, the legs in the middle, white only on the claws and over the eyes
    NAVY = C('#0a2444'); TEAL = C('#114058'); PL_ = ((0.0, INKB), (0.45, C('#0b2a42')), (0.9, C('#124a60')), (1.0, C('#4f9cbc')))
    def ramp(stops, k):
        for (k0, c0), (k1, c1) in zip(stops, stops[1:]):
            if k <= k1:
                return mix(c0, c1, max(0.0, (k - k0) / (k1 - k0)))
        return stops[-1][1]
    m.bone('crest', (0, 0.05, BZ + 0.2), 'body'); vs = (0.0, 0.5, 0.95, 1.0); lerp = lambda a, c, k: a + (c - a) * k
    ccut = lambda w, l: [((w * 0.3, -l * 0.3, 0), (0.8, -0.62, 0)), ((-w * 0.3, -l * 0.3, 0), (-0.8, -0.62, 0)), ((w * 0.33, 0, -0.05), (0.7, 0, -0.7)), ((-w * 0.33, 0, -0.05), (-0.7, 0, -0.7))]
    m.chunk((0, 0.0, BZ - 0.01), (0.62, 0.76, 0.26), NAVY, 'body', cuts=ccut(0.62, 0.76), n=3, seed=3, low=INKB, bevel=0.0, mat='deep', depth=(0.03, 0.08))
    def tile(y0, y1, w0, w1, h0, h1, sharp, seed, bone='body'):
        rnd = random.Random(seed); jit = [rnd.uniform(-0.012, 0.012) for _ in range(40)]
        def fn(u, v):
            v = vs[int(round(v * 3))]; a = rad(-100 + 200 * u); i = int(round(u * 6)); c = max(0.0, math.cos(a)); lip = 0.02 * max(0, v - 0.7) / 0.3
            return V(((lerp(w0, w1, v) + lip) * math.sin(a) + jit[i], lerp(y0, y1, v) + sharp * c ** 3 * v ** 3 - 0.05 * (1 - c) * v + jit[i + 9], BZ - 0.03 + (lerp(h0, h1, v) + lip) * (c ** 0.75 if math.cos(a) > 0 else math.cos(a) * 1.2) + jit[i + 18] * v))
        def vc(u, v):
            v = vs[int(round(v * 3))]; c = mix(ramp(PL_, v), C('#2a7492'), 0.7 * v * max(0.0, 1 - abs(u - 0.5) * 5)); return mix(c, TEAL, 0.85) if v > 0.99 and jit[int(round(u * 6)) + 27] > 0.0015 else c      # a thin edge, chipped
        m.sheet(fn, 6, 3, 0.03, MIDB, bone, mat='deep', vc=vc, thr=12, back=0.3, flip=False)
    for i, a in enumerate(((-0.37, -0.12, 0.2, 0.29, 0.07, 0.16, 0.05), (-0.21, 0.04, 0.28, 0.345, 0.12, 0.23, 0.07), (-0.06, 0.2, 0.33, 0.36, 0.18, 0.31, 0.09))):
        tile(*a, seed=i)
    # two great spikes that lean away either side of the window like horns, and nothing in front of it: one has to see what is in there
    for i, (x, y, z_, L_, r, dx) in enumerate(((0.27, 0.1, 0.12, 0.5, 0.105, 1.15), (-0.27, 0.1, 0.12, 0.42, 0.097, -1.3))):
        p = V((x, y, BZ + z_)); shard(m, p, p + V((dx, 0.35, 1)).normalized() * L_, r, 'crest', INKB, C('#1b5f80'), C('#7cc3de'), seed=i + 2, tw=i * 33 + 66, back=0.25, w=0.3, n=7)
    p = V((0, -0.12, BZ + 0.12)); shard(m, p, p + V((0.02, 0.12, 0.1)), 0.06, 'crest', INKB, C('#1b5f80'), C('#7cc3de'), seed=1, back=0.3, w=0.3)
    for sx in (1, -1):                      # the belly is shingled the same way
        for i in range(3):
            p = V((sx * 0.1, -0.26 + 0.17 * i, BZ - 0.1)); shard(m, p, p + V((sx * 0.06, 0.32, -0.05)), 0.085, 'body', INKB, NAVY, MIDB, n=5, seed=40 + i + sx, tw=i * 30)
    # ---- the tail: the same tiles, closed into rings that slide into each other, down to one tall spike. Its back is a window, and right under that
    # lies the biggest thing it ever caught: a whole prawn
    ax = V((0, 0.82, 0.57)).normalized(); a0 = V((0, 0.26, BZ + 0.05)); A = Fr(a0, frame_zy(ax, (0, -0.57, 0.82)).to_4x4())
    pc = m.lathe([(0, -0.05), (0.17, 0.0), (0.24, 0.14), (0.235, 0.32), (0.17, 0.5), (0.1, 0.72), (0, 0.8)], NAVY, 'abd', base=A.p(0, -0.07, 0), axis=ax, n=8, mat='deep', thr=12)
    for i, v in enumerate(pc['v']):                 # flat on top, a bed for the catch
        q = A.R.transposed() @ (v - A.o)
        if q.y > 0.0: pc['v'][i] = A.p(q.x, 0.1 * q.y, q.z)
    grad(m, pc, A.p(0, 0, 0), A.p(0, 0, 0.8), (0.0, C('#030b1a')), (1.0, C('#030b1a')))
    # big slabs, three rows of them, each row narrower than the last and none of them quite in line: whoever runs behind it sees plates round a spike
    def slabs(angs, z0, z1, r0, r1, w, th, seed, mid):
        rnd = random.Random(seed)
        for i, a in enumerate(angs):
            a = rad(a + rnd.uniform(-7, 7)); o = V((math.cos(a), math.sin(a), 0)); k = rnd.uniform(-0.03, 0.05); rk = rnd.uniform(0.94, 1.06); c = mix(mid, C('#17566e'), rnd.uniform(0, 0.55))
            plate(m, A.p(*(o * r0)[:2], z0 + k * 0.5), A.p(*(o * r1 * rk)[:2], z1 + k), w * rnd.uniform(0.92, 1.12), th, A.d(*o), 'abd', INKB, c, C('#8fd0e6'), bow=0.10, seed=seed + i, belly=0.5, under=0.3)
    MD = C('#2f7ab4')
    slabs((160, 210, 262, 316, 372), -0.02, 0.45, 0.185, 0.215, 0.165, 0.075, 1, C('#1e6088')); slabs((188, 243, 297, 352), 0.27, 0.72, 0.17, 0.155, 0.155, 0.07, 7, MD); slabs((62, 118), 0.47, 0.76, 0.13, 0.13, 0.115, 0.06, 15, MD)
    slabs((20, 92, 165, 236, 308), 0.55, 0.93, 0.1, 0.115, 0.1, 0.055, 21, MD)
    shard(m, A.p(0, 0, 0.62), A.p(0.02, 0.03, 1.32), 0.125, 'abd', INKB, C('#1e6088'), ICE, seed=8, w=0.3, back=0.1, n=7)
    with m.st(aok=0.2):
        PRW, PRP = C('#ff5a2e'), C('#ffc9a0'); pw = lambda a, k=0.142: A.p(math.cos(rad(a)) * k * 1.12, 0.085 + 0.02 * math.sin(rad(a)), 0.25 + math.sin(rad(a)) * k)      # it lies on its side, curled
        AN = (248, 214, 180, 148, 116, 84, 52, 22, -4); RR = (0.035, 0.074, 0.083, 0.08, 0.073, 0.065, 0.055, 0.044, 0.025); m_n = 7
        for i, (a, a2) in enumerate(zip(AN, AN[1:])):                       # its armour, band by band: each a little cone that slips into the next
            p, q = pw(a), pw(a2); pc = m.lathe([(0, -0.004), (RR[i] * 1.02, 0.0), (RR[i + 1] * 1.14, (q - p).length * 0.86), (RR[i + 1] * 0.9, (q - p).length * 1.12), (0, (q - p).length * 1.15)], PRW, 'abd', base=p, axis=q - p, n=m_n, mat='lit', thr=60); grad(m, pc, p, q, (0.0, PRW), (0.55, C('#ff7a48')), (0.8, PRP), (1.0, C('#d83a1a')))
        tl = pw(-4); dt = (pw(-16) - pw(0)).normalized()
        for s_ in (-34, 0, 34):                                             # the fan of the tail
            d = Matrix.Rotation(rad(s_), 3, A.d(0, 1, 0)) @ dt; m.fin([tl, tl + d * 0.05 + A.d(0.018, 0, 0.012), tl + d * 0.115, tl + d * 0.05 - A.d(0.018, 0, 0.012)], 0.014, C('#ff8a50') if s_ else PRW, 'abd', mat='lit', thr=60)
        hd = pw(244); dh = (pw(262) - pw(236)).normalized(); m.cone(hd, hd + dh * 0.12 + A.d(0, 0.02, 0), 0.034, 0.0, PRW, 'abd', n=5, mat='lit')
        m.ball(pw(236, 0.17) + A.d(0, 0.065, 0), 0.022, BLACK, 'abd', mat='lit', sub=1)
        for k_ in (0.02, -0.03):
            m.tube([hd + dh * 0.06, hd + dh * 0.13 + A.d(0.05, 0.03, -0.0 + k_), hd + A.d(0.17, 0.03, 0.05 + k_)], [0.008, 0.006, 0.004], C('#ff8a50'), 'abd', fuse=None, mat='lit', n=3, sub=1)
        for a in (200, 172, 144, 116, 88):
            m.cone(pw(a, 0.07), pw(a + 14, 0.03) + A.d(0, 0.02, 0), 0.012, 0.0, PRP, 'abd', n=3, mat='lit')
    pc = m.lathe([(0, -0.04), (0.22, -0.02), (0.28, 0.12), (0.28, 0.33), (0.21, 0.47), (0, 0.51)], PALE, 'abd', base=a0, axis=ax, n=10, mat='clear', thr=20)
    for i, v in enumerate(pc['v']):
        q = A.R.transposed() @ (v - A.o); pc['v'][i] = A.p(q.x, max(-0.02, min(q.y * 0.95, 0.205)), q.z)
    pc['vc'] = [mix(C('#a9bcc4'), C('#5fb4dc'), max(0, min(1, (math.hypot((A.R.transposed() @ (v - A.o)).x, ((A.R.transposed() @ (v - A.o)).z - 0.24) * 0.9) - 0.2) / 0.09))) for v in pc['v']]
    # ---- the head: a wedge, a heavy brow, eyes the colour of nothing else in the freezer
    H_ = V((0, -0.44, BZ + 0.07))
    hc_ = m.chunk(H_ + V((0, 0.02, 0.0)), (0.44, 0.36, 0.3), MIDB, 'head', cuts=[((0, 0.06, 0.12), (0, 0.72, 0.7)), ((0.13, 0.02, 0.09), (0.72, 0.25, 0.65)), ((-0.12, 0.02, 0.1), (-0.72, 0.3, 0.6)), ((0.04, 0.12, 0.09), (0.35, 0.8, 0.5)), ((0, -0.1, 0.06), (0, -0.7, 0.72)), ((0.12, -0.1, 0), (0.85, -0.5, 0)), ((-0.12, -0.1, 0), (-0.85, -0.5, 0)), ((0, -0.1, -0.08), (0, -0.5, -0.86))], n=2, seed=6, low=DEEP, bevel=0.012, mat='deep', depth=(0.02, 0.06), edge=1.6)
    for i, v in enumerate(hc_['v']):                                              # pale in the face, dark behind the eyes
        hc_['vc'][i] = mix(hc_['vc'][i], NAVY, 0.92 * max(0.0, min(1.0, (v.y - H_.y + 0.09) / 0.1)))
    tile(-0.545, -0.27, 0.13, 0.215, 0.13, 0.17, 0.05, 9, 'head')
    sh_ = [H_ + V((0.0, 0.0, 0.13)), H_ + V((0.02, 0.2, 0.2))]; plate(m, sh_[0], sh_[1], 0.15, 0.05, (0, -0.2, 1), 'head', NAVY, C('#17566e'), C('#4f9cbc'), seed=31, belly=0.5, under=0.4, blunt=0.35)      # and a hood of ice over the nape                  # the first tile of the roof is its cap
    m.chunk(H_ + V((0, -0.14, -0.015)), (0.3, 0.12, 0.17), INKB, 'head', cuts=[((0.09, 0, 0), (0.75, -0.6, -0.2)), ((-0.09, 0, 0), (-0.75, -0.6, -0.2))], n=1, seed=9, low=INKB, bevel=0.0, mat='deep', depth=(0.02, 0.04))      # the dark the small eyes look out of
    for sx, nm, rr in ((1, 'L', 0.1), (-1, 'R', 0.084)):
        shard(m, H_ + V((sx * 0.0, -0.2, 0.055)), H_ + V((sx * 0.33, -0.04, 0.2)), 0.062, 'head', MIDB, ICE, FROST, n=5, seed=70 + sx, w=0.4, back=0.1)           # brow
        shard(m, H_ + V((sx * 0.15, -0.1, -0.05)), H_ + V((sx * 0.3, 0.12, -0.1)), 0.06, 'head', NAVY, C('#1b5f80'), MIDB, n=5, seed=74 + sx)                             # cheek
        e0 = H_ + V((sx * 0.095, -0.1, 0.12)); e1 = e0 + V((sx * 0.02, -0.03, 0.13 if sx > 0 else 0.1)); m.bone('eye' + nm, e0, 'head')
        rod(m, e0 - V((0, 0, 0.04)), e1 + V((0, 0, 0.03)), 0.05, 0.036, NAVY, 'eye' + nm, mat='deep', n=6); ed = V((sx * 0.1, -1, 0.5)); ec = e1 + V((0, 0, rr * 0.7)); dn = ed.normalized(); up = (Z - dn * Z.dot(dn)).normalized(); sd_ = up.cross(dn)
        # a ball: pale where one looks into it, amber, burnt at the rim, blue behind; a slit; one wet light; a heavy lid that can come down
        EC = ((0, C('#ffe08a')), (22, C('#ffc04a')), (42, C('#ff961c')), (60, C('#c85208')), (78, C('#4a1604')), (100, C('#123458')), (180, NAVY)); angs = (0, 22, 42, 60, 78, 104, 138, 180)
        pc = m.lathe([(rr * math.sin(rad(a)), rr * math.cos(rad(a))) for a in angs[::-1]], AMB, 'eye' + nm, base=ec, axis=dn, n=12, mat='lit', thr=180)
        for i, v in enumerate(pc['v']):
            a = math.degrees((v - ec).angle(dn)); c = EC[-1][1]
            for (a0, c0), (a1, c1) in zip(EC, EC[1:]):
                if a <= a1 + 0.01:
                    c = mix(c0, c1, (a - a0) / (a1 - a0)); break
            pc.setdefault('vc', [None] * len(pc['v']))[i] = tuple(x * (0.78 + 0.3 * max(-0.6, min(1, (v - ec).dot(up) / rr * -1))) for x in c)      # brightest at the bottom, where the light comes out again
        m.lathe([(0, 0.0), (rr * 0.3, 0.0), (rr * 0.2, rr * 0.1), (0, rr * 0.13)], C('#0a0508'), 'eye' + nm, base=ec + dn * rr * 0.945 - up * rr * 0.06, axis=dn, n=8, mat='lit', thr=60, scale=(0.72, 1.5, 1))
        m.ball(ec + dn * rr * 0.93 + up * rr * 0.2 + sd_ * rr * 0.36, rr * 0.15, (1, 1, 1), 'eye' + nm, mat='lit', sub=1)
        m.bone('lid' + nm, ec, 'eye' + nm)
        for sgn, dr, bn in ((1, 0.37 if sx > 0 else 0.45, 'lid' + nm), (-1, 0.16, 'eye' + nm)):
            nn = Matrix.Rotation(rad(sx * 18), 3, dn) @ (up * sgn); ae = math.degrees(math.acos(1 - 2 * dr)); R_ = rr * 1.16
            pc = m.lathe([(0.0, R_ * math.cos(rad(ae)) + rr * 0.05)] + [(R_ * math.sin(rad(ae * (1 - i / 3))), R_ * math.cos(rad(ae * (1 - i / 3)))) for i in range(4)], DEEP, bn, base=ec, axis=nn, n=11, mat='deep', thr=50); grad(m, pc, ec, ec + nn * rr, (0, ICE), (0.45, C('#2f7ab4')), (1, NAVY))
        for x, z_, r in ((0.035, 0.018, 0.023), (0.088, 0.034, 0.02)):
            m.ball(H_ + V((sx * x, -0.203 + 0.25 * x, z_)), r, C('#ff961c'), 'head', mat='lit', sub=1)
        m.bone('jaw' + nm, H_ + V((sx * 0.06, -0.15, -0.08)), 'head')
        pts = [H_ + V((sx * 0.065, -0.14, -0.05)), H_ + V((sx * 0.1, -0.23, -0.11)), H_ + V((sx * 0.075, -0.265, -0.21)), H_ + V((sx * 0.03, -0.25, -0.3))]
        grad(m, blade(m, pts, [0.036, 0.046, 0.034, 0.0], 0.036, FROST, 'jaw' + nm, side=(1, 0, 0), mat='deep', thr=30), pts[0], pts[3], (0, ICE), (0.3, FROST), (1, FROST))
        # ---- the tongs
        s0, s1, s2 = V((sx * 0.22, -0.28, BZ - 0.01)), V((sx * 0.53, -0.5, BZ + 0.24)), V((sx * 0.37, -0.86, BZ + 0.02)); m.bone('arm' + nm, s0, 'body'); m.bone('fore' + nm, s1, 'arm' + nm); m.bone('pin' + nm, s2, 'fore' + nm)
        limb(m, s0, s1, 0.066, 0.064, 'arm' + nm, INKB, C('#1b5f80'), seed=80 + sx, sides=0); limb(m, s1, s2, 0.074, 0.105, 'fore' + nm, NAVY, C('#2a72a6'), seed=84 + sx, sides=1, tip=ICE)
        shard(m, s1 - (s1 - s0).normalized() * 0.08, s1 + V((sx * 0.1, 0.04, 0.17)), 0.085, 'fore' + nm, NAVY, C('#2a72a6'), ICE, seed=88 + sx, w=0.42, back=0.3)
        dd = (s2 - s1).normalized(); up = (Z - dd * Z.dot(dd)).normalized()
        for u, bn, L2, wd, c0 in ((1, 'fore' + nm, 0.56, 0.155, MIDB), (-1, 'pin' + nm, 0.45, 0.1, C('#2a72a6'))):      # the one big thing about it: what it holds you with
            pts = [s2 - dd * 0.06 + up * u * 0.02, s2 + dd * 0.14 + up * u * 0.14, s2 + dd * 0.35 + up * u * 0.125, s2 + dd * L2 - up * u * 0.005]
            grad(m, blade(m, pts, [0.075, wd, wd * 0.62, 0.0], 0.092, MIDB, bn, side=up, mat='deep', thr=12), pts[0], pts[3], (0, NAVY), (0.3, c0), (0.55, mix(c0, PALE, 0.45)), (0.8, FROST))
            for k in (0.19, 0.31):                                             # teeth on the inside
                p = s2 + dd * k + up * u * 0.085; m.cone(p, p - up * u * 0.065 + dd * 0.012, 0.025, 0.0, FROST, bn, n=4, mat='deep')
        m.bone('spk' + nm, s2 + dd * 0.52, 'fore' + nm)
        for d in ((1, 0, 0), (0, 0, 1), (0.6, 0.5, 0.6), (-0.6, 0.5, 0.6)):
            d = V(d).normalized(); m.lathe([(0, -0.19), (0.036, 0), (0, 0.19)], C('#ffffff'), 'spk' + nm, base=s2 + dd * 0.52, axis=d, n=4, mat='glow', thr=40)
    # ---- six legs in three lengths each: clear ice round a dark bone, the light in a strand between the two, and a white claw
    LEGS = []
    for i, (ang, kr, kz, ar) in enumerate(((-32, 0.6, 1.03, 1.02), (8, 0.62, 1.09, 1.0), (48, 0.6, 1.02, 1.06))):
        for sx in (1, -1):
            nm = '%s%d' % ('L' if sx > 0 else 'R', i); d = V((sx * math.cos(rad(ang)), math.sin(rad(ang)), 0)); sd = 100 + i * 10 + sx
            hip, knee, ank, tip = d * 0.26 + V((0, 0.02, BZ)), d * kr + V((0, 0.02, kz)), d * ar + V((0, 0.02, 0.2)), d * (ar + 0.05) + V((0, 0.02, 0.004))
            m.bone('leg' + nm, hip, 'body'); m.bone('shin' + nm, knee, 'leg' + nm); m.bone('foot' + nm, ank, 'shin' + nm); LEGS.append((nm, sx, i, d))
            u = (knee - hip).normalized(); w = (ank - knee); wn = w.normalized(); L_ = w.length; bow = lambda k: knee.lerp(ank, k) + d * 0.07 * math.sin(math.pi * max(0, min(1, k)))
            shard(m, hip - u * 0.06, hip.lerp(knee, 0.62), 0.1, 'leg' + nm, INKB, NAVY, C('#2a72a6'), n=6, seed=sd, w=0.3, back=0.2)          # the hip: thick, opaque, one of the shards of the body
            def seg_(pts, rad_, cs, bn, mt, n, k0=0.0):
                pc = m.tube(pts, rad_, ICE, bn, fuse=None, mat=mt, n=n, sub=1)
                for q in (pc if isinstance(pc, list) else [pc]):
                    knap(q, pts[0], pts[-1] - pts[0], sd + n, 0.1); grad(m, q, pts[0], pts[-1], *cs)
            seg_([hip.lerp(knee, k) for k in (0.12, 0.4, 0.75, 1.04)], [0.07, 0.092, 0.08, 0.05], ((0, C('#3f8fd0')), (0.6, C('#86c4ea')), (1, PALE)), 'leg' + nm, 'clear', 6)
            seg_([bow(k) for k in (-0.05, 0.14, 0.42, 0.72, 1.0)], [0.062, 0.1, 0.084, 0.058, 0.034], ((0, C('#3a88cc')), (0.45, C('#80c2ea')), (0.75, C('#b9e2f6')), (1, FROST)), 'shin' + nm, 'clear', 6)
            m.tube([bow(k) - d * 0.022 for k in (0.0, 0.3, 0.72)], [0.045, 0.036, 0.004], INKB, 'shin' + nm, fuse=None, mat='deep', n=4, sub=1)
            # the light: fat in the middle of each length, gone before the joint
            m.tube([hip.lerp(knee, k) + d * 0.02 + Z * 0.03 for k in (0.42, 0.62, 0.84)], [0.006, 0.034, 0.006], COLD, 'leg' + nm, fuse=None, mat='run', n=6, sub=1)
            m.tube([bow(k) + d * 0.022 for k in (0.2, 0.36, 0.6, 0.86)], [0.006, 0.038, 0.027, 0.004], COLD, 'shin' + nm, fuse=None, mat='run', n=6, sub=1)
            K_ = 1.0 if i != 1 else 0.72; shard(m, knee - u * 0.12, knee + (u * 0.6 + Z * 0.7).normalized() * 0.23 * K_, 0.112 * (0.6 + 0.4 * K_), 'shin' + nm, NAVY, C('#2f80b0'), ICE, seed=sd + 1, w=0.38, back=0.25, n=7)
            shard(m, bow(0.88), bow(0.985), 0.05, 'foot' + nm, NAVY, MIDB, ICE, n=5, seed=sd + 2, back=0.3, w=0.5)                                # the ankle: a cuff, not a thorn
            p0 = ank + V((0, 0, 0.09)) - d * 0.01; grad(m, m.lathe([(0, 0), (0.034, 0.02), (0.046, 0.1), (0.022, 0.2), (0, (tip - p0).length)], FROST, 'foot' + nm, base=p0, axis=tip - p0, n=5, mat='deep', thr=30), p0, tip, (0, ICE), (0.3, FROST), (1, FROST))
            if i == 2: p = bow(0.4); shard(m, p + d * 0.05, p + d * 0.19 + V((0, 0, 0.1)), 0.04, 'shin' + nm, MIDB, ICE, PALE, n=5, seed=sd + 5)      # one thorn, on the hind legs
    # ---- the root it hangs from: a stalactite like the others, rough, wider the nearer to the roof. A tenth of its size here, out of the way in the body; 'wait' makes it grow
    PL = 0.1; rnd = random.Random(7)
    with m.st(aok=0):
        # hollow: it is folded up inside, and all that looks out at the bottom is six claws and the tip of its tail, pressed together to one point
        pr = V((0, 0, 0.2)); prof = ((0.13, -1.8), (0.18, -1.77), (0.29, -1.5), (0.4, -1.15), (0.47, -0.75), (0.52, -0.2), (0.55, 0.4), (0.62, 1.0), (0.76, 1.8), (1.0, 2.7), (1.4, 3.7), (2.0, 4.7), (2.9, 5.6)); PN = 18
        pc = m.lathe([(a * PL, z * PL) for a, z in prof], MIDB, 'plug', base=pr, n=PN, mat='deep', thr=180); vc_ = []
        for i, v in enumerate(pc['v']):
            a = math.atan2(v.y, v.x); z_ = (v.z - pr.z) / PL; rib = math.sin(6 * a + 0.7 * math.sin(z_ * 1.1)); k = 1 + 0.075 * rib + 0.06 * math.sin(2 * a + 1.0 + z_ * 0.5) + rnd.uniform(-0.015, 0.015); hang_ = -0.16 * max(0.0, rib) if z_ < -1.7 else 0.0
            pc['v'][i] = V((v.x * k, v.y * k + 0.03 * PL * (z_ < 0.8), v.z + hang_ * PL)); h = max(0.0, min(1.0, (z_ + 1.7) / 3.2)); vc_.append(mix(mix(C('#4cb4b8'), C('#1c6c84'), h), C('#0c3850') if rib < 0 else C('#6cd0cc'), 0.42 * abs(rib)))
        pc['vc'] = vc_
        for f_ in pc['f']:                                                      # an open tube: its skin must face outward
            a_, b2, c_ = (pc['v'][j] for j in f_[:3])
            if (b2 - a_).cross(c_ - a_).dot(V((a_.x + c_.x, a_.y + c_.y, 0))) < 0: f_.reverse()
        for i in range(6):                                                      # lesser ones on its way up, as on all of them
            a = i * 2.4 + 0.5; z_ = (1.1, 1.9, 1.5, 2.6, 0.7, 2.2)[i]; rr = 0.52 + 0.16 * z_; L_ = (0.7, 1.0, 0.8, 1.3, 0.5, 0.9)[i]; p = pr + V((math.cos(a) * rr, math.sin(a) * rr, z_)) * PL; shard(m, p, p + V((math.cos(a) * 0.05, math.sin(a) * 0.05, -L_)) * PL, 0.13 * PL, 'plug', C('#1c6c84'), C('#2f8c9c'), C('#6cd0cc'), n=6, seed=130 + i, back=0.5, w=0.15)
    facet(m); NM = [l[0] for l in LEGS]; REST = {}
    for nm, sx, i, d in LEGS:
        h, kn, an = (m.bones[x + nm][0] for x in ('leg', 'shin', 'foot')); a, e = kn - h, (an - h).normalized(); REST[nm] = (an, (a - e * a.dot(e)).normalized())
    hide = {'plug': P(s=0.01), 'spkL': P(s=0.01), 'spkR': P(s=0.01)}
    ik = lambda pose: legs(m, merge(pose, hide), sides=NM)

    def idle(t):              # the eyes look at different things; now and then a leg tests the ice
        p = {'body': T(0.01 * sn(t), 0, 0.02 * sn(t * 2), 2 * sn(t, 0.2), 0, 4 * sn(t)), 'abd': R(4 * sn(t * 2, 0.2), 0, 7 * sn(t, 0.1)), 'head': R(3 * sn(t * 2, 0.4), 6 * sn(t, 0.2), 7 * sn(t, 0.35)), 'eyeL': R(9 * sn(t, 0.3), 12 * sn(t), 0), 'eyeR': R(-9 * sn(t * 2, 0.1), 12 * sn(t, 0.45), 0),
             'jawL': R(0, -10 * abs(sn(t * 3)), 0), 'jawR': R(0, 10 * abs(sn(t * 3, 0.1)), 0), 'armL': R(6 * sn(t, 0.1), 0, 6 * sn(t)), 'armR': R(6 * sn(t, 0.4), 0, 6 * sn(t)), 'pinL': R(18 * bump(t, 0.2, 0.25, 0.3) + 18 * bump(t, 0.3, 0.35, 0.4), 0, 0), 'pinR': R(18 * bump(t, 0.66, 0.71, 0.76), 0, 0)}
        for nm, a, h in (('L0', 0.12, 0.16), ('R1', 0.45, 0.12), ('L2', 0.7, 0.12)):
            k = bump(t, a, a + 0.035, a + 0.07) + bump(t, a + 0.07, a + 0.105, a + 0.14); p['@' + nm] = T(0, 0, h * k)
        return ik(p)
    m.clip('idle', 2.6, idle, True)

    def move(t):              # three down, three up, and all of it too fast
        p = {'body': T(0.012 * sn(t), 0, -0.05 + 0.02 * sn(t * 2), 5, 3 * sn(t), 5 * sn(t)), 'abd': R(5 * sn(t * 2, 0.2), 0, -9 * sn(t)), 'head': R(-6, -4 * sn(t), -5 * sn(t)), 'eyeL': R(-8, 5 * sn(t * 2), 0), 'eyeR': R(-8, 5 * sn(t * 2, 0.3), 0), 'armL': R(-10 + 8 * sn(t), 0, 0), 'armR': R(-10 - 8 * sn(t), 0, 0), 'jawL': R(0, -8 - 8 * sn(t * 2), 0), 'jawR': R(0, 8 + 8 * sn(t * 2), 0)}
        for nm, sx, i, d in LEGS:
            ph = ((i + (0 if sx > 0 else 1)) % 2) * 0.5 + 0.04 * i; f = feet_at(t + ph, 0.62, 0.2, 0.5, 0, 0); p['@' + nm] = f
        return ik(p)
    m.clip('move', 0.3, move, True)

    def attack(t):            # rears, shows you the tongs, and shuts them on you
        w = bump(t, 0.0, 0.26, 0.4); k = seg(t, 0.3, 0.43) * (1 - seg(t, 0.6, 1.0)); sh = seg(t, 0.4, 0.46) * (1 - seg(t, 0.62, 0.9)); fl = bump(t, 0.4, 0.47, 0.62)
        p = {'body': T(0, 0.12 * w - 0.34 * k, 0.16 * w - 0.12 * k, -26 * w + 15 * k, 0, 0), 'abd': R(26 * w - 22 * k, 0, 0), 'head': R(8 * w - 14 * k, 0, 0), 'eyeL': R(-14 * w + 10 * k, 0, 0), 'eyeR': R(-14 * w + 10 * k, 0, 0), 'jawL': R(0, -30 * w - 10 * k, 0), 'jawR': R(0, 30 * w + 10 * k, 0)}
        for nm, sx in (('L', 1), ('R', -1)):
            p['arm' + nm] = R(-46 * w + 10 * k, 0, sx * 28 * w - sx * 16 * k); p['fore' + nm] = R(-22 * w + 6 * k, 0, sx * 20 * w - sx * 26 * k); p['pin' + nm] = R(48 * (w + k) * (1 - sh), 0, 0)
        for nm, sx, i, d in LEGS:
            if i == 0:
                p['@' + nm] = T(0.05 * sx * w, 0.02 * w - 0.3 * k, 0.42 * w)
        q = ik(p); q['spkL'] = P(rot=(0, 90 * fl, 0), s=0.01 + 1.1 * fl); q['spkR'] = P(rot=(0, -90 * fl, 0), s=0.01 + 0.9 * fl)
        return q
    m.clip('attack', 0.62, attack, False)

    def hit(t):
        k = bump(t, 0.0, 0.2, 1.0)
        return ik({'body': T(0, 0.12 * k, -0.18 * k, -10 * k, 8 * k, 9 * k), 'abd': R(24 * k, 0, 12 * k), 'head': R(-14 * k, 10 * k, 0), 'eyeL': R(26 * k, 22 * k, 0), 'eyeR': R(30 * k, -22 * k, 0), 'armL': R(-30 * k, 0, 24 * k), 'armR': R(-30 * k, 0, -24 * k)})
    m.clip('hit', 0.36, hit, False)

    # waiting: head up against the roof, claws round the root, legs folded down along the tail, a very slow turn
    UP = 3.35; AR = {}; ROOT = T(0, 0, UP + 0.42 - 0.2, 0, 0, 0, 1 / PL)
    for nm, sx in (('L', 1), ('R', -1)):
        a, f = m.bones['fore' + nm][0] - m.bones['arm' + nm][0], m.bones['pin' + nm][0] - m.bones['fore' + nm][0]
        e1, M1 = turnto(a, (sx * 0.12, -1, 0.1)); e2, _ = turnto(f, M1.transposed() @ V((-sx * 0.3, -1, 0.0))); AR['arm' + nm] = R(*e1); AR['fore' + nm] = R(*e2)

    def hung(t, k=0.0, z=UP, rx=-90.0, spin=180.0, y=0.0):
        """k = 0 folded, 1 standing; the feet go from the tail to where they stand."""
        S_ = Matrix.Rotation(rad(spin), 3, 'Z')
        p = {'crest': P(s=0.3 + 0.7 * k), 'body': T(0, y, z - BZ, rx, 0, spin), 'abd': R(-34.8 * (1 - k), 0, 0), 'head': R(14 * (1 - k), 0, 0), 'plug': ROOT, 'spkL': P(s=0.01), 'spkR': P(s=0.01)}
        for b_, e in AR.items():
            p[b_] = [x * (1 - k) if j < 6 else x for j, x in enumerate(e)]
        for nm, sx, i, d in LEGS:
            an, bend = REST[nm]; th = rad((-62, -14, 34)[i]); o = V((sx * math.cos(th), math.sin(th), 0)); tw = 0.035 * bump(t, 0.3 + 0.1 * i, 0.34 + 0.1 * i, 0.4 + 0.1 * i) * (sx > 0)
            g_ = S_ @ (o * (0.085 + tw)) + V((0, y, z - 1.42 - d.y * 0.2 - 0.03 * i)); g_ = g_.lerp(an, k)
            pole = V((o.x, -0.35, o.y)).lerp(bend, k); pose = dict(p); pose['@' + nm] = T(*(g_ - an)); pose['@pole'] = T(*pole); p = legs(m, pose, sides=[nm])
        return p
    m.clip('wait', 3.6, lambda t: merge(hung(t, spin=180 + 7 * sn(t)), {'eyeL': R(118 - 118 * bump(t, 0.55, 0.62, 0.8), 0, 0), 'eyeR': R(118, 0, 0)}), True)

    def drop(t):              # lets go, turns over like a cat, lands on all six
        f = min(1.0, t / 0.56); a = seg(t, 0.3, 0.56); la = bump(t, 0.54, 0.64, 0.97)      # out of its sheath first, then the legs
        p = hung(0, k=a, z=UP + (BZ - UP) * f * f - 0.27 * la, rx=-90 + 90 * a, spin=180 * (1 - a)); p['plug'] = T(0, 0, ROOT[2], 0, 0, 0, max(0.01, ROOT[6] * (1 - seg(t, 0.62, 0.98))))
        return merge(p, {'head': R(-16 * la, 0, 0), 'abd': R(-22 * la, 0, 0), 'armL': R(-24 * la, 0, 26 * la), 'armR': R(-24 * la, 0, -26 * la), 'pinL': R(30 * la, 0, 0), 'pinR': R(30 * la, 0, 0), 'jawL': R(0, -26 * la, 0), 'jawR': R(0, 26 * la, 0)})
    m.clip('drop', 0.8, drop, False)

    def death(t):             # rolls over and folds like a clothes airer; the tail rings on the floor
        up = bump(t, 0.0, 0.14, 0.34); a = seg(t, 0.1, 0.42); c = seg(t, 0.3, 0.6); bo = bump(t, 0.42, 0.5, 0.6)
        p = {'body': T(0, 0, 0.3 * up - 0.2 * a + 0.05 * bo, 0, 166 * a, 16 * a), 'abd': R(34 * a - 6 * bo, 0, 10 * a), 'head': R(20 * a, 0, 14 * a), 'eyeL': R(30 * a, 0, 0), 'eyeR': R(10 * a, 30 * a, 0), 'lidL': R(38 * seg(t, 0.55, 0.9), 0, 0), 'lidR': R(30 * seg(t, 0.45, 0.8), 0, 0), 'armL': R(-30 * c, 0, 40 * c), 'armR': R(-20 * c, 0, -50 * c), 'pinL': R(30 * c, 0, 0)}
        p = legs(m, merge(p, hide), sides=NM) if a < 1e-6 else merge(p, hide)
        for nm, sx, i, d in LEGS:
            q = d.cross(Z); tw = bump(t, 0.72, 0.78, 0.88) * (nm == 'R1') + 0.05 * sn(t * 9, i * 0.3) * (1 - c) * a
            for bn, ang in (('leg' + nm, -58 * c * (1 - 0.6 * tw)), ('shin' + nm, 20 * a * (1 - c) - 74 * c * (1 - tw)), ('foot' + nm, -20 * c)):
                p[bn] = R(*_eul(Matrix.Rotation(rad(ang), 3, q)))
        return p
    m.clip('death', 1.2, death, False)

