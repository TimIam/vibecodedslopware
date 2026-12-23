"""Prop kit for Snowbody's Safe. Runs in headless Blender (5.1). Guide and worked example: docs/ART.md.

  node tools/art/make.mjs <name>       runs tools/art/props/<name>.py, checks the GLB and takes its picture

Blender axes while building: metres, Z up, the FRONT of the prop faces -Y. The export turns that into the game's
Y up, front +Z. Every part keeps three things until finish(): a material name, a base colour and paint settings.
"""
import bpy, bmesh, math, os, sys, json, struct, random, subprocess, tempfile
import numpy as np
from mathutils import Vector, Matrix, Euler, noise
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.dirname(os.path.dirname(HERE))
TMP = os.path.join(tempfile.gettempdir(), 'snowbody-art')
OUT = os.environ.get('KIT_OUT') or os.path.join(GAME, 'assets', 'props')

SNOW = 'srfw_snow'                     # snow is projected: no UVs, no seams
SNOW_TOP, SNOW_LOW = '#fbfcff', '#c9dcf4'   # sunlit top, cool lower edge
SURFACES = set('''snow ice wood planks bark leaf needle plaster brick stone asphalt metal paint rust chrome rubber cloth
knit puffer leather fur skin hair plastic glass_frost rope canvas paper'''.split())
GRAINED = {'wood', 'planks', 'bark'}   # U runs along the part, V across it (bark: V up, U around)
METALS = {'metal': (.85, .45), 'chrome': (1, .15), 'rust': (.3, .8)}
ROUGH = {'ice': .15, 'paint': .4, 'puffer': .5, 'plastic': .45, 'glass_frost': .4, 'leather': .55, 'rubber': .85, 'snow': .7}
BUDGET = {'hero': 12000, 'prop': 3000, 'repeat': 1200}


# ---------------------------------------------------------------- colour
def srgb(c):
    if isinstance(c, str):
        c = c.lstrip('#')
        return np.array([int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)])
    return np.array(c[:3], float)


def lin(c):
    c = np.clip(srgb(c), 0, 1)
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


def mix(a, b, t):
    """Blend two colours ('#rrggbb' or 0..1 sRGB tuples)."""
    return tuple(srgb(a) + (srgb(b) - srgb(a)) * t)


def sm(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a if b != a else 1e-9), 0, 1)
    return t * t * (3 - 2 * t)


def nz(p, f=1.0, seed=0.0):
    """Smooth noise about -1..1 at a point; f = lumps per metre."""
    return noise.noise(Vector((p[0] * f + seed, p[1] * f + seed * 1.7, p[2] * f - seed * .6)))


# ---------------------------------------------------------------- small mesh helpers
def _obj(name, bm):
    me = bpy.data.meshes.new(name)
    bm.normal_update(); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def _from(name, verts, faces):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], [tuple(int(i) for i in f) for f in faces])
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def _bake(ob):
    """Apply modifiers and the object transform into the mesh."""
    dg = bpy.context.evaluated_depsgraph_get(); dg.update()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    me.transform(ob.matrix_world)
    if ob.matrix_world.determinant() < 0:
        me.flip_normals()
    ob.modifiers.clear(); ob.data = me; ob.matrix_world = Matrix.Identity(4)
    return ob


def _list(objs):
    if isinstance(objs, dict):
        return list(objs.values())
    return list(objs) if isinstance(objs, (list, tuple)) else [objs]


def _tris(objs):
    """World-space vertices and triangles of several objects, as arrays."""
    V, T, n = [], [], 0
    dg = bpy.context.evaluated_depsgraph_get(); dg.update()
    for ob in _list(objs):
        ev = ob.evaluated_get(dg); me = ev.to_mesh()
        me.calc_loop_triangles()
        v = np.empty(len(me.vertices) * 3, np.float64); me.vertices.foreach_get('co', v)
        t = np.empty(len(me.loop_triangles) * 3, np.int64); me.loop_triangles.foreach_get('vertices', t)
        M = np.array(ob.matrix_world)
        v = v.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]
        t = t.reshape(-1, 3)
        if ob.matrix_world.determinant() < 0:
            t = t[:, ::-1]
        V.append(v); T.append(t + n); n += len(v)
        ev.to_mesh_clear()
    return np.concatenate(V), np.concatenate(T)


def _bvh(objs, ground=False):
    V, T = _tris(objs)
    if ground:
        n = len(V)
        V = np.concatenate([V, [(-60, -60, 0), (60, -60, 0), (60, 60, 0), (-60, 60, 0)]])
        T = np.concatenate([T, [(n, n + 1, n + 2), (n, n + 2, n + 3)]])
    return BVHTree.FromPolygons(V.tolist(), T.tolist(), all_triangles=True)


def _blur(F, sigma):
    """Separable Gaussian on any numpy grid, edges held."""
    if sigma <= 0:
        return F
    r = max(1, int(math.ceil(sigma * 2.5)))
    k = np.exp(-.5 * (np.arange(-r, r + 1) / sigma) ** 2); k /= k.sum()
    for ax in range(F.ndim):
        P = np.pad(F, [(r, r) if a == ax else (0, 0) for a in range(F.ndim)], mode='edge')
        F = sum(w * np.take(P, np.arange(i, i + F.shape[ax]), axis=ax) for i, w in enumerate(k))
    return F


def _nets(F, org, h):
    """Surface nets: vertices, quads and smooth normals where the field F crosses zero (inside is positive)."""
    S = F > 0
    nx, ny, nz_ = F.shape
    acc = np.zeros((nx - 1, ny - 1, nz_ - 1, 3)); cnt = np.zeros((nx - 1, ny - 1, nz_ - 1))
    I = np.stack(np.meshgrid(np.arange(nx - 1), np.arange(ny - 1), np.arange(nz_ - 1), indexing='ij'), -1).astype(float)
    corner = lambda A, c: A[c[0]:nx - 1 + c[0], c[1]:ny - 1 + c[1], c[2]:nz_ - 1 + c[2]]
    for ax in range(3):
        o = [a for a in range(3) if a != ax]
        for i in (0, 1):
            for j in (0, 1):
                a = [0, 0, 0]; a[o[0]] = i; a[o[1]] = j
                b = list(a); b[ax] = 1
                fa, fb = corner(F, a), corner(F, b)
                x = corner(S, a) != corner(S, b)
                d = fa - fb
                t = np.where(x, fa / np.where(np.abs(d) < 1e-12, 1, d), 0)
                p = np.zeros(acc.shape); p[..., o[0]] = i; p[..., o[1]] = j; p[..., ax] = t
                acc += p * x[..., None]; cnt += x
    act = cnt > 0
    idx = np.full(act.shape, -1, np.int64); idx[act] = np.arange(act.sum())
    P = (I[act] + acc[act] / cnt[act][:, None]) * h + np.array(org)
    Q = []
    for ax in range(3):
        o = [(ax + 1) % 3, (ax + 2) % 3]
        A = [slice(None)] * 3; B = [slice(None)] * 3
        A[ax] = slice(0, -1); B[ax] = slice(1, None)
        ch = S[tuple(A)] != S[tuple(B)]
        ch = np.argwhere(ch)
        ch = ch[(ch[:, o[0]] > 0) & (ch[:, o[1]] > 0) & (ch[:, o[0]] < F.shape[o[0]] - 1) & (ch[:, o[1]] < F.shape[o[1]] - 1)]
        q = []
        for (i, j) in ((-1, -1), (0, -1), (0, 0), (-1, 0)):
            c = ch.copy(); c[:, o[0]] += i; c[:, o[1]] += j
            q.append(idx[c[:, 0], c[:, 1], c[:, 2]])
        q = np.stack(q, -1)
        flip = ~S[ch[:, 0], ch[:, 1], ch[:, 2]]
        q[flip] = q[flip][:, ::-1]
        Q.append(q)
    G = np.stack(np.gradient(F), -1)
    g = np.clip(np.round((P - np.array(org)) / h).astype(int), 0, np.array(F.shape) - 1)
    N = -G[g[:, 0], g[:, 1], g[:, 2]]
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    return P, np.concatenate(Q), N


def _solid(layers, org, h, shape, sigma=1.0):
    """Turn (bottom, top) height layers (2D arrays, NaN = nothing) into one softly rounded field."""
    z = org[2] + np.arange(shape[2]) * h
    F = np.full(shape, -1.0)
    for bot, top in layers:
        ok = ~np.isnan(top)
        f = np.minimum(np.where(ok, top, -1e3)[..., None] - z, z - np.where(ok, bot, 1e3)[..., None]) / h
        F = np.maximum(F, np.clip(f, -1, 1))
    return _blur(F, sigma)


# ================================================================= the prop
class Prop:
    """p = Prop('mailbox', kind='prop'|'repeat'|'hero', seed=1), then parts, paint, snow, p.finish()."""

    def __init__(self, name, kind='prop', seed=1):
        for o in list(bpy.data.objects):
            bpy.data.objects.remove(o, do_unlink=True)
        for m in list(bpy.data.materials):
            bpy.data.materials.remove(m)
        self.name, self.kind, self.budget = name, kind, BUDGET[kind]
        self.rnd = random.Random(seed); self.seed = seed * 7.31
        self.parts, self.snow = [], []

    # ------------------------------------------------------------ getting parts
    def _add(self, ob, mat, color, smooth=35, **paint):
        s = mat.split('_', 1)
        if s[0] in ('srf', 'srfw', 'team', 'team2') and len(s) > 1 and s[1] not in SURFACES:
            raise ValueError(f'unknown surface {mat}')
        ob['mat'] = mat; ob['col'] = [float(v) for v in srgb(color)]; ob['smooth'] = smooth
        ob['paint'] = json.dumps(paint)
        self.parts.append(ob)
        return ob

    def sculta(self, name=None):
        """Every part of tools/art/sculta/<name>.sculta as {part name: object}. The Sculta material name is the game
        material name and its colour is the base paint: mat("srf_paint", color=(.7,.1,.1))."""
        name = name or self.name
        src = os.path.join(HERE, 'sculta', name + '.sculta'); glb = os.path.join(TMP, name + '.sculta.glb')
        if not os.path.exists(glb) or os.path.getmtime(glb) < os.path.getmtime(src):
            r = subprocess.run(['node', os.path.join(HERE, 'sculta.mjs'), name], capture_output=True, text=True)
            if r.returncode:
                raise RuntimeError(r.stdout + r.stderr)
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=glb)
        out = {}
        for ob in [o for o in bpy.data.objects if o not in before]:
            if ob.type != 'MESH':
                continue
            m = ob.data.materials[0]
            b = m.node_tree.nodes.get('Principled BSDF')
            c = np.array(b.inputs['Base Color'].default_value[:3])
            c = np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 0) ** (1 / 2.4) - .055)
            ob.data = ob.data.copy(); ob.parent = None if ob.parent is None else ob.parent
            _bake(ob); ob.parent = None; ob.matrix_world = Matrix.Identity(4)
            ob.data.materials.clear()
            bm = bmesh.new(); bm.from_mesh(ob.data)
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
            bmesh.ops.dissolve_limit(bm, angle_limit=.002, verts=bm.verts, edges=bm.edges)
            bm.to_mesh(ob.data); bm.free()
            nm = ob.name.split('.')[0] if ob.name.split('.')[-1].isdigit() else ob.name
            while nm in out:
                nm += '_'
            out[nm] = self._add(ob, m.name.rsplit('.', 1)[0] if m.name[-3:].isdigit() and '.' in m.name else m.name, tuple(c))
        for o in [o for o in bpy.data.objects if o not in before and o.type != 'MESH']:
            bpy.data.objects.remove(o, do_unlink=True)
        return out

    def place(self, ob, at=(0, 0, 0), rot=(0, 0, 0), s=1.0):
        s = s if isinstance(s, (tuple, list)) else (s, s, s)
        ob.matrix_world = Matrix.Translation(at) @ Euler([math.radians(a) for a in rot]).to_matrix().to_4x4() @ Matrix.Diagonal((*s, 1)) @ ob.matrix_world
        return _bake(ob)

    def copy(self, ob, at=(0, 0, 0), rot=(0, 0, 0), s=1.0):
        n = ob.copy(); n.data = ob.data.copy()
        bpy.context.scene.collection.objects.link(n); self.parts.append(n)
        return self.place(n, at, rot, s)

    def drop(self, ob):
        self.parts.remove(ob); bpy.data.objects.remove(ob, do_unlink=True)

    # ------------------------------------------------------------ direct geometry (all: at=centre, rot=degrees)
    def box(self, size, mat, color, at=(0, 0, 0), rot=(0, 0, 0), bevel=.015, segs=1, wonky=0.0, **kw):
        """Bevelled box. wonky: metres of random corner offset, so hand-made things are not perfect."""
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            v.co = Vector([v.co[i] * size[i] + self.rnd.uniform(-wonky, wonky) for i in range(3)])
        if bevel:
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bevel, min(size) * .45), segments=segs, affect='EDGES', profile=.6)
        return self._add(self.place(_obj('box', bm), at, rot), mat, color, **kw)

    def cyl(self, r, h, mat, color, at=(0, 0, 0), rot=(0, 0, 0), r2=None, seg=12, bevel=.01, **kw):
        """Cylinder or frustum along Z, centred, with bevelled rims."""
        r2 = r if r2 is None else r2; b = min(bevel, h * .4, max(r, r2) * .5); e = 1e-4
        return self.lathe([(e, -h / 2), (max(e, r - b), -h / 2), (r, -h / 2 + b), (r2, h / 2 - b), (max(e, r2 - b), h / 2), (e, h / 2)],
                          mat, color, at, rot, seg, **kw)

    def lathe(self, prof, mat, color, at=(0, 0, 0), rot=(0, 0, 0), seg=16, wobble=0.0, **kw):
        """Spin [(radius, z), ...] round Z, listed bottom to top. Radius near 0 closes the end."""
        V, F, uv = [], [], []
        L = np.concatenate([[0], np.cumsum([math.dist(a, b) for a, b in zip(prof, prof[1:])])])
        for i, (r, z) in enumerate(prof):
            for k in range(seg):
                a = 2 * math.pi * k / seg; w = 1 + wobble * nz((math.cos(a), math.sin(a), z * 2), 1.3, self.seed)
                V.append((r * w * math.cos(a), r * w * math.sin(a), z))
        rm = max(r for r, _ in prof)
        for i in range(len(prof) - 1):
            for k in range(seg):
                k2 = (k + 1) % seg; F.append((i * seg + k, i * seg + k2, (i + 1) * seg + k2, (i + 1) * seg + k))
                u0, u1 = 2 * math.pi * rm * k / seg, 2 * math.pi * rm * (k + 1) / seg
                uv += [(u0, L[i]), (u1, L[i]), (u1, L[i + 1]), (u0, L[i + 1])]
        return self._add(self.place(self._uvmesh('lathe', V, F, uv), at, rot), mat, color, **kw)

    def tube(self, pts, r, mat, color, seg=8, caps=True, **kw):
        """A bent rod through pts. r is a number or one radius per point. Ropes, pipes, branches, trunks."""
        pts = [Vector(p) for p in pts]; n = len(pts)
        rr = [r] * n if isinstance(r, (int, float)) else list(r)
        V, F, uv = [], [], []
        up = Vector((0, 0, 1)); prev = None; run = 0; Ls = []
        for i, p in enumerate(pts):
            t = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized()
            if prev is None:
                a = t.cross(up if abs(t.z) < .9 else Vector((1, 0, 0))).normalized()
            else:
                a = (prev - t * prev.dot(t)).normalized()
            prev = a; b = t.cross(a)
            if i:
                run += (p - pts[i - 1]).length
            Ls.append(run)
            for k in range(seg):
                an = 2 * math.pi * k / seg
                V.append(p + (a * math.cos(an) + b * math.sin(an)) * rr[i])
        rm = max(rr)
        for i in range(n - 1):
            for k in range(seg):
                k2 = (k + 1) % seg; F.append((i * seg + k, i * seg + k2, (i + 1) * seg + k2, (i + 1) * seg + k))
                u0, u1 = 2 * math.pi * rm * k / seg, 2 * math.pi * rm * (k + 1) / seg
                uv += [(u0, Ls[i]), (u1, Ls[i]), (u1, Ls[i + 1]), (u0, Ls[i + 1])]
        if caps:
            for base, rev, c in ((0, True, pts[0]), ((n - 1) * seg, False, pts[-1])):
                f = [base + k for k in range(seg)]
                F.append(f[::-1] if rev else f)
                uv += [(math.cos(2 * math.pi * k / seg) * rm, math.sin(2 * math.pi * k / seg) * rm) for k in range(seg)]
        if mat.endswith('_wood') or mat.endswith('_planks'):      # wood grain runs along U
            uv = [(v, u) for u, v in uv]
        return self._add(self._uvmesh('tube', V, F, uv), mat, color, **kw)

    def blob(self, r, mat, color, at=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), sub=2, amp=.12, freq=1.0, flat=None, **kw):
        """Lumpy ball: rocks, snow lumps, sacks. flat: cut everything below this height (fraction of r) into a base."""
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
        s = self.rnd.random() * 90
        for v in bm.verts:
            d = v.co.normalized(); v.co = d * (1 + amp * 1.6 * nz(d, freq * 1.6, s))
            if flat is not None and v.co.z < flat:
                v.co.z = flat
            v.co = Vector((v.co.x * r * scale[0], v.co.y * r * scale[1], v.co.z * r * scale[2]))
        kw.setdefault('smooth', 60)
        return self._add(self.place(_obj('blob', bm), at, rot), mat, color, **kw)

    def mesh(self, verts, faces, mat, color, uv=None, normals=None, tint=None, snow=False, **kw):
        """Your own vertices and faces (counter-clockwise from outside). Per vertex, if wanted: normals, and tint (linear
        rgb that multiplies the paint). snow=True: treat it like a cap, it is painted as snow and never decimated."""
        ob = self._uvmesh('mesh', verts, faces, uv) if uv else _from('mesh', verts, faces)
        if normals is not None:
            ob.data.polygons.foreach_set('use_smooth', [True] * len(ob.data.polygons))
            ob.data.normals_split_custom_set_from_vertices([tuple(n) for n in normals])
        if tint is not None:
            at = ob.data.color_attributes.new('Tint', 'FLOAT_COLOR', 'POINT')
            at.data.foreach_set('color', np.concatenate([np.asarray(tint, float), np.ones((len(verts), 1))], 1).astype(np.float32).ravel())
        if snow:
            for k, v in dict(smooth=180, wear=0, dirt=0, vary=0, snow=1).items():
                kw.setdefault(k, v)
        self._add(ob, mat, color, **kw)
        if snow:
            ob['is_snow'] = 1; ob['want'] = self.tri_count([ob]); ob['depth'] = .1; self.snow.append(ob)
        return ob

    def _uvmesh(self, name, V, F, uv):
        ob = _from(name, V, F)
        ob.data.uv_layers.new(name='UVMap').data.foreach_set('uv', np.array(uv, np.float32).ravel())
        bm = bmesh.new(); bm.from_mesh(ob.data)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2.5e-4)
        bm.to_mesh(ob.data); bm.free()
        return ob

    def nails(self, points, r=.011, normal=(0, -1, 0), mat='srf_metal', color='#4b4f55'):
        """Nail or bolt heads for next to nothing (4 triangles each)."""
        n = Vector(normal).normalized(); a = n.orthogonal().normalized(); b = n.cross(a); V, F, N = [], [], []
        for q in points:
            q = Vector(q); k = len(V); V += [q + n * r * .55] + [q + (a * math.cos(t) + b * math.sin(t)) * r - n * r * .3 for t in (0, math.pi / 2, math.pi, 3 * math.pi / 2)]
            N += [n] + [(v - q + n * r * .4).normalized() for v in V[k + 1:]]; F += [(k, k + 1 + i, k + 1 + (i + 1) % 4) for i in range(4)]
        return self.mesh(V, F, mat, color, uv=[(0, 0), (r, 0), (0, r)] * len(F) if mat.startswith('srf_') else None, normals=None if mat.startswith('srf_') else N, dirt=0, wear=0, ao=0)

    def bevel(self, objs, w=.015, segs=1, angle=30):
        for ob in _list(objs):
            m = ob.modifiers.new('b', 'BEVEL'); m.width = w; m.segments = segs; m.limit_method = 'ANGLE'; m.angle_limit = math.radians(angle)
            m.harden_normals = False; _bake(ob)

    def bend(self, objs, fn):
        """Move every vertex through fn(Vector) -> Vector. Sag a roof, lean a post, dent a door."""
        for ob in _list(objs):
            for v in ob.data.vertices:
                v.co = fn(v.co.copy())
            ob.data.update()

    def tess(self, objs, size=.25):
        """Cut long edges, so paint and AO have vertices to live on (and bend() has something to bend)."""
        for ob in _list(objs):
            bm = bmesh.new(); bm.from_mesh(ob.data)
            for _ in range(6):
                e = [e for e in bm.edges if e.calc_length() > size * 1.4]
                if not e:
                    break
                bmesh.ops.subdivide_edges(bm, edges=e, cuts=1, use_grid_fill=True)
            bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
            bm.to_mesh(ob.data); bm.free()

    # ------------------------------------------------------------ paint
    def paint(self, objs, color=None, mat=None, **kw):
        """Paint settings, used at finish(). All optional:
          color  base colour        top / bottom  colours blended in towards the part's top / bottom
          wear   0..1 light worn edges on bevels (.35)     dirt  0..1 grime near the ground (.45)
          vary   0..1 difference from part to part and blotches (.08)     ao  0..1 strength of baked occlusion (1)
          grain  (x,y,z) direction of the wood grain; found from the part's shape when left out
          fn     python function (position, normal, rgb) -> rgb, linear, for anything special"""
        for ob in _list(objs):
            if color is not None:
                ob['col'] = [float(v) for v in srgb(color)]
            if mat:
                ob['mat'] = mat
            fn = kw.pop('fn', None)
            if fn:
                self.fns = getattr(self, 'fns', {}); self.fns[ob.name] = fn
            d = json.loads(ob['paint']); d.update({k: (list(map(float, srgb(v))) if k in ('top', 'bottom') else v) for k, v in kw.items()})
            ob['paint'] = json.dumps(d)
            if fn:
                kw['fn'] = fn

    # ------------------------------------------------------------ snow
    def snow_cap(self, objs=None, depth=.08, angle=52, overhang=.45, patchy=0.0, bridge=.6, bank=.8, smooth=1.0,
                 under=None, tris=None, zmin=-9, res=1.0, mat=SNOW):
        """Fresh snow lying on whatever the sky can see of objs (default: all parts so far): thick, soft, a little over
        the edges, piled against things that stand up out of it.
          depth     metres of snow on a flat top      angle     steepest slope that holds snow, degrees
          overhang  lip past the edge, as a share of depth    patchy  0..1 bare spots     bridge  gaps closed, share of depth
          bank      extra depth against upright neighbours    under   more objects that shelter objs but get no snow
          zmin      no snow below this height          tris     triangles wanted; left out, finish() shares out the budget
          res       >1 finer grid, for thin or fiddly things"""
        objs = _list(objs) if objs is not None else [o for o in self.parts if not o.get('is_snow')]
        shelter = objs + (_list(under) if under else [])
        V, _ = _tris(objs)
        tag = BVHTree.FromPolygons(*[a.tolist() for a in _tris(objs)], all_triangles=True)
        sky = _bvh(shelter)
        lo, hi = V.min(0), V.max(0)
        h = max(depth / 3.6, float(max(hi[:2] - lo[:2])) / 300) / res
        o = overhang * depth
        pad = o + depth + 4 * h
        org2 = lo[:2] - pad
        nx, ny = (int(math.ceil((hi[i] - lo[i] + 2 * pad) / h)) + 1 for i in (0, 1))
        H = np.full((nx, ny), np.nan); Nz = np.zeros((nx, ny))
        down = Vector((0, 0, -1)); ztop = float(hi[2]) + 5
        if under:
            ztop = max(ztop, float(_tris(under)[0][:, 2].max()) + 5)
        for i in range(nx):
            for j in range(ny):
                p = Vector((org2[0] + i * h, org2[1] + j * h, ztop))
                q, n, _i, _d = sky.ray_cast(p, down)
                if q is None or q.z < zmin:
                    continue
                if under and tag.find_nearest(q, 1e-3)[0] is None:
                    continue
                H[i, j] = q.z; Nz[i, j] = abs(n.z)
        c = math.cos(math.radians(angle))
        X, Y = np.meshgrid(org2[0] + np.arange(nx) * h, org2[1] + np.arange(ny) * h, indexing='ij')
        N1 = np.array([[nz((X[i, j], Y[i, j], 0), .9, self.seed) for j in range(ny)] for i in range(nx)])
        N2 = np.array([[nz((X[i, j], Y[i, j], 3), 3.2, self.seed) for j in range(ny)] for i in range(nx)])
        on = ~np.isnan(H) & (_blur(Nz, .7) > c)
        if patchy:
            on &= (N1 * .6 + N2 * .6) > (patchy * 1.3 - .75)
        jump = max(depth * .9, 1.6 * h)
        # close narrow gaps (between planks, between branches) when both sides are about level
        g = int(round(bridge * depth / h))
        for _ in range(max(0, g)):
            add = np.zeros_like(on); Hn = H.copy()
            for ax in (0, 1):
                for w in (1, 2):
                    a, b = np.roll(on, w, ax), np.roll(on, -w, ax); ha, hb = np.roll(H, w, ax), np.roll(H, -w, ax)
                    with np.errstate(invalid='ignore'):
                        k = ~on & ~add & a & b & (np.abs(ha - hb) < depth) & ~(H > np.maximum(ha, hb) + jump)
                    Hn[k] = ((ha + hb) / 2)[k]; add |= k
            if not add.any():
                break
            H = Hn; on |= add
        if not on.any():
            print('snow_cap: nothing faces the sky'); return None
        Hf = np.where(on, H, -1e3)
        edge = np.zeros_like(on); wall = np.zeros_like(on)
        Hall = np.where(np.isnan(H), -1e3, H)
        for ax in (0, 1):
            for s in (1, -1):
                nb = np.roll(Hall, s, ax); nbon = np.roll(on, s, ax)
                wall |= on & (nb > Hf + jump)
                edge |= on & ((~nbon & (nb <= Hf + jump)) | (nbon & (nb < Hf - jump)))
        def tree(m):
            pts = np.argwhere(m); t = KDTree(len(pts))
            for k, (a, b) in enumerate(pts):
                t.insert((a * h, b * h, 0), k)
            t.balance(); return t, pts
        w = depth * 1.45
        d_in = np.full(H.shape, 9.0); near = None
        if edge.any():
            et, epts = tree(edge)
            for i, j in np.argwhere(on):
                d_in[i, j] = et.find((i * h, j * h, 0))[2]
        prof = lambda d: np.sqrt(np.clip(1 - (1 - np.clip(d / w, 0, 1)) ** 2, 0, 1))
        full = depth * (1 + .22 * N1 + .12 * N2)
        slope = np.where(on, .55 + .45 * sm(c, min(1, c + .3), Nz), 1)
        th = full * prof(d_in + o + h * .5) * slope
        if bank and wall.any():
            wt, _p = tree(wall)
            for i, j in np.argwhere(on):
                d = wt.find((i * h, j * h, 0))[2]
                th[i, j] += depth * bank * math.exp(-d / (depth * 1.1))
        # even the top out inside each sheet, so snow hides small steps instead of copying them
        top = np.where(on, H + th, np.nan)
        for _ in range(int(3 * smooth)):
            s = np.zeros(H.shape); n = np.zeros(H.shape)
            for ax in (0, 1):
                for q in (1, -1):
                    t = np.roll(top, q, ax); k = on & np.roll(on, q, ax) & (np.abs(np.nan_to_num(np.roll(H, q, ax), nan=1e3) - np.nan_to_num(H, nan=-1e3)) < jump)
                    s += np.where(k, np.nan_to_num(t), 0); n += k
            top = np.where(on, np.where(n > 0, np.nan_to_num(top) * .45 + .55 * s / np.maximum(n, 1), top), np.nan)
        top = np.where(on, np.maximum(np.nan_to_num(top), Hf + .25 * th), np.nan)
        bot = np.where(on, H - max(1.6 * h, depth * .35), np.nan)
        layers = [(bot, top)]
        if edge.any() and o > 0:
            ot, ob_ = np.full(H.shape, np.nan), np.full(H.shape, np.nan)
            R = int(math.ceil(o / h)) + 1
            cand = np.zeros_like(on)
            for a, b in epts:
                cand[max(0, a - R):a + R + 1, max(0, b - R):b + R + 1] = True
            for i, j in np.argwhere(cand):
                p, k, d = et.find((i * h, j * h, 0))
                a, b = epts[k]
                lip = o * (1 + .35 * N2[i, j])
                if d > lip or (on[i, j] and H[i, j] > H[a, b] - jump) or (Hall[i, j] > H[a, b] + th[a, b]):
                    continue
                f = 1 - d / lip
                droop = depth * .55 * (d / lip) ** 1.5
                t = top[a, b] - H[a, b]
                ot[i, j] = H[a, b] + t * math.sqrt(max(0, 1 - (1 - f) ** 2)) * .95 - droop * .5
                ob_[i, j] = H[a, b] - depth * .22 - droop
            if not np.isnan(ot).all():
                layers.append((ob_, ot))
        z0 = float(min(np.nanmin(b) for b, _ in layers)) - 3 * h; z1 = float(max(np.nanmax(t) for _, t in layers)) + 3 * h
        shape = (nx, ny, int(math.ceil((z1 - z0) / h)) + 1)
        org = (org2[0], org2[1], z0)
        P, Q, N = _nets(_solid(layers, org, h, shape, 1.05 * smooth + .15), org, h)
        # drop what is buried in the object: below its surface, or inside it
        gi = np.clip(np.round((P[:, 0] - org2[0]) / h).astype(int), 0, nx - 1); gj = np.clip(np.round((P[:, 1] - org2[1]) / h).astype(int), 0, ny - 1)
        hid = on[gi, gj] & (P[:, 2] < Hf[gi, gj] - .35 * h)
        return self._snow_obj(P, Q, N, hid, tris, depth, mat)

    def snow_drift(self, objs=None, height=.22, reach=.7, wind=(.4, -1), lumpy=.35, tris=None, mat=SNOW):
        """A drift of snow lying against the foot of objs, fading out below ground level at `reach` metres.
        wind: where the snow comes FROM; that side and the far lee get more."""
        objs = _list(objs) if objs is not None else [o for o in self.parts if not o.get('is_snow')]
        V, _ = _tris(objs); low = V[V[:, 2] < max(.4, height * 1.5)]
        if not len(low):
            low = V
        bvh = _bvh(objs)
        lo, hi = V.min(0)[:2], V.max(0)[:2]
        lo = np.maximum(lo, low.min(0)[:2] - .3); hi = np.minimum(hi, low.max(0)[:2] + .3)
        h = max(height / 6, float(max(hi - lo)) / 200, .02); pad = reach * 1.35 + 3 * h
        org2 = lo - pad; nx, ny = (int(math.ceil((hi[i] - lo[i] + 2 * pad) / h)) + 1 for i in (0, 1))
        top = np.full((nx, ny), np.nan); W = Vector((*wind, 0)); W = W.normalized() if W.length else W
        for i in range(nx):
            for j in range(ny):
                x, y = org2[0] + i * h, org2[1] + j * h
                q, n, _i, d = bvh.find_nearest(Vector((x, y, .06)), reach * 1.6)
                if q is None:
                    continue
                away = Vector((x - q.x, y - q.y, 0))
                k = away.normalized().dot(W) if away.length > 1e-4 else 0
                d = away.length
                r = reach * (1 + .3 * k * abs(k) + lumpy * .5 * nz((x, y, 0), 1.1, self.seed))
                t = 1 - d / max(r, .05)
                top[i, j] = height * (1 + .35 * k + lumpy * nz((x, y, 7), 1.7, self.seed)) * max(0, t) ** 1.7 - .05 * (1 - max(0, t)) - max(0, -t) * .2
        top[top < -.09] = np.nan
        bot = np.where(np.isnan(top), np.nan, -.16)
        shape = (nx, ny, int(math.ceil((np.nanmax(top) + .2 + 5 * h) / h)) + 1); org = (org2[0], org2[1], -.2 - 2 * h)
        P, Q, N = _nets(_solid([(bot, top)], org, h, shape, 1.0), org, h)
        return self._snow_obj(P, Q, N, P[:, 2] < -.045, tris, height, mat)

    def snow_lumps(self, lumps, blend=.10, rough=.02, tris=None, floor=-.06, res=1.0, mat=SNOW):
        """Packed snow melted into one piece: heaps, fort walls, snowmen. lumps = [(x, y, z, r)] or [(x, y, z, rx, ry, rz)];
        blend: metres over which neighbours flow together; rough: size of the surface lumps."""
        L = [(*l[:3], *(l[3:6] if len(l) >= 6 else (l[3],) * 3)) for l in lumps]
        lo = np.min([[l[i] - l[3 + i] for i in range(3)] for l in L], 0) - blend * 2; hi = np.max([[l[i] + l[3 + i] for i in range(3)] for l in L], 0) + blend * 2
        lo[2] = max(lo[2], floor - .1)
        h = max(float((hi - lo).max()) / 72, min(min(l[3:6]) for l in L) / 7) / res
        G = [lo[i] + np.arange(int(math.ceil((hi[i] - lo[i]) / h)) + 2) * h for i in range(3)]
        X, Y, Z = np.meshgrid(*G, indexing='ij'); D = np.full(X.shape, 1e3)
        for x, y, z, a, b, c in L:
            k = np.sqrt(((X - x) / a) ** 2 + ((Y - y) / b) ** 2 + ((Z - z) / c) ** 2); d = (k - 1) * min(a, b, c)
            t = np.clip(.5 + .5 * (D - d) / blend, 0, 1); D = D + (d - D) * t - blend * t * (1 - t)
        if rough:
            near = np.argwhere(np.abs(D) < rough * 2 + 2 * h)
            for i, j, k in near:
                q = (X[i, j, k], Y[i, j, k], Z[i, j, k]); D[i, j, k] -= rough * (nz(q, 2.6, self.seed) + .6 * nz(q, 6.5, self.seed + 4))
        D = np.maximum(D, floor - Z)
        P, Q, N = _nets(_blur(-D / h, .6), lo, h)
        return self._snow_obj(P, Q, N, P[:, 2] < floor + .6 * h, tris, .08, mat)

    def _snow_obj(self, P, Q, N, hid, tris, depth, mat):
        Q = Q[~hid[Q].all(1)]
        used = np.unique(Q); re = np.full(len(P), -1); re[used] = np.arange(len(used))
        P, N, Q = P[used], N[used], re[Q]
        ob = _from('snow', P, Q)
        bm = bmesh.new(); bm.from_mesh(ob.data)       # crumbs smaller than a mitten are noise, not snow
        seen, kill = set(), []
        for v in bm.verts:
            if v in seen:
                continue
            isl, st = [], [v]; seen.add(v)
            while st:
                a = st.pop(); isl.append(a)
                for e in a.link_edges:
                    b = e.other_vert(a)
                    if b not in seen:
                        seen.add(b); st.append(b)
            if max((a.co - isl[0].co).length for a in isl) < depth * 1.1:
                kill += isl
        bmesh.ops.delete(bm, geom=kill, context='VERTS'); bm.to_mesh(ob.data); bm.free()
        t = KDTree(len(P))
        for i, p in enumerate(P):
            t.insert(p, i)
        t.balance(); self._hi = getattr(self, '_hi', {}); self._hi[ob.name] = (t, N)
        self._add(ob, mat, SNOW_TOP, smooth=180, wear=0, dirt=0, vary=0, snow=1)
        ob['is_snow'] = 1; ob['want'] = tris or 0; ob['depth'] = depth
        self.snow.append(ob)
        return ob

    def icicles(self, a, b, n=8, length=.25, r=.018, seg=5, mat='srfw_ice', color='#cfe8f6'):
        """A row of icicles hanging along the line a -> b."""
        a, b = Vector(a), Vector(b); out = []
        for i in range(n):
            p = a.lerp(b, (i + self.rnd.uniform(.15, .85)) / n); L = length * self.rnd.uniform(.35, 1) ; q = r * (.6 + .6 * L / length)
            dx, dy = self.rnd.uniform(-.06, .06) * L, self.rnd.uniform(-.06, .06) * L
            out.append(self.tube([p + Vector((0, 0, .02)), p - Vector((dx * .4, dy * .4, L * .45)), p - Vector((dx, dy, L))], [q, q * .55, .001], mat, color, seg=seg, caps=False, wear=0, dirt=0))
        return out

    # ------------------------------------------------------------ finish
    def tri_count(self, objs=None):
        return sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in (objs if objs is not None else self.parts))

    def decimate(self, ob, tris):
        """Bring one part down to about `tris` triangles (organic parts; keep bevelled ones as built)."""
        n = self.tri_count([ob])
        if n > tris:
            m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = max(.002, tris / n); m.use_collapse_triangulate = True
            hi = getattr(self, '_hi', {}).get(ob.name)
            _bake(ob)
            if hi and len(ob.data.vertices):       # keep the smooth shading of the dense version
                ob.data.normals_split_custom_set_from_vertices([tuple(hi[1][hi[0].find(v.co)[1]]) for v in ob.data.vertices])
        return ob

    def finish(self, budget=None, ao=1.0, ao_reach=None, dirt_height=.35, off_centre=False, lod=False):
        """Paint, bake, join, check the budget and write assets/props/<name>.glb. Returns the triangle count."""
        budget = budget or self.budget
        hard = [o for o in self.parts if not o.get('is_snow')]
        snow = [o for o in self.snow if o in self.parts]
        left = budget - self.tri_count(hard) - sum(o['want'] for o in snow)
        free = [o for o in snow if not o['want']]
        area = {o.name: sum(p.area for p in o.data.polygons) / o['depth'] ** 1.2 for o in free}
        for o in snow:
            want = o['want'] or max(60, min(int(left * .97 * area[o.name] / max(1e-9, sum(area.values()))), int(120 + 5 * area[o.name] * o['depth'] ** 1.2 / max(.0009, (o['depth'] * .9) ** 2))))
            self.decimate(o, want)
        Pos, Nor, UV, Tint, Mat, Ob, Bev = [], [], [], [], [], [], []
        mats = []
        solid = _bvh(hard, True) if hard else None
        allv = _tris(self.parts)[0]
        zlo, zhi = allv[:, 2].min(), allv[:, 2].max()
        for k, ob in enumerate(self.parts):
            ps = json.loads(ob['paint'])
            is_snow = bool(ob.get('is_snow'))
            me = ob.data
            if not is_snow:
                me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
                if not me.has_custom_normals:
                    me.set_sharp_from_angle(angle=math.radians(ob['smooth']))
                    if ob['smooth'] <= 45:
                        m = ob.modifiers.new('w', 'WEIGHTED_NORMAL'); m.keep_sharp = True; m.weight = 80
                        _bake(ob); me = ob.data
            if not len(me.polygons):
                continue
            bev = self._bevels(me) if ps.get('wear', .35) else np.zeros(len(me.polygons))
            me.calc_loop_triangles()
            T = np.empty(len(me.loop_triangles) * 3, np.int64); me.loop_triangles.foreach_get('loops', T)
            pi = np.empty(len(me.loop_triangles), np.int64); me.loop_triangles.foreach_get('polygon_index', pi)
            lv = np.empty(len(me.loops), np.int64); me.loops.foreach_get('vertex_index', lv)
            co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
            cn = np.empty(len(me.loops) * 3); me.corner_normals.foreach_get('vector', cn); cn = cn.reshape(-1, 3)
            P, N = co[lv[T]], cn[T]
            s = ob['mat'].split('_', 1)
            if s[0] == 'srf':
                if me.uv_layers:
                    uv = np.empty(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)[T]
                else:
                    uv = self._box_uv(P, s[1], ps.get('grain'))
                uv = uv + (np.array([self.rnd.random(), self.rnd.random()]) * 3 if s[1] in GRAINED else 0)
            else:
                uv = np.zeros((len(P), 2))
            Pos.append(P); Nor.append(N); UV.append(uv)
            ti = me.color_attributes.get('Tint')
            if ti:
                q = np.empty(len(me.vertices) * 4, np.float32); ti.data.foreach_get('color', q); Tint.append(q.reshape(-1, 4)[lv[T]][:, :3])
            else:
                Tint.append(np.ones((len(P), 3)))
            if ob['mat'] not in mats:
                mats.append(ob['mat'])
            Mat.append(np.full(len(P) // 3, mats.index(ob['mat'])))
            Ob.append(np.full(len(P), k))
            Bev.append(np.repeat(bev[pi], 3))
        Pos, Nor, UV = np.concatenate(Pos), np.concatenate(Nor), np.concatenate(UV)
        Mat, Ob, Bev, Tint = np.concatenate(Mat), np.concatenate(Ob), np.concatenate(Bev), np.concatenate(Tint)
        Nor /= np.maximum(np.linalg.norm(Nor, axis=1, keepdims=True), 1e-9)
        # baked occlusion, once per distinct corner
        key = np.round(np.concatenate([Pos * 2000, Nor * 40], 1)).astype(np.int64)
        _u, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
        reach = ao_reach or float(np.clip(np.max(allv.max(0) - allv.min(0)) * .35, .35, 1.6))
        full = _bvh(self.parts, True)
        issnow = np.array([bool(o.get('is_snow')) for o in self.parts])
        flat = [json.loads(o['paint']).get('ao', 1) == 0 for o in self.parts]
        A = np.array([1.0 if flat[Ob[i]] else self._ao(full if issnow[Ob[i]] else solid, Pos[i], Nor[i], reach) for i in first])[inv]
        Col = np.ones((len(Pos), 3))
        for k, ob in enumerate(self.parts):
            m = Ob == k
            if m.any():
                Col[m] = self._paint(ob, Pos[m], Nor[m], A[m], Bev[m], ao, dirt_height)
        n = self._write(Pos, Nor, UV, Col * Tint, Mat, mats, off_centre)
        size = allv.max(0) - allv.min(0)
        if n > budget * 1.02:
            print(f'KIT WARNING: {self.name} has {n} triangles, budget {budget}')
        print(f'KIT {self.name}: {n} tris ({self.tri_count(snow)} snow), {len(mats)} materials {mats}, {size[0]:.2f} x {size[1]:.2f} x {size[2]:.2f} m')
        return n

    def _bevels(self, me):
        """1 for the narrow faces that round off an edge, 0 elsewhere."""
        bm = bmesh.new(); bm.from_mesh(me); out = np.zeros(len(bm.faces))
        for f in bm.faces:
            L = max(e.calc_length() for e in f.edges)
            if f.calc_area() / max(L, 1e-6) > .045:
                continue
            cv = sum(1 for e in f.edges if len(e.link_faces) == 2 and e.calc_face_angle_signed(0) > math.radians(14))
            if cv >= 2:
                out[f.index] = 1
        bm.free()
        return out

    def _box_uv(self, P, surf, grain):
        """Metre UVs from the side each triangle faces. Wood: U follows the longest direction of the part."""
        if grain is not None:
            g = np.array(grain, float); g /= np.linalg.norm(g)
        elif surf in GRAINED:
            q = np.unique(np.round(P, 4), axis=0); w, v = np.linalg.eigh(np.cov((q - q.mean(0)).T) + np.eye(3) * 1e-12)
            g = v[:, 2] if w[2] > 1.5 * w[1] else np.array([1.0, 0, 0])
            for a in np.eye(3):
                if abs(g @ a) > .97:
                    g = a
        else:
            g = np.array([1.0, 0, 0])
        up = np.array([0, 0, 1.0]) if abs(g[2]) < .9 else np.array([0, 1.0, 0])
        b = np.cross(up, g); b /= np.linalg.norm(b); c = np.cross(g, b)
        T = P.reshape(-1, 3, 3); fn = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
        d = np.abs(np.stack([fn @ g, fn @ b, fn @ c], -1)); ax = np.repeat(d.argmax(1), 3)
        G, B, C = P @ g, P @ b, P @ c
        return np.stack([np.where(ax == 0, B, G), np.where(ax == 2, B, C)], -1)

    _dirs = None

    def _ao(self, bvh, p, n, reach):
        if bvh is None:
            return 1.0
        if Prop._dirs is None:
            r = random.Random(5); D = []
            for i in range(40):
                u = (i + .5) / 40; a = i * 2.399963 + r.random() * .3
                D.append((math.sqrt(u) * math.cos(a), math.sqrt(u) * math.sin(a), math.sqrt(1 - u)))
            Prop._dirs = D
        n = Vector(n); t = n.orthogonal().normalized(); b = n.cross(t); o = Vector(p) + n * .006
        occ = inside = 0
        for x, y, z in Prop._dirs:
            d = t * x + b * y + n * z
            q, m, _i, L = bvh.ray_cast(o, d, reach)
            if q is not None:
                if m.dot(d) > 0:
                    inside += 1           # hit the back of a face: this corner is stuck inside another part
                else:
                    occ += (1 - L / reach) ** .7
        if inside > 14:
            return .62
        return 1 - occ / 40

    def _paint(self, ob, P, N, A, bev, ao, dh):
        s = json.loads(ob['paint']); mat = ob['mat']; seed = self.parts.index(ob) * 3.17
        c = np.repeat(lin(ob['col'])[None], len(P), 0)
        if mat.startswith('glow') or mat == 'glass':
            return np.ones_like(c) if mat.startswith('glow') else c
        z = P[:, 2]; t = (z - z.min()) / max(1e-6, z.max() - z.min())
        if 'bottom' in s:
            c = c + (lin(s['bottom']) - c) * (1 - sm(0, .65, t))[:, None]
        if 'top' in s:
            c = c + (lin(s['top']) - c) * sm(.35, 1, t)[:, None]
        if s.get('snow'):
            low = lin(SNOW_LOW); k = np.clip(sm(.25, .95, A) * .75 + .25 * sm(-.3, .5, N[:, 2]), 0, 1)
            c = low + (c - low) * k[:, None]
            return self._fn(ob, P, N, c * (.72 + .28 * A)[:, None] ** ao)
        v = s.get('vary', .08)
        if v:
            r = random.Random(int(seed * 100) + 3); k = 1 + v * r.uniform(-1, 1); w = v * .5 * r.uniform(-1, 1)
            b = np.array([nz(p, 2.3, seed) for p in P])
            c = c * (k * (1 + v * 1.2 * b))[:, None] * np.array([1 + w, 1, 1 - w])
        we = s.get('wear', .35)
        if we:
            q = bev * we * (.65 + .5 * np.array([nz(p, 5, seed) for p in P]))
            c = c * (1 + 1.1 * q)[:, None] + (.05 * q)[:, None]
        c = c * (.84 + .16 * sm(0, 1, t))[:, None]
        di = s.get('dirt', .45)
        if di:
            q = di * (1 - sm(0, dh, z + .07 * np.array([nz(p, 4, seed) for p in P])))
            c = c * (1 - q[:, None] * np.array([.42, .47, .52]))
        a = np.clip(A, .22, 1) ** (1.15 * ao * s.get('ao', 1))
        c = c * (np.array([.0, .015, .05]) * (1 - a)[:, None] + a[:, None])      # occlusion goes cool, not black
        return self._fn(ob, P, N, c)

    def _fn(self, ob, P, N, c):
        f = getattr(self, 'fns', {}).get(ob.name)
        return np.array([f(p, n, q) for p, n, q in zip(P, N, c)]) if f else c

    def _write(self, P, N, UV, C, Mat, mats, off_centre):
        """A small GLB: float positions, byte normals, 16-bit colour. One mesh, one primitive per material."""
        yup = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], -1)
        P, N = yup(P), yup(N)
        blob, views, acc, prims = b'', [], [], []

        def put(a, target, comp, typ, norm=False, mm=False):
            nonlocal blob
            blob += b'\0' * (-len(blob) % 4)
            views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': a.nbytes, 'target': target})
            if target == 34962:
                views[-1]['byteStride'] = a.nbytes // len(a)
            d = {'bufferView': len(views) - 1, 'componentType': comp, 'count': len(a) if typ != 'SCALAR' else a.size, 'type': typ}
            if norm:
                d['normalized'] = True
            if mm:
                d['min'] = [float(x) for x in a.min(0)]; d['max'] = [float(x) for x in a.max(0)]
            acc.append(d); blob += a.tobytes(); return len(acc) - 1
        total = 0; M = []
        for mi, name in enumerate(mats):
            f = np.repeat(Mat == mi, 3)
            p = np.round(P[f], 4).astype(np.float32); n = np.round(N[f] * 127).astype(np.int8); u = np.round(UV[f], 4).astype(np.float32)
            c = np.round(np.clip(C[f], 0, 1) * 65535).astype(np.uint16)
            hasuv = name.startswith('srf_')
            key = np.concatenate([np.round(p * 1e4).astype(np.int64), n, (c // 160)] + ([np.round(u * 2e3).astype(np.int64)] if hasuv else []), 1)
            _k, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
            tri = inv.reshape(-1, 3)
            q = p[first].astype(float); ar = np.linalg.norm(np.cross(q[tri[:, 1]] - q[tri[:, 0]], q[tri[:, 2]] - q[tri[:, 0]]), axis=1)
            tri = tri[(ar > 1e-9) & (tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 2])]
            total += len(tri)
            pad = lambda a, v: np.concatenate([a, np.full((len(a), 1), v, a.dtype)], 1)
            at = {'POSITION': put(p[first], 34962, 5126, 'VEC3', mm=True), 'NORMAL': None}
            nn = pad(n[first], 0)
            at['NORMAL'] = put(nn, 34962, 5120, 'VEC3', True)
            at['COLOR_0'] = put(pad(c[first], 65535), 34962, 5123, 'VEC4', True)
            if hasuv:
                at['TEXCOORD_0'] = put(u[first] * np.array([1, -1], np.float32), 34962, 5126, 'VEC2')
            ix = tri.ravel().astype(np.uint16 if len(first) < 65535 else np.uint32)
            prims.append({'attributes': at, 'indices': put(ix, 34963, 5123 if ix.dtype == np.uint16 else 5125, 'SCALAR'), 'material': mi})
            s = name.split('_', 1); surf = s[1] if s[0] in ('srf', 'srfw') else ''
            me, ro = METALS.get(surf, (0, ROUGH.get(surf, .85)))
            m = {'name': name, 'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, 1], 'metallicFactor': me, 'roughnessFactor': ro}}
            if s[0] == 'glow':
                e = [float(v) for v in lin(s[1])]
                m['emissiveFactor'] = e; m['pbrMetallicRoughness']['baseColorFactor'] = [*e, 1]
                m['extensions'] = {'KHR_materials_emissive_strength': {'emissiveStrength': 3}}
            if name == 'glass':
                m['alphaMode'] = 'BLEND'; m['pbrMetallicRoughness'].update(baseColorFactor=[1, 1, 1, .35], roughnessFactor=.08)
            if surf in ('needle', 'leaf', 'canvas', 'cloth', 'paper'):
                m['doubleSided'] = True
            M.append(m)
        ext = ['KHR_mesh_quantization']; used = ext + (['KHR_materials_emissive_strength'] if any('extensions' in m for m in M) else [])
        g = {'asset': {'version': '2.0', 'generator': "Snowbody's Safe prop kit", 'extras': {'kind': self.kind, 'budget': self.budget, 'offCentre': bool(off_centre)}},
             'extensionsUsed': used, 'extensionsRequired': ext, 'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'name': self.name, 'mesh': 0}],
             'meshes': [{'name': self.name, 'primitives': prims}], 'materials': M, 'accessors': acc, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}
        j = json.dumps(g, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); blob += b'\0' * (-len(blob) % 4)
        os.makedirs(OUT, exist_ok=True)
        with open(os.path.join(OUT, self.name + '.glb'), 'wb') as fh:
            fh.write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(blob)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(blob), 0x004E4942) + blob)
        return total


if __name__ == '__main__':
    # blender --background --factory-startup --python kit.py -- <name> [<name> ...]
    sys.path.insert(0, HERE); sys.modules['kit'] = sys.modules['__main__']; sys.dont_write_bytecode = True
    import runpy, traceback
    bad = 0
    for nm in sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []:
        try:
            runpy.run_path(os.path.join(HERE, 'props', nm + '.py'), run_name='prop')
        except Exception:
            traceback.print_exc(); print(f'KIT FAILED: {nm}'); bad = 1
    sys.stdout.flush(); os._exit(bad)
