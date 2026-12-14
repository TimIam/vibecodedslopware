"""The backdrop and the snow surface.
sky.jpg     a panorama band (all the way round, LAT[0] to LAT[1] degrees above the horizon): physical
            sky and a ring of snowy mountains under the game's sun. The game's sky shader knows the band.
env.jpg     a tiny whole-sky version of the same picture, which the game blurs into its light probe.
snow_n.png  a small tileable normal map of wind-packed snow for the piste."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from PIL import Image

LAT = (-14.0, 38.0)
SUN = Vector((-28, -18, 55)).normalized()   # the game's sun offset (-28, 55, 18), in Blender axes


def vnoise(x, y, seed=0):
    """Value noise on arrays, smooth-interpolated."""
    xi, yi = np.floor(x).astype(np.int64), np.floor(y).astype(np.int64)
    xf, yf = x - xi, y - yi
    def h(a, b):
        n = (a * 374761393 + b * 668265263 + seed * 1442695041) & 0xFFFFFFFF
        n = (n ^ (n >> 13)) * 1274126177 & 0xFFFFFFFF
        return ((n ^ (n >> 16)) & 0xFFFF) / 65535.0
    u, v = xf * xf * (3 - 2 * xf), yf * yf * (3 - 2 * yf)
    return (h(xi, yi) * (1 - u) + h(xi + 1, yi) * u) * (1 - v) + (h(xi, yi + 1) * (1 - u) + h(xi + 1, yi + 1) * u) * v


def ridged(x, y, octaves=6, seed=0):
    out = np.zeros_like(x); amp, f, norm = 1.0, 1.0, 0.0
    for o in range(octaves):
        n = 1 - np.abs(vnoise(x * f, y * f, seed + o) * 2 - 1)
        out += n * n * amp; norm += amp; amp *= 0.5; f *= 2.03
    return out / norm


def mountains():
    na, nr = 900, 110
    ang = np.linspace(0, math.tau, na, endpoint=False)
    rad = np.linspace(1800, 9000, nr)
    A, Rr = np.meshgrid(ang, rad)
    X, Y = np.sin(A) * Rr, np.cos(A) * Rr
    r = ridged(X / 2600 + 7.3, Y / 2600 - 2.1, 7, 3)
    env = smoothstep(1800, 3800, Rr) * (0.55 + 0.45 * smoothstep(9000, 5000, Rr))
    big = vnoise(X / 5200 + 3.0, Y / 5200 + 9.0, 11)
    # Looking downhill (+Y here) the range opens into a valley; behind you it stands taller.
    valley = 0.55 + 0.45 * smoothstep(0.9, -0.3, np.cos(A))
    Z = -420 + (r ** 1.25 * 3000 * (0.5 + 0.7 * big)) * env * valley
    V = np.stack([X, Y, Z], -1).reshape(-1, 3)
    F = []
    for j in range(nr - 1):
        for i in range(na):
            a, b = j * na + i, j * na + (i + 1) % na
            F.append((a, b, b + na, a + na))
    o = mesh_obj('mountains', V, F)
    m, nt, bsdf = new_mat('mountain')
    geo = node(nt, 'ShaderNodeNewGeometry')
    sep = node(nt, 'ShaderNodeSeparateXYZ'); nt.links.new(geo.outputs['Normal'], sep.inputs[0])
    pos = node(nt, 'ShaderNodeSeparateXYZ'); nt.links.new(geo.outputs['Position'], pos.inputs[0])
    nf, _ = noise(nt, geo.outputs['Position'], 0.004, 6, 0.65)
    nf2, _ = noise(nt, geo.outputs['Position'], 0.03, 4, 0.6)
    steep = fmath(nt, 'ADD', sep.outputs['Z'], fmath(nt, 'MULTIPLY', fmath(nt, 'SUBTRACT', nf2, 0.5), 0.25))
    rock = ramp(nt, nf, [(0.3, (0.07, 0.075, 0.09)), (0.7, (0.16, 0.15, 0.15))])
    snow = (0.82, 0.86, 0.93)
    col = cmix(nt, ramp(nt, steep, [(0.62, 0), (0.76, 1)]), rock, snow)
    # Forest on the lower slopes, thinning out toward the treeline.
    line = fmath(nt, 'ADD', pos.outputs['Z'], fmath(nt, 'MULTIPLY', fmath(nt, 'SUBTRACT', nf, 0.5), 500))
    col = cmix(nt, fmath(nt, 'MULTIPLY', ramp(nt, fmath(nt, 'MULTIPLY', fmath(nt, 'ADD', line, 420), 1 / 700), [(0.25, 1), (0.85, 0)]), ramp(nt, nf2, [(0.3, 0.35), (0.62, 1)])), col, (0.035, 0.06, 0.055))
    nt.links.new(col, bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.85
    o.data.materials.append(m)
    return o


def sky_world(strength=1.0):
    s = bpy.context.scene
    w = bpy.data.worlds.new('sky'); s.world = w; nt = w.node_tree
    bg = next(n for n in nt.nodes if n.bl_idname == 'ShaderNodeBackground')
    sky = nt.nodes.new('ShaderNodeTexSky')
    sky.sky_type = 'MULTIPLE_SCATTERING'
    sky.sun_elevation = math.asin(SUN.z); sky.sun_rotation = math.atan2(SUN.x, SUN.y)
    for k, v in (('sun_disc', False), ('altitude', 2200.0), ('air_density', 1.0), ('aerosol_density', 1.2), ('ozone_density', 1.0)):
        if hasattr(sky, k): setattr(sky, k, v)
    nt.links.new(sky.outputs[0], bg.inputs['Color'])
    bg.inputs['Strength'].default_value = strength
    return sky


def panorama(path, env_path, w=4096):
    s = reset(96)
    sky_world(0.22)
    mountains()
    sun = link(bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')))
    sun.data.energy = 3.4; sun.data.angle = math.radians(1)
    sun.rotation_euler = SUN.to_track_quat('Z', 'Y').to_euler()
    # Aerial haze: a thin scattering volume between here and the range.
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 600)); vol = bpy.context.object; vol.scale = (20000, 20000, 3200)
    m = bpy.data.materials.new('haze'); nt = m.node_tree
    for n in [n for n in nt.nodes if n.bl_idname != 'ShaderNodeOutputMaterial']: nt.nodes.remove(n)
    out = next(n for n in nt.nodes if n.bl_idname == 'ShaderNodeOutputMaterial')
    vs = nt.nodes.new('ShaderNodeVolumeScatter'); vs.inputs['Color'].default_value = (0.75, 0.85, 1.0, 1); vs.inputs['Density'].default_value = 0.00007
    nt.links.new(vs.outputs[0], out.inputs['Volume'])
    vol.data.materials.append(m)
    cam = link(bpy.data.objects.new('cam', bpy.data.cameras.new('cam')))
    cam.data.type = 'PANO'; cam.data.panorama_type = 'EQUIRECTANGULAR'
    cam.data.latitude_min, cam.data.latitude_max = math.radians(LAT[0]), math.radians(LAT[1])
    cam.location = (0, 0, 0); cam.rotation_euler = (math.radians(90), 0, 0)
    cam.data.clip_end = 50000
    s.camera = cam
    hgt = int(round(w * (LAT[1] - LAT[0]) / 360 / 8)) * 8
    s.render.resolution_x, s.render.resolution_y = w, hgt
    s.render.film_transparent = False
    s.view_settings.view_transform = 'Standard'; s.view_settings.exposure = 0.0
    s.cycles.volume_bounces = 1; s.cycles.max_bounces = 4
    try:  # a clean sky matters more than anything else in this picture
        s.cycles.use_denoising = True; s.cycles.denoiser = 'OPENIMAGEDENOISE'
    except Exception as e:
        print('[sky] no denoiser:', e); s.cycles.use_denoising = False; s.cycles.samples = 256
    tmp = os.path.join(TMP, 'sky.png'); s.render.filepath = tmp
    bpy.ops.render.render(write_still=True)
    im = Image.open(tmp).convert('RGB')
    im.save(path, quality=88, optimize=True, progressive=True)
    # The light probe: the band dropped into a small whole-sky picture, plain sky above it and sunlit snow below.
    a = np.asarray(im, np.float32) / 255
    ew, eh = 256, 128; env = np.zeros((eh, ew, 3), np.float32)
    small = np.asarray(im.resize((ew, max(2, int(eh * (LAT[1] - LAT[0]) / 180))), Image.LANCZOS), np.float32) / 255
    top = int(eh * (90 - LAT[1]) / 180)
    env[:top] = small[0].mean(0); env[top:top + small.shape[0]] = small
    hor = int(eh * 0.5)
    env[hor:] = env[hor:] * 0 + np.array([0.86, 0.9, 0.96])
    Image.fromarray((np.clip(env, 0, 1) * 255).astype(np.uint8)).save(env_path, quality=85)
    row = int(a.shape[0] * (LAT[1] - 1.0) / (LAT[1] - LAT[0]))
    hz = a[row - 4:row + 4].reshape(-1, 3).mean(0)
    print('[sky] haze colour just above the horizon #%02x%02x%02x' % tuple(int(c * 255) for c in hz), a.shape, os.path.getsize(path) // 1024, 'KB')


def snow_normal(path, size=256):
    s = reset(16)
    bpy.ops.mesh.primitive_plane_add(size=2)
    o = bpy.context.object
    m, nt, bsdf = new_mat('snow')
    v = coords(nt, 'Object')
    # Wind crust: long soft ripples, finer grain on top, a few pocks.
    vr = coords(nt, 'Object', scale=(1.0, 3.2, 1.0), rot=(0, 0, 0.5))
    ripple = noise(nt, vr, 5.0, 3, 0.5, 0.4)[0]
    grain = noise(nt, v, 38.0, 4, 0.7)[0]
    pock = voronoi(nt, v, 14.0)
    h = fmath(nt, 'ADD', fmath(nt, 'MULTIPLY', ripple, 1.0), fmath(nt, 'ADD', fmath(nt, 'MULTIPLY', grain, 0.22), fmath(nt, 'MULTIPLY', ramp(nt, pock, [(0.0, 0), (0.25, 1)]), 0.12)))
    bump(nt, bsdf, h, 0.55, 0.05)
    o.data.materials.append(m)
    select([o]); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.uv.reset(); bpy.ops.object.mode_set(mode='OBJECT')
    img = bake_set([o], size * 2, 'snow', want=('normal',), samples=8, margin=0, spread=False)['normal']
    a = pixels(img)[..., :3]
    # Make it tile: cross-fade the image with itself shifted by half, weighted toward each copy's centre.
    n = a.shape[0]; t = np.abs(np.linspace(-1, 1, n, endpoint=False))
    wx = smoothstep(0.15, 0.85, t)[None, :, None]; wy = smoothstep(0.15, 0.85, t)[:, None, None]
    b = np.roll(a, (n // 2, n // 2), (0, 1))
    w1 = (1 - wx) * (1 - wy); w2 = wx * wy; w3 = (1 - wx) * wy; w4 = wx * (1 - wy)
    c = np.roll(a, n // 2, 0); d = np.roll(a, n // 2, 1)
    out = (a * w1 + b * w2 + c * w3 + d * w4) / (w1 + w2 + w3 + w4)
    v3 = out * 2 - 1; v3 /= np.linalg.norm(v3, axis=-1, keepdims=True); out = v3 * 0.5 + 0.5
    im = Image.fromarray((np.clip(out[::-1], 0, 1) * 255 + 0.5).astype(np.uint8)).resize((size, size), Image.LANCZOS)
    im.save(path, optimize=True)
    print('[snow] normal map', os.path.getsize(path) // 1024, 'KB', 'spread', float(out[..., 0].std()))


if 'snow' in sys.argv or len([a for a in sys.argv if a in ('sky', 'snow')]) == 0:
    snow_normal(os.path.join(OUT, 'snow_n.png'))
if 'sky' in sys.argv or len([a for a in sys.argv if a in ('sky', 'snow')]) == 0:
    panorama(os.path.join(OUT, 'sky.jpg'), os.path.join(OUT, 'env.jpg'))
