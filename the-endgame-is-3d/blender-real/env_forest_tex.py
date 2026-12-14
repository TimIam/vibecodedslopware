# The Endgame is 3D, real look: the forest floor's own leaf-card texture (Level 2; docs/SPEC-REAL.md, "Leaf cards").
#
# A 512 x 512 RGBA atlas painted with numpy on env_tex.py's Canvas, four 256 px tiles:
#
#   (0,0) FERN      a fern frond seen from above: the stem up the middle (u = 0.5), base at v = 0, pinnae in pairs
#   (1,0) FERN_B    a broad young frond, triangular (longest pinnae near the base)
#   (0,1) FERN_DRY  last year's frond: brown, pinnae missing
#   (1,1) LITTER    fallen leaves lying flat: oak leaves in ochre, rust and brown, a few needles and a twig
#
# (tile (i, j): i from the left, j from the BOTTOM, as UVs count.) Colours are the leaves' own (sRGB). Seeded: a
# rebuild paints the same picture.
#
#   atlas()                    -> the bpy image (packed), made once per scene
#   tile_uv(name, u, v, flip)  -> atlas UV for a point of a tile (inset from the tile's edge)
#   save_png(path)             -> writes the atlas for a look
#
#   blender --background --factory-startup --python env_forest_tex.py -- <file.png>

import bpy
import math
import os
import random
import sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import env_tex  # noqa: E402  (read-only: its Canvas is the painter)

SIZE = 512
SS = 2
T = SIZE // 2
TILES = {'FERN': (0, 0), 'FERN_B': (1, 0), 'FERN_DRY': (0, 1), 'LITTER': (1, 1)}
INSET = 5.0 / SIZE
NAME = 'forest_atlas'

_img = None


def tile_uv(name, u, v, flip=False):
    i, j = TILES[name]
    if flip:
        u = 1.0 - u
    return (i * 0.5 + INSET + u * (0.5 - 2 * INSET), j * 0.5 + INSET + v * (0.5 - 2 * INSET))


def _tone(rng, base, var=0.1, warm=0.0):
    k = 1 + rng.uniform(-var, var)
    w = rng.uniform(-1, 1) * 0.06 + warm
    return (min(1, base[0] * k * (1 + w * 1.6)), min(1, base[1] * k * (1 + w * 0.4)), min(1, base[2] * k * (1 - w * 1.5)))


def _frond(c, rng, base, tipc, stem, shape='lance', miss=0.0, pairs=14, reach=0.45):
    """A pinnate frond up the middle of the tile. Each pinna is a little stem with its own leaflets, so the frond is
    feathered twice and still nearly closed along the middle (it must survive mip-mapping)."""
    y0, y1 = 0.1, 0.95
    pinnae = []
    for i in range(pairs):
        t = (i + 0.5) / pairs
        y = y0 + (y1 - y0) * t
        if shape == 'lance':
            prof = math.sin(math.pi * min(1.0, t * 0.92 + 0.08) ** 0.62) ** 0.85
        else:   # triangular: widest a little above the base
            prof = (1 - t) ** 0.8 * min(1.0, 0.45 + t * 5)
        for s in (-1, 1):
            if rng.random() < miss:
                continue
            L = reach * prof * rng.uniform(0.86, 1.0)
            if L < 0.03:
                continue
            a = math.pi / 2 - s * (rng.uniform(1.2, 1.36) - 0.5 * t)        # sweeping forward toward the tip
            ex = min(0.97, max(0.03, 0.5 + math.cos(a) * L))
            ey = min(0.97, y + math.sin(a) * L)
            pinnae.append(((0.5, y), (ex, ey), t, L))
    # leaflets first (the lower ones under the upper ones), then the wood
    for p, q, t, L in pinnae:
        a = math.atan2(q[1] - p[1], q[0] - p[0])
        n = max(3, int(L / 0.024))
        for k in range(n):
            tt = (k + 0.5) / n
            x, y = p[0] + (q[0] - p[0]) * tt, p[1] + (q[1] - p[1]) * tt
            ll = (0.03 * (1 - tt) ** 0.6 + 0.009) * (0.8 + 0.4 * min(1.0, L / 0.3))
            for s2 in (-1, 1):
                k2 = 0.45 + 0.55 * t + 0.25 * tt
                col = tuple(base[j] + (tipc[j] - base[j]) * min(1.0, k2) for j in range(3))
                col = _tone(rng, col, 0.12)
                c.leaf(x, y, a + s2 * rng.uniform(1.0, 1.3), ll * rng.uniform(0.85, 1.1), ll * 0.5, col, 'ovate', vein=0.06)
        col = _tone(rng, tipc, 0.08)
        c.leaf(q[0] - math.cos(a) * 0.02, q[1] - math.sin(a) * 0.02, a, 0.04, 0.012, col, 'ovate', vein=0.0)
    for p, q, t, L in pinnae:
        c.stroke(p, q, 0.003, 0.0015, stem)
    # the tip: a last few leaflets fanned
    for i in range(7):
        a = math.pi / 2 + (i - 3) * 0.3
        c.leaf(0.5, y1 - 0.03, a, 0.055, 0.016, _tone(rng, tipc, 0.08), 'ovate', vein=0.1)
    c.stroke((0.5, 0.0), (0.5, y1 - 0.02), 0.0095, 0.003, stem)


def _litter(c, rng):
    cols = [(0.62, 0.44, 0.2), (0.7, 0.52, 0.22), (0.5, 0.33, 0.17), (0.66, 0.36, 0.16), (0.76, 0.6, 0.28), (0.42, 0.3, 0.16),
            (0.5, 0.5, 0.22)]
    pts = []
    tries = 0
    while len(pts) < 15 and tries < 400:
        tries += 1
        x, y = rng.uniform(0.14, 0.86), rng.uniform(0.14, 0.86)
        if all((x - px) ** 2 + (y - py) ** 2 > 0.15 ** 2 for px, py in pts):
            pts.append((x, y))
    # a twig and a scatter of needles under the leaves
    c.stroke((0.2, 0.68), (0.46, 0.8), 0.008, 0.005, (0.3, 0.23, 0.16))
    c.stroke((0.36, 0.755), (0.4, 0.84), 0.005, 0.003, (0.3, 0.23, 0.16))
    for i in range(26):
        x, y = rng.uniform(0.08, 0.92), rng.uniform(0.08, 0.92)
        a = rng.uniform(0, math.tau)
        L = rng.uniform(0.05, 0.08)
        c.stroke((x, y), (x + math.cos(a) * L, y + math.sin(a) * L), 0.0028, 0.0015, (0.5, 0.36, 0.18))
    for i, (x, y) in enumerate(pts):
        a = rng.uniform(0, math.tau)
        L = rng.uniform(0.15, 0.21)
        col = _tone(rng, cols[i % len(cols)], 0.12)
        x0, y0 = x - math.cos(a) * L * 0.5, y - math.sin(a) * L * 0.5
        c.shade(x, y - 0.012, L * 0.6, 0.6)
        if i % 4 == 3:
            c.leaf(x0, y0, a, L * 0.9, L * 0.2, col, 'ovate', vein=0.14, curl=rng.uniform(-0.3, 0.3))
        else:
            c.leaf(x0, y0, a, L, L * rng.uniform(0.27, 0.33), col, 'oak', lobes=rng.uniform(2.6, 3.4), phase=rng.uniform(0, 6),
                   vein=0.14, curl=rng.uniform(-0.25, 0.25))


def _pixels():
    n = T * SS
    out = np.zeros((SIZE, SIZE, 4), np.float32)
    for name, (i, j) in TILES.items():
        rng = random.Random({'FERN': 51, 'FERN_B': 63, 'FERN_DRY': 77, 'LITTER': 89}[name])
        c = env_tex.Canvas(n)
        if name == 'FERN':
            _frond(c, rng, (0.25, 0.44, 0.15), (0.45, 0.66, 0.24), (0.33, 0.42, 0.18))
        elif name == 'FERN_B':
            _frond(c, rng, (0.27, 0.47, 0.17), (0.5, 0.7, 0.27), (0.35, 0.44, 0.19), shape='tri', pairs=12, reach=0.46)
        elif name == 'FERN_DRY':
            _frond(c, rng, (0.45, 0.31, 0.15), (0.66, 0.5, 0.25), (0.36, 0.26, 0.15), miss=0.2, pairs=13)
        else:
            _litter(c, rng)
        m = 3 * SS
        c.a[:m, :] = 0
        c.a[-m:, :] = 0
        c.a[:, :m] = 0
        c.a[:, -m:] = 0
        pm = (c.rgb * c.a[..., None]).reshape(T, SS, T, SS, 3).mean(axis=(1, 3))
        a = c.a.reshape(T, SS, T, SS).mean(axis=(1, 3))
        mean = pm.reshape(-1, 3).sum(axis=0) / max(1e-6, a.sum())
        rgb = np.where(a[..., None] > 1e-3, pm / np.maximum(a[..., None], 1e-3), mean[None, None, :])
        a = np.clip((a - 0.12) / 0.6, 0, 1)
        out[j * T:(j + 1) * T, i * T:(i + 1) * T, :3] = np.clip(rgb, 0, 1)
        out[j * T:(j + 1) * T, i * T:(i + 1) * T, 3] = a
    return out


def _write(px, path):
    gen = bpy.data.images.new(NAME + '_gen', SIZE, SIZE, alpha=True)
    gen.alpha_mode = 'STRAIGHT'
    gen.pixels.foreach_set(px.ravel())
    gen.filepath_raw = path
    gen.file_format = 'PNG'
    gen.save()
    bpy.data.images.remove(gen)


def atlas():
    global _img
    try:
        if _img is not None and _img.name in bpy.data.images:
            return _img
    except ReferenceError:
        _img = None
    tmp = os.path.join(bpy.app.tempdir, NAME + '.png')
    _write(_pixels(), tmp)
    img = bpy.data.images.load(tmp)
    img.name = NAME
    img.alpha_mode = 'STRAIGHT'
    img.pack()
    _img = img
    return img


def save_png(path):
    _write(_pixels(), path)
    return path


if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    print('WROTE', save_png(a[0] if a else NAME + '.png'))
