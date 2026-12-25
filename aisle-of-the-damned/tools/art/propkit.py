"""Toolkit for the set dressing of Aisle of the Damned (tools/art/props.py): the props atlas, the dungeon kit, the loot.

A prop is a list of pieces (points, faces, a surface material, a palette colour). Hard-surface pieces are modelled in
Sculta (tools/art/sculta/props/*.sculta, read here straight from the GLB it writes); cloth, stone courses, sacks,
fruit, moss and flames are made here. finish() then treats them all alike: smooth normals weighted by area, UVs in
metres along the grain or the course (srf_ surfaces), and the paint: colour that varies from board to board, baked
ambient occlusion with cool shadows, dirt at the foot, light worn edges. write_glb() packs it small (byte normals and
colours, shared vertices), because every prop is downloaded and drawn many times.

Blender space throughout: metres, Z up, the front is -Y, the origin on the ground in the middle of the footprint.
"""
import json, math, os, random, shutil, struct, subprocess, tempfile, zlib
import numpy as np
from mathutils import Vector, Matrix, Euler, noise
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
SCULTA = os.path.join(HERE, 'sculta', 'props')
tau = math.tau

# ---------------------------------------------------------------- palette (sRGB)
PAL = {
    'wood': '#a0703f', 'wood_l': '#c79a62', 'wood_p': '#d9b98a', 'wood_d': '#86603a', 'wood_dd': '#65482f', 'wood_g': '#8d8272', 'wood_r': '#8c4a30', 'char': '#2c2624',
    'red': '#c0392f', 'red_d': '#8e2a26', 'cream': '#f1e4c4', 'blue': '#3f69a8', 'blue_d': '#2c4a7c', 'yellow': '#eab93a', 'green': '#559448', 'green_d': '#3a6c36',
    'teal': '#3f9c94', 'teal_l': '#8ad4c8', 'violet': '#7b5aa8', 'violet_l': '#b79ae0', 'orange': '#e27f2f', 'pink': '#e88a9c', 'ink': '#26222a', 'white': '#f4f1e8',
    'canvas': '#d8c49a', 'canvas_d': '#a98f64', 'burlap': '#c8a870', 'burlap_d': '#a3834e', 'rope': '#c0a068', 'hide': '#b98d5e', 'hide_d': '#8f6742',
    'stone': '#9a958b', 'stone_l': '#b9b3a5', 'stone_d': '#6e6a66', 'stone_w': '#b0a48c', 'stone_c': '#8a8f98', 'sand': '#cbb68a', 'sand_d': '#a48d62',
    'dstone': '#a39da4', 'dstone_l': '#bdb6bb', 'dstone_d': '#77717c', 'grout': '#4e4a54',
    'iron': '#555862', 'iron_l': '#868b96', 'iron_d': '#33343b', 'steel': '#aab1bb', 'brass': '#c99b3f', 'brass_d': '#9a7230', 'copper': '#c07048', 'copper_d': '#8a4c34', 'verdi': '#62a48e', 'gold': '#edbf45', 'rust': '#a4552e', 'rust_d': '#713a26',
    'brick': '#b05f42', 'brick_d': '#8a4632', 'roof': '#bf563a', 'roof_d': '#97422f', 'slate': '#5f6878', 'plaster': '#ecdfc2',
    'moss': '#5a7038', 'moss_l': '#7f9e44', 'leaf': '#5c9a3e', 'leaf_l': '#92c452', 'straw': '#dcbb57', 'straw_d': '#ab8636', 'straw_l': '#f2dc88', 'dirt': '#7a5b3c', 'dirt_d': '#54402c',
    'bone': '#eee3c6', 'bone_d': '#c4b087', 'snow': '#f2f7fc', 'snow_s': '#c6d8ec', 'ice': '#a4d6f0', 'ice_l': '#def4fe', 'ice_d': '#6ba8d0',
    'stalk': '#eadfc4', 'stalk_d': '#c2b08c', 'gill': '#c99a86', 'cap_r': '#c8432f', 'cap_t': '#2f938c', 'cap_p': '#7d57b4', 'pearl': '#efe6e2', 'shell': '#f0b9a8',
    'shadow': '#5a5576', 'shadow_d': '#3c3854', 'shadow_l': '#7a74a0', 'black': '#1a171c', 'asphalt': '#5c5e66', 'rubber': '#35343a', 'cone': '#f0702a',
    'apple': '#d23c2e', 'apple_g': '#9cc043', 'lemon': '#f0cb3e', 'plum': '#7a3f78', 'pump': '#e88a2c', 'cabb': '#8fc05a', 'beet': '#9c2f56', 'bread': '#d59a50', 'bread_d': '#a8682e', 'cheese': '#f2c653', 'cheese_r': '#c0392f', 'fish': '#8fb4c8', 'potato': '#b99058',
}


def srgb(c):
    if isinstance(c, str):
        c = PAL.get(c, c).lstrip('#')
        return tuple(int(c[i:i + 2], 16) / 255 for i in (0, 2, 4))
    return tuple(c)


def mix(a, b, t):
    a, b = srgb(a), srgb(b)
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))


def shade(c, k):
    return tuple(max(0.0, min(1.0, v * k)) for v in srgb(c))


def lin(v):
    v = np.clip(v, 0, 1)
    return np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4)


GLOWS = {'glow_warm': ('#ffc46a', 2.6), 'glow_fire': ('#ff8a2a', 4.0), 'glow_cyan': ('#6af0ff', 3.0), 'glow_green': ('#8dff7a', 2.6), 'glow_violet': ('#c08aff', 2.6),
         'glow_white': ('#f4f8ff', 3.0), 'glow_red': ('#ff4a3a', 3.0), 'glow_ice': ('#a8e4ff', 1.6)}
COURSE = {'srf_stone_block': 0.4, 'srf_brick': 0.15, 'srf_planks': 0.2, 'srf_shingle_wood': 0.3, 'srf_shingle_slate': 0.3, 'srf_tile_clay': 0.4, 'srf_thatch': 0.6}   # height of one row; V = 0 is always a row line
GRAIN = {'srf_timber', 'srf_bark'}                 # U runs along the longest side of the piece
METAL = {'iron', 'brass', 'copper', 'gold', 'rust'}


def wobble(q):
    """A noise vector that is the same in every run (Blender's own noise_vector is seeded anew each time it starts)."""
    return Vector((noise.noise(q + Vector((13.7, 5.1, 9.3))), noise.noise(q + Vector((71.9, 33.4, 2.6))), noise.noise(q + Vector((4.4, 58.2, 47.5)))))


class Piece:
    __slots__ = ('v', 'f', 'mat', 'col', 'o', 'uv')

    def __init__(s, v, f, mat, col, o, uv=None):
        s.v, s.f, s.mat, s.col, s.o, s.uv = v, f, mat, col, o, uv          # uv: one list of (u, v) per face, metres


# ---------------------------------------------------------------- Sculta parts
_lib = None
_bank = {}


def _glb_parts(path):
    b = open(path, 'rb').read()
    n = struct.unpack_from('<I', b, 12)[0]
    j = json.loads(b[20:20 + n]); bin0 = 28 + n
    def acc(i):
        a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]
        dt = {5126: '<f4', 5123: '<u2', 5125: '<u4'}[a['componentType']]; k = {'SCALAR': 1, 'VEC3': 3}[a['type']]
        return np.frombuffer(b, dt, a['count'] * k, bin0 + bv.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, k)
    out = []
    def walk(i, M):
        nd = j['nodes'][i]
        L = Matrix.Identity(4)
        if 'matrix' in nd:
            L = Matrix([nd['matrix'][k::4] for k in range(4)])
        else:
            q = nd.get('rotation', [0, 0, 0, 1])
            from mathutils import Quaternion
            L = Matrix.LocRotScale(Vector(nd.get('translation', (0, 0, 0))), Quaternion((q[3], q[0], q[1], q[2])), Vector(nd.get('scale', (1, 1, 1))))
        M = M @ L
        if 'mesh' in nd:
            for p in j['meshes'][nd['mesh']]['primitives']:
                P = acc(p['attributes']['POSITION']); I = acc(p['indices']).reshape(-1, 3)
                R = np.array(M)
                P = P @ R[:3, :3].T + R[:3, 3]
                P = np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1)               # glTF is Y up
                m = j['materials'][p['material']].get('name', 'env') if 'material' in p else 'env'
                out.append((nd.get('name', '?'), P, I, m))
        for c in nd.get('children', []):
            walk(c, M)
    for r in j['scenes'][j.get('scene', 0)]['nodes']:
        walk(r, Matrix.Identity(4))
    return out


def _islands(P, I):
    """Weld by position, split into connected pieces: [(points, tris)]."""
    key = {}; idx = np.empty(len(P), int); pts = []
    for i, p in enumerate(np.round(P, 4)):
        k = tuple(p); a = key.get(k)
        if a is None:
            a = key[k] = len(pts); pts.append(tuple(P[i]))
        idx[i] = a
    par = list(range(len(pts)))
    def find(a):
        while par[a] != a:
            par[a] = par[par[a]]; a = par[a]
        return a
    tris = [tuple(idx[k] for k in t) for t in I]
    tris = [t for t in tris if len(set(t)) == 3]
    for a, b, c in tris:
        ra, rb, rc = find(a), find(b), find(c); par[rb] = ra; par[find(rc)] = ra
    groups = {}
    for t in tris:
        groups.setdefault(find(t[0]), []).append(t)
    out = []
    for g in groups.values():
        m = {}; vs = []
        fs = []
        for t in g:
            for a in t:
                if a not in m:
                    m[a] = len(vs); vs.append(pts[a])
            fs.append(tuple(m[a] for a in t))
        out.append((vs, fs))
    return out


def sculta_bank():
    """Every part of every .sculta file: '<prop>__<part>' -> [Piece]. A file sees the macros of _lib.sculta."""
    global _bank
    if _bank:
        return _bank
    lib = open(os.path.join(SCULTA, '_lib.sculta'), encoding='utf8').read()
    exe = shutil.which('sculta')
    tmp = tempfile.mkdtemp(prefix='aotd_sculta_')
    for fn in sorted(os.listdir(SCULTA)):
        if not fn.endswith('.sculta') or fn.startswith('_'):
            continue
        src, glb = os.path.join(tmp, fn), os.path.join(tmp, fn[:-7] + '.glb')
        open(src, 'w', encoding='utf8').write(lib + '\n' + open(os.path.join(SCULTA, fn), encoding='utf8').read())
        r = subprocess.run([exe, 'eval', '--scene', '--out', glb, src], capture_output=True, text=True, shell=False)
        if r.returncode or not os.path.exists(glb):
            n = lib.count('\n') + 1
            raise RuntimeError(f'sculta {fn} (its line = reported line - {n}): {(r.stdout + r.stderr)[-900:]}')
        for name, P, I, mat in _glb_parts(glb):
            import re
            mat = re.sub(r'\.\d{3}$', '', mat)
            b = mat.split(':')
            col = b[1] if len(b) > 1 and b[1] else 'stone'
            o = set(b[2].split('.')) if len(b) > 2 else set()
            for vs, fs in _islands(P, I):
                _bank.setdefault(name, []).append(Piece(vs, fs, b[0], col, o))
    shutil.rmtree(tmp, ignore_errors=True)
    return _bank


# ---------------------------------------------------------------- the builder
class Prop:
    def __init__(s, name, seed=1):
        s.name = name
        s.rnd = random.Random(zlib.crc32(name.encode()) + seed)
        s.p = []
        s.stack = [Matrix.Identity(4)]
        s.dirt, s.dirt_h, s.dirt_c = 0.55, 0.55, 'dirt_d'            # how the foot of the prop is soiled
        s.ao_d, s.ao_k, s.ground = 0.9, 0.85, True
        s.fold = {}                                                   # material -> material (fewer draw calls)
        s.jit = 0.09
        s.near = False                                                # players stand next to it: rounder still

    def round(s, seg, r):
        """Enough sides for a round thing of radius r (metres) to look round where it stands; four sides stay four."""
        if seg <= 4: return seg
        r = max(1e-3, r * abs(s.stack[-1].determinant()) ** (1 / 3)); e = 0.008 if s.near else 0.016
        return max(seg, min(28, math.ceil(math.pi / math.acos(max(-0.5, 1 - e / r)))))

    # ---- placement
    def at(s, loc=(0, 0, 0), rz=0.0, scale=1.0, rot=None):
        m = Matrix.Translation(loc)
        if rz:
            m = m @ Matrix.Rotation(math.radians(rz), 4, 'Z')
        if rot:
            m = m @ Euler([math.radians(a) for a in rot]).to_matrix().to_4x4()
        if scale != 1.0:
            m = m @ Matrix.Diagonal((*(scale if isinstance(scale, (tuple, list)) else (scale,) * 3), 1))
        class C:
            def __enter__(c): s.stack.append(s.stack[-1] @ m)
            def __exit__(c, *e): s.stack.pop()
        return C()

    def add(s, v, f, mat, col, o=(), uv=None):
        p = Piece([tuple(q) for q in v], [tuple(q) for q in f], mat, col, set(o.split('.')) if isinstance(o, str) else set(o), uv)
        s._uv(p)
        M = s.stack[-1]; k = abs(M.determinant()) ** (1 / 3)
        if p.uv and abs(k - 1) > 1e-3 and not uv: p.uv = [[(a * k, b * k) for a, b in q] for q in p.uv]
        p.v = [tuple(M @ Vector(q)) for q in p.v]
        if M.determinant() < 0:
            p.f = [q[::-1] for q in p.f]
            if p.uv:
                p.uv = [q[::-1] for q in p.uv]
        s.p.append(p)
        return p

    def sc(s, prefix, mats=None, cols=None, only=None, skip=()):
        """Sculta parts called <prefix>__*. cols: {palette key: other colour} recolours, mats: the same for surfaces."""
        bank = sculta_bank(); hit = False
        for name, pcs in bank.items():
            if not name.startswith(prefix + '__'):
                continue
            part = name[len(prefix) + 2:]
            if (only and part not in only) or part in skip:
                continue
            hit = True
            for q in pcs:
                c = (cols or {}).get(q.col, q.col); m = (mats or {}).get(q.mat, q.mat)
                s.add(q.v, q.f, m, c, q.o)
        if not hit:
            raise KeyError('no sculta parts ' + prefix)

    # ---- UVs in metres, made while a piece is still in its own frame
    def _uv(s, p):
        if p.uv or not p.mat.startswith('srf_'):
            return
        V = [Vector(q) for q in p.v]
        ou, ov = s.rnd.random() * 4, s.rnd.random() * 4
        if p.mat in COURSE: ov = 0.0
        mode = 'cyl' if 'cyl' in p.o else 'grain' if p.mat in GRAIN and 'wall' not in p.o else 'wall'
        ax = None
        if mode == 'grain':
            A = np.array(p.v); C = A - A.mean(0)
            w, e = np.linalg.eigh(C.T @ C); ax = Vector(e[:, 2]).normalized()
            for k in range(3):                                      # a board that lies along an axis keeps to it exactly
                if abs(ax[k]) > 0.93:
                    ax = Vector([1.0 if i == k else 0.0 for i in range(3)])
        p.uv = []
        for f in p.f:
            n = normal([V[i] for i in f])
            if mode == 'cyl' and abs(n.z) < 0.8:
                a0 = math.atan2(sum(V[i].y for i in f), sum(V[i].x for i in f)); q = []
                for i in f:
                    a = math.atan2(V[i].y, V[i].x)
                    while a - a0 > math.pi: a -= tau
                    while a - a0 < -math.pi: a += tau
                    R = max(0.02, math.hypot(V[i].x, V[i].y))
                    q.append((V[i].z + ou, a * R + ov) if p.mat in GRAIN else (a * R + ou, V[i].z + ov))
                p.uv.append(q); continue
            if mode == 'grain' and abs(n.dot(ax)) < 0.8:
                u = ax - n * ax.dot(n)
            else:
                u = Vector((0, 0, 1)).cross(n) if abs(n.z) < 0.97 else Vector((1, 0, 0))
            u.normalize(); w = n.cross(u)
            p.uv.append([(V[i].dot(u) + ou, V[i].dot(w) + ov) for i in f])
        if p.mat in COURSE and p.uv:                                # the piece starts on a whole course
            lo = min((b for f, q in zip(p.f, p.uv) if abs(normal([V[i] for i in f]).z) < 0.9 for _, b in q), default=0)
            p.uv = [[(a, b - lo) for a, b in q] for q in p.uv]

    # ---- pieces made here
    def beam(s, a, b, w, h=None, mat='srf_timber', col='wood', bev=0.02, up=(0, 0, 1), o='', taper=1.0, bow=0.0):
        """A squared timber from a to b with its four long edges taken off."""
        a, b = Vector(a), Vector(b); d = b - a; L = d.length; d.normalize(); h = h or w
        up = Vector(up)
        if abs(d.dot(up)) > 0.95:
            up = Vector((0, 1, 0))
        x = d.cross(up).normalized(); y = x.cross(d)
        rows = [(0, 1.0)] + ([(0.5, (1 + taper) / 2)] if bow else []) + [(1, taper)]
        v, f = [], []
        for t, k in rows:
            c = a + d * (L * t) + y * (bow * math.sin(math.pi * t))
            hw, hh = w / 2 * k, h / 2 * k; e = min(bev, hw * 0.7, hh * 0.7)
            for px, py in ((-hw + e, -hh), (hw - e, -hh), (hw, -hh + e), (hw, hh - e), (hw - e, hh), (-hw + e, hh), (-hw, hh - e), (-hw, -hh + e)):
                v.append(c + x * px + y * py)
        for r in range(len(rows) - 1):
            for k in range(8):
                i, j = r * 8 + k, r * 8 + (k + 1) % 8
                f.append((i, j, j + 8, i + 8))
        f.append(tuple(range(8))[::-1]); n = (len(rows) - 1) * 8; f.append(tuple(n + k for k in range(8)))
        return s.add(v, _out(v, f), mat, col, o)

    def box(s, size, loc, mat, col, rot=None, bev=0.0, taper=1.0, o='', rz=0.0, edges='all'):
        """A box standing on or around loc (its centre). bev > 0 rounds every edge (44 triangles)."""
        x, y, z = (q / 2 for q in size); t = taper if isinstance(taper, (tuple, list)) else (taper, taper)
        if bev <= 0:
            v = [(-x, -y, -z), (x, -y, -z), (x, y, -z), (-x, y, -z), (-x * t[0], -y * t[1], z), (x * t[0], -y * t[1], z), (x * t[0], y * t[1], z), (-x * t[0], y * t[1], z)]
            f = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
        else:
            v, f = bevbox(x, y, z, min(bev, x * 0.8, y * 0.8, z * 0.8), t, edges)
        with s.at(loc, rz=rz, rot=rot):
            return s.add(v, f, mat, col, o)

    def lathe(s, prof, seg, mat, col, loc=(0, 0, 0), rot=None, o='', phase=0.0, sx=1.0, sy=1.0, cols=None, ribs=0.0):
        """Turned shape from (radius, height) pairs, bottom to top; radius 0 closes an end."""
        if not ribs and 'flat' not in o: seg = s.round(seg, max(r for r, _ in prof) * max(sx, sy))
        if seg <= 6 and 'flat' not in o: o = (o + '.' if o else '') + 'round'
        v, f = [], []; rows = []
        for r, z in prof:
            if r <= 1e-6:
                rows.append([len(v)]); v.append((0, 0, z))
            else:
                rows.append(list(range(len(v), len(v) + seg)))
                for k in range(seg):
                    a = tau * (k + phase) / seg; q = r * (1 - ribs * (k % 2))
                    v.append((math.cos(a) * q * sx, math.sin(a) * q * sy, z))
        for a, b in zip(rows, rows[1:]):
            for k in range(seg):
                j = (k + 1) % seg
                if len(a) == 1 and len(b) == 1: continue
                if len(a) == 1: f.append((a[0], b[j], b[k]))
                elif len(b) == 1: f.append((a[k], a[j], b[0]))
                else: f.append((a[k], a[j], b[j], b[k]))
        with s.at(loc, rot=rot):
            return s.add(v, f, mat, col, o)

    def tube(s, pts, r, mat, col, seg=6, o='', caps=True, flat=1.0):
        """A round bar along points; r: one radius or one per point (0 = a point)."""
        P = [Vector(q) for q in pts]; n = len(P); r = list(r) if isinstance(r, (list, tuple)) else [r] * n
        ref = None; v, f, rows = [], [], []
        if 'flat' not in o: seg = s.round(seg, max(r))
        if 4 < seg <= 6 and 'flat' not in o: o = (o + '.' if o else '') + 'round'
        for i in range(n):
            d = (P[min(n - 1, i + 1)] - P[max(0, i - 1)]).normalized()
            if ref is None:
                ref = d.cross(Vector((0, 0, 1)) if abs(d.z) < 0.9 else Vector((0, 1, 0))).normalized()
            ref = (ref - d * ref.dot(d)).normalized(); w = d.cross(ref)
            if r[i] <= 1e-6:
                rows.append([len(v)]); v.append(P[i]); continue
            rows.append(list(range(len(v), len(v) + seg)))
            for k in range(seg):
                a = tau * k / seg
                v.append(P[i] + ref * (math.cos(a) * r[i]) + w * (math.sin(a) * r[i] * flat))
        for a, b in zip(rows, rows[1:]):
            for k in range(seg):
                j = (k + 1) % seg
                if len(a) == 1: f.append((a[0], b[k], b[j]))
                elif len(b) == 1: f.append((a[k], b[0], a[j])[::-1] if False else (a[j], a[k], b[0]))
                else: f.append((a[j], a[k], b[k], b[j]))
        if caps:
            if len(rows[0]) > 1: f.append(tuple(rows[0]))
            if len(rows[-1]) > 1: f.append(tuple(rows[-1][::-1]))
        return s.add(v, _out(v, f, soft=True), mat, col, o)

    def dome(s, r, loc, mat, col, h=None, seg=6, rows=2, sx=1.0, sy=1.0, rot=None, rz=0.0, o='', skirt=0.35, amp=0.0):
        """The part of a ball that shows: a fruit in a heap, a patch of moss, a stone half buried. skirt: how much of the lower half."""
        h = h or r
        if 'flat' not in o: rows = max(rows, 1 if r < 0.035 else 2 if r < 0.3 or not s.near else 3)
        prof = [(r * 0.8, -h * skirt)] if skirt > 0 else []
        for k in range(rows):
            a = math.pi / 2 * k / rows; prof.append((r * math.cos(a), h * math.sin(a)))
        prof.append((0, h))
        with s.at(loc, rz=rz, rot=rot):
            p = s.lathe(prof, seg, mat, col, o=o, phase=s.rnd.random(), sx=sx, sy=sy)
        if amp:
            s._rough(p, amp * r)
        return p

    def blob(s, r, loc, mat, col, scale=(1, 1, 1), sub=1, amp=0.15, flat=None, o='', rot=None, rz=0.0, freq=1.6):
        import bmesh
        if s.near and 'flat' not in o and r > 0.16: sub = max(sub, 2)
        if 'flat' not in o: o = (o + '.' if o else '') + 'round'
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0)
        off = Vector((s.rnd.random() * 99, s.rnd.random() * 99, s.rnd.random() * 99)); v = []
        for q in bm.verts:
            d = q.co.normalized(); k = 1 + noise.noise(d * freq + off) * amp * 2
            c = [d[i] * k * r * scale[i] for i in range(3)]
            if flat is not None: c[2] = max(c[2], flat)
            v.append(tuple(c))
        f = [tuple(q.index for q in g.verts) for g in bm.faces]; bm.free()
        if flat is not None:
            f = [g for g in f if any(v[i][2] > flat + 1e-5 for i in g)]
        with s.at(loc, rz=rz, rot=rot):
            return s.add(v, f, mat, col, o)

    def _rough(s, p, amp, freq=2.2):
        off = Vector((s.rnd.random() * 99, s.rnd.random() * 99, 0))
        p.v = [tuple(Vector(q) + wobble(Vector(q) * freq + off) * amp) for q in p.v]
        return p

    def rough(s, amp, start=0, freq=2.2, keep_floor=True):
        """Knock every piece added since index start a little out of true (a whole piece shares its own noise)."""
        for p in s.p[start:]:
            z = [q[2] for q in p.v]; s._rough(p, amp, freq)
            if keep_floor: p.v = [(q[0], q[1], z[i] if z[i] < 0.005 else q[2]) for i, q in enumerate(p.v)]

    def stone(s, w, d, h, loc, mat='srf_stone_smooth', col='stone', bev=0.03, rot=None, rz=0.0, rough=0.018, o='', taper=1.0, vary=0.1):
        """One dressed or field stone: a bevelled box knocked about, its corners never quite square."""
        i = len(s.p); c = shade(col, 1 + s.rnd.uniform(-vary, vary)) if vary else col
        if vary:
            c = mix(c, s.rnd.choice(('#c2a884', '#8894a4', '#a08c78')), s.rnd.uniform(0, 0.16))
        s.box((w, d, h), loc, mat, c, rot=rot, rz=rz, bev=bev, taper=taper, o=o)
        if rough: s._rough(s.p[i], rough, 3.1)
        return s.p[i]

    def face_stones(s, w, h, y, course=0.4, brick=0.7, z0=0.0, depth=0.07, mat='srf_stone_smooth', cols=('stone',), chip=0.0, face='-y', bev=0.03, x0=None, gap=0.02, keep=None, rough=0.012):
        """Courses of stones set in a wall face (five sides each: nothing is drawn where it meets the wall)."""
        x0 = -w / 2 if x0 is None else x0; rz = {'-y': 0, '+x': 90, '+y': 180, '-x': 270}[face]
        n = max(1, round(h / course)); ch = h / n
        with s.at(rz=rz):
            for r in range(n):
                x = x0; first = r % 2
                while x < x0 + w - 1e-4:
                    bw = brick * s.rnd.uniform(0.78, 1.25) * (0.55 if first else 1); first = 0
                    if x0 + w - (x + bw) < brick * 0.42: bw = x0 + w - x
                    if s.rnd.random() >= chip and (keep is None or keep(x + bw / 2, z0 + ch * (r + 0.5))):
                        s.tile5(bw - gap, ch - gap, depth * s.rnd.uniform(0.7, 1.35), (x + bw / 2, y, z0 + ch * (r + 0.5)), mat, s.rnd.choice(cols), bev, rough)
                    x += bw

    def tile5(s, w, h, d, loc, mat, col, bev=0.03, rough=0.012, vary=0.11):
        """A stone standing out of a wall: its face and bevels and sides toward -Y, no back. 18 triangles."""
        x, z = w / 2, h / 2; b = min(bev, x * 0.6, z * 0.6)
        j = lambda: s.rnd.uniform(-rough, rough)
        inn = [(-x + b + j(), -d + j() * 0.6, -z + b + j()), (x - b + j(), -d + j() * 0.6, -z + b + j()), (x - b + j(), -d + j() * 0.6, z - b + j()), (-x + b + j(), -d + j() * 0.6, z - b + j())]
        mid = [(-x, -d + b, -z), (x, -d + b, -z), (x, -d + b, z), (-x, -d + b, z)]; bak = [(-x, 0, -z), (x, 0, -z), (x, 0, z), (-x, 0, z)]
        f = [(0, 1, 2, 3)]
        for k in range(4):
            q = (k + 1) % 4; f += [(4 + k, 4 + q, q, k), (8 + k, 8 + q, 4 + q, 4 + k)]
        c = shade(col, 1 + s.rnd.uniform(-vary, vary)); c = mix(c, s.rnd.choice(('#c2a884', '#8894a4', '#a08c78')), s.rnd.uniform(0, 0.16))
        with s.at(loc):
            return s.add(inn + mid + bak, f, mat, c)

    def sheet(s, grid, mat, col, thick=0.02, o='', cols=None, under=0.62):
        """Cloth or board from a grid of points [row][col]: both sides are drawn, the underside darker."""
        R, C = len(grid), len(grid[0]); v = [Vector(q) for r in grid for q in r]
        f = [(r * C + c, r * C + c + 1, (r + 1) * C + c + 1, (r + 1) * C + c) for r in range(R - 1) for c in range(C - 1)]
        N = [Vector((0, 0, 0)) for _ in v]
        for q in f:
            n = normal([v[i] for i in q])
            for i in q: N[i] += n
        w = [v[i] - (N[i].normalized() if N[i].length > 0 else Vector((0, 0, 1))) * thick for i in range(len(v))]
        ol = 'cloth.' + (o if isinstance(o, str) else '.'.join(o))
        if cols:                                                     # a colour per column of the grid: stripes with crisp edges
            for c in range(C - 1):
                q = [(r * C + c, r * C + c + 1, (r + 1) * C + c + 1, (r + 1) * C + c) for r in range(R - 1)]
                s.add(*_sub(v, q), mat, cols[c % len(cols)], ol); s.add(*_sub(w, [g[::-1] for g in q]), mat, shade(cols[c % len(cols)], under), ol)
        else:
            s.add(v, f, mat, col, ol); s.add(w, [g[::-1] for g in f], mat, shade(col, under), ol)

    def flame(s, loc, h=0.6, r=0.2, n=4, core='glow_warm', mat='glow_fire'):
        """Licking tongues round a brighter heart: flat-sided, bent, drawn out to a point."""
        x, y, z = loc
        def tongue(a, q, H, w, m, c, tw):
            pts, rad = [], []
            for t, k, o in ((0, 0.55, 0.6), (0.22, 1.0, 1.0), (0.5, 0.72, 0.85), (0.78, 0.34, 0.45), (1.0, 0, 0.75)):
                b = a + tw * t; pts.append((x + math.cos(b) * q * o, y + math.sin(b) * q * o, z + H * t)); rad.append(w * k)
            s.tube(pts, rad, m, c, seg=5, caps=False)
        for k in range(n): tongue(tau * k / n + s.rnd.uniform(-0.3, 0.3), r * 0.62, h * s.rnd.uniform(0.55, 0.85), r * 0.42, mat, '#ff9a3a', s.rnd.uniform(0.5, 1.4))
        tongue(0.7, r * 0.12, h, r * 0.6, core, '#ffd890', 1.0)

    def sack(s, loc, h=0.62, r=0.3, col='burlap', rz=0.0, lean=0.0, tag=None, open_top=None, seg=8, lying=False):
        """A full sack: slumped at the foot, cinched at the neck with a flared mouth, or open and heaped."""
        rot = (0, 84, 0) if lying else (0, lean, 0)
        with s.at(loc, rz=rz, rot=rot):
            i = len(s.p); mat = 'srf_canvas'
            if open_top:
                s.lathe([(r * 0.86, 0), (r * 1.1, h * 0.16), (r * 1.04, h * 0.5), (r * 0.92, h * 0.76), (r * 1.06, h * 0.84), (r * 0.96, h * 0.9), (r * 0.78, h * 0.8)], seg, mat, col, o='cyl', sy=0.88)
                s.dome(r * 0.82, (0, 0, h * 0.78), 'env', open_top, h=r * 0.34, seg=seg, rows=2, sy=0.88, skirt=0)
                for k in range(5):
                    a, q = s.rnd.uniform(0, tau), r * s.rnd.uniform(0.1, 0.5)
                    s.dome(r * 0.2, (math.cos(a) * q, math.sin(a) * q * 0.88, h * 0.78 + r * 0.3), 'env', shade(open_top, s.rnd.uniform(0.85, 1.2)), seg=5, rows=1, skirt=0.2)
            else:
                s.lathe([(r * 0.84, 0), (r * 1.12, h * 0.15), (r * 1.08, h * 0.42), (r * 0.8, h * 0.68), (r * 0.27, h * 0.83), (r * 0.5, h * 0.97), (0, h * 0.9)], seg, mat, col, o='cyl', sy=0.86)
                s.lathe([(r * 0.33, h * 0.8), (r * 0.36, h * 0.835), (r * 0.31, h * 0.87)], 6, mat, 'wood_d', sy=0.95)
            for p in s.p[i:i + 1]: s._rough(p, r * 0.09, 3.0)
            if tag:
                s.tag((r * 0.35, -r * 0.98, h * 0.46), rx=-6, rz=14, col=tag, k=1.0)

    def tag(s, loc, rz=0.0, rx=0.0, col='white', bar='red', k=1.0, mat='env'):
        """The price tag: a card with its corners cut and a red stripe. Every trader in this land uses the same ones."""
        w, h = 0.11 * k, 0.085 * k
        with s.at(loc, rz=rz, rot=(rx, 0, 0)):
            s.add([(-w, 0, -h), (w, 0, -h), (w, 0, h * 0.5), (w * 0.6, 0, h), (-w * 0.6, 0, h), (-w, 0, h * 0.5), (-w, 0.012, -h), (w, 0.012, -h), (w, 0.012, h * 0.5), (w * 0.6, 0.012, h), (-w * 0.6, 0.012, h), (-w, 0.012, h * 0.5)],
                  [(0, 1, 2, 3, 4, 5), (11, 10, 9, 8, 7, 6)], mat, col, 'tag')
            s.add([(-w * 0.78, -0.006, -h * 0.62), (w * 0.78, -0.006, -h * 0.62), (w * 0.78, -0.006, h * 0.12), (-w * 0.78, -0.006, h * 0.12)], [(0, 1, 2, 3)], mat, bar, 'tag')

    def rope(s, pts, r=0.02, col='rope', seg=4, mat='env'):
        return s.tube(pts, r, mat, col, seg=seg, caps=False)

    def tuft(s, loc, n=4, h=0.3, col='leaf', spread=0.12):
        for _ in range(n):
            a = s.rnd.uniform(0, tau); H = h * s.rnd.uniform(0.7, 1.15); x, y = loc[0] + math.cos(a) * spread * s.rnd.random(), loc[1] + math.sin(a) * spread * s.rnd.random()
            dx, dy, L, z = math.cos(a), math.sin(a), H * s.rnd.uniform(0.2, 0.5), loc[2]; px, py = -dy * 0.035, dx * 0.035
            v = [(x - px, y - py, z), (x + px, y + py, z), (x + dx * L * 0.4 + px * 0.7, y + dy * L * 0.4 + py * 0.7, z + H * 0.6), (x + dx * L * 0.4 - px * 0.7, y + dy * L * 0.4 - py * 0.7, z + H * 0.6), (x + dx * L, y + dy * L, z + H)]
            s.add(v, [(0, 1, 2, 3), (3, 2, 4)], 'env_ds', col, 'blade')

    def moss(s, loc, r=0.3, h=0.07, sx=1.3, sy=1.0, rot=None, rz=0.0, col='moss', n=3):
        """A few cushions of different sizes run together, never one round spot."""
        x, y, z = loc
        for k in range(n + 2):
            a = s.rnd.uniform(0, tau); q = 0 if k == 0 else r * s.rnd.uniform(0.5, 1.0); g = r * (0.5 if k == 0 else s.rnd.uniform(0.2, 0.42))
            s.dome(g, (x + math.cos(a) * q * sx, y + math.sin(a) * q * sy, z), 'srfw_moss', mix(col, shade(col, 1.35), s.rnd.uniform(0, 0.6)), h=h * (1 if k == 0 else s.rnd.uniform(0.6, 1.1)), seg=5, rows=1, sx=sx, sy=sy, rot=rot, rz=rz, skirt=0.3, amp=0.16)

    def snowcap(s, loc, r, h=0.16, sx=1.0, sy=1.0, seg=9, rz=0.0, rot=None):
        return s.dome(r, loc, 'srfw_snow', 'snow', h=h, seg=seg, rows=3, sx=sx, sy=sy, rz=rz, rot=rot, skirt=0.45, amp=0.07, o='snow')

    def icicle(s, loc, h=0.3, r=0.04, mat='srfw_ice', col='ice_l'):
        x, y, z = loc
        return s.lathe([(0, -h), (r * 0.5, -h * 0.55), (r, 0)], 4, mat, col, loc=loc)

    def roof(s, w, run, rise, loc, rows, mat='srf_tile_clay', col='roof', rz=0.0, thick=0.06, seg=3, over=0.3, wob=0.02, chip=0.0):
        """One slope laid in rows: the eaves at y = 0 climbing toward +y, w wide, centred on x. Each row is a few strips that
        sit a little proud of the next, and carries exactly one course of the tile."""
        L = math.hypot(run, rise); rl = L / rows; ch = COURSE[mat]; k = ch / rl
        with s.at(loc, rz=rz, rot=(math.degrees(math.atan2(rise, run)), 0, 0)):
            for r in range(rows):
                cut = [-w / 2] + sorted(-w / 2 + w * (c + s.rnd.uniform(-0.25, 0.25)) / seg for c in range(1, seg)) + [w / 2]
                for x0, x1 in zip(cut, cut[1:]):
                    if s.rnd.random() < chip: continue
                    t = thick * s.rnd.uniform(0.85, 1.35); y0 = r * rl - (s.rnd.uniform(0, wob) if r else 0); y1 = min(L, (r + 1 + over) * rl)
                    v = [(x0, y0, t), (x1, y0, t), (x1, y1, 0.008), (x0, y1, 0.008), (x0, y0, -0.01), (x1, y0, -0.01)]; U = lambda q: (q[0] * k, (r + (q[1] - y0) / rl) * ch); g = [(0, 1, 2, 3), (4, 5, 1, 0), (3, 4, 0), (5, 2, 1)]
                    s.add(v, g, mat, shade(col, s.rnd.uniform(0.9, 1.1)), 'wall', uv=[[U(v[i]) if j != 1 else (v[i][0] * k, r * ch + (0.05 if v[i][2] > 0 else 0)) for i in q] for j, q in enumerate(g)])

    def cone_roof(s, prof, seg, loc=(0, 0, 0), mat='srf_tile_clay', col='roof', thick=0.07, phase=0.0, sx=1.0, sy=1.0):
        """Rings of roofing round a cone or a dome: prof is (radius, height) at each course line, eaves first."""
        ch = COURSE[mat]
        with s.at(loc):
            for r, ((r0, z0), (r1, z1)) in enumerate(zip(prof, prof[1:])):
                L = math.hypot(r0 - r1, z1 - z0); k = ch / max(L, 1e-4); du = max(1, round(tau * (r0 + r1) / 2 * k / 2.0)) * 2.0 / seg
                for c in range(seg):
                    a0, a1 = tau * (c + phase) / seg, tau * (c + 1 + phase) / seg; t = thick * s.rnd.uniform(0.9, 1.3)
                    P = lambda a, q, z: (math.cos(a) * q * sx, math.sin(a) * q * sy, z)
                    v = [P(a0, r0 + t, z0), P(a1, r0 + t, z0), P(a1, r1, z1 + 0.01), P(a0, r1, z1 + 0.01), P(a0, r0 - 0.04, z0 - 0.05), P(a1, r0 - 0.04, z0 - 0.05)]
                    g = [(0, 1, 2, 3), (4, 5, 1, 0)] if r1 > 1e-4 else [(0, 1, 2), (4, 5, 1, 0)]; u0, u1 = c * du, (c + 1) * du; w = [(u0, r * ch), (u1, r * ch), (u1, (r + 1) * ch), (u0, (r + 1) * ch), (u0, r * ch), (u1, r * ch)]
                    s.add(v, g, mat, shade(col, s.rnd.uniform(0.92, 1.08)), 'wall', uv=[[w[i] for i in q] for q in g])

    def ring_stones(s, r, z0, h, courses, n, mat='srf_stone_smooth', cols=('stone',), depth=0.08, bev=0.03, r1=None, gap=0.02, chip=0.0, rough=0.012, sweep=tau, start=0.0):
        """Courses of dressed stone round a drum (r at the bottom, r1 at the top)."""
        r1 = r if r1 is None else r1; ch = h / courses
        for c in range(courses):
            q = r + (r1 - r) * (c + 0.5) / courses; w = sweep * q / n
            for k in range(n):
                if s.rnd.random() < chip: continue
                a = start + sweep * (k + 0.5 * (c % 2) + 0.5) / n
                with s.at(rz=math.degrees(a)): s.tile5(w - gap, ch - gap, depth * s.rnd.uniform(0.8, 1.25), (0, -q * math.cos(math.pi / n * sweep / tau), z0 + ch * (c + 0.5)), mat, s.rnd.choice(cols), bev, rough)

    def ashlar(s, w, h, y, z0=0.0, col='stone', face='-y', proud=0.3, cols=None, depth=0.05, x0=None, course=0.4, chip=0.0, bev=0.035, mat='srf_stone_block'):
        """A wall face: the painted courses of the tile, and every so often a real stone standing out of them on the same lines."""
        cols = cols or (col,); x0 = -w / 2 if x0 is None else x0
        with s.at(rz={'-y': 0, '+x': 90, '+y': 180, '-x': 270}[face]):
            s.add([(x0, y, z0), (x0 + w, y, z0), (x0 + w, y, z0 + h), (x0, y, z0 + h)], [(0, 1, 2, 3)], mat, shade(col, 1.14), 'wall')
            for r in range(int(h / course + 1e-6)):
                x = x0 + s.rnd.uniform(0, 0.3)
                while x < x0 + w - 0.3:
                    q = min(s.rnd.uniform(0.42, 0.85), x0 + w - x)
                    if s.rnd.random() < proud: s.tile5(q - 0.02, course - 0.02, depth * s.rnd.uniform(0.8, 1.3), (x + q / 2, y, z0 + (r + 0.5) * course), 'srf_stone_smooth', shade(mix(s.rnd.choice(cols), col, 0.4), 0.9), bev, 0.012)
                    x += q

    def shift(s, start, M):
        for p in s.p[start:]: p.v = [tuple(M @ Vector(q)) for q in p.v]


def normal(q):
    n = Vector((0, 0, 0))
    for i in range(len(q)):
        a, b = q[i], q[(i + 1) % len(q)]
        n += Vector(((a.y - b.y) * (a.z + b.z), (a.z - b.z) * (a.x + b.x), (a.x - b.x) * (a.y + b.y)))
    return n.normalized() if n.length > 1e-12 else Vector((0, 0, 1))


def _sub(v, f):
    m = {}; out = []
    g = []
    for q in f:
        r = []
        for i in q:
            if i not in m: m[i] = len(out); out.append(v[i])
            r.append(m[i])
        g.append(tuple(r))
    return out, g


def _out(v, f, soft=False):
    """Turn a closed convex-ish piece the right way out (signed volume)."""
    V = [Vector(q) for q in v]; vol = 0.0
    for q in f:
        for k in range(1, len(q) - 1):
            vol += V[q[0]].dot(V[q[k]].cross(V[q[k + 1]]))
    if abs(vol) < 1e-9 and soft: return f
    return f if vol > 0 else [tuple(q[::-1]) for q in f]


def bevbox(x, y, z, b, t=(1, 1), edges='all'):
    v, f, ix = [], [], {}
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                kx, ky = (t if sz > 0 else (1, 1))
                X, Y, Z = x * kx, y * ky, z
                for ax, q in enumerate(((X, Y - b, Z - b), (X - b, Y, Z - b), (X - b, Y - b, Z))):
                    ix[(sx, sy, sz, ax)] = len(v); v.append((sx * q[0], sy * q[1], sz * q[2]))
    I = lambda a, s: ix[(s[0], s[1], s[2], a)]
    for ax in range(3):
        o = [k for k in range(3) if k != ax]
        for sg in (-1, 1):
            q = []
            for c in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                s = [0, 0, 0]; s[ax] = sg; s[o[0]], s[o[1]] = c; q.append(I(ax, s))
            f.append(tuple(q))
        a, bb = o
        for sa in (-1, 1):
            for sb in (-1, 1):
                s0, s1 = [0, 0, 0], [0, 0, 0]; s0[ax], s1[ax] = -1, 1; s0[a] = s1[a] = sa; s0[bb] = s1[bb] = sb
                f.append((I(a, s0), I(a, s1), I(bb, s1), I(bb, s0)))
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                f.append((I(0, (sx, sy, sz)), I(1, (sx, sy, sz)), I(2, (sx, sy, sz))))
    V = [Vector(q) for q in v]; g = []
    for q in f:
        c = sum((V[i] for i in q), Vector()) / len(q)
        g.append(q if normal([V[i] for i in q]).dot(c) > 0 else q[::-1])
    return v, g


# ---------------------------------------------------------------- finishing: normals, paint, UVs -> primitives
_DIRS = None


def _dirs(n=22):
    global _DIRS
    if _DIRS is None:
        _DIRS = []
        for i in range(n):
            u = (i + 0.5) / n; a = i * 2.399963; r = math.sqrt(u); _DIRS.append(Vector((r * math.cos(a), r * math.sin(a), math.sqrt(1 - u))))
    return _DIRS


def finish(s, sharp=58.0):
    """-> {material: dict(pos, nor, col, uv, idx)} with shared vertices."""
    pcs = s.p
    allv, allf = [], []
    for p in pcs:
        if p.mat.startswith('glow_') or p.mat == 'water': continue
        o = len(allv); allv += p.v; allf += [tuple(o + i for i in f) for f in p.f]
    if s.ground:
        o = len(allv); allv += [(-30, -30, -0.004), (30, -30, -0.004), (30, 30, -0.004), (-30, 30, -0.004)]; allf.append((o, o + 1, o + 2, o + 3))
    bvh = BVHTree.FromPolygons(allv, allf) if allf else None
    cosS = math.cos(math.radians(sharp)); prims = {}
    H = max((q[2] for p in pcs for q in p.v), default=1)
    for p in pcs:
        glow = p.mat.startswith('glow_') or p.mat == 'water'; V = [Vector(q) for q in p.v]; plain = 'tag' in p.o
        fn = [normal([V[i] for i in f]) for f in p.f]
        fa = []
        for f in p.f:
            a = Vector((0, 0, 0))
            for k in range(1, len(f) - 1): a += (V[f[k]] - V[f[0]]).cross(V[f[k + 1]] - V[f[0]])
            fa.append(a.length / 2)
        at = {}
        for fi, f in enumerate(p.f):
            for i in f: at.setdefault(i, []).append(fi)
        cs = math.cos(math.radians(22)) if 'flat' in p.o else math.cos(math.radians(80)) if 'round' in p.o else cosS
        # which faces are worn edges: thin ones that lie between bigger faces turned another way
        big = max(fa) if fa else 0; worn = [False] * len(p.f)
        ext = max((max(q[k] for q in p.v) - min(q[k] for q in p.v)) for k in range(3)) if p.v else 0
        if not glow and not plain and 'nowear' not in p.o and 'cloth' not in p.o and 'blade' not in p.o and ext > 0.16:
            for fi, f in enumerate(p.f):
                L = max((V[a] - V[b]).length for a in f for b in f); w = 2 * fa[fi] / max(L, 1e-6) if len(f) == 3 else fa[fi] / max(L, 1e-6)
                if w < 0.05 and fa[fi] < big * 0.45 and any(0.3 < fn[g].dot(fn[fi]) < 0.94 and fa[g] > fa[fi] * 1.6 for i in f for g in at[i]): worn[fi] = True
        met = any(k in p.mat for k in METAL); base = np.array(srgb(p.col))
        j = 1 + s.rnd.uniform(-1, 1) * (0.0 if glow or plain else s.jit); hue = s.rnd.uniform(-0.035, 0.035) if not (glow or plain) else 0
        base = base * j * np.array((1 + hue, 1, 1 - hue)); cache = {}
        mat = s.fold.get(p.mat, p.mat); P = prims.setdefault(mat, dict(key={}, pos=[], nor=[], col=[], uv=[], idx=[], has=mat.startswith('srf_')))
        def ao(i, n):
            k = (i, round(n.x, 1), round(n.y, 1), round(n.z, 1))
            if k in cache: return cache[k]
            t = n.orthogonal().normalized(); b = n.cross(t); org = V[i] + n * 0.012; hit = 0.0; inside = 0
            for d in _dirs():
                w = t * d.x + b * d.y + n * d.z
                loc, hn, _, dist = bvh.ray_cast(org, w, s.ao_d)
                if loc is not None:
                    if hn.dot(w) > 0: inside += 1
                    else: hit += 1 - (dist / s.ao_d) * 0.75
            r = None if inside > 11 else 1 - hit / len(_dirs())
            cache[k] = r; return r
        for fi, f in enumerate(p.f):
            cor = []
            for c, i in enumerate(f):
                n = Vector((0, 0, 0))
                for g in at[i]:
                    if fn[g].dot(fn[fi]) >= cs: n += fn[g] * fa[g]
                n = n.normalized() if n.length > 1e-12 else fn[fi]
                if 'cloth' in p.o and False: n = fn[fi]
                if glow: col = base
                else:
                    a = ao(i, n); cor_a = a
                    q = V[i]; col = base.copy()
                    k1 = noise.noise(q * 1.9 + Vector((3.1, 7.7, 1.3))); k2 = noise.noise(q * 4.3 + Vector((9.2, 0.4, 5.5)))
                    if not plain:
                        col = col * (1 + 0.10 * k1 + 0.05 * k2) * np.array((1 + 0.05 * k1, 1.0, 1 - 0.06 * k1))
                        col = col * (1 + 0.07 * n.z) * np.array((1 + 0.025 * n.z, 1, 1 - 0.03 * n.z))
                    if worn[fi]:
                        col = np.minimum(1, col * (1.5 if met else 1.24) + (0.07 if met else 0.035))
                    if 'blade' in p.o:
                        col = col * (0.62 + 0.6 * min(1, max(0, c - 1) / 2))
                    if s.dirt and 'nodirt' not in p.o and q.z < s.dirt_h:
                        t = (1 - max(0, q.z) / s.dirt_h) ** 1.4 * s.dirt * (0.8 + 0.5 * k2)
                        col = col + (np.array(srgb(s.dirt_c)) - col) * min(0.8, max(0, t))
                    cor.append((i, n, col, a)); continue
                cor.append((i, n, col, 1.0))
            good = [q[3] for q in cor if q[3] is not None]; fill = sum(good) / len(good) if good else 0.75
            ids = []
            for c, (i, n, col, a) in enumerate(cor):
                if not glow:
                    a = fill if a is None else a; a = 1 - (1 - a) * s.ao_k * (0.5 if plain else 0.3 if 'wall' in p.o else 1)
                    sh = np.array((0.40, 0.38, 0.52)); col = col * (sh + (1 - sh) * a ** 1.15)
                    if 'snow' in p.o: col = np.clip(col, 0, 1) * 0.86 + np.array((0.62, 0.76, 0.96)) * 0.14
                L = np.round(lin(np.asarray(col, float)) * 255).astype(int)
                nn = tuple(int(round(max(-1, min(1, x)) * 127)) for x in (n.x, n.z, -n.y)); pp = (round(V[i].x, 4), round(V[i].z, 4), round(-V[i].y, 4))
                uv = p.uv[fi][c] if P['has'] and p.uv else (0.0, 0.0)
                k = (pp, nn, tuple(L), round(uv[0], 3), round(uv[1], 3))
                e = P['key'].get(k)
                if e is None:
                    e = P['key'][k] = len(P['pos']); P['pos'].append(pp); P['nor'].append(nn); P['col'].append(tuple(int(x) for x in L)); P['uv'].append((uv[0], 1 - uv[1]))
                ids.append(e)
            for k in range(1, len(ids) - 1):
                t = (ids[0], ids[k], ids[k + 1])
                if len(set(t)) == 3: P['idx'] += t
    return {m: P for m, P in prims.items() if P['idx']}


def tris(prims):
    return sum(len(p['idx']) // 3 for p in prims.values())


# ---------------------------------------------------------------- GLB
def write_glb(path, items, first=()):
    """items: [(node name, prims)]. first: materials to put first in a node (the dungeon loader once drew only that one)."""
    J = dict(asset=dict(version='2.0', generator='aisle-of-the-damned propkit'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], materials=[], accessors=[], bufferViews=[],
             extensionsUsed=['KHR_mesh_quantization', 'KHR_materials_emissive_strength'], extensionsRequired=['KHR_mesh_quantization'])
    mats = {}; views = {}                             # one buffer view per kind of number, shared by every prop: less to describe, and it packs better
    def acc(arr, ct, ty, n, stride=None, norm=False, mm=False):
        key = (ct, ty); v = views.setdefault(key, (len(views), bytearray(), stride, 34962 if ty != 'SCALAR' else 34963))
        a = dict(bufferView=v[0], componentType=ct, count=n, type=ty)
        if v[1]: a['byteOffset'] = len(v[1])
        v[1].extend(arr.tobytes())
        if norm: a['normalized'] = True
        if mm: a['min'] = [float(x) for x in arr.min(0)]; a['max'] = [float(x) for x in arr.max(0)]
        J['accessors'].append(a); return len(J['accessors']) - 1
    def material(n):
        if n in mats: return mats[n]
        m = dict(name=n, pbrMetallicRoughness=dict(baseColorFactor=[1, 1, 1, 1], metallicFactor=0, roughnessFactor=0.86))
        if n.startswith('glow_'):
            c, k = GLOWS[n]; c = [float(x) for x in lin(np.array(srgb(c)))]
            m['pbrMetallicRoughness'].update(baseColorFactor=[*c, 1], roughnessFactor=0.6); m['emissiveFactor'] = c; m['extensions'] = dict(KHR_materials_emissive_strength=dict(emissiveStrength=k))
        elif n == 'water': m['pbrMetallicRoughness'].update(baseColorFactor=[0.1, 0.32, 0.42, 1], roughnessFactor=0.15)
        elif any(k in n for k in ('iron', 'brass', 'copper', 'gold')): m['pbrMetallicRoughness'].update(metallicFactor=0.35, roughnessFactor=0.5)
        if n == 'env_ds': m['doubleSided'] = True
        mats[n] = len(J['materials']); J['materials'].append(m); return mats[n]
    for name, prims in items:
        ps = []
        for mn in sorted(prims, key=lambda q: (q not in first, q.startswith('glow_'), -len(prims[q]['idx']))):
            p = prims[mn]; n = len(p['pos'])
            at = dict(POSITION=acc(np.array(p['pos'], '<f4'), 5126, 'VEC3', n, mm=True),
                      NORMAL=acc(np.concatenate([np.array(p['nor'], 'i1'), np.zeros((n, 1), 'i1')], 1), 5120, 'VEC3', n, 4, True),
                      COLOR_0=acc(np.concatenate([np.array(p['col'], 'u1'), np.full((n, 1), 255, 'u1')], 1), 5121, 'VEC4', n, norm=True))
            if p['has']: at['TEXCOORD_0'] = acc(np.array(p['uv'], '<f4'), 5126, 'VEC2', n)
            big = n > 65535; ix = acc(np.array(p['idx'], '<u4' if big else '<u2'), 5125 if big else 5123, 'SCALAR', len(p['idx']))
            ps.append(dict(attributes=at, indices=ix, material=material(mn)))
        J['meshes'].append(dict(name=name, primitives=ps)); J['nodes'].append(dict(name=name, mesh=len(J['meshes']) - 1)); J['scenes'][0]['nodes'].append(len(J['nodes']) - 1)
    buf = bytearray()
    for i, b, stride, target in views.values():
        J['bufferViews'].append(dict(buffer=0, byteOffset=len(buf), byteLength=len(b), target=target, **({'byteStride': stride} if stride else {}))); buf.extend(b)
        while len(buf) % 4: buf.append(0)
    J['buffers'] = [dict(byteLength=len(buf))]
    js = json.dumps(J, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    with open(path, 'wb') as fo:
        fo.write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(buf))); fo.write(struct.pack('<I4s', len(js), b'JSON')); fo.write(js); fo.write(struct.pack('<I4s', len(buf), b'BIN\0')); fo.write(buf)
    return os.path.getsize(path)


def tidy(prims, near=False):
    """The same picture in fewer bytes: numbers on a 1/2048 m grid, corners that look alike shared, and triangles that are sealed
    inside other pieces left out (nothing outside can see them, and the piece round them throws the same shadow)."""
    G = 2048.0; snap = lambda v: tuple(round(x * G) / G for x in v)
    solid = {m: P for m, P in prims.items() if not m.startswith('glow_') and m != 'water'}
    vs, fs = [], []
    for P in solid.values():
        o = len(vs); vs += [Vector(q) for q in P['pos']]; fs += [tuple(o + i for i in P['idx'][k:k + 3]) for k in range(0, len(P['idx']), 3)]
    bvh = BVHTree.FromPolygons(vs, fs) if fs else None
    dirs = []
    for k in range(40): z = 1 - 2 * (k + 0.5) / 40; q = math.sqrt(1 - z * z); dirs.append(Vector((math.cos(k * 2.39996) * q, math.sin(k * 2.39996) * q, z)))
    def sealed(p, n):
        """Every way out of here meets the back of a face first."""
        p = p + n * 0.004
        for d in dirs:
            if d.dot(n) < 0.05: continue
            h = bvh.ray_cast(p, d)
            if h[0] is None or h[1].dot(d) <= 0: return False
        return True
    out = {}
    for m, P in prims.items():
        pos = [Vector(q) for q in P['pos']]; seen = {}; N = dict(pos=[], nor=[], col=[], uv=[], idx=[], has=P['has'])
        srgb8 = lambda c: tuple(255 * (1.055 * (x / 255) ** (1 / 2.4) - 0.055 if x > 0.8 else 12.92 * x / 255) for x in c)
        def corner(i):
            p, n, c, u = snap(P['pos'][i]), P['nor'][i], P['col'][i], tuple(round(x * 1024) / 1024 for x in P['uv'][i]) if P['has'] else (0.0, 0.0)
            sc = srgb8(c); at = seen.setdefault(p, [])
            for j, nj, cj, uj in at:
                if n[0] * nj[0] + n[1] * nj[1] + n[2] * nj[2] > 0.9986 * math.sqrt((n[0] ** 2 + n[1] ** 2 + n[2] ** 2) * (nj[0] ** 2 + nj[1] ** 2 + nj[2] ** 2)) and max(abs(a - b) for a, b in zip(sc, cj)) <= 3.0 and max(abs(a - b) for a, b in zip(u, uj)) <= 0.0021: return j
            j = len(N['pos']); at.append((j, n, sc, u)); N['pos'].append(p); N['nor'].append(tuple(n)); N['col'].append(tuple(c)); N['uv'].append(u); return j
        for k in range(0, len(P['idx']), 3):
            t = P['idx'][k:k + 3]; a, b, c = (pos[i] for i in t)
            if m in solid:
                fn = (b - a).cross(c - a)
                if fn.length < 1e-9: continue
                fn.normalize(); mid = (a + b + c) / 3
                if all(sealed(q, fn) for q in (mid, a.lerp(mid, 0.03), b.lerp(mid, 0.03), c.lerp(mid, 0.03), a.lerp(b, 0.5).lerp(mid, 0.03), b.lerp(c, 0.5).lerp(mid, 0.03), c.lerp(a, 0.5).lerp(mid, 0.03))): continue
            t = tuple(corner(i) for i in t)
            if len(set(t)) == 3: N['idx'] += t
        if N['idx']: out[m] = N
    return out


def from_natkit(m):
    """A prop made with NATURE's kit (natkit.Prop), as primitives."""
    out = {}
    for mn, q in m.prims.items():
        if not q['i']: continue
        out[mn] = dict(pos=[(round(v.x, 4), round(v.z, 4), round(-v.y, 4)) for v in q['p']], nor=[tuple(int(round(max(-1, min(1, x)) * 127)) for x in (n.x, n.z, -n.y)) for n in q['n']],
                       col=[tuple(int(x) for x in np.round(lin(np.asarray(c, float)) * 255)) for c in q['c']], uv=[tuple(u) for u in q['u']], idx=list(q['i']), has=mn.startswith('srf_'))
    return out


def read_glb(path):
    """A file of write_glb's back as [(name, prims)]: props that are not being rebuilt keep the shape they have."""
    b = open(path, 'rb').read(); n = struct.unpack_from('<I', b, 12)[0]; j = json.loads(b[20:20 + n]); o = 28 + n
    def acc(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; dt = np.dtype({5120: 'i1', 5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}[a['componentType']]); k = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4)[a['type']]
        return np.ndarray((a['count'], k), dt, b, o + v.get('byteOffset', 0) + a.get('byteOffset', 0), (v.get('byteStride') or k * dt.itemsize, dt.itemsize))
    out = []
    for i in j['scenes'][0]['nodes']:
        nd = j['nodes'][i]; prims = {}
        for p in j['meshes'][nd['mesh']]['primitives']:
            at = p['attributes']; pos = acc(at['POSITION']); uv = acc(at['TEXCOORD_0']) if 'TEXCOORD_0' in at else np.zeros((len(pos), 2), '<f4')
            prims[j['materials'][p['material']]['name']] = dict(pos=pos.tolist(), nor=acc(at['NORMAL']).tolist(), col=acc(at['COLOR_0'])[:, :3].tolist(), uv=uv.tolist(), idx=acc(p['indices'])[:, 0].tolist(), has='TEXCOORD_0' in at)
        out.append((nd['name'], prims))
    return out
