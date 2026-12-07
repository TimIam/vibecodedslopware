# The Clearing's scenery (env.glb) and the loot / projectile props (props.glb) for The Endgame is 3D.
#
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background --factory-startup \
#       --python the-endgame-is-3d/blender/env.py
#
# Everything is procedural and seeded, so a rebuild gives the same meshes. 1 m = 1 world px, +Z up, origin at the
# ground contact. See assets/README-env.md for names, sizes and how the engine should place them.
# env_stage.py imports build_env() / build_props() from here to lay out Level 1 for a preview render.

import bpy
import bmesh
import math
import os
import random
import sys
from mathutils import Vector, Matrix

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C  # noqa: E402
from common import fbm, n3, lerp, clamp, smoothstep, paint, hex_rgb  # noqa: E402

TAU = math.pi * 2


# ------------------------------------------------------------------------------------------------ materials (by role)

def materials():
    M = C.mat
    return {
        'stone': M('stone', '#c2b79c', 0.95),
        'stone_dark': M('stone_dark', '#8a8574', 0.95),
        'moss': M('moss', '#7a9a45', 1.0),
        'lichen': M('lichen', '#d6cf8a', 1.0),
        'bark': M('bark', '#6b4a33', 1.0),
        'leaf': M('leaf', '#7bb35c', 1.0),          # oak crowns
        'leaf_pine': M('leaf_pine', '#4d8a52', 1.0),  # pine needles: deeper, bluer
        'leaf_bush': M('leaf_bush', '#79ad58', 1.0),
        'grass': M('grass', '#9cc95e', 1.0),
        'petal_white': M('petal_white', '#fbf6ea', 1.0),
        'petal_yellow': M('petal_yellow', '#f6e08a', 1.0),
        'petal_pink': M('petal_pink', '#f2b8c6', 1.0),
        'petal_blue': M('petal_blue', '#a9c4ee', 1.0),
        'flower_center': M('flower_center', '#f2b53c', 1.0),
    }


def prop_materials():
    M = C.mat
    return {
        'metal': M('metal', '#c9ccd4', 0.35, 0.8),
        'metal_dark': M('metal_dark', '#6d7280', 0.5, 0.7),
        'gold': M('gold', '#ffd75a', 0.3, 0.9),
        'wood': M('wood', '#8a5a32', 0.9),
        'leather': M('leather', '#6b4528', 0.85),
        'cloth_red': M('cloth_red', '#b8332a', 0.9),
        'feather': M('feather', '#f4efe2', 1.0),
        'gem': M('gem', '#7fe0d0', 0.2, 0.0, '#7fe0d0', 0.6),
        'frost': M('frost', '#bfe6ff', 0.15, 0.0, '#9fd8ff', 1.5),
        'frost_core': M('frost_core', '#ffffff', 0.1, 0.0, '#e8f8ff', 3.0),
        'shadow': M('shadow', '#5a2f86', 0.6, 0.0, '#7a3fc0', 1.2),
        'shadow_core': M('shadow_core', '#1b0f2a', 0.8, 0.0, '#2a1240', 0.4),
        'stone': C.mat('stone', '#b8b09a', 0.95),
        'moss': C.mat('moss', '#7a9a45', 1.0),
        'grass': C.mat('grass', '#8cbf5a', 1.0),
    }


# ------------------------------------------------------------------------------------------------ geometry helpers

def ico(bm, sub, r=1.0, at=(0, 0, 0), scale=(1, 1, 1), mi=0):
    tmp = bmesh.new()
    bmesh.ops.create_icosphere(tmp, subdivisions=sub, radius=r)
    for v in tmp.verts:
        v.co = Vector((v.co.x * scale[0] + at[0], v.co.y * scale[1] + at[1], v.co.z * scale[2] + at[2]))
    return merge(bm, tmp, mi)


def merge(bm, tmp, mi=0):
    """Copy tmp's geometry into bm (material index mi); returns the new verts."""
    vmap = {}
    for v in tmp.verts:
        vmap[v] = bm.verts.new(v.co)
    for f in tmp.faces:
        nf = bm.faces.new([vmap[v] for v in f.verts])
        nf.material_index = mi
        nf.smooth = True
    tmp.free()
    return list(vmap.values())


def tube(bm, pts, radii, segs=8, mi=0, cap_top=True, cap_bottom=False, twist=0.0):
    """Rings of `segs` verts along a polyline, parallel-transported so they don't twist."""
    pts = [Vector(p) for p in pts]
    rings = []
    u = None
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        if u is None:
            u = t.orthogonal().normalized()
        else:
            u = (u - t * u.dot(t)).normalized()
        w = t.cross(u)
        r = radii[i]
        ring = []
        for k in range(segs):
            a = k / segs * TAU + twist * i
            ring.append(bm.verts.new(p + (u * math.cos(a) + w * math.sin(a)) * r))
        rings.append(ring)
    for i in range(len(rings) - 1):
        a, b = rings[i], rings[i + 1]
        for k in range(segs):
            f = bm.faces.new([a[k], a[(k + 1) % segs], b[(k + 1) % segs], b[k]])
            f.material_index = mi
            f.smooth = True
    if cap_top:
        tip = bm.verts.new(pts[-1] + (pts[-1] - pts[-2]).normalized() * radii[-1] * 0.6)
        r = rings[-1]
        for k in range(segs):
            f = bm.faces.new([r[k], r[(k + 1) % segs], tip])
            f.material_index = mi
            f.smooth = True
    if cap_bottom:
        r = rings[0]
        f = bm.faces.new(list(reversed(r)))
        f.material_index = mi
    return rings


def bez(p0, p1, p2, n):
    out = []
    for i in range(n + 1):
        t = i / n
        out.append(Vector(p0) * (1 - t) ** 2 + Vector(p1) * 2 * t * (1 - t) + Vector(p2) * t * t)
    return out


def finish(ob, mats_order, coll=None):
    """Attach materials in order, recalc normals, origin at ground contact."""
    for m in mats_order:
        ob.data.materials.append(m)
    return ob


def bm_to_obj(name, bm, mats_order, coll=None, origin=True, recalc=True):
    if recalc:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = C.mesh_obj(name, bm, mats_order, coll)
    if origin:
        C.set_origin_base(ob)
    return ob


def blob_mesh(name, balls, res=0.45, thresh=0.6, stiff=2.0, target_tris=2400, bumps=0.0, bump_freq=0.5, seed=0):
    """Metaball cluster -> mesh, optional lumpy displacement, decimated to about target_tris."""
    mb = bpy.data.metaballs.new('mbdata_' + name)
    mb.resolution = res
    mb.render_resolution = res
    mb.threshold = thresh
    for c, r in balls:
        e = mb.elements.new()
        e.co = Vector(c)
        e.radius = r
        e.stiffness = stiff
    tmp = bpy.data.objects.new('mb' + name.replace('_', '').replace('.', ''), mb)
    bpy.context.scene.collection.objects.link(tmp)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg))
    bpy.data.objects.remove(tmp)
    bpy.data.metaballs.remove(mb)
    me.name = name
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    if bumps:
        bm = bmesh.new()
        bm.from_mesh(me)
        bm.normal_update()
        for v in bm.verts:
            d = fbm(v.co * bump_freq, 2, seed)
            v.co += v.normal * d * bumps
        bm.to_mesh(me)
        bm.free()
    tris = C.tri_count(ob)
    if tris > target_tris:
        mod = ob.modifiers.new('dec', 'DECIMATE')
        mod.ratio = target_tris / tris
        C.apply_modifiers(ob)
    C.smooth(ob)
    return ob


def drop_islands(ob, keep=0.15):
    """Delete loose parts smaller than keep x the biggest (stray metaball droplets)."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    seen, parts = set(), []
    for v in bm.verts:
        if v in seen:
            continue
        comp, stack = [], [v]
        seen.add(v)
        while stack:
            a = stack.pop()
            comp.append(a)
            for e in a.link_edges:
                b = e.other_vert(a)
                if b not in seen:
                    seen.add(b)
                    stack.append(b)
        parts.append(comp)
    big = max(len(p) for p in parts)
    dead = [v for p in parts if len(p) < big * keep for v in p]
    if dead:
        bmesh.ops.delete(bm, geom=dead, context='VERTS')
    bm.to_mesh(ob.data)
    bm.free()


def nearest_ball(co, balls):
    best, bi = 1e9, 0
    for i, (c, r) in enumerate(balls):
        d = (Vector(c) - co).length - r
        if d < best:
            best, bi = d, i
    return bi


# ------------------------------------------------------------------------------------------------ rocks A and B

def boulder_bm(R, seed, lump=0.22, sub=4, sink=0.35, planes=4, chisel=0.55):
    """A soft boulder: a lumpy ellipsoid, a few broad chiselled facets (rounded off), a flat-ish underside.
    Each vert keeps its pre-displacement direction in a layer so moss can be laid out on the smooth shape."""
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0)
    rng = random.Random(int(seed * 1000))
    cuts = []
    for i in range(planes):
        a = rng.random() * TAU
        el = rng.uniform(-0.1, 0.9)
        cuts.append((Vector((math.cos(a) * math.cos(el), math.sin(a) * math.cos(el), math.sin(el))), rng.uniform(0.72, 0.86)))
    dl = bm.verts.layers.float_vector.new('dir')
    for v in bm.verts:
        d = v.co.normalized()
        n = fbm(d * 1.1, 3, seed) * lump + n3(d * 2.7, seed + 3) * 0.05
        p = d * (1 + n)
        # chisel: soft-min against a few planes, so broad flat faces with rounded edges
        for nn, dist in cuts:
            over = p.dot(nn) - dist
            if over > 0:
                p -= nn * over * chisel
        p = Vector((p.x * R[0], p.y * R[1], p.z * R[2]))
        if p.z < 0:
            p.z *= 0.35
        v.co = p
        v[dl] = d
    zmin = min(v.co.z for v in bm.verts)
    for v in bm.verts:
        v.co.z -= zmin + sink
    for f in bm.faces:
        f.smooth = True
    return bm


def vote(bm, mi, other=0, passes=2):
    """Majority filter on face materials (between mi and other) to clear speckles."""
    for _ in range(passes):
        change = []
        for f in bm.faces:
            if f.material_index not in (mi, other):
                continue
            nb = [g for e in f.edges for g in e.link_faces if g is not f]
            same = sum(1 for g in nb if g.material_index == f.material_index)
            if nb and same < len(nb) / 2:
                change.append((f, other if f.material_index == mi else mi))
        for f, m in change:
            f.material_index = m


def mossify(bm, seed, up=0.42, wob=0.35, push=0.16, mi=1, side=None, freq=0.22):
    """A coherent moss cap: faces whose smooth direction points up (plus low-frequency noise) become moss and swell."""
    bm.normal_update()
    dl = bm.verts.layers.float_vector.get('dir')
    moss_verts = set()
    for f in bm.faces:
        if f.material_index != 0:
            continue
        c = f.calc_center_median()
        d = Vector((0, 0, 0))
        for v in f.verts:
            d += Vector(v[dl]) if dl else v.normal
        d.normalize()
        k = d.z + fbm(c * freq, 2, seed) * wob
        if side is not None:
            k += d.dot(Vector(side).normalized()) * 0.35
        if k > up and c.z > 0.6:
            f.material_index = mi
    vote(bm, mi, 0, 3)
    for f in bm.faces:
        if f.material_index == mi:
            moss_verts.update(f.verts)
    for v in moss_verts:
        edge = any(g.material_index != mi for g in v.link_faces)
        v.co += v.normal * push * (0.35 if edge else 1.0) * (0.7 + 0.6 * abs(n3(v.co * 0.9, seed + 9)))


def rock_paint(seed, moss_mi=1):
    def fn(co, n, poly):
        if poly.material_index == moss_mi:
            l = 0.82 + 0.18 * clamp(n.z) + fbm(co * 0.9, 2, seed + 5) * 0.25
            yel = clamp(fbm(co * 0.35, 2, seed + 11) * 1.5 + 0.2)
            return (l * (1.0 + 0.08 * yel), l, l * (0.85 - 0.1 * yel))
        ao = 0.62 + 0.38 * smoothstep(-0.2, 1.4, co.z)
        streak = fbm(Vector((co.x * 0.4, co.y * 0.4, co.z * 1.6)), 3, seed) * 0.22
        warm = fbm(co * 0.25, 2, seed + 2) * 0.12
        l = clamp(ao * (0.95 + streak), 0, 1.15)
        return (l * (1 + warm), l, l * (1 - warm * 0.6))
    return fn


def flower_head(bm, at, r, petals, mi_petal, mi_center, tilt=(0, 0, 1), cup=0.15):
    """A flat flower facing `tilt`: round-tipped petals round a small domed centre."""
    up = Vector(tilt).normalized()
    u = up.orthogonal().normalized()
    w = up.cross(u)
    at = Vector(at)

    def P(ang, rr, lift):
        return at + (u * math.cos(ang) + w * math.sin(ang)) * rr + up * lift

    sp = TAU / petals
    c = bm.verts.new(at + up * r * 0.18)
    valleys = [bm.verts.new(P(k * sp - sp / 2, r * 0.3, r * 0.08)) for k in range(petals)]
    for k in range(petals):
        a0 = k * sp
        sl = bm.verts.new(P(a0 - sp * 0.3, r * 0.78, cup * r * 0.8))
        tp = bm.verts.new(P(a0, r, cup * r))
        sr = bm.verts.new(P(a0 + sp * 0.3, r * 0.78, cup * r * 0.8))
        f = bm.faces.new([valleys[k], sl, tp, sr, valleys[(k + 1) % petals]])
        f.material_index = mi_petal
        f.smooth = True
        f2 = bm.faces.new([c, valleys[k], valleys[(k + 1) % petals]])
        f2.material_index = mi_center
        f2.smooth = True


def blade(bm, base, height, width, lean_dir, lean, mi, segs=3, twist=0.0):
    """A tapered bent grass blade: 2 verts per level, a point at the tip."""
    base = Vector(base)
    d = Vector((lean_dir[0], lean_dir[1], 0)).normalized()
    side = Vector((-d.y, d.x, 0))
    side = (side * math.cos(twist) + Vector((0, 0, 1)).cross(side) * math.sin(twist) * 0.3).normalized()
    rows = []
    for i in range(segs + 1):
        t = i / segs
        p = base + Vector((0, 0, height * t)) + d * lean * height * t * t
        p.z -= lean * height * 0.25 * t * t * t
        wd = width * (1 - t) ** 0.8
        if i == segs:
            rows.append([bm.verts.new(p)])
        else:
            rows.append([bm.verts.new(p - side * wd / 2), bm.verts.new(p + side * wd / 2)])
    for i in range(segs):
        a, b = rows[i], rows[i + 1]
        if len(b) == 1:
            f = bm.faces.new([a[0], a[1], b[0]])
        else:
            f = bm.faces.new([a[0], a[1], b[1], b[0]])
        f.material_index = mi
        f.smooth = True


def rock_a(M):
    """ROCK: a big round old boulder, a thick moss cap like a beret, a tuft and two flowers growing out of it."""
    bm = boulder_bm((5.0, 4.3, 3.9), seed=3.0, lump=0.2)
    mossify(bm, seed=3.0, up=0.38, wob=0.45, push=0.3)
    # a companion pebble at its foot, and a tuft + flowers on the cap
    peb = boulder_bm((1.3, 1.1, 0.9), seed=8.0, lump=0.25, sub=2, sink=0.25)
    for v in peb.verts:
        v.co += Vector((3.6, -3.4, 0))
    merge(bm, peb, 0)
    top = max(v.co.z for v in bm.verts)
    rng = random.Random(11)
    for i in range(9):
        a = rng.random() * TAU
        blade(bm, (0.6 + math.cos(a) * 0.3, 0.4 + math.sin(a) * 0.3, top - 0.25), 1.1 + rng.random() * 0.6, 0.22,
              (math.cos(a), math.sin(a)), 0.35, mi=2)
    flower_head(bm, (1.1, 0.0, top + 0.55), 0.36, 5, 3, 4)
    flower_head(bm, (0.1, 0.9, top + 0.75), 0.3, 5, 3, 4, tilt=(-0.3, 0.2, 1))
    for at in ((1.1, 0.0, top - 0.2), (0.1, 0.9, top - 0.2)):
        blade(bm, at, 0.85, 0.07, (0, 1), 0.05, mi=2, segs=2)
    ob = bm_to_obj('rockA', bm, [M['stone'], M['moss'], M['grass'], M['petal_white'], M['flower_center']])
    paint(ob, combo_paint({0: rock_paint(3.0), 1: rock_paint(3.0), 2: grass_paint(), 3: flat(1.0), 4: flat(1.0)}))
    return ob


def rock_b(M):
    """OTHER ROCK: a taller boulder split down the middle, moss down its shady side, a little sapling in the crack."""
    bm = bmesh.new()
    for side, sd in ((-1, 7.0), (1, 9.0)):
        half = boulder_bm((2.6, 3.9, 4.4), seed=sd, lump=0.18)
        for v in half.verts:
            v.co.x = v.co.x * 0.95 + side * 2.15
            # flatten the faces of the cleft
            if v.co.x * side < 0.55:
                v.co.x = side * (0.55 + (v.co.x * side - 0.55) * 0.18)
            v.co.z *= 1.0 + side * 0.06
            # lean each half outward a touch
            v.co.x += side * v.co.z * 0.06
        merge(bm, half, 0)
    mossify(bm, seed=7.0, up=0.55, wob=0.45, push=0.18, side=(0, 1, 0.2))
    # sapling: thin crooked stem from the crack with a tuft of round leaves
    stem = bez((0, 0.2, 1.0), (0.2, 0.0, 4.6), (0.9, -0.3, 6.3), 6)
    tube(bm, stem, [0.16 - 0.018 * i for i in range(7)], segs=5, mi=2)
    rng = random.Random(4)
    for i in range(7):
        a = rng.random() * TAU
        c = Vector((0.9, -0.3, 6.3)) + Vector((math.cos(a) * 0.7, math.sin(a) * 0.7, rng.random() * 0.8 - 0.2))
        ico(bm, 1, 0.55 + rng.random() * 0.25, at=c, scale=(1, 1, 0.8), mi=3)
    ob = bm_to_obj('rockB', bm, [M['stone'], M['moss'], M['bark'], M['leaf']])
    paint(ob, combo_paint({0: rock_paint(7.0), 1: rock_paint(7.0), 2: flat(0.9), 3: leaf_ball_paint(7.0)}))
    return ob


def flat(l):
    return lambda co, n, poly: (l, l, l)


def combo_paint(by_mi):
    def fn(co, n, poly):
        f = by_mi.get(poly.material_index)
        return f(co, n, poly) if f else (1, 1, 1)
    return fn


def grass_paint(h=1.6):
    def fn(co, n, poly):
        t = clamp(co.z / h)
        l = 0.7 + 0.4 * t
        return (l * (1 + 0.12 * t), l * (1 + 0.04 * t), l * (1 - 0.2 * t))
    return fn


def leaf_ball_paint(seed):
    def fn(co, n, poly):
        l = 0.72 + 0.28 * clamp(n.z * 0.5 + 0.5) + fbm(co * 0.8, 2, seed) * 0.15
        return (l, l, l * 0.95)
    return fn


# ------------------------------------------------------------------------------------------------ henge

def standing_stone(M, name, h, w, d, seed, lean=0.06):
    """A weathered menhir: a tall rounded slab with a few hewn faces, a slanted top, moss creeping up from the grass
    and sitting on the top, pale lichen rosettes on the sides."""
    rng = random.Random(int(seed * 100))
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1.0)
    cuts = [(Vector((0, 1, 0)), 0.5), (Vector((0, -1, 0.1)).normalized(), 0.5), (Vector((1, 0, 0.1)).normalized(), 0.74),
            (Vector((-1, 0, 0.05)).normalized(), 0.78), (Vector((rng.choice((-0.45, 0.45)), 0.05, 1)).normalized(), 0.8), (Vector((0, 0, 1)), 0.86),
            (Vector((0.7, 0.7, 0)).normalized(), 0.8), (Vector((-0.7, -0.6, 0.2)).normalized(), 0.78)]
    for v in bm.verts:
        dv = v.co.normalized()
        p = dv * (1 + fbm(dv * 1.3, 3, seed) * 0.12)
        for nn, dist in cuts:
            over = p.dot(nn) - dist
            if over > 0:
                p -= nn * over * 0.9
        z01 = clamp(p.z * 0.5 + 0.5)
        taper = lerp(1.06, 0.84, z01 ** 1.6)
        p = Vector((p.x * w / 2 * taper, p.y * d / 2 * lerp(1.0, 0.82, z01), p.z * h / 2 + h / 2))
        if p.z < 0.8:
            p.x *= 1 + (0.8 - p.z) * 0.12
            p.y *= 1 + (0.8 - p.z) * 0.12
        p += dv * n3(p * 1.4, seed + 1) * 0.07
        p.x += p.z * lean
        v.co = p
    for f in bm.faces:
        f.smooth = True
    bm.normal_update()
    for f in bm.faces:
        c = f.calc_center_median()
        base_moss = c.z < 1.2 + fbm(c * 0.25, 2, seed + 4) * 1.6
        # a full cap of sunlit moss on the slanted top (it is what the game camera sees, looking down)
        top_moss = f.normal.z > 0.12 + fbm(c * 0.4, 2, seed + 6) * 0.3 and c.z > h * 0.55
        lich = fbm(c * 0.45, 2, seed + 8) > 0.25 and abs(f.normal.z) < 0.75
        f.material_index = 1 if (base_moss or top_moss) else 2 if lich else 0
    vote(bm, 1, 0, 4)
    vote(bm, 2, 0, 3)
    vote(bm, 1, 2, 2)
    zmin = min(v.co.z for v in bm.verts)
    for v in bm.verts:
        v.co.z -= zmin + 0.35
    ob = bm_to_obj(name, bm, [M['stone'], M['moss'], M['lichen']], origin=False)
    C.set_origin_base(ob, drop_to_ground=False)
    paint(ob, stone_paint(seed, h))
    return ob


def stone_paint(seed, h):
    def fn(co, n, poly):
        mi = poly.material_index
        if mi == 1:
            # moss: shady and deep at the foot, bright and a touch yellow where it faces the sky (the cap on top)
            up = clamp(n.z) * smoothstep(h * 0.4, h * 0.8, co.z)
            l = 0.74 + fbm(co * 1.1, 2, seed) * 0.16 + 0.42 * up
            return (l * (1 + 0.1 * up), l * (1 + 0.04 * up), l * (0.9 - 0.25 * up))
        if mi == 2:
            l = 0.9 + fbm(co * 2.0, 2, seed + 3) * 0.2
            return (l, l * 0.97, l * 0.85)
        ao = 0.66 + 0.34 * smoothstep(0, h * 0.7, co.z)
        streak = fbm(Vector((co.x * 0.5, co.y * 0.5, co.z * 0.12)), 3, seed + 2) * 0.25
        l = ao * (0.97 + streak)
        warm = fbm(co * 0.3, 2, seed + 7) * 0.1
        return (l * (1 + warm), l, l * (1 - warm))
    return fn


def cairn(M):
    bm = bmesh.new()
    rng = random.Random(21)
    stones = [  # (x, y, z, rx, ry, rz)
        (-1.15, 0.35, 0.45, 1.25, 1.05, 0.7), (1.05, 0.45, 0.4, 1.15, 1.0, 0.62), (0.0, -0.95, 0.4, 1.1, 0.95, 0.6),
        (-0.25, 0.05, 1.45, 1.05, 0.9, 0.58), (0.35, -0.1, 2.35, 0.8, 0.7, 0.48), (0.15, 0.0, 3.1, 0.52, 0.46, 0.38),
        (0.2, 0.05, 3.62, 0.3, 0.27, 0.22),
    ]
    for i, (x, y, z, rx, ry, rz) in enumerate(stones):
        peb = boulder_bm((rx, ry, rz), seed=30 + i, lump=0.18, sub=2, sink=0)
        zmin = min(v.co.z for v in peb.verts)
        zmax = max(v.co.z for v in peb.verts)
        rot = Matrix.Rotation(rng.random() * TAU, 4, 'Z') @ Matrix.Rotation((rng.random() - 0.5) * 0.25, 4, 'X')
        for v in peb.verts:
            v.co.z -= (zmin + zmax) / 2
            v.co = rot @ v.co + Vector((x, y, z))
        merge(peb_target := bm, peb, 0)
    # moss on the bottom ring
    bm.normal_update()
    for f in bm.faces:
        c = f.calc_center_median()
        if (c.z < 0.55 and f.normal.z > -0.2 and fbm(c * 1.2, 2, 5) > -0.05) or (f.normal.z > 0.75 and fbm(c * 1.5, 2, 9) > 0.2):
            f.material_index = 1
    vote(bm, 1, 0, 2)
    ob = bm_to_obj('cairn', bm, [M['stone'], M['moss']])
    paint(ob, combo_paint({0: rock_paint(30.0), 1: rock_paint(30.0)}))
    return ob


# ------------------------------------------------------------------------------------------------ trees

def pine(M, name, H, R, seed, tiers=7):
    rng = random.Random(seed)
    bm = bmesh.new()
    # trunk with a little root flare
    tp = [Vector((0, 0, -0.3)), Vector((0, 0, 0.6)), Vector((0, 0, H * 0.3)), Vector((0, 0, H * 0.7))]
    tube(bm, tp, [R * 0.17, R * 0.12, R * 0.09, R * 0.05], segs=7, mi=0, cap_top=True)
    segs = 18
    z_lo, z_hi = H * 0.17, H * 0.98
    for i in range(tiers):
        t = i / (tiers - 1)
        rad = lerp(R, R * 0.2, t ** 0.85) * (0.92 + rng.random() * 0.16)
        top = lerp(z_lo + (z_hi - z_lo) * 0.22, z_hi, t ** 0.95)
        th = lerp(H * 0.3, H * 0.2, t)
        bot = top - th
        ph = rng.random() * TAU
        apex = bm.verts.new((rng.uniform(-0.1, 0.1), rng.uniform(-0.1, 0.1), top))
        mid, rim, und = [], [], []
        for k in range(segs):
            a = k / segs * TAU
            sc = 1 + 0.14 * math.sin(a * 5 + ph) + 0.08 * math.sin(a * 9 + ph * 2) + (rng.random() - 0.5) * 0.08
            droop = 0.25 * math.sin(a * 5 + ph + 1.2)
            ca, sa = math.cos(a), math.sin(a)
            mid.append(bm.verts.new((ca * rad * 0.55 * sc, sa * rad * 0.55 * sc, top - th * 0.48)))
            rim.append(bm.verts.new((ca * rad * sc, sa * rad * sc, bot - droop)))
            und.append(bm.verts.new((ca * rad * 0.6 * sc, sa * rad * 0.6 * sc, bot + th * 0.18)))
        core = bm.verts.new((0, 0, bot + th * 0.35))
        for k in range(segs):
            k2 = (k + 1) % segs
            for vs in ([apex, mid[k], mid[k2]], [mid[k], rim[k], rim[k2], mid[k2]], [rim[k], und[k], und[k2], rim[k2]],
                       [und[k], core, und[k2]]):
                f = bm.faces.new(vs)
                f.material_index = 1
                f.smooth = True
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = C.mesh_obj(name, bm, [M['bark'], M['leaf_pine']])
    C.set_origin_base(ob, drop_to_ground=False)
    me = ob.data
    zmin = min(v.co.z for v in me.vertices)
    me.transform(Matrix.Translation((0, 0, -zmin - 0.3)))

    def fn(co, n, poly):
        if poly.material_index == 0:
            l = 0.75 + 0.25 * clamp(co.z / 3)
            return (l, l, l)
        r = math.hypot(co.x, co.y)
        up = clamp(n.z * 0.5 + 0.5)
        l = 0.6 + 0.3 * up + 0.15 * clamp(co.z / H) + fbm(co * 0.5, 2, seed) * 0.1
        tip = smoothstep(0.6, 1.0, r / max(0.1, R))
        return (l * (1 + 0.05 * tip), l * (1 + 0.04 * tip), l * (1 - 0.04 * tip))
    paint(ob, fn)
    C.soft_normals(ob, lambda co: (co.x, co.y, max(0.4, math.hypot(co.x, co.y) * 0.8)), 0.55, mats={1})
    return ob


def oak(M, name, H, crown_r, seed, trunk_lean=(0.6, 0.2)):
    """A big soft broadleaf: a stout trunk with root flares forking into limbs, under a wide billowing crown of cloud
    lobes (bigger lobes round the rim, smaller ones bubbling on top), wider than it is tall, flat-ish underneath."""
    rng = random.Random(seed)
    bm = bmesh.new()
    lx, ly = trunk_lean
    ch = crown_r * 0.7                        # crown half-height
    zc = H - ch * 1.05                        # crown centre
    fork = Vector((lx, ly, zc - ch * 0.75))
    rb = crown_r * 0.15
    tube(bm, bez((0, 0, -0.3), (lx * 0.1, ly * 0.1, fork.z * 0.5), fork, 5),
         [rb * 1.15, rb * 0.92, rb * 0.82, rb * 0.76, rb * 0.72, rb * 0.7], segs=10, mi=0, cap_top=False)
    for k in range(5):
        a = k / 5 * TAU + 0.4 + rng.uniform(-0.2, 0.2)
        tube(bm, [(math.cos(a) * rb * 0.3, math.sin(a) * rb * 0.3, rb * 1.6), (math.cos(a) * rb * 1.2, math.sin(a) * rb * 1.2, rb * 0.35),
                  (math.cos(a) * rb * 2.1, math.sin(a) * rb * 2.1, -0.3)], [rb * 0.5, rb * 0.36, rb * 0.16], segs=6, mi=0)
    crown_c = Vector((lx, ly, zc))
    limbs = []
    nl = 5
    for k in range(nl):
        a = k / nl * TAU + rng.random() * 0.6
        end = crown_c + Vector((math.cos(a) * crown_r * 0.38, math.sin(a) * crown_r * 0.38, rng.uniform(-0.45, 0.1) * ch))
        mid = fork + (end - fork) * 0.5 + Vector((0, 0, ch * 0.2))
        tube(bm, bez(fork, mid, end, 4), [rb * 0.62, rb * 0.5, rb * 0.4, rb * 0.3, rb * 0.2], segs=7, mi=0)
        limbs.append(end)
    # crown lobes: (centre, radius, flatten)
    lobes = [(crown_c + Vector((0, 0, ch * 0.15)), crown_r * 0.6, 0.8)]
    nr = 7
    for k in range(nr):
        a = k / nr * TAU + rng.uniform(-0.25, 0.25)
        rr = crown_r * rng.uniform(0.55, 0.68)
        lobes.append((crown_c + Vector((math.cos(a) * rr, math.sin(a) * rr, rng.uniform(-0.35, 0.05) * ch)),
                      crown_r * rng.uniform(0.36, 0.46), 0.82))
    for k in range(4):
        a = k / 4 * TAU + rng.uniform(0, 1.2)
        rr = crown_r * rng.uniform(0.2, 0.42)
        lobes.append((crown_c + Vector((math.cos(a) * rr, math.sin(a) * rr, ch * rng.uniform(0.35, 0.6))),
                      crown_r * rng.uniform(0.32, 0.4), 0.85))
    for k in range(12):
        a = rng.random() * TAU
        el = rng.uniform(0.25, 1.1)
        d = Vector((math.cos(a) * math.cos(el), math.sin(a) * math.cos(el), math.sin(el) * 0.85))
        lobes.append((crown_c + Vector((d.x * crown_r * 0.7, d.y * crown_r * 0.7, d.z * ch * 0.85)),
                      crown_r * rng.uniform(0.17, 0.25), 0.9))
    mb = bpy.data.metaballs.new('mb' + name)
    mb.resolution = crown_r / 11.0
    mb.render_resolution = mb.resolution
    mb.threshold = 0.6
    for c, r, fl in lobes:
        e = mb.elements.new()
        e.co = c
        e.radius = r
        e.stiffness = 2.2
    tmp = bpy.data.objects.new('mbobj' + name.replace('_', ''), mb)
    bpy.context.scene.collection.objects.link(tmp)
    dg = bpy.context.evaluated_depsgraph_get()
    cme = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg))
    bpy.data.objects.remove(tmp)
    bpy.data.metaballs.remove(mb)
    crown = bpy.data.objects.new(name + '_crown', cme)
    bpy.context.scene.collection.objects.link(crown)
    drop_islands(crown)
    sm = crown.modifiers.new('sm', 'SMOOTH')
    sm.factor = 0.5
    sm.iterations = 3
    C.apply_modifiers(crown)
    tris = C.tri_count(crown)
    print('CROWN', name, tris)
    if tris > 2500:
        dm = crown.modifiers.new('dec', 'DECIMATE')
        dm.ratio = 2500 / tris
        C.apply_modifiers(crown)
    cm = crown.data
    floor = crown_c.z - ch * 0.55
    for v in cm.vertices:
        v.co.z = crown_c.z + (v.co.z - crown_c.z) * 0.85
        if v.co.z < floor:
            v.co.z = lerp(v.co.z, floor, 0.55)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    trunk = C.mesh_obj(name, bm, [M['bark'], M['leaf']])
    crown.data.materials.append(M['bark'])
    crown.data.materials.append(M['leaf'])
    for p in crown.data.polygons:
        p.material_index = 1
    ob = C.join([trunk, crown], name)
    C.smooth(ob)
    me = ob.data
    zmin = min(v.co.z for v in me.vertices)
    me.transform(Matrix.Translation((0, 0, -zmin - 0.3)))
    crown_c.z -= zmin + 0.3
    centres = [(c - Vector((0, 0, zmin + 0.3)), r) for c, r, fl in lobes]

    def fn(co, n, poly):
        if poly.material_index == 0:
            l = 0.72 + 0.28 * clamp(co.z / 4)
            return (l, l * 0.97, l * 0.93)
        rel = co - crown_c
        up = clamp(n.z * 0.5 + 0.5)
        outer = clamp(rel.length / (crown_r * 1.05))
        # each lobe a touch different: some sun-kissed yellow, some cooler
        bi = nearest_ball(co, centres)
        hue = ((bi * 2654435761) % 9 - 4) / 4
        l = 0.5 + 0.32 * up + 0.25 * outer + fbm(co * 0.3, 2, seed) * 0.08
        return (l * (1 + 0.07 * hue), l * (1 + 0.025 * hue), l * (1 - 0.08 * hue))
    paint(ob, fn)
    C.soft_normals(ob, lambda co: (co - crown_c) * Vector((1, 1, 1.3)), 0.6, mats={1})
    return ob


def bush(M, name, seed, size=1.0, blossoms=None):
    rng = random.Random(seed)
    balls = []
    for k in range(rng.randint(5, 7)):
        a = rng.random() * TAU
        d = rng.uniform(0.3, 1.3) * size
        balls.append(((math.cos(a) * d, math.sin(a) * d * 0.85, rng.uniform(0.8, 1.6) * size), rng.uniform(1.1, 1.5) * size))
    balls.append(((0, 0, 1.6 * size), 1.4 * size))
    ob = blob_mesh(name, balls, res=0.2 * size, thresh=0.6, stiff=1.8, target_tris=700, bumps=0.18, bump_freq=1.0, seed=seed)
    me = ob.data
    me.materials.append(M['leaf_bush'])
    zmin = min(v.co.z for v in me.vertices)
    for v in me.vertices:
        if v.co.z < zmin + 0.6 * size:
            v.co.z = lerp(v.co.z, zmin + 0.6 * size, 0.6)
    if blossoms:
        bm = bmesh.new()
        bm.from_mesh(me)
        bm.normal_update()
        top_verts = [v for v in bm.verts if v.normal.z > 0.1]
        rng.shuffle(top_verts)
        me.materials.append(M[blossoms])
        me.materials.append(M['flower_center'])
        for v in top_verts[:16]:
            flower_head(bm, v.co + v.normal * 0.06, 0.28 * size, 5, 1, 2, tilt=v.normal)
        bm.to_mesh(me)
        bm.free()
    me.transform(Matrix.Translation((0, 0, 0)))
    C.set_origin_base(ob)
    me.transform(Matrix.Translation((0, 0, -0.2)))
    h = C.dims(ob)[2]

    def fn(co, n, poly):
        if poly.material_index != 0:
            return (1, 1, 1)
        up = clamp(n.z * 0.5 + 0.5)
        l = 0.5 + 0.38 * up + 0.25 * clamp(co.z / h) + fbm(co * 0.9, 2, seed) * 0.12
        return (l, l, l * 0.95)
    paint(ob, fn)
    bc = Vector((0, 0, h * 0.35))
    C.soft_normals(ob, lambda co: co - bc, 0.65, mats={0})
    ob.name = name
    ob.data.name = name
    return ob


# ------------------------------------------------------------------------------------------------ ground cover

def flowers(M, name, petal, seed, count=9, spread=1.1):
    rng = random.Random(seed)
    bm = bmesh.new()
    for i in range(count):
        a = rng.random() * TAU
        d = math.sqrt(rng.random()) * spread
        x, y = math.cos(a) * d, math.sin(a) * d
        h = rng.uniform(0.4, 0.8)
        lean = (rng.uniform(-0.15, 0.15), rng.uniform(-0.15, 0.15))
        top = Vector((x + lean[0] * h, y + lean[1] * h, h))
        # a thin stem: two crossed tapered quads
        for ang in (0, math.pi / 2):
            s = Vector((math.cos(ang), math.sin(ang), 0)) * 0.035
            vs = [bm.verts.new(Vector((x, y, 0)) - s), bm.verts.new(Vector((x, y, 0)) + s), bm.verts.new(top + s * 0.6),
                  bm.verts.new(top - s * 0.6)]
            f = bm.faces.new(vs)
            f.material_index = 0
        flower_head(bm, top, rng.uniform(0.22, 0.32), rng.choice((5, 5, 6)), 1, 2,
                    tilt=(lean[0] + rng.uniform(-0.2, 0.2), lean[1] + rng.uniform(-0.2, 0.2), 1), cup=0.2)
    for i in range(9):
        a = rng.random() * TAU
        blade(bm, (math.cos(a) * 0.5, math.sin(a) * 0.5, 0), rng.uniform(0.35, 0.7), 0.16, (math.cos(a), math.sin(a)),
              0.6, mi=0, segs=2)
    ob = C.mesh_obj(name, bm, [M['grass'], M[petal], M['flower_center']])
    C.set_origin_base(ob)

    def fn(co, n, poly):
        if poly.material_index == 0:
            return grass_paint(1.2)(co, n, poly)
        l = 0.92 + 0.08 * clamp(n.z)
        return (l, l, l)
    paint(ob, fn)
    C.soft_normals(ob, lambda co: (co.x * 0.4, co.y * 0.4, 1.0), 0.7, mats={0})
    return ob


def grass_tuft(M, name, seed, count=13, h=1.6, spread=0.5):
    rng = random.Random(seed)
    bm = bmesh.new()
    for i in range(count):
        a = rng.random() * TAU
        d = math.sqrt(rng.random()) * spread
        hh = h * rng.uniform(0.55, 1.0) * (1.1 - d / spread * 0.35)
        blade(bm, (math.cos(a) * d, math.sin(a) * d, 0), hh, rng.uniform(0.16, 0.24),
              (math.cos(a + rng.uniform(-0.5, 0.5)), math.sin(a + rng.uniform(-0.5, 0.5))), rng.uniform(0.25, 0.6),
              mi=0, segs=3, twist=rng.uniform(-1, 1))
    ob = C.mesh_obj(name, bm, [M['grass']])
    C.set_origin_base(ob)
    paint(ob, grass_paint(h))
    C.soft_normals(ob, lambda co: (0, 0, 1), 0.75)
    return ob


# ------------------------------------------------------------------------------------------------ env.glb

def build_env(coll=None):
    M = materials()
    objs = [
        rock_a(M), rock_b(M),
        standing_stone(M, 'stone_tall', 7.0, 3.0, 1.8, seed=41.0),
        standing_stone(M, 'stone_short', 5.0, 2.9, 1.8, seed=43.0, lean=-0.05),
        cairn(M),
        pine(M, 'pine_1', 24, 6.2, 101, tiers=6),
        pine(M, 'pine_2', 29, 7.0, 102, tiers=7),
        pine(M, 'pine_3', 33, 7.6, 103, tiers=8),
        oak(M, 'oak_1', 18.5, 9.0, 201, (0.5, 0.2)),
        oak(M, 'oak_2', 22, 10.5, 202, (-0.6, 0.3)),
        oak(M, 'oak_3', 25.5, 12.0, 203, (0.3, -0.5)),
        bush(M, 'bush_1', 301, 1.0),
        bush(M, 'bush_2', 302, 1.25),
        bush(M, 'bush_3', 303, 1.1, blossoms='petal_pink'),
        flowers(M, 'flowers_1', 'petal_white', 401),
        flowers(M, 'flowers_2', 'petal_yellow', 402),
        flowers(M, 'flowers_3', 'petal_pink', 403),
        grass_tuft(M, 'grass_tuft_1', 501, 13, 1.6),
        grass_tuft(M, 'grass_tuft_2', 502, 9, 1.2, 0.4),
        grass_tuft(M, 'grass_tuft_3', 503, 18, 2.0, 0.65),
    ]
    for o in objs:
        C.link(o, coll)
    return objs


# ------------------------------------------------------------------------------------------------ props.glb

def box(bm, lo, hi, mi):
    tmp = bmesh.new()
    bmesh.ops.create_cube(tmp, size=1.0)
    lo, hi = Vector(lo), Vector(hi)
    for v in tmp.verts:
        v.co = Vector((lerp(lo.x, hi.x, v.co.x + 0.5), lerp(lo.y, hi.y, v.co.y + 0.5), lerp(lo.z, hi.z, v.co.z + 0.5)))
    vs = merge(bm, tmp, mi)
    return vs


def flat_faces(bm, mi):
    for f in bm.faces:
        if f.material_index == mi:
            f.smooth = False


def p_sword(P):
    """Lying flat on the ground, point toward +X. ~4.4 long."""
    bm = bmesh.new()
    # blade: a flattened diamond section tapering to a point
    L0, L1 = 0.35, 3.3
    rows = []
    for i, x in enumerate((L0, 1.2, 2.3, 2.9, L1)):
        w = (0.3, 0.29, 0.26, 0.18, 0.0)[i]
        th = 0.07 if i < 4 else 0.0
        if w == 0:
            rows.append([bm.verts.new((x, 0, 0.12))])
        else:
            rows.append([bm.verts.new((x, -w, 0.12)), bm.verts.new((x, 0, 0.12 + th)), bm.verts.new((x, w, 0.12)),
                         bm.verts.new((x, 0, 0.12 - th))])
    for i in range(len(rows) - 1):
        a, b = rows[i], rows[i + 1]
        for k in range(4):
            if len(b) == 1:
                bm.faces.new([a[k], a[(k + 1) % 4], b[0]]).material_index = 0
            else:
                bm.faces.new([a[k], a[(k + 1) % 4], b[(k + 1) % 4], b[k]]).material_index = 0
    bm.faces.new(list(reversed(rows[0]))).material_index = 0
    box(bm, (0.2, -0.85, 0.02), (0.42, 0.85, 0.24), 1)          # crossguard
    tube(bm, [(0.2, 0, 0.12), (-0.8, 0, 0.12)], [0.1, 0.1], segs=6, mi=2, cap_top=False)   # grip
    ico(bm, 1, 0.2, at=(-0.9, 0, 0.13), mi=1)                     # pommel
    return bm_to_obj('sword', bm, [P['metal'], P['gold'], P['leather']])


def p_axe(P):
    """Lying flat, head at +X with the bit toward +Y: a bearded single-bit axe on a curved haft."""
    bm = bmesh.new()
    tube(bm, bez((-2.0, 0, 0.16), (0, 0.18, 0.16), (1.9, 0, 0.16), 4), [0.13] * 5, segs=6, mi=0)
    # head outline (x, y) round the haft, extruded 0.26 thick
    out = [(1.05, -0.3), (1.65, -0.3), (1.7, 0.2), (2.15, 0.55), (2.35, 1.05), (2.05, 1.35), (1.55, 1.3), (1.2, 1.0),
           (1.0, 0.55), (1.0, 0.2)]
    top = [bm.verts.new((x, y, 0.3)) for x, y in out]
    bot = [bm.verts.new((x, y, 0.04)) for x, y in out]
    n = len(out)
    ft = bm.faces.new(top); ft.material_index = 1
    fb = bm.faces.new(list(reversed(bot))); fb.material_index = 1
    for k in range(n):
        f = bm.faces.new([bot[k], bot[(k + 1) % n], top[(k + 1) % n], top[k]])
        f.material_index = 1
    # a bright cutting edge along the bit
    edge = [(2.15, 0.55), (2.35, 1.05), (2.05, 1.35)]
    tube(bm, [(x, y, 0.17) for x, y in edge], [0.1, 0.11, 0.1], segs=4, mi=1, cap_top=False)
    box(bm, (1.0, -0.38, 0.0), (1.7, 0.0, 0.34), 2)
    return bm_to_obj('axe', bm, [P['wood'], P['metal'], P['metal_dark']])

def p_helm(P):
    """Sitting upright: a round kettle helm, gold rim and crest, a nose guard, a little red plume."""
    bm = bmesh.new()
    tmp = bmesh.new()
    bmesh.ops.create_uvsphere(tmp, u_segments=16, v_segments=10, radius=1.2)
    bmesh.ops.delete(tmp, geom=[v for v in tmp.verts if v.co.z < -0.25], context='VERTS')
    for v in tmp.verts:
        v.co.z = v.co.z * 1.05 + 0.6
    merge(bm, tmp, 0)
    tube(bm, [(math.cos(a / 16 * TAU) * 1.24, math.sin(a / 16 * TAU) * 1.24, 0.38) for a in range(17)],
         [0.14] * 17, segs=5, mi=1, cap_top=False)
    tube(bm, [(math.cos(a) * 1.22, 0, 0.6 + math.sin(a) * 1.28) for a in [i / 8 * math.pi for i in range(9)]],
         [0.11] * 9, segs=5, mi=1, cap_top=False)
    box(bm, (1.12, -0.13, -0.1), (1.34, 0.13, 1.0), 1)            # nose guard
    box(bm, (1.0, -0.8, 0.62), (1.22, -0.22, 0.78), 2)            # eye slits
    box(bm, (1.0, 0.22, 0.62), (1.22, 0.8, 0.78), 2)
    tube(bm, bez((-0.1, 0, 1.85), (-0.6, 0, 2.6), (-1.4, 0, 2.3), 5), [0.22, 0.3, 0.32, 0.28, 0.2, 0.08], segs=6, mi=3)
    return bm_to_obj('helm', bm, [P['metal'], P['gold'], P['metal_dark'], P['cloth_red']])

def p_shield(P):
    """Lying face up, a bit curved: a red heater shield with a gold rim and a gold cross stripe."""
    bm = bmesh.new()
    outline = []
    n = 20
    for k in range(n):
        t = k / n
        a = t * TAU
        x = math.cos(a)
        y = math.sin(a)
        # heater: round top (−X), pointed bottom (+X)
        if x > 0:
            y *= (1 - x ** 1.6 * 0.8)
            x *= 1.25
        outline.append((x * 1.35, y * 1.15))
    c = bm.verts.new((0, 0, 0.45))
    rt = [bm.verts.new((x, y, 0.2 + 0.25 * (1 - (x * x + y * y) / 2.5))) for x, y in outline]
    rb = [bm.verts.new((x * 0.98, y * 0.98, 0.08)) for x, y in outline]
    cb = bm.verts.new((0, 0, 0.25))
    for k in range(n):
        k2 = (k + 1) % n
        bm.faces.new([c, rt[k], rt[k2]]).material_index = 0
        bm.faces.new([rt[k], rb[k], rb[k2], rt[k2]]).material_index = 1
        bm.faces.new([cb, rb[k2], rb[k]]).material_index = 1
    tube(bm, [(x * 1.0, y * 1.0, 0.24 + 0.25 * (1 - (x * x + y * y) / 2.5)) for x, y in outline + outline[:1]], [0.08] * (n + 1),
         segs=4, mi=1, cap_top=False)
    box(bm, (-1.25, -0.12, 0.38), (1.5, 0.12, 0.5), 1)
    box(bm, (-0.6, -1.0, 0.38), (-0.36, 1.0, 0.5), 1)
    ico(bm, 1, 0.22, at=(0, 0, 0.5), mi=1)
    ob = bm_to_obj('shield', bm, [P['cloth_red'], P['gold']])
    return ob


def p_chest(P):
    """A breastplate lying face up, neck toward -X: a domed shell with a gold collar, shoulder caps, a centre ridge."""
    bm = bmesh.new()
    tmp = bmesh.new()
    bmesh.ops.create_uvsphere(tmp, u_segments=18, v_segments=10, radius=1.0)
    bmesh.ops.delete(tmp, geom=[v for v in tmp.verts if v.co.z < -0.05], context='VERTS')
    for v in tmp.verts:
        x, y, z = v.co
        y *= 1.2 * (1 - 0.22 * max(0, x))
        v.co = Vector((x * 1.4, y, z * 0.7 + 0.05))
    merge(bm, tmp, 0)
    # collar: a gold half ring at the neck
    tube(bm, [(-1.2 + 0.45 * (1 - math.cos(a)), math.sin(a - math.pi / 2) * 0.55, 0.45 + 0.1 * math.cos(a)) for a in
              [i / 8 * math.pi for i in range(9)]], [0.13] * 9, segs=5, mi=2, cap_top=False)
    # shoulder caps
    for s_ in (-1, 1):
        ico(bm, 2, 0.6, at=(-0.75, s_ * 1.05, 0.35), scale=(1.0, 0.8, 0.6), mi=0)
        tube(bm, [(-0.75 + math.cos(a) * 0.6, s_ * 1.05 + math.sin(a) * 0.48, 0.38) for a in
                  [i / 10 * TAU for i in range(11)]], [0.07] * 11, segs=4, mi=2, cap_top=False)
    tube(bm, bez((-0.9, 0, 0.72), (0.2, 0, 0.82), (1.3, 0, 0.42), 6), [0.07] * 7, segs=5, mi=1, cap_top=False)
    # gold hem along the waist
    tube(bm, [(1.32 * math.cos(a), 0.95 * math.sin(a), 0.12) for a in [-1.1 + i * 0.275 for i in range(9)]],
         [0.1] * 9, segs=5, mi=2, cap_top=False)
    return bm_to_obj('chest', bm, [P['metal'], P['metal_dark'], P['gold']])

def p_staff(P):
    bm = bmesh.new()
    pts = bez((-2.4, 0, 0.13), (0, 0.2, 0.15), (2.0, -0.05, 0.15), 6)
    tube(bm, pts, [0.11, 0.12, 0.11, 0.11, 0.12, 0.13, 0.14], segs=6, mi=0, cap_top=False)
    # a curl at the head holding a gem
    curl = [(2.0 + math.cos(a) * 0.45 + 0.4, math.sin(a) * 0.45, 0.2) for a in [math.pi + i * 0.7 for i in range(9)]]
    tube(bm, [pts[-1]] + curl, [0.13] + [0.12 - i * 0.01 for i in range(9)], segs=6, mi=0)
    ico(bm, 1, 0.33, at=(2.45, 0, 0.35), scale=(1, 1, 1.3), mi=1)
    for f in bm.faces:
        if f.material_index == 1:
            f.smooth = False
    ob = bm_to_obj('staff', bm, [P['wood'], P['gem']])
    return ob


def p_boots(P):
    """A pair of short leather boots standing side by side, toes toward +X, turned-down cuffs, dark soles."""
    bm = bmesh.new()
    for s_, tw in ((-0.6, 0.12), (0.6, -0.12)):
        tube(bm, [(-0.1, s_, 0.1), (-0.12, s_, 0.7), (-0.15, s_, 1.2)], [0.42, 0.38, 0.42], segs=8, mi=0, cap_top=False,
             cap_bottom=True)
        ico(bm, 2, 0.45, at=(0.42, s_ + tw * 0.5, 0.3), scale=(1.55, 0.95, 0.72), mi=0)
        tube(bm, [(-0.15, s_, 1.08), (-0.15, s_, 1.38)], [0.5, 0.5], segs=8, mi=1, cap_top=False)
        box(bm, (-0.55, s_ - 0.42, -0.02), (1.15, s_ + 0.42, 0.14), 2)
    return bm_to_obj('boots', bm, [P['leather'], C.mat('leather_light', '#9a6a40', 0.85), P['metal_dark']])

def p_coin(P):
    bm = bmesh.new()
    tmp = bmesh.new()
    bmesh.ops.create_cone(tmp, cap_ends=True, cap_tris=False, segments=12, radius1=0.4, radius2=0.4, depth=0.1)
    for v in tmp.verts:
        v.co.z += 0.05
    merge(bm, tmp, 0)
    for f in bm.faces:
        f.smooth = False
    return bm_to_obj('coin', bm, [P['gold']])


def p_arrow(P):
    """Centred on its origin (a projectile), point toward +X, ~4 long."""
    bm = bmesh.new()
    tube(bm, [(-2.0, 0, 0), (1.5, 0, 0)], [0.06, 0.06], segs=5, mi=0, cap_top=False, cap_bottom=True)
    tmp = bmesh.new()
    bmesh.ops.create_cone(tmp, cap_ends=True, cap_tris=True, segments=4, radius1=0.2, radius2=0.0, depth=0.55)
    for v in tmp.verts:
        v.co = Vector((v.co.z + 1.75, v.co.x, v.co.y))
    merge(bm, tmp, 1)
    for k in range(3):
        a = k / 3 * TAU
        d = Vector((0, math.cos(a), math.sin(a)))
        vs = [bm.verts.new(Vector((-1.95, 0, 0)) + d * 0.04), bm.verts.new(Vector((-1.2, 0, 0)) + d * 0.04),
              bm.verts.new(Vector((-1.35, 0, 0)) + d * 0.3), bm.verts.new(Vector((-2.05, 0, 0)) + d * 0.3)]
        bm.faces.new(vs).material_index = 2
    flat_faces(bm, 1)
    ob = bm_to_obj('arrow', bm, [P['wood'], P['metal'], P['feather']], origin=False)
    return ob


def p_frost_bolt(P):
    """Centred, flying toward +X: a long ice crystal with smaller shards round its tail."""
    bm = bmesh.new()

    def shard(at, length, r, d, mi):
        d = Vector(d).normalized()
        tmp = bmesh.new()
        bmesh.ops.create_cone(tmp, cap_ends=True, cap_tris=True, segments=6, radius1=r, radius2=0.0, depth=length * 0.7)
        for v in tmp.verts:
            v.co.z += length * 0.35
        tail = bmesh.new()
        bmesh.ops.create_cone(tail, cap_ends=True, cap_tris=True, segments=6, radius1=r, radius2=0.0, depth=length * 0.3)
        for v in tail.verts:
            v.co.z = -v.co.z - length * 0.15 + 0.0
        rot = Vector((0, 0, 1)).rotation_difference(d).to_matrix().to_4x4()
        for t in (tmp, tail):
            for v in t.verts:
                v.co = rot @ v.co + Vector(at)
            merge(bm, t, mi)
    shard((0.0, 0, 0), 3.0, 0.45, (1, 0, 0), 0)
    shard((0.3, 0, 0), 1.9, 0.22, (1, 0, 0), 1)
    rng = random.Random(5)
    for k in range(5):
        a = k / 5 * TAU
        d = (1, math.cos(a) * 0.55, math.sin(a) * 0.55)
        shard((-0.5 + rng.uniform(-0.2, 0.2), math.cos(a) * 0.15, math.sin(a) * 0.15), rng.uniform(0.8, 1.2), 0.12, d, 0)
    flat_faces(bm, 0)
    flat_faces(bm, 1)
    ob = bm_to_obj('frost_bolt', bm, [P['frost'], P['frost_core']], origin=False)
    me = ob.data
    xs = [v.co.x for v in me.vertices]
    me.transform(Matrix.Translation((-(min(xs) + max(xs)) / 2, 0, 0)))
    return ob


def p_shadow_bolt(P):
    """Centred, flying toward +X: a dark violet orb with a twisting comet tail."""
    bm = bmesh.new()
    ico(bm, 2, 0.55, at=(0.6, 0, 0), mi=1)
    ico(bm, 2, 0.8, at=(0.6, 0, 0), mi=0)
    pts = []
    for i in range(9):
        t = i / 8
        pts.append((0.6 - t * 2.4, math.sin(t * 5) * 0.22 * t, math.cos(t * 5) * 0.22 * t))
    tube(bm, pts, [0.7 * (1 - t / 9) ** 1.3 for t in range(9)], segs=8, mi=0, cap_top=True)
    ob = bm_to_obj('shadow_bolt', bm, [P['shadow'], P['shadow_core']], origin=False)
    me = ob.data
    xs = [v.co.x for v in me.vertices]
    me.transform(Matrix.Translation((-(min(xs) + max(xs)) / 2, 0, 0)))
    return ob


def p_gravestone(P):
    """A small arched headstone, face toward +X, a carved cross, moss at its foot, a low grassy mound in front."""
    bm = bmesh.new()
    prof = []
    hw, hb, ht = 1.15, 2.4, 3.6
    prof.append((-hw, 0.0))
    for i in range(11):
        a = math.pi - i / 10 * math.pi
        prof.append((math.cos(a) * hw, hb + math.sin(a) * (ht - hb)))
    prof.append((hw, 0.0))
    th = 0.32
    front = [bm.verts.new((th, y, z)) for y, z in prof]
    back = [bm.verts.new((-th, y, z)) for y, z in prof]
    n = len(prof)
    bm.faces.new(front).material_index = 0
    bm.faces.new(list(reversed(back))).material_index = 0
    for k in range(n):
        bm.faces.new([front[k], back[k], back[(k + 1) % n], front[(k + 1) % n]]).material_index = 0
    for v in bm.verts:
        v.co.z -= 0.4
        v.co += Vector((fbm(v.co * 0.9, 2, 61) * 0.06, fbm(v.co * 0.9, 2, 62) * 0.06, 0))
        v.co.x -= v.co.z * 0.05
    box(bm, (0.2, -0.09, 1.4), (0.38, 0.09, 2.9), 2)
    box(bm, (0.2, -0.55, 2.2), (0.38, 0.55, 2.38), 2)
    mound = boulder_bm((1.25, 0.95, 0.22), seed=62, lump=0.12, sub=2, sink=0.12, planes=0)
    for v in mound.verts:
        v.co.x += 1.3
    merge(bm, mound, 1)
    ring = boulder_bm((0.7, 1.5, 0.3), seed=64, lump=0.2, sub=2, sink=0.1, planes=0)
    merge(bm, ring, 1)
    ob = bm_to_obj('gravestone', bm, [P['stone'], P['moss'], C.mat('stone_dark', '#8a8574', 0.95)])
    for p in ob.data.polygons:
        if p.material_index in (0, 2):
            p.use_smooth = False
    paint(ob, stone_paint(61.0, 3.6))
    return ob

def build_props(coll=None):
    P = prop_materials()
    objs = [p_sword(P), p_axe(P), p_helm(P), p_shield(P), p_chest(P), p_staff(P), p_boots(P), p_coin(P),
            p_arrow(P), p_frost_bolt(P), p_shadow_bolt(P), p_gravestone(P)]
    for o in objs:
        if not o.data.color_attributes:
            if o.name in ('frost_bolt', 'shadow_bolt'):
                paint(o, lambda co, n, poly: (1, 1, 1))
            else:
                paint(o, lambda co, n, poly: (0.8 + 0.2 * clamp(n.z * 0.5 + 0.5),) * 3)
        C.link(o, coll)
    return objs


# ------------------------------------------------------------------------------------------------ main

def report(objs):
    for o in objs:
        d = C.dims(o)
        print('ASSET %-14s tris=%5d  size x=%.1f y=%.1f z=%.1f  mats=%s' % (
            o.name, C.tri_count(o), d[0], d[1], d[2], ','.join(m.name for m in o.data.materials)))


def main():
    C.reset_scene()
    env = build_env()
    C.export_glb(os.path.join(C.ASSETS, 'env.glb'), env)
    props = build_props()
    C.export_glb(os.path.join(C.ASSETS, 'props.glb'), props)
    report(env + props)
    print('WROTE', os.path.join(C.ASSETS, 'env.glb'), os.path.join(C.ASSETS, 'props.glb'))


if __name__ == '__main__':
    main()
