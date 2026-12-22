"""The two side bosses of the Root Cellar (see monsters.py): Old Spudsworth, the Many-Eyed, and Mama Brine. Built at real
size with the boss kit (monlib_c.py). Named by their monster ids, so js/fight.js shows them as they are, whatever `scale` the
row in js/world.js has (that number still sets their reach and how much room they take).

What this file adds to the kit:
  Lump        a body made of several ellipsoids that you can put things on: at(az, el, out), frame(...) like mon_bosses_a.Blob
  see-through mat='jelly' for a fused skin: finish() rewrites the GLB so it blends, glows a little and has an alpha per vertex
"""
import math, random, json, struct
import monlib as ML
from monlib import *
from monlib import _rotm, _align, _clip_frames
from monlib_c import boss, chain, smooth, nz, follow
from mon_bosses_a import ribbon, crack, lift, rootlet, plus
from mon_folk import basis
from mathutils import Vector, Matrix, Euler, Quaternion

rad = math.radians
MATS['jelly'] = (0.12, 0.0)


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
        m.shade(pc, lambda q: mix(white, vein, 0.55 * smooth(0.55, -0.4, (q - V(p)).dot(look) / r)))
    m.lathe([(r * 1.0 * math.sin(a1), r * math.cos(a1)), (r * 1.03 * math.sin((a1 + a2) / 2), r * 1.03 * math.cos((a1 + a2) / 2)), (r * math.sin(a2), r * math.cos(a2))], iris, bone, base=p, axis=look, n=n, thr=180, mat='glow')
    m.lathe([(r * math.sin(a2), r * math.cos(a2)), (r * 0.5 * math.sin(a2), r * 1.02), (0, r * 1.03)], C('#120a0c'), bone, base=p, axis=look, n=n, thr=180, mat=slot)


def hood(m, p, look, r, col, bone, open_=0.5, tilt=0.0, up=(0, 0, 1), n=10, mat='skin', k=1.16):
    """An upper eyelid: a dome over the top of an eyeball. open_ 0 = shut, 1 = wide."""
    look = V(look).normalized(); u = V(up); u = (u - look * u.dot(look)).normalized(); sd = look.cross(u)
    ax = (u * (0.35 + 0.65 * open_) - look * (0.9 * open_ - 0.55) + sd * tilt).normalized()
    return m.lathe([(r * k * math.sin(a), r * k * math.cos(a)) for a in (rad(88), rad(62), rad(36), 0.0)][:3] + [(0, r * k)], col, bone, base=p, axis=ax, n=n, thr=180, mat=mat)


# ------------------------------------------------------------------ finishing: see-through skins

def finish(path, alpha=None, emis=(0, 0, 0), rough=0.1, size=1.0, rig='', glow=None):
    """size: makes the finished model that much bigger. glow: {material name: brightness}. Make the 'aotd_jelly' material of a GLB blend. alpha(p, n) -> 0..1 in Blender axes, written into COLOR_0."""
    data = open(path, 'rb').read()
    jl = struct.unpack_from('<I', data, 12)[0]; js = json.loads(data[20:20 + jl].decode('utf8'))
    o = 20 + jl; bl = struct.unpack_from('<I', data, o)[0]; b = bytearray(data[o + 8:o + 8 + bl])
    CT = {5121: ('B', 1, 255.0), 5123: ('H', 2, 65535.0), 5126: ('f', 4, 1.0)}

    def acc(i):
        a = js['accessors'][i]; v = js['bufferViews'][a['bufferView']]; f, s, d = CT[a['componentType']]
        k = {'VEC3': 3, 'VEC4': 4}[a['type']]
        return a, v.get('byteOffset', 0) + a.get('byteOffset', 0), v.get('byteStride') or s * k, f, s, d, k
    for nd in js['nodes']:
        if nd.get('name') == rig:
            nd['scale'] = [size] * 3
    for x in js['materials']:
        for k, v in (glow or {}).items():
            if x['name'].startswith(k):
                x.setdefault('extensions', {})['KHR_materials_emissive_strength'] = {'emissiveStrength': v}
    ids = [i for i, x in enumerate(js['materials']) if x['name'].startswith('aotd_jelly')]
    for i in ids:
        x = js['materials'][i]; x['alphaMode'] = 'BLEND'; x['emissiveFactor'] = list(emis); x['pbrMetallicRoughness'] = dict(metallicFactor=0.0, roughnessFactor=rough)
        x.pop('doubleSided', None)
    for me in js['meshes']:
        for pr in me['primitives']:
            if pr.get('material') not in ids:
                continue
            A = pr['attributes']; ap, op, sp, fp, _, _, _ = acc(A['POSITION']); an, on, sn_, fn_, _, dn, _ = acc(A['NORMAL']); ac, oc, sc, fc, zc, dc, kc = acc(A['COLOR_0'])
            new = bytearray()                                       # the exporter writes rgb: these get their own rgba
            for i in range(ap['count']):
                x, y, z = struct.unpack_from('<3f', b, op + i * sp); u, v, w = struct.unpack_from('<3' + fn_, b, on + i * sn_)
                al = max(0.0, min(1.0, alpha(Vector((x, -z, y)), Vector((u, -w, v)))))
                new += struct.pack('<4H', *(int(min(1.0, x / dc) * 65535 + 0.5) for x in struct.unpack_from('<3' + fc, b, oc + i * sc)), int(al * 65535 + 0.5))
            b += b'\0' * (-len(b) % 4); js['bufferViews'].append(dict(buffer=0, byteOffset=len(b), byteLength=len(new), target=34962)); b += new
            js['accessors'].append(dict(bufferView=len(js['bufferViews']) - 1, componentType=5123, normalized=True, count=ap['count'], type='VEC4')); A['COLOR_0'] = len(js['accessors']) - 1
    js['buffers'][0]['byteLength'] = len(b)
    jb = json.dumps(js, separators=(',', ':')).encode('utf8'); jb += b' ' * (-len(jb) % 4)
    open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(jb) + len(b)) + struct.pack('<II', len(jb), 0x4E4F534A) + jb + struct.pack('<II', len(b), 0x004E4942) + bytes(b))


_build = ML.build


def _with_finish(m, out_dir=ML.OUT, *a, **k):
    st = _build(m, out_dir, *a, **k)
    if getattr(m, 'finish', None) and out_dir:
        finish(ML.os.path.join(out_dir, m.name + '.glb'), rig=m.name + '_rig', **m.finish)
    return st


ML.build = _with_finish


# ------------------------------------------------------------------ old_spudsworth
# Old Spudsworth, the Many-Eyed: the oldest potato in the cellar, and a lord by seniority. He was meant to be a loaded baked
# potato once and has dressed for it ever since: a robe of state of kitchen foil, peeled open round him in points, and a pat of
# butter for a wig, melting down his forehead. Potatoes grow eyes; he has had a long time. One wears a monocle, cracked by
# something he saw. A handlebar moustache of roots, and a masher for a sceptre, which is in very poor taste for a potato.

@boss('old_spudsworth', tris=27500, size=3.8)
def old_spudsworth(m):
    SK = C('#b27f47'); SKL = C('#dcb274'); SKD = C('#6b4526'); PEEL = C('#f0d489'); GREEN = C('#7f8f3c'); ROOT = C('#8a6a48'); ROOTL = C('#d8bd8c'); ROOTD = C('#4b3320')
    FOIL = C('#c9ced6'); FOILD = C('#5c6474'); BUT = C('#ffcf3a'); BUTL = C('#ffe88a'); GOLDC = C('#eeb52e'); WOODR = C('#8e2f22'); STEELC = C('#d3d7da')
    IRIS = C('#ff9a14'); WHT = C('#f3ead2'); VEIN = C('#c8503a'); MOUTH = C('#1d0a0a'); FANG = C('#e6cf8c'); VIO = C('#8d4fa0'); SPR = C('#e9e2b8'); MASH = C('#f6e6ae')
    m.finish = dict(size=1.14)
    m.dirt = C('#3a2616'); m.dirt_h = 0.5; m.hue = 0.09; m.ao = 0.40
    parts = [((0.02, 0.10, 2.02), (1.16, 1.00, 1.20), (-10, 0, 0)), ((0.12, 0.22, 2.78), (0.90, 0.84, 0.72), (-10, 8, 0)), ((-0.06, 0.02, 1.36), (1.17, 1.06, 0.88), (0, 0, 0)), ((-0.62, 0.12, 2.10), (0.62, 0.78, 0.80), (0, 0, 0))]
    B = Lump((0.02, 0.10, 2.15), parts)
    # ---- skeleton
    m.bone('body', (0, 0.1, 0.72)); m.bone('spud', (0, 0.1, 0.95), 'body')
    m.bone('jaw', B.at(0, -20)[0] + V((0, 0.35, 0.05)), 'spud')
    m.bone('mousL', B.at(5, 5, 0.1)[0], 'spud'); m.bone('mousR', B.at(-5, 5, 0.1)[0], 'spud'); m.bone('mousL2', B.at(42, -4, 0.2)[0], 'mousL'); m.bone('mousR2', B.at(-42, -4, 0.2)[0], 'mousR')
    m.bone('browL', B.at(24, 40)[0], 'spud'); m.bone('browR', B.at(-24, 44)[0], 'spud')
    top, tn = B.at(20, 86); m.bone('butter', top, 'spud')
    SH = {1: V((1.02, 0.02, 2.02)), -1: V((-1.12, 0.0, 2.05))}
    EL = {1: V((1.72, 0.10, 1.42)), -1: V((-1.80, 0.02, 1.42))}
    HA = {1: V((1.52, -0.82, 1.30)), -1: V((-1.72, -0.86, 1.52))}
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + nm, SH[sx], 'body'); m.bone('fore' + nm, EL[sx], 'arm' + nm); m.bone('hand' + nm, HA[sx], 'fore' + nm)
        m.bone('leg' + nm, (sx * 0.52, 0.08, 0.82), 'root'); m.bone('foot' + nm, (sx * 0.62, 0.02, 0.22), 'leg' + nm)
    m.bones['legL'] = (m.bones['legL'][0], 'root')
    m.bone('monocle', B.at(-22, 24, 0.12)[0], 'spud')

    # ---- the potato: lumps, wrinkles, sockets
    def flesh(p):
        c = mix(SK, SKL, 0.55 * smooth(-0.1, 0.6, nz(p, 1.3, 40)))
        c = mix(c, SKD, 0.7 * smooth(0.15, 0.6, nz(p, 1.7, 12)))
        c = mix(c, GREEN, 0.65 * smooth(0.25, 0.75, nz(p, 0.8, 88) + 0.35 * (p.z - 2.4)))
        c = mix(c, SKL, 0.8 * smooth(0.50, 0.62, nz(p, 6.0, 3)))                      # lenticels
        return c
    body = [m.ell(q, r, SK, 'spud', rot=rot, sub=3, mat='skin') for q, r, rot in parts]
    for (az, el, r, o) in ((96, 34, 0.34, -0.1), (150, 10, 0.42, -0.14), (-128, 30, 0.40, -0.12), (62, 8, 0.26, -0.08), (-150, -10, 0.4, -0.12), (40, 58, 0.26, -0.06), (184, 44, 0.32, -0.08), (54, -8, 0.30, -0.06), (-54, -8, 0.30, -0.06)):
        body.append(m.ell(B.at(az, el, o)[0], r, SK, 'spud', mat='skin'))
    n0, nn = B.at(0, 12, 0.02)
    body.append(m.ell(n0 + V((0, -0.06, -0.02)), (0.25, 0.30, 0.22), SKL, 'spud', mat='skin')); body.append(m.ell(n0 + V((0.03, -0.30, -0.10)), (0.20, 0.17, 0.18), SKL, 'spud', mat='skin'))      # the nose is a smaller potato
    # every eye: (az, el, radius, how far open, look offset x, z)
    MAIN = [('eR', -22, 25, 0.30, 0.95), ('eL', 23, 23, 0.225, 0.62)]
    SMALL = [(2, 47, .135, .8), (-34, 56, .11, .5), (33, 48, .125, .9), (52, 30, .15, .7), (-52, 38, .10, .8), (-60, 14, .13, .6), (60, 60, .10, .6), (46, 8, .085, .8), (-44, 3, .075, .9), (-6, 66, .09, .9), (80, 14, .12, .8), (86, 42, .15, .5),
             (-84, 30, .16, .8), (-88, 62, .11, .8), (114, 22, .11, .8), (128, 50, .14, .7), (-122, 48, .12, .6), (-114, 10, .11, .9), (156, 30, .15, .8), (178, 58, .11, .9), (-158, 34, .13, .6), (-172, 12, .11, .8), (108, 66, .09, .7), (-40, 20, .06, 1), (14, 60, .06, 1), (70, 34, .07, 1)]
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
        m.paint(e, r * 1.75, (mix(SKD, VIO, 0.3), 'a'), 0.85, hard=0.5)
    p, n = B.at(74, -6, 0.0); m.paint(p, (0.34, 0.34, 0.42), (PEEL, 'a'), 1.0, hard=0.8)                                                      # where a peeler once got him
    p, n = B.at(-70, 52, 0.0); m.paint(p, (0.26, 0.26, 0.24), (PEEL, 'a'), 1.0, hard=0.8)
    m.share['a'] = 6200
    # ---- the eyes
    for nm, p, n, r, op, az, el in EY:
        big = r > 0.2; look = (n + V((0, -0.35 if abs(az) < 100 else 0, 0.28))).normalized(); w = mix(WHT, C('#e8d98a'), 0.5 * ((int(az * 7) % 3) / 2))
        peeper(m, p, look, r, nm, IRIS, w, VEIN, pupil=0.30 if big else 0.36, ring=0.55 if big else 0.72, n=16 if r > 0.25 else 12 if big else 9)
        m.shade(hood(m, p, look, r, SK, 'spud', open_=op, tilt=0.25 * math.sin(az), n=12 if big else 8), lambda q: mix(SK, SKD, 0.35))
        if big:
            m.ball(p + look * r * 0.92 + V((r * 0.32, 0, r * 0.38)), r * 0.13, (1, 1, 1), nm, mat='gloss', sub=1)
    # brows: bristling root hairs
    for sx, nm, az0, el0 in ((1, 'browL', 24, 38), (-1, 'browR', -24, 44)):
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
            m.shade(m.rope(pts, [r * 0.7, r * 1.15, r * 1.1, r * 0.85, r * 0.6, r * 0.42, r * 0.26, 0.006], c, w=MC[sx], mat='bark', n=6, sub=2), lambda q, c=c: mix(c, ROOTD, 0.35 * smooth(0, 0.6, nz(q, 5))))
    # ---- the monocle: brass, cracked right across, on a chain
    e = EY[0]; look = (e[2] + V((0, -0.35, 0.28))).normalized(); mc = e[1] + look * 0.20; MM = basis(look, V((0, 0, 1)).cross(look))
    m.torus(mc, 0.355, 0.045, GOLDC, 'monocle', rot=MM, mat='gold', n=22, m=6)
    for a in (28, 152, 270):
        q = mc + MM @ V((0.36 * math.cos(rad(a)), 0.36 * math.sin(rad(a)), 0)); m.ball(q, 0.06, light(GOLDC, 0.2), 'monocle', mat='gold', sub=1)
    GL = C('#e9f2f4'); dome = lambda v: mc + MM @ V((v[0], v[1], 0.13 - 0.9 * (v[0] ** 2 + v[1] ** 2)))      # struck near the rim: the cracks fan out across the glass
    for q in ([(0.21, 0.17), (0.10, 0.13), (0.03, 0.02), (-0.12, -0.02), (-0.33, -0.10)], [(0.21, 0.17), (0.17, 0.02), (0.20, -0.10), (0.13, -0.30)], [(0.21, 0.17), (0.09, 0.21), (-0.02, 0.32)], [(0.03, 0.02), (0.02, -0.12), (-0.09, -0.21), (-0.11, -0.32)],
              [(0.21, 0.17), (0.31, 0.13)], [(0.21, 0.17), (0.25, 0.25)], [(-0.12, -0.02), (-0.18, 0.12), (-0.30, 0.17)]):
        ribbon(m, [dome(v) for v in q], [look] * len(q), [0.011] + [0.010] * (len(q) - 2) + [0.003], 0.006, GL, 'monocle', mat='gloss')
    ce = B.at(-66, -14, 0.10)[0]; c0 = mc + MM @ V((-0.36, -0.10, 0))
    m.chain([c0, c0.lerp(ce, 0.33) + V((-0.16, -0.12, -0.10)), c0.lerp(ce, 0.7) + V((-0.12, -0.10, -0.08)), ce], link=0.045, r=0.014, col=GOLDC, bone='spud')
    for pc in m.pieces:
        if pc['mat'] == 'metal':
            pc['mat'] = 'gold'
    # ---- butter for a wig, melting; pale sprouts where hair would be
    BM = basis(tn, V((1, 0.25, 0))); bt = lambda x, y, z: top + BM @ V((x, y, z))
    bu = [m.box(bt(0, 0, 0.17), (0.86, 0.70, 0.36), BUT, 'butter', rot=BM, bevel=0.07, mat='gloss', fuse='butter'), m.ell(bt(0, 0, 0.0), (0.66, 0.60, 0.11), BUT, 'butter', rot=BM, mat='gloss', fuse='butter')]
    for (az, e0, e1, r) in ((-4, 72, 52, 0.095), (-26, 74, 60, 0.075), (30, 76, 60, 0.085), (75, 74, 48, 0.10), (-80, 78, 62, 0.08), (140, 74, 56, 0.09), (-140, 76, 50, 0.09)):
        q = [B.at(az, 82, 0.03)[0], B.at(az, (e0 + e1) / 2, 0.035)[0], B.at(az, e1, 0.05)[0]]
        bu.append(m.tube(q, [r * 0.8, r * 0.75, r], BUT, 'butter', fuse='butter', mat='gloss')); bu.append(m.ell(q[-1], r * 1.18, BUT, 'butter', fuse='butter', mat='gloss'))
    m.shade(bu, lambda q: mix(BUT, BUTL, smooth(0.1, 0.4, (q - top).dot(tn)))); m.share['butter'] = 1100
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

    # ---- the robe of state: kitchen foil, peeled open in points
    def crumple(p, k=1.0):
        return V((nz(p, 3.6, 3), nz(p, 3.6, 19), nz(p, 3.6, 41))) * 0.07 * k + V((nz(p, 8.5, 5), nz(p, 8.5, 29), nz(p, 8.5, 71))) * 0.035 * k
    fcol = lambda p: mix(mix(FOIL, FOILD, smooth(0.05, 0.55, nz(p, 5.2, 9))), C('#ffffff'), 0.9 * smooth(0.10, 0.4, nz(p, 6.1, 77)))
    RIM = lambda a: 1.38 + 0.03 * math.sin(a * 5)

    def cup(u, v):
        a = math.tau * u; d = V((math.sin(a), -math.cos(a) * 0.93, 0)); r = 0.66 + 0.73 * math.sin(min(1, v * 1.02) * math.pi * 0.5) ** 0.8 + 0.05 * v
        q = V((-0.03, 0.07, 0.55 + (RIM(a) - 0.55) * v)) + d * r; return q + crumple(q, 0.8 if v > 0.05 else 0.3)
    pc = m.sheet(cup, 34, 6, 0.03, FOIL, bone='body', mat='gloss', closed=True, thr=20); m.shade(pc, fcol)
    PET = [(0, 0.44, 'd', 18), (42, 0.62, 'd', 24), (-42, 0.62, 'd', 24), (84, 0.9, 's', 26), (-84, 0.9, 's', 26), (128, 1.75, 'u', 28), (-128, 1.75, 'u', 28), (180, 2.05, 'u', 32)]
    for i, (az, L, kind, hw) in enumerate(PET):
        a0 = rad(az); d0 = az_dir(az); base = V((-0.03, 0.07, 1.36)) + V((d0.x, d0.y * 0.93, 0)) * 1.36; bn = 'pet%d' % i
        m.bone(bn, base, 'body')

        def pet(u, v, a0=a0, L=L, kind=kind, hw=hw):
            s = u * 2 - 1; w = hw * (1 - (0.62 if kind != 'u' else 0.45) * v ** 1.5) * (1 if v < 0.99 else 0.35); a = a0 + rad(w) * s
            if kind == 'd':
                r = 1.33 + L * 0.95 * math.sin(v * 1.9); z = 1.36 + 0.20 * math.sin(v * 3.0) - 0.62 * L * v * v
            elif kind == 's':
                r = 1.33 + L * 0.72 * math.sin(v * 1.6); z = 1.36 + 0.30 * math.sin(v * 2.4) - 0.10 * v * v
            else:
                r = 1.32 + 0.30 * math.sin(v * 1.9) + 0.42 * v * v; z = 1.36 + L * v
            q = V((-0.03 + math.sin(a) * r, 0.07 - math.cos(a) * r * 0.93, z)); o = V((math.sin(a), -math.cos(a), 0))
            q += (o * -0.10 if kind == 'u' else V((0, 0, -0.10))) * (abs(s) ** 2) * v; return q + crumple(q, 0.5 + 1.1 * v)
        pc = m.sheet(pet, 7 if kind != 'u' else 9, 6 if kind != 'u' else 10, 0.03, FOIL, bone=bn, mat='gloss', thr=20); m.shade(pc, fcol)
        m.skin(pc, lambda p, b=base, n_=bn: {'body': 1 - smooth(0.02, 0.3, (p - b).length - 0.45), n_: smooth(0.02, 0.3, (p - b).length - 0.45)} if (p - b).length < 0.76 else {n_: 1.0})

    # ---- arms: twisted roots, potatoes for fists
    ridges = lambda p, n: 0.026 * (1 - abs(nz(p, 3.6, 21)) * 2.2) + 0.012 * nz(p, 9, 5)
    m.disp('arm', ridges); bark = lambda p: mix(mix(ROOTD, ROOT, smooth(0.0, 0.7, p.z)), ROOTL, 0.6 * smooth(0.05, 0.55, nz(p, 2.8, 17)))
    fist = lambda p: mix(flesh(p), SKL, 0.25)
    for sx, s in ((1, 'L'), (-1, 'R')):
        sh, el, ha = SH[sx], EL[sx], HA[sx]; W = chain([(sh, 'arm' + s), (el, 'fore' + s), (ha, 'fore' + s)])
        core = [sh + V((-sx * 0.2, 0, 0)), sh.lerp(el, 0.5) + V((sx * 0.10, 0, 0.12)), el, el.lerp(ha, 0.5) + V((sx * 0.05, 0, -0.02)), ha + V((0, 0.10, 0))]
        m.shade(m.tube(core, [0.24, 0.19, 0.185, 0.17, 0.15], ROOT, bones=['arm' + s, 'arm' + s, 'fore' + s, 'fore' + s], fuse='arm', mat='bark'), bark)
        for q, ph in enumerate((0.0, 0.5)):
            pts = []
            for i in range(8):
                u = i / 7; x = u * 4; j = min(3, int(x)); c = core[j].lerp(core[j + 1], x - j); tan = (core[j + 1] - core[j]).normalized(); e1 = tan.orthogonal().normalized(); e2 = tan.cross(e1); a = math.tau * (ph + 1.1 * u * sx)
                pts.append(c + (e1 * math.cos(a) + e2 * math.sin(a)) * 0.17)
            m.shade(m.rope(pts, [0.09, 0.08, 0.075, 0.08, 0.07, 0.065, 0.06, 0.05], ROOTL if q else ROOT, w=W, mat='bark', n=5, sub=1), lambda p, q=q: mix(ROOTL if q else ROOT, bark(p), 0.4))
        m.shade(m.ell(ha, (0.29, 0.31, 0.27), SK, 'hand' + s, fuse='arm', mat='bark'), fist)
        m.shade(m.ell(sh + V((sx * 0.02, 0, 0.02)), (0.33, 0.34, 0.31), SK, 'arm' + s, fuse='arm', mat='bark'), fist)
    # right fist round the sceptre; left hand open, one finger raised to make a point
    rh = HA[-1]
    for j in range(4):
        z = 0.20 - 0.13 * j; m.shade(m.tube([rh + V((0.20, -0.06, z)), rh + V((0.14, -0.33, z + 0.01)), rh + V((-0.12, -0.36, z)), rh + V((-0.21, -0.22, z - 0.01))], [0.09, 0.085, 0.075, 0.05], ROOTL, bone='handR', fuse='arm', mat='bark'), bark)
    lh = HA[1]
    for (x, z, L, up) in ((-0.18, 0.05, 0.36, -0.10), (-0.05, 0.16, 0.56, 0.62), (0.10, 0.10, 0.36, 0.0), (0.20, -0.02, 0.32, -0.12)):
        d = V((x * 0.6, -1, up)).normalized(); a = lh + V((x, -0.16, z)); m.shade(m.tube([a, a + d * L * 0.5 + V((0, 0, 0.03)), a + d * L + V((0, 0, 0.06 if up > 0.3 else -0.08))], [0.095, 0.08, 0.035], ROOTL, bone='handL', fuse='arm', mat='bark'), bark)
    m.shade(m.tube([lh + V((-0.22, 0, 0.0)), lh + V((-0.36, -0.18, 0.06)), lh + V((-0.30, -0.36, 0.05))], [0.09, 0.075, 0.03], ROOTL, bone='handL', fuse='arm', mat='bark'), bark)
    m.share['arm'] = 3300
    # ---- legs: two stout taproots with toes
    for sx, s in ((1, 'L'), (-1, 'R')):
        hip, ft = m.bones['leg' + s][0], m.bones['foot' + s][0]
        m.shade(m.tube([hip + V((-sx * 0.08, 0, 0.10)), hip.lerp(ft, 0.5) + V((sx * 0.06, -0.03, 0)), ft + V((0, 0, -0.03))], [0.40, 0.31, 0.27], ROOT, bones=['leg' + s, 'leg' + s], fuse='arm', mat='bark'), bark)
        for k, az in enumerate((-46, -4, 40, 120, 200)):
            d = az_dir(az); L = 0.52 if k < 3 else 0.34; m.shade(m.tube([ft + V((0, 0, -0.02)), ft + d * L * 0.6 + V((0, 0, -0.08)), ft + d * L + V((sx * 0.03, 0, -0.17))], [0.20, 0.13, 0.05], ROOT, bone='foot' + s, fuse='arm', mat='bark'), bark)
    # ---- the sceptre: a masher, used
    g = rh + V((-0.02, -0.18, 0)); tilt = Euler((rad(4), rad(-7), 0), 'XYZ').to_matrix(); S = lambda x, y, z: g + tilt @ V((x, y, z))
    ax = S(0, 0, 1) - S(0, 0, 0)
    m.lathe([(0, -0.62), (0.085, -0.60), (0.115, -0.52), (0.085, -0.42), (0.072, -0.2), (0.075, 0.2), (0.095, 0.42), (0.075, 0.52), (0.06, 0.55)], WOODR, 'handR', base=g, axis=ax, n=10, thr=60, mat='bark')
    m.lathe([(0.066, 0.52), (0.10, 0.55), (0.105, 0.62), (0.075, 0.66), (0.08, 0.74), (0.05, 0.80), (0, 0.82)], GOLDC, 'handR', base=g, axis=ax, n=12, thr=45, mat='gold')
    HZ = 1.62; HW, HD = 0.52, 0.36
    for sx in (1, -1):
        m.rope([S(0, 0, 0.70), S(sx * 0.05, 0, 0.92), S(sx * 0.30, 0, 1.16), S(sx * HW, 0, 1.40), S(sx * HW, 0, HZ)], [0.05, 0.048, 0.046, 0.046, 0.05], STEELC, w='handR', mat='iron', n=7, sub=2)
    zz = []
    for i in range(7):                                                                          # the wire, snaking back and forth
        x = HW - 2 * HW * i / 6; y = HD if i % 2 else -HD
        zz += [S(x, -y * 0.92 if i else 0, HZ), S(x, y * 0.92 if i < 6 else 0, HZ)] if i in (0, 6) else [S(x + 0.03, -y * 0.92, HZ), S(x, 0, HZ), S(x - 0.03, y * 0.92, HZ)]
    m.rope(zz, 0.058, STEELC, w='handR', mat='iron', n=6, sub=2)
    ms = [m.ell(S(x, y, HZ + z), (a, b_, c_), MASH, 'handR', fuse='mash', mat='skin') for x, y, z, a, b_, c_ in ((-0.20, 0.05, 0.06, 0.26, 0.25, 0.13), (0.10, -0.12, 0.08, 0.24, 0.20, 0.12), (0.28, 0.12, 0.03, 0.18, 0.18, 0.10), (-0.02, 0.1, 0.13, 0.18, 0.16, 0.11))]
    for x, y, L in ((-0.32, -0.12, 0.34), (0.16, -0.26, 0.26), (0.34, 0.10, 0.20), (-0.12, 0.22, 0.24)):
        q = S(x, y, HZ); ms.append(m.tube([q, q + V((0, 0, -L * 0.6)), q + V((0, 0, -L))], [0.085, 0.045, 0.065], MASH, 'handR', fuse='mash', mat='skin'))
    m.shade(ms, lambda q: mix(MASH, C('#cda85a'), 0.5 * smooth(0, 0.6, nz(q, 6)))); m.share['mash'] = 900

    # ---------------------------------------------------------------- animation
    EN = [e[0] for e in EY]

    def eyes(t, f=1.0, amp=1.0, open_=1.0, look=(0, 0)):
        """Every eye looks where it likes and blinks when it likes: a blink folds the eyeball flat into its socket."""
        p = {}
        for i, b in enumerate(EN):
            ph = (i * 0.381966) % 1.0; k = max(bump((t * f + ph) % 1.0, 0.40, 0.43, 0.47), bump((t * f + ph * 1.7) % 1.0, 0.80, 0.83, 0.86) if i % 3 == 0 else 0)
            a = 13 if i < 2 else 20; sx = sn(t * f, ph); st = 1 if sx > 0.35 else -1 if sx < -0.35 else sx / 0.35                       # glances, not drifts
            p[b] = P(rot=(look[0] + a * 0.5 * amp * sn(t * f, ph * 2.3), 0, look[1] + a * amp * st), s=(open_, open_, max(0.06, open_ * (1 - k))))
        p['monocle'] = P()
        return p

    def pets(a, fl=0.0, t=0.0):
        return {'pet%d' % i: P(rot=lift(az, a * (0.4 if k == 'u' else 1.0) + fl * sn(t, i * 0.21))) for i, (az, L, k, hw) in enumerate(PET)}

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

    def move(t):                    # a stately waddle: a lord does not hurry, the masher keeps time
        s = sn(t); liftL = max(0.0, sn(t, 0.0)); liftR = max(0.0, sn(t, 0.5)); c = sn(t, 0.25)
        return merge({'body': P(loc=(-0.10 * s, 0, 0.05 * abs(s)), rot=(5 + 1.5 * sn(t * 2), -6 * s, 6 * c)), 'spud': P(s=(1 + 0.02 * sn(t * 2, 0.1), 1, 1 - 0.025 * sn(t * 2, 0.1))), 'jaw': P(rot=(5 + 5 * abs(s), 0, 0)),
                      'legL': P(loc=(0, 0, 0.13 * liftL), rot=(-20 * c, 0, 0)), 'legR': P(loc=(0, 0, 0.13 * liftR), rot=(20 * c, 0, 0)), 'footL': P(rot=(16 * c, 0, 0)), 'footR': P(rot=(-16 * c, 0, 0)),
                      'armR': P(rot=(-10 + 12 * c, 0, 0)), 'foreR': P(rot=(-8 + 5 * sn(t, 0.4), 0, 0)), 'handR': P(rot=(10 - 6 * c, 3 * s, 0)), 'armL': P(rot=(-14 * c, 4 * s, 0)), 'foreL': P(rot=(-10 - 7 * sn(t, 0.4), 0, 0)), 'handL': P(rot=(8 * sn(t * 2), 0, 0)),
                      'butter': P(loc=(0.05 * sn(t, -0.1), 0.02, 0), rot=(3 * sn(t * 2, 0.3), 6 * sn(t, -0.1), 0)), 'browL': P(loc=(0, 0, -0.02)), 'browR': P(loc=(0, 0, 0.03))},
                     eyes(t, 1, 0.6), pets(3, 6, t * 1), pets(0, 3, t * 2), spr(9, t, 1, -6), tash(5 * sn(t * 2, 0.1), 5 * sn(t * 2, 0.1), 10 * sn(t * 2, -0.08)))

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

    # death: every eye flies open, the monocle drops, he keels over on his side like the vegetable he is, and the eyes shut one by one
    def death(t):
        fl = bump(t, 0.0, 0.10, 0.28); a = seg(t, 0.20, 0.52) ** 1.6; j = bump(t, 0.50, 0.56, 0.66); wob = sn(t * 7) * (1 - seg(t, 0.18, 0.26)) * seg(t, 0.02, 0.08)
        p = {'body': P(loc=(0.55 * a, 0, 0.60 * a + 0.06 * j), rot=(-8 * fl - 8 * a, 86 * a + 5 * wob, 0)), 'spud': P(s=(1 + 0.03 * fl - 0.05 * a, 1 + 0.06 * a + 0.05 * j, 1 + 0.05 * fl)), 'jaw': P(rot=(26 * fl + 20 * a, 0, 0)),
             'armR': P(rot=(-50 * fl - 26 * a, 34 * a, 0)), 'foreR': P(rot=(-20 * fl - 20 * a, 0, 0)), 'handR': P(rot=(10 * fl + 66 * a, 0, 30 * a)), 'armL': P(rot=(-70 * fl - 64 * a, -8 * a, 0)), 'foreL': P(rot=(-30 * a, 0, 0)), 'handL': P(rot=(24 * a, 0, 0)),
             'butter': P(loc=(0.06 * a, -0.10 * a, 0.10 * fl + 0.16 * seg(t, 0.44, 0.66)), rot=(0, 14 * seg(t, 0.44, 0.7), 10 * a)), 'browL': P(loc=(0, 0, 0.10 * fl)), 'browR': P(loc=(0, 0, 0.10 * fl)),
             'monocle': P(loc=(0.0, -0.30 * seg(t, 0.12, 0.3), -0.55 * seg(t, 0.14, 0.4)), rot=(70 * seg(t, 0.12, 0.4), 0, 0))}
        for b in ('legL', 'legR'):
            follow(m, p, b, 'body')
        kick = 16 * sn(t * 5) * a * (1 - seg(t, 0.6, 0.85)); p['footL'] = P(rot=(30 * a + kick, 0, 0)); p['footR'] = P(rot=(24 * a - kick, 0, 0))
        for i, b in enumerate(EN):
            shut = seg(t, 0.52 + 0.42 * ((i * 0.618) % 1.0), 0.57 + 0.42 * ((i * 0.618) % 1.0)); s = 1 + 0.35 * fl
            p[b] = P(s=(s, s, max(0.05, s * (1 - shut))))
        return merge(p, pets(16 * fl + 14 * j - 4 * a), spr(0, 0, 1, 14 * wob - 20 * a + 16 * j), tash(16 * fl - 14 * a + 14 * j, None, 20 * fl - 30 * a))
    for nm, dur, fn, lp in (('idle', 3.6, idle, True), ('move', 1.25, move, True), ('attack', 0.62, attack, False), ('hit', 0.36, hit, False), ('death', 2.0, death, False), ('cast', 1.6, cast, True), ('rage', 1.2, rage, True)):
        m.clip(nm, dur, fn, lp)


# ------------------------------------------------------------------ mama_brine
# Mama Brine: a matron of pure pickling brine who has outgrown her barrel and will not hear a word about it. She overflows the
# rim with her hands on her hips, in a gingham jar-cover for a bonnet and the jar's own lid for a crown (the opener bent its
# teeth up into points), a string of pearl onions at her throat and pickle slices for eyes. The little ones are still inside
# her, floating about with their faces to the glass. The barrel has cracked with her temper and glows through every seam.

def gherkin(m, c, ax, L, r, bone, col=None, up=(0, -1, 0), face=True, bonnet=None, mood=1, k=0):
    """A baby pickle: warty, bent, with a small face on the side that looks along `up`."""
    G = col or C('#4d8a22'); c = V(c); ax = V(ax).normalized(); f = V(up); f = (f - ax * f.dot(ax)).normalized(); s = ax.cross(f)
    prof = [(0, -0.5), (0.55, -0.44), (0.92, -0.26), (1.0, 0.0), (0.95, 0.22), (0.62, 0.42), (0, 0.5)]
    pc = m.lathe([(x * r, z * L) for x, z in prof], G, bone, base=c, axis=ax, n=9, thr=180, mat='gloss')
    for i, v in enumerate(pc['v']):
        h = (v - c).dot(ax) / L; pc['v'][i] = v + f * (0.35 * r * (4 * h * h - 0.5)) + (v - c - ax * h * L) * 0.10 * math.sin(i * 2.7)
    m.shade(pc, lambda q: mix(mix(G, C('#9fca4a'), 0.6 * smooth(-0.2, -0.5, (q - c).dot(ax) / L)), dark(G, 0.55), 0.5 * smooth(0.1, 0.6, nz(q, 9, k * 3))))
    for i in range(6):
        a = i * 2.4 + k; h = -0.34 + 0.13 * i; d = f * math.cos(a) + s * math.sin(a)
        if d.dot(f) < 0.55:
            m.ball(c + ax * h * L + d * r * 0.93, r * 0.17, light(G, 0.12), bone, mat='gloss', sub=0)
    if face:
        for sx in (1, -1):
            e = c + ax * 0.17 * L + s * sx * r * 0.42 + f * r * 0.74
            m.ball(e, r * 0.30, C('#fbf8e6'), bone, mat='gloss', sub=1); m.ball(e + f * r * 0.21, r * 0.16, C('#14100c'), bone, mat='gloss', sub=1)
        a0 = c - ax * 0.05 * L + f * r * 0.92
        m.rope([a0 + s * r * 0.36 + ax * r * 0.14 * mood, a0 - ax * r * 0.10 * mood + f * r * 0.05, a0 - s * r * 0.36 + ax * r * 0.14 * mood], [r * 0.05, r * 0.09, r * 0.05], C('#14100c'), w=bone, mat='gloss', n=4, sub=2)
    if bonnet:
        m.lathe([(r * 0.98, 0.30 * L), (r * 0.85, 0.40 * L), (r * 0.45, 0.52 * L), (0, 0.55 * L)], bonnet, bone, base=c, axis=ax, n=8, thr=180, mat='canvas')


@boss('mama_brine', tris=27500, size=4.4)
def mama_brine(m):
    BR = C('#b9c61e'); BRL = C('#e6ee7a'); BRD = C('#5f7a12'); CORE = C('#a9c91c'); WD = C('#94602f'); WDL = C('#c08d50'); WDD = C('#4f2f18'); HOOP = C('#8a6a34'); LID = C('#f0b72c')
    RED_ = C('#c22a2a'); CRM = C('#f6eeda'); LIPS = C('#c4142e'); RIND = C('#2f5f18'); FLESH = C('#cfe07a'); INK = C('#161009'); SHAD = C('#7a4fb0'); ONION = C('#f7f1e2'); DILL = C('#4e9a34'); TW = C('#b08a4a')
    m.dirt = C('#33280f'); m.dirt_h = 0.35; m.hue = 0.06; m.ao = 0.5
    ZT = 1.72; RB = lambda z: 1.10 + 0.17 * math.sin(math.pi * max(0, min(1, z / ZT)))
    O = V((0, 0.06, 0))
    m.bone('barrel', (0, 0.06, 0)); m.bone('core', (0, 0.06, 0.1), 'barrel'); m.bone('hips', (0, 0.06, 1.62), 'barrel'); m.bone('torso', (0, 0.10, 2.25), 'hips'); m.bone('head', (0, 0.05, 3.05), 'torso')
    HB = Lump((0, 0.0, 3.52), [((0, 0.0, 3.55), (0.70, 0.62, 0.60), (-12, 0, 0)), ((0, -0.10, 3.32), (0.66, 0.56, 0.38), (0, 0, 0))])
    m.bone('jaw', HB.at(0, -26)[0] + V((0, 0.2, 0.06)), 'head'); m.bone('mouth', HB.at(0, -22)[0], 'head')
    # ---- the barrel
    CR = 22                                                                # where it cracked (azimuth)
    for i in range(6):
        a = i * 60 + 30; m.bone('st%d' % i, O + az_dir(a) * 1.08, 'barrel')
    for i, z in enumerate((0.24, 0.80, 1.38)):
        m.bone('hoop%d' % i, O + V((0, 0, z)), 'barrel')
    NS = 18; rnd = random.Random(7)
    zig = lambda v, s: (1.3 + 4.6 * smooth(0.10, 1.0, v) + 1.9 * math.sin(v * 17 + s) * smooth(0.05, 0.3, v)) if v > 0.08 else 0.3
    for k in range(NS):
        ac = (k + 0.5) * 360 / NS; hw = 180 / NS; b = 'st%d' % (int(ac // 60)); t0 = rnd.random(); topz = ZT + rnd.uniform(-0.07, 0.05); bow = rnd.uniform(-0.012, 0.02)
        near = min(abs(ac + s * hw - CR) for s in (1, -1)) < 8.5; right = near and ac < CR
        if near:
            topz -= 0.10 if right else 0.30
        col = mix(mix(WD, WDL, t0 * 0.7), WDD, 0.45 * (rnd.random() < 0.3))

        def stave(u, v, ac=ac, near=near, right=right, topz=topz, bow=bow, hw=hw):
            lo, hi = ac - hw - 0.12, ac + hw + 0.12
            if near and right:
                hi -= zig(v, 0.0)
            elif near:
                lo += zig(v, 2.2)
            a = lo + (hi - lo) * u; z = 0.0 + topz * v + (0.07 * math.sin(u * 9 + ac) if v > 0.99 else 0)
            return O + az_dir(a) * (RB(z) + 0.05 + bow - 0.02 * abs(u * 2 - 1)) + V((0, 0, z))
        m.sheet(stave, 2, 7, 0.10, lambda u, v, c=col: mix(mix(c, WDL, 0.7 * abs(u * 2 - 1) ** 2 * 0.6), WDD, 0.55 * smooth(0.25, 0.0, v) + 0.35 * smooth(0.93, 1.0, v)), bone=b, mat='timber', thr=40)
    m.lathe([(0, 0.05), (0.98, 0.05), (1.06, 0.5), (1.12, 0.9), (1.08, 1.4), (1.0, 1.6)], CORE, 'core', base=O, n=24, thr=180, mat='lamp')      # brine behind the seams
    for i, z in enumerate((0.24, 0.80, 1.38)):
        r = RB(z) + 0.115; pc = m.lathe([(r - 0.05, -0.075), (r + 0.012, -0.075), (r + 0.03, -0.05), (r + 0.03, 0.05), (r + 0.012, 0.075), (r - 0.05, 0.075)], HOOP, 'hoop%d' % i, base=O + V((0, 0, z)), n=30, thr=40, mat='brass')
        m.shade(pc, lambda q: mix(mix(HOOP, C('#5a3018'), 0.8 * smooth(0.0, 0.5, nz(q, 2.6, 7))), LID, 0.35 * smooth(0.2, 0.6, nz(q, 4, 31))))
        for a in (74, 160, 250):
            m.ball(O + az_dir(a) * (r + 0.03) + V((0, 0, z)), 0.045, light(HOOP, 0.2), 'hoop%d' % i, mat='brass', sub=1)
    # the label, stuck on by hand
    def wrap(pc, a0, z0, out, roll=-5):
        c, s = math.cos(rad(roll)), math.sin(rad(roll))
        for i, v in enumerate(pc['v']):
            x, y = v.x * c - v.y * s, v.x * s + v.y * c; z = z0 + y; R_ = RB(z) + out + v.z
            pc['v'][i] = O + az_dir(a0 + math.degrees(x / 1.3)) * R_ + V((0, 0, z))
        m.skin(pc, lambda p: {'st5': 1.0}); return pc
    LA = -30
    pc = m.sheet(lambda u, v: ((u - 0.5) * 1.02, (v - 0.5) * 0.74, 0.0), 8, 5, 0.012, lambda u, v: mix(CRM, C('#b98d4a'), 0.75 * smooth(0.38, 0.5, max(abs(u - 0.5), abs(v - 0.5))) + 0.1), bone='st5', mat='canvas'); wrap(pc, LA, 1.06, 0.172)
    I3 = Matrix.Identity(3)
    for s, y, h, c in (("MAMA'S", 0.20, 0.20, LIPS), ('PICKLES', -0.02, 0.15, RIND), ('BEST BEFORE: YOU', -0.21, 0.07, INK)):
        wrap(m.text(s, (0, y, 0), I3, h, c, 'st5', mat='canvas', font_w=1.6), LA, 1.06, 0.186)

    # ---- herself
    J = dict(mat='jelly')
    BD = [((0, 0.06, 1.90), (1.30, 1.24, 0.46)), ((0, 0.10, 2.38), (1.02, 0.90, 0.66)), ((0, 0.12, 2.85), (0.86, 0.66, 0.42))]
    for (c, r), b in zip(BD, ('hips', 'torso', 'torso')):
        m.ell(c, r, BR, b, sub=3, fuse='j', **J)
    for sx in (1, -1):
        m.ell((sx * 0.40, -0.52, 2.62), (0.47, 0.40, 0.40), BR, 'torso', sub=3, fuse='j', **J)
    m.ell((0, 0.05, 3.55), (0.70, 0.62, 0.60), BR, 'head', rot=(-12, 0, 0), sub=3, fuse='j', **J); m.ell((0, -0.06, 3.30), (0.64, 0.54, 0.34), BR, 'head', sub=3, fuse='j', **J)
    for sx in (1, -1):
        m.ell(HB.at(sx * 38, -14, -0.12)[0], (0.27, 0.25, 0.25), BR, 'head', fuse='j', **J)
    p, n = HB.at(0, 0, -0.02); m.ell(p, (0.11, 0.13, 0.10), BR, 'head', fuse='j', **J)
    for i, (az, L, r) in enumerate(((-3, 0.30, 0.16), (-62, 0.34, 0.15), (-88, 0.68, 0.19), (66, 0.60, 0.18), (92, 0.36, 0.15), (126, 0.7, 0.19), (168, 0.45, 0.17), (-150, 0.66, 0.18), (-118, 0.32, 0.15), (38, 1.0, 0.13))):      # spilling over the rim
        d = az_dir(az); q = [O + d * 1.10 + V((0, 0, 1.92)), O + d * 1.36 + V((0, 0, 1.74)), O + d * (RB(1.74 - L) + 0.17) + V((0, 0, 1.74 - L * 0.6)), O + d * (RB(1.74 - L) + 0.16) + V((0, 0, 1.74 - L))]
        m.tube(q, [r * 1.3, r, r * 0.62, r * 0.8], BR, 'hips', fuse='j', **J); m.ell(q[-1], r * 0.95, BR, 'hips', fuse='j', **J)
    m.share['j'] = 5600
    for i in range(12):                                                    # and pooling round her feet
        a = i * 30 + 10 * math.sin(i * 3.3); r = 1.28 + 0.16 * math.sin(i * 2.1) + (0.28 if 20 < a < 50 else 0); m.ell(O + az_dir(a) * r + V((0, 0, 0.05)), (0.42 + 0.08 * math.sin(i * 1.3), 0.36, 0.065), BR, 'root', fuse='pud', **J)
    m.share['pud'] = 700
    SH = {sx: V((sx * 0.80, 0.10, 2.90)) for sx in (1, -1)}; EL = {sx: V((sx * 1.62, 0.22, 2.42)) for sx in (1, -1)}; HA = {sx: V((sx * 1.36, -0.62, 2.06)) for sx in (1, -1)}
    for sx, s in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + s, SH[sx], 'torso'); m.bone('fore' + s, EL[sx], 'arm' + s); m.bone('hand' + s, HA[sx], 'fore' + s); sh, el, ha = SH[sx], EL[sx], HA[sx]
        m.tube([sh, sh.lerp(el, 0.5) + V((0, 0, 0.09)), el, el.lerp(ha, 0.55) + V((sx * 0.05, 0, 0)), ha], [0.38, 0.33, 0.27, 0.25, 0.20], BR, bones=['arm' + s, 'arm' + s, 'fore' + s, 'fore' + s], fuse='arm', n=12, **J)
        m.ell(ha + V((0, -0.06, 0)), (0.25, 0.27, 0.20), BR, 'hand' + s, fuse='arm', **J)
        for k in range(4):
            a = rad(-50 + 30 * k); d = V((-sx * (0.75 - 0.22 * k), -0.55 - 0.12 * k, -0.35)).normalized(); q = ha + V((-sx * 0.10 + sx * 0.10 * k, -0.18, 0.02 - 0.02 * k))
            m.tube([q, q + d * 0.20, q + d * 0.36 + V((0, 0, -0.07))], [0.105, 0.095, 0.07], BR, bone='hand' + s, fuse='arm', **J)
        m.tube([el + V((0, 0.1, -0.05)), el + V((sx * 0.02, 0.12, -0.30)), el + V((sx * 0.02, 0.12, -0.48))], [0.13, 0.05, 0.075], BR, bone='fore' + s, fuse='arm', **J)        # drips at the elbow
    m.share['arm'] = 2700; m.voxel = {'j': 0.05, 'arm': 0.036, 'pud': 0.03}
    tone = lambda q: mix(mix(BRD, BR, smooth(1.0, 2.4, q.z)), BRL, 0.55 * smooth(3.0, 3.9, q.z) + 0.15 * smooth(0, 0.5, nz(q, 1.6, 3)))
    m.shade([p for p in m.pieces if p['mat'] == 'jelly'], tone)
    deep = lambda q: tuple(4.2 * x for x in mix(mix(C('#dce83a'), C('#9fb31a'), smooth(1.7, 2.7, q.z)), C('#4f6a10'), 0.85 * smooth(2.4, 3.3, q.z) * smooth(3.7, 3.2, q.z) + 0.25 * smooth(0, 0.5, nz(q, 1.5, 4))))
    # the light inside: the far walls of her, seen through the near ones
    def inside(c, r, b, k=0.93):
        pc = m.ball(c, tuple(x * k for x in r), CORE, b, mat='lamp', sub=3); pc['f'] = [f[::-1] for f in pc['f']]; m.shade(pc, deep)
    for (c, r), b in zip(BD, ('hips', 'torso', 'torso')):
        inside(c, r, b)
    inside((0, 0.05, 3.52), (0.68, 0.60, 0.60), 'head')
    for (x, y, z, r) in ((0.62, -0.42, 2.10, 0.06), (-0.66, -0.35, 2.55, 0.05), (0.10, -0.55, 2.15, 0.045), (-0.25, -0.60, 2.95, 0.04), (0.55, -0.30, 3.00, 0.05), (0.30, -0.35, 3.85, 0.045), (-0.15, -0.75, 2.40, 0.035), (-0.80, -0.55, 2.00, 0.055)):
        m.ball((x, y, z), r, C('#f8ffd0'), 'torso' if z < 3.2 else 'head', mat='gloss', sub=1)
    # ---- the little ones
    PK = [((-0.36, -0.42, 2.34), (0.5, 0.1, 1), .52, .15, None, 1), ((0.40, -0.44, 2.36), (-0.35, 0.1, 1), .48, .145, CRM, 1), ((0.02, -0.52, 1.98), (1, 0, 0.25), .48, .14, None, -1), ((-0.72, -0.40, 1.95), (0.3, 0, 1), .36, .11, C('#e8a0b0'), 1),
          ((0.74, -0.38, 2.00), (-0.6, 0, 1), .36, .11, None, 1), ((0.0, 0.52, 2.45), (0.4, 0, 1), .44, .125, None, 1)]
    for i, (c, ax, L, r, bn, mood) in enumerate(PK):
        c = V(c); m.bone('pk%d' % i, c); gherkin(m, c, ax, L, r, 'pk%d' % i, up=(0, -1 if c.y < 0 else 1, 0.35), bonnet=bn, mood=mood, k=i)
    c = O + az_dir(20) * 1.20 + V((0, 0, 1.08)); m.bone('peek', c, 'barrel'); gherkin(m, c, (0.15, 0, 1), 0.60, 0.165, 'peek', up=az_dir(20), k=9)              # this one has found the crack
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
            return 0.62
        a = 0.30 + 0.30 * smooth(3.05, 3.35, p.z) + 0.42 * smooth(1.80, 1.45, p.z) + 0.10 * smooth(0.5, 1.0, abs(n.z))
        return max(a, 0.86 * smooth(0.85, 1.20, abs(p.x)) if p.z > 1.80 else 0)
    m.finish = dict(alpha=alpha, emis=(0.10, 0.125, 0.008), rough=0.08, glow={'glow_': 0.25})

    # ---------------------------------------------------------------- animation
    PB = ['pk%d' % i for i in range(len(PK))]

    def inner(p, t, lag=(0, 0, 0), amt=1.0, spin=0.0):
        """The little ones bob about inside her, a beat late; the bonnet sits on whatever the head does."""
        ba = p.get('barrel')
        if ba:                                                              # a barrel that tips stands on its rim
            ba[2] += 1.14 * math.hypot(math.sin(rad(ba[3])), math.sin(rad(ba[4])))
        for i, b in enumerate(PB):
            follow(m, p, b, 'torso'); q = p[b]; f = 1 if i % 2 else 2
            q[0] += 0.05 * amt * sn(t, i * 0.21) + lag[0] * (0.6 + 0.12 * i); q[1] += 0.04 * amt * sn(t, i * 0.37 + 0.2) + lag[1] * (0.6 + 0.1 * i); q[2] += 0.07 * amt * sn(t * f, i * 0.29) + lag[2] * (0.6 + 0.12 * i)
            q[3] += 9 * amt * sn(t, i * 0.4); q[4] += 16 * amt * sn(t, i * 0.27) + spin * (1 if i % 2 else -1); q[5] += 14 * amt * sn(t, i * 0.33)
        return p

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
        p = merge(wob(1, t), {'torso': P(rot=(1.5 * sn(t, 0.1), 3 * sn(t, 0.2), 4 * sn(t, 0.3))), 'head': P(rot=(3 * sn(t, 0.0), -5 * sn(t, 0.12), 6 * sn(t, 0.4))), 'armL': P(rot=(2 * sn(t, 0.3), -3 * sn(t), 0)), 'armR': P(rot=(2 * sn(t, 0.3), 3 * sn(t), 0)), 'handR': P(rot=(-14 * tap, 0, 0)),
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
        p = merge(p, talk(1.1 * max(w, k)), lids(-0.2 * w))
        return hat(inner(p, 0, (0, 0.10 * w - 0.14 * k, -0.06 * w + 0.05 * k), 0.0, 40 * j), 0.05 * w + 0.22 * bump(t, 0.40, 0.50, 0.68), (-6 * w + 10 * j, 0, 0))
    m.clip('attack', 0.62, attack, False)

    def hit(t):
        k = bump(t, 0.0, 0.2, 0.8); r = sn(t * 3) * (1 - t)
        p = merge({'barrel': P(rot=(-5 * k, 0, 0)), 'hips': P(s=(1 + 0.05 * r, 1 + 0.05 * r, 1 - 0.07 * r)), 'torso': P(rot=(-13 * k, 5 * r, 9 * k), s=(1 + 0.05 * r, 1 + 0.05 * r, 1 - 0.09 * k)), 'head': P(rot=(-12 * k, 0, 9 * k)), 'armL': P(rot=(-34 * k, -30 * k, 0)), 'armR': P(rot=(-34 * k, 30 * k, 0)),
                   'browL': P(loc=(0, 0, 0.08 * k)), 'browR': P(loc=(0, 0, 0.08 * k)), 'peek': P(loc=(0, 0, -0.3 * k))}, talk(0.9 * k), lids(0.5 * k))
        return hat(inner(p, 0, (0, -0.08 * k, 0.05 * r), 0.0, 30 * r), 0.16 * k, (-14 * k, 10 * k, 0))
    m.clip('hit', 0.36, hit, False)

    def cast(t):                    # the Vinegar Bath: arms up, everything in her coming to the boil
        q = sn(t); b = sn(t * 4)
        p = merge({'barrel': P(rot=(1.5 * sn(t * 4), 1.5 * sn(t * 4, 0.25), 0)), 'hips': P(s=(1.05 + 0.02 * b, 1.05 + 0.02 * b, 1.05 - 0.02 * b)), 'torso': P(rot=(-9 + 2 * q, 2 * sn(t * 2), 0), s=(1.05 - 0.02 * b, 1.05 - 0.02 * b, 1.06 + 0.03 * b)), 'head': P(rot=(-9 + 3 * q, 3 * sn(t * 2, 0.2), 0)),
                   'armL': P(rot=(-118 + 5 * q, -46 + 5 * sn(t * 2), 0)), 'armR': P(rot=(-118 - 5 * q, 46 + 5 * sn(t * 2), 0)), 'foreL': P(rot=(-34 + 8 * sn(t * 2, 0.3), 0, 0)), 'foreR': P(rot=(-34 + 8 * sn(t * 2, 0.8), 0, 0)), 'handL': P(rot=(20 * sn(t * 2, 0.4), 0, 0)), 'handR': P(rot=(20 * sn(t * 2, 0.9), 0, 0)),
                   'browL': P(loc=(0, 0, 0.07)), 'browR': P(loc=(0, 0, 0.07)), 'peek': P(loc=(0, 0, 0.06 * abs(b)))}, talk(1.0 + 0.25 * sn(t * 3)), lids(-0.25))
        return hat(inner(p, t, (0, 0, 0.08), 2.4), 0.05 + 0.03 * abs(b), (0, 3 * b, 0))
    m.clip('cast', 1.6, cast, True)

    def rage(t):
        b = sn(t * 4)
        p = merge(wob(2.2, t, 2), {'barrel': P(rot=(3, 1.4 * b, 0)), 'torso': P(rot=(8, 0, 2 * b)), 'head': P(rot=(4, 2 * b, 0)), 'armL': P(rot=(-16, -16 + 3 * b, 0)), 'armR': P(rot=(-16, 16 + 3 * b, 0)), 'browL': P(loc=(0, 0, -0.07), rot=(0, 18, 0)), 'browR': P(loc=(0, 0, -0.07), rot=(0, -18, 0)), 'peek': P(loc=(0, 0, -0.25))}, talk(0.5 + 0.2 * b), lids(0.12))
        return hat(inner(p, t, amt=1.6), 0.02, (0, 2 * b, 0))
    m.clip('rage', 1.2, rage, True)

    # death: the hoops let go, the staves fall open like a flower, and she goes everywhere. The lid spins down last, on top of
    # what is left of her face, and the little ones slide out onto the floor, delighted.
    LAND = [V((-0.95, -1.75, 0.13)), V((0.85, -1.95, 0.13)), V((-0.10, -2.15, 0.13)), V((-1.95, -0.95, 0.12)), V((1.95, -0.85, 0.12)), V((0.5, 1.9, 0.13))]

    def death(t):
        sw = bump(t, 0.0, 0.14, 0.26); op = seg(t, 0.18, 0.42) ** 1.5; j = bump(t, 0.42, 0.47, 0.56); a = seg(t, 0.20, 0.62); wb = sn(t * 5) * bump(t, 0.35, 0.55, 0.9)
        p = {'core': P(s=(1 + 0.35 * a, 1 + 0.35 * a, 1 - 0.93 * a)), 'hips': P(loc=(0, 0, 0.08 * sw - 1.50 * a), s=(1 + 0.06 * sw + 0.42 * a + 0.04 * wb, 1 + 0.06 * sw + 0.42 * a + 0.04 * wb, 1 + 0.08 * sw - 0.62 * a - 0.04 * wb)),
             'torso': P(loc=(0, -0.10 * a, -0.22 * a), rot=(-8 * sw, 0, 0), s=(1 + 0.14 * a, 1 + 0.14 * a, 1 - 0.42 * a)), 'head': P(loc=(0, -0.14 * a, -0.42 * a), rot=(-14 * sw - 22 * a, 0, 6 * a), s=(1 + 0.02 * a, 1 + 0.02 * a, 1 + 0.35 * a)),
             'armL': P(rot=(-70 * sw - 20 * a, -30 * sw + 26 * a, 0)), 'armR': P(rot=(-70 * sw - 20 * a, 30 * sw - 26 * a, 0)), 'browL': P(loc=(0, 0, 0.08 * sw)), 'browR': P(loc=(0, 0, 0.08 * sw)), 'peek': P(loc=tuple(az_dir(20) * 1.45 * op + V((0, 0, -0.88 * op))), rot=(-84 * op, 0, 20 * op))}
        for i in range(6):
            d = 0.03 * ((i * 5) % 6); o = seg(t, 0.16 + d, 0.40 + d) ** 1.8; az = i * 60 + 30; p['st%d' % i] = P(loc=tuple(az_dir(az) * 0.30 * o), rot=tuple(-x for x in lift(az, 0)) if o <= 0 else lift(az, -84 * o + 5 * j, 0))
        for i, z in enumerate((0.24, 0.80, 1.38)):
            f = seg(t, 0.14 + 0.03 * (2 - i), 0.36 + 0.03 * i) ** 1.7; p['hoop%d' % i] = P(loc=(0.12 * i * f, -0.10 * i * f, -(z - 0.12 - 0.05 * i) * f), rot=(4 * i * f, -5 * i * f + 6 * j, 20 * f), s=(1 + 0.22 * f, 1 + 0.22 * f, 1))
        p = merge(p, talk(1.1 * sw + 0.5 * a), lids(-0.3 * sw + 0.9 * seg(t, 0.55, 0.8))); inner(p, t, amt=0.0)
        for i, b in enumerate(PB):
            f = seg(t, 0.26 + 0.03 * i, 0.60 + 0.03 * i); follow(m, p, b, 'torso', f, (LAND[i], Quaternion((0, 0, 1), rad(50 * i - 120)) @ Quaternion((1, 0, 0), rad(-88))))
            p[b][2] += 0.75 * 4 * f * (1 - f) * 0.5 + 0.10 * max(0, sn(t * 4, i * 0.3)) * seg(t, 0.66, 0.7) * (1 - seg(t, 0.9, 1.0))
        hat(p); q = p['bonnet']; f = seg(t, 0.16, 0.74); q[2] = (1 - f) * q[2] + f * (1.52 - 4.03) + 1.1 * 4 * f * (1 - f) * 0.55; q[1] = (1 - f) * q[1] + f * 0.12; q[3] = (1 - f) * q[3] + 6 * f; q[4] = (1 - f) * q[4] + 12 * f + 10 * sn(t * 6) * seg(t, 0.72, 0.76) * (1 - seg(t, 0.8, 0.98)); q[5] = 540 * f
        return p
    m.clip('death', 2.2, death, False)
