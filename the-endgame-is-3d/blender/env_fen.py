# The secret level (the fen): marsh scatter and crater models -> assets/env_fen.glb
#
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background --factory-startup \
#       --python the-endgame-is-3d/blender/env_fen.py
#
# The fen has no props in the rules. These are the things the 2D ground paints (lily pads, reeds, bulrushes, bog
# cotton), a few low bog pieces of our own, and the crater a steer's blast leaves. The marsh ground and water are
# built at runtime from g.map.marsh. 1 m = 1 world px, +Z up, water surface at z = 0. See assets/README-fen.md.

import bpy
import bmesh
import math
import os
import random
import sys
from mathutils import Vector, Matrix

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C  # noqa: E402
import env as E  # noqa: E402
from common import fbm, lerp, clamp, paint  # noqa: E402

TAU = math.pi * 2
CRATER_R = 8.0          # nominal crater radius; the rules' k.r is 7..9 -> scale by k.r / 8


def materials():
    m = C.mat
    return {
        'lily_pad': m('lily_pad', '#4f8a3c', 0.7),
        'petal_lilac': m('petal_lilac', '#d8c0e0', 1.0),
        'flower_center': m('flower_center', '#f2b53c', 1.0),
        'reed': m('reed', '#86a548', 1.0),
        'bulrush': m('bulrush', '#5e3f26', 1.0),
        'cotton': m('cotton', '#ecebdc', 1.0),
        'sedge': m('sedge', '#5a7434', 1.0),
        'bark_wet': m('bark_wet', '#4a3a2c', 1.0),
        'wood_rot': m('wood_rot', '#8a7458', 1.0),
        'moss_wet': m('moss_wet', '#6a8a3e', 1.0),
        'mud_rim': m('mud_rim', '#5a4028', 1.0),
        'mud': m('mud', '#35271a', 1.0),
        'water_dark': m('water_dark', '#1f3c40', 0.2),
    }


def reed_paint(h, tip=(1.12, 1.08, 0.8)):
    def fn(co, n, poly):
        t = clamp(co.z / h)
        l = 0.5 + 0.6 * t
        return (l * lerp(1, tip[0], t), l * lerp(1, tip[1], t), l * lerp(1, tip[2], t))
    return fn


def lily_pad(M, name, r, seed, flower=False):
    """A flat round leaf with a notch, floating just above the water (z 0.06..0.14)."""
    rng = random.Random(seed)
    bm = bmesh.new()
    segs = 10
    notch = rng.random() * TAU
    c = bm.verts.new((0, 0, 0.08))
    inner, outer = [], []
    for k in range(segs):
        a = notch + 0.3 + (TAU - 0.6) * k / (segs - 1)
        j = 0.93 + rng.random() * 0.12
        inner.append(bm.verts.new((math.cos(a) * r * 0.6, math.sin(a) * r * 0.6, 0.07)))
        outer.append(bm.verts.new((math.cos(a) * r * j, math.sin(a) * r * j, 0.13)))
    for k in range(segs - 1):
        bm.faces.new([c, inner[k], inner[k + 1]])
        bm.faces.new([inner[k], outer[k], outer[k + 1], inner[k + 1]])
    mats = [M['lily_pad']]
    if flower:
        mats += [M['petal_lilac'], M['flower_center']]
        E.flower_head(bm, (r * 0.15, r * 0.1, 0.32), r * 0.42, 7, 1, 2, cup=0.45)
        E.flower_head(bm, (r * 0.15, r * 0.1, 0.42), r * 0.26, 5, 1, 2, cup=0.8)
    ob = E.bm_to_obj(name, bm, mats, origin=False, recalc=False)

    def fn(co, n, poly):
        if poly.material_index:
            return (1, 1, 1)
        l = 0.78 + 0.3 * clamp(math.hypot(co.x, co.y) / r) + fbm(co * 1.5, 2, seed) * 0.12
        return (l, l, l * 0.9)
    paint(ob, fn)
    C.soft_normals(ob, lambda co: (0, 0, 1), 0.85, mats={0})
    return ob


def reeds(M, name, seed, count=8, h=6.0, spread=0.9, heads=0):
    """A clump of reed blades; with heads > 0, bulrush stalks with brown seed heads stand among them."""
    rng = random.Random(seed)
    bm = bmesh.new()
    for i in range(count):
        a = rng.random() * TAU
        d = math.sqrt(rng.random()) * spread
        hh = h * rng.uniform(0.5, 1.0)
        la = a + rng.uniform(-0.6, 0.6)
        E.blade(bm, (math.cos(a) * d, math.sin(a) * d, 0), hh, rng.uniform(0.42, 0.6), (math.cos(la), math.sin(la)),
                rng.uniform(0.15, 0.4), mi=0, segs=3, twist=rng.uniform(-0.8, 0.8))
    tmp = bmesh.new()
    for i in range(heads):
        a = i / max(1, heads) * TAU + rng.random()
        d = spread * 0.45
        x, y = math.cos(a) * d, math.sin(a) * d
        hh = h * rng.uniform(0.85, 1.05)
        lean = Vector((rng.uniform(-0.1, 0.1), rng.uniform(-0.1, 0.1), 1)).normalized()
        p1 = Vector((x, y, 0)) + lean * (hh - 1.6)
        p2 = Vector((x, y, 0)) + lean * hh
        E.tube(tmp, [(x, y, 0), p1], [0.1, 0.09], segs=3, mi=0, cap_top=False)
        E.tube(tmp, [p1, p1 + lean * 0.2, p2 - lean * 0.2], [0.12, 0.38, 0.38], segs=4, mi=1, cap_top=True)
        E.tube(tmp, [p2 - lean * 0.1, p2 + lean * 0.7], [0.07, 0.02], segs=3, mi=0, cap_top=False)
    bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
    vmap = {}
    for v in tmp.verts:
        vmap[v] = bm.verts.new(v.co)
    for f in tmp.faces:
        nf = bm.faces.new([vmap[v] for v in f.verts])
        nf.material_index = f.material_index
        nf.smooth = True
    tmp.free()
    ob = E.bm_to_obj(name, bm, [M['reed'], M['bulrush']], origin=False, recalc=False)
    rp = reed_paint(h)

    def fn(co, n, poly):
        if poly.material_index == 1:
            l = 0.85 + 0.25 * clamp(n.z * 0.5 + 0.5)
            return (l, l, l)
        return rp(co, n, poly)
    paint(ob, fn)
    C.soft_normals(ob, lambda co: (co.x * 0.3, co.y * 0.3, 1.0), 0.7, mats={0})
    return ob


def bog_cotton(M, name, seed, count=5):
    rng = random.Random(seed)
    bm = bmesh.new()
    for i in range(count):
        a = rng.random() * TAU
        d = math.sqrt(rng.random()) * 0.8
        x, y = math.cos(a) * d, math.sin(a) * d
        h = rng.uniform(1.4, 2.4)
        top = Vector((x + rng.uniform(-0.25, 0.25), y + rng.uniform(-0.25, 0.25), h))
        s = Vector((math.cos(a), math.sin(a), 0)) * 0.06
        bm.faces.new([bm.verts.new(Vector((x, y, 0)) - s), bm.verts.new(Vector((x, y, 0)) + s), bm.verts.new(top + s * 0.6), bm.verts.new(top - s * 0.6)])
        r = rng.uniform(0.3, 0.42)
        vs = [bm.verts.new(top + Vector(o) * r) for o in ((1, 0, 0), (0, 1, 0), (-1, 0, 0), (0, -1, 0))]
        up = bm.verts.new(top + Vector((0, 0, r * 1.2)))
        dn = bm.verts.new(top - Vector((0, 0, r * 0.7)))
        for k in range(4):
            f = bm.faces.new([vs[k], vs[(k + 1) % 4], up])
            f.material_index = 1
            f.smooth = True
            f = bm.faces.new([vs[(k + 1) % 4], vs[k], dn])
            f.material_index = 1
            f.smooth = True
    for i in range(5):
        a = rng.random() * TAU
        E.blade(bm, (math.cos(a) * 0.4, math.sin(a) * 0.4, 0), rng.uniform(0.7, 1.2), 0.2, (math.cos(a), math.sin(a)), 0.5, mi=0, segs=2)
    ob = E.bm_to_obj(name, bm, [M['sedge'], M['cotton']], origin=False, recalc=False)
    rp = reed_paint(2.2)
    paint(ob, lambda co, n, p: (1, 1, 0.97) if p.material_index == 1 else rp(co, n, p))
    C.soft_normals(ob, lambda co: (0, 0, 1), 0.7, mats={0})
    return ob


def sedge_tussock(M, name, seed, r=1.5):
    """A grassy hummock: a low mound with blades spilling over it."""
    rng = random.Random(seed)
    bm = bmesh.new()
    c = bm.verts.new((0, 0, r * 0.55))
    ring, rim = [], []
    for k in range(7):
        a = k / 7 * TAU
        j = 0.85 + rng.random() * 0.3
        ring.append(bm.verts.new((math.cos(a) * r * 0.6 * j, math.sin(a) * r * 0.6 * j, r * 0.42)))
        rim.append(bm.verts.new((math.cos(a) * r * j, math.sin(a) * r * j, 0.0)))
    for k in range(7):
        k2 = (k + 1) % 7
        for vs in ([c, ring[k], ring[k2]], [ring[k], rim[k], rim[k2], ring[k2]]):
            f = bm.faces.new(vs)
            f.smooth = True
    for i in range(12):
        a = rng.random() * TAU
        d = rng.uniform(0.1, 0.8) * r
        E.blade(bm, (math.cos(a) * d, math.sin(a) * d, r * 0.3), rng.uniform(1.4, 2.6), 0.26, (math.cos(a), math.sin(a)),
                rng.uniform(0.5, 1.0), mi=0, segs=3)
    ob = E.bm_to_obj(name, bm, [M['sedge']], origin=False, recalc=False)
    paint(ob, reed_paint(2.6, (1.2, 1.1, 0.7)))
    C.soft_normals(ob, lambda co: (co.x * 0.3, co.y * 0.3, 1.0), 0.7)
    return ob


def fen_wood(M, coll=None):
    """A rotten stump and a half-sunk log, built with the forest's builders in wet colours."""
    import env_forest as F
    M2 = {'bark': M['bark_wet'], 'wood_old': M['wood_rot'], 'moss': M['moss_wet']}
    st = F.stump_mossy(M2, 'fen_stump', 522, r=1.5, h=2.4)
    lg = F.log_mossy(M2, 'fen_log', 523, L=10.0, r=1.2)
    lg.data.transform(Matrix.Translation((0, 0, -0.55)))      # half sunk
    return [st, lg]


def crater(M, name, seed, R=CRATER_R):
    """A blast crater: a ragged ring of thrown-up mud round a dark mud bowl, a few clods outside. Round (the rules'
    circle of radius k.r), radius R at the outer edge of the rim; nothing goes below z = 0."""
    rng = random.Random(seed)
    bm = bmesh.new()
    segs = 14
    prof = [(1.0, 0.03), (0.88, 0.62), (0.74, 0.3), (0.45, 0.1)]      # (radius, height), outside in
    rings = []
    jit = [0.88 + rng.random() * 0.25 for _ in range(segs)]
    for pi, (pr, pz) in enumerate(prof):
        ring = []
        for k in range(segs):
            a = k / segs * TAU
            j = jit[k] if pi == 0 else lerp(1.0, jit[k], 0.5)
            z = pz * (0.7 + rng.random() * 0.6) if pi == 1 else pz
            ring.append(bm.verts.new((math.cos(a) * R * pr * j, math.sin(a) * R * pr * j, z)))
        rings.append(ring)
    c = bm.verts.new((0, 0, 0.06))
    for pi in range(len(prof) - 1):
        for k in range(segs):
            k2 = (k + 1) % segs
            f = bm.faces.new([rings[pi][k], rings[pi][k2], rings[pi + 1][k2], rings[pi + 1][k]])
            f.material_index = 0 if pi < 2 else 1
            f.smooth = True
    for k in range(segs):
        f = bm.faces.new([rings[-1][k], rings[-1][(k + 1) % segs], c])
        f.material_index = 1
        f.smooth = True
    for i in range(4):
        a = rng.random() * TAU
        d = R * rng.uniform(1.05, 1.3)
        r = rng.uniform(0.35, 0.6)
        p = Vector((math.cos(a) * d, math.sin(a) * d, r * 0.5))
        vs = [bm.verts.new(p + Vector(o) * r) for o in ((1, 0, 0), (0, 1, 0), (-1, 0, 0), (0, -1, 0))]
        up = bm.verts.new(p + Vector((0, 0, r * 0.8)))
        for k in range(4):
            f = bm.faces.new([vs[k], vs[(k + 1) % 4], up])
            f.material_index = 0
    ob = E.bm_to_obj(name, bm, [M['mud_rim'], M['mud']], origin=False, recalc=False)

    def fn(co, n, poly):
        if poly.material_index == 1:
            l = 0.75 + 0.35 * clamp(math.hypot(co.x, co.y) / (R * 0.75))
            return (l, l, l)
        l = 0.7 + 0.5 * clamp(co.z / 0.6) + fbm(co * 0.7, 2, seed) * 0.15
        return (l * 1.04, l, l * 0.94)
    paint(ob, fn)
    return ob


def crater_pool(M, name, R=CRATER_R * 0.7):
    """The water that seeps into a crater: a flat dark disc with pale glints. Full size = 70% of the crater radius;
    scale it by (0.1 + 0.6 * min(1, k.t / 2)) / 0.7 as the pool grows."""
    bm = bmesh.new()
    segs = 12
    c = bm.verts.new((0, 0, 0.2))
    mid = [bm.verts.new((math.cos(k / segs * TAU) * R * 0.55, math.sin(k / segs * TAU) * R * 0.55, 0.2)) for k in range(segs)]
    rim = [bm.verts.new((math.cos(k / segs * TAU) * R * (0.93 + 0.07 * math.sin(k * 2.3)), math.sin(k / segs * TAU) * R * (0.93 + 0.07 * math.sin(k * 2.3)), 0.2)) for k in range(segs)]
    for k in range(segs):
        k2 = (k + 1) % segs
        bm.faces.new([c, mid[k], mid[k2]])
        bm.faces.new([mid[k], rim[k], rim[k2], mid[k2]])
    ob = E.bm_to_obj(name, bm, [M['water_dark']], origin=False, recalc=False)

    def fn(co, n, poly):
        g = 1.0 + 0.9 * clamp(fbm(Vector((co.x * 0.5, co.y * 1.4, 0)), 2, 3.0) * 2.2 - 0.25)
        return (g, g, g)
    paint(ob, fn)
    return ob


def build(coll=None):
    M = materials()
    objs = [
        lily_pad(M, 'lily_pad_1', 1.6, 601),
        lily_pad(M, 'lily_pad_2', 2.3, 602),
        lily_pad(M, 'lily_pad_flower', 2.1, 603, flower=True),
        reeds(M, 'reed_1', 611, 8, 6.0),
        reeds(M, 'reed_2', 612, 6, 4.5, 0.7),
        reeds(M, 'reed_3', 613, 11, 7.5, 1.2),
        reeds(M, 'bulrush_1', 621, 5, 5.5, 0.8, heads=2),
        reeds(M, 'bulrush_2', 622, 4, 7.0, 0.7, heads=2),
        bog_cotton(M, 'bog_cotton', 631),
        sedge_tussock(M, 'sedge_tussock', 641),
    ] + fen_wood(M) + [
        crater(M, 'crater_1', 651),
        crater(M, 'crater_2', 652),
        crater_pool(M, 'crater_pool'),
    ]
    for o in objs:
        C.link(o, coll)
    return objs


def main():
    import env_forest as F
    C.reset_scene()
    objs = build()
    path = os.path.join(C.ASSETS, 'env_fen.glb')
    C.export_glb(path, objs)
    F.report(objs)
    print('WROTE', path, os.path.getsize(path), 'bytes')


if __name__ == '__main__':
    main()
