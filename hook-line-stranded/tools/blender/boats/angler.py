# The flagship's figurehead: a carved anglerfish with a lantern lure. Faces -Y (game +Z), mount at the origin.
import bpy, math, os, random
from mathutils import Vector, Matrix
random.seed(4)
bpy.ops.wm.read_factory_settings(use_empty=True)
def mat(n, c):
    m = bpy.data.materials.new(n); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*c, 1); return m
M = {n: mat(n, c) for n, c in dict(teal=(.05, .22, .22), gold=(.8, .55, .15), cream=(.85, .8, .65), black=(.02, .02, .02), brass=(.75, .55, .2), glow=(1, .7, .3), wood=(.5, .3, .15), red=(.6, .1, .07)).items()}
def ball(loc, s, seg=48, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2, location=loc, rotation=rot); o = bpy.context.object; o.scale = s; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); return o
def tube(pts, rad, res=10, name='wood'):
    cu = bpy.data.curves.new('c', 'CURVE'); cu.dimensions = '3D'; sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for i, p in enumerate(pts): sp.points[i].co = (*p, 1); sp.points[i].radius = rad(i / (len(pts) - 1)) if callable(rad) else rad
    cu.bevel_depth = 1; cu.bevel_resolution = res // 3; cu.use_fill_caps = True; o = bpy.data.objects.new('t', cu); bpy.context.collection.objects.link(o); bpy.context.view_layer.objects.active = o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.object.convert(target='MESH'); return bpy.context.object
def boolean(a, b, op):
    m = a.modifiers.new('b', 'BOOLEAN'); m.object = b; m.operation = op; m.solver = 'EXACT'; bpy.context.view_layer.objects.active = a; bpy.ops.object.modifier_apply(modifier='b'); bpy.data.objects.remove(b)
def bez(ps, n=24):
    out = []
    for i in range(n + 1):
        t = i / n; q = [Vector(p) for p in ps]
        while len(q) > 1: q = [q[j].lerp(q[j + 1], t) for j in range(len(q) - 1)]
        out.append(q[0])
    return out
# --- body: masses fused by a voxel remesh
body = ball((0, -.44, .12), (.35, .42, .37)); parts = [ball((0, -.62, .30), (.27, .30, .24)), ball((0, -.70, -.16), (.31, .34, .17), rot=(.28, 0, 0)), ball((0, -.12, .05), (.22, .34, .25)), ball((.19, -.70, .36), (.12, .13, .11)), ball((-.19, -.70, .36), (.12, .13, .11)), ball((0, .06, -.06), (.13, .30, .17))]
for p in parts: boolean(body, p, 'UNION')
gape = ball((0, -1.02, .03), (.275, .44, .165), rot=(-.10, 0, 0)); boolean(body, gape, 'DIFFERENCE')
def remesh(o, v, sm=2):
    bpy.context.view_layer.objects.active = o; m = o.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = v; bpy.ops.object.modifier_apply(modifier='r')
    m = o.modifiers.new('s', 'SMOOTH'); m.factor = .5; m.iterations = sm; bpy.ops.object.modifier_apply(modifier='s')
remesh(body, .011, 5)
# --- carving: overlapping scales behind the head, wrinkles round the mouth, chisel marks everywhere
me = body.data
for v in me.vertices:
    p = v.co; n = v.normal; inside = p.y < -.62 and abs(p.z - .03) < .15 and n.y > -.2 and abs(p.x) < .26
    a = math.atan2(p.x, p.z - .08); row = (-p.y - .02) / .072; off = (math.floor(row) % 2) * .5; u = (a * 3.4 / 1.0 + off) % 1 - .5; f = row % 1
    edge = math.sqrt((u * 1.25) ** 2 + (1 - f) ** 2 * 0 + max(0, f - .35) ** 2 * 1.6)
    w = min(1, max(0, (p.y + .60) / .10)) * min(1, max(0, (.16 - p.y) / .1)); s = (1 - f) * .017 - (.012 if abs(u) > .46 or f > .93 else 0)
    d = w * s
    if not inside: d += (1 - w) * .004 * math.sin(p.y * 95 + math.sin(p.x * 22) * 1.5) * (1 if p.y < -.58 else .3)
    v.co = p + n * d
dec = body.modifiers.new('d', 'DECIMATE'); dec.ratio = min(1, 9500 / max(1, len(me.polygons) * 2)); bpy.context.view_layer.objects.active = body; bpy.ops.object.modifier_apply(modifier='d'); body.data.materials.clear()
for n in ('teal', 'red', 'cream'): body.data.materials.append(M[n])
for f in body.data.polygons:
    c = f.center; f.use_smooth = True
    f.material_index = 1 if (c.y < -.60 and (abs(c.x) / .285) ** 2 + ((c.z - .03) / .175) ** 2 < 1.0 and f.normal.y < .95 and (f.normal.z * (c.z - .03) < .03)) else 2 if (c.z < -.17 and f.normal.z < -.45) else 0
objs = [body]
def add(o, n, smooth=True):
    o.data.materials.clear(); o.data.materials.append(M[n]); [setattr(p, 'use_smooth', smooth) for p in o.data.polygons]; objs.append(o); return o
# --- lips: gilded rope moulding
mz = lambda t: (.285 * math.cos(t), .03 + .178 * math.sin(t)); 
def lipy(x, z):
    lo = body.matrix_world; return None
from mathutils.bvhtree import BVHTree
bvh = BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get())
def front(x, z, d=-1.6):
    h = bvh.ray_cast(Vector((x, d, z)), Vector((0, 1, 0))); return h[0].y if h[0] else -.7
ring = []
for i in range(41):
    t = i / 40 * 2 * math.pi; x, z = mz(t); ring.append((x, min(front(x * 1.07, .03 + (z - .03) * 1.10), front(x * 1.13, .03 + (z - .03) * 1.16)) + .004, z))
for _ in range(3): ring = [tuple((Vector(ring[(i - 1) % 40]) + Vector(ring[i % 40]) * 2 + Vector(ring[(i + 1) % 40])) / 4) for i in range(41)]
add(tube(ring, .021, 9), 'gold')
# --- teeth, uneven, longer in front
for i in range(26):
    t = (i + .5) / 26 * 2 * math.pi
    if abs(math.cos(t)) > .97: continue
    x, z = mz(t); k = ring[int(t / (2 * math.pi) * 40)]; up = math.sin(t) > 0; L = (.075 + .055 * abs(math.sin(t))) * (.75 + random.random() * .5)
    a = Vector((k[0] * .965, k[1] + .008, .03 + (k[2] - .03) * .95)); b = a + Vector((-k[0] * .10, .012 + .03 * random.random(), -L if up else L)); mid = a.lerp(b, .5) + Vector((0, -.012, 0))
    add(tube(bez([a, mid, b], 5), lambda q: .016 * (1 - q) + .0012, 6), 'cream')
# --- eyes under heavy gilded brows
for s in (1, -1):
    e = Vector((s * .235, -.775, .375)); add(ball(e, (.068, .062, .068), 24), 'brass'); dr = Vector((s * .42, -1, .05)).normalized(); add(ball(e + dr * .040, (.036, .036, .040), 16), 'black'); add(ball(e + dr * .068 + Vector((-.010, 0, .014)), (.009, .009, .009), 8), 'cream')
    add(tube(bez([(s * .10, -.80, .435), (s * .20, -.90, .50), (s * .32, -.80, .46), (s * .355, -.66, .36)], 14), lambda q: .012 + .024 * math.sin(math.pi * min(1, q * 1.05)), 9), 'gold')
# --- fins: fans of tapering carved rays with a web between
def fan(root, dirs, lens, thick, th=.016):
    n = len(dirs); vs = []; fs = []; R = 7
    for i, (d, l) in enumerate(zip(dirs, lens)):
        d = Vector(d).normalized()
        for j in range(R + 1):
            q = j / R; p = Vector(root[i]) + d * l * q + Vector((0, .10 * q * q * l, 0)); ridge = thick * (1 - q * .6) * (1 if i % 2 == 0 else -.35); vs.append((p, ridge))
    import bmesh
    bm = bmesh.new(); nrm = (Vector(dirs[0]).cross(Vector(dirs[-1]))).normalized(); A = [[bm.verts.new(vs[i * (R + 1) + j][0] + nrm * (vs[i * (R + 1) + j][1] + th / 2)) for j in range(R + 1)] for i in range(n)]; B = [[bm.verts.new(vs[i * (R + 1) + j][0] - nrm * (vs[i * (R + 1) + j][1] + th / 2)) for j in range(R + 1)] for i in range(n)]
    for i in range(n - 1):
        for j in range(R): bm.faces.new((A[i][j], A[i][j + 1], A[i + 1][j + 1], A[i + 1][j])); bm.faces.new((B[i][j], B[i + 1][j], B[i + 1][j + 1], B[i][j + 1]))
        bm.faces.new((A[i][R], B[i][R], B[i + 1][R], A[i + 1][R]))
    for j in range(R): bm.faces.new((A[0][j], B[0][j], B[0][j + 1], A[0][j + 1])); bm.faces.new((A[-1][j], A[-1][j + 1], B[-1][j + 1], B[-1][j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); m = bpy.data.meshes.new('f'); bm.to_mesh(m); o = bpy.data.objects.new('f', m); bpy.context.collection.objects.link(o); return o
for s in (1, -1):
    n = 11; dirs = []; roots = []; ls = []
    for i in range(n):
        q = i / (n - 1); a = math.radians(62 - q * 105); dirs.append((s * .62, .75 * math.cos(a) + .1, math.sin(a))); roots.append((s * .29, -.34 + .05 * abs(q - .5), .16 - q * .17)); ls.append((.30 + .13 * math.sin(math.pi * (q * .8 + .1))) * (1 if i % 2 == 0 else .88))
    add(fan(roots, dirs, ls, .011), 'gold', False)
n = 13; add(fan([(0, -.52 + i * .052, .46 - .012 * (i - 3) ** 2 * .35) for i in range(n)], [(0, .35 + i * .055, 1) for i in range(n)], [(.10 + .20 * math.sin(math.pi * (i + 1.5) / (n + 1))) * (1 if i % 2 == 0 else .80) for i in range(n)], .010), 'gold', False)
# --- volute mount under the body
sp = [(0, .30 - .0 * i, -.02) for i in range(1)] ; pts = bez([(0, .34, -.10), (0, -.05, -.16), (0, -.30, -.34), (0, -.62, -.44)], 18); cx, cz = -.60, -.33
pts += [(0, cx + math.sin(-a) * r - 0, cz - math.cos(a) * r) for a, r in [(i / 26 * 4.4 * math.pi, .115 * (1 - i / 26 * .80)) for i in range(2, 27)]]
v = tube(pts, lambda q: .070 * (1 - q * .62), 12); add(v, 'gold')
for s in (1, -1): add(ball((s * .045, -.60, -.33), (.022, .030, .030), 14), 'red')
# --- the lure: iron-bound stalk, lantern cage, glowing bulb
st = bez([(0, -.60, .52), (0, -.60, 1.02), (0, -1.02, 1.14), (0, -1.12, .84)], 22); add(tube(st, lambda q: .030 * (1 - q * .62), 9), 'teal')
for q in (3, 8, 13, 18): add(ball(st[q], (.036 - q * .0009,) * 3, 14), 'gold')
c = Vector((0, -1.115, .74)); add(ball(c, (.050, .050, .062), 18), 'glow'); add(tube([c + Vector((0, 0, .115)), c + Vector((0, 0, .060))], lambda q: .014 + .040 * q, 10), 'brass'); add(ball(c - Vector((0, 0, .075)), (.030, .030, .018), 12), 'brass')
for i in range(6):
    a = i / 6 * 2 * math.pi; d = Vector((math.cos(a), math.sin(a), 0)); add(tube(bez([c + Vector((0, 0, .065)) + d * .035, c + d * .115, c - Vector((0, 0, .070)) + d * .012], 8), .0055, 5), 'brass')
bpy.ops.object.select_all(action='DESELECT')
for o in objs: o.select_set(True)
bpy.context.view_layer.objects.active = body; bpy.ops.object.join(); body.name = 'angler'
print('TRIS', sum(len(p.vertices) - 2 for p in body.data.polygons))
here = os.path.dirname(os.path.abspath(__file__)); bpy.ops.export_scene.gltf(filepath=os.path.join(here, 'angler.glb'), export_format='GLB', export_texcoords=False, export_animations=False)
