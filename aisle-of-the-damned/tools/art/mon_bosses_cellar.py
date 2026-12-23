"""The two side bosses of the Root Cellar (see monsters.py): Old Spudsworth, the Many-Eyed, and Mama Brine. Built at real
size with the boss kit (monlib_c.py). Named by their monster ids, so js/fight.js shows them as they are, whatever `scale` the
row in js/world.js has (that number still sets their reach and how much room they take).

What this file adds to the kit:
  Lump        a body made of several ellipsoids that you can put things on: at(az, el, out), frame(...) like mon_bosses_a.Blob
  see-through mat='jelly' for a fused skin: finish() rewrites the GLB so it blends, glows a little and has an alpha per vertex
"""
import bmesh, math, random, json, struct
import monlib as ML
from monlib import *
from monlib import _rotm, _align, _clip_frames
from monlib_c import boss, chain, smooth, nz, follow, world_of
from mon_bosses_a import ribbon, crack, lift, rootlet, plus
from mon_folk import basis
from mathutils import Vector, Matrix, Euler, Quaternion
from mathutils.kdtree import KDTree

rad = math.radians
MATS['jelly'] = (0.12, 0.0)
MATS['spud'] = (0.8, 0.0)                          # russet potato skin: netting, pores and peeling are drawn there too
MATS['foil'] = (0.25, 0.0)                         # kitchen foil and polished steel: js/boss-skins.js does the mirroring


def rnd01(*k):
    """A number 0..1 that belongs to these whole numbers for good."""
    x = math.sin(sum(v * c for v, c in zip(k, (12.9898, 78.233, 37.719, 4.581)))) * 43758.5453
    return x - math.floor(x)


def facets(pc, paint, keep=None):
    """Cuts a sheet into flat triangles, each with a colour of its own: paint(centre, normal, number, smallness) -> rgb."""
    v0, f0 = pc['v'], pc['f']; pc['v'], pc['f'], pc['vc'] = [], [], []; pc['thr'] = 1; pc.pop('cf', None); pc.pop('w', None); n = 0
    for f in f0:
        tris = [f] if len(f) == 3 else [(f[0], f[1], f[2]), (f[0], f[2], f[3])] if rnd01(n, 3) < 0.82 else [(f[0], f[1], f[3]), (f[1], f[2], f[3])]
        for t in tris:
            a, b, c = (v0[i] for i in t); x = (b - a).cross(c - a); n += 1
            if x.length < 1e-10 or (keep and not keep((a + b + c) / 3, x)):
                continue
            col = paint((a + b + c) / 3, x.normalized(), n, min((a - b).length, (b - c).length, (c - a).length)); o = len(pc['v'])
            pc['v'] += [a.copy(), b.copy(), c.copy()]; pc['vc'] += [col] * 3; pc['f'].append([o, o + 1, o + 2])
    return pc


def place(m, p, bone, pos, quat, k):
    """Takes a held bone k = 0..1 of the way from where its pose has it to a place of its own in the room."""
    if k <= 0:
        return
    par = m.bones[bone][1]; pp, pr = world_of(m, p, par); v = p.get(bone) or P()
    d = pr.inverted() @ (V(pos) - pp) - (m.bones[bone][0] - m.bones[par][0]); q0 = Euler([rad(x) for x in v[3:6]], 'XYZ').to_quaternion()
    q = q0.slerp(pr.normalized().to_quaternion().inverted() @ quat, k).to_euler('XYZ')
    p[bone] = [v[i] + (d[i] - v[i]) * k for i in range(3)] + [math.degrees(x) for x in q] + v[6:9]


def az_dir(az, el=0.0):
    a, e = rad(az), rad(el)
    return Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))


class Lump:
    """A body of ellipsoids seen from one centre: at(az, el, out) is where that ray leaves the body for good."""

    def __init__(self, c, parts):
        self.c = V(c).copy(); self.p = [(V(q), V(r), _rotm(rot)) for q, r, rot in parts]; self.R = Matrix.Identity(3)

    def at(self, az, el, out=0.0):
        d = az_dir(az, el); best = (-1, None, None)
        for q, r, R in self.p:
            o = R.transposed() @ (self.c - q); e = R.transposed() @ d
            o = Vector((o.x / r.x, o.y / r.y, o.z / r.z)); e = Vector((e.x / r.x, e.y / r.y, e.z / r.z))
            A = e.dot(e); B = o.dot(e); K = B * B - A * (o.dot(o) - 1)
            if K <= 0:
                continue
            t = (-B + math.sqrt(K)) / A
            if t > best[0]:
                h = o + e * t; best = (t, self.c + d * t, (R @ Vector((h.x / r.x, h.y / r.y, h.z / r.z))).normalized())
        return best[1] + best[2] * out, best[2]

    def frame(self, az, el, out=0.0, roll=0.0):
        p, n = self.at(az, el, out)
        M = basis(n, V((0, 0, 1)).cross(n))
        return p, (M @ Matrix.Rotation(rad(roll), 3, 'Z') if roll else M)


def peeper(m, p, look, r, bone, iris, white, vein=None, pupil=0.36, ring=0.66, slot='gloss', n=10):
    """An eyeball: white, a glowing iris and a hole for a pupil, turned along `look`."""
    look = V(look).normalized(); a1 = rad(8 + ring * 46); a2 = rad(4 + pupil * 46)
    pr = [(0, -r)] + [(r * math.sin(a), -r * math.cos(a)) for a in (rad(45), rad(90), rad(125))] + [(r * math.sin(a1), r * math.cos(a1))]
    pc = m.lathe(pr, white, bone, base=p, axis=look, n=n, thr=180, mat=slot)
    if vein:
        m.shade(pc, lambda q: mix(white, vein, 0.40 * smooth(0.35, -0.5, (q - V(p)).dot(look) / r)))
    m.lathe([(r * 1.0 * math.sin(a1), r * math.cos(a1)), (r * 1.03 * math.sin((a1 + a2) / 2), r * 1.03 * math.cos((a1 + a2) / 2)), (r * math.sin(a2), r * math.cos(a2))], iris, bone, base=p, axis=look, n=n, thr=180, mat='glow')
    m.lathe([(r * math.sin(a2), r * math.cos(a2)), (r * 0.5 * math.sin(a2), r * 1.02), (0, r * 1.03)], C('#120a0c'), bone, base=p, axis=look, n=n, thr=180, mat=slot)


def hood(m, p, look, r, col, bone, open_=0.5, tilt=0.0, up=(0, 0, 1), n=10, mat='spud', k=1.16):
    """An upper eyelid: a dome over the top of an eyeball. open_ 0 = shut, 1 = wide."""
    look = V(look).normalized(); u = V(up); u = (u - look * u.dot(look)).normalized(); sd = look.cross(u)
    ax = (u * (0.35 + 0.65 * open_) - look * (0.9 * open_ - 0.55) + sd * tilt).normalized()
    return m.lathe([(r * k * math.sin(a), r * k * math.cos(a)) for a in (rad(88), rad(62), rad(36), 0.0)][:3] + [(0, r * k)], col, bone, base=p, axis=ax, n=n, thr=180, mat=mat)


# ------------------------------------------------------------------ finishing: see-through skins

def slim(js, b):
    """The same model in fewer bytes: skin weights in 8 bits, turns in 16 (both plain glTF), and nothing that is no longer used."""
    A = js['accessors']; W = {p['attributes']['WEIGHTS_0'] for me in js['meshes'] for p in me['primitives']}
    Q = {a['samplers'][c['sampler']]['output'] for a in js.get('animations', []) for c in a['channels'] if c['target']['path'] == 'rotation'}
    used = W | Q | {i for me in js['meshes'] for p in me['primitives'] for i in [p['indices'], *p['attributes'].values()]} | {s[k] for a in js.get('animations', []) for s in a['samplers'] for k in ('input', 'output')} | {k['inverseBindMatrices'] for k in js['skins']}
    SZ = {5121: 1, 5123: 2, 5122: 2, 5125: 4, 5126: 4}; NK = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}; out = bytearray(); views = []; new = []; ix = {}
    for i, a in enumerate(A):
        if i not in used:
            continue
        v = js['bufferViews'][a['bufferView']]; k = NK[a['type']]; n = a['count']; el = SZ[a['componentType']] * k; st = v.get('byteStride') or el; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); a = dict(a); a.pop('byteOffset', None)
        raw = b''.join(bytes(b[o + j * st:o + j * st + el]) for j in range(n)) if st != el else bytes(b[o:o + el * n]); stride = None
        if i in W and a['componentType'] == 5126:
            f = struct.unpack('<%df' % (4 * n), raw); r_ = bytearray()
            for j in range(n):
                q = [int(x * 255 + 0.5) for x in f[4 * j:4 * j + 4]]; q[q.index(max(q))] += 255 - sum(q); r_ += bytes(q)
            raw = bytes(r_); a.update(componentType=5121, normalized=True)
        elif i in Q and a['componentType'] == 5126:
            raw = struct.pack('<%dh' % (4 * n), *(max(-32767, min(32767, round(x * 32767))) for x in struct.unpack('<%df' % (4 * n), raw))); a.update(componentType=5122, normalized=True)
        if a['componentType'] in (5126, 5123) and a['type'] == 'VEC3' and i in {p['attributes'].get('COLOR_0') for me in js['meshes'] for p in me['primitives']}:
            f = struct.unpack('<%d%s' % (3 * n, 'f' if a['componentType'] == 5126 else 'H'), raw); d = 65535 if a['componentType'] == 5126 else 1; raw = b''.join(struct.pack('<4H', *(max(0, min(65535, int(x * d + 0.5))) for x in f[3 * j:3 * j + 3]), 65535) for j in range(n)); a.update(componentType=5123, normalized=True, type='VEC4'); a.pop('min', None); a.pop('max', None)
        out += b'\0' * (-len(out) % 4); w = dict(buffer=0, byteOffset=len(out), byteLength=len(raw))
        if v.get('target'):
            w['target'] = v['target']
        out += raw; a['bufferView'] = len(views); views.append(w); ix[i] = len(new); new.append(a)
    for me in js['meshes']:
        for p in me['primitives']:
            p['indices'] = ix[p['indices']]; p['attributes'] = {k: ix[i] for k, i in p['attributes'].items()}
    for a in js.get('animations', []):
        for s in a['samplers']:
            s['input'] = ix[s['input']]; s['output'] = ix[s['output']]
    for k in js['skins']:
        k['inverseBindMatrices'] = ix[k['inverseBindMatrices']]
    js['accessors'] = new; js['bufferViews'] = views; out += b'\0' * (-len(out) % 4); return out


def finish(path, alpha=None, emis=(0, 0, 0), rough=0.1, size=1.0, rig='', glow=None, uvs=()):
    """What the kit's exporter leaves out. size: makes the finished model that much bigger. glow: {material name: brightness}.
    uvs: [(rest position, (u, v)), ...] become TEXCOORD_0 of the foil and jelly materials: js/boss-skins.js reads what a vertex is
    from it. alpha(p, n) -> 0..1 in Blender axes goes into COLOR_0 of the jelly, which blends; its lights are drawn first and its
    window last, so one draw call does."""
    data = open(path, 'rb').read()
    jl = struct.unpack_from('<I', data, 12)[0]; js = json.loads(data[20:20 + jl].decode('utf8'))
    o = 20 + jl; bl = struct.unpack_from('<I', data, o)[0]; b = bytearray(data[o + 8:o + 8 + bl])
    CT = {5121: ('B', 1, 255.0), 5123: ('H', 2, 65535.0), 5126: ('f', 4, 1.0)}

    def acc(i):
        a = js['accessors'][i]; v = js['bufferViews'][a['bufferView']]; f, s, d = CT[a['componentType']]
        k = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[a['type']]
        return a, v.get('byteOffset', 0) + a.get('byteOffset', 0), v.get('byteStride') or s * k, f, s, d, k

    def put(raw, ct, n, ty, target, **k):
        nonlocal b
        b += b'\0' * (-len(b) % 4); js['bufferViews'].append(dict(buffer=0, byteOffset=len(b), byteLength=len(raw), target=target)); b += raw
        js['accessors'].append(dict(bufferView=len(js['bufferViews']) - 1, componentType=ct, count=n, type=ty, **k)); return len(js['accessors']) - 1
    for nd in js['nodes']:
        if nd.get('name') == rig:
            nd['scale'] = [size] * 3
    for x in js['materials']:
        for k, v in (glow or {}).items():
            if x['name'].startswith(k):
                x.setdefault('extensions', {})['KHR_materials_emissive_strength'] = {'emissiveStrength': v}
    kd = KDTree(max(1, len(uvs)))
    for i, (p, _) in enumerate(uvs):
        kd.insert(p, i)
    kd.balance()
    for me in js['meshes']:
        for pr in me['primitives']:
            x = js['materials'][pr['material']]; jelly = x['name'].startswith('aotd_jelly')
            if not jelly and not x['name'].startswith(('aotd_foil', 'aotd_spud')):
                continue
            A = pr['attributes']; ap, op, sp, fp, _, _, _ = acc(A['POSITION']); n = ap['count']; uv = []; P_ = []
            for i in range(n):
                q = struct.unpack_from('<3f', b, op + i * sp); q = Vector((q[0], -q[2], q[1])); P_.append(q); _, k, d = kd.find(q) if len(uvs) else (0, 0, 9)
                uv.append(uvs[k][1] if d is not None and d < 2e-3 else (0.0, 0.0))
            A['TEXCOORD_0'] = put(struct.pack('<%df' % (2 * n), *(c for q in uv for c in q)), 5126, n, 'VEC2', 34962)
            if not jelly:
                continue
            x['alphaMode'] = 'BLEND'; x['emissiveFactor'] = list(emis); x['pbrMetallicRoughness'] = dict(metallicFactor=0.0, roughnessFactor=rough); x.pop('doubleSided', None)
            _, on, sn_, fn_, _, dn, _ = acc(A['NORMAL']); _, oc, sc, fc, _, dc, _ = acc(A['COLOR_0']); new = bytearray(); al = []      # the exporter writes rgb: these get their own rgba
            for i in range(n):
                u, v, w = struct.unpack_from('<3' + fn_, b, on + i * sn_); al.append(1.0 if uv[i][0] > 0.5 else max(0.0, min(1.0, alpha(P_[i], Vector((u, -w, v))))))
                new += struct.pack('<4H', *(int(min(1.0, c / dc) * 65535 + 0.5) for c in struct.unpack_from('<3' + fc, b, oc + i * sc)), int(al[i] * 65535 + 0.5))
            A['COLOR_0'] = put(new, 5123, n, 'VEC4', 34962, normalized=True)
            I = js['accessors'][pr['indices']]; vw = js['bufferViews'][I['bufferView']]; fi, si, _ = CT.get(I['componentType'], ('I', 4, 1)); ix = struct.unpack_from('<%d%s' % (I['count'], fi), b, vw.get('byteOffset', 0) + I.get('byteOffset', 0))
            tr = sorted((ix[k:k + 3] for k in range(0, len(ix), 3)), key=lambda t: 3 if uv[t[0]][0] == 3 else 1 if 3.5 < uv[t[0]][0] < 5.5 else 0 if uv[t[0]][0] > 0.5 else 1 if min(al[i] for i in t) > 0.99 else 2)
            pr['indices'] = put(struct.pack('<%dI' % len(ix), *(i for t in tr for i in t)), 5125, len(ix), 'SCALAR', 34963)
    b = slim(js, b); js['buffers'][0]['byteLength'] = len(b)
    jb = json.dumps(js, separators=(',', ':')).encode('utf8'); jb += b' ' * (-len(jb) % 4)
    open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(jb) + len(b)) + struct.pack('<II', len(jb), 0x4E4F534A) + jb + struct.pack('<II', len(b), 0x004E4942) + bytes(b))


_build = ML.build


def _with_finish(m, out_dir=ML.OUT, *a, **k):
    st = _build(m, out_dir, *a, **k)
    if getattr(m, 'finish', None) and out_dir:
        uvs = [(v.copy(), uv) for pc in m.pieces if pc.get('uv') for v, uv in zip(pc['v'], pc['uv'])]
        q = ML.os.path.join(out_dir, m.name + '.glb'); finish(q, rig=m.name + '_rig', uvs=uvs, **m.finish); st['kb'] = ML.os.path.getsize(q) // 1024
    return st


ML.build = _with_finish


def tag(pc, u, v=0.0):
    pc['uv'] = [(float(u), float(v))] * len(pc['v']); return pc


def fibre(pc, n, u0):
    """A root whose grain runs along it: UV0 becomes (u0 + metres from its start, how far round from its top: 0 the top .. 1 the
    underside, both sides alike, so there is no seam and a left one and a right one match)."""
    k = (len(pc['v']) - 2) // n; ctr = [sum((pc['v'][i * n + j] for j in range(n)), Vector()) / n for i in range(k)]; L = [0.0]; uv = []
    for i in range(1, k):
        L.append(L[-1] + (ctr[i] - ctr[i - 1]).length)
    for i in range(k):
        t = (ctr[min(k - 1, i + 1)] - ctr[max(0, i - 1)]).normalized(); up = V((0, 0, 1)) if abs(t.z) < 0.9 else V((0, 1, 0)); up = (up - t * up.dot(t)).normalized()
        uv += [(u0 + L[i], math.acos(max(-1.0, min(1.0, (pc['v'][i * n + j] - ctr[i]).normalized().dot(up)))) / math.pi) for j in range(n)]
    pc['uv'] = uv + [(u0, 0.5), (u0 + L[-1], 0.5)][:len(pc['v']) - len(uv)]; return pc


def foil(m, fn, nu, nv, size, bone, paint, skin=None, keep=None, thick=0.022, thr=55, dim=(1.0, 1.0), run=None):
    """A sheet of kitchen foil. fn(u, v) -> point, u round and v up; size: (width, length) in metres, which is how big the creases
    of js/boss-skins.js are on it; paint(u, v, p) -> rgb; keep(p, n) -> False drops a face nobody can see.
    run(u, v) -> metres along its length, where the rows are not evenly spaced.
    dim: how much of its light each side keeps (the side the normal of u x v is on, the other one)."""
    pc = m.sheet(fn, nu, nv, thick, lambda u, v: (u, v, 0.0), bone=bone, mat='foil', thr=thr)
    off = 1.7 * len(m.pieces); q = pc['vc']; pc['uv'] = [(u * size[0] + off, (run(u, v) if run else v * size[1]) + off) for u, v, _ in q]; seen = set(); pc['vc'] = []
    for (u, v, _), p in zip(q, pc['v']):                                    # of the two sides of a point the kit makes the front one first
        pc['vc'].append(dark(paint(u, v, p), dim[(u, v) in seen])); seen.add((u, v))
    if keep:
        P_ = pc['v']; pc['f'] = [f for f in pc['f'] if keep(sum((P_[i] for i in f), Vector()) / len(f), (P_[f[1]] - P_[f[0]]).cross(P_[f[2]] - P_[f[0]]))]
    if skin:
        m.skin(pc, skin)
    return pc


# ------------------------------------------------------------------ old_spudsworth
# Old Spudsworth, the Many-Eyed: the oldest potato in the cellar, and a lord by seniority. He was meant to be a loaded baked
# potato once and has dressed for it ever since: a robe of state of kitchen foil, peeled open round him in points, and a pat of
# butter for a wig, melting down his forehead. Potatoes grow eyes; he has had a long time. One wears a monocle, cracked by
# something he saw. A handlebar moustache of roots, and a masher for a sceptre, which is in very poor taste for a potato.

@boss('old_spudsworth', tris=27500, size=3.8)
def old_spudsworth(m):
    SK = C('#a06c3a'); SKL = C('#cf9f62'); SKD = C('#5a3822'); PEEL = C('#f0d489'); GREEN = C('#7f8f3c'); ROOT = C('#c9a982'); ROOTL = C('#f4e6c6'); ROOTD = C('#6d3f4c')
    LIMB = C('#83563a'); LIMBL = C('#b07a4c'); LIMBD = C('#3f2119'); SOIL = C('#2b1a12'); FOIL = C('#c3cad6'); FOILD = C('#66718b'); SOCK = C('#3a2030'); BUT = C('#ffcf3a'); BUTL = C('#ffe88a'); GOLDC = C('#ffc93a'); WOODR = C('#8e2f22'); STEELC = C('#a9b0b8')
    IRIS = C('#ff9a14'); WHT = C('#fff9ec'); VEIN = C('#c8503a'); MOUTH = C('#1d0a0a'); FANG = C('#e6cf8c'); VIO = C('#8d4fa0'); SPR = C('#e9e2b8'); MASH = C('#f6e6ae')
    m.finish = dict(size=1.14)
    m.dirt = C('#3a2616'); m.dirt_h = 0.5; m.hue = 0.09; m.ao = 0.40
    parts = [((0.02, 0.10, 2.02), (1.16, 1.00, 1.20), (-10, 0, 0)), ((0.12, 0.22, 2.78), (0.90, 0.84, 0.72), (-10, 8, 0)), ((-0.06, 0.02, 1.46), (1.17, 1.06, 0.82), (0, 0, 0)), ((-0.62, 0.12, 2.10), (0.62, 0.78, 0.80), (0, 0, 0))]
    B = Lump((0.02, 0.10, 2.15), parts)
    # ---- skeleton
    m.bone('body', (0, 0.1, 0.72)); m.bone('spud', (0, 0.1, 0.95), 'body')
    m.bone('jaw', B.at(0, -20)[0] + V((0, 0.35, 0.05)), 'spud')
    m.bone('mousL', B.at(5, 5, 0.1)[0], 'spud'); m.bone('mousR', B.at(-5, 5, 0.1)[0], 'spud'); m.bone('mousL2', B.at(42, -4, 0.2)[0], 'mousL'); m.bone('mousR2', B.at(-42, -4, 0.2)[0], 'mousR')
    m.bone('browL', B.at(24, 45)[0], 'spud'); m.bone('browR', B.at(-24, 51)[0], 'spud')
    top, tn = B.at(20, 86); m.bone('butter', top, 'spud')
    SH = {1: V((1.02, 0.02, 2.02)), -1: V((-1.12, 0.0, 2.05))}
    EL = {1: V((1.72, 0.10, 1.42)), -1: V((-1.80, 0.02, 1.42))}
    HA = {1: V((1.52, -0.82, 1.30)), -1: V((-1.72, -0.86, 1.52))}
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + nm, SH[sx], 'body'); m.bone('fore' + nm, EL[sx], 'arm' + nm); m.bone('hand' + nm, HA[sx], 'fore' + nm)
        m.bone('leg' + nm, (sx * 0.54, 0.06, 0.84), 'root'); m.bone('foot' + nm, (sx * 0.66, 0.00, 0.24), 'leg' + nm)
    m.bones['legL'] = (m.bones['legL'][0], 'root')
    m.bone('monocle', B.at(-22, 31, 0.12)[0], 'spud'); m.bone('masher', HA[-1] + V((-0.02, -0.18, 0)), 'handR')

    # ---- the potato: lumps, wrinkles, sockets
    def flesh(p):
        """Ochre on the crown, russet round the middle, red-brown where he goes into the ground; green where the light got at him."""
        c = mix(C('#a87440'), C('#c9a05a'), smooth(1.9, 3.1, p.z + 0.25 * nz(p, 1.3, 40)))
        c = mix(c, C('#8c5c3b'), smooth(1.8, 0.9, p.z + 0.3 * nz(p, 1.1, 66)))
        c = mix(c, C('#7d4c2a'), 0.45 * smooth(0.15, 0.6, nz(p, 1.7, 12)))
        return mix(c, C('#7f8a34'), 0.70 * smooth(0.22, 0.60, nz(p, 0.8, 88) + 0.35 * (p.z - 2.5)))
    body = [m.ell(q, r, SK, 'spud', rot=rot, sub=3, mat='spud') for q, r, rot in parts]
    BUMPS = ((96, 34, 0.34, -0.1), (150, 10, 0.42, -0.14), (-128, 30, 0.40, -0.12), (62, 8, 0.26, -0.08), (-150, -10, 0.4, -0.12), (40, 58, 0.26, -0.06), (184, 44, 0.32, -0.08), (54, -8, 0.30, -0.06), (-54, -8, 0.30, -0.06))
    F = Lump(B.c, parts + [(B.at(az, el, o)[0], (r, r, r), None) for az, el, r, o in BUMPS])                        # the body with its bumps on: what the foil lies on
    for (az, el, r, o) in BUMPS:
        body.append(m.ell(B.at(az, el, o)[0], r, SK, 'spud', mat='spud'))
    for az, el, r, o in ((31, -46, 0.40, -0.13), (24, -66, 0.30, -0.10), (114, -46, 0.36, -0.14)):      # where he comes out through the foil
        body.append(m.ell(B.at(az, el, o)[0], r, SK, 'spud', mat='spud'))
    n0, nn = B.at(0, 12, 0.02)
    # every eye: (az, el, radius, how far open, look offset x, z)
    MAIN = [('eR', -22, 31, 0.32, 0.95), ('eL', 23, 29, 0.25, 0.70)]
    SMALL = [(3, 53, .17, .85), (-52, 40, .16, .75),                                                                     # four big ones in front, the rest small; none below them, so the face can breathe
             (38, 50, .10, .9), (51, 33, .11, .7), (-42, 58, .08, .6), (50, 15, .07, .9), (62, 58, .09, .6), (17, 63, .06, 1), (-68, 24, .07, .9), (69, 30, .06, 1), (-7, 66, .06, 1),
             (82, 16, .10, .8), (88, 42, .15, .6), (-86, 30, .15, .8), (-88, 60, .10, .8), (108, 62, .09, .7),
             (178, 33, .22, 1), (150, 50, .14, .7), (-152, 49, .13, .8), (128, 40, .10, .9), (-128, 42, .12, .8), (-176, 60, .10, .7)]      # and this many behind, looking over his collar: nobody creeps up on him
    EY = []
    for nm, az, el, r, op in MAIN:
        p, n = B.at(az, el, -0.06); EY.append((nm, p, n, r, op, az, el))
    for i, (az, el, r, op) in enumerate(SMALL):
        p, n = B.at(az, el, -0.25 * r); EY.append(('e%02d' % i, p, n, r, op, az, el))
    for nm, p, n, r, op, az, el in EY:
        m.bone(nm, p, 'spud')
        body.append(m.ell(p - n * r * 0.55, r * 1.62, SK, 'spud', mat='spud'))         # the swelling an eye sits in
    m.shade(body, flesh)

    MA = 27; mu = lambda s: -8 - 5 * s * s; ml = lambda s: -21 + 6 * s * s
    mouthc = [(B.at(MA * s, (mu(s) + ml(s)) / 2)[0], 0.20 * (1 - 0.35 * abs(s))) for s in (-0.8, -0.4, 0, 0.4, 0.8)]

    def carve(p, n):
        d = 0.030 * nz(p, 2.2, 3) + 0.014 * nz(p, 5.5, 8)
        d -= 0.020 * smooth(0.35, 1.0, abs(math.sin(p.z * 17 + 2.6 * nz(p, 1.1) + 1.5 * p.x))) * smooth(-0.3, 0.4, nz(p, 0.9, 55))      # folds of age
        for nm, e, en, r, *_ in EY:
            q = (p - e - en * r * 0.5).length
            if q < r * 2.6:
                d -= 0.62 * r * (1 - smooth(r * 0.75, r * 1.28, q)); d += 0.10 * r * smooth(r * 1.2, r * 1.5, q) * (1 - smooth(r * 1.5, r * 2.3, q))
                d += 0.05 * r * math.sin(q / r * 13) * smooth(r * 1.4, r * 1.6, q) * (1 - smooth(r * 1.9, r * 2.5, q))                        # rings round a socket
        for c, r in mouthc:
            d -= 0.17 * (1 - smooth(r * 0.45, r * 1.05, (p - c).length))
        return d
    m.disp('a', carve); m.voxel = {'a': 0.034, 'arm': 0.034, 'butter': 0.03, 'mash': 0.022}
    for c, r in mouthc:
        m.paint(c, r * 1.05, (MOUTH, 'a'), 1.0, hard=0.7)
    for nm, e, en, r, *_ in EY:
        m.paint(e, r * 1.95, (SOCK, 'a'), 0.94, hard=0.62)
    p, n = B.at(74, -6, 0.0); m.paint(p, (0.34, 0.34, 0.42), (PEEL, 'a'), 1.0, hard=0.8)                                                      # where a peeler once got him
    p, n = B.at(-70, 52, 0.0); m.paint(p, (0.26, 0.26, 0.24), (PEEL, 'a'), 1.0, hard=0.8)
    m.share['a'] = 2250
    # ---- the eyes
    for nm, p, n, r, op, az, el in EY:
        big = r > 0.2; look = (n + V((0, -0.35 if abs(az) < 100 else 0, 0.10))).normalized(); w = mix(WHT, C('#efe3b4'), 0.35 * ((int(az * 7) % 3) / 2))
        peeper(m, p, look, r, nm, IRIS, w, VEIN, pupil=0.30 if big else 0.46, ring=0.50 if big else 0.62, n=16 if r > 0.25 else 12 if big else 9 if r > 0.13 else 7)
        m.shade(hood(m, p, look, r, SK, 'spud', open_=op, tilt=0.25 * math.sin(az), n=12 if big else 8 if r > 0.13 else 6), lambda q: mix(SK, SKD, 0.35))
        # the lid is always there, a little smaller than the eyeball: shut the eye (shrink the ball) and what is left is a closed lid
        lid = m.lathe([(0.91 * r * math.sin(rad(x)), 0.91 * r * math.cos(rad(x))) for x in (112, 72, 34)] + [(0, 0.91 * r)], SK, 'spud', base=p, axis=look, n=14 if big else 8 if r > 0.13 else 6, thr=180, mat='spud')
        lu = V((0, 0, 1)); lu = (lu - look * lu.dot(look)).normalized(); ls = look.cross(lu); m.shade(lid, lambda q, p=p, lu=lu, r=r: mix(mix(SK, SKL, 0.45 * smooth(-0.2, 0.7, (q - p).dot(lu) / r)), SOCK, 0.7 * smooth(-0.25, -0.8, (q - p).dot(lu) / r)))
        if r > 0.14:
            tag(m.rope([p + (look * math.cos(rad(x)) + ls * math.sin(rad(x)) - lu * (0.32 - 0.20 * (x / 62) ** 2)).normalized() * 0.925 * r for x in (-62, -30, 0, 30, 62)], [0.01 * r, 0.05 * r, 0.06 * r, 0.05 * r, 0.01 * r], SOCK, w='spud', mat='spud', n=4, sub=1), 5)
        if big:
            m.ball(p + look * r * 0.92 + V((r * 0.32, 0, r * 0.38)), r * 0.13, (1, 1, 1), nm, mat='gloss', sub=1)
    # brows: bristling root hairs
    for sx, nm, az0, el0 in ((1, 'browL', 24, 44), (-1, 'browR', -24, 51)):
        for k in range(5):
            f = k / 4; a0, _ = B.at(sx * (9 + 7 * k), el0 - 3 + 5 * math.sin(f * 3), 0.05); d = (V((sx * (0.25 + 0.8 * f), -0.55, 0.5 - 0.15 * f))).normalized()
            m.rope([a0, a0 + d * 0.14, a0 + d * 0.30 + V((sx * 0.05, 0, -0.06 + 0.05 * k))], [0.062, 0.05, 0.008], mix(ROOTL, ROOT, 0.25 * k), w=nm, mat='bark', n=5, sub=2)
    # ---- mouth: a grumbling lip and what teeth are left
    jw = [m.tube([B.at(MA * s, ml(s) - 3, 0.03)[0] for s in (-1.1, -0.6, 0, 0.6, 1.1)], [0.07, 0.115, 0.135, 0.115, 0.07], SK, 'jaw', fuse='jaw', mat='spud'), m.ell(B.at(0, -31, -0.10)[0], (0.42, 0.22, 0.20), SK, 'jaw', fuse='jaw', mat='spud')]
    m.shade(jw, lambda q: mix(flesh(q), SKL, 0.45)); m.share['jaw'] = 520; m.voxel['jaw'] = 0.03
    for s, L, up in ((-0.55, 0.15, 1), (0.42, 0.20, 1), (0.66, 0.11, 1), (-0.2, 0.13, 0), (0.08, 0.10, 0)):
        q, qn = B.at(MA * s, ml(s) + 2 if up else mu(s) + 1, 0.05)
        m.slab(q + V((0, 0, L * 0.3 * (1 if up else -1))), (0.10, 0.07, L), FANG, 'jaw' if up else 'spud', rot=(0, 9 * s, MA * s), bevel=0.02, sub=0, mat='gloss')
    # ---- the moustache
    MC = {sx: chain([(m.bones['mous' + s][0], 'mous' + s), (B.at(sx * 38, -3, 0.2)[0], 'mous' + s), (B.at(sx * 58, 4, 0.36)[0], 'mous' + s + '2')]) for sx, s in ((1, 'L'), (-1, 'R'))}
    for sx, s in ((1, 'L'), (-1, 'R')):
        for k, (dz, r, reach, curl) in enumerate(((0.00, 0.125, 1.0, 1.0), (0.10, 0.095, 0.86, 1.25), (-0.11, 0.095, 0.93, 0.75), (-0.17, 0.065, 0.72, 0.35), (0.04, 0.07, 1.1, 1.5))):
            pts = [B.at(sx * a * reach + sx * 2, e, o)[0] + V((0, 0, dz * z)) for a, e, o, z in ((1, 1, 0.12, 0.4), (15, -1, 0.26, 1), (32, -8, 0.30, 1), (48, -8, 0.34, 0.8))]
            e = pts[-1]; pts += [e + V((sx * 0.22, -0.02, 0.12 * curl)), e + V((sx * 0.30, -0.04, 0.34 * curl)), e + V((sx * 0.16, -0.10, 0.46 * curl)), e + V((sx * 0.05, -0.12, 0.34 * curl))]
            c = (ROOTL, mix(ROOTL, WHT, 0.5), ROOT, ROOT, mix(ROOTL, WHT, 0.3))[k]
            m.shade(fibre(m.rope(pts, [r * 0.7, r * 1.15, r * 1.1, r * 0.85, r * 0.6, r * 0.42, r * 0.26, 0.006], c, w=MC[sx], mat='spud', n=6, sub=2), 6, 10 + 4 * k), lambda q, c=c, e=e: mix(mix(c, ROOT, 0.35 * smooth(0, 0.6, nz(q, 5))), ROOTD, 0.92 * smooth(0.10, 0.44, (q - e).z)))
    # ---- the monocle: brass, cracked right across, on a chain
    e = EY[0]; look = (e[2] + V((0, -0.35, 0.16))).normalized(); mc = e[1] + look * 0.20; MM = basis(look, V((0, 0, 1)).cross(look))
    m.torus(mc, 0.425, 0.055, GOLDC, 'monocle', rot=MM, mat='gold', n=22, m=6)
    for a in (28, 152, 270):
        q = mc + MM @ V((0.43 * math.cos(rad(a)), 0.43 * math.sin(rad(a)), 0)); m.ball(q, 0.072, light(GOLDC, 0.2), 'monocle', mat='gold', sub=1)
    GL = C('#f4fbff'); dome = lambda v: mc + MM @ V((v[0] * 1.2, v[1] * 1.2, 0.17 - 0.95 * (v[0] ** 2 + v[1] ** 2)))      # struck near the rim: the cracks fan out across the glass
    for q in ([(0.21, 0.17), (0.10, 0.13), (0.03, 0.02), (-0.12, -0.02), (-0.33, -0.10)], [(0.21, 0.17), (0.17, 0.02), (0.20, -0.10), (0.13, -0.30)], [(0.21, 0.17), (0.09, 0.21), (-0.02, 0.32)], [(0.03, 0.02), (0.02, -0.12), (-0.09, -0.21), (-0.11, -0.32)],
              [(0.21, 0.17), (0.31, 0.13)], [(0.21, 0.17), (0.25, 0.25)], [(-0.12, -0.02), (-0.18, 0.12), (-0.30, 0.17)]):
        ribbon(m, [dome(v) for v in q], [look] * len(q), [0.009] + [0.008] * (len(q) - 2) + [0.003], 0.006, GL, 'monocle', mat='gloss')
    for k, w in ((0.262, 0.017),):                                                                      # the glint that says glass
        q = [(k * math.cos(rad(a)), k * math.sin(rad(a))) for a in (104, 114, 125, 137, 150, 162, 174)]; ribbon(m, [dome(v) for v in q], [look] * 7, [0.003, w * 0.8, w, w * 1.1, w, w * 0.8, 0.003], 0.006, C('#ffffff'), 'monocle', mat='gloss')
    ce = B.at(-66, -14, 0.10)[0]; c0 = mc + MM @ V((-0.43, -0.10, 0))
    m.chain([c0, c0.lerp(ce, 0.33) + V((-0.16, -0.12, -0.10)), c0.lerp(ce, 0.7) + V((-0.12, -0.10, -0.08)), ce], link=0.045, r=0.014, col=GOLDC, bone='spud')
    for pc in m.pieces:
        if pc['mat'] == 'metal':
            pc['mat'] = 'gold'
    # ---- butter for a wig, melting; pale sprouts where hair would be
    BM = basis(tn, V((1, 0.25, 0))); bt = lambda x, y, z: top + BM @ V((x, y, z))
    bu = [m.box(bt(0, 0, 0.17), (0.86, 0.70, 0.36), BUT, 'butter', rot=BM, bevel=0.07, mat='gloss', fuse='butter'), m.ell(bt(0, 0, 0.0), (0.66, 0.60, 0.11), BUT, 'butter', rot=BM, mat='gloss', fuse='butter')]
    for (az, e0, e1, r) in ((-4, 76, 66, 0.095), (-26, 75, 64, 0.075), (30, 76, 60, 0.085), (75, 74, 48, 0.10), (-80, 78, 62, 0.08), (140, 74, 60, 0.09), (-165, 74, 24, 0.10)):
        q = [B.at(az, 82, 0.03)[0], B.at(az, (e0 + e1) / 2, 0.035)[0], B.at(az, e1, 0.05)[0]]
        bu.append(m.tube(q, [r * 0.8, r * 0.75, r], BUT, 'butter', fuse='butter', mat='gloss')); bu.append(m.ell(q[-1], r * 1.18, BUT, 'butter', fuse='butter', mat='gloss'))
    m.shade(bu, lambda q: mix(BUT, BUTL, smooth(0.1, 0.4, (q - top).dot(tn)))); m.share['butter'] = 620
    for i in range(12):
        az = i * 30 + 11 * math.sin(i * 2.1); b0, bn = B.at(az, 66 + 6 * math.sin(i * 1.7), -0.02); L = 0.46 + 0.22 * math.sin(i * 2.9); o = az_dir(az); bn_ = 'spr%d' % (i % 4)
        if i < 4:
            m.bone(bn_, top, 'spud')
        if abs(((az + 180) % 360) - 180) < 24:
            L *= 0.5
        pts = [b0, b0 + bn * L * 0.4 + o * 0.08, b0 + bn * L * 0.7 + o * 0.30 + V((0, 0, 0.12)), b0 + bn * L * 0.8 + o * 0.42 + V((0, 0, 0.30 * (1 + 0.5 * math.sin(i)))), b0 + bn * L * 0.75 + o * (0.42 + 0.20 * math.sin(i * 2.3)) + V((o.y, -o.x, 0)) * 0.22 * math.cos(i * 1.9) + V((0, 0, 0.46 * (1 + 0.5 * math.sin(i))))]
        tag(m.shade(m.rope(pts, [0.078, 0.056, 0.046, 0.042, 0.036], SPR, w=bn_, mat='spud', n=5, sub=2), lambda q, a=b0, L=L: mix(VIO, SPR, smooth(0.0, 0.35, (q - a).length))), 5)
        for k in (0, 1):                                                                                                # little leaves at the tip
            t = pts[-1]; d = (o * (0.5 - k) + V((o.y, -o.x, 0)) * (0.6 - 1.2 * k) + V((0, 0, 0.6))).normalized()
            tag(m.shade(m.rope([t - d * 0.03, t + d * 0.09, t + d * 0.17], [0.03, 0.05, 0.006], GREEN, w=bn_, mat='spud', n=4, sub=1), lambda q: C('#86b03a')), 5)
        pts2 = [b0 + bn * 0.02, b0 + bn * 0.10 + o * 0.06]; tag(m.rope(pts2 + [pts2[-1] + o * 0.12 + V((0, 0, 0.05))], [0.06, 0.05, 0.01], VIO, w=bn_, mat='spud', n=5, sub=1), 5)

    # ---- the robe of state: kitchen foil. It hugs him, in long pleats that run up from where it is gathered underneath, and has
    # torn in front over the years, where there has come to be more of him than of it
    RIM = lambda az: -37 + 15 * smooth(20, 80, abs(((az + 180) % 360) - 180)) + 9 * smooth(110, 170, abs(((az + 180) % 360) - 180))
    TEAR = (34, 116)

    def silver(lo=0.0, hi=1.0, burn=0.0):
        """How high each bit of the foil stands, 0 the bottom of a fold .. 1 its ridge: js/boss-skins.js makes three tones of it.
        Singed where burn says."""
        def f(u, v, p):
            k = max(0.03, min(1.0, lo + (hi - lo) * smooth(0.0, 1.0, v) + 0.08 * nz(p, 2.1, 9))); c = (k, k, k)
            return mix(c, (k, k * 0.60, k * 0.34), 0.8 * burn * smooth(0.80, 1.0, v) * smooth(0.10, 0.40, nz(p, 2.6, 61)))
        return f

    def pleat(i, k, n):
        """Out on the even columns, in on the odd ones, no two alike."""
        return (0.085 * (0.35 + rnd01(i, k)) if i % 2 == 0 else -0.045 * rnd01(i, k, 2)) if 0 < i < n else 0.05
    for a0, a1, nu, nv, k in ((TEAR[0], TEAR[1], 12, 7, 3), (TEAR[1], 244, 8, 5, 5), (244, TEAR[0] + 360, 20, 7, 11)):       # the middle one is what the cape hangs over
        def cup(u, v, a0=a0, a1=a1, nu=nu, nv=nv, k=k):
            i, j = int(round(u * nu)), int(round(v * nv)); w = 0.0 if i in (0, nu) else 0.75 * (rnd01(i, k, 5) - 0.5) / nu; torn = lambda q: q in TEAR or q - 360 in TEAR
            g0, g1 = ((1.5 + 12 * smooth(0.12, 1.0, v) + (5 * (rnd01(j, k, i) - 0.5) if 0 < j else 0)) if torn(q) else -2.0 for q in (a0, a1))
            az = a0 + g0 + (a1 - a0 - g0 - g1) * (u + w); el = -86 + (RIM(az) + 86) * v ** 0.82 * (1 + (0.05 * (rnd01(i, k, 7) - 0.5) if j == nv else 0))
            return F.at(az, el, 0.035 + pleat(i, k, nu) * smooth(0.0, 0.4, v) * smooth(1.05, 0.80, v) + (0.13 * smooth(0.25, 0.9, v) if (i == 0 and torn(a0)) or (i == nu and torn(a1)) else 0))[0]
        foil(m, cup, nu, nv, (2.3 * (a1 - a0) / 90, 1.5), 'body', lambda u, v, p, nu=nu: silver(0.18, 0.62)(u, v, p) if int(round(u * nu)) % 2 else silver(0.26, 0.76)(u, v, p), thr=110, keep=lambda p, n: n.dot(p - V((0.02, 0.1, 1.7))) > 0 or p.z > 1.50)
    # the flaps it was opened by, turned down in front for a ruff. (azimuth, length, kind, half width, which way it starts and ends up pointing: 90 = up, 0 = out)
    PET = [(7, 0.60, 'd', 21, 48, -100), (-33, 0.78, 'd', 22, 50, -92), (-70, 0.66, 's', 19, 62, -64), (62, 0.74, 'd', 20, 52, -90), (93, 0.60, 's', 15, 66, -50)]
    for i, (az, L, kind, hw, th0, th1) in enumerate(PET):
        nu, nv = 9, 7; base = F.at(az, RIM(az), 0.05)[0]; bn = 'pet%d' % i; m.bone(bn, base, 'body')
        path = [(0.0, 0.0, rad(th0))]
        for k in range(36):
            r_, z_, _ = path[-1]; th = rad(th0 + (th1 - th0) * ((k + 0.5) / 36) ** 1.3 - 150 * smooth(0.84, 1.0, k / 36)); path.append((r_ + math.cos(th) * L / 36, z_ + math.sin(th) * L / 36, th))

        def pet(u, v, az=az, L=L, hw=hw, i=i, nu=nu, nv=nv, path=path):
            ci, j = int(round(u * nu)), int(round(v * nv)); R = lambda k: rnd01(ci, j, i, k) - 0.5; s = u * 2 - 1
            if j == nv:
                v *= 1 + 0.17 * R(4) - 0.16 * s * s
            v = min(1.0, max(0.0, v * 0.93)); a = az + hw * (1.18 - 0.30 * v - 0.28 * v ** 3) * (s + (0.10 * R(5) if 0 < ci < nu else 0)); r_, z_, th = path[int(v * 36)]; o = az_dir(a); n = o * -math.sin(th) + V((0, 0, math.cos(th)))
            f = ((0.050 if ci % 2 else -0.040) * (1.7 * rnd01(ci, i, 8)) + 0.035 * R(1)) * smooth(0, 0.25, v) - 0.05 * s * s * v + 0.05 * math.sin(v * 7 + i) * v
            return F.at(a, RIM(a) - 5 * (1 - smooth(0, 0.2, v)), 0.10 - 0.05 * smooth(0, 0.3, v))[0] + o * r_ + V((0, 0, z_)) + n * f
        foil(m, pet, nu, nv, (2.1 * hw / 57.3 * 1.35, L), bn, lambda u, v, p, nu=nu: silver(0.22, 0.52 if int(round(u * nu)) % 2 else 0.72, 1.0)(u, v, p), thr=110, dim=(0.30, 1.0), skin=lambda p, b=base, n_=bn: (lambda h: {'body': 1 - h, n_: h})(smooth(0.02, 0.28, max(0.0, (p - b).length - 0.40))))
    # the cape: one great sheet off the end of the roll, shoulder to shoulder. Seven deep folds fan out from the two points it is
    # hung by and run down to his knees, every one crushed to an edge; above the shoulders the same folds stand up into a collar with a
    # rolled lip, torn into two points with a dip between them for an eye to look over. Its sides roll back and forth like any cloth's
    NECK, HEM = 2.22, 0.60; CA, CW = 97.0, 166.0; NF = 7; NU = 4 * NF

    def rb(az, z):
        q = Lump((0.02, 0.10, z), []); q.p = F.p
        try:
            return (q.at(az, 0.0)[0] - q.c).length
        except TypeError:                                                   # lower than there is any of him
            return 0.0
    amp = lambda u, t: (0.050 + 0.21 * t ** 0.8) * (0.62 + 0.38 * smooth(0.05, 0.20, abs(u - 0.5)))

    def hang(az, z):
        """How far out the cape hangs at this height, between its folds: off the widest thing above it."""
        t = max(0.0, (NECK - z) / (NECK - HEM)); r = max(rb(az, z + (NECK - z) * k / 6) for k in range(7)) if t > 0 else rb(az, NECK)
        return r + 0.15 + 0.08 * smooth(0, 0.6, t) + 0.34 * t ** 1.5 + 0.11 * math.exp(-((z - NECK) / 0.42) ** 2)          # (and it bows out where it turns from hanging down to standing up: no waist)
    fan = lambda u, t: u + 0.052 * (1 - t) ** 1.3 * math.sin(4 * math.pi * u)                           # up at the neck the folds crowd together at the shoulders

    HORN = ((0.20, 1.24, 0.118), (0.79, 1.52, 0.128))                      # the two points of the collar: where, how high, how wide

    def crest(u):
        pk = lambda c, h, w: h * math.exp(-(abs(u - c) / w) ** 1.25)
        return 2.50 + pk(HORN[0][0], HORN[0][1], HORN[0][2]) + pk(HORN[1][0], HORN[1][1], HORN[1][2]) - 0.12 * smooth(0.12, 0.0, min(u, 1 - u))
    ROWS = [(0, 1.0), (0, 0.955), (0, 0.86), (0, 0.73), (0, 0.60), (0, 0.46), (0, 0.32), (0, 0.17), (1, 0.0), (1, 0.18), (1, 0.38), (1, 0.58), (1, 0.76), (1, 0.88), (1, 0.96), (1, 1.0)]

    def cape(u, v):
        j = int(round(v * (len(ROWS) - 1))); i = int(round(u * NU)); up, t = ROWS[j]; c = V((0.02, 0.10, 0)); R = lambda k: rnd01(i, j, k) - 0.5; ed = smooth(0.13, 0.0, min(u, 1 - u)); sd = 1 if u < 0.5 else -1
        fold = (-1.0, 0.05, 1.0, -0.05)[i % 4] * (0.72 + 0.56 * rnd01(i // 4 if i % 4 else 40 + i, 21)) * (1 - 0.5 * ed); w = 0.0 if i in (0, NU) else 0.55 * R(3) / NU; tb = 1.0 if i in (0, NU) else 0.0          # its very edge is turned back on itself
        if not up:
            uu = fan(u, t) + w * smooth(0.0, 0.3, t); az = CA + CW * uu + sd * ed * 9 * math.sin(math.tau * 0.85 * t); z = NECK + (HEM - NECK) * t + 0.13 * R(7) * smooth(0.6, 0.2, t)
            r = hang(az, z) + amp(u, t) * fold + 0.05 * R(5) * smooth(0, 0.3, t) + ed * 0.13 * math.sin(math.tau * 0.8 * t + 0.5) + tb * (0.15 + 0.05 * math.sin(t * 9)); az += sd * tb * 6
            if t > 0.9:
                z += 0.10 * R(6) - 0.05 * fold; r += 0.04 if t == 1 else 0
            return c + az_dir(az) * r + V((0, 0, z))
        s = min(t, 0.90) / 0.90; uu = fan(u, 0.55 * s) + 0.6 * w; az = CA + CW * uu; H = crest(uu) + (0.12 * R(2) if t > 0.5 else 0); z = NECK + (H - NECK) * s + ((0.20 if t == 0 else 0.13) * R(7) if t < 0.5 else 0); h = max(0.0, NECK + (H - NECK) * s - NECK); lip = max(0.0, (t - 0.76) / 0.24)
        r = hang(az, NECK) + 0.04 * smooth(0, 0.35, h) + 0.17 * h * h + (0.105 - 0.045 * smooth(0, 0.4, s)) * fold * (1 - 0.3 * s) + 0.03 * R(5) * s + tb * 0.13; az += sd * tb * 6
        # each point is a leaf and not a board: one deep crease from its tip to the shoulder, the edge that faces front rolled over
        # outward like a lapel, and the tip curling away from his head and down
        c0, tall, wide = HORN[0 if sd > 0 else 1]; d = (uu - c0) / wide; m_ = math.exp(-(d / 1.35) ** 4); up_ = smooth(0.0, 0.45, h); front = max(0.0, -sd * d)
        r += (-0.17 * math.exp(-(d / 0.30) ** 2) * smooth(0.18, 0.70, h) * (1 - 0.6 * smooth(0.9, 1.5, h)) + 0.17 * smooth(0.25, 0.9, front) * up_ + 0.07 * smooth(0.3, 0.8, sd * d) * up_) * m_
        az += sd * 17 * smooth(0.45, 1.4, front) * up_ * m_
        k = max(0.0, h - 0.62) * m_; r += 0.30 * k ** 1.5; z -= 0.17 * k ** 2.0                      # (h is how high it stands: only the points get that far)
        return c + az_dir(az) * (r + 0.23 * lip ** 1.2) + V((0, 0, z - 0.26 * max(0.0, lip - 0.35) ** 1.3)) + V((-sd, 0, 0)) * -0.13 * h * h
    CAZ = [CA + CW * k for k in (0.17, 0.5, 0.83)]; CZ = (NECK, 1.72, 1.18)
    for i, a in enumerate(CAZ):
        o = az_dir(a); at_ = lambda z, r: V((0.02, 0.10, z)) + o * r
        m.bone('cs%d' % i, at_(NECK, hang(a, NECK)), 'spud'); m.bone('cd%d' % i, at_(CZ[1], hang(a, CZ[1])), 'cs%d' % i); m.bone('ce%d' % i, at_(CZ[2], hang(a, CZ[2])), 'cd%d' % i)
        m.bone('cc%d' % i, at_(NECK, hang(a, NECK)), 'spud'); m.bone('ct%d' % i, at_(2.95, hang(a, NECK) + 0.15), 'cc%d' % i)

    def cskin(p):
        """It hangs on the potato, not on what carries him: however he swells or bows, it goes along. At the neck it belongs half to
        what stands up and half to what hangs down, and that changes over four rows: no row of it is a hinge."""
        a = math.degrees(math.atan2(p.x - 0.02, -(p.y - 0.10))) % 360; k = max(0.0, min(2.0, (a - CAZ[0]) / (CAZ[1] - CAZ[0]))); i = min(1, int(k)); k = smooth(0.1, 0.9, k - i); w = {}
        h = p.z - NECK; g = abs(h)
        if h > 0:
            q, q2 = 0.5 + 0.5 * smooth(0.0, 0.75, g), smooth(0.40, 1.15, g); L = (('cc', q * (1 - q2)), ('cs', 1 - q), ('ct', q * q2))
        else:
            q, q2, q3 = 0.5 + 0.5 * smooth(0.0, 0.50, g), smooth(0.22, 0.90, g), smooth(0.70, 1.42, g); L = (('cs', q * (1 - q2)), ('cc', 1 - q), ('cd', q * q2 * (1 - q3)), ('ce', q * q3))
        for n_, x in ((i, 1 - k), (i + 1, k)):
            for b, y in L:
                w['%s%d' % (b, n_)] = x * y
        top_ = sorted(w.items(), key=lambda q_: -q_[1])[:4]; w = {b: x / sum(q_[1] for q_ in top_) for b, x in top_}
        return {b_: x for b_, x in w.items() if x > 0.01}

    def cpaint(u, v, p):
        up, t = ROWS[int(round(v * (len(ROWS) - 1)))]; f = (0.0, 0.50, 1.0, 0.44)[int(round(u * NU)) % 4]
        k = 0.45 + 0.62 * (f - 0.5) * (0.65 + 0.35 * t) if not up else 0.45 + 0.44 * (f - 0.5) * (1 - 0.25 * t) + 0.17 * smooth(0.0, 0.5, t) + 0.14 * (rnd01(int(round(u * NU)), int(round(t * 20)), 63) - 0.5) * smooth(0, 0.2, t); k = 1.0 if t == 1 else min(k, 0.80)
        return silver(k, k, 0.35 if up else 0.0)(u, v if up else 0.0, p)
    foil(m, cape, NU, len(ROWS) - 1, (3.6, 3.1), 'body', cpaint, skin=cskin, thr=100, thick=0.026, dim=(1.0, 0.42), run=lambda u, v: (lambda q: (NECK - HEM) * q[1] if not q[0] else -(crest(u) - NECK) * q[1] * 1.12)(ROWS[int(round(v * (len(ROWS) - 1)))]))
    # the sticker he has never been told about
    SA = 180; so = lambda x, y, o: (lambda a, z: V((0.02, 0.10, z)) + az_dir(a) * (hang(a, z) + 0.6 * amp((a - CA) / CW, (NECK - z) / (NECK - HEM)) + 0.045 + o))(SA + math.degrees(x / 1.50), 1.50 + y)
    edge = lambda k, f: so((0.27 if k % 2 else 0.33) * 1.42 * f * math.cos(math.tau * k / 24), (0.27 if k % 2 else 0.33) * 0.96 * f * math.sin(math.tau * k / 24), 0.012)
    st = [so(0, 0, 0.012)] + [edge(k, 0.55) for k in range(24)] + [edge(k, 1.0) for k in range(24)]
    bm = bmesh.new(); vs = [bm.verts.new(p) for p in st]
    for k in range(24):
        q = (k + 1) % 24; bm.faces.new((vs[0], vs[1 + q], vs[1 + k])); bm.faces.new((vs[1 + k], vs[1 + q], vs[25 + q], vs[25 + k]))
    outw = az_dir(SA); bm.normal_update()
    if sum((f.normal.dot(outw) for f in bm.faces)) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    m.pieces.append(dict(v=[v.co.copy() for v in bm.verts], f=[[v.index for v in f.verts] for f in bm.faces], col=C('#ff7a1a'), bone='body', mat='gloss', fuse=None, thr=60, tint=0.0)); bm.free(); m.skin(m.pieces[-1], cskin)
    for t, y, h, c in (('REDUCED', 0.10, 0.098, C('#fffbe8')), ('2 for 1', -0.085, 0.15, C('#fff04a'))):
        pc = m.text(t, (0, y, 0), Matrix.Identity(3), h, c, 'body', mat='gloss', font_w=2.0)
        pc['v'] = [so(v.x, v.y, 0.036) for v in pc['v']]; m.skin(pc, cskin)

    # ---- arms: potato root, dark and earthy, knotted at the joints; potatoes for fists
    ridges = lambda p, n: 0.030 * nz(p, 3.0, 21) + 0.014 * nz(p, 7, 5) - 0.018 * smooth(0.55, 1.0, abs(math.sin(9 * (p.z + 0.6 * p.y + 0.5 * abs(p.x)) + 2 * nz(p, 1.6, 4)))) - 0.034 * smooth(0.62, 0.98, abs(math.sin(23 * p.z + 9 * math.hypot(abs(p.x) - 0.66, p.y) + 2 * nz(p, 2.0, 14)))) * smooth(0.95, 0.7, p.z) * smooth(0.02, 0.10, p.z)
    m.disp('arm', ridges)
    limb = lambda p: mix(mix(mix(LIMB, LIMBL, 0.7 * smooth(0.0, 0.6, nz(p, 2.4, 17))), LIMBD, 0.6 * smooth(0.05, 0.6, nz(p, 3.3, 33))), SOIL, 0.9 * smooth(0.42, 0.05, p.z + 0.12 * nz(p, 4, 9)))
    fist = lambda p: mix(flesh(p), LIMB, 0.45)

    def knob(p, d, r, bone, sprout=0):
        """A nodule, and sometimes the shoot that has started out of it."""
        p, d = V(p), V(d).normalized(); m.shade(m.ball(p, (r, r, r * 0.8), LIMBL, bone, mat='spud', rot=_align(d), sub=1), lambda q: mix(LIMBL, limb(q), 0.4))
        if sprout:
            e = p + d * r * 0.6; tag(m.shade(m.rope([e, e + d * sprout * 0.5, e + d * sprout * 0.8 + V((0, 0, sprout * 0.35))], [r * 0.45, r * 0.34, r * 0.10], SPR, w=bone, mat='spud', n=5, sub=2), lambda q, e=e: mix(VIO, SPR, smooth(0, 0.6 * sprout, (q - e).length))), 5)
    for sx, s in ((1, 'L'), (-1, 'R')):
        sh, el, ha = SH[sx], EL[sx], HA[sx]
        core = [sh + V((-sx * 0.2, 0, 0)), sh.lerp(el, 0.5) + V((sx * 0.10, 0, 0.12)), el, el.lerp(ha, 0.5) + V((sx * 0.05, 0, -0.02)), ha + V((0, 0.16, 0))]
        m.shade(m.tube(core, [0.24, 0.17, 0.21, 0.165, 0.13], LIMB, bones=['arm' + s, 'arm' + s, 'fore' + s, 'fore' + s], fuse='arm', mat='spud'), limb)
        m.shade(m.ell(sh + V((sx * 0.02, 0, 0.02)), (0.33, 0.34, 0.31), SK, 'arm' + s, fuse='arm', mat='spud'), fist); m.shade(m.ell(el, (0.24, 0.24, 0.23), LIMB, 'fore' + s, fuse='arm', mat='spud'), limb)
        knob(sh.lerp(el, 0.45) + V((sx * 0.20, -0.10, 0.20)), (sx * 0.5, -0.5, 1), 0.075, 'arm' + s, 0.24); knob(el + V((sx * 0.20, 0.08, 0.06)), (sx, 0.3, 0.3), 0.085, 'fore' + s)
        ca = el.lerp(ha, 0.30) + V((sx * 0.03, 0, -0.01)); cd = (ha - el).normalized(); CB = basis(cd, (0, 0, 1))                      # the cuff: the end of the roll, folded over twice

        dn_ = CB.transposed() @ V((0, 0.3, -1)); dn_ = math.atan2(dn_.y, dn_.x)                                                                  # (it closes on the underside)

        def cuff(u, v, ca=ca, cd=cd, CB=CB, sx=sx, dn_=dn_):
            i, j = int(round(u * 15)), int(round(v * 4)); a = dn_ + math.tau * u * 1.04; r = (0.215, 0.235, 0.25, 0.305, 0.35)[j] * (1 + (0.12 if i % 2 else -0.10) * (0.5 + rnd01(i, 31 + sx)) * smooth(0, 0.6, v) + 0.03 * u); q = CB @ V((math.cos(a) * r, math.sin(a) * r, 0))
            return ca + q + cd * (0.34 * v * (1 + (0.35 * (rnd01(i, 57 + sx) - 0.5) if j == 4 else 0)))
        foil(m, cuff, 15, 4, (1.5, 0.42), 'fore' + s, silver(0.45, 1.05))
    # right hand: three thick fingers and a thumb wrapped round the sceptre, with daylight between them; left: one raised to make a point
    rh = HA[-1]; g = rh + V((-0.02, -0.18, 0)); tilt = Euler((rad(4), rad(-7), 0), 'XYZ').to_matrix(); S = lambda x, y, z: g + tilt @ V((x, y, z)); fr = lambda a, z, r: S(r * math.cos(rad(a)), r * math.sin(rad(a)), z)
    m.shade(m.ell(rh + V((-0.01, 0.10, 0.0)), (0.21, 0.17, 0.27), SK, 'handR', fuse='arm', mat='spud'), fist)

    def finger(pts, rr, b, kn=(0.40, 0.70), hair=2, up=(0, 0, 1)):
        """A root that has learned to be a finger: knuckles, creases either side of them, a tip that goes on into a thread, a few root hairs."""
        pc = m.rope(pts, rr, LIMBL, w=b, mat='spud', n=7, sub=4 if b == 'handL' else 3); n = 7; k = (len(pc['v']) - 2) // n; cs = []; ctr = [sum((pc['v'][i * n + j] for j in range(n)), Vector()) / n for i in range(k)]
        L = [0.0]
        for i in range(1, k):
            L.append(L[-1] + (ctr[i] - ctr[i - 1]).length)
        for i in range(k):
            s = L[i] / L[-1]; g_ = 1 + sum(0.26 * math.exp(-((s - q) / 0.050) ** 2) - 0.17 * (math.exp(-((s - q - 0.10) / 0.032) ** 2) + math.exp(-((s - q + 0.10) / 0.032) ** 2)) for q in kn)
            cr_ = max(math.exp(-((s - q - d) / 0.034) ** 2) for q in kn for d in (0.10, -0.10)); hi = max(math.exp(-((s - q) / 0.05) ** 2) for q in kn)
            for j in range(n):
                p = pc['v'][i * n + j]; pc['v'][i * n + j] = ctr[i] + (p - ctr[i]) * g_ * (1 + 0.05 * math.sin(i * 1.9 + j * 2.3)); c = mix(mix(LIMBL, limb(p), 0.5), SKL, 0.42 * hi); c = mix(c, LIMBD, 0.85 * cr_); cs.append(mix(c, mix(SPR, VIO, 0.35), 0.75 * smooth(0.86, 1.0, s)))
        pc['vc'] = cs + [mix(LIMBL, LIMBD, 0.5)] * (len(pc['v']) - len(cs)); tag(pc, 2)                      # (2: finer skin, softly netted)
        for h in range(hair if b == 'handL' else 0):
            i = int(k * (0.30 + 0.33 * h)); d = (pc['v'][i * n + (3 * h + 1) % n] - ctr[i]).normalized(); o_ = ctr[i] + d * rr[1] * 0.9; t_ = (ctr[min(k - 1, i + 1)] - ctr[i]).normalized()
            m.rope([o_, o_ + d * 0.07 + t_ * 0.03, o_ + d * 0.10 + t_ * 0.10], [0.012, 0.008, 0.002], ROOTL, w=b, mat='bark', n=3, sub=1)
    for j, z in enumerate((0.19, -0.02, -0.23)):
        finger([fr(130, z * 0.8, 0.25), fr(172, z, 0.225), fr(222, z - 0.015, 0.18), fr(268, z - 0.02, 0.175), fr(315, z, 0.165), fr(358, z + 0.03, 0.15)], [0.085, 0.100, 0.080, 0.086, 0.060, 0.012], 'handR', kn=(0.30, 0.63), hair=1)
    finger([fr(62, 0.10, 0.27), fr(15, 0.22, 0.26), fr(-35, 0.34, 0.20), fr(-90, 0.385, 0.18), fr(-130, 0.38, 0.17)], [0.10, 0.100, 0.082, 0.078, 0.014], 'handR', kn=(0.42,), hair=1)
    lh = HA[1]; m.shade(m.ell(lh, (0.25, 0.27, 0.20), SK, 'handL', fuse='arm', mat='spud'), fist)
    for (x, z, L, up) in ((-0.17, 0.05, 0.42, -0.25), (0.00, 0.10, 0.68, 0.75), (0.18, 0.02, 0.42, -0.20)):
        d = V((x * 1.1, -1, up)).normalized(); a = lh + V((x, -0.14, z)); finger([a - d * 0.08, a + d * L * 0.35 + V((0, 0, 0.04)), a + d * L * 0.68 + V((0, 0, 0.03 if up > 0.3 else -0.01)), a + d * L + V((0.02, 0, 0.05 if up > 0.3 else -0.15))], [0.098, 0.088, 0.078, 0.012], 'handL')
    finger([lh + V((-0.16, 0.02, 0.0)), lh + V((-0.33, -0.08, 0.05)), lh + V((-0.40, -0.24, 0.12)), lh + V((-0.36, -0.40, 0.17))], [0.10, 0.09, 0.080, 0.014], 'handL', kn=(0.52,), hair=1)
    m.share['arm'] = 1220
    # ---- legs: two stout taproots on great splayed toes, each of them a tuber of its own, still wearing the field
    NAIL = C('#d8c08a'); toe = lambda p: mix(limb(p), mix(LIMBL, SKL, 0.35), 0.75 * smooth(0.16, 0.36, p.z + 0.05 * nz(p, 5, 2)))
    m.disp('foot', lambda p, n: 0.5 * ridges(p, n) * smooth(0.10, 0.35, p.z) + 0.016 * nz(p, 6, 13)); m.voxel['foot'] = 0.030; m.share['foot'] = 1760
    for sx, s in ((1, 'L'), (-1, 'R')):
        hip, ft = m.bones['leg' + s][0], m.bones['foot' + s][0]
        m.shade(m.tube([hip + V((-sx * 0.10, 0, 0.12)), hip.lerp(ft, 0.45) + V((sx * 0.05, -0.05, 0)), ft + V((0, 0.02, 0.02))], [0.37, 0.33, 0.31], LIMB, bones=['leg' + s, 'leg' + s], fuse='foot', mat='spud'), limb)
        m.shade(m.ell(hip.lerp(ft, 0.40) + V((sx * 0.03, -0.18, 0.02)), (0.21, 0.17, 0.17), LIMBL, 'leg' + s, fuse='foot', mat='spud'), limb)                  # a knee, of sorts
        for k, az in enumerate((-46, -4, 40, 118, 205)):
            d = az_dir(az * sx if k < 3 else az); fr3 = k < 3; L_ = (0.62, 0.70, 0.64)[k] if fr3 else 0.40; tr = (0.150, 0.172, 0.150)[k] if fr3 else 0.12
            kn_ = ft + d * L_ * 0.52 + V((0, 0, 0.015)); tp = ft + d * L_ + V((sx * 0.03, 0, tr * 0.80 - ft.z))
            m.shade([m.tube([ft, kn_, tp], [0.25, 0.150 if fr3 else 0.13, tr * 0.70], LIMB, bone='foot' + s, fuse='foot', mat='spud'), m.ell(kn_, (0.165 if fr3 else 0.13,) * 3, LIMB, 'foot' + s, fuse='foot', mat='spud'),
                     m.ell(tp, (tr, tr * 1.18, tr * 0.82), LIMB, 'foot' + s, rot=basis(V((0, 0, 1)), d), fuse='foot', mat='spud')], toe)
            if fr3:                                                                                      # a nail like a chip of horn; the big ones have split
                NB = Matrix((V((0, 0, 1)).cross(-d), -d, V((0, 0, 1)))).transposed() @ Matrix.Rotation(rad(24), 3, 'X'); w_ = tr * 0.60
                for h in ((-0.52, 0.46), (0.50, 0.50)) if k == 1 else ((0.0, 0.92),):
                    m.shade(tag(m.ell(tp + d * tr * 0.86 + V((0, 0, tr * 0.36)) + NB @ V((h[0] * w_, 0.012 * h[0], 0)), (w_ * h[1], tr * 0.52, tr * 0.20), NAIL, 'foot' + s, rot=NB, fuse=None, mat='spud', sub=1), 5), lambda q, tp=tp, d=d, tr=tr: mix(C('#8a5a34'), NAIL, smooth(0.70, 1.15, (q - tp).dot(d) / tr)))
        knob(ft + V((sx * 0.24, -0.20, 0.24)), (sx, -0.8, 0.4), 0.08, 'leg' + s, 0.17)
        for k in range(3):                                                                            # what still hangs off the heel
            d = az_dir(150 + 40 * k); m.rope([ft + d * 0.20 + V((0, 0, 0.10)), ft + d * 0.40 + V((0, 0, 0.02)), ft + d * 0.52 + V((0, 0, -0.17))], [0.028, 0.018, 0.004], ROOT, w='foot' + s, mat='bark', n=4, sub=2)
    # ---- the sceptre: a masher, used
    ax = S(0, 0, 1) - S(0, 0, 0); GRIME = C('#cdb377')
    m.lathe([(0, -0.62), (0.085, -0.60), (0.115, -0.52), (0.085, -0.42), (0.072, -0.2), (0.075, 0.2), (0.095, 0.42), (0.075, 0.52), (0.06, 0.55)], WOODR, 'masher', base=g, axis=ax, n=10, thr=60, mat='bark')
    m.lathe([(0.066, 0.50), (0.12, 0.53), (0.13, 0.60), (0.10, 0.64), (0.115, 0.72), (0.09, 0.76), (0, 0.78)], GOLDC, 'masher', base=g, axis=ax, n=12, thr=45, mat='gold')
    for k in range(7):                                                                          # a little crown where the head meets the handle, and his one ruby
        a = 360 * k / 7 + 12; p0 = S(0.115 * math.cos(rad(a)), 0.115 * math.sin(rad(a)), 0.70); m.cone(p0, S(0.20 * math.cos(rad(a)), 0.20 * math.sin(rad(a)), 0.90), 0.048, 0.0, GOLDC, 'masher', n=5, mat='gold')
    m.ell(S(0, -0.135, 0.585), (0.055, 0.035, 0.055), C('#d3142c'), 'masher', fuse=None, mat='gloss', sub=1)
    HZ = 1.60; HW, HD = 0.60, 0.46; TP = rad(46)                                                # the plate is canted toward whoever he is looking at, so they can see what it is
    Q = lambda x, y, z=0.0: S(x, y * math.cos(TP) - z * math.sin(TP), HZ + y * math.sin(TP) + z * math.cos(TP))

    def steel(p):
        """Old plate: worn bright along whatever faces out, dull and grimy in the crooks; js/boss-skins.js puts the scratches in."""
        q = p - Q(0, 0); y = abs(q.dot((Q(0, 1) - Q(0, 0)).normalized())) / HD; c = mix(C('#767b82'), C('#c3c8cd'), smooth(0.35, 1.0, y) if abs(q.dot(PN)) < 0.12 else smooth(0.35, -0.2, nz(p, 5, 3)))
        return mix(c, GRIME, 0.75 * smooth(0.15, 0.50, nz(p, 4.0, 21) + 0.5 * smooth(0.95, 0.72, (p - g).dot(ax))))
    PN = Q(0, 0, 1) - Q(0, 0, 0)
    for sx in (1, -1):
        tag(m.shade(m.rope([S(0, 0, 0.70), S(sx * 0.06, 0, 0.92), S(sx * 0.30, 0, 1.10), S(sx * HW * 0.98, 0, 1.30), Q(sx * HW, 0)], [0.084, 0.078, 0.070, 0.070, 0.082], STEELC, w='masher', mat='foil', n=8, sub=3), steel), -9)
    zz = []; NW = 6; TR = HW / NW                                                               # one bar bent back and forth, the turns true half circles
    for i in range(NW + 1):
        x = HW - 2 * HW * i / NW; s_ = 1 if i % 2 == 0 else -1; e = HD - TR
        zz += [Q(x, 0)] if i == 0 else [Q(x, -s_ * e)]
        zz += [Q(x, s_ * e * 0.35)] if 0 < i < NW else []
        zz += [Q(x, s_ * e)] + [Q(x - TR + TR * math.cos(rad(a)), s_ * (e + TR * math.sin(rad(a)))) for a in (50, 90, 130)] if i < NW else [Q(x, 0)]
    wire = m.rope(zz, 0.087, STEELC, w='masher', mat='foil', n=8, sub=1)
    for i, v in enumerate(wire['v']):                                                            # pressed flat, with a round edge to catch the light
        h = (v - Q(0, 0)).dot(PN); wire['v'][i] = v - PN * h * 0.42
    tag(m.shade(wire, steel), -9)
    # what he last used it on: one soft smear across the bars, gone over the edge in long drips
    ms = [m.ell(Q(x, y, z), (a, b_, c_), MASH, 'masher', rot=tilt @ Matrix.Rotation(TP, 3, 'X'), fuse='mash', mat='gloss') for x, y, z, a, b_, c_ in ((-0.24, 0.20, 0.07, 0.30, 0.22, 0.10), (0.06, 0.27, 0.09, 0.30, 0.18, 0.12), (0.30, 0.20, 0.05, 0.20, 0.18, 0.08), (-0.38, 0.0, 0.04, 0.14, 0.22, 0.07), (0.02, 0.10, 0.05, 0.34, 0.16, 0.07))]
    for x, y, L, r in ((-0.36, -0.10, 0.36, 0.075), (-0.13, -0.02, 0.25, 0.06), (0.10, 0.0, 0.46, 0.07), (0.33, 0.06, 0.22, 0.055)):
        q = Q(x, y, 0.05); ms += [m.tube([Q(x, y + 0.14, 0.06), q, q + V((0, -0.02, -L * 0.55)), q + V((0, -0.02, -L))], [r * 1.5, r * 1.25, r * 0.52, r * 0.62], MASH, 'masher', fuse='mash', mat='gloss'), m.ell(q + V((0, -0.02, -L - 0.02)), (r * 0.86, r * 0.86, r * 1.2), MASH, 'masher', fuse='mash', mat='gloss')]
    for x, y, a, b_ in ((-0.22, 0.14, 0.25, 0.22), (0.20, 0.22, 0.27, 0.17), (0.02, -0.12, 0.18, 0.22), (0.34, 0.0, 0.14, 0.18), (-0.02, 0.10, 0.30, 0.18)):                # pushed through to the other side, which is the one on top when it comes down
        ms.append(m.ell(Q(x, y, -0.035), (a, b_, 0.075), MASH, 'masher', rot=tilt @ Matrix.Rotation(TP, 3, 'X'), fuse='mash', mat='gloss'))
    m.disp('mash', lambda p, n: 0.030 * nz(p, 7, 4))
    m.shade(ms, lambda q: mix(mix(C('#e2cb92'), C('#fffbea'), smooth(0.02, 0.15, abs((q - Q(0, 0)).dot(PN)))), C('#cdb074'), 0.30 * smooth(0, 0.6, nz(q, 6))))
    m.box(Q(-0.16, 0.24, 0.175), (0.19, 0.16, 0.08), BUTL, 'masher', rot=tilt @ Euler((TP + 0.12, -0.1, 0.5)).to_matrix(), bevel=0.025, mat='gloss'); m.share['mash'] = 800
    for a, z in ((200, 0.84), (320, 0.90), (70, 0.80)):                                         # and what never came off in the wash
        m.shade(m.ell(S(0.07 * math.cos(rad(a)), 0.07 * math.sin(rad(a)), z), (0.05, 0.045, 0.07), MASH, 'masher', fuse=None, mat='gloss', sub=1), lambda q: GRIME)

    # what flies out from under it when it lands (folded away inside him until then): a ring of mash thrown up, and lumps that keep going
    light_ = lambda c: (1.9 * c[0], 1.80 * c[1], 1.55 * c[2]); SC = V((0.0, 0.2, 1.6)); m.bone('spA', SC); m.bone('spB', SC); n0 = len(m.pieces)

    FG = [(8, 0.52, 0.150), (70, 0.30, 0.170), (124, 0.58, 0.135), (184, 0.28, 0.180), (240, 0.50, 0.150), (304, 0.38, 0.165)]      # its fingers: where, how far they got (m), how fat their ends
    PRF = ((0.0, 0.075), (0.40, 0.070), (0.66, 0.085), (0.83, 0.150), (0.93, 0.135), (1.0, 0.070), (0.985, 0.0)); OUT = []      # across it: thin where the plate squeezed it, a fat round rim, and under
    for i, (c0, L, w) in enumerate(FG):                                                          # round the outside: a narrow neck, a blob at the end, the bay between two of them
        u, s_ = az_dir(c0), az_dir(c0 + 90)
        for y, x in ((0.54, -1.05), (0.60 + 0.45 * L, -0.78), (0.60 + L - 0.35 * w, -1.0), (0.60 + L + 0.62 * w, -0.72), (0.60 + L + w, 0.05), (0.60 + L + 0.55 * w, 0.80), (0.60 + L - 0.40 * w, 0.98), (0.60 + 0.45 * L, 0.74), (0.54, 1.05)):
            OUT.append((u * y + s_ * x * w, smooth(0.62, 0.62 + L, y)))
        c1 = FG[(i + 1) % len(FG)][0] + (360 if i == len(FG) - 1 else 0); OUT.append((az_dir((c0 + c1) / 2) * (0.57 + 0.05 * rnd01(i, 41)), 0.0))
    NR = len(OUT); AZ_ = [FG[j // 10][0] + (j % 10 - 4) * 6.0 if j % 10 < 9 else 0 for j in range(NR)]
    for j in range(9, NR, 10):
        AZ_[j] = (AZ_[j - 1] + AZ_[(j + 1) % NR] + (360 if j == NR - 1 else 0)) / 2
    pd, pc_ = [SC + V((0, 0, PRF[0][1]))], [0.35]
    for t_, h in PRF[1:]:
        for (q, f), a in zip(OUT, AZ_):                                                          # (its middle is just round)
            q = (az_dir(a) * 0.60).lerp(q, smooth(0.55, 0.85, t_))
            hh = h * (0.80 + 0.40 * f * smooth(0.6, 0.9, t_) + 0.30 * nz(q * t_, 2.3, 5)); pd.append(SC + q * t_ + V((0, 0, hh if h else 0))); pc_.append(h / 0.15)
    K_ = len(PRF) - 1; ff = [[0, 1 + j, 1 + (j + 1) % NR] for j in range(NR)] + [[1 + q * NR + j, 1 + q * NR + NR + j, 1 + q * NR + NR + (j + 1) % NR, 1 + q * NR + (j + 1) % NR] for q in range(K_ - 1) for j in range(NR)]
    if (pd[ff[0][1]] - pd[0]).cross(pd[ff[0][2]] - pd[0]).z < 0:
        ff = [q[::-1] for q in ff]
    m.pieces.append(dict(v=pd, f=ff, col=MASH, vc=[mix(C('#d9bf84'), C('#fffaea'), smooth(0.35, 0.95, q)) for q in pc_], bone='spA', mat='gloss', fuse=None, thr=180, tint=0.0))
    for k in range(8):                                                                          # and what keeps going: crumbs, blobs drawn out by the speed of it, three real lumps
        u = az_dir(45 * k + 26 * rnd01(k, 8)); big = k % 3 == 0; r = (0.120 + 0.035 * rnd01(k, 9)) if big else 0.045 + 0.040 * rnd01(k, 9); d = (u * 0.8 + V((0, 0, 0.35 + 0.9 * rnd01(k, 14)))).normalized(); st_ = 1.1 if big else 1.15 + 0.55 * rnd01(k, 15)
        q = SC + u * (0.55 + 0.55 * rnd01(k, 10)) + V((0, 0, (0.20 if big else 0.55) * rnd01(k, 12) + (0.10 if big else 0))); pc = m.lathe([(r * math.sin(a), -r * st_ * math.cos(a)) for a in (rad(x) for x in ((0, 42, 78, 112, 146, 180) if big else (0, 50, 95, 140, 180)))], C('#fbf4dc'), 'spB', base=q, axis=d, n=10 if big else 7, thr=180, mat='gloss')
        for i, v in enumerate(pc['v']):
            pc['v'][i] = q + (v - q) * (1 + (0.60 if big else 0.35) * nz(v, 0.62 / r, k * 7))
    for pc in m.pieces[n0:]:                                                                    # the paint is baked where they are folded away, in the dark: this gives them their light back
        pc['col'] = light_(pc['col']); pc['vc'] = [light_(c) for c in pc['vc']] if pc.get('vc') else None

    # ---------------------------------------------------------------- animation
    EN = [e[0] for e in EY]; BACK = {i for i, e in enumerate(EY) if abs(e[5]) > 100}      # those behind never open wider than usual: there is a cape against them

    def eyes(t, f=1.0, amp=1.0, open_=1.0, look=(0, 0)):
        """Every eye looks where it likes and blinks when it likes: a blink folds the eyeball flat into its socket."""
        p = {}
        for i, b in enumerate(EN):
            ph = (i * 0.381966) % 1.0; k = max(bump((t * f + ph) % 1.0, 0.40, 0.43, 0.47), bump((t * f + ph * 1.7) % 1.0, 0.80, 0.83, 0.86) if i % 3 == 0 else 0)
            a = 13 if i < 2 else 20; op_ = min(open_, 1.0) if i in BACK else open_; sx = sn(t * f, ph); st = 1 if sx > 0.35 else -1 if sx < -0.35 else sx / 0.35                       # glances, not drifts
            p[b] = P(rot=(look[0] + a * 0.5 * amp * sn(t * f, ph * 2.3), 0, look[1] + a * amp * st), s=(op_ * (1 - 0.2 * k), op_ * (1 - 0.2 * k), max(0.06, op_ * (1 - k))))
        p['monocle'] = P()
        return p

    def pets(a, fl=0.0, t=0.0, cape=None, collar=None, lag=0.10, off=0.0, tip=0.0, share3=(0.30, 0.34, 0.36), sway=None):
        """a: how far the ruff swings up. The cape (its hem out and up) and the collar (its points back) go their own way if told to.
        cape may be a function of time: each row of it down is lag of the clip later than the one above, so a swing runs down it as a wave.
        share3: how the swing is shared out between its three rows; sway(time): degrees it swings sideways, handed down the same way.
        off: metres the upper half of the cape is held clear of his back; tip: degrees the points of the collar nod back."""
        p = {'pet%d' % i: P(rot=lift(q[0], a + fl * sn(t, i * 0.21))) for i, q in enumerate(PET)}; cape = 0.5 * a if cape is None else cape; collar = 0.3 * a if collar is None else collar; f = cape if callable(cape) else lambda x: cape
        for i, az in enumerate(CAZ):
            tt = t - 0.02 * abs(i - 1)
            for b, share, d in (('cs', share3[0], 0.0), ('cd', share3[1], 1.0), ('ce', share3[2], 2.0)):
                r_ = lift(az, share * f(tt - d * lag) + (1.0 + 0.5 * d) * fl * sn(t, 0.13 * i - 0.10 * d)); p[b + str(i)] = P(rot=(r_[0], r_[1] + (share * sway(tt - d * lag) if sway else 0), r_[2]), loc=tuple(az_dir(az) * off * (1.0, 0.35, 0.0)[int(d)]))
            p['cc%d' % i] = P(rot=lift(az, -0.6 * collar - 0.5 * fl * sn(t, 0.13 * i)), loc=tuple(az_dir(az) * off)); p['ct%d' % i] = P(rot=lift(az, -0.4 * collar - tip - 1.2 * fl * sn(t, 0.13 * i - 0.18)))
        for b in ('spA', 'spB'):
            p[b] = P(s=0.05)
        return p

    def aim(p, bone, want, k):
        """Turns a bone k = 0..1 of the way to a direction of its own in the room, whatever carries it."""
        if k > 0:
            v = p[bone]; pr = world_of(m, p, m.bones[bone][1])[1].normalized().to_quaternion(); q0 = Euler([rad(x) for x in v[3:6]], 'XYZ').to_quaternion(); e = q0.slerp(pr.inverted() @ want, k).to_euler('XYZ'); p[bone] = list(v[:3]) + [math.degrees(x) for x in e] + list(v[6:9])
        return p
    def spr(a, t, f=1, b=0.0):
        return {'spr%d' % i: P(rot=(b + a * sn(t * f, i * 0.23), a * sn(t * f, i * 0.31 + 0.2), a * 0.7 * sn(t * f, i * 0.4))) for i in range(4)}

    def tash(l, r=None, t2=None):
        r = l if r is None else r; t2 = l if t2 is None else t2
        return {'mousL': P(rot=(0, -l, 0)), 'mousR': P(rot=(0, r, 0)), 'mousL2': P(rot=(0, -t2, 0)), 'mousR2': P(rot=(0, t2, 0))}

    def idle(t):
        br = sn(t)
        return merge({'body': P(rot=(1.0 * sn(t, 0.1), 1.3 * sn(t, 0.3), 2.0 * sn(t, 0.25))), 'spud': P(s=(1 + 0.014 * sn(t, 0.3), 1 + 0.014 * sn(t, 0.3), 1 + 0.022 * br)), 'jaw': P(rot=(3 + 4 * abs(sn(t * 2, 0.1)), 0, 0)),
                      'armR': P(rot=(1.5 * sn(t, 0.55), -1.5 * br, 0)), 'foreR': P(rot=(-2 * sn(t, 0.6), 0, 0)), 'handR': P(rot=(1.5 * sn(t, 0.7), 2 * sn(t, 0.4), 0)),
                      'armL': P(rot=(4 * sn(t, 0.2), 2 * br, 0)), 'foreL': P(rot=(-6 - 6 * sn(t, 0.3), 0, 5 * sn(t, 0.5))), 'handL': P(rot=(8 * sn(t * 2, 0.4), 0, 8 * sn(t, 0.1))),
                      'butter': P(loc=(0.015 * sn(t, 0.4), 0, 0), rot=(1.5 * sn(t, 0.2), 2 * sn(t, 0.35), 0)), 'browL': P(loc=(0, 0, 0.03 * sn(t, 0.6)), rot=(0, 5 * sn(t, 0.6), 0)), 'browR': P(loc=(0, 0, 0.04 * sn(t, 0.1)), rot=(0, 5 * sn(t, 0.2), 0))},
                     eyes(t), pets(0, 1.6, t), spr(4, t), tash(3 * sn(t, 0.3), 3 * sn(t, 0.15), 7 * sn(t, 0.05)))

    PACE = dict(T=0.72, v=2.6 / 1.14, on=0.42)                                               # seconds a cycle, metres a second (his speed in js/world.js over the size of the model), share of it a foot is down

    def step(t, sx):
        """One leg: planted, and going back exactly as fast as he goes forward, then up, over and down in front."""
        b = 'L' if sx > 0 else 'R'; half = PACE['T'] * PACE['v'] * PACE['on'] / 2; u = t % 1.0
        if u < PACE['on']:
            k = u / PACE['on']; y = half * (2 * k - 1); z = 0.0; toe = 14 * smooth(0.18, 0.0, k) - 20 * smooth(0.72, 1.0, k)
        else:
            k = (u - PACE['on']) / (1 - PACE['on']); e = k + 0.10 * math.sin(math.tau * k); y = half * (1 - 2 * e); z = 0.34 * math.sin(math.pi * k) ** 0.8; toe = -20 * (1 - smooth(0, 0.45, k)) + 14 * smooth(0.55, 1.0, k)
        H = m.bones['leg' + b][0].z - m.bones['foot' + b][0].z; a = math.asin(max(-0.80, min(0.80, 0.80 * y / H))); rest = y - H * math.sin(a)
        return {'leg' + b: P(loc=(0, rest, z - H * (1 - math.cos(a))), rot=(math.degrees(a), 0, 0)), 'foot' + b: P(rot=(-math.degrees(a) - toe, 0, 0))}

    def move(t):                    # a lord in a hurry is a potato bounding from foot to foot: down, squash, and off again, with everything he wears a beat behind
        T0 = 0.5 * PACE['on']; c = math.cos(math.tau * (t - T0)); w = lambda ph: (t + ph) % 0.5 / 0.5                      # c = 1: over the left foot, -1: over the right
        land = lambda ph=0.0: bump(w(ph), 0.0, 0.20, 0.62); hop = lambda ph=0.0: math.sin(math.pi * max(0.0, min(1.0, (w(ph) - 0.30) / 0.70)))
        l, h, l2 = land(), hop(), land(-0.05); s = math.sin(math.tau * (t - T0))                                       # l: he has just come down; h: he is in the air
        return merge({'body': P(loc=(0.13 * c, -0.05 * h, 0.17 * h - 0.09 * l), rot=(7 + 5 * l - 3 * h, 7 * c, -7 * s)), 'spud': P(s=(1 + 0.055 * l - 0.02 * h, 1 + 0.045 * l - 0.02 * h, 1 - 0.085 * l + 0.035 * h)), 'jaw': P(rot=(3 + 13 * l2, 0, 0))}, step(t, 1), step(t + 0.5, -1),
                     {'armR': P(rot=(-8 + 15 * s, -4 * h, 0)), 'foreR': P(rot=(-8 - 9 * l2, 0, 0)), 'handR': P(rot=(8 - 9 * s + 8 * l2, 3 * c, 0)), 'armL': P(rot=(-17 * s, 10 * h, 0)), 'foreL': P(rot=(-12 - 12 * l2, 0, 0)), 'handL': P(rot=(18 * l2 - 8 * h, 0, 0)),
                      'butter': P(loc=(-0.05 * c, 0.02, 0.09 * hop(-0.10) - 0.02 * l2), rot=(5 * l2, -7 * c, 0)), 'browL': P(loc=(0, 0, 0.05 * h - 0.03 * l)), 'browR': P(loc=(0, 0, 0.05 * h - 0.02 * l)), 'monocle': P(loc=(0, 0, 0.02 * h), rot=(-5 * l2, 0, 0))},
                     {b: v for b, v in eyes(t, 1, 0.6).items() if b != 'monocle'}, pets(17 * hop(-0.10) - 9 * land(-0.04), 0, t, cape=lambda x: 14 + 34 * math.sin(math.pi * max(0.0, min(1.0, ((x - 0.08) % 0.5 / 0.5 - 0.20) / 0.80))) ** 1.3, share3=(0.14, 0.42, 0.50), sway=lambda x: 16 * math.cos(math.tau * (x - T0 - 0.10)), collar=6 * land(-0.10) - 5 * hop(-0.06), lag=0.14, off=0.03, tip=-3 + 15 * land(-0.18) - 8 * hop(-0.14)), spr(5, t, 2, -10 * h + 13 * l2), tash(13 * hop(-0.08) - 9 * l2, None, 26 * hop(-0.16) - 14 * land(-0.10)))

    def burst(t):
        """The mash it was carrying, all over the floor: squeezed out from under the plate in a tenth of a second, thick, and then it
        sags; the lumps go further and higher."""
        if not 0.40 < t < 0.985:
            return {}
        k = 1 - (1 - min(1.0, (t - 0.40) / 0.17)) ** 2.2; u = (t - 0.40) / 0.585; q = SPLAT[0] - SC      # (merge multiplies sizes, and pets has shrunk them)
        w = 0.42 + 0.66 * k + 0.06 * seg(t, 0.55, 0.90) - 0.20 * seg(t, 0.90, 0.985); h = (1.0 + 1.25 * bump(t, 0.40, 0.46, 0.60)) * (1 - 0.45 * seg(t, 0.58, 0.86)) * (1 - 0.92 * seg(t, 0.87, 0.985)); sz = max(0.05, 1 - seg(t, 0.84, 0.985))
        return {'spA': P(loc=tuple(q), s=(w / 0.05, w / 0.05, h / 0.05)), 'spB': P(loc=(q.x, q.y, q.z - 0.10 + 3.6 * u * (1 - u)), s=tuple(x / 0.05 for x in ((0.55 + 1.2 * u) * sz, (0.55 + 1.2 * u) * sz, (0.75 + 0.5 * u) * sz)))}
    ARM = 10; SPLAT = [SC]                                                             # (found below: wherever the plate comes down)

    def attack(t):                  # MASH. He gathers himself, up it goes over the crown for everyone to see, and down; what he wears gets there after him
        g_ = bump(t, 0.0, 0.10, 0.22); w = seg(t, 0.03, 0.24) * (1 - seg(t, 0.31, 0.42)); up_ = seg(t, 0.02, 0.20) * (1 - seg(t, 0.32, 0.41)); k = seg(t, 0.32, 0.42) * (1 - seg(t, 0.66, 1.0)); j = bump(t, 0.40, 0.45, 0.64); late = bump(t, 0.43, 0.58, 0.88); back = bump(t, 0.56, 0.74, 1.0); whip = math.exp(-7 * max(0, t - 0.42)) * math.sin(38 * max(0, t - 0.42))
        p = merge({'body': P(loc=(0.05 * w - 0.05 * k, 0.20 * w - 0.60 * k - 0.10 * j, -0.10 * g_ + 0.03 * w - 0.16 * j), rot=(6 * g_ - 13 * w + 8 * k + 4 * j, 6 * w - 3 * k, -13 * w + 18 * k)), 'spud': P(rot=(-7 * k, 0, 0), s=(1 + 0.08 * g_ + 0.03 * w + 0.09 * j, 1 + 0.08 * g_ + 0.03 * w + 0.09 * j, 1 - 0.12 * g_ - 0.03 * w - 0.13 * j)), 'jaw': P(rot=(26 * w + 16 * k, 0, 0)),
                      'armR': P(rot=(-138 * up_ - ARM * k, 6 * up_ + 6 * k, 0)), 'foreR': P(rot=(44 * up_ + 4 * k, 0, 0)), 'handR': P(rot=(120 * k, 0, 0)), 'armL': P(rot=(26 * w - 34 * k, 26 * w, 0)), 'foreL': P(rot=(-24 * w + 24 * k, 0, 0)),
                      'butter': P(loc=(0, 0.05 * w + 0.16 * k, 0.16 * bump(t, 0.40, 0.52, 0.72)), rot=(-8 * w - 13 * k, 0, 6 * j)), 'browL': P(loc=(0, -0.02, 0.09 * w - 0.07 * k), rot=(0, 16 * k, 0)), 'browR': P(loc=(0, -0.02, 0.09 * w - 0.09 * k), rot=(0, -16 * k, 0))},
                     eyes(0.1, 1, 0.3, 1 + 0.34 * max(w, 0.7 * k), look=(-16 * k, 0)), {'eR': P(s=0.88)}, pets(-6 * w + 24 * j, 0, t, cape=lambda x: -12 * seg(x, 0.03, 0.24) * (1 - seg(x, 0.31, 0.42)) + 46 * bump(x, 0.38, 0.52, 0.80), collar=10 * w - 3 * late + 5 * back, lag=0.10, off=0.05 * w + 0.17 * seg(t, 0.30, 0.42) * (1 - seg(t, 0.70, 0.98)), tip=9 * w - 17 * bump(t, 0.36, 0.47, 0.60) + 14 * bump(t, 0.48, 0.64, 0.92)), burst(t), spr(0, 0, 1, -18 * w + 24 * whip - 30 * k), tash(-16 * w + 12 * j, None, -28 * w + 24 * whip + 8 * j))
        return aim(p, 'handR', Quaternion((1, 0, 0), rad(16)) @ Quaternion((0, 1, 0), rad(14)), up_)
    hp, hr = world_of(m, attack(0.48), 'masher'); q = hp + hr @ (Q(0, 0) - m.bones['masher'][0]); SPLAT[0] = V((q.x, q.y, 0.05))

    def hit(t):
        k = bump(t, 0.0, 0.22, 1.0); r = sn(t * 3) * (1 - t)
        return merge({'body': P(loc=(0, 0.14 * k, 0), rot=(-9 * k, 5 * r, 7 * k)), 'spud': P(s=(1 + 0.05 * k, 1 + 0.05 * k, 1 - 0.07 * k)), 'jaw': P(rot=(20 * k, 0, 0)), 'armR': P(rot=(-12 * k, -6 * k, 0)), 'armL': P(rot=(-34 * k, 20 * k, 0)), 'handR': P(rot=(-12 * k, 0, 0)),
                      'butter': P(loc=(0, 0.05 * k, 0.14 * k), rot=(-12 * k, 10 * k, 0)), 'browL': P(loc=(0, 0, 0.08 * k)), 'browR': P(loc=(0, 0, 0.08 * k))},
                     eyes(0.1, 1, 0.4, 1 - 0.55 * k), {'eR': P(s=1.6)}, {'monocle': P(loc=(0, -0.10 * k, 0.04 * k), rot=(20 * k, 0, 14 * k))}, pets(12 * k, 0, 0, cape=22 * k + 8 * r, collar=3 * k, off=0.07 * k, tip=9 * r), spr(0, 0, 1, -24 * r), tash(20 * k, None, 26 * r))

    def cast(t):                    # Starch Burst: he swells, every eye bulges, the finger goes up
        q = sn(t); sh = sn(t * 5)
        return merge({'body': P(loc=(0, 0.04, 0), rot=(-10 + 1.5 * q, 0.8 * sh, 4 * q)), 'spud': P(s=(1.02 + 0.015 * sh, 1.02 + 0.015 * sh, 1.05 + 0.02 * q)), 'jaw': P(rot=(20 + 7 * sn(t * 3), 0, 0)),
                      'armR': P(rot=(-48 + 3 * q, -14, 0)), 'foreR': P(rot=(-16, 0, 0)), 'handR': P(rot=(44 + 3 * sn(t * 3), 0, 0)), 'armL': P(rot=(-86 + 4 * q, 24, 0)), 'foreL': P(rot=(-22 + 6 * sn(t * 2), 0, 0)), 'handL': P(rot=(30 + 9 * sn(t * 2, 0.3), 0, 0)),
                      'butter': P(loc=(0, 0, 0.03 + 0.03 * abs(sh)), rot=(0, 3 * sh, 0)), 'browL': P(loc=(0, 0, 0.08)), 'browR': P(loc=(0, 0, 0.08))},
                     eyes(t, 2, 0.8, 1.26 + 0.05 * sh), {'eR': P(s=0.9)}, pets(12, 5, t * 2, cape=22, collar=0, off=0.07), spr(8, t, 3, 6), tash(10 + 4 * sn(t * 3), None, 16 + 8 * sn(t * 3, -0.1)))

    def rage(t):
        sh = sn(t * 5)
        return merge(idle(t), {'body': P(rot=(5, 1.3 * sh, 0)), 'jaw': P(rot=(10 + 4 * sh, 0, 0)), 'browL': P(loc=(0, 0, -0.07), rot=(0, 15, 0)), 'browR': P(loc=(0, 0, -0.08), rot=(0, -15, 0)), 'armR': P(rot=(-20, 0, 2 * sh)), 'handR': P(rot=(10, 0, 0))}, {b: P(s=1.15 + 0.04 * sh) for b in EN[1:]}, pets(6, 3, t * 3, off=0.05), tash(-6 + 3 * sh))

    # death: every eye flies open, he totters, and goes over sideways like the sack he came in, half out of his foil, on to his own
    # cape, which has got there first and lies spread for him like a tablecloth. Dinner is served. The butter slides off, the masher
    # and the monocle drop in front, and the eyes shut one by one, all but the big one, which goes on looking about
    ORDER = sorted(EN, key=lambda b: (b == 'eR', rnd01(EN.index(b), 77)))
    MX = V((-0.52, -0.80, 0.02)).normalized(); MY = V((0, 0, 1)); MQ = Matrix((MY.cross(MX), MX.cross(MY.cross(MX)), MX)).transposed().to_quaternion() @ tilt.to_quaternion().inverted()
    LOOK = V(MM.col[2]); GQ = LOOK.rotation_difference(V((0.10, -0.12, 1)).normalized())

    FLAT = [Matrix((V((-1, 0, 0)), V((0, 1, 0)), V((0, 0, -1)))).transposed() @ Matrix((V((0, 0, 1)).cross(az_dir(a)), V((0, 0, 1)), az_dir(a))) for a in CAZ]              # each breadth of the cape on its back: outside down, hem to the front

    def death(t):
        fl = bump(t, 0.0, 0.08, 0.22); tot = sn(t * 6) * seg(t, 0.02, 0.08) * (1 - seg(t, 0.18, 0.24)); a = seg(t, 0.20, 0.42) ** 2.0; j = bump(t, 0.40, 0.45, 0.60); r2 = bump(t, 0.42, 0.52, 0.66); out = seg(t, 0.36, 0.58)
        p = {'body': P(loc=(-1.05 * a, -0.10 * a, 0.10 * fl + 0.36 * a + 0.05 * r2), rot=(-6 * fl + 8 * a, 9 * tot + 86 * a - 9 * r2, -8 * a)), 'spud': P(loc=(0, -0.04 * out, 0.34 * out), rot=(0, 0, 0), s=(1 + 0.03 * fl - 0.09 * j, 1 + 0.03 * fl + 0.06 * j, 1 + 0.06 * fl + 0.05 * j)), 'jaw': P(rot=(26 * fl + 16 * a, 0, 0)),
             'armR': P(rot=(-60 * fl, 0, 82 * a + 14 * r2)), 'foreR': P(rot=(-20 * fl, 0, -36 * a + 16 * r2)), 'handR': P(rot=(10 * fl + 50 * a, 0, 0)), 'armL': P(rot=(-80 * fl - 62 * a, -26 * fl + 40 * a, 0)), 'foreL': P(rot=(20 * a, 0, 0)), 'handL': P(rot=(14 * a, 0, 0)),
             'butter': P(loc=(0.16 * seg(t, 0.44, 0.85), -0.10 * seg(t, 0.44, 0.85), 0.12 * fl + 0.10 * j), rot=(0, 16 * seg(t, 0.44, 0.85), 10 * out)), 'browL': P(loc=(0, 0, 0.10 * fl - 0.04 * a)), 'browR': P(loc=(0, 0, 0.10 * fl + 0.03 * a))}
        for sx, b in ((1, 'L'), (-1, 'R')):                                                     # the legs come up off the floor with him and drop
            q = {k: v for k, v in p.items()}; follow(m, q, 'leg' + b, 'body'); f = q['leg' + b]; kick = 24 * sn(t * 4, 0.3 * sx) * bump(t, 0.24, 0.42, 0.80)
            p['leg' + b] = P(loc=tuple(a * x for x in f[:3]), rot=(a * f[3] - (26 if sx < 0 else 8) * a + kick, a * f[4] - (14 if sx < 0 else -4) * a, a * f[5])); p['foot' + b] = P(rot=(24 * a - 0.6 * kick, 0, 0))
        p = merge(p, pets(20 * fl + 26 * j + 10 * a, 0, 0, cape=24 * fl, collar=20 * fl))
        for i in range(3):                                                                      # the cape slips its shoulders and is on the floor before he is
            f = seg(t, 0.16 + 0.02 * i, 0.38 + 0.02 * i) ** 1.4; place(m, p, 'cs%d' % i, (-0.10 + (1 - i) * 1.22, 0.10, 0.06), FLAT[i].to_quaternion(), f); place(m, p, 'cc%d' % i, (-0.10 + (1 - i) * 1.22, 0.12, 0.06), FLAT[i].to_quaternion(), f)
            for b in ('cd', 'ce', 'ct'):
                p[b + str(i)] = P(rot=lift(CAZ[i], (-16 if b == 'ct' else 9) * bump(t, 0.36, 0.44, 0.62)))
        p = merge(p, spr(0, 0, 1, 14 * tot + 16 * j), {'spr%d' % i: P(rot=(0, 14 * a, 0), s=(1, 1, 1 - 0.30 * a)) for i in range(4)}, tash(16 * fl + 14 * j, None, 20 * fl + 20 * j))
        for i, b in enumerate(ORDER):
            t0 = 0.46 + 0.36 * i / len(ORDER); sc = 1 + 0.35 * fl; k = seg(t, t0, t0 + 0.05)
            p[b] = P(s=(sc * (1 - 0.2 * k), sc * (1 - 0.2 * k), max(0.05, sc * (1 - k)))) if b != 'eR' else P(rot=(0, 0, 0), s=(sc, sc, sc * (1 - 0.8 * bump(t, 0.70, 0.73, 0.76))))
        g_ = seg(t, 0.50, 0.55) - 2 * seg(t, 0.62, 0.67) + 1.7 * seg(t, 0.80, 0.85); p['eR'][5] = 20 * g_; p['eR'][3] = -8 * abs(g_)
        f = seg(t, 0.22, 0.48) ** 1.6; place(m, p, 'masher', (-1.55, -1.75, 0.16 + 0.10 * bump(t, 0.46, 0.52, 0.60)), MQ, f)
        f = seg(t, 0.20, 0.44) ** 1.8; place(m, p, 'monocle', (0.75, -2.35, 0.07 + 0.20 * bump(t, 0.43, 0.50, 0.58)), Quaternion((0, 0, 1), rad(200 * f)) @ GQ, f)
        return p
    for nm, dur, fn, lp in (('idle', 3.6, idle, True), ('move', PACE['T'], move, True), ('attack', 0.62, attack, False), ('hit', 0.36, hit, False), ('death', 2.6, death, False), ('cast', 1.6, cast, True), ('rage', 1.2, rage, True)):
        m.clip(nm, dur, fn, lp)


# ------------------------------------------------------------------ mama_brine
# Mama Brine: a matron of pure pickling brine who has outgrown her barrel and will not hear a word about it. She overflows the
# rim with her hands on her hips, in a gingham jar-cover for a bonnet and the jar's own lid for a crown (the opener bent its
# teeth up into points), a string of pearl onions at her throat and pickle slices for eyes. The little ones are still inside
# her, floating about with their faces to the glass. The barrel has cracked with her temper and glows through every seam.

def gherkin(m, c, ax, L, r, bone, col=None, up=(0, -1, 0), face=True, bonnet=None, mood=1, k=0, rim=False, fine=2, plate='#c6e272', tip='#9fca4a'):
    """A baby pickle: warty, bent, with a small face on the side that looks along `up`."""
    G = col or C('#2c6117'); c = V(c); ax = V(ax).normalized(); f = V(up); f = (f - ax * f.dot(ax)).normalized(); s = ax.cross(f)
    prof = [(0, -0.5), (0.55, -0.44), (0.92, -0.26), (1.0, 0.0), (0.95, 0.22), (0.62, 0.42), (0, 0.5)]
    pc = m.lathe([(x * r, z * L) for x, z in prof], G, bone, base=c, axis=ax, n=9, thr=180, mat='gloss')
    for i, v in enumerate(pc['v']):
        h = (v - c).dot(ax) / L; pc['v'][i] = v + f * (0.35 * r * (4 * h * h - 0.5)) + (v - c - ax * h * L) * 0.10 * math.sin(i * 2.7)
    m.shade(pc, lambda q: mix(mix(G, C(tip), 0.75 * smooth(-0.2, -0.5, (q - c).dot(ax) / L)), dark(G, 0.55), 0.5 * smooth(0.1, 0.6, nz(q, 9, k * 3))))
    if rim:                                                                    # a hull turned inside out: from anywhere, only its edge shows
        hull = m.lathe([(x * r * 1.0 + 0.021, z * (L + 0.03)) for x, z in prof[1:-1]], C('#dcef86'), bone, base=c, axis=ax, n=9, thr=180, mat='gloss'); hull['f'] = [q[::-1] for q in hull['f']]
        for i, v in enumerate(hull['v']):
            h = (v - c).dot(ax) / L; hull['v'][i] = v + f * (0.35 * r * (4 * h * h - 0.5))
    for i in range(6):
        a = i * 2.4 + k; h = -0.34 + 0.13 * i; d = f * math.cos(a) + s * math.sin(a)
        if d.dot(f) < 0.55:
            m.ball(c + ax * h * L + d * r * 0.93, r * 0.17, light(G, 0.12), bone, mat='gloss', sub=0)
    if face:
        m.shade(m.ell(c + ax * 0.09 * L + f * r * 0.36, (r * 0.80, r * 0.64, L * 0.25), light(G, 0.4), bone, rot=Matrix((s, -f, ax)).transposed(), fuse=None, mat='gloss', sub=fine), lambda q: C(plate))
        for sx in (1, -1):
            e = c + ax * 0.17 * L + s * sx * r * 0.42 + f * r * 0.74
            m.ball(e, r * 0.30, C('#fbf8e6'), bone, mat='gloss', sub=1); m.ball(e + f * r * 0.21, r * 0.16, C('#14100c'), bone, mat='gloss', sub=1)
        a0 = c - ax * 0.05 * L + f * r * 0.92
        if not mood:                                                           # oh no
            m.ell(a0 - ax * r * 0.10 - f * r * 0.02, (r * 0.20, r * 0.10, r * 0.27), C('#14100c'), bone, rot=Matrix((s, -f, ax)).transposed(), fuse=None, mat='gloss', sub=1)
        else: m.rope([a0 + s * r * 0.36 + ax * r * 0.14 * mood, a0 - ax * r * 0.10 * mood + f * r * 0.05, a0 - s * r * 0.36 + ax * r * 0.14 * mood], [r * 0.05, r * 0.09, r * 0.05], C('#14100c'), w=bone, mat='gloss', n=4, sub=2)
    if bonnet:
        m.lathe([(r * 0.98, 0.30 * L), (r * 0.85, 0.40 * L), (r * 0.45, 0.52 * L), (0, 0.55 * L)], bonnet, bone, base=c, axis=ax, n=8, thr=180, mat='canvas')


def floater(m, c, ax, L, r, bone, up=(0, -1, 0), cap=None, mood=1, k=0, bend=0.55):
    """One of the little ones inside her: a long bent gherkin with a face on its upper third. Its skin is painted by js/boss-skins.js:
    UV0 = (4 + 0.9 x how far round from its face, 0 .. 1; how high up it, -0.5 .. 0.5), or y = 2 for ink and 3 for a colour as it is."""
    c = V(c); ax = V(ax).normalized(); f = V(up); f = (f - ax * f.dot(ax)).normalized(); s = ax.cross(f); n0 = len(m.pieces); J = dict(mat='jelly')
    arc = lambda h: s * (bend * r * (4 * h * h - 0.45)) * (1 if k % 2 else -1)                                                     # bent sideways, so that the bend shows from in front
    at = lambda h, x, y: c + ax * h * L + arc(h) + s * x * r + f * y * r
    pc = m.lathe([(x * r, z * L) for x, z in ((0, -0.5), (0.36, -0.485), (0.66, -0.43), (0.88, -0.30), (0.98, -0.12), (1.0, 0.08), (0.95, 0.25), (0.78, 0.39), (0.42, 0.48), (0, 0.5))], C('#5d8a34'), bone, base=c, axis=ax, n=12, thr=180, **J); uv = []
    for i, v in enumerate(pc['v']):
        h = (v - c).dot(ax) / L; d = v - c - ax * h * L; a = math.acos(max(-1.0, min(1.0, d.normalized().dot(f)))) / math.pi if d.length > 1e-6 else 0.5
        pc['v'][i] = v + arc(h) + d * 0.09 * math.sin(i * 2.7 + k); uv.append((4 + 0.9 * a, h))
    pc['uv'] = uv
    for i in range(9):                                                         # warts, where one can see them and off his face
        a = i * 2.4 + k; h = -0.40 + 0.085 * i; d = f * abs(math.cos(a)) + s * math.sin(a); d.normalize()
        if h < 0.02 or abs(d.dot(s)) > 0.75:
            tag(m.ball(c + ax * h * L + arc(h) + d * r * 0.95, r * (0.15 + 0.06 * rnd01(i, k)), C('#9fc060'), bone, sub=0, **J), 4.45, 0.9)
    e = 0.17
    for sx, q in ((1, 1.0), (-1, 0.86)):                                       # googly, and not quite a pair
        p = at(e, sx * 0.47, 0.80); tag(m.ball(p, r * 0.50 * q, C('#fffbe8'), bone, sub=1, **J), 4, 3)
        g = (f + ax * (0.18 if mood else 0.40) - s * sx * 0.25).normalized(); tag(m.lathe([(r * 0.29 * q, r * 0.40 * q), (r * 0.22 * q, r * 0.50 * q), (0, r * 0.54 * q)], C('#14100c'), bone, base=p, axis=g, n=8, thr=180, **J), 4, 2)
    y = e - 0.80 * r / L
    if mood:
        tag(m.rope([at(y, 0.44, 0.93) + ax * r * 0.20, at(y, 0.22, 1.03) - ax * r * 0.02, at(y, -0.22, 1.03) - ax * r * 0.02, at(y, -0.44, 0.93) + ax * r * 0.20], [r * 0.05, r * 0.12, r * 0.12, r * 0.05], C('#14100c'), w=bone, n=4, sub=1, **J), 4, 2)
    else:                                                                      # oh no
        tag(m.ell(at(y - 0.12 * r / L, 0, 0.92), (r * 0.24, r * 0.14, r * 0.30), C('#14100c'), bone, rot=Matrix((s, -f, ax)).transposed(), fuse=None, sub=1, **J), 4, 2)
    if cap:
        o = arc(0.40); tag(m.lathe([(r * 1.16, 0.335 * L), (r * 1.02, 0.37 * L), (r * 0.90, 0.43 * L), (r * 0.52, 0.52 * L), (0, 0.545 * L)], cap, bone, base=c + o, axis=ax, n=10, thr=180, **J), 4, 3)
    return m.pieces[n0:]


@boss('mama_brine', tris=27500, size=4.4)
def mama_brine(m):
    BR = C('#b9c61e'); BRL = C('#e6ee7a'); BRD = C('#5f7a12'); CORE = C('#86a814'); WD = C('#94602f'); WDL = C('#c08d50'); WDD = C('#4f2f18'); HOOP = C('#8a6a34'); LID = C('#f0b72c')
    RED_ = C('#c22a2a'); CRM = C('#f6eeda'); LIPS = C('#c4142e'); RIND = C('#2f5f18'); FLESH = C('#cfe07a'); INK = C('#161009'); SHAD = C('#7a4fb0'); ONION = C('#f7f1e2'); DILL = C('#4e9a34'); TW = C('#b08a4a')
    m.dirt = C('#33280f'); m.dirt_h = 0.35; m.hue = 0.06; m.ao = 0.5
    ZT = 1.72; RB = lambda z: 1.10 + 0.17 * math.sin(math.pi * max(0, min(1, z / ZT)))
    O = V((0, 0.06, 0))
    m.bone('barrel', (0, 0.06, 0)); m.bone('core', (0, 0.06, 0.1), 'barrel'); m.bone('hips', (0, 0.06, 1.62), 'barrel'); m.bone('torso', (0, 0.10, 2.25), 'hips'); m.bone('head', (0, 0.05, 3.05), 'torso')
    HB = Lump((0, 0.0, 3.52), [((0, 0.0, 3.55), (0.70, 0.62, 0.60), (-12, 0, 0)), ((0, -0.10, 3.32), (0.66, 0.56, 0.38), (0, 0, 0))])
    m.bone('jaw', HB.at(0, -26)[0] + V((0, 0.2, 0.06)), 'head'); m.bone('mouth', HB.at(0, -22)[0], 'head')
    m.bone('spill', (0, 0.06, 1.74), 'hips')
    # ---- the barrel, and what her temper has done to it: a jagged V from the rim halfway down, one stave burst out of it and
    # hanging on by a hoop, the top hoop snapped and curled back, the next one bent over the hole, and brine running out
    CR = 22                                                                # where it cracked (azimuth)
    for i in range(18):
        m.bone('st%d' % i, O + az_dir(i * 20 + 2) * 1.13, 'barrel')
    m.bone('label', O + az_dir(-32) * 1.42 + V((0, 0, 1.06)), 'barrel')
    for i, z in enumerate((0.24, 0.80, 1.38)):
        m.bone('hoop%d' % i, O + V((0, 0, z)), 'barrel')
    NS = 18; rnd = random.Random(7); zig = lambda v, s: 1.0 + 8.5 * smooth(0.40, 1.0, v) + 2.2 * math.sin(v * 21 + s) * smooth(0.25, 0.5, v)
    grain = lambda col: lambda u, v, c=col: mix(mix(c, WDL, 0.42 * abs(u * 2 - 1) ** 2), WDD, 0.55 * smooth(0.25, 0.0, v) + 0.35 * smooth(0.93, 1.0, v))
    for k in range(NS):
        ac = k * 20 + 2; hw = 180 / NS; b = 'st%d' % k; t0 = rnd.random(); topz = ZT + rnd.uniform(-0.07, 0.05); bow = rnd.uniform(-0.012, 0.02); col = mix(mix(WD, WDL, t0 * 0.7), WDD, 0.45 * (rnd.random() < 0.3))

        def stave(u, v, ac=ac, k=k, topz=topz, bow=bow, hw=hw):
            lo, hi = ac - hw - 0.12, ac + hw + 0.12; out = 0.0
            if k == 0:
                hi -= zig(v, 0.0); topz -= 0.05; out = 0.05 * u * smooth(0.5, 1.0, v)
            elif k == 2:
                lo += zig(v, 2.2); topz -= 0.12; out = 0.07 * (1 - u) * smooth(0.5, 1.0, v)
            elif k == 1:                                                   # snapped off short, all splinters
                i = int(round(u * 6)); topz = (1.12, 0.80, 0.62, 0.44, 0.70, 0.66, 1.02)[i]
            a = lo + (hi - lo) * u; z = topz * v + (0.07 * math.sin(u * 9 + ac) if v > 0.99 and k != 1 else 0)
            return O + az_dir(a) * (RB(z) + 0.05 + bow + out - 0.02 * abs(u * 2 - 1)) + V((0, 0, z))
        m.sheet(stave, 6 if k == 1 else 2, 7, 0.10, grain(col), bone=b, mat='timber', thr=40)

    def sprung(u, v):
        i = int(round(u * 4)); z = 0.70 + (0.98 + (0.0, 0.10, -0.08, 0.06, -0.12)[i] * 1.2) * v + (0.0, -0.10, 0.04, -0.14, 0.02)[i] * (1 - v); o = az_dir(39 + 9 * v); sd = V((0, 0, 1)).cross(o)
        return O + o * (RB(z) + 0.13 + 0.46 * v ** 1.6) + sd * ((u - 0.5) * 0.42 - 0.12 * v) + V((0, 0, z - 0.22 * v * v)) + o * 0.05 * math.sin((u - 0.5) * 5) * v
    m.sheet(sprung, 4, 6, 0.09, grain(mix(WD, WDL, 0.5)), bone='st1', mat='timber', thr=40)
    tag(m.lathe([(0, 0.05), (0.98, 0.05), (1.06, 0.5), (1.12, 0.9), (1.08, 1.4), (1.0, 1.6)], CORE, 'core', base=O, n=24, thr=180, mat='jelly'), 2)      # brine behind the seams
    rusty = lambda q: mix(mix(HOOP, C('#5a3018'), 0.8 * smooth(0.0, 0.5, nz(q, 2.6, 7))), LID, 0.35 * smooth(0.2, 0.6, nz(q, 4, 31)))
    for i, z in enumerate((0.24, 0.80)):
        r = RB(z) + 0.115; pc = m.lathe([(r - 0.05, -0.075), (r + 0.012, -0.075), (r + 0.03, -0.05), (r + 0.03, 0.05), (r + 0.012, 0.075), (r - 0.05, 0.075)], HOOP, 'hoop%d' % i, base=O + V((0, 0, z)), n=30, thr=40, mat='brass')
        if i:
            for j, v in enumerate(pc['v']):                                # strained out over the burst stave, and twisted
                a = math.degrees(math.atan2(v.x - O.x, -(v.y - O.y))); g = math.exp(-((a - 30) / 15) ** 2); pc['v'][j] = v + az_dir(a) * 0.13 * g + V((0, 0, -0.10 * g + 0.05 * math.exp(-((a - 10) / 8) ** 2)))
        m.shade(pc, rusty)
        for a in (74, 160, 250):
            m.ball(O + az_dir(a) * (r + 0.03) + V((0, 0, z)), 0.045, light(HOOP, 0.2), 'hoop%d' % i, mat='brass', sub=1)

    def snapped(u, v):
        a = 50 + 314 * u; e = min(a - 50, 364 - a); w = 1 - smooth(0, 26, e); s_ = 1 if a < 180 else -1; r = RB(1.38) + 0.125 + 0.42 * w ** 2; z = 1.38 + (v - 0.5) * 0.15 * (1 - 0.3 * w) + (0.20 if s_ > 0 else -0.24) * w ** 1.6
        return O + az_dir(a - s_ * 7 * w) * r + V((0, 0, z))
    m.shade(m.sheet(snapped, 34, 1, 0.055, HOOP, bone='hoop2', mat='brass', thr=40), rusty)
    for a in (74, 160, 250):
        m.ball(O + az_dir(a) * (RB(1.38) + 0.16) + V((0, 0, 1.38)), 0.045, light(HOOP, 0.2), 'hoop2', mat='brass', sub=1)
    # the label, stuck on by hand
    def wrap(pc, a0, z0, out, roll=-5):
        c, s = math.cos(rad(roll)), math.sin(rad(roll))
        for i, v in enumerate(pc['v']):
            x, y = v.x * c - v.y * s, v.x * s + v.y * c; z = z0 + y; R_ = RB(z) + out + v.z
            pc['v'][i] = O + az_dir(a0 + math.degrees(x / 1.3)) * R_ + V((0, 0, z))
        m.skin(pc, lambda p: {'label': 1.0}); return pc
    LA = -32
    pc = m.sheet(lambda u, v: ((u - 0.5) * 1.02, (v - 0.5) * 0.74, 0.0), 8, 5, 0.012, lambda u, v: mix(CRM, C('#b98d4a'), 0.75 * smooth(0.38, 0.5, max(abs(u - 0.5), abs(v - 0.5))) + 0.1), bone='label', mat='canvas'); wrap(pc, LA, 1.06, 0.172)
    I3 = Matrix.Identity(3)
    for s, y, h, c in (("MAMA'S", 0.20, 0.20, LIPS), ('PICKLES', -0.02, 0.15, RIND), ('BEST BEFORE: YOU', -0.21, 0.07, INK)):
        wrap(m.text(s, (0, y, 0), I3, h, c, 'label', mat='canvas', font_w=1.6), LA, 1.06, 0.186)

    # ---- herself: one great round belly like a preserving jar, and over it, where a matron would wear a shawl, a thick fold of brine
    J = dict(mat='jelly'); BEL = (V((0, -0.16, 2.40)), V((1.09, 1.09, 0.72))); WY, WH, WA = 0.07, 0.41, 1.46       # her belly; the middle and half the height of the window in it (js/boss-skins.js has the same numbers)
    BD = [((0, 0.06, 1.84), (1.29, 1.23, 0.32)), (BEL[0], BEL[1]), ((0, 0.12, 2.86), (0.84, 0.64, 0.36))]
    for (c, r), b in zip(BD, ('hips', 'torso', 'torso')):
        m.ell(c, r, BR, b, sub=3, fuse='j', **J)
    m.ell((0, 0.05, 3.55), (0.70, 0.62, 0.60), BR, 'head', rot=(-12, 0, 0), sub=3, fuse='j', **J); m.ell((0, -0.06, 3.30), (0.64, 0.54, 0.34), BR, 'head', sub=3, fuse='j', **J)
    for sx in (1, -1):
        m.ell(HB.at(sx * 38, -14, -0.12)[0], (0.27, 0.25, 0.25), BR, 'head', fuse='j', **J)
    p, n = HB.at(0, 0, -0.02); m.ell(p, (0.11, 0.13, 0.10), BR, 'head', fuse='j', **J)
    for i, (az, L, r) in enumerate(((-10, 0.30, 0.16), (-62, 0.34, 0.15), (-88, 0.68, 0.19), (70, 0.60, 0.18), (94, 0.36, 0.15), (126, 0.7, 0.19), (168, 0.45, 0.17), (-150, 0.66, 0.18), (-118, 0.32, 0.15))):      # spilling over the rim
        d = az_dir(az); q = [O + d * 1.10 + V((0, 0, 1.92)), O + d * (1.29 if 60 < abs(az) < 100 else 1.36) + V((0, 0, 1.74)), O + d * (RB(1.74 - L) + 0.17) + V((0, 0, 1.74 - L * 0.6)), O + d * (RB(1.74 - L) + 0.16) + V((0, 0, 1.74 - L))]
        m.tube(q, [r * 1.3, r, r * 0.62, r * 0.8], BR, 'spill', fuse='j', **J); m.ell(q[-1], r * 0.95, BR, 'spill', fuse='j', **J)
    for a0, a1, z0, r in ((21, 17, 0.58, 0.115), (28, 33, 0.74, 0.075)):     # and out of the crack, over the splinters and down
        q = [O + az_dir(a0) * 1.06 + V((0, 0, z0 + 0.12)), O + az_dir(a0) * (RB(z0) + 0.13) + V((0, 0, z0)), O + az_dir((a0 + a1) / 2) * (RB(0.36) + 0.17) + V((0, 0, z0 * 0.55)), O + az_dir(a1) * (RB(0.1) + 0.18) + V((0, 0, 0.10)), O + az_dir(a1) * 1.44 + V((0, 0, 0.03))]
        pc = m.shade(m.tube(q, [r * 1.3, r, r * 0.75, r * 1.1, r * 1.9], BR, 'barrel', fuse='pud', **J), lambda q: mix(MID, TOPC, 0.7))
        for v in pc['v']:
            v.z = max(v.z, 0.006)
    PUD = lambda a: 1.62 + 0.13 * math.sin(2 * a + 0.6) + 0.12 * math.sin(3 * a + 2.1) + 0.07 * math.sin(5 * a + 0.4) + 0.05 * math.sin(8 * a + 1.0) + 0.42 * math.exp(-(((a - rad(20) + math.pi) % math.tau - math.pi) / 0.34) ** 2) + 0.20 * math.exp(-(((a - rad(205) + math.pi) % math.tau - math.pi) / 0.30) ** 2)
    NA = 60; PR = ((0.22, 0.030), (0.80, 0.034), (0.93, 0.050), (0.985, 0.036), (1.0, 0.003))                                # and pooling round her feet: one sheet of it, with a skin that stands up at the edge
    pv, pf, pu = [], [], []
    for i in range(NA):
        a = math.tau * i / NA
        for k, h in PR:
            pv.append(O + V((math.sin(a), -math.cos(a), 0)) * (PUD(a) - (1 - k) * 1.62) + V((0, 0, h + (0.008 * math.sin(a * 6 + k * 9) if 0.7 < k < 0.95 else 0)))); pu.append((6.0, k))
    for i in range(NA):
        for j in range(4):
            q = (i + 1) % NA; pf.append([i * 5 + j, i * 5 + j + 1, q * 5 + j + 1, q * 5 + j][::-1])
    if (pv[pf[0][1]] - pv[pf[0][0]]).cross(pv[pf[0][2]] - pv[pf[0][0]]).z < 0:
        pf = [f[::-1] for f in pf]
    m.pieces.append(dict(v=pv, f=pf, col=BR, bone='root', mat='jelly', fuse=None, thr=180, tint=0.0, uv=pu))
    for x, y, r in ((1.30, -1.75, 0.15), (-1.20, -1.62, 0.11), (-2.02, -0.45, 0.13), (1.98, 0.62, 0.10)):             # and a few drops that got further
        n_ = 12; pv = [V((x, y, 0.030))]; pu = [(6.0, 0.55)]
        for k, h in ((0.72, 0.034), (1.0, 0.003)):
            pv += [V((x + r * k * (1 + 0.12 * math.sin(3 * j + x)) * math.cos(math.tau * j / n_), y + r * k * 1.15 * math.sin(math.tau * j / n_), h)) for j in range(n_)]; pu += [(6.0, 0.93 if k < 1 else 1.0)] * n_
        m.pieces.append(dict(v=pv, f=[[0, 1 + j, 1 + (j + 1) % n_] for j in range(n_)] + [[1 + j, 1 + n_ + j, 1 + n_ + (j + 1) % n_, 1 + (j + 1) % n_] for j in range(n_)], col=BR, bone='root', mat='jelly', fuse=None, thr=180, tint=0.0, uv=pu))
    m.share['pud'] = 420
    DEEP, MID, TOPC = C('#28470b'), C('#5d7c12'), C('#92aa20'); SH = {sx: V((sx * 0.84, 0.10, 2.86)) for sx in (1, -1)}; EL = {sx: V((sx * 1.88, 0.14, 2.31)) for sx in (1, -1)}; HA = {sx: V((sx * 1.43, -0.34, 2.05)) for sx in (1, -1)}
    drip = lambda q0, L, r, bone, sw=0.0: [m.tube([q0, q0 + V((sw * 0.4, 0, -L * 0.45)), q0 + V((sw, 0, -L * 0.82))], [r * 1.25, r * 0.60, r * 0.55], BR, bone, fuse='j', **J), m.ell(q0 + V((sw, 0, -L)), (r * 0.85, r * 0.85, r * 1.1), BR, bone, fuse='j', **J)]
    WIN = lambda a, k=1.0, out=0.0: (lambda az, y: (lambda c: BEL[0] + Vector((math.sin(az) * c * (BEL[1].x + out), -math.cos(az) * c * (BEL[1].y + out), y)))(math.sqrt(max(0.0, 1 - (y / BEL[1].z) ** 2))))(max(-1.51, min(1.51, WA * k * math.cos(a))), WY + WH * k * math.sin(a))      # the edge of the window, as js/boss-skins.js has it
    SHAWL = [m.tube([(1.00, 0.06, 2.92), (0.86, -0.36, 2.92), (0.48, -0.60, 2.95), (-0.04, -0.68, 2.94), (-0.52, -0.60, 2.95), (-0.86, -0.36, 2.92), (-1.00, 0.06, 2.92)], [0.12, 0.13, 0.095, 0.10, 0.09, 0.13, 0.12], BR, 'torso', fuse='j', n=10, sub=4, **J),
             m.tube([(1.02, 0.06, 2.96), (0.78, 0.62, 2.84), (0, 0.90, 2.74), (-0.78, 0.62, 2.84), (-1.02, 0.06, 2.96)], [0.13, 0.17, 0.17, 0.17, 0.13], BR, 'torso', fuse='j', n=10, sub=4, **J)]
    for a, L, r in ((146, 0.15, 0.065), (112, 0.08, 0.050), (74, 0.11, 0.058), (36, 0.15, 0.062)):                                      # and the top of the lip has run
        q = WIN(rad(a), 1.10, 0.05); SHAWL += drip(V((q.x, q.y, q.z)), L, r, 'torso')
    for x, L, r in ((-0.62, 0.14, 0.07), (0.10, 0.10, 0.06), (0.70, 0.16, 0.07)):
        SHAWL += drip(V((x, 0.93 * math.sqrt(1 - (x / 1.14) ** 2), 2.70)), L, r, 'torso')
    for back in (1, -1):                                                   # a thick rolled lip all round it, heavier below, and nothing of her shoulders comes over it
        ring = [WIN(math.tau * k / 20, 1.10, 0.02) for k in range(22)]; SHAWL.append(m.tube([V((q.x, BEL[0].y + (q.y - BEL[0].y) * back, q.z)) for q in ring], [0.088 + 0.020 * math.sin(-math.tau * k / 20) + 0.010 * math.sin(k * 2.3) for k in range(20)] + [0.088, 0.088], BR, 'torso', fuse='j', n=8, sub=2, **J))
    LIMBS = []
    for sx, s in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + s, SH[sx], 'torso'); m.bone('fore' + s, EL[sx], 'arm' + s); m.bone('hand' + s, HA[sx], 'fore' + s); sh, el, ha = SH[sx], EL[sx], HA[sx]
        aw = chain([(V((sx * 0.46, 0.10, 2.86)), 'torso'), (sh + V((sx * 0.14, 0, -0.04)), 'arm' + s), (el, 'arm' + s)]); ew = chain([(sh.lerp(el, 0.5), 'arm' + s), (el, 'fore' + s), (ha, 'fore' + s)])
        LIMBS += [m.skin(m.ell(sh + V((sx * 0.04, 0.02, -0.02)), (0.41, 0.41, 0.40), BR, fuse='j', sub=3, rot=(0, sx * 25, 0), **J), aw),                                              # three masses: a great round shoulder that starts well inside her,
                  m.skin(m.tube([V((sx * 0.35, 0.10, 2.84)), sh, sh.lerp(el, 0.55), sh.lerp(el, 0.86), el], [0.34, 0.36, 0.225, 0.150, 0.140], BR, fuse='j', n=12, **J), aw),
                  m.skin(m.ell(el, (0.175, 0.185, 0.175), BR, fuse='j', **J), ew),                                                                                                   # an elbow you can see her lean on,
                  m.skin(m.tube([el, el.lerp(ha, 0.18), el.lerp(ha, 0.42) + V((sx * 0.05, 0, -0.03)), el.lerp(ha, 0.68) + V((sx * 0.03, 0, 0)), ha], [0.140, 0.185, 0.235, 0.165, 0.120], BR, fuse='j', n=12, **J), ew)]        # and a cook's forearm
        fd = (ha - el).normalized(); w0 = el.lerp(ha, 0.80)
        for t_, r_, k_ in ((0.84, 0.145, 0.050), (0.93, 0.130, 0.040)):                                                                                                      # the folds of a wrist
            LIMBS.append(m.torus(el.lerp(ha, t_) + V((sx * 0.02, 0, 0)), r_, k_, BR, 'fore' + s, rot=_align(fd), mat='jelly', n=16, m=8)); LIMBS[-1]['fuse'] = 'j'
        SHAWL += [m.tube([V((sx * 0.66, -0.10, 3.04)), V((sx * 1.02, -0.20, 2.98)), V((sx * 1.24, -0.22, 2.74))], [0.13, 0.15, 0.10], BR, 'arm' + s, fuse='j', **J), m.tube([V((sx * 0.66, 0.22, 3.04)), V((sx * 1.04, 0.32, 2.96)), V((sx * 1.22, 0.34, 2.72))], [0.13, 0.15, 0.10], BR, 'arm' + s, fuse='j', **J)]
        for q0, L, r, b in ((sh.lerp(el, 0.40) + V((0, 0.02, -0.22)), 0.15, 0.075, 'arm'), (sh.lerp(el, 0.72) + V((0, 0.02, -0.13)), 0.12, 0.05, 'arm'), (el + V((0, 0.02, -0.11)), 0.16, 0.06, 'fore'), (el.lerp(ha, 0.36) + V((sx * 0.05, 0, -0.18)), 0.11, 0.055, 'fore'), (el.lerp(ha, 0.58) + V((sx * 0.04, 0, -0.15)), 0.14, 0.05, 'fore')):
            LIMBS += drip(q0, L, r, b + s, sx * 0.02)
        m.ell(ha + V((0, -0.04, 0)), (0.23, 0.23, 0.17), BR, 'hand' + s, fuse='arm', **J); m.ell(ha - fd * 0.10, (0.165, 0.165, 0.165), BR, 'hand' + s, fuse='arm', **J)
        for k in range(4):                                                 # four short fingers, spread on the rim, a drop at the end of each
            d = V((-sx * (-0.35, 0.30, 0.86, 1.0)[k], (-0.95, -0.95, -0.52, 0.22)[k], -0.10)).normalized(); q = ha + V((0, -0.04, 0)) + d * 0.17; L = (0.30, 0.36, 0.35, 0.27)[k]
            m.tube([q, q + d * L * 0.30 + V((0, 0, 0.03)), q + d * L * 0.55 + V((0, 0, 0.035)), q + d * L + V((0, 0, -0.05)), q + d * (L + 0.035) + V((0, 0, -0.17))], [0.095, 0.074, 0.088, 0.062, 0.03], BR, bone='hand' + s, fuse='arm', **J); m.ell(q + d * (L + 0.04) + V((0, 0, -0.21)), (0.045, 0.045, 0.06), BR, 'hand' + s, fuse='arm', **J)
            if sx > 0 and k == 1:                                          # her wedding ring: a slice of red onion. Mr Brine is in here somewhere
                e = q + d * L * 0.48 + V((0, 0, 0.03)); R_ = _align(d); m.torus(e, 0.104, 0.026, C('#fbeef6'), 'handL', rot=R_, mat='gloss', n=14, m=6); m.torus(e + d * 0.022, 0.114, 0.016, C('#9b2a6a'), 'handL', rot=R_, mat='gloss', n=14, m=5)
    m.share['j'] = 6650; m.share['arm'] = 1100; m.voxel = {'j': 0.040, 'arm': 0.029, 'pud': 0.03}; m.wsmooth = 5

    def runny(p, n):
        """Brine never hangs smooth: slow lumps, long runs down whatever is steep, a dimple at each elbow."""
        d = 0.022 * nz(p, 2.4, 5) + 0.030 * (1 - abs(n.z)) * nz(V((p.x * 1.6, p.y * 1.6, p.z * 0.35)), 3.2, 11) * (0.25 if 2.05 < p.z < 2.70 and abs(p.x) < 0.95 else 1.0) * (0.3 if p.z > 3.15 else 1.0)
        for sx in (1, -1):
            d -= 0.075 * math.exp(-((p - EL[sx] - V((sx * 0.18, -0.06, 0.12))).length / 0.10) ** 2)
        return d
    m.disp('j', runny)
    HEADS = [((0, 0.05, 3.55), (0.70, 0.62, 0.60)), ((0, -0.06, 3.30), (0.64, 0.54, 0.34))]

    def form(c, q):
        """Dark in her folds (neck, under the chin, armpits, the crook of an arm), light on what stands up (shoulders, knuckles)."""
        x = V((abs(q.x), q.y, q.z)); rr = math.hypot(q.x, q.y); g = lambda p, w: math.exp(-((x - V(p)).length / w) ** 2)
        dk = max(math.exp(-((q.z - 3.05) / 0.10) ** 2) * smooth(0.95, 0.70, rr), g((0.0, -0.46, 3.10), 0.26), g((0.96, 0.02, 2.44), 0.27), g((0.84, 0.40, 2.46), 0.24), g((1.50, 0.16, 2.44), 0.20), g((0.66, 0.0, 3.06), 0.17))
        lt = max(smooth(2.98, 3.20, q.z) * smooth(0.62, 0.92, abs(q.x)) * smooth(3.45, 3.30, q.z), smooth(0.02, 0.11, q.z - 2.06) * smooth(0.55, 0.35, (x - V((1.24, -0.78, 2.06))).length), 0.7 * g((1.66, 0.56, 2.60), 0.17))
        return mix(mix(c, dark(DEEP, 0.55), 0.88 * min(1.0, dk)), mix(TOPC, BRL, 0.45), 0.62 * lt * (1 - min(1.0, dk)))

    def tone(q):
        """Light sits on top of her and drains out underneath: at the rim, in the folds, under the chin."""
        if q.z > 3.02:
            L = sorted(((V(((q.x - c[0]) / r[0], (q.y - c[1]) / r[1], (q.z - c[2]) / r[2])).length, i) for i, (c, r) in enumerate(HEADS))); f, i = L[0]; c, r = HEADS[i]
            k = smooth(-0.55, 0.75, V(((q.x - c[0]) / r[0] ** 2, (q.y - c[1]) / r[1] ** 2, (q.z - c[2]) / r[2] ** 2)).normalized().z); col = mix(mix(DEEP, MID, 0.35 + 0.65 * smooth(0.0, 0.5, k)), TOPC, smooth(0.45, 1.0, k))
            return mix(col, BRL, 0.35 * smooth(3.55, 4.0, q.z))
        if q.z <= 1.85:                                                     # the spill: dark where it leaves her, bright in the drop
            return mix(mix(DEEP, MID, 0.45), mix(MID, TOPC, 0.65), smooth(1.78, 0.9, q.z))
        return mix(MID, TOPC, 0.30 + 0.35 * smooth(-0.2, 0.5, nz(q, 1.6, 3)))
    limbt = lambda q: mix(mix(MID, TOPC, 0.5 + 0.5 * smooth(-0.4, 0.5, nz(V((q.x, q.y, q.z * 0.45)), 3.0, 8))), DEEP, 0.55 * smooth(0.10, 0.50, nz(V((q.x, q.y, q.z * 0.4)), 4.2, 40)) + 0.8 * max(math.exp(-((q - EL[sx] - V((-sx * 0.05, -0.10, 0.12))).length / 0.17) ** 2) for sx in (1, -1)))
    m.shade([p for p in m.pieces if p['mat'] == 'jelly' and p['fuse'] == 'j'], lambda q: form(tone(q), q)); m.shade([p for p in m.pieces if p['mat'] == 'jelly' and p['fuse'] == 'arm'] + LIMBS, lambda q: form(limbt(q), q)); m.shade(SHAWL, lambda q: form(mix(mix(MID, TOPC, 0.75), BRL, 0.35 * smooth(0, 0.5, nz(q, 3, 19))), q))
    # ---- the light in her: a shell turned inside out, so it is always behind the little ones wherever you stand (js/boss-skins.js lights it)
    m.bone('lit', BEL[0], 'torso'); pc = tag(m.ball(BEL[0], tuple(x * 0.95 for x in BEL[1]), CORE, 'lit', mat='jelly', sub=3), 1); pc['f'] = [f[::-1] for f in pc['f']]
    # ---- the little ones
    PINK = C('#e8a0b0')
    # one big one leaning across the window, a smaller one low down behind him the other way, a third nearly on his side: no two of them level, or they are the eyes of a skull
    PK = [((-0.27, -0.74, 2.46), (0.60, 0.25, 1), .80, .175, None, 1, .75), ((0.27, -0.56, 2.36), (-0.42, 0.1, 1), .56, .128, CRM, 1, .5), ((-0.86, -0.30, 2.36), (-0.25, 0.2, 1), .44, .105, PINK, 0, .5),
          ((0.74, -0.44, 2.52), (0.85, 0.5, 0.75), .42, .100, None, 0, .5), ((-0.34, 0.42, 2.43), (0.4, 0, 1), .62, .150, None, 1, .6), ((0.36, 0.42, 2.40), (-0.7, 0, 1), .50, .125, PINK, 1, .5)]
    for i, (c, ax, L, r, bn, mood, bend) in enumerate(PK):
        c = V(c); m.bone('pk%d' % i, c); floater(m, c, ax, L, r, 'pk%d' % i, up=(1.3 * c.x if i in (2, 3) else 0.35 * c.x, -1 if c.y < 0 else 1, 0.45), cap=bn, mood=mood, k=i, bend=bend)
    c = O + az_dir(23) * 1.18 + V((0, 0, 1.06)); m.bone('peek', c, 'barrel'); gherkin(m, c, (0.12, 0, 1), 0.76, 0.215, 'peek', up=az_dir(16), k=9)              # this one has found the crack
    # ---- what flies up where her hands come down (kept folded away inside the barrel until then): a thin wall of brine with a
    # rolled rim, fingers thrown out of it, and drops that have broken free. Three bones each, so they rise and fall in their own time
    for sx, s in ((1, 'L'), (-1, 'R')):
        c = V((sx * 0.45, 0.06, 0.45)); [m.bone(b + s, c) for b in ('spl', 'spf', 'spd')]; NF = 7; FA = [math.tau * (k + 0.6 * (rnd01(k, 8 + sx) - 0.5)) / NF for k in range(NF)]; FL = [(0.62, 0.34, 0.50, 0.28, 0.58, 0.36, 0.46)[(k + (3 if sx > 0 else 0)) % 7] for k in range(NF)]
        away = lambda a, b: abs((a - b + math.pi) % math.tau - math.pi); wall = lambda a, FA=FA, FL=FL: 0.22 + 0.03 * math.sin(2 * a) + sum((0.06 + 0.22 * L) * math.exp(-(away(a, b) / 0.32) ** 2) for b, L in zip(FA, FL))

        def crown(u, v, c=c, wall=wall):
            """Up out of the puddle in one curve (its foot is under the puddle, and of the puddle's colour), leaning out; the rim climbs into every finger."""
            a = math.tau * u; H_ = wall(a); r = 0.34 + 0.13 * v + 0.16 * v ** 2.4 + 0.10 * (1 - v) ** 3 + 0.02 * math.sin(3 * a); return c + V((math.cos(a) * r, math.sin(a) * r, -0.05 + (H_ + 0.05) * v ** 0.9))
        pc = m.sheet(crown, 42, 4, lambda u, v: 0.085 - 0.050 * v, BR, bone='spl' + s, mat='jelly', closed=True, thr=180); pc['uv'] = [(3.0, max(0.0, min(1.0, (v.z - c.z) / 0.62))) for v in pc['v']]
        for a, L in zip(FA, FL):                                                                # thin where it left the wall, thinner in the neck, a drop about to go
            u = V((math.cos(a), math.sin(a), 0)); q = crown(a / math.tau % 1.0, 0.80); e = q + u * L * 0.55 + V((0, 0, L * 0.95))
            pc = m.rope([q - u * 0.03 - V((0, 0, 0.05)), q + u * L * 0.16 + V((0, 0, L * 0.36)), q + u * L * 0.36 + V((0, 0, L * 0.72)), e, e + u * 0.04 + V((0, 0, 0.04))], [0.075, 0.056, 0.036, 0.044 + 0.028 * L, 0.012], BRL, w='spf' + s, mat='jelly', n=7, sub=2); pc['uv'] = [(3.0, 0.45 + 0.55 * smooth(0.0, 1.0, (v - q).length / (e - q).length)) for v in pc['v']]      # its own green until near the end
        n_ = 36; pv = [c + V((0, 0, 0.012))]; pu = [(6.0, 0.20)]                                    # the wet it leaves on the floor under her hand
        for k_, h in ((0.86, 0.016), (0.94, 0.018), (1.0, 0.002)):
            pv += [c + az_dir(10 * j) * (0.76 + 0.08 * math.sin(rad(30 * j) + sx) + 0.06 * math.sin(rad(50 * j) + 2 * sx) + 0.02 * math.sin(rad(90 * j))) * k_ + V((0, 0, h)) for j in range(n_)]; pu += [(6.0, {0.86: 0.70, 0.94: 0.93, 1.0: 1.0}[k_])] * n_
        m.pieces.append(dict(v=pv, f=[[0, 1 + j, 1 + (j + 1) % n_] for j in range(n_)] + [[1 + q * n_ + j, 1 + (q + 1) * n_ + j, 1 + (q + 1) * n_ + (j + 1) % n_, 1 + q * n_ + (j + 1) % n_] for q in (0, 1) for j in range(n_)], col=BR, bone='spl' + s, mat='jelly', fuse=None, thr=180, tint=0.0, uv=pu))
        for k in range(7):
            a = 47 * k + 20 * math.sin(k * 2.3); u = az_dir(a); r = 0.48 + 0.50 * rnd01(k, 5 + sx); z = 0.45 + 0.60 * rnd01(k, 12); b = 0.085 + 0.035 * rnd01(k, 33) if k % 2 == 0 else 0.034 + 0.026 * rnd01(k, 33); d = (u * 0.5 + V((0, 0, 1))).normalized()
            m.shade(tag(m.lathe([(0, -1.0 * b), (0.72 * b, -0.68 * b), (b, 0), (0.72 * b, 0.75 * b), (0.26 * b, 1.7 * b), (0, 2.6 * b)], BRL, 'spd' + s, base=c + u * r + V((0, 0, z)), axis=-d, n=6, thr=180, mat='jelly'), 3, 1.0), lambda q: mix(TOPC, BRL, 0.8))
    # ---- her face
    for sx, s in ((1, 'L'), (-1, 'R')):
        p, n = HB.at(sx * 25, 17, 0.02); look = (n + V((0, -0.35, 0.34))).normalized(); M = basis(look, V((0, 0, 1)).cross(look)); q = lambda x, y, z=0: p + M @ V((x, y, z)); b = 'ey' + s; m.bone(b, p, 'head'); m.bone('lid' + s, p, 'head')
        r = 0.225 if sx > 0 else 0.24
        pc = m.lathe([(0, -0.05), (r, -0.05), (r * 1.04, 0.0), (r * 0.98, 0.035), (r * 0.84, 0.045)], RIND, b, base=p, axis=look, n=18, thr=60, mat='gloss')
        m.shade(m.lathe([(r * 0.86, 0.044), (r * 0.74, 0.050), (r * 0.42, 0.053), (0, 0.056)], FLESH, b, base=p, axis=look, n=18, thr=180, mat='gloss'), lambda v, p=p, r=r: mix(C('#f4f7c8'), C('#a9c94a'), smooth(0.45, 0.8, (v - p).length / r)))
        for k in range(8):                                                 # seeds
            a = math.tau * (k + 0.3) / 8; m.ell(q(0.60 * r * math.cos(a), 0.60 * r * math.sin(a), 0.052), (0.020, 0.038, 0.010), C('#fdf6d8'), b, rot=M @ Matrix.Rotation(a - math.pi / 2, 3, 'Z'), fuse=None, mat='gloss', sub=1)
        m.ell(q(0, 0, 0.056), (0.074, 0.088, 0.022), INK, b, rot=M, fuse=None, mat='gloss', sub=2); m.ball(q(0.03, 0.035, 0.075), 0.016, (1, 1, 1), b, mat='gloss', sub=1)
        # painted lids and lashes
        def lid(u, v, r=r, q=q):
            a = rad(8 + 164 * u); R_ = r * 1.16; y1 = R_ * math.sin(a); y0 = r * (0.46 - 0.10 * math.cos(a) * -1 * 0); return q(R_ * math.cos(a), y0 * 0.6 + (max(y1, y0 * 0.6) - y0 * 0.6) * v, 0.085 - 0.055 * v * v + 0.02 * math.sin(math.pi * u))
        m.sheet(lid, 8, 3, 0.03, lambda u, v: mix(SHAD, C('#3f7a8a'), v), bone='lid' + s, mat='gloss')
        for k in range(4):
            a = rad((28, 52, 78, 106)[k] if sx > 0 else 180 - (28, 52, 78, 106)[k]); d = M @ V((math.cos(a), math.sin(a) * 0.55 - 0.1, 0.55)); o = q(r * 1.05 * math.cos(a), r * 0.30, 0.10)
            m.rope([o, o + d * 0.10, o + d * 0.17 + V((0, 0, 0.07))], [0.022, 0.018, 0.004], INK, w='lid' + s, mat='gloss', n=4, sub=2)
        q0 = [HB.at(sx * a, e, 0.04)[0] for a, e in ((9, 38), (20, 49), (34, 48), (45, 36))]
        m.bone('brow' + s, q0[1], 'head'); m.rope(q0, [0.018, 0.034, 0.028, 0.006], INK, w='brow' + s, mat='gloss', n=5, sub=3)
    MZ = -21; mo = lambda a, e, o=0.05: HB.at(a, MZ + e, o)[0]
    p, n = HB.at(0, MZ, 0.0); m.ell(p, (0.185, 0.06, 0.085), INK, 'mouth', rot=basis(n, (1, 0, 0)) @ Euler((rad(90), 0, 0)).to_matrix(), fuse=None, mat='gloss', sub=2)
    up = [mo(-21, 2), mo(-13, 7, 0.09), mo(-5, 9, 0.11), mo(0, 6.5, 0.10), mo(5, 9, 0.11), mo(13, 7, 0.09), mo(21, 2)]; lo = [mo(-20, 1), mo(-12, -6, 0.09), mo(0, -9.5, 0.12), mo(12, -6, 0.09), mo(20, 1)]
    m.rope(up, [0.012, 0.045, 0.066, 0.050, 0.066, 0.045, 0.012], LIPS, w='head', mat='gloss', n=7, sub=3); m.rope(lo, [0.012, 0.055, 0.080, 0.055, 0.012], LIPS, w=lambda q, x1=abs(lo[0].x): (lambda k: {'jaw': k, 'head': 1 - k})(max(0.0, 1 - (abs(q.x) / x1) ** 3)), mat='gloss', n=7, sub=3)
    m.ball(HB.at(27, -14, 0.03)[0], 0.028, INK, 'head', mat='gloss', sub=1)                                                                      # a beauty spot. it is a peppercorn
    for a in (-6, 6):
        q = mo(a, 5, 0.03); m.slab(q + V((0, 0, -0.03)), (0.075, 0.04, 0.085), CRM, 'head', rot=(0, 0, a), bevel=0.015, sub=0, mat='gloss')
    # ---- pearl onions
    for i in range(17):
        a = -118 + 236 * i / 16; d = az_dir(a); f = max(0.0, math.cos(rad(a))); p = V((d.x * (0.66 + 0.06 * f), 0.08 + d.y * (0.60 + 0.34 * f), 3.15 - 0.09 * f ** 2)); r = 0.072 + 0.026 * f
        m.lathe([(0, -1.0 * r), (0.7 * r, -0.72 * r), (r, 0), (0.75 * r, 0.68 * r), (0.2 * r, 1.0 * r), (0.09 * r, 1.35 * r), (0, 1.4 * r)], ONION, 'torso', base=p, axis=V((0.5 * math.sin(i * 2.2), -0.5, 1)), n=9, thr=180, mat='gloss')
    # ---- the bonnet and the crown
    BA = V((0.12, 0.66, 1)).normalized(); BC = V((0.03, 0.34, 4.02)); BQ = _align(BA); bq = lambda x, y, z: BC + BQ @ V((x, y, z)); m.bone('bonnet', BC, 'root')
    NG = 44

    def frill(u, v):
        a = math.tau * u; r = 0.30 + 0.72 * v + 0.05 * math.sin(a * 11) * smooth(0.45, 1, v); return bq(r * math.cos(a), r * math.sin(a), 0.10 - 0.42 * smooth(0.25, 1.0, v) + 0.075 * math.sin(a * 11 + 0.8) * smooth(0.45, 1, v))
    pc = m.sheet(frill, NG, 7, 0.028, CRM, bone='bonnet', mat='canvas', closed=True)
    v0, f0 = pc['v'], pc['f']; pc['v'], pc['f'], pc['vc'] = [], [], []; pc['thr'] = 180          # gingham: every square its own colour, so the checks stay crisp
    for f in f0:
        q = sum((v0[i] for i in f), Vector()) / len(f) - BC; q = BQ.transposed() @ q; i = int((math.atan2(q.y, q.x) % math.tau) / math.tau * NG); j = int((math.hypot(q.x, q.y) - 0.30) / 0.72 * 7 + 0.02)
        c = RED_ if i % 2 and j % 2 else mix(RED_, CRM, 0.55) if i % 2 or j % 2 else CRM; o = len(pc['v']); pc['v'] += [v0[i] for i in f]; pc['vc'] += [c] * len(f); pc['f'].append([o + i for i in range(len(f))])
    m.torus(bq(0, 0, 0.10), 0.585, 0.034, TW, 'bonnet', rot=BQ, mat='canvas', n=24, m=5)
    for s in (1, -1):
        o = bq(0.22 * s - 0.05, -0.60, 0.09); m.rope([bq(0, -0.61, 0.10), o + V((0.05 * s, -0.08, 0.06)), o + V((0.12 * s, -0.10, -0.04)), bq(0, -0.62, 0.09)], 0.026, TW, w='bonnet', mat='canvas', n=4, sub=2)
        m.rope([bq(0, -0.61, 0.09), o + V((-0.06 * s, -0.10, -0.12)), o + V((0.02 * s, -0.14, -0.30))], [0.026, 0.024, 0.03], TW, w='bonnet', mat='canvas', n=4, sub=2)
    m.lathe([(0.575, 0.06), (0.60, 0.10), (0.60, 0.25), (0.565, 0.30), (0.50, 0.30), (0.47, 0.275), (0.30, 0.275), (0.27, 0.295), (0, 0.30)], LID, 'bonnet', base=BC, axis=BA, n=32, thr=35, mat='brass')
    for k in range(16):                                                    # the rim, prised up tooth by tooth
        a = math.tau * k / 16; o = BQ @ V((math.cos(a), math.sin(a), 0)); tg = BQ @ V((-math.sin(a), math.cos(a), 0)); h = 0.30 + (0.10 if k % 2 else 0.0); L = 0.05 + 0.05 * (k % 3); z = BQ @ V((0, 0, 1))
        b0 = BC + z * 0.22 + o * 0.60
        m.fin([b0 + tg * 0.105, b0 - tg * 0.105, b0 - tg * 0.07 + z * h * 0.6 + o * L, b0 + z * h + o * (L + 0.05), b0 + tg * 0.07 + z * h * 0.6 + o * L], 0.035, LID, 'bonnet', mat='brass')
    m.text('DILL', bq(0, 0.0, 0.306), BQ, 0.27, LIPS, 'bonnet', mat='canvas', font_w=2.2)
    for s, L in ((1, 0.95), (-1, 0.72)):                                    # a sprig of dill in the band
        o = bq(0.50 * s, 0.22, 0.12); d = V((0.75 * s, 0.35, 0.75)).normalized(); tip = o + d * L + V((0.12 * s, 0, -0.10)); m.rope([o, o + d * L * 0.5, tip], [0.03, 0.022, 0.01], DILL, w='bonnet', mat='gloss', n=4, sub=2)
        for k in range(7):
            q = o.lerp(tip, 0.25 + 0.12 * k)
            for j in (1, -1):
                e = (d * 0.6 + V((0, 0, 1)).cross(d) * j + V((0, 0, 0.2 * j))).normalized(); w = 0.30 * (1 - 0.09 * k); m.rope([q, q + e * w * 0.6, q + e * w + V((0, 0, 0.05))], [0.028, 0.024, 0.004], mix(DILL, C('#a8d050'), 0.12 * k), w='bonnet', mat='gloss', n=3, sub=1)

    def alpha(p, n):
        """Which triangles have a bit of the window in them (they are drawn last). Its edge is cut in js/boss-skins.js, pixel by pixel."""
        q = p - BEL[0]; e = V((q.x / BEL[1].x, q.y / BEL[1].y, q.z / BEL[1].z)).length
        return 0.2 if 0.7 < e < 1.3 and math.hypot(math.atan2(q.x, abs(q.y)) / WA, (q.z - WY) / WH) < 1.35 else 1.0
    m.finish = dict(alpha=alpha, emis=(0, 0, 0), rough=0.2)

    # ---------------------------------------------------------------- animation
    PB = ['pk%d' % i for i in range(len(PK))]

    def inner(p, t, lag=(0, 0, 0), amt=1.0, spin=0.0):
        """The little ones bob about inside her, a beat late; the bonnet sits on whatever the head does."""
        ba = p.get('barrel')
        if ba:                                                              # a barrel that tips stands on its rim
            ba[2] += 1.14 * math.hypot(math.sin(rad(ba[3])), math.sin(rad(ba[4])))
        for i, b in enumerate(PB):
            follow(m, p, b, 'torso'); q = p[b]; f = 1 if i % 2 else 2; amt = (0.7 if i < 2 else 1.0) * amt
            q[0] += 0.05 * amt * sn(t, i * 0.21) + lag[0] * (0.6 + 0.12 * i); q[1] += 0.04 * amt * sn(t, i * 0.37 + 0.2) + lag[1] * (0.6 + 0.1 * i); q[2] += 0.07 * amt * sn(t * f, i * 0.29) + lag[2] * (0.6 + 0.12 * i)
            q[3] += 9 * amt * sn(t, i * 0.4); q[4] += 16 * amt * sn(t, i * 0.27) + spin * (1 if i % 2 else -1); q[5] += 14 * amt * sn(t, i * 0.33)
        [p.setdefault(b + s, P(s=0.4)) for b in ('spl', 'spf', 'spd') for s in 'LR']; return p

    def beat(k):
        """How brightly the light in her burns: the shader reads it off the size of the shell. 0 = as usual, 1 = twice that."""
        return {'lit': P(s=1 + 0.12 * k)}

    def hat(p, up=0.0, tip=(0, 0, 0)):
        h = p.get('head') or P(); follow(m, p, 'bonnet', 'head'); q = p['bonnet']
        q[2] += (4.03 - 3.05) * (h[8] - 1) + up; q[3] += tip[0]; q[4] += tip[1]; q[5] += tip[2]; return p

    def lids(k):
        return {'lid' + s: P(loc=(0, -0.02 * k, -0.17 * k), s=(1, 1, 1 + 0.3 * k)) for s in 'LR'}

    def talk(k):
        return {'jaw': P(loc=(0, -0.01 * k, -0.11 * k)), 'mouth': P(loc=(0, 0, -0.045 * k), s=(1 + 0.12 * k, 1, 1 + 1.35 * k))}

    def wob(a, t, f=1):
        return {'hips': P(s=(1 + 0.02 * a * sn(t * f, 0.5), 1 + 0.02 * a * sn(t * f, 0.5), 1 + 0.035 * a * sn(t * f))), 'torso': P(s=(1 + 0.022 * a * sn(t * f, 0.32), 1 + 0.022 * a * sn(t * f, 0.32), 1 + 0.03 * a * sn(t * f, 0.82)))}

    LEAN = 13                                                               # she carries herself leaning back, belly first: whoever looks down on her looks in at the window

    def idle(t):
        bl = max(bump(t, 0.22, 0.25, 0.29), bump(t, 0.70, 0.73, 0.77)); tap = max(0, sn(t * 4)) * smooth(0.45, 0.5, t) * (1 - smooth(0.85, 0.9, t))
        p = merge(wob(1, t), beat(0.35 * bump(t, 0.05, 0.3, 0.6)), {'torso': P(rot=(-LEAN + 1.5 * sn(t, 0.1), 3 * sn(t, 0.2), 4 * sn(t, 0.3))), 'head': P(rot=(0.45 * LEAN + 3 * sn(t, 0.0), -5 * sn(t, 0.12), 6 * sn(t, 0.4))), 'armL': P(rot=(0.9 * LEAN + 2 * sn(t, 0.3), -3 * sn(t), 0)), 'armR': P(rot=(0.9 * LEAN + 2 * sn(t, 0.3), 3 * sn(t), 0)), 'handR': P(rot=(-14 * tap, 0, 0)),
                              'eyL': P(loc=(0.012 * sn(t), 0, 0)), 'eyR': P(loc=(0.012 * sn(t), 0, 0)), 'browR': P(loc=(0, 0, 0.05 * smooth(0.45, 0.5, t) * (1 - smooth(0.85, 0.9, t)))), 'peek': P(loc=(0, 0, 0.03 * sn(t * 2)), rot=(0, 8 * sn(t), 0))}, lids(bl), talk(0.25 * max(0, sn(t * 3)) * bump(t, 0.4, 0.6, 0.9)))
        return hat(inner(p, t), 0.02 * sn(t, -0.1), (2 * sn(t, -0.1), 2 * sn(t, 0.05), 0))
    m.clip('idle', 3.4, idle, True)

    def move(t):                    # she walks the barrel along on its rim, first one side and then the other
        s = sn(t); c = sn(t, 0.25)
        p = merge(wob(1.6, t, 2), {'barrel': P(rot=(4, 9 * s, 13 * c)), 'hips': P(rot=(0, -6 * sn(t, -0.05), 0)), 'torso': P(rot=(3 - LEAN, -9 * sn(t, -0.10), 6 * sn(t, 0.2)), loc=(0.05 * sn(t, -0.1), 0, 0)), 'head': P(rot=(-4 + 0.4 * LEAN, -7 * sn(t, -0.17), 0)),
                                   'armL': P(rot=(0.8 * LEAN - 6 * c, -14 * max(0, s), 0)), 'armR': P(rot=(0.8 * LEAN + 6 * c, 14 * max(0, -s), 0)), 'peek': P(loc=(0, 0, 0.05 * abs(c)), rot=(0, -12 * s, 0))}, lids(0.15), talk(0.15))
        return hat(inner(p, t, (-0.10 * sn(t, -0.15), 0, 0), 0.8), 0.05 * abs(sn(t, -0.1)), (3 * sn(t * 2), -5 * sn(t, -0.2), 0))
    m.clip('move', 1.3, move, True)

    SLAM = [-42.0, -14.0, 46.0, 20.0, 0.0]                                  # arm x, y, forearm x, hand x, forearm z at the bottom of it (looked for below)

    def attack(t):                  # rears up out of the barrel and comes down on you with all of it
        w = seg(t, 0.0, 0.24) * (1 - seg(t, 0.28, 0.41)); k = seg(t, 0.29, 0.41) * (1 - seg(t, 0.62, 1.0)); j = bump(t, 0.40, 0.46, 0.62); r = sn(t * 4) * seg(t, 0.45, 0.5) * (1 - t)
        p = {'barrel': P(rot=(-5 * w + 6 * k, 0, 0)), 'hips': P(rot=(-8 * w + 16 * k, 0, 0), s=(1 - 0.06 * w + 0.05 * k, 1 - 0.06 * w + 0.05 * k, 1 + 0.16 * w - 0.05 * j)), 'torso': P(loc=(0, 0.05 * w - 0.35 * k, 0), rot=(-14 * w + 38 * k, 0, 0), s=(1 - 0.05 * w + 0.08 * j, 1, 1 + 0.12 * w - 0.10 * j + 0.05 * r)),
             'head': P(loc=(0, -0.12 * k, 0.04 * k), rot=(-10 * w - 64 * k - 8 * j, 0, 0)), 'armL': P(rot=(-150 * w + SLAM[0] * k, 10 * w + SLAM[1] * k, 0), s=(1, 1, 1 + 0.35 * k)), 'armR': P(rot=(-150 * w + SLAM[0] * k, -10 * w - SLAM[1] * k, 0), s=(1, 1, 1 + 0.35 * k)), 'foreL': P(rot=(-10 * w + SLAM[2] * k, 0, SLAM[4] * k)), 'foreR': P(rot=(-10 * w + SLAM[2] * k, 0, -SLAM[4] * k)), 'handL': P(rot=(-30 * w + SLAM[3] * k, 0, 0)), 'handR': P(rot=(-30 * w + SLAM[3] * k, 0, 0)),
             'browL': P(loc=(0, 0, -0.07 * (w + k)), rot=(0, 18 * (w + k), 0)), 'browR': P(loc=(0, 0, -0.07 * (w + k)), rot=(0, -18 * (w + k), 0)), 'peek': P(loc=(0, 0, -0.35 * (w + k)))}
        p = merge(p, talk(1.1 * w + 1.5 * k), lids(-0.2 * w - 0.25 * k), {b: P(loc=(0, -0.05 * k, 0.01 * k), s=1 + 0.16 * k) for b in ('eyL', 'eyR')}, beat(0.5 * w + 1.0 * j + 0.3 * k)); late = seg(t, 0.34, 0.50) * (1 - seg(t, 0.62, 0.95))
        p = inner(p, 0, (0, 0.10 * w - 0.20 * late, -0.06 * w + 0.05 * k), 0.0, 40 * j)
        for b in ('pk0', 'pk1'):                                                                 # the two big ones are pressed back by it: there is no room for them under a squashed chest
            tp, tr_ = world_of(m, p, 'torso'); f_ = max(k, 0.5 * w); d = tr_.normalized() @ V((0, 0.30, -0.10)) * f_; p[b][0] += d.x; p[b][1] += d.y + 0.12 * late; p[b][2] += d.z; p[b][6:9] = [1 - 0.18 * f_] * 3
        for sx, s in ((1, 'L'), (-1, 'R')):                                                    # 0.35 s: up fast, out, and flat again
            on = 0.395 < t < 0.99; c = m.bones['spl' + s][0]; at = tuple(V((HIT[sx][0], HIT[sx][1], 0.078)) - c); wide = 0.55 + 0.75 * seg(t, 0.40, 0.60) + 0.45 * seg(t, 0.60, 0.98); u = max(0.0, min(1.0, (t - 0.42) / 0.52))
            for b, a0, a1, b0, b1, h in (('spl', 0.405, 0.53, 0.62, 0.92, 1.45), ('spf', 0.405, 0.53, 0.62, 0.92, 1.45)):
                p[b + s] = P(loc=at, rot=(0, 0, 30 * t), s=(wide, wide, max(0.03, h * seg(t, a0, a1) * (1 - seg(t, b0, b1))))) if on else P(s=0.4)
            p['spd' + s] = P(loc=(at[0], at[1], at[2] - 0.35 + 3.4 * u * (1 - 0.95 * u)), s=(0.5 + 1.1 * u,) * 2 + (1.0,)) if on and u < 0.97 else P(s=0.4)
        return hat(p, 0.05 * w + 0.12 * j, (-6 * w - 10 * k - 24 * bump(t, 0.42, 0.56, 0.90), 0, 5 * k))
    HIT = {1: (0, 0), -1: (0, 0)}
    def off_(q, sx=1):                                                      # how far from flat on the floor in front of her her hand would be
        SLAM[:] = q; hp, hr = world_of(m, attack(0.46), 'handL'); d = hr.normalized() @ V((-0.35, -0.95, 0)).normalized(); return (hp - V((1.36, -1.95, 0.16))).length + 0.25 * (d - V((-0.1, -0.95, -0.25)).normalized()).length + 0.0010 * sum(abs(a - b) for a, b in zip(q, (-42, -14, 46, 20, 0)))
    best = list(SLAM); e = off_(best); st_ = 24.0
    while st_ > 0.5:
        n_ = len(best); tr = [(off_([x + (st_ * g if j == i else 0) for j, x in enumerate(best)]), i, g) for i in range(n_) for g in (1, -1)]; b_ = min(tr)
        if b_[0] < e - 1e-6:
            e = b_[0]; best[b_[1]] += st_ * b_[2]
        else:
            st_ /= 2
    SLAM[:] = best; print('MON slam', [round(x) for x in best], round(e, 3)); tp_ = attack(0.46)                                         # where her palms come down, whatever the arms do
    for sx, s in ((1, 'L'), (-1, 'R')):
        hp, hr = world_of(m, tp_, 'hand' + s); HIT[sx] = tuple(hp + hr @ V((0, -0.16, 0)))
        print('MON palm', s, [round(x, 2) for x in HIT[sx]])
    m.clip('attack', 0.62, attack, False)

    def hit(t):
        k = bump(t, 0.0, 0.2, 0.8); r = sn(t * 3) * (1 - t)
        p = merge({'barrel': P(rot=(-5 * k, 0, 0)), 'hips': P(s=(1 + 0.05 * r, 1 + 0.05 * r, 1 - 0.07 * r)), 'torso': P(rot=(-13 * k, 5 * r, 9 * k), s=(1 + 0.05 * r, 1 + 0.05 * r, 1 - 0.09 * k)), 'head': P(rot=(-12 * k, 0, 9 * k)), 'armL': P(rot=(-34 * k, -30 * k, 0)), 'armR': P(rot=(-34 * k, 30 * k, 0)),
                   'browL': P(loc=(0, 0, 0.08 * k)), 'browR': P(loc=(0, 0, 0.08 * k)), 'peek': P(loc=(0, 0, -0.3 * k))}, talk(0.9 * k), lids(0.5 * k))
        return hat(inner(p, 0, (0, -0.08 * k, 0.05 * r), 0.0, 30 * r), 0.16 * k, (-14 * k, 10 * k, 0))
    m.clip('hit', 0.36, hit, False)

    def cast(t):                    # the Vinegar Bath: arms up, everything in her coming to the boil
        q = sn(t); b = sn(t * 4)
        p = merge(beat(0.7 + 0.3 * sn(t * 4)), {'barrel': P(rot=(1.5 * sn(t * 4), 1.5 * sn(t * 4, 0.25), 0)), 'hips': P(s=(1.05 + 0.02 * b, 1.05 + 0.02 * b, 1.05 - 0.02 * b)), 'torso': P(rot=(-9 + 2 * q, 2 * sn(t * 2), 0), s=(1.05 - 0.02 * b, 1.05 - 0.02 * b, 1.06 + 0.03 * b)), 'head': P(rot=(-9 + 3 * q, 3 * sn(t * 2, 0.2), 0)),
                   'armL': P(rot=(-118 + 5 * q, -46 + 5 * sn(t * 2), 0)), 'armR': P(rot=(-118 - 5 * q, 46 + 5 * sn(t * 2), 0)), 'foreL': P(rot=(-34 + 8 * sn(t * 2, 0.3), 0, 0)), 'foreR': P(rot=(-34 + 8 * sn(t * 2, 0.8), 0, 0)), 'handL': P(rot=(20 * sn(t * 2, 0.4), 0, 0)), 'handR': P(rot=(20 * sn(t * 2, 0.9), 0, 0)),
                   'browL': P(loc=(0, 0, 0.07)), 'browR': P(loc=(0, 0, 0.07)), 'peek': P(loc=(0, 0, 0.06 * abs(b)))}, talk(1.0 + 0.25 * sn(t * 3)), lids(-0.25))
        return hat(inner(p, t, (0, 0, 0.08), 2.4), 0.05 + 0.03 * abs(b), (0, 3 * b, 0))
    m.clip('cast', 1.6, cast, True)

    def rage(t):
        b = sn(t * 4)
        p = merge(wob(2.2, t, 2), beat(0.35 + 0.25 * b), {'barrel': P(rot=(3, 1.4 * b, 0)), 'torso': P(rot=(2, 0, 2 * b)), 'head': P(rot=(6, 2 * b, 0)), 'armL': P(rot=(-16, -16 + 3 * b, 0)), 'armR': P(rot=(-16, 16 + 3 * b, 0)), 'browL': P(loc=(0, 0, -0.07), rot=(0, 18, 0)), 'browR': P(loc=(0, 0, -0.07), rot=(0, -18, 0)), 'peek': P(loc=(0, 0, -0.25))}, talk(0.5 + 0.2 * b), lids(0.12))
        return hat(inner(p, t, amt=1.6), 0.02, (0, 2 * b, 0))
    m.clip('rage', 1.2, rage, True)

    # death: the hoops let go, the staves fall open like a flower, and she goes everywhere. The lid spins down last, on top of
    # what is left of her face, and the little ones slide out onto the floor, delighted.
    LAND = [V((-0.62, -2.02, 0.26)), V((0.42, -2.55, 0.20)), V((-2.05, -0.95, 0.17)), V((2.05, -0.85, 0.17)), V((0.5, 2.0, 0.23)), V((-0.7, 2.1, 0.20))]

    def death(t):
        sw = bump(t, 0.0, 0.14, 0.26); op = seg(t, 0.18, 0.42) ** 1.5; j = bump(t, 0.42, 0.47, 0.56); a = seg(t, 0.20, 0.62); wb = sn(t * 5) * bump(t, 0.35, 0.55, 0.9)
        p = {'core': P(s=(1 + 0.35 * a, 1 + 0.35 * a, 1 - 0.93 * a)), 'spill': P(loc=(0, 0, 0.05 * a), s=(1 + 0.22 * a, 1 + 0.22 * a, 1 - 0.93 * a)), 'hips': P(loc=(0, 0, 0.08 * sw - 1.53 * a), s=(1 + 0.06 * sw + 0.42 * a + 0.04 * wb, 1 + 0.06 * sw + 0.42 * a + 0.04 * wb, 1 + 0.08 * sw - 0.62 * a - 0.04 * wb)),
             'torso': P(loc=(0, -0.10 * a, -0.22 * a), rot=(-8 * sw, 0, 0), s=(1 + 0.14 * a, 1 + 0.14 * a, 1 - 0.42 * a)), 'head': P(loc=(0, -0.14 * a, -0.42 * a), rot=(-14 * sw - 22 * a, 0, 6 * a), s=(1 + 0.02 * a, 1 + 0.02 * a, 1 + 0.35 * a)),
             'armL': P(rot=(-70 * sw - 20 * a, -30 * sw + 26 * a, 0)), 'armR': P(rot=(-70 * sw - 20 * a, 30 * sw - 26 * a, 0)), 'browL': P(loc=(0, 0, 0.08 * sw)), 'browR': P(loc=(0, 0, 0.08 * sw)), 'peek': P(loc=tuple(az_dir(CR) * 1.45 * op + V((0, 0, -0.88 * op))), rot=(-84 * op, 0, 20 * op))}; p.update({b + s: P(s=0.02) for b in ('spl', 'spf', 'spd') for s in 'LR'})
        for i in range(18):                                                 # flat on their backs, each its own way
            d = 0.014 * ((i * 7) % 9); o = seg(t, 0.16 + d, 0.40 + d) ** 1.8; az = i * 20 + 2; g = rnd01(i, 4); p['st%d' % i] = P(loc=tuple(az_dir(az) * (0.10 + 0.34 * g) * o), rot=lift(az, -(90 + 3 * g) * o + 5 * j, (g - 0.5) * 26 * o))
        f = seg(t, 0.20, 0.62); place(m, p, 'label', (-1.25, -3.05, 0.10 + 1.1 * 4 * f * (1 - f) * 0.4), Quaternion((0, 0, 1), rad(-16)) @ Quaternion((1, 0, 0), rad(-88 * f)) @ Quaternion((0, 0, 1), rad(30 * f)), f)
        for i, z in enumerate((0.24, 0.80, 1.38)):
            f = seg(t, 0.14 + 0.03 * (2 - i), 0.36 + 0.03 * i) ** 1.7; p['hoop%d' % i] = P(loc=(0.12 * i * f, -0.10 * i * f, -(z - 0.12 - 0.05 * i) * f), rot=(4 * i * f, -5 * i * f + 6 * j, 20 * f), s=(1 + 0.22 * f, 1 + 0.22 * f, 1))
        p = merge(p, talk(1.1 * sw + 0.5 * a), lids(-0.3 * sw + 0.9 * seg(t, 0.55, 0.8))); inner(p, t, amt=0.0)
        for i, b in enumerate(PB):
            f = seg(t, 0.26 + 0.03 * i, 0.60 + 0.03 * i); follow(m, p, b, 'torso', f, (LAND[i], Quaternion((0, 0, 1), rad(50 * i - 120)) @ Quaternion((1, 0, 0), rad(-88))))
            p[b][2] += 0.75 * 4 * f * (1 - f) * 0.5 + 0.10 * max(0, sn(t * 4, i * 0.3)) * seg(t, 0.66, 0.7) * (1 - seg(t, 0.9, 1.0)); p[b][6:9] = [1 + 0.24 * min(1.0, 3 * f)] * 3          # (out of the brine: js/boss-skins.js goes by the size)
        hat(p); q = p['bonnet']; f = seg(t, 0.16, 0.74); q[2] = (1 - f) * q[2] + f * (1.16 - 4.03) + 1.1 * 4 * f * (1 - f) * 0.55; q[1] = (1 - f) * q[1] + f * 0.42; q[3] = (1 - f) * q[3] + 6 * f; q[4] = (1 - f) * q[4] + 25 * f + 10 * sn(t * 6) * seg(t, 0.72, 0.76) * (1 - seg(t, 0.8, 0.98)); q[5] = 540 * f
        return p
    m.death_floor = 0.035                                                                          # her planks, arms and little ones lie on the floor and in the puddle, not through them
    m.clip('death', 2.2, death, False)
