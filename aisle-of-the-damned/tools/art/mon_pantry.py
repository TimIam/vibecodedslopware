"""The packs of the Bone Pantry (see monsters.py; kit monlib_b.py, the ghost on monlib_a.py): Shelf-Stocker Skeleton,
Pantry Ghoul, Ectoplasm Spill, Marrow Hound. One family: old bone, tins and price tags, and the violet soul light."""
import math, os, random, json, struct
import numpy as np
import monlib
from monlib_b import *
import monlib_a as A
from mon_things import fall_apart

VIO = C('#9a3cff'); VIOL = C('#cf74ff'); STL = C('#c3cad2'); STLD = C('#7d8791'); TWINE = C('#efe6d2'); TWR = C('#c8372c')
RED2 = C('#d23a24'); TEAL = C('#1f8f8a'); YEL = C('#f2b21c'); CREAM = C('#f3e7c6'); GRN = C('#4f9a3a'); BLU = C('#2f62b8')
B_, FE, PA, TI, CL = 'srfw_bone', 'srfw_iron', 'srfw_paper', 'srfw_timber', 'srfw_cloth'

# ------------------------------------------------------------------ soul light
# The one violet light all four share. Painted, not flat: mat='soul' is an unlit material that shows its vertex colours,
# so a flame can be white-hot at the root and indigo at the tip. It counts as a glow (no shading, no grime baked in).
GLOW_PEAK['soul'] = 1.0; GLOW_BASE['soul'] = 1.0
SOUL_K = 1.7                                                         # how far over white the hottest paint goes (the bloom starts at 1.7)
SOUL = ((0.0, C('#22085c')), (0.3, C('#6a18e0')), (0.62, C('#b04dff')), (0.85, C('#eab0ff')), (1.0, C('#fff2ff')))


def soul(k):
    """0 = the dying tip, 1 = the hot core."""
    k = max(0.0, min(1.0, k))
    for (a, ca), (b_, cb) in zip(SOUL, SOUL[1:]):
        if k <= b_:
            return mix(ca, cb, (k - a) / (b_ - a))
    return SOUL[-1][1]


def lit(m, fn):
    """with lit(m, heat): soul pieces made inside are painted by heat(point) -> 0..1."""
    return m.st(tint=0.0, vfn=lambda p, c: soul(fn(V(p))))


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
        if mt['name'].startswith('soul_'):
            mt.pop('emissiveFactor', None); mt['name'] = 'glow_soul'; mt['extensions'] = {'KHR_materials_unlit': {}}; mt['pbrMetallicRoughness'] = dict(baseColorFactor=[SOUL_K] * 3 + [1], metallicFactor=0, roughnessFactor=1)
            js['extensionsUsed'] = sorted(set(js.get('extensionsUsed', []) + ['KHR_materials_unlit']))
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
                q = np.concatenate([q[:, :3], np.ones((len(q), 1)) if n < 4 else q[:, 3:]], 1); raw = np.round(np.clip(q, 0, 1) * 65535).astype('<u2').tobytes(); a.update(componentType=5123, type='VEC4', normalized=True)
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


def inner(pts, col, glow=0.5, bed=0.3):
    """Paint for a bent bone lying round a light: its near side dark and violet, its far side pale. For m.paintfn."""
    pts = [V(p) for p in pts]; mid = sum(pts, V((0, 0, 0))) / len(pts); mid = V((0, mid.y, mid.z))

    def fn(p, c):
        p = V(p); q = min((a.lerp(b_, t / 6) for a, b_ in zip(pts, pts[1:]) for t in range(7)), key=lambda x: (x - p).length); d = (p - q); o = (q - mid); o.y = 0
        k = d.normalized().dot(o.normalized()) if d.length > 1e-5 and o.length > 1e-5 else 0
        return mix(mix(dark(col, bed), C('#6a22c8'), glow), light(col, 0.12), max(0.0, min(1.0, 0.45 + 0.75 * k)))
    return fn



def aged(m, skins, base, ivory, brown):
    """Old bone: ivory where the light falls, brown underneath and in the crooks. Every srfw_bone piece near the base colour."""
    def tone(c, n):
        k = 0.5 + 0.5 * n; return mix(mix(brown, c, 0.45), c, min(1, k * 2)) if k < 0.5 else mix(c, ivory, 0.85 * (k - 0.5) * 2)
    for sk in skins.values():
        N = sk.normals(); sk.C = np.array([tone(tuple(c), n[2]) if min(c[0], c[1]) > 0.12 else tuple(c) for c, n in zip(sk.C, N)])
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
        m.tube([q[0], q[1], q[1].lerp(q[2], 0.5), q[2], q[2].lerp(q[3], 0.5), q[3], q[4]], [s * 0.27, s * 0.3, s * 0.2, s * 0.3, s * 0.19, s * 0.27, s * 0.2], col, bone, fuse=None, mat=B_, n=6, sub=1)
    t = [c - o * s * 0.5 + w * s * 0.5 * thumb + a * s * 0.5, c + w * s * 0.95 * thumb + a * s * 0.85, c + o * s * 0.6 + w * s * 0.75 * thumb + a * s * 0.95]
    m.tube([t[0], t[0].lerp(t[1], 0.5), t[1], t[1].lerp(t[2], 0.5), t[2]], [s * 0.3, s * 0.22, s * 0.31, s * 0.21, s * 0.26], col, bone, fuse=None, mat=B_, n=6, sub=1)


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
    m.lathe(prof[1:] if top else prof[2:-2], STL, bone, base=c, axis=ax, n=n, mat=FE, thr=62)
    m.lathe([(r * 0.94, h * 0.16), (r * 1.01, h * 0.17), (r * 1.01, h * 0.84), (r * 0.94, h * 0.85)], col, bone, base=c, axis=ax, n=n, mat=PA, thr=45)
    if badge is None:                                                # the ones behind the ribs do without
        return
    m.lathe([(r * 0.98, h * 0.36), (r * 1.04, h * 0.37), (r * 1.04, h * 0.64), (r * 0.98, h * 0.65)], badge, bone, base=c, axis=ax, n=n, mat=PA, thr=45)
    f = V(face) - ax * V(face).dot(ax)
    if f.length > 0.1:
        f.normalize(); rivet(m, c + ax * h * 0.5 + f * r * 1.02, f, r * 0.34, dark(col, 0.8), bone, mat=PA, h=0.25, k=7)


def lash(m, p, ax, r, bone, n=2, col=TWINE, th=0.013):
    """Butcher's twine wound round a joint, with a bow's worth of loose ends."""
    ax = V(ax).normalized()
    for i in range(n):
        m.torus(V(p) + ax * (i - (n - 1) / 2) * th * 2.1, r, th, col if i % 2 == 0 else TWR, bone, rot=_align(ax), mat=CL, n=8, m=4)
    s = ax.orthogonal().normalized(); q = V(p) + s * r
    for k in (-1, 1):
        d = (s * 0.7 + ax.cross(s) * k).normalized(); m.cone(q, q + d * r * 1.5 - V((0, 0, r * 0.6)), th * 0.8, th * 0.5, col, bone, n=3, mat=CL)


def skullpaint(m, g, c, r, sx, sy, sz, DK):
    for s_ in (1, -1):
        m.sculpt(g, s_bulge(c + V((s_ * sx, sy, sz)), r, -r[0] * 1.6)); m.paint(c + V((s_ * sx, sy + r[1] * 0.45, sz)), tuple(x * 1.18 for x in r), DK, 1.0, 0.74, 0.0, group=g)


# ------------------------------------------------------------------ mon_pantry_skeleton
# He was told to fill the shelves, so he became one. A plank for shoulders with the price strip still on it, tins
# between the ribs, a jar of soul where the heart was, a lid for a shield and a can opener nobody should own.

@model('mon_pantry_skeleton', tris=8900, size=1.9)
def mon_pantry_skeleton(m):
    b(m)
    BN = C('#bda478'); BND = C('#4a2f1e'); DK = C('#1a1018')
    m.alias = {CL: PA, 'srfw_canvas': PA}; m.dirt = (C('#4c3a2a'), 0.4, 0.55); m.cavity = 0.7
    m.later(lambda skins: aged(m, skins, BN, C('#ecdcb0'), BND))
    r = skeleton(m, H=1.84, hip=0.47, hunch=16, y0=0.07, sh_w=0.31, hip_w=0.12, stance=1.7, knee=0.09, neck=0.06, head_r=0.21, head_fwd=0.17, ua=0.32, fa=0.31, hand=0.11,
                 armR=dict(spread=30, swing=8, elbow=88, twist=22), armL=dict(spread=30, swing=26, elbow=74, twist=-30), turn=14)
    Q, Hc, S, Pc = r.Q, r.Hc, r.S, r.Pc
    # ---- skull: long, lantern-jawed, one socket bigger than the other
    m.bone('jaw', Hc + V((0, 0.02, -0.09)), 'head')
    g = m.group('skull', voxel=0.011, tris=1150, smooth=4, cavity=0.55)
    m.ell(Hc + V((0, 0.03, 0.05)), (0.17, 0.195, 0.165), BN, 'head', fuse=g, mat=B_)
    m.ell(Hc + V((0, -0.115, -0.06)), (0.105, 0.085, 0.095), BN, 'head', fuse=g, mat=B_)
    for sx in (1, -1):
        m.cap(Hc + V((sx * 0.025, -0.155, 0.075 + 0.012 * sx)), Hc + V((sx * 0.135, -0.11, 0.115 - 0.02 * sx)), 0.034, 0.028, BN, 'head', fuse=g, mat=B_)
        m.cap(Hc + V((sx * 0.06, -0.15, -0.05)), Hc + V((sx * 0.165, -0.03, -0.03)), 0.034, 0.026, BN, 'head', fuse=g, mat=B_)
    for sx in (1, -1):                                               # his eyes light his own brow and cheeks
        m.paint(Hc + V((sx * 0.085, -0.15, 0.03)), (0.085, 0.08, 0.095), C('#9a5ae0'), 0.75, 0.25, 0.0, group=g)
    skullpaint(m, g, Hc, (0.056, 0.075, 0.056), 0.076, -0.165, 0.022, DK)
    m.sculpt(g, s_bulge(Hc + V((0, -0.2, -0.045)), (0.022, 0.05, 0.032), -0.05)); m.paint(Hc + V((0, -0.19, -0.045)), (0.03, 0.05, 0.042), DK, 1.0, 0.6, 0.0, group=g)
    m.sculpt(g, s_groove([Hc + V((-0.1, -0.1, 0.13)), Hc + V((-0.14, -0.03, 0.12)), Hc + V((-0.12, 0.04, 0.17))], 0.009, 0.016)); m.sculpt(g, s_lumps(9, 0.006))
    m.paint(Hc + V((0, 0.1, -0.1)), (0.24, 0.2, 0.1), BND, 0.8, group=g)
    g = m.group('jawb', voxel=0.011, tris=300)
    m.tube([Hc + V((-0.13, 0.0, -0.085)), Hc + V((-0.11, -0.1, -0.185)), Hc + V((0, -0.185, -0.215)), Hc + V((0.11, -0.1, -0.185)), Hc + V((0.13, 0.0, -0.085))], [0.028, 0.034, 0.048, 0.034, 0.028], BN, 'jaw', fuse=g, mat=B_, n=8)
    for i in range(6):
        x = -0.07 + 0.028 * i; y = -0.185 + 3.5 * x * x
        if i != 4:
            m.bx(Hc + V((x, y, -0.128)), (0.025, 0.022, 0.045), light(BN, 0.4), 'head', mat=B_, bevel=0.006)
        if i != 1:
            m.bx(Hc + V((x, y + 0.008, -0.178 + 0.01 * (i % 2))), (0.024, 0.022, 0.04), light(BN, 0.32), 'jaw', mat=B_, bevel=0.006)
    m.bone('eyes', Hc + V((0, -0.08, 0.022)), 'head')
    for sx, rr in ((1, 0.042), (-1, 0.03)):
        soul_eye(m, Hc + V((sx * 0.076, -0.098, 0.022)), rr * 1.1, (sx * 0.12, -1, 0.05), 'eyes')
    # ---- the hat: a tin of beans, opened badly, its lid still on by a thread
    Rh = Euler((rad(-16), rad(11), 0)).to_matrix(); ax = Rh @ V((0, 0, 1)); h0 = Hc + V((-0.02, 0.05, 0.165)); hr, hh = 0.142, 0.2
    m.lathe([(0, 0), (hr * 0.95, 0), (hr * 1.04, 0.014), (hr * 0.97, 0.03), (hr * 0.97, hh - 0.03), (hr * 1.04, hh - 0.012), (hr * 0.98, hh), (hr * 0.88, hh - 0.012), (hr * 0.86, hh * 0.72), (0, hh * 0.72)], STL, 'head', base=h0, axis=ax, n=14, mat=FE, thr=45)
    m.lathe([(hr * 0.96, 0.034), (hr * 1.02, 0.036), (hr * 1.02, hh - 0.036), (hr * 0.96, hh - 0.034)], RED2, 'head', base=h0, axis=ax, n=14, mat=PA, thr=45)
    m.lathe([(hr * 0.99, 0.075), (hr * 1.05, 0.077), (hr * 1.05, 0.128), (hr * 0.99, 0.13)], CREAM, 'head', base=h0, axis=ax, n=14, mat=PA, thr=45)
    f = Rh @ V((0, -1, 0)); rivet(m, h0 + ax * 0.102 + f * hr * 1.02, f, 0.05, GRN, 'head', mat=PA, h=0.25, k=8)
    rnd = random.Random(3)
    for i in range(9):
        a, q = rnd.uniform(0, math.tau), rnd.uniform(0.02, 0.095); rivet(m, h0 + Rh @ V((q * math.cos(a), q * math.sin(a), hh * 0.73)), ax + V((rnd.uniform(-0.3, 0.3), rnd.uniform(-0.3, 0.3), 0)), 0.034, C('#d8601c'), 'head', mat=B_, h=0.9, k=6)
    hinge = h0 + Rh @ V((0.02, hr * 0.98, hh)); m.bone('lid', hinge, 'head')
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
    # ---- the ribs are shelving: each pair bows out and stops at the front like a shelf guard, tins in between
    for k, w, dp in ((0.95, 0.2, 0.17), (0.74, 0.25, 0.215), (0.53, 0.25, 0.215), (0.34, 0.215, 0.18)):
        o = Q(k, 0.07)
        for sx in (1, -1):
            pts = [o + V((sx * 0.03, 0.03, 0.01)), o + V((sx * w * 0.85, 0.05, 0.02)), o + V((sx * w, -dp * 0.45, -0.005)), o + V((sx * w * 0.86, -dp * 1.0, -0.02)), o + V((sx * w * 0.42, -dp * 1.3, -0.018))]
            with m.paintfn(inner(pts, light(BN, 0.2), 0.45 if 0.4 < k < 0.8 else 0.12, 0.3)):
                m.tube(pts, [0.022, 0.027, 0.029, 0.027, 0.022], BN, 'chest', fuse=None, mat=B_, n=5, sub=1, thr=180)
            rivet(m, o + V((sx * w * 0.44, -dp * 1.28, -0.018)), (-sx, -0.4, 0), 0.03, light(BN, 0.15), 'chest', mat=B_, h=1.0, k=6)
    tins = ((0.36, ((-0.12, 0.066, 0.13, TEAL), (0.02, 0.066, 0.13, YEL), (0.145, 0.052, 0.11, RED2))), (0.565, ((-0.135, 0.062, 0.12, RED2), (0.14, 0.066, 0.13, GRN))), (0.785, ((-0.09, 0.052, 0.1, YEL), (0.08, 0.055, 0.1, BLU))))
    for k, row in tins:
        c = Q(k, -0.055); m.bx(c + V((0, 0.02, -0.006)), (0.4, 0.24, 0.012), BND, 'chest', rot=(6, 0, 0), mat=TI, bevel=0.0)
        for x, tr, th_, col in row:
            tin(m, c + V((x, -0.03 + 0.02 * math.sin(x * 40), 0.0)), tr, th_, col, 'chest', ax=(0.05 * math.sin(x * 60), -0.1, 1), n=7, badge=None, top=False)
    # the heart: a jar of soul with a pinch of light left in it
    m.bone('heart', Q(0.62, -0.09), 'chest'); c = Q(0.565, -0.085)
    # white in the middle of the glass, violet out to a dark edge, a bright line where the lid sits
    with lit(m, lambda p: 0.8 if p.z > c.z + 0.112 else 1.1 - 1.05 * (abs(p.x - c.x) / 0.07) ** 1.5 - 0.55 * (abs(p.z - c.z - 0.06) / 0.06) ** 2):
        m.lathe([(0, 0), (0.058, 0.0), (0.07, 0.02), (0.072, 0.045), (0.072, 0.075), (0.069, 0.1), (0.057, 0.118), (0.052, 0.125)], VIO, 'heart', base=c, axis=(0, -0.1, 1), n=14, mat='soul', thr=180)
    m.lathe([(0, 0.12), (0.056, 0.12), (0.056, 0.155), (0, 0.155)], C('#c89a3c'), 'heart', base=c, axis=(0, -0.1, 1), n=9, mat=FE, thr=40)
    # ---- pelvis, limbs, collarbones
    GRIP = V((0.5, -0.9, 0.12)).cross(V((0, 0, 1))).normalized() * -1; g = m.group('bones', voxel=0.013, tris=1100)
    for sx in (1, -1):
        nm = r.side(sx)
        m.tube([Pc + V((sx * 0.03, 0.06, 0.02)), Pc + V((sx * 0.13, 0.06, 0.08)), Pc + V((sx * 0.18, -0.02, 0.04)), Pc + V((sx * 0.1, -0.09, -0.05)), Pc + V((0, -0.1, -0.06))], [0.04, 0.045, 0.047, 0.04, 0.035], BN, 'body', fuse=g, mat=B_, n=8)
        m.tube([S + V((0, -0.05, 0.0)), S + V((sx * 0.16, -0.07, 0.0)), r.sh[sx]], [0.025, 0.027, 0.036], BN, 'chest', fuse=g, mat=B_, n=7)
        for a, b_, bn, ra, rk in ((r.sh[sx], r.el[sx], 'arm' + nm, 0.034, 0.056), (r.el[sx], r.wr[sx], 'fore' + nm, 0.03, 0.047), (r.hj[sx], r.kn[sx], 'leg' + nm, 0.042, 0.068), (r.kn[sx], r.an[sx], 'shin' + nm, 0.036, 0.057)):
            m.tube([a, a.lerp(b_, 0.18), a.lerp(b_, 0.5), a.lerp(b_, 0.82), b_], [rk, ra * 1.15, ra * 0.92, ra * 1.1, rk], BN, bn, fuse=g, mat=B_, n=8)
        m.ell(r.kn[sx] + V((0, -0.045, 0.0)), (0.045, 0.03, 0.05), BN, 'shin' + nm, fuse=g, mat=B_, sub=1)
        an = r.an[sx]; D = Matrix.Rotation(rad(sx * r.turn), 3, 'Z'); q = lambda x, y, z, An=an, D=D: V((An.x, An.y, 0)) + D @ V((x, y, z))
        m.ell(q(0, 0.03, 0.05), (0.05, 0.065, 0.05), BN, 'foot' + nm, fuse=g, mat=B_, sub=1)
        for i in range(4):
            x = -0.06 + 0.04 * i; m.tube([q(x * 0.5, 0.0, 0.07), q(x, -0.1, 0.055), q(x * 1.3, -0.2 + 0.4 * abs(x), 0.024)], [0.028, 0.022, 0.026], BN, 'foot' + nm, fuse=g, mat=B_, n=6, sub=2)
        bonefist(m, r.hc[sx], Fr(r.hc[-1], (20, 0, -30)).d(0, 0, 1) if sx < 0 else GRIP, (0, -1, 0.1), 0.082, BN, 'fore' + nm, g, -sx, r.wr[sx])
    for sx in (1, -1):                                               # old brown in every joint
        for c_, q_ in ((r.el[sx], 0.075), (r.wr[sx], 0.05), (r.kn[sx], 0.085), (r.an[sx], 0.075), (r.hj[sx], 0.09), (r.sh[sx], 0.065)):
            m.paint(c_ + V((0, 0.02, 0)), q_, BND, 0.72, 0.15, 0.0, group=g)
    m.paint(Pc + V((0, 0.02, -0.02)), (0.1, 0.1, 0.07), BND, 0.8, group=g)
    lash(m, r.kn[1] - V((0, 0, 0.09)), r.kn[1] - r.an[1], 0.05, 'shinL', n=2); lash(m, r.el[-1] + r.d2[-1] * 0.12, r.d2[-1], 0.042, 'foreR', n=2)
    # ---- the plank he carries for shoulders
    so = S + V((0, 0.1, 0.075)); m.bone('shelf', so, 'chest'); F = Fr(so, (4, -3, 0)); W = 1.12
    m.bx(F.p(0, 0, 0), (W, 0.27, 0.042), C('#a87444'), 'shelf', rot=F.R.to_4x4(), mat=TI, bevel=0.01, seg=4, warp=0.004, ends=1.35)
    m.bx(F.p(0, -0.142, 0.004), (W - 0.03, 0.016, 0.066), CREAM, 'shelf', rot=F.R.to_4x4(), mat=PA, bevel=0.004)
    for i, x in enumerate((-0.44, -0.29, 0.27, 0.42)):
        m.bx(F.p(x, -0.153, 0.004), (0.1, 0.01, 0.05), YEL if i % 2 else RED2, 'shelf', rot=F.R.to_4x4(), mat=PA, bevel=0.0); m.bx(F.p(x - 0.01, -0.16, 0.004), (0.05, 0.006, 0.018), DK if i % 2 else CREAM, 'shelf', rot=F.R.to_4x4(), mat=PA, bevel=0.0)
    for sx in (1, -1):
        a, e = F.p(sx * 0.3, 0.0, -0.02), Q(0.62, 0.1, sx * 0.08); m.cone(a, e, 0.014, 0.014, STLD, 'chest', n=5, mat=FE)
    for i, (x, y, tr, th_, col, bn) in enumerate(((0.33, 0.0, 0.085, 0.19, TEAL, 'can1'), (0.49, -0.02, 0.06, 0.13, YEL, 'can2'), (-0.3, 0.02, 0.07, 0.15, BLU, 'can3'), (-0.46, 0.0, 0.075, 0.17, RED2, 'can4'))):
        p = F.p(x, y, 0.021); m.bone(bn, p, 'shelf'); tin(m, p, tr, th_, col, bn, ax=F.d(0.03 * (-1) ** i, 0.02, 1), n=8)
    p = F.p(0.33, 0.0, 0.215); tin(m, p, 0.06, 0.12, RED2, 'can1', ax=F.d(-0.08, 0.05, 1), badge=YEL, n=8)
    # ---- clip-on bow tie: company policy
    p = Q(0.99, -0.16)
    for sx in (1, -1):
        m.fin([p + V((0, 0, 0.012)), p + V((sx * 0.085, -0.005, 0.045)), p + V((sx * 0.095, -0.005, -0.04)), p + V((0, 0, -0.014))][::sx], 0.022, TEAL, 'chest', mat=CL)
    m.ball(p + V((0, -0.012, 0)), 0.022, dark(TEAL, 0.6), 'chest', mat=CL, sub=1)
    # ---- tags on his bones: thigh, elbow, and one on the toe
    for nm, p, par, s in (('tag1', r.el[1] + r.d2[1] * 0.02 + V((0.03, -0.03, -0.03)), 'foreL', 1.25), ('tag2', r.hj[-1].lerp(r.kn[-1], 0.3) + V((-0.075, -0.05, 0)), 'legR', 1.3), ('tag3', V((r.an[1].x + 0.03, r.an[1].y - 0.21, 0.09)), 'footL', 0.9)):
        m.bone(nm, p, par); tagcard(m, p, nm, (0, -0.35, -1) if nm == 'tag1' else (-0.42, -0.4, -1) if nm == 'tag2' else (0.25, -1, -0.12), side=(1, 0.2, 0), s=s)
    # ---- the can opener
    f = Fr(r.hc[-1], (20, 0, -30)); fr = f.R.to_4x4(); ST2 = light(STL, 0.2)
    for x, l0 in ((-0.026, -0.24), (0.026, -0.2)):
        m.bx(f.p(x, 0, 0.17), (0.028, 0.026, 0.74), STL, 'foreR', rot=fr, mat=FE, bevel=0.007)
        m.tube([f.p(x * 1.9, 0, l0), f.p(x * 1.3, 0, -0.08), f.p(x, 0, 0.12)], [0.03, 0.032, 0.028], TEAL, 'foreR', fuse=None, mat=PA, n=7, sub=2)
    m.fin([f.p(x, -0.02, z) for x, z in ((-0.075, 0.44), (0.07, 0.44), (0.1, 0.56), (0.075, 0.7), (-0.06, 0.72), (-0.1, 0.6))], 0.036, STLD, 'foreR', mat=FE)
    # the hook: one curved beak of steel, bright along its edge
    m.fin([f.p(x, -0.005, z) for x, z in ((0.05, 0.68), (0.2, 0.74), (0.33, 0.68), (0.4, 0.53), (0.385, 0.42), (0.3, 0.54), (0.2, 0.6), (0.08, 0.58))], 0.034, ST2, 'foreR', mat=FE)
    wc = f.p(-0.12, -0.045, 0.6); m.bone('wheel', wc, 'foreR')
    m.lathe([(0, -0.012), (0.12, -0.012), (0.165, 0.0), (0.12, 0.012), (0.055, 0.012), (0.045, 0.03), (0, 0.03)], ST2, 'wheel', base=wc, axis=f.d(0, -1, 0), n=16, mat=FE, thr=25)
    cog(m, wc + f.d(0, 0.03, 0), f.d(0, 1, 0), 0.115, 10, 0.03, C('#b08a3a'), 'wheel', mat=FE, hub=False)
    m.bx(wc + f.d(0, -0.05, 0), (0.2, 0.02, 0.05), C('#b08a3a'), 'wheel', rot=(f.R @ Euler((0, rad(30), 0)).to_matrix()).to_4x4(), mat=FE, bevel=0.008)
    # ---- the shield: the lid of a catering tin, prised off, pull-ring for a boss
    out = V((0.5, -0.9, 0.12)).normalized(); c = r.hc[1] + out * 0.098; m.bone('shield', c, 'foreL'); Fz = frame_zy(out, (0, 0, 1)); Rr = 0.3; hb = r.hc[1]
    m.tube([c + GRIP * 0.13, hb + GRIP * 0.115 + out * 0.03, hb + GRIP * 0.08, hb - GRIP * 0.08, hb - GRIP * 0.115 + out * 0.03, c - GRIP * 0.13], 0.017, STLD, 'shield', fuse=None, mat=FE, n=6, sub=1)       # the handle, soldered on
    up_ = Fz @ V((0, 1, 0)); m.tube([c + up_ * 0.15, hb + up_ * 0.1 - out * 0.05, hb - out * 0.105, hb - up_ * 0.1 - out * 0.05, c - up_ * 0.15], 0.015, TWINE, 'shield', fuse=None, mat=CL, n=6, sub=2)      # and twine over the back of the hand, in case
    m.fin([c + Fz @ V((Rr * (1.05 if i % 2 else 0.95) * math.cos(math.tau * i / 32), Rr * (1.05 if i % 2 else 0.95) * math.sin(math.tau * i / 32), 0)) for i in range(32)], 0.014, STLD, 'shield', mat=FE)
    m.lathe([(Rr * 0.94, 0.0), (Rr * 0.88, 0.03), (Rr * 0.8, 0.012), (Rr * 0.6, 0.012), (Rr * 0.55, 0.026), (Rr * 0.5, 0.012), (0, 0.016)], STL, 'shield', base=c, axis=out, n=20, mat=FE, thr=40)
    m.torus(c + out * 0.035 + Fz @ V((0, -0.05, 0)), 0.06, 0.014, light(STL, 0.3), 'shield', rot=Fz.to_4x4(), mat=FE, n=12, m=5); m.bx(c + out * 0.03 + Fz @ V((0, 0.05, 0)), (0.05, 0.11, 0.022), light(STL, 0.3), 'shield', rot=Fz.to_4x4(), mat=FE, bevel=0.008)

    # ---- moves
    CANS = ('can1', 'can2', 'can3', 'can4')

    def rattle(t, k, n=2):
        return {c_: T(0, 0, k * 0.022 * abs(math.sin(math.pi * (t * n + i * 0.23))), 5 * k * math.sin(math.tau * (t * n + i * 0.3)), 4 * k * math.sin(math.tau * (t * n + i * 0.17)), 0) for i, c_ in enumerate(CANS)}
    m.clip('idle', 2.6, lambda t: legs(m, {
        'body': T(0.02 * sn(t), 0, -0.012 + 0.008 * sn(t * 2), 0, 2 * sn(t), 0), 'chest': R(2 * sn(t * 2, 0.1), 0, 5 * sn(t, 0.1)), 'shelf': R(0, 2.5 * sn(t, 0.3), 0), **rattle(t, 0.35 * bump(t, 0.52, 0.6, 0.75), 6),
        'head': R(2 * sn(t * 2, 0.2), 12 * sn(t, 0.2), 14 * sn(t, 0.05) - 30 * bump(t, 0.55, 0.65, 0.85)), 'jaw': R(4 + 14 * max(0, math.sin(math.tau * t * 7)) * bump(t, 0.5, 0.62, 0.74), 0, 0), 'lid': R(4 * sn(t * 2, 0.4) - 14 * bump(t, 0.54, 0.62, 0.8), 0, 0),
        'armR': R(3 * sn(t * 2, 0.2), 0, 0), 'foreR': R(-5 * sn(t * 2, 0.3), 0, 0), 'armL': R(3 * sn(t * 2, 0.35), 0, 0), 'wheel': spin(m, 'wheel', f.d(0, -1, 0), 360 * seg(t, 0.55, 0.8)), 'heart': P(s=1 + 0.07 * sn(t * 2)),
        'tag1': R(9 * sn(t * 2), 7 * sn(t, 0.3), 0), 'tag2': R(7 * sn(t * 2, 0.2), 5 * sn(t, 0.1), 0)}), True)
    gait(m, dur=0.62, step=0.92, lift=0.2, stance=0.5, bob=0.05, crouch=0.05, sway=0.025, lean=8, roll=6, yaw=9, arm=22, fore=12, bend=2, armk=(0.4, 0.9), extra=lambda t: {
        'jaw': R(8 + 8 * sn(t * 2, 0.4), 0, 0), 'head': R(5 * sn(t * 2, 0.4), 6 * sn(t, 0.3), 0), 'lid': R(-16 + 16 * sn(t * 2, 0.3), 0, 0), 'shelf': R(3 * sn(t * 2, 0.2), 5 * sn(t, 0.35), 0), **rattle(t, 1.0),
        'tag1': R(26 * sn(t * 2), 0, 0), 'tag2': R(30 * sn(t * 2, 0.3), 0, 0), 'heart': P(s=1 + 0.1 * sn(t * 2))})
    WIND = {'body': T(0, 0.1, -0.04, -8, 0, 30), 'chest': R(-10, -8, 32), 'head': R(2, 0, -54), 'jaw': R(26, 0, 0), 'armR': R(-132, 34, 0), 'foreR': R(-34, 0, 0), 'armL': R(-34, 0, -20), 'lid': R(24, 0, 0), 'shelf': R(-6, 8, 0), '@L': T(0, -0.08, 0), 'tag1': R(30, 0, 0)}
    HIT = {'body': T(0, -0.28, -0.15, 18, 0, -26), 'chest': R(6, 4, -40), 'head': R(-14, 0, 42), 'jaw': R(0, 0, 0), 'armR': R(-26, -8, 22), 'foreR': R(26, 0, 0), 'armL': R(30, 24, 10), 'lid': R(-30, 0, 0), 'shelf': R(8, -8, 0), '@L': T(0, -0.4, 0), '@R': T(0, 0.02, 0, 32),
           'can1': T(0, -0.02, 0.03, 12), 'can2': T(0, 0, 0.05, 20), 'can3': T(0, 0, 0.04, 14), 'can4': T(0, 0, 0.05, 18), 'tag1': R(-50, 0, 0)}

    def attack(t):
        p = seq(t, [(0, {}), (0.27, WIND, 'o'), (0.42, HIT, 'I'), (0.56, {**HIT, 'jaw': R(22, 0, 0), 'lid': R(8, 0, 0), 'can1': T(), 'can2': T(), 'can3': T(), 'can4': T()}, 'o'), (1, {})])
        p['wheel'] = spin(m, 'wheel', f.d(0, -1, 0), 1080 * seg(t, 0.12, 0.7)); return legs(m, p)
    m.clip('attack', 0.64, attack, False)
    m.clip('hit', 0.36, lambda t: legs(m, seq(t, [(0, {}), (0.22, {'body': T(0, 0.13, -0.04, -14, 0, 12), 'chest': R(-14, 0, 12), 'head': T(0, 0.05, 0.05, -34, 12, 20), 'jaw': R(40, 0, 0), 'lid': R(-40, 0, 0), 'armR': R(-30, 24, 0), 'armL': R(-24, -20, 0), 'shelf': T(0, 0, 0.03, -8, 7, 0),
        'can1': T(0, 0, 0.09, 10, 8, 0), 'can2': T(0, 0, 0.12, -10, 12, 0), 'can3': T(0, 0, 0.1, 8, -10, 0), 'can4': T(0, 0, 0.11, -12, -8, 0), '@R': T(0, 0.12, 0)}, 'o'), (0.6, {'head': T(0, 0, 0, 10, 0, -6), 'jaw': R(4, 0, 0)}), (1, {})])), False)
    # death: stock-take. He lets go of everything; the plank drops, the tins roll, the skull lands last in its hat
    g90 = {'can1': ((0.62, -0.3, 0.09), (90, 0, 50), 0.12), 'can2': ((0.8, 0.12, 0.065), (90, 0, 120), 0.1), 'can3': ((-0.62, -0.42, 0.075), (90, 0, -40), 0.14), 'can4': ((-0.78, 0.16, 0.0), (0, 0, 30), 0.12)}
    fall_apart(m, {'body': ((0.0, 0.1, 0.1), (74, 0, 24), 0.12), 'chest': ((0.03, -0.02, 0.24), (78, 8, -16), 0.1), 'legL': ((0.3, 0.05, 0.07), (82, 0, 60), 0.0), 'shinL': ((0.26, -0.2, 0.07), (86, 0, -50), 0.02),
                   'legR': ((-0.28, 0.12, 0.07), (88, 0, -70), 0.0), 'shinR': ((-0.2, -0.26, 0.07), (84, 0, 24), 0.03), 'armR': ((-0.4, -0.12, 0.09), (30, 80, 0), 0.05), 'armL': ((0.42, -0.1, 0.14), (40, -70, 0), 0.08),
                   'shelf': ((0.0, 0.42, 0.05), (-4, 2, 8), 0.02), **g90, 'head': ((0.04, -0.34, 0.24), (8, 14, -20), 0.3)}, dur=1.3,
               extra=lambda t: {'eyes': P(s=1 - 0.97 * seg(t, 0.72, 0.95)), 'heart': P(s=1 - 0.75 * seg(t, 0.55, 1.0)), 'jaw': R(26 * bump(t, 0.05, 0.2, 0.7) + 8 * seg(t, 0.8, 0.9), 0, 0), 'lid': R(-70 * bump(t, 0.7, 0.85, 1.0), 0, 0)})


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


@model('mon_pantry_ghoul', tris=8950, size=1.7)
def mon_pantry_ghoul(m):
    b(m)
    SK = C('#745f69'); SKD = C('#3c2e37'); COLD = C('#435246'); RAW = C('#97333a'); FAT = C('#c4a665'); VEIN = C('#352f52'); PAP = C('#f4e4c8'); PAPD = C('#b8946c'); BLOOD = C('#7e1420'); TOOTH = C('#e8d9a2'); NAIL = C('#241c22'); MAW = C('#2c0a18'); GUM = C('#5c1a28')
    M_ = 'srfw_skin'; m.alias = {'srfw_canvas': PA, CL: PA, 'srfw_fur': PA}
    m.dirt = (C('#4a3a3c'), 0.3, 0.5); m.cavity = 0.62; m.hue = 0.09; m.noise = 0.13
    r = skeleton(m, H=1.62, hip=0.4, hunch=43, y0=0.24, sh_w=0.34, hip_w=0.14, stance=1.75, knee=0.17, neck=-0.1, head_r=0.22, head_fwd=0.26, ua=0.53, fa=0.54, hand=0.14,
                 armR=dict(spread=34, swing=20, elbow=22, twist=10), armL=dict(spread=26, swing=34, elbow=10, twist=0), turn=20)
    Q, Hc, S, Pc = r.Q, r.Hc, r.S, r.Pc; nb = V((0, r.u.z, -r.u.y))      # nb: straight out of the back
    jh = Hc + V((0, -0.03, -0.05)); m.bone('jaw', jh, 'head'); m.bone('ton1', jh + V((0, -0.12, -0.08)), 'jaw'); m.bone('ton2', jh + V((0, -0.34, -0.09)), 'ton1')
    g = m.group('skin', voxel=0.0125, tris=4300, smooth=3)
    mg = dict(fuse=g, mat=M_)
    # ---- trunk: a rolled joint gone lean. Belly hung low, ribs, a ridge of knuckles down the back, blades like coat hangers
    m.tube([Q(-0.02, 0.05), Q(0.3, 0.07, 0, 0.02), Q(0.65, 0.08, 0, 0.07), Q(0.98, 0.02, 0, 0.03)], [0.175, 0.205, 0.265, 0.18], SK, n=12, bones=['body', 'body', 'chest', 'chest'], **mg)
    m.ell(Q(0.28, -0.12, 0, -0.06), (0.2, 0.17, 0.17), SK, 'body', **mg)
    for i in range(8):
        k = 0.1 + i * 0.125; m.ell(Q(k) + nb * (0.215 + 0.1 * math.sin(k * 2.7)), (0.034, 0.045, 0.04), SK, 'body' if k < 0.42 else 'chest', sub=1, **mg)
    m.tube([Q(0.9, 0.0), S.lerp(Hc, 0.5) + V((0, 0.02, 0.02)), Hc + V((0, 0.08, 0.0))], [0.15, 0.1, 0.12], SK, 'chest', n=10, **mg)
    for sx in (1, -1):
        c = Q(0.74, 0, sx * 0.15) + nb * 0.25; m.tube([c + r.u * 0.15 + V((sx * 0.1, 0, 0)), c + r.u * 0.1, c - r.u * 0.1 + V((sx * 0.02, 0, 0)), c - r.u * 0.17 + V((sx * 0.07, 0, 0))], [0.045, 0.05, 0.04, 0.03], SK, 'chest', n=7, **mg)
        m.tube([c + r.u * 0.15, S + V((sx * 0.25, 0.02, 0.075)), r.sh[sx] + V((sx * 0.02, -0.01, 0.075))], [0.04, 0.036, 0.042], SK, 'chest', n=7, **mg)      # the spine of the blade, out to the point of the shoulder
    # ---- head: a long bald egg with no chin of its own, because the jaw left
    m.ell(Hc + V((0, 0.03, 0.09)), (0.155, 0.21, 0.16), SK, 'head', rot=(-18, 0, 0), sub=3, **mg)
    m.ell(Hc + V((0, -0.17, 0.035)), (0.12, 0.12, 0.07), SK, 'head', **mg)
    m.tube([Hc + V((-0.15, -0.1, 0.12)), Hc + V((-0.08, -0.17, 0.142)), Hc + V((0, -0.17, 0.118)), Hc + V((0.08, -0.17, 0.142)), Hc + V((0.15, -0.1, 0.12))], [0.03, 0.045, 0.034, 0.045, 0.03], SK, 'head', n=8, **mg)
    m.tube([Hc + V((0, -0.17, 0.12)), Hc + V((0, -0.255, 0.075)), Hc + V((0, -0.285, 0.035))], [0.03, 0.034, 0.03], SK, 'head', n=7, **mg)
    for sx in (1, -1):
        m.tube([Hc + V((sx * 0.07, -0.23, 0.02)), Hc + V((sx * 0.14, -0.14, 0.03)), Hc + V((sx * 0.15, 0.0, 0.05))], [0.026, 0.034, 0.03], SK, 'head', n=7, **mg)
        m.tube([Hc + V((sx * 0.14, 0.04, 0.08)), Hc + V((sx * 0.25, 0.1, 0.16)), Hc + V((sx * 0.31, 0.2, 0.2 + 0.05 * sx))], [0.05, 0.048, 0.012], SK, 'head', n=7, **mg)
        m.sculpt(g, s_bulge(Hc + V((sx * 0.225, 0.06, 0.15)), (0.05, 0.05, 0.05), -0.028))
        m.sculpt(g, s_bulge(Hc + V((sx * 0.155, -0.07, 0.105)), (0.04, 0.07, 0.05), -0.03)); m.sculpt(g, s_bulge(Hc + V((sx * 0.018, -0.315, 0.045)), (0.014, 0.03, 0.016), -0.03))
        # ---- an arm with something in it: point of the shoulder, a scrap of deltoid, thin bone, a knob for an elbow, two bones and the gap between
        nm = r.side(sx); sh, el, wr, d1, d2 = r.sh[sx], r.el[sx], r.wr[sx], r.d1[sx], r.d2[sx]; A_, Fo = 'arm' + nm, 'fore' + nm
        sd = d1.cross(V((0, 1, 0))).normalized(); fr = sd.cross(d1).normalized()
        m.ell(sh + V((sx * 0.01, 0, 0.02)), (0.09, 0.09, 0.085), SK, A_, **mg)
        m.tube([sh + d1 * 0.02 + V((sx * 0.045, 0, 0)), sh + d1 * 0.13 + V((sx * 0.035, 0, 0)), sh + d1 * 0.22], [0.075, 0.062, 0.03], SK, A_, n=9, **mg)
        m.tube([sh, sh.lerp(el, 0.4), sh.lerp(el, 0.7), el], [0.07, 0.05, 0.043, 0.05], SK, A_, n=9, **mg)
        m.tube([sh.lerp(el, 0.36) - fr * 0.02, sh.lerp(el, 0.58) - fr * 0.034, sh.lerp(el, 0.86) - fr * 0.008], [0.026, 0.044, 0.018], SK, A_, n=8, **mg)
        F2 = frame_zy(d2, (0, -1, 0)); fx, fy = F2 @ V((1, 0, 0)), F2 @ V((0, 1, 0))
        m.ell(el - d2 * 0.02 - fy * 0.045, (0.042, 0.042, 0.048), SK, Fo, sub=1, **mg)
        for s_ in (1, -1):
            m.ell(el + fx * s_ * 0.05, (0.034, 0.036, 0.036), SK, Fo, sub=1, **mg)
            m.tube([el + fx * s_ * 0.034, el.lerp(wr, 0.35) + fx * s_ * 0.05, el.lerp(wr, 0.72) + fx * s_ * 0.043, wr + fx * s_ * 0.028], [0.036, 0.031, 0.026, 0.032], SK, Fo, n=7, **mg)
            m.tube([el + d2 * 0.04 + fx * s_ * 0.03 + fy * 0.015, el.lerp(wr, 0.3) + fx * s_ * 0.045 + fy * 0.028, el.lerp(wr, 0.55) + fx * s_ * 0.04 + fy * 0.012], [0.03, 0.036, 0.014], SK, Fo, n=7, **mg)
        # hand: a flat palm, knuckles, fingers with joints, cords running back into the wrist
        hc = r.hc[sx]; F = Fr(hc, frame_zy(d2 + V((0, -0.25, 0)), (0, -1, 0)).to_4x4())
        m.ell(hc, (0.092, 0.04, 0.095), SK, Fo, rot=F.R.to_4x4(), **mg)
        for i, x in enumerate((-0.072, 0.0, 0.072)):
            Lf = (0.9, 1.08, 1.0)[i]; p0, p1, p2 = F.p(x, 0.01, 0.075), F.p(x * 1.65, 0.055, 0.17 * Lf), F.p(x * 1.8, 0.045, 0.27 * Lf)
            m.tube([p0, p0.lerp(p1, 0.5), p1], [0.034, 0.022, 0.03], SKD, Fo, n=6, sub=2, **mg); m.tube([p1, p1.lerp(p2, 0.55), p2], [0.03, 0.021, 0.021], SKD, Fo, n=6, sub=1, **mg); m.ell(p0 + F.d(0, 0.014, 0), 0.031, SK, Fo, sub=1, **mg)
            m.tube([wr + fx * x * 0.35 + fy * 0.028, hc + F.d(x * 0.7, 0.038, 0), p0 + F.d(0, 0.026, 0)], [0.011, 0.013, 0.014], SK, Fo, n=5, sub=2, **mg)
            m.tube([p2 - (p2 - p1) * 0.12, p2 + F.d(x * 0.1, 0.006, 0.05), p2 + F.d(x * 0.12, -0.03, 0.115)], [0.021, 0.017, 0.002], NAIL, Fo, fuse=None, mat=B_, n=6, sub=1)
        p0, p1 = F.p(-sx * 0.075, -0.01, -0.03), F.p(-sx * 0.15, -0.08, 0.08); m.tube([p0, p0.lerp(p1, 0.6), p1], [0.034, 0.028, 0.022], SKD, Fo, n=6, sub=2, **mg)
        m.tube([p1, p1 + F.d(-sx * 0.01, -0.01, 0.045), p1 + F.d(0, -0.035, 0.09)], [0.02, 0.016, 0.002], NAIL, Fo, fuse=None, mat=B_, n=6, sub=1)
        # legs: short, bent, mostly knee
        hj, kn, an = r.hj[sx], r.kn[sx], r.an[sx]
        m.tube([hj, hj.lerp(kn, 0.5), kn], [0.115, 0.088, 0.058], SK, 'leg' + nm, n=9, **mg); m.ell(kn + V((0, -0.028, 0.005)), (0.05, 0.045, 0.055), SK, 'shin' + nm, sub=1, **mg)
        m.tube([kn, kn.lerp(an, 0.35) + V((0, 0.025, 0)), an], [0.058, 0.064, 0.04], SK, 'shin' + nm, n=9, **mg)
        D = Matrix.Rotation(rad(sx * r.turn), 3, 'Z'); q = lambda x, y, z, An=an, D=D: V((An.x, An.y, 0)) + D @ V((x, y, z))
        m.ell(q(0, -0.03, 0.055), (0.07, 0.12, 0.052), SKD, 'foot' + nm, rot=(0, 0, sx * r.turn), **mg)
        for i in range(3):
            x = -0.065 + 0.065 * i; m.tube([q(x * 0.8, -0.1, 0.06), q(x * 1.2, -0.18, 0.055), q(x * 1.3, -0.24, 0.028)], [0.032, 0.036, 0.026], SKD, 'foot' + nm, n=6, sub=1, **mg)
            m.cone(q(x * 1.3, -0.25, 0.03), q(x * 1.35, -0.32, 0.012), 0.019, 0.003, NAIL, 'foot' + nm, n=5, mat=B_)
        # ribs, laid over the flanks from the backbone forward
        for i in range(6):
            k = 0.36 + i * 0.095; pts = [Q(k, 0, sx * 0.06) + nb * 0.33, Q(k - 0.02, 0, sx * 0.2) + nb * 0.24, Q(k - 0.05, 0, sx * 0.265) + nb * 0.1, Q(k - 0.06, 0, sx * 0.24) - nb * 0.04, Q(k - 0.04, 0, sx * 0.15) - nb * 0.15]
            m.sculpt(g, s_groove(_resample(pts, 0.05), 0.02, -0.02)); m.sculpt(g, s_groove(_resample([p - r.u * 0.044 for p in pts], 0.05), 0.017, 0.014))
    # truss lines bite in and the meat rolls over them
    hoops = [(Q(k, 0.07, 0, 0.04), k) for k in (0.2, 0.42, 0.64, 0.86)]
    for c, k in hoops:
        m.sculpt(g, lambda P_, N_, c=np.array(c), u=np.array(r.u): (lambda h, w: w * (-0.03 * np.exp(-(h / 0.02) ** 2) + 0.013 * np.exp(-((np.abs(h) - 0.05) / 0.024) ** 2)))((P_ - c) @ u, (np.linalg.norm(P_ - c, axis=1) < 0.36) * (np.abs(P_[:, 0]) < 0.29)))
    m.sculpt(g, s_ridge(7, 0.005, seed=3)); m.sculpt(g, s_wrinkle(Hc + V((0, -0.06, 0.2)), (0, 0.5, 1), 0.036, 0.011, 0.14, seed=4)); m.sculpt(g, s_wrinkle(Q(1.0, 0.02), r.u, 0.045, 0.008, 0.16, seed=9))
    # ---- paint: cold in the hollows, yellow fat along the top, raw where it rubs, veins down the arms
    pt = lambda c, rr, col, k=0.7, h=0.3: m.paint(c, rr, col, k, h, 0.0, group=g)
    pt(Q(0.5) + nb * 0.32, (0.2, 0.42, 0.3), FAT, 0.62); pt(Q(0.3, -0.1, 0, -0.08), (0.3, 0.3, 0.3), COLD, 0.55); pt(Q(0.98, -0.06, 0, -0.04), (0.2, 0.2, 0.14), COLD, 0.8)
    for i in range(8):
        k = 0.1 + i * 0.125; pt(Q(k) + nb * (0.26 + 0.1 * math.sin(k * 2.7)), 0.055, RAW, 0.75)
    pt(Hc + V((0, 0.02, 0.24)), (0.15, 0.2, 0.08), FAT, 0.55); pt(Hc + V((0, -0.2, -0.03)), (0.17, 0.16, 0.055), GUM, 0.95, 0.5); pt(Hc + V((0, -0.3, 0.05)), (0.04, 0.05, 0.035), RAW, 0.6)
    for sx in (1, -1):
        sh, el, wr, d1, d2, hc = r.sh[sx], r.el[sx], r.wr[sx], r.d1[sx], r.d2[sx], r.hc[sx]
        pt(Hc + V((sx * 0.076, -0.19, 0.085)), (0.068, 0.07, 0.05), C('#3a1c2c'), 0.95, 0.5); pt(Hc + V((sx * 0.155, -0.06, 0.1)), (0.05, 0.08, 0.05), COLD, 0.8); pt(Hc + V((sx * 0.27, 0.14, 0.18)), (0.07, 0.09, 0.07), RAW, 0.55)
        pt(sh + V((sx * 0.03, 0, 0.08)), (0.09, 0.09, 0.05), RAW, 0.8); pt(sh + d1 * 0.19, 0.1, COLD, 0.7); pt(sh.lerp(el, 0.6), 0.09, C('#8d7276'), 0.6)
        F2 = frame_zy(d2, (0, -1, 0)); fx, fy = F2 @ V((1, 0, 0)), F2 @ V((0, 1, 0))
        pt(el - fy * 0.05 - d2 * 0.02, 0.085, RAW, 0.95, 0.35)
        for t_ in (0.3, 0.45, 0.6, 0.75):
            pt(el.lerp(wr, t_) + fy * 0.03, (0.03, 0.05, 0.06), COLD, 0.85); pt(el.lerp(wr, t_ + 0.05) + fx * (0.06 + 0.012 * math.sin(t_ * 20)) + fy * 0.01, (0.022, 0.03, 0.05), VEIN, 0.8)
        pt(hc, 0.13, SKD, 0.45); F = Fr(hc, frame_zy(d2 + V((0, -0.25, 0)), (0, -1, 0)).to_4x4())
        for i, x in enumerate((-0.072, 0.0, 0.072)):
            pt(F.p(x, 0.035, 0.08), 0.045, RAW, 0.95, 0.4); pt(F.p(x * 1.65, 0.06, 0.17), 0.04, RAW, 0.85, 0.4); pt(F.p(x * 1.8, 0.04, 0.27), 0.05, NAIL, 0.7)
        pt(r.kn[sx] + V((0, -0.05, 0)), 0.075, RAW, 0.85); pt(r.an[sx], 0.14, SKD, 0.6)
    # ---- where to cut: inked lines round the arm and the haunch, faded, three millimetres of nothing
    def inked(c, ax, bone, n=9, seed=1, col=C('#8e2230')):
        ax = V(ax).normalized(); u_ = ax.orthogonal().normalized(); v_ = ax.cross(u_); rn = random.Random(seed); spans = [(math.tau * (i + 0.1 * rn.random()) / n, math.tau * (i + rn.uniform(0.45, 0.78)) / n, rn.uniform(0.1, 0.6)) for i in range(n)]

        def run(skins):
            for a0, a1, fade in spans:
                bm = bmesh.new(); rows, W_ = [], []
                for i in range(4):
                    a = a0 + (a1 - a0) * i / 3; d = u_ * math.cos(a) + v_ * math.sin(a); row = []
                    for s_ in (-0.0085, 0.0085):
                        p, nn, wt = skins['skin'].cast(V(c) + ax * s_ + d * 0.2, -d, 0.2)[:3]; row.append(bm.verts.new(p + nn * 0.003 + d * 0.002)); W_.append(wt)
                    rows.append(row)
                for x, y in zip(rows, rows[1:]):
                    bm.faces.new((x[0], x[1], y[1], y[0]))
                pc = m._add_open(bm, mix(col, SK, fade), PA, rows[1][0].co - V(c), 180); pc['w'] = W_; pc['aok'] = 0.3; bm.free()
        m.later(run)
    inked(r.sh[1].lerp(r.el[1], 0.5), r.d1[1], 'armL', seed=2); inked(r.sh[-1].lerp(r.el[-1], 0.5), r.d1[-1], 'armR', seed=3); inked(r.el[1].lerp(r.wr[1], 0.5), r.d2[1], 'foreL', 8, seed=4)
    for sx in (1, -1):
        lash(m, r.wr[sx] - r.d2[sx] * 0.02, r.d2[sx], 0.058, 'fore' + r.side(sx), n=3 if sx > 0 else 2, th=0.012)
    # ---- the jaw: a scoop as long as the head
    J = lambda x, y, z: jh + Euler((rad(24), 0, 0)).to_matrix() @ V((x, y, z))
    g = m.group('jawm', voxel=0.012, tris=560); jw = [J(-0.135, 0.02, 0.0), J(-0.155, -0.14, -0.05), J(-0.1, -0.33, -0.065), J(0, -0.4, -0.07), J(0.1, -0.33, -0.065), J(0.155, -0.14, -0.05), J(0.135, 0.02, 0.0)]
    m.tube(jw, [0.04, 0.046, 0.052, 0.058, 0.052, 0.046, 0.04], SK, 'jaw', fuse=g, mat=M_, n=8)
    m.ell(J(0, -0.19, -0.095), (0.14, 0.21, 0.04), dark(SK, 0.7), 'jaw', rot=(24, 0, 0), fuse=g, mat=M_); m.sculpt(g, s_ridge(9, 0.005, seed=8))
    m.paint(J(0, -0.18, -0.02), (0.13, 0.22, 0.06), MAW, 1.0, 0.7, 0.0, group=g); m.paint(J(0, -0.46, -0.1), (0.12, 0.1, 0.06), RAW, 0.6, group=g); m.paint(J(0, -0.2, -0.16), (0.16, 0.24, 0.06), COLD, 0.7, group=g)
    gum = [J(-0.13, -0.12, -0.02), J(-0.085, -0.3, -0.03), J(0, -0.375, -0.03), J(0.085, -0.3, -0.03), J(0.13, -0.12, -0.02)]; m.tube(gum, [0.026, 0.034, 0.036, 0.034, 0.026], GUM, 'jaw', fuse=None, mat=M_, n=7, sub=2)
    ug = [Hc + V((x, y, -0.012)) for x, y in ((-0.12, -0.13), (-0.075, -0.235), (0, -0.27), (0.075, -0.235), (0.12, -0.13))]; m.tube(ug, [0.022, 0.03, 0.032, 0.03, 0.022], GUM, 'head', fuse=None, mat=M_, n=6, sub=2)
    # inside: a gullet that stretches with the jaw, and a long way down it, the light
    with m.weights(lambda p: {'head': 0.5, 'jaw': 0.5}):
        m.ell(Hc + V((0, -0.03, -0.075)), (0.125, 0.1, 0.085), MAW, 'jaw', fuse=None, mat=M_, sub=2)
    gp = Hc + V((0, -0.06, -0.06)); m.bone('gull', gp, 'head'); c = Hc + V((0, -0.095, -0.068))
    with lit(m, lambda p: 1.05 - 1.1 * math.hypot((p.x - c.x) / 0.066, (p.z - c.z) / 0.05)):
        m.lathe([(0.066, 0.0), (0.054, 0.018), (0.036, 0.03), (0.016, 0.037), (0, 0.038)], VIO, 'gull', base=c, axis=(0, -1, -0.15), n=14, mat='soul', thr=180, scale=(1, 0.76, 1))

    def fang(p, d, L, rr, bone, bend):                             # set deep in the gum, a little curved, no two leaning alike
        p, d, bend = V(p), V(d).normalized(), V(bend)
        with m.paintfn(lambda q, c_: mix(C('#9a7238'), light(TOOTH, 0.35), max(0, min(1, (V(q) - p).dot(d) / L * 1.4)))):
            m.tube([p - d * 0.02, p + d * L * 0.5 + bend * 0.35, p + d * L + bend], [rr, rr * 0.78, rr * 0.12], TOOTH, bone, fuse=None, mat=B_, n=6, sub=1)
    for i, (t, h, rr) in enumerate(((0.03, 0.06, 0.018), (0.2, 0.105, 0.023), (0.36, 0.05, 0.019), (0.5, 0.075, 0.021), (0.66, 0.045, 0.018), (0.81, 0.115, 0.024), (0.97, 0.055, 0.017))):
        k = t * 4; j = min(3, int(k)); p = ug[j].lerp(ug[j + 1], k - j); fang(p + V((0, -0.006, -0.012)), (0.12 * math.sin(i * 5), -0.1, -1), h, rr, 'head', V((0, 0.016, 0)))
    for i, (t, h, rr) in enumerate(((0.04, 0.07, 0.02), (0.2, 0.05, 0.02), (0.34, 0.115, 0.026), (0.49, 0.055, 0.021), (0.62, 0.08, 0.023), (0.78, 0.13, 0.027), (0.95, 0.06, 0.019))):
        k = t * 4; j = min(3, int(k)); p = gum[j].lerp(gum[j + 1], k - j); d = J(0.16 * math.sin(i * 7 + 1) + p.x * 0.8, -0.12, 1) - jh; fang(p + d * 0.012, d, h, rr, 'jaw', V((0, 0.02, 0.0)))
    # one torn cheek a side, sewn into skull and jaw alike: thick where it holds, thin and red in the middle, holes where it gave up
    NU, NV = 7, 5; HOLES = {1: {(1, 2), (1, 3), (4, 2), (5, 2), (4, 3)}, -1: {(2, 1), (2, 2), (5, 2), (5, 3), (0, 3)}}
    for sx in (1, -1):
        rn = random.Random(5 + sx); bm = bmesh.new(); A_, B2, W_, vc = {}, {}, [], []

        def ck(u, v):
            top = Hc + V((sx * (0.13 - 0.028 * u), 0.035 - 0.215 * u, 0.045 - 0.02 * u)); bot = J(sx * (0.137 + 0.022 * math.sin(u * 3.1) - 0.01 * u), 0.025 - 0.24 * u, -0.022 - 0.028 * u)
            return top.lerp(bot, v) + V((sx * (0.012 * math.sin(v * math.pi) - 0.012 * math.sin(u * 9) * math.sin(v * math.pi)), (0.05 * u * u * math.sin(v * math.pi)), 0))
        for side_ in (1, -1):
            for i in range(NU + 1):
                for j in range(NV + 1):
                    u, v = i / NU, j / NV; e = 1 - math.sin(v * math.pi); jt = 0.0 if j in (0, NV) else 0.007
                    if side_ > 0:
                        A_[i, j] = ck(u, v) + V((0, rn.uniform(-jt, jt), rn.uniform(-jt, jt)))
                    (B2 if side_ < 0 else ck.__dict__.setdefault('a', {}))[i, j] = bm.verts.new(A_[i, j] + V((sx * side_ * (0.003 + 0.012 * e), 0, 0)))
                    W_.append({'head': 1 - v, 'jaw': v}); vc.append(mix(C('#c03a44'), SK, min(1, e * 1.25)) if side_ > 0 else MAW)
        A1 = ck.a; cells = {(i, j) for i in range(NU) for j in range(NV)} - HOLES[sx]; rim = {}
        for (i, j) in HOLES[sx]:                                     # tears have no corners
            for p, q_ in (((0, 0), (1, 0)), ((0, 0), (0, 1)), ((1, 0), (1, 1)), ((0, 1), (1, 1))):
                rim.setdefault((i + p[0], j + p[1]), set()).add((i + q_[0], j + q_[1])); rim.setdefault((i + q_[0], j + q_[1]), set()).add((i + p[0], j + p[1]))
        for S_ in (A1, B2):
            for _ in range(3):
                new = {k: S_[k].co.lerp(sum((S_[x].co for x in nb_), V((0, 0, 0))) / len(nb_), 0.55) for k, nb_ in rim.items() if 0 < k[1] < NV}
                for k, co in new.items():
                    S_[k].co = co
        for (i, j) in cells:
            bm.faces.new((A1[i, j], A1[i + 1, j], A1[i + 1, j + 1], A1[i, j + 1])); bm.faces.new((B2[i, j], B2[i, j + 1], B2[i + 1, j + 1], B2[i + 1, j]))
            for (di, dj), (p, q_) in (((-1, 0), ((0, 0), (0, 1))), ((1, 0), ((1, 1), (1, 0))), ((0, -1), ((1, 0), (0, 0))), ((0, 1), ((0, 1), (1, 1)))):
                if (i + di, j + dj) not in cells:
                    a, b_ = (i + p[0], j + p[1]), (i + q_[0], j + q_[1]); bm.faces.new((A1[a], A1[b_], B2[b_], B2[a]))
        pc = m._add(bm, RAW, 'jaw', M_, None, 80); pc['vc'] = vc; pc['w'] = W_; pc['aok'] = 0.5
    def tw(p):
        k = max(0.0, min(1.0, (jh.y - 0.24 - p.y) / 0.16)); return {'ton1': 1 - k, 'ton2': k}
    with m.weights(tw), m.paintfn(lambda p, c_: mix(C('#7a2036'), C('#c65a62'), max(0, min(1, 0.4 + (V(p) - J(0.02, p.y - jh.y, 0.0)).z * 6 + 0.12 * math.sin(p.y * 60))))):
        m.tube([J(0, -0.08, -0.045), J(0.01, -0.22, -0.01), J(0.03, -0.37, 0.012), J(0.05, -0.47, -0.045), J(0.056, -0.52, -0.13), J(0.05, -0.525, -0.19)], [0.045, 0.052, 0.047, 0.04, 0.028, 0.008], C('#a83a4c'), 'ton1', fuse=None, mat=M_, n=9, sub=3)
    # ---- eyes: two pinpricks a long way back
    for sx, rr, la, ld in ((1, 0.05, 16, 0.3), (-1, 0.038, -24, 0.36)):
        e = Hc + V((sx * 0.076, -0.2, 0.082)); dd = V((sx * 0.18, -1, 0.42)).normalized()
        dm = lambda o, R_, a1, col, mt, n=14, k=5: m.lathe([(R_ * math.sin(rad(a1 * (1 - i / k))), R_ * math.cos(rad(a1 * (1 - i / k)))) for i in range(k)] + [(0, R_)], col, 'head', base=o, axis=dd, n=n, mat=mt, thr=180)
        with m.keep():
            with m.paintfn(lambda q, c_: mix(C('#fff3a0'), C('#d08a1c'), max(0, min(1, (1 - (V(q) - e).normalized().dot(dd)) * 1.7)))):
                dm(e, rr, 112, YEL, 'soul')
            dm(e + dd * rr * 0.66, rr * 0.4, 88, C('#1a0a14'), M_, 10, 3)
        eyelid(m, e, rr, dd, 'head', SKD, la, ld, 0.2)
    # ---- butcher's twine round the hump, a label on the best cut
    for i, (c, k) in enumerate(hoops):
        m.belt('skin', c, r.u, 0.03, TWINE if i % 2 == 0 else TWR, mat=PA, th=0.016, n=14, R=0.42, a0=-55, a1=235, x=(1, 0, 0))

    def long_(skins):                                                # two runs down the back, over the shoulders, on to the top of the bib
        for sx in (-1, 1):
            m.strap('skin', [skins['skin'].cast(Q(k, 0, sx * 0.13 * (1.25 - 0.5 * k)) + nb * 0.7, -nb, 0.9)[0] for k in (0.06, 0.2, 0.37, 0.55, 0.71, 0.86)], 0.026, TWINE, mat=PA, th=0.016, step=0.075)
    m.later(long_)
    m.bone('etag', Hc + V((0.285, 0.17, 0.2)), 'head'); tagcard(m, Hc + V((0.285, 0.17, 0.2)), 'etag', (0.3, -0.1, -1), side=(1, -0.6, 0), s=1.15, col=YEL, string=0.03)
    # ---- the paper: one sheet, chest to shin, laid on the belly, folded over a string that pinches it, torn, bled on and printed
    m.bone('apron', Q(0.14, -0.2, 0, -0.08), 'body'); NC, NB, NS = 18, 5, 6; HALF = 150
    AXB = V((0, -0.3, 0.95)).normalized(); rn = random.Random(8)

    def paper(skins):
        sk = skins['skin']; G, W = {}, {}
        for i in range(NC + 1):
            x = i / NC * 2 - 1
            for j in range(NB + 1):                                  # bib, top to belt
                v = j / NB; k = 0.8 - 0.67 * v; ax = r.u.lerp(AXB, v ** 2).normalized(); fr = V((0, ax.y * 1.0, 0)); fr = (V((0, -1, 0)) - ax * -ax.y).normalized()
                a = rad(x * (40 + (HALF - 40) * max(0, (v - 0.3) / 0.7) ** 1.7)); d = fr * math.cos(a) + V((1, 0, 0)) * math.sin(a)
                p, n, wt, _ = sk.cast(Q(k, 0.02) + d * 0.6, -d, 0.75); cr = rn.uniform(-1, 1)
                off = 0.008 if j == NB else 0.036 + 0.006 * cr
                if j == NB - 1: off = 0.036 + 0.006 * cr             # it bellies out over the string
                if j == 0: off += 0.006
                G[i, j] = p + (d * 0.6 + n * 0.4) * off + (ax * 0.02 * cr if j == 0 else V((0, 0, 0))); W[i, j] = wt
            B0 = G[i, NB]; h = V((B0.x, B0.y - Pc.y, 0)).normalized()
            tear = max(0.0, 1 - abs(x + 0.62) / 0.3); Ls = 0.43 - 0.05 * abs(x) + 0.035 * rn.uniform(-1, 1) - 0.27 * tear + (0.05 if i % 5 == 2 else 0)
            for j in range(1, NS + 1):                               # skirt: hangs, but lies on whatever thigh is under it
                v = j / NS; s_ = Ls * v; cr = rn.uniform(-1, 1); fold = math.sin(x * 11 + 1) * 0.02 * v
                p = B0 + h * ((0.03 if j == 1 else 0.03 + 0.12 * s_) + fold + 0.008 * cr) + V((0, 0, -s_))
                loc, n, idx, dist = sk.bvh.ray_cast(p + h * 0.5, -h, 0.5)
                if loc is not None and abs(loc.x) < 0.34:
                    p = loc + h * (0.02 + 0.006 * cr)
                if j == NS:
                    p += h * 0.035 + V((0, 0, 0.022))                # the hem curls
                G[i, NB + j] = p; l = max(0.0, min(1.0, 0.5 + p.x * 4.5)); q = 0.72 * v ** 0.8; W[i, NB + j] = {'body': 1 - q, 'apron': q * 0.3, 'legL': q * 0.7 * l, 'legR': q * 0.7 * (1 - l)}
        for _ in range(2):                                           # paper spans; it does not follow every dip
            for j in range(0, NB):                                   # the same over the ribs and the belly
                N0 = {i: G[i, j].lerp((G[i - 1, j] + G[i + 1, j]) * 0.5, 0.75) for i in range(1, NC)}
                for i in N0:
                    d = V((G[i, j].x, G[i, j].y - Q(0.4).y, -0.12)).normalized(); q = (N0[i] - G[i, j]).dot(d)
                    if q > 0: G[i, j] = G[i, j] + d * q
            for j in range(NB + 1, NB + NS + 1):
                R0 = {i: math.hypot(G[i, j].x, G[i, j].y - Pc.y) for i in range(NC + 1)}
                for i in range(1, NC):
                    w_ = 0.5 * (R0[i - 1] + R0[i + 1]) - 0.012
                    if R0[i] < w_:
                        q = w_ / R0[i]; G[i, j] = V((G[i, j].x * q, Pc.y + (G[i, j].y - Pc.y) * q, G[i, j].z))
        M_n = NB + NS

        def vc(u, v):
            x, k = u * 2 - 1, v * M_n; c = mix(PAP, PAPD, 0.16 + 0.34 * (0.5 + 0.5 * math.sin(u * 37 + v * 23)) * (0.5 + 0.5 * math.sin(v * 41 - u * 19)))
            if abs(k - NB) < 0.6: c = dark(PAPD, 0.7)                # shadow in the pinch
            for bx_, by_, br in ((0.36, 9.2, 0.9), (0.1, 1.5, 0.8), (-0.42, 7.6, 1.0), (0.72, 6.8, 0.8)):      # blots, dark in the middle, brown at the rim
                q = math.hypot((x - bx_) * 4.6, (k - by_) * 0.62) / br
                if q < 1.0: c = mix(BLOOD, c, q ** 4)
            q = math.hypot((x - 0.02) * 3.4, (k - 3.2) * 0.75)       # grease: you can nearly see him through it
            if q < 1: c = mix(mix(C('#a9834f'), SK, 0.35), c, q ** 3)
            if v > 0.98: c = mix(c, C('#6e1a20'), 0.7)
            return c
        pc = m.sheet(lambda u, v: G[int(round(u * NC)), int(round(v * M_n))], NC, M_n, 0.008, PAP, mat=PA, back=0.62, thr=16, vc=vc, wfn=lambda u, v: W[int(round(u * NC)), int(round(v * M_n))], flip=True)
        unback(pc, NC, M_n, NB - 1); q = random.Random(4); pc['fk'] = [f * q.uniform(0.86, 1.1) for f in pc['fk']]; pc['aok'] = 0.75

        def at(u, v):
            a, b_ = max(0, min(NC - 1e-4, u * NC)), max(0, min(M_n - 1e-4, v)); i, j = int(a), int(b_); fu, fv = a - i, b_ - j
            p = G[i, j].lerp(G[i + 1, j], fu).lerp(G[i, j + 1].lerp(G[i + 1, j + 1], fu), fv); n = (G[i + 1, j] - G[i, j]).cross(G[i, j + 1] - G[i, j]).normalized(); w = {}
            for (ii, jj), kk in (((i, j), (1 - fu) * (1 - fv)), ((i + 1, j), fu * (1 - fv)), ((i, j + 1), (1 - fu) * fv), ((i + 1, j + 1), fu * fv)):
                for bn, z_ in W[ii, jj].items():
                    w[bn] = w.get(bn, 0) + z_ * kk
            return p, (n if n.y < 0 else -n), w
        mid = NB + NS * 0.5; du = (at(0.55, mid)[0] - at(0.45, mid)[0]).length / 0.1; dv = (at(0.5, mid + 1)[0] - at(0.5, mid - 1)[0]).length / 2
        sgn = 1 if at(0.6, mid)[0].x > at(0.4, mid)[0].x else -1
        stamp(m, lambda x, y, h: (lambda q_: q_[0] + q_[1] * h)(at(0.5 + sgn * x / du, mid - y / dv)), 0.165, C('#86182a'), PAP, lambda x, y: at(0.5 + sgn * x / du, mid - y / dv)[2])
        # the string goes on over the paper: pinched in, tied at his left hip, its ends hanging
        P_ = [G[i, NB] + V((G[i, NB].x, G[i, NB].y - Pc.y, 0)).normalized() * 0.012 for i in range(NC + 1)]
        with m.weights(lambda p: at(min(range(NC + 1), key=lambda i: (P_[i] - V(p)).length) / NC, NB)[2]):
            m.tube(P_, 0.0145, TWINE, 'body', fuse=None, mat=PA, n=5, sub=1); a, b_ = P_[0], P_[-1]
            bk = sk.cast(Q(0.16, 0) + nb * 0.7, -nb, 0.9)[0] + nb * 0.01; m.tube([a, a.lerp(bk, 0.5) + V((0.02, 0.05, 0.0)), bk, b_.lerp(bk, 0.5) + V((-0.02, 0.05, 0)), b_], 0.0145, TWINE, 'body', fuse=None, mat=PA, n=5, sub=2)
            k0 = P_[NC - 6]; o = V((k0.x, k0.y - Pc.y, 0)).normalized()
            m.ball(k0 + o * 0.012, 0.028, TWINE, 'body', mat=PA, sub=1)
            for s_ in (1, -1):
                t_ = V((-o.y, o.x, 0)) * s_; m.tube([k0 + o * 0.012, k0 + t_ * 0.07 + o * 0.03 + V((0, 0, 0.035)), k0 + t_ * 0.1 + o * 0.03 - V((0, 0, 0.02)), k0 + o * 0.02], 0.009, TWINE, 'body', fuse=None, mat=PA, n=4, sub=2); m.cone(k0 + o * 0.015, k0 + t_ * 0.05 + o * 0.05 - V((0, 0, 0.17)), 0.01, 0.007, TWR if s_ > 0 else TWINE, 'body', n=4, mat=PA)
        # neck strings, bib corner to the top hoop, on the skin all the way
        for i, sx in ((1, -1), (NC - 1, 1)):
            a = G[i, 0]; sx = 1 if a.x > 0 else -1
            q = [a, S + V((sx * 0.17, -0.12, -0.03)), S + V((sx * 0.17, -0.02, 0.07)), Q(0.86, 0, sx * 0.13) + nb * 0.25]
            for _ in range(2):                                       # no corners in string
                q = [q[0]] + [x for u_, v_ in zip(q, q[1:]) for x in (u_.lerp(v_, 0.25), u_.lerp(v_, 0.75))] + [q[-1]]
            m.strap('skin', q, 0.022, TWINE, mat=PA, th=0.014, step=0.06)
    m.later(paper)

    # a scrap of the same wrapping still stuck to the hump, print side up: this is the one you read from above
    def scrap(skins):
        sk = skins['skin']; rn = random.Random(12); NX, NY = 8, 7; o = Q(0.53) + nb * 0.8; G, W = {}, {}
        for i in range(NX + 1):
            for j in range(NY + 1):
                x, y = (i / NX - 0.5) * 0.44, (j / NY - 0.5) * 0.4; ed = i in (0, NX) or j in (0, NY); jt = 0.022 if ed else 0.004
                if i > NX - 3 and j > NY - 3: x -= 0.055 * (i - NX + 2) * 0.6; y -= 0.05 * (j - NY + 2) * 0.6                   # one corner gone
                p, n, wt, _ = sk.cast(o + V((x + rn.uniform(-jt, jt), 0, 0)) + r.u * (y + rn.uniform(-jt, jt)), -nb, 1.2); G[i, j] = p + (n * 0.5 + nb * 0.5) * (0.024 + (0.018 * rn.random() if ed else 0.004 * rn.random())); W[i, j] = wt
        for _ in range(2):
            G2 = {(i, j): sum((G[i + a, j + b_] for a, b_ in ((1, 0), (-1, 0), (0, 1), (0, -1))), V((0, 0, 0))) / 4 for i in range(1, NX) for j in range(1, NY)}
            for q in G2:
                G[q] = G2[q] if (G2[q] - G[q]).dot(nb) > 0 else G[q]
        g_ = lambda u, v: G[int(round(u * NX)), int(round(v * NY))]
        pc = m.sheet(g_, NX, NY, 0.008, PAP, mat=PA, back=0.6, thr=16, flip=True, wfn=lambda u, v: W[int(round(u * NX)), int(round(v * NY))],
                     vc=lambda u, v: mix(mix(PAP, PAPD, 0.1 + 0.3 * (0.5 + 0.5 * math.sin(u * 29 + v * 31))), BLOOD, max(0, 1 - (math.hypot(u - 0.95, (v - 0.1)) / 0.36) ** 3)))
        unback(pc, NX, NY, NY - 1); pc['fk'] = [f * rn.uniform(0.9, 1.08) for f in pc['fk']]; pc['aok'] = 0.7

        def at(x, y):
            u, v = max(0, min(NX - 1e-4, (x / 0.44 + 0.5) * NX)), max(0, min(NY - 1e-4, (y / 0.4 + 0.5) * NY)); i, j = int(u), int(v); return G[i, j].lerp(G[i + 1, j], u - i).lerp(G[i, j + 1].lerp(G[i + 1, j + 1], u - i), v - j), W[i, j]
        stamp(m, lambda x, y, h: at(-x, y)[0] + nb * (h + 0.003), 0.16, C('#86182a'), PAP, lambda x, y: at(-x, y)[1])
    m.later(scrap)

    # ---- moves
    m.clip('idle', 2.8, lambda t: legs(m, {
        'body': T(0.025 * sn(t), 0, -0.02 + 0.014 * sn(t * 2), 2 * sn(t * 2, 0.1), 3 * sn(t), 0), 'chest': R(3 * sn(t * 2), 0, 5 * sn(t, 0.2)), 'head': R(-3 * sn(t * 2, 0.1), 22 * (seg(t, 0.3, 0.36) - seg(t, 0.62, 0.7)), 12 * sn(t, 0.1)),
        'jaw': R(6 + 5 * sn(t * 2, 0.2) + 30 * bump(t, 0.36, 0.5, 0.6), 0, 0), 'ton1': R(-4 * sn(t * 2), 0, 8 * sn(t)), 'ton2': R(10 * sn(t * 2, 0.2), 0, 16 * sn(t, 0.15)), 'gull': P(s=1 + 0.3 * bump(t, 0.36, 0.5, 0.6)),
        'armR': R(-3 * sn(t * 2, 0.1), 0, 5 * sn(t)), 'foreR': R(3 * sn(t * 2, 0.2), 0, 0), 'armL': R(-3 * sn(t * 2, 0.1), 0, 0), 'apron': R(4 * sn(t * 2, 0.3), 0, 0), 'etag': R(10 * sn(t * 2, 0.3), 12 * sn(t), 0)}), True)
    gait(m, dur=0.72, step=0.95, lift=0.16, stance=0.54, bob=0.05, crouch=0.05, sway=0.055, lean=4, roll=8, yaw=12, arm=34, fore=20, bend=10, armk=(1.0, 1.0), limp=0.04, head=0.9, extra=lambda t: {
        'jaw': R(18 + 12 * sn(t * 2, 0.3), 0, 5 * sn(t)), 'head': R(-4, 8 * sn(t, 0.2), 0), 'ton1': R(0, 0, 12 * sn(t, 0.2)), 'ton2': R(18 * sn(t * 2, 0.4), 0, 24 * sn(t, 0.3)), 'apron': R(-10 + 12 * sn(t * 2, 0.2), 0, 6 * sn(t)), 'etag': R(30 * sn(t * 2), 20 * sn(t), 0)})
    WIND = {'body': T(0, 0.14, -0.02, -26, 0, 0), 'chest': R(-26, 0, 0), 'head': R(-20, 0, 0), 'jaw': R(78, 0, 0), 'gull': P(s=1.45), 'ton1': R(-24, 0, 0), 'ton2': R(-50, 0, 0), 'armR': R(-92, 46, 0), 'foreR': R(-46, 0, 0), 'armL': R(-84, -46, 0), 'foreL': R(-46, 0, 0), 'apron': R(26, 0, 0), '@R': T(0, -0.06, 0), 'etag': R(60, 0, 0)}
    HIT = {'body': T(0, -0.3, -0.12, 14, 0, 0), 'chest': R(12, 0, 0), 'head': R(-24, 0, 0), 'jaw': R(-10, 0, 0), 'ton1': R(0, 0, 0), 'ton2': R(30, 0, 0), 'armR': R(-34, -10, 30), 'foreR': R(-10, 0, 0), 'armL': R(-44, 10, -30), 'foreL': R(-8, 0, 0), 'apron': R(-26, 0, 0), '@R': T(0, -0.4, 0), '@L': T(0, 0.03, 0, 28), 'etag': R(-50, 0, 0)}
    m.clip('attack', 0.66, lambda t: legs(m, seq(t, [(0, {}), (0.3, WIND, 'o'), (0.44, HIT, 'I'), (0.53, {**HIT, 'jaw': R(24, 0, 0)}, 's'), (0.62, {**HIT, 'jaw': R(-8, 0, 0)}, 's'), (1, {})])), False)
    m.clip('hit', 0.36, lambda t: legs(m, seq(t, [(0, {}), (0.25, {'body': T(-0.02, 0.13, -0.05, -14, -6, -14), 'chest': R(-14, 0, -12), 'head': R(-20, -26, 0), 'jaw': R(50, 0, 14), 'gull': P(s=1.6), 'ton2': R(-40, 0, 30), 'armR': R(-34, 30, 0), 'armL': R(-28, -30, 0), 'apron': R(20, 0, 0), '@L': T(0, 0.14, 0)}, 'o'), (1, {})])), False)
    z = Pc.z
    REAR = {'body': T(0, 0.1, 0.0, -34, 6, 10), 'chest': R(-26, 0, 0), 'head': R(-34, 14, 0), 'jaw': R(96, 0, 0), 'gull': P(s=1.45), 'ton1': R(-20, 0, 0), 'ton2': R(-60, 0, 0), 'armR': R(-70, 60, 0), 'armL': R(-70, -60, 0), 'foreR': R(-50, 0, 0), 'foreL': R(-50, 0, 0)}
    LIE = {'body': T(0, -0.1, -(z - 0.24), 34, 0, 0), 'chest': R(-6, 0, 10), 'head': R(-34, 26, 16), 'jaw': R(44, 0, 0), 'gull': P(s=0.05), 'ton1': R(-10, 0, 0), 'ton2': R(-44, 0, 30), 'armR': R(-52, 40, 0), 'armL': R(-60, -44, 0), 'foreR': R(-14, 0, 0), 'foreL': R(-10, 0, 0), 'apron': R(-50, 0, 0),
           'legL': R(30, -14, 0), 'legR': R(24, 18, 0), 'shinL': R(20, 0, 0), 'shinR': R(28, 0, 0), 'footL': R(20, 0, 0), 'footR': R(20, 0, 0)}
    m.clip('death', 1.3, lambda t: seq(t, [(0, {}), (0.18, REAR, 'o'), (0.34, {**REAR, 'gull': P(s=1.45), 'jaw': R(104, 0, 0)}), (0.56, LIE, 'I'), (0.63, {**LIE, 'body': T(0, -0.1, -(z - 0.3), 30, 0, 0), 'jaw': R(20, 0, 0)}, 'o'), (0.72, LIE, 'I'), (0.84, {**LIE, 'jaw': R(24, 0, 0)}, 'o'), (0.9, LIE, 'I'), (1, LIE)]), False)


# ------------------------------------------------------------------ mon_marrow_hound
# Somebody at the bone counter wanted a dog. A beef shank, a drumstick, two legs that nearly match, a jaw off
# something larger, a wishbone for ears, all lashed up with butcher's twine round a violet pilot light. It wags.

HL = ('FL', 'FR', 'BL', 'BR')


@model('mon_marrow_hound', tris=8950, size=1.15)
def mon_marrow_hound(m):
    b(m)
    I1 = C('#efe0bd'); I2 = C('#4a2d1e'); I3 = C('#77707a'); I4 = C('#b0702f'); DK = C('#150c14'); BRN = C('#7a3a2a'); RIBC = C('#e2cb98'); JAWC = C('#8a5426')
    m.alias = {CL: PA, 'srfw_canvas': PA, 'srfw_leather': PA}; m.dirt = (C('#3c2c26'), 0.3, 0.6); m.cavity = 0.6; m.ao = 0.42
    m.bone('body', (0, 0.3, 0.8)); m.bone('chest', (0, 0.02, 0.86), 'body'); m.bone('neck', (0, -0.36, 0.9), 'chest'); m.bone('head', (0, -0.52, 1.06), 'neck')
    Hc = V((0, -0.62, 1.1)); K = 1.17; H = lambda x, y, z: Hc + V((x, y, z)) * K; jh = H(0, 0.02, -0.09); m.bone('jaw', jh, 'head')
    TL = [V((0, 0.46, 0.86)), V((0, 0.62, 0.98)), V((0, 0.72, 1.14)), V((0, 0.74, 1.32))]
    for i in range(3):
        m.bone('tail%d' % (i + 1), TL[i], 'tail%d' % i if i else 'body')
    m.sole = (0.05, 0.03)
    LG = {'FL': ((0.25, -0.24, 0.78), (0.37, -0.12, 0.45), (0.35, -0.25, 0.14)), 'FR': ((-0.24, -0.24, 0.78), (-0.35, -0.12, 0.46), (-0.335, -0.24, 0.14)),
          'BL': ((0.17, 0.4, 0.78), (0.28, 0.24, 0.5), (0.27, 0.5, 0.27)), 'BR': ((-0.17, 0.4, 0.78), (-0.29, 0.24, 0.52), (-0.27, 0.5, 0.27))}
    for s_, (h, k, a) in LG.items():
        m.bone('leg' + s_, h, 'chest' if s_[0] == 'F' else 'body'); m.bone('shin' + s_, k, 'leg' + s_); m.bone('foot' + s_, a, 'shin' + s_)
    # ---- legs, no two from the same animal: one charred, one bleached, one grey, one with some left on it
    P3 = {s_: [V(x) for x in v] for s_, v in LG.items()}
    worn = lambda col: (lambda p, c: mix(dark(col, 0.45), light(c, 0.1), max(0, min(1, 0.25 + p.z * 1.5))))
    h, k, a = P3['FL']
    with m.paintfn(worn(I2)):
        bone_stick(m, h, k, 0.056, I2, 'legFL', n=8); bone_stick(m, k, a, 0.047, I2, 'shinFL', n=8); bone_stick(m, a, V((a.x, -0.3, 0.055)), 0.04, I2, 'footFL', n=6)                      # beef shank
    m.lathe([(0, 0), (0.054, 0.0), (0.054, 0.012), (0.03, 0.014), (0.028, 0.004), (0, 0.004)], C('#b4483c'), 'legFL', base=h + (h - k).normalized() * 0.04, axis=h - k, n=10, mat=B_, thr=40)
    h, k, a = P3['FR']
    with m.paintfn(worn(I1)):
        bone_stick(m, h, k, 0.04, I1, 'legFR', n=7); bone_stick(m, k, a, 0.033, I1, 'shinFR', n=7); bone_stick(m, a, V((a.x, -0.29, 0.055)), 0.03, I1, 'footFR', n=6)
    h, k, a = P3['BL']
    with m.paintfn(worn(I3)):
        bone_stick(m, h, k, 0.042, I3, 'legBL', n=6); bone_stick(m, k, a, 0.034, I3, 'shinBL', n=6); bone_stick(m, a, V((a.x, 0.42, 0.07)), 0.031, I3, 'footBL', n=5)
    h, k, a = P3['BR']
    dr = (k - h).normalized()
    with m.paintfn(lambda p, c: mix(C('#4e1a1a'), C('#b4603a'), max(0, min(1, 0.5 + 0.5 * math.sin(p.z * 34 + p.x * 20) * 0.6 + (p.z - 0.68) * 2)))):
        m.lathe([(0, -0.05), (0.075, -0.03), (0.112, 0.05), (0.1, 0.13), (0.06, 0.21), (0.04, 0.25), (0, 0.255)], BRN, 'legBR', base=h, axis=k - h, n=12, mat='srfw_skin', thr=180)
    with m.paintfn(worn(I4)):
        bone_stick(m, h.lerp(k, 0.6), k, 0.032, I1, 'legBR', n=6); bone_stick(m, k, a, 0.036, I4, 'shinBR', n=6); bone_stick(m, a, V((a.x, 0.42, 0.07)), 0.032, I4, 'footBR', n=5)
    for s_, (h, k, a) in P3.items():
        col = {'FL': I2, 'FR': I1, 'BL': I3, 'BR': I4}[s_]; py = -0.29 if s_[0] == 'F' else 0.41; ps = 1.3 if s_ == 'FL' else 1.12 if s_ == 'FR' else 1.0
        with m.paintfn(worn(col)):
            m.ell((a.x, py, 0.058), (0.062 * ps, 0.072 * ps, 0.052), col, 'foot' + s_, fuse=None, mat=B_, sub=1)
            for i in (-1, 0, 1):
                x = a.x + i * 0.044 * ps; m.tube([(x, py - 0.03, 0.062), (x + i * 0.008, py - 0.09 * ps, 0.055), (x + i * 0.012, py - 0.135 * ps, 0.028)], [0.024 * ps, 0.029 * ps, 0.022], col, 'foot' + s_, fuse=None, mat=B_, n=5, sub=1)
        for i in (-1, 0, 1):
            x = a.x + i * 0.044 * ps; m.cone((x + i * 0.012, py - 0.13 * ps, 0.034), (x + i * 0.02, py - 0.21 * ps, 0.012), 0.02, 0.002, DK, 'foot' + s_, n=5, mat=B_)
        lash(m, k + V((0, 0, 0.0)), k - a, 0.056 if s_ != 'FL' else 0.075, 'shin' + s_, n=2 if s_ in ('FR', 'BR') else 1)
    # ---- shoulder blades and hip bones
    for sx in (1, -1):
        c = V((sx * 0.262, -0.17, 0.86)); m.fin([c + V((sx * dx, y, z)) for dx, y, z in ((0, -0.09, -0.1), (0.012, 0.05, -0.05), (-0.03, 0.17, 0.12), (-0.055, 0.07, 0.17), (-0.045, -0.05, 0.12))][::sx], 0.03, I4 if sx > 0 else I3, 'chest', mat=B_)
        m.tube([(sx * 0.03, 0.34, 0.85), (sx * 0.11, 0.3, 0.92), (sx * 0.15, 0.4, 0.84), (sx * 0.09, 0.5, 0.76), (0, 0.5, 0.74)], [0.03, 0.048, 0.048, 0.036, 0.03], RIBC, 'body', fuse=None, mat=B_, n=7, sub=2)
    p = V((-0.292, -0.12, 0.94)); burst(m, p, (-1, 0.0, 0.35), 0.105, YEL, RED2, 'chest', up=(0, 0, 1), th=0.014)
    # ---- backbone: chopped knuckles with fins, big at the shoulders, violet underneath
    SP = [V((0, -0.44, 0.97)), V((0, -0.3, 0.955)), V((0, -0.17, 0.95)), V((0, -0.04, 0.945)), V((0, 0.09, 0.925)), V((0, 0.21, 0.905)), V((0, 0.33, 0.895)), V((0, 0.44, 0.875))]
    for i, p in enumerate(SP):
        d = (SP[min(i + 1, 7)] - SP[max(i - 1, 0)]); bn = 'neck' if i == 0 else 'chest' if i < 5 else 'body'; col = (RIBC, I4, I3)[i % 3]
        with m.paintfn(lambda q, c, p=p, i=i: mix(C('#5a1ea8') if 0 < i < 6 else dark(c, 0.4), c, max(0, min(1, 0.45 + (q[2] - p.z) * 16)))):
            m.lathe([(0, -0.054), (0.054, -0.047), (0.036, 0.0), (0.054, 0.047), (0, 0.054)], col, bn, base=p, axis=d, n=7, mat=B_, thr=45)
        L = 0.17 - 0.014 * abs(i - 2); m.cone(p + V((0, 0, 0.02)), p + V((0, 0.05, L)), 0.032, 0.009, col, bn, n=6, mat=B_)
    # ---- the cage: pale outside, dark and lit violet inside
    for i in range(6):
        y = -0.31 + 0.085 * i; w = (0.2, 0.25, 0.27, 0.27, 0.24, 0.2)[i]; z0 = 0.94; zb = (0.6, 0.555, 0.54, 0.555, 0.585, 0.64)[i]; zm = (z0 + zb) / 2; col = (RIBC, I4, I1, I3, RIBC, I4)[i]
        for sx in (1, -1):
            if i == 4 and sx < 0:                                                                                  # one is missing
                continue
            pts = [(sx * 0.025, y, z0), (sx * w * 0.75, y + 0.02, z0 - 0.02), (sx * w, y + 0.035, zm), (sx * w * 0.72, y + 0.01, zb + 0.05), (sx * 0.035, y - 0.02, zb)]
            with m.paintfn(inner(pts, col, 0.6, 0.25)):
                m.tube(pts, [0.024, 0.029, 0.031, 0.027, 0.022], col, 'chest', fuse=None, mat=B_, n=5, sub=1)
    with m.paintfn(lambda q, c: mix(c, C('#7a30d8'), max(0, min(0.8, (q[2] - 0.55) * 14)))):
        m.tube([(0, -0.38, 0.62), (0, -0.2, 0.545), (0, 0.02, 0.55), (0, 0.12, 0.6)], [0.034, 0.038, 0.034, 0.022], I1, 'chest', fuse=None, mat=B_, n=7, sub=1)
    # ---- the pilot light: white at the wick, violet where it burns, indigo where it goes out. Three tongues, three heights
    m.bone('flame', (0, -0.08, 0.62), 'chest'); m.bone('flame2', (0, -0.05, 0.84), 'flame'); m.bone('flame3', (0, 0.06, 1.1), 'flame2')
    fl = V((0, -0.08, 0.62)); up3 = lambda p: max(0.0, min(1.0, (p.z - 0.98) / 0.26))

    def fw(p):
        a, b_ = max(0.0, min(1.0, (p.z - 0.72) / 0.18)), up3(p); return {'flame': 1 - a, 'flame2': a * (1 - b_), 'flame3': a * b_}

    def lick(pts, rr, top, seed, sq=0.62, n=7, kb=0.86, wt=fw):
        """One tongue: flattened, twisting as it climbs. Hot along its near edge, dark along the far one."""
        P_ = _resample([V(p) for p in pts], 0.075); N_ = len(P_); bm = bmesh.new(); rings, vc, W_ = [], [], []
        for i, p in enumerate(P_):
            t = i / (N_ - 1); d = (P_[min(i + 1, N_ - 1)] - P_[max(i - 1, 0)]).normalized(); F = frame_zy(d, (math.cos(seed + t * 2.4), math.sin(seed + t * 2.4), 0.1)); R_ = rr * (0.55 + 1.5 * t) if t < 0.3 else rr * (1 - ((t - 0.3) / 0.7) ** 1.35); R_ = max(R_, 0.002)
            row = []
            for q in range(n):
                a = math.tau * q / n; row.append(bm.verts.new(p + F @ V((R_ * math.cos(a), R_ * sq * math.sin(a), 0)))); edge = 0.5 + 0.5 * math.cos(a)
                vc.append(soul(kb - 0.02 - (kb - 0.02) * min(1, t * 1.05) ** 0.7 * top + 0.22 * (edge - 0.55) * (1 - t))); W_.append(wt(p))
            rings.append(row)
        for x, y_ in zip(rings, rings[1:]):
            for q in range(n):
                bm.faces.new((x[q], x[(q + 1) % n], y_[(q + 1) % n], y_[q]))
        bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
        with m.st(tint=0.0):
            pc = m._add(bm, VIO, 'flame', 'soul', None, 180)
        pc['vc'] = vc; pc['w'] = W_
    with lit(m, lambda p: 0.42 + 0.62 * math.exp(-((p.z - fl.z - 0.05) / 0.075) ** 2) * (0.62 + 0.38 * math.cos(3 * math.atan2(p.x, -p.y + fl.y) + 9 * (p.z - fl.z)))), m.weights(fw):
        m.lathe([(0, -0.045), (0.08, -0.03), (0.13, 0.05), (0.135, 0.13), (0.1, 0.22), (0.05, 0.3), (0, 0.32)], VIO, 'flame', base=fl, axis=(0, 0.1, 1), n=12, mat='soul', thr=180, scale=(1.3, 1.35, 1))
    lick([(0.02, 0.0, 0.76), (0.05, 0.03, 0.95), (-0.05, 0.09, 1.12), (0.03, 0.17, 1.28), (0.0, 0.27, 1.47)], 0.105, 1.0, 0.3)
    lick([(-0.1, -0.08, 0.76), (-0.15, -0.05, 0.92), (-0.1, 0.02, 1.08), (-0.17, 0.11, 1.26)], 0.08, 1.0, 1.9)
    lick([(0.11, -0.1, 0.76), (0.155, -0.09, 0.9), (0.11, -0.04, 1.02), (0.15, 0.03, 1.12)], 0.07, 1.0, 0.9)
    lick([(0.0, 0.12, 0.72), (-0.02, 0.19, 0.86), (0.05, 0.26, 0.98), (0.02, 0.35, 1.08)], 0.06, 1.0, 2.6)
    for i, (x, y, z, L) in enumerate(((0.1, 0.13, 1.24, 0.16), (-0.1, 0.22, 1.36, 0.13))):                                     # two that got away
        bn = 'lick%d' % (i + 1); m.bone(bn, (x, y, z), 'flame2'); lick([(x, y, z - L * 0.3), (x + 0.02, y + 0.02, z + L * 0.1), (x - 0.01, y + 0.05, z + L * 0.7)], 0.03, 0.9, i * 2.0, n=6, kb=0.5, wt=lambda p, bn=bn: {bn: 1.0})
    # ---- neck
    for i in range(3):
        p = V((0, -0.40, 0.92)).lerp(V((0, -0.55, 1.08)), i / 2.2); m.lathe([(0, -0.044), (0.062, -0.037), (0.042, 0.0), (0.062, 0.037), (0, 0.044)], (I3, RIBC, I4)[i], 'neck', base=p, axis=(0, -0.7, 0.7), n=8, mat=B_, thr=45)
    m.lathe([(0.084, -0.042), (0.114, -0.036), (0.114, 0.036), (0.084, 0.042)], TWR, 'neck', base=V((0, -0.46, 0.975)), axis=(0, -0.7, 0.7), n=14, mat=PA, thr=40)
    m.bone('disc', V((0, -0.54, 0.89)), 'neck'); d = V((0, -0.555, 0.815)); m.lathe([(0.076, -0.007), (0.076, 0.007), (0.052, 0.011), (0, 0.006)], C('#e8b83c'), 'disc', base=d, axis=(0, -1, 0.15), n=14, mat=FE, thr=40)
    m.bone('eyes', H(0, -0.06, 0.026), 'head')
    # ---- head: a proper dog's skull, long in the nose
    SKC = C('#f3e6c6'); g = m.group('skull', voxel=0.0115, tris=1500, smooth=4, cavity=0.7); q = lambda *r_: tuple(x * K for x in r_)
    m.ell(H(0, 0.03, 0.03), q(0.14, 0.165, 0.12), SKC, 'head', fuse=g, mat=B_)
    m.tube([H(0, -0.06, 0.0), H(0, -0.2, -0.02), H(0, -0.36, -0.035)], list(q(0.1, 0.075, 0.06)), SKC, 'head', fuse=g, mat=B_, n=10)
    m.ell(H(0, -0.37, -0.035), q(0.068, 0.05, 0.05), SKC, 'head', fuse=g, mat=B_)
    m.cap(H(0, 0.05, 0.13), H(0, 0.17, 0.1), 0.03, 0.034, SKC, 'head', fuse=g, mat=B_)
    for sx in (1, -1):
        m.tube([H(sx * 0.07, -0.16, -0.04), H(sx * 0.17, -0.06, -0.03), H(sx * 0.14, 0.07, -0.01)], list(q(0.03, 0.027, 0.03)), SKC, 'head', fuse=g, mat=B_, n=7)
        m.cap(H(sx * 0.04, -0.125, 0.078), H(sx * 0.13, -0.055, 0.092), 0.038, 0.03, SKC, 'head', fuse=g, mat=B_)
        m.sculpt(g, s_bulge(H(sx * 0.098, -0.115, 0.022), q(0.054, 0.062, 0.05), -0.115)); m.paint(H(sx * 0.09, -0.09, 0.022), q(0.066, 0.08, 0.06), DK, 1.0, 0.78, 0.0, group=g)
        m.sculpt(g, s_bulge(H(sx * 0.025, -0.42, -0.015), q(0.02, 0.035, 0.022), -0.045)); m.paint(H(sx * 0.025, -0.41, -0.012), q(0.024, 0.035, 0.026), DK, 1.0, 0.7, 0.0, group=g)
        m.paint(H(sx * 0.12, -0.13, -0.045), q(0.05, 0.06, 0.03), C('#a06ae0'), 0.65, 0.2, 0.0, group=g); m.paint(H(sx * 0.13, 0.0, 0.0), q(0.05, 0.07, 0.05), C('#6b4a34'), 0.75, 0.3, 0.0, group=g)
        soul_eye(m, H(sx * 0.082, -0.078, 0.022), 0.043 if sx > 0 else 0.034, (sx * 0.5, -1, 0.12), 'eyes')
        fg = lambda p, d, L, rr, c1, bone: m.tube([p - V(d) * 0.02, p + V(d) * L * 0.55 + V((0, -0.006, 0)), p + V(d) * L + V((0, 0.012, 0))], [rr, rr * 0.75, rr * 0.12], c1, bone, fuse=None, mat=B_, n=6, sub=1)
        fg(H(sx * 0.052, -0.35, -0.06), (sx * 0.08, -0.1, -1), 0.145, 0.025, light(I1, 0.4), 'head')
        for i in range(4):
            fg(H(sx * (0.055 + 0.006 * i), -0.29 + 0.05 * i, -0.066), (0, 0, -1), 0.055 + 0.012 * (i % 2), 0.02, light(I1, 0.3), 'head')
    m.sculpt(g, s_groove([H(0, -0.3, 0.04), H(0.01, -0.15, 0.08), H(-0.015, 0.0, 0.15), H(0.03, 0.1, 0.14)], 0.009, 0.015)); m.sculpt(g, s_lumps(11, 0.004))
    m.paint(H(0, 0.14, -0.05), q(0.2, 0.12, 0.12), C('#5e3c28'), 0.8, group=g); m.paint(H(0, -0.3, -0.08), q(0.1, 0.14, 0.035), C('#7a5236'), 0.7, group=g)
    # the jaw is from the next size up, and a different colour
    J = lambda x, y, z: jh + V((x, y, z)) * K
    g = m.group('jawb', voxel=0.0125, tris=440)
    m.tube([J(-0.135, 0.02, 0.02), J(-0.12, -0.17, -0.06), J(-0.07, -0.42, -0.075), J(0, -0.47, -0.075), J(0.07, -0.42, -0.075), J(0.12, -0.17, -0.06), J(0.135, 0.02, 0.02)], [0.04, 0.042, 0.042, 0.047, 0.042, 0.042, 0.04], JAWC, 'jaw', fuse=g, mat=B_, n=8)
    m.paint(J(0, -0.25, -0.03), q(0.11, 0.24, 0.04), C('#3a1c20'), 0.7, group=g)
    for sx in (1, -1):
        fg(J(sx * 0.082, -0.415, -0.05), (sx * 0.15, -0.15, 1), 0.16, 0.03, light(JAWC, 0.6), 'jaw')
        for i in range(3):
            fg(J(sx * (0.1 + 0.012 * i), -0.3 + 0.07 * i, -0.04), (0, 0, 1), 0.07, 0.024, light(JAWC, 0.55), 'jaw')
        lash(m, J(sx * 0.14, 0.0, 0.03), (0, 0.2, 1), 0.04, 'jaw', n=2)
    with m.paintfn(lambda p, c: mix(C('#4a1a86'), C('#c48af0'), max(0, min(1, 0.45 + (p[2] - J(0, 0, -0.035).z) * 9)))):
        m.tube([J(0, -0.1, -0.04), J(0, -0.3, -0.035), J(0.05, -0.48, -0.03), J(0.085, -0.53, -0.13)], [0.045, 0.052, 0.042, 0.009], C('#a45cd6'), 'jaw', fuse=None, mat='srfw_skin', n=8, sub=2)
    # ---- ears: a wishbone, badly fitted
    e0 = H(0, 0.09, 0.12); m.bone('ears', e0, 'head')
    for sx in (1, -1):
        with m.paintfn(lambda p, c: mix(dark(c, 0.5), light(c, 0.25), max(0, min(1, (p[2] - e0.z) * 3.2)))):
            m.tube([e0, e0 + V((sx * 0.08, 0.02, 0.07)), e0 + V((sx * 0.17, 0.06, 0.17)), e0 + V((sx * 0.15, 0.1, 0.31 + 0.04 * sx))], [0.042, 0.034, 0.033, 0.024], I4, 'ears', fuse=None, mat=B_, n=7, sub=1); m.ball(e0 + V((sx * 0.15, 0.1, 0.32 + 0.04 * sx)), 0.042, I4, 'ears', mat=B_, sub=1)
    lash(m, e0, (0, 0.3, 1), 0.052, 'ears', n=2)
    # ---- tail: little knuckles on a string, and a whole bone on the end
    for i in range(7):
        t_ = i / 7 * 3; j = min(2, int(t_)); p = TL[j].lerp(TL[j + 1], t_ - j); d = TL[j + 1] - TL[j]
        m.lathe([(0, -0.036), (0.042 - 0.002 * i, -0.03), (0.027, 0.0), (0.042 - 0.002 * i, 0.03), (0, 0.036)], (RIBC, I3, I4)[i % 3], 'tail%d' % (j + 1), base=p, axis=d, n=6, mat=B_, thr=45)
    bone_stick(m, TL[3] + V((-0.13, 0, -0.02)), TL[3] + V((0.13, 0, 0.02)), 0.035, I1, 'tail3', n=8)

    # ---- moves
    LGS = lambda p: legs(m, p, sides=HL)
    def fl_(t, k=1.0, n=2):                                          # it licks: the tips lag, the loose ones climb and go out
        p = {'flame': P(s=(1 + 0.05 * sn(t * n), 1 + 0.05 * sn(t * n, 0.3), k * (1 + 0.07 * sn(t * n)))), 'flame2': T(0, 0, 0, 6 * sn(t * n), 9 * sn(t * n, 0.2), 12 * sn(t * n, 0.1), (1, 1, k * (1 + 0.12 * sn(t * n, 0.4)))), 'flame3': T(0, 0, 0, 14 * sn(t * n, -0.2), 18 * sn(t * n, -0.05), 0, (1, 1, 1 + 0.18 * sn(t * n, 0.1)))}
        for i in (0, 1):
            u = (t * n + 0.5 * i) % 1.0; p['lick%d' % (i + 1)] = T(0.03 * math.sin(u * 5 + i), 0.05 * u, -0.1 + 0.32 * u, 0, 0, 90 * u, max(0.02, 1.25 * math.sin(math.pi * u ** 0.7)))
        return p
    wag = lambda t, n, a: {'tail1': R(0, a * 0.35 * sn(t * n), a * sn(t * n)), 'tail2': R(0, a * 0.5 * sn(t * n, -0.1), a * 0.8 * sn(t * n, -0.1)), 'tail3': R(0, a * 0.8 * sn(t * n, -0.2), a * 0.8 * sn(t * n, -0.2))}
    m.clip('idle', 2.4, lambda t: LGS(merge({'body': T(0.012 * sn(t), 0, -0.012 + 0.01 * sn(t * 2), 1.5 * sn(t * 2), 1.5 * sn(t), 0), 'chest': R(-1.5 * sn(t * 2, 0.1), 0, 3 * sn(t)), 'neck': R(4 * sn(t * 2, 0.2), 0, 6 * sn(t, 0.1)),
        'head': R(4 * sn(t * 2, 0.3), 26 * (seg(t, 0.42, 0.48) - seg(t, 0.74, 0.8)), 8 * sn(t, 0.1)), 'jaw': R(9 + 6 * sn(t * 4), 0, 0), 'ears': R(5 * sn(t * 2), 0, 12 * bump(t, 0.4, 0.46, 0.56)), 'disc': R(10 * sn(t * 2, 0.3), 6 * sn(t), 0)}, fl_(t), wag(t, 5, 20))), True)

    def run(t):
        p = {'body': T(0, 0, 0.035 * math.cos(math.tau * (t - 0.18)), 8 * math.sin(math.tau * (t + 0.02)), 0, 0), 'chest': R(-13 * math.sin(math.tau * (t + 0.1)), 0, 0), 'neck': R(8 * math.sin(math.tau * (t + 0.2)) + 6, 0, 0), 'head': R(6 * math.sin(math.tau * (t + 0.35)) - 8, 3 * sn(t), 0),
             'jaw': R(16 + 12 * sn(t, 0.3), 0, 6 * sn(t)), 'ears': R(-26 + 12 * sn(t, 0.4), 0, 0), 'disc': R(34 * sn(t), 0, 0), 'tail1': R(26 + 10 * sn(t), 0, 8 * sn(t)), 'tail2': R(-14 + 14 * sn(t, -0.15), 0, 10 * sn(t, -0.1)), 'tail3': R(-10 + 16 * sn(t, -0.3), 0, 12 * sn(t, -0.2))}
        for s_, ph in (('FL', 0.0), ('FR', 0.12), ('BL', 0.5), ('BR', 0.62)):
            p['@' + s_] = feet_at(t + ph, 0.72, 0.2, 0.36, 10, 40)
        p = merge(p, fl_(t, 0.95, 1), {'flame2': T(0, 0.02, 0, -12, 0, 0, (1, 1, 1.05)), 'flame3': R(-10, 0, 0)})
        return LGS(p)
    m.clip('move', 0.48, run, True)
    WIND = {'body': T(0, 0.14, -0.1, -10, 0, 0), 'chest': R(-4, 0, 0), 'neck': R(-16, 0, 14), 'head': R(-14, 16, 0), 'jaw': R(44, 0, 0), 'ears': R(-30, 0, 0), 'tail1': R(-20, 0, 0), 'flame2': T(s=(1.1, 1.1, 1.5)), 'disc': R(40, 0, 0)}
    HIT = {'body': T(0, -0.36, -0.03, 6, 0, 0), 'chest': R(8, 0, 0), 'neck': R(30, 0, -10), 'head': R(-16, -10, 0), 'jaw': R(-4, 0, 0), 'ears': R(20, 0, 0), 'tail1': R(30, 0, 0), 'flame2': T(0, 0, 0, -20, 0, 0, (1, 1, 1.2)), 'flame3': R(-22, 0, 0), 'disc': R(-50, 0, 0), '@FL': T(0, -0.42, 0), '@FR': T(0, -0.34, 0), '@BL': T(0, 0.0, 0, 34), '@BR': T(0, 0.0, 0, 34)}
    SHK = lambda s_: {**HIT, 'neck': R(24, 0, 22 * s_), 'head': R(-10, 26 * s_, 14 * s_), 'body': T(0, -0.3, -0.04, 5, 0, 0)}
    m.clip('attack', 0.62, lambda t: LGS(seq(t, [(0, {}), (0.26, WIND, 'o'), (0.42, HIT, 'I'), (0.52, SHK(1)), (0.62, SHK(-1)), (0.7, SHK(0.6)), (1, {})])), False)
    m.clip('hit', 0.36, lambda t: LGS(seq(t, [(0, {}), (0.24, {'body': T(0, 0.12, -0.07, -8, 8, -10), 'chest': R(-6, 0, -12), 'neck': R(-20, 0, -20), 'head': R(-10, -30, 0), 'jaw': R(36, 0, 14), 'ears': R(30, 0, 30), 'tail1': R(50, 0, 0), 'tail2': R(30, 0, 0), 'flame': P(s=(0.7, 0.7, 0.6)), 'flame2': P(s=(0.6, 0.6, 0.4)), '@FR': T(0, 0.1, 0.05)}, 'o'), (1, {})])), False)
    # death: sits, then every loan is called in. The tail keeps wagging a moment longer than the rest
    fall_apart(m, {'body': ((0.02, 0.32, 0.16), (10, 74, 14), 0.08), 'chest': ((0.0, 0.0, 0.2), (0, 62, -8), 0.1), 'neck': ((0.05, -0.32, 0.16), (30, 40, -20), 0.12), 'head': ((0.04, -0.5, 0.2), (4, 24, -26), 0.2), 'jaw': ((-0.16, -0.62, 0.12), (6, 0, 38), 0.14),
                   'legFL': ((0.5, -0.32, 0.07), (90, 0, 40), 0.0), 'shinFL': ((0.6, -0.02, 0.06), (88, 0, -30), 0.02), 'legFR': ((-0.44, -0.2, 0.06), (88, 0, -60), 0.02), 'shinFR': ((-0.5, 0.12, 0.05), (92, 0, 20), 0.0),
                   'legBL': ((0.42, 0.44, 0.07), (86, 0, 70), 0.04), 'shinBL': ((0.3, 0.66, 0.05), (88, 0, -20), 0.02), 'legBR': ((-0.4, 0.5, 0.1), (84, 0, -40), 0.03), 'shinBR': ((-0.24, 0.76, 0.05), (90, 0, 60), 0.05), 'tail1': ((0.04, 0.56, 0.08), (70, 0, 10), 0.12)}, dur=1.3,
               extra=lambda t: {'eyes': P(s=1 - 0.97 * seg(t, 0.7, 0.95)), 'flame': P(s=1 - 0.96 * seg(t, 0.3, 0.62)), 'tail3': R(0, 0, 30 * math.sin(t * 50) * bump(t, 0.6, 0.75, 0.95)), 'ears': R(0, 0, 50 * seg(t, 0.4, 0.7))})


# ------------------------------------------------------------------ mon_ecto_spill
# Slip, trip and haunt hazard. A yellow mop bucket on its side, a violet somebody pouring out of it in the mop's own
# head for a wig, and the WET FLOOR sign, which it carries because rules are rules and also to hit you with.

_mat0 = A._matdef


def _matdef(m, mat, col):
    d = _mat0(m, mat, col)
    if mat == 'jelly' and m.name == 'mon_ecto_spill':
        d['name'] = 'aotd_ecto'; d['emissiveFactor'] = [0.13, 0.025, 0.32]; d['pbrMetallicRoughness']['roughnessFactor'] = 0.18
    return d


A._matdef = _matdef


@A.beast('mon_ecto_spill', tris=8800, size=1.3)
def mon_ecto_spill(m):
    s01 = A.smooth01; G = C('#8f45ea'); DP = C('#1d0a4c'); PL = C('#e8ccff'); HOLE = C('#160626'); MOP = C('#d9d2c0'); MOPD = C('#8f8676'); BKT = C('#f0a818'); BKD = C('#a86a0c'); SGN = C('#ffcf1a')
    m.bone('body', (0, 0, 0)); m.bone('mid', (0, 0.0, 0.34), 'body'); m.bone('chest', (0, -0.02, 0.66), 'mid'); m.bone('head', (0, -0.1, 0.98), 'chest'); m.bone('jaw', (0, -0.3, 1.02), 'head'); m.bone('lids', (0, -0.3, 1.24), 'head')
    m.bone('bucket', (0.56, 0.42, 0.02))
    AR = {1: [V((0.24, -0.04, 0.84)), V((0.5, -0.1, 0.8)), V((0.62, -0.34, 1.0))], -1: [V((-0.24, -0.04, 0.84)), V((-0.5, -0.14, 0.64)), V((-0.55, -0.42, 0.68))]}
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + nm, AR[sx][0], 'chest'); m.bone('fore' + nm, AR[sx][1], 'arm' + nm); m.bone('hand' + nm, AR[sx][2], 'fore' + nm)
    m.voxels = {'j': 0.0215}; m.wsmooth = 9; m.noise = 0.06; m.ao = 0.2; m.inner_floor = (0.08, 0.4, 'body')
    J = dict(mat='jelly', fuse='j')
    # ---- the pour: out of the bucket's mouth, along the floor, and up into a person
    m.tube([(0.55, 0.5, 0.28), (0.47, 0.28, 0.27), (0.38, 0.08, 0.17), (0.2, -0.02, 0.1), (0.0, 0.0, 0.16)], [0.17, 0.2, 0.17, 0.17, 0.25], G, 'body', **J)
    m.ell((0, -0.02, 0.08), (0.52, 0.46, 0.09), G, 'body', sub=3, **J)
    rnd = random.Random(11)
    for k in range(10):
        a = math.tau * k / 10 + 0.25 * rnd.random(); q = 0.48 + 0.1 * rnd.random(); s_ = 0.09 + 0.05 * rnd.random(); m.ell((math.cos(a) * q, math.sin(a) * q * 0.9 - 0.02, s_ * 0.45), (s_ * 1.3, s_ * 1.2, s_ * 0.55), G, 'body', **J)
    m.tube([(0, 0.02, 0.1), (0.03, 0.03, 0.34), (-0.01, 0.0, 0.6), (0, -0.04, 0.86), (0, -0.08, 1.0)], [0.36, 0.235, 0.2, 0.255, 0.2], G, None, bones=['body', 'mid', 'mid', 'chest', 'head'], **J)
    m.ell((0, -0.1, 1.17), (0.255, 0.245, 0.27), G, 'head', sub=3, **J); m.ell((0, -0.17, 1.0), (0.18, 0.17, 0.15), G, 'jaw', **J)
    for sx, nm in ((1, 'L'), (-1, 'R')):
        s0, e0, h0 = AR[sx]
        m.tube([s0 - V((sx * 0.08, 0, 0.02)), s0.lerp(e0, 0.6) + V((0, 0, 0.02)), e0, e0.lerp(h0, 0.5), h0], [0.12, 0.095, 0.085, 0.07, 0.072], G, None, bones=['arm' + nm, 'arm' + nm, 'fore' + nm, 'fore' + nm, 'hand' + nm], **J)
        m.ell(h0, (0.085, 0.07, 0.085), G, 'hand' + nm, **J)
        m.cap(e0, e0 + V((0, 0.03, -0.2)), 0.06, 0.018, G, 'fore' + nm, **J); m.cap(e0.lerp(s0, 0.45), e0.lerp(s0, 0.45) + V((0, 0.02, -0.22)), 0.07, 0.02, G, 'arm' + nm, **J)     # sleeves of drip
        if sx > 0:
            for i in (-1, 0, 1):
                m.tube([h0, h0 + V((0.03 + i * 0.05, -0.07, 0.06)), h0 + V((0.05 + i * 0.085, -0.15, 0.03)), h0 + V((0.05 + i * 0.09, -0.18, -0.07))], [0.05, 0.036, 0.03, 0.012], G, 'hand' + nm, **J)
        else:
            for i in (-1, 0, 1):
                m.tube([h0 + V((i * 0.055, 0.02, 0.04)), h0 + V((i * 0.06, -0.07, 0.03)), h0 + V((i * 0.06, -0.075, -0.05))], [0.038, 0.036, 0.028], G, 'hand' + nm, **J)
    m.fuse_tris = {'j': 2560}

    def tone(p, n, c):
        q = math.hypot(p.x, p.y + 0.02); c = mix(DP, c, s01((p.z - 0.02) / 0.75))      # deep in the middle...
        if p.z < 0.16:
            c = mix(c, G, 0.8 * s01((q - 0.3) / 0.22)); c = mix(c, PL, 0.9 * s01((q - 0.5) / 0.1))      # ...thin and pale where it runs out
        c = mix(c, PL, 0.8 * s01((n.z - 0.3) / 0.6) * s01((p.z - 0.6) / 0.5)); c = mix(c, PL, 0.85 * s01((abs(p.x) - 0.46) / 0.16) * s01((p.z - 0.2) / 0.1))
        return mix(c, PL, 0.75 * s01((abs(p.x) - 0.24) / 0.1) * s01((-n.z - 0.1) / 0.5) * s01((p.z - 0.3) / 0.1))      # drips
    m.tones.append(tone); m.alpha = {'j': lambda p, n: 0.9 - 0.34 * s01((p.z - 0.05) / 0.35) + 0.2 * s01((p.z - 0.8) / 0.3)}
    m.inner = {'j': (0.03, 'satin', lambda p, n, c: mix(C('#12052e'), C('#4c1c9e'), s01((p.z - 0.05) / 1.0)))}
    # ---- the face: two holes and a long one
    for sx, r_, dz in ((1, 0.074, 0.0), (-1, 0.058, 0.02)):
        c = V((sx * 0.098, -0.315, 1.2 + dz)); m.ell(c, (r_, 0.035, r_ * 1.35), HOLE, 'head', fuse=None, mat='gloss', rot=(-10, 0, sx * 18), sub=2)
        o = c + V((sx * -0.012, -0.024, -0.015)); pc = m.lathe([(r_ * 0.46 * math.sin(rad(a)), r_ * 0.4 * math.cos(rad(a))) for a in (95, 72, 50, 28)] + [(0, r_ * 0.4)], PL, 'head', base=o, axis=(sx * 0.2, -1, 0.05), n=14, mat='soul', thr=180)
        pc['vc'] = [soul(1.1 - 0.9 * (math.hypot(v.x - o.x, v.z - o.z) / (r_ * 0.46)) ** 2) for v in map(V, pc['v'])]
        m.ctube([c + V((sx * -0.065, -0.03, 0.115)), c + V((0, -0.05, 0.13 - 0.0 * sx)), c + V((sx * 0.075, -0.02, 0.09))], [0.012, 0.022, 0.01], MOPD, 'lids', n=5, sub=2, mat='cloth')      # brows, worried
    m.ell((0, -0.335, 1.0), (0.062, 0.03, 0.115), HOLE, 'jaw', fuse=None, mat='gloss', rot=(12, 0, 0), sub=2)
    m.ell((0.0, -0.355, 0.94), (0.036, 0.018, 0.03), C('#d060c0'), 'jaw', fuse=None, mat='gloss', sub=1)
    # ---- the mop, worn as hair: strands from a clamp on the crown
    m.bone('wig', (0, -0.06, 1.42), 'head'); cr = V((0, -0.05, 1.45))
    m.plank(cr + V((0, 0, 0.03)), (0.24, 0.07, 0.055), C('#b8322a'), 'wig', rot=(0, 5, 0), bevel=0.012, mat='paint_worn')
    m.cone(cr + V((0, 0, 0.04)), cr + V((0.03, 0.05, 0.2)), 0.026, 0.024, C('#a87848'), 'wig', n=7, mat='paint_worn'); m.cone(cr + V((0.03, 0.05, 0.19)), cr + V((0.05, 0.05, 0.235)), 0.022, 0.004, C('#d8b080'), 'wig', n=5, mat='paint_worn')
    for k in range(26):
        a = math.tau * (k + 0.3 * rnd.random()) / 26; ca, sa = math.cos(a), math.sin(a); fr = max(0, -sa); L = 0.3 + 0.1 * rnd.random() - 0.2 * fr ** 2 + 0.16 * max(0, sa)
        o = cr + V((ca * 0.09, sa * 0.025, 0.02)); w1 = cr + V((ca * 0.21, sa * 0.2, -0.03 + 0.03 * rnd.random())); w2 = cr + V((ca * 0.3 + 0.03 * rnd.uniform(-1, 1), sa * 0.285, -0.12 - L * 0.4)); w3 = cr + V((ca * 0.315 + 0.06 * rnd.uniform(-1, 1), sa * 0.31 + 0.03, -0.12 - L))
        q = rnd.uniform(0.8, 1.1); c1 = tuple(x * q for x in MOP); m.ctube([o, w1, w2, w3], [0.026, 0.034, 0.033, 0.02], [dark(c1, 0.75), c1, c1, mix(MOPD, G, 0.35)], 'wig', n=4, sub=2, mat='cloth', caps=False)
    # ---- the bucket: on its side, mouth to the front, wringer, two castors in the air
    bc = V((0.66, 0.68, 0.265)); ax = V((-0.42, -1, 0.05)).normalized(); prof = [(0, 0), (0.2, 0), (0.212, 0.016), (0.262, 0.4), (0.285, 0.402), (0.29, 0.44), (0.262, 0.442), (0.245, 0.4), (0.19, 0.05), (0, 0.05)]
    pc = m.lathe(prof, BKT, 'bucket', base=bc, axis=ax, n=16, mat='paint_worn', thr=40)
    m.lathe([(0.222, 0.1), (0.24, 0.105), (0.252, 0.19), (0.236, 0.195)], C('#2a2430'), 'bucket', base=bc, axis=ax, n=16, mat='paint_worn', thr=40)
    sd = ax.cross(V((0, 0, 1))).normalized(); up_ = sd.cross(ax).normalized()
    m.ctube([bc + ax * 0.4 + sd * 0.29, bc + ax * 0.5 + sd * 0.27 + up_ * 0.2, bc + ax * 0.52 + up_ * 0.33, bc + ax * 0.5 - sd * 0.27 + up_ * 0.2, bc + ax * 0.4 - sd * 0.29], 0.014, STLD, 'bucket', n=5, sub=3, mat='paint_worn')
    m.cone(bc + ax * 0.52 + up_ * 0.325 - sd * 0.08, bc + ax * 0.52 + up_ * 0.325 + sd * 0.08, 0.026, 0.026, RED2, 'bucket', n=7, mat='paint_worn')
    for sg in (-1, 1):
        p = bc - ax * 0.02 + sd * 0.13 * sg + up_ * 0.1; m.cone(p, p - ax * 0.06, 0.02, 0.02, STLD, 'bucket', n=5, mat='paint_worn'); nm = 'cast' + ('L' if sg > 0 else 'R'); m.bone(nm, p - ax * 0.1, 'bucket')
        m.lathe([(0, -0.02), (0.05, -0.02), (0.056, 0.0), (0.05, 0.02), (0, 0.02)], C('#2c2a30'), nm, base=p - ax * 0.1, axis=sd, n=10, mat='paint_worn', thr=40); m.lathe([(0.02, -0.026), (0.02, 0.026), (0, 0.027)], STL, nm, base=p - ax * 0.1, axis=sd, n=6, mat='paint_worn', thr=40)
    # ---- WET FLOOR
    h0 = AR[-1][2]; m.bone('sign', h0 + V((0, -0.045, 0.0)), 'handR'); so = h0 + V((0, -0.045, 0.0))
    for sg in (-1, 1):
        R_ = Euler((rad(sg * 9), 0, 0)).to_matrix(); F = Fr(so, R_.to_4x4())
        m.fin([F.p(x, 0, z) for x, z in ((-0.13, 0.05), (0.13, 0.05), (0.15, 0.02), (0.2, -0.62), (0.13, -0.66), (0.1, -0.6), (-0.1, -0.6), (-0.13, -0.66), (-0.2, -0.62), (-0.15, 0.02))][::-1], 0.022, SGN, 'sign', mat='paint_worn')
        ys = 0.016 * sg
        if sg < 0 or True:
            tri = [(0, -0.07), (-0.13, -0.31), (0.13, -0.31)]; m.fin([F.p(x, ys, z) for x, z in tri], 0.012, C('#c4201c'), 'sign', mat='paint_worn'); m.fin([F.p(x * 0.7, ys * 1.35, -0.225 + (z + 0.23) * 0.7) for x, z in tri], 0.012, CREAM, 'sign', mat='paint_worn')
            K = C('#1a1820'); m.fin([F.p(x, ys * 1.75, z) for x, z in ((-0.014, -0.17), (0.014, -0.17), (0.009, -0.245), (-0.009, -0.245))], 0.01, K, 'sign', mat='paint_worn'); m.ball(F.p(0, ys * 1.8, -0.267), 0.013, K, 'sign', mat='paint_worn', sub=1)
            # the little man, falling, with bones
            for a, b_, w in (((-0.05, -0.4), (0.03, -0.46), 0.022), ((0.03, -0.46), (0.11, -0.42), 0.018), ((0.03, -0.46), (0.1, -0.52), 0.018), ((-0.03, -0.41), (0.03, -0.37), 0.014), ((-0.03, -0.42), (-0.1, -0.5), 0.014)):
                m.cone(F.p(a[0], ys, a[1]), F.p(b_[0], ys, b_[1]), w * 0.8, w * 0.6, K, 'sign', n=4, mat='paint_worn')
            m.ball(F.p(-0.09, ys, -0.375), 0.03, K, 'sign', mat='paint_worn', sub=1)
    # ---- in the body: a sponge, a bone, bubbles
    m.bone('float', (0, 0, 0.5), 'mid'); m.plank((0.07, -0.175, 0.5), (0.13, 0.05, 0.085), C('#ffe25c'), 'float', rot=(20, 30, 20), bevel=0.012, mat='cloth'); m.ctube([(-0.1, -0.175, 0.62), (-0.03, -0.195, 0.72)], [0.018, 0.018], light(BONE, 0.5), 'float', n=5, mat='cloth')
    for p in ((-0.115, -0.175, 0.62), (-0.09, -0.175, 0.605), (-0.04, -0.195, 0.735), (-0.015, -0.195, 0.72)):
        m.ball(p, 0.024, light(BONE, 0.5), 'float', mat='cloth', sub=1)
    for x, y, z, r_ in ((0.12, -0.19, 0.74, 0.02), (-0.11, -0.18, 0.4, 0.036), (0.05, -0.24, 0.33, 0.016), (0.3, -0.26, 0.1, 0.034), (-0.2, -0.32, 0.1, 0.026), (0.41, 0.12, 0.31, 0.03)):
        m.ball((x, y, z), r_, light(PL, 0.3), 'float' if z > 0.32 else 'body', mat='gloss', sub=2)

    # ---- moves
    m.spring('wig', (0, 0.05, 1.05), f=2.2, damp=0.3, limit=30, gain=0.8)
    sway = lambda t, k=1.0: {'mid': P(rot=(3 * sn(t * 2, 0.1) * k, 5 * sn(t) * k, 0)), 'chest': P(rot=(-3 * sn(t * 2) * k, -4 * sn(t, 0.12) * k, 4 * sn(t) * k)), 'float': P(loc=(0.02 * sn(t), 0, 0.03 * sn(t, 0.3)), rot=(10 * sn(t), 14 * sn(t, 0.2), 20 * sn(t, 0.4)))}
    m.clip('idle', 2.8, lambda t: merge(sway(t), {'body': P(s=(1 + 0.025 * sn(t * 2), 1 + 0.025 * sn(t * 2), 1 - 0.03 * sn(t * 2))), 'head': P(rot=(3 * sn(t * 2, 0.2), 8 * sn(t, 0.2), 10 * sn(t, 0.1))), 'jaw': P(s=(1, 1, 1 + 0.12 * sn(t * 2, 0.2) + 0.3 * bump(t, 0.5, 0.62, 0.8))),
        'armL': P(rot=(4 * sn(t * 2), 6 * sn(t, 0.1), 0)), 'foreL': P(rot=(-8 * sn(t * 2, 0.2), 0, 0)), 'handL': P(rot=(16 * sn(t * 2, 0.35), 0, 10 * sn(t))), 'armR': P(rot=(3 * sn(t * 2, 0.4), 0, 0)), 'sign': P(rot=(-4 * sn(t * 2, 0.5), 4 * sn(t, 0.2), 0)), 'lids': P(loc=(0, 0, 0.02 * bump(t, 0.5, 0.62, 0.8)))}), True)

    def move(t):            # surges: the puddle runs ahead, the rest catches up, the bucket clatters behind
        a = sn(t); g_ = math.cos(math.tau * t)
        return merge(sway(t, 0.6), {'body': P(loc=(0, -0.05 * a, 0), s=(1 - 0.05 * a, 1 + 0.12 * a, 1 - 0.05 * a)), 'mid': P(rot=(14 + 8 * g_, 0, 0)), 'chest': P(rot=(4 + 6 * sn(t, 0.1), 0, 0)), 'head': P(rot=(-10 - 6 * sn(t, 0.2), 0, 6 * sn(t))), 'jaw': P(s=(1, 1, 1.15 + 0.2 * a)),
            'armL': P(rot=(-26 + 14 * a, 0, 0)), 'foreL': P(rot=(-12 * a, 0, 0)), 'handL': P(rot=(20 * sn(t, 0.3), 0, 0)), 'armR': P(rot=(-20 - 6 * a, 0, 0)), 'sign': P(rot=(6 + 9 * sn(t, 0.2), 0, 0)),
            'bucket': P(loc=(0.012 * sn(t * 2), -0.08 * sn(t, -0.12), 0.012 * abs(sn(t * 2))), rot=(0, 5 * sn(t * 2), 4 * a)), 'castL': P(rot=(-360 * t, 0, 0)), 'castR': P(rot=(-360 * t, 0, 0))})
    m.clip('move', 0.7, move, True)

    def attack(t):          # up goes the sign, both eyes on you, and down flat
        p = seq(t, [(0, {}), (0.3, {'body': T(0, 0.08, 0, 0, 0, 0, (0.92, 0.92, 1.08)), 'mid': R(-12, 0, 10), 'chest': R(-14, 0, 22), 'head': R(-8, 0, -26), 'jaw': P(s=(1.15, 1, 1.9)), 'lids': T(0, 0, 0.04), 'armR': R(-128, 20, 0), 'foreR': R(-24, 0, 0), 'sign': R(-40, 0, 0), 'armL': R(-30, -10, 0)}, 'o'),
                    (0.44, {'body': T(0, -0.16, 0, 0, 0, 0, (1.12, 1.12, 0.86)), 'mid': R(20, 0, -8), 'chest': R(24, 0, -20), 'head': R(-26, 0, 22), 'jaw': P(s=(1.1, 1, 0.7)), 'armR': R(-20, 0, 8), 'foreR': R(6, 0, 0), 'sign': R(-62, 0, 0), 'armL': R(20, 0, 0), 'bucket': T(0, -0.05, 0.03, -6, 0, 0)}, 'I'),
                    (0.6, {'body': T(0, -0.12, 0, 0, 0, 0, (1.04, 1.04, 0.96)), 'mid': R(14, 0, -6), 'chest': R(16, 0, -14), 'head': R(-16, 0, 14), 'jaw': P(s=(1, 1, 1.5)), 'armR': R(-24, 0, 6), 'sign': R(-46, 0, 0)}, 'o'), (1, {})])
        return p
    m.clip('attack', 0.66, attack, False)
    m.clip('hit', 0.36, lambda t: seq(t, [(0, {}), (0.22, {'body': T(0, 0.06, 0, 0, 0, 0, (1.08, 1.08, 0.9)), 'mid': R(-16, 8, 0), 'chest': R(-16, 0, -14), 'head': R(-18, -20, 0), 'jaw': P(s=(0.8, 1, 1.7)), 'lids': T(0, 0, 0.05), 'armL': R(-40, -20, 0), 'handL': R(-50, 0, 0), 'armR': R(-26, 16, 0), 'sign': R(40, 0, 0), 'bucket': T(0, 0.05, 0.02, 8, 0, 0)}, 'o'), (1, {})]), False)

    def death(t):           # stretches, says something about liability, and goes down its own drain, sign and all
        up = bump(t, 0.0, 0.18, 0.36); a_ = seg(t, 0.24, 0.56); w = math.sin((t - 0.56) * 28) * max(0, 1 - t) * (0.4 if t > 0.56 else 0); q = 1 + 0.3 * a_ + 0.05 * w
        p = {'body': P(s=(q * (1 - 0.15 * up), q * (1 - 0.15 * up), max(0.09, 1 + 0.22 * up - 0.91 * a_ + 0.03 * w))), 'jaw': P(s=(1, 1, 1 + 1.4 * up)), 'chest': R(-14 * up), 'head': R(-20 * up, 10 * a_, 0), 'armL': R(-60 * up, -20 * up - 20 * a_, 0), 'armR': R(-40 * up, 20 * up, 0),
             'bucket': T(0, 0, 0.03 * bump(t, 0.5, 0.58, 0.68), 0, 14 * math.sin(t * 24) * bump(t, 0.4, 0.55, 0.95), 0), 'castL': R(-900 * a_), 'castR': R(-700 * a_)}
        return p
    m.clip('death', 1.25, death, False)
