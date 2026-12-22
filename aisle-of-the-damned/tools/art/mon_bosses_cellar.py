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


def hood(m, p, look, r, col, bone, open_=0.5, tilt=0.0, up=(0, 0, 1), n=10, mat='skin', k=1.16):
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
            if not jelly and not x['name'].startswith('aotd_foil'):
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
            tr = sorted((ix[k:k + 3] for k in range(0, len(ix), 3)), key=lambda t: 0 if uv[t[0]][0] > 0.5 else 1 if min(al[i] for i in t) > 0.99 else 2)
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


def foil(m, fn, nu, nv, size, bone, paint, skin=None, keep=None, thick=0.022, thr=55):
    """A sheet of kitchen foil. fn(u, v) -> point, u round and v up; size: (width, length) in metres, which is how big the creases
    of js/boss-skins.js are on it; paint(u, v, p) -> rgb; keep(p, n) -> False drops a face nobody can see."""
    pc = m.sheet(fn, nu, nv, thick, lambda u, v: (u, v, 0.0), bone=bone, mat='foil', thr=thr)
    off = 1.7 * len(m.pieces); q = pc['vc']; pc['uv'] = [(u * size[0] + off, v * size[1] + off) for u, v, _ in q]; pc['vc'] = [paint(u, v, p) for (u, v, _), p in zip(q, pc['v'])]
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
    LIMB = C('#7c432c'); LIMBL = C('#a8694a'); LIMBD = C('#3f2119'); SOIL = C('#2b1a12'); FOIL = C('#c3cad6'); FOILD = C('#66718b'); SOCK = C('#3a2030'); BUT = C('#ffcf3a'); BUTL = C('#ffe88a'); GOLDC = C('#ffc93a'); WOODR = C('#8e2f22'); STEELC = C('#a9b0b8')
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
        c = mix(SK, SKL, 0.55 * smooth(-0.1, 0.6, nz(p, 1.3, 40)))
        c = mix(c, SKD, 0.7 * smooth(0.15, 0.6, nz(p, 1.7, 12)))
        c = mix(c, GREEN, 0.65 * smooth(0.25, 0.75, nz(p, 0.8, 88) + 0.35 * (p.z - 2.4)))
        c = mix(c, SKL, 0.8 * smooth(0.50, 0.62, nz(p, 6.0, 3)))                      # lenticels
        return c
    body = [m.ell(q, r, SK, 'spud', rot=rot, sub=3, mat='skin') for q, r, rot in parts]
    BUMPS = ((96, 34, 0.34, -0.1), (150, 10, 0.42, -0.14), (-128, 30, 0.40, -0.12), (62, 8, 0.26, -0.08), (-150, -10, 0.4, -0.12), (40, 58, 0.26, -0.06), (184, 44, 0.32, -0.08), (54, -8, 0.30, -0.06), (-54, -8, 0.30, -0.06))
    F = Lump(B.c, parts + [(B.at(az, el, o)[0], (r, r, r), None) for az, el, r, o in BUMPS])                        # the body with its bumps on: what the foil lies on
    for (az, el, r, o) in BUMPS:
        body.append(m.ell(B.at(az, el, o)[0], r, SK, 'spud', mat='skin'))
    for az, el, r, o in ((31, -46, 0.40, -0.13), (24, -66, 0.30, -0.10), (114, -46, 0.36, -0.14)):      # where he comes out through the foil
        body.append(m.ell(B.at(az, el, o)[0], r, SK, 'spud', mat='skin'))
    n0, nn = B.at(0, 12, 0.02)
    body.append(m.ell(n0 + V((0, -0.06, -0.02)), (0.25, 0.30, 0.22), SKL, 'spud', mat='skin')); body.append(m.ell(n0 + V((0.03, -0.30, -0.10)), (0.20, 0.17, 0.18), SKL, 'spud', mat='skin'))      # the nose is a smaller potato
    # every eye: (az, el, radius, how far open, look offset x, z)
    MAIN = [('eR', -22, 31, 0.32, 0.95), ('eL', 23, 29, 0.25, 0.70)]
    SMALL = [(3, 53, .17, .85), (-52, 40, .16, .75),                                                                     # four big ones in front, the rest small; none below them, so the face can breathe
             (38, 50, .10, .9), (51, 33, .11, .7), (-42, 58, .08, .6), (50, 15, .07, .9), (62, 58, .09, .6), (17, 63, .06, 1), (-68, 24, .07, .9), (69, 30, .06, 1), (-7, 66, .06, 1),
             (82, 16, .10, .8), (88, 42, .15, .6), (-86, 30, .15, .8), (-88, 60, .10, .8), (108, 62, .09, .7), (112, 24, .10, .8), (-114, 14, .10, .9),
             (178, 31, .21, .85), (150, 47, .15, .7), (-152, 45, .13, .8), (149, 17, .12, .9), (-150, 14, .15, .7), (174, 7, .09, 1), (-128, 34, .12, .8), (128, 34, .10, .9), (-176, 57, .10, .7)]      # and this many behind: nobody creeps up on him
    EY = []
    for nm, az, el, r, op in MAIN:
        p, n = B.at(az, el, -0.06); EY.append((nm, p, n, r, op, az, el))
    for i, (az, el, r, op) in enumerate(SMALL):
        p, n = B.at(az, el, -0.25 * r); EY.append(('e%02d' % i, p, n, r, op, az, el))
    for nm, p, n, r, op, az, el in EY:
        m.bone(nm, p, 'spud')
        body.append(m.ell(p - n * r * 0.55, r * 1.62, SK, 'spud', mat='skin'))         # the swelling an eye sits in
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
    m.share['a'] = 3500
    # ---- the eyes
    for nm, p, n, r, op, az, el in EY:
        big = r > 0.2; look = (n + V((0, -0.35 if abs(az) < 100 else 0, 0.10))).normalized(); w = mix(WHT, C('#efe3b4'), 0.35 * ((int(az * 7) % 3) / 2))
        peeper(m, p, look, r, nm, IRIS, w, VEIN, pupil=0.30 if big else 0.46, ring=0.50 if big else 0.62, n=16 if r > 0.25 else 12 if big else 9 if r > 0.13 else 7)
        m.shade(hood(m, p, look, r, SK, 'spud', open_=op, tilt=0.25 * math.sin(az), n=12 if big else 8 if r > 0.13 else 6), lambda q: mix(SK, SKD, 0.35))
        # the lid is always there, a little smaller than the eyeball: shut the eye (shrink the ball) and what is left is a closed lid
        lid = m.lathe([(0.91 * r * math.sin(rad(x)), 0.91 * r * math.cos(rad(x))) for x in (112, 72, 34)] + [(0, 0.91 * r)], SK, 'spud', base=p, axis=look, n=14 if big else 8 if r > 0.13 else 6, thr=180, mat='skin')
        lu = V((0, 0, 1)); lu = (lu - look * lu.dot(look)).normalized(); ls = look.cross(lu); m.shade(lid, lambda q, p=p, lu=lu, r=r: mix(mix(SK, SKL, 0.45 * smooth(-0.2, 0.7, (q - p).dot(lu) / r)), SOCK, 0.7 * smooth(-0.25, -0.8, (q - p).dot(lu) / r)))
        if r > 0.14:
            m.rope([p + (look * math.cos(rad(x)) + ls * math.sin(rad(x)) - lu * (0.32 - 0.20 * (x / 62) ** 2)).normalized() * 0.925 * r for x in (-62, -30, 0, 30, 62)], [0.01 * r, 0.05 * r, 0.06 * r, 0.05 * r, 0.01 * r], SOCK, w='spud', mat='skin', n=4, sub=1)
        if big:
            m.ball(p + look * r * 0.92 + V((r * 0.32, 0, r * 0.38)), r * 0.13, (1, 1, 1), nm, mat='gloss', sub=1)
    # brows: bristling root hairs
    for sx, nm, az0, el0 in ((1, 'browL', 24, 44), (-1, 'browR', -24, 51)):
        for k in range(5):
            f = k / 4; a0, _ = B.at(sx * (9 + 7 * k), el0 - 3 + 5 * math.sin(f * 3), 0.05); d = (V((sx * (0.25 + 0.8 * f), -0.55, 0.5 - 0.15 * f))).normalized()
            m.rope([a0, a0 + d * 0.14, a0 + d * 0.30 + V((sx * 0.05, 0, -0.06 + 0.05 * k))], [0.062, 0.05, 0.008], mix(ROOTL, ROOT, 0.25 * k), w=nm, mat='bark', n=5, sub=2)
    # ---- mouth: a grumbling lip and what teeth are left
    jw = [m.tube([B.at(MA * s, ml(s) - 3, 0.03)[0] for s in (-1.1, -0.6, 0, 0.6, 1.1)], [0.07, 0.115, 0.135, 0.115, 0.07], SK, 'jaw', fuse='jaw', mat='skin'), m.ell(B.at(0, -31, -0.10)[0], (0.42, 0.22, 0.20), SK, 'jaw', fuse='jaw', mat='skin')]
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
            m.shade(m.rope(pts, [r * 0.7, r * 1.15, r * 1.1, r * 0.85, r * 0.6, r * 0.42, r * 0.26, 0.006], c, w=MC[sx], mat='bark', n=6, sub=2), lambda q, c=c, e=e: mix(mix(c, ROOT, 0.35 * smooth(0, 0.6, nz(q, 5))), ROOTD, 0.92 * smooth(0.10, 0.44, (q - e).z)))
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
    m.shade(bu, lambda q: mix(BUT, BUTL, smooth(0.1, 0.4, (q - top).dot(tn)))); m.share['butter'] = 950
    for i in range(12):
        az = i * 30 + 11 * math.sin(i * 2.1); b0, bn = B.at(az, 66 + 6 * math.sin(i * 1.7), -0.02); L = 0.46 + 0.22 * math.sin(i * 2.9); o = az_dir(az); bn_ = 'spr%d' % (i % 4)
        if i < 4:
            m.bone(bn_, top, 'spud')
        if abs(((az + 180) % 360) - 180) < 24:
            L *= 0.5
        pts = [b0, b0 + bn * L * 0.4 + o * 0.08, b0 + bn * L * 0.7 + o * 0.30 + V((0, 0, 0.12)), b0 + bn * L * 0.8 + o * 0.42 + V((0, 0, 0.30 * (1 + 0.5 * math.sin(i)))), b0 + bn * L * 0.75 + o * (0.42 + 0.20 * math.sin(i * 2.3)) + V((o.y, -o.x, 0)) * 0.22 * math.cos(i * 1.9) + V((0, 0, 0.46 * (1 + 0.5 * math.sin(i))))]
        m.shade(m.rope(pts, [0.078, 0.056, 0.046, 0.042, 0.036], SPR, w=bn_, mat='skin', n=6, sub=2), lambda q, a=b0, L=L: mix(VIO, SPR, smooth(0.0, 0.35, (q - a).length)))
        for k in (0, 1):                                                                                                # little leaves at the tip
            t = pts[-1]; d = (o * (0.5 - k) + V((o.y, -o.x, 0)) * (0.6 - 1.2 * k) + V((0, 0, 0.6))).normalized()
            m.shade(m.rope([t - d * 0.03, t + d * 0.09, t + d * 0.17], [0.03, 0.05, 0.006], GREEN, w=bn_, mat='skin', n=4, sub=1), lambda q: C('#86b03a'))
        pts2 = [b0 + bn * 0.02, b0 + bn * 0.10 + o * 0.06]; m.rope(pts2 + [pts2[-1] + o * 0.12 + V((0, 0, 0.05))], [0.06, 0.05, 0.01], VIO, w=bn_, mat='skin', n=5, sub=1)

    # ---- the robe of state: kitchen foil. It hugs him, in long pleats that run up from where it is gathered underneath, and has
    # torn in two places over the years, where there has come to be more of him than of it
    RIM = lambda az: -37 + 15 * smooth(20, 80, abs(((az + 180) % 360) - 180)) + 9 * smooth(110, 170, abs(((az + 180) % 360) - 180))
    TEAR = (34, 116)

    def silver(u, v, p, burn=0.0):
        c = mix(C('#aeb4be'), C('#dfe3e8'), smooth(-0.3, 0.5, nz(p, 2.1, 9)))
        return mix(c, C('#5b3014'), 0.75 * burn * smooth(0.05, 0.40, nz(p, 2.6, 61)))

    def pleat(i, k, n):
        """Out on the even columns, in on the odd ones, no two alike; flat where the sticker is."""
        return (0.085 * (0.35 + rnd01(i, k)) if i % 2 == 0 else -0.045 * rnd01(i, k, 2)) if 0 < i < n else 0.05
    for a0, a1, nu, k in ((TEAR[0], TEAR[1], 12, 3), (TEAR[1], TEAR[0] + 360, 38, 11)):
        def cup(u, v, a0=a0, a1=a1, nu=nu, k=k):
            i, j = int(round(u * nu)), int(round(v * 8)); w = 0.0 if i in (0, nu) else 0.75 * (rnd01(i, k, 5) - 0.5) / nu; g = (1.5 + 12 * smooth(0.12, 1.0, v) + (5 * (rnd01(j, k, i) - 0.5) if 0 < j else 0))
            az = (a0 + g) + (a1 - a0 - 2 * g) * (u + w); el = -86 + (RIM(az) + 86) * v ** 0.82 * (1 + (0.05 * (rnd01(i, k, 7) - 0.5) if j == 8 else 0)); flat = smooth(34, 22, abs(((az - 171 + 180) % 360) - 180)) * smooth(-70, -58, el)
            out = 0.035 + (1 - flat) * pleat(i, k, nu) * smooth(0.0, 0.4, v) * smooth(1.05, 0.80, v) + 0.05 * flat + (0.13 * smooth(0.25, 0.9, v) if i in (0, nu) else 0) 
            return F.at(az, el, out)[0]
        foil(m, cup, nu, 8, (2.3 * (a1 - a0) / 90, 1.5), 'body', silver, keep=lambda p, n: n.dot(p - V((0.02, 0.1, 1.7))) > 0 or p.z > 1.50)
    # gathered up behind and twisted shut, like a sweet
    tb = F.at(186, -72, -0.03)[0]; td = V((-0.12, 0.92, -0.10)).normalized(); TB = basis(td, (1, 0, 0)); m.bone('tail', tb, 'body')

    def knot(u, v):
        i, j = int(round(u * 14)), int(round(v * 6)); a = math.tau * u * 0.999 + 2.2 * v; r = (0.27, 0.15, 0.085, 0.095, 0.16, 0.25, 0.33)[j] * (1 + (0.26 if i % 2 else -0.22) * smooth(0.25, 1.0, v)); q = TB @ V((math.cos(a) * r, math.sin(a) * r * 0.8, 0))
        return tb + q + td * (0.66 * v + (0.12 * (rnd01(i, 91) - 0.5) if j == 6 else 0)) + V((0, 0, 0.16 * v * v))
    foil(m, knot, 14, 6, (1.3, 0.9), 'tail', silver)
    # the flaps it was opened by. (azimuth, length, kind, half width, which way it starts and ends up pointing: 90 = up, 0 = out)
    # A collar turned down in front; behind him three torn sheets of a cape, no two the same height
    PET = [(7, 0.60, 'd', 21, 48, -100), (-33, 0.78, 'd', 22, 50, -92), (-70, 0.66, 's', 19, 62, -64), (62, 0.74, 'd', 20, 52, -90), (93, 0.66, 's', 15, 66, -50),
           (139, 1.62, 'u', 19, 86, -35), (178, 0.92, 'c', 18, 74, -70), (-139, 2.35, 'u', 20, 88, -60), (-103, 1.20, 'c', 16, 80, -30)]
    for i, (az, L, kind, hw, th0, th1) in enumerate(PET):
        up = kind in 'uc'; nu, nv = (8, 9) if kind == 'u' else (8, 7) if up else (7, 6); base = F.at(az, RIM(az), 0.05)[0]; bn = 'pet%d' % i; m.bone(bn, base, 'body'); o0 = az_dir(az)
        path = [(0.0, 0.0, rad(th0))]
        for k in range(36):
            r_, z_, _ = path[-1]; th = rad(th0 + (th1 - th0) * ((k + 0.5) / 36) ** (2.6 if up else 1.3)); path.append((r_ + math.cos(th) * L / 36, z_ + math.sin(th) * L / 36, th))

        def pet(u, v, az=az, L=L, hw=hw, i=i, nu=nu, nv=nv, up=up, path=path):
            ci, j = int(round(u * nu)), int(round(v * nv)); R = lambda k: rnd01(ci, j, i, k) - 0.5; s = u * 2 - 1
            if j == nv:
                v *= 1 + (0.42 if up else 0.17) * R(4) - 0.16 * s * s
            v = min(1.0, max(0.0, v * 0.93)); a = az + hw * (1.18 - 0.30 * v - 0.28 * v ** 3) * (s + (0.10 * R(5) if 0 < ci < nu else 0)); r_, z_, th = path[int(v * 36)]; o = az_dir(a); n = o * -math.sin(th) + V((0, 0, math.cos(th)))
            f = ((0.050 if ci % 2 else -0.040) * (1.7 * rnd01(ci, i, 8)) + 0.03 * R(1)) * smooth(0, 0.25, v) + (0.16 if up else -0.05) * s * s * v + 0.05 * math.sin(v * 7 + i) * v
            return F.at(a, RIM(a) - 5 * (1 - smooth(0, 0.2, v)), 0.10 - 0.05 * smooth(0, 0.3, v))[0] + o * r_ + V((0, 0, z_)) + n * f
        W = 2.1 * hw / 57.3 * 1.35
        if up:
            m.bone('cap%d' % i, base + o0 * path[18][0] + V((0, 0, path[18][1])), bn)
            sk = lambda p, b=base, n_=bn, c='cap%d' % i, L=L: (lambda h: {'body': 1 - smooth(0.0, 0.16, h), n_: smooth(0.0, 0.16, h) * (1 - smooth(0.35, 0.65, h)), c: smooth(0.35, 0.65, h)})(max(0.0, (p.z - b.z) / L + 0.35 * max(0.0, (p - b).dot(o0)) / L))
        else:
            sk = lambda p, b=base, n_=bn: (lambda h: {'body': 1 - h, n_: h})(smooth(0.02, 0.28, max(0.0, (p - b).length - 0.40)))
        foil(m, pet, nu, nv, (W, L), bn, lambda u, v, p: silver(u, v, p, smooth(0.6, 1.0, v)), skin=sk)
    # the sticker he has never been told about
    SA = 171; so = lambda x, y, o: F.at(SA + math.degrees(x / 1.30), -36 + math.degrees(y / 1.34), 0.112 + o)[0]
    st = [so(0, 0, 0.012)] + [so((0.27 if k % 2 else 0.33) * 1.42 * math.cos(math.tau * k / 24), (0.27 if k % 2 else 0.33) * 0.96 * math.sin(math.tau * k / 24), 0.0) for k in range(24)]
    bm = bmesh.new(); vs = [bm.verts.new(p) for p in st]
    for k in range(24):
        bm.faces.new((vs[0], vs[1 + (k + 1) % 24], vs[1 + k]))
    outw = az_dir(SA); bm.normal_update()
    if sum((f.normal.dot(outw) for f in bm.faces)) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    m.pieces.append(dict(v=[v.co.copy() for v in bm.verts], f=[[v.index for v in f.verts] for f in bm.faces], col=C('#ff7a1a'), bone='body', mat='gloss', fuse=None, thr=60, tint=0.0)); bm.free()
    for t, y, h, c in (('REDUCED', 0.10, 0.098, C('#fffbe8')), ('2 for 1', -0.085, 0.15, C('#fff04a'))):
        pc = m.text(t, (0, y, 0), Matrix.Identity(3), h, c, 'body', mat='gloss', font_w=2.0)
        pc['v'] = [so(v.x, v.y, 0.022) for v in pc['v']]

    # ---- arms: potato root, dark and earthy, knotted at the joints; potatoes for fists
    ridges = lambda p, n: 0.030 * nz(p, 3.0, 21) + 0.014 * nz(p, 7, 5) - 0.018 * smooth(0.55, 1.0, abs(math.sin(9 * (p.z + 0.6 * p.y + 0.5 * abs(p.x)) + 2 * nz(p, 1.6, 4)))) - 0.034 * smooth(0.62, 0.98, abs(math.sin(23 * p.z + 9 * math.hypot(abs(p.x) - 0.66, p.y) + 2 * nz(p, 2.0, 14)))) * smooth(0.95, 0.7, p.z) * smooth(0.02, 0.10, p.z)
    m.disp('arm', ridges)
    limb = lambda p: mix(mix(mix(LIMB, LIMBL, 0.7 * smooth(0.0, 0.6, nz(p, 2.4, 17))), LIMBD, 0.6 * smooth(0.05, 0.6, nz(p, 3.3, 33))), SOIL, 0.9 * smooth(0.42, 0.05, p.z + 0.12 * nz(p, 4, 9)))
    fist = lambda p: mix(flesh(p), LIMB, 0.45)

    def knob(p, d, r, bone, sprout=0):
        """A nodule, and sometimes the shoot that has started out of it."""
        p, d = V(p), V(d).normalized(); m.shade(m.ball(p, (r, r, r * 0.8), LIMBL, bone, mat='skin', rot=_align(d), sub=1), lambda q: mix(LIMBL, limb(q), 0.4))
        if sprout:
            e = p + d * r * 0.6; m.shade(m.rope([e, e + d * sprout * 0.5, e + d * sprout * 0.8 + V((0, 0, sprout * 0.35))], [r * 0.45, r * 0.34, r * 0.10], SPR, w=bone, mat='skin', n=5, sub=2), lambda q, e=e: mix(VIO, SPR, smooth(0, 0.6 * sprout, (q - e).length)))
    for sx, s in ((1, 'L'), (-1, 'R')):
        sh, el, ha = SH[sx], EL[sx], HA[sx]
        core = [sh + V((-sx * 0.2, 0, 0)), sh.lerp(el, 0.5) + V((sx * 0.10, 0, 0.12)), el, el.lerp(ha, 0.5) + V((sx * 0.05, 0, -0.02)), ha + V((0, 0.16, 0))]
        m.shade(m.tube(core, [0.24, 0.17, 0.21, 0.165, 0.13], LIMB, bones=['arm' + s, 'arm' + s, 'fore' + s, 'fore' + s], fuse='arm', mat='skin'), limb)
        m.shade(m.ell(sh + V((sx * 0.02, 0, 0.02)), (0.33, 0.34, 0.31), SK, 'arm' + s, fuse='arm', mat='skin'), fist); m.shade(m.ell(el, (0.24, 0.24, 0.23), LIMB, 'fore' + s, fuse='arm', mat='skin'), limb)
        knob(sh.lerp(el, 0.45) + V((sx * 0.20, -0.10, 0.20)), (sx * 0.5, -0.5, 1), 0.075, 'arm' + s, 0.24); knob(el + V((sx * 0.20, 0.08, 0.06)), (sx, 0.3, 0.3), 0.085, 'fore' + s)
        ca = el.lerp(ha, 0.30) + V((sx * 0.03, 0, -0.01)); cd = (ha - el).normalized(); CB = basis(cd, (0, 0, 1))                      # the cuff: the end of the roll, folded over twice

        def cuff(u, v, ca=ca, cd=cd, CB=CB, sx=sx):
            i, j = int(round(u * 15)), int(round(v * 4)); a = math.tau * u * 1.04; r = (0.215, 0.235, 0.25, 0.305, 0.35)[j] * (1 + (0.12 if i % 2 else -0.10) * (0.5 + rnd01(i, 31 + sx)) * smooth(0, 0.6, v) + 0.03 * u); q = CB @ V((math.cos(a) * r, math.sin(a) * r, 0))
            return ca + q + cd * (0.34 * v * (1 + (0.35 * (rnd01(i, 57 + sx) - 0.5) if j == 4 else 0)))
        foil(m, cuff, 15, 4, (1.5, 0.42), 'fore' + s, silver)
    # right hand: three thick fingers and a thumb wrapped round the sceptre, with daylight between them; left: one raised to make a point
    rh = HA[-1]; g = rh + V((-0.02, -0.18, 0)); tilt = Euler((rad(4), rad(-7), 0), 'XYZ').to_matrix(); S = lambda x, y, z: g + tilt @ V((x, y, z)); fr = lambda a, z, r: S(r * math.cos(rad(a)), r * math.sin(rad(a)), z)
    m.shade(m.ell(rh + V((-0.01, 0.10, 0.0)), (0.21, 0.17, 0.27), SK, 'handR', fuse='arm', mat='skin'), fist)

    def finger(pts, rr, b, kn=(0.40, 0.70), hair=2, up=(0, 0, 1)):
        """A root that has learned to be a finger: knuckles, creases either side of them, a tip that goes on into a thread, a few root hairs."""
        pc = m.rope(pts, rr, LIMBL, w=b, mat='skin', n=7, sub=4 if b == 'handL' else 3); n = 7; k = (len(pc['v']) - 2) // n; cs = []; ctr = [sum((pc['v'][i * n + j] for j in range(n)), Vector()) / n for i in range(k)]
        L = [0.0]
        for i in range(1, k):
            L.append(L[-1] + (ctr[i] - ctr[i - 1]).length)
        for i in range(k):
            s = L[i] / L[-1]; g_ = 1 + sum(0.26 * math.exp(-((s - q) / 0.050) ** 2) - 0.17 * (math.exp(-((s - q - 0.10) / 0.032) ** 2) + math.exp(-((s - q + 0.10) / 0.032) ** 2)) for q in kn)
            cr_ = max(math.exp(-((s - q - d) / 0.034) ** 2) for q in kn for d in (0.10, -0.10)); hi = max(math.exp(-((s - q) / 0.05) ** 2) for q in kn)
            for j in range(n):
                p = pc['v'][i * n + j]; pc['v'][i * n + j] = ctr[i] + (p - ctr[i]) * g_ * (1 + 0.05 * math.sin(i * 1.9 + j * 2.3)); c = mix(mix(LIMBL, limb(p), 0.5), SKL, 0.42 * hi); c = mix(c, LIMBD, 0.85 * cr_); cs.append(mix(c, mix(SPR, VIO, 0.35), 0.75 * smooth(0.86, 1.0, s)))
        pc['vc'] = cs + [mix(LIMBL, LIMBD, 0.5)] * (len(pc['v']) - len(cs))
        for h in range(hair if b == 'handL' else 0):
            i = int(k * (0.30 + 0.33 * h)); d = (pc['v'][i * n + (3 * h + 1) % n] - ctr[i]).normalized(); o_ = ctr[i] + d * rr[1] * 0.9; t_ = (ctr[min(k - 1, i + 1)] - ctr[i]).normalized()
            m.rope([o_, o_ + d * 0.07 + t_ * 0.03, o_ + d * 0.10 + t_ * 0.10], [0.012, 0.008, 0.002], ROOTL, w=b, mat='bark', n=3, sub=1)
    for j, z in enumerate((0.19, -0.02, -0.23)):
        finger([fr(130, z * 0.8, 0.25), fr(172, z, 0.225), fr(222, z - 0.015, 0.18), fr(268, z - 0.02, 0.175), fr(315, z, 0.165), fr(358, z + 0.03, 0.15)], [0.085, 0.100, 0.080, 0.086, 0.060, 0.012], 'handR', kn=(0.30, 0.63), hair=1)
    finger([fr(62, 0.10, 0.27), fr(15, 0.22, 0.26), fr(-35, 0.34, 0.20), fr(-90, 0.385, 0.18), fr(-130, 0.38, 0.17)], [0.10, 0.100, 0.082, 0.078, 0.014], 'handR', kn=(0.42,), hair=1)
    lh = HA[1]; m.shade(m.ell(lh, (0.25, 0.27, 0.20), SK, 'handL', fuse='arm', mat='skin'), fist)
    for (x, z, L, up) in ((-0.17, 0.05, 0.42, -0.25), (0.00, 0.10, 0.68, 0.75), (0.18, 0.02, 0.42, -0.20)):
        d = V((x * 1.1, -1, up)).normalized(); a = lh + V((x, -0.14, z)); finger([a - d * 0.08, a + d * L * 0.35 + V((0, 0, 0.04)), a + d * L * 0.68 + V((0, 0, 0.03 if up > 0.3 else -0.01)), a + d * L + V((0.02, 0, 0.05 if up > 0.3 else -0.15))], [0.098, 0.088, 0.078, 0.012], 'handL')
    finger([lh + V((-0.16, 0.02, 0.0)), lh + V((-0.33, -0.08, 0.05)), lh + V((-0.40, -0.24, 0.12)), lh + V((-0.36, -0.40, 0.17))], [0.10, 0.09, 0.080, 0.014], 'handL', kn=(0.52,), hair=1)
    m.share['arm'] = 1950
    # ---- legs: two stout taproots with great splayed toes, still wearing the field
    for sx, s in ((1, 'L'), (-1, 'R')):
        hip, ft = m.bones['leg' + s][0], m.bones['foot' + s][0]
        m.shade(m.tube([hip + V((-sx * 0.10, 0, 0.12)), hip.lerp(ft, 0.45) + V((sx * 0.05, -0.05, 0)), ft + V((0, 0.02, 0.02))], [0.37, 0.33, 0.30], LIMB, bones=['leg' + s, 'leg' + s], fuse='arm', mat='skin'), limb)
        m.shade(m.ell(hip.lerp(ft, 0.40) + V((sx * 0.03, -0.18, 0.02)), (0.21, 0.17, 0.17), LIMBL, 'leg' + s, fuse='arm', mat='skin'), limb)                  # a knee, of sorts
        for k, az in enumerate((-50, -6, 38, 118, 205)):
            d = az_dir(az * sx if k < 3 else az); L = (0.62, 0.74, 0.66)[k] if k < 3 else 0.42; m.shade(m.tube([ft + V((0, 0, -0.01)), ft + d * L * 0.55 + V((0, 0, -0.03)), ft + d * L * 0.82 + V((0, 0, -0.10)), ft + d * L + V((sx * 0.03, 0, -0.19))], [0.25, 0.17, 0.13, 0.045], LIMB, bone='foot' + s, fuse='arm', mat='skin'), limb)
        knob(ft + V((sx * 0.24, -0.20, 0.20)), (sx, -0.8, 0.4), 0.08, 'leg' + s, 0.17); knob(ft + V((-sx * 0.14, -0.30, 0.13)), (-sx * 0.4, -1, 0.2), 0.06, 'foot' + s)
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
        c = mix(STEELC, dark(STEELC, 0.62), smooth(0.0, 0.5, nz(p, 5, 3))); c = mix(c, C('#d9dee4'), 0.8 * smooth(0.62, 0.8, abs(math.sin(41 * p.x + 23 * p.z + 9 * nz(p, 3)))) * smooth(0.1, 0.4, nz(p, 7, 77)))      # scratches
        return mix(c, GRIME, 0.85 * smooth(0.10, 0.45, nz(p, 4.0, 21) + 0.5 * smooth(0.95, 0.72, (p - g).dot(ax))))
    for sx in (1, -1):
        tag(m.shade(m.rope([S(0, 0, 0.70), S(sx * 0.06, 0, 0.92), S(sx * 0.30, 0, 1.10), S(sx * HW * 0.98, 0, 1.30), Q(sx * HW, 0)], [0.066, 0.060, 0.052, 0.050, 0.058], STEELC, w='masher', mat='foil', n=7, sub=3), steel), -9)
    zz = []; NW = 6
    for i in range(NW + 1):                                                                     # the wire, snaking back and forth
        x = HW - 2 * HW * i / NW; y = HD if i % 2 else -HD
        zz += [Q(x, -y * 0.90 if i else 0), Q(x, y * 0.90 if i < NW else 0)] if i in (0, NW) else [Q(x + 0.035, -y * 0.90), Q(x, 0), Q(x - 0.035, y * 0.90)]
    wire = m.rope(zz, 0.056, STEELC, w='masher', mat='foil', n=6, sub=2); PN = Q(0, 0, 1) - Q(0, 0, 0)
    for i, v in enumerate(wire['v']):                                                            # pressed flat: a strip, with an edge to catch the light
        h = (v - Q(0, 0)).dot(PN); wire['v'][i] = v - PN * h * 0.25
    wire['thr'] = 50; tag(m.shade(wire, steel), -9)
    ms = [m.ell(Q(x, y, z), (a, b_, c_), MASH, 'masher', rot=tilt @ Matrix.Rotation(TP, 3, 'X'), fuse='mash', mat='skin') for x, y, z, a, b_, c_ in ((-0.26, 0.24, 0.06, 0.24, 0.17, 0.10), (0.02, 0.33, 0.07, 0.20, 0.13, 0.11), (0.30, 0.26, 0.02, 0.13, 0.12, 0.07), (-0.40, -0.02, 0.01, 0.075, 0.15, 0.055))]
    for x, y, L in ((-0.32, 0.02, 0.20), (-0.10, 0.12, 0.30), (0.28, 0.14, 0.17), (-0.42, -0.22, 0.24)):
        q = Q(x, y); ms.append(m.tube([q, q + V((0, -0.02, -L * 0.6)), q + V((0, -0.02, -L))], [0.080, 0.042, 0.060], MASH, 'masher', fuse='mash', mat='skin'))
    m.shade(ms, lambda q: mix(mix(C('#dcb769'), C('#fff6d2'), smooth(-0.06, 0.14, (q - Q(0, 0)).dot(PN))), C('#c39a4a'), 0.35 * smooth(0, 0.6, nz(q, 6))))
    m.box(Q(-0.16, 0.24, 0.175), (0.19, 0.16, 0.08), BUTL, 'masher', rot=tilt @ Euler((TP + 0.12, -0.1, 0.5)).to_matrix(), bevel=0.025, mat='gloss'); m.share['mash'] = 800
    for a, z in ((200, 0.84), (320, 0.90), (70, 0.80)):                                         # and what never came off in the wash
        m.shade(m.ell(S(0.07 * math.cos(rad(a)), 0.07 * math.sin(rad(a)), z), (0.05, 0.045, 0.07), MASH, 'masher', fuse=None, mat='skin', sub=1), lambda q: GRIME)

    # ---------------------------------------------------------------- animation
    EN = [e[0] for e in EY]

    def eyes(t, f=1.0, amp=1.0, open_=1.0, look=(0, 0)):
        """Every eye looks where it likes and blinks when it likes: a blink folds the eyeball flat into its socket."""
        p = {}
        for i, b in enumerate(EN):
            ph = (i * 0.381966) % 1.0; k = max(bump((t * f + ph) % 1.0, 0.40, 0.43, 0.47), bump((t * f + ph * 1.7) % 1.0, 0.80, 0.83, 0.86) if i % 3 == 0 else 0)
            a = 13 if i < 2 else 20; sx = sn(t * f, ph); st = 1 if sx > 0.35 else -1 if sx < -0.35 else sx / 0.35                       # glances, not drifts
            p[b] = P(rot=(look[0] + a * 0.5 * amp * sn(t * f, ph * 2.3), 0, look[1] + a * amp * st), s=(open_ * (1 - 0.2 * k), open_ * (1 - 0.2 * k), max(0.06, open_ * (1 - k))))
        p['monocle'] = P()
        return p

    def pets(a, fl=0.0, t=0.0, lag=0.0):
        """a: how far the collar and cape swing up and out; the tops of the cape, and the twist behind, come after (lag)."""
        p = {}
        for i, (az, L, k, hw, *_) in enumerate(PET):
            p['pet%d' % i] = P(rot=lift(az, a * (0.4 if k in 'uc' else 1.0) + fl * sn(t, i * 0.21)))
            if k in 'uc':
                p['cap%d' % i] = P(rot=lift(az, -0.6 * lag - 0.5 * a + 1.3 * fl * sn(t, i * 0.21 - 0.16)))
        p['tail'] = P(rot=(0.5 * a + lag * 0.4 + 0.8 * fl * sn(t, 0.1), 0, 1.6 * fl * sn(t, 0.35)))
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
                     {b: v for b, v in eyes(t, 1, 0.6).items() if b != 'monocle'}, pets(17 * hop(-0.10) - 9 * land(-0.04), 0, t, 16 * land(-0.12)), spr(5, t, 2, -10 * h + 13 * l2), tash(13 * hop(-0.08) - 9 * l2, None, 26 * hop(-0.16) - 14 * land(-0.10)))

    def attack(t):                  # MASH. up, over, down
        w = seg(t, 0.0, 0.24) * (1 - seg(t, 0.29, 0.42)); k = seg(t, 0.30, 0.42) * (1 - seg(t, 0.62, 1.0)); j = bump(t, 0.40, 0.46, 0.68)
        return merge({'body': P(loc=(0.05 * w - 0.05 * k, 0.16 * w - 0.34 * k, 0.05 * w - 0.10 * j), rot=(-13 * w + 17 * k, 5 * w - 3 * k, -16 * w + 20 * k)), 'spud': P(s=(1 - 0.03 * w + 0.07 * j, 1 - 0.03 * w + 0.07 * j, 1 + 0.06 * w - 0.10 * j)), 'jaw': P(rot=(22 * w + 14 * k, 0, 0)),
                      'armR': P(rot=(-92 * w - 42 * k, -8 * w + 6 * k, 0)), 'foreR': P(rot=(-26 * w + 4 * k, 0, 0)), 'handR': P(rot=(18 * w + 128 * k, 0, 0)), 'armL': P(rot=(24 * w - 26 * k, 20 * w, 0)), 'foreL': P(rot=(-20 * w + 20 * k, 0, 0)),
                      'butter': P(loc=(0, 0.05 * w - 0.10 * j, 0.16 * bump(t, 0.40, 0.50, 0.70)), rot=(-8 * w + 14 * j, 0, 6 * j)), 'browL': P(loc=(0, -0.02, -0.07 * (w + k)), rot=(0, 16 * (w + k), 0)), 'browR': P(loc=(0, -0.02, -0.09 * (w + k)), rot=(0, -16 * (w + k), 0))},
                     eyes(0.1, 1, 0.3, 1 + 0.18 * max(w, k)), pets(-6 * w + 20 * j), spr(0, 0, 1, -16 * w + 26 * j), tash(-14 * w + 18 * j, None, -26 * w + 38 * j))

    def hit(t):
        k = bump(t, 0.0, 0.22, 1.0); r = sn(t * 3) * (1 - t)
        return merge({'body': P(loc=(0, 0.14 * k, 0), rot=(-9 * k, 5 * r, 7 * k)), 'spud': P(s=(1 + 0.05 * k, 1 + 0.05 * k, 1 - 0.07 * k)), 'jaw': P(rot=(20 * k, 0, 0)), 'armR': P(rot=(-12 * k, -6 * k, 0)), 'armL': P(rot=(-34 * k, 20 * k, 0)), 'handR': P(rot=(-12 * k, 0, 0)),
                      'butter': P(loc=(0, 0.05 * k, 0.14 * k), rot=(-12 * k, 10 * k, 0)), 'browL': P(loc=(0, 0, 0.08 * k)), 'browR': P(loc=(0, 0, 0.08 * k))},
                     eyes(0.1, 1, 0.4, 1 - 0.55 * k), {'eR': P(s=1.6)}, {'monocle': P(loc=(0, -0.10 * k, 0.04 * k), rot=(20 * k, 0, 14 * k))}, pets(12 * k), spr(0, 0, 1, -24 * r), tash(20 * k, None, 26 * r))

    def cast(t):                    # Starch Burst: he swells, every eye bulges, the finger goes up
        q = sn(t); sh = sn(t * 5)
        return merge({'body': P(loc=(0, 0.04, 0), rot=(-10 + 1.5 * q, 0.8 * sh, 4 * q)), 'spud': P(s=(1.02 + 0.015 * sh, 1.02 + 0.015 * sh, 1.05 + 0.02 * q)), 'jaw': P(rot=(20 + 7 * sn(t * 3), 0, 0)),
                      'armR': P(rot=(-48 + 3 * q, -14, 0)), 'foreR': P(rot=(-16, 0, 0)), 'handR': P(rot=(44 + 3 * sn(t * 3), 0, 0)), 'armL': P(rot=(-86 + 4 * q, 24, 0)), 'foreL': P(rot=(-22 + 6 * sn(t * 2), 0, 0)), 'handL': P(rot=(30 + 9 * sn(t * 2, 0.3), 0, 0)),
                      'butter': P(loc=(0, 0, 0.03 + 0.03 * abs(sh)), rot=(0, 3 * sh, 0)), 'browL': P(loc=(0, 0, 0.08)), 'browR': P(loc=(0, 0, 0.08))},
                     eyes(t, 2, 0.8, 1.26 + 0.05 * sh), {'eR': P(s=0.9)}, pets(12, 5, t * 2), spr(8, t, 3, 6), tash(10 + 4 * sn(t * 3), None, 16 + 8 * sn(t * 3, -0.1)))

    def rage(t):
        sh = sn(t * 5)
        return merge(idle(t), {'body': P(rot=(5, 1.3 * sh, 0)), 'jaw': P(rot=(10 + 4 * sh, 0, 0)), 'browL': P(loc=(0, 0, -0.07), rot=(0, 15, 0)), 'browR': P(loc=(0, 0, -0.08), rot=(0, -15, 0)), 'armR': P(rot=(-20, 0, 2 * sh)), 'handR': P(rot=(10, 0, 0))}, {b: P(s=1.15 + 0.04 * sh) for b in EN[1:]}, pets(6, 3, t * 3), tash(-6 + 3 * sh))

    # death: every eye flies open, he sits down hard, and the foil falls open flat all round him. Dinner is served. The butter
    # slides over his brow, the masher and the monocle drop beside him, and the eyes shut one by one, the big one last
    ORDER = sorted(EN, key=lambda b: (b == 'eR', rnd01(EN.index(b), 77)))
    MX = V((-0.52, -0.80, 0.02)).normalized(); MY = V((0, 0, 1)); MQ = Matrix((MY.cross(MX), MX.cross(MY.cross(MX)), MX)).transposed().to_quaternion() @ tilt.to_quaternion().inverted()
    LOOK = V(MM.col[2]); GQ = LOOK.rotation_difference(V((0.10, -0.12, 1)).normalized())

    def death(t):
        fl = bump(t, 0.0, 0.09, 0.26); a = seg(t, 0.20, 0.40) ** 1.7; j = bump(t, 0.38, 0.43, 0.56); lean = seg(t, 0.36, 0.60); wob = sn(t * 7) * (1 - seg(t, 0.18, 0.26)) * seg(t, 0.02, 0.08); op = seg(t, 0.38, 0.62)
        p = {'body': P(loc=(0, 0.10 * a, 0.10 * fl - 0.46 * a), rot=(-6 * fl - 15 * lean, 6 * wob + 7 * lean, 0)), 'spud': P(s=(1 + 0.03 * fl + 0.05 * a + 0.07 * j, 1 + 0.05 * a + 0.07 * j, 1 + 0.06 * fl - 0.09 * a - 0.09 * j)), 'jaw': P(rot=(26 * fl + 15 * lean, 0, 0)),
             'armR': P(rot=(-50 * fl + 14 * lean, -46 * lean, 0)), 'foreR': P(rot=(-20 * fl + 30 * lean, 0, 0)), 'handR': P(rot=(10 * fl + 14 * lean, 0, 0)), 'armL': P(rot=(-70 * fl + 14 * lean, -20 * fl + 46 * lean, 0)), 'foreL': P(rot=(26 * lean, 0, 0)), 'handL': P(rot=(16 * lean, 0, 0)),
             'butter': P(loc=(0.05 * seg(t, 0.5, 0.9), 0.05 * fl - 0.62 * seg(t, 0.50, 0.92) ** 1.4, 0.12 * fl + 0.18 * j - 0.17 * seg(t, 0.52, 0.92) ** 1.8), rot=(27 * seg(t, 0.5, 0.92), 6 * seg(t, 0.5, 0.92), 8 * op)), 'browL': P(loc=(0, 0, 0.10 * fl - 0.05 * lean)), 'browR': P(loc=(0, 0, 0.10 * fl - 0.05 * lean))}
        for sx, b in ((1, 'L'), (-1, 'R')):                                                     # the legs go out from under him
            k = seg(t, 0.17, 0.36); p['leg' + b] = P(loc=(sx * 0.10 * k, -0.78 * k, -0.47 * k + 0.22 * bump(t, 0.17, 0.29, 0.40)), rot=(-84 * k, 0, sx * 16 * k)); p['foot' + b] = P(rot=(66 * k + 12 * sn(t * 5, 0.25 * sx) * k * (1 - seg(t, 0.55, 0.8)), 0, 0))
        for i, (az, L, k, *_) in enumerate(PET):
            o = seg(t, 0.37 + 0.02 * (i % 4), 0.60 + 0.03 * (i % 4)) ** 1.5; p['pet%d' % i] = P(rot=lift(az, 16 * fl + 22 * j - {'u': 100, 'c': 80, 's': 30, 'd': 16}[k] * o))
        p = merge(p, spr(0, 0, 1, 14 * wob + 16 * j - 44 * lean), {'spr%d' % i: P(s=(1, 1, 1 - 0.38 * lean)) for i in range(4)}, tash(16 * fl + 14 * j - 6 * lean, None, 20 * fl - 34 * lean))
        for i, b in enumerate(ORDER):
            t0 = 0.50 + 0.40 * i / len(ORDER) + (0.03 if b == 'eR' else 0); sc = 1 + 0.35 * fl; k = seg(t, t0, t0 + 0.05); p[b] = P(s=(sc * (1 - 0.2 * k), sc * (1 - 0.2 * k), max(0.05, sc * (1 - k))))
        f = seg(t, 0.24, 0.50) ** 1.6; place(m, p, 'masher', (-2.02, -0.95, 0.42 + 0.10 * bump(t, 0.48, 0.54, 0.62)), MQ, f)
        f = seg(t, 0.20, 0.44) ** 1.8; place(m, p, 'monocle', (0.98, -2.25, 0.07 + 0.20 * bump(t, 0.43, 0.50, 0.58)), Quaternion((0, 0, 1), rad(200 * f)) @ GQ, f)
        return p
    for nm, dur, fn, lp in (('idle', 3.6, idle, True), ('move', PACE['T'], move, True), ('attack', 0.62, attack, False), ('hit', 0.36, hit, False), ('death', 2.4, death, False), ('cast', 1.6, cast, True), ('rage', 1.2, rage, True)):
        m.clip(nm, dur, fn, lp)


# ------------------------------------------------------------------ mama_brine
# Mama Brine: a matron of pure pickling brine who has outgrown her barrel and will not hear a word about it. She overflows the
# rim with her hands on her hips, in a gingham jar-cover for a bonnet and the jar's own lid for a crown (the opener bent its
# teeth up into points), a string of pearl onions at her throat and pickle slices for eyes. The little ones are still inside
# her, floating about with their faces to the glass. The barrel has cracked with her temper and glows through every seam.

def gherkin(m, c, ax, L, r, bone, col=None, up=(0, -1, 0), face=True, bonnet=None, mood=1, k=0, rim=False):
    """A baby pickle: warty, bent, with a small face on the side that looks along `up`."""
    G = col or C('#2c6117'); c = V(c); ax = V(ax).normalized(); f = V(up); f = (f - ax * f.dot(ax)).normalized(); s = ax.cross(f)
    prof = [(0, -0.5), (0.55, -0.44), (0.92, -0.26), (1.0, 0.0), (0.95, 0.22), (0.62, 0.42), (0, 0.5)]
    pc = m.lathe([(x * r, z * L) for x, z in prof], G, bone, base=c, axis=ax, n=9, thr=180, mat='gloss')
    for i, v in enumerate(pc['v']):
        h = (v - c).dot(ax) / L; pc['v'][i] = v + f * (0.35 * r * (4 * h * h - 0.5)) + (v - c - ax * h * L) * 0.10 * math.sin(i * 2.7)
    m.shade(pc, lambda q: mix(mix(G, C('#9fca4a'), 0.75 * smooth(-0.2, -0.5, (q - c).dot(ax) / L)), dark(G, 0.55), 0.5 * smooth(0.1, 0.6, nz(q, 9, k * 3))))
    if rim:                                                                    # a hull turned inside out: from anywhere, only its edge shows
        hull = m.lathe([(x * r * 1.0 + 0.021, z * (L + 0.03)) for x, z in prof[1:-1]], C('#dcef86'), bone, base=c, axis=ax, n=9, thr=180, mat='gloss'); hull['f'] = [q[::-1] for q in hull['f']]
        for i, v in enumerate(hull['v']):
            h = (v - c).dot(ax) / L; hull['v'][i] = v + f * (0.35 * r * (4 * h * h - 0.5))
    for i in range(6):
        a = i * 2.4 + k; h = -0.34 + 0.13 * i; d = f * math.cos(a) + s * math.sin(a)
        if d.dot(f) < 0.55:
            m.ball(c + ax * h * L + d * r * 0.93, r * 0.17, light(G, 0.12), bone, mat='gloss', sub=0)
    if face:
        m.shade(m.ell(c + ax * 0.09 * L + f * r * 0.36, (r * 0.80, r * 0.64, L * 0.25), light(G, 0.4), bone, rot=Matrix((s, -f, ax)).transposed(), fuse=None, mat='gloss', sub=2), lambda q: C('#c6e272'))
        for sx in (1, -1):
            e = c + ax * 0.17 * L + s * sx * r * 0.42 + f * r * 0.74
            m.ball(e, r * 0.30, C('#fbf8e6'), bone, mat='gloss', sub=1); m.ball(e + f * r * 0.21, r * 0.16, C('#14100c'), bone, mat='gloss', sub=1)
        a0 = c - ax * 0.05 * L + f * r * 0.92
        if not mood:                                                           # oh no
            m.ell(a0 - ax * r * 0.10 - f * r * 0.02, (r * 0.20, r * 0.10, r * 0.27), C('#14100c'), bone, rot=Matrix((s, -f, ax)).transposed(), fuse=None, mat='gloss', sub=1)
        else: m.rope([a0 + s * r * 0.36 + ax * r * 0.14 * mood, a0 - ax * r * 0.10 * mood + f * r * 0.05, a0 - s * r * 0.36 + ax * r * 0.14 * mood], [r * 0.05, r * 0.09, r * 0.05], C('#14100c'), w=bone, mat='gloss', n=4, sub=2)
    if bonnet:
        m.lathe([(r * 0.98, 0.30 * L), (r * 0.85, 0.40 * L), (r * 0.45, 0.52 * L), (0, 0.55 * L)], bonnet, bone, base=c, axis=ax, n=8, thr=180, mat='canvas')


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
    J = dict(mat='jelly'); BEL = (V((0, -0.08, 2.40)), V((1.09, 1.09, 0.64)))
    BD = [((0, 0.06, 1.84), (1.29, 1.23, 0.32)), (BEL[0], BEL[1]), ((0, 0.12, 2.86), (0.84, 0.64, 0.36))]
    for (c, r), b in zip(BD, ('hips', 'torso', 'torso')):
        m.ell(c, r, BR, b, sub=3, fuse='j', **J)
    m.ell((0, 0.05, 3.55), (0.70, 0.62, 0.60), BR, 'head', rot=(-12, 0, 0), sub=3, fuse='j', **J); m.ell((0, -0.06, 3.30), (0.64, 0.54, 0.34), BR, 'head', sub=3, fuse='j', **J)
    for sx in (1, -1):
        m.ell(HB.at(sx * 38, -14, -0.12)[0], (0.27, 0.25, 0.25), BR, 'head', fuse='j', **J)
    p, n = HB.at(0, 0, -0.02); m.ell(p, (0.11, 0.13, 0.10), BR, 'head', fuse='j', **J)
    for i, (az, L, r) in enumerate(((-10, 0.30, 0.16), (-62, 0.34, 0.15), (-88, 0.68, 0.19), (70, 0.60, 0.18), (94, 0.36, 0.15), (126, 0.7, 0.19), (168, 0.45, 0.17), (-150, 0.66, 0.18), (-118, 0.32, 0.15))):      # spilling over the rim
        d = az_dir(az); q = [O + d * 1.10 + V((0, 0, 1.92)), O + d * 1.36 + V((0, 0, 1.74)), O + d * (RB(1.74 - L) + 0.17) + V((0, 0, 1.74 - L * 0.6)), O + d * (RB(1.74 - L) + 0.16) + V((0, 0, 1.74 - L))]
        m.tube(q, [r * 1.3, r, r * 0.62, r * 0.8], BR, 'spill', fuse='j', **J); m.ell(q[-1], r * 0.95, BR, 'spill', fuse='j', **J)
    for a0, a1, z0, r in ((21, 17, 0.58, 0.115), (28, 33, 0.74, 0.075)):     # and out of the crack, over the splinters and down
        q = [O + az_dir(a0) * 1.06 + V((0, 0, z0 + 0.12)), O + az_dir(a0) * (RB(z0) + 0.13) + V((0, 0, z0)), O + az_dir((a0 + a1) / 2) * (RB(0.36) + 0.17) + V((0, 0, z0 * 0.55)), O + az_dir(a1) * (RB(0.1) + 0.18) + V((0, 0, 0.10)), O + az_dir(a1) * 1.44 + V((0, 0, 0.03))]
        m.shade(m.tube(q, [r * 1.3, r, r * 0.75, r * 1.1, r * 1.9], BR, 'barrel', fuse='pud', **J), lambda q: mix(MID, TOPC, 0.7))
    for i in range(12):                                                    # and pooling round her feet
        a = i * 30 + 10 * math.sin(i * 3.3); r = 1.28 + 0.16 * math.sin(i * 2.1) + (0.34 if 4 < a < 44 else 0); m.ell(O + az_dir(a) * r + V((0, 0, 0.05)), (0.42 + 0.08 * math.sin(i * 1.3), 0.36, 0.065), BR, 'root', fuse='pud', **J)
    m.share['pud'] = 900
    DEEP, MID, TOPC = C('#2f520c'), C('#6f9014'), C('#adc428'); SH = {sx: V((sx * 0.84, 0.10, 2.86)) for sx in (1, -1)}; EL = {sx: V((sx * 1.60, 0.24, 2.38)) for sx in (1, -1)}; HA = {sx: V((sx * 1.36, -0.62, 2.06)) for sx in (1, -1)}
    drip = lambda q0, L, r, bone, sw=0.0: [m.tube([q0, q0 + V((sw * 0.4, 0, -L * 0.45)), q0 + V((sw, 0, -L * 0.82))], [r * 1.25, r * 0.60, r * 0.55], BR, bone, fuse='j', **J), m.ell(q0 + V((sw, 0, -L)), (r * 0.85, r * 0.85, r * 1.1), BR, bone, fuse='j', **J)]
    SHAWL = [m.tube([(1.00, 0.06, 2.92), (0.84, -0.44, 2.88), (0.46, -0.78, 2.81), (-0.06, -0.88, 2.76), (-0.50, -0.77, 2.82), (-0.84, -0.44, 2.87), (-1.00, 0.06, 2.92)], [0.12, 0.14, 0.115, 0.14, 0.105, 0.135, 0.12], BR, 'torso', fuse='j', n=10, sub=4, **J),
             m.tube([(1.02, 0.06, 2.96), (0.78, 0.62, 2.84), (0, 0.90, 2.74), (-0.78, 0.62, 2.84), (-1.02, 0.06, 2.96)], [0.13, 0.17, 0.17, 0.17, 0.13], BR, 'torso', fuse='j', n=10, sub=4, **J)]
    for x, L, r in ((-0.68, 0.26, 0.085), (-0.24, 0.17, 0.07), (0.13, 0.30, 0.095), (0.55, 0.20, 0.075), (0.80, 0.30, 0.08)):                                # its hem has run
        SHAWL += drip(V((x, -0.98 * math.sqrt(1 - (x / 1.14) ** 2) - 0.01, 2.74 + 0.16 * x * x)), L, r, 'torso')
    for x, L, r in ((-0.55, 0.30, 0.09), (0.10, 0.24, 0.085), (0.62, 0.36, 0.09)):
        SHAWL += drip(V((x, 0.93 * math.sqrt(1 - (x / 1.14) ** 2), 2.70)), L, r, 'torso')
    LIMBS = []
    for sx, s in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + s, SH[sx], 'torso'); m.bone('fore' + s, EL[sx], 'arm' + s); m.bone('hand' + s, HA[sx], 'fore' + s); sh, el, ha = SH[sx], EL[sx], HA[sx]
        aw = chain([(V((sx * 0.46, 0.10, 2.86)), 'torso'), (sh + V((sx * 0.14, 0, -0.04)), 'arm' + s), (el, 'arm' + s)]); ew = chain([(sh.lerp(el, 0.5), 'arm' + s), (el, 'fore' + s), (ha, 'fore' + s)])
        LIMBS += [m.skin(m.ell(sh + V((sx * 0.02, 0, -0.02)), (0.42, 0.42, 0.40), BR, fuse='j', sub=3, rot=(0, sx * 25, 0), **J), aw),                                              # shoulder: it starts well inside her and hangs
                  m.skin(m.tube([V((sx * 0.35, 0.10, 2.84)), sh, sh.lerp(el, 0.55) + V((0, 0, 0.02)), el], [0.36, 0.38, 0.32, 0.27], BR, fuse='j', n=12, **J), aw),
                  m.skin(m.ell(sh.lerp(el, 0.56) + V((0, 0.02, -0.13)), (0.30, 0.27, 0.30), BR, fuse='j', rot=(0, sx * 32, 0), **J), aw),                                                  # the heavy underside of a cook's arm
                  m.skin(m.ell(el, (0.27, 0.29, 0.27), BR, fuse='j', **J), ew), m.skin(m.tube([el, el.lerp(ha, 0.35) + V((sx * 0.05, 0, -0.02)), el.lerp(ha, 0.72) + V((sx * 0.03, 0, 0)), ha], [0.26, 0.275, 0.205, 0.17], BR, fuse='j', n=12, **J), ew)]
        fd = (ha - el).normalized(); w0 = el.lerp(ha, 0.80)
        for t_, r_, k_ in ((0.80, 0.185, 0.058), (0.91, 0.165, 0.045)):                                                                                                      # the folds of a wrist
            LIMBS.append(m.torus(el.lerp(ha, t_) + V((sx * 0.02, 0, 0)), r_, k_, BR, 'fore' + s, rot=_align(fd), mat='jelly', n=16, m=8)); LIMBS[-1]['fuse'] = 'j'
        SHAWL += [m.tube([V((sx * 0.66, -0.10, 3.04)), V((sx * 1.02, -0.20, 2.98)), V((sx * 1.24, -0.22, 2.74))], [0.13, 0.15, 0.10], BR, 'arm' + s, fuse='j', **J), m.tube([V((sx * 0.66, 0.22, 3.04)), V((sx * 1.04, 0.32, 2.96)), V((sx * 1.22, 0.34, 2.72))], [0.13, 0.15, 0.10], BR, 'arm' + s, fuse='j', **J)]
        for q0, L, r, b in ((V((sx * 1.25, -0.23, 2.72)), 0.24, 0.085, 'arm'), (V((sx * 1.23, 0.36, 2.70)), 0.30, 0.085, 'arm'), (sh.lerp(el, 0.72) + V((0, 0.05, -0.30)), 0.26, 0.09, 'arm'), (el + V((0, 0.10, -0.20)), 0.42, 0.105, 'fore'), (el.lerp(ha, 0.42) + V((sx * 0.04, 0, -0.20)), 0.24, 0.075, 'fore'), (el.lerp(ha, 0.66) + V((0, 0, -0.16)), 0.15, 0.055, 'fore')):
            LIMBS += drip(q0, L, r, b + s, sx * 0.02)
        m.ell(ha + V((0, -0.04, 0)), (0.23, 0.23, 0.17), BR, 'hand' + s, fuse='arm', **J); m.ell(ha - fd * 0.10, (0.165, 0.165, 0.165), BR, 'hand' + s, fuse='arm', **J)
        for k in range(4):                                                 # four short fingers, spread on the rim, a drop at the end of each
            d = V((-sx * (-0.35, 0.30, 0.86, 1.0)[k], (-0.95, -0.95, -0.52, 0.22)[k], -0.10)).normalized(); q = ha + V((0, -0.04, 0)) + d * 0.17; L = (0.30, 0.36, 0.35, 0.27)[k]
            m.tube([q, q + d * L * 0.30 + V((0, 0, 0.03)), q + d * L * 0.55 + V((0, 0, 0.035)), q + d * L + V((0, 0, -0.05)), q + d * (L + 0.035) + V((0, 0, -0.17))], [0.095, 0.074, 0.088, 0.062, 0.03], BR, bone='hand' + s, fuse='arm', **J); m.ell(q + d * (L + 0.04) + V((0, 0, -0.21)), (0.045, 0.045, 0.06), BR, 'hand' + s, fuse='arm', **J)
            if sx > 0 and k == 1:                                          # her wedding ring: a slice of red onion. Mr Brine is in here somewhere
                e = q + d * L * 0.48 + V((0, 0, 0.03)); R_ = _align(d); m.torus(e, 0.104, 0.026, C('#fbeef6'), 'handL', rot=R_, mat='gloss', n=14, m=6); m.torus(e + d * 0.022, 0.114, 0.016, C('#9b2a6a'), 'handL', rot=R_, mat='gloss', n=14, m=5)
    m.share['j'] = 9300; m.share['arm'] = 1300; m.voxel = {'j': 0.040, 'arm': 0.029, 'pud': 0.03}; m.wsmooth = 5

    def runny(p, n):
        """Brine never hangs smooth: slow lumps, long runs down whatever is steep, a dimple at each elbow."""
        d = 0.022 * nz(p, 2.4, 5) + 0.030 * (1 - abs(n.z)) * nz(V((p.x * 1.6, p.y * 1.6, p.z * 0.35)), 3.2, 11) * (0.25 if 2.05 < p.z < 2.70 and abs(p.x) < 0.95 else 1.0) * (0.3 if p.z > 3.15 else 1.0)
        for sx in (1, -1):
            d -= 0.075 * math.exp(-((p - EL[sx] - V((sx * 0.20, -0.12, 0.13))).length / 0.10) ** 2)
        return d
    m.disp('j', runny)
    HEADS = [((0, 0.05, 3.55), (0.70, 0.62, 0.60)), ((0, -0.06, 3.30), (0.64, 0.54, 0.34))]

    def tone(q):
        """Light sits on top of her and drains out underneath: at the rim, in the folds, under the chin."""
        if q.z > 3.02:
            L = sorted(((V(((q.x - c[0]) / r[0], (q.y - c[1]) / r[1], (q.z - c[2]) / r[2])).length, i) for i, (c, r) in enumerate(HEADS))); f, i = L[0]; c, r = HEADS[i]
            k = smooth(-0.55, 0.75, V(((q.x - c[0]) / r[0] ** 2, (q.y - c[1]) / r[1] ** 2, (q.z - c[2]) / r[2] ** 2)).normalized().z); col = mix(mix(DEEP, MID, smooth(0.0, 0.5, k)), TOPC, smooth(0.45, 1.0, k))
            return mix(col, BRL, 0.35 * smooth(3.55, 4.0, q.z))
        if q.z <= 1.85:                                                     # the spill: dark where it leaves her, bright in the drop
            return mix(mix(DEEP, MID, 0.45), mix(MID, TOPC, 0.65), smooth(1.78, 0.9, q.z))
        return mix(MID, TOPC, 0.30 + 0.35 * smooth(-0.2, 0.5, nz(q, 1.6, 3)))
    limbt = lambda q: mix(mix(MID, TOPC, 0.5 + 0.5 * smooth(-0.4, 0.5, nz(V((q.x, q.y, q.z * 0.45)), 3.0, 8))), DEEP, 0.55 * smooth(0.10, 0.50, nz(V((q.x, q.y, q.z * 0.4)), 4.2, 40)))
    m.shade([p for p in m.pieces if p['mat'] == 'jelly' and p['fuse'] == 'j'], tone); m.shade([p for p in m.pieces if p['mat'] == 'jelly' and p['fuse'] == 'arm'] + LIMBS, limbt); m.shade(SHAWL, lambda q: mix(mix(MID, TOPC, 0.75), BRL, 0.35 * smooth(0, 0.5, nz(q, 3, 19))))
    # ---- the light in her: a shell turned inside out, so it is always behind the little ones wherever you stand (js/boss-skins.js lights it)
    m.bone('lit', BEL[0], 'torso'); pc = tag(m.ball(BEL[0], tuple(x * 0.95 for x in BEL[1]), CORE, 'lit', mat='jelly', sub=3), 1); pc['f'] = [f[::-1] for f in pc['f']]
    # ---- the little ones
    PINK = C('#e8a0b0')
    PK = [((-0.40, -0.58, 2.46), (0.35, 0.1, 1), .74, .215, None, 1), ((0.42, -0.56, 2.49), (-0.45, 0.1, 1), .70, .205, CRM, 1), ((0.02, -0.80, 2.27), (1, 0, 0.22), .62, .17, None, -1), ((-0.80, -0.28, 2.34), (0.25, 0, 1), .46, .135, PINK, 0),
          ((0.82, -0.24, 2.34), (-0.3, 0, 1), .46, .135, None, 0), ((-0.34, 0.54, 2.42), (0.4, 0, 1), .66, .19, None, 1), ((0.40, 0.54, 2.36), (-0.6, 0, 1), .54, .16, PINK, 1)]
    for i, (c, ax, L, r, bn, mood) in enumerate(PK):
        c = V(c); m.bone('pk%d' % i, c); gherkin(m, c, ax, L, r, 'pk%d' % i, C('#3d8420'), up=(0, -1 if c.y < 0 else 1, 0.35), bonnet=bn, mood=mood, k=i)
    c = O + az_dir(23) * 1.18 + V((0, 0, 1.06)); m.bone('peek', c, 'barrel'); gherkin(m, c, (0.12, 0, 1), 0.76, 0.215, 'peek', up=az_dir(16), k=9)              # this one has found the crack
    # ---- what flies up where her hands come down (kept folded away inside the barrel until then)
    for sx, s in ((1, 'L'), (-1, 'R')):
        c = V((sx * 0.45, 0.06, 0.45)); m.bone('spl' + s, c)
        HT = [0.30 + 0.42 * rnd01(k, 8 + sx) for k in range(7)]

        def crown(u, v, c=c, HT=HT):                                       # a splash: seven tongues of it, thin sheets between, a fat bead on every tip
            a = math.tau * u; k = u * 7; w = 0.5 + 0.5 * math.cos(math.tau * k); H_ = 0.17 + HT[int(round(k)) % 7] * w ** 2.2; r = 0.015 + 0.235 * smooth(0, 0.25, v) + 0.07 * v + (0.20 + 0.30 * w * H_) * v ** 2.4
            return c + V((math.cos(a + 0.12 * v * w) * r, math.sin(a + 0.12 * v * w) * r, H_ * v ** 0.85))
        m.sheet(crown, 35, 4, lambda u, v: 0.035 + 0.05 * (1 - v), lambda u, v: mix(MID, BRL, 0.15 + 0.85 * v * v), bone='spl' + s, mat='jelly', closed=True, thr=180)
        for k in range(7):
            m.shade(m.ell(crown(k / 7, 1.0), (0.06, 0.06, 0.075), BRL, 'spl' + s, fuse=None, mat='jelly', sub=1), lambda q: mix(TOPC, BRL, 0.8))
        for k in range(7):
            a = rad(51 * k + 15 * math.sin(k * 2.3)); q = 0.55 + 0.45 * rnd01(k, 5 + sx); m.shade(m.ell(c + V((math.cos(a) * q * 0.85, math.sin(a) * q * 0.85, 0.30 + 0.62 * rnd01(k, 12))), (0.045, 0.045, 0.065 + 0.03 * q), BRL, 'spl' + s, fuse=None, mat='jelly', sub=1), lambda q: mix(TOPC, BRL, 0.7))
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
        a = -118 + 236 * i / 16; d = az_dir(a); f = max(0.0, math.cos(rad(a))); p = V((d.x * (0.66 + 0.06 * f), 0.08 + d.y * (0.60 + 0.12 * f), 3.14 - 0.17 * f ** 2)); r = 0.072 + 0.045 * f
        m.lathe([(0, -1.0 * r), (0.7 * r, -0.72 * r), (r, 0), (0.75 * r, 0.68 * r), (0.2 * r, 1.0 * r), (0.09 * r, 1.35 * r), (0, 1.4 * r)], ONION, 'torso', base=p, axis=V((0.5 * math.sin(i * 2.2), -0.5, 1)), n=9, thr=180, mat='gloss')
    # ---- the bonnet and the crown
    BA = V((0.12, 0.40, 1)).normalized(); BC = V((0.03, 0.27, 4.03)); BQ = _align(BA); bq = lambda x, y, z: BC + BQ @ V((x, y, z)); m.bone('bonnet', BC, 'root')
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
        if p.z < 0.12 and abs(p.x) + abs(p.y) > 1.0:
            return 0.80
        # she is solid but for her belly, all the way round, and that thins out slowly: the shader makes it thicker again wherever you see it aslant
        e = V(((p.x - BEL[0].x) / BEL[1].x, (p.y - BEL[0].y) / BEL[1].y, (p.z - BEL[0].z) / BEL[1].z)).length
        return 1 - 0.80 * smooth(1.13, 1.04, e) * smooth(1.98, 2.20, p.z) * smooth(2.90, 2.70, p.z)
    m.finish = dict(alpha=alpha, emis=(0, 0, 0), rough=0.2)

    # ---------------------------------------------------------------- animation
    PB = ['pk%d' % i for i in range(len(PK))]

    def inner(p, t, lag=(0, 0, 0), amt=1.0, spin=0.0):
        """The little ones bob about inside her, a beat late; the bonnet sits on whatever the head does."""
        ba = p.get('barrel')
        if ba:                                                              # a barrel that tips stands on its rim
            ba[2] += 1.14 * math.hypot(math.sin(rad(ba[3])), math.sin(rad(ba[4])))
        for i, b in enumerate(PB):
            follow(m, p, b, 'torso'); q = p[b]; f = 1 if i % 2 else 2; amt = (0.7 if i < 3 else 1.0) * amt
            q[0] += 0.05 * amt * sn(t, i * 0.21) + lag[0] * (0.6 + 0.12 * i); q[1] += 0.04 * amt * sn(t, i * 0.37 + 0.2) + lag[1] * (0.6 + 0.1 * i); q[2] += 0.07 * amt * sn(t * f, i * 0.29) + lag[2] * (0.6 + 0.12 * i)
            q[3] += 9 * amt * sn(t, i * 0.4); q[4] += 16 * amt * sn(t, i * 0.27) + spin * (1 if i % 2 else -1); q[5] += 14 * amt * sn(t, i * 0.33)
        p.setdefault('splL', P(s=0.4)); p.setdefault('splR', P(s=0.4)); return p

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

    def idle(t):
        bl = max(bump(t, 0.22, 0.25, 0.29), bump(t, 0.70, 0.73, 0.77)); tap = max(0, sn(t * 4)) * smooth(0.45, 0.5, t) * (1 - smooth(0.85, 0.9, t))
        p = merge(wob(1, t), beat(0.35 * bump(t, 0.05, 0.3, 0.6)), {'torso': P(rot=(1.5 * sn(t, 0.1), 3 * sn(t, 0.2), 4 * sn(t, 0.3))), 'head': P(rot=(3 * sn(t, 0.0), -5 * sn(t, 0.12), 6 * sn(t, 0.4))), 'armL': P(rot=(2 * sn(t, 0.3), -3 * sn(t), 0)), 'armR': P(rot=(2 * sn(t, 0.3), 3 * sn(t), 0)), 'handR': P(rot=(-14 * tap, 0, 0)),
                              'eyL': P(loc=(0.012 * sn(t), 0, 0)), 'eyR': P(loc=(0.012 * sn(t), 0, 0)), 'browR': P(loc=(0, 0, 0.05 * smooth(0.45, 0.5, t) * (1 - smooth(0.85, 0.9, t)))), 'peek': P(loc=(0, 0, 0.03 * sn(t * 2)), rot=(0, 8 * sn(t), 0))}, lids(bl), talk(0.25 * max(0, sn(t * 3)) * bump(t, 0.4, 0.6, 0.9)))
        return hat(inner(p, t), 0.02 * sn(t, -0.1), (2 * sn(t, -0.1), 2 * sn(t, 0.05), 0))
    m.clip('idle', 3.4, idle, True)

    def move(t):                    # she walks the barrel along on its rim, first one side and then the other
        s = sn(t); c = sn(t, 0.25)
        p = merge(wob(1.6, t, 2), {'barrel': P(rot=(4, 9 * s, 13 * c)), 'hips': P(rot=(0, -6 * sn(t, -0.05), 0)), 'torso': P(rot=(4, -9 * sn(t, -0.10), 6 * sn(t, 0.2)), loc=(0.05 * sn(t, -0.1), 0, 0)), 'head': P(rot=(-4, -7 * sn(t, -0.17), 0)),
                                   'armL': P(rot=(-6 * c, -14 * max(0, s), 0)), 'armR': P(rot=(6 * c, 14 * max(0, -s), 0)), 'peek': P(loc=(0, 0, 0.05 * abs(c)), rot=(0, -12 * s, 0))}, lids(0.15), talk(0.15))
        return hat(inner(p, t, (-0.10 * sn(t, -0.15), 0, 0), 0.8), 0.05 * abs(sn(t, -0.1)), (3 * sn(t * 2), -5 * sn(t, -0.2), 0))
    m.clip('move', 1.3, move, True)

    def attack(t):                  # rears up out of the barrel and comes down on you with all of it
        w = seg(t, 0.0, 0.24) * (1 - seg(t, 0.28, 0.41)); k = seg(t, 0.29, 0.41) * (1 - seg(t, 0.62, 1.0)); j = bump(t, 0.40, 0.46, 0.62); r = sn(t * 4) * seg(t, 0.45, 0.5) * (1 - t)
        p = {'barrel': P(rot=(-5 * w + 6 * k, 0, 0)), 'hips': P(rot=(-8 * w + 16 * k, 0, 0), s=(1 - 0.06 * w + 0.05 * k, 1 - 0.06 * w + 0.05 * k, 1 + 0.16 * w - 0.05 * j)), 'torso': P(loc=(0, 0.05 * w - 0.35 * k, 0), rot=(-14 * w + 38 * k, 0, 0), s=(1 - 0.05 * w + 0.08 * j, 1, 1 + 0.12 * w - 0.10 * j + 0.05 * r)),
             'head': P(rot=(-10 * w - 24 * k, 0, 0)), 'armL': P(rot=(-150 * w - 42 * k, 10 * w - 14 * k, 0), s=(1, 1, 1 + 0.35 * k)), 'armR': P(rot=(-150 * w - 42 * k, -10 * w + 14 * k, 0), s=(1, 1, 1 + 0.35 * k)), 'foreL': P(rot=(-10 * w + 46 * k, 0, 0)), 'foreR': P(rot=(-10 * w + 46 * k, 0, 0)), 'handL': P(rot=(-30 * w + 20 * k, 0, 0)), 'handR': P(rot=(-30 * w + 20 * k, 0, 0)),
             'browL': P(loc=(0, 0, -0.07 * (w + k)), rot=(0, 18 * (w + k), 0)), 'browR': P(loc=(0, 0, -0.07 * (w + k)), rot=(0, -18 * (w + k), 0)), 'peek': P(loc=(0, 0, -0.35 * (w + k)))}
        p = merge(p, talk(1.1 * max(w, k)), lids(-0.2 * w), beat(0.5 * w + 1.0 * j + 0.3 * k)); late = seg(t, 0.34, 0.50) * (1 - seg(t, 0.62, 0.95))
        p = inner(p, 0, (0, 0.10 * w - 0.20 * late, -0.06 * w + 0.05 * k), 0.0, 40 * j)
        for i, (b, sx) in enumerate((('pk3', -1), ('pk4', 1), ('pk5', 0.1))):                      # everyone who was not holding on
            u = bump(t, 0.40 + 0.03 * i, 0.53 + 0.03 * i, 0.86 + 0.03 * i); follow(m, p, b, 'torso', seg(t, 0.38, 0.46) * (1 - seg(t, 0.86, 0.98)), (V((1.02 * sx, 0.34 if i < 2 else 0.95, 2.35 + 1.45 * u)), Quaternion((0, 0, 1), rad(-14 * sx)) @ Quaternion((0, 1, 0), rad(20 * sx)))); g = 1 + 0.95 * u; p[b][6:9] = [g * (1 - 0.12 * u), g * (1 - 0.12 * u), g * (1 + 0.15 * u)]
        for sx, b in ((1, 'splL'), (-1, 'splR')):
            u = seg(t, 0.40, 0.50); f_ = 1 - seg(t, 0.55, 0.74); on = 1.0 if 0.395 < t < 0.75 else 0.0; c = m.bones[b][0]; p[b] = P(loc=tuple(on * (V((HIT[sx][0], HIT[sx][1], 0.03)) - c)), rot=(0, 0, 40 * t), s=(0.5 + 1.1 * u, 0.5 + 1.1 * u, max(0.05, (0.3 + 1.0 * u) * f_)) if on else 0.4)
        return hat(p, 0.05 * w + 0.22 * bump(t, 0.40, 0.50, 0.68), (-6 * w + 10 * j, 0, 0))
    HIT = {1: (1.55, -1.75), -1: (-1.55, -1.75)}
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
        p = merge(wob(2.2, t, 2), beat(0.35 + 0.25 * b), {'barrel': P(rot=(3, 1.4 * b, 0)), 'torso': P(rot=(8, 0, 2 * b)), 'head': P(rot=(4, 2 * b, 0)), 'armL': P(rot=(-16, -16 + 3 * b, 0)), 'armR': P(rot=(-16, 16 + 3 * b, 0)), 'browL': P(loc=(0, 0, -0.07), rot=(0, 18, 0)), 'browR': P(loc=(0, 0, -0.07), rot=(0, -18, 0)), 'peek': P(loc=(0, 0, -0.25))}, talk(0.5 + 0.2 * b), lids(0.12))
        return hat(inner(p, t, amt=1.6), 0.02, (0, 2 * b, 0))
    m.clip('rage', 1.2, rage, True)

    # death: the hoops let go, the staves fall open like a flower, and she goes everywhere. The lid spins down last, on top of
    # what is left of her face, and the little ones slide out onto the floor, delighted.
    LAND = [V((-0.55, -1.80, 0.13)), V((0.85, -1.95, 0.13)), V((-0.10, -2.15, 0.13)), V((-1.95, -0.95, 0.12)), V((1.95, -0.85, 0.12)), V((0.5, 1.9, 0.13)), V((-0.7, 2.0, 0.13))]

    def death(t):
        sw = bump(t, 0.0, 0.14, 0.26); op = seg(t, 0.18, 0.42) ** 1.5; j = bump(t, 0.42, 0.47, 0.56); a = seg(t, 0.20, 0.62); wb = sn(t * 5) * bump(t, 0.35, 0.55, 0.9)
        p = {'core': P(s=(1 + 0.35 * a, 1 + 0.35 * a, 1 - 0.93 * a)), 'spill': P(loc=(0, 0, 0.05 * a), s=(1 + 0.22 * a, 1 + 0.22 * a, 1 - 0.93 * a)), 'hips': P(loc=(0, 0, 0.08 * sw - 1.53 * a), s=(1 + 0.06 * sw + 0.42 * a + 0.04 * wb, 1 + 0.06 * sw + 0.42 * a + 0.04 * wb, 1 + 0.08 * sw - 0.62 * a - 0.04 * wb)),
             'torso': P(loc=(0, -0.10 * a, -0.22 * a), rot=(-8 * sw, 0, 0), s=(1 + 0.14 * a, 1 + 0.14 * a, 1 - 0.42 * a)), 'head': P(loc=(0, -0.14 * a, -0.42 * a), rot=(-14 * sw - 22 * a, 0, 6 * a), s=(1 + 0.02 * a, 1 + 0.02 * a, 1 + 0.35 * a)),
             'armL': P(rot=(-70 * sw - 20 * a, -30 * sw + 26 * a, 0)), 'armR': P(rot=(-70 * sw - 20 * a, 30 * sw - 26 * a, 0)), 'browL': P(loc=(0, 0, 0.08 * sw)), 'browR': P(loc=(0, 0, 0.08 * sw)), 'peek': P(loc=tuple(az_dir(CR) * 1.45 * op + V((0, 0, -0.88 * op))), rot=(-84 * op, 0, 20 * op))}
        for i in range(18):                                                 # flat on their backs, each its own way
            d = 0.014 * ((i * 7) % 9); o = seg(t, 0.16 + d, 0.40 + d) ** 1.8; az = i * 20 + 2; g = rnd01(i, 4); p['st%d' % i] = P(loc=tuple(az_dir(az) * (0.10 + 0.34 * g) * o), rot=lift(az, -(90 + 3 * g) * o + 5 * j, (g - 0.5) * 26 * o))
        f = seg(t, 0.20, 0.62); place(m, p, 'label', (-1.25, -3.05, 0.10 + 1.1 * 4 * f * (1 - f) * 0.4), Quaternion((0, 0, 1), rad(-16)) @ Quaternion((1, 0, 0), rad(-88 * f)) @ Quaternion((0, 0, 1), rad(30 * f)), f)
        for i, z in enumerate((0.24, 0.80, 1.38)):
            f = seg(t, 0.14 + 0.03 * (2 - i), 0.36 + 0.03 * i) ** 1.7; p['hoop%d' % i] = P(loc=(0.12 * i * f, -0.10 * i * f, -(z - 0.12 - 0.05 * i) * f), rot=(4 * i * f, -5 * i * f + 6 * j, 20 * f), s=(1 + 0.22 * f, 1 + 0.22 * f, 1))
        p = merge(p, talk(1.1 * sw + 0.5 * a), lids(-0.3 * sw + 0.9 * seg(t, 0.55, 0.8))); inner(p, t, amt=0.0)
        for i, b in enumerate(PB):
            f = seg(t, 0.26 + 0.03 * i, 0.60 + 0.03 * i); follow(m, p, b, 'torso', f, (LAND[i], Quaternion((0, 0, 1), rad(50 * i - 120)) @ Quaternion((1, 0, 0), rad(-88))))
            p[b][2] += 0.75 * 4 * f * (1 - f) * 0.5 + 0.10 * max(0, sn(t * 4, i * 0.3)) * seg(t, 0.66, 0.7) * (1 - seg(t, 0.9, 1.0))
        hat(p); q = p['bonnet']; f = seg(t, 0.16, 0.74); q[2] = (1 - f) * q[2] + f * (1.16 - 4.03) + 1.1 * 4 * f * (1 - f) * 0.55; q[1] = (1 - f) * q[1] + f * 0.42; q[3] = (1 - f) * q[3] + 6 * f; q[4] = (1 - f) * q[4] + 25 * f + 10 * sn(t * 6) * seg(t, 0.72, 0.76) * (1 - seg(t, 0.8, 0.98)); q[5] = 540 * f
        return p
    m.clip('death', 2.2, death, False)
