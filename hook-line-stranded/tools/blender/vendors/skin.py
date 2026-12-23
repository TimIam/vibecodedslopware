"""Skin colour and the baked face maps (colour + fine height), painted from the same function so vertices and maps agree."""
from human import *
import os
def hexc(h): h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)]) / 255.0
def mix(a, b, t): t = np.asarray(t)[..., None] if np.ndim(t) else t; return a * (1 - t) + b * t
MAPW, MAPH, TH, MY0, MY1, HR = 896, 768, 86 * DEG, 1.516, 1.744, .7       # size, half angle, height range, +-mm stored

def brow_line(per, t, q):
    """centre line of a brow in mm (x, y); t 0 at the nose .. 1 at the tail"""
    b = per.p['browshape']; lift = per.p['asym'] * q * .7; x = np.interp(t, [0, 1], [b[0], b[1]]); y = b[2] + b[3] * np.sin(np.clip(t * 1.18, 0, 1) * math.pi * .82) - b[4] * np.clip(t - .45, 0, 1) ** 1.6 * 2.6 + lift; return x, y
def brow_mask(per, x, y):
    b = per.p['browshape']; q = np.where(x > 0, 1, -1); X = np.abs(x); t = (X - b[0]) / (b[1] - b[0]); yc = brow_line(per, np.clip(t, 0, 1), q)[1]; w = b[5] * np.interp(t, [-.1, 0, .25, .65, 1, 1.08], [.2, .75, 1, .8, .28, .1]); return np.exp(-(((y - yc) / w) ** 4)) * sm(-.12, .06, t) * sm(1.08, .92, t)

def paint_skin(per, P, N, tone, fineh=None):
    p = per.p; old = p['old']; C = np.tile(hexc(tone['base']), (len(P), 1)); x, y, z = P.T; X = np.abs(x); rough = np.full(len(P), .50); fem = p['fem']
    red, dark, yel = hexc(tone['red']), hexc(tone['dark']), hexc(tone['yel']); n0, n1, n2, n3 = fbm(P, 16, 3, 4), fbm(P, 48, 4, 1), fbm(P, 150, 3, 2), fbm(P, 420, 2, 6)
    head = sm(1.50, 1.53, y); fl = tone.get('flush', 1.0); xm, ym = x * 1000, (y - Y0) * 1000; Xm = np.abs(xm); front = sm(.0, .035, z) * head
    def g(cx, cy, rx, ry): return np.exp(-((Xm - cx) / rx) ** 2 - ((ym - cy) / ry) ** 2) * front
    # blotchy base: blood, tan and shade at three sizes
    C = mix(C, red, np.clip(.10 + n1 * .14 + n0 * .08, 0, 1)); C = mix(C, dark, np.clip(-n1 * .09 - n0 * .06 + .04, 0, 1)); C = mix(C, yel, np.clip(n0 * .16 - .01, 0, .3)); C *= (1 + n2 * .06 + n3 * .08)[:, None]
    C = mix(C, yel, .34 * g(0, 40, 48, 24)); C = mix(C, dark, .16 * g(56, 24, 14, 26) + .09 * front * sm(-50, -100, ym) * sm(0, 45, Xm))
    capil = sm(.10, .5, fbm(P, 260, 3, 11)) * (g(27, -30, 20, 16) + 1.1 * g(10, -38, 8, 9)); blood = .42 * g(29, -29, 18, 13) + .36 * g(0, tipmm(per) + 2, 10, 9) + .42 * g(13, tipmm(per) - 3, 7, 7) + .20 * g(0, -96, 15, 10) + .16 * g(0, 20, 14, 8) + .25 * capil * (.3 + old)
    C = mix(C, red, np.clip(fl * blood * (1 + n1 * .9), 0, .85))
    ear = sm(.004, .0, shape_pts(per.skin, P, ('ear',))) * head; C = mix(C, red, .42 * ear * fl)
    # eyes: thin violet skin below, darker fold, wet red rim
    f, up, r, t = per.fissure(x.astype(F), y.astype(F), z.astype(F)); f = f.astype(float) * 1000; lid = head * (z > .058) * sm(1.5, 1.0, np.abs(t)); up = sm(-.5, .5, per.eyeup)
    sh = hexc(tone['shadow']) if tone.get('shadow') else mix(dark, red, .35)
    C = mix(C, sh, lid * up * .50 * np.exp(-((f + 3.4) / 3.4) ** 2)); C = mix(C, sh, (.16 + .34 * p['bags']) * (g(26, -12, 11, 4.5) + .8 * g(18, -7, 5, 6))); C = mix(C, dark, .30 * g(16.5, 5, 6, 9)); C = mix(C, dark, lid * up * .45 * np.exp(-((f + 3.2 - p['hood']) / .7) ** 2) * sm(1.05, .9, np.abs(t)))
    C = mix(C, red * .85 + .08, lid * (1 - up) * .60 * np.exp(-((f + .3) / .9) ** 2)); C = mix(C, hexc(tone.get('lashc', '#1c130e')), lid * (up * tone.get('liner', .72) + (1 - up) * .16) * np.exp(-((f + .15) / .62) ** 2)); inn = lid * sm(-.05, .5, f); C = mix(C, mix(red, np.array([.80, .52, .47]), .45), inn * .9); rough -= .22 * lid * np.exp(-((f - .1) / .7) ** 2)
    # lips
    lp = per.lipmask(P) * head; yp, yu, yl, tt, mw = per.lipline(xm - per.mx); lc = hexc(tone['lip']); st = fbm(np.stack([P[:, 0] * 1.0, P[:, 1] * .22, P[:, 2] * .3], 1), 900, 2, 3)
    LC = np.tile(lc, (len(P), 1)) * (1 + .20 * n2 + .22 * st)[:, None]; LC = mix(LC, LC * .80, sm(0, 3, ym - yp)); LC = mix(LC, LC * .72, np.exp(-((ym - yp) / 1.6) ** 2)); edge = lp * tone.get('lipk', .8) * np.clip(1.05 - .35 * tt ** 3, 0, 1)
    C = mix(C, LC, edge); m_ = (np.abs(xm - per.mx) < mw + .6) * front; C = mix(C, lc * np.array([.24, .15, .14]), .85 * m_ * np.exp(-((ym - yp) / .55) ** 2) * sm(1.03, .9, tt)); rough -= .13 * lp; C = mix(C, dark, .30 * np.exp(-((np.abs(xm - per.mx) - mw - .8) / 1.6) ** 2 - ((ym - per.ys - p['corner']) / 1.8) ** 2) * front)
    ty = per.tipy; nx = np.exp(-(((Xm - 6.4 * p['nose_w']) / 3.3) ** 2 + ((ym - ty + 9.0) / 2.6) ** 2)) * (z > (per.tipz - 25) / 1000); C = mix(C, lc * np.array([.20, .10, .09]), np.clip(nx * 1.25, 0, .95) * sm(.1, -.45, N[:, 1]))
    rough += .05 * n1 + .09 * n2 - .10 * (g(0, -24, 11, 22) + g(0, 40, 34, 14)) - .04 * g(27, -26, 12, 9) + .05 * g(40, -60, 16, 20)
    # brow under-colour, stubble shadow
    C = mix(C, hexc(tone['browc']), brow_mask(per, xm, ym) * front * tone.get('browk', .5) * (.75 + .5 * n3))
    if tone.get('stubble'):
        bd = beard_mask(per, P); C = mix(C, hexc(tone['stubc']), np.clip(tone['stubble'] * bd * (1 - lp) * (.80 + 1.5 * fbm(P, 1000, 1, 4)), 0, .90)); rough += .08 * bd
    # freckles, age spots, a mole or two
    sp = tone.get('spots', 0)
    if sp:
        sc = hexc(tone['spot']); w = np.clip(.35 + .65 * sm(-.02, .03, z) + (y < 1.5) * .4, 0, 1); C = mix(C, sc, np.clip(sp * .20 * sm(.14, .42, fbm(P, 150, 3, 5)) * w, 0, .7))
        rs = np.random.RandomState(p['seed'] + 40)
        for i in range(int(26 * old * sp) + 3):
            c = np.array([rs.uniform(-58, 58), rs.uniform(-60, 62)]); rr = rs.uniform(.7, 2.6) * (.6 + .6 * old); d = np.hypot((xm - c[0]) * (1 - .3 * abs(c[0]) / 60), ym - c[1]) + 1.0 * n2 * rr; C = mix(C, sc, front * sm(rr, rr * .45, d) * rs.uniform(.12, .42) * sp)
    for mx_, my_, mr in p['moles']: C = mix(C, dark * .55, front * .85 * sm(mr, mr * .6, np.hypot(xm - mx_, ym - my_) + n3 * .3))
    # hands
    for q, sd in ((1, 'L'), (-1, 'R')):
        M = np.linalg.inv(per.hand[sd]); L = xf(M, P); near = (np.abs(L[:, 0]) < .1) & (L[:, 1] < .02) & (L[:, 1] > -.23) & (np.abs(L[:, 2]) < .1)
        if not near.any(): continue
        palm = near * sm(-.1, .5, (N @ per.hand[sd][:3, 2])); C = mix(C, hexc(tone.get('palm', tone['yel'])), .55 * palm)
    if y.min() < 1.45:
        for k in per.knuck: C = mix(C, red, .30 * np.exp(-np.sum((P - k) ** 2, 1) / .0085 ** 2) * fl)
        for M in per.nails:
            L = xf(M, P); e = np.sqrt(L[:, 0] ** 2 + L[:, 1] ** 2 + (np.maximum(np.abs(L[:, 2]) - .4, 0)) ** 2); nl = sm(1.06, .94, e) * (L[:, 2] > -.6); C = mix(C, hexc(tone['nail']), nl); C = mix(C, dark * .7, .5 * np.exp(-((e - 1.05) / .07) ** 2) * (np.abs(L[:, 2]) < 1.2)); rough -= .16 * nl; C = mix(C, hexc('#e9dcc4'), .55 * nl * sm(.68, .82, L[:, 1]))
    if fineh is not None: C = C * (1 + np.clip(fineh * 1.1, -.30, .12))[:, None]; C = mix(C, C * red / max(red.max(), .01) * 1.1, np.clip(-fineh * .8, 0, .4))
    return np.clip(C, 0, 1), np.clip(rough, .2, .85)
def tipmm(per): return per.tipy
def beard_mask(per, P):
    """where a beard grows: jaw, chin, lip, sideburn; bare over the cheek and beside the lower lip"""
    x, y, z = P.T; X = np.abs(x) * 1000; Y = (y - Y0) * 1000; n = fbm(P, 90, 3, 8) * 5
    line = np.interp(X, [0, 12, 24, 34, 46, 56, 66], [-80, -78, -72, -62, -47, -34, -12]) + n; b = sm(3.5, -9, Y - line) * sm(.0, .012, z - .002 + .012 * (X > 50)) ; b = np.maximum(b, sm(1.5, -1.5, Y - line) * (X > 50) * (z > -.012) * (Y < 0))
    m = np.exp(-((X / 27) ** 6)) * sm(-47, -51, Y + X * .10) * sm(-72, -66, Y); side = np.exp(-((X - 27) / 6) ** 2) * sm(-50, -58, Y) * sm(-90, -80, Y); chin = np.exp(-((X / 16) ** 4)) * sm(-76, -80, Y)
    low = sm(1.512, 1.534, y + z * .30); return np.clip(np.maximum.reduce([b, m, side, chin]), 0, 1) * low * (1 - per.lipmask(P, .8)) * (1 - sm(4.5, 2, np.hypot((X - 14) / 1.7, Y - per.ys + 15)) * .6)

def cellpores(U, V, size, seed):
    x, y = U / size, V / size; xi, yi = np.floor(x), np.floor(y); best = np.full(x.shape, 9.); val = np.zeros(x.shape); h = lambda a, b, s: np.modf(np.abs(np.sin(a * 127.1 + b * 311.7 + s * 74.7) * 43758.5453))[0]
    for i in (-1, 0, 1):
        for j in (-1, 0, 1):
            a, b = xi + i, yi + j; d = np.hypot(a + .1 + .8 * h(a, b, seed) - x, b + .1 + .8 * h(a, b, seed + 1) - y); m = d < best; best = np.where(m, d, best); val = np.where(m, h(a, b, seed + 2), val)
    return best * size, val
def bake_face(per, tone):
    """returns (rgb uint8, height uint8) images, row 0 at the top"""
    g = per.grid; th = (np.arange(MAPW) + .5) / MAPW * 2 * TH - TH; ys = MY1 - (np.arange(MAPH) + .5) / MAPH * (MY1 - MY0)
    def march(th, ys, R, n):
        T_, Y = np.meshgrid(th, ys); s_, c = np.sin(T_).ravel(), np.cos(T_).ravel(); yy = Y.ravel(); R = R.ravel().copy()
        for _ in range(n): d = g.sample(np.stack([s_ * R, yy, ZC + c * R], 1)); R -= np.clip(d, -.002, .012) * .75
        return R.reshape(T_.shape), np.stack([s_ * R, yy, ZC + c * R], 1)
    R, _ = march(th[::4], ys[::4], np.full((len(ys[::4]), len(th[::4])), .1335), 60); R = np.repeat(np.repeat(R, 4, 0), 4, 1)[:MAPH, :MAPW]; R = blur(blur(R, 2, 0), 2, 1) + .0015; R, P = march(th, ys, R, 14); N = g.grad(P, .0007)
    Um = (np.arctan2(P[:, 0], P[:, 2] - ZC)) * 88; Vm = (P[:, 1] - Y0) * 1000; p = per.p; X, Y = np.abs(P[:, 0]) * 1000, Vm; fn = per.fine(); H = fn.at(P[:, 0], P[:, 1]).astype(float) * 1000 * sm(.02, .045, P[:, 2]) * sm(.15, .5, N[:, 2])
    f, up, r, t = per.fissure(*[P[:, i].astype(F) for i in range(3)]); eye = np.exp(-(((X - 31) / 17) ** 2 + ((Y + .5) / 9) ** 2) ** 2); lp = per.lipmask(P)
    def gg(cx, cy, rx, ry): return np.exp(-((X - cx) / rx) ** 2 - ((Y - cy) / ry) ** 2)
    ps = p['pores'] * (.40 + .9 * gg(0, -34, 14, 16) + .75 * gg(24, -30, 15, 16) + .35 * gg(0, 42, 40, 18) + .3 * gg(0, -92, 20, 12)) * (1 - .9 * eye) * (1 - lp)
    d, k = cellpores(Um + .3 * fbm(P, 300, 2), Vm, 1.25, 3); H -= ps * .115 * np.exp(-(d / .33) ** 2) * (.25 + .75 * k); d2, k2 = cellpores(Um * 1.0, Vm, .8, 9); H += (1 - lp) * .030 * (d2 / .5 - .7) * (1 - .4 * eye)
    H += (1 - lp) * fbm(P, 260, 3, 21) * .055 * (1 - .5 * eye); lump = (1 - lp) * fbm(P, 95, 3, 22) * .07 * (.2 + p['old']) * (1 - .5 * eye)      # the lumps shape the light, not the colour
    H += lp * (-.16 * np.abs(noise(P[:, 0] * 750 + fbm(P, 90, 2) * 1.5, P[:, 1] * 60, P[:, 2] * 0)) - .07 * np.abs(noise(P[:, 0] * 1700, P[:, 1] * 160, P[:, 2] * 0)) + .05)
    C, _ = paint_skin(per, P, N, tone, H); H = H + lump; per.mapP = P; return (np.clip(C, 0, 1).reshape(MAPH, MAPW, 3) * 255 + .5).astype(np.uint8), (np.clip(H / HR * .5 + .5, 0, 1).reshape(MAPH, MAPW) * 255 + .5).astype(np.uint8)
def webp(a, path, q):
    h, w = a.shape[:2]; im = bpy.data.images.new('m', w, h, alpha=False); im.colorspace_settings.name = 'Non-Color'; b = np.ones((h, w, 4), F); b[..., :3] = (a if a.ndim == 3 else a[..., None]).astype(F) / 255; im.pixels.foreach_set(b[::-1].ravel()); im.file_format = 'WEBP'; im.filepath_raw = path; im.save(quality=q); bpy.data.images.remove(im); r = open(path, 'rb').read(); os.remove(path); return r
