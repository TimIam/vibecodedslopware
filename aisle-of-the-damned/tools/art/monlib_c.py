"""Boss kit for the second art pass (docs/ART-2.md), on top of tools/art/monlib.py (which stays as it is).

  @boss('boss_x', tris=26000, size=5)      registers a model like @model does, but builds it with build_c below
  def boss_x(m): ...                       m is a ModelC: everything monlib.Model has, plus

  surfaces   mat='bark' (any name in SURF) becomes the material srfw_bark, dressed by js/surfaces.js at load time from the
             rest pose. The vertex colour is the paint, so every piece still carries its own hue and gradients.
  m.sheet    cloth, paper, veils, shells: a parametric surface with real thickness, holes, per-vertex colour and weights
  m.rope     a crisp tube with smooth weights along a bone chain
  m.slab     a bevelled box that is subdivided and worn at its edges (boards, panels, drawers)
  m.text     lettering (flat faces) on a surface
  m.part     geometry modelled in Sculta (tools/art/sculta/bosses/*.sculta -> .glb), coloured by material name
  m.shade(piece, fn)   per-vertex colour, fn(p) -> linear rgb        m.skin(piece, fn)   per-vertex weights, fn(p) -> {bone: w}
  chain(...) smooth weights along a row of bones                      m.disp(group, fn)   sculpts the fused skin: fn(p, n) -> metres

build_c paints more than monlib's build: two sizes of ambient occlusion that deepen the colour instead of greying it, worn
light edges and dark seams from the real curvature, warm light from above against cool shade from below, a slow drift of hue
across every surface and dirt at the floor."""
import bpy, bmesh, math, os, random, json, struct
from mathutils import Vector, Matrix, Euler, Quaternion, noise
from mathutils.bvhtree import BVHTree
import monlib as ML
from monlib import *
from monlib import _rotm, _align, _outward, _material, _reset, _ground, _patch_anims

SCULTA = os.path.join(ML.HERE, 'sculta', 'bosses')
# the shared material library's names -> (roughness, metallic) used until js/surfaces.js dresses them
SURF = {'stone_block': (0.9, 0), 'stone_rubble': (0.92, 0), 'stone_smooth': (0.7, 0), 'plaster': (0.9, 0), 'timber': (0.8, 0), 'planks': (0.8, 0), 'bark': (0.88, 0),
        'leaf': (0.6, 0), 'moss': (0.95, 0), 'copper': (0.45, 0.3), 'iron': (0.5, 0.3), 'brass': (0.4, 0.35), 'gold': (0.35, 0.35), 'rust': (0.9, 0), 'cloth': (0.9, 0),
        'canvas': (0.9, 0), 'leather': (0.65, 0), 'hide': (0.75, 0), 'fur': (0.95, 0), 'feather': (0.8, 0), 'bone': (0.6, 0), 'chitin': (0.4, 0), 'skin': (0.62, 0),
        'mushroom_cap': (0.45, 0), 'mushroom_gill': (0.7, 0), 'crystal': (0.2, 0), 'ice': (0.18, 0), 'snow': (0.8, 0), 'paper': (0.85, 0), 'wax': (0.4, 0), 'paint_worn': (0.5, 0.1), 'rubber': (0.8, 0), 'scales': (0.5, 0), 'glass': (0.2, 0)}
rad = math.radians


def smooth(a, b, x):
    if a == b:
        return 1.0 if x >= b else 0.0
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def nz(p, f=1.0, s=0.0):
    """Smooth noise, about -1..1, at f cycles per metre."""
    return noise.noise(Vector((p[0] * f + s, p[1] * f - s * 0.7, p[2] * f + s * 1.3)))


def chain(pts):
    """Weights along a row of bones: pts = [(position, bone), ...]. A vertex blends between the two nearest of them."""
    P_ = [(V(p).copy(), b) for p, b in pts]

    def fn(p):
        best = (1e9, 0, 0.0)
        for i in range(len(P_) - 1):
            a, b = P_[i][0], P_[i + 1][0]
            ab = b - a
            t = max(0.0, min(1.0, (p - a).dot(ab) / max(1e-9, ab.length_squared)))
            d = (a + ab * t - p).length
            if d < best[0] - 1e-6:
                best = (d, i, t)
        _, i, t = best
        k = smooth(0.15, 0.95, t)
        a, b = P_[i][1], P_[i + 1][1]
        if a == b or k <= 0.01:
            return {a: 1.0}
        if k >= 0.99:
            return {b: 1.0}
        return {a: 1 - k, b: k}
    return fn


class ModelC(Model):
    def setup(self):
        self.c = True
        self.disps = {}               # fuse group -> fn(p, n) -> metres along the normal, applied to the dense skin
        self.share = {}               # fuse group -> triangles
        self.dirt = C('#3a2c20')      # what gathers near the floor
        self.dirt_h = 0.55            # how high it climbs (m)
        self.warm = (1.10, 1.03, 0.93); self.cool = (0.70, 0.74, 0.90)      # light from above, shade from below
        self.hue = 0.07               # drift of hue across a surface
        self.edge = 0.5               # how much lighter worn edges get
        self.ao = 0.42

    def disp(self, group, fn):
        self.disps[group] = fn

    def _each(self, pc):
        if isinstance(pc, list):
            for q in pc:
                yield from self._each(q)
        else:
            yield pc

    def shade(self, pc, fn):
        for q in self._each(pc):
            q['cf'] = fn
        return pc

    def skin(self, pc, fn):
        for q in self._each(pc):
            q['wf'] = fn
        return pc

    # ---- crisp surfaces
    def sheet(self, fn, nu, nv, th, col, bone=None, mat='cloth', closed=False, w=None, hole=None, thr=180, fuse=None):
        """fn(u, v) -> point, u and v in 0..1 (closed: u wraps round). col, w: a value or a function of (u, v).
        th: thickness (number or function of (u, v)). hole(i, j) -> True leaves that cell open."""
        mu = nu if closed else nu + 1
        def uv(i, j):
            return ((i % nu) / nu if closed else i / nu, j / nv)
        pt = [[V(fn(*uv(i, j))) for j in range(nv + 1)] for i in range(mu)]
        nm = [[None] * (nv + 1) for _ in range(mu)]
        for i in range(mu):
            for j in range(nv + 1):
                a = pt[(i + 1) % mu if closed else min(i + 1, mu - 1)][j] - pt[(i - 1) % mu if closed else max(i - 1, 0)][j]
                b = pt[i][min(j + 1, nv)] - pt[i][max(j - 1, 0)]
                n = a.cross(b)
                nm[i][j] = n.normalized() if n.length > 1e-9 else Vector((0, 0, 1))
        V_, cols, wts, ids = [], [], [], {}
        def vid(i, j, s):
            i = i % mu if closed else i
            k = (i, j, s)
            if k not in ids:
                u, v = uv(i, j)
                t = th(u, v) if callable(th) else th
                ids[k] = len(V_)
                V_.append(pt[i][j] + nm[i][j] * (t * 0.5 * s))
                cols.append(col(u, v) if callable(col) else col)
                wts.append((w(u, v) if callable(w) else {w: 1.0}) if w else None)
            return ids[k]
        solid = lambda i, j: 0 <= j < nv and (closed or 0 <= i < nu) and not (hole and hole(i % nu, j))
        F, fuv = [], []                                   # fuv: the middle of the cell each face belongs to
        for i in range(nu):
            for j in range(nv):
                if not solid(i, j):
                    continue
                q = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
                F.append([vid(a, b, 1) for a, b in q]); F.append([vid(a, b, -1) for a, b in reversed(q)])
                for (a, b, ni, nj) in ((q[0], q[1], i, j - 1), (q[1], q[2], i + 1, j), (q[2], q[3], i, j + 1), (q[3], q[0], i - 1, j)):
                    if not solid(ni, nj):
                        F.append([vid(*a, -1), vid(*b, -1), vid(*b, 1), vid(*a, 1)])
                fuv += [((i + 0.5) / nu, (j + 0.5) / nv)] * (len(F) - len(fuv))
        bone = bone or (w if isinstance(w, str) else None) or self.cur_bone
        pc = dict(v=V_, f=F, col=cols[0], bone=bone, mat=mat, fuse=fuse, thr=thr, tint=self.tint, vc=cols, fuv=fuv)
        if w and callable(w):
            pc['w'] = wts
        self.pieces.append(pc)
        return pc

    def rope(self, pts, radii, col, w=None, mat='bark', n=6, sub=3, bone=None, thr=180):
        """Crisp swept tube. w: a bone name, or a weight function (see chain)."""
        pts = [V(p) for p in pts]
        if not isinstance(radii, (list, tuple)):
            radii = [radii] * len(pts)
        pc = self._tube(pts, list(radii), col, bone or (w if isinstance(w, str) else 'root'), None, mat, n, sub, thr)
        if callable(w):
            pc['wf'] = w
        return pc

    def slab(self, c, size, col, bone=None, rot=None, bevel=0.03, sub=0.35, wear=None, mat='planks', taper=None, warp=0.0, thr=40, amt=0.55):
        """Bevelled box, cut into cells of about `sub` metres so paint can move across it, worn toward `wear` at the edges."""
        size = V(size)
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.scale(bm, vec=size, verts=bm.verts)
        if bevel > 0:
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bevel, min(size) * 0.4), segments=1, affect='EDGES', profile=0.5)
        for ax in range(3):
            k = int(size[ax] / sub) if sub else 0
            for i in range(1, k):
                x = -size[ax] / 2 + size[ax] * i / k
                no = Vector((0, 0, 0)); no[ax] = 1
                bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=no * x, plane_no=no)
        h = size / 2
        wear = wear or light(col, 0.35)
        cs = []
        bm.verts.index_update()
        for v in bm.verts:
            d = sorted(h[i] - abs(v.co[i]) for i in range(3))
            e = 1 - smooth(0.0, max(0.05, min(sub or 0.2, 0.2)), d[1])
            k = 0.5 + 0.5 * nz(v.co, 3.1, size.x * 7 + size.z * 3)
            cs.append(mix(col, wear, e * amt * (0.35 + k)))
        for v in bm.verts:
            if taper:
                f = v.co.z / size.z + 0.5
                v.co.x *= 1 + (taper[0] - 1) * f; v.co.y *= 1 + (taper[1] - 1) * f
            if warp:
                q = v.co.copy()
                v.co += Vector((nz(q, 1.7, 3), nz(q, 1.7, 9), nz(q, 1.7, 17))) * warp
        M = self._M(c, rot)
        pc = self._add(bm, col, bone, mat, None, thr, M)
        pc['vc'] = cs
        return pc

    def text(self, s, p, M, h, col, bone, mat='paper', font_w=1.0, th=0.0, res=1):
        """Lettering h metres high, centred on p; M: X along the line, Y up the letters, Z out of the surface."""
        cu = bpy.data.curves.new('t', 'FONT'); cu.body = s; cu.size = h * 1.4; cu.resolution_u = res
        cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.space_character = 1.05; cu.extrude = th; cu.offset = 0.012 * h * font_w
        ob = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(ob)
        dg = bpy.context.evaluated_depsgraph_get()
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
        R = _rotm(M); p = V(p)
        vs = [p + R @ Vector((v.co.x, v.co.y, v.co.z)) for v in me.vertices]
        fs = []
        z = R @ Vector((0, 0, 1))
        for f in me.polygons:
            ix = list(f.vertices)
            nn = R @ f.normal
            fs.append(ix if th or nn.dot(z) > 0 else ix[::-1])
        bpy.data.objects.remove(ob); bpy.data.meshes.remove(me); bpy.data.curves.remove(cu)
        pc = dict(v=vs, f=fs, col=col, bone=bone, mat=mat, fuse=None, thr=40, tint=0.0, flat=True)
        self.pieces.append(pc)
        return pc

    def part(self, name, paint, bone=None, at=(0, 0, 0), rot=None, s=1.0, only=None, thr=35, sub=0.0):
        """Geometry from tools/art/sculta/bosses/<name>.glb. paint: {sculta material: (colour, surface[, bone])}. only: node names.
        sub: cut big flat faces into cells of about this many metres, so the paint can move across them."""
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(SCULTA, name + '.glb'))
        M = Matrix.Translation(V(at)) @ (_rotm(rot) @ Matrix.Diagonal(V((s, s, s) if not isinstance(s, (tuple, list)) else s))).to_4x4()
        out = []
        new = [o for o in bpy.data.objects if o not in before]
        for o in new:
            if o.type != 'MESH' or (only and not any(o.name.startswith(k) for k in only)):
                continue
            by = {}
            for f in o.data.polygons:
                by.setdefault(o.data.materials[f.material_index].name.split('.')[0] if o.data.materials else '', []).append(list(f.vertices))
            for mn, fl in by.items():
                if mn not in paint:
                    raise KeyError('%s: no paint for material %r' % (name, mn))
                spec = paint[mn]
                bm = bmesh.new()
                ids = {}
                for f in fl:
                    vs = []
                    for i in f:
                        if i not in ids:
                            ids[i] = bm.verts.new(o.matrix_world @ o.data.vertices[i].co)
                        vs.append(ids[i])
                    try:
                        bm.faces.new(vs)
                    except ValueError:
                        pass
                bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
                bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-5)
                bmesh.ops.join_triangles(bm, faces=bm.faces, angle_face_threshold=0.02, angle_shape_threshold=3.0)
                if sub:
                    for ax in range(3):
                        lo = min(v.co[ax] for v in bm.verts); hi = max(v.co[ax] for v in bm.verts); k = int((hi - lo) / sub)
                        no = Vector((0, 0, 0)); no[ax] = 1
                        for i in range(1, k):
                            bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=no * (lo + (hi - lo) * i / k), plane_no=no)
                out.append(self._add(bm, spec[0], spec[2] if len(spec) > 2 else bone, spec[1], None, thr, M))
        for o in new:
            bpy.data.objects.remove(o)
        return out


def _fuse_c(m, grp, pieces, target):
    """monlib._fuse with a sculpt pass on the dense skin and per-position colour and weights."""
    verts, polys, owner = [], [], []
    for pi, pc in enumerate(pieces):
        o = len(verts); verts += pc['v']
        for f in pc['f']:
            polys.append([i + o for i in f]); owner.append(pi)
    me = bpy.data.meshes.new("src"); me.from_pydata([tuple(v) for v in verts], [], polys); me.update()
    ob = bpy.data.objects.new("src", me); bpy.context.scene.collection.objects.link(ob)
    mn = Vector([min(v[i] for v in verts) for i in range(3)]); mx = Vector([max(v[i] for v in verts) for i in range(3)])
    diag = (mx - mn).length
    vox = (m.voxel.get(grp) if isinstance(m.voxel, dict) else m.voxel) or max(0.012, diag / 130)
    md = ob.modifiers.new("r", "REMESH"); md.mode = 'VOXEL'; md.voxel_size = vox; md.adaptivity = 0
    if m.smooth:
        sm = ob.modifiers.new("s", "SMOOTH"); sm.factor = 0.7; sm.iterations = m.smooth * 2
    dg = bpy.context.evaluated_depsgraph_get()
    hi = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    fn = m.disps.get(grp)
    if fn:
        nn = [v.normal.copy() for v in hi.vertices]
        for v, n in zip(hi.vertices, nn):
            v.co = v.co + n * fn(v.co, n)
        hi.update()
    hi_v = [v.co.copy() for v in hi.vertices]; hi_n = [v.normal.copy() for v in hi.vertices]; hi_p = [list(p.vertices) for p in hi.polygons]
    hi_bvh = BVHTree.FromPolygons([tuple(v) for v in hi_v], hi_p)
    ob2 = bpy.data.objects.new("hi", hi); bpy.context.scene.collection.objects.link(ob2)
    dc = ob2.modifiers.new("d", "DECIMATE"); dc.ratio = min(1.0, target / max(1, len(hi_p) * 2))
    ob2.modifiers.new("t", "TRIANGULATE")
    dg = bpy.context.evaluated_depsgraph_get()
    res = bpy.data.meshes.new_from_object(ob2.evaluated_get(dg))
    bvh = BVHTree.FromPolygons([tuple(v) for v in verts], polys)
    V_ = [v.co.copy() for v in res.vertices]; F_ = [list(p.vertices) for p in res.polygons]
    cols, wts, nrms, tnt = [], [], [], []
    for v in V_:
        loc, nrm, idx, dist = bvh.find_nearest(v)
        pc = pieces[owner[idx]] if idx is not None else pieces[0]
        cols.append(list(pc['cf'](v) if pc.get('cf') else pc['col']))
        tnt.append(m._tint_of(pc['col'], pc.get('tint'), pc['mat'], True))
        wts.append(dict(pc['wf'](v)) if pc.get('wf') else {pc['bone']: 1.0})
        loc, nrm, idx, dist = hi_bvh.find_nearest(v)
        acc = Vector((0, 0, 0))
        if idx is not None:
            for vi in hi_p[idx]:
                acc += hi_n[vi] / ((hi_v[vi] - loc).length + 1e-5)
        nrms.append(acc.normalized() if acc.length > 1e-9 else None)
    nb = [set() for _ in V_]
    for f in F_:
        for i in range(3):
            nb[f[i]].add(f[(i + 1) % 3]); nb[f[(i + 1) % 3]].add(f[i])
    for (c, r, col, strength, hard, ptint) in m.paints:
        g = None
        if isinstance(col, tuple) and len(col) == 2 and isinstance(col[1], str):
            col, g = col                       # paint only one fuse group: m.paint(c, r, (colour, 'group'))
        if g is not None and g != grp:
            continue
        for i, v in enumerate(V_):
            d = math.sqrt(((v.x - c.x) / r.x) ** 2 + ((v.y - c.y) / r.y) ** 2 + ((v.z - c.z) / r.z) ** 2) * (1 + 0.16 * nz(v, 2.3))
            if d < 1:
                k = strength * (1.0 if d < hard else 1 - ease((d - hard) / (1 - hard)))
                cols[i] = [cols[i][j] + (col[j] - cols[i][j]) * k for j in range(3)]
    c2 = []
    for i, c in enumerate(cols):
        acc = [x * 3 for x in c]; n = 3
        for j in nb[i]:
            for k in range(3):
                acc[k] += cols[j][k]
            n += 1
        c2.append([a / n for a in acc])
    cols = c2
    for _ in range(m.wsmooth):
        w2 = []
        for i, w in enumerate(wts):
            acc = {b: x * 2 for b, x in w.items()}; n = 2
            for j in nb[i]:
                for b, x in wts[j].items():
                    acc[b] = acc.get(b, 0) + x
                n += 1
            w2.append({b: x / n for b, x in acc.items()})
        wts = w2
    bpy.data.objects.remove(ob); bpy.data.objects.remove(ob2)
    for x in (me, res, hi):
        bpy.data.meshes.remove(x)
    return V_, F_, cols, wts, nrms, tnt


def _top4(w):
    top = sorted(w.items(), key=lambda kv: -kv[1])[:4]
    tot = sum(x for _, x in top) or 1.0
    return {b: x / tot for b, x in top if x / tot > 0.02}


def build_c(m, out_dir=OUT, keep_scene=False):
    _reset()
    scene = bpy.context.scene
    detail = [p for p in m.pieces if not p['fuse']]
    groups = {}
    for p in m.pieces:
        if p['fuse']:
            groups.setdefault(p['fuse'], []).append(p)
    dtris = sum(sum(len(f) - 2 for f in p['f']) for p in detail)
    left = max(500, int(m.tris * 0.97) - dtris - sum(m.share.values()))
    gsize = {}
    for g, ps in groups.items():
        vs = [v for p in ps for v in p['v']]
        gsize[g] = sum((max(v[i] for v in vs) - min(v[i] for v in vs)) ** 2 for i in range(3))
    tot = sum(s for g, s in gsize.items() if g not in m.share) or 1
    verts, faces, cols, wts, fmat, fthr, vglow, vfix, vtint, matnames = [], [], [], [], [], [], [], [], [], []

    def mat_index(pc):
        mt = pc['mat']
        if mt in GLOW_PEAK:
            nm = 'glow_' + ("%02x%02x%02x" % tuple(int(min(1, x) ** (1 / 2.2) * 255) for x in pc['col'])) + ('' if mt == 'glow' else '_' + mt)
            _material(nm, 'glow', emis=glow_rgb(pc['col'], mt), strength=1.0)
        elif mt in SURF:
            nm = 'srfw_' + mt
            if not bpy.data.materials.get(nm):
                MATS.setdefault(nm, SURF[mt]); _material(nm, nm)
        else:
            nm = 'aotd_' + mt; _material(nm, mt)
        if nm not in matnames:
            matnames.append(nm)
        return matnames.index(nm)

    for g, ps in groups.items():
        V_, F_, C_, W_, N_, T_ = _fuse_c(m, g, ps, m.share.get(g) or max(300, int(left * gsize[g] / tot)))
        o = len(verts); gk = GLOW_BASE.get(ps[0]['mat'])
        if gk is not None:
            C_ = [[x * gk for x in c] for c in C_]
        verts += V_; cols += C_; wts += [_top4(w) for w in W_]; vglow += [gk is not None] * len(V_); vfix += N_; vtint += T_
        mi = mat_index(ps[0])
        for f in F_:
            faces.append([i + o for i in f]); fmat.append(mi); fthr.append(180)
    for pc in detail:
        o = len(verts); glow = pc['mat'] in GLOW_PEAK; gk = GLOW_BASE.get(pc['mat'], 1.0)
        verts += pc['v']
        base = [pc['cf'](v) for v in pc['v']] if pc.get('cf') else pc.get('vc') or [pc['col']] * len(pc['v'])
        cols += [[x * gk for x in c] for c in base]
        vtint += [m._tint_of(pc['col'], pc.get('tint'), pc['mat'], False)] * len(pc['v'])
        wts += [_top4(pc['wf'](v)) for v in pc['v']] if pc.get('wf') else [_top4(w) for w in pc['w']] if pc.get('w') else [{pc['bone']: 1.0} for _ in pc['v']]
        vglow += [glow] * len(pc['v']); vfix += [None] * len(pc['v'])
        mi = mat_index(pc)
        for f in pc['f']:
            faces.append([i + o for i in f]); fmat.append(mi); fthr.append(pc['thr'])

    me = bpy.data.meshes.new(m.name)
    me.from_pydata([tuple(v) for v in verts], [], faces); me.update()
    for nm in matnames:
        me.materials.append(bpy.data.materials[nm])
    for p in me.polygons:
        p.material_index = fmat[p.index]; p.use_smooth = True
    bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); bm.verts.ensure_lookup_table()
    fn = [f.normal.copy() for f in bm.faces]; fa = [f.calc_area() for f in bm.faces]
    loopn = [None] * len(me.loops)
    for f in bm.faces:
        cthr = math.cos(rad(fthr[f.index])) if fthr[f.index] < 179 else -2
        for lp in f.loops:
            if vfix[lp.vert.index] is not None:
                loopn[lp.index] = vfix[lp.vert.index]; continue
            acc = Vector((0, 0, 0))
            for f2 in lp.vert.link_faces:
                if fn[f.index].dot(fn[f2.index]) >= cthr:
                    acc += fn[f2.index] * fa[f2.index]
            loopn[lp.index] = acc.normalized() if acc.length > 1e-9 else fn[f.index]
    vnorm = [vfix[v.index] if vfix[v.index] is not None else v.normal.copy() for v in bm.verts]

    # ---- the paint: occlusion in two sizes, edges and seams, warm top and cool shade, drift, dirt
    bvh = BVHTree.FromBMesh(bm)
    mnz = min(v.z for v in verts); mxz = max(v.z for v in verts); H = max(0.2, mxz - mnz)
    dirs = []
    for i in range(16):
        z = (i + 0.5) / 16; a = i * 2.39996; r = math.sqrt(1 - z * z)
        dirs.append(Vector((r * math.cos(a), r * math.sin(a), z)))
    curv = [0.0] * len(verts)
    for v in bm.verts:
        n = vnorm[v.index]; s = 0.0; k = 0
        for e in v.link_edges:
            d = e.other_vert(v).co - v.co; L = d.length
            if L > 1e-6:
                s += n.dot(d) / L; k += 1
        curv[v.index] = s / k if k else 0.0
    far, near = 0.28 * H, 0.05 * H
    fcrisp, nf = {}, len(faces) - sum(len(pc['f']) for pc in detail)                        # face -> a colour for each of its corners (pc['lc']): a stripe with a hard edge
    for pc in detail:
        fcrisp.update({nf + j: cs for j, cs in enumerate(pc.get('lc') or [])}); nf += len(pc['f'])
    extra = [(fi, k, faces[fi][k], c) for fi, cs in fcrisp.items() for k, c in enumerate(cs)]; cols += [list(c) for _, _, _, c in extra]
    out = []; memo = {}
    for i, v in enumerate(verts + [verts[i] for _, _, i, _ in extra]):
        c = cols[i]; i = i if i < len(verts) else extra[i - len(verts)][2]
        if vglow[i]:
            out.append(c); continue
        n = vnorm[i]; q = Vector((0, 0, 1)).rotation_difference(n); o = v + n * (0.006 * H)
        big, small = memo.get(i, (0.0, 0.0))
        for d in dirs if i not in memo else ():
            loc, nn, idx, dist = bvh.ray_cast(o, q @ d, far)
            if loc is not None:
                big += 1 - dist / far
                if dist < near:
                    small += 1 - dist / near
        memo[i] = (big, small)
        occ = min(1.0, (big * 1.25 + small * 0.6) / len(dirs))
        up = n.z * 0.5 + 0.5
        lt = [m.cool[k] + (m.warm[k] - m.cool[k]) * smooth(0.12, 0.95, up) for k in range(3)]
        k_ao = 1 - (1 - m.ao) * smooth(0.0, 0.9, occ)
        val = 1 + 0.10 * nz(v, 0.9, 5) + 0.05 * nz(v, 2.7, 31)      # the finer change of tone comes from the tile
        hu = m.hue * (nz(v, 0.7, 101) + 0.5 * nz(v, 2.2, 151))
        e = curv[i]
        wear = smooth(0.12, 0.5, -e) * m.edge; seam = smooth(0.08, 0.45, e)
        dk = smooth(m.dirt_h, 0.0, v.z - mnz) if m.dirt_h > 0 else 0.0
        c = [c[k] + (m.dirt[k] - c[k]) * dk * 0.45 for k in range(3)]
        lum = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
        r = []
        for k in range(3):
            x = c[k]
            x = lum + (x - lum) * (1 + 0.35 * occ)                       # shade is richer, not greyer
            x *= (1 + hu, 1, 1 - hu)[k] * lt[k] * k_ao * val * (1 - 0.35 * seam)
            x = x + (min(1.0, x * 1.7 + 0.03) - x) * wear
            r.append(max(0.0, min(1.0, x)))
        out.append(r)
    bm.free()
    ca = me.color_attributes.new(name="Col", type='FLOAT_COLOR', domain='CORNER')
    for lp in me.loops:
        c = out[lp.vertex_index]; ca.data[lp.index].color = (c[0], c[1], c[2], 1.0)
    for q, (fi, k, _, _) in enumerate(extra):
        c = out[len(verts) + q]; ca.data[me.polygons[fi].loop_start + k].color = (c[0], c[1], c[2], 1.0)
    me.color_attributes.active_color = ca; me.color_attributes.render_color_index = 0
    ta = me.attributes.new(name="_TINT", type='FLOAT', domain='POINT')
    ta.data.foreach_set('value', [max(0.0, min(1.0, x)) for x in vtint])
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
    by = {}
    for t in me.loop_triangles:
        by[matnames[t.material_index]] = by.get(matnames[t.material_index], 0) + 1
    print("MONC %s  detail %d  %s" % (m.name, dtris, "  ".join("%s %d" % kv for kv in sorted(by.items(), key=lambda kv: -kv[1]))))
    stats = dict(name=m.name, tris=tris, bones=len(m.bones), mats=len(matnames), h=round(mxz, 2), w=round(max(v.x for v in verts) - min(v.x for v in verts), 2),
                 d=round(max(v.y for v in verts) - min(v.y for v in verts), 2))
    if out_dir:
        m._lift = _ground(m, verts, wts)
        os.makedirs(out_dir, exist_ok=True)
        path = os.path.join(out_dir, m.name + ".glb")
        for o in scene.objects:
            o.select_set(True)
        bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_skins=True, export_animations=False, export_yup=True, export_apply=False,
                                  export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_materials='EXPORT', export_normals=True, export_texcoords=False,
                                  export_attributes=True, export_cameras=False, export_lights=False, export_extras=False)
        _patch_anims(path, m)
        if getattr(m, "patch", None):
            m.patch(path)
        if getattr(m, 'post', None):            # a model's own last word on the file, as in monlib_b
            m.post(path)
        stats['kb'] = os.path.getsize(path) // 1024
    return stats


_build = ML.build


def _dispatch(m, *a, **k):
    return build_c(m, *a, **k) if getattr(m, 'c', False) else _build(m, *a, **k)


ML.build = _dispatch


def boss(name, tris=26000, size=5.0):
    def wrap(fn):
        def go(m):
            m.__class__ = ModelC; m.setup(); fn(m)
        ML.REG[name] = (go, tris, size)
        return fn
    return wrap


def world_of(m, pose, bone):
    """Where a posed bone is: (position, 3x3 matrix with scale), walking the parents like the game does."""
    hd, par = m.bones[bone]
    v = pose.get(bone) or P()
    L = Euler((rad(v[3]), rad(v[4]), rad(v[5])), 'XYZ').to_matrix() @ Matrix.Diagonal(Vector(v[6:9]))
    if par is None:
        return hd + Vector(v[0:3]), L
    pp, pr = world_of(m, pose, par)
    return pp + pr @ (hd - m.bones[par][0] + Vector(v[0:3])), pr @ L


def follow(m, pose, bone, holder, k=0.0, to=None):
    """Adds to pose a root-level bone that is held by `holder` (a hand), k = 0..1 of the way to its own place to=(pos, quaternion)."""
    hp, hr = world_of(m, pose, holder)
    q = hr.normalized().to_quaternion()
    pos = hp + q @ (m.bones[bone][0] - m.bones[holder][0])
    if to and k > 0:
        pos = pos.lerp(Vector(to[0]), k); q = q.slerp(to[1], k)
    e = q.to_euler('XYZ'); d = pos - m.bones[bone][0]
    pose[bone] = P(loc=tuple(d), rot=(math.degrees(e.x), math.degrees(e.y), math.degrees(e.z)))
    return pose
