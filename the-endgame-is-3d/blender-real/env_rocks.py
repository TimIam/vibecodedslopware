# The Endgame is 3D, real look: the Clearing's stone: the two marker boulders, the henge's standing stones, the cairn.
#
# Every stone is sculpted at high resolution (an icosphere pushed into shape: broad hewn planes, a network of
# fracture lines with the blocks between them stepped in and out, weathering), given its moss and lichen there, then
# decimated to its budget, so the triangles end up where the form is. Hard edges are split, the rest shades smooth.

import bmesh
import math
import random
from mathutils import Vector, Matrix, noise

from env_util import (TAU, UP, lerp, clamp, smoothstep, fbm, n3, new_obj, join, tube, bez, ico, merge, paint, ao, sharp, smooth, lathe,
                      decimate, fit, center_xy, bounds, tri_count, ensure_color, _off)
import env_trees as T

STONE, MOSS, LICHEN = 0, 1, 2


def _hash3(p):
    s = math.sin(p.x * 127.1 + p.y * 311.7 + p.z * 74.7) * 43758.5453
    return s - math.floor(s)


def fracture(p, freq, seed):
    """(how near p is to a fracture line 0..1, the block's own random number 0..1)."""
    d, pts = noise.voronoi(p * freq + _off(seed), distance_metric='DISTANCE')
    return clamp(1 - (d[1] - d[0]) * 3.2), _hash3(pts[0])


def sculpt(R, seed, cuts=9, lump=0.18, cut_hard=0.9, frac=(0.32, 0.22, 0.16), fine=0.05, sub=4, boxy=1.0, flat_base=0.3,
           planes=None, cut_lo=-0.25, cut_dist=(0.7, 0.9)):
    """A stone as a bmesh with radii R. cuts: how many random hewn planes (or give planes [(normal, dist)]);
    frac = (frequency, crack depth, block step); boxy < 1 squares the section; flat_base squashes what is under the
    middle. Each vert keeps its direction from the middle in the layer 'dir' and its crack depth in 'crk'."""
    rng = random.Random(int(seed * 1000) + 17)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0)
    if planes is None:
        planes = []
        for i in range(cuts):
            a = rng.uniform(0, TAU)
            el = rng.uniform(cut_lo, 1.0)
            planes.append((Vector((math.cos(a) * math.cos(el), math.sin(a) * math.cos(el), math.sin(el))), rng.uniform(*cut_dist)))
    dl = bm.verts.layers.float_vector.new('dir')
    cl = bm.verts.layers.float.new('crk')
    R = Vector(R)
    for v in bm.verts:
        d = v.co.normalized()
        q = d.copy()
        if boxy != 1.0:
            q = Vector((math.copysign(abs(d.x) ** boxy, d.x), math.copysign(abs(d.y) ** boxy, d.y), math.copysign(abs(d.z) ** boxy, d.z)))
        p = q * (1 + fbm(d * 1.15, 3, seed) * lump)
        for nn, dist in planes:
            over = p.dot(nn) - dist
            if over > 0:
                p -= nn * over * cut_hard
        ps = Vector((p.x * R.x, p.y * R.y, p.z * R.z))
        fr, block = fracture(ps, frac[0], seed)
        crack = smoothstep(0.55, 1.0, fr)
        ps -= d * (crack * frac[1] + (block - 0.5) * frac[2] * (1 - crack))
        ps += d * n3(ps * 1.7, seed + 5) * fine
        if ps.z < 0:
            ps.z *= flat_base
        v.co = ps
        v[dl] = d
        v[cl] = crack
    for f in bm.faces:
        f.smooth = True
    return bm


def dress(bm, seed, moss_top=0.5, moss_foot=0.8, moss_crack=0.5, lichen=None, push=0.1, ground=0.0, top_from=None, side=None):
    """Gives the sculpt its moss (on what faces the sky, in the cracks near the top, creeping up from the grass) and
    lichen (pale crusts on the steeper faces). Thresholds: lower moss_top = more moss; None = none."""
    bm.normal_update()
    cl = bm.verts.layers.float.get('crk')
    zmax = max(v.co.z for v in bm.verts)
    top_from = zmax * 0.45 if top_from is None else top_from
    for f in bm.faces:
        c = f.calc_center_median()
        n = f.normal
        crk = sum(v[cl] for v in f.verts) / len(f.verts) if cl else 0.0
        wob = fbm(c * 0.3, 2, seed + 4)
        m = False
        if moss_top is not None and c.z > top_from:
            k = n.z + wob * 0.45 + crk * moss_crack + (Vector(side).normalized().dot(n) * 0.3 if side else 0.0)
            m = k > 1.0 - moss_top
        if moss_foot is not None and not m:
            m = c.z - ground < moss_foot * (0.1 + 2.3 * max(0.0, fbm(c * 1.7, 2, seed + 7) + 0.22)) and n.z > -0.3
        if m:
            f.material_index = MOSS
        elif lichen is not None and abs(n.z) < 0.8 and fbm(c * 0.55, 2, seed + 11) > 0.78 - lichen and c.z > ground + 0.5:
            f.material_index = LICHEN
    _vote(bm, MOSS, STONE, 2)
    _vote(bm, LICHEN, STONE, 2)
    if push:
        vs = set()
        for f in bm.faces:
            if f.material_index == MOSS:
                vs.update(f.verts)
        for v in vs:
            edge = any(g.material_index != MOSS for g in v.link_faces)
            v.co += v.normal * push * (0.25 if edge else 1.0) * (0.6 + 0.7 * abs(n3(v.co * 1.1, seed + 9)))


def _vote(bm, mi, other, passes):
    for _ in range(passes):
        ch = []
        for f in bm.faces:
            if f.material_index not in (mi, other):
                continue
            nb = [g for e in f.edges for g in e.link_faces if g is not f]
            same = sum(1 for g in nb if g.material_index == f.material_index)
            if nb and same < len(nb) / 2:
                ch.append((f, other if f.material_index == mi else mi))
        for f, m in ch:
            f.material_index = m


def stone_paint(seed, h, tint=(1.0, 1.0, 1.0), streak=0.5, ground=0.0, crack=None):
    """Granite: a slow warm-and-cool mottle, mineral flecks, rain streaks down the faces, damp and dark at the foot,
    bleached on top; moss deep at the foot and yellow-green in the sun; lichen pale and blotchy."""
    def fn(co, n, mn, poly):
        z = co.z - ground
        if mn.startswith('moss'):
            up = clamp(n.z) * smoothstep(h * 0.3, h * 0.7, z)
            l = 0.66 + fbm(co * 1.3, 2, seed) * 0.2 + 0.36 * up
            return (l * (1 + 0.12 * up), l * (1 + 0.03 * up), l * (0.92 - 0.3 * up))
        if mn.startswith('lichen'):
            l = 0.8 + fbm(co * 2.2, 2, seed + 3) * 0.24
            return (l, l * 0.98, l * 0.86)
        if mn.startswith('grass') or mn.startswith('petal') or mn.startswith('flower') or mn.startswith('bark') or mn.startswith('leaf'):
            return None
        warm = fbm(co * 0.28, 2, seed + 2)
        fleck = n3(co * 5.5, seed + 6) * 0.06
        run = fbm(Vector((co.x * 0.9, co.y * 0.9, co.z * 0.14)), 3, seed + 8) * 0.2 * streak * (1 - abs(n.z))
        l = 0.92 + run + fleck + 0.08 * fbm(co * 0.9, 2, seed + 1)
        l *= lerp(0.86, 1.0, smoothstep(0.0, min(2.0, h * 0.4), z))
        l *= 1.0 + 0.08 * clamp(n.z) * smoothstep(h * 0.4, h, z)
        if crack:      # dirt in the fracture lines: (frequency, seed) as the sculpt used them
            l *= 1 - 0.3 * smoothstep(0.5, 1.0, fracture(co, crack[0], crack[1])[0])
        c = [l * (1 + 0.07 * warm) * tint[0], l * tint[1], l * (1 - 0.09 * warm) * tint[2]]
        # painted lichen: soft pale-yellow and grey-green blooms on the weather side, none near the damp foot
        li = smoothstep(0.3, 0.62, fbm(co * 0.62, 3, seed + 12)) * smoothstep(0.6, 1.8, z) * (1 - 0.6 * clamp(n.z))
        if li > 0:
            c = [lerp(c[0], 0.97, li * 0.5), lerp(c[1], 0.95, li * 0.5), lerp(c[2], 0.72, li * 0.5)]
        gr = smoothstep(0.3, 0.6, fbm(co * 0.5, 2, seed + 14)) * smoothstep(1.6, 0.2, z)
        if gr > 0:      # green algae where it stays damp
            c = [c[0] * (1 - 0.22 * gr), c[1] * (1 - 0.04 * gr), c[2] * (1 - 0.34 * gr)]
        return c
    return fn


def _paint(ob, fn):
    """Paints with fn. Where stone meets moss the stone is stained green and the moss thins and darkens, so the
    triangle edge between the two materials does not read."""
    ensure_color(ob)
    names = [s.material.name for s in ob.material_slots]
    mossy = set()
    for p in ob.data.polygons:
        if names[p.material_index].startswith('moss'):
            mossy.update(p.vertices)
    edge = set()
    for p in ob.data.polygons:
        if not names[p.material_index].startswith('moss'):
            edge.update(v for v in p.vertices if v in mossy)
    index = {tuple(round(x, 5) for x in v.co): v.index for v in ob.data.vertices}
    crk = ob.data.attributes.get('crk')
    crk = [d.value for d in crk.data] if crk else None

    def wrap(co, n, mn, poly):
        c = fn(co, n, mn, poly)
        if c is None:
            return (1.0, 1.0, 1.0)
        vi = index.get(tuple(round(x, 5) for x in co))
        if crk and vi is not None and mn.startswith('stone'):      # dirt in the fracture lines
            k = 1 - 0.34 * smoothstep(0.15, 0.9, crk[vi])
            c = (c[0] * k, c[1] * k, c[2] * k * 0.97)
        if vi in edge:
            if mn.startswith('moss'):
                return (c[0] * 0.8, c[1] * 0.82, c[2] * 0.8)
            return (c[0] * 0.6, c[1] * 0.76, c[2] * 0.42)
        return c
    paint(ob, wrap)


def rosettes(ob, M, seed, count, radius, zmin=0.8):
    """Crusts of lichen as the `lichen` material: small round six-sided patches laid on the stone's steeper faces,
    their rims pressed onto the surface, pale in the middle. Returns them as an object to join."""
    from mathutils.bvhtree import BVHTree
    rng = random.Random(int(seed * 31) + 5)
    me = ob.data
    bvh = BVHTree.FromPolygons([v.co.copy() for v in me.vertices], [tuple(p.vertices) for p in me.polygons])
    names = [s.material.name for s in ob.material_slots]
    cand = [p for p in me.polygons if names[p.material_index].startswith('stone') and abs(p.normal.z) < 0.8 and p.center.z > zmin]
    fol = T.Foliage()
    made = 0
    tries = 0
    while cand and made < count and tries < count * 8:
        tries += 1
        p = cand[rng.randrange(len(cand))]
        n = p.normal.copy()
        c = p.center + n * 0.02
        r = rng.uniform(*radius)
        u = n.orthogonal().normalized()
        w = n.cross(u)
        rim = []
        ok = True
        for k in range(6):
            a = k / 6 * TAU + rng.uniform(-0.2, 0.2)
            q = c + (u * math.cos(a) + w * math.sin(a)) * r * rng.uniform(0.75, 1.1)
            loc, nn, idx, dist = bvh.find_nearest(q)
            if loc is None or dist > r * 0.6 or nn.dot(n) < 0.3:
                ok = False
                break
            rim.append((loc + nn * 0.03, nn))
        if not ok:
            continue
        tone = rng.uniform(0.82, 1.0)
        warm = rng.uniform(-0.5, 1.0)
        cc = (tone, tone * (1 - 0.02 * warm), tone * (1 - 0.14 * max(0.0, warm)))
        rc = (tone * 0.8, tone * 0.82, tone * 0.72)
        for k in range(6):
            (a, na), (b, nb) = rim[k], rim[(k + 1) % 6]
            fol.poly([c + n * 0.03, a, b], [(0, 0)] * 3, [n, na, nb], [cc, rc, rc], 0, double=False)
        made += 1
    lob = fol.obj(ob.name + '_lichen', [M['lichen']])
    T.apply_nrm(lob)
    return lob


def cushions(ob, M, seed, count, radius, zmin=0.0, spread=(3.0, 3.0), side=None, at=(0.0, 0.0)):
    """Moss as it grows on a boulder: soft cushions sitting on what faces the sky, each a low lumpy dome pressed
    into the stone (found by casting down onto ob). spread: the half-size of the patch they scatter over, round at;
    side: a flat direction they favour. Returns them as an object to join."""
    from mathutils.bvhtree import BVHTree
    rng = random.Random(int(seed * 17) + 3)
    me = ob.data
    bvh = BVHTree.FromPolygons([v.co.copy() for v in me.vertices], [tuple(p.vertices) for p in me.polygons])
    bm = bmesh.new()
    made = tries = 0
    while made < count and tries < count * 12:
        tries += 1
        x = at[0] + rng.uniform(-1, 1) * spread[0] + (side[0] * spread[0] * 0.4 if side else 0.0)
        y = at[1] + rng.uniform(-1, 1) * spread[1] + (side[1] * spread[1] * 0.4 if side else 0.0)
        loc, n, idx, dist = bvh.ray_cast(Vector((x, y, 50.0)), Vector((0, 0, -1)))
        if loc is None or loc.z < zmin or n.z < 0.35:
            continue
        r = rng.uniform(*radius)
        rot = UP.rotation_difference((n + UP * 0.6).normalized()).to_matrix().to_4x4()
        tmp = bmesh.new()
        hgt = rng.uniform(0.5, 0.7)
        lathe(tmp, [(1.0, -0.22), (0.9, 0.3), (0.5, 0.86), (0.0, 1.0)], segs=7)
        sy = rng.uniform(0.85, 1.15)
        for v in tmp.verts:
            d = Vector((v.co.x, v.co.y, v.co.z)).normalized()
            k = 1 + 0.25 * n3(d * 1.6 + Vector((made * 3.1, 0, 0)), seed)
            p = Vector((v.co.x * r * k, v.co.y * r * k * sy, v.co.z * r * hgt * (0.8 + 0.4 * abs(k - 0.75))))
            v.co = rot @ p + loc - n * r * 0.05
        merge(bm, tmp, 0)
        made += 1
    return new_obj(ob.name + '_moss', bm, [M['moss']], recalc=True)


def _finish(name, bm, mats, tris, angle=55.0):
    ob = new_obj(name, bm, mats)
    decimate(ob, tris)
    sharp(ob, angle)
    return ob


def _pebble(M, seed, R, at, rot=0.0, tris=70, mat='stone', cuts=5):
    bm = sculpt(R, seed, cuts=cuts, lump=0.2, frac=(0.5, 0.05, 0.05), fine=0.02, sub=2, flat_base=0.5)
    ob = _finish('peb', bm, [M[mat]], tris, 45)
    ob.data.transform(Matrix.Translation(Vector(at)) @ Matrix.Rotation(rot, 4, 'Z'))
    return ob


# ------------------------------------------------------------------------------------------------ the two boulders

def rock_a(M):
    """ROCK: a broad, old, fractured granite boulder under a thick cap of moss, a slab that has split off leaning at
    its side, rubble at its foot, a tuft of grass and two daisies rooted in the moss."""
    seed = 3.0
    bm = sculpt((5.0, 4.2, 3.9), seed, cuts=10, lump=0.22, cut_hard=0.97, frac=(0.24, 0.34, 0.2), fine=0.05, cut_dist=(0.58, 0.86))
    zmin = min(v.co.z for v in bm.verts)
    for v in bm.verts:
        v.co.z -= zmin + 0.3
    dress(bm, seed, moss_top=None, moss_foot=0.5, push=0.1)
    main = _finish('rockA_main', bm, [M['stone'], M['moss'], M['lichen']], 620)
    parts = [main]
    # the cap: cushions of moss over the crown and down into the hollows on the shady side
    parts.append(cushions(main, M, seed, 10, (1.0, 1.8), zmin=3.6, spread=(3.4, 2.8)))
    parts.append(cushions(main, M, seed + 1, 4, (0.5, 0.9), zmin=1.6, spread=(4.6, 3.8), side=(0.3, 1)))
    # the slab that came away, and what crumbled off with it
    sb = slab(3.6, 3.0, 1.1, 8.0, top_slant=0.7, levels=4, groove=0.08, sunk=0.5)
    so = new_obj('slab', sb, [M['stone'], M['moss'], M['lichen']], recalc=True)
    decimate(so, 150)
    sharp(so, 36)
    so.data.transform(Matrix.Translation((3.3, -3.5, -0.1)) @ Matrix.Rotation(0.42, 4, 'Z') @ Matrix.Rotation(0.62, 4, 'X'))
    parts.append(so)
    parts.append(_pebble(M, 9.0, (0.75, 0.6, 0.45), (-3.9, -3.5, 0.18), 0.4, 50))
    parts.append(_pebble(M, 10.0, (0.5, 0.42, 0.3), (-2.7, -4.0, 0.12), 1.3, 36))
    parts.append(_pebble(M, 11.0, (0.55, 0.45, 0.34), (4.7, 2.2, 0.14), 2.0, 36, mat='stone_dark'))
    ob = join(parts, 'rockA')
    _paint(ob, stone_paint(seed, 7.4))
    ao([ob], strength=0.36, dist=4.5, samples=18)
    ob = join([ob, rosettes(ob, M, seed, 9, (0.25, 0.6), zmin=0.9)], 'rockA')
    # growing on the cap: a tuft of grass and two daisies (coloured as they are made)
    import env_ground as G
    lo, hi = bounds(ob)
    top = max((v.co for v in ob.data.vertices if abs(v.co.x - 0.6) < 1.2 and abs(v.co.y - 0.4) < 1.2), key=lambda c: c.z)
    fol = T.Foliage()
    rng = random.Random(11)
    G.blades(fol, rng, Vector((top.x, top.y, top.z - 0.15)), 9, 0.45, 1.5, 0.2, mi=0)
    for (dx, dy, hh) in ((0.9, -0.5, 1.15), (-0.4, 0.75, 1.4)):
        G.flower(fol, rng, Vector((top.x + dx, top.y + dy, top.z - 0.3)), hh, 0.34, 0, 1, 2, petals=7)
    tuft = fol.obj('rockA_tuft', [M['grass'], M['petal_white'], M['flower_center']])
    ob = join([ob, tuft], 'rockA')
    T.apply_nrm(ob)
    fit(ob, size=(10.8, 8.92), zmin=-0.12, zmax=7.43, center=True)
    return ob


def rock_b(M):
    """OTHER ROCK: a taller boulder that frost has split in two, the halves leaning apart, lichen on its faces, a
    little moss in the cleft and at its foot, a crooked sapling growing out of the crack."""
    parts = []
    for side, sd in ((-1, 7.0), (1, 9.0)):
        # each half is hewn flat on the side that faces the other
        planes = [(Vector((-side, 0, 0.06)).normalized(), 0.2)]
        rng = random.Random(int(sd))
        for i in range(8):
            a = rng.uniform(0, TAU)
            el = rng.uniform(-0.2, 1.0)
            planes.append((Vector((math.cos(a) * math.cos(el), math.sin(a) * math.cos(el), math.sin(el))), rng.uniform(0.6, 0.86)))
        bm = sculpt((2.7, 3.9, 4.5 if side < 0 else 4.0), sd, planes=planes, lump=0.16, cut_hard=0.97, frac=(0.26, 0.32, 0.2), fine=0.05)
        zmin = min(v.co.z for v in bm.verts)
        rot = Matrix.Rotation(side * 0.09, 4, 'Y') @ Matrix.Rotation(side * 0.06, 4, 'Z')
        for v in bm.verts:
            v.co.z -= zmin + 0.3
            v.co = rot @ v.co
            v.co.x += side * 1.75
        dress(bm, sd, moss_top=None, moss_foot=0.45, push=0.1)
        half = _finish('rockB_%d' % side, bm, [M['stone'], M['moss'], M['lichen']], 470)
        parts.append(half)
        parts.append(cushions(half, M, sd, 4, (0.5, 1.0), zmin=3.0, spread=(2.0, 3.0), side=(0, 1), at=(side * 1.9, 0.6)))
    parts.append(_pebble(M, 12.0, (0.9, 0.7, 0.5), (0.3, -3.9, 0.2), 0.7, 56))
    parts.append(_pebble(M, 13.0, (0.55, 0.5, 0.36), (-1.2, -4.2, 0.14), 2.2, 36, mat='stone_dark'))
    parts.append(_pebble(M, 14.0, (0.6, 0.45, 0.33), (3.9, 2.6, 0.14), 1.1, 36))
    ob = join(parts, 'rockB')
    _paint(ob, stone_paint(7.0, 7.7, tint=(1.0, 0.99, 0.97)))
    ao([ob], strength=0.36, dist=4.5, samples=18)
    ob = join([ob, rosettes(ob, M, 7.0, 12, (0.25, 0.6), zmin=0.9)], 'rockB')
    # the sapling in the crack
    wood = bmesh.new()
    fol = T.Foliage()
    T.sapling(wood, fol, (0.0, 0.3, 1.2), (0.8, -0.3, 6.9), 4, mi_wood=0, mi_leaf=0)
    wob = new_obj('rockB_stem', wood, [M['bark']], recalc=True)
    paint(wob, lambda co, n, mn, poly: (lerp(0.6, 0.95, smoothstep(1.5, 4.5, co.z)),) * 3)
    lob = fol.obj('rockB_leaves', [M['leaf']])
    ob = join([ob, wob, lob], 'rockB')
    T.apply_nrm(ob)
    fit(ob, size=(9.22, 8.25), zmin=-0.12, zmax=7.74, center=True)
    return ob


# ------------------------------------------------------------------------------------------------ the henge

def slab(h, w, d, seed, lean=0.0, top_slant=0.4, levels=None, groove=0.2, sunk=0.4):
    """A hewn slab as a bmesh, standing on z = -sunk: a chamfered rectangle lofted up through a few uneven courses
    (broad face along X), tapering, with a slanted broken top, then cut finer and weathered: rain grooves down the
    faces, pits, the arrises left crisp."""
    rng = random.Random(int(seed * 100))
    bm = bmesh.new()
    n = levels or max(5, int(round(h / 0.95)) + 1)
    chamf = [rng.uniform(0.22, 0.7) for _ in range(4)]
    sl = rng.choice((-1, 1)) * top_slant
    rings = []
    for i in range(n):
        t = i / (n - 1)
        z = lerp(-sunk, h, t)
        hw = w / 2 * lerp(1.1, 0.74, t ** 1.7) * (1 + 0.05 * math.sin(t * 6.3 + seed))
        hd = d / 2 * lerp(1.12, 0.78, t ** 1.3) * (1 + 0.06 * math.sin(t * 4.7 + seed * 2))
        c = [k * hd * lerp(1.0, 1.25, t) for k in chamf]
        pts = [(hw, hd - c[0]), (hw - c[0], hd), (hw / 3, hd), (-hw / 3, hd), (-hw + c[1], hd), (-hw, hd - c[1]),
               (-hw, -hd + c[2]), (-hw + c[2], -hd), (-hw / 3, -hd), (hw / 3, -hd), (hw - c[3], -hd), (hw, -hd + c[3])]
        ox = fbm(Vector((seed, t * 2.0, 0)), 2, seed) * 0.22 * t + z * lean
        oy = fbm(Vector((seed, t * 2.0, 5)), 2, seed) * 0.12 * t + z * lean * 0.3
        ring = []
        for k, (x, y) in enumerate(pts):
            j = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1))) * 0.05
            zz = z + (sl * (x / hw) * 0.55 * w * 0.5 + rng.uniform(-0.12, 0.12)) * (1.0 if i == n - 1 else 0.35 if i == n - 2 else 0.0)
            ring.append(bm.verts.new(Vector((x + ox, y + oy, zz)) + j))
        rings.append(ring)
    m = len(rings[0])
    for a, b in zip(rings, rings[1:]):
        for k in range(m):
            bm.faces.new([a[k], a[(k + 1) % m], b[(k + 1) % m], b[k]])
    top = rings[-1]
    cen = sum((v.co for v in top), Vector()) / m + Vector((0, 0, 0.12))
    cv = bm.verts.new(cen)
    for k in range(m):
        bm.faces.new([top[k], top[(k + 1) % m], cv])
    bm.faces.new(list(reversed(rings[0])))
    bmesh.ops.subdivide_edges(bm, edges=list(bm.edges), cuts=1, use_grid_fill=True)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bm.normal_update()
    for v in bm.verts:
        p = v.co
        out = Vector((v.normal.x, v.normal.y, 0))
        if out.length < 0.2:
            continue
        out.normalize()
        g = max(0.0, fbm(Vector((p.x * 2.3, p.y * 2.3, p.z * 0.13)), 2, seed + 2)) * groove
        pit = max(0.0, n3(p * 2.2, seed + 5)) * 0.05
        v.co = p - out * (g + pit) * smoothstep(-0.2, 0.4, p.z)
    for f in bm.faces:
        f.smooth = True
        f.material_index = STONE
    return bm


def standing_stone(M, name, h, w, d, seed, lean=0.06, box=None, top_slant=0.4):
    """A rough-hewn menhir: sunk a little in the ground and leaning, moss at its foot and on its top, lichen blooms
    on its faces."""
    bm = slab(h, w, d, seed, lean=lean, top_slant=top_slant)
    dress(bm, seed, moss_top=0.3, moss_foot=0.62, push=0.05, top_from=h * 0.7)
    ob = new_obj(name, bm, [M['stone'], M['moss'], M['lichen']], recalc=True)
    sharp(ob, 36)
    _paint(ob, stone_paint(seed, h, streak=1.0))
    ao([ob], strength=0.36, dist=2.5, samples=16)
    ob = join([ob, rosettes(ob, M, seed, 5, (0.16, 0.34), zmin=1.2)], name)
    if box:
        fit(ob, size=(box[0], box[1]), zmin=-0.35, zmax=box[2], center=True)
    return ob


def cairn(M):
    """A waymark of flat river stones: three bedded in the grass, the rest stacked on them, each smaller than the
    one under it and a little askew, moss between the lowest."""
    rng = random.Random(21)
    stones = [  # x, y, z (middle), rx, ry, rz, material, tris
        (-1.12, 0.38, 0.42, 1.22, 1.0, 0.6, 'stone', 110), (1.05, 0.42, 0.38, 1.12, 0.98, 0.54, 'stone_dark', 100),
        (0.02, -0.95, 0.36, 1.08, 0.92, 0.52, 'stone', 100), (-0.2, 0.02, 1.22, 1.12, 0.95, 0.44, 'stone', 100),
        (0.22, -0.08, 1.92, 0.9, 0.78, 0.36, 'stone_dark', 84), (0.02, 0.06, 2.5, 0.7, 0.6, 0.32, 'stone', 72),
        (0.16, -0.02, 3.0, 0.5, 0.44, 0.26, 'stone', 60), (0.1, 0.04, 3.4, 0.32, 0.29, 0.2, 'stone_dark', 44),
        (0.14, 0.02, 3.68, 0.18, 0.16, 0.13, 'stone', 28),
        (1.75, -0.95, 0.14, 0.34, 0.3, 0.2, 'stone', 28), (-1.5, -0.95, 0.12, 0.3, 0.26, 0.17, 'stone_dark', 24),
    ]
    parts = []
    for i, (x, y, z, rx, ry, rz, mat, tris) in enumerate(stones):
        bm = sculpt((rx, ry, rz), 30.0 + i, cuts=3, lump=0.16, cut_hard=0.5, frac=(0.5, 0.0, 0.0), fine=0.015, sub=2, flat_base=1.0,
                    cut_lo=0.4)
        rot = Matrix.Rotation(rng.uniform(0, TAU), 4, 'Z') @ Matrix.Rotation((rng.random() - 0.5) * 0.24, 4, 'X')
        for v in bm.verts:
            v.co = rot @ v.co + Vector((x, y, z))
        if z < 0.6:
            dress(bm, 30.0 + i, moss_top=None, moss_foot=0.55, lichen=None, push=0.04)
        ob = new_obj('cs', bm, [M['stone'], M['moss'], M['lichen'], M['stone_dark']])
        if mat == 'stone_dark':
            for p in ob.data.polygons:
                if p.material_index == 0:
                    p.material_index = 3
        decimate(ob, tris)
        smooth(ob)
        tone = rng.uniform(0.88, 1.06)
        warm = rng.uniform(-1, 1)
        _paint(ob, stone_paint(30.0 + i, 1.2, tint=(tone * (1 + 0.05 * warm), tone, tone * (1 - 0.06 * warm)), streak=0.0, ground=z - rz))
        parts.append(ob)
    ob = join(parts, 'cairn')
    ao([ob], strength=0.55, dist=2.0, samples=18)
    fit(ob, size=(4.28, 3.54), zmin=-0.08, zmax=3.8, center=True)
    return ob


def makers(M):
    return {
        'rockA': lambda: rock_a(M),
        'rockB': lambda: rock_b(M),
        'stone_tall': lambda: standing_stone(M, 'stone_tall', 6.9, 2.75, 1.25, 41.0, lean=0.05, box=(2.61, 1.05, 6.2)),
        'stone_short': lambda: standing_stone(M, 'stone_short', 5.0, 2.7, 1.3, 43.0, lean=-0.06, box=(2.5, 1.03, 4.37), top_slant=0.6),
        'cairn': lambda: cairn(M),
    }
