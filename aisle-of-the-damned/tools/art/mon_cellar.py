"""The packs of the Root Cellar (docs/DUNGEONS-2.md): hollow tater, spud brute, sproutling guard, brine slime.

The vegetables nobody ate, built with the kit of monlib_b (sculpted skins, legs that keep their feet). The jar and its lid
come from Sculta (tools/art/sculta/cellar/). Besides the five shared clips each has 'cast' (js/monanim.js plays it while the
fighter is casting). The run clips match the speed the game moves them at: stride / (stance x length of the clip) x the scale in
world.js = speed, so change them together.
"""
import json, math, os, random, struct
import monlib_b as B_
from monlib_b import *
from monlib import _rotm
from monlib_b import _wm, _eul, _resample, _ID, _frame

CELLAR = os.path.join(monlib.HERE, 'sculta', 'cellar')
_GLB = {}

# ------------------------------------------------------------------ materials of our own, and smaller files
# glowv: a light whose paint is the light (js/mon-glow.js); iris: a lit eye that keeps its paint; brine: wet and solid; core: the light in the jar; film: glass, alpha by place.
monlib.MATS.update(iris=(0.18, 0.0), brine=(0.24, 0.0), core=(0.3, 0.0), film=(0.06, 0.0), wet=(0.2, 0.0))
LIT = 'glowv'; monlib.GLOW_PEAK[LIT] = 1.5; monlib.GLOW_BASE[LIT] = 1.0; ONE = (1.0, 1.0, 1.0)
EXTRA = {'mon_hollow_tater': {'aotd_iris': dict(emissiveFactor=[0.01, 0.2, 0.26])},
         'mon_spud_brute': {'aotd_iris': dict(emissiveFactor=[0.5, 0.2, 0.0])},
         'mon_sproutling_guard': {},
         'mon_brine_slime': {'aotd_brine': dict(emissiveFactor=[0.012, 0.03, 0.0]), 'aotd_core': dict(emissiveFactor=[0.19, 0.27, 0.0]), 'aotd_film': dict(alphaMode='BLEND')}}
ALPHA = {}                       # {model: fn(x, y, z) -> alpha} for its film, in Blender axes
WITHIN = {}                      # {model: {material: fn(points) -> 0..1}}: skin lit from inside (js/mon-glow.js, _GLOW)
_pack0 = B_._pack


def thin(js, acc, raw):
    """Drop the keys that straight lines between their neighbours give back (0.35 degrees, 1.2 mm, half a percent)."""
    cache = {}; fmt = {5126: '<f4', 5122: '<i2'}
    for an in js.get('animations', []):
        for ch in an['channels']:
            sm = an['samplers'][ch['sampler']]; i, o = sm['input'], sm['output']; T_ = np.frombuffer(raw[i], '<f4'); n = len(T_); X = np.frombuffer(raw[o], fmt[acc[o]['componentType']]).reshape(n, -1); Y = X.astype(float) / (32767 if acc[o]['componentType'] == 5122 else 1); eps = {'rotation': 0.0032, 'translation': 0.0012, 'scale': 0.006}[ch['target']['path']]; keep = list(range(n))
            for st in (8, 4, 2):
                k = sorted(set(range(0, n, st)) | {n - 1}); Z = np.stack([np.interp(T_, T_[k], Y[k, c]) for c in range(Y.shape[1])], 1)
                if np.abs(Z - Y).max() < eps:
                    keep = k; break
            if len(keep) == n:
                continue
            if (i, len(keep)) not in cache:
                acc.append(dict(acc[i], count=len(keep))); raw[len(acc) - 1] = T_[keep].tobytes(); cache[i, len(keep)] = len(acc) - 1
            sm['input'] = cache[i, len(keep)]; raw[o] = X[keep].tobytes(); acc[o]['count'] = len(keep)


def _pack(path):
    """monlib_b's packing, then for these four: paint to 16 bits (they take no tint past 1), turns to 16 bits, our materials."""
    _pack0(path); name = os.path.splitext(os.path.basename(path))[0]
    if name not in EXTRA:
        return
    data = open(path, 'rb').read(); jl = struct.unpack_from('<I', data, 12)[0]; js = json.loads(data[20:20 + jl]); binb = data[28 + jl:]
    acc, bvs = js['accessors'], js['bufferViews']; raw = {}
    for i, a in enumerate(acc):
        bv = bvs[a['bufferView']]; raw[i] = binb[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']]
    for m_ in js['materials']:
        m_.update(EXTRA[name].get(m_['name'], {}))
    for me in js['meshes']:
        for p in me['primitives']:
            at = p['attributes']; i = at.get('COLOR_0')
            if i is not None and acc[i]['componentType'] == 5126:
                k = {'VEC3': 3, 'VEC4': 4}[acc[i]['type']]; c = np.frombuffer(raw[i], '<f4').reshape(-1, k); q = np.ones((len(c), 4)); q[:, :3] = c[:, :3]
                if js['materials'][p['material']]['name'] == 'aotd_film' and name in ALPHA:
                    P_ = np.frombuffer(raw[at['POSITION']], '<f4').reshape(-1, 3); q[:, 3] = [ALPHA[name](x, -z, y) for x, y, z in P_]
                for mt, fn_ in WITHIN.get(name, {}).items():
                    if js['materials'][p['material']]['name'] == mt:
                        P_ = np.frombuffer(raw[at['POSITION']], '<f4').reshape(-1, 3); g_ = np.asarray(fn_(np.stack([P_[:, 0], -P_[:, 2], P_[:, 1]], 1)), '<f4')
                        bvs.append(dict(buffer=0, target=34962)); acc.append(dict(bufferView=len(bvs) - 1, componentType=5126, count=len(g_), type='SCALAR')); raw[len(acc) - 1] = g_.tobytes(); at['_GLOW'] = len(acc) - 1
                raw[i] = np.clip(np.round(q * 65535), 0, 65535).astype('<u2').tobytes(); acc[i].update(componentType=5123, normalized=True, type='VEC4'); acc[i].pop('min', None); acc[i].pop('max', None)
    for an in js.get('animations', []):
        for ch in an['channels']:
            i = an['samplers'][ch['sampler']]['output']
            if ch['target']['path'] == 'rotation' and acc[i]['componentType'] == 5126:
                raw[i] = np.round(np.frombuffer(raw[i], '<f4') * 32767).astype('<i2').tobytes(); acc[i].update(componentType=5122, normalized=True)
    thin(js, acc, raw); used = set()          # and motion: a track that every second key describes as well keeps every second key
    for me in js['meshes']:
        for p in me['primitives']:
            used |= set(p['attributes'].values()) | {p['indices']}
    used |= {s_['inverseBindMatrices'] for s_ in js.get('skins', [])} | {q for an in js.get('animations', []) for s_ in an['samplers'] for q in (s_['input'], s_['output'])}; new = {i: k for k, i in enumerate(sorted(used))}; raw = {new[i]: raw[i] for i in used}; js['accessors'] = acc = [acc[i] for i in sorted(used)]
    for me in js['meshes']:
        for p in me['primitives']:
            p['attributes'] = {k: new[v] for k, v in p['attributes'].items()}; p['indices'] = new[p['indices']]
    for s_ in js.get('skins', []):
        s_['inverseBindMatrices'] = new[s_['inverseBindMatrices']]
    for an in js.get('animations', []):
        for s_ in an['samplers']:
            s_['input'], s_['output'] = new[s_['input']], new[s_['output']]
    out, views = bytearray(), []
    for i, a in enumerate(acc):
        while len(out) % 4:
            out.append(0)
        v = {k: x for k, x in bvs[a['bufferView']].items() if k in ('byteStride', 'target')}; v.update(buffer=0, byteOffset=len(out), byteLength=len(raw[i])); views.append(v); out += raw[i]; a['bufferView'] = i
    while len(out) % 4:
        out.append(0)
    js['bufferViews'] = views; js['buffers'][0]['byteLength'] = len(out); jb = json.dumps(js, separators=(',', ':')).encode(); jb += b' ' * (-len(jb) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(jb) + len(out)) + struct.pack('<II', len(jb), 0x4E4F534A) + jb + struct.pack('<II', len(out), 0x004E4942) + bytes(out))


B_._pack = _pack


# ------------------------------------------------------------------ shared pieces

def part(m, name, M, bone, cols, mats, thr=40, only=None, wear=None):
    """Put a Sculta model (tools/art/sculta/cellar/<name>.glb) on a bone. cols / mats: {part name prefix: value}; a colour
    may be fn(point in the model's own space) -> colour. Returns the pieces."""
    if name not in _GLB:
        before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=os.path.join(CELLAR, name + '.glb')); bpy.context.view_layer.update(); got = []
        for ob in sorted((o for o in bpy.data.objects if o not in before and o.type == 'MESH'), key=lambda o: o.name):
            bm = bmesh.new(); bm.from_mesh(ob.data); bm.transform(ob.matrix_world); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
            bmesh.ops.dissolve_limit(bm, angle_limit=rad(1.0), verts=bm.verts, edges=bm.edges); bmesh.ops.triangulate(bm, faces=[x for x in bm.faces if len(x.verts) > 4])
            bm.verts.index_update(); got.append((ob.name, [v.co.copy() for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces])); bm.free()
        for o in [o for o in bpy.data.objects if o not in before]:
            bpy.data.objects.remove(o)
        _GLB[name] = got
    out = []
    for nm, vs, fs in _GLB[name]:
        key = next((k for k in sorted(cols, key=len, reverse=True) if nm.startswith(k)), None)
        if key is None or (only and not nm.startswith(only)):
            continue
        bm = bmesh.new(); bv = [bm.verts.new(v) for v in vs]
        for f in fs:
            bm.faces.new([bv[i] for i in f])
        c = cols[key]; pc = m._add(bm, c(vs[0]) if callable(c) else c, bone, mats.get(key, mats['']), None, thr, M)
        if callable(c):
            pc['vc'] = [c(v) for v in vs]
        out.append(pc)
    return out


def at(o, z, y):
    """Matrix that stands a model at o with its own +Z along z and +Y near y."""
    return Matrix.Translation(V(o)) @ frame_zy(z, y).to_4x4()


def cyc(t, a, b_, c, d):
    """0 before a, 1 from b to c, 0 after d."""
    return seg(t, a, b_) * (1 - seg(t, c, d))


def rope_belt(m, c, rx, ry, r, col, bone, n=20, wob=0.0, seed=1, mat='srfw_canvas', sag=0.0, k=5, knot=None):
    """A rope round a waist. (m.belt feels its way in from outside and would go round the arms as well.) sag: how far it hangs in front;
    knot: the angle it is tied at, with both ends hanging."""
    c = V(c); rnd = random.Random(seed); k0 = rnd.random() * 6; at_ = lambda a, dr=0.0, z=0.0: c + V((math.cos(a) * (rx + dr), math.sin(a) * (ry + dr), z + wob * math.sin(a * 2 + k0) - sag * (0.5 - 0.5 * math.sin(a)) ** 2))
    for lane, (dz, dr) in enumerate(((0.5, 0.0), (-0.5, 0.004))):
        m.tube([at_(a, dr, dz * r * 1.7) + V((0, 0, wob * lane * 0.4 * math.sin(a * 3))) for a in (math.tau * i / n for i in range(n + 1))], r, col if lane else dark(col, 0.78), bone, fuse=None, mat=mat, n=k, sub=1)
        if sag:
            m.pieces[-1]['vc'] = [mix(col, dark(col, 0.45), 0.5 + 0.5 * math.sin(math.atan2(v.y - c.y, v.x - c.x) * 34 + (v.z - c.z) * 60)) for v in m.pieces[-1]['v']]          # the lay of it
    if knot is not None:
        a = rad(knot); o = at_(a, r * 0.9); d = V((math.cos(a), math.sin(a), 0)); s_ = V((-d.y, d.x, 0)); m.ell(o, (r * 1.5, r * 2.0, r * 1.9), light(col, 0.08), bone, rot=(0, 0, knot), fuse=None, mat=mat, sub=1 if k < 4 else 2)
        for sg, L in ((1, 5.5), (-1, 3.8)):
            m.tube([o, o + s_ * sg * r * 1.9 + d * r * 0.9 - V((0, 0, r * 1.2)), o + s_ * sg * r * 2.2 + d * r * 0.7 - V((0, 0, r * L))], [r * 0.8, r * 0.75, r * 1.05], dark(col, 0.85), bone, fuse=None, mat=mat, n=5, sub=1)


def raw(m, v, f, vc, bone, mat, thr=180, away=None, toward=None):
    """An open shell of our own. away: every face looks away from this point; toward: every face looks along this way."""
    v = [V(x) for x in v]; F_ = []
    for q in f:
        n = Vector((0, 0, 0))
        for k in range(1, len(q) - 1):
            n += (v[q[k]] - v[q[0]]).cross(v[q[k + 1]] - v[q[0]])
        if n.length < 1e-12:
            continue
        w = (sum((v[i] for i in q), Vector((0, 0, 0))) / len(q) - V(away)) if away is not None else V(toward) if toward is not None else n
        F_.append(list(q) if n.dot(w) >= 0 else list(reversed(q)))
    vc = [tuple(c) for c in vc] if isinstance(vc[0], (tuple, list)) else [tuple(vc)] * len(v)
    pc = dict(v=v, f=F_, col=ONE if mat == LIT else vc[0], vc=vc, bone=bone, mat=mat, fuse=None, thr=thr, tint=0.0, aok=m.aok); m.pieces.append(pc)
    return pc


def grid(nu, nv, closed=False, drop=()):
    """Faces of a grid whose points run (i, j) -> i * (nv + 1) + j."""
    k = nu if closed else nu + 1
    return [(i * (nv + 1) + j, ((i + 1) % k) * (nv + 1) + j, ((i + 1) % k) * (nv + 1) + j + 1, i * (nv + 1) + j + 1) for i in range(nu) for j in range(nv) if (i, j) not in drop]


def eye3(m, p, r, d, bone, iris, scl, ti=0.64, pupil=0.5, n=12, lid=None, drop=0.3, tilt=0, bag=None, bagcol=None, lidmat='srfw_skin', imat='iris', blood=0, hl=0.17, slit=1.0, cup=False, few=False, back=None, shut=False, ink=C('#0b0910'), red=C('#b8261c'), dome=0.0):
    """An eye in layers: a shaded ball that darkens to its back, a dished iris painted (rim, dark, light) with the light pooled at
    the bottom, a pupil, one highlight. blood = how many veins. Lids as eyeball()'s."""
    p, d = V(p), V(d).normalized(); up = V((0, 0, 1)); up = (up - d * up.dot(d)).normalized(); s = d.cross(up)
    at_ = lambda th, a, k=1.0, sx=1.0: p + (d * math.cos(th) + (s * math.cos(a) * sx + up * math.sin(a)) * math.sin(th)) * r * k
    ring_ = lambda th, k=1.0, sx=1.0: [at_(th, math.tau * i / n, k, sx) for i in range(n)]; sh = [math.sin(math.tau * i / n) for i in range(n)]
    v, vc = [], []
    for th, c, q in (((ti * 0.94, mix(scl, C('#7a3a2a'), 0.45), 0.1), (ti * 1.3, scl, 0.22), (1.3, mix(scl, back[0], 0.45) if back else scl, 0.3), (1.75, back[1] if back else mix(scl, C('#4a3a58'), 0.6), 0.2), (2.35, back[2] if back else C('#2a2036'), 0))[:4 if cup else 5]):
        v += ring_(th); vc += [mix(c, C('#4a3a58'), q * (0.55 + 0.45 * x)) for x in sh]
    if shut:
        v.append(p - d * r * 0.985)
    raw(m, v, [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(3 if cup else 4) for k in range(n)] + ([(4 * n + k, 4 * n + (k + 1) % n, 5 * n) for k in range(n)] if shut else []), vc + ([vc[-1]] if shut else []), bone, 'gloss', away=p)
    tp = ti * pupil; rim, dk, lt = iris; lo = [0.5 - 0.5 * x for x in sh]
    v = ring_(ti, 1.015) + ring_(ti * 0.86, 1.0 + dome * 0.45) + ring_((ti * 0.8 + tp) / 2, 0.985 + dome * 0.95) + ring_(tp, 1.0 + dome * 1.1, slit); vc = [rim] * n + [mix(rim, dk, 0.6 + 0.4 * x) for x in lo] + [mix(dk, lt, x ** 1.4) for x in lo] + [mix(dk, lt, 0.1 + 0.55 * x) for x in lo]
    if few:
        v = v[:2 * n] + v[3 * n:]; vc = vc[:2 * n] + vc[3 * n:]
    raw(m, v, [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(2 if few else 3) for k in range(n)], vc, bone, imat, toward=d)
    raw(m, ring_(tp * 1.04, 1.012 + dome * 1.1, slit) + [p + d * r * (1.02 + dome * 1.45)], [(k, (k + 1) % n, n) for k in range(n)], ink, bone, 'gloss', toward=d)
    if hl:
        hn = 8 if few else 14 if n > 16 else 9; h = (d * 0.86 + up * 0.36 + V((0.26, 0, 0))).normalized(); a = h.orthogonal().normalized(); b_ = h.cross(a)
        raw(m, [p + h * r * (1.04 + dome * 1.1) + (a * math.cos(math.tau * k / hn) + b_ * math.sin(math.tau * k / hn)) * r * hl for k in range(hn)], [tuple(range(hn))], (1, 1, 1), bone, 'gloss', toward=h)
    for i in range(blood):
        a = math.tau * (i + 0.3 * math.sin(i * 7)) / blood; w = 0.045 if back else 0.09; K_ = 1.012 if n < 17 else 1.026; at_ = (lambda th, a, k=1.0, sx=1.0, f_=at_: f_(th, a, max(k, K_), sx)) if n > 16 and not i else at_; q = [at_(1.95 if back else 1.7, a - w, 1.012), at_(1.95 if back else 1.7, a + w, 1.012), at_(1.4 if back else 1.2, a + 0.1 + w * 0.5, 1.014), at_(1.4 if back else 1.2, a + 0.1 - w * 0.5 if back else a + 0.03, 1.014), at_(ti * (1.25 + 0.2 * (i % 2) if back else 1.12), a - 0.05, 1.012)]
        raw(m, q, [(0, 1, 2, 3), (3, 2, 4)], red, bone, 'gloss', away=p)
    if lid is not None:
        for sgn, dr in ((1, drop), (-1, bag)):
            if dr is None:
                continue
            nn = Matrix.Rotation(rad(tilt), 3, d) @ (up * sgn); ed = math.degrees(math.acos(max(-1.0, min(1.0, 1 - 2 * dr)))); R_ = r * 1.17
            prof = [(0.0, R_ * math.cos(rad(ed)) + r * 0.05)] + [(R_ * math.sin(rad(ed * (1 - i / 3))), R_ * math.cos(rad(ed * (1 - i / 3)))) for i in range(4)]
            m.lathe(prof, bagcol if sgn < 0 and bagcol else lid, bone, base=p - d * r * 0.03, axis=nn, n=max(8, n), mat=lidmat, thr=60)


def place(m, pose, bone, head, z, y):
    """The local pose that puts `bone` with its head at `head`, its rest +Z along z and its rest +Y near y, whatever its parents do."""
    par = m.bones[bone][1]; Mp = _wm(m, pose, par); W = Matrix.Translation(V(head)) @ frame_zy(z, y).to_4x4(); L = Mp.inverted() @ W; o = m.bones[bone][0] - m.bones[par][0]; t = L.to_translation() - o; e = _eul(L.to_3x3().normalized())
    return P(tuple(t), e)


def maw(m, group, cx, mz, mh, half, bone, dark_, edge, lip, lipl, lipmat, r, y0=-1.6, n=12, mat='gloss', teeth=None, off=0.006):
    """A mouth laid on the finished skin: a dark cavity with a round lip all the way. mz(x) its middle line, mh(x) its half height."""
    def run(skins):
        q = lambda x, k, d: (lambda h: h[0] + h[1] * d)(skins[group].cast(V((cx + x, y0, mz(x) + mh(x) * k)), V((0, 1, 0)), -y0 + 0.4)); X = [-half + 2 * half * i / n for i in range(n + 1)]; v, vc = [], []
        for x in X:
            for k, c in ((-1, 0.5), (-0.45, 0.0), (0.45, 0.0), (1, 0.15)):
                v.append(q(x, k, off)); vc.append(mix(dark_, edge, c))
        raw(m, v, grid(n, 3), vc, bone, mat, toward=(0, -1, 0.05)); ring_ = [q(x, 1.0, 0.002) for x in X] + [q(x, -1.0, 0.002) for x in reversed(X)][1:-1]; k_ = len(ring_); v, vc = [], []
        for i, p in enumerate(ring_):
            t_ = (ring_[(i + 1) % k_] - ring_[i - 1]).normalized(); o_ = V((0, -1, 0)); s_ = t_.cross(o_).normalized()
            for j in range(5):
                a = math.tau * j / 5; v.append(p + (s_ * math.cos(a) + o_ * math.sin(a)) * r); vc.append(mix(lip, lipl, 0.7 if math.sin(a) > 0.5 else 0.0))
        raw(m, v, [(i * 5 + j, i * 5 + (j + 1) % 5, ((i + 1) % k_) * 5 + (j + 1) % 5, ((i + 1) % k_) * 5 + j) for i in range(k_) for j in range(5)], vc, bone, lipmat)
        if teeth:
            teeth(q)
    m.later(run)


def band(m, group, pts, w, mat, vc, th=0.01, nv=4, step=0.06, u0=-0.5, u1=0.5, lift=None):
    """A wide strip laid on the finished skin, bending with it both ways. vc(t, u) -> colour; w a width or fn(t)."""
    def run(skins):
        sk = skins[group]; P_ = _resample([V(p) for p in pts], step); H = [sk.near(p) for p in P_]; v, cs, W_ = [], [], []; n = len(H) - 1; ww = w if callable(w) else (lambda t: w)
        for i, (loc, nn, wt, _) in enumerate(H):
            t = (H[min(i + 1, n)][0] - H[max(i - 1, 0)][0]).normalized(); s_ = t.cross(nn).normalized() * ww(i / n)
            for j in range(nv + 1):
                u = u0 + (u1 - u0) * j / nv; a, b_, c_, _ = sk.near(loc + s_ * u); v.append(a + b_ * (th if 0 < j < nv or nv < 2 else -0.004) * (lift(u) if lift else 1)); cs.append(vc(i / n, u)); W_.append(c_)
        pc = raw(m, v, grid(n, nv), cs, 'root', mat, thr=60); q = pc['f'][len(pc['f']) // 2]; nn = (v[q[1]] - v[q[0]]).cross(v[q[2]] - v[q[0]])
        if nn.dot(H[n // 2][1]) < 0:
            pc['f'] = [list(reversed(f)) for f in pc['f']]
        pc['w'] = W_
    m.later(run)


def blot(m, group, p, r, col, mat, bone=None, n=8, seed=1, lift=0.006, rise=0.006, edge=None, stretch=1.0, turn=0.0, d=None):
    """A scab, a smear, a knot: a low ragged plate with a crisp edge, laid on the finished skin. Paint on the skin itself is as
    coarse as its triangles; this is not."""
    def run(skins):
        sk = skins[group]; h = sk.cast(V(p) + V(d) * 0.3, -V(d), 0.9) if d is not None else sk.near(p); o, nn, wt, _ = h; rn = random.Random(seed); a_ = nn.orthogonal().normalized(); b2 = nn.cross(a_); v, vc, ws = [o + nn * (lift + rise)], [col], [wt]
        for i in range(n):
            a = math.tau * i / n; q = r * (0.62 + 0.55 * rn.random()); x, y = math.cos(a) * q * stretch, math.sin(a) * q; c_, s_ = math.cos(rad(turn)), math.sin(rad(turn)); x, y = x * c_ - y * s_, x * s_ + y * c_
            l2, n2, w2, _ = sk.near(o + a_ * x + b2 * y); v.append(l2 + n2 * lift * 0.4); vc.append(edge or dark(col, 0.75)); ws.append(w2)
        pc = raw(m, v, [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)], vc, 'root', mat, toward=nn); pc['w'] = ws
    m.later(run)


def normals_of(m, g):
    """The skin's own normals, for paint that knows up from down: read box['n'] inside a pattern."""
    box = {}

    def fn(P_, N_):
        box['n'] = N_; return np.zeros(len(P_))
    m.sculpt(g, fn); return box


def point(m, pose, bone, child, to):
    """Turn `bone` so that `child` lies in the direction of the world point `to` (limbs laid on a floor, one after another)."""
    par = m.bones[bone][1]; Mp = _wm(m, pose, par) if par else Matrix.Identity(4); o = pose.get(bone) or _ID; off = m.bones[bone][0] - (m.bones[par][0] if par else V((0, 0, 0))); H = Mp @ (off + V(o[0:3]))
    a = (child if isinstance(child, Vector) else m.bones[child][0]) - m.bones[bone][0]; want = Mp.to_3x3().normalized().inverted() @ (V(to) - H); e = _eul(a.rotation_difference(want).to_matrix()); pose[bone] = [o[0], o[1], o[2], e[0], e[1], e[2], 1, 1, 1]; return pose


def leafs(m, base, d, side, L, w, col, bones, curl=0.5, wave=0.02, nv=6, rib=None, stalk=0.18, seed=1, notch=0.0, fold=0.25, th=0.014, mat='srfw_leaf'):
    """monlib_b.leaf3 with one clean vein and no checker in the paint: a big smooth leaf that reads as one."""
    base, d, side = V(base), V(d).normalized(), V(side); side = (side - d * side.dot(d)).normalized(); up = side.cross(d).normalized(); ph = random.Random(seed).uniform(0, 6); XS = (-1, -0.55, -0.1, 0.1, 0.55, 1)

    def wd(v):
        if v < stalk:
            return 0.12
        k = (v - stalk) / (1 - stalk); return max(0.02, math.sin(math.pi * min(1, k * 0.93 + 0.07)) ** 0.62 * (1 - 0.35 * k)) * (1 - notch * (0.5 + 0.5 * math.cos(k * 20)))

    def fn(u, v):
        x = XS[int(round(u * 5))]; p = base + (d * (v - 0.28 * curl * v ** 3) - V((0, 0, 1)) * (0.42 * curl * v ** 2.2)) * L
        return p + side * x * w * wd(v) + up * (abs(x) * fold * w * wd(v) + wave * math.sin(v * 9 + ph + x * 2) * abs(x) * (v > stalk))

    def vc(u, v):
        x = abs(XS[int(round(u * 5))]); return (rib or light(col, 0.42)) if x < 0.2 or v < stalk * 0.8 else mix(dark(col, 0.55), light(col, 0.18), min(1, v * 0.75 + x * 0.35))
    return m.sheet(fn, 5, nv, th, col, bones[0], mat=mat, vc=vc, wfn=lambda u, v: {bones[0]: 1 - min(1, max(0, v * 2 - 0.4)), bones[-1]: min(1, max(0, v * 2 - 0.4))} if len(bones) > 1 else {bones[0]: 1.0}, thr=180)


def tally(m):
    def run(skins):
        d = {}
        for p in m.pieces:
            if not p['fuse']:
                k = (p['bone'], p['mat']); n = sum(len(f) - 2 for f in p['f']); d.setdefault(k, []).append(n)
        print('MONB tally', m.name, sorted(((sum(v), len(v), k) for k, v in d.items()), reverse=True)[:26])
    if os.environ.get('TALLY'):
        m.later(run)


def _cr(P_, i, t):
    p0, p1, p2, p3 = P_[max(0, i - 1)], P_[i], P_[i + 1], P_[min(len(P_) - 1, i + 2)]
    return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t)


def grad(stops, k):
    for (a, x), (b_, y) in zip(stops, stops[1:]):
        if k <= b_:
            return mix(x, y, max(0.0, (k - a) / max(1e-6, b_ - a)))
    return stops[-1][1]


def limb(m, group, pts, radii, bones, stops, mat, n=8, step=0.06, root=None, flare=1.8, nodes=(), node=None, hairs=0, hair=None, collar=None, tip=None, seed=1, soft=0.05, deep=0.055):
    """A shoot that grows out of a finished skin: rings along a curve, each with its own weight and paint. pts start on the skin.
    root: the bone of the body. The first ring sits `deep` inside it along the skin's own normal and stays on the body's bone, so no
    bend can pull the end out; the next rings hand over. nodes: places (0..1) with a swollen ring, buds of root hair round them.
    collar (edge, face, dark): the skin torn up round the root in jagged flaps. tip: radius of a cup at the far end."""
    def run(skins):
        rn = random.Random(seed); P0 = [V(p) for p in pts]; R0 = list(radii); s0 = 0.0
        if root:
            o, nn, _, _ = skins[group].near(P0[0]); P0 = [o - nn * deep, o] + P0[1:]; R0 = [radii[0] * flare * 0.9, radii[0] * flare] + R0[1:]; s0 = deep
        D = []          # a dense walk along the curve: (length so far, point, radius)
        for i in range(len(P0) - 1):
            for j in range(12):
                t = j / 12; D.append((_cr(P0, i, t), R0[i] + (R0[i + 1] - R0[i]) * (t if not (root and i == 1) else 1 - (1 - t) ** 2.4)))
        D.append((P0[-1], R0[-1])); S = [0.0]
        for a, b_ in zip(D, D[1:]):
            S.append(S[-1] + (b_[0] - a[0]).length)
        L = S[-1]; J = [S[min(range(len(D)), key=lambda q: (D[q][0] - m.bones[bn][0]).length)] for bn in bones]

        def at_(s):
            q = min(len(S) - 2, max(0, next((k for k in range(len(S) - 1) if S[k + 1] >= s), len(S) - 2))); t = (s - S[q]) / max(1e-9, S[q + 1] - S[q]); return D[q][0].lerp(D[q + 1][0], t), D[q][1] + (D[q + 1][1] - D[q][1]) * t
        ND = [s0 + (L - s0) * k for k in nodes]; C_ = [0.0] + ([s0, s0 + 0.03] if root else [])
        while C_[-1] + step * 1.4 < L:
            C_.append(C_[-1] + step)
        C_.append(L); C_ = [s for s in C_ if s in (0.0, L) or s <= s0 + 0.03 or all(abs(s - q) > step * 0.62 for q in ND)] + [q + d for q in ND for d in (-0.02, 0.0, 0.02)]; C_.sort()

        def wt(s):
            w = {bones[0]: 1.0}
            for bn, j in list(zip(bones, J))[1:]:
                k = float(sstep(np.array(s), j - soft, j + soft)); w = {**{x: y * (1 - k) for x, y in w.items()}, bn: k}
            if root:
                k = 1.0 if s <= s0 + 0.031 else 0.55 if s <= s0 + 0.031 + step * 1.05 else 0.2 if s <= s0 + 0.031 + step * 2.1 else 0.0; w = {x: y * (1 - k) for x, y in w.items()}; w[root] = w.get(root, 0) + k
            return {x: y for x, y in w.items() if y > 0.01}
        v, vc, ws = [], [], []; nrm = None; rows = []
        for q, s in enumerate(C_):
            p, r = at_(s); t = (at_(min(L, s + 0.012))[0] - at_(max(0, s - 0.012))[0]).normalized(); nrm = t.orthogonal().normalized() if nrm is None else (nrm - t * nrm.dot(t)).normalized(); bi = t.cross(nrm); nd = next((k for k in ND if abs(s - k) < 1e-6), None); near_ = any(abs(abs(s - k) - 0.02) < 1e-6 for k in ND)
            if nd is not None:
                r = r * 1.24 + 0.004
            c = grad(stops, max(0.0, (s - s0) / (L - s0))); c = mix(c, node or dark(c, 0.6), 0.75) if nd is not None else dark(c, 0.8) if near_ else c; rows.append((s, p, t, nrm, bi, r))
            for k in range(n):
                a = math.tau * (k + 0.5 * (q % 2)) / n; j = 1 + 0.09 * math.sin(k * 2.3 + q * 1.7 + seed); v.append(p + (nrm * math.cos(a) + bi * math.sin(a)) * r * j); vc.append(tuple(x * (1 + 0.16 * math.sin(k * 1.9 + seed) * (0.6 + 0.4 * math.sin(q * 0.9))) for x in c)); ws.append(wt(s))
        nr = len(C_); f = []
        for i in range(nr - 1):
            for k in range(n):
                a, b_, c, d = i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k; f += [(a, b_, d), (b_, c, d)] if i % 2 == 0 else [(a, b_, c), (a, c, d)]
        s, p, t, a_, b2, r = rows[-1]
        if tip:          # opens into a cup that holds something
            for k2, (h, rr) in enumerate(((0.35, 0.72), (0.95, 1.0))):
                for k in range(n):
                    a = math.tau * (k + 0.5 * ((nr + k2) % 2)) / n; v.append(p + t * tip * h * (1 + (0.22 * (k % 2) if k2 else 0)) + (a_ * math.cos(a) + b2 * math.sin(a)) * tip * rr); vc.append(mix(stops[-1][1], node or stops[-1][1], 0.35 * k2)); ws.append(wt(L))
                o2 = (nr + k2 - 1) * n; f += [q for k in range(n) for q in (((o2 + k, o2 + (k + 1) % n, o2 + n + k), (o2 + (k + 1) % n, o2 + n + (k + 1) % n, o2 + n + k)) if (nr + k2 - 1) % 2 == 0 else ((o2 + k, o2 + (k + 1) % n, o2 + n + (k + 1) % n), (o2 + k, o2 + n + (k + 1) % n, o2 + n + k)))]
        else:
            v.append(p + t * r * 0.7); vc.append(stops[-1][1]); ws.append(wt(L)); f += [((nr - 1) * n + k, (nr - 1) * n + (k + 1) % n, len(v) - 1) for k in range(n)]
        pc = dict(v=v, f=f, col=stops[-1][1], vc=vc, bone=bones[0], mat=mat, fuse=None, thr=180, tint=0.0, aok=m.aok, w=ws); m.pieces.append(pc)
        for q in ND:          # root hairs round the swellings
            s, p, t, a_, b2, r = min(rows, key=lambda x: abs(x[0] - q))
            for k in range(hairs):
                a = rn.uniform(0, math.tau); d = (a_ * math.cos(a) + b2 * math.sin(a)); e = p + d * (r + rn.uniform(0.03, 0.065)) + t * rn.uniform(-0.03, 0.02) - V((0, 0, 0.012)); m.cone(p + d * r * 0.8, e, 0.0075, 0.001, hair or stops[-1][1], bones[0], n=3, mat=mat, cap=False); m.pieces[-1].update(w=[wt(s)] * len(m.pieces[-1]['v']), tint=0.0)
        if collar:
            sk = skins[group]; a_ = nn.orthogonal().normalized(); b2 = nn.cross(a_); R_ = radii[0] * flare; N = 10; cv, cc, cw = [], [], []; edge, face, drk = collar; lean = (P0[2] - o).normalized()
            for row, (rr, h, c) in enumerate(((1.75, -0.004, face), (1.42, 0.02, face), (1.3, 0.05, edge), (1.0, 0.004, drk))):
                for k in range(N):
                    a = math.tau * k / N; j = 1 + 0.16 * math.sin(k * 2.7 + seed); up = (0.35 + 0.95 * rn.random() if k % 2 else 0.12) if row == 2 else 1.0; q = o + (a_ * math.cos(a) + b2 * math.sin(a)) * R_ * rr * j * (1 + (0.18 if row == 2 and k % 2 else 0)); l2, n2, w2, c2 = sk.near(q); cv.append(l2 + n2 * h * up); cc.append(mix(c2, c, 0.0 if row == 0 else 0.7)); cw.append({root: 1.0})
            pc = raw(m, cv, [((i * N + k), i * N + (k + 1) % N, (i + 1) * N + (k + 1) % N, (i + 1) * N + k) for i in range(3) for k in range(N)], cc, root, 'srfw_stone_smooth', thr=50); ff = []          # the outside looks away from the root, the inside at it
            for q in pc['f']:
                ctr = sum((V(cv[x]) for x in q), Vector((0, 0, 0))) / 4; w = (V(cv[q[1]]) - V(cv[q[0]])).cross(V(cv[q[2]]) - V(cv[q[0]])); ff.append(q if w.dot(nn + (ctr - o) * (4 if min(q) < 2 * N else -4)) > 0 else list(reversed(q)))
            pc['f'] = ff; pc['w'] = cw
    m.later(run)


def lidrim(m, p, r, d, bone, col, th=0.62, wide=0.42, span=80, tilt=0.0, low=False, drop=0.0, mat='srfw_stone_smooth', n=8, fat=0.13):
    """A lid as a thin rim that hugs the iris: a crescent over it (or under it), rolled at its edge. Nothing of the eye's back is hidden,
    and an eye that turns keeps its light. drop: how far it comes down over the iris at its middle (0 clear, 1 to the pupil's middle)."""
    p, d = V(p), V(d).normalized(); up = V((0, 0, 1)); up = (up - d * up.dot(d)).normalized(); s = d.cross(up); sg = -1 if low else 1; v, vc = [], []
    for i in range(n + 1):
        u = -1 + 2 * i / n; a = rad(90 * sg + tilt + u * span); f = max(0.0, 1 - u * u); e = th * (1 - drop * f ** 0.7); w = wide * f ** 0.8 + 0.03
        for j, (k, h) in enumerate(((0.0, 1.03), (0.12, 1.0 + fat), (0.6, 1.0 + fat * 0.8), (1.0, 0.99))):
            t = e + w * k; v.append(p + (d * math.cos(t) + (s * math.cos(a) + up * math.sin(a)) * math.sin(t)) * r * (1 + (h - 1) * (0.35 + 0.65 * f ** 0.5))); vc.append(mix(dark(col, 0.45), light(col, 0.12), (0.0, 0.75, 1.0, 0.25)[j]))
    raw(m, v, grid(n, 3), vc, bone, mat, away=p)


def watch(m, pose, eyes, to, k=1.0, cap=70):
    """Turn every eye {bone: the way it looks at rest} to the world point `to`, whatever the body does (k = how far)."""
    for bn, d in eyes.items():
        par = m.bones[bn][1]; Mp = _wm(m, pose, par); o = pose.get(bn) or _ID; H = Mp @ (m.bones[bn][0] - m.bones[par][0] + V(o[0:3])); want = (Mp.to_3x3().normalized().inverted() @ (V(to) - H)).normalized(); q = V(d).normalized().rotation_difference(want); ang = math.degrees(q.angle); kk = k(bn) if callable(k) else k
        q = Quaternion().slerp(q, min(1.0, cap / max(ang, 1e-3))); base = Euler([rad(x) for x in o[3:6]], 'XYZ').to_quaternion(); e = _eul(base.slerp(q, kk).to_matrix()); pose[bn] = [o[0], o[1], o[2], e[0], e[1], e[2], o[6], o[7], o[8]]
    return pose


def cork(m, group, p, r, seed, cols, mat, d=None, stretch=1.3, turn=0.0, n=13, rise=0.013):
    """A corky patch grown on a skin: a dark crack all round, a lifted rolled lip, a worn sunken middle. cols (crack, lip, middle)."""
    def run(skins):
        sk = skins[group]; h = sk.cast(V(p) + V(d) * 0.3, -V(d), 0.9) if d is not None else sk.near(p); o, nn, wt, _ = h; rn = random.Random(seed); a_ = nn.orthogonal().normalized(); b2 = nn.cross(a_); J = [0.7 + 0.6 * rn.random() for _ in range(n)]; J = [(J[i] * 3 + J[i - 1] + J[(i + 1) % n]) / 5 for i in range(n)]; v, vc, ws = [], [], []; ck, lp, md = cols
        for k, z, c in ((1.16, -0.003, ck), (1.0, rise, lp), (0.82, rise * 0.75, mix(lp, md, 0.6)), (0.42, rise * 0.1, md)):
            for i in range(n):
                a = math.tau * i / n; q = r * J[i] * k * (1 + (0.1 * rn.uniform(-1, 1) if k < 0.9 else 0)); x, y = math.cos(a) * q * stretch, math.sin(a) * q; c_, s_ = math.cos(rad(turn)), math.sin(rad(turn)); l2, n2, w2, c2 = sk.near(o + a_ * (x * c_ - y * s_) + b2 * (x * s_ + y * c_)); v.append(l2 + n2 * (z + (rn.uniform(-0.003, 0.004) if z > 0.005 else 0))); vc.append(tuple(x_ * rn.uniform(0.85, 1.15) for x_ in (mix(c2, c, 0.75) if k > 1.1 else c))); ws.append(w2)
        v.append(o + nn * rise * 0.45); vc.append(light(md, 0.1)); ws.append(wt)
        pc = raw(m, v, [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(3) for k in range(n)] + [(3 * n + k, 3 * n + (k + 1) % n, 4 * n) for k in range(n)], vc, 'root', mat, toward=nn); pc['w'] = ws
    m.later(run)


def flake(m, group, p, r, seed, col, edge, dk, mat, stretch=1.5, turn=0.0, n=9, rise=0.035):
    """A scale of skin coming away: torn outline, still fast on one side, standing off on the other with the dark under it."""
    def run(skins):
        sk = skins[group]; o, nn, wt, _ = sk.near(p); rn = random.Random(seed); a_ = nn.orthogonal().normalized(); b2 = nn.cross(a_); ct, st = math.cos(rad(turn)), math.sin(rad(turn)); J = [rn.uniform(0.62, 1.25) for _ in range(n)]; a0 = rn.uniform(0, 6.28); v, vc, ws = [], [], []
        for k, up, c in ((1.12, 0, None), (0.9, 0, dk), (1.0, 1, edge), (0.93, 1.12, col), (0.45, 0.45, col)):
            for i in range(n):
                a = math.tau * i / n; lift = max(0.0, 0.25 + 0.75 * math.cos(a - a0)) ** 1.3; q = r * k * (J[i] if k > 0.5 else 1); x, y = math.cos(a) * q * stretch, math.sin(a) * q; l2, n2, w2, c2 = sk.near(o + a_ * (x * ct - y * st) + b2 * (x * st + y * ct)); v.append(l2 + n2 * (0.002 + rise * lift * up if k != 1.12 else -0.003)); vc.append(mix(c2, dk, 0.45 * min(1, lift * 2)) if c is None else mix(c2, c, 0.35 + 0.65 * min(1, lift * 1.6)) if c is not dk else mix(c2, dk, min(1, lift * 3))); ws.append(w2)
        v.append(o + nn * 0.006); vc.append(mix(sk.near(p)[3], col, 0.4)); ws.append(wt)
        pc = raw(m, v, [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(4) for k in range(n)] + [(4 * n + k, 4 * n + (k + 1) % n, 5 * n) for k in range(n)], vc, 'root', mat, thr=40); pc['w'] = ws; q = pc['f'][0]
        if (v[q[1]] - v[q[0]]).cross(v[q[2]] - v[q[0]]).dot(nn) < 0:
            pc['f'] = [list(reversed(z)) for z in pc['f']]
    m.later(run)


def curl(m, group, p, r, seed, col, edge, flesh, dk, mat, stretch=1.4, turn=0.0, n=8, rise=0.06, th=0.014):
    """A big piece of peel coming away: fast on one side, curled up on the other, as thick as peel is, with its cream underside and the dark beneath it."""
    def run(skins):
        sk = skins[group]; o, nn, wt, _ = sk.near(p); rn = random.Random(seed); a_ = nn.orthogonal().normalized(); b2 = nn.cross(a_); ct, st = math.cos(rad(turn)), math.sin(rad(turn)); J = [rn.uniform(0.75, 1.2) for _ in range(n)]; a0 = rn.uniform(0, 6.28); v, vc, ws = [], [], []
        for k, up, t, c in ((1.14, 0, 0, None), (0.8, 0, 0, dk), (0.96, 0.92, 0, flesh), (1.03, 1.0, 0.6, edge), (0.9, 0.96, 1, col), (0.45, 0.3, 0.8, col)):
            for i in range(n):
                a = math.tau * i / n; lift = max(0.0, 0.2 + 0.8 * math.cos(a - a0)) ** 1.4; q = r * k * (J[i] if k > 0.5 else 1) * (1 - 0.14 * lift * up); x, y = math.cos(a) * q * stretch, math.sin(a) * q; l2, n2, w2, c2 = sk.near(o + a_ * (x * ct - y * st) + b2 * (x * st + y * ct))
                v.append(l2 + n2 * (-0.003 if c is None else 0.002 + rise * lift * up + th * t * min(1, 0.25 + lift * 2))); vc.append(mix(c2, dk, 0.55 * min(1, lift * 2)) if c is None else mix(c2, c, min(1, lift * 3)) if c in (dk, flesh) else mix(c2, c, 0.4 + 0.6 * min(1, lift * 1.6))); ws.append(w2)
        v.append(o + nn * 0.01); vc.append(mix(sk.near(p)[3], col, 0.4)); ws.append(wt)
        pc = raw(m, v, [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(5) for k in range(n)] + [(5 * n + k, 5 * n + (k + 1) % n, 6 * n) for k in range(n)], vc, 'root', mat, thr=80); pc['w'] = ws; q = pc['f'][0]
        if (v[q[1]] - v[q[0]]).cross(v[q[2]] - v[q[0]]).dot(nn) < 0:
            pc['f'] = [list(reversed(z)) for z in pc['f']]
    m.later(run)


def spudeye(m, group, p, r, rim, dk, mat, turn=0.0, stretch=1.55, n=6, bud=None, d=None):
    """An eye of a potato big enough to read from the ceiling: one swollen brow, the dark tucked in a crescent under it, and a slope that
    climbs back into the skin without an edge. bud: the shoot that sits in the crease."""
    def run(skins):
        sk = skins[group]; h = sk.cast(V(p) + V(d) * 0.3, -V(d), 0.9) if d is not None else sk.near(p); o, nn, wt, _ = h; up = V((0, 0, 1)); up = up - nn * up.dot(nn); up = up.normalized() if up.length > 0.2 else nn.orthogonal().normalized(); sd = up.cross(nn); c_, s_ = math.cos(rad(turn)), math.sin(rad(turn)); a_, b2 = sd * c_ + up * s_, up * c_ - sd * s_; v, vc, ws = [], [], []
        for y0, y1, z, c, q in ((-1.0, -0.25, -0.003, None, 0), (-0.3, -0.26, 0.003, dk, 0.35), (0.42, -0.31, 0.004, dk, 1.0), (0.5, -0.34, 0.17, rim, 0.35), (0.84, -0.42, 0.22, rim, 0.6), (1.28, -0.5, -0.003, None, 0)):          # rows from the foot of the slope up over the brow; every one bows with it
            for i in range(n + 1):
                x = -1 + 2 * i / n; e = max(0.0, 1 - x * x) ** 0.5; k = e ** 0.8; w = stretch * (1.06 if c is None or c is rim else 0.94); y = y1 + (y0 - y1) * k + 0.05 * math.sin(i * 2.3 + r * 90) * (c is rim); l2, n2, w2, c2 = sk.near(o + a_ * (x * r * w) + b2 * (y * r)); v.append(l2 + n2 * (z * r * k + 0.004 * k if z > 0.1 else z if z < 0 else z * k)); vc.append(c2 if c is None else mix(c2, c, q * min(1, k * 1.25))); ws.append(w2)
        pc = raw(m, v, grid(5, n), vc, 'root', mat, toward=nn, thr=180); pc['w'] = ws; pc['vn'] = [sk.near(q)[1] if i <= n or i >= 5 * (n + 1) else None for i, q in enumerate(v)]
        if bud:
            q = o + b2 * 0.1 * r + a_ * 0.25 * r - nn * 0.012; e = q + nn * r * 0.75 + a_ * r * 0.5; t_ = e + up * r * 0.75 + a_ * r * 0.1; m.tube([q, e, t_], [r * 0.2, r * 0.23, r * 0.04], bud, 'root', fuse=None, mat=mat, n=4, sub=1); m.pieces[-1].update(w=[wt] * len(m.pieces[-1]['v'])); m.pieces[-1]['vc'] = [mix(bud, C('#cfe07a'), max(0.0, min(1.0, (u - e).dot(up) / (r * 0.6)))) for u in m.pieces[-1]['v']]
    m.later(run)


def scab(m, group, p, r, seed, cols, mat, turn=0.0, rise=0.016, d=None, n=12, stretch=1.3):
    """Russeting: one low corky swelling, ragged at its rim and let go in two or three places, with the cracks drawn on it. cols (crack, cork, worn)."""
    def run(skins):
        sk = skins[group]; h = sk.cast(V(p) + V(d) * 0.3, -V(d), 0.9) if d is not None else sk.near(p); o, nn, wt, _ = h; rn = random.Random(seed); a_ = nn.orthogonal().normalized(); b2 = nn.cross(a_); ct, st = math.cos(rad(turn)), math.sin(rad(turn)); g = lambda x, y: sk.near(o + a_ * (x * ct - y * st) + b2 * (x * st + y * ct)); v, vc, ws = [], [], []
        J = [rn.uniform(0.62, 1.22) for _ in range(n)]; J = [(J[i] * 3 + J[i - 1] + J[(i + 1) % n]) / 5 for i in range(n)]; up = [0.0] * n
        for k in rn.sample(range(0, n, 3), 3):          # where the edge has let go
            for j, q in ((-1, 0.4), (0, 1.0), (1, 0.55)):
                up[(k + j) % n] = max(up[(k + j) % n], q)
        for f_, z, c, q in ((1.16, 0.0, None, 0), (0.97, 0.15, cols[0], 0.45), (1.0, 0.6, cols[2], 0.45), (0.8, 1.0, cols[1], 0.5), (0.42, 0.75, cols[1], 0.6)):
            for i in range(n):
                a = math.tau * i / n; e = r * f_ * (1 + (J[i] - 1) * min(1, f_ * 1.1)); l2, n2, w2, c2 = g(math.cos(a) * e * stretch, math.sin(a) * e); t_ = up[i] if 0.9 < f_ < 1.05 else 0.35 * up[i] if f_ == 0.8 else 0
                v.append(l2 + n2 * (-0.003 if c is None else 0.002 if c is cols[0] else rise * z * rn.uniform(0.8, 1.2) + r * 0.12 * t_)); vc.append(c2 if c is None else mix(c2, c if not (c is cols[1] and (i * 7 + seed) % 5 < 2) else mix(cols[1], cols[2], 0.5), q)); ws.append(w2)
        c0 = g(0, 0); v.append(c0[0] + c0[1] * rise * 0.9); vc.append(mix(c0[3], cols[2], 0.6)); ws.append(c0[2]); m_ = 4 * n
        pc = raw(m, v, [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(4) for k in range(n)] + [(m_ + k, m_ + (k + 1) % n, 5 * n) for k in range(n)], vc, 'root', mat, toward=nn, thr=180); pc['w'] = ws
        nd = [(0.12 * math.cos(q), 0.1 * math.sin(q)) for q in (rn.random() * 6,)] ; a0 = rn.random() * math.tau; mid = [(0.42 * math.cos(a0 + q + rn.uniform(-0.2, 0.2)), 0.42 * math.sin(a0 + q)) for q in (0, 2.0, 4.1)]          # cracks: three from the middle, each forking on its way to the rim
        far = lambda i, dq: (0.93 * math.cos(math.atan2(mid[i][1], mid[i][0]) + dq), 0.93 * math.sin(math.atan2(mid[i][1], mid[i][0]) + dq)); SEG = [(nd[0], mid[i], 0.02, 0.036) for i in range(3)] + [(mid[i], far(i, dq), 0.036, 0.012) for i in range(3) for dq in (rn.uniform(0.35, 0.6), -rn.uniform(0.3, 0.55))]
        for (x0, y0), (x1, y1), w0, w1 in SEG:
            dx, dy = x1 - x0, y1 - y0; L = math.hypot(dx, dy); px, py = -dy / L, dx / L; j = rn.uniform(-0.09, 0.09); cv, cw = [], []
            for x, y, w_ in ((x0, y0, w0), ((x0 + x1) / 2 + px * j, (y0 + y1) / 2 + py * j, (w0 + w1) / 2), (x1, y1, w1)):
                for sg in (-1, 1):
                    l2, n2, w2, _ = g((x + px * w_ * sg) * r * stretch, (y + py * w_ * sg) * r); cv.append(l2 + n2 * (rise * 1.3 + 0.002)); cw.append(w2)
            pc = raw(m, cv, grid(2, 1), cols[0], 'root', mat, toward=nn); pc['w'] = cw
    m.later(run)


def cabbage(m, o, d, n, L, w, col, bones, arch=0.6, cup=0.45, wave=0.05, tear=(), wide=0.55, tip=0.35, rim=C('#cbe25a'), rib=C('#e2efb0'), seed=1, rows=6, mat='srfw_skin', stalk=0.16, brown=0.0, lite=False):
    """A leaf that was grown: a round outline, a raised midrib, a blade cupped across and bent along, a bright rim, a real tear or two. d runs
    along it, n is the way its face looks; tear: (side, place along it, depth). The back is a cheaper leaf on the same outline."""
    o, d, n = V(o), V(d).normalized(), V(n); n = (n - d * n.dot(d)).normalized(); side = d.cross(n); ph = seed * 1.7; vs = [i / rows for i in range(rows + 1)]; vs = [0.0, 0.1] + vs[1:-1] + [0.93, 1.0]
    for _, t, _ in tear:
        vs = [v for v in vs if abs(v - t) > 0.07] + [t - 0.035, t, t + 0.035]
    vs = sorted(set(vs)); NV = len(vs) - 1
    def wd(v):
        k = v / wide if v < wide else 1 - (v - wide) / (1 - wide) * (1 - tip * 0.2); return max(0.0, (stalk + (1 - stalk) * math.sin(math.pi / 2 * k) ** 0.9) if v < wide else math.sin(math.pi / 2 * max(0.0, k)) ** (0.55 + tip)) * (1.0 if v < 1 else 0.35)
    def pt(x, v, lift=0.0):
        a = arch * v; c = o + (d * (math.sin(a) / arch) + n * ((math.cos(a) - 1) / arch)) * L; nl = n * math.cos(a) + d * math.sin(a); ww = w * wd(v); ax = abs(x)
        for sg, t, dp in tear:
            if x * sg > 0.5 and abs(v - t) < 0.001:
                ww *= 1 - dp * (ax - 0.5) / 0.5
        return c + side * (x * ww) + nl * (-cup * ww * x * x + wave * w * math.sin(v * 10 + ph + (1.3 if x > 0 else 0)) * ax ** 3 + lift)
    XS = (-1, -0.6, 0, 0.6, 1) if lite else (-1, -0.8, -0.1, 0, 0.1, 0.8, 1); v, vc = [], []
    for j, t in enumerate(vs):
        for x in XS:
            ax = abs(x); v.append(pt(x, t, 0.05 * w if ax < 0.05 else 0.0)); c = mix(dark(col, 0.55), light(col, 0.06), min(1, 0.25 + t * 0.9)); torn = any(x * sg > 0.5 and abs(t - q) < 0.001 for sg, q, _ in tear)
            c = rib if ax < 0.05 and t < 0.95 else dark(c, 0.8) if ax < 0.2 else mix(c, rib, 0.22 if j % 2 else 0.0) if ax < 0.9 else mix(rim, C('#a8803c'), 0.75 if torn else brown * (0.5 + 0.5 * math.sin(j * 2.3 + seed * 3)) * (t > 0.4)) if t > 0.12 else mix(c, rib, 0.4); vc.append(c)
    k = len(XS); ws = lambda t: {bones[0]: 1.0} if len(bones) < 2 else {bones[0]: 1 - min(1, max(0, t * 2 - 0.4)), bones[-1]: min(1, max(0, t * 2 - 0.4))}
    def flip(pc, sg):          # which way a face looks is known: along the leaf's own normal there
        F_ = []
        for q in pc['f']:
            c = sum((pc['v'][i] for i in q), Vector((0, 0, 0))) / len(q); a = arch * max(0.0, min(1.0, (c - o).dot(d) / L)); nl = (n * math.cos(a) + d * math.sin(a)) * sg; w_ = sum(((pc['v'][q[i]] - pc['v'][q[0]]).cross(pc['v'][q[i + 1]] - pc['v'][q[0]]) for i in range(1, len(q) - 1)), Vector((0, 0, 0))); F_.append(q if w_.dot(nl) > 0 else list(reversed(q)))
        pc['f'] = F_
    pc = raw(m, v, grid(NV, k - 1), vc, bones[0], mat); pc['w'] = [ws(t) for t in vs for _ in XS]; flip(pc, 1)
    XB = (-1, 0, 1); pc = raw(m, [pt(x, t, -0.004 if x == 0 else 0.0) for t in vs for x in XB], grid(NV, 2), [mix(mix(col, C('#a6d254'), 0.5), rim, 0.45 * abs(x)) if x else rib for t in vs for x in XB], bones[0], mat); pc['w'] = [ws(t) for t in vs for _ in XB]; flip(pc, -1)


def rootgrip(m, c, grip, out, rb, s, col, joint, tipc, bone, fing=None, thumb=1, mat='srfw_skin', long=1.0):
    """A hand of thick root fingers shut round a bar of radius rb: three and a thumb, knuckled, each ending in a point. fing: a bone of their own."""
    c, g = V(c), V(grip).normalized(); o = V(out) - g * V(out).dot(g); o.normalize(); w = g.cross(o); R_ = rb + s * 0.72; pl = lambda a, z, r=R_: c + g * z + (o * math.cos(rad(a)) + w * math.sin(rad(a))) * r
    pc = m.ell(c - o * (rb + s * 0.85), (s * 1.15, s * 1.75, s * 2.35), col, bone, rot=frame_zy(g, w), fuse=None, mat=mat, sub=2); pc['vc'] = [mix(col, joint, max(0, min(0.7, noise.noise(v * 23)))) for v in pc['v']]
    F_ = [((i - 1) * s * 1.62, (142, 96, 48, 0, -48 * long, -92 * long), 1.0 - 0.08 * abs(i - 1), 1) for i in range(3)] + [(s * 2.1 * thumb, (-150, -112, -74, -36, -4), 1.05, 0)]
    for z, A_, k, fg in F_:
        P_ = [pl(a, z * (1 - 0.12 * q / len(A_)) + (0.25 * s * math.sin(q * 2 + z * 40)), R_ * (1.0 if 0 < q < len(A_) - 1 else 0.92)) for q, a in enumerate(A_)]; r = ([0.8, 0.98, 0.72, 0.9, 0.62, 0.16] if fg else [1.0, 1.05, 0.76, 0.8, 0.2]); pc = m.tube(P_, [x * s * k * 0.86 for x in r], col, fing if fing and fg else bone, fuse=None, mat=mat, n=6, sub=1)
        vc = []
        for v in pc['v']:
            q = min(range(len(P_)), key=lambda i: (P_[i] - v).length); vc.append(mix(col, joint, 0.7) if r[q] < 0.8 and q < len(P_) - 2 else mix(col, tipc, 0.45) if q == len(P_) - 2 else tipc if q == len(P_) - 1 else light(col, 0.05))
        pc['vc'] = vc


def lowskin(m, group, tris):
    """The skin as it will really be, decimated: what is laid on 'group~' lies on the triangles one sees, not on the fine skin they came from. Call it before
    anything that is laid on, and leave the group enough room that it is not cut again."""
    m.gtri[group] = tris; m.gtri[group + '~'] = 0
    def run(skins):
        sk = skins[group]; V_, F_, C_, W_, N_, T_ = B_._decimate(sk, tris); lo = object.__new__(B_.Skin); lo.names = sk.names; lo.V = np.array([tuple(v) for v in V_]); lo.F = np.array(F_); lo.N = np.array([tuple(q) for q in N_]); lo.C = np.array(C_); lo.W = np.zeros((len(V_), len(sk.names)))
        for i, w in enumerate(W_):
            for k, x in w.items():
                lo.W[i, sk.names.index(k)] = x
        lo.seal(); skins[group + '~'] = lo
    m.later(run)


def digit(m, group, pts, r, bone, back, mat, worn, crease, nail, n=7, seed=1, long=1.0):
    """One thick finger that grew: a swollen knuckle, a pinch, a second lump, a round tip and a nail with the garden under it. pts run from the
    knuckle to the tip; back(point) -> the way the finger's back looks there."""
    def run(skins):
        P0 = [V(p) for p in pts]; D = [_cr(P0, i, j / 10) for i in range(len(P0) - 1) for j in range(10)] + [P0[-1]]; S = [0.0]
        for a, b_ in zip(D, D[1:]):
            S.append(S[-1] + (b_ - a).length)
        def at_(u):
            s = max(0.0, min(1.0, u)) * S[-1]; q = max(0, min(len(S) - 2, next((k for k in range(len(S) - 1) if S[k + 1] >= s), len(S) - 2))); return D[q].lerp(D[q + 1], (s - S[q]) / max(1e-9, S[q + 1] - S[q]))
        base = skins[group].near(P0[0])[3]; rn = random.Random(seed); v, vc = [], []

        def fr_(u):
            p = at_(u); t = (at_(u + 0.06) - at_(u - 0.06)).normalized(); o = V(back(p)); o = (o - t * o.dot(t)).normalized(); return p, t, o, t.cross(o)
        for u, k, kn, cr in ((0.0, 0.84, 0.0, 0.55), (0.15, 1.1, 1.0, 0.0), (0.34, 0.98, 0.2, 0.0), (0.47, 0.8, 0.0, 0.8), (0.59, 1.07, 0.95, 0.0), (0.79, 1.0, 0.15, 0.0), (0.93, 0.78, 0.1, 0.0), (1.0, 0.38, 0.0, 0.2)):
            p, t, o, w = fr_(u); j = 1 + rn.uniform(-0.05, 0.05)
            for i in range(n):
                a = math.tau * i / n; c_ = math.cos(a); v.append(p + (o * c_ * (1 + 0.13 * kn * (c_ > 0)) + w * math.sin(a) * 1.02) * r * k * j); c = mix(base, worn, 0.75 * kn * max(0.0, c_) + 0.12); c = mix(c, crease, cr * (0.8 + 0.2 * c_)); vc.append(mix(c, crease, 0.42 * max(0.0, -c_)))
        p, t, o, w = fr_(1.0); v.append(p + t * r * 0.1); vc.append(mix(base, crease, 0.35)); raw(m, v, [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(7) for k in range(n)] + [(7 * n + k, 7 * n + (k + 1) % n, 8 * n) for k in range(n)], vc, bone, mat); q = m.pieces[-1]; c0 = at_(0.3)
        if (q['v'][q['f'][16][1]] - q['v'][q['f'][16][0]]).cross(q['v'][q['f'][16][2]] - q['v'][q['f'][16][0]]).dot((q['v'][q['f'][16][0]] + q['v'][q['f'][16][2]]) / 2 - c0) < 0:
            q['f'] = [list(reversed(f)) for f in q['f']]
        if nail:          # broad, thick, square, longer than the finger
            nv, nc = [], []
            for u, h, wd, c in ((0.73, 0.92, 0.5, mix(nail, crease, 0.6)), (0.82, 1.12, 0.62, light(nail, 0.1)), (0.94, 0.95, 0.52, mix(nail, crease, 0.35)), (0.96, 0.4, 0.36, crease)):
                p, t, o, w = fr_(u)
                for x in (-1, 0, 1):
                    nv.append(p + (o * h * (0.82 if x else 1.0) + w * x * wd) * r + t * r * (0.22 * long if u >= 0.9 else 0)); nc.append(c)
            raw(m, nv, grid(3, 2), nc, bone, mat, away=at_(0.9) - fr_(0.9)[2] * r * 0.2, thr=50)
    m.later(run)


def turf(m, group, Q, ax, reach, top, bone, soil, soill, mat, n=30, seed=3, high=0.09, lip=0.05, things=None):
    """A bed of earth on a finished skin, thrown out from the point Q inside it round the axis ax: mounds in the middle, a thick crumbly lip that
    hangs over the skin. (The stain round it is the skin's own paint.) reach(a) -> how far (degrees) it goes that way."""
    Q, ax = V(Q), V(ax).normalized(); e1 = V((1, 0, 0)); e1 = (e1 - ax * e1.dot(ax)).normalized(); e2 = ax.cross(e1); rn = random.Random(seed); J = [1 + 0.085 * math.sin(math.tau * i / n * 5 + seed) + 0.06 * math.sin(math.tau * i / n * 9 + 2) + rn.uniform(-0.025, 0.025) for i in range(n)]
    way = lambda a, th: ax * math.cos(rad(th)) + (e1 * math.cos(a) + e2 * math.sin(a)) * math.sin(rad(th))
    def run(skins):
        sk = skins[group]; v, vc, ws = [], [], []; nz = lambda p, f, k: noise.noise(p * f + V((k, 0, 0)))
        def pt(a, th, h):
            l, nn, w, c = sk.cast(Q, way(a, th), 2.0); return l + (nn * 0.55 + way(a, th) * 0.45).normalized() * h, w, c
        hill = lambda p: high * (1 + 0.75 * nz(p, 4.5, 3) + 0.45 * nz(p, 9, 8))
        for k, hk, c in ((0.3, 1.2, 0), (0.56, 1.05, 0), (0.78, 0.85, 0), (0.93, 0, 1), (1.0, 0, 2), (1.0, 0, 3)):
            for i in range(n):
                a = math.tau * (i + (0.5 if k in (0.56, 0.93) else 0)) / n; th = reach(a) * (1 + (J[i] - 1) * min(1, k * 1.05)) * k; p, w, _ = pt(a, th, 0); z = hill(p) * hk if c == 0 else lip * rn.uniform(1.0, 1.6) if c == 1 else lip * rn.uniform(0.6, 0.95) if c == 2 else -0.02
                q, w, _ = pt(a, th * (0.965 if c == 3 else 1), z); v.append(q); vc.append(mix(soil, soill, max(0.0, min(1.0, 0.42 + 1.3 * nz(q, 7, 1) + (0.2 if c == 1 else -0.1)))) if c < 2 else dark(soil, 0.8 if c == 2 else 0.5)); ws.append(w if k > 0.6 else {bone: 1.0})
        q, w, _ = pt(0, 0, high * 1.2); v.append(q); vc.append(soil); ws.append({bone: 1.0})
        pc = raw(m, v, [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(5) for k in range(n)] + [((k + 1) % n, k, 6 * n) for k in range(n)], vc, bone, mat, thr=50); pc['w'] = ws
        f0 = pc['f'][2 * n]; c0 = (pc['v'][f0[0]] + pc['v'][f0[2]]) / 2
        if (pc['v'][f0[1]] - pc['v'][f0[0]]).cross(pc['v'][f0[2]] - pc['v'][f0[0]]).dot(c0 - Q) < 0:
            pc['f'] = [list(reversed(f)) for f in pc['f']]
        if things:
            things(lambda a, k, h=0.0: (lambda r_: (r_[0], r_[1]))(pt(rad(a), reach(rad(a)) * k, h + (hill(pt(rad(a), reach(rad(a)) * k, 0)[0]) if k < 0.86 else 0.01))))
    m.later(run)


def snug(m, i0, group, c, rx, ry, gap, z=None, keep=False):
    """Pull the pieces made since i0 (a rope, the top of a skirt) onto the finished skin and let them bend with it. keep: they stay on their own bone."""
    P0 = m.pieces[i0:]; c = V(c)
    def run(skins):
        sk = skins[group]; n = 48; far = []
        for i in range(n):
            a = math.tau * i / n; d = V((math.cos(a), math.sin(a), 0)); far.append(max((sk.cast(V((c.x, c.y, c.z + dz)), d, 2.0)[0] - V((c.x, c.y, c.z + dz))).length for dz in (-0.05, 0.0, 0.05)))
        far = [max(far[i], 0.5 * (far[i - 1] + far[(i + 1) % n])) for i in range(n)]
        for pc in P0:
            nv, nw = [], []
            for v in pc['v']:
                d = V((v.x - c.x, v.y - c.y, 0)); r_ = d.length; d.normalize(); a = math.atan2(d.y, d.x) % math.tau; q = a / math.tau * n; j = int(q) % n; f = q - int(q); R_ = far[j] * (1 - f) + far[(j + 1) % n] * f; el = rx * ry / math.hypot(ry * d.x, rx * d.y); nv.append(V(v) + d * (R_ + gap - el)); nw.append(sk.near(nv[-1])[2])
            pc['v'] = nv
            if not keep:
                pc['w'] = nw
    m.later(run)


def aim2(m, pose, bone, a, b_, A, B):
    """Turn `bone` in `pose` so that its rest direction a points along A and its rest side b_ lies toward B, in the world."""
    fr = lambda z, y: frame_zy(V(z).normalized(), V(y).normalized()).to_3x3(); Mp = _wm(m, pose, m.bones[bone][1]).to_3x3().normalized(); e = (Mp.inverted() @ fr(A, B) @ fr(a, b_).transposed()).to_euler('XYZ'); o = pose.get(bone) or _ID; e.make_compatible(Euler([rad(x) for x in o[3:6]], 'XYZ')); pose[bone] = [o[0], o[1], o[2]] + [math.degrees(x) for x in e] + [1, 1, 1]; return pose


def fissure(m, group, pts, w, mat, lip, flesh, dk, glow, n=12, seed=3, rise=0.014, deep=0.03, start=0.0, wild=1.0):
    """A break in a shell with light a long way down it: a lifted ragged lip, cut flesh, a dark wall going in, and a floor that is white-hot
    in the middle and deep blue where it meets the wall. The skin under it has to be hollowed first (s_groove)."""
    def run(skins):
        sk = skins[group]; rn = random.Random(seed); P_ = _resample([V(p) for p in pts], sum((V(b_) - V(a)).length for a, b_ in zip(pts, pts[1:])) / n); N = len(P_) - 1; v, vc, gv, gc, ws, H = [], [], [], [], [], []
        for i, p in enumerate(P_):          # the lie of the shell beside the break, not down in it
            t = (P_[min(i + 1, N)] - P_[max(i - 1, 0)]).normalized(); o0, n0, wt, _ = sk.near(p); s_ = t.cross(n0).normalized(); a, b_ = sk.near(p + s_ * w * 2.1), sk.near(p - s_ * w * 2.1); nn = (a[1] + b_[1]).normalized(); H.append(((a[0] + b_[0]) / 2 + nn * w * 0.25, nn, t.cross(nn).normalized(), wt))
        if start:          # a branch: beside the main break the skin is already gone, so its first steps lie as high as the third, and climb over the main lip
            nn2 = (H[2][1] + H[3][1]).normalized(); off = (H[2][0] - P_[2]).dot(nn2); H[:2] = [(P_[i] + nn2 * (off + 0.018 * (1 - i / 2)), nn2, (P_[i + 1] - P_[max(i - 1, 0)]).normalized().cross(nn2).normalized(), H[i][3]) for i in (0, 1)]
        lift = [max((sk.near(o)[0] - o).dot(nn), 0.0) for o, nn, *_ in H]          # wherever the skin still stands proud of the break, the break stands prouder
        for i, (o, nn, s_, wt) in enumerate(H):
            o = o + nn * max(lift[max(i - 1, 0):i + 2]); u = i / N; k = max(0.03, math.sin(math.pi * (start + (1 - start) * u))) ** 0.75 * (1 + wild * (0.42 * math.exp(-((u - 0.38) / 0.13) ** 2) - 0.36 * math.exp(-((u - 0.64) / 0.07) ** 2))); wl, wr = (w * k * rn.uniform(0.72, 1.12) * (1 + 0.45 * math.sin(u * 7.5 + 2.2 * sg)) for sg in (0, 1)); hot = float(sstep(np.array(math.sin(math.pi * (start * 0.6 + (1 - start * 0.6) * u))), 0.38, 0.95))
            for sg, w_ in ((-1, wl), (1, wr)):
                row = []
                for q, z, c in ((1.0 * w_ + 0.026 * rn.uniform(0.8, 1.5), None, None), (w_ + 0.009, rise * rn.uniform(0.7, 1.3), lip), (w_ * 0.88, rise * 0.3, flesh), (w_ * 0.74, -deep * 0.3 * k, dk), (w_ * 0.44, -deep * k - 0.002, mix(dk, glow[2], 0.7 * hot))):
                    if z is None:
                        l2, n2, _, c2 = sk.near(o + s_ * sg * q); row.append((l2 - n2 * 0.003, c2))
                    else:
                        row.append((o + s_ * sg * q + nn * z, c))
                for p, c in row if sg < 0 else row[::-1]:
                    v.append(p); vc.append(c)
            for q, c in ((-wl * 0.46, glow[2]), (-wl * 0.24, mix(glow[2], glow[1], hot * 0.9)), (0.0, mix(mix(glow[2], glow[1], min(1, hot * 1.6)), glow[0], hot ** 2)), (wr * 0.24, mix(glow[2], glow[1], hot * 0.9)), (wr * 0.46, glow[2])):
                gv.append(o + s_ * q - nn * (deep * k)); gc.append(c)
            ws.append(wt)
        nn = H[N // 2][1]; pc = raw(m, v, grid(N, 9, drop={(i, 4) for i in range(N)}), vc, 'root', mat, thr=70); pc['w'] = [w_ for w_ in ws for _ in range(10)]
        c0 = nn; t = pc['f'][0]; fl = (pc['v'][t[1]] - pc['v'][t[0]]).cross(pc['v'][t[2]] - pc['v'][t[0]]).dot(c0) < 0; pc['f'] = [q[::-1] for q in pc['f']] if fl else pc['f']
        pc = raw(m, gv, grid(N, 4), gc, 'root', LIT, toward=nn); pc['w'] = [w_ for w_ in ws for _ in range(5)]
    m.later(run)

def feet2(phase, step, lift, stance=0.5, heel=18, toe=38, turn=0):
    """monlib_b.feet_at with an honest sole: it keeps the ground's own speed to the frame it leaves, and is already moving at that
    speed when it comes down. The heel comes up only at the very end, over the tip of the toes."""
    ph = phase % 1.0; v = step / stance
    if ph < stance:
        k = ph / stance; return [0, step * (k - 0.5), 0, -heel * (1 - k / 0.1) if k < 0.1 else toe * 0.55 * ((k - 0.72) / 0.28) ** 2 if k > 0.72 else 0.0, 0, turn, 1, 1, 1]
    k = (ph - stance) / (1 - stance); d = v * (1 - stance) * 0.8; h00 = 2 * k ** 3 - 3 * k * k + 1; h10 = k ** 3 - 2 * k * k + k; h11 = k ** 3 - k * k
    y = step * 0.5 * h00 - step * 0.5 * (1 - h00) + d * (h10 + h11); z = lift * math.sin(math.pi * k ** 0.72) ** 0.8 if 0 < k < 1 else 0.0
    return [0, y, z, toe * (0.55 + 1.35 * k) if k < 0.33 else toe * (1 - (k - 0.33) / 0.27) if k < 0.6 else -heel * ease((k - 0.6) / 0.4), 0, turn, 1, 1, 1]


def strides(m, clip='move'):
    dur, fn, loop = m.clips[clip]

    def fn2(t):
        old = B_.feet_at; B_.feet_at = feet2
        try:
            return fn(t)
        finally:
            B_.feet_at = old
    m.clips[clip] = (dur, fn2, loop)


# ------------------------------------------------------------------ mon_hollow_tater
# Whatever ate the inside left the eyes. A potato husk, scooped out from the top like a baked one, grey within, and the
# eyes have all moved into the hollow to look at you together. It keeps a tally on its own skin.

@model('mon_hollow_tater', tris=8740, size=1.35)
def mon_hollow_tater(m):
    b(m)
    SK = 'srfw_stone_smooth'; SP = 'srfw_skin'
    PEEL = C('#a5784a'); PEELL = C('#cfa871'); PEELD = C('#482a18'); RUS = C('#7a4226'); BLUSH = C('#93a24a'); GREY = C('#8d8494'); GREYD = C('#2f2942'); RIM = C('#fbecb4'); WHT = C('#e9e5c8'); GRN = C('#b9c68a'); VIO = C('#b0489e'); INK = C('#0a0812'); SOIL = C('#3a281b'); LIMB = [(0.0, C('#8d6a92')), (0.07, C('#c6bd8a')), (0.3, C('#f3edc2')), (0.62, C('#c9ae7c')), (1.0, C('#8d6846'))]; FLESHY = C('#e6b48e')
    IR = (C('#04627e'), C('#17c2ea'), C('#d6ffff')); SCL = C('#ece9d2'); m.noise = 0.05
    m.dirt = (SOIL, 0.34, 0.75); m.alias = {'srfw_bone': SP, 'srfw_leaf': SP}; m.cavity = 0.5
    c = V((0, 0.03, 0.84)); ax = V((0, -0.66, 0.75)).normalized(); X = V((1, 0, 0)); U = V((0, ax.z, -ax.y))          # U: the high side of the rim
    PR = [(-0.44, 0.12), (-0.41, 0.24), (-0.3, 0.355), (-0.12, 0.425), (0.06, 0.435), (0.2, 0.405), (0.3, 0.37)]            # outer radius by height along the axis
    Rad = lambda h: next((r0 + (r1 - r0) * (h - h0) / (h1 - h0) for (h0, r0), (h1, r1) in zip(PR, PR[1:]) if h <= h1), PR[-1][1])
    on = lambda h, phi, d=0.0: c + ax * h + (X * math.cos(rad(phi)) + U * math.sin(rad(phi))) * (Rad(h) + d)
    m.bone('body', (0, 0.06, 0.6)); m.bone('eyes', c - ax * 0.12, 'body')
    stumps(m, (0.17, 0.08, 0.5), (0.36, -0.06, 0.4), (0.33, 0.03, 0.07), 0.2, 0.1)
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + nm, (sx * 0.38, 0.02, 0.82), 'body'); m.bone('fore' + nm, (sx * 0.68, 0.0, 0.66), 'arm' + nm); m.bone('hand' + nm, (sx * 0.72, -0.36, 0.74), 'fore' + nm)
        for i in range(4):
            m.bone('f%d%s' % (i, nm), (sx * (0.72 + (i - 1.5) * 0.045), -0.42, 0.76 + (0.03 if i in (1, 2) else 0)), 'hand' + nm)
    # ---- the husk: one turned shell, outside and in, then lumps
    g = m.group('husk', voxel=0.0165, tris=2650, smooth=2, cavity=0.5)
    m.lathe([(0, -0.46)] + [(r, h) for h, r in PR] + [(0.33, 0.315), (0.305, 0.28), (0.325, 0.18), (0.335, 0.04), (0.3, -0.1), (0.2, -0.19), (0, -0.21)], PEEL, 'body', base=c, axis=ax, n=30, fuse=g, mat=SK, thr=180)
    m.ell((0.03, 0.12, 0.52), (0.3, 0.27, 0.17), PEEL, 'body', fuse=g, mat=SK, sub=3); m.ell((-0.24, 0.24, 0.92), (0.17, 0.17, 0.2), PEEL, 'body', fuse=g, mat=SK, sub=3); m.ell((0.3, 0.12, 0.66), (0.14, 0.16, 0.16), PEEL, 'body', fuse=g, mat=SK, sub=3)
    # the eyes, all of them: (x, up, height, radius, kind). The big two are the ones doing the counting
    E = [(-0.142, -0.045, 0.262, 0.109, 'blood'), (0.118, 0.01, 0.31, 0.131, ''), (-0.03, 0.19, 0.24, 0.072, 'milk'), (-0.21, 0.13, 0.12, 0.056, ''), (0.235, 0.16, 0.13, 0.052, ''), (0.0, -0.175, 0.15, 0.06, 'shut'), (-0.245, -0.09, 0.09, 0.046, ''), (0.22, -0.145, 0.13, 0.055, 'blood')]
    aN, xN, uN, cN = (np.array(tuple(q)) for q in (ax, X, U, c))

    def cyl_(P_):
        q = P_ - cN; h = q @ aN; x = q @ xN; u = q @ uN; return h, np.hypot(x, u), np.arctan2(u, x)
    def rim(P_, N_):                                   # the edge is torn: teeth of peel, deep bites, higher at the back
        h, r, a = cyl_(P_); k = sstep(h, 0.12, 0.3)
        w = 0.075 * np.abs(((a * 11 / math.tau + 0.35 * np.sin(a * 3)) % 1.0) * 2 - 1) + 0.05 * np.sin(a * 2 + 0.6) + 0.03 * np.sin(a * 5 + 2)
        return np.outer(k * w, aN)
    m.sculpt(g, rim)
    m.sculpt(g, s_lumps(4.2, 0.034, seed=4)); m.sculpt(g, s_lumps(11, 0.008, seed=8))
    def inside(P_):
        h, r, a = cyl_(P_); ro = np.interp(h, [q[0] for q in PR], [q[1] for q in PR]) - 0.045
        return np.where(h > -0.235, sstep(ro - r, -0.012, 0.012), 0.0), h, a
    tally = [([on(-0.1 + 0.02 * (i % 2), 306 + i * 8.5), on(0.12 - 0.015 * (i % 3), 304 + i * 8.5)]) for i in range(4)] + [[on(-0.08, 299), on(0.1, 339)]] + [[on(-0.08 + 0.01 * i, 214 + i * 8.5), on(0.1, 212 + i * 8.5)] for i in range(3)]
    for q in tally:
        m.sculpt(g, s_groove(q, 0.013, 0.022))
    dents = [(on(-0.12, 128), 0.12, 0.05), (on(0.04, 34), 0.1, 0.042), (on(-0.24, 72), 0.1, 0.04)]
    for d, r_, k_ in dents:
        m.sculpt(g, s_bulge(d, r_, -k_)); m.sculpt(g, s_bulge(d + (d - c).normalized() * 0.02 - ax * r_ * 0.95, r_ * 0.6, 0.012))
    ROOTS = [on(0.1, 134), on(0.13, 74), on(0.1, 24)]; LR = [V((sx * q[0], q[1], q[2])) for sx in (1, -1) for q in ((0.4, 0.05, 0.84), (0.19, 0.06, 0.5))]
    dimples = [on(0.02, 160), on(-0.2, 20), on(0.05, 62), on(-0.05, 118), on(-0.3, 250), on(0.14, 5)]
    for d in dimples:
        m.sculpt(g, s_bulge(d, 0.05, -0.028))

    back = [on(0.17, 98), on(0.12, 93), on(0.06, 92), on(0.0, 87), on(-0.06, 87), on(-0.12, 81), on(-0.18, 80), on(-0.24, 75), on(-0.28, 74)]          # where the shell gave, and the hairs that run off from it
    side = [on(-0.075, 80.5), on(-0.09, 75), on(-0.065, 70), on(-0.08, 64), on(-0.05, 58)]; hairs = [([on(0.01, 92), on(-0.02, 99), on(-0.07, 103), on(-0.09, 111), on(-0.14, 115)], 0.006), ([on(-0.05, 58), on(-0.055, 53), on(-0.02, 49)], 0.005), ([on(-0.28, 74), on(-0.32, 76), on(-0.35, 70), on(-0.39, 72)], 0.006)]
    m.sculpt(g, s_groove(back, 0.058, 0.075)); m.sculpt(g, s_groove(side, 0.024, 0.034))

    def paint(P_, C_):
        k, h, a = inside(P_)
        n = fbm(P_, 7, 3, 5)[:, None]; f_ = fbm(P_, 3.2, 4, 21); C_ = np.outer(np.ones(len(P_)), PEEL); C_ = C_ + (np.array(PEELL) - C_) * (0.75 * sstep(f_, 0.02, 0.3))[:, None]          # dusty tan, bleached where it was handled
        C_ = C_ + (np.array(RUS) - C_) * (0.88 * sstep(fbm(P_, 5.5, 4, 33), 0.03, 0.11))[:, None]          # russet in patches with an edge to them
        C_ = C_ + (np.array(BLUSH) - C_) * (0.62 * np.exp(-((np.linalg.norm(P_ - np.array((-0.36, 0.05, 1.0)), axis=1) / 0.3) ** 2)) * (0.75 + 0.5 * f_))[:, None]          # one shoulder saw the sun
        sc = vnoise(P_, 21, 40); C_ = C_ + (np.array(PEELD) - C_) * (0.6 * sstep(sc, 0.52, 0.62))[:, None]          # scabs
        for q in tally:
            a_, b2 = (np.array(tuple(z)) for z in q); ab = b2 - a_; tt = np.clip(((P_ - a_) @ ab) / (ab @ ab), 0, 1); dd = np.linalg.norm(P_ - a_ - np.outer(tt, ab), axis=1)
            C_ = C_ + (np.array(PEELD) * 0.55 - C_) * np.exp(-(dd / 0.013) ** 2)[:, None]
        for q, r_ in hairs:
            for a_, b2 in zip(q, q[1:]):
                a_, b2 = np.array(tuple(a_)), np.array(tuple(b2)); ab = b2 - a_; tt = np.clip(((P_ - a_) @ ab) / (ab @ ab), 0, 1); C_ = C_ + (np.array(PEELD) * 0.45 - C_) * np.exp(-(np.linalg.norm(P_ - a_ - np.outer(tt, ab), axis=1) / (r_ * 1.6)) ** 2)[:, None]
        C_ = C_ + (np.array(PEELD) - C_) * (0.8 * sstep(h, 0.2, 0.27))[:, None]          # skin, then flesh: two tones and a line between them
        for z, r_, k_ in dents:          # bruises
            dd = np.linalg.norm(P_ - np.array(tuple(z)), axis=1); C_ = C_ + (np.array(mix(PEELD, VIO, 0.12)) - C_) * (0.62 * np.exp(-(dd / (r_ * 0.8)) ** 2))[:, None]
        for z in ROOTS + LR:          # the skin is dark where something pushed out of it
            dd = np.linalg.norm(P_ - np.array(tuple(z)), axis=1); C_ = C_ + (np.array(PEELD) * 0.6 - C_) * (0.95 * np.exp(-(dd / 0.115) ** 4))[:, None]
        lo = 1 - sstep(P_[:, 2] + 0.09 * vnoise(P_, 9, 50) + 0.05 * vnoise(P_, 24, 51), 0.52, 0.66); C_ = C_ + (np.array(SOIL) - C_) * (0.75 * lo)[:, None]          # and the ground still sticks to its seat
        for z in dimples:
            dd = np.linalg.norm(P_ - np.array(tuple(z)), axis=1); C_ = C_ + (np.array(PEELD) - C_) * (0.95 * np.exp(-(dd / 0.055) ** 2))[:, None]
        hi_ = sstep(P_[:, 2] + 0.05 * n[:, 0], 0.82, 1.08); C_ = C_ + (np.array(C('#d8b27a')) - C_) * (0.3 * hi_)[:, None]; C_ = C_ * (1 + 0.42 * hi_)[:, None]          # what a camera under the ceiling sees is the pale side
        inn = np.array(GREYD) + (np.array(GREY) - np.array(GREYD)) * sstep(h, -0.15, 0.24)[:, None]; inn = inn * (1 + 0.3 * n); lit = np.zeros(len(P_))
        for x_, u_, h_, r_, *_ in E:          # the light of the eyes lies on the walls round them
            lit = np.maximum(lit, np.exp(-((np.linalg.norm(P_ - np.array(tuple(c + X * x_ + U * u_ + ax * h_)), axis=1) / (r_ * 1.35 + 0.05)) ** 2)))
        inn = inn + (np.array(C('#35d2ee')) - inn) * (0.92 * lit)[:, None]
        inn = inn + (np.array(RIM) - inn) * (sstep(h + 0.03 * n[:, 0], 0.19, 0.215))[:, None]
        return C_ + (inn - C_) * k[:, None]
    m.pattern(g, paint)
    WITHIN['mon_hollow_tater'] = {'srfw_stone_smooth': lambda P_: 0.75 * inside(P_)[0] * sstep(cyl_(P_)[1] / np.interp(cyl_(P_)[0], [q[0] for q in PR], [q[1] for q in PR]), 0.72, 0.8) * np.max([np.exp(-((np.linalg.norm(P_ - np.array(tuple(c + X * x_ + U * u_ + ax * h_)), axis=1) / (r_ * 1.3 + 0.04)) ** 2)) for x_, u_, h_, r_, *_ in E], axis=0)}
    for i, (h, phi, r_, st, tu) in enumerate(((-0.2, 148, 0.07, 1.5, 20), (-0.16, 48, 0.07, 1.35, 30), (0.0, 338, 0.06, 1.5, 60))):
        cork(m, g, on(h, phi, 0.01), r_, i + 5, (dark(PEELD, 0.7), mix(PEELD, RUS, 0.75), mix(PEEL, C('#8f7a62'), 0.55)), SK, stretch=st, turn=tu, n=8)
    GLOW = (C('#e4ffff'), C('#25c4ee'), C('#063a6e'))
    fissure(m, g, back, 0.047, SK, mix(PEEL, PEELD, 0.3), mix(RIM, PEEL, 0.25), C('#15122a'), GLOW, n=14, seed=7)
    fissure(m, g, side, 0.021, SK, mix(PEEL, PEELD, 0.3), mix(RIM, PEEL, 0.25), C('#15122a'), (C('#4fc4e4'), C('#1784b4'), GLOW[2]), n=6, seed=12, rise=0.008, deep=0.012, start=0.5, wild=0.0)
    # ---- sprouts: arms, legs, stalks. Pale things that grew in the dark, violet at the tips
    s = m.group('sprout', voxel=0.0125, tris=950, smooth=2, cavity=0.3)

    def grow(p0, L, c0=GRN, c1=WHT, c2=VIO):          # colour by distance from the husk
        p0 = V(p0); return lambda v, col: mix(c0, c1, min(1, (v - p0).length / L * 2)) if (v - p0).length < L * 0.6 else mix(c1, c2, min(1, ((v - p0).length / L - 0.6) / 0.4) ** 1.4)
    for sx, nm in ((1, 'L'), (-1, 'R')):
        q = lambda x, y, z: V((sx * x, y, z))
        limb(m, g, [q(0.4, 0.05, 0.84), q(0.5, 0.02, 0.83), q(0.61, 0.015, 0.76), q(0.685, 0.0, 0.66), q(0.735, -0.14, 0.645), q(0.735, -0.26, 0.69), q(0.72, -0.36, 0.745)], [0.05, 0.045, 0.045, 0.05, 0.042, 0.037, 0.043], ['arm' + nm, 'fore' + nm, 'hand' + nm], LIMB, SP, n=7, step=0.08, root='body', nodes=(0.24, 0.52, 0.93), node=C('#7a4a63'), hairs=2, hair=C('#cbb98c'), collar=(PEELL, PEEL, dark(PEELD, 0.4)), seed=3 + sx, flare=1.7)
        with m.paintfn(lambda v, col, nm=nm, sx=sx: grad([(0, LIMB[3][1]), (0.35, C('#dccfa0')), (0.7, C('#b08a5e')), (1.0, C('#5d3d2c'))], min(1, (v - V((sx * 0.72, -0.36, 0.74))).length / 0.31))):
            m.ell(q(0.72, -0.385, 0.755), (0.062, 0.05, 0.05), WHT, 'hand' + nm, fuse=s, mat=SP)
            for i in range(4):
                x0 = 0.72 + (i - 1.5) * 0.045; x1 = 0.72 + (i - 1.5) * 0.085; L = (0.19, 0.24, 0.23, 0.17)[i]
                m.tube([q(x0, -0.39, 0.765), q(x0 + (x1 - x0) * 0.7, -0.43, 0.775 + L * 0.42), q(x1, -0.40, 0.76 + L), q(x1 + (i - 1.5) * 0.012, -0.44, 0.765 + L * 1.25)], [0.027, 0.023, 0.018, 0.009], WHT, 'f%d%s' % (i, nm), fuse=s, mat=SP, n=6, sub=1)
            m.tube([q(0.68, -0.37, 0.745), q(0.62, -0.43, 0.76), q(0.585, -0.45, 0.82)], [0.027, 0.02, 0.01], WHT, 'hand' + nm, fuse=s, mat=SP, n=6, sub=1)
        limb(m, g, [q(0.19, 0.06, 0.5), q(0.27, 0.0, 0.46), q(0.355, -0.055, 0.4), q(0.385, -0.05, 0.3), q(0.365, -0.005, 0.18), q(0.33, 0.03, 0.09)], [0.06, 0.058, 0.057, 0.048, 0.044, 0.05], ['leg' + nm, 'shin' + nm, 'foot' + nm], LIMB, SP, n=7, step=0.08, root='body', nodes=(0.42, 0.9), node=C('#7a4a63'), hairs=2, hair=C('#cbb98c'), collar=(PEELL, PEELD, dark(PEELD, 0.4)), seed=9 + sx, flare=1.5)
        with m.paintfn(lambda v, col, nm=nm, sx=sx: grad([(0, LIMB[3][1]), (0.4, C('#a57f56')), (1.0, C('#4a3022'))], min(1, (v - V((sx * 0.33, 0.03, 0.08))).length / 0.24))):
            m.ell(q(0.33, 0.03, 0.075), (0.052, 0.055, 0.05), WHT, 'foot' + nm, fuse=s, mat=SP)
            for x, y in ((-0.1, -0.15), (0.03, -0.2), (0.14, -0.1), (0.03, 0.14)):
                m.tube([q(0.33, 0.03, 0.07), q(0.33 + x * 0.6, 0.03 + y * 0.6, 0.05), q(0.33 + x * 1.1, 0.03 + y * 1.1, 0.014)], [0.043, 0.027, 0.011], WHT, 'foot' + nm, fuse=s, mat=SP, n=6, sub=1)
        for (p, d, bn) in ((q(0.57, 0.02, 0.77), (sx * 0.3, 0.4, 1), 'arm' + nm), (q(0.73, -0.14, 0.66), (sx * 1, 0.1, -0.3), 'fore' + nm), (q(0.36, -0.06, 0.4), (sx * 0.4, -1, 0.5), 'shin' + nm)):       # buds on the joints
            m.cone(p, V(p) + V(d).normalized() * 0.075, 0.022, 0.002, VIO, bn, n=5, mat=SP)
    # ---- the eyes, each on a bone of its own: they wander apart and come back together
    YOU = V((0, -3.0, 1.55)); AIM = {}; DIR = {}; KIND = {'': (IR, SCL), 'blood': (IR, C('#ecd9c0')), 'milk': ((C('#6d8f98'), C('#93b9c0'), C('#dff6f6')), C('#dcdcd2')), 'shut': (IR, SCL)}

    def look(p, r, d, bn, kind='', lid=None, drop=0.3, tilt=0, n=10, bag=None):
        d = V(d).normalized(); ir, sc_ = KIND[kind]; DIR[bn] = d; eye3(m, p, r, d, bn, ir, sc_, ti=0.72, pupil=0.36 if kind == 'milk' else 0.5, n=n, blood=7 if r > 0.1 else 4 if kind == 'blood' else 0, back=(C('#c98d86'), C('#7d4a66'), C('#2c1a36')), cup=bn[0] == 's' or bn == 'body', shut=bn[0] == 'e', few=r < 0.09 and bn[0] != 's', dome=0.09 if r > 0.1 else 0.06 if kind == 'milk' else 0.0, ink=C('#5b7f88') if kind == 'milk' else INK, imat='gloss' if kind == 'milk' else LIT)
        if lid:
            lb = bn if r < 0.1 or bn == 'body' else 'lid' + bn[-1]; drop and lidrim(m, p, r, d, lb, lid, th=0.8, drop=drop, tilt=tilt, mat=SK, wide=0.4 if r > 0.1 else 0.5, n=15 if r > 0.1 else 10 if bn[0] == 's' else 6); bag and lidrim(m, p, r, d, lb if lb == bn else bn, dark(lid, 0.8), th=0.8, drop=bag, tilt=tilt, low=True, mat=SK, wide=0.3, n=12 if r > 0.1 else 5)
    for i, (x, u, h, r, k) in enumerate(E):
        p = c + X * x + U * u + ax * h; d = V((-x * 0.55 + 0.22 * math.sin(i * 2.4), -1, 0.42 + 0.1 * (i % 3))); m.bone('eye%d' % i, p, 'eyes')
        if i < 2:
            m.bone('lid%d' % i, p, 'eye%d' % i)
        look(p, r, d, 'eye%d' % i, k, C('#94735e') if i in (0, 1, 5) else None, {0: 0.3, 1: 0.12, 5: 0.5}.get(i, 0), -16 if i == 0 else 12, 24 if i < 2 else 12 if i in (2, 5, 6, 7) else 9, 0.12 if i in (0, 5) else 0.02 if i == 1 else None)
        limb(m, g, [c + X * x * 0.45 + U * u * 0.45 - ax * 0.24, c + X * x * 0.8 + U * u * 0.7 + ax * (h * 0.4 - 0.1), p - V(d).normalized() * r * 1.12], [0.032, 0.022, 0.02 + r * 0.1], ['eyes'], [(0, GREYD), (0.5, C('#7d6a86')), (1, C('#c4a3a0'))], SP, n=5, step=0.13, tip=r * 0.66 if i < 2 else None)
    # three that climbed out on stalks
    for k, (p0, p1, p2, p3, r, d) in enumerate(((ROOTS[0], (-0.4, 0.24, 1.33), (-0.43, 0.15, 1.5), (-0.4, 0.05, 1.6), 0.08, (-0.1, -1, 0.1)), (ROOTS[1], (0.13, 0.45, 1.43), (0.17, 0.4, 1.64), (0.13, 0.29, 1.77), 0.068, (0.1, -1, 0.0)), (ROOTS[2], (0.52, 0.15, 1.17), (0.6, 0.08, 1.29), (0.62, -0.02, 1.34), 0.062, (0.35, -1, 0.15)))):
        nm = 'st%d' % k; e = V(p3) + V(d).normalized() * r * 0.75; m.bone(nm, p0, 'body'); m.bone(nm + 'b', p2, nm); m.bone('se%d' % k, e, nm + 'b')
        limb(m, g, [p0, V(p0).lerp(V(p1), 0.5) + (V(p0) - c).normalized() * 0.045, p1, p2, V(p3)], [0.036, 0.031, 0.027, 0.026, 0.03], [nm, nm + 'b'], [(0, C('#7d5a86')), (0.14, C('#a9a070')), (0.4, C('#d9d3a6')), (0.8, C('#d0a99a')), (1, C('#b0737e'))], SP, n=6, step=0.085, root='body', nodes=(0.36, 0.74), node=C('#7a4a63'), hairs=2, hair=C('#cbb98c'), collar=(PEELL, PEEL, dark(PEELD, 0.4)), seed=20 + k, flare=1.8, tip=r * 0.8, soft=0.07)
        look(e, r, d, 'se%d' % k, ('', 'blood', '')[k], C('#b58a72'), (0.26, 0.12, 0.34)[k], 12 - 12 * k, 14)
    for z, d in zip(dimples[:5], ((-1, 0.4, 0.3), (1, 0, -0.1), (0.4, 1, 0.5), (-0.3, 1, 0.4), (-0.5, -0.6, -0.5))):          # and three behind, and some that only sprouted
        if z is dimples[0] or z is dimples[3]:
            look(z - V(d).normalized() * 0.012, 0.05, d, 'body', '', PEEL, 0.3, 0, 8, 0.2)
        for j in range(1, 3 if z is dimples[0] or z is dimples[3] else 2):
            dn = V(d).normalized(); u_ = (V((0, 0, 1)) - dn * dn.z).normalized(); sd_ = dn.cross(u_) * (1 if j > 1 else -1); z0 = z + u_ * 0.045 + sd_ * 0.025; dd = (dn * 0.7 + u_ + sd_ * 0.6).normalized(); m.cone(z0, z0 + dd * 0.075, 0.018, 0.002, VIO if j > 1 else GRN, 'body', n=4, mat=SP, cap=False)
    # ---- mouth: a torn lip full of chipped teeth. The jaw is the lower lip: it slides down the round of the husk, and the dark stretches
    m.bone('jaw', c + V((0, 0.02, 0.02)), 'body'); mp = on(0.165, 270); half = 0.2

    def mouth(skins):
        sk = skins[g]; q = lambda x, z, d: (lambda h: h[0] + h[1] * d)(sk.cast(V((x, -1.2, z)), V((0, 1, 0)), 1.6)); rn = random.Random(4); NX = 14; X_ = [-half + 2 * half * i / NX for i in range(NX + 1)]; mid = lambda x: mp.z + 1.0 * x * x - 0.012 * math.sin(x * 34); hh = lambda x: 0.074 * max(0.0, 1 - (x / half) ** 2) ** 0.5 * (1 + 0.12 * math.sin(x * 61 + 1)); W = lambda k: {'jaw': 0.5 - 0.5 * k, 'body': 0.5 + 0.5 * k} if abs(k) < 1 else {'jaw' if k < 0 else 'body': 1.0}
        v, vc, ws = [], [], []
        for x in X_:
            for k, o, col in ((1, 0.004, C('#5e1f33')), (0.45, 0.011, C('#2a0b1c')), (-0.1, 0.013, C('#1c0713')), (-0.55, 0.012, C('#4d1730')), (-1, 0.004, C('#8a3046'))):
                v.append(q(x, mid(x) + hh(x) * k, o)); vc.append(col); ws.append(W(k if hh(x) > 0.02 else 0.0))
        pc = raw(m, v, grid(NX, 4), vc, 'body', 'gloss', toward=(0, -1, 0.05)); pc['w'] = ws
        ring_ = [(x, 1) for x in X_] + [(x, -1) for x in reversed(X_)][1:-1]; pts = [q(x, mid(x) + hh(x) * k, 0.002) for x, k in ring_]; n_ = len(pts); v, vc, ws = [], [], []
        for i, p in enumerate(pts):          # the lip: pale flesh inside, a lifted ragged edge of peel outside
            t_ = (pts[(i + 1) % n_] - pts[i - 1]).normalized(); o_ = V((0, -1, 0.0)); s_ = t_.cross(o_).normalized(); s_ = s_ if s_.dot(p - V((0, p.y, mp.z))) > 0 else -s_; j = rn.uniform(0.75, 1.3); x, k = ring_[i]; w_ = W(k if hh(x) > 0.02 else 0.0)
            for a, b_, col in ((-0.2, 0.2, C('#9c4a4e')), (0.25, 1.0, RIM), (0.95, 1.15 * j, mix(RIM, PEELL, 0.5)), (1.5, 0.95 * j, PEELD), (2.3 * j, -0.2, dark(PEEL, 0.6))):
                v.append(p + s_ * 0.0165 * a + o_ * 0.0165 * b_); vc.append(col); ws.append(w_)
        pc = raw(m, v, [(i * 5 + j, ((i + 1) % n_) * 5 + j, ((i + 1) % n_) * 5 + j + 1, i * 5 + j + 1) for i in range(n_) for j in range(4)], vc, 'body', SK, toward=(0, -1, 0)); pc['w'] = ws
        for x, k, L, w_, r_, bn in ((-0.1, 1, 0.056, 0.042, 6, 'body'), (-0.035, 1, 0.09, 0.058, -4, 'body'), (0.04, 1, 0.07, 0.056, 5, 'body'), (0.112, 1, 0.046, 0.036, -8, 'body'), (-0.07, -1, 0.05, 0.046, -7, 'jaw'), (0.075, -1, 0.064, 0.05, 8, 'jaw')):
            o = q(x, mid(x) + hh(x) * k, 0.012); s_ = -k; y0 = 0.012; a, b_ = w_ / 2, w_ / 2 * 0.8; cut = 0.72 if r_ > 0 else 1.0; R_ = Matrix.Rotation(rad(r_), 3, V((0, 1, 0)))          # one corner chipped off each
            prof = [(-a, -0.02 * s_), (a, -0.02 * s_), (b_, L * cut * s_), (b_ * 0.3, L * (1.0 if cut < 1 else 0.8) * s_), (-b_, L * (1.0 if cut < 1 else 0.86) * s_)]; zc = L * 0.45 * s_; tv = [o + R_ @ V((x_ * 0.66, -y0 * 1.5, zc + (z_ - zc) * 0.74)) for x_, z_ in prof] + [o + R_ @ V((x_, -y0 * 0.55, z_)) for x_, z_ in prof] + [o + R_ @ V((x_, y0 * 0.6, z_)) for x_, z_ in prof]
            fc = [C('#b98a4c')] * 2 + [C('#fff6dc')] * 3; ed = [C('#6e4420')] * 2 + [C('#dcc48e')] * 3; raw(m, tv, [(0, 1, 2, 3, 4)] + [(r5 + i, r5 + (i + 1) % 5, r5 + 5 + (i + 1) % 5, r5 + 5 + i) for r5 in (0, 5) for i in range(5) if not (r5 and i == 0)], fc + ed + [dark(q_, 0.6) for q_ in ed], bn, 'gloss', thr=25, away=sum(tv, Vector((0, 0, 0))) / 15)
    m.later(mouth)
    # ---- curls of peel hanging off the rim
    for i, (phi, L, w) in enumerate(((203, 0.3, 0.052), (345, 0.36, 0.06))):
        nm = 'peel%d' % i; o = on(0.27, phi, 0.0); d = (X * math.cos(rad(phi)) + U * math.sin(rad(phi))); sd = d.cross(ax).normalized(); m.bone(nm, o, 'body')
        def fn(u, v, o=o, d=d, sd=sd, L=L, w=w):
            a = v * 4.4; rr = 0.075 * (1 - 0.45 * v); p = o - ax * 0.05 * (1 - v) + d * (0.0 + rr * math.sin(a) + 0.05 * v) - V((0, 0, 1)) * (L * v) + V((0, 0, 1)) * rr * (1 - math.cos(a)) * 0.5
            return p + sd * (u - 0.5) * 2 * w * (0.3 + 0.7 * ease(v * 3.2)) * (1 - 0.6 * v) + sd * 0.05 * math.sin(v * 5)
        m.sheet(fn, 2, 6, 0.014, PEEL, nm, mat=SK, vc=lambda u, v: mix(PEEL, PEELD, 0.5 * v), back=2.0 if i != 1 else 1.8, thr=180)

    # ---------------------------------------------------------------- motion
    ORD = sorted(range(len(E)), key=lambda i: E[i][0]); tick = lambda t: {'eye%d' % i: P(s=1 + 0.24 * bump(t, 0.12 + 0.056 * k, 0.15 + 0.056 * k, 0.215 + 0.056 * k)) for k, i in enumerate(ORD)}          # it counts with them, left to right
    HANG = {'armL': R(18, 14, 0), 'armR': R(10, -10, 0), 'foreL': R(16, 0, 0)}
    curl = lambda n_, k: {'f%d%s' % (i, n_): R(-105 * k[i], 0, 0) for i in range(4)}
    sway = lambda t, k=1.0, bk=0.0: {**{'st%d' % i: R(bk * 0.5 + 6 * k * sn(t, i * 0.31), 6 * k * sn(t, i * 0.37 + 0.2), 0) for i in range(3)}, **{'st%db' % i: R(bk + 9 * k * sn(t, i * 0.31 - 0.18), 9 * k * sn(t, i * 0.37), 0) for i in range(3)}, **{'peel%d' % i: R(7 * k * sn(t * 2, i * 0.3), 5 * k * sn(t, i * 0.4), 0) for i in range(2)}}
    STP = lambda t, ks: sum((v1 - v0) * seg(t, a, a + 0.035) for (a, v1), v0 in zip(ks, [0] + [k[1] for k in ks]))
    GRP = 'ABCBACCCBA'; NE = len(E)
    blink = lambda t, *q: {'eye%d' % i: P(s=(1, 1, 1 - 0.92 * bump(t, a, a + 0.02, a + 0.05))) for i in range(NE) for a in (q['ABC'.index(GRP[i])] + 0.012 * (i % 3),)}
    DIR.pop('body', None); on_you = lambda p, k=1.0: watch(m, p, DIR, YOU, k)          # every eye on you, whatever the husk is doing
    wander = lambda t, k: {'eye%d' % i: R(9 * k * sn(t, i * 0.37), 0, 20 * k * sn(t * (1 + i % 2), i * 0.23)) for i in range(NE)}

    def idle(t):              # one, two, three, four, and you
        up = cyc(t, 0.05, 0.16, 0.84, 0.95); n_ = [seg(t, 0.2 + 0.14 * i, 0.235 + 0.14 * i) * (1 - seg(t, 0.86, 0.92)) for i in range(4)]
        yaw = STP(t, [(0.2, -16), (0.34, -5), (0.48, 7), (0.62, 17), (0.78, 0)]); nod = sum(bump(t, 0.2 + 0.14 * i, 0.235 + 0.14 * i, 0.3 + 0.14 * i) for i in range(4))
        p = {'body': T(0.012 * sn(t), 0, -0.012 + 0.012 * sn(t * 2), 2 * nod, 2.5 * sn(t), yaw * 0.25), 'eyes': T(0, 0, 0.012 * sn(t * 2), 5 * nod - 2, 0, yaw), 'armL': R(20 + 4 * sn(t * 2), 16, 0), 'foreL': R(20, 0, 4 * sn(t)), 'handL': R(30, 0, 0),
             'armR': R(-6 + 14 * (1 - up), -8 - 4 * (1 - up), 0), 'foreR': R(-22 * up + 14 * (1 - up), 0, 0), 'handR': R(18 - 10 * up - 7 * nod, 0, 10 * up)}
        you = cyc(t, 0.7, 0.76, 0.9, 0.97); p['jaw'] = R(1 + 7 * nod + 11 * bump(t, 0.72, 0.79, 0.92)); p['lid0'] = p['lid1'] = R(-16 * you)
        return on_you(legs(m, merge(p, sway(t), wander(t, 1 - you), tick(t), curl('R', [1 - x if up > 0.01 else 1 - x for x in n_]), curl('L', [0.45, 0.5, 0.55, 0.5]), blink(t, 0.7, 0.70, 0.1), {'se%d' % i: P(s=(1, 1, 1 - 0.9 * bump(t, (0.3, 0.52, 0.12)[i], (0.32, 0.54, 0.14)[i], (0.36, 0.58, 0.18)[i]))) for i in range(3)})), 0.6 + 0.4 * you)
    m.clip('idle', 2.6, idle, True)
    gait(m, dur=0.42, step=0.62, lift=0.15, stance=0.42, bob=0.05, crouch=0.04, sway=0.045, lean=13, roll=8, yaw=13, arm=30, fore=22, bend=20, heel=12, toe=24, narrow=0.06, extra=lambda t: merge(sway(t * 1, 1.6, 9), {'jaw': R(5 + 3 * sn(t * 2)), 'eyes': T(0, 0, 0.02, -9, 0, 9 * math.cos(math.tau * t)), 'armL': R(-18, 10, 0), 'armR': R(-18, -10, 0)}, curl('L', [0.3] * 4), curl('R', [0.3] * 4)))
    strides(m); run_ = m.clips['move']; m.clips['move'] = (run_[0], lambda t: on_you(run_[1](t)), True)
    WIND = {'body': T(0, 0.1, 0.03, -19, 0, 0), 'eyes': T(0, -0.05, 0.075, 4, 0, 0, 1.06), 'jaw': R(13), 'lid0': R(-34), 'lid1': R(-34), 'armL': R(-95, -26, 0), 'armR': R(-105, 26, 0), 'foreL': R(-35, 0, 0), 'foreR': R(-35, 0, 0), 'handL': R(-30), 'handR': R(-30), **sway(0, 0, 16)}
    HIT = {'body': T(0, -0.22, -0.09, 30, 0, 0), 'eyes': T(0, -0.05, 0.05, -18, 0, 0, 1.08), 'jaw': R(17), 'lid0': R(-8), 'lid1': R(-20), 'armL': R(-6, 14, 0), 'armR': R(-6, -14, 0), 'foreL': R(18, 0, 0), 'foreR': R(18, 0, 0), 'handL': R(50), 'handR': R(50), '@L': T(0, -0.14, 0), '@R': T(0, 0.08, 0, 20), **sway(0, 0, -34)}
    m.clip('attack', 0.6, lambda t: on_you(legs(m, merge(seq(t, [(0, {}), (0.3, WIND, 'o'), (0.45, HIT, 'I'), (0.6, {**HIT, **sway(0, 0, 14)}, 'o'), (1, {})]), curl('L', [0.35] * 4), curl('R', [0.35] * 4))), min(1, t * 8, (1 - t) * 4)), False)
    FL = {'body': T(0, 0.12, -0.05, -20, -10, 12), 'eyes': T(0, 0.0, -0.05, -8), 'jaw': R(15), 'armL': R(-40, -34, 0), 'armR': R(-50, 34, 0), 'foreL': R(-40), 'foreR': R(-40), **sway(0, 0, -30), **{'eye%d' % i: P(s=(1, 1, 0.3)) for i in range(NE)}}
    m.clip('hit', 0.36, lambda t: on_you(legs(m, seq(t, [(0, {}), (0.22, FL, 'o'), (0.6, {**sway(0, 0, 14)}), (1, {})])), min(1, t * 6, (1 - t) * 4)), False)

    LINE = sorted(['eye%d' % i for i in range(NE)] + ['se0', 'se1', 'se2'], key=lambda n_: m.bones[n_][0].x)

    def cast(t):              # the count: squinting, they snap open one after another from left to right, and on the last number all of them flare
        fl = cyc(t, 0.74, 0.79, 0.88, 0.95); now = sum(bump(t, 0.05 + 0.05 * i, 0.075 + 0.05 * i, 0.11 + 0.05 * i) for i in range(len(LINE)))
        p = {'body': T(0, -0.06 - 0.05 * fl, 0.02 + 0.012 * now, 10 + 5 * fl, 0, -7 * (1 - fl) + 14 * min(1, t / 0.7) * (1 - fl)), 'eyes': T(0, -0.05, 0.08 + 0.04 * fl, 2 - 4 * fl, 0, 0), 'jaw': R(4 + 6 * now + 14 * fl), 'lid0': R(10 - 40 * fl), 'lid1': R(8 - 40 * fl), 'armL': R(-24 - 22 * fl, 4, 6), 'armR': R(-24 + 5 * now - 22 * fl, -4, -6), 'foreL': R(-14), 'foreR': R(-14), 'handL': R(62 + 6 * now), 'handR': R(62 - 10 * now)}
        for i, n_ in enumerate(LINE):
            a = 0.05 + 0.05 * i; o = seg(t, a, a + 0.03) * (1 - seg(t, 0.95, 1.0)); k = 1 + 0.3 * bump(t, a + 0.01, a + 0.035, a + 0.1) + 0.24 * fl; p[n_] = P(s=(k, k, k * (0.34 + 0.66 * o)))
        return on_you(legs(m, merge(p, sway(t * 2, 1.0, 14), curl('L', [0.9, 0.0, 0.9, 0.95]), curl('R', [0.9, 0.0, 0.9, 0.95]))))
    m.clip('cast', 1.8, cast, True)
    LY = {'jaw': R(15), 'body': T(0.04, 0.16, -0.27, 57, 10, 16), 'eyes': T(0, 0.05, -0.07)}
    for bn, ch, to in (('st0', 'st0b', (-0.62, -0.6, 0.3)), ('st0b', 'se0', (-0.72, -0.84, 0.09)), ('st1', 'st1b', (0.0, -0.72, 0.74)), ('st1b', 'se1', (-0.02, -0.86, 0.46)), ('st2', 'st2b', (0.72, -0.5, 0.26)), ('st2b', 'se2', (0.86, -0.66, 0.07))):          # the stalks go limp
        point(m, LY, bn, ch, to)
    for sx, nm, k in ((1, 'L', 0.0), (-1, 'R', 0.14)):          # four limbs, all the way down
        point(m, LY, 'arm' + nm, 'fore' + nm, (sx * 0.8, -0.1 - k, 0.24)); point(m, LY, 'fore' + nm, 'hand' + nm, (sx * 1.05, -0.45 + k, 0.05)); point(m, LY, 'hand' + nm, V((sx * 0.72, -0.40, 1.0)), (sx * 1.2, -0.8, 0.045))
        point(m, LY, 'leg' + nm, 'shin' + nm, (sx * 0.5, 0.6 + k, 0.2)); point(m, LY, 'shin' + nm, 'foot' + nm, (sx * 0.62, 1.0 + k, 0.09)); point(m, LY, 'foot' + nm, V((sx * 0.33, 0.03, -0.1)), (sx * 0.75, 1.4, 0.06))
    OUT = {}
    for bn, xy, r_, fr, up_ in (('eye1', (0.3, -1.16), 0.131, (0.75, -0.2, 0.6), (-0.6, 0, 0.75)), ('eye0', (-0.34, -0.98), 0.109, (-0.6, -0.5, 0.62), (0.62, 0, 0.6)), ('eye2', (-0.05, -1.36), 0.072, (0.1, 0.5, 0.85), (0, 0.85, -0.5))):          # and three get away
        OUT[bn] = place(m, LY, bn, (xy[0], xy[1], r_), up_, tuple(-q for q in fr))

    def death(t):             # pitches on its open face like something dropped; three eyes roll off, still counting; the rest shut one by one
        p = seq(t, [(0, {}), (0.12, {'body': T(0, 0.02, 0.05, -14, -6, 0), 'armL': R(-80, -40, 0), 'armR': R(-80, 40, 0)}, 'o'), (0.42, LY, 'I'), (0.5, {**LY, 'body': T(0.04, 0.16, -0.23, 49, 10, 16)}, 'o'), (0.6, LY, 'I'), (1, LY)])
        for bn, a in (('eye1', 0.34), ('eye0', 0.4), ('eye2', 0.44)):
            q = seg(t, a, a + 0.44); h_ = abs(math.sin(q * math.pi * 2.5)) * (1 - q) * 0.16; e = OUT[bn]; k = 1 - (1 - q) ** 2; p[bn] = [e[0] * k, e[1] * k, e[2] * k + h_] + [e[3] * k - 360 * (1 - k) * (q > 0), e[4] * k, e[5] * k, 1, 1, 1]
        for i, k in enumerate('BCA'):
            q = seg(t, 0.56 + 0.14 * i, 0.62 + 0.14 * i); p.update({'eye%d' % j: P(s=(1, 1, 1 - 0.9 * q)) for j in range(3, NE) if GRP[j] == k}); q = seg(t, 0.6 + 0.13 * i, 0.66 + 0.13 * i); p['se%d' % i] = p.get('se%d' % i, P())[:6] + [1, 1, 1 - 0.8 * q]
        return p
    m.clip('death', 1.3, death, False)


# ------------------------------------------------------------------ mon_spud_brute
# Fifty pounds of potato that was never bagged small. Somebody started to peel it: the strip is still hanging, and so is the
# peeler, in its shoulder. The field it was pulled from is still on its back and comes off in clods.

@model('mon_spud_brute', tris=9130, size=2.3)
def mon_spud_brute(m):
    b(m)
    SK = 'srfw_stone_smooth'; BK = 'srfw_bark'; MO = 'srfw_moss'
    TAN = C('#96603a'); TANL = C('#b98650'); TAND = C('#43271a'); RUS = C('#74321f'); VSH = C('#4a2f42'); CORK = C('#c79a66'); BLUSH = C('#8c9a48'); FLESH = C('#fff0a0'); SOIL = C('#38241a'); SOILL = C('#6d4a30'); GRS = C('#6fa53c'); LEAF = C('#3f8a3a'); VIO = C('#a94a98'); ROOT = C('#a8845a'); ROOTL = C('#cfae78'); SNAP = C('#e8cf9c'); MOSS = C('#4c6426'); SACK = C('#cfa869'); INK = C('#7d2a20'); EYE = C('#ffae2a'); GUM = C('#260a08'); GUML = C('#8a3b3c'); TNG = C('#87332f'); PRED = C('#d0342a'); UMB = C('#86613f'); UMBD = C('#5a3c28'); UMBL = C('#ad8455'); DUST = C('#cfac78'); PATCH = C('#8f5434')
    m.noise = 0.05; m.dirt = (C('#4a3626'), 0.5, 0.55); m.alias = {'srfw_bone': SK, 'srfw_skin': SK, 'srfw_leaf': SK, 'srfw_cloth': 'srfw_canvas'}; m.cavity = 0.5
    m.bone('body', (0, 0.12, 0.86)); m.bone('chest', (0, 0.1, 1.2), 'body'); m.bone('head', (0, -0.32, 1.58), 'chest'); m.bone('jaw', (0, -0.34, 1.5), 'head')
    stumps(m, (0.3, 0.1, 0.74), (0.37, -0.05, 0.44), (0.38, 0.05, 0.16), 0.5, 0.2)
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + nm, (sx * 0.74, 0.04, 1.7), 'chest'); m.bone('fore' + nm, (sx * 1.0, 0.0, 1.2), 'arm' + nm); m.bone('hand' + nm, (sx * 1.06, -0.16, 0.78), 'fore' + nm)
    # ---- the tuber: big lumps, then small ones
    g = m.group('tuber', voxel=0.028, tris=2060, smooth=3, cavity=0.45); K = dict(fuse=g, mat=SK, sub=3)
    m.ell((0, 0.13, 0.86), (0.46, 0.4, 0.34), TAN, 'body', **K); m.ell((0.02, -0.02, 1.1), (0.6, 0.52, 0.46), TAN, 'body', **K)
    m.ell((0, 0.16, 1.56), (0.82, 0.56, 0.52), TAN, 'chest', **K); m.ell((-0.3, 0.28, 1.82), (0.42, 0.4, 0.32), TAN, 'chest', **K); m.ell((0.34, 0.2, 1.72), (0.4, 0.4, 0.34), TAN, 'chest', **K)
    m.tube([(0.4, -0.3, 1.22), (0.52, -0.25, 1.42), (0.7, -0.14, 1.66)], [0.17, 0.18, 0.17], TAN, 'chest', fuse=g, mat=SK, n=10)          # the breast muscle: the peel runs over it, not down into the armpit
    # ---- the head: a second potato, older and with more to say. Skull and jaw are two skins, so there is a real hole between them
    hd = m.group('head', voxel=0.017, tris=1350, smooth=3, cavity=0.55); KD = dict(fuse=hd, mat=SK, sub=3); jw = m.group('jaw', voxel=0.018, tris=480, smooth=3, cavity=0.5); KJ = dict(fuse=jw, mat=SK, sub=3)
    m.ell((0.03, -0.4, 1.77), (0.33, 0.31, 0.27), TAN, 'head', **KD); m.ell((-0.13, -0.33, 1.93), (0.17, 0.17, 0.11), TAN, 'head', **KD); m.ell((0, -0.2, 1.62), (0.29, 0.26, 0.24), TAN, 'head', **KD)
    m.tube([(-0.31, -0.45, 1.80), (-0.2, -0.66, 1.845), (-0.07, -0.745, 1.80), (0.05, -0.75, 1.795), (0.18, -0.69, 1.885), (0.32, -0.46, 1.86)], [0.085, 0.092, 0.08, 0.088, 0.125, 0.10], TAN, 'head', fuse=hd, mat=SK, n=10)          # the brow: one side carries more of it
    for sx, k in ((1, 1.1), (-1, 0.95)):
        m.ell((sx * 0.245, -0.57, 1.625), (0.125 * k, 0.13, 0.105 * k), TAN, 'head', **KD); m.ell((sx * 0.08, -0.775, 1.63), (0.058, 0.062, 0.05), TAN, 'head', **KD)          # cheeks, nostrils
    m.ell((0.012, -0.815, 1.665), (0.108, 0.105, 0.09), TAN, 'head', **KD); m.cap((0, -0.7, 1.77), (0.01, -0.8, 1.69), 0.06, 0.08, TAN, 'head', fuse=hd, mat=SK); m.ell((0, -0.52, 1.6), (0.25, 0.2, 0.065), TAN, 'head', **KD)
    m.tube([(-0.27, -0.45, 1.545), (-0.2, -0.63, 1.565), (-0.09, -0.72, 1.575), (0.09, -0.72, 1.575), (0.2, -0.63, 1.565), (0.27, -0.45, 1.545)], [0.05, 0.052, 0.047, 0.047, 0.052, 0.05], TAN, 'head', fuse=hd, mat=SK, n=8)          # upper lip
    LIP = [(-0.285, -0.38, 1.47), (-0.275, -0.58, 1.475), (-0.165, -0.77, 1.468), (0.0, -0.83, 1.455), (0.165, -0.77, 1.468), (0.275, -0.58, 1.475), (0.285, -0.38, 1.47)]
    m.tube(LIP, [0.085, 0.07, 0.066, 0.062, 0.066, 0.07, 0.085], TAN, 'jaw', fuse=jw, mat=SK, n=9); m.ell((0, -0.58, 1.375), (0.25, 0.22, 0.095), TAN, 'jaw', **KJ); m.ell((0.02, -0.72, 1.355), (0.13, 0.11, 0.08), TAN, 'jaw', **KJ)
    for sx in (1, -1):
        m.ell((sx * 0.225, -0.42, 1.4), (0.12, 0.17, 0.12), TAN, 'jaw', **KJ)
    for sx, nm in ((1, 'L'), (-1, 'R')):
        k = 1.0 if sx < 0 else 0.93; q = lambda x, y, z: V((sx * x, y, z))
        m.ell(q(0.8, 0.06, 1.68), (0.33 * k, 0.33, 0.32), TAN, 'arm' + nm, **K); m.ell(q(0.93, 0.05, 1.38), (0.2, 0.21, 0.2), TAN, 'arm' + nm, rot=(0, sx * -18, 0), **K); m.ell(q(1.03, 0.12, 1.24), (0.13, 0.12, 0.12), TAN, 'arm' + nm, **K)
        m.ell(q(1.06, -0.02, 1.08), (0.25 * k, 0.265 * k, 0.17), TAN, 'fore' + nm, rot=(-10, sx * 14, 0), **K); m.ell(q(1.0, -0.13, 0.91), (0.215 * k, 0.215 * k, 0.135), TAN, 'fore' + nm, rot=(-22, sx * -16, 0), **K); m.ell(q(1.17, -0.1, 0.96), (0.11, 0.13, 0.12), TAN, 'fore' + nm, **K); m.ell(q(1.06, -0.18, 0.76), (0.125, 0.13, 0.12), TAN, 'hand' + nm, **K)          # three potatoes that grew into each other
        m.ell(q(0.32, 0.08, 0.64), (0.25, 0.26, 0.27), TAN, 'leg' + nm, **K); m.ell(q(0.38, 0.0, 0.34), (0.2, 0.2, 0.23), TAN, 'shin' + nm, **K); m.ell(q(0.385, 0.0, 0.2), (0.16, 0.16, 0.12), TAN, 'foot' + nm, **K)
    m.sculpt(g, s_lumps(1.7, 0.05, seed=12)); m.sculpt(g, s_lumps(4.0, 0.024, seed=3)); m.sculpt(g, s_lumps(9, 0.007, seed=9))
    for sx in (1, -1):          # pinched where they join: elbow, forearm, wrist, knee
        q = lambda x, y, z: V((sx * x, y, z)); hoop = lambda c, d, rx, ry, a0=0, a1=360: [c + frame_zy(d, V((0, 1, 0))) @ V((math.cos(rad(a)) * rx, math.sin(rad(a)) * ry, 0)) for a in range(a0, a1 + 1, 30)]
        m.sculpt(g, s_groove(hoop(q(0.99, 0.02, 1.215), q(0.2, -0.05, -1), 0.21, 0.22), 0.04, 0.045)); m.sculpt(g, s_groove(hoop(q(1.03, -0.07, 0.985), q(-0.3, -0.35, -1), 0.24, 0.24, 20, 320), 0.032, 0.035)); m.sculpt(g, s_groove(hoop(q(0.36, 0.03, 0.47), q(0.1, -0.1, -1), 0.21, 0.22), 0.04, 0.04))
    m.sculpt(g, s_groove([(-0.75, 0.3, 1.3), (-0.4, 0.66, 1.33), (0.0, 0.73, 1.26), (0.4, 0.66, 1.33), (0.72, 0.3, 1.28)], 0.05, 0.045)); m.sculpt(g, s_groove([(0.06, 0.66, 1.95), (0.03, 0.74, 1.6), (0.0, 0.72, 1.3)], 0.05, 0.035))          # and its back is two tubers and a belly
    # hands and feet of their own: three thick fingers and a thumb, every one a small potato. The right one is shut round the club
    hg = m.group('hands', voxel=0.018, tris=960, smooth=2, cavity=0.7); KH = dict(fuse=hg, mat=SK); H = V((-1.06, -0.25, 0.72)); cd = V((-0.1, -0.72, 0.62)).normalized()
    o_ = V((-0.45, -0.55, -0.6)); o_ = (o_ - cd * o_.dot(cd)).normalized(); w_ = cd.cross(o_); s = 0.25; ar = lambda a, r: (o_ * math.cos(rad(a)) + w_ * math.sin(rad(a))) * r
    m.ell(H - o_ * 0.14, (0.15, 0.13, 0.2), TAN, 'handR', rot=frame_zy(cd, o_), sub=3, **KH); m.cap(H - o_ * 0.14, (-1.05, -0.14, 0.86), 0.13, 0.115, TAN, 'handR', **KH)
    KNU = C('#e0b27a'); CRS = C('#4a2a1a'); NAIL = C('#77694f'); HB = V(H); hub = lambda p: (p - HB) - cd * (p - HB).dot(cd)
    for i, (tl, r_, a0, a1) in enumerate(((0.03, 0.079, -128, 98), (-0.012, 0.086, -124, 112), (-0.045, 0.076, -118, 92))):          # shut round the root: every finger at its own tilt, the thumb across them
        z = (i - 1) * 0.156; digit(m, hg, [H + cd * (z + tl * (1 - 2 * k)) + ar(a0 + (a1 - a0) * k, 0.172 + 0.02 * math.sin(math.pi * k)) for k in (0, 0.2, 0.4, 0.6, 0.8, 1)], r_, 'handR', hub, SK, KNU, CRS, NAIL, seed=i + 1)
    digit(m, hg, [H - o_ * 0.1 + cd * 0.12 + ar(128, 0.1), H + cd * 0.21 + ar(122, 0.215), H + cd * 0.17 + ar(82, 0.262), H + cd * 0.1 + ar(38, 0.262), H + cd * 0.05 + ar(6, 0.25)], 0.082, 'handR', hub, SK, KNU, CRS, NAIL, seed=7)
    m.ell((1.06, -0.18, 0.72), (0.15, 0.21, 0.17), TAN, 'handL', sub=3, **KH); m.cap((1.06, -0.18, 0.74), (1.05, -0.13, 0.87), 0.14, 0.115, TAN, 'handL', **KH)
    for i, (y0, y1, L_, r_) in enumerate(((-0.035, 0.0, 0.92, 0.077), (-0.185, -0.185, 1.08, 0.085), (-0.325, -0.365, 1.0, 0.079))):          # hanging open, every finger bent as much as it likes
        digit(m, hg, [(1.1, y0, 0.67), (1.18 + 0.01 * i, y0 + (y1 - y0) * 0.5, 0.67 - 0.12 * L_), (1.175, y1, 0.67 - 0.26 * L_), (1.1 - 0.02 * i, y1, 0.67 - 0.37 * L_), (0.99 - 0.02 * i, y1 - 0.01, 0.67 - 0.41 * L_)], r_, 'handL', lambda p: (p.x - 0.98, 0, (p.z - 0.5) * 0.9), SK, KNU, CRS, NAIL, seed=i + 11)
    digit(m, hg, [(0.99, -0.27, 0.77), (0.93, -0.4, 0.72), (0.875, -0.46, 0.62), (0.875, -0.45, 0.51)], 0.081, 'handL', lambda p: (-0.35, -1.0, 0.25), SK, KNU, CRS, NAIL, seed=17)
    TOES = ((-0.155, -0.27, 0.092, 0.13), (0.0, -0.33, 0.098, 0.14), (0.15, -0.26, 0.086, 0.12))
    for sx, nm in ((1, 'L'), (-1, 'R')):
        q = lambda x, y, z: V((sx * x, y, z)); m.ell(q(0.39, -0.03, 0.12), (0.205, 0.22, 0.118), TAN, 'foot' + nm, sub=3, **KH); m.ell(q(0.385, 0.01, 0.25), (0.165, 0.165, 0.16), TAN, 'foot' + nm, sub=3, **KH)
        for x, y, w, l in TOES:
            m.ell(q(0.39 + x, y, 0.088), (w * 0.86, l, 0.086), TAN, 'foot' + nm, rot=(0, 0, sx * x * 120), sub=3, **KH)
        for x in (-0.078, 0.076):
            m.sculpt(hg, s_groove([q(0.39 + x * 1.35, -0.46, 0.12), q(0.39 + x, -0.27, 0.17), q(0.39 + x * 0.8, -0.16, 0.22)], 0.03, 0.045))
    m.sculpt(hg, s_lumps(7, 0.012, seed=5))
    m.sculpt(hd, s_lumps(3.4, 0.03, seed=12)); m.sculpt(hd, s_lumps(8, 0.01, seed=6)); m.sculpt(jw, s_lumps(5, 0.018, seed=3))
    EY = [(V((0.142, -0.67, 1.728)), 0.098), (V((-0.138, -0.675, 1.712)), 0.09)]
    for sx, (e, r) in zip((1, -1), EY):          # sockets, bags and nostrils
        m.sculpt(hd, s_bulge(e + V((0, -0.05, 0)), (0.125, 0.13, 0.095), -0.06)); m.paint(e + V((0, -0.02, 0.0)), (0.165, 0.15, 0.125), C('#1d0d10'), 0.95, 0.5, group=hd); m.sculpt(hd, s_groove([e + V((-0.09, -0.06, -0.1)), e + V((0, -0.1, -0.125)), e + V((0.09, -0.06, -0.1))], 0.02, 0.012))
        m.sculpt(hd, s_bulge((sx * 0.055, -0.86, 1.622), 0.032, -0.035)); m.paint((sx * 0.055, -0.85, 1.62), (0.034, 0.05, 0.03), C('#160a08'), 1.0, 0.5, group=hd)
    for q in ([(-0.16, -0.7, 1.93), (-0.02, -0.7, 1.9), (0.12, -0.72, 1.99)], [(-0.2, -0.6, 1.99), (0.0, -0.62, 1.97), (0.16, -0.58, 2.03)]):          # a brow that has been frowning since it was a seed
        m.sculpt(hd, s_groove(q, 0.018, 0.016))
    lowskin(m, g, 1130); gl = g + '~'
    EYES = [((-0.66, -0.36, 1.56), 0.085, 12, 1), ((-0.92, 0.36, 1.66), 0.1, -20, 0), ((0.36, 0.7, 1.5), 0.115, 10, 1), ((-0.36, 0.72, 1.17), 0.125, -12, 0), ((0.5, 0.24, 0.6), 0.1, 8, 1), ((-0.5, 0.22, 0.56), 0.11, -10, 0), ((1.3, -0.1, 1.08), 0.09, 20, 1), ((-1.32, -0.04, 1.12), 0.085, -25, 0), ((1.08, 0.22, 1.7), 0.095, 25, 0)]
    for p, r, tu, on_ in EYES:          # eyes as big as saucers: they are what says potato from up there
        m.sculpt(g, s_bulge(p, r * 1.3, -0.3 * r)); spudeye(m, gl, p, r, C('#d9b27c') if p[1] > 0.2 and p[2] < 1.45 else C('#c9a270'), C('#2c190f'), SK, turn=tu, bud=C('#8e3f80') if on_ else None)
    # the peeled place: a clean pale path round the belly and up over the left shoulder
    PATH = [(-0.42, -0.42, 1.08), (-0.15, -0.54, 1.03), (0.15, -0.55, 1.06), (0.4, -0.46, 1.2), (0.56, -0.36, 1.45), (0.74, -0.25, 1.72), (0.82, -0.05, 1.96), (0.76, 0.2, 2.0)]
    pth = [np.array(p) for p in _resample([V(p) for p in PATH], 0.06)]

    def dpath(P_):
        return np.min(np.stack([np.linalg.norm((P_ - p) * (1, 0.75, 1), axis=1) for p in pth]), 0)
    m.sculpt(g, lambda P_, N_: -0.03 * (1 - sstep(dpath(P_) - 0.05 * sstep(P_[:, 2], 1.2, 1.6), 0.15, 0.18)))

    BED = V((-0.15, 0.15, 1.5)); BAX = V((-0.05, 0.42, 0.9)).normalized(); BE1 = V((1, 0, 0)); BE1 = (BE1 - BAX * BE1.dot(BAX)).normalized(); BE2 = BAX.cross(BE1)

    def bed(a):          # how far the earth reaches round the chest, by compass: 0 its left, 90 down the back, 270 the front
        K_ = ((0, 47), (45, 50), (90, 57), (135, 56), (180, 60), (225, 46), (270, 36), (315, 40), (360, 47)); d = math.degrees(a) % 360; return next(x + (y - x) * (0.5 - 0.5 * math.cos(math.pi * (d - p) / (q - p))) for (p, x), (q, y) in zip(K_, K_[1:]) if p <= d <= q)
    if BE2.y < 0:
        raise ValueError('BE2')

    def paint(box, head=False, hand=False):
        def fn(P_, C_):
            up = box['n'][:, 2]; n = fbm(P_, 3.4, 3, 5); f_ = fbm(P_, 1.7, 4, 21); x, y, z = P_[:, 0], P_[:, 1], P_[:, 2]
            C_ = np.outer(np.ones(len(P_)), TAN if head else UMB) * (1 + (0.25 if head else 0.18) * n)[:, None]; C_ = C_ + (np.array(RUS if head else UMBD) - C_) * ((0.8 if head else 0.6) * sstep(fbm(P_, 2.4, 4, 33), -0.08, 0.3))[:, None]          # warm russet is for the face; the rest is cold cellar earth
            C_ = C_ + (np.array(TANL if head else UMBL) - C_) * (0.4 * sstep(f_, -0.05, 0.32))[:, None]
            if not head:          # the face's own russet carried over the shoulders, the back and the forearms in big soft clouds
                pk = np.maximum(sstep(z, 1.35, 1.6) * np.maximum(sstep(np.abs(x), 0.5, 0.75), sstep(y, 0.15, 0.4)), sstep(np.abs(x), 0.85, 0.95) * sstep(z, 0.72, 0.85) * (1 - sstep(z, 1.12, 1.3))); C_ = C_ + (np.array(PATCH) - C_) * (0.72 * pk * sstep(fbm(P_, 1.5, 3, 91) + 0.12, -0.05, 0.2))[:, None]
                C_ = C_ * (1 - 0.35 * np.exp(-(((x / 0.42) ** 2 + ((z - 1.6) / 0.4) ** 2)) ** 2) * (y < 0))[:, None]          # and shade behind the head, so it stands out
            C_ = C_ + (np.array(BLUSH) - C_) * (0.3 * np.exp(-((np.linalg.norm(P_ - np.array((-0.62, -0.1, 1.85)), axis=1) / 0.42) ** 2)) * (0.75 + 0.5 * f_))[:, None]
            C_ = C_ + (np.array(VSH) - C_) * ((0.6 if head else 0.24) * sstep(-up + 0.3 * n, 0.0, 0.8))[:, None]          # and violet underneath
            C_ = C_ + (np.array(TAND if head else UMBD) - C_) * (0.6 * sstep(vnoise(P_, 9, 40), 0.42, 0.66))[:, None]
            ds = sstep(up + 0.55 * n + 0.25 * vnoise(P_, 11, 61), 0.35, 0.95) * np.maximum(sstep(z, 1.5, 1.8), np.maximum(0.9 * (np.abs(x) > 0.8) * (z < 0.95), 0.55 * (z < 0.3))); C_ = C_ + (np.array(DUST) - C_) * (0.72 * ds)[:, None]          # dry soil dust on shoulders, brow, knuckles and toes
            if not head:          # under the peel it is pale too, so nothing dark can show through when the shoulder works
                C_ = C_ + (np.array(C('#d3bd84')) - C_) * (1 - sstep(dpath(P_), 0.1, 0.15))[:, None]
            if not head:          # what looks up is dusty and pale, what looks down is cellar: he has to be a potato in a dark room too
                top = sstep(up + 0.18 * n, 0.1, 0.75) * sstep(z, 0.55, 1.35); C_ = C_ + (np.array(C('#d3a770')) - C_) * (0.62 * top)[:, None]; C_ = C_ + (np.array(C('#c08a5a')) - C_) * ((0.55 if hand else 0) * (z > 0.42) * (np.abs(x) > 0.75))[:, None]; bk = sstep(y, 0.1, 0.4) * (1 - sstep(z, 1.3, 1.6)); C_ = C_ + (np.array(C('#bd8a58')) - C_) * (0.72 * np.maximum(bk, (z < 0.95) * (np.abs(x) < 0.72)) * (0.8 + 0.5 * n))[:, None]; C_ = C_ * (0.8 + 0.2 * np.maximum(sstep(z, 0.35, 1.15) if not hand else (z > 0.42) * 1.0, 0.55 * sstep(up, 0.3, 0.8)))[:, None] * (1 - 0.3 * sstep(-up, 0.1, 0.8))[:, None]
                ed = np.zeros(len(P_))
                for sx in (1, -1):          # worn pale where one lump shoulders over the next
                    for c_, d_ in (((sx * 0.99, 0.02, 1.215), (sx * 0.2, -0.05, -1)), ((sx * 1.03, -0.07, 0.985), (sx * -0.3, -0.35, -1)), ((sx * 0.9, 0.0, 1.5), (sx * 0.5, -0.05, -1))):
                        h_ = (P_ - np.array(c_)) @ (np.array(d_) / np.linalg.norm(d_)); ed = np.maximum(ed, np.exp(-((h_ - 0.075) / 0.028) ** 2) * (np.linalg.norm(P_ - np.array(c_), axis=1) < 0.36) * sstep(vnoise(P_, 7, 15), -0.35, 0.05))
                C_ = C_ + (np.array(C('#e2c08a')) - C_) * (0.55 * ed)[:, None]
            D_ = P_ - np.array(BED); D_ = D_ / np.maximum(1e-6, np.linalg.norm(D_, axis=1))[:, None]; th_ = np.degrees(np.arccos(np.clip(D_ @ np.array(BAX), -1, 1))); az = np.arctan2(D_ @ np.array(BE2), D_ @ np.array(BE1)); hi = (1 - sstep(th_ - np.array([bed(q) for q in az]) + 9 * n, 0, 26)) * (z > 1.1) * (np.abs(x) < 1.0); lo = 1 - sstep(P_[:, 2] + 0.16 * vnoise(P_, 5, 50) + 0.08 * vnoise(P_, 14, 51), 0.25, 0.7) * (np.abs(P_[:, 0]) < 0.72); C_ = C_ if head else C_ * (1 + 0.3 * np.maximum(sstep(np.abs(x), 0.7, 0.95), 1 - sstep(z, 0.6, 0.85)))[:, None]; return C_ + (np.array(C('#4e3322')) - C_) * np.maximum(0.62 * hi * (not head), 0.26 * lo)[:, None]          # earth on its back, earth to its knees
        return fn

    def gob(x_, y0, z0, up):          # the inside of the mouth: whatever is behind the lips and faces the other lip
        def fn(P_, C_):
            box = nb[up]; q = np.maximum(np.abs(P_[:, 0]) / x_, 0); f = 1 - sstep(q, 0.85, 1.05); d = sstep(P_[:, 1], y0, y0 + 0.05) * sstep(box['n'][:, 2] * (-1 if up else 1), 0.0, 0.4) * f * (P_[:, 2] < z0 if up else P_[:, 2] > z0); return C_ + (np.array(GUM) - C_) * d[:, None]
        return fn
    nb = {True: normals_of(m, hd), False: normals_of(m, jw)}
    m.pattern(hg, paint(normals_of(m, hg), hand=True)); m.pattern(g, paint(normals_of(m, g))); m.pattern(hd, paint(nb[True], True)); m.pattern(hd, gob(0.25, -0.71, 1.6, True)); m.pattern(jw, paint(nb[False], True)); m.pattern(jw, gob(0.26, -0.79, 1.38, False)); m.gtri.update({hd: 690, jw: 245, hg: 470})
    CUTS = (0.0, 0.17, 0.33, 0.52, 0.68, 0.86, 9)

    def fv(t, u):          # starch, dull: every stroke of the knife is its own flat, and the edge has begun to brown
        k = sum(t + 0.09 * u * (1 if q_ % 2 else -1) >= c_ for q_, c_ in enumerate(CUTS)); st = (0.55, 0.15, 0.8, 0.35, 0.65, 0.2, 0.5)[k % 7]; c_ = mix(C('#b3955a'), C('#f3ead0'), st + 0.12 * math.sin(u * 31 + k)); return mix(c_, C('#8a5a2c'), max(0.0, min(0.9, (abs(u) - 0.26) / 0.2)) + 0.12 * (0.5 + 0.5 * math.sin(t * 37 + u * 9)))
    wd = lambda t: 0.27 + 0.1 * ease(t); band(m, gl, PATH, wd, SK, fv, th=0.02, nv=4, step=0.11)
    for i, (p, r_) in enumerate((((-0.24, -0.6, 1.07), 0.03), ((0.09, -0.62, 1.0), 0.024), ((0.27, -0.6, 1.12), 0.028), ((0.88, -0.2, 1.86), 0.022))):          # eyes the peeler did not dig out
        blot(m, g, p, r_, C('#1d0f0a'), SK, n=7, seed=i + 60, lift=0.028, rise=-0.006, edge=C('#7a4a26'), stretch=1.3, turn=40 * i)
    for a, b_ in ((-0.62, -0.46), (0.46, 0.62)):          # the cut edge of the skin, standing up on both sides
        band(m, gl, PATH, wd, SK, lambda t, u, a=a: mix(UMBL, C('#5a3318'), 0.1 + 0.7 * (abs(u) < 0.53)), th=0.04, nv=2, step=0.12, u0=a, u1=b_)
    # ---- the mouth: a dark throat a hand deep, a gum with four teeth that never met, a tongue
    m.ell((0, -0.4, 1.51), (0.25, 0.15, 0.17), GUM, 'head', fuse=None, mat=SK, sub=2)
    GP = [V(p) for p in ((-0.225, -0.5, 1.505), (-0.2, -0.61, 1.515), (-0.115, -0.735, 1.51), (0, -0.775, 1.5), (0.115, -0.735, 1.51), (0.2, -0.61, 1.515), (0.225, -0.5, 1.505))]
    m.tube(GP, [0.02, 0.04, 0.042, 0.04, 0.042, 0.04, 0.02], GUML, 'jaw', fuse=None, mat=SK, n=6, sub=1); pc = m.ell((0.01, -0.55, 1.485), (0.13, 0.17, 0.05), TNG, 'jaw', fuse=None, mat=SK, sub=2, rot=(8, 0, 4)); pc['vc'] = [mix(GUM, dark(TNG, 0.55) if abs(v.x - 0.01) < 0.03 else TNG, max(0, min(1, (-0.42 - v.y) / 0.18))) for v in pc['v']]
    for x, y, h, w, t_ in ((-0.21, -0.6, 0.17, 0.082, -9), (-0.1, -0.745, 0.085, 0.07, 6), (0.075, -0.765, 0.105, 0.076, -7), (0.2, -0.62, 0.2, 0.088, 8)):          # tusks of old enamel, stained at the root
        o = V((x, y, 1.495)); pc = m.tube([o, o + V((x * 0.12, -0.012, h * 0.5)), o + V((x * 0.02 + t_ * 0.0012, 0.0, h))], [w * 0.5, w * 0.44, w * 0.16], TOOTH, 'jaw', fuse=None, mat=SK, n=6, sub=1); pc['vc'] = [mix(C('#9a6a34'), C('#fff3d2'), max(0, min(1, (v.z - o.z - 0.02) / (h * 0.55)))) for v in pc['v']]
    # ---- face: small hot eyes deep under the brow
    for sx, (e, r) in zip((1, -1), EY):
        eye3(m, e, r, (sx * 0.08, -1, 0.02), 'head', (C('#c24a04'), C('#ff9a10'), C('#ffe27a')), C('#e2cf94'), ti=0.76, pupil=0.46, n=14, lid=dark(RUS, 0.75), drop=0.34, tilt=sx * 20, lidmat=SK, bag=0.12, bagcol=RUS, blood=6, slit=0.62, imat=LIT)
    for i, (p, r_, c_, st, tu) in enumerate((((0.2, -0.72, 1.95), 0.05, CORK, 1.5, 20), ((0.3, -0.66, 1.62), 0.045, TAND, 1.2, 0), ((-0.3, -0.62, 1.66), 0.05, CORK, 1.4, 50), ((0.06, -0.92, 1.69), 0.026, TAND, 1.2, 0), ((-0.13, -0.84, 1.37), 0.036, TAND, 1.2, 0))):
        blot(m, hd if p[2] > 1.5 else jw, p, r_, c_, SK, n=7, seed=i + 2, stretch=st, turn=tu, lift=0.004, rise=0.005)
    # russeting where the skin gave up and went to cork
    for i, (p, r_, tu) in enumerate((((0.56, 0.5, 1.5), 0.17, 20), ((0.1, 0.62, 1.16), 0.17, 40))):
        scab(m, gl, p, r_ * 0.95, i + 5, (C('#5a3822'), C('#8f6440'), C('#b98d60')), SK, turn=tu)
    for sx, nm in ((1, 'L'), (-1, 'R')):          # root hairs on the toes, and nails nobody has cut
        for j, (x, y, w, l) in enumerate(TOES):
            o = V((sx * (0.39 + x * 1.08), y - l * 0.72, 0.13)); blot(m, hg, o, w * 0.5, CORK, SK, n=7, seed=j, lift=0.006, rise=0.012, edge=dark(CORK, 0.6)); d = V((sx * x * 1.2, -0.5, 0)); e = V((sx * (0.39 + x), y + 0.02, 0.165)); m.tube([e, e + d * 0.12 + V((0, 0, 0.05)), e + d * 0.26 + V((0, 0, 0.0))], [0.011, 0.008, 0.002], CORK, 'foot' + nm, fuse=None, mat=SK, n=3, sub=1)
    # ---- the strip of peel, still attached, and the peeler
    m.bone('strip', (-0.36, -0.52, 1.14), 'body'); m.bone('strip2', (-0.42, -0.6, 0.88), 'strip')
    def strip(u, v):
        a = v * 7.0; rr = 0.1 * (1 - 0.25 * v); o = V((-0.36, -0.4, 1.1)) + V((-0.12 * v, -0.17 * min(1, v * 3), -0.62 * v))
        return o + V((-math.sin(a) * rr * 0.7, -rr * (1 - math.cos(a)) * 0.8, 0)) + V((0.25, 0.1, 1)).normalized() * ((u - 0.5) * 0.19 * (1 - 0.3 * v))
    m.sheet(strip, 2, 8, 0.02, TAN, 'strip', mat=SK, vc=lambda u, v: mix(TAN, TAND, 0.35 * v), back=1.7, thr=180, wfn=lambda u, v: {'strip': 1 - ease(v * 1.6 - 0.3), 'strip2': ease(v * 1.6 - 0.3)})
    F = Fr((0.62, 0.1, 2.06), (24, 28, 20))
    m.bone('peeler', F.o, 'chest')
    m.lathe([(0, 0.1), (0.04, 0.11), (0.05, 0.2), (0.042, 0.3), (0.056, 0.42), (0.04, 0.5), (0, 0.51)], PRED, 'peeler', base=F.o, axis=F.d(0, 0, 1), n=7, mat='gloss', thr=60)
    m.tube([F.p(0, 0, 0.13), F.p(-0.07, 0, 0.06), F.p(-0.075, 0, -0.1), F.p(0.0, 0, -0.14), F.p(0.075, 0, -0.1), F.p(0.07, 0, 0.06), F.p(0, 0, 0.13)], 0.016, C('#aeb6bf'), 'peeler', fuse=None, mat='gloss', n=4, sub=1)
    # ---- the field on its back: turned soil, stones, a potato plant that thinks nothing has happened
    def crumbs(on):
        for a, k, r in ((205, 0.5, 0.06), (330, 0.45, 0.05), (95, 0.55, 0.065)):
            m.ell(on(a, k, 0.01)[0], (r, r * 1.1, r * 0.75), C('#a39a90'), 'chest', fuse=None, mat=SK, sub=1)
        m.ell(on(262, 0.42, 0.03)[0], (0.085, 0.075, 0.07), TANL, 'chest', fuse=None, mat=SK, sub=1); m.ell(on(55, 0.6, 0.025)[0], (0.09, 0.08, 0.075), TAN, 'chest', fuse=None, mat=SK, sub=1)          # its young
        for a, k, r in ((75, 1.12, 0.045), (112, 1.1, 0.06), (150, 1.14, 0.05), (188, 1.1, 0.045), (35, 1.12, 0.04)):          # what has rolled off it
            p, w = on(a, k, -0.004); m.ell(p, (r, r * 0.9, r * 0.8), SOILL if r < 0.05 else SOIL, 'chest', fuse=None, mat=MO, sub=1, rot=(a, a * 2, 0)); m.pieces[-1]['w'] = [w] * len(m.pieces[-1]['v'])
        rg = random.Random(8)
        for a in (12, 60, 88, 128, 172, 212, 300):
            p, w = on(a, rg.uniform(0.7, 0.9), -0.01); d = (p - V((-0.15, 0.2, 1.75))).normalized() + V((rg.uniform(-0.3, 0.3), rg.uniform(-0.3, 0.3), 0.7)); L_ = rg.uniform(0.16, 0.25); m.tube([p, p + d * L_ * 0.35, p + d * L_ * 0.62 + V((d.x, d.y, 0)) * 0.05 - V((0, 0, 0.01))], [0.02, 0.017, 0.002], GRS, 'chest', fuse=None, mat=SK, n=3, sub=1); m.pieces[-1]['vc'] = [mix(dark(GRS, 0.5), light(GRS, 0.15), min(1.0, (v - p).length / L_)) for v in m.pieces[-1]['v']]
    m.under = {g: lambda c, n_: (lambda d: c.z > 1.45 and math.degrees(d.angle(BAX)) < 0.78 * bed(math.atan2(d.dot(BE2), d.dot(BE1))))((c - BED).normalized())}          # nobody digs there
    turf(m, gl, BED, BAX, bed, None, 'chest', SOIL, SOILL, MO, things=crumbs)
    PB = V((-0.36, 0.3, 2.2)); m.bone('sod', PB, 'chest'); m.bone('sod2', PB + V((0, 0, 0.26)), 'sod')
    for i, (a, el, L, w) in enumerate(((-95, 48, 0.5, 0.13), (-30, 40, 0.48, 0.125), (35, 52, 0.52, 0.13), (100, 44, 0.48, 0.12), (165, 38, 0.5, 0.13), (225, 46, 0.46, 0.12))):
        d = V((math.cos(rad(a)) * math.cos(rad(el)), math.sin(rad(a)) * math.cos(rad(el)), math.sin(rad(el)))); sd = V((-math.sin(rad(a)), math.cos(rad(a)), 0)); leaf3(m, PB - V((0, 0, 0.05)), d, sd, L, w, mix(LEAF, GRS, 0.25 * (i % 4)) if i != 4 else C('#b3a23c'), ['sod', 'sod2'], curl=0.55, wave=0.022, seed=i + 3, rib=C('#c7dc88'), stalk=0.25, nu=2, nv=4)
    for (x, y, z) in ((-0.42, 0.18, 2.68), (-0.24, 0.32, 2.72)):
        m.tube([PB, PB.lerp(V((x, y, z)), 0.6), (x, y, z)], [0.014, 0.012, 0.008], GRS, 'sod2', fuse=None, mat=SK, n=4, sub=1)
        for j in range(5):
            a = j * math.tau / 5; q = V((x, y, z)); m.shardlike = None
            m.fin([q, q + V((math.cos(a - 0.45) * 0.055, math.sin(a - 0.45) * 0.055, 0.02)), q + V((math.cos(a) * 0.085, math.sin(a) * 0.085, 0.015)), q + V((math.cos(a + 0.45) * 0.055, math.sin(a + 0.45) * 0.055, 0.02))], 0.012, C('#f0e6f4'), 'sod2', mat=SK)
        rivet(m, V((x, y, z + 0.01)), (0, 0, 1), 0.028, C('#ffcf3a'), 'sod2', mat=SK, k=5)
    # ---- a sack for modesty: burlap, rope, half a stencil
    m.bone('sackF', (0, -0.36, 0.92), 'body'); m.bone('sackB', (0, 0.48, 0.92), 'body')
    i0 = len(m.pieces); rope_belt(m, (0.01, 0.05, 0.965), 0.585, 0.53, 0.037, C('#a57c46'), 'body', n=20, wob=0.01, sag=0.045, k=3, knot=-52); snug(m, i0, gl, (0.01, 0.05, 0.965), 0.585, 0.53, 0.012); i0 = len(m.pieces)
    for bn, a0, a1, L, sd in (('sackF', -142, -38, 0.46, 2), ('sackB', 40, 140, 0.42, 5)):
        skirt(m, (0, 0.1, 0.94), (0.53, 0.5), (0.56, 0.56), L, SACK, bn, n=10, rows=2, k=6, amp=0.03, rag=0.32, a0=a0, a1=a1, mat='srfw_canvas', th=0.022, seed=sd, tip=dark(SACK, 0.55),
              vc=(lambda u, v: INK if (0.3 < v < 0.7 and 0.2 < u < 0.8 and int(u * 12) % 2 == 0) else mix(SACK, dark(SACK, 0.55), v * v)) if bn == 'sackF' else None)
    snug(m, i0, gl, (0, 0.1, 0.94), 0.53, 0.5, 0.004, keep=True)
    # ---- the club: a mandrake of a root, pulled up with its ground
    H = V((-1.06, -0.25, 0.72)); cd = V((-0.1, -0.72, 0.62)).normalized(); m.bone('club', H, 'handR'); q = lambda t_, x=0.0, z=0.0: H + cd * t_ + V((1, 0, 0)) * x + V((0, 0.62, 0.72)) * z
    r_ = m.group('club', voxel=0.021, tris=510, smooth=2, cavity=0.75); KC = dict(fuse=r_, mat=BK)
    m.tube([q(-0.38), q(-0.15, 0.015), q(0.15, -0.02), q(0.45, 0.02, 0.02), q(0.75, 0.0, 0.0), q(1.03, 0.0, 0.02), q(1.24)], [0.1, 0.095, 0.1, 0.135, 0.24, 0.29, 0.13], ROOT, 'club', n=10, **KC)
    for t_, x, z, r in ((0.8, 0.24, 0.05, 0.19), (1.02, -0.25, 0.08, 0.2), (1.12, 0.17, -0.17, 0.19), (0.72, -0.14, -0.19, 0.165), (1.04, 0.03, 0.26, 0.2)):
        m.ell(q(t_, x, z), r, ROOT, 'club', sub=3, **KC)
    for t_, x, z, L in ((1.18, 0.12, 0.12, 0.34), (1.14, -0.2, 0.05, 0.36), (0.98, 0.36, 0.05, 0.3), (0.86, -0.36, 0.1, 0.28), (0.98, 0.1, 0.38, 0.26), (1.16, 0.0, -0.22, 0.32)):
        o = q(t_ - 0.06, x * 0.5, z * 0.5); e = V((x, 0, 0)) + V((0, 0.62, 0.72)) * z + cd * (t_ - 0.8); e.normalize(); m.tube([o, o + e * (0.14 + L * 0.45), o + e * (0.12 + L * 0.8) + V((0.03, 0, -0.03)), o + e * (0.12 + L) + V((0.05, 0, -0.1))], [0.08, 0.058, 0.046, 0.038], ROOT, 'club', n=6, sub=1, fuse=None, mat=BK); m.pieces[-1]['vc'] = [mix(ROOT, SNAP, max(0.0, min(1.0, ((v - o).length - 0.1 - L * 0.5) / 0.06))) for v in m.pieces[-1]['v']]          # snapped off, and cream where they snapped
    m.sculpt(r_, s_bark(0.016, across=5, along=3.2, axis=cd, seed=4)); m.sculpt(r_, s_lumps(5, 0.02, seed=9))
    for a in (25, 145, 262):          # split along the grain, heartwood showing
        dd = V((math.cos(rad(a)), 0, 0)) + V((0, 0.62, 0.72)) * math.sin(rad(a)); m.sculpt(r_, s_groove([q(0.3) + dd * 0.12, q(0.62) + dd * 0.2, q(1.0) + dd * 0.34], 0.026, 0.05))
    for i, (t_, x, z, d, r) in enumerate(((0.36, 0.0, 0.0, (0.3, -0.6, 0.8), 0.055), (0.86, 0.3, -0.02, (1, -0.3, 0.2), 0.09), (0.98, -0.34, 0.05, (-1, -0.2, 0.5), 0.085))):          # knots: a dark hole with a swollen lip
        blot(m, r_, q(t_, x, z), r * 1.5, ROOTL, BK, n=8, seed=i + 3, lift=0.012, rise=0.02, edge=dark(ROOT, 0.7), d=V(d).normalized()); blot(m, r_, q(t_, x, z), r * 0.85, C('#1c100a'), BK, n=7, seed=i + 9, lift=0.036, rise=-0.012, edge=C('#3a2415'), d=V(d).normalized())
    cap_ = V((-0.75, 0.55, 0.36)).normalized()

    def mossy(P_):          # a cap of moss: it sits on the side that was up when the thing still stood in the ground
        o = np.array(q(0.98)); return (P_ - o) @ np.array(cap_) - 0.17 + 0.18 * fbm(P_, 4, 2, 17) - 6 * np.maximum(0, 0.62 - (P_ - np.array(H)) @ np.array(cd))

    def clubp(P_, C_):
        C_ = C_ * (1 + 0.3 * fbm(P_, 7, 3, 7))[:, None]; C_ = C_ + (np.array(ROOTL) - C_) * (0.6 * sstep((P_ - np.array(H)) @ np.array(cd), 0.3, 0.7))[:, None]; C_ = C_ + (np.array(C('#5f432c')) - C_) * (0.55 * (1 - sstep((P_ - np.array(H)) @ np.array(cd), 0.1, 0.4)))[:, None]
        mo = mossy(P_); C_ = C_ + (np.array(C('#4f3a22')) - C_) * (0.6 * np.exp(-((mo + 0.03) / 0.03) ** 2))[:, None]; mc = np.array(MOSS) * (0.8 + 0.7 * sstep(vnoise(P_, 12, 7), -0.2, 0.6))[:, None]; return C_ + (mc - C_) * sstep(mo, -0.01, 0.02)[:, None]
    m.pattern(r_, clubp); m.sculpt(r_, lambda P_, N_: 0.028 * sstep(mossy(P_), -0.01, 0.03)); m.gmat = {**getattr(m, 'gmat', {}), r_: lambda c: MO if mossy(np.array([tuple(c)]))[0] > 0.005 else BK}
    for t_, x, z, r in ((1.2, 0.2, 0.02, 0.1), (0.78, -0.2, -0.16, 0.1)):
        pc = m.ell(q(t_, x, z), (r, r, r * 0.8), SOIL, 'club', fuse=None, mat=MO, sub=1); pc['vc'] = [mix(SOIL, SOILL, max(0, min(1, 0.4 + noise.noise(v * 14)))) for v in pc['v']]
    # ---- clods: they let go, drop, burst and are back before you look
    AN = [(-0.74, -0.06, 1.92, 0.085), (0.2, 0.02, 2.02, 0.07), (-0.25, 0.76, 1.75, 0.09), (-1.0, 0.3, 1.8, 0.07), (0.45, 0.66, 1.75, 0.075)]
    for i, (x, y, z, r) in enumerate(AN):
        m.bone('clod%d' % i, (x, y, z), 'root'); rr = random.Random(i)
        pc = m.ell((x, y, z), (r, r * 0.9, r * 0.8), SOIL if i % 2 else SOILL, 'clod%d' % i, fuse=None, mat=MO, sub=1); pc['v'] = [V((x, y, z)) + (v - V((x, y, z))) * rr.uniform(0.75, 1.25) for v in pc['v']]; pc['vc'] = [mix(SOIL, SOILL, max(0.15, min(1, 0.55 + noise.noise(v * 11)))) for v in pc['v']]

    def clods(t, k=1.0, off=0.0):
        p = {}
        for i, (x, y, z, r) in enumerate(AN):
            u = (t + i / len(AN) + off) % 1.0; f = max(0.0, min(1.0, (u - 0.25) / 0.3)); s_ = seg(u, 0.03, 0.2) * (1 - seg(u, 0.56, 0.68)); fl = 0.35 * seg(u, 0.55, 0.66)
            p['clod%d' % i] = P((x * 0.14 * f, (0.12 if y > 0.2 else -0.16) * f, -(z - r * 0.8) * f * f), (200 * f, 90 * f, 0), (max(0.01, s_ * (1 + fl)),) * 2 + (max(0.01, s_ * (1 - fl)),))
        return p
    GONE = {'clod%d' % i: P(s=0.01) for i in range(len(AN))}

    def spill(t, t0, r0=0.7):          # all of them at once, thrown outward
        p = {}
        for i, (x, y, z, r) in enumerate(AN):
            f = max(0.0, min(1.0, (t - t0 - 0.02 * i) / 0.42)); a = i * 2.4 + 0.5
            p['clod%d' % i] = P((math.cos(a) * r0 * f, math.sin(a) * r0 * f, 0.5 * math.sin(math.pi * min(1, f * 1.2)) * (1 - f) - (z - r * 0.8) * f * f), (300 * f, 140 * f, 0), 0.01 if f <= 0 else 1.25)
        return p

    # ---------------------------------------------------------------- motion
    UPC = V((-0.08, 0.55, 0.82)).normalized(); GO = (V((-1.06, -0.25, 0.72)) - V((-1.05, -0.14, 0.86))); GO = (GO - cd * GO.dot(cd)).normalized()
    def shoulder(pose, arm=(-0.5, 0.1, -0.8), fore=(0.03, -0.86, 0.5), club=UPC, out=(-0.1, -0.86, 0.5)):          # the club lies on the shoulder: up where one can see all of it
        aim2(m, pose, 'armR', (-0.26, -0.04, -0.5), (0, -1, 0), arm, (0, -1, 0)); aim2(m, pose, 'foreR', (-0.06, -0.16, -0.42), (0, -1, 0), fore, (0, 0.5, 0.86)); aim2(m, pose, 'handR', cd, o_, club, out); return pose
    HOLD = shoulder({'armR': R(0, 0, 0), 'foreR': R(0), 'handR': R(0), 'armL': R(4, 6, 0)}); print('HOLD', {k: [round(x) for x in HOLD[k][3:6]] for k in ('armR', 'foreR', 'handR')}); plus = lambda a, b_: {k: [x + y for x, y in zip(a.get(k, _ID)[:6], b_.get(k, _ID)[:6])] + [1, 1, 1] for k in set(a) | set(b_)}

    def alike(pose, ref):          # the same turn, said the way ref says it: no arm goes the long way round
        for k in ('armR', 'foreR', 'handR'):
            e = Euler([rad(x) for x in pose[k][3:6]], 'XYZ'); e.make_compatible(Euler([rad(x) for x in ref[k][3:6]], 'XYZ')); pose[k] = pose[k][:3] + [math.degrees(x) for x in e] + [1, 1, 1]
        return pose

    def idle(t):
        a = sn(t); d = sn(t, -0.12)
        return legs(m, merge(HOLD, {'body': T(0.03 * sn(t), 0, -0.03 + 0.015 * sn(t * 2), 1.5, 1.6 * a, 0), 'chest': P((0, 0, 0), (2.4 * sn(t * 2, -0.05), -1.6 * a, 2.5 * a), (1 + 0.012 * sn(t * 2), 1 + 0.02 * sn(t * 2), 1)), 'head': R(-3 * sn(t * 2, -0.15) + 2, 0, 9 * sn(t, 0.2)), 'jaw': R(3 + 3 * sn(t * 2, -0.2) + 12 * bump(t, 0.6, 0.68, 0.8), 0, 4 * bump(t, 0.6, 0.7, 0.8)),
                             'armL': R(3 * d, 0, 0), 'armR': R(3 * sn(t * 2, -0.1), 0, 0), 'foreL': R(-5 + 4 * d, 0, 0), 'club': R(3 * sn(t * 2, -0.2), 2 * a, 0), 'sod': R(5 * sn(t * 2, -0.2), 4 * a, 0), 'sod2': R(7 * sn(t * 2, -0.35), 6 * d, 0), 'strip': R(3 * a, 3 * d, 0), 'strip2': R(6 * d, 8 * a, 0), 'peeler': R(2 * sn(t * 2, -0.2), 0, 0), 'sackF': R(2 * a, 0, 0)}, clods(t)))
    m.clip('idle', 2.6, idle, True)
    gait(m, dur=0.68, step=0.871, lift=0.17, stance=0.42, bob=0.05, crouch=0.07, sway=0.09, lean=9, roll=7, yaw=9, arm=24, fore=10, bend=10, heel=12, toe=26, narrow=0.05, armk=(1.1, 0.12),
         extra=lambda t: merge(HOLD, {'jaw': R(8 + 5 * sn(t * 2), 0, 0), 'head': R(-2, 0, 0), 'club': R(-4 * sn(t * 2, -0.1), 3 * sn(t), 0), 'sod': R(-8 + 9 * sn(t * 2, -0.2), 8 * sn(t, -0.1), 0), 'sod2': R(-12 + 12 * sn(t * 2, -0.35), 10 * sn(t, -0.2), 0), 'strip': R(8 * sn(t * 2), 9 * sn(t, -0.1), 0), 'strip2': R(12 * sn(t * 2, -0.2), 16 * sn(t, -0.25), 0), 'peeler': R(5 * sn(t * 2, -0.2), 0, 0), 'sackF': R(-14 - 10 * abs(sn(t)), 0, 5 * sn(t)), 'sackB': R(8 + 8 * abs(sn(t)), 0, 5 * sn(t))}, clods(t)))
    strides(m)
    WIND = {'body': T(-0.04, 0.12, -0.02, -10, 4, -8), 'chest': R(-14, 6, -22), 'head': R(6, 0, 20), 'jaw': R(20, 0, 0), 'armR': R(-150, 16, 0), 'foreR': R(-40, 0, 0), 'handR': R(-6), 'club': R(-20), 'armL': R(-40, -16, 0), 'foreL': R(-40, 0, 0), 'sod': R(10), 'sod2': R(14), 'strip2': R(20), '@L': T(0, -0.1, 0.0)}
    aim2(m, WIND, 'armR', (-0.26, -0.04, -0.5), (0, -1, 0), (-0.9, -0.05, 0.22), (0, -0.25, 1)); aim2(m, WIND, 'foreR', (-0.06, -0.16, -0.42), (0, -1, 0), (-0.68, -0.1, 0.62), (0.6, -0.3, 0.5)); WIND['handR'] = R(0); WIND['club'] = R(0); W_ = _wm(m, WIND, 'handR').to_translation(); point(m, WIND, 'handR', cd, W_ + V((-0.12, -0.25, 0.95))); alike(WIND, HOLD); print('WIND', {k: [round(x) for x in WIND[k][3:6]] for k in ('armR', 'foreR', 'handR')})          # up and well out: the club stands clear of the arm that swings it
    SLAM = {'body': T(0.03, -0.3, -0.17, 22, 0, 10), 'chest': R(22, -4, 16), 'head': R(-28, 0, -12), 'jaw': R(-6, 0, 0), 'armR': R(-26, 6, 8), 'foreR': R(-6, 0, 0), 'handR': R(10), 'club': R(22), 'armL': R(34, -14, 0), 'foreL': R(-20, 0, 0), 'sod': R(-20), 'sod2': R(-34), 'strip': R(-24), 'strip2': R(-30), 'peeler': R(-12), 'sackF': R(-20), '@L': T(0, -0.26, 0), '@R': T(0, 0.12, 0, 22)}
    m.clip('attack', 0.72, lambda t: legs(m, merge(seq(t, [(0, HOLD), (0.36, WIND, 'o'), (0.52, SLAM, 'I'), (0.68, {**SLAM, 'body': T(0.03, -0.3, -0.13, 19, 0, 10), 'sod': R(16), 'sod2': R(24)}, 'o'), (1, HOLD)]), spill(t, 0.5) if 0.5 < t < 0.97 else GONE)), False)
    m.clip('hit', 0.38, lambda t: legs(m, merge(seq(t, [(0, HOLD), (0.24, {**plus(HOLD, {'armR': R(-10, 8, 0), 'foreR': R(6), 'club': R(8)}), 'body': T(0, 0.1, -0.03, -8, -4, 8), 'chest': R(-10, -6, 10), 'head': R(-14, 10, 14), 'jaw': R(22), 'armL': R(-30, -14, 0), 'foreL': R(-24), 'sod': R(-20), 'sod2': R(-30), 'strip2': R(-30), 'peeler': R(-14)}, 'o'), (0.6, {**HOLD, 'sod': R(12), 'sod2': R(16)}), (1, HOLD)]), spill(t, 0.05, 0.5) if t < 0.9 else GONE)), False)
    m.clip('cast', 1.3, lambda t: legs(m, merge({'body': T(0, 0.02, -0.05, -6, 0, 3 * sn(t)), 'chest': R(-12 + 3 * sn(t * 4), 0, 4 * sn(t)), 'head': R(-14 + 3 * sn(t * 4), 5 * sn(t * 2), 0), 'jaw': R(30 + 5 * sn(t * 4), 0, 0), 'armL': R(-30, -34, 0), 'foreL': R(-60 + 5 * sn(t * 2), 0, 0), 'armR': R(-34, 34, 0), 'foreR': R(-50 + 5 * sn(t * 2), 0, 0), 'sod': R(9 * sn(t * 4)), 'sod2': R(12 * sn(t * 4, -0.2)), 'strip2': R(12 * sn(t * 2))}, clods(t))), True)
    KN = {'body': T(0, -0.12, -0.36, 14, 0, 0), 'chest': R(12), 'head': R(16, 0, 10), 'jaw': R(16), 'armL': R(-14, -8, 0), 'armR': R(-10, 10, 0), 'foreL': R(-20), 'foreR': R(-10), 'handR': R(24, 0, -30), '@L': T(0.04, 0.12, 0), '@R': T(-0.04, 0.2, 0, 24)}
    LY = {'body': T(0, -0.55, -0.42, 78, 0, 6), 'chest': R(6, 0, -4), 'head': R(-22, 16, 20), 'jaw': R(14), 'armL': R(-98, -34, 0), 'armR': R(-110, 30, 0), 'foreL': R(-24, 0, 20), 'foreR': R(-10), 'handR': R(-14), 'club': R(24), 'sackB': R(16), 'sackF': R(14), 'sod': R(-20, 14, 0), 'sod2': R(-34, 20, 0), 'strip': R(-60), 'peeler': R(-8)}
    for nm, sx, k in (('L', 1, 0.0), ('R', -1, 0.06)):          # the legs lie down too, soles to the ceiling
        point(m, LY, 'leg' + nm, 'shin' + nm, (sx * 0.62, 0.6 + k, 0.2)); point(m, LY, 'shin' + nm, 'foot' + nm, (sx * 0.72, 1.2 + k, 0.13)); point(m, LY, 'foot' + nm, V((sx * 0.39, -0.36, 0.09)), (sx * 0.95, 1.9, 0.0))

    for nm, sx, e_, h_ in (('L', 1, (1.38, -1.02, 0.26), (1.5, -1.5, 0.15)), ('R', -1, (-1.38, -1.0, 0.28), (-1.42, -1.5, 0.22))):          # arms out along the floor, no higher than the shoulder: past that the skin behind it is a sail
        LY['arm' + nm] = R(-60, sx * -30, 0); LY['fore' + nm] = R(-10); point(m, LY, 'arm' + nm, 'fore' + nm, e_); point(m, LY, 'fore' + nm, 'hand' + nm, h_)
    aim2(m, LY, 'head', (0, -1, 0), (0, 0, 1), (0.55, -0.5, 0.67), (-0.8, -0.5, 0.33)); LY['jaw'] = R(22); LY['head'][:3] = [0.06, -0.02, 0.16]; LY['sod'] = R(-52, -12, 0); LY['sod2'] = R(-18, -14, 0)          # and the head to one side, so that it is still somebody
    LY['club'] = R(0); LY['handR'] = R(0); W_ = _wm(m, LY, 'handR').to_translation(); point(m, LY, 'handR', cd, W_ + V((-0.85, -0.6, 0.1)))
    alike(KN, HOLD); alike(LY, KN); print('LY', {k: ([round(x) for x in LY[k][3:6]], [round(x, 2) for x in _wm(m, LY, k).to_translation()]) for k in ('armR', 'foreR', 'handR', 'armL', 'foreL')})

    def death(t):              # knees, a think about it, then its face. The field slides off over its head
        p = seq(t, [(0, HOLD), (0.1, {**HOLD, 'body': T(0, 0.05, 0.0, -8), 'head': R(-16), 'jaw': R(24)}, 'o'), (0.34, KN, 'I'), (0.44, {**KN, 'head': R(6, 0, -8)}), (0.66, LY, 'I'), (0.74, {**LY, 'body': T(0, -0.55, -0.37, 75, 0, 6)}, 'o'), (0.82, LY, 'I'), (1, {**LY, 'sod': R(-64, -14, 0), 'sod2': R(-30, -20, 0)}, 'o')])
        return merge(legs(m, p) if t < 0.44 else p if t > 0.66 else (lambda a, b_, k: {n: [x + (y - x) * k for x, y in zip(a.get(n, _ID), b_.get(n, _ID))] for n in set(a) | set(b_)})(legs(m, p), {k: v for k, v in p.items() if k[0] != '@'}, seg(t, 0.44, 0.66)), spill(t, 0.6, 0.95) if t > 0.6 else GONE)
    m.clip('death', 1.5, death, False); tally(m)


# ------------------------------------------------------------------ mon_sproutling_guard
# A turnip who took an oath. Leaf plume, a visor cut from a tin, a slice of radish for a shield with one bite out of it (it has
# never said whose), and a carrot, couched.

@model('mon_sproutling_guard', tris=9120, size=1.8)
def mon_sproutling_guard(m):
    b(m)
    SK = 'srfw_skin'; LF = 'srfw_skin'; TIN = 'srfw_iron'
    PUR = C('#7f2a78'); PURL = C('#c060ae'); CRM = C('#f0e4c4'); CRMD = C('#c9b184'); LEAF = C('#3f9438'); LEAFL = C('#8cc64a'); LEAFD = C('#24632f'); RIB = C('#d6e8a2'); STEELC = C('#a9b2ae'); RED = C('#d0214a'); FLE = C('#fbf1ee'); RAY = C('#e2607f'); CAR = C('#f0761a'); CARL = C('#ffa03c'); CARD = C('#a8450e'); TW = C('#b98f50'); GLOW = C('#c8ff4a'); RUST = C('#8a4a22'); DARK = C('#07050a'); m.noise = 0.05
    m.dirt = (C('#5a4028'), 0.35, 0.55); m.alias = {'srfw_bone': SK, 'srfw_canvas': SK, 'srfw_leaf': SK}; m.wear = 1.35
    m.bone('body', (0, 0.02, 0.56)); m.bone('chest', (0, 0.02, 0.76), 'body'); m.bone('head', (0, 0.0, 1.13), 'chest')
    m.bone('tail', (0, 0.2, 0.42), 'body'); stumps(m, (0.15, 0.03, 0.56), (0.2, -0.08, 0.33), (0.2, 0.03, 0.1), 0.24, 0.12)
    SH = (0.35, 0.02, 0.98)
    m.bone('armL', SH, 'chest'); m.bone('foreL', (0.5, -0.06, 0.76), 'armL'); m.bone('shield', (0.42, -0.36, 0.78), 'foreL')
    m.bone('armR', (-SH[0], SH[1], SH[2]), 'chest'); m.bone('foreR', (-0.52, 0.04, 0.75), 'armR'); m.bone('handR', (-0.56, -0.2, 0.72), 'foreR'); m.bone('lance', (-0.57, -0.23, 0.72), 'handR')
    # ---- body: a turnip, purple on top, waisted like a breastplate; the tap root is its tail
    g = m.group('root', voxel=0.0165, tris=1000, smooth=3, cavity=0.4); K = dict(fuse=g, mat=SK)
    TZ = [0.49, 0.56, 0.62, 0.665, 0.705, 0.745, 0.785, 0.822, 0.858, 0.895, 0.94, 0.99, 1.04, 1.09]; TR = [0.205, 0.242, 0.254, 0.272, 0.304, 0.336, 0.358, 0.372, 0.379, 0.379, 0.368, 0.335, 0.27, 0.16]
    CB = C('#fbeecb'); BLU = C('#d58aa8'); NT = 28

    def turnip(a, z, d=0.0):          # wrung in at the waist, full in the shoulder, never quite round
        r = float(np.interp(z, TZ, TR)); r *= 1 + 0.02 * math.sin(3 * a + 0.8 + z * 3) + 0.012 * math.sin(5 * a - 2 + z * 7) - 0.02 * max(0, math.cos(7 * a + 1.3)) ** 6 * float(sstep(np.array(z), 0.86, 1.04)); return V((math.cos(a) * (r + d), 0.02 + math.sin(a) * (r + d) * 0.97, z))
    tide = lambda a: 0.845 + 0.032 * math.sin(3 * a + 1.1) + 0.022 * math.sin(5 * a - 0.6) + 0.01 * math.sin(11 * a)          # where the sun stopped: a soft wave, not a line

    def tcol(a, z):
        n_ = noise.noise(V((math.cos(a) * 2.6, math.sin(a) * 2.6, z * 2.4))); st_ = noise.noise(V((math.cos(a) * 9, math.sin(a) * 9, z * 1.6))); k = (z - tide(a)) / 0.115 + 0.18 * st_; c = mix(CRM, CB, max(0, min(1, 0.5 + n_))); c = mix(c, CRMD, 0.55 * max(0.0, min(1.0, (0.72 - z) / 0.14)))
        c = mix(c, BLU, max(0.0, min(1.0, (k + 0.9) / 0.9)) ** 1.5 * 0.85); c = mix(c, PURL, max(0.0, min(1.0, k + 0.1))); c = mix(c, PUR, max(0.0, min(1.0, k * 0.62 - 0.25)) * 0.9); return mix(c, C('#4a3220'), 0.7 * max(0.0, min(1.0, (0.56 - z) / 0.1)))
    v = [turnip(math.tau * i / NT, z) for i in range(NT) for z in TZ]; pc = raw(m, v, grid(NT, len(TZ) - 1, True), [tcol(math.tau * i / NT, z) for i in range(NT) for z in TZ], 'chest', SK, away=(0, 0.02, 0.8)); pc['w'] = [{'body': 1 - k, 'chest': k} for _ in range(NT) for z in TZ for k in (float(sstep(np.array(z), 0.58, 0.78)),)]
    rnd = random.Random(8)
    for i, (a0, z, span) in enumerate(((-2.35, 0.75, 1.5), (0.7, 0.755, 1.4), (2.35, 0.735, 1.3), (1.7, 0.795, 1.2), (-0.35, 0.805, 0.8), (-2.2, 1.0, 1.1), (0.9, 1.01, 1.0))):          # growth rings, hair-fine, that start and stop
        n = max(4, int(span / 0.24)); v, vc = [], []
        for j in range(n + 1):
            u = j / n; a = a0 + span * (u - 0.5); zz = z + 0.007 * math.sin(a * 4 + i) + 0.004 * math.sin(a * 9); w_ = 0.0048 * math.sin(math.pi * min(1, max(0, u))) ** 0.6 + 0.0004
            for sg in (-1, 1):
                v.append(turnip(a, zz + sg * w_, 0.0022)); vc.append(mix(tcol(a, zz), C('#8a5a3c') if z < 0.86 else C('#4a1450'), 0.5))
        pc = raw(m, v, grid(n, 1), vc, 'chest', SK, away=(0, 0.02, 0.8)); k = float(sstep(np.array(z), 0.58, 0.78)); pc['w'] = [{'body': 1 - k, 'chest': k}] * len(v)
    for i, (a, z, L) in enumerate(((-1.95, 0.77, 0.055), (-0.35, 0.76, 0.045), (1.25, 0.78, 0.065), (2.75, 0.79, 0.05))):          # and scars where the side roots were pulled: a dark lens with a pale lip
        v = [turnip(a + math.cos(q) * L * s_ / 0.36, z + math.sin(q) * L * 0.3 * s_, h) for s_, h in ((1.35, 0.001), (1.0, 0.009), (0.55, 0.003)) for q in (math.tau * j / 8 for j in range(8))]; raw(m, v, [(r_ * 8 + j, r_ * 8 + (j + 1) % 8, r_ * 8 + 8 + (j + 1) % 8, r_ * 8 + 8 + j) for r_ in range(2) for j in range(8)] + [tuple(range(16, 24))], [tcol(a, z)] * 8 + [mix(tcol(a, z), CB, 0.6)] * 8 + [C('#8a5f44')] * 8, 'chest', SK, away=(0, 0.02, 0.8))
    m.ell((0, 0.03, 0.555), (0.235, 0.215, 0.135), CRM, 'body', sub=3, **K)          # and there is something between them
    m.tube([(0, 0.1, 0.52), (0.0, 0.22, 0.4), (0.02, 0.33, 0.27), (-0.02, 0.45, 0.2), (0.02, 0.55, 0.24)], [0.13, 0.08, 0.045, 0.024, 0.008], CRM, n=8, bones=['body', 'tail', 'tail', 'tail', 'tail'], **K)
    HZ = [(1.31, 0.226), (1.4, 0.222), (1.455, 0.197), (1.49, 0.155), (1.515, 0.1), (1.525, 0.04)]; NH = 17
    v = [V((math.cos(a) * r * k, math.sin(a) * r * k, z)) for a in (math.tau * i / NH for i in range(NH)) for z, r in HZ for k in (1 - 0.05 * max(0, math.cos(5 * a + 0.5)) ** 4 * (z > 1.4),)]; raw(m, v, grid(NH, len(HZ) - 1, True), [mix(PUR, PURL, max(0, min(0.8, 0.35 + noise.noise(V((p.x * 14, p.y * 14, p.z * 3))) + (0.35 if p.z > 1.5 else 0)))) for p in v], 'head', SK, away=(0, 0, 1.3))
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.tube([(sx * 0.07, 0.03, 0.64), (sx * 0.145, 0.025, 0.55), (sx * 0.195, -0.065, 0.335), (sx * 0.2, 0.02, 0.11)], [0.13, 0.122, 0.082, 0.075], CRM, n=8, bones=['body', 'leg' + nm, 'shin' + nm, 'foot' + nm], **K)          # the thigh starts inside the belly, on the belly's own bone
        for z_, y_, r_ in ((0.345, -0.058, 0.096),):          # it kneels a lot: root rings, one over the other
            pc = m.torus((sx * 0.194, y_, z_), r_ - 0.013, 0.0145, CRMD, ('leg' if z_ > 0.35 else 'shin') + nm, n=8, m=3, rot=(12, 0, 0), fuse=None, mat=SK); pc['vc'] = [mix(mix(CRMD, PUR, 0.25), C('#6a4c34'), max(0.0, min(0.9, 0.35 + 0.9 * noise.noise(v * 19) + (0.35 if math.hypot(v.x - sx * 0.194, v.y - y_) < r_ else 0)))) for v in pc['v']]
        for x, y in ((-0.075, -0.17), (0.02, -0.21), (0.11, -0.14), (0.02, 0.13)):
            m.tube([(sx * 0.2, 0.02, 0.09), (sx * (0.2 + x * 0.6), y * 0.6, 0.06), (sx * (0.2 + x * 1.15), y, 0.02)], [0.065, 0.045, 0.016], CRM, 'foot' + nm, n=6, sub=1, **K)
    m.tube([(0.2, 0.02, 0.93), (0.345, 0.01, 0.955), (0.44, 0.0, 0.875), (0.5, -0.06, 0.76)], [0.08, 0.1, 0.082, 0.07], CRM, n=8, bones=['chest', 'chest', 'armL', 'armL'], **K); m.tube([(0.5, -0.06, 0.76), (0.47, -0.15, 0.755), (0.425, -0.225, 0.748)], [0.07, 0.064, 0.05], CRM, 'foreL', n=8, **K)
    m.tube([(-0.2, 0.02, 0.93), (-0.345, 0.03, 0.955), (-0.45, 0.05, 0.875), (-0.52, 0.04, 0.75)], [0.08, 0.1, 0.082, 0.07], CRM, n=8, bones=['chest', 'chest', 'armR', 'armR'], **K); m.tube([(-0.52, 0.04, 0.75), (-0.55, -0.1, 0.71), (-0.56, -0.18, 0.72)], [0.07, 0.066, 0.06], CRM, 'foreR', n=8, **K)
    LD = V((0.06, -0.72, 0.69)).normalized(); GH = V((-0.57, -0.23, 0.72))
    rootgrip(m, GH, LD, (-0.3, -0.7, -0.5), 0.043, 0.037, CRM, C('#9a6f78'), C('#7d5236'), 'handR', thumb=1)
    SN = V((0.3, -1, 0.34)).normalized(); SC = V((0.44, -0.44, 0.8)); MS = at(SC, SN, (0.25, 0.2, 1)); GL = MS @ V((0, 0, -0.19)); GA = (MS.to_3x3() @ V((0, 1, 0))).normalized()          # the shield hangs on a root bent into a handle, and he holds it
    m.tube([MS @ V((x, y, z)) for x, y, z in ((0.01, -0.21, -0.07), (0, -0.16, -0.15), (0, -0.07, -0.19), (0, 0.07, -0.19), (0, 0.16, -0.15), (-0.01, 0.21, -0.07))], [0.034, 0.028, 0.024, 0.024, 0.028, 0.036], C('#8a5f34'), 'shield', fuse=None, mat=SK, n=6, sub=1)
    m.bone('fingL', GL - SN * 0.05, 'foreL'); rootgrip(m, GL, GA, SN, 0.024, 0.036, CRM, C('#9a6f78'), C('#7d5236'), 'foreL', fing='fingL', thumb=1)

    def paint(P_, C_):
        z = P_[:, 2]; an = np.arctan2(P_[:, 1], P_[:, 0]); r = np.hypot(P_[:, 0], P_[:, 1]); trunk = np.zeros(len(P_), bool); C_ = np.outer(np.ones(len(P_)), CRM); st_ = vnoise(np.stack([np.cos(an) * 5.5, np.sin(an) * 5.5, z * 1.3], 1), 1.0, 3); st2 = vnoise(np.stack([np.cos(an) * 13, np.sin(an) * 13, z * 2.2], 1), 1.0, 4)
        C_ = C_ + (np.array(CRMD) - C_) * (0.5 * sstep(fbm(P_, 6, 3, 9), 0.0, 0.3))[:, None]
        k = np.where(trunk & (z < 1.09), sstep(z + 0.13 * st_ + 0.07 * st2, 0.8, 0.9), 0); top = k; C_ = C_ + (np.array(PUR) - C_) * top[:, None]          # the purple runs down in streaks and stops
        C_ = C_ + (np.array(PURL) - C_) * (0.6 * top * sstep(st2 + 0.4 * st_, 0.05, 0.4))[:, None]
        ring_ = np.exp(-((((z * 17 + 0.5 * vnoise(P_, 4, 6)) % 1.0) - 0.5) / 0.09) ** 2) * trunk * sstep(vnoise(P_, 7, 14), -0.25, 0.1); C_ = C_ * (1 - 0.42 * ring_)[:, None]          # growth rings, broken
        sc = sstep(vnoise(P_ * (1, 1, 2.4), 13, 40), 0.5, 0.6); C_ = C_ + (np.array(C('#8d6a3e')) - C_) * (0.7 * sc)[:, None]
        lo = (1 - sstep(z + 0.09 * vnoise(P_, 9, 50) + 0.05 * vnoise(P_, 24, 51), 0.44, 0.62)) * trunk; lo = np.maximum(lo, 0.8 * (1 - sstep(z + 0.04 * vnoise(P_, 14, 52), 0.05, 0.17))); C_ = C_ + (np.array(C('#4a3220')) - C_) * (0.75 * lo)[:, None]
        leg = (r > 0.1) & (z < 0.62) & (P_[:, 1] < 0.13) & ~trunk | (z < 0.42) & (P_[:, 1] < 0.13); n_ = vnoise(P_, 12, 71); hp = leg * sstep(z + 0.06 * n_, 0.36, 0.47); C_ = C_ + (np.array(PUR) - C_) * (0.8 * hp)[:, None]          # violet from the hip, gone by the knee
        gr = leg * np.maximum.reduce([np.exp(-((z + 0.12 * P_[:, 1] - c) / 0.0085) ** 2) for c in (0.263, 0.31, 0.351, 0.395)]); C_ = C_ * (1 - 0.6 * gr)[:, None]
        C_ = C_ + (np.array(PURL) - C_) * (0.85 * (np.abs(P_[:, 0]) > 0.27) * (z > 0.6) * sstep(z + 0.03 * n_, 0.84, 0.95))[:, None]; so = leg * (1 - sstep(z + 0.05 * n_, 0.08, 0.21)); return C_ + (np.array(C('#46301f')) - C_) * (0.88 * so)[:, None]          # and field soil to the ankle
    m.pattern(g, paint)
    m.sculpt(g, s_ridge(7, 0.006, seed=5)); m.sculpt(g, s_lumps(3, 0.014))
    for k in range(6):          # root hairs, where it was wrung out of the ground
        a = k * 2.4 + 0.5; q = turnip(a, 0.5 + 0.05 * (k % 4)); n = V((math.cos(a), math.sin(a), 0)); m.tube([q - n * 0.01, q + n * 0.05 - V((0, 0, 0.03)), q + n * 0.07 - V((0.02 * (k % 3 - 1), 0, 0.09 + 0.02 * (k % 3)))], [0.012, 0.008, 0.002], CRMD, 'body', fuse=None, mat=SK, n=4, sub=1)
    for sx in (1, -1):          # little root hairs round the ankles
        for k in range(3):
            a = k * math.tau / 3 + 0.4; z = 0.13 + 0.025 * (k % 3); m.stud(g, (sx * 0.2 + 0.08 * math.cos(a), 0.02 + 0.08 * math.sin(a), z), (math.cos(a), math.sin(a), 0), lambda q, n, k=k: m.tube([q - n * 0.01, q + n * 0.035 - V((0, 0, 0.012)), q + n * 0.05 - V((0.012 * (k % 3 - 1), 0, 0.05))], [0.009, 0.006, 0.0015], CRMD, 'root', fuse=None, mat=SK, n=3, sub=1))
    # ---- helm: a whole tin can pulled down over the ears. The lid is still on its hinge
    m.bone('eyes', (0, -0.2, 1.337), 'head'); m.bone('visor', (0, 0.0, 1.16), 'head'); ZB, ZT, RC = 1.115, 1.485, 0.29
    m.ell((0, -0.06, 1.33), (0.236, 0.207, 0.14), DARK, 'head', fuse=None, mat=SK, sub=2)
    AN = [0, 7, 15, 24, 33, 42, 51, 58, 72, 90, 110, 133, 157]; AN = [-a for a in AN[:0:-1]] + AN + [180]; ZS = [0.0, 0.055, 0.075, 0.095, 0.115, 0.14, None, None, 0.29, 0.31, 0.33, 0.35, 0.37]; RIB_ = {2: 0.012, 4: 0.012, 9: 0.012, 11: 0.012}; J = len(ZS) - 1; na = len(AN)

    def can(a, j, d=0.0):
        k = min(1.0, abs(a) / 55); zz = ZS[j] if ZS[j] is not None else (0.182 + 0.014 * k if j == 6 else 0.237 + 0.036 * k ** 0.8)          # the slit frowns
        r = RC + RIB_.get(j, 0) + d + 0.009 * noise.noise(V((math.sin(rad(a)) * 2, math.cos(rad(a)) * 2, zz * 5))); q = V((math.sin(rad(a)), -math.cos(rad(a)), 0))
        for a0, z0, ra, dz, dp in ((-62, 0.3, 20, 0.07, 0.03), (118, 0.2, 26, 0.09, 0.035), (30, 0.06, 12, 0.05, 0.018)):
            r -= dp * math.exp(-((a - a0) / ra) ** 2 - ((zz - z0) / dz) ** 2)
        return q * r + V((0, 0.0, ZB + zz))

    def rust(p, j=0):
        n = noise.fractal(p * 7, 1.0, 2.0, 3) + 0.25 * (1 - (p.z - ZB) / 0.2 if p.z < ZB + 0.2 else 0); return mix(mix(STEELC, C('#f0f3e6'), 0.6 if j in RIB_ else 0.0), RUST, max(0.0, min(0.92, n * 1.7)))
    v = [can(a, j) for a in AN for j in range(J + 1)]; hole = {(i, 6) for i in range(na) if abs(AN[i] + (AN[(i + 1) % na] - AN[i]) / 2) > 5 and max(abs(AN[i]), abs(AN[(i + 1) % na])) <= 58}
    raw(m, v, grid(na, J, True, hole), [mix(rust(p, i % (J + 1)), C('#a9b83a'), 0.5 if i % (J + 1) in (6, 7) and abs(AN[i // (J + 1)]) < 60 else 0.0) for i, p in enumerate(v)], 'visor', TIN, thr=38, away=(0, 0, 1.3))
    ins = [q * 0.93 + V((0, 0, q.z * 0.07)) for q in v]; raw(m, ins, [tuple(reversed(f)) for i, f in enumerate(grid(na, J, True)) if i % J == J - 1], mix(DARK, RUST, 0.12), 'visor', SK, toward=None)
    pc = m.pieces[-1]; pc['f'] = [f if (lambda n_, c_: n_.x * c_.x + n_.y * c_.y < 0)((pc['v'][f[1]] - pc['v'][f[0]]).cross(pc['v'][f[2]] - pc['v'][f[0]]), pc['v'][f[0]]) else list(reversed(f)) for f in pc['f']]
    for sg in (1, -1):          # the cut edge of the slit, turned out like a lip
        A_ = [sg * a for a in (7, 15, 24, 33, 42, 51, 58)]; loop = [can(a, 7, 0.004) for a in A_] + [can(a, 6, 0.004) for a in reversed(A_)]; m.tube(loop + loop[:2], 0.0105, C('#d9dccb'), 'visor', fuse=None, mat=TIN, n=3, sub=1); m.pieces[-1]['vc'] = [mix(mix(C('#dfe2d2'), RUST, max(0, min(0.9, noise.noise(p * 16) + 0.15))), C('#cfe03a'), 0.42) for p in m.pieces[-1]['v']]
    for z, r in ((ZB, RC + 0.006), (ZT, RC + 0.004)):          # rolled rims
        m.torus((0, 0, z), r, 0.0155, STEELC, 'visor', n=20, m=3, mat=TIN); m.pieces[-1]['vc'] = [mix(C('#e4e8da'), RUST, max(0, min(0.85, noise.noise(p * 9) * 1.4 + 0.1))) for p in m.pieces[-1]['v']]
    for sx in (1, -1):          # breaths, punched with a nail
        for k, (a, z) in enumerate(((12, 0.045), (21, 0.045), (30, 0.045), (16.5, 0.025), (25.5, 0.025))):
            o = can(sx * a, 0, 0.0) + V((0, 0, z)); n_ = V((o.x, o.y, 0)).normalized(); t_ = V((-n_.y, n_.x, 0)); raw(m, [o + n_ * 0.005 + (t_ * math.cos(math.tau * i / 6) + V((0, 0, 1)) * math.sin(math.tau * i / 6)) * 0.0105 for i in range(6)], [(0, 1, 2, 3, 4, 5)], DARK, 'visor', SK, toward=n_)
        c_ = V((sx * 0.108, -0.262, 1.337)); d_ = V((sx * 0.36, -1, 0.03)).normalized(); t_ = V((-d_.y, d_.x, 0)).normalized() * sx; t_ = (t_ + V((0, 0, 0.3))).normalized(); u_ = d_.cross(t_) * (1 if d_.cross(t_).z > 0 else -1)          # and two lights a long way in
        rim_ = [c_ + t_ * (x * 0.073) + u_ * (y * 0.034) for x, y in ((-1, -0.25), (-0.6, 0.35), (0, 0.72), (0.6, 0.85), (1, 0.6), (0.72, -0.3), (0.2, -0.85), (-0.45, -0.85))]; raw(m, rim_ + [c_ + d_ * 0.014], [(k, (k + 1) % 8, 8) for k in range(8)], [C('#5c8a00')] * 8 + [C('#fbffc0')], 'eyes', LIT, toward=d_)
    WITHIN['mon_sproutling_guard'] = {'srfw_iron': lambda P_: 0.5 * np.exp(-((P_[:, 2] - 1.335) / 0.04) ** 2) * np.maximum(np.exp(-((P_[:, 0] - 0.12) / 0.085) ** 2), np.exp(-((P_[:, 0] + 0.12) / 0.085) ** 2)) * (P_[:, 1] < -0.15)}          # and their light on the cut tin
    # what is left of the label, and the lid
    LA, LZ = [61, 69, 78, 87, 96, 105, 114, 123, 131], [0.055, 0.1, 0.15, 0.2, 0.26, 0.31]; v, vc = [], []
    for i, a in enumerate(LA):
        for j, z in enumerate(LZ):
            k = (i in (0, len(LA) - 1)) + (j in (0, len(LZ) - 1)); jg = 0.02 * noise.noise(V((i * 1.7, j * 2.3, 5))) * k; q = V((math.sin(rad(a + jg * 260)), -math.cos(rad(a + jg * 260)), 0)); zz = z + jg * 1.6 - (0.05 if i == 0 and j > 3 else 0); rr = RC + 0.016 - 0.035 * math.exp(-((a - 118) / 26) ** 2 - ((zz - 0.2) / 0.09) ** 2) + (0.03 if i == 0 and j > 2 else 0)
            v.append(q * rr + V((0, 0, ZB + zz))); inn = 3 <= i <= 6 and 2 <= j <= 3; vc.append(mix(PURL if inn else C('#c8332a') if j in (0, 5) else C('#f0e3bd'), C('#6a4a2a'), 0.5 * max(0, noise.noise(v[-1] * 11)) + 0.25 * (k > 0)))
    raw(m, v, grid(len(LA) - 1, len(LZ) - 1), vc, 'visor', SK, away=(0, 0, 1.3))
    LH = V((-0.19, 0.215, ZT + 0.005)); m.bone('lid', LH, 'visor'); ld = V((-0.42, 0.34, 0.84)).normalized(); ls = V((0.9, 0.43, 0)).normalized(); ln = ld.cross(ls).normalized(); ln = ln if ln.y < 0 else -ln; n = 18; TINO = lambda p, q: mix(dark(rust(p, 0), 0.42), C('#c9d2c4'), q)          # old tin: dark in the dish, bright only where it is rubbed
   
    lp = lambda k, f, h: LH + ld * 0.245 + (ld * -math.cos(math.tau * k / n) + ls * math.sin(math.tau * k / n)) * 0.24 * f * (1 + (0.012 * math.sin(k * 2.7) if f > 0.95 and 2 < k < n - 2 else 0)) + ln * (h + 0.012 * math.sin(math.tau * k / n * 2) * f)
    for h, sg in ((0.005, 1), (-0.005, -1)):
        v = [lp(k, f, h * 1.0 + hh * 1.0) for f, hh in ((1, 0.012), (0.88, 0.0), (0.8, -0.034), (0.5, -0.062), (0.44, -0.05)) for k in range(n)] + [LH + ld * 0.245 + ln * (h - 0.066)]; f_ = [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(4) for k in range(n)] + [(4 * n + k, 4 * n + (k + 1) % n, 5 * n) for k in range(n)]; raw(m, v, f_, [TINO(p, (0.75, 0.5, 0.05, 0.0, 0.3, 0.05)[i // n]) for i, p in enumerate(v)], 'lid', TIN, thr=30, toward=ln * sg)
    # ---- the plume: leaves front to back like a crest, tied where they leave the crown
    TP = V((0, 0.02, 1.5)); m.bone('crest', TP, 'head'); m.bone('crest2', TP + V((0, 0.08, 0.26)), 'crest'); m.bone('crest3', TP + V((0, 0.3, 0.42)), 'crest2')
    m.torus(TP + V((0, 0, 0.05)), 0.075, 0.024, TW, 'crest', mat='srfw_canvas', n=10, m=3); m.torus(TP + V((0, 0, 0.09)), 0.07, 0.02, dark(TW, 0.8), 'crest', rot=(6, 0, 0), mat='srfw_canvas', n=10, m=3)
    for i, (y, el, yaw_, L, w, bn, cc, tr) in enumerate(((-0.045, 108, 8, 0.4, 0.115, ('crest',), LEAFL, ()), (-0.02, 84, -14, 0.58, 0.15, ('crest', 'crest2'), LEAF, ((1, 0.62, 0.6),)))):
        d = Matrix.Rotation(rad(yaw_), 3, 'Z') @ V((0, math.cos(rad(el)), math.sin(rad(el)))); up = Matrix.Rotation(rad(yaw_), 3, 'Z') @ V((0, -math.sin(rad(el)), math.cos(rad(el)))); cabbage(m, TP + V((0, y, 0.05)), d, up, L, w, cc, list(bn), arch=0.95, cup=0.5, wave=0.07, tear=tr, wide=0.6, tip=0.3, seed=i + 2, stalk=0.2, rows=5)
    for i, (yaw_, el, L, w, cc, bk) in enumerate(((36, 40, 0.68, 0.175, mix(LEAF, LEAFL, 0.15), 0), (-40, 34, 0.64, 0.17, mix(LEAF, LEAFL, 0.4), 0), (-4, 63, 0.74, 0.19, mix(LEAF, LEAFL, 0.28), 1))):          # and three big ones behind: two lie over the back of the can, one stands and shows its face to whoever follows him
        Z_ = Matrix.Rotation(rad(yaw_), 3, 'Z'); d = Z_ @ V((0, math.cos(rad(el)), math.sin(rad(el)))); up = Z_ @ V((0, -math.sin(rad(el)), math.cos(rad(el)))) * (-1 if bk else 1); cabbage(m, TP + V((0.02 * (1 - i) * (1 - bk), 0.035, 0.05)), d, up, L, w, cc, ['crest', 'crest3' if i < 2 else 'crest2'], arch=-0.8 if bk else 0.95, cup=0.42, wave=0.05, wide=0.55, tip=0.32, seed=i + 5, stalk=0.24, rows=5)
    # ---- armour out of the salad drawer: cabbage pauldrons, a gorget, leaf tassets
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.bone('pad' + nm, (sx * 0.27, 0.02, 1.07), 'arm' + nm)
        m.bone('tip' + nm, (sx * 0.47, 0.02, 1.1), 'pad' + nm); PB_ = ['pad' + nm, 'tip' + nm]
        for (o_, d_, n_, L, w, cc, ar, tr, sd) in (((sx * 0.13, 0.075, 1.095), (sx * 1, 0.36, 0.5), (-sx * 0.42, 0.12, 1), 0.52, 0.235, mix(LEAFD, LEAF, 0.35), 1.95, ((sx, 0.7, 0.42),), 3 + sx), ((sx * 0.13, -0.05, 1.125), (sx * 1, -0.42, 0.56), (-sx * 0.5, -0.12, 1), 0.47, 0.22, mix(LEAF, LEAFL, 0.3), 1.9, ((sx, 0.66, 0.38),), 6 + sx)):
            cabbage(m, o_, d_, n_, L, w, cc, PB_, arch=ar, cup=0.62, wave=0.045, tear=tr, wide=0.55, tip=0.3, seed=sd, rows=8, stalk=0.42, brown=0.35)
        rivet(m, (sx * 0.24, -0.01, 1.155), (sx * 0.3, 0, 1), 0.032, C('#c99a3e'), 'pad' + nm, mat=TIN, k=8)
    m.bone('tasF', (0, -0.26, 0.62), 'body'); m.bone('tasB', (0, 0.28, 0.62), 'body')
    for i in range(6):
        a = rad(i * 60 + 30); d = V((math.cos(a), math.sin(a), 0)); bn = 'tasF' if math.sin(a) < -0.4 else 'tasB' if math.sin(a) > 0.4 else 'body'
        cabbage(m, d * (0.222 + 0.012 * (i % 2)) + V((0, 0.02, 0.655)), d * 0.62 + V((0, 0, -1)), d, 0.35 - 0.03 * (i % 2), 0.185, LEAF if i % 2 else mix(LEAFD, LEAF, 0.35), [bn], arch=0.55, cup=0.35, wave=0.07, tear=((1 if i % 3 else -1, 0.62, 0.55),) if i % 2 == 0 else (), wide=0.5, tip=0.4, seed=i, rows=4, stalk=0.6, brown=0.6, lite=True, rib=mix(LEAF, LEAFL, 0.45))
    rope_belt(m, (0, 0.02, 0.655), 0.288, 0.282, 0.025, TW, 'body', n=20, k=4, sag=0.02)
    m.lathe([(0.075, 0), (0.08, 0.02), (0.055, 0.034), (0, 0.036)], RED, 'body', base=(0, -0.292, 0.635), axis=(0, -1, 0.05), n=12, mat=SK); m.lathe([(0.056, 0.03), (0.056, 0.04), (0, 0.043)], FLE, 'body', base=(0, -0.292, 0.635), axis=(0, -1, 0.05), n=12, mat=SK)         # buckle: another slice
    for z, r, bn in ((0.86, 0.082, None),):
        pass
    for sx, pts, bn in ((1, [(0.505, -0.1, 0.76), (0.47, -0.2, 0.76)], 'foreL'), (-1, [(-0.53, 0.0, 0.735), (-0.55, -0.1, 0.71)], 'foreR')):          # twine wraps
        a, c_ = V(pts[0]), V(pts[1])
        for k in range(2):
            m.torus(a.lerp(c_, k * 0.6 + 0.2), 0.076, 0.022, TW if k % 2 else dark(TW, 0.75), bn, rot=frame_zy(c_ - a, (0, 0, 1)), mat='srfw_canvas', n=9, m=3)
    # ---- the shield: a slice off a big radish. Thin red skin, wet flesh, veins that fade before they arrive, and a bite
    AB = 128.0; NT_ = ((36.0, 0.13, 5.0), (222.0, 0.19, 6.0)); A_ = [a for a in range(0, 360, 12) if all(abs((a - c + 180) % 360 - 180) > w + 1.5 for c, _, w in NT_)] + [c + s_ for c, _, w in NT_ for s_ in (-w, 0.0, w)]; A_ = sorted(A_); N = len(A_); FL = lambda k: A_[k % N]          # two notches: somebody else's carrots
    AK = lambda k: (lambda i, u: A_[i % N] + (((A_[(i + 1) % N] - A_[i % N]) % 360) * u))(int(math.floor(k)), k - math.floor(k)); notch = lambda k: max((1 - abs((FL(k) - c + 180) % 360 - 180) / w) * d for c, d, w in NT_); cut_ = lambda k: notch(k) > 0.02
    sw = lambda k: (FL(k) - AB + 180) % 360 - 180; bit = lambda k: abs(sw(k)) < 34
    RS = lambda k: 0.445 * (1 - max(0.0, notch(k))) * (1 + 0.028 * math.sin(rad(FL(k) * 2) + 1) + 0.016 * math.sin(rad(FL(k) * 5))) * ((0.66 + 0.05 * abs(sw(k)) / 34 + 0.085 * abs(math.sin(rad(sw(k) * 180 / 17)))) if bit(k) else 1)          # four teeth took it
    pol = lambda k, r, z: MS @ V((r * math.cos(rad(AK(k))), r * math.sin(rad(AK(k))), z)); dome = lambda r: 0.034 * math.exp(-(r / 0.13) ** 2) - 0.012 + 0.062 * (r / 0.445) ** 2.2
    v, vc = [], []; FL1 = C('#b98fb4'); FL2 = C('#f3e9f6'); FL3 = C('#ee6f9c'); FR = (0.0, 0.16, 0.34, 0.66, 0.84, 0.9, 1.0)
    for f in FR:
        for k in range(N):
            R_ = RS(k); w_ = 0.0 if bit(k) else 0.008 if cut_(k) else 0.021 + 0.01 * math.sin(k * 1.9) + 0.006 * math.sin(k * 0.7); r = (R_ - w_) * f; v.append(pol(k, r, dome(r) - (0.02 if bit(k) and f == 1.0 else 0))); q = r / 0.445
            ray = 0.5 + 0.5 * math.cos(k * math.pi) * (0.7 + 0.3 * math.sin(k * 1.3)); c = {0.0: mix(FL1, FL2, 0.15), 0.16: mix(FL1, FL2, 0.1 + 0.3 * ray), 0.34: mix(FL1, FL2, 0.5 + 0.5 * ray), 0.66: mix(FL2, FL1, 0.55 * (1 - ray)), 0.84: mix(FL2, FL3, 0.18 + 0.2 * (1 - ray)), 0.9: mix(FL3, RED, 0.12), 1.0: mix(FL2, FL3, 0.6)}[f]          # clear in the heart, white in the body with rays through it, a pink ring just inside the skin
            vc.append(c if not (bit(k) and f == 1.0) else mix(FL2, FL1, 0.6))
    raw(m, v, [(i * N + k, i * N + (k + 1) % N, (i + 1) * N + (k + 1) % N, (i + 1) * N + k) for i in range(len(FR) - 1) for k in range(N)], vc, 'shield', 'gloss', toward=SN)
    v, vc = [], []
    for f, z in ((-1, 0.004), (1.0, -0.006), (1.012, -0.045), (0.88, -0.09), (0.0, -0.1)):
        for k in range(N):
            R_ = RS(k); w_ = 0.0 if bit(k) else 0.008 if cut_(k) else 0.021 + 0.01 * math.sin(k * 1.9) + 0.006 * math.sin(k * 0.7); r = R_ - w_ if f < 0 else R_ * f; v.append(pol(k, r, (dome(r) if abs(f) >= 1 else 0) + z - (0.02 if bit(k) and f in (-1, 1.0) else 0)))
            vc.append(mix(C('#d8b79c'), RAY, 0.25 + 0.3 * (k % 2)) if bit(k) and abs(f) >= 1 else C('#b0566a') if notch(k) > 0.05 and abs(f) >= 1 else mix(RED, C('#f07a90'), 0.45) if f < 0 else mix(RED, C('#8c0f30'), 0.5 + 0.5 * noise.noise(v[-1] * 9)) if f >= 0.9 else C('#7c1836'))
    raw(m, v, [(i * N + k, i * N + (k + 1) % N, (i + 1) * N + (k + 1) % N, (i + 1) * N + k) for i in range(4) for k in range(N)], vc, 'shield', SK, thr=50, away=MS @ V((0, 0, -0.02)))
    rnd = random.Random(11)
    for x0, y0, x1, y1, w_ in ((-0.27, -0.2, 0.02, -0.3, 0.021), (0.12, 0.27, 0.31, 0.06, 0.018), (-0.33, 0.06, -0.17, -0.09, 0.013)):          # three cuts that went in deep: a pale lip, a shaded wall, a dark floor
        a, b2 = V((x0, y0, 0)), V((x1, y1, 0)); d = b2 - a; s_ = d.cross(V((0, 0, 1))).normalized(); q = lambda t, x, h: (lambda p: MS @ V((p.x, p.y, dome(p.length) + h)))(a + d * t + s_ * x); T_ = (0.0, 0.22, 0.6, 1.0); W_ = (0.15, 1.0, 0.85, 0.1); v, vc = [], []
        for t, k in zip(T_, W_):
            for x, h, c in ((-1.45, 0.002, FL2), (-1.0, 0.0075, light(FL2, 0.4)), (-0.15, 0.003, C('#6d2440')), (0.55, 0.003, C('#a04a6c')), (1.0, 0.0065, C('#e7b4cd')), (1.4, 0.002, FL2)):
                v.append(q(t + 0.05 * math.sin(x * 5 + t * 9) * (0 < t < 1), x * w_ * k, h)); vc.append(c)
        raw(m, v, grid(3, 5), vc, 'shield', 'gloss', toward=SN)
    m.tube([MS @ V(p) for p in ((0, 0, 0.0), (0, 0, 0.075), (0.012, 0.01, 0.14), (0.0, 0.035, 0.2), (-0.03, 0.045, 0.245))], [0.082, 0.056, 0.03, 0.014, 0.003], RED, 'shield', fuse=None, mat='gloss', n=10, sub=2); m.pieces[-1]['vc'] = [mix(RED, FLE, max(0, min(1, ((p - SC).dot(SN) - 0.085) / 0.08))) for p in m.pieces[-1]['v']]
    for i, (a, L) in enumerate(((-16, 0.2), (0, 0.26), (17, 0.2))):                    # its own little leaves at the top
        d = MS.to_3x3() @ V((math.sin(rad(a)), math.cos(rad(a)), 0)); cabbage(m, MS @ V((0.0, 0.42, 0.012 * (i == 1))), d, SN, L * 1.15, (0.052, 0.062, 0.05)[i], LEAFL if i == 1 else LEAF, ['shield'], arch=(0.7, -0.5, 0.9)[i], cup=0.5, wave=0.12, wide=0.62, seed=i, rows=3, stalk=0.2, lite=True)
    # ---- the lance: a carrot as long as its bearer, green end behind, gripped by the stalks
    p0 = GH + LD * 0.13; Lc = 1.22; rr = lambda u: 0.128 * (1 - u) ** 0.72 + 0.004
    rnd = random.Random(4); prof = [(0, -0.01), (0.07, -0.015), (0.115, 0.008)]
    for k in range(11):
        u = (k + 0.6) / 11.5; q = rr(u); prof.append((q * (0.93 if k % 3 == 2 else 1.02 + 0.03 * rnd.random()), Lc * u))
    prof.append((0, Lc))
    pc = m.lathe(prof, CAR, 'lance', base=p0, axis=LD, n=9, mat=SK, thr=60)
    def car(v):
        h = (v - p0).dot(LD) / Lc; k = int(h * 11.5 + 0.4); return mix(mix(CARD if k % 3 == 2 else CAR, CARL, 0.45 if k % 3 == 0 else 0.1), C('#6f8a2c'), max(0, 0.6 - h * 14) if h < 0.05 else 0) if h < 0.93 else mix(CAR, CRM, 0.5)
    pc['vc'] = [car(v) for v in pc['v']]
    s1 = LD.orthogonal().normalized(); s2 = LD.cross(s1)
    for k in (0, 1, 3, 4, 6):                                                  # hair roots
        u = 0.12 + 0.12 * k; a = k * 2.4; d = s1 * math.cos(a) + s2 * math.sin(a); o = p0 + LD * Lc * u + d * rr(u) * 0.9; m.tube([o, o + d * 0.05 + LD * 0.02, o + d * 0.085 + LD * 0.07], [0.011, 0.007, 0.002], CARL, 'lance', fuse=None, mat=SK, n=4, sub=1)
    m.cyl(GH - LD * 0.2, GH + LD * 0.15, 0.042, C('#6f9a3a'), 'lance', n=8, mat=SK)
    for h in (0.115,):
        m.torus(GH + LD * h, 0.047, 0.017, TW, 'lance', rot=frame_zy(LD, s1), mat='srfw_canvas', n=8, m=3)
    m.bone('frond', GH - LD * 0.2, 'lance')
    for i in range(4):                                                  # carrot tops trailing off the butt
        a = i * math.tau / 4; d = (-LD * (0.95 if i % 2 else 0.75) + (s1 * math.cos(a) + s2 * math.sin(a)) * 0.36).normalized(); L = 0.38 + 0.07 * (i % 3)
        cabbage(m, GH - LD * 0.17, d, s1 * math.cos(a) + s2 * math.sin(a), L, 0.066, dark((LEAFL, LEAF, mix(LEAF, LEAFL, 0.4))[i % 3], 0.75), ['frond'], arch=-0.8, cup=0.4, wave=0.14, wide=0.62, seed=i + 9, rows=4, stalk=0.2, lite=True)

    # ---------------------------------------------------------------- motion
    RV = lambda x, y=0, z=0: R(x * 0.16, y, z)
    pl = lambda t, k=1.0, bk=0.0, f=2: {'lid': R(0, 5 * k * sn(t * f, -0.15), 0), 'crest': R(bk * 0.4 + 3 * k * sn(t * f), 2 * k * sn(t), 0), 'crest2': R(bk * 0.7 + 5 * k * sn(t * f, -0.12), 4 * k * sn(t, -0.1), 0), 'crest3': R(bk + 8 * k * sn(t * f, -0.24), 5 * k * sn(t, -0.2), 0), 'frond': R(6 * k * sn(t * f, -0.1), 6 * k * sn(t, 0.2), 0), 'padL': R(0, -3 * k * sn(t * 2), 0), 'padR': R(0, 3 * k * sn(t * 2), 0), 'tipL': R(4 * k * sn(t, -0.2), 9 * k * sn(t * 2, -0.18), 0), 'tipR': R(4 * k * sn(t, -0.2), -9 * k * sn(t * 2, -0.18), 0)}

    def idle(t):              # at attention, more or less; thumps the lance once a breath and looks both ways
        th = bump(t, 0.68, 0.74, 0.8); up = bump(t, 0.58, 0.68, 0.74)
        return legs(m, merge({'body': T(0.008 * sn(t), 0, -0.012 + 0.01 * sn(t * 2), 0, 1.2 * sn(t), 0), 'chest': P((0, 0, 0), (1.5 * sn(t * 2), 0, 2 * sn(t)), (1 + 0.012 * sn(t * 2),) * 2 + (1,)), 'head': R(-2 * sn(t * 2, -0.1) + 5 * th, 0, 13 * (cyc(t, 0.08, 0.16, 0.3, 0.38) - cyc(t, 0.4, 0.48, 0.55, 0.64))), 'armL': R(3 * sn(t * 2, -0.1), 0, 0), 'armR': T(0, 0, 0.05 * up - 0.03 * th, -4 * up, 0, 0), 'lance': R(-2 * up + 3 * th, 0, 0), 'visor': RV(4 * th, 0, 0), 'eyes': P(s=(1, 1, 1 - 0.92 * bump(t, 0.4, 0.42, 0.46))), 'tasF': R(1.5 * sn(t * 2), 0, 0)}, pl(t, 0.8), {'crest3': R(-16 * th, 0, 0)}))
    m.clip('idle', 2.6, idle, True)
    gait(m, dur=0.44, step=0.512, lift=0.13, stance=0.4, bob=0.035, crouch=0.03, sway=0.03, lean=9, roll=5, yaw=8, arm=8, fore=3, bend=4, heel=14, toe=26, extra=lambda t: merge(pl(t, 1.0, 16, 2), {'armL': R(-10, 0, 6), 'armR': R(-4, 0, 0), 'lance': R(24 + 2 * sn(t * 2), 0, 0), 'visor': RV(3 * sn(t * 2), 0, 0), 'tasF': R(-10 - 8 * abs(sn(t)), 0, 0), 'tasB': R(8 + 8 * abs(sn(t)), 0, 0)}))
    strides(m)
    WIND = {'body': T(0, 0.14, -0.05, -6, 0, -24), 'chest': R(-4, 0, -24), 'head': R(6, 0, 42), 'armR': T(0, 0.1, 0.0, 30, 10, 0), 'foreR': R(-34, 0, 0), 'handR': R(6), 'lance': R(40, 0, 16), 'armL': R(-24, 0, 24), 'foreL': R(-10), 'crest': R(-6), 'crest2': R(-8), 'crest3': R(-12), 'frond': R(-20), 'tipL': R(16, 14, 0), 'tipR': R(16, -14, 0), 'padL': R(6, 4, 0), 'padR': R(6, -4, 0), '@L': T(0, -0.06, 0), '@R': T(0, 0.1, 0, 8)}
    HIT = {'body': T(0, -0.36, -0.12, 16, 0, 22), 'chest': R(8, 0, 24), 'head': R(-14, 0, -36), 'armR': T(0, -0.14, 0.02, -34, 6, 0), 'foreR': R(14, 0, 0), 'handR': R(4), 'lance': R(56, 0, -22), 'armL': R(24, -20, -10), 'foreL': R(10), 'crest': R(12), 'crest2': R(16), 'crest3': R(24), 'frond': R(30), 'tipL': R(-26, -24, 0), 'tipR': R(-26, 24, 0), 'padL': R(-8, -8, 0), 'padR': R(-8, 8, 0), 'visor': RV(6), 'tasF': R(-22), 'tasB': R(24), '@L': T(0, -0.32, 0), '@R': T(0, 0.14, 0.035, 22)}
    m.clip('attack', 0.6, lambda t: legs(m, seq(t, [(0, {}), (0.32, WIND, 'o'), (0.46, HIT, 'I'), (0.62, {**HIT, 'crest': R(-8), 'crest2': R(-10), 'crest3': R(-14), 'tipL': R(18, 16, 0), 'tipR': R(18, -16, 0), 'padL': R(4, 4, 0), 'padR': R(4, -4, 0)}, 'o'), (1, {})])), False)
    m.clip('hit', 0.36, lambda t: legs(m, seq(t, [(0, {}), (0.22, {'body': T(0, 0.1, -0.04, -12, -6, 10), 'chest': R(-6), 'head': R(-14, 8, 10), 'visor': RV(-24), 'armL': R(-30, 6, 10), 'armR': R(16, 10, 0), 'lance': R(-10, 10, 0), 'crest': R(12), 'crest2': R(20), 'crest3': R(30), 'tipL': R(18, 18, 0), 'tipR': R(18, -18, 0), 'tasF': R(-16)}, 'o'), (0.6, {'visor': RV(6), 'crest2': R(-10), 'crest3': R(-16)}), (1, {})])), False)
    # cast: the butt goes down, the shield goes up, the leaves stand on end and something answers from under the floor
    m.clip('cast', 1.2, lambda t: legs(m, merge({'body': T(0, 0.02, -0.07 + 0.012 * sn(t * 4), -4, 0, 0), 'chest': R(-6), 'head': R(-10 + 2 * sn(t * 4), 0, 0), 'armL': R(-40 + 3 * sn(t * 2), -20, 0), 'foreL': R(-17), 'armR': R(-26, 16, 0), 'foreR': R(-16), 'lance': R(-34 + 2 * sn(t * 4), 8, 0), '@L': T(0.05, -0.05, 0), '@R': T(-0.05, 0.05, 0), 'visor': RV(3 * sn(t * 4)), 'tasF': R(-8 + 4 * sn(t * 4)), 'tasB': R(8 - 4 * sn(t * 4))}, pl(t, 1.4, -10, 4))), True)
    OPEN = 62
    WL = {'eyes': P((0, 0.12, 0), (0, 0, 0), (0.8, 0.5, 0.04)), 'crest': R(12, 10, 0), 'crest2': R(16, 20, 0), 'crest3': R(6, 24, 0)}
    LY = {'body': T(0, 0.36, -0.26, -84, 0, 8), 'chest': R(-4), 'head': R(6, 0, 22), 'tail': R(-64, 0, 16), 'visor': RV(-40), 'lid': R(0, -30, 0), 'armL': R(16, 10, 0), 'foreL': R(0, 0, 105), 'armR': R(16, -10, 0), 'foreR': R(0, 0, -105), 'legL': R(24, -12, 0), 'legR': R(18, 14, 0), 'shinL': R(-8), 'shinR': R(6), 'footL': R(24), 'footR': R(20), 'frond': R(6), 'tasB': R(-14)}; e_ = _eul(Matrix.Rotation(rad(OPEN), 3, GA)); LY['fingL'] = R(*e_)          # the hand opens
    # the shield lands flat beside it and the lance rolls to a stop on the other side
    q_ = SN.rotation_difference(V((0.05, 0.04, 1)).normalized()).to_matrix(); LY['shield'] = place(m, LY, 'shield', (0.92, 0.62, 0.11), q_ @ V((0, 0, 1)), q_ @ V((0, 1, 0)))
    q_ = LD.rotation_difference(V((-0.3, -1, -0.055)).normalized()).to_matrix(); LY['lance'] = place(m, LY, 'lance', (-0.72, 0.5, 0.12), q_ @ V((0, 0, 1)), q_ @ V((0, 1, 0)))
    m.clip('death', 1.3, lambda t: seq(t, [(0, {}), (0.1, {'body': T(0, 0.04, 0.02, -8), 'head': R(-14), 'visor': RV(-16), 'armR': R(-20, 10, 0)}, 'o'), (0.42, {**LY, 'legL': R(-24, -8, 0), 'legR': R(-30, 8, 0)}, 'I'), (0.52, {**LY, 'body': T(0, 0.36, -0.2, -78, 0, 8), 'visor': RV(-66), 'crest3': R(20)}, 'o'), (0.62, LY, 'I'), (0.92, {**LY, **WL}, 'o'), (1, {**LY, **WL})]), False); tally(m)


# ------------------------------------------------------------------ mon_brine_slime
# Best before the war. The jar cracked, the brine stayed, and it wears the glass the way a snail wears a shell. Its eyes are two
# pearl onions, its fists are gherkins, it keeps the lid on out of habit, and what is left inside still glows.

HOLE = [(-0.06, 0.03), (0.1, 0.06), (0.17, 0.03), (0.24, 0.12), (0.32, 0.15), (0.27, 0.27), (0.335, 0.40), (0.25, 0.43), (0.235, 0.56), (0.13, 0.53), (0.06, 0.67), (-0.02, 0.55), (-0.14, 0.62), (-0.19, 0.47), (-0.325, 0.46), (-0.27, 0.32), (-0.33, 0.2), (-0.21, 0.16), (-0.17, 0.05)]
_JF = Fr((0, 0.16, 0.05), (-11, 4, 0))


GLASS_AT = {}                    # clear or solid glass where a place alone does not tell: the cracks, the rim, the foot


def _glass_alpha(x, y, z):
    if (round(x, 4), round(y, 4), round(z, 4)) in GLASS_AT:
        return GLASS_AT[round(x, 4), round(y, 4), round(z, 4)]
    q = _JF.R.transposed() @ (V((x, y, z)) - _JF.o); return 0.2 + 0.34 * float(sstep(q.z, 0.7, 0.86)) + 0.5 * float(1 - sstep(q.z, 0.02, 0.12)) if q.z < 0.9 else 0.8


ALPHA['mon_brine_slime'] = _glass_alpha


def runnel(m, rows, side, col, bone, n=10, mat='brine', tipcol=None):
    """Something thick that runs: rings of (middle, way out, half width, half thickness), closed to a round end. It can lie flat over an edge and still hang fat."""
    side = V(side).normalized(); v, vc, bw = [], [], []
    for i, (c, o, w, h) in enumerate(rows):
        for k in range(n):
            a = math.tau * k / n; v.append(V(c) + side * (math.cos(a) * w) + V(o).normalized() * (math.sin(a) * h)); vc.append(mix(col, tipcol or light(col, 0.25), (i / (len(rows) - 1)) ** 2 * 0.8 + 0.2 * max(0, math.sin(a))))
    a_, z_ = V(rows[0][0]), V(rows[-1][0]); q = z_ + (z_ - V(rows[-2][0])).normalized() * rows[-1][3] * 0.55; v += [q, a_]; vc += [tipcol or light(col, 0.25), col]; e = (len(rows) - 1) * n
    f = [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(len(rows) - 1) for k in range(n)] + [(e + k, e + (k + 1) % n, len(v) - 2) for k in range(n)]
    t = f[(len(rows) // 2) * n]; nn = (v[t[1]] - v[t[0]]).cross(v[t[2]] - v[t[0]]); mid = V(rows[len(rows) // 2][0])
    if nn.dot(v[t[0]] - mid) < 0:
        f = [tuple(reversed(t)) for t in f]
    raw(m, v, f, vc, bone, mat)


def _core(P_):
    """How near a point is to the bright stream that runs from the break in the jar into the nape and both shoulders."""
    o = np.array(tuple(_JF.p(0, -0.34, 0.36))); best = np.full(len(P_), 9.0)
    for q in ((0.0, -0.36, 0.56), (0.3, -0.3, 0.38), (-0.3, -0.3, 0.38)):
        ab = np.array(q) - o; t = np.clip(((P_ - o) @ ab) / (ab @ ab), 0, 1); best = np.minimum(best, np.linalg.norm(P_ - o - np.outer(t, ab), axis=1) + 0.07 * t)
    return np.exp(-(np.maximum(0, best - 0.06) / 0.08) ** 2) * (1 - 0.0 * best)


def _drowned(P_):
    """The shadow of one more pickle inside the hump, seen from both sides: a soft long shape and the sprig lying over it."""
    out = np.zeros(len(P_))
    for a, b_, r in (((0.25, -0.2, 0.32), (0.13, -0.26, 0.6), 0.055), ((-0.24, -0.1, 0.4), (-0.06, -0.22, 0.66), 0.055), ((0.3, -0.17, 0.52), (0.02, -0.14, 0.67), 0.012), ((-0.3, -0.22, 0.5), (-0.13, -0.3, 0.42), 0.01)):
        a, b_ = np.array(a), np.array(b_); ab = b_ - a; t = np.clip(((P_ - a) @ ab) / (ab @ ab), 0, 1); out = np.maximum(out, 1 - sstep(np.linalg.norm(P_ - a - np.outer(t, ab), axis=1) * (1 + 0.5 * (2 * t - 1) ** 2), r, r + 0.045))
    return out


def _thin(P_):
    """Where the brine is thin enough for its own light to come through: the brow, the crest, the hands, the skirts, and the hole."""
    x, y, z = P_[:, 0], P_[:, 1], P_[:, 2]; g_ = lambda c, r: np.exp(-(((P_ - np.array(c)) / np.array(r)) ** 2).sum(1))
    return (1 - 0.9 * _drowned(P_)) * np.clip(0.4 * _core(P_) + 0.3 * sstep(z, 0.7, 0.92) + 0.32 * sstep(np.abs(x), 0.36, 0.62) * sstep(z, 0.16, 0.3) + 0.45 * sstep(np.hypot(x, y + 0.1), 0.5, 0.66) * (1 - sstep(z, 0.03, 0.12)) + 0.5 * g_(tuple(_JF.p(0, -0.36, 0.34)), (0.24, 0.2, 0.22)) + 0.02, 0, 1)


WITHIN['mon_brine_slime'] = {'aotd_brine': _thin}


@model('mon_brine_slime', tris=9330, size=1.25)
def mon_brine_slime(m):
    b(m); GLASS_AT.clear()
    clear = lambda pc, al: GLASS_AT.update({tuple(round(q, 4) for q in v): (al(i, v) if callable(al) else al) for i, v in enumerate(pc['v'])})
    BR = C('#4f8514'); BRL = C('#9fce26'); BRD = C('#24470c'); BRX = C('#12330d'); GL = C('#3f9a6a'); GLL = C('#86dccb'); GLE = C('#d9fff6'); PK = C('#3f6d16'); PKL = C('#8fb53a'); PKD = C('#1f3a0a'); ON = C('#f6f0dc'); LIDC = C('#d8a83e'); RUSTC = C('#8a4420'); PAP = C('#f2e6c4'); INKR = C('#c2281e'); MOUTH = C('#141c04'); DILL = C('#3f7d2a'); CORE = C('#d3de2a'); HOT = C('#ebe537'); DEEP = C('#0c3206'); FOAM = C('#dcea84'); COREB = C('#477a08'); FRO = C('#a3c926')
    m.dirt = None; m.noise = 0.05; m.hue = 0.03; m.wsmooth = 14; m.ao = 0.45; m.cool = 0.0; m.tint = 0.0
    F = _JF; FM = Matrix.Translation(F.o) @ F.R.to_4x4(); Rj = lambda z: 0.4 if z < 0.67 else 0.4 - (z - 0.67) * 0.21 if z < 0.74 else 0.385 - (z - 0.74) * 0.92
    m.bone('body', (0, 0, 0.0)); m.bone('jar', (0, 0.16, 0.05), 'body'); m.bone('lid', F.p(0, 0.31, 0.985), 'jar'); m.bone('gum', F.p(0, 0.31, 0.985), 'jar'); m.bone('brinecore', F.p(0.34, 0, 0.34), 'jar'); m.bone('slosh', F.p(0, 0, 0.64), 'brinecore'); m.bone('spill', (0, -0.05, 0.03), 'body'); m.bone('face', (0, -0.24, 0.3), 'body'); m.bone('jaw', (0, -0.62, 0.36), 'face'); m.bone('pour', (0, -0.14, 0.05), 'body')
    HD = V((-0.03, -0.46, 0.53))
    EY = [(V((0.115, -0.638, 0.655)), 0.118, V((0.2, -1, 0.3)), 'L'), (V((-0.155, -0.628, 0.635)), 0.098, V((-0.24, -1, 0.3)), 'R')]
    for p, r, d, nm in EY:
        m.bone('eye' + nm, p, 'face'); m.bone('elid' + nm, p, 'face')
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + nm, (sx * 0.26, -0.3, 0.32), 'face'); m.bone('fore' + nm, (sx * 0.5, -0.42, 0.3), 'arm' + nm); m.bone('fist' + nm, (sx * 0.64, -0.56, 0.4), 'fore' + nm)
    # ---- the brine outside: a foot, what pours out of the hole, a head, two arms. Solid and wet, dark where it is thick
    g = m.group('brine', voxel=0.019, tris=3250, smooth=5, cavity=0.35); K = dict(fuse=g, mat='brine')
    m.under = {g: lambda c, n: c.z < 0.035 and n.z < -0.25}
    m.ell((0, -0.1, 0.045), (0.56, 0.56, 0.06), BR, 'body', sub=3, **K); rnd = random.Random(3)
    for k in range(13):
        a = math.tau * k / 13 + 0.3 * rnd.random(); r = 0.5 + 0.1 * rnd.random(); s = 0.085 + 0.06 * rnd.random(); m.ell((math.cos(a) * r, -0.1 + math.sin(a) * r, s * 0.5), (s * 1.3, s * 1.25, s * 0.56), BR, 'body', **K)
    m.ell(F.p(0, -0.3, 0.27), (0.27, 0.2, 0.25), BR, 'pour', sub=3, **K); m.ell((0, -0.36, 0.26), (0.34, 0.28, 0.24), BR, 'face', sub=3, **K)
    m.ell(HD, (0.265, 0.215, 0.27), BR, 'face', sub=3, **K); m.ell((-0.03, -0.55, 0.38), (0.245, 0.18, 0.14), BR, 'face', sub=3, **K)

    m.tube([(-0.225, -0.47, 0.60), (-0.225, -0.585, 0.705), (-0.17, -0.635, 0.75), (-0.08, -0.675, 0.725), (0.0, -0.675, 0.70), (0.09, -0.69, 0.775), (0.185, -0.635, 0.805), (0.225, -0.56, 0.74), (0.18, -0.46, 0.62)], [0.05, 0.05, 0.06, 0.06, 0.055, 0.062, 0.062, 0.05, 0.05], BR, 'face', n=9, **K)          # the brow
    m.ell((0.105, -0.54, 0.715), (0.155, 0.14, 0.105), BR, 'face', sub=3, **K); m.ell((-0.135, -0.535, 0.68), (0.13, 0.135, 0.1), BR, 'face', sub=3, **K); m.ell((0.0, -0.55, 0.66), (0.09, 0.13, 0.12), BR, 'face', **K)          # and a forehead for it to grow out of
    m.tube([(-0.03, -0.42, 0.75), (-0.0, -0.4, 0.84), (0.06, -0.43, 0.9), (0.125, -0.455, 0.93), (0.19, -0.5, 0.935)], [0.12, 0.068, 0.046, 0.032, 0.014], BR, 'face', n=8, **K)
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.tube([(sx * 0.12, -0.28, 0.33), (sx * 0.28, -0.3, 0.33), (sx * 0.5, -0.42, 0.3), (sx * 0.62, -0.545, 0.36), (sx * 0.655, -0.585, 0.44)], [0.17, 0.125, 0.092, 0.112, 0.105], BR, bones=['face', 'arm' + nm, 'fore' + nm, 'fist' + nm, 'fist' + nm], n=9, **K)
        m.torus((sx * 0.655, -0.585, 0.445), 0.088, 0.035, BR, 'fist' + nm, rot=frame_zy((sx * 0.28, -0.42, 0.86), (0, 1, 0)), n=14, m=8, **K)
    LT = Matrix.Translation(F.p(0, 0.31, 0.985)) @ F.R.to_4x4() @ Matrix.Rotation(rad(-15), 4, 'X') @ Matrix.Translation((0, -0.31, 0)); under = lambda x, y, z: LT @ V((x, y, z))
    for a, r, bead in ((-158, 0.036, 0.56), (-20, 0.04, 0.44), (75, 0.032, 0.5)):          # three threads of it hold the lid to the jar: a pad pressed on the brass, drawn thin, one bead on its way down, a foot on the rim
        ca, sa = math.cos(rad(a)), math.sin(rad(a)); p0, p1 = F.p(ca * 0.3, sa * 0.3, 0.972), under(ca * 0.25, sa * 0.25, 0.058); ax_ = (p1 - p0).normalized(); up0, up1 = F.d(0, 0, 1), (LT.to_3x3() @ V((0, 0, 1))).normalized(); v, vc, ws = [], [], []; NS = 8
        ROW = [(0.0, 1.75), (0.09, 1.2), (0.2, 0.62), (0.34, 0.4), (bead - 0.05, 0.4), (bead + 0.02, 0.74), (bead + 0.09, 0.38), (0.78, 0.42), (0.9, 0.95), (0.965, 1.7), (1.0, 2.15)]
        for u, k in ROW:
            ax2 = (up0.lerp(ax_, min(1, u * 4)) if u < 0.5 else ax_.lerp(up1, max(0, u * 4 - 3))).normalized(); e1 = ax2.orthogonal().normalized(); e1 = (F.d(-sa, ca, 0) - ax2 * F.d(-sa, ca, 0).dot(ax2)).normalized(); e2 = ax2.cross(e1); c = p0.lerp(p1, u) - F.d(0, 0, 1) * 0.0 + F.d(-ca, -sa, 0) * 0.014 * math.sin(math.pi * u); w_ = float(sstep(np.array(u), 0.08, 0.92))
            for j in range(NS):
                q = math.tau * j / NS; v.append(c + (e1 * math.cos(q) + e2 * math.sin(q) * (0.6 if u < 0.05 else 0.8 if u < 0.15 else 1)) * r * k - F.d(0, 0, 1) * (0.022 * abs(math.sin(q)) if u < 0.05 else 0)); vc.append(mix(mix(BR, FRO, 0.8), light(BRL, 0.25), max(0.0, min(1.0, 1 - abs(k - 0.4) * 1.1)))); ws.append({'jar': 1 - w_, 'gum': w_})
        pc = raw(m, v, [(i * NS + j, i * NS + (j + 1) % NS, (i + 1) * NS + (j + 1) % NS, (i + 1) * NS + j) for i in range(len(ROW) - 1) for j in range(NS)] + [tuple(range(NS))], vc, 'gum', 'brine'); pc['w'] = ws; t_ = pc['f'][4 * NS]; cc = sum((v[4 * NS + j] for j in range(NS)), V((0, 0, 0))) / NS
        if (v[t_[1]] - v[t_[0]]).cross(v[t_[2]] - v[t_[0]]).dot(v[t_[0]] - cc) < 0:
            pc['f'] = [q[::-1] for q in pc['f']]
    # the mouth: a wide wet grin, cut in
    MP = [V((-0.03 + x, -0.72 + 0.9 * x * x, 0.415 + 1.5 * x * x)) for x in (-0.18, -0.12, -0.06, 0, 0.06, 0.12, 0.18)]
    m.sculpt(g, s_groove(MP, 0.05, 0.05))
    mz = lambda x: 0.415 + 1.6 * x * x; mh = lambda x: 0.074 * max(0.0, 1 - (x / 0.215) ** 2) ** 0.5

    def mouth(skins):
        q = lambda x, k, d: (lambda h: h[0] + h[1] * d)(skins[g].cast(V((-0.03 + x, -1.2, mz(x) + mh(x) * k)), V((0, 1, 0)), 1.2)); N = 14; X = [-0.213 + 0.426 * i / N for i in range(N + 1)]; v, vc = [], []
        for x in X:
            for k, c in ((-1, 0.35), (-0.45, 0.0), (0.45, 0.0), (1, 0.12)):
                v.append(q(x, k, 0.007)); vc.append(mix(C('#0b1202'), BRD, c))
        w = skins[g].cast(V((-0.03, -1.2, 0.42)), V((0, 1, 0)), 1.2)[2]; raw(m, v, grid(N, 3), vc, 'face', 'gloss', toward=(0, -1, 0.05))
        up_ = [q(x, 1.0, 0.004) for x in X]; lo = [q(x, -1.0, 0.004) for x in reversed(X)]; ring_ = up_ + lo[1:-1]; n = len(ring_); v, vc = [], []
        for i, p in enumerate(ring_):          # the lip: a round wet roll all the way
            t_ = (ring_[(i + 1) % n] - ring_[i - 1]).normalized(); o_ = V((0, -1, 0)); s_ = t_.cross(o_).normalized(); R_ = 0.021
            for j in range(5):
                a = math.tau * j / 5; v.append(p + (s_ * math.cos(a) + o_ * math.sin(a)) * R_); vc.append(mix(BR, BRL, 0.75 if math.sin(a) > 0.5 else 0.1))
        raw(m, v, [(i * 5 + j, i * 5 + (j + 1) % 5, ((i + 1) % n) * 5 + (j + 1) % 5, ((i + 1) % n) * 5 + j) for i in range(n) for j in range(5)], vc, 'face', 'brine')
        for i, (x, up, L, w) in enumerate(((-0.15, 1, 0.07, 0.034), (-0.085, 1, 0.055, 0.03), (-0.02, 1, 0.08, 0.036), (0.06, 1, 0.06, 0.032), (0.13, 1, 0.072, 0.034), (-0.115, -1, 0.055, 0.03), (-0.045, -1, 0.05, 0.026), (0.03, -1, 0.065, 0.032), (0.1, -1, 0.05, 0.028))):
            o = q(x, up * 0.96, 0.016); m.fin([o + V((-w * 0.6, 0, 0)), o + V((w * 0.6, 0, 0)), o + V((w * (0.35 if i % 2 else -0.2), -0.012, -up * L))], 0.02, GLE if i % 2 else GLL, 'jaw' if up < 0 else 'face', mat='gloss', thr=20)
    m.later(mouth)
    mp = np.array([tuple(p) for p in MP])

    def dmouth(P_):
        q = P_ - 0; best = np.full(len(q), 1e9)
        for a, c in zip(mp, mp[1:]):
            ab = c - a; t = np.clip(((q - a) @ ab) / (ab @ ab), 0, 1); e = (q - a - np.outer(t, ab)) * (1, 0.6, 1); best = np.minimum(best, np.linalg.norm(e, axis=1))
        return best

    def paint(P_, C_):
        z = P_[:, 2]; x, y = P_[:, 0], P_[:, 1] + 0.1; r = np.hypot(x, y); n = fbm(P_, 5, 3, 4)
        C_ = np.outer(np.ones(len(P_)), BRX); C_ = C_ + (np.array(BRD) - C_) * sstep(z + 0.05 * n, 0.03, 0.16)[:, None]; C_ = C_ + (np.array(BR) - C_) * (0.85 * sstep(z + 0.09 * n, 0.2, 0.62))[:, None]          # bottle green where it is deep, and it is deep nearly everywhere
        g_ = lambda c, r: np.exp(-(((P_ - np.array(c)) / np.array(r)) ** 2).sum(1))
        C_ = C_ + (np.array(BRX) - C_) * np.clip(0.75 * g_((-0.03, -0.5, 0.4), (0.27, 0.3, 0.17)) + 0.6 * np.maximum(g_((0.22, -0.3, 0.27), (0.15, 0.17, 0.12)), g_((-0.22, -0.3, 0.27), (0.15, 0.17, 0.12))) + 0.55 * g_((0, -0.12, 0.28), (0.35, 0.16, 0.25)), 0, 0.85)[:, None]
        edge = np.clip(1.0 * sstep(z, 0.78, 0.9) + 0.9 * np.maximum(g_((0.12, -0.7, 0.8), (0.15, 0.08, 0.06)), g_((-0.15, -0.68, 0.755), (0.13, 0.08, 0.05))) + 0.95 * sstep(np.abs(x), 0.5, 0.64) * sstep(z, 0.2, 0.36) + 0.75 * sstep(np.hypot(x, y) + 0.04 * n, 0.55, 0.67) * (1 - sstep(z, 0.03, 0.1)), 0, 1)
        C_ = C_ + (np.array(BRL) - C_) * edge[:, None]          # lime only where it is thin: horn, brow, fists, skirts
        C_ = C_ + (np.array(CORE) - C_) * (0.75 * _core(P_))[:, None]          # and the jar's own yellow running into the shoulders
        C_ = C_ + (np.array(C('#1c3a0e')) - C_) * (0.9 * _drowned(P_))[:, None]
        cl = sstep(vnoise(P_ * (1, 1, 0.7), 7, 12), 0.15, 0.5); C_ = C_ + (np.array(C('#7d9a3a')) - C_) * (0.55 * cl * (1 - edge) * (1 - _drowned(P_)))[:, None]          # cloudy, as old brine is
        d = dmouth(P_); return C_ + (np.array(BRD) - C_) * (0.5 * (1 - sstep(d, 0.06, 0.13)))[:, None]
    m.pattern(g, paint)
    # ---- the brine inside: two thirds full, lit from within, and a neck of it that holds the lid up
    with m.st(aok=0.12):
        N = 32; up_ = F.d(0, 0, 1); Z0 = F.p(0, 0, 0.64).z; RB = 0.384          # right out to the glass, and drawn in with it at the shoulder
        wall = lambda k, r=RB: (math.cos(math.tau * k / N) * r, math.sin(math.tau * k / N) * r); ztop = lambda x, y: 0.64 + (Z0 - F.p(x, y, 0.64).z) / up_.z
        U = (0, 0.22, 0.46, 0.7, 0.86, 1); SED = C('#4c6a04'); PALE = C('#b9d873'); TOP = C('#7f9c2c'); WALL = ((SED, C('#3a5606')), (C('#a9b408'), C('#7f930a')), (HOT, C('#bcc31c')), (C('#c3c82e'), C('#a6b226')), (C('#9fb22e'), C('#90a62c')), (TOP, TOP)); v, vc = [F.p(0, 0, 0.05)], [mix(DEEP, SED, 0.7)]          # what you see through the glass is the far wall of the brine: thick and strong at the bottom, where it has stood since the war, thin and pale at the top
        for u, (c_hot, c_dim) in zip(U, WALL):
            for k in range(N):
                x, y = wall(k); zz = 0.05 + (ztop(x, y) - 0.05) * u; q = min(1.0, (Rj(zz) - 0.014) / RB); v.append(F.p(x * q, y * q, zz)); vc.append(mix(c_dim, c_hot, max(0.0, min(1.0, (0.5 + 0.5 * math.sin(math.tau * k / N)) ** 1.4 + 0.05 * math.sin(k * 1.1 + u * 9)))))
        raw(m, v, [(0, 1 + k, 1 + (k + 1) % N) for k in range(N)] + [(1 + i * N + k, 1 + i * N + (k + 1) % N, 1 + (i + 1) * N + (k + 1) % N, 1 + (i + 1) * N + k) for i in range(len(U) - 1) for k in range(N)], vc, 'brinecore', LIT, away=F.p(0, 0, 0.35)); m.pieces[-1]['f'] = [tuple(reversed(q)) for q in m.pieces[-1]['f']]; m.pieces[-1]['w'] = [{'brinecore': 1.0}] * (1 + 4 * N) + [{'brinecore': 0.55, 'slosh': 0.45}] * N + [{'slosh': 1.0}] * N
        v, vc, RS = [F.p(0, 0, 0.64)], [mix(TOP, HOT, 0.3)], (0.45, 0.84, 0.984, 1.0)          # its surface: level whatever the jar does, slopping a little, and drawn up in one thin line where it wets the glass
        for j, s in enumerate(RS):
            for k in range(N):
                x, y = wall(k, RB * s); q = min(1.0, (Rj(ztop(x, y)) - 0.014) / RB); x, y = x * q, y * q; p = F.p(x, y, ztop(x, y)); p.z += 0.012 * math.sin(k * math.tau / N * 2 + s * 5) * (1 - s) * 2 + (0.012 if j == 3 else 0); v.append(p)
                sh_ = max(math.exp(-((x - a_) ** 2 + (y - b_) ** 2) / 0.0085) for a_, b_ in ((0.21, -0.05), (-0.22, -0.1), (0.13, 0.22), (-0.2, 0.18))); vc.append(mix((mix(TOP, HOT, 0.3 + 0.12 * math.sin(k * 0.8)), mix(TOP, HOT, 0.1 + 0.1 * math.sin(k * 0.6 + 1)), TOP, C('#d3e07c'))[j], C('#4a6812'), 0.62 * sh_ * (j < 2)))          # you look down into the same light, with the pickles standing dark in it, not at a lid
        raw(m, v, [(0, 1 + k, 1 + (k + 1) % N) for k in range(N)] + [(1 + i * N + k, 1 + i * N + (k + 1) % N, 1 + (i + 1) * N + (k + 1) % N, 1 + (i + 1) * N + k) for i in range(len(RS) - 1) for k in range(N)], vc, 'slosh', LIT, toward=(0, 0, 1))
        for i, (x, y, z, r) in enumerate(((-0.1, 0.28, 0.5, 0.02), (-0.27, -0.02, 0.52, 0.018))):
            m.ball(F.p(x, y, z), r, ONE, 'brinecore', mat=LIT, sub=1); m.pieces[-1]['vc'] = [FOAM] * len(m.pieces[-1]['v'])
        for i in range(4):
            q = F.p((0.13, -0.17, 0.05, -0.06)[i], (-0.31, -0.29, -0.34, -0.33)[i], 0.2); m.bone('bub%d' % i, q, 'jar'); m.ball(q, 0.03 + 0.009 * (i % 2), ONE, 'bub%d' % i, mat=LIT, sub=1); m.pieces[-1]['vc'] = [FOAM] * len(m.pieces[-1]['v'])
    for a, w, L, sw in ((-118, 1.0, 0.2, 1.0), (-88, 0.62, 0.085, 0.72), (-62, 1.12, 0.27, 1.12), (24, 0.8, 0.13, 0.85)):          # it froths over the lip and runs: flat where it crosses the rim, drawn thin, fat at the end
        ca, sa = math.cos(rad(a)), math.sin(rad(a)); e = lambda z, r: F.p(ca * r, sa * r, z); o_ = F.d(ca, sa, 0); z0 = 0.955; tip = max(0.318, Rj(z0 - L) + 0.012); dn = lambda u: e(z0 - L * u, 0.333 + (tip - 0.333) * u ** 2)
        runnel(m, [(e(0.925, 0.262), -o_, 0.03 * w, 0.01), (e(0.975, 0.27), F.d(-ca, -sa, 1.2), 0.05 * w, 0.013), (e(0.988, 0.303), F.d(0, 0, 1), 0.057 * w, 0.013), (e(0.97, 0.329), F.d(ca, sa, 0.7), 0.05 * w, 0.015), (dn(0.2), o_, 0.034 * w, 0.017), (dn(0.5), o_, 0.02 * w, 0.017), (dn(0.74), o_, 0.024 * sw, 0.024 * sw), (dn(0.9), o_, 0.036 * sw, 0.034 * sw), (dn(1.0), o_, 0.026 * sw, 0.026 * sw)], F.d(-sa, ca, 0), mix(FRO, BR, 0.4), 'jar', n=8, tipcol=light(BRL, 0.25))
    # ---- glass (Sculta). Bottle green; everything that is an edge is solid and pale, because edges are what you see of glass
    m.aok = 0.3
    part(m, 'pickle_jar', FM, 'jar', {'glass': lambda v: mix(GL, GLL, 0.75) if v.z > 0.84 or v.z < 0.04 else mix(GL, GLL, 0.3 + 0.3 * math.sin(math.atan2(v.y, v.x) * 3 + 1) ** 2)}, {'': 'film'}, thr=30)
    pc = m.pieces[-1]; ax = F.R.transposed()          # only the outside of the glass: two walls would cost twice and look greyer
    pc['f'] = [f for f in pc['f'] if (lambda n, c: n.x * c.x + n.y * c.y > -0.02 * 0.3)((ax @ (pc['v'][f[1]] - pc['v'][f[0]]).cross(pc['v'][f[2]] - pc['v'][f[0]]).normalized()), ax @ (sum((pc['v'][i] for i in f), V((0, 0, 0))) / len(f) - F.o))]
    rot_ = F.R.to_4x4(); hl_ = lambda v, a0, w: math.exp(-(((math.degrees(math.atan2((ax @ (v - F.o)).y, (ax @ (v - F.o)).x)) - a0 + 180) % 360 - 180) / w) ** 2)
    pc = m.torus(F.p(0, 0, 0.955), 0.298, 0.026, GLL, 'jar', rot=rot_, n=24, m=4, mat='film'); pc['vc'] = [mix(mix(GL, GLL, 0.8), (1, 1, 1), 0.9 * hl_(v, -118, 14)) for v in pc['v']]; clear(pc, lambda i, v: 0.34 + 0.2 * ((ax @ (v - F.o)).z > 0.965) + 0.6 * hl_(v, -118, 16))
    pc = m.torus(F.p(0, 0, 0.845), 0.303, 0.014, mix(GL, GLL, 0.7), 'jar', rot=rot_, n=24, m=3, mat='film'); clear(pc, lambda i, v: 0.4 + 0.5 * hl_(v, -118, 12))
    pc = m.lathe([(0.411, 0.075), (0.413, 0.03), (0.352, -0.002), (0.0, 0.012)], GLL, 'jar', base=F.o, axis=F.d(0, 0, 1), n=24, mat='film', thr=50); rr = lambda v: (lambda q: math.hypot(q.x, q.y))(ax @ (v - F.o)); pc['vc'] = [mix(GL, GLE, 0.75 if rr(v) > 0.3 else 0.25) for v in pc['v']]; clear(pc, lambda i, v: 0.85 if 0.3 < rr(v) and (ax @ (v - F.o)).z < 0.05 else 0.6 if rr(v) > 0.2 else 0.32)
    onj = lambda x, z, d=0.0: F.p(x, -math.sqrt(max(0.0, (Rj(z) + d) ** 2 - x * x)), z); c0 = V((0, 0.32, 0)); n_ = len(HOLE); v, f, vc = [], [], []
    for i, (x, z) in enumerate(HOLE):          # the broken edge: a face the thickness of the glass and a splintered white band round it
        w = (0.006, 0.003, 0.011)[i % 3]; q = (V((x, z, 0)) - c0).normalized(); v += [onj(x, z, 0.006), onj(x - q.x * 0.02, z - q.y * 0.02, -0.045), onj(x + q.x * w, z + q.y * w, 0.005)]; vc += [GLE, mix(GL, GLL, 0.6), GLL]
    raw(m, v, [(i * 3, (i + 1) % n_ * 3, (i + 1) % n_ * 3 + 2, i * 3 + 2) for i in range(n_)], vc, 'jar', 'film', thr=25, away=F.p(0, 0, 0.35)); clear(m.pieces[-1], lambda i, v: (0.95, 0.5, 0.25)[i % 3])
    raw(m, v, [(i * 3, (i + 1) % n_ * 3, (i + 1) % n_ * 3 + 1, i * 3 + 1) for i in range(n_)], vc, 'jar', 'film', thr=25, toward=F.d(0, -1, 0))
    rc = random.Random(11); rj = lambda a, z, d=0.003: F.p(math.sin(a) * (Rj(z) + d), -math.cos(a) * (Rj(z) + d), z)

    def crack(a, z, da, dz, w, n, kids):          # a hair in the glass, by angle and height: it wanders, tapers to nothing and throws thinner ones off
        P_ = [(a, z)]
        for i in range(n):
            j = 0.55 * (1 if i % 2 else -1) * rc.uniform(0.5, 1.1); l_ = rc.uniform(0.7, 1.25); P_.append((P_[-1][0] + (da - dz * j / 0.4) * l_, P_[-1][1] + (dz + da * j * 0.4) * l_))
        v = []; al = []
        for i, (a_, z_) in enumerate(P_):
            k = w * (1 - i / n) ** 0.8 + 0.0003; q = P_[min(i + 1, n)]; q0 = P_[max(i - 1, 0)]; tx, tz = (q[0] - q0[0]) * 0.4, q[1] - q0[1]; l_ = math.hypot(tx, tz) or 1; nx, nz = -tz / l_, tx / l_; z_ = min(0.93, max(0.06, z_)); v += [rj(a_ + nx * k / 0.4, z_ + nz * k), rj(a_ - nx * k / 0.4, z_ - nz * k)]; al += [0.95 if rc.random() < 0.3 else 0.3 * (1 - i / n) + 0.08] * 2
        raw(m, v, [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(n)], [GLE] * len(v), 'jar', 'film', away=F.p(0, 0, 0.35)); clear(m.pieces[-1], lambda i, _: al[i])
        for i in range(kids):
            q = P_[1 + i * 2 % (n - 1)]; s_ = 1 if i % 2 else -1; crack(q[0], q[1], da * 0.4 + s_ * dz * 1.3, dz * 0.45 - s_ * da * 0.3, w * 0.4, 3, 0)
    ang = lambda x, z: math.asin(max(-1, min(1, x / Rj(z))))
    for x, z, da, dz, w, n, kids in ((0.06, 0.67, 0.02, 0.045, 0.0035, 5, 3), (0.335, 0.40, 0.13, 0.03, 0.0035, 5, 2), (-0.325, 0.46, -0.12, 0.035, 0.0035, 6, 3), (0.235, 0.56, 0.05, 0.045, 0.003, 4, 2), (-0.33, 0.2, -0.13, -0.012, 0.003, 4, 2), (-0.14, 0.62, -0.06, 0.05, 0.003, 4, 2)):
        crack(ang(x, z), z, da, dz, w, n, kids)
    ring = lambda a, z, d=0.005: F.p(math.cos(rad(a)) * (Rj(z) + d), math.sin(rad(a)) * (Rj(z) + d), z)
    for a, da, z0, z1 in ((-152, 3.0, 0.13, 0.63), (-159, 1.0, 0.2, 0.56), (118, 3, 0.14, 0.63)):           # window light down the side: this is what says glass
        v = []
        for i in range(7):
            z = z0 + (z1 - z0) * i / 6; k = da * math.sin(math.pi * (0.04 + 0.92 * i / 6)) ** 0.4; v += [ring(a - k, z), ring(a + k, z)]
        raw(m, v, [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(6)], mix(GLL, GLE, 0.6), 'jar', 'film', away=F.p(0, 0, 0.35)); clear(m.pieces[-1], lambda i, _: 0.12 + 0.5 * math.sin(math.pi * (i // 2) / 6))
    # ---- the label, on the front quarter where a shopper would see it, one corner off
    A0, A1, Z0, Z1 = -56, 52, 0.15, 0.58; N, M_ = 12, 7; v, vc = [], []
    for i in range(N + 1):
        for j in range(M_ + 1):
            u, w = i / N, j / M_; cr = float(sstep(np.array([u + w]), 1.5, 2.0)[0]); jag = 2.5 * math.sin(j * 5.1) if i == 0 else 0
            v.append(ring(A0 + (A1 - A0) * u + jag, Z0 + (Z1 - Z0) * w + (0.012 * math.sin(i * 4.3) if j in (0, M_) else 0), 0.008 + 0.12 * cr) - F.d(0, 0, 1) * 0.13 * cr)
            vc.append(mix(INKR if j in (0, 1, M_) else PAP, C('#8a6a3a'), 0.55 * cr + 0.3 * max(0, vnoise(np.array([[u * 5, w * 3, 1.0]]), 1, 3)[0]) + (0.25 if i == 0 else 0)))
    raw(m, v, grid(N, M_), vc, 'jar', 'srfw_wax', away=F.p(0, 0, 0.35)); back = [v[i * (M_ + 1) + j] for i in range(0, N + 1, 2) for j in (0, 4, M_)]; back = [F.p(*(F.R.transposed() @ (q - F.o) * 0.995)) for q in back]; raw(m, back, grid(N // 2, 2), [dark(C('#cdb98a'), 0.8)] * len(back), 'jar', 'srfw_wax', toward=(F.p(0, 0, 0.35) - F.p(0, -0.4, 0.35)))

    def spot(a0, z0, ra, rz, col, d, n=14, tilt=0.0, star=0.0):
        k_ = lambda k: 1 - (star if k % 2 else 0); raw(m, [ring(a0, z0, d)] + [ring(a0 + k_(k) * ra * math.cos(math.tau * k / n), z0 + k_(k) * rz * math.sin(math.tau * k / n) + tilt * math.cos(math.tau * k / n), d) for k in range(n)], [(0, 1 + k, 1 + (k + 1) % n) for k in range(n)], col, 'jar', 'srfw_wax', away=F.p(0, 0, 0.35))
    spot(-6, 0.32, 25, 0.058, PKD, 0.012, tilt=0.03); spot(-6, 0.324, 22, 0.045, PK, 0.0145, tilt=0.03); spot(-12, 0.338, 13, 0.012, PKL, 0.017, 8, 0.017); spot(35, 0.27, 12, 0.085, C('#ffc62e'), 0.0165, 16, star=0.28)
    x = -48.0
    for ch in 'DILLS':
        for x0, z0, x1, z1 in {'D': ((0, 0, 1, 5), (1, 4, 2.3, 5), (1, 0, 2.3, 1), (2.1, 0.7, 3.1, 4.3)), 'I': ((0, 0, 1, 5),), 'L': ((0, 0, 1, 5), (1, 0, 2.9, 1.1)), 'S': ((0, 4, 3, 5), (0, 2.6, 1, 4), (0, 2, 3, 3), (2, 0.6, 3, 2.3), (0, 0, 3, 1))}[ch]:
            q = lambda x_, z_: ring(x + x_ * 4.0, 0.412 + z_ * 0.0165, 0.0125); raw(m, [q(x0, z0), q(x1, z0), q(x1, z1), q(x0, z1)], [(0, 1, 2, 3)], C('#24401a'), 'jar', 'srfw_wax', away=F.p(0, 0, 0.35))
        x += {'D': 16.5, 'I': 8, 'L': 15, 'S': 16}[ch]
    # ---- the lid (Sculta): it rests on the back of the rim and on the froth, open at the front like a bin
    part(m, 'jar_lid', FM @ Matrix.Translation((0, 0.31, 0.985)) @ Matrix.Rotation(rad(-15), 4, 'X') @ Matrix.Translation((0, -0.31, 0)) @ Matrix.Diagonal((1.08, 1.08, 1.1, 1)), 'lid',
         {'lid': lambda p: mix(LIDC, RUSTC, max(0.0, min(1.0, 0.75 * noise.noise(p * 9) + 0.1 + (0.5 if p.z < 0.01 else 0)))), 'button': C('#c2281e'), 'k': dark(LIDC, 0.72)}, {'': 'srfw_brass', 'button': 'gloss'}, thr=35)

    BZ = C('#b9852c')          # a bent brass tab at the back is the hinge: strap down the neck, a rolled knuckle, a tongue under the lid
    for (x0, x1, y0, y1, z0, z1, bn, mt) in ((-0.075, 0.075, 0.322, 0.345, 0.85, 1.0, 'jar', None), (-0.05, 0.05, 0.2, 0.36, 0.012, 0.03, 'lid', 1)):
        q = [V((x, y, z)) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]; q = [under(*c) if mt else F.p(*c) for c in q]; raw(m, q, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (1, 5, 7, 3), (0, 2, 6, 4)], [BZ if i % 2 else dark(BZ, 0.7) for i in range(8)], bn, 'srfw_brass', thr=30, away=sum(q, V((0, 0, 0))) / 8)
    m.cyl(F.p(-0.085, 0.35, 0.998), F.p(0.085, 0.35, 0.998), 0.022, light(BZ, 0.1), 'jar', n=8, mat='srfw_brass')
    for pc in m.pieces:
        if pc['bone'] == 'lid' and len(pc['f']) == 12 or pc['bone'] == 'lid' and len(pc['f']) == 6:
            o_ = sum(pc['v'], V((0, 0, 0))) / len(pc['v']); lc = m.bones['lid'][0] + F.d(0, -0.31, 0); pc['f'] = [q for q in pc['f'] if (pc['v'][q[1]] - pc['v'][q[0]]).cross(pc['v'][q[2]] - pc['v'][q[0]]).normalized().dot((o_ - lc).normalized()) > -0.7]
    # ---- pickles: four in the jar, dark against the light, and one on the end of each arm
    def pickle(c, d, L, r, bone, seed, bend=0.12, n=9, sub=2, warts=7, lite=0.0):
        c, d = V(c), V(d).normalized(); s_ = d.orthogonal().normalized(); rn = random.Random(seed); ph = rn.random() * 6; mid = lambda u: c + d * (L * (u - 0.5)) + s_ * (bend * L * (1 - (2 * u - 1) ** 2))
        t0 = d.cross(s_); UR = ((0.0, 0.0), (0.02, 0.42), (0.1, 0.78), (0.26, 0.96), (0.5, 1.0), (0.74, 0.97), (0.9, 0.78), (0.98, 0.4), (1.0, 0.0)) if warts else ((0.0, 0.0), (0.03, 0.45), (0.2, 0.9), (0.5, 1.0), (0.8, 0.9), (0.97, 0.42), (1.0, 0.0)); v, vc = [], []          # turned, so that the pale stripes run along it from end to end
        for i, (u, q) in enumerate(UR):
            for k in range(n):
                a = math.tau * k / n + 0.25 * (u - 0.5); st_ = k % 3 == 0; e = s_ * math.cos(a) + t0 * math.sin(a); p = mid(u) + e * r * q * (1.0 if st_ else 0.955); p += e * r * 0.04 * noise.noise(p * 14 + V((ph, 0, 0))) * q; v.append(p)
                vc.append(mix(mix(light(PK, lite), PKD, 0.2 + 0.25 * (k % 3 == 1)), C('#b9cf62'), (0.62 if st_ else 0.0) * min(1.0, 0.35 + 2.2 * min(u, 1 - u)) + 0.3 * max(0.0, (u - 0.86) / 0.14)))
        raw(m, v, [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(1, len(UR) - 2) for k in range(n)] + [tuple(range(n, 2 * n)), tuple(range((len(UR) - 2) * n, (len(UR) - 1) * n))], vc, bone, 'srfw_wax', away=c); pts = [mid(1.0)]
        for k in range(warts):
            u = 0.12 + 0.76 * rn.random(); a = rn.random() * math.tau; e = s_ * math.cos(a) + d.cross(s_) * math.sin(a); p = mid(u) + e * r * 0.93; g1 = e.orthogonal().normalized(); g2 = e.cross(g1); raw(m, [p + (g1 * math.cos(q) + g2 * math.sin(q)) * r * w_ + e * r * h_ for w_, h_ in ((0.24, -0.02), (0.17, 0.13)) for q in (math.tau * j / 7 for j in range(7))] + [p + e * r * 0.2], [(j, (j + 1) % 7, 7 + (j + 1) % 7, 7 + j) for j in range(7)] + [(7 + j, 7 + (j + 1) % 7, 14) for j in range(7)], [mix(PK, PKL, 0.35)] * 7 + [PKL] * 7 + [light(PKL, 0.2)], bone, 'srfw_wax', away=p - e * r)
        m.tube([pts[-1], pts[-1] + d * r * 0.45, pts[-1] + d * r * 0.8 + s_ * r * 0.35], [r * 0.2, r * 0.13, r * 0.15], C('#8a7a3a'), bone, fuse=None, n=5, sub=1, mat='srfw_wax')
    PIN = {'pk0': ((0.19, -0.08, 0.33), (0.1, 0.12, 1), 0.42, 0.078), 'pk1': ((-0.2, -0.1, 0.34), (-0.14, -0.1, 1), 0.43, 0.08), 'pk2': ((0.09, 0.2, 0.37), (0.3, 0.05, 1), 0.42, 0.074), 'pk3': ((-0.13, 0.16, 0.3), (-0.55, 0.2, 1), 0.38, 0.07), 'pk4': ((0.1, -0.16, 0.79), (0.2, -0.16, 1), 0.46, 0.074)}          # whole ones, right inside; the last props the lid
    with m.st(aok=0.1):
        for i, (k, (c, d, L, r)) in enumerate(PIN.items()):
            m.bone(k, F.p(*c), 'jar'); pickle(F.p(*c), F.d(*d), L, r, k, i + 2, n=9, sub=1, warts=0)
    m.aok = 1.0
    for sx, nm in ((1, 'L'), (-1, 'R')):
        pickle((sx * 0.7, -0.65, 0.58), (sx * 0.28, -0.42, 0.86), 0.44, 0.102, 'fist' + nm, 9 + sx, bend=0.14 * sx, lite=0.08, n=12, sub=1, warts=6)
    # ---- dill, garlic, peppercorns
    m.bone('dill', F.p(0.17, -0.2, 0.98), 'jar'); o = F.p(0.17, -0.2, 0.97)
    for k in range(8):
        a = rad(-100 + 22 * k); e = V((math.cos(a), math.sin(a), 0.2 - 0.25 * (k % 2))); L = 0.2 + 0.05 * (k % 3); sd = V((-math.sin(a), math.cos(a), 0)); m.fin([o, o + e * L * 0.35 + sd * 0.02, o + e * L * 0.8 + sd * 0.013 - V((0, 0, 0.05)), o + e * L - V((0, 0, 0.12)), o + e * L * 0.8 - sd * 0.013 - V((0, 0, 0.05)), o + e * L * 0.35 - sd * 0.02], 0.007, DILL if k % 2 else PKL, 'dill', mat='srfw_wax')
    m.ell((0.42, -0.36, 0.115), (0.062, 0.07, 0.055), C('#f7ece4'), 'body', fuse=None, mat='srfw_wax', rot=(20, 0, 40), sub=2); m.cone((0.45, -0.4, 0.15), (0.475, -0.43, 0.2), 0.02, 0.006, C('#cfb98a'), 'body', n=5, mat='srfw_wax')
    for (x, y, z, bn) in ((-0.44, -0.24, 0.115, 'body'), (0.12, -0.6, 0.095, 'body'), (-0.16, -0.62, 0.09, 'body'), (-0.4, 0.2, 0.11, 'body'), (0.46, 0.05, 0.1, 'body')):
        m.ball((x, y, z), 0.026, C('#1c140e'), bn, mat='gloss', sub=1)
    for a, z, L, w, d in ((V((0.24, -0.26, 0.44)), 0, 0.17, 0.085, V((0.45, -0.1, 1))), (V((-0.235, -0.3, 0.43)), 0, 0.14, 0.075, V((-0.6, -0.15, 1))), (V((-0.13, -0.27, 0.6)), 0, 0.12, 0.06, V((-0.35, 0.25, 1)))):          # what broke off is still in it
        d = d.normalized(); s_ = d.cross(V((0, -1, 0.2))).normalized(); o = a - d * 0.05; m.fin([o - s_ * w * 0.5, o + s_ * w * 0.5, o + s_ * w * 0.34 + d * L * 0.62, o - s_ * w * 0.12 + d * (L + 0.05), o - s_ * w * 0.55 + d * L * 0.42], 0.02, GLL, 'face', mat='gloss', thr=20)
    for p, L, r, bn in (((-0.1, -0.7, 0.335), 0.1, 0.022, 'jaw'), ((0.06, -0.7, 0.33), 0.065, 0.017, 'jaw'), ((0.42, -0.4, 0.25), 0.1, 0.02, 'armL'), ((-0.46, -0.42, 0.24), 0.08, 0.018, 'armR'), ((-0.56, -0.5, 0.27), 0.055, 0.014, 'foreR')):          # it drips
        o = V(p); runnel(m, [(o + V((0, 0.02, 0.05)), (0, -1, 0), r * 1.6, r * 1.6), (o, (0, -1, 0), r * 0.85, r * 0.85), (o - V((0, 0, L * 0.5)), (0, -1, 0), r * 0.5, r * 0.5), (o - V((0, 0, L * 0.86)), (0, -1, 0), r * 1.05, r * 1.05), (o - V((0, 0, L)), (0, -1, 0), r * 0.75, r * 0.75)], (1, 0, 0), BRL, bn, n=8)
    for i, (p, r_) in enumerate((((0.16, -0.62, 0.3), 0.024), ((-0.24, -0.6, 0.36), 0.018), ((-0.2, -0.56, 0.24), 0.026), ((0.2, -0.6, 0.45), 0.015), ((0.3, -0.45, 0.1), 0.022), ((-0.33, -0.5, 0.09), 0.026), ((0.02, -0.7, 0.2), 0.018), ((-0.03, -0.66, 0.8), 0.014), ((0.38, -0.42, 0.34), 0.017), ((-0.4, -0.44, 0.33), 0.02))):
        blot(m, g, p, r_, light(FOAM, 0.2), 'brine', n=6, seed=i, lift=0.002, rise=0.013, edge=BRL)
    for i, (p, r_, tu) in enumerate((((-0.13, -0.62, 0.27), 0.055, 30), ((0.22, -0.55, 0.2), 0.06, 110), ((-0.3, -0.4, 0.2), 0.05, 70), ((0.11, -0.55, 0.86), 0.03, 20), ((0.0, -0.75, 0.07), 0.06, 0))):          # dill and seed, drowned in it
        blot(m, g, p, r_, DILL, 'brine', n=7, seed=i + 30, lift=0.003, rise=0.002, edge=BRX, stretch=0.22, turn=tu); blot(m, g, V(p) + V((0.05, 0, 0.03)), 0.013, C('#6a5a20'), 'brine', n=5, seed=i + 40, lift=0.003, rise=0.006, edge=BRX)
    m.bone('tongue', (-0.03, -0.66, 0.41), 'face')          # kept in until it needs hanging out
    pc = m.tube([(-0.03, -0.64, 0.415), (-0.03, -0.73, 0.4), (-0.015, -0.81, 0.365), (0.01, -0.855, 0.3), (0.02, -0.87, 0.22)], [0.05, 0.062, 0.066, 0.06, 0.04], C('#a8435e'), 'tongue', fuse=None, mat='gloss', n=8, sub=2); pc['v'] = [V((v.x, v.y, v.z)) for v in pc['v']]; pc['vc'] = [mix(C('#5d1f38'), C('#c8607a'), min(1, max(0, (0.44 - v.z) / 0.16)) * (0.55 if abs(v.x + 0.01) < 0.014 else 1)) for v in pc['v']]
    N = 16; v, vc = [V((0, -0.05, 0.034))], [mix(BRL, CORE, 0.6)]          # a second puddle, folded away in the first until the jar goes over
    for s, z in ((0.6, 0.03), (0.9, 0.022), (1.0, 0.004)):
        for k in range(N):
            a = math.tau * k / N; r = (0.3 + 0.06 * math.sin(a * 3 + 1) + 0.035 * math.sin(a * 5)) * s; v.append(V((math.cos(a) * r * 1.25, -0.05 + math.sin(a) * r, z))); vc.append(mix(BRL, CORE, 0.5) if s < 0.7 else BR if s < 0.95 else light(BRL, 0.2))
    raw(m, v, [(0, 1 + k, 1 + (k + 1) % N) for k in range(N)] + [(1 + i * N + k, 1 + i * N + (k + 1) % N, 1 + (i + 1) * N + (k + 1) % N, 1 + (i + 1) * N + k) for i in range(2) for k in range(N)], vc, 'spill', 'brine', toward=(0, 0, 1))
    # ---- face: pearl onions, and the jar's own shards for teeth
    for (p, r, d, nm), dr, tl in zip(EY, (0.24, 0.4), (-14, 12)):
        eye3(m, p, r, d, 'eye' + nm, (C('#2c3a08'), C('#6d7d1a'), C('#e4ee5a')), ON, ti=0.62, pupil=0.56, n=14, imat='gloss'); lidrim(m, p, r, d, 'elid' + nm, BRL, th=0.72, drop=dr, tilt=tl, mat='brine', wide=0.75, span=95, fat=0.16, n=8); lidrim(m, p, r, d, 'elid' + nm, BR, th=0.72, drop=0.05, low=True, mat='brine', wide=0.4, fat=0.14, n=6)
        dd = d.normalized(); s_ = dd.cross(V((0, 0, 1))).normalized(); u_ = s_.cross(dd)
        for a in (-2.4, -1.7, -1.0, 0.2, 3.0):          # the veins of an onion
            e = s_ * math.cos(a) + u_ * math.sin(a); t_ = dd.cross(e); q = lambda th, w: p + (dd * math.cos(th) + e * math.sin(th)) * r * 1.008 + t_ * w; raw(m, [q(0.72, 0), q(1.1, 0.005), q(1.55, 0.008), q(1.55, -0.008), q(1.1, -0.005)], [(0, 1, 4), (1, 2, 3, 4)], C('#9db06a'), 'eye' + nm, 'gloss', away=p)

    # ---------------------------------------------------------------- motion: the brine leads, the jar follows late, the pickles later still
    pulse = lambda t, a, b_, c, d: seg(t, a, b_) * (1 - seg(t, c, d)); snap = lambda t, a, b_: 1 - (1 - max(0.0, min(1.0, (t - a) / (b_ - a)))) ** 3

    def drift(t, amt, lag=0.0):
        return {k: P((0, 0, 0.02 * amt * sn(t, i * 0.27)), (3 * amt * sn(t, i * 0.31) + lag * (2 + i), 3 * amt * sn(t, i * 0.2 + 0.4), 10 * amt * sn(t, i * 0.23))) for i, k in enumerate(PIN)}

    def fizz(t, f_=2):
        p = {}
        for i in range(4):
            u = (t * f_ + i * 0.27) % 1.0; k = math.sin(math.pi * min(1, u * 1.02)) ** 0.5 if u < 0.98 else 0.0; p['bub%d' % i] = P((0.03 * sn(u, i * 0.2), 0, 0.42 * u), (0, 0, 0), max(0.02, k * (0.6 + 0.5 * u)))
        return p
    sq = lambda k: {'body': P(s=(1 + 0.14 * k, 1 + 0.14 * k, 1 - 0.1 * k))}
    blink = lambda t, *at_: {'eye' + s: P(s=(1, 1, 1 - 0.88 * max(bump(t, a - 0.03, a, a + 0.04) for a in at_))) for s in 'LR'}
    look = lambda x, z=0.0: {'eye' + s: R(z, 0, x) for s in 'LR'}

    IN = {'tongue': P((0, 0.06, 0), (0, 0, 0), 0.03)}

    def idle(t):              # breathes, looks both ways, burps
        a = sn(t); bl = bump(t, 0.56, 0.63, 0.74)
        return merge(sq(0.12 * a), {'jar': R(1.5 * sn(t, -0.2) - 3 * bl, 1.6 * sn(t, 0.1), 0), 'face': P((0, -0.01 * a, 0.012 * sn(t, 0.1) - 0.02 * bl), (3 * sn(t, 0.05) + 5 * bl, 0, 6 * sn(t, 0.3)), (1 + 0.02 * a + 0.05 * bl, 1, 1 - 0.03 * a - 0.05 * bl)), 'armL': R(5 * sn(t, 0.2), 4 * a, 0), 'armR': R(5 * sn(t, 0.45), 4 * a, 0), 'foreL': R(6 * sn(t, 0.1), 0, 6 * a), 'foreR': R(6 * sn(t, 0.35), 0, 6 * a), 'fistL': R(8 * sn(t), 6 * sn(t, 0.2), 0), 'fistR': R(8 * sn(t, 0.4), 6 * sn(t, 0.6), 0), 'jaw': P((0, 0, -0.012 * bl)), 'lid': R(-13 * bl + 3 * bump(t, 0.7, 0.74, 0.8)), 'dill': R(4 * sn(t, 0.1), 5 * a, 0), 'slosh': R(1.8 * sn(t, -0.32) + 3 * bl, 1.6 * sn(t, -0.05), 0)}, look(14 * (pulse(t, 0.14, 0.18, 0.3, 0.34) - pulse(t, 0.36, 0.4, 0.5, 0.54))), drift(t, 1.0), fizz(t), blink(t, 0.12, 0.35, 0.86))
    m.clip('idle', 2.4, idle, True)

    def move(t):          # reaches out with both pickles, plants them, and hauls its house after it
        rch = pulse(t, 0.02, 0.3, 0.4, 0.62); hl = bump(t, 0.4, 0.62, 0.95); lf = bump(t, 0.0, 0.14, 0.3)
        p = merge(sq(-0.4 * hl + 0.35 * rch), {'body': P((0, -0.08 * rch + 0.06 * hl, 0), (0, 0, 0), (1 - 0.05 * rch, 1 + 0.14 * rch, 1)), 'jar': P((0, 0.06 * rch - 0.04 * hl, 0.03 * hl), (-10 * rch + 14 * hl, 4 * sn(t), 0)), 'face': P((0, -0.06 * rch, 0.03 * hl), (9 * rch - 6 * hl, 0, 0)), 'jaw': P((0, 0, -0.015 * hl)), 'lid': R(-12 * bump(t, 0.45, 0.68, 0.95)), 'dill': R(-10 * rch + 18 * hl), 'slosh': R(7 * rch - 9 * hl + 2.5 * sn(t * 2), -3.5 * sn(t, -0.15), 0)}, drift(t, 0.5, 1.4 * hl - 1.2 * rch), fizz(t, 1))
        for sx, nm in ((1, 'L'), (-1, 'R')):
            p['arm' + nm] = P((0, -0.03 * rch, 0.05 * lf), (10 * rch - 14 * hl - 20 * lf, 0, sx * (-24 * rch + 16 * hl))); p['fore' + nm] = P((0, 0, 0), (14 * rch, 0, sx * -12 * rch), (1, 1 + 0.12 * rch, 1)); p['fist' + nm] = R(50 * rch - 10 * hl, 0, 0)
        return p
    m.clip('move', 0.7, move, True)

    def attack(t):        # rears the whole jar back, both gherkins up, and brings them down with the lid rattling
        w = pulse(t, 0.0, 0.24, 0.3, 0.42); k = snap(t, 0.32, 0.46) * (1 - seg(t, 0.6, 0.98))
        p = merge(sq(-0.6 * w + 0.7 * k), {'body': P((0, 0.1 * w - 0.24 * k, 0)), 'jar': R(-13 * w + 20 * k), 'face': P((0, -0.05 * k, 0.05 * w - 0.02 * k), (-18 * w + 16 * k, 0, 0), (1 + 0.06 * k, 1, 1 + 0.1 * w - 0.06 * k)), 'jaw': P((0, 0, -0.03 * w - 0.01 * k)), 'lid': R(-26 * bump(t, 0.36, 0.5, 0.75) - 8 * w), 'dill': R(-20 * w + 30 * k), 'slosh': R(9 * w - 10 * k + 6 * math.sin((t - 0.46) * 24) * (1 - t) * (t > 0.46), 0, 0)}, drift(t, 0, -2.2 * w + 3 * k), fizz(t, 2), {'eye' + s: P(s=1 + 0.1 * w) for s in 'LR'})
        for sx, nm in ((1, 'L'), (-1, 'R')):
            p['arm' + nm] = R(-66 * w + 12 * k, sx * -20 * w, sx * -22 * k); p['fore' + nm] = P((0, 0, 0), (-38 * w + 14 * k, 0, 0), (1, 1 + 0.14 * k, 1)); p['fist' + nm] = R(-24 * w + 58 * k, 0, 0)
        return p
    m.clip('attack', 0.66, lambda t: merge(attack(t), {'tongue': P((0, 0.06 - 0.05 * seg(t, 0.36, 0.46) * (1 - seg(t, 0.62, 0.9)), 0), (-30 + 60 * seg(t, 0.38, 0.6), 0, 14 * math.sin(t * 20)), 0.03 + 0.8 * bump(t, 0.34, 0.48, 0.9))}), False)

    def hit(t):
        k = snap(t, 0.0, 0.16) * (1 - seg(t, 0.25, 0.8)); wob = math.sin(t * 26) * (1 - t) * 0.5
        return merge(sq(0.5 * k + 0.3 * wob), {'jar': P((0, 0.04 * k, 0), (-13 * k + 4 * wob, 7 * k, 8 * k)), 'face': P((0, 0.05 * k, 0), (-12 * k, 0, 8 * k)), 'eyeL': P(s=(1, 1, 1 - 0.8 * k)), 'eyeR': P(s=(1, 1, 1 - 0.8 * k)), 'jaw': P((0, 0, -0.02 * k)), 'armL': R(-34 * k, -20 * k, 0), 'armR': R(-34 * k, 20 * k, 0), 'lid': R(-22 * k), 'dill': R(-24 * k + 14 * wob), 'slosh': R(8 * k - 7 * wob, -6 * k, 0)}, drift(t, 0, -2.5 * k + wob), fizz(t, 1))
    m.clip('hit', 0.38, hit, False)

    def cast(t):          # shaken: everything rises, the lid chatters
        sh = sn(t * 6)
        return merge(sq(-0.22 + 0.08 * sn(t * 2)), {'jar': R(-5, 2.5 * sh, 0), 'face': P((0, -0.02, 0.03), (-6, 0, 4 * sn(t))), 'jaw': P((0, 0, -0.02 - 0.008 * sh)), 'lid': R(-12 - 10 * abs(sh)), 'armL': R(-50, -20, 6 * sh), 'armR': R(-50, 20, -6 * sh), 'fistL': R(-14 + 6 * sh), 'fistR': R(-14 - 6 * sh), 'dill': R(10 * sh), 'slosh': R(3 * sn(t * 4), -4 * sh, 0)}, look(6 * sh), drift(t * 2, 1.8), fizz(t, 3))
    m.clip('cast', 1.2, cast, True)

    def death(t):         # the jar goes over with a clunk, the lid drops off, the brine lies down flat
        up = bump(t, 0.0, 0.12, 0.26); a = seg(t, 0.16, 0.5) ** 1.6; b2 = bump(t, 0.5, 0.58, 0.7); fl = seg(t, 0.28, 0.72); w = 1 + 0.22 * fl
        FC = P((-0.26 * fl, -0.22 * fl, -0.27 * fl), (-58 * fl - 10 * up, -16 * fl, -24 * fl), (1 + 0.24 * fl, 1 - 0.52 * fl, 1 + 0.2 * up + 0.04 * fl))
        p = {'body': P(s=(w, w, 1)), 'pour': P((0, 0, 0), (0, 0, 0), (1 + 0.15 * fl, 1 + 0.2 * fl, 1 - 0.8 * fl)), 'face': FC, 'jar': P((0.16 * a, 0.3 * a, 0.35 * a), (11 * a, 84 * a - 9 * b2, -46 * a)), 'jaw': P((0, 0, -0.02 * up - 0.03 * fl)), 'dill': R(30 * a),
             'tongue': P((0, 0.06 - 0.05 * fl, 0), (-20 * fl, 0, 16 * fl), 0.03 + 1.05 * seg(t, 0.4, 0.62)), 'eyeL': P((0, 0, 0), (-38 * fl, 0, 0), (1, 1 + 0.75 * fl, 1 + 0.2 * up)), 'eyeR': P((0, 0, 0), (-34 * fl, 0, 0), (1, 1 + 0.75 * fl, 1 + 0.2 * up))}
        base = dict(p)
        for sx, nm in ((1, 'L'), (-1, 'R')):          # both arms let go, the gherkins with them
            q_ = dict(p); point(m, q_, 'arm' + nm, 'fore' + nm, (-0.26 + sx * 0.75, -0.72 + 0.1 * sx, 0.12)); point(m, q_, 'fore' + nm, 'fist' + nm, (-0.3 + sx * 0.98, -1.0 + 0.16 * sx, 0.12)); point(m, q_, 'fist' + nm, V((sx * 0.76, -0.8, 0.9)), (-0.3 + sx * 1.3, -1.3 + 0.2 * sx, 0.08))
            for bn in ('arm' + nm, 'fore' + nm, 'fist' + nm):
                e = q_[bn]; p[bn] = [x * fl for x in e[:6]] + [1, 1, 1]
        q = seg(t, 0.36, 0.78); end = place(m, base, 'lid', (1.42, -0.1, 0.05), (0.12, 0.05, 1), (0.3, 1, 0)); p['lid'] = [x * q for x in end[:6]] + [1, 1, 1]
        g0 = seg(t, 0.3, 0.62); p['brinecore'] = P((0.0, 0, 0), (0, 0, 0), (1 - 0.88 * g0, 1 - 0.3 * g0, 1 - 0.25 * g0)); sp = seg(t, 0.42, 0.9); p['spill'] = P((0.6 * min(1, sp * 1.6), -0.58 * sp, -0.024), (0, 0, -40), (max(0.02, 1.5 * sp / w), max(0.02, 1.2 * sp / w), 1))
        dn = seg(t, 0.3, 0.6)
        for k, dx, dy, z in (('pk1', 0.34, -0.05, 0.0), ('pk2', 0.13, 0.05, -0.05), ('pk3', 0.33, 0.0, 0.05)):          # three slide to the low side of the glass, two roll out
            p[k] = P((dx * dn, dy * dn, z * dn), (0, 8 * dn, 0))
        for k, xy, ax_, t0 in (('pk4', (0.78, -0.98, 0.075), (0.85, 0.4, 0.02), 0.44), ('pk0', (1.12, -0.72, 0.08), (0.5, -0.9, 0.03), 0.5)):
            u = seg(t, t0, t0 + 0.42); end = place(m, base, k, xy, ax_, (0, 0, 1)); mid = place(m, base, k, (0.78, -0.36, 0.2), (0.7, -0.7, 0), (0, 0, 1)); h_ = min(1, u * 2); q2 = max(0, u * 2 - 1); p[k] = [mid[i] * h_ + (end[i] - mid[i]) * q2 for i in range(6)] + [1, 1, 1]
        for i in range(4):
            p['bub%d' % i] = P(s=0.02)
        return p
    m.clip('death', 1.4, death, False); [m.layer(k, lambda t: IN) for k in ('idle', 'move', 'hit', 'cast')]
    for k, (d_, fn_, lp_) in list(m.clips.items()):          # the lids stay on the head: they shut with the eye and do not roll with it
        def lids(t, fn_=fn_, k=k):
            p = dict(fn_(t)); p['gum'] = R(14 * seg(t, 0.1, 0.36)) if k == 'death' else p.get('lid', R())          # the strings follow the lid until it goes, then lie down on the rim
            for s in 'LR':
                e = p.get('eye' + s)
                if e:
                    q = max(0.02, 1 - max(0.0, e[7] - 1) / 0.75); p['elid' + s] = P((0, 0.03 * (1 - q), 0), (0, 0, 0), tuple(x * q for x in e[6:9]))
            return p
        m.clips[k] = (d_, lids, lp_)
    tally(m)
