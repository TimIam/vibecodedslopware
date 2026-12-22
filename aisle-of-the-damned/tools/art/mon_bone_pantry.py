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
from monlib import *
from monlib_d import *
from monlib_d import _eul, _sm, fk
from mon_bosses_c import chain2

rad = math.radians
X = Vector((1, 0, 0)); Y = Vector((0, 1, 0)); Z = Vector((0, 0, 1))
BO, PW, FE, PA, CL, SK = 'srfw_bone', 'srfw_paint_worn', 'srfw_iron', 'srfw_paper', 'srfw_cloth', 'srfw_skin'
SURF.setdefault(SK, (0.5, None, 0.3, 0.5, 0.0))


# ------------------------------------------------------------------ helpers

def nz(p, f=1.0, s=0.0):
    return noise.noise(Vector((p.x * f + s, p.y * f - s * 1.3, p.z * f + s * 0.7)))


def skin(m, parts, tris, voxel, disp=None, colf=None, mat=SK, ws=3, sm=6):
    """Sculpted flesh or bone. parts() adds organic pieces with fuse='x'; they are melted into one skin, pushed in and out
    by disp(p, n) metres while it is still dense, cut down to tris and painted by colf(p, n, base colour). Returns
    (piece, BVH), the BVH to lay seams, twine and stamps on."""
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
    cols, wts, nrm = [], [], []
    for p in v:
        _, _, i, _ = near.find_nearest(p); pc = ps[own[i]]; wts.append({pc['bone']: 1.0})
        q, _, i, _ = dense.find_nearest(p); a = Vector((0, 0, 0))
        for k in hf[i]:
            a += hn[k] / ((hv[k] - q).length + 1e-5)
        a = a.normalized() if a.length > 1e-9 else Z.copy(); nrm.append(a)
        cols.append(list(colf(p, a, pc['col'])) if colf else list(pc['col']))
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
    pc = push(m, v, f, ps[0]['col'], ps[0]['bone'], mat, 180, w=wts); pc['vc'] = cols; pc['vn'] = nrm
    return pc, dense


def tin(m, c, ax, r, h, lab, bone, n=12, band=None, steel=C('#b9bec2'), x=(1, 0, 0), lid=True, sq=1.0):
    """A tin with its label on: c is the middle of its bottom, ax points at the lid."""
    dk = dark(steel, 0.55)
    prof = [(0, 0.03 * r), (r * 0.86, 0.03 * r), (r, 0), (r, 0.07 * h), (r * 0.94, 0.1 * h), (r * 0.94, 0.34 * h), (r * 0.94, 0.62 * h), (r * 0.94, 0.89 * h), (r, 0.92 * h), (r, h)]
    cols = [dk, steel, steel, steel, lab, band or lab, lab, steel, steel]
    if lid:
        prof += [(r * 0.86, h), (r * 0.84, h - 0.09 * r), (r * 0.55, h - 0.09 * r), (r * 0.5, h - 0.05 * r), (0, h - 0.05 * r)]; cols += [steel, dk, steel, dk, steel]
    return rings(m, c, ax, prof, cols, steel, bone, n=n, mat=PW, x=x, sq=sq, thr=35, cap=False)


def ringpull(m, f, s, bone, col=C('#c9ced2')):
    """Lies in the plane of f, facing local -y, its rivet at the origin."""
    m.torus(f.p(0, -0.05 * s, 0.17 * s), 0.13 * s, 0.032 * s, col, bone, rot=f.r((80, 0, 0)), n=10, m=4, mat=FE)
    rbox(m, f.p(0, -0.025 * s, 0), (0.12 * s, 0.05 * s, 0.14 * s), col, bone, rot=f.R, bevel=0.012 * s, mat=FE)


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
    q = fs[0]; nn = (vs[q[1]] - vs[q[0]]).cross(vs[q[2]] - vs[q[0]])
    if nn.dot(vs[fs[1][0]] - vs[q[0]]) > 0:                                 # the thickness side must be behind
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


def grip(m, f, s, r, bone, col, side=1):
    """A bony fist closed round a bar along f's z: four fingers, a thumb, the back of the hand at +y."""
    rbox(m, f.p(0, (r + 0.05) * s, 0), (0.17 * s, 0.13 * s, 0.4 * s), col, bone, rot=f.R, bevel=0.045 * s, mat=BO)
    for k in range(4):
        z = (-0.15 + 0.1 * k) * s; R_ = r + 0.045 * s
        pts = [f.p(side * R_ * math.cos(a), R_ * math.sin(a), z) for a in (rad(80), rad(10), rad(-60), rad(-130), rad(-190))]
        m.tube(pts, [0.055 * s, 0.05 * s, 0.047 * s, 0.043 * s, 0.03 * s], col, bone, fuse=None, mat=BO, n=5, sub=1)
        m.ball(pts[1], 0.062 * s, col, bone, mat=BO, sub=1)
    m.tube([f.p(-side * r * 0.6, r + 0.06 * s, 0.16 * s), f.p(-side * (r + 0.05 * s), 0, 0.22 * s), f.p(-side * 0.02, -(r + 0.05 * s), 0.24 * s)], [0.055 * s, 0.05 * s, 0.035 * s], col, bone, fuse=None, mat=BO, n=5, sub=2)


def steps(m, stride, lift, duty=0.55, tilt=18):
    """Feet of the walk: planted for `duty` of the cycle, then swung through. Left and right half a cycle apart."""
    def foot(ph):
        def mv(c, t):
            if c != 'move':
                return None
            u = (t + ph) % 1.0
            if u < duty:
                return V((0, -stride + 2 * stride * u / duty, 0)), (0, 0, 0)
            k = (u - duty) / (1 - duty); return V((0, stride - 2 * stride * ease(k), lift * math.sin(math.pi * k))), (-tilt * math.sin(math.pi * k) * (1 - 2 * k), 0, 0)
        return mv
    for k_, q in m.d['post']:
        q['move'] = foot(0.0 if q['a'].endswith('L') else 0.5)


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
    BN = C('#e6d6ac'); BNL = C('#f8edcb'); BND = C('#8a6f4c'); STL = C('#b9c0c4'); STLD = C('#6f777e'); IRON = C('#4a4d56'); INK = C('#1d1a22')
    RED = C('#c8281f'); REDD = C('#7e1a1c'); CREAM = C('#f0e4c4'); YEL = C('#f0b41c'); GRN = C('#4d9a3e'); TEAL = C('#2a8f98'); ORG = C('#e8741c'); PURP = C('#7a4a9c'); SOCK = C('#15121c')
    SOUL = C('#3fd8ff'); HOT = C('#ff4a26')
    d_style(m, {'matte': BO, 'satin': FE}, low=0.35, ao=0.42)
    m.shrink = 1.5
    rnd = random.Random(4)

    # ---- bones
    SH = {1: V((0.96, 0.0, 2.62)), -1: V((-0.96, 0.0, 2.62))}; EL = {1: V((1.52, 0.18, 2.0)), -1: V((-1.56, 0.26, 2.0))}; HA = {1: V((1.36, -0.72, 1.72)), -1: V((-1.44, -0.62, 1.78))}
    HF = Fr((0, -0.42, 3.12), (-15, 0, 0)); TF = Fr((0, 0.12, 1.74), (5, 0, 0)); MF = Fr(HA[-1], (14, -13, 6)); SF = Fr((1.36, -1.04, 1.66), (-5, 0, 16))
    m.bone('body', (0, 0.12, 1.5)); m.bone('chest', (0, 0.12, 1.86), 'body'); m.bone('heart', TF.p(-0.16, -0.12, 0.74), 'chest'); m.bone('back', (0, 0.66, 2.5), 'chest')
    m.bone('head', (0, -0.02, 2.86), 'chest'); m.bone('jaw', HF.p(0, -0.05, -0.18), 'head'); m.bone('eyes', HF.p(0, -0.36, 0.0), 'head'); m.bone('lid', HF.p(0, 0.45, 0.74), 'head')
    m.bone('fl0', HF.p(0, 0, 0.62), 'head'); m.bone('fl1', HF.p(0, 0, 0.62), 'head')
    for s, L in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + L, SH[s], 'chest'); m.bone('fore' + L, EL[s], 'arm' + L); m.bone('hand' + L, HA[s], 'fore' + L)
        m.bone('leg' + L, (0.3 * s, 0.12, 1.46), 'body'); m.bone('shin' + L, (0.5 * s, -0.12, 0.9), 'leg' + L); m.bone('foot' + L, (0.54 * s, 0.1, 0.3), 'shin' + L)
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
        return mix(mix(mix(BND, BN, 0.55 + 0.6 * nz(p, 3.4, 5) + 0.2), BNL, max(0, n.z) * 0.4), SOCK, min(1, k * 1.15))
    skin(m, skull, 2100, 0.021, carve, bonecol, BO)
    for s in (1, -1):
        m.ball(eye[s] + HF.d(0, 0.05, 0), (0.088, 0.07, 0.088), SOUL, 'eyes', mat='glow', sub=2)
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
    grid(m, lambda i, j, o: hp(math.tau * i / NH, prof[j][1] + (jag[i] if j == 7 else 0), prof[j][0] + o + (0.05 * (i % 2) if j == 7 else 0)), NH, 7, STL, 'head', PW, 0.03, wrap=True,
         colf=lambda i, j: YEL if 2 <= j <= 4 else STL, inner=STLD)
    bend = lambda R_, f: (lambda v: Vector((math.sin(v.x / R_) * (R_ - v.y), -math.cos(v.x / R_) * (R_ - v.y), v.z)))
    txt(m, Fr(HF.p(0, 0.03, H0 + 0.13), HF.R), 'BRAINS', 0.19, REDD, 'head', mat=PW, th=0.036, w=0.86, gap=0.35, lift=0.012, fn=bend(0.475, HF))
    rings(m, HF.p(0, 0.03, H0 + 0.3), HF.d(0, 0, 1), [(0.44, 0), (0.0, 0.03)], None, SOCK, 'head', n=12, mat=PW)
    for k, (b, x, y, r, h_, lean) in enumerate((('fl0', 0, 0, 0.25, 0.86, 0.0), ('fl1', 0.2, -0.1, 0.15, 0.56, 0.25), ('fl1', -0.2, -0.06, 0.16, 0.62, -0.22), ('fl1', 0.02, 0.22, 0.15, 0.7, 0.05), ('fl0', -0.04, -0.24, 0.12, 0.44, -0.08))):
        o = HF.p(x, y + 0.03, H0 + 0.3)
        m.tube([o, o + V((lean * 0.2, 0.0, h_ * 0.3)), o + V((lean * 0.5 + 0.05, 0.03, h_ * 0.62)), o + V((lean * 0.4 - 0.04, 0.05, h_))], [r * 0.8, r, r * 0.55, 0.01], SOUL, b, fuse=None, mat='glow', n=7, sub=2)
    LF = Fr(HF.p(0, 0.5, 0.74), HF.r((-14, 5, 0))); nl = 26                # the lid, bent up on its last bit of tin
    plate(m, LF, [((0.5 + (0.045 if i % 2 else 0.0)) * math.sin(math.tau * i / nl), 0.5 - (0.5 + (0.045 if i % 2 else 0.0)) * math.cos(math.tau * i / nl)) for i in range(nl)], 0.04, STL, 'lid', 0.012, mat=FE, col2=STLD)
    for r in (0.4, 0.27):
        m.torus(LF.p(0, -0.045, 0.5), r, 0.017, STL if r > 0.3 else STLD, 'lid', rot=LF.r((90, 0, 0)), n=20, m=3, mat=FE)
    ringpull(m, Fr(LF.p(0, -0.05, 0.62), LF.R), 1.2, 'lid')

    # ---- the cuirass: WHOLE KNIGHT, in brine. Something got out, or is still getting out
    NT, HT = 32, 1.1; rows = [0, 0.05, 0.09, 0.2, 0.33, 0.46, 0.58, 0.68, 0.78, 0.88, 0.98, 1.05, 1.1]
    rad_ = lambda j: 0.70 + (0.035 if j in (0, 1, 11, 12) else 0.012 if j in (7, 9) else 0)
    HC, HW, HH = rad(-14), rad(44), 0.235
    hole = lambda a, z: ((math.atan2(math.sin(a - HC), math.cos(a - HC))) / HW) ** 2 + ((z - 0.755) / HH) ** 2
    tp = lambda a, z, r: TF.p(r * math.sin(a), -0.84 * r * math.cos(a), z)
    grid(m, lambda i, j, o: tp(math.tau * i / NT, rows[j], rad_(j) + o), NT, 12, STL, 'chest', PW, 0.045, wrap=True, inner=C('#3c4048'), keep=lambda i, j: hole(math.tau * (i + 0.5) / NT, (rows[j] + rows[j + 1]) / 2) > 1,
         colf=lambda i, j: (CREAM if j == 2 or j == 6 else RED) if 2 <= j <= 6 else (RED if 7 <= j <= 9 and abs(math.atan2(math.sin(math.tau * (i + 0.5) / NT), math.cos(math.tau * (i + 0.5) / NT))) > rad(80) else STL))
    tb = lambda v: Vector((math.sin(v.x / 0.7) * (0.7 - v.y), -0.84 * math.cos(v.x / 0.7) * (0.7 - v.y), v.z))
    txt(m, Fr(TF.p(0, 0, 0.225), TF.R), 'KNIGHT', 0.235, CREAM, 'chest', mat=PW, th=0.046, w=1.15, lift=0.014, fn=tb)
    txt(m, Fr(TF.p(0, 0, 0.108), TF.R), 'WHOLE, IN BRINE', 0.075, REDD, 'chest', mat=PW, th=0.016, w=0.95, lift=0.014, fn=tb)
    bk = Fr(TF.p(0, 0, 0), TF.r((0, 0, 180))); txt(m, Fr(bk.p(0, 0, 0.73), bk.R), 'BEST BEFORE', 0.1, CREAM, 'chest', mat=PW, th=0.02, w=0.66, lift=0.016, fn=tb); txt(m, Fr(bk.p(0, 0, 0.28), bk.R), 'NEVER', 0.2, CREAM, 'chest', mat=PW, th=0.036, w=0.62, lift=0.016, fn=tb)
    rings(m, TF.p(0, 0, 1.06), TF.d(0, 0, 1), [(0.7, 0), (0.68, 0.03), (0.4, 0.02), (0.36, 0.07), (0.2, 0.07)], [STLD, STL, STLD, STL], STL, 'chest', n=22, mat=FE, sq=0.84)
    for k in range(15):                                                    # torn tin, bent outwards
        q = math.tau * k / 15; a = HC + HW * math.cos(q); z = 0.755 + HH * math.sin(q); q1 = math.tau * (k - 0.52) / 15; q2 = math.tau * (k + 0.52) / 15; L = 0.24 + 0.1 * (k % 3)
        e = lambda w, r, g=1.0: tp(HC + HW * g * math.cos(w), 0.755 + HH * g * math.sin(w), r)
        m.fin([e(q1, 0.70, 1.02), e(q2, 0.70, 1.02), e(q, 0.70 + L * 0.8, 1.0 + L * 0.9)], 0.022, light(STL, 0.25), 'chest', mat=FE)
    m.ball(TF.p(-0.14, -0.14, 0.74), (0.2, 0.16, 0.22), SOUL, 'heart', mat='glow', sub=2)
    for k in range(3):                                                    # his ribs, and what burns behind them
        z = 0.58 + 0.15 * k
        m.tube([TF.p(0.62 * math.sin(rad(a)), -0.5 * math.cos(rad(a)), z - 0.04 * math.cos(rad(a))) for a in (-75, -45, -14, 14, 42)], [0.04, 0.052, 0.056, 0.052, 0.04], BN, 'chest', fuse=None, mat=BO, n=6, sub=2)

    # ---- spine, pelvis, a belt of shelf edge with the prices still on
    for k in range(4):
        rings(m, V((0, 0.16, 1.44 + 0.115 * k)), Z, [(0.09, -0.05), (0.15, -0.02), (0.15, 0.03), (0.09, 0.06)], None, BN, 'body', n=8, mat=BO)
    for s in (1, -1):
        m.tube([(0.03 * s, 0.24, 1.5), (0.26 * s, 0.26, 1.64), (0.4 * s, 0.06, 1.56), (0.27 * s, -0.12, 1.38), (0, -0.16, 1.34)], [0.09, 0.1, 0.1, 0.09, 0.08], BN, 'body', fuse=None, mat=BO, n=7, sub=3)
    rings(m, (0, 0.1, 1.6), Z, [(0.6, 0), (0.66, 0.02), (0.66, 0.13), (0.6, 0.15)], [IRON, RED, IRON], RED, 'body', n=20, mat=PW, sq=0.8, cap=False)
    for k, a in enumerate((-58, -30, 0, 30, 58, 105, 150, 180, 210, 255)):
        q = rad(a); o = V((0.665 * math.sin(q), 0.1 - 0.535 * math.cos(q), 1.62)); f = Fr(o, (-7, 0, a)); b = 'tas%d' % k; m.bone(b, o, 'body')
        L = (0.52, 0.6, 0.68, 0.6, 0.52, 0.56, 0.6, 0.64, 0.6, 0.56)[k]; w = 0.15
        plate(m, f, [(-w, 0), (-w, -L * 0.86), (-w * 0.5, -L), (w * 0.5, -L), (w, -L * 0.86), (w, 0)], 0.045, (STL, CREAM)[k % 2], b, 0.014, mat=PW)
        plate(m, Fr(f.p(0, -0.045, -L * 0.5), f.R), [(-0.115, -0.09), (0.115, -0.09), (0.115, 0.09), (-0.115, 0.09)], 0.016, YEL if k % 3 == 1 else CREAM, b, 0.004, mat=PA)
        txt(m, Fr(f.p(0, -0.062, -L * 0.5 - 0.055), f.R), ('$9', '$4', '$1')[k % 3], 0.11, REDD, b, mat=PA, lift=0.008, w=0.18, th=0.022)
        dangle(m, [b], f.p(0, 0, -L), freq=1.5, damp=0.2, hang=0.5, lim=38, hinge=f.d(1, 0, 0))

    # ---- legs: bone, soup-tin greaves, sardine-tin sabatons with the toes out
    for s, L in ((1, 'L'), (-1, 'R')):
        hp_, kn, an = (m.bones[b + L][0] for b in ('leg', 'shin', 'foot'))
        longbone(m, hp_, kn, 0.09, BN, 'leg' + L)
        for dx in (0.06, -0.05):
            m.tube([kn + V((dx, 0.03, 0)), kn.lerp(an, 0.5) + V((dx * 1.2, 0.05, 0)), an + V((dx, 0, 0))], [0.075, 0.05, 0.07], BN, 'shin' + L, fuse=None, mat=BO, n=6, sub=2)
        d = (an - kn).normalized(); tin(m, kn + d * 0.56, -d, 0.215, 0.47, TEAL if s > 0 else ORG, 'shin' + L, n=14, band=CREAM)
        tin(m, kn + V((0, 0.02, 0.0)), (0.1 * s, -1, 0.25), 0.185, 0.17, STL, 'shin' + L, n=12, band=RED)
        th = (kn - hp_).normalized(); tin(m, hp_ + th * 0.42, -th, 0.2, 0.28, STL, 'leg' + L, n=12)
        b = 'foot' + L; F = Fr((an.x + 0.03 * s, an.y - 0.12, 0), (0, 0, 10 * s))
        rbox(m, F.p(0, 0, 0.13), (0.46, 0.86, 0.25), STL, b, rot=F.R, bevel=0.1, mat=FE, seg=0.3); rbox(m, F.p(0, 0.02, 0.13), (0.475, 0.7, 0.13), YEL if s > 0 else GRN, b, rot=F.R, bevel=0.05, mat=PW)
        rbox(m, F.p(0, 0, 0.02), (0.52, 0.92, 0.05), STLD, b, rot=F.R, bevel=0.022, mat=FE)
        rings(m, F.p(-0.24, -0.1, 0.32), F.d(1, 0, 0), [(0.0, 0), (0.095, 0), (0.095, 0.48), (0.0, 0.48)], None, STL, b, n=9, mat=FE)
        m.cyl(F.p(0.24, -0.1, 0.32), F.p(0.36, -0.1, 0.32), 0.022, STLD, b, n=5, mat=FE); m.torus(F.p(0.42, -0.1, 0.32), 0.055, 0.018, STLD, b, rot=F.r((90, 0, 0)), n=8, m=4, mat=FE)
        for k in range(4):
            m.tube([F.p(-0.145 + 0.097 * k, -0.14, 0.24), F.p(-0.15 + 0.1 * k, -0.34, 0.31), F.p(-0.155 + 0.103 * k, -0.52 + 0.03 * k, 0.15)], [0.045, 0.05, 0.035], BNL, b, fuse=None, mat=BO, n=5, sub=2)

    # ---- arms, tins for pauldrons and vambraces
    for s, L in ((1, 'L'), (-1, 'R')):
        S0, E0, H0_ = SH[s], EL[s], HA[s]; longbone(m, S0, E0, 0.085, BN, 'arm' + L); d2 = (H0_ - E0).normalized()
        for dz in (0.05, -0.05):
            m.tube([E0 + V((0, 0, dz)), E0.lerp(H0_, 0.5) + V((0, 0, dz * 1.4)), H0_ + V((0, 0, dz * 0.8)) - d2 * 0.05], [0.07, 0.048, 0.06], BN, 'fore' + L, fuse=None, mat=BO, n=6, sub=2)
        tin(m, E0 + d2 * 0.66, -d2, 0.2, 0.44, RED if s < 0 else PURP, 'fore' + L, n=13, band=CREAM)
        ax = V((0.80 * s, -0.12, 0.58)).normalized(); P0 = S0 - ax * 0.2 + V((0.02 * s, 0, 0.06))
        tin(m, P0, ax, 0.45, 0.52, GRN if s > 0 else YEL, 'arm' + L, n=18, band=CREAM)
        ringpull(m, Fr(P0 + ax * 0.5, basis(V((0, -0.9, 0.6)).normalized(), V((0, 0, 1)).cross(ax))), 1.0, 'arm' + L)
        if True:                                                           # PEAS and CORN, round the front of each
            B = basis(ax, ax.cross(V((0, -0.75, 0.66)))); word = 'PEAS' if s > 0 else 'CORN'
            fn = lambda v, B=B, P0=P0: P0 + B @ Vector((math.sin(v.x / 0.43) * (0.43 - v.y), -math.cos(v.x / 0.43) * (0.43 - v.y), v.z)) if True else v
            nn = (B @ Vector((0, -1, 0))).dot(V((0, -0.75, 0.66)))
            fz = Fr((0, 0, 0)); sg = 1 if nn > 0 else -1
            txt(m, fz, word, 0.17, REDD if s < 0 else INK, 'arm' + L, mat=PW, th=0.036, lift=0.012, fn=lambda v, B=B, P0=P0, sg=sg: P0 + B @ Vector((sg * math.sin(v.x / 0.43) * (0.43 - v.y), -sg * math.cos(v.x / 0.43) * (0.43 - v.y), v.z + 0.19)))

    # ---- uprights on its back, brackets out like stripped wings, a few tins that never fell off
    for s in (1, -1):
        rbox(m, (0.43 * s, 0.70, 2.62), (0.11, 0.1, 1.9), CREAM, 'back', rot=(-8, 0, 0), bevel=0.016, mat=PW, seg=0.5)
        for k in range(7):
            m.box((0.43 * s, 0.75 - 0.14 * (1.95 + 0.22 * k - 2.62) * -1, 1.95 + 0.22 * k), (0.045, 0.1, 0.1), INK, 'back', rot=(-8, 0, 0), mat=PW)
        for z, th, sc in ((2.35, 12, 1.0), (2.95, 34, 1.12), (3.42, 58, 0.92)):
            b = 'br%d%s' % (int(z * 10) % 7, 'L' if s > 0 else 'R'); o = V((0.49 * s, 0.71 + 0.14 * (z - 2.62), z)); m.bone(b, o, 'back')
            sculta(m, 'sentinel_bracket', Fr(o, (-6, -th * s, 0)), b, {'arm': CREAM, 'lip': RED}, PW, scale=(sc, 1.5, sc), flip=s < 0, ew=0.016)
        o = V((0.49 * s, 0.71, 2.35)); a = rad(12); d = V((math.cos(a) * s, 0, math.sin(a))); u = V((-math.sin(a) * s, 0, math.cos(a)))
        tin(m, o + d * 0.72 + u * 0.1, u, 0.17, 0.4, (TEAL if s > 0 else ORG), 'br%d%s' % (23 % 7, 'L' if s > 0 else 'R'), n=11, band=YEL)

    # ---- the mace: a price gun on a length of shelf upright
    mb = lambda c, sz, col, mat=PW, rot=(0, 0, 0), bv=0.02: rbox(m, MF.p(*c), sz, col, 'mace', rot=MF.r(rot), bevel=bv, mat=mat)
    rbox(m, MF.p(0, 0, 0.36), (0.12, 0.14, 1.9), STL, 'mace', rot=MF.R, bevel=0.02, mat=FE, seg=0.5)
    for k in range(7):
        for sy in (1, -1):
            mb((0, 0.068 * sy, -0.42 + 0.22 * k + (0.3 if k > 1 else 0)), (0.045, 0.012, 0.11), INK, FE, bv=0.003)
    tin(m, MF.p(0, 0, -0.66), MF.d(0, 0, 1), 0.13, 0.22, RED, 'mace', n=10); GF = Fr(MF.p(0, -0.05, 1.28), MF.r((4, 0, 0)))
    sculta(m, 'sentinel_gun', GF, 'mace', {'body': YEL, 'nose': INK, 'reel': CREAM, 'hub': RED, 'collar': STL, 'trigger': RED}, PW, scale=1.18, ew=0.03, mats={'collar': FE, 'reel': PA})
    df = Fr(GF.p(0, -0.29, 0.575), GF.r((0, 0, 0)) @ _align_disp()); plate(m, df, [(-0.17, -0.2), (0.17, -0.2), (0.17, 0.2), (-0.17, 0.2)], 0.02, INK, 'mace', 0.006, mat=PW)
    txt(m, Fr(df.p(0, -0.02, -0.11), df.R), '$99', 0.24, HOT, 'mace', mat='glow', lift=0.014, w=0.31, th=0.036)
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
    dangle(m, ['lb0', 'lb1', 'lb2', 'lb3'], tl[4], freq=1.5, damp=0.16, hang=0.7, floor=0.04, lim=50)
    grip(m, Fr(HA[-1], MF.r((0, 0, 180))), 1.0, 0.09, 'handR', BN, -1)
    m.bone('hitfx', GF.p(0, -0.6, 0.55), 'mace')
    for k in range(12):
        a = math.tau * k / 12; d = GF.d(math.cos(a), -0.35, math.sin(a)).normalized(); m.lathe([(0, 0), (0.07, 0.16), (0, 0.55 + 0.2 * (k % 3))], HOT, 'hitfx', base=GF.p(0, -0.6, 0.55) + d * 0.35, axis=d, n=4, mat='glow')

    # ---- the shield: one bay of shelving, stocked
    sb = lambda c, sz, col, mat=PW, rot=(0, 0, 0), bv=0.02, seg=None, bn='shield': rbox(m, SF.p(*c), sz, col, bn, rot=SF.r(rot), bevel=bv, mat=mat, seg=seg)
    sb((0, 0, 0), (1.5, 0.06, 2.3), CREAM, seg=0.5)
    for i in range(6):
        for j in range(8):
            if (i + j) % 2 == 0:
                sb((-0.6 + 0.24 * i, 0.035, -0.95 + 0.27 * j), (0.05, 0.012, 0.05), INK, bv=0.003)
    for s in (1, -1):
        sb((0.78 * s, -0.03, 0.02), (0.12, 0.18, 2.44), STL, FE, bv=0.025, seg=0.6)
        sb((0.5 * s, 0.08, 0), (0.09, 0.08, 1.9), IRON, FE)
        m.cone(SF.p(0.78 * s, -0.03, 1.24), SF.p(0.80 * s, -0.03, 1.55), 0.085, 0.0, STL, 'shield', n=4, mat=FE)
    sb((0, 0.16, 0.05), (0.09, 0.09, 0.5), IRON, FE); sb((0, 0.1, 0.3), (0.6, 0.12, 0.07), IRON, FE); sb((0, 0.1, -0.2), (0.6, 0.12, 0.07), IRON, FE)
    grip(m, Fr(HA[1], SF.R), 0.9, 0.06, 'handL', BN, 1)
    hd = Fr(SF.p(0, -0.05, 1.05), SF.r((0, 0, 0))); plate(m, hd, [(-0.72, 0), (0.72, 0), (0.72, 0.24), (0.4, 0.4), (-0.4, 0.4), (-0.72, 0.24)], 0.08, RED, 'shield', 0.02, mat=PW); txt(m, Fr(hd.p(0, -0.08, 0.09), hd.R), 'NOT FOR SALE', 0.17, CREAM, 'shield', mat=PW, lift=0.03, w=1.06, th=0.03)
    cans = [[(RED, CREAM, 0.17, 0.44), (GRN, YEL, 0.15, 0.36), (GRN, YEL, 0.15, 0.36), (ORG, CREAM, 0.17, 0.44)],
            [(TEAL, CREAM, 0.16, 0.42), (YEL, REDD, 0.17, 0.32), None, (PURP, YEL, 0.16, 0.42)],
            [(YEL, RED, 0.17, 0.4), (RED, CREAM, 0.16, 0.46), (TEAL, YEL, 0.17, 0.4), (GRN, CREAM, 0.16, 0.34)]]
    loose = []
    for j in range(3):
        z = -1.05 + 0.7 * j; b = 'row%d' % j; m.bone(b, SF.p(0, -0.2, z), 'shield')
        sb((0, -0.2, z), (1.46, 0.42, 0.05), STL, FE, bv=0.012); sb((0, -0.42, z), (1.5, 0.04, 0.15), RED, bv=0.012)
        for k in range(4):
            sb((-0.54 + 0.36 * k, -0.445, z), (0.22, 0.014, 0.105), YEL if (k + j) % 3 == 0 else CREAM, PA, bv=0.003)
            txt(m, Fr(SF.p(-0.54 + 0.36 * k, -0.452, z - 0.035), SF.R), ('$9', '$4', '$1', '$5')[(k + j) % 4], 0.07, REDD, 'shield', mat=PA, lift=0.004, w=0.15, th=0.015)
            q = cans[j][k]
            if q:
                bn = b
                if (j, k) in ((2, 0), (2, 2), (1, 1), (0, 3), (2, 3)):
                    bn = 'can%d' % len(loose); m.bone(bn, SF.p(-0.54 + 0.36 * k, -0.24, z + 0.03 + q[3] / 2), b); loose.append(bn)
                tin(m, SF.p(-0.54 + 0.36 * k, -0.24 + 0.02 * ((k + j) % 2), z + 0.03), SF.d(0, 0, 1), q[2], q[3], q[0], bn, n=11, band=q[1], x=SF.d(1, 0, 0))
        if j == 1:                                                         # last week's hero, facing front
            c = SF.p(0.18, -0.26, z + 0.2); m.ball(c, (0.15, 0.15, 0.14), BNL, b, mat=BO, sub=2); rbox(m, c + SF.d(0, -0.07, -0.13), (0.15, 0.14, 0.09), BNL, b, rot=SF.R, bevel=0.03, mat=BO)
            for s in (1, -1):
                m.ball(c + SF.d(0.055 * s, -0.125, 0.0), (0.042, 0.03, 0.045), SOCK, b, mat=BO, sub=1)
    MK = Fr(SF.p(0.18, -0.46, -0.35 - 0.2), SF.r((0, 0, -4))); plate(m, MK, [(-0.22, -0.09), (0.22, -0.09), (0.22, 0.1), (-0.22, 0.1)], 0.014, YEL, 'shield', 0.004, mat=PA); txt(m, Fr(MK.p(0, -0.014, -0.045), MK.R), 'USED', 0.1, REDD, 'shield', mat=PA, lift=0.006, w=0.36, th=0.018)

    # ---- motion
    nofx = {'hitfx': P(s=0.02)}

    def flame(t, k=1.0, sp=3):
        return {'fl0': P(s=(k * (1 + 0.07 * sn(sp * t)), k * (1 + 0.07 * sn(sp * t, 0.2)), k * (1 + 0.16 * sn(sp * t, 0.4) + 0.06 * sn(5 * t))), rot=(4 * sn(2 * t), 5 * sn(sp * t, 0.1), 0)),
                'fl1': P(s=(k * (1 + 0.08 * sn(sp * t, 0.5)), k, k * (1 + 0.2 * sn(sp * t, 0.85))), rot=(-4 * sn(2 * t, 0.2), 6 * sn(2 * t, 0.6), 0)), 'heart': P(s=k * (1 + 0.07 * sn(2 * t)))}
    rattle = lambda k: {'row%d' % i: P(loc=(0, 0, abs(k) * 0.03 * (1 + i % 2)), rot=(0, (1.6 if i % 2 else -1.6) * k, 0)) for i in range(3)}
    wing = lambda a: {b: P(rot=(0, a * (1 if b.endswith('R') else -1), 0)) for b in m.bones if b.startswith('br')}

    def idle(t):
        ch = bump(t, 0.55, 0.62, 0.8)
        return merge(nofx, flame(t), rattle(0.25 * sn(2 * t)), wing(2 * sn(t, 0.3)),
                     {'body': P(loc=(0.025 * sn(t), 0, -0.02 + 0.02 * sn(2 * t)), rot=(1 * sn(2 * t, 0.1), 1.2 * sn(t), 0)), 'chest': P(rot=(2 + 1.8 * sn(2 * t, 0.15), 1.2 * sn(t, 0.1), 3.5 * sn(t, 0.05))),
                      'head': P(rot=(2 + 3 * sn(2 * t, 0.35), 4 * sn(t, 0.3) + 7 * ch, 14 * sn(t, 0.2))), 'jaw': P(rot=(4 + 3 * sn(2 * t) + 12 * ch * max(0, math.sin(t * 150)), 0, 0)), 'lid': P(rot=(5 * sn(2 * t, 0.4) - 9 * ch * math.sin(t * 60), 0, 0)),
                      'armR': P(rot=(3 * sn(2 * t, 0.2), 0, 0)), 'foreR': P(rot=(-3 * sn(2 * t, 0.3), 0, 0)), 'handR': P(rot=(4 * sn(t, 0.1), 5 * sn(t, 0.4), 0)), 'armL': P(rot=(2 * sn(2 * t, 0.3), 0, 0)), 'handL': P(rot=(1.5 * sn(t, 0.5), 0, 2 * sn(t, 0.3)))})
    m.clip('idle', 2.8, idle, True)
    steps(m, 0.42, 0.3)

    def move(t):
        b = sn(2 * t, 0.1)
        return merge(nofx, flame(t, 1.05, 2), rattle(1.0 * sn(2 * t, 0.3)), wing(5 * sn(2 * t, 0.2)),
                     {'body': P(loc=(0.07 * sn(t, 0.05), 0, 0.05 * b - 0.06), rot=(6, 3.5 * sn(t, 0.05), 6 * sn(t, 0.3))), 'chest': P(rot=(7 + 2 * b, -3 * sn(t, 0.05), -9 * sn(t, 0.3))), 'head': P(rot=(-8 - 3 * b, 3 * sn(t), 5 * sn(t, 0.3))), 'jaw': P(rot=(7 + 7 * b, 0, 0)), 'lid': P(rot=(-9 * sn(2 * t, 0.35), 0, 0)),
                      'armR': P(rot=(-8 + 13 * sn(t, 0.3), 0, 0)), 'foreR': P(rot=(-6 + 5 * sn(t, 0.35), 0, 0)), 'handR': P(rot=(-8 * sn(t, 0.4), 0, 0)), 'armL': P(rot=(-5 + 7 * sn(t, 0.8), 0, 0)), 'handL': P(rot=(3 * sn(2 * t, 0.4), 0, 0))})
    m.clip('move', 0.86, move, True)

    def attack(t):
        w = seg(t, 0.0, 0.28) * (1 - seg(t, 0.29, 0.40)); k = seg(t, 0.29, 0.40) * (1 - seg(t, 0.6, 1.0)); im = bump(t, 0.375, 0.43, 0.66); sh = math.sin(t * 90) * bump(t, 0.39, 0.42, 0.62)
        return merge(flame(t, 1 + 0.2 * w + 0.35 * im, 2), rattle(1.6 * im * math.cos(t * 50)), wing(12 * w - 14 * k),
                     {'hitfx': P(s=max(0.02, 1.2 * im), rot=(0, 60 * t, 0)), 'body': P(loc=(0.04 * w, 0.24 * w - 0.4 * k, 0.03 * w - 0.2 * k + 0.02 * sh), rot=(-9 * w + 17 * k, 0, -14 * w + 14 * k)), 'chest': P(rot=(-12 * w + 16 * k + 1.5 * sh, 0, -20 * w + 22 * k)),
                      'head': P(rot=(12 * w - 24 * k, 0, 24 * w - 24 * k)), 'jaw': P(rot=(26 * w + 8 * k, 0, 0)), 'lid': P(rot=(-22 * w + 34 * im, 0, 0)), 'eyes': P(s=1 + 0.25 * (w + k)),
                      'armR': P(rot=(-88 * w - 38 * k, 14 * w, -6 * w + 20 * k)), 'foreR': P(rot=(-38 * w + 12 * k, 0, 0)), 'handR': P(rot=(-16 * w + 92 * k, 0, 6 * k)),
                      'armL': P(rot=(14 * w + 18 * k, -8 * w - 10 * k, 16 * k)), 'handL': P(rot=(-8 * k, 0, 10 * k))})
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
    m.bone('earL', HF.p(0.34, 0.05, 0.2), 'head'); m.bone('earR', HF.p(-0.34, 0.05, 0.2), 'head'); m.bone('hat', HF.p(0.02, 0.05, 0.4), 'head'); m.bone('ribs', (0, 0.6, 2.35), 'chest')
    for s, L in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + L, SH[s], 'chest'); m.bone('fore' + L, EL[s], 'arm' + L); m.bone('hand' + L, WR[s], 'fore' + L)
        m.bone('leg' + L, (0.42 * s, 0.15, 1.0), 'body'); m.bone('shin' + L, (0.6 * s, -0.16, 0.62), 'leg' + L); m.bone('foot' + L, (0.6 * s, 0.08, 0.24), 'shin' + L)
        plant_ik(m, 'leg' + L, 'shin' + L, 'foot' + L)

    # ---- the meat. Joints of whatever was on the hooks that day, each its own colour
    loops = [1.16, 1.42, 1.68, 1.94, 2.2]; ax = lambda z: V((0, 0.05 + 0.12 * (z - 1.2), z))

    def torso():
        m.ell((0, -0.08, 1.4), (0.84, 0.74, 0.6), PORK, 'belly', fuse='x', sub=3); m.ell((0, 0.12, 1.08), (0.66, 0.52, 0.36), PALE, 'body', fuse='x')
        m.ell((0, 0.2, 2.02), (0.92, 0.66, 0.56), PALE, 'chest', fuse='x', sub=3); m.ell((-0.12, 0.46, 2.4), (0.74, 0.5, 0.42), ROT, 'chest', fuse='x', sub=3)
        m.ell((-0.98, 0.06, 2.32), (0.5, 0.48, 0.46), BEEF, 'armR', fuse='x', sub=3); m.ell((0.9, 0.06, 2.2), (0.36, 0.36, 0.34), ROT, 'armL', fuse='x')
        m.tube([SH[-1], SH[-1].lerp(EL[-1], 0.5), EL[-1]], [0.42, 0.43, 0.34], BEEF, 'armR', fuse='x', n=12); m.tube([EL[-1], EL[-1].lerp(WR[-1], 0.45), WR[-1]], [0.33, 0.37, 0.24], PORK, 'foreR', fuse='x', n=12)
        m.tube([SH[1], SH[1].lerp(EL[1], 0.55), EL[1]], [0.27, 0.22, 0.17], ROT, 'armL', fuse='x', n=10); m.tube([EL[1], EL[1].lerp(WR[1], 0.4), WR[1]], [0.18, 0.21, 0.14], PALE, 'foreL', fuse='x', n=10)
        m.cap((0, -0.1, 2.3), (0.02, -0.62, 2.36), 0.42, 0.3, PALE, 'chest', fuse='x')
        for s, L in ((1, 'L'), (-1, 'R')):
            a, b, c = (m.bones[q + L][0] for q in ('leg', 'shin', 'foot')); m.tube([a, a.lerp(b, 0.5), b], [0.36, 0.35, 0.26], (PORK, ROT)[s < 0], 'leg' + L, fuse='x', n=12); m.tube([b, b.lerp(c, 0.5), c], [0.25, 0.23, 0.17], (PALE, PORK)[s < 0], 'shin' + L, fuse='x', n=12)
        for k in range(7):                                                 # knuckles of flesh grown over the tang of the cleaver
            a = math.tau * k / 7; m.ell(WR[-1] + CB @ V((0.17 * math.cos(a), 0.17 * math.sin(a), 0.04 + 0.05 * (k % 2))), (0.11, 0.11, 0.14), BEEF, 'handR', fuse='x')
    CD = V((-0.62, -0.68, -0.02)).normalized(); FN = V((0, -0.79, 0.61)); CS = CD.cross(FN - CD * FN.dot(CD)).normalized(); CS = CS if CS.z > 0 else -CS
    CB = basis(CD, CS)                                                      # cleaver: blade along local z, spine up, its face to the camera
    core = lambda p: math.hypot(p.x, p.y - 0.12) < 1.0 and abs(p.x) < 0.98 and p.z > 1.0

    def dent(p, n):                                                        # twine bites in, muscle runs in bundles, fat hangs in lumps
        d = 0.03 * nz(p, 2.6, 3) + 0.012 * nz(p, 7, 5)
        if p.x < -0.8 and p.z > 1.3:
            d += 0.022 * math.sin((p.x * 0.8 + p.z * 1.1) * 22 + 3 * nz(p, 1.5)) * (0.4 + nz(p, 2, 8))
        if abs(p.x) < 0.85 and p.z > 0.95:
            q = min(abs(p.z - z - 0.10 * p.x * (1 if i % 2 else -1)) for i, z in enumerate(loops)); d -= 0.075 * math.exp(-(q / 0.042) ** 2) - 0.02
        return d

    def meat(p, n, c):
        """Marbled: veins of fat through the red, bruises, and blood where it gathers."""
        v = 1 - _sm(0.0, 0.16, abs(nz(p, 2.1, 11) + 0.3 * nz(p, 4.5, 2))); red = c[0] > 2.6 * c[1]
        k = mix(c, FAT, v * (0.5 if red else 0.3)); k = mix(k, BEEFD if red else BEEF, 0.55 * _sm(0.12, 0.5, nz(p, 1.9, 21))); k = mix(k, PURP, 0.22 * _sm(0.2, 0.5, nz(p, 1.6, 33)))
        return mix(k, light(c, 0.25), 0.25 * max(0, n.z))
    _, T = skin(m, torso, 5400, 0.036, dent, meat, SK, ws=5)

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
    whose = lambda p: 'belly' if p.z < 1.62 and p.y < 0.1 else 'body' if p.z < 1.35 else 'chest'
    for i, z in enumerate(loops):                                          # tied like a roast
        pts = []
        for k in range(29):
            a = math.tau * k / 28; d = V((math.sin(a), -math.cos(a), 0)); p, n = girth(ax(z), d + V((0, 0, 0.10 * d.x * (1 if i % 2 else -1) * 0.8)), 0.012)
            if abs(p.x) > 0.98:
                p.x = math.copysign(0.98, p.x)
            pts.append(p)
        for k in range(0, 28):
            m.cyl(pts[k], pts[k + 1], 0.026, TWINE, whose(pts[k].lerp(pts[k + 1], 0.5)), n=4, mat=CL)
    for a in (-52, 52, 150, 205):                                          # and down its length
        q = [girth(ax(z), (math.sin(rad(a)), -math.cos(rad(a)), 0), 0.02)[0] for z in (1.1, 1.29, 1.42, 1.55, 1.68, 1.81, 1.94, 2.07, 2.2)]
        for a_, b_ in zip(q, q[1:]):
            m.cyl(a_, b_, 0.024, TWINE, whose(a_.lerp(b_, 0.5)), n=4, mat=CL)
        for z in (1.42, 1.94):
            m.ball(girth(ax(z), (math.sin(rad(a)), -math.cos(rad(a)), 0), 0.03)[0], 0.055, TWINE, 'belly' if z < 1.6 and abs(a) < 90 else 'chest' if z > 1.6 else 'body', mat=CL, sub=1)

    def seam(c, axis, R_, n, bone, wide=0.085, lo=0.0, hi=1.0, col=INK):
        """Staples and thread round a joint: a ring about axis through c, dropped on the skin."""
        B = basis(axis, (1, 0.2, 0)); prev = None
        for k in range(n + 1):
            a = math.tau * (lo + (hi - lo) * k / n); d = B @ V((math.cos(a), math.sin(a), 0)); q, nn, _, _ = T.ray_cast(V(c) + d * R_, -d, R_)
            if q is None:
                prev = None; continue
            t = B @ V((0, 0, 1)); t = (t - nn * t.dot(nn)).normalized(); s = 1 if k % 2 else -1; tt = nn.cross(t) * 0.02 * s
            m.tube([q - t * wide + tt - nn * 0.01, q + nn * 0.026, q + t * wide - tt - nn * 0.01], [0.017, 0.021, 0.017], col, bone, fuse=None, mat=CL, n=4, sub=1)
            if prev is not None:
                m.cyl(prev, q + nn * 0.004, 0.016, BEEFD, bone, n=4, mat=CL)
            prev = q + nn * 0.004
    seam(SH[-1] + V((0.18, 0, 0.12)), (1, 0, -0.05), 0.9, 18, 'armR', 0.1); seam(EL[-1], EL[-1] - SH[-1] + WR[-1] - EL[-1], 0.8, 13, 'foreR'); seam(SH[1] + V((-0.06, 0, 0.02)), (1, 0, 0), 0.8, 13, 'armL'); seam(EL[1], EL[1] - SH[1] + (WR[1] - EL[1]), 0.6, 9, 'foreL', 0.07)
    for s, L in ((1, 'L'), (-1, 'R')):
        seam(m.bones['shin' + L][0], (0.1 * s, 0.05, 1), 0.7, 10, 'shin' + L, 0.075)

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
    m.ball(ey[1] + HF.d(0, -0.005, 0), (0.125, 0.11, 0.125), GLOW, 'eyes', mat='glow', sub=2); m.ball(ey[1] + HF.d(0.01, -0.105, -0.01), 0.036, INK, 'eyes', mat=CL, sub=1)
    m.ball(ey[-1] + HF.d(0, 0.02, 0), 0.068, GLOW, 'eyes', mat='glow', sub=2); m.ball(ey[-1] + HF.d(0.0, -0.045, 0.0), 0.022, INK, 'eyes', mat=CL, sub=1)
    for s in (1, -1):
        rbox(m, HF.p(0.19 * s, -0.42, 0.245 if s > 0 else 0.185), (0.32, 0.1, 0.075), dark(PALE, 0.6), 'head', rot=HF.r((-12, (-13 if s > 0 else 24), 10 * s)), bevel=0.03, mat=SK)
    for k in range(4):                                                     # one brow is stitched on
        o = HF.p(-0.34 + 0.09 * k, -0.42 + 0.03 * (3 - k), 0.31 - 0.03 * k); m.tube([o + HF.d(0, 0, -0.07), o + HF.d(0, -0.03, 0), o + HF.d(0.01, 0, 0.08)], [0.013, 0.016, 0.013], INK, 'head', fuse=None, mat=CL, n=4, sub=1)
    # a jaw too big for it, off something else
    def jawm():
        m.tube([HF.p(-0.4, 0.02, -0.16), HF.p(-0.38, -0.36, -0.36), HF.p(0, -0.6, -0.42), HF.p(0.38, -0.36, -0.36), HF.p(0.4, 0.02, -0.16)], [0.11, 0.115, 0.125, 0.115, 0.11], PORK, 'jaw', fuse='x', n=10, sub=4); m.ell(HF.p(0, -0.26, -0.44), (0.3, 0.3, 0.1), PORK, 'jaw', fuse='x', rot=HF.R)
    skin(m, jawm, 900, 0.022, lambda p, n: 0.035 * nz(p, 4, 2) + 0.012 * nz(p, 12, 6), lambda p, n, c: mix(meat(p, n, c), C('#7c3440'), 0.55 * _sm(0.2, 0.7, n.z) + 0.3 * _sm(0.0, 0.4, nz(p, 6, 1))))
    for k in range(6):                                                     # chin whiskers, and thread where it was joined on
        a = rad(-62 + 25 * k); o = HF.p(0.40 * math.sin(a), -0.19 - 0.44 * math.cos(a), -0.45); m.tube([o, o + HF.d(0.03 * math.sin(a), -0.07, -0.05), o + HF.d(0.05 * math.sin(a), -0.09, -0.13)], [0.016, 0.012, 0.004], INK, 'jaw', fuse=None, mat=CL, n=4, sub=1)
    for s in (1, -1):
        for k in range(3):
            o = HF.p(0.49 * s, -0.10 - 0.11 * k, -0.22 - 0.06 * k); m.tube([o + HF.d(-0.02 * s, 0, 0.09), o + HF.d(0.02 * s, 0, 0), o + HF.d(-0.02 * s, 0, -0.09)], [0.014, 0.019, 0.014], INK, 'jaw', fuse=None, mat=CL, n=4, sub=1)
    m.ell(HF.p(0, -0.26, -0.24), (0.26, 0.24, 0.07), BLOOD, 'jaw', rot=HF.r((6, 0, 0)), fuse=None, mat=SK, sub=2); m.ball(HF.p(0, -0.08, -0.2), (0.24, 0.1, 0.1), GLOW, 'jaw', mat='glow', sub=2)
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

    # ---- a rack of ribs up its back, frilled
    for s in (1, -1):
        for k in range(5):
            y0 = 0.18 + 0.18 * k; z0 = 2.5 - 0.16 * max(0, k - 1) ** 1.25; p, n = on((0.36 * s - 0.06, y0 + 0.1, z0), -0.06); L = (0.62, 0.86, 0.96, 0.84, 0.6)[k]
            d = V((0.62 * s, 0.10 + 0.14 * k, 0.9 - 0.12 * k)).normalized(); e = p + d * L + V((-0.10 * s, 0.05, 0.16)); b = 'rb%d%s' % (k, 'L' if s > 0 else 'R'); m.bone(b, p, 'ribs')
            m.tube([p, p + d * L * 0.5 + V((0.10 * s, 0, 0)), e], [0.085, 0.066, 0.06], BN, b, fuse=None, mat=BO, n=7, sub=3)
            rings(m, p + d * 0.03, d, [(0.15, -0.05), (0.14, 0.02), (0.08, 0.06)], None, BEEF, b, n=8, mat=SK, thr=100)
            t = (e - (p + d * L * 0.5 + V((0.10 * s, 0, 0)))).normalized(); B = basis(t)      # the frill
            rings(m, e - t * 0.16, t, [(0.075, 0), (0.092, 0.02), (0.092, 0.1), (0.075, 0.12)], [WHT, BLOOD if k % 2 else BLUE, WHT], WHT, b, n=8, mat=CL)
            for q in range(8):
                a = math.tau * q / 8; r = B @ V((math.cos(a), math.sin(a), 0)); r2 = B @ V((math.cos(a + 0.62), math.sin(a + 0.62), 0)); o = e - t * 0.05
                m.fin([o + r * 0.07, o + r2 * 0.07, o + (r + r2) * 0.085 + t * 0.1, o + (r + r2) * 0.1 - t * 0.02], 0.014, WHT, b, mat=CL)
            m.ball(e + t * 0.02, 0.075, BNL, b, mat=BO, sub=1)
    for k in range(8):                                                     # spine showing through
        p, n = on((-0.06, 0.12 + 0.13 * k, 2.8 - 0.05 * k * k * 0.5), 0.0); rbox(m, p + n * 0.03, (0.15, 0.09, 0.16), BN, 'chest', rot=basis(n, X), bevel=0.035, mat=BO)

    # ---- the steak on its shoulder: a clean cut, bone in
    sn_ = V((-0.42, -0.62, 0.68)).normalized(); p, _ = out(SH[-1] + V((0, 0, 0.08)), sn_, 0.0); KF = Fr(p - sn_ * 0.10, basis(V((0.2, 0.55, 0.62)), V((1, -0.5, 0)))); sg = -1 if KF.d(0, 1, 0).dot(sn_) > 0 else 1
    KF = Fr(KF.o, KF.R if sg > 0 else KF.r((0, 0, 180)))
    ol = [(0.40 * math.cos(a) * (1 + 0.16 * math.sin(2 * a + 0.6) + 0.05 * math.sin(5 * a)), 0.36 * math.sin(a) * (1 + 0.10 * math.cos(3 * a))) for a in [math.tau * k / 26 for k in range(26)]]
    plate(m, KF, ol, 0.17, FAT, 'armR', 0.035, mat=SK); plate(m, Fr(KF.p(0, -0.15, 0), KF.R), [(x * 0.86, z * 0.86) for x, z in ol], 0.04, BEEF, 'armR', 0.012, mat=SK)
    ST = Fr(KF.p(0, -0.19, 0), KF.R)
    flat(m, ST, [[(x * 0.24 + a_ * 0.86, z * 0.13 + b_ * 0.86) for x, z in ((-0.55, 0.0), (-0.3, -0.24), (0.1, -0.32), (0.45, -0.16), (0.6, 0.06), (0.3, 0.2), (-0.1, 0.24))] for a_, b_ in ((0.18, 0.18), (-0.2, 0.2), (0.2, -0.17), (-0.24, -0.13), (0.02, 0.24))] + [[(-0.33, 0.03), (-0.1, -0.02), (-0.08, 0.02), (-0.3, 0.08)], [(0.1, -0.03), (0.3, 0.04), (0.28, 0.08), (0.08, 0.02)]], FAT, 'armR', SK, 0.008)
    plate(m, ST, [(-0.17, 0.08), (-0.05, 0.05), (-0.035, -0.18), (0.035, -0.19), (0.05, 0.05), (0.17, 0.09), (0.15, 0.15), (-0.15, 0.145)], 0.03, BNL, 'armR', 0.012, mat=BO)

    def stamp(c, d, up, s, words, bone, col=PURP):                         # the inspector's stamp, wrapped on the skin
        d = V(d).normalized(); B = basis(V(up), V(up).cross(-d)); B = B if (B @ V((0, -1, 0))).dot(d) > 0 else basis(V(up), V(up).cross(d)); c = V(c)

        def fn(v):
            o = c + B @ V((v.x * s, 0, v.z * s)); q, n, _, _ = T.ray_cast(o + d * 1.4, -d, 2.4); return (q + n * 0.012) if q is not None else o + d * 0.4
        I_ = Fr((0, 0, 0)); N = 22; ring = []
        for r0, r1 in ((0.30, 0.335), (0.25, 0.262)):
            for k in range(N):
                a, b_ = math.tau * k / N, math.tau * (k + 1) / N; ring.append([(r0 * math.cos(a), r0 * math.sin(a)), (r1 * math.cos(a), r1 * math.sin(a)), (r1 * math.cos(b_), r1 * math.sin(b_)), (r0 * math.cos(b_), r0 * math.sin(b_))])
        flat(m, I_, ring, col, bone, SK, 0, fn)
        for w, z, h, wd in words:
            txt(m, Fr((0, 0, 0)), w, h, col, bone, mat=SK, th=h * 0.2, w=wd, lift=0, fn=lambda v, z=z: fn(Vector((v.x, 0, v.z + z))))
    stamp(SH[-1].lerp(EL[-1], 0.72), (-0.75, -0.55, 0.36), (0.2, 0, 1), 0.95, (('GRADE', 0.05, 0.1, 0.38), ('F', -0.16, 0.17, 0.2)), 'armR')
    stamp((-0.05, 0.3, 2.3), (0.0, 0.85, 0.7), (0, -0.6, 1), 1.0, (('USE BY', 0.05, 0.1, 0.4), ('AGES AGO', -0.12, 0.085, 0.42)), 'chest')

    # ---- the cleaver it grew
    CF = Fr(WR[-1] + CD * 0.12, CB)
    sculta(m, 'gristle_cleaver', CF, 'handR', {'blade': STL, 'rib': IRON, 'guard': RUST}, FE, scale=(1.18, 1.25, 1.12), ew=0.02)
    for sy in (-1, 1):                                                     # what it has been used for
        fr = CF if sy < 0 else Fr(CF.o, CF.r((0, 0, 180))); k = 1 if sy < 0 else -1
        flat(m, fr, [[(-0.68 * k, 0.40), (-0.40 * k, 0.34), (-0.28 * k, 0.52), (-0.42 * k, 0.6), (-0.30 * k, 0.78), (-0.46 * k, 0.9), (-0.42 * k, 1.12), (-0.66 * k, 1.08)]], BLOOD, 'handR', FE, 0.062)
        for x, z, L in ((-0.24, 0.5, 0.16), (-0.26, 0.82, 0.2), (-0.16, 1.02, 0.1)):
            flat(m, fr, [[((x - 0.02) * k, z), ((x + 0.02) * k, z), ((x + L + 0.03) * k, z + 0.03), ((x + L) * k, z + 0.05)]], BLOOD, 'handR', FE, 0.061)
    for k in range(3):                                                     # veins that hold it on
        a = rad(40 + 120 * k); q = [WR[-1] + CB @ V((0.2 * math.cos(a), 0.2 * math.sin(a), z)) for z in (-0.08, 0.1)] + [CF.p(-0.14 + 0.13 * k, 0.075 * (1 if k % 2 else -1), 0.24), CF.p(-0.2 + 0.18 * k, 0.07 * (1 if k % 2 else -1), 0.46)]
        m.tube(q, [0.05, 0.05, 0.035, 0.012], BEEF, 'handR', fuse=None, mat=SK, n=6, sub=2)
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
    m.tube([HB.p(x, 0, z + 0.16) for x, z in hk], [0.062, 0.07, 0.085, 0.095, 0.095, 0.085, 0.06, 0.008], STL, 'hook', fuse=None, mat=FE, n=8, sub=3)
    m.tube([HB.p(x, 0, z + 0.16) for x, z in hk[-3:]], [0.09, 0.066, 0.012], BLOOD, 'hook', fuse=None, mat=FE, n=8, sub=2)
    # the chain that used to hold it up: wound round the arm, over the shoulder, down the back, still with its ham
    q = [EL[1].lerp(WR[1], u) + basis(d2) @ V((0.24 * math.cos(a), 0.24 * math.sin(a), 0)) for u, a in [(0.62 - 0.055 * k, 1.05 * k) for k in range(9)]]; chain2(m, q, 0.07, 0.026, IRON, 'foreL', mat=FE)
    cp = [out(V((0, 0.05, 2.15 - 0.08 * k)), (math.sin(a), -math.cos(a), 0.45 - 0.16 * k), 0.05)[0] for k, a in [(k, rad(66 - 21 * k)) for k in range(7)]]; chain2(m, cp, 0.085, 0.032, IRON, 'chest', mat=FE)
    hc = [V((0.62, 0.52, 2.42)), V((0.86, 0.86, 2.2)), V((0.94, 0.98, 1.82)), V((0.96, 1.0, 1.46)), V((0.96, 1.0, 1.12))]
    for k in range(4):
        m.bone('ch%d' % k, hc[k], 'chest' if k == 0 else 'ch%d' % (k - 1))
    chain2(m, hc, 0.085, 0.032, IRON, bones=['ch0', 'ch1', 'ch2', 'ch3'], mat=FE); dangle(m, ['ch1', 'ch2', 'ch3'], V((0.96, 1.0, 0.6)), freq=1.1, damp=0.14, lim=65, floor=0.3)
    hm = lambda x, y, z: hc[4] + V((x, y, z)); m.torus(hm(0, 0, -0.04), 0.09, 0.03, STL, 'ch3', rot=(90, 0, 0), n=9, m=4, mat=FE)
    rings(m, hm(0, 0, -0.1), (0, 0.05, -1), [(0.05, 0), (0.055, 0.1), (0.13, 0.16), (0.24, 0.32), (0.27, 0.46), (0.2, 0.62), (0.0, 0.68)], [BNL, BEEF, C('#c9694a'), C('#b2523a'), C('#c9694a'), C('#8f3a2a')], BEEF, 'ch3', n=12, mat=SK, thr=100)
    m.ball(hm(0, 0, -0.08), 0.075, BNL, 'ch3', mat=BO, sub=1); m.torus(hm(0, 0, -0.44), 0.262, 0.018, TWINE, 'ch3', n=14, m=4, mat=CL)

    # ---- apron, under strain
    m.bone('ap0', (0, -0.72, 1.12), 'belly'); m.bone('ap1', (0, -0.78, 0.8), 'ap0'); NU = 13

    def ap(i, j, off):
        u = -1 + 2 * i / (NU - 1); v = j / 9
        if v < 0.56:
            k = v / 0.56; z = 1.92 - 0.8 * k; w_ = 0.36 + 0.42 * _sm(0.2, 0.75, k); a = u * w_ * 1.12; q, n = girth(ax(z), (math.sin(a), -math.cos(a), 0), 0.1, 1.06); return q + n * off
        k = (v - 0.56) / 0.44; q = ap(i, 5, off) if j > 5 else V((0, 0, 0)); rag = 0.10 * math.sin(i * 2.7) + (0.14 if i in (3, 9) else 0)
        return q + V((0.10 * u * k, -0.24 * k + 0.04 * math.sin(i * 1.9) * k + 0.08 * u * u * k, -(0.62 + (rag if j == 9 else 0)) * k))

    def apc(i, j):
        return WHT if (i // 1) % 2 else BLUE if j != 5 else WHT
    grid(m, ap, NU - 1, 9, WHT, 'belly', CL, 0.022, keep=lambda i, j: not (i == 4 and j in (6, 7, 8)) and not (i in (8, 9) and j == 8), colf=apc, inner=dark(WHT, 0.6), thr=70,
         w=lambda i, j: {'chest': 1.0} if j < 1 else {'chest': 0.7, 'belly': 0.3} if j < 2 else {'chest': 0.35, 'belly': 0.65} if j < 3 else {'belly': 1.0} if j < 6 else {'ap0': 1.0} if j < 7 else {'ap0': 0.4, 'ap1': 0.6} if j < 8 else {'ap1': 1.0})
    onap = lambda v: girth(ax(v.z), (math.sin(v.x), -math.cos(v.x), 0), 0.132, 1.1)[0]     # (angle, height) on the bib
    for a0, z0, r0, sd in ((-0.28, 1.52, 0.19, 1), (0.42, 1.38, 0.12, 5), (0.05, 1.3, 0.08, 9)):
        ring = [(a0 + 1.15 * r0 * (0.86 + 0.09 * math.sin(sd + 1.35 * k) + 0.07 * math.sin(sd + 2.24 * k)) * math.cos(math.tau * k / 14), z0 + r0 * (0.86 + 0.09 * math.sin(sd + 1.35 * k) + 0.07 * math.sin(sd + 2.24 * k)) * math.sin(math.tau * k / 14)) for k in range(14)]
        flat(m, Fr((0, 0, 0)), [[(a0, z0), ring[k], ring[(k + 1) % 14]] for k in range(14)] + [[(a0 + dx * r0 - 0.02, z0 - 0.5 * r0), (a0 + dx * r0 + 0.02, z0 - 0.5 * r0), (a0 + dx * r0 + 0.012, z0 - (1.2 + dl) * r0), (a0 + dx * r0 - 0.012, z0 - (1.2 + dl) * r0)] for dx, dl in ((-0.4, 0.3), (0.35, 0.1))], BLOOD, 'belly', CL, 0, onap)
    dangle(m, ['ap0', 'ap1'], (0, -0.8, 0.5), freq=1.5, damp=0.22, hang=0.3, lim=45, hinge=(1, 0, 0))
    for s in (1, -1):                                                      # straps
        a = V(ap(NU - 1 if s > 0 else 0, 0, -0.01)); b = out((0, 0.1, 2.3), (0.6 * s, -0.4, 0.75), 0.03)[0]; m.tube([a, a.lerp(b, 0.5) + V((0.02 * s, -0.05, 0.03)), b, out((0, 0.2, 2.3), (0.4 * s, 0.35, 0.9), 0.02)[0]], 0.035, WHT, 'chest', fuse=None, mat=CL, n=4, sub=3)
    pk = Fr(V(ap(8, 5, -0.03)) + V((0, 0, -0.02)), (0, 0, 14))
    # ---- sausages for a chain of office
    sp = [out((0, 0, 2.36 - 0.05 * abs(k - 4)), (math.sin(rad(a)), -math.cos(rad(a)), 0.42 - 0.075 * (4 - abs(k - 4))), 0.09)[0] for k, a in enumerate((-86, -66, -44, -22, 0, 22, 44, 66, 86))]
    for k in range(8):
        a, b = sp[k], sp[k + 1]; c = a.lerp(b, 0.5) + V((0, -0.05, -0.05)); m.tube([a, a.lerp(c, 0.5), c, c.lerp(b, 0.5), b], [0.03, 0.09, 0.1, 0.09, 0.03], (C('#b5483a'), C('#96352e'))[k % 2], 'chest', fuse=None, mat=SK, n=7, sub=2)
        m.ball(b, 0.035, TWINE, 'chest', mat=CL, sub=1)
    m.bone('sg0', sp[3], 'chest'); m.bone('sg1', sp[3] + V((-0.04, -0.12, -0.34)), 'sg0'); m.bone('sg2', sp[3] + V((-0.04, -0.14, -0.66)), 'sg1')
    for k in range(3):
        a = m.bones['sg%d' % k][0]; b = m.bones['sg%d' % (k + 1)][0] if k < 2 else a + V((0, 0, -0.32)); m.tube([a, a.lerp(b, 0.25), a.lerp(b, 0.5) + V((0.03, 0, 0)), a.lerp(b, 0.75), b], [0.03, 0.09, 0.1, 0.09, 0.03], (C('#96352e'), C('#b5483a'))[k % 2], 'sg%d' % k, fuse=None, mat=SK, n=7, sub=2)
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
        a = math.tau * k / 11; d = CB @ V((-0.55, math.cos(a), math.sin(a))).normalized(); m.lathe([(0, 0), (0.065, 0.16), (0, 0.5 + 0.18 * (k % 3))], GLOW, 'hitfx', base=CF.p(-0.72, 0, 0.75) + d * 0.2, axis=d, n=4, mat='glow')

    # ---- motion
    nofx = {'hitfx': P(s=0.02)}
    frill = lambda k, t=0: {'rb%d%s' % (i, L): P(rot=(k * (0.5 + 0.2 * i), k * (1 if L == 'L' else -1), 0)) for i in range(5) for L in 'LR'}
    blob_ = lambda k: {'belly': P(loc=(0, 0, 0.02 * k), s=(1 + 0.02 * k, 1 + 0.03 * k, 1 - 0.025 * k))}

    def idle(t):
        sn2 = bump(t, 0.58, 0.64, 0.7) + bump(t, 0.72, 0.77, 0.84)         # it smells you
        return merge(nofx, blob_(1.1 * sn(2 * t)), frill(2.5 * sn(2 * t, 0.2)),
                     {'body': P(loc=(0.05 * sn(t), 0, 0.02 * sn(2 * t) - 0.03), rot=(1.5 * sn(2 * t, 0.1), 2 * sn(t), 0)), 'chest': P(rot=(2 + 2.5 * sn(2 * t, 0.15), 2 * sn(t, 0.1), 5 * sn(t, 0.08)), s=1 + 0.012 * sn(2 * t, 0.1)),
                      'head': P(rot=(3 * sn(2 * t, 0.4) - 9 * sn2, 6 * sn(t, 0.35), 17 * sn(t, 0.2))), 'jaw': P(rot=(4 + 5 * sn(2 * t, 0.5) + 7 * bump(t, 0.2, 0.3, 0.45), 4 * sn(t, 0.6), 0)), 'eyes': P(s=(1, 1, 1 - 0.85 * bump(t, 0.44, 0.465, 0.49))),
                      'armR': P(rot=(3 * sn(2 * t, 0.2), 2 * sn(t), 0)), 'foreR': P(rot=(-4 * sn(2 * t, 0.3), 0, 4 * sn(t, 0.4))), 'handR': P(rot=(0, 0, 0)), 'armL': P(rot=(4 * sn(2 * t, 0.35), -3 * sn(t), 0)), 'foreL': P(rot=(-6 * sn(t, 0.3), 0, 6 * sn(t, 0.1))), 'hook': P(rot=(8 * sn(2 * t, 0.1), 0, 10 * sn(t, 0.5)))})
    m.clip('idle', 2.6, idle, True)
    steps(m, 0.36, 0.24, duty=0.58)

    def move(t):
        b = sn(2 * t, 0.1)
        return merge(nofx, blob_(2.2 * sn(2 * t, 0.35)), frill(6 * sn(2 * t, 0.3)),
                     {'body': P(loc=(0.12 * sn(t, 0.05), 0, 0.05 * b - 0.07), rot=(7, 7 * sn(t, 0.05), 7 * sn(t, 0.3))), 'chest': P(rot=(8 + 3 * b, -6 * sn(t, 0.05), -11 * sn(t, 0.3))), 'head': P(rot=(-9 - 4 * b, -4 * sn(t), 6 * sn(t, 0.3))), 'jaw': P(rot=(10 + 8 * b, 3 * sn(t), 0)),
                      'armR': P(rot=(-6 + 16 * sn(t, 0.3), 0, 0)), 'foreR': P(rot=(6 * sn(t, 0.4), 0, 0)), 'armL': P(rot=(-10 - 18 * sn(t, 0.3), 0, 0)), 'foreL': P(rot=(-8 - 8 * sn(t, 0.35), 0, 0)), 'hook': P(rot=(18 * sn(t, 0.1), 0, 0))})
    m.clip('move', 0.82, move, True)

    def attack(t):
        w = seg(t, 0.0, 0.27) * (1 - seg(t, 0.28, 0.39)); k = seg(t, 0.28, 0.39) * (1 - seg(t, 0.6, 1.0)); im = bump(t, 0.365, 0.42, 0.64); sh = math.sin(t * 85) * bump(t, 0.38, 0.41, 0.6)
        return merge(blob_(2.5 * sh + 2 * w), frill(-14 * w + 18 * k),
                     {'hitfx': P(s=max(0.02, 1.15 * im), rot=(50 * t, 0, 0)), 'body': P(loc=(0.06 * w, 0.26 * w - 0.46 * k, 0.03 * w - 0.17 * k + 0.02 * sh), rot=(-10 * w + 19 * k, 0, -12 * w + 16 * k)), 'chest': P(rot=(-14 * w + 18 * k + 1.5 * sh, 0, -24 * w + 26 * k)),
                      'head': P(rot=(14 * w - 28 * k, 0, 30 * w - 30 * k)), 'jaw': P(rot=(34 * w + 12 * k, 0, 0)), 'eyes': P(s=1 + 0.2 * (w + k)), 'armR': P(rot=(-112 * w - 26 * k, 10 * w, 14 * k)), 'foreR': P(rot=(-34 * w + 18 * k, 0, 0)), 'handR': P(rot=(-30 * w - 14 * k, 20 * k, 0)),
                      'armL': P(rot=(20 * w + 22 * k, -16 * w - 12 * k, 0)), 'foreL': P(rot=(-20 * w - 10 * k, 0, 0)), 'hook': P(rot=(-20 * w + 30 * k, 0, 0))})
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
        return merge(nofx, blob_(5 * wb), frill(16 * f + 14 * wb), {'body': P(loc=(0.05 * math.sin(t * 24) * q, 0.12 * q, 0), rot=(-8 * q, 4 * math.sin(t * 24) * q, 0)), 'chest': P(rot=(-12 * q + 6 * f, 3 * sh, 0)), 'head': P(rot=(-20 * q - 42 * f, 6 * sh, 26 * f)), 'jaw': P(rot=(36 * r - 16 * d, 0, 0)), 'eyes': P(s=max(0.03, 1 + 0.25 * r - 1.3 * d)),
                                                                     'armR': P(rot=(-60 * q - 118 * f, 24 * q + 10 * f, 0)), 'foreR': P(rot=(-20 * q + 26 * f, 0, 0)), 'armL': P(rot=(-60 * q - 104 * f, -24 * q - 22 * f, 0)), 'foreL': P(rot=(-20 * q + 20 * f, 0, 0)),
                                                                     'legL': P(rot=(10 * f, 0, -8 * f)), 'legR': P(rot=(4 * f, 0, 8 * f)), 'shinL': P(rot=(14 * f, 0, 0)), 'shinR': P(rot=(22 * f, 0, 0)), 'footL': P(rot=(46 * f, 0, 0)), 'footR': P(rot=(40 * f, 0, 0))})
    scatter2(m, tg, 2.1, last, hop=0.05)
