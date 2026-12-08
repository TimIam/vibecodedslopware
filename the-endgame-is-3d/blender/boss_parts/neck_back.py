# The neck and back options of the boss (docs/boss-parts-neck_back.md; the contract is docs/boss-rig.md):
#
#   neck_1_mane     a lion's mane: three rings of big dark locks round the neck, standing proud
#   neck_2_collar   a leather band with bone spikes all round, a brass tag under the chin, a short ruff behind it
#   neck_3_long     the Long neck: a slim furred neck from the shoulders to the moved head (authored in the long pose)
#   neck_4_frill    a frilled lizard's fan behind the head: orange pleats between dark ribs that end in points
#   back_1_plates   five steel-blue stegosaur plates down the spine, the coat kept round them
#   back_2_shell    a domed tortoise shell: vertebral, costal and marginal scutes as pillows between dark seams
#   back_3_mushrooms  five red toadstools with white dots (the 2D places), moss, the coat kept between them
#   back_4_batwings a bat wing on each wing bone: arm, thumb claw, three fingers, a scalloped membrane
#
# Everything is in design units (+X ahead, +Y the boss's left, +Z up).

import math
import random


# ------------------------------------------------------------------------------------------------ small helpers

def _normals(verts, tris):
    """Area-weighted vertex normals of a triangle list."""
    ns = [v * 0 for v in verts]
    for a, b, c in tris:
        n = (verts[b] - verts[a]).cross(verts[c] - verts[a])
        ns[a] += n
        ns[b] += n
        ns[c] += n
    return [n.normalized() if n.length > 1e-9 else n for n in ns]


def sheet(B, verts, tris, mat, w, color=1.0, thick=0.07):
    """A thin membrane: both sides get their own vertices (pushed `thick` apart) and their own normals, so the sheet
    shades from both sides and the outline hull has something to push. w: dict or list of dicts; color: float or list."""
    verts = [B.Vector(v) for v in verts]
    ns = _normals(verts, tris)
    col = (lambda i, co: color[i]) if isinstance(color, list) else color
    B.add([v + n * thick for v, n in zip(verts, ns)], tris, mat, w, col, normals=ns, fix_winding=False)
    B.add([v - n * thick for v, n in zip(verts, ns)], [(a, c, b) for a, b, c in tris], mat, w, col,
          normals=[-n for n in ns], fix_winding=False)


def facet(B, verts, faces, mat, w, color=1.0, centre=None):
    """Hard-edged piece: every face gets its own vertices and its flat normal (plates, spikes). Faces are turned to
    face away from `centre` (default: the piece's middle)."""
    verts = [B.Vector(v) for v in verts]
    if centre is None:
        centre = sum(verts, B.V(0, 0, 0)) / len(verts)
    ov, of, on, oc = [], [], [], []
    for f in faces:
        p = [verts[i] for i in f]
        n = B.V(0, 0, 0)
        for k in range(1, len(p) - 1):
            n += (p[k] - p[0]).cross(p[k + 1] - p[0])
        if n.length < 1e-9:
            continue
        n.normalize()
        mid = sum(p, B.V(0, 0, 0)) / len(p)
        idx = list(f)
        if n.dot(mid - centre) < 0:
            n = -n
            idx.reverse()
        base = len(ov)
        for i in idx:
            ov.append(verts[i])
            on.append(n)
            oc.append(color[i] if isinstance(color, list) else color)
        of.append(tuple(range(base, base + len(idx))))
    col = (lambda i, co: oc[i]) if isinstance(color, list) else color
    B.add(ov, of, mat, w, col, normals=on, fix_winding=False)


def revolve(B, origin, axis, profile, segs):
    """Turns a profile [(radius, height)...] round `axis` at `origin`. A radius of 0 makes a pole. Returns
    (verts, faces, rows) with rows[i] the vertex indices of profile point i. Wound outwards for a profile that runs
    bottom to top on the outside."""
    side, nrm, d = B.frame_from(B.Vector(axis))
    vs, fs, rows = [], [], []
    for r, h in profile:
        if r <= 1e-6:
            rows.append([len(vs)])
            vs.append(origin + d * h)
        else:
            row = []
            for k in range(segs):
                a = 2 * math.pi * k / segs
                row.append(len(vs))
                vs.append(origin + d * h + (side * math.cos(a) + nrm * math.sin(a)) * r)
            rows.append(row)
    for i in range(len(rows) - 1):
        a, b = rows[i], rows[i + 1]
        for k in range(segs):
            k2 = (k + 1) % segs
            if len(a) == 1 and len(b) == 1:
                continue
            if len(a) == 1:
                fs.append((a[0], b[k], b[k2]))
            elif len(b) == 1:
                fs.append((a[k], a[k2], b[0]))
            else:
                fs.append((a[k], a[k2], b[k2], b[k]))
    return vs, fs, rows


def ring_point(B, x, a_deg, fallback_r=4.6):
    """(point, outward radial unit) on the bare body at station x, a_deg round it from the top."""
    h = B.surface(x, a_deg)
    ar = math.radians(a_deg)
    rad = B.V(0, math.sin(ar), math.cos(ar))
    if not h:
        return B.V(x, 0, 10.6) + rad * fallback_r, rad
    return h[0], rad


# ------------------------------------------------------------------------------------------------ neck 1: lion mane

def neck_mane(B):
    """Three rings of heavy locks, darker than the coat (2D: one to two ramp steps down): a front row standing out
    round the face, a longer row behind it, and a cape lying back over the shoulders; a bib under the chin."""
    V = B.V
    rng = random.Random(41)

    def lock(x, ang, L, W, back, big, shade, thick=0.74):
        h = B.surface(x, ang)
        if not h:
            return
        p, n = h
        ar = math.radians(ang)
        rad = (V(0, math.sin(ar), math.cos(ar)) * 0.8 + n * 0.2).normalized()
        hang = B.clamp((abs(ang) - 55) / 90)
        d = (rad + B.BACK * back + B.GRAV * 0.45 * hang).normalized()
        droop = (B.BACK * 0.7 + B.GRAV * (0.35 + 0.9 * hang)).normalized()
        w = B.norm_w(B.torso_w(p, ('spine', 'neck')), 3)
        B.clump(p - rad * 0.9, d, L, W, droop, w, shade=shade, curl=0.36, nrm=(V(1, 0, 0) * 0.7 + rad * 0.6),
                thick=thick, sides=6 if big else 5, big=big, twist=rng.uniform(-14, 14), coat=0.25, root_k=1.0)

    # the front row: frames the face
    n_a = 9
    for k in range(n_a):
        a = -136 + 272 * k / (n_a - 1) + rng.uniform(-5, 5)
        lock(7.7 + rng.uniform(-0.2, 0.2), a, rng.uniform(4.9, 5.7), rng.uniform(3.4, 3.9), 0.22, True,
             rng.uniform(0.42, 0.5))
    # behind it: longer, leaning back
    n_b = 11
    for k in range(n_b):
        a = -150 + 300 * (k + 0.5) / n_b + rng.uniform(-5, 5)
        lock(6.4 + rng.uniform(-0.3, 0.3), a, rng.uniform(5.6, 6.6), rng.uniform(3.5, 4.0), 0.62, False,
             rng.uniform(0.33, 0.4))
    # the cape over the shoulders
    n_c = 6
    for k in range(n_c):
        a = -72 + 144 * k / (n_c - 1) + rng.uniform(-6, 6)
        lock(4.9 + rng.uniform(-0.3, 0.3), a, rng.uniform(5.8, 6.8), rng.uniform(3.4, 3.9), 1.25, False,
             rng.uniform(0.3, 0.36), thick=0.6)
    # the bib under the chin
    for sy in (1, -1):
        B.clump(V(8.4, 1.3 * sy, 7.6), V(0.25, 0.35 * sy, -1), 4.2, 3.0, (B.GRAV + B.BACK * 0.5).normalized(),
                {'spine': 0.5, 'neck': 0.5}, shade=0.36, curl=0.3, nrm=V(1, 0, 0), thick=0.7)


# ------------------------------------------------------------------------------------------------ neck 2: spiked collar

def neck_collar(B):
    V = B.V
    B.mat('leather', '#3a2618', 0.7)
    B.mat('spike', '#e6d9b8', 0.5)
    B.mat('metal', '#d9b24a', 0.35)
    X, WID, T = 7.2, 2.5, 0.85
    W = B.norm_w(B.torso_w(V(X, 0, 11.2), ('spine', 'neck')))
    # the neck's cross-section here, as an ellipse through the top, the sides and the chest
    top = B.surface(X, 0)[0]
    side = B.surface(X, 82)[0]
    under = B.cast((X, 0, -20), (0, 0, 1))
    bot_z = under[0].z if under else 6.4
    cz = (top.z + bot_z) / 2
    rz = (top.z - bot_z) / 2 + 0.25
    ry = abs(side.y) + 0.45

    def at(a, r_add=0.0, dx=0.0):
        return V(X + dx, math.sin(a) * (ry + r_add), cz + math.cos(a) * (rz + r_add))

    n = 18
    vs, fs, cols = [], [], []
    prof = [(-WID / 2, -0.35, 0.8), (-WID / 2 + 0.18, T, 0.95), (WID / 2 - 0.18, T, 1.0), (WID / 2, -0.35, 0.85)]
    for k in range(n):
        a = 2 * math.pi * k / n
        for dx, dr, c in prof:
            vs.append(at(a, dr, dx))
            cols.append(c)
    m = len(prof)
    for k in range(n):
        a0, a1 = k * m, ((k + 1) % n) * m
        for j in range(m - 1):
            fs.append((a0 + j, a1 + j, a1 + j + 1, a0 + j + 1))
    B.add(vs, fs, 'leather', W, lambda i, co: cols[i], fix_winding=False)
    # stitched edges: a thin paler welt along both rims
    for dx in (-WID / 2 + 0.3, WID / 2 - 0.3):
        vs, fs = [], []
        for k in range(n):
            a = 2 * math.pi * k / n
            vs += [at(a, T - 0.02, dx - 0.13), at(a, T + 0.1, dx), at(a, T - 0.02, dx + 0.13)]
        for k in range(n):
            a0, a1 = k * 3, ((k + 1) % n) * 3
            fs += [(a0, a1, a1 + 1, a0 + 1), (a0 + 1, a1 + 1, a1 + 2, a0 + 2)]
        B.add(vs, fs, 'leather', W, 1.9, fix_winding=False)
    # the spikes: round the top and the sides, the biggest at the sides (the 2D ends of the band)
    for deg in (0, 36, -36, 72, -72, 108, -108, 144, -144):
        a = math.radians(deg)
        rad = V(0, math.sin(a), math.cos(a))
        base = at(a, T - 0.1)
        v, f, rows = revolve(B, base, rad, [(1.12, -0.1), (1.12, 0.28), (0.8, 0.42)], 7)
        B.add(v, f, 'metal', W, 0.9, fix_winding=False)
        L = 3.3 if abs(deg) in (72, 108) else 2.9
        v, f, rows = revolve(B, base, rad, [(0.8, 0.3), (0.3, L * 0.72), (0, L)], 7)
        B.add(v, f, 'spike', W, lambda i, co, b=base, r=rad, L=L: B.lerp(0.78, 1.0, B.clamp((co - b).dot(r) / L * 1.6)),
              fix_winding=False)
    # the tag: a brass disc on a ring under the chin
    a = math.radians(180)
    hook = at(a, T) + V(0.5, 0, 0)
    v, f, rows = revolve(B, hook + V(0.35, 0, -1.15), V(1, 0, -0.25), [(0, -0.14), (0.95, -0.1), (0.95, 0.1), (0, 0.14)], 8)
    B.add(v, f, 'metal', W, 1.0, fix_winding=False)
    v, f, ts = B.sweep([hook + V(0, 0, 0.3), hook + V(0.25, 0, -0.5)], lambda t: 0.16, 4, cap_tip=False)
    B.add(v, f, 'metal', W, 0.8)


# ------------------------------------------------------------------------------------------------ neck 3: long neck

def neck_long(B):
    """Authored in the Long pose (the head bone moved by B.LONG) and added with long=True: every vertex goes back by
    its head weight x LONG, so it lands right when the engine moves the bone (docs/boss-rig.md 1.2, 3.3)."""
    V = B.V
    rng = random.Random(5)
    LONG = B.Vector(B.LONG)
    seam_c, seam_r = B.A['neck_ring']
    seam = B.Vector(seam_c) + LONG
    # the neck: rings from inside the shoulders up to inside the back of the head
    rings = [  # centre, axis, (half-width, half-height), weights
        (V(6.2, 0, 10.5), V(1, 0, 0.35), (4.7, 4.5), {'spine': 1}),
        (V(8.3, 0, 11.4), V(1, 0, 0.5), (3.9, 3.8), {'spine': 0.6, 'neck': 0.4}),
        (V(10.0, 0, 12.3), V(1, 0, 0.55), (3.0, 3.0), {'neck': 0.85, 'spine': 0.15}),
        (V(11.5, 0, 13.0), V(1, 0, 0.4), (2.7, 2.75), {'neck': 0.6, 'head': 0.4}),
        (V(12.8, 0, 13.4), V(1, 0, 0.2), (2.8, 2.85), {'neck': 0.2, 'head': 0.8}),
        (V(14.2, 0, 13.6), V(1, 0, 0.0), (3.0, 3.0), {'head': 1}),
    ]
    sides = 10
    vs, fs, ws, cs = [], [], [], []
    for c, ax, (ry, rz), w in rings:
        ax = ax.normalized()
        up = V(-ax.z, 0, ax.x)
        for k in range(sides):
            a = 2 * math.pi * k / sides
            vs.append(c + V(0, 1, 0) * math.cos(a) * ry + up * math.sin(a) * rz)
            ws.append(w)
            cs.append(B.lerp(0.7, 0.86, B.smooth01(-1, 0.4, math.sin(a))))    # a darker throat
    for i in range(len(rings) - 1):
        a, b = i * sides, (i + 1) * sides
        for k in range(sides):
            fs.append((a + k, a + (k + 1) % sides, b + (k + 1) % sides, b + k))
    B.add(vs, fs, 'fur', ws, lambda i, co: cs[i], long=True)
    # the back of the skull: closes the ring where the head used to meet the shoulders
    v, f = B.sphere(seam + V(0.35, 0, 0.1), (2.7, seam_r + 0.25, seam_r + 0.25), 10, 6)
    B.add(v, f, 'fur', B.HEAD, 0.84, long=True)
    # a crest of locks down the nape, and two under the jaw
    crest = [(13.0, 16.5, 0.8, 3.2), (11.7, 15.7, 0.6, 3.4), (10.3, 15.1, 0.35, 3.8), (8.9, 14.7, 0.1, 4.4)]
    for x, z, hw, L in crest:
        for sy in ((1, -1) if x > 12 else (0,)):
            wn = B.norm_w({'neck': 1 - hw, 'head': hw, 'spine': 0.3 * (1 - hw) if x < 10 else 0})
            B.clump(V(x, 0.8 * sy, z - 1.0), V(-0.8, 0.25 * sy, 0.6), L, 2.2, (B.BACK + B.GRAV * 0.8).normalized(), wn,
                    shade=rng.uniform(0.88, 0.98), curl=0.42, nrm=V(0, 0, 1), thick=0.62, sides=6, big=True,
                    twist=rng.uniform(-10, 10), long=True)
    for sy in (1, -1):
        B.clump(V(11.9, 1.6 * sy, 10.6), V(-0.5, 0.5 * sy, -0.8), 3.2, 2.3, (B.BACK + B.GRAV).normalized(),
                {'neck': 0.5, 'head': 0.5}, shade=0.86, curl=0.35, nrm=V(0, sy, -0.4), long=True)
    # the default ruff stays round the shoulders (lighter locks)
    B.shag('ruff', keep=lambda k: k['at'].x < 6.8)


# ------------------------------------------------------------------------------------------------ neck 4: frill

def neck_frill(B):
    """A frilled lizard's fan standing up and out behind the head, tipped back over the shoulders: orange membrane in
    pleats between dark ribs whose tips poke past the rim. Open under the chin."""
    V = B.V
    B.mat('frill', '#d8673f', 0.75)
    B.mat('frill_stripe', '#7e2a18', 0.75)
    X = 8.1
    SPAN = 128.0
    RIBS = 13
    TILT = math.radians(34)

    def length(a_deg):                      # longest up at the top corners, shorter down by the chest
        return 6.3 * B.lerp(1.0, 0.56, B.smooth01(62, SPAN, abs(a_deg))) * (1 - 0.08 * math.cos(math.radians(a_deg * 2.2)))

    def at(a_deg, t, lift=0.0, k=1.0):
        """Point of the fan: a_deg round the neck, t 0 (root, in the fur) .. 1 (rim); lift: along the fan's normal."""
        p, rad = ring_point(B, X, a_deg)
        d = (rad * math.cos(TILT) + B.BACK * math.sin(TILT))
        nrm = (rad * -math.sin(TILT) + B.BACK * math.cos(TILT)) * -1       # the fan's front face normal (forward-ish)
        L = length(a_deg) * k
        cup = -0.9 * t * t                    # the rim curls a little forward, like a dish
        return p - rad * 0.8 + d * (L * t) + nrm * (lift - cup)

    def wt(t):
        return {'neck': B.lerp(0.75, 0.5, t), 'head': B.lerp(0.25, 0.5, t)}

    half = 2.6                               # half the angular width of a rib, degrees
    ribs = [-SPAN + 2 * SPAN * i / (RIBS - 1) for i in range(RIBS)]
    TS = (0.0, 0.5, 1.0)
    for i, a in enumerate(ribs):
        # the rib: a narrow dark strip, raised, ending in a point past the rim
        vs = [at(a - half, t, 0.22) for t in TS] + [at(a + half, t, 0.22) for t in TS] + [at(a, 1.0, 0.22, 1.17)]
        tris = [(0, 1, 4), (0, 4, 3), (1, 2, 5), (1, 5, 4), (2, 6, 5)]
        sheet(B, vs, tris, 'frill_stripe', [wt(t) for t in TS] * 2 + [wt(1.0)], [0.85, 1.0, 1.0] * 2 + [1.15], thick=0.14)
        if i == len(ribs) - 1:
            break
        # the membrane to the next rib: sags back between the ribs, its rim scalloped
        b = ribs[i + 1]
        cols_a = [a + half, (a + b) / 2, b - half]
        vs, wl, cl = [], [], []
        for j, aa in enumerate(cols_a):
            for t in TS:
                mid = j == 1
                vs.append(at(aa, t, 0.22 if not mid else -0.3 * t, 1.0 if not mid else 0.9))
                wl.append(wt(t))
                cl.append(B.lerp(0.74, 1.0, t) * (0.9 if mid else 1.0))
        tris = []
        for j in range(2):
            for r in range(2):
                p0, p1, q0, q1 = j * 3 + r, j * 3 + r + 1, (j + 1) * 3 + r, (j + 1) * 3 + r + 1
                tris += [(p0, p1, q1), (p0, q1, q0)]
        sheet(B, vs, tris, 'frill', wl, cl, thick=0.07)
    # a few short locks behind the root of the fan
    B.shag('ruff', keep=lambda k: k['at'].x < 6.8, cheap=True)


# ------------------------------------------------------------------------------------------------ back 1: plates

def back_plates(B):
    """Five stegosaur plates down the spine line, biggest in the middle (2D: lx -11, -7.5, -4, -0.5, 3). Each is a
    fat kite, rhombic from above so it also reads when the boss faces the camera, with a pale centre on each side."""
    V = B.V
    B.mat('plate', '#8fb3c4', 0.55)
    B.mat('plate_light', '#c7e3ee', 0.5)
    spots = [-10.0, -6.9, -3.7, -0.5, 2.7]
    for k, x in enumerate(spots):
        size = 1.0 - abs(x + 3.7) * 0.03
        Lh, H, Th = 1.8 * size, 6.2 * size, 1.15 * size
        h0 = B.top(x, 0)
        h1 = B.top(x + 1.0, 0) or h0
        h2 = B.top(x - 1.0, 0) or h0
        fwd = (h1[0] - h2[0]).normalized()
        up = (V(-fwd.z, 0, fwd.x) * 0.7 + V(0, 0, 1) * 0.3).normalized()
        up = (up + V(-0.08, 0, 0)).normalized()                     # leaning back a touch
        fwd = V(up.z, 0, -up.x)
        lean = 0.07 * (1 if k % 2 else -1)                          # alternate plates tip a little left / right
        side = (V(0, 1, 0) + up * lean).normalized()
        up = (up - side * lean).normalized()
        o = h0[0] - up * 1.0
        w = B.norm_w(B.torso_w(h0[0], ('body', 'spine')))

        def P(u, h, y=0.0):
            return o + fwd * u + up * h + side * y
        # outline (sharp edge), from the rear foot round over the tip
        out = [(-Lh * 0.62, 0.0), (-Lh, 1.9 * size), (-Lh * 0.5, H * 0.72), (0.05 * Lh, H), (Lh * 0.62, H * 0.66),
               (Lh, 1.7 * size), (Lh * 0.6, 0.0)]
        cx, cy = 0.0, H * 0.42
        vs = [P(u, h) for u, h in out]
        n = len(out)
        for sy in (1, -1):
            inner = [P(cx + (u - cx) * 0.52, cy + (h - cy) * 0.55, Th * sy) for u, h in out]
            base = len(vs)
            vs += inner
            fs = [(i, (i + 1) % n, base + (i + 1) % n, base + i) for i in range(n - 1)]    # the bevel (no bottom)
            facet(B, vs, fs, 'plate', w, 1.0, centre=P(cx, cy))
            mid = len(vs)
            vs.append(P(cx, cy, Th * 1.12 * sy))
            fl = [(base + i, base + (i + 1) % n, mid) for i in range(n)]
            facet(B, vs, fl, 'plate_light', w, 1.0, centre=P(cx, cy))
    # the coat round them
    B.shag('back', keep=lambda k: abs(k['at'].y) > 1.6)
    # short fur where each plate leaves the hide
    rng = random.Random(3)
    for x in spots:
        for sy in (1, -1):
            h = B.top(x + 0.3, 1.5 * sy)
            if not h:
                continue
            B.clump(h[0] - h[1] * 0.5 + V(0.8, 0, 0), V(-1, 0.25 * sy, 0.35), 3.4, 2.3,
                    (B.GRAV + B.BACK * 0.4).normalized(), B.norm_w(B.torso_w(h[0], ('body', 'spine'))),
                    shade=rng.uniform(0.9, 1.0), curl=0.35, nrm=h[1], thick=0.6, coat=0.5)


# ------------------------------------------------------------------------------------------------ back 2: shell

def back_shell(B):
    """A tortoise shell over the whole back (2D: an ellipse of brick-offset scutes with dark seams and a dark rim).
    Five vertebral scutes down the middle, six costals a side, 22 marginals round the rim, each a pillow standing out
    of the dark seam surface. Rigid (one weight for the whole shell), as in 2D where it does not stretch."""
    V = B.V
    B.mat('shell', '#77843f', 0.6)
    B.mat('shell_seam', '#36401c', 0.7)
    CX, AX, BY = -3.3, 8.0, 7.15
    Z0, SL, SAG, H = 12.5, 0.2, 2.2, 4.9
    W = B.norm_w({'body': 0.62, 'spine': 0.38})
    PROF = [(0.0, 1.0), (0.3, 0.94), (0.55, 0.77), (0.76, 0.47), (0.9, 0.2), (1.0, 0.0)]
    lifted = [0]

    def dome(r):
        r = B.clamp(r)
        for (r0, d0), (r1, d1) in zip(PROF, PROF[1:]):
            if r <= r1:
                return B.lerp(d0, d1, B.smooth01(0, 1, (r - r0) / (r1 - r0)) * 0.5 + (r - r0) / (r1 - r0) * 0.5)
        return 0.0

    def base(X, Y):
        x, y = CX + AX * X, BY * Y
        z = Z0 + SL * (x - CX) - SAG * Y * Y + H * dome(math.hypot(X, Y))
        t = B.top(x, y)
        if t and z < t[0].z + 0.45:          # never under the hide
            z = t[0].z + 0.45
            lifted[0] += 1
        return V(x, y, z)

    def nrm(X, Y):
        e = 0.02
        dx = base(X + e, Y) - base(X - e, Y)
        dy = base(X, Y + e) - base(X, Y - e)
        n = dx.cross(dy)
        return n.normalized()

    def scute(poly, h, light=1.0, rings=2):
        """A pillow on the plan polygon `poly` (normalised coordinates), h high in the middle."""
        area = sum(poly[i][0] * poly[(i + 1) % len(poly)][1] - poly[(i + 1) % len(poly)][0] * poly[i][1]
                   for i in range(len(poly)))
        if area < 0:
            poly = poly[::-1]
        n = len(poly)
        cx = sum(p[0] for p in poly) / n
        cy = sum(p[1] for p in poly) / n
        cn = nrm(cx, cy)

        def ring(k, lift):
            return [base(cx + (x - cx) * k, cy + (y - cy) * k) + cn * lift for x, y in poly]
        r0, r1 = ring(1.0, 0.0), ring(0.88, h * 0.5)
        vs = r0 + r1
        B.add(vs, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], 'shell_seam', W, 1.0, fix_winding=False)
        vs, fs, cs = list(r1), [], [0.78 * light] * n
        last = 0
        if rings > 1:
            vs += ring(0.5, h)
            cs += [1.0 * light] * n
            fs += [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
            last = n
        vs.append(base(cx, cy) + cn * h * (1.12 if rings > 1 else 1.0))
        cs.append(1.08 * light)
        fs += [(last + i, last + (i + 1) % n, len(vs) - 1) for i in range(n)]
        B.add(vs, fs, 'shell', W, lambda i, co: cs[i], fix_winding=False)

    R = 0.76
    xs = [-R, -0.47, -0.16, 0.16, 0.47, R]
    jw = [0.0, 0.17, 0.17, 0.17, 0.17, 0.0]
    xm = [(xs[i] + xs[i + 1]) / 2 for i in range(5)]
    lw = [0.23, 0.28, 0.29, 0.28, 0.23]
    th = [148, 118, 90, 62, 32]

    def on_r(deg, r=R):
        return (r * math.cos(math.radians(deg)), r * math.sin(math.radians(deg)))

    def arc(a, b, step=15.0):
        k = max(1, int(round(abs(a - b) / step)))
        return [on_r(a + (b - a) * i / k) for i in range(k + 1)]

    # vertebrals
    for i in range(5):
        p = [(xs[i], -jw[i]), (xm[i], -lw[i]), (xs[i + 1], -jw[i + 1]), (xs[i + 1], jw[i + 1]), (xm[i], lw[i]),
             (xs[i], jw[i])]
        q = []
        for pt in p:
            if not q or math.hypot(pt[0] - q[-1][0], pt[1] - q[-1][1]) > 1e-6:
                q.append(pt)
        if math.hypot(q[0][0] - q[-1][0], q[0][1] - q[-1][1]) < 1e-6:
            q.pop()
        scute(q, 0.5)
    # costals, both sides
    for sy in (1, -1):
        polys = [[(xs[0], 0.0)] + arc(180, th[0])[1:] + [(xm[0], lw[0])]]
        for c in range(1, 5):
            polys.append([(xm[c - 1], lw[c - 1])] + arc(th[c - 1], th[c]) + [(xm[c], lw[c]), (xs[c], jw[c])])
        polys.append([(xm[4], lw[4])] + arc(th[4], 0)[:-1] + [(xs[5], 0.0)])
        for p in polys:
            scute([(x, y * sy) for x, y in p], 0.55, 0.96)
    # marginals: the darker rim
    NM = 22
    for k in range(NM):
        a0, a1 = 360.0 * k / NM, 360.0 * (k + 1) / NM
        scute([on_r(a0), on_r(a1), on_r(a1, 1.0), on_r(a0, 1.0)], 0.4, 0.74, rings=1)
    # the lip under the rim
    vs = []
    for k in range(NM):
        a = 360.0 * k / NM
        o = base(*on_r(a, 1.0))
        i_ = base(*on_r(a, 0.9))
        vs += [o, V(i_.x, i_.y, o.z - 1.0)]
    fs = [(2 * ((k + 1) % NM), 2 * k, 2 * k + 1, 2 * ((k + 1) % NM) + 1) for k in range(NM)]
    B.add(vs, fs, 'shell_seam', W, 0.8, fix_winding=False)
    if lifted[0]:
        print('neck_back: shell lifted over the hide at', lifted[0], 'samples')


# ------------------------------------------------------------------------------------------------ back 3: mushrooms

def back_mushrooms(B):
    """Five fly agarics at the 2D places (lx, ly, r), red caps with white dots on cream stems, a few babies, moss, and
    the coat between them."""
    V = B.V
    B.mat('cap', '#d0432f', 0.5)
    B.mat('cap_dot', '#f2efe2', 0.6)
    B.mat('stem', '#efe6cf', 0.8)
    rng = random.Random(23)
    # 2D (lx, ly, r): ly is to the boss's right, +Y here is its left
    spots = [(-6.6, 2.9, 2.2, 3.4), (-2.0, -3.4, 1.9, 2.9), (-9.0, -2.9, 1.6, 2.2), (1.2, 3.8, 1.5, 2.4),
             (-3.6, 0.0, 1.7, 4.4)]
    places = []

    def shroom(x, y, r, stalk, segs=8, dots=5, baby=False):
        h = B.top(x, y)
        if not h:
            return
        p, n = h
        axis = (n * 0.45 + V(0, 0, 1)).normalized()
        w = B.norm_w(B.torso_w(p, ('body', 'spine')))
        w = B.norm_w({**{k: v * 0.8 for k, v in w.items()}, 'coat': 0.2})
        o = p - axis * 0.7
        places.append((p, r))
        hc = stalk + 0.7                              # where the cap's rim sits along the axis
        # stem: a little fatter at the foot, a ring under the cap
        v, f, rows = revolve(B, o, axis, [(0.5 * r, 0.0), (0.34 * r, hc * 0.45), (0.3 * r, hc + 0.2)] if not baby else
                              [(0.45 * r, 0.0), (0.3 * r, hc + 0.2)], 4 if baby else 5)
        B.add(v, f, 'stem', w, lambda i, co: B.lerp(0.8, 1.0, B.clamp((co - o).dot(axis) / hc)), fix_winding=False)
        # cap: gills underneath, a rolled rim, a dome
        top = o + axis * hc
        v, f, rows = revolve(B, top, axis, [(0, 0.2), (0.9 * r, -0.12)], segs)
        B.add(v, f, 'stem', w, 0.72, fix_winding=False)
        prof = [(0.9 * r, -0.12), (1.0 * r, 0.1), (0.9 * r, 0.5 * r), (0.56 * r, 0.82 * r), (0, 0.95 * r)]
        if baby:
            prof = [(0.9 * r, -0.12), (1.0 * r, 0.12), (0.72 * r, 0.66 * r), (0, 0.95 * r)]
        v, f, rows = revolve(B, top, axis, prof, segs)
        B.add(v, f, 'cap', w, lambda i, co: B.lerp(0.84, 1.0, B.clamp((co - top).dot(axis) / (0.9 * r))), fix_winding=False)
        # dots: little raised pads on the dome
        side, nn, d = B.frame_from(axis)
        spots_ = [(0.0, 0.0)] + [(0.62, 2 * math.pi * (k + rng.uniform(-0.2, 0.2)) / (dots - 1)) for k in range(dots - 1)]
        for q, ang in spots_:
            rr = q * r
            hh = 0.95 * r * math.cos(q * math.pi / 2 * 0.98) ** 0.75
            c = top + (side * math.cos(ang) + nn * math.sin(ang)) * rr + d * hh
            dn = ((side * math.cos(ang) + nn * math.sin(ang)) * q * 1.1 + d * (1.05 - q * 0.6)).normalized()
            dr = r * rng.uniform(0.17, 0.24)
            v, f, rows = revolve(B, c - dn * 0.08, dn, [(dr, 0.0), (0, 0.24)], 5)
            B.add(v, f, 'cap_dot', w, 1.0, fix_winding=False)

    for x, y, r, stalk in spots:
        shroom(x, y, r * 1.12, stalk)
    for x, y, r, stalk in [(-5.0, 4.6, 0.85, 1.2), (-0.4, -1.9, 0.8, 1.3)]:      # babies
        shroom(x, y, r, stalk, segs=6, dots=3, baby=True)
    # moss pads round the feet of the big ones
    for (p, r) in places[:5]:
        for k in range(1):
            a = rng.uniform(0, 6.28)
            h = B.top(p.x + math.cos(a) * r * 0.9, p.y + math.sin(a) * r * 0.9)
            if not h:
                continue
            rot = h[1].to_track_quat('Z', 'Y').to_matrix()
            vs, fs = B.sphere((0, 0, 0), (1.7, 1.4, 0.6), 6, 3)
            vs = [rot @ q + h[0] for q in vs]
            B.add(vs, fs, 'moss', B.norm_w(B.torso_w(h[0], ('body', 'spine'))), rng.uniform(0.8, 1.0))
    # the coat, where no mushroom stands
    B.shag('back', keep=lambda k: all(math.hypot(k['at'].x - p.x, k['at'].y - p.y) > 0.5 * r + 0.3 for p, r in places[:5]),
           cheap=True)


# ------------------------------------------------------------------------------------------------ back 4: bat wings

def back_batwings(B):
    """A bat wing on each wing bone (rest = half open). Laid out in the plane of the bone (a along it, b back from
    it): shoulder, elbow, wrist with a thumb claw, three fingers fanning from the wrist, the membrane scalloped
    between their tips and running back to the hide. Rigid on the wing bone but for the edge at the body."""
    V = B.V
    B.mat('wing', '#5a3d68', 0.8)
    B.mat('wing_bone', '#2a1a33', 0.7)
    for sy, bone in ((1, 'wing_L'), (-1, 'wing_R')):
        root, tip = B.bone_head(bone), B.bone_tail(bone)
        d = (tip - root).normalized()
        back = (B.BACK - d * B.BACK.dot(d)).normalized()
        up = d.cross(back) * sy
        if up.z < 0:
            up = -up

        def P(a, b, h=0.0):
            return root + d * a + back * b + up * h
        S = P(-0.6, 0.3, -0.5)
        E = P(4.6, -1.3, 0.5)
        Wr = P(9.3, -0.4, 0.9)
        F1a, T1 = P(14.2, 1.0, 0.7), P(18.6, 3.4, -0.2)
        F2a, T2 = P(13.4, 5.2, 0.4), P(15.6, 10.4, -0.7)
        F3a, T3 = P(10.2, 6.6, 0.2), P(10.0, 13.6, -1.0)
        K = P(4.6, 5.4, -0.5)
        I = P(0.8, 9.2, -1.6)

        def scal(p, q, pull):
            m = p.lerp(q, 0.5)
            return m.lerp(Wr, pull)
        M12, M23, M3I = scal(T1, T2, 0.26), scal(T2, T3, 0.26), T3.lerp(I, 0.5).lerp(K, 0.42)
        C12, C23 = F1a.lerp(F2a, 0.5) - up * 0.55, F2a.lerp(F3a, 0.5) - up * 0.55        # the membrane sags between
        vs = [S, E, Wr, F1a, T1, F2a, T2, F3a, T3, K, I, M12, M23, M3I, C12, C23]
        iS, iE, iW, i1a, i1, i2a, i2, i3a, i3, iK, iI, m12, m23, m3i, c12, c23 = range(16)
        tris = [(iW, i1a, c12), (iW, c12, i2a), (i1a, i1, m12), (i1a, m12, c12), (c12, m12, i2), (c12, i2, i2a),
                (iW, i2a, c23), (iW, c23, i3a), (i2a, i2, m23), (i2a, m23, c23), (c23, m23, i3), (c23, i3, i3a),
                (iW, i3a, iK), (i3a, i3, m3i), (i3a, m3i, iK), (iK, m3i, iI), (iE, iW, iK), (iS, iE, iK), (iS, iK, iI)]
        if sy < 0:
            tris = [(a, c, b) for a, b, c in tris]
        wb = {bone: 1}
        ws = [wb] * len(vs)
        ws[iS] = {'spine': 0.6, bone: 0.4}
        ws[iI] = {'body': 0.75, bone: 0.25}
        ws[iK] = {bone: 0.85, 'body': 0.15}
        ws[m3i] = {bone: 0.8, 'body': 0.2}
        cols = [0.8, 0.85, 0.9, 1.0, 1.0, 1.0, 1.0, 0.95, 1.0, 0.78, 0.7, 1.08, 1.08, 1.0, 0.86, 0.86]
        sheet(B, vs, tris, 'wing', ws, cols, thick=0.08)
        # the arm and the fingers
        v, f, ts = B.sweep(B.catmull([S, E, Wr], 3), lambda t: B.lerp(0.72, 0.46, t), 6, cap_tip=False)
        B.add(v, f, 'wing_bone', [{'spine': 0.6 * (1 - t / 0.25), bone: 1 - 0.6 * (1 - t / 0.25)} if t < 0.25 else wb
                                  for t in ts], 1.0)
        for mid, end, r0 in ((F1a, T1, 0.4), (F2a, T2, 0.36), (F3a, T3, 0.34)):
            v, f, ts = B.sweep(B.catmull([Wr, mid, end + (end - mid).normalized() * 0.5], 2),
                               lambda t, r0=r0: B.lerp(r0, 0.1, t), 4)
            B.add(v, f, 'wing_bone', wb, 1.0)
        v, f = B.sphere(Wr, (0.62, 0.62, 0.62), 6, 4)
        B.add(v, f, 'wing_bone', wb, 1.0)
        # the thumb claw on the wrist
        c0 = Wr + d * 0.2 - back * 0.3
        v, f, ts = B.sweep([c0, c0 - back * 1.0 + d * 0.4 + up * 0.3, c0 - back * 1.8 + d * 0.2 - up * 0.2],
                           lambda t: 0.32 * (1 - t) + 0.04, 4)
        B.add(v, f, 'claw', wb, 1.0)
    # the coat on the back, clear of the wing roots
    B.shag('back', keep=lambda k: not (k['at'].x > -0.5 and 1.2 < abs(k['at'].y) < 4.6))
    # two locks over the bald saddle (the default back has its moss there)
    for dx, dy in ((0.6, 0.5), (-1.6, -0.7)):
        h = B.top(-1.5 + dx, dy)
        B.clump(h[0] - h[1] * 0.5, V(-1, dy * 0.3, 0.3), 5.6, 2.8, (B.GRAV + B.BACK * 0.3).normalized(),
                B.norm_w(B.torso_w(h[0], ('body', 'spine'))), shade=0.98, curl=0.3, nrm=h[1], thick=0.56, coat=0.7)


PARTS = {
    'neck_1_mane': neck_mane,
    'neck_2_collar': neck_collar,
    'neck_3_long': neck_long,
    'neck_4_frill': neck_frill,
    'back_1_plates': back_plates,
    'back_2_shell': back_shell,
    'back_3_mushrooms': back_mushrooms,
    'back_4_batwings': back_batwings,
}
