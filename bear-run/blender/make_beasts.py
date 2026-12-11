"""The grizzly and the yeti, built the way an animal is: skeleton first.

Each starts as a table of joints at real proportions (a brown bear standing 1.15 m at the hump; a
1.9 m great ape on two legs). Muscle masses are laid along those bones and fused into one hide, the
hide is bound to the bones, and the whole thing is scaled to the size the game wants. The game moves
the bones (see makeBeast in game.js); nothing here is animated.

Both face -Y here (+Z in the game), feet on z = 0. Their own left is +X."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

HORN, TOOTH, GUM = srgb(0xcfc3a6), srgb(0xe9e2cf), (0.11, 0.025, 0.03)


def fur_src(name, strand=85.0, clump=9.0, depth=0.022, contrast=0.55):
    """Fur for baking. 'col' is the coat colour, 'pbr' B how furry (0 on skin), and 'flow' turns the lie
    of the hair from along the body (0) to down the limbs (1)."""
    m, nt, bsdf = new_mat(name)
    _, col = attr(nt, 'col'); _, pbr = attr(nt, 'pbr'); flow, _ = attr(nt, 'flow')
    sep = node(nt, 'ShaderNodeSeparateColor'); nt.links.new(pbr, sep.inputs[0])
    vy = coords(nt, 'Object', scale=(strand, strand * 0.08, strand)); vz = coords(nt, 'Object', scale=(strand, strand, strand * 0.08))
    vc = coords(nt, 'Object')
    st = cmix(nt, flow, noise(nt, vy, 1.0, 3, 0.6)[1], noise(nt, vz, 1.0, 3, 0.6)[1])
    stf = node(nt, 'ShaderNodeSeparateColor'); nt.links.new(st, stf.inputs[0]); st = stf.outputs[0]
    cl = noise(nt, vc, clump, 4, 0.6)[0]
    k = fmath(nt, 'ADD', fmath(nt, 'MULTIPLY', fmath(nt, 'SUBTRACT', cl, 0.5), contrast), fmath(nt, 'MULTIPLY', fmath(nt, 'SUBTRACT', st, 0.5), contrast * 0.9))
    k = fmath(nt, 'ADD', 1.0, fmath(nt, 'MULTIPLY', k, sep.outputs[2]))
    sc = node(nt, 'ShaderNodeVectorMath', operation='SCALE'); nt.links.new(col, sc.inputs[0]); nt.links.new(k, sc.inputs['Scale'])
    nt.links.new(sc.outputs[0], bsdf.inputs['Base Color'])
    nt.links.new(sep.outputs[0], bsdf.inputs['Roughness'])
    h = fmath(nt, 'MULTIPLY', fmath(nt, 'ADD', fmath(nt, 'MULTIPLY', st, 0.75), fmath(nt, 'MULTIPLY', cl, 0.45)), sep.outputs[2])
    bump(nt, bsdf, h, 1.0, depth)
    return m


def mirror(fn):
    """Call fn(sx) for the right (-1) and left (+1) side and collect what it returns."""
    out = []
    for sx in (-1, 1):
        r = fn(sx); out += r if isinstance(r, list) else [r]
    return out


def scale_all(objs, s):
    for o in objs:
        o.scale = (s, s, s)
    bpy.context.view_layer.update()
    for o in objs:
        select([o]); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)


def bear(preview_dir=None):
    S = 1.75                                     # the game's bear is a storybook giant: 2 m at the hump
    # ---- skeleton (metres, a real brown bear) ----
    sh, el, wr, ft = (.19, -.55, .76), (.205, -.38, .47), (.20, -.47, .13), (.20, -.71, .03)      # shoulder joint, elbow, wrist, front toes
    hp, kn, an, ht = (.17, .60, .78), (.21, .34, .40), (.21, .56, .13), (.21, .30, .03)            # hip joint, knee, ankle (heel down: plantigrade), hind toes
    sx_ = lambda p, s: (p[0] * s, p[1], p[2])
    bones = [('pelvis', (0, .64, .86), (0, .42, .90), None), ('lumbar', (0, .42, .90), (0, .05, .92), 'pelvis'), ('chest', (0, .05, .92), (0, -.50, .90), 'lumbar'),
             ('neck', (0, -.50, .88), (0, -.93, .81), 'chest'), ('head', (0, -.93, .81), (0, -1.36, .70), 'neck'), ('jaw', (0, -1.05, .695), (0, -1.32, .59), 'head')]
    for s, tag in ((-1, 'L'), (1, 'R')):
        bones += [('arm' + tag, sx_(sh, s), sx_(el, s), 'chest'), ('forearm' + tag, sx_(el, s), sx_(wr, s), 'arm' + tag), ('paw' + tag, sx_(wr, s), sx_(ft, s), 'forearm' + tag),
                  ('thigh' + tag, sx_(hp, s), sx_(kn, s), 'pelvis'), ('shin' + tag, sx_(kn, s), sx_(an, s), 'thigh' + tag), ('foot' + tag, sx_(an, s), sx_(ht, s), 'shin' + tag)]
    # ---- flesh: a deep chest, a short loin, a massive neck and limbs like posts ----
    parts = [loft('torso', [(0, .86, .78, .05, .05), (0, .80, .78, .17, .18), (0, .66, .75, .26, .26), (0, .48, .73, .29, .275), (0, .25, .72, .295, .27), (0, .0, .72, .30, .28),
                            (0, -.22, .74, .295, .31), (0, -.42, .78, .28, .355), (0, -.58, .80, .24, .31), (0, -.66, .80, .12, .16)], k=20, axis='y'),
             ellipsoid('rump', (0, .62, .74), (.275, .2, .265)),
             ellipsoid('hump', (0, -.38, .98), (.24, .34, .16)),
             tube('neck', [(0, -.50, .84), (0, -.72, .825), (0, -.95, .80)], [.24, .21, .185], [.25, .21, .18], k=16),
             ellipsoid('cranium', (0, -1.03, .80), (.165, .175, .14)),
             tube('muzzle', [(0, -1.12, .76), (0, -1.26, .725), (0, -1.36, .705)], [.1, .075, .06], [.08, .058, .045], k=14),
             tube('jaw', [(0, -1.05, .695), (0, -1.2, .625), (0, -1.325, .588)], [.09, .066, .048], [.045, .034, .026], k=12)]
    parts += mirror(lambda s: [
        ellipsoid('cheek', (s * .115, -1.08, .75), (.085, .1, .09)),
        ellipsoid('shoulder', (s * .2, -.47, .76), (.135, .17, .25)),
        tube('upperarm', [sx_(sh, s), sx_(el, s)], [.125, .11], [.155, .125]),
        ellipsoid('elbow', sx_(el, s), (.1, .1, .1)),
        tube('forearm', [sx_(el, s), sx_(wr, s), (s * .20, -.50, .07)], [.11, .095, .09], [.12, .1, .095]),
        ellipsoid('paw', (s * .20, -.56, .06), (.1, .135, .06)),
        ellipsoid('haunch', (s * .185, .48, .66), (.15, .2, .26)),
        tube('thigh', [sx_(hp, s), sx_(kn, s)], [.15, .115], [.2, .14]),
        tube('shin', [sx_(kn, s), sx_(an, s)], [.115, .09], [.125, .095]),
        tube('hindfoot', [(s * .21, .60, .064), (s * .21, .44, .058), (s * .21, .31, .048)], [.08, .095, .09], [.06, .054, .044]),
    ] + [ellipsoid('toe', (s * .20 + (i - 2) * .038, -.675 + abs(i - 2) * .012, .042), (.024, .032, .03)) for i in range(5)]
      + [ellipsoid('htoe', (s * .21 + (i - 2) * .036, .305 + abs(i - 2) * .01, .038), (.022, .03, .028)) for i in range(5)])
    # Fat: an autumn bear carries a third of its weight in it. Belly, flanks, rump, a roll over the neck.
    parts += [ellipsoid('belly', (0, .16, .61), (.32, .44, .215)), ellipsoid('brisket', (0, -.36, .58), (.27, .26, .2)),
              ellipsoid('rumpfat', (0, .60, .80), (.3, .24, .25)), ellipsoid('ruff', (0, -.66, .86), (.29, .27, .28)),
              ellipsoid('throat', (0, -.86, .70), (.17, .2, .13))]
    parts += mirror(lambda s: [ellipsoid('flank', (s * .2, .12, .72), (.16, .4, .26)), ellipsoid('jowl', (s * .135, -1.02, .735), (.085, .12, .11))])
    body = fuse(parts, 'bear_body', 0.014, smooth=12)
    def fur_depth(c):
        x, y, z = c[:, 0], c[:, 1], c[:, 2]
        t = 0.026 + 0.024 * smoothstep(.42, .62, z)                                                  # the coat: deeper on the body than down the legs
        t += 0.035 * smoothstep(.66, .5, z) * smoothstep(.5, .3, np.abs(y - .1)) * smoothstep(.2, .1, np.abs(x))   # long belly hair
        t += 0.045 * bump3(c, (0, -.68, .84), (.4, .26, .4))                                         # neck ruff
        t += 0.03 * bump3(c, (0, -.36, 1.1), (.4, .4, .2))                                           # hump
        t *= smoothstep(-1.2, -1.02, y) * 0.85 + 0.15                                                # short on the face
        t *= smoothstep(-1.3, -1.12, y)                                                              # bare muzzle and mouth
        t *= smoothstep(.01, .12, z) * 0.8 + 0.2                                                     # short on the paws
        return t
    coat(body, fur_depth, smooth=4, shag=0.013, shag_size=0.05)
    # ---- coat ----
    fur, tip, dark, muzzle = srgb(0x4b3120), srgb(0x9c7a4c), srgb(0x21140c), srgb(0xb08d5e)
    paint(body, fur, 0.92, 0, 1.0)
    blend(body, tip, lambda c: smoothstep(.9, 1.14, c[:, 2]) * smoothstep(.65, -.7, c[:, 1]) * 0.8)           # silver-tipped hump and back
    blend(body, dark, lambda c: smoothstep(.5, .2, c[:, 2]) * 0.8)                                             # dark stockings
    blend(body, dark, lambda c: smoothstep(.56, .4, c[:, 2]) * (np.abs(c[:, 1] + .05) < .55) * 0.55)                  # belly
    blend(body, muzzle, lambda c: smoothstep(-1.15, -1.24, c[:, 1]) * 0.9)
    blend(body, tip, lambda c: smoothstep(-.95, -1.05, c[:, 1]) * smoothstep(.84, .92, c[:, 2]) * 0.4)          # brow
    mouth = lambda c: (c[:, 1] < -1.11) & (c[:, 2] > .604) & (c[:, 2] < .683) & (np.abs(c[:, 0]) < .062)
    paint(body, GUM, 0.45, 0, 0, mask=mouth)
    paint(body, (0.02, 0.016, 0.014), 0.5, 0, 0, mask=lambda c: (c[:, 2] < .018))                              # pads
    set_attr(body, 'flow', smoothstep(.56, .42, wcoords(body)[:, 2]))
    decimate(body, tris_target=5600)
    # ---- the hard and wet bits ----
    head_bits, jaw_bits, paw_bits = [], [], {}
    for s in (-1, 1):
        eye = ellipsoid('eye', (s * .095, -1.185, .83), (.019, .019, .019), segs=8, rings=6); paint(eye, (0.012, 0.007, 0.004), 0.1); head_bits.append(eye)
        ear = ellipsoid('ear', (s * .165, -.975, .985), (.066, .038, .07), segs=10, rings=7); paint(ear, fur, 0.92, 0, 1.0)
        blend(ear, muzzle, lambda c: (c[:, 1] < -.99) * 0.7); set_attr(ear, 'flow', np.zeros(len(ear.data.vertices))); head_bits.append(ear)
        for (jb, z0, z1, y) in ((head_bits, .668, .622, -1.315), (jaw_bits, .622, .664, -1.29)):                # canines, upper and lower
            c = cyl('canine', .012, (s * .042, y, z0), (s * .044, y - .004, z1), 6, r2=.002); paint(freeze(c), TOOTH, 0.3); jb.append(c)
        for (key, y0, z0, ln, n, base) in (('paw', -.705, .046, .085, 5, 'L' if s < 0 else 'R'), ('foot', .282, .042, .05, 5, 'L' if s < 0 else 'R')):
            for i in range(n):
                x = s * (.20 if key == 'paw' else .21) + (i - 2) * .037
                c = cyl('claw', .0105, (x, y0, z0), (x, y0 - ln * (1 if key == 'paw' else 0.9), z0 - .03), 6, r2=.002); paint(freeze(c), HORN, 0.35)
                paw_bits.setdefault(key + base, []).append(c)
    nose = ellipsoid('nose', (0, -1.376, .71), (.046, .028, .034), segs=10, rings=7); paint(nose, (0.012, 0.01, 0.01), 0.28); head_bits.append(nose)
    tongue = ellipsoid('tongue', (0, -1.22, .646), (.04, .09, .012), segs=10, rings=6); paint(tongue, (0.42, 0.13, 0.14), 0.4); jaw_bits.append(tongue)
    rigid = {'head': join(head_bits, 'bear_head_bits'), 'jaw': join(jaw_bits, 'bear_jaw_bits')}
    for k, v in paw_bits.items(): rigid[k] = join(v, 'bear_claws_' + k)
    meshes = [body] + list(rigid.values())
    src = fur_src('bear_fur'); hard = painted_material('bear_hard', tint_noise=0.05)
    body.data.materials.append(src)
    for bn, o in rigid.items():
        shade(o); o.data.materials.clear(); o.data.materials.append(src if bn == 'head' else hard)
        if not o.data.color_attributes.get('flow'): set_attr(o, 'flow', np.zeros(len(o.data.vertices)))
    rig = make_rig('bear_rig', bones)
    scale_all(meshes + [rig], S)
    finish(meshes, 'bear', 1024, ao=0.55)
    skin(body, rig)
    for s_, tag in ((-1, 'L'), (1, 'R')):
        firm(body, 'paw' + tag, lambda c, s_=s_: near_seg(c, (s_ * .20 * S, -.47 * S, .05 * S), (s_ * .20 * S, -.72 * S, .04 * S), .14 * S) & (c[:, 2] < .1 * S) & (c[:, 1] < -.44 * S))
        firm(body, 'foot' + tag, lambda c, s_=s_: near_seg(c, (s_ * .21 * S, .56 * S, .05 * S), (s_ * .21 * S, .28 * S, .04 * S), .13 * S) & (c[:, 2] < .085 * S) & (c[:, 1] < .6 * S))
    for bn, o in rigid.items(): skin(o, rig, rigid=bn)
    if preview_dir:
        sheet(os.path.join(preview_dir, 'pv_bear.png'), [meshes], az=(35, 90, 150, 270), res=520, el=10)
        pose(rig, {'armL': (-.75, 0, 0), 'forearmL': (.5, 0, 0), 'armR': (-.45, 0, 0), 'forearmR': (.2, 0, 0), 'thighL': (.6, 0, 0), 'shinL': (-.35, 0, 0), 'footL': (.5, 0, 0),
                   'thighR': (.75, 0, 0), 'shinR': (-.5, 0, 0), 'lumbar': (-.12, 0, 0), 'neck': (.18, 0, 0), 'head': (-.15, 0, 0), 'jaw': (.35, 0, 0)})
        sheet(os.path.join(preview_dir, 'pv_bear_pose.png'), [meshes], az=(60, 270), res=640, el=8)
        pose(rig, {b.name: (0, 0, 0) for b in rig.data.bones})
    body = join(meshes, 'bear_body')            # one hide, one skeleton, one draw call
    export_rigged('bear', rig, [body])


def yeti(preview_dir=None):
    S = 1.92                                     # a 1.95 m ape, scaled to tower at 3.7 m
    # ---- skeleton (metres): a great ape that walks upright. Arms longer than legs, a funnel of a
    # ribcage over a wide pelvis, the head set forward of the shoulders with a crest and a heavy jaw ----
    # The arms are modelled held a little out from the sides, so the hands and thighs are bound separately.
    sh, el, wr, ft = (.31, -.03, 1.55), (.43, .02, 1.13), (.50, -.08, .76), (.52, -.13, .52)       # shoulder, elbow, wrist, fingertips (they reach the knees)
    hp, kn, an, ht = (.13, .03, .90), (.17, -.06, .50), (.17, .04, .09), (.19, -.25, .03)          # hip, knee (a little bent), ankle, toes
    sx_ = lambda p, s: (p[0] * s, p[1], p[2])
    bones = [('pelvis', (0, .04, .92), (0, .03, 1.10), None), ('lumbar', (0, .03, 1.10), (0, -.01, 1.30), 'pelvis'), ('chest', (0, -.01, 1.30), (0, -.08, 1.60), 'lumbar'),
             ('neck', (0, -.08, 1.60), (0, -.14, 1.70), 'chest'), ('head', (0, -.14, 1.70), (0, -.17, 1.95), 'neck'), ('jaw', (0, -.20, 1.69), (0, -.35, 1.585), 'head')]
    for s, tag in ((-1, 'L'), (1, 'R')):
        bones += [('arm' + tag, sx_(sh, s), sx_(el, s), 'chest'), ('forearm' + tag, sx_(el, s), sx_(wr, s), 'arm' + tag), ('paw' + tag, sx_(wr, s), sx_(ft, s), 'forearm' + tag),
                  ('thigh' + tag, sx_(hp, s), sx_(kn, s), 'pelvis'), ('shin' + tag, sx_(kn, s), sx_(an, s), 'thigh' + tag), ('foot' + tag, sx_(an, s), sx_(ht, s), 'shin' + tag)]
    # ---- muscle ----
    parts = [ellipsoid('pelvis', (0, .04, .96), (.24, .18, .17)), ellipsoid('abdomen', (0, -.02, 1.15), (.25, .2, .2)), ellipsoid('ribs', (0, -.06, 1.40), (.30, .22, .25)),
             ellipsoid('traps', (0, -.02, 1.62), (.30, .18, .12)), tube('neck', [(0, -.06, 1.58), (0, -.14, 1.72)], [.13, .115], [.13, .12], ref=(1, 0, 0)),
             ellipsoid('cranium', (0, -.15, 1.78), (.115, .135, .125)), ellipsoid('crest', (0, -.10, 1.90), (.05, .12, .07)), ellipsoid('brow', (0, -.275, 1.80), (.115, .04, .032)),
             tube('face', [(0, -.2, 1.73), (0, -.345, 1.685)], [.09, .07], [.07, .05], k=14),
             tube('jaw', [(0, -.20, 1.675), (0, -.29, 1.612), (0, -.35, 1.58)], [.085, .07, .055], [.04, .034, .028], k=12)]
    parts += mirror(lambda s: [
        ellipsoid('glute', (s * .12, .12, .92), (.13, .12, .14)), ellipsoid('pec', (s * .14, -.22, 1.45), (.15, .08, .12)),
        ellipsoid('deltoid', (s * .33, -.03, 1.55), (.12, .13, .13)), ellipsoid('lat', (s * .25, .06, 1.38), (.1, .11, .2)),
        tube('upperarm', [sx_(sh, s), sx_(el, s)], [.1, .085], [.105, .09]), ellipsoid('elbow', sx_(el, s), (.085, .085, .085)),
        tube('forearm', [sx_(el, s), sx_(wr, s)], [.092, .07], [.095, .072]),
        tube('palm', [sx_(wr, s), (s * .51, -.105, .64)], [.055, .058], [.036, .036]),
        tube('fingers', [(s * .51, -.105, .65), (s * .52, -.13, .52)], [.052, .036], [.03, .022]),
        tube('thumb', [(s * .465, -.11, .71), (s * .44, -.16, .63)], [.022, .017], [.022, .017], k=8),
        tube('thigh', [sx_(hp, s), sx_(kn, s)], [.125, .098], [.135, .105]),
        tube('calf', [sx_(kn, s), sx_(an, s)], [.092, .06], [.1, .065]), ellipsoid('gastroc', (s * .17, .02, .36), (.07, .075, .12)),
        tube('foot', [(s * .17, .09, .052), (s * .18, -.1, .046), (s * .19, -.25, .036)], [.06, .078, .072], [.05, .042, .03]),
        ellipsoid('bigtoe', (s * .125, -.2, .034), (.03, .05, .028)),
    ])
    # Fat: a gut, a thick waist, a padded back. An animal built to sit out a mountain winter.
    parts += [ellipsoid('gut', (0, -.11, 1.14), (.28, .25, .24)), ellipsoid('backfat', (0, .1, 1.3), (.26, .15, .3)), ellipsoid('chestfat', (0, -.2, 1.38), (.26, .14, .17))]
    parts += mirror(lambda s: [ellipsoid('waist', (s * .2, .02, 1.12), (.12, .19, .2))])
    body = fuse(parts, 'yeti_body', 0.014, smooth=18)
    def fur_depth(c):
        x, y, z = c[:, 0], c[:, 1], c[:, 2]
        t = np.full(len(c), 0.05, np.float32)                                                        # a long winter coat
        t += 0.05 * bump3(c, (0, .02, 1.6), (.5, .3, .22))                                           # mane over the shoulders
        t += 0.045 * smoothstep(1.2, .95, z) * smoothstep(.3, .4, np.abs(x)) * smoothstep(.66, .82, z)  # shaggy forearms
        t += 0.03 * smoothstep(.95, .6, z) * smoothstep(.25, .45, z) * smoothstep(.3, .22, np.abs(x))  # thighs
        t += 0.035 * bump3(c, (0, -.12, 1.7), (.22, .2, .14)) * smoothstep(-.24, -.16, y)            # cheeks and the back of the head
        face = smoothstep(-.215, -.255, y) * smoothstep(1.585, 1.63, z) * smoothstep(1.83, 1.79, z) * smoothstep(.12, .085, np.abs(x))
        t *= 1 - face                                                                                # bare face
        hand = (near_seg(c, (.5, -.085, .74), (.52, -.135, .5), .09) | near_seg(c, (-.5, -.085, .74), (-.52, -.135, .5), .09)).astype(np.float32)
        t *= 1 - 0.8 * hand
        t *= smoothstep(.02, .14, z) * 0.85 + 0.15                                                   # short on the feet
        return t
    coat(body, fur_depth, smooth=6, shag=0.018, shag_size=0.055)
    # ---- coat and skin ----
    fur, shade_, warm, hide = srgb(0xe6ebf2), srgb(0x9fb0c6), srgb(0xcfc7b4), srgb(0x3d4858)
    paint(body, fur, 0.93, 0, 1.0)
    blend(body, shade_, lambda c: smoothstep(1.25, .95, c[:, 2]) * smoothstep(.0, -.2, c[:, 1]) * 0.35)        # shadowed belly
    blend(body, warm, lambda c: smoothstep(.55, .1, c[:, 2]) * 0.45)                                           # stained lower legs
    blend(body, shade_, lambda c: bump3(c, (0, .12, 1.3), (.3, .12, .4)) * 0.3)
    face = lambda c: (c[:, 1] < -.238) & (c[:, 2] > 1.6) & (c[:, 2] < 1.81) & (np.abs(c[:, 0]) < .1)
    paint(body, hide, 0.62, 0, 0.12, mask=face)
    paint(body, hide, 0.62, 0, 0.12, mask=lambda c: (c[:, 2] < .71) & (near_seg(c, (.5, -.085, .72), (.52, -.135, .5), .085) | near_seg(c, (-.5, -.085, .72), (-.52, -.135, .5), .085)))  # hands
    paint(body, hide, 0.62, 0, 0.12, mask=lambda c: (c[:, 2] < .085))                                         # feet
    mouth = lambda c: (c[:, 1] < -.24) & (c[:, 2] > 1.598) & (c[:, 2] < 1.662) & (np.abs(c[:, 0]) < .062)
    paint(body, GUM, 0.45, 0, 0, mask=mouth)
    set_attr(body, 'flow', np.ones(len(body.data.vertices)))                                                   # hair hangs down everywhere
    decimate(body, tris_target=5800)
    # ---- the hard and wet bits ----
    head_bits, jaw_bits, paw_bits = [], [], {}
    for s in (-1, 1):
        eye = ellipsoid('eye', (s * .046, -.292, 1.768), (.015, .015, .015), segs=8, rings=6); paint(eye, (0.05, 0.022, 0.006), 0.08); head_bits.append(eye)
        for (jb, z0, z1, y) in ((head_bits, 1.668, 1.622, -.332), (jaw_bits, 1.612, 1.656, -.318)):
            c = cyl('canine', .011, (s * .04, y, z0), (s * .041, y - .003, z1), 6, r2=.002); paint(freeze(c), TOOTH, 0.3); jb.append(c)
        tag = 'L' if s < 0 else 'R'
        for i in range(4):                                                                                      # blunt dark nails
            x = s * .52 + (i - 1.5) * .022
            c = cyl('nail', .009, (x, -.128, .53), (x, -.14, .49), 6, r2=.003); paint(freeze(c), (0.03, 0.03, 0.035), 0.4); paw_bits.setdefault('paw' + tag, []).append(c)
        for i in range(5):
            x = s * .19 + (i - 2) * .03 - s * .012
            c = cyl('toenail', .009, (x, -.262, .04), (x, -.3, .028), 6, r2=.003); paint(freeze(c), (0.03, 0.03, 0.035), 0.4); paw_bits.setdefault('foot' + tag, []).append(c)
    nose = ellipsoid('nose', (0, -.348, 1.712), (.042, .02, .026), segs=10, rings=7); paint(nose, (0.02, 0.022, 0.028), 0.35); head_bits.append(nose)
    tongue = ellipsoid('tongue', (0, -.28, 1.63), (.036, .06, .011), segs=10, rings=6); paint(tongue, (0.36, 0.11, 0.13), 0.4); jaw_bits.append(tongue)
    rigid = {'head': join(head_bits, 'yeti_head_bits'), 'jaw': join(jaw_bits, 'yeti_jaw_bits')}
    for k, v in paw_bits.items(): rigid[k] = join(v, 'yeti_nails_' + k)
    meshes = [body] + list(rigid.values())
    src = fur_src('yeti_fur', strand=70.0, clump=7.0, depth=0.035, contrast=0.4); hard = painted_material('yeti_hard', tint_noise=0.05)
    body.data.materials.append(src)
    for bn, o in rigid.items():
        shade(o); o.data.materials.clear(); o.data.materials.append(hard)
    rig = make_rig('yeti_rig', bones)
    scale_all(meshes + [rig], S)
    finish(meshes, 'yeti', 1024, ao=0.6)
    skin(body, rig)
    for s_, tag in ((-1, 'L'), (1, 'R')):
        firm(body, 'paw' + tag, lambda c, s_=s_: near_seg(c, (s_ * .505 * S, -.1 * S, .66 * S), (s_ * .52 * S, -.135 * S, .5 * S), .075 * S) & (c[:, 2] < .68 * S))
        firm(body, 'foot' + tag, lambda c, s_=s_: near_seg(c, (s_ * .175 * S, .02 * S, .04 * S), (s_ * .19 * S, -.27 * S, .035 * S), .11 * S) & (c[:, 2] < .075 * S))
    for bn, o in rigid.items(): skin(o, rig, rigid=bn)
    if preview_dir:
        sheet(os.path.join(preview_dir, 'pv_yeti.png'), [meshes], az=(25, 90, 160, 270), res=520, el=6)
        pose(rig, {'armL': (-.7, 0, 0), 'forearmL': (-.5, 0, 0), 'armR': (.5, 0, 0), 'forearmR': (-.3, 0, 0), 'thighL': (.5, 0, 0), 'shinL': (.3, 0, 0),
                   'thighR': (-.7, 0, 0), 'shinR': (.9, 0, 0), 'chest': (-.2, 0, 0), 'head': (.1, 0, 0), 'jaw': (.4, 0, 0)})
        sheet(os.path.join(preview_dir, 'pv_yeti_pose.png'), [meshes], az=(60, 270), res=640, el=6)
        pose(rig, {b.name: (0, 0, 0) for b in rig.data.bones})
    body = join(meshes, 'yeti_body')
    export_rigged('yeti', rig, [body])


def main():
    which = [a for a in sys.argv if a in ('bear', 'yeti')] or ['bear', 'yeti']
    for name in which:
        reset()
        globals()[name](TMP if '--preview' in sys.argv else None)

main()
