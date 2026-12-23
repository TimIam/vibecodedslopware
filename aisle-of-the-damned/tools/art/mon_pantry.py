"""The packs of the Bone Pantry (see monsters.py; kit monlib_b.py, the ghost on monlib_a.py): Shelf-Stocker Skeleton,
Pantry Ghoul, Ectoplasm Spill, Marrow Hound. One family: old bone, tins and price tags, and the violet soul light."""
import math, os, random, json, struct, copy
import numpy as np
import monlib
from monlib_b import *
import monlib_a as A
import monlib_b as B
from mon_things import fall_apart

VIO = C('#9a3cff'); VIOL = C('#cf74ff'); STL = C('#c3cad2'); STLD = C('#7d8791'); TWINE = C('#efe6d2'); TWR = C('#c8372c')
RED2 = C('#d23a24'); TEAL = C('#1f8f8a'); YEL = C('#f2b21c'); CREAM = C('#f3e7c6'); GRN = C('#4f9a3a'); BLU = C('#2f62b8')
B_, FE, PA, TI, CL = 'srfw_bone', 'srfw_iron', 'srfw_paper', 'srfw_timber', 'srfw_cloth'

# ------------------------------------------------------------------ soul light
# The one violet light all four share. Painted, not flat: mat='soul' is an unlit material that shows its vertex colours,
# so a flame can be white-hot at the root and indigo at the tip. It counts as a glow (no shading, no grime baked in).
# mat='soulfade' is the same light see-through. Its paint is not a colour but (heat, how much of it there is, 1): see _finish.
for _k in ('soul', 'soulfade'):
    GLOW_PEAK[_k] = 1.0; GLOW_BASE[_k] = 1.0
SOUL_K = 1.7                                                         # how far over white the hottest paint goes (the bloom starts at 1.7)
SOUL = ((0.0, C('#22085c')), (0.3, C('#6a18e0')), (0.62, C('#b04dff')), (0.85, C('#eab0ff')), (1.0, C('#fff2ff')))


def soul(k):
    """0 = the dying tip, 1 = the hot core."""
    k = max(0.0, min(1.0, k))
    for (a, ca), (b_, cb) in zip(SOUL, SOUL[1:]):
        if k <= b_:
            return mix(ca, cb, (k - a) / (b_ - a))
    return SOUL[-1][1]


def FIRE(k):
    """The colours of a flame you can see through: never dark, or the tips would read as horn."""
    k = max(0.0, min(1.0, k)); lo, hi = C('#6d12f0'), C('#a43cff')
    return mix(lo, hi, k / 0.5) if k < 0.5 else mix(hi, C('#f6e6ff'), ((k - 0.5) / 0.5) ** 0.8)


def lit(m, fn):
    """with lit(m, heat): soul pieces made inside are painted by heat(point) -> 0..1."""
    return m.st(tint=0.0, vfn=lambda p, c: soul(fn(V(p))))


_dec0 = B._decimate


def _decimate(sk, tris):
    """monlib_b's, with a say in where the triangles go: sk.keep = 0..1 for every vertex of the dense skin, sk.share =
    how much of the budget the ones over a half get."""
    if getattr(sk, 'keep', None) is None:
        return _dec0(sk, tris)
    me = bpy.data.meshes.new("hi"); me.from_pydata([tuple(x) for x in sk.V], [], [tuple(int(i) for i in q) for q in sk.F]); me.update()
    ob = bpy.data.objects.new("hi", me); bpy.context.scene.collection.objects.link(ob); K = sk.keep > 0.5; n = len(sk.F) * 2; nk = int(K[sk.F].all(1).sum()) * 2; tk = min(nk, int(tris * sk.share))
    for nm_, sel, r in (('rest', ~K, (nk + tris - tk) / n), ('kept', K, tris / (nk + tris - tk))):      # first everything else, then the part that matters, each to its own number
        ob.vertex_groups.new(name=nm_).add([int(i) for i in np.nonzero(sel)[0]], 1.0, 'REPLACE'); dc = ob.modifiers.new(nm_, "DECIMATE"); dc.ratio = min(1.0, r); dc.vertex_group = nm_
    ob.modifiers.new("t", "TRIANGULATE")
    res = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    V_ = [v.co.copy() for v in res.vertices]; F_ = [list(p.vertices) for p in res.polygons]; cols, wts, nrms, tnt = [], [], [], []; kk = []
    for v in V_:
        loc, n, idx, d = sk.bvh.find_nearest(v); _, nn, w, c = sk._at(loc, idx)
        cols.append(list(c)); wts.append(w); nrms.append(nn); tnt.append(float(sk.T[sk.F[idx]].mean())); kk.append(float(sk.keep[sk.F[idx]].mean()))
    print("KEEP tris %d of %d, wanted %d; in the places kept: %d" % (len(F_), len(sk.F) * 2, tris, sum(1 for f in F_ if sum(kk[i] for i in f) / 3 > 0.5)))
    bpy.data.objects.remove(ob); bpy.data.meshes.remove(me); bpy.data.meshes.remove(res)
    return V_, F_, cols, wts, nrms, tnt


B._decimate = _decimate


def sweep(m, pts, wh, col, bone, fuse=None, mat=B_, n=8, up=(0, 0, 1), sub=3, shape=None, vc=None, w=None, thr=180, tip=(0.35, 0.35)):
    """A bent bar with a real cross-section: wh = one (half width, half height) per point, the height standing toward `up`.
    shape(x, y) reshapes the unit ring (a groove, a flat back), vc(t, x, y, p) paints it, w(t, p) weighs it, tip = how far the ends dome."""
    pts = [V(p) for p in pts]; N_ = len(pts); cr = lambda a, b_, c, d, t: ((2 * b_) + (c - a) * t + (2 * a - 5 * b_ + 4 * c - d) * t * t + (3 * b_ - a - 3 * c + d) * t ** 3) * 0.5
    rows = []
    for i in range(N_ - 1):
        q = [pts[max(0, i - 1)], pts[i], pts[i + 1], pts[min(N_ - 1, i + 2)]]
        for j in range(sub + (i == N_ - 2)):
            t = j / sub; e = t * t * (3 - 2 * t); rows.append((cr(*q, t), wh[i][0] + (wh[i + 1][0] - wh[i][0]) * e, wh[i][1] + (wh[i + 1][1] - wh[i][1]) * e, (i + t) / (N_ - 1)))
    bm = bmesh.new(); R_, C_, W_ = [], [], []
    for i, (p, a, h, t) in enumerate(rows):
        d = (rows[min(i + 1, len(rows) - 1)][0] - rows[max(i - 1, 0)][0]).normalized(); u_ = V(up) - d * V(up).dot(d); u_.normalize(); s_ = d.cross(u_); row = []
        for k in range(n):
            x, y = math.cos(math.tau * k / n), math.sin(math.tau * k / n); x, y = shape(x, y) if shape else (x, y); v = p + s_ * x * a + u_ * y * h
            row.append(bm.verts.new(v)); C_.append(vc(t, x, y, v) if vc else col); W_.append(w(t, v) if w else {bone: 1.0})
        R_.append(row)
    for x, y in zip(R_, R_[1:]):
        for k in range(n):
            bm.faces.new((x[k], x[(k + 1) % n], y[(k + 1) % n], y[k]))
    for row, (p, a, h, t), q, tp in ((R_[0], rows[0], rows[1][0], tip[0]), (R_[-1], rows[-1], rows[-2][0], tip[1])):
        v = p + (p - q).normalized() * min(a, h) * tp; c = bm.verts.new(v); C_.append(vc(t, 0, 0, v) if vc else col); W_.append(w(t, v) if w else {bone: 1.0})
        for k in range(n):
            bm.faces.new((row[k], row[(k + 1) % n], c))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    pc = m._add(bm, col, bone, mat, fuse, thr); pc['vc'] = C_
    if not fuse:
        pc['w'] = W_
    return pc


def lick(m, pts, r, bones, root='flame', n=9, seed=0.0, hot=1.0, wrap=1.55, body=0.98, start=0.0):
    """One tongue of soul fire: a fat round teardrop swept up an S. Near white where it leaves the coals, violet through the
    middle, and at the tip there is nothing left of it. A wider, thinner one goes round it. bones = (lower, upper)."""
    L = sum((V(b_) - V(a)).length for a, b_ in zip(pts, pts[1:])); P_ = _resample([V(p) for p in pts], L / (10.6 if wrap else 7.4)); N_ = len(P_)

    def wt(t):
        a = max(0.0, min(1.0, (t - 0.06) / 0.24)); b_ = max(0.0, min(1.0, (t - 0.36) / 0.44)); q = {root: 1 - a}
        for bn, k in ((bones[0], a * (1 - b_)), (bones[1], a * b_)):
            q[bn] = q.get(bn, 0) + k
        return q
    fat = lambda t: 0.5 + 0.5 * math.sin(math.pi * 0.5 * min(1, t / 0.3)) if t < 0.3 else max(0.05, math.cos(math.pi * 0.5 * ((t - 0.3) / 0.7)) ** (0.85 if wrap else 0.62))      # the small ones are drops, round at both ends
    streak = lambda t, x, y: 0.2 * t ** 0.5 * (0.5 + 0.5 * math.sin(math.atan2(y, x) * 3 + t * 9 + seed * 3)) ** 2      # darker runs winding up it: this is what makes it fire and not jelly
    ez = lambda t, a, b_: (lambda k: k * k * (3 - 2 * k))(max(0.0, min(1.0, (t - a) / (b_ - a))))
    for k_, al, heat, nn in ((1.0, lambda t: body * (1 - ez(t, 0.74, 1.02)) * ez(t, 0.0, 0.3), lambda t: 0.22 + (hot - 0.22) * (1 - ez(t, start, start + 0.8)), n), (wrap, lambda t: 0.74 * ez(t, 0.06, 0.32) * (1 - ez(t, 0.7, 1.0)), lambda t: 0.45 * (1 - t), 7)):
        if k_ == wrap and not wrap:
            continue
        with m.st(tint=0.0):
            sweep(m, P_, [(r * k_ * fat(i / (N_ - 1)), r * 0.8 * k_ * fat(i / (N_ - 1))) for i in range(N_)], (0.5, 0.5, 1.0), root, None, 'soulfade', nn, up=(math.cos(seed), math.sin(seed), 0.15), sub=1, vc=lambda t, x, y, p, al=al, heat=heat: (max(0.0, heat(t) - streak(t, x, y)), al(t), 1.0), w=lambda t, p: wt(t))


def soul_eye(m, c, r, d, bone, n=14):
    """A round light: white in the middle, violet round it, dark at the rim."""
    c, d = V(c), V(d).normalized()
    with lit(m, lambda p: 1.08 - 1.0 * (max(0.0, (math.acos(max(-1, min(1, (p - c).normalized().dot(d)))) - 0.12)) / 1.2)):
        prof = [(r * math.sin(rad(a)), r * math.cos(rad(a))) for a in (98, 70, 44, 20)] + [(0, r)]
        m.lathe(prof, VIO, bone, base=c, axis=d, n=n, mat='soul', thr=180)


def _finish(path):
    """After the export: soul paint becomes an unlit material, paint and turns go to 16 bits (these four are never tinted)."""
    data = open(path, 'rb').read(); jl = struct.unpack_from('<I', data, 12)[0]; js = json.loads(data[20:20 + jl]); bl_ = struct.unpack_from('<I', data, 20 + jl)[0]; binb = data[28 + jl:28 + jl + bl_]
    for mt in js['materials']:
        if mt['name'].startswith('soul'):
            fade = mt['name'].startswith('soulfade'); mt.pop('emissiveFactor', None); mt['name'] = 'glow_soulfade' if fade else 'glow_soul'; mt['extensions'] = {'KHR_materials_unlit': {}}; mt['pbrMetallicRoughness'] = dict(baseColorFactor=[SOUL_K] * 3 + [1], metallicFactor=0, roughnessFactor=1)
            js['extensionsUsed'] = sorted(set(js.get('extensionsUsed', []) + ['KHR_materials_unlit']))
            if fade:
                mt['alphaMode'] = 'BLEND'
    if path.endswith('mon_pantry_ghoul.glb'):                        # his skin and his paper have marks of their own (js/soul-light.js)
        for mt in js['materials']:
            if mt['name'] in ('srfw_skin', 'srfw_paper'):
                mt['name'] += '_813'
    faded = {p['attributes']['COLOR_0'] for me in js['meshes'] for p in me['primitives'] if js['materials'][p.get('material', 0)]['name'] == 'glow_soulfade'}
    NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}; CT = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
    col = {p['attributes']['COLOR_0'] for me in js['meshes'] for p in me['primitives'] if 'COLOR_0' in p['attributes']}
    rot = {a['samplers'][c['sampler']]['output'] for a in js.get('animations', []) for c in a['channels'] if c['target']['path'] == 'rotation'}
    out, views = bytearray(), []
    for i, a in enumerate(js['accessors']):
        bv = js['bufferViews'][a['bufferView']]; n = NC[a['type']]; ct = CT[a['componentType']]; st = bv.get('byteStride')
        o = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        raw = binb[o:o + (st or n * np.dtype(ct).itemsize) * a['count']]
        if a['componentType'] == 5126 and (i in col or i in rot):
            q = np.frombuffer(raw, '<f4').reshape(-1, n)
            if i in col:
                q = np.concatenate([q[:, :3], np.ones((len(q), 1)) if n < 4 else q[:, 3:]], 1)
                if i in faded:
                    q = np.array(q); al = np.clip(q[:, 1], 0, 1); q[:, :3] = [FIRE(x) for x in q[:, 0]]; q[:, 3] = al
                raw = np.round(np.clip(q, 0, 1) * 65535).astype('<u2').tobytes(); a.update(componentType=5123, type='VEC4', normalized=True)
            else:
                raw = np.round(np.clip(q, -1, 1) * 32767).astype('<i2').tobytes(); a.update(componentType=5122, normalized=True)
            a.pop('min', None); a.pop('max', None)
        while len(out) % 4:
            out.append(0)
        v = dict(buffer=0, byteOffset=len(out), byteLength=len(raw)); a['bufferView'] = i; a.pop('byteOffset', None)
        if st:
            v['byteStride'] = st
        if 'target' in bv:
            v['target'] = bv['target']
        views.append(v); out += raw
    js['bufferViews'] = views
    while len(out) % 4:
        out.append(0)
    js['buffers'][0]['byteLength'] = len(out); jb = json.dumps(js, separators=(',', ':')).encode(); jb += b' ' * (-len(jb) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(jb) + len(out)) + struct.pack('<II', len(jb), 0x4E4F534A) + jb + struct.pack('<II', len(out), 0x004E4942) + bytes(out))


MINE = ('mon_pantry_skeleton', 'mon_pantry_ghoul', 'mon_marrow_hound', 'mon_ecto_spill')
_build_ = monlib.build


def _build(m, out_dir=OUT, *a, **k):
    st = _build_(m, out_dir, *a, **k)
    if m.name in MINE and out_dir:
        path = os.path.join(out_dir, m.name + '.glb'); _finish(path); st['kb'] = os.path.getsize(path) // 1024
    return st


monlib.build = _build


def inner(pts, col, glow=0.5, bed=0.3, lift=0.12):
    """Paint for a bent bone lying round a light: its near side dark and violet, its far side pale. For m.paintfn."""
    pts = [V(p) for p in pts]; mid = sum(pts, V((0, 0, 0))) / len(pts); mid = V((0, mid.y, mid.z))

    def fn(p, c):
        p = V(p); q = min((a.lerp(b_, t / 6) for a, b_ in zip(pts, pts[1:]) for t in range(7)), key=lambda x: (x - p).length); d = (p - q); o = (q - mid); o.y = 0
        k = d.normalized().dot(o.normalized()) if d.length > 1e-5 and o.length > 1e-5 else 0
        return mix(mix(dark(col, bed), C('#6a22c8'), glow), light(col, lift), max(0.0, min(1.0, 0.45 + 0.75 * k)))
    return fn



def aged(m, skins, base, ivory, brown, pale={}):
    """Old bone: ivory where the light falls, brown underneath and in the crooks. Every srfw_bone piece near the base colour.
    pale = {skin: how much of the ivory it gets} (0.2 for the rest)."""
    def tone(c, n, iv=0.2):
        k = 0.5 + 0.5 * n; return mix(mix(brown, c, 0.25), c, min(1, k * 2)) if k < 0.5 else mix(c, ivory, iv * (k - 0.5) * 2)
    for nm_, sk in skins.items():
        N = sk.normals(); sk.C = np.array([tone(tuple(c), n[2], pale.get(nm_, 0.2)) if min(c[0], c[1]) > 0.12 else tuple(c) for c, n in zip(sk.C, N)])
    for pc in m.pieces:
        if pc['fuse'] or pc['mat'] != B_ or max(abs(x - y) for x, y in zip(pc['col'], base)) > 0.02 or pc.get('vc'):
            continue
        N = [V((0, 0, 0)) for _ in pc['v']]; P_ = [V(v) for v in pc['v']]
        for f in pc['f']:
            q = (P_[f[1]] - P_[f[0]]).cross(P_[f[2]] - P_[f[0]])
            for i in f:
                N[i] += q
        pc['vc'] = [tone(pc['col'], n.normalized().z if n.length > 0 else 0) for n in N]


def bonefist(m, c, grip, out, s, col, bone, g, thumb, wrist):
    """Three fat finger bones and a thumb closed round a handle: knuckle, middle joint, tip, with daylight between them."""
    c, a = V(c), V(grip).normalized(); o = V(out) - a * V(out).dot(a); o.normalize(); w = a.cross(o); wrist = V(wrist)
    m.ell(c - o * s * 0.55, (s * 0.5, s * 0.34, s * 0.72), col, bone, rot=Matrix((o.cross(a), o, a)).transposed().to_4x4(), fuse=g, mat=B_)
    m.tube([wrist, c - o * s * 0.6], [s * 0.42, s * 0.4], col, bone, fuse=g, mat=B_, n=8)
    for i in (-1, 0, 1):
        q = [c + a * i * s * 0.6 + (o * math.cos(rad(t)) + w * math.sin(rad(t)) * thumb) * s * R_ for t, R_ in ((-125, 0.72), (-62, 0.8), (0, 0.82), (62, 0.74), (110, 0.6))]
        m.tube([q[0], q[1], q[1].lerp(q[2], 0.5), q[2], q[2].lerp(q[3], 0.5), q[3], q[4]], [s * 0.27, s * 0.3, s * 0.2, s * 0.3, s * 0.19, s * 0.27, s * 0.2], col, bone, fuse=None, mat=B_, n=5, sub=1)
    t = [c - o * s * 0.5 + w * s * 0.5 * thumb + a * s * 0.5, c + w * s * 0.95 * thumb + a * s * 0.85, c + o * s * 0.6 + w * s * 0.75 * thumb + a * s * 0.95]
    m.tube([t[0], t[0].lerp(t[1], 0.5), t[1], t[1].lerp(t[2], 0.5), t[2]], [s * 0.3, s * 0.22, s * 0.31, s * 0.21, s * 0.26], col, bone, fuse=None, mat=B_, n=6, sub=1)


def web(m, a, b_, c, th, col, bone, g, mat='srfw_skin', sag=0.0):
    """Skin stretched between three points: a flat triangle th thick, hollowed by sag in the middle, to be fused into a body."""
    P_ = [V(a), V(b_), V(c)]; n = (P_[1] - P_[0]).cross(P_[2] - P_[0]).normalized(); mid = sum(P_, V((0, 0, 0))) / 3; bm = bmesh.new(); N_ = 6; G = {}
    for s_ in (1, -1):
        for i in range(N_ + 1):
            for j in range(N_ + 1 - i):
                u, v = i / N_, j / N_; w_ = 1 - u - v; G[s_, i, j] = bm.verts.new(P_[0] * w_ + P_[1] * u + P_[2] * v + n * (s_ * th * 0.5 - sag * 27 * u * v * w_))
        for i in range(N_):
            for j in range(N_ - i):
                bm.faces.new((G[s_, i, j], G[s_, i + 1, j], G[s_, i, j + 1]))
                if i + j < N_ - 1:
                    bm.faces.new((G[s_, i + 1, j], G[s_, i + 1, j + 1], G[s_, i, j + 1]))
    rim = [(i, 0) for i in range(N_)] + [(N_ - i, i) for i in range(N_)] + [(0, N_ - i) for i in range(N_)]
    for p, q in zip(rim, rim[1:] + rim[:1]):
        bm.faces.new((G[(1,) + p], G[(1,) + q], G[(-1,) + q], G[(-1,) + p]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return m._add(bm, col, bone, mat, g, 180)


def unback(pc, nu, nv, rows):
    """Drop the hidden far side of the first rows of a sheet that lies on a body."""
    keep = [not (i < nu * (2 * nv + 2) and i % (2 * nv + 2) < 2 * rows and i % (2 * nv + 2) % 2) for i in range(len(pc['f']))]
    for k in ('f', 'fk'):
        pc[k] = [x for x, q in zip(pc[k], keep) if q]


def eyelid(m, c, r, d, bone, lid, lid_ang, lid_drop, bag, mat='srfw_skin'):
    """The lids of monlib_b.eyeball by themselves, for an eye painted another way."""
    c, d = V(c), V(d).normalized(); up = V((0, 0, 1)); up = (up - d * up.dot(d)).normalized()
    for sgn, dr in ((1, lid_drop), (-1, bag)):
        n = Matrix.Rotation(rad(lid_ang), 3, d) @ (up * sgn); ed = math.degrees(math.acos(max(-1.0, min(1.0, 1 - 2 * dr)))); R_ = r * 1.17
        m.lathe([(0.0, R_ * math.cos(rad(ed)) + r * 0.05)] + [(R_ * math.sin(rad(ed * (1 - i / 3))), R_ * math.cos(rad(ed * (1 - i / 3)))) for i in range(4)], lid, bone, base=c - d * r * 0.03, axis=n, n=12, mat=mat, thr=50)



def tin(m, c, r, h, col, bone, ax=(0, 0, 1), badge=CREAM, n=10, face=(0, -1, 0), top=True):
    """A tin of something: rolled rims, a wrapped label with a pale band and a blob on the front. c = the foot of it."""
    c, ax = V(c), V(ax).normalized(); e = r * 0.09
    prof = [(0, 0), (r * 0.94, 0), (r * 1.03, e), (r * 0.95, e * 2.2), (r * 0.95, h - e * 2.2), (r * 1.03, h - e), (r * 0.94, h), (r * 0.86, h - e * 1.4), (0, h - e * 1.4)]
    m.lathe(prof[1:] if top else [(r * 0.94, 0), (r * 0.94, h), (0, h)], STL, bone, base=c, axis=ax, n=n, mat=FE, thr=62)
    m.lathe([(r * 0.94, h * 0.16), (r * 1.01, h * 0.17), (r * 1.01, h * 0.84), (r * 0.94, h * 0.85)], col, bone, base=c, axis=ax, n=n, mat=PA, thr=45)
    if badge is None:                                                # the ones behind the ribs do without
        return
    m.lathe([(r * 0.98, h * 0.36), (r * 1.04, h * 0.37), (r * 1.04, h * 0.64), (r * 0.98, h * 0.65)], badge, bone, base=c, axis=ax, n=n, mat=PA, thr=45)
    f = V(face) - ax * V(face).dot(ax)
    if f.length > 0.1:
        f.normalize(); rivet(m, c + ax * h * 0.5 + f * r * 1.02, f, r * 0.34, dark(col, 0.8), bone, mat=PA, h=0.25, k=7)


def lash(m, p, ax, r, bone, n=2, col=TWINE, th=0.013, alt=TWR):
    """Butcher's twine wound round a joint, with a bow's worth of loose ends."""
    ax = V(ax).normalized()
    for i in range(n):
        m.torus(V(p) + ax * (i - (n - 1) / 2) * th * 2.1, r, th, col if i % 2 == 0 else alt, bone, rot=_align(ax), mat=CL, n=8, m=4)
    s = ax.orthogonal().normalized(); q = V(p) + s * r
    for k in (-1, 1):
        d = (s * 0.7 + ax.cross(s) * k).normalized(); m.cone(q, q + d * r * 1.5 - V((0, 0, r * 0.6)), th * 0.8, th * 0.5, col, bone, n=3, mat=CL)


def stringtag(m, nm, par, c, ax, r, out, fall, d, side, s=1.6, ink=C('#9c4436')):
    """A price tag that is tied on: two turns of twine round the bone (c, axis ax, radius r), a slack string from the knot
    on the side `out`, the card at c + out + fall, lying along d."""
    c, ax, out = V(c), V(ax).normalized(), V(out); out = (out - ax * out.dot(ax)).normalized(); q0 = c + out * r; q1 = q0 + V(fall); m.bone(nm, q0, par)
    m.torus(c, r, 0.012, TWINE, par, rot=(Matrix.Rotation(rad(7), 3, out) @ _align(ax).to_3x3()).to_4x4(), mat=PA, n=9, m=3)
    m.ball(q0, 0.017, TWINE, par, mat=PA, sub=1)
    m.tube([q0, q0.lerp(q1, 0.5) + out * 0.022 + V((0, 0, 0.012)), q1 + V(d).normalized() * 0.02 * s], 0.0125, C('#f3ead6'), nm, fuse=None, mat=PA, n=3, sub=2)
    tagcard(m, q1, nm, d, side=side, s=s, ink=ink, string=0.004)


def skullpaint(m, g, c, r, sx, sy, sz, DK):
    for s_ in (1, -1):
        m.sculpt(g, s_bulge(c + V((s_ * sx, sy, sz)), r, -r[0] * 1.6)); m.paint(c + V((s_ * sx, sy + r[1] * 0.45, sz)), tuple(x * 1.18 for x in r), DK, 1.0, 0.74, 0.0, group=g)


# ------------------------------------------------------------------ mon_pantry_skeleton
# He was told to fill the shelves, so he became one. A plank for shoulders with the price strip still on it, tins
# between the ribs, a jar of soul where the heart was, a lid for a shield and a can opener nobody should own.

@model('mon_pantry_skeleton', tris=9130, size=1.9)
def mon_pantry_skeleton(m):
    b(m)
    BN = C('#937650'); IV = C('#d6c394'); BND = C('#38210f'); BRD = C('#1d120c'); DK = C('#1a1018')
    m.alias = {CL: PA, 'srfw_canvas': PA}; m.dirt = (C('#4c3a2a'), 0.4, 0.55); m.cavity = 0.7
    m.later(lambda skins: aged(m, skins, BN, C('#ecdcb0'), BND, {'skull': 0.85, 'jawb': 0.7}))
    r = skeleton(m, H=1.84, hip=0.47, hunch=16, y0=0.07, sh_w=0.31, hip_w=0.12, stance=1.7, knee=0.09, neck=0.06, head_r=0.21, head_fwd=0.17, ua=0.32, fa=0.31, hand=0.11,
                 armR=dict(spread=42, swing=4, elbow=74, twist=-14), armL=dict(spread=30, swing=26, elbow=74, twist=-30), turn=14)
    Q, Hc, S, Pc = r.Q, r.Hc, r.S, r.Pc
    # ---- skull: long, lantern-jawed, one socket bigger than the other
    m.bone('jaw', Hc + V((0, 0.02, -0.09)), 'head')
    g = m.group('skull', voxel=0.011, tris=1000, smooth=4, cavity=0.55)
    m.ell(Hc + V((0, 0.03, 0.05)), (0.17, 0.195, 0.165), IV, 'head', fuse=g, mat=B_)
    m.ell(Hc + V((0, -0.115, -0.06)), (0.105, 0.085, 0.095), IV, 'head', fuse=g, mat=B_)
    for sx in (1, -1):
        m.cap(Hc + V((sx * 0.025, -0.155, 0.075 + 0.012 * sx)), Hc + V((sx * 0.135, -0.11, 0.115 - 0.02 * sx)), 0.034, 0.028, IV, 'head', fuse=g, mat=B_)
        m.cap(Hc + V((sx * 0.06, -0.15, -0.05)), Hc + V((sx * 0.165, -0.03, -0.03)), 0.034, 0.026, IV, 'head', fuse=g, mat=B_)
    for sx in (1, -1):                                               # his eyes light his own brow and cheeks
        m.paint(Hc + V((sx * 0.085, -0.15, 0.03)), (0.085, 0.08, 0.095), C('#9a5ae0'), 0.75, 0.25, 0.0, group=g)
    skullpaint(m, g, Hc, (0.056, 0.075, 0.056), 0.076, -0.165, 0.022, DK)
    m.sculpt(g, s_bulge(Hc + V((0, -0.2, -0.045)), (0.022, 0.05, 0.032), -0.05)); m.paint(Hc + V((0, -0.19, -0.045)), (0.03, 0.05, 0.042), DK, 1.0, 0.6, 0.0, group=g)
    m.sculpt(g, s_groove([Hc + V((-0.1, -0.1, 0.13)), Hc + V((-0.14, -0.03, 0.12)), Hc + V((-0.12, 0.04, 0.17))], 0.009, 0.016)); m.sculpt(g, s_lumps(9, 0.006))
    m.paint(Hc + V((0, 0.1, -0.1)), (0.24, 0.2, 0.1), BND, 0.8, group=g)
    g = m.group('jawb', voxel=0.011, tris=300)
    m.tube([Hc + V((-0.13, 0.0, -0.085)), Hc + V((-0.11, -0.1, -0.185)), Hc + V((0, -0.185, -0.215)), Hc + V((0.11, -0.1, -0.185)), Hc + V((0.13, 0.0, -0.085))], [0.028, 0.034, 0.048, 0.034, 0.028], IV, 'jaw', fuse=g, mat=B_, n=8)
    for i in range(6):
        x = -0.07 + 0.028 * i; y = -0.185 + 3.5 * x * x
        if i != 4:
            m.cone(Hc + V((x, y, -0.1)), Hc + V((x, y - 0.002, -0.152)), 0.015, 0.0125, light(IV, 0.4), 'head', n=6, mat=B_, thr=65)
        if i != 1:
            m.cone(Hc + V((x, y + 0.008, -0.2)), Hc + V((x, y + 0.004, -0.158 + 0.01 * (i % 2))), 0.0145, 0.012, light(IV, 0.32), 'jaw', n=6, mat=B_, thr=65)
    m.bone('eyes', Hc + V((0, -0.08, 0.022)), 'head')
    for sx, rr in ((1, 0.042), (-1, 0.03)):
        soul_eye(m, Hc + V((sx * 0.076, -0.098, 0.022)), rr * 1.1, (sx * 0.12, -1, 0.05), 'eyes', n=12)
    # ---- the hat: a tin of beans, opened badly, its lid still on by a thread
    Rh = Euler((rad(-16), rad(11), 0)).to_matrix(); ax = Rh @ V((0, 0, 1)); h0 = Hc + V((-0.02, 0.05, 0.165)); hr, hh = 0.142, 0.2; m.bone('hat', h0, 'head')
    m.lathe([(0, 0), (hr * 0.95, 0), (hr * 1.04, 0.014), (hr * 0.97, 0.03), (hr * 0.97, hh - 0.03), (hr * 1.04, hh - 0.012), (hr * 0.98, hh), (hr * 0.88, hh - 0.012), (hr * 0.86, hh * 0.72), (0, hh * 0.72)], STL, 'hat', base=h0, axis=ax, n=14, mat=FE, thr=45)
    m.lathe([(hr * 0.96, 0.034), (hr * 1.02, 0.036), (hr * 1.02, hh - 0.036), (hr * 0.96, hh - 0.034)], RED2, 'hat', base=h0, axis=ax, n=14, mat=PA, thr=45)
    m.lathe([(hr * 0.99, 0.075), (hr * 1.05, 0.077), (hr * 1.05, 0.128), (hr * 0.99, 0.13)], CREAM, 'hat', base=h0, axis=ax, n=14, mat=PA, thr=45)
    f = Rh @ V((0, -1, 0)); rivet(m, h0 + ax * 0.102 + f * hr * 1.02, f, 0.05, GRN, 'hat', mat=PA, h=0.25, k=8)
    rnd = random.Random(3)
    for i in range(7):
        a, q = rnd.uniform(0, math.tau), rnd.uniform(0.02, 0.095); rivet(m, h0 + Rh @ V((q * math.cos(a), q * math.sin(a), hh * 0.73)), ax + V((rnd.uniform(-0.3, 0.3), rnd.uniform(-0.3, 0.3), 0)), 0.034, C('#d8601c'), 'hat', mat=B_, h=0.9, k=6)
    hinge = h0 + Rh @ V((0.02, hr * 0.98, hh)); m.bone('lid', hinge, 'hat')
    La = (Rh @ Euler((rad(-68), 0, 0)).to_matrix()); q = lambda x, y, z: hinge + La @ V((x, y, z))
    m.fin([q(hr * 0.98 * (1 + (0.09 if i % 2 else -0.05)) * math.cos(math.tau * i / 26), -hr * 0.95 + hr * 0.98 * (1 + (0.09 if i % 2 else -0.05)) * math.sin(math.tau * i / 26), 0) for i in range(26)], 0.01, STL, 'lid', mat=FE)
    m.torus(q(0, -hr * 0.95, 0), hr * 0.62, 0.008, STLD, 'lid', rot=La.to_4x4(), mat=FE, n=14, m=4)
    # ---- spine
    def vert(p, d, s, bone):
        m.lathe([(0.0, -0.028), (0.045, -0.024), (0.034, 0.0), (0.045, 0.024), (0, 0.028)], BN, bone, base=p, axis=d, n=6, mat=B_, scale=(s, s, s), thr=75)
        m.bx(p + V((0, 0.055 * s, -0.005)), (0.028 * s, 0.075 * s, 0.03 * s), BN, bone, rot=(-20, 0, 0), mat=B_, bevel=0.0)
    for i in range(7):
        k = 0.03 + i * 0.13; vert(Q(k, 0.075 + 0.02 * math.sin(k * 5)), r.u, 1.25 - 0.05 * i, 'body' if k < 0.42 else 'chest')
    vert(S.lerp(Hc, 0.4) + V((0, 0.03, -0.01)), (0, -0.6, 1), 0.95, 'chest'); vert(S.lerp(Hc, 0.75) + V((0, 0.03, -0.02)), (0, -0.6, 1), 0.85, 'head')
    m.bx(Q(0.63, 0.052), (0.35, 0.014, 0.47), C('#3b2416'), 'chest', rot=(16, 0, 0), mat=TI, bevel=0.0)                    # the back of the unit, black with age: the stock stands out against it
    # ---- the ribs are shelving: each pair bows out and stops at the front like a shelf guard, tins in between
    for k, w, dp in ((0.95, 0.2, 0.17), (0.74, 0.25, 0.215), (0.53, 0.25, 0.215), (0.34, 0.215, 0.18)):
        o = Q(k, 0.07)
        for sx in (1, -1):
            pts = [o + V((sx * 0.03, 0.03, 0.01)), o + V((sx * w * 0.85, 0.05, 0.02)), o + V((sx * w, -dp * 0.45, -0.005)), o + V((sx * w * 0.86, -dp * 1.0, -0.02)), o + V((sx * w * 0.42, -dp * 1.3, -0.018))]
            with m.paintfn(inner(pts, BN, 0.4 if 0.4 < k < 0.8 else 0.08, 0.16, 0.06)):
                m.tube(pts, [0.024, 0.03, 0.033, 0.031, 0.024], BN, 'chest', fuse=None, mat=B_, n=5, sub=1, thr=180)
            rivet(m, o + V((sx * w * 0.44, -dp * 1.28, -0.018)), (-sx, -0.4, 0), 0.032, IV, 'chest', mat=B_, h=1.0, k=6)
    tins = ((0.36, ((-0.12, 0.066, 0.13, TEAL), (0.02, 0.066, 0.13, YEL), (0.145, 0.052, 0.11, RED2))), (0.565, ((-0.135, 0.062, 0.12, RED2), (0.14, 0.066, 0.13, GRN))), (0.785, ((-0.09, 0.052, 0.1, YEL), (0.08, 0.055, 0.1, BLU))))
    for k, row in tins:
        # a real shelf: thin brown board, a pale worn front edge that the jar lights up, and a price on it
        c = Q(k, -0.055); hq = Q(0.6, -0.09); glow = lambda p, c_, hq=hq: mix(c_, C('#b566ff'), 0.75 * math.exp(-(((V(p) - hq) * (1 / 0.13)).length) ** 2)); Rb = Euler((rad(6), 0, 0)).to_matrix(); W_ = 0.4 if 0.4 < k < 0.7 else 0.37
        with m.paintfn(glow):
            m.bx(c + V((0, 0.02, -0.005)), (W_, 0.23, 0.008), C('#7d5433'), 'chest', rot=(6, 0, 0), mat=TI, bevel=0.0)
            m.bx(c + Rb @ V((0, -0.097, -0.001)), (W_, 0.008, 0.017), C('#d3a566'), 'chest', rot=(6, 0, 0), mat=TI, bevel=0.0, seg=3)
        sx_ = 1 if k > 0.5 and k < 0.7 else -1; m.bx(c + Rb @ V((sx_ * 0.055, -0.103, -0.004)), (0.052, 0.005, 0.026), YEL, 'chest', rot=(6, 0, 0), mat=PA, bevel=0.0); m.bx(c + Rb @ V((sx_ * 0.055, -0.106, -0.004)), (0.03, 0.004, 0.008), DK, 'chest', rot=(6, 0, 0), mat=PA, bevel=0.0)
        for x, tr, th_, col in row:
            front = (col is RED2 and x < 0) or col is BLU            # these two have their labels to the front
            tin(m, c + V((x, -0.045 if front else -0.03 + 0.02 * math.sin(x * 40), 0.0)), tr, th_, col, 'chest', ax=(0.05 * math.sin(x * 60), -0.1, 1), n=8 if front else 6, badge=CREAM if front else None, top=False, face=(0.15, -1, 0))
    # the heart: a jar of soul with a pinch of light left in it
    m.bone('heart', Q(0.62, -0.09), 'chest'); c = Q(0.565, -0.085)
    # white in the middle of the glass, violet out to a dark edge, a bright line where the lid sits
    with lit(m, lambda p: 0.8 if p.z > c.z + 0.112 else 1.1 - 1.05 * (abs(p.x - c.x) / 0.07) ** 1.5 - 0.55 * (abs(p.z - c.z - 0.06) / 0.06) ** 2):
        m.lathe([(0, 0), (0.058, 0.0), (0.07, 0.02), (0.072, 0.045), (0.072, 0.075), (0.069, 0.1), (0.057, 0.118), (0.052, 0.125)], VIO, 'heart', base=c, axis=(0, -0.1, 1), n=11, mat='soul', thr=180)
    m.lathe([(0, 0.12), (0.056, 0.12), (0.056, 0.155), (0, 0.155)], C('#c89a3c'), 'heart', base=c, axis=(0, -0.1, 1), n=8, mat=FE, thr=40)
    # ---- pelvis, limbs, collarbones
    m.bone('opR', r.hc[-1], 'foreR'); zx = V((-0.62, -0.3, 0.73)).normalized(); OPN = Fr(r.hc[-1], frame_zy(zx, zx.cross(V((-0.6, -0.8, 0)))).to_4x4())      # how he carries the opener: out past the shoulder, its hook to the front
    GRIP = V((0.5, -0.9, 0.12)).cross(V((0, 0, 1))).normalized() * -1; g = m.group('bones', voxel=0.0115, tris=1750, smooth=3)
    for sx in (1, -1):
        nm = r.side(sx)
        m.tube([Pc + V((sx * 0.03, 0.06, 0.02)), Pc + V((sx * 0.13, 0.06, 0.08)), Pc + V((sx * 0.18, -0.02, 0.04)), Pc + V((sx * 0.1, -0.09, -0.05)), Pc + V((0, -0.1, -0.06))], [0.04, 0.045, 0.047, 0.04, 0.035], BN, 'body', fuse=g, mat=B_, n=8)
        m.tube([S + V((0, -0.05, 0.0)), S + V((sx * 0.16, -0.07, 0.0)), r.sh[sx]], [0.025, 0.027, 0.036], BN, 'chest', fuse=g, mat=B_, n=7)
        def shaft(a, b_, bn, ra, r0, r1):                            # a thin shaft that flares into its knuckles
            m.tube([a, a.lerp(b_, 0.12), a.lerp(b_, 0.3), a.lerp(b_, 0.55), a.lerp(b_, 0.8), a.lerp(b_, 0.92), b_], [r0, r0 * 0.82, ra, ra * 0.88, ra, r1 * 0.82, r1], BN, bn, fuse=g, mat=B_, n=8)
        sh, el, wr, hj, kn, an = r.sh[sx], r.el[sx], r.wr[sx], r.hj[sx], r.kn[sx], r.an[sx]
        shaft(sh, el - (el - sh).normalized() * 0.03, 'arm' + nm, 0.031, 0.06, 0.042); shaft(hj, kn - (kn - hj).normalized() * 0.03, 'leg' + nm, 0.038, 0.072, 0.052); shaft(kn + (an - kn).normalized() * 0.035, an, 'shin' + nm, 0.035, 0.056, 0.047)
        ex = (wr - el).normalized().cross(r.d1[sx]).normalized(); fx = ex                          # the hinge of the elbow, and the two bones either side of a gap
        for s_ in (1, -1):
            m.ell(el - r.d1[sx] * 0.022 + ex * s_ * 0.042, (0.036, 0.036, 0.036), BN, 'arm' + nm, fuse=g, mat=B_, sub=2); m.ell(kn + (hj - kn).normalized() * 0.03 + V((s_ * 0.046, 0.008, 0)), (0.04, 0.047, 0.043), BN, 'leg' + nm, fuse=g, mat=B_, sub=2)
            m.tube([el + r.d2[sx] * 0.012 + ex * s_ * 0.03, el.lerp(wr, 0.25) + ex * s_ * 0.037, el.lerp(wr, 0.55) + ex * s_ * 0.04, el.lerp(wr, 0.85) + ex * s_ * 0.027, wr + ex * s_ * 0.014], [0.034, 0.021, 0.0175, 0.021, 0.034], BN, 'fore' + nm, fuse=g, mat=B_, n=7)
        m.ell(el - r.d1[sx] * -0.03 - r.d2[sx] * 0.02, (0.034, 0.034, 0.036), BN, 'fore' + nm, fuse=g, mat=B_, sub=2)                       # the point of it
        m.ell(kn + V((0, -0.062, 0.01)), (0.038, 0.024, 0.046), IV, 'shin' + nm, fuse=g, mat=B_, sub=2)                                      # a kneecap that sits proud
        m.tube([kn.lerp(an, 0.12) + V((0, -0.045, 0)), kn.lerp(an, 0.4) + V((0, -0.034, 0)), kn.lerp(an, 0.8) + V((0, -0.02, 0))], [0.02, 0.016, 0.01], BN, 'shin' + nm, fuse=g, mat=B_, n=6)      # and the ridge down the shin
        m.sculpt(g, s_groove([kn.lerp(an, 0.2) + V((sx * 0.04, -0.02, 0)), kn.lerp(an, 0.75) + V((sx * 0.032, -0.016, 0))], 0.012, 0.008))
        an = r.an[sx]; D = Matrix.Rotation(rad(sx * r.turn), 3, 'Z'); q = lambda x, y, z, An=an, D=D: V((An.x, An.y, 0)) + D @ V((x, y, z))
        m.ell(q(0, 0.015, 0.06), (0.046, 0.05, 0.045), BN, 'foot' + nm, fuse=g, mat=B_, sub=1); m.ell(q(0, 0.085, 0.036), (0.04, 0.042, 0.038), IV, 'foot' + nm, fuse=g, mat=B_, sub=2)      # a heel that sticks out behind
        for i in range(4):                                           # four long bones, daylight between them, and a toe on the end of each: these are their own pieces, so nothing can close the gaps
            x = -0.069 + 0.046 * i; L_ = (0.0, 0.03, 0.03, 0.008)[i if sx > 0 else 3 - i]
            m.tube([q(x * 0.45, -0.005, 0.066), q(x * 0.85, -0.07, 0.058), q(x * 1.1, -0.125 - L_, 0.034)], [0.021, 0.0125, 0.021], BN, 'foot' + nm, fuse=None, mat=B_, n=5, sub=1)
            m.tube([q(x * 1.14, -0.14 - L_, 0.03), q(x * 1.24, -0.178 - L_, 0.027), q(x * 1.32, -0.225 - L_, 0.015)], [0.02, 0.014, 0.0165], IV, 'foot' + nm, fuse=None, mat=B_, n=5, sub=1)
        bonefist(m, r.hc[sx], OPN.d(0, 0, 1) if sx < 0 else GRIP, (0, -1, 0.1), 0.086, IV, 'opR' if sx < 0 else 'fore' + nm, g, -sx, r.wr[sx])
    for sx in (1, -1):                                               # handled pale at the ends, brown along the shafts
        for a, b_, q_ in ((r.sh[sx], r.el[sx], 0.075), (r.el[sx], r.wr[sx], 0.085), (r.hj[sx], r.kn[sx], 0.08), (r.kn[sx], r.an[sx], 0.075)):
            for t_ in (0.38, 0.5, 0.62):
                m.paint(a.lerp(b_, t_), q_, BND, 0.5, 0.3, 0.0, group=g)
        for c_, q_ in ((r.el[sx], 0.075), (r.wr[sx], 0.055), (r.kn[sx] + V((0, -0.02, 0)), 0.095), (r.an[sx], 0.07), (r.sh[sx] + V((0, 0, 0.03)), 0.095)):
            m.paint(c_, q_, IV, 0.85, 0.45, 0.0, group=g)
    m.paint(Pc + V((0, 0.0, 0.0)), (0.27, 0.18, 0.15), BND, 0.95, 0.65, 0.0, group=g)
    lash(m, r.el[-1] + r.d2[-1] * 0.12, r.d2[-1], 0.052, 'foreR', n=2, alt=C('#b7a684'))
    # ---- the plank he carries for shoulders
    so = S + V((0, 0.1, 0.075)); m.bone('shelf', so, 'chest'); F = Fr(so, (4, -3, 0)); W = 1.12
    m.bx(F.p(0, 0, 0), (W, 0.27, 0.042), C('#a87444'), 'shelf', rot=F.R.to_4x4(), mat=TI, bevel=0.01, seg=4, warp=0.004, ends=1.35)
    m.bx(F.p(0, -0.142, 0.004), (W - 0.03, 0.016, 0.066), C('#a8946c'), 'shelf', rot=F.R.to_4x4(), mat=PA, bevel=0.004)
    for i, x in enumerate((-0.44, -0.29, 0.27, 0.42)):
        m.bx(F.p(x, -0.153, 0.004), (0.1, 0.01, 0.05), YEL if i % 2 else TEAL, 'shelf', rot=F.R.to_4x4(), mat=PA, bevel=0.0); m.bx(F.p(x - 0.01, -0.16, 0.004), (0.05, 0.006, 0.018), DK if i % 2 else CREAM, 'shelf', rot=F.R.to_4x4(), mat=PA, bevel=0.0)
    for sx in (1, -1):
        a, e = F.p(sx * 0.3, 0.0, -0.02), Q(0.62, 0.1, sx * 0.08); m.cone(a, e, 0.014, 0.014, STLD, 'chest', n=5, mat=FE)
    for i, (x, y, tr, th_, col, bn) in enumerate(((0.33, 0.0, 0.085, 0.19, TEAL, 'can1'), (0.49, -0.02, 0.06, 0.13, YEL, 'can2'), (-0.3, 0.02, 0.07, 0.15, BLU, 'can3'), (-0.46, 0.0, 0.075, 0.17, RED2, 'can4'))):      # only the outer two show their badge
        p = F.p(x, y, 0.021); m.bone(bn, p, 'shelf'); tin(m, p, tr, th_, col, bn, ax=F.d(0.03 * (-1) ** i, 0.02, 1), n=7, badge=CREAM if i in (0, 3) else None, top=i > 0)
    p = F.p(0.33, 0.0, 0.215); tin(m, p, 0.06, 0.12, RED2, 'can1', ax=F.d(-0.08, 0.05, 1), badge=None, n=7)
    # ---- clip-on bow tie: company policy
    p = Q(0.99, -0.16)
    for sx in (1, -1):
        m.fin([p + V((0, 0, 0.012)), p + V((sx * 0.085, -0.005, 0.045)), p + V((sx * 0.095, -0.005, -0.04)), p + V((0, 0, -0.014))][::sx], 0.022, TEAL, 'chest', mat=CL)
    m.ball(p + V((0, -0.012, 0)), 0.022, dark(TEAL, 0.6), 'chest', mat=CL, sub=1)
    # ---- three tags, tied on: the forearm, the thigh, and one off the shin that hangs down behind the heel
    stringtag(m, 'tag1', 'foreL', r.el[1] + r.d2[1] * 0.085, r.d2[1], 0.052, (0, 0, -1), (0.0, 0.0, -0.075), (0, -0.12, -1), (1, 0.25, 0))
    stringtag(m, 'tag2', 'legR', r.hj[-1].lerp(r.kn[-1], 0.42), r.kn[-1] - r.hj[-1], 0.045, (-1, 0.1, 0), (-0.035, 0.0, -0.06), (-0.22, 0.02, -1), (0.35, -0.94, 0))
    stringtag(m, 'tag3', 'shinL', r.an[1].lerp(r.kn[1], 0.62), r.kn[1] - r.an[1], 0.05, (0.8, 0.6, 0), (0.03, 0.025, -0.05), (0.22, 0.12, -1), (0.6, -0.8, 0), s=1.3)
    # ---- the can opener
    f = OPN; fr = f.R.to_4x4(); ST2 = light(STL, 0.2)
    for x, l0 in ((-0.026, -0.19), (0.026, -0.16)):
        m.bx(f.p(x, 0, 0.17), (0.028, 0.026, 0.74), STL, 'opR', rot=fr, mat=FE, bevel=0.007)
        m.tube([f.p(x * 1.8, 0, l0), f.p(x * 1.3, 0, -0.07), f.p(x, 0, 0.12)], [0.03, 0.032, 0.028], TEAL, 'opR', fuse=None, mat=PA, n=7, sub=2)
    m.fin([f.p(x, -0.02, z) for x, z in ((-0.075, 0.44), (0.07, 0.44), (0.1, 0.56), (0.075, 0.7), (-0.06, 0.72), (-0.1, 0.6))], 0.036, STLD, 'opR', mat=FE)
    # the hook: a real tin-opener's beak, forged. A thick dark back, flat cheeks, a ground bevel down to a thin bright edge
    # with four bites out of it, and what was in the last tin dried on at the root
    BK = ((0.03, 0.725), (0.13, 0.775), (0.235, 0.785), (0.33, 0.75), (0.4, 0.68), (0.437, 0.585), (0.437, 0.485), (0.402, 0.385)); ED = ((0.045, 0.55), (0.115, 0.572), (0.185, 0.585), (0.245, 0.575), (0.295, 0.545), (0.33, 0.5), (0.355, 0.45), (0.392, 0.38))
    NB, BITE = 19, {4: 0.02, 8: 0.026, 11: 0.018, 14: 0.022}

    def along(P2, t):
        t *= len(P2) - 1; i = min(len(P2) - 2, int(t)); u = t - i; a, b_, c, d = (V((*P2[max(0, min(len(P2) - 1, j))], 0)) for j in (i - 1, i, i + 1, i + 2)); return 0.5 * (2 * b_ + (c - a) * u + (2 * a - 5 * b_ + 4 * c - d) * u * u + (3 * b_ - a - 3 * c + d) * u ** 3)
    import bmesh
    rows, bev = [], []; bA, bB = bmesh.new(), bmesh.new(); cA, cB = [], []; GORE = C('#8c2412'); BACK, CHEEK, GRIND, EDGE = C('#dbe2ea'), C('#959cab'), C('#565b69'), C('#f4f8ff')      # a light line along the curve of the back, steel cheeks, and dark only in the hollow of the bite
    for i in range(NB):
        t = i / (NB - 1); k_, e_ = along(BK, t), along(ED, t); dv = k_ - e_; e2 = e_ + dv * min(0.5, BITE.get(i, 0) / max(dv.length, 0.01)); g_ = k_.lerp(e_, 0.6); th = 0.024 * (1 - 0.72 * t ** 2.2); go = max(0.0, 1 - t / 0.42) * (0.75 + 0.25 * math.sin(i * 2.3))
        w = lambda q, y: f.p(q.x, y - 0.005, q.y)
        rows.append([bA.verts.new(w(k_, -th * 0.6)), bA.verts.new(w(k_.lerp(e_, 0.14), -th)), bA.verts.new(w(g_, -th * 0.8)), bA.verts.new(w(g_, th * 0.8)), bA.verts.new(w(k_.lerp(e_, 0.14), th)), bA.verts.new(w(k_, th * 0.6))]); cA += [mix(c, GORE, go * x) for c, x in ((BACK, 0.3), (CHEEK, 0.5), (CHEEK, 0.9), (CHEEK, 0.9), (CHEEK, 0.5), (BACK, 0.3))]
        bev.append([bB.verts.new(w(q, y)) for q, y in ((g_, -th * 0.8), (e2, -0.0015), (e2, 0.0015), (g_, th * 0.8))]); cB += [mix(c, GORE, go * x) for c, x in ((GRIND, 0.9), (EDGE, 0.7), (EDGE, 0.7), (GRIND, 0.9))]
    for bm_, rr_, ring in ((bA, rows, ((0, 1), (1, 2), (3, 4), (4, 5), (5, 0))), (bB, bev, ((0, 1), (2, 3)))):
        for r0, r1 in zip(rr_, rr_[1:]):
            for a, b_ in ring:
                bm_.faces.new((r0[a], r0[b_], r1[b_], r1[a]))
    bA.faces.new(rows[-1])
    for bm_, cc in ((bA, cA), (bB, cB)):
        pc = m._add(bm_, CHEEK, 'opR', FE, None, 42); assert len(pc['v']) == len(cc), (len(pc['v']), len(cc)); pc['vc'] = cc
    n0 = f.d(0, 1, 0)                                                # the bevel is two open strips: face each one out from the middle of the blade
    pc['f'] = [q if (V(pc['v'][q[1]]) - V(pc['v'][q[0]])).cross(V(pc['v'][q[2]]) - V(pc['v'][q[0]])).dot(n0) * (1 if any(j % 4 == 3 for j in q) else -1) > 0 else q[::-1] for q in pc['f']]
    wc = f.p(-0.12, 0.045, 0.6); m.bone('wheel', wc, 'opR')            # the wheel is on the side he shows you
    m.lathe([(0, -0.012), (0.12, -0.012), (0.165, 0.0), (0.12, 0.012), (0.055, 0.012), (0.045, 0.03), (0, 0.03)], ST2, 'wheel', base=wc, axis=f.d(0, 1, 0), n=16, mat=FE, thr=25)
    cog(m, wc - f.d(0, 0.03, 0), f.d(0, 1, 0), 0.115, 10, 0.03, C('#b08a3a'), 'wheel', mat=FE, hub=False)
    m.bx(wc + f.d(0, 0.05, 0), (0.2, 0.02, 0.05), C('#b08a3a'), 'wheel', rot=(f.R @ Euler((0, rad(30), 0)).to_matrix()).to_4x4(), mat=FE, bevel=0.008)
    # ---- the shield: the lid of a catering tin, prised off, pull-ring for a boss
    out = V((0.5, -0.9, 0.12)).normalized(); c = r.hc[1] + out * 0.098; m.bone('shield', c, 'foreL'); Fz = frame_zy(out, (0, 0, 1)); Rr = 0.3; hb = r.hc[1]
    m.tube([c + GRIP * 0.13, hb + GRIP * 0.115 + out * 0.03, hb + GRIP * 0.08, hb - GRIP * 0.08, hb - GRIP * 0.115 + out * 0.03, c - GRIP * 0.13], 0.017, STLD, 'shield', fuse=None, mat=FE, n=6, sub=1)       # the handle, soldered on
    up_ = Fz @ V((0, 1, 0)); m.tube([c + up_ * 0.15, hb + up_ * 0.1 - out * 0.05, hb - out * 0.105, hb - up_ * 0.1 - out * 0.05, c - up_ * 0.15], 0.015, TWINE, 'shield', fuse=None, mat=CL, n=6, sub=2)      # and twine over the back of the hand, in case
    m.fin([c + Fz @ V((Rr * (1.05 if i % 2 else 0.95) * math.cos(math.tau * i / 32), Rr * (1.05 if i % 2 else 0.95) * math.sin(math.tau * i / 32), 0)) for i in range(32)], 0.014, STLD, 'shield', mat=FE)
    m.lathe([(Rr * 0.94, 0.0), (Rr * 0.88, 0.03), (Rr * 0.8, 0.012), (Rr * 0.6, 0.012), (Rr * 0.55, 0.026), (Rr * 0.5, 0.012), (0, 0.016)], STL, 'shield', base=c, axis=out, n=20, mat=FE, thr=40)
    m.torus(c + out * 0.035 + Fz @ V((0, -0.05, 0)), 0.06, 0.014, light(STL, 0.3), 'shield', rot=Fz.to_4x4(), mat=FE, n=12, m=5); m.bx(c + out * 0.03 + Fz @ V((0, 0.05, 0)), (0.05, 0.11, 0.022), light(STL, 0.3), 'shield', rot=Fz.to_4x4(), mat=FE, bevel=0.008)

    # ---- moves
    CANS = ('can1', 'can2', 'can3', 'can4')

    def plumb(p, lim=20):                                            # the tag on his wrist hangs: whatever the arm does, it is never more than lim degrees off the vertical
        w0 = B._wm(m, {**p, 'tag1': [0] * 6 + [1] * 3}, 'tag1').to_3x3().normalized(); w = B._wm(m, p, 'tag1').to_3x3().normalized(); d = w @ V((0, 0, -1)); a = math.degrees(d.angle(V((0, 0, -1))))
        if a <= lim:
            return p
        o = p.get('tag1') or T(); to = V((0, 0, -1)).slerp(d, lim / a); return {**p, 'tag1': T(*o[:3], *B._eul(w0.transposed() @ d.rotation_difference(to).to_matrix() @ w))}
    clip0 = m.clip; m.clip = lambda nm, dur, fn, *a, **k: clip0(nm, dur, fn if nm == 'death' else (lambda t: plumb(fn(t))), *a, **k)

    def rattle(t, k, n=2):
        return {c_: T(0, 0, k * 0.022 * abs(math.sin(math.pi * (t * n + i * 0.23))), 5 * k * math.sin(math.tau * (t * n + i * 0.3)), 4 * k * math.sin(math.tau * (t * n + i * 0.17)), 0) for i, c_ in enumerate(CANS)}
    m.clip('idle', 2.6, lambda t: legs(m, {
        'body': T(0.02 * sn(t), 0, -0.012 + 0.008 * sn(t * 2), 0, 2 * sn(t), 0), 'chest': R(2 * sn(t * 2, 0.1), 0, 5 * sn(t, 0.1)), 'shelf': R(0, 2.5 * sn(t, 0.3), 0), **rattle(t, 0.35 * bump(t, 0.52, 0.6, 0.75), 6),
        'head': R(2 * sn(t * 2, 0.2), 12 * sn(t, 0.2), 14 * sn(t, 0.05) - 30 * bump(t, 0.55, 0.65, 0.85)), 'jaw': R(4 + 14 * max(0, math.sin(math.tau * t * 7)) * bump(t, 0.5, 0.62, 0.74), 0, 0), 'lid': R(4 * sn(t * 2, 0.4) - 14 * bump(t, 0.54, 0.62, 0.8), 0, 0),
        'armR': R(3 * sn(t * 2, 0.2), 0, 0), 'foreR': R(-5 * sn(t * 2, 0.3), 0, 0), 'armL': R(3 * sn(t * 2, 0.35), 0, 0), 'wheel': spin(m, 'wheel', f.d(0, -1, 0), 360 * seg(t, 0.55, 0.8)), 'heart': P(s=1 + 0.07 * sn(t * 2)),
        'tag1': R(9 * sn(t * 2), 7 * sn(t, 0.3), 0), 'tag2': R(4 * sn(t * 2, 0.2), 5 * sn(t, 0.1), 0)}), True)
    # 4.4 m/s in the game at his size of 1.12: 0.836 m of ground under each planted foot
    # hips one way, ribs the other, the lid swinging through, the opener nodding a beat late, the plank seesawing with the stock on it
    pl = lambda t, d=0.0: 0.5 + 0.5 * math.cos(2 * math.tau * (t - 0.03 - d))                    # 1 as each heel lands
    # the opener goes ahead of him at chest height, a quarter turned out, hook down: never between you and his face
    ew = lambda *a: Euler([rad(x) for x in a], 'XYZ').to_matrix()

    def carry(nod):
        z_ = V((-0.44, -0.9, 0.46 + nod)).normalized(); x_ = V((-0.62, 0.1, -0.8)); x_ = (x_ - z_ * x_.dot(z_)).normalized(); fr_ = lambda x, z: Matrix((x, z.cross(x), z)).transposed()
        return [math.degrees(a) for a in ((ew(10, 0, 0) @ ew(10, -2, -4) @ ew(4, 0, 0)).inverted() @ fr_(x_, z_) @ fr_(OPN.d(1, 0, 0), OPN.d(0, 0, 1)).inverted()).to_euler('XYZ')]
    gait(m, dur=0.56, step=0.836, lift=0.2, stance=0.38, bob=0.05, crouch=0.06, sway=0.03, lean=8, roll=6, yaw=10, arm=22, fore=12, bend=2, armk=(1.25, 0.25), extra=lambda t: {
        'chest': R(0, 0, 5 * math.cos(math.tau * t)), 'armL': R(-6, 0, 0), 'shield': R(9 * sn(t, 0.05), 0, 0),
        'armR': R(10, -2, -4), 'foreR': R(6 + 4 * pl(t, 0.14), 0, 0), 'opR': R(*carry(0.06 * pl(t, 0.27))),
        'jaw': R(4 + 16 * pl(t, 0.05) ** 2, 0, 0), 'head': R(9 * pl(t, 0.06) ** 2 - 3, 6 * sn(t, 0.3), 0), 'lid': R(-16 + 20 * pl(t, 0.2), 0, 0), 'shelf': T(0, 0, 0.012 * pl(t, 0.2), 3 * sn(t * 2, 0.2), 9 * sn(t, 0.12), 0),
        **{c_: T(0, 0, 0.035 * max(0.0, math.sin(math.tau * (t * 2 + i * 0.31))), 6 * sn(t * 2, i * 0.37), 9 * sn(t * 3, i * 0.29), 0) for i, c_ in enumerate(CANS)},
        'tag1': R(26 * sn(t * 2), 0, 0), 'tag2': R(-14 + 16 * sn(t * 2, 0.3), 0, 0), 'tag3': R(10 + 18 * sn(t, 0.2), 8 * sn(t, 0.1), 0), 'heart': P(s=1 + 0.1 * sn(t * 2))})
    WIND = {'body': T(0, 0.1, -0.04, -8, 0, -22), 'chest': R(-10, 6, -26), 'head': R(2, 0, 44), 'jaw': R(26, 0, 0), 'armR': R(-105, 10, 0), 'foreR': R(-20, 0, 0), 'opR': R(-14, 16, 0), 'armL': R(-30, 0, 10), 'lid': R(24, 0, 0), 'shelf': R(-6, 8, 0), '@L': T(0, -0.08, 0), 'tag1': R(30, 0, 0)}
    HIT = {'body': T(0, -0.28, -0.15, 16, 0, 22), 'chest': R(8, 0, 32), 'head': R(-16, 0, -44), 'jaw': R(0, 0, 0), 'armR': R(-14, 12, 0), 'foreR': R(8, 0, -18), 'opR': R(38, -56, 0), 'armL': R(34, -20, 0), 'lid': R(-30, 0, 0), 'shelf': R(8, -8, 0), '@L': T(0, -0.4, 0), '@R': T(0, 0.02, 0, 32),
           'can1': T(0, -0.02, 0.03, 12), 'can2': T(0, 0, 0.05, 20), 'can3': T(0, 0, 0.04, 14), 'can4': T(0, 0, 0.05, 18), 'tag1': R(-38, 0, 0)}

    def attack(t):
        p = seq(t, [(0, {}), (0.27, WIND, 'o'), (0.42, HIT, 'I'), (0.56, {**HIT, 'jaw': R(22, 0, 0), 'lid': R(8, 0, 0), 'can1': T(), 'can2': T(), 'can3': T(), 'can4': T()}, 'o'), (1, {})])
        p['wheel'] = spin(m, 'wheel', f.d(0, -1, 0), 1080 * seg(t, 0.12, 0.7)); return legs(m, p)
    m.clip('attack', 0.64, attack, False)
    m.clip('hit', 0.36, lambda t: legs(m, seq(t, [(0, {}), (0.22, {'body': T(0, 0.13, -0.04, -14, 0, 12), 'chest': R(-14, 0, 12), 'head': T(0, 0.05, 0.05, -34, 12, 20), 'jaw': R(40, 0, 0), 'lid': R(-40, 0, 0), 'armR': R(-30, 24, 0), 'armL': R(-24, -20, 0), 'shelf': T(0, 0, 0.03, -8, 7, 0),
        'can1': T(0, 0, 0.09, 10, 8, 0), 'can2': T(0, 0, 0.12, -10, 12, 0), 'can3': T(0, 0, 0.1, 8, -10, 0), 'can4': T(0, 0, 0.11, -12, -8, 0), '@R': T(0, 0.12, 0)}, 'o'), (0.6, {'head': T(0, 0, 0, 10, 0, -6), 'jaw': R(4, 0, 0)}), (1, {})])), False)
    # death: stock-take. He lets go of everything; the plank drops, the tins roll, the skull lands last in its hat
    g90 = {'can1': ((0.62, -0.3, 0.09), (90, 0, 50), 0.12), 'can2': ((0.8, 0.12, 0.065), (90, 0, 120), 0.1), 'can3': ((-0.62, -0.42, 0.075), (90, 0, -40), 0.14), 'can4': ((-0.78, 0.16, 0.0), (0, 0, 30), 0.12)}
    eu = lambda a: Euler([rad(x) for x in a], 'XYZ').to_matrix()
    def laid(arm, d, to):                                            # the turn that lays what he held down flat, whatever his arm is doing
        return [math.degrees(x) for x in V(d).rotation_difference(eu(arm).inverted() @ V(to)).to_euler('XYZ')]
    oD = laid((30, 80, 0), OPN.d(0, 0, 1), (-0.85, -0.45, -0.24)); to = lambda a, b_: tuple(math.degrees(x) for x in V(a).rotation_difference(V(b_)).to_euler('XYZ'))
    aD, bD = V((0.86, -0.5, -0.06)).normalized(), V((0.55, -0.83, -0.04)).normalized(); s0 = V((0.36, -0.06, 0.11)); e0 = s0 + aD * (r.el[1] - r.sh[1]).length; h0_ = e0 + bD * (r.hc[1] - r.el[1]).length      # the arm goes down straight and flat, and the lid lies face up past the fist
    fall_apart(m, {'body': ((0.0, 0.1, 0.1), (74, 0, 24), 0.12), 'chest': ((0.03, -0.02, 0.24), (78, 8, -16), 0.1), 'legL': ((0.3, 0.05, 0.07), (82, 0, 60), 0.0), 'shinL': ((0.26, -0.2, 0.07), (86, 0, -50), 0.02),
                   'legR': ((-0.28, 0.12, 0.07), (88, 0, -70), 0.0), 'shinR': ((-0.2, -0.26, 0.07), (84, 0, 24), 0.03), 'armR': ((-0.4, -0.12, 0.09), (30, 80, 0), 0.05), 'armL': (tuple(s0), to(r.d1[1], aD), 0.06), 'foreL': (tuple(e0), to(r.d2[1], bD), 0.08), 'shield': ((h0_.x + 0.1, h0_.y - 0.3, 0.025), to(out, (0.03, 0.05, 1)), 0.16),
                   'shelf': ((0.0, 0.42, 0.05), (-4, 2, 8), 0.02), **g90, 'head': ((0.0, -0.36, 0.2), (-6, 76, -34), 0.2), 'hat': ((-0.42, -0.74, 0.147), to(ax, (-0.55, -0.83, 0.0)), 0.24)}, dur=1.3,
               extra=lambda t: {'opR': R(*[x * seg(t, 0.2, 0.5) for x in oD]), 'eyes': P(s=1 - 0.999 * seg(t, 0.62, 0.92)), 'heart': P(s=1 - 0.75 * seg(t, 0.55, 1.0)), 'jaw': R(26 * bump(t, 0.05, 0.2, 0.7) + 34 * seg(t, 0.74, 0.84), 0, 14 * seg(t, 0.74, 0.84)), 'lid': R(-70 * bump(t, 0.7, 0.85, 1.0), 0, 0)})


# ------------------------------------------------------------------ mon_pantry_ghoul
# Kept in the back, wrapped and trussed like a rolled roast. Unwrapped itself most of the way. Arms down to the
# floor, an apron of butcher's paper, and a jaw on two bits of string that opens until you can see the light inside.

PIG = [(-0.98, 0.1), (-1.0, 0.24), (-0.9, 0.3), (-0.82, 0.42), (-0.74, 0.62), (-0.62, 0.5), (-0.4, 0.56), (-0.05, 0.6), (0.35, 0.58), (0.68, 0.46), (0.82, 0.3), (0.98, 0.42), (1.0, 0.3), (0.88, 0.16), (0.84, -0.06), (0.74, -0.24), (0.74, -0.6), (0.54, -0.6),
       (0.5, -0.3), (0.2, -0.36), (-0.2, -0.36), (-0.34, -0.28), (-0.38, -0.6), (-0.58, -0.6), (-0.6, -0.24), (-0.74, -0.1), (-0.86, -0.02)]
PIGCUT = [((-0.52, 0.54), (-0.42, -0.3)), ((-0.04, 0.62), (0.02, -0.38)), ((0.46, 0.56), (0.4, -0.34))]


def stamp(m, S, w, ink, paper, ws, bone='root', mat=PA):
    """The butcher's chart, printed on a curved sheet: a pig in ink with the cuts left blank. S(x, y, h) = the point x, y metres
    from the middle of the print, h above the paper; ws(x, y) = its weights."""
    bm = bmesh.new(); f = bm.faces.new([bm.verts.new((x * w, y * w, 0)) for x, y in PIG]); bmesh.ops.triangulate(bm, faces=[f])
    bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if e.calc_length() > w * 0.45], cuts=1); bmesh.ops.triangulate(bm, faces=bm.faces[:])
    rows = [([v.co.copy() for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces], 0.013, ink)]
    bm.verts.index_update(); rows[0] = ([v.co.copy() for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces], 0.013, ink); bm.free()
    for a, b_ in PIGCUT:
        a, b_ = V((a[0], a[1], 0)) * w, V((b_[0], b_[1], 0)) * w; s_ = (b_ - a).normalized().cross(V((0, 0, 1))) * w * 0.026
        vs = [q for t in range(4) for q in (a.lerp(b_, t / 3) + s_, a.lerp(b_, t / 3) - s_)]; rows.append((vs, [[2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2] for i in range(3)], 0.0165, paper))
    e = V((-0.74, 0.27, 0)) * w; rows.append(([e + V((math.cos(a), math.sin(a), 0)) * w * 0.05 for a in [math.tau * i / 6 for i in range(6)]], [list(range(6))], 0.0165, paper))
    for vs, fs, h, col in rows:
        bm = bmesh.new(); bv = [bm.verts.new(S(v.x, v.y, h)) for v in vs]
        for q in fs:
            bm.faces.new([bv[i] for i in q])
        nn = (S(0, 0, 0.05) - S(0, 0, 0)).normalized(); pc = m._add_open(bm, col, mat, nn, 180); pc['w'] = [ws(v.x, v.y) for v in vs]; pc['aok'] = 0.4; bm.free()


@model('mon_pantry_ghoul', tris=9130, size=1.7)
def mon_pantry_ghoul(m):
    b(m)
    SK = C('#65705a'); SKD = C('#4c5746'); COLD = C('#3d6156'); RAW = C('#c23c3a'); FAT = C('#a9a45e'); VEIN = C('#352f52'); PAP = C('#f4e4c8'); PAPD = C('#b8946c'); BLOOD = C('#7e1420'); TOOTH = C('#e8d9a2'); NAIL = C('#241c22'); MAW = C('#2c0a18'); GUM = C('#5c1a28')
    M_ = 'srfw_skin'; m.alias = {'srfw_canvas': PA, CL: PA, 'srfw_fur': PA}
    m.dirt = (C('#4a3a3c'), 0.2, 0.25); m.cavity = 0.85; m.hue = 0.1; m.noise = 0.13
    r = skeleton(m, H=1.62, hip=0.4, hunch=43, y0=0.24, sh_w=0.35, hip_w=0.15, stance=1.8, knee=0.25, neck=-0.1, head_r=0.22, head_fwd=0.26, ua=0.53, fa=0.54, hand=0.14,
                 armR=dict(spread=34, swing=20, elbow=22, twist=10), armL=dict(spread=26, swing=34, elbow=10, twist=0), turn=20)
    Q, Hc, S, Pc = r.Q, r.Hc, r.S, r.Pc; nb = V((0, r.u.z, -r.u.y))      # nb: straight out of the back
    jh = Hc + V((0, -0.03, -0.05)); m.bone('jaw', jh, 'head'); m.bone('ton1', jh + V((0, -0.12, -0.08)), 'jaw'); m.bone('ton2', jh + V((0, -0.34, -0.09)), 'ton1')
    g = m.group('skin', voxel=0.0125, tris=4300, smooth=3)
    mg = dict(fuse=g, mat=M_); TIP = {}; EYE = {sx: Hc + V((sx * 0.098, -0.2, 0.09)) for sx in (1, -1)}
    # ---- trunk: a rolled joint gone lean. Belly hung low, ribs, a ridge of knuckles down the back, blades like coat hangers
    m.tube([Q(-0.02, 0.05), Q(0.3, 0.07, 0, 0.02), Q(0.65, 0.08, 0, 0.07), Q(0.98, 0.02, 0, 0.03)], [0.175, 0.205, 0.265, 0.18], SK, n=12, bones=['body', 'body', 'chest', 'chest'], **mg)
    m.ell(Q(0.28, -0.12, 0, -0.06), (0.2, 0.17, 0.17), SK, 'body', **mg)
    for i in range(8):
        k = 0.1 + i * 0.125; m.ell(Q(k) + nb * (0.215 + 0.1 * math.sin(k * 2.7)), (0.034, 0.045, 0.04), SK, 'body' if k < 0.42 else 'chest', sub=1, **mg)
    m.tube([Q(0.9, 0.0), S.lerp(Hc, 0.5) + V((0, 0.02, 0.02)), Hc + V((0, 0.08, 0.0))], [0.15, 0.1, 0.12], SK, 'chest', n=10, **mg)
    for sx in (1, -1):
        # the blade: a flat three-cornered plate under the hide, its spine a low ridge out to the point of the shoulder; and over all of it
        # one sheet of skin and old muscle stretched from the neck to the cap, another from the collarbone down into the chest
        tip = r.sh[sx] + V((sx * -0.01, 0.015, 0.062)); a0, a1 = Q(0.95, 0, sx * 0.085) + nb * 0.23, Q(0.5, 0, sx * 0.13) + nb * 0.32
        web(m, a0, a1, tip, 0.05, SK, 'chest', g, sag=-0.012)
        m.tube([a0 - r.u * 0.05 + nb * 0.012, (a0 - r.u * 0.05).lerp(tip, 0.55) + nb * 0.024, tip + nb * 0.004], [0.017, 0.023, 0.024], SK, 'chest', n=7, **mg); m.tube([a0, a0.lerp(a1, 0.5) + nb * 0.012, a1], [0.024, 0.021, 0.028], SK, 'chest', n=7, **mg)
        nk = S.lerp(Hc, 0.62) + V((sx * 0.055, 0.05, 0.045)); web(m, nk, a0 + nb * 0.01, tip, 0.05, SK, 'chest', g, sag=0.012); web(m, nk, tip, S + V((sx * 0.06, -0.09, -0.02)), 0.045, SK, 'chest', g, sag=-0.014)
        web(m, S + V((sx * 0.04, -0.09, -0.01)), r.sh[sx] + V((sx * -0.01, -0.055, 0.045)), Q(0.66, -0.13, sx * 0.17), 0.05, SK, 'chest', g, sag=0.008)
    for i in range(4):                                               # and down past the belt to a stump of tail
        m.ell(Q(0.02 - i * 0.075, 0) + nb * (0.215 - 0.012 * i * i) + V((0, 0.0, 0)), (0.042 - 0.004 * i, 0.045, 0.04), SK, 'body', sub=1, **mg)
    # ---- head: a long bald egg with no chin of its own, because the jaw left
    m.ell(Hc + V((0, 0.03, 0.09)), (0.155, 0.21, 0.16), SK, 'head', rot=(-18, 0, 0), sub=3, **mg)
    m.ell(Hc + V((0, -0.17, 0.035)), (0.12, 0.12, 0.07), SK, 'head', **mg)
    m.tube([Hc + V((-0.168, -0.09, 0.128)), Hc + V((-0.102, -0.19, 0.158)), Hc + V((-0.03, -0.215, 0.118)), Hc + V((0.03, -0.215, 0.118)), Hc + V((0.102, -0.19, 0.158)), Hc + V((0.168, -0.09, 0.128))], [0.03, 0.04, 0.03, 0.03, 0.04, 0.03], SK, 'head', n=8, **mg)
    m.tube([Hc + V((0, -0.2, 0.115)), Hc + V((0, -0.265, 0.082)), Hc + V((0, -0.312, 0.046))], [0.03, 0.026, 0.028], SK, 'head', n=7, **mg)
    for sx in (1, -1):
        m.tube([Hc + V((sx * 0.07, -0.23, 0.02)), Hc + V((sx * 0.14, -0.14, 0.03)), Hc + V((sx * 0.15, 0.0, 0.05))], [0.026, 0.034, 0.03], SK, 'head', n=7, **mg)
        m.tube([Hc + V((sx * 0.14, 0.04, 0.08)), Hc + V((sx * 0.25, 0.1, 0.16)), Hc + V((sx * 0.31, 0.2, 0.2 + 0.05 * sx))], [0.05, 0.048, 0.012], SK, 'head', n=7, **mg)
        m.sculpt(g, s_bulge(Hc + V((sx * 0.225, 0.06, 0.15)), (0.05, 0.05, 0.05), -0.028))
        m.sculpt(g, s_bulge(Hc + V((sx * 0.155, -0.07, 0.105)), (0.04, 0.07, 0.05), -0.03)); m.ell(Hc + V((sx * 0.036, -0.292, 0.032)), (0.027, 0.034, 0.024), SK, 'head', sub=2, **mg); m.sculpt(g, s_bulge(Hc + V((sx * 0.026, -0.325, 0.028)), (0.012, 0.02, 0.018), -0.014))
        m.sculpt(g, s_bulge(EYE[sx], (0.066, 0.075, 0.06), -0.03)); m.sculpt(g, s_groove([Hc + V((sx * 0.045, -0.29, 0.06)), Hc + V((sx * 0.085, -0.265, 0.02)), Hc + V((sx * 0.1, -0.23, -0.02))], 0.01, 0.011))      # the sockets, and the fold from the nose down
        # ---- an arm with something in it: point of the shoulder, a scrap of deltoid, thin bone, a knob for an elbow, two bones and the gap between
        nm = r.side(sx); sh, el, wr, d1, d2 = r.sh[sx], r.el[sx], r.wr[sx], r.d1[sx], r.d2[sx]; A_, Fo = 'arm' + nm, 'fore' + nm
        sd = d1.cross(V((0, 1, 0))).normalized(); fr = sd.cross(d1).normalized()
        m.ell(sh + V((sx * 0.025, 0, 0.025)), (0.098, 0.1, 0.09), SK, A_, sub=3, **mg)                # the cap of the shoulder, three heads pulled to a point
        m.tube([sh + d1 * 0.02 + V((sx * 0.045, 0, 0)), sh + d1 * 0.13 + V((sx * 0.035, 0, 0)), sh + d1 * 0.22], [0.082, 0.06, 0.022], SK, A_, n=10, **mg)
        for y_ in (-0.055, 0.06):
            m.tube([sh + V((sx * 0.03, y_, 0.03)), sh + d1 * 0.12 + V((sx * 0.035, y_ * 0.8, 0)), sh + d1 * 0.24 + V((sx * 0.012, 0, 0))], [0.05, 0.042, 0.016], SK, A_, n=8, **mg)
        m.tube([S + V((sx * 0.045, -0.11, -0.005)), S + V((sx * 0.12, -0.138, 0.008)), S + V((sx * 0.21, -0.102, 0.034)), sh + V((sx * -0.05, -0.06, 0.062)), sh + V((sx * 0.02, -0.02, 0.085))], [0.022, 0.016, 0.0155, 0.017, 0.02], SK, 'chest', n=8, **mg)      # collarbone: a thin S lying in the sheet of skin
        m.sculpt(g, s_bulge(S + V((sx * 0.16, -0.085, 0.075)), (0.075, 0.045, 0.045), -0.016))
        m.tube([sh, sh.lerp(el, 0.4), sh.lerp(el, 0.7), el], [0.062, 0.037, 0.034, 0.048], SK, A_, n=9, **mg)
        m.tube([sh.lerp(el, 0.36) - fr * 0.02, sh.lerp(el, 0.58) - fr * 0.034, sh.lerp(el, 0.86) - fr * 0.008], [0.02, 0.034, 0.014], SK, A_, n=8, **mg)
        F2 = frame_zy(d2, (0, -1, 0)); fx, fy = F2 @ V((1, 0, 0)), F2 @ V((0, 1, 0))
        m.ell(el - d2 * 0.03 - fy * 0.055, (0.046, 0.046, 0.05), SK, Fo, sub=2, **mg)
        for s_ in (1, -1):
            m.ell(el + fx * s_ * 0.06, (0.038, 0.04, 0.04), SK, Fo, sub=2, **mg)
            m.tube([el + fx * s_ * 0.034, el.lerp(wr, 0.35) + fx * s_ * 0.05, el.lerp(wr, 0.72) + fx * s_ * 0.043, wr + fx * s_ * 0.028], [0.036, 0.031, 0.026, 0.032], SK, Fo, n=7, **mg)
            m.tube([el + d2 * 0.04 + fx * s_ * 0.03 + fy * 0.015, el.lerp(wr, 0.3) + fx * s_ * 0.045 + fy * 0.028, el.lerp(wr, 0.55) + fx * s_ * 0.04 + fy * 0.012], [0.03, 0.036, 0.014], SK, Fo, n=7, **mg)
        # hand: a flat palm, knuckles, fingers with joints, cords running back into the wrist
        hc = r.hc[sx]; F = Fr(hc, frame_zy(d2 + V((0, -0.25, 0)), (0, -1, 0)).to_4x4())
        Ha = 'hand' + nm; m.bone(Ha, wr, Fo); TIP[sx] = F.p(0, 0.015, 0.385)
        m.ell(hc, (0.092, 0.04, 0.095), SK, Ha, rot=F.R.to_4x4(), **mg)
        for i, x in enumerate((-0.072, 0.0, 0.072)):
            Lf = (0.9, 1.08, 1.0)[i]; p0, p1, p2 = F.p(x, 0.01, 0.075), F.p(x * 1.65, 0.055, 0.17 * Lf), F.p(x * 1.8, 0.045, 0.27 * Lf)
            m.tube([p0, p0.lerp(p1, 0.5), p1], [0.034, 0.022, 0.03], SKD, Ha, n=6, sub=2, **mg); m.tube([p1, p1.lerp(p2, 0.55), p2], [0.03, 0.021, 0.021], SKD, Ha, n=6, sub=1, **mg); m.ell(p0 + F.d(0, 0.014, 0), 0.031, SK, Ha, sub=1, **mg)
            m.tube([wr + fx * x * 0.35 + fy * 0.028, hc + F.d(x * 0.7, 0.038, 0), p0 + F.d(0, 0.026, 0)], [0.011, 0.013, 0.014], SK, Ha, n=5, sub=2, **mg)
            m.tube([p2 - (p2 - p1) * 0.12, p2 + F.d(x * 0.1, 0.006, 0.05), p2 + F.d(x * 0.12, -0.03, 0.115)], [0.021, 0.017, 0.002], NAIL, Ha, fuse=None, mat=B_, n=6, sub=1)
        p0, p1 = F.p(-sx * 0.075, -0.01, -0.03), F.p(-sx * 0.15, -0.08, 0.08); m.tube([p0, p0.lerp(p1, 0.6), p1], [0.034, 0.028, 0.022], SKD, Ha, n=6, sub=2, **mg)
        m.tube([p1, p1 + F.d(-sx * 0.01, -0.01, 0.045), p1 + F.d(0, -0.035, 0.09)], [0.02, 0.016, 0.002], NAIL, Ha, fuse=None, mat=B_, n=6, sub=1)
        # legs: short, bent, mostly knee
        hj, kn, an = r.hj[sx], r.kn[sx], r.an[sx]
        m.tube([hj, hj.lerp(kn, 0.45) + V((0, 0.012, 0)), kn], [0.125, 0.1, 0.06], SK, 'leg' + nm, n=10, **mg); m.ell(kn + V((0, -0.028, 0.005)), (0.05, 0.045, 0.055), SK, 'shin' + nm, sub=1, **mg)
        m.tube([kn, kn.lerp(an, 0.35) + V((0, 0.03, 0)), kn.lerp(an, 0.75) + V((0, 0.012, 0)), an], [0.058, 0.08, 0.05, 0.044], SK, 'shin' + nm, n=10, **mg); m.tube([kn.lerp(an, 0.15) + V((0, 0.05, 0)), kn.lerp(an, 0.45) + V((0, 0.075, 0)), an + V((0, 0.045, 0.0))], [0.035, 0.05, 0.02], SK, 'shin' + nm, n=8, **mg)      # a calf, and the cord down to the heel
        D = Matrix.Rotation(rad(sx * r.turn), 3, 'Z'); q = lambda x, y, z, An=an, D=D: V((An.x, An.y, 0)) + D @ V((x, y, z))
        m.ell(q(0, -0.03, 0.055), (0.07, 0.12, 0.052), SKD, 'foot' + nm, rot=(0, 0, sx * r.turn), **mg)
        m.ell(q(0, 0.075, 0.05), (0.054, 0.062, 0.05), SKD, 'foot' + nm, **mg)
        hp = Q(0.06, 0, sx * 0.16) + nb * 0.13; m.tube([Q(0.0, 0, sx * 0.035) + nb * 0.2, hp + r.u * 0.03, Q(0.1, 0, sx * 0.235) + nb * 0.03, Q(0.06, 0, sx * 0.24) - nb * 0.06], [0.036, 0.04, 0.042, 0.03], SK, 'body', n=8, **mg)      # the crest of the hip, up through the skin
        m.sculpt(g, s_bulge(Q(0.18, 0, sx * 0.15) + nb * 0.22, (0.08, 0.08, 0.07), -0.022))
        for i in range(3):
            x = -0.065 + 0.065 * i; m.tube([q(x * 0.8, -0.1, 0.06), q(x * 1.2, -0.18, 0.055), q(x * 1.3, -0.24, 0.028)], [0.032, 0.036, 0.026], SKD, 'foot' + nm, n=6, sub=1, **mg)
            m.cone(q(x * 1.3, -0.25, 0.03), q(x * 1.35, -0.32, 0.012), 0.019, 0.003, NAIL, 'foot' + nm, n=5, mat=B_)
        # ribs, laid over the flanks from the backbone forward
        for i in range(6):
            k = 0.36 + i * 0.095; pts = [Q(k, 0, sx * 0.06) + nb * 0.33, Q(k - 0.02, 0, sx * 0.2) + nb * 0.24, Q(k - 0.05, 0, sx * 0.265) + nb * 0.1, Q(k - 0.06, 0, sx * 0.24) - nb * 0.04, Q(k - 0.04, 0, sx * 0.15) - nb * 0.15]
            m.sculpt(g, s_groove(_resample(pts, 0.05), 0.02, -0.02)); m.sculpt(g, s_groove(_resample([p - r.u * 0.044 for p in pts], 0.05), 0.017, 0.014))
    for sx in (1, -1):                                               # the hollow under the spine of each blade
        b0 = Q(0.9, 0, sx * 0.085) + nb * 0.23; tip = r.sh[sx] + V((sx * -0.01, 0.015, 0.062)); m.sculpt(g, s_groove(_resample([b0 - r.u * 0.06 + nb * 0.02, b0.lerp(tip, 0.45) - r.u * 0.065 + nb * 0.03, b0.lerp(tip, 0.85) - r.u * 0.05], 0.05), 0.026, 0.022))
    # truss lines bite in and the meat rolls over them
    hoops = [(Q(k, 0.07, 0, 0.04), k) for k in (0.2, 0.42, 0.64, 0.86)]
    for c, k in hoops:
        m.sculpt(g, lambda P_, N_, c=np.array(c), u=np.array(r.u): (lambda h, w: w * (-0.03 * np.exp(-(h / 0.02) ** 2) + 0.013 * np.exp(-((np.abs(h) - 0.05) / 0.024) ** 2)))((P_ - c) @ u, (np.linalg.norm(P_ - c, axis=1) < 0.36) * (np.abs(P_[:, 0]) < 0.29)))
    m.sculpt(g, s_ridge(7, 0.005, seed=3)); m.sculpt(g, s_wrinkle(Hc + V((0, -0.06, 0.2)), (0, 0.5, 1), 0.036, 0.011, 0.14, seed=4)); m.sculpt(g, s_wrinkle(Q(1.0, 0.02), r.u, 0.045, 0.008, 0.16, seed=9))
    # ---- paint: cold in the hollows, yellow fat along the top, raw where it rubs, veins down the arms
    pt = lambda c, rr, col, k=0.7, h=0.3: m.paint(c, rr, col, k, h, 0.0, group=g)
    SAL, PLUM = C('#d6c39a'), C('#24122c')
    pt(Q(0.5) + nb * 0.32, (0.2, 0.42, 0.3), FAT, 0.5); pt(Q(0.3, -0.1, 0, -0.08), (0.3, 0.3, 0.3), COLD, 0.55); pt(Q(0.98, -0.06, 0, -0.04), (0.2, 0.2, 0.14), COLD, 0.8)
    for i in range(8):
        k = 0.1 + i * 0.125; pt(Q(k) + nb * (0.26 + 0.1 * math.sin(k * 2.7)), 0.05, SAL, 0.85)
    pt(Hc + V((0, 0.02, 0.24)), (0.15, 0.2, 0.08), FAT, 0.55); pt(Hc + V((0, -0.2, -0.03)), (0.17, 0.16, 0.055), GUM, 0.95, 0.5); pt(Hc + V((0, -0.3, 0.05)), (0.04, 0.05, 0.035), SAL, 0.4)
    for sx in (1, -1):
        sh, el, wr, d1, d2, hc = r.sh[sx], r.el[sx], r.wr[sx], r.d1[sx], r.d2[sx], r.hc[sx]
        pt(EYE[sx] + V((0, -0.01, -0.01)), (0.078, 0.085, 0.07), C('#2a1024'), 0.95, 0.62); pt(Hc + V((sx * 0.155, -0.06, 0.1)), (0.05, 0.08, 0.05), COLD, 0.8); pt(Hc + V((sx * 0.27, 0.14, 0.18)), (0.07, 0.09, 0.07), PLUM, 0.5)
        pt(sh + d1 * 0.2, 0.09, COLD, 0.6); pt(sh - V((sx * 0.07, 0.03, 0.13)), (0.09, 0.11, 0.1), PLUM, 0.95, 0.4); pt(sh.lerp(el, 0.6), 0.09, C('#7d8a66'), 0.6)
        F2 = frame_zy(d2, (0, -1, 0)); fx, fy = F2 @ V((1, 0, 0)), F2 @ V((0, 1, 0))
        pt(el - fy * 0.075 - d2 * 0.03, 0.06, SAL, 0.9, 0.35); pt(el + fy * 0.05, 0.06, PLUM, 0.8)
        for t_ in (0.3, 0.45, 0.6, 0.75):
            pt(el.lerp(wr, t_) + fy * 0.03, (0.03, 0.05, 0.06), COLD, 0.85); pt(el.lerp(wr, t_ + 0.05) + fx * (0.06 + 0.012 * math.sin(t_ * 20)) + fy * 0.01, (0.022, 0.03, 0.05), VEIN, 0.8)
        F = Fr(hc, frame_zy(d2 + V((0, -0.25, 0)), (0, -1, 0)).to_4x4())
        for i, x in enumerate((-0.072, 0.0, 0.072)):
            pt(F.p(x, 0.035, 0.08), 0.045, RAW, 0.95, 0.4); pt(F.p(x * 1.65, 0.06, 0.17), 0.04, RAW, 0.85, 0.4); pt(F.p(x * 1.8, 0.04, 0.29), 0.035, NAIL, 0.6)
        pt(r.kn[sx] + V((0, -0.05, 0)), 0.065, SAL, 0.75); pt(r.an[sx], 0.14, SKD, 0.6)
    # ---- the light on it: sallow where he faces up, cold plum where he does not, blotched all over like something kept too long
    def flesh(skins):
        sk = skins['skin']; N = sk.normals(); P_ = sk.V; z = N[:, 2]; bl = fbm(P_, 17.0, 2, 41); b2 = fbm(P_, 7.0, 2, 90)
        for col, k_ in ((C('#24122c'), 0.85 * sstep(-z, 0.0, 0.8)), (C('#98a56c'), 0.6 * sstep(z, 0.3, 0.9) * sstep(P_[:, 2], 0.35, 0.8)), (C('#3c4c40'), 0.25 * sstep(P_[:, 1], -0.35, 0.0) * sstep(z, 0.0, 0.7) * sstep(P_[:, 2], 0.6, 0.9)), (C('#4a2a44'), 0.62 * sstep(bl, 0.08, 0.3)), (C('#8f9a68'), 0.42 * sstep(-bl, 0.1, 0.32) * sstep(z, -0.3, 0.4)), (COLD, 0.4 * sstep(b2, 0.1, 0.35))):
            sk.C = sk.C + (np.array(col) - sk.C) * k_[:, None]
        sp = fbm(P_, 26.0, 1, 7); sk.C = sk.C + (np.array(C('#3b2430')) - sk.C) * (0.75 * sstep(sp, 0.2, 0.3) * sstep(z, -0.2, 0.4) * sstep(P_[:, 2], 0.55, 0.8))[:, None]      # liver spots
        for sx in (1, -1):                                           # veins: down the upper arm, the forearm and up the neck into the temple
            sh, el, wr = r.sh[sx], r.el[sx], r.wr[sx]
            for a, b_, o_ in ((sh + V((sx * 0.06, -0.05, 0.05)), el + V((0, -0.05, 0.02)), 0.02), (el + V((sx * 0.05, -0.02, 0.03)), wr + V((0, -0.02, 0.04)), 0.016), (S + V((sx * 0.1, -0.03, 0.06)), Hc + V((sx * 0.15, 0.0, 0.14)), 0.02), (Hc + V((sx * 0.15, 0.0, 0.14)), Hc + V((sx * 0.06, -0.06, 0.24)), 0.018)):
                ln = [a.lerp(b_, t / 9) + V((o_ * math.sin(t * 1.9 + sx), 0, o_ * math.cos(t * 2.3))) for t in range(10)]; d = np.min([np.linalg.norm(P_ - np.array(p), axis=1) for p in _resample(ln, 0.015)], axis=0); sk.C = sk.C + (np.array(VEIN) - sk.C) * (0.8 * np.exp(-(d / 0.015) ** 2))[:, None]
        # deep plum between the ribs, sallow along them
        for sx in (1, -1):
            tip = r.sh[sx] + V((sx * -0.01, 0.015, 0.062)); a0, a1 = Q(0.95, 0, sx * 0.085) + nb * 0.23, Q(0.5, 0, sx * 0.13) + nb * 0.32; b0 = a0 - r.u * 0.05      # the blade: its spine and inner edge pale, the hollow under it dark
            for ln, col, w_, kk in (([b0 - r.u * 0.055, b0.lerp(tip, 0.45) - r.u * 0.06, b0.lerp(tip, 0.85) - r.u * 0.05], C('#2f3a38'), 0.03, 0.75), ([b0, b0.lerp(tip, 0.55) + nb * 0.024, tip], C('#e0dca6'), 0.02, 0.8), ([a0, a0.lerp(a1, 0.5), a1], C('#d6d29c'), 0.02, 0.6), ([S + V((sx * 0.045, -0.11, 0.015)), S + V((sx * 0.12, -0.138, 0.025)), S + V((sx * 0.21, -0.102, 0.05)), r.sh[sx] + V((sx * -0.05, -0.06, 0.075))], C('#dcd8a4'), 0.017, 0.75)):
                d = np.min([np.linalg.norm(P_ - np.array(p), axis=1) for p in _resample(ln, 0.02)], axis=0); sk.C = sk.C + (np.array(col) - sk.C) * (kk * np.exp(-(d / w_) ** 2))[:, None]
            for i in range(6):
                k = 0.36 + i * 0.095; pts = _resample([Q(k, 0, sx * 0.06) + nb * 0.33, Q(k - 0.02, 0, sx * 0.2) + nb * 0.24, Q(k - 0.05, 0, sx * 0.265) + nb * 0.1, Q(k - 0.06, 0, sx * 0.24) - nb * 0.04, Q(k - 0.04, 0, sx * 0.15) - nb * 0.15], 0.03)
                for off, col, w_, kk in ((0.0, C('#d6c39a'), 0.02, 0.5), (-0.044, C('#24122c'), 0.02, 0.9)):
                    d = np.min([np.linalg.norm(P_ - np.array(p + r.u * off), axis=1) for p in pts], axis=0); sk.C = sk.C + (np.array(col) - sk.C) * (kk * np.exp(-(d / (w_ + 0.012)) ** 2))[:, None]
        ck_ = skins['cheek']; cn = ck_.normals(); inn = sstep(-cn[:, 0] * np.sign(ck_.V[:, 0]), -0.05, 0.45); ck_.C = ck_.C + (np.array(C('#8f9a72')) - ck_.C) * 0.35 * sstep(cn[:, 0] * np.sign(ck_.V[:, 0]), 0.4, 0.9)[:, None]; ck_.C = ck_.C + (np.array(C('#4a0c18')) - ck_.C) * (0.95 * inn)[:, None]
        # where the triangles go: arms, shoulders, collarbones and head, not the belly behind the apron
        w = lambda *ns: sum(sk.W[:, sk.names.index(x)] for x in ns); arm = w('armL', 'armR', 'foreL', 'foreR', 'handL', 'handR', 'head'); d = np.min([np.linalg.norm(P_ - np.array(r.sh[sx]), axis=1) for sx in (1, -1)], axis=0)
        sk.keep = np.maximum(arm, np.maximum(1.0 * (d < 0.2), 1.0 * ((P_ - np.array(Q(0.84))) @ np.array(r.u) > 0))); sk.share = 0.66
        # the blades, the crests of the hips, brow and points of the shoulders rub pale
        for c_, q_, kk in [(Hc + V((0, -0.17, 0.16)), 0.13, 0.6), (Hc + V((0, 0.0, 0.25)), 0.16, 0.6)] + [(r.sh[sx] + V((sx * 0.03, 0, 0.1)), 0.11, 0.75) for sx in (1, -1)] + [(Q(0.88, 0, sx * 0.1) + nb * 0.3, 0.11, 0.5) for sx in (1, -1)] + [(Q(0.1, 0, sx * 0.2) + nb * 0.12, 0.09, 0.6) for sx in (1, -1)] + [(r.el[sx].lerp(r.wr[sx], t_) + V((0, 0.0, 0.05)), 0.075, 0.5) for sx in (1, -1) for t_ in (0.3, 0.5)]:
            d = np.linalg.norm(P_ - np.array(c_), axis=1) / q_; sk.C = sk.C + (np.array(C('#c3c08e')) - sk.C) * (kk * (1 - sstep(d, 0.3, 1.0)))[:, None]
        # and from above, which is how he is mostly seen, everything that carries his shape against a dark floor is a sick yellow-green: brow, spine, shoulders, the whole reach of the arms, hands and feet
        lim = np.clip(w('armL', 'armR', 'foreL', 'foreR', 'handL', 'handR', 'footL', 'footR', 'shinL', 'shinR') + 0.7 * w('head') + 0.55 * w('chest'), 0, 1); top = np.maximum(sstep(N[:, 2], -0.15, 0.75), 0.9 * sstep(-N[:, 1], -0.1, 0.7) * np.clip(w('armL', 'armR', 'foreL', 'foreR', 'handL', 'handR'), 0, 1)); lum = sk.C.mean(1)
        dk_ = 1 - 0.75 * (sk.C[:, 0] > 1.7 * sk.C[:, 1]); sk.C = sk.C + (np.array(C('#c3cc86')) - sk.C) * (0.52 * lim * top * dk_ * sstep(lum, 0.015, 0.07))[:, None]
        sk.C = sk.C * (1 - 0.35 * lim * sstep(-N[:, 2], 0.1, 0.7))[:, None]
    m.later(flesh)
    for sx in (1, -1):
        lash(m, r.wr[sx] - r.d2[sx] * 0.02, r.d2[sx], 0.058, 'fore' + r.side(sx), n=2, th=0.013)
    # ---- the jaw: a scoop as long as the head, thin at the hinge, all its weight in the chin, the lip rolled out and wet
    J = lambda x, y, z: jh + Euler((rad(24), 0, 0)).to_matrix() @ V((x, y, z))
    g = m.group('jawm', voxel=0.0105, tris=940, smooth=4); jw = [J(-0.13, 0.03, 0.012), J(-0.15, -0.09, -0.028), J(-0.135, -0.22, -0.058), J(-0.078, -0.345, -0.078), J(0.004, -0.392, -0.09), J(0.084, -0.34, -0.074), J(0.138, -0.215, -0.056), J(0.152, -0.09, -0.03), J(0.13, 0.03, 0.012)]
    mj = dict(fuse=g, mat=M_); m.tube(jw, [0.026, 0.031, 0.037, 0.05, 0.062, 0.047, 0.036, 0.032, 0.026], SK, 'jaw', n=10, **mj)
    m.ell(J(0, -0.19, -0.1), (0.13, 0.2, 0.034), SK, 'jaw', rot=(24, 0, 0), **mj)
    for x, y, z, r_ in ((0.036, -0.415, -0.115, 0.05), (-0.034, -0.41, -0.122, 0.044), (0.0, -0.33, -0.15, 0.05)):      # a chin in two halves, and what hangs under it
        m.ell(J(x, y, z), (r_, r_ * 0.8, r_ * 0.85), SK, 'jaw', **mj)
    for sx in (1, -1):                                               # jowls: folds of the cheek that slid down with it
        m.tube([J(sx * 0.14, -0.02, -0.03), J(sx * 0.168, -0.1, -0.075), J(sx * 0.158, -0.2, -0.112), J(sx * 0.12, -0.27, -0.125)], [0.02, 0.034, 0.03 + 0.006 * sx, 0.016], SK, 'jaw', n=8, **mj)
        m.sculpt(g, s_groove([J(sx * 0.17, -0.02, -0.04), J(sx * 0.19, -0.13, -0.075), J(sx * 0.16, -0.27, -0.1)], 0.01, 0.012))
    m.sculpt(g, s_groove([J(0, -0.44, -0.06), J(0.002, -0.46, -0.11), J(0, -0.42, -0.16)], 0.011, 0.012)); m.sculpt(g, s_ridge(9, 0.002, seed=8))
    jp = lambda c, rr, col, k=0.8, h=0.3: m.paint(c, rr, col, k, h, 0.0, group=g)
    jp(J(0, -0.2, -0.17), (0.2, 0.32, 0.08), C('#1c1a2c'), 0.75); jp(J(0, -0.25, -0.035), (0.13, 0.15, 0.05), C('#6e1624'), 1.0, 0.75); jp(J(0, -0.1, -0.03), (0.125, 0.16, 0.055), C('#0d0208'), 1.0, 0.6)
    jp(J(0, -0.44, -0.12), (0.075, 0.05, 0.05), C('#b9b487'), 0.6); [jp(J(x, y, z), 0.034, C('#4b2b45'), 0.7) for x, y, z in ((0.17, -0.12, -0.06), (0.12, -0.31, -0.1), (-0.17, -0.17, -0.09), (-0.08, -0.4, -0.13), (0.05, -0.46, -0.1))]
    WET = C('#8c2834')
    gum = [J(-0.128, -0.06, -0.004), J(-0.122, -0.2, -0.022), J(-0.07, -0.305, -0.034), J(0.002, -0.345, -0.038), J(0.072, -0.3, -0.032), J(0.124, -0.19, -0.02), J(0.13, -0.06, -0.004)]; m.tube(gum, [0.02, 0.03, 0.036, 0.038, 0.036, 0.03, 0.02], GUM, 'jaw', fuse=None, mat='gloss', n=6, sub=2)
    lip = [J(-0.142, -0.05, 0.002), J(-0.15, -0.17, -0.02), J(-0.096, -0.33, -0.036), J(-0.02, -0.402, -0.034), J(0.05, -0.385, -0.05), J(0.108, -0.315, -0.034), J(0.152, -0.165, -0.022), J(0.142, -0.05, 0.002)]; m.tube(lip, [0.014, 0.021, 0.027, 0.032, 0.029, 0.026, 0.02, 0.014], WET, 'jaw', fuse=None, mat='gloss', n=6, sub=2)
    ug = [Hc + V((x, y, -0.012)) for x, y in ((-0.125, -0.1), (-0.112, -0.18), (-0.065, -0.245), (0, -0.27), (0.065, -0.245), (0.112, -0.18), (0.125, -0.1))]; m.tube(ug, [0.016, 0.022, 0.026, 0.027, 0.026, 0.022, 0.016], GUM, 'head', fuse=None, mat='gloss', n=6, sub=2)
    # inside: a gullet that stretches with the jaw, and a long way down it, the light
    with m.weights(lambda p: {'head': 0.5, 'jaw': 0.5}):
        m.ell(Hc + V((0, -0.03, -0.075)), (0.125, 0.1, 0.085), C('#0d0208'), 'jaw', fuse=None, mat=M_, sub=2)
    gp = Hc + V((0, -0.06, -0.06)); m.bone('gull', gp, 'head'); c = Hc + V((0, -0.095, -0.068))
    with lit(m, lambda p: 1.0 - 1.1 * math.hypot((p.x - c.x) / 0.058, (p.z - c.z) / 0.045)):
        m.lathe([(0.058, 0.0), (0.047, 0.016), (0.03, 0.027), (0.014, 0.033), (0, 0.034)], VIO, 'gull', base=c, axis=(0, -1, -0.15), n=12, mat='soul', thr=180, scale=(1, 0.76, 1))

    def along(P_, t):                                                # the same curve m.tube runs through its points
        k = t * (len(P_) - 1); i = min(len(P_) - 2, int(k)); f = k - i; a, b_, c_, d = P_[max(0, i - 1)], P_[i], P_[i + 1], P_[min(len(P_) - 1, i + 2)]
        return ((2 * b_) + (c_ - a) * f + (2 * a - 5 * b_ + 4 * c_ - d) * f * f + (3 * b_ - a - 3 * c_ + d) * f ** 3) * 0.5

    def fang(p, d, L, rr, bone, bend):                             # its root is in the middle of the gum
        p, d, bend = V(p), V(d).normalized(), V(bend)
        with m.paintfn(lambda q, c_: mix(C('#8a6230'), light(TOOTH, 0.35), max(0, min(1, (V(q) - p).dot(d) / L * 1.3 - 0.15)))):
            m.tube([p, p + d * L * 0.5 + bend * 0.35, p + d * L + bend], [rr, rr * 0.8, rr * 0.12], TOOTH, bone, fuse=None, mat=B_, n=6, sub=1)
    for i, (t, h, rr) in enumerate(((0.05, 0.065, 0.016), (0.19, 0.085, 0.019), (0.33, 0.135, 0.025), (0.46, 0.08, 0.019), (0.57, 0.07, 0.018), (0.69, 0.145, 0.025), (0.84, 0.08, 0.019), (0.96, 0.06, 0.016))):
        fang(along(ug, t), (0.06 * math.sin(i * 5), -0.12, -1), h, rr, 'head', V((0, 0.016, 0)))
    # the lower row stands up out of the gum and leans out over the lip, so that a length of each is seen from in front: two proper fangs, the rest uneven, three of them stumps
    for i, (t, h, rr, stump) in enumerate(((0.06, 0.07, 0.018, 0), (0.17, 0.105, 0.021, 0), (0.24, 0.045, 0.018, 1), (0.325, 0.185, 0.03, 0), (0.415, 0.05, 0.019, 1), (0.5, 0.085, 0.02, 0), (0.585, 0.042, 0.018, 1), (0.675, 0.17, 0.029, 0), (0.77, 0.08, 0.021, 0), (0.87, 0.11, 0.021, 0), (0.95, 0.065, 0.017, 0))):
        p = along(gum, t); sg = max(-1.0, min(1.0, p.x / 0.1)); d = J(sg * 0.42 + 0.1 * math.sin(i * 7 + 1), 0.42, 1) - jh
        m.ell(p + d.normalized() * 0.018, (rr * 1.45, rr * 1.45, rr * 1.1), C('#8a3040'), 'jaw', fuse=None, mat='gloss', sub=1)      # each in its own bump of gum
        if stump:
            d.normalize()
            with m.paintfn(lambda q, c_: mix(C('#6a4a28'), TOOTH, max(0, min(1, (V(q) - p).dot(d) / h)))):
                m.tube([p, p + d * h * 0.6, p + d * h + V((rr * 0.4, 0, 0))], [rr, rr * 0.86, rr * 0.55], TOOTH, 'jaw', fuse=None, mat=B_, n=5, sub=1)
        else:
            fang(p, d, h, rr, 'jaw', V((-sg * 0.012, 0.012, 0.0)))
    # one worn-through cheek a side, grown into skull and jaw alike: whole at the hinge, then nothing but cords with holes between
    gc = m.group('cheek', voxel=0.0068, tris=560, smooth=4); ctop = lambda sx, u: Hc + V((sx * (0.138 - 0.03 * u), 0.03 - 0.2 * u, 0.062 - 0.036 * u)); cbot = lambda sx, u: J(sx * (0.142 + 0.016 * math.sin(u * 3.1) - 0.012 * u), 0.02 - 0.235 * u, -0.016 - 0.03 * u)

    def cw(p):
        sx = 1 if p.x > 0 else -1; best = min(((p - ctop(sx, u / 8).lerp(cbot(sx, u / 8), v / 8)).length, v / 8) for u in range(9) for v in range(9))[1]; return {'head': 1 - best, 'jaw': best}
    for sx in (1, -1):
        ck = lambda u, v, o=0.0: ctop(sx, u).lerp(cbot(sx, u), v) + V((sx * (0.016 * math.sin(v * math.pi) + o), 0.035 * u * math.sin(v * math.pi), 0))
        with m.weights(cw):
            mc = dict(fuse=gc, mat=M_)
            for v, rr in ((0.0, 0.0145), (1.0, 0.0155)):
                m.tube([ck(u, v) for u in (0, 0.33, 0.66, 1)], [rr, rr, rr, rr * 0.8], SK, 'jaw', n=7, **mc)
            for u, r0, r1 in ((0.03, 0.019, 0.017), (0.14, 0.019, 0.016), (0.25, 0.02, 0.0125), (0.53 + 0.04 * sx, 0.022, 0.0085), (0.78 + 0.02 * sx, 0.022, 0.0095 + 0.002 * sx), (0.98, 0.018, 0.0072)):
                m.tube([ck(u, 0.02), ck(u + 0.012, 0.2), ck(u + 0.02 * sx, 0.5), ck(u - 0.01, 0.8), ck(u, 0.98)], [r0, r0 * 0.55 + r1 * 0.45, r1, r0 * 0.5 + r1 * 0.5, r0], SK, 'jaw', n=7, sub=2, **mc)
    def tw(p):
        k = max(0.0, min(1.0, (jh.y - 0.24 - p.y) / 0.16)); return {'ton1': 1 - k, 'ton2': k}
    with m.weights(tw), m.paintfn(lambda p, c_: mix(C('#7a2036'), C('#c65a62'), max(0, min(1, 0.4 + (V(p) - J(0.02, p.y - jh.y, 0.0)).z * 6 + 0.12 * math.sin(p.y * 60))))):
        m.tube([J(0, -0.08, -0.045), J(0.01, -0.22, -0.01), J(0.03, -0.37, 0.012), J(0.05, -0.47, -0.045), J(0.056, -0.52, -0.13), J(0.05, -0.525, -0.19)], [0.045, 0.052, 0.047, 0.04, 0.028, 0.008], C('#a83a4c'), 'ton1', fuse=None, mat='gloss', n=8, sub=2)
    # ---- eyes: round, wet and yellow, sunk in plum sockets under lids of his own skin. The lids are one bone (both hinge on the
    # line through the two eyes): they blink, narrow, and stay down when he is done
    m.bone('lids', V((0, EYE[1].y, EYE[1].z)), 'head'); m.bone('balls', V((0, EYE[1].y, EYE[1].z)), 'head')
    for sx, rr, la, ld, look in ((1, 0.052, 20, 0.24, (0.02, 0.05)), (-1, 0.044, -26, 0.3, (0.2, -0.06))):
        e = EYE[sx]; dd = V((sx * 0.5, -1, 0.26)).normalized(); up = (V((0, 0, 1)) - dd * dd.z).normalized(); si = dd.cross(up)

        def iris(q, c_, e=e, dd=dd, up=up, rr=rr):
            n = (V(q) - e).normalized(); a = math.degrees(math.acos(max(-1, min(1, n.dot(dd))))); c = mix(C('#ffe45a'), C('#e88a16'), max(0, min(1, (a - 18) / 34))); c = mix(c, C('#7a2412'), max(0, min(1, (a - 52) / 26))); return mix(c, C('#5a1c10'), 0.55 * max(0, min(1, 0.2 + n.dot(up) * 1.3)))      # the lid's shadow over the top of it
        with m.keep():
            with m.paintfn(iris):
                m.lathe([(rr * math.sin(rad(a)), rr * math.cos(rad(a))) for a in (112, 84, 60, 38, 18)] + [(0, rr)], YEL, 'balls', base=e, axis=dd, n=12, mat='gloss', thr=180)
            pd = (dd + si * look[0] * -1 + up * look[1]).normalized(); pu = (up - pd * up.dot(pd)).normalized(); ps = pd.cross(pu)
            pc = m.fin([e + pd * rr * 1.012 + ps * x * rr * 0.17 + pu * y * rr * 0.52 for x, y in ((0, -1), (0.8, -0.5), (1, 0), (0.8, 0.5), (0, 1), (-0.8, 0.5), (-1, 0), (-0.8, -0.5))], rr * 0.05, C('#12060e'), 'balls', mat='gloss')
            m.ball(e + (dd + up * 0.3 + si * 0.34).normalized() * rr * 0.98, rr * 0.13, (1, 1, 1), 'balls', mat='soul', sub=1)
        n_ = Matrix.Rotation(rad(la), 3, dd) @ up; ed = math.degrees(math.acos(1 - 2 * ld)); R_ = rr * 1.16
        with m.paintfn(lambda q, c_, e=e, n_=n_, rr=rr: mix(C('#3a1a2c'), C('#7b8462'), sstep(np.array([(V(q) - e).dot(n_) / rr]), 0.42, 0.75)[0])):
            m.lathe([(rr * 0.99 * math.sin(rad(ed + 3)), rr * 0.99 * math.cos(rad(ed + 3)))] + [(R_ * math.sin(rad(ed * k)), R_ * math.cos(rad(ed * k))) for k in (1.0, 0.86, 0.6, 0.3)], SK, 'lids', base=e, axis=n_, n=12, mat=M_, thr=180)
        bag = [e + (dd * math.cos(a) * 0.62 + si * math.sin(a)) .normalized() * rr * 1.06 - up * rr * (0.62 + 0.1 * math.cos(a)) + dd * rr * 0.08 for a in (-1.45, -0.8, 0, 0.8, 1.45)]
        m.tube(bag, [rr * 0.12, rr * 0.24, rr * 0.3, rr * 0.24, rr * 0.12], C('#51344a'), 'head', fuse=None, mat=M_, n=6, sub=1)

    def nostrils(skins):
        for sx in (1, -1):
            p, n, _, _ = skins['skin'].near(Hc + V((sx * 0.024, -0.37, 0.046))); m.ell(p, (0.0085, 0.006, 0.0165), C('#12050f'), 'head', rot=(_align(n).to_3x3() @ Euler((rad(-90), rad(sx * 24), 0)).to_matrix()).to_4x4(), mat=M_, sub=1)
    m.later(nostrils)
    # ---- butcher's twine round the hump, a label on the best cut
    for i, (c, k) in enumerate(hoops[1::2]):
        m.belt('skin', c, r.u, 0.03, TWINE if i % 2 == 0 else TWR, mat=PA, th=0.016, n=9, R=0.42, a0=-55, a1=235, x=(1, 0, 0))

    m.bone('etag', Hc + V((0.285, 0.17, 0.2)), 'head'); tagcard(m, Hc + V((0.285, 0.17, 0.2)), 'etag', (0.3, -0.1, -1), side=(1, -0.6, 0), s=1.15, col=YEL, string=0.03)
    # ---- the paper: three sheets of the counter's own. A bib, a flap in front, and one down his back; the string runs round
    # all three and sinks in. Taut over what is under them (they never follow a rib), a few big soft folds, and a tear is a tear.
    m.bone('apron', Q(0.14, -0.2, 0, -0.08), 'body'); m.bone('flap', Q(0.12) + nb * 0.24, 'body')
    AXB = V((0, -0.3, 0.95)).normalized(); CB = Q(0.13, 0.03); FB = (V((0, -1, 0)) - AXB * -AXB.y).normalized(); XV = V((1, 0, 0)); PI = math.pi
    out_ = lambda fr, a: fr * math.cos(a) + XV * math.sin(a)

    def taut(R0, nu, nv, off, wrap=False, n=10, hold=()):
        """Paper over bones: nowhere closer than off, and flat between the high points."""
        R_ = {k: v + off for k, v in R0.items()}; F_ = dict(R_)
        for _ in range(n):
            R_ = {(i, j): F_[i, j] if j in hold else max(F_[i, j], sum(x) / len(x) if (x := [R_[q] for q in (((i - 1) % (nu + 1) if wrap else i - 1, j), ((i + 1) % (nu + 1) if wrap else i + 1, j), (i, j - 1), (i, j + 1)) if q in R_]) else 0) for i, j in R_}
        return R_

    class Leaf:
        """One sheet: G[i, j] points, W weights, u and v of each column and row (a tear is three columns close together)."""
        def __init__(self, us, vs, G, W):
            self.us, self.vs, self.G, self.W = us, vs, G, W

        def draw(self, vc, flip, open_rows=0, back=0.6):
            nu, nv = len(self.us) - 1, len(self.vs) - 1; ii = lambda u, v: (int(round(u * nu)), int(round(v * nv)))
            pc = m.sheet(lambda u, v: self.G[ii(u, v)], nu, nv, 0.009, PAP, mat=PA, back=back, thr=75, flip=flip, vc=lambda u, v: vc(self.us[ii(u, v)[0]], self.vs[ii(u, v)[1]]), wfn=lambda u, v: self.W[ii(u, v)])
            if open_rows:
                unback(pc, nu, nv, open_rows)
            pc['aok'] = 0.7; return pc

        def at(self, u, v):
            def loc(xs, x):
                x = max(xs[0], min(xs[-1] - 1e-6, x)); i = max(k for k in range(len(xs) - 1) if xs[k] <= x); return i, (x - xs[i]) / (xs[i + 1] - xs[i])
            i, fu = loc(self.us, u); j, fv = loc(self.vs, v); G = self.G
            p = G[i, j].lerp(G[i + 1, j], fu).lerp(G[i, j + 1].lerp(G[i + 1, j + 1], fu), fv); w = {}
            for q, kk in (((i, j), (1 - fu) * (1 - fv)), ((i + 1, j), fu * (1 - fv)), ((i, j + 1), (1 - fu) * fv), ((i + 1, j + 1), fu * fv)):
                for bn, z_ in self.W[q].items():
                    w[bn] = w.get(bn, 0) + z_ * kk
            return p, w

        def print_(self, u0, v0, w, ink, lift, face, up):
            e = 0.05; p0 = self.at(u0, v0)[0]; du = (self.at(u0 + e, v0)[0] - self.at(u0 - e, v0)[0]); dv = (self.at(u0, v0 - e)[0] - self.at(u0, v0 + e)[0]); a, b_ = du.length / (2 * e), dv.length / (2 * e); sg = 1 if du.dot(XV) * -face.y > 0 else -1
            uv = lambda x, y: (u0 + sg * x / a, v0 - y / b_)

            def nr(x, y):
                n = (self.at(*uv(x + 0.03, y))[0] - self.at(*uv(x - 0.03, y))[0]).cross(self.at(*uv(x, y + 0.03))[0] - self.at(*uv(x, y - 0.03))[0]).normalized(); return n if n.dot(face) > 0 else -n
            stamp(m, lambda x, y, h: self.at(*uv(x, y))[0] + nr(x, y) * (h + lift), w, ink, PAP, lambda x, y: self.at(*uv(x, y))[1])

    def valley(u, folds, ph):                                    # 0 on the crest of a fold, 1 down in it (as hang() lays them)
        return 0.5 - 0.5 * math.cos((u * folds + 0.09 * math.sin(u * 9 + ph)) * math.tau + ph)

    def dirty(u, v, seed, blots, hem, deep=0.0):
        c = mix(PAP, PAPD, 0.1 + 0.3 * (0.5 + 0.5 * math.sin(u * 17 + v * 11 + seed)) * (0.5 + 0.5 * math.sin(v * 19 - u * 9)))
        for bu, bv, ru, rv, col in blots:                            # soaked in, and brown where it dried
            q = math.hypot((u - bu) / ru, (v - bv) / rv)
            if q < 1.0: c = mix(col, c, q ** 3)
        return mix(mix(c, C('#8a4a38'), 0.6 * hem), C('#7d5a78'), 0.62 * deep)

    def paper(skins):
        sk = skins['skin']; NA = 40
        ring = {(i, 0): (sk.cast(CB + out_(FB, math.tau * i / NA) * 0.7, -out_(FB, math.tau * i / NA), 0.8)[0] - CB).length for i in range(NA)}; ring = taut(ring, NA - 1, 0, 0.0, True, 14)

        def rb(a):
            x = (a / math.tau * NA) % NA; i = int(x); return ring[i, 0] + (ring[(i + 1) % NA, 0] - ring[i, 0]) * (x - i)

        def belt_w(p):
            return sk.near(p)[2]

        def over(us, ks, half, mid_a, off, edge, tight=10, curl=0.0):
            """The part of a sheet that lies on him, rows up the spine at ks, the last one under the string."""
            nu, nv = len(us) - 1, len(ks) - 1; R0, D, W = {}, {}, {}
            for i, u in enumerate(us):
                for j, k in enumerate(ks):
                    v = j / nv; k2, u2 = edge(u, v, k); ax = r.u.lerp(AXB, v ** 1.5).normalized(); fr = (V((0, -1, 0)) - ax * -ax.y).normalized(); c = Q(k2, 0.03).lerp(CB, 1.0 if j == nv else 0.0); a = mid_a + rad(half(v)) * (u2 * 2 - 1)
                    d = out_(FB if j == nv else fr, a); p, n, wt, _ = sk.cast(c + d * 0.75, -d, 0.8); D[i, j] = (c, d); R0[i, j] = (p - c).length if j < nv else rb(a); W[i, j] = wt
            if tight:
                R_ = taut(R0, nu, nv, off, hold=(nv,), n=tight)
            else:                                                    # lies on him, hollows and all, only not every rib
                F_ = {k: v + off for k, v in R0.items()}; R_ = dict(F_)
                for _ in range(5):
                    R_ = {(i, j): x if j == nv else max(F_[i, j] - 0.008, sum(q_) / len(q_)) for (i, j), x in R_.items() for q_ in ([R_[q] for q in ((i - 1, j), (i + 1, j), (i, j - 1), (i, j + 1), (i, j)) if q in R_],)}
            G = {}
            for (i, j), q in R_.items():
                u, v = us[i], j / nv; c, d = D[i, j]; e = 1 - abs(u * 2 - 1) ** 6; puff = (0.012 + 0.012 * math.sin(u * 13 + 1)) * e * math.sin(PI * v) ** 0.7
                G[i, j] = c + d * ((R0[i, j] + 0.008) if j == nv else (q if j else 0.4 * q + 0.6 * (R0[i, j] + off)) + puff + curl * abs(u * 2 - 1) ** 7 * math.sin(PI * min(1, v * 1.15)))
            return G, W

        def hang(us, ang, Ls, rows, wt, out0, slope, folds, ph, amp=0.05):
            """What hangs from the string: gathered under it, falling in soft folds that open toward the hem, corners curling out."""
            nu = len(us) - 1; R0, P0 = {}, {}
            for i, u in enumerate(us):
                a = ang(u); d = out_(FB, a); b0 = CB + d * (rb(a) + 0.008); h = V((b0.x * 0.9, b0.y - CB.y, 0)).normalized()
                for j in range(rows + 1):
                    v = j / rows; s_ = Ls(u) * v; q = b0 + h * (slope * s_ + (out0 * min(1, v * 2.2))) + V((0, 0, -s_)); loc, n, idx, dist = sk.bvh.ray_cast(q + h * 0.5, -h, 0.75)
                    P0[i, j] = (V((q.x, q.y, q.z)), h); R0[i, j] = max(0.0, (loc - q).dot(h) + 0.02) if loc is not None and abs(loc.x) < 0.42 and j else 0.0
            R_ = dict(R0)
            for _ in range(14):                                      # the thighs push it out, but softly: no corners
                R_ = {(i, j): x if j == 0 else 0.5 * x + 0.25 * (R_[max(0, i - 1), j] + R_[min(nu, i + 1), j]) for (i, j), x in R_.items()}
            G, W = {}, {}
            for (i, j), q in R_.items():
                p, h = P0[i, j]; v = j / rows; u = us[i]; th = (u * folds + 0.09 * math.sin(u * 9 + ph)) * math.tau + ph; f_ = math.cos(th); crn = abs(u * 2 - 1) ** 4
                side_ = V((0, 0, 1)).cross(h); o = max(q, R0[i, j] - 0.012) + amp * v ** 0.65 * (f_ * (1 if f_ > 0 else 0.7) + 0.35) + 0.05 * crn * v ** 2 + 0.012 * (j == rows)
                G[i, j] = p + h * o + side_ * (-0.4 * amp * v ** 0.65 * math.sin(th)) + V((0, 0, 0.02 * crn * v ** 3)); W[i, j] = wt(v, p.x)
            return G, W
        # a tear: (where, how far up it goes, how wide)
        def cols(n, tears):
            us = [i / n for i in range(n + 1)]
            for t, _, w_ in tears:
                us = [u for u in us if abs(u - t) > w_ * 1.05 or u in (0.0, 1.0)] + [t - w_, t, t + w_]
            return sorted(us)
        torn = lambda u, tears: max([0.0] + [d * max(0.0, 1 - abs(u - t) / w_) for t, d, w_ in tears])
        smooth = lambda x: x * x * (3 - 2 * x)
        # 1. the bib: hangs on two strings, one corner turned down, one bite out of the side
        us = [0, 0.1, 0.23, 0.36, 0.5, 0.64, 0.77, 0.9, 1]; ks = [0.8, 0.68, 0.56, 0.44, 0.32, 0.21, 0.13]
        def bib_e(u, v, k):
            if v == 0: k -= 0.05 * math.sin(PI * u) + (0.06 if u == 1 else 0)
            if v > 0 and v < 1 and u in (0, 1): u = u + (0.12 if (u == 0 and abs(v - 0.5) < 0.05) else 0.02 * math.sin(v * 9 + u)) * (1 if u == 0 else -1)
            return k, u
        G, W = over(us, ks, lambda v: 33 + 33 * smooth(v), 0.0, 0.012, bib_e, 0, 0.012); bib = Leaf(us, [j / 6 for j in range(7)], G, W)
        bib.draw(lambda u, v: dirty(u, v, 0, ((0.4, 0.05, 0.3, 0.42, BLOOD), (0.75, 0.62, 0.16, 0.2, C('#a9834f'))), (v == 0) * 0.5), True, 5)
        # 2. the flap: hem to the shin, one long rip up over the left knee and two nicks
        T2 = ((0.2, 0.6, 0.04), (0.8, 0.34, 0.04)); us = cols(20, T2)
        Lf = lambda u: (0.37 - 0.13 * abs(u * 2 - 1) ** 2.2 + 0.018 * math.sin(u * 15)) * (1 - torn(u, T2)); l_ = lambda x: max(0.0, min(1.0, 0.5 + x * 4.5))
        G, W = hang(us, lambda u: rad(94) * (u * 2 - 1), Lf, 4, lambda v, x: {'body': 1 - 0.72 * v ** 0.8, 'apron': 0.72 * v ** 0.8 * 0.62, 'legL': 0.72 * v ** 0.8 * 0.38 * l_(x), 'legR': 0.72 * v ** 0.8 * 0.38 * (1 - l_(x))}, 0.016, 0.2, 5, 0.3); flap = Leaf(us, [j / 4 for j in range(5)], G, W)
        flap.draw(lambda u, v: dirty(u, v, 2, ((0.84, 0.55, 0.13, 0.45, BLOOD), (0.13, 0.9, 0.12, 0.5, BLOOD)), v == 1, valley(u, 5, 0.3) * v ** 0.4), True); flap.print_(0.49, 0.53, 0.15, C('#86182a'), 0.004, V((0, -1, 0)), 1)
        # 3. down his back: between the blades, under the string, and out over the rump. This is the one you read from above
        us = [0, 0.09, 0.22, 0.36, 0.5, 0.64, 0.78, 0.91, 1]; ks = [0.84, 0.74, 0.64, 0.54, 0.44, 0.34, 0.23, 0.13]
        def back_e(u, v, k):
            if v == 0: k += 0.035 * math.sin(u * 7 + 0.4) - (0.1 if u == 0 else 0)
            if 0 < v < 1 and u in (0, 1): u = u + (0.15 if (u == 1 and abs(v - 3 / 7) < 0.05) or (u == 0 and abs(v - 5 / 7) < 0.05) else 0.02 + 0.02 * math.sin(v * 11 + 2 * u)) * (1 if u == 0 else -1)
            return k, u
        G, W = over(us, ks, lambda v: 44 + 14 * math.sin(PI * v), PI, 0.028, back_e); back = Leaf(us, [j / 7 for j in range(8)], G, W)
        back.draw(lambda u, v: dirty(u, v, 5, ((0.02, 0.86, 0.3, 0.34, BLOOD), (0.9, 0.2, 0.25, 0.22, C('#b08a58'))), 0), True, 6); back.print_(0.5, 0.43, 0.165, C('#7a1022'), 0.006, nb, 1)
        T3 = ((0.3, 0.5, 0.06), (0.68, 0.72, 0.055)); us = cols(14, T3)
        G, W = hang(us, lambda u: PI + rad(66) * (u * 2 - 1), lambda u: (0.31 - 0.1 * abs(u * 2 - 1) ** 2 + 0.03 * math.sin(u * 9)) * (1 - torn(u, T3)), 4, lambda v, x: {'body': 1 - 0.8 * v, 'flap': 0.8 * v}, 0.014, 0.16, 4, 2.2, 0.042); tail = Leaf(us, [j / 4 for j in range(5)], G, W)
        tail.draw(lambda u, v: dirty(u, v, 8, ((0.02, 0.4, 0.2, 0.6, BLOOD),), v == 1, valley(u, 4, 2.2) * v ** 0.4), True)
        # the string, all the way round and sunk between bib and flap, tied behind
        P_ = [CB + out_(FB, a) * (rb(a) + 0.017) for a in [math.tau * i / 22 + 0.001 for i in range(23)]]
        with m.weights(belt_w):
            m.tube(P_, 0.0155, TWINE, 'body', fuse=None, mat=PA, n=4, sub=1)
        o = CB + out_(FB, PI) * (rb(PI) + 0.045); ux, dn = V((1, 0, 0)), V((0, 0.12, -1)).normalized()
        for s_, a_ in ((1, 0.16), (-1, 0.13)):
            m.tube([o, o + ux * s_ * a_ * 0.6 + V((0, 0.05, 0.065)), o + ux * s_ * a_ + V((0, 0.05, -0.0)), o + ux * s_ * a_ * 0.65 + V((0, 0.045, -0.055)), o], 0.0165, TWR if s_ > 0 else TWINE, 'flap', fuse=None, mat=PA, n=5, sub=2)
            m.tube([o, o + ux * s_ * 0.045 + dn * 0.12 + V((0, 0.06, 0)), o + ux * s_ * 0.06 + dn * (0.24 + 0.05 * s_) + V((0, 0.075, 0))], 0.0135, TWINE if s_ > 0 else TWR, 'flap', fuse=None, mat=PA, n=4, sub=2)
        m.ball(o + V((0, 0.02, 0)), 0.034, TWINE, 'body', mat=PA, sub=1)
        for i in (0, 8):                                             # neck strings, bib corner over the collarbone to the top hoop
            a = bib.G[i, 0]; sx = 1 if a.x > 0 else -1; q = [a]
            way = _resample([a, S + V((sx * 0.15, -0.15, 0.0)), S + V((sx * 0.15, -0.05, 0.13)), Q(0.9, 0, sx * 0.13) + nb * 0.3], 0.05)      # laid on the skin all the way, it never bridges a hollow
            for p in way[2:]:
                p, n, w_, _ = sk.near(p)
                if (p - q[-1]).length > 0.028:
                    q.append(p + n * 0.01)
            with m.weights(belt_w):
                m.tube(q, 0.011, TWINE, 'chest', fuse=None, mat=PA, n=4, sub=1)
    m.later(paper)

    # ---- moves
    m.clip('idle', 2.8, lambda t: legs(m, {
        'body': T(0.025 * sn(t), 0, -0.02 + 0.014 * sn(t * 2), 2 * sn(t * 2, 0.1), 3 * sn(t), 0), 'chest': R(3 * sn(t * 2), 0, 5 * sn(t, 0.2)), 'head': R(-3 * sn(t * 2, 0.1), 22 * (seg(t, 0.3, 0.36) - seg(t, 0.62, 0.7)), 12 * sn(t, 0.1)),
        'lids': R(80 * bump(t, 0.12, 0.145, 0.18) + 26 * bump(t, 0.36, 0.48, 0.6), 0, 0), 'jaw': R(6 + 5 * sn(t * 2, 0.2) + 30 * bump(t, 0.36, 0.5, 0.6), 0, 0), 'ton1': R(-4 * sn(t * 2), 0, 8 * sn(t)), 'ton2': R(10 * sn(t * 2, 0.2), 0, 16 * sn(t, 0.15)), 'gull': P(s=1 + 0.3 * bump(t, 0.36, 0.5, 0.6)),
        'armR': R(-3 * sn(t * 2, 0.1), 0, 5 * sn(t)), 'foreR': R(3 * sn(t * 2, 0.2), 0, 0), 'armL': R(-3 * sn(t * 2, 0.1), 0, 0), 'apron': R(4 * sn(t * 2, 0.3), 0, 0), 'flap': R(-3 * sn(t * 2, 0.3), 0, 4 * sn(t)), 'etag': R(10 * sn(t * 2, 0.3), 12 * sn(t), 0)}), True)
    def reach(p):                                                    # '@HL' / '@HR': where a fingertip is (dx, y, z, pitch of the hand); the arm is worked out from it
        sole = m.sole; q = {k_: v for k_, v in p.items() if not k_.startswith('@')}; feet = {k_: v for k_, v in p.items() if k_ in ('@L', '@R')}
        for sx, nm in ((1, 'L'), (-1, 'R')):
            dx, y, z, rx = p['@H' + nm]; Wr = r.wr[sx]; Rf = Euler((rad(rx), 0, 0)).to_matrix(); tp = V((TIP[sx].x + dx, y, z)); piv = V((0, -sole[0] if rx > 0 else sole[1], -Wr.z))
            lo = tp - Rf @ (TIP[sx] - Wr) - Wr - piv + Rf @ piv; q['@' + nm] = T(lo.x, lo.y, lo.z, rx, 0, 0)
        return legs(m, {**legs(m, q, up='arm', lo='fore', ft='hand'), **feet})
    HS, FS, VD = 0.31, 0.3, 4.0 * 0.62                               # stance of hand and foot, ground covered in a cycle: 4.4 m/s in the game at his size of 1.1

    def lope(t):                                                     # he does not walk so much as haul: hand down, body dragged over it, feet catching up
        two = math.cos(2 * math.tau * (t - 0.17)); s1 = math.cos(math.tau * (t - 0.18)); lag = lambda d, n=1: math.cos(n * math.tau * (t - 0.18 - d))
        p = {'body': T(0.05 * s1, 0, -0.075 + 0.035 * two, 13 + 3 * two, -8 * s1, 8 * math.sin(math.tau * (t - 0.18))), 'chest': R(6 - 4 * lag(0.06, 2), 15 * s1, -14 * math.sin(math.tau * (t - 0.18))),
             'head': R(-20 + 5 * lag(0.14, 2), -7 * lag(0.12), 6 * math.sin(math.tau * (t - 0.3))), 'jaw': R(20 + 11 * lag(0.2, 2), 0, 6 * lag(0.2)), 'ton1': R(8 * lag(0.27, 2), 0, 12 * lag(0.27)), 'ton2': R(20 * lag(0.36, 2), 0, 24 * lag(0.36)), 'gull': P(s=1.05 + 0.1 * two),
             'apron': R(-12 + 20 * lag(0.24, 2), 9 * lag(0.2), 8 * lag(0.12)), 'flap': R(-20 + 22 * lag(0.3, 2), 10 * lag(0.26), 12 * lag(0.24)), 'etag': R(30 * lag(0.2, 2), 20 * lag(0.2), 0)}
        for nm, ph in (('L', t + 0.44), ('R', t + 0.94)):            # the feet, a little after the opposite hand
            p['@' + nm] = feet_at(ph, VD * FS, 0.17, FS, 14, 30)
        for sx, nm, ph in ((1, 'L', t), (-1, 'R', t + 0.5)):
            u = ph % 1.0; mid = -0.98
            if u < HS:
                k_ = u / HS; p['@H' + nm] = (sx * -0.05, mid + VD * HS * (k_ - 0.5), 0.004, -4 + 18 * k_ * k_)
            else:
                k_ = (u - HS) / (1 - HS); e = k_ * k_ * (3 - 2 * k_); p['@H' + nm] = (sx * (-0.05 + 0.1 * math.sin(math.pi * k_)), mid + VD * HS * (0.5 - e), 0.004 + 0.3 * max(0.0, math.sin(math.pi * k_ ** 0.9)) ** 0.6, 14 + 34 * math.sin(math.pi * min(1, k_ * 1.6)) * (k_ < 0.625) - 18 * e)
        return reach(p)
    m.clip('move', 0.62, lope, True)
    WIND = {'body': T(0, 0.14, -0.02, -26, 0, 0), 'lids': R(-14, 0, 0), 'chest': R(-26, 0, 0), 'head': R(-20, 0, 0), 'jaw': R(78, 0, 0), 'gull': P(s=1.45), 'ton1': R(-24, 0, 0), 'ton2': R(-50, 0, 0), 'armR': R(-92, 46, 0), 'foreR': R(-46, 0, 0), 'armL': R(-84, -46, 0), 'foreL': R(-46, 0, 0), 'apron': R(26, 0, 0), '@R': T(0, -0.06, 0), 'etag': R(60, 0, 0)}
    HIT = {'body': T(0, -0.3, -0.12, 14, 0, 0), 'chest': R(12, 0, 0), 'head': R(-24, 0, 0), 'jaw': R(-10, 0, 0), 'ton1': R(0, 0, 0), 'ton2': R(30, 0, 0), 'armR': R(-34, -10, 30), 'foreR': R(-10, 0, 0), 'armL': R(-44, 10, -30), 'foreL': R(-8, 0, 0), 'apron': R(-26, 0, 0), '@R': T(0, -0.4, 0), '@L': T(0, 0.03, 0, 28), 'etag': R(-50, 0, 0)}
    m.clip('attack', 0.66, lambda t: legs(m, seq(t, [(0, {}), (0.3, WIND, 'o'), (0.44, HIT, 'I'), (0.53, {**HIT, 'jaw': R(24, 0, 0)}, 's'), (0.62, {**HIT, 'jaw': R(-8, 0, 0)}, 's'), (1, {})])), False)
    m.clip('hit', 0.36, lambda t: legs(m, seq(t, [(0, {}), (0.25, {'body': T(-0.02, 0.13, -0.05, -14, -6, -14), 'chest': R(-14, 0, -12), 'head': R(-20, -26, 0), 'lids': R(78, 0, 0), 'jaw': R(50, 0, 14), 'gull': P(s=1.6), 'ton2': R(-40, 0, 30), 'armR': R(-34, 30, 0), 'armL': R(-28, -30, 0), 'apron': R(20, 0, 0), '@L': T(0, 0.14, 0)}, 'o'), (1, {})])), False)
    z = Pc.z
    REAR = {'body': T(0, 0.1, 0.0, -34, 6, 10), 'chest': R(-26, 0, 0), 'head': R(-34, 14, 0), 'jaw': R(96, 0, 0), 'gull': P(s=1.45), 'ton1': R(-20, 0, 0), 'ton2': R(-60, 0, 0), 'armR': R(-70, 60, 0), 'armL': R(-70, -60, 0), 'foreR': R(-50, 0, 0), 'foreL': R(-50, 0, 0)}
    def aim(p, bone, W_):                                            # turn a bone to a direction of the world, whatever hangs above it
        e = B._eul(B._wm(m, {**p, bone: [0] * 6 + [1] * 3}, bone).to_3x3().normalized().transposed() @ W_); o = p.get(bone); p[bone] = T(*(o[:3] if o else (0, 0, 0)), *e)

    def swing(p, bone, d0, d, roll=0):
        d0, d = V(d0).normalized(), V(d).normalized(); aim(p, bone, Matrix.Rotation(rad(roll), 3, d) @ d0.rotation_difference(d).to_matrix())
    # put down like a dropped coat: chest on the slabs, one cheek on the floor with the tongue run out of it, one arm thrown ahead,
    # the other folded back with its palm up. The paper goes with the legs. The lids are what tells you he will not get up
    LIE = {'body': T(0.02, 0.05, -(z - 0.19), 44, 4, 8), 'chest': R(4, 0, 8), 'gull': P(s=0.03), 'lids': R(70, 0, 0), 'balls': P(s=(0.4, 0.2, 0.2)), 'apron': R(104, 0, 0), 'flap': R(18, 0, 14), 'jaw': R(30, 0, 0), 'ton1': R(4, 0, 24), 'ton2': R(0, 0, 46), 'etag': R(20, 50, 0)}
    aim(LIE, 'head', Euler((rad(6), rad(76), rad(-16)), 'XYZ').to_matrix())
    swing(LIE, 'armR', r.d1[-1], (-0.62, -0.75, -0.16), 0); swing(LIE, 'foreR', r.d2[-1], (0.15, -1, -0.06), 10); swing(LIE, 'handR', r.d2[-1], (0.45, -0.9, 0.0), -20)
    swing(LIE, 'armL', r.d1[1], (0.85, 0.35, -0.24), 0); swing(LIE, 'foreL', r.d2[1], (0.72, -0.7, -0.03), 150); swing(LIE, 'handL', r.d2[1], (0.95, -0.3, 0.06), 178)
    for nm, sx, a_, b_, c_ in (('L', 1, 86, 60, 80), ('R', -1, 80, 96, 100)):
        aim(LIE, 'leg' + nm, Euler((rad(a_), 0, rad(sx * 14)), 'XYZ').to_matrix()); aim(LIE, 'shin' + nm, Euler((rad(b_), 0, rad(sx * (30 if sx > 0 else 6))), 'XYZ').to_matrix()); aim(LIE, 'foot' + nm, Euler((rad(c_), 0, rad(sx * 40)), 'XYZ').to_matrix())
    lid = lambda a: R(a, 0, 0); LIVE = P(); FALL = {**LIE, 'balls': LIVE, 'lids': lid(-8), 'gull': P(s=0.8), 'jaw': R(58, 0, 0), 'ton1': R(-10, 0, 0), 'ton2': R(-30, 0, 0)}; UPB = {**LIE, 'balls': P(), 'body': T(0.02, 0.05, -(z - 0.25), 40, 4, 8)}
    m.clip('death', 1.5, lambda t: seq(t, [(0, {}), (0.16, REAR, 'o'), (0.29, {**REAR, 'gull': P(s=1.45), 'jaw': R(104, 0, 0)}), (0.48, FALL, 'I'), (0.54, {**UPB, 'lids': lid(20), 'gull': P(s=0.5), 'jaw': R(18, 0, 0)}, 'o'), (0.61, {**LIE, 'lids': lid(26), 'gull': P(s=0.35), 'jaw': R(36, 0, 0)}, 'I'), (0.7, {**LIE, 'balls': LIVE, 'lids': lid(8), 'gull': P(s=0.5)}, 's'), (0.88, LIE, 's'), (1, LIE)]), False)


# ------------------------------------------------------------------ mon_marrow_hound
# Somebody at the bone counter wanted a dog. A beef shank, a drumstick, two legs that nearly match, a jaw off
# something larger, a wishbone for ears, all lashed up with butcher's twine round a violet pilot light. It wags.

HL = ('FL', 'FR', 'BL', 'BR')


@model('mon_marrow_hound', tris=9130, size=1.2)
def mon_marrow_hound(m):
    b(m)
    # three values and no more: a body burnt nearly black, one white head on one white foreleg, one red ham
    CH = C('#4a342c'); CH2 = C('#3a2a2a'); WH = C('#efe0bd'); JAWC = C('#b59f7c'); DK = C('#150c14'); BRN = C('#8a3426'); EMB = C('#8a6248')
    GREY = C('#83808c'); OCH = C('#b9813c'); HI = C('#b8927a'); HIP = C('#6b4f43'); PALE = C('#d2b294')      # and no two legs off the same animal
    m.alias = {CL: PA, 'srfw_canvas': PA, 'srfw_leather': PA}; m.dirt = (C('#3c2c26'), 0.25, 0.5); m.cavity = 0.75; m.ao = 0.42; m.noise = 0.14; m.hue = 0.08
    m.bone('body', (0, 0.34, 0.82)); m.bone('chest', (0, 0.02, 0.9), 'body'); m.bone('neck', (0, -0.42, 1.0), 'chest'); m.bone('head', (0, -0.6, 1.1), 'neck')
    Hc = V((0, -0.7, 1.13)); K = 1.17; H = lambda x, y, z: Hc + V((x, y, z)) * K; jh = H(0, 0.03, -0.085); m.bone('jaw', jh, 'head')
    TL = [V((0, 0.52, 0.84)), V((0, 0.68, 0.94)), V((0, 0.78, 1.09)), V((0, 0.8, 1.26))]
    for i in range(3):
        m.bone('tail%d' % (i + 1), TL[i], 'tail%d' % i if i else 'body')
    m.sole = (0.2, 0.0)                                              # they roll over the toes, not over the wrist
    LG = {'FL': ((0.28, -0.26, 0.84), (0.4, -0.12, 0.48), (0.375, -0.27, 0.15)), 'FR': ((-0.28, -0.26, 0.84), (-0.4, -0.12, 0.48), (-0.375, -0.27, 0.15)),
          'BL': ((0.18, 0.44, 0.75), (0.3, 0.27, 0.48), (0.29, 0.54, 0.26)), 'BR': ((-0.18, 0.44, 0.75), (-0.31, 0.27, 0.5), (-0.29, 0.54, 0.26))}
    for s_, (h, k, a) in LG.items():
        m.bone('leg' + s_, h, 'chest' if s_[0] == 'F' else 'body'); m.bone('shin' + s_, k, 'leg' + s_); m.bone('foot' + s_, a, 'shin' + s_)
    P3 = {s_: [V(x) for x in v] for s_, v in LG.items()}
    gd = m.group('limbs', voxel=0.0125, tris=1300, smooth=3, cavity=0.7); gw = m.group('limbw', voxel=0.0125, tris=620, smooth=3, cavity=0.7); gc = m.group('cage', voxel=0.0135, tris=1500, smooth=3, cavity=0.8)

    def stick(a, b_, r, col, bone, g, k=1.2):
        """A cartoon bone, thick in the shaft, two knuckles a side at both ends."""
        a, b_ = V(a), V(b_); d = b_ - a; s = d.cross(V((0, 1, 0))).normalized()
        m.tube([a, a.lerp(b_, 0.2), a.lerp(b_, 0.5), a.lerp(b_, 0.8), b_], [r * 1.25, r * 1.02, r * 0.84, r * 1.02, r * 1.25], col, bone, fuse=g, mat=B_, n=9)
        for o in (a, b_):
            for sg in (1, -1):
                m.ell(o + s * sg * r * 0.72, r * k, col, bone, fuse=g, mat=B_, sub=2)
    # ---- legs: a beef shank, a bleached one, a grey one, a ham with the bone left in
    for s_, (h, k, a) in P3.items():
        F_ = s_[0] == 'F'; g = gw if s_ == 'FR' else gd; col = {'FL': GREY, 'FR': WH, 'BL': OCH, 'BR': C('#604438')}[s_]; r_ = {'FL': 0.066, 'FR': 0.055, 'BL': 0.055, 'BR': 0.05}[s_]
        py = -0.32 if F_ else 0.44; ps = 1.3 if s_ == 'FL' else 1.2 if F_ else 1.08
        if s_ != 'BR':
            stick(h, k, r_, col, 'leg' + s_, g)
        else:
            stick(h.lerp(k, 0.62), k, 0.042, col, 'legBR', g)
        stick(k, a, r_ * 0.86, col, 'shin' + s_, g); m.tube([a, a.lerp(V((a.x, py, 0.07)), 0.5), (a.x, py, 0.07)], [r_ * 0.95, r_ * 0.7, r_ * 0.9], col, 'foot' + s_, fuse=g, mat=B_, n=8)
        m.ell((a.x, py, 0.062), (0.066 * ps, 0.075 * ps, 0.05), col, 'foot' + s_, fuse=g, mat=B_)
        for i in (-1, 0, 1):
            x = a.x + i * 0.05 * ps; m.tube([(x, py - 0.03, 0.066), (x + i * 0.01, py - 0.09 * ps, 0.062), (x + i * 0.016, py - 0.15 * ps, 0.03)], [0.026 * ps, 0.034 * ps, 0.026 * ps], col, 'foot' + s_, fuse=g, mat=B_, n=7, sub=2)
            m.cone((x + i * 0.016, py - 0.15 * ps, 0.036), (x + i * 0.026, py - 0.25 * ps, 0.01), 0.024, 0.002, DK, 'foot' + s_, n=4, mat=B_)
        for c_ in (k, a):                                            # worn knuckles, soot in the crook behind
            m.paint(c_ + V((0, 0.05, -0.01)), (0.1, 0.06, 0.07), DK, 0.7, 0.2, 0.0, group=g); m.paint(c_ + V((0, -0.07, 0.02)), (0.09, 0.05, 0.06), PALE if s_ == 'BR' else light(col, 0.35), 0.85 if s_ == 'BR' else 0.75, 0.4 if s_ == 'BR' else 0.25, 0.0, group=g)
        if s_ != 'FR':                                               # dark along the shafts, where nothing rubs them
            for a_, b_ in ((h, k), (k, a)):
                for t_ in (0.35, 0.5, 0.65):
                    m.paint(a_.lerp(b_, t_), r_ * 1.6, dark(col, 0.45), 0.6 if s_ != 'BR' else 0.3, 0.35, 0.0, group=g)
        m.paint(h.lerp(k, 0.1) + V((-0.07 if h.x > 0 else 0.07, 0, 0)), (0.05, 0.12, 0.13), C('#7a3ad8'), 0.8, 0.3, 0.0, group=g)      # the fire on the side that faces it
    m.paint((-0.37, -0.34, 0.03), (0.16, 0.22, 0.06), C('#7a5a40'), 0.6, group=gw)
    h, k, a = P3['BR']; hd = (k - h).normalized()
    with m.paintfn(lambda p, c: mix(mix(C('#4a1212'), BRN, max(0, min(1, 0.2 + (p - h).dot(V((-0.8, -0.2, 0.6))) * 7))), C('#d8a070'), 0.55 * max(0, math.sin((p - h).dot(hd) * 48 + p.y * 14)) ** 6)):      # glazed, with a rind of fat
        m.lathe([(0, -0.085), (0.075, -0.062), (0.128, 0.02), (0.128, 0.09), (0.098, 0.165), (0.06, 0.215), (0.054, 0.235), (0, 0.23)], BRN, 'legBR', base=h, axis=k - h, n=14, mat='srfw_skin', thr=180)
    m.lathe([(0.052, 0.215), (0.066, 0.22), (0.066, 0.244), (0.05, 0.25)], C('#e6c79a'), 'legBR', base=h, axis=k - h, n=10, mat='srfw_skin', thr=60)
    lash(m, P3['FR'][1] + V((0, 0, -0.07)), P3['FR'][1] - P3['FR'][2], 0.062, 'shinFR', n=2, col=TWR)
    # ---- the body: ribs, spine, blades and hips burnt into one dark piece. High at the shoulder, low at the hip
    SP = [V((0, -0.5, 1.02)), V((0, -0.37, 1.04)), V((0, -0.23, 1.045)), V((0, -0.09, 1.02)), V((0, 0.05, 0.985)), V((0, 0.19, 0.945)), V((0, 0.33, 0.905)), V((0, 0.47, 0.87))]
    for i, p in enumerate(SP):
        d = (SP[min(i + 1, 7)] - SP[max(i - 1, 0)]).normalized(); bn = 'neck' if i == 0 else 'chest' if i < 5 else 'body'
        m.tube([p - d * 0.052, p, p + d * 0.052], [0.066, 0.044, 0.066], CH, bn, fuse=gc, mat=B_, n=9, sub=2)
        L = (0.1, 0.11, 0.095, 0.085, 0.08, 0.085, 0.1, 0.08)[i]; m.tube([p + V((0, 0, 0.02)), p + V((0, 0.02, L * 0.6)), p + V((0, 0.05, L))], [0.044, 0.032, 0.034], CH, bn, fuse=gc, mat=B_, n=7, sub=2)
        m.paint(p + V((0, 0.045, L)), 0.065, PALE, 0.95, 0.45, 0.0, group=gc)      # a pale crest of knuckles: the fire stands up behind it, and it is bone all the way
        if 0 < i < 7:                                                # lit from below only
            m.paint(p + V((0, 0, -0.05)), (0.1, 0.085, 0.05), C('#a566f2'), 0.8, 0.5, 0.0, group=gc)
    m.tube(SP, [0.03] * 8, CH2, 'chest', fuse=gc, mat=B_, n=6, sub=1, bones=['neck', 'chest', 'chest', 'chest', 'chest', 'body', 'body', 'body'])
    # six ribs a side, thin and sprung, each a piece of its own: pale along the crest, dark down the flanks, lit violet from inside
    for i in range(7):
        y = -0.37 + 0.102 * i; w = (0.215, 0.275, 0.305, 0.305, 0.272, 0.235, 0.185)[i]; z0 = 1.02 - 0.085 * max(0, i - 1.5) * 0.45; zb = (0.63, 0.57, 0.55, 0.56, 0.6, 0.66, 0.73)[i]; zm = (z0 + zb) / 2 + 0.02
        for sx in (1, -1):
            pts = [V(q_) for q_ in ((sx * 0.02, y, z0), (sx * w * 0.7, y + 0.025, z0 - 0.015), (sx * w, y + 0.045, zm), (sx * w * 0.74, y + 0.01, zb + 0.045), (sx * 0.02, y - 0.03, zb - 0.005))]
            if i == 4 and sx < 0:                                    # one is snapped off short
                pts = pts[:2] + [V((sx * w * 0.98, y + 0.03, zm + 0.09))]
            cc = V((0, y, (z0 + zb) / 2))

            def rib(t, x, y_, p, cc=cc, i=i):                        # y_ is how far out from the fire this corner of it faces
                k = 0.5 + 0.5 * y_; c = mix(CH, C('#7a5a48'), 0.5 + 0.5 * math.sin(i * 2.1)); q = mix(mix(C('#a24dff'), c, sstep(np.array([k]), 0.12, 0.5)[0]), C('#e2c8a2'), 0.95 * sstep(np.array([k]), 0.55, 0.95)[0]); return mix(q, C('#f0e2c4'), 0.8) if N_ < 5 and t > 0.93 else q
            N_ = len(pts); bm_ = [(0.036, 0.029), (0.029, 0.024), (0.037, 0.03), (0.032, 0.026), (0.036, 0.028)][:N_]      # fat in the bow of it, flared at both ends
            sweep(m, pts, bm_, CH, 'chest', None, B_, 5, up=(sx * 0.9, 0, 0.35), sub=2, vc=rib, tip=(0.3, 1.5 if N_ < 5 else 0.1))
            if i == 2 and sx > 0 or i == 3 and sx < 0:               # and one a side has been mended with the counter's string
                q_, d_ = pts[2].lerp(pts[3], 0.28), pts[3] - pts[1]
                for k in (-1, 0, 1):
                    m.torus(q_ + d_.normalized() * 0.026 * k, 0.036, 0.0125, TWINE if k else TWR, 'chest', rot=_align(d_.normalized()), mat=PA, n=6, m=3)
                m.cone(q_ + V((sx * 0.035, 0, 0)), q_ + V((sx * 0.06, -0.03, -0.09)), 0.011, 0.007, TWINE, 'chest', n=3, mat=PA)
    m.tube([(0, -0.47, 0.67), (0, -0.4, 0.622), (0, -0.25, 0.558), (0, 0.02, 0.548), (0, 0.16, 0.625)], [0.03, 0.042, 0.046, 0.04, 0.022], CH, 'chest', fuse=gc, mat=B_, n=8, sub=2)      # the breastbone they all come home to
    for q_ in ((-0.43, 0.63), (-0.3, 0.57), (-0.16, 0.545), (0.0, 0.545)):
        m.paint((0, q_[0] - 0.02, q_[1] - 0.03), (0.06, 0.05, 0.045), HI, 0.9, 0.4, 0.0, group=gc)
    m.paint((0, -0.45, 0.66), (0.06, 0.05, 0.06), C('#d9bd98'), 0.9, 0.5, 0.0, group=gc)
    for sx in (1, -1):
        c = V((sx * 0.285, -0.2, 0.96)); m.ell(c, (0.034, 0.1, 0.175), CH, 'chest', rot=(-22, sx * -14, 0), fuse=gc, mat=B_); m.tube([c + V((sx * 0.03, 0.06, 0.13)), c + V((sx * 0.045, 0.0, 0.0)), c + V((sx * 0.02, -0.06, -0.12))], [0.02, 0.026, 0.034], CH, 'chest', fuse=gc, mat=B_, n=7)
        m.tube([(sx * 0.04, 0.36, 0.89), (sx * 0.15, 0.32, 0.95), (sx * 0.19, 0.44, 0.84), (sx * 0.12, 0.55, 0.77), (0, 0.55, 0.75)], [0.04, 0.056, 0.06, 0.045, 0.04], HIP, 'body', fuse=gc, mat=B_, n=8)
        m.paint(c + V((sx * 0.04, 0.05, 0.15)), (0.06, 0.1, 0.06), HI, 0.9, 0.35, 0.0, group=gc); m.paint((sx * 0.16, 0.32, 0.99), (0.1, 0.1, 0.06), PALE, 0.95, 0.4, 0.0, group=gc); m.paint((sx * 0.21, 0.46, 0.88), (0.07, 0.11, 0.075), PALE, 0.85, 0.35, 0.0, group=gc); m.paint((sx * 0.1, 0.6, 0.78), (0.12, 0.05, 0.06), HI, 0.8, 0.35, 0.0, group=gc)
        m.paint((sx * 0.12, 0.27, 0.9), (0.1, 0.06, 0.09), C('#7a3ad8'), 0.85, 0.35, 0.0, group=gc)
    m.sculpt(gc, s_ridge(9, 0.004, seed=5)); m.sculpt(gd, s_ridge(9, 0.004, seed=6)); m.sculpt(gw, s_ridge(9, 0.003, seed=7))
    burst(m, V((-0.348, -0.2, 0.97)), (-1, 0.0, 0.25), 0.105, YEL, RED2, 'chest', up=(0, 0, 1), th=0.014)
    # ---- the pilot light: a heart of it, white and no bigger than a fist, in a soft violet body that fills the cage. All of it is
    # see-through and goes to nothing at its edge, so nowhere does a hard line of light meet a rib or a flame
    fl = V((0, -0.1, 0.62)); m.bone('flame', fl, 'chest'); ec = V((0, -0.12, 0.79))
    with m.st(tint=0.0):
        for r_, L_, al, h0, h1, n_ in ((0.232, 0.29, 0.88, 0.32, 0.55, 12), (0.12, 0.17, 0.75, 0.52, 0.8, 7), (0.066, 0.085, 1.0, 0.9, 1.0, 6)):
            nk = 7 if r_ > 0.2 else 5; prof = [(r_ * math.sin(math.pi * k / nk), -L_ * math.cos(math.pi * k / nk)) for k in range(nk + 1)]; c_ = ec if r_ > 0.2 else ec + V((0, -0.03, -0.015)); pc = m.lathe(prof, (0.5, 0.5, 1.0), 'flame', base=c_, axis=(0, 1, -0.12), n=n_, mat='soulfade', thr=180, scale=(1.0, 0.98, 1))
            pc['vc'] = [(h0 + (h1 - h0) * max(0.0, min(1.0, 0.5 + (V(v).z - c_.z) / r_ * 0.6 + 0.12 * math.sin(v[1] * 31))), al, 1.0) for v in pc['v']]
    # and it gets out: one great tongue off the shoulders, two that try, and small ones licking through the ribs
    MANE = []
    for i, (x, y, z, L, r_, sw, lean) in enumerate(((0.0, -0.13, 0.97, 0.84, 0.16, 1, 0.5), (-0.07, -0.33, 1.0, 0.42, 0.105, -1, 0.35), (0.06, 0.13, 0.92, 0.5, 0.115, -1, 0.6))):
        o = V((x, y, z)); pts = [o + V((0, -0.03, -0.12)), o, o + V((sw * L * 0.13, lean * L * 0.12, L * 0.26)), o + V((sw * L * -0.02, lean * L * 0.3, L * 0.54)), o + V((sw * L * -0.12, lean * L * 0.62, L * 0.8)), o + V((sw * L * 0.02, lean * L * 1.05, L * 1.0))]
        A_, B2 = 'mane%da' % (i + 1), 'mane%db' % (i + 1); m.bone(A_, pts[1], 'flame'); m.bone(B2, pts[3], A_); lick(m, pts, r_, (A_, B2), seed=i * 1.3, n=11 if not i else 9, start=0.06, hot=0.8); MANE.append((A_, B2))
    for i, (x, y, z, L, r_) in enumerate(((0.19, -0.02, 0.98, 0.3, 0.062), (-0.19, 0.06, 0.96, 0.33, 0.066), (0.17, 0.2, 0.9, 0.24, 0.05), (-0.16, -0.27, 1.0, 0.24, 0.052), (0.15, -0.3, 1.01, 0.26, 0.055))):      # through the ribs, up round them
        sx = 1 if x > 0 else -1; o = V((x, y, z)); bn = 'rib%d' % (i + 1); m.bone(bn, o, 'flame'); lick(m, [o - V((sx * 0.07, 0, 0.06)), o + V((sx * 0.01, 0.01, 0)), o + V((sx * 0.035, 0.03, L * 0.45)), o + V((sx * 0.005, 0.07, L * 0.8)), o + V((sx * 0.02, 0.13, L * 1.05))], r_, (bn, bn), seed=i, n=7, wrap=0, hot=0.62, body=1.0)
    for i, (x, y, z) in enumerate(((0.12, 0.2, 1.46), (-0.12, 0.3, 1.4))):                                                   # two that got away
        bn = 'lick%d' % (i + 1); m.bone(bn, (x, y, z), 'flame'); lick(m, [(x, y, z - 0.05), (x + 0.02, y + 0.01, z), (x - 0.012, y + 0.04, z + 0.055), (x + 0.005, y + 0.07, z + 0.12)], 0.03, (bn, bn), seed=i * 2.0, n=6, hot=0.5, root=bn, wrap=0, body=0.8)
    # ---- neck
    for i in range(3):
        p = V((0, -0.47, 0.99)).lerp(V((0, -0.63, 1.12)), i / 2.2); m.lathe([(0, -0.05), (0.074, -0.042), (0.05, 0.0), (0.074, 0.042), (0, 0.05)], (CH, EMB, CH)[i], 'neck', base=p, axis=(0, -0.7, 0.7), n=9, mat=B_, thr=60)
    m.lathe([(0.09, -0.045), (0.128, -0.038), (0.128, 0.038), (0.09, 0.045)], TWR, 'neck', base=V((0, -0.52, 1.03)), axis=(0, -0.75, 0.66), n=16, mat=PA, thr=40)
    m.bone('disc', V((0, -0.61, 0.95)), 'neck'); d = V((0, -0.625, 0.875)); m.lathe([(0.076, -0.007), (0.076, 0.007), (0.052, 0.011), (0, 0.006)], C('#e8b83c'), 'disc', base=d, axis=(0, -1, 0.15), n=12, mat=FE, thr=40)
    m.bone('eyes', H(0, -0.06, 0.026), 'head')
    # ---- head: a proper dog's skull, long in the nose
    SKC = C('#f3e6c6'); g = m.group('skull', voxel=0.0115, tris=1600, smooth=4, cavity=0.7); q = lambda *r_: tuple(x * K for x in r_)
    m.ell(H(0, 0.03, 0.03), q(0.14, 0.165, 0.12), SKC, 'head', fuse=g, mat=B_)
    m.tube([H(0, -0.06, 0.0), H(0, -0.2, -0.02), H(0, -0.36, -0.035)], list(q(0.1, 0.075, 0.06)), SKC, 'head', fuse=g, mat=B_, n=10)
    m.ell(H(0, -0.37, -0.035), q(0.068, 0.05, 0.05), SKC, 'head', fuse=g, mat=B_)
    m.cap(H(0, 0.05, 0.13), H(0, 0.17, 0.1), 0.03, 0.034, SKC, 'head', fuse=g, mat=B_)
    fg = lambda p, d, L, rr, c1, bone, root=C('#b08a5c'), n=5: sweep(m, [p - V(d) * 0.02, p + V(d) * L * 0.5 + V((0, -0.006, 0)), p + V(d) * L + V((0, 0.012, 0))], [(rr, rr), (rr * 0.8, rr * 0.8), (rr * 0.12, rr * 0.12)], c1, bone, None, B_, n, up=(0, 1, 0), sub=1, vc=lambda t, x, y, p_: mix(root, c1, min(1, 0.15 + t * 2.2)), tip=(0, 0.5))
    for sx in (1, -1):
        m.tube([H(sx * 0.07, -0.16, -0.04), H(sx * 0.17, -0.06, -0.03), H(sx * 0.14, 0.07, -0.01)], list(q(0.03, 0.027, 0.03)), SKC, 'head', fuse=g, mat=B_, n=7)
        m.cap(H(sx * 0.04, -0.125, 0.078), H(sx * 0.13, -0.055, 0.092), 0.038, 0.03, SKC, 'head', fuse=g, mat=B_)
        m.sculpt(g, s_bulge(H(sx * 0.098, -0.115, 0.022), q(0.054, 0.062, 0.05), -0.115)); m.paint(H(sx * 0.09, -0.09, 0.022), q(0.066, 0.08, 0.06), DK, 1.0, 0.78, 0.0, group=g)
        m.sculpt(g, s_bulge(H(sx * 0.025, -0.42, -0.015), q(0.02, 0.035, 0.022), -0.045)); m.paint(H(sx * 0.025, -0.41, -0.012), q(0.024, 0.035, 0.026), DK, 1.0, 0.7, 0.0, group=g)
        m.paint(H(sx * 0.12, -0.13, -0.045), q(0.05, 0.06, 0.03), C('#a06ae0'), 0.65, 0.2, 0.0, group=g); m.paint(H(sx * 0.13, 0.0, 0.0), q(0.05, 0.07, 0.05), C('#6b4a34'), 0.75, 0.3, 0.0, group=g)
        soul_eye(m, H(sx * 0.082, -0.078, 0.022), 0.043 if sx > 0 else 0.034, (sx * 0.5, -1, 0.12), 'eyes')
        fg(H(sx * 0.052, -0.35, -0.06), (sx * 0.08, -0.1, -1), 0.145, 0.025, light(WH, 0.4), 'head')
        for i in range(4):
            fg(H(sx * (0.055 + 0.006 * i), -0.29 + 0.05 * i, -0.066), (0, 0, -1), 0.055 + 0.012 * (i % 2), 0.022, light(WH, 0.3), 'head', n=4)
    m.sculpt(g, s_groove([H(0, -0.3, 0.04), H(0.01, -0.15, 0.08), H(-0.015, 0.0, 0.15), H(0.03, 0.1, 0.14)], 0.009, 0.015)); m.sculpt(g, s_lumps(11, 0.004))
    m.paint(H(0, 0.16, -0.06), q(0.18, 0.1, 0.11), C('#5e3c28'), 0.8, group=g); m.paint(H(0, 0.2, 0.09), q(0.15, 0.09, 0.09), C('#9a5ae8'), 0.7, 0.3, 0.0, group=g); m.paint(H(0, -0.3, -0.08), q(0.1, 0.14, 0.035), C('#7a5236'), 0.7, group=g)
    # ---- ears: a wishbone, wedged in the crown and flopped over at the tips
    e0 = H(0, 0.08, 0.125); m.bone('ears', e0, 'head')
    m.ell(e0 + V((0, 0, 0.005)), (0.05, 0.045, 0.05), SKC, 'ears', fuse=g, mat=B_)
    for sx in (1, -1):
        sweep(m, [e0, e0 + V((sx * 0.1, 0.015, 0.05)), e0 + V((sx * 0.18, 0.02, 0.125)), e0 + V((sx * 0.235, -0.015, 0.195 + 0.02 * sx)), e0 + V((sx * 0.275, -0.11, 0.17 + 0.03 * sx))], [(0.036, 0.036), (0.032, 0.04), (0.03, 0.058), (0.03, 0.066), (0.026, 0.036)], SKC, 'ears', g, B_, 9, up=(sx * 0.6, 0.6, 0.2), sub=3)
        m.paint(e0 + V((sx * 0.1, 0.03, 0.05)), (0.1, 0.07, 0.05), C('#7a4e30'), 0.75, 0.3, 0.0, group=g)
    lash(m, e0 + V((0, 0, 0.0)), (0, 0.3, 1), 0.058, 'ears', n=2)
    # ---- the jaw nearly fits: a slim mandible hung inside the cheekbones, deep at the hinge, curving up to a narrow chin
    J = lambda x, y, z: jh + V((x, y, z)) * K; JP = C('#d8c49c'); GUML = C('#4a2c22')
    g = m.group('jawb', voxel=0.0095, tris=880, smooth=3, cavity=0.9)
    # the line of the bone along one side: where, how thick, how deep
    JL = ((0.1, 0.075, 0.0), (0.104, 0.015, -0.04), (0.096, -0.08, -0.055), (0.077, -0.2, -0.056), (0.052, -0.315, -0.046), (0.026, -0.39, -0.022))
    for sx in (1, -1):
        sweep(m, [J(sx * x, y, z) for x, y, z in JL], [(0.017, 0.035), (0.022, 0.058), (0.022, 0.043), (0.022, 0.031), (0.024, 0.027), (0.026, 0.028)], JAWC, 'jaw', g, B_, 10)
        m.tube([J(sx * 0.1, 0.07, -0.02), J(sx * 0.104, 0.075, 0.035), J(sx * 0.105, 0.055, 0.075)], [0.03, 0.022, 0.026], JAWC, 'jaw', fuse=g, mat=B_, n=8); m.ell(J(sx * 0.105, 0.052, 0.08), (0.036, 0.024, 0.024), JAWC, 'jaw', fuse=g, mat=B_)      # up behind the cheekbone to its knob
        m.tube([J(sx * 0.102, 0.01, -0.0), J(sx * 0.105, -0.01, 0.04)], [0.024, 0.014], JAWC, 'jaw', fuse=g, mat=B_, n=7)                    # and the blade the muscle pulled on
        m.sculpt(g, s_groove([J(sx * 0.13, 0.03, -0.035), J(sx * 0.125, -0.07, -0.05), J(sx * 0.1, -0.2, -0.05)], 0.012, 0.009)); m.sculpt(g, s_bulge(J(sx * 0.075, -0.33, -0.05), (0.009, 0.014, 0.009), -0.016))
        m.paint(J(sx * 0.1, -0.13, -0.1), (0.06, 0.3, 0.05), JP, 0.75, 0.35, 0.0, group=g); m.paint(J(sx * 0.105, 0.06, 0.06), (0.06, 0.06, 0.06), GUML, 0.9, 0.35, 0.0, group=g)
        for i in range(8):                                            # the gum line, dark and narrow
            y = -0.09 - 0.042 * i; x, z = np.interp(-y, [-q_[1] for q_ in JL], [q_[0] for q_ in JL]), np.interp(-y, [-q_[1] for q_ in JL], [q_[2] for q_ in JL]); m.paint(J(sx * x, y, z + 0.034), (0.034, 0.034, 0.018), GUML, 0.85, 0.45, 0.0, group=g)
        for x, y, z, L, rr, ly in ((0.034, -0.385, 0.0, 0.125, 0.021, -0.16), (0.06, -0.28, -0.026, 0.05, 0.016, -0.1), (0.069, -0.225, -0.03, 0.07, 0.019, -0.05), (0.079, -0.165, -0.03, 0.058, 0.02, 0.0), (0.087, -0.105, -0.024, 0.066, 0.022, 0.0)):
            fg(J(sx * x, y, z), (sx * 0.06, ly, 1), L, rr * (1 if L > 0.1 else 1.1), light(WH, 0.15), 'jaw', C('#9a764c'), n=5 if L > 0.1 else 4)
    for x in (-0.011, 0.011):
        fg(J(x, -0.412, -0.004), (0, -0.35, 1), 0.034, 0.0095, light(WH, 0.15), 'jaw', C('#9a764c'))
    m.ell(J(0, -0.4, -0.024), (0.036, 0.026, 0.032), JAWC, 'jaw', fuse=g, mat=B_); m.paint(J(0, -0.43, -0.045), (0.06, 0.05, 0.035), JP, 0.7, 0.3, 0.0, group=g)
    m.sculpt(g, s_ridge(12, 0.003, seed=8))
    groove = lambda x, y: (x, y * (1 - 0.95 * math.exp(-(x / 0.3) ** 2)) * (1 - 0.35 * abs(x)) if y > 0 else y * 0.8)
    m.bone('tongue', J(0, -0.24, -0.02), 'jaw')
    sweep(m, [J(0, -0.02, -0.035), J(0, -0.14, -0.018), J(0.004, -0.27, 0.0), J(0.012, -0.375, 0.022), J(0.035, -0.45, 0.012), J(0.048, -0.485, -0.045)], [(0.04, 0.028), (0.054, 0.03), (0.046, 0.026), (0.034, 0.022), (0.036, 0.019), (0.014, 0.009)], C('#a45cd6'), 'jaw', None, 'srfw_skin', 9, sub=3, shape=groove,
          vc=lambda t, x, y, p: mix(mix(C('#3a1266'), C('#9a4fd0'), min(1, t * 1.3)), C('#e0b0ff'), max(0, 0.85 * abs(x) ** 3 * t + (0.12 if y > 0.3 else 0))) if abs(x) > 0.22 or y < 0 else C('#4a1880'), w=lambda t, p: {'jaw': 1 - min(1, max(0, (t - 0.4) / 0.3)), 'tongue': min(1, max(0, (t - 0.4) / 0.3))})
    # ---- tail: little burnt knuckles on a string, and a whole clean bone on the end
    for i in range(7):
        t_ = i / 7 * 3; j = min(2, int(t_)); p = TL[j].lerp(TL[j + 1], t_ - j); d = TL[j + 1] - TL[j]
        m.lathe([(0, -0.04), (0.05 - 0.002 * i, -0.032), (0.033, 0.0), (0.05 - 0.002 * i, 0.032), (0, 0.04)], CH if i % 2 else EMB, 'tail%d' % (j + 1), base=p, axis=d, n=6, mat=B_, thr=60)
    m.tube([TL[3] + V((-0.13, 0, -0.02)), TL[3], TL[3] + V((0.13, 0, 0.02))], [0.045, 0.036, 0.045], WH, 'tail3', fuse=gw, mat=B_, n=8)
    for sx in (1, -1):
        for sg in (1, -1):
            m.ell(TL[3] + V((sx * 0.145, sg * 0.03, sx * 0.02)), 0.046, WH, 'tail3', fuse=gw, mat=B_)

    # ---- moves
    LGS = lambda p: legs(m, p, sides=HL)

    def fl_(t, k=1.0, n=3, back=0.0):                                # it licks: each tongue in its own time, the upper half a beat late; the loose ones climb and go out
        p = {'flame': P(s=(1 + 0.03 * sn(t * n), 1 + 0.03 * sn(t * n, 0.3), 1 + 0.03 * sn(t * n, 0.1)))}
        for i, (A_, B2) in enumerate(MANE):
            f = (n, n + 1, n + 2)[i]; ph = i * 0.37; a = (0.8, 1.2, 1.1)[i]
            p[A_] = T(0, 0, 0, -back + 6 * a * sn(t * f, ph), 10 * a * sn(t * f, ph + 0.2), 10 * sn(t * n, ph), (1 + 0.05 * sn(t * f, ph), 1 + 0.05 * sn(t * f, ph), k * (1 + 0.1 * sn(t * f, ph + 0.45))))
            p[B2] = T(0, 0, 0, -back * 0.9 + 15 * a * sn(t * f, ph - 0.27), 26 * a * sn(t * f, ph - 0.08), 0, (1, 1, 1 + 0.24 * sn(t * f, ph + 0.17)))
        for i in range(5):
            u = (t * (n + i % 2) + i * 0.23) % 1.0; p['rib%d' % (i + 1)] = T(0, 0, 0, -back * 0.6 + 12 * sn(t * n, i * 0.3), 10 * sn(t * (n + 1), i * 0.21), 0, (0.75 + 0.35 * math.sin(math.pi * u),) * 2 + (0.35 + 0.95 * math.sin(math.pi * u),))
        for i in (0, 1):
            u = (t * n + 0.5 * i) % 1.0; p['lick%d' % (i + 1)] = T(0.03 * math.sin(u * 5 + i), 0.12 * u + back * 0.004, -0.1 + 0.3 * u, 0, 0, 90 * u, max(0.02, 1.25 * math.sin(math.pi * u ** 0.7)))
        return p
    wag = lambda t, n, a: {'tail1': R(0, a * 0.35 * sn(t * n), a * sn(t * n)), 'tail2': R(0, a * 0.5 * sn(t * n, -0.1), a * 0.8 * sn(t * n, -0.1)), 'tail3': R(0, a * 0.8 * sn(t * n, -0.2), a * 0.8 * sn(t * n, -0.2))}
    m.clip('idle', 2.4, lambda t: LGS(merge({'body': T(0.012 * sn(t), 0, -0.012 + 0.01 * sn(t * 2), 1.5 * sn(t * 2), 1.5 * sn(t), 0), 'chest': R(-1.5 * sn(t * 2, 0.1), 0, 3 * sn(t)), 'neck': R(4 * sn(t * 2, 0.2), 0, 6 * sn(t, 0.1)),
        'head': R(4 * sn(t * 2, 0.3), 26 * (seg(t, 0.42, 0.48) - seg(t, 0.74, 0.8)), 8 * sn(t, 0.1)), 'jaw': R(9 + 6 * sn(t * 4), 0, 0), 'tongue': R(10 * sn(t * 4, -0.15), 0, 5 * sn(t)), 'ears': R(5 * sn(t * 2), 0, 12 * bump(t, 0.4, 0.46, 0.56)), 'disc': R(10 * sn(t * 2, 0.3), 6 * sn(t), 0)}, fl_(t), wag(t, 5, 20))), True)

    def run(t):                                                      # 0.634 m of ground a stride: 4.4 m/s in the game at its size of 1.2, so no paw slides
        p = {'body': T(0, 0, 0.035 * math.cos(math.tau * (t - 0.18)), 8 * math.sin(math.tau * (t + 0.02)), 0, 0), 'chest': R(-13 * math.sin(math.tau * (t + 0.1)), 0, 0), 'neck': R(8 * math.sin(math.tau * (t + 0.2)) + 6, 0, 0), 'head': R(6 * math.sin(math.tau * (t + 0.35)) - 8, 3 * sn(t), 0),
             'jaw': R(14 + 10 * sn(t, 0.3), 0, 4 * sn(t)), 'tongue': R(-8 + 22 * sn(t, 0.1), 0, 14 * sn(t, 0.2)), 'ears': R(-22 + 12 * sn(t, 0.4), 0, 0), 'disc': R(34 * sn(t), 0, 0), 'tail1': R(26 + 10 * sn(t), 0, 8 * sn(t)), 'tail2': R(-14 + 14 * sn(t, -0.15), 0, 10 * sn(t, -0.1)), 'tail3': R(-10 + 16 * sn(t, -0.3), 0, 12 * sn(t, -0.2))}
        for s_, ph in (('FL', 0.0), ('FR', 0.12), ('BL', 0.5), ('BR', 0.62)):
            p['@' + s_] = feet_at(t + ph, 0.634, 0.2, 0.36, 0, 7)
        return LGS(merge(p, fl_(t, 0.95, 1, 16)))
    m.clip('move', 0.48, run, True)
    UP = lambda k, back=0: {'flame': P(s=(1.05, 1.05, 1 + 0.25 * (k - 1))), **{A_: T(0, 0, 0, -back, 0, 0, (1, 1, k)) for A_, _ in MANE}, **{B2: R(-back * 1.2, 0, 0) for _, B2 in MANE}}
    WIND = {'body': T(0, 0.14, -0.1, -10, 0, 0), 'chest': R(-4, 0, 0), 'neck': R(-16, 0, 14), 'head': R(-14, 16, 0), 'jaw': R(44, 0, 0), 'tongue': R(-26, 0, 0), 'ears': R(-30, 0, 0), 'tail1': R(-20, 0, 0), 'disc': R(40, 0, 0), **UP(1.45)}
    HIT = {'body': T(0, -0.36, -0.03, 6, 0, 0), 'chest': R(8, 0, 0), 'neck': R(30, 0, -10), 'head': R(-16, -10, 0), 'jaw': R(-4, 0, 0), 'ears': R(20, 0, 0), 'tail1': R(30, 0, 0), 'disc': R(-50, 0, 0), '@FL': T(0, -0.42, 0), '@FR': T(0, -0.34, 0), '@BL': T(0, 0.0, 0, 34), '@BR': T(0, 0.0, 0, 34), **UP(1.15, 24)}
    SHK = lambda s_: {**HIT, 'neck': R(24, 0, 22 * s_), 'head': R(-10, 26 * s_, 14 * s_), 'body': T(0, -0.3, -0.04, 5, 0, 0)}
    m.clip('attack', 0.62, lambda t: LGS(seq(t, [(0, {}), (0.26, WIND, 'o'), (0.42, HIT, 'I'), (0.52, SHK(1)), (0.62, SHK(-1)), (0.7, SHK(0.6)), (1, {})])), False)
    m.clip('hit', 0.36, lambda t: LGS(seq(t, [(0, {}), (0.24, {'body': T(0, 0.12, -0.07, -8, 8, -10), 'chest': R(-6, 0, -12), 'neck': R(-20, 0, -20), 'head': R(-10, -30, 0), 'jaw': R(36, 0, 14), 'tongue': R(-30, 0, 20), 'ears': R(30, 0, 30), 'tail1': R(50, 0, 0), 'tail2': R(30, 0, 0), **UP(0.6), 'flame': P(s=(0.8, 0.8, 0.7)), '@FR': T(0, 0.1, 0.05)}, 'o'), (1, {})])), False)
    # death: sits, then every loan is called in. The tail keeps wagging a moment longer than the rest
    fall_apart(m, {'body': ((0.02, 0.32, 0.18), (10, 74, 14), 0.08), 'chest': ((0.0, 0.0, 0.22), (0, 62, -8), 0.1), 'neck': ((0.05, -0.32, 0.18), (30, 40, -20), 0.12), 'head': ((0.04, -0.54, 0.22), (4, 24, -26), 0.2), 'jaw': ((-0.18, -0.68, 0.14), (6, 0, 38), 0.14),
                   'legFL': ((0.54, -0.32, 0.08), (90, 0, 40), 0.0), 'shinFL': ((0.64, -0.02, 0.07), (88, 0, -30), 0.02), 'legFR': ((-0.48, -0.2, 0.07), (88, 0, -60), 0.02), 'shinFR': ((-0.54, 0.12, 0.06), (92, 0, 20), 0.0),
                   'legBL': ((0.46, 0.44, 0.08), (86, 0, 70), 0.04), 'shinBL': ((0.33, 0.68, 0.06), (88, 0, -20), 0.02), 'legBR': ((-0.44, 0.5, 0.12), (84, 0, -40), 0.03), 'shinBR': ((-0.26, 0.78, 0.06), (90, 0, 60), 0.05), 'tail1': ((0.04, 0.58, 0.09), (70, 0, 10), 0.12)}, dur=1.3,
               extra=lambda t: {'eyes': P(s=max(0.02, 1 - 0.55 * seg(t, 0.42, 0.55) + 0.5 * bump(t, 0.6, 0.65, 0.7) - 0.98 * seg(t, 0.66, 0.76))), 'flame': P(s=1 - 0.97 * seg(t, 0.25, 0.55)), 'tail3': R(0, 0, 30 * math.sin(t * 50) * bump(t, 0.6, 0.75, 0.95)), 'ears': R(-64 * seg(t, 0.42, 0.62) + 14 * bump(t, 0.62, 0.7, 0.8), 0, 30 * seg(t, 0.42, 0.66))})


# ------------------------------------------------------------------ mon_ecto_spill
# Slip, trip and haunt hazard. A yellow mop bucket on its side, a violet somebody pouring out of it in the mop's own
# head for a wig, and the WET FLOOR sign, which it carries because rules are rules and also to hit you with.

_mat0 = A._matdef


def _matdef(m, mat, col):
    d = _mat0(m, mat, col)
    if mat == 'jelly' and m.name == 'mon_ecto_spill':
        d['name'] = 'aotd_ecto'; d['emissiveFactor'] = [0.0, 0.0, 0.0]; d['pbrMetallicRoughness']['roughnessFactor'] = 0.34
    if mat == 'cloth' and m.name == 'mon_ecto_spill':
        d['name'] = 'aotd_mop'                                       # wet string: its fibres are drawn in js/soul-light.js
    return d


A._matdef = _matdef
_fuse0 = A._fuse_a


def _ghost_skin(m, grp, pieces, target):
    """monlib_a's fused skin for the ghost: carved on the dense mesh like monlib_b's, more triangles where it is looked at.
    One closed skin and nothing inside it, so no fold of it is ever seen through another."""
    if not hasattr(m, 'skinpaint'):
        return _fuse0(m, grp, pieces, target)
    m.paints_b = [p if len(p) == 7 else tuple(p) + (None,) for p in m.paints]; paint = m.paints; m.paints = []
    sk = B._skin(m, grp, pieces); m.paints = paint; P_ = sk.V
    for fn in m.wset:
        fn(sk)
    sk.keep = m.keepfn(P_); sk.share = m.share
    V_, F_, C_, W_, N_, T_ = B._decimate(sk, target)
    C_ = [m.skinpaint(V(p), V(q), tuple(x)) for p, q, x in zip(V_, N_, C_)]
    F_ = [q for q in F_ if not (all(V_[i].z < 0.03 for i in q) and sum(N_[i].z for i in q) < -0.9)]       # nobody sees the underside of a puddle
    F_.sort(key=lambda q: m.rank(sum((V_[i] for i in q), V((0, 0, 0))) / 3))
    return V_, F_, C_, W_, N_, T_, ['jelly'] * len(F_)


A._fuse_a = _ghost_skin


@A.beast('mon_ecto_spill', tris=8950, size=1.3)
def mon_ecto_spill(m):
    s01 = A.smooth01; PL = C('#e6d3ff'); INK = C('#12052e'); HOLE = C('#070213'); MOP = C('#d9d2c0'); MOPD = C('#8f8676'); BKT = C('#f0a818'); SGN = C('#ffcf1a')
    m.bone('body', (0, 0, 0)); m.bone('mid', (0.04, 0.02, 0.36), 'body'); m.bone('chest', (0, -0.02, 0.66), 'mid'); m.bone('head', (0, -0.1, 0.98), 'chest'); m.bone('jaw', (0, -0.3, 1.06), 'head'); m.bone('eyes', (0, -0.3, 1.2), 'head')
    # the bucket: tipped over behind his free hand, so that its mouth shows from the front and he comes out of it
    ax = V((-0.7, -0.72, -0.13)).normalized(); LIP = V((0.55, 0.3, 0.315)); bc = LIP - ax * 0.44; sd = ax.cross(V((0, 0, 1))).normalized(); up_ = sd.cross(ax).normalized()
    m.bone('bucket', LIP - up_ * 0.28); RIM = 7
    for i in range(RIM):
        a = math.tau * (i + 0.5) / RIM - math.pi / 2; m.bone('rim%d' % i, (math.cos(a) * 0.46, math.sin(a) * 0.42 - 0.02, 0.03), 'body')
    rimb = lambda x, y: 'rim%d' % (int(((math.atan2(y, x) + math.pi / 2) % math.tau) / math.tau * RIM) % RIM)
    AR = {1: [V((0.23, -0.04, 0.86)), V((0.47, -0.12, 0.8)), V((0.6, -0.38, 0.99))], -1: [V((-0.23, -0.04, 0.86)), V((-0.47, -0.14, 0.7)), V((-0.55, -0.42, 0.68))]}
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + nm, AR[sx][0], 'chest'); m.bone('fore' + nm, AR[sx][1], 'arm' + nm); m.bone('hand' + nm, AR[sx][2], 'fore' + nm)
    m.wsmooth = 5; m.noise = 0.0; m.ao = 0.6; W5 = (0.5, 0.5, 0.5)
    m.gvox, m.gsmooth, m.sculpts, m.patterns, m.gcav, m.cavity, m.hue = {'j': 0.0135}, {'j': 6}, {}, {}, {}, 0.6, 0.0
    J = dict(mat='jelly', fuse='j')
    # ---- the pour: one thick tongue as wide as the mouth it comes from, over the lip, and up into the small of his back
    SPINE = [(LIP - ax * 0.3, 0.17), (LIP - ax * 0.1 - up_ * 0.03, 0.225), (LIP + ax * 0.08 - up_ * 0.05, 0.225), (V((0.31, 0.15, 0.255)), 0.205), (V((0.17, 0.08, 0.31)), 0.2), (V((0.05, 0.03, 0.45)), 0.195), (V((-0.01, 0.0, 0.62)), 0.2), (V((0.0, -0.03, 0.8)), 0.205), (V((0, -0.055, 0.93)), 0.155), (V((0, -0.08, 1.05)), 0.13)]
    m.tube([p for p, _ in SPINE], [r for _, r in SPINE], W5, 'mid', n=18, sub=4, **J)
    for y_, h_ in ((-0.62, 0.05), (0.1, 0.065), (0.66, 0.045)):      # three ropes in the tongue, so that it is seen to run
        m.tube([LIP - ax * 0.12 + sd * 0.2 * y_ + up_ * (0.19 * math.cos(y_) - 0.02), LIP + ax * 0.12 + sd * 0.2 * y_ + up_ * (0.2 * math.cos(y_) - 0.05), V((0.27, 0.12, 0.27)) + sd * 0.17 * y_ + V((0, 0, 0.19 * math.cos(y_))), V((0.1, 0.09, 0.52)) + sd * 0.19 * y_], [h_ * 0.8, h_ * 1.15, h_, h_ * 0.5], W5, 'mid', n=9, **J)
    for x_, L_, r_ in ((-0.17, 0.12, 0.034), (0.21, 0.15, 0.03), (0.02, 0.05, 0.045)):         # and it drips off the rim
        q = LIP + ax * 0.014 + sd * x_ - up_ * math.sqrt(0.285 ** 2 - x_ ** 2); m.cap(q + V((0, 0, 0.05)), q - V((0, 0, min(L_, q.z - 0.02))), r_, r_ * 0.6, W5, 'bucket', **J)
    for q, r_ in ((V((bc.x - 0.02, bc.y - 0.02, 0.07)), (0.17, 0.16, 0.12)), (V((bc.x - 0.1, bc.y - 0.1, 0.05)), (0.27, 0.25, 0.065))):
        m.ell(q, r_, W5, 'bucket', sub=2, **J)
    m.ell((0.04, 0.0, 0.055), (0.5, 0.43, 0.07), W5, 'body', sub=3, **J); m.ell((0.36, 0.2, 0.05), (0.3, 0.26, 0.065), W5, 'body', sub=3, **J)
    rnd = random.Random(11)
    # it runs off across the floor in five: two long, three short, each lying flatter as it goes and ending in a fat round drop
    for deg, q, L_, s_, bend in ((-128, 0.4, 0.36, 0.098, 0.05), (-52, 0.42, 0.29, 0.092, -0.06), (-92, 0.4, 0.13, 0.105, 0.02), (168, 0.42, 0.15, 0.1, -0.03), (106, 0.38, 0.1, 0.11, 0.0)):
        a = rad(deg); d = V((math.cos(a), math.sin(a) * 0.92, 0)); w_ = V((-d.y, d.x, 0)) * bend; o = d * q + V((0.02, -0.02, 0.0)); bn = rimb(d.x, d.y); e_ = o + d * (0.08 + L_) + w_
        m.ell(o + V((0, 0, s_ * 0.34)), (s_ * 1.35, s_ * 1.3, s_ * 0.5), W5, bn, **J)
        m.tube([o + V((0, 0, 0.024)), o + d * (0.05 + L_ * 0.3) + w_ * 0.2 + V((0, 0, 0.018)), o + d * (0.06 + L_ * 0.72) + w_ * 0.65 + V((0, 0, 0.012)), e_ + V((0, 0, 0.012))], [s_ * 0.72, s_ * 0.5, s_ * 0.4, s_ * 0.44], W5, bn, n=12, **J)
        m.ell(e_ + d * 0.012 + V((0, 0, 0.016)), (s_ * 0.64, s_ * 0.62, 0.036), W5, bn, sub=3, **J)
    for x_, y_, r_ in ((0.1, -0.83, 0.052), (-0.52, -0.74, 0.03)):   # and what has come off the ends of it altogether
        m.lathe([(r_ * 1.04, 0.0), (r_ * 0.93, 0.02), (r_ * 0.55, 0.034), (0, 0.039)], C('#5b22c4'), rimb(x_, y_), base=V((x_, y_, 0.0)), axis=(0, 0, 1), n=12, mat='gloss', thr=180, scale=(1.1, 0.95, 1))
    # shoulders that slide off the neck, and a heavy hem where he stands in himself
    m.tube([(0, -0.02, 0.05), (0.01, 0.0, 0.2), (0.0, 0.0, 0.4)], [0.3, 0.215, 0.17], W5, 'body', n=16, **J)
    m.tube([(-0.27, -0.03, 0.82), (-0.16, -0.035, 0.895), (0, -0.045, 0.95), (0.16, -0.035, 0.9), (0.27, -0.03, 0.835)], [0.085, 0.115, 0.135, 0.115, 0.085], W5, 'chest', n=14, **J)

    def core_at(z):
        for (a_, r0), (b_, r1) in zip(SPINE[4:], SPINE[5:]):
            if z <= b_.z:
                t = max(0.0, (z - a_.z) / (b_.z - a_.z)); return a_.lerp(b_, t), r0 + (r1 - r0) * t
        return SPINE[-1]
    # slow runnels off the shoulders, no two as thick, each swelling as it goes and lost in the puddle; one gave up half way
    for an, z0, z1, r_, kink in ((-76, 0.9, 0.06, 0.06, 0.03), (-108, 0.86, 0.05, 0.066, -0.05), (-140, 0.93, 0.05, 0.06, 0.05), (178, 0.98, 0.05, 0.07, 0.06), (137, 0.93, 0.3, 0.062, -0.05), (-162, 0.95, 0.38, 0.045, 0.02)):
        pts, rr = [], []; n_ = 6
        for i in range(n_):
            t = i / (n_ - 1); z = z0 + (z1 - z0) * t; c_, R_ = core_at(z); th = rad(an) + kink * 3 * math.sin(t * 5 + an); hem = 0.17 * (1 - s01((z - 0.03) / 0.2)); R2 = R_ * (0.93 + 0.08 * t) + hem
            pts.append(V((c_.x * (1 - hem * 3) + math.sin(th) * R2, c_.y - math.cos(th) * R2, z))); rr.append(r_ * (0.55, 0.85, 1.0, 0.86, 1.05, 1.35 if z1 < 0.1 else 0.8)[i])
        m.tube(pts, rr, W5, 'mid', n=10, sub=3, **J)
    # three long folds pulled from his shoulder round to the bucket: he is still being poured, and one can see which way
    for pts, rr in (([(0.18, -0.11, 0.86), (0.185, -0.12, 0.68), (0.205, -0.1, 0.51), (0.285, -0.04, 0.38), (0.4, 0.06, 0.31), (0.48, 0.17, 0.28)], (0.04, 0.052, 0.058, 0.062, 0.064, 0.06)),
                    ([(0.25, -0.05, 0.84), (0.275, -0.06, 0.69), (0.3, -0.04, 0.56), (0.36, 0.04, 0.47), (0.45, 0.16, 0.45), (0.52, 0.25, 0.45)], (0.045, 0.05, 0.054, 0.058, 0.06, 0.05)),
                    ([(0.1, -0.14, 0.8), (0.12, -0.15, 0.62), (0.155, -0.14, 0.46), (0.2, -0.15, 0.3), (0.28, -0.19, 0.16), (0.38, -0.21, 0.07)], (0.03, 0.045, 0.055, 0.06, 0.066, 0.055)),
                    ([(-0.03, -0.16, 0.8), (-0.035, -0.175, 0.7), (-0.05, -0.18, 0.6), (-0.06, -0.19, 0.55)], (0.04, 0.05, 0.05, 0.04)), ([(-0.13, -0.13, 0.84), (-0.15, -0.14, 0.7), (-0.18, -0.13, 0.55), (-0.21, -0.12, 0.4), (-0.24, -0.14, 0.22), (-0.27, -0.18, 0.08)], (0.03, 0.045, 0.05, 0.058, 0.064, 0.055))):
        m.tube([V(p) for p in pts], list(rr), W5, 'mid', n=10, sub=4, **J)
    m.ell((0.21, 0.03, 0.42), (0.19, 0.17, 0.2), W5, 'mid', sub=3, **J)
    WC = V((-0.055, -0.205, 0.44)); WX, WZ = 0.125, 0.088             # the window in his belly: a wide shallow oval with a thin even rim
    wy = lambda x, z: WC.y + 0.16 * (1 - math.sqrt(max(0.05, 1 - ((x - WC.x) / 0.2) ** 2 - ((z - WC.z) / 0.19) ** 2)))
    m.ell((WC.x, WC.y + 0.16, WC.z), (0.2, 0.16, 0.19), W5, 'mid', sub=3, **J)
    ow = lambda x, z: np.sqrt(((x - WC.x) / WX) ** 2 + ((z - WC.z) / WZ) ** 2)
    m.tube([V((x, wy(x, z) + 0.004, z)) for x, z in [(WC.x + math.sin(a) * (WX + 0.013), WC.z + math.cos(a) * (WZ + 0.013)) for a in [math.tau * k / 16 for k in range(17)]]], 0.019, W5, 'mid', n=9, sub=2, **J)
    for sx, nm in ((1, 'L'), (-1, 'R')):
        s0, e0, h0 = AR[sx]
        m.tube([s0 - V((sx * 0.1, 0, -0.01)), s0.lerp(e0, 0.55) + V((0, 0, 0.02)), e0, e0.lerp(h0, 0.55), h0], [0.105, 0.088, 0.08, 0.063, 0.058], W5, None, n=12, bones=['arm' + nm, 'arm' + nm, 'fore' + nm, 'fore' + nm, 'hand' + nm], **J)
        for q, L_, r_, bn in ((e0, 0.2, 0.058, 'fore'), (e0.lerp(s0, 0.45), 0.25, 0.066, 'arm'), (e0.lerp(h0, 0.5), 0.12, 0.04, 'fore')) if sx < 0 else ((e0, 0.17, 0.06, 'fore'), (e0.lerp(h0, 0.45), 0.13, 0.042, 'fore')):      # sleeves of drip, each with its drop
            m.tube([q, q + V((0.0, 0.012, -L_ * 0.55)), q + V((sx * 0.01, 0.022, -L_ * 0.85)), q + V((sx * 0.012, 0.024, -L_))], [r_, r_ * 0.5, r_ * 0.52, r_ * 0.36], W5, bn + nm, n=8, **J)
        if sx > 0:                                                   # the free hand: big, four fat fingers that hang open, and a thumb
            m.ell(h0 + V((0.03, -0.05, 0.035)), (0.1, 0.09, 0.062), W5, 'handL', rot=(18, 0, 0), sub=3, **J)
            for i, L_ in ((-1.5, 0.92), (-0.5, 1.12), (0.5, 1.05), (1.5, 0.8)):
                k0 = h0 + V((0.035 + i * 0.052, -0.09, 0.05)); m.tube([k0, k0 + V((i * 0.026, -0.085, 0.04)) * L_, k0 + V((i * 0.045, -0.165, 0.005)) * L_, k0 + V((i * 0.05, -0.2, -0.075)) * L_, k0 + V((i * 0.05, -0.205, -0.13)) * L_], [0.038, 0.035, 0.034, 0.029, 0.016], W5, 'handL', n=9, **J)
            m.tube([h0 + V((-0.03, -0.03, 0.0)), h0 + V((-0.09, -0.085, -0.02)), h0 + V((-0.1, -0.12, -0.085))], [0.04, 0.034, 0.02], W5, 'handL', n=8, **J)
        else:                                                        # the other lies over the top edge of the sign
            m.ell(h0 + V((0, 0.035, 0.07)), (0.105, 0.085, 0.06), W5, 'handR', sub=3, **J); m.tube([h0, h0 + V((0, 0.03, 0.06))], [0.06, 0.07], W5, 'handR', **J)
    # ---- the head: a long drowned face, all brow and no chin, melting off its own cheekbones
    X_ = lambda x, y, z: V((x, y, z))
    m.ell((0, -0.09, 1.21), (0.235, 0.225, 0.235), W5, 'head', sub=3, **J)
    m.tube([X_(0, -0.13, 1.16), X_(0.0, -0.17, 1.02), X_(0.008, -0.175, 0.9), X_(0.014, -0.19, 0.805)], [0.2, 0.18, 0.165, 0.09], W5, 'head', n=14, **J)
    for sx, z in ((1, 1.3), (-1, 1.316)):                            # the brow: two heavy folds, high in the middle, sliding off the sides
        m.tube([X_(sx * 0.03, -0.268, z + 0.028), X_(sx * 0.1, -0.272, z - 0.005), X_(sx * 0.172, -0.215, z - 0.06), X_(sx * 0.215, -0.13, z - 0.14), X_(sx * 0.215, -0.1, z - 0.24)], [0.042, 0.062, 0.058, 0.05, 0.03], W5, 'head', n=10, **J)
    m.tube([X_(0.0, -0.3, 1.27), X_(0.004, -0.335, 1.19), X_(0.006, -0.335, 1.125)], [0.036, 0.036, 0.042], W5, 'head', n=8, **J)
    for sx, z in ((1, 1.07), (-1, 1.085)):                           # cheekbones, and the cheeks sliding off them past the mouth
        m.tube([X_(sx * 0.075, -0.3, z), X_(sx * 0.16, -0.25, z + 0.01), X_(sx * 0.21, -0.13, z + 0.05)], [0.036, 0.05, 0.03], W5, 'head', n=9, **J)
        m.tube([X_(sx * 0.175, -0.2, z), X_(sx * 0.19, -0.15, 0.97), X_(sx * 0.175, -0.15, 0.87), X_(sx * 0.14, -0.18, 0.77 - 0.03 * sx)], [0.042, 0.03, 0.036, 0.014], W5, 'head', n=9, **J)
    # eyes and mouth are holes, pushed straight back into him
    def pit(field, depth, y1=-0.12, side=0.0):                       # side: how far a hole that reaches round the temple is also pressed inward there
        def fn(P_, N_):
            f = field(P_[:, 0], P_[:, 2]) * sstep(-P_[:, 1], -y1 - 0.02, -y1 + 0.01); o = np.zeros_like(P_); k = sstep(np.abs(P_[:, 0]), 0.13, 0.215) * (side > 0); o[:, 1] = f * depth * (1 - 0.75 * k); o[:, 0] = -np.sign(P_[:, 0]) * f * side * k; return o
        m.sculpt_(fn)
    m.sculpt_ = lambda fn: m.sculpts.setdefault('j', []).append((fn, None))

    def eye(cx, cz, a, b_, tilt, sx):
        t = rad(tilt)

        def f(x, z):
            dx, dz = x - cx, z - cz; u, v = dx * math.cos(t) + dz * math.sin(t), -dx * math.sin(t) + dz * math.cos(t); u = np.where(u * sx > 0, u * (0.76 if sx > 0 else 0.6), u); v = v + 0.75 * np.clip(u * sx, 0, 1) - np.abs(u) * 0.2       # the outer corner drops
            return np.sqrt((u / a) ** 2 + (v / np.where(v > 0, b_ * 0.82, b_ * 1.12)) ** 2)
        return f
    EY = {1: (0.112, 1.172, 0.084, 0.094, -20, 1), -1: (-0.11, 1.2, 0.07, 0.066, 22, -1)}; E_ = {k: eye(*v) for k, v in EY.items()}
    RUNX = lambda z: 0.128 + 0.012 * np.sin((z - 0.95) * 22)         # the big one has run
    run = lambda x, z: np.exp(-((x - RUNX(z)) / (0.013 + 0.09 * np.clip(z - 1.02, 0, 1))) ** 2) * sstep(z, 0.985, 1.03) * (1 - sstep(z, 1.14, 1.17))
    MT, MB = 1.092, 0.825

    def mouth(x, z):
        t = np.clip((MT - z) / (MT - MB), 0, 1); w_ = 0.05 + 0.08 * t ** 0.85 - 0.013 * np.sin(t * 9) + 0.05 * np.exp(-((t - 0.52) / 0.2) ** 2);      # the corners are torn back into the cheeks
        cx = 0.012 * np.sin(t * 5) + 0.006; d1 = w_ - np.abs(x - cx); d2 = (MT - z); d3 = (z - MB) + 0.02 * np.sin(x * 60) * 0.5
        a = np.stack([d1, d2, d3], 1); k = 0.022; return -k * np.log(np.exp(-a / k).sum(1))        # inside > 0, corners rounded
    for sx in (1, -1):
        pit(lambda x, z, f=E_[sx], sx=sx: (1 - sstep(f(x, z), 0.72, 1.1)) * (x * sx > 0), 0.11 if sx > 0 else 0.09, -0.115, 0.07)
    pit(run, 0.022); pit(lambda x, z: sstep(mouth(x, z), -0.012, 0.012) * sstep(z, 0.79, 0.81), 0.15, -0.14, 0.03)
    pit(lambda x, z: 1 - sstep(ow(x, z), 0.72, 1.02), 0.1, -0.07)
    m.sculpt_(s_bulge(X_(0.134, -0.3, 0.975), (0.022, 0.06, 0.03), 0.02))
    for sx, k_ in ((1, 1.0), (-1, 0.8)):                              # long folds drawn down past the mouth
        for o, d in ((0.0, 0.013), (0.045, 0.01)):
            m.sculpt_(s_groove([X_(sx * (0.09 + o), -0.33, 1.1), X_(sx * (0.135 + o), -0.29, 0.99), X_(sx * (0.15 + o * 0.9), -0.27, 0.88), X_(sx * (0.135 + o * 0.6), -0.25, 0.77)], 0.012, d * k_))
    m.sculpt_(s_lumps(5.5, 0.011, seed=4)); m.sculpt_(lambda P_, N_: 0.008 * vnoise(P_ * np.array([1, 1, 0.22]), 17, 9) * sstep(P_[:, 2], 0.12, 0.3))      # slow uneven folds, so no highlight runs straight

    def armk(p):
        """0 on the body, 1 at the elbow, 2 at the wrist, more in the fingers."""
        sx = 1 if p.x > 0 else -1; s0, e0, h0 = AR[sx]
        if abs(p.x) < 0.27 or p.z < 0.38 or p.y > 0.16: return 0.0
        a = max(0, min(1, (p - s0).dot(e0 - s0) / (e0 - s0).length_squared)); q = (p - e0).dot(h0 - e0) / (h0 - e0).length_squared
        return a if q <= 0 else 1 + q
    face = lambda p: s01((-p.y - 0.12) / 0.06) * s01((p.z - 0.74) / 0.06) * s01((0.24 - abs(p.x)) / 0.05)
    win = lambda p: (1 - s01((float(ow(p.x, p.z)) - 0.86) / 0.16)) * s01((-p.y - 0.02) / 0.05) * (1.0 if p.y < 0.02 else 0.0)

    def holes(p):
        x, z = np.array([p.x]), np.array([p.z]); f = face(p); f2 = s01((-p.y - 0.085) / 0.04) * s01((0.3 - abs(p.x)) / 0.04)      # the sockets go on round the temple, so that he has eyes from the side too
        return max(f2 * max(1 - s01((float(E_[1](x, z)[0]) - 0.88) / 0.17), 1 - s01((float(E_[-1](x, z)[0]) - 0.88) / 0.17)), f * s01((float(mouth(x, z)[0]) + 0.004) / 0.012), f * 0.8 * float(run(x, z)[0]))
    DEEP, BODY, CREST = C('#0a0220'), C('#2c0d72'), C('#8f52ea')

    def paint_(p, n, c):
        k = c[0] / 0.5; h_ = s01((p.z - 0.94) / 0.12); fc = face(p); ak = armk(p); up = n.z * 0.5 + 0.5; w_ = win(p)
        cr = s01((k - 0.72) / 0.62)                                  # 0 in a fold, 1 on the back of a runnel
        q = mix(DEEP, BODY, s01(0.15 + 1.1 * cr)); q = mix(q, CREST, 0.85 * s01((cr - 0.5) / 0.5) * (0.45 + 0.55 * up)); q = mix(q, CREST, 0.35 * s01((n.z - 0.2) / 0.7))
        q = mix(q, DEEP, 0.9 * s01((0.97 - p.z) / 0.06) * s01((p.z - 0.62) / 0.16) * s01((0.23 - abs(p.x)) / 0.08) * s01((-p.y - 0.02) / 0.1))      # the shadow his own chin throws
        if p.z < 0.2:                                                # the puddle: deep, with one bright rim where it is thin
            r_ = s01((0.13 - p.z) / 0.07); q = mix(q, mix(C('#240a66'), C('#4a1aa8'), s01((n.z - 0.6) / 0.4)), 0.85 * r_); q = mix(q, C('#c596ff'), 0.9 * s01((0.026 - p.z) / 0.012) * s01((0.8 - n.z) / 0.35))
        if ak > 0.4:                                                 # arms and hands: a clear strong violet, nearly solid, lit on top
            t = s01((ak - 0.4) / 0.6); a_ = mix(mix(C('#5a1fc4'), C('#8a3df2'), s01((k - 0.7) / 0.5)), C('#c08cff'), (0.4 + 0.35 * s01((ak - 0.7) / 0.6)) * s01((n.z - 0.05) / 0.6)); q = mix(q, a_, t)
        hd = mix(C('#5c22bc'), C('#b88aff'), s01((n.z * 0.7 - n.y * 0.65) / 0.9)); q = mix(q, hd, 0.95 * h_ * s01((-n.y + 0.25) / 0.6) * s01((0.12 - p.y) / 0.2))        # a face with some light on it
        q = mix(q, PL, 0.9 * s01((p.z - 0.8 - 0.05 * s01((abs(p.x) - 0.09) / 0.08)) / 0.17) * max(s01((n.z - 0.25) / 0.45), 0.85 * s01((k - 0.96) / 0.3), 0.5 * s01((-n.y - 0.5) / 0.4)) * fc)
        co = s01((0.8 - p.z) / 0.12) * s01((p.z - 0.12) / 0.16) * (1 - s01((ak - 0.1) / 0.3)); q = mix(q, tuple(x * 0.42 for x in q), 0.8 * co * (1 - 0.7 * s01((cr - 0.55) / 0.4)))      # the thick of the trunk lets no light through, only the runs on it do
        q = tuple(x * max(0.45, min(1.3, 0.35 + 0.65 * k)) for x in q)
        if p.z > 0.94:                                               # his scalp under the mop is in shadow, whatever parts above it
            q = mix(q, C('#1d1530'), 0.95 * max(s01((p.y + 0.1) / 0.06), s01((p.z - 1.36) / 0.04)) * (1 - fc))
        if fc > 0 or (p.y < -0.085 and p.z > 1.05):                   # the soft pale lower rim of each eye, then the holes
            x, z = np.array([p.x]), np.array([p.z])
            for sx in (1, -1):
                e = float(E_[sx](x, z)[0]); q = mix(q, PL, 0.7 * s01(1 - abs(e - 1.2) / 0.22) * fc * s01((EY[sx][1] - 0.02 - p.z) / 0.05))
            q = mix(q, HOLE, holes(p))
        if w_ > 0:                                                   # inside him it is night, but for the light he drowned with
            g_ = math.exp(-(((p.x - WC.x) / 0.1) ** 2 + ((p.z - WC.z + 0.01) / 0.06) ** 2)); q = mix(q, mix(C('#07021a'), C('#5a24c0'), 0.6 * g_), w_)
        return q
    m.skinpaint = paint_
    m.alpha = {'j': lambda p, n: max(holes(p), 1.0 - 0.17 * s01((armk(p) - 1.0) / 0.5) - 0.25 * s01((armk(p) - 2.55) / 0.35) - (0.22 * s01((0.05 - p.z) / 0.02)))}
    m.rank = lambda p: 2 + armk(p) if armk(p) > 0.55 else 1.5 if p.z < 0.16 else 0       # the thin things last
    m.keepfn = lambda P_: np.array([0.12 + 0.88 * max(face(V(p)) * s01((1.36 - p[2]) / 0.05), 0.7 if p[1] < -0.09 and 0.28 < p[2] < 0.72 and abs(p[0]) < 0.33 else 0.0, 0.6 * s01((armk(V(p)) - 1.45) / 0.2), 0.3 * (1.0 if p[2] < 0.1 and p[0] ** 2 + p[1] ** 2 > 0.27 else 0.0)) for p in P_]); m.share = 0.6

    def trunk(sk):                                                   # the runnels bend with the trunk under them, and the tongue hands him over to the bucket
        P_ = sk.V; N0 = lambda n: sk.names.index(n); W = np.zeros_like(sk.W); z = P_[:, 2]; h = sstep(z, 0.1, 0.4); c_ = sstep(z, 0.5, 0.84)
        W[:, N0('body')] = 1 - h; W[:, N0('mid')] = h * (1 - c_); W[:, N0('chest')] = h * c_
        d = (LIP - V((0.12, 0.07, 0.3))); t = ((P_ - np.array([0.12, 0.07, 0.3])) @ np.array(d)) / d.length_squared; b_ = sstep(t, 0.3, 1.0) * sstep(z, 0.05, 0.14); W *= (1 - b_)[:, None]; W[:, N0('bucket')] += b_
        k = (1 - sstep(z, 0.7, 0.86)) * np.maximum(1 - sstep(np.abs(P_[:, 0]), 0.28, 0.34), sstep(P_[:, 1], 0.02, 0.1)) * sstep(z, 0.055, 0.13); k = k * (1 - (sk.W[:, N0('jaw')] + sk.W[:, N0('head')] > 0.3)); k = sk.smooth(k, 3, 0.6)
        sk.W = sk.W * (1 - k)[:, None] + W * k[:, None]

    def jaw(sk):                                                     # the bottom half of the face goes with the jaw
        P_ = sk.V; k = sstep(-P_[:, 1], 0.1, 0.2) * (1 - sstep(P_[:, 2], 1.0, 1.08)) * sstep(P_[:, 2], 0.76, 0.86) * (1 - sstep(np.abs(P_[:, 0]), 0.17, 0.24)) * 0.95
        i = sk.names.index('jaw'); sk.W = sk.W * (1 - k)[:, None]; sk.W[:, i] += k
    m.wset = [trunk, jaw]; m.fuse_tris = {'j': 4840}; m.inner = {}
    for sx, r_, o in ((1, 0.036, V((0.128, -0.238, 1.16))), (-1, 0.029, V((-0.138, -0.238, 1.195)))):      # a light a long way down each one
        n_ = V((sx * 0.7, -1, 0.02)).normalized(); pc = m.lathe([(r_ * 1.12, -r_ * 0.3), (r_ * 0.92, r_ * 0.3), (r_ * 0.55, r_ * 0.68), (0, r_ * 0.82)], VIO, 'eyes', base=o, axis=n_, n=14, mat='soul', thr=180)
        pc['vc'] = [soul((0.02, 0.42, 0.98, 1.1)[min(3, i // 14)]) for i in range(len(pc['v']))]
    # two strings of it left across the mouth, one of them given up
    Y = -0.325; SC = C('#b58af0')
    m.ctube([X_(-0.034, Y, 1.075), X_(-0.04, Y + 0.004, 0.98), X_(-0.032, Y + 0.004, 0.91), X_(-0.04, Y + 0.01, 0.835)], [0.02, 0.0085, 0.0075, 0.02], SC, 'jaw', n=6, sub=3, mat='gloss')
    m.ctube([X_(0.038, Y, 1.068), X_(0.042, Y, 1.01), X_(0.044, Y, 0.985), X_(0.044, Y, 0.968)], [0.013, 0.005, 0.0095, 0.004], SC, 'jaw', n=6, sub=2, mat='gloss')
    # ---- the light he drowned with, at the back of the window; a bone and the sponge hang in front of it, and one smooth pane of him over all
    gc = V((WC.x + 0.005, WC.y + 0.082, WC.z)); ht = lambda p: 0.8 * math.exp(-(((p.x - gc.x) / 0.045) ** 2 + ((p.z - gc.z) / 0.045) ** 2)) - 0.02
    pc = m.lathe([(0.076, -0.02), (0.062, 0.0), (0.042, 0.014), (0.02, 0.02), (0, 0.021)], VIO, 'mid', base=gc, axis=(0, -1, 0.0), n=14, mat='soul', thr=180, scale=(1, 1, 1)); pc['vc'] = [soul(ht(V(v))) for v in pc['v']]
    m.bone('float', (WC.x, WC.y + 0.045, WC.z), 'mid'); m.plank((WC.x + 0.052, WC.y + 0.035, WC.z - 0.026), (0.08, 0.034, 0.052), C('#ffd83c'), 'float', rot=(10, 20, 14), bevel=0.012, mat='cloth')
    a, b_ = V((WC.x - 0.075, WC.y + 0.04, WC.z - 0.02)), V((WC.x + 0.035, WC.y + 0.036, WC.z + 0.036)); BNE = C('#f4ead0'); m.ctube([a, a.lerp(b_, 0.5), b_], [0.02, 0.015, 0.02], BNE, 'float', n=6, sub=1, mat='cloth'); q = (b_ - a).normalized().cross(V((0, 1, 0)))
    for e in (a, b_):
        for s_ in (1, -1):
            m.ball(e + q * s_ * 0.018, 0.023, BNE, 'float', mat='cloth', sub=1)
    pane = m.lathe([(WZ + 0.006, -0.014), (0.076, 0.004), (0.05, 0.016), (0, 0.022)], C('#a06cf5'), 'mid', base=V((WC.x, WC.y + 0.016, WC.z)), axis=(0, -1, 0.02), n=20, mat='jelly', thr=180, scale=(1, 1, 1)); pane['v'] = [V((WC.x + (v[0] - WC.x) * WX / WZ, v[1] + 0.02 * ((v[0] - WC.x) / WZ) ** 2, v[2])) for v in pane['v']]; pane['va'] = [0.03] * len(pane['v'])
    # ---- the grip on the sign: three fat fingers and a little one over its face, a thumb behind, and one of them has run
    h0 = AR[-1][2]; m.bone('sign', h0 + V((0, -0.045, 0.0)), 'handR'); K_, M_ = C('#3c1290'), C('#8238ec')
    for i, (x, L_, r_) in enumerate(((-0.098, 0.95, 0.034), (-0.031, 1.15, 0.037), (0.038, 1.05, 0.036), (0.1, 0.72, 0.03))):
        k0 = h0 + V((x * 0.82, 0.0, 0.085)); m.ctube([k0, k0 + V((x * 0.16, -0.062, 0.018)), k0 + V((x * 0.2, -0.108, -0.045 * L_)), k0 + V((x * 0.22, -0.112, -0.1 * L_)), k0 + V((x * 0.22, -0.112, -0.135 * L_))], [r_, r_ * 1.12, r_ * 0.94, r_ * 0.98, r_ * 0.6], [M_, K_, M_, light(M_, 0.18), light(M_, 0.3)], bones=['handR', 'sign', 'sign', 'sign', 'sign'], n=8, sub=2, mat='jelly', alpha=0.94)
    k0 = h0 + V((0.06, 0.05, 0.06)); m.ctube([k0, k0 + V((0.055, 0.045, 0.0)), k0 + V((0.045, 0.04, -0.07)), k0 + V((0.04, 0.035, -0.1))], [0.036, 0.037, 0.033, 0.02], [M_, K_, M_, M_], bones=['handR', 'sign', 'sign', 'sign'], n=7, sub=2, mat='jelly', alpha=0.94)
    k0 = h0 + V((-0.118, -0.108, -0.03)); m.ctube([k0, k0 + V((0.002, -0.004, -0.07)), k0 + V((-0.002, 0.006, -0.15)), k0 + V((0.0, 0.016, -0.215)), k0 + V((0.0, 0.02, -0.24))], [0.02, 0.0105, 0.0095, 0.019, 0.009], light(M_, 0.12), 'sign', n=7, sub=2, mat='jelly', alpha=0.94)
    # ---- the mop, worn as hair: strands from a clamp on the crown, wet, parted over his face and swept back off both cheeks
    m.bone('wig', (0, -0.06, 1.42), 'head'); cr = V((0, -0.05, 1.45)); WET = C('#7a45c8')
    m.plank(cr + V((0, 0, 0.03)), (0.24, 0.07, 0.055), C('#b8322a'), 'wig', rot=(0, 5, 0), bevel=0.012, mat='paint_worn')
    m.cone(cr + V((0, 0, 0.04)), cr + V((0.03, 0.05, 0.2)), 0.026, 0.024, C('#a87848'), 'wig', n=7, mat='paint_worn'); m.cone(cr + V((0.03, 0.05, 0.19)), cr + V((0.05, 0.05, 0.235)), 0.022, 0.004, C('#d8b080'), 'wig', n=5, mat='paint_worn')
    NS = 16                                                           # sixteen, and one more laid down the middle of the back over the parting
    for k in range(NS + 1):
        a = math.tau * (k + 0.3 * rnd.random()) / NS if k < NS else math.pi / 2; ca, sa = math.cos(a), math.sin(a); ck = s01((0.5 - sa) / 0.45); fg_ = sa < 0 and -0.42 < ca < 0.62        # ck: how far round toward the cheek
        L = 0.02 + 0.05 * rnd.random() if fg_ else 0.32 + 0.14 * rnd.random() + 0.14 * max(0, sa) - 0.2 * ck; dz = 0.045 if fg_ else 0.12 - 0.02 * ck; bk = 0 if fg_ else 0.17 * ck
        o = cr + V((ca * 0.09, sa * 0.025, 0.02)); w1 = cr + V((ca * 0.215, sa * 0.21 + bk * 0.25, -0.03 + 0.03 * rnd.random())); w2 = cr + V((ca * 0.3 + 0.03 * rnd.uniform(-1, 1), sa * 0.295 + bk * 0.8, -dz - L * 0.4)); w3 = cr + V((ca * 0.315 + 0.05 * rnd.uniform(-1, 1), sa * 0.32 + 0.04 + bk * 1.35, -dz - L))
        q = rnd.uniform(0.7, 1.14); th = rnd.uniform(0.85, 1.65) if k < NS else 1.9; c1 = tuple(x * q for x in MOP); c2 = mix(c1, MOPD, 0.45); tw = V((-sa, ca, 0)) * rnd.uniform(-0.035, 0.035)
        # one rope of it, twisting as it hangs, and near the bottom it comes apart into two or three wet points of different lengths
        sp = w2.lerp(w3, 0.25) + tw * 0.6; m.ctube([o, w1, w2 + tw * 0.4, sp], [0.031 * th, 0.042 * th, 0.039 * th, 0.027 * th], [dark(c1, 0.75), c1, c2, mix(c2, WET, 0.35)], 'wig', n=4, sub=2, mat='cloth', caps=False, twist=rnd.uniform(-1.2, 1.2))
        nt = 2 if fg_ or th < 0.95 else 3
        for j in range(nt):
            u_ = j - (nt - 1) / 2; sdw = V((-sa, ca, 0)) * u_; e_ = w3 + sdw * rnd.uniform(0.05, 0.085) + V((ca * 0.012 * u_, 0, -rnd.uniform(-0.03, 0.055)))
            b_ = w2 + tw * 0.4 + sdw * 0.026 * th; m.ctube([b_, sp.lerp(e_, 0.4) + sdw * 0.012, e_], [0.026 * th, 0.022 * th, 0.004], [c2, mix(c2, WET, 0.45), mix(MOPD, WET, 0.85)], 'wig', n=3, sub=1, mat='cloth', caps=False)
    # ---- the bucket: on its side, mouth to the front, wringer, two castors in the air
    prof = [(0, 0), (0.2, 0), (0.212, 0.016), (0.262, 0.4), (0.285, 0.402), (0.29, 0.44), (0.262, 0.442), (0.245, 0.4), (0.19, 0.05), (0, 0.05)]
    pc = m.lathe(prof, BKT, 'bucket', base=bc, axis=ax, n=16, mat='paint_worn', thr=40)
    m.lathe([(0.222, 0.1), (0.24, 0.105), (0.252, 0.19), (0.236, 0.195)], C('#2a2430'), 'bucket', base=bc, axis=ax, n=16, mat='paint_worn', thr=40)
    m.ctube([bc + ax * 0.4 + sd * 0.29, bc + ax * 0.5 + sd * 0.27 + up_ * 0.2, bc + ax * 0.52 + up_ * 0.33, bc + ax * 0.5 - sd * 0.27 + up_ * 0.2, bc + ax * 0.4 - sd * 0.29], 0.014, STLD, 'bucket', n=5, sub=3, mat='paint_worn')
    m.cone(bc + ax * 0.52 + up_ * 0.325 - sd * 0.08, bc + ax * 0.52 + up_ * 0.325 + sd * 0.08, 0.026, 0.026, RED2, 'bucket', n=7, mat='paint_worn')
    for sg in (-1, 1):
        p = bc - ax * 0.02 + sd * 0.13 * sg + up_ * 0.1; m.cone(p, p - ax * 0.06, 0.02, 0.02, STLD, 'bucket', n=5, mat='paint_worn'); nm = 'cast' + ('L' if sg > 0 else 'R'); m.bone(nm, p - ax * 0.1, 'bucket')
        m.lathe([(0, -0.02), (0.05, -0.02), (0.056, 0.0), (0.05, 0.02), (0, 0.02)], C('#2c2a30'), nm, base=p - ax * 0.1, axis=sd, n=10, mat='paint_worn', thr=40); m.lathe([(0.02, -0.026), (0.02, 0.026), (0, 0.027)], STL, nm, base=p - ax * 0.1, axis=sd, n=6, mat='paint_worn', thr=40)
    # ---- WET FLOOR
    so = h0 + V((0, -0.045, 0.0))
    for sg in (-1, 1):
        R_ = Euler((rad(sg * 9), 0, 0)).to_matrix(); F = Fr(so, R_.to_4x4())
        m.fin([F.p(x, 0, z) for x, z in ((-0.13, 0.05), (0.13, 0.05), (0.15, 0.02), (0.2, -0.62), (0.13, -0.66), (0.1, -0.6), (-0.1, -0.6), (-0.13, -0.66), (-0.2, -0.62), (-0.15, 0.02))][::-1], 0.022, SGN, 'sign', mat='paint_worn')
        ys = 0.016 * sg
        if sg < 0 or True:
            tri = [(0, -0.07), (-0.13, -0.31), (0.13, -0.31)]; m.fin([F.p(x, ys, z) for x, z in tri], 0.012, C('#c4201c'), 'sign', mat='paint_worn'); m.fin([F.p(x * 0.7, ys * 1.35, -0.225 + (z + 0.23) * 0.7) for x, z in tri], 0.012, CREAM, 'sign', mat='paint_worn')
            K = C('#1a1820'); m.fin([F.p(x, ys * 1.75, z) for x, z in ((-0.014, -0.17), (0.014, -0.17), (0.009, -0.245), (-0.009, -0.245))], 0.01, K, 'sign', mat='paint_worn'); m.cone(F.p(0, ys * 1.4, -0.267), F.p(0, ys * 2.3, -0.267), 0.015, 0.012, K, 'sign', mat='paint_worn', n=6)
            # the little man, falling, with bones
            for a, b_, w in (((-0.05, -0.4), (0.03, -0.46), 0.022), ((0.03, -0.46), (0.11, -0.42), 0.018), ((0.03, -0.46), (0.1, -0.52), 0.018), ((-0.03, -0.41), (0.03, -0.37), 0.014), ((-0.03, -0.42), (-0.1, -0.5), 0.014)):
                m.cone(F.p(a[0], ys, a[1]), F.p(b_[0], ys, b_[1]), w * 0.8, w * 0.6, K, 'sign', n=4, mat='paint_worn')
            m.cone(F.p(-0.09, ys * 0.5, -0.375), F.p(-0.09, ys * 1.6, -0.375), 0.032, 0.026, K, 'sign', mat='paint_worn', n=8)
    # ---- moves
    m.spring('wig', (0, 0.05, 1.05), f=2.2, damp=0.3, limit=30, gain=0.8)
    sway = lambda t, k=1.0: {'mid': P(rot=(3 * sn(t * 2, 0.1) * k, 5 * sn(t) * k, 0)), 'chest': P(rot=(-3 * sn(t * 2) * k, -4 * sn(t, 0.12) * k, 4 * sn(t) * k)), 'float': P(loc=(0.01 * sn(t), 0, 0.014 * sn(t, 0.3)), rot=(8 * sn(t), 10 * sn(t, 0.2), 12 * sn(t, 0.4)))}
    m.clip('idle', 2.8, lambda t: merge(sway(t), {'body': P(s=(1 + 0.025 * sn(t * 2), 1 + 0.025 * sn(t * 2), 1 - 0.03 * sn(t * 2))), 'head': P(rot=(3 * sn(t * 2, 0.2), 8 * sn(t, 0.2), 10 * sn(t, 0.1))), 'jaw': P(s=(1, 1, 1 + 0.12 * sn(t * 2, 0.2) + 0.3 * bump(t, 0.5, 0.62, 0.8))),
        'armL': P(rot=(4 * sn(t * 2), 6 * sn(t, 0.1), 0)), 'foreL': P(rot=(-8 * sn(t * 2, 0.2), 0, 0)), 'handL': P(rot=(16 * sn(t * 2, 0.35), 0, 10 * sn(t))), 'armR': P(rot=(3 * sn(t * 2, 0.4), 0, 0)), 'sign': P(rot=(-4 * sn(t * 2, 0.5), 4 * sn(t, 0.2), 0)), 'eyes': P(s=1 + 0.3 * bump(t, 0.5, 0.62, 0.8))}), True)

    def move(t):            # it goes like a wave: the edge runs out, the body falls after it, the free hand reaching, and the bucket is dragged along behind in jerks
        a = sn(t); g_ = math.cos(math.tau * t); sw = sn(t, 0.15); u = (t + 0.25) % 1.0
        drag = 0.13 * (u / 0.7) if u < 0.7 else 0.13 * (1 - ((u - 0.7) / 0.3) ** 0.6)             # left behind... and snatched up
        jolt = bump(u, 0.68, 0.8, 1.0); m1, c1 = 9 + 6 * g_, 7 + 5 * sn(t, 0.12)
        p = {'body': P(loc=(0.02 * sw, -0.06 * a, 0), rot=(0, 0, 4 * sw), s=(1 - 0.05 * a, 1 + 0.1 * a, 1 - 0.05 * a)), 'mid': P(rot=(m1, 6 * sw, 5 * sn(t, 0.08))), 'chest': P(rot=(c1, -5 * sw, 7 * sn(t, 0.1))), 'head': P(rot=(4 - 0.95 * (m1 + c1) - 6 * sn(t, 0.2), 0, -9 * sn(t, 0.2))), 'jaw': P(s=(1, 1, 1.12 + 0.18 * a)),
             'armL': P(rot=(0, -8 - 8 * a, -28 + 14 * a)), 'foreL': P(rot=(-10 - 12 * sn(t, 0.12), 0, -6)), 'handL': P(rot=(12 + 24 * sn(t, 0.25), 0, 0)), 'armR': P(rot=(-10 - 8 * sn(t, 0.08), 0, -6 * a)), 'sign': P(rot=(2 + 12 * sn(t, 0.2), 6 * sw, 0)), 'float': P(loc=(0.012 * a, 0, 0.02 * sn(t, 0.3)), rot=(14 * a, 14 * sn(t, 0.2), 0)),
             'bucket': P(loc=(0.012 * math.sin(math.tau * 3 * t) * (1 - jolt), drag, 0.022 * jolt), rot=(-7 * jolt + 2 * math.sin(math.tau * 5 * t), 5 * math.sin(math.tau * 2 * t), 6 * sn(t, 0.2))), 'castL': P(rot=(-360 * t, 0, 0)), 'castR': P(rot=(-720 * t, 0, 0)), 'wig': P(rot=(-9 + 4 * sn(t, 0.3), 0, 0))}
        for i in range(RIM):
            an = math.tau * (i + 0.5) / RIM - math.pi / 2; w = sn(t, 0.5 + 0.5 * math.sin(an) * 0.9); p['rim%d' % i] = P(loc=(math.cos(an) * 0.075 * w, math.sin(an) * 0.09 * w, 0.03 * max(0, w)), s=(1, 1, 1 + 0.55 * w))
        return p
    m.clip('move', 0.7, move, True)

    def attack(t):          # up goes the sign, both eyes on you, and down flat
        p = seq(t, [(0, {}), (0.13, {'body': T(0, 0.04, 0), 'mid': R(-4, 0, 5), 'chest': R(-4, 0, 6), 'head': R(-4, 0, -10), 'jaw': P(s=(1.05, 1, 1.3)), 'armR': R(-14, 0, -52), 'foreR': R(0, 0, -18), 'sign': R(-8, 0, 0), 'armL': R(-10, -4, 0)}, 'o'), (0.3, {'body': T(0, 0.08, 0, 0, 0, 0, (0.92, 0.92, 1.08)), 'mid': R(-12, 0, 10), 'chest': R(-14, 0, 22), 'head': R(-8, 0, -26), 'jaw': P(s=(1.15, 1, 1.9)), 'eyes': P(s=1.35), 'armR': R(-128, 20, -44), 'foreR': R(-24, 0, 0), 'sign': R(-40, 0, 0), 'armL': R(-30, -10, 0)}, 'o'),
                    (0.44, {'body': T(0, -0.16, 0, 0, 0, 0, (1.12, 1.12, 0.86)), 'mid': R(20, 0, -8), 'chest': R(24, 0, -20), 'head': R(-26, 0, 22), 'jaw': P(s=(1.1, 1, 0.7)), 'armR': R(-20, 0, 8), 'foreR': R(6, 0, 0), 'sign': R(-62, 0, 0), 'armL': R(20, 0, 0), 'bucket': T(0, -0.05, 0.03, -6, 0, 0)}, 'I'),
                    (0.6, {'body': T(0, -0.12, 0, 0, 0, 0, (1.04, 1.04, 0.96)), 'mid': R(14, 0, -6), 'chest': R(16, 0, -14), 'head': R(-16, 0, 14), 'jaw': P(s=(1, 1, 1.5)), 'armR': R(-24, 0, 6), 'sign': R(-46, 0, 0)}, 'o'), (1, {})])
        return p
    m.clip('attack', 0.66, attack, False)
    m.clip('hit', 0.36, lambda t: seq(t, [(0, {}), (0.22, {'body': T(0, 0.06, 0, 0, 0, 0, (1.08, 1.08, 0.9)), 'mid': R(-16, 8, 0), 'chest': R(-16, 0, -14), 'head': R(-18, -20, 0), 'jaw': P(s=(0.8, 1, 1.7)), 'eyes': P(s=0.6), 'armL': R(-40, -20, 0), 'handL': R(-50, 0, 0), 'armR': R(-26, 16, 0), 'sign': R(40, 0, 0), 'bucket': T(0, 0.05, 0.02, 8, 0, 0)}, 'o'), (1, {})]), False)

    def death(t):           # stretches, says something about liability, and goes down its own drain, sign and all
        up = bump(t, 0.0, 0.18, 0.36); a_ = seg(t, 0.24, 0.56); w = math.sin((t - 0.56) * 28) * max(0, 1 - t) * (0.4 if t > 0.56 else 0); q = 1 + 0.3 * a_ + 0.05 * w
        p = {'body': P(s=(q * (1 - 0.15 * up), q * (1 - 0.15 * up), max(0.09, 1 + 0.22 * up - 0.91 * a_ + 0.03 * w))), 'jaw': P(s=(1, 1, 1 + 1.4 * up)), 'chest': R(-14 * up), 'head': R(-20 * up, 10 * a_, 0), 'armL': R(-60 * up, -20 * up - 20 * a_, 0), 'armR': R(-26 * up, 14 * up, -58 * up),
             'bucket': T(0, 0, 0.03 * bump(t, 0.5, 0.58, 0.68), 0, 14 * math.sin(t * 24) * bump(t, 0.4, 0.55, 0.95), 0), 'castL': R(-900 * a_), 'castR': R(-700 * a_)}
        return p
    m.clip('death', 1.25, death, False)
