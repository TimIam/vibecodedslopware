# The Endgame is 3D, real look: the one leaf-card texture (docs/SPEC-REAL.md, "Leaf cards").
#
# A 512 x 512 RGBA atlas painted with numpy, four 256 px tiles:
#
#   (0,0) OAK_A   a twig of lobed oak leaves, fanned         (1,0) OAK_B   a rounder, denser clump of oak leaves
#   (0,1) PINE    a conifer bough seen from above: a stem,   (1,1) BUSH    small pointed shrub leaves on twigs
#                 side twigs, needles. The stem runs up the
#                 middle (u = 0.5), base at v = 0
#
# (tile (i, j): i from the left, j from the BOTTOM, as UVs count.) Colours are the leaves' own (sRGB): the card
# materials' base colour is near white and only tunes them. Everything is seeded: a rebuild paints the same picture.
#
#   atlas()                    -> the bpy image (packed), made once
#   tile_uv(name, u, v, flip)  -> atlas UV for a point of a tile (inset from the tile's edge, so mips do not bleed)
#   save_png(path)             -> writes the atlas for a look

import bpy
import math
import random
import numpy as np

SIZE = 512
SS = 2                      # supersampling
T = SIZE // 2               # a tile, px
TILES = {'OAK_A': (0, 0), 'OAK_B': (1, 0), 'PINE': (0, 1), 'BUSH': (1, 1)}
INSET = 5.0 / SIZE          # UV inset from a tile's border

_img = None


def tile_uv(name, u, v, flip=False):
    i, j = TILES[name]
    if flip:
        u = 1.0 - u
    return (i * 0.5 + INSET + u * (0.5 - 2 * INSET), j * 0.5 + INSET + v * (0.5 - 2 * INSET))


class Canvas:
    """One tile, drawn supersampled. Coordinates are 0..1 across the tile, y up."""

    def __init__(self, n):
        self.n = n
        self.rgb = np.zeros((n, n, 3), np.float32)
        self.a = np.zeros((n, n), np.float32)

    def _box(self, x0, y0, x1, y1):
        n = self.n
        i0, i1 = max(0, int(math.floor(x0 * n)) - 2), min(n, int(math.ceil(x1 * n)) + 2)
        j0, j1 = max(0, int(math.floor(y0 * n)) - 2), min(n, int(math.ceil(y1 * n)) + 2)
        if i1 <= i0 or j1 <= j0:
            return None
        xs = (np.arange(i0, i1, dtype=np.float32) + 0.5) / n
        ys = (np.arange(j0, j1, dtype=np.float32) + 0.5) / n
        X, Y = np.meshgrid(xs, ys)
        return (slice(j0, j1), slice(i0, i1)), X, Y

    def _put(self, sl, cov, col):
        """Composite colour col (H, W, 3) with coverage cov over what is there."""
        a0 = self.a[sl]
        c3 = cov[..., None]
        self.rgb[sl] = self.rgb[sl] * (1 - c3) + col * c3
        self.a[sl] = a0 + cov * (1 - a0)

    def shade(self, x, y, r, k):
        """Darkens what is already drawn in a soft disc (a leaf's shadow on the leaves under it)."""
        b = self._box(x - r, y - r, x + r, y + r)
        if not b:
            return
        sl, X, Y = b
        d = np.sqrt((X - x) ** 2 + (Y - y) ** 2) / r
        f = 1 - (1 - k) * np.clip(1 - d, 0, 1) ** 1.2
        self.rgb[sl] *= f[..., None]

    def stroke(self, p0, p1, w0, w1, col):
        """A tapered line (a twig)."""
        x0, y0 = p0
        x1, y1 = p1
        wm = max(w0, w1)
        b = self._box(min(x0, x1) - wm, min(y0, y1) - wm, max(x0, x1) + wm, max(y0, y1) + wm)
        if not b:
            return
        sl, X, Y = b
        dx, dy = x1 - x0, y1 - y0
        L2 = dx * dx + dy * dy or 1e-9
        t = np.clip(((X - x0) * dx + (Y - y0) * dy) / L2, 0, 1)
        d = np.sqrt((X - x0 - dx * t) ** 2 + (Y - y0 - dy * t) ** 2)
        w = w0 + (w1 - w0) * t
        px = 1.0 / self.n
        cov = np.clip((w - d) / px + 0.5, 0, 1)
        side = ((X - x0) * -dy + (Y - y0) * dx) / math.sqrt(L2)
        lit = 0.85 + 0.3 * np.clip(side / np.maximum(w, 1e-6), -1, 1) * 0.5
        self._put(sl, cov, np.asarray(col, np.float32)[None, None, :] * lit[..., None])

    def leaf(self, x, y, ang, length, width, col, kind='oak', lobes=3.0, phase=0.0, vein=0.2, curl=0.0):
        """A leaf from its stalk end (x, y) pointing along ang. kind: oak (lobed), ovate (pointed), needle."""
        ca, sa = math.cos(ang), math.sin(ang)
        ex, ey = x + ca * length, y + sa * length
        r = width + 0.004
        b = self._box(min(x, ex) - r, min(y, ey) - r, max(x, ex) + r, max(y, ey) + r)
        if not b:
            return
        sl, X, Y = b
        u = ((X - x) * ca + (Y - y) * sa) / length
        v = (-(X - x) * sa + (Y - y) * ca)
        v = v - curl * width * np.sin(np.clip(u, 0, 1) * math.pi)       # a little sideways bend
        uc = np.clip(u, 0, 1)
        if kind == 'oak':
            base = np.clip(np.sin(math.pi * uc ** 0.75), 0, 1) ** 0.55 * (0.62 + 0.5 * uc * (1 - uc) * 4 * 0.76)
            wav = 1 - 0.34 * (0.5 + 0.5 * np.cos(uc * math.tau * lobes + phase)) * np.clip(uc * 5, 0, 1) * np.clip((1 - uc) * 6, 0, 1)
            w = width * base * wav
            # one side's lobes are half a step out of phase with the other's, as on a real leaf
            wav2 = 1 - 0.34 * (0.5 + 0.5 * np.cos(uc * math.tau * lobes + phase + 2.4)) * np.clip(uc * 5, 0, 1) * np.clip((1 - uc) * 6, 0, 1)
            w = np.where(v > 0, w, width * base * wav2)
        elif kind == 'ovate':
            w = width * np.clip(np.sin(math.pi * uc ** 0.8), 0, 1) ** 0.75 * (1 - 0.35 * uc)
        else:   # needle
            w = width * (1 - uc) ** 0.6 * np.clip(uc * 8 + 0.4, 0, 1)
        px = 1.0 / self.n
        inside = (u > 0) & (u < 1)
        cov = np.clip((w - np.abs(v)) / px + 0.5, 0, 1) * inside
        if not cov.any():
            return
        rel = np.abs(v) / np.maximum(w, 1e-6)
        val = 0.8 + 0.2 * (1 - np.clip(rel, 0, 1) ** 2)          # a darker rim
        val *= 0.86 + 0.14 * uc                                   # darker at the stalk
        val *= np.where(v > 0, 1.0, 0.9)                          # one half in a little shade: the fold along the midrib
        if vein:
            mid = np.clip(1 - np.abs(v) / (width * 0.1 + px), 0, 1) * np.clip((1 - uc) * 3, 0, 1)
            val += vein * mid
            if kind == 'oak':
                side = np.abs(np.sin((uc * lobes * 2 + rel * 0.9) * math.pi)) ** 14 * (1 - rel) * 0.5
                val += vein * side * 0.6
        c = np.asarray(col, np.float32)[None, None, :] * val[..., None]
        self._put(sl, cov, c)


def _green(rng, base, var=0.1, warm=0.0):
    """A leaf's own colour (sRGB 0..1) round base, with a touch of yellow or blue."""
    k = 1 + rng.uniform(-var, var)
    w = rng.uniform(-1, 1) * 0.07 + warm
    return (min(1, base[0] * k * (1 + w * 1.6)), min(1, base[1] * k * (1 + w * 0.4)), min(1, base[2] * k * (1 - w * 1.5)))


def _oak(c, rng, dense):
    twig = (0.30, 0.24, 0.17)
    base = (0.42, 0.6, 0.22)
    start = (0.5, 0.03)
    # the twig forks into a fan; leaves sit alternately along every spur and in a rosette at each tip
    spurs = []
    n = 5 if dense else 4
    for k in range(n):
        a = math.pi / 2 + (k - (n - 1) / 2) * (0.5 if dense else 0.44) + rng.uniform(-0.1, 0.1)
        L = rng.uniform(0.34, 0.5) * (1.0 if not dense else 0.92)
        mid = (start[0] + math.cos(a) * L * 0.5 + rng.uniform(-0.03, 0.03), start[1] + 0.1 + math.sin(a) * L * 0.5)
        end = (start[0] + math.cos(a) * L, start[1] + 0.12 + math.sin(a) * L)
        spurs.append((mid, end, a))
    stem_top = (0.5, 0.15)
    c.stroke(start, stem_top, 0.016, 0.013, twig)
    leaves = []
    for mid, end, a in spurs:
        c.stroke(stem_top, mid, 0.011, 0.008, twig)
        c.stroke(mid, end, 0.008, 0.005, twig)
        for seg, (p, q) in enumerate(((stem_top, mid), (mid, end))):
            m = 3 if dense else 2
            for i in range(m):
                t = (i + 0.6) / m
                x, y = p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t
                side = 1 if (i + seg) % 2 else -1
                la = math.atan2(q[1] - p[1], q[0] - p[0]) + side * rng.uniform(0.6, 1.1)
                leaves.append((y - 0.1 * rng.random(), x, y, la))
        for i in range(5 if dense else 4):
            la = a + (i - 1.5) * 0.62 + rng.uniform(-0.2, 0.2)
            leaves.append((end[1] + 0.02 * i, end[0], end[1], la))
    if dense:
        for i in range(10):
            a = rng.uniform(0, math.tau)
            r = rng.uniform(0.05, 0.22)
            leaves.append((0.5 + rng.random() * 0.3, 0.5 + math.cos(a) * r, 0.5 + math.sin(a) * r * 0.9, a + rng.uniform(-0.5, 0.5)))
    # back to front: lower leaves first, so the ones nearer the light lie on top
    leaves.sort(key=lambda l: l[0] + rng.uniform(-0.08, 0.08))
    for i, (_, x, y, la) in enumerate(leaves):
        L = rng.uniform(0.21, 0.28)
        # keep the whole leaf on the tile
        ex, ey = x + math.cos(la) * L, y + math.sin(la) * L
        if not (0.05 < ex < 0.95 and 0.04 < ey < 0.96):
            L *= 0.72
            ex, ey = x + math.cos(la) * L, y + math.sin(la) * L
            if not (0.04 < ex < 0.96 and 0.03 < ey < 0.97):
                continue
        front = i / max(1, len(leaves) - 1)
        col = _green(rng, base, 0.13, warm=0.05 * front)
        col = tuple(v * (0.78 + 0.3 * front) for v in col)
        c.shade(x + math.cos(la) * L * 0.5, y + math.sin(la) * L * 0.5 - 0.012, L * 0.62, 0.72)
        c.leaf(x, y, la, L, L * rng.uniform(0.25, 0.31), col, 'oak', lobes=rng.uniform(2.6, 3.4), phase=rng.uniform(0, 6),
               vein=0.16, curl=rng.uniform(-0.25, 0.25))


def _pine(c, rng):
    twig = (0.27, 0.21, 0.15)
    base = (0.29, 0.47, 0.29)
    tipc = (0.47, 0.63, 0.32)

    def needles(p, q, ln, dens, bright):
        dx, dy = q[0] - p[0], q[1] - p[1]
        L = math.hypot(dx, dy)
        a = math.atan2(dy, dx)
        n = max(3, int(L * dens))
        for i in range(n):
            t = (i + rng.random() * 0.8) / n
            x, y = p[0] + dx * t, p[1] + dy * t
            for side in (-1, 1):
                na = a + side * rng.uniform(0.5, 0.95)
                k = bright * (0.55 + 0.45 * t)
                col = tuple(base[j] + (tipc[j] - base[j]) * k for j in range(3))
                col = tuple(v * rng.uniform(0.72, 1.12) for v in col)
                c.leaf(x, y, na, ln * rng.uniform(0.75, 1.15) * (1 - 0.35 * t), 0.0058, col, 'needle', vein=0)
        # the tuft at the tip
        for i in range(5):
            na = a + (i - 2) * 0.3 + rng.uniform(-0.1, 0.1)
            col = tuple(v * rng.uniform(0.9, 1.15) for v in tipc)
            c.leaf(q[0], q[1], na, ln * 0.8, 0.0058, col, 'needle', vein=0)

    # the stem up the middle; side twigs leave it at an angle, longest a third of the way up; each carries its own
    # short spurs, so the bough is feathered twice over and nearly closed in the middle (it must survive mip-mapping)
    stem = [(0.5, 0.0), (0.5, 0.98)]
    side = []
    n = 11
    for i in range(n):
        t = (i + 0.5) / n
        y = 0.03 + t * 0.86
        reach0 = 0.46 * (1 - t) ** 0.62 * (0.45 + 0.55 * min(1, t * 5))
        for s in (-1, 1):
            reach = reach0 * rng.uniform(0.68, 1.0)
            a = math.pi / 2 - s * rng.uniform(0.78, 1.08)
            end = (0.5 + math.cos(a) * reach / math.cos(math.pi / 2 - abs(math.pi / 2 - a)) * 0.74, y + math.sin(a) * reach * 0.9)
            end = (min(0.975, max(0.025, end[0])), min(0.97, end[1]))
            side.append(((0.5, y), end, t))
    # back layer: spurs' needles, then the twigs' needles, then the wood, then the stem's needles on top
    for p, q, t in side:
        L = math.hypot(q[0] - p[0], q[1] - p[1])
        m = max(1, int(L / 0.085))
        for k in range(m):
            tt = (k + 0.7) / (m + 0.3)
            x, y = p[0] + (q[0] - p[0]) * tt, p[1] + (q[1] - p[1]) * tt
            a = math.atan2(q[1] - p[1], q[0] - p[0])
            for s2 in (-1, 1):
                sa = a + s2 * rng.uniform(0.6, 0.85)
                sl = L * (1 - tt) * 0.5 + 0.035
                e2 = (min(0.975, max(0.025, x + math.cos(sa) * sl)), min(0.975, max(0.02, y + math.sin(sa) * sl)))
                needles((x, y), e2, 0.05, 150, 0.55)
                c.stroke((x, y), e2, 0.0035, 0.002, twig)
    for p, q, t in side:
        needles(p, q, 0.058, 170, 0.8)
        c.stroke(p, q, 0.006, 0.003, twig)
    needles(stem[0], stem[1], 0.06, 150, 0.9)
    c.stroke(stem[0], (0.5, 0.9), 0.011, 0.004, twig)


def _bush(c, rng):
    twig = (0.33, 0.26, 0.18)
    base = (0.42, 0.6, 0.25)
    leaves = []
    # a few twigs fanning up from the bottom, small pointed leaves in pairs along them
    for k in range(6):
        a = math.pi / 2 + (k - 2.5) * 0.36 + rng.uniform(-0.08, 0.08)
        L = rng.uniform(0.6, 0.86) - abs(k - 2.5) * 0.06
        p0 = (0.5 + (k - 2.5) * 0.02, 0.02)
        p1 = (p0[0] + math.cos(a) * L * 0.5 + rng.uniform(-0.04, 0.04), p0[1] + math.sin(a) * L * 0.5)
        p2 = (min(0.93, max(0.07, p0[0] + math.cos(a) * L)), min(0.93, p0[1] + math.sin(a) * L))
        c.stroke(p0, p1, 0.009, 0.007, twig)
        c.stroke(p1, p2, 0.007, 0.004, twig)
        for (p, q) in ((p0, p1), (p1, p2)):
            for i in range(4):
                t = (i + 0.5) / 4
                x, y = p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t
                ta = math.atan2(q[1] - p[1], q[0] - p[0])
                for s in (-1, 1):
                    leaves.append((y + rng.uniform(-0.1, 0.1), x, y, ta + s * rng.uniform(0.55, 1.0)))
        for i in range(3):
            leaves.append((p2[1] + 0.05, p2[0], p2[1], a + (i - 1) * 0.6))
    for i in range(16):
        a = rng.uniform(0, math.tau)
        r = rng.uniform(0.0, 0.3)
        leaves.append((0.5 + rng.random() * 0.3, 0.5 + math.cos(a) * r, 0.52 + math.sin(a) * r, a + rng.uniform(-0.6, 0.6)))
    leaves.sort(key=lambda l: l[0])
    for i, (_, x, y, la) in enumerate(leaves):
        L = rng.uniform(0.13, 0.18)
        ex, ey = x + math.cos(la) * L, y + math.sin(la) * L
        if not (0.035 < ex < 0.965 and 0.03 < ey < 0.97):
            continue
        front = i / max(1, len(leaves) - 1)
        col = _green(rng, base, 0.14, warm=0.06 * front)
        col = tuple(v * (0.74 + 0.34 * front) for v in col)
        c.shade(x + math.cos(la) * L * 0.5, y + math.sin(la) * L * 0.5 - 0.01, L * 0.6, 0.74)
        c.leaf(x, y, la, L, L * rng.uniform(0.2, 0.26), col, 'ovate', vein=0.14, curl=rng.uniform(-0.3, 0.3))


def _pixels():
    n = T * SS
    out = np.zeros((SIZE, SIZE, 4), np.float32)
    for name, (i, j) in TILES.items():
        rng = random.Random({'OAK_A': 11, 'OAK_B': 23, 'PINE': 37, 'BUSH': 41}[name])
        c = Canvas(n)
        if name == 'OAK_A':
            _oak(c, rng, False)
        elif name == 'OAK_B':
            _oak(c, rng, True)
        elif name == 'PINE':
            _pine(c, rng)
        else:
            _bush(c, rng)
        # nothing within 3 px of the tile's edge
        m = 3 * SS
        c.a[:m, :] = 0
        c.a[-m:, :] = 0
        c.a[:, :m] = 0
        c.a[:, -m:] = 0
        # premultiplied downsample, then un-premultiply; clear texels take the tile's mean leaf colour, so mips and
        # the alpha test's edge do not pull in black
        pm = (c.rgb * c.a[..., None]).reshape(T, SS, T, SS, 3).mean(axis=(1, 3))
        a = c.a.reshape(T, SS, T, SS).mean(axis=(1, 3))
        mean = pm.reshape(-1, 3).sum(axis=0) / max(1e-6, a.sum())
        rgb = np.where(a[..., None] > 1e-3, pm / np.maximum(a[..., None], 1e-3), mean[None, None, :])
        # a firmer edge: the card is alpha-tested, not blended
        a = np.clip((a - 0.12) / 0.6, 0, 1)
        out[j * T:(j + 1) * T, i * T:(i + 1) * T, :3] = np.clip(rgb, 0, 1)
        out[j * T:(j + 1) * T, i * T:(i + 1) * T, 3] = a
    return out


def atlas():
    global _img
    if _img is not None and _img.name in bpy.data.images:
        return _img
    px = _pixels()
    # (through a PNG in Blender's temp folder and back, packed: a generated image's pixels do not reach the
    # renderer or the exporter reliably in background mode)
    import os
    tmp = os.path.join(bpy.app.tempdir, 'leaf_atlas.png')
    _write(px, tmp)
    img = bpy.data.images.load(tmp)
    img.name = 'leaf_atlas'
    img.alpha_mode = 'STRAIGHT'
    img.pack()
    _img = img
    return img


def _write(px, path):
    gen = bpy.data.images.new('leaf_atlas_gen', SIZE, SIZE, alpha=True)
    gen.alpha_mode = 'STRAIGHT'
    gen.pixels.foreach_set(px.ravel())
    gen.filepath_raw = path
    gen.file_format = 'PNG'
    gen.save()
    bpy.data.images.remove(gen)


def save_png(path):
    _write(_pixels(), path)
    return path


if __name__ == '__main__':
    import sys
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    print('WROTE', save_png(a[0] if a else 'leaf_atlas.png'))
