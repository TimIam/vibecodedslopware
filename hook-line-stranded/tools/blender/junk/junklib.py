"""Shared helpers for build.py: numpy meshes, AO + curvature bake, and the compact .bin the game loads.
Model space (Blender): front = -Y, nose/toe/neck = -X, up = +Z. Written as three.js space: x=-by, y=bz, z=-bx.
.bin = u32 header length, JSON header, then per part: int16x4 pos, int8x4 normal, u8x4 (ao, curvature, mask, rand), [u16x2 uv], index."""
import bpy, bmesh, json, struct, os, random, gzip
import numpy as np
from mathutils import Vector, noise, Matrix
from mathutils.bvhtree import BVHTree
HERE = os.path.dirname(os.path.abspath(__file__)); GAME = os.path.abspath(os.path.join(HERE, '..', '..', '..')); OUT = os.path.join(GAME, 'assets', 'junk')
A = np.array
def fbm(p, f=1.0, o=3): return noise.fractal(Vector(p) * f, 1.0, 2.0, o)
def nz(p, f=1.0): return noise.noise(Vector(p) * f)
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def unit(v): v = np.asarray(v, float); return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)
def catmull(pts, n):
    P = np.asarray(pts, float); m = len(P) - 1; t = np.linspace(0, m, n); i = np.clip(t.astype(int), 0, m - 1); f = (t - i)[:, None]
    a, b, c, d = P[np.clip(i - 1, 0, m)], P[i], P[i + 1], P[np.clip(i + 2, 0, m)]
    return 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f**2 + (3 * b - a - 3 * c + d) * f**3)
class Part:
    def __init__(s, name, mat, V, F, uv=None, mask=None, angle=40, weld=0):
        s.name, s.mat, s.V, s.F, s.uv, s.angle, s.weld = name, mat, np.asarray(V, float), [tuple(int(i) for i in f) for f in F], uv, angle, weld
        s.mask = np.zeros(len(s.V)) if mask is None else np.asarray(mask, float)
def grid_faces(nu, nv, cu=False, flip=False, off=0):
    F = []
    for j in range(nv - 1):
        for i in range(nu if cu else nu - 1):
            a, b = j * nu + i, j * nu + (i + 1) % nu; q = (a, b, b + nu, a + nu); F.append(tuple(off + k for k in (q[::-1] if flip else q)))
    return F
def frames(P):
    T = unit(np.gradient(P, axis=0)); n = np.cross(T[0], [0, 0, 1.0]); n = n if np.linalg.norm(n) > .1 else np.cross(T[0], [0, 1.0, 0]); N = [unit(n)]
    for i in range(1, len(P)): v = N[-1] - T[i] * np.dot(N[-1], T[i]); N.append(unit(v))
    N = A(N); return T, N, np.cross(T, N)
def tube(P, r, segs=8, flat=1.0, up=None, caps=True):
    P = np.asarray(P, float); T, N, B = frames(P)
    if up is not None: B = unit(np.cross(T, up)); N = np.cross(B, T)
    r = np.broadcast_to(r, len(P)); a = np.arange(segs) / segs * 2 * np.pi
    V = (P[:, None] + (N[:, None] * np.sin(a)[None, :, None] * flat + B[:, None] * np.cos(a)[None, :, None]) * r[:, None, None]).reshape(-1, 3)
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    uv = np.stack([np.tile(a / (2 * np.pi), len(P)), np.repeat(L * .01, segs)], 1); F = grid_faces(segs, len(P), True)
    if caps: F += [tuple(range(segs))[::-1], tuple(range(len(V) - segs, len(V)))]
    if up is None: F = [f[::-1] for f in F]
    else: F = [f[::-1] for f in F]
    return V, F, uv
def merge(items):
    V, F, U, n = [], [], [], 0
    for it in items:
        V.append(it[0]); F += [tuple(i + n for i in f) for f in it[1]]; n += len(it[0]); U.append(it[2] if len(it) > 2 and it[2] is not None else np.zeros((len(it[0]), 2)))
    return np.concatenate(V), F, np.concatenate(U)
def dome(c, n, r, h, segs=10, rings=3):
    n = unit(n); t = unit(np.cross(n, [0.31, 0.2, 0.93])); b = np.cross(n, t); V, a = [], np.arange(segs) / segs * 2 * np.pi
    for k in range(rings):
        q = k / rings * np.pi / 2; V += [A(c) + n * h * np.sin(q) + (t * np.cos(x) + b * np.sin(x)) * r * np.cos(q) for x in a]
    V.append(A(c) + n * h); F = grid_faces(segs, rings, True); L = len(V) - 1; F += [(L - segs + i, L - segs + (i + 1) % segs, L) for i in range(segs)]
    return A(V), F
def to_mesh(V, F):
    m = bpy.data.meshes.new('m'); m.from_pydata([tuple(v) for v in V], [], F); m.update(); return m
def modify(V, F, fn):
    """Run modifiers on a mesh: fn(obj) adds them."""
    o = bpy.data.objects.new('o', to_mesh(V, F)); bpy.context.collection.objects.link(o); fn(o); bpy.context.view_layer.update()
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); m = e.to_mesh(); V = A([v.co[:] for v in m.vertices]); F = [tuple(p.vertices) for p in m.polygons]; e.to_mesh_clear(); bpy.data.objects.remove(o); return V, F
def glb(name):
    """Import a Sculta GLB: {part name: (V, F, material name)} in the .sculta file's own axes."""
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=os.path.join(os.environ['JUNK_GLB'], name + '.glb')); bpy.context.view_layer.update(); r = {}
    for o in list(set(bpy.data.objects) - before):
        if o.type == 'MESH':
            bm = bmesh.new(); bm.from_mesh(o.data); bm.transform(o.matrix_world); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
            bmesh.ops.dissolve_limit(bm, angle_limit=0.002, verts=bm.verts, edges=bm.edges); bm.verts.index_update()
            r[o.name.split('.')[0]] = (A([v.co[:] for v in bm.verts]), [tuple(v.index for v in f.verts) for f in bm.faces], o.data.materials[0].name.split('.')[0] if o.data.materials else 'x'); bm.free()
    for o in list(set(bpy.data.objects) - before): bpy.data.objects.remove(o)
    return r
def slice_up(V, F, step, inset=0, min_area=8):
    """Inset the big flat faces (so edge wear stays at edges) and cut the mesh into step-sized cells for AO and dents."""
    bm = bmesh.new(); bm.from_mesh(to_mesh(V, F)); lo, hi = V.min(0), V.max(0)
    if inset: bmesh.ops.inset_individual(bm, faces=[f for f in bm.faces if f.calc_area() > min_area], thickness=inset, use_even_offset=True)
    for ax in range(3):
        if hi[ax] - lo[ax] > step * 1.6:
            n = int(round((hi[ax] - lo[ax]) / step)); no = Vector([0, 0, 0]); no[ax] = 1
            for k in range(1, n): co = Vector(lo); co[ax] = lo[ax] + (hi[ax] - lo[ax]) * k / n; bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no, dist=0.02)
    bm.verts.index_update(); V = A([v.co[:] for v in bm.verts]); F = [tuple(v.index for v in f.verts) for f in bm.faces]; bm.free(); return V, F
def bvh(parts): V, F, _ = merge([(p.V, p.F) for p in parts]); return BVHTree.FromPolygons([tuple(v) for v in V], F)
def scatter(tree, rays, per, spread, size, seed=1, keep=None, gap=.8):
    """Clusters of barnacles etc.: rays = [(origin, dir)] choose cluster centres. Returns [pos, normal, size]."""
    R = random.Random(seed); out = []
    for o, d in rays:
        h = tree.ray_cast(Vector(o), Vector(d).normalized())
        if h[0] is None: continue
        c, n = h[0], h[1]; t = n.orthogonal().normalized(); b = n.cross(t)
        for k in range(R.randint(*per)):
            q = spread * R.random() ** .8 if k else 0; a = R.random() * 6.283; s = (size[0] + (size[1] - size[0]) * R.random() ** 1.7) * (1.15 - .55 * q / spread)
            g = tree.ray_cast(c + (t * np.cos(a) + b * np.sin(a)) * q + n * spread * .8, -n, spread * 2)
            if g[0] is None or g[1].dot(n) < .25 or (keep and not keep(g[0])) or any((g[0] - e[0]).length < (s + e[2]) * gap for e in out): continue
            out.append((g[0].copy(), g[1].copy(), s))
    return out
def write(item, size, parts, marks=None, cols=(), ao_dist=.3, ao_floor=0, rays=36):
    allV = np.concatenate([p.V for p in parts]); lo, hi = allV.min(0), allV.max(0); c = (lo + hi) / 2; k = size / (hi - lo).max()
    X = lambda v: A([-(v[1] - c[1]), v[2] - c[2], -(v[0] - c[0])]) * k
    D = lambda v: A([-v[1], v[2], -v[0]]); rd = lambda a: [round(float(x), 5) for x in a]
    tree = bvh([p for p in parts if p.mat not in ('glass',)] or parts); rs = np.random.RandomState(7); z = rs.rand(rays); ph = rs.rand(rays) * 6.283
    H = np.stack([np.sqrt(z) * np.cos(ph), np.sqrt(z) * np.sin(ph), np.sqrt(1 - z)], 1); L = (hi - lo).max() * ao_dist; eps = L * .004
    head = {'size': size, 'parts': [], 'marks': {}, 'col': [rd(list(X(s[0])) + [s[1] * k]) for s in cols]}; blob = b''; tot = 0
    def put(a):
        nonlocal blob
        while len(blob) % 4: blob += b'\0'
        o = len(blob); blob += a.tobytes(); return o
    for p in parts:
        m = to_mesh(p.V, p.F)
        if p.weld: bm = bmesh.new(); bm.from_mesh(m); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=p.weld); bm.to_mesh(m); bm.free()
        if p.weld: from_ = BVHTree  # uv/mask of welded parts are looked up by nearest original vertex
        m.shade_smooth(); m.set_sharp_from_angle(angle=np.radians(p.angle)); m.calc_loop_triangles()
        nv = len(m.vertices); co = np.zeros(nv * 3); m.vertices.foreach_get('co', co); co = co.reshape(-1, 3); vn = A([v.normal[:] for v in m.vertices])
        src = np.arange(nv)
        if p.weld:
            from mathutils.kdtree import KDTree
            kd = KDTree(len(p.V)); [kd.insert(Vector(v), i) for i, v in enumerate(p.V)]; kd.balance(); src = A([kd.find(Vector(v))[1] for v in co])
        e = np.zeros(len(m.edges) * 2, int); m.edges.foreach_get('vertices', e); e = e.reshape(-1, 2); d = co[e[:, 1]] - co[e[:, 0]]; ln = np.linalg.norm(d, axis=1) + 1e-9
        cur, cnt = np.zeros(nv), np.zeros(nv)
        for a, b, s in ((0, 1, -1), (1, 0, 1)): np.add.at(cur, e[:, a], s * (d * vn[e[:, a]]).sum(1) / ln); np.add.at(cnt, e[:, a], 1)
        cur /= np.maximum(cnt, 1); ao = np.zeros(nv)
        for i in range(nv):
            n = Vector(vn[i]); t = n.orthogonal().normalized(); b = n.cross(t); o = Vector(co[i]) + n * eps; s = 0.
            for h in H:
                q = tree.ray_cast(o, t * h[0] + b * h[1] + n * h[2], L)[3]; s += 1 if q is None else (q / L) ** 1.0 * .6
            ao[i] = s / rays
        ne = len(m.loops); cn = np.zeros(ne * 3); m.corner_normals.foreach_get('vector', cn); cn = cn.reshape(-1, 3); lv = np.zeros(ne, int); m.loops.foreach_get('vertex_index', lv)
        lt = np.zeros(len(m.loop_triangles) * 3, int); m.loop_triangles.foreach_get('loops', lt)
        key = np.concatenate([lv[:, None], np.round(cn * 40).astype(int)], 1); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1)
        vi = lv[first]; N = cn[first]; P = co[vi]; idx = inv[lt]
        P3 = np.stack([-(P[:, 1] - c[1]), P[:, 2] - c[2], -(P[:, 0] - c[0])], 1) * k; N3 = np.stack([-N[:, 1], N[:, 2], -N[:, 0]], 1)
        q = np.abs(P3).max(); rnd = rs.randint(0, 255); n = len(P3)
        pos = np.zeros((n, 4), np.int16); pos[:, :3] = np.round(P3 / q * 32767); nor = np.zeros((n, 4), np.int8); nor[:, :3] = np.round(N3 * 127)
        col = np.stack([np.clip(ao[vi], 0, 1) * 255, np.clip(cur[vi] * .9 + .5, 0, 1) * 255, np.clip(p.mask[src][vi], 0, 1) * 255, np.full(n, rnd)], 1).astype(np.uint8)
        big = n > 65535; r = {'name': p.name, 'mat': p.mat, 'n': n, 'q': float(q), 'pos': put(pos), 'nor': put(nor), 'col': put(col), 'idx': put(idx.astype(np.uint32 if big else np.uint16)), 'ni': len(idx), 'big': big}
        if p.uv is not None:
            u = p.uv[src][vi]; r['us'] = [float(max(u[:, 0].max(), 1e-6)), float(max(u[:, 1].max(), 1e-6))]; r['uv'] = put(np.round(u / A(r['us']) * 65535).clip(0, 65535).astype(np.uint16))
        head['parts'].append(r); tot += n
    for name, rows in (marks or {}).items():
        out = []
        for row in rows: # each row: position, then ('n' vectors as arrays/Vectors) or plain numbers ('*x' scaled via tuple ('s', x))
            r = list(X(row[0]))
            for v in row[1:]:
                if isinstance(v, tuple) and v[0] == 's': r.append(v[1] * k)
                elif isinstance(v, (Vector, np.ndarray)): r += list(D(v))
                else: r.append(v)
            out.append(rd(r))
        head['marks'][name] = out
    j = json.dumps(head, separators=(',', ':')).encode(); j += b' ' * (-(4 + len(j)) % 4)
    f = os.path.join(OUT, item + '.bin'); open(f, 'wb').write(gzip.compress(struct.pack('<I', len(j)) + j + blob, 9, mtime=0)); print('WROTE', item, tot, 'verts', os.path.getsize(f) // 1024, 'KB', 'k', k)
