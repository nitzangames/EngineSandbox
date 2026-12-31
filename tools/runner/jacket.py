"""Pattern cut for the Breakwater shell, shoulder gussets and ribbing."""

import numpy as np
from mesh import (
    along,
    centres,
    cord,
    ease,
    mix,
    oval,
    patch,
    power,
    profile,
    rgb,
    rings,
    vec,
    weights,
)
from numpy import cos, pi, sin, sqrt
from physique import (
    arm_scale,
    build,
    fitted_cut,
    fitted_sections,
    front_drape,
    trunk_scales,
)
from style import kit, look, mascot, name, original

ink = rgb('202535' if original else kit.ink)
web = rgb('38394a' if original else kit.web)
shell = rgb('ed4023' if original else kit.shell)
trim = rgb('ff802c' if original else kit.accent)
ivory = rgb('ffebc9')
gold = rgb('ffb03a' if original else kit.accent)
zipper = rgb('161828')


# The hip folds around the joint, not at one height. For the front, outside,
# back and inside of the leg: the height (mm) where the pelvis takes half and
# the run of the blend. The front runs longest, so the top of a raised thigh
# bends in a curve and not a hard corner. The back sits lowest, so a crouch
# keeps the lower back covered.
folds = ((920, 260), (930, 150), (840, 200), (852.5, 169))


def facing(p):
    """How far each point faces ahead, out, back and in from its hip joint."""
    x, _y, z = p.T
    hip = centres['thigh_L']
    out, ahead = abs(x) - hip[0], z - hip[2]
    reach = np.maximum(1.0e-6, np.hypot(out, ahead))
    out, ahead = out / reach, ahead / reach
    return np.array([np.maximum(0, v) ** 2 for v in (ahead, out, -ahead, -out)])


def hip_fold(p):
    """Share of the pelvis at p, by height and the way it faces."""
    middle, run = np.array(folds).T @ facing(p)
    return ease(p[:, 1], middle - run / 2, middle + run / 2)


# Where the cloth starts to follow the upper arm. For the top, the front and
# back, and the underside of the arm: the distance (mm) down the arm where it
# takes half, the run of the blend, and how far the blend reaches past the
# armhole onto the body. The underside counts from the outfit's own armpit,
# which lies 77 to 151 mm down the arm.
armholes = ((-5, 180, 40), (80, 160, 45), (-2, 170, 90))


def arm_frame(s):
    origin = np.array([182 * s, 1437, -11])
    return origin, np.array([s, -1, 0]) / sqrt(2), np.array([s, 1, 0]) / sqrt(2)


def arm_share(p, s, seam, body=False):
    """Share of the upper arm at p. On the body it fades out past the seam."""
    origin, axis, out = arm_frame(s)
    pit = (seam[seam[:, 1].argmin()] - origin) @ axis
    q = p - origin
    up, side = q @ out, q[..., 2]
    reach = np.maximum(1.0e-6, np.hypot(up, side))
    around = np.stack([np.maximum(0, up / reach) ** 2, (side / reach) ** 2, np.maximum(0, -up / reach) ** 2], -1)
    middle, run, inside = np.moveaxis(around @ (np.array(armholes) + [[0, 0, 0], [0, 0, 0], [pit, 0, 0]]), -1, 0)
    share = ease(q @ axis, middle - run / 2, middle + run / 2)
    if not body:
        return share
    a, b = seam[:-1], seam[1:]
    d = b - a
    t = np.clip(((p[..., None, :] - a) * d).sum(-1) / np.maximum(1.0e-9, (d * d).sum(-1)), 0, 1)
    off = np.linalg.norm(p[..., None, :] - (a + t[..., None] * d), axis=-1).min(-1)
    return share * ease(off, inside, 0)


def torso(p):
    # The front of a hem rides up on the thigh under it, as the trousers do.
    thigh = mix(weights('thigh_R'), weights('thigh_L'), ease(p[:, 0], -15, 15))
    ahead = np.sqrt(facing(p)[0])
    return mix(trunk(p), thigh, (1 - hip_fold(p)) * ease(ahead, 0, 0.7))


def trunk(p):
    # A shared weight field keeps the zip, folds and collar sewn to the shell.
    x, y, _z = p.T
    s = mix(weights('hips'), weights('spine'), ease(y, 920, 1150))
    s = mix(s, weights('spine1'), ease(y, 1020, 1250))
    s = mix(s, weights('chest'), ease(y, 1120, 1370))
    side = mix(weights('shoulder_R'), weights('shoulder_L'), ease(x, -85, 85))
    return mix(s, side, ease(y, 1220, 1475) * (0.16 + 0.77 * ease(abs(x), 0, 190)))


def top():
    pattern = (
        fitted_sections
        if fitted_cut
        else [
            (914, 169, 128, -15),
            (930, 180, 133, -16),
            (963, 187, 137, -16),
            (977, 181, 133, -15),
            (987, 183, 136, -15),
            (1006, 191, 144, -15),
            (1032, 189, 141, -14),
            (1078, 176, 133, -10),
            (1131, 172, 126, -8),
            (1190, 174, 125, -5),
            (1257, 192, 135, -4),
            (1321, 210, 143, -3),
            (1372, 221, 143, -6),
            (1420, 226, 132, -12),
            (1457, 210, 118, -16),
            (1480, 175, 106, -20),
            (1503, 125, 92, -26),
            (1514, 68, 66, -28),
            (1518, 31, 52, -28),
        ]
    )
    if look:
        from wardrobe import details as finish
        from wardrobe import tailor

        fold_scale, cut = tailor()
    elif not original:
        # Tailor each silhouette separately, blending to the fitted neckline.
        fold_scale, cut = {
            'mira': (0.15, (0, 0, 0, 0, 0)),
            'hana': (0.43, (0, 3, 7, 14, 4)),
        }[name]
    h = np.unique(np.r_[np.array(pattern)[:, 0], along(978, 1470, 39)])[:, None]

    def surface(h, t, extra=0):
        w, d, z = profile(pattern, h)
        width, depth = trunk_scales(h)
        w *= width
        d *= depth
        pleat = 0.5 * sin(9 * t + 0.016 * h) + 0.4 * sin(15 * t - 0.011 * h) + 0.31 * sin(6 * t + 0.021 * h)
        fold = cos(h * 0.085 + sin(t * 4) * 2.7 + 2 * sin(t * 2 + 0.8)) + 0.46 * cos(
            h * 0.154 + sin(t * 3) * 4
        )
        hem = ease(h, 966, 1015)
        gather = ease(h, 1180, 1000) * hem
        underarm = ease(h, 1240, 1360) * ease(h, 1470, 1370) * abs(sin(t)) ** 5
        r = (4 + 6 * gather) * pleat * hem + 5 * fold * gather + 5 * fold * underarm
        if not original:
            r = r * fold_scale + np.interp(h, [914, 1006, 1131, 1340, 1470, 1514], [*cut, 0])
        # Tension radiates diagonally from the armpit and breaks up the
        # long front and back planes. Leave the fitted collar undisturbed.
        pull = h - 118 * abs(sin(t)) + 11 * sin(3 * t)
        r += (
            (1.5 if name == 'mira' else 4.5)
            * ease(abs(sin(t)), 0.28, 0.84)
            * (np.exp(-(((pull - 1209) / 19) ** 2)) - 0.82 * np.exp(-(((pull - 1233) / 15) ** 2)))
        )
        if fitted_cut:
            z = z + front_drape(h, t)
        r = r * (1 - 0.84 * ease(h, 1385, 1500)) + extra
        return vec(
            (w + r) * power(sin(t), 0.93),
            h - 11 * cos(t) * ease(h, 1160, 940) + 2 * pleat * hem * ease(h, 1450, 1340),
            z + (d + r) * power(cos(t), 0.91),
        )

    from outfits import details, shirt, singlet

    edges = shirt(surface, h)
    if look:
        finish(surface)
        return edges
    if name == 'mira':
        singlet(surface, h)
    if not original:
        details(surface)
        return edges
    # Welt seams and contrasting teeth along the centre opening.
    for side in (-1, 1):
        cord(surface(h[:, 0], 0.06 * side, 1.8), 2.25, web, torso, n=6)
    cord(surface(h[:, 0], 0, 1), 4.3, 'b9ad9e', torso, n=7)
    for y in range(1004, 1411, 12):
        a, b, c = surface(y, 0, 6)
        oval([a, b, c], [4.2, 2.3, 1.65], ink, torso, 5, 3)
    rings(
        [
            (1478, 93, 99, -14),
            (1515, 86, 90, -16),
            (1537, 78, 77, -15),
            (1541, 75, 74, -15),
            (1542, 62, 63, -15),
            (1534, 46, 50, -15),
        ],
        lambda p: mix(torso(p), weights('neck'), ease(p[:, 1], 1478, 1540) * 0.68),
        ink,
        40,
    )
    # High open collar. The outside lip curls over onto a dark lining.
    t = along(-pi, pi, 49)
    for layer in [0, 1]:
        profile_data = np.array(
            [
                (1455, 113, 107),
                (1486, 114, 108),
                (1512, 106, 102),
                (1549, 104, 98),
                (1553, 102, 96),
                (1554, 98, 92),
                (1548, 94, 89),
                (1480, 92, 88),
                (1468, 50, 46),
            ]
        )
        j = profile_data[4:] if layer else profile_data[:5]
        y, w, d = j.T[:, :, None]
        k = ease(y, 1455, 1550)
        panel = 1 - ease(abs(t), 0.11, 1.65)
        p = vec(w * sin(t), y - 41 * panel * k, -23 + d * cos(t) + 13 * k * panel)
        patch(p, ink if layer else shell, torso)
        if layer:
            cord(p[1], 3, trim, torso, n=6, ref_axis=[0, 1, 0])
    # The soft wind flap below the nape is shaped to clear the shoulders.
    t = along(-1, 1, 33)
    v = along(-pi, pi, 15)[:, None]
    f = 1 - 0.78 * t * t
    width, depth = build.shoulders
    hood = vec(
        155 * t * width,
        1454 + 41 * t * t + f * 49 * sin(v),
        -17 - 129 * depth * sqrt(1 - 0.89 * t * t) - f * 31 * cos(v),
    )
    patch(hood, ink, torso, flip=True)
    cord(hood[8], 3.4, web, torso, ref_axis=[0, 1, 0])
    # Zip slider, diamond pull and woven loop.
    a, b, c = surface(1424, 0, 10)
    oval([a, b, c], [10, 15, 6], 'b9b9b3', torso, 12, 6, uv=[1960, 2000])
    cord(
        [[0, b + 6, c], [0, b, c + 14], [2, b - 19, c + 16], [5, b - 44, c + 21]],
        [4, 6, 7, 7],
        ink,
        torso,
        m=7,
        flat=0.49,
    )
    cord([[5, b - 38, c + 20], [6, b - 49, c + 21]], [7.5, 7.5], gold, torso, flat=0.53)
    for side in [-1, 1]:
        # Welt pockets.
        u = along(0, 1, 15)
        cord(surface(1034 + 118 * u, side * (0.93 - 0.32 * u), 2), 7.5, zipper, torso, flat=0.65)
        cord(surface(1034 + 118 * u, side * (0.93 - 0.32 * u), 5), 2.3, web, torso)
        path = surface(1146 - 48 * u, side * (0.625 + 0.11 * u), 10)
        cord(path, 4, ink, torso)
        cord(path[-5:], 4.6, ivory, torso)
    return edges


def sleeve(s, edges):
    suffix = '_L' if s == 1 else '_R'
    shoulder, upper, lower, hand = [
        weights(name + suffix) for name in ('shoulder', 'upperarm', 'forearm', 'hand')
    ]
    origin, axis, out = arm_frame(s)

    def rig(p):
        h = (p - origin) @ axis
        b = mix(shoulder, upper, ease(h, -104, 83) if mascot else arm_share(p, s, edges[s]))
        b = mix(b, lower, ease(h, 230, 366))
        return mix(b, hand, ease(h, 510, 590) * 0.67)

    def tube(h, t, r, wrinkle=0):
        z = np.interp(h, [-90, 0, 191, 304, 420, 553, 610], [-14, -11, -5, 8, 36, 76, 101])
        ripple = (sin(7 * t - 0.035 * h) + 0.52 * sin(13 * t - 0.01 * h)) * 1.8
        fold = (
            sin(0.124 * h + 2.45 * cos(t * 2 + 0.9) + sin(t)) + 0.52 * cos(h * 0.21 + 3 * sin(t * 2))
        ) * 2.95
        lean = -np.interp(h, [-100, 0, 175, 320, 425, 525, 600], [24, 13, 4, 8, 9, 2, 0])
        r = r * arm_scale(h)
        # Offset the cap in the bind frame, tapering back to the shared cuff.
        shift = build.shoulder_x * ease(h, 505, 145)
        r = r + (ripple + fold * (0.25 + 0.75 * ease(h, 187, 244))) * wrinkle
        p = (
            origin
            + (h - 0.19 * r * cos(t) * ease(h, 276, 420))[..., None] * axis
            + (r * sin(t) + lean)[..., None] * out
            + vec(s * shift, 0, z + 11 + r * cos(t) * 1.016)
        )

        return p

    if mascot:
        from mascot_limbs import sleeve
        sleeve(s, tube, rig)
        return

    from outfits import arm, sleeve_cap

    if not original:
        return arm(s, tube, rig, edges)
    shape = [
        (90, 84),
        (151, 80),
        (207, 75),
        (261, 69),
        (298, 67),
        (329, 68),
        (376, 65),
        (415, 62),
        (449, 64),
        (481, 63),
        (498, 56),
        (507, 49),
        (512, 45),
        (514, 38),
    ]
    h = np.unique(np.r_[np.array(shape)[:, 0], along(90, 507, 35)])[:, None]
    t = along(-pi / 2, 1.5 * pi, 33)
    p = tube(h, t, profile(shape, h)[0], ease(h, -20, 90) * ease(h, 512, 475))
    sleeve_cap(s, edges[s], p[0], rig, 'ffffff', True)
    patch(p, 'ffffff', rig, vec(1330 + (t + pi / 2) * 676 / (2 * pi), 20 + (h + 105) * 1.4), flip=s > 0)
    h, r = np.array([(502, 46), (508, 50), (515, 48), (542, 43), (548, 40), (548, 31)]).T[:, :, None]
    patch(tube(h, t, r), ink, rig, flip=s > 0)
    for a, b, c, d in [
        (512, 516, 48.6, web),
        (527, 532, 46.5, gold if s > 0 else web),
        (540, 546, 44, zipper),
    ]:
        patch(tube(np.array([[a], [b]]), t, c), d, rig, flip=s > 0)
    # Wrist computer, worn over the left cuff.
    if s > 0:
        up = np.array([0.0, 0.0, 1.0])
        for r, a, b, color in [
            (46, 26, 10, ink),
            (54, 21, 6, web),
            (58, 18, 4, '112434'),
            (61.2, 13, 2, '73e5de'),
        ]:
            c = origin + axis * 526 + out * r + up * 79
            oval(c, [a, b, a], color, rig, 16, 7, axes=[-axis, out, up], uv=[1960, 2000])
