# The Endgame is 3D, real look: the kit behind blender-real/adds.py (docs/SPEC-REAL.md, assets/README-adds.md).
#
# What is here: the toon script loaded as a module (its rigs, clips and markers are the contract), a mesh builder
# with skin weights by bone name or by a function of the rest position (copied from heroes_kit.Body, which is tied
# to the hero rig), the finisher (sharp edges, vertex colours: part tint, ground gradient, mottling, dust, tinted
# ambient occlusion so bone gets dirt in its hollows), and the preview helpers (posed copies side by side).
#
# Units: 1 = 1 world px, +X forward, +Z up, origin on the ground under the middle.

import bpy, bmesh, math, os, sys, random, importlib.util
from mathutils import Matrix, Vector, Euler

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from common_real import *   # noqa: E402,F401

V = Vector
pi = math.pi
FPS = 24


def load_toon():
    """blender/adds.py as a module (it only builds when run as a script)."""
    p = os.path.normpath(os.path.join(HERE, '..', 'blender', 'adds.py'))
    spec = importlib.util.spec_from_file_location('toon_adds', p)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


TOON = load_toon()


def clamp(x, a=0.0, b=1.0):
    return a if x < a else b if x > b else x


def sstep(a, b, x):
    t = clamp((x - a) / (b - a))
    return t * t * (3 - 2 * t)


def mixf(a, b, t):
    return a + (b - a) * t


def spow(c, e):
    return math.copysign(abs(c) ** e, c)


def eul(deg):
    return Euler([math.radians(a) for a in deg], 'XYZ').to_matrix().to_4x4()


def about(p, R):
    return Matrix.Translation(p) @ R @ Matrix.Translation(-V(p))


def noise3(p, f=1.0):
    """A cheap smooth pseudo-noise in -1..1."""
    x, y, z = p[0] * f, p[1] * f, p[2] * f
    return (math.sin(x * 5.1 + z * 3.3 + 1.7) * math.sin(y * 4.7 - z * 2.9 + 0.3)
            + 0.5 * math.sin(x * 11.3 + y * 13.1 + z * 9.7)) / 1.5


# ------------------------------------------------------------------------------------------------ mesh builder

class Body:
    """Collects parts into one mesh. w: a bone name (rigid), a {bone: weight} dict, or a function of the rest
    position returning one. tint: a number, an (r, g, b), or a function of the position: multiplied into COLOR_0."""

    def __init__(self, bones, seed=1):
        self.bones = list(bones)
        self.bi = {n: i for i, n in enumerate(self.bones)}
        self.bm = bmesh.new()
        self.dl = self.bm.verts.layers.deform.verify()
        self.tl = self.bm.verts.layers.float_vector.new('tint')
        self.mats = []
        self.frames = [Matrix.Identity(4)]
        self.rnd = random.Random(seed)
        self.jit = 0.06

    def push(self, loc=(0, 0, 0), rot=(0, 0, 0), scale=1.0):
        sc = V((scale,) * 3) if isinstance(scale, (int, float)) else V(scale)
        self.frames.append(self.frames[-1] @ Matrix.LocRotScale(V(loc), Euler([math.radians(a) for a in rot]), sc))

    def push_m(self, m):
        self.frames.append(self.frames[-1] @ m)

    def pop(self):
        self.frames.pop()

    @property
    def M(self):
        return self.frames[-1]

    def mi(self, name):
        if name not in self.mats:
            self.mats.append(name)
        return self.mats.index(name)

    def merge(self, bm2, mat, w, tint=1.0, recalc=True, jit=None, flat=False):
        M = self.M
        for v in bm2.verts:
            v.co = M @ v.co
        if recalc:
            bmesh.ops.recalc_face_normals(bm2, faces=bm2.faces[:])
        me = bpy.data.meshes.new('tmp')
        bm2.to_mesh(me)
        bm2.free()
        n0, f0 = len(self.bm.verts), len(self.bm.faces)
        self.bm.from_mesh(me)
        bpy.data.meshes.remove(me)
        self.bm.verts.ensure_lookup_table()
        self.bm.faces.ensure_lookup_table()
        verts, faces = self.bm.verts[n0:], self.bm.faces[f0:]
        idx = self.mi(mat)
        for f in faces:
            f.material_index = idx
            f.smooth = not flat
        j = self.jit if jit is None else jit
        k = 1.0 - self.rnd.random() * j
        for v in verts:
            d = w(v.co) if callable(w) else ({w: 1.0} if isinstance(w, str) else w)
            items = sorted(((b, x) for b, x in d.items() if x > 0.012), key=lambda t: -t[1])[:4]
            tot = sum(x for _, x in items) or 1.0
            for b, x in items:
                v[self.dl][self.bi[b]] = x / tot
            t = tint(v.co) if callable(tint) else tint
            t = (t, t, t) if isinstance(t, (int, float)) else t
            v[self.tl] = V((t[0] * k, t[1] * k, t[2] * k))
        return verts

    # ---- primitives (all in the current frame)

    def loft(self, rings, mat, w, caps=(True, True), closed=True, **kw):
        """Skins a list of rings (lists of points; a ring of one point is an apex)."""
        bm2 = bmesh.new()
        rs = [[bm2.verts.new(V(p)) for p in r] for r in rings]
        for a, b in zip(rs, rs[1:]):
            na, nb = len(a), len(b)
            if na == 1 and nb == 1:
                continue
            n = max(na, nb)
            rng = range(n) if closed else range(n - 1)
            for k in rng:
                k2 = (k + 1) % n
                if na == 1:
                    bm2.faces.new((a[0], b[k], b[k2]))
                elif nb == 1:
                    bm2.faces.new((a[k], a[k2], b[0]))
                else:
                    bm2.faces.new((a[k], a[k2], b[k2], b[k]))
        if closed:
            if caps[0] and len(rs[0]) > 2:
                bm2.faces.new(list(reversed(rs[0])))
            if caps[1] and len(rs[-1]) > 2:
                bm2.faces.new(rs[-1])
        return self.merge(bm2, mat, w, **kw)

    def tube(self, pts, radii, mat, w, seg=6, flat=1.0, up=None, caps=(True, True), loop=False, power=2.0, **kw):
        """A swept tube. radii: a number, or per point a number or (ru, rw). 0 at an end makes a point. flat squashes
        the section along w. up: a hint for the section's u axis (parallel-transported from the first point)."""
        pts = [V(p) for p in pts]
        n = len(pts)
        if isinstance(radii, (int, float, tuple)):
            radii = [radii] * n
        tans = []
        for i in range(n):
            if loop:
                t = pts[(i + 1) % n] - pts[i - 1]
            else:
                t = pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]
            tans.append(t.normalized())
        ref = V(up) if up is not None else (V((0, 0, 1)) if abs(tans[0].z) < 0.9 else V((1, 0, 0)))
        u = (ref - tans[0] * ref.dot(tans[0]))
        u = u.normalized() if u.length > 1e-6 else tans[0].orthogonal().normalized()
        rings = []
        e = 2.0 / power
        for i in range(n):
            if i:
                q = tans[i - 1].rotation_difference(tans[i])
                u = (q @ u).normalized()
            wv = tans[i].cross(u).normalized()
            r = radii[i]
            ru, rw = (r if isinstance(r, (tuple, list)) else (r, r * flat))
            if ru <= 1e-4 and rw <= 1e-4:
                rings.append([pts[i]])
                continue
            rings.append([pts[i] + u * (spow(math.cos(2 * pi * k / seg), e) * ru) + wv * (spow(math.sin(2 * pi * k / seg), e) * rw)
                          for k in range(seg)])
        if loop:
            rings.append(rings[0])
            caps = (False, False)
        return self.loft(rings, mat, w, caps=caps, **kw)

    def lathe(self, profile, mat, w, seg=12, **kw):
        """profile: [(r, z)] turned round local Z. r = 0 makes an apex."""
        rings = []
        for r, z in profile:
            rings.append([V((0, 0, z))] if r <= 1e-5 else
                         [V((r * math.cos(2 * pi * k / seg), r * math.sin(2 * pi * k / seg), z)) for k in range(seg)])
        return self.loft(rings, mat, w, **kw)

    def sphere(self, c, s, mat, w, seg=(8, 5), rot=(0, 0, 0), cut=None, thick=0.0, warp=None, **kw):
        """warp(unit position) → unit position, before the scale (dents, flats, brows)."""
        s = (s, s, s) if isinstance(s, (int, float)) else s
        m = Matrix.LocRotScale(V(c), Euler([math.radians(a) for a in rot]), V(s))
        bm2 = bmesh.new()
        bmesh.ops.create_uvsphere(bm2, u_segments=seg[0], v_segments=seg[1], radius=1.0)
        if cut:
            bmesh.ops.delete(bm2, geom=[v for v in bm2.verts if cut(v.co)], context='VERTS')
            if thick:
                bmesh.ops.solidify(bm2, geom=bm2.faces[:], thickness=thick)
        for v in bm2.verts:
            if warp:
                v.co = V(warp(v.co.copy()))
            v.co = m @ v.co
        return self.merge(bm2, mat, w, **kw)

    def box(self, c, s, mat, w, rot=(0, 0, 0), bevel=0.0, taper=None, **kw):
        """taper: (kx, ky) the top face's size against the bottom's."""
        m = Matrix.LocRotScale(V(c), Euler([math.radians(a) for a in rot]), V((1, 1, 1)))
        bm2 = bmesh.new()
        bmesh.ops.create_cube(bm2, size=1.0)
        for v in bm2.verts:
            k = taper if (taper and v.co.z > 0) else (1, 1)
            v.co = V((v.co.x * s[0] * k[0], v.co.y * s[1] * k[1], v.co.z * s[2]))
        if bevel:
            bmesh.ops.bevel(bm2, geom=bm2.edges[:], offset=bevel, segments=1, affect='EDGES', profile=0.5)
        for v in bm2.verts:
            v.co = m @ v.co
        return self.merge(bm2, mat, w, **kw)

    def slab(self, pts2, thick, mat, w, **kw):
        """A flat prism: outline pts2 = [(x, z)] in the local XZ plane, thickness along local Y (a number, or one per
        point: a cutting edge is a point with a thin one)."""
        n = len(pts2)
        th = [thick] * n if isinstance(thick, (int, float)) else thick
        bm2 = bmesh.new()
        fr = [bm2.verts.new((x, -th[i] / 2, z)) for i, (x, z) in enumerate(pts2)]
        bk = [bm2.verts.new((x, th[i] / 2, z)) for i, (x, z) in enumerate(pts2)]
        bm2.faces.new(fr)
        bm2.faces.new(list(reversed(bk)))
        for k in range(n):
            bm2.faces.new((fr[k], bk[k], bk[(k + 1) % n], fr[(k + 1) % n]))
        return self.merge(bm2, mat, w, **kw)

    def plate(self, pts, thick, mat, w, **kw):
        """A flat polygon in space (pts in order, roughly planar) with thickness along its own normal."""
        pts = [V(p) for p in pts]
        c = sum(pts, V()) / len(pts)
        nn = V()
        for i in range(len(pts)):
            nn += (pts[i] - c).cross(pts[(i + 1) % len(pts)] - c)
        nn.normalize()
        h = nn * (thick / 2)
        return self.loft([[p - h for p in pts], [p + h for p in pts]], mat, w, **kw)

    def blade(self, stations, thick, mat, w, **kw):
        """A double-edged blade along local Z, flat in the XZ plane: stations = [(z, half_width)] or
        [(z, x_back, x_front)]; a diamond section; a zero width is the point."""
        rings = []
        mx = max((s[1] if len(s) == 2 else (s[2] - s[1]) / 2) for s in stations)
        for s in stations:
            z = s[0]
            x0, x1 = (-s[1], s[1]) if len(s) == 2 else (s[1], s[2])
            hw = (x1 - x0) / 2
            if hw <= 1e-4:
                rings.append([V(((x0 + x1) / 2, 0, z))])
            else:
                t = thick * (0.55 + 0.45 * min(1.0, hw / mx))
                xm = (x0 + x1) / 2
                rings.append([V((x1, 0, z)), V((xm, t / 2, z)), V((x0, 0, z)), V((xm, -t / 2, z))])
        return self.loft(rings, mat, w, **kw)

    def ribbon(self, pts, normals, width, thick, mat, w, **kw):
        """A strap: a flat band through pts, lying on the surface whose normals are given (one, or one per point)."""
        pts = [V(p) for p in pts]
        n = len(pts)
        if isinstance(normals, (Vector, tuple, list)) and not isinstance(normals[0], (Vector, tuple, list)):
            normals = [normals] * n
        ws = [width] * n if isinstance(width, (int, float)) else width
        rings = []
        for i in range(n):
            t = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized()
            nn = V(normals[i]).normalized()
            sd = t.cross(nn)
            sd = sd.normalized() if sd.length > 1e-6 else t.orthogonal().normalized()
            nn = sd.cross(t).normalized()
            a, b = sd * (ws[i] / 2), nn * (thick / 2)
            rings.append([pts[i] + a + b, pts[i] - a + b, pts[i] - a - b, pts[i] + a - b])
        return self.loft(rings, mat, w, **kw)

    def sheet(self, grid, thick, mat, w, wrap=False, **kw):
        """A cloth or bone panel with real thickness (merged models are drawn front faces only): grid = rows of
        points. wrap: each row closes on itself (a skirt, a sleeve)."""
        bm2 = bmesh.new()
        vs = [[bm2.verts.new(V(p)) for p in row] for row in grid]
        for a, b in zip(vs, vs[1:]):
            n = len(a)
            for k in range(n if wrap else n - 1):
                bm2.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
        bmesh.ops.recalc_face_normals(bm2, faces=bm2.faces[:])
        if thick:
            bmesh.ops.solidify(bm2, geom=bm2.faces[:], thickness=thick)
        return self.merge(bm2, mat, w, **kw)

    def leaf(self, p, d, length, width, mat, w, flat=0.22, bend=0.0, seg=4, **kw):
        """A pointed leaf / tuft / lock from p along d, bending toward -Z by `bend`."""
        p, d = V(p), V(d).normalized()
        pts = []
        for t in (0, 0.3, 0.65, 1.0):
            q = p + d * (length * t)
            q.z -= bend * length * t * t
            pts.append(q)
        return self.tube(pts, [width * 0.4, width, width * 0.72, 0], mat, w, seg=seg, flat=flat, **kw)

    def long_bone(self, p0, p1, r, e0, e1, mat, w, seg=4, flat0=1.0, flat1=1.0, bow=None, lite=False, **kw):
        """A limb bone: a shaft of radius r between two flared ends (e0 at p0, e1 at p1). bow: a sideways offset of
        the middle (a vector)."""
        p0, p1 = V(p0), V(p1)
        mid = (p0 + p1) / 2 + (V(bow) if bow is not None else V())
        q = lambda t: (p0.lerp(mid, t * 2) if t < 0.5 else mid.lerp(p1, t * 2 - 2 + 1)) if bow is not None else p0.lerp(p1, t)
        if lite:
            return self.tube([q(0.0), q(0.2), q(0.8), q(1.0)], [(e0, e0 * flat0), (r, r), (r, r), (e1, e1 * flat1)], mat, w, seg=seg, **kw)
        pts = [q(0.0), q(0.07), q(0.26), q(0.74), q(0.93), q(1.0)]
        rad = [(e0 * 0.7, e0 * 0.7 * flat0), (e0, e0 * flat0), (r, r), (r, r), (e1, e1 * flat1), (e1 * 0.7, e1 * 0.7 * flat1)]
        return self.tube(pts, rad, mat, w, seg=seg, **kw)

    def tris(self):
        return sum(len(f.verts) - 2 for f in self.bm.faces)


# ------------------------------------------------------------------------------------------------ finish

SOFT = ('cloth', 'robe', 'cape', 'hat', 'fur', 'hair', 'ermine', 'skin', 'leaf', 'rope', 'bone', 'tooth', 'lip',
        'tongue', 'mouth', 'root', 'horn')
MID = ('leather', 'boots', 'shoe', 'strap', 'belt', 'wood', 'staff')
PLAIN = ('glow', 'eye', 'sclera', 'pupil', 'staff_tip', 'hand_light', 'socket', 'shade', 'gem')
DUSTY = ('cloth', 'robe', 'cape', 'boots', 'shoe', 'leather', 'fur', 'hat', 'ermine')
DIRT = (0.56, 0.43, 0.29)     # what gathers in the hollows of old bone


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.fps = FPS
    sc.unit_settings.scale_length = 1.0


def finish_mesh(B, name, colors, glow=None, height=6.0, ao=True, ao_dist=None, ao_strength=0.7, rust=None):
    """The builder's mesh → an object with vertex groups named after the bones and COLOR_0 painted.
    colors: {material: hex}; glow: {material: (hex, strength)}; rust: materials that get rust blotches."""
    sc = bpy.context.scene
    bm = B.bm
    for e in bm.edges:
        if len(e.link_faces) != 2:
            continue
        m0, m1 = B.mats[e.link_faces[0].material_index], B.mats[e.link_faces[1].material_index]
        lim = 80 if m0.startswith(SOFT) else 52 if m0.startswith(MID) else 34
        if m0 != m1:
            lim = min(lim, 50)
        if e.calc_face_angle(0) > math.radians(lim):
            e.smooth = False
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    glow = glow or {}
    for mn in B.mats:
        if mn in glow:
            me.materials.append(mat(mn, glow[mn][0], emit=glow[mn][0], emit_strength=glow[mn][1]))
        else:
            me.materials.append(mat(mn, colors[mn]))
    ob = bpy.data.objects.new(name, me)
    sc.collection.objects.link(ob)
    for b in B.bones:
        ob.vertex_groups.new(name=b)
    tint = [tuple(d.vector) for d in me.attributes['tint'].data]
    rust = tuple(rust or ())

    def fn(co, n, vi, mn):
        if mn.startswith(PLAIN) or mn in glow:
            return (1, 1, 1)
        t = tint[vi]
        g = 0.86 + 0.14 * sstep(0.0, 0.4 * height, co.z) + 0.05 * max(0.0, n.z)
        r, gg, b = t[0] * g, t[1] * g, t[2] * g
        nz = noise3(co, 1.0)
        if mn.startswith(('bone', 'tooth', 'horn', 'hoof')):
            k = 1 - 0.07 * (nz + 1)           # old ivory: blotched, yellower in the blotches
            r, gg, b = r * k, gg * k * 0.99, b * (k - 0.03 * (nz + 1))
        elif not mn.startswith(('metal', 'gold', 'blade', 'brass', 'skin')):
            k = 1 - 0.05 * (nz + 1)
            r, gg, b = r * k, gg * k, b * k
        if rust and mn.startswith(rust):
            q = sstep(0.05, 0.75, noise3(co, 1.7) * 0.6 + noise3((co.y, co.z, co.x), 3.9) * 0.4 + 0.25)
            if mn.startswith('gold'):      # tarnish, not rust
                r, gg, b = r * mixf(1, 0.7, q), gg * mixf(1, 0.72, q), b * mixf(1, 0.6, q)
            else:
                r, gg, b = r * mixf(1, 0.9, q), gg * mixf(1, 0.62, q), b * mixf(1, 0.42, q)
        if mn.startswith(DUSTY):
            d = 1 - sstep(0.02 * height, 0.2 * height, co.z)
            r, gg, b = r * (1 - 0.10 * d), gg * (1 - 0.16 * d), b * (1 - 0.26 * d)
        return (min(r, 1), min(gg, 1), min(b, 1))
    paint(ob, fn)
    me.attributes.remove(me.attributes['tint'])
    ca = me.color_attributes['Color']
    mats = [s.material.name for s in ob.material_slots]
    if ao:
        bake_ao([ob], samples=20, dist=ao_dist or 0.2 * height, strength=ao_strength, floor_z=0.0, bias=0.012, name='AO')
        aa = me.color_attributes['AO']
        ca = me.color_attributes['Color']
        for poly in me.polygons:
            mn = mats[poly.material_index]
            if mn.startswith(PLAIN) or mn in glow:
                continue
            bony = mn.startswith(('bone', 'tooth', 'horn'))
            for li in poly.loop_indices:
                k = aa.data[li].color[0]
                c = ca.data[li].color
                if bony:      # dirt, not just shade
                    q = clamp((1 - k) * 1.5)
                    m = (mixf(1, DIRT[0], q), mixf(1, DIRT[1], q), mixf(1, DIRT[2], q))
                    kk = mixf(1.0, k, 0.55)
                    ca.data[li].color = (c[0] * m[0] * kk, c[1] * m[1] * kk, c[2] * m[2] * kk, 1)
                else:
                    ca.data[li].color = (c[0] * k, c[1] * k, c[2] * k, 1)
        me.color_attributes.remove(aa)
        ensure_color(ob, 'Color')
        ca = me.color_attributes['Color']
    for poly in me.polygons:
        mn = mats[poly.material_index]
        keep = mn.startswith(PLAIN) or mn in glow
        for li in poly.loop_indices:
            c = ca.data[li].color
            ca.data[li].color = (1, 1, 1, 1) if keep else (max(c[0], 0.36), max(c[1], 0.36), max(c[2], 0.36), 1)
    return ob


def attach(ob, arm):
    ob.parent = arm
    mod = ob.modifiers.new('rig', 'ARMATURE')
    mod.object = arm
    return ob


def tri_count(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


def make_rig(name, bones, scale=1.0):
    """An armature exactly as the toon script makes one (all bones point up, zero roll, clip_scale), without a
    mesh."""
    tb = TOON.Body([b[0] for b in bones])
    arm, ob = TOON.finish(name, tb, bones, {}, scale)
    me = ob.data
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(me)
    return arm


def toon_rig(kind):
    """Runs the toon build for a kind and keeps its armature (with every clip stashed) and its markers; the toon
    mesh is thrown away. Returns (armature, [markers])."""
    arm, ob, extra = TOON.BUILD[kind]()
    me = ob.data
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(me)
    for m in list(bpy.data.materials):
        if m.users == 0:
            bpy.data.materials.remove(m)
    return arm, extra


def bone_heads(arm):
    return {b.name: b.head_local.copy() for b in arm.data.bones}


# ------------------------------------------------------------------------------------------------ previews

def set_clip(arm, clip, frame):
    ad = arm.animation_data
    act = bpy.data.actions.get(clip)
    if act is None:
        return False
    for tr in ad.nla_tracks:
        tr.mute = True
    ad.action = act
    if hasattr(ad, 'action_slot') and act.slots:
        ad.action_slot = act.slots[0]
    bpy.context.scene.frame_set(int(frame))
    return True


def snap(ob, arm, clip, frame, loc, yaw=0.0):
    """A static copy of the mesh as posed by clip at frame, stood at loc and turned by yaw (degrees)."""
    if clip and not set_clip(arm, clip, frame):
        return None
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), depsgraph=dg)
    o = bpy.data.objects.new('snap', me)
    bpy.context.scene.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = (0, 0, math.radians(yaw))
    return o


def sheet_shots(ob, arm, out, tag, poses, gap=4.6, height=6.5, close=3, game=False):
    """poses: [(clip, frame, yaw)]. <tag>_close.png: the first `close` poses, big. <tag>_poses.png: all of them in a
    row from the side. <tag>_game.png: the row from the game's camera, small."""
    os.makedirs(out, exist_ok=True)
    preview_vertex_colors([ob])
    ob.hide_render = True
    studio(floor=True)
    made = []
    live = [(c, f, y) for c, f, y in poses if c in bpy.data.actions]
    n = len(live)
    for i, (clip, frame, yaw) in enumerate(live):
        o = snap(ob, arm, clip, frame, ((i - (n - 1) / 2) * gap, 0, 0), yaw)
        made.append(o)
    lens = 70
    fit = lambda w: (w / 2) / math.tan(math.atan(18 / lens)) * 1.04
    W = 2000
    hpx = int(W * (height * 1.25) / (gap * n))
    shoot(os.path.join(out, tag + '_poses.png'), target=(0, 0, height * 0.47), dist=fit(gap * n), yaw=-90, pitch=6, lens=lens,
          size=(W, max(200, hpx)))
    if game:
        shoot(os.path.join(out, tag + '_game.png'), target=(0, 0, height * 0.3), dist=fit(gap * n) * 2.2, yaw=-90, pitch=50, lens=lens,
              size=(W // 2, max(120, hpx // 2)))
    for i, o in enumerate(made):
        o.hide_render = i >= close
    x0 = -(n - 1) / 2 * gap + (close - 1) / 2 * gap
    hpx = int(1500 * (height * 1.2) / (gap * close))
    shoot(os.path.join(out, tag + '_close.png'), target=(x0, 0, height * 0.48), dist=fit(gap * close), yaw=-90, pitch=6, lens=lens,
          size=(1500, hpx))
