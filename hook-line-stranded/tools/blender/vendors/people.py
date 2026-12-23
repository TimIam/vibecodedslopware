"""The five vendors: faces, poses, clothes, props."""
from kit import *

ARMS = dict(
 hipL=dict(hand=(.248, 1.035, -.015), pole=(1, .1, -.6), dir=(-.16, -.42, .90), palm=(-1, -.1, -.12), fingers='hip'),
)
def mirror(a): r = dict(a); r.update({k: tuple(np.array(a[k]) * (-1, 1, 1)) for k in ('hand', 'pole', 'dir', 'palm')}); return r

def bev(bare):
    """sixty-odd, sun and salt all her life: broad cheeks, soft jaw, laughing eyes"""
    per = Person(fem=1, old=.68, fat=.72, girth=1.10, belly=.045, bust=.030, hipw=1.10, jaw=1.0, chin=.90, chinz=.1, short=.05, neck=.84, cheek=.9, zyg=.8, apple=1.7, hollow=.0, jowl=.55, nose_w=1.02, nose_l=.93, bridge=.1, bulb=1.08, tipup=.8, lips=1.06, lipu=.95, lipz=1.05, brow=.22, hood=.75, bags=.6, smile=1.25, corner=3.3, folds=1.0, lines=.75, mouth_w=1.10, tilt=-.05, open=.78, face_w=1.03, height=1.67, seed=2, sw=-.012,
                 browshape=(12, 48.5, 19.4, 4.0, 1.7, 1.9), pores=1.0, moles=((-21, -47, 1.3),),
                 L=dict(hand=(.30, 1.17, .27), pole=(.5, -1, -.4), dir=(-.35, .10, .93), palm=(-.93, .05, -.36), fingers='grip'), R=mirror(ARMS['hipL']))
    tone = dict(base='#cd9876', red='#b85e45', dark='#93603f', yel='#d6a87a', lip='#b2635b', nail='#d8a48e', spots=.68, spot='#8d5535', flush=1.1, browc='#8d7a62', browk=.42, lashc='#2b1d15', liner=.72, lipk=.74)
    return finish(per, tone, bare, 'bev', dict(iris='#76837d', iris2='#414a44', lash='#4a392c', sclera='#e4d9cc'))
def thibodeaux(bare):
    """past seventy, lean, long-boned, unhurried"""
    per = Person(old=.95, fat=.02, girth=.90, jaw=.98, chin=1.0, cheek=1.35, zyg=.8, apple=.35, hollow=.95, jowl=.25, nose_w=1.22, nose_l=1.05, bridge=.6, bulb=1.08, lips=1.10, lipu=.95, brow=1.25, hood=1.0, bags=1.0, smile=.35, corner=.4, folds=1.15, lines=1.0, tilt=-.09, open=.72, face_w=.97, ear=1.12, height=1.77, seed=3, mus=.86, neck=.84,
                 browshape=(11, 50, 19, 3.0, 1.6, 4.0), pores=1.15, moles=((24, -20, 1.0), (29, -14, .8), (21, -13, .7), (-27, -17, .9)),
                 L=dict(hand=(.142, 1.300, .168), pole=(1, -.8, -.1), dir=(-.55, .75, .25), palm=(-.2, -.3, -1), fingers='hook'), R=dict(hand=(-.33, 1.10, .25), pole=(-.5, -1, -.4), dir=(.30, .10, .93), palm=(.93, .05, -.30), fingers='grip'))
    tone = dict(base='#7c5036', red='#7b3823', dark='#3c2114', yel='#85593a', lip='#74443a', nail='#a77e66', palm='#a8785a', spots=.45, spot='#331b10', flush=.5, lipk=.6, browc='#a39b8f', browk=.35, lashc='#160d08', liner=.6, stubble=.80, stubc='#a39a8d')
    return finish(per, tone, bare, 'thibodeaux', dict(iris='#4a2b17', iris2='#22120a', lash='#2a211c', sclera='#d3c5ae'))
def sigrun(bare):
    """mid forties, wind-burned, strong cheekbones, straight look"""
    per = Person(fem=1, old=.36, fat=.10, girth=.98, bust=.016, jaw=.88, chin=.86, chinz=.3, neck=.80, cheek=1.3, zyg=.7, apple=.95, hollow=.12, jowl=.05, face_w=.98, nose_w=.80, nose_l=1.0, bridge=1.0, tipz=.3, bulb=.92, lips=1.14, lipu=1.0, lipz=1.12, mouth_w=.95, brow=.30, hood=.42, bags=.38, smile=.45, corner=1.3, folds=.42, lines=.42, tilt=.03, open=.84, height=1.76, seed=4, sw=-.008,
                 browshape=(11.5, 49, 19.6, 4.2, 1.6, 2.1), pores=.9, moles=((17, -52, .9),),
                 R=dict(hand=(-.175, 1.215, .315), pole=(-.7, -1, -.2), dir=(.42, .12, .90), palm=(.90, .0, -.42), fingers='mug'), L=dict(ARMS['hipL'], hand=(.206, 1.02, -.01)))
    tone = dict(base='#d7a589', red='#c0604d', dark='#9c6550', yel='#dcb48e', lip='#bb6c64', nail='#e8bcaa', spots=.62, spot='#a8683f', flush=1.05, browc='#8c6c40', browk=.50, lashc='#3a281c', liner=.70, lipk=.72)
    return finish(per, tone, bare, 'sigrun', dict(iris='#74898f', iris2='#3a4a50', lash='#5c452c', sclera='#e9e0d8'))
def mei(bare):
    """early thirties, quick, amused, up since dusk"""
    per = Person(fem=1, old=.14, fat=.22, girth=.88, bust=.010, jaw=.90, chin=.88, chinz=.1, short=.07, cheek=1.0, zyg=.6, apple=.95, hollow=.05, nose_w=.98, nose_l=.95, bridge=-1.9, nasion=-1.5, bulb=.95, tipz=-1.6, lips=1.02, lipu=.95, mouth_w=.95, brow=.10, hood=.55, bags=.18, smile=.95, corner=2.8, folds=.30, lines=.12, tilt=.10, open=.82, epi=1.0, height=1.63, seed=5, sw=-.018, neck=.80, face_w=1.0,
                 browshape=(12, 49, 19.5, 2.6, 1.0, 2.5), pores=.7, moles=((-15, -57, .8), (33, -33, .8)),
                 R=dict(hand=(-.23, 1.235, .285), pole=(-.6, -1, -.2), dir=(.25, .45, .86), palm=(.92, -.1, -.35), fingers='grip'), L=dict(ARMS['hipL'], hand=(.186, 1.02, -.01)))
    tone = dict(base='#d5a582', red='#c26a52', dark='#9a684b', yel='#dcb78c', lip='#b85f58', nail='#eabfa8', spots=.12, spot='#a06c4a', flush=.62, lipk=.72, shadow='#a56d57', browc='#2a1e1a', browk=.62, lashc='#120b09', liner=.85)
    return finish(per, tone, bare, 'mei', dict(iris='#3b2114', iris2='#190c07', lash='#0e0a09', sclera='#e8ded4'))
def rua(bare):
    """fifties, big-framed harbour pilot; broken nose, heavy brow, slow smile"""
    per = Person(old=.52, fat=.42, girth=1.08, belly=.030, mus=1.18, sw=.004, jaw=1.09, chin=1.10, chinz=.8, cheek=1.0, zyg=.7, apple=.8, hollow=.15, jowl=.35, nose_w=1.24, nose_l=1.0, bridge=.4, bulb=1.10, lips=1.14, brow=1.35, hood=.75, bags=.55, smile=.75, corner=1.7, folds=.85, lines=.70, tilt=-.03, open=.76, face_w=1.045, height=1.84, seed=6, neck=1.03, asym=1.5,
                 browshape=(10, 51, 17.6, 3.0, 1.4, 4.0), pores=1.2, moles=((-34, -26, 1.1),),
                 L=dict(ARMS['hipL'], hand=(.232, 1.03, -.01)), R=dict(hand=(-.27, 1.13, .29), pole=(-.6, -1, -.3), dir=(.35, .12, .92), palm=(.92, .05, -.35), fingers='grip'))
    tone = dict(base='#96664a', red='#91442f', dark='#5a3626', yel='#a4744c', lip='#8a5148', nail='#c79a80', palm='#c08f6f', spots=.35, spot='#4c2c1a', flush=.65, stubble=.80, stubc='#3c302a', browc='#1d1512', browk=.62, lashc='#140d0a', liner=.6, lipk=.68)
    return finish(per, tone, bare, 'rua', dict(iris='#4c2c17', iris2='#22120a', lash='#17110d', sclera='#ddd0c0'))

def finish(per, tone, bare, who, eyes):
    meta = dict(id=who, tone=tone, eyes=eyes, spots=tone.get('spots', 0), spot=[float(x) for x in hexc(tone['spot'])]); skins = skin_parts(per, tone); parts = list(skins)
    if not bare:
        import wardrobe; cloths, others = wardrobe.DRESS[who](per, skins, meta); cull_hidden(skins, [c for c in cloths if c.mat != 'hair']); parts += cloths + others
    lid = np.array([hexc(tone['base']) * .55 + hexc(tone['dark']) * .3 + hexc(tone['red']) * .15]); meta['lid'] = [float(x) for x in lid[0]]
    return parts, per, meta
PEOPLE = dict(castaway=bev, mangrove=thibodeaux, frostfang=sigrun, lantern=mei, ember=rua)
