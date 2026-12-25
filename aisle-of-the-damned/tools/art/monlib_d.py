"""Second-edition kit for the machine and spirit bosses (mon_bosses_c.py, mon_bosses_d.py). It sits on monlib.py and
changes nothing there: a model that calls d_style(m, ...) is assembled by build_d below, every other model by
monlib.build as before.

What it adds:
  materials   mat='srfw_iron' and friends (js/surfaces.js dresses them); the kit's old names ('satin', 'matte' ...)
              map onto a model's few surfaces with d_style(m, mats={...}), so a boss stays at six draw calls
  paint       tone(): every corner gets hue drift, cool shadow and warm top light, dirt in the hollows and low down,
              rust runs down painted steel, and bevels worn to lighter paint or bare metal
  shapes      rbox (bevelled, subdivided, deformable box), plate (bevelled plate cut to any outline), sculta()
              (parts modelled in tools/art/sculta/bosses/*.sculta), hose
  motion      dangle(): chains, hoses, tags and cloth are simulated as damped pendulums over every clip and baked;
              plant_ik(): two-bone legs keep their feet where they stand whatever the body does
  export      normals and weights stored as bytes, which takes a third off the file
"""
import os
import monlib
from monlib import *
from monlib import _rotm, _align, _fuse, _reset, _ground, _patch_anims, _outward, _clip_frames
from mon_folk import basis, Fr

rad = math.radians
X = Vector((1, 0, 0)); Y = Vector((0, 1, 0)); Z = Vector((0, 0, 1))
SCULTA = os.path.join(HERE, 'sculta', 'bosses')

# ------------------------------------------------------------------ surfaces
# mat -> (roughness without the library, wear colour or None = lighter paint, wear 0..1, grime 0..1, rust runs 0..1)
SURF = {
    'srfw_iron': (0.5, C('#a9afb5'), 0.75, 0.75, 0.0), 'srfw_paint_worn': (0.45, None, 0.35, 0.6, 0.3),   # the tile chips to steel by itself: paint the enamel
    'srfw_brass': (0.4, C('#ffe39a'), 0.7, 0.75, 0.0), 'srfw_gold': (0.35, C('#ffe9a8'), 0.7, 0.6, 0.0),
    'srfw_copper': (0.42, C('#f0b48a'), 0.6, 0.7, 0.0), 'srfw_rust': (0.85, C('#c9793c'), 0.5, 0.5, 0.2),
    'srfw_rubber': (0.8, C('#5a5a62'), 0.5, 0.6, 0.0), 'srfw_leather': (0.7, None, 0.6, 0.6, 0.0),
    'srfw_cloth': (0.9, None, 0.4, 0.6, 0.0), 'srfw_canvas': (0.9, None, 0.4, 0.7, 0.0),
    'srfw_paper': (0.85, None, 0.5, 0.45, 0.0), 'srfw_bone': (0.6, None, 0.6, 0.85, 0.0),
    'srfw_scales': (0.6, None, 0.4, 0.7, 0.0), 'srfw_timber': (0.8, None, 0.6, 0.8, 0.0),
    'srfw_stone_rubble': (0.9, None, 0.5, 0.6, 0.0), 'srfw_glass': (0.2, None, 0.6, 0.3, 0.0),
    'srfw_crystal': (0.2, None, 0.6, 0.3, 0.0),
}
# 'fire' burns by its own paint (js/fire-mat.js): one material whatever the colours, painted per vertex with push(vc=...)
monlib.GLOW_PEAK['fire'] = 0.8; monlib.GLOW_BASE['fire'] = 1.0
DIRT = C('#2e241c'); RUSTC = C('#7a3a18')


def d_style(m, mats=None, ao=0.45, cool=(0.66, 0.70, 0.98), warm=(1.08, 1.03, 0.94), dirt=DIRT, low=0.5, mottle=0.10):
    """Turn the second-edition build on for this model. mats: old material name -> surface name."""
    base = {'satin': 'srfw_iron', 'matte': 'srfw_cloth', 'gloss': 'srfw_bone', 'metal': 'srfw_iron'}
    base.update(mats or {})
    m.d = dict(mats=base, ao=ao, cool=cool, warm=warm, dirt=dirt, low=low, mottle=mottle, dangles=[], post=[])
    return m


def _n(p, f, o):
    return noise.noise(Vector((p.x * f + o, p.y * f - o * 1.7, p.z * f + o * 0.6)))


def _sm(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a))); return t * t * (3 - 2 * t)


def tone(d, col, p, n, occ, edge, mat, z01, wear=1.0, grime=1.0):
    """Painted colour of one corner: col is the clean paint, occ 0..1 how hidden it is, edge on a bevel, z01 height."""
    rough, wcol, wk, gk, rk = SURF.get(mat, (0.6, None, 0.4, 0.6, 0.0))
    a, b = _n(p, 1.4, 3.1), _n(p, 4.7, 9.4)
    v = 1 + d['mottle'] * a + d['mottle'] * 0.7 * b
    c = [col[0] * v * (1 + 0.07 * a), col[1] * v, col[2] * v * (1 - 0.09 * a)]
    if rk and abs(n.z) < 0.6:                                             # rust runs down upright paint
        s = noise.noise(Vector((p.x * 5.5, p.y * 5.5, p.z * 0.9 + 4)))
        k = rk * _sm(0.16, 0.5, s) * 0.75
        c = [c[i] + (RUSTC[i] - c[i]) * k for i in range(3)]
    g = gk * grime * (0.95 * occ + d['low'] * _sm(0.42, 0.0, z01) + 0.22 * b - 0.06)
    g = max(0.0, min(0.82, g))
    lum = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
    dc = [d['dirt'][i] * (0.35 + 1.1 * lum) + c[i] * 0.16 for i in range(3)]
    c = [c[i] + (dc[i] - c[i]) * g for i in range(3)]
    if edge:
        e = wk * wear * max(0.0, min(1.0, 0.72 + 1.0 * _n(p, 5.5, 17.0) - 0.5 * occ))
        w = wcol if wcol else [min(1.0, x * 1.5 + 0.06) for x in col]
        if wcol:
            w = [0.65 * w[i] + 0.35 * min(1.0, col[i] * 1.6 + 0.05) for i in range(3)]
        c = [c[i] + (w[i] - c[i]) * e for i in range(3)]
    sh = 1 - (1 - d['ao']) * min(1.0, occ * 1.45)
    up = n.z * 0.5 + 0.5
    k = sh * (0.80 + 0.2 * up) * (0.86 + 0.14 * min(1.0, z01 * 2.2))
    lt = max(0.0, min(1.0, (k - 0.35) / 0.6))
    return [max(0.0, min(1.0, c[i] * k * (d['cool'][i] + (d['warm'][i] - d['cool'][i]) * lt))) for i in range(3)]


# ------------------------------------------------------------------ shapes

def push(m, v, f, col, bone, mat, thr=50, edges=None, cols=None, w=None, wear=1.0, grime=1.0, fuse=None):
    """Add a ready mesh. edges: per-face True on bevels; cols: per-face colour or None."""
    assert bone in m.bones, "unknown bone %r in %s" % (bone, m.name)
    pc = dict(v=[V(x).copy() for x in v], f=[list(x) for x in f], col=col, bone=bone, mat=mat, fuse=fuse, thr=thr, tint=m.tint, wear=wear, grime=grime)
    if edges:
        pc['e'] = edges
    if cols:
        pc['fc'] = cols
    if w:
        pc['w'] = w
    m.pieces.append(pc)
    return pc


def mark(pcs, width):
    """Flag thin faces (bevels, rims) of ready pieces as worn edges: narrower than `width` metres."""
    for pc in (pcs if isinstance(pcs, list) else [pcs]):
        v = pc['v']; out = []
        for f in pc['f']:
            L = max((v[f[i]] - v[f[(i + 1) % len(f)]]).length for i in range(len(f)))
            ar = 0.0
            for i in range(1, len(f) - 1):
                ar += (v[f[i]] - v[f[0]]).cross(v[f[i + 1]] - v[f[0]]).length / 2
            out.append(ar / max(L, 1e-6) * (2 if len(f) == 3 else 1) < width)
        pc['e'] = out
    return pcs


def rbox(m, c, size, col, bone, rot=None, bevel=0.03, seg=None, mat='srfw_paint_worn', fn=None, faces=None, wear=1.0, grime=1.0, thr=50):
    """Bevelled box of full size (x, y, z). seg: cut the flats into cells about this long, so paint and bends have
    somewhere to live. fn(Vector in local metres) -> Vector deforms it (taper, bulge, bend) before it is placed.
    faces: {'+x','-x','+y','-y','+z','-z': colour} paints single sides."""
    h = [s / 2 for s in size]; b = min(bevel, min(h) * 0.9)
    n = [max(1, int(round(2 * (h[i] - b) / seg))) if seg else 1 for i in range(3)]
    ts = [[-(h[i] - b) + 2 * (h[i] - b) * k / n[i] for k in range(n[i] + 1)] for i in range(3)]
    idx, vs, fs, ed, fc = {}, [], [], [], []

    def vert(p):
        k = (round(p[0], 6), round(p[1], 6), round(p[2], 6))
        if k not in idx:
            idx[k] = len(vs); vs.append(Vector(p))
        return idx[k]

    def face(ps, e, name=None):
        q = [vert(p) for p in ps]
        a, b_, c_ = vs[q[0]], vs[q[1]], vs[q[2]]
        ctr = sum((vs[i] for i in q), Vector()) / len(q)
        if (b_ - a).cross(c_ - a).dot(ctr) < 0:
            q.reverse()
        fs.append(q); ed.append(e); fc.append(faces(name, ctr) if callable(faces) and name else faces.get(name) if faces and name else None)
    for ax in range(3):
        u, w = (ax + 1) % 3, (ax + 2) % 3
        for sg in (1, -1):
            nm = ('+' if sg > 0 else '-') + 'xyz'[ax]
            for i in range(n[u]):
                for j in range(n[w]):
                    ps = []
                    for (di, dj) in ((0, 0), (1, 0), (1, 1), (0, 1)):
                        p = [0, 0, 0]; p[ax] = sg * h[ax]; p[u] = ts[u][i + di]; p[w] = ts[w][j + dj]; ps.append(tuple(p))
                    face(ps, False, nm)
    for ax in range(3):                                                    # the twelve edge strips run along ax
        u, w = (ax + 1) % 3, (ax + 2) % 3
        for su in (1, -1):
            for sw in (1, -1):
                for k in range(n[ax]):
                    ps = []
                    for (kk, side) in ((k, 0), (k + 1, 0), (k + 1, 1), (k, 1)):
                        p = [0, 0, 0]; p[ax] = ts[ax][kk]
                        p[u] = su * (h[u] if side == 0 else h[u] - b); p[w] = sw * (h[w] - b if side == 0 else h[w]); ps.append(tuple(p))
                    face(ps, True)
    for sx in (1, -1):
        for sy in (1, -1):
            for sz in (1, -1):
                s = (sx, sy, sz)
                face([tuple(s[i] * (h[i] if i == k else h[i] - b) for i in range(3)) for k in range(3)], True)
    if fn:
        vs = [V(fn(v)) for v in vs]
    R = _rotm(rot); o = V(c)
    return push(m, [o + R @ v for v in vs], fs, col, bone, mat, thr, ed, fc if faces else None, wear=wear, grime=grime)


def plate(m, f, pts, th, col, bone, bevel=0.015, mat='srfw_paint_worn', fn=None, back=True, col2=None, wear=1.0, grime=1.0, thr=50, cells=None):
    """Bevelled plate cut to an outline: pts are (x, z) in frame f, it faces local -y, th thick, its back at y = 0.
    fn(Vector local) bends it. col2 colours the back. cells: a grid step, for plates that bend or carry gradients."""
    ar = sum(pts[i][0] * pts[(i + 1) % len(pts)][1] - pts[(i + 1) % len(pts)][0] * pts[i][1] for i in range(len(pts)))
    pts = [Vector((p[0], p[1])) for p in (pts if ar > 0 else pts[::-1])]
    N = len(pts); inn = []
    for i in range(N):
        a, b, c = pts[i - 1], pts[i], pts[(i + 1) % N]
        d0 = (b - a).normalized(); d1 = (c - b).normalized()
        n0 = Vector((-d0.y, d0.x)); n1 = Vector((-d1.y, d1.x))
        bi = (n0 + n1); L = bi.length
        bi = bi / L if L > 1e-6 else n0
        inn.append(b + bi * bevel / max(0.45, bi.dot(n0)))
    vs, fs, ed, fc = [], [], [], []
    ring = lambda P_, y: [vs.append(Vector((p.x, y, p.y))) or len(vs) - 1 for p in P_]

    def cap(P_, y, flip):
        bm = bmesh.new()
        bv = [bm.verts.new((p.x, y, p.y)) for p in P_]
        fa = bm.faces.new(bv)
        if cells:
            bmesh.ops.triangulate(bm, faces=[fa])
            for ax, lo, hi in ((0, min(p.x for p in P_), max(p.x for p in P_)), (2, min(p.y for p in P_), max(p.y for p in P_))):
                k = max(1, int(round((hi - lo) / cells)))
                for i in range(1, k):
                    co = [0, 0, 0]; co[ax] = lo + (hi - lo) * i / k; no = [0, 0, 0]; no[ax] = 1
                    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no)
            bmesh.ops.dissolve_limit(bm, angle_limit=0.001, verts=[], edges=[])
        else:
            bmesh.ops.triangulate(bm, faces=[fa])
        bm.verts.index_update()
        o = len(vs)
        vs.extend(v.co.copy() for v in bm.verts)
        for fc_ in bm.faces:
            q = [v.index + o for v in fc_.verts]
            nn = (vs[q[1]] - vs[q[0]]).cross(vs[q[2]] - vs[q[0]])
            if nn.y * (1 if flip else -1) < 0:
                q.reverse()
            fs.append(q); ed.append(False); fc.append(col2 if flip else None)
        bm.free()
    cap(inn, -th, False)
    r0 = ring(inn, -th); r1 = ring(pts, -th + bevel); r2 = ring(pts, 0)
    for A, B, e in ((r0, r1, True), (r1, r2, True)):
        for i in range(N):
            j = (i + 1) % N
            fs.append([A[i], B[i], B[j], A[j]]); ed.append(e); fc.append(None)
    if back:
        cap(pts, 0, True)
    # weld the doubled rim vertices so normals run over the bevel
    key, mp, vv = {}, [], []
    for v in vs:
        k = (round(v.x, 5), round(v.y, 5), round(v.z, 5))
        if k not in key:
            key[k] = len(vv); vv.append(v)
        mp.append(key[k])
    fs = [[mp[i] for i in q] for q in fs]
    if fn:
        vv = [V(fn(v)) for v in vv]
    return push(m, [f.p(v.x, v.y, v.z) for v in vv], fs, col, bone, mat, thr, ed, fc, wear=wear, grime=grime)


def sheet(m, grid, th, col, bone=None, mat='srfw_cloth', w=None, colf=None, thr=180, hem=None, grime=1.0):
    """Cloth or tarpaulin from a grid of points, th thick with a rim. w(i, j) -> weights; colf(i, j) -> colour of a
    cell; hem: colour of the rim."""
    nu, nv = len(grid), len(grid[0])
    P_ = [[V(p) for p in row] for row in grid]
    N_ = [[None] * nv for _ in range(nu)]
    for i in range(nu):
        for j in range(nv):
            a = P_[min(i + 1, nu - 1)][j] - P_[max(i - 1, 0)][j]; b = P_[i][min(j + 1, nv - 1)] - P_[i][max(j - 1, 0)]
            q = a.cross(b); N_[i][j] = q.normalized() if q.length > 1e-9 else Z.copy()
    vs = [P_[i][j] + N_[i][j] * th / 2 for i in range(nu) for j in range(nv)] + [P_[i][j] - N_[i][j] * th / 2 for i in range(nu) for j in range(nv)]
    o = nu * nv; id_ = lambda i, j: i * nv + j
    fs, ed, fc = [], [], []
    for i in range(nu - 1):
        for j in range(nv - 1):
            q = [id_(i, j), id_(i + 1, j), id_(i + 1, j + 1), id_(i, j + 1)]
            c = colf(i, j) if colf else None
            fs.append(q); fs.append([x + o for x in reversed(q)]); ed += [False, False]; fc += [c, tuple(x * 0.72 for x in (c or col))]
    rim = [(id_(i, 0), id_(i + 1, 0)) for i in range(nu - 1)] + [(id_(nu - 1, j), id_(nu - 1, j + 1)) for j in range(nv - 1)] + \
          [(id_(i + 1, nv - 1), id_(i, nv - 1)) for i in range(nu - 1)] + [(id_(0, j + 1), id_(0, j)) for j in range(nv - 1)]
    for a, b in rim:
        fs.append([b, a, a + o, b + o]); ed.append(True); fc.append(hem)
    wl = None
    if w:
        wl = [w(i, j) for i in range(nu) for j in range(nv)] * 2
    pc = push(m, vs, fs, col, bone or 'root', mat, thr, ed, fc, wl, grime=grime)
    return pc


def hose(m, pts, r, col, bone=None, n=6, sub=3, mat='srfw_rubber', bones=None, rings=0, rcol=None):
    """Rubber hose or bent tube through pts; bones: one per stretch, skinned across the joints. rings: clamp count."""
    pts = [V(p) for p in pts]
    if bones:
        pc = m._tube(pts, (list(r) if isinstance(r, (list, tuple)) else [r] * len(pts)), col, bones[0], None, mat, n, sub, 180)
        nv = n; per = sub
        w = []
        for k in range(len(pc['v'])):
            ring = min(k // nv, (len(pts) - 1) * per) if k < len(pc['v']) - 2 else (0 if k == len(pc['v']) - 2 else (len(pts) - 1) * per)
            s = ring / per; i = min(len(bones) - 1, int(s)); u = s - i
            ww = {bones[i]: 1.0}
            if u < 0.5 and i > 0:
                k2 = 0.5 - u; ww = {bones[i]: 1 - k2, bones[i - 1]: k2}
            elif u > 0.5 and i < len(bones) - 1:
                k2 = u - 0.5; ww = {bones[i]: 1 - k2, bones[i + 1]: k2}
            w.append(ww)
        # _outward/recalc keep vertex order, so ring weights line up
        pc['w'] = w
        return pc
    return m._tube(pts, (list(r) if isinstance(r, (list, tuple)) else [r] * len(pts)), col, bone, None, mat, n, sub, 180)


_SC = {}


def sculta(m, name, f, bone, cols, mat='srfw_iron', scale=1.0, flip=False, ew=0.0, thr=40, mats=None, wear=1.0, grime=1.0, only=None, fn=None):
    """Place a model built by Sculta (tools/art/sculta/bosses/<name>.glb, source beside it). cols: colour, or {part
    name prefix: colour}; mats the same for surfaces; ew: faces narrower than this are worn edges; flip mirrors x."""
    path = os.path.join(SCULTA, name + '.glb')
    if name not in _SC:
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=path)
        parts = []
        bpy.context.view_layer.update()
        for ob in sorted((o for o in bpy.data.objects if o not in before and o.type == 'MESH'), key=lambda o: o.name):
            bm = bmesh.new(); bm.from_mesh(ob.data); bm.transform(ob.matrix_world)
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
            bmesh.ops.dissolve_limit(bm, angle_limit=rad(1.0), verts=bm.verts, edges=bm.edges)
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces); _outward(bm)
            bmesh.ops.triangulate(bm, faces=[x for x in bm.faces if len(x.verts) > 4])
            bm.verts.index_update()
            parts.append((ob.name.split('.')[0], [v.co.copy() for v in bm.verts], [[v.index for v in x.verts] for x in bm.faces]))
            bm.free()
        for o in [o for o in bpy.data.objects if o not in before]:
            bpy.data.objects.remove(o)
        _SC[name] = parts
    sc = scale if isinstance(scale, (tuple, list)) else (scale,) * 3
    out = []

    def look(tab, nm):
        if not isinstance(tab, dict):
            return tab
        for k in sorted(tab, key=len, reverse=True):
            if nm.startswith(k):
                return tab[k]
        return tab.get('', None)
    for nm, vs, fs in _SC[name]:
        if only and not nm.startswith(only):
            continue
        q = [Vector((v.x * sc[0] * (-1 if flip else 1), v.y * sc[1], v.z * sc[2])) for v in vs]
        if fn:
            q = [V(fn(v)) for v in q]
        ff = [list(reversed(x)) for x in fs] if flip else fs
        bn = look(bone, nm)
        pc = push(m, [f.p(v.x, v.y, v.z) for v in q], ff, look(cols, nm), bn, look(mats, nm) or mat, thr, wear=wear, grime=grime)
        if ew:
            mark(pc, ew)
        out.append(pc)
    return out


# ------------------------------------------------------------------ motion

def fk(m, pose, order=None):
    """World 4x4 per bone for a pose (same composition as the game's)."""
    W = {}
    for b in order or bone_order(m):
        hd, par = m.bones[b]
        v = pose.get(b) or P()
        L = Matrix.Translation((hd if par is None else hd - m.bones[par][0]) + Vector(v[0:3])) @ \
            (Euler((rad(v[3]), rad(v[4]), rad(v[5])), 'XYZ').to_matrix() @ Matrix.Diagonal(Vector([x if abs(x) > 1e-4 else 1e-4 for x in v[6:9]]))).to_4x4()
        W[b] = L if par is None else W[par] @ L
    return W


def bone_order(m):
    out = []

    def visit(b):
        if b in out:
            return
        if m.bones[b][1]:
            visit(m.bones[b][1])
        out.append(b)
    for b in m.bones:
        visit(b)
    return out


def _rot_of(M):
    """Rotation part of a world matrix with its scale taken out."""
    return M.to_quaternion().to_matrix()


def _eul(R, near=None):
    e = R.to_euler('XYZ', near) if near is not None else R.to_euler('XYZ')
    return math.degrees(e.x), math.degrees(e.y), math.degrees(e.z)


def dangle(m, bones, end, freq=1.4, damp=0.22, hang=1.0, floor=None, drive=None, lim=None, hinge=None, yaw=None, plumb=None):
    """Hand a chain of bones (base first; end = rest position of the last one's tip) to the pendulum simulation.
    freq in Hz sets how stiffly it returns, damp 0..1, hang 1 = gravity decides where it rests, 0 = its parent does
    (a spring: an aerial, a tag on a wire). floor: tips never go under this height. drive(clip, t) -> Vector pushes it
    (wind, a cough of the engine). lim: most degrees a link may bend away from where its parent holds it. hinge: rest-space
    axis of a rod it hangs from, so that it swings about that and never sideways. yaw=(way it faces at rest, degrees): however it
    is thrown about, that face never turns further than this from the front. plumb: most degrees it may swing off the way it
    hangs at rest, whatever its parent does."""
    pts = [m.bones[b][0] for b in bones] + [V(end)]
    for i, b in enumerate(bones):
        m.d['dangles'].append(dict(b=b, d0=pts[i + 1] - pts[i], f=freq * (1 + 0.12 * i), z=damp, hang=hang, floor=floor, drive=drive, lim=lim, hinge=V(hinge).normalized() if hinge else None, yaw=yaw, plumb=plumb))


def come_to_rest(m, clip, bone, R, t0, t1):
    """A dangling bone stops swinging and turns to world rotation R between t0 and t1 of a clip: a tag that ends up flat on
    the floor, still on its string."""
    m.d.setdefault('lay', {})[(clip, bone)] = (t0, t1, _rotm(R).to_quaternion())


def plant_ik(m, thigh, shin, foot, bend=(0, -1, 0), clips=('idle', 'attack', 'hit', 'cast', 'rage'), move=None):
    """Two-bone leg: in `clips` the foot bone stays exactly where it rests, whatever the body does. bend is the way the
    knee points. move(clip, t) -> (offset Vector, (rx, ry, rz)) or None gives a foot its own path in any clip."""
    m.d['post'].append(('ik', dict(a=thigh, b=shin, c=foot, bend=V(bend), clips=set(clips), move=move)))


def _solve_ik(m, cname, t, pose, k, order):
    mv = k['move'](cname, t) if k['move'] else None
    if mv is None and cname not in k['clips']:
        return pose
    off, tilt = mv if mv else (Vector((0, 0, 0)), (0, 0, 0))
    W = fk(m, {b: v for b, v in pose.items() if b not in (k['a'], k['b'], k['c'])}, order)
    H0, K0, A0 = (m.bones[k[x]][0] for x in 'abc')
    par = m.bones[k['a']][1]
    Rp = _rot_of(W[par]); H = W[k['a']].translation
    A = A0 + V(off)
    u1, u2 = K0 - H0, A0 - K0
    sc = W[par].to_scale().x
    L1, L2 = u1.length * sc, u2.length * sc
    d = A - H; D = max(abs(L1 - L2) + 1e-3, min((L1 + L2) * 0.999, d.length)); dn = d.normalized()
    A = H + dn * D if d.length > (L1 + L2) * 0.999 else A
    bd = k['bend'] - dn * k['bend'].dot(dn); bd.normalize()
    x = (L1 * L1 - L2 * L2 + D * D) / (2 * D); h = math.sqrt(max(0.0, L1 * L1 - x * x))
    Kp = H + dn * x + bd * h
    ax0 = u1.cross(u2)
    d0 = (A0 - H0).normalized(); b0 = k['bend'] - d0 * k['bend'].dot(d0); b0.normalize()

    def fr(u, b):
        u = u.normalized(); s = u.cross(b).normalized(); return Matrix((u, s, u.cross(s))).transposed()
    R1 = fr(Kp - H, bd) @ fr(u1, b0).inverted()
    R2 = fr(A - Kp, bd) @ fr(u2, b0).inverted()
    Rf = _rotm(tilt)
    out = dict(pose)
    for b, R, Rpar in ((k['a'], R1, Rp), (k['b'], R2, R1), (k['c'], Rf, R2)):
        e = _eul(Rpar.inverted() @ R)
        out[b] = P(rot=e)
    return out


def _bake_motion(m):
    """Turn IK and pendulums into plain per-frame poses, so everything downstream sees ordinary clips."""
    if not (m.d['dangles'] or m.d['post']):
        return
    order = bone_order(m)
    dg = sorted(m.d['dangles'], key=lambda q: order.index(q['b']))
    iks = [q for k_, q in m.d['post'] if k_ == 'ik']
    for cname, (dur, fn, loop) in list(m.clips.items()):
        nfr = _clip_frames(dur)
        src = [m.pose_at(cname, i / (nfr - 1)) for i in range(nfr)]
        for i in range(nfr):
            for k in iks:
                src[i] = _solve_ik(m, cname, i / (nfr - 1), src[i], k, order)
        if dg:
            dt = dur / (nfr - 1); SUB = 6; h = dt / SUB
            Ws = []
            for i in range(nfr):
                W = {}; Ws.append(fk(m, {b: v for b, v in src[i].items()}, order))
            st = {}
            names = {q['b'] for q in dg}
            runs = 4 if loop else 1

            def frame_world(i, u, rots):
                """Parent transforms at frame i+u: animated bones interpolated, simulated ones from rots."""
                return None
            # walk each clip; a simulated bone hanging off a simulated bone uses its parent's simulated rotation
            for run in range(runs):
                rng = range(nfr) if (run == 0 or not loop) else range(1, nfr)
                for i in rng:
                    i0 = max(0, i - 1)
                    out = {}
                    for q in dg:
                        b = q['b']; hd, par = m.bones[b]
                        s = st.setdefault(b, {})
                        off = hd - m.bones[par][0]
                        for sub in range(SUB if (i > 0 or run > 0) else 1):
                            u = (sub + 1) / SUB if (i > 0 or run > 0) else 1.0
                            if par in names:
                                pr = st[par]['hist'][sub if len(st[par]['hist']) > sub else -1]
                                Rp, piv = pr[0], pr[1] + pr[0] @ off
                            else:
                                A_, B_ = Ws[i0][par], Ws[i][par]
                                qa, qb = A_.to_quaternion(), B_.to_quaternion()
                                Rp = qa.slerp(qb, u).to_matrix()
                                pa, pb = A_ @ off, B_ @ off
                                piv = pa.lerp(pb, u)
                            own = src[i].get(b)
                            Rown = Euler((rad(own[3]), rad(own[4]), rad(own[5])), 'XYZ').to_matrix() if own else Matrix.Identity(3)
                            d_spring = Rp @ (Rown @ q['d0'])
                            tgt = d_spring.lerp(q['d0'] if not own else Rown @ q['d0'], q['hang'])
                            L = q['d0'].length
                            tgt = tgt.normalized() * L if tgt.length > 1e-6 else d_spring
                            if 'x' not in s:
                                s['x'] = piv + tgt; s['v'] = Vector((0, 0, 0)); s['hist'] = []
                            if sub == 0:
                                s['hist'] = []
                            w = math.tau * q['f']
                            acc = (piv + tgt - s['x']) * w * w - s['v'] * 2 * q['z'] * w
                            if q['drive']:
                                acc += V(q['drive'](cname, i / (nfr - 1)))
                            if i > 0 or run > 0:
                                s['v'] += acc * h
                                x1 = s['x'] + s['v'] * h
                                dd = (x1 - piv); dd = dd.normalized() * L if dd.length > 1e-6 else tgt
                                if q['hinge']:
                                    hx = Rp @ Rown @ q['hinge']; dd = dd - hx * (dd - d_spring).dot(hx); dd = dd.normalized() * L
                                if q['lim'] and dd.angle(d_spring, 0.0) > rad(q['lim']):
                                    dd = d_spring.normalized().slerp(dd.normalized(), rad(q['lim']) / dd.angle(d_spring)) * L
                                if q['plumb'] and dd.angle(q['d0'], 0.0) > rad(q['plumb']):
                                    dd = q['d0'].normalized().slerp(dd.normalized(), rad(q['plumb']) / dd.angle(q['d0'])) * L
                                x1 = piv + dd
                                if q['floor'] is not None and x1.z < q['floor']:
                                    x1.z = q['floor']
                                    hz = Vector((x1.x - piv.x, x1.y - piv.y, 0)); dz = x1.z - piv.z
                                    r = math.sqrt(max(1e-6, L * L - min(L * L * 0.98, dz * dz)))
                                    hz = hz.normalized() * r if hz.length > 1e-5 else Vector((0, -r, 0))
                                    x1 = Vector((piv.x + hz.x, piv.y + hz.y, x1.z))
                                s['v'] = (x1 - s['x']) / h * 0.999
                                vmax = 14.0
                                if s['v'].length > vmax:
                                    s['v'] = s['v'].normalized() * vmax
                                s['x'] = x1
                            dirn = s['x'] - piv
                            Rw = d_spring.rotation_difference(dirn).to_matrix() @ Rp @ Rown
                            if q['yaw']:
                                fv = Rw @ V(q['yaw'][0]); ya = math.atan2(fv.x, -fv.y); cl = max(-rad(q['yaw'][1]), min(rad(q['yaw'][1]), ya))
                                if abs(cl - ya) > 1e-5:
                                    Rw = Matrix.Rotation(cl - ya, 3, 'Z') @ Rw
                            ly = m.d.get('lay', {}).get((cname, b))
                            if ly:                                         # see come_to_rest()
                                kl = ease(seg((i - 1 + u) / (nfr - 1), ly[0], ly[1])); Rw = Rw.to_quaternion().slerp(ly[2], kl).to_matrix() if kl > 0 else Rw
                            s['hist'].append((Rw, piv.copy()))
                        out[b] = _eul(Rp.inverted() @ Rw)
                    if run == runs - 1 or (loop and i == 0) or not loop:
                        for b, e in out.items():
                            o = src[i].get(b)
                            keep = o or P()
                            m.d.setdefault('sim', {}).setdefault((cname, i), {})[b] = [keep[0], keep[1], keep[2], e[0], e[1], e[2], keep[6], keep[7], keep[8]]
            for i in range(nfr):
                sim = m.d['sim'].get((cname, i))
                if sim:
                    src[i] = {**src[i], **sim}
            if loop:                                                       # close the loop exactly
                for b in names:
                    src[0][b] = list(src[-1][b])
        tab = src

        def play(t, tab=tab, nfr=nfr):
            return {b: list(v) for b, v in tab[max(0, min(nfr - 1, int(round(t * (nfr - 1)))))].items()}
        m.clips[cname] = (dur, play, loop)
    m.layers = {}


def shell(m, c, ax, up, r, L, col, bone, a0=-100, a1=100, n=7, th=0.04, flare=0.25, rows=1, mat='srfw_paint_worn', faces=None, oval=1.0, wear=1.0):
    """Armour saddle over a neck or tail: an arc of plate from a0 to a1 degrees round axis ax (0 = up), L long,
    flared at the trailing end, with thickness and worn rims. faces(i, j) colours the cells."""
    ax = V(ax).normalized(); up = V(up); up = (up - ax * up.dot(ax)).normalized(); sd = ax.cross(up)
    c = V(c)

    def pt(u, a, off):
        rr = (r + off) * (1 + flare * u * u)
        return c + ax * (u - 0.5) * L + (up * math.cos(a) * rr + sd * math.sin(a) * rr * oval)
    vs, fs, ed, fc = [], [], [], []

    def add(p):
        vs.append(p); return len(vs) - 1
    A = [rad(a0 + (a1 - a0) * k / n) for k in range(n + 1)]; U = [k / rows for k in range(rows + 1)]
    O = [[add(pt(u, a, 0)) for a in A] for u in U]
    b = min(0.018, th * 0.5)
    e1 = [add(pt(1.0, a, -b) + ax * b) for a in A]
    e2 = [add(pt(1.0, a, -th) + ax * b * 0.6) for a in A]
    i0 = [add(pt(0.0, a, -th)) for a in A]

    def q(a, b_, c_, d_, e, col_=None):
        fs.append([a, b_, c_, d_]); ed.append(e); fc.append(col_)
    for i in range(rows):
        for j in range(n):
            q(O[i][j], O[i + 1][j], O[i + 1][j + 1], O[i][j + 1], False, faces(i, j) if faces else None)
    for j in range(n):
        q(O[rows][j], e1[j], e1[j + 1], O[rows][j + 1], True); q(e1[j], e2[j], e2[j + 1], e1[j + 1], True)
        q(e2[j], i0[j], i0[j + 1], e2[j + 1], False, tuple(x * 0.4 for x in col)); q(i0[j], O[0][j], O[0][j + 1], i0[j + 1], True)
    for j, s in ((0, 1), (n, -1)):
        ring = [O[i][j] for i in range(rows + 1)] + [e1[j], e2[j], i0[j]]
        fs.append(ring if s < 0 else ring[::-1]); ed.append(True); fc.append(None)
    f0 = fs[0]; nn = (vs[f0[1]] - vs[f0[0]]).cross(vs[f0[2]] - vs[f0[0]])
    if nn.dot(sum((vs[i] for i in f0), Vector()) / 4 - c) < 0:             # all windings share one handedness
        fs = [x[::-1] for x in fs]
    return push(m, vs, fs, col, bone, mat, 50, ed, fc, wear=wear)


def rings(m, c, ax, prof, cols, col, bone, n=8, mat='srfw_iron', x=(1, 0, 0), sq=1.0, ew=0.0, thr=45, cap=True):
    """Lathe with a colour per band: prof [(radius, height)], cols one colour (or None) per stretch of it."""
    c = V(c); B = basis(ax, x)
    vs, fs, fc = [], [], []; R = []
    for r, h in prof:
        if r < 1e-6:
            vs.append(c + B @ Vector((0, 0, h))); R.append([len(vs) - 1])
        else:
            o = len(vs); vs += [c + B @ Vector((r * math.cos(math.tau * k / n), r * sq * math.sin(math.tau * k / n), h)) for k in range(n)]; R.append(list(range(o, o + n)))
    for i in range(len(R) - 1):
        a, b = R[i], R[i + 1]
        if len(a) == 1 and len(b) == 1:
            continue
        for k in range(n):
            k2 = (k + 1) % n
            fs.append([a[0], b[k2], b[k]] if len(a) == 1 else [a[k], a[k2], b[0]] if len(b) == 1 else [a[k], a[k2], b[k2], b[k]])
            fc.append(cols[i] if cols else None)
    if cap:
        if len(R[0]) > 1:
            fs.append(R[0][::-1]); fc.append(cols[0] if cols else None)
        if len(R[-1]) > 1:
            fs.append(R[-1][:]); fc.append(cols[-1] if cols else None)
    vol = 0.0
    for f in fs:
        for i in range(1, len(f) - 1):
            vol += (vs[f[0]] - c).dot((vs[f[i]] - c).cross(vs[f[i + 1]] - c))
    if vol < 0:
        fs = [f[::-1] for f in fs]
    pc = push(m, vs, fs, col, bone, mat, thr, None, fc)
    if ew:
        mark(pc, ew)
    return pc


def prompt(fn, hit, hold, at=.17, till=.6, start=.14):
    """The game deals its blow the moment an attack clip starts. Play fn so that its impact key (hit) falls at `at` of the clip:
    the wind-up is a flinch, and the time it saves goes into the hold (hit..hold is stretched to at..till) and the recovery."""
    def go(t):
        return fn(start + (hit - start) * (t / at) if t < at else hit + (hold - hit) * (t - at) / (till - at) if t < till else hold + (1 - hold) * (t - till) / (1 - till))
    return go


def scatter2(m, targets, dur, extra=None, hop=0.05, g=2.0):
    """Death clip: every listed bone travels in WORLD space to (position, rotation) between t0 and t1 of the clip,
    falling like a weight (z eases with power g), then bounces once. targets: {bone: (pos, rot, t0, t1[, opts])};
    opts: then = (pos, rot, t0, t1): a second fall after it has landed, toppling like a tree with one small bounce,
    arc = height it is thrown to on the way, spin = degrees (x, y, z) unwound on the way, hop = its own bounce.
    extra(t) -> pose on top, faded out as a bone starts to fall."""
    order = bone_order(m)
    quat = {b: _rotm(v[1]).to_quaternion() for b, v in targets.items()}

    def fn(t):
        ex = extra(t) if extra else {}
        W = {}; p = {}
        for b in order:
            hd, par = m.bones[b]
            if par is None:
                W[b] = (hd.copy(), Matrix.Identity(3)); continue
            pp, pr = W[par]; rest = hd - m.bones[par][0]
            x = ex.get(b)
            if b in targets:
                v = targets[b]; pos, t0, t1 = v[0], v[2], v[3]; o = v[4] if len(v) > 4 else {}
                u = max(0.0, min(1.0, (t - t0) / max(1e-6, t1 - t0)))
                eh = 1 - (1 - u) ** 1.6; ez = u ** g
                bt = max(0.0, min(1.0, (t - t1) / 0.12)); hh = o.get('hop', hop) * 4 * bt * (1 - bt)
                z = hd.z + (pos[2] - hd.z) * ez + o.get('arc', 0.0) * 4 * u * (1 - u) + hh
                wp = Vector((hd.x + (pos[0] - hd.x) * eh, hd.y + (pos[1] - hd.y) * eh, z))
                wr = Quaternion().slerp(quat[b], ease(u)).to_matrix()
                if o.get('spin') and 0 < u < 1:
                    wr = wr @ _rotm(tuple(q * u for q in o['spin']))       # whole turns, so it lands where it should
                if o.get('then') and t > o['then'][2]:
                    p2, r2, a2, b2 = o['then']; k = min(1.0, (t - a2) / (b2 - a2)) ** 2.4; bt = max(0.0, min(1.0, (t - b2) / .1)); k -= .075 * 4 * bt * (1 - bt)
                    wr = wr.to_quaternion().slerp(_rotm(r2).to_quaternion(), k).to_matrix(); wp = wp.lerp(V(p2), k)
                if x:
                    k = 1 - ease(min(1.0, u * 2)); wr = wr @ _rotm((x[3] * k, x[4] * k, x[5] * k)); wp = wp + Vector(x[0:3]) * k
                loc = pr.inverted() @ (wp - pp) - rest
                p[b] = P(loc=tuple(loc), rot=_eul(pr.inverted() @ wr), s=tuple(x[6:9]) if x else 1)
                W[b] = (wp, wr)
            elif x:
                p[b] = list(x); W[b] = (pp + pr @ (rest + Vector(x[0:3])), pr @ _rotm(tuple(x[3:6])))
            else:
                W[b] = (pp + pr @ rest, pr)
        return p
    m.clip('death', dur, fn, False)


FONT = {
    'A': [(0, 0, .5, 1.5), (.5, 1.5, 1, 0), (.22, .55, .78, .55)],
    'B': [(0, 0, 0, 1.5), (0, 1.5, .85, 1.5), (.85, 1.5, .85, .8), (0, .75, 1, .75), (1, .75, 1, 0), (1, 0, 0, 0)],
    'C': [(1, 1.5, 0, 1.5), (0, 1.5, 0, 0), (0, 0, 1, 0)],
    'D': [(0, 0, 0, 1.5), (0, 1.5, .65, 1.5), (.65, 1.5, 1, 1.1), (1, 1.1, 1, .4), (1, .4, .65, 0), (.65, 0, 0, 0)],
    'E': [(0, 0, 0, 1.5), (0, 1.5, 1, 1.5), (0, .75, .8, .75), (0, 0, 1, 0)], 'F': [(0, 0, 0, 1.5), (0, 1.5, 1, 1.5), (0, .75, .8, .75)],
    'G': [(1, 1.5, 0, 1.5), (0, 1.5, 0, 0), (0, 0, 1, 0), (1, 0, 1, .7), (1, .7, .55, .7)], 'H': [(0, 0, 0, 1.5), (1, 0, 1, 1.5), (0, .75, 1, .75)],
    'I': [(.5, 0, .5, 1.5)], 'K': [(0, 0, 0, 1.5), (0, .65, 1, 1.5), (.25, .85, 1, 0)], 'L': [(0, 1.5, 0, 0), (0, 0, 1, 0)],
    'M': [(0, 0, 0, 1.5), (0, 1.5, .5, .7), (.5, .7, 1, 1.5), (1, 1.5, 1, 0)], 'N': [(0, 0, 0, 1.5), (0, 1.5, 1, 0), (1, 0, 1, 1.5)],
    'O': [(0, 0, 0, 1.5), (0, 1.5, 1, 1.5), (1, 1.5, 1, 0), (1, 0, 0, 0)], 'P': [(0, 0, 0, 1.5), (0, 1.5, 1, 1.5), (1, 1.5, 1, .75), (1, .75, 0, .75)],
    'R': [(0, 0, 0, 1.5), (0, 1.5, 1, 1.5), (1, 1.5, 1, .75), (1, .75, 0, .75), (.4, .75, 1, 0)],
    'S': [(1, 1.5, 0, 1.5), (0, 1.5, 0, .75), (0, .75, 1, .75), (1, .75, 1, 0), (1, 0, 0, 0)], 'T': [(0, 1.5, 1, 1.5), (.5, 1.5, .5, 0)],
    'U': [(0, 1.5, 0, 0), (0, 0, 1, 0), (1, 0, 1, 1.5)], 'V': [(0, 1.5, .5, 0), (.5, 0, 1, 1.5)],
    'W': [(0, 1.5, .25, 0), (.25, 0, .5, .8), (.5, .8, .75, 0), (.75, 0, 1, 1.5)], 'X': [(0, 0, 1, 1.5), (0, 1.5, 1, 0)],
    'Y': [(0, 1.5, .5, .7), (1, 1.5, .5, .7), (.5, .7, .5, 0)],
    '0': [(0, 0, 0, 1.5), (0, 1.5, 1, 1.5), (1, 1.5, 1, 0), (1, 0, 0, 0)], '1': [(.5, 0, .5, 1.5), (.2, 1.2, .5, 1.5)],
    '4': [(.8, 0, .8, 1.5), (.8, 1.5, 0, .5), (0, .5, 1, .5)], '5': [(1, 1.5, 0, 1.5), (0, 1.5, 0, .8), (0, .8, 1, .8), (1, .8, 1, 0), (1, 0, 0, 0)],
    '7': [(0, 1.5, 1, 1.5), (1, 1.5, .4, 0)], '9': [(1, 0, 1, 1.5), (1, 1.5, 0, 1.5), (0, 1.5, 0, .75), (0, .75, 1, .75)],
    '%': [(0, 0, 1, 1.5), (0, 1.5, .3, 1.2), (.7, .3, 1, 0)], '-': [(.1, .75, .9, .75)], '!': [(.5, .5, .5, 1.5), (.5, 0, .5, .15)],
    '$': [(1, 1.3, 0, 1.3), (0, 1.3, 0, .75), (0, .75, 1, .75), (1, .75, 1, .2), (1, .2, 0, .2), (.5, 0, .5, 1.5)],
}


def flat(m, f, polys, col, bone, mat, lift=0.008, fn=None):
    """Decal: flat polygons [(x, z), ...] in frame f, facing local -y, lifted off the surface. polys may be
    (points, colour) pairs."""
    vs, fs, fc = [], [], []
    for q in polys:
        pts, c = q if isinstance(q, tuple) and len(q) == 2 and isinstance(q[0], list) else (q, col)
        ar = sum(pts[i][0] * pts[(i + 1) % len(pts)][1] - pts[(i + 1) % len(pts)][0] * pts[i][1] for i in range(len(pts)))
        pts = pts if ar > 0 else pts[::-1]                                 # counter-clockwise in x, z looks at -y
        o = len(vs)
        for x, z in pts:
            v = Vector((x, -lift, z)); v = V(fn(v)) if fn else v
            vs.append(f.p(v.x, v.y, v.z))
        fs.append(list(range(o, o + len(pts)))); fc.append(c)
    return push(m, vs, fs, col, bone, mat, 60, None, fc)


def txt(m, f, s, h, col, bone, mat='srfw_paint_worn', w=None, th=None, gap=0.32, lift=0.012, fn=None):
    """Painted letters (two triangles a stroke) centred in frame f, baseline at 0; w squeezes the line to a width."""
    u = h / 1.5; th = th or h * 0.17; adv = (1 + gap) * u
    L = len(s) * adv - gap * u; k = 1.0
    if w and L > w:
        k = w / L
    x0 = -L * k / 2; out = []
    for ch in s:
        for ax, az, bx, bz in FONT.get(ch, ()):
            a = Vector((x0 + ax * u * k, az * u)); b = Vector((x0 + bx * u * k, bz * u)); d = (b - a).normalized(); n = Vector((-d.y, d.x)) * th / 2; d = d * th / 2
            out.append([tuple(a - d - n), tuple(b + d - n), tuple(b + d + n), tuple(a - d + n)])
        x0 += adv * k
    return flat(m, f, out, col, bone, mat, lift, fn) if out else None


def word(m, f, s, h, col, bone, edge=None, w=None, th=None, mat='srfw_cloth', lift=.006, fat=.2):
    """Letters you can read across a room: thick strokes with open counters, a contrasting edge behind them, on a surface
    that does not chip (the wear belongs on the board, never on the word)."""
    n = len(s); th = th or h * fat; full = (n * 1.4 - .4) * h / 1.5; k = min(1.0, (w or full) / full); th = min(th, h / 1.5 * k * .36)
    if edge:
        txt(m, f, s, h, edge, bone, mat=mat, lift=lift, w=w, th=th * 1.75, gap=.4)
    txt(m, f, s, h, col, bone, mat=mat, lift=lift + .007, w=w, th=th, gap=.4)


def haz(m, f, w, h, bone, a=C('#f2ae0c'), b=C('#1b1a1e'), sw=None, th=0.03, slant=1.0, base=True, mat='srfw_paint_worn', bevel=0.012):
    """Hazard-striped panel: a bevelled plate (back at local y = 0) with painted diagonal stripes."""
    if base:
        plate(m, f, [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)], th, b, bone, bevel, mat, back=False)
    e = bevel * 1.1 if base else 0.0; w2, h2 = w / 2 - e, h / 2 - e; sw = sw or h * 0.5; H = 2 * h2
    x = -w2 - H * slant - sw * 0.5; out = []
    while x < w2:
        q = [(x, -h2), (x + sw, -h2), (x + sw + H * slant, h2), (x + H * slant, h2)]
        for k, sg in ((-w2, 1), (w2, -1)):
            r = []
            for i in range(len(q)):
                p0, p1 = q[i], q[(i + 1) % len(q)]
                i0 = (p0[0] - k) * sg >= 0; i1 = (p1[0] - k) * sg >= 0
                if i0:
                    r.append(p0)
                if i0 != i1:
                    t = (k - p0[0]) / (p1[0] - p0[0]); r.append((k, p0[1] + (p1[1] - p0[1]) * t))
            q = r
            if len(q) < 3:
                break
        if len(q) >= 3:
            out.append(q)
        x += 2 * sw
    return flat(m, f, out, a, bone, mat, (th if base else 0.0) + 0.006)


def beam(m, a, b, w, d, col, bone, side=(1, 0, 0), bevel=0.015, mat='srfw_iron', w1=None, seg=None, faces=None, wear=1.0):
    """Bevelled bar from a to b, w across `side`, d the other way; w1 scales the far end."""
    a, b = V(a), V(b); L = (b - a).length
    fn = (lambda v: Vector((v.x * (1 + (w1 - 1) * (v.z / L + 0.5)), v.y * (1 + (w1 - 1) * (v.z / L + 0.5)), v.z))) if w1 else None
    return rbox(m, (a + b) / 2, (w, d, L), col, bone, rot=basis(b - a, side), bevel=bevel, mat=mat, fn=fn, seg=seg, faces=faces, wear=wear)


def lay(m, bones, end, pts, t0, t1, step=0.03, opts=None, roll=0.0):
    """scatter2 targets that lay a chain of bones along pts (len(bones) + 1 points)."""
    rest = [m.bones[b][0] for b in bones] + [V(end)]; out = {}
    for i, b in enumerate(bones):
        d0 = (rest[i + 1] - rest[i]).normalized(); d1 = (V(pts[i + 1]) - V(pts[i])).normalized()
        R = d0.rotation_difference(d1).to_matrix()
        if roll:
            R = Matrix.Rotation(rad(roll), 3, d1) @ R
        out[b] = (V(pts[i]), R, t0 + step * i, t1 + step * i, opts or {})
    return out


def swell(m, bones, c, k):
    """Scale everything bound to these bones, and their pivots, by k about the point c (a bigger head, say)."""
    c = V(c); bones = set(bones)
    for pc in m.pieces:
        if pc['bone'] in bones:
            pc['v'] = [c + (v - c) * k for v in pc['v']]
    for b in bones:
        hd, par = m.bones[b]; m.bones[b] = (c + (hd - c) * k, par)


def puff(m, a, b, ra, rb, rolls, col, bone, n=14, sq=1.0, x=(1, 0, 0), mat='srfw_cloth', fat=0.075, mid=None, col2=None, cap=True):
    """Quilted sleeve or body: rolls of padding from a to b with stitched valleys. mid: radius half way."""
    a, b = V(a), V(b); L = (b - a).length; prof, cols = [], []
    for i in range(rolls * 4 + 1):
        u = i / (rolls * 4); r = ra + (rb - ra) * u
        if mid:
            r += (mid - (ra + rb) / 2) * 4 * u * (1 - u)
        k = i % 4; prof.append((r * (1 - fat if k == 0 else 1 - fat * 0.25 if k != 2 else 1 + fat), L * (u + (-0.185 / rolls if k == 1 else 0.185 / rolls if k == 3 else 0)))); cols.append((col2 or dark(col, 0.55)) if k in (0, 3) else col)
    return rings(m, a, b - a, prof, cols[:-1], col, bone, n=n, mat=mat, x=x, sq=sq, thr=100, cap=cap)


def wire(m, pts, r, col, bone, n=4, mat='srfw_iron'):
    """Welded wire: straight thin rods through pts."""
    pts = [V(p) for p in pts]
    for a, b in zip(pts, pts[1:]):
        m.cyl(a, b, r, col, bone, n=n, mat=mat)


def burst(m, f, r0, r1, n, col, bone, mat, th=0.03, jag=0.0, cx=None):
    """Price starburst cut from card: n points between radii r0 and r1, facing local -y."""
    pts = []
    for i in range(2 * n):
        a = math.pi * i / n; r = r1 * (1 + jag * math.sin(i * 7.3)) if i % 2 == 0 else r0
        pts.append((r * math.sin(a), r * math.cos(a)))
    return plate(m, f, pts, th, col, bone, min(0.012, th * 0.4), mat)


def pinstripe(m, pts, radii, col, stripe, bones, k=9, sub=2, sq=1.0, x=(1, 0, 0), mat='srfw_cloth', thin=0.16, cap=True):
    """Tailored tube through pts with thin stripes running along it (every k-th sector gets a narrow light strip).
    sq squashes it front to back. bones: one name, or one per stretch, blended at the joints."""
    p = Path_(pts, radii); n = 2 * k; vs, fs, fc, wl = [], [], [], []
    N = (len(pts) - 1) * sub + 1; bl = bones if isinstance(bones, (list, tuple)) else [bones] * (len(pts) - 1)
    ang = [math.tau * (i // 2 + (thin if i % 2 else 0.0)) / k for i in range(n)]
    for i in range(N):
        s = i / sub; o = p.pos(s); B = basis(p.tan(s), x); r = p.rad(s); j = min(len(bl) - 1, int(s)); u = s - j
        w = {bl[j]: 1.0}
        if u < 1e-6 and 0 < j and bl[j] != bl[j - 1]:
            w = {bl[j]: 0.5, bl[j - 1]: 0.5}
        for a in ang:
            vs.append(o + B @ Vector((r * math.cos(a), r * sq * math.sin(a), 0))); wl.append(dict(w))
    for i in range(N - 1):
        for q in range(n):
            q2 = (q + 1) % n; fs.append([i * n + q, i * n + q2, (i + 1) * n + q2, (i + 1) * n + q]); fc.append(stripe if q % 2 == 0 else None)
    if cap:
        fs.append(list(range(n))[::-1]); fs.append(list(range((N - 1) * n, N * n))); fc += [None, None]
    return push(m, vs, fs, col, bl[0], mat, 80, None, fc, wl)


class Path_:
    """Catmull-Rom centreline with a radius (the curve m.tube sweeps)."""

    def __init__(self, pts, radii):
        self.p = [V(p).copy() for p in pts]; self.n = len(self.p); self.r = list(radii) if isinstance(radii, (list, tuple)) else [radii] * self.n

    def _at(self, arr, s):
        s = max(0.0, min(self.n - 1 - 1e-6, s)); i = int(s); t = s - i; g = lambda k: arr[max(0, min(self.n - 1, k))]
        a, b, c, d = g(i - 1), g(i), g(i + 1), g(i + 2)
        return 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t)

    def pos(self, s):
        return self._at(self.p, s)

    def rad(self, s):
        return max(0.01, self._at(self.r, s))

    def tan(self, s):
        return (self.pos(min(self.n - 1, s + 0.02)) - self.pos(max(0, s - 0.02))).normalized()


def tag(m, name, parent, top, words, size=(0.34, 0.5), col=C('#f3ead2'), ink=C('#c42a20'), string=0.18, yaw=0, mat='srfw_paper', h=0.13, **k):
    """A price tag on a string, on its own swinging bone. words: lines from the top."""
    m.bone(name, top, parent); f = Fr(top, (0, 0, yaw)); w, L = size[0] / 2, size[1]; z = -string
    m.cyl(f.o, f.p(0, 0, z - 0.03), 0.012, C('#3a2f28'), name, n=4, mat=mat)
    plate(m, f, [(-w, z - L), (w, z - L), (w, z - w * 0.6), (w * 0.45, z), (-w * 0.45, z), (-w, z - w * 0.6)], 0.024, col, name, 0.008, mat=mat)
    flat(m, f, [[(math.cos(a) * 0.035, z - 0.06 + math.sin(a) * 0.035) for a in [math.tau * i / 6 for i in range(6)]]], C('#3a2f28'), name, mat, 0.03)
    n = len(words)
    for i, s in enumerate(words):
        txt(m, Fr(f.p(0, 0, z - w * 0.6 - (L - w * 0.6) * (i + 0.8) / n), f.R), s, h, ink, name, mat=mat, lift=0.03, w=size[0] * 0.8, th=h * 0.2)
    dangle(m, [name], f.p(0, 0, z - L * 0.7), **{**dict(freq=1.3, damp=0.13, floor=0.05), **k})


# ------------------------------------------------------------------ the build

def build_d(m, out_dir=OUT):
    d = m.d
    _reset()
    scene = bpy.context.scene
    gl = monlib.GLOW_PEAK

    def matname(pc):
        k = pc['mat']
        if k in gl:
            return k
        return d['mats'].get(k, k)
    for p in m.pieces:
        p['mat'] = matname(p)
    detail = [p for p in m.pieces if not p['fuse']]
    groups = {}
    for p in m.pieces:
        if p['fuse']:
            groups.setdefault(p['fuse'], []).append(p)
    dtris = sum(sum(len(f) - 2 for f in p['f']) for p in detail)
    share = m.fuse_share or max(500, int(m.tris * 0.96) - dtris)
    gsize = {}
    for g, ps in groups.items():
        vs = [v for p in ps for v in p['v']]
        gsize[g] = sum((max(v[i] for v in vs) - min(v[i] for v in vs)) ** 2 for i in range(3))
    tot = sum(gsize.values()) or 1
    verts, faces, wts, vtint, vglow, vfix, vcol = [], [], [], [], [], [], []
    va = []                                                                # alpha per vertex: below 1 only in flames (js/fire-mat.js)
    fmat, fthr, fcol, fedge, fpiece = [], [], [], [], []
    matnames, matkey = [], []

    def mat_index(pc):
        k = pc['mat']
        if k in gl:
            c = pc['col']
            if k == 'fire':
                c = C('#ff6a14')
            nm = getattr(m, 'fire_name', k) if k == 'fire' else k + "_%02x%02x%02x" % tuple(int(min(1, x) ** (1 / 2.2) * 255) for x in c)
            monlib._material(nm, 'glow', emis=glow_rgb(c, k), strength=1.0)
        else:
            nm = k
            if nm not in monlib.MATS:
                monlib.MATS[nm] = (SURF.get(k, (0.7,))[0], 0.0)
            monlib._material(nm, nm)
        if nm not in matnames:
            matnames.append(nm); matkey.append(k)
        return matnames.index(nm)
    for g, ps in groups.items():
        V_, F_, C_, W_, N_, T_ = _fuse(m, g, ps, max(300, int(share * gsize[g] / tot)))
        gk = monlib.GLOW_BASE.get(ps[0]['mat'])
        if gk is not None:
            C_ = [[x * gk for x in c] for c in C_]
        o = len(verts)
        verts += V_; vcol += C_; wts += W_; vglow += [gk is not None] * len(V_); vfix += N_; vtint += T_
        va += [1.0] * len(V_)
        mi = mat_index(ps[0])
        for f in F_:
            faces.append([i + o for i in f]); fmat.append(mi); fthr.append(180); fcol.append(None); fedge.append(False); fpiece.append(ps[0])
    for pc in detail:
        o = len(verts)
        glow = pc['mat'] in gl; gk = monlib.GLOW_BASE.get(pc['mat'], 1.0)
        verts += pc['v']; vcol += [[x * gk for x in c] for c in pc['vc']] if pc.get('vc') else [[x * gk for x in pc['col']]] * len(pc['v'])
        vtint += [m._tint_of(pc['col'], pc.get('tint'), pc['mat'], False)] * len(pc['v'])
        va += pc.get('va') or [1.0] * len(pc['v'])
        wts += pc.get('w') or [{pc['bone']: 1.0} for _ in pc['v']]
        vglow += [glow] * len(pc['v']); vfix += pc.get('vn') or [None] * len(pc['v'])
        mi = mat_index(pc)
        e, fc = pc.get('e'), pc.get('fc')
        for k, f in enumerate(pc['f']):
            faces.append([i + o for i in f]); fmat.append(mi); fthr.append(pc['thr'])
            fcol.append(fc[k] if fc else None); fedge.append(bool(e and e[k])); fpiece.append(pc)
    me = bpy.data.meshes.new(m.name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.update()
    for nm in matnames:
        me.materials.append(bpy.data.materials[nm])
    me.polygons.foreach_set('material_index', fmat)
    me.polygons.foreach_set('use_smooth', [True] * len(faces))
    # normals: area weighted inside a crease angle, so a flat stays flat and its bevel rolls
    bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); bm.verts.ensure_lookup_table()
    fn = [f.normal.copy() for f in bm.faces]; fa = [f.calc_area() for f in bm.faces]
    loopn = [None] * len(me.loops)
    for f in bm.faces:
        cthr = math.cos(rad(fthr[f.index])) if fthr[f.index] < 179 else -2
        for lp in f.loops:
            fx = vfix[lp.vert.index]
            if fx is not None:
                loopn[lp.index] = fx; continue
            acc = Vector((0, 0, 0))
            for f2 in lp.vert.link_faces:
                if fn[f.index].dot(fn[f2.index]) >= cthr:
                    acc += fn[f2.index] * fa[f2.index]
            loopn[lp.index] = acc.normalized() if acc.length > 1e-9 else fn[f.index]
    vnorm = [vfix[v.index] if vfix[v.index] is not None else v.normal.copy() for v in bm.verts]
    bm.free()
    loopn = [n if n is not None and n.length > 0.5 else Z.copy() for n in loopn]          # zero-area faces: a null custom normal crashes Blender
    bvh = BVHTree.FromPolygons([tuple(v) for v in verts], [f for i, f in enumerate(faces) if matkey[fmat[i]] not in gl])   # a glow casts no shade
    mnz = min(v.z for v in verts); mxz = max(v.z for v in verts); H = max(0.2, mxz - mnz)
    dirs = []
    for i in range(18):
        z = (i + 0.5) / 18; a = i * 2.39996; r = math.sqrt(1 - z * z)
        dirs.append(Vector((r * math.cos(a), r * math.sin(a), z)))
    occ = []
    R0 = 0.24 * H
    for i, v in enumerate(verts):
        if vglow[i]:
            occ.append(0.0); continue
        n = vnorm[i]; q = Z.rotation_difference(n); o = v + n * (0.006 * H); hit = 0.0
        for dd in dirs:
            loc, nn, ix, dist = bvh.ray_cast(o, q @ dd, R0)
            if loc is not None:
                hit += 1 - dist / R0
        occ.append(hit / len(dirs))
    ca = me.color_attributes.new(name="Col", type='FLOAT_COLOR', domain='CORNER')
    buf = []
    cache = {}
    for pi, p in enumerate(me.polygons):
        key = matkey[fmat[pi]]; pc = fpiece[pi]
        for li, vi in zip(p.loop_indices, p.vertices):
            col = fcol[pi] or vcol[vi]
            if vglow[vi]:
                buf.append((li, (col[0], col[1], col[2], va[vi]))); continue
            n = loopn[li]
            ck = (vi, fedge[pi], tuple(col), round(n.x, 2), round(n.y, 2), round(n.z, 2))
            c = cache.get(ck)
            if c is None:
                c = cache[ck] = tone(d, col, verts[vi], n, occ[vi] * pc.get('shade', 1.0), fedge[pi], key, (verts[vi].z - mnz) / H, pc.get('wear', 1.0), pc.get('grime', 1.0))
            buf.append((li, c))
    flat = [0.0] * (4 * len(me.loops))
    for li, c in buf:
        flat[4 * li:4 * li + 4] = [c[0], c[1], c[2], c[3] if len(c) > 3 else 1.0]
    ca.data.foreach_set('color', flat)
    me.color_attributes.active_color = ca; me.color_attributes.render_color_index = 0
    ta = me.attributes.new(name="_TINT", type='FLOAT', domain='POINT')
    ta.data.foreach_set('value', [a if g and a < 1 else 1.0 if g else max(0.0, min(1.0, x)) for x, g, a in zip(vtint, vglow, va)])      # flames send their alpha this way: Blender writes paint without it, _pack puts it back
    me.normals_split_custom_set([tuple(n) for n in loopn])
    ob = bpy.data.objects.new(m.name, me); scene.collection.objects.link(ob)
    arm = bpy.data.armatures.new(m.name + "_rig"); ao = bpy.data.objects.new(m.name + "_rig", arm)
    scene.collection.objects.link(ao); bpy.context.view_layer.objects.active = ao
    bpy.ops.object.mode_set(mode='EDIT')
    bl = 0.08 * max(0.5, m.size)
    for name, (head, parent) in m.bones.items():
        eb = arm.edit_bones.new(name); eb.head = head; eb.tail = head + Vector((0, bl, 0)); eb.roll = 0
    for name, (head, parent) in m.bones.items():
        if parent:
            arm.edit_bones[name].parent = arm.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    for name in m.bones:
        ob.vertex_groups.new(name=name)
    for i, w in enumerate(wts):
        for b, x in w.items():
            ob.vertex_groups[b].add([i], x, 'REPLACE')
    ob.parent = ao
    md = ob.modifiers.new("Armature", "ARMATURE"); md.object = ao
    me.calc_loop_triangles()
    tris = len(me.loop_triangles)
    stats = dict(name=m.name, tris=tris, bones=len(m.bones), mats=len(matnames), h=round(mxz, 2),
                 w=round(max(v.x for v in verts) - min(v.x for v in verts), 2), d=round(max(v.y for v in verts) - min(v.y for v in verts), 2))
    by = {}
    for pi, p in enumerate(me.polygons):
        by[matnames[fmat[pi]]] = by.get(matnames[fmat[pi]], 0) + len(p.vertices) - 2
    print("MON mats", m.name, by)
    if out_dir:
        _bake_motion(m)
        m._lift = _ground(m, verts, wts)
        os.makedirs(out_dir, exist_ok=True)
        path = os.path.join(out_dir, m.name + ".glb")
        for o in scene.objects:
            o.select_set(True)
        bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_skins=True, export_animations=False, export_yup=True,
                                  export_apply=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_materials='EXPORT', export_normals=True,
                                  export_texcoords=False, export_attributes=True, export_cameras=False, export_lights=False, export_extras=False)
        _patch_anims(path, m)
        _pack(path)
        stats['kb'] = os.path.getsize(path) // 1024
    return stats


def _pack(path):
    """Rewrite the GLB with byte normals (KHR_mesh_quantization, which three reads without a decoder) and byte weights."""
    data = open(path, 'rb').read()
    jl = struct.unpack_from('<I', data, 12)[0]; js = json.loads(data[20:20 + jl]); o = 20 + jl; b = data[o + 8:]
    want = {}; tint = {}
    for me in js['meshes']:
        for p in me['primitives']:
            for k, ai in p['attributes'].items():
                if k in ('NORMAL', 'WEIGHTS_0', 'COLOR_0'):
                    want[ai] = k
            if js['materials'][p['material']]['name'].startswith('fire') and '_TINT' in p['attributes']:
                tint[p['attributes']['COLOR_0']] = p['attributes']['_TINT']
    out = bytearray(); bvs = []
    def put(raw, **kw):
        while len(out) % 4:
            out.append(0)
        bvs.append(dict(buffer=0, byteOffset=len(out), byteLength=len(raw), **kw)); out.extend(raw); return len(bvs) - 1
    size = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}; cs = {5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4}
    src_acc = {}
    for i in tint.values():                                                # read before anything moves
        a = js['accessors'][i]; bv = js['bufferViews'][a['bufferView']]; o_ = bv.get('byteOffset', 0) + a.get('byteOffset', 0); src_acc[i] = b[o_:o_ + 4 * a['count']]
    for i, a in enumerate(js['accessors']):
        bv = js['bufferViews'][a['bufferView']]; off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        n = a['count']; nb = size[a['type']] * cs[a['componentType']]; st = bv.get('byteStride') or nb
        raw = b''.join(b[off + k * st:off + k * st + nb] for k in range(n)) if st != nb else b[off:off + n * nb]
        a.pop('byteOffset', None)
        if want.get(i) == 'NORMAL' and a['componentType'] == 5126:
            fl = struct.unpack('<%df' % (3 * n), raw); q = bytearray()
            for k in range(n):
                q += struct.pack('<4b', *[max(-127, min(127, int(round(x * 127)))) for x in fl[3 * k:3 * k + 3]], 0)
            a['componentType'] = 5120; a['normalized'] = True; a.pop('min', None); a.pop('max', None)
            a['bufferView'] = put(bytes(q), byteStride=4, target=34962)
        elif want.get(i) == 'COLOR_0' and a['componentType'] == 5126 and a['type'] == 'VEC3':      # paint as 16-bit numbers, with alpha for what burns
            fl = struct.unpack('<%df' % (3 * n), raw); ti = src_acc.get(tint.get(i)); q = bytearray(); al = [1.0] * n
            if ti:
                al = struct.unpack('<%df' % n, ti)
            for k in range(n):
                q += struct.pack('<4H', *[max(0, min(65535, int(round(x * 65535)))) for x in (*fl[3 * k:3 * k + 3], al[k])])
            a['componentType'] = 5123; a['normalized'] = True; a['type'] = 'VEC4' if ti else 'VEC3'; a.pop('min', None); a.pop('max', None)
            a['bufferView'] = put(bytes(q), byteStride=8, target=34962)
        elif want.get(i) == 'WEIGHTS_0' and a['componentType'] == 5126:
            fl = struct.unpack('<%df' % (4 * n), raw); q = bytearray()
            for k in range(n):
                w = [int(round(x * 255)) for x in fl[4 * k:4 * k + 4]]; w[max(range(4), key=lambda j: w[j])] += 255 - sum(w); q += bytes(w)
            a['componentType'] = 5121; a['normalized'] = True; a.pop('min', None); a.pop('max', None)
            a['bufferView'] = put(bytes(q), byteStride=4, target=34962)
        else:
            kw = {'target': bv['target']} if 'target' in bv else {}
            a['bufferView'] = put(raw, **kw)
    js['bufferViews'] = bvs; js['buffers'][0]['byteLength'] = len(out)
    for key in ('extensionsUsed', 'extensionsRequired'):
        js[key] = sorted(set(js.get(key, [])) | {'KHR_mesh_quantization'})
    while len(out) % 4:
        out.append(0)
    jb = json.dumps(js, separators=(',', ':')).encode(); jb += b' ' * (-len(jb) % 4)
    open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(jb) + len(out)) + struct.pack('<II', len(jb), 0x4E4F534A) + jb + struct.pack('<II', len(out), 0x004E4942) + bytes(out))


# monlib.run() builds through this: a model that called d_style() gets build_d, all others the build they had
_prev_build = monlib.build


def _build(m, out_dir=OUT, keep_scene=False):
    return build_d(m, out_dir) if getattr(m, 'd', None) else _prev_build(m, out_dir, keep_scene)


monlib.build = _build
