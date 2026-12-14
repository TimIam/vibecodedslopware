# The Endgame is 3D, real look: the nine hero classes (docs/SPEC-REAL.md, assets-real/README-heroes.md).
#
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background --factory-startup \
#       --python the-endgame-is-3d/blender-real/heroes.py [-- warrior mage ... [--shots <dir>] [--poses] [--noexport]]
#
# Writes the-endgame-is-3d/assets-real/hero_<class>.glb, one per class: the toon heroes' contract (armature hero_rig,
# the same ten bones and nine clips, see assets/README-heroes.md) on new bodies: about six heads tall, adult anatomy,
# smooth skinning, layered gear. The rig, the clips and the mesh kit are in heroes_kit.py.
# --shots <dir> also renders look-dev stills of each class there (and, with --poses, a key pose of every clip).

import bpy, bmesh, math, os, sys
from mathutils import Matrix, Vector, Euler

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from heroes_kit import *   # noqa: E402,F401

# class colours, exactly the 2D game's PAL entries: `cloth_main` is authored at these
CLASS_COL = {
    'warrior': '#a9b4c2', 'priest': '#f2efe2', 'druid': '#e8892e', 'rogue': '#e8d23a', 'berserker': '#d8473a',
    'paladin': '#ee8fbf', 'mage': '#5b8cff', 'warlock': '#a463e0', 'hunter': '#58b84a',
}
BASE = {
    'skin': '#cf9c78', 'sclera': '#d8d2c6', 'eye': '#2b1d16', 'hair': '#4a3020',
    'leather': '#6a4a30', 'leather_dark': '#3d2b1f', 'leather_grip': '#2f2219', 'belt': '#4f3523', 'strap': '#5a3d28',
    'boots': '#4a3323', 'metal': '#a9b0b9', 'metal_dark': '#666c75', 'metal_mail': '#757b84', 'blade': '#c2c7cd',
    'gold': '#c8a04c', 'wood': '#70502f', 'staff': '#5c4129', 'fur': '#6f553a', 'fur_light': '#a8957a',
    'horn': '#cbbd9b', 'bone': '#d6ccb2', 'leaf': '#5d8a3c', 'leaf_dark': '#3f6a2e', 'cloth_dark': '#3b3531',
    'cloth_under': '#9a8c74', 'rope': '#a08a5c', 'feather': '#e2dccb', 'shadow_visor': '#15120f',
    'painted_shield': '#8794a6', 'painted_trim': '#9e3b30', 'hair_crest': '#a8372d', 'paint_war': '#a3382c',
}
PAL = {   # per class: what differs from BASE
    'warrior': {'cloth_trim': '#a8372d', 'cloth_dark': '#4a4d55'},
    'priest': {'cloth_trim': '#c9a24e', 'skin': '#d0a07e', 'hair': '#9a968c', 'cloth_under': '#d8cfb8', 'staff': '#8a6a3c'},
    'druid': {'cloth_trim': '#7a4a22', 'skin': '#c4906a', 'hair': '#5a3d26', 'cloth_dark': '#4a3b2a', 'fur': '#7a6042'},
    'rogue': {'cloth_trim': '#2e2a27', 'skin': '#cf9e7c', 'hair': '#2c2019', 'cloth_dark': '#2f2b29',
              'leather': '#4b3626', 'leather_dark': '#2d221b'},
    'berserker': {'cloth_trim': '#3d2a22', 'skin': '#cf9772', 'hair': '#a23a1c', 'fur': '#7a5c40'},
    'paladin': {'cloth_trim': '#d0aa55', 'skin': '#d6a680', 'hair': '#dcc48a', 'cloth_dark': '#5d5560',
                'metal': '#aeb4bd'},
    'mage': {'cloth_trim': '#cfd8ee', 'skin': '#cfa184', 'hair': '#b9b6ae', 'cloth_under': '#8fa0c8',
             'cloth_dark': '#2f3f78'},
    'warlock': {'cloth_trim': '#6a3fa0', 'skin': '#b7a497', 'hair': '#231a1e', 'cloth_dark': '#2a2030',
                'staff': '#3a2c2a', 'horn': '#8f8468', 'cloth_under': '#3a2a48'},
    'hunter': {'cloth_trim': '#a65a32', 'skin': '#c9946c', 'hair': '#4f3522', 'cloth_dark': '#3c4a30',
               'feather': '#c9522f', 'cloth_under': '#a89878'},
}
GLOW = {'glow_frost': ('#9fe2ff', 2.2), 'glow_shadow': ('#c27bff', 2.2), 'glow_holy': ('#fff0a8', 2.0),
        'glow_nature': ('#c8f07a', 2.0)}
SCALE = {'warrior': 1.08}   # the tank is a touch bigger, as in 2D and in the toon look
BUILDS = {
    'warrior': Build(1.06, 1.05, 1.1), 'priest': Build(0.93, 0.95, 0.9), 'druid': Build(1.0, 1.0, 1.0),
    'rogue': Build(0.95, 0.94, 0.92), 'berserker': Build(1.1, 1.08, 1.2), 'paladin': Build(1.03, 1.02, 1.05),
    'mage': Build(0.92, 0.95, 0.9), 'warlock': Build(0.94, 0.95, 0.9), 'hunter': Build(0.97, 0.96, 0.95),
}
LIE = {'warrior': 0.7, 'paladin': 0.72, 'berserker': 0.64, 'hunter': 0.62}


def shade(hexc, k):
    h = hexc.lstrip('#')
    c = [int(h[i:i + 2], 16) for i in (0, 2, 4)]
    kk = (k, k, k) if isinstance(k, (int, float)) else k
    return '#%02x%02x%02x' % tuple(max(0, min(255, int(c[i] * kk[i]))) for i in range(3))


def colors_for(cls):
    c = dict(BASE)
    c.update(PAL.get(cls, {}))
    c['cloth_main'] = CLASS_COL[cls]
    c['skin_lip'] = shade(c['skin'], (0.82, 0.62, 0.6))
    return c


# ------------------------------------------------------------------------------------------------ gear

def belt(B, o, z=3.62, h=0.22, grow=0.08, mat='belt', buckle='gold', n=16):
    torso_shell(B, o, z - h / 2, z + h / 2, grow, mat, n=n, zs=[z - h / 2, z + h / 2], lip=0.04)
    if buckle:
        p = torso_pt(o, z, 0, grow)
        B.box(p + V((0.02, 0, 0)), (0.07, 0.34, h + 0.12), buckle, W_body, bevel=0.025)
        B.box(p + V((0.045, 0, 0)), (0.05, 0.18, h - 0.04), 'leather_dark', W_body)


def pouch(B, o, a, z, mat='leather', k=1.0, grow=0.1):
    p, n = torso_pt(o, z, a, grow), torso_n(o, z, a)
    rz = math.degrees(math.atan2(n.y, n.x))
    B.box(p + n * 0.1 * k + V((0, 0, -0.06 * k)), (0.22 * k, 0.3 * k, 0.36 * k), mat, W_body, rot=(0, 0, rz), bevel=0.05 * k)
    B.box(p + n * 0.13 * k + V((0, 0, 0.08 * k)), (0.2 * k, 0.33 * k, 0.16 * k), mat, W_body, rot=(0, 0, rz), bevel=0.04 * k,
          tint=0.8)
    B.sphere(p + n * 0.24 * k + V((0, 0, 0.02 * k)), 0.03 * k, 'gold', W_body, seg=(5, 3))


def baldric(B, o, a0, z0, a1, z1, width=0.2, mat='strap', grow=0.085, n=9, thick=0.045, w=W_body, **kw):
    pts = [torso_pt(o, mix(z0, z1, i / (n - 1)), mix(a0, a1, i / (n - 1)), grow) for i in range(n)]
    nrm = [torso_n(o, mix(z0, z1, i / (n - 1)), mix(a0, a1, i / (n - 1))) for i in range(n)]
    B.ribbon(pts, nrm, width, thick, mat, w, **kw)


def drape_pt(o, z, a, grow, flare, u, ripple=0.0, zref=3.18):
    """A point of cloth hanging round the body: on the torso above the hips, falling from the hips below them."""
    p = torso_pt(o, max(z, zref), a, grow)
    d = V((p.x, p.y, 0))
    L = d.length
    d /= L
    q = d * (L + flare * u + ripple)
    q.z = z
    return q


def skirt(B, o, z_top, z_bot, mat, grow=0.08, flare=0.35, folds=7, amp=0.05, n=24, rows=6, w=None, thick=0.05,
          phase=0.0, ragged=0.0, **kw):
    """Cloth all round, waist to hem, with folds that deepen toward the hem and a hem with thickness."""
    def ring(z, g, u, last=False):
        r = []
        for i in range(n):
            a = 2 * pi * i / n
            p = drape_pt(o, z, a, g, flare, u ** 0.9, amp * u * math.cos(folds * a + phase))
            if last and ragged:
                p.z -= ragged * (0.5 + 0.5 * math.sin(i * 2.4 + phase * 3)) * (1 if i % 2 else 0.3)
            r.append(p)
        return r
    zs = [mix(z_top, z_bot, (i / (rows - 1))) for i in range(rows)]
    us = [i / (rows - 1) for i in range(rows)]
    outer = [ring(z, grow, u, i == rows - 1) for i, (z, u) in enumerate(zip(zs, us))]
    inner = [ring(z, grow - thick, u, i == 0) for i, (z, u) in enumerate(zip(reversed(zs), reversed(us)))]
    return B.loft(outer + inner[:max(2, rows // 2)], mat, w or W_skirt(z_top), caps=(False, False), **kw)


def panel(B, o, ac, aw, z_top, z_bot, mat, grow=0.1, flare=0.1, cols=5, rows=7, thick=0.05, taper=0.0, w=None,
          folds=0, amp=0.0, phase=0.0, point=0.0, zref=3.18, ragged=0.0, span=None, **kw):
    """A hanging panel of cloth (a tabard, a cape): centred at angle ac (0 front, pi back), half-angle aw.
    span: (top, bottom) of the cloth this one is a border on, so it flares and folds with it."""
    grid = []
    for r in range(rows):
        u = r / (rows - 1)
        z = mix(z_top, z_bot, u)
        row = []
        for c in range(cols):
            v = c / (cols - 1) * 2 - 1
            a = ac + v * aw * (1 - taper * u)
            uu = u if span is None else clamp((span[0] - z) / (span[0] - span[1]))
            rip = amp * uu * math.cos(folds * a + phase) if folds else 0.0
            p = drape_pt(o, z, a, grow, flare, uu ** 0.9, rip, zref=zref)
            if r == rows - 1:
                p.z -= point * (1 - abs(v)) + ragged * (0.5 + 0.5 * math.sin(c * 2.3 + phase)) * (c % 2)
            row.append(p)
        grid.append(row)
    return B.sheet(grid, thick, mat, w or W_skirt(min(z_top, 3.6)), **kw)


def tufts(B, o, z, a0, a1, n, mat, w, grow=0.1, length=0.5, width=0.2, down=0.9, bend=0.3, jitter=0.25, flat=0.45, **kw):
    """A row of fur tufts round the torso between angles a0 and a1, hanging out and down."""
    for i in range(n):
        a = mix(a0, a1, (i + 0.5) / n) + (B.rnd.random() - 0.5) * jitter * (a1 - a0) / n
        p, nn = torso_pt(o, z + (B.rnd.random() - 0.5) * 0.08, a, grow), torso_n(o, z, a)
        d = nn + V((0, 0, -down))
        B.leaf(p - nn * 0.05, d, length * (0.8 + 0.4 * B.rnd.random()), width, mat, w, flat=flat, bend=bend, **kw)


def ring_tube(B, c, rot, rx, ry, z, r, mat, w, seg=14, sub=6, **kw):
    B.push(c, rot)
    B.tube([(rx * math.cos(2 * pi * k / seg), ry * math.sin(2 * pi * k / seg), z) for k in range(seg)], r, mat, w, seg=sub,
           loop=True, **kw)
    B.pop()


def pauldron(B, s, mat='metal', k=1.0, lames=2, rim=None, arm_w=0.45):
    """Overlapping shoulder plates: a dome over the shoulder and lames down the upper arm."""
    c = V((0, 1.14 * s, 5.0))
    wd = W_pauldron(s, arm_w)
    B.sphere(c, (0.52 * k, 0.56 * k, 0.42 * k), mat, wd, seg=(10, 6), rot=(-22 * s, 0, 0),
             cut=lambda v: v.z < -0.12, thick=0.1)
    if rim:
        ring_tube(B, c, (-22 * s, 0, 0), 0.52 * k, 0.56 * k, -0.07 * k, 0.045 * k, rim, wd, seg=10, sub=4)
    for i in range(lames):
        cc = c + V((0, (0.2 + 0.09 * i) * s, -0.24 - 0.2 * i)) * k
        wl = W_pauldron(s, 0.8)
        B.sphere(cc, ((0.46 - 0.035 * i) * k, (0.42 - 0.035 * i) * k, 0.34 * k), mat, wl, seg=(10, 6), rot=(-34 * s, 0, 0),
                 cut=lambda v: v.z < -0.25 or v.z > 0.72, thick=0.1)


def hood(B, mat, stations, thick=0.06, cols=11, spread=140, w='head', **kw):
    """A hood as arches over the head, front rim to nape: stations = [(x, zc, ry, rz)] from the head's centre."""
    grid = []
    for x, zc, ry, rz in stations:
        row = []
        for c in range(cols):
            th = math.radians(mix(-spread, spread, c / (cols - 1)))
            row.append(V((HC.x + x, ry * math.sin(th), HC.z + zc + rz * math.cos(th))))
        grid.append(row)
    return B.sheet(grid, thick, mat, w, **kw)


def w_mantle(p):
    """Cloth lying on the shoulders: the chest, and some of the arm where it hangs over one."""
    k = sstep(0.8, 1.35, abs(p.y)) * 0.45 * sstep(5.25, 4.7, p.z)
    d = {b: x * (1 - k) for b, x in W_body(p).items()}
    d['arm_L' if p.y > 0 else 'arm_R'] = k
    return d


def mantle(B, mat, rows, seg=18, scallop=0.0, dip=0.0, edge=None, edge_r=0.04, **kw):
    """A cape over the shoulders, neck to its edge: rows = [(z, rx, ry, cx)], the last one turned under.
    scallop: a wavy edge; dip: the edge hangs lower at the front and back (a chasuble)."""
    rings = []
    zl = rows[-2][0]
    for j, (z, rx, ry, cx) in enumerate(rows):
        low = j >= len(rows) - 2
        r = []
        for i in range(seg):
            a = 2 * pi * i / seg
            dz = (scallop * math.cos(seg / 2 * a) - dip * abs(math.cos(a)) ** 1.5) if low else \
                (-dip * 0.5 * abs(math.cos(a)) ** 1.5 if z < zl + 0.45 else 0.0)
            r.append(V((cx + rx * spow(math.cos(a), 0.85), ry * spow(math.sin(a), 0.85), z + dz)))
        rings.append(r)
    B.loft(rings, mat, w_mantle, **kw)
    if edge:
        B.tube(rings[-2], edge_r, edge, w_mantle, seg=5, loop=True)
    return rings


def cowl(B, mat, k=1.0, drop=0.0, **kw):
    """A hood's collar lying on the shoulders."""
    return mantle(B, mat, [(5.42, 0.38, 0.42, -0.04), (5.38, 0.5, 0.76, -0.03), (5.35, 0.62, 1.14, -0.02),
                           (5.16, 0.72 * k, 1.5 * k, 0.0), (4.86 - drop, 0.8 * k, 1.62 * k, 0.0),
                           (4.7 - drop, 0.82 * k, 1.66 * k, 0.0), (4.66 - drop, 0.76 * k, 1.58 * k, 0.0)], seg=16, **kw)


def frame_from(origin, z, x):
    z = V(z).normalized()
    x = V(x)
    x = (x - z * x.dot(z)).normalized()
    y = z.cross(x)
    m = Matrix.Identity(4)
    for i in range(3):
        m[i][0], m[i][1], m[i][2], m[i][3] = x[i], y[i], z[i], origin[i]
    return m


def beard(B, mat='hair', length=0.6, width=0.27, full=True, mous=True):
    z = HC.z
    if full:
        B.sphere((HC.x + 0.1, 0, z - 0.5), (0.3, 0.335, 0.22), mat, 'head', seg=(10, 6), jit=0)
        for s in (1, -1):   # up the jaw to the ear
            B.sphere((HC.x + 0.02, 0.33 * s, z - 0.33), (0.17, 0.09, 0.2), mat, 'head', seg=(8, 5), rot=(0, 25, 0), jit=0)
    fx = face_x(0, -0.55)
    if length > 0:
        B.tube([(fx - 0.06, 0, z - 0.5), (fx - 0.02, 0, z - 0.66), (fx - 0.04, 0, z - 0.66 - length * 0.5),
                (fx - 0.07, 0, z - 0.66 - length)],
               [(width, 0.12), (width * 0.95, 0.15), (width * 0.62, 0.11), (0, 0)], mat, 'head', seg=8, up=(0, 1, 0), jit=0)
    if mous:
        for s in (1, -1):
            x0 = face_x(0.03 * s, -0.33)
            B.tube([(x0 + 0.01, 0.02 * s, z - 0.335), (face_x(0.13 * s, -0.37) + 0.015, 0.13 * s, z - 0.37),
                    (face_x(0.21 * s, -0.47) + 0.0, 0.21 * s, z - 0.47)], [0.045, 0.045, 0.02], mat, 'head', seg=5, jit=0)


def w_hair(p):
    k = sstep(HC.z - 0.35, HC.z - 1.0, p.z) * 0.5
    return {'head': 1 - k, 'chest': k}


def locks(B, mat, pts_list, r=0.1, w=w_hair, flat=0.6, tip=0.75):
    for pts in pts_list:
        n = len(pts)
        B.tube([HC + V(p) for p in pts], [r * (1 - tip * (i / (n - 1)) ** 2) for i in range(n)], mat, w, seg=5, flat=flat,
               jit=0.1)


def hair_back(B, mat='hair', length=1.0, width=0.4):
    """Long hair down the back of the neck, as one tapering fall."""
    B.tube([HC + V(p) for p in ((-0.4, 0, 0.12), (-0.56, 0, -0.2), (-0.6, 0, -0.2 - length * 0.5), (-0.54, 0, -0.2 - length))],
           [(width * 0.9, 0.14), (width, 0.16), (width * 0.85, 0.12), (width * 0.35, 0.04)], mat, w_hair, seg=8, up=(0, 1, 0),
           jit=0.06, power=2.6)


def helm_band(B, z, grow, r, mat, n=14):
    B.tube(head_ring(z, grow, n), r, mat, 'head', seg=5, loop=True)


# ------------------------------------------------------------------------------------------------ weapons

def sword(B, bone, blade=3.0, w=0.2):
    B.tube([(0, 0, -0.36), (0, 0, 0.34)], 0.075, 'leather_grip', bone, seg=6)
    B.sphere((0, 0, -0.46), (0.13, 0.13, 0.15), 'gold', bone, seg=(8, 5))
    B.box((0, 0, 0.38), (1.0, 0.15, 0.13), 'gold', bone, bevel=0.04)
    z0 = 0.44
    B.blade([(z0, w), (z0 + blade * 0.12, w * 0.95), (z0 + blade * 0.84, w * 0.7), (z0 + blade, 0)], 0.1, 'blade', bone)
    B.box((0, 0, z0 + blade * 0.3), (0.09, 0.115, blade * 0.56), 'metal_dark', bone)   # the fuller


def round_shield(B, bone, R=1.25):
    """Faces local +Z. Painted quarters, a steel rim with rivets, a boss."""
    prof = [(0.06, 0.2), (0.45, 0.17), (0.85, 0.09), (R - 0.04, 0.0)]
    for q in range(4):
        a0 = q * pi / 2 + pi / 4
        rings = []
        for r, zt in prof:
            arc = [a0 + (pi / 2) * i / 4 for i in range(5)]
            rings.append([V((r * math.cos(a), r * math.sin(a), zt)) for a in arc] +
                         [V((r * math.cos(a), r * math.sin(a), zt - 0.1)) for a in reversed(arc)])
        B.loft(rings, 'painted_shield' if q % 2 == 0 else 'painted_trim', bone)
    B.tube([(R * math.cos(2 * pi * k / 16), R * math.sin(2 * pi * k / 16), -0.04) for k in range(16)], (0.09, 0.1), 'metal', bone,
           seg=5, loop=True)
    B.lathe([(0.0, 0.42), (0.16, 0.39), (0.3, 0.28), (0.36, 0.18), (0.44, 0.16), (0.44, 0.1)], 'metal', bone, seg=8,
            caps=(False, True))
    for k in range(8):
        a = 2 * pi * (k + 0.5) / 8
        B.sphere((1.02 * math.cos(a), 1.02 * math.sin(a), 0.07), 0.055, 'metal', bone, seg=(5, 3))
    B.box((0, 0, -0.16), (0.9, 0.16, 0.06), 'strap', bone)   # the back: an arm strap


def dagger(B, bone, blade=1.3):
    B.tube([(0, 0, -0.3), (0, 0, 0.26)], 0.07, 'leather_grip', bone, seg=6)
    B.sphere((0, 0, -0.36), (0.1, 0.1, 0.1), 'metal_dark', bone, seg=(6, 4))
    B.box((0, 0, 0.3), (0.52, 0.13, 0.1), 'metal_dark', bone, bevel=0.03)
    B.blade([(0.35, 0.15), (0.35 + blade * 0.5, 0.13), (0.35 + blade, 0)], 0.075, 'blade', bone)


def axe(B, bone):
    B.tube([(0, 0, -0.75), (0.0, 0, 0.5), (0.03, 0, 1.4), (0.0, 0, 2.2)], [0.075, 0.07, 0.07, 0.08], 'wood', bone, seg=6)
    B.tube([(0, 0, -0.3), (0, 0, 0.3)], 0.085, 'leather_grip', bone, seg=6)
    B.sphere((0, 0, -0.78), (0.11, 0.11, 0.09), 'metal_dark', bone, seg=(6, 4))
    # a broad bearded blade forward of the haft (+X), thin at the cutting edge; a spike behind
    out = [(0.0, 1.55), (0.3, 1.5), (0.62, 1.2), (0.95, 1.05), (1.2, 1.3), (1.28, 1.72), (1.2, 2.14), (0.95, 2.4),
           (0.6, 2.2), (0.3, 2.08), (0.0, 2.1)]
    th = [0.2, 0.17, 0.12, 0.03, 0.02, 0.02, 0.02, 0.03, 0.12, 0.17, 0.2]
    B.slab(out, th, 'blade', bone)
    B.slab([(-0.06, 1.62), (-0.06, 2.04), (-0.5, 1.83)], [0.16, 0.16, 0.02], 'blade', bone)
    B.box((0.0, 0, 1.83), (0.26, 0.24, 0.6), 'metal_dark', bone, bevel=0.04)     # the eye of the head
    for zz in (0.7, 0.9):
        B.tube([(0.01, 0, zz), (0.01, 0, zz + 0.1)], 0.085, 'strap', bone, seg=6)


def hammer(B, bone):
    B.tube([(0, 0, -1.5), (0, 0, 0.5), (0, 0, 3.1)], [0.085, 0.085, 0.095], 'wood', bone, seg=7)
    for zz in (-0.3, -0.1, 0.1, 0.3):
        B.tube([(0, 0, zz - 0.08), (0, 0, zz + 0.08)], 0.1, 'leather_grip', bone, seg=7)
    B.lathe([(0, -1.68), (0.14, -1.62), (0.16, -1.52), (0.1, -1.44)], 'gold', bone, seg=8, caps=(False, True))
    hz = 3.1
    B.box((0, 0, hz), (1.25, 0.8, 0.86), 'metal', bone, bevel=0.1)
    for sx in (1, -1):
        B.box((0.74 * sx, 0, hz), (0.32, 0.98, 1.04), 'metal', bone, bevel=0.1)      # the striking faces
        B.box((0.46 * sx, 0, hz), (0.14, 0.9, 0.96), 'gold', bone, bevel=0.03)       # gilt bands
    B.box((0, 0, hz), (0.34, 0.9, 0.5), 'gold', bone, bevel=0.06)
    for sy in (1, -1):
        B.sphere((0, 0.46 * sy, hz), (0.14, 0.06, 0.14), 'glow_holy', bone, seg=(8, 5))
    B.lathe([(0.2, hz + 0.43), (0.16, hz + 0.55), (0.0, hz + 0.86)], 'gold', bone, seg=6, caps=(True, False))
    B.lathe([(0.15, 2.5), (0.19, 2.6), (0.15, 2.7)], 'gold', bone, seg=8)


def staff_shaft(B, bone, down, up, r=0.085, gnarl=0.0, mat='staff', n=9):
    pts, rad = [], []
    for i in range(n):
        t = i / (n - 1)
        z = mix(-down, up, t)
        k = sstep(0.0, 0.25, abs(z))            # straight through the fist
        pts.append((gnarl * k * math.sin(t * 9.0 + 1.0), gnarl * k * 0.7 * math.cos(t * 7.0), z))
        rad.append(r * (0.85 + 0.3 * t) * (1 + gnarl * k * 1.5 * math.sin(t * 23)))
    B.tube(pts, rad, mat, bone, seg=7)
    return V(pts[-1])


def staff_in_hand(B, base, up, **kw):
    """The right fist and a staff planted on the ground (upright in the idle pose). Leaves the staff's frame pushed;
    returns its top."""
    f = grip_frame(-1, base, rot=(0, 0, 0))
    fist(B, -1, f)
    gz = (hand_xf(-1, base) @ V((GRIP.x, -GRIP.y, GRIP.z))).z
    B.push_m(f)
    return staff_shaft(B, 'hand_R', gz + LEG_UP - 0.02, up, **kw)


def bow(B, bone, half=2.5):
    """Along local Z, the grip at the origin, the belly toward +X (away from the string)."""
    angs = [math.radians(a) for a in (-90, -70, -50, -30, -12, 0, 12, 30, 50, 70, 90)]
    arc = [V((0.75 * (math.cos(t) - 1), 0, half * math.sin(t))) for t in angs]
    arc[0] += V((0.16, 0, 0))     # recurved tips
    arc[-1] += V((0.16, 0, 0))
    rad = [(0.03, 0.05), (0.05, 0.08), (0.06, 0.1), (0.07, 0.11), (0.08, 0.1), (0.09, 0.09), (0.08, 0.1), (0.07, 0.11),
           (0.06, 0.1), (0.05, 0.08), (0.03, 0.05)]
    B.tube(arc, rad, 'wood', bone, seg=6, up=(1, 0, 0))
    B.tube([(0, 0, -0.28), (0, 0, 0.28)], 0.1, 'leather_grip', bone, seg=6)
    B.tube([arc[0], arc[-1]], 0.016, 'rope', bone, seg=4)
    for p in (arc[0], arc[-1]):
        B.sphere(p, 0.05, 'horn', bone, seg=(5, 3))


# ------------------------------------------------------------------------------------------------ the classes

def build_warrior(B, o, base):
    """Full plate over mail, a crested closed helm, a steel-grey tabard, a big round shield and a broadsword."""
    for s in (1, -1):
        leg_tube(B, o, s, 0, 2.0, 0.02, 'metal_mail', seg=8)
        leg_tube(B, o, s, 0.2, 0.86, 0.09, 'metal', seg=8)                            # cuisse
        kp = leg_P(s, 1.0)
        B.sphere(kp + V((0.12, 0, 0.0)), (0.3, 0.3, 0.3), 'metal', W_leg(s), seg=(8, 5))   # knee cop
        leg_tube(B, o, s, 1.14, 1.9, 0.085, 'metal', seg=8)                           # greave
        boot(B, o, s, mat='metal', sole='metal_dark', top=1.8, grow=0.09)
        arm_tube(B, o, s, 0, 2.05, 0.03, 'metal_mail', seg=8)
        arm_tube(B, o, s, 0.38, 0.86, 0.07, 'metal', seg=8)                           # rerebrace
        B.sphere(arm_P(s, 1.0) + V((-0.06, 0.03 * s, 0)), (0.3, 0.29, 0.3), 'metal', W_arm(s), seg=(8, 5))   # couter
        arm_tube(B, o, s, 1.14, 2.0, 0.07, 'metal', seg=8, flare=lambda t: 0.06 * max(0, t - 1.7) / 0.3)   # vambrace
        pauldron(B, s, 'metal', k=1.16, lames=2, rim='metal_dark')
        # tassets over the thighs
        B.box((0.3, 0.5 * s, 2.72), (0.12, 0.5, 0.62), 'metal', {'hips': 0.6, 'leg_L' if s > 0 else 'leg_R': 0.4},
              rot=(0, -8, 30 * s), bevel=0.05)
    skirt(B, o, 3.5, 2.5, 'metal_mail', grow=0.07, flare=0.1, folds=0, amp=0, n=14, rows=4)
    torso_shell(B, o, 3.72, 5.1, 0.1, 'metal', n=14)                                  # cuirass
    torso_shell(B, o, 3.36, 3.76, 0.125, 'metal', zs=[3.36, 3.56, 3.76], n=14)        # fauld, two lames
    torso_shell(B, o, 3.06, 3.44, 0.15, 'metal', zs=[3.06, 3.25, 3.44], n=14)
    torso_shell(B, o, 5.0, 5.34, 0.08, 'metal', n=12)                                 # gorget
    # the tabard, front and back, belted
    for ac, aw in ((0, 0.5), (pi, 0.55)):
        panel(B, o, ac, aw, 4.9, 2.3, 'cloth_main', grow=0.185, flare=0.1, cols=5, rows=8, folds=10, amp=0.025, point=0.22)
        panel(B, o, ac, aw, 2.62, 2.42, 'cloth_trim', grow=0.2, flare=0.1, cols=5, rows=2, thick=0.03, point=0.2, folds=10,
              amp=0.025, span=(4.9, 2.3))
    belt(B, o, 3.62, 0.24, 0.225, 'belt', 'gold', n=14)
    pouch(B, o, -1.25, 3.48, 'leather', grow=0.24)
    # the helm: closed, a dark sight, a brow band, a comb with a horsehair crest
    rings = [head_ring(z, 0.1 if z > -0.5 else 0.12) for z in (-0.72, -0.6, -0.46, -0.3, -0.14, 0.0, 0.14, 0.3, 0.42, 0.52, 0.585)]
    B.loft(rings + [[V((HC.x - 0.02, 0, HC.z + HEAD_TOP + 0.1))]], 'metal', 'head')
    ys = [-0.36, -0.24, -0.12, 0, 0.12, 0.24, 0.36]
    B.ribbon([(face_x(y, 0.02, 0.1) + 0.012, y, HC.z + 0.02) for y in ys], [(1, y * 1.6, 0) for y in ys], 0.085, 0.03,
             'shadow_visor', 'head')
    zs = [0.12, -0.06, -0.24, -0.42, -0.58]
    B.ribbon([(face_x(0, z, 0.1) + 0.02, 0, HC.z + z) for z in zs], (1, 0, 0), 0.07, 0.06, 'metal', 'head')   # the prow
    for y in (-0.14, 0.14):
        for z in (-0.2, -0.32):
            B.box((face_x(y, z, 0.1) + 0.005, y, HC.z + z), (0.03, 0.035, 0.035), 'shadow_visor', 'head')   # breaths
    helm_band(B, 0.19, 0.125, 0.04, 'gold')
    comb = [(0.5, 0.42), (0.36, 0.62), (0.12, 0.72), (-0.15, 0.72), (-0.4, 0.58), (-0.58, 0.3), (-0.62, 0.0)]
    B.ribbon([(HC.x + x, 0, HC.z + z) for x, z in comb], [(x, 0, z + 0.2) for x, z in comb], 0.09, 0.12, 'metal', 'head')
    for i in range(10):
        t = i / 9
        a = mix(0.5, 2.9, t)
        p = V((HC.x - 0.05 + 0.6 * math.cos(a), 0, HC.z + 0.12 + 0.62 * math.sin(a)))
        d = V((math.cos(a) * 0.55 - 0.55, 0, math.sin(a) * 0.9 + 0.25))
        B.leaf(p, d, 0.66 + 0.24 * math.sin(t * pi), 0.19, 'hair_crest', 'head', flat=0.8, bend=0.05, seg=5, jit=0.12)
    # sword in the right hand, shield on the left forearm
    f = grip_frame(-1, base, rot=(6, 38, 0))
    fist(B, -1, f, 'metal', 1.12)
    B.push_m(f)
    sword(B, 'hand_R')
    B.pop()
    fist(B, 1, grip_frame(1, base, rot=(0, 90, 0)), 'metal', 1.12)
    c, nn, fa = shield_frame(base)
    B.push_m(hand_xf(1, base).inverted() @ frame_from(c, nn, fa))
    round_shield(B, 'hand_L')
    B.pop()


def build_paladin(B, o, base):
    """Ornate gilt plate, a long pink tabard and cape, fair hair under a circlet, a great war hammer."""
    head(B, o, stern=0.3, nose=0.95)
    neck(B, o)
    hair_cap(B, 'hair', line=-0.02)
    hair_back(B, 'hair', 0.75, 0.42)
    locks(B, 'hair', [[(-0.12, 0.47 * s, 0.2), (-0.2, 0.5 * s, -0.15), (-0.28, 0.5 * s, -0.5), (-0.3, 0.47 * s, -0.86)]
                      for s in (1, -1)], r=0.16)
    helm_band(B, 0.3, 0.05, 0.035, 'gold')
    B.sphere((face_x(0, 0.3, 0.05) + 0.02, 0, HC.z + 0.3), (0.05, 0.08, 0.09), 'glow_holy', 'head', seg=(8, 5))
    for s in (1, -1):
        leg_tube(B, o, s, 0, 2.0, 0.02, 'cloth_dark', seg=6)
        leg_tube(B, o, s, 0.25, 0.86, 0.085, 'metal', seg=8)
        kp = leg_P(s, 1.0)
        B.sphere(kp + V((0.12, 0, 0.0)), (0.3, 0.3, 0.32), 'gold', W_leg(s), seg=(8, 5))
        leg_tube(B, o, s, 1.14, 1.9, 0.085, 'metal', seg=8)
        leg_tube(B, o, s, 1.14, 1.26, 0.11, 'gold', seg=8)
        boot(B, o, s, mat='metal', sole='metal_dark', top=1.8, grow=0.09)
        arm_tube(B, o, s, 0, 2.05, 0.03, 'metal_mail', seg=6)
        arm_tube(B, o, s, 0.4, 0.86, 0.07, 'metal', seg=8)
        B.sphere(arm_P(s, 1.0) + V((-0.06, 0.03 * s, 0)), (0.3, 0.29, 0.3), 'gold', W_arm(s), seg=(8, 5))
        arm_tube(B, o, s, 1.14, 2.0, 0.07, 'metal', seg=8, flare=lambda t: 0.07 * max(0, t - 1.7) / 0.3)
        arm_tube(B, o, s, 1.84, 2.0, 0.12, 'gold', seg=8)
        pauldron(B, s, 'gold', k=1.2, lames=1, rim='metal')
    torso_shell(B, o, 3.72, 5.1, 0.1, 'metal', n=14)
    torso_shell(B, o, 3.3, 3.76, 0.125, 'metal', zs=[3.3, 3.53, 3.76], n=14)
    torso_shell(B, o, 2.95, 3.38, 0.15, 'metal', zs=[2.95, 3.16, 3.38], n=14)
    torso_shell(B, o, 3.26, 3.34, 0.16, 'gold', zs=[3.26, 3.34], n=14, lip=0.03)
    torso_shell(B, o, 5.0, 5.34, 0.08, 'gold', n=12)
    # the tabard down the front, the cape down the back
    panel(B, o, 0, 0.44, 4.88, 1.75, 'cloth_main', grow=0.185, flare=0.16, cols=5, rows=9, folds=10, amp=0.03, point=0.25)
    for s in (1, -1):
        panel(B, o, 0.41 * s, 0.05, 4.88, 1.82, 'cloth_trim', grow=0.2, flare=0.16, cols=2, rows=9, thick=0.035, folds=10,
              amp=0.03, span=(4.88, 1.75))
    B.sphere(drape_pt(o, 4.3, 0, 0.215, 0, 0), (0.05, 0.24, 0.24), 'gold', W_body, seg=(10, 5))   # a sun on the chest
    for k in range(8):
        a = 2 * pi * k / 8
        B.leaf(drape_pt(o, 4.3, 0, 0.225, 0, 0) + V((0, math.cos(a), math.sin(a))) * 0.22, (0, math.cos(a), math.sin(a)), 0.2,
               0.07, 'gold', W_body, flat=0.3, seg=3)
    panel(B, o, pi, 1.0, 5.02, 0.95, 'cloth_main', grow=0.2, flare=0.42, cols=9, rows=9, folds=7, amp=0.07, w=W_cape(),
          tint=(1.0, 0.84, 0.7))   # (a rosier dye than the tabard: in the shade of his own back, under a blue sky, the
    #                                 plain class pink reads violet, which is the warlock's colour)
    for a0 in (pi - 0.94, pi + 0.94):   # gilt borders down its edges
        panel(B, o, a0, 0.06, 5.0, 0.97, 'cloth_trim', grow=0.215, flare=0.42, cols=2, rows=9, folds=7, amp=0.07, w=W_cape(),
              thick=0.03, span=(5.02, 0.95))
    panel(B, o, pi, 1.0, 1.2, 0.93, 'cloth_trim', grow=0.215, flare=0.42, cols=9, rows=2, folds=7, amp=0.07, w=W_cape(),
          thick=0.03, span=(5.02, 0.95))
    belt(B, o, 3.62, 0.26, 0.225, 'belt', 'gold', n=14)
    # the hammer
    f = grip_frame(-1, base, rot=(8, 26, 0))
    fist(B, -1, f, 'metal', 1.12)
    B.push_m(f)
    hammer(B, 'hand_R')
    B.pop()
    fist(B, 1, grip_frame(1, base, rot=(0, 90, 0)), 'metal', 1.1)


def build_berserker(B, o, base):
    """Bare arms and chest, a fur mantle, a red war-kilt, war paint, a wild mane and beard, an axe in each hand."""
    head(B, o, stern=1.25, nose=1.2)
    neck(B, o)
    hair_cap(B, 'hair', line=0.02)
    beard(B, 'hair', length=0.55, width=0.3)
    mane = []
    for i in range(7):   # swept back off the brow, then down over the neck
        y = (i - 3) * 0.13
        k = 1 - abs(i - 3) / 5
        mane.append([(0.34, y, 0.46 + 0.03 * k), (0.0, y * 1.25, 0.62 + 0.05 * k), (-0.42, y * 1.5, 0.52 + 0.04 * k),
                     (-0.68, y * 1.7, 0.12), (-0.72, y * 1.9, -0.45 - 0.2 * k)])
    locks(B, 'hair', mane, r=0.15, flat=0.7)
    hair_back(B, 'hair', 0.8, 0.44)
    for s in (1, -1):   # war paint: a stroke down each cheek, a band on each arm
        zs = [0.14, -0.05, -0.25, -0.42]
        B.ribbon([(face_x(0.25 * s, zz) + 0.004, 0.25 * s, HC.z + zz) for zz in zs], (1, 0.5 * s, 0), 0.09, 0.02, 'paint_war', 'head')
        arm_tube(B, o, s, 0.46, 0.68, 0.03, 'cloth_main', seg=10, tint=0.9)     # a red cloth band on each arm
    torso(B, o, 'skin', n=14)
    for s in (1, -1):
        B.sphere((0.42, 0.42 * s, 4.52), (0.24, 0.42, 0.3), 'skin', 'chest', seg=(8, 4), rot=(0, 10, 0), jit=0)   # pectorals
        arm_tube(B, o, s, 0, 2.25, 0.0, 'skin', seg=10)
        arm_tube(B, o, s, 1.18, 1.92, 0.05, 'leather', seg=8)
        for t in (1.3, 1.55, 1.8):
            arm_tube(B, o, s, t, t + 0.07, 0.075, 'strap', seg=8)
        leg_tube(B, o, s, 0.45, 1.35, 0.0, 'skin', seg=8)
        boot(B, o, s, mat='boots', top=1.2, cuff='fur', grow=0.08)
        for t in (1.45, 1.7):
            leg_tube(B, o, s, t, t + 0.07, 0.1, 'strap', seg=8)
    # the harness: two straps crossing at a ring
    baldric(B, o, 0.95, 4.98, -0.75, 3.75, 0.2, 'strap', grow=0.03, n=6)
    baldric(B, o, -0.95, 4.98, 0.75, 3.75, 0.2, 'strap', grow=0.03, n=6)
    baldric(B, o, pi - 0.95, 4.98, pi + 0.75, 3.75, 0.2, 'strap', grow=0.03, n=6)
    baldric(B, o, pi + 0.95, 4.98, pi - 0.75, 3.75, 0.2, 'strap', grow=0.03, n=6)
    p = torso_pt(o, 4.36, 0, 0.06)
    B.push(p, (0, 90, 0))
    B.tube([(0.17 * math.cos(2 * pi * k / 10), 0.17 * math.sin(2 * pi * k / 10), 0) for k in range(10)], 0.045, 'metal_dark', 'chest',
           seg=5, loop=True)
    B.pop()
    # the fur mantle: a pelt round the neck and over the shoulders, shaggy at its edge
    mantle(B, 'fur', [(5.44, 0.42, 0.56, -0.1), (5.4, 0.56, 1.0, -0.12), (5.3, 0.66, 1.36, -0.12), (5.02, 0.74, 1.6, -0.13),
                      (4.94, 0.68, 1.5, -0.13)], seg=14)
    for row, (zz, n, ln, rx, ry) in enumerate(((5.36, 11, 0.5, 0.56, 1.05), (5.12, 15, 0.62, 0.72, 1.52))):
        for i in range(n):
            a = 2 * pi * (i + 0.5 * row) / n
            if abs(math.atan2(math.sin(a), math.cos(a))) < 0.5:
                continue                                              # open at the throat
            p = V((-0.12 + rx * math.cos(a), ry * math.sin(a), zz - 0.1 * abs(math.sin(a)) * (row == 0)))
            d = V((math.cos(a) * 0.6, math.sin(a) * 0.8, -0.66))
            B.leaf(p, d, ln * (0.85 + 0.3 * B.rnd.random()), 0.3, 'fur', w_mantle, flat=0.5, bend=0.3, jit=0.16, seg=4)
    # the war-kilt: red cloth, a hide apron over it, a broad belt with a round buckle
    skirt(B, o, 3.62, 1.72, 'cloth_main', grow=0.07, flare=0.26, folds=9, amp=0.055, n=24, rows=6, ragged=0.16,
          w=W_skirt(3.62, k=0.92))
    panel(B, o, 0, 0.3, 3.6, 1.9, 'leather', grow=0.11, flare=0.3, cols=3, rows=5, folds=9, amp=0.055, point=0.3)
    panel(B, o, pi, 0.34, 3.6, 1.95, 'fur', grow=0.11, flare=0.3, cols=3, rows=5, folds=9, amp=0.055, point=0.2)
    belt(B, o, 3.58, 0.36, 0.13, 'belt', None)
    for a in (0.6, 1.5, 2.5, -0.6, -1.5, -2.5):
        B.sphere(torso_pt(o, 3.58, a, 0.15), 0.05, 'metal_dark', W_body, seg=(5, 3))
    p = torso_pt(o, 3.58, 0, 0.15)
    B.sphere(p, (0.08, 0.26, 0.26), 'metal_dark', W_body, seg=(10, 5))
    B.sphere(p + V((0.05, 0, 0)), (0.06, 0.13, 0.13), 'gold', W_body, seg=(8, 4))
    for s in (1, -1):
        f = grip_frame(s, base, rot=(-8 * s, 32, 0))
        fist(B, s, f, 'skin', 1.12)
        B.push_m(f)
        axe(B, 'hand_L' if s > 0 else 'hand_R')
        B.pop()


def build_rogue(B, o, base):
    """Dark leathers, a yellow hood and short cloak, a half-mask, straps and pouches, a dagger in each hand."""
    head(B, o, mouth=False, stern=0.9)
    neck(B, o)
    # the mask: a scarf over the nose and mouth, wound round to the nape
    B.loft([head_ring(z, 0.03) for z in (-0.66, -0.58, -0.45, -0.3, -0.15, -0.07)], 'cloth_dark', 'head')
    # the hood, its cowl and a short ragged cloak
    hood(B, 'cloth_main', [(0.6, 0.02, 0.4, 0.6), (0.5, 0.06, 0.5, 0.66), (0.22, 0.06, 0.56, 0.7), (-0.12, 0.04, 0.57, 0.7),
                           (-0.42, 0.0, 0.5, 0.62), (-0.66, -0.1, 0.36, 0.46), (-0.9, -0.3, 0.2, 0.26), (-1.05, -0.56, 0.06, 0.08)],
         cols=11, spread=142)
    cowl(B, 'cloth_main', k=0.96, tint=0.95)
    panel(B, o, pi, 0.95, 4.95, 3.0, 'cloth_main', grow=0.16, flare=0.3, cols=9, rows=6, folds=6, amp=0.06, w=W_cape(),
          ragged=0.45, tint=0.9, zref=3.6)
    torso(B, o, 'leather_dark', grow=0.04)
    torso_shell(B, o, 3.85, 4.95, 0.085, 'leather', n=14)           # a boiled-leather cuirass
    baldric(B, o, 0.9, 4.95, -0.9, 3.7, 0.2, 'strap', grow=0.11)
    for t in (0.3, 0.5, 0.7):   # throwing knives along the strap
        p = torso_pt(o, mix(4.95, 3.7, t), mix(0.9, -0.9, t), 0.14)
        B.box(p, (0.05, 0.07, 0.3), 'metal', W_body, rot=(0, 0, 35), bevel=0.015)
    torso_shell(B, o, 3.4, 3.66, 0.085, 'cloth_main', zs=[3.4, 3.53, 3.66], n=16)     # the sash
    panel(B, o, 1.25, 0.12, 3.45, 2.5, 'cloth_main', grow=0.11, flare=0.12, cols=3, rows=4, thick=0.04, ragged=0.2, tint=0.92)
    belt(B, o, 3.78, 0.16, 0.1, 'belt', 'metal_dark')
    pouch(B, o, -1.2, 3.52, 'leather', grow=0.1)
    pouch(B, o, -2.0, 3.5, 'leather', k=0.85, grow=0.1)
    pouch(B, o, 2.2, 3.5, 'leather', k=0.9, grow=0.1)
    for s in (1, -1):
        arm_tube(B, o, s, 0, 2.05, 0.03, 'cloth_dark', seg=8)
        arm_tube(B, o, s, 1.15, 1.95, 0.075, 'leather', seg=8)
        for t in (1.3, 1.55, 1.8):
            arm_tube(B, o, s, t, t + 0.06, 0.095, 'strap', seg=8)
        leg_tube(B, o, s, 0, 2.0, 0.03, 'cloth_dark', seg=8)
        boot(B, o, s, mat='boots', top=1.08, cuff='leather', grow=0.07)
        B.sphere(leg_P(s, 1.0) + V((0.13, 0, 0)), (0.22, 0.24, 0.26), 'leather', W_leg(s), seg=(8, 4))
        leg_tube(B, o, s, 0.42, 0.5, 0.06, 'strap', seg=8)
        f = grip_frame(s, base, rot=(-10 * s, 62 if s < 0 else 70, 0))
        fist(B, s, f, 'leather_dark', 1.05)
        B.push_m(f)
        dagger(B, 'hand_L' if s > 0 else 'hand_R')
        B.pop()
    for sx in (1, -1):   # two sheaths crossed at the small of the back
        p = torso_pt(o, 3.7, pi, 0.16)
        B.box(p + V((-0.02, 0.0, 0.0)), (0.09, 0.16, 0.95), 'leather', W_body, rot=(52 * sx, 0, 0), bevel=0.03)
        B.box(p + V((-0.04, -0.42 * sx, 0.33)), (0.09, 0.12, 0.26), 'metal_dark', W_body, rot=(52 * sx, 0, 0), bevel=0.02)
    # a sheathed knife on the thigh
    p = leg_P(1, 0.45) + V((0.05, 0.42, 0))
    B.box(p, (0.14, 0.08, 0.62), 'leather', W_leg(1), rot=(0, 8, 0), bevel=0.02)
    B.box(p + V((0, 0, 0.42)), (0.1, 0.08, 0.24), 'metal_dark', W_leg(1), rot=(0, 8, 0), bevel=0.02)


def build_hunter(B, o, base):
    """A green tunic and cloak, a feathered cap, a quiver on the back, a longbow."""
    head(B, o, stern=0.45, nose=1.05)
    neck(B, o)
    hair_cap(B, 'hair')
    locks(B, 'hair', [[(-0.44, y, 0.1), (-0.56, y * 1.2, -0.25), (-0.52, y * 1.3, -0.62)] for y in (-0.3, 0, 0.3)] +
          [[(-0.1, 0.47 * s, 0.1), (-0.2, 0.5 * s, -0.2), (-0.24, 0.46 * s, -0.5)] for s in (1, -1)], r=0.16)
    beard(B, 'hair', length=0.0, mous=False)
    # the cap: a crown tipped back, a brim drawn to a point in front and turned up behind, a long feather
    crown = [head_ring(z, 0.07) for z in (0.24, 0.36, 0.48, 0.56)]
    crown.append([p + V((-0.16, 0, 0.14)) for p in head_ring(0.585, 0.05)])
    B.loft(crown + [[V((HC.x - 0.42, 0, HC.z + 0.86))]], 'cloth_main', 'head', tint=0.94)
    brim_o, brim_i = [], []
    for i in range(16):
        a = 2 * pi * i / 16
        ca = math.cos(a)
        r = 0.66 + 0.56 * max(0, ca) ** 3
        zz = HC.z + 0.25 + 0.2 * max(0, -ca) ** 1.5 - 0.06 * max(0, ca) ** 2 + 0.07 * abs(math.sin(a))
        brim_o.append(V((HC.x - 0.02 + r * ca, r * 0.92 * math.sin(a), zz)))
    inner = head_ring(0.25, 0.05, 16)
    B.loft([inner, brim_o, [p + V((0, 0, -0.05)) for p in brim_o], [p + V((0, 0, -0.05)) for p in inner]], 'cloth_main', 'head',
           caps=(False, False))
    helm_band(B, 0.3, 0.085, 0.035, 'leather')
    B.leaf((HC.x - 0.1, 0.5, HC.z + 0.34), (-0.75, 0.22, 0.6), 1.7, 0.2, 'feather', 'head', flat=0.2, bend=-0.02)
    # tunic and skirt, a leather jerkin's yoke, the belt
    torso(B, o, 'cloth_main', grow=0.05, z0=3.3)
    skirt(B, o, 3.62, 2.2, 'cloth_main', grow=0.07, flare=0.2, folds=8, amp=0.045, n=20, rows=5, w=W_skirt(3.62, k=0.92))
    belt(B, o, 3.62, 0.22, 0.1, 'belt', 'gold')
    pouch(B, o, 1.2, 3.48, 'leather', grow=0.11)
    pouch(B, o, -0.9, 3.48, 'leather', k=0.85, grow=0.11)
    baldric(B, o, -0.9, 4.98, 0.95, 3.75, 0.18, 'strap', grow=0.09)
    baldric(B, o, pi + 0.9, 4.98, pi - 0.95, 3.75, 0.18, 'strap', grow=0.22)
    # the cloak: over the shoulders, down the back to the calves
    cowl(B, 'cloth_main', k=0.94, tint=0.9)
    panel(B, o, pi, 0.98, 4.95, 1.3, 'cloth_main', grow=0.15, flare=0.36, cols=9, rows=9, folds=6, amp=0.07, w=W_cape(),
          tint=0.86, ragged=0.1)
    B.sphere((0.62, 0.0, 4.96), (0.06, 0.1, 0.1), 'gold', 'chest', seg=(8, 4))
    for s in (1, -1):
        arm_tube(B, o, s, 0, 1.12, 0.06, 'cloth_main', seg=8)
        arm_tube(B, o, s, 0.95, 2.25, 0.025, 'cloth_under', seg=8)
        arm_tube(B, o, s, 1.2, 1.95, 0.07, 'leather', seg=8)
        leg_tube(B, o, s, 0, 2.0, 0.025, 'leather', seg=8)
        boot(B, o, s, mat='boots', top=1.05, cuff='leather_dark', grow=0.07)
    # the quiver, slung across the back over the cloak, and its arrows
    q0, q1 = V((-0.92, 0.5, 3.3)), V((-0.86, -0.5, 5.15))
    ax = (q1 - q0).normalized()
    B.tube([q0 - ax * 0.05, q0, q1, q1 + ax * 0.03], [0.14, 0.2, 0.24, 0.25], 'leather', 'chest', seg=8)
    B.tube([q1 - ax * 0.12, q1 + ax * 0.03], 0.265, 'leather_dark', 'chest', seg=8)
    B.tube([q0 + ax * 0.1, q0 + ax * 0.25], 0.225, 'leather_dark', 'chest', seg=8)
    for k in range(5):
        off = V((0.09 * math.cos(k * 2.5), 0.09 * math.sin(k * 2.5), 0))
        tip = q1 + off + ax * (0.5 + 0.08 * (k % 3))
        B.tube([q1 + off, tip], 0.02, 'wood', 'chest', seg=4)
        for r in range(3):
            d = ax.orthogonal().normalized()
            d = Matrix.Rotation(r * 2.1 + k, 3, ax) @ d
            B.leaf(tip - ax * 0.32, ax * 0.9 + d * 0.5, 0.3, 0.085, 'feather', 'chest', flat=0.15, seg=4)
    # the bow in the left hand, an archer's glove on the right
    f = grip_frame(1, base, rot=(0, 36, 0))
    fist(B, 1, f, 'leather', 1.05)
    B.push_m(f)
    bow(B, 'hand_L')
    B.pop()
    open_hand(B, -1, 'leather')


def robe_body(B, o, mat='cloth_main', hem=0.22, flare=0.5, folds=7, amp=0.06, grow=0.06, sleeves=True, bell=0.22,
              under=None, trim=None, hem_band=None, phase=0.3, ragged=0.0):
    """A long robe: bodice, skirt to the ankles, bell sleeves; optionally an under-robe showing down the front
    between two bands of trim, and a band at the hem."""
    torso_shell(B, o, 3.6, 5.14, grow, mat)
    skirt(B, o, 3.78, hem, mat, grow=grow + 0.01, flare=flare, folds=folds, amp=amp, n=24, rows=7, phase=phase, ragged=ragged)
    kw = dict(folds=folds, amp=amp, phase=phase)
    if under:
        panel(B, o, 0, 0.2, 5.0, hem + 0.03, under, grow=grow + 0.035, flare=flare, cols=3, rows=9, thick=0.04, **kw)
    if trim:
        for s in (1, -1):
            panel(B, o, 0.26 * s, 0.065, 5.06, hem + 0.02, trim, grow=grow + 0.05, flare=flare, cols=2, rows=9, thick=0.045, **kw)
    if hem_band:
        zs = [hem + 0.3, hem + 0.02]
        us = [(3.78 - z) / (3.78 - hem) for z in zs]
        rings = [[drape_pt(o, z, 2 * pi * i / 24, grow + 0.03, flare, u ** 0.9, amp * u * math.cos(folds * 2 * pi * i / 24 + phase))
                  for i in range(24)] for z, u in zip(zs, us)]
        inner = [[drape_pt(o, z, 2 * pi * i / 24, grow - 0.02, flare, u ** 0.9, amp * u * math.cos(folds * 2 * pi * i / 24 + phase))
                  for i in range(24)] for z, u in zip(reversed(zs), reversed(us))]
        B.loft(rings + inner + [rings[0]], hem_band, W_skirt(3.78), caps=(False, False))
    if sleeves:
        for s in (1, -1):
            arm_tube(B, o, s, 0, 1.92, 0.06, mat, flare=lambda t: bell * sstep(1.0, 1.9, t), seg=10)
            arm_tube(B, o, s, 1.5, 2.25, 0.0, 'skin', seg=8)


def robe_feet(B, o, mat='boots'):
    for s in (1, -1):
        boot(B, o, s, mat=mat, top=1.75, grow=0.06)


def build_priest(B, o, base):
    """Long white-and-gold vestments, a mitre, a tall sun staff with a holy glow."""
    head(B, o, stern=0.1, nose=0.9)
    neck(B, o)
    hair_cap(B, 'hair')
    robe_body(B, o, hem=0.2, flare=0.46, hem_band='cloth_trim', folds=8, amp=0.055)
    robe_feet(B, o, 'leather')
    # the chasuble: a wide mantle over the shoulders, hanging lower front and back, gold-bordered; a stole below it
    mantle(B, 'cloth_main', [(5.4, 0.36, 0.4, -0.03), (5.37, 0.48, 0.76, -0.02), (5.35, 0.62, 1.14, -0.02), (5.16, 0.74, 1.52, 0.0),
                             (4.7, 0.84, 1.62, 0.0), (4.2, 0.88, 1.66, 0.0), (4.12, 0.82, 1.58, 0.0)], dip=0.5, edge='cloth_trim', edge_r=0.05, tint=0.97)
    for s in (1, -1):
        panel(B, o, 0.2 * s, 0.085, 4.2, 1.5, 'cloth_trim', grow=0.09, flare=0.46, cols=2, rows=6, thick=0.04, folds=8, amp=0.055,
              phase=0.3, span=(3.78, 0.2))
    torso_shell(B, o, 5.06, 5.36, 0.07, 'cloth_trim', n=12)    # the collar
    for sx in (1, -1):   # the orphreys down the front and the back of the chasuble
        B.ribbon([(sx * x, 0, z) for x, z in ((0.66, 5.33), (0.79, 5.14), (0.885, 4.68), (0.925, 3.74))], (sx, 0, 0.3), 0.3, 0.04,
                 'cloth_trim', W_body)
    # the mitre
    z0 = HC.z + 0.3
    def mring(z, rx, ry, pinch, arch):
        r = []
        for i in range(16):
            a = 2 * pi * i / 16
            x, y = rx * math.cos(a), ry * math.sin(a)
            x = mix(x, math.copysign(0.03, x) if abs(x) > 1e-6 else 0.0, pinch)
            r.append(V((HC.x - 0.02 + x, y, z + arch * (1 - (abs(y) / ry) ** 1.6))))
        return r
    B.loft([mring(z0 - 0.06, 0.5, 0.45, 0, 0), mring(z0 + 0.12, 0.53, 0.5, 0, 0), mring(z0 + 0.42, 0.5, 0.56, 0.25, 0.3),
            mring(z0 + 0.55, 0.5, 0.56, 1.0, 0.8)], 'cloth_main', 'head', caps=(True, False))
    B.tube(mring(z0 + 0.02, 0.535, 0.49, 0, 0), (0.035, 0.09), 'cloth_trim', 'head', seg=5, loop=True, up=(0, 0, 1))
    for sx in (1, -1):
        zs = [0.1, 0.35, 0.62, 0.95, 1.2]
        B.ribbon([(HC.x - 0.02 + sx * mix(0.54, 0.06, sstep(0.1, 1.2, zz)), 0, z0 + zz) for zz in zs], (sx, 0, 0.25), 0.13, 0.03,
                 'cloth_trim', 'head')
    B.sphere((HC.x + 0.5, 0, z0 + 0.45), (0.04, 0.09, 0.09), 'glow_holy', 'head', seg=(8, 5))
    for s in (1, -1):   # lappets down the back
        B.ribbon([(HC.x - 0.5, 0.16 * s, z0 + 0.05), (HC.x - 0.62, 0.2 * s, z0 - 0.5), (HC.x - 0.6, 0.24 * s, z0 - 1.1)],
                 (-1, 0, 0.2), 0.16, 0.03, 'cloth_trim', w_hair)
    # the staff: tall, gilt, a sun disc with a glowing heart
    top = staff_in_hand(B, base, 3.3, r=0.075)
    for zz in (-0.6, 0.6, 2.2):
        B.lathe([(0.085, zz), (0.115, zz + 0.05), (0.085, zz + 0.1)], 'gold', 'hand_R', seg=8)
    B.lathe([(0.1, 3.25), (0.17, 3.36), (0.1, 3.5)], 'gold', 'hand_R', seg=8)
    B.push(top + V((0, 0, 0.75)))
    B.tube([(0, 0.44 * math.cos(2 * pi * k / 14), 0.44 * math.sin(2 * pi * k / 14)) for k in range(14)], (0.07, 0.055), 'gold',
           'hand_R', seg=5, loop=True)
    for k in range(10):
        a = 2 * pi * k / 10
        d = V((0, math.cos(a), math.sin(a)))
        B.leaf(d * 0.46, d, 0.42 if k % 2 == 0 else 0.26, 0.11, 'gold', 'hand_R', flat=0.4, seg=4)
    B.sphere((0, 0, 0), (0.16, 0.3, 0.3), 'glow_holy', 'hand_R', seg=(10, 6))
    B.pop()
    B.pop()
    open_hand(B, 1)


def build_druid(B, o, base):
    """An antlered hide headdress, an orange tunic, a mantle of hide and leaves, a gnarled staff in bud."""
    head(B, o, stern=0.55, nose=1.15)
    neck(B, o)
    beard(B, 'hair', length=0.5, width=0.28)
    # the headdress: a hide hood, the antlers, a fringe of leaves
    hood(B, 'fur', [(0.5, 0.1, 0.46, 0.56), (0.3, 0.1, 0.52, 0.64), (-0.05, 0.08, 0.55, 0.66), (-0.4, 0.0, 0.5, 0.6),
                    (-0.62, -0.14, 0.38, 0.46), (-0.72, -0.4, 0.26, 0.3)], cols=9, spread=128)
    for s in (1, -1):
        b0 = HC + V((-0.02, 0.34 * s, 0.5))
        main = [b0, b0 + V((-0.06, 0.3 * s, 0.45)), b0 + V((-0.22, 0.72 * s, 0.9)), b0 + V((-0.2, 1.08 * s, 1.5)),
                b0 + V((0.0, 1.22 * s, 2.0))]
        B.tube(main, [0.12, 0.11, 0.09, 0.07, 0.0], 'horn', 'head', seg=6)
        B.tube([main[1], main[1] + V((0.34, 0.06 * s, 0.42)), main[1] + V((0.46, 0.1 * s, 0.9))], [0.08, 0.06, 0.0], 'horn',
               'head', seg=5)
        B.tube([main[2], main[2] + V((0.32, 0.18 * s, 0.46)), main[2] + V((0.4, 0.24 * s, 0.95))], [0.075, 0.055, 0.0], 'horn',
               'head', seg=5)
        B.tube([main[3], main[3] + V((-0.3, 0.22 * s, 0.3)), main[3] + V((-0.5, 0.34 * s, 0.7))], [0.06, 0.045, 0.0], 'horn',
               'head', seg=5)
    for k in range(7):
        a = math.radians(-105 + k * 35)
        p = HC + V((-0.02 + 0.5 * math.cos(a), 0.52 * math.sin(a), 0.42))
        B.leaf(p, V((math.cos(a) * 0.5, math.sin(a) * 0.5, 0.75)), 0.42, 0.15, 'leaf' if k % 2 else 'leaf_dark', 'head', flat=0.2)
    # tunic to the knee, rope belt, pouches and a bundle of herbs
    torso(B, o, 'cloth_main', grow=0.05, z0=3.3)
    skirt(B, o, 3.62, 1.7, 'cloth_main', grow=0.07, flare=0.3, folds=8, amp=0.055, n=24, rows=6, ragged=0.14,
          w=W_skirt(3.62, k=0.9))
    for dz in (-0.07, 0.07):
        torso_shell(B, o, 3.6 + dz - 0.06, 3.6 + dz + 0.06, 0.095, 'rope', zs=[3.6 + dz - 0.06, 3.6 + dz + 0.06], lip=0.04)
    for j in range(2):
        B.tube([torso_pt(o, 3.56, 0.5, 0.13), torso_pt(o, 3.2 - 0.3 * j, 0.5 + 0.1 * j, 0.24), torso_pt(o, 2.7 - 0.2 * j, 0.55 + 0.1 * j, 0.3)],
               [0.045, 0.04, 0.06], 'rope', W_skirt(3.6), seg=5)
    pouch(B, o, -1.1, 3.46, 'leather', grow=0.12)
    pouch(B, o, 2.0, 3.46, 'leather', k=0.9, grow=0.12)
    for k in range(4):
        p = torso_pt(o, 3.35, -0.5, 0.16)
        B.leaf(p, V((0.3, -0.2 + 0.15 * k, -1)), 0.55, 0.11, 'leaf_dark' if k % 2 else 'leaf', W_skirt(3.6), flat=0.25, seg=4)
    # the mantle: a short cape of the tunic's cloth, two rows of leaves over it, a hide collar
    mantle(B, 'cloth_main', [(5.44, 0.4, 0.6, -0.06), (5.38, 0.58, 1.12, -0.06), (5.2, 0.74, 1.52, -0.05), (4.7, 0.84, 1.68, -0.05),
                             (4.62, 0.78, 1.6, -0.05)], seg=14, tint=0.9)
    mantle(B, 'fur', [(5.5, 0.4, 0.5, -0.06), (5.42, 0.52, 0.84, -0.06), (5.34, 0.6, 1.0, -0.06), (5.26, 0.56, 0.94, -0.06)], seg=12)
    for row, (zz, n, ln) in enumerate(((5.3, 9, 0.62), (4.92, 12, 0.72))):
        for i in range(n):
            a = 2 * pi * (i + 0.5 * row) / n
            if abs(math.atan2(math.sin(a), math.cos(a))) < 0.42:
                continue                                              # open at the throat
            rx, ry = (0.62, 1.05) if row == 0 else (0.78, 1.56)
            p = V((-0.05 + rx * math.cos(a), ry * math.sin(a), zz))
            d = V((math.cos(a) * 0.55, math.sin(a) * 0.75, -0.72))
            B.leaf(p, d, ln, 0.3, 'leaf' if (i + row) % 2 else 'leaf_dark', w_mantle, flat=0.22, bend=0.22, jit=0.14,
                   up=(-math.sin(a), math.cos(a), 0))
    for s in (1, -1):
        arm_tube(B, o, s, 0, 1.1, 0.06, 'cloth_main', seg=8, flare=lambda t: 0.1 * sstep(0.5, 1.1, t))
        arm_tube(B, o, s, 0.9, 2.25, 0.0, 'skin', seg=8)
        arm_tube(B, o, s, 1.3, 1.9, 0.045, 'leather', seg=8)
        for t in (1.4, 1.7):
            arm_tube(B, o, s, t, t + 0.06, 0.065, 'strap', seg=8)
        leg_tube(B, o, s, 0, 2.0, 0.025, 'leather', seg=8)
        boot(B, o, s, mat='boots', top=1.2, cuff='fur', grow=0.08)
    # the staff: gnarled, the head a crook that holds a glowing bud, leaves sprouting
    top = staff_in_hand(B, base, 3.0, r=0.1, gnarl=0.06, mat='wood', n=11)
    crook = [top, top + V((0.02, 0, 0.3)), top + V((0.2, 0, 0.62)), top + V((0.5, 0, 0.72)), top + V((0.72, 0, 0.5)),
             top + V((0.68, 0, 0.2)), top + V((0.46, 0, 0.12))]
    B.tube(crook, [0.12, 0.115, 0.1, 0.09, 0.075, 0.06, 0.03], 'wood', 'hand_R', seg=6)
    B.tube([top + V((0, 0, 0.1)), top + V((-0.22, 0.05, 0.4)), top + V((-0.3, 0.1, 0.75))], [0.07, 0.05, 0.0], 'wood', 'hand_R', seg=5)
    B.sphere(top + V((0.42, 0, 0.42)), 0.19, 'glow_nature', 'hand_R', seg=(8, 6))
    for k in range(6):
        a = k * pi / 3
        B.leaf(top + V((0.42, 0, 0.36)), V((math.cos(a) * 0.8, math.sin(a) * 0.8, 0.55)), 0.42, 0.14, 'leaf', 'hand_R', flat=0.2,
               seg=4)
    for zz, a in ((1.6, 0.5), (2.3, 2.5), (2.75, 4.2)):
        B.leaf((0.05 * math.cos(a), 0.05 * math.sin(a), zz), V((math.cos(a), math.sin(a), 0.7)), 0.4, 0.13, 'leaf', 'hand_R',
               flat=0.2, seg=4)
    B.pop()
    open_hand(B, 1)


def build_mage(B, o, base):
    """A tall bent hat with a wide brim, layered blue robes, a long grey beard, a staff that cradles a frost crystal."""
    head(B, o, stern=0.6, nose=1.25)
    neck(B, o)
    hair_cap(B, 'hair')
    beard(B, 'hair', length=0.85, width=0.27)
    hair_back(B, 'hair', 0.95, 0.44)
    robe_body(B, o, hem=0.22, flare=0.5, under='cloth_under', trim='cloth_trim', hem_band='cloth_dark', folds=7, amp=0.065,
              bell=0.26)
    robe_feet(B, o, 'boots')
    # a short shoulder cape with a pale border
    mantle(B, 'cloth_dark', [(5.4, 0.36, 0.4, -0.03), (5.37, 0.48, 0.76, -0.02), (5.35, 0.62, 1.14, -0.02), (5.16, 0.74, 1.52, 0.0),
                             (4.72, 0.86, 1.68, 0.0), (4.4, 0.9, 1.72, 0.0), (4.34, 0.84, 1.64, 0.0)], scallop=0.05, edge='cloth_trim')
    B.sphere((0.6, 0, 5.02), (0.07, 0.11, 0.11), 'gold', 'chest', seg=(8, 5))     # the clasp
    belt(B, o, 3.66, 0.22, 0.1, 'belt', 'gold')
    pouch(B, o, 1.15, 3.52, 'leather', grow=0.11)
    pouch(B, o, -0.95, 3.5, 'leather', k=0.85, grow=0.11)
    # a spell book on the hip
    p, n = torso_pt(o, 3.3, -1.7, 0.2), torso_n(o, 3.3, -1.7)
    rz = math.degrees(math.atan2(n.y, n.x))
    B.box(p + n * 0.1, (0.16, 0.42, 0.52), 'leather_dark', W_skirt(3.7), rot=(0, 8, rz), bevel=0.03)
    B.box(p + n * 0.1, (0.12, 0.44, 0.46), 'cloth_under', W_skirt(3.7), rot=(0, 8, rz))
    # the hat
    hz = HC.z + 0.3
    brim = []
    for r, dz in ((0.46, 0.06), (0.8, 0.0), (1.12, -0.07), (1.2, -0.1), (1.12, -0.12), (0.46, -0.02)):
        brim.append([V((HC.x - 0.04 + r * math.cos(2 * pi * i / 18) * 1.02, r * math.sin(2 * pi * i / 18),
                        hz + dz * (1 + 0.6 * math.sin(3 * 2 * pi * i / 18 + 1)) + 0.1 * r * math.cos(2 * pi * i / 18)))
                     for i in range(18)])
    B.loft(brim, 'cloth_main', 'head')
    cone = [(-0.04, 0, 0.0), (-0.06, 0, 0.42), (-0.12, 0.02, 0.86), (-0.28, 0.03, 1.3), (-0.55, 0.0, 1.68), (-0.9, -0.04, 1.92),
            (-1.22, -0.05, 1.9)]
    B.tube([(HC.x + x, y, hz + z) for x, y, z in cone], [0.5, 0.44, 0.36, 0.27, 0.18, 0.1, 0.0], 'cloth_main', 'head', seg=12,
           up=(1, 0, 0))
    B.tube([(HC.x - 0.05 + 0.5 * math.cos(2 * pi * k / 14), 0.5 * math.sin(2 * pi * k / 14), hz + 0.16 + 0.05 * math.cos(2 * pi * k / 14))
            for k in range(14)], (0.035, 0.11), 'cloth_trim', 'head', seg=5, loop=True, up=(0, 0, 1))
    B.box((HC.x + 0.47, 0, hz + 0.21), (0.06, 0.2, 0.22), 'gold', 'head', bevel=0.02)
    # the staff: a claw of dark iron that cradles a frost crystal
    top = staff_in_hand(B, base, 3.2, r=0.08, gnarl=0.03)
    B.lathe([(0.1, 3.05), (0.16, 3.14), (0.12, 3.26)], 'metal_dark', 'hand_R', seg=8)
    for k in range(4):
        a = k * pi / 2 + 0.4
        d = V((math.cos(a), math.sin(a), 0))
        B.tube([top + V((0, 0, 0.02)), top + d * 0.3 + V((0, 0, 0.28)), top + d * 0.34 + V((0, 0, 0.72)),
                top + d * 0.16 + V((0, 0, 1.02))], [0.065, 0.055, 0.045, 0.0], 'metal_dark', 'hand_R', seg=5)
    B.push(top + V((0, 0, 0.62)))
    B.lathe([(0, -0.38), (0.24, -0.06), (0.2, 0.2), (0, 0.72)], 'glow_frost', 'hand_R', seg=6)
    B.pop()
    B.pop()
    open_hand(B, 1)


def build_warlock(B, o, base):
    """A horned hood, dark layered robes in purple, bone charms, a black staff clutching a shadow orb."""
    head(B, o, stern=1.3, nose=1.12)
    neck(B, o)
    beard(B, 'hair', length=0.25, width=0.16, full=False)
    robe_body(B, o, hem=0.24, flare=0.46, under='cloth_under', trim='cloth_dark', hem_band='cloth_dark', folds=7, amp=0.07,
              bell=0.24, ragged=0.14)
    robe_feet(B, o, 'leather_dark')
    # the hood and its horns
    hood(B, 'cloth_main', [(0.62, 0.04, 0.42, 0.62), (0.52, 0.08, 0.52, 0.68), (0.22, 0.08, 0.57, 0.71), (-0.12, 0.05, 0.57, 0.7),
                           (-0.42, 0.0, 0.5, 0.62), (-0.64, -0.14, 0.38, 0.48), (-0.76, -0.4, 0.26, 0.3)], cols=11, spread=142,
         tint=0.92)
    for s in (1, -1):
        b = HC + V((-0.08, 0.44 * s, 0.4))
        B.tube([b, b + V((0.0, 0.3 * s, 0.34)), b + V((-0.12, 0.68 * s, 0.5)), b + V((-0.32, 1.0 * s, 0.38)),
                b + V((-0.38, 1.12 * s, 0.04)), b + V((-0.2, 1.06 * s, -0.24)), b + V((0.06, 0.92 * s, -0.26))],
               [0.2, 0.19, 0.17, 0.14, 0.11, 0.07, 0.0], 'horn', 'head', seg=7)
    # a dark mantle over the shoulders with a tattered edge and bone spikes
    mantle(B, 'cloth_main', [(5.42, 0.38, 0.42, -0.04), (5.38, 0.5, 0.76, -0.03), (5.35, 0.62, 1.14, -0.02),
                             (5.16, 0.74, 1.54, 0.0), (4.56, 0.86, 1.72, 0.0), (4.5, 0.8, 1.64, 0.0)], scallop=0.09, seg=18,
           edge='cloth_dark', edge_r=0.06, tint=0.8)
    for s in (1, -1):
        for k, (dx, dy, ln) in enumerate(((0.0, 1.38, 0.7), (-0.3, 1.26, 0.56), (0.3, 1.26, 0.5))):
            B.push((dx, dy * s, 5.0), (-28 * s, 14 * (1 if dx < 0 else -1 if dx > 0 else 0), 0))
            B.lathe([(0.1, -0.05), (0.075, ln * 0.45), (0, ln)], 'bone', w_mantle(V((dx, dy * s, 5.0))), seg=5, caps=(True, False))
            B.pop()
    belt(B, o, 3.66, 0.2, 0.1, 'belt', 'metal_dark')
    # a skull at the belt, a pouch, a chain of finger bones
    p, n = torso_pt(o, 3.36, 0.75, 0.16), torso_n(o, 3.36, 0.75)
    B.sphere(p + n * 0.1, (0.17, 0.15, 0.17), 'bone', W_skirt(3.7), seg=(8, 5))
    B.box(p + n * 0.13 + V((0, 0, -0.15)), (0.14, 0.16, 0.12), 'bone', W_skirt(3.7), bevel=0.03)
    for dy in (-0.06, 0.06):
        B.sphere(p + n * 0.25 + V((n.y * dy, -n.x * dy, 0.02)), 0.04, 'shadow_visor', W_skirt(3.7), seg=(5, 3))
    pouch(B, o, -1.1, 3.5, 'leather_dark', grow=0.11)
    for k in range(5):
        a = -0.2 - 0.14 * k
        B.box(torso_pt(o, 3.5 - 0.05 * math.sin(k * 0.8), a, 0.14), (0.05, 0.05, 0.15), 'bone', W_body, rot=(20 * k, 0, 0), bevel=0.015)
    # the staff: black twisted wood, three talons round an orb of shadow
    top = staff_in_hand(B, base, 3.0, r=0.085, gnarl=0.05, n=11)
    for k in range(3):
        a = k * 2 * pi / 3 + 0.5
        d = V((math.cos(a), math.sin(a), 0))
        B.tube([top + V((0, 0, -0.05)), top + d * 0.38 + V((0, 0, 0.2)), top + d * 0.46 + V((0, 0, 0.62)),
                top + d * 0.3 + V((0, 0, 1.0)), top + d * 0.1 + V((0, 0, 1.12))], [0.085, 0.075, 0.06, 0.04, 0.0], 'staff',
               'hand_R', seg=5)
    B.sphere(top + V((0, 0, 0.55)), 0.33, 'glow_shadow', 'hand_R', seg=(10, 7))
    B.lathe([(0.1, 2.85), (0.15, 2.93), (0.1, 3.0)], 'metal_dark', 'hand_R', seg=7)
    B.pop()
    open_hand(B, 1)


BUILD = {
    'warrior': build_warrior, 'priest': build_priest, 'druid': build_druid, 'rogue': build_rogue,
    'berserker': build_berserker, 'paladin': build_paladin, 'mage': build_mage, 'warlock': build_warlock,
    'hunter': build_hunter,
}

# ------------------------------------------------------------------------------------------------ main

def build(cls):
    reset()
    o = BUILDS[cls]
    base = base_pose(cls)
    B = Body(seed=sum(map(ord, cls)))
    BUILD[cls](B, o, base)
    return finish(B, cls, colors_for(cls), scale=SCALE.get(cls, 1.0), lie=LIE.get(cls, 0.58), glow=GLOW)


KEY = {'idle': 24, 'walk': 6, 'run': 4, 'attack_melee': 9, 'attack_ranged': 10, 'cast': 8, 'heal': 8, 'stunned': 6,
       'death': 24}


def contact(paths, out, cols):
    """Tiles PNGs of one size into a contact sheet."""
    import numpy as np
    tiles = []
    for p in paths:
        im = bpy.data.images.load(p)
        w, h = im.size
        a = np.array(im.pixels[:], dtype=np.float32).reshape(h, w, 4)
        tiles.append(a)
        bpy.data.images.remove(im)
    h, w = tiles[0].shape[:2]
    rows = (len(tiles) + cols - 1) // cols
    big = np.zeros((rows * h, cols * w, 4), dtype=np.float32)
    big[..., 3] = 1
    for i, t in enumerate(tiles):
        r, c = rows - 1 - i // cols, i % cols
        big[r * h:(r + 1) * h, c * w:(c + 1) * w] = t
    im = bpy.data.images.new('sheet', cols * w, rows * h)
    im.pixels = big.ravel()
    im.filepath_raw = out
    im.file_format = 'PNG'
    im.save()
    bpy.data.images.remove(im)


def shots(cls, arm, ob, acts, out, poses):
    preview_vertex_colors([ob])
    studio()
    bpy.context.scene.view_settings.view_transform = 'Standard'   # (so the contact sheets, saved raw, match the stills)
    set_clip(arm, acts[0], 0)
    tmp = os.path.join(out, '_tmp')
    os.makedirs(tmp, exist_ok=True)
    ps = [shoot(os.path.join(tmp, '%s_front.png' % cls), target=(0, 0, 3.5), dist=22, yaw=28, pitch=8, lens=70, size=(640, 860)),
          shoot(os.path.join(tmp, '%s_side.png' % cls), target=(0, 0, 3.5), dist=22, yaw=-80, pitch=6, lens=70, size=(640, 860)),
          shoot(os.path.join(tmp, '%s_back.png' % cls), target=(0, 0, 3.5), dist=22, yaw=205, pitch=14, lens=70, size=(640, 860))]
    contact(ps, os.path.join(out, '%s_turn.png' % cls), 3)
    shoot(os.path.join(out, '%s_face.png' % cls), target=(0, 0, 6.0), dist=9, yaw=22, pitch=4, lens=85, size=(700, 700))
    if poses:
        ps = []
        for a in acts:
            if poses is not True and a.name not in poses:
                continue
            set_clip(arm, a, KEY[a.name])
            dead = a.name == 'death'
            ps.append(shoot(os.path.join(tmp, '%s_%s.png' % (cls, a.name)), target=(-3.0 if dead else 0.5, 0, 1.2 if dead else 3.6),
                            dist=27, yaw=40, pitch=24 if dead else 12, lens=70, size=(520, 600)))
        contact(ps, os.path.join(out, '%s_poses.png' % cls), 5 if len(ps) > 4 else len(ps))
        set_clip(arm, acts[0], 0)


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    out = argv[argv.index('--shots') + 1] if '--shots' in argv else None
    poses, noexport = '--poses' in argv, '--noexport' in argv
    if poses and len(argv) > argv.index('--poses') + 1 and ',' in argv[argv.index('--poses') + 1] + ',':
        nxt = argv[argv.index('--poses') + 1]
        if not nxt.startswith('--') and nxt not in BUILD:
            poses = nxt.split(',')
    classes = [a for a in argv if a in BUILD] or list(BUILD)
    for cls in classes:
        arm, ob, tris, acts = build(cls)
        msg = ''
        if not noexport:
            path = export_glb(os.path.join(ASSETS_REAL, 'hero_%s.glb' % cls), [arm, ob], animations=True)
            msg = '-> %s (%d bytes)' % (path, os.path.getsize(path))
        print('HERO %-10s tris=%5d verts=%5d bones=%d mats=%d %s' % (cls, tris, len(ob.data.vertices), len(arm.data.bones),
                                                                    len(ob.data.materials), msg))
        if '--stats' in argv:
            me = ob.data
            per = {}
            for p in me.polygons:
                n = me.materials[p.material_index].name
                per[n] = per.get(n, 0) + len(p.vertices) - 2
            print('   ', ' '.join('%s=%d' % kv for kv in sorted(per.items(), key=lambda kv: -kv[1])))
        if out:
            os.makedirs(out, exist_ok=True)
            shots(cls, arm, ob, acts, out, poses)


main()
