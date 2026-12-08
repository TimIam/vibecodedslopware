# Leg options: six legs, eight legs, none (a slug's foot). Four legs is the default and comes out of the fused
# metaball body in boss.py (legs_0_four), so the default boss is unchanged.
#
# The rig has ten legs (see docs/boss-rig.md): F and B are the default front and back pairs, M is the middle pair of
# the six-legged look, N and O the two inner pairs of the eight-legged look. Every clip solves all ten; a look shows
# the legs in boss_parts.LEG_SETS[look.legs]. The inner pairs are splayed like a beetle's (knee out past the fur
# skirt, foot wider than the F/B paws) so they read from the 52 degree game camera and never cross the F/B feet.

import boss_parts


def leg(B, L, s):
    """One closed leg along the bones of leg L (hip -> knee -> ankle) with a paw, s times as thick as the default."""
    V = B.V
    hip, knee, ankle, toe = B.joints(L)
    up, low, paw = B.leg_bones(L)
    par = B.leg_parent(L)
    top = hip + (hip - knee).normalized() * 1.7          # buried in the body
    pts = [top, hip, hip.lerp(knee, 0.5), knee, knee.lerp(ankle, 0.55), ankle + V(0, 0, -0.2), ankle + V(0, 0, -1.2)]
    rad = [1.7, 2.2, 2.05, 1.75, 1.6, 1.55, 0.0]
    n = len(pts)
    v, f, ts = B.sweep(pts, lambda t: rad[min(n - 1, int(round(t * (n - 1))))] * s, 6)
    ring_w = [{par: 0.6, up: 0.4}, {par: 0.15, up: 0.85}, {up: 1}, {up: 0.5, low: 0.5}, {low: 1},
              {low: 0.6, paw: 0.4}, {paw: 1}]
    w = [ring_w[min(n - 1, int(round(t * (n - 1))))] for t in ts]
    B.add(v, f, 'fur', w, B.sock_shade)
    c = V(ankle.x + 0.8, ankle.y, 1.05 * s)
    v, f = B.sphere(c, (2.3 * s, 2.0 * s, 1.1 * s), 8, 5)
    B.add(v, f, 'fur', {paw: 1}, B.sock_shade)


def many(n):
    def build(B):
        for pair in boss_parts.LEG_SETS[n]:
            for side in 'LR':
                leg(B, pair + side, boss_parts.LEG_SCALE[n])
    return build


def slug(B):
    """No legs: the body sits on a slug's foot. A soft mound under the belly down to the ground and a wider, flatter
    sole round it. The front third rides the `slug` bone, which reaches ahead and draws back in `walk` (the 2D creep)."""
    V = B.V

    def w(co):
        k = 0.7 * B.smooth01(-3.0, 7.0, co.x)          # how much of it reaches with the slug bone
        sp = B.smooth01(-2.0, 4.0, co.x)               # body at the back, spine under the chest
        return {'body': (1 - sp) * (1 - k), 'spine': sp * (1 - k), 'slug': k}
    v, f = B.sphere((-1.2, 0, 3.3), (11.2, 5.6, 3.6), 14, 7)
    B.add(v, f, 'fur', w, lambda i, co: 0.84 * B.lerp(0.6, 1.0, B.smooth01(0.3, 5.0, co.z)))
    v, f = B.sphere((-1.0, 0, 0.75), (12.6, 6.9, 0.95), 14, 5)
    B.add(v, f, 'skin', w, lambda i, co: B.lerp(0.62, 0.8, B.smooth01(0.2, 1.4, co.z)))


PARTS = {
    'legs_1_six': many(1),
    'legs_2_eight': many(2),
    'legs_3_none': slug,
}
