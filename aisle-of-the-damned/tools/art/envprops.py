"""Scatter props for Aisle of the Damned (trees, ground cover, rocks, fences, set dressing for every biome).
All of them go into one atlas, assets/blockout/env_props.glb, one object per prop, which js/scenery.js
instances. Called from environment.py (register), which also supplies the palette and shared parts.
"""
import math


def register(prop, E):
    globals().update({k: v for k, v in vars(E).items() if not k.startswith('__')})
    tau = math.tau

    # ------------------------------------------------------------ trees
    def trunk(m, h, r=0.3, color=None, lean=0.0, seg=6, flare=True):
        color = color or BARK
        if flare:
            m.cyl(r * 1.9, h * 0.16, (0, 0, h * 0.08), color, r2=r * 1.05, seg=seg, grad=(0.55, 0.85), jit=0.06)
        m.cyl(r, h, (lean * 0.5, 0, h / 2), color, r2=r * 0.62, seg=seg, grad=(0.7, 1.05), jit=0.06, rot=(0, math.degrees(math.atan2(lean, h)), 0))

    def canopy(m, parts, c0, c1):
        for i, (x, y, z, r, sz) in enumerate(parts):
            m.blob(r, (x, y, z), c0, scale=(1, 1, sz), sub=2 if i == 0 else 1, amp=0.2, top=c1, grad=(0.62, 1.12), jit=0.07)

    @prop('tree_oak')
    def _(m):
        trunk(m, 3.0, 0.34)
        m.cyl(0.14, 1.4, (0.55, 0, 2.6), BARK, r2=0.08, seg=5, rot=(0, 50, 0))
        m.cyl(0.12, 1.2, (-0.45, 0.2, 2.8), BARK, r2=0.07, seg=5, rot=(0, -48, 20))
        canopy(m, [(0, 0, 4.4, 2.2, 0.82), (1.5, 0.3, 3.7, 1.35, 0.8), (-1.4, -0.4, 3.8, 1.25, 0.8), (0.2, 1.2, 3.9, 1.2, 0.8), (0.1, -0.2, 5.6, 1.2, 0.7)], LEAF_D, LEAF2)

    @prop('tree_oak_b')
    def _(m):
        trunk(m, 3.8, 0.5, color=BARK2)
        for a in range(5):
            an = tau * a / 5
            m.cyl(0.2, 1.3, (math.cos(an) * 0.6, math.sin(an) * 0.6, 0.2), BARK2, r2=0.08, seg=5, rot=(math.degrees(math.sin(an)) * 1.1, -math.degrees(math.cos(an)) * 1.1 + 180, 0))
        m.cyl(0.2, 2.0, (0.8, 0.2, 3.4), BARK2, r2=0.1, seg=5, rot=(0, 55, 0))
        m.cyl(0.18, 1.8, (-0.7, -0.2, 3.6), BARK2, r2=0.1, seg=5, rot=(0, -50, 30))
        canopy(m, [(0, 0, 5.6, 2.9, 0.78), (2.1, 0.5, 4.6, 1.8, 0.78), (-2.0, -0.6, 4.8, 1.7, 0.78), (0.4, 1.8, 4.9, 1.6, 0.8), (-0.3, -1.7, 4.7, 1.5, 0.8), (0.2, 0, 7.2, 1.6, 0.7)], '#2f5f30', '#5f9a40')
        m.blob(0.5, (0.35, -0.3, 1.2), MOSS, scale=(0.5, 0.5, 1.5), sub=1)

    @prop('tree_birch')
    def _(m):
        trunk(m, 4.6, 0.17, color=BIRCH, lean=0.4, flare=False)
        for z in (0.8, 1.7, 2.5, 3.3):
            m.box((0.24, 0.24, 0.08), (0.4 * z / 4.6 * 0.5 + 0.05, 0, z), '#3a3a3a', jit=0)
        canopy(m, [(0.4, 0, 5.0, 1.4, 1.1), (0.9, 0.4, 4.2, 0.9, 0.9), (-0.3, -0.3, 4.3, 0.9, 0.9)], '#6f9a3a', '#b8d060')

    def pine(m, h, r, c0, c1, snow=False, tiers=4):
        trunk(m, h * 0.4, 0.22, color=BARK2, flare=False)
        for i in range(tiers):
            t = i / tiers
            rr = r * (1 - t * 0.72)
            z = h * (0.22 + 0.62 * t)
            m.cone(rr, h * 0.36, (0, 0, z + h * 0.18), c0, seg=7, top=c1, grad=(0.6, 1.1), jit=0.08, rot=(0, 0, i * 25))
            if snow:
                m.cone(rr * 0.72, h * 0.26, (0, 0, z + h * 0.24), SNOW, seg=7, grad=(0.86, 1.0), jit=0.02, rot=(0, 0, i * 25))

    @prop('tree_pine')
    def _(m): pine(m, 7.0, 1.9, '#27523a', PINE2)

    @prop('tree_pine_b')
    def _(m): pine(m, 9.0, 1.6, '#234a36', '#3d7a4c', tiers=5)

    @prop('tree_pine_snow')
    def _(m): pine(m, 7.0, 1.9, '#3a6a5a', '#6a9a8a', snow=True)

    @prop('tree_dead')
    def _(m):
        c = '#6a5a4c'
        trunk(m, 3.4, 0.26, color=c, lean=0.3)
        for x, y, z, ry, rz, L in ((0.5, 0, 2.9, 55, 0, 1.6), (-0.3, 0.1, 3.2, -50, 20, 1.5), (0.3, -0.2, 3.9, 20, 60, 1.3), (0.1, 0.3, 2.3, -65, -70, 1.1)):
            m.cyl(0.09, L, (x, y, z), c, r2=0.03, seg=5, rot=(0, ry, rz))
            m.cyl(0.04, L * 0.5, (x + math.sin(math.radians(ry)) * L * 0.5, y, z + L * 0.42), c, r2=0.015, seg=4, rot=(0, ry * 0.3, rz))

    @prop('tree_willow')
    def _(m):
        trunk(m, 3.2, 0.36, color='#5a4a36', lean=0.5)
        canopy(m, [(0.5, 0, 4.2, 2.1, 0.7)], '#4a6a34', '#8aa850')
        for k in range(12):
            a = tau * k / 12
            r = 1.9
            x, y = 0.5 + math.cos(a) * r, math.sin(a) * r
            L = m.rnd.uniform(1.6, 2.6)
            m.poly([(x - math.sin(a) * 0.35, y + math.cos(a) * 0.35, 4.0), (x + math.sin(a) * 0.35, y - math.cos(a) * 0.35, 4.0),
                    (x * 1.06 + math.sin(a) * 0.12, y * 1.06 - math.cos(a) * 0.12, 4.0 - L), (x * 1.06 - math.sin(a) * 0.12, y * 1.06 + math.cos(a) * 0.12, 4.0 - L)],
                   '#6f8f42', top='#5a7a38', mat='env_ds', grad=(0.8, 1.05), jit=0.08)

    @prop('tree_apple')
    def _(m):
        trunk(m, 2.2, 0.24, color='#5a4638', lean=0.2)
        m.cyl(0.1, 1.2, (0.45, 0, 2.3), '#5a4638', r2=0.05, seg=5, rot=(0, 55, 0))
        m.cyl(0.1, 1.1, (-0.4, 0.1, 2.3), '#5a4638', r2=0.05, seg=5, rot=(0, -55, 30))
        canopy(m, [(0, 0, 3.2, 1.5, 0.75), (1.0, 0.2, 2.8, 0.9, 0.8), (-0.9, -0.2, 2.9, 0.85, 0.8)], '#7a6a34', '#b89a4a')
        for x, y, z in ((0.9, -0.6, 2.6), (-0.6, -0.9, 2.9), (0.2, -1.2, 3.1), (-1.2, 0.2, 2.7), (1.3, 0.5, 2.9)):
            m.blob(0.11, (x, y, z), '#a83a2c', sub=1, amp=0.03)

    def mushtree(m, h, r, cap0, cap1, spots='#f4ead0', glow=None):
        m.cyl(r * 0.22, h, (0, 0, h / 2), '#e3dcc6', r2=r * 0.14, seg=8, grad=(0.7, 1.05), jit=0.04)
        m.cyl(r * 0.36, h * 0.14, (0, 0, h * 0.07), '#cfc5a8', r2=r * 0.22, seg=8, grad=(0.6, 0.9))
        m.cyl(r * 0.95, h * 0.07, (0, 0, h * 0.965), '#b89a86', r2=r * 0.18, seg=10, caps=False, grad=(1.0, 0.7), jit=0.06)
        if glow:
            m.cyl(r * 0.8, 0.05, (0, 0, h * 0.99), '#8dff7a', mat=glow, r2=r * 0.3, seg=10, caps=False)
        m.blob(r, (0, 0, h), cap0, scale=(1, 1, 0.48), sub=2, amp=0.07, flat=0.0, top=cap1, grad=(0.7, 1.1), jit=0.05)
        for k in range(6):
            a, rr = tau * k / 6 + 0.4, r * m.rnd.uniform(0.25, 0.75)
            z = h + r * 0.46 * math.sqrt(max(0.0, 1 - (rr / r) ** 2))
            m.blob(r * 0.13, (math.cos(a) * rr, math.sin(a) * rr, z), spots, scale=(1, 1, 0.35), sub=1, amp=0.03, mat=glow)

    @prop('tree_mush_red')
    def _(m): mushtree(m, 4.2, 2.3, '#b8402f', '#e0704a')

    @prop('tree_mush_teal')
    def _(m): mushtree(m, 5.2, 2.0, '#2f7a78', '#5ac8b8', spots='#b8fff0', glow='glow_cyan')

    @prop('tree_mush_purple')
    def _(m):
        mushtree(m, 3.4, 1.7, '#6a4a98', '#a88ad8', spots='#e8dcf8', glow='glow_violet')
        with m.at((1.0, 0.4, 0), scale=0.45):
            mushtree(m, 3.0, 1.6, '#6a4a98', '#a88ad8', spots='#e8dcf8')

    @prop('tree_burnt')
    def _(m):
        c = '#2a2624'
        trunk(m, 3.0, 0.26, color=c, lean=0.25)
        m.cyl(0.08, 1.3, (0.45, 0, 2.6), c, r2=0.03, seg=5, rot=(0, 55, 0))
        m.cyl(0.08, 1.0, (-0.25, 0.1, 2.9), c, r2=0.03, seg=5, rot=(0, -45, 20))
        m.blob(0.12, (0.1, -0.2, 1.4), '#ff8a2a', mat='glow_fire', scale=(0.6, 0.6, 1.8), sub=1)

    @prop('tree_thorn')
    def _(m):
        c = '#6a5038'
        trunk(m, 2.4, 0.2, color=c, lean=0.5, flare=False)
        m.cyl(0.09, 1.4, (0.9, 0, 2.5), c, r2=0.04, seg=5, rot=(0, 60, 0))
        m.cyl(0.09, 1.2, (-0.1, 0.2, 2.6), c, r2=0.04, seg=5, rot=(0, -50, 40))
        canopy(m, [(0.6, 0, 3.2, 1.9, 0.32), (-0.6, 0.5, 3.0, 1.1, 0.3), (1.6, -0.3, 2.9, 0.9, 0.3)], '#6a7a3a', '#a8a850')

    @prop('cactus')
    def _(m):
        c0, c1 = '#4a7a4a', '#7aa860'
        m.cyl(0.28, 2.2, (0, 0, 1.1), c0, r2=0.24, seg=8, top=c1, grad=(0.7, 1.05))
        m.blob(0.26, (0, 0, 2.2), c1, sub=1, amp=0.03)
        for sx, z, h in ((1, 0.9, 0.9), (-1, 1.2, 0.7)):
            m.cyl(0.14, 0.5, (sx * 0.38, 0, z), c0, seg=6, rot=(0, 90, 0))
            m.cyl(0.15, h, (sx * 0.6, 0, z + h / 2), c0, r2=0.13, seg=6, top=c1)
            m.blob(0.14, (sx * 0.6, 0, z + h), c1, sub=1, amp=0.03)
        m.blob(0.08, (0.05, -0.1, 2.42), '#e86a8a', sub=1, amp=0.1)

    @prop('tree_crystal')
    def _(m):
        for x, y, h, r, rx, ry in ((0, 0, 3.4, 0.5, 0, 0), (0.6, 0.2, 2.2, 0.36, 10, 25), (-0.5, 0.3, 1.9, 0.32, -10, -28), (0.1, -0.6, 1.5, 0.3, 30, 5), (-0.3, -0.3, 2.6, 0.3, 14, -12)):
            with m.at((x, y, 0), rot=(rx, ry, 0)):
                m.cyl(r, h * 0.7, (0, 0, h * 0.35), '#3f8f80', r2=r * 0.85, seg=5, top='#8adfc8', grad=(0.6, 1.1), jit=0.1)
                m.cone(r * 0.85, h * 0.3, (0, 0, h * 0.85), '#8adfc8', seg=5, top='#d8fff0', jit=0.1)
        m.blob(0.3, (0.2, 0.1, 0.3), '#8dff7a', mat='glow_cyan', sub=1, amp=0.0, scale=(1, 1, 0.6))

    # ------------------------------------------------------------ bushes and ground cover
    @prop('bush')
    def _(m):
        canopy(m, [(0, 0, 0.5, 0.75, 0.75), (0.6, 0.2, 0.4, 0.5, 0.75), (-0.5, -0.2, 0.38, 0.5, 0.75)], LEAF_D, LEAF2)

    @prop('bush_flower')
    def _(m):
        canopy(m, [(0, 0, 0.45, 0.7, 0.75), (0.5, -0.2, 0.36, 0.45, 0.75)], '#3f7a3a', '#6aa544')
        for k in range(9):
            a, r = tau * k / 9, m.rnd.uniform(0.2, 0.6)
            m.blob(0.09, (math.cos(a) * r, math.sin(a) * r, 0.85 - r * 0.5), m.rnd.choice(('#f0f0e8', '#f2c8d8', '#f2d04a')), sub=1, amp=0.05)

    @prop('bush_dry')
    def _(m):
        grass_tuft(m, 0, 0, n=10, h=0.7, color='#8a7a4a', tip='#d8c888', spread=0.32)
        for k in range(6):
            a = tau * k / 6 + m.rnd.uniform(-0.3, 0.3)
            L = m.rnd.uniform(0.5, 0.95)
            with m.at((math.cos(a) * 0.1, math.sin(a) * 0.1, 0), rot=(0, m.rnd.uniform(18, 42), math.degrees(a))):
                m.cyl(0.022, L, (0, 0, L / 2), '#7a6444', r2=0.008, seg=4, jit=0.1)
                m.cyl(0.012, L * 0.5, (0.06, 0, L * 0.75), '#8a7450', r2=0.005, seg=3, rot=(0, 35, 0), jit=0.1)

    @prop('fern')
    def _(m):
        for k in range(7):
            a = tau * k / 7 + m.rnd.uniform(-0.2, 0.2)
            L = m.rnd.uniform(0.6, 0.9)
            dx, dy = math.cos(a), math.sin(a)
            px, py = -dy * 0.16, dx * 0.16
            m.mesh([(0, 0, 0.05), (dx * L * 0.5 - px, dy * L * 0.5 - py, 0.45), (dx * L * 0.5 + px, dy * L * 0.5 + py, 0.45), (dx * L, dy * L, 0.3)],
                   [(0, 2, 1), (1, 2, 3)], '#4f9a44', top='#9ad060', mat='env_ds', grad=(0.8, 1.1), jit=0.08)

    @prop('reeds')
    def _(m):
        for k in range(7):
            a, r = m.rnd.uniform(0, tau), m.rnd.uniform(0, 0.3)
            h = m.rnd.uniform(0.9, 1.5)
            x, y = math.cos(a) * r, math.sin(a) * r
            m.cyl(0.02, h, (x, y, h / 2), '#6f8a42', r2=0.012, seg=4, top='#a8b860', rot=(m.rnd.uniform(-8, 8), m.rnd.uniform(-8, 8), 0))
            if k % 2 == 0:
                m.cyl(0.045, 0.24, (x, y, h + 0.02), '#6a4a30', seg=5)

    @prop('grass')
    def _(m): grass_tuft(m, 0, 0, n=6, h=0.42, color='#4f8a3a', tip='#a8d060', spread=0.16)

    @prop('grass_tall')
    def _(m): grass_tuft(m, 0, 0, n=9, h=0.95, color='#6f8a3a', tip='#d8c870', spread=0.26)

    @prop('wheat')
    def _(m):
        for k in range(8):
            a, r = m.rnd.uniform(0, tau), m.rnd.uniform(0, 0.28)
            h = m.rnd.uniform(0.8, 1.1)
            x, y = math.cos(a) * r, math.sin(a) * r
            m.cyl(0.014, h, (x, y, h / 2), '#b89a48', seg=3, top='#d8b858', rot=(m.rnd.uniform(-7, 7), m.rnd.uniform(-7, 7), 0))
            m.cyl(0.04, 0.22, (x, y, h + 0.06), '#e2c060', r2=0.02, seg=4, top='#f2d878')

    @prop('flowers')
    def _(m):
        for k in range(5):
            a, r = tau * k / 5, m.rnd.uniform(0.08, 0.3)
            x, y, h = math.cos(a) * r, math.sin(a) * r, m.rnd.uniform(0.22, 0.4)
            m.cyl(0.012, h, (x, y, h / 2), '#5fa84a', seg=3)
            m.blob(0.07, (x, y, h + 0.03), '#ffffff', scale=(1, 1, 0.6), sub=1, amp=0.12, jit=0.03, grad=(0.95, 1.05))
            m.blob(0.03, (x, y, h + 0.07), '#f2d04a', sub=1, amp=0, jit=0)
        grass_tuft(m, 0, 0, n=3, h=0.25)

    @prop('mushrooms')
    def _(m):
        for x, y, s in ((0, 0, 1.0), (0.22, 0.1, 0.7), (-0.15, 0.2, 0.55), (0.05, -0.22, 0.6)):
            m.cyl(0.035 * s, 0.22 * s, (x, y, 0.11 * s), '#eee6d0', seg=5)
            m.blob(0.13 * s, (x, y, 0.22 * s), '#c0483a', scale=(1, 1, 0.6), sub=1, amp=0.05, flat=0.0, top='#e0704a')

    @prop('glowshrooms')
    def _(m):
        for x, y, s in ((0, 0, 1.0), (0.2, 0.12, 0.7), (-0.18, 0.16, 0.6), (0.06, -0.2, 0.5)):
            m.cyl(0.03 * s, 0.26 * s, (x, y, 0.13 * s), '#d8e8e0', seg=5)
            m.blob(0.12 * s, (x, y, 0.26 * s), '#6af0ff', mat='glow_cyan', scale=(1, 1, 0.6), sub=1, amp=0.0, flat=0.0)

    @prop('lilypad')
    def _(m):
        for x, y, r in ((0, 0, 0.34), (0.5, 0.25, 0.24), (-0.3, 0.45, 0.2)):
            m.disc(r, (x, y, 0.03), '#4f8a4a', seg=8, jit=0.08)
        m.blob(0.08, (0.05, 0.02, 0.09), '#f2c8d8', sub=1, amp=0.1)

    @prop('pebbles')
    def _(m):
        for k in range(6):
            a, r, s = m.rnd.uniform(0, tau), m.rnd.uniform(0, 0.5), m.rnd.uniform(0.06, 0.16)
            m.blob(s, (math.cos(a) * r, math.sin(a) * r, s * 0.3), m.rnd.choice((ROCK, ROCK2, ROCK_D)), scale=(1.2, 1, 0.6), sub=1, flat=-s * 0.3, amp=0.15)

    @prop('bones')
    def _(m):
        c = '#e6dfc8'
        for k in range(5):                                                      # ribs
            m.cyl(0.03, 0.7, (-0.5 + k * 0.25, 0, 0.3), c, r2=0.015, seg=4, rot=(0, 0, 0), jit=0.03)
            m.cyl(0.03, 0.5, (-0.5 + k * 0.25, 0.2, 0.6), c, r2=0.015, seg=4, rot=(60, 0, 0), jit=0.03)
        m.cyl(0.05, 1.3, (0, 0.38, 0.06), c, seg=5, rot=(0, 90, 0))
        m.blob(0.2, (0.9, 0.3, 0.16), c, scale=(1.3, 0.9, 0.9), sub=1, amp=0.08)
        m.cone(0.05, 0.3, (1.0, 0.1, 0.3), '#f6f0de', seg=4, rot=(0, 60, 0))

    @prop('shells')
    def _(m):
        for x, y, s, c in ((0, 0, 0.16, '#f2c8b8'), (0.3, 0.2, 0.1, '#f6ead8'), (-0.2, 0.3, 0.12, '#e8a890')):
            m.blob(s, (x, y, s * 0.3), c, scale=(1.2, 1, 0.5), sub=1, amp=0.1, flat=-s * 0.2)
        m.cone(0.07, 0.24, (0.15, -0.25, 0.06), '#f6ead8', seg=5, rot=(80, 0, 30), top='#e8a890')

    def coral(m, c0, c1, n=6, h=1.0):
        m.blob(0.3, (0, 0, 0.08), '#c8b89a', scale=(1.3, 1.3, 0.4), sub=1, flat=-0.05)
        for k in range(n):
            a = tau * k / n + m.rnd.uniform(-0.3, 0.3)
            L = h * m.rnd.uniform(0.5, 1.0)
            tilt = m.rnd.uniform(15, 40)
            with m.at((math.cos(a) * 0.12, math.sin(a) * 0.12, 0.05), rot=(0, tilt, math.degrees(a))):
                m.cyl(0.07, L, (0, 0, L / 2), c0, r2=0.04, seg=5, top=c1, grad=(0.7, 1.1))
                m.blob(0.08, (0, 0, L), c1, sub=1, amp=0.1)
                m.cyl(0.04, L * 0.4, (0.08, 0, L * 0.6), c0, r2=0.03, seg=4, top=c1, rot=(0, 40, 0))

    @prop('coral_a')
    def _(m): coral(m, '#d8506a', '#ffa0a8')

    @prop('coral_b')
    def _(m): coral(m, '#e8903a', '#ffd070', n=5, h=0.7)

    @prop('coral_c')
    def _(m):
        m.blob(0.5, (0, 0, 0.3), '#7a5ab8', scale=(1.1, 1, 0.75), sub=2, amp=0.25, flat=-0.25, top='#c0a0f0')
        m.blob(0.2, (0.3, 0.2, 0.6), '#6af0ff', mat='glow_cyan', sub=1, amp=0.1, scale=(1, 1, 0.5))

    @prop('ice_spike')
    def _(m):
        for x, y, h, r, rx, ry in ((0, 0, 2.6, 0.5, 0, 0), (0.6, 0.1, 1.5, 0.34, 6, 22), (-0.5, 0.3, 1.2, 0.3, -8, -24), (0.1, -0.5, 0.9, 0.26, 25, 4)):
            with m.at((x, y, 0), rot=(rx, ry, 0)):
                m.cone(r, h, (0, 0, h / 2), '#7ab8d8', seg=5, top='#e8f8ff', grad=(0.75, 1.15), jit=0.08)

    @prop('ice_chunk')
    def _(m):
        m.blob(0.9, (0, 0, 0.4), '#8ac8e8', scale=(1.2, 0.9, 0.6), sub=1, amp=0.3, flat=-0.4, top='#e8f8ff', jit=0.1)
        m.blob(0.5, (0.7, 0.3, 0.25), '#a8d8f0', scale=(1, 1, 0.6), sub=1, amp=0.3, flat=-0.25, jit=0.1)

    @prop('snow_drift')
    def _(m):
        m.blob(1.3, (0, 0, 0.1), '#dfeaf4', scale=(1.3, 0.9, 0.35), sub=2, amp=0.12, flat=-0.1, top='#ffffff', grad=(0.86, 1.02), jit=0.02)

    @prop('salt_crystal')
    def _(m):
        for x, y, s, rz in ((0, 0, 0.6, 10), (0.5, 0.2, 0.36, 40), (-0.4, 0.3, 0.3, -20), (0.1, -0.45, 0.24, 60)):
            m.box((s, s, s), (x, y, s * 0.42), '#e8e2d4', rot=(12, 8, rz), top='#ffffff', jit=0.06, grad=(0.8, 1.05))

    @prop('slag_heap')
    def _(m):
        m.blob(1.6, (0, 0, 0.5), '#3a3634', scale=(1.2, 1, 0.6), sub=2, amp=0.22, flat=-0.5, top='#5a5450', jit=0.09)
        m.blob(0.8, (1.2, 0.4, 0.3), '#2e2a28', scale=(1, 1, 0.6), sub=1, amp=0.25, flat=-0.3, jit=0.09)
        for x, y, z in ((0.3, -0.9, 0.5), (-0.7, -0.5, 0.7), (0.9, -0.2, 0.75)):
            m.blob(0.16, (x, y, z), '#ff8a2a', mat='glow_fire', scale=(1.5, 0.6, 0.5), sub=1, amp=0.2)

    @prop('glass_shards')
    def _(m):
        for k in range(6):
            a, r = tau * k / 6 + m.rnd.uniform(-0.3, 0.3), m.rnd.uniform(0.1, 0.6)
            h = m.rnd.uniform(0.5, 1.4)
            with m.at((math.cos(a) * r, math.sin(a) * r, 0), rot=(m.rnd.uniform(-25, 25), m.rnd.uniform(-25, 25), m.rnd.uniform(0, 90))):
                m.cone(0.16, h, (0, 0, h / 2), '#2f5f58', seg=4, top='#9af0d8', grad=(0.6, 1.2), jit=0.1)
        m.blob(0.25, (0, 0, 0.1), '#8dff7a', mat='glow_green', scale=(1.6, 1.6, 0.25), sub=1, amp=0)

    # ------------------------------------------------------------ rocks
    @prop('rock_s')
    def _(m): m.blob(0.5, (0, 0, 0.26), ROCK, scale=(1.15, 0.95, 0.75), sub=1, amp=0.22, flat=-0.26, top=ROCK_L, grad=(0.66, 1.08), jit=0.08)

    @prop('rock_m')
    def _(m):
        m.blob(1.0, (0, 0, 0.55), ROCK, scale=(1.1, 0.95, 0.8), sub=2, amp=0.2, flat=-0.55, top=ROCK_L, grad=(0.62, 1.08), jit=0.08)
        m.blob(0.5, (0.8, 0.3, 0.26), ROCK_D, scale=(1, 1, 0.75), sub=1, amp=0.22, flat=-0.26, jit=0.08)

    @prop('rock_l')
    def _(m):
        m.blob(1.7, (0, 0, 1.0), ROCK2, scale=(1.1, 0.9, 0.85), sub=2, amp=0.2, flat=-1.0, top=ROCK_L, grad=(0.58, 1.08), jit=0.08)
        m.blob(1.0, (1.3, 0.5, 0.5), ROCK, scale=(1, 1, 0.75), sub=2, amp=0.22, flat=-0.5, jit=0.08)
        m.blob(0.6, (-1.3, -0.4, 0.3), ROCK_D, scale=(1, 1, 0.75), sub=1, amp=0.22, flat=-0.3, jit=0.08)

    @prop('rock_mossy')
    def _(m):
        m.blob(1.1, (0, 0, 0.6), ROCK_D, scale=(1.15, 0.95, 0.8), sub=2, amp=0.2, flat=-0.6, top=ROCK, grad=(0.6, 1.05), jit=0.08)
        for x, y, z, s in ((0.1, 0.1, 1.05, 0.6), (-0.6, 0.3, 0.8, 0.4), (0.6, -0.3, 0.8, 0.4)):
            m.blob(s, (x, y, z), MOSS, scale=(1.2, 1.2, 0.35), sub=1, amp=0.2, top=MOSS2)

    @prop('rock_spire')
    def _(m):
        c0, c1, c2 = '#a85a38', '#c87a48', '#d89a60'
        m.cyl(1.5, 1.6, (0, 0, 0.8), c0, r2=1.2, seg=8, grad=(0.62, 0.95), jit=0.09)
        m.cyl(1.25, 0.25, (0, 0, 1.7), c2, r2=1.3, seg=8, jit=0.05)
        m.cyl(1.15, 1.8, (0.1, 0, 2.7), c1, r2=0.95, seg=8, grad=(0.85, 1.0), jit=0.09)
        m.cyl(1.0, 0.22, (0.1, 0, 3.7), c2, r2=1.05, seg=8, jit=0.05)
        m.cyl(0.9, 1.3, (0.15, 0.1, 4.4), c0, r2=0.75, seg=7, grad=(0.9, 1.05), jit=0.09)
        m.blob(0.85, (0.15, 0.1, 5.05), c1, scale=(1, 1, 0.35), sub=1, amp=0.15, top=c2)
        for x, y, s in ((1.6, 0.6, 0.6), (-1.5, -0.6, 0.5), (0.6, -1.6, 0.4)):
            m.blob(s, (x, y, s * 0.4), c0, sub=1, amp=0.25, flat=-s * 0.4, jit=0.09)

    @prop('rock_snow')
    def _(m):
        m.blob(1.0, (0, 0, 0.55), '#7a8088', scale=(1.1, 0.95, 0.8), sub=2, amp=0.2, flat=-0.55, top='#9aa0a8', jit=0.08)
        m.blob(0.86, (0, 0, 0.92), SNOW, scale=(1.1, 0.95, 0.35), sub=2, amp=0.1, grad=(0.88, 1.02), jit=0.02)

    @prop('cliff')
    def _(m):
        m.blob(4.2, (0, 0, 2.2), ROCK_D, scale=(1.25, 0.8, 0.95), sub=2, amp=0.2, flat=-2.2, top=ROCK2, grad=(0.5, 1.06), jit=0.1)
        m.blob(2.6, (3.6, 0.8, 1.2), ROCK, scale=(1.1, 0.9, 0.9), sub=2, amp=0.22, flat=-1.2, grad=(0.55, 1.05), jit=0.1)
        m.blob(2.2, (-3.8, 0.4, 1.0), ROCK_D, scale=(1.1, 0.9, 0.9), sub=2, amp=0.22, flat=-1.0, grad=(0.55, 1.05), jit=0.1)

    @prop('stump')
    def _(m):
        m.cyl(0.42, 0.5, (0, 0, 0.25), BARK, r2=0.34, seg=8, grad=(0.6, 0.95), jit=0.06)
        m.cyl(0.33, 0.03, (0, 0, 0.51), '#c8a878', seg=8, jit=0.05)
        m.cyl(0.18, 0.035, (0, 0, 0.515), '#b8946a', seg=8, jit=0.03)
        for a in (0.4, 2.6, 4.4):
            m.cyl(0.14, 0.6, (math.cos(a) * 0.45, math.sin(a) * 0.45, 0.08), BARK, r2=0.04, seg=5, rot=(-math.degrees(math.sin(a)) * 1.3, math.degrees(math.cos(a)) * 1.3, 0))

    @prop('log')
    def _(m):
        m.cyl(0.3, 2.4, (0, 0, 0.28), BARK, r2=0.26, seg=8, rot=(0, 90, 0), jit=0.07)
        for sx in (-1, 1):
            m.cyl(0.24, 0.03, (sx * 1.2, 0, 0.28), '#c8a878', seg=8, rot=(0, 90, 0), jit=0.04)
        m.blob(0.3, (0.3, 0, 0.55), MOSS, scale=(2, 0.8, 0.3), sub=1)
        m.cyl(0.08, 0.5, (-0.4, 0.2, 0.55), BARK, r2=0.04, seg=5, rot=(-40, 0, 0))

    @prop('mound')
    def _(m):
        m.blob(3.4, (0, 0, 0.4), '#6a8a44', scale=(1.2, 1, 0.52), sub=3, amp=0.07, flat=-0.4, top='#8aa850', grad=(0.75, 1.06), jit=0.04)
        # the barrow door
        for sx in (-1, 1):
            m.box((0.5, 0.5, 1.5), (sx * 0.8, -3.0, 0.75), ROCK, rot=(0, 0, sx * 8), jit=0.06)
        m.box((2.3, 0.6, 0.45), (0, -3.0, 1.7), ROCK2, jit=0.06)
        m.box((1.2, 0.3, 1.5), (0, -2.8, 0.75), '#16121a', jit=0)
        for k in range(5):
            a = tau * k / 5
            m.blob(0.3, (math.cos(a) * 2.6, math.sin(a) * 2.2, 1.1), ROCK_D, sub=1, amp=0.2)

    # ------------------------------------------------------------ fences, lamps, signs
    @prop('fence')
    def _(m):
        for x in (-1.0, 1.0):
            m.box((0.12, 0.12, 1.05), (x, 0, 0.52), WOOD_D, rot=(0, 0, m.rnd.uniform(-6, 6)), jit=0.05)
        m.box((2.1, 0.06, 0.12), (0, 0, 0.8), WOOD, rot=(0, 2, 0), jit=0.06)
        m.box((2.1, 0.06, 0.12), (0, 0, 0.42), WOOD, rot=(0, -2, 0), jit=0.06)

    @prop('fence_stone')
    def _(m):
        m.box((2.0, 0.45, 0.7), (0, 0, 0.35), STONE2, jit=0.03, grad=(0.7, 1.0))
        brick_face(m, 2.0, 0.7, -0.225, face='-y', course=0.24, brick=0.42, colors=(STONE, STONE2, STONE_L), depth=0.05, chip=0)
        brick_face(m, 2.0, 0.7, -0.225, face='+y', course=0.24, brick=0.42, colors=(STONE, STONE2, STONE_L), depth=0.05, chip=0)
        for x in (-0.75, -0.25, 0.25, 0.75):
            m.box((0.46, 0.5, 0.1), (x, 0, 0.74), m.rnd.choice((STONE, STONE_L)), jit=0.06)

    @prop('fence_chain')
    def _(m):
        for x in (-1.0, 1.0):
            m.cyl(0.04, 2.2, (x, 0, 1.1), '#8a9098', seg=5)
        m.box((2.0, 0.03, 0.04), (0, 0, 2.15), '#8a9098', jit=0); m.box((2.0, 0.03, 0.04), (0, 0, 0.12), '#8a9098', jit=0)
        for k in range(7):
            m.box((0.02, 0.02, 2.75), (-0.86 + k * 0.29, 0, 1.13), '#a8aeb6', rot=(0, 42, 0), jit=0)
            m.box((0.02, 0.02, 2.75), (-0.86 + k * 0.29, 0, 1.13), '#a8aeb6', rot=(0, -42, 0), jit=0)

    @prop('hedge')
    def _(m):
        m.blob(1.0, (0, 0, 0.5), LEAF_D, scale=(1.15, 0.45, 0.62), sub=2, amp=0.1, flat=-0.5, top=LEAF2, grad=(0.6, 1.08), jit=0.07)

    @prop('lamp_post')
    def _(m): lamp_post(m, 3.0)

    @prop('lamp_post_fae')
    def _(m):
        m.cyl(0.07, 2.4, (0, 0, 1.2), '#d8d2c0', r2=0.04, seg=6, rot=(0, 4, 0))
        m.cyl(0.03, 0.7, (0.25, 0, 2.5), '#d8d2c0', seg=4, rot=(0, 60, 0))
        m.blob(0.2, (0.55, 0, 2.45), '#6af0ff', mat='glow_cyan', sub=1, amp=0.0, scale=(1, 1, 1.25))
        m.cone(0.2, 0.18, (0.55, 0, 2.74), '#5a8a9a', seg=6)

    @prop('lamp_post_shadow')
    def _(m): lamp_post(m, 3.2, glow='glow_violet')

    @prop('lamp_lot')
    def _(m):
        m.box((0.5, 0.5, 0.5), (0, 0, 0.25), '#b8b4a8', jit=0.02)
        m.cyl(0.08, 6.0, (0, 0, 3.3), '#6a6e76', seg=6)
        for sx in (-1, 1):
            m.box((1.2, 0.1, 0.08), (sx * 0.6, 0, 6.2), '#6a6e76', jit=0)
            m.box((0.7, 0.3, 0.1), (sx * 1.2, 0, 6.14), '#4a4e56', jit=0)
            m.box((0.6, 0.24, 0.04), (sx * 1.2, 0, 6.07), '#f4f8ff', mat='glow_white', jit=0)

    @prop('signpost')
    def _(m):
        m.cyl(0.16, 0.2, (0, 0, 0.1), STONE2, seg=6)
        m.cyl(0.07, 2.6, (0, 0, 1.3), WOOD_D, seg=6, jit=0.04)
        for z, rz, c in ((2.2, 12, WOOD2), (1.75, -168, WOOD)):
            with m.at((0, 0, z), rz=rz):
                m.mesh([(-0.1, -0.05, -0.16), (0.9, -0.05, -0.16), (1.15, -0.05, 0), (0.9, -0.05, 0.16), (-0.1, -0.05, 0.16),
                        (-0.1, 0.01, -0.16), (0.9, 0.01, -0.16), (1.15, 0.01, 0), (0.9, 0.01, 0.16), (-0.1, 0.01, 0.16)],
                       [(0, 1, 2, 3, 4), (9, 8, 7, 6, 5), (0, 5, 6, 1), (1, 6, 7, 2), (2, 7, 8, 3), (3, 8, 9, 4), (4, 9, 5, 0)], c, jit=0.05)
        m.box((0.5, 0.05, 0.05), (0.2, 0, 2.55), IRON, jit=0)
        lantern(m, 0.42, 0, 2.2, s=1.1)

    @prop('crate')
    def _(m): crate(m, 0, 0, 0, 0.7)

    @prop('crates')
    def _(m):
        crate(m, -0.4, 0, 0, 0.75, rz=6); crate(m, 0.45, 0.1, 0, 0.65, rz=-14); crate(m, -0.05, 0.02, 0.75, 0.6, rz=28)
        sack(m, 0.2, -0.75, 0, rz=40)

    @prop('barrel')
    def _(m): barrel(m, 0, 0, 0, r=0.36, h=0.9, lid=WOOD2)

    @prop('barrels')
    def _(m):
        barrel(m, -0.38, 0, 0, r=0.36, h=0.9, lid=WOOD2); barrel(m, 0.4, 0.15, 0, r=0.34, h=0.86, lid=WOOD2)
        with m.at((0.1, -0.75, 0.33), rot=(0, 90, 20)):
            barrel(m, 0, 0, -0.4, r=0.33, h=0.82, lid=WOOD2)

    @prop('sacks')
    def _(m): sack(m, -0.3, 0, 0); sack(m, 0.3, 0.1, 0, rz=40, s=0.9); sack(m, 0, 0.05, 0.42, rz=80, s=0.85)

    @prop('cart')
    def _(m):
        planks(m, 1.3, 2.0, 0.75, color=WOOD, pw=0.26)
        for sx in (-1, 1):
            m.box((0.06, 2.0, 0.4), (sx * 0.65, 0, 0.93), WOOD2, jit=0.05)
            with m.at((sx * 0.78, 0.2, 0.5), rot=(0, 90, 0)):
                for k in range(10):
                    a = tau * k / 10
                    m.box((0.07, tau * 0.48 / 10 + 0.03, 0.08), (math.cos(a) * 0.48, math.sin(a) * 0.48, 0), WOOD_D, rot=(0, 0, math.degrees(a)), jit=0.05)
                for k in range(4):
                    m.box((0.94, 0.05, 0.05), (0, 0, 0), WOOD_D, rot=(0, 0, k * 45), jit=0.03)
            m.box((0.06, 1.2, 0.06), (sx * 0.5, -1.6, 0.66), WOOD_D, rot=(8, 0, 0), jit=0.03)
        m.box((1.3, 0.06, 0.4), (0, 1.0, 0.93), WOOD2, jit=0.05)
        for x, y, c in ((-0.3, 0.3, '#d9523a'), (0.25, 0.5, '#e8b93c'), (0.0, -0.1, '#7fb04a'), (0.3, -0.3, '#d9523a'), (-0.3, -0.4, '#c87a3a')):
            m.blob(0.24, (x, y, 0.95), c, sub=1, amp=0.12)

    def stall(m, c1, c2, goods):
        for sx in (-1, 1):
            for sy in (-1, 1):
                m.box((0.1, 0.1, 2.1), (sx * 1.2, sy * 0.7, 1.05), WOOD_D, jit=0.04)
        m.box((2.6, 1.5, 0.1), (0, 0, 0.95), WOOD2, jit=0.05)
        m.box((2.5, 0.06, 0.6), (0, -0.74, 0.62), WOOD, jit=0.06)
        n = 6
        for i in range(n):
            xa, xb = -1.5 + 3.0 * i / n, -1.5 + 3.0 * (i + 1) / n
            c = c1 if i % 2 else c2
            m.poly([(xa, -1.1, 2.05), (xb, -1.1, 2.05), (xb, 0, 2.62), (xa, 0, 2.62)], c, mat='env_ds', jit=0.03, grad=(0.88, 1.05))
            m.poly([(xa, 0, 2.62), (xb, 0, 2.62), (xb, 1.0, 2.1), (xa, 1.0, 2.1)], lighten(c, 0.92), mat='env_ds', jit=0.03, grad=(0.88, 1.05))
            m.poly([(xa, -1.1, 1.86), (xb, -1.1, 1.86), (xb, -1.1, 2.05), (xa, -1.1, 2.05)], lighten(c, 0.85), mat='env_ds', jit=0.02)
        m.box((3.0, 0.06, 0.06), (0, 0, 2.6), WOOD_D, jit=0)
        for i, c in enumerate(goods):
            x = -1.0 + (i % 5) * 0.5
            y = -0.3 + (i // 5) * 0.5
            m.box((0.42, 0.42, 0.14), (x, y, 1.07), WOOD, jit=0.05)
            for k in range(3):
                m.blob(0.11, (x - 0.1 + k * 0.1, y + (k % 2) * 0.1 - 0.05, 1.2), c, sub=1, amp=0.08)
        lantern(m, 1.2, -0.95, 1.6, s=0.9)

    @prop('stall_a')
    def _(m): stall(m, CLOTH_R, CLOTH_C, ('#d9523a', '#e8b93c', '#7fb04a', '#c87a3a', '#8a4a8a', '#7fb04a', '#d9523a', '#e8b93c'))

    @prop('stall_b')
    def _(m): stall(m, CLOTH_B, CLOTH_C, ('#e8dcc0', '#b08a58', '#6af0ff', '#e86a8a', '#e8b93c', '#b08a58', '#e8dcc0'))

    @prop('stall_c')
    def _(m): stall(m, CLOTH_G, CLOTH_Y, ('#c0483a', '#7a5aa8', '#e8dcc0', '#c0483a', '#8dd070', '#7a5aa8'))

    @prop('well')
    def _(m):
        for k in range(10):
            a = tau * k / 10
            for z in (0.18, 0.5):
                m.box((0.5, 0.3, 0.32), (math.cos(a + z) * 0.9, math.sin(a + z) * 0.9, z), m.rnd.choice((STONE, STONE2, STONE_L)), rot=(0, 0, math.degrees(a + z) + 90), jit=0.06)
        m.disc(0.78, (0, 0, 0.4), '#3f7fa0', seg=10, mat='water', jit=0)
        for sx in (-1, 1):
            m.box((0.12, 0.12, 2.0), (sx * 0.95, 0, 1.3), WOOD_D, jit=0.04)
        m.cyl(0.07, 2.0, (0, 0, 1.9), WOOD, seg=6, rot=(0, 90, 0))
        m.gable(2.4, 1.2, 0.6, (0, 0, 2.25), ROOF_RED, color2=ROOF_RED2, over=0.15, rows=2, cols=4)
        m.box((0.02, 0.02, 0.9), (0.1, 0, 1.45), '#c9b27c', jit=0)
        m.cyl(0.16, 0.26, (0.1, 0, 0.95), WOOD, r2=0.2, seg=8)

    @prop('bench')
    def _(m):
        planks(m, 1.6, 0.45, 0.5, color=WOOD, along='x', pw=0.15, th=0.06)
        for sx in (-1, 1):
            m.box((0.1, 0.4, 0.45), (sx * 0.65, 0, 0.22), WOOD_D, jit=0.04)
        m.box((1.6, 0.06, 0.3), (0, 0.24, 0.85), WOOD, rot=(-8, 0, 0), jit=0.05)

    @prop('haystack')
    def _(m):
        m.blob(1.2, (0, 0, 0.7), '#c8a84a', scale=(1, 1, 1.0), sub=2, amp=0.1, flat=-0.7, top='#e8d070', grad=(0.65, 1.08), jit=0.08)
        m.cone(0.5, 0.6, (0, 0, 2.05), '#e8d070', seg=7, jit=0.08)
        m.cyl(0.04, 1.6, (0.7, -0.6, 0.8), WOOD_D, seg=4, rot=(20, 25, 0))

    @prop('hay_bale')
    def _(m):
        m.cyl(0.6, 1.1, (0, 0, 0.6), '#d0b050', seg=10, rot=(0, 90, 0), top='#e8d070', jit=0.08)
        for x in (-0.3, 0.3):
            m.cyl(0.615, 0.05, (x, 0, 0.6), '#8a6a3a', seg=10, rot=(0, 90, 0), caps=False)

    @prop('scarecrow')
    def _(m):
        m.cyl(0.05, 2.3, (0, 0, 1.15), WOOD_D, seg=5)
        m.cyl(0.04, 1.7, (0, 0, 1.65), WOOD_D, seg=5, rot=(0, 90, 0))
        m.box((0.6, 0.3, 0.8), (0, 0, 1.4), '#8a5a3a', jit=0.06, taper=0.8)
        for sx in (-1, 1):
            m.box((0.5, 0.2, 0.22), (sx * 0.55, 0, 1.65), '#8a5a3a', jit=0.06)
            grass_tuft(m, sx * 0.85, 0, n=3, h=0.25, color='#c8a84a', tip='#e8d070', z=1.6)
        m.blob(0.26, (0, 0, 2.05), '#d8c08a', sub=1, amp=0.08)
        m.cone(0.4, 0.4, (0, 0, 2.38), '#6a4a30', seg=8)
        m.cyl(0.5, 0.04, (0, 0, 2.22), '#6a4a30', seg=8)
        m.box((0.05, 0.03, 0.05), (-0.09, -0.24, 2.1), '#1a1a1a', jit=0); m.box((0.05, 0.03, 0.05), (0.09, -0.24, 2.1), '#1a1a1a', jit=0)

    @prop('tent')
    def _(m):
        c, c2 = '#b8946a', '#9a7a54'
        m.mesh([(-1.3, -1.6, 0), (1.3, -1.6, 0), (1.3, 1.6, 0), (-1.3, 1.6, 0), (0, -1.6, 1.9), (0, 1.6, 1.9)],
               [(0, 4, 5, 3), (1, 2, 5, 4), (2, 3, 5)], c, mat='env_ds', jit=0.06, grad=(0.75, 1.05))
        m.mesh([(-1.3, -1.6, 0), (-0.35, -1.6, 0), (0, -1.6, 1.9)], [(0, 1, 2)], c2, mat='env_ds')
        m.mesh([(1.3, -1.6, 0), (0.35, -1.6, 0), (0, -1.6, 1.9)], [(0, 2, 1)], c2, mat='env_ds')
        m.cyl(0.04, 2.1, (0, -1.62, 1.05), WOOD_D, seg=4)
        m.box((0.5, 0.02, 0.5), (0, -1.66, 1.5), '#b8503a', rot=(0, 45, 0), jit=0)

    @prop('campfire')
    def _(m):
        for k in range(8):
            a = tau * k / 8
            m.blob(0.17, (math.cos(a) * 0.5, math.sin(a) * 0.5, 0.08), m.rnd.choice((ROCK, ROCK_D)), sub=1, flat=-0.08, amp=0.2)
        for k in range(3):
            m.cyl(0.07, 0.8, (0, 0, 0.14), '#3a2a20', seg=5, rot=(0, 78, k * 60))
        m.cone(0.22, 0.6, (0, 0, 0.42), '#ff8a2a', mat='glow_fire', seg=6)
        m.cone(0.12, 0.4, (0.05, 0.03, 0.5), '#ffd58a', mat='glow_warm', seg=5)

    @prop('totem')
    def _(m):
        # a carved tusk-folk pole: three stacked faces (brows, eyes, tusked snout), wings on the top one, stones at the foot
        wood, wood_d, ochre, rust, teal, cream = '#7a5638', '#4e3524', '#c89a3e', '#a8482f', '#4f8a84', '#e8dcc0'
        m.cyl(0.5, 0.2, (0, 0, 0.1), STONE2, r2=0.44, seg=8, jit=0.07, grad=(0.7, 1.0))
        for k in range(5):
            a = tau * k / 5 + 0.9
            m.box((0.26, 0.2, 0.2), (math.cos(a) * 0.4, math.sin(a) * 0.4, 0.2), (STONE, STONE_L, STONE_D)[k % 3],
                  rot=((k * 37) % 24 - 12, (k * 53) % 24 - 12, math.degrees(a) + 90), jit=0.07)
        for i, (zc, r, c1, c2, s) in enumerate(((0.72, 0.34, rust, ochre, 1.15), (1.56, 0.325, ochre, teal, 1.0), (2.4, 0.31, teal, rust, 0.88))):
            m.cyl(r, 0.82, (0, 0, zc), wood, r2=r - 0.025, seg=8, caps=False, rot=(0, 0, 22.5), jit=0.09, grad=(0.7, 1.06))
            m.cyl(r + 0.012, 0.08, (0, 0, zc - 0.35), c1, r2=r + 0.01, seg=8, caps=False, rot=(0, 0, 22.5), jit=0.09)
            yf = -r * 0.924
            for sx in (-1, 1):
                m.box((0.27, 0.13, 0.085), (sx * 0.125, yf - 0.03, zc + 0.2), c1, rot=(0, -sx * 14, 0), jit=0.07)
                m.box((0.11, 0.05, 0.1), (sx * 0.13, yf - 0.01, zc + 0.085), cream, jit=0.03)
                m.box((0.045, 0.03, 0.055), (sx * 0.13, yf - 0.035, zc + 0.08), '#1e1814', jit=0)
                m.cone(0.04 * s, 0.22 * s, (sx * (0.13 * s + 0.02), yf - 0.13, zc - 0.03), '#f6eeda', seg=5, rot=(-10, sx * 12, 0))
            m.box((0.26 * s, 0.2, 0.2), (0, yf - 0.08, zc - 0.13), c2, taper=0.8, jit=0.07)
            if i != 1:
                m.box((0.2 * s, 0.03, 0.035), (0, yf - 0.185, zc - 0.17), wood_d, jit=0)
            else:
                for sx in (-1, 1):
                    m.box((0.03, 0.2, 0.34), (sx * r * 0.93, 0, zc - 0.02), c2, jit=0.07)
        for sx in (-1, 1):                                                              # the wings
            for L, dz, c in ((0.52, 0.2, rust), (0.42, 0.06, ochre), (0.3, -0.07, teal)):
                m.box((L, 0.06, 0.12), (sx * (0.28 + L / 2), 0.03, 2.4 + dz + L * 0.12), c, rot=(0, -sx * 20, 0), jit=0.08)
        m.cyl(0.3, 0.1, (0, 0, 2.86), wood_d, r2=0.25, seg=8, jit=0.06)
        m.cone(0.21, 0.22, (0, 0, 3.02), wood, seg=6, top=ochre, jit=0.08)

    @prop('standing_stone')
    def _(m):
        m.box((0.9, 0.5, 2.6), (0, 0, 1.3), ROCK2, taper=0.7, rot=(0, 4, 8), jit=0.07, grad=(0.6, 1.06))
        m.blob(0.3, (0.1, 0, 2.55), MOSS, scale=(1.3, 0.9, 0.4), sub=1)
        m.box((0.3, 0.04, 0.3), (0, -0.24, 1.5), '#6af0ff', mat='glow_cyan', rot=(0, 45, 0), jit=0)

    @prop('gravestone')
    def _(m):
        m.box((0.7, 0.2, 0.9), (0, 0, 0.45), STONE2, rot=(4, 0, 3), jit=0.05, grad=(0.65, 1.04))
        m.cyl(0.35, 0.2, (0.02, 0, 0.9), STONE2, seg=10, rot=(94, 0, 3), jit=0.05)
        m.box((0.9, 0.5, 0.12), (0, -0.1, 0.06), STONE_D, jit=0.04)
        m.blob(0.2, (-0.3, -0.1, 0.2), MOSS, scale=(1, 1, 0.5), sub=1)

    @prop('crypt')
    def _(m):
        m.box((3.4, 4.0, 0.3), (0, 0, 0.15), STONE_D, jit=0.03)
        m.box((3.0, 3.6, 2.4), (0, 0, 1.5), STONE2, jit=0.03, grad=(0.7, 1.03))
        brick_face(m, 3.0, 2.4, -1.8, face='-y', course=0.48, brick=0.8, colors=(STONE, STONE2, STONE_L), z0=0.3, depth=0.06)
        brick_face(m, 3.6, 2.4, -1.5, face='+x', course=0.48, brick=0.8, colors=(STONE, STONE2, STONE_L), z0=0.3, depth=0.06)
        brick_face(m, 3.6, 2.4, -1.5, face='-x', course=0.48, brick=0.8, colors=(STONE, STONE2, STONE_L), z0=0.3, depth=0.06)
        m.gable(3.6, 3.0, 1.0, (0, 0, 2.7), STONE_D, color2=STONE2, over=0.25, rows=2, cols=3, axis='y')
        m.poly([(-1.5, -1.82, 2.7), (1.5, -1.82, 2.7), (0, -1.82, 3.7)], STONE2, jit=0)
        m.box((1.1, 0.14, 1.9), (0, -1.86, 1.25), '#16121a', jit=0)
        m.box((0.5, 0.1, 1.8), (-0.4, -1.95, 1.2), IRON2, rot=(0, 0, 25), jit=0.03)
        for sx in (-1, 1):
            m.cyl(0.16, 2.2, (sx * 0.95, -2.0, 1.4), STONE_L, seg=8, jit=0.03)
        m.blob(0.14, (0, -1.95, 3.1), '#c08aff', mat='glow_violet', sub=1, amp=0)

    @prop('shrine')
    def _(m):
        m.cyl(1.1, 0.3, (0, 0, 0.15), STONE2, seg=8, jit=0.05)
        m.cyl(0.8, 0.24, (0, 0, 0.42), STONE, seg=8, jit=0.05)
        for sx in (-1, 1):
            m.box((0.26, 0.26, 1.8), (sx * 0.55, 0, 1.44), STONE_L, jit=0.04)
        m.box((1.7, 0.36, 0.26), (0, 0, 2.45), STONE, jit=0.04)
        m.box((2.0, 0.44, 0.14), (0, 0, 2.65), ROOF_RED, jit=0.04)
        m.cyl(0.34, 0.1, (0, 0, 1.5), '#ffd58a', mat='glow_warm', seg=12, rot=(90, 0, 0), jit=0)     # the harvest moon
        m.blob(0.2, (0, -0.4, 0.62), '#e8903a', sub=1, amp=0.1); m.blob(0.14, (0.3, -0.45, 0.6), '#d9523a', sub=1, amp=0.1)

    @prop('windmill')
    def _(m):
        m.cyl(2.4, 1.2, (0, 0, 0.6), STONE, r2=2.2, seg=10, jit=0.06, grad=(0.7, 1.0))
        m.cyl(2.2, 6.2, (0, 0, 4.3), PLASTER, r2=1.5, seg=10, jit=0.03, grad=(0.82, 1.05))
        for z in (2.6, 5.0):
            m.cyl(2.2 - (z - 1.2) * 0.113 + 0.03, 0.2, (0, 0, z), TIMBER, seg=10, caps=False, jit=0.03)
        m.cone(1.9, 2.0, (0, 0, 8.4), ROOF_RED, seg=10, top=ROOF_RED2, jit=0.07)
        door(m, 0, -2.22, 0, w=1.0, h=2.0)
        window(m, 0, -1.72, 5.6, w=0.6, h=0.8)
        with m.at((0, -1.9, 7.2), rot=(90, 0, 0)):
            m.cyl(0.2, 0.9, (0, 0, 0), WOOD_D, seg=6)
            for k in range(4):
                with m.at((0, 0, 0.4), rz=k * 90 + 20):
                    m.box((0.1, 4.4, 0.1), (0, 2.3, 0), WOOD_D, jit=0.03)
                    for j in range(6):
                        m.box((1.0, 0.5, 0.04), (0.5, 1.0 + j * 0.6, 0.02), CLOTH_C if j % 2 else '#d8ccb0', mat='env_ds', jit=0.04)

    # ------------------------------------------------------------ ruins, industry, the end of the world
    @prop('ruin_column')
    def _(m):
        m.box((0.9, 0.9, 0.3), (0, 0, 0.15), STONE2, jit=0.04)
        m.cyl(0.32, 2.4, (0, 0, 1.5), STONE_L, r2=0.28, seg=8, jit=0.06, grad=(0.7, 1.05))
        m.cyl(0.3, 0.5, (0.05, 0.02, 2.9), STONE_L, r2=0.2, seg=8, rot=(8, 10, 0), jit=0.08)
        m.cyl(0.3, 0.8, (1.0, 0.3, 0.3), STONE_L, seg=8, rot=(0, 90, 30), jit=0.06)
        m.blob(0.25, (0.2, -0.3, 0.4), MOSS, scale=(1, 1, 0.5), sub=1)

    @prop('ruin_wall')
    def _(m):
        m.box((3.6, 0.5, 0.5), (0, 0, 0.25), STONE2, jit=0.03)
        hs = (2.2, 2.6, 1.9, 1.2, 0.7, 1.4)
        for i, h in enumerate(hs):
            m.box((0.6, 0.46, h), (-1.5 + i * 0.6, 0, h / 2 + 0.2), m.rnd.choice((STONE, STONE2, STONE_L)), jit=0.06, grad=(0.7, 1.04))
        brick_face(m, 1.8, 1.8, -0.24, face='-y', course=0.3, brick=0.5, colors=(STONE, STONE2, STONE_L), x0=-1.8, z0=0.2, depth=0.05, chip=0.3)
        m.blob(0.3, (1.3, -0.4, 0.15), STONE_D, sub=1, flat=-0.15, amp=0.25); m.blob(0.2, (0.6, 0.5, 0.1), STONE, sub=1, flat=-0.1, amp=0.25)

    @prop('ruin_arch')
    def _(m):
        for sx in (-1, 1):
            m.box((0.8, 0.8, 2.6 if sx < 0 else 2.0), (sx * 1.4, 0, 1.3 if sx < 0 else 1.0), STONE2, jit=0.05, grad=(0.7, 1.04))
        arch(m, 2.0, 2.6, 0.8, (0, 0, 0), color=STONE, n=9, t=0.5)
        m.blob(0.4, (1.9, -0.6, 0.2), STONE_D, sub=1, flat=-0.2, amp=0.25)
        m.blob(0.3, (-0.2, 0.1, 3.75), MOSS, scale=(1.4, 1, 0.4), sub=1)

    @prop('ruin_stall')
    def _(m):
        for sx, h in ((-1, 2.0), (1, 1.2)):
            m.box((0.12, 0.12, h), (sx * 1.2, 0.6, h / 2), '#6a5a48', rot=(0, sx * 6, 0), jit=0.05)
        m.box((2.6, 1.4, 0.1), (0, 0, 0.7), '#8a7458', rot=(0, 10, 0), jit=0.06)
        m.poly([(-1.4, -0.9, 1.5), (0.6, -0.9, 0.9), (0.9, 0.8, 1.2), (-1.4, 0.8, 2.0)], '#8a5a4a', mat='env_ds', jit=0.05)
        m.blob(0.5, (0.9, -0.6, 0.15), '#a89878', scale=(1.4, 1, 0.4), sub=1, flat=-0.1)

    @prop('pipe_vent')
    def _(m):
        m.cyl(0.4, 0.3, (0, 0, 0.15), IRON2, seg=8)
        m.cyl(0.26, 1.8, (0, 0, 1.1), BRASS2, seg=8, grad=(0.7, 1.05))
        m.cyl(0.32, 0.14, (0, 0, 1.3), BRASS, seg=8); m.cyl(0.32, 0.14, (0, 0, 0.6), BRASS, seg=8)
        m.cyl(0.26, 0.8, (0.3, 0, 2.15), BRASS2, seg=8, rot=(0, 50, 0))
        m.cyl(0.36, 0.2, (0.66, 0, 2.45), IRON2, seg=8, rot=(0, 50, 0))
        m.cyl(0.1, 0.04, (0, -0.27, 1.0), '#f0f0e0', seg=8, rot=(90, 0, 0)); m.cyl(0.13, 0.03, (0, -0.26, 1.0), BRASS, seg=8, rot=(90, 0, 0))

    @prop('gear_half')
    def _(m):
        with m.at((0, 0, -0.5), rot=(12, 8, 0)):
            gear(m, 1.6, 0.4, (0, 0, 0.6), teeth=10, color=BRASS2)

    @prop('rail')
    def _(m):
        for k in range(5):
            m.box((1.5, 0.24, 0.1), (0, -0.8 + k * 0.4, 0.05), WOOD_D, jit=0.07)
        for sx in (-1, 1):
            m.box((0.08, 2.0, 0.1), (sx * 0.5, 0, 0.14), IRON2, jit=0.03)

    @prop('minecart')
    def _(m):
        m.box((1.0, 1.5, 0.7), (0, 0, 0.75), IRON2, taper=1.2, jit=0.05, grad=(0.7, 1.05))
        m.box((1.25, 1.75, 0.08), (0, 0, 1.12), IRON, jit=0.02)
        for sx in (-1, 1):
            for y in (-0.45, 0.45):
                m.cyl(0.22, 0.1, (sx * 0.55, y, 0.26), IRON, seg=8, rot=(0, 90, 0))
        for k in range(6):
            m.blob(0.22, (m.rnd.uniform(-0.3, 0.3), m.rnd.uniform(-0.5, 0.5), 1.15), m.rnd.choice((ROCK_D, '#e9c860', ROCK)), sub=1, amp=0.2)

    @prop('mine_frame')
    def _(m):
        for sx in (-1, 1):
            m.box((0.3, 0.3, 2.8), (sx * 1.3, 0, 1.4), TIMBER, rot=(0, -sx * 4, 0), jit=0.05)
            m.box((0.2, 0.2, 1.4), (sx * 0.9, 0, 2.5), TIMBER2, rot=(0, sx * 45, 0), jit=0.05)
        m.box((3.3, 0.36, 0.34), (0, 0, 2.95), TIMBER, jit=0.05)
        m.box((2.2, 0.2, 2.6), (0, 0.3, 1.3), '#141018', jit=0)
        m.blob(1.8, (0, 1.4, 1.2), ROCK_D, scale=(1.5, 0.9, 1.3), sub=2, amp=0.2, flat=-1.2, jit=0.08, grad=(0.55, 1.0))
        lantern(m, 1.0, -0.25, 2.45)

    @prop('toll_tower')
    def _(m):
        m.box((3.0, 3.0, 0.5), (0, 0, 0.25), STONE_D, jit=0.04)
        m.box((2.6, 2.6, 5.0), (0, 0, 3.0), STONE, jit=0.03, grad=(0.7, 1.04))
        for f in ('-y', '+y', '+x', '-x'):
            brick_face(m, 2.6, 5.0, -1.3, face=f, course=0.5, brick=0.9, colors=(STONE, STONE2, STONE_L), z0=0.5, depth=0.06, chip=0.2)
        m.box((3.2, 3.2, 0.3), (0, 0, 5.65), STONE_L, jit=0.03)
        for a, b in ((-1, -1), (1, -1), (-1, 1), (1, 1), (0, -1), (0, 1), (-1, 0), (1, 0)):
            m.box((0.7, 0.7, 0.6), (a * 1.25, b * 1.25, 6.1), STONE2, jit=0.05)
        door(m, 0, -1.3, 0.5, w=1.0, h=2.0, color=WOOD_D, step=False)
        window(m, 0, -1.3, 4.0, w=0.5, h=0.9, frame=STONE_D)
        banner(m, 0, -1.4, 5.5, color=CLOTH_Y, trim='#3a3a3a', w=0.9, h=1.2)
        m.box((3.6, 0.14, 0.14), (2.6, -1.6, 1.0), '#c8503a', jit=0)            # the toll bar
        m.box((0.2, 0.2, 1.2), (1.2, -1.6, 0.6), WOOD_D, jit=0)

    @prop('burnt_frame')
    def _(m):
        c = '#2a2624'
        for x, y, h, ry in ((-2, -1.5, 3.2, 3), (2, -1.5, 2.2, -5), (-2, 1.5, 2.6, 4), (2, 1.5, 3.4, 0)):
            m.box((0.24, 0.24, h), (x, y, h / 2), c, rot=(0, ry, 0), jit=0.06)
        m.box((4.2, 0.2, 0.22), (0, -1.5, 2.1), c, rot=(0, -13, 0), jit=0.06)
        m.box((0.2, 3.2, 0.22), (-2, 0, 2.5), c, rot=(10, 0, 0), jit=0.06)
        m.box((0.2, 3.6, 0.2), (0.4, 0, 0.5), c, rot=(16, 0, 30), jit=0.06)
        m.box((4.0, 3.0, 0.14), (0, 0, 0.07), '#3a3634', jit=0.05)
        for x, y in ((-1, 0.4), (0.8, -0.6), (1.4, 0.9)):
            m.blob(0.3, (x, y, 0.16), '#ff8a2a', mat='glow_fire', scale=(1.4, 1, 0.3), sub=1, amp=0.2)
        m.blob(0.7, (-0.6, -0.5, 0.25), '#4a4440', scale=(1.3, 1, 0.5), sub=1, flat=-0.2, amp=0.3)

    @prop('shadow_house')
    def _(m):
        c, c2 = '#4a4660', '#5a5674'
        m.box((4.0, 3.4, 3.0), (0, 0, 1.5), c, jit=0.03, grad=(0.5, 1.0))
        m.gable(4.0, 3.4, 1.6, (0, 0, 3.0), '#3a3650', color2='#444060', over=0.3, rows=3, cols=4)
        m.gable_wall(3.4, 1.6, 2.0, c2, 3.0)
        m.box((0.9, 0.1, 1.8), (-0.8, -1.72, 0.9), '#16121a', jit=0)
        for x in (0.9,):
            m.box((0.8, 0.1, 0.9), (x, -1.72, 1.8), '#c08aff', mat='glow_violet', jit=0)
        m.box((0.1, 0.7, 0.8), (2.02, 0.4, 1.9), '#c08aff', mat='glow_violet', jit=0)

    @prop('shop_cart')
    def _(m):
        c = '#a8aeb6'
        for z in (0.5, 0.95):
            m.box((0.55, 0.9, 0.03), (0, 0, z), c, jit=0)
        for sx in (-1, 1):
            m.box((0.03, 0.9, 0.45), (sx * 0.27, 0, 0.73), c, jit=0)
            for y in (-0.38, 0.38):
                m.cyl(0.06, 0.04, (sx * 0.24, y, 0.07), '#2a2a2e', seg=6, rot=(0, 90, 0))
                m.box((0.03, 0.03, 0.42), (sx * 0.24, y, 0.3), c, jit=0)
        m.box((0.55, 0.03, 0.45), (0, 0.45, 0.73), c, jit=0); m.box((0.55, 0.03, 0.45), (0, -0.45, 0.73), c, jit=0)
        m.box((0.6, 0.05, 0.05), (0, -0.6, 1.05), '#c8503a', jit=0)
        for sx in (-1, 1):
            m.box((0.03, 0.2, 0.03), (sx * 0.27, -0.52, 1.02), c, rot=(-30, 0, 0), jit=0)

    @prop('traffic_cone')
    def _(m):
        m.box((0.4, 0.4, 0.04), (0, 0, 0.02), '#e8642a', jit=0)
        m.cone(0.16, 0.6, (0, 0, 0.34), '#f07a2a', seg=8, top='#ff9a4a')
        m.cyl(0.115, 0.1, (0, 0, 0.3), '#f4f4f0', r2=0.09, seg=8, caps=False)

    @prop('pallet')
    def _(m):
        planks(m, 1.2, 1.2, 0.16, color=WOOD2, pw=0.24)
        for y in (-0.5, 0, 0.5):
            m.box((1.2, 0.1, 0.1), (0, y, 0.05), WOOD, jit=0.05)
        crate(m, -0.26, -0.2, 0.16, 0.56); crate(m, 0.3, 0.22, 0.16, 0.52, rz=18); crate(m, 0.0, 0.0, 0.72, 0.46, rz=38)

    @prop('wreck')
    def _(m):
        c = '#5a4638'
        m.box((0.3, 6.0, 0.3), (0, 0, 0.2), c, rot=(4, 0, 0), jit=0.06)
        for k in range(6):
            y = -2.5 + k * 1.0
            h = 2.4 - abs(k - 2.5) * 0.4
            for sx in (-1, 1):
                if (k + sx) % 5 == 0:
                    continue
                m.cyl(0.1, h, (sx * 0.7, y, h * 0.42), c, r2=0.05, seg=5, rot=(0, sx * 32, 0), jit=0.06)
        m.cyl(0.14, 4.0, (0.2, 0.8, 1.8), c, r2=0.08, seg=6, rot=(20, 14, 0), jit=0.05)
        m.poly([(0.3, 0.9, 3.2), (1.6, 1.2, 2.6), (0.5, 1.3, 1.6)], '#c8c0a8', mat='env_ds', jit=0.05)
        m.blob(0.5, (-0.9, -2.0, 0.2), '#6a8a6a', scale=(1.2, 1, 0.5), sub=1, flat=-0.15)

    @prop('buoy')
    def _(m):
        m.cyl(0.4, 0.5, (0, 0, 0.2), '#c8483a', r2=0.3, seg=8)
        m.cyl(0.3, 0.12, (0, 0, 0.5), '#f2efe6', seg=8)
        m.cyl(0.04, 1.0, (0, 0, 1.0), IRON, seg=4)
        m.blob(0.14, (0, 0, 1.55), '#6af0ff', mat='glow_cyan', sub=1, amp=0)

    @prop('tidepool')
    def _(m):
        for k in range(9):
            a = tau * k / 9
            m.blob(m.rnd.uniform(0.3, 0.5), (math.cos(a) * 1.25, math.sin(a) * 1.05, 0.1), m.rnd.choice((ROCK, ROCK_D, ROCK2)), scale=(1.2, 1, 0.6), sub=1, flat=-0.1, amp=0.2)
        m.disc(1.15, (0, 0, 0.06), '#3fa8b8', seg=12, mat='water', jit=0)
        m.blob(0.12, (0.3, 0.2, 0.1), '#e8903a', sub=1, amp=0.3, scale=(1.4, 1.4, 0.4))
        m.blob(0.1, (-0.4, -0.2, 0.1), '#d8506a', sub=1, amp=0.3, scale=(1.4, 1.4, 0.4))

    @prop('dun_entrance')
    def _(m):
        # a stone doorway into a mound: where a dungeon opens onto the overworld
        m.blob(3.6, (0, 2.2, 0.9), ROCK_D, scale=(1.25, 1.0, 0.8), sub=3, amp=0.14, flat=-0.9, top=ROCK, grad=(0.55, 1.04), jit=0.08)
        for sx in (-1, 1):
            m.box((0.9, 1.0, 3.0), (sx * 1.5, -1.3, 1.5), D_STONE2, jit=0.04, grad=(0.7, 1.02))
            with m.at((sx * 1.5, -1.3, 0)):
                brick_face(m, 0.9, 3.0, -0.5, face='-y', course=0.43, brick=0.45, depth=0.07, chip=0.0)
            m.cyl(0.05, 0.5, (sx * 1.5, -1.95, 2.0), IRON, seg=5, rot=(-30, 0, 0))
            m.blob(0.16, (sx * 1.5, -2.1, 2.36), '#ff8a2a', mat='glow_fire', scale=(1, 1, 1.5), sub=1, amp=0.1)
        arch(m, 2.1, 3.0, 1.0, (0, -1.3, 0), color=D_STONE, n=9, t=0.6)
        m.box((2.1, 0.3, 4.0), (0, -0.9, 2.0), '#0c0a10', jit=0)
        m.box((1.4, 0.1, 0.5), (0, -1.05, 0.5), '#ff8a2a', mat='glow_fire', jit=0)
        for i in range(3):
            m.box((2.6 + i * 0.5, 0.5, 0.16), (0, -1.9 - i * 0.45, 0.24 - i * 0.08), D_STONE if i % 2 else D_TRIM, jit=0.05)
        for x, y, s in ((-2.9, -1.2, 0.7), (3.0, -0.8, 0.9), (2.4, -2.0, 0.4)):
            m.blob(s, (x, y, s * 0.4), ROCK, sub=1, flat=-s * 0.4, amp=0.22, jit=0.08)
        m.blob(0.7, (-0.8, 0.6, 3.5), MOSS, scale=(1.6, 1.2, 0.3), sub=1); m.blob(0.5, (1.4, 1.0, 3.2), MOSS2, scale=(1.6, 1.2, 0.3), sub=1)

    @prop('gate_arch')
    def _(m):
        # a zone exit: stone gateposts and a hanging lantern over the road
        for sx in (-1, 1):
            m.box((0.9, 0.9, 0.4), (sx * 2.2, 0, 0.2), STONE_D, jit=0.04)
            m.box((0.7, 0.7, 3.2), (sx * 2.2, 0, 1.9), STONE, jit=0.04, grad=(0.7, 1.04))
            with m.at((sx * 2.2, 0, 0)):
                for f in ('-y', '+y'):
                    brick_face(m, 0.7, 3.0, -0.35, face=f, course=0.4, brick=0.4, colors=(STONE, STONE2, STONE_L), z0=0.4, depth=0.05, chip=0)
            m.box((0.95, 0.95, 0.2), (sx * 2.2, 0, 3.6), STONE_L, jit=0.03)
            m.blob(0.3, (sx * 2.2, 0, 3.95), STONE2, sub=1, amp=0.05)
        m.box((5.0, 0.24, 0.3), (0, 0, 3.3), TIMBER, jit=0.04)
        m.box((4.6, 0.1, 0.7), (0, -0.05, 2.85), WOOD2, jit=0.04)
        m.box((4.2, 0.08, 0.4), (0, -0.1, 2.85), CLOTH_Y, jit=0.02)
        lantern(m, -1.5, 0, 2.2); lantern(m, 1.5, 0, 2.2)

    # ------------------------------------------------------------ dungeon dressing
    @prop('d_shelf')
    def _(m):
        for sx in (-1, 1):
            m.box((0.1, 0.5, 2.2), (sx * 0.9, 0, 1.1), WOOD_D, jit=0.05)
        for z in (0.3, 0.9, 1.5, 2.1):
            m.box((1.9, 0.5, 0.06), (0, 0, z), WOOD, jit=0.06)
        for z in (0.33, 0.93, 1.53):
            for k in range(5):
                x = -0.7 + k * 0.35 + m.rnd.uniform(-0.04, 0.04)
                c = m.rnd.choice(('#8dd070', '#d9523a', '#e8b93c', '#6ab8d8', '#c8a878'))
                if m.rnd.random() < 0.2:
                    continue
                m.cyl(0.11, 0.26, (x, 0, z + 0.13), c, seg=6, jit=0.05)
                m.cyl(0.08, 0.05, (x, 0, z + 0.285), '#c8a878', seg=6)

    @prop('d_rubble')
    def _(m):
        for k in range(8):
            a, r, s = m.rnd.uniform(0, tau), m.rnd.uniform(0, 0.9), m.rnd.uniform(0.15, 0.4)
            m.box((s * 1.4, s, s * 0.7), (math.cos(a) * r, math.sin(a) * r, s * 0.3), m.rnd.choice((D_STONE, D_STONE2, D_TRIM)),
                  rot=(m.rnd.uniform(-20, 20), m.rnd.uniform(-20, 20), m.rnd.uniform(0, 90)), jit=0.07)

    @prop('d_roots')
    def _(m):
        c = '#6a4a34'
        for k in range(5):
            a = tau * k / 5 + m.rnd.uniform(-0.3, 0.3)
            L = m.rnd.uniform(1.0, 1.8)
            with m.at((0, 0, 0), rz=math.degrees(a)):
                m.cyl(0.14, L, (L * 0.45, 0, 0.14), c, r2=0.04, seg=5, rot=(0, 82, 0), jit=0.08)
                m.cyl(0.05, L * 0.5, (L * 0.8, 0.2, 0.1), c, r2=0.02, seg=4, rot=(0, 85, 35), jit=0.08)
        m.blob(0.4, (0, 0, 0.2), c, scale=(1, 1, 0.8), sub=1, flat=-0.2, amp=0.25)
        m.blob(0.16, (0.3, -0.3, 0.14), '#8dff7a', mat='glow_green', sub=1, amp=0.1, scale=(1, 1, 0.6))

    @prop('d_brazier')
    def _(m):
        for k in range(3):
            a = tau * k / 3
            m.cyl(0.04, 1.2, (math.cos(a) * 0.22, math.sin(a) * 0.22, 0.56), IRON, seg=4, rot=(-math.degrees(math.sin(a)) * 0.3, math.degrees(math.cos(a)) * 0.3, 0))
        m.cyl(0.26, 0.3, (0, 0, 1.2), IRON2, r2=0.46, seg=8)
        m.cyl(0.4, 0.06, (0, 0, 1.36), '#ff8a2a', mat='glow_fire', seg=8)
        m.cone(0.26, 0.6, (0, 0, 1.66), '#ff8a2a', mat='glow_fire', seg=6)
        m.cone(0.13, 0.4, (0.04, 0, 1.72), '#ffd58a', mat='glow_warm', seg=5)

    @prop('d_banner')
    def _(m):
        banner(m, 0, 0, 2.7, w=0.9, h=1.7, color='#7a2a2a', trim=GOLD)

    @prop('d_icicles')
    def _(m):
        for k in range(7):
            x = -0.9 + k * 0.3 + m.rnd.uniform(-0.05, 0.05)
            h = m.rnd.uniform(0.3, 0.9)
            m.cone(0.09, h, (x, 0, 2.9 - h / 2), '#a8d8f0', seg=4, rot=(180, 0, 0), top='#e8f8ff', mat='glow_ice')

    @prop('d_wall_low')
    def _(m):
        # the kerb that stands in for a wall on the two sides nearest the camera
        m.box((4.0, 0.72, 0.34), (0, 0, 0.17), D_STONE2, jit=0.03, grad=(0.7, 0.95))
        for f in ('-y', '+y'):
            brick_face(m, 4.0, 0.28, -0.25, face=f, course=0.28, brick=0.84, z0=0.34, depth=0.07, chip=0.0)
        m.box((4.0, 0.5, 0.28), (0, 0, 0.48), D_DARK, jit=0.0)
        for x in (-1.5, -0.5, 0.5, 1.5):
            m.box((0.96, 0.74, 0.1), (x, 0, 0.67), m.rnd.choice((D_STONE, D_TRIM, D_STONE2)), jit=0.05)

    @prop('d_pallet')
    def _(m):
        planks(m, 1.2, 1.2, 0.16, color=WOOD2, pw=0.24)
        crate(m, -0.26, -0.2, 0.16, 0.56, color='#9a7a50'); crate(m, 0.3, 0.22, 0.16, 0.52, rz=18, color='#9a7a50')
