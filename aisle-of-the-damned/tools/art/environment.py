"""Environment art for Aisle of the Damned: the town, capitals, dungeon kit, rocks, nodes, loot and the
scatter props atlas (trees, grass, fences, set dressing for every biome).

Writes one GLB per kit model to assets/blockout/<name>.glb (same names, scale, origin and facing as the
blockouts, see docs/MODELS.md) and every scatter prop into one atlas, assets/blockout/env_props.glb, that
js/scenery.js instances.

  "C:\\Program Files\\Blender Foundation\\Blender 5.1\\blender.exe" --background --factory-startup --python aisle-of-the-damned/tools/art/environment.py
  options after `--`:  --only name,name   build just these     --sheet <dir>   also render contact sheets
"""
import bpy, math, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import importlib, envkit
importlib.reload(envkit)
from envkit import Model, lighten, mix, clear_scene, export_glb

ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(ROOT, 'assets', 'blockout')
ARGV = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
ONLY = set(ARGV[ARGV.index('--only') + 1].split(',')) if '--only' in ARGV else None
SHEET = ARGV[ARGV.index('--sheet') + 1] if '--sheet' in ARGV else None

MODELS, PROPS = {}, {}


def model(name):
    def deco(fn):
        MODELS[name] = fn
        return fn
    return deco


def prop(name):
    def deco(fn):
        PROPS[name] = fn
        return fn
    return deco


# ---------------------------------------------------------------- palette
PLASTER, PLASTER2 = '#eadfc4', '#d8c7a2'
TIMBER, TIMBER2 = '#5a3c26', '#6e4a2e'
WOOD, WOOD2, WOOD_D = '#8d623c', '#b08a58', '#5e4028'
STONE, STONE2, STONE_D, STONE_L = '#8e8a82', '#7a766f', '#5e5a56', '#a8a49a'
ROOF_RED, ROOF_RED2 = '#b8533a', '#c96a44'
ROOF_BLUE, ROOF_BLUE2 = '#3f5e8e', '#4f73a6'
ROOF_SLATE, ROOF_SLATE2 = '#575d68', '#666d7a'
THATCH, THATCH2 = '#c6a85c', '#b3954c'
IRON, IRON2, BRASS, BRASS2, GOLD = '#3b3d44', '#52555e', '#c59a3e', '#a67c2e', '#e8b93c'
CLOTH_R, CLOTH_C, CLOTH_B, CLOTH_Y, CLOTH_G = '#b83a32', '#efe3c4', '#3d5f9a', '#e2b53a', '#4f8a4a'
LEAF, LEAF2, LEAF_D, LEAF_L = '#4f8a3a', '#6aa544', '#356a30', '#8cc052'
PINE, PINE2 = '#2f6040', '#44804f'
BARK, BARK2, BIRCH = '#6b4a30', '#57392a', '#ddd6c4'
ROCK, ROCK2, ROCK_D, ROCK_L = '#8b867c', '#9b968c', '#6a655e', '#b3aea2'
MOSS, MOSS2 = '#6a8f3c', '#84a84a'
DIRT, DIRT2, SAND = '#7a5c3c', '#8f6d48', '#dcc99a'
D_STONE, D_STONE2, D_DARK, D_TRIM = '#9a959e', '#86818c', '#4a4752', '#b0aab6'
SNOW, ICE = '#eef4fa', '#a9d8f0'
FACE = {'-y': 0, '+x': 90, '+y': 180, '-x': 270}


# ---------------------------------------------------------------- shared parts
def window(m, x, y, z, w=0.9, h=1.1, face='-y', glow='glow_warm', shutters=None, frame=TIMBER):
    with m.at((x, y, z), rz=FACE[face]):
        m.box((w + 0.18, 0.12, h + 0.18), (0, -0.01, 0), frame, jit=0.02)
        m.box((w, 0.06, h), (0, -0.06, 0), '#ffd58a', mat=glow, jit=0)
        m.box((0.05, 0.05, h), (0, -0.10, 0), frame, jit=0)
        m.box((w, 0.05, 0.05), (0, -0.10, 0.08), frame, jit=0)
        m.box((w + 0.34, 0.18, 0.07), (0, -0.08, -h / 2 - 0.1), lighten(frame, 1.25), jit=0.02)
        if shutters:
            for sx in (-1, 1):
                m.box((0.3, 0.05, h + 0.04), (sx * (w / 2 + 0.22), -0.05, 0), shutters, jit=0.04)
                m.box((0.3, 0.06, 0.05), (sx * (w / 2 + 0.22), -0.06, 0), lighten(shutters, 0.75), jit=0)


def door(m, x, y, z, w=1.0, h=2.0, face='-y', color=WOOD, frame=TIMBER, step=True, arch=False):
    with m.at((x, y, z), rz=FACE[face]):
        m.box((w + 0.24, 0.14, h + 0.12), (0, -0.01, h / 2 + 0.06), frame, jit=0.02)
        n = max(3, int(w / 0.28))
        for i in range(n):
            pw = w / n
            m.box((pw - 0.02, 0.06, h - 0.04), (-w / 2 + pw * (i + 0.5), -0.08, h / 2), color, jit=0.07)
        for zz in (0.35, h - 0.35):
            m.box((w, 0.03, 0.09), (0, -0.12, zz), IRON, jit=0)
        m.box((0.07, 0.07, 0.07), (w / 2 - 0.16, -0.14, h * 0.48), BRASS, jit=0)
        if arch:
            m.cyl(w / 2 + 0.12, 0.14, (0, -0.01, h + 0.06), frame, seg=10, rot=(90, 0, 0), jit=0.02)
        if step:
            m.box((w + 0.5, 0.5, 0.14), (0, -0.3, 0.07), STONE_L, jit=0.03)


def lantern(m, x, y, z, glow='glow_warm', s=1.0, hang=True):
    with m.at((x, y, z), scale=s):
        m.box((0.2, 0.2, 0.05), (0, 0, 0.16), IRON, jit=0)
        m.box((0.14, 0.14, 0.24), (0, 0, 0.0), '#ffd58a', mat=glow, jit=0)
        m.box((0.2, 0.2, 0.05), (0, 0, -0.16), IRON, jit=0)
        m.cone(0.16, 0.14, (0, 0, 0.26), IRON, seg=4, rot=(0, 0, 45), jit=0)
        for sx, sy in ((1, 1), (-1, 1), (1, -1), (-1, -1)):
            m.box((0.025, 0.025, 0.3), (sx * 0.085, sy * 0.085, 0), IRON, jit=0)
        if hang:
            m.box((0.02, 0.02, 0.2), (0, 0, 0.42), IRON, jit=0)


def lamp_post(m, h=3.0, glow='glow_warm', arm=0.5):
    m.cyl(0.14, 0.3, (0, 0, 0.15), STONE2, seg=6)
    m.cyl(0.06, h, (0, 0, h / 2), IRON, r2=0.045, seg=6, jit=0.02)
    m.box((arm, 0.05, 0.05), (arm / 2, 0, h - 0.1), IRON, jit=0)
    m.box((0.04, 0.04, 0.3), (0.12, 0, h - 0.25), IRON, rot=(0, 45, 0), jit=0)
    lantern(m, arm, 0, h - 0.6, glow=glow, s=1.25)


def crate(m, x, y, z, s=0.6, rz=0.0, color=WOOD):
    with m.at((x, y, z), rz=rz):
        m.box((s, s, s), (0, 0, s / 2), color, jit=0.05)
        t = s * 0.1
        for a in (-1, 1):
            for b in (-1, 1):
                m.box((t, t, s + 0.02), (a * (s - t) / 2, b * (s - t) / 2, s / 2), lighten(color, 0.72), jit=0.03)
            m.box((s + 0.02, t, t), (0, a * (s - t) / 2, s - t / 2), lighten(color, 0.8), jit=0.03)
            m.box((t, s + 0.02, t), (a * (s - t) / 2, 0, s - t / 2), lighten(color, 0.8), jit=0.03)
            m.box((s + 0.02, t, t), (0, a * (s - t) / 2, t / 2), lighten(color, 0.66), jit=0.03)
        m.box((s * 0.9, 0.03, t), (0, -s / 2 - 0.01, s / 2), lighten(color, 0.78), rot=(0, 40, 0), jit=0)


def barrel(m, x, y, z, r=0.32, h=0.8, color=WOOD, lid=None):
    with m.at((x, y, z)):
        m.cyl(r * 0.86, h * 0.34, (0, 0, h * 0.17), color, r2=r, seg=10, caps=True, jit=0.07, grad=(0.75, 0.95))
        m.cyl(r, h * 0.32, (0, 0, h * 0.5), color, seg=10, caps=False, jit=0.07, grad=(0.95, 1.02))
        m.cyl(r, h * 0.34, (0, 0, h * 0.83), color, r2=r * 0.86, seg=10, caps=True, jit=0.07, grad=(1.0, 1.08))
        for zz in (h * 0.3, h * 0.7):
            m.cyl(r * 1.0 + 0.012, 0.05, (0, 0, zz), IRON, seg=10, caps=False, jit=0)
        if lid:
            m.cyl(r * 0.78, 0.03, (0, 0, h + 0.005), lid, seg=10, jit=0.03)


def sack(m, x, y, z, s=1.0, color='#c9b27c', rz=0.0):
    with m.at((x, y, z), rz=rz, scale=s):
        m.blob(0.3, (0, 0, 0.26), color, scale=(1.0, 0.8, 1.0), sub=1, amp=0.1, flat=-0.24, grad=(0.72, 1.06))
        m.cone(0.1, 0.16, (0, 0, 0.58), lighten(color, 0.85), seg=5, rot=(180, 0, 0))


def stones(m, n, box, colors=(STONE, STONE2, STONE_L), smin=0.25, smax=0.5, depth=0.06, face='-y', y=0.0):
    """Blocks set into a wall face: box = (x0, x1, z0, z1)."""
    x0, x1, z0, z1 = box
    with m.at((0, 0, 0), rz=FACE[face]):
        for _ in range(n):
            w, h = m.rnd.uniform(smin, smax), m.rnd.uniform(smin * 0.6, smax * 0.6)
            m.box((w, depth * 2, h), (m.rnd.uniform(x0 + w / 2, x1 - w / 2), y, m.rnd.uniform(z0 + h / 2, z1 - h / 2)), m.rnd.choice(colors), jit=0.06)


def brick_face(m, w, h, y, face='-y', course=0.42, brick=0.9, colors=(D_STONE, D_STONE2, '#a6a0aa'), depth=0.07, x0=None, z0=0.0, chip=0.12):
    """Offset courses of blocks covering a w x h wall face centred on x = 0."""
    x0 = -w / 2 if x0 is None else x0
    with m.at((0, 0, 0), rz=FACE[face]):
        rows = int(round(h / course))
        ch = h / rows
        for r in range(rows):
            x = x0
            off = (brick / 2) if r % 2 else 0
            first = True
            while x < x0 + w - 1e-4:
                bw = (brick - off) if (first and off) else brick * m.rnd.uniform(0.82, 1.18)
                first = False
                bw = min(bw, x0 + w - x)
                if x0 + w - (x + bw) < 0.25:
                    bw = x0 + w - x
                if m.rnd.random() > chip:
                    d = depth * m.rnd.uniform(0.6, 1.5)
                    m.box((bw - 0.035, d, ch - 0.035), (x + bw / 2, y - d / 2, z0 + ch * (r + 0.5)), m.rnd.choice(colors), jit=0.07,
                          grad=(0.9, 1.04))
                x += bw


def house(m, w, d, h, wall=PLASTER, roof=ROOF_RED, roof2=None, roof_h=None, timber=True, stone_h=0.7, over=0.45, rows=4, cols=None,
          base=STONE, loc=(0, 0, 0), frame=TIMBER):
    """Stone footing, plaster walls with a timber frame, a tiled gable roof (ridge along x)."""
    roof_h = roof_h or d * 0.42
    with m.at(loc):
        m.box((w + 0.16, d + 0.16, stone_h), (0, 0, stone_h / 2), base, jit=0.03, grad=(0.7, 1.0))
        for f, span in (('-y', w), ('+y', w), ('+x', d), ('-x', d)):
            stones(m, int(span * 1.6), (-span / 2, span / 2, 0.04, stone_h - 0.04), colors=(base, lighten(base, 1.12), lighten(base, 0.86)),
                   face=f, y=-(d if f in ('-y', '+y') else w) / 2 - 0.08)
        m.box((w, d, h - stone_h), (0, 0, (h + stone_h) / 2), wall, jit=0.015, grad=(0.86, 1.04))
        m.gable_wall(d, roof_h, w / 2, wall, h)
        if timber:
            t = 0.2
            for sx in (-1, 1):
                for sy in (-1, 1):
                    m.box((t, t, h - stone_h), (sx * (w / 2 - t / 2 + 0.03), sy * (d / 2 - t / 2 + 0.03), (h + stone_h) / 2), frame, jit=0.03)
            for sy in (-1, 1):
                m.box((w + 0.08, 0.12, t), (0, sy * (d / 2 + 0.0), h - t / 2), frame, jit=0.03)
                m.box((w + 0.08, 0.1, t * 0.8), (0, sy * (d / 2 + 0.0), stone_h + t * 0.4), frame, jit=0.03)
            for sx in (-1, 1):
                m.box((0.12, d + 0.08, t), (sx * w / 2, 0, h - t / 2), frame, jit=0.03)
                m.box((0.1, d + 0.08, t * 0.8), (sx * w / 2, 0, stone_h + t * 0.4), frame, jit=0.03)
                # king post and collar in the gable
                m.box((0.1, t * 0.8, roof_h * 0.82), (sx * w / 2, 0, h + roof_h * 0.41), frame, jit=0.03)
                m.box((0.1, d * 0.5, t * 0.7), (sx * w / 2, 0, h + roof_h * 0.42), frame, jit=0.03)
        m.gable(w, d, roof_h, (0, 0, h), roof, color2=roof2, over=over, rows=rows, cols=cols or max(4, int(w * 0.9)))


def chimney(m, x, y, z0, h, s=0.6, color=STONE2, smoke_glow=None):
    m.box((s, s, h), (x, y, z0 + h / 2), color, jit=0.05, grad=(0.8, 1.02))
    stones(m, 6, (x - s / 2, x + s / 2, z0, z0 + h), y=y - s / 2 - 0.02, smin=0.18, smax=0.3)
    m.box((s + 0.16, s + 0.16, 0.14), (x, y, z0 + h + 0.07), lighten(color, 1.1), jit=0.02)
    m.box((s * 0.6, s * 0.6, 0.12), (x, y, z0 + h + 0.2), D_DARK if not smoke_glow else '#ff8a2a', mat=smoke_glow, jit=0)


def awning(m, w, depth, x, y, z, colors=(CLOTH_R, CLOTH_C), drop=0.45, n=None, face='-y'):
    n = n or max(4, int(w / 0.55))
    with m.at((x, y, z), rz=FACE[face]):
        sw = w / n
        for i in range(n):
            c = colors[i % 2]
            xa, xb = -w / 2 + sw * i, -w / 2 + sw * (i + 1)
            m.poly([(xa, -depth, -drop), (xb, -depth, -drop), (xb, 0, 0), (xa, 0, 0)], c, mat='env_ds', jit=0.03, grad=(0.88, 1.05))
            m.poly([(xa, -depth, -drop - 0.22), (xb, -depth, -drop - 0.22), (xb, -depth, -drop), (xa, -depth, -drop)], lighten(c, 0.85), mat='env_ds', jit=0.02)
        for sx in (-1, 1):
            m.box((0.05, depth, 0.05), (sx * w / 2, -depth / 2, -drop / 2), IRON, rot=(math.degrees(math.atan2(drop, depth)), 0, 0), jit=0)


def sign_board(m, x, y, z, w=1.6, h=0.6, color=CLOTH_Y, face='-y', icon=None, frame=TIMBER):
    with m.at((x, y, z), rz=FACE[face]):
        m.box((w + 0.14, 0.08, h + 0.14), (0, 0, 0), frame, jit=0.02)
        m.box((w, 0.06, h), (0, -0.04, 0), color, jit=0.02)
        if icon:
            m.box((h * 0.5, 0.05, h * 0.5), (0, -0.07, 0), icon, rot=(0, 45, 0), jit=0)


def banner(m, x, y, z, w=0.7, h=1.8, color=CLOTH_R, trim=GOLD, face='-y'):
    with m.at((x, y, z), rz=FACE[face]):
        m.box((w + 0.2, 0.06, 0.06), (0, -0.05, 0), IRON, jit=0)
        m.poly([(-w / 2, -0.06, 0), (-w / 2, -0.06, -h), (0, -0.06, -h - w * 0.4), (w / 2, -0.06, -h), (w / 2, -0.06, 0)][::-1], color, mat='env_ds',
               grad=(0.85, 1.05), jit=0.02)
        m.box((w * 0.34, 0.03, w * 0.34), (0, -0.08, -h * 0.45), trim, rot=(0, 45, 0), jit=0)


def gear(m, r, t, loc, color=BRASS, teeth=10, rot=(90, 0, 0), hub=IRON):
    with m.at(loc, rot=rot):
        m.cyl(r, t, (0, 0, 0), color, seg=max(10, teeth * 2), jit=0.04)
        m.cyl(r * 0.72, t + 0.04, (0, 0, 0), lighten(color, 0.78), seg=12, jit=0.03)
        m.cyl(r * 0.2, t + 0.16, (0, 0, 0), hub, seg=8, jit=0)
        for k in range(teeth):
            a = 2 * math.pi * k / teeth
            m.box((r * 0.22, r * 0.2, t), (math.cos(a) * r * 1.05, math.sin(a) * r * 1.05, 0), color, rot=(0, 0, math.degrees(a)), jit=0.04)
        for k in range(4):
            a = math.pi * k / 4
            m.box((r * 1.4, r * 0.1, t + 0.06), (0, 0, 0), lighten(color, 0.9), rot=(0, 0, math.degrees(a)), jit=0.02)


def arch(m, w, h, depth, loc, color=D_STONE, n=9, t=0.5, face='-y', colors=None):
    """Voussoir stones around a semicircle of inner width w whose springing line is at height h."""
    colors = colors or (color, lighten(color, 0.88), lighten(color, 1.1))
    with m.at(loc, rz=FACE[face]):
        r = w / 2 + t / 2
        for k in range(n):
            a = math.pi * (k + 0.5) / n
            m.box((math.pi * r / n + 0.03, depth, t), (math.cos(a) * r, 0, h + math.sin(a) * r), m.rnd.choice(colors),
                  rot=(0, 90 - math.degrees(a), 0), jit=0.05)
        m.box((math.pi * r / n * 0.8, depth + 0.1, t * 1.25), (0, 0, h + r + 0.04), lighten(color, 1.18), jit=0.02)


def planks(m, w, d, z, loc=(0, 0, 0), color=WOOD, along='y', gap=0.03, pw=0.3, th=0.08):
    """A deck of planks: w along x, d along y, top at z."""
    x, y, _ = loc
    if along == 'y':
        n = max(1, int(round(w / pw))); s = w / n
        for i in range(n):
            m.box((s - gap, d, th), (x - w / 2 + s * (i + 0.5), y, z - th / 2), color, jit=0.09, grad=(0.92, 1.04))
    else:
        n = max(1, int(round(d / pw))); s = d / n
        for i in range(n):
            m.box((w, s - gap, th), (x, y - d / 2 + s * (i + 0.5), z - th / 2), color, jit=0.09, grad=(0.92, 1.04))


def grass_tuft(m, x, y, n=5, h=0.4, color=LEAF, tip=LEAF_L, spread=0.12, z=0.0):
    for i in range(n):
        a = m.rnd.uniform(0, math.tau)
        hh = h * m.rnd.uniform(0.6, 1.15)
        bx, by = x + math.cos(a) * spread * m.rnd.random(), y + math.sin(a) * spread * m.rnd.random()
        lean = m.rnd.uniform(0.1, 0.35) * hh
        dx, dy = math.cos(a), math.sin(a)
        px, py = -dy * 0.035, dx * 0.035
        m.mesh([(bx - px, by - py, z), (bx + px, by + py, z), (bx + px * 0.6 + dx * lean * 0.4, by + py * 0.6 + dy * lean * 0.4, z + hh * 0.6),
                (bx - px * 0.6 + dx * lean * 0.4, by - py * 0.6 + dy * lean * 0.4, z + hh * 0.6), (bx + dx * lean, by + dy * lean, z + hh)],
               [(0, 1, 2, 3), (3, 2, 4)], color, top=tip, mat='env_ds', grad=(0.7, 1.1), jit=0.06)


# ---------------------------------------------------------------- town
@model('town_store')
def _(m):
    house(m, 8, 6, 3.8, wall=PLASTER, roof=ROOF_RED, roof2=ROOF_RED2, rows=5)
    # shop front: big window, door, striped awning, the sign
    window(m, -1.7, -3.0, 1.75, w=3.0, h=1.5, shutters=None)
    for x in (-2.7, -1.7, -0.7):
        m.box((0.06, 0.06, 1.5), (x + 0.5, -3.12, 1.75), TIMBER, jit=0)
    m.box((3.4, 0.4, 0.3), (-1.7, -3.2, 0.82), WOOD2, jit=0.04)                 # display ledge
    for i, c in enumerate(('#d9523a', '#e8b93c', '#7fb04a', '#d9523a', '#c87a3a')):
        m.blob(0.13, (-2.9 + i * 0.6, -3.25, 1.08), c, sub=1, amp=0.05)        # produce on the ledge
    door(m, 2.3, -3.0, 0.0, w=1.3, h=2.3, color='#3f6f5a')
    awning(m, 8.0, 1.5, 0, -3.05, 3.1)
    sign_board(m, 0, -3.25, 3.75, w=3.6, h=0.75, color=CLOTH_Y, icon=CLOTH_R)
    lantern(m, 3.3, -3.25, 2.3)
    lantern(m, 1.3, -3.25, 2.3)
    # side and back windows, chimney, goods outside
    for y in (-1.2, 1.2):
        window(m, 4.0, y, 2.2, face='+x', shutters='#4a7a8c')
        window(m, -4.0, y, 2.2, face='-x', shutters='#4a7a8c')
    window(m, 4.0, 0, 4.6, w=0.7, h=0.7, face='+x')
    window(m, -4.0, 0, 4.6, w=0.7, h=0.7, face='-x')
    for x in (-2.4, 0, 2.4):
        window(m, x, 3.0, 2.2, face='+y')
    chimney(m, -2.6, 1.2, 4.6, 2.3)
    crate(m, 4.6, -2.6, 0, 0.7, rz=12)
    crate(m, 4.7, -1.7, 0, 0.55, rz=-20)
    crate(m, 4.62, -2.55, 0.7, 0.5, rz=30)
    barrel(m, -4.55, -2.5, 0, lid=WOOD2)
    sack(m, -4.6, -1.6, 0, rz=30)
    # flower box
    m.box((2.6, 0.3, 0.25), (-1.7, -3.5, 0.3), TIMBER2, jit=0.03)
    for i in range(7):
        m.blob(0.16, (-2.8 + i * 0.37, -3.5, 0.52), m.rnd.choice(('#e86a8a', '#f2d04a', '#f0f0e8', '#e8553a')), sub=1, amp=0.1)
        m.blob(0.14, (-2.62 + i * 0.37, -3.46, 0.44), LEAF, sub=1, amp=0.1)


@model('town_smithy')
def _(m):
    m.jit = 0.06
    house(m, 6, 5, 3.5, wall=STONE, roof=ROOF_SLATE, roof2=ROOF_SLATE2, timber=False, stone_h=1.0, base=STONE2, rows=4)
    for f, span, off in (('-y', 6, 2.5), ('+y', 6, 2.5), ('+x', 5, 3.0), ('-x', 5, 3.0)):
        stones(m, int(span * 5), (-span / 2 + 0.1, span / 2 - 0.1, 1.0, 3.4), face=f, y=-off - 0.02, smin=0.35, smax=0.7, depth=0.05)
    for sx in (-1, 1):
        for sy in (-1, 1):
            m.box((0.34, 0.34, 3.5), (sx * 2.9, sy * 2.4, 1.75), STONE_D, jit=0.05)
    door(m, 1.6, -2.5, 0, w=1.2, h=2.2, color=WOOD_D, frame=IRON2)
    window(m, 3.0, 0.4, 2.1, face='+x', frame=IRON2, glow='glow_fire')
    window(m, -3.0, 0.4, 2.1, face='-x', frame=IRON2, glow='glow_fire')
    chimney(m, 2.0, 1.4, 3.6, 3.6, s=1.0, color=STONE_D, smoke_glow='glow_fire')
    # open forge under a lean-to at the front left
    for x in (-2.9, -0.2):
        m.box((0.2, 0.2, 2.6), (x, -4.3, 1.3), TIMBER, jit=0.03)
    m.box((3.2, 0.16, 0.16), (-1.55, -4.3, 2.55), TIMBER, jit=0.03)
    for i in range(6):
        m.poly([(-3.2 + i * 0.55, -4.75, 2.5), (-2.65 + i * 0.55, -4.75, 2.5), (-2.65 + i * 0.55, -2.5, 3.3), (-3.2 + i * 0.55, -2.5, 3.3)],
               ROOF_SLATE if i % 2 else ROOF_SLATE2, mat='env_ds', jit=0.05)
    m.box((1.3, 1.0, 0.9), (-2.2, -3.1, 0.45), STONE_D, jit=0.06)                 # forge hearth
    m.box((1.0, 0.7, 0.14), (-2.2, -3.1, 0.93), '#ff8a2a', mat='glow_fire', jit=0)
    m.box((1.4, 1.1, 0.5), (-2.2, -3.0, 1.9), STONE_D, taper=0.5, jit=0.05)       # hood
    m.cyl(0.3, 0.45, (-0.9, -3.9, 0.22), BARK, seg=8)                              # anvil on a stump
    m.box((0.5, 0.2, 0.14), (-0.9, -3.9, 0.52), IRON, jit=0.02)
    m.box((0.7, 0.26, 0.12), (-0.9, -3.9, 0.66), IRON2, jit=0.02)
    m.cone(0.1, 0.3, (-0.45, -3.9, 0.66), IRON2, seg=6, rot=(0, 90, 0))
    barrel(m, -0.3, -3.0, 0, r=0.34, h=0.75, lid=None)
    m.cyl(0.28, 0.02, (-0.3, -3.0, 0.72), '#3f6f8a', seg=10, jit=0)                # quench water
    # weapon rack and sign
    m.box((1.4, 0.1, 0.1), (3.5, -2.2, 1.3), TIMBER, jit=0); m.box((1.4, 0.1, 0.1), (3.5, -2.2, 0.5), TIMBER, jit=0)
    for i, x in enumerate((3.0, 3.35, 3.7, 4.0)):
        m.box((0.07, 0.05, 1.5), (x, -2.28, 0.95), IRON2 if i % 2 else STONE_L, rot=(8, 0, 0), jit=0)
        m.box((0.26, 0.06, 0.08), (x, -2.3, 0.45), BRASS2, jit=0)
    m.box((0.08, 0.8, 0.08), (0.0, -2.9, 3.1), IRON, jit=0)
    m.box((0.06, 0.7, 0.55), (0.0, -3.05, 2.72), WOOD_D, jit=0.02)
    m.box((0.08, 0.3, 0.3), (0.0, -3.05, 2.72), IRON2, rot=(45, 0, 0), jit=0)
    crate(m, 3.6, 1.6, 0, 0.6, rz=10); sack(m, -3.6, 1.2, 0, color='#4a4640')


@model('town_guildhall')
def _(m):
    house(m, 10, 8, 6, wall=PLASTER2, roof=ROOF_BLUE, roof2=ROOF_BLUE2, stone_h=1.6, rows=6, roof_h=4.0, base=STONE)
    # portico: steps, four columns, pediment
    for i in range(3):
        m.box((9.0 - i * 0.5, 1.9 - i * 0.5, 0.2), (0, -4.7 - 0.0, 0.1 + i * 0.2), STONE_L, jit=0.03)
    for x in (-3.3, -1.2, 1.2, 3.3):
        m.box((0.7, 0.7, 0.25), (x, -4.9, 0.72), STONE_L, jit=0.02)
        m.cyl(0.26, 4.4, (x, -4.9, 3.05), '#f1ece0', r2=0.22, seg=10, jit=0.02, grad=(0.82, 1.04))
        m.box((0.66, 0.66, 0.22), (x, -4.9, 5.36), STONE_L, jit=0.02)
    m.box((8.2, 1.5, 0.5), (0, -4.6, 5.72), '#f1ece0', jit=0.02)
    m.gable(1.5, 8.2, 1.6, (0, -4.6, 5.97), ROOF_BLUE, color2=ROOF_BLUE2, over=0.2, rows=3, cols=3, axis='y')
    m.poly([(-4.1, -5.36, 5.97), (4.1, -5.36, 5.97), (0, -5.36, 7.5)], '#f1ece0', jit=0)
    m.cyl(0.5, 0.1, (0, -5.4, 6.5), GOLD, seg=10, rot=(90, 0, 0), jit=0)
    door(m, -0.62, -4.0, 0.6, w=1.2, h=2.9, color='#6b3f2a', step=False)
    door(m, 0.62, -4.0, 0.6, w=1.2, h=2.9, color='#6b3f2a', step=False)
    for x in (-3.3, 3.3):
        window(m, x, -4.0, 3.2, w=1.0, h=2.0)
        banner(m, x, -4.1, 5.5, color=CLOTH_R if x < 0 else CLOTH_B, w=0.8, h=1.0)
    for y in (-2.2, 0.6, 3.0):
        window(m, 5.0, y, 3.4, w=0.9, h=1.8, face='+x')
        window(m, -5.0, y, 3.4, w=0.9, h=1.8, face='-x')
        for sx in (-1, 1):
            m.box((0.5, 0.6, 3.6), (sx * 5.2, y + 1.3, 1.8), STONE2, taper=(0.5, 1), jit=0.04)    # buttresses
    m.cyl(0.7, 0.12, (5.06, 0, 7.4), '#ffd58a', mat='glow_warm', seg=10, rot=(0, 90, 0), jit=0)
    m.cyl(0.7, 0.12, (-5.06, 0, 7.4), '#ffd58a', mat='glow_warm', seg=10, rot=(0, 90, 0), jit=0)
    # bell cupola
    m.box((1.4, 1.4, 0.9), (0, 0, 10.1), PLASTER2, jit=0.02)
    for sx in (-1, 1):
        for sy in (-1, 1):
            m.box((0.16, 0.16, 1.1), (sx * 0.6, sy * 0.6, 11.0), TIMBER, jit=0)
    m.cyl(0.3, 0.4, (0, 0, 11.0), BRASS, r2=0.16, seg=8)
    m.pyramid(1.5, 1.5, 1.5, (0, 0, 11.55), ROOF_BLUE, over=0.2)
    m.cyl(0.03, 0.9, (0, 0, 13.4), IRON, seg=4)
    m.poly([(0, 0, 13.8), (0.7, 0, 13.6), (0, 0, 13.4)], CLOTH_R, mat='env_ds')
    lantern(m, -1.9, -4.4, 4.6); lantern(m, 1.9, -4.4, 4.6)


@model('town_gate')
def _(m):
    m.jit = 0.06
    for sx in (-1, 1):
        x = sx * 3.0
        m.box((2.0, 2.0, 0.5), (x, 0, 0.25), STONE_D, jit=0.04)
        m.box((1.7, 1.7, 6.0), (x, 0, 3.0), STONE, grad=(0.7, 1.04))
        for f in ('-y', '+y', '+x', '-x'):
            with m.at((x, 0, 0)):
                stones(m, 16, (-0.8, 0.8, 0.5, 5.9), face=f, y=-0.87, smin=0.3, smax=0.6)
        m.box((2.0, 2.0, 0.3), (x, 0, 6.1), STONE_L, jit=0.03)
        for a, b in ((-1, -1), (1, -1), (-1, 1), (1, 1), (0, -1), (0, 1), (-1, 0), (1, 0)):
            m.box((0.5, 0.5, 0.45), (x + a * 0.75, b * 0.75, 6.45), STONE, jit=0.05)
        m.pyramid(1.5, 1.5, 2.2, (x, 0, 6.3), ROOF_RED, over=0.1)
        m.cyl(0.03, 0.8, (x, 0, 8.8), IRON, seg=4)
        m.poly([(x, 0, 9.2), (x + 0.7, 0, 9.0), (x, 0, 8.8)], CLOTH_Y, mat='env_ds')
        window(m, x, -0.86, 4.3, w=0.4, h=0.9, frame=STONE_D)
        lantern(m, x - sx * 1.05, -1.0, 3.0)
        m.box((0.3, 0.06, 0.06), (x - sx * 0.95, -0.95, 3.5), IRON, jit=0)
        # wall stubs running outward
        m.box((3.4, 1.0, 3.6), (x + sx * 2.5, 0, 1.8), STONE, grad=(0.7, 1.04))
        with m.at((x + sx * 2.5, 0, 0)):
            stones(m, 14, (-1.6, 1.6, 0.2, 3.5), face='-y', y=-0.52, smin=0.3, smax=0.6)
            stones(m, 14, (-1.6, 1.6, 0.2, 3.5), face='+y', y=-0.52, smin=0.3, smax=0.6)
        for k in range(4):
            m.box((0.5, 1.1, 0.5), (x + sx * (1.2 + k * 0.85), 0, 3.85), STONE2, jit=0.05)
    # arch over the road and the raised portcullis
    m.box((4.4, 1.3, 1.3), (0, 0, 5.3), STONE, jit=0.03)
    arch(m, 4.0, 2.7, 1.4, (0, 0, 0), color=STONE2, n=9, t=0.55)
    for k in range(5):
        m.box((0.5, 1.4, 0.45), (-1.7 + k * 0.85, 0, 6.15), STONE2, jit=0.05)
    for x in (-1.6, -0.8, 0, 0.8, 1.6):
        m.box((0.1, 0.1, 1.5), (x, 0, 4.0), IRON, jit=0)
        m.cone(0.08, 0.2, (x, 0, 3.15), IRON, seg=4, rot=(180, 0, 0), jit=0)
    for z in (3.6, 4.3):
        m.box((4.0, 0.08, 0.08), (0, 0, z), IRON, jit=0)
    banner(m, 0, -0.72, 5.75, w=0.9, h=0.9, color=CLOTH_R)


@model('bld_cellar_hatch')
def _(m):
    m.box((2.3, 2.3, 0.22), (0, 0, 0.11), STONE2, jit=0.04)
    for i in range(10):
        a = math.tau * i / 10
        m.box((0.6, 0.4, 0.3), (math.cos(a) * 1.05, math.sin(a) * 1.05, 0.2), m.rnd.choice((STONE, STONE2, STONE_L)), rot=(0, 0, math.degrees(a) + 90), jit=0.06)
    m.box((1.5, 1.5, 0.1), (0, 0, 0.2), '#141018', jit=0)                       # the dark below
    m.box((0.9, 0.9, 0.05), (0, 0.1, 0.22), '#8dff7a', mat='glow_green', jit=0)
    # one door shut, one thrown open
    with m.at((-0.38, 0, 0.3)):
        planks(m, 0.74, 1.5, 0.08, color=WOOD, pw=0.25)
        for y in (-0.45, 0.45):
            m.box((0.74, 0.1, 0.04), (0, y, 0.1), IRON, jit=0)
        m.cyl(0.1, 0.03, (0.2, 0, 0.12), IRON, seg=8, jit=0)
    with m.at((0.78, 0, 0.3), rot=(0, -105, 0)):
        with m.at((-0.37, 0, 0)):
            planks(m, 0.74, 1.5, 0.08, color=WOOD, pw=0.25)
            for y in (-0.45, 0.45):
                m.box((0.74, 0.1, 0.04), (0, y, 0.1), IRON, jit=0)
    # ladder poking out, a lantern on a hook, a crate
    for x in (-0.25, 0.25):
        m.box((0.06, 0.06, 1.3), (x, 0.55, 0.6), WOOD2, rot=(-14, 0, 0), jit=0.03)
    for k in range(4):
        m.box((0.5, 0.05, 0.05), (0, 0.48 + k * 0.07, 0.3 + k * 0.28), WOOD2, jit=0.03)
    m.cyl(0.04, 1.5, (-1.2, 1.0, 0.75), IRON, seg=5, jit=0)
    m.box((0.35, 0.04, 0.04), (-1.05, 1.0, 1.45), IRON, jit=0)
    lantern(m, -0.9, 1.0, 1.15, glow='glow_warm')
    crate(m, 1.25, 1.2, 0.22, 0.5, rz=20)


@model('bld_ferry_dock')
def _(m):
    # pier (runs out along -y), posts, a lantern post and a moored lantern ferry
    planks(m, 3.0, 6.0, 0.7, color=WOOD, along='x', pw=0.34, th=0.1)
    for x in (-1.35, 1.35):
        m.box((0.12, 6.0, 0.14), (x, 0, 0.53), WOOD_D, jit=0.03)
        for y in (-2.8, -0.9, 0.9, 2.8):
            m.cyl(0.13, 1.9, (x, y, 0.15), BARK, seg=6, grad=(0.6, 1.0))
            m.cyl(0.16, 0.08, (x, y, 1.12), BARK2, seg=6)
    for y in (-2.8, -0.9, 0.9):
        m.box((0.05, 1.9, 0.05), (-1.35, y + 0.95, 0.95), '#c9b27c', jit=0)      # rope rail
    m.cyl(0.07, 2.6, (1.35, -2.8, 2.3), WOOD_D, seg=6)
    m.box((0.7, 0.06, 0.06), (1.05, -2.8, 3.5), IRON, jit=0)
    lantern(m, 0.75, -2.8, 3.05, glow='glow_cyan', s=1.5)
    crate(m, 0.8, 2.2, 0.7, 0.6, rz=15); barrel(m, -0.7, 2.4, 0.7, r=0.3, h=0.7, lid=WOOD2)
    m.cyl(0.25, 0.14, (0.9, -1.2, 0.77), '#c9b27c', seg=8, jit=0.05)              # coiled rope
    # boat
    with m.at((-2.7, -0.8, 0.0)):
        hull = [(-0.85, -1.9, 0.55), (0.85, -1.9, 0.55), (0.95, 0.9, 0.6), (-0.95, 0.9, 0.6), (0, 2.5, 0.8),
                (-0.5, -1.7, -0.1), (0.5, -1.7, -0.1), (0.55, 0.8, -0.12), (-0.55, 0.8, -0.12), (0, 2.0, 0.0)]
        m.mesh(hull, [(0, 5, 6, 1), (1, 6, 7, 2), (2, 7, 9, 4), (4, 9, 8, 3), (3, 8, 5, 0), (5, 8, 7, 6), (7, 8, 9)], '#7a4a34', jit=0.06, grad=(0.7, 1.05))
        m.mesh([(-0.78, -1.8, 0.5), (0.78, -1.8, 0.5), (0.86, 0.85, 0.53), (-0.86, 0.85, 0.53), (0, 2.2, 0.66)], [(0, 1, 2, 3), (3, 2, 4)], '#9a6a44', jit=0.03)
        for y in (-0.9, 0.3):
            m.box((1.6, 0.3, 0.06), (0, y, 0.52), WOOD2, jit=0.03)
        m.box((1.9, 0.08, 0.12), (0, -1.9, 0.56), '#c8503a', jit=0)
        m.cyl(0.05, 2.0, (0, 1.2, 1.5), WOOD_D, seg=5)
        lantern(m, 0, 1.2, 2.75, glow='glow_cyan', s=1.3, hang=False)
        m.box((0.05, 0.05, 2.2), (0.8, -0.6, 0.9), WOOD2, rot=(60, 0, 20), jit=0)   # oar


@model('bld_capital_hearthfolk')
def _(m):
    # Crumbton: the mill with the big water wheel, and the bakery beside it
    house(m, 6, 5, 4.4, wall=PLASTER, roof=ROOF_RED, roof2=ROOF_RED2, rows=5, stone_h=1.4)
    door(m, -0.8, -2.5, 0, w=1.1, h=2.1)
    window(m, 1.4, -2.5, 2.5, shutters='#5a8a5a'); window(m, -0.8, -2.5, 3.5, w=0.7, h=0.7)
    window(m, 0, 2.5, 2.5, face='+y'); window(m, -3.0, 0.5, 2.6, face='-x', shutters='#5a8a5a')
    sack(m, 0.6, -3.0, 0, rz=20); sack(m, 1.2, -3.1, 0, rz=-30, s=0.9); sack(m, 0.9, -3.0, 0.42, rz=60, s=0.85)
    # wheel on the +x side, axle through the wall, the race it sits in
    m.box((2.6, 7.0, 0.5), (4.6, 0, 0.0), STONE2, jit=0.05)
    m.box((1.5, 6.6, 0.06), (4.6, 0, 0.27), '#3f7fa0', mat='water', jit=0)
    with m.at((4.3, 0, 2.5), rot=(0, 90, 0)):
        for r in (2.3, 1.9):
            for k in range(16):
                a = math.tau * k / 16
                for zz in (-0.42, 0.42):
                    m.box((0.14, math.tau * r / 16 + 0.05, 0.1), (math.cos(a) * r, math.sin(a) * r, zz), WOOD_D, rot=(0, 0, math.degrees(a)), jit=0.06)
        for k in range(16):
            a = math.tau * k / 16 + 0.2
            m.box((0.55, 0.06, 0.86), (math.cos(a) * 2.1, math.sin(a) * 2.1, 0), WOOD, rot=(0, 0, math.degrees(a)), jit=0.08)
        for k in range(4):
            for zz in (-0.42, 0.42):
                m.box((4.0, 0.12, 0.08), (0, 0, zz), TIMBER2, rot=(0, 0, k * 45), jit=0.04)
        m.cyl(0.22, 1.5, (0, 0, 0), IRON2, seg=8)
    m.box((0.5, 0.6, 2.4), (5.25, 0, 1.2), STONE, jit=0.05)
    # bakery annex on the -x side
    with m.at((-5.2, -0.4, 0)):
        house(m, 4.0, 3.6, 2.9, wall=PLASTER2, roof=THATCH, roof2=THATCH2, rows=4, stone_h=0.6, roof_h=1.9)
        door(m, 0.8, -1.8, 0, w=0.95, h=1.9, color='#8a4a34')
        window(m, -0.8, -1.8, 1.7, w=1.2, h=0.9)
        m.box((1.5, 0.45, 0.08), (-0.8, -2.1, 1.15), WOOD2, jit=0.03)
        for i in range(4):
            m.blob(0.16, (-1.3 + i * 0.33, -2.12, 1.28), '#d9a45a', scale=(1.3, 0.8, 0.7), sub=1, amp=0.06)   # loaves
        sign_board(m, -0.8, -1.95, 2.55, w=1.3, h=0.45, color=CLOTH_Y, icon='#d9a45a')
        chimney(m, -1.3, 0.8, 3.0, 2.2, s=0.8, color='#a05a44', smoke_glow='glow_fire')
        awning(m, 1.6, 0.8, -0.8, -1.85, 2.3, colors=(CLOTH_Y, CLOTH_C), drop=0.3)
    m.cyl(0.08, 3.0, (-2.4, -3.6, 1.5), WOOD_D, seg=5); lantern(m, -2.0, -3.6, 2.7); m.box((0.5, 0.05, 0.05), (-2.2, -3.6, 3.0), IRON, jit=0)


@model('bld_capital_mosskin')
def _(m):
    # The Mulch Halls: a giant shelf fungus with windows
    H = 6.6
    m.cyl(2.0, 1.2, (0, 0, 0.5), '#cfc5a8', r2=1.5, seg=12, grad=(0.6, 0.95), jit=0.04)
    m.cyl(1.5, H - 1.0, (0, 0, 1.0 + (H - 1.0) / 2), '#e3dcc6', r2=1.1, seg=12, grad=(0.8, 1.05), jit=0.03)
    for k in range(7):
        a = math.tau * k / 7
        m.blob(0.75, (math.cos(a) * 1.8, math.sin(a) * 1.8, 0.2), '#bdb294', scale=(1.2, 1.2, 0.8), sub=1, flat=-0.2)   # root flare
    # gills, then the cap
    m.cyl(4.0, 0.6, (0, 0, H - 0.25), '#b89a86', r2=1.2, seg=16, caps=False, grad=(1.0, 0.7), jit=0.06)
    m.blob(4.3, (0, 0, H), '#c0483a', scale=(1, 0.9, 0.5), sub=3, amp=0.05, flat=0.0, top='#e8784a', grad=(0.72, 1.1))
    for k in range(11):
        a, r = m.rnd.uniform(0, math.tau), m.rnd.uniform(0.5, 3.4)
        s = m.rnd.uniform(0.28, 0.6)
        z = H + 2.12 * math.sqrt(max(0.0, 1 - (r / 4.25) ** 2))
        m.blob(s, (math.cos(a) * r, math.sin(a) * r * 0.9, z), '#f4ead0', scale=(1, 1, 0.3), sub=1, amp=0.05)
    # two lower shelves, each a balcony
    for (x, y, z, r, c0, c1) in ((2.3, -0.4, 3.3, 2.3, '#7a5aa8', '#a88ad8'), (-2.2, 0.6, 2.2, 1.9, '#d09a3a', '#f0c860')):
        m.cyl(r * 0.95, 0.3, (x, y, z - 0.1), '#b89a86', r2=0.4, seg=12, caps=False, grad=(1.0, 0.7))
        m.blob(r, (x, y, z), c0, scale=(1, 0.85, 0.34), sub=2, amp=0.06, flat=0.0, top=c1)
        for k in range(4):
            a = math.tau * k / 4 + 0.5
            m.blob(0.26, (x + math.cos(a) * r * 0.5, y + math.sin(a) * r * 0.42, z + r * 0.27), '#f4ead0', scale=(1, 1, 0.3), sub=1)
    door(m, 0, -1.62, 0.0, w=1.1, h=2.0, color='#6b4a30', frame='#8a6a48', arch=True)
    for a_deg, z in ((-35, 3.4), (30, 4.6), (-70, 2.0), (75, 3.0), (180, 3.6), (-140, 4.4), (0, 5.3), (130, 2.2)):
        a = math.radians(a_deg - 90)
        rr = 1.5 - (z - 1.0) / (H - 1.0) * 0.4 + 0.03
        with m.at((math.cos(a) * rr, math.sin(a) * rr, z), rz=a_deg):
            m.cyl(0.36, 0.14, (0, 0, 0), '#8a6a48', seg=8, rot=(90, 0, 0), jit=0)
            m.cyl(0.26, 0.18, (0, -0.02, 0), '#8dff7a', mat='glow_green', seg=8, rot=(90, 0, 0), jit=0)
    # glowing gill lamps under the rim, small mushrooms on the roof and at the foot
    for k in range(9):
        a = math.tau * k / 9
        m.blob(0.2, (math.cos(a) * 3.7, math.sin(a) * 3.3, H - 0.12), '#8dff7a', mat='glow_green', sub=1, amp=0.0)
    for x, y, z, s, c in ((-1.6, 1.4, H + 1.9, 1.0, '#e8b05a'), (1.4, -0.6, H + 2.0, 0.8, '#e8dcc0'), (-3.2, -2.8, 0, 1.4, '#c0483a'), (3.6, -2.9, 0, 1.1, '#7a5aa8'), (-4.0, -1.2, 0, 0.8, '#d09a3a')):
        m.cyl(0.14 * s, 0.9 * s, (x, y, z + 0.45 * s), '#e3dcc6', seg=6)
        m.blob(0.5 * s, (x, y, z + 0.9 * s), c, scale=(1, 1, 0.5), sub=1, flat=0.0, amp=0.08)
    lantern(m, -0.95, -1.9, 2.3, glow='glow_green', hang=False); lantern(m, 0.95, -1.9, 2.3, glow='glow_green', hang=False)


@model('bld_capital_brassborn')
def _(m):
    # Gearhold: a terrace gate over the huge counting engine
    m.jit = 0.05
    for i in range(3):
        w, d = 10 - i * 2.0, 6 - i * 1.2
        m.box((w, d, 1.0), (0, i * 0.4, 0.5 + i), STONE if i % 2 == 0 else STONE2, grad=(0.8, 1.03))
        with m.at((0, i * 0.4, i)):
            brick_face(m, w, 1.0, -d / 2, face='-y', course=0.5, brick=1.1, colors=(STONE, STONE2, STONE_L), depth=0.06)
            brick_face(m, d, 1.0, -w / 2, face='+x', course=0.5, brick=1.1, colors=(STONE, STONE2, STONE_L), depth=0.06)
            brick_face(m, d, 1.0, -w / 2, face='-x', course=0.5, brick=1.1, colors=(STONE, STONE2, STONE_L), depth=0.06)
        m.box((w + 0.2, d + 0.2, 0.12), (0, i * 0.4, 1.0 + i), STONE_L, jit=0.02)
    for i in range(6):                                                         # stairs up the front
        m.box((2.6, 0.5, 0.34), (0, -3.25 + i * 0.42, 0.17 + i * 0.33), STONE_L, jit=0.03)
    for x in (-2.6, 2.6):
        m.box((1.5, 1.5, 0.4), (x, -1.9, 2.2), IRON2, jit=0.03)
        m.box((1.2, 1.2, 4.6), (x, -1.9, 4.7), BRASS, grad=(0.72, 1.05), jit=0.04)
        for z in (3.2, 4.7, 6.2):
            m.box((1.32, 1.32, 0.14), (x, -1.9, z), BRASS2, jit=0.02)
        m.box((0.5, 0.1, 1.6), (x, -2.52, 4.6), '#ffd58a', mat='glow_warm', jit=0)
        m.box((1.5, 1.5, 0.3), (x, -1.9, 7.1), IRON2, jit=0.03)
        m.cyl(0.35, 1.4, (x, -1.9, 7.9), IRON2, r2=0.25, seg=8)                # stacks
        m.cyl(0.3, 0.12, (x, -1.9, 8.62), '#ff8a2a', mat='glow_fire', seg=8, jit=0)
    m.box((6.6, 1.3, 1.0), (0, -1.9, 7.3), BRASS, jit=0.04)
    m.box((6.9, 1.5, 0.16), (0, -1.9, 7.85), BRASS2, jit=0.02)
    gear(m, 0.8, 0.2, (0, -2.6, 7.3), color=BRASS2, teeth=8)
    m.box((3.8, 0.2, 4.2), (0, -1.9, 4.1), IRON, jit=0.03)                    # the gate itself
    for x in (-1.3, 0, 1.3):
        m.box((0.12, 0.26, 4.2), (x, -1.92, 4.1), IRON2, jit=0)
    for z in (2.8, 4.1, 5.4):
        m.box((3.8, 0.26, 0.12), (0, -1.92, z), IRON2, jit=0)
    # the counting engine behind the gate
    gear(m, 2.3, 0.4, (-1.6, 1.4, 5.9), teeth=12)
    gear(m, 1.6, 0.4, (1.45, 1.55, 7.0), color=BRASS2, teeth=9)
    gear(m, 1.0, 0.4, (3.3, 1.4, 5.3), teeth=7)
    gear(m, 1.2, 0.4, (-3.8, 1.5, 3.7), color=BRASS2, teeth=8)
    m.box((7.6, 1.0, 3.0), (0, 2.1, 4.4), IRON2, jit=0.04, grad=(0.7, 1.0))
    for x in (-3.0, -1.0, 1.0, 3.0):
        m.box((0.9, 0.1, 0.5), (x, 1.58, 3.6), '#ffd58a', mat='glow_warm', jit=0)   # tally windows
    # pipes
    for x, h in ((-4.6, 5.0), (4.6, 4.2)):
        m.cyl(0.22, h, (x, 1.2, h / 2 + 1.0), BRASS2, seg=8, grad=(0.75, 1.05))
        m.cyl(0.3, 0.2, (x, 1.2, h + 1.0), IRON2, seg=8)
        m.cyl(0.22, 1.6, (x * 0.83, 1.2, h * 0.6 + 1.0), BRASS2, seg=8, rot=(0, 90, 0))
    lamp = '#ffd58a'
    for x in (-1.7, 1.7):
        m.cyl(0.08, 1.6, (x, -3.3, 0.8), IRON, seg=6); m.blob(0.2, (x, -3.3, 1.75), lamp, mat='glow_warm', sub=1, amp=0)


@model('bld_capital_tuskling')
def _(m):
    # Snoutfall: a sod longhouse by a mud spring
    EARTH, SOD, SOD2 = '#7a5a3c', '#6f8f42', '#86a650'
    m.box((10.2, 5.2, 0.5), (0, 0, 0.25), STONE_D, jit=0.05)
    for f, span, off in (('-y', 10, 2.6), ('+y', 10, 2.6), ('+x', 5, 5.1), ('-x', 5, 5.1)):
        stones(m, int(span * 2), (-span / 2, span / 2, 0.0, 0.55), face=f, y=-off - 0.05, smin=0.4, smax=0.8, colors=(ROCK, ROCK2, ROCK_D), depth=0.1)
    m.box((10, 5, 1.9), (0, 0, 1.4), EARTH, jit=0.05, grad=(0.75, 1.02), taper=(0.99, 0.94))
    for x in (-4.2, -2.1, 2.1, 4.2):
        m.box((0.3, 0.2, 1.9), (x, -2.5, 1.4), BARK2, jit=0.04)
    m.gable_wall(5, 2.6, 5.0, EARTH, 2.3)
    m.gable(10, 5, 2.6, (0, 0, 2.3), SOD, color2=SOD2, over=0.6, rows=5, cols=9, thick=0.3)
    for k in range(14):                                                        # grass growing on the roof
        x, s = m.rnd.uniform(-5, 5), m.rnd.choice((-1, 1))
        t = m.rnd.uniform(0.15, 0.9)
        grass_tuft(m, x, s * 3.1 * (1 - t) * 0.92, n=3, h=0.35, color='#5f8a3a', tip='#a8c060', z=1.84 + 3.2 * t)
    for sx in (-1, 1):                                                         # crossed tusks at each gable
        for sy in (-1, 1):
            with m.at((sx * 5.55, 0, 4.7), rot=(sy * 28, 0, 0)):
                m.cyl(0.16, 1.1, (0, 0, 0.3), '#ece2c8', r2=0.1, seg=6)
                m.cone(0.1, 0.9, (0, sy * 0.1, 1.25), '#f6eeda', seg=6, rot=(-sy * 14, 0, 0))
    door(m, 0, -2.5, 0.5, w=1.5, h=2.0, color='#8a5a3a', frame=BARK2)
    m.poly([(-0.7, -2.7, 2.45), (0.7, -2.7, 2.45), (0.5, -2.72, 1.3), (-0.6, -2.72, 1.1)][::-1], '#a8643a', mat='env_ds')   # hide flap
    for x in (-3.2, 3.2):
        window(m, x, -2.5, 1.7, w=0.7, h=0.6, frame=BARK2, glow='glow_fire')
    m.box((0.5, 0.5, 0.5), (-2.5, 0.6, 5.0), STONE_D, jit=0); m.box((0.3, 0.3, 0.1), (-2.5, 0.6, 5.3), '#ff8a2a', mat='glow_fire', jit=0)
    # mud spring
    m.disc(2.5, (4.6, -5.2, 0.04), '#5a4230', seg=14, jit=0.04)
    for k in range(9):
        a = math.tau * k / 9
        m.blob(0.45, (4.6 + math.cos(a) * 2.3, -5.2 + math.sin(a) * 2.3, 0.1), m.rnd.choice((ROCK, ROCK_D, '#6a5038')), scale=(1.2, 1, 0.6), sub=1, flat=-0.1)
    m.disc(1.9, (4.6, -5.2, 0.09), '#7a6a4a', seg=14, mat='water', jit=0)
    for x, y, s in ((4.2, -5.0, 0.3), (5.2, -5.6, 0.2), (4.9, -4.5, 0.16)):
        m.blob(s, (x, y, 0.1), '#8a7450', scale=(1, 1, 0.5), sub=1, amp=0.0)
    # totem, drying rack, fire pit
    with m.at((-4.4, -4.6, 0)):
        m.cyl(0.34, 3.6, (0, 0, 1.8), BARK, r2=0.28, seg=8, grad=(0.7, 1.05))
        for z, c in ((0.9, '#b8503a'), (1.9, '#e2b53a'), (2.9, '#4f8a8a')):
            m.box((0.8, 0.7, 0.5), (0, 0, z), c, jit=0.04)
            m.box((0.14, 0.08, 0.14), (-0.18, -0.36, z + 0.08), '#f6eeda', jit=0); m.box((0.14, 0.08, 0.14), (0.18, -0.36, z + 0.08), '#f6eeda', jit=0)
        for sx in (-1, 1):
            m.cone(0.09, 0.6, (sx * 0.5, -0.2, 2.1), '#f6eeda', seg=5, rot=(0, sx * 60, 0))
        m.box((1.8, 0.12, 0.5), (0, 0, 3.3), '#b8503a', jit=0.03)
    with m.at((-1.6, -5.2, 0)):
        for sx in (-1, 1):
            m.cyl(0.05, 1.6, (sx * 0.9, 0, 0.8), BARK2, seg=5)
        m.cyl(0.04, 1.9, (0, 0, 1.5), BARK2, seg=5, rot=(0, 90, 0))
        for x in (-0.5, 0, 0.5):
            m.poly([(x - 0.16, 0, 1.5), (x + 0.16, 0, 1.5), (x + 0.12, 0, 0.9), (x - 0.12, 0, 0.95)], '#a8643a', mat='env_ds')
    for k in range(7):
        a = math.tau * k / 7
        m.blob(0.2, (1.2 + math.cos(a) * 0.6, -4.6 + math.sin(a) * 0.6, 0.08), ROCK_D, sub=1, flat=-0.08)
    m.cone(0.28, 0.6, (1.2, -4.6, 0.35), '#ff8a2a', mat='glow_fire', seg=6)


@model('bld_capital_glimmerfae')
def _(m):
    # Wickhaven: a lighthouse on a sea stack with stacked piers
    m.disc(6.0, (0, 0, 0.03), '#3f8fa8', seg=20, mat='water', jit=0)
    m.blob(3.3, (0, 0, 1.2), ROCK, scale=(1.05, 1.0, 1.0), sub=3, amp=0.12, flat=-1.2, top=ROCK_L, grad=(0.62, 1.05))
    m.cyl(2.6, 1.6, (0, 0, 3.6), ROCK2, r2=2.2, seg=10, grad=(0.85, 1.05), jit=0.06)
    for k in range(8):
        a = math.tau * k / 8 + 0.2
        m.blob(m.rnd.uniform(0.6, 1.1), (math.cos(a) * 3.3, math.sin(a) * 3.3, 0.3), m.rnd.choice((ROCK, ROCK_D)), sub=1, flat=-0.3, amp=0.2)
    for k in range(6):
        a = math.tau * k / 6
        m.blob(0.5, (math.cos(a) * 2.2, math.sin(a) * 2.2, 4.3), MOSS, scale=(1.3, 1.3, 0.3), sub=1)
    # tower
    m.cyl(1.25, 0.6, (0, 0, 4.7), STONE2, seg=12, jit=0.04)
    m.cyl(1.1, 6.6, (0, 0, 8.3), '#f2efe6', r2=0.78, seg=12, grad=(0.8, 1.05), jit=0.02)
    for z, r in ((6.0, 1.06), (8.3, 0.95), (10.6, 0.84)):
        m.cyl(r + 0.02, 0.9, (0, 0, z), '#c8483a', r2=r - 0.07, seg=12, caps=False, jit=0.03)
    door(m, 0, -1.12, 4.4, w=0.7, h=1.5, color='#3f6f8a', step=False)
    for a_deg, z in ((40, 7.2), (-60, 9.4), (150, 8.2)):
        a = math.radians(a_deg - 90)
        with m.at((math.cos(a) * 0.95, math.sin(a) * 0.95, z), rz=a_deg):
            m.box((0.34, 0.1, 0.5), (0, 0, 0), '#6af0ff', mat='glow_cyan', jit=0)
    m.cyl(1.25, 0.14, (0, 0, 11.7), STONE2, seg=12)
    for k in range(12):
        a = math.tau * k / 12
        m.box((0.05, 0.05, 0.5), (math.cos(a) * 1.18, math.sin(a) * 1.18, 12.0), IRON, jit=0)
    m.cyl(1.2, 0.05, (0, 0, 12.25), IRON, seg=12, caps=False)
    m.cyl(0.66, 1.2, (0, 0, 12.4), '#6af0ff', mat='glow_cyan', seg=10, jit=0)
    for k in range(5):
        a = math.tau * k / 5
        m.box((0.07, 0.07, 1.2), (math.cos(a) * 0.7, math.sin(a) * 0.7, 12.4), IRON, jit=0)
    m.cone(1.0, 1.2, (0, 0, 13.6), '#c8483a', seg=10)
    m.blob(0.14, (0, 0, 14.3), GOLD, sub=1, amp=0)
    # stacked piers winding round the stack
    for i, (a_deg, z, L) in enumerate(((-90, 0.9, 4.6), (-20, 2.0, 3.6), (60, 3.1, 3.2), (140, 1.4, 4.0))):
        a = math.radians(a_deg)
        with m.at((math.cos(a) * 4.0, math.sin(a) * 4.0, 0), rz=a_deg + 90):
            planks(m, 2.0, L, z, color=WOOD, along='x', pw=0.36)
            for sx in (-0.9, 0.9):
                for y in (-L / 2 + 0.2, L / 2 - 0.2):
                    m.cyl(0.1, z + 0.5, (sx, y, z / 2 - 0.2), BARK, seg=5, grad=(0.6, 1.0))
            m.cyl(0.05, 1.3, (0.9, -L / 2 + 0.2, z + 0.65), WOOD_D, seg=5)
            lantern(m, 0.9, -L / 2 + 0.2, z + 1.45, glow='glow_cyan', hang=False)
            if i % 2 == 0:
                crate(m, -0.4, 0.5, z, 0.5, rz=20)
            else:
                barrel(m, -0.3, 0.2, z, r=0.26, h=0.6)


@model('bld_vane_warehouse')
def _(m):
    COR, COR2 = '#9aa0a8', '#868c95'
    m.box((12.2, 8.2, 0.5), (0, 0, 0.25), '#5a5a5e', jit=0.02)
    m.box((12, 8, 5.5), (0, 0, 3.25), COR, jit=0.02, grad=(0.8, 1.02))
    for f, span, off in (('-y', 12, 4.0), ('+y', 12, 4.0), ('+x', 8, 6.0), ('-x', 8, 6.0)):
        with m.at((0, 0, 0), rz=FACE[f]):
            n = int(span / 0.5)
            for i in range(n):
                m.box((0.16, 0.08, 5.4), (-span / 2 + 0.25 + i * 0.5, -off - 0.03, 3.25), COR2 if i % 2 else lighten(COR, 1.06), jit=0.03)
    # barrel roof
    seg = 12
    for i in range(seg):
        a0, a1 = math.pi * i / seg, math.pi * (i + 1) / seg
        c = COR2 if i % 2 else COR
        m.poly([(-6.15, -math.cos(a0) * 4.15, 6.0 + math.sin(a0) * 2.2), (6.15, -math.cos(a0) * 4.15, 6.0 + math.sin(a0) * 2.2),
                (6.15, -math.cos(a1) * 4.15, 6.0 + math.sin(a1) * 2.2), (-6.15, -math.cos(a1) * 4.15, 6.0 + math.sin(a1) * 2.2)], c, jit=0.03)
    for sx in (-1, 1):
        pts = [(sx * 6.0, -math.cos(math.pi * i / seg) * 4.0, 6.0 + math.sin(math.pi * i / seg) * 2.1) for i in range(seg + 1)]
        m.poly(pts[::sx], COR2, jit=0.02)
    # roll door, staff door, loading dock
    m.box((5.0, 0.16, 4.2), (-2.6, -4.06, 2.6), IRON2, jit=0.02)
    for k in range(10):
        m.box((5.0, 0.2, 0.06), (-2.6, -4.08, 0.7 + k * 0.42), IRON, jit=0)
    m.box((5.4, 0.3, 0.3), (-2.6, -4.1, 4.85), '#e2b53a', jit=0.02)
    door(m, 3.6, -4.0, 0.5, w=1.1, h=2.2, color='#a8322c', frame=IRON2, step=False)
    m.box((6.4, 2.2, 0.5), (-2.6, -5.1, 0.25), '#6a6a6e', jit=0.03)
    m.box((1.6, 1.2, 0.5), (3.6, -4.6, 0.25), '#6a6a6e', jit=0.03)
    for k in range(6):
        m.box((0.5, 0.06, 0.3), (-5.4 + k * 1.1, -6.22, 0.3), '#e2b53a' if k % 2 else '#2a2a2e', jit=0)
    for x, y, rz in ((-4.6, -5.3, 8), (-3.3, -5.5, -12)):                     # pallets of crates
        with m.at((x, y, 0.5), rz=rz):
            planks(m, 1.1, 1.1, 0.14, color=WOOD2, pw=0.22)
            crate(m, -0.25, -0.2, 0.14, 0.55); crate(m, 0.3, 0.2, 0.14, 0.5, rz=20); crate(m, 0.0, 0.0, 0.7, 0.45, rz=40)
    # sign: a roof over a V
    m.box((4.4, 0.2, 2.6), (2.6, -4.15, 5.3), '#f0f0ee', jit=0.01)
    m.box((4.6, 0.24, 0.14), (2.6, -4.16, 6.65), IRON2, jit=0); m.box((4.6, 0.24, 0.14), (2.6, -4.16, 3.95), IRON2, jit=0)
    with m.at((2.6, -4.3, 5.2)):
        m.box((1.5, 0.1, 0.26), (-0.5, 0, 0.72), '#ff4a3a', mat='glow_red', rot=(0, -32, 0), jit=0)
        m.box((1.5, 0.1, 0.26), (0.5, 0, 0.72), '#ff4a3a', mat='glow_red', rot=(0, 32, 0), jit=0)
        m.box((1.3, 0.1, 0.24), (-0.34, 0, -0.2), '#ff4a3a', mat='glow_red', rot=(0, 62, 0), jit=0)
        m.box((1.3, 0.1, 0.24), (0.34, 0, -0.2), '#ff4a3a', mat='glow_red', rot=(0, -62, 0), jit=0)
    for x in (-5.6, 0.4, 5.6):
        m.box((0.5, 0.3, 0.14), (x, -4.25, 5.6), IRON, jit=0)
        m.box((0.4, 0.2, 0.06), (x, -4.3, 5.51), '#f4f8ff', mat='glow_white', jit=0)
    for x in (-3.0, 3.0):
        m.box((0.9, 0.9, 0.7), (x, 1.0, 8.3), COR2, jit=0.03); m.cyl(0.3, 0.3, (x, 1.0, 8.8), IRON2, seg=8)


# ---------------------------------------------------------------- the Two Rocks, nodes, loot
@model('rock_a')
def _(m):
    m.blob(0.86, (0, 0.05, 0.62), ROCK, scale=(1.12, 0.95, 0.92), sub=3, amp=0.16, flat=-0.62, top=ROCK_L, grad=(0.62, 1.08), jit=0.06)
    m.blob(0.58, (0.36, 0.3, 1.08), ROCK2, scale=(1, 1, 0.82), sub=2, amp=0.16, grad=(0.8, 1.1), jit=0.06)
    m.blob(0.44, (-0.56, 0.22, 0.34), ROCK_D, sub=2, amp=0.16, flat=-0.34, jit=0.06)
    # the worn, polished side where Grubb has sniffed every lap for ten thousand years
    m.blob(0.52, (0.04, -0.42, 0.74), '#cfcabb', scale=(1.0, 0.56, 0.9), sub=3, amp=0.03, top='#e6e1d2', jit=0.01, smooth=True)
    m.blob(0.3, (-0.2, 0.3, 1.2), MOSS, scale=(1.3, 1.3, 0.35), sub=1)
    m.blob(0.24, (0.62, 0.5, 0.95), MOSS2, scale=(1.3, 1.3, 0.35), sub=1)
    for x, y, s in ((0.95, -0.5, 0.16), (-0.9, -0.45, 0.2), (-1.0, 0.6, 0.13), (0.7, 0.9, 0.17)):
        m.blob(s, (x, y, s * 0.4), ROCK_D, sub=1, flat=-s * 0.4)
    for x, y in ((1.0, 0.1), (-0.3, -0.95), (-0.95, 0.1), (0.2, 1.0)):
        grass_tuft(m, x, y, n=4, h=0.34)


@model('rock_b')
def _(m):
    m.blob(0.8, (0, 0, 0.56), ROCK2, scale=(1.06, 0.9, 0.86), sub=3, amp=0.2, flat=-0.56, top=ROCK_L, grad=(0.62, 1.06), jit=0.06)
    m.blob(0.46, (-0.14, 0.06, 1.02), ROCK, scale=(1.1, 1, 0.7), sub=2, amp=0.18, jit=0.06)
    for x, y, z, s in ((-0.32, 0.22, 1.3, 0.34), (0.3, 0.34, 0.98, 0.3), (0.5, -0.14, 0.9, 0.26), (-0.55, -0.3, 0.78, 0.3), (0.1, -0.5, 0.9, 0.22)):
        m.blob(s, (x, y, z), m.rnd.choice((MOSS, MOSS2)), scale=(1.25, 1.25, 0.4), sub=1, amp=0.2)
    # the chain loop point
    m.box((0.16, 0.16, 0.16), (0.78, 0, 0.56), IRON, jit=0)
    with m.at((0.95, 0, 0.56), rot=(90, 0, 0)):
        for k in range(8):
            a = math.tau * k / 8
            m.box((0.05, 0.16, 0.05), (math.cos(a) * 0.17, math.sin(a) * 0.17, 0), IRON2, rot=(0, 0, math.degrees(a)), jit=0)
    for x, y in ((0.2, -0.85), (-0.8, 0.3), (0.5, 0.8)):
        grass_tuft(m, x, y, n=4, h=0.3)


@model('node_herb')
def _(m):
    m.blob(0.34, (0, 0, 0.02), '#5a4230', scale=(1.25, 1.25, 0.3), sub=1, flat=0.0)
    for i in range(9):
        a = math.radians(i * 40 + m.rnd.uniform(-10, 10))
        L = m.rnd.uniform(0.38, 0.6)
        dx, dy = math.cos(a), math.sin(a)
        px, py = -dy * 0.11, dx * 0.11
        b = (dx * 0.06, dy * 0.06)
        mid = (dx * L * 0.55, dy * L * 0.55, L * 0.62)
        tip = (dx * L, dy * L, L * 0.5)
        m.mesh([(b[0], b[1], 0.04), (mid[0] - px, mid[1] - py, mid[2]), (mid[0] + px, mid[1] + py, mid[2]), tip],
               [(0, 2, 1), (1, 2, 3)], '#4f9a44', top='#9ad85a', mat='env_ds', grad=(0.75, 1.1), jit=0.08)
    for i in range(3):
        a = math.radians(i * 120 + 20)
        x, y = math.cos(a) * 0.1, math.sin(a) * 0.1
        m.cyl(0.02, 0.6, (x, y, 0.3), '#5fa84a', seg=4)
        m.blob(0.085, (x, y, 0.64), '#f6f2e4', sub=1, amp=0.1)
        m.blob(0.035, (x, y, 0.71), '#f2d04a', sub=1, amp=0)


@model('node_ore')
def _(m):
    m.blob(0.62, (0, 0, 0.36), ROCK_D, scale=(1.15, 0.85, 0.75), sub=2, amp=0.24, flat=-0.36, top=ROCK, jit=0.07)
    m.blob(0.4, (0.3, 0.16, 0.72), ROCK, scale=(1, 0.9, 0.7), sub=2, amp=0.24, jit=0.07)
    for x, y, z, rx, ry, s in ((-0.36, -0.3, 0.5, 20, -25, 1.0), (0.06, -0.38, 0.62, -10, 10, 0.8), (0.42, -0.1, 0.98, 15, 30, 0.9), (-0.1, 0.2, 0.9, -25, -10, 0.7), (0.5, -0.36, 0.4, 30, 40, 0.6)):
        m.cone(0.13 * s, 0.5 * s, (x, y, z), '#e9c860', seg=5, rot=(rx, ry, 0), top='#fff2b0', grad=(0.8, 1.2), jit=0.05)
    for x, y, z in ((-0.2, -0.42, 0.3), (0.3, -0.34, 0.68), (0.0, -0.3, 0.84)):
        m.box((0.3, 0.06, 0.09), (x, y, z), '#e9c860', rot=(0, m.rnd.uniform(-30, 30), 0), jit=0.04)


@model('loot_crate')
def _(m):
    crate(m, 0, 0, 0, 0.62)
    m.box((0.3, 0.02, 0.3), (0, -0.325, 0.31), '#c8503a', rot=(0, 45, 0), jit=0)


@model('loot_chest')
def _(m):
    C1, C2 = '#8a5a34', '#6e4628'
    m.box((0.84, 0.54, 0.36), (0, 0, 0.18), C1, jit=0.05, grad=(0.75, 1.02))
    n = 6
    for i in range(n):                                                          # barrel lid
        a0, a1 = math.pi * i / n, math.pi * (i + 1) / n
        m.poly([(-0.42, -math.cos(a0) * 0.27, 0.36 + math.sin(a0) * 0.22), (0.42, -math.cos(a0) * 0.27, 0.36 + math.sin(a0) * 0.22),
                (0.42, -math.cos(a1) * 0.27, 0.36 + math.sin(a1) * 0.22), (-0.42, -math.cos(a1) * 0.27, 0.36 + math.sin(a1) * 0.22)], C1 if i % 2 else C2, jit=0.05)
    for sx in (-1, 1):
        m.poly([(sx * 0.42, -math.cos(math.pi * i / n) * 0.27, 0.36 + math.sin(math.pi * i / n) * 0.22) for i in range(n + 1)][::sx], C2, jit=0.02)
        for i in range(n):
            a = math.pi * (i + 0.5) / n
            m.box((0.07, 0.15, 0.03), (sx * 0.36, -math.cos(a) * 0.28, 0.36 + math.sin(a) * 0.23), GOLD, rot=(math.degrees(a) - 90, 0, 0), jit=0.02)
        m.box((0.07, 0.56, 0.38), (sx * 0.36, 0, 0.18), GOLD, jit=0.03)
    m.box((0.86, 0.56, 0.05), (0, 0, 0.36), GOLD, jit=0.02)
    m.box((0.16, 0.06, 0.2), (0, -0.29, 0.34), GOLD, jit=0); m.box((0.05, 0.07, 0.07), (0, -0.3, 0.3), IRON, jit=0)
    m.box((0.6, 0.02, 0.03), (0, -0.275, 0.385), '#ffd58a', mat='glow_warm', jit=0)


# ---------------------------------------------------------------- dungeon kit (4 m grid)
@model('dun_floor')
def _(m):
    m.box((4.0, 4.0, 0.2), (0, 0, -0.16), D_DARK, jit=0.0, grad=(0.9, 0.9))
    # flagstones on a 8x8 lattice: random 1x1, 2x1, 1x2, 2x2 slabs
    used = set()
    for i in range(8):
        for j in range(8):
            if (i, j) in used:
                continue
            w, h = m.rnd.choice(((1, 1), (2, 1), (1, 2), (2, 2), (2, 2), (3, 2), (2, 3)))
            w, h = min(w, 8 - i), min(h, 8 - j)
            if any((i + a, j + b) in used for a in range(w) for b in range(h)):
                w, h = 1, 1
            for a in range(w):
                for b in range(h):
                    used.add((i + a, j + b))
            c = m.rnd.choice((D_STONE, D_STONE, D_STONE2, '#a8a2ac', '#8e8a96'))
            m.box((w * 0.5 - 0.04, h * 0.5 - 0.04, 0.14), (-2 + (i + w / 2) * 0.5, -2 + (j + h / 2) * 0.5, -0.07 - m.rnd.uniform(0, 0.018)), c,
                  jit=0.06, grad=(0.9, 1.0), taper=0.97)


@model('dun_wall')
def _(m):
    m.box((4.0, 0.5, 3.0), (0, 0, 1.5), D_DARK, jit=0.0, grad=(0.8, 1.0))
    m.box((4.0, 0.72, 0.34), (0, 0, 0.17), D_STONE2, jit=0.03, grad=(0.7, 0.95))
    for f in ('-y', '+y'):
        brick_face(m, 4.0, 2.4, -0.25, face=f, course=0.4, brick=0.84, z0=0.34, depth=0.07)
    m.box((4.0, 0.7, 0.26), (0, 0, 2.87), D_TRIM, jit=0.02)
    for x in (-1.5, -0.5, 0.5, 1.5):
        m.box((0.92, 0.76, 0.1), (x, 0, 3.02), m.rnd.choice((D_STONE, D_TRIM, D_STONE2)), jit=0.05)


@model('dun_pillar')
def _(m):
    m.box((0.95, 0.95, 0.3), (0, 0, 0.15), D_STONE2, jit=0.04, grad=(0.7, 1.0))
    m.box((0.76, 0.76, 0.16), (0, 0, 0.38), D_TRIM, jit=0.03)
    m.cyl(0.3, 2.2, (0, 0, 1.56), D_STONE, seg=8, grad=(0.78, 1.04), jit=0.05)
    for z in (0.9, 1.6, 2.3):
        m.cyl(0.33, 0.07, (0, 0, z), D_STONE2, seg=8, jit=0.03)
    m.box((0.7, 0.7, 0.16), (0, 0, 2.74), D_TRIM, jit=0.03)
    m.box((0.95, 0.95, 0.22), (0, 0, 2.93), D_STONE, jit=0.04)


@model('dun_door')
def _(m):
    for sx in (-1, 1):
        m.box((1.0, 0.8, 2.6), (sx * 1.5, 0, 1.3), D_STONE2, jit=0.03, grad=(0.72, 1.0))
        with m.at((sx * 1.5, 0, 0)):
            brick_face(m, 1.0, 2.6, -0.4, face='-y', course=0.43, brick=0.5, depth=0.07, chip=0.0)
            brick_face(m, 1.0, 2.6, -0.4, face='+y', course=0.43, brick=0.5, depth=0.07, chip=0.0)
        m.box((1.1, 0.9, 0.3), (sx * 1.5, 0, 0.15), D_STONE, jit=0.03)
    arch(m, 2.0, 2.6, 0.84, (0, 0, 0), color=D_STONE, n=9, t=0.6)
    m.box((4.0, 0.8, 0.5), (0, 0, 3.95), D_STONE2, jit=0.03)
    m.box((4.1, 0.9, 0.16), (0, 0, 4.25), D_TRIM, jit=0.02)
    # doors standing open
    for sx in (-1, 1):
        with m.at((sx * 1.0, 0, 0), rz=sx * 70):
            with m.at((-sx * 0.5, 0, 0)):
                n = 3
                for i in range(n):
                    m.box((0.31, 0.1, 2.8), (-0.33 + i * 0.33, 0, 1.4), WOOD_D, jit=0.08)
                for z in (0.5, 1.4, 2.3):
                    m.box((1.0, 0.14, 0.12), (0, 0, z), IRON, jit=0)
                m.cyl(0.08, 0.16, (-sx * 0.3, 0, 1.3), IRON2, seg=8, rot=(90, 0, 0), jit=0)


@model('dun_stairs')
def _(m):
    # a stairwell going down, drawn above the floor it stands on: a stone kerb, steps fading into the dark
    for x, y, w, d in ((-1.35, 0.1, 0.4, 3.4), (1.35, 0.1, 0.4, 3.4), (0, 1.6, 3.1, 0.4)):
        m.box((w, d, 0.5), (x, y, 0.25), D_STONE2, jit=0.03)
        n = int(max(w, d) / 0.6)
        for k in range(n):
            if w > d:
                m.box((0.56, d + 0.08, 0.14), (x - w / 2 + 0.3 + k * 0.6, y, 0.55), m.rnd.choice((D_STONE, D_TRIM)), jit=0.05)
            else:
                m.box((w + 0.08, 0.56, 0.14), (x, y - d / 2 + 0.3 + k * 0.56, 0.55), m.rnd.choice((D_STONE, D_TRIM)), jit=0.05)
    m.box((2.3, 3.0, 0.04), (0, 0.1, 0.03), '#07060a', jit=0, grad=(1, 1))
    for i in range(6):
        k = 1.0 - i * 0.16
        m.box((2.3 - i * 0.05, 0.36, 0.05), (0, -1.2 + i * 0.44, 0.07), lighten(D_STONE if i % 2 else D_TRIM, k), jit=0.03, grad=(1, 1))
        m.box((2.3 - i * 0.05, 0.08, 0.04), (0, -0.98 + i * 0.44, 0.055), lighten(D_STONE2, k * 0.5), jit=0, grad=(1, 1))
    m.box((1.6, 0.5, 0.02), (0, 1.1, 0.06), '#ff8a2a', mat='glow_fire', jit=0)


@model('dun_torch')
def _(m):
    m.box((0.2, 0.08, 0.34), (0, 0.22, 1.95), IRON, jit=0)
    m.box((0.07, 0.34, 0.07), (0, 0.08, 1.92), IRON, rot=(-28, 0, 0), jit=0)
    m.cyl(0.11, 0.1, (0, -0.07, 2.02), IRON2, r2=0.14, seg=6, jit=0)
    m.cyl(0.05, 0.5, (0, -0.07, 2.1), WOOD_D, seg=6)
    m.cyl(0.085, 0.16, (0, -0.07, 2.36), '#3a2a20', seg=6)
    m.blob(0.13, (0, -0.07, 2.5), '#ff8a2a', mat='glow_fire', scale=(1, 1, 1.5), sub=1, amp=0.1)
    m.cone(0.08, 0.26, (0, -0.07, 2.72), '#ffd58a', mat='glow_warm', seg=5)


import envprops
importlib.reload(envprops)
envprops.register(prop, sys.modules[__name__])
import envrace
importlib.reload(envrace)
envrace.register(model, prop, sys.modules[__name__])
import envr3; importlib.reload(envr3); envr3.register(prop, sys.modules[__name__])


# ---------------------------------------------------------------- build
def build_one(name, fn):
    clear_scene()
    m = Model(name)
    fn(m)
    ob = m.to_object()
    export_glb(os.path.join(OUT, name + '.glb'))
    return ob


def tri_count(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


def main():
    os.makedirs(OUT, exist_ok=True)
    report = []
    for name, fn in MODELS.items():
        if ONLY and name not in ONLY:
            continue
        ob = build_one(name, fn)
        report.append((name, tri_count(ob)))
    if not ONLY or 'env_props' in ONLY or any(n in PROPS for n in ONLY):
        clear_scene()
        total = 0
        for name, fn in PROPS.items():
            m = Model(name)
            fn(m)
            ob = m.to_object()
            total += tri_count(ob)
            report.append(('prop:' + name, tri_count(ob)))
        export_glb(os.path.join(OUT, 'env_props.glb'))
        report.append(('env_props (total)', total))
    for n, t in report:
        print(f'ENV {n:34s} {t:6d} tris')
    print('ENV built', len(report), '->', OUT)
    if SHEET:
        import envsheet
        importlib.reload(envsheet)
        envsheet.render(SHEET, MODELS, PROPS, ONLY)


main()
