# What is held in the ice of the Freezer Aisle: the game's own people and beasts, posed, thinned and written out as a small
# JS module (js/dungeons/freezer_aisle-held.js), with flat shadows of them for the things frozen deep in the walls.
#   blender -b --python tools/art/dungeons/freezer_held.py [-- preview_dir]
import bpy, sys, os, base64, math
import numpy as np
from mathutils import Vector, Matrix, Quaternion
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..')); GLB = os.path.join(ROOT, 'assets', 'blockout')
PREV = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else None
V = lambda x, y, z: Vector((x, -z, y))        # the game's axes (y up, +z the way it faces) to Blender's

def load(name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(GLB, name + '.glb'))
    for o in list(bpy.data.objects):
        if o.name.startswith('Icosphere'): bpy.data.objects.remove(o)
    arm = next((o for o in bpy.data.objects if o.type == 'ARMATURE'), None); mesh = [o for o in bpy.data.objects if o.type == 'MESH']
    if arm:
        if arm.animation_data: arm.animation_data_clear()
        for b in arm.pose.bones: b.matrix_basis = Matrix()
    bpy.context.view_layer.update(); return arm, mesh

def turn(arm, bone, axis, deg):               # turn a bone (and all it carries) about a game axis through its joint
    b = arm.pose.bones[bone]; m = arm.matrix_world @ b.matrix; q = Matrix.Rotation(math.radians(deg), 4, V(*axis).normalized()); t = Matrix.Translation(m.translation)
    b.matrix = arm.matrix_world.inverted() @ (t @ q @ t.inverted() @ m); bpy.context.view_layer.update()

def aim(arm, bone, to, child=None):           # point a bone's far end (its child's joint) along a game direction
    b = arm.pose.bones[bone]; a = arm.matrix_world @ b.head; e = arm.matrix_world @ (arm.pose.bones[child].head if child else b.tail)
    q = (e - a).normalized().rotation_difference(V(*to).normalized()).to_matrix().to_4x4(); m = arm.matrix_world @ b.matrix; t = Matrix.Translation(m.translation)
    b.matrix = arm.matrix_world.inverted() @ (t @ q @ t.inverted() @ m); bpy.context.view_layer.update()

def bake(meshes, tris, fix=None):             # posed, joined, thinned: points in game axes, colours, triangles
    dg = bpy.context.evaluated_depsgraph_get(); obs = []
    for o in meshes:
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); me.transform(o.matrix_world); n = bpy.data.objects.new('held', me); bpy.context.scene.collection.objects.link(n); obs.append(n)
        cols = me.color_attributes.get('Color'); glow = {i for i, m in enumerate(me.materials) if m and (m.name.startswith('glow') or m.name.startswith('lamp'))}
        if cols and glow:
            for p in me.polygons:
                if p.material_index in glow:
                    for l in p.loop_indices: cols.data[l if cols.domain == 'CORNER' else me.loops[l].vertex_index].color = (1, 1, 1, 1)
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    if len(obs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=0.0015); bpy.ops.mesh.quads_convert_to_tris(); bpy.ops.object.mode_set(mode='OBJECT')
    n = len(o.data.polygons)
    if n > tris:
        m = o.modifiers.new('thin', 'DECIMATE'); m.ratio = tris / n; m.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='thin')
    me = o.data; me.calc_loop_triangles(); P = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3); P = np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1)
    T = np.empty(len(me.loop_triangles) * 3, int); me.loop_triangles.foreach_get('vertices', T); L = np.empty(len(T), int); me.loop_triangles.foreach_get('loops', L)
    C = np.zeros((len(P), 3)); k = np.zeros(len(P)); a = me.color_attributes.get('Color') or me.color_attributes[0]; col = np.empty(len(a.data) * 4); a.data.foreach_get('color', col); col = col.reshape(-1, 4)[:, :3]
    cc = col[L] if a.domain == 'CORNER' else col[T]; np.add.at(C, T, cc); np.add.at(k, T, 1); C /= np.maximum(k, 1)[:, None]
    for q in list(bpy.data.objects):
        if q is not o: q.hide_render = True
    return P, np.clip(C, 0, 1), T.reshape(-1, 3), o

def shadow(P, T, look, scale, N=128, mid=(0, 0.95)):       # its shape seen along `look` (an angle about the up axis), N x N bits
    c, s = math.cos(look), math.sin(look); X = (P[:, 0] * c + P[:, 2] * s - mid[0]) / scale * N + N / 2; Y = N / 2 - (P[:, 1] - mid[1]) / scale * N; M = np.zeros((N, N), np.uint8); gx, gy = np.meshgrid(np.arange(N) + 0.5, np.arange(N) + 0.5)
    for a, b, d in T:
        x0, x1 = int(max(0, min(X[a], X[b], X[d]))), int(min(N - 1, max(X[a], X[b], X[d]))); y0, y1 = int(max(0, min(Y[a], Y[b], Y[d]))), int(min(N - 1, max(Y[a], Y[b], Y[d])))
        if x1 < x0 or y1 < y0: continue
        g = np.s_[y0:y1 + 1, x0:x1 + 1]; px, py = gx[g], gy[g]; e = lambda i, j: (X[j] - X[i]) * (py - Y[i]) - (Y[j] - Y[i]) * (px - X[i]); u, v, w = e(a, b), e(b, d), e(d, a); M[g] |= (((u >= -.7) & (v >= -.7) & (w >= -.7)) | ((u <= .7) & (v <= .7) & (w <= .7))).astype(np.uint8)
    return base64.b64encode(np.packbits(M).tobytes()).decode()

def show(o, name, size=2.6, ang=0.35):
    if not PREV: return
    sc = bpy.context.scene; cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); cam.data.type = 'ORTHO'; cam.data.ortho_scale = size * 1.15; cam.location = V(math.sin(ang) * 8, size * 0.5 + 0.6, math.cos(ang) * 8); cam.rotation_euler = (V(0, size * 0.45, 0) - cam.location).to_track_quat('-Z', 'Y').to_euler(); sc.camera = cam
    sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.color_type = 'VERTEX'; sc.display.shading.light = 'STUDIO'; sc.display.shading.show_cavity = True; sc.render.resolution_x = sc.render.resolution_y = 420; sc.render.filepath = os.path.join(PREV, name + '.png'); sc.view_settings.view_transform = 'Standard'; bpy.ops.render.render(write_still=True)

out, sh = {}, {}
def keep(name, P, C, T):
    q = np.round(P * 1000).astype('<i2'); c = np.round(C ** (1 / 2.2) * 255).astype(np.uint8); out[name] = (len(P), len(T), base64.b64encode(q.tobytes()).decode(), base64.b64encode(c.tobytes()).decode(), base64.b64encode(T.astype('<u2').tobytes()).decode())

# ---- it went for whoever shut the door
arm, ms = load('mon_yeti')
turn(arm, 'body', (1, 0, 0), 24); turn(arm, 'chest', (0, 1, 0), -20); turn(arm, 'head', (1, 0, 0), -30); turn(arm, 'head', (0, 1, 0), 16); turn(arm, 'jaw', (1, 0, 0), 26)
aim(arm, 'armR', (-0.25, 0.42, 1), 'foreR'); aim(arm, 'foreR', (0.12, 0.3, 1)); aim(arm, 'armL', (0.95, 0.75, -0.1), 'foreL'); aim(arm, 'foreL', (0.15, 1, 0.45))
aim(arm, 'legL', (0.25, -0.75, 0.7), 'shinL'); aim(arm, 'shinL', (0.05, -1, -0.05), 'footL'); aim(arm, 'legR', (-0.3, -1, -0.45), 'shinR'); aim(arm, 'shinR', (-0.05, -0.8, -0.7), 'footR')
P, C, T, o = bake(ms, 5200); P[:, 1] -= P[:, 1].min(); show(o, 'yeti'); keep('yeti', P, C, T); sh['yeti'] = shadow(P, T, 1.1, 3.3, mid=(float((P[:, 0] * math.cos(1.1) + P[:, 2] * math.sin(1.1)).mean()), 1.25))

def panic(a):       # both palms on the glass, leaning back from what is coming
    turn(a, 'spine', (1, 0, 0), -12); turn(a, 'head', (0, 1, 0), 38); turn(a, 'head', (1, 0, 0), -10)
    aim(a, 'upperarm_L', (0.75, 0.25, 0.55), 'forearm_L'); aim(a, 'forearm_L', (0.1, 0.9, 0.5), 'hand_L'); aim(a, 'hand_L', (0, 1, 0.1)); aim(a, 'upperarm_R', (-0.7, 0.5, 0.6), 'forearm_R'); aim(a, 'forearm_R', (0.0, 0.8, 0.6), 'hand_R'); aim(a, 'hand_R', (0, 1, 0.1))
    aim(a, 'thigh_L', (0.28, -1, 0.35), 'shin_L'); aim(a, 'shin_L', (0.1, -1, -0.25), 'foot_L'); aim(a, 'thigh_R', (-0.22, -1, -0.2), 'shin_R'); aim(a, 'shin_R', (-0.08, -1, -0.35), 'foot_R')
def flee(a):        # nearly made it: running, one arm out, looking back
    turn(a, 'hips', (0, 1, 0), -38); turn(a, 'spine', (1, 0, 0.5), 20); turn(a, 'head', (0, 1, 0), 60)
    aim(a, 'upperarm_L', (0.55, -0.35, 0.8), 'forearm_L'); aim(a, 'forearm_L', (0.25, 0.25, 1), 'hand_L'); aim(a, 'upperarm_R', (-0.7, -0.35, -0.5), 'forearm_R'); aim(a, 'forearm_R', (-0.25, 0.7, 0.35), 'hand_R')
    aim(a, 'thigh_L', (-0.25, -0.55, 0.85), 'shin_L'); aim(a, 'shin_L', (0.1, -1, -0.35), 'foot_L'); aim(a, 'thigh_R', (0.1, -0.9, -0.55), 'shin_R'); aim(a, 'shin_R', (0.35, -0.35, -0.9), 'foot_R')
def push(a):        # still pushing the cart
    turn(a, 'spine', (1, 0, 0), 16)
    for s, L in ((1, 'L'), (-1, 'R')): aim(a, 'upperarm_' + L, (s * 0.25, -0.7, 0.75), 'forearm_' + L); aim(a, 'forearm_' + L, (0, 0.1, 1), 'hand_' + L)
    aim(a, 'thigh_L', (0.1, -0.85, 0.5), 'shin_L'); aim(a, 'shin_L', (0, -1, -0.1), 'foot_L'); aim(a, 'thigh_R', (-0.1, -1, -0.4), 'shin_R'); aim(a, 'shin_R', (0, -0.8, -0.6), 'foot_R')
def middle(P, ang): X = P[:, 0] * math.cos(ang) + P[:, 2] * math.sin(ang); return float((X.min() + X.max()) / 2)
for name, who, pose, ang in (('panic', 'customer_villager', panic, 0.0), ('flee', 'customer_villager__mosskin', flee, 1.0)):
    arm, ms = load(who); pose(arm); P, C, T, o = bake(ms, 3000); P[:, 1] -= P[:, 1].min(); show(o, name, 2.0); keep(name, P, C, T); sh[name] = shadow(P, T, ang, 2.4, mid=(middle(P, ang), 0.95))
arm, ms = load('customer_villager'); push(arm); P, C, T, o = bake(ms, 3000); P[:, 1] -= P[:, 1].min(); show(o, 'push', 2.0, 1.4)
_, ms = load('fix_cart'); P2, C2, T2, _ = bake(ms, 9999); P2[:, 1] -= P2[:, 1].min(); d = P2[:, 0].copy(); print('cart', P2.min(0), P2.max(0)); keep('cart', P2, C2, T2)
Pc = P2.copy(); Pc[:, 2] += P[:, 2].max() - Pc[:, 2].min() - 0.12; Pa = np.concatenate([P, Pc]); Ta = np.concatenate([T, T2 + len(P)]); sh['push'] = shadow(Pa, Ta, math.pi / 2, 2.5, mid=(middle(Pa, math.pi / 2), 0.98))
a = 0.2; R = P2.copy(); R[:, 2], R[:, 1] = P2[:, 2] * math.cos(a) - P2[:, 1] * math.sin(a), P2[:, 2] * math.sin(a) + P2[:, 1] * math.cos(a); sh['cart'] = shadow(R, T2, math.pi / 2 - 0.12, 2.4, mid=(middle(R, math.pi / 2 - 0.12), float((R[:, 1].min() + R[:, 1].max()) / 2)))
arm, ms = load('mon_wolf'); P, C, T, o = bake(ms, 6000); show(o, 'wolf', 1.8, 1.4); sh['wolf'] = shadow(P, T, math.pi / 2, 2.7, mid=(middle(P, math.pi / 2), 0.6))

js = ['// Made by tools/art/dungeons/freezer_held.py from the game\'s own models: do not edit. Shapes for what is frozen in the Freezer Aisle.',
      '// name: [points, triangles, xyz in mm (int16), colour (sRGB bytes), triangles (uint16)], all base64. SHADOWS: 128 x 128 bits.', 'export const HELD = {']
js += [f"  {k}: [{v[0]}, {v[1]}, '{v[2]}', '{v[3]}', '{v[4]}']," for k, v in out.items()] + ['};', 'export const SHADOWS = {'] + [f"  {k}: '{v}'," for k, v in sh.items()] + ['};', '']
f = os.path.join(ROOT, 'js', 'dungeons', 'freezer_aisle-held.js'); open(f, 'w', newline='\n').write('\n'.join(js)); print('wrote', f, os.path.getsize(f), {k: v[:2] for k, v in out.items()})
