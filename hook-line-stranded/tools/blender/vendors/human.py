"""The bare person: head, neck, torso, arms posed by IK, hands posed by finger angles, legs. Proportions of a 1.75 m adult."""
from head import *

DEF = dict(fem=0, old=0.4, fat=0.2, mus=1.0, jaw=1.0, jawdrop=0.0, chin=1.0, cheek=1.0, nose_w=1.0, nose_l=1.0, bridge=0.0, tipup=0.0, lips=1.0, brow=1.0, hood=0.3, bags=0.3,
           tilt=0.0, open=1.0, smile=0.5, mouth_w=1.0, ear=1.0, epi=0.0, face_w=1.0, neck=1.0, girth=1.0, belly=0.0, bust=0.0, sw=0.0, hipw=1.0, seed=1, height=1.75, stance=0.03,
           asym=1.0, nasion=0.0, seams=1.0, corner=0.0, lipu=1.0, lipz=1.0, lowface=0.0, tipz=0.0, bulb=1.0, zyg=0.0, apple=.6, hollow=.3, jowl=0.0, folds=.5, lines=.2, cleft=0.0, chinz=.3, extra=(),
           browshape=(11, 49, 19, 3.2, 1.0, 3.0), pores=1.0, short=0.0, moles=())

class Person(Head):
    def __init__(s, **kw):
        s.p = p = {**DEF, **kw}; s.skin = Shape(); s.cloth = Shape(); s.J = {}; s.hand = {}
        s.head(); s.torso(); s.arm(1, kw['L']); s.arm(-1, kw['R']); s.legs()

    def torso(s):
        p = s.p; g = p['girth']; sw = p['sw']; fem = p['fem']
        for G, o in ((s.skin, 0), (s.cloth, 1)):
            G.at(np.eye(4), 'torso')
            G.ell((0, 0.965, -0.008), (0.160 * p['hipw'] * g, 0.11, 0.100 * g), 0.03)
            for q in (1, -1): G.ell((q * 0.08 * p['hipw'], 0.925, -0.062), (0.088 * g, 0.10, 0.075 * g), 0.04)
            G.ell((0, 1.09, 0.008 + p['belly'] * .4), (0.142 * g * (.94 if fem else 1), 0.205, 0.098 * g + p['belly'] * .6), 0.06)
            if p['belly'] > .02: G.ell((0, 1.055, 0.045 + p['belly'] * .7), (0.13 * g, 0.115, 0.075 + p['belly'] * .5), 0.06)
            G.ell((0, 1.27, 0.004), (0.146 * g, 0.215, 0.106 * g), 0.05)
            G.ell((0, 1.385, -0.012), (0.115 + sw * .5, 0.055, 0.075), 0.05)
            for q in (1, -1):
                G.ell((q * 0.088, 1.365, 0.062 * g), (0.078, 0.062, 0.022), 0.035, (0.22, q * 0.42, q * 0.12)); G.ell((q * 0.095, 1.35, -0.078), (0.072, 0.095, 0.03), 0.04, (0, -q * .3, 0))
                G.cone((q * 0.045, 1.488, -0.038), (q * (0.165 + sw), 1.445, -0.02), 0.038, 0.036, 0.045)
                if not o: G.bez((q * 0.020, 1.440, 0.050), (q * 0.1, 1.456, 0.066), (q * (0.175 + sw), 1.450, 0.000), 0.0085, 0.008, 7, 0.012)
                if p['bust']: G.ell((q * 0.082, 1.300, 0.088 * g), (0.062, 0.062, 0.03 + p['bust']), 0.035, (0.15, q * 0.25, 0))
            if not o: G.sph((0, 1.449, 0.0705), 0.007, 0.022, 'sub')
        s.J.update(hips=v(0, .95, 0), spine=v(0, 1.08, -.02), chest=v(0, 1.25, -.02), neck=v(0, 1.47, -.025), head=v(0, 1.60, -.012))

    def arm(s, q, a):
        """a: dict(hand=wrist position, pole=elbow direction hint, dir=finger direction, palm=palm normal, fingers=preset)"""
        p = s.p; sd = 'L' if q > 0 else 'R'; mu = p['mus'] * (1 + p['fat'] * .25); L1, L2 = .29, .25
        Sh = v(q * (0.178 + p['sw']), 1.41, -0.01) + np.asarray(a.get('shrug', (0, 0, 0)), float); W = np.asarray(a['hand'], float); D = W - Sh; dl = np.linalg.norm(D)
        if dl > (L1 + L2) * .995: W = Sh + D / dl * (L1 + L2) * .995; D = W - Sh; dl = np.linalg.norm(D)
        x = (L1 ** 2 - L2 ** 2 + dl ** 2) / (2 * dl); hh = math.sqrt(max(0, L1 ** 2 - x ** 2)); u = D / dl; pl = np.asarray(a['pole'], float); pl = nrm(pl - u * (pl @ u)); E = Sh + u * x + pl * hh
        ua, fa = nrm(E - Sh), nrm(W - E); fwd = nrm((W - E) - ua * ((W - E) @ ua) + 1e-6); X = np.cross(-ua, fwd); MU = frame(X, -ua, fwd, Sh)
        fd = nrm(a['dir']); pn = np.asarray(a['palm'], float); pn = nrm(pn - fd * (pn @ fd)); MH = frame(np.cross(-fd, pn), -fd, pn, W)
        zf = nrm(np.cross(X, -fa)); zh = pn - fa * (pn @ fa); zh = nrm(zh) if np.linalg.norm(zh) > .2 else zf; zf2 = nrm(zf + zh) if zf @ zh > -.9 else nrm(np.cross(fa, zf) * q)
        MF1 = frame(np.cross(-fa, zf), -fa, zf, E); MF2 = frame(np.cross(-fa, zf2), -fa, zf2, E)
        s.J.update({'sh' + sd: Sh, 'el' + sd: E, 'wr' + sd: W}); s.hand[sd] = MH
        fem = .88 if p['fem'] else 1.0; m = mu * fem
        for G, o in ((s.skin, 0), (s.cloth, 1)):
            G.at(MU, 'ua' + sd)
            G.ell((q * 0.012, -0.03, 0), (0.046 * m, 0.08, 0.052 * m), 0.045, (0, 0, q * .15)); G.cone((0, -.07, .018), (0, -.25, .014), .036 * m, .030 * m, .025); G.cone((0, -.05, -.02), (0, -.27, -.016), .036 * m, .029 * m, .025)
            G.at(MF1, 'fa' + sd)
            G.ell((0, 0, 0), (0.037 * fem, 0.034, 0.031), 0.03); G.sph((0, -0.002, -0.022), 0.0155, .015)
            G.cone((q * .013, -.015, .008), (q * .012, -.14, .008), .031 * m, .022 * fem, .025); G.cone((-q * .013, -.02, .01), (-q * .009, -.14, .01), .030 * m, .021 * fem, .025)
            G.at(MF2, 'fa' + sd); G.cone((0, -.125, .003), (0, -.235, .0), .027 * fem, .020 * fem, .03); G.ell((0, -.245, 0), (.0285 * fem, .024, .0195), .02)
            if not o: G.sph((-q * .022, -.24, -.010), .0085, .010)
        s.handshape(q, MH, a.get('fingers', 'relaxed'), a.get('thumb'), 0.93 if p['fem'] else 1.04)

    PRE = {  # per finger (index..little): MCP, PIP, DIP flexion; then the thumb: 0 open .. 1 wrapped over the fingers
        'relaxed': ([(18, 28, 14), (24, 34, 18), (30, 38, 20), (36, 40, 22)], .25), 'flat': ([(6, 10, 5), (4, 9, 5), (6, 10, 6), (9, 12, 7)], .1), 'grip': ([(66, 84, 38), (70, 88, 42), (74, 90, 44), (78, 88, 44)], 1.0),
        'mug': ([(48, 92, 40), (56, 94, 42), (62, 92, 42), (68, 88, 40)], .8), 'hook': ([(38, 86, 40), (44, 88, 42), (50, 88, 44), (55, 84, 42)], .55), 'hip': ([(20, 20, 10), (28, 26, 12), (34, 30, 14), (38, 32, 14)], .0), 'rod': ([(58, 62, 26), (66, 74, 32), (72, 80, 36), (76, 80, 38)], .85)}
    def handshape(s, q, MH, pre, thumb, k):
        fing, th = s.PRE[pre]; th = th if thumb is None else thumb; G = s.skin.at(MH @ S(k), 'hand' + ('L' if q > 0 else 'R')); old = s.p['old']; X = lambda x: q * x
        G.box((0, -.048, 0), (.040, .047, .0125), .0115, .016); G.cone((0, 0.004, 0), (0, -.03, 0), .021, .021, .02)
        G.ell((X(.026), -.035, .012), (.019, .030, .0135), .016, (0, 0, -q * .3)); G.ell((X(-.028), -.045, .0105), (.014, .032, .012), .016); G.ell((0, -.053, .023), (.020, .026, .008), .012, mode='sub')
        s.nails = getattr(s, 'nails', []); s.knuck = getattr(s, 'knuck', [])
        FG = [(.0275, -.0925, 0, .073, .0084, 6), (.0075, -.0975, .002, .081, .0087, 1), (-.012, -.094, .001, .075, .0082, -4), (-.0305, -.083, -.002, .059, .0073, -9)]
        for (x0, y0, z0, ln, r, sp), fl in zip(FG, fing):
            sp *= DEG * (1 if fl[0] < 45 else .25); Ls = [ln * .45, ln * .3, ln * .25]; R = [r, r * .90, r * .82, r * .68]; P = v(X(x0), y0, z0); ph = 0
            G.sph((X(x0), y0 + .003, z0 - .0042), .0086, .008); G.cone((X(x0), y0 + .006, z0 - .0095), (X(x0 * .3), -.009, -.0118), .0030, .0034, .0035 + .003 * (1 - old))
            for j in range(3):
                ph += fl[j] * DEG; d = v(X(math.sin(sp)), -math.cos(sp) * math.cos(ph), math.cos(sp) * math.sin(ph)); dor = v(0, -math.sin(ph), -math.cos(ph)); Q = P + d * Ls[j]
                G.cone(P, Q, R[j], R[j + 1], .008 if j == 0 else .002)
                if j: G.sph(P + dor * .0014, R[j] * 1.05, .004)
                s.knuck.append(xf(G.M, P + dor * R[j]))
                if j == 2:
                    G.sph(Q - dor * R[3] * .3, R[3] * 1.03, .004); lat = np.cross(d, dor); C = P + d * Ls[2] * .66 + dor * R[3] * .66
                    M0 = G.M; NM = M0 @ frame(lat, d, np.cross(lat, d), C); s.nails.append(np.linalg.inv(NM @ np.diag([R[3] * .82, Ls[2] * .46, R[3] * .5, 1])))
                    G.at(NM, G.tag).ell((0, 0, 0), (R[3] * .80, Ls[2] * .44, R[3] * .44), .0009); G.at(M0, G.tag)
                P = Q
        A = np.array([(.026, -.029, .010), (.0505, -.062, .019), (.0645, -.092, .026), (.072, -.119, .031)]); B = np.array([(.024, -.029, .014), (.040, -.060, .037), (.030, -.084, .054), (.008, -.095, .058)])
        TP = (A * (1 - th) + B * th) * (q, 1, 1); TR = [.0126, .0106, .0098, .0086]
        for j in range(3): G.cone(TP[j], TP[j + 1], TR[j], TR[j + 1], .012 if j == 0 else .003)
        d = nrm(TP[3] - TP[2]); w = v(X(.72 - .55 * th), .1, -.69 - 0 * th) if th < .6 else v(X(.45), -.35, .8); dor = nrm(w - d * (w @ d)); lat = np.cross(d, dor); C = TP[2] + (TP[3] - TP[2]) * .72 + dor * TR[3] * .66
        M0 = G.M; NM = M0 @ frame(lat, d, np.cross(lat, d), C); s.nails.append(np.linalg.inv(NM @ np.diag([TR[3] * .85, .0125, TR[3] * .5, 1]))); G.at(NM, G.tag).ell((0, 0, 0), (TR[3] * .83, .012, TR[3] * .44), .0009); G.at(M0, G.tag)

    def grip(s, sd):
        """matrix whose origin is the centre of the closed fist, X along the gripped handle (toward the thumb side for L), Z out of the palm"""
        return s.hand[sd] @ T(0, -.082, .031)

    def legs(s):
        st, g = s.p['stance'], s.p['girth']; hw = s.p['hipw']
        for G, o in ((s.skin, 0), (s.cloth, 1)):
            for q in (1, -1):
                sd = 'L' if q > 0 else 'R'; ho, kn, an = .088 * hw, .080 + st * .6, .078 + st
                G.at(np.eye(4), 'thigh' + sd)
                G.cone((q * ho, .87, -.006), (q * kn, .53, .004), .082 * g, .052, .05); G.cone((q * ho * 1.05, .85, .022), (q * kn, .58, .02), .058 * g, .043, .04)
                G.at(np.eye(4), 'shin' + sd)
                G.ell((q * kn, .5, 0), (.050, .05, .051), .03); G.cone((q * kn, .43, -.018), (q * (kn + an) / 2, .31, -.02), .053, .047, .03); G.cone((q * (kn + an) / 2, .31, -.02), (q * an, .12, -.03), .045, .030, .03); G.cone((q * kn, .47, .01), (q * an, .2, .0), .042, .028, .03)
                s.J['kn' + sd] = v(q * kn, .5, 0); s.J['an' + sd] = v(q * an, .09, -.03)
