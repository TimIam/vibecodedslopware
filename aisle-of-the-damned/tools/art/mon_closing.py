"""The packs of the Grand Closing (raid_grand_closing), Vane Consolidated's flagship on its last night (see monsters.py).

  mon_shutter_guard        Closing-Time Guard: a roller shutter that learned to walk, two eyes in the gap at the top
  mon_feral_cart           Feral Cart: a trolley with its basket for jaws, coin-lock chain for a tail
  mon_bargain_fiend        Doorbuster Devotee: queued so long in its pyjamas that its arms grew; carrier bags for wings
  mon_clearance_mannequin  Clearance Mannequin: no face, so somebody stuck a % where it goes. Hits you with its own arm
  mon_shadow_shopper       Shadow Shopper: what is left of a customer when the lights go out, grinning in barcode

All on the second-edition kit (monlib_b.py). Hard parts from tools/art/sculta/closing/*.sculta."""
import json, math, os, random, struct
import numpy as np
import monlib
import bpy, bmesh
from monlib_b import *
from monlib_b import _wm
from monlib import HERE
from mathutils import Vector, Matrix, Euler

rad = math.radians
SC_DIR = os.path.join(HERE, 'sculta', 'closing')
SALE = C('#d9201c'); SALED = C('#8e1216'); STICK = C('#ffe14a'); PAPERW = C('#f4efe2')
_PARTS = {}


def sc(m, name, F, bone, cols, mats='srfw_iron', scale=1.0, only=None, worn=0.034):
    """Parts built by Sculta, placed in frame F. bone, cols, mats: one for all, or {part name prefix: value}."""
    if name not in _PARTS:
        old = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=os.path.join(SC_DIR, name + '.glb')); bpy.context.view_layer.update(); out = []
        new = [o for o in bpy.data.objects if o not in old]
        for ob in sorted((o for o in new if o.type == 'MESH'), key=lambda o: o.name):
            bm = bmesh.new(); bm.from_mesh(ob.data); bm.transform(ob.matrix_world); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
            bmesh.ops.dissolve_limit(bm, angle_limit=rad(1), verts=bm.verts[:], edges=bm.edges[:]); bm.verts.index_update()
            out.append((ob.name.split('.')[0], [v.co.copy() for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces])); bm.free()
        for o in new:
            bpy.data.objects.remove(o)
        _PARTS[name] = out
    look = lambda tab, nm: next((tab[k] for k in sorted(tab, key=len, reverse=True) if nm.startswith(k)), tab.get('')) if isinstance(tab, dict) else tab
    s = scale if isinstance(scale, (tuple, list)) else (scale,) * 3
    for nm, vs, fs in _PARTS[name]:
        if only and not nm.startswith(only):
            continue
        bm = bmesh.new(); bv = [bm.verts.new(v) for v in vs]
        for f in fs:
            bm.faces.new([bv[i] for i in f])
        fk = []
        for f in bm.faces:
            L = max(e.calc_length() for e in f.edges); fk.append(1.3 if f.calc_area() / max(L, 1e-6) < worn else 1.0)
        pc = m._add(bm, look(cols, nm), look(bone, nm), look(mats, nm), None, 40, Matrix.Translation(F.o) @ (F.R @ Matrix.Diagonal(V(s))).to_4x4())
        pc['fk'] = fk


_ST = {'C': 'tbl', 'L': 'lb', 'O': 'tblr', 'S': 'tmbuw', 'E': 'tmbl', 'D': 'TBlR', 'A': 'tmlr', 'N': 'tlr', 'P': 'tmlU', 'I': 'i', 'T': 'ti', 'U': 'blr', 'X': 'xy', '%': 'yab', '-': 'm', '5': 'tmbuw', '0': 'tblr', '7': 'tr', '9': 'tmbur', 'F': 'tml'}


def words(m, F, s, h, col, bone, mat, w=0.2, gap=0.3):
    """Block letters h high, centred in F, facing its -y: two triangles a stroke."""
    cw = h * 0.62; x0 = -(len(s) * cw + (len(s) - 1) * cw * gap) / 2; t = h * w
    for ch in s:
        X = lambda a: x0 + a; H = h / 2
        R_ = {'t': (0, H - t, cw, H), 'b': (0, -H, cw, -H + t), 'm': (0, -t / 2, cw, t / 2), 'l': (0, -H, t, H), 'r': (cw - t, -H, cw, H), 'u': (0, 0, t, H), 'w': (cw - t, -H, cw, 0), 'U': (cw - t, 0, cw, H),
              'T': (0, H - t, cw * 0.75, H), 'B': (0, -H, cw * 0.75, -H + t), 'R': (cw - t, -H + t * 0.7, cw, H - t * 0.7), 'i': (cw / 2 - t / 2, -H, cw / 2 + t / 2, H), 'a': (0, H - 1.6 * t, 1.4 * t, H), 'b_': (0, 0, 0, 0)}
        for k in _ST.get(ch, ''):
            if k in 'xy' or (ch == '%' and k == 'b'):
                q = [(0, -H), (t, -H), (cw, H), (cw - t, H)] if k == 'y' else [(0, H), (t, H), (cw, -H), (cw - t, -H)] if k == 'x' else [(cw - 1.4 * t, -H), (cw, -H), (cw, -H + 1.6 * t), (cw - 1.4 * t, -H + 1.6 * t)]
            else:
                a, b_, c, d = R_[k]; q = [(a, b_), (c, b_), (c, d), (a, d)]
            quad(m, [F.p(X(x), 0, z) for x, z in q], F.d(0, -1, 0), col, bone, mat)
        x0 += cw * (1 + gap)


def quad(m, pts, d, col, bone, mat):
    pts = [V(p) for p in pts]
    if (pts[1] - pts[0]).cross(pts[2] - pts[0]).dot(V(d)) < 0:
        pts.reverse()
    m.pieces.append(dict(v=pts, f=[list(range(len(pts)))], col=col, bone=bone, mat=mat, fuse=None, thr=30, tint=m.tint, aok=0.4))


def shell(m, fn, nu, nv, out, col, bone, mat='srfw_iron', vc=None, thr=60):
    """One side of a sheet (its back is never seen): fn(u, v) -> point, out the way it faces."""
    bm = bmesh.new(); G = [[bm.verts.new(V(fn(i / nu, j / nv))) for j in range(nv + 1)] for i in range(nu + 1)]
    for i in range(nu):
        for j in range(nv):
            q = [G[i][j], G[i + 1][j], G[i + 1][j + 1], G[i][j + 1]]; bm.faces.new(q)
    m.late = getattr(m, 'late', []); pc = m._add_open(bm, col, mat, out, thr); pc['bone'] = bone
    if vc:
        pc['vc'] = [vc(i / nu, j / nv) for i in range(nu + 1) for j in range(nv + 1)]
    return pc


def wire(m, pts, r, col, bone, n=4, mat='srfw_iron'):
    """Welded wire through points: n-sided rods, no caps."""
    pts = [V(p) for p in pts]
    for a, b_ in zip(pts, pts[1:]):
        m.cone(a, b_, r, r, col, bone, n=n, mat=mat, cap=False, thr=130)


def dot(m, p, n, r, col, bone, mat='srfw_paper', k=7, up=(0, 0, 1), th=0.008):
    F = frame_zy(n, up); m.fin([V(p) + F @ V((r * math.cos(math.tau * i / k), r * math.sin(math.tau * i / k), th * 0.5)) for i in range(k)], th, col, bone, mat=mat)


def sale(m, p, n, r, bone, up=(0, 0, 1), k=9, col=SALE, ink=PAPERW, mat='srfw_paper'):
    burst(m, V(p), n, r, col, ink, bone, k=k, th=0.012, up=up, mat=mat)


def bands(m, a, b_, r0, r1, n, cols, bone, k=12, mat='srfw_paint_worn', lip=1.0, solid=True):
    """A post in hazard bands from a to b."""
    a, b_ = V(a), V(b_)
    for i in range(n):
        q0, q1 = i / n, (i + 1) / n; ra, rb = r0 + (r1 - r0) * q0, r0 + (r1 - r0) * q1; e = 0.008
        m.lathe([(0, 0)] * solid + [(ra - e, 0), (ra, e), (rb, (b_ - a).length / n - e), (rb - e, (b_ - a).length / n)] + [(0, (b_ - a).length / n)] * solid, cols[i % len(cols)], bone, base=a.lerp(b_, q0), axis=b_ - a, n=k, mat=mat, thr=40)


# ------------------------------------------------------------------ smaller files, honest feet

def _slim(path, tol=dict(translation=0.0006, rotation=0.0012, scale=0.0015)):
    """Shrink the clips of a finished GLB: a key goes when the line between its neighbours says the same, a track that
    never moves keeps one key, rotations are stored as normalised shorts. Three buffer views hold all of it."""
    data = open(path, 'rb').read(); jl = struct.unpack_from('<I', data, 12)[0]; js = json.loads(data[20:20 + jl]); bl_ = struct.unpack_from('<I', data, 20 + jl)[0]; binb = data[28 + jl:28 + jl + bl_]
    used = {s[k] for a in js['animations'] for s in a['samplers'] for k in ('input', 'output')}; NC = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}

    def read(i):
        a = js['accessors'][i]; bv = js['bufferViews'][a['bufferView']]; n = NC[a['type']]; return np.frombuffer(binb, '<f4', a['count'] * n, bv.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, n)
    paint = {p['attributes']['COLOR_0'] for me in js['meshes'] for p in me['primitives'] if 'COLOR_0' in p['attributes']}; out, views, accs, remap = bytearray(), [], [], {}
    for i, a in enumerate(js['accessors']):
        if i in used:
            continue
        bv = dict(js['bufferViews'][a['bufferView']]); o = bv.get('byteOffset', 0)
        while len(out) % 4:
            out.append(0)
        raw = binb[o:o + bv['byteLength']]
        if i in paint and a['componentType'] == 5126:                       # paint in 16 bits: js/models.js keeps a tint at or under 1
            raw = np.round(np.clip(np.frombuffer(raw, '<f4'), 0, 1) * 65535).astype('<u2').tobytes(); a = dict(a, componentType=5123, normalized=True); bv['byteLength'] = len(raw); bv.pop('byteStride', None); a.pop('min', None); a.pop('max', None)
        bv['byteOffset'] = len(out); out += raw; views.append(bv); a = dict(a); a['bufferView'] = len(views) - 1; remap[i] = len(accs); accs.append(a)
    F_, S_, seen = bytearray(), bytearray(), {}; vf, vs = len(views), len(views) + 1

    def put(arr, typ, short=False, mm=False):
        buf, view = (S_, vs) if short else (F_, vf); q = np.clip(np.round(arr * 32767), -32767, 32767).astype('<i2') if short else arr.astype('<f4'); raw = q.tobytes(); key = (view, typ, raw)
        if key not in seen:
            a = dict(bufferView=view, byteOffset=len(buf), componentType=5122 if short else 5126, count=len(arr), type=typ)
            if short:
                a['normalized'] = True
            if mm:
                a['min'] = [float(q.min())]; a['max'] = [float(q.max())]
            buf.extend(raw); seen[key] = len(accs); accs.append(a)
        return seen[key]
    for an in js['animations']:
        for ch in an['channels']:
            s = an['samplers'][ch['sampler']]; t, v = read(s['input'])[:, 0], read(s['output']); pth = ch['target']['path']; e = tol[pth]; n = len(t)
            if np.abs(v - v[0]).max() < e:
                keep = [0]
            else:
                keep = [0]; i = 0
                while i < n - 1:
                    j = i + 1
                    while j + 1 < n:
                        k = ((t[i + 1:j + 1] - t[i]) / (t[j + 1] - t[i]))[:, None]
                        if np.abs(v[i] + (v[j + 1] - v[i]) * k - v[i + 1:j + 1]).max() > e:
                            break
                        j += 1
                    keep.append(j); i = j
            s['_'] = (put(t[keep], 'SCALAR', mm=True), put(v[keep], 'VEC4' if pth == 'rotation' else 'VEC3', short=pth == 'rotation'))
        for s in an['samplers']:
            s['input'], s['output'] = s.pop('_')
    for buf in (F_, S_):
        while len(out) % 4:
            out.append(0)
        views.append(dict(buffer=0, byteOffset=len(out), byteLength=len(buf))); out += buf
    for me in js['meshes']:
        for p in me['primitives']:
            p['attributes'] = {k: remap[i] for k, i in p['attributes'].items()}
            if 'indices' in p:
                p['indices'] = remap[p['indices']]
    for sk in js.get('skins', []):
        if 'inverseBindMatrices' in sk:
            sk['inverseBindMatrices'] = remap[sk['inverseBindMatrices']]
    js['accessors'], js['bufferViews'] = accs, views
    while len(out) % 4:
        out.append(0)
    js['buffers'][0]['byteLength'] = len(out); jb = json.dumps(js, separators=(',', ':')).encode(); jb += b' ' * (-len(jb) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(jb) + len(out)) + struct.pack('<II', len(jb), 0x4E4F534A) + jb + struct.pack('<II', len(out), 0x004E4942) + bytes(out))


_build0 = monlib.build


def _build_slim(m, out_dir=monlib.OUT, keep_scene=False):
    st = _build0(m, out_dir, keep_scene)
    if out_dir and getattr(m, 'slim', False):
        path = os.path.join(out_dir, m.name + '.glb'); _slim(path); st['kb'] = os.path.getsize(path) // 1024
    return st


monlib.build = _build_slim


def stride(m, dur, step, stance, lift, up, ph=dict(L=0.0, R=0.5), heel=8, toe=28, per={}, hand=None):
    """The move clip of something in a hurry: up(t) poses the body, feet run under it with a moment in the air between
    steps, and the hips sink exactly as far as the planted leg needs, so a planted foot goes back as fast as it says.
    per = {'R': dict(...)} overrides one foot; hand(t) -> offset of the right hand (bones armR, foreR, handR) or None."""
    def one(s_, t):
        k = dict(step=step, lift=lift, stance=stance, heel=heel, toe=toe); k.update(per.get(s_, {})); return feet_at(t + ph[s_], **k), ((t + ph[s_]) % 1.0) < k['stance']

    def fn(t):
        p = up(t); f = {s_: one(s_, t) for s_ in 'LR'}
        for _ in range(6):
            need = 0.0
            for s_ in 'LR':
                g, down = f[s_]; hip, kn, an = (m.bones[x + s_][0] for x in ('leg', 'shin', 'foot')); L = ((kn - hip).length + (an - kn).length) * 0.985
                M = _wm(m, p, m.bones['leg' + s_][1]); h = M @ (hip - m.bones['body'][0]); d = h - (an + Vector(g[0:3]))
                if down and d.length > L:
                    need = max(need, (d.length - L) * d.length / max(0.2, d.z))
            if need < 1e-4:
                break
            b_ = list(p.get('body') or P()); b_[2] -= need; p['body'] = b_
        for s_ in 'LR':
            p['@' + s_] = f[s_][0]
        q = legs(m, p)
        if hand:
            q['@R'] = hand(t); q = legs(m, q, sides=('R',), up='arm', lo='fore', ft='hand')
        return q
    m.clip('move', dur, fn, True)
    for s_ in 'LR':                                                        # what the ankle really does while its foot is down
        k = dict(stance=stance); k.update(per.get(s_, {})); a, b_ = 0.12 * k['stance'], 0.62 * k['stance']; ys = [_wm(m, fn((x - ph[s_]) % 1.0), 'foot' + s_).translation.y for x in (a, b_)]
        print('STRIDE %s foot%s %.2f m/s of travel while planted' % (m.name, s_, (ys[1] - ys[0]) / ((b_ - a) * dur)))


# ------------------------------------------------------------------ moulded shells, and things stuck on them

def raw(m, v, f, col, bone, mat, vc=None, thr=50, w=None, aok=0.5):
    pc = dict(v=[V(p) for p in v], f=f, col=col, bone=bone, mat=mat, fuse=None, thr=thr, tint=m.tint, aok=aok)
    if vc:
        pc['vc'] = vc
    if w:
        pc['w'] = w
    m.pieces.append(pc); return pc


class Loft:
    """A shell pulled through oval sections: (height, half width, half depth in front, half depth behind, forward shift).
    at(u, v): u = 0 front, 0.25 the model's left, 0.5 the back; v = 0..1 up the sections. Everything laid on it follows it."""

    def __init__(self, base, axis, secs, front=(0, -1, 0), e=1.0, s=1.0, bump=None):
        self.o = V(base); self.Z = V(axis).normalized(); f = V(front); self.Y = (f - self.Z * f.dot(self.Z)).normalized(); self.X = self.Y.cross(self.Z) * -1; self.S = [tuple(x * s for x in (q + (q[2],) if len(q) == 3 else q)) for q in secs]
        self.S = [q + (0.0,) if len(q) == 4 else q for q in self.S]; self.e = e; self.bump = bump
        if self.X.dot(V((1, 0, 0))) < -0.2:
            self.X = -self.X

    def sec(self, v):
        n = len(self.S) - 1; x = max(0.0, min(n - 1e-6, v * n)); i = int(x); t = x - i; g = lambda k: self.S[max(0, min(n, k))]
        return [0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3) for a, b, c, d in zip(g(i - 1), g(i), g(i + 1), g(i + 2))]

    def at(self, u, v):
        h, rx, rf, rb, fw = self.sec(v); a = math.tau * u; s, c = math.sin(a), math.cos(a); q = lambda x: math.copysign(abs(x) ** self.e, x); k = self.bump(u, v) if self.bump else 0.0
        p = self.o + self.Z * h + self.X * (max(rx, 0) * q(s)) + self.Y * ((max(rf if c > 0 else rb, 0) + k) * q(c) + fw); return p

    def n(self, u, v):
        e = 0.004; a = self.at(u + e, v) - self.at(u - e, v); b_ = self.at(u, min(1, v + e)) - self.at(u, max(0, v - e)); n = a.cross(b_)
        if n.length < 1e-10:
            return self.Z.copy()
        n.normalize(); o = self.at(u, v) - (self.o + self.Z * self.sec(v)[0] + self.Y * self.sec(v)[4]); return n if n.dot(o) >= 0 else -n

    def map(self, u0, v0, rot=0.0):
        """(x, y) in metres on the surface round (u0, v0) -> point, normal."""
        e = 0.01; lu = max(0.02, (self.at(u0 + e, v0) - self.at(u0 - e, v0)).length / (2 * e)); lv = (self.at(u0, min(1, v0 + e)) - self.at(u0, max(0, v0 - e))).length / (min(1, v0 + e) - max(0, v0 - e)); c, s = math.cos(rad(rot)), math.sin(rad(rot))

        def mp(x, y):
            a, b_ = x * c - y * s, x * s + y * c; u, v = u0 + a / lu, max(0.0, min(1.0, v0 + b_ / lv)); return self.at(u, v), self.n(u, v)
        return mp

    def skin(self, m, nu, nv, col, bone, mat, vc=None, ends=(None, None), lip=0.8, deep=0.03, jag=0.0, void=C('#1a1418'), thr=75):
        """The shell itself. ends: None = open edge turned in to a dark hollow, 'x' = nothing (it closes to a point)."""
        R_ = [[self.at(i / nu, j / nv) for i in range(nu)] for j in range(nv + 1)]; rnd = random.Random(int(abs(self.o.x * 977 + self.o.z * 331) * 10))
        if jag:
            for i in range(nu):
                R_[0][i] += self.Z * (jag * rnd.uniform(-1, 0.7)); R_[0][i] += (R_[0][i] - self.o - self.Z * (R_[0][i] - self.o).dot(self.Z)) * 0.12
        vs = [p for r_ in R_ for p in r_]; fs = []
        for j in range(nv):
            for i in range(nu):
                a, b_ = j * nu + i, j * nu + (i + 1) % nu; fs.append([a, b_, b_ + nu, a + nu])
        c0 = self.at(0.0, 0.5); q = fs[(nv // 2) * nu]
        if (vs[q[1]] - vs[q[0]]).cross(vs[q[3]] - vs[q[0]]).dot(self.n(0.0, 0.5)) < 0:
            fs = [f[::-1] for f in fs]; flip = True
        else:
            flip = False
        raw(m, vs, fs, col, bone, mat, vc=[vc(p, i % nu / nu, i // nu / nv) for i, p in enumerate(vs)] if vc else None, thr=thr, aok=1.0)
        for e, (row, sg) in enumerate(((R_[0], 1), (R_[-1], -1))):
            if ends[e] == 'x':
                continue
            c = sum(row, Vector((0, 0, 0))) / nu; inn = [c + (p - c) * lip + self.Z * sg * 0.002 for p in row]; bot = c + self.Z * sg * deep; v2 = row + inn + [bot]; f2 = []
            for i in range(nu):
                k = (i + 1) % nu; f2 += [[i, k, nu + k, nu + i], [nu + i, nu + k, 2 * nu]]
            if (e == 0) != flip:
                f2 = [f[::-1] for f in f2]
            ed = dark(col, 0.55); raw(m, v2, f2, void, bone, mat, vc=[ed] * nu + [dark(ed, 0.6)] * nu + [void], thr=30, aok=0.3)

    def wrap(self, m, u0, u1, v0, v1, nu, nv, off, col, bone, mat, vc=None, rag=0.0, seed=1, thr=60):
        """A band of something thin on it (cloth, tape). v0, v1 may be functions of u."""
        rnd = random.Random(seed); g = lambda q, u: q(u) if callable(q) else q; vs, uv = [], []; jt = [rnd.random() * rag for _ in range(nu + 1)]
        for j in range(nv + 1):
            for i in range(nu + 1):
                u = u0 + (u1 - u0) * i / nu; a, b_ = g(v0, u) + jt[i], g(v1, u); v = a + (b_ - a) * j / nv; vs.append(self.at(u, v) + self.n(u, v) * off); uv.append((i / nu, j / nv))
        fs = [[j * (nu + 1) + i, j * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i] for j in range(nv) for i in range(nu)]
        k = len(fs) // 2; f = fs[k]; um = u0 + (u1 - u0) * (f[0] % (nu + 1) + 0.5) / nu
        if (vs[f[1]] - vs[f[0]]).cross(vs[f[3]] - vs[f[0]]).dot(self.n(um, 0.5 * (g(v0, um) + g(v1, um)))) < 0:
            fs = [f[::-1] for f in fs]
        raw(m, vs, fs, col, bone, mat, vc=[vc(*x) for x in uv] if vc else None, thr=thr)

    def line(self, m, uvs, w, col, bone, mat, off=0.002, taper=True):
        """A crack or a mould seam along (u, v) points."""
        P_ = [self.at(*q) + self.n(*q) * off for q in uvs]; N_ = [self.n(*q) for q in uvs]; vs, k = [], len(P_)
        for i in range(k):
            t = (P_[min(i + 1, k - 1)] - P_[max(i - 1, 0)]).normalized(); s = t.cross(N_[i]).normalized() * w * 0.5 * (1 - 0.8 * i / (k - 1) if taper else 1); vs += [P_[i] + s, P_[i] - s]
        fs = [[2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1] for i in range(k - 1)]
        for i, f in enumerate(fs):
            if (vs[f[1]] - vs[f[0]]).cross(vs[f[3]] - vs[f[0]]).dot(N_[i]) < 0:
                f.reverse()
        raw(m, vs, fs, col, bone, mat, thr=180)


def poly_on(m, mp, xy, off, col, bone, mat, vc=None):
    """A small flat shape laid on a surface map: a fan from its middle."""
    q = [mp(*p) for p in xy]; c = mp(sum(p[0] for p in xy) / len(xy), sum(p[1] for p in xy) / len(xy)); vs = [c[0] + c[1] * off] + [p + n * off for p, n in q]; k = len(xy); fs = [[0, 1 + i, 1 + (i + 1) % k] for i in range(k)]
    if (vs[1] - vs[0]).cross(vs[2] - vs[0]).dot(c[1]) < 0:
        fs = [f[::-1] for f in fs]
    raw(m, vs, fs, col, bone, mat, vc=vc, thr=180)


def chip(m, mp, x, y, r, bone, mat, seed=1, col=C('#6f7276'), rim=C('#fbf8ee')):
    """Paint knocked off: a bright broken edge round grey fibreglass."""
    rnd = random.Random(seed); A_ = [math.tau * i / 7 + rnd.uniform(-0.25, 0.25) for i in range(7)]; R_ = [r * rnd.uniform(0.6, 1.15) for _ in A_]
    poly_on(m, mp, [(x + q * 1.22 * math.cos(a), y + q * 1.22 * math.sin(a)) for a, q in zip(A_, R_)], 0.0025, rim, bone, mat); poly_on(m, mp, [(x + q * math.cos(a), y + q * math.sin(a)) for a, q in zip(A_, R_)], 0.004, col, bone, mat)


def hole(m, mp, w, h, bone, mat, seed=1, rim=C('#fff9ea'), mid=C('#8d8a84'), rod=None):
    """A piece knocked out of a shell: bright broken edge, the thickness of the wall, and the nothing inside."""
    rnd = random.Random(seed); n = 11; A_ = [math.tau * i / n + rnd.uniform(-0.16, 0.16) for i in range(n)]; R_ = [rnd.uniform(0.66, 1.12) if i % 2 else rnd.uniform(0.92, 1.18) for i in range(n)]
    P_ = lambda k, dx=0.0, dy=0.0: [(w * k * q * math.cos(a) + dx, h * k * q * math.sin(a) + dy) for a, q in zip(A_, R_)]
    poly_on(m, mp, P_(1.17), 0.0035, rim, bone, mat); poly_on(m, mp, P_(1.0), 0.0055, mid, bone, mat, vc=[dark(mid, 0.3)] + [mix(mid, dark(mid, 0.35), 0.5 + 0.5 * math.sin(a)) for a in A_]); poly_on(m, mp, P_(0.86, 0.0, -0.06 * h), 0.0075, INK, bone, mat)
    if rod:
        poly_on(m, mp, [(-0.012, -0.72 * h), (0.012, -0.72 * h), (0.012, 0.6 * h), (-0.012, 0.6 * h)], 0.0095, dark(rod, 0.45), bone, mat)


def glyphs(s, h, w=0.2, gap=0.3):
    """Strokes of block letters as quads (x, y), centred on the origin."""
    cw = h * 0.62; x0 = -(len(s) * cw + (len(s) - 1) * cw * gap) / 2; t = h * w; H = h / 2; out = []
    R_ = {'t': (0, H - t, cw, H), 'b': (0, -H, cw, -H + t), 'm': (0, -t / 2, cw, t / 2), 'l': (0, -H, t, H), 'r': (cw - t, -H, cw, H), 'u': (0, 0, t, H), 'w': (cw - t, -H, cw, 0), 'U': (cw - t, 0, cw, H), 'T': (0, H - t, cw * 0.75, H), 'B': (0, -H, cw * 0.75, -H + t), 'R': (cw - t, -H + t * 0.7, cw, H - t * 0.7), 'i': (cw / 2 - t / 2, -H, cw / 2 + t / 2, H), 'a': (0, H - 1.6 * t, 1.4 * t, H)}
    for ch in s:
        for k in _ST.get(ch, ''):
            if k in 'xy' or (ch == '%' and k == 'b'):
                q = [(0, -H), (t, -H), (cw, H), (cw - t, H)] if k == 'y' else [(0, H), (t, H), (cw, -H), (cw - t, -H)] if k == 'x' else [(cw - 1.4 * t, -H), (cw, -H), (cw, -H + 1.6 * t), (cw - 1.4 * t, -H + 1.6 * t)]
            else:
                a, b_, c, d = R_[k]; q = [(a, b_), (c, b_), (c, d), (a, d)]
            out.append([(x + x0, z) for x, z in q])
        x0 += cw * (1 + gap)
    return out


def flat(F):
    """A surface map for a flat face: frame F, facing its -y, x across, z up."""
    return lambda x, y: (F.p(x, 0, y), F.d(0, -1, 0))


def sticker(m, mp, r, bone, col=SALE, ink=PAPERW, edge=PAPERW, k=9, text=None, peel=None, mat='srfw_paint_worn', off=0.007, eyes=False, rot=0.0, lift=0.5, eo=0.45):
    """A big starburst that lies on whatever is under it: white paper edge, a fat % (or words), one corner coming away."""
    pd = V((math.cos(rad(peel)), math.sin(rad(peel)))) if peel is not None else None; n = 2 * k; c, s = math.cos(rad(rot)), math.sin(rad(rot))

    def at(x, y, o):
        up = 0.0; x, y = x * c - y * s, x * s + y * c
        if pd is not None:
            q = (x * pd[0] + y * pd[1]) / r - 0.42
            if q > 0:
                up = lift * r * q ** 1.5; x -= pd[0] * up * 0.35; y -= pd[1] * up * 0.35
        p, nn = mp(x, y); return p + nn * (o + up), nn, up
    B = lambda i: 1.0 if i % 2 else 0.8
    ring = lambda q, o, f=1.0: [at(q * r * (B(i) if f == 1.0 else f) * math.cos(math.tau * i / n), q * r * (B(i) if f == 1.0 else f) * math.sin(math.tau * i / n), o) for i in range(n)]
    c0 = at(0, 0, off); mid, rim = ring(0.55, off, 0.9), ring(0.88, off); w0, w1 = ring(0.88, off - 0.0015), ring(1.04, off - 0.0025)

    def add(vs, fs, col_, back=False):
        P_ = [v[0] for v in vs]; f0 = fs[0]
        if (P_[f0[1]] - P_[f0[0]]).cross(P_[f0[2]] - P_[f0[0]]).dot(vs[f0[0]][1]) < 0:
            fs = [f[::-1] for f in fs]
        raw(m, P_, fs, col_, bone, mat, thr=180, vc=[tuple(x * (1.0 - 0.16 * min(1, v[2] / (0.1 * r + 1e-6))) for x in col_) for v in vs])
        if back and pd is not None:
            fb = [f[::-1] for f in fs if any(vs[i][2] > 1e-4 for i in f)]
            if fb:
                raw(m, P_, fb, C('#c9bfa4'), bone, mat, thr=180)
    add([c0] + mid + rim, [[0, 1 + i, 1 + (i + 1) % n] for i in range(n)] + [[1 + i, 1 + n + i, 1 + n + (i + 1) % n, 1 + (i + 1) % n] for i in range(n)], col, True); add(w0 + w1, [[i, n + i, n + (i + 1) % n, (i + 1) % n] for i in range(n)], edge, True)
    m2 = lambda x, y: at(x, y, off + 0.003)[:2]
    if text:
        for q in glyphs(text, r * (0.62 if len(text) < 4 else 0.5), w=0.24, gap=0.22):
            poly_on(m, m2, q, 0.0, ink, bone, mat)
    else:
        for a in (128, -52):
            x, y = eo * r * math.cos(rad(a)), eo * r * math.sin(rad(a)); R2 = r * (0.27 if eyes else 0.2); poly_on(m, m2, [(x + R2 * math.cos(math.tau * i / 10), y + R2 * math.sin(math.tau * i / 10)) for i in range(10)], 0.0, ink, bone, mat)
            if eyes:
                p, nn = at(x, y, off + 0.003)[:2]; lit_lathe(m, [(R2 * 0.88, 0.0, C('#3a0c02')), (R2 * 0.8, R2 * 0.16, C('#c4460a')), (R2 * 0.6, R2 * 0.3, C('#ffab1c')), (R2 * 0.32, R2 * 0.4, C('#ffe27a')), (0, R2 * 0.44, C('#fffbe0'))], p, nn, bone, n=18)
        L = [(-0.4 + 0.8 * i / 3, -0.58 + 1.16 * i / 3) for i in range(4)]
        for (x0, y0), (x1, y1) in zip(L, L[1:]):
            poly_on(m, m2, [((x0 - 0.075) * r, y0 * r), ((x0 + 0.075) * r, y0 * r), ((x1 + 0.075) * r, y1 * r), ((x1 - 0.075) * r, y1 * r)], 0.0, ink, bone, mat)


def _lerpk(v, ks):
    """Smooth way through evenly spaced numbers."""
    n = len(ks) - 1; x = max(0.0, min(n - 1e-6, v * n)); i = int(x); t = x - i; g = lambda k: ks[max(0, min(n, k))]; a, b, c, d = g(i - 1), g(i), g(i + 1), g(i + 2)
    return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)


# ------------------------------------------------------------------ light with form in it

LIT = 'glowv'; monlib.GLOW_PEAK.setdefault(LIT, 1.5); monlib.GLOW_BASE.setdefault(LIT, 1.0); ONE = (1.0, 1.0, 1.0); INK = C('#07050b')      # glowv: the paint is the light (js/mon-glow.js)


def lit(m, vs, fs, vc, bone, w=None, out=None):
    """A piece that shines by its paint. out: a way all its faces should look."""
    vs = [V(p) for p in vs]
    if out is not None:
        if sum((vs[f[1]] - vs[f[0]]).cross(vs[f[2]] - vs[f[0]]).dot(V(out)) for f in fs) < 0:
            fs = [f[::-1] for f in fs]
    raw(m, vs, fs, ONE, bone, LIT, vc=vc, thr=180, w=w); m.pieces[-1]['tint'] = 0.0; return m.pieces[-1]


def lit_lathe(m, prof, base, axis, bone, n=14, w=None, scale=(1, 1, 1)):
    """prof = [(radius, height, light), ...]: a lathe whose rings each have their own light."""
    F = frame_zy(V(axis).normalized(), (0, 0, 1) if abs(V(axis).normalized().z) < 0.95 else (0, 1, 0)); vs, vc, fs = [], [], []
    for r_, h, c in prof:
        for i in range(n):
            a = math.tau * i / n; vs.append(V(base) + F @ V((r_ * math.cos(a) * scale[0], r_ * math.sin(a) * scale[1], h))); vc.append(c)
    for j in range(len(prof) - 1):
        for i in range(n):
            k = (i + 1) % n; q = [j * n + i, j * n + k, (j + 1) * n + k, (j + 1) * n + i]
            if prof[j + 1][0] < 1e-6:
                q = [q[0], q[1], (j + 1) * n]
            fs.append(q)
    f = fs[0]; o = V(base) + F @ V((0, 0, (prof[0][1] + prof[1][1]) / 2)); d = vs[f[0]] - o
    if (vs[f[1]] - vs[f[0]]).cross(vs[f[2]] - vs[f[0]]).dot(d if d.length > 1e-6 else V(axis)) < 0:
        fs = [f[::-1] for f in fs]
    return lit(m, vs, fs, vc, bone, w)


def shine_eye(m, c, d, R_, bone, hue, pup=None, look=None, pa=24, slit=1.0, n=22, a1=98, veins=0, sq=(1.0, 1.0), seed=1, hi=True, shade=0.45):
    """A round eye that is a lamp: hue = (rim, body, core). The pupil is a cap of a slightly bigger ball about the same
    middle, so a bone at that middle rolls it without it ever leaving the eye or sinking in."""
    c = V(c); rim, body, core = hue; d = V(d).normalized(); F = frame_zy(d, (0, 0, 1)); q = min(pa, 23); A_ = (0, q * 0.9, q * 1.5, q * 2.05, 62, 0.4 * 62 + 0.6 * a1, a1); dk = dark(rim, 0.25)
    H = (core, core, mix(body, core, 0.35), body, mix(rim, body, 0.35), rim, dk)

    def ball(F, rr, ang, a, sx=1.0, sy=1.0):
        s_ = math.sin(rad(ang)); return c + F @ (V((s_ * math.cos(a) * sx, s_ * math.sin(a) * sy, math.cos(rad(ang)))).normalized() * rr)
    vs, vc = [ball(F, R_, 0, 0)], [core]
    for ang, h in zip(A_[1:], H[1:]):
        for i in range(n):
            a = math.tau * i / n; p = ball(F, R_, ang, a, *sq); vs.append(p); up = (F @ V((math.cos(a), math.sin(a), 0))).z * math.sin(rad(ang)); vc.append(tuple(x * (1 - shade * max(0, up)) for x in h))
    fs = [[0, 1 + i, 1 + (i + 1) % n] for i in range(n)] + [[1 + j * n + i, 1 + (j + 1) * n + i, 1 + (j + 1) * n + (i + 1) % n, 1 + j * n + (i + 1) % n] for j in range(len(A_) - 2) for i in range(n)]
    lit(m, vs, fs, vc, bone); rnd = random.Random(seed)
    P_ = m.pieces[-1]; f = P_['f'][0]
    if (P_['v'][f[1]] - P_['v'][f[0]]).cross(P_['v'][f[2]] - P_['v'][f[0]]).dot(d) < 0:
        P_['f'] = [f[::-1] for f in P_['f']]
    for i in range(veins):                                                 # red threads from the rim
        a = math.tau * (i + rnd.uniform(-0.3, 0.3)) / veins; pts = [(86, a), (68, a + rnd.uniform(-0.16, 0.16)), (52 + rnd.uniform(-4, 6), a + rnd.uniform(-0.2, 0.2))]; q = []
        for (g, b_), w_ in zip(pts, (0.055, 0.035, 0.0)):
            q += [ball(F, R_ * 1.012, g, b_ - w_, *sq), ball(F, R_ * 1.012, g, b_ + w_, *sq)]
        lit(m, q[:5], [[0, 1, 3, 2], [2, 3, 4]], [C('#a01408')] * 5, bone, out=q[2] - c)
    G = frame_zy(V(look).normalized() if look is not None else d, (0, 0, 1)); pb = pup or bone; k = 18
    vs = [ball(G, R_ * 1.05, 0, 0)] + [ball(G, R_ * 1.05, pa * 0.62, math.tau * i / k, slit, 1) for i in range(k)] + [ball(G, R_ * 1.04, pa, math.tau * i / k, slit, 1) for i in range(k)] + [ball(G, R_ * 0.99, pa * 1.1, math.tau * i / k, slit, 1) for i in range(k)]
    fs = [[0, 1 + i, 1 + (i + 1) % k] for i in range(k)] + [[1 + j * k + i, 1 + (j + 1) * k + i, 1 + (j + 1) * k + (i + 1) % k, 1 + j * k + (i + 1) % k] for j in (0, 1) for i in range(k)]; lit(m, vs, fs, [INK] * (1 + 2 * k) + [dark(rim, 0.4)] * k, pb, out=None)
    P_ = m.pieces[-1]; f = P_['f'][0]
    if (P_['v'][f[1]] - P_['v'][f[0]]).cross(P_['v'][f[2]] - P_['v'][f[0]]).dot(G @ V((0, 0, 1))) < 0:
        P_['f'] = [f[::-1] for f in P_['f']]
    if hi:                                                                 # one painted highlight, up and to the side
        q = G @ V((0, 0, 1)); s_ = V((-1, 0, 0)); u_ = V((0, 0, 1)); o = (q + (s_ * 0.55 + u_ * 0.75) * math.sin(rad(pa)) * 0.95).normalized(); a_ = frame_zy(o, (0, 0, 1)); lit(m, [c + o * R_ * 1.075 + a_ @ V((R_ * 0.13 * math.cos(math.tau * i / 9), R_ * 0.13 * math.sin(math.tau * i / 9), 0)) for i in range(9)], [list(range(9))], [(1, 1, 0.96)] * 9, pb, out=o)


def eyelid(m, c, d, R_, col, bone, mat, low=36, tilt=0, edge=None, n=9):
    """A lid that is part of a bigger ball round the same middle, so nothing of the eye can come through it."""
    c = V(c); F = frame_zy(V(d).normalized(), (0, 0, 1)) @ Matrix.Rotation(rad(tilt), 3, 'Z'); rows = ((low + 3, 1.05), (low, 1.13), (low + 9, 1.21), (low + 34, 1.20), (low + 68, 1.16), (low + 104, 1.08)); vs, vc = [], []; edge = edge or dark(col, 0.45)
    for j, (b_, k) in enumerate(rows):
        for i in range(n):
            a = rad(-88 + 176 * i / (n - 1)); b2 = rad(b_ - 16 * (1 - math.cos(a))); vs.append(c + F @ (V((math.sin(a), math.cos(a) * math.sin(b2), math.cos(a) * math.cos(b2))) * R_ * k)); vc.append(edge if j < 2 else light(col, 0.12) if j == 2 else col)
    fs = [[j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i] for j in range(len(rows) - 1) for i in range(n - 1)]; q = fs[3 * (n - 1) + n // 2]
    if (vs[q[1]] - vs[q[0]]).cross(vs[q[2]] - vs[q[0]]).dot(vs[q[0]] - c) < 0:
        fs = [f[::-1] for f in fs]
    raw(m, vs, fs, col, bone, mat, vc=vc, thr=80, aok=0.15)


def drips(m, mp, runs, bone, mat, col, seed=1):
    """Rust that has been running down from (x, y) for years: [(x, y, width, length)] on a flat map."""
    rnd = random.Random(seed)
    for x, y, w, L in runs:
        k = rnd.uniform(-0.3, 0.3); pts = [(-0.5, 0), (0.5, 0), (-0.42, -0.35), (0.36, -0.35), (-0.2 + k * 0.3, -0.75), (0.16 + k * 0.3, -0.75), (k * 0.3, -1.0)]; vs = [mp(x + a * w, y + b_ * L)[0] for a, b_ in pts]; fs = [[0, 1, 3, 2], [2, 3, 5, 4], [4, 5, 6]]
        if (vs[1] - vs[0]).cross(vs[3] - vs[0]).dot(mp(x, y)[1]) < 0:
            fs = [f[::-1] for f in fs]
        raw(m, vs, fs, col, bone, mat, vc=[light(col, 0.15)] * 2 + [col] * 2 + [dark(col, 0.8)] * 3, thr=60)


def glow_clips(m, bone, tab, rest=0.5):
    """How bright the lamp on this bone is through each clip (js/monanim.js HALO reads its size): a number, or fn(t)."""
    for c, (d, fn, loop) in list(m.clips.items()):
        g = tab.get(c, rest)

        def f(t, fn=fn, g=g):
            p = dict(fn(t)); s_ = g(t) if callable(g) else g; p[bone] = P((0, 0, 0), (0, 0, 0), max(0.02, s_)); return p
        m.clips[c] = (d, f, loop)


def flare_up(t, a=0.1, b_=0.3, c=0.5, d=0.8, lo=0.55, hi=1.35):
    return lo + (hi - lo) * seg(t, a, b_) * (1 - seg(t, c, d))


def land(m, targets):
    """The local pose that puts bones where they are told: {bone: ((x, y, z), (rx, ry, rz)[, scale])} in the world.
    The others ride along. A bone that is given a scale should carry nothing that turns."""
    fin, out = {}, {}

    def visit(b_):
        if b_ in fin:
            return fin[b_]
        hd, par = m.bones[b_]
        if par is None:
            fin[b_] = (hd.copy(), Matrix.Identity(3)); return fin[b_]
        pp, pr = visit(par); rest = hd - m.bones[par][0]
        if b_ in targets:
            tg = targets[b_]; wr = Euler([rad(a) for a in tg[1]], 'XYZ').to_matrix(); l = pr.inverted() @ (V(tg[0]) - pp) - rest; e = (pr.inverted() @ wr).to_euler('XYZ'); out[b_] = P((l.x, l.y, l.z), tuple(math.degrees(x) for x in e), tg[2] if len(tg) > 2 else 1); fin[b_] = (V(tg[0]), wr)
        else:
            fin[b_] = (pp + pr @ rest, pr)
        return fin[b_]
    for b_ in m.bones:
        visit(b_)
    return out


# ------------------------------------------------------------------ mon_shutter_guard

@model('mon_shutter_guard', tris=8780, size=2.3)
def mon_shutter_guard(m):
    b(m); m.slim = True
    RED_ = C('#c3282b'); REDD = C('#7d1a22'); STEEL_ = C('#b9c3cf'); STEELD = C('#77818f'); YEL = C('#f7b91c'); BLK = C('#26242c'); NAVY = C('#27335c'); BR = C('#e6ae38'); VOID = C('#100c14'); TR = C('#5c6890'); LEA = C('#7c553a'); LEAL = C('#c59a6c')
    m.alias = {'srfw_paper': 'srfw_paint_worn', 'gloss': 'srfw_skin', 'srfw_leather': 'srfw_skin'}; LT = 'srfw_skin'      # a smooth hide: the leather tile cracks like bark on something this small
    DY = 0.07                                                              # how much deeper the box behind the curtain is than it needs to be
    m.dirt = (C('#4a4038'), 0.4, 0.4); PW = 'srfw_paint_worn'
    r = skeleton(m, H=2.12, hip=0.36, hunch=3, y0=0.03, sh_w=0.70, sh_drop=-0.13, hip_w=0.2, stance=1.3, knee=0.07, neck=0.05, head_r=0.2, head_fwd=0.0, ua=0.46, fa=0.4, hand=0.14, chest_at=0.08,
                 armR=dict(spread=16, swing=4, elbow=26, twist=8), armL=dict(spread=17, swing=6, elbow=34, twist=14), ankle=0.11, ball=0.16, heel=0.1, turn=12)
    D = Fr((0, 0.05 + DY / 2, 1.90))
    m.bone('cap', (0.06, 0.02, 2.04), 'chest'); m.bone('shut', (0, -0.2, 1.1), 'chest'); m.bone('eyes', (0, -0.1, 1.6), 'chest'); m.bone('sign', (0, -0.31, 1.33), 'chest'); m.bone('cam', (-0.42, 0.03, 2.1), 'chest'); m.bone('lock', r.hc[-1], 'foreR')
    # ---- the roller box: his shoulders
    sc(m, 'drum', D, 'chest', {'': RED_, 'cap': YEL, 'hub': STEELD, 'lip': STEEL_}, {'': PW, 'hub': 'srfw_iron', 'lip': 'srfw_iron'}, scale=(1, 1.15, 1))
    for sx in (1, -1):                                                     # chevrons on the end caps
        for i in range(3):
            y = -0.18 + 0.165 * i
            quad(m, [(sx * 0.6262, y + 0.05, 1.74), (sx * 0.6262, y + 0.12, 1.74), (sx * 0.6262, y + 0.24, 1.97), (sx * 0.6262, y + 0.17, 1.97)], (sx, 0, 0), BLK, 'chest', PW)
        for i in range(4):
            x = sx * (0.12 + 0.13 * i); quad(m, [(x, -0.1815, 1.83), (x + sx * 0.02, -0.1815, 1.83), (x + sx * 0.02, -0.1815, 1.94), (x, -0.1815, 1.94)], (0, -1, 0), REDD, 'chest', PW)
    # ---- the cabinet behind the curtain
    m.bx((0, 0.17 + DY, 1.21), (0.98, 0.1, 1.0), REDD, 'chest', mat=PW, bevel=0.03); m.bx((0, DY / 2, 1.2), (0.84, 0.3 + DY, 0.98), VOID, 'chest', mat='srfw_leather', bevel=0.0)
    # the back of him nobody painted twice: a warning along the bottom, steel through at the edges, and rust under every fixing
    BK_ = lambda x, z, o=0.0025: (V((x, 0.2205 + DY + o, z)), V((0, 1, 0))); quad(m, [BK_(x, z)[0] for x, z in ((-0.47, 0.725), (-0.47, 0.80), (0.47, 0.80), (0.47, 0.725))], (0, 1, 0), YEL, 'chest', PW)
    for i in range(7):
        x = -0.45 + 0.135 * i; quad(m, [BK_(x_, z, 0.005)[0] for x_, z in ((x, 0.725), (x + 0.045, 0.80), (x + 0.105, 0.80), (x + 0.06, 0.725))], (0, 1, 0), BLK, 'chest', PW)
    rn = random.Random(9)
    for x0, z0_, x1, z1_ in ((-0.524, 0.70, -0.524, 1.70), (0.524, 0.70, 0.524, 1.70)):
        pts = []; k = 9
        for i in range(k + 1):
            z = z0_ + (z1_ - z0_) * i / k; w = rn.choice((0.008, 0.016, 0.034, 0.05)); sg = 1 if x0 < 0 else -1; pts += [BK_(x0, z, 0.013)[0], BK_(x0 + sg * w, z, 0.013)[0]]
        for i in range(k):
            quad(m, [pts[2 * i], pts[2 * i + 1], pts[2 * i + 3], pts[2 * i + 2]], (0, 1, 0), light(STEEL_, 0.15) if i % 3 else C('#a8623a'), 'chest', PW)
    drips(m, lambda x, y: BK_(x, y, 0.006), ((-0.375, 1.66, 0.06, 0.42), (-0.29, 1.68, 0.04, 0.3), (0.385, 1.10, 0.05, 0.28), (0.24, 1.12, 0.05, 0.2), (0.33, 1.12, 0.035, 0.3), (-0.385, 1.10, 0.05, 0.28), (-0.10, 1.12, 0.05, 0.12)), 'chest', PW, C('#c8703a'), seed=3)
    # round the back, the works: the hours it used to keep, and the motor that winds it up in the morning
    H_ = Fr((0.12, 0.232 + DY, 1.365), (0, 0, 180)); m.bx(H_.o, (0.60, 0.034, 0.48), STEELD, 'chest', mat=PW, bevel=0.012); m.bx(H_.p(0, -0.012), (0.55, 0.03, 0.43), mix(PAPERW, C('#c9a98a'), 0.3), 'chest', mat=LT, bevel=0.006)
    words(m, Fr(H_.p(0, -0.032, 0.105), (0, 0, 180)), 'OPEN', 0.150, dark(NAVY, 0.5), 'chest', LT, w=0.23, gap=0.26); words(m, Fr(H_.p(0, -0.032, -0.09), (0, 0, 180)), '9-5', 0.165, dark(NAVY, 0.5), 'chest', LT, w=0.24)
    for a_ in (1, -1):
        quad(m, [H_.p(x, -0.0288, z) for x, z in ((-0.262, -0.199 * a_), (-0.262, -0.183 * a_), (0.262, 0.199 * a_), (0.262, 0.183 * a_))], (0, 1, 0), mix(SALE, PAPERW, 0.4), 'chest', LT)      # crossed out in a marker that was running dry
    MO = V((-0.05, 0.31 + DY, 0.93)); m.lathe([(0, 0), (0.11, 0), (0.125, 0.015), (0.125, 0.4), (0.11, 0.42), (0, 0.42)], YEL, 'chest', base=MO + V((-0.16, 0, 0)), axis=(1, 0, 0), n=12, mat=PW, thr=40)
    for i in range(2):
        m.lathe([(0.12, 0), (0.144, 0.013), (0.12, 0.026)], C('#c98f12'), 'chest', base=MO + V((-0.05 + 0.16 * i, 0, 0)), axis=(1, 0, 0), n=9, mat=PW)
    m.bx(MO + V((0.05, -0.06, -0.12)), (0.44, 0.12, 0.06), STEELD, 'chest', mat='srfw_iron', bevel=0.012); m.bone('cogA', MO + V((-0.26, 0, 0)), 'chest'); m.bone('cogB', V((-0.31, 0.31 + DY, 1.70)), 'chest')
    for bn, c, R1 in (('cogA', MO + V((-0.26, 0, 0)), 0.1), ('cogB', V((-0.31, 0.31 + DY, 1.70)), 0.155)):
        m.cone(c + V((-0.03, 0, 0)), c + V((0.12, 0, 0)), 0.03, 0.03, STEEL_, 'chest', n=7, mat='srfw_iron'); pr = [(math.cos(math.tau * i / 20), math.sin(math.tau * i / 20), R1 * (1.12 if i % 4 < 2 else 0.92)) for i in range(20)]
        m.fin([c + V((0, a * q, b__ * q)) for a, b__, q in pr], 0.035, STEEL_, bn, mat='srfw_iron')
        for i in range(3):
            a = math.tau * i / 3; m.lathe([(R1 * 0.24, 0), (0, 0.001)], BLK, bn, base=c + V((-0.019, R1 * 0.52 * math.cos(a), R1 * 0.52 * math.sin(a))), axis=(-1, 0, 0), n=6, mat='srfw_leather')
    for y0, y1 in ((0.1, 0.155), (-0.1, -0.155)):
        chain(m, [MO + V((-0.26, y0, 0)), V((-0.31, 0.31 + DY + y1, 1.70))], 0.024, STEELD, 'chest', w=0.4, mat='srfw_iron', step=0.2)
    for sx in (1, -1):
        m.bx((sx * 0.475, DY / 2, 1.2), (0.105, 0.46 + DY, 1.04), RED_, 'chest', mat=PW, bevel=0.022, seg=2); m.bx((sx * 0.462, -0.245, 1.2), (0.085, 0.05, 1.06), STEELD, 'chest', mat='srfw_iron', bevel=0.014)
        for z in (0.78, 1.06, 1.34, 1.62):
            rivet(m, (sx * 0.53, -0.12, z), (sx, 0, 0), 0.022, STEEL_, 'chest')
    # his sides: on one the crank for when the power is off, on the other the key switch, and a dent from every trolley
    CX = V((-0.527, 0.10, 0.98)); m.lathe([(0.06, 0), (0.066, 0.012), (0.045, 0.03), (0.024, 0.036), (0.024, 0.085), (0, 0.085)], STEELD, 'chest', base=CX, axis=(-1, 0, 0), n=10, mat='srfw_iron'); m.bone('crank', CX + V((-0.07, 0, 0)), 'chest')
    m.bx(CX + V((-0.082, 0.045, -0.075)), (0.024, 0.045, 0.21), STEEL_, 'crank', rot=(31, 0, 0), mat='srfw_iron', bevel=0.007); m.lathe([(0, 0), (0.026, 0.0), (0.034, 0.02), (0.03, 0.11), (0.018, 0.12), (0, 0.12)], YEL, 'crank', base=CX + V((-0.09, 0.092, -0.155)), axis=(-1, 0, 0), n=8, mat=PW)
    KB = V((0.553, 0.08, 1.00)); m.bx(KB, (0.065, 0.19, 0.26), YEL, 'chest', mat=PW, bevel=0.014); m.bx(KB + V((0.03, 0, 0.0)), (0.012, 0.15, 0.21), BLK, 'chest', mat=PW, bevel=0)
    m.lathe([(0, 0), (0.042, 0), (0.042, 0.018), (0.012, 0.02), (0.012, 0.006), (0, 0.006)], STEEL_, 'chest', base=KB + V((0.035, 0, -0.045)), axis=(1, 0, 0), n=10, mat='srfw_iron'); m.bx(KB + V((0.062, 0, -0.045)), (0.03, 0.012, 0.05), BR, 'chest', rot=(24, 0, 0), mat='srfw_brass', bevel=0)
    lit_lathe(m, [(0.034, 0.0, C('#1c0a04')), (0.026, 0.016, C('#c81c0c')), (0.012, 0.026, C('#ff7a4a')), (0, 0.028, C('#ffe0c0'))], KB + V((0.035, 0, 0.055)), (1, 0, 0), 'chest', n=10)
    for sx, y_, z_, s_, sd_ in ((1, 0.02, 1.42, 1.0, 5), (-1, 0.04, 1.36, 1.25, 8)):
        rd_ = random.Random(sd_); mp = lambda x, y, sx=sx, y_=y_, z_=z_: (V((sx * 0.5285, y_ + x, z_ + y)), V((sx, 0, 0))); O_ = [(0.105 * s_ * rd_.uniform(0.8, 1.15) * math.cos(math.tau * i / 11), 0.12 * s_ * rd_.uniform(0.8, 1.15) * math.sin(math.tau * i / 11)) for i in range(11)]
        poly_on(m, mp, O_, 0.003, light(STEEL_, 0.2), 'chest', PW); poly_on(m, mp, [(x * 0.82, y * 0.82 + 0.004) for x, y in O_], 0.0045, REDD, 'chest', PW, vc=[dark(REDD, 0.25)] + [mix(dark(REDD, 0.3), light(RED_, 0.25), 0.5 - 0.5 * math.sin(math.tau * i / 11)) for i in range(11)])
        drips(m, mp, ((-0.05 * s_, -0.09 * s_, 0.04, 0.22), (0.045 * s_, -0.1 * s_, 0.03, 0.14)), 'chest', PW, C('#b8622e'), seed=sd_)
    # ---- the eyes in the gap
    for sx in (1, -1):
        c = V((sx * 0.168, -0.225, 1.60)); ax = V((sx * 0.05, -1, 0.62)).normalized()
        m.lathe([(0.176, 0.0), (0.158, 0.03), (0.128, 0.012), (0.12, -0.03)], VOID, 'chest', base=c + V((0, 0.03, -0.004)), axis=ax, n=14, mat='srfw_leather')
        shine_eye(m, c, ax, 0.129, 'eyes', (C('#a02c04'), C('#ff8c1a'), C('#fff6be')), look=ax + V((-sx * 0.12, 0, -0.42)), pa=21, n=18, shade=0.55)
        m.lathe([(0, 0.15), (0.08, 0.13), (0.134, 0.074), (0.152, 0.0), (0.143, -0.012)], REDD, 'chest', base=c + V((0, 0.03, 0.014)), axis=(-sx * 0.42, 1.25, 1), n=12, mat=PW, thr=50)      # eyelids, permanently unimpressed
    # ---- the curtain
    n = 8; z0, z1 = 0.735, 1.49
    for i in range(n):
        z = z0 + (z1 - z0) * (i + 0.5) / n; h = (z1 - z0) / n
        shell(m, lambda u, v, z=z, i=i: ((u - 0.5) * 0.85, -0.275 + 0.03 * v * (i == n - 1) + 0.12 * (2 * u - 1) ** 2 - 0.03 * math.sin(math.pi * v), z + (v - 0.5) * h * 0.99), 6, 3, (0, -1, 0), STEEL_, 'shut', mat='srfw_iron', thr=50,
                vc=lambda u, v, i=i: mix(tuple(x * (0.62 + 0.52 * v) for x in mix(STEEL_, C('#8d7f74'), 0.35 * (1 - i / n) ** 2)), C('#ff9a3a'), (0.62 if i == n - 1 else 0.3 if i == n - 2 else 0.12 if i == n - 3 else 0) * math.exp(-((abs(u - 0.5) * 0.85 - 0.17) / 0.1) ** 2) * (0.35 + 0.65 * v)))      # their own light on the top slats
    m.bx((0, -0.25, 0.715), (0.86, 0.09, 0.08), YEL, 'shut', mat=PW, bevel=0.02)
    for i in range(5):
        x = -0.36 + 0.17 * i; quad(m, [(x, -0.2965, 0.69), (x + 0.075, -0.2965, 0.69), (x + 0.115, -0.2965, 0.74), (x + 0.04, -0.2965, 0.74)], (0, -1, 0), BLK, 'shut', PW)
    # ---- CLOSED, on two strings
    S_ = Fr((0, -0.335, 1.165), (-4, 5, 0))
    for sx in (1, -1):
        m.cone((sx * 0.03, -0.31, 1.40), S_.p(sx * 0.2, 0, 0.115), 0.007, 0.007, BLK, 'sign', n=4, mat='srfw_leather')
    m.bx(S_.o, (0.56, 0.026, 0.25), RED_, 'sign', rot=S_.r(), mat=PW, bevel=0.012); m.bx(S_.p(0, -0.01), (0.51, 0.02, 0.2), PAPERW, 'sign', rot=S_.r(), mat=PW, bevel=0.006)
    words(m, Fr(S_.p(0, -0.0225, 0), (-4, 5, 0)), 'CLOSED', 0.094, SALED, 'sign', PW, w=0.24)
    # ---- a hat that was issued for a smaller man
    K = Fr((0.03, 0.02, 2.085), (10, 9, -8))
    m.lathe([(0.0, 0.0), (0.152, 0.0), (0.158, 0.05), (0.17, 0.075), (0.225, 0.13), (0.215, 0.158), (0.12, 0.178), (0, 0.182)][1:], light(NAVY, 0.1), 'cap', base=K.o, axis=K.d(0, 0, 1), n=15, mat='srfw_cloth', thr=45, scale=(1, 1.08, 1))
    m.lathe([(0.153, 0.0), (0.166, 0.004), (0.166, 0.042), (0.153, 0.046)], BR, 'cap', base=K.p(0, 0, 0.012), axis=K.d(0, 0, 1), n=16, mat='srfw_brass', scale=(1, 1.08, 1))
    m.sheet(lambda u, v: K.p((0.15 + 0.045 * v) * math.sin((u - 0.5) * 2.4), -(0.155 + 0.1 * v) * math.cos((u - 0.5) * 2.4), 0.014 - 0.04 * v), 8, 2, 0.018, C('#15131b'), 'cap', mat='srfw_brass', vc=lambda u, v: mix(C('#15131b'), C('#5a5e78'), 0.8 * math.exp(-((v - 0.5) * 5) ** 2) * math.exp(-((u - 0.36) * 5) ** 2)))
    m.fin([K.p(x * 1.55, -0.262 + 0.12 * (0.13 - z), 0.045 + (z - 0.055) * 1.5) for x, z in ((0, 0.055), (0.045, 0.075), (0.05, 0.125), (0.022, 0.13), (0, 0.15), (-0.022, 0.13), (-0.05, 0.125), (-0.045, 0.075))], 0.022, light(BR, 0.35), 'cap', mat='srfw_brass')
    m.lathe([(0.046, 0.0), (0.046, 0.012), (0.03, 0.02), (0, 0.022)], C('#fff0b8'), 'cap', base=K.p(0, -0.262 + 0.12 * 0.035 - 0.012, 0.103), axis=K.d(0, -1, 0.12), n=10, mat='srfw_brass')
    # ---- beacon, and a camera on a stalk that trusts nobody
    B = V((0.42, 0.05, 2.085))
    m.lathe([(0.095, 0), (0.09, 0.03), (0.06, 0.04)], BLK, 'chest', base=B, n=12, mat='srfw_leather'); m.bone('lampB', B + V((0, 0, 0.1)), 'chest'); m.bone('lampF', (0, -0.38, 1.6), 'chest'); lit_lathe(m, [(0.066, 0.035, C('#7a1c04')), (0.072, 0.07, C('#f06a10')), (0.072, 0.105, C('#ffc84a')), (0.055, 0.15, C('#ffa024')), (0.03, 0.166, C('#e05a0c')), (0, 0.17, C('#c8460a'))], B, (0, 0, 1), 'chest', n=14)
    m.lathe([(0.0, 0), (0.05, 0), (0.04, 0.02), (0.018, 0.03), (0.018, 0.17), (0, 0.17)], STEELD, 'chest', base=(-0.42, 0.03, 2.08), n=8, mat='srfw_iron')
    c = Fr((-0.42, 0.02, 2.29), (14, 0, -18)); m.bx(c.o, (0.11, 0.25, 0.1), PAPERW, 'cam', rot=c.r(), mat=PW, bevel=0.018); m.bx(c.p(0, -0.03, 0.062), (0.14, 0.3, 0.018), RED_, 'cam', rot=c.r(), mat=PW, bevel=0.006)
    m.lathe([(0.0, 0), (0.044, 0), (0.05, 0.05), (0.038, 0.05), (0.034, 0.03), (0, 0.03)], BLK, 'cam', base=c.p(0, -0.12, 0), axis=c.d(0, -1, 0), n=10, mat='srfw_leather'); lit_lathe(m, [(0.034, 0.025, C('#5a0a04')), (0.022, 0.045, C('#ff4a1a')), (0, 0.052, C('#ffd8a0'))], c.p(0, -0.12, 0), c.d(0, -1, 0), 'cam', n=10)
    # ---- arms: crash bollards
    for sx in (1, -1):
        nm = r.side(sx); a, e, w, d1, d2 = r.sh[sx], r.el[sx], r.wr[sx], r.d1[sx], r.d2[sx]
        m.lathe([(0, -0.17), (0.1, -0.15), (0.165, -0.07), (0.18, 0.02), (0.165, 0.09), (0.09, 0.11)], RED_, 'arm' + nm, base=a + V((sx * 0.055, 0, 0.0)), axis=d1, n=13, mat=PW, thr=55)
        m.lathe([(0.17, 0), (0.194, 0.02), (0.17, 0.04)], STEELD, 'arm' + nm, base=a + V((sx * 0.055, 0, 0)) + d1 * 0.06, axis=d1, n=14, mat='srfw_iron')
        a2 = a + V((sx * 0.055, 0, 0)) + d1 * 0.08
        m.lathe([(0.08, 0), (0.072, 0.1), (0.08, (e - a2).length)], STEELD, 'arm' + nm, base=a2, axis=e - a2, n=10, mat='srfw_iron'); m.cone(a2 + V((0, 0.07, 0)), e + V((0, 0.07, 0.02)), 0.026, 0.026, STEEL_, 'arm' + nm, n=6, mat='srfw_iron')
        m.ball(e, 0.105, LEA, 'fore' + nm, mat='srfw_leather', sub=2)
        bands(m, e + d2 * 0.05, w - d2 * 0.02, 0.118, 0.155, 5, (YEL, BLK), 'fore' + nm, k=10, solid=False)
        m.lathe([(0.128, 0.0), (0.146, 0.03), (0.128, 0.06)], LEAL, 'fore' + nm, base=w + d2 * 0.028, axis=d2, n=12, mat='srfw_leather')      # the glove's own cuff, over the bollard's end
        m.lathe([(0.12, 0), (0.17, 0), (0.175, 0.02), (0.17, 0.05), (0.12, 0.06)], STEEL_, 'fore' + nm, base=w - d2 * 0.03, axis=d2, n=12, mat='srfw_iron')
    SEAM = C('#38220f')
    def mitt(c, g, o, s, bone, th):                                        # a work glove closed on something: two broad fingers, a thumb across them, dark where it is sewn, pale where it rubs
        c, g = V(c), V(g).normalized(); o = V(o) - g * V(o).dot(g); o.normalize(); w = g.cross(o); n0 = len(m.pieces)
        P_ = lambda a, z, q: c + g * z + (o * math.cos(rad(a)) + w * math.sin(rad(a))) * q
        m.ell(c - o * s * 0.42 - w * s * 0.10, (s * 0.84, s * 0.52, s * 0.98), LEA, bone, rot=frame_zy(g, o), fuse=None, mat=LT, sub=2)
        for i in (0, 1):
            z = (i - 0.5) * s * 0.92; m.tube([P_(a, z * (1 + 0.05 * k), s * 0.74) for k, a in enumerate((-84, -40, 6, 52, 98, 138))], [s * 0.40, s * 0.47, s * 0.48, s * 0.46, s * 0.42, s * 0.30], LEA, bone, fuse=None, mat=LT, n=8, sub=1)
        m.tube([P_(-118, th * s * 0.62, s * 0.80), P_(-78, th * s * 1.12, s * 1.02), P_(-22, th * s * 1.02, s * 1.18), P_(18, th * s * 0.62, s * 1.20)], [s * 0.36, s * 0.38, s * 0.35, s * 0.24], light(LEA, 0.06), bone, fuse=None, mat=LT, n=8, sub=1)
        for pc in m.pieces[n0:]:
            out_ = []
            for q in pc['v']:
                d_ = q - c; z = d_.dot(g) / s; rr = (d_ - g * d_.dot(g)).length / s; k = max(0, min(1, (rr - 0.92) / 0.30)); c_ = mix(dark(LEA, 0.62), LEA, max(0, min(1, (rr - 0.45) / 0.4))); c_ = mix(c_, LEAL, 0.8 * k); out_.append(mix(c_, SEAM, 0.85 * max(0, 1 - abs(z) / 0.16) * (rr > 0.5)))
            pc['vc'] = out_; pc['aok'] = 0.7
        for z in (-0.46, 0.46):                                            # the seams over the back of the hand
            m.tube([c + g * z * s * 0.7 - o * s * 1.02 - w * s * 0.05, c + g * z * s - o * s * 0.86 - w * s * 0.36, c + g * z * s - o * s * 0.42 - w * s * 0.63], [0.007, 0.008, 0.007], SEAM, bone, fuse=None, mat=LT, n=4, sub=1)
    mitt(r.hc[-1] + r.d2[-1] * 0.03, (1, 0.25, 0), r.d2[-1], 0.125, 'foreR', 1); mitt(r.hc[1] + r.d2[1] * 0.03, (1, -0.35, 0), r.d2[1], 0.125, 'foreL', -1)
    for sx in (1, -1):                                                     # brass knuckles
        for i in range(4):
            F = frame_zy(V((1, 0.25 if sx < 0 else -0.35, 0)), r.d2[sx]); p = r.hc[sx] + r.d2[sx] * (0.03 + 0.146) + V((1, 0.25 if sx < 0 else -0.35, 0)).normalized() * (i - 1.5) * 0.058
            m.bx(p, (0.045, 0.06, 0.035), BR, 'fore' + r.side(sx), rot=frame_zy(r.d2[sx], (0, 1, 0)), mat='srfw_brass', bevel=0)
    LK = Fr(r.hc[-1] + r.d2[-1] * 0.06 + V((-0.01, 0, 0.05)), (0, 0, 72)); m.bones['lock'] = (LK.o.copy(), 'foreR')
    sc(m, 'padlock', LK, 'lock', {'': BR, 'band': C('#b87d22'), 'shackle': STEEL_, 'plate': C('#b87d22'), 'hole': VOID}, {'': 'srfw_brass', 'shackle': 'srfw_iron', 'hole': 'srfw_leather'}, scale=1.32)
    # ---- the man underneath, what there is of him
    g = m.group('trousers', voxel=0.02, tris=560); m.ell(r.Pc + V((0, 0, -0.03)), (0.36, 0.2, 0.15), TR, 'body', fuse=g, mat='srfw_cloth')
    for sx in (1, -1):
        nm = r.side(sx); trouser(m, g, r, sx, TR, rr=(0.165, 0.14, 0.12), end=0.7, wr=0.014); boot(m, r, sx, LEA, C('#2a1c18'), L=0.33, W=0.14, shaft=0.16, sr=0.115, toe=1.15)
        D_ = Matrix.Rotation(rad(sx * r.turn), 3, 'Z'); q_ = lambda x, y, z: V((r.an[sx].x, r.an[sx].y, 0)) + D_ @ V((x, y, z)); W_ = 0.153             # a steel toe, polished by other people's shins
        m.sheet(lambda u, v: q_(W_ * math.sin((u - 0.5) * 3.0) * math.cos(v * 1.25), -0.15 - 0.158 * math.cos((u - 0.5) * 3.0) * math.cos(v * 1.25) * 0.97, 0.036 + 0.148 * math.sin(v * 1.25) ** 0.8), 7, 2, 0.014, STEEL_, 'foot' + nm, mat='srfw_iron', back=0.4, vc=lambda u, v: mix(STEELD, light(STEEL_, 0.3), min(1, 0.25 + v)))
        m.sheet(lambda u, v: q_(W_ * 1.02 * math.sin((u - 0.5) * 3.0) * math.cos(v * 0.0), -0.15 - 0.163 * math.cos((u - 0.5) * 3.0), 0.036 + 0.03 * v), 6, 1, 0.012, YEL, 'foot' + nm, mat=PW, back=0.4)
        m.paint(r.kn[sx] + V((0, -0.12, 0)), 0.13, C('#98a6cc'), 0.7, group='trousers'); m.paint(q_(0, 0.0, 0.25), (0.18, 0.18, 0.045), LEAL, 0.75, group='boots'); m.paint(q_(0, 0.0, 0.19), (0.18, 0.18, 0.018), SEAM, 0.8, group='boots'); m.paint(q_(0, 0.13, 0.13), (0.035, 0.08, 0.10), SEAM, 0.7, group='boots'); m.paint(q_(0, 0.16, 0.06), (0.10, 0.05, 0.05), LEAL, 0.6, group='boots'); m.paint(q_(0, 0.0, 0.0), (0.22, 0.4, 0.045), C('#3a2618'), 0.7, group='boots')
        d = (r.an[sx] - r.kn[sx]).normalized(); m.lathe([(0.122, 0.0), (0.146, 0.022), (0.124, 0.05)], LEAL, 'shin' + nm, base=r.an[sx] - d * 0.075, axis=-d, n=9, mat=LT, thr=100)      # the padded collar, and the seam that has held for thirty years
        m.tube([q_(0, 0.135, 0.17), q_(0, 0.158, 0.10), q_(0, 0.150, 0.03)], [0.009, 0.010, 0.009], LEAL, 'foot' + nm, fuse=None, mat=LT, n=4, sub=1); m.tube([q_(sx * 0.10, 0.09, 0.03), q_(sx * 0.137, 0.03, 0.085), q_(sx * 0.13, -0.05, 0.10)], [0.007, 0.008, 0.007], LEAL, 'foot' + nm, fuse=None, mat=LT, n=4, sub=1)
        for i in range(4):
            z = -0.08 + 0.075 * i; m.sheet(lambda u, v, z=z: r.kn[sx] + d * (z + 0.074 * v) + V((0.155 * math.sin((u - 0.5) * 2.4), -0.155 * math.cos((u - 0.5) * 2.4) - 0.015 - 0.012 * math.sin(math.pi * v), 0)), 4, 1, 0.022, STEEL_ if i % 2 else STEELD, 'shin' + nm, mat='srfw_iron', back=0.5)
    m.group('boots', voxel=0.02, tris=460)
    m.torus((0.33, -0.27, 0.70), 0.05, 0.009, BR, 'body', rot=(80, 0, 20), mat='srfw_brass', n=10, m=4)                      # keys to every door but one
    for i, a in enumerate((-24, 0, 22)):
        m.bx(V((0.33, -0.285, 0.655)) + V((math.sin(rad(a)) * 0.07, 0, -math.cos(rad(a)) * 0.06 + 0.02)), (0.026, 0.01, 0.11), BR if i != 1 else STEEL_, 'body', rot=(0, -a, 0), mat='srfw_brass', bevel=0.003)

    shut = lambda k: {'shut': T(0, 0.012 * k, 0.2 * k)}
    def idle(t):
        p = {'body': T(0, 0, -0.006 + 0.008 * sn(t * 2), 0, 0, 0), 'chest': R(0.8 * sn(t * 2, 0.1), 0.8 * sn(t), 0), 'eyes': T(0.045 * (seg(t, 0.1, 0.14) - 2 * seg(t, 0.34, 0.39) + seg(t, 0.62, 0.66)), 0, 0),
             'cam': R(6 * sn(t), 0, 42 * (seg(t, 0.05, 0.3) - 2 * seg(t, 0.4, 0.72) + seg(t, 0.82, 0.97))), 'cap': R(0, 1.5 * sn(t, 0.2), 0), 'sign': R(2.5 * sn(t * 2, 0.2), 3 * sn(t, 0.1), 0),
             'armR': R(2 * sn(t * 2, 0.3), 0, 0), 'armL': R(-2 * sn(t * 2, 0.2), 0, 0), 'lock': R(5 * sn(t * 2, 0.5), 4 * sn(t, 0.3), 0)}
        return legs(m, merge(p, shut(bump(t, 0.44, 0.47, 0.52) + 0.9 * bump(t, 0.53, 0.56, 0.61))))                      # blinks by closing
    m.clip('idle', 3.4, idle, True)
    def up(t):                                                            # sixteen stone of ironmongery, late for something
        c = math.cos(math.tau * (t - 0.02)); mid = math.cos(math.tau * (t - 0.2)); th = bump(t % 0.5, 0.02, 0.07, 0.24)
        return {'body': T(0.05 * mid, 0, -0.02 + 0.05 * bump(t % 0.5, 0.2, 0.36, 0.5), 4 + 3 * th, 7 * mid, -13 * c), 'chest': R(4 * th, -5 * mid, 22 * c), 'armL': R(-18 + 34 * c, -6, 0), 'armR': R(-10 - 22 * c, 6, 0), 'foreL': R(-34 - 14 * c, 0, 0), 'foreR': R(-14 + 8 * c, 0, 0),
                'sign': R(-14 + 26 * bump(t % 0.5, 0.0, 0.1, 0.34), 10 * sn(t, 0.1), 0), 'lock': R(-24 + 40 * sn(t, 0.32), 16 * sn(t * 2), 0), 'cap': T(0, 0, 0.045 * bump(t % 0.5, 0.02, 0.14, 0.32), 4 * sn(t * 2, 0.1), 5 * sn(t, 0.2), 0), 'cam': R(9 * sn(t * 2), 0, 16 * sn(t)), 'shut': T(0, 0, 0.05 * bump(t % 0.5, 0.01, 0.08, 0.26)), 'eyes': T(0, 0, 0.01 * th), 'cogA': R(-240 * t, 0, 0), 'cogB': R(-120 * t, 0, 0), 'crank': R(-16 * sn(t * 2), 0, 0)}
    stride(m, 0.50, 0.86, 0.42, 0.19, up, heel=12, toe=30)
    # shutters down, padlock up, and the end of trading
    WIND = {'body': T(0, 0.12, -0.05, -5, 0, -14), 'chest': R(-7, 0, -16), 'armR': R(-150, 8, 0), 'foreR': R(-46, 0, 0), 'lock': R(60, 0, 0), 'armL': R(-30, -8, 0), 'foreL': R(-50, 0, 0), 'sign': R(-24, 0, 0), 'cam': R(-20, 0, 0), 'cap': R(-10, 0, 0), '@L': T(0, -0.12, 0), 'eyes': T(0, 0, 0.012), **shut(-0.25)}
    HIT = {'body': T(0, -0.26, -0.13, 17, 0, 12), 'chest': R(15, 0, 14), 'armR': R(-34, -6, 0), 'foreR': R(12, 0, 0), 'lock': R(-34, 0, 0), 'armL': R(26, -10, 0), 'foreL': R(-30, 0, 0), 'sign': R(36, 0, 0), 'cam': R(24, 0, 0), 'cap': T(0, 0, 0.05, 14, 0, 0), '@L': T(0, -0.34, 0), '@R': T(0, 0.04, 0, 26), **shut(0.3)}
    m.clip('attack', 0.74, lambda t: legs(m, seq(t, [(0, {}), (0.3, WIND, 'o'), (0.36, WIND), (0.52, HIT, 'I'), (0.62, {**HIT, 'lock': R(20, 0, 0), 'sign': R(-14, 0, 0), 'cap': T(0, 0, 0, 8, 0, 0)}, 'o'), (1, {})])), False)
    SQ = {'eyes': P((0, 0, 0.0), (0, 0, 0), (1.06, 1, 0.3))}                             # rocked back on his heels: hat in the air, shutter rattling up, eyes screwed shut
    m.clip('hit', 0.4, lambda t: legs(m, seq(t, [(0, {}), (0.2, {'body': T(0.03, 0.17, -0.04, -12, 6, 9), 'chest': R(-10, 5, 10), 'cam': R(-26, 0, 60), 'cap': T(0.05, 0.02, 0.21, -26, 24, 10), 'armL': R(-46, -26, 0), 'foreL': R(-34, 0, 0), 'armR': R(-26, 30, 0), 'foreR': R(-20, 0, 0), 'lock': R(50, 0, 20), 'sign': R(-46, 10, 0), 'crank': R(-120, 0, 0), '@R': T(0, 0.16, 0), **SQ, **shut(1.3)}, 'o'), (0.34, {'body': T(0.03, 0.17, -0.05, -10, 5, 8), 'chest': R(-9, 5, 9), 'cam': R(-10, 0, -20), 'cap': T(0.05, 0.02, 0.17, -14, 10, 10), 'armL': R(-40, -22, 0), 'foreL': R(-30, 0, 0), 'armR': R(-20, 26, 0), 'sign': R(20, 6, 0), '@R': T(0, 0.16, 0), **SQ, **shut(1.0)}),
        (0.66, {'body': T(0, 0.03, -0.02, 3, 0, 0), 'cam': R(0, 0, -30), 'cap': T(0, 0, -0.01, 5, 0, 0), 'sign': R(16, 0, 0), **shut(-0.2)}, 'I'), (0.78, {'cap': T(0, 0, 0.03, -3, 0, 0), 'sign': R(-8, 0, 0), **shut(0.12)}, 'o'), (1, {})])), False)
    tip = (0, 0.13, 0)
    def dead(t):                                                           # shutter up, nobody home, over he goes like a door
        a = 5 * bump(t, 0.02, 0.1, 0.2); fall = -88 * seg(t, 0.3, 0.6) ** 2.2 + 4 * bump(t, 0.6, 0.67, 0.75)
        k = seg(t, 0.12, 0.22); j = seg(t, 0.3, 0.6)
        p = {'body': pivot(m, (a + fall, 0, 0), tip=tip, to=(0, 0, 0.14 * seg(t, 0.42, 0.6))), 'eyes': P((0, 0.02 * k, 0), (0, 0, 0), max(0.02, 1 - k)), 'shut': T(0, 0, 0.165 * bump(t, 0.02, 0.08, 0.14) + 0.165 * seg(t, 0.62, 0.7) - 0.03 * bump(t, 0.7, 0.75, 0.8)),
             'armL': R(14 * j, -32 * j, 0), 'armR': R(14 * j, 38 * j, 0), 'foreL': R(20 * j, 0, 0), 'foreR': R(20 * j, 0, 0), 'lock': R(50 * j, 0, 0), 'cam': R(50 * seg(t, 0.62, 0.75), 0, 50 * j), 'cap': T(-0.12 * j, 0.0, 0.34 * seg(t, 0.36, 0.72), -50 * j, 0, 30 * j), 'sign': R(-20 * bump(t, 0.3, 0.45, 0.66) - 4 * j, 0, 14 * j)}
        return p
    m.clip('death', 1.25, dead, False)
    turn_ = lambda t, n_, lo=0.42, hi=1.15: lo + (hi - lo) * max(0, sn(t * n_)) ** 2          # the beacon goes round
    glow_clips(m, 'lampF', dict(idle=0.6, move=0.66, attack=lambda t: flare_up(t, 0.02, 0.3, 0.55, 0.9, 0.6, 1.25), hit=0.45, death=lambda t: 0.6 * (1 - seg(t, 0.1, 0.24))))
    glow_clips(m, 'lampB', dict(idle=lambda t: turn_(t, 3), move=lambda t: turn_(t, 1), attack=lambda t: turn_(t, 2, 0.6, 1.3), hit=1.0, death=lambda t: turn_(t, 3) * (1 - seg(t, 0.6, 0.95))))


# ------------------------------------------------------------------ mon_feral_cart

@model('mon_feral_cart', tris=9000, size=1.4)
def mon_feral_cart(m):
    b(m); m.slim = True
    CHR = C('#a9bccb'); CHD = C('#66747f'); RUST = C('#a4562a'); RED_ = C('#d42a22'); TNG = C('#c8304a'); GUL = C('#7a1626'); FANG = C('#f3ead0'); BLK = C('#26242c'); BR = C('#e6ae38')
    m.alias = {'srfw_paper': 'srfw_paint_worn', 'srfw_leather': 'srfw_paint_worn', 'gloss': 'srfw_paint_worn', 'srfw_brass': 'srfw_iron'}; PW = 'srfw_paint_worn'; IR = 'srfw_iron'
    m.dirt = (C('#6b4a30'), 0.45, 0.45); m.aok = 0.8
    m.bone('body', (0, 0.05, 0.62)); H0 = V((0, 0.52, 0.86)); m.bone('lid', H0, 'body')
    yb, yf = 0.56, -0.84
    hw = lambda y: 0.29 + (y - yf) / (yb - yf) * 0.09
    A = Matrix.Rotation(rad(-15), 3, 'X'); U = lambda p: H0 + A @ (V(p) - H0)             # the lid stands open
    lo, sp, up = lambda y: 0.60 - 0.05 * (y - yf) / (yb - yf), lambda y: 0.80, lambda y: 1.08 + 0.07 * (y - yf) / (yb - yf)
    rnd = random.Random(5)
    rc = lambda k=0.3: mix(CHR, RUST, max(0, rnd.uniform(-0.5, 1)) * k * 2)
    # ---- lower jaw: the bottom of the basket
    rail = lambda z, r_, col, f, bone, back=True: wire(m, [f((sx_ * hw(y), y, z(y))) for sx_, y in (((1, yb),) if back else ()) + ((1, yb), (1, yf), (-1, yf), (-1, yb)) + (((1, yb),) if back else ())], r_, col, bone, n=6, mat=IR)
    I_ = lambda p: V(p)
    LOW = C('#3d4650'); rl = lambda: mix(LOW, C('#5a3322'), max(0, rnd.uniform(-0.5, 1)) * 0.6)
    rail(sp, 0.036, CHR, I_, 'body'); rail(lambda y: (lo(y) + 0.8) / 2, 0.015, LOW, I_, 'body'); rail(lo, 0.026, LOW, I_, 'body')
    for sx in (1, -1):                                                     # corner posts
        for y in (yf, yb):
            wire(m, [(sx * hw(y), y, lo(y)), (sx * hw(y), y, sp(y))], 0.031, CHD, 'body', n=6, mat=IR); wire(m, [U((sx * hw(y), y, sp(y))), U((sx * hw(y), y, up(y)))], 0.031, CHR, 'lid', n=6, mat=IR)
    ys = [yb + (yf - yb) * i / 11 for i in range(12)]
    for y in ys[1:-1]:
        for sx in (1, -1):
            wire(m, [(sx * hw(y), y, sp(y)), (sx * hw(y), y, lo(y))], 0.013, rl(), 'body', n=3, mat=IR)
        if ys.index(y) % 4 == 1:
            wire(m, [(hw(y), y, lo(y)), (-hw(y), y, lo(y))], 0.012, rl(), 'body', n=3, mat=IR)
    for i in range(6):
        x = -0.25 + 0.1 * i; wire(m, [(x, yf, sp(yf)), (x, yf, lo(yf)), (x * 1.2, yb, lo(yb)), (x * 1.2, yb, sp(yb))], 0.013, rl(), 'body', n=3, mat=IR)
    # ---- upper jaw: sides, and a grid across the top
    rail(sp, 0.036, CHR, U, 'lid'); rail(lambda y: (up(y) + 0.8) / 2, 0.015, CHD, U, 'lid'); rail(up, 0.034, light(CHR, 0.25), U, 'lid')
    for y in ys[1:-1]:
        for sx in (1, -1):
            wire(m, [U((sx * hw(y), y, sp(y))), U((sx * hw(y), y, up(y)))], 0.013, rc(), 'lid', n=3, mat=IR)
    for y in ys[1:-1:1]:
        wire(m, [U((hw(y), y, up(y))), U((-hw(y), y, up(y)))], 0.013, rc(), 'lid', n=3, mat=IR)
    for i in range(5):
        x = -0.2 + 0.1 * i; wire(m, [U((x, yf, sp(yf))), U((x, yf, up(yf))), U((x * 1.25, yb, up(yb)))], 0.014, rc(), 'lid', n=3, mat=IR)
    # ---- teeth: the wires have been sharpened
    def fang(p, d, L, bone, r_=0.028, warm=0.0, bend=None):                 # brown where they come out of the wire, ivory at the point; the further in, the more of the fire is on them
        L *= 1.25; r_ *= 1.25; p = V(p); d = V(d).normalized(); y_ = frame_zy(d, (0, 1, 0)); NF = 6 if bend else 5; vs, vc = [], []
        PF = [(0.72, 0.0, C('#2e1c14')), (1.0, 0.12, C('#5e4530')), (0.84, 0.32, C('#b8a27e')), (0.62, 0.56, C('#ece2c8')), (0.34, 0.8, C('#fffcf4'))] if bend else [(0.95, 0.0, C('#2e1c14')), (0.96, 0.18, C('#75583c')), (0.62, 0.5, C('#dccdac'))]
        at_ = lambda q: p + d * (L * q) + (V(bend) * (L * q * q) if bend else V((0, 0, 0)))
        for k, q, c in PF:
            for i in range(NF):
                a = math.tau * i / NF; vs.append(at_(q) + y_ @ V((r_ * k * math.cos(a), r_ * k * math.sin(a), 0))); vc.append(mix(tuple(x * (0.9 + 0.2 * ((i * 7 + len(vs)) % 5) / 4) for x in c), C('#ff8a3c'), warm))
        vs.append(at_(1.0)); vc.append(mix(C('#fffaf0'), C('#ff8a3c'), warm * 0.6)); n_ = len(PF); fs = [[j * NF + i, j * NF + (i + 1) % NF, (j + 1) * NF + (i + 1) % NF, (j + 1) * NF + i] for j in range(n_ - 1) for i in range(NF)] + [[(n_ - 1) * NF + i, (n_ - 1) * NF + (i + 1) % NF, n_ * NF] for i in range(NF)]
        if (vs[1] - vs[0]).cross(vs[NF] - vs[0]).dot(vs[0] - p) < 0:
            fs = [f[::-1] for f in fs]
        raw(m, vs, fs, FANG, bone, 'srfw_bone', vc=vc, thr=100, aok=0.4)
    for i, (x, Lu, Ll) in enumerate(zip((-0.25, -0.15, -0.05, 0.05, 0.15, 0.25), (0.25, 0.13, 0.17, 0.15, 0.13, 0.24), (0.1, 0.15, 0.09, 0.1, 0.16, 0.09))):
        fang(U((x, yf, 0.79)), A @ V((0.42 * (1 if x > 0 else -1) if abs(x) > 0.2 else 0.5 * x, -0.2, -1)), Lu, 'lid', 0.036 if Lu > 0.18 else 0.028, bend=A @ V((-0.20 * (1 if x > 0 else -1), 0.16, -0.02)) if Lu > 0.18 else None)
    for x, Ll in ((-0.225, 0.11), (-0.155, 0.15), (0.16, 0.16), (0.23, 0.10)):       # the lower ones shut inside the upper rim, and leave room for the tongue
        fang((x, yf + 0.07, 0.80), (0, 0.04, 1), Ll, 'body', warm=0.12)
    for i in range(6):
        y = yf + 0.12 + 0.115 * i; k = 1 - i / 8
        for sx in (1, -1):
            fang(U((sx * hw(y), y, 0.79)), A @ V((sx * 0.16, 0, -1)), (0.12 if i % 2 else 0.085) * k + 0.02, 'lid', 0.024, warm=0.09 * i); fang((sx * (hw(y) - 0.066), y + 0.055, 0.80), (-sx * 0.05, 0, 1), (0.08 if i % 2 else 0.115) * k + 0.02, 'body', 0.024, warm=0.12 + 0.1 * i)
    # ---- gums, and a roof to its mouth: ridged like a dog's, dark towards the throat
    GN, GM = 8, 7
    def roof(u, v, o=0.0):
        y = yf + 0.035 + 0.80 * v; w_ = hw(y) - 0.030; q = 2 * u - 1; arch = math.sqrt(max(0.0, 1 - abs(q) ** 2.6)); front = min(1.0, v / 0.16) ** 0.6
        return U((w_ * q, y, 0.795 + (0.03 + (0.17 + 0.05 * v) * arch) * front - 0.016 * math.cos(v * math.pi * 7) * arch * (v > 0.05) + o))
    for sg in (1, -1):
        GN, GM = (8, 7) if sg > 0 else (6, 4); vs = [roof(i / GN, j / GM, 0.012 if sg < 0 else 0.0) for j in range(GM + 1) for i in range(GN + 1)]; vc = []
        for j in range(GM + 1):
            for i in range(GN + 1):
                rim = max(abs(2 * i / GN - 1) ** 3, 1 - j / 0.9); c = mix(C('#7a1c28'), C('#2c0a12'), min(1, j / GM * 1.1)); c = mix(c, C('#b03a44'), 0.75 * max(0, min(1, rim))); vc.append(tuple(x * (1.1 if j % 2 else 0.8) for x in c) if sg > 0 else C('#5a0c14'))
        fs = [[j * (GN + 1) + i, j * (GN + 1) + i + 1, (j + 1) * (GN + 1) + i + 1, (j + 1) * (GN + 1) + i] for j in range(GM) for i in range(GN)]; o_ = (vs[1] - vs[0]).cross(vs[GN + 1 + 1] - vs[0]); f = fs[3 * GN + GN // 2]; nz = (vs[f[1]] - vs[f[0]]).cross(vs[f[2]] - vs[f[0]]).z
        raw(m, vs, fs if nz * sg < 0 else [f[::-1] for f in fs], GUL, 'lid', 'srfw_skin', vc=vc, thr=180, aok=0.3)
    # ---- rust where it was welded, and the dirt of every car park along its lower edge
    for pc in m.pieces:
        if pc['mat'] == IR and pc['fuse'] is None and pc['bone'] in ('body', 'lid') and len(pc['v']) < 60:
            inv = A.transposed(); out_ = []
            for q in pc['v']:
                z = q.z if pc['bone'] == 'body' else (H0 + inv @ (q - H0)).z; k = min(abs(z - 0.80), abs(z - (up(q.y) if pc['bone'] == 'lid' else lo(q.y)))); g_ = 0.5 + 0.5 * math.sin(q.x * 31 + q.y * 23); c = mix(pc['col'], C('#9a4a1e'), (0.8 if len(pc['v']) <= 8 else 0.6) * g_ * max(0, 1 - k / 0.05))
                out_.append(mix(c, C('#4a3626'), 0.62 * max(0, 1 - (z - 0.55) / 0.12) if pc['bone'] == 'body' else 0))
            pc['vc'] = out_
    # ---- the gullet, and a tongue as long as a queue
    g = m.group('maw', voxel=0.018, tris=260)
    m.ell((0, 0.0, 0.67), (0.23, 0.42, 0.075), GUL, 'body', fuse=g, mat='srfw_skin')
    m.sculpt(g, s_lumps(9, 0.02)); m.paint((0, 0.02, 0.74), (0.2, 0.2, 0.08), C('#e8501c'), 0.7, group=g)
    TX = Fr((0, 0.0, 0.845), (-9, 0, 0)); SW = C('#b52a3a'); SWD = C('#4a0a16'); EMB = C('#ff7a22')                               # swallowing folds, one behind the other, each a little nearer the fire
    PRF = [(0.0, 0.47, SWD), (0.13, 0.455, SWD), (0.225, 0.40, GUL), (0.205, 0.345, SWD), (0.262, 0.29, GUL), (0.238, 0.22, SWD), (0.285, 0.15, SW), (0.292, 0.06, SW), (0.268, -0.005, light(SW, 0.18)), (0.226, -0.02, light(SW, 0.12)), (0.200, 0.02, GUL), (0.212, 0.075, SWD),
           (0.196, 0.07, mix(SW, EMB, 0.2)), (0.166, 0.045, mix(SW, EMB, 0.45)), (0.142, 0.075, mix(GUL, EMB, 0.35)), (0.150, 0.13, mix(SWD, EMB, 0.3)), (0.132, 0.12, mix(SW, EMB, 0.7)), (0.106, 0.115, mix(EMB, C('#ffb050'), 0.4)), (0.092, 0.15, mix(SW, EMB, 0.8)), (0.094, 0.21, EMB)]
    NT = 16; wob = lambda i, j: 1 + 0.05 * math.sin(3 * math.tau * i / NT + j * 0.9) + 0.035 * math.sin(5 * math.tau * i / NT + j * 2.1); vs, vc = [], []
    for j, (r_, y, c) in enumerate(PRF):
        for i in range(NT):
            a = math.tau * i / NT; q = r_ * (wob(i, j) if j else 1); vs.append(TX.p(q * 1.13 * math.cos(a), y, q * 0.70 * math.sin(a) + (0.02 if j > 11 else 0))); vc.append(tuple(x * (0.92 + 0.14 * math.sin(i * 2.4 + j)) for x in c))
    fs = [[j * NT + i, j * NT + (i + 1) % NT, (j + 1) * NT + (i + 1) % NT, (j + 1) * NT + i] for j in range(1, len(PRF) - 1) for i in range(NT)] + [[0, NT + (i + 1) % NT, NT + i] for i in range(NT)]; q = fs[6 * NT + NT // 4 - NT]
    if (vs[q[1]] - vs[q[0]]).cross(vs[q[2]] - vs[q[0]]).z < 0:
        fs[:-NT] = [f[::-1] for f in fs[:-NT]]
    if (vs[fs[-1][1]] - vs[0]).cross(vs[fs[-1][2]] - vs[0]).y < 0:
        fs[-NT:] = [f[::-1] for f in fs[-NT:]]
    raw(m, vs, fs, SW, 'body', 'srfw_skin', vc=vc, thr=80, aok=0.35)
    m.bone('fire', TX.p(0, 0.2, 0.02), 'body'); m.bone('lampF', (0, -0.05, 0.9), 'body')               # something is still burning down there
    lit_lathe(m, [(0.108, 0.03, C('#b02a06')), (0.09, 0.01, C('#f0560e')), (0.062, -0.012, C('#ffa02a')), (0.03, -0.024, C('#ffe28c')), (0, -0.028, C('#fffbe6'))], TX.p(0, 0.2, 0.02), TX.d(0, -1, 0), 'fire', n=16, scale=(1.13, 0.72, 1))
    m.pieces[-1]['f'] = [f if (m.pieces[-1]['v'][f[1]] - m.pieces[-1]['v'][f[0]]).cross(m.pieces[-1]['v'][f[2]] - m.pieces[-1]['v'][f[0]]).y < 0 else f[::-1] for f in m.pieces[-1]['f']]
    tp = [V(p) for p in ((0, 0.10, 0.795), (0, -0.32, 0.80), (0.01, -0.68, 0.875), (0.03, -0.93, 0.83), (0.05, -1.06, 0.66), (0.06, -1.08, 0.49))]
    m.bone('t1', tp[1], 'body'); m.bone('t2', tp[2], 't1'); m.bone('t3', tp[3], 't2'); m.bone('t4', tp[4], 't3')
    m.sheet(lambda u, v: _curve(tp, v) + V(((u - 0.5) * (0.27 - 0.1 * v ** 3) * min(1, (1.04 - v) * 6) ** 0.5, 0, 0)) + _nrm(tp, v) * (0.035 * (1 - (2 * u - 1) ** 2) - 0.045 * math.exp(-((u - 0.5) * 9) ** 2)), 6, 14, 0.045, TNG, None, mat='srfw_skin', thr=180, back=0.6,
            vc=lambda u, v: mix(mix(mix(GUL, TNG, min(1, v * 2.2)), C('#ff8030'), 0.85 * max(0, 1 - v * 3.2)), C('#f07a86'), 0.5 * v ** 2 * (1 - abs(2 * u - 1))), wfn=lambda u, v: _tw(('body', 't1', 't2', 't3', 't4'), v * 5 - 0.5))
    sale(m, _curve(tp, 0.80) + V((0.03, -0.03, 0.045)), (0.1, -0.75, 0.6), 0.085, 't3', col=STICK, ink=SALED, mat=PW)
    # ---- coin-lock eyes under a pair of red brows
    for sx in (1, -1):
        c = U((sx * 0.185, yf + 0.14, 1.20)); d = V((sx * 0.26, -1, 0.95)).normalized(); EY = 'stk' + r_side(sx); ROD = 'rod' + r_side(sx); rb = c + V((0, 0.09, -0.03)); rd_ = rb - U((sx * 0.13, yf + 0.36, 1.24)); m.bone(ROD, rb, 'lid'); m.bone(EY, c - d * 0.04, ROD); m.cone(rb + V((0, 0, 0.03)), rb - V((0, 0.0, 0.16)), 0.022, 0.022, light(CHR, 0.3), ROD, n=6, mat=IR, cap=False)      # each on its own ball joint: whatever the jaw does, they stay on you
        m.lathe([(0, -0.15), (0.08, -0.135), (0.138, -0.055), (0.146, 0.02), (0.128, 0.034)], CHR, EY, base=c, axis=d, n=12, mat=IR, thr=60)
        ec = c - d * 0.013; m.lathe([(0.134, 0.036), (0.112, 0.022)], C('#2a1a14'), EY, base=c, axis=d, n=12, mat=PW)
        m.bone('pup' + r_side(sx), ec, EY); shine_eye(m, ec, d, 0.126, EY, (C('#a02c04'), C('#ff9a10'), C('#ffdf70')), pup='pup' + r_side(sx), look=d + V((-sx * 0.16, 0, -0.16)), pa=33, slit=0.42, n=20, a1=78, shade=0.4)
        m.bone('brow' + r_side(sx), c, EY); BX = V((-sx * 0.75, 1.75, 0.62)).normalized(); bc = c + V((0, 0.03, 0.012)); BF = Fr(bc, frame_zy(BX, (0, 0, 1)).to_4x4()); BN = 'brow' + r_side(sx)
        m.lathe([(0, 0.158), (0.05, 0.150), (0.078, 0.128), (0.086, 0.141), (0.104, 0.127), (0.117, 0.094), (0.126, 0.105), (0.143, 0.082), (0.149, 0.044), (0.158, 0.048), (0.165, 0.02), (0.158, -0.004), (0.15, -0.014)], RED_, BN, base=bc, axis=BX, n=12, mat=PW, thr=40)            # skin of paint, gone into folds
        m.lathe([(0.036, 0.142), (0.036, 0.17), (0.028, 0.178), (0, 0.178)], CHR, BN, base=bc, axis=BX, n=6, mat=IR)                                                    # the bolt it blinks on
        for k_, (a_, b_, c_) in enumerate(((0.5, 1.5, STICK), (2.5 + sx * 0.4, 1.1, PAPERW))):                                          # stickers somebody tried to pick off
            SP = lambda ang, el: BF.o + BF.R @ (V((math.sin(el) * math.cos(ang), math.sin(el) * math.sin(ang), math.cos(el))) * 0.173); vs = [SP(a_ + p_, q_) for p_, q_ in ((-0.62 * b_ / 1.5, 0.42), (0.1, 0.50), (0.62 * b_ / 1.5, 0.40), (0.55, 0.92), (0.2, 1.10), (0.0, 0.92), (-0.42, 1.14))]; cn = SP(a_, 0.74); fs = [[0, 1 + i, 1 + (i + 1) % 7] for i in range(7)]; vs = [cn] + vs
            if (vs[1] - vs[0]).cross(vs[2] - vs[0]).dot(cn - BF.o) < 0:
                fs = [f[::-1] for f in fs]
            raw(m, vs, fs, c_, BN, PW, vc=[c_] * 4 + [dark(c_, 0.75)] * 4, thr=120)
        m.tube([U((sx * 0.13, yf + 0.40, 1.10)), U((sx * 0.13, yf + 0.36, 1.24)), c + V((0, 0.09, -0.03))], [0.03, 0.027, 0.035], CHD, 'lid', fuse=None, mat=IR, n=6, sub=1)                       # and the stalk that holds it up
    # ---- handlebar, seat, coin box and the chain it broke
    for sx in (1, -1):
        wire(m, [(sx * 0.36, yb, 0.82), (sx * 0.37, yb + 0.05, 1.12), (sx * 0.37, yb + 0.23, 1.27)], 0.022, CHR, 'body', n=6, mat=IR); m.lathe([(0, 0), (0.05, 0.005), (0.056, 0.03), (0.05, 0.07), (0, 0.08)], BLK, 'body', base=(sx * 0.38, yb + 0.23, 1.28), axis=(sx, 0, 0), n=10, mat=PW)
    m.cyl((-0.39, yb + 0.23, 1.28), (0.39, yb + 0.23, 1.28), 0.042, RED_, 'body', n=10, mat=PW); m.cyl((-0.15, yb + 0.23, 1.28), (0.15, yb + 0.23, 1.28), 0.049, PAPERW, 'body', n=10, mat=PW)
    m.bx((0.24, yb + 0.21, 1.2), (0.13, 0.13, 0.13), STICK, 'body', rot=(-14, 0, 4), mat=PW, bevel=0.02); m.bx((0.24, yb + 0.142, 1.21), (0.055, 0.012, 0.012), BLK, 'body', rot=(-14, 0, 4), mat=PW, bevel=0)
    FP = V((0, yb + 0.075, 1.10)); m.bone('flap', FP, 'body'); FF = Fr(FP, (7, 0, 0)); m.cyl(FP - V((0.33, 0, 0)), FP + V((0.33, 0, 0)), 0.018, CHD, 'body', n=6, mat=IR)      # the child seat. It has opinions about children
    m.bx(FF.p(0, 0.0, -0.185), (0.58, 0.03, 0.34), RED_, 'flap', rot=FF.r(), mat=PW, bevel=0.012); m.bx(FF.p(0, 0.012, -0.185), (0.52, 0.02, 0.285), mix(PAPERW, C('#d8b890'), 0.35), 'flap', rot=FF.r(), mat=PW, bevel=0.006)
    for x in (-0.2, 0.2):
        m.lathe([(0.026, -0.03), (0.03, 0), (0.026, 0.03)], STICK, 'flap', base=FP + V((x, 0, 0)), axis=(1, 0, 0), n=7, mat=PW)
    words(m, Fr(FF.p(0, 0.0245, -0.115), (-7, 0, 180)), 'DO NOT', 0.088, SALED, 'flap', PW, w=0.24); words(m, Fr(FF.p(0, 0.0245, -0.245), (-7, 0, 180)), 'SIT', 0.125, SALED, 'flap', PW, w=0.24)
    ch = [V((0.24, yb + 0.28, 1.17)), V((0.23, yb + 0.42, 1.06)), V((0.21, yb + 0.58, 0.95)), V((0.2, yb + 0.72, 0.80)), V((0.2, yb + 0.8, 0.62))]
    for i in range(4):
        m.bone('c%d' % (i + 1), ch[i], 'c%d' % i if i else 'body'); chain(m, [ch[i], ch[i + 1]], 0.032, CHD, 'c%d' % (i + 1), mat=IR, w=0.32, step=0.062)
    m.bx(ch[4] + V((0, 0.0, -0.06)), (0.085, 0.03, 0.15), RED_, 'c4', mat=PW, bevel=0.014); m.lathe([(0, 0), (0.026, 0), (0.026, 0.07), (0, 0.07)], BR, 'c4', base=ch[4] + V((0, 0, -0.13)), axis=(0, 0, -1), n=8, mat=IR)
    # ---- a flag so the staff can see it coming. It did not help
    m.bone('flag', (-0.33, yb + 0.02, 1.14), 'body'); m.bone('flag2', (-0.33, yb + 0.02, 1.62), 'flag'); wire(m, [(-0.33, yb + 0.02, 0.8), (-0.33, yb + 0.02, 1.98)], 0.013, CHR, 'flag', n=5, mat=IR); m.ball((-0.33, yb + 0.02, 1.99), 0.03, BR, 'flag', mat=IR, sub=1)
    m.sheet(lambda u, v: (-0.33 + 0.004 * math.sin(u * 5), yb + 0.03 + u * 0.44, 1.95 - (0.06 * u) - 0.27 * v * (1 - 0.55 * u) - 0.1 * u * (1 - v)), 5, 2, 0.012, STICK, 'flag2', mat=PW, back=1.0, vc=lambda u, v: mix(STICK, C('#f08a1a'), 0.5 * u))
    for sd in (1, -1):
        words(m, Fr((-0.33 + sd * 0.014, yb + 0.2, 1.80), (0, 5 * sd, 90 * sd)), 'SALE', 0.1, SALED, 'flag2', PW, w=0.24, gap=0.22)
    # ---- legs: bent tube, a castor for each foot, and one of them is that castor
    for nm, sx, h, k, a in (('FL', 1, (0.25, -0.5, 0.60), (0.34, -0.70, 0.40), (0.33, -0.60, 0.13)), ('FR', -1, (0.25, -0.5, 0.60), (0.34, -0.70, 0.40), (0.33, -0.60, 0.13)),
                            ('BL', 1, (0.31, 0.34, 0.60), (0.42, 0.18, 0.39), (0.40, 0.44, 0.13)), ('BR', -1, (0.31, 0.34, 0.60), (0.42, 0.18, 0.39), (0.40, 0.44, 0.13))):
        q = lambda p: V((sx * p[0], p[1], p[2])); h, k, a = q(h), q(k), q(a)
        m.bone('leg' + nm, h, 'body'); m.bone('shin' + nm, k, 'leg' + nm); m.bone('w' + nm, a, 'shin' + nm)
        top = a + V((0, 0, 0.22))
        m.tube([h + V((0, 0, 0.02)), h.lerp(k, 0.5) + V((sx * 0.03, 0, 0.02)), k], [0.044, 0.05, 0.038], RED_ if 'F' in nm else CHR, 'leg' + nm, fuse=None, mat=IR if 'B' in nm else PW, n=6, sub=2)
        m.ball(k, 0.052, CHD, 'shin' + nm, mat=IR, sub=1); m.tube([k, k.lerp(top, 0.6) + V((0, 0, 0.01)), top], [0.034, 0.032, 0.032], CHR, 'shin' + nm, fuse=None, mat=IR, n=6, sub=1)
        tw = 24 if nm == 'FR' else 0
        sc(m, 'caster', Fr(a, (0, 0, tw)), {'': 'shin' + nm, 'wheel': 'w' + nm, 'hub': 'w' + nm}, {'': CHR, 'wheel': BLK, 'hub': RED_ if nm != 'FR' else STICK}, {'': IR, 'wheel': PW, 'hub': PW})
    wire(m, [(0.25, -0.5, 0.585), (0.31, 0.34, 0.555), (-0.31, 0.34, 0.555), (-0.25, -0.5, 0.585), (0.25, -0.5, 0.585)], 0.026, RED_, 'body', n=6, mat=PW)
    for sx in (1, -1):
        m.bx((sx * 0.30, yf - 0.02, 0.6), (0.09, 0.09, 0.09), RED_, 'body', mat=PW, bevel=0.025)
    # ---- not eaten yet
    LF = [U((0.02, 0.10, 1.195)), U((-0.10, 0.30, 1.23)), U((-0.20, 0.50, 1.33))]; m.tube(LF, [0.062, 0.07, 0.045], C('#d9973e'), 'lid', fuse=None, mat='srfw_skin', n=8, sub=2, thr=180); bd = (LF[0] - LF[1]).normalized()
    m.lathe([(0.06, 0.0), (0.066, 0.012), (0.045, 0.03), (0.03, 0.016), (0, 0.022)], C('#f6e2b4'), 'lid', base=LF[0], axis=bd, n=8, mat='srfw_skin')       # what is left of a loaf, bitten
    for i in range(3):
        p = LF[0].lerp(LF[2], 0.25 + 0.22 * i) + A @ V((0, 0, 0.066 + 0.004 * i)); m.bx(p, (0.085, 0.02, 0.016), C('#f3cf86'), 'lid', rot=(-10, 0, 10), mat='srfw_skin', bevel=0.004)
    sale(m, U((0.14, 0.36, 1.165)), A @ V((0.1, 0, 1)), 0.13, 'lid', up=(0, 1, 0), mat=PW); sale(m, U((hw(0.25) + 0.02, 0.22, 0.97)), (1, 0, 0), 0.1, 'lid', mat=PW, col=STICK, ink=SALED); sale(m, (-hw(-0.1) - 0.02, 0.1, 0.7), (-1, 0, 0), 0.09, 'body', mat=PW)

    W = lambda d: {'w' + k: R(d, 0, 0) for k in ('FL', 'FR', 'BL', 'BR')}
    lick = lambda t, a=6, n=1: {'t1': R(a * 0.4 * sn(t * n), 0, 0), 't2': R(a * 0.6 * sn(t * n, -0.1), 0, a * 0.5 * sn(t, 0.3)), 't3': R(a * sn(t * n, -0.2), 0, a * 0.8 * sn(t, 0.2)), 't4': R(a * 1.3 * sn(t * n, -0.3), 0, a * sn(t, 0.1))}
    tail = lambda t, a=6, n=1: {'c%d' % (i + 1): R(a * 0.5 * sn(t * n * 2, -0.1 * i), 0, a * sn(t * n, -0.12 * i)) for i in range(4)}
    blink = lambda k: {'browL': R(34 * k, 0, 0), 'browR': R(34 * k, 0, 0)}
    stalk = lambda a, h=0.0: {'stkL': R(a, 0, 0), 'stkR': R(a, 0, 0), **({'rodL': T(0, -0.03, h, 0, 0, 0), 'rodR': T(0, -0.03, h, 0, 0, 0)} if h else {})}
    look = lambda x: {'pupL': R(0, 0, x), 'pupR': R(0, 0, x)}
    def idle(t):                                                           # pants like a dog; the bad castor shivers
        p = {'body': T(0, 0, 0.008 * sn(t * 3), 1.0 * sn(t * 3, 0.2), 0, 2 * sn(t)), 'lid': R(5 * sn(t * 3), 0, 0), 'flag': R(3 * sn(t * 2), 4 * sn(t), 0), 'flag2': R(0, 0, 14 * sn(t * 2)), 'flap': R(3 + 3 * sn(t * 3, 0.1), 0, 0), 'shinFR': R(0, 0, 14 * sn(t * 14) * (bump(t, 0.1, 0.2, 0.34) + bump(t, 0.6, 0.72, 0.84))),
             'legFL': R(-20 * bump(t, 0.42, 0.47, 0.53) - 20 * bump(t, 0.53, 0.58, 0.64), 0, 0), 'shinFL': R(16 * bump(t, 0.42, 0.47, 0.53) + 16 * bump(t, 0.53, 0.58, 0.64), 0, 0)}
        return merge(p, lick(t, 7, 3), tail(t, 7), blink(bump(t, 0.3, 0.33, 0.37)), look(16 * (seg(t, 0.12, 0.16) - 2 * seg(t, 0.38, 0.42) + seg(t, 0.8, 0.84))))
    m.clip('idle', 2.6, idle, True)
    def move(t):                                                           # a trolley's gallop: front pair, back pair, everything rattles
        f = lambda ph: R(-26 * sn(t, ph), 0, 0); s = lambda ph: R(18 * sn(t, ph + 0.15), 0, 0)
        p = {'body': T(0.012 * sn(t * 3), 0, 0.035 + 0.045 * sn(t, 0.1), 7 * sn(t, 0.3), 2.5 * sn(t * 2), 2 * sn(t)), 'lid': R(-12 + 13 * sn(t * 2, 0.55), 0, 0), 'legFL': f(0.0), 'legFR': f(0.08), 'legBL': f(0.46), 'legBR': f(0.54), 'shinFL': s(0.0), 'shinFR': merge({'a': s(0.08)}, {'a': R(0, 0, 13 * sn(t * 5))})['a'], 'shinBL': s(0.46), 'shinBR': s(0.54),
             'flap': R(30 * abs(sn(t, 0.1)) ** 0.7, 0, 0), 'flag': R(-12 + 7 * sn(t, 0.2), 0, 0), 'flag2': R(0, 0, 12 * sn(t * 2))}
        return merge(p, W(1080 * t), {k: [v[0], v[1], v[2], v[3] - 6, v[4], v[5], 1, 1, 1] for k, v in lick(t, 16).items()}, {k: [0, 0, 0, v[3] - 9, 0, v[5], 1, 1, 1] for k, v in tail(t, 12).items()})
    m.clip('move', 0.52, move, True)
    REAR = {'body': T(0, 0.26, 0.10, -18, 0, 0), 'lid': R(-17, 0, 0), 'legFL': R(-34, 0, 0), 'legFR': R(-20, 0, 0), 'shinFL': R(30, 0, 0), 'shinFR': R(22, 0, 0), 'legBL': R(20, 0, 0), 'legBR': R(20, 0, 0), 't2': R(-18, 0, 0), 't3': R(-30, 0, 0), 't4': R(-30, 0, 0), 'flag': R(-16, 0, 0), 'flap': R(30, 0, 0), 'c1': R(20, 0, 0), **stalk(42, 0.15), **blink(-0.3)}
    CHOMP = {'body': T(0, -0.42, -0.02, 9, 0, 0), 'lid': R(11, 0, 0), 'legFL': R(16, 0, 0), 'legFR': R(12, 0, 0), 'legBL': R(-20, 0, 0), 'legBR': R(-26, 0, 0), 't2': R(-3, 0, 0), 't3': R(9, 0, 0), 't4': R(40, 0, 0), 'pupL': R(0, 0, -8), 'pupR': R(0, 0, 8), 'flag': R(26, 0, 0), 'c1': R(-24, 0, 0), 'c2': R(-24, 0, 0), **W(150), **stalk(-6), **blink(0.5)}
    m.clip('attack', 0.62, lambda t: seq(t, [(0, {}), (0.28, REAR, 'o'), (0.38, {**merge(CHOMP), 'lid': R(-38, 0, 0)}, 'I'), (0.44, CHOMP, 'I'), (0.475, {**CHOMP, 'lid': R(3, 0, 0)}, 'o'), (0.51, {**CHOMP, 'lid': R(10, 0, 0)}, 'I'), (0.61, {**CHOMP, 'lid': R(-26, 0, 0)}, 'o'), (0.69, {**CHOMP, 'lid': R(11, 0, 0)}, 'I'), (0.725, {**CHOMP, 'lid': R(4, 0, 0)}, 'o'), (0.76, {**CHOMP, 'lid': R(10, 0, 0)}, 'I'), (1, W(0))]), False)
    m.clip('hit', 0.36, lambda t: seq(t, [(0, {}), (0.2, {'body': T(0, 0.12, 0.02, -7, 9, -9), 'lid': R(20, 0, 0), 'legFL': R(-18, 0, 0), 'shinFR': R(0, 0, 40), 'flap': R(34, 0, 0), 'flag': R(-20, 14, 0), 't3': R(-30, 0, 20), **blink(1)}, 'o'), (0.5, {'body': T(0, 0.06, 0, -3, -4, 4), 'lid': R(-14, 0, 0), 'shinFR': R(0, 0, -30), 'flag': R(12, -10, 0)}), (1, {})]), False)
    def dead(t):                                                           # spins out, tips on its side; one wheel keeps going
        k = seg(t, 0.16, 0.5) ** 1.6; bo = bump(t, 0.5, 0.58, 0.68)
        p = {'body': pivot(m, (0, 86 * k - 7 * bo, 60 * seg(t, 0, 0.5)), tip=(0.38, 0, 0.0), to=(-0.2, 0, 0.12 * k), bone='body'), 'lid': R(-22 * bump(t, 0.05, 0.3, 0.55) + 10 * seg(t, 0.5, 0.62), 0, 0), 'flag': R(0, 18 * bump(t, 0.4, 0.55, 0.8), 0), 'wFR': R(900 * t * (1.4 - 0.7 * t), 0, 0), 'wBR': R(420 * seg(t, 0, 0.8), 0, 0), 'legFR': R(-16 * k, 0, 0), 'legBL': R(14 * k, 0, 0),
             't1': R(0, 0, 14 * k), 't2': R(0, 0, 24 * k), 't3': R(0, 0, 26 * k), 't4': R(0, 0, 20 * k), 'c1': R(20 * k, 0, 20 * k), 'c2': R(20 * k, 0, 10 * k), **blink(0.3 + 0.75 * seg(t, 0.55, 0.8))}
        return p
    m.clip('death', 1.3, dead, False)
    glow_clips(m, 'fire', dict(idle=lambda t: 0.9 + 0.06 * sn(t * 3), move=0.95, attack=lambda t: flare_up(t, 0.02, 0.28, 0.45, 0.9, 0.9, 1.25), hit=0.8, death=lambda t: 0.9 - 0.65 * seg(t, 0.5, 0.95)), rest=0.9)
    glow_clips(m, 'lampF', dict(idle=lambda t: 0.62 + 0.08 * sn(t * 3), move=0.7, attack=lambda t: flare_up(t, 0.02, 0.28, 0.5, 0.95, 0.62, 1.4), hit=0.5, death=lambda t: 0.62 * (1 - seg(t, 0.5, 0.95))))


r_side = lambda sx: 'L' if sx > 0 else 'R'


def _curve(P_, v):
    v = max(0.0, min(0.9999, v)) * (len(P_) - 1); i = int(v); t = v - i; p0, p1, p2, p3 = P_[max(0, i - 1)], P_[i], P_[i + 1], P_[min(len(P_) - 1, i + 2)]
    return 0.5 * ((2 * p1) + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3)


def _nrm(P_, v, x=(1, 0, 0)):
    d = _curve(P_, min(1, v + 0.01)) - _curve(P_, max(0, v - 0.01)); n = V(x).cross(d).normalized()
    return n if n.z > -0.2 or True else -n


def _tw(bones, s):
    s = max(0.0, min(len(bones) - 1.0, s)); i = min(int(s), len(bones) - 2); k = s - i
    return {bones[i]: 1 - k, bones[i + 1]: k} if 0.02 < k < 0.98 else {bones[i + int(round(k))]: 1.0}


# ------------------------------------------------------------------ mon_clearance_mannequin

def jerks(t, keys, snap=0.05):
    """Hold, snap, hold: the way a thing moves that should not. keys = [(time, pose)], each pose held till the next."""
    out = [(keys[0][0], keys[0][1])]
    for (a, p), (b_, q) in zip(keys, keys[1:]):
        out += [(b_, p), (b_ + snap, q, 'b')]
    return seq(t, out)


def stutter(m, clip, n, share=0.42):
    """Play a finished clip in n snatches with a dead stop after each."""
    d, fn, loop = m.clips[clip]

    def f(t):
        k = t * n; i = math.floor(k + 1e-9); return fn(((i + ease(min(1.0, (k - i) / share))) / n) % 1.0 if t < 1 else fn(1.0 % 1.0) and 0.0)
    m.clips[clip] = (d, f, loop)


def hand3(m, c, d, palm, s, col, bone, group, mat, thumb=1, curl=(0.1, 0.25, 0.4, 0.55), spread=0.3, long=1.0, thin=1.0):
    """An open hand: d the way the fingers point, palm the way it faces, each finger curled by its own share."""
    d = V(d).normalized(); p = V(palm); p = (p - d * p.dot(d)).normalized(); w = d.cross(p); c = V(c)
    m.ell(c, (s * 0.5, s * 0.24, s * 0.62), col, bone, rot=frame_zy(d, p), fuse=group, mat=mat)
    for i, k in enumerate(curl):
        x = (i - 1.5) * 0.3 * s; o = c + d * s * 0.42 + w * x; e = (d + w * (i - 1.5) * spread * 0.5).normalized(); L = s * long * (1.1, 1.25, 1.18, 0.92)[i]
        m.tube([o, o + e * L * 0.5 + p * k * s * 0.12, o + e * L * (1 - 0.35 * k) + p * k * s * 0.75], [s * 0.17 * thin, s * 0.145 * thin, s * 0.09 * thin], col, bone, fuse=group, mat=mat, n=6, sub=2)
    m.tube([c - w * thumb * s * 0.35 - d * s * 0.2, c - w * thumb * s * 0.75 + d * s * 0.25 + p * s * 0.1, c - w * thumb * s * 0.8 + d * s * 0.7 + p * s * 0.25], [s * 0.19, s * 0.16, s * 0.1], col, bone, fuse=group, mat=mat, n=6, sub=2)


def grip_(m, c, grip, out, s, col, bone, mat):
    """A shop dummy's hand closed on something: four moulded fingers, each its own piece, with a dark line between them."""
    c, g = V(c), V(grip).normalized(); o = V(out) - g * V(out).dot(g); o.normalize(); w = g.cross(o); dk = dark(col, 0.45)
    m.ell(c - o * s * 0.12, (s * 0.56, s * 0.56, s * 0.86), dk, bone, rot=frame_zy(g, o), fuse=None, mat=mat, sub=1)
    m.bx(c - o * s * 0.42 - w * s * 0.05, (s * 1.02, s * 0.62, s * 1.72), col, bone, rot=frame_zy(g, o), mat=mat, bevel=s * 0.2)      # the back of the hand
    for i in range(4):
        z = (i - 1.5) * s * 0.46; k = (0.94, 1.0, 0.98, 0.88)[i]
        m.tube([c + g * z + (o * math.cos(rad(a)) + w * math.sin(rad(a))) * s * 0.80 * k for a in (-78, -22, 34, 86, 128)], [s * 0.235, s * 0.24, s * 0.235, s * 0.22, s * 0.16], col, bone, fuse=None, mat=mat, n=6, sub=1)
    m.tube([c - o * s * 0.3 - w * s * 0.62 + g * s * 0.35, c + o * s * 0.35 - w * s * 0.86 + g * s * 0.95, c + o * s * 0.92 - w * s * 0.1 + g * s * 1.02], [s * 0.27, s * 0.25, s * 0.18], col, bone, fuse=None, mat=mat, n=6, sub=1)


@model('mon_clearance_mannequin', tris=9000, size=2.4)
def mon_clearance_mannequin(m):
    b(m); m.slim = True
    IV = C('#e4e4da'); IVD = C('#a9a79c'); JT = C('#3b3a44'); STL = C('#aab4c0'); WIG = C('#4d7268'); WIGD = C('#1c302f'); DR = C('#8d7ba8'); DRD = C('#5a4a72'); GLUE = C('#c9b26a'); CRK = C('#4a474c'); VOID = C('#1a1418'); RD = C('#d9201c')
    M_ = 'srfw_glass'; I_ = 'srfw_iron'; PW = 'srfw_paint_worn'; m.alias = {'srfw_leather': I_, 'gloss': M_, 'srfw_brass': I_, 'srfw_canvas': 'srfw_cloth', 'srfw_paper': 'srfw_paint_worn'}; m.noise = 0.04; m.hue = 0.03; m.cool = 0.16; m.dirt = (C('#3f3a3c'), 0.95, 0.78)
    r = skeleton(m, H=2.36, hip=0.515, hunch=-1, y0=0.03, sh_w=0.322, sh_drop=0.03, hip_w=0.132, stance=1.45, knee=0.045, neck=0.16, head_r=0.17, head_fwd=0.02, ua=0.36, fa=0.34, hand=0.15, chest_at=0.33, ankle=0.17, ball=0.11, heel=0.02,
                 armR=dict(spread=30, swing=8, elbow=104, twist=16), armL=dict(spread=20, swing=0, elbow=10), turn=6)
    HO = V((0, 0.02, 2.035)); m.bones['head'] = (HO.copy(), 'chest'); hs = 1.12; Hz = lambda x, y, z: HO + V((x, y, z)) * hs
    WG = Hz(0.185, 0.045, 0.13); m.bone('wig', WG, 'head'); m.bone('lampF', Hz(-0.03, -0.14, 0.18), 'head')
    age = lambda c0: (lambda p, u, v: mix(mix(c0, C('#d9cba6'), 0.35 * (1 - seg(p[2], 1.15, 1.95))), C('#6d5f63'), 0.72 * (1 - seg(p[2], 0.12, 1.05))))      # one quiet ivory, and the floor it has stood on for years climbing up it
    # ---- the torso: a moulded shell with nothing in it
    G2 = lambda u, v, u0, v0, su, sv: math.exp(-((((u - u0 + 0.5) % 1 - 0.5) / su) ** 2) - ((v - v0) / sv) ** 2)
    tor = Loft((0, 0.03, 1.50), (0, 0, 1), [(0.0, 0.092, 0.08, 0.078), (0.035, 0.115, 0.096, 0.092), (0.11, 0.158, 0.122, 0.115), (0.20, 0.21, 0.138, 0.138), (0.285, 0.256, 0.13, 0.138), (0.35, 0.272, 0.104, 0.12), (0.385, 0.232, 0.08, 0.09), (0.405, 0.085, 0.06, 0.062)], e=0.86,
               bump=lambda u, v: 0.055 * (G2(u, v, 0.11, 0.52, 0.075, 0.13) + G2(u, v, -0.11, 0.52, 0.075, 0.13)) - 0.012 * G2(u, v, 0, 0.6, 0.035, 0.3) + 0.014 * (G2(u, v, 0.4, 0.62, 0.07, 0.16) + G2(u, v, 0.6, 0.62, 0.07, 0.16)) - 0.014 * G2(u, v, 0.5, 0.5, 0.04, 0.4))
    tor.skin(m, 20, 11, IV, 'chest', M_, vc=age(IV), ends=(None, None), lip=0.84, deep=0.05)

    # the pelvis, hip sockets and the pole it turns on
    pel = Loft((0, 0.03, 1.075), (0, 0, 1), [(0.0, 0.035, 0.062, 0.07), (0.045, 0.075, 0.105, 0.115), (0.10, 0.142, 0.122, 0.142), (0.155, 0.172, 0.122, 0.14), (0.215, 0.158, 0.114, 0.118), (0.27, 0.122, 0.096, 0.094), (0.30, 0.10, 0.084, 0.08)], e=0.9)
    pel.skin(m, 16, 6, IV, 'body', M_, vc=age(IV)); m.lathe([(0.03, 0), (0.03, 0.22)], STL, 'body', base=(0, 0.03, 1.33), n=8, mat=I_); m.lathe([(0.0, -0.05), (0.045, -0.045), (0.066, -0.015), (0.07, 0.0), (0.066, 0.015), (0.045, 0.045), (0, 0.05)], JT, 'body', base=(0, 0.03, 1.437), n=12, mat=I_, thr=80)
    for z in (1.372, 1.497):
        m.lathe([(0.0, 0), (0.062, 0), (0.062, 0.016), (0, 0.018)], STL, 'body' if z < 1.4 else 'chest', base=(0, 0.03, z - 0.012), n=12, mat=I_)
    # neck: a separate plug, with a collar of daylight
    nk = Loft((0, 0.028, 1.918), (0, 0, 1), [(0, 0.058, 0.056, 0.056), (0.05, 0.05, 0.049, 0.05), (0.09, 0.05, 0.05, 0.05)]); nk.skin(m, 10, 2, IV, 'chest', M_); m.lathe([(0.036, 0), (0.036, 0.16)], STL, 'chest', base=(0, 0.028, 1.88), n=8, mat=I_); m.lathe([(0, 0), (0.046, 0.008), (0.05, 0.022), (0.044, 0.036), (0, 0.044)], JT, 'chest', base=(0, 0.026, 2.012), n=10, mat=I_)
    # ---- the head: an egg with a jaw and no opinion
    hd = Loft(HO, (0, 0, 1), [(0.012, 0.045, 0.045, 0.05, 0.0), (0.03, 0.074, 0.062, 0.068, 0.028), (0.085, 0.099, 0.1, 0.105, 0.022), (0.16, 0.122, 0.128, 0.142, 0.01), (0.235, 0.128, 0.13, 0.152, 0.0), (0.295, 0.108, 0.108, 0.128, -0.006), (0.332, 0.066, 0.066, 0.08, -0.01), (0.345, 0.0, 0.0, 0.0, -0.012)], s=hs, e=0.94,
              bump=lambda u, v: 0.02 * G2(u, v, 0, 0.42, 0.035, 0.09) - 0.016 * (G2(u, v, 0.1, 0.52, 0.05, 0.05) + G2(u, v, -0.1, 0.52, 0.05, 0.05)))
    hd.skin(m, 16, 11, IV, 'head', M_, vc=age(IV), ends=(None, 'x'))
    hd.line(m, [(0.25, 0.34 + 0.06 * i) for i in range(11)], 0.012, CRK, 'head', M_, taper=False); hd.line(m, [(-0.25, 0.34 + 0.06 * i) for i in range(11)], 0.012, CRK, 'head', M_, taper=False)       # the two halves of the mould
    hd.line(m, [(-0.13, 0.93), (-0.1, 0.87), (-0.135, 0.82), (-0.11, 0.76), (-0.15, 0.70), (-0.14, 0.64)], 0.014, CRK, 'head', M_); hd.line(m, [(-0.135, 0.82), (-0.18, 0.79), (-0.2, 0.74)], 0.009, CRK, 'head', M_)
    hole(m, hd.map(0.42, 0.80, 20), 0.066, 0.05, 'head', M_, seed=3); hd.line(m, [(0.42, 0.72), (0.47, 0.6), (0.44, 0.48), (0.5, 0.36)], 0.014, CRK, 'head', M_); hd.line(m, [(0.36, 0.84), (0.28, 0.8), (0.24, 0.7)], 0.011, CRK, 'head', M_); hd.line(m, [(0.5, 0.86), (0.62, 0.9), (0.72, 0.84)], 0.011, CRK, 'head', M_)
    # somebody has priced it. The price looks at you
    F = Fr(Hz(0.0, -0.153, 0.182), frame_zy((0.05, -1, 0.24), (0, 0, 1)).to_4x4()); RF, RC, XC = 0.186, 0.085, 0.122; PS = rad(-13)
    def face(x, y):                                                        # round in front, and past the cheekbones it turns in and lies on them
        s_ = math.copysign(1, x); a = min(abs(x), XC); b_ = abs(x) - a; t0_ = s_ * a / RF + PS; t1_ = t0_ + s_ * b_ / RC; X_ = RF * math.sin(t0_) + s_ * RC * (math.sin(s_ * t1_) - math.sin(s_ * t0_)); Z_ = RF * (math.cos(t0_) - 1) + RC * (math.cos(t1_) - math.cos(t0_)); bw = -0.8 * min(0, y + 0.07) ** 2 - 1.5 * max(0, y - 0.07) ** 2
        return F.p(X_, y, Z_ + bw), F.d(math.sin(t1_), 0, math.cos(t1_)).normalized()
    sh_ = [face(0.285 * (1.0 if i % 2 else 0.8) * math.cos(math.tau * i / 22 + rad(4)), 0.285 * (1.0 if i % 2 else 0.8) * math.sin(math.tau * i / 22 + rad(4))) for i in range(22)]; c_ = [face(0.62 * 0.285 * math.cos(math.tau * i / 22), 0.62 * 0.285 * math.sin(math.tau * i / 22)) for i in range(22)]      # the dark behind the paper
    vs = [p_ + n_ * 0.004 for p_, n_ in sh_ + c_]; fs = [[i, (i + 1) % 22, 22 + (i + 1) % 22, 22 + i] for i in range(22)]
    if (vs[1] - vs[0]).cross(vs[22] - vs[0]).dot(sh_[0][1]) < 0:
        fs = [f[::-1] for f in fs]
    raw(m, vs, fs, C('#2a1418'), 'head', 'srfw_paint_worn', thr=180)
    sticker(m, face, 0.262, 'head', col=RD, k=11, peel=42, eyes=True, off=0.016, rot=4, lift=0.6, eo=0.56)                    # wrapped round the front and one temple, so one % eye looks out sideways
    # ---- the wig got as far as one strip of tape
    g = m.group('wig', voxel=0.015, tris=560, smooth=2); W = Fr(WG, (-10, 78, 0))
    m.ell(W.p(0, 0, 0.0), (0.125, 0.135, 0.05), WIG, 'wig', rot=W.r(), fuse=g, mat='srfw_cloth')
    for y_, z_, L, r_, sw in ((-0.09, 0.02, 0.24, 0.034, -0.03), (-0.03, -0.05, 0.40, 0.045, 0.01), (0.05, -0.05, 0.33, 0.04, 0.05), (0.11, 0.02, 0.44, 0.036, 0.09)):      # matted, and thinner every season
        p = WG + V((0.015, y_, z_)); m.tube([p, p + V((0.03, sw * 0.3, -L * 0.3)), p + V((0.012, sw, -L * 0.7)), p + V((0.03, sw * 1.5, -L))], [r_, r_ * 1.15, r_ * 0.8, r_ * 0.2], WIG, 'wig', fuse=g, mat='srfw_cloth', n=7)
    m.sculpt(g, s_folds(WG, 13, 0.017, WG.z + 0.2, WG.z - 0.4, seed=3)); m.paint(WG + V((0.05, 0, 0.09)), (0.12, 0.16, 0.08), C('#8fae98'), 0.6, group=g); m.paint(WG + V((0.0, 0.03, -0.33)), (0.4, 0.4, 0.22), WIGD, 0.9, group=g); m.paint(WG + V((0.05, -0.05, -0.1)), (0.09, 0.07, 0.07), C('#6b5236'), 0.7, group=g)
    TP = C('#c9b98a'); q0 = hd.at(0.20, 0.90) + hd.n(0.20, 0.90) * 0.006; q1 = hd.at(0.23, 0.74) + hd.n(0.23, 0.74) * 0.02; q2 = WG + V((0.075, -0.005, 0.06)); q3 = WG + V((0.085, 0.0, -0.05)); wd = V((0, 0.032, 0.004))
    for sd in (1, -1):
        for bn, pp in (('head', (q0, q1, q2)), ('wig', (q2, q3))):
            vs = [q + V((0.004 * sd, 0, 0)) + wd * k for q in pp for k in (1, -1)]; fs = [[2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2] for i in range(len(pp) - 1)]
            if (vs[1] - vs[0]).cross(vs[2] - vs[0]).dot(V((sd, 0, 0.3 * sd))) < 0:
                fs = [f[::-1] for f in fs]
            raw(m, vs, fs, TP, bn, M_, vc=[light(TP, 0.3), TP] * len(pp), thr=60)
    # ---- limbs: hollow shells strung on ball joints, with daylight between them
    AS = [(0.0, 0.048, 0.048, 0.05), (0.05, 0.06, 0.058, 0.062), (0.13, 0.06, 0.056, 0.058), (0.21, 0.05, 0.048, 0.048), (0.24, 0.045, 0.044, 0.044)]; FS = [(0.0, 0.044, 0.044, 0.044), (0.045, 0.054, 0.052, 0.054), (0.12, 0.05, 0.046, 0.047), (0.2, 0.037, 0.033, 0.034), (0.235, 0.033, 0.03, 0.031)]
    fat = lambda S, k: [(q[0],) + tuple(x * k for x in q[1:]) for q in S]; AS, FA = fat(AS, 1.14), fat(FS, 1.14)
    def shell_(a, b_, g0, secs, bone, s=1.0, nu=10, front=(0, -1, 0), jag=0.0, bumpf=None):
        d = (V(b_) - V(a)).normalized(); L = Loft(V(a) + d * g0, d, secs, front=front, s=s, bump=bumpf); L.skin(m, nu, len(secs) + 1, IV, bone, M_, vc=age(IV), jag=jag, lip=0.76, deep=0.05 * s); return L
    def joint(p, r_, d, bone, rod=0.0, r2=0.02):
        m.lathe([(0, -r_), (r_ * 0.62, -r_ * 0.78), (r_ * 0.97, -r_ * 0.24), (r_ * 0.97, r_ * 0.24), (r_ * 0.62, r_ * 0.78), (0, r_)], JT, bone, base=p, axis=d, n=7, mat=I_, thr=180)
        if rod:
            m.cone(V(p) - V(d) * rod, V(p) + V(d) * rod, r2, r2, STL, bone, n=7, mat=I_, cap=False)
    d1, d2 = r.d1[-1], r.d2[-1]; joint(r.sh[-1], 0.074, d1, 'armR'); m.cone(r.sh[-1], r.sh[-1] + d1 * 0.11, 0.024, 0.024, STL, 'armR', n=7, mat=I_, cap=False); joint(r.el[-1], 0.054, d1, 'foreR'); m.cone(r.el[-1] - d1 * 0.09, r.el[-1], 0.018, 0.018, STL, 'armR', n=7, mat=I_, cap=False); m.cone(r.el[-1], r.el[-1] + d2 * 0.09, 0.018, 0.018, STL, 'foreR', n=7, mat=I_, cap=False); joint(r.wr[-1], 0.036, d2, 'foreR', 0.05, 0.014)
    ua = shell_(r.sh[-1], r.el[-1], 0.066, AS, 'armR'); fa = shell_(r.el[-1], r.wr[-1], 0.056, FA, 'foreR')
    ua.line(m, [(0.25, 0.05 + 0.1 * i) for i in range(10)], 0.008, IVD, 'armR', M_, taper=False)
    TH = [(0.0, 0.074, 0.074, 0.08), (0.05, 0.097, 0.094, 0.104), (0.15, 0.1, 0.098, 0.104), (0.28, 0.08, 0.082, 0.08), (0.35, 0.065, 0.068, 0.064), (0.375, 0.058, 0.06, 0.056)]; CA = [(0.0, 0.054, 0.056, 0.052), (0.04, 0.062, 0.062, 0.062), (0.13, 0.068, 0.056, 0.084), (0.26, 0.05, 0.043, 0.056), (0.36, 0.036, 0.036, 0.036), (0.385, 0.034, 0.034, 0.034)]; TH, CA = fat(TH, 1.13), fat(CA, 1.15); thigh, calf = {}, {}
    for sx in (1, -1):
        nm = r.side(sx); hj, kn, an = r.hj[sx], r.kn[sx], r.an[sx]; d = (kn - hj).normalized(); e = (an - kn).normalized()
        joint(hj + V((sx * 0.0, 0, -0.01)), 0.084, d, 'leg' + nm, 0.12, 0.026); joint(kn, 0.064, d, 'shin' + nm); m.cone(kn - d * 0.1, kn, 0.022, 0.022, STL, 'leg' + nm, n=7, mat=I_, cap=False); m.cone(kn, kn + e * 0.1, 0.022, 0.022, STL, 'shin' + nm, n=7, mat=I_, cap=False); joint(an, 0.038, e, 'foot' + nm, 0.05, 0.015)
        T_ = thigh[sx] = shell_(hj, kn, 0.076, TH, 'leg' + nm, nu=10); K_ = calf[sx] = shell_(kn, an, 0.066, CA, 'shin' + nm, nu=10)
        T_.line(m, [(0.25 * sx, 0.04 + 0.1 * i) for i in range(10)], 0.009, IVD, 'leg' + nm, M_, taper=False)
        g = m.group('feet', voxel=0.012, tris=380, smooth=3); q = lambda x, y, z: V((an.x + sx * x, an.y + y, z))
        m.tube([q(0, 0.015, 0.145), q(0.0, -0.06, 0.09), q(0.004, -0.13, 0.042), q(0.006, -0.19, 0.027)], [0.04, 0.047, 0.041, 0.024], IV, 'foot' + nm, fuse=g, mat=M_, n=8); m.cap(q(0, 0.03, 0.12), q(0, 0.035, 0.1), 0.037, 0.033, IV, 'foot' + nm, fuse=g, mat=M_); m.lathe([(0.02, 0), (0.013, 0.09)], RD, 'foot' + nm, base=q(0, 0.038, 0.0), axis=(0, 0, 1), n=6, mat=M_)
    thigh[-1].line(m, [(-0.04, 0.55), (0.0, 0.42), (-0.05, 0.32), (0.0, 0.2)], 0.013, CRK, 'legR', M_)
    hole(m, thigh[-1].map(-0.03, 0.80, 4), 0.056, 0.080, 'legR', M_, seed=8, rod=STL)                                        # one great break over the knee: what is inside a mannequin is nothing
    # ---- still on its stand
    a = r.an[-1]; bs = V((a.x, a.y - 0.05, 0)); m.lathe([(0, 0.0), (0.315, 0.0), (0.32, 0.016), (0.296, 0.038), (0.08, 0.05), (0.06, 0.08), (0, 0.08)], STL, 'footR', base=bs, n=18, mat=I_, thr=40)
    m.tube([bs + V((0, 0.16, 0.02)), a + V((0, 0.13, 0.12)), a + V((0, 0.105, 0.4))], [0.016, 0.016, 0.016], STL, 'shinR', fuse=None, mat=I_, n=6, sub=1); m.lathe([(0.085, 0), (0.092, 0.012), (0.085, 0.024)], STL, 'shinR', base=a + V((0, 0.02, 0.36)), n=12, mat=I_)
    # ---- the right one sits in its socket: a cup on a neck out of the chest, and the ball a third of the way into it
    so = r.sh[-1]; ax = (so - V((-0.17, 0.03, so.z - 0.035))).normalized(); cb = so - ax * 0.030; m.lathe([(0.052, -0.10), (0.060, -0.055), (0.086, -0.030), (0.093, -0.004), (0.086, 0.008), (0.074, 0.002), (0.066, -0.02), (0.03, -0.05)], IV, 'chest', base=cb, axis=ax, n=12, mat=M_, thr=40)
    m.lathe([(0.0815, -0.0095), (0.0865, 0.0085)], CRK, 'chest', base=cb, axis=ax, n=12, mat=M_); m.cone(so - ax * 0.12, so, 0.024, 0.024, STL, 'chest', n=6, mat=I_, cap=False)
    # ---- the left arm is out of its own ...
    p = V((0.242, 0.03, 1.853)); R0 = [(0.076, 0.0), (0.088, 0.02), (0.082, 0.034), (0.062, 0.03), (0.05, -0.02), (0, -0.045)]
    m.lathe(R0, IV, 'chest', base=p, axis=(1, 0, 0.12), n=12, mat=M_, thr=40); m.lathe([(0.066, 0.022), (0.05, -0.016), (0, -0.04)], VOID, 'chest', base=p + V((0.003, 0, 0)), axis=(1, 0, 0.12), n=12, mat=I_)
    m.lathe([(0.024, -0.04), (0.024, 0.09), (0.04, 0.094), (0.04, 0.116), (0, 0.12)], STL, 'chest', base=p, axis=(1, 0, 0.12), n=8, mat=I_)
    for i, (u, v) in enumerate(((0.16, 0.78), (0.21, 0.6), (0.31, 0.72))):
        tor.line(m, [(0.24, 0.8), (0.5 * (0.24 + u) + 0.012, 0.5 * (0.8 + v) + 0.01), (u, v), (u + (u - 0.24) * 0.5, v - 0.07)], 0.013, CRK, 'chest', M_)
    # ---- ... no, that one belonged to somebody else: it has the wrist, and the broken shoulder is the business end
    hc = r.hc[-1]; k = 1.32; G = V((-0.16, 0.56, 0.82)).normalized(); f1 = (G + V((-0.10, 0.22, 0.02))).normalized(); grip_(m, hc, G, d2, 0.104, IV, 'foreR', M_); m.bone('club', hc, 'foreR'); GLV = C('#c8152f'); GLD = C('#5a0a1c'); TAN = C('#b5794a'); TAND = C('#6b3f28')
    L1 = 0.33; e0 = hc + G * (L1 + 0.02); FC = Loft(e0 - G * 0.03, -G, [(h * L1 / 0.235, a, c, d_) for h, a, c, d_ in FS], s=1.0, bump=lambda u, v: 0.004 * math.sin(v * 38 + 3 * math.sin(math.tau * u))); FC.S = [(s_[0], s_[1] * 1.3, s_[2] * 1.3, s_[3] * 1.3, 0.0) for s_ in FC.S]
    glv = lambda p_, u, v: mix(mix(GLV, GLD, max(0, 0.55 * math.sin(v * 38 + 3 * math.sin(math.tau * u)))), C('#ff6a78'), 0.35 * max(0, -math.sin(v * 38 + 3 * math.sin(math.tau * u)))); FC.skin(m, 10, 9, GLV, 'club', 'srfw_cloth', vc=glv, lip=0.7, deep=0.03)
    m.lathe([(0, -0.075), (0.05, -0.062), (0.074, -0.02), (0.076, 0.02), (0.052, 0.064), (0, 0.076)], GLV, 'club', base=e0, axis=(G + f1).normalized(), n=9, mat='srfw_cloth', thr=180)
    Lu = 0.40; s1 = e0 + f1 * (Lu + 0.03); CL = Loft(s1, -f1, [(0.0, 0.090, 0.090, 0.092), (0.07, 0.096, 0.094, 0.096), (0.16, 0.084, 0.082, 0.084), (0.28, 0.070, 0.068, 0.070), (Lu, 0.064, 0.062, 0.064)]); CL.skin(m, 12, 7, TAN, 'club', PW, vc=lambda p_, u, v: mix(C('#f2dfc0'), mix(TAN, TAND, 0.35 * v + 0.3 * max(0, math.sin(u * 19 + v * 9))), min(1, v * 7)), jag=0.075, lip=0.72, deep=0.12)
    CL.wrap(m, 0, 1, 0.80, 1.0, 12, 1, 0.010, GLV, 'club', 'srfw_cloth', vc=lambda u, v: mix(GLV, GLD, 0.5 * (int(u * 12) % 2))); CL.wrap(m, 0, 1, 0.73, 0.80, 12, 1, 0.014, light(GLV, 0.35), 'club', 'srfw_cloth')
    m.lathe([(0.03, -0.12), (0.03, 0.135), (0.062, 0.14), (0.062, 0.178), (0, 0.184)], STL, 'club', base=s1, axis=f1, n=9, mat=I_)                       # the steel peg it was torn off with
    for u, v in ((0.02, 0.05), (0.36, 0.06), (0.7, 0.04)):
        CL.line(m, [(u, v), (u + 0.05, v + 0.12), (u - 0.01, v + 0.2), (u + 0.04, v + 0.33)], 0.015, C('#3a2418'), 'club', PW)
    CL.wrap(m, 0, 1, 0.36, 0.66, 12, 1, 0.008, STICK, 'club', PW)
    for u in (0.02, 0.52):
        mp = CL.map(u, 0.51, 90)
        for q in glyphs('-70%', 0.078, w=0.24, gap=0.2):
            poly_on(m, mp, q, 0.0105, SALED, 'club', PW)
    w0 = hc - G * 0.055; hand3(m, w0 - G * 0.09, -G + V((0, -0.05, -0.35)), (0.2, 0.9, 0.2), 0.128, GLV, 'club', 'hand2', 'srfw_cloth', curl=(0.35, 0.5, 0.45, 0.6), spread=0.4, long=1.15); m.group('hand2', voxel=0.012, tris=440)
    # ---- last year's number: only the skirt is left of it, and that has let go of one hip
    top = V((0, 0.03, 1.315)); m.bone('drape', (-0.24, 0.16, 1.0), 'body'); m.bone('drape2', (-0.33, 0.25, 0.74), 'drape'); rs = random.Random(9); tth = [rs.random() for _ in range(29)]
    lng = lambda u: math.exp(-((-8 + 296 * u - 142) / 40) ** 2)                                                          # one clear mass, and on one side it goes on down to the ankle
    def waist(a, dz, off=0.016):                                           # where the band lies on the pelvis: up on the right hip, down on the left
        z = 1.262 - 0.05 * math.cos(a + 0.35) + dz; u = 0.25 + a / math.tau; p_ = pel.at(u % 1.0, max(0.0, min(1.0, pel_v(z)))); n_ = V((p_.x, (p_.y - 0.03), 0)).normalized(); return V((p_.x, p_.y, z)) + n_ * off
    def pel_v(z):
        lo, hi = 0.0, 1.0
        for _ in range(18):
            q = 0.5 * (lo + hi); lo, hi = (q, hi) if pel.sec(q)[0] < z - 1.075 else (lo, q)
        return lo
    def skf(u, v):
        a = rad(-8 + 296 * u); T_ = lng(u); f = math.sin(6 * a + 1.1 * math.sin(2 * a)); e = v ** 0.8; q = 0.03 * v * f; L = (0.37 + 0.48 * T_) * (1 - 0.24 * tth[int(round(u * 28))] * (v > 0.99))
        w_ = waist(a, 0.0); fr_ = 0.045 * math.exp(-((math.degrees(a) - 215) / 50) ** 2); return V((w_[0] + ((0.13 + 0.05 * T_ + fr_) * e + q) * math.cos(a), w_[1] + ((0.13 + 0.10 * T_ + fr_) * e + q) * math.sin(a), w_[2] - L * v))
    def skc(u, v):
        a = rad(-8 + 296 * u); f = math.sin(6 * a + 1.1 * math.sin(2 * a)); c = mix(C('#9a7cc8'), DRD, 0.75 * v); c = mix(c, C('#2a1c42'), 0.8 * max(0, -f) * min(1, v * 2)); c = mix(c, C('#c9b2ea'), 0.4 * max(0, f) ** 2 * (1 - 0.5 * v)); return mix(c, C('#c9b2ea'), 0.4) if v > 0.99 else c
    def sk_w(u, v):
        T_ = lng(u) * min(1, max(0, (v - 0.25) / 0.35)); b0_ = coat_w(split=0.3, k=0.75)(math.cos(rad(-8 + 296 * u)) * 0.25, v); lo = max(0, (v - 0.6) / 0.4); w = {k_: q * (1 - T_) for k_, q in b0_.items()}; w['drape'] = T_ * (1 - lo); w['drape2'] = T_ * lo; return {k_: q for k_, q in w.items() if q > 0.01}
    m.sheet(skf, 28, 5, 0.016, DR, 'body', mat='srfw_cloth', wfn=sk_w, thr=60, back=0.45, flip=True, vc=skc)
    BR = ((0.012, 0.034), (0.026, 0.038), (0.036, 0.022), (0.036, -0.020), (0.024, -0.034), (0.012, -0.030)); nb = 22      # the band, folded over itself: all the way round, tight
    vs = [waist(math.tau * i / nb, dz + 0.004 * math.sin(3 * math.tau * i / nb), o_) for o_, dz in BR for i in range(nb)]; fs = [[j * nb + i, j * nb + (i + 1) % nb, (j + 1) * nb + (i + 1) % nb, (j + 1) * nb + i] for j in range(len(BR) - 1) for i in range(nb)]
    if (vs[fs[2 * nb][1]] - vs[fs[2 * nb][0]]).cross(vs[fs[2 * nb][3]] - vs[fs[2 * nb][0]]).dot(V((1, 0, 0))) < 0:
        fs = [f[::-1] for f in fs]
    raw(m, vs, fs, DR, 'body', 'srfw_cloth', vc=[c_ for c_ in (C('#6b539a'), C('#c9b2ea'), C('#b79fdf'), C('#8f74bf'), C('#4a3a66'), C('#2a1c42')) for _ in range(nb)], thr=50)
    for dg, v_, a_ in ((74, 0.14, 20), (108, 0.24, -30)):                  # what holds it up
        x, y, z = skf((dg + 8) / 296, v_) + V((0, 0.012, 0)); m.torus((x, y, z), 0.026, 0.0055, C('#e6c04a'), 'body', rot=(80, 0, a_), mat=I_, n=6, m=3); m.bx((x, y + 0.008, z - 0.026), (0.055, 0.012, 0.012), C('#e6c04a'), 'body', rot=(0, a_ * 0.4, 0), mat=I_, bevel=0)
    # ---- reduced, reduced again, and again
    sticker(m, tor.map(-0.065, 0.63, -8), 0.145, 'chest', col=RD, k=9, peel=215, off=0.018); pass
    sticker(m, tor.map(0.5, 0.62, 10), 0.165, 'chest', col=RD, k=10, peel=40, off=0.016); sticker(m, thigh[1].map(0.05, 0.34, -12), 0.135, 'legL', col=RD, k=9, peel=150, off=0.01); sticker(m, ua.map(0.3, 0.45, 60), 0.088, 'armR', col=RD, k=8, off=0.008)
    # the tag it came with, on a string from the peg where the arm was
    t0 = p + V((0.105, 0, -0.01)); tm = t0 + V((0, 0, -0.19)); t1 = t0 + V((0, 0, -0.37)); m.bone('tag', t0, 'chest'); m.bone('tagm', tm, 'tag'); m.bone('tag2', t1, 'tagm'); m.torus(t0, 0.036, 0.008, RD, 'tag', rot=(0, 90, 0), mat='srfw_cloth', n=8, m=4); m.cone(t0 - V((0, 0, 0.03)), tm, 0.0085, 0.0085, RD, 'tag', n=4, mat='srfw_cloth', cap=False); m.cone(tm + V((0, 0, 0.006)), t1, 0.0085, 0.0085, RD, 'tagm', n=4, mat='srfw_cloth', cap=False); m.lathe([(0, -0.02), (0.017, 0), (0, 0.02)], RD, 'tagm', base=tm, n=6, mat='srfw_cloth')
    K = Fr(t1, (0, 0, 16)); m.fin([K.p(x, 0, z) for x, z in ((-0.032, 0.0), (0.032, 0.0), (0.112, -0.06), (0.112, -0.34), (-0.112, -0.34), (-0.112, -0.06))], 0.016, STICK, 'tag2', mat=PW)
    for s_ in (1, -1):
        Q_ = Fr(K.p(0, -0.0095 * s_, -0.2), (0, 0, 16 + (0 if s_ > 0 else 180))); mp = flat(Q_); poly_on(m, mp, [(-0.096, -0.124), (0.096, -0.124), (0.096, 0.108), (-0.096, 0.108)], 0.0, RD, 'tag2', PW)
        for q in glyphs('-70', 0.098, w=0.25, gap=0.17):                                                                    # two lines, the right way up when it hangs
            poly_on(m, lambda x, y: mp(x - 0.004, y + 0.047), q, 0.002, PAPERW, 'tag2', PW)
        poly_on(m, mp, [(-0.040, -0.112), (-0.014, -0.112), (0.040, -0.020), (0.014, -0.020)], 0.002, PAPERW, 'tag2', PW)
        for dx, dy in ((-0.052, -0.042), (0.052, -0.090)):
            poly_on(m, mp, [(dx + 0.027 * math.cos(math.tau * i / 8 + 0.39), dy + 0.027 * math.sin(math.tau * i / 8 + 0.39)) for i in range(8)], 0.002, PAPERW, 'tag2', PW); poly_on(m, mp, [(dx + 0.010 * math.cos(math.tau * i / 4), dy + 0.010 * math.sin(math.tau * i / 4)) for i in range(4)], 0.0035, RD, 'tag2', PW)

    # ---- hips one way, chest the other, the empty shoulder dropped, the price on one side: a pose somebody arranged and then regretted
    ST_ = {'body': T(0.05, 0.02, -0.055, 9, 6, 20), 'chest': R(20, 11, -36), 'head': R(-24, -44, 14), 'tag': R(-14, -14, 0), 'wig': R(12, 0, 0), 'armR': R(-8, -12, 0), 'club': R(-50, 14, 0)}     # the other arm lies back over the shoulder like a bat
    tag = lambda t, a=10, n=1: {'tag': R(a * sn(t * n, -0.12), a * 0.6 * sn(t * n, 0.1), 0), 'tag2': R(a * 0.9 * sn(t * n, -0.3), 0, a * 1.4 * sn(t * n, -0.2))}
    def tremble(t, k=1.0):
        return {'head': R(0, 1.2 * k * sn(t * 17), 0), 'club': R(1.5 * k * sn(t * 15), 0, 0)}
    P1 = {'head': R(2, 70, -6), 'body': T(-0.02, 0, 0, 0, -3, 0), 'chest': R(0, 0, 8)}
    P2 = {'head': R(6, 16, 30), 'body': T(-0.09, 0, -0.01, 0, -12, -34), 'chest': R(4, -14, 60), 'armR': R(-14, 0, 0), 'club': R(30, 0, 0)}
    P3 = {'head': R(-12, 2, -16), 'chest': R(12, 6, -10), 'armR': R(-30, 10, 0), 'foreR': R(14, 0, 0), 'club': R(-22, 0, 0)}
    m.clip('idle', 4.2, lambda t: legs(m, merge(ST_, jerks(t, [(0, {}), (0.17, P1), (0.29, {**P1, 'head': R(2, 8, -6)}), (0.45, P2), (0.57, {**P2, 'head': R(6, 74, 30)}), (0.74, P3), (0.93, {})], 0.02), tremble(t, bump(t, 0.45, 0.5, 0.74)), tag(t, 6, 3), {'wig': R(4 * sn(t * 3), 3 * sn(t * 2), 0), 'drape': R(3 * sn(t * 3), 0, 3 * sn(t * 2)), 'drape2': R(5 * sn(t * 3, -0.15), 0, 4 * sn(t * 2, -0.1))})), True)
    # one good leg lunges; the one on the stand is hauled after it. Everything above the waist arrives late and all at once
    def up(t):
        A = {'chest': R(16, 4, 20), 'head': R(-22, -34, -16), 'armR': R(-6, 0, 0), 'club': R(6, 0, 0)}; B_ = {'chest': R(24, 12, -28), 'head': R(-26, 20, 22), 'armR': R(6, 0, 0), 'club': R(-8, 0, 0)}
        A['drape'] = R(20, 0, 6); B_['drape'] = R(34, 0, -8); A['drape2'] = R(16, 0, 8); B_['drape2'] = R(30, 0, -10)
        c = math.cos(math.tau * t); j = jerks(t, [(0, A), (0.2, merge(A, {'head': R(0, 40, 0), 'chest': R(4, 0, -8)})), (0.46, B_), (0.70, merge(B_, {'head': R(0, -46, 0), 'chest': R(-4, 0, 8)})), (0.94, A)], 0.06)
        return merge({'body': T(0.05 + 0.03 * math.cos(math.tau * (t - 0.25)), 0, -0.05 + 0.03 * math.cos(2 * math.tau * (t - 0.22)), 13 + 3 * sn(t * 2), 6 * math.cos(math.tau * (t - 0.25)), -12 * c), 'wig': R(16 + 9 * sn(t * 2, -0.1), 8 * sn(t), 0)}, j, tag(t, 26, 1), {'armR': R(-8, -12, 0), 'club': R(-50, 14, 0), 'tag': R(24, 0, 0), 'tag2': R(14, 0, 0)})
    stride(m, 0.56, 1.0, 0.5, 0.2, up, per={'L': dict(toe=30, heel=8), 'R': dict(lift=0.05, toe=16, heel=0, stance=0.54, step=0.92)})
    N_ = {'body': T(-0.05, -0.02, 0.055, -9, -6, -20), 'chest': R(-20, -11, 36), 'head': R(24, 44, -14), 'armR': R(8, 12, 0), 'club': R(50, -14, 0)}                         # takes the idle stance out of a pose
    GO = merge(N_, {'body': T(0, 0.04, -0.04, 0, 0, -10), 'chest': R(0, 0, -26), 'head': R(-2, -24, 26), 'armR': R(-26, 10, 0), 'club': R(-14, 0, 0)})
    WIND = merge(N_, {'body': T(-0.02, 0.14, -0.05, -8, 0, -26), 'chest': R(-14, 8, -50), 'head': R(2, -30, 66), 'armR': R(-64, 34, 0), 'foreR': R(6, 0, 0), 'club': R(-34, 0, 0), 'tag': R(-26, 0, 0), '@R': T(0, 0.02, 0), '@L': T(0, -0.06, 0)})
    HIT = merge(N_, {'body': T(0.04, -0.3, -0.16, 16, 0, 26), 'chest': R(20, 0, 50), 'head': R(-34, -18, -66), 'armR': R(-20, -26, 0), 'foreR': R(52, 0, 0), 'club': R(92, 0, 0), '@L': T(0, -0.46, 0), 'tag': R(50, 0, 0), 'tag2': R(30, 0, 0), 'wig': R(40, 0, 0), 'drape': R(26, 0, 14), 'drape2': R(34, 0, 0)})
    m.clip('attack', 0.68, lambda t: legs(m, merge(ST_, seq(t, [(0, {}), (0.07, GO, 'o'), (0.13, GO), (0.21, WIND, 'o'), (0.39, WIND), (0.47, HIT, 'I'), (0.74, HIT), (0.82, {}, 'o'), (1, {})]))), False)
    TW = {'body': T(0, 0.12, -0.03, -12, 0, 8), 'chest': R(-22, -10, 20), 'head': R(4, 30, -8), 'wig': R(50, 0, 0), 'armR': R(-20, 26, 0), 'club': R(-20, 0, 0), 'drape': R(-20, 0, 20), 'drape2': R(-24, 0, 0), 'tag': R(-60, 0, 0), 'tag2': R(-30, 0, 0), '@L': T(0, 0.12, 0)}
    m.clip('hit', 0.38, lambda t: legs(m, merge(ST_, seq(t, [(0, {}), (0.14, TW, 'o'), (0.36, TW), (0.42, {**TW, 'head': R(-4, 78, 0), 'wig': R(-20, 0, 0)}), (0.58, {**TW, 'head': R(-4, 78, 0), 'tag': R(30, 0, 0)}), (0.75, {'body': T(0, 0.04, 0)}, 'o'), (1, {})]))), False)
    # the tag hangs from the world, not from the shoulder: it is told how far from upright it may be, and the string whips after it
    def hang(clip, sw):
        d_, fn, loop = m.clips[clip]

        def f(t):
            q = dict(fn(t)); x, y, yaw, l1, l2, tw = sw(t); e = (_wm(m, q, 'chest').to_3x3().inverted() @ Euler((rad(max(-50, min(50, x))), rad(y), rad(yaw)), 'XYZ').to_matrix()).to_euler('XYZ')
            q['tag'] = R(*(math.degrees(k_) for k_ in e)); q['tagm'] = R(l1, 0, tw * 0.4); q['tag2'] = R(l2, 0, tw); return q
        m.clips[clip] = (d_, f, loop)
    hang('idle', lambda t: (3 + 5 * sn(t * 3), -11 + 3 * sn(t * 3, 0.2), 14, 4 * sn(t * 3, -0.12), 6 * sn(t * 3, -0.22), 16 * sn(t * 2)))
    hang('move', lambda t: (24 + 13 * sn(t * 2), -14 + 7 * sn(t), 10, -9 + 15 * sn(t * 2, -0.14), -12 + 24 * sn(t * 2, -0.26), 38 * sn(t, 0.1)))
    hang('attack', lambda t: ((-30 * seg(t, 0.08, 0.21) * (1 - seg(t, 0.40, 0.47)) + 46 * seg(t, 0.41, 0.50) * (1 - seg(t, 0.62, 0.80)) - 18 * bump(t, 0.74, 0.86, 1.0)), -13, 12, -14 * bump(t, 0.1, 0.2, 0.4) + 30 * bump(t, 0.47, 0.56, 0.72), -20 * bump(t, 0.14, 0.24, 0.44) + 46 * bump(t, 0.5, 0.6, 0.78), 60 * bump(t, 0.44, 0.6, 0.95)))
    hang('hit', lambda t: (-44 * bump(t, 0.0, 0.16, 0.46) + 24 * bump(t, 0.44, 0.62, 0.95), -14, 12, -20 * bump(t, 0.05, 0.24, 0.5), -34 * bump(t, 0.1, 0.32, 0.6) + 20 * bump(t, 0.55, 0.75, 1.0), 70 * bump(t, 0.05, 0.35, 0.95)))
    from mon_things import fall_apart
    lie = lambda a, b_: tuple(math.degrees(x) for x in V(a).normalized().rotation_difference(V(b_).normalized()).to_euler('XYZ'))
    fall_apart(m, {'body': ((0.05, 0.12, 0.17), (84, 0, 24), 0.0), 'chest': ((-0.14, -0.42, 0.0), (-78, 0, -30), 0.05), 'head': ((0.62, -0.62, 0.04), (-84, 0, -24), 0.12), 'wig': ((0.98, -0.30, -0.02), (0, -78, 40), 0.2), 'armR': ((-0.55, -0.36, 0.0), (86, 0, 70), 0.08), 'foreR': ((-0.84, -0.3, -0.05), lie(r.d2[-1], (-0.75, -0.6, 0.03)), 0.12), 'club': ((-0.62, -0.95, 0.0), (-50, 0, -70), 0.14),
                    'legL': ((0.38, 0.05, 0.11), (86, 0, 70), 0.03), 'shinL': ((0.80, 0.42, 0.08), (86, 0, 10), 0.09), 'legR': ((-0.3, 0.3, 0.11), (86, 0, -50), 0.02), 'tag2': ((0.1, -0.95, 0.02), (90, 0, 20), 0.16)}, dur=1.25, wobble='chest')
    glow_clips(m, 'lampF', dict(idle=0.6, move=0.7, attack=lambda t: flare_up(t, 0.05, 0.2, 0.55, 0.9, 0.6, 1.3), hit=0.5, death=lambda t: 0.6 * (1 - 0.7 * bump(t, 0.6, 0.66, 0.72)) * (1 - seg(t, 0.78, 0.95))))


# ------------------------------------------------------------------ mon_bargain_fiend

def c_red(c):
    return c[0] > 0.3 and c[1] < 0.2


def carrier(m, base, d, out, L, w, col, col2, bone, seed=1, kind='stripe', mat='srfw_paper', hb=None):
    """A thin plastic carrier bag blown out like a feather: crimped where it is held, two torn handles at the far end."""
    base, d = V(base), V(d).normalized(); n = V(out); n = (n - d * n.dot(d)).normalized(); s_ = d.cross(n); rnd = random.Random(seed); ph = rnd.uniform(0, 6)
    wd = lambda v: w * (0.16 + 0.84 * min(1, v * 2.3) ** 0.7) * (1 - 0.06 * v)
    P_ = lambda u, v, k: base + d * L * v + s_ * (u - 0.5) * wd(v) + n * (k * 0.24 * w * math.sin(math.pi * u) ** 0.7 * math.sin(math.pi * min(1, v * 0.94 + 0.06)) + 0.026 * (1 if int(round(u * 6)) % 2 else -1) * min(1, v * 2) - 0.16 * L * v * v)       # long creases, all from where it is held

    tear = [rnd.uniform(0.0, 0.11) for _ in range(7)]

    thru, rim_ = (C('#a81c16'), C('#e2583a')) if c_red(col) else (C('#b98412'), C('#eec24a')) if col is STICK else (C('#a89c8c'), C('#dccdb0'))      # the back is seen with the light of its face coming through the plastic

    def vc(u, v, c, sd=1):
        if sd < 0:                                                         # the back is what the player sees going past: thin plastic, a warm rim down every pleat
            q = mix(rim_, thru, 0.25 + 0.2 * math.sin(u * 9 + ph)) if int(round(u * 6)) % 2 else dark(thru, 0.62); return tuple(0.80 * x * (0.35 + 0.65 * min(1, v * 1.7)) for x in mix(q, dark(thru, 0.45), 0.7 * min(1, max(0, (v - 0.72) / 0.28))))
        k = (1.16 if int(round(u * 6)) % 2 else 0.74) + 0.06 * math.sin(u * 9 + ph); d_ = min(1, max(0, (v - 0.62) / 0.38)) ** 1.4; return tuple(min(1, x * k * (0.5 + 0.5 * min(1, v * 2.4))) for x in mix(c, C('#4a3826'), 0.62 * d_ * (0.75 + 0.25 * math.sin(u * 23 + ph))))
    cuts = [(0, 0.3, col), (0.3, 0.64, col), (0.64, 1, col)] if kind != 'plain' else [(0, 0.28, col), (0.28, 0.5, col), (0.5, 1, col)]
    pt = lambda u, v, v0, v1, k: P_(u, v0 + (v1 - v0) * v - (tear[int(round(u * 6))] if v1 == 1 and v == 1 else 0), k)
    for v0, v1, c in cuts:
        lit(m, [pt(i / 6, j, v0, v1, -1) for i in range(7) for j in (0, 1)], [[2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1] for i in range(6)], [vc(i / 6, v0 + (v1 - v0) * j, c, -1) for i in range(7) for j in (0, 1)], bone, out=-n)
    for k in (1,):
        for v0, v1, c in cuts:
            shell(m, lambda u, v: P_(u, v0 + (v1 - v0) * v - (tear[int(round(u * 6))] if v1 == 1 and v == 1 else 0), k), 6, 1, n * k, c, bone, mat=mat, thr=70, vc=lambda u, v: vc(u, v0 + (v1 - v0) * v, c, k))
    def on(u, v, k, o=0.013):                                              # a point of print, lying in the creases as the facets do
        v0, v1 = next((a, b_) for a, b_, _ in cuts if v <= b_ + 1e-6); u0 = min(5, int(u * 6)) / 6; g = lambda v_: P_(u0, v_, k).lerp(P_(u0 + 1 / 6, v_, k), (u - u0) * 6); return g(v0).lerp(g(v1), (v - v0) / (v1 - v0)) + n * (k * o)
    if hb:                                                                 # one print on each back
        cv, W2, rd = 0.71, wd(0.71), 0.118; ex = s_.z; ey = d.z; l_ = math.hypot(ex, ey) or 1; up_ = (ex / l_, ey / l_); rt = (up_[1], -up_[0])      # (across, along) the bag: which way is up in the world, whichever way the bag points
        if (s_ * rt[0] + d * rt[1]).dot((-n).cross(V((0, 0, 1)))) > 0:
            rt = (-rt[0], -rt[1])
        def bit(pts, c, o):                                                # a flat shape in metres, cut along the creases or it would sink into them
            q = [(0.5 + (x * rt[0] + y * up_[0]) / W2, cv + (x * rt[1] + y * up_[1]) / L) for x, y in pts]
            for i in range(6):
                g = q
                for lim, sg in ((i / 6, 1), ((i + 1) / 6, -1)):
                    h = []
                    for (ua, va), (ub, vb) in zip(g, g[1:] + g[:1]):
                        a, b_ = (ua - lim) * sg, (ub - lim) * sg
                        if a >= 0:
                            h.append((ua, va))
                        if (a > 1e-9 and b_ < -1e-9) or (a < -1e-9 and b_ > 1e-9):
                            k = a / (a - b_); h.append((ua + (ub - ua) * k, va + (vb - va) * k))
                    g = h
                    if not g:
                        break
                if len(g) > 2 and max(p[0] for p in g) - min(p[0] for p in g) > 1e-3:
                    lit(m, [on(min(u, (i + 1) / 6 - 1e-6), v, -1, o) for u, v in g], [list(range(len(g)))], [c] * len(g), bone, out=-n)
        pr = C("#e0a020") if c_red(col) else C("#b41810"); fc_ = C('#2a0608') if c_red(col) else C('#f0dcb0')
    if hb and kind == 'mark':                                              # what it cost
        bit([((0.128 if i % 2 else 0.098) * math.cos(math.tau * i / 16), (0.128 if i % 2 else 0.098) * math.sin(math.tau * i / 16)) for i in range(16)], pr, 0.014); bit([(-0.046, -0.062), (-0.020, -0.062), (0.046, 0.062), (0.020, 0.062)], fc_, 0.024)
        for x, y in ((-0.042, 0.036), (0.042, -0.036)):
            bit([(x + 0.021 * math.cos(math.tau * i / 6), y + 0.021 * math.sin(math.tau * i / 6)) for i in range(6)], fc_, 0.024)
    elif hb:                                                               # HAVE A NICE DAY, it says, with its face
        bit([(rd * math.cos(math.tau * i / 10), rd * math.sin(math.tau * i / 10)) for i in range(10)], pr, 0.014)
        for x in (-0.040, 0.040):
            bit([(x - 0.014, 0.008), (x + 0.014, 0.008), (x + 0.014, 0.056), (x - 0.014, 0.056)], fc_, 0.024)
        f = lambda x: -0.058 + 6.5 * x * x
        for a, b_ in ((-0.078, -0.03), (-0.03, 0.03), (0.03, 0.078)):
            bit([(a, f(a) - 0.010), (b_, f(b_) - 0.010), (b_, f(b_) + 0.012), (a, f(a) + 0.012)], fc_, 0.024)
    if hb:
        m.bone(hb, P_(0.5, 1, 0) - d * 0.03, bone)
    for j, (a, b_) in enumerate(((0.06, 0.34), (0.66, 0.94))):
        q0, q1 = P_(a, 1, 0), P_(b_, 1, 0); dr = (d + n * rnd.uniform(-0.75, 0.75) + s_ * rnd.uniform(-0.5, 0.5)).normalized(); hh_ = 0.15 * rnd.uniform(0.85, 1.35); sw = (q1 - q0) * 0.5; mid = (q0 + q1) * 0.5
        lp = [q0 - d * 0.02, mid - sw * 0.95 + dr * hh_ * 0.6, mid - sw * 0.35 + dr * hh_, mid + sw * 0.42 + dr * hh_ * 0.96, mid + sw * 0.95 + dr * hh_ * 0.5, q1 - d * 0.02]
        if hb and j == (hb[-1] in '13') and hb not in ('hndL0', 'hndR2'):    # the other one gave way in the car park
            continue
        m.tube(lp, [0.02] + [0.017] * (len(lp) - 2) + [0.02 if len(lp) > 4 else 0.004], light(dark(col, 0.86), 0.06), hb or bone, fuse=None, mat=mat, n=5, sub=1)
    return P_


@model('mon_bargain_fiend', tris=9000, size=1.9)
def mon_bargain_fiend(m):
    b(m); m.slim = True
    SK = C('#b8aa76'); SKD = C('#5f5a3c'); RAW = C('#b84a38'); PJ = C('#7d8c9c'); PJD = C('#414e63'); SHAD = C('#5d4c5e'); PP = 'srfw_paper'; BG = 'srfw_paper'; HATR = C('#d3262a'); HATW = C('#f3ece0'); GOLDC = C('#ffc21e'); PINK = C('#f08fb4'); VOID = C('#1a0f12')
    m.alias = {'srfw_cloth': 'srfw_canvas', 'srfw_fur': 'srfw_canvas', 'gloss': 'srfw_bone', 'srfw_leather': 'srfw_canvas'}; m.dirt = (C('#5a4c40'), 0.35, 0.4); m.cavity = 0.46; S1 = 'srfw_skin'
    r = skeleton(m, H=1.88, hip=0.457, hunch=33, y0=0.19, sh_w=0.225, sh_drop=0.05, hip_w=0.132, stance=1.80, knee=0.10, neck=-0.05, head_r=0.21, head_fwd=0.22, ua=0.5, fa=0.52, hand=0.15,
                 armR=dict(spread=33, swing=16, elbow=30, twist=6), armL=dict(spread=38, swing=44, elbow=62, twist=26), turn=14)
    for sx in (1, -1):                                                     # shins longer than the thighs: it grew in the queue
        k_ = r.hj[sx].lerp(r.an[sx], 0.445) + V((sx * 0.02, -0.10, 0)); r.kn[sx] = k_; m.bones['shin' + r.side(sx)] = (k_, 'leg' + r.side(sx))
    Q, Hc, S, Pc = r.Q, r.Hc, r.S, r.Pc; m.bone('handR', r.wr[-1], 'foreR'); GRN = C('#59614a'); DRT = C('#5f4a36'); VEIN = mix(SK, C('#6f7f66'), 0.55)
    m.bone('jaw', Hc + V((0, -0.02, -0.06)), 'head'); m.bone('bob', Hc + V((0.03, 0.12, 0.3)), 'head')
    g = m.group('skin', voxel=0.0135, tris=2500, smooth=4)
    # ---- ribs, and a stomach that has been queuing since Tuesday
    m.ell(Q(0.74, 0.03), (0.2, 0.155, 0.225), SK, 'chest', rot=(33, 0, 0), fuse=g, mat=S1); m.tube([Q(-0.02), Q(0.14, 0.005), Q(0.30, 0.03), Q(0.44, 0.03), Q(0.58, 0.01)], [0.140, 0.118, 0.076, 0.080, 0.112], SK, 'body', fuse=g, mat=S1, n=12); m.ell(Q(0.96, 0.02), (0.235, 0.09, 0.075), SK, 'chest', fuse=g, mat=S1); m.ell(Pc, (0.150, 0.11, 0.11), SK, 'body', fuse=g, mat=S1)
    RG = []; m.sculpt(g, s_bulge(Q(0.32, -0.10), (0.12, 0.09, 0.11), -0.022))                                                    # a stomach that is not there any more
    for sx in (1, -1):                                                     # hip bones: all that holds its trousers up
        m.ell(Q(0.155, -0.035, sx * 0.118), (0.040, 0.066, 0.046), SK, 'body', rot=(20, sx * 24, sx * -28), fuse=g, mat=S1); m.paint(Q(0.19, -0.05, sx * 0.125), (0.05, 0.06, 0.04), C('#c98a62'), 0.55, group=g); m.paint(Q(0.21, -0.06, sx * 0.05), (0.05, 0.05, 0.07), GRN, 0.8, group=g)
    for sx in (1, -1):                                                     # collar bones you could hang a coat on
        m.tube([Q(0.97, -0.115, sx * 0.025), Q(1.0, -0.115, sx * 0.11), S + V((sx * 0.2, -0.02, 0.0))], [0.022, 0.019, 0.026], SK, 'chest', fuse=g, mat=S1, n=7)
    for i in range(5):
        k = 0.88 - 0.1 * i
        for sx in (1, -1):
            gp = [Q(k + 0.05, -0.16, sx * 0.03), Q(k, -0.13, sx * 0.13), Q(k + 0.04, 0.0, sx * 0.2), Q(k + 0.1, 0.13, sx * 0.13)]; m.sculpt(g, s_groove(gp, 0.022, 0.044)); RG.append(gp)
    for i in range(8):
        p = Q(0.12 + 0.12 * i, 0.12 + 0.05 * math.sin(math.pi * (0.12 + 0.12 * i))); m.ell(p, (0.026, 0.034, 0.028), SK, 'chest' if i > 2 else 'body', fuse=g, mat=S1, sub=1)
    m.paint(Q(0.9, 0.1), (0.3, 0.12, 0.2), light(SK, 0.3), 0.4, group=g); m.paint(Q(0.7, -0.14), (0.2, 0.1, 0.24), light(SK, 0.4), 0.5, group=g); m.paint(Q(0.33, -0.06), (0.17, 0.13, 0.15), GRN, 0.9, group=g); m.paint(Q(0.36, 0.0), (0.2, 0.2, 0.12), dark(GRN, 0.8), 0.5, group=g)
    for gp in RG:
        for a, b_ in zip(gp, gp[1:]):
            for k in (0.0, 0.33, 0.66):
                m.paint(a.lerp(b_, k), 0.03, dark(GRN, 0.72), 0.95, group=g)
    for sx in (1, -1):
        m.paint(Q(0.93, -0.12, sx * 0.09), (0.09, 0.05, 0.028), dark(GRN, 0.75), 0.85, group=g)
    # ---- the head: all eyes and all teeth
    m.tube([Q(0.96, 0.02), S.lerp(Hc, 0.45) + V((0, 0.05, -0.02)), Hc + V((0, 0.07, -0.04))], [0.075, 0.056, 0.076], SK, 'chest', fuse=g, mat=S1, n=9); m.paint(S.lerp(Hc, 0.42) + V((0, -0.02, -0.04)), (0.12, 0.11, 0.10), GRN, 0.85, group=g)
    for sx in (1, -1):                                                     # two cords in the neck
        m.tube([Q(0.99, -0.10, sx * 0.03), S.lerp(Hc, 0.4) + V((sx * 0.045, -0.02, -0.06)), Hc + V((sx * 0.075, 0.03, -0.09))], [0.017, 0.015, 0.018], SK, 'chest', fuse=g, mat=S1, n=6)
    m.ell(Hc + V((0, 0.03, 0.055)), (0.185, 0.2, 0.18), SK, 'head', fuse=g, mat=S1); m.ell(Hc + V((0, -0.1, -0.03)), (0.15, 0.12, 0.09), SK, 'head', fuse=g, mat=S1); m.cap(Hc + V((0, -0.19, 0.03)), Hc + V((0, -0.245, -0.012)), 0.026, 0.034, RAW, 'head', fuse=g, mat=S1)
    for sx in (1, -1):
        m.ell(Hc + V((sx * 0.195, 0.03, 0.0)), (0.022, 0.05, 0.08), SK, 'head', rot=(0, sx * 24, 0), fuse=g, mat=S1, sub=1); m.sculpt(g, s_bulge(Hc + V((sx * 0.095, -0.2, 0.075)), (0.075, 0.09, 0.075), -0.05)); m.paint(Hc + V((sx * 0.095, -0.17, 0.07)), (0.115, 0.1, 0.105), C('#5a2c3c'), 0.85, group=g); m.paint(Hc + V((sx * 0.215, 0.03, 0.0)), (0.035, 0.07, 0.10), RAW, 0.85, group=g); m.paint(Hc + V((sx * 0.13, -0.12, -0.05)), (0.06, 0.07, 0.05), GRN, 0.75, group=g); m.sculpt(g, s_bulge(Hc + V((sx * 0.14, -0.12, -0.05)), (0.06, 0.07, 0.04), -0.025))
        c = Hc + V((sx * 0.092, -0.165, 0.078)); d = V((sx * 0.14, -1, 0.3)).normalized(); R_ = 0.086 if sx > 0 else 0.07
        en = 'eye' + r.side(sx); m.bone(en, c, 'head'); EF = frame_zy(d, (0, 0, 1)); m.lathe([(R_ * 0.93, 0), (R_ * 0.8, R_ * 0.47), (R_ * 0.46, R_ * 0.81), (0, R_ * 0.93)], C('#6e6470'), 'head', base=c, axis=d, n=11, mat=S1)      # what is left when the offer has ended
        for qx, qy in ((1, 1), (1, -1), (-1, 1), (-1, -1)):
            a_ = V((qx, qy, 0)) * 0.44 * R_; t_ = V((-qy, qx, 0)) * 0.1 * R_; quad(m, [c + EF @ p_ for p_ in (V((0, 0, R_ * 0.955)) + t_, V((0, 0, R_ * 0.955)) - t_, a_ - t_ + V((0, 0, R_ * 0.76)), a_ + t_ + V((0, 0, R_ * 0.76)))], d, VOID, 'head', S1)
        shine_eye(m, c, d, R_, en, (C('#c8400a'), C('#ffb41a'), C('#fff4ac')), look=d + V((-sx * 0.14, 0, -0.08)), pa=21 if sx > 0 else 25, n=18, veins=5, seed=4 + sx, shade=0.5)
        eyelid(m, c, d + V((0, 0, 0.12)), R_, mix(SK, C('#8a5a52'), 0.3), 'head', S1, low=40 if sx > 0 else 30, tilt=sx * 13, edge=C('#8f4038'))      # lids of their own, a finger clear of the eye
        eyelid(m, c, d + V((0, 0, -0.15)), R_, mix(SK, C('#7a4656'), 0.45), 'head', S1, low=52, tilt=180, edge=C('#8a2f36'), n=8)       # bags under its eyes, too
    m.bone('lampF', Hc + V((0, -0.24, 0.08)), 'head')
    g2 = m.group('jaw', voxel=0.012, tris=420); J = Hc + V((0, -0.03, -0.115))
    m.tube([J + V((0.135, 0.07, 0.04)), J + V((0.13, -0.08, -0.03)), J + V((0, -0.185, -0.06)), J + V((-0.13, -0.08, -0.03)), J + V((-0.135, 0.07, 0.04))], [0.034, 0.044, 0.056, 0.044, 0.034], SK, 'jaw', fuse=g2, mat=S1, n=8); m.ell(J + V((0, -0.05, -0.05)), (0.11, 0.12, 0.03), C('#6e2030'), 'jaw', fuse=g2, mat=S1)
    m.ell(Hc + V((0, -0.08, -0.095)), (0.12, 0.12, 0.045), VOID, 'head', mat=S1, fuse=None, sub=1)
    for i in range(9):                                                     # too many, all different
        a = rad(-78 + 156 * i / 8); x, y = 0.128 * math.sin(a), -0.02 - 0.17 * math.cos(a); j = (i * 7) % 5
        m.bx(Hc + V((x, y - 0.012, -0.112 - 0.008 * j)), (0.032, 0.02, 0.07 + 0.012 * j), mix(TOOTH, C('#d8b850'), 0.12 * j), 'head', rot=(8, 0, math.degrees(a)), mat='srfw_bone', bevel=0.007)
        if i < 8:
            a += rad(10); m.bx(J + V((0.122 * math.sin(a), 0.0 - 0.17 * math.cos(a), 0.012 + 0.006 * j)), (0.03, 0.02, 0.062), mix(TOOTH, C('#c8a040'), 0.15 * j), 'jaw', rot=(-8, 0, math.degrees(a)), mat='srfw_bone', bevel=0)
    # ---- the hat of the faithful: this week's flyer, folded
    m.bones['bob'] = (Hc + V((0.02, 0.1, 0.38)), 'head'); H = Fr(Hc + V((0, 0.035, 0.085)), (-13, 6, 0)); PRT = mix(PAPERW, C('#e8dcae'), 0.3)
    pq = lambda x, e: math.copysign(abs(x) ** e, x)
    def cone_(u, v):                                                       # creased left and right, open at the bottom
        a = math.tau * u; k = 1 - v; return H.p(0.238 * k ** 0.9 * pq(math.cos(a), 0.9), (0.212 * k ** 1.25 + 0.012) * pq(math.sin(a), 1.25), 0.34 * v)
    m.sheet(cone_, 16, 4, 0.014, PRT, 'head', mat=PP, closed=True, thr=50, back=0.5, flip=False, vc=lambda u, v: mix(PRT, C('#c8b888'), 0.35 * abs(math.cos(math.tau * u)) ** 6 + 0.3 * (int(round(u * 16)) % 4 == 1) + 0.22 * (abs(v - 0.5) < 0.1)))
    def brim(u, v, o=0.0):
        a = math.tau * u; s_ = abs(math.sin(a)); return H.p((0.25 + 0.05 * v + o) * pq(math.cos(a), 0.85), (0.226 + 0.035 * v + o) * pq(math.sin(a), 1.2), -0.015 + (0.10 + 0.075 * s_ ** 1.5) * v)
    m.sheet(brim, 20, 2, 0.014, HATR, 'head', mat=PP, closed=True, thr=50, back=0.7, flip=False, vc=lambda u, v: HATR if v < 0.9 else light(HATR, 0.35))
    fr_ = lambda x, z: brim(0.75 + x * 0.55, z, 0.012); bn_ = lambda x, y: (fr_(x, 0.52 + y / 0.17), H.d(0, -1, 0.15))
    for q in glyphs('SALE', 0.105, w=0.24, gap=0.22):
        poly_on(m, bn_, q, 0.0, PAPERW, 'head', PP)
    for sg in (1, -1):                                                     # small print, and a price you cannot argue with
        for i, (x0, x1, z) in enumerate(((-0.13, -0.03, 0.40), (-0.12, -0.05, 0.49), (0.04, 0.13, 0.42), (-0.05, 0.05, 0.66))):
            f_ = lambda x, z: cone_((0.75 if sg < 0 else 0.25) + sg * -x / 0.24 * -0.16 * sg / max(0.3, 1 - z), z) + H.d(0, 0.013 * sg, 0.004); q = [f_(x0, z), f_(x1, z), f_(x1, z + 0.045), f_(x0, z + 0.045)]; quad(m, q, H.d(0, sg, 0.3), C('#4a5a8a') if i % 2 else SALE, 'head', PP)
    pk = cone_(0.75, 0.50) + H.d(0, -0.016, 0.004); sticker(m, lambda x, y: (pk + H.d(x, y * 0.5, y * 0.87), H.d(0, -0.87, 0.5)), 0.085, 'head', col=STICK, ink=SALED, edge=SALED, k=8, mat=PP, off=0.012, rot=-12)
    m.sheet(lambda u, v: H.p(0.02 + 0.09 * (u - 0.5) + 0.05 * v, 0.01 + 0.02 * math.sin(v * 5), 0.31 + 0.13 * v), 2, 3, 0.01, HATR, 'bob', mat=PP, back=0.8, vc=lambda u, v: mix(HATR, STICK, v))          # a corner that would not stay folded
    for i in range(9):                                                     # hair, some
        a = rad(-10 + 200 * i / 8); p = H.p(0.2 * math.cos(a), 0.2 * math.sin(a), -0.03); m.tube([p, p + V((0.035 * math.cos(a), 0.05, -0.1)), p + V((0.05 * math.cos(a) + 0.015 * (i % 3 - 1), 0.05, -0.2 - 0.03 * (i % 3)))], [0.017, 0.012, 0.003], C('#4c3a2c'), 'head', fuse=None, mat='srfw_canvas', n=3, sub=1)
    # ---- arms, grown for the top shelf
    for sx in (1, -1):
        nm = r.side(sx); sh, el, wr, d1, d2 = r.sh[sx], r.el[sx], r.wr[sx], r.d1[sx], r.d2[sx]
        m.ell(sh, (0.075, 0.075, 0.075), SK, 'arm' + nm, fuse=g, mat=S1); m.tube([sh, sh.lerp(el, 0.4), el], [0.058, 0.044, 0.034], SK, 'arm' + nm, fuse=g, mat=S1, n=9); m.ell(el + V((0, 0.018, 0)), (0.068, 0.07, 0.062), RAW, 'fore' + nm, fuse=g, mat=S1, sub=1); m.tube([el, el.lerp(wr, 0.35), wr], [0.046, 0.055, 0.036], SK, 'fore' + nm, fuse=g, mat=S1, n=9)
        m.paint(sh.lerp(el, 0.12) + V((0, 0, 0.05)), 0.09, light(SK, 0.25), 0.5, group=g); m.paint(sh.lerp(el, 0.5) + V((0, 0.03, -0.03)), 0.11, GRN, 0.7, group=g)
        for k in (0.35, 0.55, 0.75, 0.95):                                 # sleeves of dirt: every bin between here and the door
            m.paint(el.lerp(wr, k), 0.085, DRT, 0.18 + 0.5 * k, group=g)
        m.paint(el, 0.08, RAW, 0.9, group=g); m.paint(wr + d2 * 0.17, 0.13, C('#8a4634'), 0.8, group=g)
        e1 = (V((0, 0, 1)) - d2 * d2.z).normalized(); e2 = d2.cross(e1); u1 = (V((0, -0.6, 0.8)) - d1 * d1.dot(V((0, -0.6, 0.8)))).normalized(); u2 = d1.cross(u1)
        for a0, b0, K_ in ((0.10, 0.92, ((26, 0.040), (-14, 0.049), (24, 0.044), (0, 0.033))), (0.22, 0.80, ((98, 0.044), (60, 0.049), (94, 0.043), (70, 0.036)))):      # veins
            pts = [el.lerp(wr, a0 + (b0 - a0) * i / 3) + (e1 * math.cos(rad(a_)) + e2 * math.sin(rad(a_))) * q_ for i, (a_, q_) in enumerate(K_)]; m.tube(pts, [0.002, 0.0062, 0.0055, 0.002], VEIN, 'fore' + nm, fuse=None, mat=S1, n=4, sub=1); m.pieces[-1]['aok'] = 0.1
        pts = [sh.lerp(el, 0.2 + 0.2 * i) + (u1 * math.cos(rad(a_)) + u2 * math.sin(rad(a_))) * q_ for i, (a_, q_) in enumerate(((14, 0.046), (-24, 0.041), (16, 0.037), (-8, 0.032)))]; m.tube(pts, [0.002, 0.0055, 0.005, 0.002], VEIN, 'arm' + nm, fuse=None, mat=S1, n=4, sub=1); m.pieces[-1]['aok'] = 0.1
        m.bx(wr - d2 * 0.05, (0.095, 0.095, 0.035), (SALE, C('#38b060'))[sx > 0], 'fore' + nm, rot=frame_zy(d2, (0, 1, 0)), mat=PP, bevel=0.02)          # queue wristbands
        if sx < 0:
            hand3(m, wr + d2 * 0.08, d2, (0.7, -0.5, 0), 0.115, SK, 'handR', 'skin', S1, thumb=-1, curl=(0.35, 0.3, 0.35, 0.45), spread=0.8)
    g = 'skin'
    dR = r.d2[-1]
    # the deal, in the other hand, held where everyone can see it
    hl = r.hc[1]; n = 6; W_, H_ = 0.36, 0.2; KF = frame_zy((0.15, -1, 0.45), (0.1, 0, 1)); m.bone('deal', hl, 'foreL'); K = Fr(hl + KF @ V((0.0, H_ / 2 + 0.012, 0.03)), KF.to_4x4()); g3 = m.group('handL', voxel=0.0085, tris=560); y0 = -H_ / 2
    m.tube([r.wr[1], K.p(0.0, y0 - 0.055, -0.03)], [0.036, 0.046], SK, 'foreL', fuse=g3, mat=S1, n=8); m.ell(K.p(0.002, y0 - 0.03, -0.034), (0.058, 0.052, 0.03), SK, 'foreL', rot=K.r(), fuse=g3, mat=S1)
    for i, x in enumerate((-0.04, -0.012)):                                # two fingers behind it, a thumb in front, and two that are only clenching
        p = [K.p(x, y0 - 0.005, -0.045), K.p(x - 0.002, y0 + 0.05, -0.046), K.p(x + 0.004, y0 + 0.085 + 0.012 * i, -0.017)]; m.tube(p, [0.0195, 0.017, 0.0125], SK, 'foreL', fuse=g3, mat=S1, n=7)
    for i, x in enumerate((0.018, 0.047)):
        p = [K.p(x, y0 - 0.008, -0.045), K.p(x + 0.004, y0 - 0.004, 0.0), K.p(x + 0.004, y0 - 0.03, 0.026), K.p(x, y0 - 0.055, 0.012)]; m.tube(p, [0.019, 0.021, 0.018, 0.013], SK, 'foreL', fuse=g3, mat=S1, n=7); m.paint(p[1], 0.028, RAW, 0.9, group=g3)
    p = [K.p(-0.045, y0 - 0.055, -0.01), K.p(-0.05, y0 - 0.005, 0.026), K.p(-0.018, y0 + 0.042, 0.021)]; m.tube(p, [0.024, 0.0215, 0.0165], SK, 'foreL', fuse=g3, mat=S1, n=8); m.paint(p[1], 0.03, RAW, 0.85, group=g3); m.paint(K.p(0, y0 - 0.02, -0.06), (0.07, 0.03, 0.03), RAW, 0.7, group=g3)
    edge = [(-W_ / 2 + W_ * i / (2 * n), H_ / 2 - (0.018 if i % 2 else 0)) for i in range(2 * n + 1)]; edge += [(-x, -y) for x, y in edge]
    m.fin([K.p(x, y, 0) for x, y in edge], 0.012, dark(GOLDC, 0.6), 'deal', mat=PP); k = len(edge)
    for s_ in (1, -1):
        vs = [K.p(x * 0.99, y * 0.99, s_ * 0.0135) for x, y in edge] + [K.p(x * 0.8, y * 0.74, s_ * 0.0145) for x, y in edge] + [K.p(0, 0, s_ * 0.015)]
        lit(m, vs, [[i, (i + 1) % k, k + (i + 1) % k, k + i] for i in range(k)] + [[k + i, k + (i + 1) % k, 2 * k] for i in range(k)], [C('#6a2c04')] * k + [C('#dc8c18')] * k + [C('#f0b848')], 'deal', out=K.d(0, 0, s_))
        words(m, Fr(K.p(0, 0, s_ * 0.0185), K.R.to_4x4() @ Matrix.Rotation(rad(-90 * s_), 4, 'X') if s_ > 0 else K.R.to_4x4() @ Matrix.Rotation(rad(90), 4, 'X') @ Matrix.Rotation(rad(180), 4, 'Y') @ Matrix.Rotation(rad(180), 4, 'Y')), '-90%', 0.1, C('#7a1408'), 'deal', PP, w=0.22)
    # ---- pyjamas: it only came down for a minute
    g4 = m.group('pj', voxel=0.0145, tris=1000); m.ell(Pc + V((0, 0, -0.03)), (0.180, 0.135, 0.115), PJ, 'body', fuse=g4, mat='srfw_canvas')
    WB = Fr(Pc + r.u * 0.062 + V((0, 0.005, 0)), (31, 5, 0)); loop_ = lambda k, h, a0, a1, n_, wob: [WB.p((0.168 + k) * math.cos(rad(a)), (0.128 + k) * math.sin(rad(a)), h + wob * math.sin(rad(a) * 5)) for a in [a0 + (a1 - a0) * i / n_ for i in range(n_ + 1)]]
    m.tube(loop_(0.004, 0.034, 0, 345, 20, 0.010), [0.013 + 0.007 * (i % 2) for i in range(21)], light(PJ, 0.25), 'body', fuse=g4, mat='srfw_canvas', n=6)                       # the waist, gathered like the neck of a sack
    m.tube(loop_(0.012, 0.0, -90, 270, 16, 0.004), [0.021 if i % 2 else 0.015 for i in range(17)], STICK, 'body', fuse=None, mat=PP, n=5, sub=1)                                  # by a carrier bag, twisted into a belt
    kt = WB.p(0.03, -0.158, 0.0); m.ell(kt, (0.034, 0.026, 0.028), dark(STICK, 0.92), 'body', fuse=None, mat=PP, sub=1)
    for sg, L_ in ((1, 0.21), (-1, 0.15)):                                 # and tied, badly
        a_, b0_, c_ = kt + V((sg * 0.012, -0.018, -0.005)), kt + V((sg * 0.055 - 0.018, -0.035, -L_)), kt + V((sg * 0.055 + 0.042, -0.018, -L_ * 0.86)); md = a_.lerp(b0_.lerp(c_, 0.5), 0.5) + V((0, -0.016, 0))
        for sd in (1, -1):
            for tr in ((a_, b0_, md), (a_, md, c_), (md, b0_, c_)):
                quad(m, tr, V((0, -sd, 0)), light(STICK, 0.1) if sd > 0 else dark(STICK, 0.75), 'body', PP)
    for sx in (1, -1):
        trouser(m, g4, r, sx, PJ, rr=(0.112, 0.090, 0.088), end=0.60 if sx > 0 else 0.36, mat='srfw_canvas', wr=0.013)
        nm = r.side(sx); an = r.an[sx]; kn = r.kn[sx]; m.tube([kn.lerp(an, 0.2), kn.lerp(an, 0.45) + V((0, 0.012, 0)), kn.lerp(an, 0.8), an], [0.055, 0.056, 0.036, 0.036], SK, 'shin' + nm, fuse=g, mat=S1, n=8); m.paint(kn.lerp(an, 0.62), (0.08, 0.08, 0.09), GRN, 0.6, group=g)
        for q_ in (1, -1):                                                 # ankles you could hang the coat on as well
            m.ell(an + V((q_ * 0.034, 0.004, 0.012)), (0.022, 0.024, 0.024), SK, 'foot' + nm, fuse=g, mat=S1, sub=1); m.paint(an + V((q_ * 0.05, 0.0, 0.012)), 0.03, RAW, 0.75, group=g)
    m.pattern(g4, p_plaid([C('#a7a79c'), PJD], size=0.075, w=0.36)); m.paint(V((0, 0, 0.2)), (0.5, 0.5, 0.26), C('#5a4c3c'), 0.6, group=g4)
    for sx in (1, -1):                                                     # it has been on its knees for this
        kn = r.kn[sx]; nm = r.side(sx); fw = V((sx * 0.12, -1, 0.1)).normalized(); m.ell(kn + fw * 0.056, (0.052, 0.058, 0.062), RAW, 'shin' + nm, fuse=g, mat=S1); m.paint(kn + fw * 0.09, 0.08, RAW, 0.7, group=g); F = frame_zy(fw, (0, 0, 1)); rn = random.Random(5 + sx)
        for i in range(9):
            a = math.tau * (i + rn.uniform(-0.2, 0.2)) / 9; o = kn + fw * 0.083 + F @ V((0.059 * math.cos(a), 0.066 * math.sin(a), 0)); tg_ = F @ V((-math.sin(a), math.cos(a), 0)); inw = F @ V((-math.cos(a), -math.sin(a), 0)); L = rn.uniform(0.012, 0.03)
            vs = [o - tg_ * 0.020 - fw * 0.012, o + tg_ * 0.020 - fw * 0.012, o + inw * L * 0.5 + fw * 0.032 + tg_ * 0.012, o + inw * L + fw * 0.036]; fs = [[0, 1, 2], [0, 2, 3]]
            for sd in (1, -1):
                raw(m, vs, fs if ((vs[1] - vs[0]).cross(vs[2] - vs[0]).dot(fw) > 0) == (sd > 0) else [f[::-1] for f in fs], C('#c4c6bd'), 'shin' + nm, 'srfw_canvas', thr=60)
    g5 = m.group('slip', voxel=0.013, tris=520); a = r.an[1]; q = lambda x, y, z: V((a.x, a.y, 0)) + Matrix.Rotation(rad(14), 3, 'Z') @ V((x, y, z))
    m.ell(q(0, -0.08, 0.072), (0.112, 0.19, 0.074), PINK, 'footL', rot=(0, 0, 14), fuse=g5, mat='srfw_canvas'); m.torus(q(0, 0.02, 0.12), 0.074, 0.036, light(PINK, 0.4), 'footL', fuse=g5, mat='srfw_canvas', n=12)
    for s_ in (1, -1):
        m.tube([q(s_ * 0.04, -0.17, 0.12), q(s_ * 0.066, -0.2, 0.215), q(s_ * (0.1 if s_ > 0 else 0.15), -0.2, 0.30 if s_ > 0 else 0.22)], [0.026, 0.036, 0.018], light(PINK, 0.25), 'footL', fuse=g5, mat='srfw_canvas', n=7); m.ball(q(s_ * 0.046, -0.228, 0.113), 0.016, VOID, 'footL', mat='srfw_canvas', sub=1)
    m.ball(q(0, -0.27, 0.08), 0.02, SALE, 'footL', mat='srfw_canvas', sub=1)
    a = r.an[-1]; q = lambda x, y, z: V((a.x, a.y, 0)) + Matrix.Rotation(rad(-14), 3, 'Z') @ V((x, y, z)); m.ell(q(0, 0.0, 0.058), (0.064, 0.08, 0.06), SK, 'footR', fuse=g, mat=S1); m.ell(q(0, -0.09, 0.044), (0.08, 0.115, 0.04), SK, 'footR', rot=(0, 0, -14), fuse=g, mat=S1)
    for i in range(4):
        m.cap(q(-0.056 + 0.038 * i, -0.17, 0.028), q(-0.066 + 0.044 * i, -0.245 + 0.008 * i, 0.022), 0.026, 0.02, SK, 'footR', fuse=g, mat=S1, n=6)
    # ---- wings: every bag it ever carried home
    bags = [(74, 0.94, 0.42, SALE, STICK, 'mark'), (45, 1.04, 0.47, STICK, SALE, 'plain'), (15, 1.0, 0.45, SALE, STICK, 'plain'), (-15, 0.82, 0.38, C('#ece4cf'), SALE, 'mark')]
    for sx in (1, -1):
        nm = r.side(sx); base = Q(0.88, 0.12, sx * 0.12); m.bone('wing' + nm, base, 'chest'); m.ell(base, (0.06, 0.05, 0.07), SK, 'chest', fuse='skin', mat=S1, sub=1)
        for i, (a, L, w, c1, c2, kd) in enumerate(bags):
            d = V((sx * math.cos(rad(a)), 0.38 + 0.1 * i, math.sin(rad(a)))).normalized(); bn = 'bag%s%d' % (nm, i); p0 = base + d * 0.13; m.bone(bn, p0, 'wing' + nm)
            cc = bags[i]
            m.tube([base, p0, p0 + d * L * 0.42 + V((0, 0.02, 0))], [0.032, 0.024, 0.008], SKD, bn, fuse=None, mat=S1, n=4, sub=1)
            P_ = carrier(m, p0 + V((0, 0.012 * i, 0)), d, (0.1 * sx, -1, 0.3), L * 0.78, w, cc[3], cc[4], bn, seed=i + (9 if sx < 0 else 1), kind=cc[5], hb='hnd%s%d' % (nm, i))
            if cc[5] == 'mark':
                for k in (1,):
                    nn = (P_(0.55, 0.64, k) - P_(0.45, 0.64, k)).cross(P_(0.5, 0.7, k) - P_(0.5, 0.58, k)).normalized(); c = P_(0.5, 0.64, k); nn = nn if nn.dot(c - P_(0.5, 0.64, 0)) > 0 else -nn
                    burst(m, c + nn * 0.012, nn, 0.115, cc[4], SALED if cc[4] is STICK else PAPERW, bn, k=8, th=0.01, up=(0, 0, 1) if i else d, mat=BG)

    fan = lambda k, f=0.0: {**{'wing' + s_: R(0, 0, q_ * -14 * k) for s_, q_ in (('L', 1), ('R', -1))}, **{'bag%s%d' % (s_, i): R(6 * f * (i - 1), q_ * k * (-9 + 6 * i), 0) for s_, q_ in (('L', 1), ('R', -1)) for i in range(4)}, **{'hnd%s%d' % (s_, i): R(-10 * f, -q_ * k * (13 + 5 * i), 0) for s_, q_ in (('L', 1), ('R', -1)) for i in range(4)}}
    rus = lambda t, a=1.0, n_=1: {'bag%s%d' % (s_, i): R(a * 3 * sn(t * n_, 0.13 * i + 0.2 * (s_ == 'R')), a * 4 * sn(t * n_, 0.17 * i), 0) for s_ in 'LR' for i in range(4)} | {'hnd%s%d' % (s_, i): R(a * (7 + 3 * i) * sn(t * n_, 0.13 * i + 0.2 * (s_ == 'R') - 0.2), a * 8 * sn(t * n_, 0.17 * i - 0.2), 0) for s_ in 'LR' for i in range(4)}
    tw = lambda t, a, b_: bump(t, a, (a + b_) / 2, b_)
    m.clip('idle', 2.8, lambda t: legs(m, merge({'body': T(0, 0, -0.01 + 0.012 * sn(t * 2), 0, 2 * sn(t), 0), 'chest': R(3 * sn(t * 2, 0.1), 0, 4 * sn(t)), 'head': R(-4 + 3 * sn(t * 2, 0.3), 18 * (seg(t, 0.2, 0.24) - seg(t, 0.45, 0.5)) - 14 * tw(t, 0.62, 0.8), 14 * sn(t)), 'jaw': R(8 + 8 * sn(t * 4), 0, 0), 'bob': R(6 * sn(t * 2), 8 * sn(t), 0),
        'armR': R(5 * sn(t, 0.2), 0, 0), 'foreR': R(-14 * tw(t, 0.5, 0.6) - 14 * tw(t, 0.6, 0.7), 0, 0), 'armL': R(-8 * tw(t, 0.1, 0.4), 0, 0), 'deal': R(4 * sn(t * 2), 10 * sn(t * 2, 0.2), 0)}, rus(t, 1, 2))), True)
    HR = m.bones['handR'][0]
    def up(t):                                                            # a gallop on three limbs. The fourth is holding the bargain
        c = math.cos(math.tau * (t - 0.06)); s_ = sn(t, -0.12)
        return merge({'body': T(0, 0, -0.05 + 0.045 * c, 24 + 9 * s_, 3 * sn(t), -5 * c), 'chest': R(6 - 9 * s_, 0, 12 * c), 'head': R(-30 - 5 * s_, 4 * sn(t), -8 * c), 'jaw': R(18 + 12 * sn(t, 0.2), 0, 0), 'bob': R(24 * sn(t, 0.1), 10 * sn(t), 0), 'armL': R(-24 + 10 * c, -8, 0), 'foreL': R(16, 0, 0), 'deal': R(14 * sn(t, 0.2), 0, 10 * sn(t))}, fan(-0.3 + 1.1 * sn(t, 0.05)), rus(t, 1.8, 2))
    def hand(t):                                                          # plants between one pair of feet and the next, and shoves
        q = feet_at(t + 0.42, 0.80, 0.30, 0.34, 0, 0, 0); return [0.10, q[1] - 0.10 - (HR.y + 0.35), q[2] + 0.13 - HR.z, 30 * (q[2] / 0.3), 0, 0, 1, 1, 1]
    stride(m, 0.48, 0.92, 0.42, 0.24, up, ph=dict(L=0.0, R=0.62), heel=14, toe=46, hand=hand)                                     # one long leg reaches while the other is still pushing
    WIND = {'body': T(0, 0.12, 0.0, -16, 0, -16), 'chest': R(-18, 0, -22), 'head': R(-4, 0, 34), 'jaw': R(40, 0, 0), 'armR': R(-130, 34, 0), 'foreR': R(-34, 0, 0), 'armL': R(2, -10, 46), '@L': T(0, -0.06, 0), **fan(1.6)}                          # the coupon is out of its face until it strikes
    HIT = {'body': T(0, -0.3, -0.12, 14, 0, 18), 'chest': R(16, 0, 30), 'head': R(-26, 0, -34), 'jaw': R(10, 0, 0), 'armR': R(-44, -22, 0), 'foreR': R(18, 0, 0), 'armL': R(40, -16, 0), '@L': T(0, -0.36, 0), '@R': T(0, 0.04, 0, 26), **fan(-1.8, 1)}
    m.clip('attack', 0.6, lambda t: legs(m, seq(t, [(0, {}), (0.3, WIND, 'o'), (0.48, HIT, 'I'), (0.62, {**HIT, 'armR': R(-10, -34, 0)}, 'o'), (1, {})])), False)
    m.clip('cast', 1.1, lambda t: legs(m, merge({'body': T(0, 0.04, 0.0, -14 + sn(t * 4), 0, 0), 'chest': R(-20, 0, 0), 'head': R(-8, 6 * sn(t * 4), 0), 'jaw': R(38 + 5 * sn(t * 4), 0, 0), 'armL': R(-92 + 4 * sn(t * 2), -8, 0), 'foreL': R(22, 0, 0), 'deal': R(10, 14 * sn(t * 4), 0), 'armR': R(-66, 30 + 4 * sn(t * 2), 0), 'foreR': R(-40, 0, 0)}, fan(1.2 + 0.5 * sn(t * 2)), rus(t, 1.6, 4))), True)       # behold the deal
    m.clip('hit', 0.36, lambda t: legs(m, seq(t, [(0, {}), (0.22, {'body': T(0, 0.12, -0.05, -12, 4, 14), 'chest': R(-14, 0, 12), 'head': R(-22, 16, 0), 'jaw': R(34, 0, 0), 'armR': R(-40, 26, 0), 'foreR': R(-60, 0, 0), 'armL': R(-20, -20, 0), 'bob': R(-40, 0, 0), '@R': T(0, 0.12, 0), **fan(-1.4)}, 'o'), (1, {})])), False)
    KN = {'body': T(0, -0.02, -(Pc.z - 0.36), 8, 0, 0), 'chest': R(-26, 0, 0), 'head': R(-34, 0, 0), 'jaw': R(38, 0, 0), 'legL': R(-16, 0, 0), 'shinL': R(104, 0, 0), 'legR': R(-16, 0, 0), 'shinR': R(104, 0, 0), 'footL': R(30, 0, 0), 'footR': R(40, 0, 0), 'armL': R(-96, -10, 0), 'foreL': R(20, 0, 0), 'armR': R(-10, 10, 0), **fan(-0.5)}
    END = {'body': T(0, -0.08, -(Pc.z - 0.2), 58, 0, 6), 'chest': R(6, 0, 0), 'head': R(-22, 34, 0), 'jaw': R(20, 0, 0), 'legL': R(12, -10, 0), 'shinL': R(20, 0, 0), 'legR': R(16, 8, 0), 'shinR': R(16, 0, 0), 'footL': R(30, 0, 0), 'footR': R(40, 0, 0), 'armL': R(-128, -14, 0), 'foreL': R(40, 0, 0), 'armR': R(-60, 40, 0), 'foreR': R(-20, 0, 0), 'wingL': R(-20, 20, -10), 'wingR': R(-20, -20, 10), **{e_: P((0, 0, 0), (0, 0, 0), (0.6, 0.6, 0.6)) for e_ in ('eyeL', 'eyeR')}, **{'bag%s%d' % (s_, i): R(-14 - 6 * i, q_ * (22 - 12 * i), 0) for s_, q_ in (('L', 1), ('R', -1)) for i in range(4)}}
    m.clip('death', 1.3, lambda t: seq(t, [(0, {}), (0.24, KN, 'I'), (0.48, {**KN, 'armL': R(-120, -10, 0), 'head': R(-44, 0, 0)}, 's'), (0.74, END, 'I'), (0.82, {**END, 'chest': R(3, 0, 0)}, 'o'), (1, END)]), False)          # reaches for it to the last
    glow_clips(m, 'lampF', dict(idle=lambda t: 0.6 + 0.05 * sn(t * 2), move=0.7, attack=lambda t: flare_up(t, 0.02, 0.28, 0.55, 0.9, 0.6, 1.3), cast=lambda t: 1.1 + 0.12 * sn(t * 4), hit=0.5, death=lambda t: 0.6 * (1 - 0.97 * seg(t, 0.5, 0.74))))


# ------------------------------------------------------------------ mon_shadow_shopper

@model('mon_shadow_shopper', tris=9000, size=2.0)
def mon_shadow_shopper(m):
    b(m); m.slim = True
    CL = C('#5c4468'); CLM = C('#3a2542'); CLD = C('#0b0711'); DUST = C('#b0a2ae'); RIM = C('#d2c4dc'); VOID = C('#07050d'); HAND = C('#d8d0c4'); BSK = C('#c02a9a'); PAP = C('#cfe6f4'); CY = C('#6cf4ff'); GLS = C('#12343f'); PLAS = C('#b9b2c6'); PINK = C('#c8488f')
    CORE = C('#eaffff'); CYB = C('#3fdcf0'); DEEP = C('#075668'); ABYSS = C('#022028'); VAL = C('#2b1c46'); RDG = C('#a295c4'); COOL = C('#6e74bc'); MAG = C('#b03a98')
    ss = lambda x, a, b_: (lambda k: k * k * (3 - 2 * k))(max(0.0, min(1.0, (x - a) / (b_ - a))))
    M_ = 'srfw_cloth'; W_ = 'srfw_wax'; H_ = 'srfw_bone'
    m.alias = {'srfw_leather': M_, 'srfw_canvas': M_, 'srfw_skin': H_, 'srfw_iron': W_, 'srfw_paint_worn': W_, 'srfw_paper': H_}; m.cool = 0.02; m.hue = 0.05; m.ao = 0.4
    B0, C0, H0 = V((0, 0.02, 0.98)), V((0, 0.0, 1.22)), V((0, -0.04, 1.56)); Hc = V((0, -0.10, 1.74))
    m.bone('body', B0); m.bone('chest', C0, 'body'); m.bone('head', H0, 'chest'); m.bone('peak', Hc + V((0.02, 0.28, 0.09)), 'head'); m.bone('tail1', (0, 0.06, 0.82), 'body'); m.bone('tail2', (0, 0.16, 0.52), 'tail1'); m.bone('tail3', (0, 0.32, 0.3), 'tail2')
    m.bone('ctop', C0, 'chest'); m.bone('cmid', B0, 'body'); m.bone('t1c', (0, 0.06, 0.82), 'tail1'); m.bone('t2c', (0, 0.16, 0.52), 'tail2')                 # the cloth itself: in the end it falls while nobody is left inside
    speck = lambda p, f=8, s=5: float(vnoise(np.array([tuple(p)]), f, s)[0])
    # ---- a coat with nobody in it, running out before it reaches the floor
    g = m.group('coat', voxel=0.018, tris=700, smooth=3)
    m.ell((0, 0.02, 1.36), (0.23, 0.155, 0.17), CLM, 'ctop', fuse=g, mat=M_); m.cap((0, 0.02, 1.02), (0, 0.02, 1.32), 0.15, 0.15, CLD, 'cmid', fuse=g, mat=M_); m.cap((0, -0.02, 1.44), Hc + V((0, 0.08, -0.1)), 0.13, 0.12, CLM, 'ctop', fuse=g, mat=M_)
    m.tube([(0, 0.02, 1.02), (0, 0.05, 0.8), (0.02, 0.14, 0.54), (-0.02, 0.3, 0.32), (0.05, 0.52, 0.26), (0.12, 0.7, 0.33)], [0.15, 0.17, 0.14, 0.10, 0.055, 0.012], C('#3a2856'), None, fuse=g, mat=M_, n=12, bones=['cmid', 't1c', 't2c', 'tail3', 'tail3', 'tail3'])
    # the cloak: seven deep folds that start as shoulders and end as nothing much
    rnd = random.Random(12); NU = 42; rag = [rnd.random() for _ in range(NU)]; fold = lambda a, k=7: math.sin(k * a + 0.7 * math.sin(2 * a + 1))
    def cloak(a, v, off=0.0, cut=0.0):
        rx = _lerpk(v, (0.215, 0.24, 0.27, 0.335, 0.42, 0.50)); ry = _lerpk(v, (0.155, 0.19, 0.225, 0.29, 0.375, 0.44)); q = 0.07 * min(1, v * 1.6) * fold(a) + off
        return V(((rx + q) * math.cos(a), 0.03 + 0.17 * v * v + (ry + q) * math.sin(a), 1.47 - (1.12 - cut) * v))
    cw_ = lambda v: _tw(('ctop', 'cmid', 't1c', 't2c'), v * 3.0)
    def ccol(a, v):                                                        # dust on the shoulders, night in the folds, and wear along every ridge; its own face lights the chest
        f = fold(a); p = cloak(a, v); fr = max(0, -math.sin(a)); c = mix(CL, CLM, min(1, v / 0.45)); c = mix(c, C('#38284f'), 0.75 * ss(v, 0.35, 0.85))
        c = mix(c, VAL, 0.92 * max(0, -f + 0.1) * min(1, v * 5)); c = mix(c, COOL, (0.62 - 0.26 * v) * max(0, f) ** 1.5 * (0.75 + 0.7 * max(0, speck(p, 11, 2)))); c = mix(c, DUST, 0.45 * max(0, f - 0.45) * (1 - 0.6 * v))
        c = mix(c, DUST, 0.34 * max(0, 0.22 - v) / 0.22); c = mix(c, C('#58c4da'), 0.6 * fr ** 4 * math.exp(-((v - 0.2) / 0.2) ** 2) * (0.35 + 0.65 * max(0, f))); c = mix(c, MAG, 0.55 * ss(v, 0.68, 1.0) * (0.3 + 0.7 * max(0, f)))
        c = tuple(x * (1 + 0.24 * speck(p, 5, 8)) for x in c); return mix(c, DUST, 0.42) if v > 0.985 else c
    ang = lambda i: math.tau * i / NU
    for sgn in (1, -1):
        vs, vc, w, nv = [], [], [], 8
        ROW = range(nv + 1) if sgn > 0 else (6, 8); nr = len(ROW) - 1
        for j in ROW:
            for i in range(NU):
                v = j / nv; a = ang(i); cut = 0.34 * rag[i] ** 1.5 if j == nv else 0.05 * rag[i] if j == nv - 1 else 0; vs.append(cloak(a, v, -0.012 if sgn < 0 else 0, cut)); vc.append(ccol(a, v) if sgn > 0 else C('#2a1d40')); w.append(cw_(v))
        fs = [[j * NU + i, (j + 1) * NU + i, (j + 1) * NU + (i + 1) % NU, j * NU + (i + 1) % NU] for j in range(nr) for i in range(NU)]
        raw(m, vs, fs if sgn > 0 else [f[::-1] for f in fs], CL, 'cmid', M_, vc=vc, thr=70, w=w, aok=0.8)
    # mended, and then mended less: patches with their stitches, and the tears nobody got to
    def onc(a0, v0, rot=0.0, off=0.012):
        lu, lv = 0.3, 1.12; c_, s_ = math.cos(rad(rot)), math.sin(rad(rot))
        return lambda x, y: (lambda a, v: (cloak(a, v, off), V((math.cos(a), math.sin(a), 0.12)).normalized()))(a0 + (x * c_ - y * s_) / lu, v0 - (x * s_ + y * c_) / lv)
    def skinned(n0, v0):
        for pc in m.pieces[n0:]:
            pc['w'] = [cw_(v0)] * len(pc['v'])
    for deg, v0, w0, h0_, rot, c in ((-62, 0.42, 0.085, 0.075, 12, C('#8c5a78')), (-122, 0.63, 0.075, 0.09, -14, C('#5f7480')), (40, 0.5, 0.08, 0.08, 20, C('#8f8574'))):
        n0 = len(m.pieces); mp = onc(rad(deg), v0, rot); mp2 = onc(rad(deg), v0, rot, 0.017); K_ = 3
        vs = [mp(w0 * (2 * i / K_ - 1) * (1 + 0.06 * (j % 2)), h0_ * (2 * j / K_ - 1) * (1 - 0.07 * (i % 2)))[0] for j in range(K_ + 1) for i in range(K_ + 1)]; fs = [[j * 4 + i, j * 4 + i + 1, j * 4 + i + 5, j * 4 + i + 4] for j in range(3) for i in range(3)]
        if (vs[1] - vs[0]).cross(vs[4] - vs[0]).dot(mp(0, 0)[1]) < 0:
            fs = [f[::-1] for f in fs]
        raw(m, vs, fs, c, 'cmid', M_, vc=[tuple(x * (0.62 + 0.4 * (((i + j) * 7) % 5) / 4) for x in c) for j in range(4) for i in range(4)], thr=60)
        for k in range(12):
            q = k / 12 * 4; e = int(q); t = 2 * (q - e) - 1 + 0.3; x, y, dx, dy = ((t, -1, 0, 1), (1, t, 1, 0), (-t, 1, 0, 1), (-1, -t, 1, 0))[e]; x *= w0; y *= h0_
            poly_on(m, mp2, [(x - dx * 0.022 - dy * 0.0055, y - dy * 0.022 - dx * 0.0055), (x - dx * 0.022 + dy * 0.0055, y - dy * 0.022 + dx * 0.0055), (x + dx * 0.022 + dy * 0.0055, y + dy * 0.022 + dx * 0.0055), (x + dx * 0.022 - dy * 0.0055, y + dy * 0.022 - dx * 0.0055)], 0.0, RIM, 'cmid', M_)
        skinned(n0, v0)
    for deg, v0, L, rot in ((-88, 0.72, 0.16, 6), (-38, 0.66, 0.13, -10), (190, 0.55, 0.13, 8)):
        n0 = len(m.pieces); mp = onc(rad(deg), v0, rot, 0.008); mp2 = onc(rad(deg), v0, rot, 0.012); sh_ = ((0.03, 0.62), (0.07, 0.3), (0.16, 0.12), (0.11, -0.05), (0.2, -0.26), (0.06, -0.52), (-0.03, -0.36), (-0.15, -0.44), (-0.13, -0.1), (-0.05, 0.05), (-0.08, 0.28))
        poly_on(m, mp, [(x * L * 1.32 + 0.006, y * L * 1.1) for x, y in sh_], 0.0, DUST, 'cmid', M_); poly_on(m, mp2, [(x * L, y * L) for x, y in sh_], 0.0, VOID, 'cmid', M_); skinned(n0, v0)
    # its hem is carrier bags, worn to rags
    for i, (deg, L, W0, c, mk) in enumerate(((-28, 0.25, 0.25, PLAS, 0), (18, 0.30, 0.27, PINK, 0), (62, 0.27, 0.26, PLAS, 1), (108, 0.31, 0.27, C('#6f6890'), 0), (152, 0.26, 0.26, PLAS, 0), (197, 0.29, 0.27, PINK, 1), (-74, 0.25, 0.26, C('#6f6890'), 1), (-124, 0.27, 0.25, PLAS, 0))):
        a0 = rad(deg); v0 = 0.76 + 0.03 * (i % 3); wd = W0 / 0.46
        def bag(u, v, o=0.0, a0=a0, v0=v0, L=L, wd=wd, i=i):
            a = a0 + (u - 0.5) * wd * (1 - 0.12 * v); p = cloak(a, v0, 0.02 + o); d = V((math.cos(a), math.sin(a), 0)); return p + V((0, 0.10 * v * v, -L * v * (1 - 0.3 * abs(math.sin(u * 9 + i * 2)) * (v > 0.99)))) + d * (0.05 * math.sin(math.pi * min(1, v * 1.1)) * (0.4 + math.sin(math.pi * u)) + 0.012 * math.sin(u * 17 + i) * v)
        for k in (1, -1):
            pc = shell(m, lambda u, v: bag(u, v, 0.0 if k > 0 else -0.012), 5, 3, V((math.cos(a0), math.sin(a0), 0)) * k, c, 'tail1', mat=M_, vc=lambda u, v: tuple(x * (0.2 + 0.85 * v ** 1.1) * (1 + 0.25 * math.sin(u * 11 + i)) * (1 if k > 0 else 0.5) for x in mix(c, MAG, 0.6 * ss(v, 0.35, 1.0)))); pc['w'] = [_tw(('cmid', 't1c', 't2c'), 1.25 + 0.75 * (q % 4) / 3) for q in range(24)]
        if mk:
            mp = lambda x, y: (bag(0.5 + x / W0, 0.55 - y / L, 0.0), V((math.cos(a0), math.sin(a0), 0.1)).normalized()); n0 = len(m.pieces); sticker(m, mp, 0.085, 'tail1', col=C('#2f8f9c') if c is PINK else PINK, ink=VOID if c is PINK else PAPERW, edge=light(c, 0.4), k=8, mat=M_, off=0.012)
            for pc in m.pieces[n0:]:
                pc['w'] = [{'t1c': 0.35, 't2c': 0.65}] * len(pc['v'])
    # a barcode for a backbone
    v = 0.30; k = 0
    for h, w_ in ((0.012, 0.8), (0.03, 1.0), (0.01, 0.9), (0.018, 1.0), (0.04, 1.0), (0.01, 0.8), (0.014, 0.95), (0.03, 0.9), (0.01, 0.75), (0.022, 0.8), (0.012, 0.65), (0.028, 0.6)):
        dv = h / 1.12; ws = 0.36 * w_ * (1 - 0.15 * v); pts = []
        for vv in (v, v + dv):
            for i in range(5):
                a = math.pi / 2 + (i / 4 - 0.5) * ws / 0.3; c0 = cloak(a, vv); pts.append(V((c0.x, max(c0.y, cloak(math.pi / 2, vv).y - 0.02) + 0.016, c0.z)))
        dim = 1 - 0.75 * (v - 0.3) / 0.55; lit(m, pts, [[i, 5 + i, 6 + i, i + 1] for i in range(4)], [tuple(x * dim for x in q) for q in (DEEP, CYB, mix(CYB, CORE, 0.75), CYB, DEEP)] * 2, 'cmid', w=[cw_(v)] * 10, out=(0, 1, 0)); v += dv + 0.026
    # the shoulder cape, where the dust of the top shelf has settled: seven points, one out over each arm, and they go up with it
    pts7 = [0.72, 1.0, 0.8, 0.95, 0.7, 1.0, 0.85]
    def capp(u, v):
        a = rad(360 * u - 4); f = math.sin(7 * a + 0.5 * math.sin(2 * a)); w = (u * 7 + 0.5) % 1.0; tip = 1 - abs(2 * w - 1); k_ = pts7[int(u * 7 + 0.5) % 7]; side = math.cos(a) ** 2
        e = v ** 0.72; q = 0.066 * v * f + 0.05 * v * v * (tip - 0.4); return V((math.cos(a) * (0.13 + 0.30 * e + q), 0.01 + math.sin(a) * (0.125 + 0.21 * e + q), 1.60 - 0.40 * v * (0.58 + 0.42 * tip * k_) + 0.05 * side * v * (1 - v) * 4))
    def capc(u, v):
        a = rad(360 * u - 4); f = math.sin(7 * a + 0.5 * math.sin(2 * a)); p = capp(u, v); c = mix(mix(DUST, CL, 0.35), CL, min(1, v * 1.3)); c = mix(c, RDG, 0.6 * max(0, f) ** 2 * (1 - 0.4 * v))
        c = mix(c, C('#58c4da'), 0.62 * max(0, -math.sin(a)) ** 3 * (0.45 + 0.55 * max(0, f)) * (1 - 0.6 * v)); c = mix(c, VAL, 0.95 * max(0, -f - 0.05) ** 0.8 * min(1, v * 2)); return mix(c, RIM, 0.72) if v > 0.98 else tuple(x * (1 + 0.3 * speck(p, 9, 4)) for x in c)
    def capw(u, v):
        k_ = min(1, max(0, abs(math.cos(rad(360 * u - 4))) - 0.45) / 0.45) * v * 0.6; return {'ctop': 1 - k_, 'armL' if math.cos(rad(360 * u - 4)) > 0 else 'armR': k_} if k_ > 0.02 else {'ctop': 1.0}
    for sx in (1, -1):
        m.bone('arm' + r_side(sx), V((sx * 0.215, 0.0, 1.40)), 'chest')
    m.sheet(capp, 35, 3, 0.018, CL, 'ctop', mat=M_, closed=True, wfn=capw, thr=60, back=0.35, flip=True, vc=capc)
    # ---- the hood: too much cloth on too little head. It hangs over the brow, runs to a crooked point, and is full of folds
    sp = [V(q) for q in ((0, -0.20, 0.0), (0, -0.06, 0.03), (0, 0.10, 0.06), (0.03, 0.29, 0.08), (0.09, 0.45, -0.03), (0.13, 0.50, -0.27))]; RX = (0.246, 0.272, 0.24, 0.155, 0.088, 0.012); RZ = (0.262, 0.285, 0.245, 0.142, 0.082, 0.012)
    FOLDS = ((14, 15, 0.02, 0.86, 26, 0.75), (55, 12, 0.0, 0.80, 24, 1.0), (97, 11, 0.10, 0.84, -4, 0.9), (131, 12, 0.0, 0.78, -22, 1.0), (170, 15, 0.03, 0.86, -30, 0.8), (-26, 13, 0.08, 0.72, 24, 0.85), (207, 13, 0.06, 0.72, -24, 0.85), (252, 12, 0.12, 0.6, -10, 0.6))
    turn = lambda x: (x + 180) % 360 - 180
    def gut(td, v):                                                        # how deep in a fold: 0 on a ridge, 1 at the bottom
        return max(k_ * math.exp(-(turn(td - a_ - dr * v) / (w_ * (1 - 0.25 * v))) ** 2) * (0.35 + 0.65 * ss(v, v0, v0 + 0.16)) * (1 - ss(v, v1 - 0.2, v1 + 0.08)) for a_, w_, v0, v1, dr, k_ in FOLDS)
    def hood(u, v, off=0.0):
        t = math.tau * u - math.pi / 2; td = math.degrees(t); s, k = math.sin(t), math.cos(t); up_ = max(0, s); nt = 0.17 * math.exp(-(turn(td - 146) / 9) ** 2) + 0.06 * math.exp(-(turn(td - 28) / 8) ** 2) + 0.05 * math.exp(-(turn(td + 50) / 9) ** 2)      # three tears in the rim
        v = v + nt * (1 - v) ** 3; c = _curve(sp, v); d = (_curve(sp, min(1, v + 0.02)) - _curve(sp, max(0, v - 0.02))).normalized(); N_ = V((1, 0, 0)).cross(d).normalized() * -1
        N_ = N_ if N_.z > 0 or v > 0.75 else -N_; pn = 1 - ss(v, 0.0, 0.62); hem = 0.012 * math.exp(-((v - 0.02) / 0.022) ** 2)
        rx, rz = _lerpk(v, RX), _lerpk(v, RZ); dp = min(0.046, 0.26 * rz) * gut(td, v) - 0.012 * min(1, (1 - v) * 4); wob = 0.013 * math.sin(5 * t + 1.0) * (1 - ss(v, 0.0, 0.3)); rx += off + hem * (0.5 + 0.8 * abs(math.sin(2.5 * t))) - dp + wob; rz += off + hem * (0.5 + 0.8 * abs(math.sin(2.5 * t))) - dp + wob
        rag_ = 0.05 * math.sin(v * 34 + 1.6 * k) * math.exp(-((v - 0.66) / 0.12) ** 2); nape = 0.40 * ss(v, 0.06, 0.3) * (1 - ss(v, 0.5, 0.78))
        q = c + V((1, 0, 0)) * (rx * (1 + rag_) * k * (1 - 0.30 * pn * up_ ** 2) + 0.05 * pn * up_ ** 3) + N_ * rz * (1 + rag_) * s * (1 + 0.24 * pn * up_ ** 7 if s > 0 else 0.93 + nape)
        fr = max(0, 1 - v * 3.0); q.y += fr * (0.045 * k * k - 0.075 * up_ ** 1.5 + 0.018 * math.sin(3 * t + 0.6)); q.z -= fr * 0.022 * up_ * (1 + math.sin(2 * t + 2.2)); return Hc + q
    NH = 34; HV = [0, 0.025, 0.06, 0.13, 0.21, 0.30, 0.39, 0.48, 0.57, 0.66, 0.75, 0.84, 0.93, 1.0]
    def hcol(u, v):
        t = math.tau * u - math.pi / 2; s = math.sin(t); td = math.degrees(t); g_ = gut(td, v); p = hood(u, v); c = mix(light(CL, 0.1), CLM, 0.1 + 0.4 * v); c = mix(c, C('#1d1530'), min(1, 0.55 * max(0, -s * 0.9 - 0.05) + 0.3 * max(0, v - 0.7) / 0.3))
        rd = (1 - g_) ** 3 * ss(s, -0.95, 0.0); c = mix(c, RDG, min(0.94, rd * (0.72 + 0.22 * max(0, s)) * (0.8 + 0.7 * max(0, speck(p, 12, 3))))); c = mix(c, VAL, min(0.97, 1.2 * g_ ** 1.5)); c = tuple(x * (1 + 0.3 * speck(p, 8, 9)) for x in c)
        wear = 0.6 + 0.4 * math.sin(u * 47); return mix(c, RIM, 0.75 * wear) if v < 0.01 else mix(c, RIM, 0.5 * wear) if v < 0.03 else c
    vs = [hood(i / NH, v) for v in HV for i in range(NH)]; fs = [[j * NH + i, j * NH + (i + 1) % NH, (j + 1) * NH + (i + 1) % NH, (j + 1) * NH + i] for j in range(len(HV) - 1) for i in range(NH)]; q = fs[NH // 2]
    if (vs[q[1]] - vs[q[0]]).cross(vs[q[2]] - vs[q[0]]).z < 0:
        fs = [f[::-1] for f in fs]
    raw(m, vs, fs, CL, 'head', M_, vc=[hcol(i / NH, v) for v in HV for i in range(NH)], w=[_tw(('head', 'peak'), max(0, min(1, (v - 0.52) * 4))) for v in HV for i in range(NH)], thr=62, aok=0.7)
    IV_ = (0.0, 0.0, 0.07, 0.15, 0.26); vs = [hood(i / NH, v, -0.004 if j == 0 else -0.03 - 0.01 * j) for j, v in enumerate(IV_) for i in range(NH)]
    fs = [[j * NH + i, j * NH + (i + 1) % NH, (j + 1) * NH + (i + 1) % NH, (j + 1) * NH + i] for j in range(4) for i in range(NH)]
    if (vs[fs[NH + NH // 2][1]] - vs[fs[NH + NH // 2][0]]).cross(vs[fs[NH + NH // 2][2]] - vs[fs[NH + NH // 2][0]]).z > 0:
        fs = [f[::-1] for f in fs]
    low = lambda i: 0.25 + 0.75 * max(0, -math.sin(math.tau * i / NH - math.pi / 2)) ** 0.8                   # its own face lights the lining, most of all under the grin
    raw(m, vs[:2 * NH], [f for f in fs if max(f) < 2 * NH], CL, 'head', M_, vc=[mix(RIM, CYB, 0.25)] * NH + [mix(CL, CYB, 0.4)] * NH, thr=80, aok=0.15)
    lit(m, vs[NH:], [[i - NH for i in f] for f in fs if min(f) >= NH], [tuple(x * k * low(i) * (0.72 + 0.28 * math.sin(i * 2.7)) for x in C('#2f9fd0')) for k in (0.13, 0.26, 0.2, 0.05) for i in range(NH)], 'head')
    for a_, L_, w_, dx in ((142, 0.12, 0.035, 0.02), (150, 0.075, 0.02, -0.01), (30, 0.06, 0.022, 0.012)):                 # what is left of the rim where it tore
        u_ = (a_ + 90) / 360; p0, p1 = hood(u_ - w_, 0.0), hood(u_ + w_, 0.0); mid_ = (p0 + p1) * 0.5; tip_ = mid_ + V((dx, -0.012, -L_)); vs = [p0, p1, mid_.lerp(tip_, 0.55) + V((0.012, 0, 0)), mid_.lerp(tip_, 0.55) - V((0.012, 0, 0)), tip_]
        for sg in (1, -1):
            fs = [[0, 1, 2, 3], [3, 2, 4]]; o = (vs[1] - vs[0]).cross(vs[2] - vs[0]).y * sg; raw(m, [q + V((0, -0.002 * sg, 0)) for q in vs], fs if o < 0 else [f[::-1] for f in fs], RIM, 'head', M_, vc=[RIM, RIM, CL, CL, DUST] if sg > 0 else [mix(CL, CYB, 0.4)] * 5, thr=60, aok=0.2)
    A_ = Fr(Hc + V((0, -0.005, -0.005)), (-17, 0, 0)); m.bone('grin', A_.p(0, -0.09, -0.02), 'head'); m.bone('lampF', A_.p(0, -0.2, -0.05), 'head')
    n = NH; edge = [hood(i / n, 0.21, -0.05) for i in range(n)]; mid0 = A_.p(0, -0.035, -0.06); vs, vc = [mid0], [C('#06343f')]                  # the dark it looks out of, a little less dark in the middle, sewn to the lining
    for k_, c in ((0.45, C('#041c24')), (0.75, C('#020a0f')), (1.0, INK)):
        vs += [mid0.lerp(p, k_) for p in edge]; vc += [c] * n
    lit(m, vs, [[1 + j * n + i, 1 + (j + 1) * n + i, 1 + (j + 1) * n + (i + 1) % n, 1 + j * n + (i + 1) % n] for j in (0, 1) for i in range(n)] + [[0, 1 + i, 1 + (i + 1) % n] for i in range(n)], vc, 'head', out=A_.d(0, -1, 0))
    if m.pieces[-1]['f'][0]:
        P_ = m.pieces[-1]
        for k, f in enumerate(P_['f']):
            if (P_['v'][f[1]] - P_['v'][f[0]]).cross(P_['v'][f[2]] - P_['v'][f[0]]).dot(A_.d(0, -1, 0)) < 0:
                P_['f'][k] = f[::-1]
    for sx in (1, -1):                                                     # eyes: white-hot along the middle, teal where they end
        e = Fr(A_.p(sx * 0.099, -0.135, 0.066), A_.R.to_4x4() @ Matrix.Rotation(rad(-sx * 24), 4, 'Y')); out = [(-0.084, -0.034), (-0.052, -0.008), (-0.012, 0.022), (0.036, 0.05), (0.09, 0.07), (0.088, 0.03), (0.07, -0.008), (0.036, -0.034), (-0.004, -0.046), (-0.046, -0.044)]
        k = len(out); mc = V((0.028, 0.0)) if False else (0.03, 0.002); rg = lambda q, y: [e.p((mc[0] + (x - mc[0]) * q) * sx, y, mc[1] + (z - mc[1]) * q) for x, z in out]
        vs = rg(1.13, 0.012) + rg(0.9, -0.006) + rg(0.55, -0.014) + [e.p(mc[0] * sx, -0.018, mc[1])]; fs = [[j * k + i, j * k + (i + 1) % k, (j + 1) * k + (i + 1) % k, (j + 1) * k + i] for j in (0, 1) for i in range(k)] + [[2 * k + i, 2 * k + (i + 1) % k, 3 * k] for i in range(k)]
        lit(m, vs, fs, [ABYSS] * k + [CYB] * k + [mix(CYB, CORE, 0.8)] * k + [CORE], 'grin', out=A_.d(0, -1, 0))
    x = -0.176                                                             # a barcode for a mouth. It scans as you
    for w_, gp in ((0.013, 0.012), (0.027, 0.013), (0.012, 0.010), (0.011, 0.016), (0.034, 0.012), (0.013, 0.012), (0.013, 0.014), (0.025, 0.012), (0.011, 0.010), (0.031, 0.013), (0.011, 0.012), (0.017, 0.0)):
        c = x + w_ / 2; q = (c / 0.176) ** 2; zc = -0.115 + 0.088 * q; hh = 0.066 * (1 - 0.6 * q); y0 = -0.142 + 0.02 * q; vs, vc = [], []
        for z, k in ((1.0, 0.2), (0.62, 0.8), (0.0, 1.0), (-0.62, 0.8), (-1.0, 0.2)):
            for xx, b_ in ((-0.5, 0.0), (0.0, 1.0), (0.5, 0.0)):
                j = k * (0.45 + 0.55 * b_); vs.append(A_.p(c + xx * w_, y0 - 0.012 * b_ * (0.4 + 0.6 * k), zc + z * hh)); vc.append(mix(DEEP, CYB, j * 2) if j < 0.5 else mix(CYB, CORE, (j - 0.5) * 1.7))
        lit(m, vs, [[r_ * 3 + i, r_ * 3 + i + 1, r_ * 3 + i + 4, r_ * 3 + i + 3] for r_ in range(4) for i in range(2)], vc, 'grin', out=A_.d(0, -1, 0)); x += w_ + gp
    # nobody took the tag off
    h0, h1 = hood(0.66, 0.2), hood(0.66, 0.42); nn = (h0 - (Hc + V((0, 0, 0.0)))); nn = (nn - (h1 - h0).normalized() * nn.dot((h1 - h0).normalized())).normalized(); tg = Fr((h0 + h1) * 0.5 + nn * 0.035, frame_zy(nn, h1 - h0).to_4x4())
    m.bx(tg.p(0, 0, 0), (0.085, 0.22, 0.045), PAP, 'head', rot=tg.r(), mat=W_, bevel=0.016); m.lathe([(0, 0), (0.05, 0.0), (0.046, 0.022), (0.02, 0.036), (0, 0.038)], light(PAP, 0.4), 'head', base=tg.p(0, -0.055, 0.018), axis=nn, n=10, mat=W_); lit_lathe(m, [(0.024, 0.0, C('#5a0a06')), (0.015, 0.015, C('#ff3a28')), (0, 0.021, C('#ffd0b0'))], tg.p(0, 0.07, 0.02), nn, 'head', n=8)
    # ---- sleeves like church bells, and hands that have not seen daylight since the last receipt
    for sx in (1, -1):
        nm = r_side(sx); s0_ = V((sx * 0.25, 0.0, 1.44)); el = s0_ + (V((sx * 0.2, -0.16, -0.22)) if sx > 0 else V((sx * 0.17, -0.06, -0.28))); wr = el + (V((sx * 0.06, -0.33, 0.06)) if sx > 0 else V((sx * 0.02, -0.17, -0.22))); sh = V((sx * 0.215, 0.0, 1.40))
        m.bone('fore' + nm, el, 'arm' + nm)
        path = [sh, sh.lerp(el, 0.5) + V((0, 0.0, -0.012)), el, el.lerp(wr, 0.42)]; NS, JS = 11, 12                       # the sleeve: thin at the shoulder, so the cape can lie over it, and all its slack hangs at the elbow
        def slv(i, j, sh=sh, el=el, path=path):
            v = j / JS; c = _curve(path, v); d_ = (_curve(path, min(1, v + 0.03)) - _curve(path, max(0, v - 0.03))).normalized(); y_ = frame_zy(d_, (0, 0, 1)); a = math.tau * i / NS; s_ = math.sin(a); at_ = math.exp(-((v - 0.64) / 0.2) ** 2)
            f = math.sin(v * 44 + 1.1 * math.cos(a) + sx); r_ = _lerpk(v, (0.05, 0.066, 0.078, 0.088, 0.074, 0.066)) + 0.017 * f * at_; return c + y_ @ V((r_ * math.cos(a), r_ * s_, 0)) + V((0, 0, -0.045 * max(0, -s_) * math.exp(-((v - 0.52) / 0.18) ** 2))), f * at_, s_
        S_ = [[slv(i, j) for i in range(NS)] for j in range(JS + 1)]; vs = [q[0] for r_ in S_ for q in r_]; vc = []
        for j, r_ in enumerate(S_):
            for p, f, s_ in r_:
                c = mix(CL, CLM, 0.5 - 0.4 * s_); c = mix(c, VAL, min(0.9, 0.9 * max(0, -f) + 0.45 * max(0, -s_))); c = mix(c, RDG, 0.6 * max(0, f) + 0.28 * max(0, s_) ** 2); vc.append(tuple(x * (1 + 0.25 * speck(p, 10, 6)) for x in c))
        fs = [[j * NS + i, j * NS + (i + 1) % NS, (j + 1) * NS + (i + 1) % NS, (j + 1) * NS + i] for j in range(JS) for i in range(NS)]; q = fs[0]
        if (vs[q[1]] - vs[q[0]]).cross(vs[q[2]] - vs[q[0]]).dot(vs[q[0]] - sh) < 0:
            fs = [f[::-1] for f in fs]
        raw(m, vs, fs, CL, 'arm' + nm, M_, vc=vc, w=[_tw(('arm' + nm, 'fore' + nm), ss(j / JS, 0.5, 0.82)) for j in range(JS + 1) for i in range(NS)], thr=75, aok=0.7)
        d = (wr - el).normalized(); y = frame_zy(d, (0, 0, 1)); Lb = (wr - el).length * 0.78; hang = 0.26 if sx > 0 else 0.10; flare = 0.085 if sx > 0 else 0.07
        def cuff(u, v, k=0.0, y=y, wr=wr, d=d, Lb=Lb, hang=hang, flare=flare):       # u = 0.25 on top, 0.75 below: the mouth of the bell leans back and its lip hangs
            a = math.tau * u; s_ = math.sin(a); f = math.sin(4 * a + 0.7) + 0.4 * math.sin(7 * a + 2); rr = 0.076 + flare * v ** 1.5 + k + 0.021 * f * v ** 1.3; dn = max(0, -s_)
            return wr + d * (-Lb + (Lb + 0.02) * v - 0.05 * dn * v) + y @ V((rr * math.cos(a) * (1 + 0.1 * v), rr * s_, 0)) + V((0, 0, -hang * v ** 1.8 * dn ** 1.2 * (0.86 + 0.14 * math.sin(u * 60))))
        def cufc(u, v):
            a = math.tau * u; f = math.sin(4 * a + 0.7) + 0.4 * math.sin(7 * a + 2); c = mix(CL, CLM, 0.5 * v + 0.3 * max(0, -math.sin(a))); c = mix(c, CLD, 0.8 * max(0, -f) * min(1, v * 2)); c = mix(c, DUST, 0.55 * max(0, f - 0.2) * (0.5 + 0.5 * max(0, math.sin(a)))); return mix(RIM, CYB, 0.4) if v > 0.97 else c
        NC = 24
        for sg in (1, -1):                                                 # outside, and a lining that goes dark at once
            KC = 5 if sg > 0 else 3
            vs = [cuff(i / NC, j / KC if sg > 0 else (0.12, 0.6, 0.93, 1.0)[j], 0.0 if sg > 0 else -0.012) for j in range(KC + 1) for i in range(NC)]; fs = [[j * NC + i, j * NC + (i + 1) % NC, (j + 1) * NC + (i + 1) % NC, (j + 1) * NC + i] for j in range(KC) for i in range(NC)]
            if sg < 0:                                                     # nobody looks out through the elbow
                m.lathe([(0.10, 0.0), (0.0, 0.004)], C('#2c1d44'), 'fore' + nm, base=wr - d * (Lb * 0.86), axis=d, n=8, mat=M_); m.pieces[-1]['aok'] = 0.1
            f = fs[NC + NC // 4]; o = (vs[f[1]] - vs[f[0]]).cross(vs[f[2]] - vs[f[0]]).dot(y @ V((0, 1, 0))) * sg
            raw(m, vs, fs if o > 0 else [f[::-1] for f in fs], CL, 'fore' + nm, M_, vc=[cufc(i / NC, j / KC) if sg > 0 else (C('#2c1d44'), C('#46325f'), C('#554070'), mix(C('#6a5a90'), CYB, 0.5))[j] for j in range(KC + 1) for i in range(NC)], thr=75, aok=0.7 if sg > 0 else 0.2)
        if sx > 0:
            hand3(m, wr + d * 0.115, d + V((0, 0, 0.08)), (0, -0.2, -1), 0.128, HAND, 'foreL', 'hands', H_, thumb=1, curl=(0.3, 0.12, 0.18, 0.4), spread=1.1, long=1.65, thin=0.8); m.tube([wr - d * 0.24, wr - d * 0.12, wr + d * 0.02, wr + d * 0.09], [0.047, 0.043, 0.031, 0.042], HAND, 'foreL', fuse='hands', mat=H_, n=8)
            hd, hs_ = (d + V((0, 0, 0.08))).normalized(), 0.128; hp = V((0, -0.2, -1)); hp = (hp - hd * hp.dot(hd)).normalized(); hw = hd.cross(hp)      # what it points with ends in a splinter of its own light
            for i, k in enumerate((0.3, 0.12, 0.18, 0.4)):
                L = hs_ * 1.65 * (1.1, 1.25, 1.18, 0.92)[i]; e = (hd + hw * (i - 1.5) * 0.55).normalized(); o_ = wr + d * 0.115 + hd * hs_ * 0.42 + hw * (i - 1.5) * 0.3 * hs_; a_, b_ = o_ + e * L * 0.5 + hp * k * hs_ * 0.12, o_ + e * L * (1 - 0.35 * k) + hp * k * hs_ * 0.75; f_ = (b_ - a_).normalized(); y4 = frame_zy(f_, hp)
                lit(m, [b_ - f_ * 0.012 + y4 @ V((0.0098 * math.cos(math.tau * j / 4), 0.0098 * math.sin(math.tau * j / 4), 0)) for j in range(4)] + [b_ + f_ * 0.03 + hp * 0.008], [[j, (j + 1) % 4, 4] for j in range(4)], [mix(HAND, CYB, 0.55)] * 4 + [CYB], 'foreL', out=None)
        else:
            hr = wr + d * 0.1; grip_(m, hr, (0, 1, 0), d, 0.075, HAND, 'foreR', H_); m.tube([wr - d * 0.22, wr - d * 0.1, wr, hr - d * 0.03], [0.045, 0.042, 0.032, 0.042], HAND, 'foreR', fuse='hands', mat=H_, n=8)
        for q, r_, c, k in ((wr - d * 0.22, 0.10, C('#5f5270'), 0.8), (wr + d * 0.4, 0.13, C('#6a6078'), 0.45)):
            m.paint(q, r_, c, k, group='hands')
    m.group('hands', voxel=0.0095, tris=820); m.paint((0, 0.1, 0.85), (0.6, 0.7, 0.55), C('#3a2856'), 0.8, group='coat')
    # ---- its card, stamped nine times out of ten, and the price tags it pulled off everything
    cp = V((0.0, -0.315, 1.30)); m.bone('card', cp, 'chest'); K = Fr((0.015, -0.36, 1.0), (-4, 5, 7)); kw, kh = 0.105, 0.135
    for sx in (1, -1):
        m.fin([V((sx * 0.13, -0.27, 1.34)), V((sx * 0.105, -0.275, 1.34)), K.p(-0.012 + sx * 0.012, 0.0, kh + 0.03), K.p(0.012 + sx * 0.012, 0.0, kh + 0.03)], 0.008, MAG, 'card', mat=M_)
    m.bx(K.p(0, 0, kh + 0.02), (0.05, 0.022, 0.04), C('#c9d2de'), 'card', rot=K.r(), mat=W_, bevel=0.004); m.bx(K.p(0, 0, 0), (2 * kw, 0.014, 2 * kh), C('#ffe9a8'), 'card', rot=K.r(), mat=H_, bevel=0.012); kf = flat(Fr(K.p(0, -0.0072, 0), K.R.to_4x4()))
    bar = lambda x0, z0, x1, z1, c, o=0.002: poly_on(m, kf, [(x0, z0), (x1, z0), (x1, z1), (x0, z1)], o, c, 'card', H_)
    bar(-kw * 0.94, kh * 0.52, kw * 0.94, kh * 0.94, C('#d8248c')); words(m, Fr(K.p(0, -0.0125, kh * 0.73), K.R.to_4x4()), '-90%', 0.06, PAPERW, 'card', H_, w=0.24)
    for i in range(10):
        x, z = (-0.76 + 0.38 * (i % 5)) * kw, (0.2 - 0.62 * (i // 5)) * kh; poly_on(m, kf, [(x + 0.0175 * math.cos(math.tau * k / 7), z + 0.0175 * math.sin(math.tau * k / 7)) for k in range(7)], 0.002, SALE if i < 9 else C('#c9a860'), 'card', H_)
    tp = cloak(rad(-28), 0.36, 0.05); m.bone('tags', tp, 'tail1'); m.lathe([(0.03, -0.007), (0.042, 0), (0.03, 0.007), (0.022, 0), (0.03, -0.007)], C('#d8dde6'), 'tags', base=tp, axis=(0.6, -0.6, 0.5), n=10, mat=W_)
    for i, (dx, dz, c, k_) in enumerate(((0.72, -0.8, STICK, SALE), (0.2, -1.05, SALE, PAPERW), (-0.36, -0.95, STICK, SALE))):
        tagcard(m, tp + V((0, -0.012 * i, -0.02)), 'tags', d=V((dx * 0.85, -0.35 - 0.1 * i, dz)), side=(0.8, 0.5, 0.2 * (i - 1)), s=0.95 + 0.12 * (i % 2), col=c, ink=k_, string=0.05 + 0.03 * i, mat=H_)
    # ---- a basket of things that used to be in the shop: lights, mostly
    b0 = hr + V((0, 0, 0.0)); m.bone('basket', b0, 'foreR'); ct = b0 + V((-0.02, 0, -0.33)); w0, l0, h0 = 0.2, 0.29, 0.2
    pt = lambda x, y, z: ct + V((x * w0 * (1 + 0.14 * z), y * l0 * (1 + 0.12 * z), z * h0 * 0.5))
    for z, r0 in ((1, 0.024), (0.1, 0.014), (-1, 0.02)):
        c_ = [pt(sx, sy, z) for sx, sy in ((1, 1), (-1, 1), (-1, -1), (1, -1))]; wire(m, c_ + [c_[0]], r0, dark(BSK, 0.75) if z < 1 else light(BSK, 0.12), 'basket', n=5, mat=W_)
    for i in range(6):
        t = -1 + 2 * i / 5
        for s_ in (1, -1):
            m.bx((pt(s_, t, 1) + pt(s_, t, -1)) * 0.5, (0.018, 0.05, h0), dark(BSK, 0.7), 'basket', rot=(0, s_ * 7, 0), mat=W_, bevel=0)
            if i < 5:
                m.bx((pt(t * 0.8 + 0.16, s_, 1) + pt(t * 0.8 + 0.16, s_, -1)) * 0.5, (0.045, 0.018, h0), dark(BSK, 0.7), 'basket', rot=(-s_ * 9, 0, 0), mat=W_, bevel=0)
    m.bx(ct - V((0, 0, h0 * 0.5)), (w0 * 1.7, l0 * 1.75, 0.02), dark(BSK, 0.35), 'basket', mat=W_, bevel=0)
    wire(m, [pt(0, -1, 1), pt(0, -0.75, 1) + V((0, 0, 0.16)), b0 + V((0, -0.08, 0.0)), b0 + V((0, 0.08, 0.0)), pt(0, 0.75, 1) + V((0, 0, 0.16)), pt(0, 1, 1)], 0.014, light(BSK, 0.3), 'basket', n=5, mat=W_)
    HUE = ((ABYSS, DEEP, CYB, CORE), (C('#1c0420'), C('#6a1278'), C('#c23ccc'), C('#ffe6ff')), (ABYSS, DEEP, CYB, CORE))
    for i, (x, y, z, r_) in enumerate(((-0.42, -0.55, 0.45, 0.088), (0.35, -0.02, 0.6, 0.10), (-0.30, 0.55, 0.5, 0.092))):       # lit from the bottom like the last drink in the bar: dark glass shoulders, a proper neck, a label
        p = pt(x, y, z); ax = V((0.3 * (i - 1), 0.2, 1)).normalized(); bn = 'bt%d' % i; m.bone(bn, p, 'basket'); lk = lambda pr, c, mt, n=11, vc=None, **k: m.lathe([(a * r_, h * r_) for a, h in pr], c, bn, base=p, axis=ax, n=n, mat=mt, thr=180, **k); h_ = HUE[i]
        lit_lathe(m, [(q * r_, h * r_, c) for q, h, c in ((0.0, -1.0, h_[0]), (0.8, -0.95, h_[0]), (1.0, -0.6, h_[1]), (1.02, -0.05, mix(h_[1], h_[2], 0.25)), (1.0, 0.28, mix(h_[1], h_[2], 0.8)), (0.93, 0.44, mix(h_[2], h_[3], 0.85)), (0.9, 0.46, h_[1]))], p, ax, bn, n=12)
        lk([(0.95, 0.44), (0.99, 0.48), (0.9, 0.62)], C('#8fd6e0'), W_, 12); lk([(0.9, 0.62), (0.62, 0.88), (0.36, 1.02), (0.31, 1.2), (0.31, 1.62)], GLS, W_, 8); lk([(0.31, 1.62), (0.42, 1.64), (0.42, 1.76), (0.33, 1.78)], C('#8fd6e0'), W_, 8); lk([(0.3, 1.76), (0.33, 2.02), (0, 2.05)], (PINK, PAP, C('#e8c64a'))[i], W_, 6)
        fz = frame_zy(ax, (0, 1, 0))
        for a in (0.4, 2.7, 4.6):                                          # light caught on the shoulder
            q = lambda a_, rr, h: p + fz @ V((rr * r_ * math.cos(a_), rr * r_ * math.sin(a_), h * r_)); lit(m, [q(a, 0.89, 0.66), q(a + 0.3, 0.89, 0.66), q(a + 0.24, 0.62, 0.92), q(a + 0.08, 0.62, 0.92)], [[0, 1, 2, 3]], [C('#bff4ff')] * 2 + [DEEP] * 2, bn, out=ax)
        LB = Loft(p, ax, [(-0.42 * r_, 1.03 * r_, 1.03 * r_), (-0.15 * r_, 1.1 * r_, 1.1 * r_), (0.1 * r_, 1.1 * r_, 1.1 * r_)]); LB.wrap(m, -0.36, 0.0, 0, 1, 5, 1, 0.004, PAPERW, bn, W_); LB.wrap(m, -0.31, -0.05, 0.3, 0.62, 4, 1, 0.008, (PINK, SALE, VOID)[i], bn, W_)
    # ---- and a receipt that never ends
    rp = [pt(0.3, 0.7, 1.0), pt(-0.4, 1.4, 1.9), pt(-1.4, 2.0, 1.2), pt(-0.9, 2.9, 0.1), pt(-1.8, 3.8, -0.5), pt(-1.2, 4.7, 0.4)]
    for i in range(3):
        m.bone('rc%d' % (i + 1), rp[i + 1], 'rc%d' % i if i else 'basket')
    m.sheet(lambda u, v: _curve(rp, v) + V(((u - 0.5) * 0.15, 0, 0.012 * math.sin(v * 30))), 2, 18, 0.008, PAP, None, mat=H_, back=0.85, thr=80, vc=lambda u, v: mix(PAP, C('#5a5a80'), 0.55 if int(v * 36) % 2 and 0.1 < v < 0.9 else 0.0), wfn=lambda u, v: _tw(('basket', 'rc1', 'rc2', 'rc3'), v * 3.6))

    wave = lambda t, k=1.0, n=1: {'tail1': R(3 * k * sn(t * n), 3 * k * sn(t * n, 0.2), 4 * k * sn(t * n)), 'tail2': R(6 * k * sn(t * n, -0.15), 0, 9 * k * sn(t * n, -0.15)), 'tail3': R(9 * k * sn(t * n, -0.3), 0, 16 * k * sn(t * n, -0.3)), 'rc1': R(7 * k * sn(t * n, -0.1), 0, 8 * k * sn(t * n, 0.1)), 'rc2': R(10 * k * sn(t * n, -0.25), 0, 10 * k * sn(t * n, -0.1)), 'rc3': R(14 * k * sn(t * n, -0.4), 0, 14 * k * sn(t * n, -0.25)), 'peak': R(9 * k * sn(t * n, -0.2), 0, 11 * k * sn(t * n, 0.1)), 'card': R(-3 + 3 * k * sn(t * n, -0.2), 0, 7 * k * sn(t * n, -0.12)), 'tags': R(4 * k * sn(t * n, 0.3), 0, 10 * k * sn(t * n, -0.2))}
    m.clip('idle', 3.0, lambda t: merge({'body': T(0.03 * sn(t), 0, 0.045 * sn(t, 0.1), 2 * sn(t), 3 * sn(t, 0.2), 0), 'chest': R(2 * sn(t, 0.2), 0, 4 * sn(t)), 'head': R(-4 + 4 * sn(t, 0.3), 22 * (seg(t, 0.3, 0.42) - seg(t, 0.72, 0.86)), 10 * sn(t, 0.4)), 'armL': R(-6 * sn(t), 0, 5 * sn(t)), 'foreL': R(-10 * bump(t, 0.4, 0.6, 0.8), 0, 0), 'armR': R(3 * sn(t, 0.3), 0, 0), 'basket': R(6 * sn(t, 0.1), 5 * sn(t, 0.4), 0)}, wave(t)), True)
    m.clip('move', 0.9, lambda t: merge({'body': T(0, 0, 0.02 + 0.035 * sn(t), 17, 4 * sn(t), 0), 'chest': R(4, 0, 5 * sn(t)), 'head': R(-40 + 3 * sn(t, 0.2), 10 * sn(t, 0.2), 14 * sn(t, 0.1)), 'peak': R(-26, 0, 0), 'armL': R(-30 + 6 * sn(t), 0, 0), 'foreL': R(6, 0, 0), 'armR': R(10, 0, 0), 'basket': R(16 + 8 * sn(t, 0.2), 5 * sn(t), 0)}, {'tail1': R(10, 0, 0), 'tail2': R(14, 0, 0), 'tail3': R(8, 0, 0)}, wave(t, 1.3)), True)
    WIND = {'body': T(0, 0.14, 0.12, -16, 0, 18), 'chest': R(-14, 0, 22), 'head': R(-2, 0, -32), 'armL': R(-60, -40, 0), 'foreL': R(-50, 0, 0), 'armR': R(16, 30, 0), 'basket': R(4, 0, 0), 'tail1': R(16, 0, 0), 'tail2': R(20, 0, 0), 'peak': R(20, 0, 0), 'card': R(14, 0, -14), 'tags': R(20, 0, -20)}
    HIT = {'body': T(0, -0.38, -0.04, 24, 0, -20), 'chest': R(16, 0, -26), 'head': R(-44, 0, 34), 'armL': R(-10, 14, 0), 'foreL': R(34, 0, 0), 'armR': R(34, 16, 0), 'basket': R(40, 0, 0), 'tail1': R(-14, 0, 0), 'tail2': R(-20, 0, 0), 'tail3': R(-20, 0, 0), 'rc1': R(-20, 0, 0), 'peak': R(-40, 0, 0), 'card': R(-46, 0, 18), 'tags': R(-50, 0, 24)}
    m.clip('attack', 0.62, lambda t: seq(t, [(0, {}), (0.3, WIND, 'o'), (0.48, HIT, 'I'), (0.62, {**HIT, 'armL': R(20, 24, 0), 'peak': R(-60, 0, 0)}, 'o'), (1, {})]), False)
    m.clip('cast', 1.2, lambda t: merge({'body': T(0, 0, 0.08 + 0.02 * sn(t * 2), -8, 0, 0), 'head': R(2, 5 * sn(t * 4), 0), 'armL': R(-4 + 4 * sn(t * 2), 14, 0), 'foreL': R(-4, 0, 6 * sn(t * 2)), 'armR': R(-50, 14, 0), 'foreR': R(-30, 0, 0), 'basket': R(70 + 8 * sn(t * 4), 6 * sn(t * 4, 0.2), 0)}, wave(t, 1.6, 2)), True)
    m.clip('hit', 0.36, lambda t: seq(t, [(0, {}), (0.22, {'body': T(0.05, 0.16, 0.03, -16, 10, -14), 'head': R(-14, -26, -10), 'armL': R(-6, -44, 0), 'foreL': R(-24, 0, 0), 'armR': R(-30, 30, 0), 'basket': R(-40, 0, 0), 'tail1': R(20, 0, 10), 'tail2': R(26, 0, 16), 'rc1': R(30, 0, 0), 'peak': R(-50, 0, 20), 'card': R(-34, 0, 26), 'tags': R(-24, 0, -30)}, 'o'), (1, {})]), False)
    # ---- lets go of the basket, and is then only a coat that somebody dropped. The grin goes last
    LET = {'body': T(0.0, 0.10, 0.10, -12, 0, -8), 'chest': R(-10, 0, 0), 'head': R(-16, 14, 0), 'armL': R(-40, -46, 0), 'foreL': R(-30, 0, 0), 'armR': R(-24, 24, 0), 'peak': R(-30, 0, 0), 'tail1': R(8, 0, 0)}
    bz = ct.z - 0.5 * h0; BK = {'basket': (b0 + V((-0.34, -0.16, 0.022 - bz)), (0, 0, -34))}
    cl_ = lambda bn, z, s=1.0, dx=0.0, dy=0.0: (V((m.bones[bn][0].x + dx, m.bones[bn][0].y + dy, 0)) + V((0, 0, z)), (0, 0, 0), s)
    HEAP = land(m, {'body': (V((0, 0.02, 0.5)), (0, 0, 0)), 'chest': (V((0, 0, 0.6)), (0, 0, 0)),
                    'ctop': cl_('ctop', 0.115, (1.12, 1.12, 0.42)), 'cmid': cl_('cmid', 0.115, (1.18, 1.18, 0.36)), 't1c': cl_('t1c', 0.13, (1.2, 1.2, 0.34)), 't2c': cl_('t2c', 0.085, (1.15, 1.15, 0.34)), 'tail3': cl_('tail3', 0.02, (1, 1, 0.3)),
                    'head': (V((0.04, -0.02, 0.085)), (-46, 16, 14), 0.9), 'armL': (V((0.27, -0.02, 0.16)), (52, 0, 24)), 'foreL': (V((0.44, -0.26, 0.10)), (-8, -84, 16)), 'armR': (V((-0.26, 0.0, 0.15)), (-30, 30, 0)), 'foreR': (V((-0.42, -0.10, 0.19)), (-50, 10, 30)), **BK,
                    'bt0': (V((-0.92, -0.80, 0.088)), (86, 0, 60)), 'bt1': (V((-0.30, -0.78, 0.10)), (0, 84, 200)), 'bt2': (V((-0.95, 0.12, 0.09)), (80, 0, -120)), 'rc1': (V((-0.62, 0.30, 0.03)), (0, 0, 20)), 'rc2': (V((-0.7, 0.62, 0.02)), (0, 0, 30)), 'rc3': (V((-0.8, 0.95, 0.02)), (0, 0, 10)), 'card': (V((0.12, -0.36, 0.05)), (-87, 0, 24)), 'tags': (V((0.52, 0.16, 0.04)), (-84, 0, 60))})
    HEAP['peak'] = R(26, 0, 30)
    def dead(t):
        p = seq(t, [(0, {}), (0.14, LET, 'o'), (0.22, LET), (0.62, HEAP, 'I'), (1, HEAP)]); bk = seq(t, [(0, {}), (0.14, LET, 'o'), (0.46, HEAP, 'I'), (0.52, {**HEAP}, 'o'), (1, HEAP)])
        q = {**p}
        k = seg(t, 0.62, 0.72) - seg(t, 0.72, 0.9)
        if 'peak' in q:
            q['peak'] = list(q['peak']); q['peak'][3] += 14 * k
        fl = 1.0 - 0.75 * bump(t, 0.60, 0.64, 0.68) - 0.9 * bump(t, 0.72, 0.75, 0.79); off_ = seg(t, 0.84, 0.92); s_ = max(0.02, fl * (1 - off_)); q['grin'] = P((0, 0.05 * off_, 0), (0, 0, 0), (1 - 0.5 * off_, 1, s_)); return q
    m.clip('death', 1.4, dead, False)
    glow_clips(m, 'lampF', dict(idle=lambda t: 0.62 + 0.06 * sn(t * 2), move=0.7, attack=lambda t: flare_up(t, 0.02, 0.28, 0.6, 0.95, 0.65, 1.3), cast=lambda t: 1.15 + 0.12 * sn(t * 4), hit=0.5, death=lambda t: 0.62 * (1 - 0.8 * bump(t, 0.60, 0.64, 0.68)) * (1 - seg(t, 0.72, 0.9))))
