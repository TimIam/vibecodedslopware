# The Endgame is 3D, real look: the secret level (the fen) -> assets-real/env_fen.glb (docs/SPEC-REAL.md, Round 2).
#
#   B="C:\Program Files\Blender Foundation\Blender 5.1\blender.exe"
#   "$B" --background --factory-startup --python the-endgame-is-3d/blender-real/env_fen.py                 # build + export
#   ... -- out <file.glb>                       # export somewhere else (a scratch folder: check it, then copy it in)
#   ... -- preview <dir>                        # pictures of every object and of a staged bank
#   ... -- only reed_1,crater_1 preview <dir>   # build just those (no export)
#
# The same 15 objects as the toon blender/env_fen.py, same names, same boxes, origins on the ground / the water
# (z = 0 is the water's surface): lily_pad_1 lily_pad_2 lily_pad_flower reed_1..3 bulrush_1..2 bog_cotton
# sedge_tussock fen_stump fen_log crater_1 crater_2 crater_pool. No textures and no UVs: js/levels3d/fen.js bakes
# every plant of a chunk into one mesh by vertex colour, so there are no leaf cards here. Thin things (blades,
# pads, petals) are built with BOTH faces carrying one upward-leaning normal, as Level 1's grass is.
#
# Builders: the wood is env_forest_parts' (log_mossy, stump_mossy) in wet colours; blades are env_ground's kind.

import bpy
import bmesh
import math
import os
import random
import sys
from mathutils import Vector, Matrix

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common_real as CR  # noqa: E402
import env_util as U  # noqa: E402
from env_util import TAU, UP, lerp, clamp, smoothstep, fbm, n3, new_obj, join, tube, ico, lathe, paint, ao  # noqa: E402
import env_trees as T  # noqa: E402
import env_forest_parts as P  # noqa: E402

OUT = os.path.join(CR.ASSETS_REAL, 'env_fen.glb')
CRATER_R = 8.0          # nominal crater radius; the rules' k.r is 7..9 -> the engine scales by k.r / 8


def materials():
    m = CR.mat
    return {
        'lily_pad': m('lily_pad', '#4f7d3a'),
        'petal_lilac': m('petal_lilac', '#d9c6e2'),
        'flower_center': m('flower_center', '#e0aa3a'),
        'reed': m('reed', '#b4b878'),              # blades are tinted green by vertex colour, plumes left pale
        'bulrush': m('bulrush', '#6b4a30'),
        'cotton': m('cotton', '#e9e6d6'),
        'sedge': m('sedge', '#7a8f48'),
        'bark_wet': m('bark_wet', '#5c4a3a'),
        'wood_rot': m('wood_rot', '#8f7a5e'),
        'moss_wet': m('moss_wet', '#647f3a'),
        'mud_rim': m('mud_rim', '#6a5138'),
        'mud': m('mud', '#47382a'),
        'water_dark': m('water_dark', '#274a50'),
    }


def B(x0, x1, y0, y1, z0, z1):
    return ((x0, x1), (y0, y1), (z0, z1))


# ------------------------------------------------------------------------------------------------ blades

def blade(fol, base, h, width, d, lean, mi, col, segs=3, twist=0.0):
    """A long leaf from base: h tall, leaning along d (flat direction) more and more toward the tip; segs quads and
    a point. col(t) -> the colour at height share t. Both faces, one normal leaning up."""
    base = Vector(base)
    d = Vector((d[0], d[1], 0)).normalized()
    side0 = Vector((-d.y, d.x, 0))

    def at(t):
        return base + UP * (h * t * (1 - 0.32 * lean * t * t)) + d * (lean * h * t * t)

    def nrm(t):
        return (UP + d * 0.4 * t).normalized()
    rows = []
    for i in range(segs + 1):
        t = i / (segs + 0.6)
        a = twist * t
        side = side0 * math.cos(a) + d * math.sin(a) * 0.4
        w = width * (1 - 0.45 * t) * 0.5
        rows.append((at(t) - side * w, at(t) + side * w, t))
    for (l0, r0, t0), (l1, r1, t1) in zip(rows, rows[1:]):
        fol.poly([l0, r0, r1, l1], [(0, 0)] * 4, [nrm(t0), nrm(t0), nrm(t1), nrm(t1)], [col(t0), col(t0), col(t1), col(t1)], mi)
    l, r, t = rows[-1]
    fol.poly([l, r, at(1.0)], [(0, 0)] * 3, [nrm(t), nrm(t), nrm(1.0)], [col(t), col(t), col(1.0)], mi)


def reed_col(tone, dry=0.0, green=(0.6, 0.86, 0.46)):
    """Green at the foot (dark and wet), yellowing toward the tip; dry: how far it has gone to straw."""
    def col(t):
        l = lerp(0.5, 1.0, t ** 0.7) * tone
        k = clamp(dry + 0.5 * t * t)
        return (l * lerp(green[0], 0.96, k), l * lerp(green[1], 0.9, k), l * lerp(green[2], 0.62, k))
    return col


def stalk(fol, base, top, r, mi, col0, col1):
    """A thin three-sided stem."""
    base, top = Vector(base), Vector(top)
    rings = [[p + Vector((math.cos(k / 3 * TAU), math.sin(k / 3 * TAU), 0)) * rr for k in range(3)] for p, rr in ((base, r), (top, r * 0.7))]
    for k in range(3):
        q = [rings[0][k], rings[0][(k + 1) % 3], rings[1][(k + 1) % 3], rings[1][k]]
        ns = [((p - base) * Vector((1, 1, 0))).normalized() * 0.5 + UP * 0.8 for p in q]
        fol.poly(q, [(0, 0)] * 4, ns, [col0, col0, col1, col1], mi, double=False)


def reeds(M, name, S):
    """A clump of reed: long blades, and (plumes > 0) flowering stems with a feathery head, or (heads > 0) bulrush
    stalks with their brown velvet clubs. S: seed, count, h, spread, plumes, heads, box."""
    rng = random.Random(S['seed'])
    fol = T.Foliage()
    h, spread = S['h'], S['spread']
    REED, RUSH = 0, 1
    for i in range(S['count']):
        a = rng.uniform(0, TAU)
        d = math.sqrt(rng.random()) * spread
        la = a + rng.uniform(-0.7, 0.7)
        blade(fol, (math.cos(a) * d, math.sin(a) * d, 0), h * rng.uniform(0.5, 1.0), rng.uniform(0.22, 0.34), (math.cos(la), math.sin(la)),
              rng.uniform(0.12, 0.42), REED, reed_col(rng.uniform(0.82, 1.0), dry=0.35 if rng.random() < 0.25 else 0.0), segs=S.get('segs', 2),
              twist=rng.uniform(-0.8, 0.8))
    for i in range(S.get('plumes', 0)):
        a = i / max(1, S['plumes']) * TAU + rng.random()
        x, y = math.cos(a) * spread * 0.4, math.sin(a) * spread * 0.4
        hh = h * rng.uniform(0.92, 1.08)
        ld = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), 0)).normalized()
        top = Vector((x, y, hh * 0.8)) + ld * hh * 0.08
        stalk(fol, (x, y, 0), top, 0.06, REED, (0.55, 0.62, 0.36), (0.86, 0.82, 0.56))
        # the plume: two crossed leaf shapes, nodding the way the stem leans
        tip = top + UP * hh * 0.24 + ld * hh * 0.12
        axis = (tip - top).normalized()
        flat = Vector((-ld.y, ld.x, 0))
        for k in range(2):
            s = (flat if k == 0 else axis.cross(flat).normalized()) * 0.15
            mid = top.lerp(tip, 0.4)
            pts = [top, mid + s, tip, mid - s]
            c0, c1 = (0.78, 0.66, 0.5), (0.98, 0.9, 0.74)
            fol.poly(pts, [(0, 0)] * 4, [(UP + ld * 0.3).normalized()] * 4, [c0, c1, c1, c1], REED)
    tmp = bmesh.new()
    clubs = []
    for i in range(S.get('heads', 0)):
        a = i / max(1, S['heads']) * TAU + rng.random()
        x, y = math.cos(a) * spread * 0.45, math.sin(a) * spread * 0.45
        hh = h * rng.uniform(0.85, 1.05)
        lean = Vector((rng.uniform(-0.1, 0.1), rng.uniform(-0.1, 0.1), 1)).normalized()
        p1 = Vector((x, y, 0)) + lean * (hh - 1.7)
        p2 = Vector((x, y, 0)) + lean * (hh - 0.5)
        stalk(fol, (x, y, 0), p1, 0.075, REED, (0.5, 0.6, 0.34), (0.72, 0.74, 0.44))
        tube(tmp, [p1 - lean * 0.05, p1 + lean * 0.16, p2 - lean * 0.14, p2], [0.1, 0.27, 0.27, 0.12], segs=6, mi=RUSH, cap_top=True)
        stalk(fol, p2, p2 + lean * 0.75, 0.04, REED, (0.72, 0.72, 0.46), (0.9, 0.86, 0.6))
        clubs.append((p1, lean))
    mats = [M['reed'], M['bulrush']]
    fob = fol.obj(name + '_blades', mats)
    T.apply_nrm(fob)
    if clubs:
        cob = new_obj(name + '_clubs', tmp, mats, recalc=True)
        U.smooth(cob)
        paint(cob, lambda co, n, mn, poly: (lambda l: (l, l * 0.96, l * 0.9))(0.72 + 0.26 * clamp(n.z * 0.5 + 0.6) + 0.06 * n3(co * 5, S['seed'])))
        fob = join([fob, cob], name)
    else:
        tmp.free()
    fob.name = name
    return P.fit_box(fob, S['box'])


def bog_cotton(M, name, S):
    """Cotton grass: thin stalks, each with a white tuft that hangs downwind, a few sedge blades at the foot."""
    rng = random.Random(S['seed'])
    fol = T.Foliage()
    tmp = bmesh.new()
    wind = Vector((0.8, 0.5, 0)).normalized()
    for i in range(S.get('count', 5)):
        a = rng.uniform(0, TAU)
        d = math.sqrt(rng.random()) * 0.8
        x, y = math.cos(a) * d, math.sin(a) * d
        h = rng.uniform(1.4, 2.4)
        top = Vector((x + rng.uniform(-0.25, 0.25), y + rng.uniform(-0.25, 0.25), h))
        stalk(fol, (x, y, 0), top, 0.04, 0, (0.5, 0.58, 0.3), (0.8, 0.8, 0.5))
        r = rng.uniform(0.3, 0.42)
        t2 = bmesh.new()
        lathe(t2, [(0.3, -0.5), (1.0, 0.1), (0.55, 0.82), (0.0, 1.0)], segs=5, mi=1)
        for v in t2.verts:
            k = 1 + 0.2 * n3(v.co * 2.0 + Vector((i * 3.3, 0, 0)), S['seed'])
            p = Vector((v.co.x * r * k, v.co.y * r * k, v.co.z * r * 0.95))
            p += wind * (0.35 * r * max(0.0, 0.4 - v.co.z))            # the hanging side streams out
            v.co = p + top
        U.merge(tmp, t2, 1)
    for i in range(5):
        a = rng.uniform(0, TAU)
        blade(fol, (math.cos(a) * 0.4, math.sin(a) * 0.4, 0), rng.uniform(0.7, 1.2), 0.16, (math.cos(a), math.sin(a)), 0.5, 0,
              reed_col(rng.uniform(0.85, 1.0), green=(0.72, 0.9, 0.56)), segs=1)
    mats = [M['sedge'], M['cotton']]
    fob = fol.obj(name + '_stalks', mats)
    T.apply_nrm(fob)
    cob = new_obj(name + '_tufts', tmp, mats, recalc=True)
    U.smooth(cob)
    paint(cob, lambda co, n, mn, poly: (lambda l: (l, l, l * 0.97))(0.72 + 0.28 * clamp(n.z * 0.6 + 0.5)))
    ob = join([fob, cob], name)
    return P.fit_box(ob, S['box'])


def sedge_tussock(M, name, S):
    """A grassy hummock: a low mound of dead thatch with long blades arching out of it all round."""
    rng = random.Random(S['seed'])
    r = S.get('r', 1.5)
    bm = bmesh.new()
    lathe(bm, [(1.0, -0.05), (0.86, 0.22), (0.55, 0.45), (0.0, 0.56)], segs=8, mi=0)
    for v in bm.verts:
        a = math.atan2(v.co.y, v.co.x)
        k = r * (1 + 0.18 * n3(Vector((math.cos(a) * 1.5, math.sin(a) * 1.5, 0.3)), S['seed']))
        v.co = Vector((v.co.x * k, v.co.y * k, v.co.z * r * (1 + 0.2 * n3(v.co * 1.3, S['seed'] + 2))))
    mob = new_obj(name + '_mound', bm, [M['sedge']], recalc=True)
    U.smooth(mob)
    paint(mob, lambda co, n, mn, poly: (lambda l: (l * 0.95, l * 0.86, l * 0.6))(0.45 + 0.35 * clamp(co.z / (r * 0.5)) + 0.1 * n3(co * 3, S['seed'])))
    fol = T.Foliage()
    n = S.get('blades', 16)
    for i in range(n):
        a = i / n * TAU + rng.uniform(-0.3, 0.3)
        d = rng.uniform(0.15, 0.75) * r
        blade(fol, (math.cos(a) * d, math.sin(a) * d, r * 0.3 * (1 - d / r) + 0.1), rng.uniform(1.6, 2.7), rng.uniform(0.2, 0.3), (math.cos(a), math.sin(a)),
              rng.uniform(0.5, 1.0), 0, reed_col(rng.uniform(0.84, 1.0), dry=0.5 if rng.random() < 0.3 else 0.1, green=(0.74, 0.92, 0.56)), segs=2)
    fob = fol.obj(name + '_blades', [M['sedge']])
    T.apply_nrm(fob)
    ob = join([fob, mob], name)
    return P.fit_box(ob, S['box'])


# ------------------------------------------------------------------------------------------------ on the water

def lily_pad(M, name, S):
    """A floating leaf: round, a notch to the middle, a wavy rim just lifted off the water, pale veins fanning out.
    With S['flower']: a water lily on it, two rings of pointed petals round a yellow heart."""
    rng = random.Random(S['seed'])
    r = S['r']
    fol = T.Foliage()
    segs = 14
    notch = rng.uniform(0, TAU)
    z0 = 0.075

    def col(rr, k):
        vein = 1.0 if k % 2 == 0 else 0.78
        l = (0.7 + 0.3 * rr) * vein * (0.94 + 0.1 * n3(Vector((rr * 3, k * 0.7, 0)), S['seed']))
        return (l * (1 + 0.1 * rr), l, l * (0.82 - 0.1 * rr))
    cen = Vector((0, 0, z0))
    ring1, ring2 = [], []
    for k in range(segs + 1):
        a = notch + 0.13 + (TAU - 0.26) * k / segs
        j = 0.97 + 0.035 * math.sin(k * 2.1 + S['seed']) + rng.uniform(-0.015, 0.015)
        ring1.append(Vector((math.cos(a) * r * 0.55, math.sin(a) * r * 0.55, z0 - 0.008)))
        ring2.append(Vector((math.cos(a) * r * j, math.sin(a) * r * j, z0 + 0.03 + 0.022 * math.sin(k * 1.7 + S['seed']))))

    def n_of(p):
        return (UP + Vector((p.x, p.y, 0)) * (-0.1 / r)).normalized()
    for k in range(segs):
        pts = [cen, ring1[k], ring1[k + 1]]
        fol.poly(pts, [(0, 0)] * 3, [UP, n_of(ring1[k]), n_of(ring1[k + 1])], [col(0.0, 0), col(0.55, k), col(0.55, k + 1)], 0, double=False)
        pts = [ring1[k], ring2[k], ring2[k + 1], ring1[k + 1]]
        fol.poly(pts, [(0, 0)] * 4, [n_of(p) for p in pts], [col(0.55, k), col(1.0, k), col(1.0, k + 1), col(0.55, k + 1)], 0, double=False)
    mats = [M['lily_pad']]
    if S.get('flower'):
        mats += [M['petal_lilac'], M['flower_center']]
        at = Vector((r * 0.15, r * 0.1, z0 + 0.05))
        for ring, (n, rp, cup, tone) in enumerate(((9, r * 0.46, 0.35, 0.9), (7, r * 0.34, 0.75, 1.0), (5, r * 0.2, 1.3, 1.0))):
            a0 = rng.uniform(0, TAU)
            for k in range(n):
                a = a0 + k / n * TAU
                d = Vector((math.cos(a), math.sin(a), 0))
                s = Vector((-d.y, d.x, 0))
                base = at + d * rp * 0.12 + UP * 0.04 * ring
                mid = at + d * rp * 0.6 + UP * (rp * cup * 0.45 + 0.04 * ring)
                tip = at + d * rp + UP * (rp * cup + 0.04 * ring)
                w = rp * 0.26
                pts = [base, mid - s * w, tip, mid + s * w]
                nn = (UP + d * 0.5).normalized()
                c0, c1 = (0.78 * tone, 0.72 * tone, 0.8 * tone), (tone, tone, tone)
                fol.poly(pts, [(0, 0)] * 4, [nn] * 4, [c0, c1, c1, c1], 1)
        heart = bmesh.new()
        ico(heart, 1, r * 0.1, at=at + UP * 0.12, scale=(1, 1, 0.7))
        fol.solid(heart, 2, lambda p: (UP + (p - at).normalized() * 0.6).normalized(), lambda p: (1.0, 0.96, 0.9))
    ob = fol.obj(name, mats)
    T.apply_nrm(ob)
    bx = S['box']
    return P.fit_about(ob, bx[0], bx[1], (bx[2][0], bx[2][1]) if S.get('flower') else None)


# ------------------------------------------------------------------------------------------------ the blast

def crater(M, name, S, R=CRATER_R):
    """What a steer's blast leaves: a ragged ring of thrown-up peat round a dark wet bowl, lobes of ejecta, clods
    lying outside. Round (the rules' circle), radius R at the outer foot of the rim; nothing goes below z = 0."""
    seed = S['seed']
    rng = random.Random(seed)
    bm = bmesh.new()
    segs = 18
    RIM, BOWL = 0, 1
    prof = [(1.0, 0.03), (0.93, 0.3), (0.85, 0.64), (0.76, 0.44), (0.6, 0.17), (0.38, 0.08)]      # (radius, height), outside in
    jit = [0.86 + rng.random() * 0.28 for _ in range(segs)]
    hgt = [0.7 + rng.random() * 0.6 for _ in range(segs)]
    rings = []
    for pi, (pr, pz) in enumerate(prof):
        ring = []
        for k in range(segs):
            a = k / segs * TAU
            j = jit[k] if pi == 0 else lerp(1.0, jit[k], 0.55 if pi < 3 else 0.25)
            z = pz * (hgt[k] if 0 < pi < 4 else 1.0)
            wob = 1 + 0.05 * n3(Vector((math.cos(a) * 2, math.sin(a) * 2, pi * 0.9)), seed)
            ring.append(bm.verts.new((math.cos(a) * R * pr * j * wob, math.sin(a) * R * pr * j * wob, max(0.03, z))))
        rings.append(ring)
    c = bm.verts.new((0, 0, 0.06))
    for pi in range(len(prof) - 1):
        for k in range(segs):
            k2 = (k + 1) % segs
            f = bm.faces.new([rings[pi][k], rings[pi][k2], rings[pi + 1][k2], rings[pi + 1][k]])
            f.material_index = RIM if pi < 3 else BOWL
            f.smooth = True
    for k in range(segs):
        f = bm.faces.new([rings[-1][k], rings[-1][(k + 1) % segs], c])
        f.material_index = BOWL
        f.smooth = True
    for i in range(7):
        a = rng.uniform(0, TAU)
        d = R * rng.uniform(1.04, 1.26)
        r = rng.uniform(0.3, 0.6)
        ico(bm, 1 if i < 2 else 0, r, at=(math.cos(a) * d, math.sin(a) * d, r * 0.42), scale=(1.2, 0.9, 0.7), mi=RIM,
            rot=Matrix.Rotation(rng.uniform(0, TAU), 3, 'Z'))
    for v in bm.verts:
        v.co.z = max(0.03, v.co.z)
    ob = new_obj(name, bm, [M['mud_rim'], M['mud']], recalc=True)
    U.sharp(ob, 50)

    def fn(co, n, mn, poly):
        rr = math.hypot(co.x, co.y) / R
        if mn == 'mud':
            l = 0.62 + 0.36 * clamp(rr / 0.75) + 0.1 * n3(co * 0.9, seed)
            return (l, l, l)
        l = 0.62 + 0.34 * clamp(co.z / 0.6) + 0.14 * fbm(co * 0.7, 2, seed)
        return (l * 1.03, l, l * 0.94)
    paint(ob, fn)
    ao([ob], strength=0.4, dist=1.6, samples=12)
    return P.fit_box(ob, S['box'])


def crater_pool(M, name, S, R=CRATER_R * 0.7):
    """The water that seeps into a crater: a flat dark disc, paler streaks in its colour (the engine's surface makes
    it wet). Full size = 70% of the crater's radius."""
    fol = T.Foliage()
    segs = 16
    z = 0.2

    def col(p):
        g = 0.62 + 0.38 * clamp(fbm(Vector((p.x * 0.5, p.y * 1.4, 0)), 2, 3.0) * 2.2 - 0.1)
        edge = 1 - 0.2 * smoothstep(0.7, 1.0, math.hypot(p.x, p.y) / R)
        return (g * edge, g * edge, g * edge)
    cen = Vector((0, 0, z))
    mid = [Vector((math.cos(k / segs * TAU) * R * 0.55, math.sin(k / segs * TAU) * R * 0.55, z)) for k in range(segs)]
    rim = [Vector((math.cos(k / segs * TAU), math.sin(k / segs * TAU), 0)) * R * (0.93 + 0.07 * math.sin(k * 2.3)) + UP * z for k in range(segs)]
    for k in range(segs):
        k2 = (k + 1) % segs
        fol.poly([cen, mid[k], mid[k2]], [(0, 0)] * 3, [UP] * 3, [col(cen), col(mid[k]), col(mid[k2])], 0, double=False)
        pts = [mid[k], rim[k], rim[k2], mid[k2]]
        fol.poly(pts, [(0, 0)] * 4, [UP] * 4, [col(p) for p in pts], 0, double=False)
    ob = fol.obj(name, [M['water_dark']])
    T.apply_nrm(ob)
    bx = S['box']
    return P.fit_about(ob, bx[0], bx[1], None)


# ------------------------------------------------------------------------------------------------ build

WET = ('bark_wet', 'wood_rot', 'moss_wet')
SPECS = [
    ('lily_pad_1', lily_pad, dict(seed=601, r=1.6, box=B(-1.57, 1.55, -1.65, 1.59, 0.07, 0.13))),
    ('lily_pad_2', lily_pad, dict(seed=602, r=2.3, box=B(-2.23, 2.25, -2.31, 2.24, 0.07, 0.13))),
    ('lily_pad_flower', lily_pad, dict(seed=603, r=2.1, flower=True, box=B(-2.08, 2.06, -1.93, 2.04, 0.07, 0.86))),
    ('reed_1', reeds, dict(seed=611, count=8, h=6.0, spread=0.9, plumes=2, box=B(-1.64, 2.04, -1.47, 1.92, 0.0, 5.67))),
    ('reed_2', reeds, dict(seed=612, count=7, h=4.5, spread=0.7, plumes=0, box=B(-1.66, 1.17, -1.26, 1.33, 0.0, 3.87))),
    ('reed_3', reeds, dict(seed=613, count=11, h=7.5, spread=1.2, plumes=3, box=B(-2.80, 2.98, -1.61, 3.62, 0.0, 6.55))),
    ('bulrush_1', reeds, dict(seed=621, count=5, h=5.5, spread=0.8, heads=2, box=B(-1.20, 1.68, -1.62, 1.42, -0.01, 6.42))),
    ('bulrush_2', reeds, dict(seed=622, count=5, h=7.0, spread=0.7, heads=3, segs=3, box=B(-0.76, 1.88, -1.69, 2.01, -0.01, 8.00))),
    ('bog_cotton', bog_cotton, dict(seed=631, box=B(-0.98, 1.16, -1.11, 0.44, 0.0, 2.66))),
    ('sedge_tussock', sedge_tussock, dict(seed=641, box=B(-2.33, 3.11, -1.84, 1.99, 0.0, 2.55))),
    ('fen_stump', lambda M, n, S: P.stump_mossy(M, n, S, mats=WET), dict(seed=522, r=1.5, h=2.4, cushions=5, box=B(-2.30, 2.74, -2.65, 2.48, -0.28, 2.50))),
    ('fen_log', lambda M, n, S: P.log_mossy(M, n, S, mats=WET), dict(seed=523, L=10.0, r=1.2, sunk=0.55, cushions=6, box=B(-5.02, 5.10, -1.27, 2.56, -0.85, 1.97))),
    ('crater_1', crater, dict(seed=651, box=B(-8.13, 9.47, -8.01, 8.62, 0.03, 0.76))),
    ('crater_2', crater, dict(seed=652, box=B(-7.99, 9.22, -10.55, 10.93, 0.03, 0.77))),
    ('crater_pool', crater_pool, dict(box=B(-5.58, 5.21, -5.58, 5.43, 0.2, 0.2))),
]
ORDER = [s[0] for s in SPECS]


def build(only=None):
    M = materials()
    objs = []
    for name, fn, S in SPECS:
        if only and name not in only:
            continue
        ob = fn(M, name, S)
        ob.name = name
        ob.data.name = name
        U.clamp_colors(ob, lo=0.3)
        objs.append(ob)
    return objs


def bank(objs, out):
    """A piece of the marsh: a dark pool, pads on it, reeds along its bank, a crater."""
    rng = random.Random(8)
    by = {o.name: o for o in objs}
    made = []

    def put(name, x, y, rot=0.0, s=1.0, z=0.0):
        src = by.get(name)
        if not src:
            return
        o = bpy.data.objects.new(name + '_i', src.data)
        o.location = (x, y, z)
        o.rotation_euler = (0, 0, rot)
        o.scale = (s, s, s)
        bpy.context.scene.collection.objects.link(o)
        made.append(o)
    for o in objs:
        o.location = (0, 900, 0)
    for i in range(46):
        x, y = rng.uniform(-40, 40), rng.uniform(-4, 22)
        put(rng.choice(['reed_1', 'reed_2', 'reed_3', 'reed_1', 'bulrush_1', 'bulrush_2', 'bog_cotton', 'sedge_tussock']), x, y, rng.uniform(0, 6.28), rng.uniform(0.85, 1.25))
    for i in range(16):
        put(rng.choice(['lily_pad_1', 'lily_pad_2', 'lily_pad_2', 'lily_pad_flower']), rng.uniform(-36, 36), rng.uniform(-26, -8), rng.uniform(0, 6.28), rng.uniform(0.9, 1.2), 0.3)
    put('fen_stump', -22, 6, 0.4)
    put('fen_log', 18, -4, 0.3)
    put('crater_1', 2, 8, 0.2)
    put('crater_pool', 2, 8, 0.2, 0.8)
    put('crater_2', -30, 16, 1.2, 0.9)
    for o in objs:
        o.hide_render = True
    CR.shoot(os.path.join(out, 'bank_game.png'), target=(0, 0, 1), dist=95, yaw=-90, pitch=52, lens=50, size=(1600, 900))
    CR.shoot(os.path.join(out, 'bank_low.png'), target=(0, 4, 2.5), dist=60, yaw=-90, pitch=12, lens=40, size=(1600, 900))
    for o in made:
        bpy.data.objects.remove(o)


def main():
    import env_forest as F
    a = U.args()
    only = a[a.index('only') + 1].split(',') if 'only' in a else None
    out_glb = a[a.index('out') + 1] if 'out' in a else OUT
    U.reset_scene()
    U._card_mats.clear()
    objs = build(only)
    rows = U.report(objs)
    print('TOTAL tris', sum(r[1] for r in rows))
    if not only:
        CR.export_glb(out_glb, objs, uvs=False, images=False)
        U.patch_glb(out_glb)
        print('WROTE', out_glb, os.path.getsize(out_glb), 'bytes')
    if 'preview' in a:
        out = a[a.index('preview') + 1]

        def rows_(row):
            row('pads', ['lily_pad_1', 'lily_pad_2', 'lily_pad_flower'], 0.6)
            row('reeds', ['reed_1', 'reed_2', 'reed_3', 'bulrush_1', 'bulrush_2', 'bog_cotton', 'sedge_tussock'], 0.8)
            row('wood', ['fen_stump', 'fen_log'], 1.0)
            row('craters', ['crater_1', 'crater_2', 'crater_pool'], 1.5)
        F.preview(objs, out, [], row_fn=rows_)
        bank(objs, out)
    return rows


if __name__ == '__main__':
    main()
