"""Rocks, a stump, the snow kicker and the slalom gate post."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

SNOW = (0.80, 0.85, 0.93)


def snow_layer(o, lo=0.35, hi=0.75, puff=0.07, min_z=None):
    """Settle snow on everything that faces up: smooth it, swell it, and record where it lies."""
    n = vnormals(o); co = vcoords(o)
    w = smoothstep(lo, hi, n[:, 2])
    if min_z is not None:
        w *= smoothstep(min_z, min_z + 0.15, co[:, 2])
    relax(o, w, iterations=8)
    o.data.update()
    co = vcoords(o); n = vnormals(o)
    set_vcoords(o, co + n * (puff * w)[:, None])
    set_attr(o, 'snow', w)
    return w


def rock_material():
    m, nt, bsdf = new_mat('rock_src')
    v = coords(nt, 'Object')
    n1f, n1c = noise(nt, v, 1.7, 8, 0.6)
    n2f, _ = noise(nt, v, 9.0, 5, 0.6)
    # Cracks follow a warped lattice so they do not read as tidy cells.
    sc = node(nt, 'ShaderNodeVectorMath', operation='SCALE'); nt.links.new(n1c, sc.inputs[0]); sc.inputs['Scale'].default_value = 0.6
    vm = node(nt, 'ShaderNodeVectorMath', operation='ADD'); nt.links.new(v, vm.inputs[0]); nt.links.new(sc.outputs[0], vm.inputs[1])
    crack = voronoi(nt, vm.outputs[0], 2.2, 'DISTANCE_TO_EDGE')
    base = ramp(nt, n1f, [(0.28, (0.085, 0.088, 0.095)), (0.52, (0.19, 0.19, 0.185)), (0.75, (0.33, 0.315, 0.29))])
    base = cmix(nt, fmath(nt, 'MULTIPLY', ramp(nt, n2f, [(0.4, 0), (0.75, 1)]), 0.35), base, (0.42, 0.4, 0.37))
    base = cmix(nt, ramp(nt, crack, [(0.0, 0.5), (0.035, 0)]), base, (0.04, 0.04, 0.045))
    lich = fmath(nt, 'MULTIPLY', ramp(nt, noise(nt, v, 5.5, 3)[0], [(0.6, 0), (0.68, 1)]), 0.55)
    base = cmix(nt, lich, base, (0.22, 0.23, 0.08))
    sf, _ = attr(nt, 'snow')
    wob = fmath(nt, 'ADD', sf, fmath(nt, 'MULTIPLY', fmath(nt, 'SUBTRACT', n2f, 0.5), 0.5))
    mask = ramp(nt, wob, [(0.38, 0), (0.52, 1)])
    grain = noise(nt, v, 60, 2)[0]
    snow = cmix(nt, fmath(nt, 'MULTIPLY', grain, 0.12), SNOW, (0.9, 0.93, 0.98))
    nt.links.new(cmix(nt, mask, base, snow), bsdf.inputs['Base Color'])
    h = fmath(nt, 'ADD', fmath(nt, 'MULTIPLY', n1f, 0.7), fmath(nt, 'ADD', fmath(nt, 'MULTIPLY', n2f, 0.25), fmath(nt, 'MULTIPLY', ramp(nt, crack, [(0, 0), (0.05, 1)]), 0.3)))
    h = fmath(nt, 'ADD', fmath(nt, 'MULTIPLY', h, fmath(nt, 'SUBTRACT', 1.0, mask)), fmath(nt, 'MULTIPLY', grain, 0.03))
    bump(nt, bsdf, h, 0.9, 0.06)
    nt.links.new(ramp(nt, mask, [(0, 0.86), (1, 0.62)]), bsdf.inputs['Roughness'])
    return m


def rock(name, seed, scale, target):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=5, radius=1)
    o = bpy.context.object; o.name = name
    rng = np.random.default_rng(seed)
    co = vcoords(o)
    # Knock a few flat facets into the ball, the way rock breaks.
    for _ in range(9):
        d = rng.normal(size=3); d /= np.linalg.norm(d); cut = rng.uniform(0.62, 0.9)
        over = co @ d - cut
        co = np.where((over > 0)[:, None], co - np.outer(over, d) * 0.92, co)
    set_vcoords(o, co * np.array(scale))
    o.location = tuple(rng.uniform(-3, 3, 3))  # a different slice of the noise for each rock
    displace(o, 'CLOUDS', 0.22, 0.75, noise_depth=3)
    displace(o, 'VORONOI', 0.1, 0.5)
    o.location = (0, 0, 0)
    co = vcoords(o); co[:, 2] += 0.22; set_vcoords(o, co)
    snow_layer(o, 0.3, 0.72, 0.08)
    decimate(o, tris_target=target)
    shade(o)
    return o


def stump():
    """A sawn stump: furrowed bark, root flare, a flat cut that shows its rings, and a felling hinge of
    splintered wood along one side. Snow only dusts the cut and banks against the roots."""
    k = 28
    rings = [(-0.12, 0.62, 0.3), (0.0, 0.5, 0.2), (0.12, 0.42, 0.1), (0.3, 0.385, 0.05), (0.52, 0.37, 0.04), (0.6, 0.365, 0.04)]
    rng = np.random.default_rng(4)
    furrow = 1 + 0.035 * np.sin(np.arange(k) * 2.4) + rng.uniform(-0.02, 0.02, k)
    V, F = [], []
    for z, r, lobes in rings:
        for j in range(k):
            a = j / k * math.tau
            rr = r * furrow[j] * (1 + lobes * max(0.0, math.cos(5 * a + 0.7)) ** 2 + lobes * 0.4 * math.cos(3 * a + 2))
            V.append((math.cos(a) * rr, math.sin(a) * rr, z))
    for ri in range(len(rings) - 1):
        for j in range(k):
            F.append((ri * k + j, ri * k + (j + 1) % k, (ri + 1) * k + (j + 1) % k, (ri + 1) * k + j))
    # The cut: an inner ring just inside the bark, then the face. The hinge side stands a little proud.
    top = (len(rings) - 1) * k; inner = len(V)
    for j in range(k):
        a = j / k * math.tau
        hinge = max(0.0, math.cos(a - 2.2)) ** 6
        V[top + j] = (V[top + j][0], V[top + j][1], 0.6 + 0.09 * hinge * (0.6 + 0.4 * rng.random()))
        V.append((math.cos(a) * 0.33, math.sin(a) * 0.33, 0.6 + 0.07 * hinge - 0.012 * math.cos(a - 0.4)))
    for j in range(k):
        F.append((top + j, top + (j + 1) % k, inner + (j + 1) % k, inner + j))
    c = len(V); V.append((0, 0, 0.6))
    F += [(inner + j, inner + (j + 1) % k, c) for j in range(k)]
    o = mesh_obj('stump', V, F); fix_normals(o)
    co = vcoords(o)
    rad = np.hypot(co[:, 0], co[:, 1])
    face = (co[:, 2] > 0.585) & (rad < 0.345)
    set_attr(o, 'cut', face.astype(np.float32))
    # Snow: banked against the foot, and a light uneven dusting on the cut (the material breaks it up).
    set_attr(o, 'snow', np.maximum(smoothstep(0.06, -0.1, co[:, 2]), face * 0.42))
    shade(o)
    return o


def bark_material():
    m, nt, bsdf = new_mat('bark_src')
    v = coords(nt, 'Object', scale=(1, 1, 0.14))
    crack = voronoi(nt, v, 22.0, 'DISTANCE_TO_EDGE')
    nf, nc = noise(nt, v, 14, 6)
    bark = ramp(nt, crack, [(0.0, (0.03, 0.022, 0.016)), (0.12, (0.17, 0.125, 0.09)), (0.5, (0.27, 0.21, 0.16))])
    bark = cmix(nt, 0.4, bark, nc, 'MULTIPLY')
    # Sawn wood: pale, with growth rings and a few saw marks.
    vo = coords(nt, 'Object')
    sx = node(nt, 'ShaderNodeSeparateXYZ'); nt.links.new(vo, sx.inputs[0])
    wob = noise(nt, vo, 3.0, 2)[0]
    rad = fmath(nt, 'SQRT', fmath(nt, 'ADD', fmath(nt, 'POWER', fmath(nt, 'ADD', sx.outputs['X'], 0.03), 2), fmath(nt, 'POWER', fmath(nt, 'SUBTRACT', sx.outputs['Y'], 0.02), 2)))
    rings = fmath(nt, 'SINE', fmath(nt, 'MULTIPLY', fmath(nt, 'ADD', rad, fmath(nt, 'MULTIPLY', wob, 0.03)), 150))
    saw = fmath(nt, 'SINE', fmath(nt, 'MULTIPLY', fmath(nt, 'ADD', sx.outputs['X'], fmath(nt, 'MULTIPLY', sx.outputs['Y'], 0.3)), 90))
    wood = ramp(nt, rings, [(0.0, (0.36, 0.22, 0.1)), (0.75, (0.62, 0.45, 0.25))])
    wood = cmix(nt, ramp(nt, rad, [(0.0, 0.35), (0.12, 0.0)]), wood, (0.3, 0.17, 0.08))          # darker heartwood
    wood = cmix(nt, 0.12, wood, fmath(nt, 'ADD', fmath(nt, 'MULTIPLY', saw, 0.5), 0.5), 'MULTIPLY')
    cf, _ = attr(nt, 'cut')
    base = cmix(nt, ramp(nt, cf, [(0.45, 0), (0.55, 1)]), bark, wood)
    sf, _ = attr(nt, 'snow')
    drift = noise(nt, vo, 4.5, 4)[0]
    mask = ramp(nt, fmath(nt, 'ADD', sf, fmath(nt, 'MULTIPLY', fmath(nt, 'SUBTRACT', drift, 0.5), 0.9)), [(0.42, 0), (0.56, 1)])
    nt.links.new(cmix(nt, mask, base, SNOW), bsdf.inputs['Base Color'])
    h = fmath(nt, 'ADD', fmath(nt, 'MULTIPLY', fmath(nt, 'ADD', crack, fmath(nt, 'MULTIPLY', nf, 0.3)), fmath(nt, 'SUBTRACT', 1.0, cf)), fmath(nt, 'MULTIPLY', fmath(nt, 'ADD', rings, saw), fmath(nt, 'MULTIPLY', cf, 0.12)))
    bump(nt, bsdf, fmath(nt, 'ADD', fmath(nt, 'MULTIPLY', h, fmath(nt, 'SUBTRACT', 1.0, mask)), fmath(nt, 'MULTIPLY', mask, 0.5)), 1.0, 0.04)
    bsdf.inputs['Roughness'].default_value = 0.88
    return m


def kicker():
    """A packed-snow jump: 3 m wide, 4.4 m long, lip about 1.15 m up at the downhill (-Y here, -Z in game) end."""
    nx, ny = 14, 26
    V, F = [], []
    for j in range(ny + 1):
        y = 3.2 - j / ny * 6.6              # uphill foot at +3.2, back of the landing wall at -3.4
        t = np.clip((2.6 - y) / 4.8, 0, 1)  # 0 at the foot, 1 at the lip (y = -2.2)
        h = 1.18 * (t ** 1.7)
        if y < -2.2:
            h = 1.18 * smoothstep(-3.3, -2.2, y) ** 0.6
        for i in range(nx + 1):
            x = (i / nx - 0.5) * 2
            half = 1.5 + 0.75 * (1 - smoothstep(0.0, 1.0, h / 1.18) * 0.2)
            edge = smoothstep(1.0, 0.62, abs(x))          # shoulders roll off to the snow
            V.append((x * half, y, h * edge ** 0.8 - 0.06 * (1 - edge)))
    for j in range(ny):
        for i in range(nx):
            a = j * (nx + 1) + i
            F.append((a, a + 1, a + nx + 2, a + nx + 1))
    o = mesh_obj('kicker', V, F)
    displace(o, 'CLOUDS', 0.035, 0.5)
    co = vcoords(o)
    # Dye lines: one across the lip, one down each edge of the run-in.
    lip = smoothstep(0.16, 0.05, np.abs(co[:, 1] + 2.05)) * (np.abs(co[:, 0]) < 1.45)
    rails = smoothstep(0.1, 0.03, np.abs(np.abs(co[:, 0]) - 1.3)) * (co[:, 1] > -2.1) * (co[:, 1] < 2.4)
    set_attr(o, 'dye', np.clip(lip + rails, 0, 1))
    m, nt, bsdf = new_mat('kicker_src')
    v = coords(nt, 'Object')
    grain = noise(nt, v, 45, 3)[0]
    sx = node(nt, 'ShaderNodeSeparateXYZ'); nt.links.new(v, sx.inputs[0])
    cord = fmath(nt, 'SINE', fmath(nt, 'MULTIPLY', sx.outputs['X'], 70))   # corduroy from the groomer
    df, _ = attr(nt, 'dye')
    base = cmix(nt, fmath(nt, 'MULTIPLY', grain, 0.2), (0.78, 0.83, 0.92), (0.88, 0.91, 0.97))
    nt.links.new(cmix(nt, fmath(nt, 'MULTIPLY', df, 0.85), base, (0.03, 0.22, 0.75)), bsdf.inputs['Base Color'])
    bump(nt, bsdf, fmath(nt, 'ADD', fmath(nt, 'MULTIPLY', cord, 0.5), grain), 0.35, 0.02)
    bsdf.inputs['Roughness'].default_value = 0.7
    o.data.materials.append(m)
    return o


def gate_post():
    """One slalom pole with its flag, origin at the foot, flag flying toward +X. Grey-white: the game tints it."""
    parts = []
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.028, depth=1.9, location=(0, 0, 0.95)); pole = bpy.context.object; parts.append(pole)
    set_attr(pole, 'dark', np.zeros(len(pole.data.vertices)))
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.05, depth=0.16, location=(0, 0, 0.08)); hinge = bpy.context.object; parts.append(hinge)
    set_attr(hinge, 'dark', np.ones(len(hinge.data.vertices)))
    nx, nz = 10, 6
    V, F, UV = [], [], []
    for j in range(nz + 1):
        for i in range(nx + 1):
            u, w = i / nx, j / nz
            V.append((0.03 + u * 0.78, 0.05 * math.sin(u * 7.5 + w * 1.5) * u ** 0.6, 1.38 + w * 0.5 - 0.04 * u * u))
    for j in range(nz):
        for i in range(nx):
            a = j * (nx + 1) + i
            F.append((a, a + 1, a + nx + 2, a + nx + 1))
    flag = mesh_obj('flag', V, F); parts.append(flag)
    set_attr(flag, 'dark', np.zeros(len(V)))
    sol = flag.modifiers.new('sol', 'SOLIDIFY'); sol.thickness = 0.006; apply_mods(flag)
    o = join(parts, 'gate_post'); shade(o)
    m, nt, bsdf = new_mat('gate_src')
    v = coords(nt, 'Object')
    sx = node(nt, 'ShaderNodeSeparateXYZ'); nt.links.new(v, sx.inputs[0])
    weave = fmath(nt, 'MULTIPLY', fmath(nt, 'SINE', fmath(nt, 'MULTIPLY', sx.outputs['X'], 260)), fmath(nt, 'SINE', fmath(nt, 'MULTIPLY', sx.outputs['Z'], 260)))
    df, _ = attr(nt, 'dark')
    # A white band across the middle of the flag, the rest left near-white for the tint.
    band = fmath(nt, 'MULTIPLY', fmath(nt, 'LESS_THAN', fmath(nt, 'ABSOLUTE', fmath(nt, 'SUBTRACT', sx.outputs['Z'], 1.63)), 0.06), fmath(nt, 'GREATER_THAN', sx.outputs['X'], 0.06))
    col = cmix(nt, band, (0.78, 0.78, 0.78), (1, 1, 1))
    nt.links.new(cmix(nt, df, col, (0.03, 0.03, 0.035)), bsdf.inputs['Base Color'])
    bump(nt, bsdf, weave, 0.25, 0.002)
    bsdf.inputs['Roughness'].default_value = 0.62
    o.data.materials.append(m)
    return o


def main():
    reset()
    rm = rock_material(); bm = bark_material()
    r1 = rock('rock_a', 3, (1.2, 1.0, 0.72), 520)
    r2 = rock('rock_b', 8, (1.0, 1.25, 0.8), 520)
    r3 = rock('rock_lod', 3, (1.2, 1.0, 0.72), 120)
    st = stump()
    for o in (r1, r2, r3): o.data.materials.append(rm)
    st.data.materials.append(bm)
    natural = [r1, r2, r3, st]
    unwrap(natural)
    imgs = bake_set(natural, 1024, 'rocks', ao=0.55)
    set_material(natural, baked_material('rocks', imgs, roughness=0.82))
    k = kicker(); g = gate_post()
    unwrap([k], margin=0.02); unwrap([g], margin=0.02)
    ik = bake_set([k], 512, 'kicker', ao=0.5)
    ig = bake_set([g], 256, 'gate', ao=0.4)
    set_material([k], baked_material('kicker', ik, roughness=0.7))
    set_material([g], baked_material('gate', ig, roughness=0.6))
    allo = natural + [k, g]
    if '--preview' in sys.argv:
        sheet(os.path.join(TMP, 'pv_props.png'), [[r1], [r2], [st], [k], [g], [r3]], res=400, el=24)
    export_glb('props', allo, quality=85)

main()
