"""Spruce trees. Blender models a few needle-covered, snow-laden boughs in full detail, renders them
from above into one texture atlas, and then builds the game trees out of bent cards that carry those
renders: a few hundred triangles each, so a phone can draw a forest of them."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from PIL import Image

S = 512  # one bough sprite


def bough_mesh(seed, snow):
    rng = np.random.default_rng(seed)
    twigs = []  # (x0, y0, z0, x1, y1, z1, order)
    twigs.append((0, 0.0, 0, 0, 0.99, -0.02, 0))
    for t in np.arange(0.05, 0.965, 0.034):
        for side in (-1, 1):
            L = (0.47 * (1 - t) ** 0.75 + 0.04) * rng.uniform(0.82, 1.08)
            a = math.radians(rng.uniform(46, 60))
            dx, dy = side * math.sin(a), math.cos(a)
            L = min(L, 0.47 / abs(dx), (0.985 - t) / dy)
            bx, by, bz = 0.0, t + rng.uniform(-0.01, 0.01), -0.02 * t
            tx, ty, tz = bx + dx * L, by + dy * L, bz - 0.05 * L
            twigs.append((bx, by, bz, tx, ty, tz, 1))
            for u in np.arange(0.22, 0.97, 0.2):
                for s2 in (-1, 1):
                    l2 = (L * 0.36 * (1 - u) + 0.02) * rng.uniform(0.8, 1.15)
                    b = a * side + s2 * math.radians(rng.uniform(38, 52))
                    px, py, pz = bx + dx * L * u, by + dy * L * u, bz - 0.05 * L * u
                    qx, qy = px + math.sin(b) * l2, py + math.cos(b) * l2
                    if abs(qx) > 0.49 or qy > 0.995 or qy < 0.005:
                        continue
                    twigs.append((px, py, pz, qx, qy, pz - 0.02, 2))
    V, F, C = [], [], []
    def quad(p, d, n, w0, w1, c0, c1):  # a needle or twig: from p along d, width along n
        i = len(V)
        V.extend([p - n * w0, p + n * w0, p + d + n * w1, p + d - n * w1])
        F.append((i, i + 1, i + 2, i + 3)); C.extend([c0, c0, c1, c1])
    up = np.array([0, 0, 1.0])
    for (x0, y0, z0, x1, y1, z1, order) in twigs:
        p0, p1 = np.array([x0, y0, z0]), np.array([x1, y1, z1])
        d = p1 - p0; L = np.linalg.norm(d); d /= L
        n = np.cross(up, d); n /= np.linalg.norm(n)
        w = (0.008, 0.0045, 0.0025)[order]
        quad(p0 + up * 0.001, d * L, n, w, w * 0.5, np.array([0.11, 0.07, 0.04]), np.array([0.14, 0.1, 0.05]))
        step = 0.0052
        for k in range(int(L / step)):
            f = (k + rng.random()) * step / L
            p = p0 + d * L * f
            fresh = 0.35 + 0.65 * f if order else f  # lighter toward the growing ends
            for side in (-1, 1, 0):
                ang = math.radians(rng.uniform(48, 72)) * side
                nd = d * math.cos(ang) + n * math.sin(ang)
                nd = nd + up * (rng.uniform(-0.15, 0.3) + (0.5 if side == 0 else 0))
                nd /= np.linalg.norm(nd)
                ln = rng.uniform(0.026, 0.04)
                nn = np.cross(up, nd); nn /= (np.linalg.norm(nn) + 1e-6)
                g = rng.uniform(0.75, 1.2)
                base = np.array([0.012, 0.04, 0.022]) * g
                tip = np.array([0.02 + 0.035 * fresh, 0.07 + 0.07 * fresh, 0.032 + 0.016 * fresh]) * g
                quad(p + up * rng.uniform(0, 0.006), nd * ln, nn, 0.0028, 0.0011, base, tip)
    me = bpy.data.meshes.new('bough')
    me.from_pydata([tuple(v) for v in V], [], F)
    col = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    col.data.foreach_set('color', np.concatenate([np.array(C), np.ones((len(C), 1))], axis=1).astype(np.float32).reshape(-1))
    o = link(bpy.data.objects.new('bough', me))
    m, nt, bsdf = new_mat('needles')
    ca = node(nt, 'ShaderNodeVertexColor'); ca.layer_name = 'Col'
    nt.links.new(ca.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.55
    me.materials.append(m)
    objs = [o]
    if snow > 0:
        mb = bpy.data.metaballs.new('snow'); mb.resolution = 0.011; mb.threshold = 0.6
        so = link(bpy.data.objects.new('snow', mb))
        for (x0, y0, z0, x1, y1, z1, order) in twigs:
            if order == 2:
                continue
            p0, p1 = np.array([x0, y0, z0]), np.array([x1, y1, z1])
            L = np.linalg.norm(p1 - p0)
            reach = snow * (0.97 if order == 0 else rng.uniform(0.55, 0.9))
            n = max(2, int(L * reach / 0.022))
            for k in range(n):
                f = k / n * reach
                e = mb.elements.new()
                r = (0.05 if order == 0 else 0.036) * (1 - 0.55 * f) * rng.uniform(0.8, 1.25) * (0.7 + 0.3 * snow)
                e.radius = r
                p = p0 + (p1 - p0) * f
                e.co = (p[0] + rng.uniform(-0.006, 0.006), p[1], p[2] + 0.012 + r * 0.25)
        bpy.context.view_layer.update()
        select([so]); bpy.ops.object.convert(target='MESH')
        so = bpy.context.object; shade(so)
        ms, nts, bs = new_mat('snow')
        bs.inputs['Base Color'].default_value = (0.8, 0.84, 0.9, 1); bs.inputs['Roughness'].default_value = 0.75
        nz = node(nts, 'ShaderNodeTexNoise', Scale=90.0); bump = node(nts, 'ShaderNodeBump', Strength=0.25)
        nts.links.new(nz.outputs[0], bump.inputs['Height']); nts.links.new(bump.outputs['Normal'], bs.inputs['Normal'])
        so.data.materials.append(ms)
        so.scale.z = 0.55  # snow sits flattened on the bough
        objs.append(so)
    return objs


def render_top(path, objs, res=(S, S), frame=(-0.5, 0.5, 0.0, 1.0), sun=0.9):
    s = bpy.context.scene
    w = bpy.data.worlds.new('w'); s.world = w
    bg = next(n for n in w.node_tree.nodes if n.bl_idname == 'ShaderNodeBackground')
    bg.inputs['Color'].default_value = (0.86, 0.92, 1.0, 1); bg.inputs['Strength'].default_value = 0.72
    lamp = link(bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')))
    lamp.data.energy = sun; lamp.data.angle = math.radians(12)
    lamp.rotation_euler = Euler((math.radians(-42), math.radians(20), 0))
    cam = link(bpy.data.objects.new('cam', bpy.data.cameras.new('cam')))
    cam.data.type = 'ORTHO'; x0, x1, y0, y1 = frame
    cam.data.ortho_scale = max(x1 - x0, y1 - y0)
    cam.location = ((x0 + x1) / 2, (y0 + y1) / 2, 3); s.camera = cam
    s.render.resolution_x, s.render.resolution_y = res
    s.render.film_transparent = True
    s.cycles.samples = 48
    s.cycles.pixel_filter_type = 'BLACKMAN_HARRIS'; s.cycles.filter_width = 1.2
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)
    for o in objs + [lamp, cam]:
        bpy.data.objects.remove(o, do_unlink=True)


def bleed(im, passes=24, boost=1.35):
    """Push colour out under the transparent pixels so filtering never drags in black, and firm up alpha."""
    a = np.asarray(im.convert('RGBA'), dtype=np.float32) / 255
    rgb, al = a[..., :3].copy(), a[..., 3].copy()
    un = al > 0.02
    rgb[un] /= np.maximum(al[un], 0.05)[:, None] ** 0  # PNG from Blender is straight alpha already
    known = al > 0.35
    for _ in range(passes):
        acc = np.zeros_like(rgb); cnt = np.zeros(al.shape, np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            k = np.roll(known, (dy, dx), (0, 1)); c = np.roll(rgb, (dy, dx), (0, 1))
            acc += c * k[..., None]; cnt += k
        new = (~known) & (cnt > 0)
        rgb[new] = acc[new] / cnt[new][:, None]
        known |= new
    rgb[~known] = rgb[known].mean(0) if known.any() else 0
    al = np.clip(al * boost, 0, 1)
    out = np.concatenate([np.clip(rgb, 0, 1), al[..., None]], -1)
    return Image.fromarray((out * 255 + 0.5).astype(np.uint8), 'RGBA')


def bark_plane():
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0.5, 0))
    o = bpy.context.object; o.scale = (0.5, 1, 1)
    m, nt, bsdf = new_mat('bark')
    tc = node(nt, 'ShaderNodeTexCoord'); mp = node(nt, 'ShaderNodeMapping'); mp.inputs['Scale'].default_value = (7, 1.6, 1)
    nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    vor = node(nt, 'ShaderNodeTexVoronoi', Scale=3.2); vor.feature = 'DISTANCE_TO_EDGE'
    nz = node(nt, 'ShaderNodeTexNoise', Scale=5.0); nz.inputs['Detail'].default_value = 8
    nt.links.new(mp.outputs['Vector'], vor.inputs['Vector']); nt.links.new(mp.outputs['Vector'], nz.inputs['Vector'])
    ramp = node(nt, 'ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.0; ramp.color_ramp.elements[0].color = (0.025, 0.018, 0.013, 1)
    ramp.color_ramp.elements[1].position = 0.22; ramp.color_ramp.elements[1].color = (0.2, 0.15, 0.115, 1)
    mix = node(nt, 'ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'; mix.inputs['Factor'].default_value = 0.6
    nt.links.new(vor.outputs['Distance'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], mix.inputs['A']); nt.links.new(nz.outputs['Color'], mix.inputs['B'])
    nt.links.new(mix.outputs['Result'], bsdf.inputs['Base Color'])
    bump = node(nt, 'ShaderNodeBump', Strength=1.0, Distance=0.05)
    nt.links.new(vor.outputs['Distance'], bump.inputs['Height']); nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    bsdf.inputs['Roughness'].default_value = 0.9
    o.data.materials.append(m)
    return [o]


def make_atlas():
    reset()
    parts = {}
    for key, seed, snow in (('A', 11, 1.0), ('B', 23, 0.8), ('C', 37, 0.0)):
        p = os.path.join(TMP, f'bough_{key}.png')
        render_top(p, bough_mesh(seed, snow))
        parts[key] = bleed(Image.open(p))
    p = os.path.join(TMP, 'bark.png')
    render_top(p, bark_plane(), res=(S // 2, S), frame=(-0.25, 0.25, 0, 1), sun=2.2)
    bark = Image.open(p).convert('RGBA'); bark.putalpha(255)
    # A dense needle patch (the dark inside of the tree) and a patch of plain snow.
    g = np.asarray(parts['C'], np.float32) / 255
    fill = np.array([0.02, 0.04, 0.03]) * (1 - g[..., 3:]) + g[..., :3] * g[..., 3:] * 0.45
    fill = Image.fromarray((np.clip(fill, 0, 1) * 255).astype(np.uint8)).crop((128, 100, 384, 356)).convert('RGBA')
    rng = np.random.default_rng(5)
    sn = np.clip(np.array([0.9, 0.93, 0.97]) + rng.normal(0, 0.012, (S // 2, S // 2, 1)), 0, 1)
    snowp = Image.fromarray((sn * 255).astype(np.uint8)).convert('RGBA')
    atlas = Image.new('RGBA', (S * 2, S * 2), (20, 40, 28, 0))
    atlas.paste(parts['A'], (0, 0)); atlas.paste(parts['B'], (S, 0)); atlas.paste(parts['C'], (0, S))
    atlas.paste(bark, (S, S)); atlas.paste(fill, (S + S // 2, S)); atlas.paste(snowp, (S + S // 2, S + S // 2))
    path = os.path.join(TMP, 'tree_atlas.png'); atlas.save(path)
    return path

# UV rectangles (u0, v0, u1, v1), v up, matching make_atlas.
R = {'A': (0, .5, .5, 1), 'B': (.5, .5, 1, 1), 'C': (0, 0, .5, .5), 'bark': (.5, 0, .75, .5), 'fill': (.75, .25, 1, .5), 'snow': (.75, 0, 1, .25)}
def uvr(key, u, v, inset=0.004):
    u0, v0, u1, v1 = R[key]
    return (u0 + inset + (u1 - u0 - 2 * inset) * u, v0 + inset + (v1 - v0 - 2 * inset) * v)


def tree(name, seed, H=6.0, Rmax=1.75, whorls=13, per=6, segs=3, lean=0.0, core=0.34):
    rng = np.random.default_rng(seed)
    V, F, UV, N = [], [], [], []
    def add(verts, normals, faces, uvs):
        # Wind every face so its real normal agrees with the soft normals it is given: a double-sided
        # material flips the normal of a back face, which would leave a bough lit from underneath.
        i = len(V); V.extend(verts); N.extend(normals)
        for f, uv in zip(faces, uvs):
            a, b, c = (np.asarray(verts[k], float) for k in f[:3])
            if np.dot(np.cross(b - a, c - a), sum(np.asarray(normals[k], float) for k in f)) < 0:
                f, uv = f[::-1], uv[::-1]
            F.append(tuple(i + k for k in f)); UV.extend(uv)
    up = np.array([0, 0, 1.0])
    # Trunk: a tapered 7-gon.
    k = 7; rings = [(0, 0.24), (0.5, 0.19), (H * 0.55, 0.1), (H - 0.25, 0.02)]
    tv, tn = [], []
    for z, r in rings:
        for j in range(k + 1):
            a = j / k * math.tau
            tv.append(np.array([math.cos(a) * r, math.sin(a) * r, z])); tn.append(np.array([math.cos(a), math.sin(a), 0.15]))
    tf, tu = [], []
    for ri in range(len(rings) - 1):
        for j in range(k):
            a, b, c, d = ri * (k + 1) + j, ri * (k + 1) + j + 1, (ri + 1) * (k + 1) + j + 1, (ri + 1) * (k + 1) + j
            tf.append((a, b, c, d))
            v0, v1 = rings[ri][0] / H * 2.2 % 1, rings[ri + 1][0] / H * 2.2
            v1 = v0 + (rings[ri + 1][0] - rings[ri][0]) / H * 2.2
            tu.append([uvr('bark', j / k, min(v0, 1)), uvr('bark', (j + 1) / k, min(v0, 1)), uvr('bark', (j + 1) / k, min(v1, 1)), uvr('bark', j / k, min(v1, 1))])
    add(tv, tn, tf, tu)
    # Snow drift round the foot.
    dv, dn, df, du = [np.array([0, 0, 0.3])], [up], [], []
    for j in range(8):
        a = j / 8 * math.tau; r = 1.15 * rng.uniform(0.85, 1.1)
        dv.append(np.array([math.cos(a) * r, math.sin(a) * r, -0.06])); dn.append(np.array([math.cos(a) * 0.4, math.sin(a) * 0.4, 0.9]))
    for j in range(8):
        df.append((0, 1 + j, 1 + (j + 1) % 8)); du.append([uvr('snow', .5, .5), uvr('snow', .1, .1), uvr('snow', .9, .1)])
    add(dv, dn, df, du)
    # Dark core so you never see straight through the tree.
    z0 = 1.25; cv, cn, cf, cu = [np.array([0, 0, H - 0.5])], [up], [], []
    for j in range(6):
        a = j / 6 * math.tau; r = Rmax * core
        cv.append(np.array([math.cos(a) * r, math.sin(a) * r, z0])); cn.append(np.array([math.cos(a), math.sin(a), 0.5]))
    for j in range(6):
        cf.append((0, 1 + j, 1 + (j + 1) % 6)); cu.append([uvr('fill', .5, .95), uvr('fill', .05, .05), uvr('fill', .95, .05)])
    add(cv, cn, cf, cu)
    # Boughs, whorl by whorl.
    zs = np.linspace(1.05, H - 0.55, whorls)
    for wi, z in enumerate(zs):
        f = (H - z) / (H - 1.05)            # 1 at the bottom whorl, 0 at the top
        rad = Rmax * (0.2 + 0.8 * f ** 0.9)
        n = max(min(6, per), int(round(per * (0.7 + 0.6 * f))))
        a0 = rng.uniform(0, math.tau)
        for j in range(n):
            a = a0 + j / n * math.tau + rng.uniform(-0.2, 0.2)
            L = rad * rng.uniform(0.86, 1.12); W = max(0.5, L * rng.uniform(0.7, 0.85))
            droop = (0.2 + 0.36 * f) * rng.uniform(0.8, 1.2)   # heavy lower boughs hang more
            rise = 0.22 - 0.1 * f
            key = 'C' if (f > 0.55 and j % 3 == 0) else ('A' if rng.random() < 0.5 else 'B')
            out = np.array([math.cos(a), math.sin(a), 0.0]); side = np.array([-math.sin(a), math.cos(a), 0.0])
            base = np.array([0, 0, z + rng.uniform(-0.08, 0.08)]) + out * 0.03
            bv, bn, bf, bu = [], [], [], []
            for si in range(segs + 1):
                s = si / segs
                c = base + out * (L * s) + up * (L * (rise * s - droop * s * s))
                w = W * 0.5
                sag = 0.2 * W * (0.4 + 0.6 * s)   # roof-shaped across: the edges hang below the midrib
                nrm = out * (0.5 + 0.3 * s) + up * 0.75
                for u, sx in ((0, -1), (0.5, 0), (1, 1)):
                    bv.append(c + side * (w * sx) - up * (sag * abs(sx)))
                    bn.append(nrm + side * (0.35 * sx))
            for si in range(segs):
                for h in range(2):
                    a_, b_, c_, d_ = si * 3 + h, si * 3 + h + 1, (si + 1) * 3 + h + 1, (si + 1) * 3 + h
                    bf.append((a_, b_, c_, d_))
                    bu.append([uvr(key, h / 2, si / segs), uvr(key, (h + 1) / 2, si / segs), uvr(key, (h + 1) / 2, (si + 1) / segs), uvr(key, h / 2, (si + 1) / segs)])
            add(bv, bn, bf, bu)
    # Leader: three small boughs standing up round the tip.
    for j in range(3):
        a = j / 3 * math.tau + 0.4; out = np.array([math.cos(a), math.sin(a), 0.0]); side = np.array([-math.sin(a), math.cos(a), 0.0])
        b0 = np.array([0, 0, H - 0.8]); L = 0.95; W = 0.42
        bv = [b0 - side * W / 2 + out * 0.05, b0 + side * W / 2 + out * 0.05, b0 + side * W / 2 + up * L + out * 0.12, b0 - side * W / 2 + up * L + out * 0.12]
        add(bv, [out + up * 0.6] * 4, [(0, 1, 2, 3)], [[uvr('C', 0, 0), uvr('C', 1, 0), uvr('C', 1, 1), uvr('C', 0, 1)]])
    V = np.array(V)
    if lean:
        V[:, 0] += lean * (V[:, 2] / H) ** 2
    o = mesh_obj(name, V, F, UV)
    N = np.array(N); N /= np.linalg.norm(N, axis=1)[:, None]
    o.data.normals_split_custom_set_from_vertices([tuple(n) for n in N])
    return o


def main():
    atlas_path = make_atlas()
    reset()
    img = bpy.data.images.load(atlas_path)
    m, nt, bsdf = new_mat('tree')
    t = node(nt, 'ShaderNodeTexImage'); t.image = img
    nt.links.new(t.outputs['Color'], bsdf.inputs['Base Color']); nt.links.new(t.outputs['Alpha'], bsdf.inputs['Alpha'])
    bsdf.inputs['Roughness'].default_value = 0.78
    m.use_backface_culling = False
    trees = [tree('tree_a', 1, whorls=15), tree('tree_b', 2, H=6.6, Rmax=1.5, whorls=16, lean=0.15),
             tree('tree_lod', 3, whorls=7, per=5, segs=2, core=0.5)]
    for o in trees:
        o.data.materials.append(m)
    export_glb('trees', trees, quality=88)
    if '--preview' in sys.argv:
        trees[1].location.x = 4; trees[2].location.x = -4
        preview(os.path.join(TMP, 'pv_trees.png'), look_at=(0, 0, 2.8), dist=17, az=20, el=22, res=(1100, 760))

main()
