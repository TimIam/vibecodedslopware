"""Round 2 environment art: each race capital's own store and houses, its market stalls and lamps, and the set
dressing for the plain zones (Tinker Terraces, the Cold Chain). Called from environment.py (register), which
supplies the palette and shared parts. Buildings are single GLBs (front is -Y, like the rest of the kit); the
props go into the env_props atlas.
"""
import math


def register(model, prop, E):
    globals().update({k: v for k, v in vars(E).items() if not k.startswith('__')})
    tau = math.tau
    COPPER, COPPER2, VERDI = '#b8693a', '#9a5530', '#5fa890'
    BRICK = ('#9a6a52', '#8a5c48', '#a8785c', '#946450')
    HIDE, HIDE2, HIDE3, BONE = '#b8946a', '#a07c54', '#c8a878', '#ece2c8'
    PEARL, TEAL, TEAL2, SHELL, SHELL2 = '#f2efe6', '#3f9ab0', '#7ad8e0', '#f0b8c0', '#f8dcd0'
    CAP_T, CAP_T2, CAP_P, CAP_P2, CAP_R, CAP_R2 = '#3f8f86', '#74d0b8', '#7a5aa8', '#a88ad8', '#c0483a', '#e8784a'
    STALK, STALK2, GILL = '#e3dcc6', '#cfc5a8', '#b89a86'

    def tusk(m, x, y, z, h=2.2, lean=18, face=0, r=0.2, color=None):
        """A curved tusk standing on the ground, tip curling toward local +x."""
        color = color or BONE
        with m.at((x, y, z), rz=face):
            n = 5
            px, pz, a = 0.0, 0.0, -lean * 0.3
            for i in range(n):
                seg = h / n
                rr0, rr1 = r * (1 - i / n * 0.85), r * (1 - (i + 1) / n * 0.85)
                ca, sa = math.cos(math.radians(a)), math.sin(math.radians(a))
                m.cyl(rr0, seg * 1.08, (px + sa * seg / 2, 0, pz + ca * seg / 2), color, r2=max(0.02, rr1), seg=6, rot=(0, a, 0), grad=(0.86, 1.06), jit=0.03)
                px += sa * seg; pz += ca * seg
                a += lean

    def mush(m, x, y, z, s=1.0, cap=None, cap2=None, stalk=None, glow=None, spots=True, squash=0.5):
        cap = cap or CAP_R
        m.cyl(0.16 * s, 1.0 * s, (x, y, z + 0.5 * s), stalk or STALK, r2=0.11 * s, seg=6, grad=(0.75, 1.05))
        m.blob(0.55 * s, (x, y, z + 1.0 * s), cap, scale=(1, 1, squash), sub=1, flat=0.0, amp=0.07, top=cap2, mat=glow)
        if spots and not glow:
            for k in range(3):
                a = tau * k / 3 + x
                m.blob(0.1 * s, (x + math.cos(a) * 0.28 * s, y + math.sin(a) * 0.28 * s, z + (1.0 + 0.2 * squash / 0.5) * s), '#f4ead0', scale=(1, 1, 0.3), sub=1, amp=0.0)

    def yurt(m, r, wall_h, roof_h, wall=HIDE, roof=HIDE3, band='#b8503a', seg=14):
        m.cyl(r + 0.08, 0.3, (0, 0, 0.15), ROCK_D, seg=seg, jit=0.05)
        m.cyl(r, wall_h, (0, 0, wall_h / 2 + 0.1), wall, seg=seg, grad=(0.74, 1.02), jit=0.07)
        m.cyl(r + 0.03, 0.26, (0, 0, wall_h * 0.72), band, seg=seg, caps=False, jit=0.04)
        for k in range(seg):                                                    # painted teeth under the band
            a = tau * (k + 0.5) / seg
            m.cone(0.2, 0.34, (math.cos(a) * (r + 0.02), math.sin(a) * (r + 0.02), wall_h * 0.72 - 0.3), '#e2b53a', seg=3, rot=(180, 0, math.degrees(a)), jit=0.03)
        m.cyl(r + 0.45, roof_h, (0, 0, wall_h + 0.1 + roof_h / 2), roof, r2=r * 0.2, seg=seg, caps=False, grad=(0.78, 1.08), jit=0.09)
        m.cyl(r * 0.24, 0.24, (0, 0, wall_h + roof_h + 0.16), BARK2, seg=8, jit=0.03)
        m.cyl(r * 0.18, 0.06, (0, 0, wall_h + roof_h + 0.3), '#ff8a2a', mat='glow_fire', seg=8, jit=0)
        for k in range(7):                                                      # roof poles through the smoke ring
            a = tau * k / 7 + 0.3
            m.cyl(0.035, 1.1, (math.cos(a) * r * 0.2, math.sin(a) * r * 0.2, wall_h + roof_h + 0.5), BARK, seg=4,
                  rot=(math.degrees(math.sin(a)) * 0.4, -math.degrees(math.cos(a)) * 0.4, 0), jit=0.03)
        for k in range(5):                                                      # stitched patches
            a = tau * k / 5 + 0.9
            rr = r * 0.75
            m.box((0.9, 0.05, 0.6), (math.cos(a) * rr, math.sin(a) * rr, wall_h + 0.1 + roof_h * 0.42), m.rnd.choice((HIDE2, '#d8bc8c', '#96704a')),
                  rot=(0, 0, math.degrees(a) + 90), jit=0.04)

    def dome(m, r, z, color, top, sq=0.72, finial=True, glow='glow_cyan'):
        m.blob(r, (0, 0, z), color, scale=(1, 1, sq), sub=3, amp=0.015, flat=0.0, top=top, grad=(0.8, 1.1), jit=0.03)
        if finial:
            h = r * sq
            m.cyl(0.22, 0.2, (0, 0, z + h + 0.05), GOLD, seg=8)
            m.cyl(0.2, 0.5, (0, 0, z + h + 0.4), '#6af0ff', mat=glow, seg=8, jit=0)
            m.cone(0.3, 0.4, (0, 0, z + h + 0.85), GOLD, seg=8)

    def scallop(m, w, depth, x, y, z, colors=(SHELL, SHELL2), n=5, drop=0.35, face='-y'):
        """A shell awning: a row of fans."""
        with m.at((x, y, z), rz=FACE[face]):
            sw = w / n
            for i in range(n):
                cx = -w / 2 + sw * (i + 0.5)
                c = colors[i % 2]
                ribs = 5
                for k in range(ribs):
                    a0, a1 = math.pi * k / ribs, math.pi * (k + 1) / ribs
                    p0 = (cx - math.cos(a0) * sw / 2, -depth * math.sin(a0), -drop * math.sin(a0))
                    p1 = (cx - math.cos(a1) * sw / 2, -depth * math.sin(a1), -drop * math.sin(a1))
                    m.poly([(cx, 0, 0.02), p0, p1], lighten(c, 0.92 + 0.08 * (k % 2)), mat='env_ds', jit=0.03, grad=(0.9, 1.05))

    def copper_roof(m, w, d, z, color=COPPER, n=5, rise=0.9, over=0.25):
        """A barrel roof of riveted plates, ridge along x."""
        hd = d / 2 + over
        for k in range(n):
            a0, a1 = math.pi * k / n, math.pi * (k + 1) / n
            y0, z0, y1, z1 = -math.cos(a0) * hd, math.sin(a0) * rise, -math.cos(a1) * hd, math.sin(a1) * rise
            c = color if k % 2 == 0 else lighten(color, 0.86)
            m.poly([(-w / 2 - over, y0, z + z0), (w / 2 + over, y0, z + z0), (w / 2 + over, y1, z + z1), (-w / 2 - over, y1, z + z1)], c, mat='env_ds',
                   grad=(0.9, 1.08), jit=0.04)
        for sx in (-1, 1):
            pts = [(sx * (w / 2 + over), -math.cos(math.pi * k / n) * hd, z + math.sin(math.pi * k / n) * rise) for k in range(n + 1)]
            m.poly(pts[::sx], lighten(color, 0.7), mat='env_ds', jit=0)
        for x in (-w / 2 - over + 0.1, 0, w / 2 + over - 0.1):
            m.box((0.12, d + over * 2, 0.08), (x, 0, z + 0.02), BRASS2, jit=0)

    def brick_box(m, w, d, h, z0=0.0, colors=BRICK, base=STONE2, base_h=0.6):
        m.box((w, d, h), (0, 0, z0 + h / 2), colors[1], jit=0.02, grad=(0.78, 1.0))
        for f, span, off in (('-y', w, d / 2), ('+y', w, d / 2), ('+x', d, w / 2), ('-x', d, w / 2)):
            brick_face(m, span, h - base_h, -off, face=f, course=0.36, brick=0.8, colors=colors, depth=0.06, z0=z0 + base_h, chip=0.08)
        m.box((w + 0.2, d + 0.2, base_h), (0, 0, z0 + base_h / 2), base, jit=0.03, grad=(0.7, 1.0))

    def rivets(m, x, y, z0, z1, n=4, color=BRASS):
        for i in range(n):
            m.box((0.07, 0.07, 0.07), (x, y, z0 + (z1 - z0) * i / max(1, n - 1)), color, jit=0)

    # ================================================================ the five stores (footprint ~ 8 x 6, door on -y)
    @model('bld_store_hearthfolk')
    def _(m):
        # Crumbton: a thatched farm shop with a hayloft, the day's bread on the counter
        house(m, 8, 5.6, 3.3, wall=PLASTER2, roof=THATCH, roof2=THATCH2, rows=6, stone_h=0.8, roof_h=3.1, over=0.6, frame='#6a4a2c')
        for k in range(9):                                                      # the thatch ridge roll
            m.cyl(0.26, 1.0, (-4.2 + k * 1.05, 0, 6.42), '#a8873c', seg=6, rot=(0, 90, 0), jit=0.08)
        window(m, -1.7, -2.8, 1.75, w=3.0, h=1.3, frame='#6a4a2c')
        m.box((3.5, 0.55, 0.22), (-1.7, -3.1, 0.98), WOOD2, jit=0.04)
        for i, c in enumerate(('#d9a45a', '#c98a48', '#e2b86a', '#d9a45a')):
            m.blob(0.2, (-2.8 + i * 0.5, -3.12, 1.2), c, scale=(1.35, 0.85, 0.7), sub=1, amp=0.05)        # loaves
        for i, c in enumerate(('#e07a2a', '#d96a22')):
            m.blob(0.26, (-0.6 + i * 0.5, -3.12, 1.26), c, scale=(1, 1, 0.8), sub=1, amp=0.05)             # pumpkins
        door(m, 2.4, -2.8, 0.0, w=1.25, h=2.15, color='#7a8f4a', frame='#6a4a2c')
        awning(m, 4.6, 1.35, -1.7, -2.85, 2.9, colors=(CLOTH_G, CLOTH_C), drop=0.5)
        # the hayloft: a gabled dormer with a hoist beam
        with m.at((2.4, -1.9, 3.3)):
            m.box((2.2, 2.0, 1.5), (0, 0, 0.75), PLASTER2, jit=0.02)
            m.gable(2.2, 2.0, 1.1, (0, 0, 1.5), THATCH, color2=THATCH2, over=0.3, rows=3, cols=3, axis='y')
            m.poly([(-1.1, -1.0, 1.5), (1.1, -1.0, 1.5), (0, -1.0, 2.6)], PLASTER2)
            m.box((1.1, 0.1, 1.1), (0, -1.02, 0.65), WOOD_D, jit=0.05)
            m.box((0.14, 1.5, 0.14), (0, -1.5, 2.25), '#6a4a2c', jit=0.03)
            m.box((0.03, 0.03, 0.9), (0, -2.1, 1.75), '#c9b27c', jit=0)
            m.blob(0.3, (0, -2.1, 1.2), '#d8b860', scale=(1.2, 0.9, 0.9), sub=1, amp=0.1)                  # a bale on the hoist
        sign_board(m, 2.4, -3.0, 2.72, w=1.5, h=0.62, color='#e2c060', icon='#a8762a', frame='#6a4a2c')
        lantern(m, 3.55, -3.05, 2.2); lantern(m, 0.75, -3.05, 2.2)
        for y in (-1.2, 1.2):
            window(m, 4.0, y, 2.0, face='+x', shutters='#7a8f4a', frame='#6a4a2c'); window(m, -4.0, y, 2.0, face='-x', shutters='#7a8f4a', frame='#6a4a2c')
        for x in (-2.4, 0, 2.4):
            window(m, x, 2.8, 2.0, face='+y', frame='#6a4a2c')
        chimney(m, -2.6, 1.3, 4.3, 2.9, s=0.7, color='#a05a44', smoke_glow='glow_fire')
        # hay, sheaves, churns
        for i, (x, y, z) in enumerate(((4.75, -2.3, 0.35), (4.75, -1.3, 0.35), (4.75, -1.8, 1.02))):
            m.box((0.9, 0.95, 0.66), (x, y, z), '#d8b860', rot=(0, 0, 8 * i), jit=0.06, grad=(0.82, 1.06))
            m.box((0.94, 0.06, 0.7), (x, y, z), '#9a7a3a', rot=(0, 0, 8 * i), jit=0)
        for x in (-4.5, -4.85):
            m.cyl(0.16, 0.9, (x, -2.6 - (x + 4.5) * 0.8, 0.45), '#d8c060', r2=0.3, seg=6, grad=(0.8, 1.1))
            m.cyl(0.19, 0.08, (x, -2.6 - (x + 4.5) * 0.8, 0.4), '#8a6a30', seg=6)
        for x, y in ((-4.5, -1.6), (-4.9, -1.1)):
            m.cyl(0.2, 0.6, (x, y, 0.3), '#c8ccd0', seg=8, grad=(0.8, 1.05)); m.cyl(0.11, 0.2, (x, y, 0.7), '#b0b4b8', seg=8)
        m.cyl(0.03, 1.0, (-1.5, 0, 6.9), IRON, seg=4); m.box((0.7, 0.03, 0.3), (-1.4, 0, 7.3), GOLD, jit=0)   # weather vane

    @model('bld_store_mosskin')
    def _(m):
        # The Mulch Halls: a shop grown out of a stump under one great teal cap
        m.cyl(3.15, 3.0, (0, 0, 1.5), '#8a6a48', r2=2.75, seg=12, grad=(0.6, 1.0), jit=0.06)
        for k in range(9):
            a = tau * k / 9 + 0.2
            m.blob(0.95, (math.cos(a) * 2.95, math.sin(a) * 2.95, 0.25), '#7a5c3e', scale=(1.25, 1.0, 0.95), sub=1, flat=-0.25, amp=0.12, rot=(0, 0, math.degrees(a)))
        for k in range(14):                                                     # bark ridges
            a = tau * k / 14
            m.box((0.22, 0.14, 2.3), (math.cos(a) * 2.95, math.sin(a) * 2.95, 1.6), '#6e5238', rot=(0, 0, math.degrees(a)), jit=0.08)
        m.cyl(4.25, 0.7, (0, 0, 3.25), GILL, r2=2.6, seg=16, caps=False, grad=(1.0, 0.7), jit=0.06)
        m.blob(4.55, (0, 0, 3.55), CAP_T, scale=(1, 0.96, 0.52), sub=3, amp=0.05, flat=0.0, top=CAP_T2, grad=(0.72, 1.1))
        for k in range(12):
            a, r = m.rnd.uniform(0, tau), m.rnd.uniform(0.6, 3.6)
            z = 3.55 + 2.3 * math.sqrt(max(0.0, 1 - (r / 4.5) ** 2))
            m.blob(m.rnd.uniform(0.28, 0.62), (math.cos(a) * r, math.sin(a) * r * 0.96, z), '#e8f4e0', scale=(1, 1, 0.3), sub=1, amp=0.05)
        # the door and the counter window, cut into the front of the stump
        m.box((1.7, 0.6, 2.5), (1.6, -2.75, 1.25), '#6e5238', jit=0.03)
        door(m, 1.6, -3.05, 0.0, w=1.15, h=2.0, color='#5a7a4a', frame='#a88a5c', arch=True)
        m.box((2.5, 0.5, 1.5), (-1.3, -2.8, 1.8), '#6e5238', jit=0.03)
        m.box((2.2, 0.08, 1.2), (-1.3, -3.06, 1.8), '#8dff7a', mat='glow_green', jit=0)
        for x in (-2.0, -1.3, -0.6):
            m.box((0.07, 0.07, 1.2), (x + 0.35, -3.1, 1.8), '#a88a5c', jit=0)
        m.cyl(0.26, 2.7, (-1.3, -3.3, 1.02), '#a88a5c', seg=7, rot=(0, 90, 0), jit=0.05)                  # a log for a counter
        for i, c in enumerate(('#8dff7a', '#c08aff', '#8dff7a', '#ffd58a')):
            m.cyl(0.11, 0.3, (-2.2 + i * 0.6, -3.3, 1.45), c, mat='glow_green' if c == '#8dff7a' else ('glow_violet' if c == '#c08aff' else 'glow_warm'), seg=6, jit=0)
            m.cyl(0.07, 0.06, (-2.2 + i * 0.6, -3.3, 1.63), '#a88a5c', seg=6, jit=0)
        # shelf fungus for an awning
        for x, z, r, c0, c1 in ((-1.9, 2.95, 1.25, CAP_P, CAP_P2), (-0.6, 3.15, 1.05, '#d09a3a', '#f0c860'), (1.6, 2.75, 1.0, CAP_P, CAP_P2)):
            m.cyl(r * 0.9, 0.22, (x, -2.9, z - 0.08), GILL, r2=0.3, seg=10, caps=False, grad=(1.0, 0.7))
            m.blob(r, (x, -2.9, z), c0, scale=(1, 1.0, 0.3), sub=2, amp=0.06, flat=0.0, top=c1)
        for k in range(10):                                                     # glow lamps under the rim
            a = tau * k / 10 + 0.3
            m.cyl(0.015, 0.5, (math.cos(a) * 3.9, math.sin(a) * 3.7, 3.05), '#5a4a30', seg=3, jit=0)
            m.blob(0.19, (math.cos(a) * 3.9, math.sin(a) * 3.7, 2.72), '#8dff7a', mat='glow_green', sub=1, amp=0.0)
        for a_deg, z in ((75, 1.9), (180, 2.1), (-115, 1.8), (130, 1.5)):
            a = math.radians(a_deg - 90)
            with m.at((math.cos(a) * 2.95, math.sin(a) * 2.95, z), rz=a_deg):
                m.cyl(0.4, 0.16, (0, 0, 0), '#a88a5c', seg=8, rot=(90, 0, 0), jit=0)
                m.cyl(0.29, 0.2, (0, -0.02, 0), '#8dff7a', mat='glow_green', seg=8, rot=(90, 0, 0), jit=0)
        mush(m, -3.9, -2.6, 0, 1.5, CAP_R, CAP_R2); mush(m, 3.9, -2.7, 0, 1.2, CAP_P, CAP_P2); mush(m, 4.3, -1.7, 0, 0.8, '#d09a3a', '#f0c860')
        mush(m, -1.4, 1.2, 5.75, 1.1, '#d09a3a', '#f0c860'); mush(m, 1.6, -0.4, 5.7, 0.8, CAP_R, CAP_R2)
        m.box((1.3, 0.08, 0.5), (1.6, -3.12, 2.6), '#a88a5c', jit=0.03); m.blob(0.16, (1.6, -3.2, 2.6), '#8dff7a', mat='glow_green', sub=1, amp=0)

    @model('bld_store_brassborn')
    def _(m):
        # Gearhold: a brick emporium under a copper roof, the great gear turning over the door
        m.jit = 0.05
        brick_box(m, 8, 5.6, 4.0)
        copper_roof(m, 8, 5.6, 4.1, rise=1.5, n=6, over=0.3)
        m.box((8.3, 5.9, 0.18), (0, 0, 4.06), BRASS2, jit=0.02)
        for sx in (-1, 1):
            m.box((0.34, 0.34, 4.0), (sx * 4.0, -2.8, 2.0), IRON2, jit=0.03)
            rivets(m, sx * 4.0, -2.99, 0.5, 3.6, n=6)
        window(m, -1.7, -2.8, 1.85, w=3.0, h=1.5, frame=IRON2)
        for x in (-2.7, -1.7, -0.7):
            m.box((0.07, 0.07, 1.5), (x + 0.5, -2.93, 1.85), IRON2, jit=0)
        m.box((3.4, 0.4, 0.26), (-1.7, -3.0, 0.92), IRON2, jit=0.03)
        for i, (c, r) in enumerate(((BRASS, 0.2), (COPPER, 0.15), (BRASS2, 0.22), (BRASS, 0.14), (COPPER, 0.18))):
            m.cyl(r, 0.1, (-2.8 + i * 0.55, -3.02, 1.12 + r), c, seg=10, rot=(90, 0, 0), jit=0.03)         # cogs on show
        door(m, 2.4, -2.8, 0.0, w=1.3, h=2.3, color='#4a4e58', frame=BRASS2)
        m.cyl(0.24, 0.1, (2.4, -2.96, 1.55), '#ffd58a', mat='glow_warm', seg=10, rot=(90, 0, 0), jit=0)   # a porthole in the door
        # copper awning on brackets
        for i in range(5):
            xa = -3.9 + i * 0.9
            m.poly([(xa, -4.15, 2.75), (xa + 0.86, -4.15, 2.75), (xa + 0.86, -2.82, 3.2), (xa, -2.82, 3.2)], COPPER if i % 2 else COPPER2, mat='env_ds', jit=0.04)
        m.box((4.6, 0.08, 0.14), (-1.65, -4.15, 2.7), BRASS2, jit=0)
        for x in (-3.8, 0.5):
            m.box((0.07, 1.4, 0.07), (x, -3.5, 2.85), IRON, rot=(-19, 0, 0), jit=0)
        gear(m, 1.25, 0.26, (2.4, -3.05, 3.5), teeth=10)
        gear(m, 0.6, 0.22, (0.75, -3.02, 3.55), color=BRASS2, teeth=7)
        m.box((1.5, 0.1, 0.5), (-2.4, -2.92, 3.45), '#ffd58a', mat='glow_warm', jit=0)                    # the lit sign
        m.box((1.66, 0.08, 0.66), (-2.4, -2.88, 3.45), IRON2, jit=0)
        for y in (-1.2, 1.2):
            window(m, 4.0, y, 2.2, face='+x', frame=IRON2); window(m, -4.0, y, 2.2, face='-x', frame=IRON2)
        # stacks, the roof tank, pipes down the side
        for x, h in ((-2.8, 3.4), (-1.6, 2.6)):
            m.cyl(0.36, h, (x, 1.5, 4.6 + h / 2), '#7a5040', r2=0.28, seg=8, grad=(0.75, 1.02))
            for z in (0.3, 0.6, 0.9):
                m.cyl(0.38 - z * 0.06, 0.1, (x, 1.5, 4.6 + h * z), IRON2, seg=8, jit=0)
            m.cyl(0.26, 0.1, (x, 1.5, 4.66 + h), '#ff8a2a', mat='glow_fire', seg=8, jit=0)
        m.cyl(0.8, 1.9, (2.2, 0.9, 5.7), COPPER, seg=10, rot=(0, 90, 0), grad=(0.8, 1.08))
        for x in (1.5, 2.9):
            m.cyl(0.84, 0.12, (x, 0.9, 5.7), BRASS2, seg=10, rot=(0, 90, 0), jit=0)
        m.cyl(0.13, 0.05, (2.2, 0.08, 5.7), '#f0f0e0', seg=8, rot=(90, 0, 0), jit=0)
        for y in (-0.4, 0.5):
            m.cyl(0.14, 3.6, (4.3, y, 2.0), COPPER2 if y < 0 else BRASS2, seg=6, grad=(0.75, 1.05))
            m.cyl(0.2, 0.12, (4.3, y, 1.2), IRON2, seg=6); m.cyl(0.2, 0.12, (4.3, y, 2.8), IRON2, seg=6)
        m.cyl(0.28, 0.08, (4.48, 0.05, 1.7), '#b8503a', seg=8, rot=(0, 90, 0), jit=0)                     # valve wheel
        crate(m, -4.65, -2.5, 0, 0.7, rz=10, color='#7a6a5a'); barrel(m, -4.6, -1.5, 0, color=COPPER2, lid=BRASS)
        for x in (1.55, 3.25):
            m.cyl(0.07, 1.9, (x, -3.25, 0.95), IRON, seg=6); m.blob(0.18, (x, -3.25, 2.0), '#ffd58a', mat='glow_warm', sub=1, amp=0)

    @model('bld_store_tuskling')
    def _(m):
        # Snoutfall: the trade yurt, hides stitched over a mammoth-rib frame, tusks for a doorway
        yurt(m, 3.5, 2.1, 2.5)
        # doorway
        m.box((1.7, 0.3, 2.2), (0.9, -3.42, 1.2), '#5a3a26', jit=0.03)
        m.poly([(0.15, -3.6, 2.3), (1.65, -3.6, 2.3), (1.5, -3.62, 0.9), (0.5, -3.62, 0.5)][::-1], '#a8643a', mat='env_ds')
        tusk(m, -0.05, -3.75, 0, h=3.3, lean=13, r=0.26); tusk(m, 1.85, -3.75, 0, h=3.3, lean=13, face=180, r=0.26)
        m.box((0.5, 0.5, 0.5), (0.9, -3.75, 3.1), '#b8503a', rot=(0, 45, 0), jit=0.03)
        m.box((0.2, 0.52, 0.2), (0.9, -3.75, 3.1), '#e2b53a', rot=(0, 45, 0), jit=0)
        # the trading rack beside it: poles, hanging goods, pots
        with m.at((-2.9, -3.5, 0), rz=-14):
            for sx in (-1, 1):
                m.cyl(0.07, 2.4, (sx * 1.3, 0, 1.2), BARK2, seg=5, jit=0.04)
                m.cyl(0.05, 1.3, (sx * 1.3, 0.5, 0.6), BARK2, seg=5, rot=(40, 0, 0), jit=0.04)
            m.cyl(0.06, 2.9, (0, 0, 2.3), BARK, seg=5, rot=(0, 90, 0), jit=0.04)
            for i, (c, hh) in enumerate((('#a8643a', 0.9), ('#8a3a2a', 0.6), ('#d8bc8c', 1.0), ('#8a3a2a', 0.55), ('#b8946a', 0.8))):
                x = -1.0 + i * 0.5
                m.poly([(x - 0.18, 0, 2.25), (x + 0.18, 0, 2.25), (x + 0.14, 0, 2.25 - hh), (x - 0.14, 0, 2.3 - hh)], c, mat='env_ds', jit=0.04)
            m.box((2.5, 0.8, 0.12), (0, -0.2, 0.7), WOOD_D, jit=0.05)
            for sx in (-1, 1):
                m.box((0.12, 0.7, 0.7), (sx * 1.1, -0.2, 0.35), BARK2, jit=0.04)
            for i, c in enumerate(('#b8503a', '#e2b53a', '#4f8a8a', '#b8503a')):
                m.cyl(0.17, 0.3, (-0.9 + i * 0.6, -0.25, 0.92), c, r2=0.11, seg=8, jit=0.04)
        # totem, drum, fire bowl, banners on the roof poles
        with m.at((3.6, -3.4, 0)):
            m.cyl(0.36, 3.2, (0, 0, 1.6), BARK, r2=0.3, seg=8, grad=(0.7, 1.05))
            for z, c in ((0.8, '#4f8a8a'), (1.7, '#b8503a'), (2.6, '#e2b53a')):
                m.box((0.86, 0.72, 0.5), (0, 0, z), c, jit=0.04)
                for sx in (-1, 1):
                    m.box((0.14, 0.08, 0.14), (sx * 0.2, -0.37, z + 0.08), '#f6eeda', jit=0)
            for sx in (-1, 1):
                tusk(m, sx * 0.45, -0.1, 1.9, h=0.8, lean=22, face=0 if sx > 0 else 180, r=0.09)
        m.cyl(0.42, 0.5, (2.6, -4.3, 0.25), '#8a5a3a', seg=10); m.cyl(0.44, 0.06, (2.6, -4.3, 0.52), '#e8dcc0', seg=10, jit=0)
        m.cyl(0.5, 0.3, (-0.75, -3.75, 0.4), IRON2, r2=0.3, seg=8); m.cone(0.26, 0.5, (-0.75, -3.75, 0.8), '#ff8a2a', mat='glow_fire', seg=6)
        for k in range(3):
            m.cyl(0.05, 0.5, (-0.75 + math.cos(k * 2.1) * 0.3, -3.75 + math.sin(k * 2.1) * 0.3, 0.2), IRON, seg=4, rot=(math.sin(k * 2.1) * 20, -math.cos(k * 2.1) * 20, 0))
        for a_deg, c in ((200, '#b8503a'), (320, '#4f8a8a'), (80, '#e2b53a')):
            a = math.radians(a_deg)
            m.cyl(0.04, 2.0, (math.cos(a) * 3.3, math.sin(a) * 3.3, 3.1), BARK2, seg=4)
            m.poly([(math.cos(a) * 3.3, math.sin(a) * 3.3, 4.1), (math.cos(a) * 3.3, math.sin(a) * 3.3, 3.5), (math.cos(a) * 4.1, math.sin(a) * 4.1, 3.75)], c, mat='env_ds')

    @model('bld_store_glimmerfae')
    def _(m):
        # Wickhaven: a lantern pavilion on a driftwood deck, shell awnings, lamps on every post
        m.cyl(4.2, 0.36, (0, 0, 0.18), WOOD, seg=14, jit=0.07, grad=(0.75, 1.02))
        for k in range(14):
            a = tau * k / 14
            m.cyl(0.13, 0.7, (math.cos(a) * 4.0, math.sin(a) * 4.0, 0.2), BARK, seg=5, grad=(0.6, 1.0))
        m.cyl(2.75, 0.5, (0, 0, 0.6), STONE_L, seg=14, jit=0.04)
        m.cyl(2.5, 3.1, (0, 0, 2.3), PEARL, r2=2.35, seg=14, grad=(0.82, 1.05), jit=0.02)
        m.cyl(2.56, 0.34, (0, 0, 1.2), TEAL, seg=14, caps=False, jit=0.03)
        m.cyl(2.5, 0.3, (0, 0, 3.75), TEAL, r2=2.75, seg=14, jit=0.03)
        dome(m, 2.85, 3.9, TEAL, TEAL2, sq=0.78)
        for k in range(7):
            a = tau * k / 7 + 0.2
            m.box((0.1, 0.06, 2.6), (math.cos(a) * 1.75, math.sin(a) * 1.75, 5.1), GOLD, rot=(math.degrees(math.sin(a)) * 0.92, -math.degrees(math.cos(a)) * 0.92, 0), jit=0)
        # door (right of centre) and the counter window (left)
        m.box((1.5, 0.5, 2.4), (1.25, -2.3, 1.75), PEARL, jit=0.02)
        door(m, 1.25, -2.56, 0.5, w=1.05, h=1.95, color='#3f6f8a', frame='#d8d2c0', arch=True, step=True)
        m.box((2.4, 0.5, 1.5), (-1.25, -2.2, 2.1), PEARL, jit=0.02)
        m.box((2.0, 0.08, 1.15), (-1.25, -2.46, 2.1), '#6af0ff', mat='glow_cyan', jit=0)
        for x in (-1.9, -1.25, -0.6):
            m.box((0.06, 0.06, 1.15), (x + 0.32, -2.5, 2.1), '#d8d2c0', jit=0)
        m.box((2.6, 0.6, 0.16), (-1.25, -2.7, 1.42), '#d8d2c0', jit=0.03)
        for i, c in enumerate(('#6af0ff', '#f0b8c0', '#6af0ff', '#ffe27a', '#f0b8c0')):
            m.cyl(0.09, 0.3, (-2.2 + i * 0.46, -2.75, 1.66), c, mat='glow_cyan' if c == '#6af0ff' else None, seg=6, jit=0.02)
            m.blob(0.06, (-2.2 + i * 0.46, -2.75, 1.86), '#d8d2c0', sub=1, amp=0)
        scallop(m, 3.0, 1.2, -1.25, -2.45, 3.25, n=4)
        scallop(m, 1.7, 0.9, 1.25, -2.55, 3.0, n=2, colors=(TEAL2, PEARL))
        for a_deg in (60, 130, 200, 290, 345):                                  # round windows
            a = math.radians(a_deg)
            with m.at((math.cos(a) * 2.42, math.sin(a) * 2.42, 2.5), rz=a_deg + 90):
                m.cyl(0.42, 0.14, (0, 0, 0), '#d8d2c0', seg=10, rot=(90, 0, 0), jit=0)
                m.cyl(0.32, 0.18, (0, -0.02, 0), '#6af0ff', mat='glow_cyan', seg=10, rot=(90, 0, 0), jit=0)
        # lamp posts round the deck, a net of floats, stock on the deck
        for a_deg in (-128, -52, 20, 160):
            a = math.radians(a_deg)
            x, y = math.cos(a) * 3.7, math.sin(a) * 3.7
            m.cyl(0.07, 2.9, (x, y, 1.8), '#d8d2c0', r2=0.045, seg=6)
            m.cyl(0.03, 0.7, (x * 0.94, y * 0.94, 3.2), '#d8d2c0', seg=4, rot=(math.degrees(math.sin(a)) * 0.9, -math.degrees(math.cos(a)) * 0.9, 0))
            m.blob(0.22, (x * 0.86, y * 0.86, 3.0), '#6af0ff', mat='glow_cyan', sub=1, amp=0.0, scale=(1, 1, 1.25))
            m.cone(0.22, 0.2, (x * 0.86, y * 0.86, 3.32), '#5a8a9a', seg=6)
        crate(m, 3.1, -1.9, 0.36, 0.6, rz=20, color='#b8a078'); barrel(m, 3.3, -1.0, 0.36, r=0.28, h=0.7, color='#8aa0a8')
        for i in range(5):
            m.blob(0.16, (-3.3 + i * 0.12, -1.4 - i * 0.3, 0.52), m.rnd.choice((SHELL, '#ffe27a', TEAL2)), sub=1, amp=0.0)
        m.box((1.3, 0.07, 0.5), (1.25, -2.7, 3.35), '#d8d2c0', jit=0.02); m.blob(0.17, (1.25, -2.78, 3.35), GOLD, sub=1, amp=0)

    # ================================================================ houses (footprint r ~ 2.7)
    @model('bld_house_hearthfolk')
    def _(m):
        house(m, 4.6, 3.8, 2.6, wall=PLASTER, roof=THATCH, roof2=THATCH2, rows=5, stone_h=0.6, roof_h=2.3, over=0.5, frame='#6a4a2c')
        door(m, -1.0, -1.9, 0, w=0.95, h=1.9, color='#8a4a34', frame='#6a4a2c')
        window(m, 0.9, -1.9, 1.55, w=1.0, h=0.9, shutters='#7a8f4a', frame='#6a4a2c')
        window(m, 2.3, 0, 1.55, w=0.8, h=0.8, face='+x', frame='#6a4a2c'); window(m, 0, 1.9, 1.55, w=0.9, h=0.8, face='+y', frame='#6a4a2c')
        chimney(m, 1.3, 0.8, 3.3, 2.0, s=0.6, color='#a05a44', smoke_glow='glow_fire')
        m.box((1.1, 0.26, 0.22), (0.9, -2.15, 0.95), TIMBER2, jit=0.03)
        for i in range(4):
            m.blob(0.14, (0.5 + i * 0.27, -2.15, 1.13), m.rnd.choice(('#e86a8a', '#f2d04a', '#f0f0e8')), sub=1, amp=0.1)
        for i in range(5):                                                      # a woodpile
            m.cyl(0.13, 0.9, (-2.6, -0.6 + (i % 3) * 0.28 + (i // 3) * 0.14, 0.14 + (i // 3) * 0.25), BARK, seg=6, rot=(0, 90, 0), jit=0.08)
        lantern(m, -0.25, -2.1, 1.9, s=0.9)

    @model('bld_house_mosskin')
    def _(m):
        m.cyl(1.55, 2.7, (0, 0, 1.35), STALK, r2=1.2, seg=10, grad=(0.72, 1.04), jit=0.03)
        for k in range(6):
            a = tau * k / 6
            m.blob(0.6, (math.cos(a) * 1.5, math.sin(a) * 1.5, 0.15), STALK2, scale=(1.2, 1.2, 0.8), sub=1, flat=-0.15)
        m.cyl(2.7, 0.5, (0, 0, 2.75), GILL, r2=1.2, seg=14, caps=False, grad=(1.0, 0.7), jit=0.06)
        m.blob(2.95, (0, 0, 2.95), CAP_P, scale=(1, 0.95, 0.62), sub=3, amp=0.05, flat=0.0, top=CAP_P2, grad=(0.72, 1.1))
        for k in range(8):
            a, r = m.rnd.uniform(0, tau), m.rnd.uniform(0.4, 2.3)
            m.blob(m.rnd.uniform(0.2, 0.42), (math.cos(a) * r, math.sin(a) * r * 0.95, 2.95 + 1.8 * math.sqrt(max(0.0, 1 - (r / 2.95) ** 2))), '#f4ead0', scale=(1, 1, 0.3), sub=1, amp=0.05)
        door(m, 0, -1.5, 0, w=0.9, h=1.7, color='#6b4a30', frame='#8a6a48', arch=True)
        for a_deg, z in ((-40, 1.9), (50, 1.7), (160, 1.8)):
            a = math.radians(a_deg - 90)
            with m.at((math.cos(a) * 1.4, math.sin(a) * 1.4, z), rz=a_deg):
                m.cyl(0.3, 0.14, (0, 0, 0), '#8a6a48', seg=8, rot=(90, 0, 0), jit=0)
                m.cyl(0.21, 0.18, (0, -0.02, 0), '#8dff7a', mat='glow_green', seg=8, rot=(90, 0, 0), jit=0)
        mush(m, 2.0, -1.2, 0, 1.0, CAP_R, CAP_R2); mush(m, -2.1, -0.9, 0, 0.7, '#d09a3a', '#f0c860')
        for k in range(5):
            a = tau * k / 5 + 0.4
            m.blob(0.14, (math.cos(a) * 2.4, math.sin(a) * 2.2, 2.62), '#8dff7a', mat='glow_green', sub=1, amp=0.0)

    @model('bld_house_brassborn')
    def _(m):
        m.jit = 0.05
        brick_box(m, 4.4, 3.6, 2.8, base_h=0.5)
        copper_roof(m, 4.4, 3.6, 2.9, rise=1.2, n=5, over=0.22, color=VERDI)
        m.box((4.6, 3.8, 0.14), (0, 0, 2.86), BRASS2, jit=0.02)
        door(m, -0.9, -1.8, 0, w=0.95, h=1.9, color='#4a4e58', frame=BRASS2)
        window(m, 1.0, -1.8, 1.6, w=1.0, h=0.9, frame=IRON2)
        window(m, 2.2, 0, 1.6, w=0.8, h=0.8, face='+x', frame=IRON2)
        m.cyl(0.3, 2.6, (1.4, 0.9, 4.3), '#7a5040', r2=0.24, seg=8, grad=(0.75, 1.02))
        m.cyl(0.34, 0.1, (1.4, 0.9, 4.4), IRON2, seg=8); m.cyl(0.22, 0.1, (1.4, 0.9, 5.62), '#ff8a2a', mat='glow_fire', seg=8, jit=0)
        gear(m, 0.7, 0.2, (-2.3, 0.2, 1.7), teeth=8, rot=(90, 0, 90))
        m.cyl(0.12, 2.6, (2.35, -1.2, 1.3), COPPER2, seg=6, grad=(0.75, 1.05)); m.cyl(0.18, 0.1, (2.35, -1.2, 0.9), IRON2, seg=6)
        barrel(m, -2.6, -1.3, 0, color=COPPER2, lid=BRASS)
        m.cyl(0.06, 1.7, (0.05, -2.2, 0.85), IRON, seg=6); m.blob(0.16, (0.05, -2.2, 1.8), '#ffd58a', mat='glow_warm', sub=1, amp=0)

    @model('bld_house_tuskling')
    def _(m):
        yurt(m, 2.15, 1.7, 1.8, wall=HIDE2, roof='#c8a070', band='#4f8a8a', seg=12)
        m.box((1.2, 0.3, 1.8), (0, -2.08, 1.0), '#5a3a26', jit=0.03)
        m.poly([(-0.5, -2.26, 1.9), (0.5, -2.26, 1.9), (0.45, -2.28, 0.8), (-0.3, -2.28, 0.4)][::-1], '#a8643a', mat='env_ds')
        tusk(m, -0.75, -2.35, 0, h=2.3, lean=14, r=0.18); tusk(m, 0.75, -2.35, 0, h=2.3, lean=14, face=180, r=0.18)
        with m.at((2.3, -1.7, 0)):                                              # a drying rack
            for sx in (-1, 1):
                m.cyl(0.05, 1.5, (sx * 0.7, 0, 0.75), BARK2, seg=5)
            m.cyl(0.04, 1.6, (0, 0, 1.4), BARK2, seg=5, rot=(0, 90, 0))
            for x, c in ((-0.4, '#a8643a'), (0, '#8a3a2a'), (0.4, '#d8bc8c')):
                m.poly([(x - 0.15, 0, 1.4), (x + 0.15, 0, 1.4), (x + 0.11, 0, 0.8), (x - 0.11, 0, 0.86)], c, mat='env_ds')
        for k in range(6):
            a = tau * k / 6
            m.blob(0.17, (-2.3 + math.cos(a) * 0.5, -1.9 + math.sin(a) * 0.5, 0.07), ROCK_D, sub=1, flat=-0.07)
        m.cone(0.24, 0.5, (-2.3, -1.9, 0.3), '#ff8a2a', mat='glow_fire', seg=6)

    @model('bld_house_glimmerfae')
    def _(m):
        m.cyl(2.2, 0.3, (0, 0, 0.5), WOOD, seg=12, jit=0.07)
        for k in range(8):
            a = tau * k / 8 + 0.3
            m.cyl(0.11, 0.9, (math.cos(a) * 1.9, math.sin(a) * 1.9, 0.25), BARK, seg=5, grad=(0.6, 1.0))
        m.cyl(1.5, 2.2, (0, 0, 1.75), PEARL, r2=1.4, seg=12, grad=(0.82, 1.05), jit=0.02)
        m.cyl(1.54, 0.26, (0, 0, 1.1), '#c8483a', seg=12, caps=False, jit=0.03)
        m.cyl(1.5, 0.22, (0, 0, 2.9), '#c8483a', r2=1.7, seg=12, jit=0.03)
        dome(m, 1.75, 3.0, '#3f6f9a', '#7ab0e0', sq=0.85)
        door(m, 0, -1.5, 0.65, w=0.75, h=1.55, color='#3f6f8a', frame='#d8d2c0', arch=True, step=False)
        for a_deg in (55, 140, 230, 310):
            a = math.radians(a_deg)
            with m.at((math.cos(a) * 1.44, math.sin(a) * 1.44, 2.0), rz=a_deg + 90):
                m.cyl(0.3, 0.12, (0, 0, 0), '#d8d2c0', seg=8, rot=(90, 0, 0), jit=0)
                m.cyl(0.22, 0.16, (0, -0.02, 0), '#6af0ff', mat='glow_cyan', seg=8, rot=(90, 0, 0), jit=0)
        planks(m, 1.0, 1.6, 0.62, loc=(0, -2.6, 0), color=WOOD, along='x', pw=0.3)
        for sx in (-1, 1):
            m.cyl(0.07, 1.9, (sx * 0.55, -3.2, 0.95), '#d8d2c0', seg=5)
            m.blob(0.16, (sx * 0.55, -3.2, 2.0), '#6af0ff', mat='glow_cyan', sub=1, amp=0.0)

    # ================================================================ market stalls and lamps, one set per race
    @prop('stall_moss')
    def _(m):
        m.cyl(0.24, 2.6, (0, 0, 0.75), '#a88a5c', seg=7, rot=(0, 90, 0), jit=0.06)                        # log counter on two stumps
        for sx in (-1, 1):
            m.cyl(0.3, 0.55, (sx * 0.9, 0, 0.27), BARK, r2=0.24, seg=7, jit=0.06)
        m.cyl(0.26, 2.9, (0, 0.75, 1.45), STALK, r2=0.18, seg=7, grad=(0.75, 1.05))
        m.cyl(1.75, 0.3, (0, 0.4, 2.85), GILL, r2=0.4, seg=12, caps=False, grad=(1.0, 0.7))
        m.blob(1.95, (0, 0.4, 2.95), CAP_R, scale=(1, 0.85, 0.42), sub=2, amp=0.06, flat=0.0, top=CAP_R2)
        for k in range(6):
            a = tau * k / 6 + 0.4
            m.blob(0.2, (math.cos(a) * 1.0, 0.4 + math.sin(a) * 0.8, 2.95 + 0.6), '#f4ead0', scale=(1, 1, 0.3), sub=1, amp=0.03)
        for i, c in enumerate((CAP_P, '#d09a3a', CAP_T, CAP_R)):
            m.box((0.5, 0.44, 0.16), (-0.95 + i * 0.63, 0, 1.06), '#8a6a48', jit=0.05)
            for k in range(3):
                m.cyl(0.03, 0.14, (-1.05 + i * 0.63 + k * 0.1, (k % 2) * 0.1 - 0.05, 1.2), STALK, seg=4, jit=0)
                m.blob(0.09, (-1.05 + i * 0.63 + k * 0.1, (k % 2) * 0.1 - 0.05, 1.3), c, scale=(1, 1, 0.6), sub=1, amp=0.05)
        for sx in (-1, 1):
            m.cyl(0.015, 0.6, (sx * 1.2, -0.2, 2.5), '#5a4a30', seg=3, jit=0)
            m.blob(0.15, (sx * 1.2, -0.2, 2.15), '#8dff7a', mat='glow_green', sub=1, amp=0.0)

    @prop('stall_brass')
    def _(m):
        for sx in (-1, 1):
            for sy in (-1, 1):
                m.box((0.09, 0.09, 2.3), (sx * 1.2, sy * 0.65, 1.15), IRON2, jit=0.02)
        m.box((2.6, 1.45, 0.1), (0, 0, 0.95), IRON2, jit=0.03)
        m.box((2.5, 0.07, 0.62), (0, -0.7, 0.62), COPPER2, jit=0.05)
        rivets(m, -1.1, -0.75, 0.4, 0.85, n=3); rivets(m, 1.1, -0.75, 0.4, 0.85, n=3)
        for k in range(4):                                                      # a little barrel roof of copper
            a0, a1 = math.pi * k / 4, math.pi * (k + 1) / 4
            m.poly([(-1.45, -math.cos(a0) * 0.95, 2.3 + math.sin(a0) * 0.5), (1.45, -math.cos(a0) * 0.95, 2.3 + math.sin(a0) * 0.5),
                    (1.45, -math.cos(a1) * 0.95, 2.3 + math.sin(a1) * 0.5), (-1.45, -math.cos(a1) * 0.95, 2.3 + math.sin(a1) * 0.5)], COPPER if k % 2 else VERDI, mat='env_ds', jit=0.04)
        for i, (c, r) in enumerate(((BRASS, 0.2), (COPPER, 0.14), (BRASS2, 0.24), (BRASS, 0.16))):
            m.cyl(r, 0.08, (-0.9 + i * 0.6, -0.1, 1.04), c, seg=10, jit=0.03); m.cyl(r * 0.3, 0.14, (-0.9 + i * 0.6, -0.1, 1.06), IRON, seg=6, jit=0)
        m.cyl(0.09, 0.9, (1.32, 0.6, 2.9), COPPER2, seg=6); m.cyl(0.13, 0.08, (1.32, 0.6, 3.36), '#ff8a2a', mat='glow_fire', seg=6, jit=0)
        m.blob(0.15, (-1.0, -0.8, 1.9), '#ffd58a', mat='glow_warm', sub=1, amp=0.0); m.box((0.03, 0.03, 0.4), (-1.0, -0.8, 2.15), IRON, jit=0)

    @prop('stall_tusk')
    def _(m):
        tusk(m, -1.2, 0.5, 0, h=2.9, lean=11, r=0.2, face=0); tusk(m, 1.2, 0.5, 0, h=2.9, lean=11, r=0.2, face=180)
        m.cyl(0.05, 2.5, (0, 0.5, 2.4), BARK2, seg=5, rot=(0, 90, 0))
        m.poly([(-1.25, 0.5, 2.45), (1.25, 0.5, 2.45), (1.5, -0.95, 1.75), (-1.5, -0.95, 1.75)], HIDE, mat='env_ds', jit=0.05, grad=(0.85, 1.05))
        m.poly([(-0.6, 0.2, 2.33), (0.3, 0.2, 2.33), (0.4, -0.5, 1.99), (-0.7, -0.5, 1.99)], '#b8503a', mat='env_ds', jit=0.03)
        for sx in (-1, 1):
            m.cyl(0.05, 1.8, (sx * 1.5, -0.95, 0.9), BARK2, seg=5)
        m.box((2.4, 0.9, 0.1), (0, -0.2, 0.6), WOOD_D, jit=0.05)
        for sx in (-1, 1):
            m.box((0.1, 0.8, 0.6), (sx * 1.05, -0.2, 0.3), BARK2, jit=0.04)
        for i, c in enumerate(('#b8503a', '#e2b53a', '#4f8a8a', '#d8bc8c')):
            m.cyl(0.16, 0.28, (-0.85 + i * 0.57, -0.3, 0.8), c, r2=0.1, seg=8, jit=0.04)
        for i, c in enumerate(('#8a3a2a', '#a8643a', '#8a3a2a')):
            m.poly([(-0.6 + i * 0.6 - 0.13, 0.45, 2.3), (-0.6 + i * 0.6 + 0.13, 0.45, 2.3), (-0.6 + i * 0.6 + 0.1, 0.45, 1.7), (-0.6 + i * 0.6 - 0.1, 0.45, 1.76)], c, mat='env_ds')
        m.cyl(0.26, 0.2, (1.35, -1.2, 0.3), IRON2, r2=0.16, seg=6); m.cone(0.17, 0.36, (1.35, -1.2, 0.58), '#ff8a2a', mat='glow_fire', seg=5)

    @prop('stall_fae')
    def _(m):
        for sx in (-1, 1):
            for sy in (-1, 1):
                m.cyl(0.06, 2.3, (sx * 1.2, sy * 0.65, 1.15), '#d8d2c0', r2=0.045, seg=5, rot=(0, sx * 2, 0))
        planks(m, 2.6, 1.4, 0.98, color='#c8b898', along='x', pw=0.28)
        m.box((2.5, 0.06, 0.55), (0, -0.68, 0.64), TEAL, jit=0.05)
        scallop(m, 3.0, 1.15, 0, 0.1, 2.5, n=4, drop=0.4)
        scallop(m, 3.0, 0.9, 0, 0.1, 2.5, n=4, drop=0.35, face='+y', colors=(TEAL2, PEARL))
        for i, c in enumerate(('#6af0ff', SHELL, '#ffe27a', '#6af0ff', SHELL)):
            m.cyl(0.08, 0.26, (-1.0 + i * 0.5, -0.1, 1.12), c, mat='glow_cyan' if c == '#6af0ff' else None, seg=6, jit=0.02)
        for i in range(4):
            m.blob(0.12, (-0.8 + i * 0.5, 0.35, 1.06), m.rnd.choice((SHELL, SHELL2, TEAL2)), scale=(1, 1, 0.6), sub=1, amp=0.05)
        m.box((0.02, 0.02, 0.45), (1.15, -0.85, 2.0), '#d8d2c0', jit=0)
        m.blob(0.17, (1.15, -0.85, 1.7), '#6af0ff', mat='glow_cyan', sub=1, amp=0.0, scale=(1, 1, 1.25))

    @prop('lamp_post_moss')
    def _(m):
        m.cyl(0.11, 2.5, (0, 0, 1.25), STALK, r2=0.07, seg=6, rot=(0, 5, 0), grad=(0.7, 1.05))
        m.cyl(0.44, 0.12, (0.22, 0, 2.46), '#8dff7a', r2=0.12, seg=8, caps=False, mat='glow_green')
        m.blob(0.52, (0.22, 0, 2.52), CAP_T, scale=(1, 1, 0.6), sub=1, flat=0.0, amp=0.04, top=CAP_T2)
        for k in range(3):
            a = tau * k / 3
            m.blob(0.07, (0.22 + math.cos(a) * 0.26, math.sin(a) * 0.26, 2.74), '#8dff7a', mat='glow_green', sub=1, amp=0.0)
        m.blob(0.16, (-0.16, 0.1, 0.5), '#8dff7a', mat='glow_green', scale=(1, 1, 0.55), sub=1, flat=0.0, amp=0.0)
        m.cyl(0.03, 0.4, (-0.16, 0.1, 0.3), STALK, seg=4)

    @prop('lamp_post_brass')
    def _(m):
        m.cyl(0.2, 0.34, (0, 0, 0.17), IRON2, seg=8)
        m.cyl(0.08, 2.8, (0, 0, 1.6), COPPER2, seg=6, grad=(0.72, 1.05))
        for z in (0.9, 1.9):
            m.cyl(0.12, 0.1, (0, 0, z), BRASS, seg=6, jit=0)
        m.cyl(0.08, 0.6, (0.26, 0, 2.98), COPPER2, seg=6, rot=(0, 90, 0))
        m.cyl(0.16, 0.1, (0.55, 0, 2.86), BRASS, seg=8, jit=0)
        m.blob(0.22, (0.55, 0, 2.62), '#ffd58a', mat='glow_warm', sub=1, amp=0.0, scale=(1, 1, 1.15))
        m.cyl(0.17, 0.05, (0, -0.1, 1.4), '#b8503a', seg=8, rot=(90, 0, 0), jit=0)

    @prop('lamp_post_tusk')
    def _(m):
        m.cyl(0.09, 2.3, (0, 0, 1.15), BARK2, r2=0.07, seg=5, rot=(0, 3, 0), jit=0.04)
        tusk(m, 0.0, 0.0, 2.0, h=0.8, lean=24, r=0.08, face=0); tusk(m, 0.0, 0.0, 2.0, h=0.8, lean=24, r=0.08, face=180)
        m.cyl(0.26, 0.2, (0.06, 0, 2.38), IRON2, r2=0.15, seg=6)
        m.cone(0.2, 0.46, (0.06, 0, 2.7), '#ff8a2a', mat='glow_fire', seg=6)
        m.cone(0.1, 0.3, (0.08, 0, 2.74), '#ffd58a', mat='glow_warm', seg=5)
        m.poly([(0, 0.02, 1.9), (0, 0.02, 1.3), (-0.4, 0.02, 1.55)], '#b8503a', mat='env_ds')

    # ================================================================ Tinker Terraces: the works
    @prop('terrace_wall')
    def _(m):
        m.box((2.0, 0.55, 0.75), (0, 0, 0.37), STONE2, jit=0.03, grad=(0.7, 1.0))
        for f in ('-y', '+y'):
            brick_face(m, 2.0, 0.75, -0.275, face=f, course=0.375, brick=0.66, colors=(STONE, STONE2, STONE_L), depth=0.06, chip=0.05)
        for x in (-0.75, -0.25, 0.25, 0.75):
            m.box((0.48, 0.68, 0.12), (x, 0, 0.81), m.rnd.choice((STONE_L, STONE, '#b4ad9e')), jit=0.05)
        for x in (-1.0, 0, 1.0):
            m.box((0.07, 0.72, 0.16), (x, 0, 0.8), BRASS2, jit=0)

    @prop('pipe_run')
    def _(m):
        m.cyl(0.2, 3.0, (0, 0, 0.55), COPPER, seg=8, rot=(0, 90, 0), grad=(0.8, 1.06))
        for x in (-1.5, 1.5):
            m.cyl(0.2, 0.7, (x, 0, 0.25), COPPER, seg=8, grad=(0.7, 1.0))
            m.blob(0.26, (x, 0, 0.55), COPPER2, sub=1, amp=0.0)
            m.cyl(0.3, 0.1, (x, 0, 0.08), IRON2, seg=8)
        for x in (-0.6, 0.6):
            m.cyl(0.26, 0.1, (x, 0, 0.55), BRASS, seg=8, rot=(0, 90, 0), jit=0)
            m.box((0.16, 0.5, 0.36), (x * 1.5, 0, 0.18), IRON2, jit=0.03)
        m.cyl(0.05, 0.3, (0, 0, 0.85), IRON, seg=5); m.cyl(0.2, 0.05, (0, 0, 1.0), '#b8503a', seg=8, jit=0)

    @prop('boiler')
    def _(m):
        for sx in (-1, 1):
            for sy in (-1, 1):
                m.box((0.16, 0.16, 0.5), (sx * 0.55, sy * 0.55, 0.25), IRON2, jit=0.03)
        m.cyl(0.9, 2.0, (0, 0, 1.45), COPPER, seg=12, grad=(0.75, 1.08), jit=0.04)
        m.blob(0.9, (0, 0, 2.45), COPPER, scale=(1, 1, 0.45), sub=2, amp=0.0, flat=0.0, grad=(1.0, 1.12))
        for z in (0.75, 1.45, 2.15):
            m.cyl(0.93, 0.1, (0, 0, z), BRASS2, seg=12, caps=False, jit=0)
        m.box((0.6, 0.12, 0.5), (0, -0.88, 0.95), IRON2, jit=0); m.box((0.44, 0.06, 0.34), (0, -0.93, 0.95), '#ff8a2a', mat='glow_fire', jit=0)
        m.cyl(0.16, 0.05, (0, -0.92, 1.8), '#f0f0e0', seg=10, rot=(90, 0, 0), jit=0); m.cyl(0.19, 0.04, (0, -0.9, 1.8), BRASS, seg=10, rot=(90, 0, 0), jit=0)
        m.cyl(0.16, 1.2, (0.35, 0.3, 3.3), IRON2, r2=0.13, seg=6); m.cyl(0.22, 0.1, (0.35, 0.3, 3.9), IRON, seg=6)
        m.cyl(0.1, 1.2, (0.95, 0, 1.3), BRASS2, seg=6); m.cyl(0.1, 0.5, (1.0, 0, 0.7), BRASS2, seg=6, rot=(0, 30, 0))

    @prop('cog_pile')
    def _(m):
        gear(m, 0.75, 0.16, (0, 0, 0.08), teeth=9, rot=(0, 0, 0), color=BRASS2)
        gear(m, 0.5, 0.14, (0.5, 0.3, 0.24), teeth=7, rot=(8, 0, 20), color=COPPER)
        gear(m, 0.42, 0.14, (-0.4, 0.35, 0.3), teeth=6, rot=(60, 0, 40), color=BRASS)
        gear(m, 0.3, 0.12, (0.1, -0.5, 0.2), teeth=6, rot=(0, -12, 0), color='#8a8a90', hub=IRON)
        m.box((0.5, 0.1, 0.1), (-0.6, -0.4, 0.05), IRON2, rot=(0, 0, 35), jit=0)

    @prop('chimney_stack')
    def _(m):
        m.box((1.3, 1.3, 0.6), (0, 0, 0.3), STONE2, jit=0.04)
        m.cyl(0.52, 5.2, (0, 0, 3.2), BRICK[0], r2=0.36, seg=8, grad=(0.7, 1.02), jit=0.08)
        for z in (1.4, 2.6, 3.8, 5.0):
            m.cyl(0.54 - (z - 0.6) * 0.03, 0.12, (0, 0, z), IRON2, seg=8, caps=False, jit=0)
        m.cyl(0.42, 0.24, (0, 0, 5.85), STONE_D, seg=8)
        m.cyl(0.3, 0.08, (0, 0, 5.99), '#ff8a2a', mat='glow_fire', seg=8, jit=0)
        m.box((0.4, 0.1, 0.5), (0, -0.66, 0.5), IRON, jit=0); m.box((0.28, 0.06, 0.34), (0, -0.7, 0.5), '#ff8a2a', mat='glow_fire', jit=0)

    @prop('workbench')
    def _(m):
        planks(m, 1.9, 0.8, 0.92, color=WOOD2, along='x', pw=0.2, th=0.1)
        for sx in (-1, 1):
            for sy in (-1, 1):
                m.box((0.1, 0.1, 0.84), (sx * 0.85, sy * 0.3, 0.42), IRON2, jit=0.03)
        m.box((1.7, 0.6, 0.06), (0, 0, 0.3), WOOD_D, jit=0.05)
        m.box((0.26, 0.2, 0.2), (-0.6, -0.2, 1.02), IRON2, jit=0); m.box((0.1, 0.34, 0.06), (-0.6, -0.36, 1.08), IRON, jit=0)   # vise
        gear(m, 0.2, 0.07, (0.3, 0.1, 0.96), teeth=6, rot=(0, 0, 0), color=BRASS)
        m.box((0.5, 0.06, 0.06), (0.5, -0.2, 0.96), IRON, rot=(0, 0, 25), jit=0); m.box((0.14, 0.14, 0.1), (0.72, -0.1, 0.98), IRON2, rot=(0, 0, 25), jit=0)
        crate(m, 0.2, 0.05, 0.33, 0.45, rz=12, color='#7a6a5a')

    # ================================================================ the Cold Chain: old stock under ice
    def snowcap(m, x, y, z, r, sq=0.4):
        m.blob(r, (x, y, z), SNOW, scale=(1, 1, sq), sub=1, amp=0.12, flat=0.0, grad=(0.86, 1.05))

    @prop('frozen_crate')
    def _(m):
        crate(m, 0, 0, 0.05, 0.9, rz=14)
        crate(m, 0.75, 0.3, 0.02, 0.6, rz=-20, color='#9a7a50')
        m.box((1.5, 1.3, 1.0), (0.25, 0.1, 0.5), ICE, rot=(0, 0, 8), taper=0.8, jit=0.05, grad=(0.82, 1.1), top='#e8f8ff')
        m.cone(0.3, 0.9, (-0.5, -0.4, 0.45), '#9ad0ec', seg=5, rot=(0, -14, 0), top='#e8f8ff')
        m.cone(0.22, 0.7, (1.0, -0.3, 0.35), '#9ad0ec', seg=5, rot=(0, 16, 0), top='#e8f8ff')
        snowcap(m, 0.25, 0.1, 0.98, 0.7)

    @prop('freezer_chest')
    def _(m):
        m.box((2.0, 1.0, 0.85), (0, 0, 0.43), '#d8dee6', jit=0.03, grad=(0.75, 1.02))
        m.box((2.06, 1.06, 0.12), (0, 0, 0.12), '#8a94a0', jit=0.02)
        for x in (-0.6, 0.6):
            m.box((0.06, 1.02, 0.6), (x, 0, 0.5), '#aab4c0', jit=0)
        with m.at((0, 0.5, 0.86), rot=(-38, 0, 0)):                             # the lid, frozen ajar
            m.box((2.0, 1.0, 0.12), (0, -0.5, 0.06), '#e4eaf0', jit=0.03)
            m.box((0.5, 0.08, 0.06), (0, -1.02, 0.06), '#8a94a0', jit=0)
        m.box((1.8, 0.8, 0.06), (0, 0, 0.84), '#bfe6f8', jit=0.02)
        m.box((1.5, 0.1, 0.05), (0, 0.3, 0.88), '#a8e4ff', mat='glow_ice', jit=0)
        for k in range(6):
            h = m.rnd.uniform(0.2, 0.5)
            m.cone(0.07, h, (-0.85 + k * 0.34, -0.52, 0.8 - h / 2), '#c8ecff', seg=4, rot=(180, 0, 0), mat='glow_ice')
        snowcap(m, -0.5, 0.75, 1.2, 0.5, 0.35); snowcap(m, 1.1, -0.2, 0.0, 0.55, 0.5)
        m.box((0.5, 0.05, 0.3), (0.55, -0.52, 0.5), '#3d5f9a', jit=0)

    @prop('snow_cairn')
    def _(m):
        z = 0.0
        for i, r in enumerate((0.7, 0.55, 0.45, 0.33, 0.22)):
            m.blob(r, (m.rnd.uniform(-0.08, 0.08), m.rnd.uniform(-0.08, 0.08), z + r * 0.55), m.rnd.choice((ROCK, ROCK_D, ROCK2)), scale=(1, 1, 0.62), sub=1, amp=0.14, flat=-r * 0.5)
            z += r * 0.92
            if i % 2 == 0:
                snowcap(m, 0.05, 0, z - 0.05, r * 0.7, 0.3)
        m.cyl(0.035, 1.5, (0.2, 0.1, z + 0.5), WOOD_D, seg=4, rot=(0, 6, 0))
        m.poly([(0.27, 0.1, z + 1.2), (0.25, 0.1, z + 0.75), (0.85, 0.1, z + 0.9)], '#3d5f9a', mat='env_ds')
        snowcap(m, 0, 0, 0.0, 1.1, 0.22)

    @prop('frost_banner')
    def _(m):
        m.cyl(0.3, 0.3, (0, 0, 0.15), ROCK_D, seg=7); snowcap(m, 0, 0, 0.2, 0.45, 0.4)
        m.cyl(0.07, 4.2, (0, 0, 2.1), WOOD_D, r2=0.05, seg=5)
        m.box((1.3, 0.07, 0.07), (0.45, 0, 3.9), WOOD_D, jit=0)
        m.poly([(-0.1, -0.03, 3.85), (-0.1, -0.03, 1.9), (0.5, -0.03, 1.5), (1.05, -0.03, 1.9), (1.05, -0.03, 3.85)][::-1], '#3d5f9a', mat='env_ds', grad=(0.8, 1.05), jit=0.03)
        m.box((0.5, 0.03, 0.5), (0.48, -0.06, 2.9), '#e8f6ff', rot=(0, 45, 0), jit=0)
        m.box((0.16, 0.04, 0.16), (0.48, -0.08, 2.9), '#a8e4ff', mat='glow_ice', rot=(0, 45, 0), jit=0)
        for k in range(5):
            h = m.rnd.uniform(0.15, 0.4)
            m.cone(0.045, h, (0.0 + k * 0.24, 0, 3.86 - h / 2), '#c8ecff', seg=4, rot=(180, 0, 0), mat='glow_ice')
        m.cone(0.12, 0.3, (0, 0, 4.35), '#c8ecff', seg=5, mat='glow_ice')

    @prop('ice_arch')
    def _(m):
        for sx in (-1, 1):
            m.cone(0.9, 3.4, (sx * 1.5, 0, 1.5), ICE, seg=6, rot=(0, -sx * 20, 0), top='#e8f8ff', grad=(0.72, 1.1), jit=0.07)
            m.cone(0.5, 1.6, (sx * 2.1, 0.4, 0.7), '#8ac4e4', seg=5, rot=(10, sx * 12, 0), top='#e8f8ff', jit=0.07)
        m.box((2.6, 0.7, 0.5), (0, 0, 3.0), '#8ac4e4', taper=0.7, jit=0.06, top='#e8f8ff')
        for k in range(6):
            h = m.rnd.uniform(0.3, 0.8)
            m.cone(0.09, h, (-0.9 + k * 0.36, 0, 2.76 - h / 2), '#c8ecff', seg=4, rot=(180, 0, 0), mat='glow_ice')
        snowcap(m, 0, 0, 3.2, 1.3, 0.25); snowcap(m, -1.7, 0, 0.0, 0.8, 0.3); snowcap(m, 1.7, 0, 0.0, 0.8, 0.3)

    @prop('snowman')
    def _(m):
        m.blob(0.55, (0, 0, 0.45), SNOW, sub=2, amp=0.05, flat=-0.4, grad=(0.82, 1.04))
        m.blob(0.4, (0, 0, 1.1), SNOW, sub=2, amp=0.05, grad=(0.86, 1.04))
        m.blob(0.28, (0, 0, 1.62), SNOW, sub=2, amp=0.04, grad=(0.9, 1.05))
        m.cone(0.06, 0.3, (0, -0.36, 1.62), '#e07a2a', seg=5, rot=(90, 0, 0))
        for sx in (-1, 1):
            m.box((0.05, 0.05, 0.05), (sx * 0.1, -0.25, 1.72), '#1c1c20', jit=0)
            m.cyl(0.025, 0.7, (sx * 0.6, 0, 1.2), BARK2, seg=4, rot=(0, sx * 65, 0))
        m.cyl(0.3, 0.06, (0, 0, 1.86), '#3d5f9a', seg=8); m.cyl(0.19, 0.3, (0, 0, 2.02), '#3d5f9a', seg=8)
        m.cyl(0.3, 0.1, (0, 0, 1.36), '#b83a32', seg=8, caps=False, jit=0.04)
