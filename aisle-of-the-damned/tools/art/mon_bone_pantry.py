"""The two bosses of the Bone Pantry that used to be enlarged ghouls and skeletons.

boss_shelf_sentinel   The Shelf-Stable Sentinel: a skeleton that armoured itself with the stock. The cuirass is a tin
                      (WHOLE KNIGHT, in brine), its head is in a tin of BRAINS with the lid still on and the soul
                      burning inside, the shield is a stocked shelf bay and the mace is a price gun.
boss_gristle          Gristle: a butcher's shop that got up. Joints of different animals sewn together and tied with
                      twine, a rack of ribs with paper frills down the back, one arm a meat hook on a chain, the other
                      grown round a cleaver.

Both are drawn in real metres and written at 1 / m.shrink of that, because their rows in js/world.js scale them back up
(the row's scale is also their reach and their elbow room). Kit: monlib_d.py. Sculta parts: sculta/bosses/.
"""
import random
import monlib
import monlib_d
from monlib import *
from monlib_d import *
from monlib_d import _eul, _sm, fk
from mon_bosses_c import chain2
from mathutils.kdtree import KDTree

rad = math.radians
X = Vector((1, 0, 0)); Y = Vector((0, 1, 0)); Z = Vector((0, 0, 1))
BO, PW, FE, PA, CL, SK = 'srfw_bone', 'srfw_paint_worn', 'srfw_iron', 'srfw_paper', 'srfw_cloth', 'srfw_skin'
ME = 'srfw_meat'
SURF.setdefault(SK, (0.5, None, 0.3, 0.5, 0.0)); SURF.setdefault(ME, (0.35, None, 0.3, 0.45, 0.0))


# ------------------------------------------------------------------ helpers

def nz(p, f=1.0, s=0.0):
    return noise.noise(Vector((p.x * f + s, p.y * f - s * 1.3, p.z * f + s * 0.7)))


_tone = monlib_d.tone


def _tone2(d, col, p, n, occ, edge, mat, z01, wear=1.0, grime=1.0):
    """The kit's paint, and then the model's own last word on it (m.d['late'])."""
    c = _tone(d, col, p, n, occ, edge, mat, z01, wear, grime); f = d.get('late'); return f(c, tuple(col), p, n, occ, edge, z01) if f else c


monlib_d.tone = _tone2


def skin(m, parts, tris, voxel, disp=None, colf=None, mat=SK, ws=3, sm=6, cuts=None, region=None, iso=None):
    """Sculpted flesh or bone. parts() adds organic pieces with fuse='x'; they are melted into one skin, pushed in and out
    by disp(p, n) metres while it is still dense, cut down to tris and painted by colf(p, n, base colour). cuts: planes
    (point, normal, centre, radius) sliced through it; region(p, n, colour) -> (surface, colour) says which cut of meat a
    face belongs to; iso(p) = 0 is a line cut clean through the faces, so that a border between two regions is a curve and
    not a saw blade. Returns (piece, BVH), the BVH to lay seams, twine and stamps on."""
    i0 = len(m.pieces); parts(); ps = m.pieces[i0:]; del m.pieces[i0:]
    vs, fs, own = [], [], []
    for i, pc in enumerate(ps):
        o = len(vs); vs += pc['v']
        for f in pc['f']:
            fs.append([k + o for k in f]); own.append(i)
    near = BVHTree.FromPolygons([tuple(v) for v in vs], fs)

    def mesh_of(v, f, mods):
        me = bpy.data.meshes.new('sk'); me.from_pydata([tuple(x) for x in v], [], f); me.update()
        ob = bpy.data.objects.new('sk', me); bpy.context.scene.collection.objects.link(ob); mods(ob)
        r = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        out = ([x.co.copy() for x in r.vertices], [list(p.vertices) for p in r.polygons], [x.normal.copy() for x in r.vertices])
        bpy.data.objects.remove(ob); bpy.data.meshes.remove(me); bpy.data.meshes.remove(r); return out

    def melt(ob):
        r = ob.modifiers.new('r', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = voxel; r.adaptivity = 0
        s = ob.modifiers.new('s', 'SMOOTH'); s.factor = 0.8; s.iterations = sm
    v, f, n = mesh_of(vs, fs, melt)
    if disp:
        v = [p + q * disp(p, q) for p, q in zip(v, n)]

    def thin(ob):
        d = ob.modifiers.new('d', 'DECIMATE'); d.ratio = min(1.0, tris / max(1, sum(len(x) - 2 for x in f))); ob.modifiers.new('t', 'TRIANGULATE')
    hv, hf, hn = mesh_of(v, f, lambda ob: None)
    dense = BVHTree.FromPolygons([tuple(p) for p in hv], hf)
    v, f, _ = mesh_of(v, f, thin)
    if cuts:                                                               # clean edges where two cuts of meat meet
        bm = bmesh.new(); vv = [bm.verts.new(p) for p in v]
        for t in f:
            bm.faces.new([vv[i] for i in t])
        for co, no, c, r in cuts:
            fs_ = [x for x in bm.faces if (x.calc_center_median() - V(c)).length < r]
            bmesh.ops.bisect_plane(bm, geom=list({*fs_, *(e for x in fs_ for e in x.edges), *(q for x in fs_ for q in x.verts)}), dist=0.012, plane_co=V(co), plane_no=V(no))
        bmesh.ops.triangulate(bm, faces=bm.faces[:]); bm.verts.index_update()
        v = [x.co.copy() for x in bm.verts]; f = [[x.index for x in t.verts] for t in bm.faces]; bm.free()
    if iso:
        g = [iso(p) for p in v]; mid = {}; f2 = []

        def at0(a, b):
            k = (min(a, b), max(a, b))
            if k not in mid:
                p, q = (v[k[0]], v[k[1]]); u = min(0.94, max(0.06, g[k[0]] / (g[k[0]] - g[k[1]]))); mid[k] = len(v); v.append(p.lerp(q, u)); g.append(0.0)
            return mid[k]
        for t in f:
            sg = [g[i] > 0 for i in t]
            if len(set(sg)) == 1 or max(abs(g[i]) for i in t) > 6:
                f2.append(t); continue
            o = next(i for i in range(3) if sg.count(sg[i]) == 1); a, b, c = t[o], t[(o + 1) % 3], t[(o + 2) % 3]; ab, ca = at0(a, b), at0(a, c); f2 += [[a, ab, ca], [ab, b, c], [ab, c, ca]]
        f = f2
    wts, nrm, own_ = [], [], []
    for p in v:
        _, _, i, _ = near.find_nearest(p); pc = ps[own[i]]; own_.append(pc); wts.append({pc['bone']: 1.0})
        q, _, i, _ = dense.find_nearest(p); a = Vector((0, 0, 0))
        for k in hf[i]:
            a += hn[k] / ((hv[k] - q).length + 1e-5)
        nrm.append(a.normalized() if a.length > 1e-9 else Z.copy())
    nb = [set() for _ in v]
    for t in f:
        for i in range(3):
            nb[t[i]].add(t[i - 1]); nb[t[i - 1]].add(t[i])
    for _ in range(ws):
        w2 = []
        for i, w in enumerate(wts):
            acc = {b: x * 2 for b, x in w.items()}
            for j in nb[i]:
                for b, x in wts[j].items():
                    acc[b] = acc.get(b, 0) + x
            top = sorted(acc.items(), key=lambda kv: -kv[1])[:4]; tot = sum(x for _, x in top); w2.append({b: x / tot for b, x in top})
        wts = w2
    parts_ = {}                                                            # region(middle of a face, its normal, colour) -> (surface, colour)
    for t in f:
        c = (v[t[0]] + v[t[1]] + v[t[2]]) / 3; i = near.find_nearest(c)[2]; base = ps[own[i]]['col']
        parts_.setdefault(region(c, nrm[t[0]], base) if region else (mat, None), []).append(t)
    for (mt, cl), ts in parts_.items():
        ix = {}; vs_ = []
        for t in ts:
            for i in t:
                if i not in ix:
                    ix[i] = len(vs_); vs_.append(i)
        cols = [list(colf(v[i], nrm[i], cl or own_[i]['col'])) if colf else list(cl or own_[i]['col']) for i in vs_]
        pc = push(m, [v[i] for i in vs_], [[ix[i] for i in t] for t in ts], ps[0]['col'], ps[0]['bone'], mt, 180, w=[wts[i] for i in vs_]); pc['vc'] = cols; pc['vn'] = [nrm[i] for i in vs_]
    return pc, dense


# one material for every light on a model: its vertex paint is the light (js/models.js, litByPaint)
monlib.GLOW_PEAK['glowv'] = 1.6; monlib.GLOW_BASE['glowv'] = 1.0
WHITE_ = (1.0, 1.0, 1.0)


def lit(pc, colf):
    """Turn a ready piece into light: colf(point) or one colour is what it shines."""
    f = colf if callable(colf) else (lambda p: colf)
    if pc.get('fc'):                                                       # painted by face (letters): give each its own corners
        vs, fs, vc = [], [], []
        for q, c in zip(pc['f'], pc['fc']):
            fs.append(list(range(len(vs), len(vs) + len(q)))); vs += [pc['v'][i] for i in q]; vc += [list(f(pc['v'][i])) for i in q]
        pc['v'], pc['f'] = vs, fs; pc.pop('fc'); pc['vc'] = vc
    else:
        pc['vc'] = [list(f(p)) for p in pc['v']]
    pc.pop('e', None); pc['mat'] = 'glowv'; pc['col'] = WHITE_; pc['tint'] = 0.0
    return pc


def ramp(stops, u):
    """Colour along [(position, colour)]."""
    for (a, ca), (b, cb) in zip(stops, stops[1:]):
        if u <= b:
            return mix(ca, cb, max(0.0, min(1.0, (u - a) / (b - a))))
    return stops[-1][1]


def spill(pcs, c, r, col, k=0.6):
    """Light of colour col falling on painted pieces from c, out to r metres."""
    c = V(c)
    for pc in pcs:
        fc = pc.get('fc') or [None] * len(pc['f']); out = []
        for q, base in zip(pc['f'], fc):
            g = sum((pc['v'][i] for i in q), Vector()) / len(q); a = k * (1 - _sm(0.15 * r, r, (g - c).length)); out.append(mix(base or pc['col'], col, a))
        pc['fc'] = out


DRY = C('#2c0509'); OLD = C('#4e0a10'); WET = C('#93121a'); LIP = C('#33060a'); SOAK = C('#7c1a1c')


def paint_mesh(m, vs, fs, vc, bone, mat, fn, w=None):
    """A decal with a colour per corner point: vs in the decal's (x, z), fn((x, 0, z)) lays it on the thing."""
    pc = push(m, [V(fn(Vector((x, 0, z)))) for x, z in vs], fs, vc[0], bone, mat, 180, None, None, [w(x, z) for x, z in vs] if w else None, wear=0, grime=0.25); pc['vc'] = [list(c) for c in vc]
    return pc


def splat(m, fn, c, r, seed, bone, mat, n=22, sq=1.0, w=None, lobes=0.16):
    """A dried splash: rounded lobes, thin in the middle, a dark ring where it dried last."""
    rr = random.Random(seed); ph = [rr.uniform(0, 6.28) for _ in range(4)]; vs = [c]; vc = [OLD]; fs = []
    ed = [1 + lobes * (math.sin(2 * a + ph[0]) + 0.8 * math.sin(3 * a + ph[1]) + 0.55 * math.sin(5 * a + ph[2])) for a in [math.tau * k / n for k in range(n)]]
    for j, (q, cl) in enumerate(((0.42, mix(OLD, SOAK, 0.5)), (0.84, SOAK), (1.0, LIP))):
        for k in range(n):
            a = math.tau * k / n; e = 1 + (ed[k] - 1) * (0.4 if j == 0 else 1); vs.append((c[0] + r * q * e * math.cos(a), c[1] + r * q * e * sq * math.sin(a))); vc.append(cl)
    for k in range(n):
        k2 = (k + 1) % n; fs.append([0, 1 + k, 1 + k2])
        for j in (0, 1):
            fs.append([1 + j * n + k, 1 + (j + 1) * n + k, 1 + (j + 1) * n + k2, 1 + j * n + k2])
    return paint_mesh(m, vs, fs, vc, bone, mat, fn, w)


def run_(m, fn, x, z0, z1, wd, bone, mat, w=None):
    """A run of it from z0 down to z1, with the drop it stopped at."""
    L = z0 - z1; vs, vc, fs = [], [], []
    for u, k, cl in ((0, 1.5, OLD), (0.2, 0.75, OLD), (0.62, 0.55, WET), (0.8, 0.95, WET), (0.93, 1.0, WET), (1.0, 0.45, LIP)):
        for s in (-1, 1):
            vs.append((x + s * wd * k / 2 + 0.12 * wd * math.sin(9 * u), z0 - L * u)); vc.append(cl)
    for i in range(5):
        fs.append([2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1])
    return paint_mesh(m, vs, fs, vc, bone, mat, fn, w)


def cord(m, pts, r, col, bone, mat, n=4, closed=False, w=None):
    """One unbroken cord through pts, sharing its rings, so a rope costs half of what a row of sticks does."""
    pts = [V(p) for p in pts]; N = len(pts); vs, fs, wl = [], [], []; up = None
    for i, p in enumerate(pts):
        t = (pts[(i + 1) % N] - pts[i - 1]) if closed else pts[min(i + 1, N - 1)] - pts[max(i - 1, 0)]
        t = t.normalized() if t.length > 1e-7 else Z; up = (up - t * up.dot(t)).normalized() if up is not None and (up - t * up.dot(t)).length > 1e-4 else t.orthogonal().normalized(); s = t.cross(up)
        q = r[i] if isinstance(r, (list, tuple)) else r
        for k in range(n):
            a = math.tau * k / n; vs.append(p + (up * math.cos(a) + s * math.sin(a)) * q)
            if w:
                wl.append({w(p): 1.0})
    for i in range(N if closed else N - 1):
        j = (i + 1) % N; o = 0
        if closed and j == 0:                                              # the frame may have turned on the way round: join to the nearest corner
            o = min(range(n), key=lambda q: (vs[i * n] - vs[q]).length)
        for k in range(n):
            fs.append([i * n + k, i * n + (k + 1) % n, j * n + (k + 1 + o) % n, j * n + (k + o) % n])
    if not closed:
        fs += [list(range(n))[::-1], [(N - 1) * n + k for k in range(n)]]
    return push(m, vs, fs, col, bone, mat, 180, None, None, wl or None)


def tin(m, c, ax, r, h, lab, bone, n=12, band=None, steel=C('#79736a'), x=(1, 0, 0), lid=True, sq=1.0, rim=C('#c8c3b6')):
    """A tin with its label on: c is the middle of its bottom, ax points at the lid. Dull tin, its rims worn bright."""
    dk = dark(steel, 0.5)
    prof = [(0, 0.03 * r), (r * 0.86, 0.03 * r), (r, 0), (r, 0.07 * h), (r * 0.94, 0.1 * h), (r * 0.94, 0.34 * h), (r * 0.94, 0.62 * h), (r * 0.94, 0.89 * h), (r, 0.92 * h), (r, h)]
    cols = [dk, steel, mix(steel, rim, 0.4), steel, lab, band or lab, lab, steel, rim]
    if lid:
        prof += [(r * 0.86, h), (r * 0.84, h - 0.09 * r), (r * 0.55, h - 0.09 * r), (r * 0.5, h - 0.05 * r), (0, h - 0.05 * r)]; cols += [rim, dk, steel, dk, steel]
    return rings(m, c, ax, prof, cols, steel, bone, n=n, mat=PW, x=x, sq=sq, thr=35, cap=False)


def ringpull(m, f, s, bone, col=C('#c9ced2')):
    """Lies in the plane of f, facing local -y, its rivet at the origin."""
    m.torus(f.p(0, -0.05 * s, 0.17 * s), 0.13 * s, 0.032 * s, col, bone, rot=f.r((80, 0, 0)), n=10, m=4, mat=FE)
    rbox(m, f.p(0, -0.025 * s, 0), (0.12 * s, 0.05 * s, 0.14 * s), col, bone, rot=f.R, bevel=0.012 * s, mat=FE)


def _behind(vs, fs, k):
    """Does the next face lie in front of this one? (its first corner against the plane of this)"""
    a, b = fs[k], fs[k + 1]; n = (vs[a[1]] - vs[a[0]]).cross(vs[a[2]] - vs[a[0]]); return n.dot(sum((vs[i] for i in b), Vector()) / len(b) - sum((vs[i] for i in a), Vector()) / len(a))


def grid(m, pt, nu, nv, col, bone, mat, th, keep=lambda i, j: True, colf=None, wrap=False, inner=None, w=None, thr=50):
    """A sheet of thickness th from pt(i, j, off) with cells left out: rims are closed, inner is the colour behind."""
    ix, vs, fs, fc, ed, wl = {}, [], [], [], [], []

    def at(i, j, s):
        k = (i % nu if wrap else i, j, s)
        if k not in ix:
            ix[k] = len(vs); vs.append(V(pt(k[0], j, -th * s)))
            if w:
                wl.append(w(k[0], j))
        return ix[k]
    has = lambda i, j: 0 <= j < nv and (wrap or 0 <= i < nu) and keep(i % nu if wrap else i, j)
    for i in range(nu):
        for j in range(nv):
            if not has(i, j):
                continue
            q = [at(i, j, 0), at(i + 1, j, 0), at(i + 1, j + 1, 0), at(i, j + 1, 0)]; r = [at(i, j, 1), at(i + 1, j, 1), at(i + 1, j + 1, 1), at(i, j + 1, 1)]
            fs += [q, r[::-1]]; fc += [colf(i, j) if colf else None, inner or dark(col, 0.4)]; ed += [False, False]
            for (di, dj), (a, b) in {(0, -1): (0, 1), (1, 0): (1, 2), (0, 1): (2, 3), (-1, 0): (3, 0)}.items():
                if not has(i + di, j + dj):
                    fs.append([q[b], q[a], r[a], r[b]]); fc.append(None); ed.append(True)
    if sum(_behind(vs, fs, k) for k in range(len(fs)) if fc[k] is not None and k + 1 < len(fs)) > 0:      # the thickness side must be behind
        fs = [x[::-1] for x in fs]
    return push(m, vs, fs, col, bone, mat, thr, ed, fc, wl if w else None)


def longbone(m, a, b, r, col, bone, knob=1.7, n=7):
    """A bone with a waist and two-lobed ends."""
    a, b = V(a), V(b); d = (b - a).normalized(); s = d.orthogonal().normalized()
    s = V((1, 0, 0)) if abs(d.x) < 0.8 else s
    m.tube([a, a.lerp(b, 0.16), a.lerp(b, 0.5), a.lerp(b, 0.84), b], [r * 1.5, r * 1.1, r * 0.85, r * 1.1, r * 1.5], col, bone, fuse=None, mat=BO, n=n, sub=2)
    for e in (a, b):
        for k in (1, -1):
            m.ball(e + s * r * 0.75 * k, r * knob * 0.72, col, bone, mat=BO, sub=1)


def grip(m, f, s, r, bone, col, side=1, wrist=0.2):
    """A bony fist closed round a bar along f's z. The forearm comes in along f's y: the back of the hand lies along the
    outside of the bar (+x * side), four fingers go round the front of it and the thumb closes over them."""
    o = side * (r + 0.05 * s); m.ball(f.p(0.4 * o, wrist, 0), (0.115 * s, 0.10 * s, 0.13 * s), col, bone, mat=BO, sub=2)
    vs = lambda y, x0, x1, z: [f.p(x, y, q) for x, q in ((x0, -z), (x1, -z), (x1, z), (x0, z))]
    q = vs(wrist, -0.1 * o, 0.9 * o, 0.10 * s) + vs(0.03, 0.55 * o, 1.35 * o, 0.19 * s) + vs(-r - 0.03 * s, 0.5 * o, 1.25 * o, 0.2 * s)
    push(m, q, [x if side > 0 else x[::-1] for x in ([4 * i + k, 4 * i + (k + 1) % 4, 4 * i + 4 + (k + 1) % 4, 4 * i + 4 + k] for i in (0, 1) for k in range(4))] + [([8, 9, 10, 11] if side > 0 else [11, 10, 9, 8])], col, bone, BO, 60)
    for k in range(4):
        z = (-0.15 + 0.1 * k) * s; R_ = r + 0.05 * s
        pts = [f.p(side * R_ * math.cos(rad(a)) * q_, R_ * math.sin(rad(a)) * q_, z) for a, q_ in ((-38, 1.12), (-88, 1.06), (-150, 1.05), (-215, 1.0))]
        m.tube(pts, [0.062 * s, 0.056 * s, 0.05 * s, 0.032 * s], col, bone, fuse=None, mat=BO, n=5, sub=1); m.ball(pts[0], 0.066 * s, col, bone, mat=BO, sub=1); m.ball(pts[1], 0.06 * s, col, bone, mat=BO, sub=1)
    m.tube([f.p(0.2 * o, wrist * 0.8, 0.12 * s), f.p(-0.9 * o, r * 0.8, 0.23 * s), f.p(-0.95 * o, -r * 0.9, 0.235 * s), f.p(0.1 * o, -r - 0.10 * s, 0.2 * s)], [0.06 * s, 0.056 * s, 0.05 * s, 0.034 * s], col, bone, fuse=None, mat=BO, n=5, sub=2)


def steps(m, stride, lift, duty, dur, toe=0.4, roll=34, tilt=16):
    """Feet of a heavy run: planted for `duty` of the cycle, rolling off the toes, then swung through. Left and right half
    a cycle apart. Prints the speed at which a planted foot stands still (STRIDE in js/monanim.js)."""
    h = 0.26

    def lean(a):                                                           # pitch the foot by a degrees with its toes kept where they are
        s, c = math.sin(rad(a)), math.cos(rad(a)); return Vector((0, -toe - (-toe * c + h * s), -h - (-toe * s - h * c)))

    def foot(ph):
        def mv(c, t):
            if c != 'move':
                return None
            u = (t + ph) % 1.0; off0 = V((0, stride, 0)) + lean(roll)
            if u < duty:
                k = u / duty; a = roll * _sm(0.55, 1.0, k) - tilt * (1 - _sm(0.0, 0.14, k))
                return V((0, -stride + 2 * stride * k, 0)) + (lean(a) if a > 0 else V((0, 0, 0.04 * -a / tilt))), (a, 0, 0)
            k = (u - duty) / (1 - duty); e = ease(k); end = V((0, -stride, 0.04))
            return off0.lerp(end, e) + V((0, 0, lift * math.sin(math.pi * k ** 0.9))), (roll + (-tilt - roll) * _sm(0.1, 0.85, k), 0, 0)
        return mv
    for k_, q in m.d['post']:
        q['move'] = foot(0.0 if q['a'].endswith('L') else 0.5)
    print('MON stride %s %.2f m/s' % (m.name, 2 * stride / (duty * dur)))


def shrink_glb(path, k):
    """Divide a finished GLB by k: vertices, joints, bind matrices and the moves of its clips."""
    data = open(path, 'rb').read(); jl = struct.unpack_from('<I', data, 12)[0]; js = json.loads(data[20:20 + jl]); b = bytearray(data[28 + jl:])
    done = set()

    def scale(ai, comps, n):
        if ai in done:
            return
        done.add(ai); a = js['accessors'][ai]; bv = js['bufferViews'][a['bufferView']]; o = bv.get('byteOffset', 0) + a.get('byteOffset', 0); st = bv.get('byteStride') or n * 4
        assert a['componentType'] == 5126
        for i in range(a['count']):
            for c in comps:
                q = o + i * st + c * 4; struct.pack_into('<f', b, q, struct.unpack_from('<f', b, q)[0] / k)
        for e in ('min', 'max'):
            if e in a:
                a[e] = [x / k if c in comps else x for c, x in enumerate(a[e])]
    for me in js['meshes']:
        for p in me['primitives']:
            scale(p['attributes']['POSITION'], (0, 1, 2), 3)
    for s in js.get('skins', []):
        scale(s['inverseBindMatrices'], (12, 13, 14), 16)
    for a in js.get('animations', []):
        for c in a['channels']:
            if c['target']['path'] == 'translation':
                scale(a['samplers'][c['sampler']]['output'], (0, 1, 2), 3)
    for n in js['nodes']:
        if 'translation' in n:
            n['translation'] = [x / k for x in n['translation']]
    jb = json.dumps(js, separators=(',', ':')).encode(); jb += b' ' * (-len(jb) % 4)
    open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(jb) + len(b)) + struct.pack('<II', len(jb), 0x4E4F534A) + jb + struct.pack('<II', len(b), 0x004E4942) + bytes(b))


_prev_build = monlib.build


def _build(m, out_dir=OUT, keep_scene=False):
    st = _prev_build(m, out_dir, keep_scene)
    if out_dir and getattr(m, 'shrink', None):
        shrink_glb(os.path.join(out_dir, m.name + '.glb'), m.shrink)
    return st


monlib.build = _build


# ------------------------------------------------------------------ boss_shelf_sentinel

@model('boss_shelf_sentinel', tris=27500, size=4.2)
def boss_shelf_sentinel(m):
    BN = C('#e6d6ac'); BNL = C('#f8edcb'); BND = C('#8a6f4c'); STL = C('#79736a'); STLD = C('#4b4640'); STLR = C('#cbc6b9'); IRON = C('#38353a'); RUST_ = C('#6e3a1c'); INK = C('#1d1a22')
    RED = C('#c8281f'); REDD = C('#7e1a1c'); CREAM = C('#f0e4c4'); YEL = C('#f0b41c'); GRN = C('#4d9a3e'); TEAL = C('#2a8f98'); ORG = C('#e8741c'); PURP = C('#7a4a9c'); SOCK = C('#15121c')
    # who may shout: the BRAINS tin, the price gun and the shield's header. The rest of him has been on the shelf for years
    OLDR = C('#8e2f27'); OLDC = C('#b7a681'); OLDY = C('#a97c24'); OLDG = C('#4d7a45'); CLIP = C('#6b2420'); BRK = C('#a8966f'); TAGC = C('#a4946f')
    SOUL = C('#3fd8ff'); HOT = C('#ff5a24')
    BURN = [(0.0, C('#f6ffff')), (0.24, C('#d8fbff')), (0.44, C('#4fdcff')), (0.68, C('#1590f2')), (0.9, C('#1c3cc4')), (1.1, C('#141f86'))]        # white at the root, deep blue at the tip
    d_style(m, {'matte': BO, 'satin': FE}, low=0.35, ao=0.42)
    m.shrink = 1.5
    rnd = random.Random(4); FOOT = C('#453e36'); TIN = {tuple(c) for c in (STL, STLD, FOOT)}

    def late(c, col, p, n, occ, edge, z01):                                # bare tin: rust in whatever faces down or is hidden, and a worn bright edge
        if col not in TIN:
            return c
        r = _sm(0.18, 0.62, 0.8 * occ + 0.34 * nz(p, 3.1, 8) + 0.22 * nz(p, 9, 2) + 0.30 * _sm(0.2, -0.7, n.z) + 0.30 * _sm(0.28, 0.0, z01)); k = mix(c, [x * (0.55 + 0.6 * max(0, n.z)) for x in RUST_], 0.72 * r)
        k = [x * (0.62 + 0.38 * _sm(0.0, 0.3, z01)) for x in k]
        return mix(k, STLR, (0.14 if col == tuple(FOOT) else 0.55) * (1 - 0.8 * r)) if edge else k
    m.d['late'] = late

    # ---- bones
    SH = {1: V((0.96, 0.0, 2.62)), -1: V((-0.96, 0.0, 2.62))}; EL = {1: V((1.52, 0.18, 2.0)), -1: V((-1.56, 0.26, 2.0))}; HA = {1: V((1.36, -0.72, 1.72)), -1: V((-1.44, -0.62, 1.78))}
    HF = Fr((0, -0.38, 3.19), (-13, 0, 0)); TF = Fr((0, 0.12, 1.74), (5, 0, 0)); WR = {s: HA[s] - (HA[s] - EL[s]).normalized() * 0.2 for s in HA}; MF = Fr(HA[-1], (14, -13, 6)); SF = Fr((1.36, -1.04, 1.66), (-5, 0, 16))
    m.bone('body', (0, 0.12, 1.5)); m.bone('chest', (0, 0.12, 1.86), 'body'); m.bone('heart', TF.p(-0.16, -0.12, 0.74), 'chest'); m.bone('back', (0, 0.66, 2.5), 'chest')
    m.bone('head', (0, -0.02, 2.86), 'chest'); m.bone('jaw', HF.p(0, -0.05, -0.18), 'head'); m.bone('eyes', HF.p(0, -0.36, 0.0), 'head'); m.bone('lid', HF.p(0, 0.45, 0.74), 'head')
    [m.bone('fl%d' % k, HF.p(0, 0, 0.58), 'head') for k in range(4)]
    for s, L in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + L, SH[s], 'chest'); m.bone('fore' + L, EL[s], 'arm' + L); m.bone('hand' + L, WR[s], 'fore' + L)
        m.bone('leg' + L, (0.35 * s, 0.12, 1.46), 'body'); m.bone('shin' + L, (0.62 * s, -0.14, 0.9), 'leg' + L); m.bone('foot' + L, (0.67 * s, 0.1, 0.3), 'shin' + L)
        plant_ik(m, 'leg' + L, 'shin' + L, 'foot' + L)
    m.bone('mace', HA[-1], 'handR'); m.bone('shield', SF.p(0, 0.1, 0.05), 'handL')

    # ---- the skull, sculpted
    eye = {s: HF.p(0.185 * s, -0.40, 0.02) for s in (1, -1)}; nose = HF.p(0, -0.52, -0.13)

    def skull():
        h = 'head'
        m.ell(HF.p(0, 0.02, 0.1), (0.44, 0.47, 0.4), BN, h, rot=HF.R, fuse='x', sub=3); m.ell(HF.p(0, -0.3, -0.2), (0.25, 0.22, 0.17), BN, h, rot=HF.R, fuse='x')
        for s in (1, -1):
            m.cap(HF.p(0.05 * s, -0.47, 0.13), HF.p(0.37 * s, -0.28, 0.24), 0.085, 0.075, BN, h, fuse='x')
            m.cap(HF.p(0.23 * s, -0.38, -0.17), HF.p(0.42 * s, -0.08, -0.12), 0.085, 0.07, BN, h, fuse='x')

    def carve(p, n):
        d = 0.012 * nz(p, 5, 2)
        for s in (1, -1):
            q = HF.R.inverted() @ (p - eye[s]); d -= 0.17 * (1 - _sm(0.08, 0.165, math.sqrt(q.x ** 2 + (q.z + 0.12 * q.x * -s) ** 2 * 1.25 + q.y ** 2 * 0.25)))
        q = HF.R.inverted() @ (p - nose); d -= 0.09 * (1 - _sm(0.03, 0.09, math.sqrt((q.x * (1.4 + 4 * max(0, q.z + 0.03))) ** 2 + q.z ** 2 * 0.8 + q.y ** 2 * 0.2)))
        return d

    def bonecol(p, n, c):
        k = max(1 - _sm(0.10, 0.19, (p - eye[s]).length) for s in (1, -1)); k = max(k, 1 - _sm(0.05, 0.1, (p - nose).length))
        g = max((1 - _sm(0.07, 0.30, (p - eye[s] - HF.d(0, -0.02, 0)).length)) * (0.35 + 0.65 * max(0, HF.d(0, -0.5, 0).dot(n) * 2 * 0.5 + 0.5)) for s in (1, -1))      # what burns in there lights the bone round it
        return mix(mix(mix(mix(BND, BN, 0.55 + 0.6 * nz(p, 3.4, 5) + 0.2), BNL, max(0, n.z) * 0.4), SOCK, min(1, k * 1.15)), C('#2cc4f0'), 0.62 * g)
    skin(m, skull, 2100, 0.021, carve, bonecol, BO)
    for s in (1, -1):
        ax = HF.d(-0.10 * s, -1, -0.10).normalized(); R_ = 0.096; c = eye[s] + HF.d(0, 0.075, 0)              # a hard little pupil, a dark ring, then the burn
        pc = m.lathe([(R_ * math.sin(rad(a)), R_ * math.cos(rad(a))) for a in (0, 13, 19, 27, 44, 68, 95)], SOUL, 'eyes', base=c, axis=ax, n=12, mat='glow')
        lit(pc, lambda p, c=c, ax=ax: ramp([(0, C('#ffffff')), (14, C('#e6feff')), (20, C('#0b5f94')), (28, C('#0a4a80')), (45, C('#4be4ff')), (69, C('#1292dc')), (96, C('#0b2c74'))], math.degrees((p - c).angle(ax))))
    m.tube([HF.p(-0.35, -0.04, -0.2), HF.p(-0.3, -0.34, -0.42), HF.p(0, -0.52, -0.46), HF.p(0.3, -0.34, -0.42), HF.p(0.35, -0.04, -0.2)], [0.06, 0.085, 0.11, 0.085, 0.06], BN, 'jaw', fuse=None, mat=BO, n=8, sub=4)
    for i in range(8):
        x = -0.21 + 0.06 * i; y = -0.51 + 2.2 * x * x
        rbox(m, HF.p(x, y, -0.29), (0.054, 0.07, 0.11), BNL, 'head', rot=HF.r((0, 0, -100 * x)), bevel=0.014, mat=BO)
        if i != 5:
            rbox(m, HF.p(x * 1.1, y - 0.03, -0.375 + 0.012 * (i % 2)), (0.056, 0.07, 0.1), STL if i == 2 else BNL, 'jaw', rot=HF.r((0, 0, -100 * x)), bevel=0.014, mat=BO)
    for k in range(3):                                                    # neck
        rings(m, V((0, 0.02 - 0.06 * k, 2.74 + 0.1 * k)), (0, -0.4, 1), [(0.08, -0.05), (0.13, -0.02), (0.13, 0.03), (0.08, 0.06)], None, BN, 'chest' if k < 1 else 'head', n=8, mat=BO)

    # ---- the tin it wears for a helmet
    H0 = 0.24; hp = lambda a, z, r: HF.p(r * math.sin(a), 0.03 - r * math.cos(a), H0 + z)
    NH = 24
    prof = [(0.5, 0.0), (0.5, 0.05), (0.475, 0.07), (0.475, 0.2), (0.475, 0.34), (0.475, 0.4), (0.495, 0.44), (0.485, 0.52)]
    jag = [rnd.uniform(-0.02, 0.09) for _ in range(NH)]
    q0 = len(m.pieces)
    grid(m, lambda i, j, o: hp(math.tau * i / NH, prof[j][1] + (jag[i] if j == 7 else 0), prof[j][0] + o + (0.05 * (i % 2) if j == 7 else 0)), NH, 7, STL, 'head', PW, 0.03, wrap=True,
         colf=lambda i, j: YEL if 2 <= j <= 4 else STL, inner=STLD)
    bend = lambda R_, f: (lambda v: Vector((math.sin(v.x / R_) * (R_ - v.y), -math.cos(v.x / R_) * (R_ - v.y), v.z)))
    txt(m, Fr(HF.p(0, 0.03, H0 + 0.13), HF.R), 'BRAINS', 0.19, REDD, 'head', mat=PW, th=0.036, w=0.86, gap=0.35, lift=0.012, fn=bend(0.475, HF))
    rings(m, HF.p(0, 0.03, H0 + 0.3), HF.d(0, 0, 1), [(0.44, 0), (0.0, 0.03)], None, SOCK, 'head', n=12, mat=PW)
    spill(m.pieces[q0:], HF.p(0, 0, H0 + 0.62), 0.42, C('#59dcff'), 0.8)
    for b, x, y, r, h_, bend_, turn, tw in (('fl0', 0.02, 0.03, 0.215, 0.98, 0.20, -30, 0.3), ('fl1', 0.23, -0.10, 0.135, 0.62, 0.20, 10, 1.4), ('fl2', -0.23, -0.04, 0.15, 0.74, -0.20, -14, 2.6),
                                            ('fl3', 0.05, 0.25, 0.14, 0.80, 0.16, 70, 0.9), ('fl2', -0.05, -0.27, 0.115, 0.42, 0.13, 25, 3.4), ('fl1', 0.26, 0.17, 0.10, 0.44, 0.17, 40, 4.4)):
        o = HF.p(x, y + 0.03, H0 + 0.24); d = V((math.cos(rad(turn)), math.sin(rad(turn)), 0)); e = V((-d.y, d.x, 0)); N, ns = 8, 7; vs, fs, vc = [], [], []
        for i in range(N + 1):                                             # one tongue: fat at the hip, bent like an S, its tip whipped over
            u = i / N; w_ = r * (0.72 + 0.28 * math.sin(math.pi * min(1, u / 0.44))) * (1 - _sm(0.25, 1.0, u)) ** 0.8 + 0.004; q = o + Z * h_ * 1.12 * u + d * bend_ * (math.sin(u * 4.6 - 0.5) * u ** 0.8 + 0.9 * u ** 3) + e * 0.05 * math.sin(u * 5 + tw)
            for k in range(ns):
                a = math.tau * k / ns + 1.1 * u + tw; vs.append(q + V((math.cos(a), math.sin(a) * 0.86, 0)) * w_ * (1 + 0.16 * math.sin(3 * a + tw) * u)); vc.append(ramp(BURN, u * 0.98 + 0.13 * math.sin(2 * a + 3 * u + tw) * min(1, 3 * u)))
        for i in range(N):
            for k in range(ns):
                fs.append([i * ns + k, i * ns + (k + 1) % ns, (i + 1) * ns + (k + 1) % ns, (i + 1) * ns + k])
        pc = push(m, vs, fs, WHITE_, b, 'glowv', 180); pc['vc'] = [list(c) for c in vc]; pc['tint'] = 0.0
    q0 = len(m.pieces)
    LF = Fr(HF.p(0, 0.5, 0.74), HF.r((-14, 5, 0))); nl = 26                # the lid, bent up on its last bit of tin
    plate(m, LF, [((0.5 + (0.045 if i % 2 else 0.0)) * math.sin(math.tau * i / nl), 0.5 - (0.5 + (0.045 if i % 2 else 0.0)) * math.cos(math.tau * i / nl)) for i in range(nl)], 0.04, STL, 'lid', 0.012, mat=FE, col2=STLD)
    for r in (0.4, 0.27):
        m.torus(LF.p(0, -0.045, 0.5), r, 0.017, STL if r > 0.3 else STLD, 'lid', rot=LF.r((90, 0, 0)), n=20, m=3, mat=FE)
    spill(m.pieces[q0:], HF.p(0, 0.12, H0 + 0.62), 0.95, C('#4ad6ff'), 0.6)
    ringpull(m, Fr(LF.p(0, -0.05, 0.62), LF.R), 1.2, 'lid')

    # ---- the cuirass: WHOLE KNIGHT, in brine. Something got out, or is still getting out
    REDL = C('#a8261f'); NT, HT = 32, 1.1; rows = [0, 0.05, 0.09, 0.2, 0.33, 0.46, 0.58, 0.68, 0.78, 0.88, 0.98, 1.05, 1.1]
    rad_ = lambda j: 0.70 + (0.035 if j in (0, 1, 11, 12) else 0.012 if j in (7, 9) else 0)
    HC, HW, HH = rad(-14), rad(44), 0.235
    hole = lambda a, z: ((math.atan2(math.sin(a - HC), math.cos(a - HC))) / HW) ** 2 + ((z - 0.755) / HH) ** 2
    tp = lambda a, z, r: TF.p(r * math.sin(a), -0.84 * r * math.cos(a), z)
    grid(m, lambda i, j, o: tp(math.tau * i / NT, rows[j], rad_(j) + o), NT, 12, STL, 'chest', PW, 0.045, wrap=True, inner=C('#3c4048'), keep=lambda i, j: hole(math.tau * (i + 0.5) / NT, (rows[j] + rows[j + 1]) / 2) > 1,
         colf=lambda i, j: (OLDC if j == 5 else REDL) if 2 <= j <= 5 else (REDL if 6 <= j <= 9 and abs(math.atan2(math.sin(math.tau * (i + 0.5) / NT), math.cos(math.tau * (i + 0.5) / NT))) > rad(80) else STL))
    tb = lambda v: Vector((math.sin(v.x / 0.7) * (0.7 - v.y), -0.84 * math.cos(v.x / 0.7) * (0.7 - v.y), v.z))
    txt(m, Fr(TF.p(0, 0, 0.115), TF.R), 'KNIGHT', 0.225, CREAM, 'chest', mat=PW, th=0.046, w=1.15, lift=0.014, fn=tb)
    txt(m, Fr(TF.p(0, 0, 0.40), TF.R), 'IN BRINE', 0.07, OLDC, 'chest', mat=PW, th=0.015, w=0.5, lift=0.014, fn=tb)
    bk = Fr(TF.p(0, 0, 0), TF.r((0, 0, 180))); txt(m, Fr(bk.p(0, 0, 0.73), bk.R), 'BEST BEFORE', 0.1, CREAM, 'chest', mat=PW, th=0.02, w=0.66, lift=0.016, fn=tb); txt(m, Fr(bk.p(0, 0, 0.19), bk.R), 'NEVER', 0.22, CREAM, 'chest', mat=PW, th=0.036, w=0.62, lift=0.016, fn=tb)
    q0 = len(m.pieces); rings(m, TF.p(0, 0, 1.06), TF.d(0, 0, 1), [(0.7, 0), (0.70, 0.03), (0.65, 0.03), (0.4, 0.02), (0.36, 0.07), (0.2, 0.07)], [STLD, STLR, STL, STLD, STL], STL, 'chest', n=24, mat=FE, sq=0.84); spill(m.pieces[q0:], TF.p(-0.17, -0.62, 1.08), 0.72, C('#2fc6ee'), 0.85)
    for k in range(15):                                                    # torn tin, bent outwards
        q = math.tau * k / 15; a = HC + HW * math.cos(q); z = 0.755 + HH * math.sin(q); q1 = math.tau * (k - 0.52) / 15; q2 = math.tau * (k + 0.52) / 15; L = (0.24 + 0.1 * (k % 3)) if math.sin(q) > -0.25 else 0.07
        e = lambda w, r, g=1.0: tp(HC + HW * g * math.cos(w), 0.755 + HH * g * math.sin(w), r)
        m.fin([e(q1, 0.70, 1.02), e(q2, 0.70, 1.02), e(q, 0.70 + L * 0.8, 1.0 + L * 0.9)], 0.022, mix(STL, STLR, 0.45), 'chest', mat=FE)
    HT_ = TF.p(-0.15, -0.16, 0.74); lit(m.ball(HT_, (0.21, 0.17, 0.235), SOUL, 'heart', mat='glow', sub=3), lambda p: ramp(BURN, 0.95 * (1 - max(0.0, (p - HT_).normalized().dot(V((-0.18, -0.96, 0.22)).normalized()))) + 0.55 * abs(nz(p, 6.5, 9)) + 0.03))
    q0 = len(m.pieces)
    for k in range(3):                                                    # his ribs, and what burns behind them
        z = 0.58 + 0.15 * k
        m.tube([TF.p(0.62 * math.sin(rad(a)), -0.5 * math.cos(rad(a)), z - 0.04 * math.cos(rad(a))) for a in (-75, -45, -14, 14, 42)], [0.04, 0.052, 0.056, 0.052, 0.04], BN, 'chest', fuse=None, mat=BO, n=6, sub=2)

    spill(m.pieces[q0:], HT_, 0.62, C('#35ccf6'), 0.72)
    # ---- spine, pelvis, a belt of shelf edge with the prices still on
    for k in range(4):
        rings(m, V((0, 0.16, 1.44 + 0.115 * k)), Z, [(0.09, -0.05), (0.15, -0.02), (0.15, 0.03), (0.09, 0.06)], None, BN, 'body', n=8, mat=BO)
    for s in (1, -1):
        m.tube([(0.03 * s, 0.24, 1.5), (0.26 * s, 0.26, 1.64), (0.4 * s, 0.06, 1.56), (0.27 * s, -0.12, 1.38), (0, -0.16, 1.34)], [0.09, 0.1, 0.1, 0.09, 0.08], BN, 'body', fuse=None, mat=BO, n=7, sub=3)
    rings(m, (0, 0.1, 1.6), Z, [(0.6, 0), (0.66, 0.02), (0.66, 0.13), (0.6, 0.15)], [STLD, CLIP, STLD], CLIP, 'body', n=20, mat=PW, sq=0.8, cap=False)
    for k, a in enumerate((-58, -30, 0, 30, 58, 105, 150, 180, 210, 255)):
        q = rad(a); o = V((0.665 * math.sin(q), 0.1 - 0.535 * math.cos(q), 1.62)); f = Fr(o, (-7, 0, a)); b = 'tas%d' % k; m.bone(b, o, 'body')
        L = (0.52, 0.6, 0.68, 0.6, 0.52, 0.56, 0.6, 0.64, 0.6, 0.56)[k]; w = 0.15
        plate(m, f, [(-w, 0), (-w, -L * 0.86), (-w * 0.5, -L), (w * 0.5, -L), (w, -L * 0.86), (w, 0)], 0.045, (STL, BRK)[k % 2], b, 0.014, mat=PW)
        plate(m, Fr(f.p(0, -0.045, -L * 0.5), f.R), [(-0.115, -0.09), (0.115, -0.09), (0.115, 0.09), (-0.115, 0.09)], 0.016, YEL if k == 1 else TAGC, b, 0.004, mat=PA)
        txt(m, Fr(f.p(0, -0.062, -L * 0.5 - 0.055), f.R), ('$9', '$4', '$1')[k % 3], 0.11, REDD, b, mat=PA, lift=0.008, w=0.18, th=0.022)
        dangle(m, [b], f.p(0, 0, -L), freq=1.5, damp=0.2, hang=0.5, lim=38, hinge=f.d(1, 0, 0))

    # ---- legs: bone, soup-tin greaves, sardine-tin sabatons with the toes out
    for s, L in ((1, 'L'), (-1, 'R')):
        hp_, kn, an = (m.bones[b + L][0] for b in ('leg', 'shin', 'foot'))
        longbone(m, hp_, kn, 0.10, BN, 'leg' + L)
        for dx in (0.06, -0.05):
            m.tube([kn + V((dx, 0.03, 0)), kn.lerp(an, 0.5) + V((dx * 1.2, 0.05, 0)), an + V((dx, 0, 0))], [0.085, 0.06, 0.08], BN, 'shin' + L, fuse=None, mat=BO, n=6, sub=2)
        d = (an - kn).normalized(); tin(m, kn + d * 0.60, -d, 0.265, 0.50, OLDR if s > 0 else OLDC, 'shin' + L, n=16, band=OLDC if s > 0 else OLDR)
        ka = V((0.14 * s, -1, 0.28)).normalized(); pc = tin(m, kn + V((0, -0.02, 0.02)), ka, 0.245, 0.20, CLIP, 'shin' + L, n=18, band=CLIP)      # the knee: a catering tin that has been knelt on
        hit_ = kn + ka * 0.22 + V((-0.08 * s, 0, 0.10))
        for i, p in enumerate(pc['v']):
            pc['v'][i] = p - ka * 0.085 * max(0, 1 - ((p - hit_) / 0.17).length ** 2) - (p - kn - ka * (p - kn).dot(ka)) * 0.16 * max(0, 1 - ((p - hit_) / 0.26).length)
        th = (kn - hp_).normalized(); tin(m, hp_ + th * 0.45, -th, 0.235, 0.32, STL, 'leg' + L, n=13, band=OLDR)
        b = 'foot' + L; F = Fr((an.x + 0.03 * s, an.y - 0.15, 0), (0, 0, 12 * s))
        rbox(m, F.p(0, 0, 0.155), (0.56, 1.04, 0.29), FOOT, b, rot=F.R, bevel=0.115, mat=PW, seg=0.3, wear=0.1); rbox(m, F.p(0, 0.02, 0.155), (0.578, 0.84, 0.15), OLDR, b, rot=F.R, bevel=0.06, mat=PW)
        rbox(m, F.p(0, 0, 0.024), (0.63, 1.11, 0.06), FOOT, b, rot=F.R, bevel=0.026, mat=FE)
        rings(m, F.p(-0.28, -0.12, 0.375), F.d(1, 0, 0), [(0.0, 0), (0.11, 0), (0.11, 0.56), (0.0, 0.56)], None, STLD, b, n=10, mat=FE)
        m.cyl(F.p(0.28, -0.12, 0.375), F.p(0.42, -0.12, 0.375), 0.026, STLD, b, n=5, mat=FE); m.torus(F.p(0.49, -0.12, 0.375), 0.066, 0.021, STLD, b, rot=F.r((90, 0, 0)), n=8, m=4, mat=FE)
        for k in range(4):
            m.tube([F.p(-0.176 + 0.117 * k, -0.17, 0.28), F.p(-0.18 + 0.12 * k, -0.41, 0.37), F.p(-0.187 + 0.124 * k, -0.63 + 0.035 * k, 0.17)], [0.055, 0.06, 0.042], mix(BN, BND, 0.35), b, fuse=None, mat=BO, n=5, sub=2)

    # ---- arms, tins for pauldrons and vambraces
    for s, L in ((1, 'L'), (-1, 'R')):
        S0, E0, H0_ = SH[s], EL[s], HA[s]; longbone(m, S0, E0, 0.085, BN, 'arm' + L); d2 = (H0_ - E0).normalized()
        for dz in (0.05, -0.05):
            m.tube([E0 + V((0, 0, dz)), E0.lerp(H0_, 0.5) + V((0, 0, dz * 1.4)), WR[s] + V((0, 0, dz * 0.8))], [0.07, 0.048, 0.06], BN, 'fore' + L, fuse=None, mat=BO, n=6, sub=2)
        tin(m, E0 + d2 * 0.66, -d2, 0.2, 0.44, OLDR if s < 0 else OLDC, 'fore' + L, n=13, band=OLDC if s < 0 else OLDR)
        ax = V((0.80 * s, -0.12, 0.58)).normalized(); P0 = S0 - ax * 0.2 + V((0.02 * s, 0, 0.06))
        tin(m, P0, ax, 0.45, 0.52, OLDG if s > 0 else OLDY, 'arm' + L, n=18, band=OLDC)
        ringpull(m, Fr(P0 + ax * 0.5, basis(V((0, -0.9, 0.6)).normalized(), V((0, 0, 1)).cross(ax))), 1.0, 'arm' + L, STLR)
        if True:                                                           # PEAS and CORN, round the front of each
            B = basis(ax, ax.cross(V((0, -0.75, 0.66)))); word = 'PEAS' if s > 0 else 'CORN'
            fn = lambda v, B=B, P0=P0: P0 + B @ Vector((math.sin(v.x / 0.43) * (0.43 - v.y), -math.cos(v.x / 0.43) * (0.43 - v.y), v.z)) if True else v
            nn = (B @ Vector((0, -1, 0))).dot(V((0, -0.75, 0.66)))
            fz = Fr((0, 0, 0)); sg = 1 if nn > 0 else -1
            txt(m, fz, word, 0.17, REDD if s < 0 else INK, 'arm' + L, mat=PW, th=0.036, lift=0.012, fn=lambda v, B=B, P0=P0, sg=sg: P0 + B @ Vector((sg * math.sin(v.x / 0.43) * (0.43 - v.y), -sg * math.cos(v.x / 0.43) * (0.43 - v.y), v.z + 0.19)))

    # ---- uprights on its back, brackets out like stripped wings, a few tins that never fell off
    for s in (1, -1):
        rbox(m, (0.43 * s, 0.70, 2.62), (0.11, 0.1, 1.9), BRK, 'back', rot=(-8, 0, 0), bevel=0.016, mat=PW, seg=0.5)
        for k in range(7):
            m.box((0.43 * s, 0.75 - 0.14 * (1.95 + 0.22 * k - 2.62) * -1, 1.95 + 0.22 * k), (0.045, 0.1, 0.1), INK, 'back', rot=(-8, 0, 0), mat=PW)
        for z, th, sc in ((2.35, 12, 1.0), (2.95, 34, 1.12), (3.42, 58, 0.92)):
            b = 'br%d%s' % (int(z * 10) % 7, 'L' if s > 0 else 'R'); o = V((0.49 * s, 0.71 + 0.14 * (z - 2.62), z)); m.bone(b, o, 'back')
            sculta(m, 'sentinel_bracket', Fr(o, (-6, -th * s, 0)), b, {'arm': BRK, 'lip': CLIP}, PW, scale=(sc, 1.5, sc), flip=s < 0, ew=0.016)
        o = V((0.49 * s, 0.71, 2.35)); a = rad(12); d = V((math.cos(a) * s, 0, math.sin(a))); u = V((-math.sin(a) * s, 0, math.cos(a)))
        tin(m, o + d * 0.72 + u * 0.1, u, 0.17, 0.4, (OLDC if s > 0 else OLDR), 'br%d%s' % (23 % 7, 'L' if s > 0 else 'R'), n=11, band=(OLDR if s > 0 else OLDC))

    # ---- the mace: a price gun on a length of shelf upright
    mb = lambda c, sz, col, mat=PW, rot=(0, 0, 0), bv=0.02: rbox(m, MF.p(*c), sz, col, 'mace', rot=MF.r(rot), bevel=bv, mat=mat)
    rbox(m, MF.p(0, 0, 0.36), (0.12, 0.14, 1.9), STL, 'mace', rot=MF.R, bevel=0.02, mat=FE, seg=0.5)
    for sy in (0, 180):
        flat(m, Fr(MF.o, MF.r((0, 0, sy))), [[(-0.024, z - 0.056), (0.024, z - 0.056), (0.024, z + 0.056), (-0.024, z + 0.056)] for z in [-0.42 + 0.22 * k + (0.3 if k > 1 else 0) for k in range(7)]], INK, 'mace', FE, 0.074)
    tin(m, MF.p(0, 0, -0.66), MF.d(0, 0, 1), 0.13, 0.22, RED, 'mace', n=10); GF = Fr(MF.p(0, -0.05, 1.28), MF.r((4, 0, 0)))
    sculta(m, 'sentinel_gun', GF, 'mace', {'body': YEL, 'nose': INK, 'reel': CREAM, 'hub': RED, 'collar': STL, 'trigger': RED}, PW, scale=1.18, ew=0.03, mats={'collar': FE, 'reel': PA})
    df = Fr(GF.p(0, -0.29, 0.575), GF.r((0, 0, 0)) @ _align_disp()); plate(m, df, [(-0.17, -0.2), (0.17, -0.2), (0.17, 0.2), (-0.17, 0.2)], 0.02, INK, 'mace', 0.006, mat=PW)
    q0 = len(m.pieces); txt(m, Fr(df.p(0, -0.02, -0.11), df.R), '$9', 0.27, HOT, 'mace', mat='glow', lift=0.014, w=0.26, th=0.032); [lit(pc, HOT) for pc in m.pieces[q0:]]
    for s in (1, -1):                                                      # flanges: it is still a mace
        sd = Fr(GF.p(0.25 * s, -0.2, 0.36), GF.r((0, 0, 90 * s)))
        txt(m, Fr(GF.p(0.25 * s, 0.1, 0.18), GF.r((0, 0, 90 * s))), 'SAVE!', 0.2, REDD, 'mace', mat=PW, lift=0.01, w=0.56, th=0.04)
        for y, z in ((-0.62, 0.32), (-0.2, 0.52), (0.44, 0.36), (0.1, 0.06)):
            m.cone(GF.p(0.22 * s, y, z), GF.p(0.47 * s, y * 1.08, z * 1.06), 0.085, 0.0, STL, 'mace', n=4, mat=FE)
    tl = [GF.p(0, -1.0, 0.09), GF.p(0, -1.22, 0.02), GF.p(0, -1.36, -0.18), GF.p(0, -1.4, -0.44), GF.p(0, -1.42, -0.72)]
    for k in range(4):
        b = 'lb%d' % k; m.bone(b, tl[k], 'mace' if k == 0 else 'lb%d' % (k - 1)); d = (tl[k + 1] - tl[k]); f = Fr(tl[k], basis(-d, MF.d(1, 0, 0)))
        plate(m, f, [(-0.13, -d.length * 0.96), (0.13, -d.length * 0.96), (0.13, 0), (-0.13, 0)], 0.014, YEL if k % 2 else CREAM, b, 0.004, mat=PA)
        txt(m, Fr(f.p(0, -0.014, -d.length * 0.72), f.R), '$9', 0.12, REDD, b, mat=PA, lift=0.008, th=0.024)
    dangle(m, ['lb0', 'lb1', 'lb2', 'lb3'], tl[4], freq=1.5, damp=0.5, hang=1.0, floor=0.04, lim=80)
    grip(m, Fr(HA[-1], basis(MF.d(0, 0, 1), MF.d(1, 0, 0))), 1.05, 0.075, 'handR', BN, -1)
    m.bone('hitfx', GF.p(0, -0.6, 0.55), 'mace')
    for k in range(12):
        a = math.tau * k / 12; d = GF.d(math.cos(a), -0.35, math.sin(a)).normalized(); lit(m.lathe([(0, 0), (0.07, 0.16), (0, 0.55 + 0.2 * (k % 3))], HOT, 'hitfx', base=GF.p(0, -0.6, 0.55) + d * 0.35, axis=d, n=4, mat='glow'), lambda p: ramp([(0.0, C('#fff2c0')), (0.35, C('#ffa21e')), (1.0, C('#ee3a10'))], ((p - GF.p(0, -0.6, 0.55)).length - 0.35) / 0.7))

    # ---- the shield: one bay of shelving, stocked
    sb = lambda c, sz, col, mat=PW, rot=(0, 0, 0), bv=0.02, seg=None, bn='shield': rbox(m, SF.p(*c), sz, col, bn, rot=SF.r(rot), bevel=bv, mat=mat, seg=seg)
    sb((0, 0, 0), (1.5, 0.06, 2.3), BRK, seg=0.5)
    BF = Fr(SF.p(0, 0.031, 0), SF.r((0, 0, 180))); flat(m, BF, [[(x - 0.027, z - 0.027), (x + 0.027, z - 0.027), (x + 0.027, z + 0.027), (x - 0.027, z + 0.027)] for i in range(6) for j in range(8) if (i + j) % 2 == 0 for x, z in [(-0.6 + 0.24 * i, -0.95 + 0.27 * j)]], INK, 'shield', PW, 0.004)
    for s in (1, -1):
        sb((0.78 * s, -0.03, 0.02), (0.12, 0.18, 2.44), STL, FE, bv=0.025, seg=0.6)
        sb((0.5 * s, 0.08, 0), (0.09, 0.08, 1.9), IRON, FE)
        m.cone(SF.p(0.78 * s, -0.03, 1.24), SF.p(0.80 * s, -0.03, 1.55), 0.085, 0.0, STL, 'shield', n=4, mat=FE)
    sb((0, 0.16, 0.05), (0.09, 0.09, 0.5), IRON, FE); sb((0, 0.1, 0.3), (0.6, 0.12, 0.07), IRON, FE); sb((0, 0.1, -0.2), (0.6, 0.12, 0.07), IRON, FE)
    grip(m, Fr(HA[1], SF.R), 0.95, 0.06, 'handL', BN, 1)
    hd = Fr(SF.p(0, -0.05, 1.05), SF.r((0, 0, 0))); plate(m, hd, [(-0.72, 0), (0.72, 0), (0.72, 0.24), (0.4, 0.4), (-0.4, 0.4), (-0.72, 0.24)], 0.08, RED, 'shield', 0.02, mat=PW); txt(m, Fr(hd.p(0, -0.08, 0.09), hd.R), 'NOT FOR SALE', 0.17, CREAM, 'shield', mat=PW, lift=0.03, w=1.06, th=0.03)
    cans = [[(RED, CREAM, 0.17, 0.44), (GRN, YEL, 0.15, 0.36), (GRN, YEL, 0.15, 0.36), (ORG, CREAM, 0.17, 0.44)],
            [(TEAL, CREAM, 0.16, 0.42), (YEL, REDD, 0.17, 0.32), None, (PURP, YEL, 0.16, 0.42)],
            [(YEL, RED, 0.17, 0.4), (RED, CREAM, 0.16, 0.46), (TEAL, YEL, 0.17, 0.4), (GRN, CREAM, 0.16, 0.34)]]
    loose = []
    for j in range(3):
        z = -1.05 + 0.7 * j; b = 'row%d' % j; m.bone(b, SF.p(0, -0.2, z), 'shield')
        sb((0, -0.2, z), (1.46, 0.42, 0.05), STL, FE, bv=0.012); sb((0, -0.42, z), (1.5, 0.04, 0.15), C('#8f221d'), bv=0.012)
        for k in range(4):
            sb((-0.54 + 0.36 * k, -0.445, z), (0.22, 0.014, 0.105), mix(TAGC, CREAM, 0.2 * j), PA, bv=0.003)
            txt(m, Fr(SF.p(-0.54 + 0.36 * k, -0.452, z - 0.035), SF.R), ('$9', '$4', '$1', '$5')[(k + j) % 4], 0.07, REDD, 'shield', mat=PA, lift=0.004, w=0.15, th=0.015)
            q = cans[j][k]; gl = (0.42, 0.66, 0.92)[j]                      # nobody has faced the bottom shelf in years
            if q:
                bn = b
                if (j, k) in ((2, 0), (2, 2), (1, 1), (0, 3), (2, 3)):
                    bn = 'can%d' % len(loose); m.bone(bn, SF.p(-0.54 + 0.36 * k, -0.24, z + 0.03 + q[3] / 2), b); loose.append(bn)
                tin(m, SF.p(-0.54 + 0.36 * k, -0.24 + 0.02 * ((k + j) % 2), z + 0.03), SF.d(0, 0, 1), q[2], q[3], dark(q[0], gl), bn, n=11, band=dark(q[1], gl), x=SF.d(1, 0, 0), steel=dark(C('#8d877c'), gl), rim=dark(STLR, 0.25 + 0.75 * gl))
        if j == 1:                                                         # last week's hero, facing front
            c = SF.p(0.18, -0.26, z + 0.2); m.ball(c, (0.15, 0.15, 0.14), BNL, b, mat=BO, sub=2); rbox(m, c + SF.d(0, -0.07, -0.13), (0.15, 0.14, 0.09), BNL, b, rot=SF.R, bevel=0.03, mat=BO)
            for s in (1, -1):
                m.ball(c + SF.d(0.055 * s, -0.125, 0.0), (0.042, 0.03, 0.045), SOCK, b, mat=BO, sub=1)
    MK = Fr(SF.p(0.18, -0.46, -0.35 - 0.2), SF.r((0, 0, -4))); plate(m, MK, [(-0.22, -0.09), (0.22, -0.09), (0.22, 0.1), (-0.22, 0.1)], 0.014, YEL, 'shield', 0.004, mat=PA); txt(m, Fr(MK.p(0, -0.014, -0.045), MK.R), 'USED', 0.1, REDD, 'shield', mat=PA, lift=0.006, w=0.36, th=0.018)

    # ---- motion
    nofx = {'hitfx': P(s=0.02)}

    def flame(t, k=1.0, sp=3):
        w = k if k < 1 else 1 + 0.10 * (k - 1)                              # it flares upwards: the tin it stands in is as wide as it ever was
        return {'fl0': P(s=(w * (1 + 0.06 * sn(sp * t)), w * (1 + 0.06 * sn(sp * t, 0.2)), k * (1 + 0.16 * sn(sp * t, 0.4) + 0.06 * sn(5 * t))), rot=(4 * sn(2 * t), 5 * sn(sp * t, 0.1), 0)),
                'fl1': P(s=(w * (1 + 0.06 * sn(sp * t, 0.5)), w, k * (1 + 0.24 * sn(sp * t, 0.85))), rot=(-4 * sn(2 * t, 0.2), 8 * sn(2 * t, 0.6), 0)),
                'fl2': P(s=(w * (1 + 0.06 * sn(sp * t, 0.15)), w, k * (1 + 0.24 * sn(sp * t, 0.55) - 0.08 * sn(5 * t, 0.3))), rot=(4 * sn(2 * t, 0.45), 8 * sn(2 * t, 0.1), 0)),
                'fl3': P(s=(w, w * (1 + 0.06 * sn(sp * t, 0.7)), k * (1 + 0.22 * sn(sp * t, 0.12))), rot=(7 * sn(2 * t, 0.8), 5 * sn(sp * t, 0.4), 0)), 'heart': P(s=k * (1 + 0.07 * sn(2 * t)))}
    rattle = lambda k: {'row%d' % i: P(loc=(0, 0, abs(k) * 0.03 * (1 + i % 2)), rot=(0, (1.6 if i % 2 else -1.6) * k, 0)) for i in range(3)}
    wing = lambda a: {b: P(rot=(0, a * (1 if b.endswith('R') else -1), 0)) for b in m.bones if b.startswith('br')}

    def idle(t):
        ch = bump(t, 0.55, 0.62, 0.8)
        return merge(nofx, flame(t), rattle(0.25 * sn(2 * t)), wing(2 * sn(t, 0.3)),
                     {'body': P(loc=(0.025 * sn(t), 0, -0.02 + 0.02 * sn(2 * t)), rot=(1 * sn(2 * t, 0.1), 1.2 * sn(t), 0)), 'chest': P(rot=(2 + 1.8 * sn(2 * t, 0.15), 1.2 * sn(t, 0.1), 3.5 * sn(t, 0.05))),
                      'head': P(rot=(2 + 3 * sn(2 * t, 0.35), 4 * sn(t, 0.3) + 7 * ch, 14 * sn(t, 0.2))), 'jaw': P(rot=(4 + 3 * sn(2 * t) + 12 * ch * max(0, math.sin(t * 150)), 0, 0)), 'lid': P(rot=(5 * sn(2 * t, 0.4) - 9 * ch * math.sin(t * 60), 0, 0)),
                      'armR': P(rot=(3 * sn(2 * t, 0.2), 0, 0)), 'foreR': P(rot=(-3 * sn(2 * t, 0.3), 0, 0)), 'handR': P(rot=(-10 + 4 * sn(t, 0.1), -13 + 4 * sn(t, 0.4), 0)), 'armL': P(rot=(2 * sn(2 * t, 0.3), 0, 0)), 'handL': P(rot=(1.5 * sn(t, 0.5), 0, 2 * sn(t, 0.3)))})
    m.clip('idle', 2.8, idle, True)
    RUN = 0.74; steps(m, 0.66, 0.4, 0.44, RUN, toe=0.45)

    def move(t):
        b = sn(2 * t, 0.1)
        return merge(nofx, flame(t, 1.05, 2), rattle(1.0 * sn(2 * t, 0.3)), wing(5 * sn(2 * t, 0.2)),
                     {'body': P(loc=(0.09 * sn(t, 0.05), 0, 0.09 * sn(2 * t, 0.62) - 0.15), rot=(8 + 2 * b, 4 * sn(t, 0.05), 8 * sn(t, 0.3))), 'chest': P(rot=(7 + 2 * b, -3 * sn(t, 0.05), -9 * sn(t, 0.3))), 'head': P(rot=(-8 - 3 * b, 3 * sn(t), 5 * sn(t, 0.3))), 'jaw': P(rot=(7 + 7 * b, 0, 0)), 'lid': P(rot=(-9 * sn(2 * t, 0.35), 0, 0)),
                      'armR': P(rot=(4 + 11 * sn(t, 0.3), 16, 0)), 'foreR': P(rot=(-14 + 5 * sn(t, 0.35), 0, 0)), 'handR': P(rot=(-34 - 6 * sn(t, 0.4), -34, 0)), 'armL': P(rot=(-5 + 7 * sn(t, 0.8), 0, 0)), 'handL': P(rot=(3 * sn(2 * t, 0.4), 0, 0))})
    m.clip('move', RUN, move, True)

    def attack(t, raw=False):
        w = seg(t, 0.0, 0.28) * (1 - seg(t, 0.29, 0.40)); k = seg(t, 0.29, 0.40) * (1 - seg(t, 0.6, 1.0)); im = bump(t, 0.375, 0.43, 0.66); sh = math.sin(t * 90) * bump(t, 0.39, 0.42, 0.62)
        pose = merge(flame(t, 1 + 0.2 * w + 0.35 * im, 2), rattle(1.6 * im * math.cos(t * 50)), wing(12 * w - 14 * k),
                     {'hitfx': P(s=max(0.02, 1.2 * im), rot=(0, 60 * t, 0)), 'body': P(loc=(0.04 * w, 0.24 * w - 0.4 * k, 0.03 * w - 0.24 * k + 0.02 * sh), rot=(-9 * w + 19 * k, 0, -14 * w + 14 * k)), 'chest': P(rot=(-12 * w + 19 * k + 1.5 * sh, 6 * k, -20 * w + 26 * k)),
                      'head': P(rot=(12 * w - 28 * k, 0, 24 * w - 28 * k)), 'jaw': P(rot=(26 * w + 8 * k, 0, 0)), 'lid': P(rot=(-22 * w + 34 * im, 0, 0)), 'eyes': P(s=1 + 0.25 * (w + k)),
                      'armR': P(rot=(-88 * w, 14 * w, -6 * w)), 'foreR': P(rot=(-38 * w, 0, 0)), 'handR': P(rot=(-16 * w, 0, 0)),
                      'armL': P(rot=(14 * w + 18 * k, -8 * w - 10 * k, 16 * k)), 'handL': P(rot=(-8 * k, 0, 10 * k))})
        if raw:
            return pose
        f = seg(t, 0.28, 0.40) * (1 - seg(t, 0.62, 1.0))                    # the arm that lands is solved: where the fist is, how the shaft lies in it
        for b, q in LAND.items():
            o = pose[b]; pose[b] = P(rot=_eul(Euler((rad(o[3]), rad(o[4]), rad(o[5])), 'XYZ').to_quaternion().slerp(q, f).to_matrix()))
        return pose

    def swing(fist, shaft, face, pole):
        """Rotations of arm, forearm and hand that bring the fist to a place with the shaft along a direction."""
        W = fk(m, attack(0.45, True)); Rc = W['chest'].to_quaternion().to_matrix(); S = W['armR'].translation; u1, u2 = EL[-1] - SH[-1], WR[-1] - EL[-1]
        Rh = basis(V(shaft), V(shaft).cross(-V(face))) ; Rh = Rh if (Rh @ V((0, -1, 0))).dot(V(face)) > 0 else basis(V(shaft), V(shaft).cross(V(face)))
        Rh = Rh @ MF.R.inverted(); A = V(fist) + Rh @ (WR[-1] - HA[-1]); d = A - S; L1, L2 = u1.length, u2.length; D = min(d.length, 0.995 * (L1 + L2)); dn = d.normalized(); x = (L1 * L1 - L2 * L2 + D * D) / (2 * D); h = math.sqrt(max(0, L1 * L1 - x * x))
        perp = lambda v, a: (v - a * v.dot(a)).normalized(); bd = perp(V(pole), dn); K = S + dn * x + bd * h; b0 = perp(u1, (u1 + u2).normalized())
        fr = lambda u, b: (lambda u, s: Matrix((u, s, u.cross(s))).transposed())(u.normalized(), u.cross(b).normalized())
        R1 = fr(K - S, bd) @ fr(u1, b0).inverted(); R2 = fr(S + dn * D - K, bd) @ fr(u2, b0).inverted()
        print('MON swing reach %.2f of %.2f, shaft to forearm %.0f deg, elbow %.0f deg' % (d.length, L1 + L2, math.degrees((S + dn * D - K).angle(V(shaft))), 180 - math.degrees((K - S).angle(S + dn * D - K))))
        return {'armR': (Rc.inverted() @ R1).to_quaternion(), 'foreR': (R1.inverted() @ R2).to_quaternion(), 'handR': (R2.inverted() @ Rh).to_quaternion()}
    LAND = swing((-0.55, -2.22, 1.36), V((0.30, -0.93, -0.20)).normalized(), (0.0, -0.3, -0.95), (-1.0, 0.25, 0.2))
    W_ = fk(m, attack(0.45)); lo = min((W_['mace'] @ (p - HA[-1]) for pc in m.pieces if pc['bone'] == 'mace' for p in pc['v']), key=lambda v: v.z); print('MON swing mace lowest', [round(x, 2) for x in lo])
    m.clip('attack', 0.62, attack, False)

    def hit(t):
        k = bump(t, 0.0, 0.24, 1.0); j = math.sin(t * 46) * (1 - t) * k
        return merge(nofx, flame(t, 1 - 0.3 * k, 1), rattle(1.8 * j), wing(10 * k), {'body': P(loc=(0, 0.12 * k, -0.03 * k), rot=(-7 * k, 0, 6 * k)), 'chest': P(rot=(-9 * k, 3 * j, 7 * k)), 'head': P(loc=(0, 0.03 * k, 0.1 * k), rot=(-13 * k, 12 * j, -16 * k)), 'jaw': P(rot=(28 * k, 0, 0)), 'lid': P(rot=(30 * k, 0, 0)),
                                                                           'armR': P(rot=(-14 * k, 10 * k, 0)), 'armL': P(rot=(-16 * k, 0, 8 * k)), 'eyes': P(s=1 - 0.5 * k)})
    m.clip('hit', 0.36, hit, False)

    def rage(t):
        j = math.sin(math.tau * 11 * t); b = sn(3 * t)
        return merge(nofx, flame(t, 1.4, 4), rattle(0.7 * j), wing(9 + 5 * b), {'body': P(loc=(0.012 * j, 0, -0.08 + 0.04 * b), rot=(7 + 3 * b, 0, 5 * sn(t))), 'chest': P(rot=(6 + 3 * b, 0.8 * j, -7 * sn(t))), 'head': P(rot=(-9 + 5 * b, 3 * j, 7 * sn(t))), 'jaw': P(rot=(18 + 9 * j, 0, 0)), 'lid': P(rot=(-14 + 12 * j, 0, 0)), 'eyes': P(s=1.25 + 0.08 * j),
                                                                       'armR': P(rot=(-26 + 8 * b, 8, 0)), 'foreR': P(rot=(-14 + 6 * b, 0, 0)), 'armL': P(rot=(-6 - 6 * b, 0, 0))})
    m.clip('rage', 1.2, rage, True)

    def cast(t):
        """Restock: the shield comes up, the lid stands open and the fire pours out of the tin."""
        b = sn(2 * t); j = math.sin(math.tau * 9 * t)
        return merge(nofx, flame(t, 1.65 + 0.12 * b, 4), rattle(0.9 * j), wing(16 + 4 * b), {'body': P(loc=(0, 0.05, 0.03 * b - 0.05), rot=(-4 + 2 * b, 0, 0)), 'chest': P(rot=(-7 + 2 * b, 0, 8)), 'head': P(rot=(-8 + 3 * b, 2 * j, 6 * sn(t))), 'jaw': P(rot=(24 + 6 * j, 0, 0)), 'lid': P(rot=(-26 + 5 * j, 0, 0)), 'eyes': P(s=1.2 + 0.06 * b),
                                                                       'armR': P(rot=(-78 + 6 * b, 12, 0)), 'foreR': P(rot=(-26 - 4 * b, 0, 0)), 'handR': P(rot=(26, 0, 0)), 'armL': P(rot=(-26 + 4 * b, 0, -8)), 'handL': P(rot=(14 - 3 * b, 0, -8))})
    m.clip('cast', 1.6, cast, True)

    # death: the bones let go, the cuirass lands standing up like the tin it is, the head drops in and the lid shuts
    tg = {'body': ((0, 0.25, 0.32), (0, 0, 10), 0.3, 0.46, dict(hop=0.0)), 'chest': ((0.0, 0.12, 0.17), (-5, 0, 14), 0.3, 0.5, dict(hop=0.05)), 'shield': ((1.75, -0.95, 0.12), (-86, 0, 30), 0.34, 0.6, dict(hop=0.05)), 'mace': ((-1.7, -0.55, 0.2), (74, 0, -38), 0.3, 0.52, dict(hop=0.06)),
          'back': ((0.1, 1.55, 0.3), (-82, 0, 8), 0.36, 0.62, dict(hop=0.05))}
    land = [((0.7, -2.2, 0.17), (90, 0, 30)), ((1.1, -2.9, 0.17), (90, 0, 80)), ((2.7, -1.9, 0.17), (90, 0, -50)), ((2.9, -0.6, 0.17), (90, 0, 10)), ((-0.35, -2.7, 0.22), (0, 0, 20))]
    for k, b in enumerate(loose):
        tg[b] = (*land[k], 0.42 + 0.02 * k, 0.68 + 0.05 * k, dict(arc=0.5 + 0.15 * (k % 3), spin=(360, 0, 0), hop=0.08))
    for s, L in ((1, 'L'), (-1, 'R')):
        tg.update(lay(m, ['leg' + L, 'shin' + L, 'foot' + L], (0.56 * s, -0.4, 0.1), [(0.5 * s, -0.55, 0.13), (0.95 * s, -1.05, 0.13), (1.35 * s, -0.75 - 0.3 * s, 0.13), (1.6 * s, -0.95, 0.2)], 0.22, 0.44))
        tg.update(lay(m, ['arm' + L, 'fore' + L, 'hand' + L], HA[s] + (HA[s] - EL[s]).normalized() * 0.2, [(1.0 * s, 0.45, 0.42), (1.5 * s, 0.9, 0.16), (1.95 * s, 0.45, 0.14), (2.1 * s, 0.35, 0.14)], 0.3, 0.52))

    def last(t):
        r = seg(t, 0.02, 0.16); q = r * (1 - seg(t, 0.28, 0.36)); f = seg(t, 0.38, 0.52); sink = seg(t, 0.62, 0.72); shut = seg(t, 0.74, 0.84); sh = math.sin(t * 80) * q
        return merge(nofx, flame(t, max(0.02, (1 + 0.5 * r) * (1 - seg(t, 0.62, 0.84)))), {'body': P(loc=(0.02 * sh, 0, -0.05 * q), rot=(-5 * q, 2 * sh, 0)), 'chest': P(rot=(-6 * q, 2 * sh, 0)), 'head': P(loc=(0, 0.3 * sink, 0.28 * bump(t, 0.3, 0.42, 0.56) - 0.42 * sink), rot=(-16 * q - 6 * f + 6 * sink, 8 * sh, 18 * f)), 'jaw': P(rot=(34 * r - 34 * sink, 0, 0)),
                                                                                 'lid': P(rot=(-24 * r + 24 * f + 88 * shut - 12 * bump(t, 0.84, 0.88, 0.94), 0, 0)), 'eyes': P(s=max(0.03, 1 + 0.3 * r - 1.3 * shut))}, rattle(sh))
    scatter2(m, tg, 2.3, last, hop=0.04)


def _align_disp():
    """The gun's display slopes 17 degrees: a plate that faces -y has to look up along that slope."""
    return Euler((rad(-73), 0, 0), 'XYZ').to_matrix()


# ------------------------------------------------------------------ boss_gristle

@model('boss_gristle', tris=27500, size=3.4)
def boss_gristle(m):
    BEEF = C('#a8262a'); BEEFD = C('#5e1220'); PORK = C('#e0907e'); PALE = C('#c9b79a'); ROT = C('#8f9a6c'); FAT = C('#f2dcb8'); BN = C('#e9dcb4'); BNL = C('#fbf2d4'); BND = C('#94784e')
    TWINE = C('#e6d3a0'); WHT = C('#ece6d6'); BLUE = C('#3f6b9e'); BLOOD = C('#7d0f16'); STL = C('#b7bdc3'); IRON = C('#4e5058'); RUST = C('#8a4a2a'); INK = C('#1d1420'); PURP = C('#5b3a86'); YEL = C('#f3bf2a'); GLOW = C('#ffc21e'); PINK = C('#f2a99c')
    d_style(m, {'matte': SK, 'satin': FE, 'gloss': BO}, low=0.3, ao=0.42)
    m.shrink = 1.5
    rnd = random.Random(12)

    # ---- bones
    SH = {-1: V((-1.0, 0.05, 2.22)), 1: V((0.92, 0.05, 2.16))}; EL = {-1: V((-1.62, 0.12, 1.56)), 1: V((1.56, 0.2, 1.72))}; WR = {-1: V((-1.52, -0.66, 1.3)), 1: V((1.5, -0.52, 1.42))}
    HF = Fr((0.02, -0.86, 2.36), (-16, 0, 0))
    m.bone('body', (0, 0.15, 1.05)); m.bone('chest', (0, 0.2, 1.7), 'body'); m.bone('belly', (0, -0.2, 1.4), 'body'); m.bone('head', (0, -0.5, 2.34), 'chest'); m.bone('jaw', HF.p(0, 0.02, -0.14), 'head'); m.bone('eyes', HF.p(0, -0.34, 0.1), 'head')
    m.bone('earL', HF.p(0.34, 0.05, 0.2), 'head'); m.bone('earR', HF.p(-0.34, 0.05, 0.2), 'head'); m.bone('hat', HF.p(0.02, 0.05, 0.4), 'head'); m.bone('hump', (0, 0.3, 2.1), 'chest'); m.bone('ember', (0, 0.62, 2.35), 'hump'); m.bone('ribs', (0, 0.6, 2.35), 'hump')
    for s, L in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + L, SH[s], 'chest'); m.bone('fore' + L, EL[s], 'arm' + L); m.bone('hand' + L, WR[s], 'fore' + L)
        m.bone('leg' + L, (0.42 * s, 0.15, 1.0), 'body'); m.bone('shin' + L, (0.6 * s, -0.16, 0.62), 'leg' + L); m.bone('foot' + L, (0.6 * s, 0.08, 0.24), 'shin' + L)
        plant_ik(m, 'leg' + L, 'shin' + L, 'foot' + L)

    # ---- the meat. Joints of whatever was on the hooks that day, each its own colour
    loops = [1.03, 1.42, 1.68, 1.94, 2.2]; ax = lambda z: V((0, 0.05 + 0.12 * (z - 1.2), z)); slope = lambda i: 0.10 * (1 if i % 2 else -1)
    RAW = C('#b8393a'); LOIN = C('#d97f74'); SHANK = C('#98262b'); HEN = C('#e0b98c'); OPEN = C('#7c1318'); GORE = C('#38060e'); MOULD = C('#59683a')
    ELN = (WR[-1] - SH[-1]).normalized(); ELL = (WR[1] - SH[1]).normalized(); SHC = SH[-1] + V((0.18, 0, 0.12)); SHN = V((1, 0, -0.05)).normalized(); SLC = SH[1] + V((-0.06, 0, 0.02))
    seams = [(SHC, SHN, SHC, 0.8), (EL[-1], ELN, EL[-1], 0.55), (SLC, X, SLC, 0.55), (EL[1], ELL, EL[1], 0.4)] + [(m.bones['shin' + L][0], V((0.1 * s, 0.05, 1)).normalized(), m.bones['shin' + L][0], 0.4) for s, L in ((1, 'L'), (-1, 'R'))]

    def torso():
        m.ell((0, -0.08, 1.4), (0.84, 0.74, 0.6), PORK, 'belly', fuse='x', sub=3); m.ell((0, 0.12, 1.08), (0.66, 0.52, 0.36), PORK, 'body', fuse='x')
        m.ell((0.03, -0.38, 0.98), (0.5, 0.3, 0.24), PORK, 'belly', fuse='x')                                # what hangs over, behind the apron
        m.ell((0, 0.2, 2.02), (0.92, 0.66, 0.56), PALE, 'chest', fuse='x', sub=3); m.ell((-0.12, 0.46, 2.4), (0.74, 0.5, 0.42), PALE, 'hump', fuse='x', sub=3)
        m.ell((-0.98, 0.06, 2.32), (0.5, 0.48, 0.46), BEEF, 'armR', fuse='x', sub=3); m.ell((0.9, 0.06, 2.2), (0.36, 0.36, 0.34), ROT, 'armL', fuse='x')
        m.tube([SH[-1], SH[-1].lerp(EL[-1], 0.5), EL[-1]], [0.42, 0.43, 0.34], BEEF, 'armR', fuse='x', n=12); m.tube([EL[-1], EL[-1].lerp(WR[-1], 0.45), WR[-1]], [0.33, 0.37, 0.24], LOIN, 'foreR', fuse='x', n=12)
        m.tube([SH[1], SH[1].lerp(EL[1], 0.55), EL[1]], [0.27, 0.22, 0.17], ROT, 'armL', fuse='x', n=10); m.tube([EL[1], EL[1].lerp(WR[1], 0.4), WR[1]], [0.18, 0.21, 0.14], HEN, 'foreL', fuse='x', n=10)
        m.cap((0, -0.1, 2.3), (0.02, -0.62, 2.36), 0.42, 0.3, PALE, 'chest', fuse='x')
        for s, L in ((1, 'L'), (-1, 'R')):
            a, b, c = (m.bones[q + L][0] for q in ('leg', 'shin', 'foot')); m.tube([a, a.lerp(b, 0.5), b], [0.36, 0.35, 0.26], (SHANK, HEN)[s < 0], 'leg' + L, fuse='x', n=12); m.tube([b, b.lerp(c, 0.5), c], [0.25, 0.23, 0.17], (ROT, PORK)[s < 0], 'shin' + L, fuse='x', n=12)
        for k in range(7):                                                 # knuckles of flesh grown over the tang of the cleaver
            a = math.tau * k / 7; m.ell(WR[-1] + CB @ V((0.17 * math.cos(a), 0.17 * math.sin(a), 0.04 + 0.05 * (k % 2))), (0.11, 0.11, 0.14), BEEF, 'handR', fuse='x')
    CD = V((-0.62, -0.68, -0.02)).normalized(); FN = V((0, -0.79, 0.61)); CS = CD.cross(FN - CD * FN.dot(CD)).normalized(); CS = CS if CS.z > 0 else -CS
    CB = basis(CD, CS)                                                      # cleaver: blade along local z, spine up, its face to the camera
    trunk = lambda p: SHN.dot(p - SHC) > 0 and p.x < SLC.x and p.z > 0.85 and p.y > -0.95
    # the spine has burst its seam from the rump up over the crest of the hump, so the camera looks into it. A place on his
    # back is an angle s round SC (0 = straight behind, 90 = straight up) and x; tear() = how far across, 1 = its lip
    SC = V((0, 0.1, 1.95)); S0, S1 = -36.0, 104.0; ang = lambda p: math.degrees(math.atan2(p.z - SC.z, p.y - SC.y))
    WX = lambda s: -0.05 + 0.055 * math.sin(rad(s * 2.6)) * _sm(118, 90, s)

    def tear(p):
        s = ang(p); u = (s - S0) / (S1 - S0)
        return 9.0 if not 0.0 < u < 1.0 or abs(p.x) > 0.7 or p.y < -0.25 else abs(p.x - WX(s)) / (0.05 + 0.24 * math.sin(math.pi * u ** 0.9) ** 0.6 * (1 + 0.12 * math.sin(s * 0.19) + 0.07 * math.sin(s * 0.43 + 2)))
    tie = lambda p: min(abs(p.z - z - slope(i) * p.x) for i, z in enumerate(loops)) if trunk(p) else 9.0

    def dent(p, n):                                                        # twine bites in, muscle runs in bundles, fat hangs in lumps
        d = 0.026 * nz(p, 2.6, 3) + 0.010 * nz(p, 7, 5)
        if p.x < -0.8 and p.z > 1.3:                                       # the big arm: long heads of muscle, a groove between each
            q = (p.x * 0.8 - p.z * 0.5) * 11 + 1.6 * nz(p, 1.3); d += 0.05 * abs(math.sin(q)) ** 0.6 - 0.032
        q = tie(p); w = tear(p)
        if q < 1:
            d -= 0.075 * math.exp(-(q / 0.042) ** 2) - 0.022
        d -= 0.17 * (1 - _sm(0.5, 1.0, w)); d += (0.075 + 0.022 * math.sin(ang(p) * 0.62)) * math.exp(-((w - 1.24) / 0.2) ** 2)      # a swollen, puckered lip
        if p.y < 0.1 and p.z > 2.35 and abs(p.x) < 0.3:                    # past its end the two hides are drawn together: a welt with a groove down it
            e = abs(p.x + 0.05); d += 0.05 * math.exp(-((e - 0.07) / 0.045) ** 2) * (1 + 0.5 * math.sin(ang(p) * 0.9)) - 0.03 * math.exp(-(e / 0.02) ** 2)
        for co, no, c, r in seams:
            if (p - c).length < r:
                d -= 0.03 * math.exp(-((p - co).dot(no) / 0.035) ** 2)
        return d

    def cut_(c, n, base):                                                   # which joint a place was cut from
        if tear(c) < 1.0:
            return SK, OPEN
        if base in (BEEF, LOIN, SHANK):
            return ME, base
        if not trunk(c):
            return SK, base
        if c.z > 1.94 + slope(3) * c.x:
            return SK, (HEN if c.x < WX(ang(c)) else ROT)
        if c.z > 1.42 + slope(1) * c.x and c.x < WX(ang(c)):
            return ME, RAW
        return SK, PORK

    def meat(p, n, c):
        """Hung too long: bruises, mould with an edge to it, a rind of fat at the lip of every cut and dirt in every groove."""
        raw = c in (BEEF, LOIN, SHANK, RAW, OPEN)
        k = mix(c, C('#6d4668'), (0.35 if raw else 0.55) * _sm(0.16, 0.42, nz(p, 1.7, 33))); k = mix(k, dark(c, 0.5) if raw else C('#b4534c') if c in (PORK, PINK) else dark(c, 0.62), 0.5 * _sm(0.08, 0.4, nz(p, 2.3, 21)))
        if c in (ROT, PALE):
            k = mix(k, MOULD, 0.75 * _sm(0.17, 0.25, nz(p, 3.0, 50)))
        k = mix(k, light(c, 0.3), 0.35 * max(0, n.z)); w = tear(p)
        if w < 1.02:
            k = mix(GORE, C('#5a0c12'), _sm(0.55, 1.0, w)); k = mix(k, C('#e0641a'), 0.75 * math.exp(-((w - 0.62) / 0.2) ** 2) * (0.35 + 0.65 * _sm(-0.15, 0.25, nz(p, 6, 14))) * _sm(-30, 0, ang(p)) * _sm(104, 80, ang(p))); return k
        if p.z > 1.95 and trunk(p) and p.y > -0.42 + 0.06 * nz(p, 4, 3):                                       # the hump: dark at the foot, wet on the ridge, blue veins of bruise and yellow fat showing through
            k = mix(k, dark(k, 0.45), 0.75 * _sm(2.45, 2.05, p.z)); b = nz(p, 2.1, 71); k = mix(k, C('#5c2f62'), 0.8 * _sm(0.05, 0.3, b)); k = mix(k, C('#d9a83e'), 0.55 * _sm(0.12, 0.34, nz(p, 2.9, 90)) * (1 - _sm(0.0, 0.2, b)))
            k = mix(k, C('#8e2436'), 0.8 * _sm(2.5, 1.5, w)); k = mix(k, light(k, 0.45), 0.55 * _sm(0.55, 1.0, n.z) * _sm(2.55, 2.8, p.z))
            e = abs(p.x + 0.05); k = mix(k, C('#7a1626'), 0.8 * _sm(0.16, 0.03, e) * (1 if p.y < 0.1 and p.z > 2.35 else 0))
        if w < 1.62:
            k = mix(mix(C('#c2202a'), FAT, _sm(1.02, 1.16, w)), k, _sm(1.32, 1.62, w))
        d = min([abs((p - co).dot(no)) for co, no, q, r in seams if (p - q).length < r] + [tie(p) * 0.8])
        return mix(k, C('#3a0d18'), 0.62 * (1 - _sm(0.01, 0.075, d)))
    cuts = [(co, no, c, r) for co, no, c, r in seams[:4]] + [(V((0, 0, loops[i])), V((-slope(i), 0, 1)).normalized(), V((-0.2 if i == 1 else 0, 0.2, loops[i])), 1.0 if i == 1 else 1.05) for i in (1, 3)] + [((-0.05, 0, 0), X, (-0.05, -0.22, 2.55), 0.34)]
    q0 = len(m.pieces); _, T = skin(m, torso, 5700, 0.034, dent, meat, SK, ws=5, cuts=cuts, region=cut_, iso=lambda p: tear(p) - 1)
    held = [(p, w) for pc in m.pieces[q0:] if pc.get('w') for p, w in zip(pc['v'], pc['w'])]; near = KDTree(len(held)); [near.insert(p, i) for i, (p, w) in enumerate(held)]; near.balance()

    def ride(q0):                                                          # what lies on the skin moves with the skin under it
        for pc in m.pieces[q0:]:
            pc['w'] = [held[near.find(p)[1]][1] for p in pc['v']]

    def on(p, off=0.0):                                                    # nearest place on him, lifted off
        q, n, _, _ = T.find_nearest(V(p)); return q + n * off, n

    def out(o, d, off=0.0):                                                # the outermost skin along a ray from inside
        o, d = V(o), V(d).normalized(); h = None; s = o + d * 2.4
        q, n, _, _ = T.ray_cast(s, -d, 2.4)
        return (q + n * off, n) if q is not None else (o + d * 0.7, d)
    def girth(o, d, off=0.0, cap=0.93):                                    # the first skin met going outwards: his trunk and not his arms
        o, d = V(o), V(d).normalized(); q, n, _, _ = T.ray_cast(o, d, 2.4)
        if q is None or (q - o).length > cap:
            return o + d * cap, d
        return q + (n if n.dot(d) > 0 else -n) * off, d
    q0 = len(m.pieces)
    whose = lambda p: 'belly' if p.z < 1.62 and p.y < 0.1 else 'body' if p.z < 1.35 else 'chest'
    for i, z in enumerate(loops):                                          # tied like a roast; three of the strings have gone with the seam
        pts = []
        for k in range(26):
            a = math.pi + math.tau * (k + 0.5) / 26; d = V((math.sin(a), -math.cos(a), 0)); p, n = girth(ax(z), d + V((0, 0, slope(i) * 0.8 * d.x)), 0.012)
            if abs(p.x) > 0.98:
                p.x = math.copysign(0.98, p.x)
            if tear(p) > 1.35:
                pts.append(p)
        whole = len(pts) == 26
        if not whole:
            pts = [pts[0] + V((-0.03, 0.10, -0.13)), pts[0] + V((-0.02, 0.07, -0.02))] + pts + [pts[-1] + V((0.02, 0.07, -0.02)), pts[-1] + V((0.05, 0.09, -0.15))]
        cord(m, pts, 0.028, TWINE, 'chest', CL, closed=whole, w=whose)
    for a in (-52, 52, 140, 222):                                          # and down its length
        cord(m, [girth(ax(z), (math.sin(rad(a)), -math.cos(rad(a)), 0), 0.02)[0] for z in (((1.1, 1.29) if abs(a) < 90 else ()) + (1.42, 1.55, 1.68, 1.81, 1.94, 2.07, 2.2))], 0.024, TWINE, 'chest', CL, n=3, w=whose)
        for z in (1.42, 1.94):
            m.ball(girth(ax(z), (math.sin(rad(a)), -math.cos(rad(a)), 0), 0.03)[0], 0.055, TWINE, 'belly' if z < 1.6 and abs(a) < 90 else 'chest' if z > 1.6 else 'body', mat=CL, sub=1)

    ride(q0)

    def seam(c, axis, R_, n, bone, wide=0.085, lo=0.0, hi=1.0, col=INK):
        """Staples and thread round a joint: a ring about axis through c, dropped on the skin, over a rind of fat."""
        B = basis(axis, (1, 0.2, 0)); rind = []
        for k in range(n):
            a = math.tau * (lo + (hi - lo) * k / n); d = B @ V((math.cos(a), math.sin(a), 0)); q, nn, _, _ = T.ray_cast(V(c) + d * R_, -d, R_)
            if q is None:
                continue
            t = B @ V((0, 0, 1)); t = (t - nn * t.dot(nn)).normalized(); s = 1 if k % 2 else -1; tt = nn.cross(t) * 0.02 * s; w = wide * (1.1 if k % 3 else 0.8)
            m.tube([q - t * w + tt - nn * 0.012, q + nn * 0.036, q + t * w - tt - nn * 0.012], [0.017, 0.023, 0.017], col, bone, fuse=None, mat=CL, n=4, sub=1)
            rind.append(q + nn * 0.004 + t * 0.012 * s)
        if len(rind) > 3:
            cord(m, rind, [0.034 + 0.010 * (k % 2) for k in range(len(rind))], mix(FAT, C('#d89a86'), 0.35), bone, SK, closed=len(rind) == n)
    seam(SHC, (1, 0, -0.05), 0.9, 18, 'armR', 0.12); seam(EL[-1], ELN, 0.8, 13, 'foreR', 0.1); seam(SLC, (1, 0, 0), 0.8, 12, 'armL'); seam(EL[1], ELL, 0.6, 8, 'foreL', 0.07)
    for s, L in ((1, 'L'), (-1, 'R')):
        seam(m.bones['shin' + L][0], (0.1 * s, 0.05, 1), 0.7, 9, 'shin' + L, 0.075)
    for k in range(26):                                                    # gooseflesh on the plucked bits
        a = 0.9 + 2.3999 * k; z = 1.98 + 0.02 * k if k < 14 else 0.66 + 0.022 * (k - 14)
        q, n = out((0, 0.3, z) if k < 14 else m.bones['legR'][0].lerp(m.bones['shinR'][0], 0.2 + 0.05 * (k - 14)), (-abs(math.sin(a)) * (0.9 if k < 14 else 1), math.cos(a), 0.3 if k < 14 else 0), -0.004)
        if tear(q) > 1.5 and q.x > -0.8 and (k >= 14 or q.y > 0):
            m.cone(q, q + n * 0.028, 0.026, 0.008, light(HEN, 0.25), 'chest' if k < 14 else 'legR', n=5, mat=SK, thr=180, cap=False)

    # ---- the head
    ey = {1: HF.p(0.175, -0.34, 0.11), -1: HF.p(-0.165, -0.355, 0.08)}

    def noggin():
        h = 'head'; m.ell(HF.p(0, 0.02, 0.1), (0.42, 0.44, 0.38), PALE, h, rot=HF.R, fuse='x', sub=3); m.ell(HF.p(0, -0.26, -0.08), (0.34, 0.22, 0.2), PALE, h, rot=HF.R, fuse='x')
        m.cap(HF.p(0, -0.36, -0.01), HF.p(0, -0.54, 0.0), 0.16, 0.15, PINK, h, fuse='x')
        for s in (1, -1):
            m.cap(HF.p(0.06 * s, -0.42, 0.19 + 0.02 * s), HF.p(0.34 * s, -0.25, 0.29), 0.085, 0.08, PALE, h, fuse='x'); m.ell(HF.p(0.29 * s, -0.2, -0.1), (0.15, 0.16, 0.14), PALE, h, rot=HF.R, fuse='x')

    def face(p, n):
        d = 0.018 * nz(p, 4, 9) + 0.008 * nz(p, 11, 4)
        for s, r in ((1, 0.135), (-1, 0.09)):
            d -= 0.09 * (1 - _sm(r * 0.6, r * 1.25, (p - ey[s]).length))
            q = HF.R.inverted() @ (p - HF.p(0.062 * s, -0.66, 0.02)); d -= 0.07 * (1 - _sm(0.02, 0.06, math.hypot(q.x * 1.3, q.z * 0.9) + abs(q.y) * 0.2))
        return d

    def facecol(p, n, c):
        k = meat(p, n, c); q = min((p - ey[1]).length / 0.15, (p - ey[-1]).length / 0.11); k = mix(k, INK, 0.92 * (1 - _sm(0.7, 1.15, q))); k = mix(k, C('#c0605a'), 0.45 * (1 - _sm(1.0, 1.7, q)))
        for s in (1, -1):
            k = mix(k, INK, 0.95 * (1 - _sm(0.03, 0.065, (p - HF.p(0.062 * s, -0.64, 0.02)).length)))
        return k
    skin(m, noggin, 2300, 0.021, face, facecol)
    lamp_ = lambda c, r: (lambda p: ramp([(0.0, C('#fff3b8')), (0.35, C('#ffc21e')), (0.72, C('#f0780a')), (1.0, C('#8a2404'))], max(0.0, 1 - (p - c).normalized().dot(HF.d(0, -1, 0.12))) / 0.85))
    c_ = ey[1] + HF.d(0, -0.005, 0); lit(m.ball(c_, (0.125, 0.11, 0.125), GLOW, 'eyes', mat='glow', sub=2), lamp_(c_, 0.12)); m.ball(ey[1] + HF.d(0.01, -0.105, -0.01), 0.036, INK, 'eyes', mat=CL, sub=1)
    c_ = ey[-1] + HF.d(0, 0.02, 0); lit(m.ball(c_, 0.068, GLOW, 'eyes', mat='glow', sub=2), lamp_(c_, 0.07)); m.ball(ey[-1] + HF.d(0.0, -0.045, 0.0), 0.022, INK, 'eyes', mat=CL, sub=1)
    for s in (1, -1):
        rbox(m, HF.p(0.19 * s, -0.42, 0.245 if s > 0 else 0.185), (0.32, 0.1, 0.075), dark(PALE, 0.6), 'head', rot=HF.r((-12, (-13 if s > 0 else 24), 10 * s)), bevel=0.03, mat=SK)
    for k in range(4):                                                     # one brow is stitched on
        o = HF.p(-0.34 + 0.09 * k, -0.42 + 0.03 * (3 - k), 0.31 - 0.03 * k); m.tube([o + HF.d(0, 0, -0.07), o + HF.d(0, -0.03, 0), o + HF.d(0.01, 0, 0.08)], [0.013, 0.016, 0.013], INK, 'head', fuse=None, mat=CL, n=4, sub=1)
    # a jaw too big for it, off something else
    def jawm():
        m.tube([HF.p(-0.4, 0.02, -0.16), HF.p(-0.38, -0.36, -0.36), HF.p(0, -0.6, -0.42), HF.p(0.38, -0.36, -0.36), HF.p(0.4, 0.02, -0.16)], [0.11, 0.115, 0.125, 0.115, 0.11], PORK, 'jaw', fuse='x', n=10, sub=4); m.ell(HF.p(0, -0.26, -0.44), (0.3, 0.3, 0.1), PORK, 'jaw', fuse='x', rot=HF.R)
    def lipd(p, n):                                                        # a lip that has been dragged along the floor: creases across it
        q = HF.R.inverted() @ (p - HF.p(0, -0.1, -0.3)); a = math.atan2(q.x, -q.y); return 0.024 * nz(p, 4, 2) - 0.017 * max(0.0, math.sin(a * 17 + 2.2 * nz(p, 3, 4))) ** 3 * _sm(0.1, -0.1, n.z)
    skin(m, jawm, 1150, 0.02, lipd, region=lambda c, n, base: (ME, LOIN), colf=lambda p, n, c: mix(mix(meat(p, n, c), C('#b8443f'), 0.5 * _sm(-0.1, 0.45, nz(p, 5, 1))), C('#6e1f30'), 0.72 * _sm(0.25, 0.75, n.z)))
    for k in range(6):                                                     # chin whiskers, and thread where it was joined on
        a = rad(-62 + 25 * k); o = HF.p(0.40 * math.sin(a), -0.19 - 0.44 * math.cos(a), -0.45); m.tube([o, o + HF.d(0.03 * math.sin(a), -0.07, -0.05), o + HF.d(0.05 * math.sin(a), -0.09, -0.13)], [0.016, 0.012, 0.004], INK, 'jaw', fuse=None, mat=CL, n=4, sub=1)
    for s in (1, -1):
        for k in range(3):
            o = HF.p(0.49 * s, -0.10 - 0.11 * k, -0.22 - 0.06 * k); m.tube([o + HF.d(-0.02 * s, 0, 0.09), o + HF.d(0.02 * s, 0, 0), o + HF.d(-0.02 * s, 0, -0.09)], [0.014, 0.019, 0.014], INK, 'jaw', fuse=None, mat=CL, n=4, sub=1)
    m.ell(HF.p(0, -0.26, -0.24), (0.26, 0.24, 0.07), C('#a8303a'), 'jaw', rot=HF.r((6, 0, 0)), fuse=None, mat=ME, sub=2); lit(m.ball(HF.p(0, -0.08, -0.2), (0.24, 0.1, 0.1), GLOW, 'jaw', mat='glow', sub=2), lambda p: ramp([(0.0, C('#ffb52a')), (0.6, C('#e0480a')), (1.0, C('#6a1204'))], abs((HF.R.inverted() @ (p - HF.p(0, -0.08, -0.2))).x) / 0.2))
    for k, (x, L, r) in enumerate(((-0.33, 0.3, 0.06), (-0.22, 0.12, 0.045), (-0.12, 0.17, 0.05), (0.0, 0.1, 0.045), (0.1, 0.14, 0.045), (0.21, 0.11, 0.045), (0.32, 0.24, 0.058))):
        o = HF.p(x, -0.64 + 2.4 * x * x, -0.32 + 0.2 * abs(x)); m.cone(o, o + HF.d(-0.12 * x, -0.12, 1).normalized() * L, r, 0.012, BNL if k % 3 else BN, 'jaw', n=6, mat=BO)
    for k, x in enumerate((-0.2, -0.1, 0.02, 0.13, 0.23)):
        o = HF.p(x, -0.43 + 1.2 * x * x, -0.17); m.cone(o, o + HF.d(0, -0.1, -1) * (0.1 + 0.05 * (k % 2)), 0.04, 0.008, BNL, 'head', n=5, mat=BO)
    for s, b in ((1, 'earL'), (-1, 'earR')):                               # pig's ears, one with the tag still in
        e = [HF.p(0.3 * s, 0.04, 0.2), HF.p(0.5 * s, 0.02, 0.27), HF.p(0.72 * s, -0.08, 0.22), HF.p(0.9 * s, -0.26, 0.06)]; ER = HF.r((-8, 18 * s, -14 * s))

        def ear(e=e, b=b, ER=ER, c=PINK if s > 0 else PALE):
            m.ell(e[1], (0.25, 0.075, 0.21), c, b, rot=ER, fuse='x'); m.ell(e[2], (0.2, 0.07, 0.16), c, b, rot=ER, fuse='x'); m.cap(e[2], e[3], 0.085, 0.035, c, b, fuse='x')
        ec = e[1].lerp(e[2], 0.45) + HF.d(0, -0.09, 0)
        cup = lambda p, ec=ec: 1 - _sm(0.10, 0.23, V((0.75 * (p - ec).x, 1.2 * (p - ec).y, (p - ec).z)).length)
        skin(m, ear, 330, 0.022, lambda p, n, cup=cup: -0.055 * cup(p) * max(0, -n.y) + 0.01 * nz(p, 7), lambda p, n, c, cup=cup: mix(meat(p, n, c), C('#a83c44'), 0.85 * cup(p) * max(0, -n.y)))
        dangle(m, [b], e[3], freq=3.2, damp=0.16, hang=0.0, lim=30)
    f = Fr(HF.p(0.66, -0.2, 0.12), HF.r((-6, 0, 12))); plate(m, f, [(-0.1, -0.24), (0.1, -0.24), (0.1, 0), (-0.1, 0)], 0.022, YEL, 'earL', 0.006, mat=CL); txt(m, Fr(f.p(0, -0.022, -0.19), f.R), '40', 0.13, INK, 'earL', mat=CL, lift=0.008, w=0.15, th=0.024)
    # the paper hat: standards are standards
    QF = Fr(HF.p(0.06, 0.06, 0.41), HF.r((-6, 13, 9)))
    rings(m, QF.o, QF.d(0, 0, 1), [(0.33, 0), (0.35, 0.01), (0.35, 0.08), (0.345, 0.085), (0.345, 0.15), (0.34, 0.155), (0.335, 0.25), (0.31, 0.27), (0.29, 0.21), (0, 0.2)], [WHT, WHT, WHT, BLUE, WHT, WHT, WHT, dark(WHT, 0.8), WHT], WHT, 'hat', n=18, mat=CL, x=QF.d(1, 0, 0), sq=1.2, thr=40, cap=False)
    txt(m, Fr(QF.p(0, -0.415, 0.165), QF.R), 'MEAT', 0.075, BLOOD, 'hat', mat=CL, lift=0.012, th=0.017, w=0.3)

    # ---- a rack of ribs up its back. The butcher frilled them; one has snapped and one has lost its frill since
    for s in (1, -1):
        for k in range(4 if s > 0 else 3):
            y0 = 0.18 + 0.18 * k; z0 = 2.5 - 0.16 * max(0, k - 1) ** 1.25; p, n = on((0.55 * s - 0.05, y0 + 0.1, z0 - 0.04), -0.06); L = (0.62, 0.92, 0.80, 1.0, 0.52)[k] if s > 0 else (0.5, 0.78, 1.08, 0.72, 0.66)[k]
            snap = s < 0 and k == 0; bare = s > 0 and k == 2; ln = (0.0, 0.08, -0.12, 0.05, -0.06)[k] * s
            d = V((0.62 * s + ln, 0.10 + 0.14 * k + 0.08 * ((k + (s > 0)) % 2), 0.9 - 0.12 * k)).normalized(); e = p + d * L * (0.5 if snap else 1) + V((-0.10 * s, 0.05, 0.16)) * (0.2 if snap else 1); b = 'rb%d%s' % (k, 'L' if s > 0 else 'R'); m.bone(b, p, 'ribs')
            r = 1.0 + 0.12 * ((k * 2 + (s > 0)) % 3 - 1); mid = p.lerp(e, 0.5) + V((0.09 * s, 0, 0))
            m.tube([p, mid, e], [0.088 * r, 0.068 * r, 0.062 * r], BN, b, fuse=None, mat=BO, n=6, sub=2)
            rings(m, p + d * 0.03, d, [(0.135, -0.05), (0.125, 0.02), (0.08, 0.05)], None, BEEFD, b, n=7, mat=SK, thr=100)
            t = (e - mid).normalized(); B = basis(t)
            if snap:                                                       # splinters round a dark hollow
                for q in range(5):
                    a = math.tau * q / 5; u = B @ V((math.cos(a), math.sin(a), 0)); m.cone(e + u * 0.035 - t * 0.03, e + u * 0.05 + t * (0.07 + 0.07 * (q * 2 % 3)), 0.034, 0.0, BNL, b, n=4, mat=BO)
                m.ball(e + t * 0.01, 0.04, OLD, b, mat=SK, sub=1); continue
            m.ball(e + t * 0.02, 0.075 * r, BNL, b, mat=BO, sub=1)
            if bare:
                continue
            rings(m, e - t * 0.16, t, [(0.075, 0), (0.092, 0.02), (0.092, 0.1), (0.075, 0.12)], [WHT, BLOOD if k % 2 else BLUE, WHT], WHT, b, n=7, mat=CL)
            for q in range(7):
                a = math.tau * q / 7; r1 = B @ V((math.cos(a), math.sin(a), 0)); r2 = B @ V((math.cos(a + 0.7), math.sin(a + 0.7), 0)); o = e - t * 0.05; h = 0.1 + 0.03 * ((q + k) % 3)
                m.fin([o + r1 * 0.07, o + r2 * 0.07, o + (r1 + r2) * 0.085 + t * h, o + (r1 + r2) * 0.1 - t * 0.02], 0.014, WHT, b, mat=CL)
    # ---- the burst seam: backbone, whatever is alight in there, and the butcher's staples that hold the rest shut
    AMB = [(0.0, C('#fff0a0')), (0.22, C('#ffc64a')), (0.5, C('#f58a12')), (0.8, C('#b22c06')), (1.0, C('#3a0604'))]; q1 = len(m.pieces)

    def bed(s, off=0.0, x=0.0):                                            # the bottom of the tear at an angle, or his hide beside it
        d = V((0, math.cos(rad(s)), math.sin(rad(s)))); q, n, _, _ = T.ray_cast(SC + X * (WX(s) + x) + d * 2.2, -d, 2.6); return q + n * off, n
    NG = 17; vs, fs, vc = [], [], []                                       # what is alight in there: a strip along both sides of the backbone
    for i in range(NG):
        s = -27 + 120 * i / (NG - 1); wd = 0.175 * math.sin(math.pi * (i + 0.5) / NG) ** 0.6
        for j in range(5):
            x = wd * (j - 2) / 2; p, n = bed(s, 0.03 if j in (0, 4) else 0.045, x); vs.append(p); vc.append(ramp(AMB, abs(j - 2) / 2 * 0.58 + 0.40 + 0.5 * nz(p, 6, 6) + 0.25 * abs(i / (NG - 1) * 2 - 1) ** 3))
    for i in range(NG - 1):
        for j in range(4):
            a = 5 * i + j; fs.append([a, a + 1, a + 6, a + 5])
    nn = (vs[fs[20][1]] - vs[fs[20][0]]).cross(vs[fs[20][2]] - vs[fs[20][0]]); fs = fs if nn.dot(vs[fs[20][0]] - SC) > 0 else [f[::-1] for f in fs]
    fire = push(m, vs, fs, WHITE_, 'ember', 'glowv', 180); fire['vc'] = [list(c) for c in vc]; fire['tint'] = 0.0
    for k, s in enumerate((-22, -3, 16, 35, 54, 72, 88)):                  # his backbone, standing clear of it
        p, n = bed(s, 0.10); u = (0.9, 1.08, 1.2, 1.22, 1.14, 0.98, 0.76)[k]; B = basis(n, X); f = Fr(p, B); q0 = len(m.pieces)
        m.ell(p, (0.115 * u, 0.085 * u, 0.09), C('#ffeec4'), 'chest', rot=B, fuse=None, mat=BO, sub=1)
        for s_ in (1, -1):
            m.tube([f.p(0.06 * s_, 0, 0.01), f.p(0.13 * s_ * u, 0.02 * (1 if k % 2 else -1), 0.05), f.p(0.19 * s_ * u, 0.03 * (1 if k % 2 else -1), 0.045)], [0.04, 0.027, 0.032], BNL, 'chest', fuse=None, n=5, mat=BO, sub=1)
        m.cone(f.p(0, 0, 0.04), f.p(0, (B.inverted() @ V((0, 0, -1))).y * 0.07, 0.04 + 0.15 * u), 0.05 * u, 0.018, BNL, 'chest', n=5, mat=BO)
        for pc in m.pieces[q0:]:
            pc['grime'] = 0.2
    STF = C('#3b3a42')
    for k, s in enumerate((3, 45, 79)):                                    # the butcher's staples: black iron, and the hide is sore where they went in
        h = 0.40 - 0.03 * k; tl_ = 3 if k % 2 else -3; (a, na), (b, nb_), (la, lna), (lb, lnb) = bed(s - tl_, 0, -h), bed(s + tl_, 0, h), bed(s - tl_ * 0.8, 0, -h * 0.76), bed(s + tl_ * 0.8, 0, h * 0.76)
        up = V((0, math.cos(rad(s)), math.sin(rad(s)))); top = max((q - a).dot(up) - (b - a).dot(up) * u for q, u in ((la, 0.12), (lb, 0.88))) + 0.075; ar, br = a + up * top, b + up * top; m.tube([a - up * 0.05, ar, ar.lerp(br, 0.06) + up * 0.03, ar.lerp(br, 0.5) + up * 0.055, ar.lerp(br, 0.94) + up * 0.03, br, b - up * 0.05], 0.036, STF, 'chest', fuse=None, mat=FE, n=4, sub=1, thr=40)
        for q, n in ((a, na), (b, nb_)):
            m.ell(q, (0.085, 0.07, 0.03), C('#8e1420'), 'chest', rot=basis(n), fuse=None, mat=SK, sub=1)
    for k, s in enumerate((108, 115, 122, 129)):                           # and thread where the two hides were drawn together in front
        (a, na), (c, nc), (b, nb_) = bed(s - 2, 0, -0.15), bed(s, 0, 0.0), bed(s + 2, 0, 0.15); m.tube([a - na * 0.02, a.lerp(c, 0.45) + na * 0.05, c + nc * 0.045, b.lerp(c, 0.45) + nb_ * 0.05, b - nb_ * 0.02], [0.016, 0.024, 0.024, 0.024, 0.016], INK, 'chest', fuse=None, mat=CL, n=4, sub=1)
    for s, x, dirs in ((92, 0.30, ((0.13, -7), (0.25, -4), (0.36, -13), (0.45, -10))), (60, 0.36, ((0.1, 6), (0.2, 3), (0.27, 13))), (70, -0.40, ((-0.09, 8), (-0.2, 5), (-0.3, 16))), (97, -0.28, ((-0.1, 5), (-0.2, 2), (-0.3, 11), (-0.4, 9))), (30, 0.36, ((0.08, 8), (0.18, 5), (0.25, 13)))):
        c = [(0, 0)] + list(dirs); c = [q for a, b in zip(c, c[1:]) for q in (a, ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 1.5))] + [c[-1]]
        cord(m, [bed(s + ds, -0.006, x + dx)[0] for dx, ds in c], [0.026 * (1 - 0.8 * i / (len(c) - 1)) for i in range(len(c))], C('#6a3a5e'), 'hump', SK, n=3)
    ride(q1); fire['w'] = [{'ember': 1.0}] * len(fire['v'])                 # it goes out when he does

    # ---- the steak on its shoulder: a clean cut, bone in
    sn_ = V((-0.42, -0.62, 0.68)).normalized(); p, _ = out(SH[-1] + V((0, 0, 0.08)), sn_, 0.0); KF = Fr(p - sn_ * 0.10, basis(V((0.2, 0.55, 0.62)), V((1, -0.5, 0)))); sg = -1 if KF.d(0, 1, 0).dot(sn_) > 0 else 1
    KF = Fr(KF.o, KF.R if sg > 0 else KF.r((0, 0, 180)))
    ol = [(0.40 * math.cos(a) * (1 + 0.16 * math.sin(2 * a + 0.6) + 0.05 * math.sin(5 * a)), 0.36 * math.sin(a) * (1 + 0.10 * math.cos(3 * a))) for a in [math.tau * k / 26 for k in range(26)]]
    plate(m, KF, ol, 0.17, FAT, 'armR', 0.035, mat=SK); plate(m, Fr(KF.p(0, -0.15, 0), KF.R), [(x * 0.86, z * 0.86) for x, z in ol], 0.04, BEEF, 'armR', 0.012, mat=ME)
    ST = Fr(KF.p(0, -0.19, 0), KF.R)
    flat(m, ST, [[(x * 0.24 + a_ * 0.86, z * 0.13 + b_ * 0.86) for x, z in ((-0.55, 0.0), (-0.3, -0.24), (0.1, -0.32), (0.45, -0.16), (0.6, 0.06), (0.3, 0.2), (-0.1, 0.24))] for a_, b_ in ((0.18, 0.18), (-0.2, 0.2), (0.2, -0.17), (-0.24, -0.13), (0.02, 0.24))] + [[(-0.33, 0.03), (-0.1, -0.02), (-0.08, 0.02), (-0.3, 0.08)], [(0.1, -0.03), (0.3, 0.04), (0.28, 0.08), (0.08, 0.02)]], FAT, 'armR', SK, 0.008)
    plate(m, ST, [(-0.17, 0.08), (-0.05, 0.05), (-0.035, -0.18), (0.035, -0.19), (0.05, 0.05), (0.17, 0.09), (0.15, 0.15), (-0.15, 0.145)], 0.03, BNL, 'armR', 0.012, mat=BO)

    def stamp(c, d, up, s, words, bone, col=PURP):                         # the inspector's stamp, wrapped on the skin
        d = V(d).normalized(); B = basis(V(up), V(up).cross(-d)); B = B if (B @ V((0, -1, 0))).dot(d) > 0 else basis(V(up), V(up).cross(d)); c = V(c)

        def fn(v):
            o = c + B @ V((v.x * s, 0, v.z * s)); h = [q.dot(d) for q in (T.ray_cast(o + B @ V((a, 0, b_)) + d * 1.4, -d, 2.4)[0] for a, b_ in ((0, 0), (0.05, 0), (-0.05, 0), (0, 0.05), (0, -0.05), (0.035, 0.035), (-0.035, -0.035))) if q is not None]
            return o + d * ((max(h) - o.dot(d) + 0.022) if h else 0.4)     # over the ridges of the muscle and not under them
        I_ = Fr((0, 0, 0)); N = 22; ring = []
        for r0, r1 in ((0.30, 0.335), (0.25, 0.262)):
            for k in range(N):
                a, b_ = math.tau * k / N, math.tau * (k + 1) / N; ring.append([(r0 * math.cos(a), r0 * math.sin(a)), (r1 * math.cos(a), r1 * math.sin(a)), (r1 * math.cos(b_), r1 * math.sin(b_)), (r0 * math.cos(b_), r0 * math.sin(b_))])
        flat(m, I_, ring, col, bone, SK, 0, fn)
        p0 = len(m.pieces); nr = 20; rr = [(0.0, 0.0)] + [(q * (1 + 0.03 * math.sin(5 * math.tau * k / nr)) * math.cos(math.tau * k / nr), q * (1 + 0.03 * math.sin(5 * math.tau * k / nr)) * math.sin(math.tau * k / nr)) for q in (0.2, 0.375) for k in range(nr)]      # scraped down to the fat first, so that it can be read
        pc = push(m, [fn(V((x, 0, z))) - d * 0.012 for x, z in rr], [[0, 1 + k, 1 + (k + 1) % nr] for k in range(nr)] + [[1 + k, 1 + nr + k, 1 + nr + (k + 1) % nr, 1 + (k + 1) % nr] for k in range(nr)], FAT, bone, SK, 180, grime=0.2); pc['vc'] = [list(FAT)] * (nr + 1) + [list(C('#d79a80'))] * nr
        a, b_, c_ = (pc['v'][i] for i in pc['f'][0]); pc['f'] = pc['f'] if (b_ - a).cross(c_ - a).dot(d) > 0 else [f[::-1] for f in pc['f']]
        for w, z, h, wd in words:
            txt(m, Fr((0, 0, 0)), w, h, col, bone, mat=SK, th=h * 0.2, w=wd, lift=0, fn=lambda v, z=z: fn(Vector((v.x, 0, v.z + z))))
    SOFT = {'U': [(0, 1.5, 0, .35), (0, .35, .3, 0), (.3, 0, .7, 0), (.7, 0, 1, .35), (1, .35, 1, 1.5)], 'S': [(1, 1.2, .72, 1.5), (.72, 1.5, .25, 1.5), (.25, 1.5, 0, 1.25), (0, 1.25, .08, .95), (.08, .95, .92, .55), (.92, .55, 1, .28), (1, .28, .75, 0), (.75, 0, .28, 0), (.28, 0, 0, .3)],
            'G': [(1, 1.2, .7, 1.5), (.7, 1.5, .3, 1.5), (.3, 1.5, 0, 1.15), (0, 1.15, 0, .35), (0, .35, .3, 0), (.3, 0, 1, 0), (1, 0, 1, .7), (1, .7, .55, .7)], 'O': [(.3, 0, 0, .35), (0, .35, 0, 1.15), (0, 1.15, .3, 1.5), (.3, 1.5, .7, 1.5), (.7, 1.5, 1, 1.15), (1, 1.15, 1, .35), (1, .35, .7, 0), (.7, 0, .3, 0)],
            'B': [(0, 0, 0, 1.5), (0, 1.5, .7, 1.5), (.7, 1.5, .9, 1.15), (.9, 1.15, .7, .8), (.7, .8, 0, .8), (.7, .8, 1, .4), (1, .4, .7, 0), (.7, 0, 0, 0)]}
    hard = dict(monlib_d.FONT); monlib_d.FONT.update(SOFT); VIO = C('#6a2fb4')      # a rubber stamp has round letters
    stamp(SH[-1].lerp(EL[-1], 0.50), (-0.90, -0.12, 0.42), (0.25, 0.1, 1), 0.80, (('GRADE', 0.05, 0.12, 0.42), ('F', -0.19, 0.2, 0.2)), 'armR', VIO)
    q0 = len(m.pieces)

    def brand(v, off=0.028):                                                          # laid over the hills of the skin and never under one
        d = V((-math.sin(v.x), math.cos(v.x), 0)); o = V((0, 0.05, 1.235 + v.z)); R_ = max((girth(o + V((0, 0, dz)), (-math.sin(v.x + da), math.cos(v.x + da), 0), 0.0)[0] - o - V((0, 0, dz))).length for da, dz in ((0, 0), (0.05, 0), (-0.05, 0), (0.1, 0), (-0.1, 0), (0, 0.04), (0, -0.04))); return o + d * (R_ + off)                   # across the rump, between two strings, where the party gets to read it
    pc = paint_mesh(m, [(-0.58 + 1.16 * i / 10, z + (0.018 * math.sin(i * 2.3) if j in (0, 3) else 0)) for j, z in enumerate((-0.215, -0.09, 0.07, 0.20)) for i in range(11)], [[11 * j + i, 11 * j + i + 1, 11 * j + i + 12, 11 * j + i + 11] for j in range(3) for i in range(10)], [FAT if 0 < i < 10 and 0 < j < 3 else mix(FAT, C('#cf8d74'), 0.45) for j in range(4) for i in range(11)], 'body', SK, lambda v: brand(v, 0.012))
    a, b_, c_ = (pc['v'][i] for i in pc['f'][14][:3]); pc['f'] = pc['f'] if (b_ - a).cross(c_ - a).y > 0 else [f[::-1] for f in pc['f']]
    for w, dz, wd in (('USE BY', 0.018, 0.68), ('AGES AGO', -0.145, 0.90)):
        txt(m, Fr((0, 0, 0)), w, 0.128, VIO, 'body', mat=SK, th=0.031, w=wd, gap=0.42, lift=0, fn=lambda v, dz=dz: brand(Vector((v.x, 0, v.z + dz))))
    flat(m, Fr((0, 0, 0)), [[(x0, z0), (x1, z0), (x1, z1), (x0, z1)] for q in range(6) for x0, x1 in [(-0.51 + 0.17 * q, -0.34 + 0.17 * q)] for z0, z1 in ((0.163, 0.18), (-0.19, -0.173))] + [[(x, -0.19), (x + 0.022, -0.19), (x + 0.022, 0.18), (x, 0.18)] for x in (-0.53, 0.508)], VIO, 'body', SK, 0, brand)
    monlib_d.FONT.clear(); monlib_d.FONT.update(hard)
    ride(q0)

    # ---- the cleaver it grew
    CF = Fr(WR[-1] + CD * 0.12, CB)
    sculta(m, 'gristle_cleaver', CF, 'handR', {'blade': STL, 'rib': IRON, 'guard': RUST}, FE, scale=(1.18, 1.25, 1.12), ew=0.02)
    def fleck(fn, x, z, r, bone, mat, flip=False, w=None, col=WET):
        vs = [(x, z)] + [(x + r * (1 + 0.25 * math.sin(3 * k + x * 40)) * math.cos(math.tau * k / 7), z + r * 1.15 * math.sin(math.tau * k / 7)) for k in range(7)]
        paint_mesh(m, vs, [([0, 1 + k, 1 + (k + 1) % 7][::-1 if flip else 1]) for k in range(7)], [col] + [OLD] * 7, bone, mat, fn, w)
    EDGE = [(0.24, -0.60), (0.44, -0.61), (0.50, -0.55), (0.56, -0.62), (0.90, -0.60), (0.97, -0.53), (1.02, -0.60), (1.30, -0.56), (1.40, -0.36)]

    def keen(z):                                                           # the cutting edge, x at a height up the blade
        z = z / 1.12
        for (a, xa), (b, xb) in zip(EDGE, EDGE[1:]):
            if z <= b:
                return 1.18 * (xa + (xb - xa) * max(0.0, z - a) / (b - a))
        return 1.18 * EDGE[-1][1]
    wide_ = lambda z, sd: 0.10 + 0.13 * abs(math.sin(z * 5.2 + sd)) ** 0.8 + 0.035 * math.sin(z * 17 + 2 * sd)
    for sy in (-1, 1):                                                     # what it has been used for: a dried tide along the edge, and the runs that fed it
        face = lambda v, sy=sy: CF.p(v.x, sy * (0.063 if v.x > -0.69 else 0.052), v.z); N = 34 if sy < 0 else 18; vs, vc, fs = [], [], []
        for i in range(N + 1):
            z = 0.30 + 1.19 * i / N; x0 = keen(z) - 0.002; w_ = wide_(z, 1.0 if sy < 0 else 3.0) * _sm(0.0, 0.10, i / N) ** 0.5 * _sm(1.0, 0.9, i / N) ** 0.5 + 0.02
            for q, cl in ((0.0, DRY), (0.3, OLD), (0.82, WET), (1.0, LIP)):
                vs.append((x0 + w_ * q, z)); vc.append(cl)
        for i in range(N):
            for q in range(3):
                a = 4 * i + q; f = [a, a + 1, a + 5, a + 4]; fs.append(f if sy < 0 else f[::-1])
        paint_mesh(m, vs, fs, vc, 'handR', FE, face)
        for z, x1, w_ in (((0.42, -0.30, 0.045), (0.63, -0.12, 0.05), (0.80, -0.33, 0.035), (1.08, -0.08, 0.05), (1.22, -0.27, 0.04)) if sy < 0 else ((0.6, -0.2, 0.05), (1.0, -0.1, 0.045))):
            pc = run_(m, lambda v, z=z: face(Vector((v.z, 0, z + v.x + 0.05 * (x1 - v.z)))), 0.0, keen(z) + 0.12, x1, -w_, 'handR', FE)
            if sy < 0:
                pc['f'] = [f[::-1] for f in pc['f']]
        for x, z, r in ((-0.02, 0.5, 0.022), (0.03, 0.78, 0.016), (-0.17, 0.95, 0.026), (0.0, 1.25, 0.014), (-0.22, 0.7, 0.015), (0.07, 1.04, 0.011))[:6 if sy < 0 else 3]:
            fleck(face, x, z, r, 'handR', FE, flip=sy > 0)
    for z, L, r in ((0.40, 0.10, 0.018), (0.55, 0.17, 0.024), (0.80, 0.08, 0.016), (0.99, 0.21, 0.026), (1.23, 0.12, 0.02), (1.42, 0.07, 0.015)):      # and what still hangs off it
        o = CF.p(keen(z) + 0.02, 0, z); m.tube([o, o + V((0, 0, -L * 0.6)), o + V((0, 0, -L)), o + V((0, 0, -L * 1.12))], [r * 0.8, r * 0.45, r, r * 0.5], WET if L > 0.1 else OLD, 'handR', fuse=None, mat=SK, n=5, sub=1)
    for k in range(3):                                                     # veins that hold it on
        a = rad(40 + 120 * k); q = [WR[-1] + CB @ V((0.2 * math.cos(a), 0.2 * math.sin(a), z)) for z in (-0.08, 0.1)] + [CF.p(-0.14 + 0.13 * k, 0.075 * (1 if k % 2 else -1), 0.24), CF.p(-0.2 + 0.18 * k, 0.07 * (1 if k % 2 else -1), 0.46)]
        m.tube(q, [0.05, 0.05, 0.035, 0.012], BEEF, 'handR', fuse=None, mat=SK, n=5, sub=2)
    for k in range(3):                                                     # fingers that no longer do anything
        o = WR[-1] + CB @ V((-0.2 + 0.05 * k, -0.17 - 0.02 * k, 0.02 + 0.11 * k)); m.tube([o, o + CB @ V((-0.05, -0.12, 0.03)), o + CB @ V((-0.12, -0.1, 0.04))], [0.055, 0.05, 0.035], PORK, 'handR', fuse=None, mat=SK, n=6, sub=2)

    # ---- the hook arm
    d2 = (WR[1] - EL[1]).normalized(); w = WR[1]
    for o, r in ((-0.26, 0.225), (-0.02, 0.2)):
        rings(m, w + d2 * o, d2, [(r * 0.8, 0), (r, 0.015), (r, 0.12), (r * 0.8, 0.135)], None, IRON, 'foreL', n=12, mat=FE, ew=0.03)
        for k in range(6):
            a = math.tau * k / 6; m.ball(w + d2 * (o + 0.068) + basis(d2) @ V((r * math.cos(a), r * math.sin(a), 0)), 0.03, STL, 'foreL', mat=FE, sub=1)
    HB = Fr(w + d2 * 0.12, basis(d2, V((0, 0, 1)))); m.cyl(HB.o, HB.p(0, 0, 0.16), 0.13, RUST, 'handL', n=10, mat=FE, bevel=0.03); m.torus(HB.p(0, 0, 0.26), 0.12, 0.05, IRON, 'handL', rot=HB.r((90, 0, 0)), n=12, m=6, mat=FE)
    m.bone('hook', HB.p(0, 0, 0.36), 'handL'); hk = [(0, 0.32), (0.0, 0.62), (0.16, 0.88), (0.10, 1.2), (-0.24, 1.32), (-0.52, 1.12), (-0.56, 0.78), (-0.44, 0.62)]
    m.torus(HB.p(0, 0, 0.4), 0.1, 0.045, STL, 'hook', rot=HB.r((90, 0, 90)), n=10, m=5, mat=FE)
    pc = m.tube([HB.p(x, 0, z + 0.16) for x, z in hk], [0.062, 0.07, 0.085, 0.095, 0.095, 0.085, 0.06, 0.008], STL, 'hook', fuse=None, mat=FE, n=8, sub=3); nr = (len(pc['v']) - 2) // 8
    pc['vc'] = [list(ramp([(0.0, STL), (0.60, STL), (0.70, mix(STL, OLD, 0.6)), (0.78, WET), (0.9, OLD), (1.0, DRY)], (min(i // 8, nr - 1) / (nr - 1) if i < 8 * nr else 0.0 if i == 8 * nr else 1.0) + 0.09 * nz(q, 6, 3) + 0.05 * nz(q, 15, 8))) for i, q in enumerate(pc['v'])]
    o = min(pc['v'][8 * (nr * 3 // 4):8 * nr], key=lambda q: q.z); m.tube([o + V((0, 0, 0.02)), o + V((0, 0, -0.07)), o + V((0, 0, -0.13)), o + V((0, 0, -0.16))], [0.03, 0.013, 0.028, 0.012], WET, 'hook', fuse=None, mat=SK, n=5, sub=1)
    # the chain that used to hold it up: wound round the arm, over the shoulder, down the back, still with its ham
    q = [EL[1].lerp(WR[1], u) + basis(d2) @ V((0.24 * math.cos(a), 0.24 * math.sin(a), 0)) for u, a in [(0.62 - 0.07 * k, 1.05 * k) for k in range(7)]]; chain2(m, q, 0.085, 0.032, IRON, 'foreL', mat=FE)
    cp = [out(V((0, 0.05, 2.15 - 0.08 * k)), (math.sin(a), -math.cos(a), 0.45 - 0.16 * k), 0.05)[0] for k, a in [(k, rad(66 - 21 * k)) for k in range(7)]]; chain2(m, cp, 0.10, 0.037, IRON, 'chest', mat=FE)
    hc = [V((0.62, 0.52, 2.42)), V((0.86, 0.86, 2.2)), V((0.94, 0.98, 1.82)), V((0.96, 1.0, 1.46)), V((0.96, 1.0, 1.12))]
    for k in range(4):
        m.bone('ch%d' % k, hc[k], 'chest' if k == 0 else 'ch%d' % (k - 1))
    chain2(m, hc, 0.10, 0.037, IRON, bones=['ch0', 'ch1', 'ch2', 'ch3'], mat=FE); dangle(m, ['ch1', 'ch2', 'ch3'], V((0.96, 1.0, 0.6)), freq=1.3, damp=0.55, lim=80, floor=0.3)
    hm = lambda x, y, z: hc[4] + V((x, y, z)); m.torus(hm(0, 0, -0.04), 0.09, 0.03, STL, 'ch3', rot=(90, 0, 0), n=9, m=4, mat=FE)
    rings(m, hm(0, 0, -0.1), (0, 0.05, -1), [(0.05, 0), (0.055, 0.1), (0.13, 0.16), (0.24, 0.32), (0.27, 0.46), (0.2, 0.62), (0.0, 0.68)], [BNL, BEEF, C('#c9694a'), C('#b2523a'), C('#c9694a'), C('#8f3a2a')], BEEF, 'ch3', n=15, mat=SK, thr=100)
    for a in (0.4, 0.4 + math.pi / 2, 0.4 + math.pi, 0.4 + 1.5 * math.pi):    # in its net
        cord(m, [hm(r * math.cos(a), r * math.sin(a), -0.1 - h) for r, h in ((0.14, 0.15), (0.25, 0.32), (0.282, 0.46), (0.21, 0.625), (0.02, 0.69))], 0.014, TWINE, 'ch3', CL, n=3)
    m.ball(hm(0, 0, -0.08), 0.075, BNL, 'ch3', mat=BO, sub=1); m.torus(hm(0, 0, -0.44), 0.262, 0.018, TWINE, 'ch3', n=14, m=4, mat=CL)

    # ---- what it wears under the apron, thank goodness
    for s, L in ((1, 'L'), (-1, 'R')):
        a, b = m.bones['leg' + L][0] + V((0, 0, 0.12)), m.bones['shin' + L][0]; d = b - a; rings(m, a - V((0.03 * s, 0, 0.03)), d, [(0.37, 0), (0.43, 0.10), (0.455, 0.24), (0.42, 0.34), (0.45, 0.40), (0.37, 0.39)], [C('#8b7552'), C('#97805a'), C('#7f6846'), TWINE, C('#4a3828')], C('#8b7552'), 'leg' + L, n=13, mat=CL, thr=100, cap=False)
    # ---- apron, under strain: cloth in folds, dark on the inside, its hem worn ragged
    NU, NB, NS = 24, 5, 6

    def ap(i, j, off=0.0):
        u = -1 + 2 * i / NU
        if j <= NB:
            k = j / NB; z = 1.92 - 0.8 * k; w_ = 0.36 + 0.42 * _sm(0.2, 0.75, k); a = u * w_ * 1.12; q, n = girth(ax(z), (math.sin(a), -math.cos(a), 0), 0.1, 1.06); return q + n * (off + 0.012 * k * math.sin(u * 15.7 + 0.6))
        k = (j - NB) / NS; q = ap(i, NB, off); L = 0.53 + 0.04 * math.sin(u * 5.5 + 1) - 0.15 * abs(u) ** 3 - 0.17 * max(0.0, 1 - abs(u + 0.08) / 0.26) + 0.03 * math.sin(i * 2.4) * k - (0.15 if i in (7, 18) and j == NB + NS else 0.0)
        fd = V((0.55 * u, -1, 0)).normalized(); fold = 0.075 * k ** 0.7 * math.sin(u * 15.7 + 0.6 + 0.5 * k)
        return q + V((0.13 * u * k + 0.02 * math.cos(u * 15.7) * k, -0.31 * k ** 0.85 + 0.09 * u * u * k, -L * k)) + fd * fold
    m.bone('ap0', ap(NU // 2, NB), 'belly'); m.bone('ap1', ap(NU // 2, NB + 2), 'ap0')
    HANG = [{'chest': 1.0}, {'chest': 0.7, 'belly': 0.3}, {'chest': 0.35, 'belly': 0.65}, {'belly': 1.0}, {'belly': 1.0}, {'belly': 1.0}, {'belly': 0.4, 'ap0': 0.6}, {'ap0': 1.0}, {'ap0': 0.5, 'ap1': 0.5}, {'ap1': 1.0}, {'ap1': 1.0}, {'ap1': 1.0}]
    pc = grid(m, ap, NU, NB + NS, WHT, 'belly', CL, 0.022, colf=lambda i, j: WHT if (i // 3) % 2 else BLUE, inner=C('#5a5048'), w=lambda i, j: HANG[j])
    pc['f'], pc['fc'], pc['e'] = map(list, zip(*[q for q in zip(pc['f'], pc['fc'], pc['e']) if q[2] or q[1] != C('#5a5048') or max(pc['v'][i].z for i in q[0]) < 1.14]))      # nobody sees the inside of the bib
    vn = [Vector() for _ in pc['v']]
    for f, e in zip(pc['f'], pc['e']):
        if not e:
            n = (pc['v'][f[1]] - pc['v'][f[0]]).cross(pc['v'][f[2]] - pc['v'][f[0]])
            for i in f:
                vn[i] += n
    ix, vs, fs, vc, nn, wl = {}, [], [], [], [], []                         # paint by corner, so a stain runs across the stripes and the stripes keep their edge
    for f, c, e in zip(pc['f'], pc['fc'], pc['e']):
        q = []
        for i in f:
            c_ = c or dark(WHT, 0.7)
            if (i, c_) not in ix:
                ix[i, c_] = len(vs); p = pc['v'][i]; vs.append(p); nn.append(vn[i].normalized() if vn[i].length > 0 else -Y); wl.append(pc['w'][i])
                low = _sm(1.0, 0.45, p.z + 0.10 * nz(p, 3, 7)); k = mix(c_, C('#7a5a3c'), 0.6 * low); k = mix(k, C('#c4a06a'), 0.4 * _sm(0.1, 0.4, nz(p, 2.4, 12))); vc.append(mix(k, OLD, 0.75 * _sm(0.12, 0.4, nz(p, 2.6, 41)) * _sm(1.05, 0.5, p.z)))
            q.append(ix[i, c_])
        fs.append(q)
    pc.update(v=vs, f=fs, vc=vc, vn=nn, w=wl); pc.pop('fc'); pc.pop('e')

    def lay_(v):                                                           # (-1..1 across, 0..1 up from the hem) on the outside of the cloth
        fi = max(0.0, min(NU - 1e-6, (v.x + 1) / 2 * NU)); fj = max(0.0, min(NB + NS - 1e-6, (1 - v.z) * (NB + NS))); i, j = int(fi), int(fj); a, b = fi - i, fj - j
        P4 = [ap(i, j), ap(i + 1, j), ap(i, j + 1), ap(i + 1, j + 1)]; n = (P4[2] - P4[0]).cross(P4[1] - P4[0]).normalized(); n = n if n.y < 0 else -n
        return P4[0].lerp(P4[1], a).lerp(P4[2].lerp(P4[3], a), b) + n * 0.026

    def hang_(x, z):
        fj = max(0.0, min(NB + NS - 1e-6, (1 - z) * (NB + NS))); j = int(fj); b = fj - j; o = {}
        for wt, k in ((HANG[j], 1 - b), (HANG[j + 1], b)):
            for n_, x_ in wt.items():
                o[n_] = o.get(n_, 0) + x_ * k
        return {n_: x_ for n_, x_ in o.items() if x_ > 1e-4}
    for x, z, r, sd in ((-0.30, 0.70, 0.27, 3), (0.50, 0.61, 0.17, 8), (-0.62, 0.40, 0.13, 5)):
        splat(m, lay_, (x, z), r, sd, 'belly', CL, n=30 if r > 0.2 else 22, sq=0.62, w=hang_)
    for x, z0, z1, w_ in ((-0.42, 0.60, 0.33, 0.055), (-0.22, 0.58, 0.44, 0.045), (-0.33, 0.56, 0.24, 0.04), (0.46, 0.54, 0.40, 0.04), (0.57, 0.55, 0.30, 0.05)):
        run_(m, lay_, x, z0, z1, w_, 'belly', CL, hang_)
    hx, hz = 0.30, 0.27                                                    # it wiped its hand
    splat(m, lay_, (hx, hz), 0.105, 21, 'belly', CL, n=12, sq=0.72, w=hang_, lobes=0.07)
    for k in range(5):
        a = rad((150, 112, 92, 72, 46)[k]); L = (0.13, 0.17, 0.19, 0.17, 0.13)[k]; q = (hx + (0.09 + L * 0.5) * math.cos(a), hz + 0.62 * (0.09 + L * 0.5) * math.sin(a)); d = V((math.cos(a), 0.62 * math.sin(a), 0)); e = V((-math.sin(a), 0.62 * math.cos(a), 0)); vs = [q]
        vs += [(q[0] + d.x * L * 0.5 * math.cos(t) + e.x * 0.036 * math.sin(t), q[1] + d.y * L * 0.5 * math.cos(t) + e.y * 0.036 * math.sin(t)) for t in [math.tau * i / 8 for i in range(8)]]
        paint_mesh(m, vs, [[0, 1 + i, 1 + (i + 1) % 8] for i in range(8)], [WET] + [OLD] * 8, 'belly', CL, lay_, hang_)
    cord(m, [ap(i, NB, 0.02) for i in range(0, NU + 1, 2)], 0.026, TWINE, 'belly', CL)
    dangle(m, ['ap0', 'ap1'], ap(NU // 2, NB + NS), freq=1.3, damp=0.3, hang=0.25, lim=34, hinge=(1, 0, 0), drive=lambda c, t: V((0, -5, 0)))
    for s in (1, -1):                                                      # straps
        a = V(ap(NU if s > 0 else 0, 0, -0.01)); b = out((0, 0.05, 2.12), (0.62 * s, -0.75, 0.2), 0.02)[0]; m.tube([a, a.lerp(b, 0.5) + V((0.02 * s, -0.05, 0.03)), b], 0.035, WHT, 'chest', fuse=None, mat=CL, n=4, sub=2)
    # ---- sausages for a chain of office
    sp = [out((0, 0, 2.36 - 0.05 * abs(k - 4)), (math.sin(rad(a)), -math.cos(rad(a)), 0.42 - 0.075 * (4 - abs(k - 4))), 0.09)[0] for k, a in enumerate((-86, -66, -44, -22, 0, 22, 44, 66, 86))]
    for k in range(8):
        a, b = sp[k], sp[k + 1]; c = a.lerp(b, 0.5) + V((0, -0.05, -0.05)); m.tube([a, a.lerp(c, 0.5), c, c.lerp(b, 0.5), b], [0.03, 0.09, 0.1, 0.09, 0.03], (C('#b5483a'), C('#96352e'))[k % 2], 'chest', fuse=None, mat=ME, n=6, sub=2)
        m.ball(b, 0.035, TWINE, 'chest', mat=CL, sub=1)
    m.bone('sg0', sp[3], 'chest'); m.bone('sg1', sp[3] + V((-0.04, -0.12, -0.34)), 'sg0'); m.bone('sg2', sp[3] + V((-0.04, -0.14, -0.66)), 'sg1')
    for k in range(3):
        a = m.bones['sg%d' % k][0]; b = m.bones['sg%d' % (k + 1)][0] if k < 2 else a + V((0, 0, -0.32)); m.tube([a, a.lerp(b, 0.25), a.lerp(b, 0.5) + V((0.03, 0, 0)), a.lerp(b, 0.75), b], [0.03, 0.09, 0.1, 0.09, 0.03], (C('#96352e'), C('#b5483a'))[k % 2], 'sg%d' % k, fuse=None, mat=ME, n=6, sub=2)
    dangle(m, ['sg0', 'sg1', 'sg2'], sp[3] + V((-0.04, -0.14, -0.98)), freq=1.3, damp=0.16, hang=0.6, lim=45)

    # ---- one boot, one trotter
    F = Fr((0.62, -0.08, 0), (0, 0, 10)); b = 'footL'
    m.tube([F.p(0, 0.16, 0.52), F.p(0, 0.17, 0.3), F.p(0, 0.12, 0.16), F.p(0, -0.18, 0.15), F.p(0, -0.42, 0.13)], [0.25, 0.225, 0.215, 0.2, 0.17], WHT, b, fuse=None, mat=CL, n=12, sub=3); rbox(m, F.p(0, -0.1, 0.04), (0.46, 0.98, 0.09), C('#b04038'), b, rot=F.R, bevel=0.035, mat=CL)
    m.torus(F.p(0, 0.16, 0.54), 0.245, 0.035, C('#b04038'), b, n=14, m=5, mat=CL)
    F = Fr((-0.62, 0.02, 0), (0, 0, -12)); b = 'footR'
    for s in (1, -1):
        m.lathe([(0, 0), (0.15, 0.0), (0.145, 0.05), (0.1, 0.2), (0.06, 0.27), (0, 0.28)], C('#3a2a28'), b, base=F.p(0.105 * s, -0.14, 0), axis=F.d(-0.12 * s, 0.35, 1), n=9, thr=60, mat=BO, scale=(0.95, 1.5, 1)); m.cone(F.p(0.1 * s, 0.2, 0.17), F.p(0.13 * s, 0.31, 0.06), 0.05, 0.015, C('#3a2a28'), b, n=6, mat=BO)
    m.cap(F.p(0, 0.06, 0.32), F.p(0, -0.04, 0.2), 0.18, 0.17, PORK, b, fuse=None, mat=SK, n=11)

    # ---- where it lands
    m.bone('hitfx', CF.p(-0.7, 0, 0.75), 'handR')
    for k in range(11):
        a = math.tau * k / 11; d = CB @ V((-0.55, math.cos(a), math.sin(a))).normalized(); lit(m.lathe([(0, 0), (0.065, 0.16), (0, 0.5 + 0.18 * (k % 3))], GLOW, 'hitfx', base=CF.p(-0.72, 0, 0.75) + d * 0.2, axis=d, n=4, mat='glow'), lambda p: ramp([(0.0, C('#fff6c8')), (0.35, C('#ffc21e')), (1.0, C('#e84a08'))], (p - CF.p(-0.72, 0, 0.75)).length / 0.95))

    # ---- motion
    nofx = {'hitfx': P(s=0.02)}
    frill = lambda k, t=0: {'rb%d%s' % (i, L): P(rot=(k * (0.5 + 0.2 * i), k * (1 if L == 'L' else -1), 0)) for i, L in ((0, 'L'), (1, 'L'), (2, 'L'), (3, 'L'), (0, 'R'), (1, 'R'), (2, 'R'))}
    blob_ = lambda k: {'belly': P(loc=(0, 0, 0.02 * k), s=(1 + 0.02 * k, 1 + 0.03 * k, 1 - 0.025 * k))}

    def idle(t):
        sn2 = bump(t, 0.58, 0.64, 0.7) + bump(t, 0.72, 0.77, 0.84)         # it smells you
        return merge(nofx, blob_(1.1 * sn(2 * t)), frill(2.5 * sn(2 * t, 0.2)),
                     {'body': P(loc=(0.05 * sn(t), 0, 0.02 * sn(2 * t) - 0.03), rot=(1.5 * sn(2 * t, 0.1), 2 * sn(t), 0)), 'chest': P(rot=(2 + 2.5 * sn(2 * t, 0.15), 2 * sn(t, 0.1), 5 * sn(t, 0.08)), s=1 + 0.012 * sn(2 * t, 0.1)),
                      'head': P(rot=(3 * sn(2 * t, 0.4) - 9 * sn2, 6 * sn(t, 0.35), 17 * sn(t, 0.2))), 'jaw': P(rot=(4 + 5 * sn(2 * t, 0.5) + 7 * bump(t, 0.2, 0.3, 0.45), 4 * sn(t, 0.6), 0)), 'eyes': P(s=(1, 1, 1 - 0.85 * bump(t, 0.44, 0.465, 0.49))),
                      'armR': P(rot=(3 * sn(2 * t, 0.2), 2 * sn(t), 0)), 'foreR': P(rot=(-4 * sn(2 * t, 0.3), 0, 4 * sn(t, 0.4))), 'handR': P(rot=(0, 0, 0)), 'armL': P(rot=(4 * sn(2 * t, 0.35), -3 * sn(t), 0)), 'foreL': P(rot=(-6 * sn(t, 0.3), 0, 6 * sn(t, 0.1))), 'hook': P(rot=(8 * sn(2 * t, 0.1), 0, 10 * sn(t, 0.5)))})
    m.clip('idle', 2.6, idle, True)
    RUN = 0.68; steps(m, 0.56, 0.34, 0.43, RUN)

    def move(t):
        b = sn(2 * t, 0.1)
        return merge(nofx, blob_(2.2 * sn(2 * t, 0.35)), frill(6 * sn(2 * t, 0.3)),
                     {'body': P(loc=(0.15 * sn(t, 0.05), 0, 0.13 * sn(2 * t, 0.62) + 0.03 * sn(4 * t, 0.5) - 0.14), rot=(10 + 3 * b, 10.5 * sn(t, 0.05), 10 * sn(t, 0.3))), 'hump': P(loc=(-0.035 * sn(t, -0.08), 0, 0.045 * sn(2 * t, 0.44)), rot=(3.5 * sn(2 * t, 0.40), 5 * sn(t, -0.10), 0)), 'chest': P(rot=(8 + 3 * b, -8 * sn(t, 0.02), -12 * sn(t, 0.27))), 'head': P(rot=(-9 - 4 * b, -4 * sn(t), 6 * sn(t, 0.3))), 'jaw': P(rot=(10 + 8 * b, 3 * sn(t), 0)),
                      'armR': P(rot=(-4 + 22 * sn(t, 0.3), 4, 0)), 'foreR': P(rot=(-6 + 9 * sn(t, 0.4), 0, 0)), 'armL': P(rot=(-10 - 24 * sn(t, 0.3), 0, 0)), 'foreL': P(rot=(-8 - 8 * sn(t, 0.35), 0, 0)), 'hook': P(rot=(18 * sn(t, 0.1), 0, 0))})
    m.clip('move', RUN, move, True)

    def attack(t, raw=False):
        w = seg(t, 0.0, 0.27) * (1 - seg(t, 0.28, 0.39)); k = seg(t, 0.28, 0.39) * (1 - seg(t, 0.6, 1.0)); im = bump(t, 0.365, 0.42, 0.64); sh = math.sin(t * 85) * bump(t, 0.38, 0.41, 0.6)
        pose = merge(blob_(2.5 * sh + 2 * w), frill(-14 * w + 18 * k),
                     {'hitfx': P(s=max(0.02, 1.15 * im), rot=(50 * t, 0, 0)), 'body': P(loc=(0.06 * w, 0.26 * w - 0.46 * k, 0.03 * w - 0.17 * k + 0.02 * sh), rot=(-10 * w + 19 * k, 0, -12 * w + 16 * k)), 'chest': P(rot=(-14 * w + 18 * k + 1.5 * sh, 0, -24 * w + 26 * k)),
                      'head': P(rot=(14 * w - 28 * k, 0, 30 * w - 30 * k)), 'jaw': P(rot=(34 * w + 12 * k, 0, 0)), 'eyes': P(s=1 + 0.2 * (w + k)), 'armR': P(rot=(-112 * w - 26 * k, 10 * w, 14 * k)), 'foreR': P(rot=(-34 * w + 18 * k, 0, 0)), 'handR': P(rot=(-30 * w - 14 * k, 20 * k, 0)),
                      'armL': P(rot=(20 * w + 22 * k, -16 * w - 12 * k, 0)), 'foreL': P(rot=(-20 * w - 10 * k, 0, 0)), 'hook': P(rot=(-20 * w + 30 * k, 0, 0))})
        if raw:
            return pose
        # it lands flat on, the broad of the blade up to the light, stays there a moment and is dragged home
        o = pose['handR']; f = seg(t, 0.26, 0.37) * (1 - seg(t, 0.74, 1.0)); q0 = Euler((rad(o[3]), rad(o[4]), rad(o[5])), 'XYZ').to_quaternion(); pose['handR'] = P(rot=_eul(q0.slerp(LAND, f).to_matrix()))
        return pose
    CT = basis((0.66, -0.72, -0.24), (0.7, 0.55, 0.3)); LAND = (fk(m, attack(0.45, True))['foreR'].to_quaternion().to_matrix().inverted() @ CT @ CB.inverted()).to_quaternion()
    m.clip('attack', 0.62, attack, False)

    def hit(t):
        k = bump(t, 0.0, 0.24, 1.0); j = math.sin(t * 44) * (1 - t) * k
        return merge(nofx, blob_(4 * j), frill(12 * j), {'body': P(loc=(0, 0.12 * k, -0.02 * k), rot=(-7 * k, 0, 7 * k)), 'chest': P(rot=(-10 * k, 4 * j, 8 * k)), 'head': P(rot=(-16 * k, 12 * j, -14 * k)), 'jaw': P(rot=(30 * k, 8 * j, 0)), 'armR': P(rot=(-10 * k, 8 * k, 0)), 'armL': P(rot=(-24 * k, -16 * k, 0)),
                                                        'eyes': P(s=(1 + 0.25 * k, 1, 1 - 0.55 * k))})
    m.clip('hit', 0.36, hit, False)

    def rage(t):
        j = math.sin(math.tau * 11 * t); b = sn(3 * t)
        return merge(nofx, blob_(2.2 * b), frill(10 + 5 * j), {'body': P(loc=(0.012 * j, 0, -0.1 + 0.05 * b), rot=(8 + 4 * b, 0, 7 * sn(t))), 'chest': P(rot=(7 + 4 * b, 0.8 * j, -9 * sn(t)), s=1.03 + 0.02 * b), 'head': P(rot=(-12 + 5 * b, 4 * j, 8 * sn(t, 0.1))), 'jaw': P(rot=(26 + 7 * j, 0, 0)), 'eyes': P(s=1.22 + 0.08 * j),
                                                              'armR': P(rot=(-22 + 14 * b, 6, 0)), 'foreR': P(rot=(-12 + 8 * b, 0, 0)), 'armL': P(rot=(-26 - 12 * b, -8, 0)), 'foreL': P(rot=(-14 - 8 * b, 0, 0)), 'hook': P(rot=(20 * b, 0, 0))})
    m.clip('rage', 1.1, rage, True)

    def cast(t):
        """It rings the dinner bell: head back, howling, cleaver and hook crossed and shaken overhead."""
        b = sn(2 * t); j = math.sin(math.tau * 9 * t)
        return merge(nofx, blob_(2.5 * b), frill(14 + 4 * j), {'body': P(loc=(0, 0.08, 0.03 * b - 0.05), rot=(-6 + 2 * b, 0, 0)), 'chest': P(rot=(-10 + 3 * b, 0, 5 * sn(t)), s=1.03 + 0.02 * b), 'head': P(rot=(-11 + 4 * b, 3 * j, 8 * sn(t))), 'jaw': P(rot=(38 + 5 * j, 0, 0)), 'eyes': P(s=1.12),
                                                              'armR': P(rot=(-92 + 8 * b, 18, -14)), 'foreR': P(rot=(-26 + 6 * j, 0, 0)), 'armL': P(rot=(-96 - 8 * b, -18, 14)), 'foreL': P(rot=(-26 - 6 * j, 0, 0)), 'hook': P(rot=(16 * j, 0, 0))})
    m.clip('cast', 1.5, cast, True)

    # death: it sways, reads its own best-before date, and goes over on its face; the hat comes down after it
    tg = {'body': ((0, 0.15, 0.80), (78, 0, 8), 0.34, 0.56, dict(hop=0.07)), 'hat': ((0.25, -3.35, 0.02), (0, 0, 40), 0.36, 0.9, dict(arc=0.9, spin=(0, 0, 360), hop=0.03))}

    def last(t):
        r = seg(t, 0.02, 0.16); q = r * (1 - seg(t, 0.32, 0.4)); f = seg(t, 0.36, 0.56); d = seg(t, 0.66, 0.88); sh = math.sin(t * 60) * q; wb = math.sin(t * 40) * bump(t, 0.55, 0.6, 0.85)
        return merge(nofx, blob_(5 * wb), frill(16 * f + 14 * wb), {'body': P(loc=(0.05 * math.sin(t * 24) * q, 0.12 * q, 0), rot=(-8 * q, 4 * math.sin(t * 24) * q, 0)), 'chest': P(rot=(-12 * q + 6 * f, 3 * sh, 0)), 'head': P(rot=(-20 * q - 42 * f, 6 * sh, 26 * f)), 'jaw': P(rot=(36 * r - 16 * d, 0, 0)), 'eyes': P(s=max(0.03, 1 + 0.25 * r - 1.3 * d)), 'ember': P(s=max(0.02, 1 - 1.05 * d)),
                                                                     'armR': P(rot=(-60 * q - 118 * f, 24 * q + 10 * f, 0)), 'foreR': P(rot=(-20 * q + 26 * f, 0, 0)), 'armL': P(rot=(-60 * q - 104 * f, -24 * q - 22 * f, 0)), 'foreL': P(rot=(-20 * q + 20 * f, 0, 0)),
                                                                     'legL': P(rot=(10 * f, 0, -8 * f)), 'legR': P(rot=(4 * f, 0, 8 * f)), 'shinL': P(rot=(14 * f, 0, 0)), 'shinR': P(rot=(22 * f, 0, 0)), 'footL': P(rot=(46 * f, 0, 0)), 'footR': P(rot=(40 * f, 0, 0))})
    scatter2(m, tg, 2.1, last, hop=0.05)
