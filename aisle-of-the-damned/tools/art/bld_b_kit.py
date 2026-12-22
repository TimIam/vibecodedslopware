"""Modelling kit for the second-edition buildings of the mosskin, tusklings, glimmerfae and Vane (tools/art/bld_b.py).

Everything is a swept, turned or draped surface with real thickness, chamfered edges, a UV in metres (U along the
grain or course, V up) and paint per corner: hue drift, a warm top and a dirty foot, wear, and baked ambient occlusion
with a cool shadow. Material names follow docs/ART-2.md: srf_<surface> (UV) and srfw_<surface> (projected), glow_*,
glass_*. Blender space: Z up, the front is -Y, 1 unit = 1 m.
"""
import bpy, bmesh, contextlib, math, os, random, subprocess, tempfile, zlib
from mathutils import Vector, Matrix, Euler, noise
from mathutils.bvhtree import BVHTree

tau = math.tau
HERE = os.path.dirname(os.path.abspath(__file__))
SCULTA = os.path.join(HERE, 'sculta', 'houses-b')


def srgb(h):
    if isinstance(h, str):
        h = h.lstrip('#')
        if len(h) == 3:
            h = ''.join(q * 2 for q in h)
        return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))
    return tuple(h)


def lin(v):
    return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4


def mix(a, b, t):
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))


def clamp(v, a=0.0, b=1.0):
    return a if v < a else b if v > b else v


def sstep(a, b, v):
    t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t)


def nz(p, f=1.0, s=0.0):
    """Smooth noise in 0..1."""
    return clamp(noise.noise(Vector((p[0] * f + s, p[1] * f + s * 1.7, p[2] * f - s * 0.6))) * 0.8 + 0.5)


# ------------------------------------------------------------------ materials
ROUGH = {'copper': (0.45, 0.9), 'iron': (0.55, 0.8), 'brass': (0.35, 0.95), 'gold': (0.3, 1.0), 'rust': (0.85, 0.4), 'mushroom_cap': (0.55, 0),
         'glass': (0.12, 0), 'wax': (0.5, 0), 'shell': (0.4, 0), 'tile_clay': (0.7, 0), 'chitin': (0.4, 0)}
GLOWS = {
    'glow_warm': ('#ffb04e', 1.5), 'glow_fire': ('#ff8a2a', 2.6), 'glow_cyan': ('#4fd8f0', 1.5), 'glow_green': ('#86f060', 1.5),
    'glow_violet': ('#b07af0', 1.6), 'glow_white': ('#dfeaff', 1.9), 'glow_red': ('#ff3a2c', 2.2), 'glow_pink': ('#ff8fb0', 1.5), 'glow_ice': ('#a8e4ff', 1.6),
}
_mats = {}


def material(name):
    if name in _mats:
        return _mats[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    m.use_backface_culling = True
    if name.startswith('glow_'):
        c, s = GLOWS[name]
        c = tuple(lin(v) for v in srgb(c))
        b.inputs['Base Color'].default_value = (*c, 1)
        b.inputs['Emission Color'].default_value = (*c, 1)
        b.inputs['Emission Strength'].default_value = s
        b.inputs['Roughness'].default_value = 0.6
    elif name.startswith('glass_'):
        _, hx, a = name.split('_')
        b.inputs['Base Color'].default_value = (*(lin(v) for v in srgb(hx)), 1)
        b.inputs['Alpha'].default_value = int(a) / 100
        b.inputs['Roughness'].default_value = 0.08
        m.surface_render_method = 'BLENDED'
    else:
        r, mt = ROUGH.get(name.split('_', 1)[-1], (0.86, 0.0))
        b.inputs['Roughness'].default_value = r
        b.inputs['Metallic'].default_value = mt
        vc = m.node_tree.nodes.new('ShaderNodeVertexColor')
        vc.layer_name = 'Col'
        m.node_tree.links.new(vc.outputs['Color'], b.inputs['Base Color'])
    _mats[name] = m
    return m


class P:
    """Paint: a material plus how its colour moves. c: base; alt: hue it drifts to; up: what settles on top faces
    (moss, sun, dust); lo: colour at the part's foot; hi: at its head; grad: brightness foot to head; jit: per part."""
    def __init__(s, mat, c, alt=None, up=None, lo=None, hi=None, n=0.7, f=0.9, grad=(0.86, 1.06), jit=0.06, dirt=0.55, upk=0.8, edge=0.0, fn=None):
        s.mat, s.c = mat, srgb(c)
        s.alt = srgb(alt) if alt else None
        s.up = srgb(up) if up else None
        s.lo = srgb(lo) if lo else None
        s.hi = srgb(hi) if hi else None
        s.n, s.f, s.grad, s.jit, s.dirt, s.upk, s.edge, s.fn = n, f, grad, jit, dirt, upk, edge, fn

    def but(s, **k):
        q = P.__new__(P); q.__dict__.update(s.__dict__)
        for a, v in k.items():
            setattr(q, a, srgb(v) if a in ('c', 'alt', 'up', 'lo', 'hi') and v else v)
        return q


class B:
    """One building. Parts are added in local space through a transform stack."""
    def __init__(s, name, dirt='#4a3f30'):
        s.name = name
        s.bm = bmesh.new()
        s.col = s.bm.loops.layers.float_color.new('Col')
        s.uv = s.bm.loops.layers.uv.new('UVMap')
        s.noao = s.bm.faces.layers.int.new('noao')                         # 1: the bake does not see it (hidden pieces, see quiet), 2: only the bake sees it (see ghost)
        s.nolid = s.bm.faces.layers.int.new('nolid')                       # shells close_shells leaves open: something else shuts them
        s.mats = []
        s.glow = {}                                                         # glow material -> strength, for this model only
        s.alias = {}                                                        # material -> the one to use instead (six a model)
        s.stack = [Matrix.Identity(4)]
        s.seed = zlib.crc32(name.encode()) % 100000
        s.rnd = random.Random(s.seed)
        noise.seed_set(WOBBLE.get(name, WOBBLE['']))                         # Blender seeds noise_vector from the clock: every build bent its timbers another way
        s.dirtcol = srgb(dirt)
        s.sharp = []
        s.trim = 0                                                          # drop the undersides that rest on something, of parts up to this many metres (see resting)
        s.capture = None

    # ---- transforms
    def at(s, loc=(0, 0, 0), rz=0.0, rot=None, scale=None):
        m = Matrix.Translation(loc)
        if rz:
            m = m @ Matrix.Rotation(math.radians(rz), 4, 'Z')
        if rot:
            m = m @ Euler([math.radians(a) for a in rot]).to_matrix().to_4x4()
        if scale is not None:
            q = scale if isinstance(scale, (tuple, list)) else (scale,) * 3
            m = m @ Matrix.Diagonal((*q, 1))

        class _C:
            def __enter__(c): s.stack.append(s.stack[-1] @ m)
            def __exit__(c, *e): s.stack.pop()
        return _C()

    def w(s, p):
        return s.stack[-1] @ Vector(p)

    # ---- paint
    def _mi(s, name):
        name = s.alias.get(name, name)
        if name not in s.mats:
            s.mats.append(name)
        return s.mats.index(name)

    def paint(s, faces, P_, crease=48, ts=None):
        faces = [f for f in faces if f.is_valid]
        if not faces:
            return faces
        mi = s._mi(P_.mat)
        vs = uniq(v for f in faces for v in f.verts)
        zs = [v.co.z for v in vs]
        z0, z1 = min(zs), max(zs); sp = max(1e-5, z1 - z0)
        j = 1 + (s.rnd.random() * 2 - 1) * P_.jit
        hj = (s.rnd.random() - 0.5) * P_.jit * 0.8
        for f in faces:
            f.normal_update()
        glow = P_.mat.startswith('glow_') or P_.mat.startswith('glass_')
        cosc = math.cos(math.radians(crease))
        fs = set(faces)
        nrm = {}
        for v in vs:
            v.normal_update()
        for f in faces:
            f.material_index = mi
            f.smooth = True
            for l in f.loops:
                if glow:
                    l[s.col] = (1, 1, 1, 1); continue
                v = l.vert
                n = f.normal if f.normal.dot(v.normal) < cosc else v.normal
                p = v.co
                t = ts[v] if ts and v in ts else (p.z - z0) / sp
                c = P_.c
                if P_.alt:
                    c = mix(c, P_.alt, P_.n * sstep(0.3, 0.72, nz(p, P_.f, s.seed % 97)))
                if P_.lo:
                    c = mix(P_.lo, c, sstep(0, 0.6, t + 0.25 * (nz(p, 1.4, 9) - 0.5)))
                if P_.hi:
                    c = mix(c, P_.hi, sstep(0.45, 1.0, t))
                if P_.up:
                    c = mix(c, P_.up, P_.upk * sstep(0.35, 0.85, n.z + 0.5 * (nz(p, 1.7, 5) - 0.5)))
                if P_.fn:
                    c = P_.fn(p, n, t, c)
                k = (P_.grad[0] + (P_.grad[1] - P_.grad[0]) * t) * j * (0.94 + 0.12 * nz(p, 2.3, 31))
                c = (c[0] * k * (1 + hj + 0.03 * n.z), c[1] * k, c[2] * k * (1 - hj - 0.03 * n.z))
                if P_.dirt:
                    d = P_.dirt * clamp(1 - p.z / 0.95) * (0.35 + 0.9 * nz(p, 1.9, 77))
                    c = mix(c, s.dirtcol, clamp(d, 0, 0.85))
                l[s.col] = (*c, 1.0)
        # sharp edges where the surface really turns
        for e in uniq(e for f in faces for e in f.edges):
            lf = [f for f in e.link_faces if f in fs]
            if len(lf) == 2 and lf[0].normal.dot(lf[1].normal) < cosc:
                s.sharp.append(e)
        return faces

    # ---- surfaces
    def surf(s, nu, nv, f, paint, cu=False, crease=48, out=None, uvm=None, swap=False, flip=False, thick=0.0, t=None, rim=None, uvo=None, ghost=False):
        """A grid surface f(u, v) -> point, u and v in 0..1. cu: closed in u. out: a local point it faces away from
        (default its middle), 'up', or None with flip. thick: a second skin that far behind, with rims (ghost: for the bake only)."""
        M = s.stack[-1]
        nuv = nu if cu else nu + 1
        pts = [[M @ Vector(f(i / nu, j / nv)) for i in range(nuv)] for j in range(nv + 1)]
        # uv: arc lengths
        cols = range(nuv)
        vl = [0.0]
        for j in range(nv):
            vl.append(vl[-1] + sum((pts[j + 1][i] - pts[j][i]).length for i in cols) / nuv)
        ul, ref = [0.0], 0.0
        rowlen = [sum((r[(i + 1) % nuv] - r[i]).length for i in range(nu)) for r in pts]
        jr = max(range(nv + 1), key=lambda j: rowlen[j])
        r = pts[jr]
        for i in range(nu):
            ul.append(ul[-1] + (r[(i + 1) % nuv] - r[i]).length)
        ou, ov = uvo if uvo else (s.rnd.random() * 7, s.rnd.random() * 7)
        def UV(i, j):
            a, b = ul[i] + ou, vl[j] + ov
            if uvm:
                a, b = uvm(i / nu, j / nv, ul[i], vl[j])
            return (b, a) if swap else (a, b)

        def skin(P3, rev):
            vs = []
            for row in P3:
                if (max((p - row[0]).length for p in row)) < 1e-5:
                    v = s.bm.verts.new(row[0]); vs.append([v] * nuv)
                else:
                    vs.append([s.bm.verts.new(p) for p in row])
            fs = []
            for j in range(nv):
                for i in range(nu):
                    i2 = (i + 1) % nuv
                    q = [(vs[j][i], (i, j)), (vs[j][i2], (i + 1, j)), (vs[j + 1][i2], (i + 1, j + 1)), (vs[j + 1][i], (i, j + 1))]
                    seen, q2 = set(), []
                    for v, k in q:
                        if v not in seen:
                            seen.add(v); q2.append((v, k))
                    if len(q2) < 3:
                        continue
                    if rev:
                        q2 = q2[::-1]
                    try:
                        fc = s.bm.faces.new([v for v, _ in q2])
                    except ValueError:
                        continue
                    for l, (_, k) in zip(fc.loops, q2):
                        l[s.uv].uv = UV(*k)
                    fs.append(fc)
            return vs, fs
        vs, fs = skin(pts, False)
        for fc in fs:
            fc.normal_update()
        if out == 'up':
            d = sum(fc.normal.z * fc.calc_area() for fc in fs)
        elif out == 'down':
            d = -sum(fc.normal.z * fc.calc_area() for fc in fs)
        elif out == 'keep':
            d = 1
        else:
            allp = [p for r in pts for p in r]
            o = M @ Vector(out) if out is not None else sum(allp, Vector()) / len(allp)
            d = sum(fc.normal.dot(fc.calc_center_median() - o) * fc.calc_area() for fc in fs)
        if (d < 0) != flip:
            for fc in fs:
                fc.normal_flip()
        ts = None
        if t:
            ts = {vs[j][i]: (j / nv if t == 'v' else i / nu) for j in range(nv + 1) for i in range(nuv)}
        if thick:
            for row in vs:
                for v in row:
                    v.normal_update()
            back = [[(vs[j][i].co - vs[j][i].normal * thick) for i in range(nuv)] for j in range(nv + 1)]
            bv, bf = skin(back, False)
            for fc in bf:
                fc.normal_update()
            if bf[len(bf) // 2].normal.dot(fs[len(fs) // 2].normal) > 0:
                for fc in bf:
                    fc.normal_flip()
            rims = []
            def strip(a, b):
                for k in range(len(a) - 1):
                    q = []
                    for v in (a[k], a[k + 1], b[k + 1], b[k]):
                        if v not in q:
                            q.append(v)
                    if len(q) < 3:
                        continue
                    try:
                        fc = s.bm.faces.new(q)
                    except ValueError:
                        continue
                    for l, uvv in zip(fc.loops, ((k * .2, 0), (k * .2 + .2, 0), (k * .2 + .2, thick), (k * .2, thick))):
                        l[s.uv].uv = uvv
                    fc.normal_update()
                    mid = (a[k].co + a[k + 1].co) / 2
                    cen = sum((v.co for row in vs for v in row), Vector()) / (len(vs) * nuv)
                    if fc.normal.dot(mid - cen) < 0:
                        fc.normal_flip()
                    rims.append(fc)
            wrap = (lambda r: r + [r[0]]) if cu else (lambda r: r)
            strip(wrap(vs[0]), wrap(bv[0])); strip(wrap(vs[-1]), wrap(bv[-1]))
            if not cu:
                strip([r[0] for r in vs], [r[0] for r in bv]); strip([r[-1] for r in vs], [r[-1] for r in bv])
            s.paint(bf, rim.but(grad=(0.6, 0.7)) if rim else paint.but(grad=(paint.grad[0] * 0.7, paint.grad[1] * 0.72), up=None), crease)
            s.paint(rims, rim or paint, crease)
            if ghost:
                for fc in bf + rims:
                    fc[s.noao] = 2
        s.paint(fs, paint, crease, ts)
        return vs, fs

    def ngon(s, pts, paint, out=None, uvd=None):
        """A flat cap. pts local, in order round the edge."""
        vs = [s.bm.verts.new(s.w(p)) for p in pts]
        try:
            f = s.bm.faces.new(vs)
        except ValueError:
            return []
        f.normal_update()
        if out is not None and f.normal.dot((s.stack[-1].to_3x3() @ Vector(out))) < 0:
            f.normal_flip()
        n = f.normal
        a = Vector((0, 0, 1)).cross(n) if abs(n.z) < 0.9 else Vector((1, 0, 0))
        a.normalize(); b = n.cross(a)
        if uvd is not None:
            a = (s.stack[-1].to_3x3() @ Vector(uvd)).normalized(); b = n.cross(a)
        for l in f.loops:
            l[s.uv].uv = (l.vert.co.dot(a), l.vert.co.dot(b))
        return s.paint([f], paint)

    # ---- sweeps
    @staticmethod
    def frames(path, up=None):
        n = len(path)
        T = []
        for i in range(n):
            a, b = path[max(0, i - 1)], path[min(n - 1, i + 1)]
            d = (b - a)
            T.append(d.normalized() if d.length > 1e-9 else Vector((0, 0, 1)))
        u = Vector(up) if up else (Vector((0, 0, 1)) if abs(T[0].z) < 0.92 else Vector((0, 1, 0)))
        out = []
        for t in T:
            x = u.cross(t)
            if x.length < 1e-6:
                x = Vector((1, 0, 0)).cross(t)
            x.normalize(); y = t.cross(x); y.normalize()
            out.append((x, y, t)); u = y
        return out

    def sweep(s, prof, path, paint, scale=None, up=None, caps=(True, True), crease=48, twist=0.0, cappaint=None, wob=0.0, t=None):
        """Sweep a closed profile [(x, y)] along a path. U runs along the path (the grain), V round it."""
        path = [Vector(p) for p in path]
        fr = s.frames(path, up)
        n, m = len(prof), len(path)
        def sc(j):
            if scale is None:
                return (1, 1)
            q = scale(j / (m - 1)) if callable(scale) else scale[j]
            return q if isinstance(q, (tuple, list)) else (q, q)
        def pt(i, j):
            x, y, t = fr[j]; k = sc(j)
            a = twist * j / (m - 1)
            px, py = prof[i % n][0] * k[0], prof[i % n][1] * k[1]
            if a:
                px, py = px * math.cos(a) - py * math.sin(a), px * math.sin(a) + py * math.cos(a)
            q = path[j] + x * px + y * py
            if wob:
                q = q + noise.noise_vector(q * 2.1 + Vector((s.seed % 50, 0, 0))) * wob
            return q
        vs, fs = s.surf(n, m - 1, lambda u, v: pt(round(u * n), round(v * (m - 1))), paint, cu=True, crease=crease, swap=True, t=t)
        for e, on in ((0, caps[0]), (m - 1, caps[1])):
            if on and max(sc(e)) > 0.02:
                ring = [pt(i, e) for i in range(n)]
                s.ngon(ring, cappaint or paint, out=-fr[0][2] if e == 0 else fr[-1][2])
        return vs, fs

    @staticmethod
    def rect(w, h, b):
        w, h = w / 2, h / 2
        b = min(b, w * 0.95, h * 0.95)
        if b <= 0:
            return [(-w, -h), (w, -h), (w, h), (-w, h)]
        return [(-w + b, -h), (w - b, -h), (w, -h + b), (w, h - b), (w - b, h), (-w + b, h), (-w, h - b), (-w, -h + b)]

    def beam(s, a, b, w, h, paint, bev=0.025, up=None, caps=(True, True), taper=1.0, sag=0.0, seg=1, wob=0.0, cappaint=None):
        """A squared timber from a to b: w across, h along `up`."""
        a, b = Vector(a), Vector(b)
        n = max(seg, 4 if sag else 1)
        path = [a.lerp(b, i / n) - Vector((0, 0, sag * 4 * (i / n) * (1 - i / n))) for i in range(n + 1)]
        return s.sweep(s.rect(w, h, bev), path, paint, scale=lambda t: 1 + (taper - 1) * t, up=up, caps=caps, wob=wob, cappaint=cappaint)

    def box(s, size, loc, paint, rz=0.0, rot=None, bev=0.03, axis=None, caps=(True, True), seg=1, wob=0.0, taper=1.0):
        """A chamfered block centred at loc; the grain runs along `axis` (default its longest side)."""
        axis = axis or 'xyz'[max(range(3), key=lambda i: size[i])]
        with s.at(loc, rz=rz, rot=rot):
            if axis == 'x':
                return s.beam((-size[0] / 2, 0, 0), (size[0] / 2, 0, 0), size[1], size[2], paint, bev, up=(0, 0, 1), caps=caps, seg=seg, wob=wob, taper=taper)
            if axis == 'y':
                return s.beam((0, -size[1] / 2, 0), (0, size[1] / 2, 0), size[0], size[2], paint, bev, up=(0, 0, 1), caps=caps, seg=seg, wob=wob, taper=taper)
            return s.beam((0, 0, -size[2] / 2), (0, 0, size[2] / 2), size[0], size[1], paint, bev, up=(0, 1, 0), caps=caps, seg=seg, wob=wob, taper=taper)

    def tube(s, path, r, paint, seg=8, caps=(True, True), up=None, crease=60, wob=0.0, cappaint=None, flat=1.0, twist=0.0, t=None):
        """A round limb; r: a radius, a list per point, or a function of 0..1."""
        prof = [(math.cos(tau * i / seg), math.sin(tau * i / seg) * flat) for i in range(seg)]
        m = len(path)
        rr = (lambda t: r(t)) if callable(r) else (lambda t: r[round(t * (m - 1))]) if isinstance(r, (list, tuple)) else (lambda t: r)
        return s.sweep(prof, path, paint, scale=rr, up=up, caps=caps, crease=crease, wob=wob, cappaint=cappaint, twist=twist, t=t)

    @staticmethod
    def arc(c, r, a0, a1, n, axis='z', rz=None):
        """Points on an arc about c in the plane across `axis` (degrees)."""
        out = []
        rx = r if rz is None else r
        ry = r if rz is None else rz
        for i in range(n + 1):
            a = math.radians(a0 + (a1 - a0) * i / n)
            u, v = math.cos(a) * rx, math.sin(a) * ry
            out.append(Vector(c) + Vector((u, v, 0) if axis == 'z' else (u, 0, v) if axis == 'y' else (0, u, v)))
        return out

    @staticmethod
    def curve(pts, n=8):
        """Catmull-Rom through pts, n steps each."""
        q = [Vector(p) for p in pts]
        q = [q[0] * 2 - q[1]] + q + [q[-1] * 2 - q[-2]]
        out = []
        for i in range(1, len(q) - 2):
            for k in range(n):
                t = k / n
                a, b, c, d = q[i - 1], q[i], q[i + 1], q[i + 2]
                out.append(0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
        out.append(q[-2])
        return out

    # ---- turned shapes
    def lathe(s, prof, paint, seg=24, loc=(0, 0, 0), mod=None, a0=0.0, a1=360.0, crease=48, out=None, squash=(1, 1), flip=False, thick=0.0, uvo=None, t=None):
        """Turn a profile [(r, z)] round z. mod(ang, r, z) -> (r, z) or (r, z, ang) shapes it."""
        full = abs(a1 - a0) >= 359.9
        n = len(prof) - 1
        def f(u, v):
            r, z = prof[round(v * n)]
            a = math.radians(a0 + (a1 - a0) * u)
            if mod:
                q = mod(a, r, z)
                r, z = q[0], q[1]
                if len(q) > 2:
                    a = q[2]
            return (loc[0] + math.cos(a) * r * squash[0], loc[1] + math.sin(a) * r * squash[1], loc[2] + z)
        if out is None:
            zm = sum(z for _, z in prof) / (n + 1)
            out = (loc[0], loc[1], loc[2] + zm)
        return s.surf(seg, n, f, paint, cu=full, crease=crease, out=out, flip=flip, thick=thick, uvo=uvo, t=t)

    def disc(s, r, loc, paint, seg=16, squash=(1, 1), out=(0, 0, 1), r2=None):
        return s.ngon([(loc[0] + math.cos(tau * i / seg) * r * squash[0], loc[1] + math.sin(tau * i / seg) * r * squash[1], loc[2]) for i in range(seg)], paint, out=out)

    def blob(s, r, loc, paint, scale=(1, 1, 1), sub=2, amp=0.12, freq=1.3, rot=None, flat=None, crease=70):
        res = bmesh.ops.create_icosphere(s.bm, subdivisions=sub, radius=1.0)
        vs = res['verts']
        off = Vector((s.rnd.random() * 90, s.rnd.random() * 90, 0))
        M = s.stack[-1] @ Matrix.Translation(loc) @ (Euler([math.radians(a) for a in rot]).to_matrix().to_4x4() if rot else Matrix.Identity(4))
        for v in vs:
            d = v.co.normalized()
            k = 1 + noise.noise(d * freq + off) * amp * 2
            q = Vector((d.x * k * r * scale[0], d.y * k * r * scale[1], d.z * k * r * scale[2]))
            if flat is not None and q.z < flat:
                q.z = flat
            v.co = M @ q
        fs = uniq(f for v in vs for f in v.link_faces)
        return s.paint(fs, paint, crease)

    def slab(s, pts, z0, z1, paint, bev=0.02, side=None, back=True):
        """An extruded flat shape (tags, boards, arrows): pts [(x, y)] counter-clockwise, chamfered on the top edge."""
        n = len(pts)
        cx, cy = sum(p[0] for p in pts) / n, sum(p[1] for p in pts) / n
        def ins(p, b):
            d = Vector((p[0] - cx, p[1] - cy)); L = d.length or 1
            return (p[0] - d.x / L * b, p[1] - d.y / L * b)
        rings = [[(p[0], p[1], z0) for p in pts], [(p[0], p[1], z1 - bev) for p in pts], [(*ins(p, bev), z1) for p in pts]]
        s.surf(n, 2, lambda u, v: rings[round(v * 2)][round(u * n) % n], side or paint, cu=True, crease=30)
        s.ngon(rings[2], paint, out=(0, 0, 1))
        if back:
            s.ngon(rings[0], side or paint, out=(0, 0, -1))

    def text(s, txt, size, depth, paint, align='CENTER', bold=0.0, res=1):
        """Block letters standing in the local x-z plane, facing -y, centred on the origin."""
        cu = bpy.data.curves.new('t', 'FONT')
        cu.body, cu.size, cu.extrude, cu.resolution_u, cu.offset = txt, size, depth / 2, res, bold
        cu.align_x, cu.align_y = align, 'CENTER'
        ob = bpy.data.objects.new('t', cu)
        bpy.context.scene.collection.objects.link(ob)
        me = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
        M = s.stack[-1] @ Matrix.Rotation(math.radians(90), 4, 'X')
        vs = [s.bm.verts.new(M @ v.co) for v in me.vertices]
        fs = []
        for p in me.polygons:
            if (Matrix.Rotation(math.radians(90), 3, 'X') @ p.normal).y > 0.9:
                continue                                    # nobody sees the back of a letter
            try:
                fc = s.bm.faces.new([vs[i] for i in p.vertices])
            except ValueError:
                continue
            for l in fc.loops:
                l[s.uv].uv = (l.vert.co.x + l.vert.co.y, l.vert.co.z)
            fs.append(fc)
        for v in vs:
            if not v.link_faces:
                s.bm.verts.remove(v)
        bpy.data.objects.remove(ob, do_unlink=True)
        return s.paint(fs, paint, 40)

    def tuft(s, x, y, z, paint, n=5, h=0.35, w=0.05, spread=0.1, lean=0.5):
        """Blades of grass."""
        for k in range(n):
            a = tau * k / n + s.rnd.random()
            bx, by = x + math.cos(a) * spread * s.rnd.random(), y + math.sin(a) * spread * s.rnd.random()
            hh, le = h * s.rnd.uniform(0.7, 1.2), lean * h * s.rnd.uniform(0.5, 1.1)
            dx, dy = math.cos(a) * le, math.sin(a) * le
            px, py = -math.sin(a) * w / 2, math.cos(a) * w / 2
            pts = [(bx - px, by - py, z), (bx + px, by + py, z), (bx + dx * .4 + px * .8, by + dy * .4 + py * .8, z + hh * .6), (bx + dx, by + dy, z + hh), (bx + dx * .4 - px * .8, by + dy * .4 - py * .8, z + hh * .6)]
            s.ngon(pts, paint, out=(math.cos(a + 3.14), math.sin(a + 3.14), 0.8))
            s.ngon(pts, paint, out=(math.cos(a), math.sin(a), -0.8))

    # ---- Sculta parts
    def sculta(s, file, paints, src=None, defs=None):
        """Evaluate tools/art/sculta/houses-b/<file>.sculta (once per run) and add its parts here. paints maps the
        script's part name (or its prefix before the first '_') to a paint; a part it does not name is left out."""
        key = (file, tuple(sorted((defs or {}).items())))
        if key not in _SC:
            tx = open(os.path.join(SCULTA, file + '.sculta'), encoding='utf8').read()
            for k, v in (defs or {}).items():
                tx = tx.replace('$' + k, str(v))
            tmp = tempfile.mkdtemp()
            sf, gf = os.path.join(tmp, 'a.sculta'), os.path.join(tmp, 'a.glb')
            open(sf, 'w', encoding='utf8').write(tx)
            exe = os.environ.get('SCULTA_EXE') or 'sculta'
            r = subprocess.run([exe, 'eval', '--scene', '--no-strict', '--out', gf, sf], capture_output=True, text=True, shell=os.name == 'nt')
            if not os.path.exists(gf):
                raise RuntimeError('sculta ' + file + ': ' + r.stdout[-1500:] + r.stderr[-1500:])
            before = set(bpy.data.objects)
            bpy.ops.import_scene.gltf(filepath=gf)
            bpy.context.view_layer.update()
            parts = []
            for o in set(bpy.data.objects) - before:
                if o.type == 'MESH':
                    me = o.data
                    mw = o.matrix_world
                    parts.append((o.name, [mw @ v.co for v in me.vertices], [list(p.vertices) for p in me.polygons]))
                bpy.data.objects.remove(o, do_unlink=True)
            _SC[key] = sorted(parts)
        for name, vs, fs in _SC[key]:
            base = name.split('.')[0]
            pt = paints.get(base) or paints.get(base.split('_')[0])
            if pt is None:
                continue
            # weld: glTF splits corners, paint needs the shared edges back
            weld, idx = {}, []
            for v in vs:
                k = (round(v.x, 4), round(v.y, 4), round(v.z, 4))
                if k not in weld:
                    weld[k] = s.bm.verts.new(s.w(v))
                idx.append(weld[k])
            out = []
            for f in fs:
                q = []
                for i in f:
                    if idx[i] not in q:
                        q.append(idx[i])
                if len(q) < 3:
                    continue
                try:
                    fc = s.bm.faces.new(q)
                except ValueError:
                    continue
                fc.normal_update()
                out.append(fc)
            # flat neighbours become one face again, so the normals and the paint are clean
            es = [e for e in uniq(e for f in out for e in f.edges) if len(e.link_faces) == 2 and e.link_faces[0].normal.dot(e.link_faces[1].normal) > 0.9998]
            if es:
                keep = uniq(v for f in out for v in f.verts)
                bmesh.ops.dissolve_edges(s.bm, edges=es, use_verts=False)
                out = uniq(f for v in keep if v.is_valid for f in v.link_faces)
            s.boxuv(out)
            s.paint(out, pt, 40)

    def boxuv(s, faces):
        R = s.stack[-1].to_3x3().inverted_safe()
        for f in faces:
            f.normal_update()
            n = R @ f.normal
            ax = max(range(3), key=lambda i: abs(n[i]))
            for l in f.loops:
                p = R @ l.vert.co
                l[s.uv].uv = (p.y, p.z) if ax == 0 else (p.x, p.z) if ax == 1 else (p.x, p.y)

    # ---- finish
    def bake_ao(s, rays=28, dist=1.7, strength=0.72, shadow=(0.52, 0.51, 0.66), ground=True):
        bm = s.bm
        bm.verts.ensure_lookup_table(); bm.faces.ensure_lookup_table()
        glow = {i for i, m in enumerate(s.mats) if m.startswith('glass_')}
        solid = [f for f in bm.faces if f.material_index not in glow and f[s.noao] != 1]
        vi = {v: i for i, v in enumerate(bm.verts)}
        tree = BVHTree.FromPolygons([v.co.copy() for v in bm.verts], [[vi[v] for v in f.verts] for f in solid])
        rr = random.Random(5)
        dirs = []
        for k in range(rays):
            z = 1 - (k + 0.5) / rays; r = math.sqrt(1 - z * z); a = k * 2.399963
            dirs.append(Vector((r * math.cos(a), r * math.sin(a), z)))
        light = Vector((0, 0, 1))
        cache = {}
        skip = {i for i, m in enumerate(s.mats) if m.startswith(('glow_', 'glass_'))}
        for f in bm.faces:
            f.normal_update()
        for v in bm.verts:
            v.normal_update()
        first = [bm.faces[i] for i in BAKE.get(s.name, ()) if i < len(bm.faces)]
        for f in uniq(first + list(bm.faces)):
            gl = f.material_index in skip
            for l in f.loops:
                c = l[s.col]
                if not gl:
                    n = l.vert.normal if l.vert.normal.dot(f.normal) > 0.55 else f.normal
                    key = (vi[l.vert], round(n.x, 1), round(n.y, 1), round(n.z, 1))
                    if key not in cache:
                        t1 = n.orthogonal().normalized(); t2 = n.cross(t1)
                        o = l.vert.co + n * 0.03 + (f.calc_center_median() - l.vert.co) * 0.04
                        hit, tot = 0.0, 0.0
                        for d in dirs:
                            w = d.z ** 0.5
                            q = (t1 * d.x + t2 * d.y + n * d.z)
                            tot += w
                            h = tree.ray_cast(o, q, dist)
                            if h[0] is not None:
                                hit += w * (1 - 0.6 * h[3] / dist)
                            elif ground and q.z < -0.05 and o.z / -q.z < dist * 1.5:
                                hit += w * 0.45
                        cache[key] = hit / tot
                    a = clamp(cache[key] * strength * 1.25)
                    k = [1 - a * (1 - shadow[i]) * 1.55 for i in range(3)]
                    # open edges catch light
                    e = 1 + 0.10 * clamp(0.22 - cache[key], 0, 0.22) / 0.22
                    c = [clamp(c[i] * max(0.12, k[i]) * e) for i in range(3)]
                l[s.col] = (lin(c[0]), lin(c[1]), lin(c[2]), 1.0)

    @contextlib.contextmanager
    def quiet(s):
        """Add hidden pieces without using up the model's dice: everything built after them keeps its colours and places."""
        st, had = s.rnd.getstate(), set(s.bm.faces)
        yield
        s.rnd.setstate(st)
        for f in s.bm.faces:
            if f not in had:
                f[s.noao] = 1

    def burn(s, n):
        """Roll the dice a removed piece used to roll (see quiet)."""
        for _ in range(n):
            s.rnd.random()

    @contextlib.contextmanager
    def ghost(s):
        """Pieces that shade their neighbours in the bake and are then thrown away."""
        had = set(s.bm.faces)
        yield
        for f in s.bm.faces:
            if f not in had:
                f[s.noao] = 2

    def resting(s, gap=0.05):
        """Undersides lying on the ground or on another part, and what is buried deeper than `gap`: neither the eye nor
        the shadow map needs them."""
        s.bm.normal_update(); tree = BVHTree.FromBMesh(s.bm); out = []
        big, seen = set(), set()                                                   # a large part's own underside is what casts its shadow
        for f0 in s.bm.faces:
            if f0 in seen:
                continue
            isl, stack = [], [f0]; seen.add(f0)
            while stack:
                f = stack.pop(); isl.append(f)
                for g in (g for e in f.edges for g in e.link_faces if g not in seen):
                    seen.add(g); stack.append(g)
            P3 = [v.co for f in isl for v in f.verts]
            if max(max(p[i] for p in P3) - min(p[i] for p in P3) for i in range(3)) > s.trim:
                big.update(isl)
        for f in s.bm.faces:
            if f in big:
                continue
            if all(v.co.z < -gap for v in f.verts):
                out.append(f); continue
            if f.normal.z > -0.9:
                continue
            c = f.calc_center_median()
            if all(v.co.z < 0.12 for v in f.verts) or all(tree.ray_cast(c.lerp(v.co, 0.8) + Vector((0, 0, -1e-3)), Vector((0, 0, -1)), gap)[0] is not None for v in f.verts):
                out.append(f)
        print(f'LIDS {s.name}: {sum(len(f.verts) - 2 for f in out)} triangles rest on something, dropped', flush=True)
        return out

    def open_ok(s, faces):
        if isinstance(faces, tuple):                                               # surf gives (rows of verts, faces)
            faces = faces[1]
        for f in faces or ():
            if f.is_valid:
                f[s.nolid] = 1

    def floor(s, w, y0, y1, x=0.0, z=0.09):
        """A floor nobody sees, facing down, for buildings put together from one-sided walls (see close_shells)."""
        with s.quiet():
            s.ngon([(x - w / 2, y0, z), (x + w / 2, y0, z), (x + w / 2, y1, z), (x - w / 2, y1, z)], P(s.mats[0], '#3a322a', dirt=0), out=(0, 0, -1))

    def close_shells(s, area=0.15, lift=0.07):
        """Give every open shell a downward underside, never seen but drawn into the shadow map: three.js casts shadows
        with back faces, so a cap or a cloth without one throws only its outline (tools/art/bld-shadow-check.mjs)."""
        bm, seen, n0 = s.bm, set(), len(s.bm.faces)
        bm.faces.index_update()
        todo = []
        for f0 in list(bm.faces):
            if f0 in seen:
                continue
            isl, stack = [], [f0]; seen.add(f0)
            while stack:
                f = stack.pop(); isl.append(f)
                for e in f.edges:
                    for g in e.link_faces:
                        if g not in seen:
                            seen.add(g); stack.append(g)
            nxt = {}
            for f in isl:
                for l in f.loops:
                    if len(l.edge.link_faces) == 1:
                        nxt.setdefault(l.link_loop_next.vert, []).append(l.vert)      # against the face's winding: the way a lid would run
            while nxt:
                st = next(iter(nxt)); loop, v = [], st
                while v in nxt:
                    loop.append(v); w = nxt[v].pop()
                    if not nxt[v]:
                        del nxt[v]
                    v = w
                    if v is st:
                        break
                if len(loop) < 3:
                    continue
                P3 = [q.co.copy() for q in loop]
                nr = Vector((0, 0, 0))
                for p, q in zip(P3, P3[1:] + P3[:1]):
                    nr += p.cross(q) * 0.5
                if isl[0][s.nolid] or nr.z > -area or s.mats[isl[0].material_index].startswith('glass_'):
                    continue
                todo.append((isl[0].material_index, P3, [v.co for v in uniq(v for f in isl for v in f.verts)], nr.normalized()))
        lids = []
        for mi, P3, body, nr in todo:
            foot = [p for p in P3 if p.z < 0.25]
            if len(foot) >= 3 and max(p.z for p in P3) > 0.6:                      # a vault: only its floor, never its open front (a wall stands in there)
                P3 = [Vector((p.x, p.y, lift)) for p in foot]; nr = Vector((0, 0, -1))
            i = 1                                                                  # drop the points an edge can do without
            while i < len(P3) and len(P3) > 5:
                p, q, r = P3[i - 1], P3[i], P3[(i + 1) % len(P3)]
                d = r - p
                if (q - p).cross(d).length < (0.09 if s.trim else 0.05) * d.length:
                    del P3[i]
                i += 1
            k = len(P3)
            c = sum(P3, Vector()) / k
            flat = max(abs((p - c).dot(nr)) for p in P3) < 0.03
            low = min(p.z for p in P3) < 0.2
            if min(p.z for p in P3) < lift:                                    # under the ground's skin it would shade nothing
                P3 = [Vector((p.x, p.y, max(p.z, lift))) for p in P3]; c.z = max(c.z, lift); flat = flat and nr.z < -0.98
            vs = [bm.verts.new(p) for p in P3]
            if flat:
                fs = [bm.faces.new(vs)]
            else:
                near = min(body, key=lambda q: (q.x - c.x) ** 2 + (q.y - c.y) ** 2)
                if low and not flat:
                    c.z = lift                                                     # a vault standing on the ground: the lid is its floor
                elif (near - c).length < 1.2:
                    c.z = min(c.z, near.z) - 0.05
                m = bm.verts.new(c)
                fs = [bm.faces.new((vs[i], vs[(i + 1) % k], m)) for i in range(k)]
            for f in fs:
                f.material_index = mi; f.smooth = True
                for l in f.loops:
                    l[s.col] = (0.06, 0.05, 0.05, 1.0)
            lids += fs
        # a lid is for the shadow map only: drop every piece the game camera (38 degrees up, any side) could see
        bm.normal_update(); tree = BVHTree.FromBMesh(bm); gone = []
        dirs = [Vector((math.cos(tau * a / 24) * math.cos(e), math.sin(tau * a / 24) * math.cos(e), math.sin(e))) for a in range(24) for e in (0.55, 0.67)]
        for f in lids:
            q = f.calc_center_median(); pts = [q] + [q.lerp(v.co, k) for v in f.verts for k in (0.5, 0.9)]
            if any(f.normal.dot(d) > 0.02 and tree.ray_cast(p + d * 0.01, d)[0] is None for d in dirs for p in pts):
                gone.append(f)
        if gone:
            print(f'LIDS {s.name}: {len(gone)} of {len(lids)} pieces could be seen, dropped ({sum(f.calc_area() for f in gone):.2f} m2)', flush=True)
            bmesh.ops.delete(bm, geom=gone, context='FACES')
        return len(todo)

    def finish(s, rays=28, ao=0.72):
        s.bm.edges.ensure_lookup_table()
        if ao:
            s.bake_ao(rays=rays, strength=ao)
        else:
            s.bake_ao(rays=1, strength=0)
        for e in s.sharp:
            if e.is_valid:
                e.smooth = False
        for f in s.bm.faces:
            if len(f.verts) > 4:
                pass
        turned = TURN.get(s.name, {}); s.bm.faces.index_update()
        for f, k in [(f, turned[f.index]) for f in s.bm.faces if f.index in turned]:
            L = list(f.loops); L = L[k:] + L[:k]; at = [(l[s.col].copy(), l[s.uv].uv.copy()) for l in L]; vs = [l.vert for l in L]
            sm, mi = f.smooth, f.material_index
            s.bm.faces.remove(f); g = s.bm.faces.new(vs); g.smooth, g.material_index = sm, mi
            for l, (c, u) in zip(g.loops, at):
                l[s.col] = c; l[s.uv].uv = u
        gone = [f for f in s.bm.faces if f[s.noao] == 2]
        if gone:
            bmesh.ops.delete(s.bm, geom=gone, context='FACES')
        spare = s.resting() if s.trim else []
        s.close_shells()
        if spare:
            bmesh.ops.delete(s.bm, geom=[f for f in spare if f.is_valid], context='FACES')
        me = bpy.data.meshes.new(s.name)
        s.bm.to_mesh(me); s.bm.free()
        for m in s.mats:
            q = material(m)
            if m in GLOWS:
                q.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = s.glow.get(m, GLOWS[m][1])
            me.materials.append(q)
        me.color_attributes.active_color = me.color_attributes['Col']
        me.color_attributes.render_color_index = 0
        ob = bpy.data.objects.new(s.name, me)
        bpy.context.scene.collection.objects.link(ob)
        bpy.context.view_layer.objects.active = ob
        ob.select_set(True)
        md = ob.modifiers.new('wn', 'WEIGHTED_NORMAL'); md.keep_sharp = True; md.weight = 100; md.mode = 'FACE_AREA'
        bpy.ops.object.modifier_apply(modifier='wn')
        return ob


_SC = {}
# Corners shared by flat neighbours take the shade of whichever face is baked first. These go first (by index), in this order,
# so the two warehouses keep the shading they were accepted with.
BAKE = {
    'bld_vane_warehouse': [13, 17, 19, 40, 46, 48, 49, 73, 82, 83, 84, 88, 136, 138, 163, 186, 199, 229, 622, 3691, 5, 6, 22, 24, 27, 33, 34, 68, 74, 89, 140, 158, 164, 170, 4, 8, 9, 56, 61, 66, 69, 78, 92, 110, 111, 147, 152, 47, 64, 80, 86, 112],
    'bld_vane_warehouse_b': [25, 31, 39, 40, 45, 47, 68, 73, 74, 78, 81, 82, 83, 86, 88, 136, 151, 157, 163, 191, 217, 223, 233, 1581, 6, 7, 22, 24, 42, 76, 89, 143, 158, 173, 184, 219, 225, 1, 9, 21, 62, 66, 69, 87, 92, 110, 111, 152, 154, 56, 65, 80, 138, 57],
}
WOBBLE = {'': 1797893447, 'bld_house_mosskin_b': 1797893583}              # the seeds the accepted models were made with


# The corner a many-sided face starts from decides how it is cut into triangles, and so how its shade runs: {face: corner}.
TURN = {
    'bld_vane_warehouse': {16: 1, 30: 2, 80: 2, 82: 1, 143: 3, 212: 1, 3383: 4, 3411: 4},
    'bld_vane_warehouse_b': {16: 1, 30: 2, 80: 2, 82: 1, 143: 3, 212: 1},
}


def uniq(xs):
    """Each thing once, in order. A Python set of mesh parts comes out in a different order every run, and the model with it."""
    return list(dict.fromkeys(xs))


def clear_scene():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for me in list(bpy.data.meshes):
        if me.users == 0:
            bpy.data.meshes.remove(me)


def export_glb(path):
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_vertex_color='ACTIVE',
                              export_all_vertex_colors=False, export_apply=False, export_yup=True, export_materials='EXPORT',
                              export_animations=False, export_texcoords=True, export_normals=True)
