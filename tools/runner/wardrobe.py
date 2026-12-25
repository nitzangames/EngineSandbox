"""Fitted garment pieces. Every attached panel uses the host surface and rig."""

import numpy as np
from jacket import ink, shell, torso, trim, web
from mesh import along, cord, ease, mix, oval, patch, rgb, rings, vec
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
    if cut in ('snow', 'flight', 'varsity'):
        return 0.8, (1, 8, 18, 22, 7)
    if cut in ('tee', 'dance', 'desert', 'island', 'bell'):
        return 0.73, (2, 9, 15, 9, 4)
    if close_fit or cut in ('wrap', 'fencer', 'forge'):
        return 0.23, (0, 0, 2, 3, 1)
    return 0.5, (1, 4, 8, 11, 4)


def sleeves(s, layer):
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
    short = cut in ('rolled', 'tee', 'camp', 'wrap', 'polo', 'desert', 'island', 'western')
    if cut == 'forge':
        layer(bare, skin_tone, cap=True)
        layer([(92, 72), (98, 77), (112, 74), (117, 64)], ink)
        layer([(173, 64), (195, 63)], web)
    elif short:
        end = {
            'tee': 252,
            'wrap': 227,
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
        if cut in ('braid', 'navy', 'varsity', 'bell', 'dance'):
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
    if cut in ('wrap', 'forge', 'desert', 'guard', 'fencer', 'tech') or (cut == 'tee' and s < 0):
        layer(
            [(323, 55), (331, 67), (366, 70), (429, 61), (497, 53),
             (533, 44), (546, 38), (549, 34), (549.5, 22)],
            web if cut != 'wrap' else contrast,
        )
        for h, r in [(340, 69), (469, 59), (496, 55)]:
            layer([(h, r + 3), (h + 12, r + 2)], ink if cut == 'wrap' else trim)
    elif short and (s > 0 or cut == 'polo'):
        layer([(462, 43), (468, 54), (512, 48), (519, 35)], web)
        layer([(480, 55), (490, 54)], trim)


def details(surface):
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
    elif cut in ('bell', 'wrap', 'desert'):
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
        elif cut == 'desert':
            scarf(contrast)
            strap(-1)
        else:
            collar(ink, 1521)
            for sign in (-1, 1):
                seamline(along(925, 1054, 15), sign * along(0.41, 0.03, 15), 13, trim, 16)
    elif cut in ('braid', 'navy', 'guard', 'fencer'):
        belt(1036 if cut == 'braid' else 978)
        collar(ink if cut != 'navy' else contrast, 1532)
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
            if cut == 'navy':
                lapels(shell)
            for y in range(1130, 1401, 55):
                for s in [-1, 1]:
                    button(y, s * 0.41, trim, 9, 15)
                if cut == 'braid':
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
    outer = abs(t - pi / 2)
    if leg in ('track', 'mesh', 'court', 'surf'):
        hem = {'mesh': 514, 'surf': 535, 'track': 631, 'court': 650}[leg]
        r = np.interp(
            h, [159, 230, 316, 370, 424, 466, 492, 547, 614, 682], [44, 48, 63, 68, 59, 56, 60, 67, 77, 86]
        )
        sock = {'mesh': 252, 'surf': 157, 'track': 403, 'court': 361}[leg]
        c = mix(cream, skin_tone, ease(h, sock - 14, sock))
        return r + folds * 0.1, mix(c, cloth, ease(h, hem - 30, hem + 8))
    if leg in ('field', 'work', 'cuffed', 'loose'):
        extra = 15 * ease(h, 196, 375) if leg == 'loose' else 4
        r = base + extra + folds * (1.23 if leg == 'loose' else 0.81)
    else:
        r = (
            np.interp(h, [159, 216, 290, 367, 431, 474, 526, 625, 688], [45, 44, 51, 64, 59, 62, 68, 79, 86])
            + folds * 0.23
        )
    if leg in ('panel', 'silk', 'loose', 'wrap', 'moto', 'riding'):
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


def leg_details(side, band, rig):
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
    if leg in ('wrap', 'loose', 'cuffed', 'silk'):
        band([(168, 48), (176, 62), (213, 68), (229, 56)], web)
        band([(194, 67), (201, 69)], trim)
        if leg == 'wrap':
            for y in range(237, 377, 30):
                band([(y, 71), (y + 22, 72)], contrast)
    if leg in ('field', 'work', 'moto') or (leg == 'loose' and side > 0):
        # Folded pocket on the outside of the thigh.
        t = along(-0.65, 0.65, 11)
        y = np.array([602, 615, 638, 706, 741, 750])[:, None]
        width = np.array([71, 94, 105, 111, 109, 82])[:, None]
        q = vec(side * (92 + width * cos(t)), y, 5 + 94 * sin(t))
        patch(q, accent, rig, flip=side > 0)
        patch(q[3:] + [side * 4, 0, 0], web, rig, flip=side > 0)
        oval([side * 207, 710, 0], [6, 10, 10], trim, rig)
