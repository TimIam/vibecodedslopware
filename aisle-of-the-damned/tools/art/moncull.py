"""What nobody can ever see does not have to be drawn. cull(m) poses a finished model at moments of all its clips, looks out from
every face in every direction, and throws away the faces from which no way leads into the open in any of them: the inside of a
hat, the head end of a sleeve, the backs of a crowd's coats. Call it last in a model, after grow(). Kit: monlib.py + monlib_d.py.

vertex_paint(pc) turns a smooth piece's colour per face into colour per vertex, so that shading can run across it; paint(m, fn)
hands every point of the model to fn(colour, point, piece) and takes the colour it gives back; contact(m, ...) darkens cloth where
one body touches another."""
import hashlib, json, math, os, tempfile, time
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from monlib_d import fk, bone_order, _bake_motion

MOMENTS = (('idle', (.1, .6)), ('move', (0, .35, .7)), ('attack', (.13, .4, .8)), ('hit', (.25,)), ('cast', (.2,)), ('death', (.4, 1)))


def smooth_normals(pc):
    """The area weighted normal of every vertex, as build_d would make it for a piece without creases."""
    n = [Vector((0, 0, 0)) for _ in pc['v']]
    for f in pc['f']:
        a = Vector((0, 0, 0)); p0 = pc['v'][f[0]]
        for i in range(1, len(f) - 1):
            a += (pc['v'][f[i]] - p0).cross(pc['v'][f[i + 1]] - p0)
        for i in f:
            n[i] += a
    return [x.normalized() if x.length > 1e-12 else None for x in n]


def compact(pc):
    used = sorted({i for f in pc['f'] for i in f}); at = {k: i for i, k in enumerate(used)}
    pc['f'] = [[at[i] for i in f] for f in pc['f']]
    for k in ('v', 'w', 'vc', 'vn', 'va'):
        if pc.get(k):
            pc[k] = [pc[k][i] for i in used]


def vertex_paint(pc):
    """Per-face colours become per-vertex ones; a vertex on a border of two colours is split, and keeps its one normal."""
    if pc.get('fc') is None or pc['thr'] < 179:
        return
    vn = pc.get('vn') or smooth_normals(pc); vc = pc.get('vc') or [list(pc['col'])] * len(pc['v']); at, v, c, n, w, src, fs = {}, [], [], [], [], pc.get('w'), []
    for f, col in zip(pc['f'], pc['fc']):
        g = []
        for i in f:
            k = (i, tuple(col) if col else None)
            if k not in at:
                at[k] = len(v); v.append(pc['v'][i]); c.append(list(col or vc[i])); n.append(vn[i]); w.append(src[i] if src else None)
            g.append(at[k])
        fs.append(g)
    pc.update(v=v, f=fs, vc=c, vn=n); pc.pop('fc')
    if src:
        pc['w'] = w


def paint(m, fn):
    for pc in m.pieces:
        if pc['fuse']:
            c = sum(pc['v'], Vector()) / len(pc['v']); pc['col'] = tuple(fn(pc['col'], c, pc)); continue
        vertex_paint(pc)
        if pc.get('fc'):
            pc['fc'] = [tuple(fn(c or pc['col'], sum((pc['v'][i] for i in f), Vector()) / len(f), pc)) for f, c in zip(pc['f'], pc['fc'])]
        elif pc['thr'] < 179 and not pc.get('vc'):
            pc['fc'] = [tuple(fn(pc['col'], sum((pc['v'][i] for i in f), Vector()) / len(f), pc)) for f in pc['f']]
        else:
            pc['vc'] = [list(fn(c, v, pc)) for c, v in zip(pc.get('vc') or [pc['col']] * len(pc['v']), pc['v'])]


def _tree(pieces):
    v, f, o = [], [], 0
    for pc in pieces:
        v += [tuple(x) for x in pc['v']]; f += [[i + o for i in q] for q in pc['f']]; o += len(pc['v'])
    return BVHTree.FromPolygons(v, f) if f else None


def contact(m, near, k=.5, where=lambda pc: True):
    """Bodies that touch are dark along the line where they do: near = how far that reaches in metres, k = how dark."""
    by = {}
    for pc in m.pieces:
        by.setdefault(pc['bone'], []).append(pc)
    for b, ps in by.items():
        mine = [p for p in ps if where(p) and not p['fuse']]
        if not mine:
            continue
        tr = _tree([p for q, x in by.items() if q != b for p in x])
        for pc in mine:
            vertex_paint(pc)
            if pc.get('fc'):
                continue
            vc = pc.get('vc') or [list(pc['col'])] * len(pc['v']); out = []
            for c, v in zip(vc, pc['v']):
                h = tr.find_nearest(v, near); q = 1.0 if h[0] is None else 1 - k * (1 - h[3] / near) ** 1.2; out.append([c[0] * q, c[1] * q, c[2] * q])
            pc['vc'] = out


def cull(m, keep=lambda pc: False, moments=MOMENTS):
    T0 = time.time();     _bake_motion(m); m.d['dangles'], m.d['post'] = [], []
    order = bone_order(m); D = []
    for el, n_ in ((38, 14), (8, 20), (-6, 20), (22, 16), (55, 10), (-22, 14), (75, 5), (-45, 8)):      # from where a camera can be: mostly level or a little above
        for i in range(n_):
            a = math.tau * (i + .37 * len(D) % 1) / n_; e = math.radians(el); D.append(Vector((math.cos(e) * math.cos(a), math.cos(e) * math.sin(a), math.sin(e))))
    faces, base, o = [], [], 0
    for pi, pc in enumerate(m.pieces):
        base.append(o); o += len(pc['v'])
        faces += [(pi, fi) for fi in range(len(pc['f']))]
    todo = [(pi, fi) for pi, fi in faces if not m.pieces[pi]['fuse'] and not keep(m.pieces[pi])]; n0 = sum(len(m.pieces[a]['f'][b]) - 2 for a, b in faces if not m.pieces[a]['fuse'])
    allf = [[i + base[pi] for i in m.pieces[pi]['f'][fi]] for pi, fi in faces]
    memo = _memo(m, moments)                                              # half a minute's work: done again only when a shape or a movement has changed
    if os.path.exists(memo):
        todo = [tuple(x) for x in json.load(open(memo))]; moments = ()
    for clip, ts in moments:
        if clip not in m.clips:
            continue
        for t in ts:
            W = fk(m, m.pose_at(clip, t), order); M = {b: W[b] @ m_shift(m.bones[b][0]) for b in W}; V_ = []
            for pc in m.pieces:
                w = pc.get('w')
                for i, v in enumerate(pc['v']):
                    if w and w[i] and len(w[i]) > 1:
                        p = Vector((0, 0, 0)); s = 0
                        for b, x in w[i].items():
                            p += (M[b] @ v) * x; s += x
                        V_.append(p / s)
                    else:
                        V_.append(M[next(iter(w[i])) if w and w[i] else pc['bone']] @ v)
            tr = BVHTree.FromPolygons([tuple(v) for v in V_], allf); left = []
            for pi, fi in todo:
                if not _open(tr, [V_[i + base[pi]] for i in m.pieces[pi]['f'][fi]], D):
                    left.append((pi, fi))
            todo = left
    if moments:
        json.dump(todo, open(memo, 'w'))
    gone = {}
    for pi, fi in todo:
        gone.setdefault(pi, set()).add(fi)
    k = 0
    for pi, s in gone.items():
        pc = m.pieces[pi]; k += sum(len(pc['f'][i]) - 2 for i in s)
        if pc['thr'] >= 179 and not pc.get('vn'):
            pc['vn'] = smooth_normals(pc)
        for q in ('fc', 'e'):
            if pc.get(q):
                pc[q] = [x for i, x in enumerate(pc[q]) if i not in s]
        pc['f'] = [x for i, x in enumerate(pc['f']) if i not in s]; compact(pc)
    m.pieces = [p for p in m.pieces if p['f']]
    print("MON cull %s: %d of %d triangles are never seen (%d s)" % (m.name, k, n0, time.time() - T0))
    return k


def _memo(m, moments):
    h = hashlib.sha1(open(__file__, 'rb').read())
    for pc in m.pieces:
        h.update(repr((pc['bone'], pc['f'], [[round(x, 4) for x in v] for v in pc['v']], [sorted((b, round(x, 3)) for b, x in w.items()) if w else 0 for w in pc.get('w') or []])).encode())
    for clip, ts in moments:
        for t in ts if clip in m.clips else ():
            h.update(repr(sorted((b, [round(x, 3) for x in p]) for b, p in m.pose_at(clip, t).items())).encode())
    return os.path.join(tempfile.gettempdir(), 'aotd_cull_%s_%s.json' % (m.name, h.hexdigest()[:16]))


def m_shift(h):
    from mathutils import Matrix
    return Matrix.Translation(-h)


def _open(tr, P, D):
    n = Vector((0, 0, 0))
    for i in range(1, len(P) - 1):
        n += (P[i] - P[0]).cross(P[i + 1] - P[0])
    if n.length < 1e-12:
        return False
    n.normalize(); c = sum(P, Vector()) / len(P); pts = [c] + [c * .12 + p * .88 for p in P]
    D = [d for d in D if d.dot(n) > .03]                                   # its back is not drawn: every material is one-sided
    for p in pts:
        q = p + n * .003
        for d in D:
            if tr.ray_cast(q, d, 9)[0] is None:
                return True
    return False
