# Level 2 "The Low Wood": everything the forest needs beyond env.glb -> assets/env_forest.glb
#
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background --factory-startup \
#       --python the-endgame-is-3d/blender/env_forest.py
#
# Standing pines, oaks and bushes are env.glb's (pine_1..3, oak_1..3, bush_1..3); this file adds the fourth look
# variant of each, the knocked-down state of each kind (2 variants, origin AT THE STUMP, lying along +X = fallA),
# an optional charred remnant per kind, cheap border trees and forest-floor dressing.
# 1 m = 1 world px, +Z up. See assets/README-forest.md.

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
from common import fbm, n3, lerp, clamp, smoothstep, paint  # noqa: E402

TAU = math.pi * 2


def materials():
    M = E.materials()
    m = C.mat
    M.update({
        'wood_pale': m('wood_pale', '#d8c39a', 0.9),     # fresh splintered wood (the 2D stump pixels)
        'wood_old': m('wood_old', '#a58560', 0.95),      # weathered end grain
        'char': m('char', '#2e2621', 1.0),
        'ash': m('ash', '#6e665c', 1.0),
        'fern': m('fern', '#5f9a4a', 1.0),
        'litter': m('litter', '#a07a40', 1.0),
        'mushroom_cap': m('mushroom_cap', '#c9633a', 0.8),
        'mushroom_cap2': m('mushroom_cap2', '#e9bd62', 0.8),
        'mushroom_stem': m('mushroom_stem', '#f1e6cf', 0.9),
    })
    return M


# ------------------------------------------------------------------------------------------------ small parts

def spike(bm, base, tip, r, mi):
    base, tip = Vector(base), Vector(tip)
    d = (tip - base).normalized()
    u = d.orthogonal().normalized()
    w = d.cross(u)
    vs = [bm.verts.new(base + (u * math.cos(a) + w * math.sin(a)) * r) for a in (0, TAU / 3, TAU * 2 / 3)]
    t = bm.verts.new(tip)
    for k in range(3):
        f = bm.faces.new([vs[k], vs[(k + 1) % 3], t])
        f.material_index = mi
    f = bm.faces.new(list(reversed(vs)))
    f.material_index = mi


def stump(bm, r, h, seed, mi_bark=0, mi_top=1, toward=0.0, splinters=3, segs=7, flare=1.45):
    """A broken stump at the origin: flared foot, jagged top in the pale material, splinters leaning `toward`."""
    rng = random.Random(seed)
    rings = E.tube(bm, [(0, 0, -0.25), (0, 0, 0.3), (0, 0, h * 0.7), (0, 0, h)], [r * flare, r * 1.12, r, r * 0.95],
                   segs=segs, mi=mi_bark, cap_top=False)
    top = rings[-1]
    for v in top:
        v.co.z += rng.uniform(-0.15, 0.4) * h
    c = bm.verts.new((0, 0, h * 0.8))
    for k in range(segs):
        f = bm.faces.new([top[k], top[(k + 1) % segs], c])
        f.material_index = mi_top
    for i in range(splinters):
        a = toward + rng.uniform(-1.1, 1.1)
        base = Vector((math.cos(a) * r * 0.45, math.sin(a) * r * 0.45, h * 0.7))
        tip = base + Vector((math.cos(a) * r * 0.8, math.sin(a) * r * 0.8, h * rng.uniform(0.5, 1.0)))
        spike(bm, base, tip, r * 0.26, mi_top)


def end_cap(bm, ring, mi, flip=False):
    f = bm.faces.new(list(reversed(ring)) if flip else list(ring))
    f.material_index = mi
    return f


def tiers(bm, a0, a1, R, n, segs, rng, mp, mi, droop_k=0.25, th_k=1.0):
    """Pine skirts along an axis from a0 (wide) to a1 (tip). mp(a, u, v) maps axis/cross-section to a point."""
    ln = a1 - a0
    for i in range(n):
        t = i / max(1, n - 1)
        rad = lerp(R, R * 0.24, t ** 0.85) * (0.92 + rng.random() * 0.16)
        top = lerp(a0 + ln * 0.34, a1, t ** 0.95)
        th = lerp(ln * 0.42, ln * 0.26, t) * th_k
        bot = top - th
        ph = rng.random() * TAU
        apex = bm.verts.new(mp(top, 0, 0))
        mid, rim, und = [], [], []
        for k in range(segs):
            a = k / segs * TAU
            sc = 1 + 0.14 * math.sin(a * 5 + ph) + 0.08 * math.sin(a * 3 + ph * 2) + (rng.random() - 0.5) * 0.1
            droop = droop_k * math.sin(a * 5 + ph + 1.2)
            ca, sa = math.cos(a), math.sin(a)
            mid.append(bm.verts.new(mp(top - th * 0.48, ca * rad * 0.55 * sc, sa * rad * 0.55 * sc)))
            rim.append(bm.verts.new(mp(bot - droop, ca * rad * sc, sa * rad * sc)))
            und.append(bm.verts.new(mp(bot + th * 0.18, ca * rad * 0.6 * sc, sa * rad * 0.6 * sc)))
        core = bm.verts.new(mp(bot + th * 0.35, 0, 0))
        for k in range(segs):
            k2 = (k + 1) % segs
            for vs in ([apex, mid[k], mid[k2]], [mid[k], rim[k], rim[k2], mid[k2]], [rim[k], und[k], und[k2], rim[k2]],
                       [und[k], core, und[k2]]):
                f = bm.faces.new(vs)
                f.material_index = mi
                f.smooth = True


def flat_blob(name, balls, diam, squash, target, seed, res=0.5, cut=0.22, bumps=0.15):
    """A metaball clump pressed onto the ground: scaled so its X extent is `diam`, its height scaled by `squash`,
    its lower `cut` flattened to z = 0."""
    ob = E.blob_mesh(name, balls, res=res, thresh=0.6, stiff=1.8, target_tris=target, bumps=bumps, bump_freq=0.8, seed=seed)
    E.drop_islands(ob)
    me = ob.data
    xs = [v.co.x for v in me.vertices]
    ys = [v.co.y for v in me.vertices]
    zs = [v.co.z for v in me.vertices]
    cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
    s = diam / max(max(xs) - min(xs), max(ys) - min(ys))
    z0 = min(zs) + (max(zs) - min(zs)) * cut
    for v in me.vertices:
        v.co.x = cx + (v.co.x - cx) * s
        v.co.y = cy + (v.co.y - cy) * s
        v.co.z = max(0.03, (v.co.z - z0) * s * squash)
    return ob


def leaf_paint(seed, h, mi_leaf, extra=None):
    """bark gradient, pale wood, foliage lit from above with ground AO."""
    def fn(co, n, poly):
        mi = poly.material_index
        if mi == mi_leaf:
            up = clamp(n.z * 0.5 + 0.5)
            l = (0.56 + 0.34 * up + fbm(co * 0.6, 2, seed) * 0.12) * lerp(0.72, 1.0, clamp(co.z / max(0.5, h * 0.6)))
            hue = fbm(co * 0.25, 2, seed + 5) * 0.12
            return (l * (1 + hue), l * (1 + hue * 0.3), l * (1 - hue))
        if extra and mi in extra:
            return extra[mi](co, n, poly)
        if mi == 0:
            l = 0.72 + 0.26 * clamp(n.z * 0.5 + 0.5) + fbm(co * 1.2, 2, seed) * 0.1
            return (l, l * 0.97, l * 0.93)
        l = 0.92 + fbm(co * 2.0, 2, seed) * 0.12
        return (l, l * 0.98, l * 0.92)
    return fn


# ------------------------------------------------------------------------------------------------ knocked down

def pine_down(M, name, seed, L=11.0, R=4.3):
    """Stump at the origin, trunk lying along +X, the pine's skirts flattened on the ground at the far end.
    2D: trunk 11 long, crown disc r 4.25 centred 13 px from the stump."""
    rng = random.Random(seed)
    bm = bmesh.new()
    stump(bm, 1.0, 1.25, seed)
    bend = rng.uniform(0.5, 1.0) * rng.choice((-1, 1))
    a0, a1 = L - 3.2, L + 7.0

    def yb(a):
        return bend * math.sin(clamp(a / a1) * 1.9) * 0.9
    r0 = 0.82
    pts = [(1.25, yb(1.25), r0 + 0.2), (4.5, yb(4.5), r0 * 0.9 + 0.05), (8.5, yb(8.5), 0.78), (a1 - 2.5, yb(a1 - 2.5), 0.7)]
    rings = E.tube(bm, pts, [r0, r0 * 0.9, r0 * 0.72, r0 * 0.3], segs=6, mi=0, cap_top=True)
    end_cap(bm, rings[0], 1)
    zc, sq = 1.0, 0.55

    def mp(a, u, v):
        return Vector((a, yb(a) + u, max(0.04 + 0.02 * math.sin(u * 7 + a), zc + v * sq)))
    tiers(bm, a0, a1, R, 5, 10, rng, mp, 2, droop_k=0.45, th_k=1.3)
    # a snapped branch near the break
    s = rng.choice((-1, 1))
    E.tube(bm, [(3.6, yb(3.6), 0.9), (4.3, yb(4.3) + s * 1.3, 0.7), (4.6, yb(4.6) + s * 2.1, 0.25)], [0.3, 0.22, 0.1], segs=4, mi=0)
    ob = E.bm_to_obj(name, bm, [M['bark'], M['wood_pale'], M['leaf_pine']], origin=False)
    paint(ob, leaf_paint(seed, 3.0, 2))
    C.soft_normals(ob, lambda co: (0.0, (co.y - yb(co.x)) * 0.5, 1.6), 0.55, mats={2})
    return ob


def oak_down(M, name, seed, L=11.0, diam=10.2):
    """Stump, a stout forked trunk along +X and the broad crown crushed flat at its end.
    2D: trunk 11, crown disc r 5.1 centred 13.4 px from the stump."""
    rng = random.Random(seed)
    bm = bmesh.new()
    stump(bm, 1.3, 1.4, seed, flare=1.55, segs=8)
    bend = rng.uniform(0.4, 0.9) * rng.choice((-1, 1))
    r0 = 1.05
    fork = Vector((8.2, bend, 0.95))
    pts = E.bez((1.6, 0, r0 + 0.25), (5.0, bend * 0.2, r0 + 0.05), fork, 3)
    rings = E.tube(bm, pts, [r0, r0 * 0.94, r0 * 0.86, r0 * 0.8], segs=7, mi=0, cap_top=False)
    end_cap(bm, rings[0], 1)
    cc = Vector((13.4, bend * 0.6, 0))
    for k in range(3):
        a = (k - 1) * 0.55 + rng.uniform(-0.1, 0.1)
        end = fork + Vector((math.cos(a) * 3.6, math.sin(a) * 3.6, rng.uniform(0.2, 0.9)))
        E.tube(bm, E.bez(fork, fork.lerp(end, 0.5) + Vector((0, 0, 0.4)), end, 2), [r0 * 0.62, r0 * 0.45, r0 * 0.3], segs=5, mi=0)
    trunk = E.bm_to_obj(name, bm, [M['bark'], M['wood_pale'], M['leaf']], origin=False)
    balls = [((13.4, bend * 0.6, 2.2), 3.3)]
    n = 6
    for k in range(n):
        a = k / n * TAU + rng.uniform(-0.3, 0.3)
        rr = rng.uniform(2.6, 3.3)
        balls.append(((13.4 + math.cos(a) * rr, bend * 0.6 + math.sin(a) * rr, rng.uniform(1.6, 2.6)), rng.uniform(2.0, 2.7)))
    crown = flat_blob(name + '_crown', balls, diam, 0.62, 330, seed, res=0.55)
    for m in (M['bark'], M['wood_pale'], M['leaf']):
        crown.data.materials.append(m)
    for p in crown.data.polygons:
        p.material_index = 2
    ob = C.join([trunk, crown], name)
    for p in ob.data.polygons:
        p.use_smooth = p.material_index != 1
    paint(ob, leaf_paint(seed, 3.4, 2))
    C.soft_normals(ob, lambda co: ((co.x - cc.x) * 0.35, (co.y - cc.y) * 0.35, 1.5), 0.6, mats={2})
    return ob


def bush_down(M, name, seed, diam=5.0):
    """A trampled bush: a low mat of leaves pushed 4 px along +X, snapped twigs at the root."""
    rng = random.Random(seed)
    bm = bmesh.new()
    for i in range(3):
        a = (i - 1) * 0.6 + rng.uniform(-0.15, 0.15)
        E.tube(bm, [(0.1, 0, 0.12), (math.cos(a) * 1.6, math.sin(a) * 1.6, 0.5), (math.cos(a) * 3.2, math.sin(a) * 3.2, 0.35)],
               [0.2, 0.15, 0.07], segs=4, mi=0)
    spike(bm, (0, 0.1, 0), (-0.25, 0.3, 0.75), 0.2, 1)
    spike(bm, (0.1, -0.15, 0), (0.45, -0.4, 0.6), 0.17, 1)
    twigs = E.bm_to_obj(name, bm, [M['bark'], M['wood_pale'], M['leaf_bush']], origin=False)
    balls = []
    for k in range(5):
        a = rng.random() * TAU
        d = rng.uniform(0.3, 1.3)
        balls.append(((4.0 + math.cos(a) * d, math.sin(a) * d, 1.0), rng.uniform(1.1, 1.45)))
    mat_ = flat_blob(name + '_m', balls, diam, 0.5, 130, seed, res=0.32, cut=0.3, bumps=0.2)
    for m in (M['bark'], M['wood_pale'], M['leaf_bush']):
        mat_.data.materials.append(m)
    for p in mat_.data.polygons:
        p.material_index = 2
    ob = C.join([twigs, mat_], name)
    paint(ob, leaf_paint(seed, 1.3, 2))
    C.soft_normals(ob, lambda co: ((co.x - 4) * 0.3, co.y * 0.3, 1.5), 0.6, mats={2})
    return ob


# ------------------------------------------------------------------------------------------------ burnt out

def ash_mound(bm, r, h, rng, mi, segs=8):
    c = bm.verts.new((0, 0, h))
    mid, rim = [], []
    for k in range(segs):
        a = k / segs * TAU
        j = 0.82 + rng.random() * 0.36
        mid.append(bm.verts.new((math.cos(a) * r * 0.5 * j, math.sin(a) * r * 0.5 * j, h * 0.75)))
        rim.append(bm.verts.new((math.cos(a) * r * j, math.sin(a) * r * j, 0.02)))
    for k in range(segs):
        k2 = (k + 1) % segs
        f = bm.faces.new([c, mid[k], mid[k2]])
        f.material_index = mi
        f.smooth = True
        f = bm.faces.new([mid[k], rim[k], rim[k2], mid[k2]])
        f.material_index = mi
        f.smooth = True


def char_paint(seed):
    def fn(co, n, poly):
        if poly.material_index == 1:
            l = 0.8 + fbm(co * 0.9, 2, seed) * 0.3 + 0.15 * clamp(n.z)
            return (l * 1.03, l, l * 0.95)
        l = 0.8 + 0.35 * clamp(n.z * 0.5 + 0.5) + fbm(co * 1.5, 2, seed) * 0.25
        return (l * 1.06, l, l * 0.94)
    return fn


def burnt(M, name, seed, kind):
    """What is left when a tree has burnt away (the rules remove the prop and leave ash): low, dark, readable from
    above. Optional dressing for props with p.ash."""
    rng = random.Random(seed)
    bm = bmesh.new()
    if kind == 'bush':
        for i in range(6):
            a = rng.random() * TAU
            b = Vector((math.cos(a) * 0.4, math.sin(a) * 0.4, 0))
            spike(bm, b, b + Vector((math.cos(a) * rng.uniform(0.3, 0.9), math.sin(a) * rng.uniform(0.3, 0.9), rng.uniform(0.8, 1.5))), 0.14, 0)
    else:
        r = 1.0 if kind == 'pine' else 1.35
        stump(bm, r, 1.0 if kind == 'pine' else 1.2, seed, mi_bark=0, mi_top=0, splinters=0, flare=1.5)
        if kind == 'pine':
            spike(bm, (0.1, 0, 0.7), (0.5, 0.2, 3.4), 0.55, 0)
            spike(bm, (-0.3, 0.2, 0.7), (-0.6, 0.5, 2.0), 0.35, 0)
        else:
            spike(bm, (0.4, 0.1, 0.8), (1.3, 0.5, 2.9), 0.6, 0)
            spike(bm, (-0.4, -0.2, 0.8), (-1.2, -0.7, 2.4), 0.55, 0)
            spike(bm, (0, 0.5, 0.8), (-0.1, 1.0, 1.8), 0.35, 0)
        # charred log ends lying about
        for i in range(2):
            a = rng.random() * TAU
            d = r + rng.uniform(1.2, 2.0)
            p = Vector((math.cos(a) * d, math.sin(a) * d, 0.32))
            t = Vector((math.cos(a + 1.3), math.sin(a + 1.3), 0)) * rng.uniform(0.7, 1.1)
            rings = E.tube(bm, [p - t, p + t], [0.36, 0.3], segs=5, mi=0, cap_top=False)
            end_cap(bm, rings[0], 0)
            end_cap(bm, rings[1], 0, flip=True)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ash_mound(bm, {'pine': 3.2, 'oak': 3.9, 'bush': 2.3}[kind], 0.3, rng, 1)
    ob = E.bm_to_obj(name, bm, [M['char'], M['ash']], origin=False, recalc=False)
    for p in ob.data.polygons:
        p.use_smooth = p.material_index == 1
    paint(ob, char_paint(seed))
    return ob


# ------------------------------------------------------------------------------------------------ border trees

def pine_far(M, name, H, R, seed, n=5):
    rng = random.Random(seed)
    bm = bmesh.new()
    E.tube(bm, [(0, 0, -0.3), (0, 0, H * 0.3), (0, 0, H * 0.6)], [R * 0.16, R * 0.1, R * 0.05], segs=5, mi=0)
    tiers(bm, H * 0.14, H, R, n, 9, rng, lambda a, u, v: Vector((u, v, a)), 1)
    ob = E.bm_to_obj(name, bm, [M['bark'], M['leaf_pine']], origin=False)

    def fn(co, n_, poly):
        if poly.material_index == 0:
            l = 0.7 + 0.25 * clamp(co.z / 3)
            return (l, l, l)
        l = 0.58 + 0.3 * clamp(n_.z * 0.5 + 0.5) + 0.16 * clamp(co.z / H) + fbm(co * 0.5, 2, seed) * 0.1
        return (l, l, l * 0.97)
    paint(ob, fn)
    C.soft_normals(ob, lambda co: (co.x, co.y, max(0.4, math.hypot(co.x, co.y) * 0.8)), 0.55, mats={1})
    return ob


def oak_far(M, name, H, crown_r, seed):
    rng = random.Random(seed)
    bm = bmesh.new()
    ch = crown_r * 0.62
    zc = H - ch
    E.tube(bm, [(0, 0, -0.3), (0.2, 0.1, zc * 0.5), (0.4, 0.2, zc)], [crown_r * 0.19, crown_r * 0.13, crown_r * 0.1], segs=6, mi=0)
    trunk = E.bm_to_obj(name, bm, [M['bark'], M['leaf']], origin=False)
    balls = [((0.4, 0.2, zc + ch * 0.2), crown_r * 0.62)]
    for k in range(6):
        a = k / 6 * TAU + rng.uniform(-0.25, 0.25)
        rr = crown_r * rng.uniform(0.5, 0.62)
        balls.append(((math.cos(a) * rr, math.sin(a) * rr, zc + rng.uniform(-0.3, 0.1) * ch), crown_r * rng.uniform(0.4, 0.5)))
    for k in range(3):
        a = k / 3 * TAU + rng.uniform(0, 1.0)
        rr = crown_r * 0.3
        balls.append(((math.cos(a) * rr, math.sin(a) * rr, zc + ch * rng.uniform(0.55, 0.75)), crown_r * rng.uniform(0.36, 0.44)))
    crown = E.blob_mesh(name + '_c', balls, res=crown_r / 10.0, thresh=0.6, stiff=2.0, target_tris=10 ** 7, seed=seed)
    E.drop_islands(crown)
    sm = crown.modifiers.new('sm', 'SMOOTH')
    sm.factor = 0.5
    sm.iterations = 4
    dm = crown.modifiers.new('dec', 'DECIMATE')
    dm.ratio = 560 / max(560, C.tri_count(crown))
    C.apply_modifiers(crown)
    me = crown.data
    xs = [v.co.x for v in me.vertices]
    s = crown_r * 2 / (max(xs) - min(xs))
    for v in me.vertices:
        v.co.x *= s
        v.co.y *= s
        v.co.z = zc + (v.co.z - zc) * s * 0.95
    crown.data.materials.append(M['bark'])
    crown.data.materials.append(M['leaf'])
    for p in crown.data.polygons:
        p.material_index = 1
    ob = C.join([trunk, crown], name)
    C.smooth(ob)
    cc = Vector((0.3, 0.1, zc))

    def fn(co, n_, poly):
        if poly.material_index == 0:
            l = 0.7 + 0.28 * clamp(co.z / 4)
            return (l, l * 0.97, l * 0.93)
        l = 0.5 + 0.32 * clamp(n_.z * 0.5 + 0.5) + 0.22 * clamp((co - cc).length / crown_r) + fbm(co * 0.3, 2, seed) * 0.1
        hue = fbm(co * 0.12, 2, seed + 3) * 0.14
        return (l * (1 + hue), l * (1 + hue * 0.3), l * (1 - hue))
    paint(ob, fn)
    C.soft_normals(ob, lambda co: (co - cc) * Vector((1, 1, 1.3)), 0.6, mats={1})
    return ob


# ------------------------------------------------------------------------------------------------ forest floor

def fern(M, name, seed, fronds=8, length=2.6, height=1.5):
    rng = random.Random(seed)
    bm = bmesh.new()
    for i in range(fronds):
        a = i / fronds * TAU + rng.uniform(-0.3, 0.3)
        d = Vector((math.cos(a), math.sin(a), 0))
        side = Vector((-d.y, d.x, 0))
        ln = length * rng.uniform(0.7, 1.1)
        hh = height * rng.uniform(0.7, 1.15)
        wd = ln * 0.2
        rows = []
        for j in range(4):
            s = j / 3
            p = d * (0.15 + ln * s) + Vector((0, 0, 0.05 + hh * (4 * s * (1 - s)) ** 0.8 * (1 - 0.3 * s) + (0.12 if j == 3 else 0)))
            w = wd * (math.sin(math.pi * clamp(s * 0.85 + 0.1)) ** 0.7) if j < 3 else 0
            rows.append((p - side * w - Vector((0, 0, w * 0.45)), p, p + side * w - Vector((0, 0, w * 0.45))))
        for j in range(3):
            r0, s0, l0 = rows[j]
            r1, s1, l1 = rows[j + 1]
            if j == 2:
                tip = bm.verts.new(s1)
                vs = [bm.verts.new(r0), bm.verts.new(s0), bm.verts.new(l0)]
                bm.faces.new([vs[0], tip, vs[1]])
                bm.faces.new([vs[1], tip, vs[2]])
            else:
                bm.faces.new([bm.verts.new(r0), bm.verts.new(r1), bm.verts.new(s1), bm.verts.new(s0)])
                bm.faces.new([bm.verts.new(s0), bm.verts.new(s1), bm.verts.new(l1), bm.verts.new(l0)])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.001)
    ob = E.bm_to_obj(name, bm, [M['fern']], origin=False, recalc=False)

    def fn(co, n, poly):
        r = math.hypot(co.x, co.y) / length
        l = 0.68 + 0.42 * clamp(r) + 0.1 * clamp(co.z / height)
        return (l * (1 + 0.1 * r), l * (1 + 0.03 * r), l * (1 - 0.18 * r))
    paint(ob, fn)
    C.soft_normals(ob, lambda co: (co.x * 0.25, co.y * 0.25, 1.0), 0.7)
    return ob


def mushrooms(M, name, seed, cap, count=4, big=1.0):
    rng = random.Random(seed)
    bm = bmesh.new()
    for i in range(count):
        a = rng.random() * TAU
        d = 0 if i == 0 else rng.uniform(0.7, 1.4) * big
        x, y = math.cos(a) * d, math.sin(a) * d
        h = (rng.uniform(1.0, 1.5) if i == 0 else rng.uniform(0.5, 1.0)) * big
        r = h * rng.uniform(0.5, 0.65)
        lean = Vector((rng.uniform(-0.15, 0.15), rng.uniform(-0.15, 0.15), 1)).normalized()
        top = Vector((x, y, 0)) + lean * h
        E.tube(bm, [(x, y, -0.05), top], [r * 0.3, r * 0.22], segs=5, mi=0, cap_top=False)
        u = lean.orthogonal().normalized()
        w = lean.cross(u)
        segs = 7
        rim = [bm.verts.new(top + (u * math.cos(k / segs * TAU) + w * math.sin(k / segs * TAU)) * r - lean * r * 0.1) for k in range(segs)]
        mid = [bm.verts.new(top + (u * math.cos(k / segs * TAU) + w * math.sin(k / segs * TAU)) * r * 0.62 + lean * r * 0.42) for k in range(segs)]
        ap = bm.verts.new(top + lean * r * 0.62)
        un = bm.verts.new(top - lean * r * 0.02)
        for k in range(segs):
            k2 = (k + 1) % segs
            for vs, mi in (([rim[k], rim[k2], mid[k2], mid[k]], 1), ([mid[k], mid[k2], ap], 1), ([rim[k2], rim[k], un], 0)):
                f = bm.faces.new(vs)
                f.material_index = mi
                f.smooth = True
    ob = E.bm_to_obj(name, bm, [M['mushroom_stem'], M[cap]], origin=False)

    def fn(co, n, poly):
        if poly.material_index == 0:
            l = 0.78 + 0.2 * clamp(co.z)
            return (l, l, l * 0.96)
        l = 0.8 + 0.3 * clamp(n.z)
        return (l * 1.03, l, l * 0.95)
    paint(ob, fn)
    return ob


def log_mossy(M, name, seed, L=14.0, r=1.5):
    rng = random.Random(seed)
    bm = bmesh.new()
    pts, rad = [], []
    for i in range(9):
        t = i / 8
        pts.append((-L / 2 + L * t, math.sin(t * 2.4 + seed) * 0.5, r * 0.72 + math.sin(t * 5 + seed) * 0.08))
        rad.append(r * (1.0 - 0.22 * t) * (0.95 + rng.random() * 0.1))
    rings = E.tube(bm, pts, rad, segs=10, mi=0, cap_top=False)
    end_cap(bm, rings[0], 1)
    end_cap(bm, rings[-1], 1, flip=True)
    sr = E.tube(bm, [(1.5, 0.6, r * 1.0), (2.2, 1.8, r * 1.6), (2.4, 2.4, r * 1.9)], [0.5, 0.38, 0.3], segs=5, mi=0, cap_top=False)
    end_cap(bm, sr[-1], 1, flip=True)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.normal_update()
    for f in bm.faces:
        c = f.calc_center_median()
        if f.material_index == 0 and f.normal.z > 0.3 and fbm(Vector((c.x * 0.28, c.y * 0.28, 0.0)), 2, seed + 9) > -0.03:
            f.material_index = 2
    ob = E.bm_to_obj(name, bm, [M['bark'], M['wood_old'], M['moss']], origin=False, recalc=False)
    for p in ob.data.polygons:
        p.use_smooth = p.material_index != 1

    def fn(co, n, poly):
        mi = poly.material_index
        if mi == 2:
            l = 0.8 + 0.3 * clamp(n.z) + fbm(co * 0.8, 2, seed) * 0.15
            return (l * 1.05, l, l * 0.8)
        if mi == 1:
            l = 0.85 + fbm(co * 2, 2, seed) * 0.15
            return (l, l * 0.97, l * 0.9)
        l = 0.62 + 0.3 * clamp(n.z * 0.5 + 0.5) + fbm(co * 1.0, 2, seed) * 0.12
        return (l, l * 0.97, l * 0.92)
    paint(ob, fn)
    return ob


def stump_mossy(M, name, seed, r=1.9, h=2.1):
    rng = random.Random(seed)
    bm = bmesh.new()
    rings = E.tube(bm, [(0, 0, -0.25), (0, 0, 0.4), (0, 0, h * 0.75), (0, 0, h)], [r * 1.35, r * 1.1, r, r * 0.96], segs=9, mi=0, cap_top=False)
    top = rings[-1]
    for v in top:
        v.co.z += rng.uniform(-0.2, 0.15)
    c = bm.verts.new((0.1, 0, h + 0.05))
    for k in range(9):
        f = bm.faces.new([top[k], top[(k + 1) % 9], c])
        f.material_index = 1
    for k in range(5):
        a = k / 5 * TAU + rng.uniform(-0.25, 0.25)
        ca, sa = math.cos(a), math.sin(a)
        E.tube(bm, [(ca * r * 0.6, sa * r * 0.6, h * 0.6), (ca * r * 1.2, sa * r * 1.2, 0.55), (ca * r * 1.7, sa * r * 1.7, 0.0)],
               [r * 0.46, r * 0.36, r * 0.24], segs=5, mi=0)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.normal_update()
    for f in bm.faces:
        cc = f.calc_center_median()
        if (f.material_index == 1 and fbm(cc * 0.6, 2, seed) > -0.05) or \
           (f.material_index == 0 and f.normal.z > 0.35 and fbm(cc * 0.5, 2, seed + 2) > -0.1):
            f.material_index = 2
    ob = E.bm_to_obj(name, bm, [M['bark'], M['wood_old'], M['moss']], origin=False, recalc=False)
    for p in ob.data.polygons:
        p.use_smooth = p.material_index == 0

    def fn(co, n, poly):
        mi = poly.material_index
        if mi == 2:
            l = 0.85 + 0.3 * clamp(n.z) + fbm(co * 0.8, 2, seed) * 0.15
            return (l * 1.05, l, l * 0.8)
        if mi == 1:
            l = 0.82 + 0.18 * math.cos(math.hypot(co.x, co.y) * 5.0)
            return (l, l * 0.97, l * 0.9)
        l = 0.6 + 0.3 * clamp(co.z / h) + fbm(co * 1.0, 2, seed) * 0.12
        return (l, l * 0.97, l * 0.92)
    paint(ob, fn)
    return ob


def root(M, name, seed, L=6.0):
    rng = random.Random(seed)
    bm = bmesh.new()
    pts, rad = [], []
    for i in range(6):
        t = i / 5
        pts.append((-L / 2 + L * t, math.sin(t * 4 + seed) * 0.7, -0.15 + 0.95 * math.sin(t * math.pi) ** 0.7 * (0.75 + 0.25 * math.sin(t * 9 + seed))))
        rad.append(0.2 + 0.32 * math.sin(t * math.pi))
    E.tube(bm, pts, rad, segs=5, mi=0, cap_top=True)
    ob = E.bm_to_obj(name, bm, [M['bark']], origin=False)
    paint(ob, lambda co, n, p: tuple(v * (0.65 + 0.35 * clamp(n.z * 0.5 + 0.5)) for v in (1, 0.97, 0.92)))
    return ob


def litter(M, name, seed, count=14, spread=2.6):
    """Fallen leaves: flat little diamonds, for the leaf-litter flecks and the deer trails' edges."""
    rng = random.Random(seed)
    bm = bmesh.new()
    cols = []
    for i in range(count):
        a = rng.random() * TAU
        d = math.sqrt(rng.random()) * spread
        c = Vector((math.cos(a) * d, math.sin(a) * d, 0.06 + rng.random() * 0.05))
        th = rng.random() * TAU
        f = Vector((math.cos(th), math.sin(th), 0))
        s = Vector((-f.y, f.x, 0))
        ln, wd = rng.uniform(0.35, 0.6), rng.uniform(0.16, 0.26)
        tilt = Vector((0, 0, rng.uniform(-0.05, 0.08)))
        vs = [bm.verts.new(c - f * ln), bm.verts.new(c - s * wd - tilt), bm.verts.new(c + f * ln + tilt), bm.verts.new(c + s * wd + tilt)]
        bm.faces.new(vs)
        cols.append(rng.random())
    ob = E.bm_to_obj(name, bm, [M['litter']], origin=False, recalc=False)
    pal = [(1.0, 1.0, 1.0), (1.25, 1.1, 0.8), (0.75, 0.7, 0.75), (1.2, 0.8, 0.6), (0.95, 1.1, 0.7)]
    paint(ob, lambda co, n, p: pal[int(cols[p.index] * len(pal)) % len(pal)])
    C.soft_normals(ob, lambda co: (0, 0, 1), 0.9)
    return ob


# ------------------------------------------------------------------------------------------------ build

def build(coll=None):
    M = materials()
    objs = [
        E.pine(M, 'pine_4', 21.5, 5.6, 104, tiers=6),
        E.oak(M, 'oak_4', 16.5, 8.0, 204, (-0.3, 0.4)),
        E.bush(M, 'bush_4', 304, 1.15, blossoms='petal_white'),
        pine_down(M, 'pine_1__down', 111),
        pine_down(M, 'pine_2__down', 112, L=10.5, R=4.0),
        oak_down(M, 'oak_1__down', 211),
        oak_down(M, 'oak_2__down', 212, diam=9.6),
        bush_down(M, 'bush_1__down', 311),
        bush_down(M, 'bush_2__down', 312, diam=4.6),
        burnt(M, 'pine__burnt', 121, 'pine'),
        burnt(M, 'oak__burnt', 221, 'oak'),
        burnt(M, 'bush__burnt', 321, 'bush'),
        pine_far(M, 'pine_far_1', 27, 6.6, 131),
        pine_far(M, 'pine_far_2', 33, 7.6, 132, n=6),
        oak_far(M, 'oak_far_1', 21, 9.5, 231),
        oak_far(M, 'oak_far_2', 25, 11.5, 232),
        fern(M, 'fern_1', 401),
        fern(M, 'fern_2', 402, fronds=6, length=2.0, height=1.2),
        fern(M, 'fern_3', 403, fronds=9, length=3.2, height=2.0),
        mushrooms(M, 'mushrooms_1', 411, 'mushroom_cap', 4),
        mushrooms(M, 'mushrooms_2', 412, 'mushroom_cap2', 5, big=0.8),
        log_mossy(M, 'log_mossy', 421),
        stump_mossy(M, 'stump_mossy', 422),
        root(M, 'root_1', 431),
        root(M, 'root_2', 432, L=4.5),
        litter(M, 'litter_1', 441),
        litter(M, 'litter_2', 442, count=9, spread=1.8),
    ]
    for o in objs:
        C.link(o, coll)
    return objs


def report(objs, tag='ASSET'):
    for o in objs:
        me = o.data
        xs = [v.co.x for v in me.vertices]
        ys = [v.co.y for v in me.vertices]
        zs = [v.co.z for v in me.vertices]
        print('%s %-16s tris=%5d  x %.1f..%.1f  y %.1f..%.1f  z %.1f..%.1f  mats=%s' % (
            tag, o.name, C.tri_count(o), min(xs), max(xs), min(ys), max(ys), min(zs), max(zs),
            ','.join(m.name for m in me.materials)))


def main():
    C.reset_scene()
    objs = build()
    path = os.path.join(C.ASSETS, 'env_forest.glb')
    C.export_glb(path, objs)
    report(objs)
    print('WROTE', path, os.path.getsize(path), 'bytes')


if __name__ == '__main__':
    main()
