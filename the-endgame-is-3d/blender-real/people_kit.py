# The Endgame is 3D, real look: what critters_people.py and king.py share (docs/SPEC-REAL.md, round 2).
#
# Not a script to run. The townsfolk and the King are the heroes' race of people: they are built with heroes_kit.py
# (imported, read-only: the rig, the mesh builder, the anatomy). What is here on top of it:
#   - the gear helpers of heroes.py that these figures need (belt, pouch, skirt, panel, mantle, beard, locks ...),
#     copied: heroes.py is a script that builds all nine heroes when it is imported
#   - finish_fig(): heroes_kit.finish() made general: any mesh and armature name, bones renamed for the export (the
#     toon townsfolk call the hips `body`), any set of clips at any frame rate, colour tints that may change a hue
#   - make_clips(), stills()

import bpy, bmesh, math, os, sys
from mathutils import Matrix, Vector, Euler

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from heroes_kit import *   # noqa: E402,F401,F403
import heroes_kit as HK    # noqa: E402

TAU = 2 * pi


def shade(hexc, k):
    h = hexc.lstrip('#')
    c = [int(h[i:i + 2], 16) for i in (0, 2, 4)]
    kk = (k, k, k) if isinstance(k, (int, float)) else k
    return '#%02x%02x%02x' % tuple(max(0, min(255, int(c[i] * kk[i]))) for i in range(3))


def ratio(to_hex, base_hex):
    """The vertex-colour tint that turns a material authored at base_hex into to_hex (linear, per channel)."""
    a, b = lin(to_hex), lin(base_hex)
    return tuple(a[i] / max(b[i], 1e-4) for i in range(3))


# ------------------------------------------------------------------------------------------------ gear (from heroes.py)

def belt(B, o, z=3.62, h=0.22, grow=0.08, mat='belt', buckle='gold', n=16, lite=False):
    torso_shell(B, o, z - h / 2, z + h / 2, grow, mat, n=n, zs=[z - h / 2, z + h / 2], lip=0.04)
    if buckle:
        p = torso_pt(o, z, 0, grow)
        B.box(p + V((0.02, 0, 0)), (0.07, 0.34, h + 0.12), buckle, W_body, bevel=0 if lite else 0.025)
        B.box(p + V((0.045, 0, 0)), (0.05, 0.18, h - 0.04), 'leather_dark', W_body)


def pouch(B, o, a, z, mat='leather', k=1.0, grow=0.1, stud='gold', lite=False):
    p, n = torso_pt(o, z, a, grow), torso_n(o, z, a)
    rz = math.degrees(math.atan2(n.y, n.x))
    B.box(p + n * 0.1 * k + V((0, 0, -0.06 * k)), (0.22 * k, 0.3 * k, 0.36 * k), mat, W_body, rot=(0, 0, rz), bevel=0.05 * k)
    B.box(p + n * 0.13 * k + V((0, 0, 0.08 * k)), (0.2 * k, 0.33 * k, 0.16 * k), mat, W_body, rot=(0, 0, rz),
          bevel=0 if lite else 0.04 * k, tint=0.8)
    if stud:
        B.sphere(p + n * 0.24 * k + V((0, 0, 0.02 * k)), 0.03 * k, stud, W_body, seg=(5, 3))


def baldric(B, o, a0, z0, a1, z1, width=0.2, mat='strap', grow=0.085, n=9, thick=0.045, w=W_body, **kw):
    pts = [torso_pt(o, mix(z0, z1, i / (n - 1)), mix(a0, a1, i / (n - 1)), grow) for i in range(n)]
    nrm = [torso_n(o, mix(z0, z1, i / (n - 1)), mix(a0, a1, i / (n - 1))) for i in range(n)]
    B.ribbon(pts, nrm, width, thick, mat, w, **kw)


def drape_pt(o, z, a, grow, flare, u, ripple=0.0, zref=3.18):
    """A point of cloth hanging round the body: on the torso above the hips, falling from the hips below them."""
    p = torso_pt(o, max(z, zref), a, grow)
    d = V((p.x, p.y, 0))
    L = d.length
    d /= L
    q = d * (L + flare * u + ripple)
    q.z = z
    return q


def skirt(B, o, z_top, z_bot, mat, grow=0.08, flare=0.35, folds=7, amp=0.05, n=24, rows=6, w=None, thick=0.05,
          phase=0.0, ragged=0.0, **kw):
    """Cloth all round, waist to hem, with folds that deepen toward the hem and a hem with thickness."""
    def ring(z, g, u, last=False):
        r = []
        for i in range(n):
            a = 2 * pi * i / n
            p = drape_pt(o, z, a, g, flare, u ** 0.9, amp * u * math.cos(folds * a + phase))
            if last and ragged:
                p.z -= ragged * (0.5 + 0.5 * math.sin(i * 2.4 + phase * 3)) * (1 if i % 2 else 0.3)
            r.append(p)
        return r
    zs = [mix(z_top, z_bot, (i / (rows - 1))) for i in range(rows)]
    us = [i / (rows - 1) for i in range(rows)]
    outer = [ring(z, grow, u, i == rows - 1) for i, (z, u) in enumerate(zip(zs, us))]
    inner = [ring(z, grow - thick, u, i == 0) for i, (z, u) in enumerate(zip(reversed(zs), reversed(us)))]
    return B.loft(outer + inner[:max(2, rows // 2)], mat, w or W_skirt(z_top), caps=(False, False), **kw)


def hem_band(B, o, z_top, z_bot, mat, span, grow=0.11, flare=0.35, folds=7, amp=0.05, n=24, phase=0.0, w=None, thick=0.06, **kw):
    """A band lying on a skirt (span = that skirt's (top, bottom)): a border, a fur hem."""
    def ring(z, g):
        u = clamp((span[0] - z) / (span[0] - span[1]))
        return [drape_pt(o, z, 2 * pi * i / n, g, flare, u ** 0.9, amp * u * math.cos(folds * 2 * pi * i / n + phase))
                for i in range(n)]
    rings = [ring(z_top, grow - thick), ring(z_top, grow), ring(z_bot, grow), ring(z_bot, grow - thick)]
    return B.loft(rings, mat, w or W_skirt(span[0]), caps=(False, False), **kw)


def panel(B, o, ac, aw, z_top, z_bot, mat, grow=0.1, flare=0.1, cols=5, rows=7, thick=0.05, taper=0.0, w=None,
          folds=0, amp=0.0, phase=0.0, point=0.0, zref=3.18, ragged=0.0, span=None, back=None, **kw):
    """A hanging panel of cloth (an apron, a cape): centred at angle ac (0 front, pi back), half-angle aw.
    span: (top, bottom) of the cloth this one is a border on, so it flares and folds with it. back(u, v): a push
    along -X (a train that trails on the ground)."""
    grid = []
    for r in range(rows):
        u = r / (rows - 1)
        z = mix(z_top, z_bot, u)
        row = []
        for c in range(cols):
            v = c / (cols - 1) * 2 - 1
            a = ac + v * aw * (1 - taper * u)
            uu = u if span is None else clamp((span[0] - z) / (span[0] - span[1]))
            rip = amp * uu * math.cos(folds * a + phase) if folds else 0.0
            p = drape_pt(o, z, a, grow, flare, uu ** 0.9, rip, zref=zref)
            if r == rows - 1:
                p.z -= point * (1 - abs(v)) + ragged * (0.5 + 0.5 * math.sin(c * 2.3 + phase)) * (c % 2)
            if back:
                p.x -= back(uu, v)
            row.append(p)
        grid.append(row)
    return B.sheet(grid, thick, mat, w or W_skirt(min(z_top, 3.6)), **kw)


def ring_tube(B, c, rot, rx, ry, z, r, mat, w, seg=14, sub=6, **kw):
    B.push(c, rot)
    B.tube([(rx * math.cos(2 * pi * k / seg), ry * math.sin(2 * pi * k / seg), z) for k in range(seg)], r, mat, w, seg=sub,
           loop=True, **kw)
    B.pop()


def w_mantle(p):
    """Cloth lying on the shoulders: the chest, and some of the arm where it hangs over one."""
    k = sstep(0.8, 1.35, abs(p.y)) * 0.45 * sstep(5.25, 4.7, p.z)
    d = {b: x * (1 - k) for b, x in W_body(p).items()}
    d['arm_L' if p.y > 0 else 'arm_R'] = k
    return d


def mantle(B, mat, rows, seg=18, scallop=0.0, dip=0.0, edge=None, edge_r=0.04, w=w_mantle, **kw):
    """A cape over the shoulders, neck to its edge: rows = [(z, rx, ry, cx)], the last one turned under.
    scallop: a wavy edge; dip: the edge hangs lower at the front and back. Returns the rings."""
    rings = []
    zl = rows[-2][0]
    for j, (z, rx, ry, cx) in enumerate(rows):
        low = j >= len(rows) - 2
        r = []
        for i in range(seg):
            a = 2 * pi * i / seg
            dz = (scallop * math.cos(seg / 2 * a) - dip * abs(math.cos(a)) ** 1.5) if low else \
                (-dip * 0.5 * abs(math.cos(a)) ** 1.5 if z < zl + 0.45 else 0.0)
            r.append(V((cx + rx * spow(math.cos(a), 0.85), ry * spow(math.sin(a), 0.85), z + dz)))
        rings.append(r)
    B.loft(rings, mat, w, **kw)
    if edge:
        B.tube(rings[-2], edge_r, edge, w, seg=5, loop=True)
    return rings


def frame_from(origin, z, x):
    z = V(z).normalized()
    x = V(x)
    x = (x - z * x.dot(z)).normalized()
    y = z.cross(x)
    m = Matrix.Identity(4)
    for i in range(3):
        m[i][0], m[i][1], m[i][2], m[i][3] = x[i], y[i], z[i], origin[i]
    return m


def beard(B, mat='hair', length=0.6, width=0.27, full=True, mous=True, mous_r=0.045, droop=0.0):
    z = HC.z
    if full:
        B.sphere((HC.x + 0.1, 0, z - 0.5), (0.3, 0.335, 0.22), mat, 'head', seg=(10, 6), jit=0)
        for s in (1, -1):   # up the jaw to the ear
            B.sphere((HC.x + 0.02, 0.33 * s, z - 0.33), (0.17, 0.09, 0.2), mat, 'head', seg=(8, 5), rot=(0, 25, 0), jit=0)
    fx = face_x(0, -0.55)
    if length > 0:
        B.tube([(fx - 0.06, 0, z - 0.5), (fx - 0.02, 0, z - 0.66), (fx - 0.04, 0, z - 0.66 - length * 0.5),
                (fx - 0.07, 0, z - 0.66 - length)],
               [(width, 0.12), (width * 0.95, 0.15), (width * 0.62, 0.11), (0, 0)], mat, 'head', seg=8, up=(0, 1, 0), jit=0)
    if mous:
        for s in (1, -1):
            x0 = face_x(0.03 * s, -0.33)
            B.tube([(x0 + 0.01, 0.02 * s, z - 0.335), (face_x(0.13 * s, -0.37) + 0.015, 0.13 * s, z - 0.37),
                    (face_x(0.21 * s, -0.47 - droop) + 0.0, (0.21 + droop * 0.3) * s, z - 0.47 - droop)],
                   [mous_r, mous_r, mous_r * 0.45], mat, 'head', seg=5, jit=0)


def w_hair(p):
    k = sstep(HC.z - 0.35, HC.z - 1.0, p.z) * 0.5
    return {'head': 1 - k, 'chest': k}


def locks(B, mat, pts_list, r=0.1, w=w_hair, flat=0.6, tip=0.75):
    for pts in pts_list:
        n = len(pts)
        B.tube([HC + V(p) for p in pts], [r * (1 - tip * (i / (n - 1)) ** 2) for i in range(n)], mat, w, seg=5, flat=flat,
               jit=0.1)


def hair_back(B, mat='hair', length=1.0, width=0.4):
    """Long hair down the back of the neck, as one tapering fall."""
    B.tube([HC + V(p) for p in ((-0.4, 0, 0.12), (-0.56, 0, -0.2), (-0.6, 0, -0.2 - length * 0.5), (-0.54, 0, -0.2 - length))],
           [(width * 0.9, 0.14), (width, 0.16), (width * 0.85, 0.12), (width * 0.35, 0.04)], mat, w_hair, seg=8, up=(0, 1, 0),
           jit=0.06, power=2.6)


def helm_band(B, z, grow, r, mat, n=14):
    B.tube(head_ring(z, grow, n), r, mat, 'head', seg=5, loop=True)


# ------------------------------------------------------------------------------------------------ light anatomy
# Townsfolk stand in crowds at 2 000 to 3 000 triangles each (a hero has 4 000 to 7 000): the heroes' forms from the
# same tables and centre lines, with fewer sections. The King uses the kit's own.

def head_lite(B, skin='skin', brows='hair', nose=1.0, stern=1.0, n=10, mouth=True):
    """heroes_kit.head() at about a third of its triangles: the same skull, jaw, nose, brow, ears and small eyes."""
    rings = [head_ring(zz, n=n) for zz in (-0.64, -0.575, -0.44, -0.28, -0.1, 0.08, 0.26, 0.42, 0.535)]
    B.loft(rings + [[V((HC.x - 0.02, 0, HC.z + HEAD_TOP))]], skin, 'head', jit=0)
    z = HC.z
    B.tube([(face_x(0, 0.05) - 0.03, 0, z + 0.05), (face_x(0, -0.08) + 0.045 * nose, 0, z - 0.08),
            (face_x(0, -0.2) + 0.115 * nose, 0, z - 0.2), (face_x(0, -0.27) - 0.01, 0, z - 0.275)],
           [(0.045, 0.05), (0.05, 0.06), (0.062, 0.088), (0.03, 0.06)], skin, 'head', seg=5, up=(1, 0, 0), jit=0)
    for s in (1, -1):
        y = 0.185 * s
        ex = face_x(y, 0.0)
        # the brow's shelf, low over the eye (it is the upper lid too)
        B.sphere((face_x(y, 0.075) - 0.035, y, z + 0.085 - 0.012 * stern), (0.08, 0.15, 0.055), skin, 'head', seg=(6, 3),
                 rot=((14 * stern - 6) * s, 0, 0), jit=0)
        B.sphere((ex - 0.035, y, z + 0.0), (0.045, 0.088, 0.046), 'sclera', 'head', seg=(5, 3), jit=0)
        B.sphere((ex - 0.012, y - 0.008 * s, z + 0.0), (0.028, 0.042, 0.043), 'eye', 'head', seg=(5, 3), jit=0)
        if brows:
            B.tube([(face_x(0.07 * s, 0.1) + 0.012, 0.07 * s, z + 0.145 - 0.05 * stern), (face_x(0.2 * s, 0.135) + 0.014, 0.2 * s, z + 0.155 - 0.02 * stern),
                    (face_x(0.32 * s, 0.1) + 0.006, 0.32 * s, z + 0.1)], [0.026, 0.03, 0.016], brows, 'head', seg=4, jit=0)
        ey = rows_at(HK.HEAD, -0.06)[2] * s
        B.sphere((HC.x - 0.03, ey + 0.012 * s, z - 0.06), (0.075, 0.035, 0.115), skin, 'head', seg=(6, 3), rot=(0, -12, 12 * s), jit=0)
    if mouth:
        B.sphere((face_x(0, -0.4) - 0.012, 0, z - 0.4), (0.035, 0.125, 0.026), 'skin_lip', 'head', seg=(6, 3), jit=0)
        B.sphere((face_x(0, -0.445) - 0.018, 0, z - 0.445), (0.035, 0.1, 0.03), skin, 'head', seg=(6, 3), jit=0)
    B.sphere((face_x(0, -0.56) - 0.07, 0, z - 0.555), (0.085, 0.12, 0.075), skin, 'head', seg=(6, 3), jit=0)


def neck_lite(B, o, skin='skin', n=8):
    B.loft([torso_ring(o, 5.08, -0.03, n)] + [torso_ring(o, zz, 0.0, n) for zz in (5.24, 5.42, 5.56)], skin, W_body, jit=0,
           caps=(False, False))


def hair_cap_lite(B, mat='hair', grow=0.05, line=0.0, nape=-0.44, cols=8, **kw):
    """Hair as one layer over the skull, turned in at its edge (no inner side: half heroes_kit.hair_cap)."""
    grid = []
    zs = (0.56, 0.44, 0.28, 0.1, -0.1, -0.28, nape)
    for z in zs:
        af = tab(HK.HAIRLINE, z - line if z > 0.2 else z)
        grid.append([head_pt(z, mix(af, 2 * pi - af, c / (cols - 1)), grow) for c in range(cols)])
    grid.append([head_pt(nape - 0.02, mix(tab(HK.HAIRLINE, nape), 2 * pi - tab(HK.HAIRLINE, nape), c / (cols - 1)), 0.0) for c in range(cols)])
    top = V((HC.x - 0.02, 0, HC.z + HEAD_TOP + grow))
    bm2 = bmesh.new()
    vs = [[bm2.verts.new(p) for p in row] for row in grid]
    tv = bm2.verts.new(top)
    for k in range(cols - 1):
        bm2.faces.new((tv, vs[0][k], vs[0][k + 1]))
    for a, b in zip(vs, vs[1:]):
        for k in range(cols - 1):
            bm2.faces.new((a[k], b[k], b[k + 1], a[k + 1]))
    # the hairline: each side's edge turned in to the scalp
    for side in (0, cols - 1):
        prev = None
        for r, z in enumerate(zs):
            af = tab(HK.HAIRLINE, z - line if z > 0.2 else z)
            q = bm2.verts.new(head_pt(z, af if side == 0 else 2 * pi - af, 0.0))
            if prev is not None:
                bm2.faces.new((vs[r - 1][side], prev, q, vs[r][side]))
            else:
                bm2.faces.new((tv, q, vs[r][side]))
            prev = q
    return B.merge(bm2, mat, 'head', jit=0, **kw)


def limb_seg(B, o, kind, s, ts, grow, mat, seg=6, flare=None, w=None, **kw):
    """A layer of a leg ('leg') or an arm ('arm') through the stations ts only (heroes_kit's leg_tube / arm_tube
    take every station between two ends)."""
    P, R, W = (leg_P, HK.LEG_R, W_leg) if kind == 'leg' else (arm_P, HK.ARM_R, W_arm)
    pts = [P(s, t) for t in ts]
    rad = [tab(R, t) * o.bulk + grow + (flare(t) if flare else 0) for t in ts]
    return B.tube(pts, rad, mat, w or W(s), seg=seg, up=(1, 0, 0), **kw)


def boot_lite(B, o, s, mat='boots', sole='leather_dark', top=1.25, grow=0.07, toe=0.0, seg=8, cuff=None):
    """heroes_kit.boot() with fewer sections."""
    S = 'shin_L' if s > 0 else 'shin_R'
    y = 0.47 * s
    limb_seg(B, o, 'leg', s, [top, (top + 2.03) / 2, 2.03], grow, mat, seg=seg)
    rings = []
    for x, hw, h, zc in ((-0.36, 0.10, 0.20, 0.24), (-0.28, 0.24, 0.5, 0.31), (0.05, 0.28, 0.6, 0.35),
                         (0.5, 0.3, 0.38, 0.23), (0.8 + toe, 0.25, 0.27, 0.175), (0.93 + toe, 0.12, 0.15, 0.14)):
        ring = []
        for k in range(seg):
            a = 2 * pi * k / seg
            zz = zc + spow(math.sin(a), 0.75) * h / 2
            ring.append(V((x, y + spow(math.cos(a), 0.8) * hw, max(zz, 0.05))))
        rings.append(ring)
    B.loft(rings, mat, S)
    B.box((0.24 + toe / 2, y, 0.04), (1.12 + toe, 0.47, 0.08), sole, S)
    if cuff:
        p0, p1 = leg_P(s, top - 0.04), leg_P(s, top + 0.14)
        r = tab(HK.LEG_R, top) * o.bulk + grow
        B.tube([p0, p1], [r + 0.08, r + 0.05], cuff, W_leg(s), seg=seg, up=(1, 0, 0))


def open_hand_lite(B, s, mat='skin', k=1.0):
    Hn = 'hand_L' if s > 0 else 'hand_R'
    w = V((0.02, 1.385 * s, 2.98))
    pts = [w, w + V((0.02, 0.012 * s, -0.2 * k)), w + V((0.05, 0.0, -0.44 * k)), w + V((0.1, -0.05 * s, -0.63 * k))]
    B.tube(pts, [(0.15 * k, 0.085 * k), (0.2 * k, 0.085 * k), (0.185 * k, 0.07 * k), (0.11 * k, 0.045 * k)], mat, Hn, seg=6,
           up=(1, 0, 0))
    B.tube([w + V((0.12, -0.02 * s, -0.12 * k)), w + V((0.27, -0.06 * s, -0.27 * k)), w + V((0.3, -0.09 * s, -0.43 * k))],
           [0.075 * k, 0.07 * k, 0.045 * k], mat, Hn, seg=4)


def fist_lite(B, s, frame, mat='skin', k=1.0):
    Hn = 'hand_L' if s > 0 else 'hand_R'
    B.push_m(frame)
    B.sphere((0, 0, 0), (0.19 * k, 0.2 * k, 0.22 * k), mat, Hn, seg=(6, 4))
    B.tube([(0.1 * k, -0.12 * s * k, 0.14 * k), (0.2 * k, -0.04 * s * k, 0.2 * k), (0.17 * k, 0.1 * s * k, 0.21 * k)],
           [0.085 * k, 0.08 * k, 0.06 * k], mat, Hn, seg=4)
    B.pop()


# ------------------------------------------------------------------------------------------------ clips

def make_clips(arm, clips, base, names=None, scale=1.0):
    """clips: {name: [(frame, pose)]} in heroes_kit.make_clip's pose language, with the kit's bone names (names maps
    them to the armature's). Every bone gets rotation, location and scale on every key. Returns the actions."""
    names = names or {}
    acts = []
    for cname, keys in clips.items():
        act = bpy.data.actions.new(cname)
        act.use_fake_user = True
        arm.animation_data.action = act
        prev = {}
        for f, pose in keys:
            for b in BONE_NAMES:
                bn = names.get(b, b)
                pb = arm.pose.bones[bn]
                pb.rotation_mode = 'QUATERNION'
                deg = pose[b + '!'] if (b + '!') in pose else add(base.get(b, (0, 0, 0)), pose.get(b, (0, 0, 0)))
                q = pose_quat(arm, bn, deg)
                if b in prev and prev[b].dot(q) < 0:
                    q.negate()
                prev[b] = q
                pb.rotation_quaternion = q
                pb.keyframe_insert('rotation_quaternion', frame=f, group=bn)
                pb.location = pose_loc(arm, bn, tuple(x * scale for x in pose.get(b + '@', (0, 0, 0))))
                pb.keyframe_insert('location', frame=f, group=bn)
                pb.scale = (1, 1, 1)
                pb.keyframe_insert('scale', frame=f, group=bn)
        act.use_frame_range = True
        act.frame_start, act.frame_end = keys[0][0], keys[-1][0]
        acts.append(act)
    arm.animation_data.action = None
    for a in acts:   # every action stashed in its own NLA track so the exporter sees them all
        tr = arm.animation_data.nla_tracks.new()
        tr.name = a.name
        tr.strips.new(a.name, int(a.frame_range[0]), a)
        tr.mute = True
    arm.animation_data.action = acts[0]
    return acts


# ------------------------------------------------------------------------------------------------ finish

HARD2 = HK.HARD + ('tool', 'load_barrels', 'crown')
NO_DYE = ('metal', 'gold', 'blade', 'skin', 'glow', 'eye', 'sclera', 'gem', 'tool', 'crown')
DUSTY = ('cloth', 'boots', 'leather', 'fur', 'robe', 'cape')


def finish_fig(B, mesh_name, rig_name, colors, clips, base, scale=1.0, names=None, fps=24, glow=None, ao=True,
               ao_strength=0.62, props=None):
    """The builder's mesh → a skinned object `mesh_name` on armature `rig_name`, with the clips. colors: {material:
    hex}; glow: {material: (hex, strength)}; names: kit bone name → exported bone name; props: {material: {custom
    property: value}}. Returns (armature, object, triangles, actions)."""
    sc = bpy.context.scene
    sc.render.fps = fps
    names = names or {}
    bm = B.bm
    fig = scale
    scale = scale * FIG
    low = [BI[b] for b in LOWER]
    for v in bm.verts:
        d = v[B.dl]
        wl = sum(d[i] for i in low if i in d)
        v.co.z = wl * leg_z(v.co.z) + (1 - wl) * (v.co.z + LEG_UP)
        v.co *= scale
    for e in bm.edges:   # hard materials get split normals at their edges; cloth and skin stay soft
        if len(e.link_faces) != 2:
            continue
        mn = B.mats[e.link_faces[0].material_index]
        lim = 34 if mn.startswith(HARD2) else 52 if mn.startswith(HK.MID) else 78
        if e.link_faces[0].material_index != e.link_faces[1].material_index:
            lim = min(lim, 50)
        if e.calc_face_angle(0) > math.radians(lim):
            e.smooth = False
    me = bpy.data.meshes.new(mesh_name)
    bm.to_mesh(me)
    bm.free()
    glow = glow or {}
    props = props or {}
    for name in B.mats:
        if name in glow:
            me.materials.append(mat(name, glow[name][0], emit=glow[name][0], emit_strength=glow[name][1]))
        else:
            me.materials.append(mat(name, colors[name], **props.get(name, {})))
    ob = bpy.data.objects.new(mesh_name, me)
    sc.collection.objects.link(ob)
    for b in BONE_NAMES:
        ob.vertex_groups.new(name=names.get(b, b))
    # vertex colours: each part's tint, a ground-to-top gradient, uneven dye, dust at the hems, then baked AO
    tint = [tuple(d.vector) for d in me.attributes['tint'].data]
    H = 6.4 * scale / FIG

    def fn(co, n, vi, mn):
        t = tint[vi]
        if mn.startswith(('glow', 'eye', 'sclera')):
            return (1, 1, 1)
        g = 0.84 + 0.16 * sstep(0.0, 2.6 * scale, co.z) + 0.05 * max(0.0, n.z) * sstep(3.0 * scale, H, co.z)
        r, gg, b = t[0] * g, t[1] * g, t[2] * g
        if not mn.startswith(NO_DYE):
            nz = math.sin(co.x * 5.1 + co.z * 3.3) * math.sin(co.y * 4.7 - co.z * 2.9) + 0.5 * math.sin(co.x * 11 + co.y * 13 + co.z * 9)
            k = 1 - 0.05 * (nz + 1)
            r, gg, b = r * k, gg * k, b * k
        if mn.startswith(DUSTY):
            d = 1 - sstep(0.15 * scale, 1.1 * scale, co.z)      # road dust low down
            r, gg, b = r * (1 - 0.10 * d), gg * (1 - 0.16 * d), b * (1 - 0.26 * d)
        return (min(r, 1), min(gg, 1), min(b, 1))
    paint(ob, fn)
    me.attributes.remove(me.attributes['tint'])
    if ao:
        bake_ao([ob], samples=20, dist=1.3 * scale, strength=ao_strength, floor_z=0.0, bias=0.015)
    ca = me.color_attributes['Color']
    mats = [s.material.name for s in ob.material_slots]
    for poly in me.polygons:
        keep = mats[poly.material_index].startswith(('glow', 'eye', 'sclera'))
        for li in poly.loop_indices:
            c = ca.data[li].color
            if keep:
                ca.data[li].color = (1, 1, 1, 1)
                continue
            m = max(c[0], c[1], c[2])      # nothing black, but a tint may change the hue (an apple in a basket)
            k = 0.36 / m if 1e-4 < m < 0.36 else 1.0
            ca.data[li].color = (max(c[0] * k, 0.06), max(c[1] * k, 0.06), max(c[2] * k, 0.06), 1)
    # the rig
    ad = bpy.data.armatures.new(rig_name)
    arm = bpy.data.objects.new(rig_name, ad)
    sc.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    for name, h, t, par in BONES:
        eb = ad.edit_bones.new(names.get(name, name))
        up = (lambda p: V((p[0], p[1], leg_z(p[2])))) if name in LOWER else (lambda p: V((p[0], p[1], p[2] + LEG_UP)))
        eb.head = up(h) * scale
        eb.tail = up(t) * scale
        eb.roll = 0
        if par:
            eb.parent = ad.edit_bones[names.get(par, par)]
            eb.use_connect = False
    bpy.ops.object.mode_set(mode='OBJECT')
    ob.parent = arm
    mod = ob.modifiers.new('rig', 'ARMATURE')
    mod.object = arm
    arm.animation_data_create()
    acts = make_clips(arm, clips, base, names, fig * FIG)
    tris = sum(len(p.vertices) - 2 for p in me.polygons)
    return arm, ob, tris, acts


def tris_by_material(ob):
    per = {}
    me = ob.data
    for p in me.polygons:
        n = me.materials[p.material_index].name
        per[n] = per.get(n, 0) + len(p.vertices) - 2
    return per


# ------------------------------------------------------------------------------------------------ look-dev stills

def contact(paths, out, cols):
    """Tiles PNGs of one size into a contact sheet."""
    import numpy as np
    tiles = []
    for p in paths:
        im = bpy.data.images.load(p)
        w, h = im.size
        tiles.append(np.array(im.pixels[:], dtype=np.float32).reshape(h, w, 4))
        bpy.data.images.remove(im)
    h, w = tiles[0].shape[:2]
    rows = (len(tiles) + cols - 1) // cols
    big = np.zeros((rows * h, cols * w, 4), dtype=np.float32)
    big[..., 3] = 1
    for i, t in enumerate(tiles):
        r, c = rows - 1 - i // cols, i % cols
        big[r * h:(r + 1) * h, c * w:(c + 1) * w] = t
    im = bpy.data.images.new('sheet', cols * w, rows * h)
    im.pixels = big.ravel()
    im.filepath_raw = out
    im.file_format = 'PNG'
    im.save()
    bpy.data.images.remove(im)


def hide_roles(ob, hidden):
    """Stills only: the engine hides some roles per variant; here their faces are pushed far under the ground."""
    me = ob.data
    names = [m.name for m in me.materials]
    if '_rest' not in ob:
        ob['_rest'] = [c for v in me.vertices for c in v.co]
    rest = ob['_rest']
    for v in me.vertices:
        v.co = rest[v.index * 3:v.index * 3 + 3]
    for p in me.polygons:
        if names[p.material_index] in hidden:
            for vi in p.vertices:
                me.vertices[vi].co.z = rest[vi * 3 + 2] - 500
    me.update()


def stills(tag, arm, ob, acts, out, poses, height=6.4, hidden=(), face=True, wide=1.0, dead_x=-3.0):
    """<tag>_turn.png (front, side, back), <tag>_face.png, <tag>_poses.png (poses: [(clip, frame)])."""
    preview_vertex_colors([ob])
    if not bpy.data.objects.get('studio_floor'):
        studio()
        bpy.context.scene.view_settings.view_transform = 'Standard'
    if hidden:
        hide_roles(ob, hidden)
    by = {a.name: a for a in acts}
    set_clip(arm, by['idle'], 0)
    tmp = os.path.join(out, '_tmp')
    os.makedirs(tmp, exist_ok=True)
    mid = height * 0.55
    d = 22 * height / 6.4 * wide
    ps = [shoot(os.path.join(tmp, '%s_front.png' % tag), target=(0, 0, mid), dist=d, yaw=28, pitch=8, lens=70, size=(640, 860)),
          shoot(os.path.join(tmp, '%s_side.png' % tag), target=(0, 0, mid), dist=d, yaw=-80, pitch=6, lens=70, size=(640, 860)),
          shoot(os.path.join(tmp, '%s_back.png' % tag), target=(0, 0, mid), dist=d, yaw=205, pitch=14, lens=70, size=(640, 860)),
          shoot(os.path.join(tmp, '%s_game.png' % tag), target=(0, 0, mid), dist=d * 1.1, yaw=-60, pitch=52, lens=70, size=(640, 860))]
    contact(ps, os.path.join(out, '%s_turn.png' % tag), 4)
    if face:
        shoot(os.path.join(out, '%s_face.png' % tag), target=(0, 0, height * 0.94), dist=9 * height / 6.4, yaw=22, pitch=4, lens=85,
              size=(700, 700))
    if poses:
        ps = []
        for cname, fr in poses:
            set_clip(arm, by[cname], fr)
            dead = cname == 'death' and fr > by[cname].frame_range[1] * 0.5
            ps.append(shoot(os.path.join(tmp, '%s_%s_%d.png' % (tag, cname, fr)), target=(dead_x * 0.5 if dead else 0.5, 0, 1.2 if dead else mid),
                            dist=d * 1.25, yaw=40, pitch=24 if dead else 12, lens=70, size=(520, 600)))
        contact(ps, os.path.join(out, '%s_poses.png' % tag), 5 if len(ps) > 4 else len(ps))
        set_clip(arm, by['idle'], 0)
