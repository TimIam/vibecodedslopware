# The other heads in the real look: cyclops, croc, turtle, bird, Booper. Same names, mouth tips and bones as blender/boss_parts/heads_horns.py.
#
# Each is the beast's own skull with another face. The skull is not a ball with a muzzle stuck on: the head's surface
# is sculpted again from the BODY's own field (kit.sculpt(base='body')): the default snout is cut away and the new
# face is blended in, so brow, cheek and muzzle are one surface. Behind CUT the faces are the body's own (they share
# the neck seam's edges with the core, as the default head does); ahead of it they are the new surface, which lies
# on the old one there. Beaks are horn sheaths of their own over that face, upper on `head`, lower on `jaw`.

import math
import random

from mathutils import Vector
from mathutils.bvhtree import BVHTree

from . import kit as K
from . import body as BODY
from .kit import V, lerp, smooth01, tint, fbm, noise3, MID, Ell, Cone, chain, Box, ivory

CUT = 9.8
LO, HI = (9.2, 0, 6.0), (25.4, 5.9, 16.6)


def jaw_w(co):
    k = smooth01(10.7, 12.4, co.x)
    return {'jaw': k, 'head': 1 - k}


def skull_back(B):
    """The body's own skull faces behind CUT (no cap: the new face closes it)."""
    T = K.T
    T.body_patch([f for f in T.REGION['head'] if T.centroid(f).x < CUT])


def face(name, edit, tris, mat_of, color, fur, hi=HI, side=None):
    """The new face: sculpted from the body's field by edit(g), added ahead of CUT. mat_of(c, n) -> the material of
    a face (centroid, normal); color(p, n, mat) and fur(p, n) per vertex. side(p): the mesh is first cut along its
    zero, so a material can end on a clean line. Returns a BVH of the face (to seat eyes on)."""
    T = K.T
    P, F, N = K.sculpt(name, LO, hi, None, edit, tris, smooth=2, base='body')
    F = [f for f in F if (P[f[0]][0] + P[f[1]][0] + P[f[2]][0]) / 3 > CUT - 0.1]
    if side is not None:
        P, N, FA, FB, _ = K.split(P, F, N, side)
        F = FA + FB
    groups = {}
    for f in F:
        c = (P[f[0]] + P[f[1]] + P[f[2]]) / 3
        n = N[f[0]] + N[f[1]] + N[f[2]]
        groups.setdefault(mat_of(Vector(c), Vector(n).normalized()), []).append(f)
    for m, fs in groups.items():
        K.add_mesh(P, fs, N, m, T.body_w, lambda p, n, m=m: color(p, n, m),
                   fur=fur if m in T.FURRED else (0.0, 0.0), spots=m == 'fur')
    return BVHTree.FromPolygons([Vector(p) for p in P], F)


def seat(bvh, at, look, R, sink=0.3):
    """An eye's centre: under the surface where the ray from outside along -look through `at` lands."""
    look = Vector(look).normalized()
    h = bvh.ray_cast(Vector(at) + look * 5, -look, 10)
    return (h[0] - look * R * sink * 2) if h[0] is not None else Vector(at)


def off_with_the_snout(g, c=(16.2, 0, 10.3), r=(4.2, 3.2, 2.9), k=0.4):
    g.cut(Ell(c, r), k)


def fill_orbits(g):
    """No hollow where the default eye sat."""
    g.add(Ell((13.0, 2.0, 12.1), (0.95, 0.75, 0.7)), 0.35)


def roof(c, n, hw=2.2, x0=12.2):
    return n.z < -0.55 and c.x > x0 and c.z < 9.8 and abs(c.y) < hw


def brows(B, E, sy, L=1.6):
    for dx, dy, l in ((0.0, -0.5, L - 0.1), (-0.25, 0.25, L + 0.1)):
        B.clump(E + V(-0.15 + dx, dy * sy, 0.62), V(-0.25, 0.9 * sy, 0.35), l, 0.8, (B.GRAV * 0.5 + B.BACK * 0.6).normalized(),
                B.HEAD, shade=0.8, curl=0.5, nrm=V(0.3, 0, 1), thick=0.7)


def ruffs(B):
    """Two hanks behind each jowl (B.cheek_ruffs has three)."""
    for sy in (1, -1):
        for (x, y, z, L, W) in ((9.7, 3.05, 10.9, 3.2, 1.8), (10.0, 2.8, 9.1, 3.6, 1.8)):
            B.clump(V(x, y * sy, z), V(-0.5, 0.75 * sy, -0.55), L, W, (B.GRAV + B.BACK * 0.35).normalized(),
                    B.norm_w({'head': 0.6, 'neck': 0.4}), shade=0.9, nrm=V(0, sy, 0), thick=0.72, curl=0.4)


def tongue(B, c, r):
    v, f = K.T.uv_sphere(c, r, 8, 5)
    B.add(v, f, 'tongue', {'jaw': 1},
          lambda i, co: (lambda k: (k, k * 0.95, k * 0.95))(lerp(0.72, 1.0, smooth01(c[0] - r[0], c[0] + r[0], co.x))))


# ------------------------------------------------------------------------------------------------ croc

def _croc_upper(g):
    off_with_the_snout(g)
    fill_orbits(g)
    # the snout: long, low and flat, pinched behind its end
    g.add(chain([(12.0, 0, 10.6), (15.8, 0, 10.6), (19.5, 0, 10.6), (21.75, 0, 10.6)], [2.5, 1.95, 1.45, 1.55],
                scale=(1, 1, 0.52)), 0.55)
    g.add(Ell((12.1, 1.75, 10.7), (1.9, 1.25, 1.45)), 0.6)                    # the jaw muscle's bulge at its root
    g.add(Ell((12.7, 0, 11.95), (2.3, 1.7, 0.95), (0, 13, 0)), 0.6)           # the table between the eyes, down to it
    g.add(Ell((21.45, 0, 11.2), (1.0, 1.05, 0.5)), 0.25)                      # the boss the nostrils sit on
    g.add(Ell((14.4, 0.95, 11.5), (2.5, 0.3, 0.3), (0, 5, -9)), 0.22)         # a ridge from each eye down the snout
    g.add(Ell((11.75, 2.2, 13.35), (1.3, 0.95, 0.95), (0, 0, 14)), 0.3)       # the eye turrets
    g.add(Ell((10.6, 2.6, 13.3), (1.2, 0.6, 0.5), (0, 0, 10)), 0.3)           # and the horn of bone behind each
    for x, y, r in ((14.2, 2.02, 0.85), (17.2, 1.72, 0.8), (21.0, 1.35, 0.7)):     # the lip swells over the big teeth
        g.add(Ell((x, y, 9.95), (r, 0.36, 0.45)), 0.2)
    g.cut(Ell((19.95, 1.95, 10.3), (0.75, 0.55, 1.3)), 0.3)                   # the notch for the lower tusk
    g.cut(Box((18.6, 0, 8.4), (6.6, 4.0, 1.15), 0.08), 0.05)                  # flat underneath
    g.cut(Ell((16.6, 0, 9.5), (4.9, 1.1, 0.42)), 0.1)                         # the palate
    g.cut(Ell((21.72, 0.45, 11.62), (0.3, 0.2, 0.2), (0, 0, 20)), 0.05)       # nostrils
    g.cut(Ell((12.4, 2.75, 13.4), (0.6, 0.5, 0.42), (0, 0, 35)), 0.15)        # orbits, looking out and up


def _croc_lower(g):
    g.add(chain([(11.3, 0, 8.85), (15.5, 0, 8.85), (19.4, 0, 8.85), (21.5, 0, 8.85)], [2.25, 1.75, 1.3, 1.3],
                scale=(1, 1, 0.5)), 0.0)
    g.add(Ell((11.9, 1.55, 8.75), (1.8, 0.95, 1.0)), 0.45)                    # the angle of the jaw
    g.add(Ell((15.3, 0, 8.25), (3.4, 1.2, 0.5)), 0.5)                         # the throat's soft underside
    for x, y, r in ((15.7, 1.72, 0.7), (19.9, 1.3, 0.62)):
        g.add(Ell((x, y, 9.3), (r, 0.3, 0.32)), 0.18)
    g.ceil(9.44)
    g.cut(Ell((15.6, 0, 9.5), (4.0, 0.95, 0.3)), 0.1)                         # the tongue's bed


def _scales(p, size=1.5, seed=2):
    e, rid = K.cells(p, size, seed)
    return lerp(0.7, 1.0, smooth01(0.015, 0.11, e)) * lerp(0.92, 1.08, rid)


def head_croc(B):
    """A crocodile's snout grown out of the beast's skull: long, low and flat, pinched behind its end, the lips
    swelling over the big teeth, eyes in turrets on top of the head, keeled scutes down the snout. The fur thins to
    bare scaled hide on the snout (it stays `fur`, so it takes the coat's colour as the 2D snout does)."""
    T = K.T
    skull_back(B)
    bare = lambda p: smooth01(11.4, 13.6, p.x - max(0.0, p.z - 12.2) * 1.2)      # noqa: E731

    def color(p, n, m):
        if m == 'mouth':
            return (0.6, 0.52, 0.52)
        b = bare(p)
        c = K.coat(p, n, lerp(1.0, 1.08, b))
        c *= lerp(1.0, _scales(p), b)
        c *= lerp(1.0, 0.72, b * smooth01(10.3, 9.6, p.z))                          # the lip line
        c *= lerp(1.0, 0.5, smooth01(0.42, 0.2, (p - V(21.72, 0.45 * (1 if p.y > 0 else -1), 11.62)).length))
        return tint(c)

    def fur(p, n):
        u, v = K.fur_uv_body(p, n)
        return (u * (1 - bare(p)), v)
    bvh = face('croc_up', _croc_upper, 2100, lambda c, n: 'mouth' if roof(c, n) else 'fur', color, fur)
    # keeled scutes: two rows down the snout, a few on the table between the eyes
    rng = random.Random(8)
    for j in range(9):
        x = 13.3 + j * 0.92
        for y0 in ((0.5, 1.35) if j < 7 else (0.45,)):
            for sy in (1, -1):
                y = (y0 + 0.12 * (j % 2)) * sy * lerp(1.0, 0.72, j / 8)
                h = bvh.ray_cast(V(x + (0.45 if y0 > 1 else 0), y, 20), V(0, 0, -1))
                if h[0] is None or h[1].z < 0.5:
                    continue
                K.scute(h[0], h[1], V(1, 0.1 * sy, 0), 0.95, 0.62, 0.17, 'fur', B.HEAD, MID * rng.uniform(1.0, 1.14))
    # the lower jaw
    P, F, N = K.sculpt('croc_low', (10.0, 0, 7.2), (22.9, 2.8, 9.8), 0.07, _croc_lower, 650)
    inside = lambda c: c[2] > 9.3 and abs(c[1]) < 1.1 and 11.5 < c[0] < 19.8       # noqa: E731
    K.add_mesh(P, F, N, 'fur', jaw_w,
               lambda p, n: tint(K.coat(p, n, 1.12) * _scales(p) * lerp(0.74, 1.0, smooth01(9.4, 9.0, p.z))),
               fur=(0.0, 0.5), spots=False, keep=lambda c: not inside(c))
    K.add_mesh(P, F, N, 'mouth', jaw_w, (0.62, 0.55, 0.55), keep=inside)
    tongue(B, (15.6, 0, 9.33), (3.9, 0.76, 0.2))
    # teeth: the upper ones outside the lower jaw, the lower ones between them; the fourth lower tooth is the tusk
    rng = random.Random(4)

    def hw_up(x):
        return lerp(2.25, 1.42, smooth01(12.5, 19.5, x)) + 0.14 * math.exp(-((x - 21.0) / 0.8) ** 2) + \
            0.12 * (math.exp(-((x - 14.2) / 0.8) ** 2) + math.exp(-((x - 17.2) / 0.8) ** 2))
    for sy in (1, -1):
        for j in range(13):
            x = 13.2 + j * 0.66 + rng.uniform(-0.06, 0.06)
            if 19.5 < x < 20.4:
                continue
            big = 1.0 + 0.6 * max(math.exp(-((x - 14.2) / 0.5) ** 2), math.exp(-((x - 17.2) / 0.5) ** 2),
                                  math.exp(-((x - 21.0) / 0.4) ** 2))
            y = (hw_up(x) - 0.2) * sy
            K.cone_tooth((x, y, 9.7), (x + 0.08, y * 1.04, 9.7 - 0.62 * big), 0.22 * big ** 0.6, T.HEAD, 3)
        for j in range(11):
            x = 13.55 + j * 0.68 + rng.uniform(-0.06, 0.06)
            big = 1.0 + 0.5 * math.exp(-((x - 15.7) / 0.5) ** 2) + 1.1 * math.exp(-((x - 19.95) / 0.35) ** 2)
            y = (hw_up(x) - 0.52) * sy
            if big > 1.6:
                y = (hw_up(x) - 0.12) * sy
            K.cone_tooth((x, y, 9.3), (x + 0.06, y * 1.03, 9.3 + 0.58 * big), 0.2 * big ** 0.6, {'jaw': 1}, 3)
        for y in (0.25, 0.75):                                   # the front teeth round the end of the snout
            K.cone_tooth((22.55, y * sy, 9.75), (22.75, y * sy, 9.2), 0.18, T.HEAD, 3)
            K.cone_tooth((22.2, (y - 0.1) * sy, 9.3), (22.35, (y - 0.1) * sy, 9.85), 0.16, {'jaw': 1}, 3)
        look = (0.42, 0.78 * sy, 0.46)
        E = seat(bvh, (12.3, 2.7 * sy, 13.5), look, BODY.EYE_R * 1.05)
        K.eye(E, sy, BODY.EYE_R * 1.05, look=look, slit=True, pupil=0.4, open_up=15, open_low=17, slant=-8)
        B.clump(E + V(-0.9, 0.0, 0.25), V(-0.7, 0.55 * sy, 0.45), 1.8, 0.9, (B.GRAV * 0.5 + B.BACK * 0.6).normalized(),
                B.HEAD, shade=0.82, curl=0.5, nrm=V(0, 0, 1), thick=0.7)
    B.ears()
    ruffs(B)
    return {'mouth': (22.2, 0, 9.6)}


# ------------------------------------------------------------------------------------------------ beaks

def _beak_face(g, c, r):
    """The face a beak sits on: the snout gone, a blunt furred muzzle in its place, flat underneath."""
    off_with_the_snout(g)
    fill_orbits(g)
    g.add(Ell(c, r), 0.6)
    g.cut(Box((18.6, 0, 8.4), (6.6, 4.0, 1.15), 0.08), 0.1)
    g.cut(Ell((13.6, 0, 9.5), (1.9, 1.3, 0.5)), 0.15)


def _beak_face_color(root_x):
    def color(p, n, m):
        if m == 'mouth':
            return (0.6, 0.5, 0.5)
        c = K.coat(p, n)
        c *= lerp(1.0, 0.7, smooth01(root_x - 1.2, root_x + 0.6, p.x))       # dark skin where the beak leaves it
        return tint(c)

    def fur(p, n):
        u, v = K.fur_uv_body(p, n)
        return (u * lerp(1.0, 0.25, smooth01(root_x - 2.0, root_x, p.x)), v)
    return color, fur


def _sheath(B, name, lo, hi, edit, tris, mat, w, color, inside, vox=0.065):
    """A horn sheath (half a beak): the outside is `mat`, what inside(c, n) picks is the mouth."""
    P, F, N = K.sculpt(name, lo, hi, vox, edit, tris)
    ins = lambda c: inside(c)       # noqa: E731
    K.add_mesh(P, F, N, mat, w, color, keep=lambda c: not ins(c))
    K.add_mesh(P, F, N, 'mouth', w, (0.6, 0.5, 0.5), keep=ins)


def _round_eye(B, bvh, at, look, sy, R, shade=0.34):
    E = seat(bvh, at, look, R)
    K.eye(E, sy, R, look=look, iris=shade, pupil=0.5, open_up=34, open_low=34, wide=46, slant=0, rim=0.3)
    return E


# ---- turtle

def _turtle_face(g):
    _beak_face(g, (13.2, 0, 10.7), (2.7, 2.55, 1.9))


def _turtle_upper(g):
    g.add(Ell((14.7, 0, 10.85), (4.3, 3.12, 1.95)), 0.0)                      # the shield over the face
    g.add(Ell((17.5, 0, 10.3), (2.7, 1.8, 1.4), (0, 18, 0)), 0.5)             # drawn down to the hook
    g.add(chain([(18.5, 0, 10.0), (19.85, 0, 9.35), (20.5, 0, 8.15)], [1.0, 0.66, 0.14]), 0.3)
    g.add(Ell((15.7, 0, 12.45), (3.3, 0.42, 0.4), (0, 13, 0)), 0.25)          # the ridge down its middle
    g.add(Ell((12.6, 2.2, 10.3), (1.8, 1.0, 0.9), (0, 0, 8)), 0.4)            # the edge thickens back along the cheek
    g.cut(Box((14.3, 0, 8.37), (5.1, 4.2, 1.18), 0.05), 0.04)                 # the cutting edge
    g.cut(Ell((18.95, 0, 9.5), (0.62, 2.4, 0.42)), 0.15)                      # the notch behind the hook
    g.cut(Ell((14.6, 0, 9.75), (4.0, 2.35, 1.05)), 0.12)                      # hollow inside
    g.cut(Ell((18.5, 0.42, 11.42), (0.26, 0.17, 0.2), (0, 20, 0)), 0.05)      # nostrils
    g.cut(Ell((11.0, 0, 11.2), (1.6, 5.0, 3.0)), 0.25)                        # its back edge, round the face


def _turtle_lower(g):
    g.add(Ell((14.2, 0, 9.36), (4.25, 2.78, 1.55)), 0.0)
    g.add(Ell((17.9, 0, 9.3), (1.0, 0.8, 0.5)), 0.4)                          # the chin's upturned point
    g.ceil(9.46)
    g.cut(Ell((14.4, 0, 9.6), (3.7, 2.1, 0.62)), 0.1)
    g.cut(Ell((10.6, 0, 9.0), (1.4, 5.0, 2.0)), 0.2)


def _horn_bands(p, n, tip, tip_from, tip_to, seed=3):
    """A beak's own marks: growth bands that follow its edge, a darker worn tip, streaks, a pale chipped edge."""
    d = (Vector(p) - Vector(tip)).length
    k = 0.84 + 0.16 * math.sin(d * 5.2 + 1.5 * noise3(p, 0.6, seed))
    k *= lerp(0.86, 1.06, fbm((p[0] * 0.25, p[1], p[2]), 1.3, seed))
    k *= lerp(0.46, 1.0, smooth01(tip_from, tip_to, d))
    return k


def head_turtle(B):
    """A snapping turtle's beak over the beast's face: a broad grey horn shield as wide as the skull, a ridge down
    its middle, hooked at the tip with a notch behind the hook, the gape running back along the cheeks; round dark
    eyes out on the sides."""
    T = K.T
    B.mat('beak', '#a9aea8')
    skull_back(B)
    color, fur = _beak_face_color(12.6)
    bvh = face('turtle_face', _turtle_face, 1500, lambda c, n: 'mouth' if roof(c, n, 2.6) else 'fur', color, fur)
    tip = (20.5, 0, 8.15)

    def bcol(p, n):
        k = _horn_bands(p, n, tip, 1.2, 4.2)
        k *= lerp(0.72, 1.0, smooth01(9.55, 10.1, p.z)) if p.x < 19 else 1.0       # stained along the cutting edge
        k *= lerp(0.7, 1.0, smooth01(11.0, 12.6, p.x))                             # and where it leaves the fur
        k *= lerp(1.0, 0.45, smooth01(0.4, 0.2, (p - V(18.5, 0.42 * (1 if p.y > 0 else -1), 11.42)).length))
        return (k, k, k * 0.97)
    _sheath(B, 'turtle_up', (10.2, 0, 7.4), (21.2, 3.5, 13.3), _turtle_upper, 1250, 'beak', B.HEAD, bcol,
            lambda c: c[2] < 10.6 and abs(c[1]) < 2.5 and c[0] < 18.3 and
            ((c[0] - 14.6) / 4.0) ** 2 + (c[1] / 2.4) ** 2 + ((c[2] - 9.75) / 1.1) ** 2 < 1.0)
    _sheath(B, 'turtle_low', (9.8, 0, 7.3), (19.4, 3.2, 10.0), _turtle_lower, 700, 'beak', jaw_w,
            lambda p, n: (lambda k: (k, k, k * 0.97))(_horn_bands(p, n, (18.6, 0, 9.4), 0.8, 3.6, 5)
                                                       * lerp(0.6, 1.0, smooth01(7.7, 8.8, p.z))),
            lambda c: c[2] > 9.0 and ((c[0] - 14.4) / 3.75) ** 2 + (c[1] / 2.15) ** 2 < 1.0)
    tongue(B, (14.4, 0, 9.2), (2.9, 1.5, 0.24))
    for sy in (1, -1):
        look = (0.5, 0.86 * sy, 0.08)
        E = _round_eye(B, bvh, (12.2, 2.9 * sy, 12.25), look, sy, BODY.EYE_R * 1.2)
        brows(B, E + V(0, 0, 0.25), sy, 1.9)
    B.ears()
    ruffs(B)
    for dy, L in ((0.5, 2.6), (-0.6, 2.9)):                          # a small forelock
        B.clump(V(9.6, dy, 14.3), V(0.9, dy * 0.3, 0.3), L, 1.3, (B.GRAV + V(0.6, dy * 0.2, 0)).normalized(), B.HEAD,
                shade=0.95, curl=0.5, nrm=V(0.3, 0, 1), thick=0.8)
    return {'mouth': (19.8, 0, 9.2)}


# ---- bird

def _bird_face(g):
    _beak_face(g, (13.0, 0, 10.75), (2.4, 2.1, 1.75))


def _bird_upper(g):
    g.add(chain([(12.0, 0, 9.6), (16.8, 0, 9.6), (21.4, 0, 9.6), (24.2, 0, 9.6)], [2.25, 1.62, 0.92, 0.2],
                scale=(1, 1, 1.12)), 0.0)
    g.add(chain([(12.4, 0, 11.75), (18.0, 0, 10.95), (23.4, 0, 9.85)], [0.6, 0.45, 0.14]), 0.4)      # the culmen
    g.add(Cone((23.6, 0, 9.75), (24.62, 0, 9.42), 0.3, 0.05), 0.15)                                   # a touch of hook
    g.add(Ell((12.9, 0, 11.6), (1.3, 1.5, 0.9)), 0.5)                         # the swelling at its root (the cere)
    g.cut(Box((17.0, 0, 8.4), (8.0, 4.0, 1.2), 0.04), 0.03)
    g.cut(Ell((16.2, 0, 9.55), (5.6, 1.25, 0.6)), 0.1)
    g.cut(Ell((15.0, 1.25, 10.95), (1.2, 0.2, 0.15), (0, 7, -7)), 0.08)         # the groove the nostril lies in
    g.cut(Ell((14.5, 1.4, 11.02), (0.42, 0.24, 0.11), (0, 7, -7)), 0.03)
    g.cut(Ell((11.0, 0, 11.0), (1.5, 5.0, 3.2)), 0.25)


def _bird_lower(g):
    g.add(chain([(11.6, 0, 9.46), (16.5, 0, 9.46), (20.8, 0, 9.46), (23.3, 0, 9.46)], [1.95, 1.4, 0.8, 0.12],
                scale=(1, 1, 0.6)), 0.0)
    g.add(Ell((19.0, 0, 8.95), (2.2, 0.55, 0.4)), 0.4)                        # the keel under it
    g.ceil(9.46)
    g.cut(Ell((15.5, 0, 9.55), (5.0, 1.05, 0.4)), 0.08)
    g.cut(Ell((10.6, 0, 9.0), (1.4, 5.0, 2.0)), 0.2)


def head_bird(B):
    """A big wading bird's bill on the beast's face: long, straight, pointed, a ridge along the top, a groove with the
    nostril each side, the least hook at the tip; ochre horn going dark at the point. Round dark eyes; a crest."""
    T = K.T
    B.mat('beak_yellow', '#f5c531')
    skull_back(B)
    color, fur = _beak_face_color(12.4)
    bvh = face('bird_face', _bird_face, 1500, lambda c, n: 'mouth' if roof(c, n, 2.0) else 'fur', color, fur)
    tip = (24.6, 0, 9.42)

    def bcol(p, n, tipc=(0.62, 0.36, 0.2)):
        k = lerp(0.84, 1.04, fbm((p[0] * 0.18, p[1] * 1.2, p[2] * 1.2), 1.5, 4))        # streaks along it
        k *= lerp(0.7, 1.0, smooth01(9.5, 9.95, p.z))                                   # the dark cutting edge
        k *= lerp(0.6, 1.0, smooth01(11.2, 13.4, p.x))
        k *= lerp(1.0, 0.5, smooth01(0.5, 0.25, (p - V(14.7, 1.35 * (1 if p.y > 0 else -1), 11.0)).length))
        t = smooth01(8.0, 3.0, (p - Vector(tip)).length)
        return tuple(k * lerp(1.0, c, t) for c in tipc)
    _sheath(B, 'bird_up', (10.2, 0, 8.6), (25.0, 2.6, 12.8), _bird_upper, 1100, 'beak_yellow', B.HEAD, bcol,
            lambda c: c[2] < 10.2 and ((c[0] - 16.2) / 5.6) ** 2 + (c[1] / 1.25) ** 2 + ((c[2] - 9.55) / 0.62) ** 2 < 1.0)
    _sheath(B, 'bird_low', (9.8, 0, 8.0), (23.8, 2.3, 9.9), _bird_lower, 600, 'beak_yellow', jaw_w,
            lambda p, n: tuple(c * lerp(0.62, 1.0, smooth01(8.5, 9.2, p.z)) for c in bcol(p, n)),
            lambda c: c[2] > 9.1 and ((c[0] - 15.5) / 5.0) ** 2 + (c[1] / 1.05) ** 2 < 1.0)
    tongue(B, (15.0, 0, 9.3), (3.6, 0.7, 0.2))
    for sy in (1, -1):
        look = (0.5, 0.86 * sy, 0.1)
        E = _round_eye(B, bvh, (12.2, 2.8 * sy, 12.35), look, sy, BODY.EYE_R * 1.15)
        brows(B, E + V(0, 0, 0.2), sy, 1.5)
    B.ears()
    ruffs(B)
    rng = random.Random(6)
    for dx, dy, L in ((0.6, 0.0, 4.6), (0.0, 0.8, 4.0), (0.0, -0.8, 4.0), (-0.7, 0.35, 3.4), (-0.7, -0.35, 3.4)):   # the crest
        B.clump(V(9.3 + dx, dy, 14.1), V(-0.55, dy * 0.25, 1), L, 1.3, (B.BACK * 1.0 + B.GRAV * 0.25).normalized(), B.HEAD,
                shade=rng.uniform(0.9, 1.0), curl=0.55, nrm=V(1, 0, 0.2), thick=0.8)
    return {'mouth': (23.9, 0, 9.5)}


# ------------------------------------------------------------------------------------------------ Booper

def _booper_upper(g):
    off_with_the_snout(g)
    g.add(Ell((15.25, 0, 10.35), (3.3, 3.4, 2.25)), 0.75)                     # the muzzle: broad, deep, blunt
    g.add(Ell((13.2, 0, 11.6), (2.2, 1.6, 0.9), (0, 12, 0)), 0.6)             # up to the forehead
    g.add(Ell((17.55, 1.45, 11.35), (0.95, 0.95, 0.7)), 0.35)                 # the wings of the nostrils
    g.add(Ell((16.9, 0, 9.85), (1.6, 3.0, 0.5)), 0.35)                        # the upper lip's roll
    g.cut(Box((18.6, 0, 8.37), (6.6, 4.4, 1.15), 0.2), 0.2)
    g.cut(Ell((15.0, 0, 9.5), (3.1, 2.6, 0.55)), 0.15)                        # the palate
    g.cut(Ell((18.0, 1.5, 11.42), (0.55, 0.5, 0.36), (-25, -30, 0)), 0.12)    # nostrils: deep commas
    g.cut(Ell((17.5, 2.15, 11.15), (0.6, 0.28, 0.2), (0, -20, 55)), 0.08)
    g.cut(Ell((18.75, 0, 10.35), (0.4, 0.09, 0.9)), 0.08)                     # the groove down the middle of the lip


def _booper_lower(g):
    g.add(Ell((14.6, 0, 8.95), (3.05, 3.0, 1.25)), 0.0)
    g.add(Ell((16.6, 0, 9.2), (1.25, 2.7, 0.45)), 0.3)                        # the lower lip
    g.ceil(9.5)
    g.cut(Ell((14.6, 0, 9.6), (2.6, 2.3, 0.5)), 0.12)
    g.cut(Ell((10.4, 0, 9.0), (1.4, 5.0, 2.0)), 0.2)


def _pad(p, n):
    """The muzzle pad's own shade: pink, mottled grey-brown as a cow's is, dark in the nostrils and the groove."""
    k = lerp(0.78, 1.04, fbm(p, 0.9, 6))
    k *= lerp(0.7, 1.0, smooth01(0.34, 0.5, noise3(p, 0.7, 9)))                # pigment blotches
    k *= lerp(0.74, 1.0, smooth01(9.5, 10.4, p[2]))
    sy = 1 if p[1] > 0 else -1
    k *= lerp(0.42, 1.0, smooth01(0.3, 0.75, (Vector(p) - V(17.95, 1.5 * sy, 11.4)).length))
    k *= lerp(0.6, 1.0, smooth01(0.05, 0.3, abs(p[1]))) if p[0] > 18.0 else 1.0
    return (k, k * 0.96, k * 0.96)


def head_booper(B):
    """The Booper: the beast's skull with a cow's muzzle: a broad, deep, blunt, bare pink pad wider than it is long,
    big comma nostrils with raised wings, a groove down the upper lip, a heavy lower lip on the jaw; whiskers under
    the chin. The default eyes."""
    T = K.T
    B.mat('muzzle', '#f3bcc2')
    skull_back(B)
    side = lambda p: (p[0] - 14.9) + 0.42 * (p[2] - 10.4) - 0.05 * p[1] * p[1] + 0.5 * (noise3(p, 0.8, 4) - 0.5)   # noqa: E731

    def mat_of(c, n):
        if roof(c, n, 2.9):
            return 'mouth'
        return 'muzzle' if side(c) > 0 else 'fur'

    def color(p, n, m):
        if m == 'mouth':
            return (0.6, 0.5, 0.5)
        if m == 'muzzle':
            k = lerp(0.72, 1.0, smooth01(0.0, 0.9, side(p)))                               # darker where the fur ends
            return tuple(c * k for c in _pad(p, n))
        c = K.coat(p, n) * lerp(1.0, 0.82, smooth01(-1.2, 0.0, side(p)))
        de = min((p - V(BODY.EYE[0], BODY.EYE[1] * s, BODY.EYE[2])).length for s in (1, -1))
        return tint(c * lerp(0.7, 1.0, smooth01(0.5, 1.15, de)))

    def fur(p, n):
        u, v = K.fur_uv_body(p, n)
        return (min(u, 0.5) * lerp(1.0, 0.1, smooth01(-2.2, -0.1, side(p))), v)
    face("booper_up", _booper_upper, 1900, mat_of, color, fur, side=side)
    P, F, N = K.sculpt("booper_low", (9.8, 0, 7.4), (18.2, 3.4, 9.9), 0.07, _booper_lower, 520)
    side2 = lambda p: (p[0] - 13.6) + 0.5 * (p[2] - 8.6)           # noqa: E731
    P, N, FA, FB, _ = K.split(P, F, N, side2)
    inside = lambda c: c[2] > 9.1 and ((c[0] - 14.6) / 2.6) ** 2 + (c[1] / 2.3) ** 2 < 1.0       # noqa: E731
    K.add_mesh(P, FA, N, 'muzzle', jaw_w, lambda p, n: tuple(c * lerp(0.6, 0.92, smooth01(8.0, 9.3, p.z)) for c in _pad(p, n)),
               keep=lambda c: not inside(c))
    K.add_mesh(P, FB, N, 'fur', jaw_w, lambda p, n: tint(K.coat(p, n, 0.95)), fur=lambda p, n: (0.16, 0.9), spots=False,
               keep=lambda c: not inside(c))
    K.add_mesh(P, FA + FB, N, 'mouth', jaw_w, (0.62, 0.52, 0.52), keep=inside)
    tongue(B, (14.6, 0, 9.3), (2.4, 1.7, 0.25))
    for sy in (1, -1):
        E = V(BODY.EYE[0], BODY.EYE[1] * sy, BODY.EYE[2])
        T.real_eye(E, sy)
        brows(B, E, sy)
    for (x, y, L) in ((14.2, 0.0, 2.4), (13.2, 0.9, 2.8), (13.2, -0.9, 2.8), (12.2, 0.0, 3.2)):       # chin whiskers
        B.clump(V(x, y, 8.2), V(-0.3, y * 0.25, -1), L, 1.25, (B.BACK * 0.8 + B.GRAV * 0.4).normalized(),
                jaw_w(V(x, y, 8.3)), shade=0.86, curl=0.3, nrm=V(1, 0, 0), thick=0.75)
    B.ears()
    for dy, L in ((0.0, 2.7), (0.95, 3.1), (-0.95, 3.1)):
        B.clump(V(9.5, dy, 14.3), V(0.9, dy * 0.22, 0.3), L, 1.45, (B.GRAV + V(0.6, dy * 0.2, 0)).normalized(), B.HEAD,
                shade=0.96, curl=0.5, nrm=V(0.3, 0, 1), thick=0.8)
    ruffs(B)
    return {'mouth': (18.6, 0, 9.3)}


# ------------------------------------------------------------------------------------------------ cyclops

def _cyclops_upper(g):
    fill_orbits(g)
    g.add(Ell((10.5, 0, 12.25), (3.2, 3.55, 3.1)), 0.6)                       # a higher, wider cranium
    g.add(Ell((12.75, 0, 13.55), (1.1, 2.1, 0.62), (0, 14, 0)), 0.4)          # one brow ridge, right across
    g.add(Ell((13.5, 0, 11.75), (0.9, 1.5, 0.5), (0, 8, 0)), 0.4)             # the lower rim of the orbit
    g.cut(Ell((13.75, 0, 12.6), (1.0, 1.25, 0.92)), 0.3)                      # the orbit: one, in the middle


def _default_jaw(g):
    g.add(chain([(11.2, 0, 8.72), (14.2, 0, 8.55), (16.3, 0, 8.55)], [1.55, 1.18, 0.95], scale=(1, 1.1, 0.78)), 0.0)
    g.add(Ell((16.6, 0, 8.48), (0.8, 1.0, 0.68)), 0.3)
    g.add(Ell((15.0, 1.02, 9.0), (2.3, 0.3, 0.3)), 0.2)
    g.add(Ell((16.95, 0, 9.0), (0.36, 0.85, 0.3)), 0.2)
    g.ceil(9.3)
    g.cut(Ell((14.5, 0, 9.42), (2.8, 0.78, 0.34)), 0.12)


def _default_nose(g):
    g.add(Ell((17.42, 0, 10.42), (0.95, 1.4, 0.92), (0, 14, 0)), 0.0)
    g.add(Ell((17.35, 0.92, 10.3), (0.72, 0.66, 0.66)), 0.22)
    g.add(Ell((17.5, 0, 9.75), (0.6, 0.5, 0.5)), 0.2)
    g.cut(Ell((17.98, 0.68, 10.4), (0.5, 0.34, 0.24), (20, 0, 25)), 0.06)
    g.cut(Ell((17.55, 1.36, 10.16), (0.5, 0.24, 0.14), (0, 0, 62)), 0.05)
    g.cut(Ell((18.25, 0, 9.85), (0.34, 0.07, 0.6)), 0.05)


def head_cyclops(B):
    """The default head with ONE big eye: a higher, wider, domed cranium, a single orbit in the middle of the brow
    under one heavy ridge, the default snout, jaw, tusks and nose (with fewer triangles than the default head's)."""
    T = K.T
    skull_back(B)
    E0 = V(13.35, 0, 12.62)
    R = 1.15

    def mat_of(c, n):
        return 'mouth' if ((c.x - 14.2) / 3.3) ** 2 + (c.y / 1.38) ** 2 + ((c.z - 8.72) / 0.98) ** 2 < 1.0 else 'fur'

    def color(p, n, m):
        if m == 'mouth':
            return (0.55, 0.5, 0.5)
        c = K.coat(p, n)
        c *= lerp(1.0, 1.16, smooth01(12.6, 14.4, p.x)) * lerp(1.0, 0.62, smooth01(16.2, 17.4, p.x))
        c *= lerp(0.66, 1.0, smooth01(1.1, 2.0, (p - E0).length))
        if p.x > 12:
            c *= lerp(0.55, 1.0, smooth01(8.85, 9.6, p.z))
        return tint(c)
    bvh = face('cyclops_up', _cyclops_upper, 2350, mat_of, color, K.fur_uv_body)
    E = seat(bvh, E0, (1, 0, 0.1), R, 0.22)
    K.eye(E, 0, R, look=(1, 0, 0.1), pupil=0.4, open_up=24, open_low=24, wide=50, slant=0)
    for sy in (1, -1):         # the brow, in two hanks meeting in a frown
        B.clump(E + V(-0.2, 0.25 * sy, 1.3), V(0.45, 0.9 * sy, 0.1), 2.8, 1.5,
                (B.GRAV * 0.6 + V(0.2, sy * 0.3, 0)).normalized(), B.HEAD, shade=0.8, curl=0.45, nrm=V(0, 0, 1))
    # the default lower jaw, nose, tusks and teeth
    P, F, N = K.sculpt('cyc_jaw', (10.2, 0, 7.0), (18.0, 2.4, 10.2), 0.06, _default_jaw, 620)
    inside = lambda c: c[2] > 9.05 and abs(c[1]) < 1.0 and 11.9 < c[0] < 17.1       # noqa: E731
    K.add_mesh(P, F, N, 'fur', jaw_w,
               lambda p, n: tint(MID * lerp(0.8, 1.25, smooth01(12.5, 16.5, p.x)) * lerp(0.7, 1.0, smooth01(7.7, 8.6, p.z))
                                 * lerp(0.92, 1.06, noise3(p, 1.5))),
               fur=lambda p, n: (lerp(0.3, 0.06, smooth01(8.3, 9.1, p.z)) * lerp(1.0, 0.5, smooth01(15, 17, p.x)), 0.9),
               spots=False, keep=lambda c: not inside(c))
    K.add_mesh(P, F, N, 'mouth', jaw_w, (0.62, 0.55, 0.55), keep=inside)
    tongue(B, (14.4, 0, 9.24), (2.4, 0.72, 0.26))
    P, F, N = K.sculpt('cyc_nose', (16.0, 0, 8.9), (19.2, 2.2, 12.0), 0.05, _default_nose, 380)
    K.add_mesh(P, F, N, 'nose', B.HEAD, lambda p, n: (lambda k: (k, k, k))(lerp(0.82, 1.0, noise3(p, 6.0))
               * lerp(0.5, 1.0, smooth01(0.3, 0.6, min((p - V(17.98, 0.68 * s, 10.4)).length for s in (1, -1))))))
    J = {'jaw': 1}
    for sy in (1, -1):
        pts = B.catmull([(15.3, 0.95 * sy, 8.8), (15.7, 1.55 * sy, 9.3), (16.05, 1.95 * sy, 10.15), (16.25, 2.02 * sy, 11.1)], 3)
        v, f, ts = B.sweep(pts, lambda t: 0.4 * (1 - t) ** 0.7 + 0.05, 6)
        B.add(v, f, 'tooth', J, lambda i, co, ts=ts: ivory(lerp(0.55, 1.0, smooth01(0.15, 0.5, ts[i]))))
        K.cone_tooth((14.9, 1.0 * sy, 9.5), (15.0, 1.02 * sy, 8.7), 0.25, B.HEAD, 4, 0.1)
        for k in range(3):
            x = 12.7 + k * 0.85
            K.cone_tooth((x, 1.05 * sy, 9.55), (x + 0.05, 1.05 * sy, 9.12), 0.25, B.HEAD, 4, 0.7)
            K.cone_tooth((x + 0.4, 0.92 * sy, 9.12), (x + 0.44, 0.92 * sy, 9.52), 0.23, J, 4, 0.7)
    for k in range(4):
        y = (k - 1.5) * 0.36
        K.cone_tooth((16.85, y, 9.55), (16.9, y, 9.15), 0.16, B.HEAD, 4, 0.6)
        K.cone_tooth((16.62, y, 9.1), (16.66, y, 9.46), 0.15, J, 4, 0.6)
    for (x, y, L, W) in ((15.4, 0.0, 3.0, 1.35), (13.9, 0.6, 3.7, 1.45), (13.9, -0.6, 3.7, 1.45), (12.4, 0.0, 4.2, 1.7)):
        B.clump(V(x, y, 8.35), V(-0.3, y * 0.25, -1), L, W, (B.BACK * 0.8 + B.GRAV * 0.4).normalized(),
                jaw_w(V(x, y, 8.3)), shade=0.84, curl=0.3, nrm=V(1, 0, 0), thick=0.75)
    B.ears()
    ruffs(B)
    return {'mouth': (17.6, 0, 9.0)}


PARTS = {
    'head_1_cyclops': head_cyclops,
    'head_2_croc': head_croc,
    'head_3_turtle': head_turtle,
    'head_4_bird': head_bird,
    'head_5_booper': head_booper,
}
