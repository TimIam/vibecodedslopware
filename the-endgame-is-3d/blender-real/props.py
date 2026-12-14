# The Endgame is 3D, real look: loot and projectiles -> assets-real/props.glb (docs/SPEC-REAL.md).
#
#   B="C:\Program Files\Blender Foundation\Blender 5.1\blender.exe"
#   "$B" --background --factory-startup --python the-endgame-is-3d/blender-real/props.py                    # build + export
#   "$B" --background --factory-startup --python the-endgame-is-3d/blender-real/props.py -- preview <dir>   # + pictures
#
# The same twelve objects as the toon twin (blender/env.py build_props), same names, boxes, origins and facing:
# sword axe helm shield chest staff boots coin arrow frost_bolt shadow_bolt gravestone. Loot lies as it fell (helm and
# boots stand), origin on the ground in the middle, long axis along +X; the three projectiles are centred on their
# middle and fly toward +X. `chest` is the game's chest ARMOUR (a breastplate: "PLATE CHEST!"), not a box.
# See assets-real/README-props.md.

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
from env_util import TAU, UP, lerp, clamp, smoothstep, fbm, n3, tube, lathe, box, bez, face, merge  # noqa: E402

OUT = os.path.join(CR.ASSETS_REAL, 'props.glb')
X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))


def materials():
    m = CR.mat
    return {
        'metal': m('metal', '#bfc2c9'),
        'metal_dark': m('metal_dark', '#666a74'),
        'gold': m('gold', '#e6bd58'),
        'wood': m('wood', '#7e5a3a'),
        'wood_dark': m('wood_dark', '#5b4230'),
        'leather': m('leather', '#6c4a30'),
        'leather_light': m('leather_light', '#96694a'),
        'leather_sole': m('leather_sole', '#3d2e24'),
        'cloth_red': m('cloth_red', '#a5382f'),
        'feather': m('feather', '#e6e0d0', double_sided=True),
        'gem': m('gem', '#7fe0d0', emit='#7fe0d0', emit_strength=0.6),
        'frost': m('frost', '#bfe6ff', emit='#9fd8ff', emit_strength=1.5),
        'frost_core': m('frost_core', '#ffffff', emit='#e8f8ff', emit_strength=3.0),
        'shadow': m('shadow', '#5a2f86', emit='#7a3fc0', emit_strength=1.2),
        'shadow_core': m('shadow_core', '#1b0f2a', emit='#2a1240', emit_strength=0.4),
        'stone': m('stone', '#c3b9a3'),
        'stone_dark': m('stone_dark', '#8f887a'),
        'moss': m('moss', '#6b8a3c'),
        'grass': m('grass', '#86b052'),
    }


# ------------------------------------------------------------------------------------------------ helpers

def loft(bm, rings, mi=0, smooth_=True, cap0=False, cap1=False):
    """Skins a run of rings (lists of points, all the same length; a single point makes a tip). Rings wind
    counter-clockwise seen from where the run is heading, so the faces look outward."""
    vs = [[bm.verts.new(p) for p in r] for r in rings]
    for a, b in zip(vs, vs[1:]):
        if len(a) == 1 and len(b) == 1:
            continue
        n = max(len(a), len(b))
        for k in range(n):
            k2 = (k + 1) % n
            if len(a) == 1:
                q = [a[0], b[k2], b[k]]
            elif len(b) == 1:
                q = [a[k], a[k2], b[0]]
            else:
                q = [a[k], a[k2], b[k2], b[k]]
            f = bm.faces.new(q)
            f.material_index = mi
            f.smooth = smooth_
    if cap0 and len(vs[0]) > 2:
        f = bm.faces.new(list(reversed(vs[0])))
        f.material_index = mi
        f.smooth = smooth_
    if cap1 and len(vs[-1]) > 2:
        f = bm.faces.new(vs[-1])
        f.material_index = mi
        f.smooth = smooth_
    return vs


def ring(c, u, w, prof):
    c = Vector(c)
    return [c + u * a + w * b for a, b in prof]


def ngon(n, rx, ry=None, phase=0.0):
    ry = rx if ry is None else ry
    return [(math.cos(phase + k / n * TAU) * rx, math.sin(phase + k / n * TAU) * ry) for k in range(n)]


def obj(name, bm, mats):
    return U.new_obj(name, bm, mats)


def fit_box(ob, lo, hi):
    """Maps the mesh's bounding box onto the toon twin's (lo, hi)."""
    a, b = U.bounds(ob)
    lo, hi = Vector(lo), Vector(hi)
    s = [(hi[i] - lo[i]) / max(1e-6, b[i] - a[i]) for i in range(3)]
    ob.data.transform(Matrix.Translation(lo) @ Matrix.Diagonal((s[0], s[1], s[2], 1.0)) @ Matrix.Translation(-a))


def wear(ob, amount=0.22, grime=0.2):
    """Edge wear from the mesh's own curvature: convex arrises are rubbed bright, inside corners keep the dirt."""
    me = ob.data
    ca = U.ensure_color(ob)
    nb = [[] for _ in me.vertices]
    for e in me.edges:
        a, b = e.vertices
        nb[a].append(b)
        nb[b].append(a)
    k = []
    for v in me.vertices:
        if not nb[v.index]:
            k.append(1.0)
            continue
        mean = sum((me.vertices[i].co for i in nb[v.index]), Vector()) / len(nb[v.index])
        el = sum((me.vertices[i].co - v.co).length for i in nb[v.index]) / len(nb[v.index])
        d = (v.co - mean).dot(v.normal) / max(el, 1e-5)
        k.append(1.0 + (min(d, 0.6) * amount * 1.6 if d > 0 else max(d, -0.6) * grime * 1.6))
    for li, loop in enumerate(me.loops):
        c = ca.data[li].color
        f = k[loop.vertex_index]
        ca.data[li].color = (c[0] * f, c[1] * f, c[2] * f, 1.0)


def finish(ob, lo, hi, tone=None, angle=32.0, ao=0.5, ao_dist=1.2, glow=False, worn=0.22, floor=0.0, flat=()):
    """Sharp edges, the box, then colour: a material-wise tone (tone(co, n, name) -> rgb), wear, baked AO.
    flat: material names whose faces are left faceted (a cut stone)."""
    U.sharp(ob, angle)
    names = [s.material.name for s in ob.material_slots]
    for p in ob.data.polygons:
        if names[p.material_index] in flat:
            p.use_smooth = False
    fit_box(ob, lo, hi)
    U.ensure_color(ob)
    if tone:
        U.paint(ob, lambda co, n, mn, poly: tone(co, n, mn))
    if not glow:
        if worn:
            wear(ob, worn)
        U.ao([ob], strength=ao, dist=ao_dist, samples=16, floor=floor)
    return ob


def metal_tone(seed, h=1.0):
    """Forged steel a little uneven, gold a touch deeper in the low places, leather and wood rubbed pale where
    hands go, everything a little darker near the ground it lies on."""
    def fn(co, n, mn):
        g = 0.9 + 0.1 * smoothstep(0.0, h, co.z)
        v = 0.94 + 0.1 * fbm(co * 2.2, 2, seed)
        if mn.startswith('metal') or mn.startswith('gold'):
            s = 0.96 + 0.07 * n3(Vector((co.x * 9, co.y * 2, co.z * 2)), seed + 1)
            return (g * v * s, g * v * s, g * v * s * (1.0 if mn.startswith('metal') else 0.96))
        if mn.startswith('leather') or mn.startswith('wood'):
            s = 0.9 + 0.16 * fbm(Vector((co.x * 1.2, co.y * 5, co.z * 5)), 2, seed + 2)
            return (g * s * 1.02, g * s, g * s * 0.96)
        return (g * v, g * v, g * v)
    return fn


# ------------------------------------------------------------------------------------------------ loot

def p_sword(P):
    """An arming sword: a fullered steel blade with a ricasso, a brass cross with flared ends, a leather-bound grip,
    a wheel pommel."""
    bm = bmesh.new()
    zc = 0.2
    st = [(0.42, 0.3, 0.08, 0.0), (0.62, 0.3, 0.08, 0.04), (1.5, 0.285, 0.072, 0.04), (2.4, 0.25, 0.06, 0.032), (3.05, 0.2, 0.05, 0.0),
          (3.6, 0.11, 0.035, 0.0)]
    rings = []
    for x, w, t, f in st:
        prof = [(-w, 0), (-0.42 * w, -t), (-0.13 * w, -(t - f)), (0.13 * w, -(t - f)), (0.42 * w, -t), (w, 0), (0.42 * w, t),
                (0.13 * w, t - f), (-0.13 * w, t - f), (-0.42 * w, t)]
        rings.append(ring((x, 0, zc), Y, Z, prof))
    loft(bm, rings + [[Vector((3.95, 0, zc))]], 0, cap0=True)
    # the cross: runs along Y, thickest at the blade, its ends flared and drooping toward the point
    sq = [(1, 0), (0.5, 0.86), (-0.5, 0.86), (-1, 0), (-0.5, -0.86), (0.5, -0.86)]
    rs = []
    for y, xo, hx, hz in ((-0.9, 0.14, 0.12, 0.11), (-0.74, 0.1, 0.15, 0.13), (-0.42, 0.02, 0.085, 0.085), (0.0, 0.0, 0.14, 0.13),
                          (0.42, 0.02, 0.085, 0.085), (0.74, 0.1, 0.15, 0.13), (0.9, 0.14, 0.12, 0.11)):
        rs.append(ring((0.32 + xo, y, zc), Z, X, [(a * hz, b * hx) for a, b in sq]))
    loft(bm, rs, 1, cap0=True, cap1=True)
    # the grip: leather over cord, a turn of the binding every little way
    prof = [(0.085, -0.82)]
    for i in range(5):
        h = -0.82 + (i + 0.5) / 5 * 1.02
        prof += [(0.118 - 0.014 * abs(i - 2), h - 0.04), (0.094 - 0.012 * abs(i - 2), h + 0.06)]
    prof.append((0.1, 0.2))
    lathe(bm, prof, segs=6, mi=2, axis='x', at=(0, 0, zc))
    # the pommel: a wheel with a raised boss, peened over at the end
    lathe(bm, [(0.0, -1.16), (0.08, -1.15), (0.1, -1.1), (0.2, -1.08), (0.23, -0.98), (0.2, -0.88), (0.1, -0.86), (0.1, -0.8)], segs=8,
          mi=1, axis='x', at=(0, 0, zc))
    ob = obj('sword', bm, [P['metal'], P['gold'], P['leather']])
    return finish(ob, (-2.19, -0.85, 0.0), (2.19, 0.85, 0.4), metal_tone(1.0, 0.4), angle=28)


def p_axe(P):
    """A bearded war axe: a curved ash haft with a swell at the end and a leather grip, the head forged thick round
    the eye and drawn out thin to a long bit (toward +Y), an iron wedge and langets holding it on."""
    bm = bmesh.new()
    zc = 0.17
    # haft
    pts = bez((-2.2, 0.06, zc), (0.0, -0.1, zc), (2.0, 0.05, zc), 8)
    rad = [0.15, 0.13, 0.115, 0.11, 0.11, 0.115, 0.12, 0.125, 0.125]
    tube(bm, pts, rad, segs=7, mi=0, cap_top=True, cap_bottom=True, shape=lambda i, a: 1.0 + 0.12 * math.cos(a) ** 2, twist0=Z.copy())
    # leather wound round the grip
    gp = pts[1:4]
    tube(bm, gp, [0.15, 0.142, 0.14], segs=7, mi=3, cap_top=False, shape=lambda i, a: 1.0 + 0.12 * math.cos(a) ** 2, twist0=Z.copy())
    # the head: an outline in XY with a thickness at every point (thick at the eye, a knife edge at the bit)
    out = [(1.3, -0.38, 0.16), (1.72, -0.38, 0.16), (1.75, -0.1, 0.17), (1.67, 0.32, 0.14), (1.74, 0.7, 0.1), (2.12, 1.05, 0.06),
           (2.44, 1.36, 0.012), (2.18, 1.54, 0.012), (1.74, 1.62, 0.012), (1.3, 1.58, 0.012), (0.88, 1.42, 0.012), (0.93, 1.14, 0.05),
           (1.22, 0.8, 0.09), (1.34, 0.34, 0.14), (1.27, -0.1, 0.17)]
    n = len(out)
    cx, cy = 1.52, 0.55
    top = [bm.verts.new((x, y, zc + t)) for x, y, t in out]
    bot = [bm.verts.new((x, y, zc - t)) for x, y, t in out]
    ct, cb = bm.verts.new((cx, cy, zc + 0.17)), bm.verts.new((cx, cy, zc - 0.17))
    # the cheek: a ring halfway in, so the blade hollows from the eye to the edge
    mt = [bm.verts.new((lerp(cx, x, 0.55), lerp(cy, y, 0.55), zc + lerp(0.17, t, 0.5) * 0.92)) for x, y, t in out]
    mb = [bm.verts.new((lerp(cx, x, 0.55), lerp(cy, y, 0.55), zc - lerp(0.17, t, 0.5) * 0.92)) for x, y, t in out]
    for k in range(n):
        k2 = (k + 1) % n
        for q in ([ct, mt[k], mt[k2]], [mt[k], top[k], top[k2], mt[k2]], [cb, mb[k2], mb[k]], [mb[k], mb[k2], bot[k2], bot[k]],
                  [top[k], bot[k], bot[k2], top[k2]]):
            f = bm.faces.new(q)
            f.material_index = 1
            f.smooth = True
    # langets down the haft and the wedge in the eye
    box(bm, (0.72, -0.1, zc + 0.1), (1.3, 0.1, zc + 0.16), 2)
    box(bm, (0.72, -0.1, zc - 0.16), (1.3, 0.1, zc - 0.1), 2)
    box(bm, (1.34, -0.16, zc - 0.185), (1.7, 0.14, zc + 0.185), 2)
    ob = obj('axe', bm, [P['wood'], P['metal'], P['metal_dark'], P['leather']])
    return finish(ob, (-2.22, -0.89, 0.0), (2.22, 0.9, 0.34), metal_tone(2.0, 0.34), angle=30)


def p_helm(P):
    """A spangenhelm standing on its rim: a steel skull drawn up to a low point, brass brow band and comb, a nasal,
    cheek plates and a neck guard, dark inside, a red horsehair crest falling behind."""
    bm = bmesh.new()
    prof = [(1.2, 0.62), (1.21, 1.0), (1.12, 1.5), (0.9, 1.95), (0.55, 2.28), (0.2, 2.42), (0.0, 2.46)]
    lathe(bm, prof, segs=12, mi=0)
    # inside: the same shell, a little smaller, facing in
    tmp = bmesh.new()
    lathe(tmp, [(r * 0.93, h * 0.97) for r, h in (prof[0], prof[2], prof[4], prof[6])], segs=12, mi=2)
    bmesh.ops.reverse_faces(tmp, faces=tmp.faces)
    merge(bm, tmp, 2)
    # brow band
    lathe(bm, [(1.19, 0.5), (1.3, 0.54), (1.3, 0.78), (1.22, 0.82)], segs=12, mi=1)
    # cheek plates and the neck guard: arcs of the rim carried down to the ground, thick enough to stand on
    for a0, a1, zb in ((math.radians(42), math.radians(128), 0.0), (math.radians(232), math.radians(318), 0.0),
                       (math.radians(140), math.radians(220), 0.12)):
        lathe(bm, [(1.1, 0.62), (1.14, zb + 0.06), (1.18, zb), (1.26, zb), (1.26, zb + 0.08), (1.21, 0.62)], segs=4, mi=0, arc=a1 - a0,
              start=a0)
    # the comb over the crown, front to back, and the nasal coming down from the brow
    arc = [Vector((math.cos(a) * 1.24, 0, 0.72 + math.sin(a) * 1.76)) for a in (i / 7 * math.pi for i in range(8))]
    tube(bm, arc, [0.1] * 8, segs=4, mi=1, cap_top=True, cap_bottom=True, shape=lambda i, a: 1.0 + 0.5 * abs(math.cos(a)), twist0=Y.copy())
    loft(bm, [ring((1.28, 0, z), Y, X, [(a * w, b * 0.07) for a, b in ((1, 0), (0, 1), (-1, 0), (0, -1))]) for z, w in
              ((0.06, 0.1), (0.3, 0.14), (0.6, 0.17), (0.86, 0.2))][::-1], 1, cap0=True, cap1=True, smooth_=False)
    # the crest: horsehair bound at the crown, arching back and down
    cp = bez((-0.2, 0, 2.38), (-1.1, 0, 3.05), (-1.62, 0, 1.75), 6)
    tube(bm, cp, [0.2, 0.32, 0.36, 0.34, 0.28, 0.2, 0.07], segs=6, mi=3, cap_top=True, cap_bottom=True,
         shape=lambda i, a: 1.0 + 0.16 * math.sin(a * 3 + i), twist0=Y.copy())
    ob = obj('helm', bm, [P['metal'], P['gold'], P['metal_dark'], P['cloth_red']])

    def tone(co, n, mn):
        c = metal_tone(3.0, 2.7)(co, n, mn)
        if mn.startswith('cloth'):
            s = 0.8 + 0.2 * abs(math.sin(co.y * 14 + co.z * 5))
            return (c[0] * s, c[1] * s, c[2] * s)
        return c
    return finish(ob, (-1.41, -1.38, 0.0), (1.41, 1.38, 2.73), tone, angle=40, ao_dist=1.6)


def p_shield(P):
    """A heater shield lying face up, point toward +X: boards under painted red linen, bowed across, a brass rim
    nailed round it, a boss in the middle with a band across, the edge showing its wood."""
    bm = bmesh.new()
    n = 22
    outline = []
    for k in range(n):
        a = k / n * TAU
        x, y = math.cos(a), math.sin(a)
        if x > 0:
            y *= (1 - x ** 1.7 * 0.82)
            x *= 1.3
        else:
            x *= 0.82
            y *= 1.0 + 0.06 * (1 - abs(y))
        outline.append((x * 1.32 + 0.15, y * 1.2))

    def zf(x, y):
        return 0.24 + 0.3 * (1 - (y / 1.25) ** 2) - 0.03 * (x / 1.6) ** 2
    scales = (1.0, 0.9, 0.86, 0.45)
    rings = [[bm.verts.new((x * s + 0.15 * (1 - s), y * s, zf(x * s, y * s) + (0.05 if i < 2 else 0.0))) for x, y in outline]
             for i, s in enumerate(scales)]
    cen = bm.verts.new((0.15, 0, zf(0, 0)))
    edge = [bm.verts.new((x, y, zf(x, y) - 0.14)) for x, y in outline]
    und = bm.verts.new((0.15, 0, 0.14))
    for k in range(n):
        k2 = (k + 1) % n
        for q, mi in (([rings[0][k], rings[0][k2], rings[1][k2], rings[1][k]], 1), ([rings[1][k], rings[1][k2], rings[2][k2], rings[2][k]], 1),
                      ([rings[2][k], rings[2][k2], rings[3][k2], rings[3][k]], 0), ([rings[3][k], rings[3][k2], cen], 0),
                      ([edge[k], edge[k2], rings[0][k2], rings[0][k]], 2), ([und, edge[k2], edge[k]], 2)):
            f = bm.faces.new(q)
            f.material_index = mi
            f.smooth = True
    # the boss and the band it sits on
    lathe(bm, [(0.42, 0.0), (0.4, 0.05), (0.28, 0.1), (0.2, 0.26), (0.08, 0.34), (0.0, 0.36)], segs=10, mi=1, at=(0.15, 0, zf(0, 0) - 0.02))
    for k in range(6):
        y0, y1 = -1.02 + k * 0.34, -1.02 + (k + 1) * 0.34
        q = [(0.02, y0, zf(0.02, y0) + 0.03), (0.28, y0, zf(0.28, y0) + 0.03), (0.28, y1, zf(0.28, y1) + 0.03), (0.02, y1, zf(0.02, y1) + 0.03)]
        if abs((y0 + y1) / 2) < 0.3:
            continue
        face(bm, q, 1, smooth_=True)
    ob = obj('shield', bm, [P['cloth_red'], P['gold'], P['wood']])

    def tone(co, n, mn):
        c = metal_tone(4.0, 0.6)(co, n, mn)
        if mn.startswith('cloth'):       # paint rubbed thin toward the rim, a scuff or two
            s = 0.84 + 0.2 * fbm(co * 1.6, 3, 4.5) - 0.12 * smoothstep(0.5, 1.2, abs(co.y))
            return (c[0] * s, c[1] * s, c[2] * s)
        return c
    return finish(ob, (-1.58, -1.21, 0.0), (1.58, 1.21, 0.64), tone, angle=38, ao_dist=0.9)


def p_chest(P):
    """The chest piece: a steel breastplate lying face up, neck toward -X: bellied, a ridge down its middle, rolled
    brass at the neck and arm holes, two lames of fauld at the waist, leather straps at the shoulders."""
    bm = bmesh.new()
    nu, nv = 9, 8

    def half(u):       # the plate's half-width along its length (u 0 = neck, 1 = waist)
        return lerp(0.62, 1.5, smoothstep(0.0, 0.42, u)) - 0.34 * smoothstep(0.5, 1.0, u) - 0.36 * math.exp(-((u - 0.14) / 0.1) ** 2)

    def pt(u, v):
        x = lerp(-1.25, 0.95, u) + 0.2 * (1 - v * v) * (u - 0.5) * 0.3
        if u < 0.12:
            x += 0.26 * (1 - v * v) * (1 - u / 0.12)          # the neck scoop
        y = v * half(u)
        z = 0.1 + 0.68 * (1 - abs(v) ** 2.2) * (0.62 + 0.38 * math.sin(math.pi * clamp(u * 0.9 + 0.1))) + 0.06 * math.exp(-(v / 0.12) ** 2)
        return Vector((x, y, z))
    grid = [[bm.verts.new(pt(i / nu, -1 + 2 * j / nv)) for j in range(nv + 1)] for i in range(nu + 1)]
    for i in range(nu):
        for j in range(nv):
            f = bm.faces.new([grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]])
            f.material_index = 0
            f.smooth = True
    # the edge turned down to the ground all round, dark inside
    rim = [grid[i][0] for i in range(nu + 1)] + [grid[nu][j] for j in range(1, nv + 1)] + [grid[i][nv] for i in range(nu - 1, -1, -1)] + \
          [grid[0][j] for j in range(nv - 1, 0, -1)]
    low = [bm.verts.new((v.co.x * 0.97, v.co.y * 0.97, 0.0)) for v in rim]
    m = len(rim)
    for k in range(m):
        f = bm.faces.new([rim[k], low[k], low[(k + 1) % m], rim[(k + 1) % m]])
        f.material_index = 1
        f.smooth = True
    # rolled edges: the neck, the two arm holes
    neck = [pt(0.0, -1 + 2 * j / nv) + Vector((-0.02, 0, 0.05)) for j in range(nv + 1)]
    tube(bm, neck[::2], [0.085] * len(neck[::2]), segs=4, mi=2, cap_top=True, cap_bottom=True)
    for sgn in (-1, 1):
        arm = [pt(i / nu, sgn) + Vector((0, sgn * 0.02, 0.04)) for i in range(0, 5)]
        tube(bm, arm, [0.07] * len(arm), segs=4, mi=2, cap_top=True, cap_bottom=True)
        # shoulder strap and its buckle
        a = pt(0.0, sgn * 0.8)
        loft(bm, [ring(a + Vector((dx, 0, dz)), Y, Z, [(-0.16, -0.03), (0.16, -0.03), (0.16, 0.03), (-0.16, 0.03)]) for dx, dz in
                  ((-0.38, -0.2), (-0.14, 0.0), (0.12, 0.03))], 3, cap0=True, cap1=True, smooth_=False)
        box(bm, a + Vector((-0.2, -0.1, 0.0)), a + Vector((-0.08, 0.1, 0.07)), 2)
    # the fauld: two lames below the waist, each lapping the next
    for k in range(2):
        u0 = 0.96 + k * 0.13
        rows = []
        for uu, dz in ((u0, 0.02 - k * 0.03), (u0 + 0.17, -0.06 - k * 0.03)):
            row = []
            for j in range(nv + 1):
                v = -1 + 2 * j / nv
                p = pt(1.0, v)
                row.append(Vector((p.x + (uu - 1.0) * 2.2, p.y * (1.04 + (uu - 1.0) * 0.5), max(0.03, p.z + dz - (uu - 1.0) * 0.5))))
            rows.append(row)
        vs = [[bm.verts.new(p) for p in r] for r in rows]
        for j in range(nv):
            f = bm.faces.new([vs[0][j], vs[1][j], vs[1][j + 1], vs[0][j + 1]])
            f.material_index = 1 if k else 0
            f.smooth = True
        hem = [p + Vector((0.02, 0, 0.02)) for p in rows[1]]
        if k == 1:
            tube(bm, hem, [0.055] * len(hem), segs=4, mi=2, cap_top=True, cap_bottom=True)
    ob = obj('chest', bm, [P['metal'], P['metal_dark'], P['gold'], P['leather']])
    return finish(ob, (-1.42, -1.57, 0.0), (1.42, 1.57, 0.81), metal_tone(5.0, 0.8), angle=42, ao_dist=1.0)


def p_staff(P):
    """A caster's staff: gnarled wood, twisted and knotted, a leather grip, a brass shoe on its foot, and at the
    head three roots curling round a sea-green stone."""
    rng = random.Random(6)
    bm = bmesh.new()
    zc = 0.16
    pts = [Vector((-2.6 + i * 0.5, 0.05 * math.sin(i * 1.3), zc + 0.03 * math.sin(i * 0.9))) for i in range(10)]
    rad = [0.1, 0.105, 0.11, 0.115, 0.11, 0.12, 0.115, 0.125, 0.14, 0.16]
    tube(bm, pts, rad, segs=6, mi=0, cap_top=True, cap_bottom=True, shape=lambda i, a: 1.0 + 0.14 * math.sin(a * 2 + i * 0.8), twist0=Z.copy())
    tube(bm, pts[3:6], [0.135, 0.13, 0.135], segs=6, mi=2, cap_top=False, twist0=Z.copy())
    lathe(bm, [(0.0, -2.68), (0.08, -2.66), (0.125, -2.56), (0.12, -2.36)], segs=6, mi=3, axis='x', at=(0, pts[0].y, zc))
    head = pts[-1]
    gem_c = head + Vector((0.62, 0, 0.26))
    for k in range(3):
        a = k / 3 * TAU + 0.5
        o = Vector((0, math.cos(a), math.sin(a)))
        p1 = head + X * 0.3 + o * 0.42 + Z * 0.14
        p2 = gem_c + X * 0.42 + o * 0.32
        p3 = gem_c + X * 0.6 + o * 0.08
        tube(bm, bez(head, p1, p2, 3) + [p3], [0.1, 0.085, 0.07, 0.055, 0.03], segs=5, mi=0, cap_top=True)
    tmp = bmesh.new()
    bmesh.ops.create_icosphere(tmp, subdivisions=1, radius=1.0)
    for v in tmp.verts:
        v.co = Vector((v.co.x * 0.42, v.co.y * 0.3, v.co.z * 0.3)) + gem_c
    merge(bm, tmp, 1, smooth_=False)
    ob = obj('staff', bm, [P['wood'], P['gem'], P['leather'], P['gold']])
    return finish(ob, (-2.65, -0.51, 0.0), (2.65, 0.52, 0.86), metal_tone(6.0, 0.86), angle=50, flat=('gem',))


def p_boots(P):
    """A pair of riding boots standing side by side, toes toward +X: a soft leg with a turned-down cuff, a rounded
    toe, a stacked heel and a thick sole."""
    bm = bmesh.new()
    for sy, tw in ((-0.58, 0.08), (0.58, -0.08)):
        c = Vector((0, sy, 0))
        # the leg, from the ankle up, slouching a little
        leg = [(-0.12, 0.42, 0.36), (-0.14, 0.62, 0.33), (-0.16, 0.9, 0.36), (-0.18, 1.14, 0.4), (-0.2, 1.3, 0.42)]
        loft(bm, [ring(c + Vector((x, 0, z)), X, Y, ngon(6, r * 1.08, r * 0.95)) for x, z, r in leg], 0)
        face(bm, ring(c + Vector((-0.2, 0, 1.24)), X, Y, ngon(6, 0.44, 0.39)), 2, smooth_=False)
        # the foot: heel to toe
        foot = [(-0.5, 0.3, 0.3, 0.24), (-0.3, 0.36, 0.36, 0.34), (0.1, 0.35, 0.4, 0.32), (0.55, 0.26, 0.4, 0.2), (0.95, 0.17, 0.34, 0.13),
                (1.16, 0.1, 0.2, 0.08)]
        fr = [ring(c + Vector((x, tw * max(0, x), zc)), Y, Z, [(a * hw, b * hh) for a, b in ngon(8, 1, 1, math.pi / 8)])
              for x, zc, hw, hh in foot]
        loft(bm, [[c + Vector((-0.56, 0, 0.3))]] + fr + [[c + Vector((1.22, tw * 1.2, 0.1))]], 0)
        # the cuff, turned down
        loft(bm, [ring(c + Vector((x, 0, z)), X, Y, ngon(6, r * 1.08, r * 0.95)) for x, z, r in
                  ((-0.19, 1.06, 0.45), (-0.2, 1.2, 0.5), (-0.2, 1.36, 0.5), (-0.2, 1.4, 0.44))], 1, cap1=False)
        # sole and heel
        so = [(-0.56, 0.22), (-0.42, 0.3), (0.2, 0.42), (0.75, 0.38), (1.14, 0.24), (1.26, 0.0)]
        outl = [(x, y) for x, y in so] + [(x, -y) for x, y in reversed(so[:-1])]
        outl = [(c.x + x, c.y + y + tw * max(0, x)) for x, y in outl]
        U.extrude_outline(bm, list(reversed(outl)), 0.0, 0.1, mi=2)
        box(bm, c + Vector((-0.56, -0.28, 0.0)), c + Vector((-0.1, 0.28, 0.16)), 2)
    ob = obj('boots', bm, [P['leather'], P['leather_light'], P['leather_sole']])
    return finish(ob, (-0.9, -1.1, 0.0), (0.9, 1.1, 1.4), metal_tone(7.0, 1.4), angle=46, ao_dist=1.0)


def p_coin(P):
    """A gold piece: a raised rim, a boss struck in the middle."""
    bm = bmesh.new()
    lathe(bm, [(0.0, 0.0), (0.4, 0.0), (0.4, 0.075), (0.34, 0.1), (0.26, 0.07), (0.1, 0.085), (0.0, 0.1)], segs=8, mi=0)
    ob = obj('coin', bm, [P['gold']])
    U.sharp(ob, 35)
    fit_box(ob, (-0.4, -0.4, 0.0), (0.4, 0.4, 0.1))
    U.paint(ob, lambda co, n, mn, poly: (lerp(0.82, 1.0, clamp(co.z / 0.1)),) * 3)
    return ob


def p_arrow(P):
    """Centred, flying toward +X: an ash shaft, a forged leaf head on a socket, three goose-feather vanes, a nock."""
    bm = bmesh.new()
    tube(bm, [(-2.0, 0, 0), (1.5, 0, 0)], [0.05, 0.05], segs=5, mi=0, cap_top=False, cap_bottom=True, twist0=Z.copy())
    # the head: a socket, then a flat leaf blade with a mid rib
    lathe(bm, [(0.05, 1.42), (0.075, 1.5), (0.06, 1.64)], segs=5, mi=1, axis='x')
    prof = [(0.2, 0.0), (0.0, 0.035), (-0.2, 0.0), (0.0, -0.035)]
    loft(bm, [ring((x, 0, 0), Y, Z, [(a * s, b * s) for a, b in prof]) for x, s in ((1.58, 0.35), (1.7, 1.0), (1.86, 0.7))] +
         [[Vector((2.03, 0, 0))]], 1, cap0=True, smooth_=False)
    for k in range(3):
        a = k / 3 * TAU
        d = Vector((0, math.cos(a), math.sin(a)))
        q = [Vector((-1.2, 0, 0)) + d * 0.05, Vector((-1.36, 0, 0)) + d * 0.24, Vector((-1.86, 0, 0)) + d * 0.3, Vector((-1.95, 0, 0)) + d * 0.05]
        face(bm, q, 2, smooth_=False)
    box(bm, (-2.05, -0.045, -0.045), (-1.97, 0.045, 0.045), 0)
    ob = obj('arrow', bm, [P['wood'], P['metal'], P['feather']])
    U.sharp(ob, 40)
    # (built to its box: the shaft stays on the axis it flies along)
    U.paint(ob, lambda co, n, mn, poly: (0.86 + 0.14 * clamp(n.z * 0.5 + 0.5),) * 3 if not mn.startswith('feather')
            else (lerp(0.7, 1.0, clamp(math.hypot(co.y, co.z) / 0.28)),) * 3)
    return ob


def crystal(bm, at, d, length, r, mi, sides=6, tail=0.25, phase=0.0):
    """A pointed ice crystal along d: a long tip, a short tail, flat faces."""
    d = Vector(d).normalized()
    u = d.orthogonal().normalized()
    w = d.cross(u)
    at = Vector(at)
    a = at - d * length * tail
    rings = [[a], ring(at - d * length * tail * 0.35, u, w, ngon(sides, r * 0.8, r * 0.8, phase)), ring(at + d * length * 0.12, u, w, ngon(sides, r, r, phase)),
             [at + d * length * (1 - tail)]]
    loft(bm, rings, mi, smooth_=False)


def p_frost_bolt(P):
    """Centred, flying toward +X: a long shard of ice, a brighter core showing at its point and its tail, splinters
    torn off behind it."""
    bm = bmesh.new()
    crystal(bm, (0.0, 0, 0), (1, 0, 0), 2.7, 0.42, 0, tail=0.3)
    crystal(bm, (0.25, 0, 0), (1, 0, 0), 2.9, 0.16, 1, tail=0.42, phase=0.5)
    rng = random.Random(5)
    for k in range(6):
        a = k / 6 * TAU + 0.3
        d = (1, math.cos(a) * 0.5, math.sin(a) * 0.5)
        crystal(bm, (-0.55 + rng.uniform(-0.25, 0.2), math.cos(a) * 0.2, math.sin(a) * 0.2), d, rng.uniform(0.8, 1.25), rng.uniform(0.09, 0.14), 0,
                sides=4, tail=0.35, phase=a)
    ob = obj('frost_bolt', bm, [P['frost'], P['frost_core']])
    fit_box(ob, (-1.52, -0.45, -0.48), (1.52, 0.52, 0.52))
    U.ensure_color(ob)
    return ob


def p_shadow_bolt(P):
    """Centred, flying toward +X: a dark heart with three ribbons of violet shadow wound round it, streaming back
    into a comet's tail."""
    bm = bmesh.new()
    tmp = bmesh.new()
    bmesh.ops.create_icosphere(tmp, subdivisions=2, radius=0.56)
    for v in tmp.verts:
        v.co += Vector((0.7, 0, 0))
    merge(bm, tmp, 1)
    for k in range(3):
        ph = k / 3 * TAU
        pts, rad = [], []
        for i in range(12):
            t = i / 11
            x = 1.38 - t * 3.0
            rr = (0.66 if t < 0.35 else lerp(0.66, 0.1, (t - 0.35) / 0.65)) * (0.55 + 0.45 * math.sin(min(1.0, t * 4.5) * math.pi / 2))
            a = ph + t * 5.2
            pts.append(Vector((x, math.cos(a) * rr, math.sin(a) * rr)))
            rad.append(0.26 * (1 - t) ** 0.8 + 0.035)
        tube(bm, pts, rad, segs=4, mi=0, cap_top=True, cap_bottom=True)
    ob = obj('shadow_bolt', bm, [P['shadow'], P['shadow_core']])
    U.smooth(ob)
    fit_box(ob, (-1.59, -0.8, -0.8), (1.59, 0.8, 0.8))
    U.ensure_color(ob)
    return ob


def p_gravestone(P):
    """A weathered headstone, its face and carved cross toward +X: a round-topped slab leaning back on a low plinth,
    a corner broken off, the cross standing proud in a sunk panel, moss on its head and at its foot, a grassed
    mound over the grave."""
    import env_rocks as R
    import env_trees as T
    import env_ground as G
    bm = bmesh.new()
    hw, hb, ht, th = 1.12, 2.2, 3.45, 0.3
    prof = [(-hw, 0.1)]
    for i in range(9):
        a = math.pi - i / 8 * math.pi
        prof.append((math.cos(a) * hw, hb + math.sin(a) * (ht - hb)))
    prof.append((hw, 0.1))
    # a corner knocked off
    prof[1] = (-hw * 0.98, hb - 0.1)
    prof[2] = (-hw * 0.72, hb + (ht - hb) * 0.3)
    prof = prof[::-1]          # (counter-clockwise seen from +X, where the face looks)
    # the slab, its edges chamfered: front ring, chamfer rings, back ring (travel along +X)
    rs = []
    for x, inset in ((-th, 0.08), (-th + 0.07, 0.0), (th - 0.07, 0.0), (th, 0.08)):
        rs.append([Vector((x, y * (1 - inset / hw), 0.1 + (z - 0.1) * (1 - inset / ht))) for y, z in prof])
    loft(bm, rs, 0, cap0=True, cap1=True, smooth_=False)
    # the sunk panel is drawn as a darker field with the cross proud of it
    panel = [(th + 0.005, y * 0.74, 0.55 + (z - 0.1) * 0.78) for y, z in prof]
    face(bm, [Vector(p) for p in panel], 2, smooth_=False)
    box(bm, (th, -0.11, 0.9), (th + 0.07, 0.11, 2.75), 0)
    box(bm, (th, -0.5, 2.0), (th + 0.07, 0.5, 2.22), 0)
    # the plinth
    U.extrude_outline(bm, [(-0.52, -1.32), (0.52, -1.32), (0.52, 1.32), (-0.52, 1.32)], -0.02, 0.26, mi=0, bevel=0.06)
    for v in bm.verts:
        v.co += Vector((fbm(v.co * 1.1, 2, 61) * 0.05, fbm(v.co * 1.1, 2, 62) * 0.05, 0))
        if v.co.z > 0.3:
            v.co.x -= (v.co.z - 0.3) * 0.07
    ob = obj('gravestone', bm, [P['stone'], P['moss'], P['stone_dark']])
    U.sharp(ob, 35)
    R._paint(ob, R.stone_paint(61.0, 3.5, streak=1.0))
    U.ao([ob], strength=0.5, dist=1.5, samples=16)
    # moss, and the mound over the grave with a little grass on it
    mound = bmesh.new()
    lathe(mound, [(1.0, -0.3), (0.92, 0.25), (0.6, 0.8), (0.0, 1.0)], segs=8)
    for v in mound.verts:
        k = 1 + 0.15 * n3(v.co * 1.5, 63)
        v.co = Vector((1.25 + v.co.x * 0.95 * k, v.co.y * 1.05 * k, v.co.z * 0.26))
    mo = U.new_obj('mound', mound, [P['moss']])
    U.smooth(mo)
    cu = U.join([R.cushions(ob, {'moss': P['moss']}, 61.0, 3, (0.22, 0.4), zmin=2.9, spread=(0.2, 0.9), at=(-0.1, 0.0)),
                 R.cushions(ob, {'moss': P['moss']}, 62.0, 3, (0.16, 0.26), zmin=0.2, spread=(0.05, 1.1), at=(-0.44, 0.0))], 'gmoss')
    for o in (mo, cu):
        U.smooth(o)
        U.paint(o, lambda co, n, mn, poly: tuple(v * (0.72 + 0.28 * clamp(n.z)) * (0.9 + 0.14 * fbm(co * 1.5, 2, 64)) for v in (1.0, 1.0, 0.86)))
    fol = T.Foliage()
    rng = random.Random(65)
    G.blades(fol, rng, Vector((1.3, 0.3, 0.2)), 6, 0.5, 0.7, 0.12, mi=0, href=0.9)
    G.blades(fol, rng, Vector((0.9, -0.7, 0.14)), 5, 0.4, 0.55, 0.12, mi=0, href=0.9)
    go = fol.obj('gr', [P['grass']])
    ob = U.join([ob, mo, cu, go], 'gravestone')
    T.apply_nrm(ob)
    fit_box(ob, (-1.55, -1.46, 0.0), (1.55, 1.46, 3.6))
    return ob


ORDER = ['sword', 'axe', 'helm', 'shield', 'chest', 'staff', 'boots', 'coin', 'arrow', 'frost_bolt', 'shadow_bolt', 'gravestone']


def build(only=None):
    P = materials()
    makers = dict(sword=p_sword, axe=p_axe, helm=p_helm, shield=p_shield, chest=p_chest, staff=p_staff, boots=p_boots, coin=p_coin,
                  arrow=p_arrow, frost_bolt=p_frost_bolt, shadow_bolt=p_shadow_bolt, gravestone=p_gravestone)
    objs = []
    for name in ORDER:
        if only and name not in only:
            continue
        ob = makers[name](P)
        ob.name = name
        ob.data.name = name
        U.clamp_colors(ob, 0.4, 1.0)
        objs.append(ob)
    return objs


def preview(objs, out):
    os.makedirs(out, exist_ok=True)
    CR.preview_vertex_colors(objs)
    CR.studio(sun_dir=(-0.6, -0.5, 0.62))
    rows = [('props_a', ['sword', 'axe', 'staff', 'arrow']), ('props_b', ['helm', 'shield', 'chest', 'boots', 'coin']),
            ('props_c', ['frost_bolt', 'shadow_bolt', 'gravestone'])]
    for tag, names in rows:
        sel = [o for o in objs if o.name in names]
        if not sel:
            continue
        for o in objs:
            o.hide_render = o not in sel
            o.location = (0, 300, 0)
        # (long things are stacked front to back, the rest stand in a row)
        stack = tag == 'props_a'
        x = y = 0.0
        top = 0.0
        for o in sorted(sel, key=lambda o: names.index(o.name)):
            d = U.dims(o)
            lo, hi = U.bounds(o)
            if stack:
                o.location = (0, y, -lo.z)
                y += d.y + 0.5
            else:
                o.location = (x + d.x / 2, 0, -lo.z)
                x += d.x + 0.6
            top = max(top, d.z)
        if stack:
            mid, width = (0, (y - 0.5) / 2 - 0.8, 0.2), max(6.0, y)
        else:
            mid, width = ((x - 0.6) / 2, 0, top * 0.4), x
        d = width * 1.25 * 70 / 36
        CR.shoot(os.path.join(out, tag + '_game.png'), target=mid, dist=d, yaw=-90, pitch=52, lens=70, size=(1600, 900))
        CR.shoot(os.path.join(out, tag + '_low.png'), target=mid, dist=d, yaw=-70, pitch=20, lens=70, size=(1600, 900))


def main():
    a = U.args()
    only = a[a.index('only') + 1].split(',') if 'only' in a else None
    U.reset_scene()
    objs = build(only)
    U.report(objs)
    if not only:
        CR.export_glb(OUT, objs)
        U.patch_glb(OUT, {})
        print('WROTE', OUT, os.path.getsize(OUT), 'bytes')
    if 'preview' in a:
        preview(objs, a[a.index('preview') + 1])


if __name__ == '__main__':
    main()
