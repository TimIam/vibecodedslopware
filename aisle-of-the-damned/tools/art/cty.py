"""City kit for Aisle of the Damned: walls, towers, gates, monuments, market pitches, street furniture, bridges, docks.

The shapes are Sculta scenes in tools/art/sculta/city/<kit>.sculta. This script evaluates them (`sculta eval --scene`),
imports the GLB and finishes it: worn block edges, metre UVs, painted vertex colours (dirt at the foot, light on the
tops, a hue that moves from stone to stone, ray-cast ambient occlusion), one mesh per model, few materials.
Writes assets/blockout/cty_<kit>.glb: one node per model, drawn as instances by js/scenery-city.js.

  blender --background --factory-startup --python tools/art/cty.py -- [--only walls_hearthfolk,street] [--sheet <dir>]

In a .sculta file every part is in a group("<model>") and has a material mat("<surface>.<words>", color=(r,g,b)):
  <surface>   a name of the shared library (js/surfaces.js: srf_stone_block, srfw_moss ...), glow_* or water
  after the dot, words joined by '_' (unknown words only keep names apart):
     j   jitter every loose piece (position, turn, size) so no two stones match
     cyl wrap the U of the texture round the part's own axis (round towers, columns)
     sm  smooth all over (small round things)
     raw no dirt, no light-on-top (cloth, signs, fruit)
     sub cut long edges, so paint and shade have somewhere to live
     top grow moss on what faces up
     gore  every other side of a round thing is cream (parasols)     strip  every other 0.4 m along X is cream (awnings)
     text lettering on a board, facing -Y: no backs
     laid it lies on something: no underside
     lean flat faces in one piece (loft() cuts them up)
{{cog(teeth, r, tooth, bore)}} is a gear's outline for extrude2d; letters("TEXT",height=,depth=,x=,y=,z=) is a line of
signwriter's capitals facing -Y, y their front and (x, z) their middle.
{{...}} is a Python expression (see expand): lists of positions with nested loops.
"""
import bpy, bmesh, math, os, random, re, subprocess, sys, tempfile, zlib
from mathutils import Vector, Matrix, noise
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'sculta', 'city')
OUT = os.path.normpath(os.path.join(HERE, '..', '..', 'assets', 'blockout'))
GLOWS = {'glow_warm': ('#ffc46a', 2.6), 'glow_fire': ('#ff8a2a', 4.0), 'glow_cyan': ('#6af0ff', 3.0), 'glow_green': ('#8dff7a', 2.6), 'glow_violet': ('#c08aff', 2.6)}
GRAIN = ('timber', 'planks', 'bark')          # U runs along the piece; everything else is laid in level courses
CREAM = (0.84, 0.74, 0.52)
MOSS = (0.105, 0.150, 0.040)


def lin(c): return tuple((v / 12.92) if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)
def hexc(h): h = h.lstrip('#'); return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


def material(name):
    m = bpy.data.materials.get('OUT_' + name)
    if m: return m
    m = bpy.data.materials.new('OUT_' + name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    if name in GLOWS:
        c, s = GLOWS[name]; c = lin(hexc(c))
        b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Emission Color'].default_value = (*c, 1); b.inputs['Emission Strength'].default_value = s
    elif name == 'water':
        b.inputs['Base Color'].default_value = (0.10, 0.32, 0.42, 1); b.inputs['Roughness'].default_value = 0.15
    else:
        metal = any(k in name for k in ('iron', 'brass', 'gold', 'copper'))
        b.inputs['Roughness'].default_value = 0.45 if metal else 0.88
        b.inputs['Metallic'].default_value = 0.35 if metal else 0.0
        vc = m.node_tree.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Col'
        m.node_tree.links.new(vc.outputs['Color'], b.inputs['Base Color'])
        m.use_backface_culling = not any(k in name for k in ('cloth', 'canvas', 'paper', 'leaf'))
    return m


def islands(bm):
    seen, out = set(), []
    for v in bm.verts:
        if v in seen: continue
        st, isl = [v], []; seen.add(v)
        while st:
            a = st.pop(); isl.append(a)
            for e in a.link_edges:
                b = e.other_vert(a)
                if b not in seen: seen.add(b); st.append(b)
        out.append(isl)
    return out


def principal(vs):
    """the longest direction of a loose piece, among the axes and its own longest edges: beams and boards"""
    c = sum((v.co for v in vs), Vector()) / len(vs)
    best, bd = Vector((1, 0, 0)), -1
    cand = [Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))]
    es = sorted({e for v in vs for e in v.link_edges}, key=lambda e: -e.calc_length())[:3]
    cand += [(e.verts[1].co - e.verts[0].co).normalized() for e in es if e.calc_length() > 1e-5]
    for d in cand:
        k = [(v.co - c).dot(d) for v in vs]; s = max(k) - min(k)
        if s > bd + 1e-3: best, bd = d, s
    return best


def finish_part(ob, rnd):
    """one Sculta part -> (bm, surface, colour, words)"""
    slot = ob.material_slots[0].material if ob.material_slots else None
    name = re.sub(r'\.\d{3}$', '', slot.name if slot else 'srf_stone_block')
    surf, _, words = name.partition('.')
    tags = set(words.split('_'))
    col = (0.5, 0.5, 0.5)
    if slot:
        b = slot.node_tree.nodes.get('Principled BSDF')
        if b: col = tuple(b.inputs['Base Color'].default_value)[:3]
    bm = bmesh.new(); bm.from_mesh(ob.data); bm.transform(ob.matrix_world)
    if ob.matrix_world.determinant() < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0004)
    if 'sub' in tags:
        for _ in range(3):
            long = [e for e in bm.edges if e.calc_length() > 1.3]
            if not long: break
            bmesh.ops.subdivide_edges(bm, edges=long, cuts=1, use_grid_fill=True)
    if 'strip' in tags:
        xs = [v.co.x for v in bm.verts]; k = math.ceil(min(xs) / 0.4 + 0.01)
        while k * 0.4 < max(xs) - 0.01: bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(k * 0.4, 0, 0), plane_no=(1, 0, 0)); k += 1
    if 'text' in tags: bm.normal_update(); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.y > 0.9], context='FACES')
    if 'laid' in tags: bm.normal_update(); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z < -0.9], context='FACES')
    if 'lean' in tags or 'text' in tags: bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(0.6), verts=bm.verts[:], edges=bm.edges[:])
    if 'j' in tags:
        for isl in islands(bm):
            c = sum((v.co for v in isl), Vector()) / len(isl)
            size = max((v.co - c).length for v in isl)
            R = Matrix.Rotation(rnd.uniform(-0.05, 0.05), 3, Vector((rnd.random() - .5, rnd.random() - .5, rnd.random() - .5)).normalized())
            sc = [rnd.uniform(0.86, 1.06) for _ in range(3)]
            o = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1))) * min(0.05, size * 0.07)
            for v in isl:
                d = v.co - c; d = Vector((d.x * sc[0], d.y * sc[1], d.z * sc[2]))
                v.co = c + o + R @ d
    return bm, surf, col, tags


def paint(bm, surf, col, tags, rnd, bvh, zfoot):
    cl = bm.loops.layers.float_color.new('Col'); uv = bm.loops.layers.uv.new('UVMap')
    bm.normal_update()
    grain = any(k in surf for k in GRAIN)
    flat = surf.startswith('glow') or surf == 'water'
    isls = islands(bm)
    many = len(isls) > 1
    for isl in isls:
        fs = {f for v in isl for f in v.link_faces}
        val = rnd.uniform(0.84, 1.13) if many else 1.0
        warm = rnd.uniform(-0.055, 0.055) if many else 0.0
        off = (rnd.random() * 3, rnd.random() * 3) if many else (0, 0)
        c = sum((v.co for v in isl), Vector()) / len(isl)
        ax = principal(isl) if grain else None
        rad = sum(math.hypot(v.co.x - c.x, v.co.y - c.y) for v in isl) / len(isl)
        shade = {}
        for v in isl:
            n = v.normal
            if flat: shade[v] = (1, 1, 1); continue
            # ambient occlusion: a hemisphere of rays, a metre long
            hit = 0.0; N = 18; o = v.co + n * 0.015
            t = n.orthogonal().normalized(); b = n.cross(t)
            for k in range(N):
                a = k * 2.39996; r2 = (k + 0.5) / N; r = math.sqrt(r2); d = (t * math.cos(a) * r + b * math.sin(a) * r + n * math.sqrt(1 - r2))
                loc, _, _, dist = bvh.ray_cast(o, d, 1.1)
                if loc is not None: hit += (1 - dist / 1.1) ** 0.6
            ground = max(0.0, 1 - (v.co.z - zfoot) / 0.8) * 0.5 * (1 - max(0, n.z)) if zfoot is not None else 0
            ao = max(0.30, 1 - 0.82 * min(1, hit / N + ground * 0.35))
            k = ao * val
            w = warm
            if 'raw' not in tags:
                p = v.co
                k *= 1 + 0.10 * noise.noise(p * 0.9) + 0.07 * noise.noise(p * 3.1)
                w += 0.05 * noise.noise(p * 0.5 + Vector((7, 1, 3)))
                k *= 1 + 0.13 * max(0, n.z) - 0.10 * max(0, -n.z)
                # worn edges: a vertex whose faces turn away from each other catches the light
                conv = [e.calc_face_angle_signed(0) for e in v.link_edges if len(e.link_faces) == 2]
                if conv: k *= 1 + 0.16 * min(1, max(0, sum(conv) / len(conv)) / 0.8)
            r_, g_, b_ = col[0] * k * (1 + w), col[1] * k, col[2] * k * (1 - w * 1.2)
            if 'raw' not in tags and zfoot is not None:
                d = max(0.0, 1 - (v.co.z - zfoot) / 1.0) ** 1.5 * (0.6 + 0.4 * noise.noise(v.co * 1.7))
                r_, g_, b_ = r_ * (1 - 0.42 * d) + 0.012 * d, g_ * (1 - 0.40 * d) + 0.014 * d, b_ * (1 - 0.50 * d)
            if 'top' in tags:
                m = max(0, min(1, (n.z - 0.25) / 0.4)) * max(0, min(1, 0.75 + 1.4 * noise.noise(v.co * 1.3 + Vector((3, 9, 1)))))
                r_, g_, b_ = r_ + (MOSS[0] * val - r_) * m, g_ + (MOSS[1] * val - g_) * m, b_ + (MOSS[2] * val - b_) * m
            shade[v] = (r_, g_, b_)
        for f in fs:
            n = f.normal
            if 'cyl' in tags and abs(n.z) < 0.9:
                m = f.calc_center_median(); a0 = math.atan2(m.y - c.y, m.x - c.x)
                for l in f.loops:
                    a = math.atan2(l.vert.co.y - c.y, l.vert.co.x - c.x)
                    while a - a0 > math.pi: a -= 2 * math.pi
                    while a - a0 < -math.pi: a += 2 * math.pi
                    l[uv].uv = (a * rad, l.vert.co.z)
            else:
                if ax is not None and abs(n.dot(ax)) < 0.8: t = (ax - n * n.dot(ax)).normalized()
                elif abs(n.z) > 0.93: t = Vector((1, 0, 0)); t = (t - n * n.dot(t)).normalized()
                else: t = Vector((0, 0, 1)).cross(n).normalized()
                b = n.cross(t)
                for l in f.loops: l[uv].uv = (l.vert.co.dot(t) + off[0], l.vert.co.dot(b) + off[1])
            q = f.calc_center_median(); other = ('gore' in tags and math.floor((math.atan2(q.y - c.y, q.x - c.x) + math.pi) / (math.pi / 6)) % 2) or ('strip' in tags and math.floor(q.x / 0.4) % 2)
            for l in f.loops:
                s = shade[l.vert]
                if other: s = [s[i] / max(col[i], 0.02) * CREAM[i] for i in range(3)]
                l[cl] = (*[max(0.0, min(1.0, x)) for x in s], 1)


def build_model(name, parts):
    rnd = random.Random(zlib.crc32(name.encode()))
    data = [finish_part(o, rnd) for o in parts]
    vs, fs = [], []                                   # everything the rays can hit
    for bm, surf, _, tags in data:
        if surf.startswith('glow'): continue
        bm.verts.index_update(); k = len(vs)
        vs += [v.co.copy() for v in bm.verts]; fs += [[v.index + k for v in f.verts] for f in bm.faces]
    bvh = BVHTree.FromPolygons(vs, fs)
    zmin = min((v.z for v in vs), default=0)
    foot = 0.0 if zmin < 0.3 else None                # what hangs has no dirty foot
    me = bpy.data.meshes.new(name); mats = []
    full = bmesh.new()
    for bm, surf, col, tags in data:
        paint(bm, surf, col, tags, rnd, bvh, foot)
        if surf not in mats: mats.append(surf)
        for f in bm.faces: f.material_index = mats.index(surf); f.smooth = True
        dead = [f for f in bm.faces if f.normal.z < -0.9 and foot is not None and max(v.co.z for v in f.verts) < 0.012]   # the underside of what stands on the ground
        if dead: bmesh.ops.delete(bm, geom=dead, context='FACES')
        for e in bm.edges: e.smooth = 'sm' in tags or not (len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(34))
        tmp = bpy.data.meshes.new('tmp'); bm.to_mesh(tmp); full.from_mesh(tmp); bpy.data.meshes.remove(tmp); bm.free()
    full.to_mesh(me); full.free()
    for s in mats: me.materials.append(material(s))
    me.color_attributes.active_color = me.color_attributes['Col']; me.color_attributes.render_color_index = 0
    return bpy.data.objects.new(name, me)


_E = [(0, 0), (0, 7), (4, 7), (4, 5.7), (1.4, 5.7), (1.4, 4.2), (3.4, 4.2), (3.4, 2.9), (1.4, 2.9), (1.4, 1.3), (4, 1.3), (4, 0)]
_M = [(0, 0), (0, 7), (1.3, 7), (2.7, 4.4), (4.1, 7), (5.4, 7), (5.4, 0), (4.1, 0), (4.1, 4.2), (2.7, 1.8), (1.3, 4.2), (1.3, 0)]
_O = [(0, 1), (0, 6), (1, 7), (3.4, 7), (4.4, 6), (4.4, 1), (3.4, 0), (1, 0)]
_box = lambda x0, y0, x1, y1: [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
FONT = {                                               # a capital seven units high: its outline, then its holes
    'A': [[(0, 0), (0, 5.6), (1.2, 7), (3.2, 7), (4.4, 5.6), (4.4, 0), (3, 0), (3, 2.1), (1.4, 2.1), (1.4, 0)], _box(1.4, 3.3, 3, 5.6)],
    'E': [_E], 'F': [_E[:9] + [(1.4, 0)]], 'I': [_box(0, 0, 1.5, 7)], 'L': [[(0, 0), (0, 7), (1.4, 7), (1.4, 1.3), (4, 1.3), (4, 0)]],
    'M': [_M], 'W': [[(x, 7 - y) for x, y in _M]], 'O': [_O, _box(1.4, 1.4, 3, 5.6)], '0': [_O, _box(1.4, 1.4, 3, 5.6)],
    'R': [[(0, 0), (0, 7), (3.4, 7), (4.4, 6.1), (4.4, 4), (3.6, 3.2), (4.5, 0), (3, 0), (2.2, 2.9), (1.4, 2.9), (1.4, 0)], _box(1.4, 4.2, 3, 5.7)],
    'S': [[(0, 0), (0, 1.3), (3, 1.3), (3, 2.9), (1, 2.9), (0, 3.8), (0, 6.1), (1, 7), (4.3, 7), (4.3, 5.7), (1.4, 5.7), (1.4, 4.2), (3.4, 4.2), (4.4, 3.3), (4.4, 0.9), (3.5, 0)]],
    'T': [[(1.5, 0), (1.5, 5.7), (0, 5.7), (0, 7), (4.4, 7), (4.4, 5.7), (2.9, 5.7), (2.9, 0)]],
    '1': [[(0.9, 0), (0.9, 5.2), (0, 4.6), (0, 6), (1.4, 7), (2.4, 7), (2.4, 0)]],
    '2': [[(0, 0), (0, 1.4), (2.9, 4.3), (2.9, 5.7), (1.4, 5.7), (1.4, 4.9), (0, 4.9), (0, 6), (1, 7), (3.4, 7), (4.3, 6), (4.3, 3.8), (1.9, 1.3), (4.4, 1.3), (4.4, 0)]],
    '3': [[(0, 0), (0, 1.3), (3, 1.3), (3, 2.9), (1.2, 2.9), (1.2, 4.1), (3, 4.1), (3, 5.7), (0, 5.7), (0, 7), (3.4, 7), (4.4, 6.1), (4.4, 4.2), (3.8, 3.5), (4.4, 2.8), (4.4, 0.9), (3.4, 0)]],
    '4': [[(2.6, 0), (2.6, 1.4), (0, 1.4), (0, 2.6), (2, 7), (3.5, 7), (1.6, 2.7), (2.6, 2.7), (2.6, 4.2), (4, 4.2), (4, 0)]],
    '7': [[(0, 7), (4.4, 7), (4.4, 5.8), (2, 0), (0.5, 0), (2.8, 5.7), (0, 5.7)]],
    '8': [_O, _box(1.4, 1.3, 3, 2.9), _box(1.4, 4.1, 3, 5.7)],
}


def ccw(p): return p if sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(p, p[1:] + p[:1])) > 0 else p[::-1]


def letters(m, lit):
    """name=letters("TEXT",height=h,depth=d,x=0,y=front,z=middle)|rest  ->  one extrude2d a letter"""
    name, text, args, rest = m.groups(); o = {'x': 0.0, **{k: float(v) for k, v in re.findall(r'(\w+)=(-?[\d.]+)', args)}}
    s = o['height'] / 7; w = [max(x for x, _ in FONT[c][0]) if c != ' ' else 1.8 for c in text]; x = o['x'] - (sum(w) + 1.1 * (len(w) - 1)) * s / 2; out = []
    for i, c in enumerate(text):
        if c != ' ':
            q = [ccw([(a * s, b * s) for a, b in p]) for p in FONT[c]]; holes = f',holes={lit(q[1:])}' if len(q) > 1 else ''
            out.append(f'{name}x{i}=extrude2d({lit(q[0])},0,{o["depth"]}{holes})|rot(90,0,0)|move({x:.4f},{o["y"] + o["depth"]:.4f},{o["z"] - o["height"] / 2:.4f}){rest}')
        x += (w[i] + 1.1) * s
    return '\n'.join(out)


def expand(text):
    """{{python expression}} in a .sculta file becomes its value: Sculta has no nested loops, positions often want them"""
    env = {k: getattr(math, k) for k in ('sin', 'cos', 'tan', 'pi', 'sqrt', 'atan2', 'hypot', 'floor')}
    env['rn'] = lambda i: (math.sin(i * 12.9898) * 43758.5453) % 1.0
    env['ring'] = lambda n, r, z=0, a0=0: [(r * math.cos(a0 + 2 * math.pi * k / n), r * math.sin(a0 + 2 * math.pi * k / n), z) for k in range(n)]
    env['cog'] = lambda n, r, t, bore=0: [((r + d) * math.cos(2 * math.pi * (k + f) / n), (r + d) * math.sin(2 * math.pi * (k + f) / n)) for k in range(n) for f, d in ((0.0, -t), (0.38, -t), (0.50, 0), (0.88, 0))]
    def lit(v):
        if isinstance(v, (list, tuple)): return ('[%s]' if isinstance(v, list) else '(%s)') % ','.join(lit(x) for x in v)
        return f'{v:.4f}'.rstrip('0').rstrip('.') if isinstance(v, float) else str(v)
    text = re.sub(r'\{\{(.+?)\}\}', lambda m: lit(eval(m.group(1), env)), text, flags=re.S)
    text = re.sub(r'^(\w+)=letters\("([^"]+)",([^)]*)\)(.*)$', lambda m: letters(m, lit), text, flags=re.M)
    # Sculta 0.4.6 files instances under their prototype's name, so a second inst() of one prototype replaces the
    # first: every inst() gets a prototype of its own.
    out, n = [], 0
    for line in text.split('\n'):
        b = re.match(r'(\w+)=sphere\(([\d.]+),segs=[67],at=(\[.*?\]|\(.*?\))\)\|mat\("([^"]+)", (color=(?:\([^)]*\)|\w+))\)\|group\((.+?)\)$', line)
        if b:                                         # fruit, buds, studs: 24 triangles each, smooth
            r = float(b[2]); at = b[3] if b[3][0] == '[' else f'[{b[3]}]'
            line = f'{b[1]}=inst(revolve([(0,{-r}),({r * .92:.4f},{-r * .34:.4f}),({r * .84:.4f},{r * .46:.4f}),(0,{r})],segs=6)|mat("{b[4]}_sm", {b[5]}), at={at}, group={b[6]})'
        m = re.match(r'(\w+)=inst\(', line)
        if m:
            d, k = 0, m.end()
            while not (line[k] == ',' and d == 0): d += (line[k] in '([') - (line[k] in ')]'); k += 1
            n += 1; out.append(f'_own{n}={line[m.end():k]}|move(0,0,0)'); line = f'{m.group(1)}=inst(_own{n}{line[k:]}'
        out.append(line)
    return '\n'.join(out)


def pack(path):
    """normals to bytes and colours to 16 bits: a third off every file (KHR_mesh_quantization, which three.js reads)"""
    import json, struct
    import numpy as np
    b = open(path, 'rb').read(); n = struct.unpack_from('<I', b, 12)[0]; j = json.loads(b[20:20 + n]); bin_ = b[28 + n:]
    views, out, off = [], [], 0
    role = {}
    for m in j['meshes']:
        for p in m['primitives']:
            role[p['indices']] = 'i'
            for k, a in p['attributes'].items(): role[a] = k
    for i, a in enumerate(j['accessors']):
        v = j['bufferViews'][a['bufferView']]; w = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
        t = {5126: '<f4', 5123: '<u2', 5125: '<u4', 5121: 'u1'}[a['componentType']]
        d = np.frombuffer(bin_, t, a['count'] * w, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, w); k = role.get(i)
        if k == 'NORMAL': d = np.concatenate([np.round(d * 127), np.zeros((len(d), 1))], 1).astype('i1'); a.update(componentType=5120, normalized=True)
        elif k == 'COLOR_0' and t == '<f4': d = np.concatenate([np.round(np.clip(d[:, :3], 0, 1) * 65535), np.full((len(d), 1), 65535)], 1).astype('<u2'); a.update(componentType=5123, normalized=True, type='VEC4')
        raw = d.tobytes(); view = {'buffer': 0, 'byteOffset': off, 'byteLength': len(raw), 'target': 34963 if k == 'i' else 34962}
        if k == 'NORMAL': view['byteStride'] = 4
        raw += b'\0' * (-len(raw) % 4); a.pop('byteOffset', None); a['bufferView'] = len(views); views.append(view); out.append(raw); off += len(raw)
    j['bufferViews'] = views; j['buffers'] = [{'byteLength': off}]
    for k in ('extensionsUsed', 'extensionsRequired'): j[k] = sorted(set(j.get(k, []) + ['KHR_mesh_quantization']))
    js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); body = b''.join(out)
    open(path, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(body)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(body), b'BIN\0') + body)


def kits(): return sorted(f[:-7] for f in os.listdir(SRC) if f.endswith('.sculta') and not f.startswith('_'))


def run(kit, sheet=None):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    text = ''                                         # shared colours and helpers: _lib.sculta goes in front of every kit
    for f in ('_lib', kit):
        f = os.path.join(SRC, f + '.sculta')
        if os.path.exists(f): text += open(f, encoding='utf8').read() + '\n'
    with tempfile.TemporaryDirectory() as td:
        s = os.path.join(td, 'k.sculta'); g = os.path.join(td, 'k.glb'); open(s, 'w', encoding='utf8').write(expand(text))
        r = subprocess.run(f'sculta eval --scene --no-strict --out "{g}" "{s}"', shell=True, capture_output=True, text=True)
        if not os.path.exists(g): print(r.stdout[-2000:], r.stderr[-2000:]); raise SystemExit(f'cty: {kit}: sculta failed')
        for line in (r.stdout + r.stderr).splitlines():
            if line.startswith(('WARN', 'ERR')) and 'bevel: segs' not in line: print('  ', kit, line[:180])
        bpy.ops.import_scene.gltf(filepath=g)
    bpy.context.view_layer.update()
    groups = {}
    for o in bpy.data.objects:
        if o.type != 'MESH': continue
        p = o
        while p.parent: p = p.parent
        groups.setdefault(p.name, []).append(o)
    out = [build_model(name, sorted(groups[name], key=lambda o: o.name)) for name in sorted(groups)]
    keep = {o.name for o in out}
    for o in list(bpy.data.objects):
        if o.name not in keep: bpy.data.objects.remove(o, do_unlink=True)
    for ob in out: bpy.context.scene.collection.objects.link(ob); ob.name = ob.data.name
    for m in list(bpy.data.materials):
        if m.name.startswith('OUT_'):
            n = m.name[4:]; old = bpy.data.materials.get(n)
            if old: old.name = 'old_' + n
            m.name = n
    bpy.ops.object.select_all(action='SELECT')
    path = os.path.join(OUT, f'cty_{kit}.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False,
                              export_apply=False, export_yup=True, export_materials='EXPORT', export_animations=False)
    pack(path)
    print(f'cty_{kit}.glb {os.path.getsize(path) // 1024} KB', ' '.join(f'{o.name}:{sum(len(p.vertices) - 2 for p in o.data.polygons)}/{len(o.data.materials)}m' for o in out))
    if sheet: render_sheet(out, os.path.join(sheet, f'cty_{kit}.png'))


def render_sheet(obs, path):
    """every model of the kit in rows, from about the game's own angle"""
    x = y = row = 0
    boxes = []
    for o in obs:
        bb = [Vector(b) for b in o.bound_box]
        boxes.append((o, bb, max(b.x for b in bb) - min(b.x for b in bb), max(b.y for b in bb) - min(b.y for b in bb), max(b.z for b in bb)))
    total = sum(w + 1.5 for _, _, w, _, _ in boxes); wide = max(14, math.sqrt(total * 9) * 1.2)
    for o, bb, w, d, h in boxes:
        if x + w > wide and x > 0: x = 0; y += row + 2.5; row = 0
        o.location = (x - min(b.x for b in bb), y - min(b.y for b in bb), 0); x += w + 1.5; row = max(row, d + h * 0.9)
    sc = bpy.context.scene
    g = bpy.data.meshes.new('g'); g.from_pydata([(-60, -60, 0), (160, -60, 0), (160, 160, 0), (-60, 160, 0)], [], [(0, 1, 2, 3)]); go = bpy.data.objects.new('g', g); sc.collection.objects.link(go)
    gm = bpy.data.materials.new('gm'); gm.use_nodes = True; gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.20, 0.17, 0.12, 1); g.materials.append(gm)
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
    W, D = max(wide, x), y + row
    co.rotation_euler = (math.radians(52), 0, math.radians(-14)); cen = Vector((W / 2 - 0.5, D / 2 - 1, 0)); bpy.context.view_layer.update()
    co.location = cen + (co.rotation_euler.to_matrix() @ Vector((0, 0, 1))) * 80; cam.clip_end = 300
    cam.ortho_scale = max(W * 1.12, D * 0.62 * 1.78 + 6)
    s = bpy.data.lights.new('s', 'SUN'); s.energy = 3.6; s.color = (1, .93, .8); s.angle = 0.03; so = bpy.data.objects.new('s', s); so.rotation_euler = (math.radians(42), math.radians(-18), 0); sc.collection.objects.link(so)
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.65, 0.85, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.75
    sc.render.engine = 'BLENDER_EEVEE'; sc.render.resolution_x = 1600; sc.render.resolution_y = 900; sc.render.filepath = path; sc.view_settings.view_transform = 'Standard'
    bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    only = argv[argv.index('--only') + 1].split(',') if '--only' in argv else None
    sheet = argv[argv.index('--sheet') + 1] if '--sheet' in argv else None
    if sheet: os.makedirs(sheet, exist_ok=True)
    for k in kits():
        if only is None or k in only: run(k, sheet)
