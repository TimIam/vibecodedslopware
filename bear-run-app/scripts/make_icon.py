"""The app's launcher icon and splash screens: the game's own bear, rendered in Blender from
../bear-run/assets/bear.glb, on snow under a mountain sky. Writes straight into android/app/src/main/res.
Run with Blender's Python (pip install bpy pillow):  python scripts/make_icon.py"""
import os, sys, math
APP = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
sys.path.insert(0, os.path.join(APP, '..', 'bear-run', 'blender'))
from common import *          # the game's Blender helpers (and OUT, its assets folder)
from PIL import Image, ImageDraw, ImageFilter

RES = os.path.join(APP, 'android', 'app', 'src', 'main', 'res')


def render_bear(path, size=1024):
    s = reset(96)
    bpy.ops.import_scene.gltf(filepath=os.path.join(OUT, 'bear.glb'))
    w = bpy.data.worlds.new('w'); s.world = w
    bg = next(n for n in w.node_tree.nodes if n.bl_idname == 'ShaderNodeBackground')
    bg.inputs['Color'].default_value = (0.7, 0.82, 1.0, 1); bg.inputs['Strength'].default_value = 0.9
    sun = link(bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))); sun.data.energy = 3.2; sun.data.angle = math.radians(4)
    sun.rotation_euler = Euler((math.radians(52), 0, math.radians(-38)))
    cam = link(bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))); cam.data.lens = 90; s.camera = cam
    target = Vector((0.0, -1.95, 1.42))                      # the head: the bear faces -Y and stands 2 m at the hump
    cam.location = target + Vector((1.9, -4.4, 0.25))
    cam.rotation_euler = (target - cam.location).to_track_quat('-Z', 'Y').to_euler()
    s.render.resolution_x = s.render.resolution_y = size
    s.render.film_transparent = True
    try:
        s.cycles.use_denoising = True; s.cycles.denoiser = 'OPENIMAGEDENOISE'
    except Exception:
        s.cycles.samples = 256
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)


def backdrop(w, h):
    """Sky falling to a snowfield, with a far ridge."""
    im = Image.new('RGB', (w, h)); px = im.load()
    top, mid, low = (58, 120, 196), (150, 196, 236), (226, 238, 248)
    for y in range(h):
        t = y / max(1, h - 1)
        a, b, k = (top, mid, t / 0.62) if t < 0.62 else (mid, low, (t - 0.62) / 0.38)
        c = tuple(int(a[i] + (b[i] - a[i]) * k) for i in range(3))
        for x in range(w): px[x, y] = c
    d = ImageDraw.Draw(im, 'RGBA')
    ridge = [(0, h)] + [(x, int(h * (0.6 - 0.11 * abs(math.sin(x / w * 7.3 + 0.6)) - 0.05 * math.sin(x / w * 23)))) for x in range(0, w + 8, 8)] + [(w, h)]
    d.polygon(ridge, fill=(196, 216, 238, 255))
    d.ellipse((-w * 0.4, h * 0.7, w * 1.4, h * 1.7), fill=(244, 248, 252, 255))    # the near snow
    return im.filter(ImageFilter.GaussianBlur(max(1, w // 400)))


def main():
    tmp = os.path.join(TMP, 'icon_bear.png')
    render_bear(tmp)
    bear = Image.open(tmp).convert('RGBA')
    box = bear.getbbox(); bear = bear.crop(box)
    side = max(bear.size); sq = Image.new('RGBA', (side, side), (0, 0, 0, 0)); sq.paste(bear, ((side - bear.width) // 2, (side - bear.height) // 2)); bear = sq

    def icon(size, shape):
        im = backdrop(size * 4, size * 4).convert('RGBA')
        b = bear.resize((int(size * 4 * 1.14),) * 2, Image.LANCZOS); im.alpha_composite(b, (int(size * 4 * 0.02), int(size * 4 * 0.03)))   # big enough that the edge of the render falls outside the icon
        mask = Image.new('L', (size * 4, size * 4), 0); d = ImageDraw.Draw(mask)
        if shape == 'round': d.ellipse((0, 0, size * 4 - 1, size * 4 - 1), fill=255)
        else: d.rounded_rectangle((0, 0, size * 4 - 1, size * 4 - 1), radius=size * 4 * 0.18, fill=255)
        im.putalpha(mask)
        return im.resize((size, size), Image.LANCZOS)

    for dpi, px in (('mdpi', 48), ('hdpi', 72), ('xhdpi', 96), ('xxhdpi', 144), ('xxxhdpi', 192)):
        d = os.path.join(RES, 'mipmap-' + dpi)
        icon(px, 'square').save(os.path.join(d, 'ic_launcher.png')); icon(px, 'round').save(os.path.join(d, 'ic_launcher_round.png'))
        # Adaptive icon: the launcher crops both layers to its own shape, so the bear's head keeps to the middle.
        full = px * 108 // 48
        fg = Image.new('RGBA', (full, full), (0, 0, 0, 0)); b = bear.resize((int(full * 0.78),) * 2, Image.LANCZOS); fg.alpha_composite(b, (int(full * 0.17), int(full * 0.14)))
        fg.save(os.path.join(d, 'ic_launcher_foreground.png'))
        backdrop(full, full).save(os.path.join(d, 'ic_launcher_background.png'))
    import glob
    for f in glob.glob(os.path.join(RES, 'drawable*', 'splash.png')):
        w, h = Image.open(f).size
        im = backdrop(w, h).convert('RGBA'); n = int(min(w, h) * 0.42)
        b = bear.resize((n, n), Image.LANCZOS); im.alpha_composite(b, ((w - n) // 2, (h - n) // 2))
        im.convert('RGB').save(f)
    icon(512, 'square').save(os.path.join(APP, 'icon-512.png'))
    print('[icon] wrote launcher icons, adaptive layers and splash screens into', RES)

main()
