# (run by bone_pantry.py) The relief pictures of the Bone Pantry: real models laid out and seen straight on, four plain renders
# each (paint, normal, height, hollows), packed as <name>_c.webp (paint x hollows) and <name>_n.webp (normal x, normal y, height).
import random
OUTD, SPP = A[1], int(A[2]) if len(A) > 2 else 32
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
def mesh(name, s, tris, size, **k):
    bake(name, s, tris, size, 0.5, **k); P, C, T, n = [], [], [], 0
    for _, p, _, c, t in OUT[name]: P.append(p); C.append(c); T.append(t.astype(int) + n); n += len(p)
    P, C, T = np.concatenate(P), np.concatenate(C), np.concatenate(T); me = bpy.data.meshes.new('t_' + name); me.from_pydata(P.tolist(), [], T.tolist()); me.shade_smooth(); a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.concatenate([C, np.ones((len(C), 1), F)], 1).astype(F).ravel()); me.materials.append(MAT); return me
MAT = bpy.data.materials.new('m'); MAT.use_nodes = True; N = MAT.node_tree.nodes; L = MAT.node_tree.links; N.clear()
out, em = N.new('ShaderNodeOutputMaterial'), N.new('ShaderNodeEmission'); L.new(em.outputs[0], out.inputs[0])
vc, oi, mul = N.new('ShaderNodeVertexColor'), N.new('ShaderNodeObjectInfo'), N.new('ShaderNodeVectorMath'); vc.layer_name = 'Col'; mul.operation = 'MULTIPLY'; L.new(vc.outputs[0], mul.inputs[0]); L.new(oi.outputs['Color'], mul.inputs[1])
geo, nm = N.new('ShaderNodeNewGeometry'), N.new('ShaderNodeVectorMath'); nm.operation = 'MULTIPLY_ADD'; nm.inputs[1].default_value = nm.inputs[2].default_value = (0.5, 0.5, 0.5); L.new(geo.outputs['Normal'], nm.inputs[0])
sep, hm = N.new('ShaderNodeSeparateXYZ'), N.new('ShaderNodeMapRange'); L.new(geo.outputs['Position'], sep.inputs[0]); L.new(sep.outputs['Z'], hm.inputs[0])
ao = N.new('ShaderNodeAmbientOcclusion'); ao.samples = 8; ao.inputs['Distance'].default_value = 0.16
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.use_denoising = False; sc.cycles.max_bounces = 0; sc.view_settings.view_transform = 'Raw'; sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_depth = '32'; sc.render.film_transparent = False; sc.render.threads_mode = 'FIXED'; sc.render.threads = 8
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); cam.data.type = 'ORTHO'; sc.camera = cam
PUT = []
def put(me, p, s, e=(0, 0, 0), tint=(1, 1, 1), W=None, H=None):
    s = (s, s, s) if np.isscalar(s) else s
    for dx in ((-W, 0, W) if W else (0,)):
        for dy in ((-H, 0, H) if H else (0,)):
            if W and not (-0.6 < p[0] + dx < W + 0.6): continue
            if H and not (-0.6 < p[1] + dy < H + 0.6): continue
            o = bpy.data.objects.new('o', me); o.location = (p[0] + dx, p[1] + dy, p[2]); o.scale = s; o.rotation_euler = e; o.color = (*tint, 1); sc.collection.objects.link(o); PUT.append(o)
def shoot(name, W, H, px, py, z0, z1, q=92):
    cam.location = (W / 2, H / 2, 6); cam.data.ortho_scale = max(W, H); sc.render.resolution_x, sc.render.resolution_y = px, py; sc.render.resolution_percentage = 100; hm.inputs[1].default_value, hm.inputs[2].default_value = z0, z1; got = {}
    for k, src, n in (('c', mul.outputs[0], 12), ('n', nm.outputs[0], 12), ('h', hm.outputs[0], 6), ('a', ao.outputs['AO'], SPP)):
        L.new(src, em.inputs[0]); sc.cycles.samples = n; f = os.path.join(os.environ.get('TEMP', '.'), 'bp_%s.exr' % k); sc.render.filepath = f; bpy.ops.render.render(write_still=True); im = bpy.data.images.load(f, check_existing=False); im.colorspace_settings.name = 'Non-Color'; a = np.empty(px * py * 4, F); im.pixels.foreach_get(a); got[k] = a.reshape(py, px, 4)[..., :3]; bpy.data.images.remove(im); os.remove(f)
    C = np.clip(got['c'] * (0.22 + 0.78 * got['a'][..., :1] ** 1.3), 0, 1); C = np.where(C < 0.0031308, C * 12.92, 1.055 * np.maximum(C, 1e-6) ** (1 / 2.4) - 0.055); Nn = got['n'].copy(); Nn[..., 2] = got['h'][..., 0]
    sc.render.image_settings.file_format = 'WEBP'; sc.render.image_settings.quality = q
    for k, a in (('c', C), ('n', Nn)):
        im = bpy.data.images.new(name + k, px, py, float_buffer=False); im.colorspace_settings.name = 'Non-Color'; im.pixels.foreach_set(np.concatenate([a, np.ones((py, px, 1), F)], 2).astype(F).ravel()); im.file_format = 'WEBP'; im.save(filepath=os.path.join(OUTD, '%s_%s.webp' % (name, k)), quality=q); print('TILE', name, k, os.path.getsize(os.path.join(OUTD, '%s_%s.webp' % (name, k))), flush=True)
    sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_depth = '32'
    for o in PUT: bpy.data.objects.remove(o)
    PUT.clear()
def slab(name, half, col, q=0.012, h=0.02):
    s = Sdf([-a - 0.05 for a in half], [a + 0.05 for a in half], h); s.add(s.box((0, 0, 0), half, q), col); return mesh(name, s, 400, 0.6)
R = random.Random(41); U = R.uniform
SK, SJ, FE, LB, VE, PE = mesh('s', skull(False, 0.0135, 1.1), 5000, 1.0), mesh('j', skull(True, 0.0135, 1.08), 6000, 1.1), mesh('f', femur(), 1600, 0.5), mesh('l', longbone(), 900, 0.5), mesh('v', vertebra(), 1600, 1.1), mesh('p', pelvis(), 1500, 0.7)
def age(d=0.16): v = U(1 - d, 1 + d * 0.6); w = U(-0.05, 0.05); return (v * (1 + w), v, v * (1 - w * 2.2))
PI = math.pi
if 'wall' not in os.environ.get('BP_SKIP', ''):
    W = H = 4.2; BK = slab('bk', (0.6, 0.6, 0.03), (0.030, 0.022, 0.030)); ST = slab('st', (0.24, 0.20, 0.10), STONE, 0.03); ST2 = slab('st2', (0.36, 0.10, 0.12), STONE2, 0.03); BD = slab('bd', (0.72, 0.045, 0.17), WOOD2, 0.012, 0.018); RL = slab('rl', (0.72, 0.030, 0.012), (0.40, 0.33, 0.20), 0.006, 0.012); TG = slab('tg', (0.085, 0.052, 0.006), (0.86, 0.80, 0.62), 0.004, 0.0065); TR = slab('tr', (0.085, 0.052, 0.006), (0.62, 0.10, 0.09), 0.004, 0.0065)
    for i in range(5):
        for j in range(5): put(BK, (i, j, -0.33), 1.0)
    for i in range(9): v = U(0.8, 1.15); put(ST, (i * W / 9 + 0.1, 0.20, -0.03 + U(-0.02, 0.015)), (0.94, 1.0, 1), (0, 0, U(-0.01, 0.01)), (v, v, v), W)
    for i in range(6): v = U(0.8, 1.15); put(ST2, (i * W / 6 + 0.2, 4.10, 0.0), (0.96, 1.0, 1), (0, 0, 0), (v, v, v), W)
    for i in range(20): put(VE, (i * W / 20, 3.92, -0.02), 0.20, (0, 0, U(-0.1, 0.1)), age(), W)
    # Four shelves, each with one kind of stock, a solid pale edge and a dark gap over what stands on it: it has to read from across a room.
    RL = slab('rl2', (0.72, 0.050, 0.014), (0.60, 0.50, 0.33), 0.008, 0.012)
    def ends(y0, rows, dy=0.17, n=17):            # long bones stacked like bottles, seen end on
        for j in range(rows):
            for i in range(n):
                x, y = (i + 0.5 * (j % 2) + 0.25) * W / n + U(-0.012, 0.012), y0 + (j + 0.5) * dy + U(-0.006, 0.006); z = -0.10 + U(-0.04, 0.03); flip = R.random() < 0.3; k = U(0.90, 1.02); put(FE, (x, y, z - (k * 0.32 if flip else 0)), (k, k * 0.32, k), (PI / 2 if flip else -PI / 2, U(-0.4, 0.4), 0), age(0.24), W)
    def heads(y, n, s, jaw=0.0, z=-0.13):
        for i in range(n): j = R.random() < jaw; k = s * U(0.95, 1.04); put(SJ if j else SK, ((i + 0.5) * W / n + U(-0.012, 0.012), y + (0.05 if j else 0) * s, z + U(-0.02, 0.015)), k, (U(-0.04, 0.12), U(-0.22, 0.22), U(-0.07, 0.07)), age(), W)
    def board(y):
        for i in range(3): put(BD, (i * W / 3 + 0.3, y, -0.06), (0.985, 1, 1), (0, 0, 0), (1, 1, 1), W); put(RL, (i * W / 3 + 0.3, y, 0.118), (0.985, 1, 1), (0, 0, 0), (U(0.88, 1.08),) * 3, W)
    def tin():                                    # half a metre across and high: a label with a face on it
        t = Sdf((-0.6, -0.05, -0.6), (0.6, 1.05, 0.6), 0.022); t.add(t.cyl((0, 0.5, 0), 0.47, 0.5, 0.02), (0.50, 0.48, 0.54)).cut(t.ring((0, 0.09, 0), 0.475, 0.02), 0.01).cut(t.ring((0, 0.91, 0), 0.475, 0.02), 0.01)
        m = (np.abs(t.Y - 0.5) < 0.37) & (np.abs(t.X) < 9); t.c[np.broadcast_to(m, t.n)] = (0.86, 0.78, 0.60); d = np.broadcast_to((t.X ** 2 + (t.Y - 0.5) ** 2 < 0.29 ** 2) & (t.Z > 0), t.n); t.c[d] = (0.10, 0.035, 0.17); f = np.broadcast_to(((t.X ** 2 + (t.Y - 0.55) ** 2 < 0.15 ** 2) | ((np.abs(t.X) < 0.08) & (np.abs(t.Y - 0.38) < 0.06))) & (t.Z > 0), t.n); t.c[f] = (0.90, 0.82, 0.62)
        for x in (-1, 1): e = np.broadcast_to(((t.X - 0.062 * x) ** 2 + (t.Y - 0.54) ** 2 < 0.04 ** 2) & (t.Z > 0), t.n); t.c[e] = (0.10, 0.035, 0.17)
        return t
    def crock():                                  # a jar of teeth under a tied cloth
        t = Sdf((-0.6, -0.05, -0.6), (0.6, 1.22, 0.6), 0.022); t.add(t.cyl((0, 0.45, 0), 0.45, 0.45, 0.10), (0.30, 0.34, 0.33))
        for i in range(120): a, y = R.uniform(-1.7, 1.7), R.uniform(0.08, 0.72); t.add(t.ball((0.42 * math.sin(a), y, 0.42 * math.cos(a)), (0.045, 0.065, 0.05)), (0.90, 0.84, 0.66), 0.006)
        return t.add(t.cyl((0, 0.95, 0), 0.47, 0.10, 0.08), (0.26, 0.11, 0.30), 0.02).cut(t.ring((0, 0.86, 0), 0.50, 0.05), 0.03).add(t.ball((0, 1.04, 0), (0.36, 0.10, 0.36)), (0.30, 0.13, 0.35), 0.05)
    TN, CR = mesh('tin', tin(), 2600, 1.0), mesh('crock', crock(), 5200, 1.0)
    board(0.47); ends(0.52, 4); board(1.30); heads(1.36, 9, 0.55, 0.35); board(2.10)
    x = 0.1; i = 0
    while x < W - 0.1:                            # threes and fours of tins and jars, some on top of each other
        jar = (i // 3) % 2; w = 0.36 if jar else 0.33; k = 0.34 if jar else 0.31
        if R.random() > 0.08: put(CR if jar else TN, (x + w / 2, 2.15, -0.12 + U(-0.02, 0.02)), k, (0, U(-0.5, 0.5), 0), age(0.12) if jar else R.choice([(1, 1, 1), (0.95, 0.72, 0.62), (0.80, 0.72, 1.0)]), W)
        if not jar and R.random() < 0.55: put(TN, (x + w / 2 + U(-0.03, 0.03), 2.15 + 0.31, -0.14), 0.31 * 0.96, (0, U(-0.6, 0.6), 0), R.choice([(1, 1, 1), (1.0, 0.84, 0.55), (0.80, 0.72, 1.0)]), W)
        x += w * 1.03; i += 1
    board(2.86); ends(2.91, 3, 0.165); heads(3.47, 13, 0.41)
    shoot('bone_pantry_wall', W, H, 1024, 1024, -0.30, 0.15)
if 'litter' not in os.environ.get('BP_SKIP', ''):
    W = H = 3.2; BK = slab('bk2', (0.6, 0.6, 0.03), (0.055, 0.042, 0.050))
    for i in range(5):
        for j in range(5): put(BK, (i, j, -0.12), 1.0)
    for lay in range(3):
        for i in range(85): k = U(0.34, 0.62); a = U(0, 2 * PI); put(R.choice([FE, LB, LB]), (U(0, W), U(0, H), -0.05 + lay * 0.03), k, (U(-0.10, 0.10), U(-3, 3), a) if False else (U(-0.12, 0.12), 0, a), age(0.3), W, H)
        for i in range(26): put(VE, (U(0, W), U(0, H), -0.03 + lay * 0.03), U(0.10, 0.19), (U(-3, 3), U(-3, 3), U(-3, 3)), age(0.3), W, H)
        for i in range(5): put(PE, (U(0, W), U(0, H), -0.03 + lay * 0.03), U(0.25, 0.4), (U(-0.5, 0.5), U(-0.5, 0.5), U(-3, 3)), age(0.3), W, H)
    for i in range(30): put(R.choice([SK, SK, SJ]), (U(0, W), U(0, H), -0.02), U(0.24, 0.31), (U(-0.9, 0.9), U(-1.0, 1.0), U(-3, 3)), age(0.22), W, H)
    shoot('bone_pantry_litter', W, H, 768, 768, -0.12, 0.22)
