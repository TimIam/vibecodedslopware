"""The first edition's trees, ground cover and rocks. The rest of the scatter atlas is built by props.py, which also keeps these
rows in assets/blockout/env_props.glb until NATURE's own file replaces them. Called from environment.py (register), which
supplies the palette and shared parts.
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
    @prop('hedge')
    def _(m):
        m.blob(1.0, (0, 0, 0.5), LEAF_D, scale=(1.15, 0.45, 0.62), sub=2, amp=0.1, flat=-0.5, top=LEAF2, grad=(0.6, 1.08), jit=0.07)

