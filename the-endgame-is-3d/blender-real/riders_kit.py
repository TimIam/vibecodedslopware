# The Endgame is 3D, real look: the modelling kit behind blender-real/riders.py (rider, horse, pet, voidwalker, imp).
#
# Not a script to run: riders.py imports it. What is here:
#   - the rig and clip code of the toon script (blender/riders.py), copied unchanged: make_armature, apply_pose, clip,
#     merge, seq, S, C ... so the clips are written the same way (rotations about the armature's REST axes: +X
#     forward, +Y left, +Z up; ('y', +30) = pitch forward / swing a hanging limb back, ('x', +30) = roll left / lift
#     a hanging left limb outward, ('z', +30) = turn left)
#   - Kit: parts lofted from cross-sections (limbs, bodies, straps, locks of hair, draped sheets), each with a
#     material role, a weight FUNCTION of position (so every joint is blended) and a vertex-colour tint
#   - assemble(): culls faces buried inside other parts, blends the normals where parts of one body meet (so a
#     shoulder flows into a barrel without a crease), joins everything into one skinned mesh, writes COLOR_0
#     (tint x gradient x baked AO) and custom normals
#   - sheet(): contact sheets of previews in common_real's daylight studio

import bpy
import bmesh
import math
import os
import sys
from mathutils import Vector, Quaternion, Matrix
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
sys.path.append(os.path.join(os.path.dirname(HERE), 'blender'))
import common_real as cr  # noqa: E402
import eyecap  # noqa: E402  (the toon folder's: a catch-light that lies on the eye)

FPS = 30
V = Vector
X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = FPS


def sstep(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    return a + (b - a) * t


def crom(rows, x):
    """Catmull-Rom through rows [(x, a, b, ...)] sorted by x: the interpolated (a, b, ...) at x (clamped)."""
    n = len(rows)
    if x <= rows[0][0]:
        return tuple(rows[0][1:])
    if x >= rows[-1][0]:
        return tuple(rows[-1][1:])
    i = 0
    while rows[i + 1][0] < x:
        i += 1
    p1, p2 = rows[i], rows[i + 1]
    p0 = rows[i - 1] if i > 0 else p1
    p3 = rows[i + 2] if i + 2 < n else p2
    t = (x - p1[0]) / (p2[0] - p1[0])
    out = []
    for k in range(1, len(p1)):
        m1 = (p2[k] - p0[k]) / max(p2[0] - p0[0], 1e-6) * (p2[0] - p1[0])
        m2 = (p3[k] - p1[k]) / max(p3[0] - p1[0], 1e-6) * (p2[0] - p1[0])
        t2, t3 = t * t, t * t * t
        out.append((2 * t3 - 3 * t2 + 1) * p1[k] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[k] + (t3 - t2) * m2)
    return tuple(out)


# ------------------------------------------------------------------------------------------------ sections

def ring(c, u, v, ru, rv, n=10, rv_dn=None, p=2.0, pinch=0.0, phase=0.0, a0=None, a1=None):
    """A cross-section: n points round c in the plane (u, v). ru: half-width along u; rv: radius toward +v, rv_dn
    toward -v (an egg). p: superellipse power (2 round, 3+ boxy). pinch: narrows the +v half (a ridge: withers, a
    spine). a0..a1 (degrees): an open arc instead of the closed loop (n points, both ends included)."""
    c = V(c)
    e = 2.0 / p
    out = []
    for i in range(n):
        if a0 is None:
            a = math.tau * i / n + phase
        else:
            a = math.radians(a0 + (a1 - a0) * i / (n - 1))
        ca, sa = math.cos(a), math.sin(a)
        x = math.copysign(abs(ca) ** e, ca)
        y = math.copysign(abs(sa) ** e, sa)
        r2 = rv if y >= 0 else (rv if rv_dn is None else rv_dn)
        r1 = ru * (1 - pinch * max(0.0, y) ** 2)
        out.append(c + u * (r1 * x) + v * (r2 * y))
    return out


def skin_sections(secs, cap0='fan', cap1='fan'):
    """A bmesh lofted through closed sections (lists of n points). cap: 'fan' (to the centroid), 'flat' (an n-gon),
    a Vector (a fan to that apex) or None."""
    bm = bmesh.new()
    n = len(secs[0])
    rows = [[bm.verts.new(p) for p in s] for s in secs]
    for a, b in zip(rows, rows[1:]):
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((a[i], a[j], b[j], b[i]))
    for cap, row, sec in ((cap0, rows[0], secs[0]), (cap1, rows[-1], secs[-1])):
        if cap is None:
            continue
        if cap == 'flat':
            bm.faces.new(row)
            continue
        apex = sum(sec, V((0, 0, 0))) / n if cap == 'fan' else V(cap)
        c = bm.verts.new(apex)
        for i in range(n):
            bm.faces.new((row[i], row[(i + 1) % n], c))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    # (a closed loft: the sign of its volume says for certain which way is out; thin curved slabs fool the guess)
    if cap0 is not None and cap1 is not None and bm.calc_volume(signed=True) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    return bm


def path_frames(pts, ref):
    """Tangent t, side u and 'up' v at each point of a path. ref: roughly the direction v should take (v is ref made
    perpendicular to the tangent; u = v x t)."""
    pts = [V(p) for p in pts]
    out = []
    for i, p in enumerate(pts):
        a = pts[max(i - 1, 0)]
        b = pts[min(i + 1, len(pts) - 1)]
        t = (b - a).normalized()
        r = V(ref(i, p) if callable(ref) else ref)
        v = (r - t * r.dot(t))
        v = v.normalized() if v.length > 1e-6 else t.orthogonal().normalized()
        u = v.cross(t).normalized()
        out.append((t, u, v))
    return out


# ------------------------------------------------------------------------------------------------ weights

def chain(stops, axis='z'):
    """A weight function blending bones along an axis: stops = [bone0, (t1, soft1), bone1, (t2, soft2), bone2 ...]
    with t rising; bone0 owns everything below t1, bone1 from t1 to t2 ... each joint blended over +-soft.
    axis: 'x' | 'y' | 'z' or a function co -> t."""
    bones = stops[0::2]
    joints = stops[1::2]
    f = axis if callable(axis) else (lambda co, i='xyz'.index(axis): co[i])

    def w(co):
        t = f(co)
        ws = []
        for i in range(len(bones)):
            a = 1.0
            if i > 0:
                tj, s = joints[i - 1]
                a *= sstep((t - (tj - s)) / (2 * s))
            if i < len(bones) - 1:
                tj, s = joints[i]
                a *= 1 - sstep((t - (tj - s)) / (2 * s))
            ws.append(a)
        tot = sum(ws) or 1.0
        return [(b, x / tot) for b, x in zip(bones, ws) if x / tot > 1e-3]
    return w


def along(p0, p1):
    """co -> how far along p0..p1 (0 at p0, 1 at p1), for chain(axis=...)."""
    p0, p1 = V(p0), V(p1)
    d = p1 - p0
    L2 = d.length_squared
    return lambda co: (V(co) - p0).dot(d) / L2


def wmix(wa, wb, k):
    """Blend two weight functions (or bone names): k(co) in 0..1 is the share of wb."""
    fa = wa if callable(wa) else (lambda co: [(wa, 1.0)])
    fb = wb if callable(wb) else (lambda co: [(wb, 1.0)])

    def w(co):
        t = max(0.0, min(1.0, k(co) if callable(k) else k))
        acc = {}
        for b, x in fa(co):
            acc[b] = acc.get(b, 0) + x * (1 - t)
        for b, x in fb(co):
            acc[b] = acc.get(b, 0) + x * t
        return [(b, x) for b, x in acc.items() if x > 1e-3]
    return w


# ------------------------------------------------------------------------------------------------ the kit

class Kit:
    """Collects parts. pal: material role -> hex or (hex, {emit, emit_strength, ...})."""

    def __init__(self, pal, margin=0.03):
        self.pal = pal
        self.parts = []
        self.margin = margin

    def material(self, m):
        spec = self.pal[m]
        if isinstance(spec, tuple):
            return cr.mat(m, spec[0], **spec[1])
        return cr.mat(m, spec)

    def add(self, bm, m, w, sharp=None, flat=False, soft=None, tint=None, cull=True, closed=True):
        """bm → a part. m: material role. w: a bone name or co -> [(bone, weight)]. sharp: split edges sharper than
        this many degrees (hard materials); flat: every face its own. soft: parts sharing this tag get their normals
        blended where they meet (a tag, or (tag, reach) for small features). tint: vertex-colour multiplier, a grey, an (r, g, b) or co -> (r, g, b).
        cull: its buried faces may be removed; closed: it is a closed volume that can bury others."""
        if flat:
            bmesh.ops.split_edges(bm, edges=bm.edges[:])
        elif sharp is not None:
            ang = math.radians(sharp)
            es = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > ang]
            if es:
                bmesh.ops.split_edges(bm, edges=es)
        me = bpy.data.meshes.new('part')
        bm.to_mesh(me)
        bm.free()
        ob = bpy.data.objects.new('part', me)
        bpy.context.scene.collection.objects.link(ob)
        me.materials.append(self.material(m))
        for p in me.polygons:
            p.use_smooth = True
        wf = w if callable(w) else (lambda co, b=w: [(b, 1.0)])
        weigh(ob, wf)
        sd = None
        if isinstance(soft, tuple):
            soft, sd = soft
        P = {'ob': ob, 'm': m, 'w': wf, 'soft': soft, 'soft_d': sd, 'tint': tint, 'cull': cull, 'closed': closed}
        self.parts.append(P)
        return P

    # ---- primitives

    def loft(self, secs, m, w, cap0='fan', cap1='fan', **kw):
        return self.add(skin_sections(secs, cap0, cap1), m, w, **kw)

    def limb(self, rows, m, w, n=10, u=X, v=Y, p=2.0, cap0='fan', cap1='fan', phase=0.0, **kw):
        """Rings in the plane (u, v): rows = [(centre, ru, rv)] or [(centre, ru, rv, rv_dn)]. The default plane is
        horizontal (u forward, v left): a leg, an arm, a torso, listed bottom to top or top to bottom."""
        secs = []
        for r in rows:
            secs.append(ring(r[0], u, v, r[1], r[2], n=n, rv_dn=r[3] if len(r) > 3 else None, p=p, phase=phase))
        return self.loft(secs, m, w, cap0, cap1, **kw)

    def tube(self, pts, radii, m, w, n=8, ref=Z, p=2.0, cap0='fan', cap1='fan', **kw):
        """A tube along a path. radii: per point r | (ru, rv) | (ru, rv, rv_dn); v is `ref` made perpendicular to
        the path, u = v x tangent."""
        fr = path_frames(pts, ref)
        secs = []
        for q, r, (t, u, v) in zip(pts, radii, fr):
            r = (r, r) if isinstance(r, (int, float)) else r
            secs.append(ring(q, u, v, r[0], r[1], n=n, rv_dn=r[2] if len(r) > 2 else None, p=p))
        return self.loft(secs, m, w, cap0, cap1, **kw)

    def lock(self, pts, width, thick, m, w, n=5, ref=Z, taper=None, **kw):
        """A lock of hair or fur: a flattened tube along pts that swells then comes to a point at the last one.
        ref: the direction its flat side faces."""
        k = len(pts)
        taper = taper or [0.55] + [1.0 - 0.75 * (i / (k - 2)) ** 1.6 for i in range(k - 2)] if k > 2 else [1.0]
        fr = path_frames(pts, ref)
        secs = []
        for i in range(k - 1):
            t, u, v = fr[i]
            secs.append(ring(pts[i], u, v, width * taper[i], thick * (0.6 + 0.4 * taper[i]), n=n))
        return self.loft(secs, m, w, 'fan', V(pts[-1]), **kw)

    def strap(self, pts, nrms, width, thick, m, w, **kw):
        """A flat band lying on a surface: pts along it, nrms the surface normals there."""
        pts = [V(p) for p in pts]
        secs = []
        for i, p in enumerate(pts):
            a = pts[max(i - 1, 0)]
            b = pts[min(i + 1, len(pts) - 1)]
            t = (b - a).normalized()
            nn = V(nrms[i] if isinstance(nrms, (list, tuple)) and not isinstance(nrms[0], (int, float)) else nrms).normalized()
            s = t.cross(nn).normalized() * (width / 2)
            secs.append([p + s, p + s + nn * thick, p - s + nn * thick, p - s])
        kw.setdefault('sharp', 50)
        return self.loft(secs, m, w, 'flat', 'flat', **kw)

    def sheet(self, rows, thick, m, w, nrm=None, **kw):
        """A draped sheet with thickness: rows = a grid of points (each row is one cross-section, edge to edge).
        The inner side is the outer one pushed back along the grid's normals (or along nrm(i, j, p))."""
        R, K = len(rows), len(rows[0])
        rows = [[V(p) for p in r] for r in rows]
        secs = []
        for i in range(R):
            inner = []
            for j in range(K):
                p = rows[i][j]
                if nrm:
                    nn = V(nrm(i, j, p)).normalized()
                else:
                    du = rows[min(i + 1, R - 1)][j] - rows[max(i - 1, 0)][j]
                    dv = rows[i][min(j + 1, K - 1)] - rows[i][max(j - 1, 0)]
                    nn = du.cross(dv).normalized()
                inner.append(p - nn * thick)
            secs.append(rows[i] + inner[::-1])
        kw.setdefault('sharp', 60)
        return self.loft(secs, m, w, 'flat', 'flat', **kw)

    def ball(self, c, r, m, w, rot=(0, 0, 0), seg=(8, 6), on=None, **kw):
        bm = bmesh.new()
        eyecap.unit(bm, seg, on)
        if on:
            kw.setdefault('closed', False)
        r = (r, r, r) if isinstance(r, (int, float)) else r
        M = Matrix.Translation(c) @ euler(rot) @ Matrix.Diagonal((r[0], r[1], r[2], 1))
        bmesh.ops.transform(bm, matrix=M, verts=bm.verts)
        return self.add(bm, m, w, **kw)

    def box(self, c, h, m, w, rot=(0, 0, 0), bevel=0.0, **kw):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=2.0)
        bmesh.ops.transform(bm, matrix=Matrix.Diagonal((h[0], h[1], h[2], 1)), verts=bm.verts)
        if bevel:
            bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=1, affect='EDGES')
        bmesh.ops.transform(bm, matrix=Matrix.Translation(c) @ euler(rot), verts=bm.verts)
        kw.setdefault('sharp', 35)
        return self.add(bm, m, w, **kw)

    def torus(self, c, axis, R, r, m, w, seg=(8, 4), squash=1.0, **kw):
        """A ring (stirrup, bit ring, buckle) round `axis` at c. squash: stretch along the first in-plane axis."""
        axis = V(axis).normalized()
        a = axis.orthogonal().normalized()
        if abs(axis.dot(Z)) < 0.9:
            a = (Z - axis * Z.dot(axis)).normalized()
        b = axis.cross(a)
        secs = []
        for i in range(seg[0]):
            t = math.tau * i / seg[0]
            d = a * (math.cos(t) * squash) + b * math.sin(t)
            secs.append(ring(V(c) + d * R, d.normalized(), axis, r, r, n=seg[1], phase=math.pi / seg[1]))
        secs.append(secs[0])
        return self.loft(secs, m, w, None, None, **kw)


def weigh(ob, wf):
    """(Re)writes a part's vertex groups from its weight function."""
    for g in list(ob.vertex_groups):
        ob.vertex_groups.remove(g)
    groups = {}
    for v in ob.data.vertices:
        for bn, x in wf(v.co):
            g = groups.get(bn)
            if g is None:
                g = groups[bn] = ob.vertex_groups.new(name=bn)
            g.add([v.index], x, 'REPLACE')


def euler(rot):
    rx, ry, rz = (math.radians(a) for a in rot)
    return Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X')


def mirror(fn):
    """Call fn(side, s) for left (s=+1) and right (s=-1)."""
    fn('L', 1)
    fn('R', -1)


# ------------------------------------------------------------------------------------------------ assemble

_RAY = V((0.371, 0.557, 0.743)).normalized()


def _inside(bvh, p):
    cnt = 0
    o = V(p)
    for _ in range(24):
        hit = bvh.ray_cast(o, _RAY)
        if hit[0] is None:
            break
        cnt += 1
        o = hit[0] + _RAY * 1e-4
    return cnt % 2 == 1


def _bvh(me):
    return BVHTree.FromPolygons([v.co.copy() for v in me.vertices], [tuple(p.vertices) for p in me.polygons])


def _wdiff(A, B, co):
    wa = dict(A['w'](co))
    wb = dict(B['w'](co))
    return sum(abs(wa.get(k, 0) - wb.get(k, 0)) for k in set(wa) | set(wb))


def assemble(name, kit, ao, soft_d=0.3, grade=None, ao_dist=3.0, ao_strength=0.7, floor=0.0, ao_samples=28):
    """Parts → one skinned mesh `<name>_mesh` on armature ao. grade(co, normal, material) → (r, g, b): the model's
    own gradient (ground dirt, sun-bleach) multiplied into the tints. floor: the ground height for contact AO, or
    None (a thing that hovers)."""
    parts = kit.parts
    for P in parts:
        me = P['ob'].data
        P['bvh'] = _bvh(me) if P['closed'] else None
        xs = [v.co for v in me.vertices]
        P['lo'] = V((min(c.x for c in xs), min(c.y for c in xs), min(c.z for c in xs)))
        P['hi'] = V((max(c.x for c in xs), max(c.y for c in xs), max(c.z for c in xs)))
    # 1. faces buried inside another closed part that moves the same way
    culled = 0
    for A in parts:
        if not A['cull']:
            continue
        me = A['ob'].data
        hidden = [False] * len(me.vertices)
        for B in parts:
            if B is A or B['bvh'] is None:
                continue
            if any(A['lo'][i] > B['hi'][i] or A['hi'][i] < B['lo'][i] for i in range(3)):
                continue
            for v in me.vertices:
                if hidden[v.index]:
                    continue
                c = v.co
                if any(c[i] < B['lo'][i] or c[i] > B['hi'][i] for i in range(3)):
                    continue
                if not _inside(B['bvh'], c):
                    continue
                near = B['bvh'].find_nearest(c)
                if near[3] is not None and near[3] > kit.margin and _wdiff(A, B, c) < 0.6:
                    hidden[v.index] = True
        kill = [p.index for p in me.polygons if all(hidden[i] for i in p.vertices)]
        if kill:
            culled += len(kill)
            bm = bmesh.new()
            bm.from_mesh(me)
            bm.faces.ensure_lookup_table()
            bmesh.ops.delete(bm, geom=[bm.faces[i] for i in kill], context='FACES')
            loose = [v for v in bm.verts if not v.link_faces]
            if loose:
                bmesh.ops.delete(bm, geom=loose, context='VERTS')
            bm.to_mesh(me)
            bm.free()
            me.update()
            weigh(A['ob'], A['w'])      # (the round trip through bmesh drops the vertex groups)
    # 2. normals blended where the parts of one body meet
    for P in parts:
        P['vis'] = _bvh(P['ob'].data) if P['soft'] else None
    for A in parts:
        me = A['ob'].data
        ns = [v.normal.copy() for v in me.vertices]
        if A['soft']:
            sd = A['soft_d'] or soft_d
            acc = [V((0, 0, 0)) for _ in ns]
            tot = [0.0] * len(ns)
            for B in parts:
                if B is A or B['soft'] != A['soft']:
                    continue
                if any(A['lo'][i] > B['hi'][i] + sd or A['hi'][i] < B['lo'][i] - sd for i in range(3)):
                    continue
                bme = B['ob'].data
                for v in me.vertices:
                    loc, nrm, idx, dist = B['vis'].find_nearest(v.co, sd)
                    if loc is None:
                        continue
                    k = 0.5 * (1 - dist / sd)
                    nb = V((0, 0, 0))
                    for vi in bme.polygons[idx].vertices:
                        bv = bme.vertices[vi]
                        nb += bv.normal / ((bv.co - loc).length + 1e-3)
                    if nb.length < 1e-6:
                        continue
                    acc[v.index] += nb.normalized() * k
                    tot[v.index] += k
            for i in range(len(ns)):
                if tot[i] > 0:
                    t = min(tot[i], 0.6)
                    n2 = ns[i] * (1 - t) + acc[i] * (t / tot[i])
                    if n2.length > 1e-4:
                        ns[i] = n2.normalized()
        at = me.attributes.new('bn', 'FLOAT_VECTOR', 'POINT')
        at.data.foreach_set('vector', [x for n in ns for x in n])
        ct = me.attributes.new('pt', 'FLOAT_COLOR', 'POINT')
        tint = A['tint']
        cols = []
        for v in me.vertices:
            c = tint(v.co) if callable(tint) else tint
            if c is None:
                c = (1, 1, 1)
            elif isinstance(c, (int, float)):
                c = (c, c, c)
            cols.extend((c[0], c[1], c[2], 1.0))
        ct.data.foreach_set('color', cols)
    # 3. one mesh
    objs = [P['ob'] for P in parts]
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    ob = objs[0]
    ob.name = name + '_mesh'
    me = ob.data
    me.name = name + '_mesh'
    bn = me.attributes['bn']
    flat = [0.0] * (len(me.vertices) * 3)
    bn.data.foreach_get('vector', flat)
    normals = [V(flat[i:i + 3]).normalized() if V(flat[i:i + 3]).length > 1e-6 else V((0, 0, 1)) for i in range(0, len(flat), 3)]
    me.attributes.remove(me.attributes['bn'])
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me.normals_split_custom_set_from_vertices(normals)
    # 4. COLOR_0 = tint x gradient, then baked AO
    pt = me.attributes['pt']
    tints = [0.0] * (len(me.vertices) * 4)
    pt.data.foreach_get('color', tints)
    cr.ensure_color(ob)
    mats = [s.material.name for s in ob.material_slots]
    ca = me.color_attributes['Color']
    for poly in me.polygons:
        mn = mats[poly.material_index]
        for li in poly.loop_indices:
            vi = me.loops[li].vertex_index
            c = tints[vi * 4:vi * 4 + 3]
            if grade:
                g = grade(me.vertices[vi].co, normals[vi], mn)
                if isinstance(g, (int, float)):
                    g = (g, g, g)
                c = (c[0] * g[0], c[1] * g[1], c[2] * g[2])
            ca.data[li].color = (min(1.0, c[0]), min(1.0, c[1]), min(1.0, c[2]), 1.0)
    me.attributes.remove(me.attributes['pt'])
    cr.bake_ao([ob], samples=ao_samples, dist=ao_dist, strength=ao_strength, floor_z=floor)
    for d in ca.data:      # nothing black (SPEC-REAL: keep COLOR_0 in 0.35..1)
        c = d.color
        m = max(c[0], c[1], c[2])
        k = 0.36 / m if 1e-4 < m < 0.36 else 1.0
        d.color = (max(0.2, min(1.0, c[0] * k)), max(0.2, min(1.0, c[1] * k)), max(0.2, min(1.0, c[2] * k)), 1.0)
    ob.parent = ao
    mod = ob.modifiers.new('Armature', 'ARMATURE')
    mod.object = ao
    print('[riders] %s: culled %d buried faces' % (name, culled))
    return ob


# ------------------------------------------------------------------------------------------------ armature
# (from blender/riders.py, unchanged)

def make_armature(name, bones):
    ad = bpy.data.armatures.new(name)
    ao = bpy.data.objects.new(name, ad)
    bpy.context.scene.collection.objects.link(ao)
    vl = bpy.context.view_layer
    vl.objects.active = ao
    ao.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    for n, h, t, p in bones:
        eb = ad.edit_bones.new(n)
        eb.head = h
        eb.tail = t
        eb.roll = 0
        if p:
            eb.parent = ad.edit_bones[p]
            eb.use_connect = False
    bpy.ops.object.mode_set(mode='OBJECT')
    ad.display_type = 'STICK'
    return ao


def scale_rig(ao, me_ob, s):
    """Uniformly scale the armature + mesh and bake it in (before any animation is written)."""
    if abs(s - 1) < 1e-6:
        return
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    ao.scale = (s, s, s)
    bpy.context.view_layer.update()
    ao.select_set(True)
    me_ob.select_set(True)
    bpy.context.view_layer.objects.active = ao
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)


def marker(name, ao, bone, at):
    """An empty parented to a bone, axis-aligned at rest (so three.js can parent things to it without rotation)."""
    e = bpy.data.objects.new(name, None)
    e.empty_display_size = 0.3
    bpy.context.scene.collection.objects.link(e)
    e.parent = ao
    e.parent_type = 'BONE'
    e.parent_bone = bone
    bpy.context.view_layer.update()
    e.matrix_world = Matrix.Translation(at)
    return e


# ------------------------------------------------------------------------------------------------ poses + clips
# (from blender/riders.py, unchanged)

AX = {'x': Vector((1, 0, 0)), 'y': Vector((0, 1, 0)), 'z': Vector((0, 0, 1))}


def R(rots):
    if isinstance(rots, Quaternion):
        return rots
    q = Quaternion()
    for ax, deg in rots:
        q = Quaternion(AX[ax], math.radians(deg)) @ q
    return q


def apply_pose(ao, spec, prev=None):
    """spec: bone -> {'r': [(axis, deg), ...] (rest axes, applied in order), 't': (x, y, z) rest-space offset,
    's': scalar}. Bones not in spec go to rest."""
    for pb in ao.pose.bones:
        s = spec.get(pb.name, {})
        rest = pb.bone.matrix_local.to_quaternion()
        ql = rest.inverted() @ R(s.get('r', [])) @ rest
        if prev is not None and pb.name in prev and prev[pb.name].dot(ql) < 0:
            ql.negate()
        if prev is not None:
            prev[pb.name] = ql.copy()
        pb.rotation_mode = 'QUATERNION'
        pb.rotation_quaternion = ql
        t = s.get('t', (0, 0, 0))
        pb.location = pb.bone.matrix_local.to_3x3().inverted() @ Vector(t)
        sc = s.get('s', 1.0)
        if isinstance(sc, (int, float)):
            pb.scale = (sc, sc, sc)
        else:
            # world-axis scale -> bone axes (bones here are axis-aligned enough)
            m = pb.bone.matrix_local.to_3x3()
            pb.scale = tuple(sum(abs(m[j][i]) * sc[j] for j in range(3)) for i in range(3))


def channelbag_fcurves(act):
    out = []
    for layer in act.layers:
        for strip in layer.strips:
            for cb in strip.channelbags:
                out.extend(cb.fcurves)
    return out


CLIPS = {}


def clip(ao, name, frames, keys, loop=True):
    """keys: list of (frame, spec) or a function f -> spec sampled every frame. frames = clip length in frames
    (loops: the frame `frames` equals frame 0)."""
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    ao.animation_data_create()
    ao.animation_data.action = act
    if callable(keys):
        keys = [(f, keys(f / frames)) for f in range(0, frames + 1)]
    prev = {}
    for f, spec in keys:
        apply_pose(ao, spec, prev)
        for pb in ao.pose.bones:
            pb.keyframe_insert('rotation_quaternion', frame=f)
            pb.keyframe_insert('location', frame=f)
            pb.keyframe_insert('scale', frame=f)
    for fc in channelbag_fcurves(act):
        if loop:
            fc.modifiers.new('CYCLES')
        for kp in fc.keyframe_points:
            kp.handle_left_type = kp.handle_right_type = 'AUTO_CLAMPED'
        fc.update()
    act.use_frame_range = True
    act.frame_start = 0
    act.frame_end = frames
    act.use_cyclic = loop
    CLIPS.setdefault(ao.name, []).append((name, frames, loop))
    ao.animation_data.action = None
    return act


def rest_pose(ao):
    for pb in ao.pose.bones:
        pb.rotation_mode = 'QUATERNION'
        pb.rotation_quaternion = Quaternion()
        pb.location = (0, 0, 0)
        pb.scale = (1, 1, 1)


def merge(*specs):
    out = {}
    for s in specs:
        for bn, e in s.items():
            cur = out.setdefault(bn, {})
            if 'r' in e:
                cur['r'] = list(cur.get('r', [])) + list(e['r']) if not isinstance(e['r'], Quaternion) else e['r']
            if 't' in e:
                ct = cur.get('t', (0, 0, 0))
                cur['t'] = tuple(ct[i] + e['t'][i] for i in range(3))
            if 's' in e:
                cur['s'] = e['s']
    return out


def S(t, ph=0.0):
    return math.sin((t - ph) * math.tau)


def C(t, ph=0.0):
    return math.cos((t - ph) * math.tau)


def ease(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def seq(t, pts):
    """Piecewise eased interpolation of a number over normalised time: pts = [(t, v), ...]."""
    if t <= pts[0][0]:
        return pts[0][1]
    for (t0, v0), (t1, v1) in zip(pts, pts[1:]):
        if t <= t1:
            return v0 + (v1 - v0) * ease((t - t0) / (t1 - t0) if t1 > t0 else 1)
    return pts[-1][1]


def aim(d0, d1):
    """The shortest rotation taking direction d0 to d1 (a Quaternion for a pose's 'r', in rest axes)."""
    return V(d0).normalized().rotation_difference(V(d1).normalized())


def posed(ao, spec, pts):
    """Where rest-space points end up in a pose: pts = {name: (bone, (x, y, z))} → {name: Vector}. For fitting a
    clip to the ground or a saddle."""
    apply_pose(ao, spec)
    bpy.context.view_layer.update()
    out = {}
    for k, (bn, p) in pts.items():
        pb = ao.pose.bones[bn]
        out[k] = pb.matrix @ pb.bone.matrix_local.inverted() @ V(p)
    rest_pose(ao)
    return out


# ------------------------------------------------------------------------------------------------ report + previews

def tri_count(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


def report(name, ao, me_ob):
    xs = [v.co.x for v in me_ob.data.vertices]
    ys = [v.co.y for v in me_ob.data.vertices]
    zs = [v.co.z for v in me_ob.data.vertices]
    per = {}
    for p in me_ob.data.polygons:
        mn = me_ob.material_slots[p.material_index].material.name
        per[mn] = per.get(mn, 0) + len(p.vertices) - 2
    print('[riders] %s: %d tris, %d bones, size x %.2f..%.2f y %.2f..%.2f z %.2f..%.2f, clips %s' % (
        name, tri_count(me_ob), len(ao.data.bones), min(xs), max(xs), min(ys), max(ys), min(zs), max(zs),
        [(c[0], c[1]) for c in CLIPS.get(ao.name, [])]))
    print('[riders] %s materials: %s' % (name, ', '.join('%s %d' % kv for kv in sorted(per.items()))))


def set_action(ao, name, frame):
    ao.animation_data_create()
    if name is None:
        ao.animation_data.action = None
        rest_pose(ao)
    else:
        act = bpy.data.actions[name]
        ao.animation_data.action = act
        try:
            if act.slots and ao.animation_data.action_slot is None:
                ao.animation_data.action_slot = act.slots[0]
        except Exception:
            pass
    bpy.context.scene.frame_set(int(frame))


def sheet(path, shots, cols=4, size=(560, 460)):
    """shots: [(setup or None, shoot-kwargs)] → one tiled PNG rendered in the studio (call cr.studio() first)."""
    import numpy as np
    tiles = []
    tmp = os.path.join(os.path.dirname(path), '_tile.png')
    for fn, kw in shots:
        if fn:
            fn()
        cr.shoot(tmp, size=size, **kw)
        img = bpy.data.images.load(tmp)
        tiles.append(np.array(img.pixels[:], dtype=np.float32).reshape(img.size[1], img.size[0], 4))
        bpy.data.images.remove(img)
    h, w = tiles[0].shape[:2]
    rows = (len(tiles) + cols - 1) // cols
    out = np.ones((rows * h, cols * w, 4), dtype=np.float32)
    for i, t in enumerate(tiles):
        r, c = i // cols, i % cols
        y0 = (rows - 1 - r) * h
        out[y0:y0 + h, c * w:(c + 1) * w] = t
    im = bpy.data.images.new('sheet', cols * w, rows * h, alpha=True)
    im.pixels = out.ravel()
    im.filepath_raw = path
    im.file_format = 'PNG'
    im.save()
    bpy.data.images.remove(im)
    if os.path.exists(tmp):
        os.remove(tmp)
    print('[riders] preview', path)
