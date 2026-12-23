# Hook, Line & Stranded: the player's hands, sculpted as one signed-distance field per pose and meshed.
#   node tools/slot.mjs "C:/Program Files/Blender Foundation/Blender 5.1/blender.exe" --background --factory-startup --python tools/blender/gear/hands.py -- [pose ...]
# Everything is built as a LEFT hand (palm down: fingers +Y, back +Z, thumb +X, wrist at the origin, millimetres), then moved
# so the thing it holds sits on the origin; right hands are mirrored. Output: assets/gear/hand_<pose>.bin (tools/sculta/gear/FORMAT).
import gzip, bpy, bmesh, numpy as np, json, os, sys, struct, time
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '..', '..', '..', 'assets', 'gear')
rng = np.random.default_rng(7)
F = np.float32
def V(*a): return np.array(a, float)
def unit(v): v = np.asarray(v, float); return v / np.linalg.norm(v)
def rotm(axis, a):
    x, y, z = unit(axis); c, s = np.cos(a), np.sin(a); C = 1 - c
    return np.array([[c+x*x*C, x*y*C-z*s, x*z*C+y*s], [y*x*C+z*s, c+y*y*C, y*z*C-x*s], [z*x*C-y*s, z*y*C+x*s, c+z*z*C]])
def deg(a): return a * np.pi / 180

# ------------------------------------------------------------------ skeleton
MCP = {'index': V(25, 93, 0), 'middle': V(4, 96, 2.5), 'ring': V(-15.5, 89, 1), 'pinky': V(-32, 79, -3)}
LEN = {'index': (45, 26, 20), 'middle': (49, 30, 21), 'ring': (45, 28, 21), 'pinky': (36, 20, 18)}
RAD = {'index': (10.4, 9.2, 8.1, 7.1), 'middle': (10.6, 9.4, 8.3, 7.3), 'ring': (10.0, 8.8, 7.8, 6.9), 'pinky': (8.8, 7.7, 6.9, 6.1)}
FAN = {'index': 5, 'middle': 1, 'ring': -4, 'pinky': -11}
TB, TL, TR = V(19, 18, -9), (45, 33, 25), (13.5, 11.2, 10.4, 8.6)

def seg_line(p, q, a, d, lo=-1e9, hi=1e9, n=24): # least distance from segment p-q to the held axis a + t d
    t = np.linspace(0, 1, n)[:, None]; x = p + (q - p) * t; s = np.clip((x - a) @ d, lo, hi); return np.linalg.norm(x - a - s[:, None] * d, axis=1).min()

def solve_finger(f, a, d, R, lo, hi, squash=1.2, limits=(85, 100, 62), relax=(0, 0, 0), fan=None):
    b = deg(FAN[f] if fan is None else fan); ax = V(np.cos(b), -np.sin(b), 0); u = V(np.sin(b), np.cos(b), 0)
    pts, dirs, tot, p = [MCP[f]], [], 0, MCP[f]
    for k in range(3):
        r = (RAD[f][k] + RAD[f][k+1]) / 2; best = 0
        for q in np.arange(0, limits[k] + 0.1, 1.0):
            v = rotm(ax, -deg(tot + q)) @ u
            if seg_line(p + v * 2, p + v * LEN[f][k], a, d, lo, hi) < R + r - squash: break
            best = q
        tot += max(0, best - relax[k]); v = rotm(ax, -deg(tot)) @ u; p = p + v * LEN[f][k]; pts.append(p); dirs.append(v)
    return pts, ax

def solve_thumb(cost, n=60000):
    # three bones on spherical angles; random search then polish
    def chain(a):
        d0 = np.stack([np.cos(a[:, 1]) * np.sin(a[:, 0]), np.cos(a[:, 1]) * np.cos(a[:, 0]), np.sin(a[:, 1])], 1)
        P = [np.repeat(TB[None], len(a), 0)]; D = [d0]; P.append(P[0] + d0 * TL[0])
        for k, (i, j) in enumerate(((2, 3), (4, 5))):
            # bend in a local frame
            w = D[-1]; ref = np.cross(w, np.array([0, 0, 1.0])); ref /= np.linalg.norm(ref, axis=1)[:, None] + 1e-9; up = np.cross(ref, w)
            nd = w + ref * np.tan(a[:, i])[:, None] + up * np.tan(a[:, j])[:, None]; nd /= np.linalg.norm(nd, axis=1)[:, None]; D.append(nd); P.append(P[-1] + nd * TL[k+1])
        return P, D
    lo = np.array([deg(-10), deg(-75), deg(-40), deg(-40), deg(-60), deg(-20)]); hi = np.array([deg(100), deg(30), deg(40), deg(40), deg(60), deg(20)])
    a = lo + (hi - lo) * rng.random((n, 6)); c = cost(*chain(a)); best = a[np.argsort(c)[:300]]
    for it in range(40):
        s = 0.25 * 0.86 ** it; a = np.clip(np.repeat(best, 12, 0) + rng.normal(0, s, (len(best) * 12, 6)) * (hi - lo) * 0.5, lo, hi); a = np.vstack([best, a]); c = cost(*chain(a)); best = a[np.argsort(c)[:200]]
    P, D = chain(best[:1]); print('thumb cost', c.min()); return [p[0] for p in P]

def line_dist(P, a, d, lo=-1e9, hi=1e9):
    s = np.clip((P - a) @ d, lo, hi); return np.linalg.norm(P - a - s[:, None] * d, axis=1), s
def segs_dist(A, B, pts, n=7): # many segments A-B against a fixed polyline
    t = np.linspace(0, 1, n); m = np.full(len(A), 1e9)
    for k in range(len(pts) - 1):
        for s in np.linspace(0, 1, n):
            q = pts[k] + (pts[k+1] - pts[k]) * s
            for u in t: m = np.minimum(m, np.linalg.norm(A + (B - A) * u - q, axis=1))
    return m

# ------------------------------------------------------------------ field
def smin(a, b, k): h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def cone(p, a, b, ra, rb, flat=1.0, up=None):
    ab = b - a; L2 = ab @ ab; pa = p - a; t = np.clip(pa @ ab / L2, 0, 1); q = pa - t[:, None] * ab
    if up is not None and flat != 1.0: q = q + np.outer(q @ up, up) * (1 / flat - 1)
    return np.sqrt((q * q).sum(1)) - (ra + (rb - ra) * t), t
def ell(p, c, r, M=None):
    q = p - c
    if M is not None: q = q @ M
    k0 = np.sqrt(((q / r) ** 2).sum(1)); k1 = np.sqrt(((q / (np.asarray(r) ** 2)) ** 2).sum(1)) + 1e-9; return k0 * (k0 - 1) / k1
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def noise(p, s, seed=0):
    r = np.random.default_rng(seed); o = 0
    for i in range(7): k = r.normal(size=3); k *= s / np.linalg.norm(k) * r.uniform(0.7, 1.6); o = o + np.sin(p @ k + r.uniform(0, 6.28))
    return o / 4

class Hand:
    def __init__(s, fingers, axes, thumb, thumb_up, elbow):
        s.f, s.ax, s.t, s.tup = fingers, axes, thumb, thumb_up; s.elbow = elbow # elbow = direction from the wrist
        s.E = elbow * 262; s.fu = unit(V(0, 0, 1) - elbow * elbow[2]) # forearm up
        s.fs = np.cross(elbow, s.fu)
        r = np.random.default_rng(3); s.veins = []
        def vein(pts, w): s.veins.append((np.array(pts, float), w))
        vein([(-30, 30, 9), (-22, 46, 12.5), (-25, 62, 12), (-23, 76, 9)], 1.5); vein([(-22, 46, 12.5), (-10, 60, 14), (-6, 78, 12)], 1.3); vein([(2, 22, 13), (-6, 36, 13.6), (-10, 60, 14)], 1.4); vein([(14, 26, 12), (18, 48, 12), (15, 70, 11.5), (14, 84, 9)], 1.4)
        e, u, w = s.elbow, s.fu, s.fs
        vein([V(2, 22, 13), e*22 + u*19 + w*2, e*70 + u*23 - w*6, e*120 + u*28 - w*2, e*190 + u*36 + w*6], 1.7); vein([V(-30, 30, 9), e*18 + u*14 - w*18, e*75 + u*19 - w*17, e*120 + u*28 - w*2], 1.5)
    def forearm(s, p):
        t = p @ s.elbow; a = p @ s.fu; b = p @ s.fs; T = np.clip(t / 262, -0.12, 1.1); tip = ss(4, -34, t)
        rx = 26.5 + 1.5 * ss(0, .1, T) + 17 * ss(0.12, 0.85, T); ry = 18.5 + 17 * ss(0.05, 0.8, T)
        ry = ry + 2.0 * np.exp(-((T - .5) / .2) ** 2); rx = rx * (1 - 0.30 * tip); ry = ry * (1 - 0.38 * tip); q = np.sqrt((b / rx) ** 2 + (a / ry) ** 2) + 1e-6
        d = (q - 1) * np.minimum(rx, ry) * 0.93; end = np.maximum(-t - 30, t - 275); return np.where(end > 0, np.sqrt(np.maximum(d, 0) ** 2 + end ** 2) , np.maximum(d, end * 0 + d)), T
    def parts(s, p, detail=True):
        fa, T = s.forearm(p); d = fa
        d = smin(d, cone(p, s.elbow * 8 - s.fs * 21 + s.fu * 9, s.elbow * 14 - s.fs * 21 + s.fu * 9, 7.5, 6)[0], 9) # ulna head
        up = V(0, 0, 1); palm = None
        for f in ('index', 'middle', 'ring', 'pinky'): # metacarpals make the palm
            m = MCP[f]; c, _ = cone(p, V(m[0] * 0.62, 6, -1), m - V(0, 5, 3.5), 13.0, 12.2 if f != 'pinky' else 11, 0.86, up); palm = c if palm is None else smin(palm, c, 11)
        d = smin(d, palm, 20)
        d = smin(d, ell(p, V(-24, 38, -8), (16, 33, 14)), 9) # heel of the hand
        T0, T1, T2, T3 = s.t
        th, _ = cone(p, T0, T1, 15.5, 12.0); mid = (T0 + T1) / 2; d = smin(d, th, 12)
        d = smin(d, cone(p, T0 * 0.6 + T1 * 0.4 + V(-7, 3, -4), T1 * 0.5 + T0 * 0.5 + V(-9, 8, -2), 13, 9)[0], 10)
        web = cone(p, T1 * 0.55 + T0 * 0.45, MCP['index'] + V(-3, -16, -5), 8.0, 9.5)[0]; d = smin(d, web, 13)
        for f in ('index', 'middle', 'ring', 'pinky'):
            m = MCP[f]; d = smin(d, np.linalg.norm(p - (m + V(0, -2, 2.2)), axis=1) - (9.6 if f != 'pinky' else 8), 5) # knuckles
            if detail: d = smin(d, cone(p, V(m[0] * .35, 18, 9.6), m + V(0, -8, 8.2), 1.5, 1.7)[0], 7.5) # tendons
        if detail:
            for pts, w in s.veins:
                v = None
                for k in range(len(pts) - 1):
                    c = cone(p, pts[k], pts[k+1], w, w)[0]; v = c if v is None else np.minimum(v, c)
                # veins ride the skin: a bump where the vein's line passes, whatever its depth
                d = d - 0.75 * np.exp(-(np.maximum(v + w, 0) / 2.6) ** 2) * np.exp(-(d / 5) ** 2)
        ids = np.zeros(len(p), np.int8); nail = np.zeros(len(p), F)
        far = d.copy(); groups = []
        chains = [(f, s.f[f], s.ax[f], RAD[f], LEN[f]) for f in s.f] + [('thumb', s.t[1:], None, TR[1:], TL[1:])]
        for f, P, ax, R, L in chains:
            segs = len(P) - 1; dd = None; near = None
            for k in range(segs):
                a, b = P[k], P[k+1]; v = unit(b - a); u = np.cross(ax, v) if ax is not None else unit(s.tup - v * (s.tup @ v)); 
                if u is not None and ax is not None and k == 0 and u[2] < 0 and abs(v[2]) < .5: u = -u
                last = k == segs - 1; e = b - v * (R[k+1] * 0.25 if last else 0)
                c, t = cone(p, a, e, R[k] * (1.0 if k else 1.0), R[k+1], 0.93, u); q = p - a; h = q @ v; up_ = q @ u; l = np.linalg.norm(b - a)
                # waist between joints, pad under the last bone
                c = c + 0.55 * np.sin(np.pi * np.clip(h / l, 0, 1)) * (np.abs(up_) < 99) * (0 if last else 1) * ss(4, -4, up_ * -1)
                if last: c = smin(c, ell(p, a + v * l * 0.62 - u * R[k+1] * 0.26, (R[k+1] * 0.98, R[k+1] * 0.86, l * 0.62), np.stack([np.cross(u, v), u, v], 1)), 3)
                else: c = smin(c, ell(p, a + v * l * 0.45 - u * R[k] * 0.35, (R[k] * 0.86, R[k] * 0.72, l * 0.36), np.stack([np.cross(u, v), u, v], 1)), 4) # flesh on the palm side
                if last: # nail: a curved plate let into the tip
                    w = R[k+1] * (0.80 if f != 'thumb' else 0.86); nc = a + v * (l + R[k+1] * 0.02 - w * 0.62); side = np.cross(u, v); x = (p - nc) @ side; y = (p - nc) @ v; z = (p - nc) @ u
                    rr = R[k+1] * 0.99; sx = np.abs(x) / w; sy = np.where(y > 0, y / (w * 0.95), -y / (w * 0.82)); m = (sx ** 3.2 + sy ** 3.0) ** (1 / 3.1)
                    top = rr * 0.90 - x * x / (rr * 2.3) - np.maximum(y, 0) ** 2 * 0.004
                    on = ss(1.02, 0.94, m) * (z > 0); groove = np.exp(-((m - 1.06) / 0.10) ** 2) * (z > rr * 0.2)
                    plate = np.where((m < 1.0) & (z > 0), z - top, 9); c = c + groove * 0.55
                    c = np.where((m < 1.0) & (z > 0), np.maximum(c, z - top), c); nail = np.where((m < 0.985) & (z > top - 1.6), 1, nail)
                if detail and k: # creases over and under each joint
                    j = q @ v; dor = ss(-2, 5, up_); pal = ss(2, -4, up_)
                    for o in (-3.4, -1.5, 0.4, 2.4): c = c + 0.34 * dor * np.exp(-((j - o + 0.10 * np.abs(q @ np.cross(u, v))) / 0.62) ** 2)
                    for o in (-0.8, 1.2): c = c + 0.42 * pal * np.exp(-((j - o) / 0.7) ** 2)
                    c = c - 0.9 * dor * np.exp(-((j + 0.5) / 5.0) ** 2) # knuckle
                if near is None: near = (c, t)
                dd = c if dd is None else smin(dd, c, 3.0 if not last else 2.4)
            # only the root of a finger melts into the hand; the rest just touches it
            k_ = 1.0 + 9.0 * (1 - ss(0.05, 0.55, near[1])); base = smin(far, dd, k_)
            groups.append((np.where(near[1] < 0.98, base, np.minimum(far, dd)), dd))
        res = far
        for g, dd in groups: res = smin(res, g, 0.9)
        nd = np.minimum.reduce([g[1] for g in groups]); nail = nail * (nd < 1.2)
        if detail:
            res = res + 0.08 * noise(p, 0.55, 1) + 0.18 * noise(p, 0.12, 2) + 0.05 * noise(p, 1.6, 4)
        return res, T, nail
    def d(s, p): return s.parts(p)[0]

def chunked(fn, p, n=400000): return np.concatenate([fn(p[i:i+n]) for i in range(0, len(p), n)])

def grad(fn, p, e=0.35):
    g = np.zeros_like(p)
    for k in range(3): o = np.zeros(3); o[k] = e; g[:, k] = chunked(fn, p + o) - chunked(fn, p - o)
    return g / (np.linalg.norm(g, axis=1)[:, None] + 1e-9)

def mesh_field(fn, lo, hi, h, name, target):
    # coarse pass, then surface nets where the surface is
    H = 5; n = np.ceil((hi - lo) / (h * H)).astype(int); gx = [lo[i] + (np.arange(n[i]) + 0.5) * h * H for i in range(3)]
    C = np.stack(np.meshgrid(*gx, indexing='ij'), -1).reshape(-1, 3); near = np.abs(chunked(fn, C)).reshape(n) < h * H * 1.15
    N = n * H + 1; field = np.full(N, 9.0, F); need = np.zeros(N, bool)
    idx = np.argwhere(near)
    for a in range(H + 1):
        for b in range(H + 1):
            for c in range(H + 1): need[idx[:, 0] * H + a, idx[:, 1] * H + b, idx[:, 2] * H + c] = True
    I = np.argwhere(need); field[need] = chunked(fn, lo + I * h)
    inside = field < 0; cells = np.zeros(np.array(N) - 1, bool); s = inside.astype(np.int8)
    tot = sum(s[a:N[0]-1+a, b:N[1]-1+b, c:N[2]-1+c] for a in (0, 1) for b in (0, 1) for c in (0, 1)); cells = (tot > 0) & (tot < 8)
    nd = need[:-1, :-1, :-1] & need[1:, 1:, 1:]; cells &= nd
    ci = np.argwhere(cells); vid = np.full(cells.shape, -1, np.int64); vid[cells] = np.arange(len(ci)); acc = np.zeros((len(ci), 3)); cnt = np.zeros(len(ci))
    for ax in range(3):
        for a in (0, 1):
            for b in (0, 1):
                o0 = np.zeros(3, int); others = [k for k in range(3) if k != ax]; o0[others[0]] = a; o0[others[1]] = b; o1 = o0.copy(); o1[ax] = 1
                f0 = field[tuple((ci + o0).T)]; f1 = field[tuple((ci + o1).T)]; x = (f0 < 0) != (f1 < 0); t = np.where(x, f0 / (f0 - f1 + 1e-12), 0)
                q = o0 + np.outer(t, o1 - o0); acc[x] += q[x]; cnt[x] += 1
    vert = lo + (ci + acc / cnt[:, None]) * h; quads = []
    for ax in range(3):
        u, w = [(1, 2), (2, 0), (0, 1)][ax]; sl0 = [slice(None)] * 3; sl1 = [slice(None)] * 3; sl0[ax] = slice(0, -1); sl1[ax] = slice(1, None)
        x = np.argwhere(inside[tuple(sl0)] != inside[tuple(sl1)]); x = x[(x[:, u] > 0) & (x[:, w] > 0) & (x[:, u] < N[u] - 1) & (x[:, w] < N[w] - 1)]
        flip = inside[tuple(x.T)]; eu = np.eye(3, dtype=int)[u]; ew = np.eye(3, dtype=int)[w]
        q = np.stack([vid[tuple((x - eu - ew).T)], vid[tuple((x - ew).T)], vid[tuple(x.T)], vid[tuple((x - eu).T)]], 1); q[~flip] = q[~flip][:, ::-1]; quads.append(q)
    Q = np.vstack(quads); Q = Q[(Q >= 0).all(1)]
    for _ in range(2): d = chunked(fn, vert); vert = vert - grad(fn, vert) * np.clip(d, -h, h)[:, None]
    me = bpy.data.meshes.new(name); me.from_pydata(vert.tolist(), [], Q.tolist()); ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, target / (len(Q) * 2)); bpy.ops.object.modifier_apply(modifier='d')
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.triangulate(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    v = np.array([x.co[:] for x in me.vertices]); t = np.array([p.vertices[:] for p in me.polygons]); d = chunked(fn, v); v = v - grad(fn, v) * np.clip(d, -h, h)[:, None]
    print(name, 'voxels', len(I), 'verts', len(vert), '->', len(v), 'tris', len(t)); bpy.data.objects.remove(ob); return v, t

def ao(fn, v, n, dist=(1.5, 3.5, 7, 13, 22)):
    o = np.zeros(len(v)); w = 1.0
    for s in dist: o += w * np.maximum(0, s - np.maximum(chunked(fn, v + n * s), 0)) / s; w *= 0.62
    return np.clip(1 - o * 0.55, 0, 1)

def write(path, parts, meta):
    head, blob = [], b''
    for p in parts:
        lo = p['v'].min(0); sc = (p['v'].max(0) - lo).max() / 65535; q = np.round((p['v'] - lo) / sc).astype('<u2'); q = np.hstack([q, np.zeros((len(q), 1), '<u2')])
        nn = np.hstack([np.round(np.clip(p['n'], -1, 1) * 127), np.zeros((len(q), 1))]).astype(np.int8); c = np.round(np.clip(p['c'], 0, 1) * 255).astype(np.uint8); ix = p['t'].astype('<u4' if len(q) > 65535 else '<u2').ravel()
        e = dict(name=p['name'], mat=p['mat'], nv=len(q), ni=len(ix), lo=[float(x) for x in lo], sc=float(sc), off=len(blob)); blob += q.tobytes() + nn.tobytes() + c.tobytes() + ix.tobytes(); blob += b'\0' * (-len(blob) % 4); head.append(e)
    j = json.dumps(dict(parts=head, **meta)).encode(); j += b' ' * (-len(j) % 4)
    open(path, 'wb').write(gzip.compress(struct.pack('<I', len(j)) + j + blob, 9, mtime=0)); print('wrote', path, os.path.getsize(path) // 1024, 'KB')

# ------------------------------------------------------------------ poses
def frame(d, dorsal_angle, sidecol):
    # hand -> held space. d (hand space) becomes sidecol; the back of the hand leans dorsal_angle from up
    pass

def grip_pose(R, gap, theta=43, depth=None, roll=74):
    """round a rod. d = toward the tip"""
    d = unit(V(np.cos(deg(theta)), np.sin(deg(theta)), -0.03)); a = V(4, 103, -(10.5 + R + 2.2))
    if gap: FAN2 = {'index': 6, 'middle': 5.5, 'ring': -8, 'pinky': -14}
    else: FAN2 = {'index': 3, 'middle': 0.5, 'ring': -3.5, 'pinky': -9}
    fing, axes = {}, {}
    for f in MCP: fing[f], axes[f] = solve_finger(f, a, d, R, -1e9, 1e9, fan=FAN2[f], limits=(80, 100, 60))
    ip = fing['index']
    def cost(P, D):
        r1, s1 = line_dist(P[1], a, d); r2, s2 = line_dist(P[2], a, d); r3, s3 = line_dist(P[3], a, d); m = line_dist((P[2] + P[3]) / 2, a, d)[0]
        c = (np.minimum(0, r1 - R - 12.5) ** 2) * 2 + (r2 - R - 9.6) ** 2 + (r3 - R - 7.2) ** 2 * 1.5 + np.minimum(0, m - R - 7.5) ** 2 * 3
        c += 0.02 * np.minimum(0, s3 - 62) ** 2 # reach forward
        want = unit(V(d[1], -d[0], -0.10)); q = P[3] - a; q = q - np.outer(q @ d, d); q /= np.linalg.norm(q, axis=1)[:, None]; c += 70 * (1 - q @ want) # on top of the rod, along it
        g = segs_dist(P[1], P[2], ip); g2 = segs_dist(P[2], P[3], ip); g3 = segs_dist(P[2], P[3], fing['middle']); c += 3 * np.minimum(0, g - 18.5) ** 2 + 3 * np.minimum(0, g2 - 15.5) ** 2 + 3 * np.minimum(0, g3 - 16) ** 2
        c += 40 * np.maximum(0, 0.82 - (D[0] * D[1]).sum(1)) + 40 * np.maximum(0, 0.80 - (D[1] * D[2]).sum(1)); return c
    th = solve_thumb(cost); tu = th[3] - a; tu = unit(tu - d * (tu @ d))
    # held frame: -Z = d, back of hand up and to the left (mirrored later)
    z = -d; up = V(0, 0, 1); up = unit(up - z * (up @ z)); side = np.cross(up, z); M = np.stack([side, up, z]) # rows: x,y,z of held space
    M = rotm(V(0, 0, 1), deg(roll)) @ M
    mids = [(np.mean([(p - a) @ d for p in (fing[f][1], fing[f][2])])) for f in ('middle', 'ring')]; a0 = a + d * np.mean(mids)
    # elbow: seen in held space, back (+z), a little out and down
    e = unit(np.linalg.inv(M) @ unit(V(-0.25, 0.13, 0.95))); print('elbow in hand space', e, 'finger z', {f: [round(float(-(p - a0) @ d), 1) for p in fing[f]] for f in fing})
    return Hand(fing, axes, th, tu, e), M, a0, (R, None)

def knob_pose(R, half, elbow=(-0.50, -0.42, 0.76)):
    """fingertips round a knob whose axis is held-space X. The hand comes from the left and behind."""
    d = unit(V(0.985, 0.04, -0.10)); half_ = half; fing, axes = {}, {}
    A = (46, 50, 28) if R < 12 else (40, 48, 26); ax = V(1, 0, 0); m = MCP['middle'].copy(); tot = 0; u = V(0, 1, 0)
    for k in range(3): tot += A[k]; v = rotm(ax, -deg(tot)) @ u; q = m; m = m + v * LEN['middle'][k]
    pad = rotm(ax, -deg(tot + 90)) @ u; a = q + (m - q) * 0.55 + pad * (R + RAD['middle'][3] - 0.6); a = a + d * ((13 - a[0]) / d[0]); lo, hi = -half, half
    def curl(f, m0, m1, fan):
        b = deg(fan); fx = V(np.cos(b), -np.sin(b), 0); fu = V(np.sin(b), np.cos(b), 0); best = None
        for q in np.arange(20, 84, 1.0):
            p = MCP[f]; pts = [p]; tot = 0; ok = True
            for k, w in enumerate((m0, q, q * 0.55)):
                tot += w; v = rotm(fx, -deg(tot)) @ fu; n = p + v * LEN[f][k]
                if k and seg_line(p + v * 3, n, a, d, lo - 1, hi) < R + RAD[f][k+1] - 1.0: ok = False
                pts.append(n); p = n
            if not ok or q > m1: break
            best = pts
        return best if best is not None else pts, fx
    for f, fan, m0, m1 in (('index', 1, A[0] - 3, 80), ('middle', -1, A[0], 80), ('ring', -4, A[0] + 5, A[1] + 9), ('pinky', -9, A[0] + 6, A[1] + 6)): fing[f], axes[f] = curl(f, m0, m1, fan)
    ip = fing['index']
    def cost(P, D):
        r2, s2 = line_dist(P[2], a, d, lo, hi); r3, s3 = line_dist(P[3], a, d, lo, hi); m = line_dist((P[2] + P[3]) / 2, a, d, lo, hi)[0]
        c = np.minimum(0, r2 - R - 10) ** 2 * 2 + (r3 - R - 7.4) ** 2 * 2 + np.minimum(0, m - R - 8) ** 2 * 3 + 0.03 * (s3 - half * .3) ** 2
        want = -unit(np.cross(d, np.cross((fing['index'][2] + fing['index'][3] * 2 + fing['middle'][3] * 2) / 5 - a, d))); q = P[3] - a; q = q - np.outer(q @ d, d); q /= np.linalg.norm(q, axis=1)[:, None]; c += 60 * (1 - q @ want)
        g = segs_dist(P[1], P[2], ip); g2 = segs_dist(P[2], P[3], ip); c += 3 * np.minimum(0, g - 19) ** 2 + 3 * np.minimum(0, g2 - 15.5) ** 2; g3 = segs_dist(P[2], P[3], fing['middle']); c += 3 * np.minimum(0, g3 - 15.5) ** 2
        c += 40 * np.maximum(0, 0.80 - (D[0] * D[1]).sum(1)) + 40 * np.maximum(0, 0.76 - (D[1] * D[2]).sum(1)); return c
    th = solve_thumb(cost); tu = th[3] - a; tu = unit(tu - unit(th[3] - th[2]) * (tu @ unit(th[3] - th[2])))
    x = d; fwd = V(0, 1, -0.12); fwd = unit(fwd - x * (fwd @ x)); z = -fwd; y = np.cross(z, x); M = np.stack([x, y, z]); M = rotm(V(1, 0, 0), deg(18)) @ rotm(V(0, 0, 1), deg(-34)) @ M
    # keep the knob's axis on X: undo the tilt it picked up
    kx = M @ d; ax = np.cross(kx, V(1, 0, 0)); s = np.linalg.norm(ax); M = (rotm(ax, np.arcsin(min(1, s))) if s > 1e-4 else np.eye(3)) @ M
    e = unit(np.linalg.inv(M) @ unit(V(*elbow))); print('elbow', e)
    return Hand(fing, axes, th, tu, e), M, a, (R, half)

def skin_colour(H, v, n, occ, T, nail):
    base = V(0.560, 0.300, 0.195) # linear, sun-tanned
    c = np.repeat(base[None], len(v), 0); red = np.zeros(len(v)); pale = np.zeros(len(v))
    for f, P in H.f.items():
        for k in (1, 2): red += 0.75 * np.exp(-(np.linalg.norm(v - P[k], axis=1) / 11) ** 2)
        red += 0.9 * np.exp(-(np.linalg.norm(v - P[3], axis=1) / 11) ** 2); red += 0.55 * np.exp(-(np.linalg.norm(v - MCP[f], axis=1) / 13) ** 2)
    red += 0.8 * np.exp(-(np.linalg.norm(v - H.t[3], axis=1) / 13) ** 2) + 0.6 * np.exp(-(np.linalg.norm(v - H.t[2], axis=1) / 12) ** 2)
    palm = ss(0.1, 0.8, -n[:, 2]) * (v @ H.elbow < 10); mot = noise(v, 0.11, 5); mot2 = noise(v, 0.35, 6); red = np.clip(red + 0.25 * mot, 0, 1.3)
    c = c * (1 + 0.10 * mot + 0.05 * mot2)[:, None]; c = c + (V(0.60, 0.215, 0.140) - c) * (0.50 * np.clip(red, 0, 1))[:, None]; c = c + (V(0.68, 0.36, 0.25) - c) * (0.55 * palm)[:, None]
    ve = np.zeros(len(v))
    for pts, w in H.veins:
        for k in range(len(pts) - 1): ve = np.maximum(ve, np.exp(-(np.maximum(cone(v, np.asarray(pts[k]), np.asarray(pts[k+1]), 0, 0)[0], 0) / 3.4) ** 2))
    c = c + (V(0.40, 0.255, 0.215) - c) * (0.30 * ve)[:, None]
    c = np.where(nail[:, None] > 0.5, V(0.70, 0.40, 0.31), c)
    # occlusion in skin goes red before it goes dark
    k = occ[:, None]; c = c * np.stack([0.24 + 0.76 * occ ** 0.8, 0.09 + 0.91 * occ, 0.07 + 0.93 * occ ** 1.05], 1)
    return np.hstack([c, np.where(nail > 0.5, 0, 1)[:, None]])

def sleeve_field(H):
    e, u, s = H.elbow, H.fu, H.fs
    def fn(p):
        t = p @ e; a = p @ u; b = p @ s; T = t / 262; rx = 28 + 17 * ss(0.12, 0.85, T); ry = 18.5 + 17 * ss(0.05, 0.8, T) + 2 * np.exp(-((T - .5) / .2) ** 2); ang = np.arctan2(a, b)
        q = np.sqrt((b / rx) ** 2 + (a / ry) ** 2) + 1e-6; r = (q - 1) * np.minimum(rx, ry) * 0.93
        wob = 2.2 * np.sin(ang * 2 + 0.7) + 1.3 * np.sin(ang * 3 + t * 0.05) + 0.8 * np.sin(ang * 7 + t * 0.12); t2 = t + wob * 1.6 + 2.5 * np.sin(ang + 1)
        d = 1e9; # three turns of the cuff, then the slack sleeve
        for i, (c, w, h) in enumerate(((158, 13, 8.2), (171, 14, 9.6), (184, 13, 8.6))):
            x = (t2 - c) / w; y = (r - 4.2 - wob * 0.35 - 0.5 * np.sin(ang * (5 + i) + i * 2)) / h; m = (np.abs(x) ** 2.6 + np.abs(y) ** 2.6 + 1e-9) ** (1 / 2.6); d = smin(d, (m - 1) * 7.0, 0.8) if i else (m - 1) * 7.0
        folds = 1.9 * np.sin(t * 0.17 + 2.2 * np.sin(ang + 0.8) + ang * 1.0) + 1.4 * np.sin(t * 0.31 - ang * 2 + 1) + 1.0 * np.sin(ang * 4 + t * 0.06)
        tube = np.maximum(np.abs(r - 7.5 - folds * 0.8 - ss(190, 262, t) * 4) - 1.7, 182 - t2); d = smin(d, tube, 1.6); return np.maximum(d, t - 262) + 0.25 * noise(p, 0.3, 9)
    return fn

def build(pose):
    t0 = time.time(); np.random.seed(1); global rng; rng = np.random.default_rng(7)
    if pose == 'r_stem': H, M, o, held = grip_pose(14.6, True); mirror = True
    if pose == 'r_grip': H, M, o, held = grip_pose(14.6, False); mirror = True
    if pose == 'l_knob': H, M, o, held = knob_pose(10.0, 12); mirror = False
    if pose == 'l_ball': H, M, o, held = knob_pose(15.5, 11); mirror = False
    draft = 'draft' in sys.argv; h = 1.9 if draft else 1.15; pts = np.array([p for P in list(H.f.values()) + [H.t] for p in P] + [H.elbow * 200, V(0, 0, 0)]); lo = pts.min(0) - 46; hi = pts.max(0) + 46
    body = lambda p: np.maximum(H.d(p), p @ H.elbow - 176)
    v, t = mesh_field(body, lo, hi, h, pose, 14000 if draft else 27000); n = grad(H.d, v, 0.4)
    d = M.T @ (V(1, 0, 0) if held[1] else V(0, 0, 1))
    def thing(p): q = p - o; s = q @ d; s2 = s if held[1] is None else np.clip(s, -held[1], held[1]); return np.linalg.norm(q - np.outer(s2, d), axis=1) - held[0]
    sf = sleeve_field(H); allf = lambda p: np.minimum(np.minimum(H.d(p), thing(p)), sf(p)); occ = ao(allf, v, n)
    r = H.parts(v); col = skin_colour(H, v, n, occ, r[1], r[2]); slo = np.minimum(H.elbow * 135, H.elbow * 262) - 60; shi = np.maximum(H.elbow * 135, H.elbow * 262) + 60
    sv, st = mesh_field(sf, slo, shi, 2.4 if draft else 1.7, pose + '_s', 9000); sn = grad(sf, sv, 0.6); so = ao(lambda p: np.minimum(sf(p), H.d(p)), sv, sn); sc = np.stack([so, so, so, np.ones(len(so))], 1); sc[:, :3] = 0.16 + 0.84 * sc[:, :3]
    X = np.diag([-1.0, 1, 1]) if mirror else np.eye(3); parts = []
    for name, m, a, b, c, tr in (('skin', 'skin', v, n, col, t), ('sleeve', 'cloth', sv, sn, sc, st)):
        w = ((a - o) @ M.T @ X) * 0.001; parts.append(dict(name=name, mat=m, v=w, n=b @ M.T @ X, c=c, t=tr[:, ::-1] if mirror else tr))
    fl = lambda v: [round(float(x), 5) for x in v]; we = H.elbow * 26; k = lambda ax: next(r for r in np.arange(14, 40, 0.1) if H.d((we + ax * r)[None])[0] > 0) * 0.001
    wr = dict(p=fl((we - o) @ M.T @ X * 0.001), u=fl(H.fu @ M.T @ X), s=fl(H.fs @ M.T @ X), e=fl(H.elbow @ M.T @ X), rx=float((k(H.fs) + k(-H.fs)) / 2), ry=float((k(H.fu) + k(-H.fu)) / 2))
    write(os.path.join(OUT, f'hand_{pose}.bin'), parts, dict(pose=pose, wrist=wr)); print(pose, round(time.time() - t0, 1), 's')

args = [a for a in (sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []) if a != 'draft'] or ['r_stem', 'r_grip', 'l_knob', 'l_ball']
for a in args: build(a)
