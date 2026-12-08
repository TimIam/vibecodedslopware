# The boss's other heads and horns (docs/boss-parts-heads_horns.md; the contract is docs/boss-rig.md):
#
#   head_1_cyclops  head_2_croc  head_3_turtle  head_4_bird  head_5_booper
#   horns_1_ram     horns_2_antlers             horns_4_short          (horns_3_none has no mesh)
#
# Every head keeps the default fur skull (B.skull), ears, brows and cheek ruffs, so it joins the neck exactly as the
# default head does, and swaps the muzzle and the eyes. Upper halves ride `head`, lower halves ride `jaw`.
# Design units: +X ahead, +Y the boss's left, +Z up. Budget: 1200 triangles a part.

import math

# new role materials (name, colour): listed in the doc so the engine can map them
BEAK = ('beak', '#a9aea8')            # the turtle's grey horn beak
BEAK_Y = ('beak_yellow', '#f5c531')   # the bird's beak
MUZZLE = ('muzzle', '#f3bcc2')        # the Booper's pink cow muzzle
TOOTH = ('tooth', '#efe6cc')          # the croc's teeth


# ------------------------------------------------------------------------------------------------ shared pieces

def _loft(B, st, sides=8, tip=None):
    """A closed horn/beak shape: st = [(centre, half_width, top, bottom)], cross-sections in the YZ plane, an ellipse
    with its own height above and below the centre; ends in the point `tip`. Returns (verts, faces, ts)."""
    vs, fs, ts = [], [], []
    n = len(st)
    for i, (c, hw, top, bot) in enumerate(st):
        c = B.Vector(c)
        for k in range(sides):
            a = 2 * math.pi * k / sides
            s = math.sin(a)
            vs.append(c + B.V(0, hw * math.cos(a), (top if s >= 0 else bot) * s))
            ts.append(i / n)
    for i in range(n - 1):
        a, b = i * sides, (i + 1) * sides
        for k in range(sides):
            fs.append((a + k, a + (k + 1) % sides, b + (k + 1) % sides, b + k))
    vs.append(B.Vector(tip))
    ts.append(1.0)
    a = (n - 1) * sides
    for k in range(sides):
        fs.append((a + k, a + (k + 1) % sides, len(vs) - 1))
    fs.append(tuple(reversed(range(sides))))
    return vs, fs, ts


def _eye(B, E, sy, k=None, look=None, style='amber', lid=0.3, pupil=1.0):
    """B.eye at a third of the triangles (about 150), same sizes: k = B.EK is the default eye's scale.
    style 'amber': cream white, amber iris, dark pupil (the default); 'round': a white with a dark pupil only (the
    2D turtle, bird and cyclops eyes). lid: how low the fur lid comes (None = no lid; bigger = more open)."""
    V = B.V
    k = B.EK if k is None else k
    E = B.Vector(E)
    R = 1.5 * k
    look = (B.Vector(look) if look is not None else V(0.86, 0.44 * sy, 0.1)).normalized()
    v, f = B.sphere(E, (R, R, R), 8, 5)
    B.add(v, f, 'sclera', B.HEAD)
    if style == 'amber':
        v, f = B.sphere(E + look * 0.5 * k, (1.14 * k,) * 3, 8, 4)
        B.add(v, f, 'eye', B.HEAD)
        v, f = B.sphere(E + look * 1.08 * k, (0.6 * k,) * 3, 6, 3)
        B.add(v, f, 'pupil', B.HEAD)
        G = E + (look * 1.36 + V(0, 0, 0.5) + V(0, 0.12 * sy, 0)) * k
    else:
        v, f = B.sphere(E + look * 0.78 * k, (0.86 * k * pupil,) * 3, 8, 4)
        B.add(v, f, 'pupil', B.HEAD)
        G = E + (look * 1.34 + V(0, 0, 0.46) + V(0, 0.14 * sy, 0)) * k
    v, f = B.sphere(G, (0.3 * k,) * 3, 4, 2)
    B.add(v, f, 'glint', B.HEAD)
    if lid is not None:
        lax = (V(0, 0, 1) + look * 0.42 + V(0, -0.38 * sy, 0)).normalized()
        vs, fs = B.sphere((0, 0, 0), (R * 1.1,) * 3, 8, 6)
        keep = [i for i, p in enumerate(vs) if p.dot(lax) > R * lid]
        remap = {i: j for j, i in enumerate(keep)}
        lv = [vs[i] + E for i in keep]
        lf = [tuple(remap[i] for i in fc) for fc in fs if all(i in remap for i in fc)]
        B.add(lv, lf, 'fur', B.HEAD, 0.8, spots=False)


def _ears(B):
    """B.ears() with fewer triangles (96)."""
    for nm in ('ear_L', 'ear_R'):
        h, t = B.bone_head(nm), B.bone_tail(nm)
        d = t - h
        c = h + d * 0.55
        s, n, dd = B.frame_from(d, B.V(0, 0, 1))
        R = B.Matrix((dd, s, n)).transposed()
        vs, fs = B.sphere((0, 0, 0), (d.length * 0.62, 1.05, 0.32), 6, 5)
        B.add([R @ p + c for p in vs], fs, 'fur', {nm: 1}, 0.8)


def _ruffs(B, two=False):
    """A lock (or two) behind each jowl, hiding where the head meets the neck (B.cheek_ruffs, cheaper)."""
    V = B.V
    for sy in (1, -1):
        for dz in ((0.0, 1.4) if two else (0.6,)):
            B.clump(V(9.6, 3.1 * sy, 10.4 + dz), V(-0.6, 0.8 * sy, -0.3 + dz * 0.2), 2.6, 1.8,
                    (B.GRAV + B.BACK * 0.3).normalized(), B.norm_w({'head': 0.6, 'neck': 0.4}), shade=0.9,
                    nrm=V(0, sy, 0))


def _tuft(B, n=1):
    V = B.V
    for k, (dx, dy) in enumerate([(0, 0), (-0.6, 0.9), (-0.6, -0.9)][:n]):
        p = V(8.6 + dx, dy, 14.4)
        B.clump(p - V(0, 0, 0.6), V(-0.2, dy * 0.4, 1), 2.4 - 0.4 * k, 1.6, (B.BACK + B.GRAV).normalized(), B.HEAD,
                shade=0.9, curl=0.5)


def _coat(B, t):
    """A coat colour by lightness: 0 = the body's mid coat, 1 = the light lock tips."""
    return B.lock_col(B.lerp(0.34, 1.0, t), 1.0)


def _plates(B, x0, x1, hw, z_low, z_roof):
    """The inside of a mouth: a red tongue plate on the jaw and a darker roof on the head."""
    cx, sx = (x0 + x1) / 2, (x1 - x0) / 2
    v, f = B.sphere((cx, 0, z_low), (sx, hw, 0.22), 6, 4)
    B.add(v, f, 'mouth', {'jaw': 1})
    v, f = B.sphere((cx + 0.1, 0, z_roof), (sx, hw, 0.25), 6, 4)
    B.add(v, f, 'mouth', B.HEAD, 0.55)


# ------------------------------------------------------------------------------------------------ heads

def head_cyclops(B):
    """A bigger, domed skull with ONE big round eye in the middle of the brow; the default snout and jaw."""
    V = B.V
    B.skull()
    # the higher, wider cranium (2D: head disc r 6.2 instead of 5.7)
    v, f = B.sphere((10.3, 0, 12.1), (3.3, 3.75, 3.15), 10, 6)
    B.add(v, f, 'fur', B.HEAD, 0.84)
    # the eye: 1.9 x the default eye (2D: twice the radius), white with a dark pupil, high on the brow and looking a
    # little up so it reads from the game camera
    E = V(12.45, 0, 13.1)
    K = B.EK * 1.9
    _eye(B, E, 0, K, look=V(0.86, 0, 0.3), style='round', lid=0.5, pupil=0.92)
    R = 1.5 * K
    for sy in (1, -1):         # one brow over it, in two locks meeting in a frown
        B.clump(E + V(-0.5, 0.25 * sy, R * 0.86), V(0.5, 0.85 * sy, 0.12), 3.1, 1.8,
                (B.GRAV * 0.6 + V(0.2, sy * 0.3, 0)).normalized(), B.HEAD, shade=0.66, curl=0.45, nrm=V(0, 0, 1))
    # the default lower jaw, roof and nose, with fewer triangles than B.snout_jaw()
    rot = B.Euler((0, math.radians(8), 0)).to_matrix()
    v, f = B.sphere((13.9, 0, 8.75), (3.2, 1.8, 0.85), 8, 5, rot)
    B.add(v, f, 'skin', {'jaw': 1}, 0.9)
    v, f = B.sphere((13.6, 0, 9.35), (2.6, 1.25, 0.42), 6, 4, rot)
    B.add(v, f, 'mouth', {'jaw': 1})
    v, f = B.sphere((13.8, 0, 9.25), (3.0, 1.55, 0.5), 6, 4, rot)
    B.add(v, f, 'mouth', B.HEAD, 0.55)
    for sy in (1, -1):
        pts = B.catmull([(15.4, 1.75 * sy, 8.9), (15.8, 2.05 * sy, 9.9), (16.3, 2.15 * sy, 10.7)], 2)
        v, f, ts = B.sweep(pts, lambda t: 0.36 * (1 - t) + 0.05, 4)
        B.add(v, f, 'horn', {'jaw': 1})
    v, f = B.sphere((17.35, 0, 10.15), (0.95, 1.4, 0.95), 8, 5)
    B.add(v, f, 'nose', B.HEAD)
    B.clump(V(13.0, 0, 8.4), V(-0.35, 0, -1), 2.2, 1.3, B.BACK, {'jaw': 1}, shade=0.82, curl=0.4, nrm=V(1, 0, 0))
    _ears(B)
    _ruffs(B)
    return {'mouth': (17.6, 0, 9.0)}


def head_croc(B):
    """A long, flat, tapering snout in the coat's lighter shade, teeth along both edges, eyes set back, wide and high."""
    V = B.V
    B.mat(*TOOTH)
    B.skull(cut_x=12.4)
    light = lambda i, co: _coat(B, B.lerp(0.5, 0.2, B.smooth01(10.0, 9.4, co.z)))     # noqa: E731
    up = [((11.2, 0, 10.75), 2.55, 1.55, 1.05), ((13.6, 0, 10.55), 2.25, 1.2, 0.9), ((16.2, 0, 10.4), 1.95, 0.95, 0.8),
          ((18.8, 0, 10.35), 1.7, 0.85, 0.75), ((20.6, 0, 10.4), 1.7, 1.05, 0.8), ((22.0, 0, 10.3), 1.3, 0.8, 0.65)]
    v, f, ts = _loft(B, up, 8, (22.9, 0, 10.05))
    B.add(v, f, 'fur', B.HEAD, light, spots=False)
    lo = [((11.0, 0, 9.25), 2.3, 0.3, 1.15), ((14.0, 0, 9.25), 2.05, 0.3, 1.0), ((17.2, 0, 9.3), 1.75, 0.3, 0.85),
          ((20.2, 0, 9.35), 1.5, 0.3, 0.75), ((21.7, 0, 9.35), 1.1, 0.28, 0.6)]
    v, f, ts = _loft(B, lo, 8, (22.4, 0, 9.3))
    B.add(v, f, 'fur', {'jaw': 1}, lambda i, co: _coat(B, 0.12), spots=False)
    _plates(B, 12.2, 21.6, 1.35, 9.42, 9.72)

    def hw_at(st, x):
        for a, b in zip(st, st[1:]):
            if a[0][0] <= x <= b[0][0]:
                return B.lerp(a[1], b[1], (x - a[0][0]) / (b[0][0] - a[0][0]))
        return st[-1][1]
    for sy in (1, -1):
        for j in range(7):                         # upper teeth point down, outside the lower jaw
            x = 13.3 + j * 1.35
            y = (hw_at(up, x) - 0.12) * sy
            ln = 1.0 if j in (1, 5) else 0.75
            v, f, ts = B.sweep([(x, y, 9.85), (x + 0.05, y * 1.02, 9.85 - ln)], lambda t: 0.3, 3)
            B.add(v, f, 'tooth', B.HEAD)
        for j in range(6):                         # lower teeth point up, between them
            x = 13.95 + j * 1.35
            y = (hw_at(lo, x) + 0.02) * sy
            v, f, ts = B.sweep([(x, y, 9.35), (x + 0.05, y * 1.03, 10.1)], lambda t: 0.27, 3)
            B.add(v, f, 'tooth', {'jaw': 1})
        v, f = B.sphere((21.35, 0.62 * sy, 11.3), (0.42, 0.3, 0.2), 5, 3)        # nostril
        B.add(v, f, 'nose', B.HEAD)
        # eye on a knob, back, out and up (2D: (9.4, 3.1) against the default (10.6, 2.7))
        E = V(11.45, 1.95 * sy, 13.05)
        v, f = B.sphere(E + V(-0.5, 0.0, -0.45), (1.55, 1.3, 1.15), 6, 4)
        B.add(v, f, 'fur', B.HEAD, 0.8)
        _eye(B, E, sy, look=V(0.72, 0.62 * sy, 0.2), lid=0.22)
    _ears(B)
    _ruffs(B)
    return {'mouth': (22.2, 0, 9.6)}


def _beak_col(B, ts, tip_from, tip_col):
    def col(i, co):
        k = B.smooth01(tip_from, min(1.0, tip_from + 0.12), ts[i])
        return tuple(B.lerp(1.0, c, k) for c in tip_col)
    return col


def _round_eyes(B, E, look_y, k=None):
    for sy in (1, -1):
        e = B.V(E[0], E[1] * sy, E[2])
        _eye(B, e, sy, k, look=B.V(0.7, look_y * sy, 0.12), style='round', lid=0.5)
        B.brow(e, sy)


def head_turtle(B):
    """A squat, wide, hooked grey beak whose gape runs back along the cheeks; round white eyes out on the sides."""
    V = B.V
    B.mat(*BEAK)
    B.skull(cut_x=12.4)
    up = [((10.9, 0, 10.55), 3.05, 1.75, 0.95), ((13.2, 0, 10.6), 3.0, 1.85, 0.95), ((15.4, 0, 10.5), 2.6, 1.7, 0.9),
          ((17.4, 0, 10.2), 2.0, 1.4, 0.8), ((19.1, 0, 9.75), 1.3, 1.05, 0.7), ((20.2, 0, 9.1), 0.7, 0.7, 0.55)]
    v, f, ts = _loft(B, up, 8, (20.55, 0, 8.05))
    B.add(v, f, 'beak', B.HEAD, _beak_col(B, ts, 0.66, (0.36, 0.37, 0.36)))
    lo = [((10.9, 0, 9.3), 2.7, 0.32, 1.35), ((13.6, 0, 9.3), 2.55, 0.32, 1.3), ((16.2, 0, 9.3), 1.95, 0.3, 1.0),
          ((18.0, 0, 9.3), 1.2, 0.28, 0.7)]
    v, f, ts = _loft(B, lo, 8, (19.2, 0, 9.4))
    B.add(v, f, 'beak', {'jaw': 1}, _beak_col(B, ts, 0.62, (0.36, 0.37, 0.36)))
    _plates(B, 12.0, 18.6, 1.7, 9.45, 9.7)
    _round_eyes(B, (11.75, 2.2, 12.5), 0.72)
    _ears(B)
    _ruffs(B)
    _tuft(B)
    return {'mouth': (19.8, 0, 9.2)}


def head_bird(B):
    """A long, straight, pointed yellow beak; round white eyes as the turtle's."""
    V = B.V
    B.mat(*BEAK_Y)
    B.skull(cut_x=12.4)
    tipc = (0.74, 0.42, 0.22)
    up = [((11.2, 0, 10.7), 2.3, 1.75, 0.8), ((13.6, 0, 10.6), 2.1, 1.55, 0.75), ((16.3, 0, 10.4), 1.7, 1.25, 0.65),
          ((19.0, 0, 10.2), 1.25, 0.95, 0.55), ((21.6, 0, 9.95), 0.8, 0.65, 0.42), ((23.3, 0, 9.75), 0.42, 0.4, 0.3)]
    v, f, ts = _loft(B, up, 8, (24.6, 0, 9.5))
    B.add(v, f, 'beak_yellow', B.HEAD, _beak_col(B, ts, 0.78, tipc))
    lo = [((11.0, 0, 9.45), 2.0, 0.3, 1.1), ((14.0, 0, 9.45), 1.8, 0.3, 0.95), ((17.4, 0, 9.42), 1.35, 0.28, 0.72),
          ((20.6, 0, 9.4), 0.85, 0.25, 0.5), ((22.6, 0, 9.38), 0.42, 0.2, 0.3)]
    v, f, ts = _loft(B, lo, 8, (23.6, 0, 9.38))
    B.add(v, f, 'beak_yellow', {'jaw': 1}, _beak_col(B, ts, 0.76, tipc))
    _plates(B, 12.0, 21.0, 1.0, 9.58, 9.8)
    for sy in (1, -1):                       # nostril slits on the ridge
        v, f = B.sphere((14.2, 0.85 * sy, 11.85), (0.5, 0.2, 0.16), 5, 3)
        B.add(v, f, 'nose', B.HEAD)
    _round_eyes(B, (11.85, 2.1, 12.55), 0.66)
    _ears(B)
    _ruffs(B)
    _tuft(B, 3)
    return {'mouth': (23.9, 0, 9.5)}


def head_booper(B):
    """A big round pink cow muzzle, wider than it is long, with two dark nostrils; the default eyes."""
    V = B.V
    B.mat(*MUZZLE)
    B.skull(cut_x=12.4)

    def pink(i, co):      # lighter at its back centre (2D highlight), a little darker underneath
        k = B.lerp(0.8, 1.0, B.smooth01(8.6, 10.6, co.z))
        return (k, k * 0.97, k * 0.97)
    # the top of the muzzle: a ball with a flattened underside (the roof of the mouth), and the lower lip on the jaw
    cu = V(15.3, 0, 10.3)
    v, f = B.sphere(cu, (3.35, 3.5, 2.4), 10, 6)
    v = [V(p.x, p.y, cu.z + (p.z - cu.z) * 0.3) if p.z < cu.z else p for p in v]
    B.add(v, f, 'muzzle', B.HEAD, pink)
    cl = V(14.8, 0, 9.3)
    v, f = B.sphere(cl, (3.05, 3.1, 1.5), 10, 5)
    v = [V(p.x, p.y, cl.z + (p.z - cl.z) * 0.2) if p.z > cl.z else p for p in v]
    B.add(v, f, 'muzzle', {'jaw': 1}, lambda i, co: (0.78, 0.74, 0.74))
    v, f = B.sphere((14.9, 0, 9.5), (2.6, 2.55, 0.22), 8, 4)
    B.add(v, f, 'mouth', {'jaw': 1})
    v, f = B.sphere((15.3, 0, 9.62), (2.9, 2.95, 0.25), 8, 4)
    B.add(v, f, 'mouth', B.HEAD, 0.55)
    for sy in (1, -1):
        v, f = B.sphere((17.75, 1.35 * sy, 11.35), (0.62, 0.72, 0.5), 6, 4,
                        B.Euler((math.radians(-20 * sy), math.radians(-35), 0)).to_matrix())
        B.add(v, f, 'nose', B.HEAD)
        E = B.eye_centre(sy)
        _eye(B, E, sy)
        B.brow(E, sy)
    _ears(B)
    _ruffs(B)
    _tuft(B)
    return {'mouth': (18.6, 0, 9.3)}


# ------------------------------------------------------------------------------------------------ horns

def _root_band(B, sy, c=(8.8, 2.4, 14.1), semi=(1.25, 1.1, 0.9)):
    v, f = B.sphere((c[0], c[1] * sy, c[2]), semi, 8, 5)
    B.add(v, f, 'fur', B.HEAD, 0.85)


def horns_ram(B):
    """A tight, ridged spiral beside each temple: out of the crown, back and down round the ear, forward and up
    again, the tip flicking out. The spiral leans out at the top so it reads as a ring from above and from the side."""
    V = B.V
    for sy in (1, -1):
        C = V(8.3, 4.9 * sy, 12.9)                     # the middle of the curl
        ax = V(0.0, 0.8 * sy, 0.6).normalized()        # the curl's axis: out and up
        u = V(1, 0, 0)                                 # forward, in the curl's plane
        w = ax.cross(u).normalized() * sy              # "up" in the curl's plane (leans in towards the crown)
        if w.z < 0:
            w = -w
        pts = []
        N = 22
        turns = 1.3
        for i in range(N + 1):
            t = i / N
            a = math.radians(75) + turns * 2 * math.pi * t       # starts on top, a little ahead; goes BACK first
            r = B.lerp(3.0, 1.35, t ** 0.9)
            p = C + (u * math.cos(a) + w * math.sin(a)) * r + ax * B.lerp(-1.1, 1.7, t)
            pts.append(p)
        pts = [V(8.7, 2.0 * sy, 13.9)] + pts
        v, f, ts = B.sweep(pts, lambda t: 1.3 * (1 - t) ** 0.7 + 0.14, 7)

        def col(i, co, ts=ts):
            ridge = 0.86 + 0.14 * math.cos(ts[i] * 23 * math.pi)        # growth rings
            return ridge * B.lerp(1.0, 0.7, B.smooth01(0.6, 1.0, ts[i]))
        B.add(v, f, 'horn', B.HEAD, col)
        _root_band(B, sy)


def horns_antlers(B):
    """Each side a beam sweeping out, up and back, with a brow tine forward and two tines off the beam."""
    for sy in (1, -1):
        def P(x, y, z):
            return (x, y * sy, z)
        beam = B.catmull([P(8.7, 2.0, 14.0), P(8.3, 3.6, 15.8), P(7.4, 5.5, 17.4), P(6.2, 7.3, 18.6),
                          P(4.8, 8.9, 19.5), P(3.5, 10.2, 20.2)], 2)
        v, f, ts = B.sweep(beam, lambda t: 0.9 * (1 - t) ** 0.6 + 0.18, 6)
        B.add(v, f, 'horn', B.HEAD, lambda i, co, ts=ts: B.lerp(0.86, 1.0, B.smooth01(0.0, 0.5, ts[i])))
        for pts, r in (([P(8.3, 3.2, 15.0), P(9.6, 4.0, 15.5), P(11.0, 4.5, 16.5), P(11.6, 4.6, 17.7)], 0.5),   # brow
                       ([P(7.4, 5.5, 17.4), P(8.6, 6.3, 18.6), P(9.3, 7.0, 20.2)], 0.55),         # forward tine
                       ([P(5.5, 8.1, 19.1), P(6.2, 9.4, 20.0), P(6.4, 10.4, 21.2)], 0.48)):       # back tine
            v, f, ts = B.sweep(B.catmull(pts, 2), lambda t, r=r: r * (1 - t) ** 0.7 + 0.12, 5)
            B.add(v, f, 'horn', B.HEAD)
        _root_band(B, sy, semi=(1.1, 1.0, 0.85))


def horns_short(B):
    """Stubby cream cow horns: straight out sideways, a little up and forward, blunt, the last quarter darker."""
    for sy in (1, -1):
        pts = B.catmull([(8.7, 2.0 * sy, 13.9), (8.95, 3.6 * sy, 14.6), (9.3, 5.0 * sy, 15.3),
                         (9.75, 6.2 * sy, 16.2)], 3)
        v, f, ts = B.sweep(pts, lambda t: 1.15 * (1 - t) ** 0.55 + 0.22, 7)
        B.add(v, f, 'horn', B.HEAD, lambda i, co, ts=ts: B.lerp(1.0, 0.66, B.smooth01(0.66, 0.8, ts[i])))
        _root_band(B, sy)


PARTS = {
    'head_1_cyclops': head_cyclops,
    'head_2_croc': head_croc,
    'head_3_turtle': head_turtle,
    'head_4_bird': head_bird,
    'head_5_booper': head_booper,
    'horns_1_ram': horns_ram,
    'horns_2_antlers': horns_antlers,
    'horns_4_short': horns_short,
}
