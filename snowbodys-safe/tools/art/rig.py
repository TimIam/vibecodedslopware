"""Character rig helper for Snowbody's Safe. Used inside Blender 5.1 (background).

    blender --background --factory-startup --python tools/art/<id>.py

    import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import rig, base_body as bb
    rig.reset()
    parts = bb.head(...) + bb.jacket(...) + ...      # any mix of building blocks and your own Blender objects
    hat = <any bpy mesh object you made>; rig.skin(hat, 'head'); parts.append(hat)
    rig.export('myid', parts)                        # -> assets/chars/myid.glb, then: node tools/art/char_check.mjs myid

COORDINATES. All numbers in this file and in base_body.py are GAME space: metres, Y up, the character faces +Z,
its left hand is +X, arms out in a T-pose, palms down, thumbs forward. Blender objects live in Blender space (Z up,
facing -Y): rig.mesh() converts for you, rig.to_blender(p) / rig.to_game(p) convert points if you use bpy directly.

MATERIALS are taken from slot names: srf_* as listed in js/render/surface-list.js; team_puffer (team colour, quilted nylon with seams
every .13 m of height, so put quilting at bb.channels()), team2_knit (accent colour), team, team2 (plain cloth). Any srf_ name
works after team_ / team2_. At least 35% of the surface must be team coloured. Keep a character to 7 names or fewer: each is
a draw call for 16 people. COLOUR is the colour attribute 'Col' (linear rgb); AO is multiplied in at export.
UVs are in metres. Vertex groups named like the bones are the weights: rig.skin() writes them, you may edit them after.

EXTRA BONES (optional, animated by js/render/anim.js, sit at the point you give, identity rotation):
    eye.L eye.R      eyeballs, parent head, at the eyeball centre         lid.L lid.R   upper eyelids, same centre
    brow.L brow.R    brows, parent head
    jig_<name>       anything that dangles or wobbles: pom-pom, scarf end, plait, ear flap, tail, beard. Chain them by
                     parenting one to the next (jig_scarf1 > jig_scarf2). At most 10. See extra_bone(..., stiff=, drop=).
"""
import bpy, json, math, os, struct
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
CHARS = os.path.join(ROOT, 'assets', 'chars')

BONES = {                       # name: (parent, position)
    'hips': (None, (0, .86, 0)), 'spine': ('hips', (0, .98, 0)), 'chest': ('spine', (0, 1.16, 0)),
    'neck': ('chest', (0, 1.38, 0)), 'head': ('neck', (0, 1.46, 0)),
}
for _s, _k in (('L', 1), ('R', -1)):
    BONES.update({
        f'upperarm.{_s}': ('chest', (.20 * _k, 1.33, 0)), f'forearm.{_s}': (f'upperarm.{_s}', (.45 * _k, 1.33, 0)),
        f'hand.{_s}': (f'forearm.{_s}', (.68 * _k, 1.33, 0)), f'thigh.{_s}': ('hips', (.11 * _k, .82, 0)),
        f'shin.{_s}': (f'thigh.{_s}', (.11 * _k, .45, 0)), f'foot.{_s}': (f'shin.{_s}', (.11 * _k, .09, 0)),
        f'toe.{_s}': (f'foot.{_s}', (.11 * _k, .03, .13)),
    })
extras = {}                     # name -> dict(parent, at, stiff, drop)


# ------------------------------------------------------------------ small helpers
def to_blender(p): p = np.asarray(p, float); return np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1)
def to_game(p): p = np.asarray(p, float); return np.stack([p[..., 0], p[..., 2], -p[..., 1]], -1)
def smooth(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def srgb(h):
    """'#rrggbb' or 0xrrggbb -> linear rgb tuple"""
    if isinstance(h, str): h = int(h.lstrip('#'), 16)
    c = np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255]) / 255
    return tuple(np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4))

def reset():
    """Empty scene, no extra bones."""
    bpy.ops.wm.read_factory_settings(use_empty=True); extras.clear()

def extra_bone(name, parent, at, stiff=1.0, drop=0.0):
    """stiff: 0.3 floppy .. 3 firm (jig_ bones only). drop: 0 keeps its modelled direction, 1 hangs straight down in play."""
    assert parent in BONES or parent in extras, f'unknown parent {parent}'
    extras[name] = dict(parent=parent, at=tuple(float(v) for v in at), stiff=stiff, drop=drop)
    return name

def bone_pos(name): return np.array(extras[name]['at'] if name in extras else BONES[name][1], float)

def material(name):
    m = bpy.data.materials.get(name)
    if not m:
        m = bpy.data.materials.new(name); m.diffuse_color = (.8, .8, .8, 1)
    return m

def mesh(name, verts, faces, mat='srf_cloth', color=(1, 1, 1), uv=None, smooth_shade=True):
    """A Blender object from GAME-space points. color: one rgb or one per vertex. uv: one pair per face corner, in face order."""
    me = bpy.data.meshes.new(name); V = to_blender(verts)
    me.from_pydata([tuple(v) for v in V], [], [tuple(int(i) for i in f) for f in faces]); me.update()
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    me.materials.append(material(mat))
    c = np.ones((len(V), 4)); c[:, :3] = np.asarray(color, float)
    a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', c.astype(np.float32).ravel())
    if uv is not None:
        layer = me.uv_layers.new(name='UVMap'); layer.data.foreach_set('uv', np.asarray(uv, np.float32).ravel())
    me.polygons.foreach_set('use_smooth', [smooth_shade] * len(me.polygons)); me.update()
    return ob

def verts_of(ob):
    """World-space vertices in GAME space, (n,3)."""
    n = len(ob.data.vertices); a = np.empty(n * 3, np.float64); ob.data.vertices.foreach_get('co', a); a = a.reshape(n, 3)
    M = np.array(ob.matrix_world); return to_game(a @ M[:3, :3].T + M[:3, 3])

def paint(ob, color):
    """Set 'Col': one linear rgb, (n,3), or a function f(points)->(n,3) or (3,)."""
    n = len(ob.data.vertices); c = np.ones((n, 4)); c[:, :3] = color(verts_of(ob)) if callable(color) else color
    a = ob.data.color_attributes.get('Col') or ob.data.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    if a.domain != 'POINT' or a.data_type != 'FLOAT_COLOR':
        ob.data.color_attributes.remove(a); a = ob.data.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    a.data.foreach_set('color', c.astype(np.float32).ravel()); return ob

def apply_modifiers(ob):
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    ob.modifiers.clear(); ob.data = me; return ob

def box_uv(ob):
    """Quick UVs in metres for hand-made parts without any."""
    me = ob.data; layer = me.uv_layers.get('UVMap') or me.uv_layers.new(name='UVMap'); P = verts_of(ob)
    for f in me.polygons:
        n = to_game(np.array(f.normal)); k = int(np.argmax(np.abs(n))); ax = [(2, 1), (0, 2), (0, 1)][k]
        for li in f.loop_indices:
            p = P[me.loops[li].vertex_index]; layer.data[li].uv = (p[ax[0]], p[ax[1]])
    return ob


# ------------------------------------------------------------------ skinning
def _side(P, half=.05): return smooth(-half, half, P[:, 0])           # 0 = right, 1 = left

def weights(P, how, hem=.45):
    """Smooth weights for bulky clothes. P (n,3) game space -> {bone: (n,)}. See skin()."""
    x, y, z = P[:, 0], P[:, 1], P[:, 2]; ax = np.abs(x); L = _side(P); W = {}
    def put(b, w): W[b] = W.get(b, 0) + w
    if how in ('arm', 'arm.L', 'arm.R'):
        # wide shoulder and elbow bands: a stuffed sleeve bends over a long stretch, never at a line
        up = smooth(.145, .295, ax); fo = smooth(.45 - .078, .45 + .078, ax); ha = smooth(.652, .712, ax)
        put('chest', 1 - up)
        for s, m in (('L', x >= 0), ('R', x < 0)):
            put('upperarm.' + s, m * up * (1 - fo)); put('forearm.' + s, m * up * fo * (1 - ha)); put('hand.' + s, m * up * fo * ha)
    elif how in ('leg', 'leg.L', 'leg.R'):
        l = np.ones_like(x) if how == 'leg.L' else np.zeros_like(x) if how == 'leg.R' else L
        th = smooth(.90, .70, y); sh = smooth(.45 + .085, .45 - .085, y); fo = smooth(.165, .085, y); to = smooth(.095, .155, z) * smooth(.16, .10, y)
        put('hips', 1 - th)
        for s, m in (('L', l), ('R', 1 - l)):
            put('thigh.' + s, m * th * (1 - sh)); put('shin.' + s, m * th * sh * (1 - fo))
            put('foot.' + s, m * th * sh * fo * (1 - to)); put('toe.' + s, m * th * sh * fo * to)
    elif how in ('boot', 'boot.L', 'boot.R'):
        fo = smooth(.180, .085, y); to = smooth(.09, .16, z) * smooth(.16, .10, y)
        l = x >= 0 if how == 'boot' else np.full(len(x), how == 'boot.L')
        for s, m in (('L', l), ('R', ~l)):
            put('shin.' + s, m * (1 - fo)); put('foot.' + s, m * fo * (1 - to)); put('toe.' + s, m * fo * to)
    elif how == 'torso':
        sp = smooth(.98 - .075, .98 + .075, y); ch = smooth(1.16 - .085, 1.16 + .085, y); ne = smooth(1.365, 1.435, y) * .55 * smooth(.16, .08, ax)
        arm = smooth(.135, .27, ax) * smooth(1.10, 1.25, y) * .72
        th = smooth(.86, .62, y) * hem                                  # the hem gives way when a knee comes up
        k = (1 - arm)
        put('hips', k * (1 - sp) * (1 - th)); put('thigh.L', k * (1 - sp) * th * L); put('thigh.R', k * (1 - sp) * th * (1 - L))
        put('spine', k * sp * (1 - ch)); put('chest', k * sp * ch * (1 - ne)); put('neck', k * sp * ch * ne)
        put('upperarm.L', arm * (x > 0)); put('upperarm.R', arm * (x <= 0))
    elif how == 'neck':                                                # collars, wrapped scarves: chest below, head above
        hd = smooth(1.41, 1.50, y); nk = smooth(1.33, 1.41, y); put('chest', (1 - hd) * (1 - nk)); put('neck', (1 - hd) * nk); put('head', hd)
    elif how == 'auto':                                                # one mesh for the whole body: pick the region by position
        a = smooth(.17, .30, ax) * smooth(1.08, 1.18, y); l = (1 - a) * smooth(.80, .68, y); h = (1 - a) * smooth(1.40, 1.45, y); t = 1 - a - l - h
        for k, g in (('arm', a), ('leg', l), ('torso', t)):
            for b, w in weights(P, k, 0).items(): put(b, g * w)
        put('head', h)
    elif how in BONES or how in extras: put(how, np.ones_like(x))
    else: raise ValueError(f'rig.skin: unknown region or bone {how!r}')
    return W

def set_weights(ob, W):
    """Write {bone: (n,)} as vertex groups: best four a vertex, sum 1."""
    names = list(W); A = np.stack([np.broadcast_to(np.asarray(W[b], float), (len(ob.data.vertices),)) for b in names], 1)
    A = np.where(A < .004, 0, A)
    if A.shape[1] > 4: A = np.where(A < np.sort(A, 1)[:, -4][:, None], 0, A)
    A = A / np.maximum(A.sum(1, keepdims=True), 1e-9); ob.vertex_groups.clear()
    for j, b in enumerate(names):
        idx = np.nonzero(A[:, j])[0]
        if len(idx):
            g = ob.vertex_groups.new(name=b)
            for i in idx: g.add([int(i)], float(A[i, j]), 'REPLACE')
    return ob

def skin(ob, how='auto', hem=.45):
    """how: 'torso' (jackets, coats), 'arm' (sleeves; both sides), 'leg' (trousers), 'boot' or 'boot.L'/'boot.R', 'neck' (collar, scarf wrap),
    'auto' (a whole-body mesh), or any bone name for something rigid: 'head' for hats, goggles, faces; 'hand.L'; 'chest'."""
    return set_weights(ob, weights(verts_of(ob), how, hem))

def skin_blend(ob, pairs):
    """pairs: [('torso', w0), ('head', w1)] with numbers or per-vertex arrays."""
    P = verts_of(ob); W = {}
    for how, k in pairs:
        for b, w in weights(P, how).items(): W[b] = W.get(b, 0) + w * k
    return set_weights(ob, W)

def skin_chain(ob, chain, tip, base='chest', soft=.5):
    """Dangling cloth: follows `chain` (extra bones, first to last) towards the point `tip`; the start blends into region/bone `base`."""
    P = verts_of(ob); pts = [bone_pos(b) for b in chain] + [np.asarray(tip, float)]
    seg = [np.linalg.norm(pts[i + 1] - pts[i]) for i in range(len(chain))]; at = np.cumsum([0] + seg)
    best = np.full(len(P), 1e9); s = np.zeros(len(P))                  # arc length of the nearest point on the chain
    for i in range(len(chain)):
        d = pts[i + 1] - pts[i]; t = ((P - pts[i]) @ d) / (d @ d); tc = np.clip(t, -1 if i == 0 else 0, 1)
        q = np.linalg.norm(P - (pts[i] + tc[:, None] * d), axis=1); m = q < best; best[m] = q[m]; s[m] = (at[i] + tc * seg[i])[m]
    W = {}; prev = np.ones(len(P))
    for i, b in enumerate(chain):
        half = soft * .5 * (seg[i] if i == 0 else min(seg[i], seg[i - 1])); g = smooth(at[i] - half, at[i] + half, s)
        if i == 0:
            for bb_, w in weights(P, base).items(): W[bb_] = W.get(bb_, 0) + w * (1 - g)
        else: W[chain[i - 1]] = prev * (1 - g)
        prev = g if i == 0 else prev * g
    W[chain[-1]] = W.get(chain[-1], 0) + prev
    return set_weights(ob, W)


# ------------------------------------------------------------------ ambient occlusion
def _hemi(n):
    i = np.arange(n) + .5; ph = i * math.pi * (3 - math.sqrt(5)); z = np.sqrt(1 - i / n * .97); r = np.sqrt(1 - z * z)
    return np.stack([r * np.cos(ph), r * np.sin(ph), z], 1)

def bake_ao(objs, rays=56, reach=.26, strength=.85):
    """Per-vertex AO (n arrays, 0..1), all parts shading each other. Runs in export()."""
    vs, fs, base = [], [], 0
    for o in objs:
        P = to_blender(verts_of(o)); vs += [tuple(p) for p in P]; fs += [tuple(base + i for i in f.vertices) for f in o.data.polygons]; base += len(P)
    tree = BVHTree.FromPolygons(vs, fs); H = _hemi(rays); out = []
    for o in objs:
        P = to_blender(verts_of(o)); R = np.array(o.matrix_world)[:3, :3]; n = len(P)
        N = np.empty(n * 3); o.data.vertices.foreach_get('normal', N); N = N.reshape(n, 3) @ np.linalg.inv(R); N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
        ao = np.ones(n)
        for i in range(n):
            nn = N[i]; t = np.cross(nn, (0, 0, 1) if abs(nn[2]) < .9 else (1, 0, 0)); t /= max(np.linalg.norm(t), 1e-9); b = np.cross(nn, t)
            D = H[:, :1] * t + H[:, 1:2] * b + H[:, 2:] * nn; p = Vector(P[i] + nn * .0035); occ = 0.
            for d in D:
                hit = tree.ray_cast(p, Vector(d), reach)
                if hit[0] is not None: occ += (1 - hit[3] / reach) ** .8
            ao[i] = 1 - strength * min(1, occ / rays * 1.15)
        out.append(1 - (1 - ao) * float(o.get('ao', 1)))               # ob['ao'] = 0 .. 1: less, for parts that move out of the dark (eyelids)
    return out


# ------------------------------------------------------------------ export
def _order():
    names = list(BONES); todo = list(extras)
    while todo:
        for e in todo:
            if extras[e]['parent'] in names: names.append(e); todo.remove(e); break
        else: raise ValueError('extra bones form a loop')
    return names

def export(cid, objs, ao=True, path=None, tri_limit=9000, kb_limit=500, info=None):
    """Join, bake AO, write assets/chars/<cid>.glb with exactly the contract skeleton. Raises when over budget."""
    for o in objs:
        if o.modifiers: apply_modifiers(o)
        if not o.vertex_groups: skin(o, 'auto'); print(f'[rig] {o.name}: no weights, used auto')
        if not o.data.uv_layers: box_uv(o)
    bpy.context.view_layer.update()
    names = _order(); idx = {b: i for i, b in enumerate(names)}; shade = bake_ao(objs) if ao else [np.ones(len(o.data.vertices)) for o in objs]
    buckets = {}; rows = {}; VP, VN, VU, VC, VJ, VW = [], [], [], [], [], []
    for o, sh in zip(objs, shade):
        me = o.data; P = verts_of(o); me.calc_loop_triangles(); R = np.array(o.matrix_world)[:3, :3]; NM = np.linalg.inv(R)
        flip = np.linalg.det(R) < 0
        ca = me.color_attributes.get('Col'); n = len(me.vertices)
        col = np.ones((n, 4), np.float32)
        if ca is not None:
            buf = np.empty(len(ca.data) * 4, np.float32); ca.data.foreach_get('color', buf); buf = buf.reshape(-1, 4)
            if ca.domain == 'POINT': col = buf
            else:                                                       # corner colours: average onto vertices
                col = np.zeros((n, 4), np.float32); cnt = np.zeros(n)
                for li, l in enumerate(me.loops): col[l.vertex_index] += buf[li]; cnt[l.vertex_index] += 1
                col /= np.maximum(cnt, 1)[:, None]
        # occlusion goes blue-warm rather than grey: shadows in snow are lit by the sky
        s = sh[:, None]; col = col[:, :3] * (s ** np.array([1.08, 1.0, .90]))
        gn = [g.name for g in o.vertex_groups]
        for g in gn: assert g in idx, f'{o.name}: weights for unknown bone {g}'
        J = np.zeros((n, 4), np.uint8); W = np.zeros((n, 4))
        for v in me.vertices:
            gs = sorted(((g.weight, idx[gn[g.group]]) for g in v.groups if g.weight > .002), reverse=True)[:4]
            assert gs, f'{o.name}: vertex {v.index} has no weight'
            for k, (w, b) in enumerate(gs): J[v.index, k] = b; W[v.index, k] = w
        W = W / W.sum(1, keepdims=True); Wi = np.floor(W * 255).astype(int); Wi[:, 0] += 255 - Wi.sum(1)
        uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
        cn = np.empty(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get('vector', cn); cn = to_game(cn.reshape(-1, 3) @ NM); cn /= np.maximum(np.linalg.norm(cn, axis=1, keepdims=True), 1e-9)
        for t in me.loop_triangles:
            slot = me.materials[t.material_index] if len(me.materials) else None; mat = slot.name.split('.')[0] if slot else 'srf_cloth'
            tri = []
            for li in (reversed(t.loops) if flip else t.loops):
                v = me.loops[li].vertex_index
                key = (o.name, v, *np.round(cn[li], 2), *np.round(uv[li], 4)); r = rows.get(key)
                if r is None:
                    r = rows[key] = len(VP); VP.append(P[v]); VN.append(cn[li]); VU.append(uv[li]); VC.append(col[v]); VJ.append(J[v]); VW.append(Wi[v])
                tri.append(r)
            buckets.setdefault(mat, []).append(tri)
    VP = np.array(VP, np.float32); tris = sum(len(b) for b in buckets.values())
    # ---- GLB: one vertex buffer shared by every material, so the game can draw shadows in a single call
    blob = bytearray(); views, acc = [], []
    def add(a, typ, comp, target=None, norm=False, mm=False):
        while len(blob) % 4: blob.append(0)
        views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': a.nbytes, **({'target': target} if target else {})}); blob.extend(a.tobytes())
        e = {'bufferView': len(views) - 1, 'componentType': comp, 'count': a.size if typ == 'SCALAR' else len(a), 'type': typ}
        if norm: e['normalized'] = True
        if mm: e['min'] = [float(v) for v in a.min(0)]; e['max'] = [float(v) for v in a.max(0)]
        acc.append(e); return len(acc) - 1
    c4 = np.ones((len(VP), 4)); c4[:, :3] = np.clip(np.array(VC), 0, 1)
    at = {
        'POSITION': add(VP, 'VEC3', 5126, 34962, mm=True), 'NORMAL': add(np.array(VN, np.float32), 'VEC3', 5126, 34962),
        'TEXCOORD_0': add(np.array(VU, np.float32) * np.array([1, 1], np.float32), 'VEC2', 5126, 34962),
        'COLOR_0': add(np.round(c4 * 65535).astype(np.uint16), 'VEC4', 5123, 34962, norm=True),
        'JOINTS_0': add(np.array(VJ, np.uint8), 'VEC4', 5121, 34962), 'WEIGHTS_0': add(np.array(VW).astype(np.uint8), 'VEC4', 5121, 34962, norm=True),
    }
    mats = sorted(buckets, key=lambda m: -len(buckets[m])); prims = []; small = len(VP) < 65536
    for i, m in enumerate(mats):
        ii = np.array(buckets[m], np.uint16 if small else np.uint32).ravel(); prims.append({'attributes': at, 'indices': add(ii, 'SCALAR', 5123 if small else 5125, 34963), 'material': i})
    ibm = np.tile(np.eye(4, dtype=np.float32), (len(names), 1, 1))
    for b, i in idx.items(): ibm[i, 3, :3] = -bone_pos(b)
    ibm = add(ibm.reshape(-1, 16), 'MAT4', 5126)
    nodes = [{'name': 'char_' + cid, 'children': [1, 2]}, {'name': 'body_' + cid, 'mesh': 0, 'skin': 0}]
    par = {b: (extras[b]['parent'] if b in extras else BONES[b][0]) for b in names}
    for b in names:
        p = bone_pos(b) - (bone_pos(par[b]) if par[b] else 0); nd = {'name': b, 'translation': [round(float(v), 5) for v in p]}
        ch = [2 + idx[c] for c in names if par[c] == b]
        if ch: nd['children'] = ch
        if b in extras and b.startswith('jig_'): nd['extras'] = {'stiff': extras[b]['stiff'], 'drop': extras[b]['drop']}
        nodes.append(nd)
    g = {'asset': {'version': '2.0', 'generator': 'snowbodys-safe rig.py'}, 'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': nodes,
         'meshes': [{'name': 'body_' + cid, 'primitives': prims}], 'skins': [{'joints': [2 + i for i in range(len(names))], 'inverseBindMatrices': ibm, 'skeleton': 2}],
         'materials': [{'name': m, 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': .8}} for m in mats],
         'accessors': acc, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}
    if info: g['nodes'][0]['extras'] = info
    js = json.dumps(g, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); blob.extend(b'\0' * (-len(blob) % 4))
    out = path or os.path.join(CHARS, cid + '.glb'); os.makedirs(os.path.dirname(out), exist_ok=True)
    data = struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(blob)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(blob), 0x004E4942) + bytes(blob)
    print(f'[rig] {cid}: {tris} tris, {len(VP)} verts, {len(mats)} materials {mats}, {len(names)} bones, {len(data) / 1024:.0f} KB')
    with open(out, 'wb') as f: f.write(data)                      # written even when too big, so you can look at it
    by = {}
    for o in objs: o.data.calc_loop_triangles(); k = o.name.split('.')[0]; by[k] = by.get(k, 0) + len(o.data.loop_triangles)
    print('[rig] triangles:', ', '.join(f'{k} {v}' for k, v in sorted(by.items(), key=lambda q: -q[1])))
    assert tris <= tri_limit, f'{cid}: {tris} triangles, limit {tri_limit}'
    assert len(data) <= kb_limit * 1024, f'{cid}: {len(data) // 1024} KB, limit {kb_limit}'
    return out
