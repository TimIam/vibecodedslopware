# The Endgame is 3D, real look: geometry, colour and export helpers shared by env.py, its env_*.py modules and
# props.py (docs/SPEC-REAL.md). Blender 5.1, +Z up, 1 m = 1 world px.

import bpy
import bmesh
import json
import math
import os
import random
import struct
import sys
from mathutils import Vector, Matrix, noise
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import common_real as CR  # noqa: E402
import env_tex  # noqa: E402

TAU = math.tau
UP = Vector((0, 0, 1))


def lerp(a, b, t):
    return a + (b - a) * t


def clamp(v, a=0.0, b=1.0):
    return max(a, min(b, v))


def smoothstep(e0, e1, x):
    t = clamp((x - e0) / (e1 - e0))
    return t * t * (3 - 2 * t)


def _off(seed):
    return Vector((seed * 13.7, seed * 7.1, seed * 3.3))


def fbm(p, octaves=3, seed=0.0):
    """About -1..1."""
    return noise.fractal(Vector(p) + _off(seed), 0.5, 2.0, octaves, noise_basis='PERLIN_NEW')


def n3(p, seed=0.0):
    return noise.noise(Vector(p) + _off(seed), noise_basis='PERLIN_NEW')


def cell(p, seed=0.0):
    """Distance to the nearest Voronoi point (0 at a cell's middle) and to the second nearest."""
    d = noise.voronoi(Vector(p) + _off(seed), distance_metric='DISTANCE')[0]
    return d[0], d[1]


def ridge(p, seed=0.0):
    """Crack lines: 1 on the border between two Voronoi cells, falling off to 0 inside them."""
    a, b = cell(p, seed)
    return clamp(1 - (b - a) * 4)


# ------------------------------------------------------------------------------------------------ scene, objects

def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    env_tex._img = None


def new_obj(name, bm, mats=(), recalc=False):
    if recalc:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    for m in mats:
        me.materials.append(m)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def apply_mods(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    old = ob.data
    ob.modifiers.clear()
    ob.data = me
    me.name = old.name
    bpy.data.meshes.remove(old)


def tri_count(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


def decimate(ob, tris):
    n = tri_count(ob)
    if n > tris:
        m = ob.modifiers.new('dec', 'DECIMATE')
        m.ratio = tris / n
        apply_mods(ob)
    return ob


def join(objs, name):
    objs = [o for o in objs if o]
    base = objs[0]
    if len(objs) > 1:
        ctx = bpy.context
        for o in ctx.view_layer.objects:
            o.select_set(False)
        for o in objs:
            o.select_set(True)
        ctx.view_layer.objects.active = base
        bpy.ops.object.join()
    base.name = name
    base.data.name = name
    # (a UV map that came from another part is not the one in use until told so)
    uvs = base.data.uv_layers
    if len(uvs):
        uvs.active = uvs[0]
        uvs[0].active_render = True
    return base


def bounds(ob):
    vs = [v.co for v in ob.data.vertices]
    lo = Vector((min(v.x for v in vs), min(v.y for v in vs), min(v.z for v in vs)))
    hi = Vector((max(v.x for v in vs), max(v.y for v in vs), max(v.z for v in vs)))
    return lo, hi


def dims(ob):
    lo, hi = bounds(ob)
    return hi - lo


def smooth(ob, on=True):
    ob.data.polygons.foreach_set('use_smooth', [on] * len(ob.data.polygons))


def sharp(ob, deg=35.0):
    """Shade smooth, with a hard edge wherever two faces meet at more than deg."""
    smooth(ob)
    ob.data.set_sharp_from_angle(angle=math.radians(deg))


def center_xy(ob, ground=None):
    """Origin at the middle of the footprint; ground: also put the lowest point at that z."""
    lo, hi = bounds(ob)
    dz = 0.0 if ground is None else ground - lo.z
    ob.data.transform(Matrix.Translation((-(lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, dz)))


def fit(ob, size=None, zmin=None, zmax=None, center=False):
    """Scales the mesh about its origin to the toon twin's box: size = (x, y) extents; zmin/zmax = its lowest and
    highest point (the origin stays on the ground). center: also middle the footprint on the origin."""
    lo, hi = bounds(ob)
    sx = size[0] / (hi.x - lo.x) if size else 1.0
    sy = size[1] / (hi.y - lo.y) if size else 1.0
    sz = 1.0
    if zmax is not None:
        sz = zmax / hi.z
    ob.data.transform(Matrix.Diagonal((sx, sy, sz, 1.0)))
    if center:
        center_xy(ob)
    if zmin is not None:
        # (only what is under the ground is squeezed or stretched to reach zmin)
        lo, hi = bounds(ob)
        if lo.z < -1e-6:
            k = zmin / lo.z
            for v in ob.data.vertices:
                if v.co.z < 0:
                    v.co.z *= k
    return ob


# ------------------------------------------------------------------------------------------------ building

def merge(bm, tmp, mi=0, smooth_=True):
    """Copies tmp's geometry into bm with material index mi (None: keep tmp's); returns the new verts."""
    vmap = {}
    for v in tmp.verts:
        vmap[v] = bm.verts.new(v.co)
    for f in tmp.faces:
        nf = bm.faces.new([vmap[v] for v in f.verts])
        nf.material_index = f.material_index if mi is None else mi
        nf.smooth = smooth_
    tmp.free()
    return list(vmap.values())


def ico(bm, sub, r=1.0, at=(0, 0, 0), scale=(1, 1, 1), mi=0, rot=None):
    tmp = bmesh.new()
    bmesh.ops.create_icosphere(tmp, subdivisions=sub, radius=r)
    for v in tmp.verts:
        p = Vector((v.co.x * scale[0], v.co.y * scale[1], v.co.z * scale[2]))
        if rot is not None:
            p = rot @ p
        v.co = p + Vector(at)
    return merge(bm, tmp, mi)


def box(bm, lo, hi, mi=0, smooth_=False):
    tmp = bmesh.new()
    bmesh.ops.create_cube(tmp, size=1.0)
    lo, hi = Vector(lo), Vector(hi)
    for v in tmp.verts:
        v.co = Vector((lerp(lo.x, hi.x, v.co.x + 0.5), lerp(lo.y, hi.y, v.co.y + 0.5), lerp(lo.z, hi.z, v.co.z + 0.5)))
    return merge(bm, tmp, mi, smooth_)


def bez(p0, p1, p2, n):
    p0, p1, p2 = Vector(p0), Vector(p1), Vector(p2)
    return [p0 * (1 - t) ** 2 + p1 * 2 * t * (1 - t) + p2 * t * t for t in (i / n for i in range(n + 1))]


def frames(pts, twist0=None):
    """Parallel-transported (tangent, u, w) along a polyline."""
    pts = [Vector(p) for p in pts]
    out, u = [], twist0
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        if u is None:
            u = t.orthogonal().normalized()
        else:
            u = u - t * u.dot(t)
            u = u.normalized() if u.length > 1e-6 else t.orthogonal().normalized()
        out.append((t, u.copy(), t.cross(u)))
    return out


def tube(bm, pts, radii, segs=8, mi=0, cap_top=True, cap_bottom=False, shape=None, twist0=None, smooth_=True):
    """Rings of segs verts along a polyline. radii: one per point. shape(i, angle) -> a factor on the radius (root
    flare, bark ridges, an oval). Returns the rings."""
    pts = [Vector(p) for p in pts]
    rings = []
    for i, (p, (t, u, w)) in enumerate(zip(pts, frames(pts, twist0))):
        ring = []
        for k in range(segs):
            a = k / segs * TAU
            r = radii[i] * (shape(i, a) if shape else 1.0)
            ring.append(bm.verts.new(p + (u * math.cos(a) + w * math.sin(a)) * r))
        rings.append(ring)
    for i in range(len(rings) - 1):
        a, b = rings[i], rings[i + 1]
        for k in range(segs):
            f = bm.faces.new([a[k], a[(k + 1) % segs], b[(k + 1) % segs], b[k]])
            f.material_index = mi
            f.smooth = smooth_
    if cap_top:
        tip = bm.verts.new(pts[-1] + (pts[-1] - pts[-2]).normalized() * radii[-1] * 0.7)
        r = rings[-1]
        for k in range(segs):
            f = bm.faces.new([r[k], r[(k + 1) % segs], tip])
            f.material_index = mi
            f.smooth = smooth_
    if cap_bottom:
        f = bm.faces.new(list(reversed(rings[0])))
        f.material_index = mi
        f.smooth = smooth_
    return rings


def lathe(bm, profile, segs=12, mi=0, axis='z', at=(0, 0, 0), smooth_=True, cap=True, arc=TAU, start=0.0):
    """Spins a profile [(radius, height), ...] round an axis. Points with radius 0 become poles."""
    at = Vector(at)
    full = abs(arc - TAU) < 1e-6
    n = segs if full else segs + 1
    rings = []
    for r, h in profile:
        if r <= 1e-6:
            rings.append([bm.verts.new(_ax(0, 0, h, axis) + at)])
        else:
            rings.append([bm.verts.new(_ax(math.cos(start + k / segs * arc) * r, math.sin(start + k / segs * arc) * r, h, axis) + at)
                          for k in range(n)])
    for a, b in zip(rings, rings[1:]):
        for k in range(segs):
            k2 = (k + 1) % n
            if len(a) == 1 and len(b) == 1:
                continue
            if len(a) == 1:
                vs = [a[0], b[k2], b[k]]
            elif len(b) == 1:
                vs = [a[k], a[k2], b[0]]
            else:
                vs = [a[k], a[k2], b[k2], b[k]]
            f = bm.faces.new(vs)
            f.material_index = mi
            f.smooth = smooth_
    return rings


def _ax(x, y, h, axis):
    return Vector((x, y, h)) if axis == 'z' else Vector((h, x, y)) if axis == 'x' else Vector((y, h, x))


def face(bm, pts, mi=0, smooth_=False, double=False):
    vs = [bm.verts.new(p) for p in pts]
    f = bm.faces.new(vs)
    f.material_index = mi
    f.smooth = smooth_
    if double:
        g = bm.faces.new(list(reversed(vs)))
        g.material_index = mi
        g.smooth = smooth_
    return vs


def extrude_outline(bm, outline, z0, z1, mi=0, bevel=0.0, smooth_=False):
    """A flat plate: a closed 2D outline [(x, y)] between z0 and z1, its top and bottom rims pulled in by bevel."""
    n = len(outline)
    cx = sum(p[0] for p in outline) / n
    cy = sum(p[1] for p in outline) / n

    def ring(z, inset):
        out = []
        for x, y in outline:
            d = Vector((x - cx, y - cy, 0))
            k = max(0.0, 1 - inset / max(1e-6, d.length))
            out.append(bm.verts.new((cx + d.x * k, cy + d.y * k, z)))
        return out
    if bevel > 0:
        rs = [ring(z0, bevel), ring(z0 + bevel, 0), ring(z1 - bevel, 0), ring(z1, bevel)]
    else:
        rs = [ring(z0, 0), ring(z1, 0)]
    for a, b in zip(rs, rs[1:]):
        for k in range(n):
            f = bm.faces.new([a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]])
            f.material_index = mi
            f.smooth = smooth_
    for r, rev in ((rs[0], True), (rs[-1], False)):
        f = bm.faces.new(list(reversed(r)) if rev else r)
        f.material_index = mi
        f.smooth = smooth_
    return rs


# ------------------------------------------------------------------------------------------------ colour, normals

def ensure_color(ob, fill=(1.0, 1.0, 1.0, 1.0)):
    """The COLOR_0 attribute: 'Color', linear floats per corner (made white if it is not there yet)."""
    me = ob.data
    ca = me.color_attributes.get('Color')
    if ca is None:
        ca = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
        ca.data.foreach_set('color', list(fill) * len(ca.data))
    me.color_attributes.active_color = ca
    me.color_attributes.render_color_index = list(me.color_attributes).index(ca)
    return ca


def paint(ob, fn, mul=False):
    """fn(co, normal, material_name, poly) -> (r, g, b) linear, per corner (object space = world: nothing is moved)."""
    me = ob.data
    ca = ensure_color(ob)
    mats = [s.material.name if s.material else '' for s in ob.material_slots] or ['']
    cn = me.corner_normals
    for poly in me.polygons:
        mn = mats[min(poly.material_index, len(mats) - 1)]
        for li in poly.loop_indices:
            v = me.vertices[me.loops[li].vertex_index]
            c = fn(v.co, cn[li].vector, mn, poly)
            if mul:
                o = ca.data[li].color
                ca.data[li].color = (o[0] * c[0], o[1] * c[1], o[2] * c[2], 1.0)
            else:
                ca.data[li].color = (c[0], c[1], c[2], 1.0)


def clamp_colors(ob, lo=0.35, hi=1.0):
    ca = ensure_color(ob)
    for d in ca.data:
        c = d.color
        m = max(c[0], c[1], c[2], 1e-6)
        k = 1.0
        if m < lo:
            k = lo / m
        elif m > hi:
            k = hi / m
        d.color = (min(1, c[0] * k), min(1, c[1] * k), min(1, c[2] * k), 1.0)


def ao(objs, strength=0.75, dist=6.0, samples=20, floor=0.0, seed=7):
    for o in objs:
        ensure_color(o)
    CR.bake_ao(objs, samples=samples, dist=dist, strength=strength, floor_z=floor, seed=seed)


def bend_normals(ob, fn, mats=None):
    """fn(co, own_normal, poly) -> the shading normal, for the faces whose material name is in mats (all if None).
    The others keep their own (with their sharp edges)."""
    me = ob.data
    names = [s.material.name if s.material else '' for s in ob.material_slots] or ['']
    cn = [Vector(c.vector) for c in me.corner_normals]
    out = list(cn)
    for p in me.polygons:
        if mats is not None and names[min(p.material_index, len(names) - 1)] not in mats:
            continue
        for li in p.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            n = Vector(fn(co, cn[li], p))
            out[li] = n.normalized() if n.length > 1e-6 else cn[li]
    me.normals_split_custom_set(out)


# ------------------------------------------------------------------------------------------------ materials

_card_mats = {}


def card_mat(name, color='#ffffff', cutoff=0.4):
    """A leaf-card material: the atlas, alpha-tested, times a plain colour. Single-sided on purpose: cards are built
    with both faces, each carrying the same bent normal (a double-sided material would flip it on the back)."""
    m = CR.mat(name, color)
    if name in _card_mats:
        return m
    _card_mats[name] = cutoff
    nt = m.node_tree
    bsdf = nt.nodes['Principled BSDF']
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = env_tex.atlas()
    tex.interpolation = 'Linear'
    mix = nt.nodes.new('ShaderNodeMix')
    mix.data_type = 'RGBA'
    mix.blend_type = 'MULTIPLY'
    mix.inputs[0].default_value = 1.0
    nt.links.new(tex.outputs['Color'], mix.inputs[6])
    mix.inputs[7].default_value = bsdf.inputs['Base Color'].default_value
    nt.links.new(mix.outputs[2], bsdf.inputs['Base Color'])
    gt = nt.nodes.new('ShaderNodeMath')
    gt.operation = 'GREATER_THAN'
    gt.inputs[1].default_value = cutoff
    nt.links.new(tex.outputs['Alpha'], gt.inputs[0])
    nt.links.new(gt.outputs[0], bsdf.inputs['Alpha'])
    try:
        m.surface_render_method = 'DITHERED'
        m.use_transparent_shadow = True
    except Exception:
        pass
    try:
        m.blend_method = 'CLIP'
        m.alpha_threshold = cutoff
    except Exception:
        pass
    m['card'] = 1
    return m


def preview_cards():
    """After export: the card materials too multiply the vertex colours in (CR.preview_vertex_colors skips them,
    their base colour being linked)."""
    for name in _card_mats:
        m = bpy.data.materials.get(name)
        if not m or m.get('pv'):
            continue
        nt = m.node_tree
        bsdf = nt.nodes['Principled BSDF']
        link = bsdf.inputs['Base Color'].links[0]
        src = link.from_socket
        attr = nt.nodes.new('ShaderNodeVertexColor')
        mix = nt.nodes.new('ShaderNodeMix')
        mix.data_type = 'RGBA'
        mix.blend_type = 'MULTIPLY'
        mix.inputs[0].default_value = 1.0
        nt.links.new(src, mix.inputs[6])
        nt.links.new(attr.outputs['Color'], mix.inputs[7])
        nt.links.new(mix.outputs[2], bsdf.inputs['Base Color'])
        m['pv'] = 1


# ------------------------------------------------------------------------------------------------ the GLB, checked

def read_glb(path):
    with open(path, 'rb') as f:
        buf = f.read()
    jlen = struct.unpack_from('<I', buf, 12)[0]
    return json.loads(buf[20:20 + jlen].decode('utf8')), buf[20 + jlen:]


_NP = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
_NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def patch_glb(path, cards=None):
    """Rewrites the exported GLB the way the engine wants it, whatever the exporter decided:
    - card materials are alphaMode MASK with their cutoff, single-sided, and carry their colour; nothing else is
      blended; every material's doubleSided is the Blender material's;
    - vertices that are the same in every attribute are merged (a card's front and back face then share theirs: the
      exporter writes them twice), and TEXCOORD_0 is dropped from everything that is not a card.
    Only meshes, materials and images are expected in the file (no skins, no animation)."""
    import numpy as np
    j, rest = read_glb(path)
    blen = struct.unpack_from('<I', rest, 0)[0]
    bin_ = rest[8:8 + blen]
    cards = cards if cards is not None else _card_mats
    for m in j.get('materials', []):
        name = m.get('name', '')
        bm = bpy.data.materials.get(name)
        if name in cards:
            m['alphaMode'] = 'MASK'
            m['alphaCutoff'] = cards[name]
            m['doubleSided'] = False
            pbr = m.setdefault('pbrMetallicRoughness', {})
            if bm is not None and 'baseColorFactor' not in pbr:
                c = bm.diffuse_color
                if abs(c[0] - 1) + abs(c[1] - 1) + abs(c[2] - 1) > 1e-4:
                    pbr['baseColorFactor'] = [c[0], c[1], c[2], 1.0]
        else:
            m.pop('alphaMode', None)
            m.pop('alphaCutoff', None)
            if bm is not None:
                m['doubleSided'] = not bm.use_backface_culling

    def read(ai):
        a = j['accessors'][ai]
        bv = j['bufferViews'][a['bufferView']]
        nc = _NC[a['type']]
        dt = np.dtype(_NP[a['componentType']])
        off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        assert not bv.get('byteStride') or bv['byteStride'] == dt.itemsize * nc
        return np.frombuffer(bin_, dt, a['count'] * nc, off).reshape(a['count'], nc), a

    chunks, views, accs = [], [], []
    size = 0

    def put(arr, src, target):
        nonlocal size
        data = arr.tobytes()
        pad = (4 - size % 4) % 4
        if pad:
            chunks.append(b'\0' * pad)
            size += pad
        views.append({'buffer': 0, 'byteOffset': size, 'byteLength': len(data), **({'target': target} if target else {})})
        chunks.append(data)
        size += len(data)
        a = {'bufferView': len(views) - 1, 'componentType': src['componentType'], 'count': int(arr.shape[0]), 'type': src['type']}
        if src.get('normalized'):
            a['normalized'] = True
        accs.append(a)
        return len(accs) - 1

    saved = 0
    for mesh in j.get('meshes', []):
        for p in mesh['primitives']:
            mname = j['materials'][p['material']].get('name', '') if 'material' in p else ''
            if mname not in cards:
                p['attributes'].pop('TEXCOORD_0', None)
            keys = sorted(p['attributes'])
            arrs = {k: read(p['attributes'][k]) for k in keys}
            idx, ia = read(p['indices'])
            idx = idx.reshape(-1).astype(np.int64)
            n = arrs['POSITION'][0].shape[0]
            # (compared a little coarsely: a custom normal read back off a back face is the front's to 3 decimals only)
            quant = {'POSITION': 1e-4, 'NORMAL': 0.03, 'TEXCOORD_0': 1e-5}

            def key(k):
                arr = arrs[k][0]
                if arr.dtype.kind == 'f':
                    arr = np.round(arr / quant.get(k, 1e-4)).astype(np.int32)
                elif k == 'COLOR_0':
                    arr = (arr >> 7).astype(arr.dtype)
                return np.ascontiguousarray(arr).view(np.uint8).reshape(n, -1)
            packed = np.concatenate([key(k) for k in keys], axis=1)
            _, first, inv = np.unique(np.ascontiguousarray(packed).view(np.dtype((np.void, packed.shape[1]))).reshape(-1),
                                      return_index=True, return_inverse=True)
            order = np.argsort(first)                      # keep the vertices in their first-seen order
            rank = np.empty_like(order)
            rank[order] = np.arange(len(order))
            keep = first[order]
            saved += n - len(keep)
            new_idx = rank[inv.reshape(-1)][idx]
            for k in keys:
                arr, src = arrs[k]
                ai = put(np.ascontiguousarray(arr[keep]), src, 34962)
                if k == 'POSITION':
                    accs[ai]['min'] = [float(x) for x in arr[keep].min(axis=0)]
                    accs[ai]['max'] = [float(x) for x in arr[keep].max(axis=0)]
                p['attributes'][k] = ai
            big = len(keep) > 65535
            p['indices'] = put(new_idx.astype('<u4' if big else '<u2').reshape(-1, 1), {'componentType': 5125 if big else 5123, 'type': 'SCALAR'}, 34963)
    for im in j.get('images', []):
        bv = j['bufferViews'][im['bufferView']]
        data = bin_[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']]
        pad = (4 - size % 4) % 4
        if pad:
            chunks.append(b'\0' * pad)
            size += pad
        views.append({'buffer': 0, 'byteOffset': size, 'byteLength': len(data)})
        chunks.append(data)
        size += len(data)
        im['bufferView'] = len(views) - 1
    pad = (4 - size % 4) % 4
    chunks.append(b'\0' * pad)
    size += pad
    j['accessors'], j['bufferViews'] = accs, views
    j['buffers'] = [{'byteLength': size}]
    js = json.dumps(j, separators=(',', ':')).encode('utf8')
    js += b' ' * ((4 - len(js) % 4) % 4)
    body = b''.join(chunks)
    out = (struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(body)) + struct.pack('<II', len(js), 0x4E4F534A) + js
           + struct.pack('<II', len(body), 0x004E4942) + body)
    with open(path, 'wb') as f:
        f.write(out)
    print('GLB', os.path.basename(path), len(out), 'bytes;', saved, 'duplicate vertices merged')
    return j


def report(objs):
    rows = []
    for o in objs:
        lo, hi = bounds(o)
        d = hi - lo
        rows.append((o.name, tri_count(o), d, lo, hi, [m.name for m in o.data.materials]))
        print('ASSET %-14s tris=%5d  size x=%5.2f y=%5.2f z=%5.2f  z0=%5.2f  mats=%s' % (
            o.name, tri_count(o), d.x, d.y, d.z, lo.z, ','.join(m.name for m in o.data.materials)))
    return rows


def args():
    return sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
