"""Fitted garment pieces. Every attached panel uses the host surface and rig."""

import numpy as np
from scipy.interpolate import PchipInterpolator
from jacket import hip_fold, ink, shell, torso, trim, trunk, web
from mesh import along, cord, ease, mix, oval, patch, ray_caster, rgb, rings, vec
from numpy import cos, pi, sin
from physique import build, close_fit
from portrait import skin_tone
from style import kit, look

contrast = rgb(kit.shoulder)
cream = rgb('fff0cb')
cloth = rgb(kit.pants)
accent = rgb(kit.fold)
seam = rgb(kit.seam)
cut = look.sleeves
leg = look.legs


def tailor():
    # Fold amplitude, then ease at the seat, hem, waist, chest and collar.
    if cut in fits:
        return fits[cut]
    if cut in ('snow', 'flight', 'varsity'):
        return 0.8, (1, 8, 18, 22, 7)
    if cut in ('tee', 'dance', 'desert', 'island', 'bell'):
        return 0.73, (2, 9, 15, 9, 4)
    if close_fit or cut in ('fencer', 'forge'):
        return 0.23, (0, 0, 2, 3, 1)
    return 0.5, (1, 4, 8, 11, 4)


def sleeves(s, layer):
    if cut in fits:
        return new_sleeves(s, layer)
    # A continuous arm under each cuff. Drop the hidden forearm when
    # the long sleeve reaches the wrist.
    bare = [
        (90, 70),
        (119, 65),
        (168, 62),
        (206, 57),
        (256, 47),
        (297, 44),
        (335, 50),
        (369, 53),
        (404, 49),
        (456, 42),
        (503, 37),
        (552, 35),
        (568, 30),
    ]
    short = cut in ('rolled', 'tee', 'camp', 'polo', 'desert', 'island', 'western')
    if cut == 'forge':
        layer(bare, skin_tone, cap=True)
        layer([(92, 72), (98, 77), (112, 74), (117, 64)], ink)
        layer([(173, 64), (195, 63)], web)
    elif short:
        end = {
            'tee': 252,
            'rolled': 278,
            'western': 263,
            'desert': 245,
            'polo': 188,
            'island': 217,
            'camp': 234,
        }[cut]
        r = 91 if cut in ('tee', 'island', 'desert') else 71 if end >= 250 else 79
        layer([(90, 83), (137, 81), (end - 14, r), (end, r + 2), (end + 1, 44)], 'ffffff', 0.51, True, True)
        layer(
            [(end - 33, r - 5), (end - 26, r + 7), (end - 5, r + 8), (end + 2, r + 3), (end + 3, 44)],
            contrast if cut in ('rolled', 'camp', 'western') else ink,
            0.4,
        )
        layer([(end - 22, r + 10), (end - 13, r + 10)], trim, 0.35)
        layer([p for p in bare if p[0] >= end - 80], skin_tone)
    else:
        puff = cut in ('varsity', 'snow', 'flight', 'dance', 'bell')
        colors = {
            'varsity': contrast,
            'flight': shell,
            'guard': ink,
            'dance': web if s < 0 else shell,
            'fencer': contrast if s > 0 else ink,
            'braid': shell,
        }
        tint = colors.get(cut, 'ffffff')
        radius = [89, 91, 85, 84, 90, 87, 74, 58] if puff else [77, 73, 67, 56, 62, 58, 51, 43]
        if cut == 'bell':
            radius[-3:] = [96, 104, 71]
        layer(
            list(zip([90, 136, 211, 296, 364, 425, 479, 516], radius)),
            tint,
            0.84 if puff else 0.31,
            isinstance(tint, str),
            True,
        )
        layer(
            [
                (492, radius[-2] - 5),
                (502, radius[-2] + 2),
                (511, radius[-2]),
                (523, 48),
                (546, 44),
                (550, 30),
            ],
            ink,
        )
        layer([(524, 50), (535, 48)], trim)
        if cut in ('braid', 'varsity', 'bell', 'dance'):
            for h, r in [(143, radius[1] + 5), (166, radius[1] + 3), (457, radius[-2] + 14)]:
                layer([(h, r), (h + 10, r)], trim if cut != 'varsity' else shell, 0.3)
        if cut in ('guard', 'fencer') and (cut == 'guard' or s < 0):
            for j in range(3):
                h = 91 + 32 * j
                layer(
                    [(h, 77), (h + 7, 95 - j * 3), (h + 37, 104 - j * 5), (h + 40, 84 - j * 4)],
                    shell if j % 2 == 0 else web,
                )
                layer([(h + 29, 105 - j * 5), (h + 36, 106 - j * 5)], trim)
        if cut == 'snow':
            for h, r in [(184, 95), (255, 90), (332, 93), (409, 92)]:
                layer([(h - 8, r - 8), (h, r + 1), (h + 5, r - 3)], seam, 0.34)
    if cut in ('forge', 'desert', 'guard', 'fencer', 'tech') or (cut == 'tee' and s < 0):
        layer(
            [(323, 55), (331, 67), (366, 70), (429, 61), (497, 53),
             (533, 44), (546, 38), (549, 34), (549.5, 22)],
            web,
        )
        for h, r in [(340, 69), (469, 59), (496, 55)]:
            layer([(h, r + 3), (h + 12, r + 2)], trim)
    elif short and (s > 0 or cut == 'polo'):
        layer([(462, 43), (468, 54), (512, 48), (519, 35)], web)
        layer([(480, 55), (490, 54)], trim)


def details(surface):
    if cut in fits:
        return new_details(surface)
    from outfits import band, shoulder

    def ring(y, h, color, d=5):
        band(surface, y, y + h, color, d)

    def seamline(h, a, r, c, d=8):
        cord(surface(h, a, d), r, c, torso, n=6, flat=0.7)

    def button(y, a, color, r=9, d=11):
        oval(surface(y, a, d), [r, r, r * 0.58], color, torso, 10, 6)

    def panel(bottom, top, a, b, color, d):
        # The limits may vary with height. Positive angles turn toward +X.
        y = along(bottom, top, 21)[:, None]
        u = along(0, 1, 7)
        a = a(y) if callable(a) else a
        b = b(y) if callable(b) else b
        patch(surface(y, a + (b - a) * u, d), color, torso)

    def collar(c, h=1517, w=1):
        s = build.neck * w
        rings(
            [
                (1452, 106 * s, 99 * s, -16),
                (h - 20, 103 * s, 97 * s, -16),
                (h, 97 * s, 95 * s, -16),
                (h + 4, 82 * s, 82 * s, -16),
                (h, 50 * s, 54 * s, -16),
                (1481, 49 * s, 53 * s, -16),
            ],
            torso,
            c,
            40,
        )

    def scarf(c):
        # Tighten at the nape and drape the front over the lapels.
        t = along(-pi, pi, 49)
        collar(c, 1524)
        for i, color in enumerate([c, mix(c, ink, 0.14), c]):
            y = 1494 + i * 16 + 7 * sin(t + i * 2) - 47 * np.maximum(0, cos(t)) ** 4
            r = build.neck * (114 - 8 * i)
            cord(vec(r * sin(t), y, -16 + (r + 6) * cos(t)), 19, color, torso, n=8, ref_axis=(0, 1, 0))
        # Fold both tails down on the same side, underneath the rolled edge.
        for h, a in [(1289, -0.23), (1329, 0.1)]:
            v = along(0, 1, 18)[:, None]
            angle = a * (1 - v) - 0.16 + along(-0.11, 0.11, 6)
            patch(surface(h + (1480 - h) * v, angle, 13 + 6 * sin(v * pi)), c, torso)
        button(1434, -0.19, c, 19, 22)

    def pocket(h, a, w=0.28):
        panel(h, h + 102, a - w, a + w, web, 8)
        panel(h + 65, h + 112, a - w - 0.018, a + w + 0.018, contrast, 13)
        button(h + 71, a, ink, 7, 19)

    def belt(y=973, c=ink):
        ring(y, 62, c, 6)
        ring(y + 9, 5, web, 9)
        panel(y + 5, y + 58, -0.18, 0.18, trim, 11)
        panel(y + 14, y + 49, -0.13, 0.13, ink, 15)
        for sign in (-1, 1):
            for a in [0.45, 1.16]:
                panel(y - 4, y + 67, sign * a - 0.048, sign * a + 0.048, web, 11)

    def zipline(a=0, b=0, y=1000):
        h = along(y, 1507, 42)
        angle = np.interp(h, [y, 1240, 1480], [a, a, b])
        seamline(h, angle, 7, ink)
        seamline(h, angle, 2.1, cream, 13)
        button(1405, np.interp(1405, h, angle), trim, 9, 17)

    def lapels(c):
        for sign in [-1, 1]:
            y = along(1232, 1506, 26)[:, None]
            u = along(0, 1, 6)
            k = (y - 1232) / 274
            a = 0.018 + 0.62 * k
            b = a + np.interp(k, [0, 0.62, 0.65, 0.76, 0.78, 1], [0, 0.32, 0.18, 0.37, 0.36, 0.035])
            q = surface(y, sign * (a + (b - a) * u), 9 + 7 * sin(u * pi))
            patch(q, c, torso, flip=sign < 0)
            cord(q[:, -1], 3, trim, torso, n=6)

    def strap(side, apron=False):
        # Both halves meet at the same point and have the same skin weights
        # across the shoulder, even when the two sides of the UV wrap split.
        y = along(1267 if apron else 1004, 1440, 34)[:, None]
        u = along(-1, 1, 7)
        a = (
            0.49 + 0.07 * (y - 1267) / 173
            if apron
            else np.interp(y, [1004, 1160, 1400, 1440], [-pi / 2, -0.56, 0.49, 0.59])
        )
        a = a + u * (0.097 if apron else 0.135)
        lift = 7 + 3 * (1 - u * u)
        for back in (False, True):

            def panel_surface(h, t, d, back=back):
                return surface(h, pi - side * t if back else side * t, d)

            # The sling crosses the raised piping on Aya's shoulder.
            piping = 14 if cut == 'dance' else 0
            crest = shoulder(panel_surface, a[-1], 1498 - 6 * u, lift + piping, 11)
            offset = lift + piping * ease(y, 1314, 1370)
            q = np.vstack([panel_surface(y, a, offset), crest[1:]])
            patch(q, web, torso, flip=back != (side < 0))
            for j in (0, -1):
                cord(q[:, j], 2.5, trim if not apron else seam, torso, n=6)
            if not back and not apron:
                for j in (22, 25):
                    cord(q[j], 5, cream, torso, n=6)
                for j in (0, -1):
                    cord(q[22:26, j], 4, cream, torso, n=6)

    # Waist seam finishes the overlap with the fitted trousers.
    ring(914, 41, cloth, 1.5)
    if cut in ('race', 'tech', 'flight', 'snow', 'varsity'):
        ring(955, 75, ink)
        ring(972, 10, trim, 8)
        collar(contrast if cut in ('flight', 'snow') else ink, 1528 if cut != 'varsity' else 1520)
        if cut in ('race', 'tech'):
            zipline(-0.17, 0.52) if cut == 'race' else zipline(0.26, -0.52)
            for s in [-1, 1]:
                y = along(1030, 1425, 26)
                seamline(y, s * (1.07 + 0.16 * sin(y * 0.021)), 4, trim)
        elif cut == 'varsity':
            for h in range(1050, 1450, 64):
                button(h, 0, cream, 8)
            for s in [-1, 1]:
                seamline(along(1050, 1160, 12), s * along(1, 0.55, 12), 9, ink)
            ring(1000, 9, contrast, 8)
        else:
            if cut == 'snow':
                for y in range(1060, 1430, 78):
                    ring(y, 9, seam)
                    ring(y + 10, 15, shell, 6)
            else:
                lapels(contrast)
                pocket(1078, -0.77)
                pocket(1078, 0.77)
                scarf(trim)
            zipline(y=1031)
    elif cut in ('rolled', 'camp', 'western'):
        belt()
        if cut == 'western':
            collar(contrast, 1519)
        lapels(contrast if cut == 'western' else seam)
        for s in [-1, 1]:
            pocket(1185, s * 0.74, 0.215)
            if cut != 'western':
                pocket(1056, s * 0.81, 0.34)
        if cut == 'western':
            y = along(1303, 1508, 15)
            for s in [-1, 1]:
                seamline(y, s * along(0.03, 0.43, 15), 4, ink)
            button(1321, 0, trim, 20, 15)
            button(1321, 0, contrast, 11, 24)
            for h in (1080, 1155, 1220):
                button(h, 0, cream, 7)
        else:
            scarf(trim)
    elif cut in ('bell', 'desert'):
        y = along(1090, 1506, 35)
        for i, color in [(0, ink), (1, contrast), (2, trim)]:
            a = np.interp(y, [1090, 1270, 1483], [-0.95, -0.32, 0.5]) + 0.047 * i
            seamline(y, a, 8 if i < 2 else 3, color, 8 + i * 2)
        ring(976, 128, web)
        ring(1016, 54, trim, 9)
        for i in [-1, 1]:
            seamline(along(1029, 1046, 22), along(-1.6, 1.6, 22) * i, 5, contrast, 14)
        if cut == 'bell':
            collar(shell, 1526, 1.15)
            for i in range(4):
                h = 1335 + i * 32
                seamline(h, along(0.19, 0.52, 12), 4, trim, 12)
                button(h, 0.53, contrast, 6, 15)
        else:
            scarf(contrast)
            strap(-1)
    elif cut in ('braid', 'guard', 'fencer'):
        belt(1036 if cut == 'braid' else 978)
        collar(ink, 1532)
        if cut == 'guard':
            for i in range(4):
                t = along(-0.66, 0.66, 28)
                seamline(1461 - (94 + 25 * i) * cos(1.72 * t), t, 6, trim)
            for s in [-1, 1]:
                button(1413, 0.64 * s, trim, 23, 12)
                button(1413, 0.64 * s, web, 14, 21)
            for h in range(1100, 1310, 50):
                button(h, 0, trim, 11)
        elif cut == 'fencer':
            strap(1)
            for i in range(3):
                seamline(along(1185, 1390, 22), along(-1.25, -0.62, 22) + 0.095 * i, 5, contrast)
        else:
            for y in range(1130, 1401, 55):
                for s in [-1, 1]:
                    button(y, s * 0.41, trim, 9, 15)
                t = along(-0.43, 0.43, 18)
                seamline(y - 18 * cos(3.6 * t), t, 4, trim)
    elif cut == 'forge':
        belt()
        for s in (-1, 1):
            strap(s, True)
            button(1290, s * 0.5, trim, 10, 15)
        collar(ink, 1517)
        pocket(1089, 0, 0.4)
        ring(1046, 9, trim, 6)
    elif cut in ('polo', 'island'):
        collar(web if cut == 'polo' else ink, 1519)
        lapels(web if cut == 'polo' else contrast)
        for h in range(1040 if cut == 'island' else 1260, 1350, 63):
            button(h, 0, cream if cut == 'island' else ink, 7)
        ring(952, 58, web)
        ring(971, 9, trim, 8)
    elif cut == 'dance':
        collar(web, 1519)
        ring(955, 97, ink)
        ring(1026, 15, contrast, 9)
        t = along(-pi, pi, 51)
        seamline(1408 + 54 * sin(t), t, 13, web)
        seamline(1396 + 54 * sin(t), t, 5, contrast, 14)
        strap(1)
    elif cut == 'tee':
        collar(ink, 1520)
        t = along(-0.52, 0.52, 27)
        seamline(1508 - 193 * cos(t * 2.99), t, 4, trim)
        button(1300, 0, trim, 16, 16)
        ring(929, 28, contrast)


def trouser_cut(h, t, base, folds, color):
    if leg in fits:
        return new_trousers(h, t, base, folds, color)
    outer = abs(t - pi / 2)
    if leg in ('track', 'mesh', 'court', 'surf'):
        hem = {'mesh': 514, 'surf': 535, 'track': 631, 'court': 650}[leg]
        r = np.interp(
            h, [159, 230, 316, 370, 424, 466, 492, 547, 614, 682], [44, 48, 63, 68, 59, 56, 60, 67, 77, 86]
        )
        sock = {'mesh': 252, 'surf': 157, 'track': 403, 'court': 361}[leg]
        c = mix(cream, skin_tone, ease(h, sock - 14, sock))
        return r + folds * 0.1, mix(c, cloth, ease(h, hem - 30, hem + 8))
    if leg in ('field', 'work', 'loose'):
        extra = 15 * ease(h, 196, 375) if leg == 'loose' else 4
        r = base + extra + folds * (1.23 if leg == 'loose' else 0.81)
    else:
        r = (
            np.interp(h, [159, 216, 290, 367, 431, 474, 526, 625, 688], [45, 44, 51, 64, 59, 62, 68, 79, 86])
            + folds * 0.23
        )
    if leg in ('panel', 'silk', 'loose', 'moto', 'riding'):
        width = 0.39 if leg in ('silk', 'loose') else 0.22
        color = mix(
            color, web if leg == 'riding' else shell, ease(outer, width + 0.16, width) * ease(h, 962, 810)
        )
        color = mix(color, trim, ease(outer, 0.15, 0.025) * ease(h, 740, 633))
    if leg in ('moto', 'work', 'panel'):
        knee = h - 31 * cos(t * 2)
        color = mix(color, ink, ease(knee, 363, 400) * ease(knee, 597, 562))
        color = mix(color, accent, ease(abs(knee - 474), 76, 52))
    return r, color


def leg_details(side, band, rig, panels):
    if leg in fits:
        return new_legs(side, band, rig, panels)
    boots = leg in ('moto', 'work', 'riding', 'guard', 'field')
    if leg in ('track', 'mesh', 'court', 'surf'):
        hem = {'mesh': 514, 'surf': 535, 'track': 631, 'court': 650}[leg]
        edge = 103 if leg in ('mesh', 'surf') else 94
        split = 21 if leg in ('court', 'track') else 0
        end = 715 if hem > 600 else 672
        band([(hem, 66), (hem, edge), (hem + 28, edge), (end, 91), (end + 35, 79)], cloth, rig, split)
        band([(hem + 5, edge + 2), (hem + 19, edge + 2)], contrast if leg == 'surf' else trim, rig, split)
        band([(hem + 22, edge + 2), (hem + 29, edge + 1)], shell, rig, split)
        if leg != 'surf':
            h = {'mesh': 238, 'court': 339, 'track': 381}[leg]
            r = 68 if h > 300 else 54
            band([(h - 25, r), (h, r + 4), (h + 24, r + 4), (h + 30, r - 10)], cream)
            band([(h - 5, r + 5), (h + 6, r + 5)], shell)
            band([(h + 10, r + 5), (h + 18, r + 5)], trim)
    if boots:
        top = 376 if leg in ('riding', 'guard') else 255 if leg != 'field' else 217
        r = 74 if top > 300 else 72
        band(
            [(90, 43), (128, 54), (161, 58), (top - 19, r), (top, r + 1), (top + 8, r - 14)],
            web if leg == 'field' else ink,
        )
        band([(top - 29, r + 1), (top - 18, r + 2)], trim)
        band([(147, 59), (164, 61)], seam)
        if leg == 'guard':
            for j in range(3):
                h = 237 + 38 * j
                band([(h, 71), (h + 16, 77), (h + 33, 74)], shell)
                band([(h + 28, 76), (h + 35, 77)], trim)
    else:
        band([(103, 42), (122, 48), (172, 49), (183, 43)], ink)
        band([(141, 51), (153, 51)], trim)
    if leg in ('loose', 'silk'):
        band([(168, 48), (176, 62), (213, 68), (229, 56)], web)
        band([(194, 67), (201, 69)], trim)
    if leg in ('field', 'work', 'moto') or (leg == 'loose' and side > 0):
        # Folded pocket on the outside of the thigh.
        t = along(-0.65, 0.65, 11)
        y = np.array([602, 615, 638, 706, 741, 750])[:, None]
        width = np.array([71, 94, 105, 111, 109, 82])[:, None]
        q = vec(side * (92 + width * cos(t)), y, 5 + 94 * sin(t))
        patch(q, accent, rig, flip=side > 0)
        patch(q[3:] + [side * 4, 0, 0], web, rig, flip=side > 0)
        oval([side * 207, 710, 0], [6, 10, 10], trim, rig)


# The beekeeper, courier, painter and stargazer. Fold amplitude and ease for each.
fits = {
    'apiary': (0.34, (6, 13, 19, 15, 6)),
    'courier': (0.24, (0, 0, 2, 3, 1)),
    'boiler': (0.75, (5, 10, 15, 9, 4)),
    'stargazer': (0.3, (3, 6, 8, 8, 4)),
}
bare_arm = [
    (90, 70), (119, 65), (168, 62), (206, 57), (256, 47), (297, 44), (335, 50),
    (369, 53), (404, 49), (456, 42), (503, 37), (552, 35), (568, 30),
]


def new_sleeves(s, layer):
    if cut == 'apiary':
        # Quilted cream to the forearm, then a flared leather gauntlet.
        layer([(90, 89), (136, 92), (211, 86), (262, 76), (306, 68), (330, 50)], 'ffffff', 0.5, True, True)
        for h, r in [(160, 92), (232, 84)]:
            layer([(h - 7, r - 5), (h, r + 2), (h + 7, r - 5)], seam, 0.3)
        layer(
            [(298, 66), (301, 92), (312, 96), (350, 80), (420, 64), (480, 56), (520, 48), (546, 42), (551, 30)],
            web,
        )
        layer([(300, 93), (306, 101), (320, 99), (326, 90)], ink)
        for h, r in [(396, 71), (472, 59)]:
            layer([(h, r), (h + 4, r + 4), (h + 17, r + 2), (h + 21, r - 4)], ink)
            layer([(h + 8, r + 5), (h + 13, r + 4)], cream)
    elif cut == 'courier':
        color = shell if s < 0 else contrast
        other = contrast if s < 0 else shell
        layer([(90, 83), (137, 79), (214, 71), (236, 68), (237, 42)], color, 0.35, False, True)
        layer([(196, 75), (203, 77), (222, 74), (228, 70)], ivory_band, 0.2)
        layer([(226, 71), (232, 72), (240, 68)], other, 0.2)
        layer([p for p in bare_arm if p[0] >= 150], skin_tone)
        if s > 0:
            layer([(462, 43), (468, 50), (500, 45), (508, 36)], ink)
            layer([(478, 51), (490, 50)], trim)
    elif cut == 'boiler':
        # A thick double turn above the elbow and freckled forearms below.
        layer([(90, 84), (137, 83), (214, 77), (250, 72), (268, 66), (269, 44)], 'ffffff', 0.7, True, True)
        layer([(228, 70), (233, 88), (252, 91), (262, 80), (268, 88), (284, 85), (292, 68), (293, 46)], contrast, 0.6)
        layer([(261, 82), (266, 81)], seam, 0.3)
        layer([p for p in bare_arm if p[0] >= 205], skin_tone)
    else:
        layer(
            [(90, 85), (136, 84), (211, 76), (296, 66), (364, 66), (425, 61), (479, 57), (510, 54)],
            'ffffff', 0.35, True, True,
        )
        for h, r in [(214, 79), (330, 68)]:
            layer([(h - 6, r - 5), (h, r + 1), (h + 6, r - 5)], seam, 0.3)
        layer([(474, 55), (479, 66), (494, 65), (500, 52), (536, 45), (546, 41), (550, 29)], web)
        for h in (484, 508, 524):
            r = {484: 68, 508: 54, 524: 51}[h]
            layer([(h, r), (h + 5, r)], trim if h == 484 else seam, 0.2)


ivory_band = rgb('e9f4f6')
cloth_teal = rgb('12808a')


def new_details(surface):
    from outfits import band, shoulder

    def ring(y, h, color, d=5):
        band(surface, y, y + h, color, d)

    def seamline(h, a, r, c, d=8):
        cord(surface(h, a, d), r, c, torso, n=6, flat=0.7)

    def button(y, a, color, r=9, d=11):
        oval(surface(y, a, d), [r, r, r * 0.58], color, torso, 10, 6)

    def panel(bottom, top, a, b, color, d):
        y = along(bottom, top, 9)[:, None]
        patch(surface(y, a + (b - a) * along(0, 1, 9), d), color, torso)

    def fitted(top, dip, foot, color, rim, clear=0):
        # A collar closed on the jacket all the way round, hugging the neck.
        t = along(-pi, pi, 73)
        front = 1 - ease(abs(t), 0.1, 1.7)
        y = top - dip * front

        def neck(height, gap):
            r = np.interp(height, [1482, 1512, 1552], [69, 62, 58]) * build.neck + gap
            z = np.interp(height, [1482, 1512, 1552], [-19, -16, -15])
            return vec(r * sin(t), height, z + r * cos(t))

        base = surface(1510 - foot * front**2, t, 4)
        crown = neck(y, 7)
        v = along(0, 1, 13 if clear else 7)[:, None, None]
        swell = vec(sin(t), 0 * t, cos(t))
        band_points = base + (crown - base) * v + swell * (sin(pi * v) * 4)
        if clear:
            # Ride over the shirt wherever its shoulders rise through the chord.
            on = ray_caster(1440, 1522)
            down = np.array([0.0, -1, 0])
            for q, lid in zip(band_points[:-1].reshape(-1, 3), np.tile(y, len(band_points) - 1)):
                under = on(np.array([q[0], 1546.0, q[2]]), down, clear, missing=q - [0, 90, 0])
                q[1] = max(q[1], min(under[1], lid + 3))
            base = band_points[0]
        patch(band_points, color, torso)
        patch(np.stack([crown, neck(y - 5, 1), neck(y - 30, -5)]), color, torso)
        cord(crown, 4, rim, torso, n=8, ref_axis=(0, 1, 0))
        cord(base, 2.6, rim, torso, n=6, ref_axis=(0, 1, 0))

    def messenger():
        # One wide strap over the right shoulder to a bag on the lower back.
        lift = 9
        on = ray_caster(940, 1560)

        def settle(points, gap):
            # Drop each point of the strap onto the cloth that is really there.
            out = np.empty_like(points)
            for i, p in enumerate(points.reshape(-1, 3)):
                centre = np.array([0, np.clip(p[1], 1000, 1370), -12])
                aim = (p - centre) / np.linalg.norm(p - centre)
                out.reshape(-1, 3)[i] = on(p + aim * 45, -aim, gap, missing=p)
            return out

        def run(turns, heights, m=34):
            u, v = along(0, 1, len(turns)), along(0, 1, m)
            t, h = PchipInterpolator(u, turns)(v), PchipInterpolator(u, heights)(v)
            return surface(h[:, None], t[:, None], lift)[:, 0]

        def crest(back):
            def over(h, a, d):
                return surface(h, pi + a if back else -a, d)

            return shoulder(over, np.array([0.6]), 1500, lift)[:, 0]

        # Up the chest to the right shoulder, over it, and down into the bag.
        front = run([pi / 2, 0.93, 0.3, -0.33, -0.6], [1100, 1135, 1265, 1375, 1440])
        over = np.vstack([front, crest(False)[1:], crest(True)[::-1][1:],
                          run([pi + 0.6, pi + 0.3, pi - 0.05], [1440, 1385, 1310], 14)[1:]])
        # Out of the bag's lower corner and round the left side to the chest.
        under = run([pi - 0.7, 2.25, 1.95, pi / 2], [1215, 1147, 1117, 1100])
        for path in (over, under):
            normal = path - np.c_[0 * path[:, 0], path[:, 1], -12 + 0 * path[:, 0]]
            normal /= np.linalg.norm(normal, axis=1, keepdims=True)
            tangent = np.gradient(path, axis=0)
            tangent /= np.linalg.norm(tangent, axis=1, keepdims=True)
            side = np.cross(tangent, normal)
            side /= np.linalg.norm(side, axis=1, keepdims=True)
            b = along(-1, 1, 7)
            ribbon = path[:, None] + 20 * b[None, :, None] * side[:, None] + 3 * (1 - b[None, :, None] ** 4) * normal[:, None]
            ribbon = settle(ribbon, 8) + 3 * (1 - b[None, :, None] ** 4) * normal[:, None]
            face_out = np.cross(ribbon[0, 1] - ribbon[0, 0], ribbon[1, 0] - ribbon[0, 0]) @ normal[0]
            patch(ribbon, ink, torso, flip=face_out < 0)
            patch(ribbon - 6 * normal[:, None], ink, torso, flip=face_out > 0)
            for edge in (0, -1):
                cord(ribbon[:, edge] - 2 * normal, 3.4, contrast, torso, n=6, ref_axis=(1, 0, 0.3))
        # Buckle and a small radio pouch high on the strap.
        front = run([pi / 2, 0.93, 0.3, -0.33, -0.6], [1100, 1135, 1265, 1375, 1440], 30)
        front = np.repeat(settle(front, 12)[:, None], 9, axis=1)
        centre = front[22, 4] + [0, 0, 9]
        for size, off, color in [((27, 38, 14), 0, ink), ((21, 22, 12), 6, trim), ((17, 6, 11), 9, ivory_band)]:
            oval(centre + [0, -6 if off == 9 else 0, off], size, color, torso, 16, 8)

        u = along(-1, 1, 25)
        v = along(0, 1, 15)[:, None]

        def box(offset, width, low, high):
            # A rounded rectangle wrapped onto the back.
            x = np.sign(u) * abs(u) ** 0.75
            y = (low + high) / 2 + (high - low) / 2 * np.sign(v * 2 - 1) * abs(v * 2 - 1) ** 0.75
            y = y + 0 * x
            corner = 26 * abs(u) ** 8 * np.sign(v * 2 - 1) * abs(v * 2 - 1) ** 4
            return surface(y - corner, pi - 0.36 + width * x + 0 * y, offset)

        def shell_box(sizes, color):
            prev = box(*sizes[0])
            for size in sizes[1:]:
                q = box(*size)
                for a, b_ in ((prev, q), (prev.transpose(1, 0, 2), q.transpose(1, 0, 2))):
                    for edge in (0, -1):
                        wall = np.array([a[edge], b_[edge]])
                        patch(wall, color, torso, flip=(edge == 0) != (a is prev))
                prev = q
            patch(prev, color, torso)
            return prev

        body = shell_box([(-4, 0.9, 1175, 1365), (58, 0.94, 1175, 1365), (80, 0.84, 1190, 1350)], ink)
        flap = shell_box([(60, 0.96, 1270, 1388), (88, 0.94, 1268, 1388), (93, 0.86, 1278, 1378)], cloth_teal)
        for row, color, r in [(1, contrast, 9), (4, ivory_band, 4)]:
            cord(flap[row] + [0, 0, -3], r, color, torso, n=8, ref_axis=(0, 1, 0))
        cord(body[5] + [0, 0, -3], 4, trim, torso, n=6, ref_axis=(0, 1, 0))
        for side in (-0.42, 0.42):
            h = along(1205, 1315, 8)
            cord(surface(h, pi - 0.36 + side, 96), 7, ink, torso, n=6, flat=0.5)
            oval(surface(1220, pi - 0.36 + side, 100), [11, 13, 8], trim, torso)

    def coat_skirt():
        # Two long tails, each riding its own thigh, open front and back.
        from legs import pants_rig
        from mesh import weights

        rows = np.array(
            [
                (610, 215, 133, -2),
                (700, 208, 133, -5),
                (800, 205, 144, -10),
                (880, 201, 147, -13),
                (945, 194, 145, -15),
                (990, 190, 140, -15),
            ],
            dtype=float,
        )
        h = along(610, 990, 24)[:, None]
        w, d, z = (np.interp(h, rows[:, 0], rows[:, i]) for i in (1, 2, 3))
        w = w * build.seat[0]
        d = d * build.seat[1]
        t = along(0, 1, 25)
        for side in (-1, 1):
            thigh = weights('thigh_L' if side > 0 else 'thigh_R')

            def rig(p, thigh=thigh):
                # Fold where the trousers under it fold.
                return mix(thigh, trunk(p), hip_fold(p))

            # The opening widens towards the hem.
            start = np.interp(h, [610, 850, 990], [0.34, 0.11, 0.04])
            end = pi - np.interp(h, [610, 850, 990], [0.2, 0.06, 0.02])
            a = start + (end - start) * t
            fold = 3 * sin(9 * a + 0.02 * h) * ease(h, 900, 700)

            def layer(inset, a=a, fold=fold, side=side):
                return vec(side * (w + fold - inset) * sin(a), h + 0 * a, z + (d + fold - inset) * cos(a))

            outer = layer(0)
            cloth_uv = vec(1340 + 650 * a / pi, np.interp(outer[..., 1], [600, 1000], [900, 420]))
            patch(outer, 'ffffff', rig, cloth_uv, flip=side < 0)
            patch(layer(7), web, rig, flip=side > 0)
            for edge, color, r in [(outer[0], trim, 6.5), (outer[:, 0], trim, 5.5), (outer[:, -1], seam, 5)]:
                cord(edge, r, color, rig, n=6, ref_axis=(0, 1, 0) if edge is not None else (0, 0, 1))
            hem = vec(side * (w[2] + 2) * sin(a[2]), h[2] + 0 * a[2], z[2] + (d[2] + 2) * cos(a[2]))
            cord(hem, 3, web, rig, n=5, ref_axis=(0, 1, 0))

    if cut == 'apiary':
        ring(914, 46, cloth, 1.5)
        ring(948, 62, ink, 5)
        ring(962, 12, web, 8)
        ring(988, 9, trim, 8)
        fitted(1538, 30, 26, web, trim)
        # An off centre storm flap with wooden toggles.
        h = along(995, 1482, 40)
        a = np.interp(h, [995, 1320, 1430, 1482], [0.82, 0.8, 0.52, 0.22])
        seamline(h, a, 9, seam, 6)
        seamline(h, a + 0.07, 3, ink, 8)
        for y in (1085, 1185, 1285, 1385):
            at = np.interp(y, [995, 1320, 1430, 1482], [0.82, 0.8, 0.52, 0.22])
            cord(surface(y, np.array([at - 0.09, at + 0.1]), 17), 9, ink, torso, n=8, ref_axis=(0, 1, 0))
        for s in (-1, 1):
            panel(1015, 1105, s * 0.7 - 0.27, s * 0.7 + 0.27, mix(cream, cloth, 0.6), 9)
            panel(1088, 1118, s * 0.7 - 0.29, s * 0.7 + 0.29, web, 14)
            button(1094, s * 0.7, ink, 8, 19)
    elif cut == 'courier':
        ring(914, 44, cloth, 1.5)
        ring(944, 34, ink, 4)
        ring(1122, 40, ivory_band, 3)
        ring(1116, 7, ink, 4)
        ring(1161, 7, ink, 4)
        fitted(1534, 21, 16, ink, trim, clear=5)
        h = along(1330, 1492, 14)
        seamline(h, 0 * h, 4, ink, 7)
        oval(surface(1394, 0, 13), [7, 15, 6], trim, torso)
        messenger()
    elif cut == 'boiler':
        ring(914, 52, cloth, 2)
        # Wide webbed waist, cinched.
        ring(958, 58, rgb('b93f3c'), 5)
        ring(966, 6, cloth, 8)
        ring(1002, 6, cloth, 8)
        panel(962, 1012, -0.14, 0.14, rgb('e8d6b0'), 10)
        panel(972, 1002, -0.08, 0.08, rgb('8a3a34'), 14)
        h = along(1016, 1425, 34)
        seamline(h, 0 * h, 8, contrast, 6)
        seamline(h, 0 * h, 2, seam, 12)
        for y in (1075, 1170, 1265):
            button(y, 0, cream, 10, 15)
        # One chest pocket holding two brushes.
        panel(1190, 1292, -0.8, -0.3, mix(shell, contrast, 0.5), 8)
        panel(1272, 1298, -0.82, -0.28, contrast, 13)
        for a, tip in [(-0.66, rgb('35c9c2')), (-0.48, rgb('ffd23f'))]:
            p = surface(np.array([1285, 1345]), a, 19)
            cord(p, 6, rgb('d9a35c'), torso, n=7)
            oval(p[1] + [0, 9, 0], [8, 15, 7], tip, torso)
        neckerchief(surface)
    else:
        coat_skirt()
        ring(914, 70, shell, 2)
        ring(964, 36, ink, 8)
        ring(975, 7, trim, 12)
        panel(968, 997, 0.02, 0.2, trim, 14)
        h = along(1004, 1462, 34)
        a = np.interp(h, [1004, 1280, 1462], [-0.82, -0.8, -0.3])
        seamline(h, a, 7, ink, 7)
        seamline(h, a - 0.065, 3, trim, 8)
        for y in (1070, 1175, 1280, 1385):
            button(y, np.interp(y, [1004, 1280, 1462], [-0.82, -0.8, -0.3]), trim, 10, 15)
        t = along(-pi, pi, 145)
        rows = np.array(
            [(1452, 113, 107, -16), (1486, 110, 105, -16), (1512, 99, 98, -18), (1542, 92, 93, -20),
             (1556, 93, 96, -20), (1558, 87, 90, -20), (1546, 80, 82, -20), (1506, 72, 72, -18)], dtype=float)
        y, w_, d_, z_ = rows.T[:, :, None]
        rib = 1.6 * cos(36 * t) * ease(y, 1475, 1500)
        front = 1 - ease(abs(t), 0.05, 0.75)
        height = y - 30 * front * ease(y, 1490, 1555)
        q = vec((w_ + rib) * sin(t), height, z_ + (d_ + rib) * cos(t))
        patch(q, mix(web, ink, 0.14 - 0.14 * cos(36 * t) + 0 * y), torso)
        cord(q[4], 4.5, web, torso, n=8, ref_axis=(0, 1, 0))


def neckerchief(surface):
    cloth_blue, deep = rgb('2767b8'), rgb('1c4a88')
    t = along(-pi, pi, 97)

    def neck(height, gap):
        r = np.interp(height, [1482, 1512, 1552], [69, 62, 58]) * build.neck + gap
        z = np.interp(height, [1482, 1512, 1552], [-19, -16, -15])
        return vec(r * sin(t), height + 0 * t, z + r * cos(t))

    front = 1 - ease(abs(t), 0.0, 1.8)
    top = 1540 - 22 * front
    crown = neck(top, 8) 
    # A short edge round the back, falling to a point on the chest.
    hem = 1511 - 150 * np.maximum(0, 1 - abs(t) / 0.72) - 16 * front
    v = along(0, 1, 17)[:, None]
    h = 1511 + (hem - 1511) * np.clip((v - 0.3) / 0.7, 0, 1)
    body = surface(h, t + 0 * h, 7 + 4 * front)
    s = ease(v, 0, 0.42)[..., None]
    cloth_points = crown + (body - crown) * s
    swell = vec(sin(t), 0.4 + 0 * t, cos(t))
    cloth_points = cloth_points + swell * (sin(pi * np.clip(v / 0.34, 0, 1)) * (9 + 3 * sin(7 * t) + 2 * sin(13 * t)))[..., None]
    shade = 0.12 + 0.18 * sin(6 * t + 9 * v) + 0.25 * np.exp(-(((v - 0.36) / 0.07) ** 2))
    patch(cloth_points[::-1], mix(cloth_blue, deep, np.clip(shade, 0, 1)[::-1]), torso)
    patch(np.stack([neck(top - 30, -5), neck(top - 5, 1), crown]), cloth_blue, torso)
    cord(crown, 4, cloth_blue, torso, n=8, ref_axis=(0, 1, 0))
    cord(cloth_points[-1], 3, deep, torso, n=6, ref_axis=(0, 1, 0))
    for row, col, r, color in [
        (11, 45, 9, 'ffd23f'), (13, 52, 7, 'fff7e6'), (10, 54, 5, '35c9c2'), (9, 41, 5, '35c9c2'),
        (14, 48, 6, 'ffd23f'), (8, 49, 4, 'fff7e6'),
    ]:
        oval(cloth_points[row, col] + [0, 0, 1], [r, r * 0.8, 2.6], rgb(color), torso, 10, 6)
    # The knot and its two short tails.
    knot = cloth_points[7, 48] + [0, 0, 6]
    oval(knot, [20, 15, 12], deep, torso, 16, 9)
    for side in (-1, 1):
        cord(knot + np.array([[0, -2, 4], [side * 24, -26, 14], [side * 38, -66, 12]]), [8, 11, 2], cloth_blue, torso, n=8,
             flat=0.45)


def new_trousers(h, t, base, folds, color):
    outer = abs(t - pi / 2)
    if leg == 'courier':
        # Fitted shorts to the knee, bare shins and tall pale socks.
        r = np.interp(
            h, [159, 230, 316, 370, 424, 466, 500, 547, 614, 682], [43, 47, 63, 67, 57, 55, 62, 68, 78, 87]
        )
        low = mix(ivory_band, skin_tone, ease(h, 348, 362))
        panel = mix(cloth, contrast, ease(outer, 0.42, 0.3) * ease(h, 940, 840))
        return r + folds * 0.12 * ease(h, 505, 560), mix(low, panel, ease(h, 489, 503))
    if leg == 'apiary':
        # Cream cloth that blouses over leather gaiters at the calf.
        r = np.interp(
            h, [159, 230, 318, 345, 372, 420, 470, 510, 560, 625, 690], [43, 49, 63, 66, 83, 76, 68, 70, 77, 84, 90]
        )
        r = r + folds * 0.55 * ease(h, 335, 372)
        return r, mix(rgb('8a561c'), color, ease(h, 336, 352))
    if leg == 'boiler':
        r = base + 6 * ease(h, 250, 450) + folds * 1.1
        return r, color
    r = np.interp(h, [159, 216, 290, 367, 431, 474, 526, 625, 688], [44, 43, 49, 62, 58, 61, 67, 77, 85])
    return r + folds * 0.25, color


def new_legs(side, band, rig, panels):
    if leg == 'courier':
        band([(490, 62), (491, 68), (516, 66), (518, 58)], ink)
        band([(496, 69), (505, 69)], trim)
        for h, color in [(318, contrast), (336, cloth)]:
            r = np.interp(h, [316, 370], [63, 67])
            band([(h, r + 1), (h + 11, r + 2)], color)
        band([(94, 43), (132, 48), (168, 47), (172, 42)], ink)
    elif leg == 'apiary':
        band([(90, 45), (128, 56), (165, 58), (174, 52)], ink)
        band([(140, 59), (156, 60)], web)
        for h, r in [(196, 52), (262, 60), (330, 71)]:
            band([(h, r - 5), (h + 4, r + 2), (h + 18, r + 3), (h + 22, r - 4)], web if h == 330 else ink)
    elif leg == 'boiler':
        band([(90, 43), (120, 52), (160, 54), (166, 46)], ink)
        band([(168, 50), (174, 66), (228, 70), (240, 60)], contrast)
        band([(198, 70), (206, 71)], seam)
        paint(side, rig, panels)
        # Patch pocket on each thigh.
        t = along(-0.5, 0.5, 9)
        y = np.array([585, 590, 690, 696])[:, None]
        width = np.array([72, 88, 97, 80])[:, None]
        q = vec(side * (92 + width * cos(t)), y, 5 + 90 * sin(t))
        patch(q, mix(shell, contrast, 0.45), rig, flip=side > 0)
        cord(q[-2], 4, seam, rig, n=6, ref_axis=(0, 1, 0))
    else:
        top = 392
        band([(90, 43), (128, 54), (161, 58), (top - 18, 73), (top, 75), (top + 8, 58)], ink)
        band([(147, 59), (164, 61)], web)
        band([(top - 30, 75), (top - 14, 77), (top - 8, 75)], web)
        band([(top - 24, 78), (top - 19, 78)], trim)


def paint(side, rig, panels):
    # Splashes thrown onto the front of the thighs and shins, lifted just
    # clear of the cloth before the legs take their final girth.
    from scipy.interpolate import LinearNDInterpolator

    front = panels[(panels[:, 0] * side > 3) & (panels[:, 2] > 10) & (panels[:, 1] < 800) & (panels[:, 1] > 180)]
    depth = LinearNDInterpolator(front[:, :2], front[:, 2])
    splats = {
        -1: [(112, 640, 46, '35c9c2', 3), (74, 545, 17, 'fff7e6', 5), (118, 300, 24, 'ffd23f', 7)],
        1: [(82, 700, 30, 'ffd23f', 11), (104, 575, 34, 'fff7e6', 13), (86, 400, 19, '35c9c2', 17)],
    }[side]
    rng_at = np.random.default_rng
    for x, y, r, color, seed in splats:
        rng = rng_at(seed)
        a = along(-pi, pi, 29)
        edge = r * (1 + 0.16 * sin(3 * a + seed) + 0.11 * sin(5 * a - seed) + 0.5 * np.maximum(0, sin(4 * a + 2 * seed)) ** 6)
        edge[-1] = edge[0]

        def lay(px, py, lift=3.4):
            z = depth(side * px, py)
            z = np.where(np.isfinite(z), z, 60)
            return vec(side * px, py, z + lift)

        k = along(0, 1, 6)[:, None]
        patch(lay(x + k * edge * sin(a), y + k * edge * cos(a) * 1.05), rgb(color), rig, flip=side < 0, ao=0.3)
        for i in range(5):
            ang = rng.uniform(0, 2 * pi)
            dist = r * rng.uniform(1.35, 1.8)
            size = r * rng.uniform(0.09, 0.17)
            p = lay(np.array(x + dist * np.sin(ang)), np.array(y + dist * np.cos(ang)), 3)
            oval(p, [size, size * 1.2, 2.4], rgb(color), rig, 10, 6, ao=0.3)
        # One run of wet paint.
        run = along(0, 1, 9)
        px = x + r * 0.3 * side + 0 * run
        py = y - r * 0.7 - r * 1.3 * run
        cord(lay(px, py, 1.5), [r * 0.15] * 7 + [r * 0.2, r * 0.05], rgb(color), rig, n=6, flat=0.45, ao=0.3)
