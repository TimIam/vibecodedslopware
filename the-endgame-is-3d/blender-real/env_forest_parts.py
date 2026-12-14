# The Endgame is 3D, real look: the builders of Level 2's scenery (env_forest.py) that Level 1 did not have:
# lighter border trees, the knocked-down and burnt-out states of pine, oak and bush, and the forest floor (ferns,
# mushrooms, fallen leaves, an old log, a stump, roots). env_fen.py borrows the wood from here.
#
# Same rules as env_trees.py: wood is geometry, foliage is leaf cards with BOTH faces and one bent normal for the
# two, vertex colours carry the depth. Standing trees are env_trees' own builders with new numbers (env_forest.py).

import bmesh
import math
import random
import numpy as np
from mathutils import Vector, Matrix

import bpy
import common_real as CR
import env_util as U
from env_util import (TAU, UP, lerp, clamp, smoothstep, fbm, n3, ridge, new_obj, join, tube, bez, ico, merge, paint, ao, lathe,
                      bounds, tri_count)
import env_tex
import env_trees as T
import env_rocks as R
import env_forest_tex as FT


# ------------------------------------------------------------------------------------------------ helpers

def card_mat(name, image, color='#ffffff', cutoff=0.4):
    """env_util.card_mat for another image (the forest floor's atlas). Registered with env_util, so patch_glb and
    preview_cards treat it as a card."""
    m = CR.mat(name, color)
    if m.get('card'):
        return m
    U._card_mats[name] = cutoff
    nt = m.node_tree
    bsdf = nt.nodes['Principled BSDF']
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = image
    tex.interpolation = 'Linear'
    mix = nt.nodes.new('ShaderNodeMix')
    mix.data_type = 'RGBA'
    mix.blend_type = 'MULTIPLY'
    mix.inputs[0].default_value = 1.0
    nt.links.new(tex.outputs['Color'], mix.inputs[6])
    mix.inputs[7].default_value = bsdf.inputs['Base Color'].default_value
    nt.links.new(mix.outputs[2], bsdf.inputs['Base Color'])
    gt = nt.nodes.new('ShaderNodeMath')
    gt.operation = 'GREATER_THAN'
    gt.inputs[1].default_value = cutoff
    nt.links.new(tex.outputs['Alpha'], gt.inputs[0])
    nt.links.new(gt.outputs[0], bsdf.inputs['Alpha'])
    try:
        m.surface_render_method = 'DITHERED'
        m.use_transparent_shadow = True
    except Exception:
        pass
    try:
        m.blend_method = 'CLIP'
        m.alpha_threshold = cutoff
    except Exception:
        pass
    m['card'] = 1
    return m


def fit_about(ob, x=None, y=None, z=None):
    """Puts the mesh in the toon twin's box without moving its origin: each axis is scaled about 0, the negative
    side to the box's low end and the positive side to its high end. x, y, z: (lo, hi) or None."""
    lo, hi = bounds(ob)
    for ax, tgt in ((0, x), (1, y), (2, z)):
        if tgt is None:
            continue
        kp = tgt[1] / hi[ax] if hi[ax] > 1e-6 and tgt[1] > 0 else 1.0
        kn = tgt[0] / lo[ax] if lo[ax] < -1e-6 and tgt[0] < 0 else 1.0
        for v in ob.data.vertices:
            c = v.co[ax]
            v.co[ax] = c * (kp if c >= 0 else kn)
    return ob


def fit_box(ob, box):
    """box: ((x0, x1), (y0, y1), (z0, z1)), the toon twin's extents."""
    return fit_about(ob, box[0], box[1], box[2])


_opaque = {}


def opaque_uv(tile='OAK_B'):
    """A UV in the middle of solid leaf on a tile of the main atlas: closed leaf-coloured geometry (a crown's dark
    heart) mapped to this one point can share the card material, so a tree is one mesh less. (All of a triangle's
    corners on one UV: the sampler stays on mip 0, where the texel is opaque.)"""
    if tile in _opaque:
        return _opaque[tile]
    img = env_tex.atlas()
    n = env_tex.SIZE
    px = np.array(img.pixels[:], np.float32).reshape(n, n, 4)
    i, j = env_tex.TILES[tile]
    t = env_tex.T
    a = px[j * t:(j + 1) * t, i * t:(i + 1) * t, 3]
    best, bd = None, 1e9
    for y in range(8, t - 8, 2):
        for x in range(8, t - 8, 2):
            if a[y - 3:y + 4, x - 3:x + 4].min() > 0.995:
                d = (x - t / 2) ** 2 + (y - t / 2) ** 2
                if d < bd:
                    best, bd = (x, y), d
    if best is None:
        yy, xx = np.unravel_index(np.argmax(a), a.shape)
        best = (int(xx), int(yy))
    _opaque[tile] = ((i * t + best[0] + 0.5) / n, (j * t + best[1] + 0.5) / n)
    return _opaque[tile]


def spike(bm, base, tip, r, mi):
    """A splinter: a three-sided spike."""
    base, tip = Vector(base), Vector(tip)
    d = (tip - base).normalized()
    u = d.orthogonal().normalized()
    w = d.cross(u)
    vs = [bm.verts.new(base + (u * math.cos(a) + w * math.sin(a)) * r) for a in (0, TAU / 3, TAU * 2 / 3)]
    t = bm.verts.new(tip)
    for k in range(3):
        f = bm.faces.new([vs[k], vs[(k + 1) % 3], t])
        f.material_index = mi
        f.smooth = False
    f = bm.faces.new(list(reversed(vs)))
    f.material_index = mi


def torn_end(bm, ring, axis, depth, rng, mi, fibres=3, hollow=0.0):
    """Closes an open ring of a tube with torn wood: the rim is jagged along axis, an inner ring stands further out
    (or, with hollow > 0, is sunk in: a rotten heart), thin fibres stand up from it."""
    axis = Vector(axis).normalized()
    n = len(ring)
    c = sum((v.co for v in ring), Vector()) / n
    r = sum((v.co - c).length for v in ring) / n
    for v in ring:
        v.co += axis * rng.uniform(-0.12, 0.3) * depth
    inner = [bm.verts.new(c + (v.co - c) * 0.52 + axis * ((rng.uniform(0.2, 0.75) * depth) if not hollow else -hollow * rng.uniform(0.7, 1.0)))
             for v in ring]
    cen = bm.verts.new(c + axis * (depth * 0.35 if not hollow else -hollow * 1.2))
    for k in range(n):
        k2 = (k + 1) % n
        f = bm.faces.new([ring[k], ring[k2], inner[k2], inner[k]])
        f.material_index = mi
        f.smooth = False
        f = bm.faces.new([inner[k], inner[k2], cen])
        f.material_index = mi
        f.smooth = False
    for i in range(fibres):
        k = rng.randrange(n)
        b = c + (ring[k].co - c) * rng.uniform(0.45, 0.8)
        b -= axis * (b - c).dot(axis)
        b += axis * depth * 0.1
        out = (ring[k].co - c)
        out -= axis * out.dot(axis)
        tip = b + axis * depth * rng.uniform(1.3, 2.6) + out.normalized() * r * rng.uniform(0.0, 0.3)
        spike(bm, b, tip, r * rng.uniform(0.13, 0.2), mi)
    return inner


def ring_cap(bm, ring, axis, mi, dome=0.05, hollow=0.0):
    """Closes a ring with sawn or weathered end grain: two rings of faces, so the growth rings can be painted."""
    axis = Vector(axis).normalized()
    n = len(ring)
    c = sum((v.co for v in ring), Vector()) / n
    inner = [bm.verts.new(c + (v.co - c) * 0.5 + axis * (dome - hollow)) for v in ring]
    cen = bm.verts.new(c + axis * (dome - hollow * 1.3))
    for k in range(n):
        k2 = (k + 1) % n
        f = bm.faces.new([ring[k], ring[k2], inner[k2], inner[k]])
        f.material_index = mi
        f.smooth = False
        f = bm.faces.new([inner[k], inner[k2], cen])
        f.material_index = mi
        f.smooth = False


def wood_paint(seed, bark=None, axis=None, at=(0, 0, 0)):
    """Vertex colours for a wooden thing by material name: bark (streaked, damp at the foot: env_trees.bark_paint),
    wood_pale (fresh torn fibres), wood_old / wood_rot (grey end grain with growth rings round `axis` through `at`),
    char and ash (cracked charcoal, pale ash), moss."""
    bark = bark or T.bark_paint(seed, tint=(0.97, 0.95, 0.92), moss=0.6)
    at = Vector(at)
    ax = Vector(axis).normalized() if axis is not None else UP

    def fn(co, n, mn, poly):
        if mn.startswith('wood_pale'):
            l = 0.86 + 0.14 * n3(Vector((co.x * 5, co.y * 5, co.z * 0.8)), seed) + 0.06 * n3(co * 9, seed + 2)
            return (l, l * 0.985, l * 0.95)
        if mn.startswith('wood_old') or mn.startswith('wood_rot'):
            d = co - at
            rr = (d - ax * d.dot(ax)).length
            ring_ = 0.5 + 0.5 * math.cos(rr * 9.0 + 2.0 * n3(co * 1.5, seed))
            l = 0.74 + 0.2 * ring_ + 0.1 * n3(co * 3, seed + 1)
            l *= lerp(0.62, 1.0, smoothstep(0.0, 0.9, rr))            # a dark, soft heart
            return (l, l * 0.98, l * 0.94)
        if mn.startswith('char'):
            cr = ridge(co * 1.6, seed)
            l = 0.78 + 0.22 * n3(co * 1.3, seed) - 0.3 * smoothstep(0.5, 1.0, cr) + 0.12 * clamp(n.z)
            g = smoothstep(0.2, 0.7, n3(co * 0.9, seed + 4))           # silvered patches where it burnt clean
            return (l * (1 + 0.12 * g), l * (1 + 0.12 * g), l * (1 + 0.16 * g))
        if mn.startswith('ash'):
            l = 0.82 + 0.16 * fbm(co * 0.9, 2, seed) + 0.08 * clamp(n.z)
            k = smoothstep(0.1, 0.6, fbm(co * 0.5, 2, seed + 3))       # darker cinders in it
            return (l * (1 - 0.3 * k), l * (1 - 0.3 * k), l * (1 - 0.28 * k))
        if mn.startswith('moss'):
            l = 0.8 + 0.2 * clamp(n.z) + 0.12 * fbm(co * 0.8, 2, seed)
            return (l * 1.03, l, l * 0.85)
        return bark(co, n, mn, poly)
    return fn


def stump(bm, r, h, seed, rng, segs=9, roots=5, flare=(0.75, 0.42, 0.12), top='torn', mi_top=1, toward=0.0, fibres=4):
    """A stump at the origin (material 0 = bark): root buttresses, then a torn top (fresh splinters, leaning the way
    the tree fell) or an old weathered one ('old': end grain with a rotten heart)."""
    zs = [-0.3, 0.25, h * 0.55, h * 0.85, h]
    rad = [r * 1.5, r * 1.2, r * 1.03, r, r * 0.97]
    rings = T.trunk(bm, [Vector((0, 0, z)) for z in zs], rad, segs, seed, roots=roots, flare=flare, cap_top=False)
    topr = rings[-1]
    if top == 'torn':
        # higher on the side the hinge held (away from the fall), torn low where it gave
        for v in topr:
            a = math.atan2(v.co.y, v.co.x)
            v.co.z += h * 0.2 * (-math.cos(a - toward)) + rng.uniform(-0.06, 0.12) * h
        torn_end(bm, topr, UP, h * 0.3, rng, mi_top, fibres=0)
        for i in range(fibres):
            a = toward + math.pi + rng.uniform(-1.0, 1.0)
            b = Vector((math.cos(a) * r * 0.62, math.sin(a) * r * 0.62, h * 0.85))
            lean = Vector((math.cos(toward), math.sin(toward), 0)) * r * rng.uniform(0.1, 0.5)
            spike(bm, b, b + lean + UP * h * rng.uniform(0.5, 1.05), r * rng.uniform(0.14, 0.24), mi_top)
    else:
        for v in topr:
            v.co.z += rng.uniform(-0.22, 0.14)
        ring_cap(bm, topr, UP, mi_top, dome=0.04, hollow=0.3)
    return rings


def lying_log(bm, pts, radii, segs, seed, mi=0):
    """A trunk on the ground along pts: knotty, a little oval (it has settled)."""
    def shape(i, a):
        return 1.0 + 0.1 * n3(Vector((math.cos(a) * 1.3, math.sin(a) * 1.3, i * 0.8)), seed) + 0.035 * math.sin(a * 7 + i * 1.3 + seed)
    return tube(bm, pts, radii, segs=segs, mi=mi, cap_top=False, shape=shape, twist0=UP)


# ------------------------------------------------------------------------------------------------ boughs

def bough(fol, P0, d, L, rng, width=0.8, droop=0.3, tone=1.0, segs=2, floor=None, href=20.0, s_base=0.0, hang=False):
    """A conifer bough as env_trees.pine builds them, along any direction d: the PINE tile folded along its stem
    into a shallow roof (two fins), sagging by droop. floor: nothing goes under that height (a bough lying on the
    ground). hang: a third fin under it."""
    P0, d = Vector(P0), Vector(d).normalized()
    o = Vector((d.x, d.y, 0))
    o = o.normalized() if o.length > 1e-3 else Vector((1, 0, 0))
    sds = [0.0, 0.3, 0.62, 1.0] if segs == 3 else [0.0, 0.5, 1.0] if segs == 2 else [0.0, 1.0]

    def keep(p):
        if floor is not None and p.z < floor:
            p.z = floor + 0.03 * (math.sin(p.x * 3.1 + p.y * 2.3) * 0.5 + 0.5)
        return p

    def pos(s):
        return P0 + d * (L * s) - UP * (droop * L * s * s)
    flip = rng.random() < 0.5
    roll = rng.uniform(0.42, 0.7)
    bank = rng.uniform(-0.22, 0.22)
    secs = []
    for s in sds:
        t = (pos(min(1.0, s + 0.02)) - pos(max(0.0, s - 0.02))).normalized()
        sd = t.cross(UP)
        sd = sd.normalized() if sd.length > 1e-3 else Vector((0, 1, 0))
        upv = sd.cross(t).normalized()
        sd, upv = sd * math.cos(bank) + upv * math.sin(bank), upv * math.cos(bank) - sd * math.sin(bank)
        secs.append((keep(pos(s)), sd, upv, s))
    w = L * width * 0.5

    def nrm_for(sgn):
        def nrm(p):
            return (UP * 0.8 + o * 0.42 + secs[0][1] * sgn * 0.22).normalized()
        return nrm

    def col_for(dark):
        def col(p):
            s = s_base + (1 - s_base) * clamp((p - P0).dot(d) / L)
            l = lerp(0.54, 1.0, s ** 0.75) * tone * dark
            l *= 0.8 + 0.2 * clamp(p.z / href)
            tip = smoothstep(0.55, 1.0, s)
            return (l * (1 + 0.06 * tip), l * (1 + 0.03 * tip), l * (1 - 0.1 * tip))
        return col
    for (c0, sd0, up0, s0), (c1, sd1, up1, s1) in zip(secs, secs[1:]):
        for sgn in (1, -1):
            e0 = keep(c0 + (sd0 * sgn * math.cos(roll) - up0 * math.sin(roll)) * w)
            e1 = keep(c1 + (sd1 * sgn * math.cos(roll) - up1 * math.sin(roll)) * w)
            u_edge = 1.0 if sgn > 0 else 0.0
            pts = [c0, e0, e1, c1]
            uvs = [env_tex.tile_uv('PINE', 0.5, s0, flip), env_tex.tile_uv('PINE', u_edge, s0, flip),
                   env_tex.tile_uv('PINE', u_edge, s1, flip), env_tex.tile_uv('PINE', 0.5, s1, flip)]
            n_, c_ = nrm_for(sgn), col_for(1.0)
            fol.poly(pts, uvs, [n_(p) for p in pts], [c_(p) for p in pts], 0)
        if hang:
            h = w * 0.9
            e0, e1 = keep(c0 - up0 * h - o * h * 0.2), keep(c1 - up1 * h - o * h * 0.2)
            pts = [c0, e0, e1, c1]
            uvs = [env_tex.tile_uv('PINE', 0.5, s0, flip), env_tex.tile_uv('PINE', 0.97, s0, flip),
                   env_tex.tile_uv('PINE', 0.97, s1, flip), env_tex.tile_uv('PINE', 0.5, s1, flip)]
            n_, c_ = nrm_for(0), col_for(0.72)
            fol.poly(pts, uvs, [n_(p) for p in pts], [c_(p) for p in pts], 0)
    fol.cards += 1


# ------------------------------------------------------------------------------------------------ border trees

def pine_lite(M, name, S):
    """A spruce for the border rows (hundreds stand there): env_trees.pine's shape with a six-sided trunk, fewer and
    broader boughs of two fins and no sprays. S: H, R, rb, first, gap, per, droop, lean, seed, box."""
    rng = random.Random(S['seed'])
    H, R, rb = S['H'], S['R'], S['rb']
    z1 = H * S['first']
    lean = S.get('lean', (0, 0))

    def axis(z):
        t = clamp(z / H)
        return Vector((lean[0] * t, lean[1] * t, z))

    def rad(z):
        return lerp(rb, 0.07, clamp(z / H) ** 0.85)
    wood = bmesh.new()
    zs = [-0.45, 0.5, 1.8, H * 0.3, H * 0.62, H * 0.96]
    T.trunk(wood, [axis(z) for z in zs], [rb * 1.5, rb * 1.2, rb * 1.02] + [rad(z) for z in zs[3:]], S.get('tsegs', 6), S['seed'],
            roots=4, flare=(0.6, 0.3, 0.08), cap_top=True)
    wob = new_obj(name + '_wood', wood, [M['bark']], recalc=True)
    paint(wob, T.bark_paint(S['seed'], z1 - 1.0, z1 + 4.0, tint=(1.0, 0.9, 0.8), moss=0.35))
    fol = T.Foliage()
    z = z1
    while z < H * 0.95:
        t = (z - z1) / (H - z1)
        prof = (1 - t) ** S.get('taper', 0.8) * (0.55 + 0.45 * min(1.0, t * 6.0 + 0.35))
        Lw = max(0.9, R * prof)
        nb = max(3, round(lerp(S.get('per', 5), 3.6, t) + rng.uniform(-0.5, 0.5)))
        a0 = rng.uniform(0, TAU)
        for k in range(nb):
            az = a0 + (k + rng.uniform(-0.25, 0.25)) / nb * TAU
            L = Lw * rng.uniform(0.78, 1.12)
            elev = lerp(math.radians(6), math.radians(58), t ** 1.6) + rng.uniform(-0.14, 0.14)
            zz = z + rng.uniform(-0.5, 0.5)
            o = Vector((math.cos(az), math.sin(az), 0))
            d = o * math.cos(elev) + UP * math.sin(elev)
            bough(fol, axis(zz) + o * rad(zz) * 0.4, d, L, rng, width=S.get('wide', 1.0), droop=lerp(S['droop'], 0.05, t) * rng.uniform(0.75, 1.2),
                  tone=rng.uniform(0.78, 1.04), href=H, hang=L > S.get('hang', 99), segs=2 if L > S.get('long', 3.6) else 1)
        z += lerp(S['gap'], S['gap'] * 0.5, t) * rng.uniform(0.9, 1.1)
    tipz = H * 0.87
    for k in range(2):
        a = k / 2 * math.pi + 0.3
        o = Vector((math.cos(a), math.sin(a), 0))
        base, top = axis(tipz), axis(H) + UP * 0.2
        w = (H - tipz) * 0.22
        pts = [base - o * w, base + o * w, top + o * w, top - o * w]
        uvs = [env_tex.tile_uv('PINE', 0.0, 0.0), env_tex.tile_uv('PINE', 1.0, 0.0), env_tex.tile_uv('PINE', 1.0, 1.0),
               env_tex.tile_uv('PINE', 0.0, 1.0)]
        ax_ = axis(H * 0.93)
        fol.poly(pts, uvs, [(UP * 0.8 + (p - ax_).normalized() * 0.5).normalized() for p in pts], [(0.95, 0.97, 0.86)] * 4, 0)
    fob = fol.obj(name + '_needles', [M['leaf_card_pine']])
    ob = join([wob, fob], name)
    T.apply_nrm(ob)
    return fit_box(ob, S['box'])


def _heart(fol, at, r, scale, nrm, col, uv, sub=1, mi=0):
    """A crown's dark heart in the CARD material: every corner on one opaque texel of the atlas."""
    tmp = bmesh.new()
    ico(tmp, sub, r, at=at, scale=scale)
    vmap = {}
    for v in tmp.verts:
        nv = fol.bm.verts.new(v.co)
        nv[fol.nl] = nrm(v.co)
        vmap[v] = nv
    for f in tmp.faces:
        nf = fol.bm.faces.new([vmap[v] for v in f.verts])
        nf.material_index = mi
        nf.smooth = True
        for loop in nf.loops:
            c = col(loop.vert.co)
            loop[fol.col] = (c[0], c[1], c[2], 1.0)
            loop[fol.uv].uv = uv
    tmp.free()


def oak_lite(M, name, S):
    """An oak for the border rows: an eight-sided trunk that forks into three or four limbs, a dozen leaf masses of
    a few big cards each, one dark heart for the whole crown (in the card material: see opaque_uv), so the tree is two
    meshes. S: H, R (x, y), fork, cz, rz, rb, limbs, puffs, cards, lean, seed, box."""
    rng = random.Random(S['seed'])
    H, (Rx, Ry) = S['H'], S['R']
    rb = S['rb']
    lean = Vector((S['lean'][0], S['lean'][1], 0))
    F = Vector((lean.x, lean.y, H * S['fork']))
    C = Vector((lean.x * 1.6, lean.y * 1.6, H * S['cz']))
    Rz = S['rz']
    rp0 = 0.4 * (Rx + Ry) / 2

    def gen():
        a = rng.uniform(0, TAU)
        z = rng.uniform(-0.45, 0.9)
        h = math.sqrt(max(0.0, 1 - z * z))
        rho = rng.uniform(0.62, 0.86) * (1 + 0.14 * math.sin(3 * a + S['seed']))
        p = C + Vector((math.cos(a) * h * Rx * rho, math.sin(a) * h * Ry * rho, z * Rz * rho * (1.0 if z > 0 else 0.6)))
        return (p, rp0 * rng.uniform(0.8, 1.15) * (1.0 - 0.2 * max(0.0, z)))
    puffs = T._spread(rng, S['puffs'], gen, lambda c: c[1])
    for k in range(S.get('tops', 2)):
        a = rng.uniform(0, TAU)
        d = math.sqrt(rng.random()) * 0.4
        puffs.append((C + Vector((math.cos(a) * d * Rx, math.sin(a) * d * Ry, Rz * rng.uniform(0.5, 0.75))), rp0 * rng.uniform(0.8, 1.0)))

    wood = bmesh.new()
    Tp = C + Vector((0, 0, Rz * 0.2))
    zs = [-0.45, 0.4, 1.6, F.z * 0.6, F.z]
    spine = [Vector((lean.x * smoothstep(0, F.z, z), lean.y * smoothstep(0, F.z, z), z)) for z in zs]
    spine[-1] = F.copy()
    rf = rb * 0.84
    T.trunk(wood, spine + [F + (Tp - F) * 0.5, Tp], [rb * 1.5, rb * 1.2, rb * 1.03, rb * 0.92, rf, rf * 0.62, rf * 0.25], 8, S['seed'],
            roots=5, flare=(0.8, 0.45, 0.15), cap_top=True)
    ng = S['limbs']
    ph = rng.uniform(0, TAU)
    for k in range(ng):
        a = ph + k / ng * TAU + rng.uniform(-0.3, 0.3)
        E = C + Vector((math.cos(a) * Rx * 0.55, math.sin(a) * Ry * 0.55, -Rz * rng.uniform(0.05, 0.3)))
        b0 = F - UP * rf * rng.uniform(0.6, 1.8)
        mid = b0 + (E - b0) * 0.5 + UP * (E - b0).length * 0.12
        tube(wood, bez(b0, mid, E, 3), [rf * 0.66, rf * 0.52, rf * 0.38, rf * 0.2], segs=5, mi=0, cap_top=True)
    wob = new_obj(name + '_wood', wood, [M['bark']], recalc=True)
    crown_lo = min(p[0].z - p[1] for p in puffs)
    paint(wob, T.bark_paint(S['seed'], crown_lo - 1.5, crown_lo + 3.5, tint=(0.97, 0.96, 0.93)))

    fol = T.Foliage()
    uv0 = opaque_uv('OAK_B')
    for c, r in puffs:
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

        def col(p, tint=tint):
            v = T.sky_vis(p, puffs)
            hgt = clamp((p.z - (C.z - Rz * 0.6)) / (Rz * 1.6))
            l = lerp(0.5, 1.0, v ** 0.85) * (0.86 + 0.14 * hgt)
            sun = smoothstep(0.55, 1.0, v) * 0.06
            return (l * tint[0] * (1 + sun), l * tint[1], l * tint[2] * (1 - sun))
        made = tries = 0
        while made < S['cards'] and tries < S['cards'] * 8:
            tries += 1
            d = Vector((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0, 1))).normalized()
            if d.dot(outw) < 0.0:
                continue
            p = c + d * r * rng.uniform(0.55, 0.95)
            n = (d + Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-0.6, 1))) * 0.4 + UP * 0.25).normalized()
            fol.card(p, n, rng.uniform(0, TAU), r * rng.uniform(1.5, 1.9), 'OAK_A' if rng.random() < 0.45 else 'OAK_B', nrm, col,
                     mi=0, flip=rng.random() < 0.5)
            made += 1

    def nrm_h(p):
        a = (p - C)
        a.z *= 1.15
        return (a.normalized() * 0.8 + UP * 0.3).normalized()

    def col_h(p):
        k = 0.36 + 0.14 * clamp((p.z - C.z) / Rz + 0.3)
        return (k, k * 1.04, k * 0.9)
    _heart(fol, C + UP * Rz * 0.05, 1.0, (Rx * 0.66, Ry * 0.66, Rz * 0.6), nrm_h, col_h, uv0, sub=1)
    fob = fol.obj(name + '_leaves', [M['leaf_card']])
    ob = join([wob, fob], name)
    T.apply_nrm(ob)
    return fit_box(ob, S['box'])


# ------------------------------------------------------------------------------------------------ knocked down

def pine_down(M, name, S):
    """The pine after the boss has been through: a splintered stump at the origin, the trunk on the ground along +X
    (broken end by the stump), its boughs standing off it: the ones underneath crushed flat, the ones on top still
    reaching up. S: seed, L (where the crown starts, about 8), R (longest bough), box."""
    seed = S['seed']
    rng = random.Random(seed)
    wood = bmesh.new()
    stump(wood, 1.0, 1.25, seed, rng, toward=0.0)
    bend = rng.uniform(0.5, 1.0) * rng.choice((-1, 1))
    x1 = 17.6

    def yb(x):
        return bend * math.sin(clamp(x / x1) * 1.9) * 0.9

    def rad(x):
        return lerp(0.84, 0.1, clamp((x - 1.3) / (x1 - 1.3)) ** 0.9)

    def axis(x):
        return Vector((x, yb(x), rad(x) * 0.92 + 0.04 + 0.5 * smoothstep(7.0, 12.0, x) * (1 - smoothstep(13.0, x1, x))))   # (propped on its boughs)
    xs = [1.5, 2.6, 4.6, 7.0, 9.5, 12.0, 14.5, 16.6, x1]
    rings = lying_log(wood, [axis(x) for x in xs], [rad(x) for x in xs], 8, seed)
    torn_end(wood, rings[0], Vector((-1, 0, 0.15)), 0.55, rng, 1, fibres=3)
    tipr = rings[-1]
    tp = wood.verts.new(axis(x1) + Vector((0.4, 0, 0)))
    for k in range(len(tipr)):
        wood.faces.new([tipr[k], tipr[(k + 1) % len(tipr)], tp]).smooth = True
    # snapped boughs near the break: bare stubs
    for k in range(3):
        x = rng.uniform(3.0, 6.5)
        a = rng.uniform(0.3, 2.8)                    # round the trunk, upper half
        s = rng.choice((-1, 1))
        o = Vector((rng.uniform(-0.2, 0.3), math.cos(a) * s, math.sin(a))).normalized()
        p0 = axis(x) + o * rad(x) * 0.6
        Lb = rng.uniform(0.9, 2.0)
        tube(wood, [p0, p0 + o * Lb * 0.55 + UP * 0.05, p0 + o * Lb - UP * 0.15 * Lb], [0.17, 0.12, 0.05], segs=4, mi=0)
    wob = new_obj(name + '_wood', wood, [M['bark'], M['wood_pale']], recalc=True)
    paint(wob, wood_paint(seed, bark=T.bark_paint(seed, tint=(1.0, 0.9, 0.8), moss=0.3)))
    ao([wob], strength=0.3, dist=2.5, samples=12)

    fol = T.Foliage()
    x0c = S.get('L', 7.6)
    x = x0c
    R = S['R']
    while x < x1 - 0.4:
        t = (x - x0c) / (x1 - x0c)
        prof = (1 - t) ** 0.8 * (0.6 + 0.4 * min(1.0, t * 5 + 0.4))
        Lw = max(0.9, R * prof)
        nb = max(4, round(lerp(7, 5, t)))
        a0 = rng.uniform(0, TAU)
        for k in range(nb):
            a = a0 + (k + rng.uniform(-0.3, 0.3)) / nb * TAU
            rz = math.sin(a)
            # the ones underneath are bent out sideways and pressed to the ground
            radial = Vector((0, math.cos(a), max(rz, -0.05) * (0.85 if rz > 0 else 1.0)))
            if rz < 0.15:
                radial.y = math.copysign(max(abs(radial.y), 0.75), radial.y if abs(radial.y) > 0.05 else rng.choice((-1, 1)))
            radial.normalize()
            sweep = lerp(0.12, 0.95, t ** 1.4) + rng.uniform(-0.12, 0.12)
            d = radial * math.cos(sweep) + Vector((1, 0, 0)) * math.sin(sweep)
            L = Lw * rng.uniform(0.72, 1.1) * (0.86 if rz > 0.5 else 1.0)
            xx = x + rng.uniform(-0.4, 0.4)
            bough(fol, axis(xx) + radial * rad(xx) * 0.4, d, L, rng, width=0.58, droop=rng.uniform(0.2, 0.42) * (1.0 if rz > 0 else 0.3),
                  tone=rng.uniform(0.76, 1.02) * (0.86 if rz < 0.15 else 1.0), segs=2 if L > 2.0 else 1, floor=0.07, href=3.6,
                  s_base=0.15)
        x += lerp(0.95, 0.6, t) * rng.uniform(0.9, 1.1)
    fob = fol.obj(name + '_needles', [M['leaf_card_pine']])
    ob = join([wob, fob], name)
    T.apply_nrm(ob)
    return fit_box(ob, S['box'])


def oak_down(M, name, S):
    """The oak down: a splintered stump, a stout trunk along +X that forks, the crown crushed flat at its end (a low
    heap of leaf masses, a couple of snapped limbs standing out of it). S: seed, diam (the crown's), box."""
    seed = S['seed']
    rng = random.Random(seed)
    wood = bmesh.new()
    stump(wood, 1.3, 1.4, seed, rng, segs=10, flare=(0.9, 0.5, 0.18), toward=0.0, fibres=5)
    bend = rng.uniform(0.4, 0.9) * rng.choice((-1, 1))
    r0 = 1.05
    fork = Vector((8.2, bend, 0.98))
    pts = bez((1.7, 0, r0 * 0.9), (5.0, bend * 0.2, r0 * 1.0), fork, 5)
    rings = lying_log(wood, pts, [r0, r0 * 0.97, r0 * 0.93, r0 * 0.88, r0 * 0.84, r0 * 0.8], 9, seed)
    torn_end(wood, rings[0], Vector((-1, 0, 0.1)), 0.6, rng, 1, fibres=3)
    ring_cap(wood, rings[-1], Vector((1, 0, 0)), 0, dome=0.5)
    cc = Vector((13.4, bend * 0.6, 0))
    diam = S['diam']
    ends = []
    for k in range(3):
        a = (k - 1) * 0.6 + rng.uniform(-0.1, 0.1)
        end = fork + Vector((math.cos(a) * 3.8, math.sin(a) * 3.8, rng.uniform(-0.2, 0.5)))
        ends.append(end)
        tube(wood, bez(fork - Vector((0.5, 0, 0)), fork.lerp(end, 0.5) + Vector((0, 0, 0.35)), end, 3), [r0 * 0.6, r0 * 0.5, r0 * 0.38, r0 * 0.24],
             segs=6, mi=0, cap_top=True)
    # limbs that snapped when it landed: bare, pale at the break, standing out of the heap
    for k in range(2):
        a = rng.uniform(0, TAU)
        b = cc + Vector((math.cos(a) * diam * 0.22, math.sin(a) * diam * 0.22, 0.5))
        tip = b + Vector((math.cos(a + 0.6) * 1.3, math.sin(a + 0.6) * 1.3, rng.uniform(1.2, 1.7)))
        rs = tube(wood, [b, b.lerp(tip, 0.5) + Vector((0, 0, 0.15)), tip], [0.26, 0.2, 0.15], segs=5, mi=0, cap_top=False)
        torn_end(wood, rs[-1], (tip - b).normalized(), 0.3, rng, 1, fibres=1)
    wob = new_obj(name + '_wood', wood, [M['bark'], M['wood_pale']], recalc=True)
    paint(wob, wood_paint(seed))
    ao([wob], strength=0.3, dist=2.5, samples=12)

    # the crown: leaf masses pressed to the ground
    puffs = [(cc + Vector((0, 0, 0.95)), diam * 0.25)]
    n = 7
    for k in range(n):
        a = k / n * TAU + rng.uniform(-0.3, 0.3)
        rr = diam * rng.uniform(0.27, 0.34)
        puffs.append((cc + Vector((math.cos(a) * rr, math.sin(a) * rr, rng.uniform(0.6, 0.95))), diam * rng.uniform(0.17, 0.22)))
    for e in ends:
        puffs.append((Vector((e.x, e.y, 0.9)), diam * 0.17))
    fol = T.Foliage()
    SQ = 0.5                                        # how flat the masses are
    for c, r in puffs:
        hue = rng.uniform(-1, 1)
        val = rng.uniform(0.88, 1.04)
        tint = (val * (1 + 0.07 * hue), val * (1 + 0.02 * hue), val * (1 - 0.1 * hue))

        def nrm(p, c=c):
            a = Vector((p.x - cc.x, p.y - cc.y, 0)) * 0.12
            return (UP * 1.0 + a + (p - c).normalized() * 0.3).normalized()

        def col(p, tint=tint, c=c, r=r):
            out = clamp((Vector((p.x - cc.x, p.y - cc.y, 0))).length / (diam * 0.5))
            l = lerp(0.6, 1.0, clamp(p.z / 1.9) ** 0.7) * (0.86 + 0.14 * out)
            return (l * tint[0], l * tint[1], l * tint[2])
        for i in range(S.get('cards', 13)):
            d = Vector((rng.gauss(0, 1), rng.gauss(0, 1), abs(rng.gauss(0, 1)))).normalized()
            p = c + Vector((d.x * r, d.y * r, d.z * r * SQ)) * rng.uniform(0.5, 1.0)
            p.z = max(0.12, p.z)
            n_ = (Vector((d.x, d.y, d.z + 1.2)) + Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), 0)) * 0.35).normalized()
            fol.card(p, n_, rng.uniform(0, TAU), r * rng.uniform(1.0, 1.3), 'OAK_A' if rng.random() < 0.55 else 'OAK_B', nrm, col, mi=1,
                     flip=rng.random() < 0.5)
        heart = bmesh.new()
        ico(heart, 1, r * 0.6, at=(c.x, c.y, max(0.3, c.z * 0.6)), scale=(1, 1, SQ))
        fol.solid(heart, 0, nrm, lambda p, tint=tint: (0.4 * tint[0], 0.42 * tint[1], 0.36 * tint[2]))
    fob = fol.obj(name + '_leaves', [M['leaf'], M['leaf_card']])
    ob = join([wob, fob], name)
    T.apply_nrm(ob)
    return fit_box(ob, S['box'])


def bush_down(M, name, S):
    """A trampled bush: snapped twigs at the root, the rest pushed over along +X into a low mat of leaves."""
    seed = S['seed']
    rng = random.Random(seed)
    wood = bmesh.new()
    cx = S.get('cx', 3.0)
    for i in range(5):
        a = (i - 2) * 0.38 + rng.uniform(-0.12, 0.12)
        L = rng.uniform(2.4, 3.6)
        tube(wood, [(0.05, 0, 0.08), (math.cos(a) * L * 0.45, math.sin(a) * L * 0.45, rng.uniform(0.3, 0.5)),
                    (math.cos(a) * L, math.sin(a) * L, rng.uniform(0.2, 0.4))], [0.09, 0.07, 0.03], segs=3, mi=0, cap_top=False)
    spike(wood, (0, 0.1, 0), (-0.22, 0.28, 0.7), 0.1, 1)
    spike(wood, (0.1, -0.15, 0), (0.4, -0.36, 0.55), 0.09, 1)
    spike(wood, (-0.08, -0.05, 0), (-0.05, -0.2, 0.45), 0.07, 1)
    wob = new_obj(name + '_wood', wood, [M['bark'], M['wood_pale']], recalc=True)
    paint(wob, lambda co, n, mn, poly: (0.95, 0.94, 0.9) if mn.startswith('wood_pale') else (lerp(0.6, 0.92, clamp(co.z / 0.5)),) * 3)
    fol = T.Foliage()
    rx, ry = S.get('rx', 2.2), S.get('ry', 2.3)
    cen = Vector((cx, 0, -0.6))

    def nrm(p):
        return ((p - cen).normalized() * 0.5 + UP * 0.8).normalized()
    hue = rng.uniform(-0.6, 0.6)

    def col(p):
        l = lerp(0.62, 1.0, clamp(p.z / 0.9) ** 0.8) * (0.92 + 0.1 * n3(p * 1.4, seed))
        return (l * (1 + 0.06 * hue), l * (1 + 0.02 * hue), l * (1 - 0.08 * hue))
    for i in range(S.get('cards', 20)):
        a = rng.uniform(0, TAU)
        rr = math.sqrt(rng.random())
        p = Vector((cx + math.cos(a) * rx * rr, math.sin(a) * ry * rr, 0.22 + 0.5 * (1 - rr * rr) * rng.uniform(0.5, 1.0)))
        n_ = (UP + Vector((math.cos(a) * 0.3 * rr + 0.25, math.sin(a) * 0.3 * rr, 0)) + Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), 0)) * 0.22).normalized()
        # stalk ends toward the root, tips along the push
        u = n_.orthogonal().normalized()
        w = n_.cross(u)
        spin = math.atan2(-u.x, w.x) + rng.uniform(-0.6, 0.6)
        fol.card(p, n_, spin, rng.uniform(1.5, 2.0), 'BUSH', nrm, col, mi=0, flip=rng.random() < 0.5, cup=0.1)
    fob = fol.obj(name + '_leaves', [M['leaf_card_bush']])
    ob = join([fob, wob], name)
    T.apply_nrm(ob)
    return fit_box(ob, S['box'])


# ------------------------------------------------------------------------------------------------ burnt out

def burnt(M, name, S):
    """What a fire leaves of a tree: a charred stump with a snag, burnt log ends, charcoal, a low mound of ash.
    S: kind (pine | oak | bush), seed, box."""
    seed, kind = S['seed'], S['kind']
    rng = random.Random(seed)
    bm = bmesh.new()
    CHAR, ASH = 0, 1
    ash_r = {'pine': 3.2, 'oak': 3.9, 'bush': 2.3}[kind]
    if kind == 'bush':
        for i in range(7):
            a = rng.uniform(0, TAU)
            b = Vector((math.cos(a) * 0.45, math.sin(a) * 0.45, 0.05))
            tip = b + Vector((math.cos(a) * rng.uniform(0.3, 0.9), math.sin(a) * rng.uniform(0.3, 0.9), rng.uniform(0.8, 1.5)))
            mid = b.lerp(tip, 0.5) + Vector((rng.uniform(-0.15, 0.15), rng.uniform(-0.15, 0.15), 0.05))
            tube(bm, [b, mid, tip], [0.1, 0.075, 0.03], segs=4, mi=CHAR, cap_top=True)
    else:
        r = 1.0 if kind == 'pine' else 1.35
        h = 1.0 if kind == 'pine' else 1.2
        rings = T.trunk(bm, [Vector((0, 0, z)) for z in (-0.3, 0.25, h * 0.6, h)], [r * 1.5, r * 1.18, r, r * 0.9], 8, seed, roots=5,
                        flare=(0.7, 0.4, 0.1), cap_top=False)
        for v in rings[-1]:
            v.co.z += rng.uniform(-0.25, 0.3) * h
        torn_end(bm, rings[-1], UP, h * 0.25, rng, CHAR, fibres=0, hollow=0.35)
        snags = [((0.15, 0.0), (0.5, 0.2, 3.4), 0.5), ((-0.35, 0.2), (-0.6, 0.5, 2.0), 0.32)] if kind == 'pine' else \
                [((0.45, 0.1), (1.3, 0.5, 2.9), 0.55), ((-0.45, -0.2), (-1.2, -0.7, 2.4), 0.5), ((0.0, 0.5), (-0.1, 1.0, 1.8), 0.32)]
        for (bx, by), tip, rr in snags:
            b = Vector((bx, by, h * 0.6))
            tip = Vector(tip)
            mid = b.lerp(tip, 0.55) + Vector((rng.uniform(-0.12, 0.12), rng.uniform(-0.12, 0.12), 0))
            rs = tube(bm, [b, b.lerp(mid, 0.5), mid, tip], [rr, rr * 0.8, rr * 0.55, rr * 0.16], segs=5, mi=CHAR, cap_top=True,
                      shape=lambda i, a: 1.0 + 0.2 * math.sin(a * 3 + i * 1.7 + seed))
        for i in range(2):
            a = rng.uniform(0, TAU)
            d = r + rng.uniform(1.2, 2.0)
            p = Vector((math.cos(a) * d, math.sin(a) * d, 0.3))
            t = Vector((math.cos(a + 1.3), math.sin(a + 1.3), 0)) * rng.uniform(0.7, 1.1)
            rs = tube(bm, [p - t, p - t * 0.2, p + t], [0.36, 0.34, 0.27], segs=6, mi=CHAR, cap_top=False,
                      shape=lambda i, a: 1.0 + 0.12 * math.sin(a * 4 + i * 2.1))
            ring_cap(bm, rs[0], -t, CHAR, dome=0.02, hollow=0.1)
            torn_end(bm, rs[-1], t, 0.25, rng, CHAR, fibres=0)
    # charcoal lumps
    for i in range(4 if kind != 'bush' else 3):
        a = rng.uniform(0, TAU)
        d = ash_r * rng.uniform(0.35, 0.8)
        s = rng.uniform(0.16, 0.3)
        ico(bm, 0, s, at=(math.cos(a) * d, math.sin(a) * d, s * 0.5), scale=(1.3, 0.9, 0.7), mi=CHAR,
            rot=Matrix.Rotation(rng.uniform(0, TAU), 3, 'Z'))
    cob = new_obj(name + '_char', bm, [M['char'], M['ash']], recalc=True)
    U.sharp(cob, 50)
    # the ash: a low lumpy mound, feathered out at the rim
    am = bmesh.new()
    prof = [(1.0, 0.02), (0.82, 0.1), (0.55, 0.22), (0.25, 0.29), (0.0, 0.3)]
    rings = lathe(am, prof, segs=15, mi=ASH)
    for v in am.verts:
        a = math.atan2(v.co.y, v.co.x)
        rr = math.hypot(v.co.x, v.co.y)
        k = ash_r * (1 + 0.2 * n3(Vector((math.cos(a) * 1.6, math.sin(a) * 1.6, seed * 0.37)), seed) + (0.12 * math.sin(a * 5 + seed) + 0.07 * math.sin(a * 11 + 2 * seed) if rr > 0.9 else 0))
        v.co.x *= k
        v.co.y *= k
        v.co.z = max(0.02, v.co.z * (1 + 0.5 * n3(Vector((v.co.x * 0.7, v.co.y * 0.7, 0)), seed + 1)))
    aob = new_obj(name + '_ash', am, [M['char'], M['ash']], recalc=True)
    U.smooth(aob)
    ob = join([cob, aob], name)
    paint(ob, wood_paint(seed))
    ao([ob], strength=0.35, dist=2.0, samples=12)
    return fit_box(ob, S['box'])


# ------------------------------------------------------------------------------------------------ forest floor

def fern(M, name, S):
    """A rosette of arching fronds: each the FERN tile on a strip folded along its midrib (a shallow roof), two
    segments long. S: fronds, length, height, seed, box, dry (how many of last year's fronds lie under them)."""
    rng = random.Random(S['seed'])
    fol = T.Foliage()
    n = S['fronds']
    length, height = S['length'], S['height']

    def frond(a, ln, hh, tile, tone, flat=False):
        d = Vector((math.cos(a), math.sin(a), 0))
        side = Vector((-d.y, d.x, 0))
        w = ln * (0.25 if tile != 'FERN_B' else 0.3)
        flip = rng.random() < 0.5

        def mid(s):
            arch = (4 * s * (1 - s)) ** 0.8 * (1 - 0.3 * s)
            return d * (0.08 + ln * s) + UP * (0.04 + hh * arch + (0.1 * hh if s >= 1 else 0))
        ss = [0.0, 0.42, 1.0]
        for s0, s1 in zip(ss, ss[1:]):
            for sgn in (-1, 1):
                def edge(s):
                    ww = w * (0.35 + 0.65 * math.sin(math.pi * clamp(s * 0.8 + 0.12)) ** 0.6)
                    return mid(s) + side * sgn * ww - UP * (ww * (0.12 if flat else 0.42))
                u_edge = 1.0 if sgn > 0 else 0.0
                pts = [mid(s0), edge(s0), edge(s1), mid(s1)]
                for p in pts:
                    p.z = max(p.z, 0.03)
                uvs = [FT.tile_uv(tile, 0.5, s0, flip), FT.tile_uv(tile, u_edge, s0, flip), FT.tile_uv(tile, u_edge, s1, flip),
                       FT.tile_uv(tile, 0.5, s1, flip)]
                nn = (UP * 0.9 + d * 0.3 + side * sgn * 0.18).normalized()

                def col(p):
                    r = clamp(Vector((p.x, p.y, 0)).length / length)
                    l = lerp(0.58, 1.0, r ** 0.8) * tone * (0.9 + 0.1 * clamp(p.z / height))
                    return (l * (1 + 0.05 * r), l * (1 + 0.02 * r), l * (1 - 0.1 * r))
                fol.poly(pts, uvs, [nn] * 4, [col(p) for p in pts], 0)
    for i in range(S.get('dry', 0)):
        frond(rng.uniform(0, TAU), length * rng.uniform(0.8, 1.0), height * 0.22, 'FERN_DRY', rng.uniform(0.8, 0.95), flat=True)
    for i in range(n):
        a = i / n * TAU + rng.uniform(-0.3, 0.3)
        inner = i % 3 == 2
        frond(a, length * rng.uniform(0.72, 1.08) * (0.78 if inner else 1.0), height * rng.uniform(0.7, 1.1) * (1.25 if inner else 1.0),
              'FERN_B' if inner else 'FERN', rng.uniform(0.84, 1.05))
    ob = fol.obj(name, [M['leaf_card_fern']])
    T.apply_nrm(ob)
    return fit_box(ob, S['box'])


def mushrooms(M, name, S):
    """A troop of toadstools: a stem that swells at the foot, a domed cap with a pale gilled underside."""
    rng = random.Random(S['seed'])
    bm = bmesh.new()
    STEM, CAP = 0, 1
    big = S.get('big', 1.0)
    info = []
    for i in range(S['count']):
        a = rng.uniform(0, TAU)
        d = 0 if i == 0 else rng.uniform(0.7, 1.4) * big
        x, y = math.cos(a) * d, math.sin(a) * d
        h = (rng.uniform(1.0, 1.5) if i == 0 else rng.uniform(0.5, 1.0)) * big
        r = h * rng.uniform(0.5, 0.65)
        lean = Vector((rng.uniform(-0.12, 0.12), rng.uniform(-0.12, 0.12), 1)).normalized()
        foot = Vector((x, y, -0.06))
        top = Vector((x, y, 0)) + lean * h
        tube(bm, [foot, foot.lerp(top, 0.3), top], [r * 0.34, r * 0.24, r * 0.2], segs=5, mi=STEM, cap_top=False)
        rot = UP.rotation_difference(lean).to_matrix()
        flat = S.get('flat', 0.5) * rng.uniform(0.85, 1.2)
        tmp = bmesh.new()
        # (radius, height) from the stem under the cap, out to the rim, over the dome to the top
        lathe(tmp, [(0.2, -0.02), (0.95, -0.1), (1.0, 0.0), (0.84, flat * 0.6), (0.48, flat * 0.95), (0.0, flat * 1.06)], segs=7, mi=CAP)
        for f in tmp.faces:
            if max(v.co.z for v in f.verts) <= 0.001:
                f.material_index = STEM            # the gills' side
        for v in tmp.verts:
            v.co = rot @ (v.co * r) + top
        merge(bm, tmp, None)
        info.append((top, lean, r))
    ob = new_obj(name, bm, [M['mushroom_stem'], M[S['cap']]], recalc=True)
    U.sharp(ob, 82)

    def fn(co, n, mn, poly):
        top, lean, r = min(info, key=lambda t: (co - t[0]).length)
        if mn.startswith('mushroom_stem'):
            if (co - top).length < r * 1.05 and (co - top).dot(lean) > -r * 0.2:
                l = 0.66 + 0.2 * clamp(((co - top) - lean * (co - top).dot(lean)).length / r)      # gills, in the cap's shade
                return (l, l * 0.97, l * 0.9)
            l = 0.72 + 0.26 * clamp(co.z / max(0.3, top.z))
            return (l, l, l * 0.96)
        rr = ((co - top) - lean * (co - top).dot(lean)).length / r
        l = 0.74 + 0.2 * clamp(n.z) + 0.08 * n3(co * 4, S['seed'])
        pale = smoothstep(0.7, 1.0, rr)                                                              # a paler, drier rim
        return (l * (1 + 0.05 * pale), l * (1 + 0.1 * pale), l * (1 + 0.16 * pale))
    paint(ob, fn)
    return fit_box(ob, S['box'])


def log_mossy(M, name, S, mats=('bark', 'wood_old', 'moss')):
    """An old log: knotty bark, weathered end grain with a rotten heart, a broken branch stub, moss cushions along
    its back. S: seed, L, r, sunk (how far its axis is lowered), cushions, box."""
    seed = S['seed']
    rng = random.Random(seed)
    L, r = S['L'], S['r']
    sunk = S.get('sunk', 0.0)
    bm = bmesh.new()
    pts, rad = [], []
    for i in range(9):
        t = i / 8
        pts.append(Vector((-L / 2 + L * t, math.sin(t * 2.4 + seed) * 0.5, r * 0.72 + math.sin(t * 5 + seed) * 0.08 - sunk)))
        rad.append(r * (1.0 - 0.22 * t) * (0.95 + rng.random() * 0.1))
    rings = lying_log(bm, pts, rad, 10, seed)
    ring_cap(bm, rings[0], Vector((-1, 0, 0)), 1, dome=0.06, hollow=0.35)
    torn_end(bm, rings[-1], Vector((1, 0, 0)), 0.5, rng, 1, fibres=2)
    b0 = Vector((L * 0.11, 0.4 * r, r * 1.0 - sunk))
    sr = tube(bm, [b0, b0 + Vector((0.7, 1.2, 0.9)) * (r / 1.5), b0 + Vector((0.9, 1.8, 1.4)) * (r / 1.5)], [0.5 * r / 1.5, 0.38 * r / 1.5, 0.3 * r / 1.5],
              segs=6, mi=0, cap_top=False)
    torn_end(bm, sr[-1], Vector((0.3, 0.6, 0.6)), 0.3, rng, 1, fibres=1)
    wob = new_obj(name + '_wood', bm, [M[mats[0]], M[mats[1]]], recalc=True)
    paint(wob, wood_paint(seed, bark=T.bark_paint(seed, tint=(0.95, 0.93, 0.9), moss=0.9), axis=(1, 0, 0), at=(0, 0, r * 0.72 - sunk)))

    # a green stain over its back, under the cushions
    def stain(co, n, mn, poly):
        if not mn.startswith('bark'):
            return (1, 1, 1)
        m = smoothstep(0.25, 0.8, n.z) * smoothstep(-0.15, 0.3, fbm(Vector((co.x * 0.3, co.y * 0.3, 0)), 2, seed + 9))
        return (lerp(1, 0.74, m), lerp(1, 1.04, m), lerp(1, 0.56, m))
    paint(wob, stain, mul=True)
    ao([wob], strength=0.35, dist=2.5, samples=12, floor=min(0.0, -sunk))
    MM = {'moss': M[mats[2]]}
    cush = R.cushions(wob, MM, seed, S.get('cushions', 7), (0.45 * r / 1.5, 0.95 * r / 1.5), zmin=r * 0.9 - sunk, spread=(L * 0.45, r * 0.6))
    paint(cush, wood_paint(seed))
    U.smooth(cush)
    ob = join([wob, cush], name)
    return fit_box(ob, S['box'])


def stump_mossy(M, name, S, mats=('bark', 'wood_old', 'moss')):
    """An old stump: root buttresses running out into the ground, a weathered top with a rotten heart, moss on top
    and in the roots' laps. S: seed, r, h, cushions, box."""
    seed = S['seed']
    rng = random.Random(seed)
    r, h = S['r'], S['h']
    bm = bmesh.new()
    stump(bm, r, h, seed, rng, segs=10, roots=5, flare=(0.5, 0.3, 0.1), top='old', mi_top=1)
    ph = seed * 1.7
    for k in range(6):
        a = ph / 5 + k / 6 * TAU + rng.uniform(-0.25, 0.25)
        ca, sa = math.cos(a), math.sin(a)
        w = rng.uniform(-0.35, 0.35)
        c2, s2 = math.cos(a + w), math.sin(a + w)
        tube(bm, [(ca * r * 0.75, sa * r * 0.75, h * 0.32), (ca * r * 1.3, sa * r * 1.3, 0.3), (c2 * r * 1.75, s2 * r * 1.75, 0.08), (c2 * r * 2.1, s2 * r * 2.1, -0.25)],
             [r * 0.3, r * 0.22, r * 0.14, r * 0.06], segs=5, mi=0)
    wob = new_obj(name + '_wood', bm, [M[mats[0]], M[mats[1]]], recalc=True)
    paint(wob, wood_paint(seed, bark=T.bark_paint(seed, tint=(0.95, 0.93, 0.9), moss=1.0), axis=(0, 0, 1)))
    ao([wob], strength=0.35, dist=2.5, samples=12)
    MM = {'moss': M[mats[2]]}
    cush = R.cushions(wob, MM, seed, S.get('cushions', 6), (0.4 * r / 1.9, 0.85 * r / 1.9), zmin=0.25, spread=(r * 1.5, r * 1.5))
    paint(cush, wood_paint(seed))
    U.smooth(cush)
    ob = join([wob, cush], name)
    return fit_box(ob, S['box'])


def root(M, name, S):
    """A surface root arching out of the ground and back in, a rootlet leaving it."""
    seed = S['seed']
    L = S['L']
    bm = bmesh.new()
    pts, rad = [], []
    for i in range(7):
        t = i / 6
        pts.append((-L / 2 + L * t, math.sin(t * 4 + seed) * 0.7, -0.2 + 1.0 * math.sin(t * math.pi) ** 0.7 * (0.75 + 0.25 * math.sin(t * 9 + seed))))
        rad.append(0.1 + 0.2 * math.sin(t * math.pi))
    tube(bm, pts, rad, segs=6, mi=0, cap_top=True, shape=lambda i, a: 1.0 + 0.12 * math.sin(a * 3 + i * 1.9 + seed), twist0=UP)
    p = Vector(pts[3])
    tube(bm, [p, p + Vector((0.5, 0.5, -0.25)), p + Vector((0.8, 0.9, -0.8))], [0.15, 0.11, 0.05], segs=4, mi=0, cap_top=True)
    ob = new_obj(name, bm, [M['bark']], recalc=True)
    paint(ob, T.bark_paint(seed, tint=(0.95, 0.93, 0.9), moss=0.8))
    ao([ob], strength=0.3, dist=1.5, samples=10)
    return fit_box(ob, S['box'])


def litter(M, name, S):
    """Fallen leaves: the LITTER tile on a few cards lying on the ground, each a little tilted (seen from above
    only: one face)."""
    rng = random.Random(S['seed'])
    fol = T.Foliage()
    spread = S['spread']
    for i in range(S['count']):
        a = i / S['count'] * TAU + rng.uniform(-0.4, 0.4)
        d = spread * (0.0 if S['count'] == 1 else rng.uniform(0.35, 0.6))
        c = Vector((math.cos(a) * d, math.sin(a) * d, 0.07 + 0.02 * i))
        s = spread * rng.uniform(0.95, 1.2)
        th = rng.uniform(0, TAU)
        ax, ay = Vector((math.cos(th), math.sin(th), 0)), Vector((-math.sin(th), math.cos(th), 0))
        tilt = (rng.uniform(-0.03, 0.03), rng.uniform(-0.03, 0.03))
        pts, uvs = [], []
        for (u, v) in ((0, 0), (1, 0), (1, 1), (0, 1)):
            p = c + ax * (u - 0.5) * s + ay * (v - 0.5) * s
            p.z += (u - 0.5) * tilt[0] * s + (v - 0.5) * tilt[1] * s
            pts.append(p)
            uvs.append(FT.tile_uv('LITTER', u, v, i % 2 == 1))
        l = rng.uniform(0.86, 1.0)
        fol.poly(pts, uvs, [UP] * 4, [(l, l, l)] * 4, 0, double=False)
    ob = fol.obj(name, [M['leaf_card_litter']])
    T.apply_nrm(ob)
    return fit_box(ob, S['box'])
